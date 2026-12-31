// Tracker state in agent prompts (#9555, #9745)
// Every agent-facing copy of the tracker state is built here, from one compaction and one row
// allowlist: <current_game_state>, the per-turn <committed_tracker_state> summaries, the Character
// Tracker's <character_tracker_history>, the manual Illustrator's <current_tracker_state> and the
// Knowledge Router's search query. None may send the raw stored row (ids, avatar paths, crops,
// manual overrides, ruleset internals).
//
// The JSON shape and key names stay as stored: tracker package prompts name paths such as
// `playerStats.customTrackerFields`, so keys may be filtered but never renamed.
import {
  AGENT_TRACKER_DATA_SECTIONS,
  characterTrackerLockKey,
  compactQuestProgressForContext,
  getAgentContextSources,
  getAgentTrackerDataSections,
  isTrackerFieldHidden,
  isTrackerRowsUpdate,
  normalizeTrackerHiddenFields,
  omitCharacterTrackerFields,
  personaCustomFieldSeeds,
  resolveCharacterTrackerFieldSettings,
  resolvePersonaStatsFieldSettings,
  type AgentContext,
  type AgentTrackerDataSection,
  type CharacterTrackerField,
  isNamedTrackerRow,
  type PersonaStatsFieldSettings,
  type PresentCharacter,
  type TrackerHiddenFields,
} from "@marinara-engine/shared";
import {
  buildTrackerCharacterLookup,
  trackerCharacterFormerIds,
  trackerCharacterIdKey,
  trackerCharacterNameKey,
} from "../../routes/generate/generate-route-utils.js";
import { isRecord } from "../../utils/large-json.js";

/** The user-facing sections plus `legacyPlayer`, Game Mode's old player sheet, which only "All sections" sends. */
export type GameStateContextSection = AgentTrackerDataSection | "legacyPlayer";
export type TrackerContextSections = ReadonlySet<GameStateContextSection>;

const GAME_STATE_TOP_LEVEL_SECTIONS: Record<string, GameStateContextSection> = {
  date: "scene",
  time: "scene",
  location: "scene",
  weather: "scene",
  temperature: "scene",
  worldCustomFields: "world",
  recentEvents: "world",
  presentCharacters: "characters",
  personaStats: "persona",
  personaPools: "persona",
};

const PLAYER_STATS_SECTIONS: Record<string, GameStateContextSection> = {
  status: "persona",
  personaOutfit: "persona",
  personaCustomFields: "persona",
  activeQuests: "quests",
  customTrackerFields: "customFields",
  inventoryTrackerCurrencies: "inventory",
  inventoryTrackerEquipped: "inventory",
  inventoryTrackerInventory: "inventory",
  stats: "legacyPlayer",
  attributes: "legacyPlayer",
  skills: "legacyPlayer",
  inventory: "legacyPlayer",
};

/** Lock key roots per section; a key matches its root exactly or as `<root>.…`. */
const SECTION_LOCK_ROOTS: Record<GameStateContextSection, readonly string[]> = {
  scene: [],
  world: ["world"],
  characters: ["characters"],
  persona: ["persona"],
  quests: ["quests"],
  customFields: ["player.custom"],
  inventory: ["player.inventoryTracker"],
  legacyPlayer: ["player.inventory"],
};

/** Each built-in tracker sees its own section and the scene line (date, time, location, weather, temperature). */
const TRACKER_CONTEXT_SECTIONS: Record<string, readonly GameStateContextSection[]> = {
  "world-state": ["scene", "world"],
  "character-tracker": ["scene", "characters"],
  "persona-stats": ["scene", "persona"],
  quest: ["scene", "quests"],
  "custom-tracker": ["scene", "customFields"],
  "inventory-tracker": ["scene", "inventory"],
};

/** "All sections": every other agent sees everything but quest progress (unchanged since #9559). */
const ALL_SECTIONS_CONTEXT: readonly GameStateContextSection[] = [
  "scene",
  "world",
  "characters",
  "persona",
  "customFields",
  "inventory",
  "legacyPlayer",
];

/** Everything, quests included: for consumers that are not an agent prompt (the Knowledge Router query). */
export const EVERY_TRACKER_CONTEXT_SECTION: TrackerContextSections = new Set<GameStateContextSection>([
  ...AGENT_TRACKER_DATA_SECTIONS,
  "legacyPlayer",
]);

export function isBuiltInTrackerAgentType(type: string): boolean {
  return Object.hasOwn(TRACKER_CONTEXT_SECTIONS, type);
}

function sectionsForType(type: string): readonly GameStateContextSection[] {
  return Object.hasOwn(TRACKER_CONTEXT_SECTIONS, type) ? TRACKER_CONTEXT_SECTIONS[type]! : ALL_SECTIONS_CONTEXT;
}

/** Sections by agent type alone (built-in map, else All sections); for callers without agent settings. */
export function trackerSectionsForAgentTypes(agentTypes: readonly string[]): TrackerContextSections {
  const sections = new Set<GameStateContextSection>();
  for (const type of agentTypes) for (const section of sectionsForType(type)) sections.add(section);
  return sections;
}

export interface TrackerContextAgent {
  type: string;
  isCustomAgent?: boolean;
  settings: unknown;
}

/**
 * One agent's sections: empty when its Tracker Data source is off; a built-in tracker's fixed map;
 * otherwise the sections it picked, or All sections.
 */
export function resolveAgentTrackerSections(agent: TrackerContextAgent): TrackerContextSections {
  if (!getAgentContextSources(agent).trackerData) return new Set();
  if (isBuiltInTrackerAgentType(agent.type)) return new Set(TRACKER_CONTEXT_SECTIONS[agent.type]);
  return trackerSectionsForPicked(getAgentTrackerDataSections(agent.settings));
}

/** The sections a Tracker Data section picker chose, or All sections when it chose none (null). */
export function trackerSectionsForPicked(picked: readonly AgentTrackerDataSection[] | null): TrackerContextSections {
  return new Set(picked ?? ALL_SECTIONS_CONTEXT);
}

/** A batch sends one block, so it carries the union of its members' sections. */
export function trackerSectionsForAgents(agents: readonly TrackerContextAgent[]): TrackerContextSections {
  const sections = new Set<GameStateContextSection>();
  for (const agent of agents) for (const section of resolveAgentTrackerSections(agent)) sections.add(section);
  return sections;
}

function toSections(scope: TrackerContextSections | readonly string[]): TrackerContextSections {
  return Array.isArray(scope) ? trackerSectionsForAgentTypes(scope) : (scope as TrackerContextSections);
}

/**
 * The character-row fields an agent may read. An allowlist, so a field added to the row for the
 * server or the UI (avatar path, crop, portrait framing, id aliases) stays out until listed here.
 */
const CHARACTER_ROW_CONTEXT_FIELDS = [
  "characterId",
  "name",
  "emoji",
  "mood",
  "action",
  "appearance",
  "outfit",
  "thoughts",
  "customFields",
  "stats",
] as const;

function allowlistCharacterRowsForContext(presentCharacters: unknown): unknown {
  if (!Array.isArray(presentCharacters)) return presentCharacters;
  return presentCharacters.filter(isRecord).map((character) => {
    const row: Record<string, unknown> = {};
    for (const field of CHARACTER_ROW_CONTEXT_FIELDS) {
      if (character[field] !== undefined) row[field] = character[field];
    }
    return row;
  });
}

function filterPlayerStatsForContext(
  playerStats: unknown,
  sections: TrackerContextSections,
): Record<string, unknown> | undefined {
  if (!isRecord(playerStats)) return undefined;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(playerStats)) {
    const section = PLAYER_STATS_SECTIONS[key];
    if (!section || !sections.has(section)) continue;
    next[key] = key === "activeQuests" ? compactQuestProgressForContext(value) : value;
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

function filterFieldLocksForContext(
  fieldLocks: unknown,
  sections: TrackerContextSections,
): Record<string, unknown> | undefined {
  if (!isRecord(fieldLocks)) return undefined;
  const roots = [...sections].flatMap((section) => SECTION_LOCK_ROOTS[section]);
  const next = Object.fromEntries(
    Object.entries(fieldLocks).filter(([key]) => roots.some((root) => key === root || key.startsWith(`${root}.`))),
  );
  return Object.keys(next).length > 0 ? next : undefined;
}

const HIDEABLE_CHARACTER_TRACKER_FIELDS = ["mood", "appearance", "outfit", "thoughts"] as const;

export function compactPresentCharactersForHiddenFields(
  presentCharacters: unknown,
  hiddenFields: TrackerHiddenFields,
): unknown {
  if (!Array.isArray(presentCharacters) || Object.keys(hiddenFields).length === 0) return presentCharacters;

  let changed = false;
  const compacted = presentCharacters.map((character, index) => {
    if (!isRecord(character)) return character;
    let next: Record<string, unknown> | null = null;

    for (const field of HIDEABLE_CHARACTER_TRACKER_FIELDS) {
      const key = characterTrackerLockKey(character as Pick<PresentCharacter, "characterId" | "name">, index, field);
      if (field in character && isTrackerFieldHidden(hiddenFields, key)) {
        next ??= { ...character };
        delete next[field];
        changed = true;
      }
    }

    return next ?? character;
  });

  return changed ? compacted : presentCharacters;
}

function omitHiddenFieldLocksForContext(fieldLocks: unknown, hiddenFields: TrackerHiddenFields): unknown {
  if (!isRecord(fieldLocks) || Object.keys(hiddenFields).length === 0) return fieldLocks;

  let changed = false;
  const nextEntries = Object.entries(fieldLocks).filter(([key]) => {
    const keep = !isTrackerFieldHidden(hiddenFields, key);
    if (!keep) changed = true;
    return keep;
  });

  return changed ? Object.fromEntries(nextEntries) : fieldLocks;
}

/**
 * The tracker row as an agent may read it: only the given sections, hidden fields removed, and no
 * row metadata (ids, swipe, timestamps, manual overrides), hidden-field bookkeeping, Game Mode
 * ruleset state or unmapped key. `scope` is a resolved section set, or agent types (built-in map).
 */
export function compactGameStateForAgentContext(
  gameState: unknown,
  scope: TrackerContextSections | readonly string[],
): unknown {
  if (!isRecord(gameState)) {
    return gameState;
  }

  const sections = toSections(scope);
  const hiddenFields = normalizeTrackerHiddenFields(gameState.hiddenTrackerFields);

  const next: Record<string, unknown> = {};
  for (const [key, section] of Object.entries(GAME_STATE_TOP_LEVEL_SECTIONS)) {
    if (!sections.has(section) || gameState[key] === undefined) continue;
    next[key] = gameState[key];
  }
  if (next.presentCharacters !== undefined) {
    // Hidden fields first: their lock keys need the full row's characterId and name.
    next.presentCharacters = allowlistCharacterRowsForContext(
      compactPresentCharactersForHiddenFields(next.presentCharacters, hiddenFields),
    );
  }
  const playerStats = filterPlayerStatsForContext(gameState.playerStats, sections);
  if (playerStats) next.playerStats = playerStats;
  const fieldLocks = filterFieldLocksForContext(
    omitHiddenFieldLocksForContext(gameState.fieldLocks, hiddenFields),
    sections,
  );
  if (fieldLocks) next.fieldLocks = fieldLocks;
  return next;
}

/** `<current_game_state>` JSON, or null when the sections leave nothing to send. */
export function buildCurrentGameStateJson(gameState: unknown, sections: TrackerContextSections): string | null {
  if (!isRecord(gameState) || sections.size === 0) return null;
  const compacted = compactGameStateForAgentContext(gameState, sections);
  if (!isRecord(compacted) || Object.keys(compacted).length === 0) return null;
  return JSON.stringify(compacted);
}

/**
 * The per-turn `<committed_tracker_state>` summary: the same compaction, in the nested `scene`
 * shape history has always used. Null when nothing is left.
 */
export function buildCommittedTrackerSummary(
  gameState: unknown,
  sections: TrackerContextSections,
): Record<string, unknown> | null {
  if (!isRecord(gameState) || sections.size === 0) return null;
  const gs = compactGameStateForAgentContext(gameState, sections) as Record<string, unknown>;
  const summary: Record<string, unknown> = {};
  const scene: Record<string, unknown> = {};
  for (const key of ["date", "time", "location", "weather", "temperature"] as const) {
    if (gs[key]) scene[key] = gs[key];
  }
  if (Object.keys(scene).length > 0) summary.scene = scene;
  if (Array.isArray(gs.presentCharacters) && gs.presentCharacters.length)
    summary.presentCharacters = gs.presentCharacters;
  if (Array.isArray(gs.recentEvents) && gs.recentEvents.length) summary.recentEvents = gs.recentEvents;
  if (gs.playerStats) summary.playerStats = gs.playerStats;
  if (Array.isArray(gs.personaStats) && gs.personaStats.length) summary.personaStats = gs.personaStats;
  return Object.keys(summary).length > 0 ? summary : null;
}

/**
 * `<character_tracker_history>` rows: the same row allowlist, with the current row's hidden fields applied. A row may
 * stand for several ids of one person (#11188), or for one who had none: a field hidden under any of them stays out.
 */
export function compactCharacterTrackerHistoryForContext(history: unknown, currentGameState: unknown): unknown {
  const hiddenFields = normalizeTrackerHiddenFields(
    isRecord(currentGameState) ? currentGameState.hiddenTrackerFields : undefined,
  );
  if (!Array.isArray(history)) return history;
  const visible = history.filter(isRecord).map((row) => {
    return [row.characterId, undefined, ...trackerCharacterFormerIds(row)].reduce<Record<string, unknown>>(
      (next, characterId) => {
        const [compacted] = compactPresentCharactersForHiddenFields([{ ...next, characterId }], hiddenFields) as [
          Record<string, unknown>,
        ];
        return { ...compacted, characterId: row.characterId };
      },
      row,
    );
  });
  return allowlistCharacterRowsForContext(visible);
}

const SECTION_KEY_PATHS: Record<GameStateContextSection, readonly string[]> = {
  scene: ["date", "time", "location", "weather", "temperature"],
  world: ["worldCustomFields", "recentEvents"],
  characters: ["presentCharacters"],
  persona: [
    "personaStats",
    "personaPools",
    "playerStats.status",
    "playerStats.personaOutfit",
    "playerStats.personaCustomFields",
  ],
  quests: ["playerStats.activeQuests"],
  customFields: ["playerStats.customTrackerFields"],
  inventory: [
    "playerStats.inventoryTrackerCurrencies",
    "playerStats.inventoryTrackerEquipped",
    "playerStats.inventoryTrackerInventory",
  ],
  legacyPlayer: ["playerStats.stats", "playerStats.attributes", "playerStats.skills", "playerStats.inventory"],
};

/**
 * One line for an `<agent_task>` in a batch, naming the keys of the shared `<current_game_state>`
 * that belong to this agent. The block is shared (one model call reads everything); the line only
 * says which part is whose.
 */
export function buildAgentTrackerKeysLine(agent: TrackerContextAgent): string | null {
  const sections = resolveAgentTrackerSections(agent);
  if (sections.size === 0) return null;
  // Game Mode's legacy player sheet rides along with All sections but is not worth naming.
  const paths = AGENT_TRACKER_DATA_SECTIONS.filter((s) => sections.has(s)).flatMap((s) => SECTION_KEY_PATHS[s]);
  return `Your tracker data in <current_game_state>: ${paths.join(", ")}.`;
}

/** The Character Tracker's switched-off fields (#10266), from its saved settings; global, not per chat. */
export async function loadCharacterTrackerFieldsOff(agentsStore: {
  getByType(type: string): Promise<{ settings?: unknown } | null>;
}): Promise<CharacterTrackerField[]> {
  return resolveCharacterTrackerFieldSettings((await agentsStore.getByType("character-tracker"))?.settings).fieldsOff;
}

export async function loadPersonaStatsFieldSettings(agentsStore: {
  getByType(type: string): Promise<{ settings?: unknown } | null>;
}): Promise<PersonaStatsFieldSettings> {
  return resolvePersonaStatsFieldSettings((await agentsStore.getByType("persona-stats"))?.settings);
}

/**
 * Live persona pools replace the card's pool values only once the chat snapshot holds its own pool list (#10479).
 * Before the first Persona Stats write the narrator keeps the card values, so it never loses HP/MP for a turn.
 */
export function snapshotHasPersonaPools(snapshot: unknown): boolean {
  if (!isRecord(snapshot)) return false;
  let pools = snapshot.personaPools;
  if (typeof pools === "string") {
    try {
      pools = JSON.parse(pools);
    } catch {
      return false;
    }
  }
  return Array.isArray(pools);
}

/** Live pool keys use the tracker's ID-first, unique-name fallback, including rows without stats. */
export function liveTrackedCharacterPoolKeys(snapshot: unknown): Set<string> {
  const keys = new Set<string>();
  if (!isRecord(snapshot)) return keys;
  let characters = snapshot.presentCharacters;
  if (typeof characters === "string") {
    try {
      characters = JSON.parse(characters);
    } catch {
      return keys;
    }
  }
  if (!Array.isArray(characters)) return keys;
  const rows = characters.filter(isRecord);
  const findCharacter = buildTrackerCharacterLookup(rows);
  // An empty or nameless stats list sends the narrator nothing, so the card keeps its values.
  const hasLiveStats = (row: Record<string, unknown> | null | undefined) =>
    Array.isArray(row?.stats) && row.stats.some(isNamedTrackerRow);
  // The lookup finds ID-less rows by a name-derived key before it checks that the name is unique, so count names here:
  // the tracker matches a card by name only when one row carries it.
  const nameCounts = new Map<string, number>();
  for (const row of rows) {
    const name = trackerCharacterNameKey(row);
    if (name) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }
  for (const row of rows) {
    const id = trackerCharacterIdKey(row);
    // Remember exact IDs even without stats: a name fallback must not override an exact match.
    if (id) {
      keys.add(`known-id:${id}`);
      if (hasLiveStats(findCharacter({ characterId: id }))) keys.add(`id:${id}`);
    }
    const name = trackerCharacterNameKey(row);
    if (name && nameCounts.get(name) === 1 && hasLiveStats(findCharacter({ name }))) keys.add(`name:${name}`);
  }
  return keys;
}

export function characterHasLivePools(keys: ReadonlySet<string> | undefined, id: string, name: string): boolean {
  if (!keys) return false;
  const idKey = trackerCharacterIdKey({ characterId: id });
  return keys.has(`known-id:${idKey}`)
    ? keys.has(`id:${idKey}`)
    : keys.has(`name:${trackerCharacterNameKey({ name })}`);
}

/**
 * Which card pool values a prompt leaves out because a tracker sends them live (#10479, #10480): the persona's while
 * Persona Stats is active with RPG pools on and the snapshot holds its own pool list, and each character's that the
 * snapshot tracks while the Character Tracker is active with Stats on. Every prompt route asks here, so the narrator,
 * Peek and the agents agree. The snapshot is read only when a gate passes.
 */
export async function resolveLivePromptPools(args: {
  agentsEnabled: boolean;
  activeAgentIds: Iterable<string>;
  personaFieldSettings: PersonaStatsFieldSettings;
  characterFieldsOff: readonly string[];
  readSnapshot: () => Promise<unknown> | unknown;
}): Promise<{ personaPoolsLive: boolean; liveCharacterPoolKeys: Set<string> }> {
  const active = new Set(args.activeAgentIds);
  const personaGate =
    args.agentsEnabled && active.has("persona-stats") && args.personaFieldSettings.fieldsOn.includes("pools");
  const characterGate =
    args.agentsEnabled && active.has("character-tracker") && !args.characterFieldsOff.includes("stats");
  if (!personaGate && !characterGate) return { personaPoolsLive: false, liveCharacterPoolKeys: new Set() };
  const snapshot = await args.readSnapshot();
  return {
    personaPoolsLive: personaGate && snapshotHasPersonaPools(snapshot),
    liveCharacterPoolKeys: characterGate ? liveTrackedCharacterPoolKeys(snapshot) : new Set(),
  };
}

/** The custom fields this context's chat starts with while it has none: the agent's names and the persona card's. */
export function personaCustomFieldSeedsOf(context: AgentContext, settings: PersonaStatsFieldSettings) {
  return settings.fieldsOn.includes("customFields")
    ? personaCustomFieldSeeds(settings.customFields, context.persona?.customFields)
    : [];
}

/** Copy only the state being sent, keeping switched-off values in storage. `customFieldSeeds` fill in for no list. */
export function omitPersonaStatsFields(
  state: unknown,
  settings: PersonaStatsFieldSettings,
  customFieldSeeds: ReturnType<typeof personaCustomFieldSeeds> = [],
): unknown {
  if (!isRecord(state)) {
    if (!customFieldSeeds.length) return state;
    state = {};
  }
  const next = { ...(state as Record<string, unknown>) };
  const playerStats = isRecord(next.playerStats) ? { ...next.playerStats } : {};
  for (const [field, key] of [
    ["stats", "personaStats"],
    ["pools", "personaPools"],
  ] as const) {
    if (settings.fieldsOff.includes(field)) delete next[key];
  }
  for (const [field, key] of [
    ["status", "status"],
    ["outfit", "personaOutfit"],
    ["customFields", "personaCustomFields"],
  ] as const) {
    if (settings.fieldsOff.includes(field)) delete playerStats[key];
  }
  if (customFieldSeeds.length && playerStats.personaCustomFields == null) {
    playerStats.personaCustomFields = customFieldSeeds;
  }
  if (Object.keys(playerStats).length) next.playerStats = playerStats;
  else delete next.playerStats;
  return next;
}

export function omitPersonaStatsFieldsFromAgentContext(
  context: AgentContext,
  settings: PersonaStatsFieldSettings,
): void {
  context.personaStatsFieldSettings = settings;
  context.gameState = omitPersonaStatsFields(
    context.gameState,
    settings,
    personaCustomFieldSeedsOf(context, settings),
  ) as AgentContext["gameState"];
  context.recentMessages = context.recentMessages.map((message) =>
    message.gameState
      ? { ...message, gameState: omitPersonaStatsFields(message.gameState, settings) as typeof message.gameState }
      : message,
  );
}

/**
 * Leaves switched-off Character Tracker fields out of a previous tracker output before it reaches a prompt (#10266).
 * Handles `presentCharacters`, root incremental `{ updates, removed }`, and structured `agent-context`/`agentContext`
 * continuation values without mutating the stored original.
 */
export function omitCharacterTrackerFieldsFromPreviousOutput(
  data: unknown,
  fieldsOff: readonly CharacterTrackerField[],
): unknown {
  if (!isRecord(data) || fieldsOff.length === 0) return data;
  const record: Record<string, unknown> = data;
  let next: Record<string, unknown> | null = null;
  if (record.presentCharacters !== undefined) {
    const filtered = omitCharacterTrackerFields(record.presentCharacters, fieldsOff);
    if (filtered !== record.presentCharacters) next = { ...record, presentCharacters: filtered };
  }
  if (isTrackerRowsUpdate(data) && Array.isArray(data.updates)) {
    const filtered = omitCharacterTrackerFields(data, fieldsOff) as Record<string, unknown>;
    if (filtered !== data) next = { ...(next ?? record), updates: filtered.updates };
  }
  for (const key of ["agent-context", "agentContext"] as const) {
    if (!Object.hasOwn(record, key)) continue;
    const continuation = record[key];
    const filtered = omitCharacterTrackerFieldsFromPreviousOutput(continuation, fieldsOff);
    if (filtered !== continuation) {
      next ??= { ...record };
      next[key] = filtered;
    }
  }
  return next ?? record;
}

/**
 * Leaves switched-off Persona Stats fields (#10479) out of a previous Persona Stats output before it reaches a prompt.
 * The fields are named by their reply keys; structured `agent-context`/`agentContext` continuations are filtered too,
 * without mutating the stored original.
 */
export function omitPersonaStatsFieldsFromPreviousOutput(
  data: unknown,
  fieldsOff: readonly PersonaStatsFieldSettings["fieldsOff"][number][],
): unknown {
  if (!isRecord(data) || fieldsOff.length === 0) return data;
  const record: Record<string, unknown> = data;
  let next: Record<string, unknown> | null = null;
  // A root `{ updates, removed }` envelope is the bars' shorthand: the parser copies it into `stats` and keeps it.
  const keysOff = fieldsOff.flatMap((field) => (field === "stats" ? ["stats", "updates", "removed"] : [field]));
  for (const key of keysOff) {
    if (!Object.hasOwn(record, key)) continue;
    next ??= { ...record };
    delete next[key];
  }
  for (const key of ["agent-context", "agentContext"] as const) {
    if (!Object.hasOwn(record, key)) continue;
    const filtered = omitPersonaStatsFieldsFromPreviousOutput(record[key], fieldsOff);
    if (filtered === record[key]) continue;
    next ??= { ...record };
    next[key] = filtered;
  }
  return next ?? record;
}

/**
 * Leaves the Character Tracker's switched-off fields (#10266) out of every tracker copy agents read: the current
 * state, each history message's saved state, `<character_tracker_history>` and previous tracker output. Swaps in
 * copies, so the rows the route holds keep their values.
 */
export function omitCharacterTrackerFieldsFromAgentContext(
  context: AgentContext,
  fieldsOff: readonly CharacterTrackerField[],
): void {
  if (fieldsOff.length === 0) return;
  const omit = <T extends { presentCharacters?: unknown }>(state: T | null | undefined) =>
    state && Array.isArray(state.presentCharacters)
      ? { ...state, presentCharacters: omitCharacterTrackerFields(state.presentCharacters, fieldsOff) }
      : state;
  context.gameState = omit(context.gameState) ?? null;
  context.recentMessages = context.recentMessages.map((message) =>
    message.gameState ? { ...message, gameState: omit(message.gameState) } : message,
  );
  if (context.characterTrackerHistory) {
    context.characterTrackerHistory = omitCharacterTrackerFields(context.characterTrackerHistory, fieldsOff);
  }
  context.characterTrackerFieldsOff = fieldsOff;
}
