// Canary over every agent-facing copy of the tracker state (#9745): a marker sits in every internal
// field of every source (the current row, the rows attached to past turns, the Character Tracker's
// history), and no request, Illustrator prompt or Knowledge Router query may contain it.
import assert from "node:assert/strict";
import {
  addDefaultCustomFields,
  characterTrackerLockKey,
  removeCharacterTrackerFieldsFromPrompt,
  resolveCharacterTrackerFieldSettings,
  serializeCharacterTrackerFieldSettings,
  resolvePersonaStatsFieldSettings,
  resolveShownTrackers,
  serializePersonaStatsFieldSettings,
  type AgentContext,
} from "../../../packages/shared/src/index.js";
import {
  buildLoreBlock,
  effectiveAgentPromptTemplate,
  executeAgent,
  executeAgentBatch,
} from "../../../packages/server/src/services/agents/agent-executor.js";
import {
  loadPersonaStatsFieldSettings,
  omitPersonaStatsFieldsFromAgentContext,
  omitCharacterTrackerFieldsFromAgentContext,
  omitCharacterTrackerFieldsFromPreviousOutput,
  omitPersonaStatsFieldsFromPreviousOutput,
  resolveLivePromptPools,
  snapshotHasPersonaPools,
  liveTrackedCharacterPoolKeys,
  characterHasLivePools,
} from "../../../packages/server/src/services/agents/agent-tracker-context.js";
import { resolveAgentGenerationTools } from "../../../packages/server/src/services/generation/tool-resolution-runtime.js";
import { trackerRankingHint } from "../../../packages/server/src/services/advanced-memory.js";
import { buildGameStateContext } from "../../../packages/server/src/services/game/combat-encounter-context.js";
import { buildManualIllustratorPromptMessages } from "../../../packages/server/src/services/generation/illustrator-manual-prompt-generation.js";
import { buildKnowledgeRouterQuery } from "../../../packages/server/src/services/agents/knowledge-router.js";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";
import {
  makeCapturingProvider,
  makeRegressionAgentConfig,
  makeRegressionAgentContext,
} from "../fixtures/prompt-helpers.js";
import "../fixtures/regression-agent-definitions.js";

const CANARY = "CANARY_INTERNAL";
/** Internal key names that may never appear, even when their value cannot carry the marker. */
const INTERNAL_KEYS = [
  "avatarPath",
  "avatarCrop",
  "portraitFocusX",
  "portraitFocusY",
  "portraitZoom",
  "idAliases",
  "manualOverrides",
  "hiddenTrackerFields",
  "rulesetLive",
  "rulesetClocks",
  "swipeIndex",
  "chatId",
  "messageId",
  "createdAt",
];

const hiddenMoodKey = characterTrackerLockKey({ characterId: "npc-mira", name: "Mira" }, 0, "mood");

function canaryRow(label: string) {
  return {
    id: `${CANARY}-id-${label}`,
    chatId: `${CANARY}-chat`,
    messageId: `${CANARY}-message`,
    swipeIndex: 3,
    committed: true,
    createdAt: `${CANARY}-created`,
    manualOverrides: { mood: `${CANARY}-override` },
    hiddenTrackerFields: { [hiddenMoodKey]: true },
    rulesetLive: { note: `${CANARY}-ruleset` },
    rulesetClocks: [{ name: `${CANARY}-clock` }],
    canaryTopLevel: `${CANARY}-top`,
    date: `Day 3 ${label}`,
    time: "Dusk",
    location: "North Gate",
    weather: "Rain",
    temperature: "Cold",
    worldCustomFields: [{ name: "Threat", value: "WORLD_VALUE", icon: "flame" }],
    recentEvents: ["The gate closed."],
    presentCharacters: [
      {
        characterId: "npc-mira",
        name: "Mira",
        mood: `${CANARY}-hidden-mood`,
        outfit: "CHARACTER_VALUE",
        avatarPath: `/api/avatars/${CANARY}.png`,
        avatarCrop: { srcX: 0.1, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 },
        portraitFocusX: 40,
        portraitFocusY: 20,
        portraitZoom: 1.5,
        idAliases: [`${CANARY}-alias`],
        canaryRowField: `${CANARY}-row`,
      },
    ],
    personaStats: [{ name: "Energy", value: 5, max: 10, color: "#0f0" }],
    playerStats: {
      status: "PERSONA_VALUE",
      activeQuests: [{ name: "QUEST_VALUE", currentStage: 0, stages: [], completed: false }],
      customTrackerFields: [{ name: "Reputation", value: "CUSTOM_VALUE" }],
      inventoryTrackerInventory: [{ name: "INVENTORY_VALUE", quantity: 1 }],
      canaryPlayerStat: `${CANARY}-player`,
    },
    fieldLocks: { [`${hiddenMoodKey}`]: true, "world.Threat": true },
  };
}

function canaryContext(overrides: Partial<AgentContext> = {}): AgentContext {
  return makeRegressionAgentContext({
    gameState: canaryRow("now") as any,
    characterTrackerHistory: [
      {
        characterId: "npc-tobin",
        name: "Old Tobin",
        mood: "grumpy",
        avatarPath: `/api/avatars/${CANARY}-tobin.png`,
        idAliases: [`${CANARY}-tobin-alias`],
      },
    ] as any,
    recentMessages: [
      { role: "user", content: "We wait at the gate." },
      { role: "assistant", content: "Mira keeps watch.", gameState: canaryRow("then") as any },
      { role: "user", content: "And then?" },
    ],
    memory: { _lastCyoaChoices: [{ label: "A", text: "CYOA_LAST_CHOICE" }] },
    ...overrides,
  });
}

function assertNoCanary(text: string, where: string) {
  assert.doesNotMatch(text, new RegExp(CANARY, "u"), `${where} leaks a marked internal value`);
  for (const key of INTERNAL_KEYS) {
    assert.doesNotMatch(text, new RegExp(`"${key}"`, "u"), `${where} leaks the internal key ${key}`);
  }
}

function requestText(calls: any[][]): string {
  return calls[0]!.map((message) => message.content).join("\n");
}

function tracker(type: string, resultType: string) {
  return makeRegressionAgentConfig({ type, name: type, settings: { resultType } });
}

function customAgent(type: string, settings: Record<string, unknown>) {
  return makeRegressionAgentConfig({
    type,
    name: type,
    isCustomAgent: true,
    settings: {
      resultType: "context_injection",
      contextSources: { chatHistory: true, trackerData: true },
      ...settings,
    },
  });
}

/** The JSON inside the first <tag> block of a request. */
function blockJson(text: string, tag: string): Record<string, any> {
  const match = new RegExp(`<${tag}[^>]*>\\n(?:[^\\n{]*\\n)?(\\{.*\\})\\n</${tag}>`, "u").exec(text);
  assert.ok(match, `missing <${tag}>`);
  return JSON.parse(match[1]!);
}

const BUILT_IN_TRACKERS: Array<[string, string, string]> = [
  ["world-state", "world_state", "WORLD_VALUE"],
  ["character-tracker", "character_tracker_update", "CHARACTER_VALUE"],
  ["persona-stats", "persona_stats_update", "PERSONA_VALUE"],
  ["quest", "quest_update", "QUEST_VALUE"],
  ["custom-tracker", "custom_tracker_update", "CUSTOM_VALUE"],
  ["inventory-tracker", "inventory_tracker_update", "INVENTORY_VALUE"],
];

const cases: RegressionCase[] = [
  {
    name: "live character pool keys parse snapshots and reuse ID-first unique-name matching",
    run() {
      const rows = [
        { characterId: "mira", name: "Mira Vale", stats: [{ name: "HP", value: 35, max: 100 }] },
        { characterId: "other", name: "Lin" },
        { characterId: "guard-a", name: "Guard", stats: [{ name: "HP", value: 35, max: 100 }] },
        { characterId: "guard-b", name: "Guard" },
        { name: "No ID", stats: [{ name: "HP", value: 35, max: 100 }] },
        { name: "Twin", stats: [{ name: "HP", value: 10, max: 20 }] },
        { name: "Twin", stats: [{ name: "HP", value: 12, max: 20 }] },
        null,
      ];
      for (const presentCharacters of [rows, JSON.stringify(rows)]) {
        const keys = liveTrackedCharacterPoolKeys({ presentCharacters });
        assert.equal(characterHasLivePools(keys, " MIRA ", "Changed"), true);
        assert.equal(characterHasLivePools(keys, "old-id", "  MIRA   VALE "), true);
        assert.equal(characterHasLivePools(keys, "other", "Mira Vale"), false, "exact ID without stats wins");
        assert.equal(characterHasLivePools(keys, "guard-a", "Guard"), true);
        assert.equal(characterHasLivePools(keys, "guard-b", "Guard"), false);
        assert.equal(characterHasLivePools(keys, "new-guard", "Guard"), false, "ambiguous names cannot match");
        assert.equal(characterHasLivePools(keys, "missing", "no id"), true);
        assert.equal(characterHasLivePools(keys, "missing", "Absent"), false);
        assert.equal(characterHasLivePools(keys, "unknown", "twin"), false, "two ID-less rows share the name");
      }
      for (const snapshot of [
        null,
        {},
        { presentCharacters: null },
        { presentCharacters: "bad JSON" },
        { presentCharacters: "{}" },
        { presentCharacters: [{ name: "Mira", stats: null }] },
        // An empty or nameless list sends the narrator nothing, so the card keeps its values.
        { presentCharacters: [{ name: "Mira", stats: [] }] },
        { presentCharacters: [{ name: "Mira", stats: [{ value: 3 }] }] },
      ]) {
        assert.equal(liveTrackedCharacterPoolKeys(snapshot).size, 0);
      }
      assert.equal(characterHasLivePools(undefined, "mira", "Mira"), false);
    },
  },
  {
    name: "character lore keeps pool definitions only for live characters when tracker data is sent",
    run() {
      const rpgStats = {
        enabled: true,
        hp: { value: 100, max: 100 },
        pools: [{ name: "HP", value: 100, max: 100, color: "#123456" }],
        attributes: [{ name: "INT", value: 12 }],
      };
      const context = makeRegressionAgentContext({
        characters: [
          { id: "mira", name: "Mira", description: "", rpgStats },
          { id: "lin", name: "Lin", description: "", rpgStats },
        ],
        liveCharacterPoolKeys: liveTrackedCharacterPoolKeys({
          presentCharacters: [{ characterId: "mira", name: "Mira", stats: [{ name: "HP", value: 35, max: 100 }] }],
        }),
      });
      const characterSections = new Set(["characters"] as const);
      const lore = buildLoreBlock(context, undefined, characterSections);
      // An agent whose own game state leaves out the characters (World State) keeps the card values.
      assert.equal(
        (buildLoreBlock(context, undefined, new Set(["scene"] as const)).match(/HP: 100\/100/gu) ?? []).length,
        2,
      );
      assert.match(lore, /name="Mira">[\s\S]*?Configured RPG pools: HP \(max 100\)/u);
      assert.match(lore, /name="Lin">[\s\S]*?Configured RPG pools: HP: 100\/100/u);
      assert.equal((lore.match(/HP: 100\/100/gu) ?? []).length, 1);
      assert.match(lore, /INT: 12/u);
      assert.equal(
        (buildLoreBlock(context, { characters: true, trackerData: false } as any).match(/HP: 100\/100/gu) ?? []).length,
        2,
      );
      context.liveCharacterPoolKeys = new Set();
      assert.equal((buildLoreBlock(context).match(/HP: 100\/100/gu) ?? []).length, 2);
    },
  },
  {
    name: "persona fields filter current and historical state and seed custom names before first write",
    async run() {
      const pool = { name: "MP", value: 120, max: 350, color: "#123456" };
      const settings = await loadPersonaStatsFieldSettings({
        async getByType(type) {
          assert.equal(type, "persona-stats");
          return { settings: { personaFieldsOn: ["pools", "outfit", "customFields"], personaCustomFields: ["Title"] } };
        },
      });
      const original = {
        personaStats: [pool],
        personaPools: [pool],
        // Game Mode's legacy sheet is not a Persona Stats field: switching the bars off must not hide it.
        playerStats: { status: "SECRET_STATUS", personaOutfit: "Cloak", stats: [{ name: "Grit", value: 3, max: 5 }] },
      };
      const context = makeRegressionAgentContext({
        persona: {
          name: "Player",
          description: "",
          personaStats: { enabled: true, bars: [pool] },
          rpgStats: {
            enabled: true,
            hp: { value: 300, max: 350 },
            pools: [{ ...pool, value: 300 }],
            attributes: [{ name: "INT", value: 12 }],
          },
        },
        gameState: original as any,
        recentMessages: [{ role: "assistant", content: "Earlier", gameState: original as any }],
        personaPoolsLive: true,
      });
      omitPersonaStatsFieldsFromAgentContext(context, settings);
      assert.equal(original.playerStats.status, "SECRET_STATUS");
      assert.deepEqual(context.gameState?.playerStats?.stats, [{ name: "Grit", value: 3, max: 5 }]);
      assert.equal(context.gameState?.personaStats, undefined);
      assert.equal(context.gameState?.playerStats?.status, undefined);
      assert.deepEqual(context.gameState?.playerStats?.personaCustomFields, [{ name: "Title", value: "" }]);
      assert.equal(context.recentMessages[0]?.gameState?.playerStats?.status, undefined);
      const capture = makeCapturingProvider("{}");
      await executeAgent(tracker("persona-stats", "persona_stats_update") as any, context, capture.provider);
      const state = blockJson(requestText(capture.calls), "current_game_state");
      assert.equal(state.personaStats, undefined, "configured bars must not be reintroduced");
      assert.equal(state.playerStats.status, undefined);
      assert.equal(state.playerStats.personaOutfit, "Cloak");
      assert.deepEqual(state.personaPools, [pool]);
      assert.deepEqual(state.playerStats.personaCustomFields, [{ name: "Title", value: "" }]);
      // Persona Stats reads the persona section, so its own lore lists the pool without the card value.
      assert.match(requestText(capture.calls), /MP \(max 350\)/u);
      assert.doesNotMatch(requestText(capture.calls), /MP: 300\/350/u);
      const personaSections = new Set(["persona"] as const);
      assert.match(buildLoreBlock(context, undefined, personaSections), /MP \(max 350\)/u);
      assert.doesNotMatch(buildLoreBlock(context, undefined, personaSections), /MP: 300\/350/u);
      assert.match(buildLoreBlock(context, undefined, personaSections), /INT: 12/u);
      assert.match(buildLoreBlock(context, undefined, new Set(["scene"] as const)), /MP: 300\/350/u);
      assert.match(buildLoreBlock(context, { trackerData: false, persona: true } as any), /MP: 300\/350/u);
      context.personaPoolsLive = false;
      assert.match(buildLoreBlock(context), /MP: 300\/350/u);
      const defaults = makeRegressionAgentContext({
        gameState: { ...original, playerStats: { ...original.playerStats, personaCustomFields: [] } } as any,
      });
      omitPersonaStatsFieldsFromAgentContext(defaults, resolvePersonaStatsFieldSettings(undefined));
      assert.equal(defaults.gameState?.personaPools, undefined);
      assert.equal(defaults.gameState?.playerStats?.personaOutfit, undefined);
      assert.equal(defaults.gameState?.playerStats?.personaCustomFields, undefined);
      const deleted = makeRegressionAgentContext({ gameState: { playerStats: { personaCustomFields: [] } } as any });
      omitPersonaStatsFieldsFromAgentContext(deleted, settings);
      assert.deepEqual(deleted.gameState?.playerStats?.personaCustomFields, []);
    },
  },
  {
    // #11940: a persona card brings its own fields; its tracking notes reach only a request with Persona Stats in it.
    name: "a persona card's custom fields start a chat and its tracking notes stay with Persona Stats",
    async run() {
      const settings = resolvePersonaStatsFieldSettings({
        personaFieldsOn: ["customFields"],
        personaCustomFields: ["Title", "Injuries"],
      });
      const cardFields = [
        { name: " injuries ", value: "None", trackingNote: "CANARY_NOTE\n  INJURIES" },
        { name: "Oath", value: "Unsworn" },
        { name: "Curse", value: "", trackingNote: "CANARY_NOTE_CURSE" },
      ];
      const contextWith = (customFields: typeof cardFields | undefined, saved?: unknown) => {
        const context = makeRegressionAgentContext({
          persona: { name: "Player", description: "PERSONA", ...(customFields && { customFields }) },
          gameState: { playerStats: { status: "", ...(saved ? { personaCustomFields: saved } : {}) } } as any,
        });
        omitPersonaStatsFieldsFromAgentContext(context, settings);
        return context;
      };
      const personaStats = tracker("persona-stats", "persona_stats_update") as any;
      const requestOf = async (context: any, config: any = personaStats) => {
        const capture = makeCapturingProvider("{}");
        await executeAgent(config, context, capture.provider);
        return requestText(capture.calls);
      };

      // No list saved yet: the agent's names, then the card's own, with the card's starting value for a shared name.
      const fresh = contextWith(cardFields);
      const text = await requestOf(fresh);
      assert.deepEqual(blockJson(text, "current_game_state").playerStats.personaCustomFields, [
        { name: "Title", value: "" },
        { name: "Injuries", value: "None" },
        { name: "Oath", value: "Unsworn" },
        { name: "Curse", value: "" },
      ]);
      assert.match(
        text,
        /<user_persona>\nName: Player\n[^<]*\nCustom field notes:\n- Injuries: CANARY_NOTE INJURIES\n- Curse: CANARY_NOTE_CURSE\n<\/user_persona>/u,
      );

      // A saved list stays as it is, and only its own fields bring their note.
      const running = await requestOf(contextWith(cardFields, [{ name: "CURSE", value: "Slow" }]));
      assert.deepEqual(blockJson(running, "current_game_state").playerStats.personaCustomFields, [
        { name: "CURSE", value: "Slow" },
      ]);
      assert.match(running, /Custom field notes:\n- CURSE: CANARY_NOTE_CURSE\n/u);
      assert.doesNotMatch(running, /CANARY_NOTE INJURIES/u);
      assert.doesNotMatch(await requestOf(contextWith(cardFields, [])), /Custom field notes|CANARY_NOTE/u);

      // Another agent's own request never reads a note; a batch that Persona Stats shares does.
      const world = tracker("world-state", "game_state_update") as any;
      assert.doesNotMatch(await requestOf(fresh, world), /Custom field notes|CANARY_NOTE/u);
      const reader = customAgent("reader", { contextSources: { persona: true, trackerData: true } });
      assert.doesNotMatch(await requestOf(fresh, reader), /Custom field notes|CANARY_NOTE/u);
      const batch = makeCapturingProvider("{}");
      await executeAgentBatch([world, personaStats], fresh, batch.provider as any, "m");
      assert.match(requestText(batch.calls), /CANARY_NOTE INJURIES/u);
      assert.doesNotMatch(buildLoreBlock(fresh), /CANARY_NOTE/u);

      // Without notes, and without card fields, the request is the one from before.
      const plain = await requestOf(contextWith(undefined));
      assert.doesNotMatch(plain, /Custom field notes/u);
      assert.equal(await requestOf(contextWith([{ name: "Injuries", value: "" }] as any)), plain);

      // Custom fields switched off: neither the fields nor the notes are sent.
      const off = makeRegressionAgentContext({
        persona: { name: "Player", description: "", customFields: cardFields },
        gameState: { playerStats: { personaCustomFields: [{ name: "Injuries", value: "x" }] } } as any,
      });
      omitPersonaStatsFieldsFromAgentContext(off, resolvePersonaStatsFieldSettings(undefined));
      assert.doesNotMatch(await requestOf(off), /CANARY_NOTE|Custom field notes/u);
    },
  },
  {
    name: "persona context preserves chat deletions and recovers malformed old rows",
    async run() {
      const energy = { name: "Energy", value: 100, max: 100, color: "#22c55e" };
      const mana = { name: "Mana", value: 50, max: 200, color: "#123456" };
      for (const [saved, expected] of [
        [null, [energy, mana]],
        [[], []],
        [[{ ...energy, value: 40 }], [{ ...energy, value: 40 }]],
        [[{ value: 5 }], [energy, mana]],
        [[{ name: "Energy", value: 5 }], [energy, mana]],
        [[null, { value: 5 }, { ...energy, value: 40 }], [{ ...energy, value: 40 }]],
      ]) {
        const capture = makeCapturingProvider("{}");
        await executeAgent(
          tracker("persona-stats", "persona_stats_update") as any,
          makeRegressionAgentContext({
            persona: { name: "Player", personaStats: { enabled: true, bars: [energy, mana] } },
            gameState: { personaStats: saved, location: "Gate" } as any,
          }),
          capture.provider as any,
          "m",
        );
        const text = requestText(capture.calls);
        assert.deepEqual(blockJson(text, "current_game_state").personaStats ?? [], expected);
        if (!(expected as any[]).some((bar) => bar.name === "Mana")) assert.doesNotMatch(text, /Mana/u);
      }
    },
  },
  {
    name: "a persona bar's note and bad end go only to requests with the Persona Stats agent (#11937)",
    async run() {
      const bar = { name: "Fatigue", value: 10, max: 100, color: "#22c55e" };
      const parts = {
        direction: "high_bad",
        trackingNote: "Rises\n when {{user}} works.{{setvar::rested::no}}",
        ranges: [{ min: 0, max: 100, label: "Tired", effect: "RANGE_EFFECT" }],
      };
      const request = async (agents: unknown[], bars: unknown[], personaStats: unknown = null) => {
        const capture = makeCapturingProvider("{}");
        const context = makeRegressionAgentContext({
          persona: { name: "Player", personaStats: { enabled: true, bars } },
          gameState: { personaStats, location: "Gate" } as any,
        });
        await executeAgentBatch(agents as any, context, capture.provider as any, "m");
        return requestText(capture.calls);
      };
      const own = tracker("persona-stats", "persona_stats_update");
      const other = tracker("quest", "quest_update");
      for (const agents of [[own], [other], [own, other]]) {
        const today = await request(agents, [bar]);
        assert.match(today, /\n- Fatigue \(max 100, color #22c55e\)\n/u);
        // The chat's rows, and what the agents read of them, never carry the card's parts.
        const full = await request(agents, [{ ...bar, ...parts }]);
        assert.equal(
          full.replace(", high is bad, color #22c55e): Rises when Player works.", ", color #22c55e)"),
          today,
          "only the bar's own line differs",
        );
        assert.equal(full.includes("high is bad, color #22c55e): Rises when Player works."), agents.includes(own));
        assert.equal(await request(agents, [{ ...bar, direction: "low_bad", trackingNote: " " }]), today);
        assert.equal(
          (await request(agents, [{ ...bar, direction: "neutral" }])).includes("(max 100, neutral, color #22c55e)"),
          agents.includes(own),
        );
        assert.match(await request(agents, [{ ...bar, min: -50 }]), /- Fatigue \(min -50, max 100, color #22c55e\)\n/u);
      }
    },
  },
  {
    name: "persona bars use live totals, seed missing state and parse incremental output",
    async run() {
      const bars = [{ name: "Mana", value: 100000, max: 3000000, color: "#123456" }];
      for (const saved of [null, [{ ...bars[0], value: 43210, max: 4000000, color: "#654321" }]]) {
        const context = makeRegressionAgentContext({
          persona: { name: "Dungeon", personaStats: { enabled: true, bars } },
          gameState: saved ? ({ personaStats: saved } as any) : null,
        });
        const config = tracker("persona-stats", "persona_stats_update");
        const capture = makeCapturingProvider('{"updates":[{"name":"Mana","value":40000}]}');
        const result = await executeAgent(config as any, context, capture.provider as any, "m");
        assert.deepEqual(result.data, {
          updates: [{ name: "Mana", value: 40000 }],
          stats: { updates: [{ name: "Mana", value: 40000 }], removed: undefined },
        });
        const text = requestText(capture.calls);
        const definition = saved?.[0] ?? bars[0]!;
        assert.ok(text.includes(`Mana (max ${definition.max}, color ${definition.color})`));
        assert.deepEqual(blockJson(text, "current_game_state").personaStats, saved ?? bars);
        if (saved) assert.doesNotMatch(text, /100000/u, "card starting value must not compete with the live value");
        const batch = makeCapturingProvider("{}");
        await executeAgentBatch([config] as any, context, batch.provider as any, "m");
        assert.deepEqual(blockJson(requestText(batch.calls), "current_game_state").personaStats, saved ?? bars);
      }
    },
  },
  {
    name: "no built-in tracker request carries a marked internal, in any block",
    async run() {
      for (const [type, resultType, ownValue] of BUILT_IN_TRACKERS) {
        const capture = makeCapturingProvider(`{}`);
        await executeAgent(tracker(type, resultType) as any, canaryContext(), capture.provider as any, "m");
        const text = requestText(capture.calls);
        assert.match(text, /<current_game_state>/u, `${type}: current state present`);
        assert.match(text, /<committed_tracker_state>/u, `${type}: history copy present`);
        assert.match(text, new RegExp(ownValue, "u"), `${type}: own section present`);
        if (type === "character-tracker") assert.match(text, /<character_tracker_history>[\s\S]*Old Tobin/u);
        assertNoCanary(text, type);
      }
    },
  },
  {
    name: "a mixed batch sends the union, labels each agent's keys and leaks nothing",
    async run() {
      const capture = makeCapturingProvider(`{}`);
      await executeAgentBatch(
        [
          tracker("character-tracker", "character_tracker_update"),
          customAgent("scene-reader", { trackerDataSections: ["scene"] }),
          tracker("background", "background_change"),
        ] as any,
        canaryContext(),
        capture.provider as any,
        "m",
      );
      const text = requestText(capture.calls);
      assertNoCanary(text, "mixed batch");
      assert.match(text, /Your tracker data in <current_game_state>: date, time, location, weather, temperature\./u);
      assert.match(
        text,
        /Your tracker data in <current_game_state>: date, time, location, weather, temperature, presentCharacters\./u,
      );
      // background has All sections, so the union includes the world and persona.
      assert.match(text, /WORLD_VALUE/u);
      assert.doesNotMatch(text, /QUEST_VALUE/u);
    },
  },
  {
    name: "a custom agent's picked sections shrink the current state and the history copies",
    async run() {
      const capture = makeCapturingProvider(`{}`);
      await executeAgent(
        customAgent("scene-only", { trackerDataSections: ["scene"] }) as any,
        canaryContext(),
        capture.provider as any,
        "m",
      );
      const text = requestText(capture.calls);
      assert.deepEqual(Object.keys(blockJson(text, "current_game_state")).sort(), [
        "date",
        "location",
        "temperature",
        "time",
        "weather",
      ]);
      assert.deepEqual(Object.keys(blockJson(text, "committed_tracker_state")), ["scene"]);
      assertNoCanary(text, "scene-only");

      const quests = makeCapturingProvider(`{}`);
      await executeAgent(
        customAgent("quest-reader", { trackerDataSections: ["quests"] }) as any,
        canaryContext(),
        quests.provider as any,
        "m",
      );
      const questText = requestText(quests.calls);
      assert.deepEqual(blockJson(questText, "current_game_state").playerStats.activeQuests[0].name, "QUEST_VALUE");
      assert.equal(blockJson(questText, "committed_tracker_state").playerStats.activeQuests[0].name, "QUEST_VALUE");
      assert.doesNotMatch(questText, /"date"/u);

      // No pick means All sections, exactly as before #9745 (no quests).
      const all = makeCapturingProvider(`{}`);
      await executeAgent(customAgent("all-reader", {}) as any, canaryContext(), all.provider as any, "m");
      const allState = blockJson(requestText(all.calls), "current_game_state");
      assert.equal(allState.worldCustomFields[0].value, "WORLD_VALUE");
      assert.equal("activeQuests" in allState.playerStats, false);
    },
  },
  {
    name: "an agent with Tracker Data off does not widen its batch",
    async run() {
      const capture = makeCapturingProvider(`{}`);
      await executeAgentBatch(
        [
          tracker("character-tracker", "character_tracker_update"),
          customAgent("no-tracker", { contextSources: { chatHistory: true, trackerData: false } }),
        ] as any,
        canaryContext(),
        capture.provider as any,
        "m",
      );
      const state = blockJson(requestText(capture.calls), "current_game_state");
      assert.deepEqual(Object.keys(state).sort(), [
        "date",
        "location",
        "presentCharacters",
        "temperature",
        "time",
        "weather",
      ]);
    },
  },
  {
    name: "previous CYOA choices reach only the CYOA agent, and never as an empty block",
    async run() {
      const trackerCapture = makeCapturingProvider(`{}`);
      await executeAgent(
        tracker("character-tracker", "character_tracker_update") as any,
        canaryContext(),
        trackerCapture.provider as any,
        "m",
      );
      assert.doesNotMatch(requestText(trackerCapture.calls), /previous_cyoa_choices/u);

      const cyoa = tracker("cyoa", "cyoa_choices");
      const cyoaCapture = makeCapturingProvider(`{}`);
      await executeAgent(cyoa as any, canaryContext(), cyoaCapture.provider as any, "m");
      assert.match(requestText(cyoaCapture.calls), /<previous_cyoa_choices>[\s\S]*CYOA_LAST_CHOICE/u);

      const emptyCapture = makeCapturingProvider(`{}`);
      await executeAgent(
        cyoa as any,
        canaryContext({ memory: { _lastCyoaChoices: [] } }),
        emptyCapture.provider as any,
        "m",
      );
      assert.doesNotMatch(requestText(emptyCapture.calls), /previous_cyoa_choices/u);
    },
  },
  {
    name: "a Guided re-roll's direction reaches only the CYOA agent, and never as an empty block (#10425)",
    async run() {
      const guided = () => canaryContext({ memory: { _cyoaGuidance: "  GUIDED_DIRECTION  " } });
      const trackerCapture = makeCapturingProvider(`{}`);
      await executeAgent(
        tracker("character-tracker", "character_tracker_update") as any,
        guided(),
        trackerCapture.provider as any,
        "m",
      );
      assert.doesNotMatch(requestText(trackerCapture.calls), /cyoa_guidance|GUIDED_DIRECTION/u);

      const cyoa = tracker("cyoa", "cyoa_choices");
      const cyoaCapture = makeCapturingProvider(`{}`);
      await executeAgent(cyoa as any, guided(), cyoaCapture.provider as any, "m");
      assert.ok(
        requestText(cyoaCapture.calls).includes(
          "<cyoa_guidance>\nThe player wants this set of choices to follow their guidance:\nGUIDED_DIRECTION\n</cyoa_guidance>",
        ),
      );

      for (const blank of ["", " \n\t "]) {
        const blankCapture = makeCapturingProvider(`{}`);
        await executeAgent(
          cyoa as any,
          canaryContext({ memory: { _cyoaGuidance: blank } }),
          blankCapture.provider as any,
          "m",
        );
        assert.doesNotMatch(requestText(blankCapture.calls), /cyoa_guidance/u);
      }
    },
  },
  {
    name: "the manual Illustrator prompt gets the compacted state and follows Tracker Data",
    async run() {
      const text = buildManualIllustratorPromptMessages({ context: canaryContext(), contextSize: 5 })
        .map((message) => (typeof message.content === "string" ? message.content : JSON.stringify(message.content)))
        .join("\n");
      // The automatic Illustrator's block name and place (system prompt).
      assert.match(text, /<current_game_state>[\s\S]*CHARACTER_VALUE[\s\S]*<\/current_game_state>/u);
      assertNoCanary(text, "manual Illustrator");

      // #10266: both routes hand it the context with the switched-off fields left out, and it reads nothing else.
      const outfitOff = canaryContext();
      omitCharacterTrackerFieldsFromAgentContext(outfitOff, ["outfit"]);
      const outfitOffText = buildManualIllustratorPromptMessages({ context: outfitOff, contextSize: 5 })
        .map((message) => String(message.content))
        .join("\n");
      assert.match(outfitOffText, /<current_game_state>[\s\S]*Mira/u);
      assert.doesNotMatch(outfitOffText, /CHARACTER_VALUE/u);

      // The newest reply moves to <assistant_response>; its committed state follows it once, compacted.
      const replyLast = canaryContext();
      replyLast.recentMessages = [
        ...replyLast.recentMessages,
        { role: "assistant", content: "Mira draws her blade.", gameState: canaryRow("then") as any },
      ];
      const replyMessages = buildManualIllustratorPromptMessages({ context: replyLast, contextSize: 5 });
      const finalTurn = String(replyMessages.at(-1)!.content);
      assert.match(finalTurn, /<\/assistant_response>\n<committed_tracker_state>[\s\S]*CHARACTER_VALUE/u);
      // Earlier history snapshots merge into this user turn too; after the reply comes its own state, once.
      const afterReply = finalTurn.split("</assistant_response>")[1]!;
      assert.equal(afterReply.split("<committed_tracker_state>").length - 1, 1, "the reply's state appears once");
      const replyText = replyMessages.map((message) => String(message.content)).join("\n");
      assert.equal(replyText.split("Mira draws her blade.").length - 1, 1, "the reply appears once");
      assertNoCanary(replyText, "manual Illustrator reply state");

      const off = buildManualIllustratorPromptMessages({
        context: canaryContext(),
        contextSize: 5,
        contextSources: {
          chatHistory: true,
          characters: true,
          persona: true,
          activatedLorebookEntries: false,
          chatSummary: false,
          authorNotes: false,
          trackerData: false,
          recalledMemories: false,
          previousOutput: false,
          charactersPublicFace: false,
          personaPublicFace: false,
        },
      })
        .map((message) => String(message.content))
        .join("\n");
      assert.doesNotMatch(off, /<current_game_state>|<committed_tracker_state>/u);
    },
  },
  {
    name: "the Knowledge Router query carries the scene but no internals",
    async run() {
      const query = buildKnowledgeRouterQuery(canaryContext());
      assert.match(query, /North Gate/u);
      assert.match(query, /QUEST_VALUE/u);
      assertNoCanary(query, "Knowledge Router query");
    },
  },
  {
    name: "a Character Tracker field switched off leaves the prompt's schema; with every field on the prompt is unchanged (#10266)",
    async run() {
      const schema = [
        "Return JSON:",
        "{",
        '  "presentCharacters": [',
        "    {",
        '      "name": "string",',
        '      "mood": "string",',
        '      "thoughts": "string|null",',
        '      "stats": []',
        "    }",
        "  ]",
        "}",
      ].join("\n");
      const promptWith = async (settings: Record<string, unknown>) => {
        const capture = makeCapturingProvider(`{}`);
        const config = makeRegressionAgentConfig({
          type: "character-tracker",
          name: "Character Tracker",
          promptTemplate: schema,
          settings: { resultType: "character_tracker_update", ...settings },
        });
        await executeAgent(config as any, canaryContext(), capture.provider as any, "m");
        return requestText(capture.calls);
      };

      const off = await promptWith({ characterFieldsOff: ["thoughts", "stats"] });
      assert.match(off, /"mood": "string"\n {4}\}\n {2}\]\n\}/u, "the last kept line loses its comma");
      assert.doesNotMatch(off, /"thoughts": "string\|null"|"stats": \[\]/u);

      const today = await promptWith({});
      assert.ok(today.includes(schema), "the template is sent as written");
      assert.equal(await promptWith({ characterFieldsOff: [], defaultCustomFields: [] }), today);
      assert.ok(
        (await promptWith({ defaultCustomFields: ["Relationship"] })).includes(
          `${schema}\nCharacters who arrive in this reply also get these customFields: "Relationship".`,
        ),
        "the default custom fields are asked for after the tracker's own prompt",
      );
    },
  },
  {
    name: "default custom fields add one line after the default or custom tracker prompt, names in saved order (#10266)",
    run() {
      const config = (promptTemplate: string, settings: Record<string, unknown>) => ({
        type: "character-tracker",
        promptTemplate,
        settings: { resultType: "character_tracker_update", ...settings },
      });
      const line = 'Characters who arrive in this reply also get these customFields: "Relationship", "The \\"Goal\\"".';
      const names = { defaultCustomFields: ["Relationship", 'The "Goal"'] };
      assert.equal(effectiveAgentPromptTemplate(config("", names)), `Run the character-tracker agent.\n${line}`);
      assert.equal(effectiveAgentPromptTemplate(config("Custom prompt.\n\n", names)), `Custom prompt.\n${line}`);
      assert.equal(effectiveAgentPromptTemplate(config("", {})), "Run the character-tracker agent.");
    },
  },
  {
    name: "a switched-off field's schema entry goes whole when it spans lines, and the example still parses (#10266)",
    run() {
      const example = [
        "{",
        '  "name": "string",',
        '  "mood": "string",',
        '  "thoughts": "string|null — {aside [unclosed",',
        '  "stats": [',
        '    { "name": "HP", "value": 1 }',
        "  ]",
        "",
        "}",
      ].join("\n");
      const kept = removeCharacterTrackerFieldsFromPrompt(example, ["thoughts", "stats"]);
      assert.equal(kept, '{\n  "name": "string",\n  "mood": "string"\n\n}');
      assert.deepEqual(JSON.parse(kept), { name: "string", mood: "string" });
      // An entry whose brackets never close loses only its key line.
      assert.equal(removeCharacterTrackerFieldsFromPrompt('"stats": [\nRules follow.', ["stats"]), "Rules follow.");

      // Compact schemas preserve closing braces and adjacent enabled properties on the same line.
      const inlineClosing = '{\n  "name": "string",\n  "mood": "string",\n  "thoughts": null }';
      assert.deepEqual(JSON.parse(removeCharacterTrackerFieldsFromPrompt(inlineClosing, ["thoughts"])), {
        name: "string",
        mood: "string",
      });
      const mixedLine = '{\n  "thoughts": "string|null", "mood": "string",\n  "name": "string"\n}';
      assert.deepEqual(JSON.parse(removeCharacterTrackerFieldsFromPrompt(mixedLine, ["thoughts"])), {
        mood: "string",
        name: "string",
      });
      const singleLine = '{ "name": "string", "thoughts": null, "mood": "string", "stats": [] }';
      assert.deepEqual(JSON.parse(removeCharacterTrackerFieldsFromPrompt(singleLine, ["thoughts", "stats"])), {
        name: "string",
        mood: "string",
      });
      const multiLineCompactEnd = '{\n  "name": "string",\n  "stats": [\n    { "name": "HP" }\n  ] }';
      assert.deepEqual(JSON.parse(removeCharacterTrackerFieldsFromPrompt(multiLineCompactEnd, ["stats"])), {
        name: "string",
      });
      // Comma on the next line (comma-first style) does not leave a double comma.
      const nextLineComma = '{"name":"Mira","thoughts":null\n,"mood":"calm"}';
      assert.deepEqual(JSON.parse(removeCharacterTrackerFieldsFromPrompt(nextLineComma, ["thoughts"])), {
        name: "Mira",
        mood: "calm",
      });
      const renderedNextLineComma = effectiveAgentPromptTemplate({
        type: "character-tracker",
        promptTemplate: nextLineComma,
        settings: { resultType: "character_tracker_update", characterFieldsOff: ["thoughts"] },
      });
      assert.deepEqual(JSON.parse(renderedNextLineComma), { name: "Mira", mood: "calm" });
      const prettyCommaFirst = '{\n  "name": "Mira"\n  , "thoughts": null\n  , "mood": "calm"\n}';
      assert.deepEqual(JSON.parse(removeCharacterTrackerFieldsFromPrompt(prettyCommaFirst, ["thoughts"])), {
        name: "Mira",
        mood: "calm",
      });
    },
  },
  {
    name: "default custom fields create own data properties for every accepted name, including __proto__ (#10266)",
    run() {
      const created = addDefaultCustomFields({}, ["__proto__", "Goal"]);
      assert.equal(Object.hasOwn(created, "__proto__"), true);
      assert.equal(created["__proto__"], "");
      assert.equal(created.Goal, "");
      assert.equal(Object.getPrototypeOf(created), Object.prototype);

      const existing = JSON.parse('{"__proto__": "kept"}') as Record<string, unknown>;
      const preserved = addDefaultCustomFields(existing, ["__proto__", "Goal"]);
      assert.equal(Object.hasOwn(preserved, "__proto__"), true);
      assert.equal(preserved["__proto__"], "kept");
      assert.equal(preserved.Goal, "");
    },
  },
  {
    name: "a switched-off Persona Stats field leaves its previous output (#10479)",
    async run() {
      const previous = {
        status: "OLD_STATUS",
        stats: { updates: [{ name: "Energy", value: 40 }] },
        pools: { updates: [{ name: "HP", value: 70 }] },
        "agent-context": { status: "NESTED_OLD_STATUS", outfit: "Cloak" },
      };
      const filtered = omitPersonaStatsFieldsFromPreviousOutput(previous, ["status", "pools"]);
      assert.deepEqual(filtered, {
        stats: previous.stats,
        "agent-context": { outfit: "Cloak" },
      });
      assert.equal(previous.status, "OLD_STATUS", "the stored original keeps its fields");
      assert.equal(omitPersonaStatsFieldsFromPreviousOutput(previous, []), previous);
      // The root envelope is the bars' shorthand, so it goes with `stats` and stays while bars are on.
      const rootBars = {
        updates: [{ name: "Energy", value: 40 }],
        removed: ["Mana"],
        stats: { updates: [{ name: "Energy", value: 40 }], removed: ["Mana"] },
        outfit: "Cloak",
      };
      assert.deepEqual(omitPersonaStatsFieldsFromPreviousOutput(rootBars, ["stats"]), { outfit: "Cloak" });
      assert.equal(omitPersonaStatsFieldsFromPreviousOutput(rootBars, ["outfit"]).updates, rootBars.updates);
      assert.equal(rootBars.updates.length, 1, "the stored original keeps its envelope");

      const context = canaryContext();
      context.loadPreviousOutput = async () => ({ status: "PREV_STATUS", outfit: "PREV_OUTFIT" });
      const capture = makeCapturingProvider(`{}`);
      await executeAgent(
        makeRegressionAgentConfig({
          type: "persona-stats",
          name: "Persona Stats",
          promptTemplate: "Track the persona.",
          settings: {
            resultType: "persona_stats_update",
            personaFieldsOn: ["stats", "outfit"],
            contextSources: { previousOutput: true },
          },
        }) as any,
        context,
        capture.provider as any,
        "m",
      );
      const text = requestText(capture.calls);
      assert.match(text, /Previous Agent Output[\s\S]*PREV_OUTFIT/u);
      assert.doesNotMatch(text, /PREV_STATUS/u, "switched-off Status left previous output");
    },
  },
  {
    name: "a Character Tracker field switched off leaves every agent-facing copy of the tracker state (#10266)",
    async run() {
      const context = canaryContext();
      context.loadPreviousOutput = async () => ({
        presentCharacters: [{ name: "Mira", mood: "PREV_MOOD", outfit: "PREV_OUTFIT", thoughts: "PREV_THOUGHT" }],
      });
      omitCharacterTrackerFieldsFromAgentContext(context, ["mood", "outfit", "thoughts"]);
      const capture = makeCapturingProvider(`{}`);
      const trackerWithPrevious = makeRegressionAgentConfig({
        type: "character-tracker",
        name: "Character Tracker",
        promptTemplate: "Track characters.",
        settings: {
          resultType: "character_tracker_update",
          contextSources: { trackerData: true, previousOutput: true },
        },
      });
      await executeAgent(trackerWithPrevious as any, context, capture.provider as any, "m");
      const text = requestText(capture.calls);
      assert.match(text, /<current_game_state>[\s\S]*Mira/u);
      assert.match(text, /<character_tracker_history>[\s\S]*Old Tobin/u);
      assert.match(text, /Previous Agent Output[\s\S]*Mira/u);
      assert.doesNotMatch(text, /CHARACTER_VALUE/u, "outfit left the current state and the committed history");
      assert.doesNotMatch(text, /grumpy/u, "mood left the Character Tracker history");
      assert.doesNotMatch(text, /PREV_MOOD|PREV_OUTFIT|PREV_THOUGHT/u, "disabled fields left previous tracker output");

      // Direct executeAgent callers without omitCharacterTrackerFieldsFromAgentContext also filter previous output.
      const directCapture = makeCapturingProvider(`{}`);
      const directContext = canaryContext();
      directContext.loadPreviousOutput = async () => ({
        presentCharacters: { updates: [{ name: "Mira", mood: "calm", thoughts: "DIRECT_PREV_THOUGHT" }] },
      });
      await executeAgent(
        makeRegressionAgentConfig({
          type: "character-tracker",
          name: "Character Tracker",
          promptTemplate: "Track characters.",
          settings: {
            resultType: "character_tracker_update",
            characterFieldsOff: ["thoughts"],
            contextSources: { previousOutput: true },
          },
        }) as any,
        directContext,
        directCapture.provider as any,
        "m",
      );
      const directText = requestText(directCapture.calls);
      assert.match(directText, /Previous Agent Output[\s\S]*Mira/u);
      assert.doesNotMatch(directText, /DIRECT_PREV_THOUGHT/u);

      // Root incremental updates and structured `agent-context` / `agentContext` also drop disabled fields without mutating originals.
      const rootIncremental = {
        updates: [{ name: "Mira", mood: "calm", thoughts: "ROOT_UPDATE_THOUGHT" }],
        removed: ["Old Tobin"],
      };
      const filteredRoot = omitCharacterTrackerFieldsFromPreviousOutput(rootIncremental, ["thoughts"]) as Record<
        string,
        unknown
      >;
      assert.deepEqual(filteredRoot, { updates: [{ name: "Mira", mood: "calm" }], removed: ["Old Tobin"] });
      assert.equal(rootIncremental.updates[0]!.thoughts, "ROOT_UPDATE_THOUGHT", "original root update stays untouched");

      const withContinuation = {
        "agent-context": {
          presentCharacters: [{ name: "Mira", mood: "wary", thoughts: "CONT_THOUGHT" }],
          note: "keep unrelated continuation",
        },
      };
      const filteredContinuation = omitCharacterTrackerFieldsFromPreviousOutput(withContinuation, ["thoughts"]);
      assert.deepEqual(filteredContinuation, {
        "agent-context": {
          presentCharacters: [{ name: "Mira", mood: "wary" }],
          note: "keep unrelated continuation",
        },
      });
      assert.equal(
        withContinuation["agent-context"].presentCharacters[0]!.thoughts,
        "CONT_THOUGHT",
        "original continuation stays untouched",
      );

      const continuationCapture = makeCapturingProvider(`{}`);
      const continuationContext = canaryContext();
      continuationContext.loadPreviousOutput = async () => withContinuation;
      omitCharacterTrackerFieldsFromAgentContext(continuationContext, ["thoughts"]);
      await executeAgent(trackerWithPrevious as any, continuationContext, continuationCapture.provider as any, "m");
      const continuationText = requestText(continuationCapture.calls);
      assert.match(continuationText, /keep unrelated continuation/u);
      assert.doesNotMatch(continuationText, /CONT_THOUGHT/u);

      // A custom character_tracker_update agent still filters its previous output via context.characterTrackerFieldsOff,
      // while a non-tracker custom agent keeps its own `agent-context.updates[].thoughts` intact.
      const customTrackerCapture = makeCapturingProvider(`{}`);
      await executeAgent(
        makeRegressionAgentConfig({
          type: "custom-char-tracker",
          name: "Custom Char Tracker",
          promptTemplate: "Track characters.",
          settings: {
            resultType: "character_tracker_update",
            contextSources: { previousOutput: true },
          },
        }) as any,
        continuationContext,
        customTrackerCapture.provider as any,
        "m",
      );
      assert.doesNotMatch(requestText(customTrackerCapture.calls), /CONT_THOUGHT/u);

      const nonTrackerCapture = makeCapturingProvider(`{}`);
      const nonTrackerContext = canaryContext();
      nonTrackerContext.loadPreviousOutput = async () => ({
        "agent-context": { updates: [{ id: "task-1", thoughts: "reason to retain" }] },
      });
      omitCharacterTrackerFieldsFromAgentContext(nonTrackerContext, ["thoughts"]);
      await executeAgent(
        makeRegressionAgentConfig({
          type: "custom-planner",
          name: "Custom Planner",
          promptTemplate: "Plan next beat.",
          settings: {
            resultType: "context_injection",
            contextSources: { previousOutput: true },
          },
        }) as any,
        nonTrackerContext,
        nonTrackerCapture.provider as any,
        "m",
      );
      assert.match(
        requestText(nonTrackerCapture.calls),
        /reason to retain/u,
        "non-tracker custom agent previous output keeps its own thoughts key",
      );

      const untouched = canaryContext();
      const { gameState, recentMessages, characterTrackerHistory } = untouched;
      omitCharacterTrackerFieldsFromAgentContext(untouched, []);
      assert.equal(untouched.gameState, gameState);
      assert.equal(untouched.recentMessages, recentMessages);
      assert.equal(untouched.characterTrackerHistory, characterTrackerHistory);
    },
  },
  {
    name: "a switched-off field leaves the combat mood line, the memory ranking hint and the tools' tracker state (#10266)",
    async run() {
      const row = {
        presentCharacters: JSON.stringify([
          { characterId: "npc-mira", name: "Mira", mood: "OFF_MOOD", action: "waits", customFields: { Bond: "ally" } },
        ]),
        hiddenTrackerFields: null,
      };
      const storage = { getLatest: async () => row } as any;
      assert.match(await buildGameStateContext(storage, "chat", "Ana", null), /Mira \(OFF_MOOD\): waits/u);
      const combat = await buildGameStateContext(storage, "chat", "Ana", null, ["mood"]);
      assert.match(combat, /Mira \(\): waits/u);
      assert.doesNotMatch(combat, /OFF_MOOD/u);

      assert.equal(trackerRankingHint({ individual: false }, row, [], []), "OFF_MOOD ally");
      assert.equal(trackerRankingHint({ individual: false }, row, [], ["mood"]), "ally");

      const context = canaryContext();
      omitCharacterTrackerFieldsFromAgentContext(context, ["outfit"]);
      const tools = await resolveAgentGenerationTools({
        requestBody: {},
        chatId: "chat",
        chatMetadata: {},
        chats: {} as any,
        agentsStore: {} as any,
        customToolsStore: { listEnabled: async () => [] } as any,
        lorebooksStore: {} as any,
        resolvedAgents: [],
        enabledConfigs: [],
        promptCharacterIds: [],
        personaId: null,
        activeLorebookIds: [],
        excludedLorebookIds: [],
        excludedSourceAgentIds: [],
        gameSpotifyMusicEnabled: false,
        agentContext: context,
        emitMetadataPatch: () => {},
      });
      const toolState = JSON.stringify(tools.baseToolExecutionContext.hiddenContext?.gameState);
      assert.match(toolState, /"name":"Mira"/u);
      assert.doesNotMatch(toolState, /CHARACTER_VALUE/u, "a custom tool does not get the switched-off outfit");
    },
  },
  {
    name: "the field settings save only what differs from every field on and no default custom fields (#10266)",
    run() {
      assert.deepEqual(serializeCharacterTrackerFieldSettings({ fieldsOff: [], defaultCustomFields: "\n  \n" }), {});
      assert.deepEqual(
        serializeCharacterTrackerFieldSettings({
          fieldsOff: ["stats", "thoughts", "position"],
          defaultCustomFields: " Goal \nRelationship\ngoal\nMood\n Name \n",
        }),
        { characterFieldsOff: ["thoughts", "stats"], defaultCustomFields: ["Goal", "Relationship"] },
      );
      assert.deepEqual(resolveCharacterTrackerFieldSettings(undefined), { fieldsOff: [], defaultCustomFields: [] });
    },
  },
  {
    name: "Persona Stats fields: status and bars by default, opt-ins saved as the fields on, custom names normalized (#10479)",
    run() {
      assert.deepEqual(resolvePersonaStatsFieldSettings(undefined), {
        fieldsOn: ["status", "stats"],
        fieldsOff: ["pools", "outfit", "customFields"],
        customFields: [],
      });
      assert.deepEqual(serializePersonaStatsFieldSettings({ fieldsOn: ["stats", "status"], customFields: "" }), {});
      const saved = serializePersonaStatsFieldSettings({
        fieldsOn: ["pools", "status", "mood"],
        customFields: " Reputation \nGoal\ngoal\nOutfit\n CustomFields \nName\n",
      });
      assert.deepEqual(saved, { personaFieldsOn: ["status", "pools"], personaCustomFields: ["Reputation", "Goal"] });
      assert.deepEqual(resolvePersonaStatsFieldSettings(saved), {
        fieldsOn: ["status", "pools"],
        fieldsOff: ["stats", "outfit", "customFields"],
        customFields: ["Reputation", "Goal"],
      });
      assert.deepEqual(
        resolvePersonaStatsFieldSettings({ personaFieldsOn: [] }).fieldsOn,
        [],
        "every field off is a saved choice, not the default",
      );
    },
  },
  {
    name: "Persona Stats leaves its switched-off fields' schema entries out of the prompt; today's prompt is unchanged by default (#10479)",
    run() {
      const schema = [
        "Schema:",
        "{",
        '  "stats": { "updates": [{ "name": "exact existing bar name", "value": 43 }] },',
        '  "pools": { "updates": [{ "name": "exact existing pool name", "value": 120 }] },',
        '  "outfit": "string — what the persona wears now",',
        '  "customFields": { "exact existing field name": "string value" },',
        '  "status": "Short current activity or condition",',
        '  "reasoning": "One sentence explaining the changes"',
        "}",
      ].join("\n");
      const promptWith = (settings: Record<string, unknown>) =>
        effectiveAgentPromptTemplate({
          type: "persona-stats",
          promptTemplate: schema,
          settings: { resultType: "persona_stats_update", ...settings },
        });

      const byDefault = promptWith({});
      assert.match(byDefault, /"stats": \{ "updates"/u);
      assert.match(byDefault, /"status": "Short current activity or condition",/u);
      assert.doesNotMatch(byDefault, /"pools"|"outfit"|"customFields"/u, "opt-in fields are off by default");

      const allOn = promptWith({ personaFieldsOn: ["status", "stats", "pools", "outfit", "customFields"] });
      assert.equal(allOn, schema, "with every field on the template is sent as written");

      const noStatus = promptWith({ personaFieldsOn: ["stats", "pools"] });
      assert.doesNotMatch(noStatus, /"status"|"outfit"|"customFields"/u);
      assert.match(noStatus, /"pools": \{ "updates"/u);
      assert.match(noStatus, /"reasoning": "One sentence explaining the changes"\n\}$/u, "the reasoning line stays");

      const todaysPackage = [
        "Schema:",
        "{",
        '  "stats": { "updates": [{ "name": "exact existing bar name", "value": 43 }] },',
        '  "status": "Short current activity or condition",',
        '  "reasoning": "One sentence explaining the changes"',
        "}",
      ].join("\n");
      assert.equal(
        effectiveAgentPromptTemplate({
          type: "persona-stats",
          promptTemplate: todaysPackage,
          settings: { resultType: "persona_stats_update" },
        }),
        todaysPackage,
        "an installed Persona Stats 1.1.0 prompt is unchanged with the default fields",
      );
    },
  },
  {
    name: "Persona pools count as live only once the chat snapshot holds its own pool list (#10479)",
    run: () => {
      // No snapshot or no saved list yet: the narrator keeps the card's pool values.
      assert.equal(snapshotHasPersonaPools(null), false);
      assert.equal(snapshotHasPersonaPools({}), false);
      assert.equal(snapshotHasPersonaPools({ personaPools: null }), false);
      assert.equal(snapshotHasPersonaPools({ personaPools: "null" }), false);
      assert.equal(snapshotHasPersonaPools({ personaPools: "{not json" }), false);
      // A saved list, even an empty one the user cleared, belongs to the chat (stored as JSON text or parsed).
      assert.equal(snapshotHasPersonaPools({ personaPools: "[]" }), true);
      assert.equal(snapshotHasPersonaPools({ personaPools: '[{"name":"MP","value":120,"max":350}]' }), true);
      assert.equal(snapshotHasPersonaPools({ personaPools: [{ name: "MP", value: 120, max: 350 }] }), true);
    },
  },
  {
    name: "a custom agent of a tracker result type stands in for that tracker, for display (#11762)",
    run: async () => {
      const builtInPersonaFields = resolvePersonaStatsFieldSettings({ personaFieldsOn: ["status"] });
      const agent = (type: string, resultType: string, settings: Record<string, unknown> = {}) => ({
        type,
        settings: JSON.stringify({ resultType, customCapabilities: { edit_trackers: true }, ...settings }),
      });
      const shown = (
        configuredAgents: Array<{ type: string; settings?: unknown }>,
        overrides: Partial<Parameters<typeof resolveShownTrackers>[0]> = {},
      ) =>
        resolveShownTrackers({
          chatMode: "roleplay",
          activeAgentIds: configuredAgents.map((entry) => entry.type),
          configuredAgents,
          agentImportsEnabled: true,
          personaFieldSettings: builtInPersonaFields,
          ...overrides,
        });

      for (const [resultType, tracker] of [
        ["game_state_update", "world-state"],
        ["character_tracker_update", "character-tracker"],
        ["persona_stats_update", "persona-stats"],
        ["inventory_tracker_update", "inventory-tracker"],
        ["custom_tracker_update", "custom-tracker"],
      ] as const) {
        const own = agent("own", resultType);
        const result = shown([own]);
        assert.deepEqual(result.activeAgentIds, ["own", tracker], resultType);
        assert.deepEqual(result.customAgentTrackers, [tracker], resultType);
        // The trackers themselves cannot be on in these modes, so nothing changes there.
        for (const chatMode of ["conversation", "game"] as const)
          assert.deepEqual(shown([own], { chatMode }).activeAgentIds, ["own"], `${resultType} in ${chatMode}`);
      }

      // Agents that do not count leave the chat's list and the Persona Stats settings as they are.
      const unchanged = { customAgentTrackers: [], personaFieldSettings: builtInPersonaFields };
      const deny = { customCapabilities: {}, customAgentPermissionsExplicit: true };
      for (const [why, result, activeAgentIds] of [
        ["another result type", shown([agent("own", "context_injection")]), ["own"]],
        ["no Edit trackers", shown([agent("own", "persona_stats_update", deny)]), ["own"]],
        ["not on in the chat", shown([agent("own", "persona_stats_update")], { activeAgentIds: ["other"] }), ["other"]],
        ["removed", shown([agent("own", "persona_stats_update", { deletedFromLibrary: true })]), ["own"]],
        // The Combat agent returns game_state_update as well; only custom agents count.
        ["a downloadable agent", shown([agent("combat", "game_state_update")]), ["combat"]],
        [
          "an imported agent while imports are off",
          shown([agent("own", "persona_stats_update", { customAgentImportSource: "file" })], {
            agentImportsEnabled: false,
          }),
          ["own"],
        ],
      ] as const)
        assert.deepEqual(result, { activeAgentIds, ...unchanged }, why);
      assert.deepEqual(
        shown([agent("own", "custom_tracker_update", { customAgentImportSource: "file" })]).customAgentTrackers,
        ["custom-tracker"],
        "an imported agent counts while imports are on",
      );
      assert.deepEqual(
        shown([{ type: "own", settings: { resultType: "custom_tracker_update" } }]).customAgentTrackers,
        ["custom-tracker"],
        "an agent saved before permissions were explicit has the one its result type needs, as when it runs",
      );

      // Persona fields: the Persona Stats agent decides while it is on, else the custom agents' own switches do.
      const outfits = agent("outfits", "persona_stats_update", { personaFieldsOn: ["outfit"] });
      const pools = agent("pools", "persona_stats_update", {
        personaFieldsOn: ["pools", "customFields"],
        personaCustomFields: ["Title"],
      });
      assert.deepEqual(shown([outfits]).personaFieldSettings.fieldsOn, ["outfit"]);
      assert.deepEqual(shown([agent("plain", "persona_stats_update")]).personaFieldSettings.fieldsOn, [
        "status",
        "stats",
      ]);
      const both = shown([outfits, pools]).personaFieldSettings;
      assert.deepEqual([both.fieldsOn, both.customFields], [["pools", "outfit", "customFields"], ["Title"]]);
      assert.equal(
        shown([outfits], { activeAgentIds: ["persona-stats", "outfits"] }).personaFieldSettings,
        builtInPersonaFields,
      );
      // The prompt leaves the card's pools out where the section shows the live ones, as with Persona Stats on.
      const livePools = await resolveLivePromptPools({
        agentsEnabled: true,
        characterFieldsOff: [],
        readSnapshot: () => ({ personaPools: [{ name: "MP", value: 1, max: 2 }] }),
        ...shown([pools]),
      });
      assert.equal(livePools.personaPoolsLive, true);
    },
  },
];

await runNamedCases(cases);
