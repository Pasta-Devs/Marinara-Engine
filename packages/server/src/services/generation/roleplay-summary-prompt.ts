import {
  omitCharacterTrackerFields,
  resolveMacros,
  type ChatSummaryContextSources,
  type MacroContext,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { parseGameStateRow, resolveActiveCharacterIds } from "../../routes/generate/generate-route-utils.js";
import {
  buildCurrentGameStateJson,
  loadCharacterTrackerFieldsOff,
  trackerSectionsForPicked,
} from "../agents/agent-tracker-context.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { personaPromptFields, resolveChatUserIdentity } from "../chat-user-identity.js";
import { cardPromptText } from "../prompt/card-text.js";
import { loadCharacterPromptInfo } from "./character-prompt-context.js";
import {
  buildSummaryContextBlock,
  collectSummarySceneChanges,
  scanSummaryLorebookEntries,
  type SummaryLorebookEntry,
  type SummaryPersonaContext,
} from "./summary-context-sources.js";
import {
  buildPromptMacroContext,
  normalizeChatMacroVariables,
  resolveCharacterMacroData,
  resolvePromptMessageMacros,
} from "../prompt/macro-context.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { parseCharacterIds } from "../storage/chats.storage.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import type { RoleplaySummaryChatLogOptions } from "./roleplay-summary-runtime.js";

export interface SummaryContextMessage {
  id: string;
  role: string;
  content: string;
  characterId?: string | null;
  activeSwipeIndex?: number | null;
  extra?: unknown;
}

export interface RoleplaySummaryPromptContext {
  macroContext: MacroContext;
  chatLogOptions: RoleplaySummaryChatLogOptions;
  messageNumbers: Map<string, number>;
  /** Resolve per-message macros (such as {{char}} and {{user}}) against each message's own speaker. */
  resolveHistoryMessages: <T extends SummaryContextMessage>(messages: readonly T[]) => T[];
  /** The Context Sources block for the request's user message; empty when no sources were asked for. */
  contextBlock: string;
}

/**
 * Load the game-state snapshot that applies to the summarized chunk:
 * - Whenever a range end index is known (historical range, backfill, combine, or automatic
 *   rolling batch), anchor to that range-end message and its active swipe (or the latest
 *   snapshot on or before it) so later turns or newer tracker updates never leak into the batch.
 * - Fall back to the live generation snapshot only when no range end is available (e.g. combining
 *   unranged legacy summaries).
 */
async function resolveSummaryWorldState(args: {
  db: DB;
  chatId: string;
  allMessages: readonly SummaryContextMessage[];
  rangeEndIndex?: number;
}): Promise<MacroContext["worldState"]> {
  const gameStateStore = createGameStateStorage(args.db);
  if (args.rangeEndIndex === undefined) {
    return gameStateStore.getForGeneration(args.chatId);
  }
  if (args.rangeEndIndex < 1 || args.allMessages.length === 0) {
    return null;
  }
  const clampedEnd = Math.min(args.allMessages.length, Math.max(1, Math.trunc(args.rangeEndIndex)));
  const prefixAnchors = [
    { messageId: "", swipeIndex: 0 },
    ...args.allMessages.slice(0, clampedEnd).map((message) => ({
      messageId: message.id,
      swipeIndex: typeof message.activeSwipeIndex === "number" ? message.activeSwipeIndex : 0,
    })),
  ];
  return gameStateStore.getLatestActiveSwipeForPrefix(args.chatId, prefixAnchors);
}

/**
 * Build the shared macro context and transcript speaker/visibility metadata for manual,
 * range, backfill, combine, and automatic Roleplay Chat Summary calls.
 */
export async function buildRoleplaySummaryPromptContext(args: {
  db: DB;
  chat: {
    id: string;
    mode?: string | null;
    characterIds?: string | null;
    personaId?: string | null;
    personaCharacterId?: string | null;
  };
  chatMeta: Record<string, unknown>;
  allMessages: readonly SummaryContextMessage[];
  selectedMessages?: readonly SummaryContextMessage[];
  rangeEndIndex?: number;
  macroSources?: readonly string[];
  model?: string;
  /** Summarize, Range, Backfill and automatic runs pass these; Combine does not, so it gets no context block. */
  contextSources?: ChatSummaryContextSources;
}): Promise<RoleplaySummaryPromptContext> {
  const charStore = createCharactersStorage(args.db);
  const allCharacterIds = parseCharacterIds(args.chat.characterIds ?? null);
  const activeCharacterIds = resolveActiveCharacterIds(allCharacterIds, args.chatMeta, {
    mode: args.chat.mode ?? "roleplay",
    allowEmpty: true,
  });

  const messageNumbers = new Map<string, number>();
  for (let index = 0; index < args.allMessages.length; index += 1) {
    messageNumbers.set(args.allMessages[index]!.id, index + 1);
  }

  const speakerCharacterIds = new Set<string>(allCharacterIds);
  for (const message of args.selectedMessages ?? []) {
    if (message.characterId) speakerCharacterIds.add(message.characterId);
  }

  const [identity, speakerMacroData, worldState] = await Promise.all([
    resolveChatUserIdentity(charStore, {
      id: args.chat.id,
      mode: args.chat.mode ?? "roleplay",
      personaId: args.chat.personaId ?? null,
      personaCharacterId: args.chat.personaCharacterId ?? null,
    }),
    speakerCharacterIds.size > 0
      ? resolveCharacterMacroData(args.db, [...speakerCharacterIds], args.chat.id)
      : Promise.resolve(null),
    resolveSummaryWorldState({
      db: args.db,
      chatId: args.chat.id,
      allMessages: args.allMessages,
      rangeEndIndex: args.rangeEndIndex,
    }),
  ]);

  const characterNames = new Map<string, string>();
  if (speakerMacroData) {
    for (const [id, profile] of speakerMacroData.profilesById) {
      if (profile.name.trim()) {
        characterNames.set(id, profile.name.trim());
      }
    }
  }

  const personaName = identity?.name?.trim() || "User";
  const personaDescription = identity ? cardPromptText(identity.description) : "";
  const personaFields = identity ? personaPromptFields(identity, { includeWardrobe: false }) : undefined;

  const sourceMessages = args.selectedMessages?.length ? args.selectedMessages : args.allMessages;
  const lastInput = [...sourceMessages].reverse().find((message) => message.role === "user")?.content;

  const combinedMacroSources = [
    ...(args.macroSources ?? []),
    ...(args.selectedMessages ?? []).map((message) => message.content),
  ];

  const macroContext = await buildPromptMacroContext({
    db: args.db,
    chatId: args.chat.id,
    characterIds: activeCharacterIds.length > 0 ? activeCharacterIds : allCharacterIds,
    groupCharacterIds: activeCharacterIds,
    personaName,
    personaPhoneticName: identity?.phoneticName,
    personaDescription,
    personaFields,
    variables: {},
    localVariables: normalizeChatMacroVariables(args.chatMeta.macroVariables),
    groupScenarioOverrideText:
      typeof args.chatMeta.groupScenarioText === "string" && args.chatMeta.groupScenarioText.trim()
        ? args.chatMeta.groupScenarioText.trim()
        : null,
    lastInput,
    model: args.model,
    worldState,
    macroSources: combinedMacroSources,
    nameCharacterReferences: true,
  });

  const defaultCharacterName = allCharacterIds.length === 1 ? (characterNames.get(allCharacterIds[0]!) ?? null) : null;
  const profilesById = speakerMacroData?.profilesById;
  const resolveHistoryMessages = <T extends SummaryContextMessage>(messages: readonly T[]): T[] => {
    const basePreviewCtx: MacroContext = {
      ...macroContext,
      variables: { ...macroContext.variables },
      localVariables: macroContext.localVariables ? { ...macroContext.localVariables } : undefined,
    };
    return messages.map((message) => {
      if (!message.content.includes("{{")) return message;
      let messageCtx = basePreviewCtx;
      if (message.role === "user") {
        const extra = parseJsonRecord(message.extra);
        const snapshot =
          extra.personaSnapshot && typeof extra.personaSnapshot === "object" && !Array.isArray(extra.personaSnapshot)
            ? (extra.personaSnapshot as Record<string, unknown>)
            : null;
        const snapshotName = typeof snapshot?.name === "string" ? snapshot.name.trim() : "";
        if (snapshotName) {
          messageCtx = {
            ...basePreviewCtx,
            user: snapshotName,
            userPhonetic: snapshotName,
          };
        }
      }
      return resolvePromptMessageMacros([message], messageCtx, profilesById, { trimResult: false })[0]!;
    });
  };

  let contextBlock = "";
  if (args.contextSources) {
    const sources = args.contextSources;
    // Every character in the chat, disabled ones too: a Backfill may cover a scene they were in (#10946).
    const roster = allCharacterIds.map((id) => ({ id, name: characterNames.get(id) ?? "" }));
    const characterCards =
      sources.characters === "off"
        ? []
        : await loadCharacterPromptInfo({
            chars: charStore,
            characterIds: allCharacterIds,
            chatMode: args.chat.mode ?? "roleplay",
            chatId: args.chat.id,
          });
    const resolvePersonaText = (value: string | undefined) =>
      value?.includes("{{") ? resolveMacros(value, macroContext).trim() : (value ?? "").trim();
    const persona: SummaryPersonaContext | null =
      identity && sources.persona !== "off"
        ? {
            name: personaName,
            description: resolvePersonaText(personaDescription),
            personality: resolvePersonaText(personaFields?.personality) || undefined,
            backstory: resolvePersonaText(personaFields?.backstory) || undefined,
            appearance: resolvePersonaText(personaFields?.appearance) || undefined,
            scenario: resolvePersonaText(personaFields?.scenario) || undefined,
            publicFace: resolvePersonaText(personaFields?.publicFace) || undefined,
          }
        : null;
    let trackerStateJson: string | null = null;
    let sceneChanges: ReturnType<typeof collectSummarySceneChanges> = [];
    if (sources.trackerData) {
      const sections = trackerSectionsForPicked(sources.trackerDataSections);
      // Fields switched off in the Character Tracker's settings stay out of every prompt (#10266).
      const fieldsOff = await loadCharacterTrackerFieldsOff(createAgentsStorage(args.db));
      const toState = (row: unknown) => {
        if (!row || typeof row !== "object") return null;
        const state = parseGameStateRow(row as Record<string, unknown>) as unknown as Record<string, unknown>;
        return fieldsOff.length > 0 && Array.isArray(state.presentCharacters)
          ? { ...state, presentCharacters: omitCharacterTrackerFields(state.presentCharacters, fieldsOff) }
          : state;
      };
      // worldState is the snapshot as of the range's last message (resolveSummaryWorldState).
      trackerStateJson = buildCurrentGameStateJson(toState(worldState), sections);
      const rangeMessages = args.selectedMessages ?? [];
      if (sections.has("scene") && rangeMessages.length > 1) {
        const committed = await createGameStateStorage(args.db).getCommittedForMessages(args.chat.id, [
          ...rangeMessages,
        ]);
        sceneChanges = collectSummarySceneChanges(
          rangeMessages.map((message) => ({
            messageNumber: messageNumbers.get(message.id) ?? 0,
            state: toState(committed.get(message.id)),
          })),
        );
      }
    }
    // A copy, so macro side effects in lorebook entries ({{setvar}}) never reach the summary prompt.
    const isolatedMacroContext = (): MacroContext => ({
      ...macroContext,
      variables: { ...macroContext.variables },
      localVariables: macroContext.localVariables ? { ...macroContext.localVariables } : undefined,
    });
    let lorebookEntries: SummaryLorebookEntry[] = [];
    if (sources.lorebookEntries && args.selectedMessages?.length) {
      const lorebookMacroContext = isolatedMacroContext();
      lorebookEntries = await scanSummaryLorebookEntries({
        db: args.db,
        chat: args.chat,
        chatMeta: args.chatMeta,
        // The messages as the chat log sends them, macros resolved.
        messages: resolveHistoryMessages(args.selectedMessages),
        gameState:
          worldState && typeof worldState === "object"
            ? (parseGameStateRow(worldState as Record<string, unknown>) as unknown as Record<string, unknown>)
            : null,
        // Every chat character, as the cast list; a persona that is one of them counts as a character.
        characterIds:
          identity?.source === "character" && !allCharacterIds.includes(identity.id)
            ? [...allCharacterIds, identity.id]
            : allCharacterIds,
        personaId: identity && identity.source !== "character" ? identity.id : null,
        resolveContent: (value) => (value.includes("{{") ? resolveMacros(value, lorebookMacroContext) : value),
      });
    }
    // The chat's current author notes, as the Lorebook Keeper gets them on every run.
    const rawAuthorNotes = typeof args.chatMeta.authorNotes === "string" ? args.chatMeta.authorNotes : "";
    const authorNotes =
      sources.authorNotes && rawAuthorNotes.trim()
        ? resolveMacros(rawAuthorNotes, isolatedMacroContext(), { trimResult: false }).trim() || null
        : null;
    contextBlock = buildSummaryContextBlock({
      sources,
      characters: roster,
      characterCards,
      persona,
      authorNotes,
      trackerStateJson,
      sceneChanges,
      lorebookEntries,
    });
  }

  return {
    macroContext,
    messageNumbers,
    resolveHistoryMessages,
    contextBlock,
    chatLogOptions: {
      messageNumbers,
      characterNames,
      defaultCharacterName,
      personaName,
      rosterCharacterIds: allCharacterIds,
    },
  };
}
