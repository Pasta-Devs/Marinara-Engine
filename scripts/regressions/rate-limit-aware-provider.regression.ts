import assert from "node:assert/strict";
import {
  BaseLLMProvider,
  LLMHttpError,
  isRateLimitError,
  parseRetryAfterMs,
  type ChatCompletionResult,
  type ChatMessage,
  type ChatOptions,
} from "../../packages/server/src/services/llm/base-provider.js";
import {
  MAX_RATE_LIMIT_RETRIES,
  withRateLimitAwareProvider,
} from "../../packages/server/src/services/llm/rate-limit-aware-provider.js";
import {
  clearConnectionRateLimit,
  getConnectionRateLimit,
  resetConnectionRateLimitsForTests,
  setConnectionRateLimit,
} from "../../packages/server/src/services/llm/connection-rate-limit-registry.js";
import { withConnectionFallbackProvider } from "../../packages/server/src/services/llm/connection-fallback-provider.js";
import { createLLMProvider } from "../../packages/server/src/services/llm/provider-registry.js";
import { startFakeProvider } from "./fixtures/fake-provider.js";

// ── parseRetryAfterMs ─────────────────────────────────────────────
assert.equal(parseRetryAfterMs("12"), 12_000, "delta-seconds parse to ms");
assert.equal(parseRetryAfterMs("0"), 0, "zero seconds is a valid immediate retry");
assert.equal(parseRetryAfterMs(null), undefined, "absent header yields undefined");
assert.equal(parseRetryAfterMs("not-a-date"), undefined, "unparseable header yields undefined");
assert.equal(parseRetryAfterMs("Wed, 21 Oct 1999 07:28:00 GMT"), 0, "a past HTTP-date clamps to 0, never negative");

// ── isRateLimitError classification ───────────────────────────────
assert.equal(isRateLimitError(new LLMHttpError("x", { status: 429 })), true, "429 is retryable");
assert.equal(isRateLimitError(new LLMHttpError("x", { status: 529 })), true, "529 overloaded is retryable");
assert.equal(
  isRateLimitError(new LLMHttpError("x", { status: 503, retryAfterMs: 30_000 })),
  true,
  "503 WITH Retry-After is retryable",
);
assert.equal(
  isRateLimitError(new LLMHttpError("x", { status: 503 })),
  false,
  "bare 503 (likely a real outage) is not retryable",
);
assert.equal(isRateLimitError(new LLMHttpError("x", { status: 400 })), false, "400 is not retryable");
assert.equal(isRateLimitError(new Error("plain")), false, "a plain Error is never a rate limit");

// ── registry ──────────────────────────────────────────────────────
resetConnectionRateLimitsForTests();
setConnectionRateLimit("conn-a", 5);
assert.equal(getConnectionRateLimit("conn-a"), 5, "a positive cap is recorded");
setConnectionRateLimit("conn-a", null);
assert.equal(getConnectionRateLimit("conn-a"), null, "null clears the cap (unlimited)");
setConnectionRateLimit("conn-a", 0);
assert.equal(getConnectionRateLimit("conn-a"), null, "0 is treated as unlimited");
setConnectionRateLimit("conn-a", 7);
clearConnectionRateLimit("conn-a");
assert.equal(getConnectionRateLimit("conn-a"), null, "clear removes the cap");

// ── reactive retry behaviour ──────────────────────────────────────
const OK: ChatCompletionResult = {
  content: "done",
  usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 },
  finishReason: "stop",
} as ChatCompletionResult;

class ScriptedProvider extends BaseLLMProvider {
  public calls = 0;
  constructor(private readonly plan: Array<"429" | "429-slow" | "400" | "ok">) {
    super("", "", 1000, null, null);
  }
  // eslint-disable-next-line require-yield
  async *chat(): AsyncGenerator<string, void, unknown> {
    return;
  }
  async chatComplete(_messages: ChatMessage[], _options: ChatOptions): Promise<ChatCompletionResult> {
    const step = this.plan[Math.min(this.calls, this.plan.length - 1)];
    this.calls += 1;
    if (step === "429") throw new LLMHttpError("rate limited", { status: 429, retryAfterMs: 0 });
    if (step === "429-slow") throw new LLMHttpError("rate limited", { status: 429, retryAfterMs: 5_000 });
    if (step === "400") throw new LLMHttpError("bad request", { status: 400 });
    return OK;
  }
  async embed(): Promise<number[][]> {
    return [];
  }
}

const options = { model: "test" } as ChatOptions;

// Retries a 429 (retryAfterMs 0 -> instant) and completes the SAME request.
const retried = new ScriptedProvider(["429", "429", "ok"]);
const retriedResult = await withRateLimitAwareProvider(retried, "conn-retry").chatComplete([], options);
assert.equal(retriedResult.content, "done", "the request completes after the rate limit clears");
assert.equal(retried.calls, 3, "it retried twice then succeeded on the third attempt");

// A non-rate-limit error propagates immediately with no retry.
const nonRetryable = new ScriptedProvider(["400"]);
await assert.rejects(
  () => withRateLimitAwareProvider(nonRetryable, "conn-400").chatComplete([], options),
  /bad request/,
  "a 400 must not be retried",
);
assert.equal(nonRetryable.calls, 1, "non-retryable errors are attempted exactly once");

// Persistent 429s are bounded by MAX_RATE_LIMIT_RETRIES.
const exhausted = new ScriptedProvider(["429"]);
await assert.rejects(
  () => withRateLimitAwareProvider(exhausted, "conn-exhaust").chatComplete([], options),
  /rate limited/,
  "an unrecoverable rate limit eventually surfaces",
);
assert.equal(
  exhausted.calls,
  MAX_RATE_LIMIT_RETRIES + 1,
  "it makes the initial attempt plus exactly MAX_RATE_LIMIT_RETRIES retries",
);

// Aborting during the backoff wait rejects with the signal's own reason, not a generic abort error.
const waiting = new ScriptedProvider(["429-slow", "ok"]);
const waitController = new AbortController();
const reason = new Error("caller stopped the generation");
setTimeout(() => waitController.abort(reason), 20);
await assert.rejects(
  () =>
    withRateLimitAwareProvider(waiting, "conn-abort").chatComplete([], { ...options, signal: waitController.signal }),
  (error) => error === reason,
  "the backoff wait surfaces the abort reason unchanged",
);
assert.equal(waiting.calls, 1, "an aborted backoff makes no second attempt");

// ── a used-up quota is not waited out (#11884) ───────────────────
// Bodies as the services send them. Google adds a RetryInfo of a few seconds to a daily quota too, and leaves a
// quotaValue of 0 out of its JSON, so a zero limit shows only in the message.
const gemini = (message: string, ...violations: object[]) => ({
  error: {
    code: 429,
    message: `You exceeded your current quota. ${"See the documentation. ".repeat(20)}${message}\nPlease retry in 27.9s.`,
    status: "RESOURCE_EXHAUSTED",
    details: [
      { "@type": "type.googleapis.com/google.rpc.Help", links: [] },
      { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations },
      { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "27s" },
    ],
  },
});
const openai = (code: string | null, type: string) => ({ error: { message: "429", type, param: null, code } });
const daily = gemini("limit: 20, model: gemini-x", {
  quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier",
  quotaValue: "20",
});
const usedUp: Array<[string, string, unknown]> = [
  ["google", "a daily quota", daily],
  ["google", "a limit of 0", gemini("limit: 0, model: gemini-x", { quotaId: "GenerateRequestsPerMinutePerProject" })],
  ["custom", "a daily quota on Google's OpenAI-compatible endpoint", [daily]],
  ["custom", "insufficient_quota as the code", openai("insufficient_quota", "error")],
  ["custom", "insufficient_quota as the type", openai(null, "insufficient_quota")],
  ["custom", "an empty OpenAI balance", openai("credit_balance_exhausted", "billing_error")],
];
const worthWaiting: Array<[string, string, unknown]> = [
  [
    "google",
    "a per-minute quota",
    gemini("limit: 10, model: gemini-x", { quotaId: "GenerateRequestsPerMinutePerProjectPerModel", quotaValue: "10" }),
  ],
  [
    "google",
    "a shared pool without details",
    { error: { code: 429, message: "Resource exhausted.", status: "RESOURCE_EXHAUSTED" } },
  ],
  ["custom", "an ordinary rate limit", openai("rate_limit_exceeded", "tokens")],
  ["custom", "a message that only mentions the quota", openai(null, "requests")],
  ["custom", "a body that is not JSON", "insufficient_quota"],
];
let quotaBody: unknown;
let quotaCalls = 0;
let backupCalls = 0;
const quotaServer = await startFakeProvider((_request, response, raw) => {
  if (raw.includes("backup-model")) {
    backupCalls += 1;
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ choices: [{ message: { content: "from the backup" }, finish_reason: "stop" }] }));
    return;
  }
  quotaCalls += 1;
  response.writeHead(429, { "content-type": "application/json", "retry-after": "0" });
  response.end(typeof quotaBody === "string" ? quotaBody : JSON.stringify(quotaBody));
});
try {
  for (const [cases, expected] of [
    [usedUp, 1],
    [worthWaiting, MAX_RATE_LIMIT_RETRIES + 1],
  ] as const) {
    for (const [kind, label, body] of cases) {
      const provider = withRateLimitAwareProvider(createLLMProvider(kind, quotaServer.origin, "test"), "conn-quota");
      quotaBody = body;
      quotaCalls = 0;
      await assert.rejects(
        provider.chatComplete([{ role: "user", content: "Hi" }], { model: "gemini-x", stream: false }),
        (error) => error instanceof LLMHttpError && error.status === 429,
        `${label} reaches the caller as a 429`,
      );
      assert.equal(quotaCalls, expected, `${label} is sent ${expected} time(s)`);
    }
  }

  // With a fallback, the first refusal hands over: one request to the used-up connection, then the other one answers.
  quotaBody = daily;
  quotaCalls = 0;
  const pauses: number[] = [];
  const failures: unknown[] = [];
  const answer = await withConnectionFallbackProvider({
    primary: createLLMProvider("google", quotaServer.origin, "test"),
    primaryConnectionId: "conn-primary",
    primaryConnectionName: "Primary",
    fallbackConnection: {
      id: "conn-backup",
      name: "Backup",
      provider: "custom",
      baseUrl: quotaServer.origin,
      apiKey: "test",
      model: "backup-model",
    },
    fallbackBaseUrl: quotaServer.origin,
    category: "main",
    onFallback: (notice) => void failures.push(notice.failed),
  }).chatComplete([{ role: "user", content: "Hi" }], {
    model: "gemini-x",
    stream: false,
    onRateLimitPause: ({ delayMs }) => pauses.push(delayMs),
  });
  assert.equal(answer.content, "from the backup");
  assert.deepEqual(
    { quotaCalls, backupCalls, pauses },
    { quotaCalls: 1, backupCalls: 1, pauses: [] },
    "the fallback answers after the first refusal",
  );
  // The overhaul also reports the reason a provider gave, as `detail`.
  assert.ok(failures.every((failure) => typeof failure.detail === "string" && failure.detail));
  assert.deepEqual(
    failures.map(({ detail: _detail, ...failure }) => failure),
    [
      {
        connectionId: "conn-primary",
        connectionName: "Primary",
        model: "gemini-x",
        reason: "rate_limit",
        status: 429,
      },
    ],
  );
} finally {
  await quotaServer.close();
}

// ── AI Horde's "ask again later" ─────────────────────────────────
// Its address writes the seconds into the error's body as well. With no Retry-After header they still count: a 429
// waits that long instead of our own backoff, and a 503 is an address that is busy, not one that is down.
{
  const answers = [
    { status: 429, error: { code: "rate_limit_exceeded", message: "2 per 1 second", metadata: { retry_after: 1 } } },
    { status: 503, error: { code: "FrontAtCapacity", message: "At capacity.", metadata: { retry_after: 0.02 } } },
  ];
  const horde = await startFakeProvider((_request, response) => {
    const refusal = answers.shift();
    response.writeHead(refusal?.status ?? 200, { "content-type": "application/json" });
    const message = { role: "assistant", content: "Welcome!" };
    response.end(
      JSON.stringify(refusal ? { error: refusal.error } : { choices: [{ index: 0, message, finish_reason: "stop" }] }),
    );
  });
  try {
    const waits: number[] = [];
    const reply = await createLLMProvider(
      "custom",
      `${horde.origin}/v1`,
      "0000000000",
      null,
      null,
      null,
      false,
      undefined,
      undefined,
      "conn-horde",
    ).chatComplete([{ role: "user", content: "Hi" }], {
      model: "koboldcpp/some-model",
      stream: false,
      onRateLimitPause: ({ delayMs }) => waits.push(delayMs),
    });
    assert.equal(reply.content, "Welcome!");
    assert.deepEqual(waits, [1_000, 20], "each answer's own seconds");
  } finally {
    await horde.close();
  }
}

// The decorator factory is idempotent (never nests two retry layers).
const base = new ScriptedProvider(["ok"]);
const once = withRateLimitAwareProvider(base, "conn-idem");
assert.equal(withRateLimitAwareProvider(once, "conn-idem"), once, "re-wrapping returns the same instance");

console.log("rate-limit-aware provider regression: OK");
