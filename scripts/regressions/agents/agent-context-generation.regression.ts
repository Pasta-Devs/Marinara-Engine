import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("context-turn");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { agentRuns, gameCheckpoints, gameStateSnapshots } =
  await import("../../../packages/server/src/db/schema/index.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const {
  applyTrackerFieldLocksToGameStatePatch,
  CHAT_WARDROBE_METADATA_KEY,
  characterDataSchema,
  characterTrackerLockKey,
  replaceBuiltInAgentDefinitions,
  setChatWardrobePick,
  worldCustomFieldTrackerLockKey,
} = await import("../../../packages/shared/dist/index.js");
const { parseGameStateRow } = await import("../../../packages/server/src/routes/generate/generate-route-utils.js");
const { buildCommittedTrackerContextBlock } =
  await import("../../../packages/server/src/services/generation/committed-tracker-context.js");
const { registerCapabilityService } =
  await import("../../../packages/server/src/services/capability-packages/capability-service-registry.service.js");
const prompts: string[] = [];
const trackerPrompts: string[] = [];
const trackerRequests: Array<Array<{ role: string; content: string }>> = [];
const mainPrompts: string[] = [];
const refusedPrompts: string[] = [];
const agentQuestions: string[] = [];
let portraitRequests = 0;
let trackerOutputs: Record<string, unknown> = {};
/** The backfill cases answer each request by what it reads; null refuses it. */
let answerTrackers: ((prompt: string) => Promise<Record<string, unknown> | null>) | null = null;

const provider = await startFakeProvider(async (req, res, raw) => {
  const body = JSON.parse(raw);
  if (req.url?.endsWith("/systemone")) {
    const answers: Record<string, unknown> = {};
    for (const id of Object.keys(body.questions)) {
      agentQuestions.push(body.questions[id].instructions);
      answers[id] = { type: "noul", noul: 0.9 };
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ answers }));
    return;
  }
  if (req.url?.endsWith("/images/generations")) {
    portraitRequests++;
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: { message: "NO_PORTRAIT" } }));
    return;
  }
  const prompt = body.messages.map((message: { content: unknown }) => JSON.stringify(message.content)).join("\n");
  const isAgent = prompt.includes("CONTEXT_FIXTURE");
  if (isAgent) prompts.push(prompt);
  if (answerTrackers) {
    const answer = await answerTrackers(prompt);
    if (!answer) {
      refusedPrompts.push(prompt);
      res.writeHead(400, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "REFUSED" } }));
      return;
    }
    trackerOutputs = answer;
  }
  const trackerType = Object.keys(trackerOutputs).find((type) => prompt.includes(`TRACKER_FIXTURE_${type}`));
  if (trackerType) {
    trackerPrompts.push(prompt);
    trackerRequests.push(body.messages);
  }
  if (!isAgent && !trackerType) mainPrompts.push(prompt);
  const trackerOutput = prompt.includes("<agent_task ") ? trackerOutputs : trackerOutputs[trackerType ?? ""];
  const content = trackerType
    ? JSON.stringify(trackerOutput)
    : isAgent
      ? JSON.stringify({ text: "Public hint", "agent-context": `SECRET_${prompts.length}` })
      : "The story continues.";
  if (body.stream) {
    writeEventStream(res, [
      { choices: [{ index: 0, delta: { content }, finish_reason: null }] },
      { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
      "[DONE]",
    ]);
  } else {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
    );
  }
});
const db = await getDB();
const chats = createChatsStorage(db);
const agents = createAgentsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Local fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
  });
  // #11199: every template starts with the chat's variables. A write lives only inside that rendering.
  const variableProbe =
    'get=[{{getvar::difficulty}}] if=[{{#if var:difficulty == "hard"}}HARD{{else}}ELSE{{/if}}] ' +
    "{{setvar::difficulty::scratch}}local=[{{getvar::difficulty}}]";
  const readHard = "get=[hard] if=[HARD] local=[scratch]";
  const xmlProbe =
    '{{#if var:routeLabel == "A&B"}}MATCH{{else}}MISS{{/if}} [{{getvar::routeLabel}}] [{{routeLabel}}] ' +
    "{{setvar::copy::{{getvar::routeLabel}}}}[{{getvar::copy}}]";
  const storedVariables = async (id: string) => JSON.parse((await chats.getById(id))!.metadata).macroVariables;
  const agent = await agents.create({
    type: "custom-context-fixture",
    name: "Context fixture",
    phase: "pre_generation",
    connectionId: connection.id,
    promptTemplate: `CONTEXT_FIXTURE prior: {{agent::custom-context-fixture}} ${variableProbe} ${xmlProbe}`,
    settings: { resultType: "context_injection", contextSources: { previousOutput: true }, jsonContextOutput: true },
  });
  assert.ok(agent);
  const chat = await chats.create({
    name: "Context turn",
    mode: "roleplay",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(chat);
  await chats.patchMetadata(chat.id, {
    enableAgents: true,
    activeAgentIds: [agent.type],
    macroVariables: { difficulty: "hard", routeLabel: "A&B" },
  });
  const generate = async (regenerateMessageId?: string) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, regenerateMessageId },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.ok(!response.body.includes('"type":"error"'), response.body);
  };
  await chats.createMessage({ chatId: chat.id, role: "user", content: "Begin." });
  await generate();
  assert.equal(prompts.length, 1);
  assert.ok(prompts[0]!.includes(readHard), prompts[0]);
  assert.ok(prompts[0]!.includes("MATCH [A&amp;B] [A&amp;B] [A&amp;B]"), prompts[0]);
  assert.deepEqual(await storedVariables(chat.id), { difficulty: "hard", routeLabel: "A&B" });
  const first = (await chats.listMessages(chat.id)).find((message) => message.role === "assistant");
  assert.ok(first);
  const runs = await agents.listCustomRunsForChat(chat.id);
  assert.equal(
    runs[0]?.messageId,
    first.id,
    "Successful pre-generation context belongs to the assistant turn, not its user prompt",
  );
  await chats.createMessage({ chatId: chat.id, role: "user", content: "Continue." });
  await generate();
  const second = (await chats.listMessages(chat.id)).filter((message) => message.role === "assistant").at(-1);
  assert.ok(second);
  assert.ok(prompts[1]?.includes("SECRET_1"));
  await generate(second.id);
  assert.equal(prompts.length, 2, "Preserve the existing cached pre-generation behavior on regeneration");
  assert.equal(
    ((await agents.getPreviousOutput(agent.id, chat.id)) as Record<string, unknown>)["agent-context"],
    "SECRET_1",
    "An inactive assistant swipe must not supply private context",
  );
  await chats.setActiveSwipe(second.id, 0);
  assert.equal(
    ((await agents.getPreviousOutput(agent.id, chat.id)) as Record<string, unknown>)["agent-context"],
    "SECRET_2",
  );
  await chats.removeMessage(second.id);
  assert.equal(
    ((await agents.getPreviousOutput(agent.id, chat.id)) as Record<string, unknown>)["agent-context"],
    "SECRET_1",
  );
  await chats.createMessage({ chatId: chat.id, role: "user", content: "Continue after rewind." });
  await generate();
  assert.ok(prompts[2]?.includes("SECRET_1"));
  assert.ok(
    !prompts[2]?.includes("SECRET_2"),
    "The next iteration must not read the discarded turn's pre-generation context",
  );
  const summary = `SUMMARY_CONTEXT_SENTINEL ${"Earlier story details. ".repeat(1000)}`;
  for (const phase of ["pre_generation", "parallel"] as const) {
    await agents.update(agent.id, {
      phase,
      settings: {
        resultType: "context_injection",
        contextSize: 5,
        contextSources: { chatHistory: true, chatSummary: true },
        jsonContextOutput: true,
      },
    });
    for (const attachSummariesToAgents of [undefined, false, true]) {
      const summaryChat = await chats.create({
        name: `Summary policy ${phase} ${attachSummariesToAgents}`,
        mode: "roleplay",
        characterIds: [],
        connectionId: connection.id,
        promptPresetId: null,
      });
      await chats.patchMetadata(summaryChat.id, {
        enableAgents: true,
        activeAgentIds: [agent.type],
        summary,
        attachSummariesToAgents,
      });
      for (let index = 0; index < 7; index++) {
        await chats.createMessage({
          chatId: summaryChat.id,
          role: index % 2 === 0 ? "user" : "assistant",
          content: `SUMMARY_HISTORY_${index}`,
        });
      }
      const before = prompts.length;
      const response = await app.inject({
        method: "POST",
        url: "/api/generate/",
        payload: { chatId: summaryChat.id },
      });
      assert.equal(response.statusCode, 200, response.body);
      assert.ok(!response.body.includes('"type":"error"'), response.body);
      assert.equal(prompts.length, before + 1);
      const prompt = prompts.at(-1)!;
      assert.equal(prompt.includes("SUMMARY_CONTEXT_SENTINEL"), attachSummariesToAgents === true, phase);
      assert.ok(prompt.includes("SUMMARY_HISTORY_6"));
      assert.ok(!prompt.includes("SUMMARY_HISTORY_0"), "summary policy preserves the five-message limit");
      assert.ok(mainPrompts.at(-1)?.includes("SUMMARY_CONTEXT_SENTINEL"), "main generation keeps its summary");
      assert.equal(JSON.parse((await chats.getById(summaryChat.id))!.metadata).summary, summary);
    }
  }
  // The same real provider/route harness exercises ordinary batched tracking and manual retry.
  const trackerTypes = ["world-state", "character-tracker", "inventory-tracker", "custom-tracker"];
  const defineTrackers = (types: string[]) =>
    replaceBuiltInAgentDefinitions(
      types.map((type) => ({
        id: type,
        name: type,
        description: "Synthetic tracker",
        phase: "post_processing" as const,
        enabledByDefault: false,
        category: "tracker" as const,
        defaultTools: [],
        defaultPromptTemplate: `TRACKER_FIXTURE_${type} Return JSON.`,
      })),
    );
  defineTrackers(trackerTypes);
  for (const type of trackerTypes) {
    await agents.create({
      type,
      name: type,
      phase: "post_processing",
      connectionId: connection.id,
      promptTemplate: `TRACKER_FIXTURE_${type} ${variableProbe} Return JSON.`,
    });
  }
  const trackerChat = await chats.create({
    name: "Incremental tracker fixture",
    mode: "roleplay",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: null,
  });
  await chats.patchMetadata(trackerChat.id, {
    enableAgents: true,
    activeAgentIds: trackerTypes,
    summary,
    macroVariables: { difficulty: "hard" },
  });
  const priorMessage = await chats.createMessage({
    chatId: trackerChat.id,
    role: "assistant",
    content: "Two guards carry a rope and map.",
  });
  const stateStore = createGameStateStorage(db);
  const detailedRope = { name: "Rope", description: "Braided hemp", location: "Backpack" };
  const detailedCompass = { name: "Compass", description: "Points north", location: "Pouch" };
  const initialState = {
    chatId: trackerChat.id,
    messageId: priorMessage.id,
    swipeIndex: 0,
    date: null,
    time: null,
    location: "Lab",
    weather: "Clear",
    temperature: null,
    worldCustomFields: [
      { name: "Moon", value: "Full", icon: "moon" },
      { name: "Note", value: "Low", icon: "tag" },
      { name: "Locked", value: "kept", icon: "tag" },
    ],
    presentCharacters: [
      { characterId: "a", name: "Alice", mood: "calm", outfit: "coat" },
      { characterId: "b", name: "Bob", mood: "calm" },
    ],
    recentEvents: [],
    personaStats: null,
    playerStats: {
      stats: [],
      attributes: null,
      skills: {},
      inventory: [],
      activeQuests: [],
      status: "",
      inventoryTrackerInventory: [{ ...detailedRope, qty: 3 }, { name: "Map" }, detailedCompass],
      customTrackerFields: [
        { name: "Clue", value: "south" },
        { name: "Mood", value: "calm" },
        { name: "Luck", value: "5" },
      ],
    },
    fieldLocks: { [worldCustomFieldTrackerLockKey({ name: "Locked" }, "value", 2)]: true },
  };
  const priorStateId = await stateStore.create(initialState);
  const priorState = await stateStore.getById(priorStateId);
  assert.ok(priorState);
  await stateStore.commit(priorState.id, trackerChat.id);
  await chats.createMessage({
    chatId: trackerChat.id,
    role: "user",
    content: "Bob leaves; the rope is used and the map discarded.",
  });
  trackerOutputs = {
    "world-state": {
      weather: "Rain",
      worldCustomFields: { updates: [{ name: "Note", value: "High" }], removed: ["Moon", "Locked"] },
    },
    "character-tracker": { presentCharacters: { updates: [{ characterId: "a", mood: "alert" }], removed: ["b"] } },
    "inventory-tracker": { inventory: { updates: [{ name: "Rope", qty: 1, location: "Belt" }], removed: ["Map"] } },
    "custom-tracker": { updates: [{ name: "Clue", value: "north" }], removed: ["Mood"] },
  };
  const generated = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: trackerChat.id } });
  assert.equal(generated.statusCode, 200, generated.body);
  assert.ok(!generated.body.includes('"type":"error"'), generated.body);
  assert.ok(!trackerPrompts.at(-1)?.includes("SUMMARY_CONTEXT_SENTINEL"), "omitted setting excludes summaries");
  assert.ok(trackerPrompts.at(-1)?.includes(`TRACKER_FIXTURE_world-state ${readHard}`), trackerPrompts.at(-1));
  assert.ok(trackerPrompts.at(-1)?.includes(`TRACKER_FIXTURE_character-tracker ${readHard}`), trackerPrompts.at(-1));
  const target = (await chats.listMessages(trackerChat.id)).filter((message) => message.role === "assistant").at(-1)!;
  assert.notEqual(target.id, priorMessage.id);
  const readTarget = async () => {
    const row = await stateStore.getByChatAndMessage(trackerChat.id, target.id, 0);
    assert.ok(row);
    return parseGameStateRow(row as Record<string, unknown>);
  };
  const normalState = await readTarget();
  assert.deepEqual(
    normalState.presentCharacters.map(({ name, mood, outfit }) => ({ name, mood, outfit })),
    [{ name: "Alice", mood: "alert", outfit: "coat" }],
  );
  assert.deepEqual(normalState.playerStats?.inventoryTrackerInventory, [
    { ...detailedRope, location: "Belt" },
    detailedCompass,
  ]);
  const inventoryEvent = generated.body
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => JSON.parse(line.slice(6)))
    .find((event) => event.type === "game_state_patch" && event.data.playerStats?.inventoryTrackerInventory);
  assert.deepEqual(
    inventoryEvent?.data.playerStats.inventoryTrackerInventory,
    normalState.playerStats?.inventoryTrackerInventory,
  );
  assert.deepEqual(normalState.playerStats?.customTrackerFields, [
    { name: "Clue", value: "north" },
    { name: "Luck", value: "5" },
  ]);
  assert.deepEqual(
    normalState.worldCustomFields.map((field) => field.name),
    ["Note", "Locked"],
  );
  const worldEvent = generated.body
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => JSON.parse(line.slice(6)))
    .find((event) => event.type === "game_state_patch" && event.data.worldCustomFields);
  assert.ok(worldEvent, generated.body);
  assert.deepEqual(
    worldEvent.data.worldCustomFields.removed,
    ["Moon"],
    "the SSE patch excludes rejected locked removals",
  );
  assert.deepEqual(
    applyTrackerFieldLocksToGameStatePatch(worldEvent.data, parseGameStateRow(priorState as Record<string, unknown>))
      .worldCustomFields,
    normalState.worldCustomFields,
  );
  assert.deepEqual(
    applyTrackerFieldLocksToGameStatePatch(worldEvent.data, null).worldCustomFields,
    normalState.worldCustomFields,
  );
  trackerOutputs = {
    "world-state": { worldCustomFields: { removed: ["Note"] } },
    "character-tracker": { presentCharacters: { removed: ["a"] } },
    "inventory-tracker": { inventory: { removed: ["Rope"] } },
    "custom-tracker": { removed: ["Clue"] },
  };
  const retry = async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/retry-agents",
      payload: { chatId: trackerChat.id, agentTypes: trackerTypes, forMessageId: target.id },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.ok(!response.body.includes('"type":"error"'), response.body);
    return readTarget();
  };
  await chats.patchMetadata(trackerChat.id, { attachSummariesToAgents: false });
  const retried = await retry();
  assert.ok(trackerPrompts.at(-1)?.includes(`TRACKER_FIXTURE_world-state ${readHard}`), trackerPrompts.at(-1));
  assert.deepEqual(await storedVariables(trackerChat.id), { difficulty: "hard" });
  assert.ok(!trackerPrompts.at(-1)?.includes("SUMMARY_CONTEXT_SENTINEL"), "manual grouped retry excludes summaries");
  assert.deepEqual(retried.presentCharacters, []);
  assert.deepEqual(retried.playerStats?.inventoryTrackerInventory, [detailedCompass]);
  assert.deepEqual(retried.playerStats?.customTrackerFields, [{ name: "Luck", value: "5" }]);
  assert.deepEqual(
    retried.worldCustomFields.map((field) => field.name),
    ["Locked"],
  );
  trackerOutputs = {
    "world-state": { weather: "Sun" },
    "character-tracker": { presentCharacters: [{ characterId: "legacy", name: "Legacy", mood: "calm" }] },
    "inventory-tracker": { inventory: [{ name: "Lantern", description: "Oil lamp", location: "Pack" }] },
    "custom-tracker": { fields: [{ name: "Full", value: "legacy" }] },
  };
  await chats.patchMetadata(trackerChat.id, { attachSummariesToAgents: true });
  const legacy = await retry();
  assert.ok(trackerPrompts.at(-1)?.includes("SUMMARY_CONTEXT_SENTINEL"), "manual grouped retry restores summaries");
  assert.equal(legacy.weather, "Sun");
  assert.deepEqual(legacy.playerStats?.inventoryTrackerInventory, [
    { name: "Lantern", description: "Oil lamp", location: "Pack" },
  ]);
  assert.deepEqual(legacy.playerStats?.customTrackerFields, [{ name: "Full", value: "legacy" }]);
  assert.equal(legacy.presentCharacters[0]?.name, "Legacy");
  assert.ok(trackerPrompts.length >= 3);
  assert.ok(
    trackerPrompts.some((prompt) => prompt.includes("<agent_task ")),
    "normal trackers share the real batch path",
  );
  assert.deepEqual(
    parseGameStateRow((await stateStore.getById(priorState.id))! as Record<string, unknown>).playerStats,
    initialState.playerStats,
    "tracker writes must not change the preceding snapshot",
  );
  for (const prompt of trackerPrompts) assert.ok(prompt.includes("tracker_incremental_updates: supported"));
  await chats.patchMetadata(trackerChat.id, { attachSummariesToAgents: false });
  await chats.createMessage({ chatId: trackerChat.id, role: "user", content: "Continue without agent summaries." });
  const withoutSummaries = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: trackerChat.id },
  });
  assert.equal(withoutSummaries.statusCode, 200, withoutSummaries.body);
  assert.ok(!withoutSummaries.body.includes('"type":"error"'), withoutSummaries.body);
  assert.ok(trackerPrompts.at(-1)?.includes("<agent_task "), "off policy still uses grouped tracking");
  assert.ok(!trackerPrompts.at(-1)?.includes("SUMMARY_CONTEXT_SENTINEL"), "normal grouped tracking excludes summaries");
  assert.ok(
    mainPrompts.at(-1)?.includes("SUMMARY_CONTEXT_SENTINEL"),
    "main summary is independent of the agent toggle",
  );

  // #9426: a normal turn and the manual agent retry both send the Public Faces, not the cards.
  const characterStore = createCharactersStorage(db);
  const faceCharacter = await characterStore.create(
    characterDataSchema.parse({
      name: "Maren",
      description: "MAREN_PRIVATE_CARD",
      extensions: { publicFace: "MAREN_PUBLIC_FACE" },
    }),
  );
  const facePersona = await characterStore.createPersona({
    persona: { name: "Ilse", description: "ILSE_PRIVATE_CARD", publicFace: "ILSE_PUBLIC_FACE" },
  });
  assert.ok(faceCharacter && facePersona);
  const faceAgent = await agents.create({
    type: "custom-public-face-fixture",
    name: "Public Face fixture",
    phase: "post_processing",
    connectionId: connection.id,
    promptTemplate: `CONTEXT_FIXTURE public faces ${variableProbe}`,
    settings: {
      resultType: "context_injection",
      contextSources: { chatHistory: true, charactersPublicFace: true, personaPublicFace: true },
    },
  });
  assert.ok(faceAgent);
  // Character Activity agents run from their own routing context before the reply.
  const faceActivityAgent = await agents.create({
    type: "custom-public-face-activity-fixture",
    name: "Public Face activity fixture",
    phase: "pre_generation",
    connectionId: connection.id,
    promptTemplate: `CONTEXT_FIXTURE activity ${variableProbe}`,
    settings: {
      resultType: "character_activity_update",
      customCapabilities: { manage_chat_characters: true },
      contextSources: { chatHistory: true, charactersPublicFace: true, personaPublicFace: true },
    },
  });
  assert.ok(faceActivityAgent);
  const faceChat = await chats.create({
    name: "Public Face fixture",
    mode: "roleplay",
    characterIds: [faceCharacter.id],
    personaId: facePersona.id,
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(faceChat);
  await chats.patchMetadata(faceChat.id, {
    enableAgents: true,
    activeAgentIds: [faceAgent.type, faceActivityAgent.type],
    macroVariables: { difficulty: "hard" },
  });
  await chats.createMessage({ chatId: faceChat.id, role: "user", content: "Hello there." });
  const facePromptStart = prompts.length;
  const faceTurn = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: faceChat.id } });
  assert.equal(faceTurn.statusCode, 200, faceTurn.body);
  assert.ok(!faceTurn.body.includes('"type":"error"'), faceTurn.body);
  const faceReply = (await chats.listMessages(faceChat.id)).filter((message) => message.role === "assistant").at(-1);
  assert.ok(faceReply);
  // A later reply changed the difficulty. Retry the earlier one without rewinding the live chat.
  const later = await chats.createMessage({ chatId: faceChat.id, role: "assistant", content: "A quieter day." });
  await chats.updateMessageExtraForSwipe(later.id, 0, { macroVariableChanges: { difficulty: ["hard", "easy"] } });
  await chats.patchMetadata(faceChat.id, { macroVariables: { difficulty: "easy" } });
  const faceRetry = await app.inject({
    method: "POST",
    url: "/api/generate/retry-agents",
    payload: { chatId: faceChat.id, agentTypes: [faceAgent.type], forMessageId: faceReply.id },
  });
  assert.equal(faceRetry.statusCode, 200, faceRetry.body);
  assert.ok(!faceRetry.body.includes('"type":"error"'), faceRetry.body);
  const facePrompts = prompts.slice(facePromptStart);
  assert.deepEqual(await storedVariables(faceChat.id), { difficulty: "easy" });
  assert.equal(facePrompts.length, 3, "Character Activity and the agent on the turn, then the retry");
  assert.equal(facePrompts.filter((prompt) => prompt.includes("CONTEXT_FIXTURE activity")).length, 1);
  for (const prompt of facePrompts) {
    assert.ok(prompt.includes(readHard), prompt);
    assert.ok(prompt.includes("Public Face: MAREN_PUBLIC_FACE"), prompt);
    assert.ok(prompt.includes("Public Face: ILSE_PUBLIC_FACE"), prompt);
    assert.ok(!prompt.includes("MAREN_PRIVATE_CARD") && !prompt.includes("ILSE_PRIVATE_CARD"), prompt);
  }
  const retryBothPhases = async (forMessageId?: string) => {
    const retryStart = prompts.length;
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/retry-agents",
      payload: { chatId: faceChat.id, agentTypes: [faceActivityAgent.type, faceAgent.type], forMessageId },
    });
    assert.equal(response.statusCode, 200, response.body);
    const retryPrompts = prompts.slice(retryStart);
    const activity = retryPrompts.find((prompt) => prompt.includes("CONTEXT_FIXTURE activity"));
    const post = retryPrompts.find((prompt) => prompt.includes("CONTEXT_FIXTURE public faces"));
    assert.ok(activity && post, response.body);
    return { activity, post };
  };
  // Both ways of targeting the latest reply must exclude it and its variable change from the pre-generation prompt.
  for (const target of [later.id, undefined]) {
    const { activity, post } = await retryBothPhases(target);
    assert.ok(activity.includes(readHard), activity);
    assert.ok(activity.includes("Hello there."), activity);
    assert.ok(!activity.includes("A quieter day."), activity);
    assert.ok(post.includes("public faces get=[easy] if=[ELSE] local=[scratch]"), post);
    assert.ok(post.includes("A quieter day."), post);
    assert.deepEqual(await storedVariables(faceChat.id), { difficulty: "easy" });
  }
  const swipeStart = prompts.length;
  const swipe = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: faceChat.id, regenerateMessageId: later.id },
  });
  assert.equal(swipe.statusCode, 200, swipe.body);
  assert.ok(
    prompts.slice(swipeStart).some((prompt) => prompt.includes(`public faces ${readHard}`)),
    swipe.body,
  );
  assert.deepEqual(await storedVariables(faceChat.id), { difficulty: "hard" });

  // Rendering old messages again must not mask a later reply's undo record on the next retry.
  await chats.createMessage({
    chatId: faceChat.id,
    role: "user",
    content: "Try again. {{setvar::difficulty::history}}",
  });
  const earlier = await chats.createMessage({
    chatId: faceChat.id,
    role: "assistant",
    content: "Earlier [{{getvar::difficulty}}]. {{setvar::difficulty::history}}",
  });
  const newest = await chats.createMessage({ chatId: faceChat.id, role: "assistant", content: "Newest." });
  await chats.updateMessageExtraForSwipe(newest.id, 0, { macroVariableChanges: { difficulty: ["hard", "easy"] } });
  await chats.patchMetadata(faceChat.id, {
    macroVariables: { difficulty: "easy" },
    authorNotes: "{{setvar::retryNote::saved}}",
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    const historyRetry = await retryBothPhases(earlier.id);
    assert.ok(historyRetry.activity.includes(readHard), historyRetry.activity);
    assert.ok(historyRetry.post.includes(readHard), historyRetry.post);
    assert.ok(historyRetry.post.includes("Earlier [history]."), historyRetry.post);
    assert.deepEqual(await storedVariables(faceChat.id), { difficulty: "easy", retryNote: "saved" });
  }
  await chats.patchMetadata(faceChat.id, { macroVariables: { difficulty: "manual", retryNote: "saved" } });
  const manual = await retryBothPhases(earlier.id);
  assert.ok(manual.activity.includes("get=[manual] if=[ELSE]"), manual.activity);
  assert.ok(manual.post.includes("get=[manual] if=[ELSE]"), manual.post);
  assert.deepEqual(await storedVariables(faceChat.id), { difficulty: "manual", retryNote: "saved" });

  // The shortened pre-reply view is for rendering only. Its final history write differs
  // from the full context, and neither replay may replace a manual edit.
  await chats.createMessage({
    chatId: faceChat.id,
    role: "assistant",
    content: "Latest. {{setvar::difficulty::latest}}",
  });
  await retryBothPhases(undefined);
  assert.deepEqual(await storedVariables(faceChat.id), { difficulty: "manual", retryNote: "saved" });

  // Even live sources such as the Author's Note may only update a value that has not changed
  // since retry setup. A concurrent edit wins, while an unrelated write still lands.
  const { persistRetryMacroVariables } =
    await import("../../../packages/server/src/services/generation/agent-retry/retry-agent-context.js");
  await persistRetryMacroVariables(
    chats,
    faceChat.id,
    { difficulty: "easy", retryNote: "saved" },
    { difficulty: "stale", retryNote: "new" },
    new AbortController().signal,
  );
  assert.deepEqual(await storedVariables(faceChat.id), { difficulty: "manual", retryNote: "new" });

  // #9658: {{agent::TYPE}} in an agent's template inserts an active tracker's saved state, the text its preset
  // section gets: on a turn, the state from before the reply; on a retry, the state saved on that message.
  const macroTrackerTypes = [...trackerTypes, "beholder"];
  defineTrackers(macroTrackerTypes);
  const beholderConfig = await agents.create({
    type: "beholder",
    name: "Beholder",
    phase: "post_processing",
    connectionId: connection.id,
  });
  const macroReader = await agents.create({
    type: "custom-tracker-macro-reader",
    name: "Tracker macro reader",
    phase: "post_processing",
    connectionId: connection.id,
    promptTemplate:
      "CONTEXT_FIXTURE tracker macros WORLD=({{agent::world-state}}) CHARS=({{agent::character-tracker}}) BODY=({{agent::beholder}}) QUEST=({{agent::quest}})",
    settings: { resultType: "context_injection" },
  });
  assert.ok(beholderConfig && macroReader);
  const macroChat = await chats.create({
    name: "Tracker macros",
    mode: "roleplay",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(macroChat);
  // Trackers are manual here, so their saved state stays exactly as written below.
  await chats.patchMetadata(macroChat.id, {
    enableAgents: true,
    activeAgentIds: [...macroTrackerTypes, macroReader.type],
    manualTrackers: true,
  });
  const saveMacroState = async (messageId: string, label: string) => {
    const id = await stateStore.create({
      ...initialState,
      chatId: macroChat.id,
      messageId,
      location: `MACRO_LAB_${label}`,
      presentCharacters: [{ characterId: "a", name: `MACRO_ALICE_${label}`, mood: "calm" }],
      fieldLocks: {},
    });
    await stateStore.commit(id, macroChat.id);
    const beholderState = { characters: [{ name: `MACRO_BODY_${label}`, body: { head: { bare: true } } }] };
    await agents.saveRun({
      agentConfigId: beholderConfig.id,
      chatId: macroChat.id,
      messageId,
      result: { type: "beholder", data: beholderState, tokensUsed: 0, durationMs: 1, success: true, error: null },
    });
    const row = await stateStore.getById(id);
    const section = (type: string) =>
      buildCommittedTrackerContextBlock({
        chatEnableAgents: true,
        activeAgentIds: [type],
        latestGameState: row,
        beholderState,
        chatMetadata: {},
        wrapFormat: "xml",
      });
    return `WORLD=(${section("world-state")}) CHARS=(${section("character-tracker")}) BODY=(${section("beholder")}) QUEST=()`;
  };
  const macroPrior = await chats.createMessage({ chatId: macroChat.id, role: "assistant", content: "The lab hums." });
  const beforeReply = await saveMacroState(macroPrior.id, "BEFORE");
  assert.ok(beforeReply.includes("MACRO_LAB_BEFORE") && beforeReply.includes("MACRO_BODY_BEFORE"));
  await chats.createMessage({ chatId: macroChat.id, role: "user", content: "Look around." });
  const macroPromptStart = prompts.length;
  const macroTurn = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: macroChat.id } });
  assert.equal(macroTurn.statusCode, 200, macroTurn.body);
  assert.ok(!macroTurn.body.includes('"type":"error"'), macroTurn.body);
  const macroTurnPrompt = prompts.slice(macroPromptStart).find((prompt) => prompt.includes("tracker macros")) ?? "";
  assert.ok(macroTurnPrompt.includes(JSON.stringify(beforeReply).slice(1, -1)), macroTurnPrompt);
  const macroReply = (await chats.listMessages(macroChat.id)).filter((message) => message.role === "assistant").at(-1);
  assert.ok(macroReply && macroReply.id !== macroPrior.id);
  const onReply = await saveMacroState(macroReply.id, "AFTER");
  // A map that places the party elsewhere: retries read the location the turn would read.
  await chats.patchMetadata(macroChat.id, {
    activeAgentIds: [...macroTrackerTypes, macroReader.type, "hierarchical-maps"],
  });
  const removeProjection = registerCapabilityService("hierarchical-maps:projection", {
    resolveOwnerSpatialProjection: async () => ({ ownerMode: "roleplay", breadcrumb: [], description: "" }),
    formatOwnerSpatialBreadcrumb: () => "",
    projectGameSnapshotLocation: (snapshot: object | null) => snapshot && { ...snapshot, location: "MACRO_MAP_ROOM" },
  });
  const onMap = onReply.replace("MACRO_LAB_AFTER", "MACRO_MAP_ROOM");
  try {
    for (const forMessageId of [macroReply.id, undefined]) {
      const macroRetryStart = prompts.length;
      const macroRetry = await app.inject({
        method: "POST",
        url: "/api/generate/retry-agents",
        payload: { chatId: macroChat.id, agentTypes: [macroReader.type], forMessageId },
      });
      assert.equal(macroRetry.statusCode, 200, macroRetry.body);
      assert.ok(!macroRetry.body.includes('"type":"error"'), macroRetry.body);
      const macroRetryPrompt = prompts.slice(macroRetryStart).find((prompt) => prompt.includes("tracker macros")) ?? "";
      assert.ok(macroRetryPrompt.includes(JSON.stringify(onMap).slice(1, -1)), macroRetryPrompt);
    }
  } finally {
    removeProjection();
  }

  // #11940: the tracking notes of a persona card's fields resolve their macros on a turn and on a retry. They can name
  // a lorebook that nothing else does, and what they write stays inside them. A field's starting value is saved as
  // written, like a character card's.
  const noteBooks = createLorebooksStorage(db);
  const noteBook = await noteBooks.create({ name: "Compliments" });
  await noteBooks.createEntry({ lorebookId: noteBook!.id, name: "First", content: "Nice coat.", keys: ["coat"] });
  const trackingNote = `Rises when {{char}} praises {{user}}.{{setvar::noteOnly::changed}} {{lorebooksize::${noteBook!.id}}} known.`;
  const notePersona = await characterStore.createPersona({
    data: {
      name: "Ilse",
      extensions: {
        trackerCustomFieldDefaults: [{ name: "Pride", value: "{{user}} is modest", trackingNote }],
        // #11937: a status bar's note too.
        personaStats: {
          enabled: true,
          bars: [
            {
              name: "Mood",
              value: 50,
              max: 100,
              color: "#22c55e",
              trackingNote: "{{user}} likes to hear: {{include::Compliments::First}}",
            },
          ],
        },
      },
    },
  });
  defineTrackers([...macroTrackerTypes, "persona-stats"]);
  await agents.create({
    type: "persona-stats",
    name: "Persona Stats",
    phase: "post_processing",
    connectionId: connection.id,
    promptTemplate: "TRACKER_FIXTURE_persona-stats Return JSON.",
    settings: { personaFieldsOn: ["stats", "customFields"] },
  });
  const noteChat = await chats.create({
    name: "Tracking notes",
    mode: "roleplay",
    characterIds: [faceCharacter.id],
    personaId: notePersona!.id,
    connectionId: connection.id,
    promptPresetId: null,
  });
  await chats.patchMetadata(noteChat!.id, { enableAgents: true, activeAgentIds: ["persona-stats"] });
  await chats.createMessage({ chatId: noteChat!.id, role: "user", content: "How do I look?" });
  trackerOutputs = { "persona-stats": {} };
  const noteStart = trackerPrompts.length;
  for (const [url, payload] of [
    ["/api/generate/", {}],
    ["/api/generate/retry-agents", { agentTypes: ["persona-stats"] }],
  ] as const) {
    const response = await app.inject({ method: "POST", url, payload: { chatId: noteChat!.id, ...payload } });
    assert.equal(response.statusCode, 200, response.body);
    assert.ok(!response.body.includes('"type":"error"'), response.body);
  }
  const notePrompts = trackerPrompts.slice(noteStart);
  assert.equal(notePrompts.length, 2, "the turn, then the retry");
  for (const prompt of notePrompts) {
    assert.ok(prompt.includes("- Pride: Rises when Maren praises Ilse. 1 known."), prompt);
    assert.ok(prompt.includes("- Mood (max 100, color #22c55e): Ilse likes to hear: Nice coat."), prompt);
  }
  assert.equal((await storedVariables(noteChat!.id))?.noteOnly, undefined, "a note's variables stay out of the chat");

  // #10885: agents read the main prompt's time context on a turn and on a retry. {{idle_duration}} counts from the
  // message before this turn, time macros use the chat's zone, and Conversation history carries each message's
  // [DD.MM HH:MM] send time. Roleplay history stays unstamped: story time is not send time.
  const timeZone = "Asia/Kathmandu"; // UTC+05:45 all year: neither UTC nor a likely server zone.
  const timeAgent = await agents.create({
    type: "custom-time-fixture",
    name: "Time fixture",
    phase: "pre_generation",
    connectionId: connection.id,
    promptTemplate: "CONTEXT_FIXTURE time idle={{idle_duration}} zone={{timezone}}",
    settings: { resultType: "context_injection", contextSize: 5, contextSources: { chatHistory: true } },
  });
  const timeCharacter = await characterStore.create(characterDataSchema.parse({ name: "Aster" }));
  assert.ok(timeAgent && timeCharacter);
  // The sign-off two days back, at 09:30 UTC: 15:15 the same day in Kathmandu.
  const signOff = new Date(Date.now() - 2 * 86_400_000);
  signOff.setUTCHours(9, 30, 0, 0);
  const dayMonth = `${String(signOff.getUTCDate()).padStart(2, "0")}.${String(signOff.getUTCMonth() + 1).padStart(2, "0")}`;
  const sentAt = `[${dayMonth} 15:15] SIGN_OFF_REPLY`;
  // Saved summaries for that day and its week leave the Conversation reply nothing to summarize.
  const monday = new Date(signOff);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const dateKey = (date: Date) =>
    `${String(date.getUTCDate()).padStart(2, "0")}.${String(date.getUTCMonth() + 1).padStart(2, "0")}.${date.getUTCFullYear()}`;
  const timePrompt = (start: number) => prompts.slice(start).find((prompt) => prompt.includes("CONTEXT_FIXTURE time"));
  const checkSendTimes = (mode: string, prompt: string) =>
    mode === "conversation"
      ? assert.ok(prompt.includes(sentAt), `send times like the main prompt\n${prompt}`)
      : assert.doesNotMatch(prompt, /\[\d\d\.\d\d \d\d:\d\d\]/u, `${mode} history has no send times`);
  for (const mode of ["conversation", "roleplay"] as const) {
    const timeChat = await chats.create({
      name: `Time ${mode}`,
      mode,
      characterIds: [timeCharacter.id],
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(timeChat);
    await chats.patchMetadata(timeChat.id, {
      enableAgents: true,
      activeAgentIds: [timeAgent.type],
      conversationTimeZone: timeZone,
      promptTimeZone: timeZone,
      daySummaries: { [dateKey(signOff)]: { summary: "Said goodnight.", keyDetails: [] } },
      weekSummaries: { [dateKey(monday)]: { summary: "A quiet week.", keyDetails: [] } },
    });
    await chats.createMessage(
      { chatId: timeChat.id, role: "user", content: "ok heading out, talk later" },
      { createdAt: new Date(signOff.getTime() - 60_000).toISOString() },
    );
    await chats.createMessage(
      { chatId: timeChat.id, role: "assistant", characterId: timeCharacter.id, content: "SIGN_OFF_REPLY night!" },
      { createdAt: signOff.toISOString() },
    );
    const turnStart = prompts.length;
    const turn = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: timeChat.id, userMessage: "hey, back again" },
    });
    assert.equal(turn.statusCode, 200, turn.body);
    assert.ok(!turn.body.includes('"type":"error"'), turn.body);
    const turnPrompt = timePrompt(turnStart);
    assert.ok(turnPrompt, `${mode}: the time agent ran on the turn`);
    assert.match(turnPrompt, /idle=\d+ days?\b/u, `${mode}: {{idle_duration}} counts from the sign-off`);
    assert.ok(turnPrompt.includes(`zone=${timeZone}`), `${mode}: time macros use the chat's zone\n${turnPrompt}`);
    assert.ok(turnPrompt.includes("SIGN_OFF_REPLY"), turnPrompt);
    checkSendTimes(mode, turnPrompt);

    const reply = (await chats.listMessages(timeChat.id)).filter((message) => message.role === "assistant").at(-1);
    assert.ok(reply && !reply.content.includes("SIGN_OFF_REPLY"));
    const retryStart = prompts.length;
    const retry = await app.inject({
      method: "POST",
      url: "/api/generate/retry-agents",
      payload: { chatId: timeChat.id, agentTypes: [timeAgent.type], forMessageId: reply.id },
    });
    assert.equal(retry.statusCode, 200, retry.body);
    assert.ok(!retry.body.includes('"type":"error"'), retry.body);
    const retryPrompt = timePrompt(retryStart);
    assert.ok(retryPrompt, `${mode}: the time agent ran on the retry`);
    assert.match(retryPrompt, /idle=\d+ days?\b/u, `${mode}: a retry counts from before the turn's message`);
    assert.ok(retryPrompt.includes(`zone=${timeZone}`), `${mode}: a retry uses the chat's zone\n${retryPrompt}`);
    checkSendTimes(mode, retryPrompt);
  }

  // A group turn's later reply reads its turn's idle time too: it counts from before the typed message, past the
  // turn's earlier replies. A turn with no typed message still counts from the reply before it.
  const groupCharacter = await characterStore.create(characterDataSchema.parse({ name: "Bryn" }));
  assert.ok(groupCharacter);
  const groupChat = await chats.create({
    name: "Time group",
    mode: "roleplay",
    characterIds: [timeCharacter.id, groupCharacter.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(groupChat);
  await chats.patchMetadata(groupChat.id, {
    enableAgents: true,
    activeAgentIds: [timeAgent.type],
    groupChatMode: "individual",
    groupResponseOrder: "sequential",
  });
  await chats.createMessage(
    { chatId: groupChat.id, role: "user", content: "ok heading out, talk later" },
    { createdAt: new Date(signOff.getTime() - 60_000).toISOString() },
  );
  await chats.createMessage(
    { chatId: groupChat.id, role: "assistant", characterId: timeCharacter.id, content: "SIGN_OFF_REPLY night!" },
    { createdAt: signOff.toISOString() },
  );
  const groupTurnThenRetry = async (payload: Record<string, unknown>) => {
    const repliesBefore = (await chats.listMessages(groupChat.id)).filter((message) => message.role === "assistant");
    const turn = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: groupChat.id, ...payload },
    });
    assert.equal(turn.statusCode, 200, turn.body);
    assert.ok(!turn.body.includes('"type":"error"'), turn.body);
    const replies = (await chats.listMessages(groupChat.id)).filter((message) => message.role === "assistant");
    assert.equal(replies.length, repliesBefore.length + 2, "both group members replied in one turn");
    const retryStart = prompts.length;
    const retry = await app.inject({
      method: "POST",
      url: "/api/generate/retry-agents",
      payload: { chatId: groupChat.id, agentTypes: [timeAgent.type], forMessageId: replies.at(-1)!.id },
    });
    assert.equal(retry.statusCode, 200, retry.body);
    assert.ok(!retry.body.includes('"type":"error"'), retry.body);
    const retryPrompt = timePrompt(retryStart);
    assert.ok(retryPrompt, "the time agent ran on the group retry");
    return retryPrompt;
  };
  assert.match(
    await groupTurnThenRetry({ userMessage: "hey, back again" }),
    /idle=\d+ days?\b/u,
    "a group reply's retry counts from before the typed message, not from the turn's first reply",
  );
  assert.match(
    await groupTurnThenRetry({}),
    /idle=\d+ seconds?\b/u,
    "a turn with no typed message counts from the reply before it",
  );

  // #11199: the main prompt writes before the pre-generation agents run.
  await createConnectionsStorage(db).create({
    name: "Decision fixture",
    provider: "decision",
    decisionSource: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "jev-latest",
    defaultForAgents: true,
  });
  const phaseAgents: string[] = [];
  for (const phase of ["pre_generation", "parallel", "post_processing"] as const) {
    const probe = await agents.create({
      type: `custom-variable-${phase}`,
      name: `Variable probe ${phase}`,
      phase,
      connectionId: connection.id,
      promptTemplate:
        `CONTEXT_FIXTURE {{#if var:difficulty == "${phase === "pre_generation" ? "hard" : "easy"}"}}` +
        `{{#if decision:"${phase} difficulty {{getvar::difficulty}}/{{difficulty}}"}}YES{{else}}NO{{/if}}{{/if}} ` +
        `${phase} ${variableProbe}`,
      settings: { resultType: "context_injection" },
    });
    assert.ok(probe);
    phaseAgents.push(probe.type);
  }
  const mainTemplate = "{{setvar::difficulty::easy}}Main difficulty [{{getvar::difficulty}}]";
  const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
  const presets = createPromptsStorage(db);
  const preset = await presets.create({
    name: "Preset and chat share a variable",
    variableValues: { difficulty: "medium" },
  });
  assert.ok(preset);
  await presets.createSection({
    presetId: preset.id,
    identifier: "difficulty",
    name: "Difficulty",
    content: `${mainTemplate} Preset [{{difficulty}}]`,
  });
  for (const mode of ["conversation", "roleplay"] as const) {
    const phaseChat = await chats.create({
      name: "Variables across a reply",
      mode,
      characterIds: [timeCharacter.id],
      connectionId: connection.id,
      promptPresetId: mode === "roleplay" ? preset.id : null,
    });
    await chats.patchMetadata(phaseChat.id, {
      enableAgents: true,
      activeAgentIds: phaseAgents,
      macroVariables: { difficulty: "hard" },
      ...(mode === "conversation" ? { customSystemPrompt: mainTemplate } : {}),
    });
    const phaseStart = prompts.length;
    const questionStart = agentQuestions.length;
    const turn = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: phaseChat.id, userMessage: "Begin." },
    });
    assert.equal(turn.statusCode, 200, turn.body);
    assert.ok(!turn.body.includes('"type":"error"'), turn.body);
    assert.match(mainPrompts.at(-1)!, /Main difficulty \[easy\]/);
    if (mode === "roleplay") assert.match(mainPrompts.at(-1)!, /Preset \[medium\]/);
    assert.deepEqual(await storedVariables(phaseChat.id), { difficulty: "easy" });
    const phasePrompts = prompts.slice(phaseStart);
    assert.equal(phasePrompts.length, 3, turn.body);
    assert.ok(phasePrompts[0]!.includes(`pre_generation ${readHard}`), phasePrompts[0]);
    assert.ok(phasePrompts[1]!.includes("parallel get=[easy] if=[ELSE] local=[scratch]"), phasePrompts[1]);
    assert.ok(phasePrompts[2]!.includes("post_processing get=[easy] if=[ELSE] local=[scratch]"), phasePrompts[2]);
    assert.deepEqual(agentQuestions.slice(questionStart).sort(), [
      "parallel difficulty easy/easy",
      "post_processing difficulty easy/easy",
      "pre_generation difficulty hard/hard",
    ]);
    for (const prompt of phasePrompts) assert.ok(prompt.includes("CONTEXT_FIXTURE YES"), prompt);
  }

  // #12040: when replies follow each other without a user message in between, a tracker still reads the values saved
  // after each of them, so it does not count the user's message again. A re-run reads what the live turn read.
  const replyChat = await chats.create({
    name: "Several replies in a row",
    mode: "roleplay",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: null,
  });
  await chats.patchMetadata(replyChat.id, { enableAgents: true, activeAgentIds: ["world-state"] });
  trackerOutputs = { "world-state": {}, beholder: { changed: false } };
  const setAgentSettings = async (type: string, settings: Record<string, unknown>) => {
    await agents.update((await agents.list()).find((entry) => entry.type === type)!.id, { settings });
  };
  /** Sends one request and returns the messages of the only agent call it makes. */
  const agentRequest = async (url: string, payload: Record<string, unknown>) => {
    const start = trackerRequests.length;
    const response = await app.inject({ method: "POST", url, payload });
    assert.equal(response.statusCode, 200, response.body);
    assert.ok(!response.body.includes('"type":"error"'), response.body);
    assert.equal(trackerRequests.length, start + 1, response.body);
    return trackerRequests.at(-1)!;
  };
  const rerun = (chatId: string, forMessageId?: string, agentType = "world-state") =>
    agentRequest("/api/generate/retry-agents", { chatId, agentTypes: [agentType], forMessageId });
  const saveReply = async (chatId: string, content: string, location: string, swipeIndex = 0) => {
    const message = await chats.createMessage({ chatId, role: "assistant", content });
    if (swipeIndex) await chats.addSwipe(message.id, content);
    const stateId = await stateStore.create({
      ...initialState,
      chatId,
      messageId: message.id,
      swipeIndex,
      location,
      fieldLocks: {},
    });
    return { id: message.id, stateId };
  };
  /** The history as the tracker reads it: each message's role, with its text or the place its tracker values name. */
  const historyOf = (request: Array<{ role: string; content: string }>) =>
    request
      .slice(1)
      .map(({ role, content }) => [
        role,
        ...[...content.matchAll(/<committed_tracker_state>[^]*?"location":"(\w+)"|(TEXT_\w+)/gu)].map(
          (match) => match[1] ?? match[2],
        ),
      ]);
  const greeting = await saveReply(replyChat.id, "TEXT_GREETING", "PLACE_0");
  await stateStore.commit(greeting.stateId, replyChat.id);
  await chats.createMessage({ chatId: replyChat.id, role: "user", content: "TEXT_USER I drink the whole bottle." });
  const firstReply = await saveReply(replyChat.id, "TEXT_REPLY_1", "PLACE_1", 1);
  // The values of a swipe that is not shown stay out, also when they were committed.
  await stateStore.create({
    ...initialState,
    chatId: replyChat.id,
    messageId: firstReply.id,
    location: "PLACE_SWIPED_AWAY",
    fieldLocks: {},
    committed: true,
  });
  const secondReply = await saveReply(replyChat.id, "TEXT_REPLY_2", "PLACE_2");
  const beforeSecondReply = [
    ["assistant", "TEXT_GREETING"],
    ["user", "PLACE_0", "TEXT_USER"],
    ["assistant", "TEXT_REPLY_1"],
  ];
  for (const forMessageId of [undefined, secondReply.id]) {
    const request = await rerun(replyChat.id, forMessageId);
    assert.deepEqual(historyOf(request), [...beforeSecondReply, ["user", "PLACE_1", "TEXT_REPLY_2"]]);
    assert.match(request.at(-1)!.content, /<assistant_response>\s*TEXT_REPLY_2\s*<\/assistant_response>/u);
  }
  // A third reply without a user message, live and then re-run, also with a message that came after it.
  const liveRequest = await agentRequest("/api/generate/", { chatId: replyChat.id });
  assert.deepEqual(historyOf(liveRequest), [
    ...beforeSecondReply,
    ["user", "PLACE_1"],
    ["assistant", "TEXT_REPLY_2"],
    ["user", "PLACE_2"],
  ]);
  const thirdReply = (await chats.listMessages(replyChat.id)).at(-1)!;
  assert.equal(thirdReply.role, "assistant");
  assert.deepEqual(await rerun(replyChat.id), liveRequest);
  await chats.createMessage({ chatId: replyChat.id, role: "user", content: "TEXT_LATER" });
  assert.deepEqual(await rerun(replyChat.id), liveRequest);
  // An older reply reads nothing of what came after it.
  assert.deepEqual(historyOf(await rerun(replyChat.id, firstReply.id)), [
    ["assistant", "TEXT_GREETING"],
    ["user", "PLACE_0", "TEXT_USER", "TEXT_REPLY_1"],
  ]);
  // One message of context is the one before the reply, and a greeting has none.
  await setAgentSettings("world-state", { contextSize: 1 });
  assert.deepEqual(historyOf(await rerun(replyChat.id, secondReply.id)), [
    ["assistant", "TEXT_REPLY_1"],
    ["user", "PLACE_1", "TEXT_REPLY_2"],
  ]);
  assert.deepEqual(historyOf(await rerun(replyChat.id, greeting.id)), [["user", "TEXT_GREETING"]]);
  // Beholder reads plain prose instead of a history and a response: the messages before the reply, then the reply.
  await chats.patchMetadata(replyChat.id, { activeAgentIds: ["beholder"] });
  for (const contextSize of [1, 2]) {
    await setAgentSettings("beholder", { contextSize });
    const before = (await chats.listMessages(replyChat.id)).slice(-contextSize).map((message) => message.content);
    const live = await agentRequest("/api/generate/", { chatId: replyChat.id });
    const reply = (await chats.listMessages(replyChat.id)).at(-1)!;
    assert.equal(reply.role, "assistant");
    assert.ok(live.at(-1)!.content.endsWith(`Narration:\n${[...before, reply.content].join("\n")}`), live.at(-1)!.content);
    for (const forMessageId of [undefined, reply.id]) {
      assert.deepEqual(await rerun(replyChat.id, forMessageId, "beholder"), live);
    }
  }
  // What an agent said after a later reply is not its previous output on the greeting.
  const outputReader = await agents.create({
    type: "custom-reply-output-reader",
    name: "Output reader",
    phase: "post_processing",
    connectionId: connection.id,
    promptTemplate: "TRACKER_FIXTURE_world-state {{agent::custom-reply-output-reader}}",
    settings: { resultType: "context_injection", contextSources: { previousOutput: true } },
  });
  assert.ok(outputReader);
  await chats.patchMetadata(replyChat.id, { activeAgentIds: ["world-state", outputReader.type] });
  await agents.saveRun({
    agentConfigId: outputReader.id,
    chatId: replyChat.id,
    messageId: secondReply.id,
    result: {
      agentId: outputReader.id,
      agentType: outputReader.type,
      type: "context_injection",
      data: { text: "LATER_OUTPUT" },
      tokensUsed: 0,
      durationMs: 1,
      success: true,
      error: null,
    },
  });
  const readsOutput = async (forMessageId: string) =>
    JSON.stringify(await rerun(replyChat.id, forMessageId, outputReader.type)).includes("LATER_OUTPUT");
  assert.equal(await readsOutput(thirdReply.id), true);
  assert.equal(await readsOutput(greeting.id), false);
  // An agent that may edit messages is still told the ID of the reply, which the history no longer lists. No other is.
  for (const mayEdit of [true, false]) {
    await setAgentSettings(outputReader.type, {
      resultType: "context_injection",
      customCapabilities: { edit_messages: mayEdit },
    });
    const request = await rerun(replyChat.id, thirdReply.id, outputReader.type);
    const tag = mayEdit ? `<assistant_response message_id="${thirdReply.id}">` : "<assistant_response>";
    assert.ok(request.at(-1)!.content.includes(`${tag}\n`), request.at(-1)!.content);
    assert.equal(JSON.stringify(request).split(thirdReply.id).length - 1, mayEdit ? 1 : 0);
  }

  // #11942: a tracker backfill reads the chat from its start marker in steps, hands the state on in memory and saves
  // only the end of it.
  const backfillTypes = [...trackerTypes, "persona-stats", "quest"];
  defineTrackers(backfillTypes);
  await agents.create({
    type: "quest",
    name: "quest",
    phase: "post_processing",
    connectionId: connection.id,
    promptTemplate: "TRACKER_FIXTURE_quest Return JSON.",
  });
  for (const { id, type } of await agents.list()) {
    if (type === "persona-stats") {
      await agents.update(id, {
        settings: {
          personaFieldsOn: ["stats", "status", "customFields"],
          personaCustomFields: ["Vow"],
          changeOutfitsFromStory: true,
        },
      });
    }
    if (type === "character-tracker") await agents.update(id, { settings: { changeOutfitsFromStory: true } });
  }
  const mira = await characterStore.create(
    characterDataSchema.parse({
      name: "Mira",
      extensions: {
        rpgStats: { enabled: true, attributes: [], hp: { value: 90, max: 90 } },
        trackerCustomFieldDefaults: [{ name: "Trust", value: "neutral" }],
        wardrobe: {
          items: [
            { id: "gown", name: "Ballgown", mode: "outfit", prose: "Silk." },
            { id: "armor", name: "Armor", mode: "outfit", prose: "Silk." },
            { id: "linen", name: "Linen shirt", mode: "outfit", prose: "Linen.", default: true },
            { id: "wolf", name: "Wolf", mode: "transformation", prose: "Grey fur." },
          ],
        },
      },
    }),
  );
  const bar = (name: string, value: number, max: number) => ({ name, value, max, color: "#ffffff" });
  const wanderer = await characterStore.createPersona({
    data: {
      name: "Wanderer",
      extensions: {
        personaStats: {
          enabled: true,
          bars: [bar("Energy", 100, 100), { ...bar("Focus", 50, 50), min: -50, trackingNote: "Falls with noise." }],
        },
        trackerCustomFieldDefaults: [{ name: "Pride", value: "modest", trackingNote: "Rises with praise." }],
        wardrobe: { items: [{ id: "cape", name: "Cape", mode: "outfit", prose: "Wool." }] },
      },
    },
  });
  assert.ok(mira && wanderer);

  const backfillChat = async (fields: Record<string, unknown> = {}) => {
    const created = await chats.create({
      name: "Backfill",
      mode: "roleplay",
      characterIds: [mira.id],
      personaId: wanderer.id,
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert.ok(created);
    await chats.patchMetadata(created.id, { enableAgents: true, activeAgentIds: backfillTypes });
    let last = "";
    for (let number = 1; number <= 14; number++) {
      const message = await chats.createMessage({
        chatId: created.id,
        role: number % 2 === 0 ? "assistant" : "user",
        content: `MSG_${number}_ ${number === 8 ? `${"The long road. ".repeat(300)}LONG_TAIL` : ""}`,
      });
      if (number === 3) await chats.updateMessageExtra(message.id, { isConversationStart: true });
      if (number === 6) await chats.updateMessageExtra(message.id, { hiddenFromAI: true });
      last = message.id;
    }
    // The state the chat has now. The trackers must never read it as if it were the past.
    const stateId = await stateStore.create({
      chatId: created.id,
      messageId: last,
      swipeIndex: 0,
      date: null,
      time: "Noon",
      location: "PRESENT_CASTLE",
      weather: null,
      temperature: null,
      worldCustomFields: [
        { name: "Moon", value: "" },
        { name: "Omen", value: "PRESENT_OMEN" },
      ],
      presentCharacters: [
        {
          characterId: mira.id,
          name: "Mira",
          emoji: "",
          mood: "",
          appearance: null,
          outfit: "PRESENT_CLOAK",
          customFields: { Trust: "neutral" },
          stats: [bar("HP", 90, 90)],
          thoughts: null,
        },
      ],
      recentEvents: [],
      // Energy was used; Focus is new and still at the card's value.
      personaStats: [bar("Energy", 40, 100), bar("Focus", 50, 50)],
      playerStats: {
        stats: [],
        attributes: null,
        skills: {},
        inventory: [],
        activeQuests: [
          {
            questEntryId: "Old quest",
            name: "Old quest",
            currentStage: 0,
            objectives: [{ text: "Wait", completed: false }],
            completed: false,
          },
        ],
        status: "",
        inventoryTrackerInventory: [{ name: "Old lamp" }],
        customTrackerFields: [
          { name: "Clue", value: "" },
          { name: "Debt", value: "PRESENT_DEBT" },
        ],
        personaCustomFields: [
          { name: "Vow", value: "" },
          { name: "Pride", value: "modest" },
        ],
      },
      ...fields,
    });
    await stateStore.commit(stateId, created.id);
    const contents = async () => ({
      chat: await chats.getById(created.id),
      states: await db.select().from(gameStateSnapshots).where(eq(gameStateSnapshots.chatId, created.id)),
      runs: (await db.select().from(agentRuns)).filter((row) => row.chatId === created.id),
    });
    return { id: created.id, last, contents, before: await contents() };
  };
  const quest = (name: string, action: string, completed: boolean) => ({
    action,
    questName: name,
    description: `About ${name}`,
    objectives: [{ text: "Cross", completed }],
  });
  /** What the trackers answer after reading up to a message. */
  const storyAnswers = (prompt: string): Record<string, unknown> => {
    if (prompt.includes("MSG_14_")) {
      return {
        "world-state": { time: "Dusk", worldCustomFields: { updates: [{ name: "Omen", value: "Crows" }] } },
        "character-tracker": { presentCharacters: { updates: [{ name: "Tomas", mood: "tired" }] } },
        "inventory-tracker": {},
        "custom-tracker": { fields: { updates: [{ name: "Debt", value: "paid" }] } },
        "persona-stats": { stats: { updates: [{ name: "Focus", value: -20 }] }, status: "Resting" },
        quest: { updates: [] },
      };
    }
    if (prompt.includes("MSG_13_")) {
      return {
        "world-state": { location: "Bridge" },
        "character-tracker": {
          presentCharacters: {
            updates: [
              { name: "Tomas", mood: "wary", appearance: "Tall" },
              { characterId: mira.id, outfit: "Red coat", stats: [{ name: "HP", value: 70, max: 90 }] },
            ],
          },
          wardrobe: [{ character: "Mira", outfit: "Armor" }],
        },
        "inventory-tracker": { inventory: { updates: [{ name: "Coin", qty: 2 }], removed: ["Rope"] } },
        "custom-tracker": { fields: { updates: [{ name: "Clue", value: "The bridge" }] } },
        "persona-stats": { stats: { updates: [{ name: "Energy", value: 80 }] } },
        quest: { updates: [quest("Reach the bridge", "complete", true), quest("Find Ada", "create", false)] },
      };
    }
    return {
      "world-state": {
        location: "Harbor",
        weather: "Fog",
        worldCustomFields: { updates: [{ name: "Moon", value: "New" }] },
      },
      "character-tracker": {
        presentCharacters: { updates: [{ characterId: mira.id, mood: "merry", customFields: { Trust: "warm" } }] },
        wardrobe: [{ character: "Mira", outfit: "Ballgown" }],
      },
      "inventory-tracker": { inventory: { updates: [{ name: "Rope" }] } },
      "custom-tracker": { fields: {} },
      "persona-stats": {
        customFields: {
          updates: [
            { name: "Vow", value: "Silence" },
            { name: "Pride", value: "proud" },
          ],
        },
      },
      quest: { updates: [quest("Reach the bridge", "create", false)] },
    };
  };
  type BackfillEvent = { type: string; data: any; trackerBackfill?: unknown };
  const backfill = async (chatId: string, trackerBackfill: Record<string, unknown> = {}) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/retry-agents",
      payload: { chatId, agentTypes: backfillTypes, trackerBackfill: { stepMessages: 5, ...trackerBackfill } },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.body
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => JSON.parse(line.slice(6)) as BackfillEvent);
  };
  const messagesRead = (prompt: string) => [...prompt.matchAll(/MSG_(\d+)_/g)].map((match) => Number(match[1]));
  const endState = async (chat: { id: string; last: string }) =>
    parseGameStateRow((await stateStore.getByChatAndMessage(chat.id, chat.last, 0)) as Record<string, unknown>);
  const outfitChanges = (events: BackfillEvent[]) =>
    events
      .filter((event) => event.type === "wardrobe_changed")
      .map((event) => event.data.changes.map((change: { itemName: string }) => change.itemName));
  const stretchLine =
    "The messages are one stretch of the story. Follow every change in them in order and return the state at its end.";
  assert.ok(![...trackerPrompts, ...prompts, ...mainPrompts].some((prompt) => prompt.includes(stretchLine)));

  // Keep on: only what was empty or still at its starting value is filled.
  const kept = await backfillChat();
  let promptStart = trackerPrompts.length;
  answerTrackers = async (prompt) => {
    assert.deepEqual(await kept.contents(), kept.before, "nothing is saved while the steps run");
    return storyAnswers(prompt);
  };
  const keptEvents = await backfill(kept.id);
  let steps = trackerPrompts.slice(promptStart);
  assert.deepEqual(
    steps.map(messagesRead),
    [[3, 4, 5, 7, 8], [9, 10, 11, 12, 13], [14]],
    "from the start marker, old to new, without hidden messages, each message in one step",
  );
  for (const prompt of steps) assert.equal(prompt.split(stretchLine).length, 2);
  assert.ok(steps[0]!.includes("LONG_TAIL"), "a step reads its messages in full");
  assert.ok(
    !steps[0]!.includes("Reach the bridge") && steps[1]!.includes("Reach the bridge"),
    "the state is handed on",
  );
  assert.ok(steps[0]!.includes("PRESENT_CASTLE"), "a kept value is there");
  assert.match(steps[1]!, /Focus \(min -50, max 50.*Falls with noise\./, "the card's bar options are read");
  assert.deepEqual(
    keptEvents.filter((event) => event.type === "tracker_backfill_progress").map((event) => event.data),
    [
      { step: 1, steps: 3, from: 3, to: 8 },
      { step: 2, steps: 3, from: 9, to: 13 },
      { step: 3, steps: 3, from: 14, to: 14 },
      { step: 3, steps: 3, from: 14, to: 14, saving: true },
    ],
  );
  const lastProgress = keptEvents.map((event) => event.type).lastIndexOf("tracker_backfill_progress");
  assert.ok(
    !keptEvents.slice(0, lastProgress).some((event) => /patch|agent_result/.test(event.type)),
    "no step changes the screen",
  );
  assert.equal(keptEvents.at(-1)?.type, "done");
  assert.equal(keptEvents.filter((event) => event.type === "agent_result").length, backfillTypes.length);
  const keptState = await endState(kept);
  assert.equal(keptState.time, "Noon");
  assert.equal(keptState.location, "PRESENT_CASTLE");
  assert.equal(keptState.weather, "Fog");
  assert.deepEqual(
    keptState.worldCustomFields?.map(({ name, value }) => [name, value]),
    [
      ["Moon", "New"],
      ["Omen", "PRESENT_OMEN"],
    ],
  );
  const [keptMira, keptTomas] = keptState.presentCharacters;
  assert.deepEqual(
    [keptMira!.characterId, keptMira!.mood, keptMira!.outfit, keptMira!.customFields, keptMira!.stats[0]!.value],
    [mira.id, "merry", "PRESENT_CLOAK", { Trust: "warm" }, 70],
  );
  assert.deepEqual([keptTomas!.name, keptTomas!.mood, keptTomas!.appearance], ["Tomas", "tired", "Tall"]);
  assert.deepEqual(
    keptState.personaStats?.map(({ name, value }) => [name, value]),
    [
      ["Energy", 40],
      ["Focus", -20],
    ],
    "a bar at the card's value counts as empty",
  );
  assert.equal(keptState.playerStats?.status, "Resting");
  assert.deepEqual(keptState.playerStats?.personaCustomFields, [
    { name: "Vow", value: "Silence" },
    { name: "Pride", value: "proud" },
  ]);
  assert.deepEqual(keptState.playerStats?.customTrackerFields, [
    { name: "Clue", value: "The bridge" },
    { name: "Debt", value: "PRESENT_DEBT" },
  ]);
  assert.deepEqual(keptState.playerStats?.inventoryTrackerInventory, [{ name: "Old lamp" }, { name: "Coin", qty: 2 }]);
  assert.deepEqual(
    keptState.playerStats?.activeQuests.map((entry) => entry.name),
    ["Old quest", "Find Ada"],
  );
  assert.equal(keptState.fieldLocks && Object.keys(keptState.fieldLocks).length ? keptState.fieldLocks : null, null);
  assert.deepEqual(outfitChanges(keptEvents), [], "an outfit the tracker had is kept");
  const journal = JSON.parse((await chats.getById(kept.id))!.metadata).gameJournal;
  assert.deepEqual(
    journal.quests.map((entry: { name: string; description: string }) => [entry.name, entry.description]),
    [["Find Ada", "About Find Ada"]],
    "a quest that came and went in the steps leaves nothing behind",
  );
  assert.equal(journal.entries.filter((entry: { title: string }) => entry.title.includes("Tomas")).length, 1);

  // Keep off: the run's values replace the old ones, except the locked ones, and start from what a new chat has.
  const replaced = await backfillChat({
    fieldLocks: { [worldCustomFieldTrackerLockKey({ name: "Omen" }, "value", 1)]: true },
  });
  promptStart = trackerPrompts.length;
  answerTrackers = async (prompt) => storyAnswers(prompt);
  const replacedEvents = await backfill(replaced.id, { keepFilled: false });
  steps = trackerPrompts.slice(promptStart);
  for (const word of ["PRESENT_CASTLE", "PRESENT_CLOAK", "PRESENT_DEBT", "Old quest", "Old lamp", "Noon"]) {
    assert.ok(!steps.some((prompt) => prompt.includes(word)), `${word} is the chat's present, not the past`);
  }
  assert.ok(steps[0]!.includes("PRESENT_OMEN"), "a locked value stays");
  assert.match(steps[0]!, /Energy\\",\\"value\\":100/, "a bar starts at the card's value");
  const replacedState = await endState(replaced);
  assert.deepEqual([replacedState.time, replacedState.location, replacedState.weather], ["Dusk", "Bridge", "Fog"]);
  assert.equal(replacedState.worldCustomFields?.find((field) => field.name === "Omen")?.value, "PRESENT_OMEN");
  assert.equal(replacedState.presentCharacters[0]!.outfit, "Red coat");
  assert.deepEqual(outfitChanges(replacedEvents), [["Armor"]], "the chat changes the outfit once, to the last one");
  assert.deepEqual(
    replacedState.personaStats?.map(({ value }) => value),
    [80, -20],
  );
  assert.deepEqual(replacedState.playerStats?.inventoryTrackerInventory, [{ name: "Coin", qty: 2 }]);
  assert.equal(replacedState.playerStats?.customTrackerFields?.[1]?.value, "paid");
  assert.deepEqual(
    replacedState.playerStats?.activeQuests.map((entry) => entry.name),
    ["Find Ada"],
  );
  assert.deepEqual(
    Object.keys(replacedState.fieldLocks ?? {}),
    Object.keys(
      replaced.before.states[0]!.fieldLocks ? JSON.parse(replaced.before.states[0]!.fieldLocks as string) : {},
    ),
  );

  // Quests and items that all came and went leave an empty list. A tracker that found none leaves the old one.
  const emptied = await backfillChat();
  answerTrackers = async (prompt) => {
    const answers = storyAnswers(prompt);
    return prompt.includes("MSG_13_")
      ? {
          ...answers,
          "inventory-tracker": { inventory: { updates: [], removed: ["Rope"] } },
          quest: { updates: [quest("Reach the bridge", "complete", true)] },
        }
      : answers;
  };
  await backfill(emptied.id, { keepFilled: false });
  const emptiedStats = (await endState(emptied)).playerStats;
  assert.deepEqual([emptiedStats?.activeQuests, emptiedStats?.inventoryTrackerInventory], [[], []]);
  const untouched = await backfillChat();
  await backfill(untouched.id, { keepFilled: false, lastMessages: 1 });
  const untouchedStats = (await endState(untouched)).playerStats;
  assert.deepEqual(
    [untouchedStats?.activeQuests[0]?.name, untouchedStats?.inventoryTrackerInventory],
    ["Old quest", [{ name: "Old lamp" }]],
  );

  // The last N messages. A step that fails is tried once more, for the trackers that failed.
  const failing = await backfillChat();
  let refusals = 1;
  answerTrackers = async (prompt) => (prompt.includes("MSG_14_") && refusals-- > 0 ? null : storyAnswers(prompt));
  promptStart = trackerPrompts.length;
  const recovered = await backfill(failing.id, { lastMessages: 7, stepMessages: 6 });
  steps = trackerPrompts.slice(promptStart);
  assert.deepEqual(steps.map(messagesRead), [[8, 9, 10, 11, 12, 13], [14]]);
  assert.deepEqual(refusedPrompts.map(messagesRead), [[14]]);
  assert.equal(recovered.at(-1)?.type, "done");

  // An outfit picked while the steps run is kept as well.
  const dressed = await backfillChat({ presentCharacters: [] });
  const pickGown = async (prompt: string) => {
    if (prompt.includes("MSG_14_")) {
      const metadata = JSON.parse((await chats.getById(dressed.id))!.metadata);
      await chats.patchMetadata(dressed.id, setChatWardrobePick(metadata, "character", mira.id, "outfit", "gown"));
    }
    return storyAnswers(prompt);
  };
  const answerFailing = answerTrackers;
  answerTrackers = pickGown;
  assert.deepEqual(outfitChanges(await backfill(dressed.id)), []);

  // The outfit the card starts with is a choice too: it replaces the one the chat wears.
  const redressed = await backfillChat({ presentCharacters: [] });
  await chats.patchMetadata(
    redressed.id,
    setChatWardrobePick(JSON.parse(redressed.before.chat!.metadata), "character", mira.id, "outfit", "gown"),
  );
  answerTrackers = async (prompt) => ({
    ...storyAnswers(prompt),
    "character-tracker": { presentCharacters: [], wardrobe: [{ character: "Mira", outfit: "Linen shirt" }] },
  });
  assert.deepEqual(outfitChanges(await backfill(redressed.id, { keepFilled: false })), [["Linen shirt"]]);
  // Only what is worn at the end counts: a Form that comes later hides it, and an outfit taken off before it stays off
  // no longer. A Form locked during the run stays as it was. The persona's outfit follows its own tracker.
  for (const [outfit, lockForm] of [
    [null, false],
    ["gown", false],
    ["gown", true],
  ] as const) {
    const wolf = await backfillChat();
    const metadata = JSON.parse(wolf.before.chat!.metadata);
    await chats.patchMetadata(wolf.id, setChatWardrobePick(metadata, "character", mira.id, "outfit", outfit));
    answerTrackers = async (prompt) => {
      const change = prompt.includes("MSG_14_")
        ? { form: "Wolf" }
        : { outfit: prompt.includes("MSG_13_") ? "Linen shirt" : null };
      if (lockForm && change.form) {
        const lock = characterTrackerLockKey({ characterId: mira.id, name: "Mira" }, 0, "appearance");
        await stateStore.updateByMessage(wolf.last, 0, wolf.id, { fieldLocks: { [lock]: true } });
      }
      return {
        ...storyAnswers(prompt),
        "character-tracker": { presentCharacters: [], wardrobe: [{ character: "Mira", ...change }] },
        "persona-stats": { wardrobe: [{ character: "Wanderer", outfit: "Cape" }] },
      };
    };
    const [changes] = outfitChanges(await backfill(wolf.id, { keepFilled: false }));
    assert.deepEqual(changes?.sort(), ["Cape", ...(lockForm ? ["Linen shirt"] : ["Wolf", null])]);
    const picks = JSON.parse((await chats.getById(wolf.id))!.metadata)[CHAT_WARDROBE_METADATA_KEY];
    assert.deepEqual(picks, {
      [`persona:${wanderer.id}`]: { outfitId: "cape" },
      ...(lockForm ? {} : { [`character:${mira.id}`]: { formId: "wolf" } }),
    });
  }
  answerTrackers = answerFailing;

  // A step whose answers came but did not all reach the state is read again too, from the state before it.
  const unapplied = await backfillChat();
  await chats.patchMetadata(unapplied.id, { activeAgentIds: [...backfillTypes, "hierarchical-maps"] });
  /** Only the effects of a step, and of the save at the end, ask for the reply they belong to. */
  let applied = 0;
  let trackerReads = 0;
  let failAt = [0, 0];
  let whileSaving = async () => {};
  const removeFailingProjection = registerCapabilityService("hierarchical-maps:projection", {
    resolveOwnerSpatialProjection: async (_chatId: string, options: { exactAnchor?: unknown }) => {
      if (!options.exactAnchor) return null;
      applied++;
      trackerReads = 0;
      if (applied === 1) throw new Error("NOT_APPLIED");
      if (applied === 6) await whileSaving();
      return null;
    },
    injectOwnerSpatialPrompt: () => undefined,
    projectGameSnapshotLocation: (snapshot: object | null) => {
      // The error of a tracker's own save, which a re-run only logs, after other trackers were saved.
      if (applied === failAt[0] && ++trackerReads === failAt[1]) throw new Error("NOT_SAVED");
      return snapshot;
    },
  });
  try {
    let storms = 1;
    answerTrackers = async (prompt) => {
      const answers = storyAnswers(prompt);
      const stormy = messagesRead(prompt)[0] === 9 && storms-- > 0;
      return stormy ? { ...answers, "world-state": { location: "Bridge", weather: "Storm" } } : answers;
    };
    failAt = [3, 4];
    promptStart = trackerPrompts.length;
    // A reply asked for while the end is saved waits for it.
    let reply: ReturnType<typeof app.inject> | undefined;
    const mainPromptCount = mainPrompts.length;
    whileSaving = async () => {
      reply = app.inject({
        method: "POST",
        url: "/api/generate",
        payload: { chatId: unapplied.id, connectionId: connection.id, userMessage: "And then?", streaming: false },
      });
      reply.catch(() => {});
      for (let waited = 0; waited < 20 && mainPrompts.length === mainPromptCount; waited++) await sleep(50);
      assert.equal(mainPrompts.length, mainPromptCount, "a reply waits for the save");
    };
    const appliedEvents = await backfill(unapplied.id);
    steps = trackerPrompts.slice(promptStart);
    assert.deepEqual(
      steps.map((prompt) => messagesRead(prompt)[0]),
      [3, 3, 9, 9, 14],
    );
    assert.equal(appliedEvents.at(-1)?.type, "done");
    assert.equal((await endState(unapplied)).weather, "Fog", "nothing of the first try stays");
    const replied = await reply;
    assert.ok(mainPrompts.length > mainPromptCount, replied?.body);

    // An end that cannot be saved whole is not saved at all, and the screen shows none of it. That holds for a reply
    // with a state, whose game checkpoint stays, and for one without.
    answerTrackers = async (prompt) => storyAnswers(prompt);
    whileSaving = async () => {};
    const characterAgent = (await agents.list()).find((agent) => agent.type === "character-tracker")!;
    const drawPortraits = { autoGenerateAvatars: true, imageConnectionId: connection.id };
    await agents.update(characterAgent.id, { settings: { changeOutfitsFromStory: true, ...drawPortraits } });
    // The save's context asks once too.
    failAt = [6, 6];
    for (const hasState of [true, false]) {
      const unsaved = await backfillChat();
      await chats.patchMetadata(unsaved.id, { activeAgentIds: [...backfillTypes, "hierarchical-maps"] });
      const ofChat = eq(gameCheckpoints.chatId, unsaved.id);
      if (hasState) {
        const { id: snapshotId } = (await stateStore.getLatest(unsaved.id))!;
        await db.insert(gameCheckpoints).values({
          id: "backfill-checkpoint",
          chatId: unsaved.id,
          snapshotId,
          messageId: unsaved.last,
          label: "Before",
          triggerType: "manual",
          createdAt: new Date().toISOString(),
        });
      } else await db.delete(gameStateSnapshots).where(eq(gameStateSnapshots.chatId, unsaved.id));
      const before = {
        ...(await unsaved.contents()),
        checkpoints: await db.select().from(gameCheckpoints).where(ofChat),
      };
      assert.equal(before.checkpoints.length, hasState ? 1 : 0);
      applied = 1;
      const unsavedEvents = await backfill(unsaved.id, { keepFilled: false });
      assert.equal(applied, 6);
      assert.equal(unsavedEvents.at(-1)?.type, "error");
      assert.match(unsavedEvents.at(-1)!.data, /could not be saved, so nothing has changed/);
      assert.ok(!unsavedEvents.some((event) => event.type === "game_state_patch"));
      const after = {
        ...(await unsaved.contents()),
        checkpoints: await db.select().from(gameCheckpoints).where(ofChat),
      };
      assert.deepEqual(JSON.parse(after.chat!.metadata), JSON.parse(before.chat!.metadata));
      assert.deepEqual({ ...after, chat: null }, { ...before, chat: null });
    }
    // Portraits are drawn once everything is saved.
    failAt = [0, 0];
    assert.equal(portraitRequests, 0);
    await backfill((await backfillChat()).id);
    for (let waited = 0; waited < 100 && portraitRequests === 0; waited++) await sleep(50);
    assert.ok(portraitRequests > 0);
    await agents.update(characterAgent.id, { settings: { changeOutfitsFromStory: true } });
  } finally {
    removeFailingProjection();
  }
  answerTrackers = answerFailing;

  // The second failure ends the run, and nothing of it is saved.
  const failed = await backfillChat();
  refusals = 2;
  refusedPrompts.length = 0;
  const failedEvents = await backfill(failed.id);
  assert.equal(refusedPrompts.length, 2);
  const failure = failedEvents.at(-1)!;
  assert.equal(failure.type, "error");
  assert.match(failure.data, /could not read messages 14-14, so nothing was saved/);
  assert.partialDeepStrictEqual(failure.trackerBackfill, { from: 14, to: 14 });
  assert.deepEqual(await failed.contents(), failed.before);

  // So do a step that is larger than the model's context, and a tracker whose connection is gone.
  refusals = 0;
  const connectionStore = createConnectionsStorage(db);
  await connectionStore.update(connection.id, { maxContext: 4000 });
  const tooLong = await backfillChat();
  promptStart = trackerPrompts.length;
  const tooLongFailure = (await backfill(tooLong.id, { lastMessages: 8 })).at(-1)!;
  assert.match(tooLongFailure.data, /messages 7-11, .*exceeds the context cap/);
  assert.equal(trackerPrompts.length, promptStart, "nothing is sent without its oldest messages");
  assert.deepEqual(await tooLong.contents(), tooLong.before);
  assert.equal((await backfill(tooLong.id, { lastMessages: 5 })).at(-1)?.type, "done", "shorter messages fit");
  await connectionStore.update(connection.id, { maxContext: connection.maxContext });
  const questAgent = (await agents.list()).find((agent) => agent.type === "quest")!;
  await agents.update(questAgent.id, { connectionId: "deleted-connection" });
  const disconnected = await backfillChat();
  const disconnectedEvents = await backfill(disconnected.id);
  assert.partialDeepStrictEqual(disconnectedEvents.at(-1)!.trackerBackfill, { from: 3, to: 8 });
  assert.deepEqual(await disconnected.contents(), disconnected.before);
  await agents.update(questAgent.id, { connectionId: connection.id });

  // So does a Stop.
  const stopped = await backfillChat();
  let asked = 0;
  answerTrackers = async (prompt) => {
    if (++asked === 2) {
      const stop = await app.inject({
        method: "POST",
        url: "/api/generate/abort",
        payload: { chatId: stopped.id, agentsOnly: true },
      });
      assert.equal(stop.json().aborted, true, stop.body);
    }
    return storyAnswers(prompt);
  };
  const stoppedEvents = await backfill(stopped.id);
  assert.equal(asked, 2, "no step starts after a Stop");
  assert.ok(!stoppedEvents.some((event) => event.type === "done" || event.type === "agent_result"));
  assert.deepEqual(await stopped.contents(), stopped.before);

  // Only the built-in trackers, and only steps they can run.
  for (const payload of [
    { agentTypes: ["quest", "custom-context-fixture"], trackerBackfill: {} },
    { agentTypes: ["quest"], trackerBackfill: { stepMessages: 4 } },
    { agentTypes: ["quest"], trackerBackfill: { stepMessages: 101 } },
    { agentTypes: ["quest"], trackerBackfill: { lastMessages: 0 } },
  ]) {
    const refused = await app.inject({
      method: "POST",
      url: "/api/generate/retry-agents",
      payload: { chatId: stopped.id, ...payload },
    });
    assert.equal(refused.statusCode, 400, refused.body);
  }
} finally {
  await provider.close();
  await app.close();
  await store.remove();
}
console.log(
  "Real generation/retry preserve tracker increments, explicit removals, locks, legacy arrays, and prior context.",
);
