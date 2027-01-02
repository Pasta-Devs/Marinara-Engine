import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { debugJson, logger } from "../../packages/server/src/lib/logger.js";
import { getSharp } from "../../packages/server/src/utils/sharp.js";
import {
  findKnownModel,
  isClaudeAdaptiveOnlyNoSamplingModel,
  isGeminiHydrogenOrNeonModel,
  isGeminiModel,
  isGeminiStrictRequestModel,
  isGeminiThinkingLevelModel,
  MODEL_LISTS,
  resolveProviderReasoningEffort,
  shouldSuppressUnknownModelParameters,
} from "../../packages/shared/src/constants/model-lists.js";
import {
  applyGlmThinkingParameters,
  glm53CustomGatewayReasoningEffort,
  glm53ReasoningEffort,
  isGlm53MandatoryReasoningModel,
  isNativeGlmEndpoint,
} from "../../packages/server/src/services/llm/providers/glm-request-compat.js";
import {
  describeEmptyModelResponse,
  sentOutputBudget,
  GENERIC_EMPTY_RESPONSE_MESSAGE,
} from "../../packages/server/src/services/generation/empty-response-reason.js";
import {
  applyAnthropicToolChoice,
  AnthropicProvider,
  supportsAnthropicThinkingDisable,
} from "../../packages/server/src/services/llm/providers/anthropic.provider.js";
import {
  __setSdkForTesting,
  ClaudeSubscriptionProvider,
} from "../../packages/server/src/services/llm/providers/claude-subscription.provider.js";
import {
  applyGoogleFunctionCallingMode,
  GoogleProvider,
  resolveGeminiThinkingConfig,
  resolveGoogleFunctionCallingMode,
} from "../../packages/server/src/services/llm/providers/google.provider.js";
import {
  extractOpenAICompatibleContentBlocks,
  normalizeOpenAIChatCompletionsResponseFormat,
  OpenAIProvider,
} from "../../packages/server/src/services/llm/providers/openai.provider.js";
import {
  isOpenRouterApiUrl,
  OPENROUTER_APP_CATEGORIES,
  OPENROUTER_APP_REFERER,
  OPENROUTER_APP_TITLE,
  requestHeadersWithOpenRouterAttribution,
} from "../../packages/server/src/utils/openrouter-attribution.js";
import {
  ConnectionFallbackProvider,
  prepareAssistantReasoningPrefillMessages,
  withConnectionFallbackProvider,
  type FallbackConnection,
  type GenerationProviderOrigin,
} from "../../packages/server/src/services/llm/connection-fallback-provider.js";
import {
  ASSISTANT_CONTINUATION_PROMPT,
  BaseLLMProvider,
  resolveEmbeddingEndpointUrl,
  type ChatMessage,
  type ChatOptions,
  type LLMUsage,
} from "../../packages/server/src/services/llm/base-provider.js";
import { createLLMProvider } from "../../packages/server/src/services/llm/provider-registry.js";
import { normalizeCohereOpenAIBaseUrl } from "../../packages/server/src/services/llm/cohere-base-url.js";
import { resolveBaseUrl } from "../../packages/server/src/services/generation/connection-base-url.js";
import {
  runWithGenerationFallbackNotifier,
  type GenerationFallbackNotice,
} from "../../packages/server/src/services/generation/fallback-notification.js";
import {
  resolveStoredChatOptions,
  supportsAssistantReasoningPrefill,
} from "../../packages/server/src/services/generation/generation-parameters.js";
import { resolveMainGenerationToolChoice } from "../../packages/server/src/services/generation/tool-resolution-runtime.js";
import {
  appendGenerationTailMessages,
  buildUserMessageRegenerationPromptFromSource,
  endPromptOnAssistantPrefill,
  parseStoredGenerationParameters,
  type SimpleMessage,
} from "../../packages/server/src/routes/generate/generate-route-utils.js";
import { hasProviderMessagePayload } from "../../packages/server/src/services/generation/prompt-message-assembly.js";
import {
  generateImage,
  imageAdmissionKey,
  resolveNovelAiStyleReferenceSecondaryStrength,
} from "../../packages/server/src/services/image/image-generation.js";
import { resolveImageCaptioningRuntime } from "../../packages/server/src/services/generation/image-captioning-runtime.js";
import { resolveImageConnectionFallback } from "../../packages/server/src/services/generation/media-connection-fallback.js";
import { resolveConnectionImageQuality } from "../../packages/server/src/services/image/image-generation-defaults.js";
import {
  BACKGROUND_CONNECTION_FAILURE_COOLDOWN_MS,
  BACKGROUND_CONNECTION_FAILURE_THRESHOLD,
  BACKGROUND_CONNECTION_IDLE_MS,
  beginForegroundConnection,
  ConnectionAttemptRejectedError,
  isConnectionAdmissionFailure,
  resetConnectionAdmissionForTests,
  splitConnectionAttemptAcrossFallback,
  tryBackgroundConnection,
  withConnectionAdmission,
  withConnectionAdmissionProvider,
  type ConnectionAdmissionMode,
} from "../../packages/server/src/services/generation/connection-admission.js";

class RegressionProvider extends BaseLLMProvider {
  calls = 0;
  lastOptions: ChatOptions | null = null;
  lastMessages: ChatMessage[] | null = null;

  constructor(
    private readonly chunks: string[],
    private readonly failure?: Error,
    private readonly usage?: LLMUsage,
  ) {
    super("", "");
  }

  async *chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, LLMUsage | void, unknown> {
    this.calls += 1;
    this.lastMessages = messages;
    this.lastOptions = options;
    for (const chunk of this.chunks) yield chunk;
    if (this.failure) throw this.failure;
    return this.usage;
  }
}

class TokenCallbackFailureProvider extends BaseLLMProvider {
  calls = 0;

  constructor() {
    super("", "");
  }

  async *chat(_messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, LLMUsage | void, unknown> {
    this.calls += 1;
    await options.onToken?.("visible callback output");
    throw new Error("stream interrupted after callback output");
  }
}

async function collectProviderOutput(provider: BaseLLMProvider, options: ChatOptions): Promise<string> {
  let output = "";
  for await (const chunk of provider.chat([{ role: "user", content: "test" }], options)) output += chunk;
  return output;
}

async function collectProviderOutputForMessages(
  provider: BaseLLMProvider,
  messages: ChatMessage[],
  options: ChatOptions,
): Promise<string> {
  let output = "";
  for await (const chunk of provider.chat(messages, options)) output += chunk;
  return output;
}

async function collectProviderUsage(provider: BaseLLMProvider, options: ChatOptions): Promise<LLMUsage | void> {
  const stream = provider.chat([{ role: "user", content: "test" }], options);
  while (true) {
    const result = await stream.next();
    if (result.done) return result.value;
    // Consume the provider stream before reading its returned usage.
  }
}

const gatewaySseBody = [
  ": x-omniroute-cache-hit=false",
  'data: {"choices":[{"delta":{},"finish_reason":null}]}',
  'data: {"choices":[{"message":{"content":"recovered final message"},"finish_reason":"stop"}]}',
  "data: [DONE]",
].join("\n");

const embeddingRequests: Array<{ headers: Record<string, string>; body: Record<string, unknown> }> = [];
const embeddingServer = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  embeddingRequests.push({
    headers: request.headers as Record<string, string>,
    body: JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>,
  });
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ data: [{ embedding: [0.1, 0.2], index: 0 }] }));
});
await new Promise<void>((resolve) => embeddingServer.listen(0, "127.0.0.1", resolve));
try {
  const address = embeddingServer.address();
  assert.ok(address && typeof address === "object");
  const nanoGpt = new OpenAIProvider(
    `http://localhost:${address.port}/v1`,
    "nano-key",
    undefined,
    undefined,
    undefined,
    "nanogpt",
  );
  await nanoGpt.embed(["test"], "text-embedding-model");
  assert.equal(embeddingRequests[0]?.headers.authorization, "Bearer nano-key");
  assert.equal(embeddingRequests[0]?.headers["x-api-key"], "nano-key");

  const openAi = new OpenAIProvider(`http://localhost:${address.port}/v1`, "openai-key");
  await openAi.embed(["test"], "text-embedding-model");
  assert.equal(embeddingRequests[1]?.headers.authorization, "Bearer openai-key");
  assert.equal(embeddingRequests[1]?.headers["x-api-key"], undefined);
} finally {
  await new Promise<void>((resolve, reject) => embeddingServer.close((error) => (error ? reject(error) : resolve())));
}

let nanoGptRequestBody: Record<string, unknown> | null = null;
const nanoGptServer = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  nanoGptRequestBody = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { content: "nano response" }, finish_reason: "stop" }] }));
});
await new Promise<void>((resolve) => nanoGptServer.listen(0, "127.0.0.1", resolve));
try {
  const address = nanoGptServer.address();
  assert.ok(address && typeof address === "object");
  const provider = new OpenAIProvider(
    `http://127.0.0.1:${address.port}/v1`,
    "nano-key",
    undefined,
    undefined,
    undefined,
    "nanogpt",
  );
  await collectProviderOutput(provider, {
    model: "some-model",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  assert.equal(nanoGptRequestBody?.reasoning_effort, "none");

  for (const { model, reasoningEffort, enabled = true, expected } of [
    { model: "moonshotai/kimi-k3", reasoningEffort: "none", expected: "low" },
    { model: "kimi-k3", reasoningEffort: "none", expected: "low" },
    { model: "moonshotai/kimi-k3", reasoningEffort: undefined, expected: undefined },
    { model: "moonshotai/kimi-k3", reasoningEffort: "none", enabled: false, expected: undefined },
    { model: "moonshotai/kimi-k2.6", reasoningEffort: "none", expected: "none" },
  ] as const) {
    nanoGptRequestBody = null;
    await provider.chatComplete([{ role: "user", content: "test" }], {
      model,
      reasoningEffort,
      enabledParameters: { reasoningEffort: enabled },
    });
    assert.equal(nanoGptRequestBody?.reasoning_effort, expected, `${model}: ${reasoningEffort}, enabled=${enabled}`);
  }

  nanoGptRequestBody = null;
  await collectProviderOutput(provider, {
    model: "moonshotai/kimi-k3",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  assert.equal(nanoGptRequestBody?.reasoning_effort, "low", "chat() also avoids Kimi K3's rejected disable");

  nanoGptRequestBody = null;
  await collectProviderOutput(provider, {
    model: "glm-5.3-flash",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  assert.equal(nanoGptRequestBody?.reasoning_effort, "low");
  assert.equal(nanoGptRequestBody?.enable_thinking, true);

  nanoGptRequestBody = null;
  await collectProviderOutput(provider, {
    model: "z-ai/glm-5.3",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  assert.equal(
    nanoGptRequestBody?.reasoning_effort,
    "low",
    "NanoGPT GLM 5.3 agents get low effort, never a disable (#5765)",
  );
  assert.equal(nanoGptRequestBody?.enable_thinking, true);

  nanoGptRequestBody = null;
  await collectProviderOutput(provider, {
    model: "zai-org/glm-5.4",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  assert.equal(nanoGptRequestBody?.reasoning_effort, "low", "NanoGPT GLM 5.4 gets low effort, never a disable");
  assert.equal(nanoGptRequestBody?.enable_thinking, true);

  // A generic custom connection on a LOCAL inference host keeps the
  // pre-existing "none" for GLM 5.3 (its chat template can really disable
  // thinking); the remote-gateway substitution is pinned on the pure helper
  // below (#5765). Other models keep "none" everywhere.
  const customGateway = new OpenAIProvider(
    `http://127.0.0.1:${address.port}/v1`,
    "custom-key",
    undefined,
    undefined,
    undefined,
    "custom",
  );
  nanoGptRequestBody = null;
  await collectProviderOutput(customGateway, {
    model: "z-ai/glm-5.3",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  assert.equal(nanoGptRequestBody?.reasoning_effort, "none");
  assert.deepEqual(nanoGptRequestBody?.chat_template_kwargs, { enable_thinking: false });
  nanoGptRequestBody = null;
  await collectProviderOutput(customGateway, {
    model: "z-ai/glm-5.3",
    stream: false,
    reasoningEffort: "medium",
    enabledParameters: { reasoningEffort: true },
  });
  assert.equal(
    "reasoning_effort" in (nanoGptRequestBody ?? {}),
    false,
    "local custom GLM 5.3 keeps the generic no-effort body for an active effort",
  );
  nanoGptRequestBody = null;
  await collectProviderOutput(customGateway, {
    model: "some-model",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  assert.equal(nanoGptRequestBody?.reasoning_effort, "none");
} finally {
  await new Promise<void>((resolve, reject) => nanoGptServer.close((error) => (error ? reject(error) : resolve())));
}

assert.equal(resolveNovelAiStyleReferenceSecondaryStrength(1), 0);
assert.equal(resolveNovelAiStyleReferenceSecondaryStrength(0.75), 0.25);
assert.equal(resolveNovelAiStyleReferenceSecondaryStrength(0), 1);
assert.equal(resolveEmbeddingEndpointUrl("https://openrouter.ai/api/v1"), "https://openrouter.ai/api/v1/embeddings");
assert.equal(
  resolveEmbeddingEndpointUrl("https://nano-gpt.com/api/v1/embeddings"),
  "https://nano-gpt.com/api/v1/embeddings",
);
assert.equal(
  resolveEmbeddingEndpointUrl("https://example.com/v1/embeddings/?source=memory"),
  "https://example.com/v1/embeddings?source=memory",
);
const gatewayServer = createServer((_request, response) => {
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(gatewaySseBody);
});
await new Promise<void>((resolve) => gatewayServer.listen(0, "127.0.0.1", resolve));
try {
  const address = gatewayServer.address();
  assert.ok(address && typeof address === "object");
  const provider = new OpenAIProvider(
    `http://localhost:${address.port}/v1`,
    "test",
    undefined,
    undefined,
    undefined,
    "custom",
  );
  assert.equal(
    await collectProviderOutput(provider, { model: "custom-model", stream: true }),
    "recovered final message",
  );
  assert.equal(
    await collectProviderOutput(provider, { model: "custom-model", stream: false }),
    "recovered final message",
  );
} finally {
  await new Promise<void>((resolve, reject) => gatewayServer.close((error) => (error ? reject(error) : resolve())));
}

const openRouterCachingRequestBodies: Array<Record<string, unknown>> = [];
const openRouterCachingServer = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  openRouterCachingRequestBodies.push(body);
  if (body.stream === true) {
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end('data: {"choices":[{"delta":{"content":"cached"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    return;
  }
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { content: "cached" }, finish_reason: "stop" }] }));
});
await new Promise<void>((resolve) => openRouterCachingServer.listen(0, "127.0.0.1", resolve));
try {
  const address = openRouterCachingServer.address();
  assert.ok(address && typeof address === "object");
  const provider = new OpenAIProvider(
    `http://127.0.0.1:${address.port}/openrouter.ai/v1`,
    "test",
    undefined,
    undefined,
    undefined,
    "openrouter",
  );
  // Gemini on OpenRouter caches only a marked block, and only the last mark counts: one mark on the system prompt
  // and no top-level field (https://openrouter.ai/docs/guides/best-practices/prompt-caching#google-gemini).
  const withSystem = (content: string): ChatMessage[] => [
    { role: "system", content: "Stable rules" },
    { role: "user", content },
  ];
  const markedSystem = [{ type: "text", text: "Stable rules", cache_control: { type: "ephemeral" } }];
  await provider.chatComplete(withSystem("cache Gemini"), {
    model: "google/gemini-3-pro-preview",
    stream: false,
    enableCaching: true,
  });
  await provider.chatComplete(withSystem("do not cache"), {
    model: "google/gemini-3-pro-preview",
    stream: false,
    enableCaching: false,
  });
  for await (const _chunk of provider.chat(withSystem("cache suppressed stream"), {
    model: "google/gemini-3-pro-preview",
    stream: true,
    enableCaching: true,
    suppressModelParameters: true,
  })) {
    // Consume the full SSE response through [DONE].
  }
  await provider.chatComplete(withSystem("cache suppressed complete"), {
    model: "google/gemini-3-pro-preview",
    stream: false,
    enableCaching: true,
    suppressModelParameters: true,
  });
  for (const index of [0, 2, 3]) {
    const body = openRouterCachingRequestBodies[index] as { cache_control?: unknown; messages: ChatMessage[] };
    assert.equal(body.cache_control, undefined, `request ${index} has no top-level field`);
    assert.deepEqual(body.messages[0]?.content, markedSystem, `request ${index} marks the system prompt`);
  }
  assert.equal(JSON.stringify(openRouterCachingRequestBodies[1]).includes("cache_control"), false);
} finally {
  await new Promise<void>((resolve, reject) =>
    openRouterCachingServer.close((error) => (error ? reject(error) : resolve())),
  );
}

let customParametersRequestBody: Record<string, unknown> | null = null;
const testToolDefinition = {
  type: "function" as const,
  function: {
    name: "fresh_data",
    description: "Fetch current data",
    parameters: { type: "object", properties: {} },
  },
};
const customParametersServer = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  customParametersRequestBody = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  if (customParametersRequestBody.stream === true) {
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(['data: {"choices":[{"delta":{"content":"configured"}}]}', "", "data: [DONE]", "", ""].join("\n"));
    return;
  }
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { content: "configured" }, finish_reason: "stop" }] }));
});
await new Promise<void>((resolve) => customParametersServer.listen(0, "127.0.0.1", resolve));
try {
  const address = customParametersServer.address();
  assert.ok(address && typeof address === "object");
  const provider = new OpenAIProvider(
    `http://127.0.0.1:${address.port}/v1`,
    "test",
    undefined,
    undefined,
    undefined,
    "custom",
  );
  await provider.chatComplete([{ role: "user", content: "test" }], {
    model: "custom-model",
    stream: false,
    topK: 44,
    minP: 0.12,
    reasoningEffort: "high",
    verbosity: "low",
    enabledParameters: { topK: true, reasoningEffort: true, verbosity: true },
  });
  assert.ok(customParametersRequestBody);
  assert.equal(customParametersRequestBody.top_k, 44);
  assert.equal(customParametersRequestBody.min_p, 0.12);
  {
    // Min P's Send switch turned off leaves min_p out, like the other samplers (panel p4-07).
    const sent = customParametersRequestBody;
    await provider.chatComplete([{ role: "user", content: "test" }], {
      model: "custom-model",
      stream: false,
      minP: 0.12,
      enabledParameters: { minP: false },
    });
    assert.equal("min_p" in (customParametersRequestBody ?? {}), false, "Min P switched off is not sent");
    customParametersRequestBody = sent;
  }
  assert.equal(
    "reasoning_effort" in customParametersRequestBody,
    false,
    "unknown custom models must not receive inherited reasoning effort",
  );
  // Verbosity reaches a custom or self-hosted endpoint only for a GPT-5 or GPT-6 id; other servers never asked for it.
  assert.equal("verbosity" in customParametersRequestBody, false, "a non-GPT custom model gets no verbosity");
  for (const model of ["gpt-5.1", "openai/gpt-5-mini", "gpt-6.1-sol"]) {
    await provider.chatComplete([{ role: "user", content: "test" }], {
      model,
      stream: false,
      verbosity: "low",
      enabledParameters: { verbosity: true },
    });
    assert.equal(customParametersRequestBody?.verbosity, "low", `${model} on a custom endpoint keeps verbosity`);
  }
  await provider.chatComplete([{ role: "user", content: "test" }], {
    model: "llama-3.3-70b",
    stream: false,
    verbosity: "high",
  });
  assert.equal("verbosity" in (customParametersRequestBody ?? {}), false, "the default High is not sent to llama");

  const buildPrefillMessages = (
    assistantPrefill: string,
    assistantReasoningPrefill: string,
    overrides: Partial<Parameters<typeof appendGenerationTailMessages>[1]> = {},
  ) => {
    const messages: SimpleMessage[] = [{ role: "user", content: "Continue." }];
    const tail = appendGenerationTailMessages(messages, {
      assistantPrefill,
      assistantReasoningPrefill,
      supportsAssistantReasoningPrefill: true,
      followUpIteration: 0,
      impersonate: false,
      isGoogleProvider: false,
      regenerateUserMessage: null,
      ...overrides,
    });
    endPromptOnAssistantPrefill(messages, tail.prefill, true);
    return messages;
  };

  const recoveredPrefills = parseStoredGenerationParameters({
    assistantPrefill: "Visible prefix",
    assistantReasoningPrefill: "Reasoning prefix",
    temperature: "malformed",
  });
  assert.equal(recoveredPrefills?.assistantPrefill, "Visible prefix");
  assert.equal(recoveredPrefills?.assistantReasoningPrefill, "Reasoning prefix");
  assert.deepEqual(recoveredPrefills, {
    assistantPrefill: "Visible prefix",
    assistantReasoningPrefill: "Reasoning prefix",
  });
  // A bad field drops only itself: headers survive a bad temperature, and arrays never pass as enum levels.
  assert.deepEqual(
    parseStoredGenerationParameters({
      temperature: 9,
      topP: 0.8,
      customHeaders: { "X-Feature": "enabled" },
      reasoningEffort: ["low"],
      verbosity: ["high"],
      serviceTier: null,
    }),
    { topP: 0.8, customHeaders: { "X-Feature": "enabled" }, serviceTier: null },
  );
  // Connection/chat overlays share this parser across modes; omitted fields must not override another source.
  assert.deepEqual(parseStoredGenerationParameters({}), {});
  assert.deepEqual(parseStoredGenerationParameters({ temperature: 0.7 }), { temperature: 0.7 });
  assert.deepEqual(parseStoredGenerationParameters('{"topP":0.8}'), { topP: 0.8 });

  customParametersRequestBody = null;
  await provider.chatComplete(buildPrefillMessages("Visible prefix  \n", "Reasoning prefix  \n"), {
    model: "kimi-k3",
    stream: false,
  });
  assert.ok(customParametersRequestBody);
  assert.deepEqual((customParametersRequestBody.messages as unknown[]).at(-1), {
    role: "assistant",
    content: "Visible prefix",
    reasoning_content: "Reasoning prefix",
    partial: true,
  });

  assert.equal(supportsAssistantReasoningPrefill("custom"), true);
  assert.equal(supportsAssistantReasoningPrefill("grok_subscription"), false);
  assert.equal(supportsAssistantReasoningPrefill("mistral"), false, "Mistral messages have no reasoning field");
  assert.deepEqual(buildPrefillMessages("", "Unsupported reasoning", { supportsAssistantReasoningPrefill: false }), [
    { role: "user", content: "Continue." },
  ]);
  assert.deepEqual(
    buildPrefillMessages("Visible", "Unsupported reasoning", { supportsAssistantReasoningPrefill: false }),
    [
      { role: "user", content: "Continue." },
      { role: "assistant", content: "Visible" },
    ],
  );

  customParametersRequestBody = null;
  let streamedPrefillOutput = "";
  for await (const chunk of provider.chat(buildPrefillMessages("", "Reasoning only"), {
    model: "kimi-k3",
    stream: true,
  })) {
    streamedPrefillOutput += chunk;
  }
  assert.equal(streamedPrefillOutput, "configured");
  assert.ok(customParametersRequestBody);
  assert.deepEqual((customParametersRequestBody.messages as unknown[]).at(-1), {
    role: "assistant",
    content: "",
    reasoning_content: "Reasoning only",
    partial: true,
  });
  const reasoningOnlyMessages = buildPrefillMessages("", "Reasoning only") as ChatMessage[];
  assert.equal(hasProviderMessagePayload(reasoningOnlyMessages.at(-1)!), true);
  assert.deepEqual(prepareAssistantReasoningPrefillMessages(reasoningOnlyMessages, false), [
    { role: "user", content: "Continue." },
  ]);
  assert.deepEqual(
    prepareAssistantReasoningPrefillMessages(
      [
        {
          role: "assistant",
          content: "",
          providerMetadata: { partial: true, reasoning_content: "Reasoning only", trace_id: "keep-me" },
        },
      ],
      false,
    ),
    [{ role: "assistant", content: "", providerMetadata: { trace_id: "keep-me" } }],
  );

  customParametersRequestBody = null;
  await provider.chatComplete(buildPrefillMessages("Visible only", ""), { model: "kimi-k3", stream: false });
  assert.ok(customParametersRequestBody);
  assert.deepEqual((customParametersRequestBody.messages as unknown[]).at(-1), {
    role: "assistant",
    content: "Visible only",
  });

  assert.deepEqual(buildPrefillMessages("Visible", "Reasoning", { followUpIteration: 1 }), [
    { role: "user", content: "Continue." },
  ]);
  assert.deepEqual(buildPrefillMessages("Visible", "Reasoning", { impersonate: true }), [
    { role: "user", content: "Continue." },
  ]);
  assert.deepEqual(
    buildPrefillMessages("Visible", "Reasoning", {
      isGoogleProvider: true,
      regenerateUserMessage: { role: "user", content: "Regenerate this user turn." },
    }).map((message) => message.role),
    ["user", "assistant", "user"],
  );

  customParametersRequestBody = null;
  await provider.chatComplete([{ role: "user", content: "disable reasoning" }], {
    model: "custom-model",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  assert.ok(customParametersRequestBody);
  assert.equal(customParametersRequestBody.reasoning_effort, "none");

  customParametersRequestBody = null;
  await provider.chatComplete([{ role: "user", content: "provider default reasoning" }], {
    model: "gpt-5.6-local",
    stream: false,
    reasoningEffort: "high",
    enabledParameters: { reasoningEffort: false },
  });
  assert.ok(customParametersRequestBody);
  assert.equal("reasoning_effort" in customParametersRequestBody, false);

  customParametersRequestBody = null;
  await provider.chatComplete([{ role: "user", content: "fetch current data" }], {
    model: "custom-model",
    stream: false,
    tools: [testToolDefinition],
    toolChoice: "required",
  });
  assert.ok(customParametersRequestBody);
  assert.equal(customParametersRequestBody.tool_choice, "required");
  assert.equal(typeof customParametersRequestBody.tool_choice, "string");

  // Some OpenAI-compatible gateways reject the optional "auto" string. Keep explicit choices above.
  customParametersRequestBody = null;
  await provider.chatComplete([{ role: "user", content: "tool choice default" }], {
    model: "custom-model",
    stream: false,
    tools: [testToolDefinition],
  });
  assert.ok(customParametersRequestBody);
  assert.equal("tool_choice" in customParametersRequestBody, false);
  assert.deepEqual(customParametersRequestBody.tools, [testToolDefinition]);

  customParametersRequestBody = null;
  await provider.chatComplete([{ role: "user", content: "test explicit custom samplers" }], {
    model: "gpt-5.6-local",
    stream: false,
    minP: 0.25,
    reasoningEffort: "high",
    customParameters: {
      min_p: 0.01,
      top_k: 21,
      frequency_penalty: 0.4,
      presence_penalty: -0.2,
      top_n_sigma: 1.5,
      chat_template_kwargs: { enable_thinking: true },
    },
  });
  assert.ok(customParametersRequestBody);
  assert.equal(customParametersRequestBody.min_p, 0.01);
  assert.equal(customParametersRequestBody.top_k, 21);
  assert.equal(customParametersRequestBody.frequency_penalty, 0.4);
  assert.equal(customParametersRequestBody.presence_penalty, -0.2);
  assert.equal(customParametersRequestBody.top_n_sigma, 1.5);
  assert.deepEqual(customParametersRequestBody.chat_template_kwargs, { enable_thinking: true });
  assert.equal(customParametersRequestBody.reasoning_effort, "high");
  assert.equal("temperature" in customParametersRequestBody, false);
  assert.equal("top_p" in customParametersRequestBody, false);

  customParametersRequestBody = null;
  await provider.chatComplete([{ role: "user", content: "test inferred samplers" }], {
    model: "gpt-5.6-local",
    stream: false,
    temperature: 0.7,
    topP: 0.8,
    topK: 44,
    minP: 0.25,
    frequencyPenalty: 0.5,
    presencePenalty: 0.3,
    reasoningEffort: "high",
    enabledParameters: {
      temperature: true,
      topP: true,
      topK: true,
      frequencyPenalty: true,
      presencePenalty: true,
    },
  });
  assert.ok(customParametersRequestBody);
  for (const key of ["temperature", "top_p", "top_k", "min_p", "frequency_penalty", "presence_penalty"]) {
    assert.equal(key in customParametersRequestBody, false);
  }
} finally {
  await new Promise<void>((resolve, reject) =>
    customParametersServer.close((error) => (error ? reject(error) : resolve())),
  );
}

// A locally hosted OpenAI-compatible server (llama.cpp / Ollama / vLLM / LM Studio)
// is reached through the "custom" provider kind. Disabling reasoning there has to
// arrive as BOTH reasoning_effort and chat_template_kwargs.enable_thinking:
// llama.cpp only skips the thinking pass for the latter, while reasoning_format
// alone would merely hide the thinking and still pay for the tokens.
let localReasoningRequestBody: Record<string, unknown> | null = null;
const localReasoningServer = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  localReasoningRequestBody = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }));
});
await new Promise<void>((resolve) => localReasoningServer.listen(0, "127.0.0.1", resolve));
try {
  const address = localReasoningServer.address();
  assert.ok(address && typeof address === "object");
  const localProvider = new OpenAIProvider(
    `http://127.0.0.1:${address.port}/v1`,
    "test",
    undefined,
    undefined,
    undefined,
    "custom",
  );

  await localProvider.chatComplete([{ role: "user", content: "no thinking please" }], {
    model: "Qwen3.8-27B-Uncensored-HauhauCS-Aggressive",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
    customParameters: { chat_template_kwargs: { enable_thinking: true, use_jinja: true } },
  });
  assert.ok(localReasoningRequestBody);
  assert.equal(
    localReasoningRequestBody.reasoning_effort,
    "none",
    "local endpoints must receive an explicit reasoning disable",
  );
  assert.deepEqual(
    localReasoningRequestBody.chat_template_kwargs,
    { enable_thinking: false, use_jinja: true },
    "llama.cpp needs enable_thinking=false to win over custom parameters while preserving sibling options",
  );

  // Graded levels stay gated for off-catalog models: llama.cpp accepts them but
  // treats every non-"none" value identically to sending nothing.
  localReasoningRequestBody = null;
  await localProvider.chatComplete([{ role: "user", content: "think hard" }], {
    model: "Qwen3.8-27B-Uncensored-HauhauCS-Aggressive",
    stream: false,
    reasoningEffort: "high",
    enabledParameters: { reasoningEffort: true },
  });
  assert.ok(localReasoningRequestBody);
  assert.equal("reasoning_effort" in localReasoningRequestBody, false);
  assert.equal("chat_template_kwargs" in localReasoningRequestBody, false);

  // The parameter's own send-switch still wins over everything.
  localReasoningRequestBody = null;
  await localProvider.chatComplete([{ role: "user", content: "provider default" }], {
    model: "Qwen3.8-27B-Uncensored-HauhauCS-Aggressive",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: false },
  });
  assert.ok(localReasoningRequestBody);
  assert.equal("reasoning_effort" in localReasoningRequestBody, false);
  assert.equal("chat_template_kwargs" in localReasoningRequestBody, false);
} finally {
  await new Promise<void>((resolve, reject) =>
    localReasoningServer.close((error) => (error ? reject(error) : resolve())),
  );
}

// The enable_thinking addition is a local-endpoint carve-out. A remote custom
// endpoint keeps the previous behaviour: reasoning_effort only, no template kwargs.
for (const localBaseUrl of [
  "http://host.docker.internal:11434/v1",
  "http://host.containers.internal:11434/v1",
  "http://ollama:11434/v1",
  "http://127.0.0.2:11434/v1",
]) {
  const localHostnameProvider = new OpenAIProvider(localBaseUrl, "test", undefined, undefined, undefined, "custom");
  assert.equal(
    (
      localHostnameProvider as unknown as {
        isLocalInferenceEndpoint(): boolean;
      }
    ).isLocalInferenceEndpoint(),
    true,
    `${localBaseUrl} should be recognized as a local inference endpoint`,
  );
}

const previousTrustedPrivateNetworks = process.env.TRUSTED_PRIVATE_NETWORKS;
process.env.TRUSTED_PRIVATE_NETWORKS = "10.0.0.0/8";
try {
  const privateAddressProvider = new OpenAIProvider(
    "http://192.168.50.2:11434/v1",
    "test",
    undefined,
    undefined,
    undefined,
    "custom",
  );
  assert.equal(
    (
      privateAddressProvider as unknown as {
        isLocalInferenceEndpoint(): boolean;
      }
    ).isLocalInferenceEndpoint(),
    true,
    "inference endpoint detection must not depend on the authentication trust-list override",
  );
} finally {
  if (previousTrustedPrivateNetworks === undefined) delete process.env.TRUSTED_PRIVATE_NETWORKS;
  else process.env.TRUSTED_PRIVATE_NETWORKS = previousTrustedPrivateNetworks;
}

let remoteReasoningRequestBody: Record<string, unknown> | null = null;
const remoteReasoningServer = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  remoteReasoningRequestBody = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }));
});
await new Promise<void>((resolve) => remoteReasoningServer.listen(0, "127.0.0.1", resolve));
try {
  const address = remoteReasoningServer.address();
  assert.ok(address && typeof address === "object");
  const remoteProvider = new OpenAIProvider(
    `http://127.0.0.1:${address.port}/v1`,
    "test",
    undefined,
    undefined,
    undefined,
    "custom",
  );
  // Force the local check to fail while keeping the loopback transport.
  Object.defineProperty(remoteProvider, "isLocalInferenceEndpoint", { value: () => false });
  await remoteProvider.chatComplete([{ role: "user", content: "no thinking please" }], {
    model: "some-remote-model",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  assert.ok(remoteReasoningRequestBody);
  assert.equal(remoteReasoningRequestBody.reasoning_effort, "none");
  assert.equal(
    "chat_template_kwargs" in remoteReasoningRequestBody,
    false,
    "enable_thinking must stay a local-endpoint carve-out",
  );
} finally {
  await new Promise<void>((resolve, reject) =>
    remoteReasoningServer.close((error) => (error ? reject(error) : resolve())),
  );
}

assert.deepEqual(
  resolveStoredChatOptions(
    JSON.stringify({
      temperature: 0.31,
      topP: 0.82,
      topK: 44,
      minP: 0.12,
      frequencyPenalty: 0.2,
      presencePenalty: -0.1,
      reasoningEffort: "maximum",
      verbosity: "low",
      stopSequences: ["END"],
      enabledParameters: { topK: true, reasoningEffort: true, verbosity: true },
    }),
    "custom",
    "custom-model",
  ),
  {
    temperature: 0.31,
    topP: 0.82,
    topK: 44,
    minP: 0.12,
    frequencyPenalty: 0.2,
    presencePenalty: -0.1,
    reasoningEffort: "high",
    verbosity: "low",
    serviceTier: undefined,
    stop: ["END"],
    customParameters: undefined,
    enabledParameters: { topK: true, reasoningEffort: true, verbosity: true },
  },
);
assert.equal(
  resolveStoredChatOptions(
    JSON.stringify({ reasoningEffort: null, enabledParameters: { reasoningEffort: true } }),
    "openrouter",
    "openai/gpt-5.1",
  ).reasoningEffort,
  "none",
);
assert.equal(
  resolveStoredChatOptions(
    JSON.stringify({ reasoningEffort: null, enabledParameters: { reasoningEffort: false } }),
    "openrouter",
    "openai/gpt-5.1",
  ).reasoningEffort,
  undefined,
);
assert.deepEqual(resolveGeminiThinkingConfig("gemini-2.5-flash", { reasoningEffort: "none" }, 4096), {
  thinkingBudget: 0,
  includeThoughts: false,
});
assert.deepEqual(
  resolveGeminiThinkingConfig("gemini-2.5-pro", { reasoningEffort: "none" }, 32768),
  { thinkingBudget: 8192, includeThoughts: true },
  "Gemini 2.5 Pro does not support disabling thinking",
);
assert.deepEqual(
  resolveGeminiThinkingConfig("gemini-3.5-flash", { reasoningEffort: "none" }, 4096),
  { thinkingLevel: "medium", includeThoughts: true },
  "reasoning-mandatory Gemini 3 models must not receive an unsupported off value",
);
assert.deepEqual(
  resolveGeminiThinkingConfig("gemini-4-argon", { reasoningEffort: "none" }, 4096),
  { thinkingLevel: "medium", includeThoughts: true },
  "Argon cannot turn thinking off, so Off names the default level",
);
// Hydrogen, Neon and Helium support xhigh.
// https://aistudio.google.com/docs/whats-new-gemini-4-hydrogen
// https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-neon
for (const [model, effort, level] of [
  ["gemini-4-hydrogen", "xhigh", "xhigh"],
  ["gemini-4-hydrogen", "max", "xhigh"],
  ["gemini-4-hydrogen", "high", "high"],
  ["gemini-4-hydrogen", "low", "low"],
  ["gemini-4-neon", "xhigh", "xhigh"],
  ["gemini-4-neon", "max", "xhigh"],
  ["gemini-4-neon", "high", "high"],
  ["gemini-4-neon", "medium", "medium"],
  ["google/gemini-4-neon", "xhigh", "xhigh"],
  ["gemini-helium", "minimal", "minimal"],
  ["gemini-helium", "xhigh", "xhigh"],
  ["gemini-4-neon", "minimal", "low"],
  ["google/gemini-helium:online", "max", "xhigh"],
  ["gemini-4-argon", "xhigh", "high"],
  ["gemini-4-carbon", "max", "high"],
] as const) {
  assert.deepEqual(
    resolveGeminiThinkingConfig(model, { reasoningEffort: effort }, 4096),
    { thinkingLevel: level, includeThoughts: true },
    `${model} ${effort}`,
  );
}
assert.deepEqual(findKnownModel("google", "gemini-4-hydrogen"), {
  id: "gemini-4-hydrogen",
  name: "gemini-4-hydrogen",
  context: 1_048_576,
  maxOutput: 65_536,
});
assert.equal(findKnownModel("google_vertex", "gemini-4-hydrogen")?.id, "gemini-4-hydrogen");
assert.equal(
  findKnownModel("google_vertex", "gemini-4-argon")?.id,
  "gemini-4-argon",
  "the rest of Vertex's list stays",
);
// Neon is on the Gemini API and on Vertex (global, us and eu), with Hydrogen's limits.
for (const provider of ["google", "google_vertex"] as const) {
  assert.deepEqual(
    findKnownModel(provider, "gemini-4-neon"),
    { id: "gemini-4-neon", name: "gemini-4-neon", context: 1_048_576, maxOutput: 65_536 },
    `${provider} lists Neon`,
  );
}
for (const provider of ["google", "google_vertex"] as const) {
  assert.deepEqual(findKnownModel(provider, "gemini-helium"), {
    id: "gemini-helium",
    name: "gemini-helium",
    context: 1_048_576,
    maxOutput: 65_536,
  });
  assert.equal(MODEL_LISTS[provider][0]?.id, "gemini-3.8-flash");
}
assert.equal(isGeminiThinkingLevelModel("gemini-helium"), true);
assert.equal(isGeminiThinkingLevelModel("gemini-heliumlike"), false);
assert.equal(isGeminiStrictRequestModel("google/gemini-helium:online"), true);
assert.equal(isGeminiStrictRequestModel("gemini-heliumlike"), false);
// Vertex lists Hydrogen and Neon with the same default level.
assert.equal(
  resolveProviderReasoningEffort({ provider: "google_vertex", model: "gemini-4-neon", reasoningEffort: undefined }),
  "high",
);
assert.equal(
  resolveProviderReasoningEffort({ provider: "google_vertex", model: "gemini-4-hydrogen", reasoningEffort: undefined }),
  "high",
  "Hydrogen on Vertex uses the documented default",
);
assert.equal(isGeminiHydrogenOrNeonModel("google/gemini-4-hydrogen"), true);
assert.equal(isGeminiHydrogenOrNeonModel("gemini-4-hydrogenous"), false);
assert.equal(isGeminiHydrogenOrNeonModel("google/gemini-4-neon"), true);
assert.equal(isGeminiHydrogenOrNeonModel("gemini-4-neonate"), false);
assert.equal(isGeminiHydrogenOrNeonModel("gemini-4-argon"), false);
assert.equal(isGeminiStrictRequestModel("gemini-4-hydrogen"), true);
assert.equal(isGeminiStrictRequestModel("gemini-4-neon"), true);
assert.equal(isGeminiStrictRequestModel("google/gemini-4-neon:online"), true);
assert.deepEqual(
  [
    "gemini-2.0-flash",
    "gemini-2.5-pro",
    "gemini-3",
    "gemini-3.1-pro",
    "gemini-4-argon",
    "gemini-5-pro",
    "gemini-10",
  ].map(isGeminiThinkingLevelModel),
  [false, false, true, true, true, true, true],
  "Gemini 3 and every later generation take thinkingLevel; only 2.x takes thinkingBudget",
);
assert.equal(resolveGoogleFunctionCallingMode("required"), "ANY");
assert.equal(resolveGoogleFunctionCallingMode("auto"), "AUTO");
assert.equal(resolveGoogleFunctionCallingMode(undefined), "AUTO");
const googleRequiredBody: Record<string, unknown> = {
  toolConfig: {
    retrievalConfig: { latitude: 1 },
    functionCallingConfig: { allowedFunctionNames: ["lookup"] },
  },
};
applyGoogleFunctionCallingMode(googleRequiredBody, "required");
assert.deepEqual(googleRequiredBody.toolConfig, {
  retrievalConfig: { latitude: 1 },
  functionCallingConfig: { allowedFunctionNames: ["lookup"], mode: "ANY" },
});

const anthropicAdaptiveRequiredBody: Record<string, unknown> = {
  thinking: { type: "adaptive" },
  tool_choice: { disable_parallel_tool_use: true },
};
assert.equal(
  applyAnthropicToolChoice(anthropicAdaptiveRequiredBody, {
    model: "claude-opus-5",
    toolChoice: "required",
    tools: [testToolDefinition],
  }),
  "applied",
);
assert.deepEqual(anthropicAdaptiveRequiredBody.tool_choice, { disable_parallel_tool_use: true, type: "any" });

const anthropicManualThinkingBody: Record<string, unknown> = { thinking: { type: "enabled", budget_tokens: 2048 } };
assert.equal(
  applyAnthropicToolChoice(anthropicManualThinkingBody, {
    model: "claude-sonnet-4",
    toolChoice: "required",
    tools: [testToolDefinition],
  }),
  "manual-thinking",
);
assert.deepEqual(anthropicManualThinkingBody.tool_choice, { type: "auto" });

const anthropicMythosBody: Record<string, unknown> = { thinking: { type: "adaptive" } };
assert.equal(
  applyAnthropicToolChoice(anthropicMythosBody, {
    model: "claude-mythos-5",
    toolChoice: "required",
    tools: [testToolDefinition],
  }),
  "automatic-only",
);
assert.deepEqual(anthropicMythosBody.tool_choice, { type: "auto" });
const anthropicMythos51Body: Record<string, unknown> = { thinking: { type: "adaptive" } };
assert.equal(
  applyAnthropicToolChoice(anthropicMythos51Body, {
    model: "claude-mythos-5-1",
    toolChoice: "required",
    tools: [testToolDefinition],
  }),
  "automatic-only",
);
assert.deepEqual(anthropicMythos51Body.tool_choice, { type: "auto" });
const anthropicFableBody: Record<string, unknown> = { thinking: { type: "adaptive" } };
assert.equal(
  applyAnthropicToolChoice(anthropicFableBody, {
    model: "claude-fable-5",
    toolChoice: "required",
    tools: [testToolDefinition],
  }),
  "applied",
);
assert.deepEqual(anthropicFableBody.tool_choice, { type: "any" });
const anthropicFable51Body: Record<string, unknown> = { thinking: { type: "adaptive" } };
assert.equal(
  applyAnthropicToolChoice(anthropicFable51Body, {
    model: "claude-fable-5-1",
    toolChoice: "required",
    tools: [testToolDefinition],
  }),
  "automatic-only",
);
assert.deepEqual(anthropicFable51Body.tool_choice, { type: "auto" });
const anthropicAutomaticBody: Record<string, unknown> = {
  tool_choice: { type: "any", disable_parallel_tool_use: true },
};
assert.equal(
  applyAnthropicToolChoice(anthropicAutomaticBody, {
    model: "claude-opus-5",
    toolChoice: "auto",
    tools: [testToolDefinition],
  }),
  "none",
);
assert.deepEqual(anthropicAutomaticBody.tool_choice, { type: "auto", disable_parallel_tool_use: true });
assert.equal(supportsAnthropicThinkingDisable("claude-sonnet-5"), true);
assert.equal(supportsAnthropicThinkingDisable("claude-opus-5"), true);
assert.equal(supportsAnthropicThinkingDisable("claude-fable-5"), false);
assert.equal(isClaudeAdaptiveOnlyNoSamplingModel("claude-opus-5"), true);
assert.equal(isClaudeAdaptiveOnlyNoSamplingModel("claude-fable-5-1"), true);
assert.equal(supportsAnthropicThinkingDisable("claude-fable-5-1"), false);
assert.equal(shouldSuppressUnknownModelParameters("anthropic", "claude-fable-5-1"), false);
const fable51 = findKnownModel("anthropic", "claude-fable-5-1");
assert.equal(fable51?.context, 1_000_000);
assert.equal(fable51?.maxOutput, 128_000);
assert.equal(isClaudeAdaptiveOnlyNoSamplingModel("claude-mythos-5-1"), true);
assert.equal(supportsAnthropicThinkingDisable("claude-mythos-5-1"), false);
assert.equal(shouldSuppressUnknownModelParameters("anthropic", "claude-mythos-5-1"), false);
const mythos51 = findKnownModel("anthropic", "claude-mythos-5-1");
assert.equal(mythos51?.context, 1_000_000);
assert.equal(mythos51?.maxOutput, 128_000);
const opus5 = findKnownModel("anthropic", "claude-opus-5");
assert.equal(opus5?.context, 1_000_000);
assert.equal(opus5?.maxOutput, 128_000);
const subscriptionOpus5 = findKnownModel("claude_subscription", "claude-opus-5");
assert.equal(subscriptionOpus5?.context, 1_000_000);
assert.equal(subscriptionOpus5?.maxOutput, 128_000);
assert.equal(findKnownModel("nanogpt", "deepseek-v4-pro")?.maxOutput, 384_000);
assert.equal(findKnownModel("openrouter", "deepseek/deepseek-v4-flash")?.maxOutput, 384_000);
assert.equal(findKnownModel("openrouter", "xiaomi/mimo-v2.5-pro")?.maxOutput, 128_000);
assert.equal(findKnownModel("custom", "mimo-v2.5-pro")?.context, 1_000_000);
assert.equal(findKnownModel("nanogpt", "glm-5.1")?.maxOutput, 128_000);
assert.equal(findKnownModel("openrouter", "moonshotai/kimi-k2.6")?.maxOutput, 32_768);
assert.equal(findKnownModel("nanogpt", "kimi-k3")?.maxOutput, 131_072);
assert.equal(
  resolveProviderReasoningEffort({
    provider: "anthropic",
    model: "claude-opus-5",
    reasoningEffort: "maximum",
  }),
  "max",
);

// OpenAI Responses always requests a readable reasoning summary when reasoning
// is active. Display/capture flags control what the app does with that summary,
// but must not silently remove it from the provider request.
{
  let responsesReasoningRequestBody: Record<string, unknown> | null = null;
  const responsesReasoningSse = [
    "event: response.reasoning_summary_part.added",
    'data: {"type":"response.reasoning_summary_part.added","part":{"type":"summary_text","text":"Checked the roleplay context."}}',
    "",
    "event: response.output_text.delta",
    'data: {"type":"response.output_text.delta","delta":"Visible reply"}',
    "",
    "event: response.completed",
    'data: {"type":"response.completed","response":{"status":"completed","output":[{"id":"msg_1","type":"message","content":[{"type":"output_text","text":"Visible reply"}]}],"usage":{"input_tokens":12,"output_tokens":7,"total_tokens":19,"output_tokens_details":{"reasoning_tokens":4}}}}',
    "",
    "data: [DONE]",
    "",
  ].join("\n");
  const responsesReasoningServer = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    responsesReasoningRequestBody = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(responsesReasoningSse);
  });
  await new Promise<void>((resolve) => responsesReasoningServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = responsesReasoningServer.address();
    assert.ok(address && typeof address === "object");
    const provider = new OpenAIProvider(
      `http://127.0.0.1:${address.port}/v1`,
      "test",
      undefined,
      undefined,
      undefined,
      "openai",
    );
    let thinking = "";
    assert.equal(
      await collectProviderOutput(provider, {
        model: "gpt-5.6-sol",
        stream: true,
        reasoningEffort: "xhigh",
        excludePastReasoning: false,
        onThinking: (chunk) => {
          thinking += chunk;
        },
      }),
      "Visible reply",
    );
    assert.equal(thinking, "Checked the roleplay context.");
    assert.ok(responsesReasoningRequestBody);
    assert.deepEqual(responsesReasoningRequestBody.reasoning, {
      effort: "xhigh",
      context: "all_turns",
      summary: "auto",
    });
  } finally {
    await new Promise<void>((resolve, reject) =>
      responsesReasoningServer.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

// Opus 5 uses adaptive thinking, output_config.effort, and rejects legacy
// sampling knobs. Capturing Roleplay reasoning must explicitly request the
// summarized display even though thinking itself is on by default.
{
  const anthropicRequestBodies: Array<Record<string, unknown>> = [];
  const anthropicServer = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    anthropicRequestBodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        content: [
          { type: "thinking", thinking: "Summarized Claude reasoning." },
          { type: "text", text: "Claude reply" },
        ],
        stop_reason: "end_turn",
        usage: { input_tokens: 10, output_tokens: 6, cache_read_input_tokens: 500, cache_creation_input_tokens: 100 },
      }),
    );
  });
  await new Promise<void>((resolve) => anthropicServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = anthropicServer.address();
    assert.ok(address && typeof address === "object");
    const provider = new AnthropicProvider(`http://127.0.0.1:${address.port}`, "test");
    let thinking = "";
    assert.equal(
      await collectProviderOutput(provider, {
        model: "claude-opus-5",
        stream: false,
        captureReasoning: true,
        reasoningEffort: "max",
        temperature: 0.7,
        topK: 32,
        onThinking: (chunk) => {
          thinking += chunk;
        },
      }),
      "Claude reply",
    );
    assert.equal(thinking, "Summarized Claude reasoning.");
    assert.deepEqual(
      await collectProviderUsage(provider, { model: "claude-opus-5", stream: false }),
      {
        promptTokens: 10,
        completionTokens: 6,
        totalTokens: 16,
        cachedPromptTokens: 500,
        cacheWritePromptTokens: 100,
        finishReason: "end_turn",
      },
      "Anthropic non-stream usage must preserve prompt-cache counters",
    );

    const streamingAnthropicServer = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(
        [
          'data: {"type":"message_start","message":{"usage":{"input_tokens":0,"output_tokens":0,"cache_read_input_tokens":700,"cache_creation_input_tokens":50}}}',
          'data: {"type":"content_block_start","content_block":{"type":"text"}}',
          'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"Cached stream"}}',
          'data: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":0}}',
          'data: {"type":"message_stop"}',
          "",
        ].join("\n"),
      );
    });
    await new Promise<void>((resolve) => streamingAnthropicServer.listen(0, "127.0.0.1", resolve));
    try {
      const streamingAddress = streamingAnthropicServer.address();
      assert.ok(streamingAddress && typeof streamingAddress === "object");
      assert.deepEqual(
        await collectProviderUsage(new AnthropicProvider(`http://127.0.0.1:${streamingAddress.port}`, "test"), {
          model: "claude-opus-5",
          stream: true,
        }),
        {
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          cachedPromptTokens: 700,
          cacheWritePromptTokens: 50,
          finishReason: "end_turn",
        },
        "Anthropic streamed usage must preserve cache-only prompt counters",
      );
    } finally {
      await new Promise<void>((resolve, reject) =>
        streamingAnthropicServer.close((error) => (error ? reject(error) : resolve())),
      );
    }
    const maxEffortBody = anthropicRequestBodies[0];
    assert.ok(maxEffortBody);
    assert.deepEqual(maxEffortBody.thinking, { type: "adaptive", display: "summarized" });
    assert.deepEqual(maxEffortBody.output_config, { effort: "max" });
    assert.equal("temperature" in maxEffortBody, false);
    assert.equal("top_k" in maxEffortBody, false);
    assert.equal("top_p" in maxEffortBody, false);

    await collectProviderOutput(provider, {
      model: "claude-opus-5",
      stream: false,
      captureReasoning: true,
      reasoningEffort: "none",
      temperature: 0.7,
      topK: 32,
    });
    const disabledBody = anthropicRequestBodies[2];
    assert.ok(disabledBody);
    assert.deepEqual(disabledBody.thinking, { type: "disabled" });
    assert.equal("output_config" in disabledBody, false);
    assert.equal("temperature" in disabledBody, false);
    assert.equal("top_k" in disabledBody, false);
    assert.equal("top_p" in disabledBody, false);

    await collectProviderOutput(provider, {
      model: "claude-fable-5-1",
      stream: false,
      maxTokens: 128_000,
      captureReasoning: true,
      reasoningEffort: "max",
    });
    // .at(-1), not a hardcoded index: two branches each appended a request
    // block here with fixed indices and collided on merge - this request is
    // whatever the block above just sent, i.e. always the newest body.
    const fableMaxOutputBody = anthropicRequestBodies.at(-1);
    assert.ok(fableMaxOutputBody);
    assert.equal(fableMaxOutputBody.max_tokens, 128_000);
  } finally {
    await new Promise<void>((resolve, reject) => anthropicServer.close((error) => (error ? reject(error) : resolve())));
  }
}

{
  let subscriptionOptions: Record<string, unknown> | null = null;
  __setSdkForTesting({
    query: ((args: { options: Record<string, unknown> }) => {
      subscriptionOptions = args.options;
      return (async function* () {
        yield {
          type: "stream_event",
          event: { type: "content_block_delta", delta: { type: "text_delta", text: "Subscription reply" } },
        };
        yield {
          type: "result",
          subtype: "success",
          result: "",
          usage: { input_tokens: 9, output_tokens: 5 },
          modelUsage: { "claude-opus-5": {} },
          fast_mode_state: "off",
        };
      })();
    }) as never,
  });
  try {
    const provider = new ClaudeSubscriptionProvider("", "");
    assert.equal(
      await collectProviderOutput(provider, {
        model: "claude-opus-5",
        stream: true,
        captureReasoning: true,
        reasoningEffort: "xhigh",
      }),
      "Subscription reply",
    );
    assert.ok(subscriptionOptions);
    assert.deepEqual(subscriptionOptions.thinking, { type: "adaptive", display: "summarized" });
    assert.equal(subscriptionOptions.effort, "xhigh");

    assert.equal(
      await collectProviderOutputForMessages(
        provider,
        [
          { role: "system", content: "Keep the caller-owned system prompt." },
          { role: "user", content: "test" },
        ],
        {
          model: "claude-opus-5",
          stream: true,
          customParameters: {
            fallbackModel: "claude-sonnet-4-6",
            maxBudgetUsd: 2,
            tools: { type: "preset", preset: "claude_code" },
            skills: "all",
            maxTurns: 20,
            allowedTools: ["Bash"],
            mcpServers: { unsafe: { command: "/bin/false" } },
            pathToClaudeCodeExecutable: "/bin/false",
            extraArgs: { "dangerously-skip-permissions": null },
            permissionMode: "acceptEdits",
            settingSources: ["user", "project", "local"],
            settings: "/tmp/untrusted-settings.json",
            env: { ENABLE_CLAUDEAI_MCP_SERVERS: "true", UNTRUSTED_VALUE: "present" },
            cwd: "/tmp",
            systemPrompt: { type: "preset", preset: "claude_code" },
          },
        },
      ),
      "Subscription reply",
    );
    assert.ok(subscriptionOptions);
    assert.equal(subscriptionOptions.fallbackModel, "claude-sonnet-4-6");
    assert.equal(subscriptionOptions.maxBudgetUsd, 2);
    assert.deepEqual(subscriptionOptions.tools, []);
    assert.deepEqual(subscriptionOptions.skills, []);
    assert.equal(subscriptionOptions.maxTurns, 1);
    assert.equal("allowedTools" in subscriptionOptions, false);
    assert.equal("mcpServers" in subscriptionOptions, false);
    // A caller-supplied path is dropped; a host Claude Code install may still be chosen by the engine.
    assert.notEqual(subscriptionOptions.pathToClaudeCodeExecutable, "/bin/false");
    assert.equal("extraArgs" in subscriptionOptions, false);
    assert.equal(subscriptionOptions.permissionMode, "bypassPermissions");
    assert.deepEqual(subscriptionOptions.settingSources, []);
    assert.deepEqual(subscriptionOptions.settings, { fastMode: false });
    assert.equal(subscriptionOptions.cwd, undefined);
    assert.equal(subscriptionOptions.systemPrompt, "Keep the caller-owned system prompt.");
    assert.equal((subscriptionOptions.env as Record<string, unknown>).ENABLE_CLAUDEAI_MCP_SERVERS, "false");
    assert.equal("UNTRUSTED_VALUE" in (subscriptionOptions.env as Record<string, unknown>), false);
  } finally {
    __setSdkForTesting(null);
  }
}

let openRouterRequestBody: Record<string, unknown> | null = null;
const openRouterServer = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  openRouterRequestBody = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { content: "reasoned response" }, finish_reason: "stop" }] }));
});
await new Promise<void>((resolve) => openRouterServer.listen(0, "127.0.0.1", resolve));
try {
  const address = openRouterServer.address();
  assert.ok(address && typeof address === "object");
  const provider = createLLMProvider(
    "openrouter",
    `http://127.0.0.1:${address.port}/v1`,
    "test",
    undefined,
    undefined,
    undefined,
    false,
    false,
    JSON.stringify({
      customParameters: {
        connection_only: "inherited",
        nested: { connection: true, shared: "connection" },
      },
    }),
  );
  const resolvedTencentEffort = resolveProviderReasoningEffort({
    provider: "openrouter",
    model: "tencent/hy3:free",
    reasoningEffort: "xhigh",
  });
  assert.equal(resolvedTencentEffort, "high");
  assert.equal(
    await collectProviderOutput(provider, {
      model: "tencent/hy3:free",
      stream: false,
      enableThinking: true,
      reasoningEffort: resolvedTencentEffort,
      customParameters: { awesomesauce: "enabled", nested: { level: 3, shared: "chat" } },
    }),
    "reasoned response",
  );
  const capturedOpenRouterBody = openRouterRequestBody as Record<string, unknown> | null;
  assert.ok(capturedOpenRouterBody);
  assert.deepEqual(capturedOpenRouterBody.reasoning, { effort: "high" });
  assert.equal(capturedOpenRouterBody.connection_only, "inherited");
  assert.equal(capturedOpenRouterBody.awesomesauce, "enabled");
  assert.deepEqual(capturedOpenRouterBody.nested, { connection: true, shared: "chat", level: 3 });

  openRouterRequestBody = null;
  await collectProviderOutput(provider, {
    model: "openai/gpt-5.1",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  const disabledOpenRouterBody = openRouterRequestBody as Record<string, unknown> | null;
  assert.ok(disabledOpenRouterBody);
  assert.deepEqual(disabledOpenRouterBody.reasoning, { effort: "none" });

  openRouterRequestBody = null;
  await collectProviderOutput(provider, {
    model: "google/gemini-3.5-flash",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  const mandatoryOpenRouterBody = openRouterRequestBody as Record<string, unknown> | null;
  assert.ok(mandatoryOpenRouterBody);
  assert.equal(
    "reasoning" in mandatoryOpenRouterBody,
    false,
    "known reasoning-mandatory OpenRouter models must keep their provider default",
  );

  openRouterRequestBody = null;
  await collectProviderOutput(provider, {
    model: "z-ai/glm-5.3-flash",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  const mandatoryGlmOpenRouterBody = openRouterRequestBody as Record<string, unknown>;
  assert.ok(mandatoryGlmOpenRouterBody);
  assert.equal(
    "reasoning" in mandatoryGlmOpenRouterBody,
    false,
    "GLM 5.3 Flash must keep OpenRouter's mandatory reasoning default",
  );

  openRouterRequestBody = null;
  await collectProviderOutput(provider, {
    model: "z-ai/glm-5.3",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  const mandatoryGlm53OpenRouterBody = openRouterRequestBody as Record<string, unknown>;
  assert.ok(mandatoryGlm53OpenRouterBody);
  assert.equal(
    "reasoning" in mandatoryGlm53OpenRouterBody,
    false,
    "GLM 5.3 (non-Flash) must keep OpenRouter's mandatory reasoning default (#5765)",
  );

  openRouterRequestBody = null;
  await collectProviderOutput(provider, {
    model: "z-ai/glm-5.4",
    stream: false,
    reasoningEffort: "none",
    enabledParameters: { reasoningEffort: true },
  });
  const mandatoryGlm54OpenRouterBody = openRouterRequestBody as Record<string, unknown>;
  assert.ok(mandatoryGlm54OpenRouterBody);
  assert.equal(
    "reasoning" in mandatoryGlm54OpenRouterBody,
    false,
    "GLM 5.4 must keep OpenRouter's mandatory reasoning default",
  );
} finally {
  await new Promise<void>((resolve, reject) => openRouterServer.close((error) => (error ? reject(error) : resolve())));
}

const strictSchemaFormat = {
  type: "json_schema" as const,
  name: "provider_contract",
  strict: true,
  schema: {
    type: "object",
    properties: { value: { type: "string" } },
    required: ["value"],
    additionalProperties: false,
  },
};
assert.deepEqual(normalizeOpenAIChatCompletionsResponseFormat(strictSchemaFormat), {
  type: "json_schema",
  json_schema: {
    name: "provider_contract",
    schema: strictSchemaFormat.schema,
    strict: true,
  },
});
assert.deepEqual(normalizeOpenAIChatCompletionsResponseFormat({ type: "json_object" }), {
  type: "json_object",
});
assert.equal(normalizeOpenAIChatCompletionsResponseFormat(undefined), undefined);
const nestedStrictSchemaFormat = {
  type: "json_schema" as const,
  json_schema: {
    name: "nested_provider_contract",
    schema: strictSchemaFormat.schema,
    strict: true,
  },
};
assert.equal(normalizeOpenAIChatCompletionsResponseFormat(nestedStrictSchemaFormat), nestedStrictSchemaFormat);
const glm52 = findKnownModel("custom", "glm-5.2");
assert.equal(glm52?.context, 1_000_000);
assert.equal(glm52?.maxOutput, 128_000);
assert.equal(
  shouldSuppressUnknownModelParameters("custom", "user-defined-model"),
  false,
  "Custom OAI-compatible endpoints must honor the user's parameter switches for unlisted models",
);
assert.equal(
  shouldSuppressUnknownModelParameters("openai", "user-defined-model"),
  true,
  "Provider catalogs should keep their existing unknown-model compatibility guard",
);
assert.equal(isNativeGlmEndpoint("https://api.z.ai/api/paas/v4/"), true);
assert.equal(isNativeGlmEndpoint("https://example.com/v1"), false);

const glm52HighBody: Record<string, unknown> = {};
assert.equal(
  applyGlmThinkingParameters(glm52HighBody, {
    model: "glm-5.2",
    baseUrl: "https://api.z.ai/api/paas/v4/",
    providerKind: "custom",
    enableThinking: true,
    reasoningEffort: "high",
  }),
  true,
);
assert.deepEqual(glm52HighBody.thinking, { type: "enabled" });
assert.equal(glm52HighBody.reasoning_effort, "high");
assert.equal("enable_thinking" in glm52HighBody, false);

const glm52MaxBody: Record<string, unknown> = {};
applyGlmThinkingParameters(glm52MaxBody, {
  model: "glm-5.2",
  baseUrl: "https://api.z.ai/api/paas/v4/",
  providerKind: "custom",
  reasoningEffort: "xhigh",
});
assert.deepEqual(glm52MaxBody, { thinking: { type: "enabled" }, reasoning_effort: "max" });

const glm52DisabledBody: Record<string, unknown> = {};
applyGlmThinkingParameters(glm52DisabledBody, {
  model: "glm-5.2",
  baseUrl: "https://api.z.ai/api/paas/v4/",
  providerKind: "custom",
  enableThinking: false,
  reasoningEffort: "none",
});
assert.deepEqual(glm52DisabledBody, { thinking: { type: "disabled" } });

// Z.AI's own API has no enable_thinking: GLM 4.5 to 5.1 switch thinking with thinking.type and take no effort, and
// GLM older than 4.5 cannot think, so they get no thinking field. https://docs.z.ai/api-reference/llm/chat-completion
for (const [model, enableThinking, expected] of [
  ["glm-4.7", true, { thinking: { type: "enabled" } }],
  ["glm-4.5-air", false, { thinking: { type: "disabled" } }],
  ["glm-5.1", true, { thinking: { type: "enabled" } }],
  ["glm-4-32b-0414-128k", true, {}],
] as const) {
  const body: Record<string, unknown> = {};
  applyGlmThinkingParameters(body, {
    model,
    baseUrl: "https://api.z.ai/api/paas/v4",
    providerKind: "zai",
    enableThinking,
    reasoningEffort: enableThinking ? "high" : "none",
  });
  assert.deepEqual(body, expected, `native Z.AI thinking for ${model}`);
}

assert.equal(isGlm53MandatoryReasoningModel("z-ai/glm-5.3-flash"), true);
assert.equal(isGlm53MandatoryReasoningModel("z-ai/glm-5.3-flash:free"), true);
assert.equal(isGlm53MandatoryReasoningModel("z-ai/glm-5.3"), true);
assert.equal(isGlm53MandatoryReasoningModel("glm-5.3:free"), true);
assert.equal(isGlm53MandatoryReasoningModel("GLM-5.3"), true);
assert.equal(isGlm53MandatoryReasoningModel("z-ai/glm-5.2"), false);
assert.equal(isGlm53MandatoryReasoningModel("glm-5.30"), false);
assert.equal(glm53ReasoningEffort(undefined), null);
assert.equal(glm53ReasoningEffort("none"), "low");
assert.equal(glm53ReasoningEffort("minimal"), "low");
assert.equal(glm53ReasoningEffort("low"), "low");
assert.equal(glm53ReasoningEffort("medium"), "high");
assert.equal(glm53ReasoningEffort("high"), "high");
assert.equal(glm53ReasoningEffort("xhigh"), "max");
assert.equal(glm53ReasoningEffort("max"), "max");
assert.equal(glm53CustomGatewayReasoningEffort("z-ai/glm-5.3", "https://gateway.example.com/v1", "none"), "low");
assert.equal(glm53CustomGatewayReasoningEffort("glm-5.3", "https://gateway.example.com/v1", "low"), "low");
assert.equal(glm53CustomGatewayReasoningEffort("glm-5.3", "https://gateway.example.com/v1", "medium"), "high");
assert.equal(glm53CustomGatewayReasoningEffort("glm-5.3", "https://gateway.example.com/v1", "high"), "high");
assert.equal(glm53CustomGatewayReasoningEffort("glm-5.3", "https://gateway.example.com/v1", "max"), "max");
assert.equal(
  glm53CustomGatewayReasoningEffort("glm-5.3", "https://gateway.example.com/v1", undefined),
  null,
  "no configured effort stays omitted on remote custom gateways",
);
assert.equal(
  glm53CustomGatewayReasoningEffort("z-ai/glm-5.3", "http://127.0.0.1:8080/v1", "none"),
  null,
  "local inference hosts keep the explicit disable for GLM 5.3",
);
assert.equal(glm53CustomGatewayReasoningEffort("z-ai/glm-5.3", "http://192.168.1.20:11434/v1", "none"), null);
assert.equal(glm53CustomGatewayReasoningEffort("some-model", "https://gateway.example.com/v1", "none"), null);
assert.equal(glm53CustomGatewayReasoningEffort("z-ai/glm-5.2", "https://gateway.example.com/v1", "none"), null);

// Native Z.AI provider (#5963): the shared resolver promotes a Maximum preset
// to "max" for GLM 5.2 / 5.3 instead of lowering it to "high" on the way to
// glm53ReasoningEffort. GLM 5.3 and 5.4 take low, high and max on every service,
// so a Custom connection sends max too.
assert.equal(resolveProviderReasoningEffort({ provider: "zai", model: "glm-5.3", reasoningEffort: "maximum" }), "max");
assert.equal(
  resolveProviderReasoningEffort({ provider: "zai", model: "glm-5.3-flash", reasoningEffort: "maximum" }),
  "max",
);
assert.equal(resolveProviderReasoningEffort({ provider: "zai", model: "glm-5.2", reasoningEffort: "maximum" }), "max");
assert.equal(resolveProviderReasoningEffort({ provider: "zai", model: "glm-5.1", reasoningEffort: "maximum" }), "high");
assert.equal(resolveProviderReasoningEffort({ provider: "zai", model: "glm-5.3", reasoningEffort: "high" }), "high");
assert.equal(resolveProviderReasoningEffort({ provider: "zai", model: "glm-5.3", reasoningEffort: "low" }), "low");
assert.equal(resolveProviderReasoningEffort({ provider: "zai", model: "glm-5.3", reasoningEffort: undefined }), null);
assert.equal(
  resolveProviderReasoningEffort({ provider: "custom", model: "glm-5.3", reasoningEffort: "maximum" }),
  "max",
  "a Custom connection to GLM 5.3 reaches its highest level",
);
assert.equal(findKnownModel("zai", "glm-5.3")?.context, 1000000);
assert.equal(findKnownModel("zai", "glm-5.3-flash")?.maxOutput, 128000);

const zaiGlm53MaxBody: Record<string, unknown> = {};
applyGlmThinkingParameters(zaiGlm53MaxBody, {
  model: "glm-5.3",
  baseUrl: "https://api.z.ai/api/paas/v4",
  providerKind: "zai",
  reasoningEffort: "max",
});
assert.deepEqual(zaiGlm53MaxBody, { thinking: { type: "enabled" }, reasoning_effort: "max" });

const zaiGlm53DefaultBody: Record<string, unknown> = {};
applyGlmThinkingParameters(zaiGlm53DefaultBody, {
  model: "glm-5.3-flash",
  baseUrl: "https://api.z.ai/api/paas/v4",
  providerKind: "zai",
  reasoningEffort: undefined,
});
assert.deepEqual(
  zaiGlm53DefaultBody,
  { thinking: { type: "enabled" } },
  "no configured effort leaves Z.AI's own default (max) in place",
);

// GLM 5.4 (#9700) gets the GLM 5.3 rules: Z.AI's Coding Plan turns a thinking disable into low effort and an unknown
// effort such as "none" into max, so Off sends low and every level maps onto low, high or max.
// https://docs.z.ai/devpack/latest-model
assert.equal(findKnownModel("zai", "glm-5.4")?.context, 1_000_000);
assert.equal(findKnownModel("zai", "glm-5.4")?.maxOutput, 131_072);
// The pay-as-you-go address serves GLM-5.4 since December 2026, so switching a connection to Z.AI fills it in.
// https://docs.z.ai/guides/llm/glm-5.4
assert.equal(MODEL_LISTS.zai[0]?.id, "glm-5.4");
for (const model of ["glm-5.4", "z-ai/glm-5.4", "zai-org/glm-5.4", "glm-5.4:thinking"]) {
  assert.equal(isGlm53MandatoryReasoningModel(model), true, model);
}
assert.equal(isGlm53MandatoryReasoningModel("glm-5.40"), false);
for (const [stored, expected] of [
  [null, "low"],
  ["low", "low"],
  ["medium", "high"],
  ["high", "high"],
  ["xhigh", "max"],
  ["maximum", "max"],
] as const) {
  const reasoningEffort = resolveProviderReasoningEffort({
    provider: "zai",
    model: "glm-5.4",
    reasoningEffort: stored,
  });
  assert.equal(reasoningEffort, expected, `Z.AI GLM 5.4 ${stored} resolves to ${expected}`);
  const body: Record<string, unknown> = {};
  applyGlmThinkingParameters(body, {
    model: "glm-5.4",
    baseUrl: "https://api.z.ai/api/coding/paas/v4",
    providerKind: "zai",
    reasoningEffort,
  });
  assert.deepEqual(body, { thinking: { type: "enabled" }, reasoning_effort: expected }, `Z.AI GLM 5.4 ${stored}`);
}
assert.equal(
  resolveProviderReasoningEffort({ provider: "nanogpt", model: "zai-org/glm-5.4", reasoningEffort: null }),
  "low",
);
assert.equal(glm53CustomGatewayReasoningEffort("glm-5.4", "https://gateway.example.com/v1", "none"), "low");

// An empty reply says what the provider reported (#5963).
assert.equal(
  describeEmptyModelResponse({
    finishReason: "length",
    usage: { completionTokens: 8192, completionReasoningTokens: 8190 },
    maxTokens: 8192,
    hadThinking: true,
  }),
  "The model used its whole output budget (8192 of 8192 output tokens, 8190 of them reasoning) before writing any visible text. Raise Max tokens or lower Reasoning effort, then try again.",
);
assert.equal(
  describeEmptyModelResponse({ finishReason: "length", hadThinking: false }),
  "The model used its whole output budget before writing any visible text. Raise Max tokens or lower Reasoning effort, then try again.",
  "finish_reason alone is enough to name the cap",
);
assert.equal(
  describeEmptyModelResponse({
    finishReason: "stop",
    usage: { completionTokens: 4096, completionReasoningTokens: 4000 },
    maxTokens: 4096,
    hadThinking: true,
  }),
  "The model used its whole output budget (4096 of 4096 output tokens, 4000 of them reasoning) before writing any visible text. Raise Max tokens or lower Reasoning effort, then try again.",
  "completion at the cap with hidden thinking is the cap even when finish says stop",
);
assert.equal(
  describeEmptyModelResponse({ finishReason: "sensitive", hadThinking: true }),
  'The provider stopped the reply for content policy (finish reason "sensitive") and returned no text.',
);
assert.equal(
  describeEmptyModelResponse({
    finishReason: "stop",
    usage: { completionTokens: 700, completionReasoningTokens: 700 },
    maxTokens: 8192,
    hadThinking: true,
  }),
  'The model finished reasoning (700 reasoning tokens, finish reason "stop") but returned no visible text. No output-limit exhaustion was reported. Retry, and inspect the debug response if this repeats; changing the thinking display does not change the model request.',
);
assert.equal(
  describeEmptyModelResponse({ finishReason: "stop", hadThinking: false }),
  'The AI returned an empty response (finish reason "stop"). Try sending your message again.',
);
assert.equal(describeEmptyModelResponse({ hadThinking: false }), GENERIC_EMPTY_RESPONSE_MESSAGE);
for (const finishReason of ["sensitive", "model_context_window_exceeded"]) {
  assert.equal(
    describeEmptyModelResponse({ finishReason, hadThinking: true, usage: { completionTokens: 16 }, maxTokens: 16 }),
    describeEmptyModelResponse({ finishReason, hadThinking: false }),
    "explicit provider stop reasons take priority over token-budget inference",
  );
}
// The quoted budget is the one the provider sent: the route's number capped by the
// connection override, as BaseLLMProvider.applyMaxTokensCap does on the way out.
// Override 16, route 4096, wire max_tokens=16, message said "16 of 4096".
assert.equal(sentOutputBudget(4096, 16), 16);
assert.equal(sentOutputBudget(4096, null), 4096);
assert.equal(sentOutputBudget(4096, 0), 4096, "a zero override is no override");
assert.equal(sentOutputBudget(undefined, 16), undefined, "no route budget stays unknown");
assert.equal(
  describeEmptyModelResponse({
    finishReason: "length",
    usage: { completionTokens: 16, completionReasoningTokens: 16 },
    maxTokens: sentOutputBudget(4096, 16),
    hadThinking: true,
  }),
  "The model used its whole output budget (16 of 16 output tokens, 16 of them reasoning) before writing any visible text. Raise Max tokens or lower Reasoning effort, then try again.",
);

const nanogptMandatoryGlmBody: Record<string, unknown> = {};
applyGlmThinkingParameters(nanogptMandatoryGlmBody, {
  model: "glm-5.3-flash",
  baseUrl: "https://nano-gpt.com/api/v1",
  providerKind: "nanogpt",
  reasoningEffort: "none",
});
assert.deepEqual(
  nanogptMandatoryGlmBody,
  { enable_thinking: true, reasoning_effort: "low" },
  "NanoGPT mandatory-reasoning GLM models must not receive a disable request",
);

const nativeGlm53DisabledBody: Record<string, unknown> = {};
applyGlmThinkingParameters(nativeGlm53DisabledBody, {
  model: "glm-5.3-flash",
  baseUrl: "https://api.z.ai/api/paas/v4/",
  providerKind: "custom",
  reasoningEffort: "none",
});
assert.deepEqual(
  nativeGlm53DisabledBody,
  { thinking: { type: "enabled" }, reasoning_effort: "low" },
  "Native Z.AI GLM 5.3 cannot disable thinking; reasoning off becomes the lightest accepted level (#5765)",
);

const nativeGlm53DefaultBody: Record<string, unknown> = {};
applyGlmThinkingParameters(nativeGlm53DefaultBody, {
  model: "glm-5.3",
  baseUrl: "https://api.z.ai/api/paas/v4/",
  providerKind: "custom",
});
assert.deepEqual(
  nativeGlm53DefaultBody,
  { thinking: { type: "enabled" } },
  "Native Z.AI GLM 5.3 with no effort configured leaves the provider default in place",
);

const nativeGlm53MediumBody: Record<string, unknown> = {};
applyGlmThinkingParameters(nativeGlm53MediumBody, {
  model: "glm-5.3",
  baseUrl: "https://api.z.ai/api/paas/v4/",
  providerKind: "custom",
  reasoningEffort: "medium",
});
assert.deepEqual(
  nativeGlm53MediumBody,
  { thinking: { type: "enabled" }, reasoning_effort: "high" },
  "Native Z.AI GLM 5.3 only accepts low/high/max",
);

const nanogptGlm53Body: Record<string, unknown> = {};
applyGlmThinkingParameters(nanogptGlm53Body, {
  model: "z-ai/glm-5.3",
  baseUrl: "https://nano-gpt.com/api/v1",
  providerKind: "nanogpt",
  reasoningEffort: "none",
});
assert.deepEqual(
  nanogptGlm53Body,
  { enable_thinking: true, reasoning_effort: "low" },
  "NanoGPT GLM 5.3 (non-Flash) must not receive a disable request either (#5765)",
);

const legacyGlmBody: Record<string, unknown> = {};
applyGlmThinkingParameters(legacyGlmBody, {
  model: "glm-5",
  baseUrl: "https://api.z.ai/api/paas/v4/",
  providerKind: "custom",
  reasoningEffort: "high",
});
// Z.AI documents thinking.type, not enable_thinking, for every thinking GLM on its own API.
assert.deepEqual(legacyGlmBody, { thinking: { type: "enabled" } });

const unrelatedCustomBody: Record<string, unknown> = {};
assert.equal(
  applyGlmThinkingParameters(unrelatedCustomBody, {
    model: "glm-5.2",
    baseUrl: "https://example.com/v1",
    providerKind: "custom",
    reasoningEffort: "high",
  }),
  false,
);
assert.deepEqual(unrelatedCustomBody, {});

const attributedHeaders = requestHeadersWithOpenRouterAttribution("https://openrouter.ai/api/v1/models", {
  Authorization: "Bearer test",
});
assert.equal(attributedHeaders?.get("authorization"), "Bearer test");
assert.equal(attributedHeaders?.get("HTTP-Referer"), OPENROUTER_APP_REFERER);
assert.equal(attributedHeaders?.get("X-OpenRouter-Title"), OPENROUTER_APP_TITLE);
assert.equal(attributedHeaders?.get("X-OpenRouter-Categories"), OPENROUTER_APP_CATEGORIES);
const unrelatedHeaders = requestHeadersWithOpenRouterAttribution("https://api.openai.com/v1/models", {
  Authorization: "Bearer test",
});
assert.equal(unrelatedHeaders?.get("HTTP-Referer"), null);
assert.equal(unrelatedHeaders?.get("X-OpenRouter-Title"), null);
assert.equal(unrelatedHeaders?.get("X-OpenRouter-Categories"), null);
assert.equal(isOpenRouterApiUrl("https://openrouter.ai/api/v1"), true);
assert.equal(isOpenRouterApiUrl("https://api.openrouter.ai/v1"), true);
assert.equal(isOpenRouterApiUrl("https://openrouter.ai.example.com/v1"), false);
assert.equal(isOpenRouterApiUrl("not a URL"), false);
assert.equal(
  resolveMainGenerationToolChoice({ chatMetadata: { forceToolCall: true }, enableChatTools: true, round: 0 }),
  "required",
);
assert.equal(
  resolveMainGenerationToolChoice({ chatMetadata: { forceToolCall: "true" }, enableChatTools: true, round: 0 }),
  "required",
);
assert.equal(
  resolveMainGenerationToolChoice({ chatMetadata: { forceToolCall: true }, enableChatTools: true, round: 1 }),
  "auto",
);
assert.equal(
  resolveMainGenerationToolChoice({ chatMetadata: { forceToolCall: false }, enableChatTools: true, round: 0 }),
  "auto",
);
// Force To Call is a Function Calling panel setting and the panel hides it while tool use is
// off, so a chat can hold one the user cannot see or clear. It must not reach a tool the
// engine attached on its own.
assert.equal(
  resolveMainGenerationToolChoice({ chatMetadata: { forceToolCall: true }, enableChatTools: false, round: 0 }),
  "auto",
);
assert.equal(normalizeCohereOpenAIBaseUrl("https://api.cohere.com"), "https://api.cohere.ai/compatibility/v1");
assert.equal(normalizeCohereOpenAIBaseUrl("https://api.cohere.ai/"), "https://api.cohere.ai/compatibility/v1");
assert.equal(normalizeCohereOpenAIBaseUrl("https://api.cohere.com/v1"), "https://api.cohere.ai/compatibility/v1");
assert.equal(normalizeCohereOpenAIBaseUrl("https://api.cohere.ai/v2"), "https://api.cohere.ai/compatibility/v1");
assert.equal(normalizeCohereOpenAIBaseUrl("https://example.com/v1/"), "https://example.com/v1");

const fallbackConnection: FallbackConnection = {
  id: "fallback-connection",
  name: "Fallback",
  provider: "custom",
  baseUrl: "https://fallback.example/v1",
  apiKey: "test",
  model: "fallback-model",
  defaultParameters: JSON.stringify({
    temperature: 0.35,
    maxTokens: 512,
    customParameters: {
      fallback_only: "inherited",
      nested: { fallback: true, shared: "fallback" },
    },
  }),
};

const fallbackReasoningMessages: ChatMessage[] = [
  { role: "user", content: "Continue." },
  {
    role: "assistant",
    content: "",
    providerMetadata: { reasoning_content: "Fallback reasoning prefix", partial: true },
  },
];
const unsupportedPrimary = new RegressionProvider([], new Error("primary unavailable"));
const supportedReasoningFallback = new RegressionProvider(["fallback response"]);
assert.equal(
  await collectProviderOutputForMessages(
    new ConnectionFallbackProvider(
      unsupportedPrimary,
      supportedReasoningFallback,
      fallbackConnection,
      "main",
      undefined,
      undefined,
      undefined,
      false,
      true,
    ),
    fallbackReasoningMessages,
    { model: "primary-model" },
  ),
  "fallback response",
);
assert.deepEqual(unsupportedPrimary.lastMessages, [{ role: "user", content: "Continue." }]);
assert.deepEqual(supportedReasoningFallback.lastMessages, fallbackReasoningMessages);

const supportedReasoningPrimary = new RegressionProvider([], new Error("primary unavailable"));
const unsupportedFallback = new RegressionProvider(["fallback response"]);
await collectProviderOutputForMessages(
  new ConnectionFallbackProvider(
    supportedReasoningPrimary,
    unsupportedFallback,
    fallbackConnection,
    "main",
    undefined,
    undefined,
    undefined,
    true,
    false,
  ),
  fallbackReasoningMessages,
  { model: "primary-model" },
);
assert.deepEqual(supportedReasoningPrimary.lastMessages, fallbackReasoningMessages);
assert.deepEqual(unsupportedFallback.lastMessages, [{ role: "user", content: "Continue." }]);

resetConnectionAdmissionForTests();
const foregroundStartedAt = Date.now();
const releaseForeground = beginForegroundConnection("connection-1");
assert.equal(tryBackgroundConnection("connection-1", new Date()).acquired, false);
releaseForeground();
assert.equal(
  tryBackgroundConnection("connection-1", new Date(foregroundStartedAt + BACKGROUND_CONNECTION_IDLE_MS - 5_000))
    .acquired,
  false,
);
const admitted = tryBackgroundConnection(
  "connection-1",
  new Date(foregroundStartedAt + BACKGROUND_CONNECTION_IDLE_MS + 5_000),
);
assert.equal(admitted.acquired, true);
if (admitted.acquired) admitted.release();

resetConnectionAdmissionForTests();
const duplicateRelease = tryBackgroundConnection("duplicate-release-connection", new Date());
assert.equal(duplicateRelease.acquired, true);
if (duplicateRelease.acquired) {
  duplicateRelease.release("failed");
  duplicateRelease.release("failed");
}
await assert.rejects(
  withConnectionAdmission("duplicate-release-connection", { kind: "background" }, async () => {
    throw new Error("second provider failure");
  }),
  /second provider failure/u,
);
const beforeThreshold = tryBackgroundConnection("duplicate-release-connection", new Date());
assert.equal(beforeThreshold.acquired, true, "Releasing one attempt twice must record only one provider failure");
if (beforeThreshold.acquired) beforeThreshold.release("completed");

resetConnectionAdmissionForTests();
const recordBackgroundFailures = async (connectionId: string) => {
  for (let attempt = 0; attempt < BACKGROUND_CONNECTION_FAILURE_THRESHOLD; attempt += 1) {
    await assert.rejects(
      withConnectionAdmission(connectionId, { kind: "background" }, async () => {
        throw new Error("provider unavailable");
      }),
      /provider unavailable/u,
    );
  }
};
await recordBackgroundFailures("failing-background-connection");
assert.equal(
  tryBackgroundConnection("failing-background-connection", new Date()).acquired,
  false,
  "Repeated automatic provider failures must quarantine the connection",
);
const foregroundResult = await withConnectionAdmission(
  "failing-background-connection",
  { kind: "foreground" },
  async () => "foreground-ok",
);
assert.equal(foregroundResult, "foreground-ok", "Background quarantine must not reject foreground chats");
const admittedAfterForegroundRecovery = tryBackgroundConnection(
  "failing-background-connection",
  new Date(Date.now() + BACKGROUND_CONNECTION_IDLE_MS + 1),
);
assert.equal(
  admittedAfterForegroundRecovery.acquired,
  true,
  "A successful foreground chat must clear the longer background quarantine",
);
if (admittedAfterForegroundRecovery.acquired) admittedAfterForegroundRecovery.release("completed");

resetConnectionAdmissionForTests();
await recordBackgroundFailures("failing-background-connection");
const recoveredAdmission = tryBackgroundConnection(
  "failing-background-connection",
  new Date(Date.now() + BACKGROUND_CONNECTION_FAILURE_COOLDOWN_MS + 1),
);
assert.equal(recoveredAdmission.acquired, true, "The automatic connection must be probed again after its cooldown");
if (recoveredAdmission.acquired) recoveredAdmission.release("completed");

resetConnectionAdmissionForTests();
let releasePrimaryCall!: () => void;
const primaryCallHeld = new Promise<void>((resolve) => {
  releasePrimaryCall = resolve;
});
class HeldProvider extends BaseLLMProvider {
  started!: () => void;
  readonly startedPromise = new Promise<void>((resolve) => {
    this.started = resolve;
  });

  constructor(
    private readonly held: Promise<void>,
    private readonly failure?: Error,
  ) {
    super("", "");
  }

  async *chat(): AsyncGenerator<string, LLMUsage | void, unknown> {
    this.started();
    await this.held;
    if (this.failure) throw this.failure;
    yield "held response";
  }
}
const heldPrimary = new HeldProvider(primaryCallHeld, new Error("primary unavailable"));
const admittedPrimary = withConnectionAdmissionProvider(heldPrimary, "primary-connection");
const primaryRun = collectProviderOutput(admittedPrimary, { model: "primary-model" });
await heldPrimary.startedPromise;
assert.equal(tryBackgroundConnection("primary-connection", new Date()).acquired, false);
const unrelatedFallbackAdmission = tryBackgroundConnection("fallback-connection", new Date());
assert.equal(unrelatedFallbackAdmission.acquired, true, "primary work must not occupy the fallback connection");
if (unrelatedFallbackAdmission.acquired) unrelatedFallbackAdmission.release();
releasePrimaryCall();
await assert.rejects(primaryRun, /primary unavailable/);
const releasedPrimaryAdmission = tryBackgroundConnection(
  "primary-connection",
  new Date(Date.now() + BACKGROUND_CONNECTION_IDLE_MS),
);
assert.equal(releasedPrimaryAdmission.acquired, true, "a failed primary call must release its foreground slot");
if (releasedPrimaryAdmission.acquired) releasedPrimaryAdmission.release();

let releaseFallbackCall!: () => void;
const fallbackCallHeld = new Promise<void>((resolve) => {
  releaseFallbackCall = resolve;
});
const heldFallback = new HeldProvider(fallbackCallHeld);
const admittedFallback = withConnectionAdmissionProvider(heldFallback, "fallback-connection");
const fallbackRun = collectProviderOutput(admittedFallback, { model: "fallback-model" });
await heldFallback.startedPromise;
assert.equal(tryBackgroundConnection("fallback-connection", new Date()).acquired, false);
const unrelatedPrimaryAdmission = tryBackgroundConnection("other-primary-connection", new Date());
assert.equal(unrelatedPrimaryAdmission.acquired, true, "fallback work must not occupy a primary connection");
if (unrelatedPrimaryAdmission.acquired) unrelatedPrimaryAdmission.release();
releaseFallbackCall();
assert.equal(await fallbackRun, "held response");
const releasedFallbackAdmission = tryBackgroundConnection(
  "fallback-connection",
  new Date(Date.now() + BACKGROUND_CONNECTION_IDLE_MS),
);
assert.equal(releasedFallbackAdmission.acquired, true, "a completed call must release its foreground slot");
if (releasedFallbackAdmission.acquired) releasedFallbackAdmission.release();

// A consumer that stops reading mid-stream must not strand the primary connection's
// foreground slot: the fallback provider drains the primary manually, so an early return
// has to be forwarded explicitly or background work is locked out until a restart.
resetConnectionAdmissionForTests();
class EndlessProvider extends BaseLLMProvider {
  constructor() {
    super("", "");
  }

  async *chat(): AsyncGenerator<string, LLMUsage | void, unknown> {
    while (true) yield "chunk";
  }
}
const abandonedProvider = new ConnectionFallbackProvider(
  withConnectionAdmissionProvider(new EndlessProvider(), "abandoned-connection"),
  new RegressionProvider(["unused fallback"]),
  fallbackConnection,
  "main",
);
const abandonedStream = abandonedProvider.chat([{ role: "user", content: "hi" }], { model: "abandoned-model" });
assert.equal((await abandonedStream.next()).value, "chunk");
await abandonedStream.return(undefined);
assert.equal(
  tryBackgroundConnection("abandoned-connection", new Date(Date.now() + BACKGROUND_CONNECTION_IDLE_MS)).acquired,
  true,
  "abandoning the stream must release the primary connection's foreground slot",
);

// A background claim hook books one scheduled attempt against a quota. Falling back is a retry
// of that same attempt on another connection, so the hook must not run a second time.
resetConnectionAdmissionForTests();
let claimCount = 0;
let fellBackToSecondConnection = false;
const claimingMode: ConnectionAdmissionMode = {
  kind: "background",
  beforeAttempt: () => {
    claimCount += 1;
    return () => undefined;
  },
};
const doubleClaimProvider = withConnectionFallbackProvider({
  primary: new RegressionProvider([], new Error("primary unavailable")),
  primaryConnectionId: "claim-primary",
  fallbackConnection,
  fallbackBaseUrl: "https://fallback.example",
  category: "main",
  onFallback: async () => {
    fellBackToSecondConnection = true;
  },
  admissionMode: claimingMode,
});
await collectProviderOutput(doubleClaimProvider, { model: "claim-model" }).catch(() => undefined);
assert.equal(claimCount, 1, "falling back must not book a second background claim");
// `claimCount === 1` also holds when the fallback is never wired and the primary simply throws,
// so pin the retry path itself. The fallback here points at an unreachable host, so its own
// request failing is expected — reaching it at all is what this proves.
assert.equal(
  fellBackToSecondConnection,
  true,
  "the claim assertion is only meaningful if the fallback connection was actually reached",
);

// One logical attempt spans the primary and its fallback, so its outcome must be reported once,
// after the chain settles — a successful fallback is a completed attempt, not a failed one.
for (const [label, fallbackProvider, expected] of [
  ["successful fallback", new RegressionProvider(["fallback response"]), "completed"],
  ["total failure", new RegressionProvider([], new Error("fallback unavailable")), "failed"],
] as const) {
  resetConnectionAdmissionForTests();
  const outcomes: string[] = [];
  let bookings = 0;
  const split = splitConnectionAttemptAcrossFallback({
    kind: "background",
    beforeAttempt: () => {
      bookings += 1;
      return (outcome) => {
        outcomes.push(outcome);
      };
    },
  });
  const chained = new ConnectionFallbackProvider(
    withConnectionAdmissionProvider(
      new RegressionProvider([], new Error("primary unavailable")),
      "chain-primary",
      split.primaryMode,
    ),
    withConnectionAdmissionProvider(fallbackProvider, "chain-fallback", split.fallbackMode),
    fallbackConnection,
    "main",
    async () => undefined,
    split.settle,
  );
  await collectProviderOutput(chained, { model: "chain-model" }).catch(() => undefined);
  assert.equal(bookings, 1, `${label}: the logical attempt must be booked exactly once`);
  assert.deepEqual(outcomes, [expected], `${label}: the attempt must be finalized once as ${expected}`);
}

// A booking that finishes after the chain settled (the fallback took over while the primary was still booking) is
// closed out with the chain's outcome as it arrives, once.
{
  const lateOutcomes: string[] = [];
  let finishBooking: () => void = () => undefined;
  const split = splitConnectionAttemptAcrossFallback({
    kind: "background",
    beforeAttempt: () =>
      new Promise((resolve) => {
        finishBooking = () => resolve((outcome) => void lateOutcomes.push(outcome));
      }),
  });
  if (split.primaryMode.kind !== "background") throw new Error("split keeps the background mode");
  const booking = split.primaryMode.beforeAttempt!();
  await split.settle("completed");
  await split.settle("failed");
  assert.deepEqual(lateOutcomes, [], "nothing to finalize before the booking exists");
  finishBooking();
  await booking;
  assert.deepEqual(lateOutcomes, ["completed"], "the late booking is finalized once with the settled outcome");
  // The same provider used again: its next call books afresh and records its own outcome.
  const next = split.primaryMode.beforeAttempt!();
  finishBooking();
  await next;
  assert.deepEqual(lateOutcomes, ["completed"], "a new booking does not inherit the last call's outcome");
  await split.settle("failed");
  assert.deepEqual(lateOutcomes, ["completed", "failed"], "the second call records its own outcome");
}

// A consumer that walks away after reading usable tokens still got what the attempt was for, so
// closing the stream early must settle it completed rather than failed.
{
  resetConnectionAdmissionForTests();
  const earlyCloseOutcomes: string[] = [];
  const split = splitConnectionAttemptAcrossFallback({
    kind: "background",
    beforeAttempt: () => (outcome) => {
      earlyCloseOutcomes.push(outcome);
    },
  });
  const earlyCloseChain = new ConnectionFallbackProvider(
    withConnectionAdmissionProvider(
      new RegressionProvider(["first useful chunk", "second chunk"]),
      "early-close-primary",
      split.primaryMode,
    ),
    new RegressionProvider(["unused fallback"]),
    fallbackConnection,
    "main",
    async () => undefined,
    split.settle,
  );
  const earlyCloseStream = earlyCloseChain.chat([{ role: "user", content: "hi" }], { model: "early-close" });
  assert.equal((await earlyCloseStream.next()).value, "first useful chunk");
  await earlyCloseStream.return(undefined);
  assert.deepEqual(
    earlyCloseOutcomes,
    ["completed"],
    "a stream closed after delivering usable output must settle the attempt completed",
  );
  assert.equal(
    tryBackgroundConnection("early-close-primary", new Date(Date.now() + BACKGROUND_CONNECTION_IDLE_MS)).acquired,
    true,
    "closing the chain early must still release the primary's slot",
  );
}

// A stream closed before any usable token is a failed attempt: nothing was delivered. (A stream
// closed before its first `next()` never runs its body at all, so it never books or admits
// anything — this case has to advance once to reach the accounting.)
{
  resetConnectionAdmissionForTests();
  const noOutputOutcomes: string[] = [];
  const split = splitConnectionAttemptAcrossFallback({
    kind: "background",
    beforeAttempt: () => (outcome) => {
      noOutputOutcomes.push(outcome);
    },
  });
  const noOutputChain = new ConnectionFallbackProvider(
    withConnectionAdmissionProvider(
      new RegressionProvider(["   ", "useful but never read"]),
      "no-output-primary",
      split.primaryMode,
    ),
    new RegressionProvider(["unused fallback"]),
    fallbackConnection,
    "main",
    async () => undefined,
    split.settle,
  );
  const noOutputStream = noOutputChain.chat([{ role: "user", content: "hi" }], { model: "no-output" });
  assert.equal((await noOutputStream.next()).value, "   ", "whitespace is not usable output");
  await noOutputStream.return(undefined);
  assert.deepEqual(noOutputOutcomes, ["failed"], "closing before any token must settle the attempt failed");
}

// A leg's own result is not the attempt's result. An empty-but-successful primary is a completed
// leg inside an attempt that delivered nothing, and if the fallback is then refused admission the
// rejection surfaces between legs, where no leg finalizer runs at all. The chain must still be
// recorded failed.
for (const drive of [
  (provider: BaseLLMProvider) => collectProviderOutput(provider, { model: "empty-primary" }),
  (provider: BaseLLMProvider) => provider.chatComplete([{ role: "user", content: "x" }], { model: "empty-primary" }),
]) {
  resetConnectionAdmissionForTests();
  const outcomes: string[] = [];
  const split = splitConnectionAttemptAcrossFallback({
    kind: "background",
    beforeAttempt: () => (outcome) => {
      outcomes.push(outcome);
    },
  });
  const emptyPrimaryChain = new ConnectionFallbackProvider(
    withConnectionAdmissionProvider(new RegressionProvider([""]), "empty-primary-connection", split.primaryMode),
    withConnectionAdmissionProvider(new RegressionProvider(["never reached"]), "busy-fallback-connection", {
      kind: "background",
      beforeAttempt: () => {
        throw new Error("fallback quota exhausted");
      },
    }),
    fallbackConnection,
    "main",
    async () => undefined,
    split.settle,
  );
  await assert.rejects(drive(emptyPrimaryChain), (error) => isConnectionAdmissionFailure(error));
  assert.deepEqual(
    outcomes,
    ["failed"],
    "an empty primary followed by a refused fallback must not be recorded as a completed attempt",
  );
}

// A late accounting failure arrives after the stream's tokens already reached the consumer,
// so it must be logged rather than thrown over a generation that actually succeeded.
resetConnectionAdmissionForTests();
const lateFailureStream = withConnectionAdmissionProvider(
  new RegressionProvider(["usable output"]),
  "late-finalize-connection",
  {
    kind: "background",
    beforeAttempt: () => () => {
      throw new Error("accounting backend unavailable");
    },
  },
).chat([{ role: "user", content: "hi" }], { model: "late-model" });
let streamedOutput = "";
for await (const chunk of lateFailureStream) streamedOutput += chunk;
assert.equal(streamedOutput, "usable output", "a completed stream must survive a finalizer failure");

// RunPod connections share one API base URL and pick the physical endpoint with a separate
// id, so the key has to carry that id or two independent endpoints contend for one slot.
assert.notEqual(
  imageAdmissionKey("https://api.runpod.ai/v2", "runpod_comfyui", "abc123"),
  imageAdmissionKey("https://api.runpod.ai/v2", "runpod_comfyui", "def456"),
  "RunPod endpoints sharing a base URL must not share an admission key",
);
assert.equal(
  imageAdmissionKey("https://api.runpod.ai/v2", "runpod_comfyui", "abc123"),
  imageAdmissionKey("https://api.runpod.ai/v2", "runpod_comfyui", "  abc123  "),
  "endpoint ids must be compared after trimming",
);
// An image fallback is the same logical attempt on another endpoint, so a successful fallback
// must be recorded completed rather than leaving the primary's failure as the attempt's result.
const onePixelPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const nanoGPTRequests: Array<Record<string, unknown>> = [];
const nanoGPTImageServer = createServer(async (request, response) => {
  if (request.url === "/result.png") {
    response.writeHead(200, { "content-type": "image/png" });
    response.end(Buffer.from(onePixelPng, "base64"));
    return;
  }
  // The NanoGPT model list, read before the first request; this fixture has none.
  if (request.url?.startsWith("/v1/image-models")) {
    response.writeHead(404);
    response.end();
    return;
  }

  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  nanoGPTRequests.push(JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>);
  const address = nanoGPTImageServer.address();
  assert.ok(address && typeof address === "object");
  response.writeHead(200, { "content-type": "application/json" });
  if (nanoGPTRequests.length === 1) {
    response.end(JSON.stringify({ data: [{ url: `http://127.0.0.1:${address.port}/result.png` }] }));
  } else if (nanoGPTRequests.length !== 3) {
    response.end(JSON.stringify({ data: [{ b64_json: `data:image/png;base64,${onePixelPng}` }] }));
  } else {
    response.end(JSON.stringify({ data: [{ revised_prompt: "missing output" }] }));
  }
});
await new Promise<void>((resolve) => nanoGPTImageServer.listen(0, "127.0.0.1", resolve));
try {
  const address = nanoGPTImageServer.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;
  const oversizedReferences = [
    Buffer.alloc(1_700_000, 1).toString("base64"),
    Buffer.alloc(1_700_000, 2).toString("base64"),
    Buffer.alloc(1_700_000, 3).toString("base64"),
  ];

  const urlResult = await generateImage("nanogpt", baseUrl, "nanogpt-secret", "nanogpt", {
    prompt: "a moonlit laboratory",
    model: "qwen-image",
    referenceImages: oversizedReferences,
    allowLocalUrls: true,
  });
  assert.equal(urlResult.base64, onePixelPng);
  assert.equal(nanoGPTRequests[0]?.response_format, "url");
  assert.equal(typeof nanoGPTRequests[0]?.imageDataUrl, "string");
  assert.equal(nanoGPTRequests[0]?.imageDataUrls, undefined);
  assert.ok(
    Buffer.byteLength(JSON.stringify(nanoGPTRequests[0]), "utf8") <= 4 * 1024 * 1024,
    "NanoGPT reference requests must stay within the documented 4 MB upload limit",
  );

  const fallbackResult = await generateImage("nanogpt", baseUrl, "nanogpt-secret", "nanogpt", {
    prompt: "a base64 fallback",
    model: "qwen-image",
    allowLocalUrls: true,
  });
  assert.equal(fallbackResult.base64, onePixelPng);
  assert.equal(fallbackResult.mimeType, "image/png");

  await assert.rejects(
    generateImage("nanogpt", baseUrl, "nanogpt-secret", "nanogpt", {
      prompt: "an invalid response",
      model: "qwen-image",
      allowLocalUrls: true,
    }),
    /No image data in NanoGPT response \(fields: revised_prompt\)/u,
  );

  // Two people whose pictures pass the limit together, and one whose picture passes it alone: made smaller, never left out.
  const sharp = (await getSharp())!;
  const heavyPicture = async (width: number, height: number) =>
    `data:image/png;base64,${(
      await sharp(randomBytes(width * height * 3), { raw: { width, height, channels: 3 } })
        .png()
        .toBuffer()
    ).toString("base64")}`;
  const light = `data:image/png;base64,${onePixelPng}`;
  const heavy = [await heavyPicture(832, 768), await heavyPicture(832, 768)];
  for (const referenceImages of [heavy, [light, await heavyPicture(1024, 1536)]]) {
    await generateImage("nanogpt", baseUrl, "nanogpt-secret", "nanogpt", {
      prompt: "two people",
      model: "qwen-image",
      referenceImages,
      allowLocalUrls: true,
    });
    const body = nanoGPTRequests.at(-1)!;
    const sent = body.imageDataUrls as string[] | undefined;
    assert.equal(sent?.length, 2, "both people's pictures are sent");
    assert.ok(Buffer.byteLength(JSON.stringify(body), "utf8") <= 4 * 1024 * 1024);
    if (referenceImages[0] === light) assert.equal(sent![0], light, "a small picture goes as it is");
  }
  // A cut-out made smaller lies on white, for a model that ignores transparency (#12295).
  const cutout = randomBytes(1024 * 1536 * 4);
  for (let pixel = 0; pixel < 1024 * 1536; pixel++) cutout[pixel * 4 + 3] = pixel % 1024 < 128 ? 0 : 255;
  await generateImage("nanogpt", baseUrl, "nanogpt-secret", "nanogpt", {
    prompt: "one person",
    model: "qwen-image",
    referenceImage: (
      await sharp(cutout, { raw: { width: 1024, height: 1536, channels: 4 } })
        .png()
        .toBuffer()
    ).toString("base64"),
    allowLocalUrls: true,
  });
  const shrunk = String(nanoGPTRequests.at(-1)!.imageDataUrl);
  assert.match(shrunk, /^data:image\/webp;/u);
  const shrunkPixels = await sharp(Buffer.from(shrunk.split(",")[1]!, "base64"))
    .ensureAlpha()
    .raw()
    .toBuffer();
  assert.deepEqual([...shrunkPixels.subarray(0, 4)], [255, 255, 255, 255]);
} finally {
  await new Promise<void>((resolve, reject) =>
    nanoGPTImageServer.close((error) => (error ? reject(error) : resolve())),
  );
}

let arliRequest:
  | { url: string; authorization: string | undefined; contentType: string | undefined; body: Record<string, unknown> }
  | undefined;
const arliImageServer = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  arliRequest = {
    url: request.url ?? "",
    authorization: request.headers.authorization,
    contentType: request.headers["content-type"],
    body: JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>,
  };
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ images: [onePixelPng] }));
});
await new Promise<void>((resolve) => arliImageServer.listen(0, "127.0.0.1", resolve));
try {
  const address = arliImageServer.address();
  assert.ok(address && typeof address === "object");
  const imageResult = await generateImage("arli", `http://127.0.0.1:${address.port}/v1`, "arli-secret", "arli", {
    prompt: "a red laboratory",
    negativePrompt: "blurry",
    model: "Arli/FluxModel",
    width: 768,
    height: 512,
    allowLocalUrls: true,
  });
  assert.equal(imageResult.base64, onePixelPng);
  assert.equal(arliRequest?.url, "/v1/txt2img");
  assert.equal(arliRequest?.authorization, "Bearer arli-secret");
  assert.equal(arliRequest?.contentType, "application/json");
  assert.equal(arliRequest?.body.sd_model_checkpoint, "Arli/FluxModel");
  assert.equal(arliRequest?.body.prompt, "a red laboratory");
  assert.equal(arliRequest?.body.negative_prompt, "blurry");
  assert.equal(arliRequest?.body.width, 768);
  assert.equal(arliRequest?.body.height, 512);

  const imageEditResult = await generateImage("arli", `http://127.0.0.1:${address.port}/v1`, "arli-secret", "arli", {
    prompt: "add blue light",
    model: "Arli/FluxModel",
    referenceImage: `data:image/png;base64,${onePixelPng}`,
    allowLocalUrls: true,
  });
  assert.equal(imageEditResult.base64, onePixelPng);
  assert.equal(arliRequest?.url, "/v1/img2img");
  assert.deepEqual(arliRequest?.body.init_images, [onePixelPng]);
} finally {
  await new Promise<void>((resolve, reject) => arliImageServer.close((error) => (error ? reject(error) : resolve())));
}

// OpenRouter routes a /chat/completions request only to endpoints that emit every
// modality in `modalities`. Most of its image models return image only, so the
// request must ask for image alone; the handful that also return text opt in.
const openRouterModalityRequests: Array<{ url: string | undefined; model: unknown; modalities: unknown }> = [];
const openRouterModalityServer = createServer(async (request, response) => {
  // OpenRouter's image list, read before the first request; this fixture has none.
  if (request.url === "/api/v1/images/models") {
    response.writeHead(404);
    response.end();
    return;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  openRouterModalityRequests.push({ url: request.url, model: body.model, modalities: body.modalities });
  response.writeHead(200, { "content-type": "application/json" });
  response.end(
    JSON.stringify({
      choices: [{ message: { images: [{ image_url: { url: `data:image/png;base64,${onePixelPng}` } }] } }],
    }),
  );
});
await new Promise<void>((resolve) => openRouterModalityServer.listen(0, "127.0.0.1", resolve));
try {
  const address = openRouterModalityServer.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;
  const runModel = async (model?: string) => {
    openRouterModalityRequests.length = 0;
    const result = await generateImage("openrouter", baseUrl, "openrouter-secret", "openrouter", {
      prompt: "a red ceramic mug",
      model,
      allowLocalUrls: true,
    });
    assert.equal(result.base64, onePixelPng);
    assert.equal(openRouterModalityRequests.length, 1);
    assert.equal(openRouterModalityRequests[0]?.url, "/api/v1/chat/completions");
    assert.equal(openRouterModalityRequests[0]?.model, model?.trim() || "google/gemini-2.5-flash-image");
    return openRouterModalityRequests[0]?.modalities;
  };

  // Image-only models. "flux" is in the legacy prefix list; the others are the
  // regression this guards — models the old list did not know about that would
  // otherwise 404 with "No endpoints found that support ... image, text".
  for (const model of [
    "black-forest-labs/flux.2-klein-4b",
    "microsoft/mai-image-2.5",
    "x-ai/grok-imagine-image-2.0",
    "future-provider/image-only",
  ]) {
    assert.deepEqual(await runModel(model), ["image"], `${model} must request image-only modalities`);
  }

  // Models that also return text must keep asking for it.
  for (const model of [
    "google/gemini-2.5-flash-image",
    "google/gemini-3-pro-image-preview",
    " GOOGLE/GEMINI-3.1-FLASH-IMAGE ",
    "openai/gpt-5-image",
    "openai/gpt-5.4-image-2",
    "openrouter/auto",
    "openrouter/auto-beta",
  ]) {
    assert.deepEqual(await runModel(model), ["image", "text"], `${model} must still request text output`);
  }
  assert.deepEqual(await runModel(), ["image", "text"], "the default Gemini model must still request text output");
} finally {
  await new Promise<void>((resolve, reject) =>
    openRouterModalityServer.close((error) => (error ? reject(error) : resolve())),
  );
}

assert.equal(resolveConnectionImageQuality({ imageGenerationQuality: "high" }), "high");
assert.equal(resolveConnectionImageQuality({ imageGenerationQuality: "unsupported" }), "auto");
assert.equal(resolveConnectionImageQuality({}), "auto");

const openAIImageRequests: Array<{ contentType: string; body: string }> = [];
const openAIImageServer = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  openAIImageRequests.push({
    contentType: request.headers["content-type"] ?? "",
    body: Buffer.concat(chunks).toString("utf8"),
  });
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ data: [{ b64_json: onePixelPng }] }));
});
await new Promise<void>((resolve) => openAIImageServer.listen(0, "127.0.0.1", resolve));
try {
  const address = openAIImageServer.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;

  await generateImage("openai", baseUrl, "openai-secret", "openai", {
    prompt: "a careful experiment",
    model: "gpt-image-2",
    quality: "high",
    allowLocalUrls: true,
  });
  const generationBody = JSON.parse(openAIImageRequests[0]?.body ?? "{}") as Record<string, unknown>;
  assert.equal(generationBody.quality, "high", "GPT Image generations must send the connection quality");

  await generateImage("openai", baseUrl, "openai-secret", "openai", {
    prompt: "add cyan lighting",
    model: "gpt-image-2",
    quality: "medium",
    referenceImage: `data:image/png;base64,${onePixelPng}`,
    allowLocalUrls: true,
  });
  assert.match(openAIImageRequests[1]?.contentType ?? "", /^multipart\/form-data;/u);
  assert.match(
    openAIImageRequests[1]?.body ?? "",
    /name="quality"\r\n\r\nmedium/u,
    "GPT Image edits must send the connection quality",
  );

  await generateImage("openai", baseUrl, "openai-secret", "openai", {
    prompt: "a legacy illustration",
    model: "dall-e-3",
    quality: "high",
    allowLocalUrls: true,
  });
  const legacyBody = JSON.parse(openAIImageRequests[2]?.body ?? "{}") as Record<string, unknown>;
  assert.equal(legacyBody.quality, undefined, "non-GPT Image models must not receive GPT Image quality");
} finally {
  await new Promise<void>((resolve, reject) => openAIImageServer.close((error) => (error ? reject(error) : resolve())));
}

const failingImageServer = createServer((_request, response) => {
  response.writeHead(500, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: "primary image backend down" }));
});
const resolvedProviderFallback = await resolveImageConnectionFallback(
  {
    getFallbackForImageGeneration: async () => ({
      id: "novelai-fallback",
      name: "NovelAI fallback",
      provider: "novelai",
      model: "nai-diffusion-4-5-full",
      baseUrl: "https://image.novelai.net",
      imageGenerationSource: "novelai",
      imageService: "novelai",
    }),
  },
  "primary-image-connection",
);
assert.equal(resolvedProviderFallback?.imageGenerationSource, "novelai");
assert.equal(resolvedProviderFallback?.imageService, "novelai");
assert.equal(resolvedProviderFallback?.model, "nai-diffusion-4-5-full");
assert.equal(resolvedProviderFallback?.baseUrl, "https://image.novelai.net");
let fallbackImageRequest: Record<string, unknown> | undefined;
const succeedingImageServer = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  fallbackImageRequest = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ images: [onePixelPng] }));
});
await new Promise<void>((resolve) => failingImageServer.listen(0, "127.0.0.1", resolve));
await new Promise<void>((resolve) => succeedingImageServer.listen(0, "127.0.0.1", resolve));
try {
  const failingAddress = failingImageServer.address();
  const succeedingAddress = succeedingImageServer.address();
  assert.ok(failingAddress && typeof failingAddress === "object");
  assert.ok(succeedingAddress && typeof succeedingAddress === "object");
  resetConnectionAdmissionForTests();
  const imageOutcomes: string[] = [];
  let imageBookings = 0;
  const imageResult = await generateImage(
    "openai",
    `http://127.0.0.1:${failingAddress.port}/v1`,
    "primary-key",
    "openai",
    {
      prompt: "a test image",
      model: "test-image-model",
      allowLocalUrls: true,
      onFallback: async () => undefined,
      admissionMode: {
        kind: "background",
        beforeAttempt: () => {
          imageBookings += 1;
          return (outcome) => {
            imageOutcomes.push(outcome);
          };
        },
      },
      fallback: {
        connectionId: "image-fallback-connection",
        connectionName: "Image Fallback",
        provider: "arli",
        source: "arli",
        baseUrl: `http://127.0.0.1:${succeedingAddress.port}/v1`,
        apiKey: "fallback-key",
        serviceHint: "arli",
        model: "Arli/FallbackModel",
        prompt: "a provider-specific fallback laboratory",
        negativePrompt: "fallback blur",
      },
    },
  );
  assert.equal(imageResult.base64, onePixelPng, "the image fallback must supply the returned image");
  assert.equal(imageResult.effectiveConnection?.connectionId, "image-fallback-connection");
  assert.equal(imageResult.effectiveConnection?.provider, "arli");
  assert.equal(imageResult.effectivePrompt, "a provider-specific fallback laboratory");
  assert.equal(imageResult.effectiveNegativePrompt, "fallback blur");
  assert.equal(fallbackImageRequest?.prompt, "a provider-specific fallback laboratory");
  assert.equal(fallbackImageRequest?.negative_prompt, "fallback blur");
  assert.equal(fallbackImageRequest?.sd_model_checkpoint, "Arli/FallbackModel");
  assert.equal(imageBookings, 1, "the image attempt must be booked exactly once across the chain");
  assert.deepEqual(imageOutcomes, ["completed"], "a successful image fallback must be recorded completed");
} finally {
  await new Promise<void>((resolve, reject) =>
    failingImageServer.close((error) => (error ? reject(error) : resolve())),
  );
  await new Promise<void>((resolve, reject) =>
    succeedingImageServer.close((error) => (error ? reject(error) : resolve())),
  );
}

// The origin and the `/v1` form are two spellings of one OpenAI-compatible endpoint; they must
// share an admission slot, while genuinely different hosts must not.
assert.equal(
  imageAdmissionKey("https://images.example.com", "openai"),
  imageAdmissionKey("https://images.example.com/v1", "openai"),
  "OpenAI root and /v1 base URLs must resolve to one admission key",
);
assert.equal(
  imageAdmissionKey("https://images.example.com/v1/images/generations", "openai"),
  imageAdmissionKey("https://images.example.com/v1", "openai"),
  "a full OpenAI endpoint URL must key the same as its /v1 base",
);
assert.notEqual(
  imageAdmissionKey("https://images.example.com/v1", "openai"),
  imageAdmissionKey("https://other.example.com/v1", "openai"),
  "different OpenAI hosts must keep separate admission keys",
);
// #10192: an OpenAI-style image address is used as typed. Only its last part may be an images endpoint.
for (const [typed, sent, reason] of [
  ["https://images.example.com/api/v1", "https://images.example.com/api/v1/images/generations", "an /api/v1 path"],
  ["https://images.example.com/api/", "https://images.example.com/api/images/generations", "an /api path"],
  ["https://images.example.com", "https://images.example.com/v1/images/generations", "a bare origin"],
  [
    "https://images.example.com/api/v1/images/edits",
    "https://images.example.com/api/v1/images/generations",
    "a full endpoint URL",
  ],
  [
    "https://images.example.com/openai/deployments/art?api-version=2025-04-01#top",
    "https://images.example.com/openai/deployments/art/images/generations?api-version=2025-04-01",
    "a query string, without the fragment",
  ],
  ["https://nano-gpt.com/api/v1", "https://nano-gpt.com/v1/images/generations", "NanoGPT's /api/v1 account path"],
] as const) {
  assert.equal(imageAdmissionKey(typed, "openai"), sent, `OpenAI image address with ${reason}`);
}
assert.equal(
  imageAdmissionKey("http://127.0.0.1:8188", "comfyui"),
  "http://127.0.0.1:8188",
  "backends whose base URL is the physical target keep the bare URL as their key",
);
// A stale endpoint id on an imported/copied non-RunPod connection must not split one
// physical endpoint into two admission slots.
assert.equal(
  imageAdmissionKey("http://127.0.0.1:8188", "comfyui", "abc123"),
  imageAdmissionKey("http://127.0.0.1:8188", "comfyui"),
  "non-RunPod backends must ignore a leftover endpoint id",
);
assert.equal(
  imageAdmissionKey("http://127.0.0.1:7860", "automatic1111", "def456"),
  "http://127.0.0.1:7860",
  "A1111 admission keys stay bare regardless of endpoint id",
);

let backgroundAttempts = 0;
const backgroundOutcomes: string[] = [];
const admittedRepeated = withConnectionAdmissionProvider(new RegressionProvider(["ok"]), "background-connection", {
  kind: "background",
  beforeAttempt: () => {
    backgroundAttempts += 1;
    return (outcome) => {
      backgroundOutcomes.push(outcome);
    };
  },
});
await admittedRepeated.chatComplete([{ role: "user", content: "first" }], { model: "model" });
await admittedRepeated.chatComplete([{ role: "user", content: "correction" }], { model: "model" });
assert.equal(backgroundAttempts, 2, "each physical correction/retry call must claim separately");
assert.deepEqual(backgroundOutcomes, ["completed", "completed"]);

const rejectedAttempt = withConnectionAdmissionProvider(new RegressionProvider(["unused"]), "rejected-connection", {
  kind: "background",
  beforeAttempt: () => {
    throw new Error("attempt budget exhausted");
  },
});
await assert.rejects(
  rejectedAttempt.chatComplete([{ role: "user", content: "test" }], { model: "model" }),
  (error) =>
    error instanceof ConnectionAttemptRejectedError &&
    error.cause instanceof Error &&
    /budget exhausted/.test(error.cause.message),
);
// A rejected admission attempt is not a provider failure, so both fallback catch sites must
// rethrow it untouched instead of retrying the same logical attempt on another connection.
for (const drive of [
  (provider: BaseLLMProvider) => collectProviderOutput(provider, { model: "primary-model" }),
  (provider: BaseLLMProvider) => provider.chatComplete([{ role: "user", content: "test" }], { model: "primary-model" }),
]) {
  const skippedFallback = new RegressionProvider(["must not run"]);
  await assert.rejects(
    drive(
      new ConnectionFallbackProvider(
        withConnectionAdmissionProvider(new RegressionProvider(["unused"]), "rejected-primary", {
          kind: "background",
          beforeAttempt: () => {
            throw new Error("attempt budget exhausted");
          },
        }),
        skippedFallback,
        fallbackConnection,
        "main",
      ),
    ),
    (error) =>
      isConnectionAdmissionFailure(error) &&
      error instanceof ConnectionAttemptRejectedError &&
      error.cause instanceof Error &&
      /budget exhausted/.test(error.cause.message),
  );
  assert.equal(skippedFallback.calls, 0, "an admission rejection must not activate the fallback connection");
}

const primaryFailure = new RegressionProvider([], new Error("primary unavailable"));
const successfulFallback = new RegressionProvider(["fallback response"]);
const usedProviderOrigins: GenerationProviderOrigin[] = [];
const fallbackProvider = new ConnectionFallbackProvider(
  primaryFailure,
  successfulFallback,
  fallbackConnection,
  "main",
  undefined,
  undefined,
  (origin) => usedProviderOrigins.push(origin),
);
assert.equal(
  await collectProviderOutput(fallbackProvider, {
    model: "primary-model",
    temperature: 0.9,
    maxTokens: 1024,
    customParameters: { request_only: "preserved", nested: { request: true, shared: "request" } },
  }),
  "fallback response",
);
assert.equal(primaryFailure.calls, 1);
assert.equal(successfulFallback.calls, 1);
assert.deepEqual(usedProviderOrigins, [{ kind: "fallback", provider: "custom", model: "fallback-model" }]);
assert.equal(successfulFallback.lastOptions?.model, "fallback-model");
assert.equal(successfulFallback.lastOptions?.temperature, 0.35);
assert.equal(successfulFallback.lastOptions?.maxTokens, 512);
assert.deepEqual(successfulFallback.lastOptions?.customParameters, {
  fallback_only: "inherited",
  request_only: "preserved",
  nested: { fallback: true, shared: "request", request: true },
});

let fallbackNotice: GenerationFallbackNotice | null = null;
await runWithGenerationFallbackNotifier(
  (notice) => {
    fallbackNotice = notice;
  },
  () =>
    collectProviderOutput(
      new ConnectionFallbackProvider(
        new RegressionProvider([], new Error("primary unavailable")),
        new RegressionProvider(["notified fallback"]),
        fallbackConnection,
        "main",
      ),
      { model: "primary-model" },
    ),
);
assert.deepEqual(fallbackNotice, {
  category: "main",
  connectionId: "fallback-connection",
  connectionName: "Fallback",
  model: "fallback-model",
});

const emptyStreamFallback = new RegressionProvider(["fallback after empty stream"]);
assert.equal(
  await collectProviderOutput(
    new ConnectionFallbackProvider(new RegressionProvider(["  "]), emptyStreamFallback, fallbackConnection, "main"),
    { model: "primary-model" },
  ),
  "  fallback after empty stream",
);
assert.equal(emptyStreamFallback.calls, 1, "an empty successful stream must activate the fallback");

const emptyCompletionFallback = new RegressionProvider(["fallback after empty completion"]);
const emptyCompletionResult = await new ConnectionFallbackProvider(
  new RegressionProvider([]),
  emptyCompletionFallback,
  fallbackConnection,
  "main",
).chatComplete([{ role: "user", content: "test" }], { model: "primary-model", stream: false });
assert.equal(emptyCompletionResult.content, "fallback after empty completion");
assert.equal(emptyCompletionFallback.calls, 1, "an empty successful completion must activate the fallback");

const whitespaceCompletionFallback = new RegressionProvider(["fallback after whitespace completion"]);
const whitespaceCompletionResult = await new ConnectionFallbackProvider(
  new RegressionProvider([" \n "], undefined, {
    promptTokens: 1,
    completionTokens: 1,
    totalTokens: 2,
    finishReason: "length",
  }),
  whitespaceCompletionFallback,
  fallbackConnection,
  "main",
).chatComplete([{ role: "user", content: "test" }], { model: "primary-model", stream: false });
assert.equal(whitespaceCompletionResult.content, "fallback after whitespace completion");
assert.equal(whitespaceCompletionFallback.calls, 1, "a whitespace-only completion must activate the fallback");

const partialPrimary = new RegressionProvider(["partial"], new Error("stream interrupted"));
const unusedFallback = new RegressionProvider(["must not be appended"]);
await assert.rejects(
  collectProviderOutput(new ConnectionFallbackProvider(partialPrimary, unusedFallback, fallbackConnection, "main"), {
    model: "primary-model",
  }),
  /stream interrupted/,
);
assert.equal(unusedFallback.calls, 0, "a fallback must not be appended after visible primary output");

const callbackPrimary = new TokenCallbackFailureProvider();
const callbackFallback = new RegressionProvider(["must not replace visible callback output"]);
let callbackOutput = "";
await assert.rejects(
  collectProviderOutput(new ConnectionFallbackProvider(callbackPrimary, callbackFallback, fallbackConnection, "main"), {
    model: "primary-model",
    onToken: (chunk) => {
      callbackOutput += chunk;
    },
  }),
  /stream interrupted after callback output/,
);
assert.equal(callbackOutput, "visible callback output");
assert.equal(callbackFallback.calls, 0, "a fallback must not replace output already emitted through onToken");

const completeCallbackFallback = new RegressionProvider(["must not follow streamed completion output"]);
let completeCallbackOutput = "";
await assert.rejects(
  new ConnectionFallbackProvider(
    new TokenCallbackFailureProvider(),
    completeCallbackFallback,
    fallbackConnection,
    "main",
  ).chatComplete([{ role: "user", content: "test" }], {
    model: "primary-model",
    onToken: (chunk) => {
      completeCallbackOutput += chunk;
    },
  }),
  /stream interrupted after callback output/,
);
assert.equal(completeCallbackOutput, "visible callback output");
assert.equal(
  completeCallbackFallback.calls,
  0,
  "a chatComplete fallback must not be appended after output already emitted through onToken",
);

const keepaliveCallbackFallback = new RegressionProvider(["fallback replaces keepalive-only output"]);
let keepaliveChunks = 0;
const keepaliveCallbackResult = await new ConnectionFallbackProvider(
  new TokenCallbackFailureProvider(),
  keepaliveCallbackFallback,
  fallbackConnection,
  "main",
).chatComplete([{ role: "user", content: "test" }], {
  model: "primary-model",
  onToken: () => {
    keepaliveChunks += 1;
  },
  onTokenKeepaliveOnly: true,
});
assert.equal(keepaliveCallbackResult.content, "fallback replaces keepalive-only output");
assert.equal(keepaliveCallbackFallback.calls, 1, "a keepalive-only onToken must still let the fallback answer");
assert.ok(keepaliveChunks > 1, "the fallback keeps the caller's keepalive onToken");

const rejectedNoticeFallback = new RegressionProvider(["fallback survives notification failure"]);
assert.equal(
  await collectProviderOutput(
    new ConnectionFallbackProvider(
      new RegressionProvider([], new Error("primary unavailable")),
      rejectedNoticeFallback,
      fallbackConnection,
      "main",
      async () => {
        throw new Error("toast transport unavailable");
      },
    ),
    { model: "primary-model" },
  ),
  "fallback survives notification failure",
);
assert.equal(rejectedNoticeFallback.calls, 1, "notification failures must not cancel fallback generation");

const abortController = new AbortController();
abortController.abort();
const abortedPrimary = new RegressionProvider([], new Error("cancelled"));
const abortedFallback = new RegressionProvider(["must not run"]);
await assert.rejects(
  collectProviderOutput(new ConnectionFallbackProvider(abortedPrimary, abortedFallback, fallbackConnection, "agents"), {
    model: "primary-model",
    signal: abortController.signal,
  }),
  /cancelled/,
);
assert.equal(abortedFallback.calls, 0, "user cancellation must not trigger a fallback request");

// Issue #4010 — GPT-5.6 (Responses API) streams function-call arguments in
// `response.function_call_arguments.delta` events keyed by `item_id`, not
// `call_id`. Accumulating by call_id left tool arguments empty, so Web Search
// received blank/malformed JSON. Verify the streamed query is reassembled.
{
  let responsesToolRequestBody: Record<string, unknown> | null = null;
  const responsesToolSse = [
    "event: response.output_item.added",
    'data: {"type":"response.output_item.added","item":{"id":"fc_1","type":"function_call","call_id":"call_1","name":"web_search","arguments":""}}',
    "",
    "event: response.function_call_arguments.delta",
    'data: {"type":"response.function_call_arguments.delta","item_id":"fc_1","output_index":0,"delta":"{\\"query\\":\\"latest "}',
    "",
    "event: response.function_call_arguments.delta",
    'data: {"type":"response.function_call_arguments.delta","item_id":"fc_1","output_index":0,"delta":"marinara news\\"}"}',
    "",
    "event: response.function_call_arguments.done",
    'data: {"type":"response.function_call_arguments.done","item_id":"fc_1","output_index":0,"arguments":"{\\"query\\":\\"latest marinara news\\"}"}',
    "",
    "event: response.output_item.done",
    'data: {"type":"response.output_item.done","item":{"id":"fc_1","type":"function_call","call_id":"call_1","name":"web_search"}}',
    "",
    "event: response.completed",
    'data: {"type":"response.completed","response":{"status":"completed"}}',
    "",
    "data: [DONE]",
    "",
  ].join("\n");
  const responsesServer = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    responsesToolRequestBody = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(responsesToolSse);
  });
  await new Promise<void>((resolve) => responsesServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = responsesServer.address();
    assert.ok(address && typeof address === "object");
    const provider = new OpenAIProvider(
      `http://127.0.0.1:${address.port}/v1`,
      "test",
      undefined,
      undefined,
      undefined,
      "openai",
      undefined,
      true,
    );
    const result = await provider.chatComplete([{ role: "user", content: "search please" }], {
      model: "gpt-5.6",
      stream: true,
      toolChoice: "required",
      tools: [
        {
          type: "function",
          function: {
            name: "web_search",
            description: "Search the web",
            parameters: { type: "object", properties: { query: { type: "string" } } },
          },
        },
      ],
    });
    assert.equal(result.toolCalls.length, 1, "GPT-5.6 Responses stream must surface the function call");
    assert.ok(responsesToolRequestBody);
    assert.equal(responsesToolRequestBody.tool_choice, "required");
    assert.equal(typeof responsesToolRequestBody.tool_choice, "string");
    assert.equal(result.toolCalls[0].function.name, "web_search");
    assert.equal(
      result.toolCalls[0].function.arguments,
      '{"query":"latest marinara news"}',
      "streamed function-call arguments must be accumulated by item_id, not dropped",
    );
    assert.equal(result.toolCalls[0].id, "call_1", "the tool call must keep its call_id for function_call_output");
  } finally {
    await new Promise<void>((resolve, reject) => responsesServer.close((error) => (error ? reject(error) : resolve())));
  }
}

// GPT-5.6 may report hidden reasoning tokens while sending the displayable
// reasoning summary only in the final Responses payload. Roleplay persists the
// onThinking callback as `extra.thinking`, so recover that final summary without
// duplicating any summary text that was already streamed.
{
  let responsesReasoningRequestBody: Record<string, unknown> | null = null;
  const streamedThenFinalSse = [
    "event: response.reasoning_summary_text.delta",
    'data: {"type":"response.reasoning_summary_text.delta","delta":"Reviewing "}',
    "",
    "event: response.reasoning_summary_text.done",
    'data: {"type":"response.reasoning_summary_text.done","text":"Reviewing the tools."}',
    "",
    "event: response.reasoning_summary_part.done",
    'data: {"type":"response.reasoning_summary_part.done","part":{"type":"summary_text","text":"Reviewing the tools."}}',
    "",
    "event: response.output_item.done",
    'data: {"type":"response.output_item.done","item":{"id":"rs_2","type":"reasoning","summary":[{"type":"summary_text","text":"Reviewing the tools."}]}}',
    "",
    "event: response.output_text.delta",
    'data: {"type":"response.output_text.delta","delta":"Done."}',
    "",
    "event: response.completed",
    'data: {"type":"response.completed","response":{"status":"completed","output":[{"id":"rs_2","type":"reasoning","summary":[{"type":"summary_text","text":"Reviewing the tools."}]},{"id":"msg_2","type":"message","content":[{"type":"output_text","text":"Done."}]}],"usage":{"input_tokens":10,"output_tokens":8,"total_tokens":18,"output_tokens_details":{"reasoning_tokens":5}}}}',
    "",
    "data: [DONE]",
    "",
  ].join("\n");
  const responsesReasoningServer = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    responsesReasoningRequestBody = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(streamedThenFinalSse);
  });
  await new Promise<void>((resolve) => responsesReasoningServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = responsesReasoningServer.address();
    assert.ok(address && typeof address === "object");
    const provider = new OpenAIProvider(
      `http://127.0.0.1:${address.port}/v1`,
      "test",
      undefined,
      undefined,
      undefined,
      "openai",
    );

    let streamedThinking = "";
    const completion = await provider.chatComplete([{ role: "user", content: "test" }], {
      model: "gpt-5.6-sol",
      stream: true,
      enableThinking: true,
      captureReasoning: true,
      reasoningEffort: "xhigh",
      onThinking: (chunk) => {
        streamedThinking += chunk;
      },
    });
    assert.equal(completion.content, "Done.");
    assert.equal(
      streamedThinking,
      "Reviewing the tools.",
      "final reasoning items must fill missing streamed text without duplicating it",
    );
    assert.ok(responsesReasoningRequestBody);
    assert.deepEqual(responsesReasoningRequestBody.reasoning, {
      effort: "xhigh",
      summary: "auto",
    });

    responsesReasoningRequestBody = null;
    await provider.chatComplete([{ role: "user", content: "test provider default" }], {
      model: "gpt-5.6-sol",
      stream: true,
      reasoningEffort: "xhigh",
      enabledParameters: { reasoningEffort: false },
    });
    assert.ok(responsesReasoningRequestBody);
    assert.equal(
      "reasoning" in responsesReasoningRequestBody,
      false,
      "disabled Responses reasoning must leave the provider default untouched",
    );
    assert.equal(
      "include" in responsesReasoningRequestBody,
      false,
      "disabled Responses reasoning must not request encrypted reasoning output",
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      responsesReasoningServer.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

// A background refresh captions its prompt images on the same connection it then generates with.
// Booking that captioning call as foreground stamps the connection foreground-active, and the
// refresh's own generation is refused for the whole idle window — every scheduled run, forever,
// while manual (foreground) refreshes keep working. Issue #4642.
{
  const captionServer = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ choices: [{ message: { content: "a caption" }, finish_reason: "stop" }] }));
  });
  await new Promise<void>((resolve) => captionServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = captionServer.address();
    assert.ok(address && typeof address === "object");
    const captionConnection = {
      id: "noodle-generation-connection",
      provider: "custom",
      apiKey: "test",
      model: "caption-model",
      baseUrl: `http://127.0.0.1:${address.port}/v1`,
    };
    // A captioning connection the caller never admitted is separate background work and must
    // stay accounted; only the caller's own connection is exempt.
    const separateCaptionConnection = { ...captionConnection, id: "separate-caption-connection" };
    const connectionsStub = {
      listRandomPool: async () => [],
      getWithKey: async (id: string) =>
        id === captionConnection.id
          ? captionConnection
          : id === separateCaptionConnection.id
            ? separateCaptionConnection
            : null,
      getFallbackForAgents: async () => null,
    };

    for (const [mode, expectedAdmission] of [
      [{ kind: "background" } as ConnectionAdmissionMode, true],
      [{ kind: "foreground" } as ConnectionAdmissionMode, false],
    ] as const) {
      resetConnectionAdmissionForTests();
      const runtime = await resolveImageCaptioningRuntime({
        chatMeta: { imageCaptioningEnabled: true, imageCaptioningConnectionId: captionConnection.id },
        fallbackConnectionId: captionConnection.id,
        connections: connectionsStub,
        admissionMode: mode,
      });
      assert.ok(runtime.provider, "captioning runtime must resolve a provider");
      await runtime.provider.chatComplete([{ role: "user", content: "describe" }], { model: "caption-model" });
      assert.equal(
        tryBackgroundConnection(captionConnection.id, new Date()).acquired,
        expectedAdmission,
        `captioning under ${mode.kind} admission must ${expectedAdmission ? "leave" : "block"} the connection's background slot`,
      );
    }

    resetConnectionAdmissionForTests();
    const separateRuntime = await resolveImageCaptioningRuntime({
      chatMeta: { imageCaptioningEnabled: true, imageCaptioningConnectionId: separateCaptionConnection.id },
      fallbackConnectionId: captionConnection.id,
      connections: connectionsStub,
      admissionMode: { kind: "background" },
    });
    assert.ok(separateRuntime.provider, "captioning runtime must resolve a provider");
    const separateCaption = separateRuntime.provider.chatComplete([{ role: "user", content: "describe" }], {
      model: "caption-model",
    });
    assert.equal(
      tryBackgroundConnection(separateCaptionConnection.id, new Date()).acquired,
      false,
      "captioning on a connection the caller never admitted must still hold its own background slot",
    );
    await separateCaption;
    assert.equal(
      tryBackgroundConnection(captionConnection.id, new Date()).acquired,
      true,
      "captioning elsewhere must not consume the caller's generation connection",
    );
  } finally {
    resetConnectionAdmissionForTests();
    await new Promise<void>((resolve, reject) => captionServer.close((error) => (error ? reject(error) : resolve())));
  }
}

assert.deepEqual(
  extractOpenAICompatibleContentBlocks([
    { type: "thinking", thinking: "Checking the card." },
    { type: "text", text: "I will use the card tool." },
    { type: "tool_use", id: "call-card", name: "read_character", input: { id: "char-1" } },
  ]),
  {
    text: "I will use the card tool.",
    thinking: "Checking the card.",
    anonymousToolCallIds: [],
    toolCalls: [
      {
        id: "call-card",
        type: "function",
        function: { name: "read_character", arguments: '{"id":"char-1"}' },
      },
    ],
  },
  "OpenAI-compatible Anthropic content blocks must preserve tool_use calls",
);
assert.deepEqual(
  extractOpenAICompatibleContentBlocks([
    {
      type: "thinking",
      thinking: [
        { type: "text", text: "Checking " },
        { type: "text", text: "the card." },
      ],
    },
    { type: "text", text: "Ready." },
  ]),
  { text: "Ready.", thinking: "Checking the card.", anonymousToolCallIds: [], toolCalls: [] },
  "Mistral ThinkChunks carry their thinking as a list of text chunks",
);

let anonymousContentBlockToolCallIndex = 0;
const nextAnonymousContentBlockToolCallId = () => `content_block_tool_${++anonymousContentBlockToolCallIndex}`;
const firstAnonymousBlocks = extractOpenAICompatibleContentBlocks(
  [{ type: "tool_use", name: "read_character", input: { id: "char-1" } }],
  nextAnonymousContentBlockToolCallId,
);
const secondAnonymousBlocks = extractOpenAICompatibleContentBlocks(
  [
    { type: "tool_use", id: "   ", name: "read_persona", input: { id: "persona-1" } },
    { type: "tool_use", name: "   ", input: {} },
  ],
  nextAnonymousContentBlockToolCallId,
);
assert.deepEqual(
  [...(firstAnonymousBlocks?.toolCalls ?? []), ...(secondAnonymousBlocks?.toolCalls ?? [])].map((call) => call.id),
  ["content_block_tool_1", "content_block_tool_2"],
  "anonymous content-block tool calls must retain unique IDs across streamed chunks",
);

const contentBlockToolSse = [
  `data: ${JSON.stringify({
    choices: [{ delta: { content: [{ type: "tool_use", name: "read_character", input: { id: "char-1" } }] } }],
  })}`,
  "",
  `data: ${JSON.stringify({
    choices: [
      {
        delta: {
          content: [
            { type: "tool_use", name: "read_persona", input: { id: "persona-1" } },
            { type: "tool_use", name: "   ", input: {} },
          ],
        },
        finish_reason: "tool_calls",
      },
    ],
  })}`,
  "",
  "data: [DONE]",
  "",
].join("\n");
const mixedToolSse = [
  `data: ${JSON.stringify({
    choices: [
      {
        delta: {
          tool_calls: [
            {
              index: 0,
              id: "call-native",
              function: { name: "read_character", arguments: '{"id":"char-1"}' },
            },
          ],
        },
      },
    ],
  })}`,
  "",
  `data: ${JSON.stringify({
    choices: [
      {
        delta: { content: [{ type: "tool_use", name: "read_persona", input: { id: "persona-1" } }] },
        finish_reason: "tool_calls",
      },
    ],
  })}`,
  "",
  "data: [DONE]",
  "",
].join("\n");
let streamedToolResponse = contentBlockToolSse;
const contentBlockToolServer = createServer((_request, response) => {
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(streamedToolResponse);
});
await new Promise<void>((resolve) => contentBlockToolServer.listen(0, "127.0.0.1", resolve));
try {
  const address = contentBlockToolServer.address();
  assert.ok(address && typeof address === "object");
  const provider = new OpenAIProvider(
    `http://127.0.0.1:${address.port}/v1`,
    "test",
    undefined,
    undefined,
    undefined,
    "custom",
    undefined,
    true,
  );
  const result = await provider.chatComplete([{ role: "user", content: "read both cards" }], {
    model: "custom-model",
    stream: true,
    tools: [
      {
        type: "function",
        function: { name: "read_character", description: "Read a character", parameters: { type: "object" } },
      },
      {
        type: "function",
        function: { name: "read_persona", description: "Read a persona", parameters: { type: "object" } },
      },
    ],
  });
  assert.deepEqual(
    result.toolCalls.map((call) => [call.id, call.function.name]),
    [
      ["content_block_tool_1", "read_character"],
      ["content_block_tool_2", "read_persona"],
    ],
    "separate anonymous content-block stream chunks must preserve both tool calls in order",
  );
  streamedToolResponse = mixedToolSse;
  const mixedResult = await provider.chatComplete([{ role: "user", content: "read the character" }], {
    model: "custom-model",
    stream: true,
    tools: [
      {
        type: "function",
        function: { name: "read_character", description: "Read a character", parameters: { type: "object" } },
      },
    ],
  });
  assert.deepEqual(
    mixedResult.toolCalls.map((call) => [call.id, call.function.name]),
    [["call-native", "read_character"]],
    "native streamed tool calls must take precedence over content-block fallbacks regardless of chunk order",
  );
} finally {
  await new Promise<void>((resolve, reject) =>
    contentBlockToolServer.close((error) => (error ? reject(error) : resolve())),
  );
}

// ── Gemini 4 Argon request shape (#7534) ──
// Argon takes thinkingLevel low, medium or high only (thinkingBudget and "minimal" are HTTP 400), cannot turn thinking
// off, ignores temperature, top-p and top-k, and rejects penalties and a prefilled final model turn.
// https://ai.google.dev/gemini-api/docs/models/gemini-4-argon
// https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-argon
// The Gemini 3 bodies are pinned byte for byte so none of this leaks into them.
// Every Gemini request on both hosts turns the four adjustable safety filters off (#7542):
// https://ai.google.dev/gemini-api/docs/safety-settings
{
  const originalFetch = globalThis.fetch;
  const originalLocalUrls = process.env.PROVIDER_LOCAL_URLS_ENABLED;
  // The stub answers every request; the flag skips the DNS check, so nothing leaves the machine.
  process.env.PROVIDER_LOCAL_URLS_ENABLED = "true";
  const requests: Array<{ url: string; raw: string }> = [];
  let finishReason = "STOP";
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push({ url, raw: String(init?.body) });
    const payload = {
      candidates: [{ content: { parts: [{ text: "Hi" }] }, finishReason }],
      usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
    };
    return url.includes(":streamGenerateContent")
      ? new Response(`data: ${JSON.stringify(payload)}\n\n`, { headers: { "content-type": "text/event-stream" } })
      : new Response(JSON.stringify(payload), { headers: { "content-type": "application/json" } });
  };
  const body = (index: number) => JSON.parse(requests[index]?.raw ?? "null") as Record<string, unknown>;
  const samplers = { temperature: 0.7, topP: 0.9, topK: 40, frequencyPenalty: 0.3, presencePenalty: 0.4 };
  const prefilled: ChatMessage[] = [
    { role: "user", content: "test" },
    { role: "assistant", content: "Once" },
  ];
  const diceTool = {
    type: "function" as const,
    function: { name: "roll_dice", description: "Roll dice", parameters: { type: "object", properties: {} } },
  };
  const diceDeclarations = [
    {
      functionDeclarations: [
        { name: "roll_dice", description: "Roll dice", parameters: { type: "object", properties: {} } },
      ],
    },
  ];
  const safetySettings = [
    { category: "HARM_CATEGORY_HARASSMENT", threshold: "OFF" },
    { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "OFF" },
    { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "OFF" },
    { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "OFF" },
  ];
  const hosts = [
    ["google", "https://generativelanguage.googleapis.com", "https://generativelanguage.googleapis.com/v1beta/models"],
    [
      "google_vertex",
      "https://aiplatform.googleapis.com/v1/projects/p/locations/global",
      "https://aiplatform.googleapis.com/v1/projects/p/locations/global/publishers/google/models",
    ],
  ] as const;
  try {
    for (const [kind, baseUrl, modelsUrl] of hosts) {
      const provider = new GoogleProvider(baseUrl, "test", undefined, undefined, undefined, kind);

      requests.length = 0;
      await collectProviderOutput(provider, { model: "gemini-helium", stream: true, reasoningEffort: "minimal" });
      const endpoint = kind === "google" ? "streamGenerateContent?alt=sse" : "generateContent";
      assert.equal(requests[0]?.url, modelsUrl + "/gemini-helium:" + endpoint);
      assert.deepEqual(body(0).generationConfig, {
        maxOutputTokens: 4096,
        thinkingConfig: { thinkingLevel: "minimal", includeThoughts: true },
      });

      // Every effort maps to one of Argon's three levels. Argon cannot turn thinking off, so Off sends Google's default,
      // medium.
      const efforts = [
        ["none", "medium"],
        ["low", "low"],
        ["medium", "medium"],
        ["high", "high"],
        ["xhigh", "high"],
        ["max", "high"],
      ] as const;
      for (const [effort, level] of efforts) {
        requests.length = 0;
        await collectProviderOutput(provider, {
          model: "gemini-4-argon",
          stream: false,
          ...samplers,
          reasoningEffort: effort,
          enableThinking: effort !== "none",
        });
        assert.equal(requests[0]?.url, `${modelsUrl}/gemini-4-argon:generateContent`);
        assert.deepEqual(
          body(0),
          {
            contents: [{ role: "user", parts: [{ text: "test" }] }],
            generationConfig: {
              maxOutputTokens: 4096,
              ...(level ? { thinkingConfig: { thinkingLevel: level, includeThoughts: true } } : {}),
            },
            safetySettings,
          },
          `${kind} Argon effort ${effort} must send only its own thinking level, with no samplers or thinking budget`,
        );
      }

      // A streamed chat with a prefill keeps the prefill as history and asks for the rest of the reply. It streams with
      // thinking on Vertex too: a buffered Argon reply stops at 32,768 tokens, half its streamed limit.
      requests.length = 0;
      await collectProviderOutputForMessages(provider, prefilled, {
        model: "gemini-4-argon",
        stream: true,
        ...samplers,
        reasoningEffort: "high",
        enableThinking: true,
      });
      assert.equal(requests[0]?.url, `${modelsUrl}/gemini-4-argon:streamGenerateContent?alt=sse`);
      assert.deepEqual(
        body(0),
        {
          contents: [
            { role: "user", parts: [{ text: "test" }] },
            { role: "model", parts: [{ text: "Once" }] },
            { role: "user", parts: [{ text: ASSISTANT_CONTINUATION_PROMPT }] },
          ],
          generationConfig: { maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "high", includeThoughts: true } },
          safetySettings,
        },
        `${kind} Argon must never end on a prefilled model turn`,
      );

      // The tools round takes the same rules.
      requests.length = 0;
      await provider.chatComplete([{ role: "user", content: "test" }], {
        model: "gemini-4-argon",
        ...samplers,
        reasoningEffort: "medium",
        enableThinking: true,
        tools: [diceTool],
        onToken: () => {},
      });
      assert.deepEqual(
        body(0),
        {
          contents: [{ role: "user", parts: [{ text: "test" }] }],
          generationConfig: {
            maxOutputTokens: 4096,
            thinkingConfig: { thinkingLevel: "medium", includeThoughts: true },
          },
          tools: diceDeclarations,
          safetySettings,
          toolConfig: { functionCallingConfig: { mode: "AUTO" } },
        },
        `${kind} Argon tools round must send no samplers`,
      );
      assert.equal(requests[0]?.url, `${modelsUrl}/gemini-4-argon:streamGenerateContent?alt=sse`);

      // Gemini refuses the whole request over an enum that isn't all text, so only a text one is sent (#12105).
      requests.length = 0;
      const properties = {
        unit: { type: "string", enum: ["celsius", "fahrenheit"] },
        days: { type: "number", enum: [1, 3, 7] },
        enum: { type: "string" },
      };
      await provider.chatComplete([{ role: "user", content: "test" }], {
        model: "gemini-4-argon",
        tools: [{ ...diceTool, function: { ...diceTool.function, parameters: { type: "object", properties } } }],
        onToken: () => {},
      });
      assert.deepEqual(
        (body(0).tools as typeof diceDeclarations)[0]?.functionDeclarations[0]?.parameters.properties,
        { ...properties, days: { type: "number" } },
        `${kind} must send only text enums`,
      );
      // Nothing checks a structured reply again, so its schema goes out with its list, whatever is in it.
      requests.length = 0;
      await provider.chatComplete([{ role: "user", content: "test" }], {
        model: "gemini-4-argon",
        responseFormat: { type: "json_schema", schema: { type: "object", properties } },
        onToken: () => {},
      });
      assert.deepEqual(
        (body(0).generationConfig as { responseSchema: unknown }).responseSchema,
        { type: "object", properties },
        `${kind} must keep a reply schema's enums`,
      );

      // A reply cut at Argon's per-request output limit ends with CONTINUATION; report it as cut, not finished.
      finishReason = "CONTINUATION";
      const usage = await collectProviderUsage(provider, {
        model: "gemini-4-argon",
        stream: false,
        reasoningEffort: "high",
        enableThinking: true,
      });
      finishReason = "STOP";
      assert.equal(usage?.finishReason, "length");

      // A user's own safety settings in custom parameters win for the categories they name, in either spelling,
      // and are never sent twice. The categories they leave out stay Off.
      requests.length = 0;
      const ownSafety = [{ category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_ONLY_HIGH" }];
      await collectProviderOutput(provider, {
        model: "gemini-4-argon",
        stream: true,
        reasoningEffort: "none",
        customParameters: { safety_settings: ownSafety },
      });
      assert.equal(requests[0]?.url, `${modelsUrl}/gemini-4-argon:streamGenerateContent?alt=sse`);
      assert.deepEqual(body(0), {
        contents: [{ role: "user", parts: [{ text: "test" }] }],
        generationConfig: {
          maxOutputTokens: 4096,
          // Off on Argon sends Google's default level, since thinking cannot be turned off.
          thinkingConfig: { thinkingLevel: "medium", includeThoughts: true },
        },
        safety_settings: [...ownSafety, ...safetySettings.slice(1)],
      });
      // Both spellings at once are sent exactly as the user wrote them, so nothing contradicts either list.
      const ownCamelSafety = [{ category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_ONLY_HIGH" }];
      await collectProviderOutput(provider, {
        model: "gemini-4-argon",
        reasoningEffort: "none",
        customParameters: { safety_settings: ownSafety, safetySettings: ownCamelSafety },
      });
      assert.deepEqual(body(1), {
        contents: [{ role: "user", parts: [{ text: "test" }] }],
        generationConfig: { maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "medium", includeThoughts: true } },
        safety_settings: ownSafety,
        safetySettings: ownCamelSafety,
      });

      // Gemini 3 is unchanged, byte for byte, apart from the safety settings every Gemini request now carries:
      // samplers, penalties, its trailing model turn and its levels all stay.
      // (3.1 Flash-Lite: 3.5 Flash is now routed to 3.6 Flash on the Gemini API and gets the strict rules below.)
      requests.length = 0;
      await collectProviderOutputForMessages(provider, prefilled, {
        model: "gemini-3.1-flash-lite",
        stream: true,
        ...samplers,
        reasoningEffort: "high",
        enableThinking: true,
      });
      await collectProviderOutput(provider, {
        model: "gemini-3.1-flash-lite",
        stream: false,
        ...samplers,
        reasoningEffort: "none",
      });
      await provider.chatComplete([{ role: "user", content: "test" }], {
        model: "gemini-3.1-flash-lite",
        ...samplers,
        reasoningEffort: "medium",
        enableThinking: true,
        tools: [diceTool],
        onToken: () => {},
      });
      assert.deepEqual(
        [requests[0]?.url, requests[2]?.url],
        kind === "google"
          ? [
              `${modelsUrl}/gemini-3.1-flash-lite:streamGenerateContent?alt=sse`,
              `${modelsUrl}/gemini-3.1-flash-lite:streamGenerateContent?alt=sse`,
            ]
          : [
              `${modelsUrl}/gemini-3.1-flash-lite:generateContent`,
              `${modelsUrl}/gemini-3.1-flash-lite:generateContent`,
            ],
        `${kind} Gemini 3 thinking turns keep their endpoint`,
      );
      assert.deepEqual(
        requests.map(({ raw }) => raw),
        [
          '{"contents":[{"role":"user","parts":[{"text":"test"}]},{"role":"model","parts":[{"text":"Once"}]}],"generationConfig":{"maxOutputTokens":4096,"thinkingConfig":{"thinkingLevel":"high","includeThoughts":true}},"safetySettings":[{"category":"HARM_CATEGORY_HARASSMENT","threshold":"OFF"},{"category":"HARM_CATEGORY_HATE_SPEECH","threshold":"OFF"},{"category":"HARM_CATEGORY_SEXUALLY_EXPLICIT","threshold":"OFF"},{"category":"HARM_CATEGORY_DANGEROUS_CONTENT","threshold":"OFF"}]}',
          '{"contents":[{"role":"user","parts":[{"text":"test"}]}],"generationConfig":{"maxOutputTokens":4096},"safetySettings":[{"category":"HARM_CATEGORY_HARASSMENT","threshold":"OFF"},{"category":"HARM_CATEGORY_HATE_SPEECH","threshold":"OFF"},{"category":"HARM_CATEGORY_SEXUALLY_EXPLICIT","threshold":"OFF"},{"category":"HARM_CATEGORY_DANGEROUS_CONTENT","threshold":"OFF"}]}',
          '{"contents":[{"role":"user","parts":[{"text":"test"}]}],"generationConfig":{"maxOutputTokens":4096,"thinkingConfig":{"thinkingLevel":"medium","includeThoughts":true}},"tools":[{"functionDeclarations":[{"name":"roll_dice","description":"Roll dice","parameters":{"type":"object","properties":{}}}]}],"safetySettings":[{"category":"HARM_CATEGORY_HARASSMENT","threshold":"OFF"},{"category":"HARM_CATEGORY_HATE_SPEECH","threshold":"OFF"},{"category":"HARM_CATEGORY_SEXUALLY_EXPLICIT","threshold":"OFF"},{"category":"HARM_CATEGORY_DANGEROUS_CONTENT","threshold":"OFF"}],"toolConfig":{"functionCallingConfig":{"mode":"AUTO"}}}',
        ],
        // Google: every general-use Gemini 3.x and 4.x model ignores temperature, top-k and top-p, and penalties are
        // unsupported (https://firebase.google.com/docs/ai-logic/model-parameters), so none of them are sent.
        `${kind} Gemini 3 request bodies leave out the samplers Gemini 3 ignores`,
      );

      // These models reject a final model turn and both penalties and ignore temperature, top-p and top-k (#7558).
      // https://ai.google.dev/gemini-api/docs/whats-new-gemini-3.6
      // https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-3-8-flash
      for (const model of [
        "gemini-3.5-flash-lite",
        "gemini-3.6-flash",
        "gemini-3.7-flash",
        "gemini-3.8-flash",
        "gemini-helium",
      ]) {
        requests.length = 0;
        const options = { model, ...samplers, reasoningEffort: "high" as const, enableThinking: true };
        await collectProviderOutputForMessages(provider, prefilled, { ...options, stream: false });
        await provider.chatComplete(prefilled, { ...options, tools: [diceTool] });
        for (const index of [0, 1]) {
          assert.deepEqual(
            [body(index).contents, body(index).generationConfig],
            [
              [
                { role: "user", parts: [{ text: "test" }] },
                { role: "model", parts: [{ text: "Once" }] },
                { role: "user", parts: [{ text: ASSISTANT_CONTINUATION_PROMPT }] },
              ],
              { maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "high", includeThoughts: true } },
            ],
            `${kind} ${model} ${index ? "tools round" : "chat"} must not end on a model turn or send samplers`,
          );
        }
      }

      // A past reply whose saved Gemini parts hold only a thought keeps its turn in chat(), as the tools round does.
      requests.length = 0;
      const thoughtOnly = [{ text: "plan", thought: true, thoughtSignature: "sig" }];
      await collectProviderOutputForMessages(
        provider,
        [
          { role: "user", content: "U1" },
          { role: "assistant", content: "", providerMetadata: { geminiParts: thoughtOnly } },
          { role: "user", content: "U2" },
        ],
        { model: "gemini-3.5-flash", stream: false },
      );
      assert.deepEqual(
        body(0).contents,
        [
          { role: "user", parts: [{ text: "U1" }] },
          { role: "model", parts: thoughtOnly },
          { role: "user", parts: [{ text: "U2" }] },
        ],
        `${kind} chat() must keep a saved thought-only model turn`,
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
    if (originalLocalUrls === undefined) delete process.env.PROVIDER_LOCAL_URLS_ENABLED;
    else process.env.PROVIDER_LOCAL_URLS_ENABLED = originalLocalUrls;
  }
}

// ── Gemini on OpenRouter and other OpenAI-compatible connections (#7558) ──
// Argon, Gemini 3.5 Flash-Lite and 3.6 to 3.8 Flash reject a request ending on a model turn and both penalties and
// ignore temperature, top-p and top-k, so a prefill or an empty Send after a reply gets the continuation turn native
// Google adds, and the samplers stay out (a custom endpoint keeps them). A user-message regeneration ends on its rewrite
// instruction, as on native Google. Mid-chat system messages (Post-Processing: Don't Apply) go to any Gemini as user
// turns in place. OpenRouter Gemini tool rounds send back the call's reasoning_details, while saved chat reasoning still
// stays out (#1097). Other bodies are pinned byte for byte.
// https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/guides/gemini-4-argon
// https://openrouter.ai/docs/guides/best-practices/reasoning-tokens
{
  const originalFetch = globalThis.fetch;
  const originalLocalUrls = process.env.PROVIDER_LOCAL_URLS_ENABLED;
  // The stub answers every request; the flag skips the DNS check, so nothing leaves the machine.
  process.env.PROVIDER_LOCAL_URLS_ENABLED = "true";
  const raws: string[] = [];
  let reply: Record<string, unknown> = { content: "Hi" };
  globalThis.fetch = async (_input, init) => {
    raws.push(String(init?.body));
    return new Response(JSON.stringify({ choices: [{ message: reply, finish_reason: "stop" }] }), {
      headers: { "content-type": "application/json" },
    });
  };
  const sent = (index: number) => JSON.parse(raws[index] ?? "null") as Record<string, unknown>;
  const samplers = { temperature: 0.7, topP: 0.9, topK: 40, frequencyPenalty: 0.3, presencePenalty: 0.4 };
  const options = { stream: false, ...samplers, reasoningEffort: "high" as const, enableThinking: true };
  const diceTool = {
    type: "function" as const,
    function: { name: "roll_dice", description: "Roll dice", parameters: { type: "object", properties: {} } },
  };
  // An empty Send after a reply in Roleplay ends on the reply; a preset prefill ends the same way.
  const endsOnReply: ChatMessage[] = [
    { role: "system", content: "main" },
    { role: "user", content: "U1" },
    { role: "assistant", content: "<last_message>A1</last_message>" },
  ];
  const continued = [
    { role: "system", content: "main" },
    { role: "user", content: "U1" },
    { role: "assistant", content: "<last_message>A1</last_message>" },
    { role: "user", content: ASSISTANT_CONTINUATION_PROMPT },
  ];
  const dontApply: ChatMessage[] = [
    { role: "system", content: "main" },
    { role: "user", content: "U1" },
    { role: "assistant", content: "A1" },
    { role: "system", content: "note" },
    { role: "user", content: "U2" },
    { role: "system", content: "post" },
  ];
  const make = (baseUrl: string, kind: string) =>
    new OpenAIProvider(baseUrl, "test", undefined, undefined, undefined, kind);
  const openRouter = make("https://openrouter.ai/api/v1", "openrouter");
  const nanoGpt = make("https://nano-gpt.com/api/v1", "nanogpt");
  const custom = make("https://gemini-gateway.example/v1", "custom");
  try {
    const allSamplers = { temperature: 0.7, top_p: 0.9, frequency_penalty: 0.3, presence_penalty: 0.4 };
    const cases = [
      [openRouter, "google/gemini-4-argon", {}],
      [nanoGpt, "google/gemini-4-argon", {}],
      [openRouter, "google/gemini-4-argon:online", {}],
      [openRouter, "google/gemini-helium:online", {}],
      [custom, "gemini-4-argon", allSamplers],
      [openRouter, "google/gemini-3.8-flash", {}],
      [openRouter, "google/gemini-3.6-flash:online", {}],
      [nanoGpt, "gemini-3.7-flash", {}],
      [custom, "gemini-3.5-flash-lite", allSamplers],
    ] as const;
    for (const [provider, model, sampling] of cases) {
      raws.length = 0;
      await collectProviderOutputForMessages(provider, endsOnReply, { model, ...options });
      await provider.chatComplete(endsOnReply, { model, ...options, tools: [diceTool] });
      for (const index of [0, 1]) {
        const body = sent(index);
        const round = index ? "tools round" : "chat";
        assert.deepEqual(body.messages, continued, `${model} ${round} must not end on a reply`);
        assert.deepEqual(
          Object.fromEntries(Object.keys(allSamplers).flatMap((key) => (key in body ? [[key, body[key]]] : []))),
          sampling,
          `${model} ${round} sends only the samplers it takes`,
        );
      }
    }

    // Don't Apply: system messages after the first turn go to Gemini as user turns, in place.
    raws.length = 0;
    await collectProviderOutputForMessages(openRouter, dontApply, { model: "google/gemini-3.5-flash", ...options });
    assert.deepEqual(sent(0).messages, [
      { role: "system", content: "main" },
      { role: "user", content: "U1" },
      { role: "assistant", content: "A1" },
      { role: "user", content: "note" },
      { role: "user", content: "U2" },
      { role: "user", content: "post" },
    ]);

    // Regenerating U2 as a swipe drops it from history. The route passes isGeminiModel(conn.model), so the request ends
    // on the rewrite instruction, not on A1 with a continuation turn that would save the AI's prose as the user's swipe.
    // gemini-user-regeneration.regression.ts proves that wiring through the real route.
    const rewrite = buildUserMessageRegenerationPromptFromSource({ role: "user", content: "U2" });
    for (const [provider, model] of [
      [openRouter, "google/gemini-3.8-flash"],
      [nanoGpt, "google/gemini-4-argon"],
      [custom, "gemini-3.6-flash"],
      [openRouter, "google/gemini-3.5-flash"],
    ] as const) {
      const regeneration: ChatMessage[] = [
        { role: "system", content: "main" },
        { role: "user", content: "U1" },
        { role: "assistant", content: "A1" },
      ];
      const tail = appendGenerationTailMessages(regeneration, {
        assistantPrefill: "",
        assistantReasoningPrefill: "",
        supportsAssistantReasoningPrefill: false,
        followUpIteration: 0,
        impersonate: false,
        isGoogleProvider: isGeminiModel(model),
        regenerateUserMessage: rewrite,
      });
      assert.equal(tail.googleUserRegenerationInjected, true, `${model} must take the rewrite instruction`);
      raws.length = 0;
      await collectProviderOutputForMessages(provider, regeneration, { model, ...options });
      assert.deepEqual(
        (sent(0).messages as unknown[]).slice(2),
        [
          { role: "assistant", content: "A1" },
          { role: "user", content: rewrite.content },
        ],
        `${model} user-message regeneration must end on the rewrite instruction`,
      );
    }
    assert.equal(isGeminiModel("meta-llama/llama-3.3-70b-instruct"), false);
    assert.equal(isGeminiModel("anthropic/claude-opus-5"), false);

    // Gemini 3.5 Flash, 3.1 Pro and other models keep their bodies, byte for byte.
    raws.length = 0;
    for (const model of [
      "google/gemini-3.5-flash",
      "google/gemini-3.1-pro-preview",
      "meta-llama/llama-3.3-70b-instruct",
    ]) {
      await collectProviderOutputForMessages(openRouter, endsOnReply, { model, ...options });
    }
    await collectProviderOutputForMessages(openRouter, dontApply, {
      model: "meta-llama/llama-3.3-70b-instruct",
      ...options,
    });
    assert.deepEqual(raws, [
      '{"model":"google/gemini-3.5-flash","messages":[{"role":"system","content":"main"},{"role":"user","content":"U1"},{"role":"assistant","content":"<last_message>A1</last_message>"}],"stream":false,"max_tokens":4096,"reasoning":{"effort":"high"}}',
      '{"model":"google/gemini-3.1-pro-preview","messages":[{"role":"system","content":"main"},{"role":"user","content":"U1"},{"role":"assistant","content":"<last_message>A1</last_message>"}],"stream":false,"max_tokens":4096,"reasoning":{"effort":"high"}}',
      '{"model":"meta-llama/llama-3.3-70b-instruct","messages":[{"role":"system","content":"main"},{"role":"user","content":"U1"},{"role":"assistant","content":"<last_message>A1</last_message>"}],"stream":false,"max_tokens":4096,"temperature":0.7,"top_p":0.9,"frequency_penalty":0.3,"presence_penalty":0.4,"reasoning":{"effort":"high"}}',
      '{"model":"meta-llama/llama-3.3-70b-instruct","messages":[{"role":"system","content":"main"},{"role":"user","content":"U1"},{"role":"assistant","content":"A1"},{"role":"system","content":"note"},{"role":"user","content":"U2"},{"role":"system","content":"post"}],"stream":false,"max_tokens":4096,"temperature":0.7,"top_p":0.9,"frequency_penalty":0.3,"presence_penalty":0.4,"reasoning":{"effort":"high"}}',
    ]);

    // A tools round returns the call with its reasoning_details; the next round sends them back unmodified.
    const details = [{ type: "reasoning.encrypted", format: "google-gemini-v1", data: "signature", id: "call_1" }];
    const call = { id: "call_1", type: "function", function: { name: "roll_dice", arguments: "{}" } };
    raws.length = 0;
    reply = { content: null, tool_calls: [call], reasoning: "Rolling.", reasoning_details: details };
    const round = await openRouter.chatComplete([{ role: "user", content: "Roll." }], {
      model: "google/gemini-3.5-flash",
      ...options,
      tools: [diceTool],
    });
    reply = { content: "Rolled 4." };
    await openRouter.chatComplete(
      [
        { role: "user", content: "Roll." },
        {
          role: "assistant",
          content: round.content ?? "",
          tool_calls: round.toolCalls,
          ...(round.providerMetadata ? { providerMetadata: round.providerMetadata } : {}),
        },
        { role: "tool", tool_call_id: "call_1", content: "4" },
      ],
      { model: "google/gemini-3.5-flash", ...options, tools: [diceTool] },
    );
    assert.deepEqual(
      (sent(1).messages as unknown[])[1],
      { role: "assistant", content: null, tool_calls: [call], reasoning_details: details },
      "an OpenRouter Gemini tool call must carry its reasoning_details into the next round",
    );
    // Gemini's own OpenAI-compatible endpoint, and proxies that pass it through, put the call's
    // thought signature on the call itself: it goes back on the call, or the round is refused with
    // "Function call is missing a thought_signature".
    const signed = {
      ...call,
      extra_content: { google: { thought_signature: "sig-1" } },
    };
    raws.length = 0;
    reply = { content: null, tool_calls: [signed] };
    const signedRound = await openRouter.chatComplete([{ role: "user", content: "Roll." }], {
      model: "gemini-3.5-flash",
      ...options,
      tools: [diceTool],
    });
    assert.deepEqual(signedRound.toolCalls, [signed], "the signature is kept on the call");
    reply = { content: "Rolled 4." };
    await openRouter.chatComplete(
      [
        { role: "user", content: "Roll." },
        { role: "assistant", content: "", tool_calls: signedRound.toolCalls },
        { role: "tool", tool_call_id: "call_1", content: "4" },
      ],
      { model: "gemini-3.5-flash", ...options, tools: [diceTool] },
    );
    assert.deepEqual(
      ((sent(1).messages as Array<{ tool_calls?: unknown }>)[1] ?? {}).tool_calls,
      [signed],
      "and sent back with it",
    );
    // Saved chat history still replays none (#1097), even when its reasoning reaches the provider.
    raws.length = 0;
    await collectProviderOutputForMessages(
      openRouter,
      [
        { role: "user", content: "U1" },
        { role: "assistant", content: "A1", providerMetadata: { reasoning_details: details } },
        { role: "user", content: "U2" },
      ],
      { model: "google/gemini-3.5-flash", ...options },
    );
    assert.deepEqual((sent(0).messages as unknown[])[1], { role: "assistant", content: "A1" });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalLocalUrls === undefined) delete process.env.PROVIDER_LOCAL_URLS_ENABLED;
    else process.env.PROVIDER_LOCAL_URLS_ENABLED = originalLocalUrls;
  }
}

// ── Gemini and Anthropic stream while tools are attached ──
// Both adapters used to buffer the whole generation the moment a tool was attached: Gemini
// hardwired the `:generateContent` endpoint, Anthropic hardcoded `stream: false`. The tool
// loop never asked for that — it passes onToken and no `stream` key — so a tools turn showed
// nothing until the round finished. These cases pin the streamed shape of both adapters.
{
  const rollDiceTool = {
    type: "function" as const,
    function: {
      name: "roll_dice",
      description: "Roll dice",
      parameters: { type: "object", properties: { notation: { type: "string" } } },
    },
  };
  const sseFrames = (frames: Array<Record<string, unknown>>) =>
    frames.map((frame) => `data: ${JSON.stringify(frame)}\n`).join("\n");

  // #5904: the official endpoint streams reasoning in both generation paths.
  // Keep the tail withheld until the token sink runs, so buffering cannot pass.
  const originalGoogleFetch = globalThis.fetch;
  try {
    for (const withTools of [false, true]) {
      let streamController: ReadableStreamDefaultController<Uint8Array>;
      const encoder = new TextEncoder();
      const thoughts: string[] = [];
      const tokens: string[] = [];
      let savedParts: unknown[] | undefined;
      globalThis.fetch = async (input) => {
        assert.match(
          String(input),
          /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-2\.5-flash:streamGenerateContent\?alt=sse$/u,
        );
        return new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              streamController = controller;
              controller.enqueue(
                encoder.encode(
                  sseFrames([
                    { candidates: [{ content: { parts: [{ text: "Thinking", thought: true }] } }] },
                    { candidates: [{ content: { parts: [{ text: "Answer" }] } }] },
                  ]),
                ),
              );
            },
          }),
          { headers: { "content-type": "text/event-stream" } },
        );
      };
      const google = new GoogleProvider("https://generativelanguage.googleapis.com", "test");
      const result = await google.chatComplete([{ role: "user", content: "reason" }], {
        model: "gemini-2.5-flash",
        stream: true,
        reasoningEffort: "high",
        signal: AbortSignal.timeout(3000),
        onResponseParts: (parts) => {
          savedParts = parts;
        },
        ...(withTools ? { tools: [rollDiceTool] } : {}),
        onThinking: (chunk) => {
          thoughts.push(chunk);
        },
        onToken: (chunk) => {
          tokens.push(chunk);
          streamController.enqueue(
            encoder.encode(
              sseFrames([
                {
                  candidates: [
                    {
                      content: {
                        parts: [
                          { thoughtSignature: "thought-signature" },
                          ...(withTools
                            ? [
                                {
                                  functionCall: { name: "roll_dice", args: { notation: "1d20" } },
                                  thoughtSignature: "call-signature",
                                },
                              ]
                            : []),
                        ],
                      },
                      finishReason: "STOP",
                    },
                  ],
                },
              ]),
            ),
          );
          streamController.close();
        },
      });
      assert.deepEqual(thoughts, ["Thinking"]);
      assert.deepEqual(tokens, ["Answer"]);
      assert.equal(result.content, "Answer");
      assert.match(JSON.stringify(result.providerMetadata?.geminiParts ?? savedParts), /thought-signature/u);
      if (withTools) {
        assert.equal(result.toolCalls[0]?.function.name, "roll_dice");
        assert.match(JSON.stringify(result.providerMetadata?.geminiParts), /call-signature/u);
      }
    }
    // A call-only round whose signature streams on a part of its own: the replayed call carries it.
    globalThis.fetch = async () =>
      new Response(
        sseFrames([
          { candidates: [{ content: { parts: [{ text: "", thoughtSignature: "lone-signature" }] } }] },
          {
            candidates: [
              {
                content: { parts: [{ functionCall: { name: "roll_dice", args: { notation: "1d20" } } }] },
                finishReason: "STOP",
              },
            ],
          },
        ]),
        { headers: { "content-type": "text/event-stream" } },
      );
    {
      const result = await new GoogleProvider("https://generativelanguage.googleapis.com", "test").chatComplete(
        [{ role: "user", content: "roll" }],
        {
          model: "gemini-3-pro-preview",
          stream: true,
          reasoningEffort: "high",
          tools: [rollDiceTool],
          signal: AbortSignal.timeout(3000),
        },
      );
      const parts = (result.providerMetadata?.geminiParts ?? []) as Array<Record<string, unknown>>;
      const call = parts.find((part) => part.functionCall);
      assert.equal(result.toolCalls[0]?.function.name, "roll_dice");
      assert.equal(call?.thoughtSignature, "lone-signature", JSON.stringify(parts));
    }
    let cancelled = false;
    globalThis.fetch = async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(
              new TextEncoder().encode(
                sseFrames([{ candidates: [{ content: { parts: [{ text: "First chunk" }] } }] }]),
              ),
            );
          },
          cancel() {
            cancelled = true;
          },
        }),
        { headers: { "content-type": "text/event-stream" } },
      );
    const iterator = new GoogleProvider("https://generativelanguage.googleapis.com", "test").chat(
      [{ role: "user", content: "reason" }],
      { model: "gemini-2.5-flash", reasoningEffort: "high", stream: true, signal: AbortSignal.timeout(3000) },
    );
    assert.equal((await iterator.next()).value, "First chunk");
    await iterator.return(undefined);
    assert.equal(cancelled, true, "Stopping a thinking stream must release its still-open response body");
  } finally {
    globalThis.fetch = originalGoogleFetch;
  }

  // Explicit debug logs the final serialized provider body, but not auth headers.
  const priorWarn = logger.warn;
  const priorLevel = logger.level;
  const priorDebugAgents = process.env.DEBUG_AGENTS;
  const promptLogs: unknown[][] = [];
  let sentBody: unknown;
  const loggingServer = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    sentBody = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    response.writeHead(200, { "content-type": "text/event-stream" });
    const frames =
      request.url === "/messages"
        ? [
            { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Done" } },
            { type: "message_stop" },
          ]
        : [{ candidates: [{ content: { parts: [{ text: "Done" }] }, finishReason: "STOP" }] }];
    response.end(sseFrames(frames));
  });
  await new Promise<void>((resolve) => loggingServer.listen(0, "127.0.0.1", resolve));
  try {
    logger.level = "warn";
    logger.warn = ((...args: unknown[]) => {
      promptLogs.push(args);
    }) as typeof logger.warn;
    const address = loggingServer.address();
    if (!address || typeof address === "string") throw new Error("Prompt logging fixture did not bind");
    for (const Provider of [AnthropicProvider, GoogleProvider]) {
      const provider = new Provider(`http://127.0.0.1:${address.port}`, "synthetic-auth-marker");
      for (const debug of ["off", "ui", "agents"]) {
        process.env.DEBUG_AGENTS = debug === "agents" ? "true" : "false";
        promptLogs.length = 0;
        await provider.chatComplete([{ role: "user", content: "Synthetic tool prompt" }], {
          model: Provider === AnthropicProvider ? "claude-sonnet-4-20250514" : "gemini-2.0-flash",
          tools: [rollDiceTool],
          debugMode: debug === "ui",
          customParameters: { temperature: 0.42 },
          onToken: () => {},
        });
        assert.equal(promptLogs.length, debug === "off" ? 0 : 1);
        if (debug !== "off") {
          assert.equal(
            String(promptLogs[0]![1]),
            String(debugJson(sentBody)),
            "debug logs include final parameter/tool shaping",
          );
          assert.ok(!JSON.stringify(promptLogs).includes("synthetic-auth-marker"), "auth headers are not prompt data");
        }
      }
    }
  } finally {
    logger.warn = priorWarn;
    logger.level = priorLevel;
    if (priorDebugAgents === undefined) delete process.env.DEBUG_AGENTS;
    else process.env.DEBUG_AGENTS = priorDebugAgents;
    await new Promise<void>((resolve) => loggingServer.close(() => resolve()));
  }

  // Keep the upstream body open: errors and cancellation must release it without
  // waiting for the provider/proxy to finish sending the turn.
  for (const providerName of ["Gemini", "Anthropic"] as const) {
    for (const outcome of ["provider-error", "sink-error", "abort"] as const) {
      let upstreamClosed = false;
      let closed!: () => void;
      const closeReceived = new Promise<void>((resolve) => {
        closed = resolve;
      });
      const server = createServer(async (request, response) => {
        for await (const _chunk of request) {
          /* Drain the request before replying. */
        }
        response.on("close", () => {
          upstreamClosed = true;
          closed();
        });
        response.writeHead(200, { "content-type": "text/event-stream" });
        const frames =
          outcome === "provider-error"
            ? [{ type: "error", error: { type: "api_error", message: "upstream failed" } }]
            : providerName === "Gemini"
              ? [
                  {
                    candidates: [
                      {
                        content: {
                          parts: [
                            { functionCall: { name: "roll_dice", args: { notation: "1d20" } } },
                            { text: "Partial turn." },
                          ],
                        },
                      },
                    ],
                  },
                ]
              : [
                  {
                    type: "content_block_start",
                    index: 0,
                    content_block: { type: "tool_use", id: "toolu_abort", name: "roll_dice" },
                  },
                  {
                    type: "content_block_delta",
                    index: 0,
                    delta: { type: "input_json_delta", partial_json: '{"notation":"1d20"}' },
                  },
                  { type: "content_block_start", index: 1, content_block: { type: "text" } },
                  { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: "Partial turn." } },
                ];
        response.write(sseFrames(frames));
      });
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      const controller = new AbortController();
      let closeTimeout: ReturnType<typeof setTimeout> | undefined;
      try {
        const address = server.address();
        assert.ok(address && typeof address === "object");
        const baseUrl = `http://127.0.0.1:${address.port}`;
        const provider =
          providerName === "Gemini" ? new GoogleProvider(baseUrl, "test") : new AnthropicProvider(baseUrl, "test");
        const completion = provider.chatComplete([{ role: "user", content: "roll" }], {
          model: providerName === "Gemini" ? "gemini-2.0-flash" : "claude-opus-5",
          tools: [rollDiceTool],
          signal: controller.signal,
          onToken: async () => {
            if (outcome === "sink-error") throw new Error("sink failed");
            controller.abort();
          },
        });
        if (outcome === "abort") {
          const result = await completion;
          assert.equal(
            result.finishReason,
            "abort",
            `${providerName}: stopping a partial tool turn must not report success`,
          );
          assert.equal(result.content, "Partial turn.");
        } else {
          await assert.rejects(completion, outcome === "sink-error" ? /sink failed/ : /upstream failed/);
        }
        await Promise.race([
          closeReceived,
          new Promise<void>((resolve) => {
            closeTimeout = setTimeout(resolve, 1000);
          }),
        ]);
        assert.ok(upstreamClosed, `${providerName}: ${outcome} must cancel the still-open upstream stream`);
      } finally {
        clearTimeout(closeTimeout);
        controller.abort();
        server.closeAllConnections();
        await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
      }
    }
  }

  // ── Gemini ──
  let geminiStreamFrames: Array<Record<string, unknown>> = [];
  const geminiBufferedBody = {
    candidates: [
      {
        content: {
          parts: [{ text: "Buffered narration." }, { functionCall: { name: "roll_dice", args: { notation: "1d20" } } }],
        },
        finishReason: "STOP",
      },
    ],
    usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 3, totalTokenCount: 10 },
  };
  const geminiRequestUrls: string[] = [];
  const geminiRequestBodies: Array<Record<string, unknown>> = [];
  const geminiServer = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    geminiRequestBodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>);
    const url = request.url ?? "";
    geminiRequestUrls.push(url);
    if (url.includes("streamGenerateContent")) {
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(sseFrames(geminiStreamFrames));
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(geminiBufferedBody));
  });
  await new Promise<void>((resolve) => geminiServer.listen(0, "127.0.0.1", resolve));
  try {
    const geminiAddress = geminiServer.address();
    assert.ok(geminiAddress && typeof geminiAddress === "object");
    const gemini = new GoogleProvider(`http://127.0.0.1:${geminiAddress.port}`, "test");

    // Prose streams live, then a functionCall arriving in a later frame is collected.
    geminiStreamFrames = [
      { candidates: [{ content: { parts: [{ text: "The die " }] } }] },
      { candidates: [{ content: { parts: [{ text: "leaves your hand." }] } }] },
      {
        candidates: [
          {
            content: {
              parts: [
                {
                  functionCall: { name: "roll_dice", args: { notation: "1d20" } },
                  thoughtSignature: "sig-1",
                },
              ],
            },
            finishReason: "STOP",
          },
        ],
        usageMetadata: { promptTokenCount: 11, candidatesTokenCount: 4, totalTokenCount: 15 },
      },
    ];
    let geminiTokens: string[] = [];
    let geminiResult = await gemini.chatComplete([{ role: "user", content: "roll" }], {
      model: "gemini-2.0-flash",
      tools: [rollDiceTool],
      onToken: (chunk) => {
        geminiTokens.push(chunk);
      },
    });
    assert.match(
      geminiRequestUrls.at(-1) ?? "",
      /:streamGenerateContent\?alt=sse$/,
      "a Gemini tools round with a token sink must use the SSE streaming endpoint",
    );
    assert.deepEqual(
      geminiTokens,
      ["The die ", "leaves your hand."],
      "Gemini prose must reach onToken per frame, not once after the whole generation",
    );
    assert.equal(geminiResult.content, "The die leaves your hand.");
    assert.equal(geminiResult.finishReason, "tool_calls");
    assert.deepEqual(
      geminiResult.toolCalls.map((call) => [call.function.name, call.function.arguments]),
      [["roll_dice", '{"notation":"1d20"}']],
      "a functionCall part arriving in its own SSE frame must survive",
    );
    assert.deepEqual(
      geminiResult.providerMetadata?.geminiParts,
      [
        { text: "The die leaves your hand." },
        { functionCall: { name: "roll_dice", args: { notation: "1d20" } }, thoughtSignature: "sig-1" },
      ],
      "the streamed tools round must return replayable parts, signature attached to the call",
    );
    assert.equal(geminiResult.usage?.totalTokens, 15);

    // Round two, assembled exactly as the tool loop assembles it (generate.routes.ts:6549-6554
    // then :6677-6683). The assistant message carries both the stored parts and the tool calls,
    // and formatGoogleContents returns early on the stored parts — so the call id → name map
    // has to be filled before that branch. Gemini pairs a functionResponse to its functionCall
    // by name; a result labelled "tool_result" reads as a reply from a function nobody called.
    geminiStreamFrames = [
      { candidates: [{ content: { parts: [{ text: "You rolled a 17." }] }, finishReason: "STOP" }] },
    ];
    geminiTokens = [];
    await gemini.chatComplete(
      [
        { role: "user", content: "roll" },
        {
          role: "assistant",
          content: geminiResult.content ?? "",
          tool_calls: geminiResult.toolCalls,
          ...(geminiResult.providerMetadata ? { providerMetadata: geminiResult.providerMetadata } : {}),
        },
        { role: "tool", content: '{"total":17}', tool_call_id: geminiResult.toolCalls[0]!.id },
      ],
      {
        model: "gemini-2.0-flash",
        tools: [rollDiceTool],
        onToken: (chunk) => {
          geminiTokens.push(chunk);
        },
      },
    );
    const replayedContents = (geminiRequestBodies.at(-1)?.contents ?? []) as Array<{
      role: string;
      parts: Array<Record<string, unknown>>;
    }>;
    assert.deepEqual(
      replayedContents.at(-2)?.parts,
      geminiResult.providerMetadata?.geminiParts,
      "the assistant turn must replay its stored parts verbatim, thought signatures included",
    );
    assert.deepEqual(
      replayedContents.at(-1)?.parts,
      [{ functionResponse: { name: "roll_dice", response: { total: 17 } } }],
      "a tool result must be named for the function that produced it, never `tool_result`",
    );
    assert.deepEqual(geminiTokens, ["You rolled a 17."], "the round after a tool result streams too");

    // Provider-issued ids must pair each result with its call, even when two calls
    // use the same function. Cover both raw-part replay and the fallback serializer.
    const identifiedParts = ["roll-first", "roll-second"].map((id) => ({
      functionCall: { id, name: "roll_dice", args: { notation: "1d20" } },
      thoughtSignature: `signature-${id}`,
    }));
    geminiStreamFrames = [{ candidates: [{ content: { parts: identifiedParts }, finishReason: "STOP" }] }];
    const identifiedResult = await gemini.chatComplete([{ role: "user", content: "roll twice" }], {
      model: "gemini-2.0-flash",
      tools: [rollDiceTool],
      onToken: () => {},
    });
    geminiStreamFrames = [
      { candidates: [{ content: { parts: [{ text: "Both rolls landed." }] }, finishReason: "STOP" }] },
    ];
    for (const replayMetadata of [true, false]) {
      await gemini.chatComplete(
        [
          { role: "user", content: "roll twice" },
          {
            role: "assistant",
            content: "",
            tool_calls: identifiedResult.toolCalls,
            ...(replayMetadata ? { providerMetadata: identifiedResult.providerMetadata } : {}),
          },
          ...identifiedResult.toolCalls.map((call, index): ChatMessage => ({
            role: "tool",
            tool_call_id: call.id,
            content: JSON.stringify({ total: 17 + index }),
          })),
        ],
        { model: "gemini-2.0-flash", tools: [rollDiceTool], onToken: () => {} },
      );
      const contents = geminiRequestBodies.at(-1)!.contents as Array<{ parts: unknown[] }>;
      assert.deepEqual(
        contents[1]!.parts,
        replayMetadata ? identifiedParts : identifiedParts.map(({ functionCall }) => ({ functionCall })),
        "both serialization paths must retain the provider's function-call ids",
      );
      // Both results go back in one user turn, in call order (Google's parallel-call rule, #9552).
      assert.deepEqual(
        contents.slice(2).map(({ parts }) => parts),
        [
          ["roll-first", "roll-second"].map((id, index) => ({
            functionResponse: { id, name: "roll_dice", response: { total: 17 + index } },
          })),
        ],
        "each functionResponse must include the matching provider-issued id, all in one user turn",
      );
    }
    // Results of different rounds stay in their own turns, and a result never joins a text turn.
    await gemini.chatComplete(
      [
        { role: "user", content: "roll twice" },
        { role: "assistant", content: "", tool_calls: identifiedResult.toolCalls },
        ...identifiedResult.toolCalls.map((call): ChatMessage => ({
          role: "tool",
          tool_call_id: call.id,
          content: "{}",
        })),
        {
          role: "assistant",
          content: "",
          tool_calls: [{ id: "roll-third", type: "function", function: { name: "roll_dice", arguments: "{}" } }],
        },
        { role: "tool", tool_call_id: "roll-third", content: "{}" },
        { role: "user", content: "and once more" },
        { role: "tool", tool_call_id: "roll-orphan", content: "{}" },
      ],
      { model: "gemini-2.0-flash", tools: [rollDiceTool], onToken: () => {} },
    );
    assert.deepEqual(
      (geminiRequestBodies.at(-1)!.contents as Array<{ role: string; parts: Array<Record<string, unknown>> }>).map(
        ({ role, parts }) => `${role}:${parts.map((part) => Object.keys(part)[0]).join("+")}`,
      ),
      [
        "user:text",
        "model:functionCall+functionCall",
        "user:functionResponse+functionResponse",
        "model:functionCall",
        "user:functionResponse",
        "user:text",
        "user:functionResponse",
      ],
      "only consecutive results after one model turn share a user turn",
    );

    // Two calls in one response with no ids of their own: the synthesized fallback ids are
    // built from a running index, so they must not collide.
    geminiStreamFrames = [
      {
        candidates: [
          {
            content: {
              parts: [
                { functionCall: { name: "roll_dice", args: { notation: "1d20" } } },
                { functionCall: { name: "roll_dice", args: { notation: "2d6" } } },
              ],
            },
            finishReason: "STOP",
          },
        ],
      },
    ];
    geminiResult = await gemini.chatComplete([{ role: "user", content: "roll twice" }], {
      model: "gemini-2.0-flash",
      tools: [rollDiceTool],
      onToken: () => {},
    });
    // Asserted on the index suffix rather than plain inequality: the fallback id also carries
    // Date.now(), which would usually differ on its own and let a fixed index pass by luck.
    assert.deepEqual(
      geminiResult.toolCalls.map((call) => call.id.replace(/^gemini_tool_\d+/, "")),
      ["_0", "_1"],
      "id-less parallel functionCall parts must get distinct synthesized ids from the running index",
    );
    assert.deepEqual(
      geminiResult.toolCalls.map((call) => call.function.arguments),
      ['{"notation":"1d20"}', '{"notation":"2d6"}'],
    );

    // A tool-only round carries no prose at all. chat()'s `!responseText` guard, ported as-is,
    // would have ended it: this path clears the guard on tool calls instead.
    geminiStreamFrames = [
      {
        candidates: [
          {
            content: { parts: [{ functionCall: { name: "roll_dice", args: { notation: "2d6" } } }] },
            finishReason: "STOP",
          },
        ],
      },
    ];
    geminiTokens = [];
    geminiResult = await gemini.chatComplete([{ role: "user", content: "roll" }], {
      model: "gemini-2.0-flash",
      tools: [rollDiceTool],
      onToken: (chunk) => {
        geminiTokens.push(chunk);
      },
    });
    assert.equal(geminiResult.content, null, "a text-free Gemini tools round must not be an error");
    assert.deepEqual(geminiTokens, []);
    assert.deepEqual(
      geminiResult.toolCalls.map((call) => call.function.name),
      ["roll_dice"],
    );
    assert.equal(geminiResult.finishReason, "tool_calls");

    // Tools attached, none called: the turn still streams.
    geminiStreamFrames = [
      { candidates: [{ content: { parts: [{ text: "No roll " }] } }] },
      { candidates: [{ content: { parts: [{ text: "needed." }] }, finishReason: "STOP" }] },
    ];
    geminiTokens = [];
    geminiResult = await gemini.chatComplete([{ role: "user", content: "talk" }], {
      model: "gemini-2.0-flash",
      tools: [rollDiceTool],
      onToken: (chunk) => {
        geminiTokens.push(chunk);
      },
    });
    assert.deepEqual(geminiTokens, ["No roll ", "needed."], "an unused tool must not re-buffer the turn");
    assert.equal(geminiResult.content, "No roll needed.");
    assert.deepEqual(geminiResult.toolCalls, []);
    assert.equal(geminiResult.finishReason, "stop");

    // Thinking stays buffered: proxies strip thought parts from SSE but return them whole.
    geminiTokens = [];
    geminiResult = await gemini.chatComplete([{ role: "user", content: "roll" }], {
      model: "gemini-2.5-flash",
      reasoningEffort: "high",
      tools: [rollDiceTool],
      onToken: (chunk) => {
        geminiTokens.push(chunk);
      },
    });
    assert.match(
      geminiRequestUrls.at(-1) ?? "",
      /:generateContent$/,
      "Gemini thinking turns must keep the buffered endpoint even with tools attached",
    );
    assert.deepEqual(
      geminiTokens,
      ["Buffered narration."],
      "the buffered path still delivers its text in one onToken call",
    );
    assert.deepEqual(
      geminiResult.providerMetadata?.geminiParts,
      geminiBufferedBody.candidates[0]!.content.parts,
      "the buffered tools round returns its raw parts for replay too",
    );

    // Quiet agent tool rounds still request upstream streaming for inactivity tracking.
    geminiResult = await gemini.chatComplete([{ role: "user", content: "roll" }], {
      model: "gemini-2.0-flash",
      stream: true,
      tools: [rollDiceTool],
    });
    assert.match(
      geminiRequestUrls.at(-1) ?? "",
      /:streamGenerateContent\?alt=sse$/,
      "an explicitly streamed tools call does not require an onToken sink",
    );
    assert.equal(geminiResult.content, "No roll needed.");
    assert.deepEqual(geminiResult.toolCalls, []);
  } finally {
    await new Promise<void>((resolve, reject) => geminiServer.close((error) => (error ? reject(error) : resolve())));
  }

  // ── Anthropic ──
  let anthropicStreamFrames: Array<Record<string, unknown>> = [];
  // When set, the stub writes only the leading frames, waits, then writes the rest — so a
  // case can prove the provider saw the head before the body finished.
  let anthropicTailGate: { headFrames: number; wait: () => Promise<void> } | null = null;
  const anthropicToolRequestBodies: Array<Record<string, unknown>> = [];
  const anthropicToolServer = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
    anthropicToolRequestBodies.push(body);
    if (body.stream !== true) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          content: [
            { type: "text", text: "Buffered narration." },
            { type: "tool_use", id: "toolu_buffered", name: "roll_dice", input: { notation: "1d20" } },
          ],
          stop_reason: "tool_use",
          usage: { input_tokens: 7, output_tokens: 3 },
        }),
      );
      return;
    }
    response.writeHead(200, { "content-type": "text/event-stream" });
    if (anthropicTailGate) {
      const gate = anthropicTailGate;
      response.write(sseFrames(anthropicStreamFrames.slice(0, gate.headFrames)));
      await gate.wait();
      response.end(sseFrames(anthropicStreamFrames.slice(gate.headFrames)));
      return;
    }
    // Split the payload mid-line so the reader has to re-join a partial SSE frame.
    const payload = sseFrames(anthropicStreamFrames);
    const split = Math.floor(payload.length / 2);
    response.write(payload.slice(0, split));
    setTimeout(() => response.end(payload.slice(split)), 10);
  });
  await new Promise<void>((resolve) => anthropicToolServer.listen(0, "127.0.0.1", resolve));
  try {
    const anthropicAddress = anthropicToolServer.address();
    assert.ok(anthropicAddress && typeof anthropicAddress === "object");
    const anthropic = new AnthropicProvider(`http://127.0.0.1:${anthropicAddress.port}`, "test");

    // Prose streams live, then tool_use input arrives as input_json_delta fragments that
    // split a JSON key across two frames.
    anthropicStreamFrames = [
      { type: "message_start", message: { usage: { input_tokens: 12, output_tokens: 0 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Rolling" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: " for you." } },
      { type: "content_block_stop", index: 0 },
      {
        type: "content_block_start",
        index: 1,
        content_block: { type: "tool_use", id: "toolu_1", name: "roll_dice" },
      },
      { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"notat' } },
      { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: 'ion":"1d20"}' } },
      { type: "content_block_stop", index: 1 },
      { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 9 } },
      { type: "message_stop" },
    ];
    let anthropicTokens: string[] = [];
    let anthropicResult = await anthropic.chatComplete([{ role: "user", content: "roll" }], {
      model: "claude-opus-5",
      tools: [rollDiceTool],
      onToken: (chunk) => {
        anthropicTokens.push(chunk);
      },
    });
    assert.equal(
      anthropicToolRequestBodies.at(-1)?.stream,
      true,
      "an Anthropic tools round with a token sink must request a stream",
    );
    assert.deepEqual(
      anthropicTokens,
      ["Rolling", " for you."],
      "Anthropic prose must reach onToken per delta, not once after the whole generation",
    );
    assert.equal(anthropicResult.content, "Rolling for you.");
    assert.equal(anthropicResult.finishReason, "tool_calls");
    assert.deepEqual(
      anthropicResult.toolCalls.map((call) => [call.id, call.function.name, call.function.arguments]),
      [["toolu_1", "roll_dice", '{"notation":"1d20"}']],
      "input_json_delta fragments split across frames must reassemble into one argument object",
    );
    assert.deepEqual(anthropicResult.usage, { promptTokens: 12, completionTokens: 9, totalTokens: 21 });

    // Two tool_use blocks open at once, deltas interleaved: accumulation must be index-keyed.
    anthropicStreamFrames = [
      { type: "message_start", message: { usage: { input_tokens: 4, output_tokens: 0 } } },
      {
        type: "content_block_start",
        index: 0,
        content_block: { type: "tool_use", id: "toolu_a", name: "roll_dice" },
      },
      {
        type: "content_block_start",
        index: 1,
        content_block: { type: "tool_use", id: "toolu_b", name: "roll_dice" },
      },
      {
        type: "content_block_delta",
        index: 1,
        delta: { type: "input_json_delta", partial_json: '{"notation":"2d6"}' },
      },
      {
        type: "content_block_delta",
        index: 0,
        delta: { type: "input_json_delta", partial_json: '{"notation":"1d20"}' },
      },
      { type: "content_block_stop", index: 0 },
      { type: "content_block_stop", index: 1 },
      { type: "message_delta", delta: { stop_reason: "tool_use" }, usage: { output_tokens: 5 } },
      { type: "message_stop" },
    ];
    anthropicTokens = [];
    anthropicResult = await anthropic.chatComplete([{ role: "user", content: "roll twice" }], {
      model: "claude-opus-5",
      tools: [rollDiceTool],
      onToken: (chunk) => {
        anthropicTokens.push(chunk);
      },
    });
    assert.equal(anthropicResult.content, null, "a text-free Anthropic tools round must not be an error");
    assert.deepEqual(anthropicTokens, []);
    assert.deepEqual(
      anthropicResult.toolCalls.map((call) => [call.id, call.function.arguments]),
      [
        ["toolu_a", '{"notation":"1d20"}'],
        ["toolu_b", '{"notation":"2d6"}'],
      ],
      "interleaved parallel tool_use deltas must stay bound to their own content-block index",
    );

    // A tool-only round that never sends a message_delta: the empty-text guard has to clear
    // on the collected tool calls, not lean on a stop_reason arriving to clear it first.
    anthropicStreamFrames = [
      { type: "message_start", message: { usage: { input_tokens: 6, output_tokens: 0 } } },
      {
        type: "content_block_start",
        index: 0,
        content_block: { type: "tool_use", id: "toolu_c", name: "roll_dice" },
      },
      {
        type: "content_block_delta",
        index: 0,
        delta: { type: "input_json_delta", partial_json: '{"notation":"1d4"}' },
      },
      { type: "content_block_stop", index: 0 },
      { type: "message_stop" },
    ];
    anthropicResult = await anthropic.chatComplete([{ role: "user", content: "roll" }], {
      model: "claude-opus-5",
      tools: [rollDiceTool],
      onToken: () => {},
    });
    assert.equal(anthropicResult.content, null);
    assert.deepEqual(
      anthropicResult.toolCalls.map((call) => [call.id, call.function.arguments]),
      [["toolu_c", '{"notation":"1d4"}']],
      "a tool call with no stop_reason behind it must be returned, not thrown away as empty",
    );
    assert.equal(anthropicResult.finishReason, "tool_calls");

    // Delivery has to be progressive, not just parsed progressively: safeFetch's buffered
    // mode drains the entire body before the provider reads a byte, so `bufferResponse` must
    // follow `useStream` or the turn arrives in one lump with the SSE parser none the wiser.
    // The stub holds the tail of the stream until the first token lands.
    anthropicStreamFrames = [
      { type: "message_start", message: { usage: { input_tokens: 5, output_tokens: 0 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "First." } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: " Second." } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 4 } },
      { type: "message_stop" },
    ];
    let firstTokenArrived = false;
    let tailFollowedFirstToken = false;
    let releaseTail = () => {};
    const tailRelease = new Promise<void>((resolve) => {
      releaseTail = resolve;
    });
    anthropicTailGate = {
      headFrames: 3,
      wait: async () => {
        // Bounded, so a buffered read fails this assertion instead of hanging the lane.
        await Promise.race([tailRelease, new Promise<void>((resolve) => setTimeout(resolve, 2000))]);
        tailFollowedFirstToken = firstTokenArrived;
      },
    };
    anthropicTokens = [];
    try {
      anthropicResult = await anthropic.chatComplete([{ role: "user", content: "talk" }], {
        model: "claude-opus-5",
        tools: [rollDiceTool],
        onToken: (chunk) => {
          anthropicTokens.push(chunk);
          firstTokenArrived = true;
          releaseTail();
        },
      });
    } finally {
      anthropicTailGate = null;
    }
    assert.ok(
      tailFollowedFirstToken,
      "a streamed tools round must reach onToken before the response body ends — bufferResponse must follow useStream",
    );
    assert.deepEqual(anthropicTokens, ["First.", " Second."]);
    assert.equal(anthropicResult.content, "First. Second.");

    // Tools attached, none called: the turn still streams.
    anthropicStreamFrames = [
      { type: "message_start", message: { usage: { input_tokens: 3, output_tokens: 0 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "No roll " } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "needed." } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn" }, usage: { output_tokens: 4 } },
      { type: "message_stop" },
    ];
    anthropicTokens = [];
    anthropicResult = await anthropic.chatComplete([{ role: "user", content: "talk" }], {
      model: "claude-opus-5",
      tools: [rollDiceTool],
      onToken: (chunk) => {
        anthropicTokens.push(chunk);
      },
    });
    assert.deepEqual(anthropicTokens, ["No roll ", "needed."], "an unused tool must not re-buffer the turn");
    assert.equal(anthropicResult.content, "No roll needed.");
    assert.deepEqual(anthropicResult.toolCalls, []);
    assert.equal(anthropicResult.finishReason, "end_turn");

    // Quiet agent tool rounds still request upstream streaming for inactivity tracking.
    anthropicResult = await anthropic.chatComplete([{ role: "user", content: "roll" }], {
      model: "claude-opus-5",
      stream: true,
      tools: [rollDiceTool],
    });
    assert.equal(
      anthropicToolRequestBodies.at(-1)?.stream,
      true,
      "an explicitly streamed tools call does not require an onToken sink",
    );
    assert.equal(anthropicResult.content, "No roll needed.");
    assert.deepEqual(anthropicResult.toolCalls, []);
  } finally {
    await new Promise<void>((resolve, reject) =>
      anthropicToolServer.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

// #7457: strict Mistral-family templates on llama.cpp reject consecutive same-role turns. The request is retried once
// with the turns merged; endpoints that accept the original request never see a change.
{
  type WireMessage = { role: string; content: unknown; tool_calls?: unknown; prefix?: boolean };
  const strictTemplateBodies: Array<{ messages: WireMessage[]; stream?: boolean }> = [];
  let enforceAlternation = true;
  const strictTemplateServer = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as (typeof strictTemplateBodies)[number];
    strictTemplateBodies.push(body);
    const reject = (message: string) => {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { code: 400, message, type: "invalid_request_error" } }));
    };
    // llama.cpp's order: its prefill check runs first and takes a final assistant message off as the prefill.
    const last = body.messages.at(-1);
    const rendered = last?.role === "assistant" ? body.messages.slice(0, -1) : body.messages;
    if (enforceAlternation && last?.role === "assistant" && rendered.at(-1)?.role === "assistant") {
      reject("Cannot have 2 or more assistant messages at the end of the list.");
      return;
    }
    // The Mistral v3 Tekken template check: optional leading system, then user/assistant from user; tool turns skipped.
    const turns = rendered
      .slice(rendered[0]?.role === "system" ? 1 : 0)
      .filter((message) => message.role !== "tool" && !message.tool_calls);
    if (enforceAlternation && !turns.every((message, index) => (message.role === "user") === (index % 2 === 0))) {
      reject(
        'Unable to generate parser for this template. Automatic parser generation failed: While executing CallExpression at line 18, column 32 raise_exception("After the optional system message, con... Error: Jinja Exception: After the optional system message, conversation roles must alternate user/assistant/user/assistant/...',
      );
      return;
    }
    // Mistral repeats a `prefix: true` assistant message at the start of its reply.
    const reply = `${last?.prefix === true ? String(last.content) : ""}merged`;
    if (body.stream) {
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(`data: ${JSON.stringify({ choices: [{ delta: { content: reply } }] })}\n\ndata: [DONE]\n\n`);
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ choices: [{ message: { content: reply }, finish_reason: "stop" }] }));
  });
  await new Promise<void>((resolve) => strictTemplateServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = strictTemplateServer.address();
    assert.ok(address && typeof address === "object");
    const provider = new OpenAIProvider(`http://127.0.0.1:${address.port}/v1`, "", undefined, null, null, "custom");
    const image = "data:image/png;base64,AAAA";
    const nonAlternating: ChatMessage[] = [
      { role: "system", content: "Rules." },
      { role: "system", content: "Character card." },
      { role: "assistant", content: "Greeting." },
      { role: "user", content: "Hello." },
      { role: "system", content: "Depth note." },
      { role: "user", content: "Look.", images: [image] },
      { role: "assistant", content: "Previous reply." },
      { role: "assistant", content: "Prefill" },
    ];

    // Ending on assistant plus a prefill (continue, swipe) first hits llama.cpp's own two-assistant check.
    const result = await provider.chatComplete(nonAlternating, { model: "rocinante", stream: false });
    assert.equal(result.content, "merged");
    assert.equal(strictTemplateBodies.length, 2, "a rejected request is retried exactly once");
    assert.deepEqual(strictTemplateBodies[1]!.messages, [
      { role: "system", content: "Rules.\n\nCharacter card." },
      { role: "user", content: "[Start]" },
      { role: "assistant", content: "Greeting." },
      {
        role: "user",
        content: [
          { type: "text", text: "Hello.\n\nDepth note." },
          { type: "image_url", image_url: { url: image } },
          { type: "text", text: "Look." },
        ],
      },
      { role: "assistant", content: "Previous reply.\n\nPrefill" },
    ]);

    // Streaming generation (impersonate pushes a second user turn after the history). In UI debug mode the retried
    // messages are logged, since they are what the model receives.
    strictTemplateBodies.length = 0;
    const tokens: string[] = [];
    const priorWarn = logger.warn;
    const priorLevel = logger.level;
    const warnLogs: unknown[][] = [];
    try {
      logger.level = "warn";
      logger.warn = ((...args: unknown[]) => {
        warnLogs.push(args);
      }) as typeof logger.warn;
      for await (const token of provider.chat(
        [
          { role: "system", content: "Rules." },
          { role: "user", content: "Hello." },
          { role: "user", content: "Write my next reply." },
        ],
        { model: "rocinante", stream: true, debugMode: true },
      )) {
        tokens.push(token);
      }
    } finally {
      logger.warn = priorWarn;
      logger.level = priorLevel;
    }
    assert.deepEqual(tokens, ["merged"]);
    assert.equal(strictTemplateBodies.length, 2);
    assert.deepEqual(strictTemplateBodies[1]!.messages, [
      { role: "system", content: "Rules." },
      { role: "user", content: "Hello.\n\nWrite my next reply." },
    ]);
    assert.ok(
      warnLogs.some((args) => String(args[1]) === String(debugJson(strictTemplateBodies[1]!.messages))),
      "debug mode logs the retried messages",
    );

    // Mistral repeats its prefix; after a retry merges the prefill into the turn before it, the whole merged prefix is
    // dropped from the reply.
    strictTemplateBodies.length = 0;
    const mistral = new OpenAIProvider(`http://127.0.0.1:${address.port}/v1`, "", undefined, null, null, "mistral");
    const mistralResult = await mistral.chatComplete(
      [
        { role: "user", content: "Hello." },
        { role: "assistant", content: "Previous reply." },
        { role: "assistant", content: "Prefill" },
      ],
      { model: "rocinante", stream: false },
    );
    assert.equal(strictTemplateBodies.length, 2);
    assert.deepEqual(strictTemplateBodies[1]!.messages.at(-1), {
      role: "assistant",
      content: "Previous reply.\n\nPrefill",
      prefix: true,
    });
    assert.equal(mistralResult.content, "merged");

    // When merging cannot satisfy the template (a user turn after tool results), retry once, then explain.
    strictTemplateBodies.length = 0;
    const toolCall = { id: "call_1", type: "function" as const, function: { name: "roll", arguments: "{}" } };
    await assert.rejects(
      provider.chatComplete(
        [
          { role: "user", content: "Roll." },
          { role: "user", content: "Now." },
          { role: "assistant", content: "", tool_calls: [toolCall] },
          { role: "tool", content: "4", tool_call_id: "call_1" },
          { role: "user", content: "Command results." },
        ],
        { model: "rocinante", stream: false },
      ),
      (error: Error) =>
        error.message.startsWith("Custom OpenAI-compatible endpoint error 400:") &&
        error.message.includes("Set Post-processing messages to Single user message"),
    );
    assert.equal(strictTemplateBodies.length, 2, "a second rejection is surfaced, not retried again");
    assert.deepEqual(
      strictTemplateBodies[1]!.messages.map((message) => message.role),
      ["user", "assistant", "tool", "user"],
      "tool results and tool calls are never merged",
    );

    // An endpoint that accepts consecutive same-role turns receives them unchanged, in one request.
    enforceAlternation = false;
    strictTemplateBodies.length = 0;
    await provider.chatComplete(nonAlternating, { model: "rocinante", stream: false });
    assert.equal(strictTemplateBodies.length, 1);
    assert.deepEqual(
      strictTemplateBodies[0]!.messages.map((message) => message.role),
      nonAlternating.map((message) => message.role),
    );
  } finally {
    await new Promise<void>((resolve) => strictTemplateServer.close(() => resolve()));
  }
}

// A tool call cut at the output limit still reports "length", streamed or not: its arguments may stop mid-JSON,
// and a caller that saw "tool_calls" would run it.
{
  const cutArguments = '{"action":"lorebook.update","lorebookId":"b';
  const cutServer = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const call = { index: 0, id: "cut-1", type: "function", function: { name: "app_data", arguments: cutArguments } };
      if ((JSON.parse(body) as { stream?: boolean }).stream) {
        response.writeHead(200, { "content-type": "text/event-stream" });
        response.end(
          [
            `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [call] }, finish_reason: null }] })}`,
            `data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "length" }] })}`,
            "data: [DONE]",
            "",
          ].join("\n\n"),
        );
        return;
      }
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ choices: [{ message: { tool_calls: [call] }, finish_reason: "length" }] }));
    });
  });
  await new Promise<void>((resolve) => cutServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = cutServer.address();
    assert.ok(address && typeof address === "object");
    const provider = new OpenAIProvider(
      `http://127.0.0.1:${address.port}/v1`,
      "test",
      undefined,
      undefined,
      undefined,
      "custom",
    );
    const tools = [{ type: "function" as const, function: { name: "app_data", parameters: { type: "object" } } }];
    for (const stream of [true, false]) {
      const result = await provider.chatComplete([{ role: "user", content: "write it" }], {
        model: "gemma",
        stream,
        tools,
      });
      assert.equal(result.finishReason, "length", `stream=${stream}: a cut tool call is not reported as tool_calls`);
      assert.equal(result.toolCalls[0]?.function.arguments, cutArguments);
    }
  } finally {
    await new Promise<void>((resolve) => cutServer.close(() => resolve()));
  }
}

// A streamed call keeps the thought signature Gemini's OpenAI-compatible endpoint sends on it, in
// whichever delta it comes, for the next tool round to send back.
{
  const signedServer = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      const opening = {
        index: 0,
        id: "call-1",
        type: "function",
        function: { name: "roll", arguments: '{"n":' },
        extra_content: { google: { thought_signature: "sig-1" } },
      };
      const rest = { index: 0, function: { arguments: "2}" } };
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(
        [
          `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [opening] }, finish_reason: null }] })}`,
          `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [rest] }, finish_reason: "tool_calls" }] })}`,
          "data: [DONE]",
          "",
        ].join("\n\n"),
      );
    });
  });
  await new Promise<void>((resolve) => signedServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = signedServer.address();
    assert.ok(address && typeof address === "object");
    const provider = new OpenAIProvider(
      `http://127.0.0.1:${address.port}/v1`,
      "test",
      undefined,
      undefined,
      undefined,
      "custom",
    );
    const tools = [{ type: "function" as const, function: { name: "roll", parameters: { type: "object" } } }];
    const result = await provider.chatComplete([{ role: "user", content: "roll" }], {
      model: "gemini-3.5-flash",
      stream: true,
      tools,
    });
    assert.deepEqual(result.toolCalls, [
      {
        id: "call-1",
        type: "function",
        function: { name: "roll", arguments: '{"n":2}' },
        extra_content: { google: { thought_signature: "sig-1" } },
      },
    ]);
  } finally {
    await new Promise<void>((resolve) => signedServer.close(() => resolve()));
  }
}

// A Gemini 3 tool round sent back with no signature on its first call (a gateway that drops it, a
// call read from reply text) carries Google's placeholder instead of a 400; a signed one goes as it
// is, and other models get nothing added (a custom aggregator).
{
  const bodies: Array<Record<string, any>> = [];
  const replayServer = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      bodies.push(JSON.parse(body));
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "done" } }] }));
    });
  });
  await new Promise<void>((resolve) => replayServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = replayServer.address();
    assert.ok(address && typeof address === "object");
    const provider = new OpenAIProvider(
      `http://127.0.0.1:${address.port}/v1`,
      "test",
      undefined,
      undefined,
      undefined,
      "custom",
    );
    const round = (extra?: Record<string, unknown>): ChatMessage[] => [
      { role: "user", content: "roll" },
      {
        role: "assistant",
        content: "",
        tool_calls: [
          {
            id: "call-1",
            type: "function",
            function: { name: "roll", arguments: "{}" },
            ...(extra ? { extra_content: extra } : {}),
          },
          { id: "call-2", type: "function", function: { name: "roll", arguments: "{}" } },
        ],
      },
      { role: "tool", tool_call_id: "call-1", content: "4" },
      { role: "tool", tool_call_id: "call-2", content: "5" },
    ];
    const sent = async (model: string, extra?: Record<string, unknown>) => {
      await provider.chatComplete(round(extra), { model, stream: false });
      const calls = bodies.at(-1)!.messages.find((message: any) => message.tool_calls).tool_calls;
      return calls.map((call: any) => call.extra_content);
    };
    for (const model of ["gemini-3.1-pro-preview", "gemini-helium"]) {
      assert.deepEqual(await sent(model), [
        { google: { thought_signature: "skip_thought_signature_validator" } },
        undefined,
      ]);
      assert.deepEqual(await sent(model, { google: { thought_signature: "sig-1" } }), [
        { google: { thought_signature: "sig-1" } },
        undefined,
      ]);
    }
    assert.deepEqual(await sent("gpt-4o"), [undefined, undefined]);
  } finally {
    await new Promise<void>((resolve) => replayServer.close(() => resolve()));
  }
}

// #9097: a base URL saved with a trailing slash must not reach the server as "//chat/completions" (llama.cpp 404s it).
// #10193: a pasted full "/chat/completions" address must not repeat it either.
{
  const paths: string[] = [];
  const slashServer = createServer(async (request, response) => {
    for await (const _chunk of request);
    paths.push(request.url ?? "");
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }));
  });
  await new Promise<void>((resolve) => slashServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = slashServer.address();
    assert.ok(address && typeof address === "object");
    for (const path of ["/v1/", "/v1/chat/completions", "/v1/chat/completions/"]) {
      const provider = createLLMProvider("custom", `http://127.0.0.1:${address.port}${path}`, "");
      await provider.chatComplete([{ role: "user", content: "hi" }], { model: "local", stream: false });
    }
    assert.deepEqual(paths, ["/v1/chat/completions", "/v1/chat/completions", "/v1/chat/completions"]);
    // Only OpenAI-style chat accounts are trimmed: a media address keeps its endpoint for its own source to read.
    assert.equal(
      resolveBaseUrl({ provider: "image_generation", baseUrl: "https://openrouter.ai/api/v1/chat/completions" }),
      "https://openrouter.ai/api/v1/chat/completions",
    );
    assert.equal(
      resolveBaseUrl({ provider: "openrouter", baseUrl: "https://openrouter.ai/api/v1/chat/completions" }),
      "https://openrouter.ai/api/v1",
    );
    // CodeQL js/polynomial-redos: a long run of slashes inside the address is trimmed in linear time. The old
    // /\/+$/ backtracked over it for seconds.
    const slashRun = `http://127.0.0.1${"/".repeat(100_000)}v1`;
    const started = performance.now();
    assert.equal(resolveBaseUrl({ provider: "custom", baseUrl: `${slashRun}///` }), slashRun);
    assert.ok(performance.now() - started < 1000, "a run of slashes is trimmed in linear time");
  } finally {
    await new Promise<void>((resolve) => slashServer.close(() => resolve()));
  }
}

// #10391 / #10393: OpenAI-compatible chat completions serialize image_url parts before text so trailing
// turn context (<Context>, post-history blocks, or <last_message> wrapping) does not shift the KV-cache prefix
// ahead of the image between the image turn, rerolls, and subsequent turns.
{
  const image = "data:image/png;base64,iVBORw0KGgo=";
  const bodies: Array<{ messages: Array<{ role: string; content: unknown }> }> = [];
  const prefixServer = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    bodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }));
  });
  await new Promise<void>((resolve) => prefixServer.listen(0, "127.0.0.1", resolve));
  try {
    const address = prefixServer.address();
    assert.ok(address && typeof address === "object");
    const provider = createLLMProvider("custom", `http://127.0.0.1:${address.port}/v1`, "");
    // Turn 1: user sends an image with trailing <Context> merged into the same user message.
    await provider.chatComplete(
      [
        { role: "system", content: "You are Kai." },
        {
          role: "user",
          content: "[20:04] Look at this.\n\n<Context>\nThe current time and date: 20:04, Mon.\n</Context>",
          images: [image],
        },
      ],
      { model: "local", stream: false },
    );
    // Turn 2: next user turn moves <Context> off the image message.
    await provider.chatComplete(
      [
        { role: "system", content: "You are Kai." },
        { role: "user", content: "[20:04] Look at this.", images: [image] },
        { role: "assistant", content: "Nice." },
        {
          role: "user",
          content: "[20:05] Nope.\n\n<Context>\nThe current time and date: 20:05, Mon.\n</Context>",
        },
      ],
      { model: "local", stream: false },
    );
    assert.equal(bodies.length, 2);
    const turn1User = bodies[0]!.messages[1]!.content as Array<{
      type: string;
      image_url?: { url: string };
      text?: string;
    }>;
    const turn2User = bodies[1]!.messages[1]!.content as Array<{
      type: string;
      image_url?: { url: string };
      text?: string;
    }>;
    assert.deepEqual(turn1User[0], { type: "image_url", image_url: { url: image } });
    assert.deepEqual(turn2User[0], turn1User[0], "image_url stays first in content across turns");
    assert.equal(turn1User[1]?.type, "text");
    assert.equal(turn2User[1]?.type, "text");
  } finally {
    await new Promise<void>((resolve) => prefixServer.close(() => resolve()));
  }
}

process.stdout.write("Provider compatibility regression passed.\n");
