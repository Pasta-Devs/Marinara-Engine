import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("tracker-sections");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { forwardPromptPreview } = await import("../../../packages/server/src/routes/generate/prompt-preview.js");
const { peekChatPrompt } = await import("../../../packages/server/src/services/prompt/peek-prompt.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { characterDataSchema, replaceBuiltInAgentDefinitions } = await import("../../../packages/shared/dist/index.js");
const trackerTypes = [
  "world-state",
  "character-tracker",
  "persona-stats",
  "quest",
  "custom-tracker",
  "inventory-tracker",
  "beholder",
];
replaceBuiltInAgentDefinitions(
  trackerTypes.map((id) => ({
    id,
    name: id,
    description: "Synthetic tracker",
    phase: "post_processing",
    enabledByDefault: false,
    category: "tracker",
    defaultTools: [],
    defaultPromptTemplate: "Return JSON.",
  })),
);
let received = "";
// A custom agent's requests carry this marker, so they get its reply instead of the story's.
const OWN_AGENT_MARKER = "OWN_AGENT_PROMPT";
let ownAgentReply: Record<string, unknown> = {};
let ownAgentRequest = "";
const provider = await startFakeProvider((_req, res, raw) => {
  const body = JSON.parse(raw);
  const prompt = body.messages
    .map((message: { content: unknown }) =>
      typeof message.content === "string" ? message.content : JSON.stringify(message.content),
    )
    .join("\n");
  const forOwnAgent = prompt.includes(OWN_AGENT_MARKER);
  if (forOwnAgent) ownAgentRequest = prompt;
  else received = prompt;
  const content = forOwnAgent ? JSON.stringify(ownAgentReply) : "The story continues.";
  writeEventStream(res, [
    { choices: [{ index: 0, delta: { content }, finish_reason: null }] },
    { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
    "[DONE]",
  ]);
});
const db = await getDB();
const chats = createChatsStorage(db);
const agents = createAgentsStorage(db);
const presets = createPromptsStorage(db);
const states = createGameStateStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Fixture",
    provider: "custom",
    model: "fixture",
    baseUrl: `${provider.origin}/v1`,
    apiKey: "fixture",
  });
  for (const type of trackerTypes)
    await agents.create({ type, name: type, phase: "post_processing", connectionId: connection.id });
  const beholder = await agents.getByType("beholder");
  assert.ok(beholder);
  for (const wrapFormat of ["xml", "markdown", "none"] as const) {
    const preset = await presets.create({ name: `Tracker positions ${wrapFormat}`, wrapFormat });
    assert.ok(preset);
    const group = await presets.createGroup({ presetId: preset.id, name: "Saved state" });
    assert.ok(group);
    await presets.createSection({ presetId: preset.id, identifier: "start", name: "Start", content: "SECTION_START" });
    const sections = [];
    for (const type of trackerTypes) {
      await presets.createSection({
        presetId: preset.id,
        identifier: `${type}-start`,
        name: `${type} start`,
        groupId: group.id,
        content: `TRACKER_START:${type}`,
      });
      const section = await presets.createSection({
        presetId: preset.id,
        identifier: type,
        name: type,
        isMarker: true,
        groupId: group.id,
        markerConfig: { type: "agent_data", agentType: type },
        content: `{{agent::${type}}}`,
      });
      assert.ok(section);
      sections.push(section);
      await presets.createSection({
        presetId: preset.id,
        identifier: `${type}-end`,
        name: `${type} end`,
        groupId: group.id,
        content: `TRACKER_END:${type}`,
      });
    }
    await presets.createSection({ presetId: preset.id, identifier: "end", name: "End", content: "SECTION_END" });
    await presets.createSection({
      presetId: preset.id,
      identifier: "history",
      name: "History",
      isMarker: true,
      markerConfig: { type: "chat_history" },
    });
    const chat = await chats.create({
      name: "Positions",
      mode: "roleplay",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: preset.id,
    });
    await chats.patchMetadata(chat.id, {
      enableAgents: true,
      activeAgentIds: trackerTypes,
      manualTrackers: true,
      gamePlayerNotes: "PLAYER_NOTE_SENTINEL",
    });
    const prior = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "Earlier story." });
    await agents.saveRun({
      agentConfigId: beholder.id,
      chatId: chat.id,
      messageId: prior.id,
      result: {
        type: "beholder",
        data: { characters: [{ name: "BEHOLDER_SENTINEL", body: { head: { bare: true } } }] },
        tokensUsed: 0,
        durationMs: 1,
        success: true,
        error: null,
      },
    });
    const snapshot = {
      chatId: chat.id,
      messageId: prior.id,
      swipeIndex: 0,
      date: null,
      time: null,
      location: "WORLD_SENTINEL",
      weather: null,
      temperature: null,
      presentCharacters: [{ name: "CHARACTER_SENTINEL" }],
      recentEvents: [],
      personaStats: [{ name: "PERSONA_SENTINEL", value: 3, max: 5 }],
      playerStats: {
        stats: [],
        attributes: null,
        skills: {},
        inventory: [],
        status: "",
        activeQuests: [{ id: "quest", name: "QUEST_SENTINEL", objectives: [] }],
        customTrackerFields: [{ name: "CUSTOM_SENTINEL", value: "clue" }],
        inventoryTrackerInventory: [{ name: "INVENTORY_SENTINEL", qty: 2 }],
      },
    };
    const stateId = await states.create(snapshot as Parameters<typeof states.create>[0]);
    await states.commit(stateId, chat.id);
    await chats.createMessage({ chatId: chat.id, role: "user", content: "HISTORY_SENTINEL" });
    const sentinels = [
      "WORLD_SENTINEL",
      "CHARACTER_SENTINEL",
      "PERSONA_SENTINEL",
      "QUEST_SENTINEL",
      "CUSTOM_SENTINEL",
      "INVENTORY_SENTINEL",
      "BEHOLDER_SENTINEL",
    ];
    const verify = (prompt: string, positions = sentinels.map(() => "section")) => {
      assert.ok(!prompt.includes("__MARINARA_RUNTIME_AGENT_SECTION__"));
      if (wrapFormat !== "none") {
        const physicalState = wrapFormat === "xml" ? "<physical_state>" : "## Physical State";
        assert.equal(prompt.split(physicalState).length - 1, 1, "Beholder retains its Physical State wrapper");
      }
      for (const [index, sentinel] of sentinels.entries()) {
        assert.equal(
          prompt.split(sentinel).length - 1,
          positions[index] === "absent" ? 0 : 1,
          `${wrapFormat}: ${sentinel} occurs once`,
        );
        if (positions[index] === "absent") continue;
        assert.ok(prompt.indexOf(sentinel) > prompt.indexOf("SECTION_START"));
        assert.equal(
          prompt.indexOf(sentinel) < prompt.indexOf("SECTION_END"),
          positions[index] === "section",
          `${sentinel} has its requested placement`,
        );
        if (positions[index] === "section") {
          const start = prompt.indexOf(`TRACKER_START:${trackerTypes[index]}`);
          const end = prompt.indexOf(`TRACKER_END:${trackerTypes[index]}`);
          assert.ok(
            start >= 0 && start < prompt.indexOf(sentinel) && prompt.indexOf(sentinel) < end,
            `${sentinel} belongs to its own tracker section`,
          );
        }
      }
      assert.equal(prompt.split("PLAYER_NOTE_SENTINEL").length - 1, 1, "Notes stay in shared context once");
    };
    const generate = async (extra = {}) => {
      const response = await app.inject({
        method: "POST",
        url: "/api/generate/",
        payload: { chatId: chat.id, ...extra },
      });
      assert.equal(response.statusCode, 200, response.body);
      assert.ok(!response.body.includes('"type":"error"'), response.body);
      return received;
    };
    const preview = async (extra = {}) => {
      const response = await app.inject({
        method: "POST",
        url: "/api/generate/dryRun",
        payload: { chatId: chat.id, returnPrompt: true, injectTrackers: true, ...extra },
      });
      assert.equal(response.statusCode, 200, response.body);
      return response
        .json()
        .prompt.messages.map((message: { content: string }) => message.content)
        .join("\n");
    };
    verify(await preview());
    verify(await generate());
    const target = (await chats.listMessages(chat.id)).filter((m) => m.role === "assistant").at(-1)!;
    const discardedId = await states.create({
      ...snapshot,
      messageId: target.id,
      location: "DISCARDED_WORLD",
    } as Parameters<typeof states.create>[0]);
    await states.commit(discardedId, chat.id);
    const regenerated = await generate({ regenerateMessageId: target.id });
    verify(regenerated);
    assert.ok(!regenerated.includes("DISCARDED_WORLD"), "Regeneration uses the previous turn's committed snapshot");
    verify(await preview({ regenerateMessageId: target.id }));
    // A disabled section, disabled group or missing marker must retain the fallback.
    await presets.updateSection(sections[0]!.id, { enabled: false });
    verify(
      await preview({ regenerateMessageId: target.id }),
      sentinels.map((_, i) => (i === 0 ? "fallback" : "section")),
    );
    await presets.updateSection(sections[4]!.id, { injectionPosition: "depth", injectionDepth: 1, groupId: null });
    const depthPreview = await preview({ regenerateMessageId: target.id });
    assert.ok(depthPreview.indexOf("CUSTOM_SENTINEL") > depthPreview.indexOf("SECTION_END"));
    assert.ok(depthPreview.indexOf("CUSTOM_SENTINEL") < depthPreview.indexOf("HISTORY_SENTINEL"));
    await presets.updateSection(sections[4]!.id, { injectionPosition: "ordered", groupId: group.id });
    await presets.updateGroup(group.id, { enabled: false });
    verify(
      await preview({ regenerateMessageId: target.id }),
      sentinels.map(() => "fallback"),
    );
    verify(
      await generate({ regenerateMessageId: target.id }),
      sentinels.map(() => "fallback"),
    );
    await presets.updateGroup(group.id, { enabled: true });
    await chats.patchMetadata(chat.id, { activeAgentIds: trackerTypes.slice(1) });
    verify(
      await preview({ regenerateMessageId: target.id }),
      sentinels.map((_, i) => (i === 0 ? "absent" : "section")),
    );
    await chats.patchMetadata(chat.id, { enableAgents: false });
    const disabled = await preview();
    for (const sentinel of [...sentinels, "PLAYER_NOTE_SENTINEL"]) assert.ok(!disabled.includes(sentinel));
  }

  // #11937: the range a persona's bar is in puts its effect on the bar's line, once and in the same words in a reply,
  // a regeneration, an impersonation and both previews, with or without a preset section.
  {
    // A card outside the chat that only the effect names.
    const stranger = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Stranger" }));
    assert.ok(stranger);
    const persona = await createCharactersStorage(db).createPersona({
      persona: {
        name: "Ylva",
        description: "",
        personaStats: {
          enabled: true,
          bars: [
            {
              name: "Fatigue",
              value: 10,
              max: 100,
              color: "#22c55e",
              direction: "high_bad",
              trackingNote: "TRACKING_NOTE of {{user}}",
              ranges: [
                { min: 0, max: 79, label: "Fine", effect: "INACTIVE_EFFECT" },
                {
                  min: 80,
                  max: 100,
                  label: "Exhausted",
                  effect: `{{user}} has {{random::ROLL_A::ROLL_B}} from {{${stranger.id}}}.`,
                },
              ],
            },
            { name: "Thermal Comfort", min: -100, value: 0, max: 100, color: "#22c55e" },
          ],
        },
      },
    });
    assert.ok(persona);
    const preset = await presets.create({ name: "Persona bars", wrapFormat: "none" });
    assert.ok(preset);
    const group = await presets.createGroup({ presetId: preset.id, name: "Saved state" });
    assert.ok(group);
    await presets.createSection({
      presetId: preset.id,
      identifier: "persona-stats",
      name: "Persona Stats",
      isMarker: true,
      groupId: group.id,
      markerConfig: { type: "agent_data", agentType: "persona-stats" },
      content: "{{agent::persona-stats}}",
    });
    await presets.createSection({
      presetId: preset.id,
      identifier: "history",
      name: "History",
      isMarker: true,
      markerConfig: { type: "chat_history" },
    });
    const chat = await chats.create({
      name: "Persona bars",
      mode: "roleplay",
      characterIds: [],
      personaId: persona.id,
      connectionId: connection.id,
      promptPresetId: preset.id,
    });
    await chats.patchMetadata(chat.id, {
      enableAgents: true,
      activeAgentIds: ["persona-stats", "quest"],
      manualTrackers: true,
    });
    const prior = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "Earlier story." });
    const rows = [
      { name: "fatigue", value: 88, max: 100, color: "#22c55e" },
      { name: "Thermal Comfort", value: -20, max: 100, color: "#22c55e" },
    ];
    await states.commit(
      await states.create({
        chatId: chat.id,
        messageId: prior.id,
        swipeIndex: 0,
        date: null,
        time: null,
        location: null,
        weather: null,
        temperature: null,
        presentCharacters: [],
        recentEvents: [],
        personaStats: rows,
        playerStats: null,
      } as Parameters<typeof states.create>[0]),
      chat.id,
    );
    await chats.createMessage({ chatId: chat.id, role: "user", content: "We walk on." });
    const post = async (path: string, extra: Record<string, unknown> = {}) => {
      received = "";
      const response = await app.inject({
        method: "POST",
        url: `/api/generate${path}`,
        payload: { chatId: chat.id, ...extra },
      });
      assert.equal(response.statusCode, 200, response.body);
      assert.ok(!response.body.includes('"type":"error"'), response.body);
      return path === "/dryRun"
        ? (response
            .json()
            .prompt.messages.map((message: { content: string }) => message.content)
            .join("\n") as string)
        : received;
    };
    const verify = (prompt: string, where: string) => {
      const lines = prompt.split("\n").filter((line) => /fatigue/iu.test(line));
      assert.equal(lines.length, 1, `${where} has the bar once`);
      assert.match(lines[0]!, /^- fatigue: 88\/100 \(Exhausted: Ylva has ROLL_[AB] from Stranger\.\)$/u, where);
      assert.ok(prompt.includes("\n- Thermal Comfort: -20 (-100 to 100)"), `${where} names both ends of a bar below 0`);
      assert.equal(prompt.match(/ROLL_/gu)?.length, 1, `${where} has the effect once`);
      assert.doesNotMatch(prompt, /INACTIVE_EFFECT|TRACKING_NOTE|high is bad/u, `${where} has only the active effect`);
      return lines[0]!;
    };
    const peek = async () =>
      (
        await peekChatPrompt(db, chats, chat.id, { current: true }, (chatId, options) =>
          forwardPromptPreview(app, { headers: {} } as never, { chatId, ...options }),
        )
      ).messages
        .map((message) => message.content)
        .join("\n");
    for (const enabled of [true, false]) {
      await presets.updateGroup(group.id, { enabled });
      const where = enabled ? "in the preset's section" : "in the shared context";
      verify(await post("/dryRun", { returnPrompt: true, injectTrackers: true }), `the dry run ${where}`);
      verify(await peek(), `Peek Prompt ${where}`);
      verify(await post("/", { impersonate: true }), `an impersonation ${where}`);
    }
    verify(await post("/"), "a reply");
    const reply = (await chats.listMessages(chat.id)).filter((message) => message.role === "assistant").at(-1)!;
    const rolls = new Set<string>();
    for (let swipe = 0; swipe < 40 && rolls.size < 2; swipe += 1) {
      rolls.add(verify(await post("/", { regenerateMessageId: reply.id }), "a regeneration"));
    }
    assert.equal(rolls.size, 2, "each generation resolves the effect's macros anew");
    const saved = await states.getByChatAndMessage(chat.id, prior.id, 0);
    assert.deepEqual(JSON.parse(String(saved?.personaStats)), rows, "the saved rows keep their number and shape");

    // The note and the bad end go to the Persona Stats agent alone, and the agents' own state has no effect.
    const agentPrompt = async (...agentTypes: string[]) => {
      const prompt = await post("/retry-agents", { agentTypes });
      assert.doesNotMatch(prompt, /ROLL_|INACTIVE_EFFECT/u, "agents read no effects");
      assert.match(prompt, /- Thermal Comfort \(min -100, max 100, color #22c55e\)/u);
      return prompt;
    };
    const own = await agentPrompt("persona-stats");
    assert.match(own, /- fatigue \(max 100, high is bad, color #22c55e\): TRACKING_NOTE of Ylva\n/u);
    assert.ok(own.includes('"name":"fatigue","value":88,"max":100,"color":"#22c55e"}'), own);
    assert.match(await agentPrompt("quest"), /- fatigue \(max 100, color #22c55e\)\n/u);
  }

  // #11762: a custom agent of a tracker result type alone, with no downloadable tracker installed. What it saves
  // shows where the matching tracker's data would.
  replaceBuiltInAgentDefinitions([]);
  const ownTrackers = [
    {
      tracker: "world-state",
      resultType: "game_state_update",
      reply: { location: "OWN_SAVED_VALUE" },
    },
    {
      tracker: "character-tracker",
      resultType: "character_tracker_update",
      reply: { presentCharacters: [{ name: "OWN_SAVED_VALUE", mood: "calm" }] },
    },
    {
      tracker: "persona-stats",
      resultType: "persona_stats_update",
      // Its own field switches decide, not the Persona Stats agent's: only the outfit is on.
      settings: { personaFieldsOn: ["outfit"] },
      reply: { status: "SWITCHED_OFF_STATUS", outfit: "OWN_SAVED_VALUE" },
    },
    {
      tracker: "inventory-tracker",
      resultType: "inventory_tracker_update",
      reply: { inventory: [{ name: "OWN_SAVED_VALUE" }] },
    },
    {
      tracker: "custom-tracker",
      resultType: "custom_tracker_update",
      reply: { fields: [{ name: "Goal", value: "OWN_SAVED_VALUE" }] },
    },
  ];
  const ownPreset = await presets.create({ name: "Custom agents' data", wrapFormat: "xml" });
  assert.ok(ownPreset);
  const ownGroup = await presets.createGroup({ presetId: ownPreset.id, name: "Saved state" });
  assert.ok(ownGroup);
  for (const { tracker } of ownTrackers) {
    await presets.createSection({
      presetId: ownPreset.id,
      identifier: tracker,
      name: tracker,
      isMarker: true,
      groupId: ownGroup.id,
      markerConfig: { type: "agent_data", agentType: tracker },
      content: `{{agent::${tracker}}}`,
    });
  }
  await presets.createSection({ presetId: ownPreset.id, identifier: "end", name: "End", content: "SECTION_END" });
  await presets.createSection({
    presetId: ownPreset.id,
    identifier: "history",
    name: "History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  for (const { tracker, resultType, reply, settings } of ownTrackers) {
    const createOwnAgent = (type: string, capabilities: Record<string, boolean>) =>
      agents.create({
        type,
        name: type,
        phase: "post_processing",
        connectionId: connection.id,
        promptTemplate: `${OWN_AGENT_MARKER} Saved before: [{{agent::${tracker}}}]. Return JSON.`,
        settings: {
          ...settings,
          resultType,
          customCapabilities: capabilities,
          customAgentPermissionsExplicit: true,
        },
      });
    const own = await createOwnAgent(`own-${tracker}`, { edit_trackers: true });
    const powerless = await createOwnAgent(`powerless-${tracker}`, {});
    assert.ok(own && powerless);
    const chat = await chats.create({
      name: `Own ${tracker}`,
      mode: "roleplay",
      characterIds: [],
      connectionId: connection.id,
      promptPresetId: ownPreset.id,
    });
    await chats.patchMetadata(chat.id, { enableAgents: true, activeAgentIds: [own.type] });
    await chats.createMessage({ chatId: chat.id, role: "user", content: "The first turn." });
    const post = async (path: string, payload: Record<string, unknown>) => {
      const response = await app.inject({ method: "POST", url: `/api/generate${path}`, payload });
      assert.equal(response.statusCode, 200, response.body);
      assert.ok(!response.body.includes('"type":"error"'), response.body);
      return response;
    };
    const preview = async () =>
      (await post("/dryRun", { chatId: chat.id, returnPrompt: true, injectTrackers: true }))
        .json()
        .prompt.messages.map((message: { content: string }) => message.content)
        .join("\n") as string;
    const peek = async () =>
      // Peek Prompt shows the assembly a send uses, through the dry run.
      (
        await peekChatPrompt(db, chats, chat.id, { current: true }, (chatId, options) =>
          forwardPromptPreview(app, { headers: {} } as never, { chatId, ...options }),
        )
      ).messages
        .map((message) => message.content)
        .join("\n");
    const count = (text: string) => text.split("OWN_SAVED_VALUE").length - 1;

    ownAgentReply = reply;
    await post("/", { chatId: chat.id });
    assert.equal(count(received), 0, `${tracker}: nothing is saved before the first reply`);
    const saved = await states.getLatest(chat.id);
    assert.ok(JSON.stringify(saved).includes("OWN_SAVED_VALUE"), `${tracker}: the agent's result is saved`);

    await chats.createMessage({ chatId: chat.id, role: "user", content: "The second turn." });
    await post("/", { chatId: chat.id });
    for (const [where, prompt] of [
      ["the main prompt", received],
      ["the prompt preview", await preview()],
    ] as const) {
      assert.equal(count(prompt), 1, `${tracker}: ${where} has what the custom agent saved, once`);
      assert.ok(
        prompt.indexOf("OWN_SAVED_VALUE") < prompt.indexOf("SECTION_END"),
        `${tracker}: ${where} has it in the preset's section`,
      );
      assert.ok(!prompt.includes("SWITCHED_OFF_STATUS"), `${tracker}: ${where} follows the agent's field switches`);
    }
    assert.equal(count(await peek()), 1, `${tracker}: Peek Prompt has it`);
    assert.match(ownAgentRequest, /Saved before: \[[^\]]*OWN_SAVED_VALUE/u, `${tracker}: {{agent::${tracker}}} has it`);
    ownAgentRequest = "";
    await post("/retry-agents", { chatId: chat.id, agentTypes: [own.type] });
    assert.match(ownAgentRequest, /Saved before: \[[^\]]*OWN_SAVED_VALUE/u, `${tracker}: a rerun reads it too`);

    // Without a section of its own the data joins the shared context after the history, as the tracker's would.
    await presets.updateGroup(ownGroup.id, { enabled: false });
    const fallback = await preview();
    assert.equal(count(fallback), 1, `${tracker}: the shared context has it`);
    assert.ok(fallback.indexOf("OWN_SAVED_VALUE") > fallback.indexOf("SECTION_END"));
    await presets.updateGroup(ownGroup.id, { enabled: true });

    await chats.patchMetadata(chat.id, { activeAgentIds: [powerless.type] });
    assert.equal(count(await preview()), 0, `${tracker}: an agent without Edit trackers shows nothing`);
    assert.equal(count(await peek()), 0);
    await chats.patchMetadata(chat.id, { activeAgentIds: [own.type], enableAgents: false });
    assert.equal(count(await preview()), 0, `${tracker}: nothing shows with agents off`);
    assert.equal(count(await peek()), 0);
  }
} finally {
  await provider.close();
  await app.close();
  await store.remove();
}
console.log(
  "Real requests and previews honor committed tracker sections, fallback placement, gating, regeneration and custom agents that stand in for a tracker.",
);
