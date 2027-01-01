// A Choose Your Action fight on the server: started from the story, saved after every step under the message that began it,
// and closed once. It knows no rules (cya-rules.ts has them), and nothing here asks the model.
import {
  WORLD_DEFAULT_BATTLEFIELDS,
  commandCya,
  cyaSummary,
  cyaView,
  lastGamePlace,
  gameWorldBattlefields,
  startCya,
  worldSceneForPlace,
  worldSceneLike,
  type CyaCommand,
  type CyaState,
  type CyaView,
  type CombatSummary,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { createChatsStorage, withChatMetadataPatchQueue } from "../storage/chats.storage.js";
import { createGameEngineStateStorage } from "../storage/game-engine-state.storage.js";
import { askGameJson } from "./ask-game-json.service.js";
import { CYA_NAMESPACE, CyaRefused, type CyaGame, type CyaRules, type CyaTable } from "./cya-rules.js";
import { checkpointLoads } from "./checkpoint-loads.js";
import { cyaMarinaraRules } from "./cya-marinara.service.js";
import { cyaRulesetRules } from "./cya-ruleset.service.js";
import { loadRulesetRegistry, resolveGameRuleset } from "./ruleset-registry.service.js";

/** In order: the first that plays a game has it. */
export const CYA_RULES: readonly CyaRules[] = [cyaRulesetRules, cyaMarinaraRules];

export interface CyaSessionView extends CyaView {
  /** The message that started it. */
  anchor: string;
  /** What is drawn behind it: one of the Engine's battlefields. */
  look?: string;
  /** Once it is over: what the Game Master is told. */
  summary?: CombatSummary;
  /** Once it is over: what it brought and cost, a line each. */
  earned?: string[];
}
export type CyaAnswer =
  | { ok: true; fight: CyaSessionView | null }
  | { ok: false; code: 400 | 404 | 409 | 502; error: string; reason?: string; fight?: CyaSessionView };

const MOVED_ON = { ok: false, code: 409, error: "The fight has moved on." } as const;

export function createCyaSessions(db: DB, options: { ask?: CyaGame["ask"] } = {}) {
  const chats = createChatsStorage(db);
  const store = createGameEngineStateStorage(db);
  /** One step at a time for a chat, and one start: a second request waits and sees what the first one did. */
  const lines = new Map<string, Promise<unknown>>();
  /** The requests that left a setup to the story, by their ids: one begun before the last of them is not kept, a later one
   *  is, also where a request is sent again. */
  const left = new Map<string, Set<string>>();
  const setupOf = (chatId: string, anchor: string) => `${chatId}\n${anchor}`;
  const inLine = <T>(chatId: string, run: () => Promise<T>): Promise<T> => {
    const next = (lines.get(chatId) ?? Promise.resolve()).then(run, run);
    const held = next.catch(() => {});
    lines.set(chatId, held);
    void held.then(() => {
      if (lines.get(chatId) === held) lines.delete(chatId);
    });
    return next;
  };

  const gameOf = async (chatId: string, anchor: string, debugMode = false): Promise<CyaGame | null> => {
    const loads = checkpointLoads(chatId);
    const chat = await chats.getById(chatId);
    if (!chat) return null;
    const meta = (
      typeof chat.metadata === "string" ? JSON.parse(chat.metadata || "{}") : (chat.metadata ?? {})
    ) as Record<string, unknown>;
    const ruleset = meta.gameRuleset != null ? resolveGameRuleset(meta, await loadRulesetRegistry()) : null;
    return {
      db,
      chatId,
      anchor,
      loads,
      meta,
      definition: ruleset?.status === "ok" ? ruleset.definition : null,
      ask: (on, chat, prompt, how) =>
        (options.ask ?? askGameJson)(on, chat, prompt, { ...how, ...(debugMode ? { debugMode } : {}) }),
      packageId: ruleset?.status === "ok" ? ruleset.packageId : null,
      messages: (await chats.listMessages(chatId)) as CyaGame["messages"],
    };
  };
  const load = async (chatId: string, anchor: string) => {
    const row = await store.getByChatAndMessage(chatId, anchor, 0, CYA_NAMESPACE);
    if (!row) return null;
    const state = JSON.parse(row.state) as CyaState;
    if (state?.v !== 1 || !Array.isArray(state.units) || !Array.isArray(state.order))
      throw new CyaRefused("This fight was saved by another version and cannot go on.");
    return { row, state };
  };
  const rulesOf = (game: CyaGame, state?: CyaState) =>
    CYA_RULES.find((rules) => (state ? rules.id === state.provider : rules.plays(game)));
  const recapOf = (state: CyaState) => (state.data?.recap as string[] | undefined) ?? [];
  const shown = (table: CyaTable, state: CyaState, anchor: string): CyaSessionView => ({
    ...cyaView(table.provider, state),
    anchor,
    ...(table.lives ? { lives: table.lives } : {}),
    ...(state.data?.look ? { look: state.data.look as string } : {}),
    ...(state.outcome ? { summary: cyaSummary(state, recapOf(state)), earned: recapOf(state) } : {}),
  });

  /** What the end of a fight earned and cost, kept for the recap. */
  const close = async (tx: DB, table: CyaTable, state: CyaState) => {
    const earned = (await table.finish?.(tx, state)) ?? [];
    state.data = { ...state.data, recap: earned };
  };

  /** Saves a step with what it did to the sheets: both or neither. False, with nothing done, where the fight is no longer
   *  the one this step was made on, or a sheet no longer what it read. */
  const save = (
    game: CyaGame,
    table: CyaTable,
    state: CyaState,
    from: { id: string; state: string } | null,
  ): Promise<boolean> =>
    withChatMetadataPatchQueue(game.chatId, () =>
      db.transaction(async (tx) => {
        if (checkpointLoads(game.chatId) !== game.loads) return false;
        if (!from && game.left?.()) return false;
        const rows = createGameEngineStateStorage(tx);
        const now = await rows.getByChatAndMessage(game.chatId, game.anchor, 0, CYA_NAMESPACE);
        if (now?.id !== from?.id || now?.state !== from?.state) return false;
        if ((await table.keep?.(tx, state)) === false) return false;
        if (state.outcome && !state.data?.closed) {
          await close(tx, table, state);
          state.data = { ...state.data, closed: true };
        }
        if (from) await rows.updateStateById(from.id, JSON.stringify(state));
        else
          await rows.create({
            chatId: game.chatId,
            messageId: game.anchor,
            swipeIndex: 0,
            gameType: CYA_NAMESPACE,
            schemaVersion: 1,
            state: JSON.stringify(state),
            committed: true,
          });
        return true;
      }),
    );

  const answered = async (chatId: string, run: () => Promise<CyaAnswer>): Promise<CyaAnswer> => {
    try {
      return await run();
    } catch (error) {
      if (error instanceof CyaRefused) return { ok: false, code: 409, error: error.message };
      logger.error(error, "[game/cya] chatId=%s", chatId);
      return { ok: false, code: 502, error: "The fight could not go on. Try again." };
    }
  };

  const state = (chatId: string, anchor: string) =>
    answered(chatId, async () => {
      const saved = await load(chatId, anchor);
      if (!saved) return { ok: true, fight: null };
      const game = await gameOf(chatId, anchor);
      const table = game && (await rulesOf(game, saved.state)?.table(game, saved.state));
      if (!table) return { ok: false, code: 409, error: "This fight's rules are no longer there." };
      return { ok: true, fight: shown(table, saved.state, anchor) };
    });

  return {
    /** The fight that message started: the one saved, or a new one. */
    start: (chatId: string, anchor: string, debugMode = false) => {
      const setup = setupOf(chatId, anchor);
      const before = left.get(setup)?.size ?? 0;
      const gone = () => (left.get(setup)?.size ?? 0) !== before;
      return inLine(chatId, () =>
        answered(chatId, async () => {
          if (gone()) return MOVED_ON;
          const game = await gameOf(chatId, anchor, debugMode);
          if (!game || !game.messages.some((one) => one.id === anchor))
            return { ok: false, code: 404, error: "The story this fight starts from is gone." };
          const saved = await load(chatId, anchor);
          const rules = rulesOf(game, saved?.state);
          if (!rules) return { ok: false, code: 409, error: "This game's rules have no Choose Your Action fights." };
          if (saved) {
            const table = await rules.table(game, saved.state);
            if (!table) return { ok: false, code: 409, error: "This fight's rules are no longer there." };
            return { ok: true, fight: shown(table, saved.state, anchor) };
          }
          game.left = gone;
          const made = await rules.begin(game);
          const fields = gameWorldBattlefields(game.meta) ?? WORLD_DEFAULT_BATTLEFIELDS;
          const look = worldSceneLike(
            fields,
            worldSceneForPlace(fields, made.data?.look as string | undefined, made.scene) ??
              // The place the story named last says it too ("Glassblowers' Bridge").
              worldSceneForPlace(
                fields,
                undefined,
                lastGamePlace(game.messages.filter((one) => one.role !== "user").map((one) => one.content))?.name,
              ),
          );
          made.data = { ...made.data, ...(look ? { look } : {}) };
          const table = await rules.table(game, made);
          if (!table) return { ok: false, code: 409, error: "This fight's rules are no longer there." };
          // The model took its time: a sheet somebody changed meanwhile is read as it is now.
          table.refresh?.(made);
          const state = startCya(table.provider, made);
          if (!(await save(game, table, state, null))) return MOVED_ON;
          logger.info("[game/cya] chatId=%s started %s with %d", chatId, rules.id, state.units.length);
          return { ok: true, fight: shown(table, state, anchor) };
        }),
      );
    },
    state,
    /** The player leaves the setup to the story: what is still being made is thrown away. A fight that was saved first
     *  is answered instead, for it has begun and its first turns may stand on the sheets. */
    leave: async (chatId: string, anchor: string, leaving: string): Promise<CyaAnswer> => {
      const setup = setupOf(chatId, anchor);
      left.set(setup, (left.get(setup) ?? new Set()).add(leaving));
      // After any save that is under way: it either stands by now or finds the mark.
      return withChatMetadataPatchQueue(chatId, () => state(chatId, anchor));
    },
    command: (chatId: string, anchor: string, revision: number, command: CyaCommand) =>
      inLine(chatId, () =>
        answered(chatId, async () => {
          const saved = await load(chatId, anchor);
          const game = saved && (await gameOf(chatId, anchor));
          const table = game && (await rulesOf(game, saved.state)?.table(game, saved.state));
          if (!saved || !game || !table) return { ok: false, code: 404, error: "There is no such fight." };
          // A click made on what the fight looked like before is shown what it looks like now.
          if (saved.state.revision !== revision)
            return { ...MOVED_ON, reason: "stale", fight: shown(table, saved.state, anchor) };
          table.refresh?.(saved.state);
          const done = commandCya(table.provider, saved.state, command);
          if (!done.ok)
            return {
              ok: false,
              code: 409,
              error: "That cannot be done now.",
              reason: done.reason,
              fight: shown(table, saved.state, anchor),
            };
          if (!(await save(game, table, done.state, saved.row))) {
            const [now, then] = [await load(chatId, anchor), await gameOf(chatId, anchor)];
            const there = now && then && (await rulesOf(then, now.state)?.table(then, now.state));
            return { ...MOVED_ON, reason: "stale", ...(there ? { fight: shown(there, now.state, anchor) } : {}) };
          }
          return { ok: true, fight: shown(table, done.state, anchor) };
        }),
      ),
  };
}
