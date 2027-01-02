// While a request asks for Debug mode, each agent call's thinking goes out with that call's agent_debug event (#11685):
// from the provider's own channel and from tags ahead of the answer, bounded, and only to the request that asked.
// Without Debug mode nothing is kept or sent. Either way the agent's result, the text it injects and its provider
// requests are the same, and no thinking is saved. A call its fallback connection answers shows only the fallback's
// thinking, and thoughts a person cleared stay cleared in the store Agent activity reads (#11767).
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { runNamedCases, type RegressionCase } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";
import type { AgentCallDebugEvent, AgentContext } from "../../../packages/shared/src/types/agent.js";
import type { GenerationFallbackNotice } from "../../../packages/shared/src/types/generation-integration.js";
import type { ChatCompletionResult, ChatOptions } from "../../../packages/server/src/services/llm/base-provider.js";

const store = makeTempStore("agent-thinking");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
process.env.LOG_FILE_LEVEL = "silent";
delete process.env.DEBUG_AGENTS;
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { closeDB, getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { logger } = await import("../../../packages/server/src/lib/logger.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { executeAgent, executeAgentBatch } =
  await import("../../../packages/server/src/services/agents/agent-executor.js");
const { AGENT_THINKING_LIMIT, completeAgentCall } =
  await import("../../../packages/server/src/services/agents/agent-progress.js");
const { ConnectionFallbackProvider } =
  await import("../../../packages/server/src/services/llm/connection-fallback-provider.js");
const { BaseLLMProvider } = await import("../../../packages/server/src/services/llm/base-provider.js");
const { useAgentStore } = await import("../../../packages/client/src/stores/agent.store.js");

const START_CUT = `[Start cut: only the last ${AGENT_THINKING_LIMIT} characters are kept.]\n`;
const HINT = "Keep the lantern lit.";

// ── Runs of several calls: each call's thinking goes out under its own label ─────────────────────────────────────────
type Answer = {
  thinking?: string;
  content?: string;
  toolCalls?: ChatCompletionResult["toolCalls"];
  finishReason?: string;
  fails?: Error;
};
class ScriptedProvider extends BaseLLMProvider {
  constructor(readonly answer: (prompt: string, options: ChatOptions) => Answer) {
    super("http://localhost", "");
  }
  async *chat(): AsyncGenerator<string, void, unknown> {}
  override async chatComplete(messages: Array<{ content: string }>, options: ChatOptions) {
    const answer = this.answer(messages.map((message) => message.content).join("\n"), options);
    if (answer.thinking) options.onThinking?.(answer.thinking);
    if (answer.content) await options.onToken?.(answer.content);
    if (answer.fails) throw answer.fails;
    return {
      content: answer.content ?? "",
      toolCalls: answer.toolCalls ?? [],
      finishReason: answer.finishReason ?? "stop",
    };
  }
}
const tracker = {
  id: "tracker-id",
  type: "world-state",
  name: "World tracker",
  phase: "post_processing",
  promptTemplate: "Return the world state as JSON.",
  connectionId: null,
  settings: { maxTokens: 1024, contextSize: 5 },
  isCustomAgent: false,
};
const debugging = (extra: Partial<AgentContext> = {}) => {
  const events: AgentCallDebugEvent[] = [];
  const context: AgentContext = {
    chatId: "thinking-fixture",
    chatMode: "roleplay",
    recentMessages: [],
    characters: [],
    persona: null,
    memory: {},
    writableLorebookIds: null,
    chatSummary: null,
    streaming: true,
    agentDebug: (event) => events.push(event),
    ...extra,
  };
  const thoughts = () =>
    events
      .filter((event) => event.thinking)
      .map(({ stage, lane, round, retry, thinking }) => ({
        stage,
        ...(retry ? { retry } : {}),
        ...(lane ? { lane } : {}),
        ...(round ? { round } : {}),
        thinking,
      }));
  return { context, events, thoughts };
};

const cases: RegressionCase[] = [
  {
    name: "a JSON retry has its own thinking",
    run: async () => {
      const { context, events, thoughts } = debugging();
      let calls = 0;
      const result = await executeAgent(
        tracker,
        context,
        new ScriptedProvider(() =>
          calls++ === 0
            ? { thinking: "First idea.", content: "not JSON" }
            : { content: '<think>Second idea.</think>{"location":"Road"}' },
        ),
        "fixture",
      );
      assert.deepEqual(result.data, { location: "Road" });
      assert.deepEqual(thoughts(), [
        { stage: "response", thinking: "First idea." },
        { stage: "retry_response", thinking: "Second idea." },
      ]);
      assert.ok(events.every((event) => event.stage.endsWith("response") || !("thinking" in event)));
    },
  },
  {
    name: "each tool round has its own thinking",
    run: async () => {
      const { context, thoughts } = debugging();
      const result = await executeAgent(
        tracker,
        context,
        new ScriptedProvider((prompt) =>
          prompt.includes("The gate is shut.")
            ? { thinking: "Now I know.", content: '{"location":"Gate"}' }
            : {
                thinking: "I need to look.",
                toolCalls: [{ id: "look", type: "function", function: { name: "look", arguments: "{}" } }],
              },
        ),
        "fixture",
        {
          tools: [{ type: "function", function: { name: "look", description: "Look", parameters: {} } }],
          executeToolCall: async () => "The gate is shut.",
        },
      );
      assert.deepEqual(result.data, { location: "Gate" });
      assert.deepEqual(thoughts(), [
        { stage: "response", round: 1, thinking: "I need to look." },
        { stage: "response", round: 2, thinking: "Now I know." },
      ]);
    },
  },
  {
    name: "each Beholder lane and the take-off repair have their own thinking",
    run: async () => {
      const lanes = ["worn", "wounds", "holding", "species", "flags"];
      const { context, thoughts } = debugging({
        recentMessages: [
          { role: "assistant", content: "Maggie peels off her muddy gloves and ties a wool scarf around her neck." },
        ],
      });
      await executeAgent(
        { ...tracker, type: "beholder", promptTemplate: lanes.map((lane) => `[${lane}]\nExtract ${lane}.`).join("\n") },
        context,
        new ScriptedProvider((prompt) => {
          const lane = lanes.find((name) => prompt.includes(`Extract ${name}.`))!;
          const content = lane === "worn" ? { worn: [{ item: "scarf" }] } : null;
          return {
            thinking: `About ${lane}.`,
            content: JSON.stringify(
              content ? { changed: true, delta: { Maggie: { body: { neck: content } } } } : { changed: false },
            ),
          };
        }),
        "fixture",
      );
      assert.deepEqual(
        thoughts().sort((left, right) => lanes.indexOf(left.lane!) - lanes.indexOf(right.lane!)),
        [
          { stage: "response", lane: "worn", thinking: "About worn." },
          { stage: "retry_response", lane: "worn", thinking: "About worn." },
          ...lanes.slice(1).map((lane) => ({ stage: "response", lane, thinking: `About ${lane}.` })),
        ],
        "each lane and the take-off repair have their own",
      );
    },
  },
  {
    name: "a batch's thinking belongs to all its agents, and the scene check rebuilds the answer without losing it",
    run: async () => {
      const other = { ...tracker, id: "persona-id", type: "persona-stats", name: "Persona tracker" };
      const { context, thoughts, events } = debugging({
        sceneCheck: { trackerAgentIds: [tracker.id], prompt: "Check this scene.", claimed: false },
      });
      const roomy = new ScriptedProvider(() => ({
        content: `<think>Both at once.</think>${JSON.stringify({
          "world-state": { location: "Road" },
          "persona-stats": { hp: 10 },
          __scene_check: { ends: [] },
        })}`,
      }));
      Object.defineProperty(roomy, "maxContextValue", { value: 32768 });
      const results = await executeAgentBatch([tracker, other], context, roomy, "fixture");
      assert.ok(results.length === 2 && results.every((result) => result.success));
      assert.ok(!JSON.stringify(results).includes("Both at once"));
      assert.deepEqual(context.sceneCheck!.result, { ends: [] });
      assert.deepEqual(thoughts(), [{ stage: "response", thinking: "Both at once." }]);
      assert.deepEqual(events.at(-1)!.batchedAgentTypes, ["world-state", "persona-stats"]);
    },
  },
  {
    name: "a reply cut off inside its tags still shows what the model thought",
    run: async () => {
      const cut = debugging();
      await executeAgent(
        tracker,
        cut.context,
        new ScriptedProvider(() => ({ content: "<think>Never finished", finishReason: "length" })),
        "fixture",
      );
      assert.deepEqual(cut.thoughts()[0], { stage: "response", thinking: "Never finished" });
    },
  },
  {
    name: "a call that fails after thinking still shows what the model thought",
    run: async () => {
      const failed = debugging();
      const result = await executeAgent(
        tracker,
        failed.context,
        new ScriptedProvider(() => ({ thinking: "Almost there.", fails: new Error("Connection lost") })),
        "fixture",
      );
      assert.equal(result.success, false);
      assert.deepEqual(failed.thoughts(), [{ stage: "error", thinking: "Almost there." }]);
    },
  },
  {
    name: "a JSON retry that fails says that it was the retry",
    run: async () => {
      const retried = debugging();
      let calls = 0;
      await executeAgent(
        tracker,
        retried.context,
        new ScriptedProvider(() =>
          calls++ === 0 ? { content: "not JSON" } : { thinking: "Once more.", fails: new Error("Connection lost") },
        ),
        "fixture",
      );
      assert.deepEqual(retried.thoughts(), [{ stage: "error", retry: true, thinking: "Once more." }]);
    },
  },
  {
    name: "blank space at the cut does not hide that the start is missing",
    run: async () => {
      const blank = debugging();
      const long = `${"x".repeat(AGENT_THINKING_LIMIT * 2)} `;
      await executeAgent(
        tracker,
        blank.context,
        new ScriptedProvider(() => ({ thinking: long, content: "{}" })),
        "fixture",
      );
      assert.ok(blank.thoughts()[0]!.thinking!.startsWith(START_CUT));
    },
  },
  {
    name: "without debugging the provider's answer comes back as it was, and an unstreamed call hears no thinking",
    run: async () => {
      const answered = { content: "<think>Quiet.</think>ok", toolCalls: [], finishReason: "stop" };
      const quiet = {
        chatComplete: async (_messages: unknown, options: ChatOptions) => {
          if (options.temperature === 0) assert.equal(options.onThinking, undefined);
          return answered;
        },
      } as unknown as InstanceType<typeof BaseLLMProvider>;
      for (const agentProgress of [undefined, () => {}])
        for (const options of [{ stream: true }, { stream: false, temperature: 0 }])
          assert.equal(
            await completeAgentCall({ agentProgress }, [tracker], quiet, [], { model: "m", ...options }),
            answered,
          );
    },
  },
];

// ── A call its fallback connection answers: the failed connection's thinking is not the answer's (#11767) ─────────────
const withBackup = (primary: () => Answer, fallback: () => Answer, onNotice?: () => void) => {
  const notices: GenerationFallbackNotice[] = [];
  const provider = new ConnectionFallbackProvider(
    new ScriptedProvider(primary),
    new ScriptedProvider(fallback),
    {
      id: "backup",
      name: "Backup",
      provider: "custom",
      baseUrl: "http://localhost",
      apiKey: "",
      model: "backup-model",
    },
    "agents",
    (notice) => {
      notices.push(notice);
      onNotice?.();
    },
  );
  return { provider, notices };
};
cases.push(
  ...[
    { failure: "fails", fails: new Error("Connection lost") },
    { failure: "answers nothing", fails: undefined },
  ].flatMap(({ failure, fails }) =>
    [true, false].flatMap((streaming) =>
      ["Fallback idea.", undefined].map((thinking) => ({
        name: `${streaming ? "streamed" : "not streamed"}, a connection thinks and ${failure}: the answer of its fallback has ${thinking ? "the fallback's thinking only" : "no thinking"}`,
        run: async () => {
          const { context, events, thoughts } = debugging({ streaming });
          const run = async (used: AgentContext) => {
            const { provider, notices } = withBackup(
              () => ({ thinking: "Failed idea.", fails }),
              () => ({ thinking, content: '{"location":"Road"}' }),
            );
            const { data, success } = await executeAgent(tracker, used, provider, "fixture");
            return { data, success, notices };
          };
          const debugged = await run(context);
          assert.deepEqual(thoughts(), thinking ? [{ stage: "response", thinking }] : []);
          assert.equal(events.filter((event) => event.stage === "response").length, 1);
          assert.deepEqual(debugged.data, { location: "Road" });
          assert.equal(debugged.notices.length, 1);
          assert.deepEqual(
            await run({ ...context, agentDebug: undefined }),
            debugged,
            "Debug mode changes neither the result nor what the fallback reports",
          );
        },
      })),
    ),
  ),
  {
    name: "a fallback that fails too reports its own thinking, not what the first connection wrote in tags",
    run: async () => {
      const { context, thoughts } = debugging();
      const { provider } = withBackup(
        () => ({ content: "<think>Failed idea.</think>", fails: new Error("Connection lost") }),
        () => ({ content: "<think>Fallback idea.</think>", fails: new Error("Also lost") }),
      );
      await assert.rejects(completeAgentCall(context, [tracker], provider, [], { model: "fixture" }), /Also lost/u);
      assert.deepEqual(thoughts(), [{ stage: "error", thinking: "Fallback idea." }]);
    },
  },
  {
    name: "a call stopped before its fallback is asked still shows what the first connection thought",
    run: async () => {
      const stop = new AbortController();
      const { context, thoughts } = debugging({ signal: stop.signal });
      let asked = false;
      const { provider, notices } = withBackup(
        () => ({ thinking: "Failed idea.", fails: new Error("Connection lost") }),
        () => {
          asked = true;
          return { content: "{}" };
        },
        () => stop.abort(),
      );
      await assert.rejects(completeAgentCall(context, [tracker], provider, [], { model: "fixture" }));
      assert.equal(notices.length, 1);
      assert.equal(asked, false);
      assert.deepEqual(thoughts(), [{ stage: "error", thinking: "Failed idea." }]);
    },
  },
);

// ── The client's store: the latest run's calls, for this session only ────────────────────────────────────────────────
const kept = () => useAgentStore.getState().agentThinking.map((entry) => `${entry.runId}:${entry.thinking}`);
const debugCall = (stage: AgentCallDebugEvent["stage"], thinking?: string): AgentCallDebugEvent => ({
  stage,
  agentId: "a",
  agentType: "world-state",
  agentName: "World tracker",
  phase: "post_processing",
  model: "fixture",
  maxTokens: 1,
  messageCount: 1,
  ...(thinking ? { thinking } : {}),
});
/** What a debug event of a run does: the run began after the last clear, unless the case says otherwise. */
const addThinking = (
  chatId: string,
  runId: string,
  call: AgentCallDebugEvent,
  clearsAtStart = useAgentStore.getState().thinkingClears,
) => useAgentStore.getState().addAgentThinking(chatId, runId, call, clearsAtStart);
/** The store as a page load leaves it, with run "one" under way in chat-a. */
const freshStore = () => {
  const state = useAgentStore.getState();
  state.reset();
  state.setProcessingRun("one", true, "chat-a");
  return state;
};
cases.push(
  {
    name: "the client keeps answers, and failures that had thoughts",
    run: () => {
      freshStore();
      addThinking("chat-a", "one", debugCall("request"));
      addThinking("chat-a", "one", debugCall("response", "Thought."));
      addThinking("chat-a", "one", debugCall("retry_response"));
      addThinking("chat-a", "one", debugCall("error"));
      addThinking("chat-a", "one", debugCall("error", "Late thought."));
      addThinking("chat-a", "one", { ...debugCall("error", "Last try."), retry: true });
      assert.deepEqual(
        kept(),
        ["one:Thought.", "one:", "one:Late thought.", "one:Last try."],
        "answers, and failures that had thoughts",
      );
      assert.deepEqual(
        useAgentStore.getState().agentThinking.map((entry) => entry.retry),
        [false, true, false, true],
      );
    },
  },
  {
    name: "a new run's thoughts replace those of the chat's last run, and no other chat's",
    run: () => {
      const state = freshStore();
      addThinking("chat-a", "one", debugCall("response", "Thought."));
      addThinking("chat-b", "other", debugCall("response", "Elsewhere."));
      state.setProcessingRun("one", false, "chat-a");
      state.setProcessingRun("two", true, "chat-a");
      assert.deepEqual(kept(), ["other:Elsewhere."], "a new run replaces the chat's last one");
    },
  },
  {
    name: "the client keeps the last 50 calls, and clearing the activity clears them",
    run: () => {
      const state = freshStore();
      state.setProcessingRun("two", true, "chat-a");
      for (let index = 0; index < 60; index++) addThinking("chat-a", "two", debugCall("response", `${index}`));
      assert.equal(kept().length, 50);
      assert.equal(kept().at(-1), "two:59");
      state.clearThoughtBubbles();
      assert.deepEqual(kept(), [], "clearing the activity clears it");
    },
  },
  ...(
    [
      ["Clear all", () => useAgentStore.getState().clearThoughtBubbles()],
      ["opening another chat", () => useAgentStore.getState().resetForChatChange()],
    ] as const
  ).map(([name, clear]) => ({
    name: `${name}: the thoughts of a run under way stay cleared, and a new run's show`,
    run: () => {
      freshStore();
      const clearsAtStart = useAgentStore.getState().thinkingClears;
      addThinking("chat-a", "one", debugCall("response", "Before."), clearsAtStart);
      assert.deepEqual(kept(), ["one:Before."]);
      clear();
      addThinking("chat-a", "one", debugCall("response", "After."), clearsAtStart);
      assert.deepEqual(kept(), []);
      addThinking("chat-a", "two", debugCall("response", "New."));
      assert.deepEqual(kept(), ["two:New."]);
    },
  })),
);

// ── Over HTTP: the made-up provider thinks beside its answer, or in tags ahead of it when the prompt says INLINE ──
type ProviderRequest = { model: string; messages: Array<{ content: string }> };
const requests: ProviderRequest[] = [];
const provider = await startFakeProvider((_request, response, raw) => {
  const body = JSON.parse(raw) as ProviderRequest;
  requests.push(body);
  const prompt = body.messages.map((message) => message.content).join("\n");
  const delta = (value: Record<string, string>, finish_reason: string | null = null) => ({
    choices: [{ index: 0, delta: value, finish_reason }],
  });
  if (!prompt.includes("THINKING_FIXTURE")) {
    writeEventStream(response, [delta({ content: "The story continues." }), delta({}, "stop"), "[DONE]"]);
    return;
  }
  const person = /PERSON_\w+/u.exec(prompt)?.[0] ?? "";
  const thought = prompt.includes("LONG_THOUGHT")
    ? [`${person} THOUGHT start`, "x".repeat(AGENT_THINKING_LIMIT * 3), "decided."]
    : [`${person} THOUGHT start, `, "decided."];
  const inline = prompt.includes("INLINE");
  writeEventStream(response, [
    ...(inline
      ? [delta({ content: `<think>${thought.join("")}</think>\n` })]
      : thought.map((reasoning_content) => delta({ reasoning_content }))),
    delta({ content: HINT.slice(0, 9) }),
    delta({ content: HINT.slice(9) }),
    delta({}, "stop"),
    "[DONE]",
  ]);
});

const db = await getDB();
const chats = createChatsStorage(db);
const agents = createAgentsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });

type SseEvent = { type: string; data: Record<string, unknown> };
const eventsOf = (body: string) =>
  body
    .split("\n\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => JSON.parse(line.slice("data: ".length)) as SseEvent);
const callsOf = (body: string) =>
  eventsOf(body)
    .filter((event) => event.type === "agent_debug" && event.data.stage === "response")
    .map((event) => event.data as unknown as AgentCallDebugEvent);
const resultOf = (body: string) => {
  const { agentType, resultType, data, success, error } = eventsOf(body).find(
    (event) => event.type === "agent_result",
  )!.data;
  return { agentType, resultType, data, success, error };
};

try {
  const connection = await createConnectionsStorage(db).create({
    name: "Local fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 32768,
  });
  assert.ok(connection);
  const createAgent = async (type: string, prompt: string, phase = "post_processing") =>
    assert.ok(
      await agents.create({
        type,
        name: type,
        phase,
        connectionId: connection.id,
        promptTemplate: `THINKING_FIXTURE ${prompt}`,
        settings: { resultType: "context_injection", batchWithOtherAgents: false },
      }),
    );
  const createChat = async (type: string) => {
    const chat = await chats.create({ name: type, mode: "roleplay", characterIds: [], connectionId: connection.id });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, { enableAgents: true, enableTools: false, activeAgentIds: [type] });
    await chats.createMessage({ chatId: chat.id, role: "user", content: "Read the ledger." });
    await chats.createMessage({ chatId: chat.id, role: "assistant", content: "The ledger lies open." });
    return { id: chat.id, type };
  };
  const chatFor = async (type: string, prompt: string) => {
    await createAgent(type, prompt);
    return createChat(type);
  };
  const retry = async (chat: { id: string; type: string }, options: { debugMode?: boolean; streaming?: boolean }) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/retry-agents",
      payload: { chatId: chat.id, agentTypes: [chat.type], ...options },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.body;
  };

  const first = await chatFor("person-one-agent", "PERSON_FIRST");
  const second = await chatFor("person-two-agent", "PERSON_SECOND");
  await runNamedCases([
    ...(
      [
        ["thinks-beside", "PERSON_ONE"],
        ["thinks-inline", "PERSON_ONE INLINE"],
      ] as const
    ).map(([type, prompt]) => ({
      name: `${type}: only a request with Debug mode gets the thinking, and its result stays the same`,
      run: async () => {
        const chat = await chatFor(type, prompt);
        for (const streaming of [true, false]) {
          requests.length = 0;
          const off = await retry(chat, { streaming });
          const on = await retry(chat, { streaming, debugMode: true });
          const label = `${type}, ${streaming ? "streamed" : "not streamed"}`;
          const [call] = callsOf(on);
          assert.equal(call?.thinking, "PERSON_ONE THOUGHT start, decided.", label);
          assert.equal(call?.agentName, type, label);
          assert.deepEqual(resultOf(on), resultOf(off), `${label}: Debug mode does not change the result`);
          assert.deepEqual(resultOf(on).data, { text: HINT }, `${label}: the result holds no thinking`);
          assert.deepEqual(requests[1], requests[0], `${label}: Debug mode does not change what the provider is asked`);
          assert.ok(!off.includes("agent_debug") && !off.includes("THOUGHT"), `${label}: nothing is sent without it`);
          assert.ok(
            eventsOf(on).every((event) => event.type === "agent_debug" || !JSON.stringify(event).includes("THOUGHT")),
            `${label}: only the debug event carries it`,
          );
        }
      },
    })),
    ...(
      [
        ["long-beside", "PERSON_ONE LONG_THOUGHT"],
        ["long-inline", "PERSON_ONE LONG_THOUGHT INLINE"],
      ] as const
    ).map(([type, prompt]) => ({
      name: `${type}: a long thought keeps its end, says that its start was cut, and stays within the limit`,
      run: async () => {
        const [call] = callsOf(await retry(await chatFor(type, prompt), { debugMode: true }));
        assert.equal(call?.thinking?.length, START_CUT.length + AGENT_THINKING_LIMIT, type);
        assert.ok(call.thinking.startsWith(START_CUT), `${type} says its start was cut`);
        assert.ok(call.thinking.endsWith("xdecided."), `${type} keeps its end`);
      },
    })),
    {
      name: "two people at once on one server: each gets their own agent's thinking, or none without Debug mode",
      run: async () => {
        for (const secondDebugs of [false, true]) {
          const [firstBody, secondBody] = await Promise.all([
            retry(first, { debugMode: true }),
            retry(second, { debugMode: secondDebugs }),
          ]);
          assert.ok(callsOf(firstBody)[0]?.thinking?.includes("PERSON_FIRST"));
          assert.ok(!firstBody.includes("PERSON_SECOND"));
          assert.ok(!secondBody.includes("PERSON_FIRST"), "one person's agent thinking never reaches another");
          assert.equal(secondBody.includes("PERSON_SECOND THOUGHT"), secondDebugs);
        }
      },
    },
    {
      name: "DEBUG_AGENTS logs the thinking for the server's owner and sends nothing to a request without Debug mode",
      run: async () => {
        const warn = logger.warn.bind(logger);
        const logged: unknown[][] = [];
        logger.warn = ((...args: unknown[]) => void logged.push(args)) as typeof logger.warn;
        process.env.DEBUG_AGENTS = "1";
        try {
          const body = await retry(first, {});
          assert.ok(!body.includes("agent_debug") && !body.includes("THOUGHT"));
          assert.ok(
            logged.some(([message, ...values]) => {
              const line = [message, ...values].join(" ");
              return (
                line.includes("[agent-debug] %s thinking") && line.includes("PERSON_FIRST THOUGHT start, decided.")
              );
            }),
            "the debug log holds the thinking",
          );
          delete process.env.DEBUG_AGENTS;
          logged.length = 0;
          await retry(first, {});
          assert.ok(!JSON.stringify(logged).includes("THOUGHT"), "without debugging the log holds none");
        } finally {
          delete process.env.DEBUG_AGENTS;
          logger.warn = warn;
        }
      },
    },
    {
      name: "a reply's own agents: the thinking arrives with Debug mode on, and the main prompt gets the same injected text",
      run: async () => {
        await createAgent("before-reply", "PERSON_ONE INLINE", "pre_generation");
        const mainPrompts: string[] = [];
        for (const debugMode of [false, true]) {
          const story = await createChat("before-reply");
          requests.length = 0;
          const response = await app.inject({
            method: "POST",
            url: "/api/generate/",
            payload: { chatId: story.id, userMessage: "Turn the page.", debugMode },
          });
          assert.equal(response.statusCode, 200, response.body);
          assert.equal(
            callsOf(response.body)[0]?.thinking,
            debugMode ? "PERSON_ONE THOUGHT start, decided." : undefined,
          );
          const main = requests.find((request) => !JSON.stringify(request.messages).includes("THINKING_FIXTURE"));
          mainPrompts.push(JSON.stringify(main?.messages));
        }
        assert.ok(mainPrompts[0]!.includes(HINT), "the agent's text is injected into the main prompt");
        assert.ok(!mainPrompts[0]!.includes("THOUGHT"));
        assert.equal(mainPrompts[1], mainPrompts[0], "Debug mode does not change the main prompt");
      },
    },
    {
      name: "no thinking is saved",
      run: async () => {
        await app.close();
        await closeDB();
        // Agent prompts are saved with the fixtures, so look for words only the thoughts hold.
        for (const file of readdirSync(store.dir, { recursive: true, withFileTypes: true })) {
          if (!file.isFile()) continue;
          const text = readFileSync(join(file.parentPath, file.name), "latin1");
          assert.ok(!text.includes("THOUGHT start"), `${file.name} holds an agent's thinking`);
        }
      },
    },
    ...cases,
  ]);
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
