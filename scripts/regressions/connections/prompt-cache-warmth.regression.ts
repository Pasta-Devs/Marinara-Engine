import assert from "node:assert/strict";
import { mock } from "node:test";
import type {
  ChatMessage,
  ChatOptions,
  LLMUsage,
  PromptCacheReport,
  PromptCacheTarget,
} from "../../../packages/shared/src/index.js";
import {
  createKeepWarmLimit,
  readPromptCacheStatus,
  recordPromptCache,
} from "../../../packages/server/src/services/generation/prompt-cache-warmth.js";
import { createPromptCacheCheck } from "../../../packages/server/src/services/generation/prompt-cache-check.js";
import { ConnectionFallbackProvider } from "../../../packages/server/src/services/llm/connection-fallback-provider.js";
import { AnthropicProvider } from "../../../packages/server/src/services/llm/providers/anthropic.provider.js";
import {
  __setSdkForTesting,
  ClaudeSubscriptionProvider,
} from "../../../packages/server/src/services/llm/providers/claude-subscription.provider.js";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { runNamedCases, type RegressionCase } from "../fixtures/named-cases.js";

// A key in the developer's own environment would switch the subscription to API billing and its 5-minute cache.
delete process.env.ANTHROPIC_API_KEY;

const MINUTE = 60_000;
const TARGET: PromptCacheTarget = {
  connectionId: "c1",
  provider: "anthropic",
  baseUrl: "https://api.anthropic.com/v1",
  model: "claude-opus-5-6",
};
const HIT: LLMUsage = { promptTokens: 4, completionTokens: 0, totalTokens: 4, cachedPromptTokens: 9_000 };
const drain = async (reply: AsyncGenerator<string, LLMUsage | void, unknown>) => {
  while (!(await reply.next()).done);
};
const cases: RegressionCase[] = [];

cases.push({
  name: "notices a changed prompt",
  run: async () => {
    const older = Array.from({ length: 30 }, (_, i) => `Turn ${i} about the lighthouse and the fog.`);
    const prompt = { system: "You are Odile.", history: older, end: "The tide is in." };
    const build = async () => [prompt.system, ...prompt.history, prompt.end];
    // As sent: neighbouring turns joined, and something in front that only a real reply has.
    const sent = ["<agent notes>", prompt.system, older.join("\n\n")].join("\n");
    const check = await createPromptCacheCheck(sent, build);
    assert.ok(check);
    assert.equal(await check(), false);
    prompt.end = "The tide is out.";
    prompt.history = [...older, "A new turn."];
    assert.equal(await check(), false, "what follows the cached part may change");
    prompt.history = older.with(3, "Turn 3, edited.");
    assert.equal(await check(), true, "an edited old message");
    prompt.history = older.with(3, older[3]!.replace("the fog", "thefog"));
    assert.equal(await check(), true, "only a space is gone");
    prompt.history = older.with(3, older[3]!.replace("the fog", "the  fog"));
    assert.equal(await check(), true, "only a space more");
    prompt.history = older.with(-1, `${older.at(-1)} Edited.`);
    assert.equal(await check(), true, "words added to the last cached message");
    prompt.history = older;
    assert.equal(await check(), false, "changed back");
    prompt.system = "You are Mara.";
    assert.equal(await check(), true, "another preset");

    // The marker can sit inside a built message, when a reply adds its changing part to the same one.
    prompt.system = "You are Odile.";
    prompt.history = [...older.slice(0, -1), `${older.at(-1)} Changing note.`];
    const inside = await createPromptCacheCheck(sent, build);
    prompt.history = [...older.slice(0, -1), `${older.at(-1)} Another note.`];
    assert.equal(await inside?.(), false, "only what follows the marker changed");
    prompt.history = [...older.slice(0, -1), "Turn 29, edited. Another note."];
    assert.equal(await inside?.(), true);
    prompt.history = older;

    assert.equal(await createPromptCacheCheck("Something the built prompt never has.", build), null);
    assert.equal(await createPromptCacheCheck("", build), null);
    prompt.system = "You are Odile.";
    assert.ok(await createPromptCacheCheck(sent, build));
    let roll = 0;
    assert.equal(
      await createPromptCacheCheck(sent, async () => [`${++roll}`, ...(await build())]),
      null,
      "a random macro",
    );

    // A newer message quotes the whole end of the cached part, and is edited afterwards.
    const quote = older.slice(-12).join(" ");
    prompt.end = `${quote} Right?`;
    const quoted = await createPromptCacheCheck(sent, build);
    prompt.end = "Never mind.";
    assert.equal(await quoted?.(), false, "only what was cached counts");

    // A long chat: services name only the end of what they cached, and the same words were also said much earlier.
    const long = Array.from({ length: 300 }, (_, i) => `Turn ${i} about the harbour and the storm.`);
    long[40] = quote;
    long.push(quote);
    prompt.history = long;
    prompt.end = "And now?";
    const longCheck = await createPromptCacheCheck([prompt.system, ...long].join("\n").slice(-2_000), build);
    prompt.end = "Never mind.";
    assert.equal(await longCheck?.(), false);
    prompt.history = long.with(200, "Turn 200, edited.");
    assert.equal(await longCheck?.(), true, "an edit after the earlier place");
  },
});

cases.push({
  name: "sends in time, and stops when it should",
  run: async () => {
    mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
    try {
      const settle = async () => {
        for (let i = 0; i < 40; i++) await Promise.resolve();
      };
      /** Moves on in small steps. An open chat asks every minute. */
      const pass = async (minutes: number, chatId: string | null) => {
        for (let second = 0; second < minutes * 60; second += 15) {
          if (chatId && second % 60 === 0) await readPromptCacheStatus(chatId);
          mock.timers.tick(15_000);
          await settle();
        }
      };
      const start = (
        chatId: string,
        {
          limit = 3,
          usage = HIT,
          busy = () => false,
        }: { limit?: number; usage?: LLMUsage | Error; busy?: () => boolean } = {},
      ) => {
        const sent: number[] = [];
        const from = Date.now();
        const report: PromptCacheReport = {
          startedAt: from,
          lifetimeMs: 5 * MINUTE,
          refresh: async () => {
            sent.push((Date.now() - from) / 1_000);
            if (usage instanceof Error) throw usage;
            return usage;
          },
        };
        recordPromptCache(chatId, report, { answeredBy: TARGET, readLimit: async () => limit, isBusy: busy });
        return { sent, report };
      };

      // The prompt changes before the cache is due, and back again just in time.
      let text = "The cached story.";
      const sentFor: number[] = [];
      const began = Date.now();
      recordPromptCache(
        "edited",
        {
          startedAt: began,
          lifetimeMs: 5 * MINUTE,
          cachedText: text,
          refresh: async () => (sentFor.push((Date.now() - began) / 1_000), HIT),
        },
        { answeredBy: TARGET, readLimit: async () => 1, isBusy: () => false, buildPrompt: async () => [text] },
      );
      await pass(1, "edited");
      assert.equal((await readPromptCacheStatus("edited", true))?.changed, false);
      text = "Another story.";
      assert.equal((await readPromptCacheStatus("edited", true))?.changed, true);
      await pass(3.5, "edited");
      assert.deepEqual(sentFor, [], "a cache the next message can't use is not paid for");
      text = "The cached story.";
      assert.equal((await readPromptCacheStatus("edited", true))?.changed, false);
      await pass(1, "edited");
      assert.deepEqual(sentFor.length, 1, "kept warm again after the change was undone");

      let builds = 0;
      const unseen = { ...start("unseen", { limit: 0 }).report, cachedText: "x" };
      const watch = (limit: number) => ({
        answeredBy: TARGET,
        readLimit: async () => limit,
        isBusy: () => false,
        buildPrompt: async () => (builds++, ["x"]),
      });
      recordPromptCache("unseen", unseen, watch(0));
      await readPromptCacheStatus("unseen");
      await settle();
      assert.equal(builds, 0, "nobody sees the timer and nothing is kept warm: no work");
      await readPromptCacheStatus("unseen", true);
      recordPromptCache("unseen", unseen, watch(0));
      await readPromptCacheStatus("unseen", true);
      assert.equal(builds, 3, "twice to start with, once to look");

      const capped = start("capped");
      await pass(30, "capped");
      assert.deepEqual(capped.sent, [255, 510, 765], "45 seconds before each end, three times, then it runs out");
      const over = await readPromptCacheStatus("capped");
      assert.equal(over?.remainingMs, 0);
      assert.equal(over?.refreshes, 3);
      recordPromptCache(
        "capped",
        { ...capped.report, startedAt: Date.now() },
        { answeredBy: TARGET, readLimit: async () => 3, isBusy: () => false },
      );
      assert.equal((await readPromptCacheStatus("capped"))?.refreshes, 0, "a new reply starts the count over");

      const unlimited = start("unlimited", { limit: -1 });
      await pass(30, "unlimited");
      assert.equal(unlimited.sent.length, 7);

      const off = start("off", { limit: 0 });
      await pass(6, "off");
      assert.deepEqual(off.sent, []);

      const closed = start("closed");
      await pass(6, null);
      assert.deepEqual(closed.sent, [], "a chat nobody has open is left to run out");

      const gone = start("gone", { usage: { ...HIT, cachedPromptTokens: 0, cacheWritePromptTokens: 9_000 } });
      await pass(20, "gone");
      assert.equal(gone.sent.length, 1, "paying to write the cache again must not repeat");

      const failing = start("failing", { usage: new Error("refused") });
      await pass(20, "failing");
      assert.equal(failing.sent.length, 1);

      let busy = true;
      const writing = start("writing", { busy: () => busy });
      await pass(4.5, "writing");
      assert.deepEqual(writing.sent, [], "a reply being written restarts the time itself");
      busy = false;
      await pass(0.5, "writing");
      assert.equal(writing.sent.length, 1, "it failed, so there was still time to save the cache");

      const slow = start("slow", { busy: () => true, limit: 1 });
      await pass(4.75, "slow");
      assert.equal(slow.sent.length, 1, "a reply whose agents are still working must not let the cache end");
      assert.ok(slow.sent[0]! <= 285, "with time left for the request to arrive");

      // A swipe lands while a refresh is under way: the refresh finishes late and must not touch the new timer.
      const swiped = start("swiped");
      let finish = (_: LLMUsage) => {};
      const swipeOptions = { answeredBy: TARGET, readLimit: async () => 3, isBusy: () => false };
      recordPromptCache(
        "swiped",
        { ...swiped.report, startedAt: Date.now(), refresh: () => new Promise((resolve) => (finish = resolve)) },
        swipeOptions,
      );
      await pass(4.5, "swiped");
      recordPromptCache("swiped", { ...swiped.report, startedAt: Date.now() }, swipeOptions);
      finish({ ...HIT, cachedPromptTokens: 0, cacheWritePromptTokens: 9_000 });
      await settle();
      const afterSwipe = await readPromptCacheStatus("swiped");
      assert.deepEqual([afterSwipe?.remainingMs, afterSwipe?.refreshes, afterSwipe?.refreshLimit], [5 * MINUTE, 0, 3]);

      // A full hit names no lifetime, so the one from when the cache was written still counts.
      const { report } = start("assumed");
      const options = { answeredBy: TARGET, readLimit: async () => 0, isBusy: () => false };
      const fullHit = { ...report, lifetimeMs: 60 * MINUTE, lifetimeAssumed: true };
      recordPromptCache("assumed", fullHit, options);
      assert.equal((await readPromptCacheStatus("assumed"))?.lifetimeMs, 5 * MINUTE);
      recordPromptCache("assumed", fullHit, { ...options, answeredBy: { ...TARGET, connectionId: "c2" } });
      assert.equal((await readPromptCacheStatus("assumed"))?.lifetimeMs, 60 * MINUTE);
      // Another model on the same connection has a cache of its own.
      recordPromptCache("assumed", report, options);
      recordPromptCache("assumed", fullHit, { ...options, answeredBy: { ...TARGET, model: "claude-sonnet-5-6" } });
      assert.equal((await readPromptCacheStatus("assumed"))?.lifetimeMs, 60 * MINUTE);

      // The next message goes where this cache is not: no time to show, until the chat goes back.
      let usable = false;
      recordPromptCache("moved", report, { ...options, readLimit: async () => (usable ? 0 : null) });
      assert.equal(await readPromptCacheStatus("moved", true), null);
      usable = true;
      assert.equal((await readPromptCacheStatus("moved", true))?.lifetimeMs, 5 * MINUTE);

      // Turned on after the reply, or with a request that cannot be repeated: the timer must not promise anything.
      let limit = 0;
      recordPromptCache("turned-on", report, { ...options, readLimit: async () => limit });
      await settle();
      limit = 3;
      assert.equal((await readPromptCacheStatus("turned-on"))?.refreshLimit, 0);
      recordPromptCache("turned-on", report, { ...options, readLimit: async () => limit });
      assert.equal((await readPromptCacheStatus("turned-on"))?.refreshLimit, 3, "from the next reply on");
      recordPromptCache("turned-on", { ...report, refresh: undefined }, { ...options, readLimit: async () => limit });
      assert.equal((await readPromptCacheStatus("turned-on"))?.refreshLimit, 0);

      // Building the prompt to compare it takes so long that the cache ends meanwhile.
      let delay = 0;
      const late: number[] = [];
      const buildPrompt = () =>
        delay
          ? new Promise<string[]>((resolve) => setTimeout(() => resolve(["The cached story."]), delay))
          : Promise.resolve(["The cached story."]);
      recordPromptCache(
        "late",
        {
          startedAt: Date.now(),
          lifetimeMs: 5 * MINUTE,
          cachedText: "The cached story.",
          refresh: async () => (late.push(Date.now()), HIT),
        },
        { ...options, readLimit: async () => 3, buildPrompt },
      );
      await pass(4, "late");
      delay = 50_000;
      await pass(3, "late");
      assert.deepEqual(late, [], "it must not pay for a new cache");

      // Turned off while the prompt is being compared.
      let allowed = 3;
      let afterCheck = 3;
      const unwanted: number[] = [];
      recordPromptCache(
        "turned-off",
        {
          startedAt: Date.now(),
          lifetimeMs: 5 * MINUTE,
          cachedText: "The cached story.",
          refresh: async () => (unwanted.push(Date.now()), HIT),
        },
        {
          ...options,
          readLimit: async () => allowed,
          buildPrompt: async () => ((allowed = afterCheck), ["The cached story."]),
        },
      );
      await pass(3, "turned-off");
      afterCheck = 0;
      await pass(3, "turned-off");
      assert.deepEqual([allowed, unwanted], [0, []], "nothing is sent after it was turned off");
    } finally {
      mock.timers.reset();
    }
  },
});

const turns = (count: number): ChatMessage[] =>
  Array.from({ length: count }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `Message ${i}` }));
/** `count` old turns with the split's cache point after them, then the part that changes every turn. */
const split = (count: number): ChatMessage[] => {
  const old = turns(count);
  old[count - 1]!.historyCacheBreakpoint = true;
  const next: ChatMessage[] =
    count % 2
      ? [{ role: "assistant", content: "Changing reply" }]
      : [
          { role: "user", content: "Changing words" },
          { role: "assistant", content: "Changing reply" },
        ];
  return [{ role: "system", content: "Rules" }, ...old, ...next, { role: "user", content: "Newest words" }];
};

cases.push({
  name: "Anthropic gets the cached part again, and no output",
  run: async () => {
    const bodies: Array<Record<string, any>> = [];
    let usage: Record<string, unknown> = {};
    const server = await startFakeProvider((_request, response, body) => {
      bodies.push(JSON.parse(body));
      response.setHeader("content-type", "application/json");
      response.end(JSON.stringify({ content: [{ type: "text", text: "Hi" }], stop_reason: "end_turn", usage }));
    });
    process.env.PROVIDER_LOCAL_URLS_ENABLED = "true";
    try {
      const provider = new AnthropicProvider(`${server.origin}/v1`, "test");
      for (const [count, cacheCreation, minutes] of [
        [6, { ephemeral_5m_input_tokens: 90 }, 5],
        [7, { ephemeral_1h_input_tokens: 90 }, 60],
        [6, { ephemeral_1h_input_tokens: 50, ephemeral_5m_input_tokens: 40 }, 5],
      ] as const) {
        bodies.length = 0;
        usage = { input_tokens: 10, output_tokens: 1, cache_creation_input_tokens: 90, cache_creation: cacheCreation };
        let report: PromptCacheReport | undefined;
        const before = Date.now();
        const options: ChatOptions = {
          model: "claude-opus-5-6",
          maxTokens: 500,
          enableCaching: true,
          stream: false,
          reasoningEffort: "medium",
          enableThinking: true,
          onPromptCached: (value) => (report = value),
        };
        const messages = split(count);
        await drain(provider.chat(messages, options));
        assert.ok(report);
        for (const message of messages) message.content = "Rewritten by an agent";
        assert.equal(report.lifetimeMs, minutes * MINUTE, "the lifetime is the one the service reports");
        assert.ok(report.startedAt >= before);
        usage = { input_tokens: 4, output_tokens: 0, cache_read_input_tokens: 90 };
        assert.equal((await report.refresh!())?.cachedPromptTokens, 90);
        const [sent, refreshed] = bodies;
        assert.equal(refreshed!.max_tokens, 0);
        assert.equal(refreshed!.stream, false);
        assert.equal(JSON.stringify(refreshed).includes("Changing"), false, "what follows the cached part stays out");
        assert.deepEqual(refreshed!.messages.slice(0, count), sent!.messages.slice(0, count));
        assert.equal(refreshed!.messages.at(-1).role, "user");
        for (const key of ["model", "system", "thinking", "output_config"])
          assert.deepEqual(refreshed![key], sent![key], `${key} must match, or the cache misses`);
      }

      // A marked reply that calls a tool keeps its result, or Anthropic refuses the request.
      bodies.length = 0;
      let report: PromptCacheReport | undefined;
      await provider.chatComplete(
        [
          { role: "user", content: "Roll" },
          {
            role: "assistant",
            content: "Rolling",
            tool_calls: [{ id: "t1", type: "function", function: { name: "roll", arguments: "{}" } }],
          },
          { role: "tool", tool_call_id: "t1", content: "4" },
          { role: "assistant", content: "Changing reply" },
          { role: "user", content: "Newest words" },
        ],
        {
          model: "claude-opus-5-6",
          enableCaching: true,
          cachingAtDepth: 3,
          tools: [
            { type: "function", function: { name: "roll", description: "Rolls", parameters: { type: "object" } } },
          ],
          onPromptCached: (value) => (report = value),
        },
      );
      await report!.refresh!();
      const [sent, refreshed] = bodies;
      assert.deepEqual(refreshed!.tools, sent!.tools);
      const cached = refreshed!.messages as Array<{ content: Array<{ type: string }> }>;
      console.info(
        "tool turns kept:",
        cached.map(({ content }) => content.map?.((block) => block.type).join("+") ?? "text"),
      );
      assert.ok(cached.some(({ content }) => content.some?.((block) => block.type === "tool_use")));
      assert.ok(cached.at(-1)!.content.some((block) => block.type === "tool_result"));

      // Not offered where it would fail, or miss the cache because the only picture comes after it.
      const offers = async (change: (messages: ChatMessage[]) => void, extra: Partial<ChatOptions> = {}) => {
        const messages = split(6);
        change(messages);
        let value: PromptCacheReport | undefined;
        const options: ChatOptions = {
          model: "claude-opus-5-6",
          maxTokens: 500,
          enableCaching: true,
          stream: false,
          ...extra,
          onPromptCached: (next) => (value = next),
        };
        // Only this one sends tools.
        if (options.tools) await provider.chatComplete(messages, options);
        else await drain(provider.chat(messages, options));
        assert.ok(value);
        return !!value.refresh;
      };
      const picture = ["data:image/png;base64,iVBORw0KGgo="];
      assert.equal(await offers(() => {}), true);
      assert.equal(await offers((messages) => (messages.at(-1)!.images = picture)), false, "a picture in the newest");
      assert.equal(
        await offers((messages) => (messages[1]!.images = messages.at(-1)!.images = picture)),
        true,
        "a cached picture as well",
      );
      const format = { type: "json_schema", schema: { type: "object" } };
      assert.equal(await offers(() => {}, { customParameters: { output_config: { format } } }), false);
      const tools: ChatOptions["tools"] = [
        { type: "function", function: { name: "roll", description: "Roll a die", parameters: { type: "object" } } },
      ];
      const model = "claude-sonnet-4-5";
      assert.equal(await offers(() => {}, { model, tools }), true);
      assert.equal(await offers(() => {}, { model, tools, toolChoice: "required" }), false, "a forced tool");
    } finally {
      await server.close();
    }
  },
});

cases.push({
  name: "Claude Subscription gets the cached part plus one throwaway turn",
  run: async () => {
    const requests: Array<{ prompt: string; history: string; settings: unknown; effort: unknown; system: string }> = [];
    /** The turns up to the marked one; without a marker of ours, all of them. Ids and times differ per request. */
    const marked = (history: string) => {
      const entries = (JSON.parse(history) as Array<{ message?: { role: string; content: unknown } }>).flatMap(
        (entry) => (entry.message ? [JSON.stringify([entry.message.role, entry.message.content])] : []),
      );
      const last = entries.findIndex((entry) => entry.includes("cache_control"));
      return last < 0 ? entries : entries.slice(0, last + 1);
    };
    __setSdkForTesting({
      query: ((args: { prompt: AsyncIterable<unknown>; options: Record<string, any> }) =>
        (async function* () {
          const prompts: unknown[] = [];
          if (typeof args.prompt === "string") prompts.push(args.prompt);
          else for await (const message of args.prompt) prompts.push(message);
          const { sessionStore, resume, settings, effort, systemPrompt } = args.options;
          const entries = resume && sessionStore ? await sessionStore.load({ sessionId: resume }) : [];
          requests.push({
            prompt: JSON.stringify(prompts),
            history: JSON.stringify(entries),
            settings,
            effort,
            system: JSON.stringify(systemPrompt),
          });
          yield {
            type: "result",
            subtype: "success",
            result: ".",
            usage: { input_tokens: 4, output_tokens: 3, cache_read_input_tokens: 90, cache_creation_input_tokens: 0 },
          };
        })()) as never,
    });
    const provider = new ClaudeSubscriptionProvider("", "");
    for (const [messages, extended] of [
      [split(6), false],
      [split(7), true],
      [
        [
          { role: "system", content: "Rules" },
          ...turns(6),
          { role: "user", content: "Changing words" },
        ] as ChatMessage[],
        false,
      ],
      // A note after the newest message goes into the system prompt, so the newest message is still the last turn.
      [
        [
          ...turns(6),
          { role: "user", content: "Changing words" },
          { role: "system", content: "Author's note" },
        ] as ChatMessage[],
        false,
      ],
      // Another reply follows the marked one, so the marker goes one turn further back.
      [
        [
          ...turns(5),
          { role: "assistant", content: "Message 5", historyCacheBreakpoint: true },
          { role: "assistant", content: "Changing reply" },
          { role: "user", content: "Newest words" },
        ] as ChatMessage[],
        false,
      ],
    ] as const) {
      requests.length = 0;
      let report: PromptCacheReport | undefined;
      await drain(
        provider.chat([...messages], {
          model: "claude-opus-5-6",
          reasoningEffort: "medium",
          anthropicExtendedCacheTtl: extended,
          onPromptCached: (value) => (report = value),
        }),
      );
      assert.equal(report?.lifetimeMs, 60 * MINUTE, "a plan keeps the cache for an hour, with or without the switch");
      await report.refresh!();
      const [sent, refreshed] = requests;
      assert.match(refreshed!.prompt, /single dot/u);
      assert.equal(/Changing|Newest/u.test(refreshed!.prompt + refreshed!.history), false);
      assert.equal(refreshed!.effort, sent!.effort);
      assert.equal(refreshed!.system, sent!.system);
      assert.deepEqual(marked(refreshed!.history), marked(sent!.history), "the marker stays on the same turn");
      assert.deepEqual(refreshed!.settings, sent!.settings);
    }

    for (const [withPicture, offered] of [
      [[], true],
      [[-1], false],
      [[1, -1], true],
    ] as const) {
      const messages = split(6);
      for (const index of withPicture) messages.at(index)!.images = ["data:image/png;base64,iVBORw0KGgo="];
      let report: PromptCacheReport | undefined;
      await drain(provider.chat(messages, { model: "claude-opus-5-6", onPromptCached: (value) => (report = value) }));
      assert.equal(!!report?.refresh, offered, `pictures at ${withPicture.join(" and ") || "no place"}`);
    }
  },
});

cases.push({
  name: "keeps a cache warm only for the model the next message goes to",
  run: async () => {
    const sent = { provider: "claude_subscription", baseUrl: "", model: "claude-opus-5-6" };
    const rows: Record<string, typeof sent & { id: string; cacheKeepWarm: number; enableCaching: string }> = {
      a: { id: "a", ...sent, cacheKeepWarm: 3, enableCaching: "false" },
      b: { id: "b", ...sent, model: "claude-sonnet-5-6", cacheKeepWarm: 2, enableCaching: "false" },
    };
    let main = "a";
    let stored: { connectionId: string | null; metadata: string } | null = { connectionId: null, metadata: "{}" };
    const limitFor = (answeredBy?: PromptCacheTarget, sentTo = { ...sent, connectionId: "a" }) =>
      createKeepWarmLimit(
        { getById: async () => stored } as never,
        { getWithKey: async (id: string) => rows[id] ?? null, getDefault: async () => rows[main] ?? null } as never,
        "chat",
        sentTo,
        answeredBy,
      );
    const followsMain = limitFor();
    assert.equal(await followsMain(), 3);
    main = "b";
    assert.equal(await followsMain(), null, "another default connection");
    main = "a";
    assert.equal(await followsMain(), 3);

    stored = { connectionId: "a", metadata: "{}" };
    assert.equal(await limitFor()(), 3);
    const fallback = { ...sent, model: "claude-sonnet-5-6", connectionId: "b" };
    assert.equal(await limitFor(fallback)(), 0, "a fallback answered, and the next reply tries the chat's own first");
    rows.b!.model = "claude-haiku-5-5";
    assert.equal(await limitFor(fallback)(), null, "the fallback now names another model");
    rows.b!.model = fallback.model;
    rows.a!.model = "claude-haiku-5-5";
    assert.equal(await limitFor()(), null, "edited while the reply was written, before anybody asked");
    rows.a!.model = sent.model;
    rows.a!.provider = "anthropic";
    const withKey = { ...sent, provider: "anthropic", connectionId: "a" };
    assert.equal(await limitFor(withKey, withKey)(), null, "prompt caching was turned off");
    rows.a!.enableCaching = "true";
    assert.equal(await limitFor(withKey, withKey)(), 3);
    rows.a!.provider = sent.provider;
    stored = { connectionId: "b", metadata: "{}" };
    assert.equal(
      await limitFor()(),
      null,
      "the chat moved to another Model, or only this reply was retried with this one",
    );
    stored = { connectionId: "random", metadata: "{}" };
    assert.equal(await limitFor()(), 0, "Random picks again for the next message");
    stored = null;
    assert.equal(await limitFor()(), null, "the chat was deleted");
  },
});

cases.push({
  name: "a fallback names the connection and model it used",
  run: async () => {
    const providerFor = (chat: (options: ChatOptions) => void) =>
      ({
        chat: async function* (_messages: ChatMessage[], options: ChatOptions) {
          chat(options);
          yield "Hi";
        },
      }) as never;
    const backup = { ...TARGET, id: "backup", name: "Backup", model: "claude-sonnet-5-6" };
    const provider = new ConnectionFallbackProvider(
      providerFor(() => {
        throw new Error("refused");
      }),
      providerFor((options) => options.onPromptCached?.({ startedAt: Date.now(), lifetimeMs: 5 * MINUTE })),
      backup as never,
      "main",
    );
    let report: PromptCacheReport | undefined;
    await drain(
      provider.chat([{ role: "user", content: "Hello" }], {
        model: TARGET.model,
        onPromptCached: (value) => (report = value),
      }),
    );
    assert.deepEqual(report?.answeredBy, { ...TARGET, connectionId: "backup", model: backup.model });
  },
});

await runNamedCases(cases);
console.info("Prompt cache warmth regression passed.");
