import assert from "node:assert/strict";
import type { ChatMessage } from "../../packages/shared/src/index.js";
import { logger } from "../../packages/server/src/lib/logger.js";
import {
  __setSdkForTesting,
  ClaudeSubscriptionProvider,
} from "../../packages/server/src/services/llm/providers/claude-subscription.provider.js";
import { splitHistoryForResume } from "../../packages/server/src/services/llm/providers/claude-subscription/jsonl-entries.js";

// A key in the developer's own environment would switch the subscription to API billing and its 5-minute cache.
delete process.env.ANTHROPIC_API_KEY;

const originalDebug = logger.debug;
let logged: Record<string, unknown> | undefined;
let sdkOptions: Record<string, unknown> = {};
let usage: Record<string, unknown> = {};
logger.debug = ((data: Record<string, unknown>, message: string) => {
  if (message === "[claude-subscription] prompt-cache usage") logged = data;
}) as typeof logger.debug;
__setSdkForTesting({
  query: ((args: { options: Record<string, unknown> }) => {
    sdkOptions = args.options;
    return (async function* () {
      yield { type: "result", subtype: "success", result: "Cached reply", usage };
    })();
  }) as never,
});
try {
  const provider = new ClaudeSubscriptionProvider("", "");
  for (const [fiveMinute, oneHour, writes, expectedCost] of [
    [100, 0, 100, 245],
    [0, 100, 100, 320],
    [60, 40, 100, 275],
    [undefined, undefined, 100, null],
    [0, 40, 100, null],
    [undefined, undefined, 0, 120],
  ] as const) {
    usage = {
      input_tokens: 100,
      output_tokens: 12,
      cache_read_input_tokens: 200,
      cache_creation_input_tokens: writes,
      ...(fiveMinute === undefined
        ? {}
        : {
            cache_creation: { ephemeral_5m_input_tokens: fiveMinute, ephemeral_1h_input_tokens: oneHour },
          }),
    };
    logged = undefined;
    const result = await provider.chatComplete([{ role: "user", content: "Hello" }], {
      model: "claude-opus-5",
      anthropicExtendedCacheTtl: true,
    });
    assert.equal(result.content, "Cached reply");
    assert.deepEqual(sdkOptions.settings, { fastMode: false, promptCacheTtl: "1h" });
    assert.deepEqual(sdkOptions.settingSources, [], "cache settings must not load user/project tools or hooks");
    assert.ok(logged);
    assert.equal(logged.cacheWrite5mTokens, fiveMinute ?? 0);
    assert.equal(logged.cacheWrite1hTokens, oneHour ?? 0);
    assert.equal(logged.cacheWriteTokens, writes);
    assert.equal(logged.effectiveInputCostEquiv, expectedCost, "use reported TTL buckets, never assume five minutes");
    assert.equal(logged.savedTokenEquiv, expectedCost === null ? null : 300 + writes - expectedCost);
    if (expectedCost === null) assert.equal(logged.verdict, "unknown-cache-ttl");
  }
  await provider.chatComplete([{ role: "user", content: "Hello" }], { model: "claude-opus-5" });
  assert.deepEqual(sdkOptions.settings, { fastMode: false }, "off preserves Claude's account-dependent default TTL");

  // The xml </chat_history> close moves from the last history entry (which Claude Code marks for
  // caching) to the start of the current turn, so that entry is identical next turn.
  const split = splitHistoryForResume([
    { role: "system", content: "System" },
    { role: "user", content: "<chat_history>\nOne" },
    { role: "assistant", content: "Reply one\n</chat_history>" },
    { role: "user", content: "<last_message>\nTwo\n</last_message>" },
  ]);
  assert.equal(split.history.at(-1)?.content, "Reply one");
  assert.equal(split.current.content, "</chat_history>\n<last_message>\nTwo\n</last_message>");
  const continued = splitHistoryForResume([
    { role: "user", content: "One" },
    { role: "assistant", content: "Reply one" },
    { role: "user", content: "Two" },
  ]);
  assert.equal(continued.history.at(-1)?.content, "Reply one", "unwrapped history is left alone");
  assert.equal(continued.current.content, "Two");
  // No cache_control of Marinara's own here: Claude Code already uses all four markers, and its marker on the last
  // history entry covers this history.
  await provider.chatComplete(
    [
      { role: "user", content: "<chat_history>\nOne" },
      { role: "assistant", content: "Reply one\n</chat_history>" },
      { role: "user", content: "Two" },
    ],
    { model: "claude-opus-5", anthropicExtendedCacheTtl: true },
  );
  const store = sdkOptions.sessionStore as { load(key: { sessionId: string }): Promise<unknown[] | null> };
  const entries = await store.load({ sessionId: sdkOptions.resume as string });
  assert.ok(entries?.length);
  assert.ok(!JSON.stringify(entries).includes("cache_control"), "the resumed history carries no cache markers");
  const env = () => sdkOptions.env as Record<string, string | undefined>;
  const hostEntrypoint = process.env.CLAUDE_CODE_ENTRYPOINT;
  process.env.CLAUDE_CODE_ENTRYPOINT = "claude-desktop";
  await provider.chatComplete([{ role: "user", content: "Hello" }], { model: "claude-opus-5" });
  assert.ok(!("CLAUDE_CODE_ENTRYPOINT" in env()), "the desktop app's label would cost a second request per reply");
  if (hostEntrypoint === undefined) delete process.env.CLAUDE_CODE_ENTRYPOINT;
  else process.env.CLAUDE_CODE_ENTRYPOINT = hostEntrypoint;
  assert.equal(env().DISABLE_PROMPT_CACHING, process.env.DISABLE_PROMPT_CACHING, "Claude Code keeps its own markers");

  // A preset split by Recent History puts changing sections after the older messages. Claude Code marks only the last
  // two messages, both after those sections, so Marinara marks the end of the older part and turns Claude Code's off.
  const splitTurn = (scene: string, anchor: Partial<ChatMessage> = {}): ChatMessage[] => [
    { role: "system", content: "Stable system" },
    { role: "user", content: "Past user" },
    { role: "assistant", content: "Past reply", historyCacheBreakpoint: true, ...anchor },
    { role: "user", content: scene },
    { role: "assistant", content: "Recent reply" },
    { role: "user", content: "Latest" },
  ];
  const sentEntries = async () => {
    const sent = sdkOptions.sessionStore as { load(key: { sessionId: string }): Promise<unknown[] | null> };
    return ((await sent.load({ sessionId: sdkOptions.resume as string })) ?? []) as Array<{
      message: { content: unknown };
    }>;
  };
  const hostCaching = process.env.DISABLE_PROMPT_CACHING;
  delete process.env.DISABLE_PROMPT_CACHING;
  try {
    for (const [key, options, ttl] of [
      ["", {}, "1h"],
      ["sk-ant-test", {}, "5m"],
      ["sk-ant-test", { anthropicExtendedCacheTtl: true }, "1h"],
      ["", { promptCacheTtl: "5m" }, "5m"],
    ] as const) {
      await new ClaudeSubscriptionProvider("", key).chatComplete(splitTurn("Rain"), {
        model: "claude-opus-5",
        ...options,
      });
      const contents = (await sentEntries()).map((entry) => entry.message.content);
      assert.deepEqual(contents, [
        "Past user",
        [{ type: "text", text: "Past reply", cache_control: { type: "ephemeral", ttl } }],
        "Rain",
        [{ type: "text", text: "Recent reply" }],
      ]);
      assert.equal(env().DISABLE_PROMPT_CACHING, "1", "five markers would be refused, so Claude Code's go");
    }
    // Claude Code joins the older part's last user turn with a section after it and changes its text, so the marker
    // goes on the reply before that turn.
    await provider.chatComplete(
      [
        { role: "system", content: "Stable system" },
        { role: "assistant", content: "Past reply" },
        { role: "user", content: "Past user", historyCacheBreakpoint: true },
        { role: "user", content: "Rain" },
        { role: "assistant", content: "Recent reply" },
        { role: "user", content: "Latest" },
      ],
      { model: "claude-opus-5" },
    );
    assert.deepEqual(
      (await sentEntries()).map((entry) => JSON.stringify(entry).includes("cache_control")),
      [true, false, false, false],
    );
    // Two replies in a row (a group chat) are joined once the split has moved past them, a tool result has no text, and
    // Anthropic refuses a marker on empty text: each time the marker goes on the message before.
    for (const anchor of [
      [
        { role: "user", content: "Past user" },
        { role: "assistant", content: "Mira", historyCacheBreakpoint: true },
        { role: "assistant", content: "Theo" },
      ],
      [
        { role: "user", content: "Past user" },
        { role: "assistant", content: " ", historyCacheBreakpoint: true },
      ],
      [
        { role: "assistant", content: "Past reply" },
        { role: "tool", content: "4", tool_call_id: "roll", historyCacheBreakpoint: true },
        { role: "assistant", content: "Rolled" },
      ],
    ] as ChatMessage[][]) {
      const tail: ChatMessage[] = [
        { role: "user", content: "Rain" },
        { role: "assistant", content: "Recent reply" },
        { role: "user", content: "Latest" },
      ];
      await provider.chatComplete([...anchor, ...tail], { model: "claude-opus-5" });
      const marked = (await sentEntries()).map((entry) => JSON.stringify(entry).includes("cache_control"));
      assert.equal(marked.indexOf(true), 0, anchor[1]!.content || "empty");
      assert.equal(marked.filter(Boolean).length, 1);
      assert.equal(env().DISABLE_PROMPT_CACHING, "1");
    }
    // Text goes last in an entry with pictures, and the marker goes on the text.
    const pictures = splitTurn("Rain", { role: "user", images: ["data:image/png;base64,AAAA"] });
    await provider.chatComplete(
      pictures.map((message) => (message.content === "Rain" ? { ...message, role: "assistant" as const } : message)),
      { model: "claude-opus-5" },
    );
    const pictured = (await sentEntries())[1]!.message.content as Array<Record<string, unknown>>;
    assert.deepEqual(
      pictured.map((block) => [block.type, "cache_control" in block]),
      [
        ["image", false],
        ["text", true],
      ],
    );
    // An API key in the server's own environment pays API prices too.
    const hostKey = process.env.ANTHROPIC_API_KEY;
    process.env.ANTHROPIC_API_KEY = "sk-ant-host";
    await provider.chatComplete(splitTurn("Rain"), { model: "claude-opus-5" });
    assert.match(JSON.stringify(await sentEntries()), /"ttl":"5m"/u);
    if (hostKey === undefined) delete process.env.ANTHROPIC_API_KEY;
    else process.env.ANTHROPIC_API_KEY = hostKey;
    // Nothing to mark: a changing system section that goes ahead of the history, an anchor Claude Code marks itself,
    // and a host with caching off.
    const unmarked = async (messages: ChatMessage[], reason: string) => {
      await provider.chatComplete(messages, { model: "claude-opus-5" });
      assert.ok(!JSON.stringify(await sentEntries()).includes("cache_control"), reason);
    };
    await unmarked(
      splitTurn("Rain").map((message) => (message.content === "Rain" ? { ...message, role: "system" } : message)),
      "a changed system prompt leaves nothing to reuse",
    );
    assert.equal(env().DISABLE_PROMPT_CACHING, undefined);
    await unmarked([...splitTurn("Rain").slice(0, 3), { role: "user", content: "Latest" }], "the last entry has one");
    assert.equal(env().DISABLE_PROMPT_CACHING, undefined);
    process.env.DISABLE_PROMPT_CACHING = "0";
    await provider.chatComplete(splitTurn("Rain"), { model: "claude-opus-5" });
    assert.ok(JSON.stringify(await sentEntries()).includes("cache_control"), "0 is not off");
    process.env.DISABLE_PROMPT_CACHING = "1";
    await unmarked(splitTurn("Rain"), "caching the host turned off stays off");
  } finally {
    if (hostCaching === undefined) delete process.env.DISABLE_PROMPT_CACHING;
    else process.env.DISABLE_PROMPT_CACHING = hostCaching;
  }
} finally {
  logger.debug = originalDebug;
  __setSdkForTesting(null);
}
console.log("Claude subscription cache regression passed");
