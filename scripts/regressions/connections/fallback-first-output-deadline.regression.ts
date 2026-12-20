/**
 * A model with an "If it fails" model that stays silent is given up after
 * FALLBACK_FIRST_OUTPUT_TIMEOUT_MS, and the fallback answers. A primary that has started talking keeps going.
 */
import assert from "node:assert/strict";
import type { GenerationFallbackNotice } from "@marinara-engine/shared";

process.env.FALLBACK_FIRST_OUTPUT_TIMEOUT_MS = "10000";
const { BaseLLMProvider, markLlmRequestActivity, waitInLlmQueue } =
  await import("../../../packages/server/src/services/llm/base-provider.js");
const { FirstOutputDeadline, withConnectionFallbackProvider } =
  await import("../../../packages/server/src/services/llm/connection-fallback-provider.js");
type ChatMessage = import("../../../packages/server/src/services/llm/base-provider.js").ChatMessage;
type ChatOptions = import("../../../packages/server/src/services/llm/base-provider.js").ChatOptions;
type ChatCompletionResult = import("../../../packages/server/src/services/llm/base-provider.js").ChatCompletionResult;

// The deadline's timer does not hold a server open, so this script holds itself open while it waits.
const keepAlive = setInterval(() => undefined, 1_000);

// The deadline on its own: it fires once, a met deadline never does, and the caller's abort still reaches it.
{
  const fired = new FirstOutputDeadline(undefined, 30);
  await assert.rejects(fired.expired, { name: "TimeoutError" });
  assert.equal(fired.timedOut, true);
  assert.equal(fired.signal.aborted, true);
  assert.equal(fired.failure().reason, "timeout");

  const met = new FirstOutputDeadline(undefined, 30);
  met.met();
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(met.timedOut, false, "a primary that spoke keeps its call");
  assert.equal(met.signal.aborted, false);

  const parent = new AbortController();
  const child = new FirstOutputDeadline(parent.signal, 10_000);
  parent.abort();
  assert.equal(child.signal.aborted, true, "Stop still stops the primary");
  child.dispose();

  const unbounded = new FirstOutputDeadline(undefined, Number.POSITIVE_INFINITY);
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(unbounded.timedOut, false, "an unbounded deadline never fires");
  unbounded.dispose();
}

/** A server that accepted the request and never answers, and ignores the abort as well. */
class SilentProvider extends BaseLLMProvider {
  constructor() {
    super("", "");
  }
  async *chat(_messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<string, void, unknown> {
    await new Promise(() => undefined);
  }
  override async chatComplete(_messages: ChatMessage[], _options: ChatOptions): Promise<ChatCompletionResult> {
    // Keepalive bytes keep arriving (SSE comments), but no text or reasoning ever does.
    setInterval(() => markLlmRequestActivity(), 500).unref();
    return new Promise(() => undefined);
  }
}

const backup = {
  id: "backup",
  name: "Backup",
  provider: "custom",
  baseUrl: "http://127.0.0.1:9/v1",
  apiKey: "test",
  model: "backup-model",
};

/** A slow primary that answers after the deadline: it reasons first (chat), or sends a reply that is not streamed. */
class SlowProvider extends BaseLLMProvider {
  constructor() {
    super("", "");
  }
  async *chat(_messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, void, unknown> {
    // A reply asked for without streaming shows nothing until it is done.
    if (options.stream !== false) options.onThinking?.("Let me think.");
    await new Promise((resolve) => setTimeout(resolve, 11_000));
    yield "Hello.";
  }
  override async chatComplete(_messages: ChatMessage[], _options: ChatOptions): Promise<ChatCompletionResult> {
    await new Promise((resolve) => setTimeout(resolve, 11_000));
    return { content: "Hello.", toolCalls: [], finishReason: "stop" } as unknown as ChatCompletionResult;
  }
}

/** Waits its account's turn for 3 s (the queue sends heartbeats meanwhile), then says nothing at all. */
class QueuedSilentProvider extends BaseLLMProvider {
  constructor() {
    super("", "");
  }
  async *chat(_messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<string, void, unknown> {
    await new Promise(() => undefined);
  }
  override async chatComplete(_messages: ChatMessage[], _options: ChatOptions): Promise<ChatCompletionResult> {
    const heartbeat = setInterval(() => markLlmRequestActivity(), 500);
    await waitInLlmQueue(new Promise((resolve) => setTimeout(resolve, 3_000)));
    clearInterval(heartbeat);
    return new Promise(() => undefined);
  }
}

/** Ignores its signal and sends its text and reasoning after the deadline has passed. */
class LateCallbackProvider extends BaseLLMProvider {
  constructor() {
    super("", "");
  }
  async *chat(_messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, void, unknown> {
    await new Promise((resolve) => setTimeout(resolve, 11_000));
    await options.onToken?.("late primary text");
    options.onThinking?.("late primary reasoning");
  }
  override async chatComplete(_messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
    await new Promise((resolve) => setTimeout(resolve, 11_000));
    await options.onToken?.("late primary text");
    options.onThinking?.("late primary reasoning");
    return { content: "late primary text", toolCalls: [], finishReason: "stop" } as unknown as ChatCompletionResult;
  }
}

/** Once the primary is given up on, nothing it sends later reaches the caller. */
const runLate = async (kind: "chat" | "chatComplete") => {
  const controller = new AbortController();
  const heard: string[] = [];
  const provider = withConnectionFallbackProvider({
    primary: new LateCallbackProvider(),
    primaryConnectionId: "primary",
    primaryConnectionName: "Primary",
    fallbackConnection: backup,
    fallbackBaseUrl: backup.baseUrl,
    category: "feature",
    onFallback: async () => {
      controller.abort();
    },
  });
  const messages: ChatMessage[] = [{ role: "user", content: "Hi" }];
  const options: ChatOptions = {
    model: "m",
    signal: controller.signal,
    onToken: (chunk) => void heard.push(chunk),
    onThinking: (chunk) => void heard.push(chunk),
  };
  await assert.rejects(async () => {
    if (kind === "chatComplete") await provider.chatComplete(messages, options);
    else for await (const _chunk of provider.chat(messages, options)) heard.push("yielded");
  });
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  assert.deepEqual(heard, [], `${kind}: nothing from the primary reaches the caller after the fallback took over`);
};

/** A primary that waits its account's turn past the deadline (another request holds the only slot), then answers. */
class QueuedProvider extends BaseLLMProvider {
  constructor() {
    super("", "");
  }
  async *chat(_messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<string, void, unknown> {
    await waitInLlmQueue(new Promise((resolve) => setTimeout(resolve, 11_000)));
    await new Promise((resolve) => setTimeout(resolve, 100));
    yield "Hello.";
  }
  override async chatComplete(_messages: ChatMessage[], _options: ChatOptions): Promise<ChatCompletionResult> {
    await waitInLlmQueue(new Promise((resolve) => setTimeout(resolve, 11_000)));
    await new Promise((resolve) => setTimeout(resolve, 100));
    return { content: "Hello.", toolCalls: [], finishReason: "stop" } as unknown as ChatCompletionResult;
  }
}

/** Time in the account's queue is not silence: the primary has not been asked anything yet. */
const runQueued = async (kind: "chat" | "chatComplete") => {
  const notices: GenerationFallbackNotice[] = [];
  const provider = withConnectionFallbackProvider({
    primary: new QueuedProvider(),
    primaryConnectionId: "primary",
    primaryConnectionName: "Primary",
    fallbackConnection: backup,
    fallbackBaseUrl: backup.baseUrl,
    category: "feature",
    onFallback: async (notice) => {
      notices.push(notice);
    },
  });
  const messages: ChatMessage[] = [{ role: "user", content: "Hi" }];
  let text = "";
  if (kind === "chatComplete")
    text = (await provider.chatComplete(messages, { model: "m", onToken: () => undefined })).content ?? "";
  else for await (const chunk of provider.chat(messages, { model: "m" })) text += chunk;
  assert.equal(text, "Hello.", `${kind}: the queued primary answered`);
  assert.equal(notices.length, 0, `${kind}: no fallback while the primary waited for its turn`);
};

/** A primary still at work past the deadline keeps the turn: reasoning the caller does not show, or a reply not streamed. */
const runSlow = async (kind: "chat" | "chatNotStreamed" | "chatComplete" | "chatCompleteNotStreamed") => {
  const notices: GenerationFallbackNotice[] = [];
  const provider = withConnectionFallbackProvider({
    primary: new SlowProvider(),
    primaryConnectionId: "primary",
    primaryConnectionName: "Primary",
    fallbackConnection: backup,
    fallbackBaseUrl: backup.baseUrl,
    category: "feature",
    onFallback: async (notice) => {
      notices.push(notice);
    },
  });
  const messages: ChatMessage[] = [{ role: "user", content: "Hi" }];
  let text = "";
  if (kind === "chatComplete") text = (await provider.chatComplete(messages, { model: "m" })).content ?? "";
  else if (kind === "chatCompleteNotStreamed")
    // onToken with stream: false still gets the whole reply at the end.
    text =
      (await provider.chatComplete(messages, { model: "m", stream: false, onToken: () => undefined })).content ?? "";
  else
    for await (const chunk of provider.chat(messages, { model: "m", stream: kind === "chat" ? undefined : false }))
      text += chunk;
  assert.equal(text, "Hello.", `${kind}: the slow primary answered`);
  assert.equal(notices.length, 0, `${kind}: no fallback for a primary at work`);
};

const run = async (kind: "chat" | "chatComplete" | "keepaliveOnly" | "queuedSilent") => {
  const notices: GenerationFallbackNotice[] = [];
  const controller = new AbortController();
  const provider = withConnectionFallbackProvider({
    primary: kind === "queuedSilent" ? new QueuedSilentProvider() : new SilentProvider(),
    primaryConnectionId: "primary",
    primaryConnectionName: "Primary",
    fallbackConnection: backup,
    fallbackBaseUrl: backup.baseUrl,
    category: "feature",
    onFallback: async (notice) => {
      notices.push(notice);
      // The fallback's own request is never sent: the notice is what this proves.
      controller.abort();
    },
  });
  const started = Date.now();
  const messages: ChatMessage[] = [{ role: "user", content: "Hi" }];
  await assert.rejects(async () => {
    if (kind === "chatComplete") {
      await provider.chatComplete(messages, { model: "m", signal: controller.signal, onToken: () => undefined });
      return;
    }
    if (kind === "queuedSilent") {
      // No onToken: any data counts as output, but the queue's own heartbeats must not.
      await provider.chatComplete(messages, { model: "m", signal: controller.signal, stream: true });
      return;
    }
    if (kind === "keepaliveOnly") {
      await provider.chatComplete(messages, {
        model: "m",
        signal: controller.signal,
        stream: true,
        onToken: () => undefined,
        onTokenKeepaliveOnly: true,
      });
      return;
    }
    for await (const _chunk of provider.chat(messages, { model: "m", signal: controller.signal })) {
      /* nothing comes */
    }
  });
  const waited = Date.now() - started;
  assert.equal(notices.length, 1, `${kind}: the fallback was reported`);
  assert.equal(notices[0]!.failed?.reason, "timeout", `${kind}: the notice says the primary timed out`);
  assert.ok(
    waited >= (kind === "queuedSilent" ? 12_500 : 9_500) && waited < 20_000,
    `${kind}: gave up after the deadline, not the stream timeout (${waited} ms)`,
  );
};
await Promise.all([
  run("chat"),
  run("chatComplete"),
  run("keepaliveOnly"),
  run("queuedSilent"),
  runLate("chat"),
  runLate("chatComplete"),
  runSlow("chat"),
  runSlow("chatNotStreamed"),
  runSlow("chatComplete"),
  runSlow("chatCompleteNotStreamed"),
  runQueued("chat"),
  runQueued("chatComplete"),
]);
clearInterval(keepAlive);

console.info("Fallback first-output deadline: a silent primary gives way to its If it fails model.");
