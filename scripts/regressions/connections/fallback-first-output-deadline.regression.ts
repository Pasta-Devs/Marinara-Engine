/**
 * QC panel 8 V-06: a model with an "If it fails" model that stays silent is given up after
 * FALLBACK_FIRST_OUTPUT_TIMEOUT_MS, and the fallback answers. A primary that has started talking keeps going.
 */
import assert from "node:assert/strict";
import type { GenerationFallbackNotice } from "@marinara-engine/shared";

process.env.FALLBACK_FIRST_OUTPUT_TIMEOUT_MS = "10000";
const { BaseLLMProvider } = await import("../../../packages/server/src/services/llm/base-provider.js");
const { FirstOutputDeadline, withConnectionFallbackProvider } =
  await import("../../../packages/server/src/services/llm/connection-fallback-provider.js");
type ChatMessage = import("../../../packages/server/src/services/llm/base-provider.js").ChatMessage;
type ChatOptions = import("../../../packages/server/src/services/llm/base-provider.js").ChatOptions;
type ChatCompletionResult = import("../../../packages/server/src/services/llm/base-provider.js").ChatCompletionResult;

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

const run = async (kind: "chat" | "chatComplete") => {
  const notices: GenerationFallbackNotice[] = [];
  const controller = new AbortController();
  const provider = withConnectionFallbackProvider({
    primary: new SilentProvider(),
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
    for await (const _chunk of provider.chat(messages, { model: "m", signal: controller.signal })) {
      /* nothing comes */
    }
  });
  const waited = Date.now() - started;
  assert.equal(notices.length, 1, `${kind}: the fallback was reported`);
  assert.equal(notices[0]!.failed?.reason, "timeout", `${kind}: the notice says the primary timed out`);
  assert.match(notices[0]!.failed?.detail ?? "", /No answer within 10 s/u);
  assert.ok(
    waited >= 9_500 && waited < 20_000,
    `${kind}: gave up after the deadline, not the stream timeout (${waited} ms)`,
  );
};
// The deadline's timer does not hold a server open, so this script holds itself open while it waits.
const keepAlive = setInterval(() => undefined, 1_000);
await Promise.all([run("chat"), run("chatComplete")]);
clearInterval(keepAlive);

console.info("Fallback first-output deadline: a silent primary gives way to its If it fails model.");
