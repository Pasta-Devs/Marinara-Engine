// Choose Your Action by the game's own tabletop ruleset: the party off its sheets, the foes off the ruleset's kinds, and
// every wound, point and condition back on the sheets as it happens.
import {
  createRulesetCya,
  cyaSizedFoes,
  normalizeGameDifficulty,
  cyaRulesetLives,
  refreshCyaUnit,
  cyaRulesetProvider,
  gameDungeonMapFromMetadata,
  normalizeCharacterLookupName,
  type CyaState,
  rulesetDreadFaced,
  type RulesetLiveStates,
  toldAbsent,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { resolveVisibleGameStateAnchor } from "../../routes/generate/generate-route-utils.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createGameStateStorage, parseStoredRulesetLive } from "../storage/game-state.storage.js";
import { cyaCastPrompt, readCyaCast, type CyaCast } from "./cya-cast.service.js";
import {
  cyaCastKept,
  CyaRefused,
  cyaStillThere,
  cyaStoryBefore,
  type CyaGame,
  type CyaRules,
  type CyaTable,
} from "./cya-rules.js";
import { applyGameInventoryChangeHeld } from "./game-inventory.service.js";
import { writeGameRulesetLive } from "./game-item-use.service.js";
import { loadGameRulesetSheetContext } from "./ruleset-sheet-turn.service.js";
import { latestStoryFight, storyFightPromptText } from "./story-fight.service.js";

const nameKey = (name: unknown) => normalizeCharacterLookupName(String(name ?? ""));

async function sheetsOf(game: CyaGame) {
  const context = await loadGameRulesetSheetContext(game.db, game.chatId);
  if (!context) throw new CyaRefused("This game's ruleset is not available, so the fight could not start.");
  const away = new Set((context.away ?? []).map(nameKey));
  const absent = toldAbsent(storyPage(game));
  const player = nameKey(context.playerName ?? "");
  return {
    ...context,
    cards: context.cards.filter(
      (card) => !away.has(nameKey(card.name)) && (nameKey(card.name) === player || !absent(card.name)),
    ),
  };
}

async function livesOf(db: DB, chatId: string) {
  const visibleAnchor = resolveVisibleGameStateAnchor(await createChatsStorage(db).listMessages(chatId));
  const row = await createGameStateStorage(db).getForGeneration(chatId, { preferLatestVisible: true, visibleAnchor });
  return { visibleAnchor, lives: (parseStoredRulesetLive(row?.rulesetLive) ?? {}) as RulesetLiveStates };
}

/** The page of the story that began the fight. */
const storyPage = (game: CyaGame) => game.messages.find((one) => one.id === game.anchor)?.content;

/** On a dungeon's map the fight is where the party stands, whatever the last page told of some other place, unless that
 *  page began the fight itself: then it knows best. */
function standsIn(game: CyaGame): string | undefined {
  const map = gameDungeonMapFromMetadata(game.meta);
  if (!map) return undefined;
  const here = map.name;
  const began = storyPage(game) ?? "";
  return /\[state:\s*combat\]/iu.test(began)
    ? `The party's map has them in ${here}. Where the story's last page has them in another part of it, the page is right.`
    : `The party stands in ${here} now, and that is where this fight is. If the story's last page is set somewhere else, they have left it since: nobody and nothing of it is here. Take then who or what could be waiting in this place.`;
}

export const cyaRulesetRules: CyaRules = {
  id: "ruleset",
  plays: (game) => !!game.definition?.cya,

  async begin(game) {
    const { db, chatId, meta, definition } = game;
    const cya = definition!.cya!;
    const sheets = await sheetsOf(game);
    if (!sheets.cards.length) throw new CyaRefused("Nobody in the party has a sheet to fight by.");
    const story = await latestStoryFight(db, chatId, meta);
    let cast = cyaCastKept<CyaCast>(game);
    const { lives } = await livesOf(db, chatId);
    const members = sheets.cards.map((card, at) => ({
      id: `party${at + 1}`,
      name: card.name,
      build: card.build,
      ...(card.items ? { items: [...card.items] } : {}),
      live: lives[nameKey(card.name)],
    }));
    if (cast) logger.debug("[game/cya] chatId=%s: the fight begins again with the same foes", chatId);
    else {
      const place = story ? storyFightPromptText(story, []) : standsIn(game);
      const prompt = cyaCastPrompt(
        definition!,
        cya,
        cyaStoryBefore(game),
        sheets.cards.map((card) => card.name),
        place,
      );
      // Asked again at once only where the first answer came soon: the player has a button to try it again.
      const began = Date.now();
      for (let times = 0; times < 2 && !cast && (!times || Date.now() - began < 60_000); times++) {
        const asked = await game.ask(db, chatId, prompt);
        if (asked.ok)
          cast = readCyaCast(
            cya,
            asked.answer,
            sheets.cards.map((card) => card.name),
          );
        else logger.warn("[game/cya] chatId=%s: %s", chatId, asked.error);
      }
      // Foes of the story are as strong as the game's difficulty has them.
      if (cast)
        cast.foes = await cyaSizedFoes(
          definition!,
          members,
          cast.foes,
          normalizeGameDifficulty((meta.gameSetupConfig as { difficulty?: unknown } | undefined)?.difficulty),
          () => new Promise((done) => setImmediate(done)),
        );
    }
    if (!cast)
      throw new CyaRefused("The fight could not be set up: nobody it is against could be made out. Try again.");
    // A sight the story has just asked a roll for is not asked for again as the fight begins.
    const pages = cyaStoryBefore(game).filter((one) => one.role === "assistant");
    const facing = cast.foes.map((foe) => ({
      kind: foe.kind,
      by: pages
        .slice(-2)
        .filter(
          (page, at, all) =>
            at === all.length - 1 || (foe.name && page.content.toLowerCase().includes(foe.name.toLowerCase())),
        )
        .flatMap((page) => rulesetDreadFaced(definition!, page.content)),
    }));
    // The player plays their own character, and the companions too where the setup says so.
    const setup = (meta.gameSetupConfig ?? {}) as { playerRunsCompanions?: boolean };
    const own = sheets.cards.findIndex(
      (card) => !!sheets.playerName && nameKey(card.name) === nameKey(sheets.playerName),
    );
    const state = createRulesetCya({
      id: `${chatId}:${game.anchor}`,
      seed: Math.floor(Math.random() * 0x7fffffff),
      definition: definition!,
      party: sheets.cards.map((card, at) => ({
        ...members[at]!,
        card: card.name,
        run: at === Math.max(0, own) || setup.playerRunsCompanions === true ? ("player" as const) : ("auto" as const),
        faced: facing.flatMap(({ kind, by }) =>
          by.some((who) => nameKey(who ?? sheets.playerName ?? sheets.cards[0]!.name) === nameKey(card.name))
            ? [kind]
            : [],
        ),
      })),
      foes: cast.foes,
      allies: cast.allies,
      scene: cast.scene,
      zones: cast.zones,
      openings: cast.openings,
    })!;
    // With the player's own character down already, they play the first who still stands.
    const standing = state.units.filter((unit) => unit.side === "party" && !unit.helper && !unit.out);
    if (standing[0] && !standing.some((unit) => unit.run === "player")) standing[0].run = "player";
    if (state.units.every((unit) => unit.side === "foe" || unit.helper || unit.out))
      throw new CyaRefused("Nobody in the party is fit to fight.");
    await createChatsStorage(db).patchMetadata(
      chatId,
      () => {
        cyaStillThere(game);
        return { gameCyaCast: { anchor: game.anchor, cast } };
      },
      { touchUpdatedAt: false },
    );
    return state;
  },

  async table(game, state) {
    const { db, chatId, definition } = game;
    const { cards } = await sheetsOf(game);
    const byName = new Map(cards.map((card) => [nameKey(card.name), card]));
    const party = (state?.units ?? []).filter((unit) => unit.side === "party");
    const sheets = Object.fromEntries(
      party.flatMap((unit) => {
        const card = byName.get(nameKey(unit.card));
        return card ? [[unit.id, { build: card.build, ...(card.items ? { items: [...card.items] } : {}) }]] : [];
      }),
    );
    const provider = cyaRulesetProvider(definition!, sheets);
    if (!provider) return null;
    const { lives } = await livesOf(db, chatId);
    const table: CyaTable = {
      provider,
      lives,
      // The sheet is the truth: what was changed on it since the last step counts in this one.
      refresh(now: CyaState) {
        for (const unit of now.units) {
          if (unit.side !== "party" || !sheets[unit.id]) continue;
          refreshCyaUnit(definition!.cya!, provider.fighters, unit, lives[nameKey(unit.card)]);
        }
      },
      async keep(tx: DB, now: CyaState) {
        const { visibleAnchor, lives: stored } = await livesOf(tx, chatId);
        // Somebody wrote on a sheet while the step was made: theirs stays, and the step is taken again on it.
        for (const unit of now.units) {
          const key = nameKey(unit.card);
          if (unit.side === "party" && sheets[unit.id] && JSON.stringify(stored[key]) !== JSON.stringify(lives[key]))
            return false;
        }
        const next = { ...stored };
        const after = definition!.cya!.after;
        const setup = (game.meta.gameSetupConfig ?? {}) as { permadeath?: boolean };
        if (now.outcome?.kind === "lost" && setup.permadeath !== true && !now.data?.spared) {
          provider.spare(now);
          now.data = { ...now.data, spared: true };
        }
        if (now.outcome && after && !now.data?.rested) {
          for (const unit of now.units)
            if (unit.side === "party" && unit.out !== "dead" && sheets[unit.id])
              provider.fighters.sheet(unit, { op: "rest", rest: after });
          now.data = { ...now.data, rested: true };
        }
        for (const [id, live] of Object.entries(cyaRulesetLives(now))) {
          const unit = now.units.find((one) => one.id === id)!;
          if (sheets[id] && live !== undefined) next[nameKey(unit.card)] = live as never;
        }
        if (JSON.stringify(next) !== JSON.stringify(stored))
          await writeGameRulesetLive(tx, chatId, visibleAnchor, next);
        table.lives = next;
        return true;
      },
      // What was fired comes off what is carried. A weapon the ruleset names no ammunition for is only told of.
      async finish(tx: DB, now: CyaState) {
        const { lines, taken } = provider.rounds(now);
        if (taken.length)
          await applyGameInventoryChangeHeld(tx, chatId, (stacks) => ({
            stacks: stacks.flatMap((one) => {
              const spent = taken.find((each) => each.stack === one.id)?.quantity ?? 0;
              return one.quantity > spent ? [spent ? { ...one, quantity: one.quantity - spent } : one] : [];
            }),
            journal: taken.flatMap(({ stack, quantity }) => {
              const item = stacks.find((one) => one.id === stack)?.name;
              return item ? [{ item, action: "used" as const, quantity }] : [];
            }),
            value: null,
          }));
        return lines;
      },
    };
    return table;
  },
};
