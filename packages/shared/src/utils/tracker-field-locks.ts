import type {
  CharacterStat,
  CustomTrackerField,
  GameState,
  InventoryItem,
  InventoryTrackerRow,
  PlayerStats,
  PresentCharacter,
  QuestProgress,
  TrackerFieldLocks,
  TrackerHiddenFields,
  WorldCustomField,
} from "../types/game-state.js";
import {
  DEFAULT_WORLD_CUSTOM_FIELD_ICON,
  normalizeWorldCustomFields,
} from "../constants/tracker-custom-field-icons.js";
import { excludeInventoryTrackerCarriedDuplicates } from "./inventory-tracker-rows.js";
import { isTrackerRowsUpdate, personaStatComparableName, resolveTrackerRowsUpdate } from "./tracker-updates.js";
import { normalizeTextForMatch } from "./text-matching.js";
import { isJsonRecord } from "./json-record.js";

type WorldTrackerField = "date" | "time" | "location" | "weather" | "temperature";
type TextCharacterField = "emoji" | "name" | "mood" | "appearance" | "outfit" | "thoughts";
type StatField = "name" | "value" | "max";
type InventoryField = "name" | "quantity" | "description" | "location";
type InventoryTrackerField = "name" | "qty" | "description" | "location";
export type InventoryTrackerGroup = "currencies" | "equipped" | "inventory";
type QuestField = "name" | "completed" | "currentStage";
type QuestObjectiveField = "text" | "completed";
type CustomTrackerFieldKey = "name" | "value";
type NamedLockRow = { name?: string | null };
type ObjectiveLockRow = { text?: string | null };

const PLAYER_STATS_FALLBACK: PlayerStats = {
  stats: [],
  attributes: null,
  skills: {},
  inventory: [],
  activeQuests: [],
  status: "",
};

function encodeSegment(value: string | number | null | undefined) {
  const text = String(value ?? "").trim();
  return encodeURIComponent(text || "_").replace(/\./g, "%2E");
}

function normalizeComparableText(value: unknown) {
  return typeof value === "string"
    ? value.normalize("NFKC").trim().toLocaleLowerCase("en-US").replace(/\s+/gu, " ")
    : "";
}

function stableIndexRef(index: number | null | undefined) {
  return typeof index === "number" && Number.isSafeInteger(index) && index >= 0 ? index : 0;
}

function namedRowLockRef(rowOrIndex: NamedLockRow | number | null | undefined, index?: number) {
  if (typeof rowOrIndex !== "number") {
    const name = typeof rowOrIndex?.name === "string" ? rowOrIndex.name.trim() : "";
    if (name) return `name:${encodeSegment(name)}`;
  }
  return `index:${stableIndexRef(typeof rowOrIndex === "number" ? rowOrIndex : index)}`;
}

function objectiveLockRef(rowOrIndex: ObjectiveLockRow | number | null | undefined, index?: number) {
  if (typeof rowOrIndex !== "number") {
    const text = typeof rowOrIndex?.text === "string" ? rowOrIndex.text.trim() : "";
    if (text) return `text:${encodeSegment(text)}`;
  }
  return `index:${stableIndexRef(typeof rowOrIndex === "number" ? rowOrIndex : index)}`;
}

function replaceLockKey(locks: TrackerFieldLocks, legacyKey: string, stableKey: string) {
  if (locks[legacyKey] !== true || legacyKey === stableKey) return;
  locks[stableKey] = true;
  delete locks[legacyKey];
}

export function normalizeTrackerFieldLocks(value: unknown): TrackerFieldLocks {
  if (!isJsonRecord(value)) return {};
  const locks: TrackerFieldLocks = {};
  for (const [key, enabled] of Object.entries(value)) {
    if (!key || enabled !== true) continue;
    locks[key] = true;
  }
  return locks;
}

export function normalizeTrackerHiddenFields(value: unknown): TrackerHiddenFields {
  if (!isJsonRecord(value)) return {};
  const hiddenFields: TrackerHiddenFields = {};
  for (const [key, enabled] of Object.entries(value)) {
    if (!key || enabled !== true) continue;
    hiddenFields[key] = true;
  }
  return hiddenFields;
}

export function parseTrackerFieldLocks(value: unknown): TrackerFieldLocks {
  if (typeof value === "string") {
    try {
      return normalizeTrackerFieldLocks(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return normalizeTrackerFieldLocks(value);
}

export function parseTrackerHiddenFields(value: unknown): TrackerHiddenFields {
  if (typeof value === "string") {
    try {
      return normalizeTrackerHiddenFields(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return normalizeTrackerHiddenFields(value);
}

export function trackerFieldLocksAreEmpty(locks: TrackerFieldLocks | null | undefined) {
  return !locks || !Object.values(locks).some(Boolean);
}

export function trackerHiddenFieldsAreEmpty(hiddenFields: TrackerHiddenFields | null | undefined) {
  return !hiddenFields || !Object.values(hiddenFields).some(Boolean);
}

export function trackerFieldLocksAreEqual(
  left: TrackerFieldLocks | null | undefined,
  right: TrackerFieldLocks | null | undefined,
) {
  const leftLocks = normalizeTrackerFieldLocks(left);
  const rightLocks = normalizeTrackerFieldLocks(right);
  const leftKeys = Object.keys(leftLocks);
  const rightKeys = Object.keys(rightLocks);
  return leftKeys.length === rightKeys.length && leftKeys.every((key) => rightLocks[key] === true);
}

export function isTrackerFieldLocked(locks: TrackerFieldLocks | null | undefined, key: string) {
  return locks?.[key] === true;
}

export function isTrackerFieldHidden(hiddenFields: TrackerHiddenFields | null | undefined, key: string) {
  return hiddenFields?.[key] === true;
}

export function toggleTrackerFieldLock(locks: TrackerFieldLocks | null | undefined, key: string) {
  const next = normalizeTrackerFieldLocks(locks);
  if (next[key]) {
    delete next[key];
  } else {
    next[key] = true;
  }
  return next;
}

export function toggleTrackerFieldHidden(hiddenFields: TrackerHiddenFields | null | undefined, key: string) {
  const next = normalizeTrackerHiddenFields(hiddenFields);
  if (next[key]) {
    delete next[key];
  } else {
    next[key] = true;
  }
  return next;
}

export function removeTrackerArrayItemLocks(
  locks: TrackerFieldLocks | null | undefined,
  prefix: string,
  removedIndex: number,
) {
  return removeIndexedTrackerLocks(locks, prefix.trim() ? `${prefix.trim()}.` : "", removedIndex);
}

function removeIndexedTrackerLocks(
  locks: TrackerFieldLocks | null | undefined,
  indexedPrefix: string,
  removedIndex: number,
) {
  const normalized = normalizeTrackerFieldLocks(locks);
  if (!Number.isSafeInteger(removedIndex) || removedIndex < 0 || !indexedPrefix.trim()) return normalized;

  const next: TrackerFieldLocks = {};

  for (const [key, enabled] of Object.entries(normalized)) {
    if (enabled !== true) continue;
    if (!key.startsWith(indexedPrefix)) {
      next[key] = true;
      continue;
    }

    const suffix = key.slice(indexedPrefix.length);
    const match = /^(\d+)(\.|$)/.exec(suffix);
    if (!match) {
      next[key] = true;
      continue;
    }

    const indexText = match[1] ?? "";
    const index = Number(indexText);
    if (!Number.isSafeInteger(index)) {
      next[key] = true;
      continue;
    }
    if (index === removedIndex) continue;
    if (index < removedIndex) {
      next[key] = true;
      continue;
    }

    next[`${indexedPrefix}${index - 1}${suffix.slice(indexText.length)}`] = true;
  }

  return next;
}

export function removeTrackerFieldLockPrefix(locks: TrackerFieldLocks | null | undefined, prefix: string) {
  const normalized = normalizeTrackerFieldLocks(locks);
  const lockPrefix = prefix.trim();
  if (!lockPrefix) return normalized;

  const childPrefix = `${lockPrefix}.`;
  const next: TrackerFieldLocks = {};
  for (const [key, enabled] of Object.entries(normalized)) {
    if (enabled !== true) continue;
    if (key === lockPrefix || key.startsWith(childPrefix)) continue;
    next[key] = true;
  }
  return next;
}

export function renameTrackerFieldLockPrefix(
  locks: TrackerFieldLocks | null | undefined,
  fromPrefix: string,
  toPrefix: string,
) {
  return renameTrackerFieldLockPrefixes(locks, [[fromPrefix, toPrefix]]);
}

/** Apply the first matching rename to each original key, so swaps cannot move the same key twice. */
export function renameTrackerFieldLockPrefixes(
  locks: TrackerFieldLocks | null | undefined,
  prefixes: ReadonlyArray<readonly [string, string]>,
) {
  const normalized = normalizeTrackerFieldLocks(locks);
  const renames = prefixes
    .map(([from, to]) => [from.trim(), to.trim()] as const)
    .filter(([from, to]) => from && to && from !== to);
  if (renames.length === 0) return normalized;
  const next: TrackerFieldLocks = {};
  for (const [key, enabled] of Object.entries(normalized)) {
    if (enabled !== true) continue;
    const rename = renames.find(([from]) => key === from || key.startsWith(`${from}.`));
    next[rename ? `${rename[1]}${key.slice(rename[0].length)}` : key] = true;
  }
  return next;
}

function shiftIndexedReferenceLocks(
  locks: TrackerFieldLocks | null | undefined,
  collectionPrefix: string,
  removedIndex: number,
) {
  return removeIndexedTrackerLocks(
    locks,
    collectionPrefix.trim() ? `${collectionPrefix.trim()}.index:` : "",
    removedIndex,
  );
}

export function worldTrackerLockKey(field: WorldTrackerField) {
  return `world.${field}`;
}

export function worldCustomFieldTrackerLockKey(
  fieldOrIndex: Pick<WorldCustomField, "name"> | number | null | undefined,
  field: CustomTrackerFieldKey,
  index?: number,
) {
  return `${worldCustomFieldTrackerLockPrefix(fieldOrIndex, index)}.${field}`;
}

export function worldCustomFieldTrackerLockPrefix(
  fieldOrIndex: Pick<WorldCustomField, "name"> | number | null | undefined,
  index?: number,
) {
  return `world.custom.${namedRowLockRef(fieldOrIndex, index)}`;
}

export function personaStatusTrackerLockKey() {
  return "persona.status";
}

export function personaOutfitTrackerLockKey() {
  return "persona.outfit";
}

export function personaCustomFieldTrackerLockPrefix(
  fieldOrIndex: NamedLockRow | number | null | undefined,
  index?: number,
) {
  return `persona.custom.${namedRowLockRef(fieldOrIndex, index)}`;
}

export function personaCustomFieldTrackerLockKey(
  fieldOrIndex: NamedLockRow | number | null | undefined,
  field: "value",
  index?: number,
) {
  return `${personaCustomFieldTrackerLockPrefix(fieldOrIndex, index)}.${field}`;
}

export function personaStatTrackerLockKey(
  statOrIndex: Pick<CharacterStat, "name"> | number | null | undefined,
  field: StatField,
  index?: number,
) {
  return `${personaStatTrackerLockPrefix(statOrIndex, index)}.${field}`;
}

export function personaStatTrackerLockPrefix(
  statOrIndex: Pick<CharacterStat, "name"> | number | null | undefined,
  index?: number,
) {
  return `persona.stats.${namedRowLockRef(statOrIndex, index)}`;
}

export function personaPoolTrackerLockKey(
  statOrIndex: Pick<CharacterStat, "name"> | number | null | undefined,
  field: StatField,
  index?: number,
) {
  return `${personaPoolTrackerLockPrefix(statOrIndex, index)}.${field}`;
}

export function personaPoolTrackerLockPrefix(
  statOrIndex: Pick<CharacterStat, "name"> | number | null | undefined,
  index?: number,
) {
  return `persona.pools.${namedRowLockRef(statOrIndex, index)}`;
}

export function personaStatsTrackerLockPrefix() {
  return "persona.stats";
}

export function inventoryTrackerLockKey(
  itemOrIndex: Pick<InventoryItem, "name"> | number | null | undefined,
  field: InventoryField,
  index?: number,
) {
  return `${inventoryItemTrackerLockPrefix(itemOrIndex, index)}.${field}`;
}

export function inventoryItemTrackerLockPrefix(
  itemOrIndex: Pick<InventoryItem, "name"> | number | null | undefined,
  index?: number,
) {
  return `player.inventory.${namedRowLockRef(itemOrIndex, index)}`;
}

export function inventoryTrackerLockPrefix() {
  return "player.inventory";
}

export function roleplayInventoryTrackerLockKey(
  group: InventoryTrackerGroup,
  rowOrIndex: Pick<InventoryTrackerRow, "name"> | number | null | undefined,
  field: InventoryTrackerField,
  index?: number,
) {
  return `${roleplayInventoryTrackerRowLockPrefix(group, rowOrIndex, index)}.${field}`;
}

export function roleplayInventoryTrackerRowLockPrefix(
  group: InventoryTrackerGroup,
  rowOrIndex: Pick<InventoryTrackerRow, "name"> | number | null | undefined,
  index?: number,
) {
  return `player.inventoryTracker.${group}.${namedRowLockRef(rowOrIndex, index)}`;
}

export function roleplayInventoryTrackerGroupLockPrefix(group: InventoryTrackerGroup) {
  return `player.inventoryTracker.${group}`;
}

function characterLockRef(character: Pick<PresentCharacter, "characterId" | "name"> | null | undefined, index: number) {
  const id = typeof character?.characterId === "string" ? character.characterId.trim() : "";
  if (id) return `id:${encodeSegment(id)}`;
  const name = typeof character?.name === "string" ? character.name.trim() : "";
  if (name) return `name:${encodeSegment(name)}`;
  // Last-resort index locks follow position for unnamed generated rows.
  return `index:${index}`;
}

export function characterTrackerLockPrefix(
  character: Pick<PresentCharacter, "characterId" | "name"> | null | undefined,
  index: number,
) {
  return `characters.${characterLockRef(character, index)}`;
}

export function characterTrackerLockKey(
  character: Pick<PresentCharacter, "characterId" | "name"> | null | undefined,
  index: number,
  field: TextCharacterField,
) {
  return `${characterTrackerLockPrefix(character, index)}.${field}`;
}

export function characterStatTrackerLockKey(
  character: Pick<PresentCharacter, "characterId" | "name"> | null | undefined,
  characterIndex: number,
  statOrIndex: Pick<CharacterStat, "name"> | number | null | undefined,
  field: StatField,
  statIndex?: number,
) {
  return `${characterStatTrackerLockPrefix(character, characterIndex, statOrIndex, statIndex)}.${field}`;
}

export function characterStatsTrackerLockPrefix(
  character: Pick<PresentCharacter, "characterId" | "name"> | null | undefined,
  index: number,
) {
  return `${characterTrackerLockPrefix(character, index)}.stats`;
}

export function characterStatTrackerLockPrefix(
  character: Pick<PresentCharacter, "characterId" | "name"> | null | undefined,
  characterIndex: number,
  statOrIndex: Pick<CharacterStat, "name"> | number | null | undefined,
  statIndex?: number,
) {
  return `${characterStatsTrackerLockPrefix(character, characterIndex)}.${namedRowLockRef(statOrIndex, statIndex)}`;
}

export function removeTrackerCharacterLocks(
  locks: TrackerFieldLocks | null | undefined,
  character: Pick<PresentCharacter, "characterId" | "name"> | null | undefined,
  removedIndex: number,
) {
  return shiftIndexedReferenceLocks(
    removeTrackerFieldLockPrefix(locks, characterTrackerLockPrefix(character, removedIndex)),
    "characters",
    removedIndex,
  );
}

export function characterCustomFieldTrackerLockKey(
  character: Pick<PresentCharacter, "characterId" | "name"> | null | undefined,
  characterIndex: number,
  fieldName: string,
  field: CustomTrackerFieldKey,
) {
  return `${characterTrackerLockPrefix(character, characterIndex)}.custom.${encodeSegment(fieldName)}.${field}`;
}

function questLockRef(quest: Pick<QuestProgress, "questEntryId" | "name"> | null | undefined, index: number) {
  const id = typeof quest?.questEntryId === "string" ? quest.questEntryId.trim() : "";
  if (id) return `id:${encodeSegment(id)}`;
  const name = typeof quest?.name === "string" ? quest.name.trim() : "";
  if (name) return `name:${encodeSegment(name)}`;
  // Last-resort index locks follow position for unnamed generated rows.
  return `index:${index}`;
}

export function questTrackerLockPrefix(
  quest: Pick<QuestProgress, "questEntryId" | "name"> | null | undefined,
  index: number,
) {
  return `quests.${questLockRef(quest, index)}`;
}

export function questTrackerLockKey(
  quest: Pick<QuestProgress, "questEntryId" | "name"> | null | undefined,
  index: number,
  field: QuestField,
) {
  return `${questTrackerLockPrefix(quest, index)}.${field}`;
}

export function questObjectiveTrackerLockKey(
  quest: Pick<QuestProgress, "questEntryId" | "name"> | null | undefined,
  questIndex: number,
  objectiveOrIndex: ObjectiveLockRow | number | null | undefined,
  field: QuestObjectiveField,
  objectiveIndex?: number,
) {
  return `${questObjectiveTrackerLockPrefix(quest, questIndex, objectiveOrIndex, objectiveIndex)}.${field}`;
}

export function questObjectivesTrackerLockPrefix(
  quest: Pick<QuestProgress, "questEntryId" | "name"> | null | undefined,
  index: number,
) {
  return `${questTrackerLockPrefix(quest, index)}.objectives`;
}

export function questObjectiveTrackerLockPrefix(
  quest: Pick<QuestProgress, "questEntryId" | "name"> | null | undefined,
  questIndex: number,
  objectiveOrIndex: ObjectiveLockRow | number | null | undefined,
  objectiveIndex?: number,
) {
  return `${questObjectivesTrackerLockPrefix(quest, questIndex)}.${objectiveLockRef(objectiveOrIndex, objectiveIndex)}`;
}

export function removeTrackerQuestLocks(
  locks: TrackerFieldLocks | null | undefined,
  quest: Pick<QuestProgress, "questEntryId" | "name"> | null | undefined,
  removedIndex: number,
) {
  return shiftIndexedReferenceLocks(
    removeTrackerFieldLockPrefix(locks, questTrackerLockPrefix(quest, removedIndex)),
    "quests",
    removedIndex,
  );
}

export function customTrackerLockKey(
  fieldOrIndex: Pick<CustomTrackerField, "name"> | number | null | undefined,
  field: CustomTrackerFieldKey,
  index?: number,
) {
  return `${customTrackerFieldLockPrefix(fieldOrIndex, index)}.${field}`;
}

export function customTrackerLockPrefix() {
  return "player.custom";
}

export function customTrackerFieldLockPrefix(
  fieldOrIndex: Pick<CustomTrackerField, "name"> | number | null | undefined,
  index?: number,
) {
  return `player.custom.${namedRowLockRef(fieldOrIndex, index)}`;
}

function legacyPersonaStatTrackerLockKey(index: number, field: StatField) {
  return `persona.stats.${index}.${field}`;
}

function legacyInventoryTrackerLockKey(index: number, field: InventoryField) {
  return `player.inventory.${index}.${field}`;
}

function legacyCharacterStatTrackerLockKey(
  character: Pick<PresentCharacter, "characterId" | "name"> | null | undefined,
  characterIndex: number,
  statIndex: number,
  field: StatField,
) {
  return `${characterStatsTrackerLockPrefix(character, characterIndex)}.${statIndex}.${field}`;
}

function legacyQuestObjectiveTrackerLockKey(
  quest: Pick<QuestProgress, "questEntryId" | "name"> | null | undefined,
  questIndex: number,
  objectiveIndex: number,
  field: QuestObjectiveField,
) {
  return `${questObjectivesTrackerLockPrefix(quest, questIndex)}.${objectiveIndex}.${field}`;
}

function legacyCustomTrackerLockKey(index: number, field: CustomTrackerFieldKey) {
  return `player.custom.${index}.${field}`;
}

export function normalizeTrackerFieldLocksForState(
  locks: TrackerFieldLocks | null | undefined,
  state: GameState | null | undefined,
) {
  const next = normalizeTrackerFieldLocks(locks);
  if (!state) return next;

  state.personaStats?.forEach((stat, index) => {
    for (const field of ["name", "value", "max"] as const) {
      replaceLockKey(
        next,
        legacyPersonaStatTrackerLockKey(index, field),
        personaStatTrackerLockKey(stat, field, index),
      );
    }
  });

  state.presentCharacters?.forEach((character, characterIndex) => {
    character.stats?.forEach((stat, statIndex) => {
      for (const field of ["name", "value", "max"] as const) {
        replaceLockKey(
          next,
          legacyCharacterStatTrackerLockKey(character, characterIndex, statIndex, field),
          characterStatTrackerLockKey(character, characterIndex, stat, field, statIndex),
        );
      }
    });
  });

  state.worldCustomFields?.forEach((field, index) => {
    for (const key of ["name", "value"] as const) {
      replaceLockKey(next, `world.custom.${index}.${key}`, worldCustomFieldTrackerLockKey(field, key, index));
    }
  });

  const playerStats = getPlayerStats(state);
  playerStats.inventory?.forEach((item, index) => {
    for (const field of ["name", "quantity", "description", "location"] as const) {
      replaceLockKey(next, legacyInventoryTrackerLockKey(index, field), inventoryTrackerLockKey(item, field, index));
    }
  });
  playerStats.customTrackerFields?.forEach((field, index) => {
    for (const key of ["name", "value"] as const) {
      replaceLockKey(next, legacyCustomTrackerLockKey(index, key), customTrackerLockKey(field, key, index));
    }
  });
  playerStats.activeQuests?.forEach((quest, questIndex) => {
    quest.objectives?.forEach((objective, objectiveIndex) => {
      for (const field of ["text", "completed"] as const) {
        replaceLockKey(
          next,
          legacyQuestObjectiveTrackerLockKey(quest, questIndex, objectiveIndex, field),
          questObjectiveTrackerLockKey(quest, questIndex, objective, field, objectiveIndex),
        );
      }
    });
  });

  return next;
}

function normalizeEffectiveTrackerFieldLocks(
  value: TrackerFieldLocks | null | undefined,
  currentState: GameState | null | undefined,
) {
  const locks = normalizeTrackerFieldLocksForState(value, currentState);
  const legacyFields = currentState?.playerStats?.customTrackerFields;
  if (!Array.isArray(legacyFields)) return locks;
  legacyFields.forEach((field, index) => {
    if (field?.locked === true) locks[customTrackerLockKey(field, "value", index)] = true;
  });
  return locks;
}

function hasLockWithPrefix(locks: TrackerFieldLocks, prefix: string) {
  return Object.keys(locks).some((key) => locks[key] === true && key.startsWith(prefix));
}

function getPlayerStats(state: GameState | null | undefined): PlayerStats {
  return state?.playerStats ?? PLAYER_STATS_FALLBACK;
}

function findCurrentCharacterMatch(
  next: Partial<PresentCharacter>,
  currentCharacters: PresentCharacter[],
  fallbackIndex: number,
  usedCurrent: Set<number>,
  reportedIds: ReadonlySet<string>,
) {
  const id = typeof next.characterId === "string" ? next.characterId.trim() : "";
  if (id) {
    const byId = currentCharacters.findIndex(
      (character, index) => !usedCurrent.has(index) && character.characterId === id,
    );
    if (byId >= 0) return { index: byId, matchedByIdentity: true };
  }
  // Exact IDs own their rows. Names and positions may only claim an unreserved compatible identity.
  const available = (character: PresentCharacter, index: number) => {
    const currentId = typeof character.characterId === "string" ? character.characterId.trim() : "";
    const castId = `${currentId}:cast:${normalizeTextForMatch(character.name)}`;
    return (
      !usedCurrent.has(index) &&
      (!currentId || (!reportedIds.has(currentId) && (!reportedIds.has(castId) || id === castId))) &&
      (!id || !currentId || id === castId)
    );
  };
  const name = normalizeComparableText(next.name);
  if (name) {
    const byName = currentCharacters.findIndex((character, index) => {
      return available(character, index) && normalizeComparableText(character.name) === name;
    });
    if (byName >= 0) return { index: byName, matchedByIdentity: true };
  }
  return {
    index:
      fallbackIndex >= 0 &&
      fallbackIndex < currentCharacters.length &&
      available(currentCharacters[fallbackIndex]!, fallbackIndex)
        ? fallbackIndex
        : -1,
    matchedByIdentity: false,
  };
}

function findCurrentQuestMatch(
  next: Partial<QuestProgress>,
  currentQuests: QuestProgress[],
  fallbackIndex: number,
  usedCurrent: Set<number>,
) {
  const id = typeof next.questEntryId === "string" ? next.questEntryId.trim() : "";
  if (id) {
    const byId = currentQuests.findIndex((quest, index) => !usedCurrent.has(index) && quest.questEntryId === id);
    if (byId >= 0) return { index: byId, matchedByIdentity: true };
  }
  const name = normalizeComparableText(next.name);
  if (name) {
    const byName = currentQuests.findIndex((quest, index) => {
      return !usedCurrent.has(index) && normalizeComparableText(quest.name) === name;
    });
    if (byName >= 0) return { index: byName, matchedByIdentity: true };
  }
  return {
    index: fallbackIndex < currentQuests.length && !usedCurrent.has(fallbackIndex) ? fallbackIndex : -1,
    matchedByIdentity: false,
  };
}

function findCurrentNamedMatch<T extends { name?: string }>(
  next: Partial<T>,
  current: T[],
  fallbackIndex: number,
  usedCurrent: Set<number>,
  comparableName: (value: unknown) => string = normalizeComparableText,
) {
  const name = comparableName(next.name);
  if (name) {
    const byName = current.findIndex((item, index) => !usedCurrent.has(index) && comparableName(item.name) === name);
    if (byName >= 0) return { index: byName, matchedByIdentity: true };
  }
  return {
    index: fallbackIndex < current.length && !usedCurrent.has(fallbackIndex) ? fallbackIndex : -1,
    matchedByIdentity: false,
  };
}

function mergeNamedRowsWithLocks<T extends { name?: string }>(
  nextRows: T[],
  currentRows: T[] | null | undefined,
  locks: TrackerFieldLocks,
  {
    mergeRow,
    prefixFor,
    byPosition = true,
    comparableName = normalizeComparableText,
    onSource,
  }: {
    mergeRow: (nextRow: T, currentRow: T, currentIndex: number) => T;
    prefixFor: (currentRow: T, currentIndex: number) => string;
    byPosition?: boolean;
    comparableName?: (value: unknown) => string;
    /** Told which current row each result row is. The caller then moves a renamed row's lock keys itself. */
    onSource?: (sourceIndex: number, resultIndex: number) => void;
  },
) {
  const current = currentRows ?? [];
  const usedCurrent = new Set<number>();
  const merged = nextRows.map((row, index) => {
    const match = findCurrentNamedMatch(row, current, byPosition ? index : -1, usedCurrent, comparableName);
    const currentIndex = match.index;
    const currentRow = currentIndex >= 0 ? current[currentIndex] : null;
    if (!currentRow) return row;
    onSource?.(currentIndex, index);
    usedCurrent.add(currentIndex);
    const locked = hasLockWithPrefix(locks, prefixFor(currentRow, currentIndex));
    if (!match.matchedByIdentity && locked) return currentRow;
    const merged = mergeRow(row, currentRow, currentIndex);
    // Lock keys hold the row's name, so a locked row keeps its spelling: "COINS" for "Coins" would lose the lock (#11760).
    return locked && !onSource ? { ...merged, name: currentRow.name } : merged;
  });
  for (let index = 0; index < current.length; index += 1) {
    if (usedCurrent.has(index)) continue;
    const currentRow = current[index]!;
    if (hasLockWithPrefix(locks, prefixFor(currentRow, index))) {
      onSource?.(index, merged.length);
      merged.push(currentRow);
    }
  }
  return merged;
}

function mergeStatsWithLocks(
  nextStats: CharacterStat[],
  currentStats: CharacterStat[] | null | undefined,
  locks: TrackerFieldLocks,
  keyFor: (stat: CharacterStat, index: number, field: StatField) => string,
  byPosition = true,
  comparableName: (value: unknown) => string = normalizeComparableText,
  onSource?: (sourceIndex: number, resultIndex: number) => void,
) {
  return mergeNamedRowsWithLocks(nextStats, currentStats, locks, {
    byPosition,
    comparableName,
    onSource,
    mergeRow: (stat, currentStat, currentIndex) => {
      const next = { ...stat };
      if (isTrackerFieldLocked(locks, keyFor(currentStat, currentIndex, "name"))) next.name = currentStat.name;
      if (isTrackerFieldLocked(locks, keyFor(currentStat, currentIndex, "value"))) next.value = currentStat.value;
      if (isTrackerFieldLocked(locks, keyFor(currentStat, currentIndex, "max"))) next.max = currentStat.max;
      return next;
    },
    prefixFor: (stat, index) => keyFor(stat, index, "name").replace(/\.name$/, "."),
  });
}

function mergeInventoryWithLocks(
  nextItems: InventoryItem[],
  currentItems: InventoryItem[] | null | undefined,
  locks: TrackerFieldLocks,
  byPosition = true,
) {
  return mergeNamedRowsWithLocks(nextItems, currentItems, locks, {
    byPosition,
    mergeRow: (item, currentItem, currentIndex) => {
      const next = { ...item };
      for (const field of ["name", "quantity", "description", "location"] as const) {
        if (isTrackerFieldLocked(locks, inventoryTrackerLockKey(currentItem, field, currentIndex))) {
          next[field] = currentItem[field] as never;
        }
      }
      return next;
    },
    prefixFor: (item, index) => `${inventoryItemTrackerLockPrefix(item, index)}.`,
  });
}

function mergeRoleplayInventoryTrackerRowsWithLocks(
  group: InventoryTrackerGroup,
  nextRows: InventoryTrackerRow[],
  currentRows: InventoryTrackerRow[] | null | undefined,
  locks: TrackerFieldLocks,
  byPosition = true,
) {
  return mergeNamedRowsWithLocks(nextRows, currentRows, locks, {
    byPosition,
    mergeRow: (row, currentRow, currentIndex) => {
      const next = { ...row };
      for (const field of ["name", "qty", "description", "location"] as const) {
        if (isTrackerFieldLocked(locks, roleplayInventoryTrackerLockKey(group, currentRow, field, currentIndex))) {
          if (currentRow[field] === undefined) delete next[field];
          else next[field] = currentRow[field] as never;
        }
      }
      return next;
    },
    prefixFor: (row, index) => `${roleplayInventoryTrackerRowLockPrefix(group, row, index)}.`,
  });
}

/**
 * Keep a currency or equipped item out of the carried list.
 *
 * The route filters carried rows before locks are applied, but
 * `mergeNamedRowsWithLocks` deliberately re-appends a locked row the agent
 * dropped — which is exactly what happens when a locked carried item gets
 * equipped, leaving it in both lists. Re-check after merging so the invariant
 * holds on every path into state, including the client's patch merge.
 *
 * Correcting the carried list can mean adding it to a patch that only touched
 * `equipped`; that is intended, since omitting it would persist the duplicate.
 */
function enforceRoleplayInventoryTrackerExclusivity(
  playerStatsPatch: Partial<PlayerStats>,
  currentPlayerStats: PlayerStats,
) {
  const patchedCurrencies = playerStatsPatch.inventoryTrackerCurrencies;
  const patchedEquipped = playerStatsPatch.inventoryTrackerEquipped;
  const patchedCarried = playerStatsPatch.inventoryTrackerInventory;
  if (!Array.isArray(patchedCurrencies) && !Array.isArray(patchedEquipped) && !Array.isArray(patchedCarried)) return;

  const currencies = Array.isArray(patchedCurrencies)
    ? patchedCurrencies
    : (currentPlayerStats.inventoryTrackerCurrencies ?? []);
  const equipped = Array.isArray(patchedEquipped)
    ? patchedEquipped
    : (currentPlayerStats.inventoryTrackerEquipped ?? []);
  const carried = Array.isArray(patchedCarried) ? patchedCarried : (currentPlayerStats.inventoryTrackerInventory ?? []);
  const deduped = excludeInventoryTrackerCarriedDuplicates(carried, currencies, equipped);
  if (deduped.length !== carried.length) playerStatsPatch.inventoryTrackerInventory = deduped;
}

function mergeCustomTrackerFieldsWithGenericLocks(
  nextFields: CustomTrackerField[],
  currentFields: CustomTrackerField[] | null | undefined,
  locks: TrackerFieldLocks,
  prefixFor: typeof customTrackerFieldLockPrefix,
  byPosition = true,
) {
  return mergeNamedRowsWithLocks(nextFields, currentFields, locks, {
    byPosition,
    mergeRow: (field, currentField, currentIndex) => {
      const next = { ...field };
      const prefix = prefixFor(currentField, currentIndex);
      if (isTrackerFieldLocked(locks, `${prefix}.name`)) next.name = currentField.name;
      if (isTrackerFieldLocked(locks, `${prefix}.value`)) {
        next.value = currentField.value;
      }
      // A lock from before `fieldLocks` lives on the row itself, so it has to stay on it (#11760).
      if (currentField.locked === true) next.locked = true;
      return next;
    },
    prefixFor: (field, index) => `${prefixFor(field, index)}.`,
  });
}

function mergeQuestObjectivesWithLocks(
  nextObjectives: QuestProgress["objectives"],
  currentObjectives: QuestProgress["objectives"] | null | undefined,
  locks: TrackerFieldLocks,
  quest: QuestProgress,
  questIndex: number,
  byPosition = true,
) {
  const current = currentObjectives ?? [];
  const usedCurrent = new Set<number>();
  const merged = nextObjectives.map((objective, index) => {
    const text = normalizeComparableText(objective.text);
    const byText = text
      ? current.findIndex((candidate, candidateIndex) => {
          return !usedCurrent.has(candidateIndex) && normalizeComparableText(candidate.text) === text;
        })
      : -1;
    const fallbackIndex = byPosition && index < current.length && !usedCurrent.has(index) ? index : -1;
    const currentIndex = byText >= 0 ? byText : fallbackIndex;
    const currentObjective = currentIndex >= 0 ? current[currentIndex] : null;
    if (!currentObjective) return objective;
    const currentPrefix = questObjectiveTrackerLockPrefix(quest, questIndex, currentObjective, currentIndex);
    const locked = hasLockWithPrefix(locks, `${currentPrefix}.`);
    usedCurrent.add(currentIndex);
    if (byText < 0 && locked) return currentObjective;
    const next = { ...objective };
    // Lock keys hold the objective's text, so any lock keeps its spelling (#11760).
    if (locked) next.text = currentObjective.text;
    if (
      isTrackerFieldLocked(
        locks,
        questObjectiveTrackerLockKey(quest, questIndex, currentObjective, "completed", currentIndex),
      )
    ) {
      next.completed = currentObjective.completed;
    }
    return next;
  });
  for (let index = 0; index < current.length; index += 1) {
    if (usedCurrent.has(index)) continue;
    const prefix = `${questObjectiveTrackerLockPrefix(quest, questIndex, current[index]!, index)}.`;
    if (hasLockWithPrefix(locks, prefix)) merged.push(current[index]!);
  }
  return merged;
}

function mergeQuestsWithLocks(
  nextQuests: QuestProgress[],
  currentQuests: QuestProgress[] | null | undefined,
  locks: TrackerFieldLocks,
  byPosition = true,
) {
  const current = currentQuests ?? [];
  const usedCurrent = new Set<number>();
  const merged = nextQuests.map((quest, index) => {
    const match = findCurrentQuestMatch(quest, current, byPosition ? index : -1, usedCurrent);
    const currentIndex = match.index;
    const currentQuest = currentIndex >= 0 ? current[currentIndex] : null;
    if (!currentQuest) return quest;
    if (
      !match.matchedByIdentity &&
      hasLockWithPrefix(locks, `${questTrackerLockPrefix(currentQuest, currentIndex)}.`)
    ) {
      usedCurrent.add(currentIndex);
      return currentQuest;
    }
    usedCurrent.add(currentIndex);
    const next = { ...quest };
    if (isTrackerFieldLocked(locks, questTrackerLockKey(currentQuest, currentIndex, "name"))) {
      next.name = currentQuest.name;
    }
    if (isTrackerFieldLocked(locks, questTrackerLockKey(currentQuest, currentIndex, "completed"))) {
      next.completed = currentQuest.completed;
    }
    if (isTrackerFieldLocked(locks, questTrackerLockKey(currentQuest, currentIndex, "currentStage"))) {
      next.currentStage = currentQuest.currentStage;
    }
    if (Array.isArray(next.objectives)) {
      next.objectives = mergeQuestObjectivesWithLocks(
        next.objectives,
        currentQuest.objectives,
        locks,
        currentQuest,
        currentIndex,
        byPosition,
      );
    }
    return next;
  });
  current.forEach((quest, index) => {
    if (usedCurrent.has(index)) return;
    if (hasLockWithPrefix(locks, `quests.${questLockRef(quest, index)}.`)) merged.push(quest);
  });
  return merged;
}

function mergeCharacterCustomFieldsWithLocks(
  nextFields: Record<string, string> | null | undefined,
  currentFields: Record<string, string> | null | undefined,
  locks: TrackerFieldLocks,
  character: PresentCharacter,
  characterIndex: number,
  /** A whole state keeps only its own fields and the locked ones; a tracker's output also keeps the others. */
  wholeState = false,
): Record<string, string> | undefined {
  const kept = wholeState ? null : currentFields;
  let next = nextFields ? { ...(kept ?? {}), ...nextFields } : kept ? { ...kept } : null;
  const current = currentFields ?? {};
  let hasLockedField = false;
  for (const [name, value] of Object.entries(current)) {
    const nameLocked = isTrackerFieldLocked(
      locks,
      characterCustomFieldTrackerLockKey(character, characterIndex, name, "name"),
    );
    const valueLocked = isTrackerFieldLocked(
      locks,
      characterCustomFieldTrackerLockKey(character, characterIndex, name, "value"),
    );
    if (nameLocked || valueLocked) {
      hasLockedField = true;
      const nextValue = (next ?? {})[name];
      (next ??= {})[name] = valueLocked ? value : typeof nextValue === "string" ? nextValue : value;
    }
  }
  return nextFields || hasLockedField || Object.keys(kept ?? {}).length > 0 ? (next ?? undefined) : undefined;
}

function mergeWorldCustomFieldsWithLocks(
  nextFields: WorldCustomField[],
  currentFields: WorldCustomField[] | null | undefined,
  locks: TrackerFieldLocks,
  preserveMissing = true,
) {
  const current = normalizeWorldCustomFields(currentFields);
  const nextNormalizedFields = normalizeWorldCustomFields(nextFields);
  const nextByName = new Map<string, WorldCustomField>();
  nextNormalizedFields.forEach((field) => {
    const key = normalizeComparableText(field.name);
    if (key) nextByName.set(key, field);
  });

  const currentNames = new Set(current.map((field) => normalizeComparableText(field.name)));
  const merged = current.flatMap((field, index) => {
    const next = nextByName.get(normalizeComparableText(field.name));
    if (!next) {
      return preserveMissing || hasLockWithPrefix(locks, `${worldCustomFieldTrackerLockPrefix(field, index)}.`)
        ? [field]
        : [];
    }
    const valueLocked = isTrackerFieldLocked(locks, worldCustomFieldTrackerLockKey(field, "value", index));
    return [
      {
        name: field.name,
        value: valueLocked ? field.value : next.value,
        icon:
          field.icon && field.icon !== DEFAULT_WORLD_CUSTOM_FIELD_ICON
            ? field.icon
            : (next.icon ?? DEFAULT_WORLD_CUSTOM_FIELD_ICON),
      },
    ];
  });

  nextNormalizedFields.forEach((field) => {
    if (!currentNames.has(normalizeComparableText(field.name))) merged.push(field);
  });

  return merged;
}

function mergeCharactersWithLocks(
  nextCharacters: PresentCharacter[],
  currentCharacters: PresentCharacter[] | null | undefined,
  locks: TrackerFieldLocks,
  byPosition = true,
) {
  const current = currentCharacters ?? [];
  const usedCurrent = new Set<number>();
  const reportedIds = new Set(
    nextCharacters.map((character) => (typeof character.characterId === "string" ? character.characterId.trim() : "")),
  );
  const merged = nextCharacters.map((character, index) => {
    const match = findCurrentCharacterMatch(character, current, byPosition ? index : -1, usedCurrent, reportedIds);
    const currentIndex = match.index;
    const currentCharacter = currentIndex >= 0 ? current[currentIndex] : null;
    if (!currentCharacter) return character;
    const locked = hasLockWithPrefix(locks, `${characterTrackerLockPrefix(currentCharacter, currentIndex)}.`);
    usedCurrent.add(currentIndex);
    if (!match.matchedByIdentity && locked) return currentCharacter;
    const next = { ...character };
    // Locks are keyed by the row's id, so a locked row the agent finds by name keeps that id, whether the
    // agent left it out or sent another one, such as a cast id for the same card (#7689).
    const currentId = typeof currentCharacter.characterId === "string" ? currentCharacter.characterId.trim() : "";
    if (currentId && !nextCharacters.some((other) => other.characterId === currentCharacter.characterId) && locked) {
      next.characterId = currentCharacter.characterId;
    }
    // A row without an id has its locks keyed by its name instead, so it keeps its spelling (#11760).
    if (!currentId && locked) next.name = currentCharacter.name;
    for (const field of ["emoji", "name", "mood", "appearance", "outfit", "thoughts"] as const) {
      if (isTrackerFieldLocked(locks, characterTrackerLockKey(currentCharacter, currentIndex, field))) {
        next[field] = currentCharacter[field] as never;
      }
    }
    if (Array.isArray(next.stats)) {
      next.stats = mergeStatsWithLocks(
        next.stats,
        currentCharacter.stats,
        locks,
        (stat, statIndex, field) => characterStatTrackerLockKey(currentCharacter, currentIndex, stat, field, statIndex),
        byPosition,
      );
    }
    const customFields = mergeCharacterCustomFieldsWithLocks(
      next.customFields,
      currentCharacter.customFields,
      locks,
      currentCharacter,
      currentIndex,
      !byPosition,
    );
    if (customFields !== undefined) next.customFields = customFields;
    return next;
  });
  current.forEach((character, index) => {
    if (usedCurrent.has(index)) return;
    if (hasLockWithPrefix(locks, `characters.${characterLockRef(character, index)}.`)) merged.push(character);
  });
  return merged;
}

/** How {@link applyTrackerFieldLocksToGameStatePatch} reads its patch. */
export interface TrackerFieldLockMergeOptions {
  /**
   * The patch is a whole state, not a tracker's output, such as the row a regenerated swipe starts from: rows match
   * only by id or name, never by position, and a current world field or NPC custom field the patch lacks stays only
   * when locked.
   */
  wholeState?: boolean;
  /** Source row actually consumed for each resulting Persona bar, including appended locked bars. */
  onPersonaStatSource?: (sourceIndex: number, resultIndex: number) => void;
  onPersonaPoolSource?: (sourceIndex: number, resultIndex: number) => void;
}

export function applyTrackerFieldLocksToGameStatePatch<T extends Record<string, unknown>>(
  patch: T,
  currentState: GameState | null | undefined,
  fieldLocks: TrackerFieldLocks | null | undefined = currentState?.fieldLocks,
  { wholeState = false, onPersonaStatSource, onPersonaPoolSource }: TrackerFieldLockMergeOptions = {},
): T {
  const locks = normalizeEffectiveTrackerFieldLocks(fieldLocks, currentState);
  const byPosition = !wholeState;
  const next = { ...patch } as Record<string, unknown>;
  const incrementalWorldFields = isTrackerRowsUpdate(next.worldCustomFields);
  if (incrementalWorldFields) {
    next.worldCustomFields = normalizeWorldCustomFields(
      resolveTrackerRowsUpdate(next.worldCustomFields, currentState?.worldCustomFields ?? []),
    );
  }
  if (!currentState) return next as T;
  for (const field of ["date", "time", "location", "weather", "temperature"] as const) {
    if (field in next && isTrackerFieldLocked(locks, worldTrackerLockKey(field))) {
      next[field] = currentState[field];
    }
  }

  if (Array.isArray(next.worldCustomFields)) {
    next.worldCustomFields = mergeWorldCustomFieldsWithLocks(
      next.worldCustomFields as WorldCustomField[],
      currentState.worldCustomFields,
      locks,
      !incrementalWorldFields && !wholeState,
    );
  }

  if (Array.isArray(next.presentCharacters)) {
    next.presentCharacters = mergeCharactersWithLocks(
      next.presentCharacters as PresentCharacter[],
      currentState.presentCharacters,
      locks,
      byPosition,
    );
  }

  for (const [key, lockKey, onSource] of [
    ["personaStats", personaStatTrackerLockKey, onPersonaStatSource],
    ["personaPools", personaPoolTrackerLockKey, onPersonaPoolSource],
  ] as const) {
    if (Array.isArray(next[key])) {
      next[key] = mergeStatsWithLocks(
        next[key] as CharacterStat[],
        currentState[key],
        locks,
        (stat, index, field) => lockKey(stat, field, index),
        byPosition,
        personaStatComparableName,
        onSource,
      );
    }
  }

  if (isJsonRecord(next.playerStats)) {
    const currentPlayerStats = getPlayerStats(currentState);
    const playerStatsPatch = { ...next.playerStats } as Partial<PlayerStats>;
    if ("status" in playerStatsPatch && isTrackerFieldLocked(locks, personaStatusTrackerLockKey())) {
      playerStatsPatch.status = currentPlayerStats.status;
    }
    if ("personaOutfit" in playerStatsPatch && isTrackerFieldLocked(locks, personaOutfitTrackerLockKey())) {
      playerStatsPatch.personaOutfit = currentPlayerStats.personaOutfit;
    }
    if (Array.isArray(playerStatsPatch.inventory)) {
      playerStatsPatch.inventory = mergeInventoryWithLocks(
        playerStatsPatch.inventory,
        currentPlayerStats.inventory,
        locks,
        byPosition,
      );
    }
    if (Array.isArray(playerStatsPatch.activeQuests)) {
      playerStatsPatch.activeQuests = mergeQuestsWithLocks(
        playerStatsPatch.activeQuests,
        currentPlayerStats.activeQuests,
        locks,
        byPosition,
      );
    }
    if (Array.isArray(playerStatsPatch.customTrackerFields)) {
      playerStatsPatch.customTrackerFields = mergeCustomTrackerFieldsWithGenericLocks(
        playerStatsPatch.customTrackerFields,
        currentPlayerStats.customTrackerFields,
        locks,
        customTrackerFieldLockPrefix,
        byPosition,
      );
    }
    if (Array.isArray(playerStatsPatch.personaCustomFields)) {
      playerStatsPatch.personaCustomFields = mergeCustomTrackerFieldsWithGenericLocks(
        playerStatsPatch.personaCustomFields,
        currentPlayerStats.personaCustomFields,
        locks,
        personaCustomFieldTrackerLockPrefix,
        byPosition,
      );
    }
    if (Array.isArray(playerStatsPatch.inventoryTrackerCurrencies)) {
      playerStatsPatch.inventoryTrackerCurrencies = mergeRoleplayInventoryTrackerRowsWithLocks(
        "currencies",
        playerStatsPatch.inventoryTrackerCurrencies,
        currentPlayerStats.inventoryTrackerCurrencies,
        locks,
        byPosition,
      );
    }
    if (Array.isArray(playerStatsPatch.inventoryTrackerEquipped)) {
      playerStatsPatch.inventoryTrackerEquipped = mergeRoleplayInventoryTrackerRowsWithLocks(
        "equipped",
        playerStatsPatch.inventoryTrackerEquipped,
        currentPlayerStats.inventoryTrackerEquipped,
        locks,
        byPosition,
      );
    }
    if (Array.isArray(playerStatsPatch.inventoryTrackerInventory)) {
      playerStatsPatch.inventoryTrackerInventory = mergeRoleplayInventoryTrackerRowsWithLocks(
        "inventory",
        playerStatsPatch.inventoryTrackerInventory,
        currentPlayerStats.inventoryTrackerInventory,
        locks,
        byPosition,
      );
    }
    enforceRoleplayInventoryTrackerExclusivity(playerStatsPatch, currentPlayerStats);
    next.playerStats = playerStatsPatch;
  }

  return next as T;
}
