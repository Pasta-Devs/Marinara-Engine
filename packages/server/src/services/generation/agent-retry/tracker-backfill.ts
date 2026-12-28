// The tracker backfill (#11942): the chosen built-in trackers read the chat from old to new, a stretch of messages at a
// time, and only the state at the end is saved. Every step is a Retry Agents run (run-agent-retry.ts) on a database
// whose chat and tracker tables are scratch copies, so a stop, an error or a restart leaves the chat as it was. The end
// result goes through one more run, on the real database, which saves it and does the side effects once.
import {
  BUILT_IN_TRACKER_AGENT_TYPES,
  CHAT_WARDROBE_METADATA_KEY,
  cardWardrobe,
  normalizeQuestUpdates,
  personaCustomFieldSeeds,
  readChatWardrobePick,
  resolveActiveWardrobe,
  type AgentResult,
} from "@marinara-engine/shared";
import type { DB } from "../../../db/connection.js";
import { eq } from "../../../db/file-query.js";
import { chats as chatsTable, gameStateSnapshots } from "../../../db/schema/index.js";
import { withScratchTables } from "../../../db/scratch-tables.js";
import { logger } from "../../../lib/logger.js";
import { isDeepStrictEqual } from "../../../platform/deep-equal.js";
import { isMessageHiddenFromAI, parseExtra, parseGameStateRow } from "../../../routes/generate/generate-route-utils.js";
import { createGenerationEventSink, sendSseEvent } from "../../../routes/generate/sse.js";
import { loadPersonaStatsFieldSettings } from "../../agents/agent-tracker-context.js";
import { configuredPersonaPools, configuredPersonaStatBars } from "../../agents/persona-stat-bars.js";
import { seedNewRoleplayChatTrackerDefaults } from "../../chats/chat-card-setup.js";
import { resolveChatCharacterIds } from "../../chats/chat-records.js";
import { createAgentsStorage } from "../../storage/agents.storage.js";
import { createCharactersStorage } from "../../storage/characters.storage.js";
import { createChatsStorage } from "../../storage/chats.storage.js";
import { createGameStateStorage } from "../../storage/game-state.storage.js";
import type { TrackerWardrobeChangeEvent } from "../agent-result-effects/tracker-wardrobe.js";
import { resolvePersonaContext } from "./retry-agent-context.js";
import { createAgentRetryRunner, type AgentRetryOptions, type AgentRetryRun } from "./run-agent-retry.js";
import {
  keepStoredTrackerValues,
  trackerBackfillBase,
  trackerBackfillReplies,
  type PersonaTrackerSeeds,
} from "./tracker-backfill-state.js";

const DEFAULT_STEP_MESSAGES = 20;
const MIN_STEP_MESSAGES = 5;
const MAX_STEP_MESSAGES = 100;

export type TrackerBackfillRequest = {
  /** Read only the last N messages; undefined reads the whole chat. */
  lastMessages?: number;
  stepMessages: number;
  /** Values the chat has filled in stay; only empty ones are filled. */
  keepFilled: boolean;
};

/** The request's `trackerBackfill`: undefined when it has none, null (a 400) when it is not one the trackers can run. */
export function parseTrackerBackfillRequest(
  raw: unknown,
  agentTypes: readonly string[],
): TrackerBackfillRequest | undefined | null {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { lastMessages, stepMessages = DEFAULT_STEP_MESSAGES, keepFilled = true } = raw as Record<string, unknown>;
  const isCount = (value: unknown, min: number, max: number): value is number =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
  if (lastMessages !== undefined && !isCount(lastMessages, 1, Number.MAX_SAFE_INTEGER)) return null;
  if (!isCount(stepMessages, MIN_STEP_MESSAGES, MAX_STEP_MESSAGES) || typeof keepFilled !== "boolean") return null;
  if (!agentTypes.every((type) => BUILT_IN_TRACKER_AGENT_TYPES.includes(type))) return null;
  return { lastMessages, stepMessages, keepFilled };
}

/** The messages a backfill can read, with their numbers in the chat: from the start marker, hidden ones left out. */
export function trackerBackfillMessages<T extends { extra?: unknown }>(messages: readonly T[], chatMode: string) {
  let start = messages.length - 1;
  while (start > 0 && !parseExtra(messages[start]!.extra).isConversationStart) start--;
  const canHide = chatMode === "conversation" || chatMode === "roleplay";
  return messages
    .map((message, index) => ({ message, number: index + 1 }))
    .slice(Math.max(0, start))
    .filter(({ message }) => !canHide || !isMessageHiddenFromAI(message));
}

export function createTrackerBackfillRunner(db: DB, activeCustomLorebookReadBehindRuns: Set<string>) {
  const chats = createChatsStorage(db);
  const gameStates = createGameStateStorage(db);
  const saveResults = createAgentRetryRunner(db, activeCustomLorebookReadBehindRuns);

  return async function runTrackerBackfill(
    options: AgentRetryOptions,
    run: AgentRetryRun,
    { lastMessages, stepMessages, keepFilled }: TrackerBackfillRequest,
  ): Promise<void> {
    const { chatId, agentTypes } = options;
    const { reply, activeAgentRun } = run;
    const { signal } = run.abortController;

    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");
    /** The chat as it is now: its messages, the reply a re-run saves the trackers on, and the state that reply shows. */
    const readChat = async () => {
      const readable = trackerBackfillMessages(await chats.listMessages(chatId), chat.mode);
      const latest = readable.filter(({ message }) => message.role === "assistant").at(-1)?.message;
      const target = { messageId: latest?.id ?? "", swipeIndex: latest?.activeSwipeIndex ?? 0 };
      activeAgentRun.messageId = latest?.id ?? null;
      activeAgentRun.swipeIndex = latest ? target.swipeIndex : null;
      activeAgentRun.targetPending = false;
      const stored = await gameStates.getForGeneration(chatId, {
        preferLatestVisible: true,
        visibleAnchor: latest ? target : null,
      });
      return { readable, target, stored };
    };
    const { readable, target, stored } = await readChat();
    const history = lastMessages ? readable.slice(-lastMessages) : readable;
    if (history.length === 0) throw new Error("This chat has no messages for the trackers to read.");

    const scratch = withScratchTables(db, [chatsTable, gameStateSnapshots]);
    await scratch.insert(chatsTable).values(await db.select().from(chatsTable));
    const scratchChats = createChatsStorage(scratch);
    const scratchStates = createGameStateStorage(scratch);
    // What the characters wear now is not what they wore then.
    if (!keepFilled) await scratchChats.patchMetadata(chatId, { [CHAT_WARDROBE_METADATA_KEY]: {} });

    const characters = createCharactersStorage(scratch);
    const persona = await resolvePersonaContext(characters, chat);
    const personaFields = await loadPersonaStatsFieldSettings(createAgentsStorage(db));
    const seeds: PersonaTrackerSeeds = {
      bars: configuredPersonaStatBars(persona.personaStats),
      pools: configuredPersonaPools(persona.rpgStats) ?? [],
      customFields: personaCustomFieldSeeds(personaFields.customFields, persona.customFields),
    };
    await seedNewRoleplayChatTrackerDefaults(scratch, chat, resolveChatCharacterIds(chat.characterIds));
    const base = trackerBackfillBase((await scratchStates.getLatest(chatId)) ?? {}, stored, seeds);
    const start = keepStoredTrackerValues(base, stored, base, seeds, keepFilled);
    await scratch.delete(gameStateSnapshots);
    await scratchStates.create({ ...parseGameStateRow(start), chatId, ...target, committed: true });

    const runStep = createAgentRetryRunner(scratch, activeCustomLorebookReadBehindRuns);
    const totals = new Map<string, AgentResult>();
    const questDescriptions = new Map<string, string>();
    /** The latest choice for each outfit and Form. */
    const wardrobe = new Map<string, TrackerWardrobeChangeEvent>();
    const foundLists = new Set<string>();
    const steps = Math.ceil(history.length / stepMessages);
    logger.info("[tracker-backfill] chatId=%s messages=%d steps=%d", chatId, history.length, steps);

    /** Runs these trackers over one stretch and returns the ones that failed, with the reason. */
    const readStretch = async (types: string[], messages: typeof history, firstStep: boolean) => {
      const putBack = await rememberTrackers(scratch, chatId);
      let results: readonly AgentResult[] = [];
      const outfits: TrackerWardrobeChangeEvent[] = [];
      const lists: string[] = [];
      const output = createGenerationEventSink({
        onEvent: (event) => {
          if (event.type === "wardrobe_changed") {
            outfits.push(...(event.data as { changes: TrackerWardrobeChangeEvent[] }).changes);
          } else if (event.type === "game_state_patch") {
            const { playerStats } = event.data as { playerStats?: Record<string, unknown> };
            for (const [list, rows] of Object.entries(playerStats ?? {})) {
              if (Array.isArray(rows) && rows.length > 0) lists.push(list);
            }
          } else if (
            event.type === "agent_debug" ||
            event.type === "agent_progress" ||
            (event.type === "agent_warning" && firstStep)
          ) {
            sendSseEvent(reply, event);
          }
        },
        onFinish: () => {},
      });
      try {
        await runStep(
          {
            ...options,
            agentTypes: types,
            backfillStep: {
              messages: messages.map(({ message }) => message),
              target,
              onResults: (stepResults) => (results = stepResults),
            },
          },
          { ...run, reply: output, activeAgentRun: { ...activeAgentRun } },
        );
      } catch (error) {
        signal.throwIfAborted();
        logger.warn(error, "[tracker-backfill] Step failed chatId=%s", chatId);
        // Some of the answers may be in the state already. It goes back, and all of these trackers read again.
        await putBack();
        return { failed: types, reason: error instanceof Error ? error.message : "" };
      }
      signal.throwIfAborted();
      for (const change of outfits) wardrobe.set(`${change.slot}:${change.characterId}`, change);
      for (const list of lists) foundLists.add(list);
      const read = results.filter((result) => result.success);
      for (const result of read) {
        const sofar = totals.get(result.agentType);
        totals.set(result.agentType, {
          ...result,
          tokensUsed: result.tokensUsed + (sofar?.tokensUsed ?? 0),
          durationMs: result.durationMs + (sofar?.durationMs ?? 0),
        });
        if (result.agentType !== "quest") continue;
        for (const { questName, description } of normalizeQuestUpdates(
          (result.data as { updates?: unknown } | null)?.updates,
        )) {
          questDescriptions.set(questName, description || questDescriptions.get(questName) || "");
        }
      }
      return {
        // Also a tracker without a result, such as one whose connection is gone.
        failed: types.filter((type) => !read.some((result) => result.agentType === type)),
        reason: results.find((result) => !result.success)?.error ?? "",
      };
    };

    let progress = {};
    for (let step = 0; step < steps; step++) {
      const messages = history.slice(step * stepMessages, (step + 1) * stepMessages);
      const range = { from: messages[0]!.number, to: messages.at(-1)!.number };
      progress = { step: step + 1, steps, ...range };
      sendSseEvent(reply, { type: "tracker_backfill_progress", data: progress });
      let outcome = await readStretch(agentTypes, messages, step === 0);
      if (outcome.failed.length > 0) outcome = await readStretch(outcome.failed, messages, false);
      if (outcome.failed.length === 0) continue;
      logger.warn(
        "[tracker-backfill] Stopped at messages %d-%d chatId=%s trackers=%s: %s",
        range.from,
        range.to,
        chatId,
        outcome.failed.join(", "),
        outcome.reason,
      );
      sendSseEvent(reply, {
        type: "error",
        data: `The trackers could not read messages ${range.from}-${range.to}, so nothing was saved. ${outcome.reason}`.trim(),
        trackerBackfill: { ...range, reason: outcome.reason },
      });
      return;
    }

    // Read again: the person may have changed a tracker or an outfit meanwhile.
    const { stored: latest } = await readChat();
    const { metadata } = (await chats.getById(chatId)) ?? chat;
    const end = await scratchStates.getLatest(chatId);
    const worn = (await scratchChats.getById(chatId))?.metadata;
    const changes: TrackerWardrobeChangeEvent[] = [];
    for (const change of wardrobe.values()) {
      const picked = hasPick(metadata, change);
      if (keepFilled && picked) continue;
      const hidden =
        change.slot === "outfit" &&
        change.itemName &&
        !resolveActiveWardrobe(
          cardWardrobe((await characters.getById(change.characterId))?.data),
          readPick(worn, change.characterId),
        ).outfit;
      // A Form put on later hides the card's own outfit. Named again after the Form, it would be worn over it.
      if (!hidden) changes.push(change);
      else if (picked) changes.push({ ...change, itemName: null });
    }
    signal.throwIfAborted();
    const replies = trackerBackfillReplies(
      keepStoredTrackerValues(end ?? start, latest, base, seeds, keepFilled),
      latest,
      {
        questDescriptions,
        foundLists,
        wardrobe: changes,
      },
      keepFilled,
    );
    // From here a stop would leave half of it saved, so it no longer counts, and the screen is told.
    sendSseEvent(reply, { type: "tracker_backfill_progress", data: { ...progress, saving: true } });
    const save = async () => {
      const putBack = await rememberTrackers(db, chatId);
      const events: Parameters<typeof sendSseEvent>[1][] = [];
      try {
        await saveResults(
          {
            ...options,
            backfillResults: {
              results: [...totals.values()].map((result) => ({ ...result, data: replies[result.agentType] })),
              replaceQuests: !keepFilled && questDescriptions.size > 0,
            },
          },
          {
            ...run,
            reply: createGenerationEventSink({ onEvent: (event) => events.push(event), onFinish: () => {} }),
            abortController: new AbortController(),
          },
        );
      } catch (error) {
        logger.error(error, "[tracker-backfill] Could not save chatId=%s", chatId);
        await putBack();
        const reason = error instanceof Error ? error.message : "";
        throw new Error(`The trackers could not be saved, so nothing has changed. ${reason}`.trim());
      }
      for (const event of events) sendSseEvent(reply, event);
    };
    await (activeAgentRun.saving = save());
  };
}

/**
 * Returns a call that puts the chat's trackers back to what they are now. It writes only what changed since: deleting a
 * state would delete its game checkpoints too.
 */
async function rememberTrackers(db: DB, chatId: string): Promise<() => Promise<void>> {
  const chats = createChatsStorage(db);
  const readStates = (from: DB) => from.select().from(gameStateSnapshots).where(eq(gameStateSnapshots.chatId, chatId));
  const readMetadata = async () => parseExtra((await chats.getById(chatId))?.metadata);
  const states = await readStates(db);
  const metadata = await readMetadata();
  return async () => {
    await db.transaction(async (tx) => {
      const changed = new Map((await readStates(tx)).map((row) => [row.id, row]));
      for (const row of states) {
        const now = changed.get(row.id);
        changed.delete(row.id);
        if (!now) await tx.insert(gameStateSnapshots).values(row);
        else if (!isDeepStrictEqual(now, row)) {
          await tx.update(gameStateSnapshots).set(row).where(eq(gameStateSnapshots.id, row.id));
        }
      }
      for (const id of changed.keys()) await tx.delete(gameStateSnapshots).where(eq(gameStateSnapshots.id, id));
    });
    if (isDeepStrictEqual(await readMetadata(), metadata)) return;
    // What the trackers' results write next to the states.
    await chats.patchMetadata(chatId, {
      [CHAT_WARDROBE_METADATA_KEY]: metadata[CHAT_WARDROBE_METADATA_KEY],
      gameJournal: metadata.gameJournal,
      gameNpcs: metadata.gameNpcs,
      gameMap: metadata.gameMap,
      gameMaps: metadata.gameMaps,
      activeGameMapId: metadata.activeGameMapId,
    });
  };
}

function readPick(chatMetadata: unknown, characterId: string) {
  const metadata = parseExtra(chatMetadata);
  return (
    readChatWardrobePick(metadata, "character", characterId) ?? readChatWardrobePick(metadata, "persona", characterId)
  );
}

/** The chat already had an outfit, or a Form, picked for this card before the run. */
function hasPick(chatMetadata: unknown, { characterId, slot }: TrackerWardrobeChangeEvent): boolean {
  const pick = readPick(chatMetadata, characterId);
  return slot === "form" ? !!pick?.formId : !!pick?.outfitId || !!pick?.outfitOff;
}
