import assert from "node:assert/strict";
import {
  executeAgent,
  executeAgentBatch,
  resolveAgentResultType,
} from "../../../packages/server/src/services/agents/agent-executor.js";
import {
  createAgentPipeline,
  type ResolvedAgent,
} from "../../../packages/server/src/services/agents/agent-pipeline.js";
import {
  resolveAgentPipelineAgents,
  resolveAgentsDefaultConnectionId,
} from "../../../packages/server/src/services/generation/agent-resolution.js";
import { summarizeAgentModels } from "../../../packages/server/src/services/generation/agent-model-summary.js";
import { promptPreviewForAgents } from "../../../packages/server/src/services/generation/agent-prompt-runtime.js";
import {
  withConnectionFallbackProvider,
  type FallbackConnection,
} from "../../../packages/server/src/services/llm/connection-fallback-provider.js";
import {
  applySpotifyAgentPlaybackFallbacks,
  type SpotifyRuntimeAgent,
} from "../../../packages/server/src/services/generation/spotify-agent-runtime.js";
import { buildLlamaArgs } from "../../../packages/server/src/services/sidecar/sidecar-launch-plan.js";
import {
  BaseLLMProvider,
  estimateMessagesTokens,
  fitMessagesToContext,
  LLMHttpError,
  type ChatCompletionResult,
  type ChatMessage,
  type ChatOptions,
} from "../../../packages/server/src/services/llm/base-provider.js";
import type { GenerationFallbackNotice } from "../../../packages/shared/src/types/generation-integration.js";
import { agentResultTypeSchema } from "../../../packages/shared/src/schemas/agent.schema.js";
import { resolveTrackerRowsUpdate } from "../../../packages/shared/src/utils/tracker-updates.js";
import {
  buildLockedInventoryTrackerPatch,
  buildLockedPlayerStatsArrayPatch,
  resolveTrackerGroupUpdate,
} from "../../../packages/server/src/routes/generate/generate-route-utils.js";
import {
  applyTrackerFieldLocksToGameStatePatch,
  characterTrackerLockKey,
  customTrackerLockKey,
} from "../../../packages/shared/src/utils/tracker-field-locks.js";
import {
  AGENT_RESULT_TYPE_VALUES,
  getAgentContextSources,
  type AgentContext,
  type AgentResult,
} from "../../../packages/shared/src/types/agent.js";

const namedRows = [
  { name: "Health", value: 0 },
  { name: "Mood", value: "" },
];
const malformedRows = [{}, null, [], { name: "  " }, { name: 42 }, "bad row"];
const currentCharacters = [
  { characterId: "a", name: "Alice", mood: "calm" },
  { characterId: "b", name: "Bob", mood: "annoyed" },
  { characterId: "c", name: "Carol", mood: "sleepy" },
];
const characterLocks = {
  presentCharacters: currentCharacters,
  fieldLocks: { [characterTrackerLockKey(currentCharacters[1] as any, 1, "mood")]: true },
} as any;
const nextCharacters = resolveTrackerGroupUpdate(
  [{ characterId: "a", name: "Alice", mood: "excited" }, {}, { name: "NewGuy", mood: "scared" }],
  currentCharacters,
  characterLocks,
  "presentCharacters",
);
assert.deepEqual(
  applyTrackerFieldLocksToGameStatePatch({ presentCharacters: nextCharacters }, characterLocks).presentCharacters,
  [{ characterId: "a", name: "Alice", mood: "excited" }, currentCharacters[1], { name: "NewGuy", mood: "scared" }],
  "A blank placeholder cannot shift a locked character onto a new character",
);
assert.deepEqual(
  resolveTrackerRowsUpdate([{ characterId: "npc-1", mood: "wary" }], [], "characterId"),
  [{ characterId: "npc-1", mood: "wary" }],
  "ID-only character rows keep their legacy array behavior",
);
for (const values of [
  [...namedRows, ...malformedRows],
  resolveTrackerRowsUpdate({ updates: malformedRows }, [...namedRows, ...malformedRows])!,
]) {
  assert.deepEqual(
    buildLockedPlayerStatsArrayPatch({ field: "customTrackerFields", values, snapshot: null, lockState: null }).values,
    namedRows,
  );
}
const currentFields = [
  { name: "First", value: 1 },
  { name: "Locked", value: 2 },
  { name: "Last", value: 3 },
];
const customLocks = {
  playerStats: { customTrackerFields: currentFields },
  fieldLocks: { [customTrackerLockKey(currentFields[1]!, "value", 1)]: true },
} as any;
assert.deepEqual(
  buildLockedPlayerStatsArrayPatch({
    field: "customTrackerFields",
    values: [{ name: "First", value: 4 }, null, { name: "New field", value: 5 }],
    snapshot: { playerStats: JSON.stringify(customLocks.playerStats) },
    lockState: customLocks,
  }).values,
  [{ name: "First", value: 4 }, currentFields[1], { name: "New field", value: 5 }],
  "Custom rows are cleaned only after positional locks have been applied",
);
assert.deepEqual(
  resolveTrackerRowsUpdate(
    { updates: [{ characterId: "alice", mood: "happy" }] },
    [{ characterId: "alice", name: "Alice" }],
    "characterId",
  ),
  [{ characterId: "alice", name: "Alice", mood: "happy" }],
  "ID-only character updates keep the existing name",
);
class RecordingProvider extends BaseLLMProvider {
  calls = 0;
  options: ChatOptions[] = [];
  messages: ChatMessage[][] = [];

  constructor(private readonly content = JSON.stringify({ text: "ok" })) {
    super("http://localhost", "");
  }

  async *chat(_messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<string, void, unknown> {
    return;
  }

  override async chatComplete(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
    this.calls += 1;
    this.messages.push(messages);
    this.options.push(options);
    return {
      content: this.content,
      toolCalls: [],
      finishReason: "stop",
      usage: { promptTokens: 100, completionTokens: 12, totalTokens: 112 },
    };
  }
}

class ConcurrencyRecordingProvider extends RecordingProvider {
  activeCalls = 0;
  maxActiveCalls = 0;

  override async chatComplete(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
    this.activeCalls += 1;
    this.maxActiveCalls = Math.max(this.maxActiveCalls, this.activeCalls);
    try {
      await new Promise((resolve) => setTimeout(resolve, 20));
      return await super.chatComplete(messages, options);
    } finally {
      this.activeCalls -= 1;
    }
  }
}

const makeAgent = (type: string, resultType = "context_injection"): ResolvedAgent => ({
  id: type,
  type,
  name: type,
  phase: "post_processing",
  promptTemplate: `${type} prompt`,
  connectionId: "connection-1",
  settings: { resultType, contextSize: 4, maxTokens: 512 },
  isCustomAgent: false,
  provider: new RecordingProvider(),
  model: "agent-model",
});

const context: AgentContext = {
  chatId: "agent-runtime-regression",
  chatMode: "roleplay",
  recentMessages: [],
  characters: [],
  persona: null,
  memory: {},
  writableLorebookIds: null,
  chatSummary: null,
  streaming: false,
};

// This test oracle intentionally duplicates the public compatibility contract so
// coordinated production changes cannot make a breaking vocabulary edit invisible.
const EXPECTED_AGENT_RESULT_TYPE_VALUES = [
  "game_state_update",
  "text_rewrite",
  "sprite_change",
  "echo_message",
  "quest_update",
  "image_prompt",
  "context_injection",
  "continuity_check",
  "director_event",
  "lorebook_update",
  "character_card_update",
  "character_card_create",
  "background_change",
  "character_tracker_update",
  "persona_stats_update",
  "custom_tracker_update",
  "inventory_tracker_update",
  "spotify_control",
  "youtube_control",
  "local_music_control",
  "haptic_command",
  "cyoa_choices",
  "secret_plot",
  "game_master_narration",
  "party_action",
  "game_map_update",
  "game_state_transition",
  "prompt_patch",
  "character_activity_update",
  "frontend_theme_update",
  "about_me_update",
  "memory_nag",
] as const;

assert.deepEqual(
  AGENT_RESULT_TYPE_VALUES,
  EXPECTED_AGENT_RESULT_TYPE_VALUES,
  "agent result vocabulary must retain its exact public values and order",
);
assert.deepEqual(
  agentResultTypeSchema.options,
  EXPECTED_AGENT_RESULT_TYPE_VALUES,
  "agent result schema must retain the public vocabulary order",
);
assert.equal(
  agentResultTypeSchema.safeParse("unrecognized_result_type").success,
  false,
  "agent result schema must reject unknown values",
);
for (const resultType of AGENT_RESULT_TYPE_VALUES) {
  assert.equal(agentResultTypeSchema.safeParse(resultType).success, true, `${resultType} must be schema-accepted`);
  assert.equal(
    resolveAgentResultType({ type: "custom-agent", settings: { resultType } }),
    resultType,
    `${resultType} must be runtime-admitted`,
  );
}
assert.equal(
  resolveAgentResultType({ type: "world-state", settings: { resultType: "unrecognized_result_type" } }),
  "game_state_update",
  "an unknown configured result type should retain its built-in mapping fallback",
);
assert.equal(
  resolveAgentResultType({ type: "custom-agent", settings: { resultType: "unrecognized_result_type" } }),
  "context_injection",
  "an unknown configured result type should fall back to context injection when unmapped",
);

const defaultTemperatureProvider = new RecordingProvider();
await executeAgent(makeAgent("temperature-default"), context, defaultTemperatureProvider, "agent-model");
assert.equal(defaultTemperatureProvider.options[0]?.temperature, 0.7, "unset agent temperature should default to 0.7");

const configuredTemperatureProvider = new RecordingProvider();
await executeAgent(
  {
    ...makeAgent("temperature-configured"),
    temperature: 0.5,
    enabledParameters: { temperature: true },
  },
  context,
  configuredTemperatureProvider,
  "agent-model",
);
assert.equal(configuredTemperatureProvider.options[0]?.temperature, 0.5);
assert.equal(configuredTemperatureProvider.options[0]?.enabledParameters?.temperature, true);

const disabledTemperatureProvider = new RecordingProvider();
await executeAgent(
  {
    ...makeAgent("temperature-disabled"),
    temperature: 0.5,
    enabledParameters: { temperature: false },
  },
  context,
  disabledTemperatureProvider,
  "agent-model",
);
assert.equal(disabledTemperatureProvider.options[0]?.temperature, undefined);

// #12150: agents read whole messages, so the chat's last turn can be larger than a small window. That turn also holds
// the agent's request: its chat text gives way, never the agent's instructions or the request.
const longTurnProvider = new RecordingProvider();
await executeAgent(
  { ...makeAgent("long-turn"), promptTemplate: `AGENT_RULES ${"rule ".repeat(800)}RULES_END` },
  {
    ...context,
    mainResponse: "The reply being read.",
    recentMessages: [
      { role: "user", content: "OLDEST_TURN" },
      { role: "assistant", content: "OLD_REPLY" },
      { role: "user", content: `LONG_TURN ${"word ".repeat(3_500)}` },
    ],
  },
  longTurnProvider,
  "agent-model",
);
const longTurnMessages = longTurnProvider.messages[0]!;
const longTurnTokens = estimateMessagesTokens(longTurnMessages);
const longTurnReply = Math.floor(longTurnTokens / 2);
const fittedLongTurn = fitMessagesToContext(longTurnMessages, {
  maxContext: longTurnTokens,
  maxTokens: longTurnReply,
});
assert.equal(fittedLongTurn.messages[0]!.content, longTurnMessages[0]!.content, "the agent's instructions stay whole");
const fittedRequest = fittedLongTurn.messages.at(-1)!.content;
assert.match(fittedRequest, /^LONG_TURN word/u, "the start of the long turn is kept");
assert.match(fittedRequest, /The reply being read\.[\s\S]*Now return the requested format\(s\)\./u);
assert.ok(fittedLongTurn.estimatedTokensAfter <= fittedLongTurn.inputBudget, "the prompt fits");
assert.ok(fittedLongTurn.maxTokens! > longTurnTokens / 5, "the reply keeps almost a quarter of the window");
const roomyLongTurn = fitMessagesToContext(longTurnMessages, {
  maxContext: Math.floor(longTurnTokens * 1.45),
  maxTokens: longTurnReply,
});
assert.ok(roomyLongTurn.maxTokens! < longTurnReply);
assert.equal(
  roomyLongTurn.messages.at(-1)!.content,
  longTurnMessages.at(-1)!.content,
  "a smaller reply comes before a shortened turn",
);

// Agents whose prompt holds the chat as one block had their own cuts at 1,200 to 6,000 characters.
for (const type of ["knowledge-retrieval", "spotify", "expression"]) {
  const blockProvider = new RecordingProvider();
  const long = (name: string) => `${name}_START ${"word ".repeat(2_000)}${name}_END`;
  await executeAgent(
    makeAgent(type),
    {
      ...context,
      mainResponse: long("REPLY"),
      recentMessages: [
        { role: "assistant", content: long("EARLIER") },
        { role: "user", content: long("USER") },
      ],
    },
    blockProvider,
    "agent-model",
  );
  const [system, user] = blockProvider.messages[0]!;
  for (const name of type === "knowledge-retrieval" ? ["EARLIER", "USER"] : ["EARLIER", "USER", "REPLY"]) {
    assert.ok(user!.content.includes(long(name)), `${type} reads ${name} whole`);
  }
  const blockTokens = estimateMessagesTokens([system!, user!]);
  const fittedBlock = fitMessagesToContext([system!, user!], {
    maxContext: Math.floor(blockTokens * 0.7),
    maxTokens: Math.floor(blockTokens * 0.2),
  });
  assert.equal(fittedBlock.messages[0]!.content, system!.content, `${type} keeps its instructions on a small window`);
  assert.ok(fittedBlock.messages[1]!.content.endsWith(user!.content.slice(-200)), `${type} keeps its request`);
  assert.ok(fittedBlock.estimatedTokensAfter <= fittedBlock.inputBudget, `${type} fits`);
}

// An agent that may edit the writer's prompt reads it whole. On a small window that preview gives way, also when a macro
// before it was flattened, and never the agent's own instructions.
{
  const previewProvider = new RecordingProvider();
  const prompt = [
    { role: "system" as const, content: `PRESET_START ${"rule ".repeat(8_000)}PRESET_END` },
    { role: "user" as const, content: "LATEST_TURN" },
  ];
  await executeAgent(
    {
      ...makeAgent("prompt-editor"),
      settings: { ...makeAgent("prompt-editor").settings, capabilities: { edit_main_prompt: true } },
      promptTemplate: 'EDITOR_RULES {{#if char == "Nobody"}}Only for Nobody.{{/if}} RULES_END',
    },
    { ...context, memory: { ...context.memory, _mainPromptPreview: promptPreviewForAgents(prompt) } },
    previewProvider,
    "agent-model",
  );
  const sent = previewProvider.messages[0]!;
  for (const { content } of prompt) assert.ok(sent[0]!.content.includes(content), "the preview is whole");
  const tokens = estimateMessagesTokens(sent);
  const fitted = fitMessagesToContext(sent, { maxContext: Math.floor(tokens / 2), maxTokens: Math.floor(tokens / 10) });
  const system = fitted.messages[0]!.content;
  assert.match(system, /EDITOR_RULES[\s\S]*RULES_END[\s\S]*<main_generation_prompt_preview>[\s\S]*PRESET_START/u);
  assert.match(system, /LATEST_TURN[\s\S]*<\/main_generation_prompt_preview>/u, "the newest turn stays in the preview");
  assert.ok(!system.includes(prompt[0]!.content), "the preview is what got shorter");
  assert.ok(fitted.estimatedTokensAfter <= fitted.inputBudget, "the prompt fits");
}

const repairedJsonProvider = new RecordingProvider("```json\n{weather: 'rain', nested: {value: 1}");
const repairedJsonResult = await executeAgent(
  makeAgent("world-state", "game_state_update"),
  context,
  repairedJsonProvider,
  "agent-model",
);
assert.equal(repairedJsonResult.success, true, "structured agents should recover repairable JSON without a retry");
assert.equal(repairedJsonProvider.calls, 1, "repairable JSON should not spend another model call");
assert.deepEqual(repairedJsonResult.data, { weather: "rain", nested: { value: 1 } });

// #8643: a rewrite cut off at the output limit (GLM 5.3 always reasons, even when a JSON agent asks it not to, so
// the thinking shares the agent's max tokens) holds only the start of the reply. JSON repair closes its editedText
// as if it were whole, so it used to be applied and the streamed reply became an exact prefix ending mid-sentence.
class CutOffProvider extends RecordingProvider {
  override async chatComplete(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
    return { ...(await super.chatComplete(messages, options)), finishReason: "length" };
  }
}
const fullReply =
  "She steps closer.\n\nRain taps the glass while she decides what to say next, and finally she speaks.";
const cutOffRewrite = '{"editNeeded": true, "editedText": "She steps closer.\\n\\nRain taps the glass while she dec';
for (const agent of [
  makeAgent("prose-guardian", "text_rewrite"),
  { ...makeAgent("custom-rewriter", "text_rewrite"), isCustomAgent: true },
]) {
  const cutOff = await executeAgent(
    agent,
    { ...context, mainResponse: fullReply },
    new CutOffProvider(cutOffRewrite),
    "agent-model",
  );
  assert.equal(cutOff.success, false, `${agent.type}: a rewrite cut off at the output limit must not be applied`);
  assert.match(cutOff.error ?? "", /max tokens/u, `${agent.type}: the failure says how to fix it`);
  // A rewrite agent with tools answers through the tool loop; its cut-off answer is refused the same way.
  const cutOffWithTools = await executeAgent(
    agent,
    { ...context, mainResponse: fullReply },
    new CutOffProvider(cutOffRewrite),
    "agent-model",
    {
      tools: [{ type: "function", function: { name: "look_up", description: "look up", parameters: {} } }],
      executeToolCall: async () => JSON.stringify({ found: "nothing" }),
    },
  );
  assert.equal(cutOffWithTools.success, false, `${agent.type}: a cut-off tool-loop rewrite must not be applied`);

  const whole = await executeAgent(
    agent,
    { ...context, mainResponse: fullReply },
    new RecordingProvider(JSON.stringify({ editNeeded: true, editedText: fullReply.toUpperCase(), changes: [] })),
    "agent-model",
  );
  assert.equal(whole.success, true, `${agent.type}: a finished rewrite still applies`);
  assert.equal((whole.data as { editedText?: string }).editedText, fullReply.toUpperCase());
}
const cutOffTracker = await executeAgent(
  makeAgent("world-state", "game_state_update"),
  context,
  new CutOffProvider('{"weather": "rain"'),
  "agent-model",
);
assert.equal(cutOffTracker.success, true, "other structured agents keep recovering cut-off JSON");

// #11779: JSON repair closes a cut-off lorebook answer the same way. The half-written entry was saved to the book and
// went into every later prompt, and the run counted as successful, so the next one started after it.
type ScriptedReply = Partial<Pick<ChatCompletionResult, "content" | "finishReason" | "toolCalls">>;
class ScriptedProvider extends RecordingProvider {
  constructor(private readonly replies: ScriptedReply[]) {
    super();
  }

  override async chatComplete(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
    const reply = this.replies[this.calls];
    assert.ok(reply, `unexpected model call ${this.calls + 1}`);
    return { ...(await super.chatComplete(messages, options)), ...reply };
  }
}
const lorebookUpdate = {
  updates: [
    { action: "create", entryName: "River Ford", content: "Shallow in summer.", keys: ["ford"] },
    { action: "create", entryName: "Old Mill", content: "Burned down on the third night.", keys: ["mill"] },
  ],
};
const cutOffAfter = (json: string, text: string) => json.slice(0, json.indexOf(text) + text.length);
const cutOffLorebookUpdate = cutOffAfter(JSON.stringify(lorebookUpdate), "Burned down on");
const customLorebookAgent = { ...makeAgent("custom-lorebook", "lorebook_update"), isCustomAgent: true };
const assertLorebookCutOffRefused = (result: AgentResult, label: string) => {
  assert.equal(result.success, false, `${label}: a cut-off lorebook update must not be saved`);
  assert.match(result.error ?? "", /nothing from it was saved to the lorebook/u, `${label}: the failure says so`);
  assert.match(result.error ?? "", /max tokens/u, `${label}: the failure says how to fix it`);
};
const lookUpCall = { id: "look-up-1", type: "function" as const, function: { name: "look_up", arguments: "{}" } };
const lookUpTools = {
  tools: [{ type: "function" as const, function: { name: "look_up", description: "look up", parameters: {} } }],
  executeToolCall: async () => JSON.stringify({ found: "nothing" }),
};
for (const agent of [makeAgent("lorebook-keeper", "lorebook_update"), customLorebookAgent]) {
  const cutOffReply = { content: cutOffLorebookUpdate, finishReason: "length" };
  const single = new ScriptedProvider([cutOffReply]);
  assertLorebookCutOffRefused(await executeAgent(agent, context, single, "agent-model"), agent.type);
  assert.equal(single.calls, 1, `${agent.type}: a refused answer is not asked for again here`);
  assertLorebookCutOffRefused(
    await executeAgent(
      agent,
      context,
      new ScriptedProvider([{ content: "Let me think.", finishReason: "length" }, cutOffReply]),
      "agent-model",
    ),
    `${agent.type}, JSON retry`,
  );
  const toolRound = { content: "", toolCalls: [lookUpCall], finishReason: "tool_calls" };
  assertLorebookCutOffRefused(
    await executeAgent(agent, context, new ScriptedProvider([toolRound, cutOffReply]), "agent-model", lookUpTools),
    `${agent.type}, tool loop`,
  );
  assertLorebookCutOffRefused(
    await executeAgent(
      { ...agent, settings: { ...agent.settings, toolRounds: 1 } },
      context,
      new ScriptedProvider([toolRound, cutOffReply]),
      "agent-model",
      lookUpTools,
    ),
    `${agent.type}, answer after the last tool round`,
  );

  const finished = await executeAgent(
    agent,
    context,
    new RecordingProvider(JSON.stringify(lorebookUpdate)),
    "agent-model",
  );
  assert.equal(finished.success, true, `${agent.type}: a finished lorebook update is still saved`);
  assert.deepEqual(finished.data, lorebookUpdate);
}

// In a shared request the lorebook agent runs again alone, with its own output budget; the others keep their results.
const lorebookBatchAgents = [makeAgent("world-state", "game_state_update"), customLorebookAgent];
const batchReply = JSON.stringify({ "world-state": { weather: "rain" }, "custom-lorebook": lorebookUpdate });
const lorebookLastCutOff = cutOffAfter(batchReply, "Burned down on");
const lorebookWholeBeforeCut = cutOffAfter(
  JSON.stringify({ "custom-lorebook": lorebookUpdate, "world-state": { weather: "rain", location: "Old Mill" } }),
  '"weather":"rain"',
);
const runLorebookBatch = async (replies: ScriptedReply[]) => {
  const provider = new ScriptedProvider(replies);
  const results = await executeAgentBatch(lorebookBatchAgents, context, provider, "agent-model");
  assert.equal(provider.calls, replies.length, "every scripted reply is asked for, and no other");
  assert.equal(results.length, 2, "each agent has one result");
  const tracker = results.find((result) => result.agentType === "world-state")!;
  assert.equal(tracker.success, true, "the batch's other agent keeps its result");
  assert.deepEqual(tracker.data, { weather: "rain" });
  return { provider, lorebook: results.find((result) => result.agentType === "custom-lorebook")! };
};
for (const cutOffBatch of [lorebookLastCutOff, lorebookWholeBeforeCut]) {
  const { provider, lorebook } = await runLorebookBatch([
    { content: cutOffBatch, finishReason: "length" },
    { content: JSON.stringify(lorebookUpdate) },
  ]);
  assert.equal(lorebook.success, true, "the lorebook agent's own answer is used");
  assert.deepEqual(lorebook.data, lorebookUpdate);
  assert.deepEqual(
    provider.options.map((options) => options.maxTokens),
    [1024, 512],
    "the second call asks for the lorebook agent alone, with its own max tokens",
  );
}
const cutOffTwice = await runLorebookBatch([
  { content: lorebookLastCutOff, finishReason: "length" },
  { content: cutOffLorebookUpdate, finishReason: "length" },
]);
assertLorebookCutOffRefused(cutOffTwice.lorebook, "batch, then alone");
const finishedBatch = await runLorebookBatch([{ content: batchReply }]);
assert.equal(finishedBatch.lorebook.success, true, "a finished batch needs no second call");
assert.deepEqual(finishedBatch.lorebook.data, lorebookUpdate);

// Inventory replacement is destructive: incomplete JSON and malformed rows
// must fail before the same patch helper used by generation/retry can save them.
const inventoryAgent = makeAgent("inventory-tracker", "inventory_tracker_update");
const savedInventory = {
  inventoryTrackerCurrencies: [{ name: "Gold", qty: 8 }],
  inventoryTrackerEquipped: [{ name: "Sword" }],
  inventoryTrackerInventory: [{ name: "Rope" }, { name: "Potion", qty: 3 }],
};
for (const output of [
  '{"currencies": [], "equipped": [], "inventory": [',
  '{"inventory": [{"name":"Rope"}',
  '{"inventory": [null]}',
  // A key that reads as a group once its mask is taken away is checked as that group.
  '{"[mask: show=\\"inventory\\" truth=\\"x\\"]": [null]}',
  '{"inventory": [{"name":"Rope"}, {"qty":3}]}',
  '{"inventory": {"updates":[{"name":""}], "removed":["Potion"]}}',
  '{"inventory": {"updates":[], "removed":[42]}}',
  '{"inventory": null}',
]) {
  const provider = new RecordingProvider(output);
  const result = await executeAgent(inventoryAgent, context, provider, "agent-model");
  assert.equal(result.success, false, `unsafe inventory output must fail: ${output}`);
  assert.equal(provider.calls, 2, "unsafe output keeps the existing single retry");
  const next = result.success
    ? buildLockedInventoryTrackerPatch({
        data: result.data as Record<string, unknown>,
        snapshot: { playerStats: savedInventory },
        lockState: null,
      }).playerStats
    : savedInventory;
  assert.deepEqual(next, savedInventory, "a failed result must not remove any saved group or row");
}
for (const output of [
  {},
  { inventory: [] },
  { inventory: [{ name: "Rope", qty: 2 }] },
  { inventory: { updates: [{ name: "Potion", qty: 2 }], removed: ["Rope"] } },
]) {
  const result = await executeAgent(
    inventoryAgent,
    context,
    new RecordingProvider(`\`\`\`json\n${JSON.stringify(output)}\n\`\`\``),
    "agent-model",
  );
  assert.equal(result.success, true, "complete legacy/incremental output and no-op objects remain supported");
  assert.deepEqual(result.data, output);
}
const brokenInventoryBatch = await executeAgentBatch(
  [inventoryAgent, makeAgent("world-state", "game_state_update")],
  context,
  new RecordingProvider('{"world-state":{"weather":"rain"},"inventory-tracker":{"inventory":['),
  "agent-model",
);
assert.equal(
  brokenInventoryBatch.find((result) => result.agentType === "inventory-tracker")?.success,
  false,
  "batch JSON repair must not hide an incomplete inventory array from validation",
);

// Marinara-Agents#2077: Inventory has three groups, so a root envelope names none.
// A row goes to the one group that already tracks its name, alone or beside group
// parts; a removal no group tracks is dropped. A row no single group tracks, or a
// removal more than one group tracks, is retried like invalid JSON, then fails.
const inventoryContext = { ...context, gameState: { playerStats: savedInventory } } as AgentContext;
for (const [output, expected] of [
  [{ updates: [{ name: "gold", qty: 5 }] }, { inventoryTrackerCurrencies: [{ name: "Gold", qty: 5 }] }],
  [{ removed: ["Rope"] }, { inventoryTrackerInventory: [{ name: "Potion", qty: 3 }] }],
  [
    {
      inventory: [{ name: "Rope" }, { name: "Potion", qty: 3 }, { name: "Lantern" }],
      updates: [
        { name: "Gold", qty: 5 },
        { name: "Potion", qty: 2 },
      ],
    },
    {
      inventoryTrackerCurrencies: [{ name: "Gold", qty: 5 }],
      inventoryTrackerInventory: [{ name: "Rope" }, { name: "Potion", qty: 2 }, { name: "Lantern" }],
    },
  ],
  [
    { equipped: { updates: [{ name: "Shield" }] }, removed: ["Sword"] },
    { inventoryTrackerEquipped: [{ name: "Shield" }] },
  ],
  // Removing a name no group tracks changes nothing, so it must not sink the placed rows.
  [
    { updates: [{ name: "Gold", qty: 3 }], removed: ["Torch"] },
    { inventoryTrackerCurrencies: [{ name: "Gold", qty: 3 }] },
  ],
] as const) {
  const provider = new RecordingProvider(JSON.stringify(output));
  const single = await executeAgent(inventoryAgent, inventoryContext, provider, "agent-model");
  assert.equal(provider.calls, 1, `assignable root rows need no retry: ${JSON.stringify(output)}`);
  const batched = (
    await executeAgentBatch(
      [inventoryAgent, makeAgent("world-state", "game_state_update")],
      inventoryContext,
      new RecordingProvider(JSON.stringify({ "world-state": { weather: "rain" }, "inventory-tracker": output })),
      "agent-model",
    )
  ).find((result) => result.agentType === "inventory-tracker")!;
  for (const result of [single, batched]) {
    assert.equal(result.success, true, `assignable root rows must succeed: ${JSON.stringify(output)}`);
    assert.deepEqual(
      buildLockedInventoryTrackerPatch({
        data: result.data as Record<string, unknown>,
        snapshot: { playerStats: savedInventory },
        lockState: null,
      }).playerStats,
      { ...savedInventory, ...expected },
      `every root row and group part must be applied: ${JSON.stringify(output)}`,
    );
  }
}
for (const [output, gameState, name] of [
  [{ updates: [{ name: "Lantern" }], removed: ["Rope"] }, inventoryContext.gameState, "Lantern"],
  [
    { updates: [{ name: "Gold", qty: 5 }] },
    { playerStats: { ...savedInventory, inventoryTrackerEquipped: [{ name: "Gold" }] } },
    "Gold",
  ],
  [{ removed: ["Gold"] }, { playerStats: { ...savedInventory, inventoryTrackerEquipped: [{ name: "Gold" }] } }, "Gold"],
] as const) {
  const provider = new RecordingProvider(JSON.stringify(output));
  const result = await executeAgent(inventoryAgent, { ...context, gameState } as AgentContext, provider, "agent-model");
  assert.equal(result.success, false, `an unassignable root row must not be a successful no-change: ${name}`);
  assert.equal(provider.calls, 2, "an unassignable root row is retried once like invalid JSON");
  assert.match(result.error ?? "", new RegExp(name), "the failed run names the row it could not place");
  assert.match(
    String(provider.messages[1]?.at(-1)?.content),
    /"currencies", "equipped" or "inventory"/,
    "the retry asks for the group",
  );
}

// Custom Tracker accepts the same incremental envelope at the root or under fields.
const trackerUpdates = { updates: [{ name: "Trust", value: "49/100" }], removed: ["Obsolete"] };
for (const output of [trackerUpdates, { fields: trackerUpdates }]) {
  const result = await executeAgent(
    makeAgent("custom-tracker", "custom_tracker_update"),
    context,
    new RecordingProvider(JSON.stringify({ ...output, reasoning: "A new milestone." })),
    "agent-model",
  );
  assert.equal(result.success, true);
  const data = result.data as Record<string, unknown>;
  assert.equal(data.reasoning, "A new milestone.");
  assert.deepEqual(
    resolveTrackerRowsUpdate(data.fields, [
      { name: "Trust", value: "48/100", description: "Keep this detail" },
      { name: "Energy", value: "80/100" },
      { name: "Obsolete", value: "old" },
    ]),
    [
      { name: "Trust", value: "49/100", description: "Keep this detail" },
      { name: "Energy", value: "80/100" },
    ],
    "top-level incremental output must reach the existing row merge without losing omitted values",
  );
}
for (const output of [
  { fields: [{ name: "Trust", value: "49/100" }] },
  { fields: [], ...trackerUpdates },
  { updates: "invalid" },
  {},
]) {
  const result = await executeAgent(
    makeAgent("custom-tracker", "custom_tracker_update"),
    context,
    new RecordingProvider(JSON.stringify(output)),
    "agent-model",
  );
  assert.deepEqual(result.data, output, "explicit fields and invalid/empty envelopes retain their meaning");
}

// #7208: Character Tracker accepts its incremental envelope at the root too,
// alone and inside a batch, and keeps the explicit presentCharacters shapes.
const trackedCharacters = [
  { characterId: "alice", name: "Alice", mood: "calm", outfit: "coat", avatarPath: "/alice.png" },
  { characterId: "bob", name: "Bob", mood: "tired" },
];
const aliceUpdate = {
  characterId: "alice",
  name: "Alice",
  emoji: "*",
  mood: "elated",
  thoughts: "Finally.",
  outfit: "gown",
};
const mergedAlice = { ...trackedCharacters[0], ...aliceUpdate };
for (const [output, expected] of [
  [{ updates: [aliceUpdate], removed: ["bob"] }, [mergedAlice]],
  [{ updates: [aliceUpdate] }, [mergedAlice, trackedCharacters[1]]],
  [{ presentCharacters: { updates: [aliceUpdate], removed: ["bob"] } }, [mergedAlice]],
  [{ presentCharacters: [aliceUpdate] }, [aliceUpdate]],
] as const) {
  const characterTracker = makeAgent("character-tracker", "character_tracker_update");
  const single = await executeAgent(
    characterTracker,
    context,
    new RecordingProvider(JSON.stringify(output)),
    "agent-model",
  );
  const batchProvider = new RecordingProvider(
    JSON.stringify({ "world-state": { weather: "rain" }, "character-tracker": output }),
  );
  const batched = (
    await executeAgentBatch(
      [characterTracker, makeAgent("world-state", "game_state_update")],
      context,
      batchProvider,
      "agent-model",
    )
  ).find((result) => result.agentType === "character-tracker");
  assert.equal(batchProvider.calls, 1, "Character Tracker must be parsed from the shared batch response");
  for (const result of [single, batched]) {
    assert.equal(result?.success, true);
    const merged = resolveTrackerGroupUpdate(
      (result?.data as Record<string, unknown>).presentCharacters,
      trackedCharacters,
      null,
      "presentCharacters",
    );
    assert.deepEqual(merged, expected, `Character Tracker output ${JSON.stringify(output)} must change the snapshot`);
  }
}

const invalidJsonProvider = new RecordingProvider("not JSON at all");
const invalidJsonResult = await executeAgent(
  makeAgent("world-state", "game_state_update"),
  context,
  invalidJsonProvider,
  "agent-model",
);
assert.equal(invalidJsonResult.success, false, "non-JSON agent output must still fail after the repair attempt");
assert.equal(invalidJsonProvider.calls, 2, "unrepairable JSON should retain the existing single retry");

const arrayJsonProvider = new RecordingProvider('[{"weather":"rain"}]');
const arrayJsonResult = await executeAgent(
  makeAgent("world-state", "game_state_update"),
  context,
  arrayJsonProvider,
  "agent-model",
);
assert.equal(arrayJsonResult.success, false, "structured agent output must be a JSON object, not an array");
assert.equal(arrayJsonProvider.calls, 2, "array-shaped JSON should retain the existing single retry");

// #5537: with reasoning_format "none" a local runtime leaves thinking inline in
// content; JSON extraction must strip the leading block instead of failing.
const inlineThinkingProvider = new RecordingProvider('<think>the user wants weather</think>\n{"weather":"rain"}');
const inlineThinkingResult = await executeAgent(
  makeAgent("world-state", "game_state_update"),
  context,
  inlineThinkingProvider,
  "agent-model",
);
assert.equal(inlineThinkingResult.success, true, "a leading thinking block must not fail JSON agents");
assert.equal(inlineThinkingProvider.calls, 1, "thinking-prefixed JSON should parse without a retry");
assert.deepEqual(inlineThinkingResult.data, { weather: "rain" });

// A fenced payload INSIDE the thinking block must not win the fence heuristic.
const fencedThinkingProvider = new RecordingProvider(
  '<think>draft: ```json\n{"weather":"draft"}\n```</think>\n{"weather":"final"}',
);
const fencedThinkingResult = await executeAgent(
  makeAgent("world-state", "game_state_update"),
  context,
  fencedThinkingProvider,
  "agent-model",
);
assert.equal(fencedThinkingResult.success, true);
assert.deepEqual(fencedThinkingResult.data, { weather: "final" }, "the payload after the thinking block must win");

// #5537: Gemma 4's <|"|> string delimiters parse in the tool-call path and must
// parse in the agent JSON path too.
const gemmaDelimiterProvider = new RecordingProvider('{<|"|>weather<|"|>: <|"|>rain<|"|>}');
const gemmaDelimiterResult = await executeAgent(
  makeAgent("world-state", "game_state_update"),
  context,
  gemmaDelimiterProvider,
  "agent-model",
);
assert.equal(gemmaDelimiterResult.success, true, "Gemma 4 string delimiters must not fail JSON agents");
assert.equal(gemmaDelimiterProvider.calls, 1);
assert.deepEqual(gemmaDelimiterResult.data, { weather: "rain" });

// #5537: JSON agents on the local sidecar are grammar-constrained via
// response_format json_object; other connections keep prompt-only behavior.
const sidecarFormatProvider = new RecordingProvider('{"weather":"rain"}');
await executeAgent(
  { ...makeAgent("world-state", "game_state_update"), connectionId: "__local_sidecar__" },
  context,
  sidecarFormatProvider,
  "local-sidecar",
);
assert.deepEqual(
  sidecarFormatProvider.options[0]?.responseFormat,
  { type: "json_object" },
  "sidecar JSON agents must request grammar-constrained output",
);

const remoteFormatProvider = new RecordingProvider('{"weather":"rain"}');
await executeAgent(makeAgent("world-state", "game_state_update"), context, remoteFormatProvider, "agent-model");
assert.equal(
  remoteFormatProvider.options[0]?.responseFormat,
  undefined,
  "non-sidecar agents must not gain a response format",
);

// Text-result agents must stay unconstrained even on the sidecar.
const sidecarTextProvider = new RecordingProvider("plain prose");
await executeAgent(makeAgent("custom", "context_injection"), context, sidecarTextProvider, "local-sidecar");
assert.equal(
  sidecarTextProvider.options[0]?.responseFormat,
  undefined,
  "text agents on the sidecar must not be JSON-constrained",
);

// #5539: the sidecar can be the agents default without owning a connection
// row. The sentinel is substituted only while the sidecar is available;
// unavailable it degrades to the row default (or null) instead of feeding the
// sentinel into the default slot, which would bypass the skip guard.
assert.equal(
  resolveAgentsDefaultConnectionId({
    useLocalSidecarAsAgentsDefault: true,
    localSidecarAvailable: true,
    rowDefaultConnectionId: "row-1",
  }),
  "__local_sidecar__",
  "the sidecar agents default must win over a row default while available",
);
assert.equal(
  resolveAgentsDefaultConnectionId({
    useLocalSidecarAsAgentsDefault: true,
    localSidecarAvailable: false,
    rowDefaultConnectionId: "row-1",
  }),
  "row-1",
  "an unavailable sidecar default must degrade to the row default",
);
assert.equal(
  resolveAgentsDefaultConnectionId({
    useLocalSidecarAsAgentsDefault: false,
    localSidecarAvailable: true,
    rowDefaultConnectionId: "row-1",
  }),
  "row-1",
  "the row default must hold when the sidecar flag is off",
);
assert.equal(
  resolveAgentsDefaultConnectionId({
    useLocalSidecarAsAgentsDefault: true,
    localSidecarAvailable: false,
    rowDefaultConnectionId: null,
  }),
  null,
  "no default at all must stay null so agents inherit the chat connection",
);

const toolJsonProvider = new RecordingProvider('{"weather":"rain"}');
await executeAgent(
  {
    ...makeAgent("world-state", "game_state_update"),
    enabledParameters: { temperature: true },
  },
  context,
  toolJsonProvider,
  "agent-model",
  {
    tools: [
      {
        type: "function",
        function: { name: "lookup", description: "Look up context", parameters: { type: "object" } },
      },
    ],
    executeToolCall: async () => "unused",
  },
);
assert.equal(toolJsonProvider.options[0]?.reasoningEffort, "none", "JSON agents with tools should disable reasoning");
assert.deepEqual(
  toolJsonProvider.options[0]?.enabledParameters,
  { temperature: true, reasoningEffort: true },
  "the JSON reasoning override should preserve the connection's other parameter switches",
);

const batchReasoningProvider = new RecordingProvider(
  JSON.stringify({
    "world-state": { weather: "rain" },
    quest: { quests: [] },
  }),
);
await executeAgentBatch(
  [makeAgent("world-state", "game_state_update"), makeAgent("quest", "quest_update")],
  context,
  batchReasoningProvider,
  "agent-model",
);
assert.equal(
  batchReasoningProvider.options[0]?.reasoningEffort,
  "none",
  "batched agent requests should disable reasoning because the combined response must be JSON",
);
assert.equal(batchReasoningProvider.options[0]?.enabledParameters?.reasoningEffort, true);

const inheritedReasoningProvider = new RecordingProvider('{"weather":"rain"}');
await executeAgent(
  {
    ...makeAgent("world-state", "game_state_update"),
    enabledParameters: { reasoningEffort: false },
  },
  context,
  inheritedReasoningProvider,
  "agent-model",
);
assert.equal(
  inheritedReasoningProvider.options[0]?.reasoningEffort,
  undefined,
  "the connection send-switch should still allow the provider default",
);
assert.equal(inheritedReasoningProvider.options[0]?.enabledParameters?.reasoningEffort, false);

const mixedParameterBatchProvider = new RecordingProvider();
await executeAgentBatch(
  [
    {
      ...makeAgent("batch-temperature-low"),
      temperature: 0.2,
      enabledParameters: { temperature: true },
      suppressModelParameters: false,
    },
    {
      ...makeAgent("batch-temperature-high"),
      temperature: 0.8,
      enabledParameters: { temperature: true },
      suppressModelParameters: false,
    },
    {
      ...makeAgent("batch-parameters-suppressed"),
      temperature: 0.4,
      enabledParameters: { temperature: true },
      suppressModelParameters: true,
    },
  ],
  context,
  mixedParameterBatchProvider,
  "agent-model",
);
assert.equal(mixedParameterBatchProvider.calls, 3, "agents with incompatible request options must not share a batch");
assert.deepEqual(
  mixedParameterBatchProvider.options.map((options) => ({
    temperature: options.temperature,
    suppressModelParameters: options.suppressModelParameters ?? false,
  })),
  [
    { temperature: 0.2, suppressModelParameters: false },
    { temperature: 0.8, suppressModelParameters: false },
    { temperature: undefined, suppressModelParameters: true },
  ],
  "split agent requests should retain each agent's temperature and parameter policy",
);

const storedTemperatureResolution = await resolveAgentPipelineAgents({
  connections: {
    getDefaultForAgents: async () => null,
    getFallbackForAgents: async () => null,
    getWithKey: async () => ({
      id: "agent-temperature-connection",
      name: "Agent temperature connection",
      provider: "custom",
      baseUrl: "http://127.0.0.1:65535/v1",
      apiKey: "",
      model: "custom-agent-model",
      maxContext: 32_768,
      defaultParameters: JSON.stringify({
        temperature: 0.55,
        enabledParameters: { temperature: true },
      }),
      maxParallelJobs: 1,
    }),
  } as unknown as Parameters<typeof resolveAgentPipelineAgents>[0]["connections"],
  configuredAgents: [
    {
      ...makeAgent("stored-temperature"),
      connectionId: "agent-temperature-connection",
    },
  ],
  chatId: "stored-agent-temperature",
  chatEnableAgents: true,
  hasPerChatAgentList: false,
  perChatAgentSet: new Set<string>(),
  agentPromptTemplateSelections: {},
  chatProvider: new RecordingProvider(),
  chatConnectionId: "chat-connection",
  chatModel: "agent-model",
  chatCustomParameters: {},
  chatTemperature: 0.9,
  chatEnabledParameters: { temperature: true },
  chatSuppressModelParameters: false,
  chatMaxOutputTokens: null,
  chatMaxParallelJobs: 1,
  chatEnableCaching: false,
  chatAnthropicExtendedCacheTtl: false,
  chatCachingAtDepth: 5,
  resolveBaseUrl: (connection) => connection.baseUrl,
});
assert.equal(storedTemperatureResolution.resolvedAgents[0]?.temperature, 0.55);
assert.equal(storedTemperatureResolution.resolvedAgents[0]?.enabledParameters?.temperature, true);

const spotifyProvider = new RecordingProvider(JSON.stringify({ action: "none", mood: "quiet" }));
let spotifyToolExecutions = 0;
const spotifyAgent: ResolvedAgent = {
  ...makeAgent("spotify", "spotify_control"),
  provider: spotifyProvider,
  toolContext: {
    tools: [
      {
        type: "function",
        function: {
          name: "spotify_search",
          description: "Search Spotify",
          parameters: { type: "object" },
        },
      },
    ],
    executeToolCall: async () => {
      spotifyToolExecutions += 1;
      return JSON.stringify({ tracks: [] });
    },
  },
};
await createAgentPipeline([spotifyAgent], context).postGenerate("The room settles into a quieter mood.");
assert.equal(spotifyProvider.calls, 1, "Spotify Music DJ should make one planning request");
assert.equal(spotifyProvider.options[0]?.tools, undefined, "Spotify planning should not enter the LLM tool loop");
assert.equal(spotifyToolExecutions, 0, "Spotify tools should run later in the deterministic playback stage");

// #8251: post-reply agents see the map location after the reply, not the one the turn started in.
const locationProvider = new RecordingProvider(
  JSON.stringify({ shouldGenerate: false, prompt: "", style: "", characters: [], reason: "quiet beat" }),
);
const locationIllustrator: ResolvedAgent = { ...makeAgent("illustrator"), provider: locationProvider };
const locationContext: AgentContext = {
  ...context,
  currentLocation: { path: "Palace > Throne Room", description: "OLD_ROOM_SENTINEL" },
};
await createAgentPipeline([locationIllustrator], locationContext).postGenerate("They walk out to the yard.", {
  currentLocation: { path: "Palace > Palace Yard", description: "NEW_ROOM_SENTINEL" },
});
const movedPrompt = locationProvider.messages[0]!.map((message) => message.content).join("\n");
assert.match(movedPrompt, /Path: Palace > Palace Yard\nDescription: NEW_ROOM_SENTINEL/u);
assert.doesNotMatch(movedPrompt, /OLD_ROOM_SENTINEL/u);
await createAgentPipeline([locationIllustrator], locationContext).postGenerate("They stay put.");
assert.match(
  locationProvider.messages[1]!.map((message) => message.content).join("\n"),
  /OLD_ROOM_SENTINEL/u,
  "without an override the pipeline keeps its own location",
);

const spotifyFallbackCalls: string[] = [];
let spotifyFallbackReportsActiveUri = true;
const spotifyFallbackAgent = {
  ...makeAgent("spotify", "spotify_control"),
  __spotifyCandidateTracks: [
    { uri: "spotify:track:unavailable", name: "Unavailable", artist: "Regression Artist" },
    { uri: "spotify:track:fallback", name: "Fallback", artist: "Regression Artist" },
  ],
  toolContext: {
    tools: [],
    executeToolCall: async (call) => {
      const args = JSON.parse(call.function.arguments) as { uri?: string };
      spotifyFallbackCalls.push(args.uri ?? "");
      if (args.uri === "spotify:track:unavailable") {
        return JSON.stringify({
          error: "Spotify playback failed to start the selected track on Regression device.",
          verification: "failed",
          ...(spotifyFallbackReportsActiveUri ? { currentUri: "spotify:track:previous" } : {}),
        });
      }
      return JSON.stringify({
        applied: true,
        currentUri: "spotify:track:fallback",
        device: "Regression device",
        queued: 1,
      });
    },
  },
} as SpotifyRuntimeAgent;
const spotifyFallbackPlannerResult: AgentResult = {
  agentId: "spotify",
  agentType: "spotify",
  type: "spotify_control",
  data: {
    action: "play",
    mood: "tense",
    searchQuery: "game soundtrack",
    trackUris: [],
    trackNames: [],
  },
  tokensUsed: 12,
  durationMs: 1,
  success: true,
  error: null,
};
const [spotifyFallbackResult] = await applySpotifyAgentPlaybackFallbacks(
  [spotifyFallbackPlannerResult],
  [spotifyFallbackAgent],
  { ...context, chatMode: "game" },
);
assert.deepEqual(
  spotifyFallbackCalls,
  ["spotify:track:unavailable", "spotify:track:fallback"],
  "Music DJ should try the next deterministic candidate after Spotify accepts but cannot verify the first",
);
assert.equal(spotifyFallbackResult?.success, true);
assert.deepEqual((spotifyFallbackResult?.data as Record<string, unknown>).trackUris, ["spotify:track:fallback"]);

spotifyFallbackReportsActiveUri = false;
spotifyFallbackCalls.length = 0;
const [spotifyMissingUriResult] = await applySpotifyAgentPlaybackFallbacks(
  [spotifyFallbackPlannerResult],
  [spotifyFallbackAgent],
  { ...context, chatMode: "game" },
);
assert.deepEqual(
  spotifyFallbackCalls,
  ["spotify:track:unavailable"],
  "Music DJ must not switch candidates when Spotify verification reports no active URI",
);
assert.equal(spotifyMissingUriResult?.success, false);

const connectionLimitedProvider = new ConcurrencyRecordingProvider();
const connectionLimitedAgents: ResolvedAgent[] = [
  {
    ...makeAgent("tracker-limited"),
    provider: connectionLimitedProvider,
    maxParallelJobs: 1,
    settings: { ...makeAgent("tracker-limited").settings, includeParallelResults: false },
  },
  {
    ...makeAgent("illustrator-limited"),
    provider: connectionLimitedProvider,
    maxParallelJobs: 1,
    settings: { ...makeAgent("illustrator-limited").settings, includeParallelResults: true },
  },
];
await createAgentPipeline(connectionLimitedAgents, context).postGenerate(
  "A shared connection must serialize its jobs.",
);
assert.equal(connectionLimitedProvider.calls, 2, "separate post-processing groups should still make separate requests");
assert.equal(
  connectionLimitedProvider.maxActiveCalls,
  1,
  "Max Parallel Agent Jobs must apply across every post-processing group sharing a connection",
);

const isolatedConnectionLimitedProvider = new ConcurrencyRecordingProvider();
const isolatedConnectionLimitedAgents: ResolvedAgent[] = [
  {
    ...makeAgent("illustrator"),
    id: "illustrator-limited-a",
    provider: isolatedConnectionLimitedProvider,
    maxParallelJobs: 1,
  },
  {
    ...makeAgent("illustrator"),
    id: "illustrator-limited-b",
    provider: isolatedConnectionLimitedProvider,
    maxParallelJobs: 1,
  },
];
await createAgentPipeline(isolatedConnectionLimitedAgents, context).postGenerate(
  "Isolated jobs in one batch group must share the connection limit.",
);
assert.equal(isolatedConnectionLimitedProvider.calls, 2, "isolated agents should still make separate requests");
assert.equal(
  isolatedConnectionLimitedProvider.maxActiveCalls,
  1,
  "Max Parallel Agent Jobs must also serialize isolated configs inside one batch group",
);

// #6977: turning off "Share requests with other agents" gives that agent its own
// request, while the other agents on the same connection still share one.
const shareableAgents = (provider: RecordingProvider, soloSettings: Record<string, unknown>): ResolvedAgent[] =>
  ["batch-a", "batch-solo", "batch-b"].map((type) => ({
    ...makeAgent(type),
    provider,
    settings: { ...makeAgent(type).settings, ...(type === "batch-solo" ? soloSettings : {}) },
  }));
const shareableResponse = JSON.stringify({ "batch-a": "A notes", "batch-b": "B notes", "batch-solo": "Solo notes" });
const sharedByDefaultProvider = new RecordingProvider(shareableResponse);
await createAgentPipeline(shareableAgents(sharedByDefaultProvider, {}), context).postGenerate("Agents share.");
assert.equal(sharedByDefaultProvider.calls, 1, "agents on one connection still share one request by default");
const ownRequestProvider = new ConcurrencyRecordingProvider(shareableResponse);
const ownRequestResults = await createAgentPipeline(
  shareableAgents(ownRequestProvider, { batchWithOtherAgents: false }),
  context,
).postGenerate("One agent asks for its own request.");
assert.ok(ownRequestResults.every((result) => result.success));
assert.equal(ownRequestProvider.calls, 2, "an agent that may not share gets its own request beside one shared request");
assert.equal(ownRequestProvider.maxActiveCalls, 1, "its own request still queues behind the connection's job limit");
const [sharedPrompt, soloPrompt] = ["batch-a prompt", "batch-solo prompt"].map((marker) =>
  ownRequestProvider.messages.map((messages) => JSON.stringify(messages)).find((prompt) => prompt.includes(marker)),
);
assert.ok(sharedPrompt && soloPrompt, "each request carries its agents' instructions");
assert.ok(sharedPrompt.includes("batch-b prompt"), "the agents that may share still go out together");
assert.ok(!sharedPrompt.includes("batch-solo prompt"), "the shared request leaves out the opted-out agent");
assert.ok(!/batch-[ab] prompt/.test(soloPrompt), "the agent's own request has only its instructions");

const parallelLlamaArgs = buildLlamaArgs({
  modelPath: "/tmp/model.gguf",
  gpuLayers: 0,
  port: 10_019,
  contextSize: 8_192,
  runtimeVariant: "cpu",
  enableNativeToolCalls: false,
  embeddingPooling: "mean",
  embeddingBatchSize: 512,
  maxParallelJobs: 4,
});
assert.deepEqual(
  parallelLlamaArgs.slice(parallelLlamaArgs.indexOf("--parallel"), parallelLlamaArgs.indexOf("--port")),
  ["--parallel", "4", "--ctx-size", "32768"],
  "local parallel slots should preserve the configured context budget per request",
);

for (const batchSize of [512, 4096, 32768]) {
  const args = buildLlamaArgs({
    modelPath: "gemma-4-E2B-it-Q8_0.gguf",
    gpuLayers: 999,
    port: 10_019,
    contextSize: 32768,
    runtimeVariant: "win-x64-hip",
    enableNativeToolCalls: true,
    embeddingPooling: "mean",
    embeddingBatchSize: batchSize,
    maxParallelJobs: 2,
  });
  const logicalBatch = Number(args[args.indexOf("--batch-size") + 1]);
  const physicalBatch = Number(args[args.indexOf("--ubatch-size") + 1]);
  assert.equal(physicalBatch, batchSize);
  assert.equal(logicalBatch, Math.max(2048, batchSize), "logical batch must not silently cap configured embeddings");
}

console.log("Agent runtime regression checks passed.");

// Built-in defaults stay intact; explicit selections also control batched prompts.
assert.equal(getAgentContextSources({ settings: {} }).characters, true);
assert.equal(getAgentContextSources({ settings: {} }).previousOutput, false);
assert.equal(getAgentContextSources({ isCustomAgent: true, settings: {} }).characters, false);
const selectedSources = { chatHistory: true, characters: false, persona: false };
assert.equal(
  getAgentContextSources({ settings: JSON.stringify({ contextSources: selectedSources }) }).characters,
  false,
);
const selectiveAgent = {
  ...makeAgent("world-state", "game_state_update"),
  settings: { ...makeAgent("world-state").settings, contextSources: selectedSources },
};
const selectiveContext: AgentContext = {
  ...context,
  characters: [{ id: "char", name: "Alice", description: "UNIQUE_CHARACTER_CONTEXT" }],
  persona: { name: "Reader", description: "UNIQUE_PERSONA_CONTEXT" },
};
const selectiveProvider = new RecordingProvider('{"weather":"rain"}');
await executeAgent(selectiveAgent, selectiveContext, selectiveProvider, "agent-model");
assert.doesNotMatch(JSON.stringify(selectiveProvider.messages), /UNIQUE_CHARACTER_CONTEXT|UNIQUE_PERSONA_CONTEXT/);
const unionProvider = new RecordingProvider('{"world-state":{"weather":"rain"},"quest":{"quests":[]}}');
await executeAgentBatch(
  [selectiveAgent, makeAgent("quest", "quest_update")],
  selectiveContext,
  unionProvider,
  "agent-model",
);
assert.equal(unionProvider.calls, 1, "agents with different context selections still share one request");
assert.match(JSON.stringify(unionProvider.messages), /UNIQUE_CHARACTER_CONTEXT/);
assert.match(JSON.stringify(unionProvider.messages), /UNIQUE_PERSONA_CONTEXT/);

// #9426: Characters and Persona can send the Public Face instead of the card.
// An empty Public Face sends the name alone, never the card.
const publicFaceContext: AgentContext = {
  ...context,
  characters: [
    {
      id: "alice",
      name: "Alice",
      description: "ALICE_PRIVATE_CARD",
      backstory: "ALICE_PRIVATE_BACKSTORY",
      publicFace: "Alice keeps the lighthouse.",
      rpgStats: { enabled: true, attributes: [{ name: "ALICE_PRIVATE_STAT", value: 3 }], hp: { value: 9, max: 9 } },
    },
    { id: "bob", name: "Bob", description: "BOB_PRIVATE_CARD" },
  ],
  persona: {
    name: "Reader",
    description: "READER_PRIVATE_CARD",
    publicFace: "Reader is a travelling scribe.",
    personaStats: { enabled: true, bars: [{ name: "READER_PRIVATE_BAR", value: 1, max: 2, color: "red" }] },
  },
};
const agentWithSources = (id: string, contextSources: Record<string, boolean>): ResolvedAgent => ({
  ...makeAgent(id, "game_state_update"),
  settings: { ...makeAgent(id).settings, contextSources },
});
const loreFor = async (agents: ResolvedAgent[], agentContext = publicFaceContext) => {
  const provider = new RecordingProvider(
    agents.length === 1 ? '{"weather":"rain"}' : JSON.stringify(Object.fromEntries(agents.map((a) => [a.id, {}]))),
  );
  if (agents.length === 1) await executeAgent(agents[0]!, agentContext, provider, "agent-model");
  else await executeAgentBatch(agents, agentContext, provider, "agent-model");
  assert.equal(provider.calls, 1);
  const system = provider.messages[0]!.find((message) => message.role === "system")!.content;
  return system.slice(system.indexOf("<lore>"), system.indexOf("</lore>") + "</lore>".length);
};
const publicFaceLore = [
  "<lore>",
  "<characters>",
  '<character id="alice" name="Alice">',
  "Public Face: Alice keeps the lighthouse.",
  "</character>",
  '<character id="bob" name="Bob">',
  "</character>",
  "</characters>",
  "<user_persona>",
  "Name: Reader",
  "Public Face: Reader is a travelling scribe.",
  "</user_persona>",
  "</lore>",
].join("\n");
const bothPublicFace = { charactersPublicFace: true, personaPublicFace: true };
assert.equal(await loreFor([agentWithSources("world-state", bothPublicFace)]), publicFaceLore);
const fullLore = await loreFor([agentWithSources("world-state", { characters: true, persona: true })]);
for (const text of ["ALICE_PRIVATE_CARD", "ALICE_PRIVATE_STAT", "BOB_PRIVATE_CARD", "READER_PRIVATE_BAR"]) {
  assert.ok(fullLore.includes(text), `Full card still sends ${text}`);
}
assert.ok(!fullLore.includes("Public Face:"), "Full card does not add the Public Face");
assert.equal(await loreFor([agentWithSources("world-state", {})]), "<lore>\n</lore>", "Off sends neither");
// Each source is its own choice.
const mixedLore = await loreFor([agentWithSources("world-state", { characters: true, personaPublicFace: true })]);
assert.ok(
  mixedLore.includes("ALICE_PRIVATE_CARD") && mixedLore.includes("Public Face: Reader is a travelling scribe."),
);
assert.ok(!mixedLore.includes("READER_PRIVATE_CARD"));
// A hand-edited setting with both keys on reads as Full card, like the editor shows it.
assert.ok(
  (await loreFor([agentWithSources("world-state", { characters: true, charactersPublicFace: true })])).includes(
    "ALICE_PRIVATE_CARD",
  ),
);
// In one batch the widest choice wins: Full card over Public Face over Off.
const fullOverFace = await loreFor([
  agentWithSources("world-state", bothPublicFace),
  agentWithSources("quest", { characters: true, persona: true }),
]);
assert.ok(fullOverFace.includes("ALICE_PRIVATE_CARD") && fullOverFace.includes("READER_PRIVATE_CARD"));
assert.equal(
  await loreFor([agentWithSources("world-state", bothPublicFace), agentWithSources("quest", {})]),
  publicFaceLore,
  "Public Face over Off",
);
// {{publicFace}} and {{personaPublicFace}} work in agent prompt templates, whatever the sources say.
const macroProvider = new RecordingProvider('{"weather":"rain"}');
await executeAgent(
  {
    ...agentWithSources("world-state", {}),
    promptTemplate: "Known: {{publicFace}} | You: {{personaPublicFace}}",
  },
  publicFaceContext,
  macroProvider,
  "agent-model",
);
assert.match(
  JSON.stringify(macroProvider.messages),
  /Known: Alice keeps the lighthouse\. \| You: Reader is a travelling scribe\./,
);
// A group block repeats {{publicFace}} for each character.
const groupMacroProvider = new RecordingProvider('{"weather":"rain"}');
await executeAgent(
  { ...agentWithSources("world-state", {}), promptTemplate: "[\nGROUP {{char}} = {{publicFace}};\n]" },
  publicFaceContext,
  groupMacroProvider,
  "agent-model",
);
const groupMacroPrompt = JSON.stringify(groupMacroProvider.messages);
assert.ok(groupMacroPrompt.includes("GROUP Alice = Alice keeps the lighthouse.;"), groupMacroPrompt);
assert.ok(groupMacroPrompt.includes("GROUP Bob = ;"), groupMacroPrompt);
// A persona with an empty Public Face sends its name alone: no card, no stats.
const blankPersonaLore = await loreFor([agentWithSources("world-state", { personaPublicFace: true })], {
  ...publicFaceContext,
  persona: {
    name: "Reader",
    description: "READER_PRIVATE_CARD",
    rpgStats: { enabled: true, attributes: [{ name: "READER_PRIVATE_STAT", value: 2 }], hp: { value: 5, max: 5 } },
  },
});
assert.equal(blankPersonaLore, "<lore>\n<user_persona>\nName: Reader\n</user_persona>\n</lore>");

const longLore = {
  description: `${"Description. ".repeat(250)}The palace has violet windows.`,
  personality: `${"Personality. ".repeat(150)}Keeps a silver pocket watch.`,
  backstory: `${"Backstory. ".repeat(150)}The city floats above the sea.`,
  appearance: `${"Appearance. ".repeat(150)}Wears a bright red cloak.`,
  scenario: `${"Scenario. ".repeat(150)}Snow covers the courtyard.`,
};
const longLoreContext: AgentContext = {
  ...context,
  characters: [{ id: "long-card", name: "Alice", ...longLore }],
  persona: { name: "Reader", description: `${"Persona. ".repeat(300)}Carries a blue lantern.` },
};
const illustrator = makeAgent("illustrator", "image_prompt");
const fullLoreProvider = new RecordingProvider('{"prompt":"An illustration"}');
await executeAgent(illustrator, longLoreContext, fullLoreProvider, "agent-model");
const fullLoreBatchProvider = new RecordingProvider('{"world-state":{"weather":"rain"},"quest":{"quests":[]}}');
await executeAgentBatch(
  [makeAgent("world-state", "game_state_update"), makeAgent("quest", "quest_update")],
  longLoreContext,
  fullLoreBatchProvider,
  "agent-model",
);
for (const provider of [fullLoreProvider, fullLoreBatchProvider]) {
  assert.equal(provider.calls, 1);
  const system = provider.messages[0]!.find((message) => message.role === "system")!.content;
  for (const value of [...Object.values(longLore), longLoreContext.persona!.description]) {
    assert.ok(system.includes(value!), "agent prompts must preserve the complete selected card and persona lore");
  }
}

let previousOutputLoads = 0;
const previousContext: AgentContext = {
  ...selectiveContext,
  loadPreviousOutput: async (agentId) => {
    assert.equal(agentId, selectiveAgent.id);
    previousOutputLoads++;
    return { "agent-context": "BUILT_IN_PRIVATE_PREVIOUS_CONTEXT" };
  },
};
const previousProvider = new RecordingProvider('{"weather":"rain"}');
await executeAgent(
  { ...selectiveAgent, settings: { ...selectiveAgent.settings, contextSources: { previousOutput: true } } },
  previousContext,
  previousProvider,
  "agent-model",
);
assert.equal(previousOutputLoads, 1);
assert.match(JSON.stringify(previousProvider.messages), /BUILT_IN_PRIVATE_PREVIOUS_CONTEXT/);
const noPreviousProvider = new RecordingProvider('{"weather":"rain"}');
await executeAgent(selectiveAgent, previousContext, noPreviousProvider, "agent-model");
assert.equal(previousOutputLoads, 1, "disabled previous output must not be loaded");
assert.doesNotMatch(JSON.stringify(noPreviousProvider.messages), /BUILT_IN_PRIVATE_PREVIOUS_CONTEXT/);

// Group history must tell agents who spoke: individual turns merge into one assistant block,
// and merged replies only record their speakers in <speaker> tags.
const groupHistoryProvider = new RecordingProvider('{"reactions":[]}');
await executeAgent(
  {
    id: "echo-chamber",
    type: "echo-chamber",
    name: "Echo Chamber",
    phase: "parallel",
    promptTemplate: "React to the latest roleplay beat.",
    connectionId: null,
    settings: { contextSize: 10, maxTokens: 512 },
    isCustomAgent: false,
  },
  {
    ...context,
    recentMessages: [
      { role: "user", content: "Hello, everyone.", speakerName: "Mari" },
      { role: "assistant", content: "I made tea.", characterId: "alice", speakerName: "Alice" },
      { role: "assistant", content: "Bob: I brought cake.", characterId: "bob", speakerName: "Bob" },
      { role: "user", content: "Thank you both." },
      {
        role: "assistant",
        content: '<speaker="Alice">"Thanks,"</speaker> she said. <speaker="Bob">"Anytime."</speaker> <b>Cake.</b>',
        characterId: "alice",
      },
      { role: "user", content: "<scr<b>ipt>Nested</script> markup." },
    ],
  },
  groupHistoryProvider,
  "agent-model",
);
const groupHistory = groupHistoryProvider.messages[0]!.filter((message) => message.role !== "system")
  .map((message) => String(message.content))
  .join("\n---\n");
assert.match(groupHistory, /Mari: Hello, everyone\./, "group history must name the persona");
assert.match(groupHistory, /Alice: I made tea\.\n\nBob: I brought cake\./, "merged same-role turns must keep speakers");
assert.doesNotMatch(groupHistory, /Bob:\s*Bob:/, "an existing speaker prefix must not be doubled");
assert.match(
  groupHistory,
  /<speaker="Alice">"Thanks,"<\/speaker> she said\. <speaker="Bob">"Anytime\."<\/speaker> Cake\./,
  "merged replies must keep their speaker tags while other markup is stripped",
);
assert.match(groupHistory, /Nested markup\./);
assert.doesNotMatch(groupHistory, /<\/?script/i, "nested markup must not reassemble into a tag after stripping");

// An agent that keeps calling tools gets a few rounds, then answers without tools: its exchange goes as
// text (a provider's plain path cannot carry tool calls or results), and it is asked for its answer.
{
  class ToolLoopingProvider extends RecordingProvider {
    override async chatComplete(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
      this.calls += 1;
      this.messages.push(messages);
      this.options.push(options);
      if (options.tools?.length) {
        return {
          content: "",
          toolCalls: [
            {
              id: `call-${this.calls}`,
              type: "function",
              function: { name: "look_up", arguments: JSON.stringify({ round: this.calls }) },
            },
          ],
          finishReason: "tool_calls",
          usage: { promptTokens: 10, completionTokens: 2, totalTokens: 12 },
        };
      }
      return {
        content: JSON.stringify({ text: "done" }),
        toolCalls: [],
        finishReason: "stop",
        usage: { promptTokens: 10, completionTokens: 2, totalTokens: 12 },
      };
    }
  }
  const provider = new ToolLoopingProvider();
  const previousMaxRounds = process.env.MAX_TOOL_ROUNDS;
  delete process.env.MAX_TOOL_ROUNDS;
  try {
    const result = await executeAgent(makeAgent("tool-looper"), context, provider, "agent-model", {
      tools: [{ type: "function", function: { name: "look_up", description: "look up", parameters: {} } }],
      executeToolCall: async () => JSON.stringify({ found: "nothing" }),
    });
    assert.equal(provider.calls, 17, "sixteen tool rounds, then the answer without tools");
    assert.equal(result.success, true);
    const last = provider.messages.at(-1)!;
    assert.equal(provider.options.at(-1)?.tools, undefined);
    assert.ok(!last.some((message) => message.role === "tool" || message.tool_calls?.length));
    assert.equal(
      (String(last.at(-1)?.content).match(/look_up\(\{"round":\d+\}\): \{"found":"nothing"\}/g) ?? []).length,
      16,
      "every round retold",
    );
    assert.match(
      String(last.at(-1)?.content),
      /No more tool calls: give your answer now, in the format you were asked for\.$/,
    );
    // A lower MAX_TOOL_ROUNDS still wins.
    process.env.MAX_TOOL_ROUNDS = "2";
    const fewer = new ToolLoopingProvider();
    await executeAgent(makeAgent("tool-looper"), context, fewer, "agent-model", {
      tools: [{ type: "function", function: { name: "look_up", description: "look up", parameters: {} } }],
      executeToolCall: async () => JSON.stringify({ found: "nothing" }),
    });
    assert.equal(fewer.calls, 3);
    // A run that asks for more rounds (a lorebook backfill) gets them, under MAX_TOOL_ROUNDS still.
    const saver = { ...makeAgent("tool-looper"), settings: { ...makeAgent("tool-looper").settings, toolRounds: 20 } };
    const capped = new ToolLoopingProvider();
    await executeAgent(saver, context, capped, "agent-model", {
      tools: [{ type: "function", function: { name: "look_up", description: "look up", parameters: {} } }],
      executeToolCall: async () => JSON.stringify({ found: "nothing" }),
    });
    assert.equal(capped.calls, 3, "MAX_TOOL_ROUNDS still wins");
    delete process.env.MAX_TOOL_ROUNDS;
    const longer = new ToolLoopingProvider();
    await executeAgent(saver, context, longer, "agent-model", {
      tools: [{ type: "function", function: { name: "look_up", description: "look up", parameters: {} } }],
      executeToolCall: async () => JSON.stringify({ found: "nothing" }),
    });
    assert.equal(longer.calls, 21, "twenty tool rounds, then the answer");
  } finally {
    if (previousMaxRounds === undefined) delete process.env.MAX_TOOL_ROUNDS;
    else process.env.MAX_TOOL_ROUNDS = previousMaxRounds;
  }
}

// #10017: the Agents list shows each agent's model, "If it fails" model and budgets as its runs resolve them, and a
// fallback notice names the agents whose request failed over.
{
  const endpoint = "http://127.0.0.1:9/v1";
  const row = (id: string, name: string, model: string, extra: Record<string, unknown> = {}) => ({
    id,
    name,
    provider: "custom",
    baseUrl: endpoint,
    apiKey: "",
    model,
    ...extra,
  });
  const rows = [
    row("own", "Own model", "own-model", { maxTokensOverride: 1024 }),
    row("agents-default", "Agents default", "default-model"),
    row("backup", "Backup", "backup-model"),
    { ...row("no-model", "Empty", ""), provider: "openai", baseUrl: "https://api.example.invalid/v1" },
    row("chat-connection", "Chat model", "chat-model"),
    row("main-backup", "Main backup", "main-backup-model"),
  ];
  const store = (defaultId: string | null) => ({
    getWithKey: async (id: string) => rows.find((entry) => entry.id === id) ?? null,
    getDefaultForAgents: async () => rows.find((entry) => entry.id === defaultId) ?? null,
    getFallbackForAgents: async () => rows.find((entry) => entry.id === "backup")!,
    getFallbackForMain: async () => rows.find((entry) => entry.id === "main-backup")!,
  });
  const agentConfig = (type: string, connectionId: string | null, settings: Record<string, unknown> = {}) => ({
    id: `config-${type}`,
    type,
    name: `Agent ${type}`,
    phase: "post_processing",
    promptTemplate: `${type} prompt`,
    connectionId,
    settings,
  });
  const configs = [
    agentConfig("summary-own", "own", { maxTokens: 2048, contextSize: 8 }),
    agentConfig("summary-default", null),
    agentConfig("summary-deleted", "gone"),
    agentConfig("summary-no-model", "no-model"),
    agentConfig("summary-on-backup", "backup"),
  ];
  const resolveRuns = (
    connections: ReturnType<typeof store>,
    configuredAgents: typeof configs,
    onFallback?: (notice: GenerationFallbackNotice) => void,
    overrides: Partial<Parameters<typeof resolveAgentPipelineAgents>[0]> = {},
  ) =>
    resolveAgentPipelineAgents({
      connections,
      configuredAgents,
      chatId: "agent-model-summary",
      chatEnableAgents: true,
      hasPerChatAgentList: false,
      perChatAgentSet: new Set<string>(),
      agentPromptTemplateSelections: {},
      chatProvider: new RecordingProvider(),
      chatConnectionId: "chat-connection",
      chatModel: "chat-model",
      chatCustomParameters: {},
      chatSuppressModelParameters: false,
      chatMaxOutputTokens: null,
      chatMaxParallelJobs: 1,
      chatEnableCaching: false,
      chatAnthropicExtendedCacheTtl: false,
      chatCachingAtDepth: 5,
      onFallback,
      resolveBaseUrl: (connection) => connection.baseUrl ?? "",
      ...overrides,
    });
  const summaryRoute = (summaries: Awaited<ReturnType<typeof summarizeAgentModels>>, type: string) =>
    summaries.find((summary) => summary.agentType === type)?.route;

  for (const defaultId of ["agents-default", null]) {
    const summaries = await summarizeAgentModels({ connections: store(defaultId), configuredAgents: configs });
    const { resolvedAgents } = await resolveRuns(store(defaultId), configs);
    for (const summary of summaries) {
      const run = resolvedAgents.find((agent) => agent.type === summary.agentType);
      assert.equal(summary.agentId, `config-${summary.agentType}`, "a custom agent's row opens by its saved id");
      if (summary.route?.unavailable) {
        assert.equal(run, undefined, `${summary.agentType}: an agent the list marks as skipped does not run`);
        continue;
      }
      assert.ok(run, `${summary.agentType}: an agent the list shows a model for runs`);
      assert.equal(run.connectionId, summary.route?.primary?.connectionId ?? null, `${summary.agentType}: same model`);
      assert.equal(run.model, summary.route?.primary?.model ?? "chat-model", `${summary.agentType}: same model name`);
    }
  }

  const summaries = await summarizeAgentModels({ connections: store("agents-default"), configuredAgents: configs });
  assert.deepEqual(summaryRoute(summaries, "summary-own"), {
    source: "agent",
    primary: { connectionId: "own", name: "Own model", model: "own-model" },
    fallback: { connectionId: "backup", name: "Backup", model: "backup-model" },
    outputCap: 1024,
    maxOutputTokens: 2048,
    contextMessages: 8,
  });
  assert.deepEqual(summaryRoute(summaries, "summary-default"), {
    source: "default",
    primary: { connectionId: "agents-default", name: "Agents default", model: "default-model" },
    fallback: { connectionId: "backup", name: "Backup", model: "backup-model" },
    outputCap: null,
    maxOutputTokens: 4096,
    contextMessages: 5,
  });
  assert.equal(summaryRoute(summaries, "summary-deleted")?.unavailable, "deleted");
  assert.equal(summaryRoute(summaries, "summary-no-model")?.unavailable, "no_model");
  assert.equal(summaryRoute(summaries, "summary-on-backup")?.fallback, null, "a model is never its own fallback");
  const withoutDefault = await summarizeAgentModels({ connections: store(null), configuredAgents: configs });
  assert.equal(summaryRoute(withoutDefault, "summary-default")?.source, "chat", "no Agent default: the chat's model");
  assert.equal(summaryRoute(withoutDefault, "summary-default")?.primary, undefined);

  // A chat with a fixed model names it for agents on the chat's model, and character routing on it fails over like
  // the reply: through Main's "If it fails" model (generate.routes chatConnectionMainFallback).
  const routingAgent = {
    ...agentConfig("summary-routing", null, {
      resultType: "character_activity_update",
      customCapabilities: { manage_chat_characters: true },
    }),
    phase: "pre_generation",
  };
  const inChat = await summarizeAgentModels({
    connections: store(null),
    configuredAgents: [...configs, routingAgent],
    chatConnectionId: "chat-connection",
  });
  assert.deepEqual(summaryRoute(inChat, "summary-default"), {
    source: "chat",
    primary: { connectionId: "chat-connection", name: "Chat model", model: "chat-model" },
    fallback: { connectionId: "backup", name: "Backup", model: "backup-model" },
    outputCap: null,
    maxOutputTokens: 4096,
    contextMessages: 5,
  });
  assert.deepEqual(
    summaryRoute(inChat, "summary-routing")?.fallback,
    { connectionId: "main-backup", name: "Main backup", model: "main-backup-model" },
    "character routing on the chat's model names Main's fallback",
  );

  // The run's fallback is the one the list names, and its notice names the agent and the connection that failed.
  const notices: GenerationFallbackNotice[] = [];
  const controller = new AbortController();
  const [ownRun] = (
    await resolveRuns(store("agents-default"), [configs[0]!], (notice) => {
      notices.push(notice);
      // Stop before the fallback's own request: the notice is what this proves.
      controller.abort();
    })
  ).resolvedAgents;
  await executeAgent(ownRun!, { ...context, signal: controller.signal }, ownRun!.provider, ownRun!.model);
  assert.equal(notices.length, 1, "the failed agent request is announced once");
  assert.equal(notices[0]?.connectionName, summaryRoute(summaries, "summary-own")?.fallback?.name);
  assert.equal(notices[0]?.failed?.connectionName, "Own model");
  assert.deepEqual(notices[0]?.agents, [
    { id: "config-summary-own", type: "summary-own", name: "Agent summary-own", custom: true },
  ]);

  // A batched request names every agent in it.
  class PaymentRequiredProvider extends BaseLLMProvider {
    constructor() {
      super("", "");
    }

    async *chat(_messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<string, void, unknown> {
      throw new LLMHttpError("payment required", { status: 402 });
    }
  }
  const batchNotices: GenerationFallbackNotice[] = [];
  const batchController = new AbortController();
  const failingProvider = withConnectionFallbackProvider({
    primary: new PaymentRequiredProvider(),
    primaryConnectionId: "own",
    primaryConnectionName: "Own model",
    fallbackConnection: rows[2] as FallbackConnection,
    fallbackBaseUrl: endpoint,
    category: "agents",
    onFallback: (notice) => {
      batchNotices.push(notice);
      batchController.abort();
    },
  });
  await executeAgentBatch(
    [makeAgent("world-state", "game_state_update"), makeAgent("quest", "quest_update")],
    { ...context, signal: batchController.signal },
    failingProvider,
    "own-model",
  );
  assert.equal(batchNotices.length, 1, "a batched request fails over once");
  assert.deepEqual(
    batchNotices[0]?.agents?.map((agent) => agent.name),
    ["world-state", "quest"],
    "the notice names every agent in the batch",
  );
  assert.deepEqual(batchNotices[0]?.failed, {
    connectionId: "own",
    connectionName: "Own model",
    model: "own-model",
    reason: "error",
    status: 402,
    // The provider's short detail, which the notice shows instead of a bare "error 402" (QC panel 7).
    detail: "payment required",
  });

  // An agent on the chat's model names the chat's connection when it fails over, as the reply's notice does.
  const chatNotices: GenerationFallbackNotice[] = [];
  const chatController = new AbortController();
  const [chatRun] = (
    await resolveRuns(
      store(null),
      [configs[1]!],
      (notice) => {
        chatNotices.push(notice);
        chatController.abort();
      },
      { chatProvider: new PaymentRequiredProvider(), chatConnectionName: "Chat model" },
    )
  ).resolvedAgents;
  await executeAgent(chatRun!, { ...context, signal: chatController.signal }, chatRun!.provider, chatRun!.model);
  assert.equal(chatNotices[0]?.failed?.connectionName, "Chat model");
}
