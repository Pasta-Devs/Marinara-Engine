// Agent result effects shared by normal generation and the retry-agents route (#9508).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AGENT_RESULT_TYPE_VALUES,
  characterDataSchema,
  characterCustomFieldTrackerLockKey,
  characterStatTrackerLockKey,
  characterTrackerLockKey,
  customTrackerLockKey,
  personaStatTrackerLockKey,
  personaPoolTrackerLockKey,
  personaOutfitTrackerLockKey,
  personaCustomFieldTrackerLockKey,
  questObjectiveTrackerLockKey,
  readChatWardrobePick,
  roleplayInventoryTrackerLockKey,
  setChatWardrobePick,
  wardrobePickKey,
  worldCustomFieldTrackerLockKey,
  BACKGROUND_CHOICE_NOTE_KEY,
  LOCATION_BACKGROUND_PIN_SHOWN_KEY,
  type AgentResult,
  type CharacterTrackerField,
  type InventoryTrackerGroup,
  type LorebookEntry,
} from "../../../packages/shared/src/index.js";
import type {
  AgentResultEffectDeps,
  BackgroundEffectTarget,
  LorebookEffectTarget,
  SpriteEffectTarget,
  TrackerSnapshotRow,
  WorldStateTarget,
} from "../../../packages/server/src/services/generation/agent-result-effects/index.js";
import type { TrackerWardrobeChangeEvent } from "../../../packages/server/src/services/generation/agent-result-effects/tracker-wardrobe.js";
import { runNamedCases } from "../fixtures/named-cases.js";

// The tracker effects write a real game-state snapshot and the chat's journal, so they run against a throwaway data dir.
const directory = mkdtempSync(join(tmpdir(), "marinara-agent-result-effects-"));
process.env.DATA_DIR = directory;

const {
  AGENT_RESULT_EFFECT_COVERAGE,
  CHARACTER_TRACKER_STEPS,
  SHARED_AGENT_RESULT_EFFECT_TYPES,
  applyAgentResultEffect,
} = await import("../../../packages/server/src/services/generation/agent-result-effects/index.js");
const { compactGameStateForAgentContext } =
  await import("../../../packages/server/src/services/agents/agent-executor.js");
const { configuredPersonaPools } = await import("../../../packages/server/src/services/agents/persona-stat-bars.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
// The server reads the built-in agent list from the built shared package, so the keeper is registered there.
const { replaceBuiltInAgentDefinitions } = await import("../../../packages/shared/dist/index.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");

const db = await createFileNativeDB();
const chatsStore = createChatsStorage(db);
const gameStates = createGameStateStorage(db);
const lorebooksStore = createLorebooksStorage(db);

type Write = { id: string; swipeIndex: number; partial: Record<string, unknown> };

/** A chat with one tracker snapshot for msg-1 swipe 0, which the tracker port hands to the effects. */
async function trackerChat() {
  const chat = await chatsStore.create({ name: "Tracker effects", mode: "roleplay", characterIds: [] });
  assert(chat);
  await gameStates.create({
    chatId: chat.id,
    messageId: "msg-1",
    swipeIndex: 0,
    date: null,
    time: null,
    location: null,
    weather: null,
    temperature: null,
    presentCharacters: [],
    recentEvents: [],
    playerStats: null,
    personaStats: null,
  });
  const snapshot = async () => (await gameStates.getByChatAndMessage(chat.id, "msg-1", 0)) as TrackerSnapshotRow;
  const journal = async () => {
    const fresh = await chatsStore.getById(chat.id);
    const meta = typeof fresh?.metadata === "string" ? JSON.parse(fresh.metadata) : (fresh?.metadata ?? {});
    return meta.gameJournal as
      { quests: unknown[]; entries: Array<{ type: string }>; inventoryLog: Array<{ item: string }> } | undefined;
  };
  return { chatId: chat.id, snapshot, journal };
}

function fakeDeps(
  overrides: Partial<AgentResultEffectDeps> = {},
  options: {
    fail?: boolean;
    chatId?: string;
    canEditTrackers?: boolean;
    portraitSettings?: Record<string, unknown> | null;
    fieldsOffAtStart?: readonly CharacterTrackerField[];
    drawPortrait?: (name: string) => Promise<string>;
    world?: Partial<WorldStateTarget>;
    sprites?: Partial<SpriteEffectTarget>;
    background?: Partial<BackgroundEffectTarget>;
    lorebook?: Partial<LorebookEffectTarget>;
    cards?: Array<Record<string, unknown>>;
    inactiveCards?: Array<Record<string, unknown>>;
    history?: Array<Record<string, unknown>>;
    agentSettings?: Record<string, unknown> | null;
    personaWardrobe?: { id: string; name: string; nameAliases?: string[]; kind: "persona" | "character" } | null;
  } = {},
) {
  const writes: Write[] = [];
  const extraWrites: Array<{ id: string; partial: Record<string, unknown> }> = [];
  const backgroundWrites: Array<Record<string, unknown>> = [];
  const shownBackgrounds: string[] = [];
  const finalPicks: string[] = [];
  const lorebookStatuses: string[] = [];
  const reembedded: string[] = [];
  const patches: Array<Record<string, unknown>> = [];
  const portraitCalls: string[] = [];
  const mapUpdates: unknown[] = [];
  const metadataWrites = { count: 0 };
  const wardrobeEvents: TrackerWardrobeChangeEvent[][] = [];
  let backgroundSaved: (characters: Array<Record<string, unknown>>) => void = () => {};
  const backgroundSave = new Promise<Array<Record<string, unknown>>>((resolve) => (backgroundSaved = resolve));
  const chatId = options.chatId ?? "chat-1";
  const deps: AgentResultEffectDeps = {
    origin: "generate",
    chatId,
    messageId: "msg-1",
    swipeIndex: 2,
    chats: {
      updateMessageExtraForSwipe: async (id: string, swipeIndex: number, partial: Record<string, unknown>) => {
        if (options.fail) throw new Error("disk full");
        writes.push({ id, swipeIndex, partial });
        return null as never;
      },
      updateMessageExtra: async (id: string, partial: Record<string, unknown>) => {
        if (options.fail) throw new Error("disk full");
        extraWrites.push({ id, partial });
        return null as never;
      },
      patchMetadata: (id, patch, patchOptions) => {
        metadataWrites.count += 1;
        return chatsStore.patchMetadata(id, patch, patchOptions);
      },
      getById: (id) => chatsStore.getById(id),
    },
    trackers: {
      db,
      personaStats: { enabled: true, bars: [{ name: "Energy", value: 100, max: 100, color: "#22c55e" }] },
      personaWardrobe: options.personaWardrobe ?? null,
      canEditTrackers: () => options.canEditTrackers ?? true,
      loadSnapshot: async () =>
        (await gameStates.getByChatAndMessage(chatId, "msg-1", 0)) as unknown as TrackerSnapshotRow | null,
      emitGameStatePatch: (patch) => patches.push(patch),
      characters: {
        cards: (options.cards ?? [{ id: "card-alice", name: "Alice", avatarPath: "/api/avatars/alice.png" }]) as never,
        loadInactiveCards: async () => (options.inactiveCards ?? []) as never,
        history: options.history ?? [],
        gameNpcs: [],
        settings: options.portraitSettings ?? null,
        fieldsOffAtStart: options.fieldsOffAtStart,
        agentSettings: () => options.agentSettings ?? null,
        emitWardrobeChanged: (changes) => wardrobeEvents.push(changes),
        loadBaseline: async () =>
          (await gameStates.getByChatAndMessage(chatId, "msg-1", 0)) as unknown as TrackerSnapshotRow | null,
        save: (presentCharacters) => gameStates.updateByMessage("msg-1", 0, chatId, { presentCharacters } as never),
        loadForBackgroundSave: async () =>
          (await gameStates.getByChatAndMessage(chatId, "msg-1", 0)) as unknown as TrackerSnapshotRow | null,
        saveInBackground: async (presentCharacters) => {
          await gameStates.updateByMessage("msg-1", 0, chatId, { presentCharacters } as never);
          backgroundSaved(presentCharacters);
        },
        drawPortrait: async (character) => {
          portraitCalls.push(character.name);
          return options.drawPortrait
            ? options.drawPortrait(character.name)
            : `/api/avatars/npc/${chatId}/${character.name}.png`;
        },
      },
      // Retry's shape by default: patch this row with the agent's fields only.
      world: {
        loadPrevious: async () =>
          (await gameStates.getByChatAndMessage(chatId, "msg-1", 0)) as unknown as TrackerSnapshotRow | null,
        resolveAuthoritativeLocation: async () => null,
        patchScope: "sent",
        save: async (fields) => {
          if (Object.keys(fields).length > 0) await gameStates.updateByMessage("msg-1", 0, chatId, fields as never);
        },
        chatMeta: {},
        mapOwnedBySpatial: false,
        emitGameMapUpdate: (map) => mapUpdates.push(map),
        ...options.world,
      },
    },
    sprites: {
      userIdentityId: "persona-1",
      characterIds: ["char-a", "char-b"],
      findPersonaMessageId: async () => "user-1",
      individualReplyTargets: new Map(),
      ...options.sprites,
    },
    background: {
      canChangeBackground: () => true,
      versionState: async () => ({ weather: "", time: "" }),
      pinsApply: async () => false,
      pinnedBackground: async () => null,
      shownBeforePick: () => null,
      readMetadata: async () => ({}),
      writeMetadata: async (patch) => {
        if (options.fail) throw new Error("disk full");
        backgroundWrites.push(patch);
      },
      markShown: (background) => shownBackgrounds.push(background),
      emitFinalPick: (_result, chosen) => finalPicks.push(chosen),
      ...options.background,
    },
    lorebook: {
      lorebooksStore,
      findAgent: () => null,
      agentContext: { writableLorebookIds: null, memory: {}, characters: [] },
      chatName: "Lore chat",
      sourceMessageRefs: () => [{ id: "msg-1", swipeIndex: 2 }],
      revectorizeEntry: async (entry) => {
        reembedded.push(entry.content);
      },
      onStatus: (_agentId, status) => lorebookStatuses.push(status),
      ...options.lorebook,
    },
    ...overrides,
  };
  return {
    deps,
    writes,
    extraWrites,
    backgroundWrites,
    shownBackgrounds,
    finalPicks,
    lorebookStatuses,
    reembedded,
    patches,
    portraitCalls,
    backgroundSave,
    mapUpdates,
    metadataWrites,
    wardrobeEvents,
  };
}

/** Count real writes outside the effect's catch boundary, so a swallowed error cannot hide a write. */
function countSnapshotWrites(deps: AgentResultEffectDeps) {
  const original = deps.trackers.db;
  let count = 0;
  deps.trackers.db = new Proxy(original, {
    get(target, key, receiver) {
      if (key !== "update") return Reflect.get(target, key, receiver);
      return (...args: Parameters<typeof original.update>) => {
        count += 1;
        return original.update(...args);
      };
    },
  });
  return () => count;
}

function lorebookResult(agentId: string, agentType: string, data: Record<string, unknown>): AgentResult {
  return { agentId, agentType, type: "lorebook_update", data, tokensUsed: 0, durationMs: 0, success: true };
}

// The built-in keeper needs no permission; the real list comes from the capability packages at startup.
replaceBuiltInAgentDefinitions([
  {
    id: "lorebook-keeper",
    name: "Lorebook Keeper",
    description: "Local regression fixture",
    category: "writer",
    phase: "post_processing",
    enabledByDefault: false,
    defaultPromptTemplate: "LOREBOOK_KEEPER_FIXTURE",
  },
]);

/** A chat whose msg-1 row holds the given world fields (and locks), for the World State cases. */
async function worldChat(fields: Record<string, string>, fieldLocks?: Record<string, boolean>) {
  const tracker = await trackerChat();
  await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
    ...fields,
    ...(fieldLocks ? { fieldLocks } : {}),
  } as never);
  const row = async () => (await tracker.snapshot()) as Record<string, unknown>;
  const metadata = async () => {
    const fresh = await chatsStore.getById(tracker.chatId);
    return (typeof fresh?.metadata === "string" ? JSON.parse(fresh.metadata) : (fresh?.metadata ?? {})) as Record<
      string,
      unknown
    >;
  };
  const locationEntries = async () =>
    ((await tracker.journal())?.entries ?? [])
      .filter((entry) => entry.type === "location")
      .map((entry) => (entry as { title?: string }).title);
  return { ...tracker, row, metadata, locationEntries };
}

function worldResult(data: Record<string, unknown>): AgentResult {
  return result({ agentId: "agent-world", agentType: "world-state", type: "game_state_update", data });
}

/** A node map with the party at `at`. */
function nodeMap(at: string, discovered: string[] = ["harbor"]) {
  return {
    id: "map-1",
    type: "node" as const,
    name: "Coast",
    nodes: [
      { id: "harbor", label: "Harbor", discovered: discovered.includes("harbor") },
      { id: "market", label: "Market", discovered: discovered.includes("market") },
      { id: "tower", label: "Tower", discovered: discovered.includes("tower") },
    ],
    edges: [],
    partyPosition: at,
  };
}

function backgroundResult(chosen: string | null, reason?: string): AgentResult {
  return result({ type: "background_change", data: { chosen, ...(reason ? { reason } : {}) } });
}

function spriteResult(expressions: unknown[]): AgentResult {
  return result({ type: "sprite_change", data: { expressions } });
}

function result(overrides: Partial<AgentResult> = {}): AgentResult {
  return {
    agentId: "agent-cyoa",
    agentType: "cyoa",
    type: "cyoa_choices",
    data: { choices: [{ label: "A", text: "Open the door" }] },
    tokensUsed: 0,
    durationMs: 0,
    success: true,
    error: null,
    ...overrides,
  };
}

const questResult = result({
  agentId: "agent-quest",
  agentType: "quest",
  type: "quest_update",
  data: {
    updates: [
      {
        questName: "Find the brass key",
        action: "create",
        description: "The cellar door is locked.",
        objectives: [{ text: "Search the study", completed: false }],
      },
    ],
  },
});
const inventoryResult = result({
  agentId: "agent-inventory",
  agentType: "inventory-tracker",
  type: "inventory_tracker_update",
  data: { inventory: [{ name: "Rope", qty: 1 }] },
});

const characterResult = result({
  agentId: "agent-characters",
  agentType: "character-tracker",
  type: "character_tracker_update",
  data: {
    presentCharacters: [
      { name: "Alice", appearance: "silver hair", mood: "calm" },
      { name: "Mira", appearance: "red cloak", mood: "wary" },
      { name: "Ghost", mood: "unseen" },
    ],
  },
});
const portraitsOn = { autoGenerateAvatars: true, imageConnectionId: "conn-image" };

// #10134: a card with two outfits, a Form, and two outfits sharing a name, for the tracker's outfit changes.
const raven = await createCharactersStorage(db).create(
  characterDataSchema.parse({
    name: "Raven",
    extensions: {
      nameAliases: ["Rae"],
      wardrobe: {
        items: [
          { id: "casual", name: "Casual", mode: "outfit", prose: "Jeans and a hoodie." },
          { id: "swim", name: "Swimsuit", mode: "outfit", prose: "A black one-piece." },
          { id: "wolf", name: "Wolf", mode: "transformation", prose: "A grey wolf." },
          { id: "coat-1", name: "Coat", mode: "outfit", prose: "A long coat." },
          { id: "coat-2", name: "coat", mode: "outfit", prose: "A short coat." },
          { id: "tie-literal", name: "Tie &amp; Tails", mode: "outfit", prose: "A name with a literal entity." },
          { id: "tie", name: "Tie & Tails", mode: "outfit", prose: "A tailcoat." },
          { id: "cape", name: "Rae's Cape", mode: "outfit", prose: "A red cape." },
          { id: "hat-literal", name: "Hat &amp; Gloves", mode: "outfit", prose: "A literal entity again." },
          { id: "hat-1", name: "Hat & Gloves", mode: "outfit", prose: "A wide hat." },
          { id: "hat-2", name: "hat & gloves", mode: "outfit", prose: "A small hat." },
        ],
      },
    },
  }) as never,
);
const ravenCards = [{ id: raven.id, name: "Raven", nameAliases: ["Rae"] }];
// #10153: a card with an outfit literally named "None", which wins over the "none" keyword.
const crow = await createCharactersStorage(db).create(
  characterDataSchema.parse({
    name: "Crow",
    extensions: {
      wardrobe: {
        items: [
          { id: "crow-none", name: "None", mode: "outfit", prose: "Bare feathers." },
          { id: "crow-coat", name: "Coat", mode: "outfit", prose: "A black coat." },
        ],
      },
    },
  }) as never,
);
// #10170: a card with a soft default outfit. Naming it, or taking the outfit off, clears the pick.
const wren = await createCharactersStorage(db).create(
  characterDataSchema.parse({
    name: "Wren",
    extensions: {
      wardrobe: {
        items: [
          { id: "wren-casual", name: "Casual", mode: "outfit", prose: "A grey jumper.", default: true },
          { id: "wren-gala", name: "Gala", mode: "outfit", prose: "A green gown." },
          { id: "off", name: "Robe", mode: "outfit", prose: "A bathrobe." },
          { id: "wren-bird", name: "Bird", mode: "transformation", prose: "A small brown wren." },
        ],
      },
    },
  }) as never,
);
const wardrobeCards = [...ravenCards, { id: crow.id, name: "Crow" }, { id: wren.id, name: "Wren" }];
const picksOf = async (chatId: string) => (await chatsStore.getById(chatId))?.metadata;
const outfitsOn = { changeOutfitsFromStory: true };
const wardrobeResult = (wardrobe: unknown, presentCharacters?: unknown) =>
  result({
    agentId: "agent-characters",
    agentType: "character-tracker",
    type: "character_tracker_update",
    data: { ...(presentCharacters === undefined ? {} : { presentCharacters }), wardrobe },
  });
const ravenPick = async (chatId: string) => {
  const chat = await chatsStore.getById(chatId);
  return readChatWardrobePick(chat?.metadata, "character", raven.id);
};
const presentCharactersOf = async (tracker: Awaited<ReturnType<typeof trackerChat>>) => {
  const raw = (await tracker.snapshot()).presentCharacters;
  return (typeof raw === "string" ? JSON.parse(raw) : raw) as Array<Record<string, unknown>>;
};

const playerStatsOf = (snapshot: TrackerSnapshotRow) =>
  typeof snapshot.playerStats === "string" ? JSON.parse(snapshot.playerStats) : snapshot.playerStats;

const customResult = (fields: unknown) => result({ type: "custom_tracker_update", data: { fields } });

const worldFieldsOf = (snapshot: TrackerSnapshotRow) => {
  const raw = snapshot.worldCustomFields as unknown;
  return (typeof raw === "string" ? JSON.parse(raw) : raw) as Array<{ name: string; value: unknown }>;
};

/** One tracker group each: a row whose value is locked, and a whole list that writes its name with `spelling` (#11760). */
function lockedRowCases() {
  type LockedRowCase = {
    group: string;
    saved: Record<string, unknown>;
    locks: Record<string, boolean>;
    reply: (spelling: (name: string) => string) => Partial<AgentResult>;
    rows: (snapshot: TrackerSnapshotRow) => unknown;
    expected: unknown;
    agentSettings?: Record<string, unknown>;
  };
  const parsed = (raw: unknown) => (typeof raw === "string" ? JSON.parse(raw) : raw);
  const characters = (snapshot: TrackerSnapshotRow) =>
    parsed(snapshot.presentCharacters) as Array<Record<string, unknown>>;
  const coins = { name: "Gold Coins", value: "10" };
  const energy = { name: "Energy", value: 40, max: 100, color: "#22c55e" };
  const mp = { name: "MP", value: 50, max: 100, color: "#3b82f6" };
  const mira = { characterId: "npc-mira", name: "Mira" };
  const health = { name: "Health", value: 5, max: 10, color: "#ef4444" };
  const quest = {
    questEntryId: "Find the key",
    name: "Find the key",
    currentStage: 0,
    completed: false,
    objectives: [{ text: "Search the study", completed: false }],
  };
  const inventory = (
    [
      ["currencies", "inventoryTrackerCurrencies"],
      ["equipped", "inventoryTrackerEquipped"],
      ["inventory", "inventoryTrackerInventory"],
    ] as Array<[InventoryTrackerGroup, string]>
  ).map(([group, key]): LockedRowCase => {
    const row = { name: "Gold Coins", qty: 10 };
    return {
      group: `inventory ${group}`,
      saved: { playerStats: { [key]: [row] } },
      locks: { [roleplayInventoryTrackerLockKey(group, row, "qty", 0)]: true },
      reply: (spelling) => ({
        type: "inventory_tracker_update",
        data: { [group]: [{ name: spelling(row.name), qty: 99 }] },
      }),
      rows: (snapshot) => playerStatsOf(snapshot)[key],
      expected: [row],
    };
  });
  const others: LockedRowCase[] = [
    {
      group: "custom tracker field",
      saved: { playerStats: { customTrackerFields: [coins] } },
      locks: { [customTrackerLockKey(coins, "value", 0)]: true },
      reply: (spelling) => ({
        type: "custom_tracker_update",
        data: { fields: [{ name: spelling(coins.name), value: "99" }] },
      }),
      rows: (snapshot) => playerStatsOf(snapshot).customTrackerFields,
      expected: [coins],
    },
    {
      group: "world custom field",
      saved: { worldCustomFields: [{ ...coins, icon: "star" }] },
      locks: { [worldCustomFieldTrackerLockKey(coins, "value", 0)]: true },
      reply: (spelling) => ({
        type: "game_state_update",
        data: { worldCustomFields: [{ name: spelling(coins.name), value: "99" }] },
      }),
      rows: (snapshot) => worldFieldsOf(snapshot).map(({ name, value }) => ({ name, value })),
      expected: [coins],
    },
    {
      group: "persona stat bar",
      saved: { personaStats: [energy] },
      locks: { [personaStatTrackerLockKey(energy, "value", 0)]: true },
      reply: (spelling) => ({
        type: "persona_stats_update",
        data: { stats: [{ name: spelling("Energy"), value: 99 }] },
      }),
      rows: (snapshot) => parsed(snapshot.personaStats),
      expected: [energy],
    },
    {
      group: "persona pool",
      saved: { personaPools: [mp] },
      locks: { [personaPoolTrackerLockKey(mp, "value", 0)]: true },
      reply: (spelling) => ({ type: "persona_stats_update", data: { pools: [{ name: spelling("MP"), value: 99 }] } }),
      rows: (snapshot) => parsed(snapshot.personaPools),
      expected: [mp],
      agentSettings: { personaFieldsOn: ["pools"] },
    },
    {
      group: "persona custom field",
      saved: { playerStats: { personaCustomFields: [coins] } },
      locks: { [personaCustomFieldTrackerLockKey(coins, "value", 0)]: true },
      reply: (spelling) => ({
        type: "persona_stats_update",
        data: { customFields: { updates: [{ name: spelling(coins.name), value: "99" }] } },
      }),
      rows: (snapshot) => playerStatsOf(snapshot).personaCustomFields,
      expected: [coins],
      agentSettings: { personaFieldsOn: ["customFields"], personaCustomFields: [coins.name] },
    },
    {
      group: "character's mood",
      saved: { presentCharacters: [{ ...mira, mood: "wary" }] },
      locks: { [characterTrackerLockKey(mira, 0, "mood")]: true },
      reply: (spelling) => ({
        type: "character_tracker_update",
        data: { presentCharacters: [{ name: spelling("Mira"), mood: "calm" }] },
      }),
      rows: (snapshot) => characters(snapshot).map(({ characterId, mood }) => ({ characterId, mood })),
      expected: [{ characterId: "npc-mira", mood: "wary" }],
    },
    {
      group: "character without an id",
      saved: { presentCharacters: [{ name: "Mira", mood: "wary" }] },
      locks: { [characterTrackerLockKey({ characterId: "", name: "Mira" }, 0, "mood")]: true },
      reply: (spelling) => ({
        type: "character_tracker_update",
        data: { presentCharacters: [{ name: spelling("Mira"), mood: "calm" }] },
      }),
      rows: (snapshot) => characters(snapshot).map(({ name, mood }) => ({ name, mood })),
      expected: [{ name: "Mira", mood: "wary" }],
    },
    {
      group: "character's stat",
      saved: { presentCharacters: [{ ...mira, stats: [health] }] },
      locks: { [characterStatTrackerLockKey(mira, 0, health, "value", 0)]: true },
      reply: (spelling) => ({
        type: "character_tracker_update",
        data: { presentCharacters: [{ ...mira, stats: [{ ...health, name: spelling("Health"), value: 9 }] }] },
      }),
      rows: (snapshot) => characters(snapshot)[0]!.stats,
      expected: [health],
    },
    {
      group: "character's custom field",
      saved: { presentCharacters: [{ ...mira, customFields: { Goal: "Hide" } }] },
      locks: { [characterCustomFieldTrackerLockKey(mira, 0, "Goal", "value")]: true },
      reply: (spelling) => ({
        type: "character_tracker_update",
        data: { presentCharacters: [{ ...mira, customFields: { [spelling("Goal")]: "Fight" } }] },
      }),
      rows: (snapshot) => (characters(snapshot)[0]!.customFields as Record<string, string>).Goal,
      expected: "Hide",
    },
    {
      group: "quest objective",
      saved: { playerStats: { activeQuests: [quest] } },
      locks: { [questObjectiveTrackerLockKey(quest, 0, quest.objectives[0], "completed", 0)]: true },
      reply: (spelling) => ({
        type: "quest_update",
        data: {
          updates: [
            {
              questName: quest.name,
              action: "update",
              objectives: [{ text: spelling(quest.objectives[0]!.text), completed: true }],
            },
          ],
        },
      }),
      rows: (snapshot) => playerStatsOf(snapshot).activeQuests[0].objectives,
      expected: quest.objectives,
    },
  ];
  return [...inventory, ...others];
}

try {
  await runNamedCases([
    {
      name: "every result type says whether its effect is shared, and every shared type has a handler",
      run: () => {
        assert.deepEqual(Object.keys(AGENT_RESULT_EFFECT_COVERAGE).sort(), [...AGENT_RESULT_TYPE_VALUES].sort());
        const sharedInTable = AGENT_RESULT_TYPE_VALUES.filter(
          (type) => AGENT_RESULT_EFFECT_COVERAGE[type] === "shared",
        );
        assert.deepEqual([...SHARED_AGENT_RESULT_EFFECT_TYPES].sort(), sharedInTable.sort());
      },
    },
    {
      name: "CYOA choices are saved on the message's swipe, the same way from generate and from retry",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const { deps, writes } = fakeDeps({ origin, signal: new AbortController().signal });
          assert.equal(await applyAgentResultEffect(result(), deps), true);
          assert.deepEqual(writes, [
            { id: "msg-1", swipeIndex: 2, partial: { cyoaChoices: [{ label: "A", text: "Open the door" }] } },
          ]);
        }
      },
    },
    {
      name: "failed results, empty choices and a missing message write nothing",
      run: async () => {
        const { deps, writes } = fakeDeps();
        assert.equal(await applyAgentResultEffect(result({ success: false }), deps), false);
        assert.equal(await applyAgentResultEffect(result({ data: null }), deps), false);
        assert.equal(await applyAgentResultEffect(result({ data: { choices: [] } }), deps), true);
        const noMessage = fakeDeps({ messageId: null });
        assert.equal(await applyAgentResultEffect(result(), noMessage.deps), true);
        assert.deepEqual([...writes, ...noMessage.writes], []);
      },
    },
    {
      name: "types that are not shared yet are left to the route",
      run: async () => {
        const { deps, writes, patches } = fakeDeps();
        const echo = result({ type: "echo_message", data: { message: "hi" } });
        assert.equal(await applyAgentResultEffect(echo, deps), false);
        assert.deepEqual([writes, patches], [[], []]);
      },
    },
    {
      name: "a cancelled retry stops before writing and passes the abort on",
      run: async () => {
        const controller = new AbortController();
        controller.abort();
        const { deps, writes } = fakeDeps({ origin: "retry", signal: controller.signal });
        await assert.rejects(applyAgentResultEffect(result(), deps), { name: "AbortError" });
        assert.deepEqual(writes, []);

        const tracker = await trackerChat();
        const cancelled = fakeDeps({ origin: "retry", signal: controller.signal }, { chatId: tracker.chatId });
        await assert.rejects(applyAgentResultEffect(questResult, cancelled.deps), { name: "AbortError" });
        assert.equal((await tracker.snapshot()).playerStats, null);
        assert.deepEqual(cancelled.patches, []);
      },
    },
    {
      name: "a storage failure is logged, not thrown, so the other results still apply",
      run: async () => {
        const { deps } = fakeDeps({}, { fail: true });
        assert.equal(await applyAgentResultEffect(result(), deps), true);
      },
    },
    {
      name: "quests land on the snapshot and in the journal the same way from generate and from retry",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const tracker = await trackerChat();
          const { deps, patches } = fakeDeps({ origin }, { chatId: tracker.chatId });
          assert.equal(await applyAgentResultEffect(questResult, deps), true);
          const quests = playerStatsOf(await tracker.snapshot()).activeQuests;
          assert.deepEqual(
            quests.map((quest: { name: string }) => quest.name),
            ["Find the brass key"],
            origin,
          );
          assert.equal(patches.length, 1, origin);
          assert.equal((await tracker.journal())?.quests.length, 1, origin);
        }
      },
    },
    {
      name: "re-running the quest and inventory agents on the same reply adds no second journal entry",
      run: async () => {
        const tracker = await trackerChat();
        for (const origin of ["generate", "retry"] as const) {
          const { deps } = fakeDeps({ origin }, { chatId: tracker.chatId });
          await applyAgentResultEffect(questResult, deps);
          await applyAgentResultEffect(inventoryResult, deps);
        }
        const journal = await tracker.journal();
        assert.equal(journal?.quests.length, 1);
        assert.equal(journal?.entries.filter((entry) => entry.type === "quest").length, 1);
        assert.deepEqual(
          journal?.inventoryLog.map((entry) => entry.item),
          ["Rope"],
        );
      },
    },
    {
      name: "persona stats, inventory and custom tracker fields are written to the message's snapshot",
      run: async () => {
        const tracker = await trackerChat();
        const { deps, patches } = fakeDeps({ origin: "retry" }, { chatId: tracker.chatId });
        await applyAgentResultEffect(
          result({
            type: "persona_stats_update",
            data: { stats: [{ name: "Energy", value: 40, max: 100, color: "#22c55e" }], status: "Tired" },
          }),
          deps,
        );
        await applyAgentResultEffect(inventoryResult, deps);
        await applyAgentResultEffect(
          result({ type: "custom_tracker_update", data: { fields: [{ name: "Clue", value: "north gate" }] } }),
          deps,
        );
        const snapshot = await tracker.snapshot();
        const personaStats =
          typeof snapshot.personaStats === "string" ? JSON.parse(snapshot.personaStats) : snapshot.personaStats;
        assert.equal(personaStats[0].name, "Energy");
        const playerStats = playerStatsOf(snapshot);
        assert.equal(playerStats.status, "Tired");
        assert.deepEqual(
          playerStats.inventoryTrackerInventory.map((item: { name: string }) => item.name),
          ["Rope"],
        );
        assert.deepEqual(playerStats.customTrackerFields, [{ name: "Clue", value: "north gate" }]);
        assert.equal(patches.length, 3);
      },
    },
    // #11760: the name is part of the lock's key, so a list that respells a locked row's name must not rename the row.
    ...lockedRowCases().map(({ group, saved, locks, reply, rows, expected, agentSettings }) => ({
      name: `a whole list that respells a locked name keeps the row and its lock: ${group} (#11760)`,
      run: async () => {
        const tracker = await trackerChat();
        await gameStates.updateByMessage("msg-1", 0, tracker.chatId, { ...saved, fieldLocks: locks } as never);
        const { deps } = fakeDeps({}, { chatId: tracker.chatId, agentSettings });
        deps.trackers.personaPools = [{ name: "MP", value: 50, max: 100, color: "#3b82f6" }];
        // The second reply is the one that changed the value once the first had renamed the row.
        for (const spelling of [(name: string) => ` ${name.toUpperCase()}  `, (name: string) => name.toLowerCase()]) {
          await applyAgentResultEffect(result(reply(spelling)), deps);
          assert.deepEqual(rows(await tracker.snapshot()), expected, spelling("Name"));
        }
      },
    })),
    {
      name: "a list still renames a row that has no lock (#11760)",
      run: async () => {
        const tracker = await trackerChat();
        await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
          playerStats: {
            customTrackerFields: [{ name: "Coins", value: "10" }],
            inventoryTrackerInventory: [{ name: "Rope" }],
          },
          fieldLocks: { [customTrackerLockKey({ name: "Mood" }, "value", 0)]: true },
        } as never);
        const { deps } = fakeDeps({}, { chatId: tracker.chatId });
        await applyAgentResultEffect(customResult([{ name: "COINS", value: "9" }]), deps);
        await applyAgentResultEffect(
          result({ type: "inventory_tracker_update", data: { inventory: [{ name: "ROPE", qty: 2 }] } }),
          deps,
        );
        const stats = playerStatsOf(await tracker.snapshot());
        assert.deepEqual(stats.customTrackerFields, [{ name: "COINS", value: "9" }]);
        assert.deepEqual(stats.inventoryTrackerInventory, [{ name: "ROPE", qty: 2 }]);
      },
    },
    {
      name: "a reply sets a Custom Tracker row's name and value only, and never a lock (#11760)",
      run: async () => {
        const sent = [{ name: "Coins", value: "10", locked: true, icon: "coin", note: "extra" }];
        for (const fields of [sent, { updates: sent }]) {
          const tracker = await trackerChat();
          const { deps } = fakeDeps({}, { chatId: tracker.chatId });
          const saved = async () => playerStatsOf(await tracker.snapshot()).customTrackerFields;
          await applyAgentResultEffect(customResult(fields), deps);
          assert.deepEqual(await saved(), [{ name: "Coins", value: "10" }]);
          await applyAgentResultEffect(customResult([{ name: "Coins", value: "11" }]), deps);
          assert.deepEqual(await saved(), [{ name: "Coins", value: "11" }], "the reply locked nothing");
          await applyAgentResultEffect(customResult({ removed: ["Coins"] }), deps);
          assert.deepEqual(await saved(), []);
        }
      },
    },
    {
      name: "a Custom Tracker row locked in older data stays locked, whatever a reply says about it (#11760)",
      run: async () => {
        const saved = [{ name: "Coins", value: "10", locked: true }];
        for (const row of [
          { name: "Coins", value: "99", locked: false },
          { name: "coins", value: "99" },
        ]) {
          for (const fields of [[row], { updates: [row] }]) {
            const tracker = await trackerChat();
            await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
              playerStats: { customTrackerFields: saved },
            } as never);
            const { deps } = fakeDeps({}, { chatId: tracker.chatId });
            for (const reply of [fields, fields, { removed: ["Coins"] }]) {
              await applyAgentResultEffect(customResult(reply), deps);
              assert.deepEqual(
                playerStatsOf(await tracker.snapshot()).customTrackerFields,
                saved,
                JSON.stringify([row, reply]),
              );
            }
          }
        }
      },
    },
    {
      name: "a reply sets only the properties a tracked character has, in the row and its stats (#11760)",
      run: async () => {
        const row = {
          name: "Mira",
          emoji: "🦊",
          mood: "wary",
          appearance: "red cloak",
          outfit: "boots",
          thoughts: "Who is there?",
          customFields: { Goal: "Hide" },
          stats: [{ name: "HP", value: 8, max: 10, color: "#ef4444" }],
        };
        const noisy = {
          ...row,
          locked: true,
          note: "extra",
          stats: [{ ...row.stats[0], locked: true, unit: "points" }],
        };
        for (const presentCharacters of [[noisy], { updates: [noisy] }]) {
          const tracker = await trackerChat();
          const { deps } = fakeDeps({}, { chatId: tracker.chatId });
          await applyAgentResultEffect(result({ type: "character_tracker_update", data: { presentCharacters } }), deps);
          const [{ characterId, avatarPath: _avatarPath, ...saved }] = (await presentCharactersOf(tracker)) as [
            Record<string, unknown>,
          ];
          assert.match(String(characterId), /^npc-/u);
          assert.deepEqual(saved, row);
        }
      },
    },
    {
      name: "a character row with neither a name nor an id is ignored (#11760)",
      run: async () => {
        const nameless = [
          { mood: "sad" },
          { name: "  ", characterId: "", mood: "sad" },
          { name: null, outfit: "coat" },
        ];
        const malformed = ["someone", null, ["Mira"]];
        const mira = { characterId: "npc-mira", name: "Mira", mood: "wary" };
        const calm = { ...mira, mood: "calm" };
        for (const [presentCharacters, expected] of [
          [nameless, mira],
          [{ updates: nameless }, mira],
          [[...nameless, { name: "Mira", mood: "calm" }], calm],
          [{ updates: [...nameless, { name: "Mira", mood: "calm" }] }, calm],
          // One such row used to lose the whole reply.
          [[...malformed, { name: "Mira", mood: "calm" }], calm],
        ] as const) {
          const tracker = await trackerChat();
          await gameStates.updateByMessage("msg-1", 0, tracker.chatId, { presentCharacters: [mira] } as never);
          const { deps } = fakeDeps({}, { chatId: tracker.chatId });
          await applyAgentResultEffect(result({ type: "character_tracker_update", data: { presentCharacters } }), deps);
          assert.deepEqual(
            (await presentCharactersOf(tracker)).map(({ characterId, name, mood }) => ({ characterId, name, mood })),
            [expected],
            JSON.stringify(presentCharacters),
          );
        }
      },
    },
    {
      name: "a bare number is saved as its text in every tracker row with a free-text value (#11762)",
      run: async () => {
        const sent = [
          { name: "Coins", value: 10 },
          { name: "Luck", value: 0.5 },
          { name: "Debt", value: 0 },
          { name: "Mood", value: "10.0" },
        ];
        const text = [
          { name: "Coins", value: "10" },
          { name: "Luck", value: "0.5" },
          { name: "Debt", value: "0" },
          { name: "Mood", value: "10.0" },
        ];
        for (const wrap of [(rows: unknown[]) => rows, (updates: unknown[]) => ({ updates })]) {
          const tracker = await trackerChat();
          const { deps } = fakeDeps(
            {},
            {
              chatId: tracker.chatId,
              agentSettings: { personaFieldsOn: ["customFields"], personaCustomFields: text.map(({ name }) => name) },
            },
          );
          await applyAgentResultEffect(customResult(wrap(sent)), deps);
          await applyAgentResultEffect(worldResult({ worldCustomFields: wrap(sent) }), deps);
          await applyAgentResultEffect(
            result({ type: "persona_stats_update", data: { customFields: { updates: sent } } }),
            deps,
          );
          const customFields = Object.fromEntries(sent.map(({ name, value }) => [name, value]));
          await applyAgentResultEffect(
            result({
              type: "character_tracker_update",
              data: { presentCharacters: wrap([{ name: "Mira", customFields }]) },
            }),
            deps,
          );
          const snapshot = await tracker.snapshot();
          const stats = playerStatsOf(snapshot);
          assert.deepEqual(stats.customTrackerFields, text, "custom tracker");
          assert.deepEqual(stats.personaCustomFields, text, "persona");
          assert.deepEqual(
            worldFieldsOf(snapshot).map(({ name, value }) => ({ name, value })),
            text,
            "world",
          );
          assert.deepEqual(
            (await presentCharactersOf(tracker))[0]!.customFields,
            Object.fromEntries(text.map(({ name, value }) => [name, value])),
            "character",
          );
        }
      },
    },
    {
      name: "persona outfit is opt-in, trimmed, clearable, locked and silent on repeated values",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const tracker = await trackerChat();
          const settings: Record<string, unknown> = {};
          const { deps, patches } = fakeDeps({ origin }, { chatId: tracker.chatId, agentSettings: settings });
          const writes = countSnapshotWrites(deps);
          const reply = (data: Record<string, unknown>) =>
            applyAgentResultEffect(result({ type: "persona_stats_update", data }), deps);
          await reply({ outfit: "Ballgown" });
          assert.equal(writes(), 0);
          assert.deepEqual(patches, []);
          settings.personaFieldsOn = ["status", "outfit"];
          await reply({ outfit: "  Ballgown  " });
          assert.equal(playerStatsOf(await tracker.snapshot()).personaOutfit, "Ballgown");
          assert.equal(playerStatsOf(await tracker.snapshot()).status, "");
          assert.deepEqual(patches, [{ playerStats: { personaOutfit: "Ballgown" } }]);
          assert.equal(writes(), 1);
          await reply({ outfit: "Ballgown" });
          for (const outfit of [null, 5, {}, []]) await reply({ outfit });
          assert.equal(writes(), 1);
          assert.equal(patches.length, 1);
          await reply({ outfit: "Ballgown", status: "Resting" });
          assert.deepEqual(patches.at(-1), { playerStats: { status: "Resting" } });
          await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
            fieldLocks: { [personaOutfitTrackerLockKey()]: true },
          });
          const beforeLock = writes();
          await reply({ outfit: "Armor" });
          assert.equal(writes(), beforeLock);
          assert.equal(playerStatsOf(await tracker.snapshot()).personaOutfit, "Ballgown");
          await gameStates.updateByMessage("msg-1", 0, tracker.chatId, { fieldLocks: {} });
          await reply({ outfit: "  " });
          assert.equal(playerStatsOf(await tracker.snapshot()).personaOutfit, "");
          assert.equal(playerStatsOf(await tracker.snapshot()).status, "Resting");
        }
      },
    },
    {
      // #11940: the active persona card's own fields join the agent's names on the first write.
      name: "persona custom fields start with the persona card's fields too",
      run: async () => {
        const tracker = await trackerChat();
        const { deps } = fakeDeps(
          {},
          {
            chatId: tracker.chatId,
            agentSettings: { personaFieldsOn: ["customFields"], personaCustomFields: ["Reputation", "Goal"] },
          },
        );
        deps.trackers.personaCustomFields = [
          { name: "goal", value: "Leave town", trackingNote: "Never saved with the chat." },
          { name: "Injuries", value: "None" },
        ];
        await applyAgentResultEffect(
          result({
            type: "persona_stats_update",
            data: { customFields: { updates: [{ name: "Injuries", value: "A cut" }] } },
          }),
          deps,
        );
        assert.deepEqual(playerStatsOf(await tracker.snapshot()).personaCustomFields, [
          { name: "Reputation", value: "" },
          { name: "Goal", value: "Leave town" },
          { name: "Injuries", value: "A cut" },
        ]);
      },
    },
    {
      name: "persona custom fields seed missing lists, accept value updates and stay separate from Custom Tracker",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          for (const saved of [undefined, null]) {
            const tracker = await trackerChat();
            if (saved === null)
              await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
                playerStats: { status: "Resting", personaCustomFields: null } as never,
              });
            const { deps, patches } = fakeDeps(
              { origin },
              {
                chatId: tracker.chatId,
                agentSettings: { personaFieldsOn: ["customFields"], personaCustomFields: ["Reputation", "Goal"] },
              },
            );
            const writes = countSnapshotWrites(deps);
            const reply = (customFields: unknown) =>
              applyAgentResultEffect(result({ type: "persona_stats_update", data: { customFields } }), deps);
            await reply({ updates: [{ name: "reputation", value: 5 }] });
            const seeded = [
              { name: "Reputation", value: "5" },
              { name: "Goal", value: "" },
            ];
            assert.deepEqual(playerStatsOf(await tracker.snapshot()).personaCustomFields, seeded);
            assert.equal(playerStatsOf(await tracker.snapshot()).customTrackerFields, undefined);
            assert.deepEqual(patches, [{ playerStats: { personaCustomFields: seeded } }]);
            assert.equal(writes(), 1);
            await reply({ updates: [{ name: " REPUTATION ", value: 5 }], removed: ["Goal"] });
            assert.equal(writes(), 1);
            assert.equal(patches.length, 1);
            await reply({ " goal ": "Find the gate", Unknown: "ignored" });
            const updated = [seeded[0], { name: "Goal", value: "Find the gate" }];
            assert.deepEqual(playerStatsOf(await tracker.snapshot()).personaCustomFields, updated);
            await applyAgentResultEffect(
              result({
                type: "custom_tracker_update",
                data: {
                  fields: { updates: [{ name: "Reputation", value: "Custom Tracker only" }] },
                },
              }),
              deps,
            );
            assert.deepEqual(playerStatsOf(await tracker.snapshot()).personaCustomFields, updated);
            const customTrackerFields = [{ name: "Reputation", value: "Custom Tracker only" }];
            assert.deepEqual(playerStatsOf(await tracker.snapshot()).customTrackerFields, customTrackerFields);
            await reply({
              updates: [
                { name: " Reputation ", value: 8 },
                { name: "REPUTATION", value: 999 },
                { name: "Unknown", value: "ignored" },
              ],
              removed: ["Goal", "Reputation"],
            });
            assert.deepEqual(playerStatsOf(await tracker.snapshot()).personaCustomFields, [
              { name: "Reputation", value: "8" },
              updated[1],
            ]);
            assert.deepEqual(playerStatsOf(await tracker.snapshot()).customTrackerFields, customTrackerFields);
          }
        }
      },
    },
    {
      name: "persona custom fields named updates or removed still update from a plain map",
      run: async () => {
        const tracker = await trackerChat();
        const { deps } = fakeDeps(
          {},
          {
            chatId: tracker.chatId,
            agentSettings: {
              personaFieldsOn: ["customFields"],
              personaCustomFields: ["updates", "removed", "Reputation"],
            },
          },
        );
        await applyAgentResultEffect(
          result({
            type: "persona_stats_update",
            data: { customFields: { updates: "No news", removed: "Nothing", Reputation: "Trusted" } },
          }),
          deps,
        );
        assert.deepEqual(playerStatsOf(await tracker.snapshot()).personaCustomFields, [
          { name: "updates", value: "No news" },
          { name: "removed", value: "Nothing" },
          { name: "Reputation", value: "Trusted" },
        ]);
      },
    },
    {
      name: "persona custom fields respect chat-owned lists, locks and rejected values",
      run: async () => {
        for (const saved of [[], [{ name: "Reputation", value: "kept" }], [{ name: "Life  Goal", value: "kept" }]]) {
          for (const locked of [false, true]) {
            const tracker = await trackerChat();
            const row = saved[0];
            await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
              playerStats: { status: "Resting", personaCustomFields: saved } as never,
              fieldLocks: locked && row ? { [personaCustomFieldTrackerLockKey(row, "value", 0)]: true } : {},
            });
            const { deps, patches } = fakeDeps(
              {},
              {
                chatId: tracker.chatId,
                agentSettings: {
                  personaFieldsOn: ["customFields"],
                  personaCustomFields: ["Reputation", "Goal"],
                },
              },
            );
            const writes = countSnapshotWrites(deps);
            const reply = (customFields: unknown) =>
              applyAgentResultEffect(result({ type: "persona_stats_update", data: { customFields } }), deps);
            for (const value of [null, {}, []]) {
              await reply({
                updates: [
                  { name: row?.name ?? "Reputation", value },
                  { name: row?.name ?? "Reputation", value: "second" },
                ],
              });
            }
            assert.deepEqual(playerStatsOf(await tracker.snapshot()).personaCustomFields, saved);
            assert.equal(writes(), 0);
            assert.deepEqual(patches, []);
            await reply({
              updates: [
                { name: row?.name.toLowerCase().replace(/\s+/gu, " ") ?? "Reputation", value: 10 },
                { name: "Goal", value: "must not add" },
              ],
              removed: saved.map((field) => field.name),
            });
            const expected = row && !locked ? [{ ...row, value: "10" }] : saved;
            assert.deepEqual(playerStatsOf(await tracker.snapshot()).personaCustomFields, expected);
            assert.equal(writes(), row && !locked ? 1 : 0);
            assert.equal(playerStatsOf(await tracker.snapshot()).status, "Resting");
          }
        }
      },
    },
    {
      name: "persona custom fields seed only when switched on, including replies with no custom updates",
      run: async () => {
        for (const enabled of [false, true]) {
          const tracker = await trackerChat();
          const { deps, patches } = fakeDeps(
            {},
            {
              chatId: tracker.chatId,
              agentSettings: {
                ...(enabled ? { personaFieldsOn: ["customFields"] } : {}),
                personaCustomFields: ["Reputation", "Goal"],
              },
            },
          );
          const writes = countSnapshotWrites(deps);
          await applyAgentResultEffect(
            result({
              type: "persona_stats_update",
              data: enabled
                ? {}
                : {
                    customFields: { Reputation: "ignored" },
                  },
            }),
            deps,
          );
          assert.equal(writes(), enabled ? 1 : 0);
          assert.equal(patches.length, enabled ? 1 : 0);
          assert.deepEqual(
            playerStatsOf(await tracker.snapshot())?.personaCustomFields,
            enabled
              ? [
                  { name: "Reputation", value: "" },
                  { name: "Goal", value: "" },
                ]
              : undefined,
          );
        }
      },
    },
    {
      name: "persona pools clamp totals, preserve definitions and carry saved totals into the next turn",
      run: async () => {
        const mp = { name: "MP", value: 300, max: 350, color: "#3b82f6" };
        const hp = { name: "HP", value: 80, max: 100, color: "#ef4444" };
        const rpgStats = { enabled: true, hp: { value: 80, max: 100 }, attributes: [], pools: [mp, hp] };
        for (const origin of ["generate", "retry"] as const) {
          for (const incremental of [true, false]) {
            const tracker = await trackerChat();
            const { deps, patches } = fakeDeps(
              { origin },
              { chatId: tracker.chatId, agentSettings: { personaFieldsOn: ["stats", "pools"] } },
            );
            deps.trackers.personaPools = configuredPersonaPools(rpgStats);
            const rows = [
              { name: "mp", value: 500, max: 999, color: "#ffffff" },
              { name: "MP", value: 1 },
              { name: "Unknown", value: 10 },
            ];
            const reply = result({
              type: "persona_stats_update",
              data: { pools: incremental ? { updates: rows, removed: ["HP"] } : rows },
            });
            await applyAgentResultEffect(reply, deps);
            const first = [{ ...mp, value: 350 }, hp];
            assert.deepEqual(JSON.parse((await tracker.snapshot()).personaPools as string), first);
            assert.deepEqual(patches, [{ personaPools: first }]);
            const writes = countSnapshotWrites(deps);
            await applyAgentResultEffect(reply, deps);
            assert.equal(patches.length, 1);
            assert.equal(writes(), 0);
            deps.trackers.db = db;
            await gameStates.updateByMessage("msg-2", 0, tracker.chatId, {});
            deps.trackers.loadSnapshot = async () =>
              (await gameStates.getByChatAndMessage(tracker.chatId, "msg-2", 0)) as TrackerSnapshotRow;
            assert.deepEqual(JSON.parse((await deps.trackers.loadSnapshot())!.personaPools as string), first);
            await applyAgentResultEffect(
              result({ type: "persona_stats_update", data: { pools: { updates: [{ name: "hp", value: 70 }] } } }),
              deps,
            );
            assert.deepEqual(JSON.parse((await deps.trackers.loadSnapshot())!.personaPools as string), [
              { ...mp, value: 350 },
              { ...hp, value: 70 },
            ]);
          }
        }
      },
    },
    {
      name: "persona pools require the field switch and an enabled RPG card",
      run: async () => {
        const mp = { name: "MP", value: 300, max: 350, color: "#3b82f6" };
        for (const mode of ["default", "disabled", "missing"] as const) {
          const tracker = await trackerChat();
          const { deps, patches } = fakeDeps(
            {},
            { chatId: tracker.chatId, agentSettings: mode === "default" ? null : { personaFieldsOn: ["pools"] } },
          );
          deps.trackers.personaPools = configuredPersonaPools(
            mode === "missing"
              ? undefined
              : { enabled: mode !== "disabled", hp: { value: 100, max: 100 }, attributes: [], pools: [mp] },
          );
          if (mode !== "default") assert.equal(deps.trackers.personaPools, undefined);
          const writes = countSnapshotWrites(deps);
          await applyAgentResultEffect(
            result({ type: "persona_stats_update", data: { pools: { updates: [{ name: "mp", value: 500 }] } } }),
            deps,
          );
          assert.equal((await tracker.snapshot()).personaPools, null);
          assert.equal(writes(), 0);
          assert.deepEqual(patches, []);
        }
      },
    },
    {
      name: "persona pool lists own deletions and partial definitions; invalid or ambiguous totals do nothing",
      run: async () => {
        const mp = { name: "MP", value: 300, max: 350, color: "#3b82f6" };
        const hp = { name: "HP", value: 80, max: 100, color: "#ef4444" };
        for (const saved of [[], [hp], [mp, { ...mp, name: "mp" }]]) {
          const tracker = await trackerChat();
          await gameStates.updateByMessage("msg-1", 0, tracker.chatId, { personaPools: saved });
          const { deps, patches } = fakeDeps(
            {},
            { chatId: tracker.chatId, agentSettings: { personaFieldsOn: ["pools"] } },
          );
          deps.trackers.personaPools = [mp, hp];
          const writes = countSnapshotWrites(deps);
          await applyAgentResultEffect(
            result({
              type: "persona_stats_update",
              data: {
                pools: {
                  updates: [
                    { name: "MP", value: 10 },
                    { name: "HP", value: " " },
                    { name: "HP", value: 5 },
                    { name: "Unknown", value: 5 },
                  ],
                },
              },
            }),
            deps,
          );
          assert.deepEqual(JSON.parse((await tracker.snapshot()).personaPools as string), saved);
          assert.equal(writes(), 0);
          assert.deepEqual(patches, []);
        }
        const tracker = await trackerChat();
        const { deps, patches } = fakeDeps(
          {},
          { chatId: tracker.chatId, agentSettings: { personaFieldsOn: ["pools"] } },
        );
        deps.trackers.personaPools = [mp, hp];
        const writes = countSnapshotWrites(deps);
        for (const pools of [
          [],
          {},
          { updates: [] },
          [{ name: "MP", value: Infinity }],
          [{ name: "MP", value: "NaN" }],
          [{ name: "MP", value: null }],
        ]) {
          await applyAgentResultEffect(result({ type: "persona_stats_update", data: { pools } }), deps);
        }
        assert.equal((await tracker.snapshot()).personaPools, null);
        assert.equal(writes(), 0);
        assert.deepEqual(patches, []);
      },
    },
    {
      name: "persona bars and pools apply independently and pool value locks survive",
      run: async () => {
        const mp = { name: "MP", value: 300, max: 350, color: "#3b82f6" };
        const mana = { name: "Mana", value: 40, max: 100, color: "#123456" };
        for (const locked of [false, true]) {
          const tracker = await trackerChat();
          await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
            personaStats: [mana],
            personaPools: [mp],
            fieldLocks: locked ? { [personaPoolTrackerLockKey(mp, "value", 0)]: true } : {},
          });
          const { deps, patches } = fakeDeps(
            {},
            { chatId: tracker.chatId, agentSettings: { personaFieldsOn: ["stats", "pools"] } },
          );
          deps.trackers.personaStats = { enabled: true, bars: [mana] };
          deps.trackers.personaPools = [mp];
          await applyAgentResultEffect(
            result({
              type: "persona_stats_update",
              data: { stats: [{ name: "Mana", value: 60 }], pools: [{ name: "MP", value: -50 }] },
            }),
            deps,
          );
          assert.deepEqual(JSON.parse((await tracker.snapshot()).personaStats as string), [{ ...mana, value: 60 }]);
          assert.deepEqual(JSON.parse((await tracker.snapshot()).personaPools as string), [
            { ...mp, value: locked ? 300 : 0 },
          ]);
          assert.deepEqual(patches, [
            { personaStats: [{ ...mana, value: 60 }], ...(locked ? {} : { personaPools: [{ ...mp, value: 0 }] }) },
          ]);
        }
      },
    },
    {
      name: "persona partial totals preserve definitions and omitted bars from generate and retry",
      run: async () => {
        const bars = [
          { name: "Energy", value: 40, max: 100, color: "#22c55e" },
          { name: "Hygiene", value: 80, max: 100, color: "#3b82f6" },
          { name: "Mana", value: 100000, max: 3000000, color: "#123456" },
        ];
        for (const origin of ["generate", "retry"] as const) {
          for (const incremental of [false, true]) {
            const tracker = await trackerChat();
            await gameStates.updateByMessage("msg-1", 0, tracker.chatId, { personaStats: bars } as never);
            const { deps, patches } = fakeDeps({ origin }, { chatId: tracker.chatId });
            deps.trackers.personaStats = { enabled: true, bars };
            const updates = [
              { name: " energy ", value: "150", max: 999, color: "#ffffff" },
              { name: "Energy", value: 1 },
              { name: "Mana", value: -50 },
              { name: "Invented", value: 10, max: 100 },
            ];
            const data = { stats: incremental ? { updates, removed: ["Hygiene"] } : updates };
            await applyAgentResultEffect(result({ type: "persona_stats_update", data }), deps);
            const expected = [{ ...bars[0], value: 100 }, bars[1], { ...bars[2], value: 0 }];
            assert.deepEqual(JSON.parse((await tracker.snapshot()).personaStats as string), expected);
            assert.deepEqual(patches, [{ personaStats: expected }]);
            await applyAgentResultEffect(result({ type: "persona_stats_update", data }), deps);
            assert.equal(patches.length, 1, "repeated totals are a no-op");
          }
        }
      },
    },
    {
      name: "persona locked totals survive incremental writes",
      run: async () => {
        const tracker = await trackerChat();
        const bar = { name: "Energy", value: 40, max: 100, color: "#22c55e" };
        await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
          personaStats: [bar],
          fieldLocks: { [personaStatTrackerLockKey(bar, "value", 0)]: true },
        } as never);
        const { deps, patches } = fakeDeps({}, { chatId: tracker.chatId });
        await applyAgentResultEffect(
          result({ type: "persona_stats_update", data: { stats: { updates: [{ name: "energy", value: 99 }] } } }),
          deps,
        );
        assert.deepEqual(JSON.parse((await tracker.snapshot()).personaStats as string), [bar]);
        assert.deepEqual(patches, []);
      },
    },
    {
      name: "persona initialization, invalid values, disabled bars and no-op responses stay bounded",
      run: async () => {
        const tracker = await trackerChat();
        const { deps, patches } = fakeDeps({}, { chatId: tracker.chatId });
        deps.trackers.personaStats = undefined;
        await applyAgentResultEffect(result({ type: "persona_stats_update", data: { status: "Resting" } }), deps);
        assert.equal((await tracker.snapshot()).personaStats, null);
        assert.equal(playerStatsOf(await tracker.snapshot()).status, "Resting");
        patches.length = 0;
        deps.trackers.personaStats = {
          enabled: true,
          bars: [{ name: "Energy", value: 100, max: 100, color: "#22c55e" }],
        };
        for (const data of [
          {},
          { stats: [] },
          { stats: { updates: [], removed: ["Energy"] } },
          ...[null, true, "", "bad", "Infinity", {}].map((value) => ({ stats: [{ name: "Energy", value }] })),
          { stats: [{ name: "Invented", value: 5 }] },
        ]) {
          await applyAgentResultEffect(result({ type: "persona_stats_update", data }), deps);
        }
        assert.equal((await tracker.snapshot()).personaStats, null);
        assert.deepEqual(patches, []);
        deps.trackers.personaStats = { enabled: false, bars: [] };
        await applyAgentResultEffect(
          result({ type: "persona_stats_update", data: { stats: [{ name: "Energy", value: 40 }], status: "Resting" } }),
          deps,
        );
        assert.equal((await tracker.snapshot()).personaStats, null);
        assert.equal(playerStatsOf(await tracker.snapshot()).status, "Resting");
        deps.trackers.personaStats = {
          enabled: true,
          bars: [
            { name: "Energy", value: 100, max: 100, color: "#22c55e" },
            { name: "Mana", value: 50, max: 500, color: "#123456" },
          ],
        };
        await applyAgentResultEffect(
          result({ type: "persona_stats_update", data: { stats: { updates: [{ name: "Energy", value: 40 }] } } }),
          deps,
        );
        assert.deepEqual(JSON.parse((await tracker.snapshot()).personaStats as string), [
          { name: "Energy", value: 40, max: 100, color: "#22c55e" },
          { name: "Mana", value: 50, max: 500, color: "#123456" },
        ]);
      },
    },
    {
      name: "a Persona Stats field switched off is not saved from the reply; the other field still is (#10479)",
      run: async () => {
        const tracker = await trackerChat();
        const bars = { enabled: true, bars: [{ name: "Energy", value: 100, max: 100, color: "#22c55e" }] };
        const reply = () =>
          result({
            type: "persona_stats_update",
            data: { stats: { updates: [{ name: "Energy", value: 40 }] }, status: "Resting" },
          });

        const noStatus = fakeDeps({}, { chatId: tracker.chatId, agentSettings: { personaFieldsOn: ["stats"] } });
        noStatus.deps.trackers.personaStats = bars;
        await applyAgentResultEffect(reply(), noStatus.deps);
        assert.equal(JSON.parse((await tracker.snapshot()).personaStats as string)[0].value, 40);
        assert.notEqual(playerStatsOf(await tracker.snapshot())?.status, "Resting", "status is switched off");

        const noBars = fakeDeps({}, { chatId: tracker.chatId, agentSettings: { personaFieldsOn: ["status"] } });
        noBars.deps.trackers.personaStats = bars;
        await applyAgentResultEffect(
          result({
            type: "persona_stats_update",
            data: { stats: { updates: [{ name: "Energy", value: 10 }] }, status: "Resting" },
          }),
          noBars.deps,
        );
        assert.equal(JSON.parse((await tracker.snapshot()).personaStats as string)[0].value, 40, "bars are off");
        assert.equal(playerStatsOf(await tracker.snapshot()).status, "Resting");
      },
    },
    {
      name: "persona saved lists preserve deletions, duplicate definitions and exact whitespace identities",
      run: async () => {
        const energy = { name: "Energy", value: 40, max: 100, color: "#22c55e" };
        const mana = { name: "Mana", value: 50, max: 200, color: "#123456" };
        const duplicate = { name: "New Stat", value: 25, max: 100, color: "#654321" };
        for (const origin of ["generate", "retry"] as const) {
          for (const saved of [[], [energy], [energy, duplicate, { ...duplicate, value: 75 }]]) {
            const tracker = await trackerChat();
            await gameStates.updateByMessage("msg-1", 0, tracker.chatId, { personaStats: saved } as never);
            const { deps } = fakeDeps({ origin }, { chatId: tracker.chatId });
            deps.trackers.personaStats = { enabled: true, bars: [energy, mana, duplicate, duplicate] };
            await applyAgentResultEffect(
              result({
                type: "persona_stats_update",
                data: {
                  stats: {
                    updates: [
                      { name: "Energy", value: 30 },
                      { name: "Mana", value: 99 },
                      { name: "New Stat", value: 1 },
                    ],
                  },
                },
              }),
              deps,
            );
            assert.deepEqual(
              JSON.parse((await tracker.snapshot()).personaStats as string),
              saved.map((bar) => (bar.name === "Energy" ? { ...bar, value: 30 } : bar)),
            );
          }
          const tracker = await trackerChat();
          const bars = [
            { ...energy, name: "A  B" },
            { ...mana, name: "A B" },
          ];
          await gameStates.updateByMessage("msg-1", 0, tracker.chatId, { personaStats: bars } as never);
          const { deps } = fakeDeps({ origin }, { chatId: tracker.chatId });
          await applyAgentResultEffect(
            result({
              type: "persona_stats_update",
              data: {
                stats: [{ name: "A B", value: 99 }],
              },
            }),
            deps,
          );
          assert.deepEqual(JSON.parse((await tracker.snapshot()).personaStats as string), [
            bars[0],
            { ...bars[1], value: 99 },
          ]);
        }
      },
    },
    {
      name: "the character list is saved the same way from generate and retry, and a card keeps its card avatar",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const tracker = await trackerChat();
          const { deps, patches } = fakeDeps({ origin }, { chatId: tracker.chatId });
          assert.equal(await applyAgentResultEffect(characterResult, deps), true);
          const saved = await presentCharactersOf(tracker);
          assert.deepEqual(
            saved.map((character) => character.name),
            ["Alice", "Mira", "Ghost"],
            origin,
          );
          assert.equal(saved[0]!.avatarPath, "/api/avatars/alice.png", origin);
          assert.equal(patches.length, 1, origin);
        }
      },
    },
    {
      name: "character tracker avatar enrichment ignores library cards not added to the chat (#10398)",
      run: async () => {
        const charactersStore = createCharactersStorage(db);
        const wolfCard = await charactersStore.create(
          characterDataSchema.parse({ name: "Lyra Sharpfang" }) as never,
          "/api/avatars/file/lyra-sharpfang.png",
        );
        const exactCard = await charactersStore.create(
          characterDataSchema.parse({ name: "Bram" }) as never,
          "/api/avatars/file/bram-library.png",
        );
        try {
          for (const origin of ["generate", "retry"] as const) {
            const tracker = await trackerChat();
            const { deps } = fakeDeps({ origin }, { chatId: tracker.chatId });
            deps.trackers.characters.gameNpcs = [
              {
                id: "npc-mira",
                name: "Mira",
                emoji: "👤",
                description: "",
                location: "",
                reputation: 0,
                notes: [],
                avatarUrl: `/api/avatars/npc/${tracker.chatId}/mira-stored.png`,
              },
            ];
            const res = result({
              ...characterResult,
              data: {
                presentCharacters: [
                  { characterId: "card-alice", name: "Alice", mood: "calm" },
                  { characterId: "npc-lyra", name: "Lyra", mood: "polite", appearance: "human guild receptionist" },
                  { characterId: "npc-bram", name: "Bram", mood: "gruff", appearance: "dockhand" },
                  { characterId: "npc-mira", name: "Mira", mood: "curious" },
                ],
              },
            });
            assert.equal(await applyAgentResultEffect(res, deps), true, origin);
            const saved = await presentCharactersOf(tracker);
            const byName = new Map(saved.map((character) => [character.name, character]));
            assert.equal(byName.get("Alice")?.avatarPath, "/api/avatars/alice.png", `${origin}: chat card avatar`);
            assert.equal(
              byName.get("Lyra")?.avatarPath,
              undefined,
              `${origin}: unrelated library card with shared first name must not leak avatar`,
            );
            assert.equal(
              byName.get("Bram")?.avatarPath,
              undefined,
              `${origin}: unrelated library card with exact name must not leak avatar`,
            );
            assert.equal(
              byName.get("Mira")?.avatarPath,
              `/api/avatars/npc/${tracker.chatId}/mira-stored.png`,
              `${origin}: stored chat NPC avatar still fills`,
            );
          }
        } finally {
          if (wolfCard?.id) await charactersStore.remove(wolfCard.id);
          if (exactCard?.id) await charactersStore.remove(exactCard.id);
        }
      },
    },
    {
      name: "a snapshot whose stored character list is not a list still takes the new characters",
      run: async () => {
        const tracker = await trackerChat();
        await gameStates.updateByMessage("msg-1", 0, tracker.chatId, { presentCharacters: { damaged: true } } as never);
        const { deps, patches } = fakeDeps({ origin: "retry" }, { chatId: tracker.chatId });
        await applyAgentResultEffect(characterResult, deps);
        assert.deepEqual(
          (await presentCharactersOf(tracker)).map((character) => character.name),
          ["Alice", "Mira", "Ghost"],
        );
        assert.equal(patches.length, 1);

        const unparseable = await trackerChat();
        const run = fakeDeps({ origin: "retry" }, { chatId: unparseable.chatId });
        run.deps.trackers.characters.loadBaseline = async () => ({ id: "row-x", presentCharacters: "[{ not json" });
        await applyAgentResultEffect(characterResult, run.deps);
        assert.deepEqual(
          (await presentCharactersOf(unparseable)).map((character) => character.name),
          ["Alice", "Mira", "Ghost"],
        );
      },
    },
    {
      name: "re-running the character tracker writes each new NPC to the journal once and never a card character",
      run: async () => {
        const tracker = await trackerChat();
        for (const origin of ["generate", "retry", "retry"] as const) {
          await applyAgentResultEffect(characterResult, fakeDeps({ origin }, { chatId: tracker.chatId }).deps);
        }
        const journal = (await tracker.journal()) as unknown as { npcLog: Array<{ npcName: string }> };
        assert.deepEqual(journal.npcLog.map((entry) => entry.npcName).sort(), ["Ghost", "Mira"]);
      },
    },
    {
      name: "a switched-off chat character is tracked as their card, not drawn or journaled as an NPC (#11164)",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const tracker = await trackerChat();
          const { deps, portraitCalls } = fakeDeps(
            { origin },
            {
              chatId: tracker.chatId,
              portraitSettings: portraitsOn,
              agentSettings: outfitsOn,
              inactiveCards: [
                { id: raven.id, name: "Raven", nameAliases: ["Mira"], avatarPath: "/api/avatars/raven.png" },
              ],
            },
          );
          await applyAgentResultEffect(
            result({
              ...characterResult,
              data: {
                presentCharacters: [{ name: "Mira", appearance: "red cloak", mood: "wary" }],
                wardrobe: [{ character: "Raven", outfit: "Swimsuit" }],
              },
            }),
            deps,
          );
          const [row] = JSON.parse(String((await tracker.snapshot()).presentCharacters)) as Array<
            Record<string, unknown>
          >;
          assert.equal(row?.characterId, raven.id, origin);
          assert.equal(row?.name, "Mira");
          assert.equal(row?.avatarPath, "/api/avatars/raven.png");
          assert.deepEqual(portraitCalls, []);
          const journal = (await tracker.journal()) as unknown as { npcLog?: unknown[] } | undefined;
          assert.deepEqual(journal?.npcLog ?? [], []);
          assert.equal(
            readChatWardrobePick(await picksOf(tracker.chatId), "character", raven.id),
            null,
            "the tracker isn't shown an inactive card's Wardrobe, so it can't change it",
          );
        }
      },
    },
    {
      name: "a failed read of the inactive cards still saves the active characters (#11164)",
      run: async () => {
        const tracker = await trackerChat();
        const { deps } = fakeDeps({}, { chatId: tracker.chatId });
        deps.trackers.characters.loadInactiveCards = async () => {
          throw new Error("read failed");
        };
        await applyAgentResultEffect(characterResult, deps);
        const rows = JSON.parse(String((await tracker.snapshot()).presentCharacters)) as Array<Record<string, unknown>>;
        assert.equal(rows.find((row) => row.name === "Alice")?.characterId, "card-alice");
      },
    },
    {
      name: "a cast member of an active card doesn't wear an inactive namesake's picture (#11164)",
      run: async () => {
        const tracker = await trackerChat();
        const { deps } = fakeDeps(
          {},
          {
            chatId: tracker.chatId,
            cards: [{ id: "card-house", name: "The House", description: "[CHARACTER: Mira]\n[CHARACTER: Ilse]" }],
            inactiveCards: [{ id: "card-mira", name: "Mira", avatarPath: "/api/avatars/mira.png" }],
          },
        );
        await applyAgentResultEffect(
          result({ ...characterResult, data: { presentCharacters: [{ name: "Mira", mood: "wary" }] } }),
          deps,
        );
        const [row] = JSON.parse(String((await tracker.snapshot()).presentCharacters)) as Array<
          Record<string, unknown>
        >;
        assert.equal(row?.characterId, "card-house:cast:mira");
        assert.equal(row?.avatarPath ?? null, null);
      },
    },
    {
      name: "the character tracker fills a bare tracked NPC from its row, and never overwrites what an NPC already has",
      run: async () => {
        const tracker = await trackerChat();
        // Mira as a portrait made her: a name and a picture only. Ghost already has a description of the model's.
        const bare = { id: "mira", name: "Mira", emoji: "👤", description: "", location: "", reputation: 0, notes: [] };
        const described = {
          id: "ghost-id",
          name: "Ghost",
          emoji: "👻",
          description: "A cold draught in the hall.",
          descriptionSource: "model",
          location: "Hall",
          reputation: 0,
          notes: [],
        };
        await chatsStore.patchMetadata(tracker.chatId, { gameNpcs: [bare, described] });
        // The run's snapshot predates both NPCs (a portrait saved them mid-run): the fill reads the chat as it is now.
        const run = fakeDeps({}, { chatId: tracker.chatId });
        const emitted: Array<Record<string, unknown>> = [];
        run.deps.trackers.characters.emitMetadataPatch = (patch) => emitted.push(patch);
        const withPronouns = result({
          agentId: "agent-characters",
          agentType: "character-tracker",
          type: "character_tracker_update",
          data: {
            presentCharacters: [
              // The packaged tracker keeps gender and pronouns in its custom fields.
              {
                name: "Mira",
                appearance: "red cloak",
                mood: "wary",
                customFields: { Gender: "female", pronouns: "she/her" },
              },
              { name: "Ghost", appearance: "translucent", mood: "unseen" },
            ],
          },
        });
        await applyAgentResultEffect(withPronouns, run.deps);
        const fresh = await chatsStore.getById(tracker.chatId);
        const meta = typeof fresh?.metadata === "string" ? JSON.parse(fresh.metadata) : (fresh?.metadata ?? {});
        const npcs = meta.gameNpcs as Array<Record<string, unknown>>;
        const mira = npcs.find((npc) => npc.name === "Mira");
        assert.equal(mira?.description, "red cloak");
        assert.equal(mira?.descriptionSource, "narration");
        assert.equal(mira?.gender, "female");
        assert.equal(mira?.pronouns, "she/her");
        assert.deepEqual(
          npcs.find((npc) => npc.name === "Ghost"),
          described,
        );
        assert.deepEqual(
          (emitted[0]?.gameNpcs as Array<Record<string, unknown>>)?.find((npc) => npc.name === "Mira"),
          mira,
        );
        // Nothing left to fill: no second write, so the chat's updated time is not bumped every turn.
        const writesBefore = run.metadataWrites.count;
        await applyAgentResultEffect(withPronouns, run.deps);
        assert.equal(run.metadataWrites.count, writesBefore);
      },
    },
    {
      name: "missing NPC portraits are drawn in the background and saved, never for a card or an NPC with no looks",
      run: async () => {
        const tracker = await trackerChat();
        const run = fakeDeps({ origin: "retry" }, { chatId: tracker.chatId, portraitSettings: portraitsOn });
        await applyAgentResultEffect(characterResult, run.deps);
        const savedInBackground = await run.backgroundSave;
        assert.deepEqual(run.portraitCalls, ["Mira"]);
        const miraPortrait = `/api/avatars/npc/${tracker.chatId}/Mira.png`;
        assert.equal(savedInBackground.find((character) => character.name === "Mira")?.avatarPath, miraPortrait);
        const stored = await presentCharactersOf(tracker);
        assert.equal(stored.find((character) => character.name === "Mira")?.avatarPath, miraPortrait);
        assert.equal(run.patches.length, 2, "the list, then the list with the portrait");
      },
    },
    {
      name: "no portrait is drawn with the setting off, after a cancel, or while the same NPC is still being drawn",
      run: async () => {
        const off = fakeDeps({}, { chatId: (await trackerChat()).chatId });
        await applyAgentResultEffect(characterResult, off.deps);
        assert.deepEqual(off.portraitCalls, []);

        const controller = new AbortController();
        controller.abort();
        const cancelled = fakeDeps(
          { origin: "retry", signal: controller.signal },
          { chatId: (await trackerChat()).chatId, portraitSettings: portraitsOn },
        );
        await assert.rejects(applyAgentResultEffect(characterResult, cancelled.deps), { name: "AbortError" });
        assert.deepEqual(cancelled.portraitCalls, []);

        const tracker = await trackerChat();
        let finishDrawing: () => void = () => {};
        const drawing = new Promise<void>((resolve) => (finishDrawing = resolve));
        const slow = fakeDeps(
          { origin: "retry" },
          {
            chatId: tracker.chatId,
            portraitSettings: portraitsOn,
            drawPortrait: async (name) => {
              await drawing;
              return `/slow/${name}.png`;
            },
          },
        );
        await applyAgentResultEffect(characterResult, slow.deps);
        const second = fakeDeps({ origin: "retry" }, { chatId: tracker.chatId, portraitSettings: portraitsOn });
        await applyAgentResultEffect(characterResult, second.deps);
        assert.deepEqual([slow.portraitCalls, second.portraitCalls], [["Mira"], []]);
        finishDrawing();
        await slow.backgroundSave;
      },
    },
    {
      name: "a tracker backfill's step draws no portrait and writes no journal (#11942)",
      run: async () => {
        const tracker = await trackerChat();
        const step = fakeDeps({ origin: "backfill" }, { chatId: tracker.chatId, portraitSettings: portraitsOn });
        await applyAgentResultEffect(characterResult, step.deps);
        assert.ok((await presentCharactersOf(tracker)).some((character) => character.name === "Mira"));
        assert.deepEqual(step.portraitCalls, []);
        assert.equal(await tracker.journal(), undefined);
      },
    },
    {
      name: "a tracker backfill's save draws its portraits once every result is in (#11942)",
      run: async () => {
        const tracker = await trackerChat();
        const strict = { afterAll: [] as Array<() => void> };
        const save = fakeDeps({ origin: "retry", strict }, { chatId: tracker.chatId, portraitSettings: portraitsOn });
        await applyAgentResultEffect(characterResult, save.deps);
        assert.deepEqual(save.portraitCalls, []);
        for (const start of strict.afterAll) start();
        assert.deepEqual(save.portraitCalls, ["Mira"]);
        await save.backgroundSave;
      },
    },
    {
      name: "the per-route step switches turn an extra off for that route only",
      run: async () => {
        const saved = { ...CHARACTER_TRACKER_STEPS.retry };
        CHARACTER_TRACKER_STEPS.retry = { ...saved, drawPortraits: false, journal: false };
        try {
          const tracker = await trackerChat();
          const retry = fakeDeps({ origin: "retry" }, { chatId: tracker.chatId, portraitSettings: portraitsOn });
          await applyAgentResultEffect(characterResult, retry.deps);
          assert.deepEqual(retry.portraitCalls, []);
          assert.equal(await tracker.journal(), undefined);
          const generate = fakeDeps({ origin: "generate" }, { chatId: tracker.chatId, portraitSettings: portraitsOn });
          await applyAgentResultEffect(characterResult, generate.deps);
          assert.deepEqual(generate.portraitCalls, ["Mira"]);
          await generate.backgroundSave;
        } finally {
          CHARACTER_TRACKER_STEPS.retry = saved;
        }
      },
    },
    {
      name: "an NPC keeps the id the server gave it when the model writes the id differently (#9541)",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const tracker = await trackerChat();
          const turn = (presentCharacters: Array<Record<string, unknown>>) =>
            applyAgentResultEffect(
              result({ ...characterResult, data: { presentCharacters } }),
              fakeDeps({ origin }, { chatId: tracker.chatId }).deps,
            );
          await turn([
            { characterId: "Alice", name: "Alice" },
            { characterId: "Garrick Thum", name: "Garrick Thum", mood: "calm" },
          ]);
          const [alice, garrick] = await presentCharactersOf(tracker);
          assert.equal(alice!.characterId, "card-alice", origin);
          assert.match(String(garrick!.characterId), /^npc-/, origin);
          await turn([
            { characterId: "Alice", name: "Alice" },
            { characterId: "garrick_thum", name: "Garrick Thum", mood: "angry" },
          ]);
          const after = await presentCharactersOf(tracker);
          assert.equal(after[1]!.characterId, garrick!.characterId, origin);
          assert.equal(after[1]!.mood, "angry", origin);
        }
      },
    },
    {
      name: "avatar, crop, portrait framing and id aliases stay the server's: omitted ones survive, model-written ones are ignored (#9555)",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const tracker = await trackerChat();
          const turn = (presentCharacters: unknown) =>
            applyAgentResultEffect(
              result({ ...characterResult, data: { presentCharacters } }),
              fakeDeps({ origin }, { chatId: tracker.chatId }).deps,
            );
          await turn([
            { name: "Alice", mood: "calm" },
            { name: "Garrick Thum", mood: "calm" },
          ]);
          const [, first] = await presentCharactersOf(tracker);
          const garrickId = String(first!.characterId);
          const crop = { srcX: 0.1, srcY: 0.2, srcWidth: 0.5, srcHeight: 0.6 };
          const storedAvatar = `/api/avatars/npc/${tracker.chatId}/garrick-portrait.png`;
          const stored = (await presentCharactersOf(tracker)).map((row) =>
            row.name === "Garrick Thum"
              ? {
                  ...row,
                  avatarPath: storedAvatar,
                  avatarCrop: crop,
                  portraitFocusX: 40,
                  portraitFocusY: 20,
                  portraitZoom: 1.5,
                  idAliases: ["garrick-old"],
                }
              : row,
          );
          await gameStates.updateByMessage("msg-1", 0, tracker.chatId, { presentCharacters: stored } as never);

          const assertServerOwned = async (label: string) => {
            const rows = await presentCharactersOf(tracker);
            const alice = rows.find((row) => row.name === "Alice");
            const garrick = rows.find((row) => row.name === "Garrick Thum");
            assert.equal(alice!.avatarPath, "/api/avatars/alice.png", `${origin} ${label}: card avatar`);
            assert.equal(garrick!.characterId, garrickId, `${origin} ${label}: id`);
            assert.equal(garrick!.avatarPath, storedAvatar, `${origin} ${label}: avatar`);
            assert.deepEqual(garrick!.avatarCrop, crop, `${origin} ${label}: crop`);
            assert.equal(garrick!.portraitFocusX, 40, `${origin} ${label}: focus x`);
            assert.equal(garrick!.portraitFocusY, 20, `${origin} ${label}: focus y`);
            assert.equal(garrick!.portraitZoom, 1.5, `${origin} ${label}: zoom`);
            assert.ok((garrick!.idAliases as string[]).includes("garrick-old"), `${origin} ${label}: aliases kept`);
            assert.ok(!(garrick!.idAliases as string[]).includes("bogus"), `${origin} ${label}: no model alias`);
            return rows;
          };

          // Full-array output without the fields, as the model now sees the rows.
          await turn([
            { characterId: "card-alice", name: "Alice", mood: "calm" },
            { characterId: garrickId, name: "Garrick Thum", mood: "tired" },
          ]);
          await assertServerOwned("omitted");

          // Full-array output with guessed values.
          const guessed = {
            avatarPath: "/evil.png",
            avatarCrop: { srcX: 0, srcY: 0, srcWidth: 0.9, srcHeight: 0.9 },
            portraitFocusX: 99,
            portraitFocusY: 99,
            portraitZoom: 9,
            idAliases: ["bogus"],
          };
          await turn([
            { characterId: "card-alice", name: "Alice", ...guessed },
            { characterId: garrickId, name: "Garrick Thum", mood: "angry", ...guessed },
          ]);
          const afterFull = await assertServerOwned("full array");
          assert.equal(afterFull.find((row) => row.name === "Garrick Thum")!.mood, "angry", origin);

          // Incremental output with guessed values, plus a new arrival with a guessed avatar.
          await turn({
            updates: [
              { characterId: garrickId, name: "Garrick Thum", mood: "wary", ...guessed },
              { name: "Pell", mood: "curious", appearance: "short", avatarPath: "/evil.png" },
            ],
          });
          const afterUpdate = await assertServerOwned("incremental");
          assert.equal(afterUpdate.find((row) => row.name === "Garrick Thum")!.mood, "wary", origin);
          const pell = afterUpdate.find((row) => row.name === "Pell");
          assert.ok(pell, origin);
          assert.notEqual(pell!.avatarPath, "/evil.png", origin);
          assert.equal(pell!.idAliases === undefined || !(pell!.idAliases as string[]).includes("bogus"), true);
        }
      },
    },
    {
      name: "a field switched off is not saved from the tracker's reply, and the stored value stays (#10266)",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const tracker = await trackerChat();
          const turn = (presentCharacters: unknown, settings: Record<string, unknown> | null) =>
            applyAgentResultEffect(
              result({ ...characterResult, data: { presentCharacters } }),
              fakeDeps({ origin }, { chatId: tracker.chatId, portraitSettings: settings }).deps,
            );
          await turn(
            [{ name: "Mira", mood: "wary", thoughts: "Stored thought", stats: [{ name: "HP", value: 5 }] }],
            null,
          );
          const off = { characterFieldsOff: ["thoughts", "stats"] };
          await turn(
            [
              { name: "Mira", mood: "calm", thoughts: "New thought", stats: [{ name: "HP", value: 1 }] },
              { name: "Pell", mood: "curious", thoughts: "Pell's thought" },
            ],
            off,
          );
          const [mira, pell] = await presentCharactersOf(tracker);
          assert.equal(mira!.mood, "calm", origin);
          assert.equal(mira!.thoughts, "Stored thought", origin);
          assert.deepEqual(
            (mira!.stats as Array<{ value: number }>).map((stat) => stat.value),
            [5],
            origin,
          );
          assert.equal(pell!.mood, "curious", origin);
          assert.equal("thoughts" in pell!, false, origin);

          await turn({ updates: [{ name: "Mira", mood: "tired", thoughts: "Incremental thought" }] }, off);
          const [afterUpdate] = await presentCharactersOf(tracker);
          assert.equal(afterUpdate!.mood, "tired", origin);
          assert.equal(afterUpdate!.thoughts, "Stored thought", origin);
        }
      },
    },
    {
      name: "someone who left and came back keeps what an incremental reply leaves out (#12243)",
      run: async () => {
        const garrick = {
          characterId: "npc-garrick",
          name: "Garrick",
          emoji: "🔨",
          mood: "tired",
          appearance: "Broad, grey beard",
          outfit: "Leather apron",
          thoughts: "Time to close the forge",
        };
        for (const origin of ["generate", "retry"] as const) {
          const tracker = await trackerChat();
          const turn = (presentCharacters: unknown, history: Array<Record<string, unknown>> = []) =>
            applyAgentResultEffect(
              result({ ...characterResult, data: { presentCharacters } }),
              fakeDeps({ origin }, { chatId: tracker.chatId, history }).deps,
            );
          await turn([{ name: "Mira", mood: "wary" }]);
          const [mira] = await presentCharactersOf(tracker);
          const history = [garrick, { ...mira, outfit: "Red coat" }];

          await turn({ updates: [{ name: "Garrick", mood: "angry", outfit: null }] }, history);
          const [miraAfter, garrickAfter] = await presentCharactersOf(tracker);
          for (const [field, value] of Object.entries({ ...garrick, mood: "angry", outfit: null }))
            assert.equal(garrickAfter![field], value, `${origin}: ${field}`);
          assert.equal(miraAfter!.outfit, undefined, `${origin}: someone still there keeps their stored row`);

          // A full list says everything about everyone on it, so nothing is filled in.
          await turn({ removed: ["Garrick"] }, history);
          await turn([{ name: "Garrick", mood: "calm" }], history);
          const [listed] = await presentCharactersOf(tracker);
          assert.equal(listed!.mood, "calm", origin);
          assert.equal(listed!.appearance, undefined, origin);
        }
      },
    },
    {
      name: "default custom fields seed only characters tracked for the first time (#10266)",
      run: async () => {
        const tracker = await trackerChat();
        const turn = (presentCharacters: unknown, settings: Record<string, unknown> | null) =>
          applyAgentResultEffect(
            result({ ...characterResult, data: { presentCharacters } }),
            fakeDeps(
              { origin: "retry" },
              {
                chatId: tracker.chatId,
                portraitSettings: settings,
                history: [{ characterId: "npc-tobin", name: "Old Tobin", mood: "grumpy" }],
              },
            ).deps,
          );
        // With no default custom fields nothing is added, as before.
        await turn([{ name: "Mira", mood: "wary", customFields: { Secret: "the key" } }], null);
        assert.deepEqual((await presentCharactersOf(tracker))[0]!.customFields, { Secret: "the key" });

        await turn(
          [
            { name: "Mira", mood: "calm" },
            { name: "Old Tobin", mood: "grumpy" },
            { name: "Pell", mood: "curious", customFields: { goal: "Find the key" } },
          ],
          { defaultCustomFields: ["Relationship", "Goal", "Mood"] },
        );
        const [mira, tobin, pell] = await presentCharactersOf(tracker);
        assert.deepEqual(mira!.customFields, { Secret: "the key" }, "a character already tracked is unchanged");
        assert.equal(tobin!.customFields, undefined, "a character from the tracker history is not new");
        assert.deepEqual(pell!.customFields, { goal: "Find the key", Relationship: "" }, "the model's value stays");
      },
    },
    {
      name: "character tracker effect reads live global field settings when applying a reply, including custom agents and mid-run toggles (#10266)",
      run: async () => {
        const agentsStore = createAgentsStorage(db);
        const trackerAgent = await agentsStore.create({
          type: "character-tracker",
          name: "Character Tracker",
          phase: "post_processing",
          settings: { characterFieldsOff: [] },
        });
        assert(trackerAgent);
        try {
          const tracker = await trackerChat();
          await applyAgentResultEffect(
            result({
              ...characterResult,
              data: { presentCharacters: [{ name: "Mira", mood: "wary", thoughts: "Kept thought" }] },
            }),
            fakeDeps({ origin: "generate" }, { chatId: tracker.chatId, portraitSettings: { characterFieldsOff: [] } })
              .deps,
          );
          // Toggle Thoughts off in DB mid-run while the in-flight run still holds pre-run target.settings.
          await agentsStore.update(trackerAgent.id, { settings: { characterFieldsOff: ["thoughts"] } });
          await applyAgentResultEffect(
            result({
              ...characterResult,
              data: { presentCharacters: [{ name: "Mira", mood: "focused", thoughts: "Mid-run thought" }] },
            }),
            fakeDeps({ origin: "generate" }, { chatId: tracker.chatId, portraitSettings: { characterFieldsOff: [] } })
              .deps,
          );
          const [afterMidRun] = await presentCharactersOf(tracker);
          assert.equal(afterMidRun!.mood, "focused");
          assert.equal(afterMidRun!.thoughts, "Kept thought", "mid-run toggle blocks writing disabled field");

          await applyAgentResultEffect(
            result({
              agentId: "custom-tracker-1",
              agentType: "custom-tracker-1",
              type: "character_tracker_update",
              data: { presentCharacters: [{ name: "Mira", mood: "calm", thoughts: "Overwritten thought" }] },
            }),
            fakeDeps({ origin: "retry" }, { chatId: tracker.chatId, portraitSettings: null }).deps,
          );
          const [mira] = await presentCharactersOf(tracker);
          assert.equal(mira!.mood, "calm");
          assert.equal(mira!.thoughts, "Kept thought");

          // Re-enable Thoughts in DB mid-run while the in-flight run started with Thoughts off in its schema:
          // a full-array reply that omits `thoughts` must still preserve the stored thought.
          await agentsStore.update(trackerAgent.id, { settings: { characterFieldsOff: [] } });
          await applyAgentResultEffect(
            result({
              ...characterResult,
              data: { presentCharacters: [{ name: "Mira", mood: "relieved" }] },
            }),
            fakeDeps(
              { origin: "generate" },
              { chatId: tracker.chatId, portraitSettings: { characterFieldsOff: ["thoughts"] } },
            ).deps,
          );
          const [afterReenable] = await presentCharactersOf(tracker);
          assert.equal(afterReenable!.mood, "relieved");
          assert.equal(
            afterReenable!.thoughts,
            "Kept thought",
            "enabling a field mid-run must still preserve stored values when the reply omits it",
          );

          // Same mid-run re-enable on a custom-only run (`settings: null`, `fieldsOffAtStart: ["thoughts"]`).
          await applyAgentResultEffect(
            result({
              agentId: "custom-tracker-1",
              agentType: "custom-tracker-1",
              type: "character_tracker_update",
              data: { presentCharacters: [{ name: "Mira", mood: "steady" }] },
            }),
            fakeDeps(
              { origin: "retry" },
              { chatId: tracker.chatId, portraitSettings: null, fieldsOffAtStart: ["thoughts"] },
            ).deps,
          );
          const [afterCustomReenable] = await presentCharactersOf(tracker);
          assert.equal(afterCustomReenable!.mood, "steady");
          assert.equal(
            afterCustomReenable!.thoughts,
            "Kept thought",
            "custom-only run with fieldsOffAtStart preserves omitted values after mid-run re-enable",
          );
        } finally {
          await agentsStore.remove(trackerAgent.id);
        }
      },
    },
    {
      name: "disabled Look keeps stored appearance on the snapshot without triggering portraits or filling blank Game NPC metadata (#10266)",
      run: async () => {
        const tracker = await trackerChat();
        await chatsStore.patchMetadata(tracker.chatId, {
          gameNpcs: [
            { id: "npc-mira", name: "Mira", emoji: "👤", description: "", location: "", reputation: 0, notes: [] },
          ],
        });
        const first = fakeDeps(
          { origin: "generate" },
          {
            chatId: tracker.chatId,
            portraitSettings: {
              characterFieldsOff: ["appearance"],
              autoGenerateAvatars: true,
              imageConnectionId: "img-1",
            },
            history: [{ characterId: "npc-mira", name: "Mira", mood: "calm", appearance: "Tall silver-haired scout" }],
          },
        );
        await applyAgentResultEffect(
          result({
            ...characterResult,
            data: { presentCharacters: [{ name: "Mira", mood: "alert" }] },
          }),
          first.deps,
        );
        const [mira] = await presentCharactersOf(tracker);
        assert.equal(mira!.appearance, "Tall silver-haired scout", "stored appearance stays on snapshot");
        assert.deepEqual(first.portraitCalls, [], "disabled Look must not trigger automatic NPC portrait generation");
        const chatAfterOff = await chatsStore.getById(tracker.chatId);
        const metaAfterOff =
          typeof chatAfterOff?.metadata === "string"
            ? JSON.parse(chatAfterOff.metadata)
            : (chatAfterOff?.metadata ?? {});
        assert.equal(
          (metaAfterOff.gameNpcs as Array<{ description: string }>)[0]!.description,
          "",
          "disabled Look must not be copied into blank gameNpcs.description",
        );

        // When Look is enabled again, blank Game NPC metadata fills normally.
        const second = fakeDeps(
          { origin: "generate" },
          {
            chatId: tracker.chatId,
            portraitSettings: { characterFieldsOff: [] },
          },
        );
        await applyAgentResultEffect(
          result({
            ...characterResult,
            data: { presentCharacters: [{ name: "Mira", mood: "alert", appearance: "Tall silver-haired scout" }] },
          }),
          second.deps,
        );
        const chatAfterOn = await chatsStore.getById(tracker.chatId);
        const metaAfterOn =
          typeof chatAfterOn?.metadata === "string" ? JSON.parse(chatAfterOn.metadata) : (chatAfterOn?.metadata ?? {});
        assert.equal(
          (metaAfterOn.gameNpcs as Array<{ description: string }>)[0]!.description,
          "Tall silver-haired scout",
        );
      },
    },
    {
      name: "World State from generate: every field, missing ones from the previous row, saved and sent to the HUD",
      run: async () => {
        const tracker = await worldChat({ location: "Harbor", weather: "rain", time: "dawn" });
        const saved: Array<{ fields: Record<string, unknown>; recentEvents: unknown }> = [];
        const run = fakeDeps(
          {},
          {
            chatId: tracker.chatId,
            world: {
              patchScope: "full",
              save: async (fields, context) => {
                saved.push({ fields, recentEvents: context.recentEvents });
              },
            },
          },
        );
        await applyAgentResultEffect(
          worldResult({ date: "Day 2", location: "Market", recentEvents: ["Bought bread"] }),
          run.deps,
        );
        const expected = {
          date: "Day 2",
          time: "dawn",
          location: "Market",
          weather: "rain",
          temperature: null,
          worldCustomFields: [],
        };
        assert.deepEqual(saved, [{ fields: expected, recentEvents: ["Bought bread"] }]);
        const { worldCustomFields: _notSent, ...hud } = expected;
        assert.deepEqual(run.patches, [hud]);
        assert.deepEqual(await tracker.locationEntries(), ["Discovered: Market"]);
      },
    },
    {
      name: "World State from retry: only the agent's fields are patched and sent; an empty value clears nothing",
      run: async () => {
        const tracker = await worldChat({ location: "Harbor", weather: "rain", time: "dawn" });
        const run = fakeDeps({ origin: "retry" }, { chatId: tracker.chatId });
        await applyAgentResultEffect(worldResult({ time: "noon", weather: "", date: 3 }), run.deps);
        const row = await tracker.row();
        assert.deepEqual([row.time, row.weather, row.date, row.location], ["noon", "rain", "3", "Harbor"]);
        assert.deepEqual(run.patches, [{ time: "noon", date: "3" }]);
        assert.deepEqual(await tracker.locationEntries(), []);
      },
    },
    {
      name: "World State keeps a locked field, and a retry journals a new location once, never the same one",
      run: async () => {
        const tracker = await worldChat({ location: "Harbor", weather: "rain" }, { "world.weather": true });
        const run = fakeDeps({ origin: "retry" }, { chatId: tracker.chatId });
        await applyAgentResultEffect(worldResult({ weather: "sun", location: "Harbor" }), run.deps);
        assert.equal((await tracker.row()).weather, "rain");
        assert.deepEqual(await tracker.locationEntries(), []);
        await applyAgentResultEffect(worldResult({ location: "Market" }), run.deps);
        await applyAgentResultEffect(worldResult({ location: "Market" }), run.deps);
        assert.deepEqual(await tracker.locationEntries(), ["Discovered: Market"]);
        // No game map in this chat, so the party-marker sync never touches the chat's metadata.
        assert.equal(run.metadataWrites.count, 0);
      },
    },
    {
      name: "the spatial map's place wins over the agent's location, and its party marker is left alone",
      run: async () => {
        const tracker = await worldChat({ location: "Keep > Hall" });
        const chatMeta = { gameMap: nodeMap("harbor") };
        const run = fakeDeps(
          { origin: "retry" },
          {
            chatId: tracker.chatId,
            world: {
              resolveAuthoritativeLocation: async () => "Keep > Hall",
              chatMeta,
              mapOwnedBySpatial: true,
            },
          },
        );
        await applyAgentResultEffect(worldResult({ location: "Market" }), run.deps);
        assert.equal((await tracker.row()).location, "Keep > Hall");
        assert.deepEqual(run.patches, [{ location: "Keep > Hall" }]);
        assert.deepEqual([run.mapUpdates, chatMeta.gameMap.partyPosition], [[], "harbor"]);
      },
    },
    {
      name: "moving the party marker re-reads the chat's metadata, so it keeps a change made meanwhile",
      run: async () => {
        const tracker = await worldChat({ location: "Harbor" });
        // The route's copy is stale: since it was read, the game was started and the Tower was discovered.
        const chatMeta: Record<string, unknown> = { gameMap: nodeMap("harbor") };
        await chatsStore.updateMetadata(tracker.chatId, {
          gameMap: nodeMap("harbor", ["harbor", "tower"]),
          gameSessionStatus: "active",
        });
        const run = fakeDeps({ origin: "retry" }, { chatId: tracker.chatId, world: { chatMeta } });
        await applyAgentResultEffect(worldResult({ location: "Market" }), run.deps);
        const stored = await tracker.metadata();
        assert.equal(stored.gameSessionStatus, "active");
        const storedMap = stored.gameMap as {
          partyPosition: string;
          nodes: Array<{ id: string; discovered: boolean }>;
        };
        assert.equal(storedMap.partyPosition, "market");
        assert.deepEqual(
          storedMap.nodes.filter((node) => node.discovered).map((node) => node.id),
          ["harbor", "market", "tower"],
        );
        assert.equal((chatMeta.gameMap as { partyPosition: string }).partyPosition, "market");
        assert.equal(run.mapUpdates.length, 1);
        assert.equal(run.metadataWrites.count, 1);
        // Back at the Market again: the marker is already there, so nothing is written.
        await applyAgentResultEffect(worldResult({ location: "Market" }), run.deps);
        assert.deepEqual([run.metadataWrites.count, run.mapUpdates.length], [1, 1]);
        assert.deepEqual(await tracker.locationEntries(), ["Discovered: Market"]);
      },
    },
    {
      name: "World State skips combat results, and a cancelled retry stops before saving",
      run: async () => {
        const tracker = await worldChat({ location: "Harbor" });
        const run = fakeDeps({ origin: "retry" }, { chatId: tracker.chatId });
        await applyAgentResultEffect({ ...worldResult({ location: "Arena" }), agentType: "combat" }, run.deps);
        assert.deepEqual([(await tracker.row()).location, run.patches], ["Harbor", []]);

        const controller = new AbortController();
        const cancelled = fakeDeps(
          { origin: "retry", signal: controller.signal },
          {
            chatId: tracker.chatId,
            world: {
              resolveAuthoritativeLocation: async () => {
                controller.abort();
                return null;
              },
            },
          },
        );
        await assert.rejects(applyAgentResultEffect(worldResult({ location: "Market" }), cancelled.deps), {
          name: "AbortError",
        });
        assert.deepEqual([(await tracker.row()).location, cancelled.patches], ["Harbor", []]);
      },
    },
    {
      name: "card scenePortraitPath survives tracker runs, ignores model guesses, never resurrects from history, skips auto-draw, and stays out of agent context",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const tracker = await trackerChat();
          const scenePortrait = `/api/avatars/npc/${tracker.chatId}/scene-alice-12345678.png`;
          const olderScenePortrait = `/api/avatars/npc/${tracker.chatId}/scene-alice-old00001.png`;
          const history = [
            {
              characterId: "card-alice",
              name: "Alice",
              mood: "calm",
              scenePortraitPath: olderScenePortrait,
              portraitFocusX: 12,
              portraitFocusY: 34,
              portraitZoom: 1.8,
            },
          ];
          const turn = (
            presentCharacters: unknown,
            extraOptions: { portraitSettings?: Record<string, unknown> } = {},
          ) =>
            applyAgentResultEffect(
              result({ ...characterResult, data: { presentCharacters } }),
              fakeDeps({ origin }, { chatId: tracker.chatId, history, ...extraOptions }).deps,
            );

          await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
            presentCharacters: [
              {
                characterId: "card-alice",
                name: "Alice",
                mood: "calm",
                avatarPath: "/api/avatars/alice.png",
                scenePortraitPath: scenePortrait,
              },
            ],
          } as never);

          // Omitted and model-guessed scenePortraitPath both keep the stored scene portrait while card avatarPath stays current.
          await turn([{ characterId: "card-alice", name: "Alice", mood: "happy", scenePortraitPath: "/evil.png" }]);
          let rows = await presentCharactersOf(tracker);
          assert.equal(rows[0]!.avatarPath, "/api/avatars/alice.png", origin);
          assert.equal(rows[0]!.scenePortraitPath, scenePortrait, origin);

          await turn({
            updates: [{ characterId: "card-alice", name: "Alice", mood: "alert", scenePortraitPath: "/evil-inc.png" }],
          });
          rows = await presentCharactersOf(tracker);
          assert.equal(rows[0]!.scenePortraitPath, scenePortrait, origin);

          // Reverting clears scenePortraitPath to null; the next turn must not resurrect older history's portrait or framing.
          await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
            presentCharacters: [
              {
                characterId: "card-alice",
                name: "Alice",
                mood: "alert",
                avatarPath: "/api/avatars/alice.png",
                scenePortraitPath: null,
              },
            ],
          } as never);
          await turn([{ characterId: "card-alice", name: "Alice", mood: "relieved" }]);
          rows = await presentCharactersOf(tracker);
          assert.equal(rows[0]!.scenePortraitPath, undefined, `${origin}: reverted scene portrait stays cleared`);
          assert.equal(rows[0]!.portraitZoom, undefined, `${origin}: reset framing stays cleared`);
          assert.equal(rows[0]!.portraitFocusX, undefined, `${origin}: reset focusX stays cleared`);

          // Auto-draw skips an avatar-less card row once it already has a scenePortraitPath.
          const noAvatarTracker = await trackerChat();
          await gameStates.updateByMessage("msg-1", 0, noAvatarTracker.chatId, {
            presentCharacters: [
              {
                characterId: "card-no-avatar",
                name: "Alice",
                appearance: "silver hair",
                mood: "calm",
                scenePortraitPath: scenePortrait,
              },
            ],
          } as never);
          const autoRun = fakeDeps(
            { origin },
            {
              chatId: noAvatarTracker.chatId,
              cards: [{ id: "card-no-avatar", name: "Alice", avatarPath: null }],
              portraitSettings: portraitsOn,
            },
          );
          await applyAgentResultEffect(
            result({
              ...characterResult,
              data: {
                presentCharacters: [
                  { characterId: "card-no-avatar", name: "Alice", appearance: "silver hair", mood: "calm" },
                ],
              },
            }),
            autoRun.deps,
          );
          assert.deepEqual(autoRun.portraitCalls, [], `${origin}: scenePortraitPath suppresses auto-draw`);

          // A tracker picture changed between the two baseline reads survives target.save().
          const concurrentChat = await trackerChat();
          const npc = { characterId: "npc-porter", name: "Porter", mood: "calm" };
          const picked = `/api/avatars/npc/${concurrentChat.chatId}/scene-porter-12345678.png`;
          await gameStates.updateByMessage("msg-1", 0, concurrentChat.chatId, {
            presentCharacters: [
              {
                characterId: "card-alice",
                name: "Alice",
                mood: "calm",
                avatarPath: "/api/avatars/alice.png",
              },
              { ...npc, avatarPath: `/api/avatars/npc/${concurrentChat.chatId}/porter.png` },
            ],
          } as never);
          const concurrentUpload = fakeDeps({ origin }, { chatId: concurrentChat.chatId });
          let baselineReads = 0;
          const origLoadBaseline = concurrentUpload.deps.trackers.characters.loadBaseline;
          concurrentUpload.deps.trackers.characters.loadBaseline = async () => {
            baselineReads += 1;
            if (baselineReads === 2) {
              await gameStates.updateByMessage("msg-1", 0, concurrentChat.chatId, {
                presentCharacters: [
                  {
                    characterId: "card-alice",
                    name: "Alice",
                    mood: "calm",
                    avatarPath: "/api/avatars/alice.png",
                    scenePortraitPath: scenePortrait,
                    portraitFocusX: 40,
                  },
                  { ...npc, avatarPath: picked },
                ],
              } as never);
            }
            return origLoadBaseline();
          };
          await applyAgentResultEffect(
            result({
              ...characterResult,
              data: { presentCharacters: [{ characterId: "card-alice", name: "Alice", mood: "happy" }, npc] },
            }),
            concurrentUpload.deps,
          );
          rows = await presentCharactersOf(concurrentChat);
          assert.equal(
            rows[0]!.scenePortraitPath,
            scenePortrait,
            `${origin}: concurrent upload during fillAvatars survives save`,
          );
          assert.equal(rows[0]!.portraitFocusX, 40, `${origin}: concurrent framing during fillAvatars survives save`);
          assert.equal(rows[1]!.avatarPath, picked, `${origin}: keep the NPC picture picked during a tracker run`);

          // Picked on this row and then again on another message. A new reply takes the latest, also when it is the
          // picture from before the run or has the same time as it. A retry's reply already has a row, whose own picture stays.
          const [drawn, rowPick, otherPick] = ["porter.png", "scene-porter-12345678.png", "scene-porter-87654321.png"];
          for (const [latest, pickedAt] of [
            [otherPick, 3],
            [otherPick, 1],
            [drawn, 3],
          ] as const) {
            const { chatId: pickChatId } = await trackerChat();
            const folder = join(directory, "avatars", "npc", pickChatId);
            mkdirSync(folder, { recursive: true });
            for (const file of [drawn, rowPick, otherPick]) writeFileSync(join(folder, file), "png");
            const url = (file: string) => `/api/avatars/npc/${pickChatId}/${file}`;
            const showRow = (file: string) =>
              gameStates.updateByMessage("msg-1", 0, pickChatId, {
                presentCharacters: [{ ...npc, avatarPath: url(file) }],
              } as never);
            await showRow(drawn);
            await chatsStore.patchMetadata(pickChatId, {
              trackerNpcPortraits: { porter: { file: latest, pickedAt } },
            });
            const twoPicks = fakeDeps({ origin }, { chatId: pickChatId });
            if (origin === "generate") {
              twoPicks.deps.trackers.characters.npcPortraitsAtStart = { porter: { file: drawn, pickedAt: 1 } };
            }
            let reads = 0;
            const loadBaseline = twoPicks.deps.trackers.characters.loadBaseline;
            twoPicks.deps.trackers.characters.loadBaseline = async () => {
              reads += 1;
              if (reads === 2) await showRow(rowPick);
              return loadBaseline();
            };
            await applyAgentResultEffect(
              result({ ...characterResult, data: { presentCharacters: [npc] } }),
              twoPicks.deps,
            );
            const row = (await gameStates.getByChatAndMessage(pickChatId, "msg-1", 0))!;
            assert.equal(
              JSON.parse(row.presentCharacters as string)[0].avatarPath,
              url(origin === "generate" ? latest : rowPick),
              `${origin}: two picks during a run, the latest being ${latest}`,
            );
          }

          let revertReads = 0;
          const concurrentRevert = fakeDeps({ origin }, { chatId: concurrentChat.chatId });
          const origRevertBaseline = concurrentRevert.deps.trackers.characters.loadBaseline;
          concurrentRevert.deps.trackers.characters.loadBaseline = async () => {
            revertReads += 1;
            if (revertReads === 2) {
              await gameStates.updateByMessage("msg-1", 0, concurrentChat.chatId, {
                presentCharacters: [
                  {
                    characterId: "card-alice",
                    name: "Alice",
                    mood: "happy",
                    avatarPath: "/api/avatars/alice.png",
                    scenePortraitPath: null,
                  },
                ],
              } as never);
            }
            return origRevertBaseline();
          };
          await applyAgentResultEffect(
            result({
              ...characterResult,
              data: { presentCharacters: [{ characterId: "card-alice", name: "Alice", mood: "relieved" }] },
            }),
            concurrentRevert.deps,
          );
          rows = await presentCharactersOf(concurrentChat);
          assert.equal(
            rows[0]!.scenePortraitPath,
            undefined,
            `${origin}: concurrent revert during fillAvatars stays cleared`,
          );
        }

        const compacted = compactGameStateForAgentContext(
          {
            presentCharacters: [
              {
                characterId: "card-alice",
                name: "Alice",
                mood: "calm",
                avatarPath: "/api/avatars/alice.png",
                scenePortraitPath: "/api/avatars/npc/chat-1/scene-alice-12345678.png",
              },
            ],
          },
          ["character-tracker"],
        ) as { presentCharacters: Array<Record<string, unknown>> };
        assert.equal("scenePortraitPath" in compacted.presentCharacters[0]!, false);
        assert.equal("avatarPath" in compacted.presentCharacters[0]!, false);
      },
    },
    {
      name: "sprite expressions land on the reply's swipe and the persona's on the user message, from both routes",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const { deps, writes, extraWrites } = fakeDeps({ origin, signal: new AbortController().signal });
          const sprite = spriteResult([
            { characterId: "char-a", expression: "happy" },
            { characterId: "persona-1", expression: "smug" },
          ]);
          assert.equal(await applyAgentResultEffect(sprite, deps), true);
          assert.deepEqual(writes, [
            {
              id: "msg-1",
              swipeIndex: 2,
              partial: { spriteExpressions: { "char-a": "happy" }, expressionSpriteIds: ["char-a", "persona-1"] },
            },
          ]);
          assert.deepEqual(extraWrites, [{ id: "user-1", partial: { spriteExpressions: { "persona-1": "smug" } } }]);
        }
      },
    },
    {
      name: "a persona that is also a chat character keeps its expression on the reply",
      run: async () => {
        const { deps, writes, extraWrites } = fakeDeps({}, { sprites: { userIdentityId: "char-a" } });
        await applyAgentResultEffect(spriteResult([{ characterId: "char-a", expression: "sad" }]), deps);
        assert.deepEqual(writes[0]!.partial, {
          spriteExpressions: { "char-a": "sad" },
          expressionSpriteIds: ["char-a"],
        });
        assert.deepEqual(extraWrites, []);
      },
    },
    {
      name: "an empty sprite result writes only the owner list, and malformed entries are dropped",
      run: async () => {
        const { deps, writes, extraWrites } = fakeDeps();
        await applyAgentResultEffect(spriteResult([]), deps);
        // No spriteExpressions key, so the stored appearances stay; the empty owner list hides the sprites.
        assert.deepEqual(writes, [{ id: "msg-1", swipeIndex: 2, partial: { expressionSpriteIds: [] } }]);

        const malformed = fakeDeps();
        await applyAgentResultEffect(
          spriteResult([
            { characterId: "char-a" },
            { expression: "happy" },
            null,
            { characterId: "char-b", expression: "calm" },
          ]),
          malformed.deps,
        );
        assert.deepEqual(malformed.writes[0]!.partial, {
          spriteExpressions: { "char-b": "calm" },
          expressionSpriteIds: ["char-b"],
        });
        assert.deepEqual([extraWrites, malformed.extraWrites], [[], []]);

        const noList = fakeDeps();
        await applyAgentResultEffect(result({ type: "sprite_change", data: { reasoning: "none" } }), noList.deps);
        assert.deepEqual(noList.writes, []);
      },
    },
    {
      name: "earlier Individual replies get their own character's expression, marked as part of the turn",
      run: async () => {
        const { deps, writes } = fakeDeps(
          {},
          {
            sprites: {
              individualReplyTargets: new Map([
                ["char-a", { messageId: "reply-a", swipeIndex: 0 }],
                ["char-b", { messageId: "msg-1", swipeIndex: 2 }],
              ]),
            },
          },
        );
        await applyAgentResultEffect(
          spriteResult([
            { characterId: "char-a", expression: "happy" },
            { characterId: "char-b", expression: "calm" },
          ]),
          deps,
        );
        assert.deepEqual(writes, [
          {
            id: "msg-1",
            swipeIndex: 2,
            partial: {
              spriteExpressions: { "char-a": "happy", "char-b": "calm" },
              expressionSpriteIds: ["char-a", "char-b"],
            },
          },
          // The last reply (msg-1) is not written twice.
          {
            id: "reply-a",
            swipeIndex: 0,
            partial: { spriteExpressions: { "char-a": "happy" }, expressionTurnPart: true },
          },
        ]);
      },
    },
    {
      name: "a cancelled retry saves no sprite expressions and passes the abort on; a storage failure only warns",
      run: async () => {
        const controller = new AbortController();
        controller.abort();
        const cancelled = fakeDeps({ origin: "retry", signal: controller.signal });
        const sprite = spriteResult([
          { characterId: "char-a", expression: "happy" },
          { characterId: "persona-1", expression: "smug" },
        ]);
        await assert.rejects(applyAgentResultEffect(sprite, cancelled.deps), { name: "AbortError" });
        assert.deepEqual([cancelled.writes, cancelled.extraWrites], [[], []]);

        const failing = fakeDeps({}, { fail: true });
        assert.equal(await applyAgentResultEffect(sprite, failing.deps), true);
      },
    },
    {
      name: "Persona Stats changes the persona's outfit and Form, only with the setting on (#10465)",
      run: async () => {
        const tracker = await trackerChat();
        const persona = { id: raven.id, name: "Raven", nameAliases: ["Rae"], kind: "persona" as const };
        const personaResult = (wardrobe: unknown) =>
          result({
            agentId: "agent-persona",
            agentType: "persona-stats",
            type: "persona_stats_update",
            data: { wardrobe },
          });
        const storedPicks = async () => {
          const metadata = await picksOf(tracker.chatId);
          return (typeof metadata === "string" ? JSON.parse(metadata) : metadata)?.wardrobe ?? {};
        };

        const off = fakeDeps({}, { chatId: tracker.chatId, personaWardrobe: persona });
        await applyAgentResultEffect(personaResult([{ character: "Raven", outfit: "Swimsuit" }]), off.deps);
        assert.deepEqual(await storedPicks(), {}, "the setting off changes nothing");

        const on = fakeDeps({}, { chatId: tracker.chatId, personaWardrobe: persona, agentSettings: outfitsOn });
        await applyAgentResultEffect(
          personaResult([
            { character: "Alice", outfit: "Swimsuit" },
            { character: "Rae", outfit: "swimsuit", form: "Wolf" },
          ]),
          on.deps,
        );
        assert.deepEqual(
          Object.keys(await storedPicks()),
          [wardrobePickKey("persona", raven.id)],
          "the pick is stored under the persona, and another card's name changes nothing",
        );
        assert.deepEqual(readChatWardrobePick(await picksOf(tracker.chatId), "persona", raven.id), {
          formId: "wolf",
          outfitId: "swim",
        });
        assert.deepEqual(
          on.wardrobeEvents.at(-1)?.map((event) => [event.characterName, event.slot, event.itemName]),
          [
            ["Raven", "outfit", "Swimsuit"],
            ["Raven", "form", "Wolf"],
          ],
        );

        const asCharacter = fakeDeps(
          {},
          { chatId: tracker.chatId, personaWardrobe: persona, agentSettings: outfitsOn, cards: ravenCards },
        );
        await applyAgentResultEffect(personaResult([{ character: "Raven", outfit: "Casual" }]), asCharacter.deps);
        assert.equal(
          readChatWardrobePick(await picksOf(tracker.chatId), "persona", raven.id)?.outfitId,
          "swim",
          "a persona that is also a chat character is left to the Character Tracker",
        );

        const noWardrobe = fakeDeps({}, { chatId: tracker.chatId, agentSettings: outfitsOn });
        await applyAgentResultEffect(personaResult([{ character: "Raven", form: null }]), noWardrobe.deps);
        assert.equal(readChatWardrobePick(await picksOf(tracker.chatId), "persona", raven.id)?.formId, "wolf");
      },
    },
    {
      name: "the tracker sets a named outfit; Forms, NPCs, unknown and shared names change nothing (#10134)",
      run: async () => {
        const tracker = await trackerChat();
        const { deps, wardrobeEvents } = fakeDeps(
          {},
          { chatId: tracker.chatId, cards: ravenCards, agentSettings: outfitsOn },
        );
        const rows = [{ characterId: raven.id, name: "Raven", outfit: "black swimsuit" }];
        await applyAgentResultEffect(
          wardrobeResult(
            [
              { character: "Raven", outfit: "wolf" },
              { character: "Ghost", outfit: "Swimsuit" },
              { character: "Raven", outfit: "Ballgown" },
              { character: "Raven", outfit: "COAT" },
            ],
            rows,
          ),
          deps,
        );
        assert.equal(await ravenPick(tracker.chatId), null, "a Form, an NPC, no match and two matches set nothing");
        assert.deepEqual(wardrobeEvents, []);

        await applyAgentResultEffect(wardrobeResult([{ character: "rae", outfit: " swimsuit " }], rows), deps);
        assert.deepEqual(await ravenPick(tracker.chatId), { outfitId: "swim" }, "an Other name and loose case match");
        assert.deepEqual(wardrobeEvents, [
          [{ characterId: raven.id, characterName: "Raven", slot: "outfit", itemName: "Swimsuit", previousName: null }],
        ]);

        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: "Swimsuit" }], rows), deps);
        assert.equal(wardrobeEvents.length, 1, "the outfit already worn sends no second toast");

        // A reply that only changes clothes may come without character rows.
        await applyAgentResultEffect(wardrobeResult([{ character: raven.id, outfit: "Casual" }]), deps);
        assert.deepEqual(await ravenPick(tracker.chatId), { outfitId: "casual" }, "a wardrobe-only result, by card id");
      },
    },
    {
      name: "the tracker sets and ends a Form, and takes an outfit off with null or none (#10153)",
      run: async () => {
        const tracker = await trackerChat();
        const { deps, wardrobeEvents } = fakeDeps(
          {},
          { chatId: tracker.chatId, cards: wardrobeCards, agentSettings: outfitsOn },
        );
        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: "Swimsuit", form: "WOLF" }]), deps);
        assert.deepEqual(
          await ravenPick(tracker.chatId),
          { outfitId: "swim", formId: "wolf" },
          "both slots in one entry",
        );
        assert.deepEqual(
          wardrobeEvents.at(-1)?.map((event) => [event.slot, event.itemName]),
          [
            ["outfit", "Swimsuit"],
            ["form", "Wolf"],
          ],
        );

        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", form: "Swimsuit" }]), deps);
        assert.equal((await ravenPick(tracker.chatId))?.formId, "wolf", "an outfit name is no Form");

        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: null }]), deps);
        assert.deepEqual(
          await ravenPick(tracker.chatId),
          { formId: "wolf" },
          "null takes the outfit off, the Form stays",
        );
        assert.deepEqual(wardrobeEvents.at(-1), [
          { characterId: raven.id, characterName: "Raven", slot: "outfit", itemName: null, previousName: "Swimsuit" },
        ]);

        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: "None" }]), deps);
        assert.equal(wardrobeEvents.length, 2, "taking off what isn't worn sends no toast");

        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", form: "none" }]), deps);
        assert.equal(await ravenPick(tracker.chatId), null, '"none" ends the Form');
        const metadata = await picksOf(tracker.chatId);
        assert.deepEqual(
          (typeof metadata === "string" ? JSON.parse(metadata) : metadata)?.wardrobe,
          {},
          "the last pick taken off leaves an empty map",
        );

        await applyAgentResultEffect(wardrobeResult([{ character: "Crow", outfit: "none" }]), deps);
        assert.deepEqual(
          readChatWardrobePick(await picksOf(tracker.chatId), "character", crow.id),
          { outfitId: "crow-none" },
          'an outfit named "None" wins over the keyword',
        );
        await applyAgentResultEffect(wardrobeResult([{ character: "Crow", outfit: null }]), deps);
        assert.equal(
          readChatWardrobePick(await picksOf(tracker.chatId), "character", crow.id),
          null,
          "null always clears",
        );

        // #10170: the soft default is what no pick wears, so it is never saved as a pick; "off" is explicit.
        const wrenPick = async () => readChatWardrobePick(await picksOf(tracker.chatId), "character", wren.id);
        const before = wardrobeEvents.length;
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: "Casual" }]), deps);
        assert.equal(await wrenPick(), null, "naming the default while nothing is picked changes nothing");
        assert.equal(wardrobeEvents.length, before, "and sends no toast");
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: "Gala" }]), deps);
        assert.deepEqual(await wrenPick(), { outfitId: "wren-gala" });
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: "Casual" }]), deps);
        assert.equal(await wrenPick(), null, "back into the default clears the pick instead of saving it");
        assert.deepEqual(
          wardrobeEvents.at(-1)?.map((event) => [event.slot, event.itemName, event.previousName]),
          [["outfit", "Casual", "Gala"]],
          "the toast names the default the character is back in",
        );
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: null }]), deps);
        assert.deepEqual(await wrenPick(), { outfitOff: true }, "taking off the default takes it off for real");
        assert.deepEqual(
          wardrobeEvents.at(-1)?.map((event) => [event.itemName, event.previousName]),
          [[null, "Casual"]],
        );
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: "none" }]), deps);
        assert.deepEqual(await wrenPick(), { outfitOff: true });
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: "Casual" }]), deps);
        assert.equal(await wrenPick(), null, "naming the default ends off");
        // An item whose id is "off" is an outfit like any other, not the off state.
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: "Robe" }]), deps);
        assert.deepEqual(await wrenPick(), { outfitId: "off" });
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: null }]), deps);
        assert.deepEqual(await wrenPick(), { outfitOff: true }, "taking the Robe off is not a no-op");
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: "Robe" }]), deps);
        assert.deepEqual(await wrenPick(), { outfitId: "off" }, "putting the Robe on from off is not a no-op");
        assert.deepEqual(
          wardrobeEvents.at(-1)?.map((event) => [event.itemName, event.previousName]),
          [["Robe", null]],
        );
        // A pick of a deleted outfit wears the default, so taking it off reports the default as the previous one.
        await chatsStore.patchMetadata(
          tracker.chatId,
          setChatWardrobePick({}, "character", wren.id, "outfit", "wren-deleted") as Record<string, unknown>,
        );
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: null }]), deps);
        assert.deepEqual(
          wardrobeEvents.at(-1)?.map((event) => [event.itemName, event.previousName]),
          [[null, "Casual"]],
        );

        // #10255: a Form with prose takes the default off, so under it naming the default puts it on as a pick,
        // even when the same result puts the Form on.
        await chatsStore.patchMetadata(tracker.chatId, { wardrobe: {} });
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", form: "Bird", outfit: "Casual" }]), deps);
        assert.deepEqual(await wrenPick(), { formId: "wren-bird", outfitId: "wren-casual" });
        assert.deepEqual(
          wardrobeEvents.at(-1)?.map((event) => [event.slot, event.itemName, event.previousName]),
          [
            ["outfit", "Casual", null],
            ["form", "Bird", null],
          ],
          "in the result's order; the outfit was off under the Form",
        );
        // With the Form ended, the pick of the default wears the default: naming it again changes nothing.
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", form: null }]), deps);
        const quiet = wardrobeEvents.length;
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: "Casual" }]), deps);
        assert.equal(wardrobeEvents.length, quiet, "naming what is worn sends no toast");
        // An explicit pick of the default is kept, reminder and all, not turned back into the quiet default (#10286).
        assert.deepEqual(await wrenPick(), { outfitId: "wren-casual" }, "the pick by name stays a pick");

        // Taking the outfit off under a Form with prose wears the same (nothing) but is stored (CodeRabbit on #10256):
        // when the Form ends, the default stays off.
        await chatsStore.patchMetadata(tracker.chatId, { wardrobe: {} });
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", form: "Bird" }]), deps);
        const underForm = wardrobeEvents.length;
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", outfit: null }]), deps);
        assert.deepEqual(await wrenPick(), { formId: "wren-bird", outfitOff: true });
        assert.equal(wardrobeEvents.length, underForm, "no toast: nothing worn changed");
        await applyAgentResultEffect(wardrobeResult([{ character: "Wren", form: null }]), deps);
        assert.deepEqual(await wrenPick(), { outfitOff: true }, "the default stays off after the Form");
      },
    },
    {
      name: "a locked Appearance field keeps the Form, a locked Outfit field only the outfit (#10153)",
      run: async () => {
        const tracker = await trackerChat();
        const row = { characterId: raven.id, name: "Raven" };
        await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
          presentCharacters: [row],
          fieldLocks: { [characterTrackerLockKey(row, 0, "appearance")]: true },
        } as never);
        const { deps } = fakeDeps({}, { chatId: tracker.chatId, cards: ravenCards, agentSettings: outfitsOn });
        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: "Casual", form: "Wolf" }]), deps);
        assert.deepEqual(
          await ravenPick(tracker.chatId),
          { outfitId: "casual" },
          "the Form is locked, the outfit isn't",
        );
      },
    },
    {
      name: "the setting off, or a locked Outfit field, keeps the chat's outfit (#10134)",
      run: async () => {
        const tracker = await trackerChat();
        const off = fakeDeps({}, { chatId: tracker.chatId, cards: ravenCards, agentSettings: null });
        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: "Swimsuit" }]), off.deps);
        assert.equal(await ravenPick(tracker.chatId), null, "off by default");

        const row = { characterId: raven.id, name: "Raven" };
        await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
          presentCharacters: [row],
          fieldLocks: { [characterTrackerLockKey(row, 0, "outfit")]: true },
        } as never);
        const on = fakeDeps({}, { chatId: tracker.chatId, cards: ravenCards, agentSettings: outfitsOn });
        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: "Swimsuit" }]), on.deps);
        assert.equal(await ravenPick(tracker.chatId), null, "a locked Outfit field blocks the change");
        assert.deepEqual(on.wardrobeEvents, []);

        // A locked NPC row the card took over keeps its lock for a wardrobe-only result too (#9556 handover).
        const npc = { characterId: "npc-raven", name: "Raven" };
        await gameStates.updateByMessage("msg-1", 0, tracker.chatId, {
          presentCharacters: [npc],
          fieldLocks: { [characterTrackerLockKey(npc, 0, "outfit")]: true },
        } as never);
        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: "Swimsuit" }]), on.deps);
        assert.equal(await ravenPick(tracker.chatId), null, "the NPC row's Outfit lock moves to the card");
      },
    },
    {
      name: "an escaped outfit name sets the outfit, unless the name as written is another outfit (#10134)",
      run: async () => {
        const tracker = await trackerChat();
        const { deps } = fakeDeps({}, { chatId: tracker.chatId, cards: ravenCards, agentSettings: outfitsOn });
        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: "Tie &amp; Tails" }]), deps);
        assert.equal(await ravenPick(tracker.chatId), null, "raw and unescaped names find different outfits");
        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: "Hat &amp; Gloves" }]), deps);
        assert.equal(
          await ravenPick(tracker.chatId),
          null,
          "an ambiguous unescaped name does not fall back to the raw one",
        );
        await applyAgentResultEffect(wardrobeResult([{ character: "Raven", outfit: "Rae&apos;s Cape" }]), deps);
        assert.deepEqual(await ravenPick(tracker.chatId), { outfitId: "cape" }, "an echoed entity still matches");
      },
    },
    {
      name: "the Background agent's pick is kept with a choice note, the same way from generate and from retry",
      run: async () => {
        for (const origin of ["generate", "retry"] as const) {
          const run = fakeDeps({ origin, signal: new AbortController().signal });
          const picked = backgroundResult("forest.png", "  they went\n into the woods ");
          assert.equal(await applyAgentResultEffect(picked, run.deps), true);
          assert.equal(run.backgroundWrites.length, 1, origin);
          const write = run.backgroundWrites[0]!;
          assert.equal(write.background, "forest.png", origin);
          assert.deepEqual(
            { ...(write[BACKGROUND_CHOICE_NOTE_KEY] as Record<string, unknown>), at: "" },
            { background: "forest.png", by: "background-agent", reason: "they went into the woods", at: "" },
            origin,
          );
          assert.deepEqual([run.shownBackgrounds, run.finalPicks], [["forest.png"], []], origin);
        }
      },
    },
    {
      name: "the pick shows in the story's weather when that version exists, and the client is told",
      run: async () => {
        // The library has the forest picture and its rain version; versions are only shown, never made here.
        const backgrounds = join(directory, "backgrounds");
        mkdirSync(backgrounds, { recursive: true });
        const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]);
        writeFileSync(join(backgrounds, "forest.png"), png);
        writeFileSync(join(backgrounds, "forest--wx-rain.png"), png);

        const run = fakeDeps({}, { background: { versionState: async () => ({ weather: "rain", time: "" }) } });
        const picked = backgroundResult("forest.png");
        await applyAgentResultEffect(picked, run.deps);
        assert.equal(run.backgroundWrites[0]!.background, "forest--wx-rain.png");
        assert.deepEqual(run.finalPicks, ["forest--wx-rain.png"]);
        assert.equal((picked.data as { chosen: string }).chosen, "forest--wx-rain.png");

        // Versions off (or no weather): the plain picture, and no second event.
        const plain = fakeDeps();
        await applyAgentResultEffect(backgroundResult("forest.png"), plain.deps);
        assert.equal(plain.backgroundWrites[0]!.background, "forest.png");
        assert.deepEqual(plain.finalPicks, []);
      },
    },
    {
      name: "a pinned place keeps its picture: the pin is shown, or nothing when it already showed on arrival",
      run: async () => {
        const pinned = {
          filename: "harbor.png",
          match: { matched: "Harbor", pin: { id: "pin-harbor", background: "harbor.png" } },
        } as never;
        const run = fakeDeps({}, { background: { pinsApply: async () => true, pinnedBackground: async () => pinned } });
        const picked = backgroundResult("forest.png");
        await applyAgentResultEffect(picked, run.deps);
        assert.equal(run.backgroundWrites.length, 1);
        assert.equal(run.backgroundWrites[0]!.background, "harbor.png");
        assert.equal(run.backgroundWrites[0]![LOCATION_BACKGROUND_PIN_SHOWN_KEY], "pin-harbor");
        // The client already shows the agent's pick, so it is told the pinned picture.
        assert.deepEqual([run.shownBackgrounds, run.finalPicks], [["harbor.png"], ["harbor.png"]]);
        assert.equal((picked.data as { pinnedPlace: string }).pinnedPlace, "Harbor");

        const shownOnArrival = fakeDeps(
          {},
          {
            background: {
              pinsApply: async () => true,
              pinnedBackground: async () => pinned,
              // The client already saved the agent's pick before the effect read the metadata.
              readMetadata: async () => ({
                background: "forest.png",
                [LOCATION_BACKGROUND_PIN_SHOWN_KEY]: "pin-harbor",
              }),
              shownBeforePick: () => "users-own.png",
            },
          },
        );
        const again = backgroundResult("forest.png");
        await applyAgentResultEffect(again, shownOnArrival.deps);
        assert.deepEqual(shownOnArrival.backgroundWrites, []);
        // Nothing is written, and the client goes back to the picture that stays.
        assert.deepEqual(shownOnArrival.finalPicks, ["users-own.png"]);
        assert.equal((again.data as { chosen: unknown }).chosen, null);

        // The user picked another picture during the run: that newer choice shows, not the start-of-run copy.
        const changedMidRun = fakeDeps(
          {},
          {
            background: {
              pinsApply: async () => true,
              pinnedBackground: async () => pinned,
              readMetadata: async () => ({
                background: "users-newer.png",
                [LOCATION_BACKGROUND_PIN_SHOWN_KEY]: "pin-harbor",
              }),
              shownBeforePick: () => "users-own.png",
            },
          },
        );
        await applyAgentResultEffect(backgroundResult("forest.png"), changedMidRun.deps);
        assert.deepEqual([changedMidRun.backgroundWrites, changedMidRun.finalPicks], [[], ["users-newer.png"]]);

        // The pinned picture is already stored but the pin not yet marked shown: the pin is still recorded (and
        // reported as shown), though the picture doesn't change.
        const storedNotMarked = fakeDeps(
          {},
          {
            background: {
              pinsApply: async () => true,
              pinnedBackground: async () => pinned,
              readMetadata: async () => ({ background: "harbor.png" }),
            },
          },
        );
        const stored = backgroundResult("forest.png");
        await applyAgentResultEffect(stored, storedNotMarked.deps);
        assert.equal(storedNotMarked.backgroundWrites[0]![LOCATION_BACKGROUND_PIN_SHOWN_KEY], "pin-harbor");
        assert.deepEqual(
          [storedNotMarked.shownBackgrounds, storedNotMarked.finalPicks, (stored.data as { chosen: unknown }).chosen],
          [["harbor.png"], ["harbor.png"], null],
        );
      },
    },
    {
      name: "no pick, an unlisted pick or a custom agent without the permission changes no background",
      run: async () => {
        const run = fakeDeps();
        await applyAgentResultEffect(backgroundResult(null), run.deps);
        await applyAgentResultEffect(backgroundResult("   "), run.deps);
        const denied = fakeDeps({}, { background: { canChangeBackground: () => false } });
        await applyAgentResultEffect(backgroundResult("forest.png"), denied.deps);
        assert.deepEqual([run.backgroundWrites, denied.backgroundWrites], [[], []]);
      },
    },
    {
      name: "a cancelled retry changes no background and passes the abort on; a storage failure only warns",
      run: async () => {
        const controller = new AbortController();
        controller.abort();
        const cancelled = fakeDeps({ origin: "retry", signal: controller.signal });
        await assert.rejects(applyAgentResultEffect(backgroundResult("forest.png"), cancelled.deps), {
          name: "AbortError",
        });
        assert.deepEqual(cancelled.backgroundWrites, []);

        const failing = fakeDeps({}, { fail: true });
        assert.equal(await applyAgentResultEffect(backgroundResult("forest.png"), failing.deps), true);
        assert.deepEqual(failing.finalPicks, []);
      },
    },
    {
      name: "the Lorebook Keeper writes into its target book, anchored to the turn, and re-embeds an updated entry",
      run: async () => {
        const book = await lorebooksStore.create({ name: "Keeper book", enabled: true } as never);
        const bookId = (book as { id: string }).id;
        await lorebooksStore.createEntry({
          lorebookId: bookId,
          name: "Harbor",
          content: "A quiet harbor.",
          keys: ["harbor"],
        } as never);
        const run = fakeDeps(
          {},
          {
            lorebook: {
              agentContext: {
                writableLorebookIds: [bookId],
                memory: { _lorebookKeeperTargetLorebookId: bookId },
                characters: [],
              },
            },
          },
        );
        const result = lorebookResult("lorebook-keeper", "lorebook-keeper", {
          updates: [
            { entryName: "Lighthouse", content: "A lighthouse on the cliff.", keys: ["lighthouse"] },
            { entryName: "Harbor", content: "The harbor burned down.", keys: ["harbor"] },
          ],
        });
        assert.equal(await applyAgentResultEffect(result, run.deps), true);
        const entries = (await lorebooksStore.listEntries(bookId)) as unknown as LorebookEntry[];
        const lighthouse = entries.find((entry) => entry.name === "Lighthouse");
        assert.equal(lighthouse?.content, "A lighthouse on the cliff.");
        assert.equal(lighthouse?.sourceAgentId, "lorebook-keeper");
        assert.deepEqual(lighthouse?.sourceMessageRefs, [{ id: "msg-1", swipeIndex: 2 }]);
        assert.match(entries.find((entry) => entry.name === "Harbor")?.content ?? "", /burned down/);
        // Only the updated entry lost its embedding with its old content.
        assert.equal(run.reembedded.length, 1);
        assert.match(run.reembedded[0]!, /burned down/);
        assert.deepEqual(run.lorebookStatuses, ["applied"]);
      },
    },
    {
      name: "a lorebook write waiting for approval is left for the approval commit",
      run: async () => {
        const run = fakeDeps();
        const before = (await lorebooksStore.list()).length;
        await applyAgentResultEffect(
          lorebookResult("lorebook-keeper", "lorebook-keeper", {
            requiresApproval: true,
            approval: { kind: "lorebook_update", text: "Lighthouse" },
          }),
          run.deps,
        );
        assert.equal((await lorebooksStore.list()).length, before);
        assert.deepEqual(run.lorebookStatuses, ["pending_approval"]);
      },
    },
    {
      name: "a custom agent needs a lorebook permission, and writes into its own first writable book",
      run: async () => {
        const book = await lorebooksStore.create({ name: "Custom book", enabled: true } as never);
        const bookId = (book as { id: string }).id;
        const updates = { updates: [{ entryName: "Comet", content: "A comet crossed the sky." }] };
        const denied = fakeDeps(
          {},
          { lorebook: { findAgent: () => ({ id: "custom-1", isCustomAgent: true, settings: {} }) as never } },
        );
        await applyAgentResultEffect(lorebookResult("custom-1", "custom-lore", updates), denied.deps);
        assert.deepEqual(denied.lorebookStatuses, ["failed"]);
        assert.deepEqual(await lorebooksStore.listEntries(bookId), []);

        const allowed = fakeDeps(
          {},
          {
            lorebook: {
              findAgent: () =>
                ({
                  id: "custom-1",
                  isCustomAgent: true,
                  settings: { customCapabilities: { edit_lorebooks: true }, writableLorebookIds: [bookId] },
                }) as never,
            },
          },
        );
        await applyAgentResultEffect(lorebookResult("custom-1", "custom-lore", updates), allowed.deps);
        const entries = (await lorebooksStore.listEntries(bookId)) as unknown as LorebookEntry[];
        assert.deepEqual(
          entries.map((entry) => [entry.name, entry.sourceAgentId]),
          [["Comet", "custom-1"]],
        );
        assert.deepEqual(allowed.lorebookStatuses, ["applied"]);
      },
    },
    {
      name: "a cancelled retry writes no lorebook entry and passes the abort on; a storage failure reports failed",
      run: async () => {
        const controller = new AbortController();
        controller.abort();
        const cancelled = fakeDeps(
          { origin: "retry", signal: controller.signal },
          { lorebook: { signal: controller.signal } },
        );
        const before = (await lorebooksStore.list()).length;
        const updates = { updates: [{ entryName: "Storm", content: "A storm rolls in.", targetLorebook: "World" }] };
        await assert.rejects(
          applyAgentResultEffect(lorebookResult("lorebook-keeper", "lorebook-keeper", updates), cancelled.deps),
          { name: "AbortError" },
        );
        assert.equal((await lorebooksStore.list()).length, before);
        assert.deepEqual(cancelled.lorebookStatuses, []);

        const failingStore = new Proxy(lorebooksStore, {
          get: (store, key) =>
            typeof (store as Record<PropertyKey, unknown>)[key] === "function"
              ? async () => {
                  throw new Error("disk full");
                }
              : (store as Record<PropertyKey, unknown>)[key],
        });
        const failing = fakeDeps({}, { lorebook: { lorebooksStore: failingStore } });
        assert.equal(
          await applyAgentResultEffect(lorebookResult("lorebook-keeper", "lorebook-keeper", updates), failing.deps),
          true,
        );
        assert.deepEqual(failing.lorebookStatuses, ["failed"]);
      },
    },
    {
      name: "a custom agent without the edit-trackers capability changes nothing",
      run: async () => {
        const tracker = await trackerChat();
        const { deps, patches } = fakeDeps({}, { chatId: tracker.chatId, canEditTrackers: false });
        assert.equal(await applyAgentResultEffect(questResult, deps), true);
        assert.equal((await tracker.snapshot()).playerStats, null);
        assert.deepEqual(patches, []);
        assert.equal(await tracker.journal(), undefined);
      },
    },
  ]);
} finally {
  await db._fileStore.close();
  rmSync(directory, { recursive: true, force: true });
}
