// The states a tracker backfill (#11942) works with: where its first step starts, what a chat's own values keep, and
// the tracker replies that write its end state onto the chat.
import {
  characterCustomFieldTrackerLockKey,
  characterStatTrackerLockKey,
  characterTrackerLockKey,
  customTrackerLockKey,
  normalizeTextForMatch,
  parseTrackerFieldLocks,
  personaCustomFieldTrackerLockKey,
  personaOutfitTrackerLockKey,
  personaPoolTrackerLockKey,
  personaStatTrackerLockKey,
  personaStatusTrackerLockKey,
  questObjectiveTrackerLockKey,
  questTrackerLockKey,
  roleplayInventoryTrackerLockKey,
  TRACKER_NPC_ID_PREFIX,
  worldCustomFieldTrackerLockKey,
  worldTrackerLockKey,
  type CharacterStat,
  type GameState,
  type PlayerStats,
  type QuestProgress,
  type TrackerFieldLocks,
} from "@marinara-engine/shared";
import { parseGameStateRow, regeneratedSwipeTrackerBase } from "../../../routes/generate/generate-route-utils.js";
import { trimmedStringOrNull as filled } from "../../../utils/large-json.js";
import type { TrackerWardrobeChangeEvent } from "../agent-result-effects/tracker-wardrobe.js";

type StateRow = Record<string, unknown>;
type NamedValue = { name: string; value: string };

/** What the persona's card and the Persona Stats settings give a chat that has no values of its own yet. */
export type PersonaTrackerSeeds = {
  bars: readonly CharacterStat[];
  pools: readonly CharacterStat[];
  customFields: readonly NamedValue[];
};

const SCENE_FIELDS = ["date", "time", "location", "weather", "temperature"] as const;
const CHARACTER_TEXTS = ["emoji", "mood", "appearance", "outfit", "thoughts"] as const;
const INVENTORY_GROUPS = [
  ["currencies", "inventoryTrackerCurrencies"],
  ["equipped", "inventoryTrackerEquipped"],
  ["inventory", "inventoryTrackerInventory"],
] as const;

function named<T extends { name: string }>(rows: readonly T[] | null | undefined, name: string): T | undefined {
  const key = normalizeTextForMatch(name);
  return rows?.find((row) => normalizeTextForMatch(row.name) === key);
}

/**
 * The state of the chat before its first message: `newChat` (what a new chat with these cards gets), plus the bars and
 * fields this chat has, each back at the starting value its card gives it.
 */
export function trackerBackfillBase(newChat: StateRow, stored: StateRow | null, seeds: PersonaTrackerSeeds): StateRow {
  if (!stored) return newChat;
  const state = parseGameStateRow(stored);
  const stats = state.playerStats;
  const bars = (rows: CharacterStat[] | null | undefined, card: readonly CharacterStat[]) =>
    // A bar the card doesn't have starts nowhere else than where it is.
    rows?.map((row) => ({ ...row, ...pickTotals(named(card, row.name)) })) ?? null;
  return {
    ...newChat,
    worldCustomFields: state.worldCustomFields?.map((field) => ({ ...field, value: "" })),
    personaStats: bars(state.personaStats, seeds.bars),
    personaPools: bars(state.personaPools, seeds.pools),
    playerStats: stats && {
      stats: [],
      attributes: null,
      skills: {},
      inventory: [],
      activeQuests: [],
      status: "",
      customTrackerFields: stats.customTrackerFields?.map((field) => ({ ...field, value: "" })),
      personaCustomFields: stats.personaCustomFields?.map((field) => ({
        ...field,
        value: named(seeds.customFields, field.name)?.value ?? "",
      })),
    },
  };
}

function pickTotals(bar: CharacterStat | undefined) {
  return bar && { value: bar.value, max: bar.max };
}

/** A lock for every value of `stored` that is filled in: neither empty nor still what `base` started it with. */
function filledTrackerLocks(stored: GameState, base: GameState, seeds: PersonaTrackerSeeds): TrackerFieldLocks {
  const locks: TrackerFieldLocks = {};
  const lock = (...keys: string[]) => keys.forEach((key) => (locks[key] = true));
  const lockBars = (
    rows: readonly CharacterStat[] | null | undefined,
    starting: readonly CharacterStat[] | null | undefined,
    key: (row: CharacterStat, field: "value" | "max", index: number) => string,
  ) =>
    rows?.forEach((row, index) => {
      const start = named(starting, row.name);
      if (start && start.value === row.value && start.max === row.max) return;
      lock(key(row, "value", index), key(row, "max", index));
    });
  const lockFields = (
    rows: readonly NamedValue[] | null | undefined,
    starting: readonly NamedValue[] | null | undefined,
    key: (row: NamedValue, field: "value", index: number) => string,
  ) =>
    rows?.forEach((row, index) => {
      if (filled(row.value) && row.value !== named(starting, row.name)?.value) lock(key(row, "value", index));
    });

  for (const field of SCENE_FIELDS) if (filled(stored[field])) lock(worldTrackerLockKey(field));
  lockFields(stored.worldCustomFields, base.worldCustomFields, worldCustomFieldTrackerLockKey);

  stored.presentCharacters.forEach((character, index) => {
    const start = base.presentCharacters.find((row) =>
      row.characterId ? row.characterId === character.characterId : row.name === character.name,
    );
    lock(characterTrackerLockKey(character, index, "name"));
    for (const field of CHARACTER_TEXTS) {
      if (filled(character[field]) && character[field] !== start?.[field]) {
        lock(characterTrackerLockKey(character, index, field));
      }
    }
    lockBars(character.stats, start?.stats, (row, field, statIndex) =>
      characterStatTrackerLockKey(character, index, row, field, statIndex),
    );
    for (const [name, value] of Object.entries(character.customFields ?? {})) {
      if (filled(value) && value !== start?.customFields?.[name]) {
        lock(characterCustomFieldTrackerLockKey(character, index, name, "value"));
      }
    }
  });

  // Compared with the card, not with `base`: a bar the card doesn't have is the chat's own value.
  lockBars(stored.personaStats, seeds.bars, personaStatTrackerLockKey);
  lockBars(stored.personaPools, seeds.pools, personaPoolTrackerLockKey);

  const stats = stored.playerStats;
  if (!stats) return locks;
  if (filled(stats.status)) lock(personaStatusTrackerLockKey());
  if (filled(stats.personaOutfit)) lock(personaOutfitTrackerLockKey());
  lockFields(stats.personaCustomFields, base.playerStats?.personaCustomFields, personaCustomFieldTrackerLockKey);
  lockFields(stats.customTrackerFields, base.playerStats?.customTrackerFields, customTrackerLockKey);
  for (const [group, field] of INVENTORY_GROUPS) {
    stats[field]?.forEach((row, index) => {
      const key = (part: "name" | "qty" | "description" | "location") =>
        roleplayInventoryTrackerLockKey(group, row, part, index);
      lock(key("name"), key("qty"));
      if (filled(row.description)) lock(key("description"));
      if (filled(row.location)) lock(key("location"));
    });
  }
  stats.activeQuests?.forEach((quest, index) => {
    for (const field of ["name", "completed", "currentStage"] as const) lock(questTrackerLockKey(quest, index, field));
    quest.objectives?.forEach((objective, objectiveIndex) =>
      lock(questObjectiveTrackerLockKey(quest, index, objective, "completed", objectiveIndex)),
    );
  });
  return locks;
}

/**
 * `state` with the values `stored` keeps laid over it: the locked ones, and with `keepFilled` every filled one. The
 * returned row carries those locks, so the steps cannot change them.
 */
export function keepStoredTrackerValues(
  state: StateRow,
  stored: StateRow | null,
  base: StateRow,
  seeds: PersonaTrackerSeeds,
  keepFilled: boolean,
): StateRow {
  if (!stored) return state;
  const fieldLocks = {
    ...parseTrackerFieldLocks(stored.fieldLocks),
    ...(keepFilled ? filledTrackerLocks(parseGameStateRow(stored), parseGameStateRow(base), seeds) : {}),
  };
  return regeneratedSwipeTrackerBase(state, { ...stored, fieldLocks }) ?? state;
}

/** What the steps reported besides the state, for the end result. */
export type TrackerBackfillReports = {
  /** Every quest the Quest Tracker named, with its latest description. */
  questDescriptions: ReadonlyMap<string, string>;
  wardrobe: readonly TrackerWardrobeChangeEvent[];
  /** The `playerStats` lists that had a row after some step. An empty one that never had any says nothing. */
  foundLists: ReadonlySet<string>;
};

/**
 * The reply each built-in tracker would have to give for the chat to end up with `end`. A value the run found nothing
 * for is left out, so the chat keeps what it has. Without `keepFilled` the quests are a whole new list.
 */
export function trackerBackfillReplies(
  end: StateRow,
  stored: StateRow | null,
  reports: TrackerBackfillReports,
  keepFilled: boolean,
): Record<string, unknown> {
  const state = parseGameStateRow(end);
  const storedState = stored ? parseGameStateRow(stored) : null;
  const stats: Partial<PlayerStats> = state.playerStats ?? {};
  const withValue = (rows: readonly NamedValue[] | null | undefined) => ({
    updates: (rows ?? []).filter((row) => filled(row.value)),
  });
  const storedIds = storedState?.presentCharacters.map((character) => character.characterId) ?? [];
  // The chat's own rows first, in its order.
  const place = (id: string) => (storedIds.includes(id) ? storedIds.indexOf(id) : storedIds.length);
  const characters = [...state.presentCharacters].sort((a, b) => place(a.characterId) - place(b.characterId));
  const wardrobe = [
    ...new Map(reports.wardrobe.map((change) => [`${change.slot}:${change.characterId}`, change])).values(),
  ].map((change) => ({ character: change.characterId, [change.slot]: change.itemName }));

  return {
    "world-state": {
      ...Object.fromEntries(SCENE_FIELDS.flatMap((field) => (filled(state[field]) ? [[field, state[field]]] : []))),
      worldCustomFields: withValue(state.worldCustomFields),
    },
    "character-tracker": {
      // An NPC the run met has an id from memory only; the save gives it one of the chat's.
      presentCharacters: characters.map(({ characterId, ...character }) =>
        characterId?.startsWith(TRACKER_NPC_ID_PREFIX) && !storedIds.includes(characterId)
          ? character
          : { characterId, ...character },
      ),
      wardrobe,
    },
    "persona-stats": {
      ...(state.personaStats ? { stats: { updates: state.personaStats } } : {}),
      ...(state.personaPools ? { pools: { updates: state.personaPools } } : {}),
      ...(filled(stats.status) ? { status: stats.status } : {}),
      ...(filled(stats.personaOutfit) ? { outfit: stats.personaOutfit } : {}),
      customFields: withValue(stats.personaCustomFields),
      wardrobe,
    },
    "inventory-tracker": Object.fromEntries(
      INVENTORY_GROUPS.flatMap(([group, field]) =>
        reports.foundLists.has(field) ? [[group, stats[field] ?? []]] : [],
      ),
    ),
    "custom-tracker": { fields: withValue(stats.customTrackerFields) },
    quest: {
      updates: (stats.activeQuests ?? []).flatMap((quest) =>
        questUpdates(
          quest,
          keepFilled ? storedState?.playerStats?.activeQuests : undefined,
          reports.questDescriptions.get(quest.name) || undefined,
        ),
      ),
    },
  };
}

/** Nothing for a quest the chat already has as it is. Without `storedQuests` the updates make a new list. */
function questUpdates(
  quest: QuestProgress,
  storedQuests: readonly QuestProgress[] | undefined,
  description: string | undefined,
) {
  // As the save matches them.
  const same = storedQuests?.find((stored) => stored.name === quest.name || stored.questEntryId === quest.name);
  if (same && JSON.stringify(same.objectives) === JSON.stringify(quest.objectives)) return [];
  const update = { questName: quest.name, description, objectives: quest.objectives };
  return [
    { action: same ? "update" : "create", ...update },
    ...(quest.completed ? [{ action: "complete", ...update }] : []),
  ];
}
