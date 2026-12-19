import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { GenerationFallbackNotice } from "@marinara-engine/shared";
import {
  BaseLLMProvider,
  LLMHttpError,
  type ChatMessage,
  type ChatOptions,
  type LLMUsage,
} from "../../packages/server/src/services/llm/base-provider.js";
import {
  describeFallbackFailure,
  withConnectionFallbackProvider,
  type FallbackConnection,
} from "../../packages/server/src/services/llm/connection-fallback-provider.js";
import { buildGenerationInfoExtra } from "../../packages/server/src/routes/generate/saved-message-extra.js";

// #7697: when a random pool's pick fails and the fallback answers, the toast and the reply name
// the failed connection, its model and a short reason, not only the fallback.
const { i18n } = await import("../../packages/client/src/localization/i18n.js");
const { toast } = await import("../../packages/client/node_modules/sonner/dist/index.mjs");
const { describeGenerationFallback, showGenerationFallbackToast } =
  await import("../../packages/client/src/lib/generation-fallback-notice.js");
i18n.addResourceBundle(
  "en",
  "translation",
  JSON.parse(readFileSync(new URL("../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8")),
);

class FailingProvider extends BaseLLMProvider {
  constructor(private readonly failure?: Error) {
    super("", "");
  }

  // Without a failure it returns an empty completion, which also hands over to the fallback.
  async *chat(_messages: ChatMessage[], _options: ChatOptions): AsyncGenerator<string, LLMUsage | void, unknown> {
    if (this.failure) throw this.failure;
  }
}

const fallbackConnection: FallbackConnection = {
  id: "fallback-connection",
  name: "Backup",
  provider: "custom",
  baseUrl: "http://127.0.0.1:9/v1",
  apiKey: "test",
  model: "backup-model",
};

async function noticeFor(primary: BaseLLMProvider, primaryConnectionName?: string): Promise<GenerationFallbackNotice> {
  const notices: GenerationFallbackNotice[] = [];
  const controller = new AbortController();
  const provider = withConnectionFallbackProvider({
    primary,
    primaryConnectionId: "pool-pick",
    primaryConnectionName,
    fallbackConnection,
    fallbackBaseUrl: fallbackConnection.baseUrl!,
    category: "main",
    onFallback: (notice) => {
      notices.push(notice);
      // Stop before the fallback's own request: the notice is what this proves.
      controller.abort();
    },
  });
  await assert.rejects(async () => {
    for await (const _chunk of provider.chat([{ role: "user", content: "Hi" }], {
      model: "pool-model",
      signal: controller.signal,
    })) {
      // drain
    }
  });
  assert.equal(notices.length, 1, "the fallback is announced once");
  return notices[0]!;
}

// The notice names the pool's pick, its model and why it failed, beside the fallback.
const authNotice = await noticeFor(new FailingProvider(new LLMHttpError("bad key", { status: 401 })), "Pool A");
assert.deepEqual(authNotice, {
  category: "main",
  connectionId: "fallback-connection",
  connectionName: "Backup",
  model: "backup-model",
  failed: {
    connectionId: "pool-pick",
    connectionName: "Pool A",
    model: "pool-model",
    reason: "auth",
    status: 401,
    detail: "bad key",
  },
});
// An empty reply is its own reason; an unnamed pick is still named by its model.
assert.deepEqual((await noticeFor(new FailingProvider())).failed, {
  connectionId: "pool-pick",
  model: "pool-model",
  reason: "empty",
});

// Each failure gets one short reason.
const networkFailure = new TypeError("fetch failed", {
  cause: Object.assign(new Error("refused"), { code: "ECONNREFUSED" }),
});
for (const [error, expected] of [
  [new LLMHttpError("slow down", { status: 429 }), { reason: "rate_limit", status: 429 }],
  [new LLMHttpError("throttled", { status: 503, retryAfterMs: 1000 }), { reason: "rate_limit", status: 503 }],
  // A 403 can be moderation or region, and a 529 is the provider overloaded: neither blames the key.
  [new LLMHttpError("flagged", { status: 403 }), { reason: "error", status: 403 }],
  [new LLMHttpError("overloaded", { status: 529 }), { reason: "server", status: 529 }],
  [new LLMHttpError("no such model", { status: 404 }), { reason: "not_found", status: 404 }],
  [new LLMHttpError("gateway timeout", { status: 504 }), { reason: "timeout", status: 504 }],
  [new LLMHttpError("down", { status: 503 }), { reason: "server", status: 503 }],
  [new LLMHttpError("bad request", { status: 400 }), { reason: "error", status: 400 }],
  [networkFailure, { reason: "network" }],
  [
    new TypeError("fetch failed", {
      cause: Object.assign(new Error("connect timed out"), { code: "UND_ERR_CONNECT_TIMEOUT" }),
    }),
    { reason: "timeout" },
  ],
  [Object.assign(new Error("timed out"), { name: "TimeoutError" }), { reason: "timeout" }],
  [new Error("something else"), { reason: "error" }],
] as const) {
  const { detail: _detail, ...short } = describeFallbackFailure(error);
  assert.deepEqual(short, expected, String(error));
}

// QC7 p11-02: the provider's own words go with the short reason, and a fetch that got no answer is a reach failure.
assert.equal(
  describeFallbackFailure(new LLMHttpError("LinkAPI error 400: Invalid model: claude-x", { status: 400 })).detail,
  "Invalid model: claude-x",
);
assert.deepEqual(describeFallbackFailure(networkFailure), {
  reason: "network",
  detail: "fetch failed: refused",
});
assert.equal(describeFallbackFailure(new TypeError("fetch failed", { cause: new Error("bad port") })).reason, "network");
assert.equal(describeFallbackFailure(new TypeError("fetch failed")).detail, undefined, "a bare fetch failed adds nothing");
assert.ok((describeFallbackFailure(new Error("x".repeat(500))).detail ?? "").length <= 200, "a long body is cut");

// The reply keeps the notice, so its model label and Peek can show the failed pick later.
const savedInfo = (fallback?: GenerationFallbackNotice, continuedFallback?: GenerationFallbackNotice) =>
  buildGenerationInfoExtra({
    chatMode: "roleplay",
    gameOutcomeNarrationFailed: false,
    marketWorldPlace: undefined,
    gameToolPlan: null,
    gameToolConnection: null,
    generationProviderOrigin: { model: "current-model", provider: "openai", fallback },
    continuedFallback,
    temperature: undefined,
    effectiveMaxTokensForSend: undefined,
    suppressModelParameters: false,
    effectiveMaxContext: undefined,
    connectionMaxContext: undefined,
    showThoughts: undefined,
    resolvedEffort: undefined,
    reasoningEffort: null,
    verbosity: null,
    serviceTier: null,
    assistantPrefill: "",
    assistantReasoningPrefill: "",
    customParameters: {},
    usage: undefined,
    tokensContext: null,
    tokensLastRequestInput: null,
    requestCount: 1,
    durationMs: 5,
    reasoningDurationMs: null,
    finishReason: undefined,
    lastContextFit: undefined,
    fullThinking: "",
    geminiResponseParts: null,
    chatCompletionsReasoning: null,
    encryptedReasoningItems: [],
    contextInjections: [],
  }).generationInfo as Record<string, unknown>;
assert.deepEqual(savedInfo(authNotice).fallback, authNotice);
assert.equal("fallback" in savedInfo(), false, "a reply the chosen connection wrote keeps no fallback");
assert.deepEqual(savedInfo(undefined, authNotice).fallback, authNotice, "a continuation keeps the prior fallback");
assert.equal(savedInfo(undefined, authNotice).model, "current-model", "the continuation keeps its new model");
assert.equal(savedInfo(undefined, authNotice).provider, "openai", "the continuation keeps its new provider");
const newerNotice = { ...authNotice, model: "newer-backup" };
assert.deepEqual(savedInfo(newerNotice, authNotice).fallback, newerNotice, "a new fallback replaces the prior notice");

// The main reply's route passes the pick's name and stores the notice with the reply.
const runtimeSource = readFileSync(
  new URL("../../packages/server/src/services/generation/provider-generation-runtime.ts", import.meta.url),
  "utf8",
);
assert.match(runtimeSource, /primaryConnectionName: args\.connection\.name,/u);
const routeSource = readFileSync(
  new URL("../../packages/server/src/services/generation/run-generation.ts", import.meta.url),
  "utf8",
);
assert.match(routeSource, /mainFallbackNotice = notice;\s*return onFallback\(notice\);/u);
assert.match(
  routeSource,
  /\{\s*model: origin\.model,\s*provider: origin\.provider,\s*accountName: mainFallbackAccountName,\s*fallback: mainFallbackNotice,?\s*\}/u,
);
assert.match(
  routeSource,
  /continuedFallback: input\.continueMessageId\s*\? \(parseExtra\(savedMsg\.extra\)\.generationInfo as GenerationInfo \| undefined\)\?\.fallback\s*: undefined/u,
);
assert.match(
  routeSource,
  /if \(generationProviderOrigin\.fallback\) everyPart\.generationInfo = generationProviderOrigin;/u,
);
assert.match(
  routeSource,
  /replyParts\.slice\(0, -1\)\.entries\(\)[\s\S]*?updateMessageExtraForSwipe\(part\.message\.id, 0, \{\s*\.\.\.everyPart,/u,
);

// The saved reply's note says both, in plain words, with the error code when the failure had one (#10017).
const failedOver =
  "Pool A (pool-model) failed (key rejected, error 401: bad key); answered with Backup (backup-model).";
assert.equal(describeGenerationFallback(authNotice), failedOver);
assert.equal(
  describeGenerationFallback({ ...authNotice, failed: { connectionId: "pool-pick", reason: "error", status: 400 } }),
  "pool-pick failed (error 400); answered with Backup (backup-model).",
);
assert.equal(describeGenerationFallback({ ...authNotice, failed: undefined }), null);

toast.dismiss();
showGenerationFallbackToast(authNotice);
const shown = toast.getToasts().at(-1) as { title?: unknown; description?: unknown } | undefined;
assert.equal(shown?.title, "Main switched to Backup (backup-model).");
// The toast comes before the fallback's request, which can fail too, so it never says the fallback answered.
assert.equal(shown?.description, "Pool A (pool-model) failed (key rejected, error 401: bad key).");

// QC7 p11-02: a chat's own Model that failed is named as this chat's connection, not Main, and the reach failure
// keeps its reason.
showGenerationFallbackToast({
  ...authNotice,
  scope: "chat",
  chatId: "chat-1",
  failed: { connectionId: "dead", connectionName: "Default", reason: "network", detail: "connect ECONNREFUSED 10.0.0.9:5001" },
});
const chatToast = toast.getToasts().at(-1) as { title?: unknown; description?: unknown } | undefined;
assert.equal(chatToast?.title, "This chat's connection switched to Backup (backup-model).");
assert.equal(chatToast?.description, "Default failed (can't reach the address: connect ECONNREFUSED 10.0.0.9:5001).");
assert.deepEqual(
  describeGenerationFallback({ ...authNotice, failed: { connectionId: "pool-pick", reason: "empty" } }),
  "pool-pick failed (empty reply); answered with Backup (backup-model).",
  "a failure without a status keeps the short reason alone",
);

// A notice that does not name the failed connection keeps the old wording.
showGenerationFallbackToast({ category: "illustrator", connectionName: "Images", model: "img-1" });
const older = toast.getToasts().at(-1) as { title?: unknown; description?: unknown } | undefined;
assert.equal(older?.title, "Illustrator switched to Images (img-1).");
assert.equal(older?.description, "The request failed, so Marinara tried again with your fallback.");

// #10017: an agent's notice names its agents, every one of them for a batched request, and opens their settings.
// The UI store saves where it navigates; keep that in memory here.
const savedUi = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => savedUi.get(key) ?? null,
    setItem: (key: string, value: string) => savedUi.set(key, value),
    removeItem: (key: string) => savedUi.delete(key),
  },
});
const { useUIStore } = await import("../../packages/client/src/stores/ui.store.js");
type ShownToast = { title?: unknown; description?: unknown; cancel?: { label?: unknown; onClick?: () => void } };
const agentNotice = {
  ...authNotice,
  category: "agents",
  failed: { connectionId: "glm", connectionName: "GLM-4.7 Original", reason: "error", status: 402 },
};
showGenerationFallbackToast({
  ...agentNotice,
  agents: [
    { id: "custom-scribe", type: "custom-import-scribe", name: "Scribe", custom: true },
    { id: "config-expression", type: "expression", name: "Expressions", custom: false },
  ],
});
const batchToast = toast.getToasts().at(-1) as ShownToast | undefined;
assert.equal(batchToast?.title, "Agents switched to Backup (backup-model).");
assert.equal(batchToast?.description, "GLM-4.7 Original failed (error 402). Agents: Scribe and Expressions.");
assert.equal(batchToast?.cancel?.label, "Agents panel");
batchToast?.cancel?.onClick?.();
assert.equal(useUIStore.getState().rightPanel, "agents", "several agents open the Agents panel");
showGenerationFallbackToast({
  ...agentNotice,
  agents: [{ id: "custom-scribe", type: "custom-import-scribe", name: "Scribe", custom: true }],
});
const agentToast = toast.getToasts().at(-1) as ShownToast | undefined;
assert.equal(agentToast?.description, "GLM-4.7 Original failed (error 402). Agent: Scribe.");
assert.equal(agentToast?.cancel?.label, "Agent settings");
agentToast?.cancel?.onClick?.();
assert.equal(useUIStore.getState().agentDetailId, "custom-scribe", "a custom agent opens by its saved id");
showGenerationFallbackToast({
  ...agentNotice,
  agents: [{ id: "config-expression", type: "expression", name: "Expressions", custom: false }],
});
(toast.getToasts().at(-1) as ShownToast | undefined)?.cancel?.onClick?.();
assert.equal(useUIStore.getState().agentDetailId, "expression", "a built-in agent opens by its type");
assert.equal((older as ShownToast | undefined)?.cancel, undefined, "a notice without agents offers only Fix");

console.log("pool fallback identity regression passed");
