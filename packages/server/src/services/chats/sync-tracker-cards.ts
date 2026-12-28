import {
  characterTrackerCustomFieldDefaultsToRecord,
  clamp,
  clampEditedPersonaStat,
  comparableFieldName,
  isJsonRecord,
  isNamedTrackerRow,
  isTrackerFieldLocked,
  normalizePersonaStats,
  normalizeTrackerFieldLocksForState,
  personaCustomFieldSeeds,
  personaStatMin,
  personaStatTrackerLockKey,
  type CharacterStat,
  type ChatMode,
  type PlayerStats,
  type PresentCharacter,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import {
  buildTrackerCharacterLookup,
  parseGameStateRow,
  parseSnapshotPlayerStats,
} from "../../routes/generate/generate-route-utils.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import { loadShownTrackers } from "../generation/shown-trackers.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { parseChatMetadata, parseSnapshotJson, resolveChatCharacterIds } from "./chat-records.js";

type SyncedChat = Parameters<typeof resolveChatUserIdentity>[1] & { metadata?: unknown; characterIds?: unknown };

export interface TrackerCardSync {
  /** The game-state fields to save; empty when the trackers match the cards. */
  fields: { personaStats?: CharacterStat[]; playerStats?: PlayerStats; presentCharacters?: PresentCharacter[] };
  /** Names of the bars and fields it adds; a character's field is named with its character. */
  added: string[];
  /** Names of the bars that take another maximum, color or clamped value. */
  updated: string[];
}

/** The rows whose name `taken` doesn't have. One without a name can't be told apart, so it is left out. */
function missingRows<T extends { name: string }>(rows: readonly T[], taken: readonly string[]): T[] {
  const names = new Set(taken.map(comparableFieldName));
  return rows.filter((row) => isNamedTrackerRow(row) && !names.has(comparableFieldName(row.name)));
}

/**
 * What "Sync from card" (#11941) changes in a chat's tracker state: bars and custom fields that the cards have and the
 * chat doesn't, and the maximum and color of the bars both have. Values the chat has stay, clamped to a changed
 * maximum or the card's minimum unless locked, and so does every row only the chat has.
 */
export async function resolveTrackerCardSync(
  db: DB,
  chat: SyncedChat,
  row: Record<string, unknown>,
): Promise<TrackerCardSync> {
  const sync: TrackerCardSync = { fields: {}, added: [], updated: [] };
  const state = parseGameStateRow(row);
  const metadata = parseChatMetadata(chat.metadata);
  const { activeAgentIds, personaFieldSettings } = await loadShownTrackers(db, {
    chatMode: chat.mode as ChatMode | null | undefined,
    activeAgentIds: metadata.enableAgents && Array.isArray(metadata.activeAgentIds) ? metadata.activeAgentIds : [],
  });
  const charactersStore = createCharactersStorage(db);

  if (activeAgentIds.includes("persona-stats")) {
    const persona = await resolveChatUserIdentity(charactersStore, chat);
    const { fieldsOn, customFields } = personaFieldSettings;

    const personaStats = normalizePersonaStats(persona?.personaStats);
    if (fieldsOn.includes("stats") && personaStats?.enabled) {
      const locks = normalizeTrackerFieldLocksForState(state.fieldLocks, state);
      const saved = Array.isArray(state.personaStats) ? state.personaStats : [];
      const bars = saved.map((bar, index) => {
        if (!isNamedTrackerRow(bar)) return bar;
        const name = comparableFieldName(bar.name);
        // A card may tell two bars apart by case alone.
        const card =
          personaStats.bars.find((candidate) => candidate.name === bar.name) ??
          personaStats.bars.find((candidate) => comparableFieldName(candidate.name) === name);
        if (!card) return bar;
        const locked = (field: "value" | "max") =>
          isTrackerFieldLocked(locks, personaStatTrackerLockKey(bar, field, index));
        const max = locked("max") ? bar.max : card.max;
        // A bar with a minimum is always kept inside the card's: the chat doesn't know if the minimum changed.
        const sameBounds = max === bar.max && card.min === undefined;
        const value = locked("value") || sameBounds ? bar.value : clamp(bar.value, personaStatMin(card, max), max);
        if (max === bar.max && value === bar.value && card.color === bar.color) return bar;
        sync.updated.push(bar.name);
        return { ...bar, value, max, color: card.color };
      });
      const missing = missingRows(
        personaStats.bars,
        saved.filter(isNamedTrackerRow).map((bar) => bar.name),
      ).map((bar) => {
        const { name, value, max, color } = clampEditedPersonaStat(bar, bar);
        return { name, value, max, color };
      });
      sync.added.push(...missing.map((bar) => bar.name));
      if (sync.updated.length > 0 || missing.length > 0) sync.fields.personaStats = [...bars, ...missing];
    }

    if (fieldsOn.includes("customFields")) {
      const playerStats = parseSnapshotPlayerStats(state);
      const saved = Array.isArray(playerStats.personaCustomFields) ? playerStats.personaCustomFields : [];
      const missing = missingRows(
        personaCustomFieldSeeds(customFields, persona?.customFields),
        saved.filter(isNamedTrackerRow).map((field) => field.name),
      );
      sync.added.push(...missing.map((field) => field.name));
      if (missing.length > 0) {
        sync.fields.playerStats = { ...playerStats, personaCustomFields: [...saved, ...missing] };
      }
    }
  }

  if (activeAgentIds.includes("character-tracker") && state.presentCharacters.length > 0) {
    const cards: Array<{ characterId: string; name: string; fields: Record<string, string> }> = [];
    for (const characterId of resolveChatCharacterIds(chat.characterIds)) {
      const card = parseSnapshotJson<unknown>((await charactersStore.getById(characterId))?.data, null);
      if (!isJsonRecord(card)) continue;
      const extensions = isJsonRecord(card.extensions) ? card.extensions : {};
      cards.push({
        characterId,
        name: typeof card.name === "string" ? card.name : "",
        fields: characterTrackerCustomFieldDefaultsToRecord(extensions.trackerCustomFieldDefaults),
      });
    }
    const findCard = buildTrackerCharacterLookup(cards);
    const characters = state.presentCharacters.map((character) => {
      if (!isJsonRecord(character)) return character;
      const card = findCard(character) as (typeof cards)[number] | null;
      const saved = isJsonRecord(character.customFields) ? (character.customFields as Record<string, string>) : {};
      const missing = missingRows(
        Object.entries(card?.fields ?? {}).map(([name, value]) => ({ name, value })),
        Object.keys(saved),
      );
      if (missing.length === 0) return character;
      sync.added.push(...missing.map((field) => `${field.name} (${character.name})`));
      return {
        ...character,
        customFields: Object.fromEntries([
          ...Object.entries(saved),
          ...missing.map(({ name, value }) => [name, value]),
        ]),
      };
    });
    if (characters.some((character, index) => character !== state.presentCharacters[index])) {
      sync.fields.presentCharacters = characters;
    }
  }

  return sync;
}
