import type { MacroContext } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { resolveActiveCharacterIds } from "../../routes/generate/generate-route-utils.js";
import { personaPromptFields, resolveChatUserIdentity } from "../chat-user-identity.js";
import { cardPromptText } from "../prompt/card-text.js";
import {
  buildPromptMacroContext,
  normalizeChatMacroVariables,
  resolveCharacterMacroData,
} from "../prompt/macro-context.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { parseCharacterIds } from "../storage/chats.storage.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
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
}

/**
 * Load the game-state snapshot that applies to the summarized chunk:
 * - For historical ranges/combine blocks, anchor to the range-end message (or the latest
 *   snapshot on or before it) so current-day tracker state never leaks into early-chat ranges.
 * - For rolling/automatic summaries at the end of the chat, use the live generation snapshot.
 */
async function resolveSummaryWorldState(args: {
  db: DB;
  chatId: string;
  allMessages: readonly SummaryContextMessage[];
  rangeEndIndex?: number;
  isHistoricalRange: boolean;
}): Promise<MacroContext["worldState"]> {
  const gameStateStore = createGameStateStorage(args.db);
  if (!args.isHistoricalRange) {
    return gameStateStore.getForGeneration(args.chatId);
  }
  if (args.rangeEndIndex === undefined || args.rangeEndIndex < 1 || args.allMessages.length === 0) {
    return null;
  }
  const clampedEnd = Math.min(args.allMessages.length, Math.max(1, Math.trunc(args.rangeEndIndex)));
  const endMessage = args.allMessages[clampedEnd - 1];
  if (endMessage) {
    const exact = await gameStateStore.getByChatAndMessage(
      args.chatId,
      endMessage.id,
      typeof endMessage.activeSwipeIndex === "number" ? endMessage.activeSwipeIndex : 0,
    );
    if (exact) return exact;
  }
  const prefixIds = args.allMessages.slice(0, clampedEnd).map((message) => message.id);
  if (prefixIds.length === 0) return null;
  return (
    (await gameStateStore.getLatestCommittedForMessages(args.chatId, prefixIds)) ??
    (await gameStateStore.getLatestForMessages(args.chatId, prefixIds)) ??
    null
  );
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
  isHistoricalRange: boolean;
  macroSources?: readonly string[];
  model?: string;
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
      isHistoricalRange: args.isHistoricalRange,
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
    macroSources: args.macroSources,
    nameCharacterReferences: true,
  });

  const defaultCharacterName =
    allCharacterIds.length === 1 ? (characterNames.get(allCharacterIds[0]!) ?? null) : null;

  return {
    macroContext,
    messageNumbers,
    chatLogOptions: {
      messageNumbers,
      characterNames,
      defaultCharacterName,
      personaName,
      rosterCharacterIds: allCharacterIds,
    },
  };
}
