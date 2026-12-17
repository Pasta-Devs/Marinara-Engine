// Agent retries: which failed results are retried automatically, a retry cancelled during setup stops before it
// writes anything, Character Tracker retries preserve historical disabled fields and enforce global field toggles,
// and a Guided CYOA re-roll's direction is checked, trimmed and bounded before it reaches the CYOA prompt.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "marinara-agent-retry-"));
process.env.DATA_DIR = directory;
process.env.FILE_STORAGE_DIR = join(directory, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const require = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const { parseCyoaGuidance } = await import("../../../packages/server/src/routes/generate/retry-agents-route.js");
const { runRetrySetupPhase } =
  await import("../../../packages/server/src/services/generation/agent-retry/run-agent-retry.js");
const { shouldAutomaticallyRetryAgentResult } =
  await import("../../../packages/server/src/routes/generate/agent-result-capabilities.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { OpenAIProvider } = await import("../../../packages/server/src/services/llm/providers/openai.provider.js");
const { characterDataSchema, replaceBuiltInAgentDefinitions } = await import("../../../packages/shared/dist/index.js");

assert.equal(
  shouldAutomaticallyRetryAgentResult({ success: false, error: "The operation was aborted due to timeout" }),
  false,
  "timed-out agents should settle as failures instead of starting another full timeout window",
);
assert.equal(
  shouldAutomaticallyRetryAgentResult({ success: false, error: "Agent returned invalid JSON" }),
  true,
  "ordinary agent failures should retain the existing one-time automatic retry",
);
assert.equal(
  shouldAutomaticallyRetryAgentResult({ success: true, error: null }),
  false,
  "successful agents should never enter the automatic retry queue",
);
const preAbortedRetrySetup = new AbortController();
preAbortedRetrySetup.abort();
let preAbortedRetrySetupRan = false;
await assert.rejects(
  runRetrySetupPhase(preAbortedRetrySetup.signal, async () => {
    preAbortedRetrySetupRan = true;
  }),
  /aborted/iu,
);
assert.equal(preAbortedRetrySetupRan, false, "A cancelled retry must not start another setup phase");
let releaseRetrySetupPhase: () => void = () => undefined;
let markRetrySetupPhaseStarted: () => void = () => undefined;
const retrySetupPhaseStarted = new Promise<void>((resolve) => {
  markRetrySetupPhaseStarted = resolve;
});
const inFlightRetrySetupAbort = new AbortController();
const inFlightRetrySetup = runRetrySetupPhase(inFlightRetrySetupAbort.signal, async () => {
  markRetrySetupPhaseStarted();
  await new Promise<void>((resolve) => {
    releaseRetrySetupPhase = resolve;
  });
});
await retrySetupPhaseStarted;
inFlightRetrySetupAbort.abort();
releaseRetrySetupPhase();
await assert.rejects(
  inFlightRetrySetup,
  /aborted/iu,
  "A retry cancelled during setup must stop before the next write or event",
);

// #10425: a Guided re-roll's direction is a string, trimmed, bounded, and only for a re-roll of CYOA alone.
assert.equal(parseCyoaGuidance(undefined, ["cyoa"]), undefined);
assert.equal(parseCyoaGuidance(" \n\t ", ["cyoa"]), undefined, "blank guidance means none");
assert.equal(parseCyoaGuidance("  Sneak past.  ", ["cyoa"]), "Sneak past.");
assert.equal(parseCyoaGuidance("x".repeat(2500), ["cyoa"])?.length, 2000, "guidance is capped at 2,000 characters");
assert.equal(parseCyoaGuidance(42, ["cyoa"]), null, "non-string guidance is rejected");
assert.equal(parseCyoaGuidance("Sneak past.", ["character-tracker"]), null, "guidance needs a CYOA re-roll");
assert.equal(
  parseCyoaGuidance("Sneak past.", ["cyoa", "expression"]),
  null,
  "guidance is refused when another agent re-rolls with CYOA and could share its batch prompt",
);

replaceBuiltInAgentDefinitions([
  {
    id: "character-tracker",
    name: "Character Tracker",
    description: "Retry fixture",
    category: "tracker",
    phase: "post_processing",
  },
  {
    id: "cyoa",
    name: "CYOA Choices",
    description: "Retry fixture",
    category: "misc",
    phase: "post_processing",
  },
  ...["world-state", "persona-stats", "quest", "custom-tracker"].map((id) => ({
    id,
    name: id,
    description: "Retry fixture",
    category: "tracker" as const,
    phase: "post_processing" as const,
  })),
]);

const prompts: string[] = [];
let nextAgentResponse = "{}";
OpenAIProvider.prototype.chatComplete = async (messages) => {
  prompts.push(messages.map((message) => String(message.content)).join("\n"));
  return {
    content: nextAgentResponse,
    toolCalls: [],
    finishReason: "stop",
    usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
  };
};

const db = await getDB();
const chats = createChatsStorage(db);
const agents = createAgentsStorage(db);
const gameStates = createGameStateStorage(db);
const app = require("fastify")();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });

try {
  const connection = await createConnectionsStorage(db).create({
    name: "Retry fixture",
    provider: "custom",
    baseUrl: "http://127.0.0.1:1/v1",
    model: "fixture",
    apiKey: "fixture",
  });
  const char = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Alice" }));
  assert(connection && char);

  const builtInTracker = await agents.create({
    type: "character-tracker",
    name: "Character Tracker",
    phase: "post_processing",
    connectionId: connection.id,
    promptTemplate:
      'Return JSON: { "presentCharacters": [ { "name": "string", "mood": "string", "thoughts": "string|null", "stats": [] } ] }',
    settings: {
      resultType: "character_tracker_update",
      characterFieldsOff: ["stats", "thoughts"],
      defaultCustomFields: ["Bond"],
      batchWithOtherAgents: false,
    },
  });
  const customTracker = await agents.create({
    type: "custom-char-tracker",
    name: "Custom Char Tracker",
    phase: "post_processing",
    connectionId: connection.id,
    promptTemplate:
      'CUSTOM_SCHEMA_MARKER Return JSON: { "presentCharacters": [ { "name": "string", "mood": "string", "thoughts": "string" } ] }',
    settings: {
      resultType: "character_tracker_update",
      capabilities: ["edit_trackers"],
      batchWithOtherAgents: false,
    },
  });
  assert(builtInTracker && customTracker);

  const chat = await chats.create({
    name: "Tracker retry fields",
    mode: "roleplay",
    characterIds: [char.id],
    connectionId: connection.id,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, {
    enableAgents: true,
    enableTools: false,
    activeAgentIds: ["character-tracker", "custom-char-tracker"],
  });

  const msg1 = await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    content: "Old Tobin sits by the fire.",
  });
  const msg2 = await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    content: "Old Tobin returns to the hall.",
  });
  assert(msg1 && msg2);

  // Earlier snapshot had Old Tobin with HP stats and thoughts; current target snapshot does not include Old Tobin.
  await gameStates.create({
    chatId: chat.id,
    messageId: msg1.id,
    swipeIndex: 0,
    committed: true,
    date: null,
    time: null,
    location: null,
    weather: null,
    temperature: null,
    presentCharacters: [
      {
        characterId: "npc-tobin",
        name: "Old Tobin",
        emoji: "🧔",
        mood: "grumpy",
        appearance: null,
        outfit: null,
        thoughts: "Stored Tobin thought",
        customFields: {},
        stats: [{ name: "HP", value: 7, max: 10 }],
      },
    ],
    recentEvents: [],
    playerStats: null,
    personaStats: null,
  });
  await gameStates.create({
    chatId: chat.id,
    messageId: msg2.id,
    swipeIndex: 0,
    date: null,
    time: null,
    location: null,
    weather: null,
    temperature: null,
    presentCharacters: [
      {
        characterId: char.id,
        name: "Alice",
        emoji: "🙂",
        mood: "calm",
        appearance: null,
        outfit: null,
        thoughts: "Stored Alice thought",
        customFields: {},
        stats: [],
      },
    ],
    recentEvents: [],
    playerStats: null,
    personaStats: null,
  });

  // Case 1 (#10266): Retrying Character Tracker brings back Old Tobin while Stats is off;
  // prompt history omits stats, but persistence restores historical HP from unfiltered history.
  prompts.length = 0;
  nextAgentResponse = JSON.stringify({
    presentCharacters: [
      { name: "Alice", mood: "calm" },
      { name: "Old Tobin", mood: "alert" },
    ],
  });
  const builtInRetry = await app.inject({
    method: "POST",
    url: "/api/generate/retry-agents",
    payload: { chatId: chat.id, messageId: msg2.id, agentTypes: ["character-tracker"] },
  });
  assert.equal(builtInRetry.statusCode, 200, builtInRetry.body);
  assert(!builtInRetry.body.includes('"type":"error"'), builtInRetry.body);
  assert.equal(prompts.length, 1);
  assert.match(prompts[0]!, /<character_tracker_history>[\s\S]*Old Tobin/u, "history reaches the tracker prompt");
  assert.doesNotMatch(prompts[0]!, /"HP"/u, "disabled stats stay out of the prompt history");
  assert.doesNotMatch(prompts[0]!, /Stored Tobin thought/u, "disabled thoughts stay out of the prompt history");

  const snapAfterBuiltIn = await gameStates.getByChatAndMessage(chat.id, msg2.id, 0);
  const charsAfterBuiltIn = JSON.parse(String(snapAfterBuiltIn?.presentCharacters ?? "[]")) as Array<
    Record<string, unknown>
  >;
  const tobin = charsAfterBuiltIn.find((entry) => entry.name === "Old Tobin");
  assert(tobin, "returning NPC should be saved in target snapshot");
  assert.deepEqual(
    tobin.stats,
    [{ name: "HP", value: 7, max: 10 }],
    "returning NPC must preserve historical disabled stats on retry",
  );
  assert.equal(tobin.thoughts, "Stored Tobin thought", "returning NPC must preserve historical disabled thoughts");

  // Case 2 (#10266): Retrying ONLY a custom agent keeps its schema unchanged, blocks overwriting disabled thoughts,
  // and still loads unfiltered history so a returning NPC absent from the target snapshot keeps disabled stats and is not treated as new.
  await gameStates.updateByMessage(msg2.id, 0, chat.id, {
    presentCharacters: [
      {
        characterId: char.id,
        name: "Alice",
        emoji: "🙂",
        mood: "calm",
        appearance: null,
        outfit: null,
        thoughts: "Stored Alice thought",
        customFields: {},
        stats: [],
      },
    ],
  } as never);
  prompts.length = 0;
  nextAgentResponse = JSON.stringify({
    presentCharacters: [
      { name: "Alice", mood: "cheerful", thoughts: "Custom overwritten thought" },
      { name: "Old Tobin", mood: "alert", thoughts: "Custom Tobin thought" },
    ],
  });
  const customRetry = await app.inject({
    method: "POST",
    url: "/api/generate/retry-agents",
    payload: { chatId: chat.id, messageId: msg2.id, agentTypes: ["custom-char-tracker"] },
  });
  assert.equal(customRetry.statusCode, 200, customRetry.body);
  assert(!customRetry.body.includes('"type":"error"'), customRetry.body);
  assert.equal(prompts.length, 1);
  assert.match(prompts[0]!, /"thoughts": "string"/u, "custom agent prompt schema stays unchanged");

  const snapAfterCustom = await gameStates.getByChatAndMessage(chat.id, msg2.id, 0);
  const charsAfterCustom = JSON.parse(String(snapAfterCustom?.presentCharacters ?? "[]")) as Array<
    Record<string, unknown>
  >;
  const aliceAfterCustom = charsAfterCustom.find((entry) => entry.name === "Alice");
  const tobinAfterCustom = charsAfterCustom.find((entry) => entry.name === "Old Tobin");
  assert.equal(aliceAfterCustom?.mood, "cheerful");
  assert.equal(
    aliceAfterCustom?.thoughts,
    "Stored Alice thought",
    "custom-agent-only retry must still respect the global Character Tracker's disabled fields",
  );
  assert.deepEqual(
    tobinAfterCustom?.stats,
    [{ name: "HP", value: 7, max: 10 }],
    "custom-agent-only retry must restore historical disabled stats for a returning NPC",
  );
  assert.equal(tobinAfterCustom?.thoughts, "Stored Tobin thought");
  assert.equal(
    tobinAfterCustom?.customFields && "Bond" in (tobinAfterCustom.customFields as Record<string, unknown>),
    false,
    "custom-agent-only retry must recognize a returning NPC from history instead of adding default custom fields",
  );

  // Case 3 (#10425): a Guided CYOA re-roll sends the trimmed, bounded direction to the CYOA prompt;
  // a direction that is not text, or comes with anything but a CYOA-only re-roll, is refused before anything runs.
  await agents.create({
    type: "cyoa",
    name: "CYOA Choices",
    phase: "post_processing",
    connectionId: connection.id,
    promptTemplate: "CYOA_FIXTURE Return JSON choices.",
    settings: { resultType: "cyoa_choices", batchWithOtherAgents: false },
  });
  await chats.patchMetadata(chat.id, { activeAgentIds: ["character-tracker", "custom-char-tracker", "cyoa"] });
  prompts.length = 0;
  for (const payload of [
    { chatId: chat.id, agentTypes: ["cyoa"], cyoaGuidance: 42 },
    { chatId: chat.id, agentTypes: ["character-tracker"], cyoaGuidance: "Sneak past." },
    { chatId: chat.id, agentTypes: ["cyoa", "character-tracker"], cyoaGuidance: "Sneak past." },
  ]) {
    const refused = await app.inject({ method: "POST", url: "/api/generate/retry-agents", payload });
    assert.equal(refused.statusCode, 400, refused.body);
  }
  assert.equal(prompts.length, 0, "a refused guided re-roll runs no agent");

  nextAgentResponse = JSON.stringify({ choices: [{ label: "Sneak", text: "I slip past the guard." }] });
  const guidedRetry = await app.inject({
    method: "POST",
    url: "/api/generate/retry-agents",
    payload: { chatId: chat.id, agentTypes: ["cyoa"], cyoaGuidance: `  GUIDED_START${"x".repeat(2500)}  ` },
  });
  assert.equal(guidedRetry.statusCode, 200, guidedRetry.body);
  assert(!guidedRetry.body.includes('"type":"error"'), guidedRetry.body);
  assert.equal(prompts.length, 1);
  const guidance =
    /<cyoa_guidance>\nThe player wants this set of choices to follow their guidance:\n([^\n]*)\n<\/cyoa_guidance>/u.exec(
      prompts[0]!,
    )?.[1];
  assert.ok(guidance?.startsWith("GUIDED_START"), "the CYOA prompt gets the trimmed direction");
  assert.equal(guidance?.length, 2000, "the CYOA prompt gets at most 2,000 characters of it");

  prompts.length = 0;
  const plainRetry = await app.inject({
    method: "POST",
    url: "/api/generate/retry-agents",
    payload: { chatId: chat.id, agentTypes: ["cyoa"], cyoaGuidance: "   " },
  });
  assert.equal(plainRetry.statusCode, 200, plainRetry.body);
  assert.equal(prompts.length, 1);
  assert.doesNotMatch(prompts[0]!, /cyoa_guidance/u, "blank guidance is a plain re-roll");

  // Case 4: a tracker retry in a chat with no assistant reply yet still saves to the chat's latest snapshot.
  const unanchoredChat = await chats.create({
    name: "Tracker retry without a reply",
    mode: "roleplay",
    characterIds: [char.id],
    connectionId: connection.id,
  });
  assert(unanchoredChat);
  await chats.patchMetadata(unanchoredChat.id, {
    enableAgents: true,
    enableTools: false,
    activeAgentIds: ["character-tracker"],
  });
  await chats.createMessage({ chatId: unanchoredChat.id, role: "user", content: "Alice waves from the doorway." });
  prompts.length = 0;
  nextAgentResponse = JSON.stringify({ presentCharacters: [{ name: "Alice", mood: "bright" }] });
  const unanchoredRetry = await app.inject({
    method: "POST",
    url: "/api/generate/retry-agents",
    payload: { chatId: unanchoredChat.id, agentTypes: ["character-tracker"] },
  });
  assert.equal(unanchoredRetry.statusCode, 200, unanchoredRetry.body);
  assert(!unanchoredRetry.body.includes('"type":"error"'), unanchoredRetry.body);
  assert.equal(prompts.length, 1);
  const unanchoredSnapshot = await gameStates.getLatest(unanchoredChat.id);
  const unanchoredCharacters = JSON.parse(String(unanchoredSnapshot?.presentCharacters ?? "[]")) as Array<
    Record<string, unknown>
  >;
  assert.equal(
    unanchoredCharacters.find((entry) => entry.name === "Alice")?.mood,
    "bright",
    "a tracker retry without an assistant reply must still save its characters",
  );
  // The other trackers save to the same snapshot without a reply too.
  const unanchoredTrackers = [
    {
      type: "world-state",
      resultType: "game_state_update",
      reply: { location: "The harbour", weather: "Rain" },
      saved: (row: Record<string, unknown>) => row.location,
      expected: "The harbour",
    },
    {
      type: "persona-stats",
      resultType: "persona_stats_update",
      reply: { status: "Soaked" },
      saved: (row: Record<string, unknown>) => JSON.parse(String(row.playerStats ?? "{}")).status,
      expected: "Soaked",
    },
    {
      type: "quest",
      resultType: "quest_update",
      reply: { updates: [{ questName: "Find the lighthouse key", action: "create", objectives: [] }] },
      saved: (row: Record<string, unknown>) => JSON.parse(String(row.playerStats ?? "{}")).activeQuests?.[0]?.name,
      expected: "Find the lighthouse key",
    },
    {
      type: "custom-tracker",
      resultType: "custom_tracker_update",
      reply: { fields: [{ name: "Lantern", value: "lit" }] },
      saved: (row: Record<string, unknown>) =>
        JSON.parse(String(row.playerStats ?? "{}")).customTrackerFields?.find(
          (field: { name?: string }) => field.name === "Lantern",
        )?.value,
      expected: "lit",
    },
  ];
  for (const tracker of unanchoredTrackers) {
    await agents.create({
      type: tracker.type,
      name: tracker.type,
      phase: "post_processing",
      connectionId: connection.id,
      promptTemplate: "Return JSON.",
      settings: { resultType: tracker.resultType, batchWithOtherAgents: false },
    });
  }
  await chats.patchMetadata(unanchoredChat.id, {
    activeAgentIds: ["character-tracker", ...unanchoredTrackers.map((tracker) => tracker.type)],
  });
  for (const tracker of unanchoredTrackers) {
    prompts.length = 0;
    nextAgentResponse = JSON.stringify(tracker.reply);
    const retry = await app.inject({
      method: "POST",
      url: "/api/generate/retry-agents",
      payload: { chatId: unanchoredChat.id, agentTypes: [tracker.type] },
    });
    assert.equal(retry.statusCode, 200, retry.body);
    assert(!retry.body.includes('"type":"error"'), retry.body);
    assert.equal(prompts.length, 1, `${tracker.type} ran once`);
    const row = (await gameStates.getLatest(unanchoredChat.id)) as Record<string, unknown> | null;
    assert.equal(
      row ? tracker.saved(row) : undefined,
      tracker.expected,
      `a ${tracker.type} retry without an assistant reply must still save its result`,
    );
  }
} finally {
  await app.close();
  await closeDB();
  rmSync(directory, { recursive: true, force: true });
}
