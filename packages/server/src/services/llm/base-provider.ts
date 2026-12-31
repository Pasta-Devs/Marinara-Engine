import { logger } from "../../lib/logger.js";
import {
  getChatGenerationTimeoutMs,
  getEmbeddingRequestTimeoutMs,
  isProviderLocalUrlsEnabled,
} from "../../config/runtime-config.js";
import { createAsyncContext } from "../../platform/async-context.js";
import {
  requestHeadersWithDefaultUserAgent,
  requestHeadersWithIdentityEncoding,
  safeFetch,
  type SafeFetchOptions,
} from "../../utils/security.js";
import {
  estimateTextTokens,
  isClaudePreservedThinkingModel,
  normalizeHistoryDropStep,
  sliceTextToTokenBudget,
  type GenerationParameterSendKey,
} from "@marinara-engine/shared";
import { isRecord } from "../../utils/large-json.js";
import { embeddingVectorProblem } from "./embedding-vector.js";
import { sanitizeApiError } from "./sanitize-api-error.js";
import { requireProviderPermission } from "../connections/provider-permission.js";

export { sanitizeApiError };

/** For models that reject assistant prefill but can continue an existing reply from history. */
export const ASSISTANT_CONTINUATION_PROMPT =
  "Continue the assistant's reply from where it stopped, without repeating existing text.";

/**
 * Puts `continuation` after a partial assistant reply that ends the prompt. With `toolRounds`, it also stays after that
 * reply on the tool rounds that continued it, where the round's tool-call turn follows the reply: thinking blocks sent
 * back must follow the messages they were written after, and the first round had the continuation there.
 */
export function insertAssistantContinuation<T extends { role: string; tool_calls?: unknown[] }>(
  messages: T[],
  continuation: T,
  toolRounds: boolean,
): T[] {
  return messages.flatMap((message, index) => {
    const next = messages[index + 1];
    const partial = message.role === "assistant" && !message.tool_calls?.length;
    const continued = !next || (toolRounds && next.role === "assistant" && !!next.tool_calls?.length);
    return partial && continued ? [message, continuation] : [message];
  });
}

/**
 * Shared undici Agent settings. Both the headers timeout (time to first byte) and the
 * wait between streamed chunks follow CHAT_GENERATION_TIMEOUT_MS, so slow local models
 * get the same budget on background generation (Professor Mari, Noodle, agents) as on
 * the chat routes. A local server often sends headers at once and then spends minutes
 * on a long prompt before the first token; a fixed 2-minute chunk wait cut those calls
 * off (#6970). The wait stays finite so half-open streams cannot hang forever.
 */
const llmAgentOptions = () => {
  const timeoutMs = getChatGenerationTimeoutMs();
  return { bodyTimeout: timeoutMs, headersTimeout: timeoutMs };
};
interface LlmRequestTimeoutScope {
  timeoutMs: number;
  onActivity?: () => boolean | void;
}
const llmRequestTimeout = createAsyncContext<LlmRequestTimeoutScope>();

/** Scope a provider request timeout without changing background/agent generation behavior. */
export function withLlmRequestTimeout<T>(
  timeoutMs: number,
  operation: () => Promise<T>,
  onActivity?: () => boolean | void,
): Promise<T> {
  const parentActivity = llmRequestTimeout.getStore()?.onActivity;
  const activity = onActivity
    ? () => {
        if (onActivity() === false) return false;
        return parentActivity?.();
      }
    : parentActivity;
  return llmRequestTimeout.run({ timeoutMs, onActivity: activity }, operation);
}

/**
 * Hears provider data (any bytes) for the calls made inside `operation`, keeping the request timeout already in force.
 * The fallback chain uses it to tell a primary that is answering from one that is silent (QC panel 8 V-06).
 */
export function withLlmRequestActivityListener<T>(onActivity: () => void, operation: () => Promise<T>): Promise<T> {
  const timeoutMs = llmRequestTimeout.getStore()?.timeoutMs ?? getChatGenerationTimeoutMs();
  return withLlmRequestTimeout(timeoutMs, operation, () => {
    onActivity();
  });
}

/** Real provider data, including subprocess events and text from non-HTTP providers. */
export function markLlmRequestActivity(): void {
  llmRequestTimeout.getStore()?.onActivity?.();
}

const llmThinkingListener = createAsyncContext<() => void>();

/**
 * Hears the model think in the calls made inside `operation`, also when a thinking event carries no text: Claude Opus
 * 5.6 and Sonnet 5.6 send empty thinking deltas while they reason and write each summary only afterwards. The fallback
 * chain counts it as the primary answering, which bytes alone (SSE keep-alives) do not.
 */
export function withLlmThinkingListener<T>(onThinking: () => void, operation: () => T): T {
  const parent = llmThinkingListener.getStore();
  return llmThinkingListener.run(() => {
    onThinking();
    parent?.();
  }, operation);
}

/** A thinking event from the model, with or without text. */
export function markLlmThinking(): void {
  llmThinkingListener.getStore()?.();
}

const llmQueueListener = createAsyncContext<(waiting: boolean) => void>();

/**
 * Hears when a provider call made inside `operation` waits for its account's turn (the shared account queue or its
 * pacing) before its request is sent. The fallback chain stops the first-output clock meanwhile: a primary still in
 * the queue has not been asked anything yet.
 */
export function withLlmQueueListener<T>(onQueue: (waiting: boolean) => void, operation: () => T): T {
  return llmQueueListener.run(onQueue, operation);
}

/** Wait for the account's turn, telling a listening fallback chain that the request is not sent yet. */
export async function waitInLlmQueue<T>(wait: Promise<T>): Promise<T> {
  const listener = llmQueueListener.getStore();
  listener?.(true);
  try {
    return await wait;
  } finally {
    listener?.(false);
  }
}

/** Bound silence before and during a generation, while preserving the caller's cancellation. */
export async function withLlmInactivityTimeout<T>(
  timeoutMs: number,
  operation: (signal: AbortSignal) => Promise<T>,
  parentSignal?: AbortSignal,
): Promise<T> {
  parentSignal?.throwIfAborted();
  const controller = new AbortController();
  const signal = parentSignal ? AbortSignal.any([parentSignal, controller.signal]) : controller.signal;
  let finished = false;
  const timer = setTimeout(() => {
    controller.abort(
      new DOMException(`LLM request timed out after ${timeoutMs} ms without provider activity.`, "TimeoutError"),
    );
  }, timeoutMs);
  timer.unref();
  const activity = () => {
    if (finished || signal.aborted) return false;
    timer.refresh();
    return true;
  };
  let abort: () => void;
  const aborted = new Promise<never>((_resolve, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
  });
  try {
    const result = await withLlmRequestTimeout(
      timeoutMs,
      () =>
        Promise.race([
          Promise.resolve().then(() => {
            signal.throwIfAborted();
            return operation(signal);
          }),
          aborted,
        ]),
      activity,
    );
    // Some providers return partial content after aborting. Structured callers must still see the timeout.
    signal.throwIfAborted();
    return result;
  } finally {
    finished = true;
    clearTimeout(timer);
    signal.removeEventListener("abort", abort!);
  }
}

/**
 * Drop-in replacement for `fetch()` that uses a custom undici dispatcher
 * with provider-oriented timeout settings. Use this for all outgoing LLM requests.
 * On a phone it throws for a provider the person has not allowed, except for a request that is only a sign-in.
 */
export async function llmFetch(
  url: string | URL,
  {
    onlySignsIn,
    ...init
  }: RequestInit &
    Pick<SafeFetchOptions, "agentOptions" | "bufferResponse" | "decodeCompressedResponse"> & {
      onlySignsIn?: boolean;
    } = {},
): Promise<Response> {
  if (!onlySignsIn) requireProviderPermission(String(url));
  const bufferResponse = init.bufferResponse ?? false;
  const requestScope = llmRequestTimeout.getStore();
  const requestTimeoutMs = requestScope?.timeoutMs;
  return safeFetch(url, {
    ...init,
    headers: requestHeadersWithIdentityEncoding(requestHeadersWithDefaultUserAgent(init.headers)),
    policy: {
      allowLocal: isProviderLocalUrlsEnabled(),
      allowLoopback: true,
      allowMdns: true,
      allowedProtocols: ["https:", "http:"],
      flagName: "PROVIDER_LOCAL_URLS_ENABLED",
    },
    maxResponseBytes: 50 * 1024 * 1024,
    agentOptions:
      init.agentOptions ??
      (requestTimeoutMs ? { bodyTimeout: requestTimeoutMs, headersTimeout: requestTimeoutMs } : llmAgentOptions()),
    bufferResponse,
    decodeCompressedResponse: init.decodeCompressedResponse ?? bufferResponse,
    onResponseData: requestScope?.onActivity,
  });
}

/**
 * A reply with tool calls reports "tool_calls", except one cut at the output limit: its last call's
 * arguments may be cut off mid-JSON, so callers must still see "length".
 */
export function toolCallFinishReason(toolCallCount: number, finishReason: string): string {
  const cut = ["length", "max_tokens", "max_output_tokens"].includes(finishReason.toLowerCase());
  return toolCallCount > 0 && !cut ? "tool_calls" : finishReason;
}

export function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setImmediate(resolve));
}

/** The prompt does not fit in the model's context window, so the request was not sent. */
export class ContextFitError extends Error {
  override name = "ContextFitError";
}

/**
 * Structured HTTP failure from a provider call. Plain `Error`s only carry the status in their
 * message text, so a 429 is not distinguishable from any other failure without regexing strings.
 * Providers throw this on `!response.ok` so retry/throttle logic above them can detect a rate
 * limit and honour `Retry-After`.
 */
export class LLMHttpError extends Error {
  readonly status: number;
  readonly retryAfterMs?: number;
  /** The provider said the quota or balance is used up, so waiting a minute and asking again cannot help. */
  readonly quotaExhausted?: boolean;
  constructor(message: string, options: { status: number; retryAfterMs?: number; quotaExhausted?: boolean }) {
    super(message);
    this.name = "LLMHttpError";
    this.status = options.status;
    this.retryAfterMs = options.retryAfterMs;
    this.quotaExhausted = options.quotaExhausted;
  }
}

/**
 * Parse an HTTP `Retry-After` header into milliseconds. Accepts either a delta-seconds integer
 * (`"12"`) or an HTTP date (`"Wed, 21 Oct 2026 07:28:00 GMT"`). Returns undefined when absent or
 * unparseable so callers fall back to their own backoff.
 */
export function parseRetryAfterMs(headerValue: string | null | undefined): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number.parseInt(trimmed, 10);
    return Number.isFinite(seconds) ? seconds * 1000 : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isNaN(dateMs)) return undefined;
  const deltaMs = dateMs - Date.now();
  return deltaMs > 0 ? deltaMs : 0;
}

/**
 * What OpenAI puts in `error.code` (or, for the first, `error.type`) of a 429 whose balance or spend limit is used up.
 * Its error guide says retrying these does not restore access.
 */
const EXHAUSTED_QUOTA_CODES = new Set<unknown>([
  "insufficient_quota",
  "credit_balance_exhausted",
  "organization_spend_limit_exceeded",
  "project_spend_limit_exceeded",
  "api_key_spend_limit_exceeded",
  "organization_usage_limit_exceeded",
]);

/**
 * True only when a 429's body plainly says the quota is used up for today or the account is empty. Everything else,
 * per-minute limits and bodies we cannot read included, stays an ordinary rate limit that is worth waiting out.
 */
function saysQuotaExhausted(body: string): boolean {
  try {
    const parsed = JSON.parse(body);
    // Google's OpenAI-compatible endpoint wraps the error in an array.
    const error = (Array.isArray(parsed) ? parsed[0] : parsed)?.error;
    if (EXHAUSTED_QUOTA_CODES.has(error?.code) || EXHAUSTED_QUOTA_CODES.has(error?.type)) return true;
    if (error?.status !== "RESOURCE_EXHAUSTED") return false;
    // Google sends a RetryInfo of a few seconds even with a used-up daily quota, so that is not read here. Its JSON
    // leaves out a `quotaValue` of 0, which then shows only in the message ("limit: 0, model: ...").
    if (/\blimit: 0(?![\d.])/u.test(String(error.message))) return true;
    const details: Array<{ violations?: Array<{ quotaId?: unknown; quotaValue?: unknown }> }> = error.details ?? [];
    return details
      .flatMap((detail) => detail.violations ?? [])
      .some(({ quotaId, quotaValue }) => /per-?day/iu.test(String(quotaId)) || String(quotaValue) === "0");
  } catch {
    return false;
  }
}

/** The seconds to wait that AI Horde writes into the error body too (`metadata.retry_after`), in milliseconds. */
function bodyRetryAfterMs(body: string): number | undefined {
  try {
    const seconds = JSON.parse(body)?.error?.metadata?.retry_after;
    return typeof seconds === "number" && seconds >= 0 ? seconds * 1000 : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Read the status + Retry-After off a Response and build a typed rate-limit-aware error. `body` is the whole error
 * body, before it is shortened for the message.
 */
export function llmHttpErrorFromResponse(message: string, response: Response, body = ""): LLMHttpError {
  return new LLMHttpError(message, {
    status: response.status,
    retryAfterMs: parseRetryAfterMs(response.headers.get("retry-after")) ?? bodyRetryAfterMs(body),
    quotaExhausted: response.status === 429 && saysQuotaExhausted(body),
  });
}

/** One `data:` line of a server-sent event stream and the `event:` name in force for it. */
export interface SseData {
  /** `event:` name sent before this `data:` line (cleared after it and on blank lines), or "". */
  event: string;
  /** Payload after `data:`, trimmed; `[DONE]` is passed through for the caller to handle. */
  data: string;
}

/**
 * Read a streamed SSE response one `data:` line at a time. Handles LF and CRLF line ends,
 * chunks split mid-line or mid-UTF-8 character, comment/keep-alive lines and `event:` names,
 * and cancels the body when `signal` aborts or the caller stops iterating early.
 *
 * ponytail: each `data:` line is its own payload, as every provider loop did before; spec-style
 * joining of multi-line `data:` would merge whole streams from proxies that skip the blank line.
 */
export async function* readSseData(response: Response, signal?: AbortSignal): AsyncGenerator<SseData> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("No response body");
  // Ensure aborting the signal cancels the reader (closes the TCP connection to the backend),
  // even if undici doesn't propagate the abort automatically.
  const onAbort = () => reader.cancel().catch(() => {});
  if (signal?.aborted) {
    await onAbort();
    return;
  }
  signal?.addEventListener("abort", onAbort, { once: true });
  const decoder = new TextDecoder();
  let buffer = "";
  let event = "";
  let finished = false;
  try {
    while (!finished) {
      const { done, value } = await reader.read();
      finished = done;
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = done ? "" : (lines.pop() ?? "");
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed === "") event = "";
        else if (trimmed.startsWith("event:")) event = trimmed.slice(6).trimStart();
        else if (trimmed.startsWith("data:")) {
          // The name applies to the next `data:` line only, so a later bare line from a proxy
          // that drops blank lines is not read as the same event.
          const name = event;
          event = "";
          yield { event: name, data: trimmed.slice(5).trimStart() };
        }
      }
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    if (finished) reader.releaseLock();
    else void onAbort();
  }
}

/** Accept either an OpenAI-compatible API base URL or its full embeddings endpoint. */
export function resolveEmbeddingEndpointUrl(baseUrl: string): string {
  const endpoint = new URL(baseUrl.trim());
  const pathname = endpoint.pathname.replace(/\/+$/u, "");
  endpoint.pathname = /\/embeddings$/iu.test(pathname) ? pathname : `${pathname}/embeddings`;
  return endpoint.toString();
}

/**
 * True when an error is a provider rate-limit / transient-overload the caller should pause and
 * retry rather than surface: HTTP 429 (rate limited) or 529 (Anthropic "overloaded").
 */
export function isRateLimitError(error: unknown): error is LLMHttpError {
  if (!(error instanceof LLMHttpError)) return false;
  // 429 (rate limited) and 529 (Anthropic "overloaded") are always retryable. Some gateways signal
  // intentional throttling with 503 plus a Retry-After; treat that as retryable too, but let a bare
  // 503 (likely a real outage, not throttling) propagate.
  if (error.status === 429 || error.status === 529) return true;
  return error.status === 503 && typeof error.retryAfterMs === "number";
}

import type {
  ChatMessage,
  LLMToolDefinition,
  ChatOptions,
  LLMUsage,
  ChatCompletionResult,
  ContextFitResult,
} from "@marinara-engine/shared";
export type {
  ChatMessage,
  LLMToolCall,
  LLMToolDefinition,
  ChatOptions,
  LLMUsage,
  ChatCompletionResult,
  ContextFitResult,
} from "@marinara-engine/shared";

type ContextFitOptions = Pick<
  ChatOptions,
  | "maxContext"
  | "maxTokens"
  | "tools"
  | "responseFormat"
  | "suppressModelParameters"
  | "preserveContext"
  | "keepLatestUserTurn"
  | "historyDropStep"
>;

const MESSAGE_OVERHEAD_TOKENS = 6;
const IMAGE_TOKEN_ESTIMATE = 256;
const MIN_FILE_TOKEN_ESTIMATE = 1_500;
const CONTEXT_SAFETY_MARGIN_TOKENS = 500;
const CONTEXT_SAFETY_MARGIN_RATIO = 0.02;
const MIN_INPUT_BUDGET_TOKENS = 128;
const MIN_OUTPUT_BUDGET_TOKENS = 128;
const OUTPUT_BUDGET_REDUCTION_HEADROOM_TOKENS = 64;
const TRUNCATION_MARKER = "\n\n[Truncated to fit context window]";

function normalizePositiveInteger(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return undefined;
  return Math.floor(value);
}

function estimateFileTokens(file: { data: string }): number {
  const raw = file.data.includes(",") ? (file.data.split(",", 2)[1] ?? "") : file.data;
  const approxBytes = Math.floor((raw.length * 3) / 4);
  const sizeBased = Math.ceil(approxBytes / 3);
  return Math.max(MIN_FILE_TOKEN_ESTIMATE, sizeBased);
}

function minDefined(...values: Array<number | undefined>): number | undefined {
  let result: number | undefined;
  for (const value of values) {
    if (value === undefined) continue;
    result = result === undefined ? value : Math.min(result, value);
  }
  return result;
}

export { estimateTextTokens };

function estimateStructuredTokens(value: unknown): number {
  try {
    return estimateTextTokens(JSON.stringify(value));
  } catch {
    return 0;
  }
}

function estimateToolDefinitionTokens(tools?: LLMToolDefinition[]): number {
  if (!tools?.length) return 0;
  return estimateStructuredTokens(tools) + MESSAGE_OVERHEAD_TOKENS;
}

function contextSafetyMargin(maxContext: number): number {
  return Math.max(CONTEXT_SAFETY_MARGIN_TOKENS, Math.ceil(maxContext * CONTEXT_SAFETY_MARGIN_RATIO));
}

/** Total window needed to retain a prompt allowance without charging reply tokens to it. */
export function contextWindowForInputBudget(inputBudget: number, maxTokens = 0): number {
  const usableWindow = (normalizePositiveInteger(inputBudget) ?? 1) + (normalizePositiveInteger(maxTokens) ?? 0);
  return Math.max(
    usableWindow + CONTEXT_SAFETY_MARGIN_TOKENS,
    Math.ceil(usableWindow / (1 - CONTEXT_SAFETY_MARGIN_RATIO)),
  );
}

function estimateMessageTokens(message: ChatMessage): number {
  let total = MESSAGE_OVERHEAD_TOKENS + estimateTextTokens(message.content ?? "");
  if (message.tool_call_id) {
    total += estimateTextTokens(message.tool_call_id) + 2;
  }
  if (message.tool_calls?.length) {
    total += estimateStructuredTokens(message.tool_calls) + 8;
  }
  if (message.images?.length) {
    total += message.images.length * IMAGE_TOKEN_ESTIMATE;
  }
  if (message.files?.length) {
    total += message.files.reduce((sum, file) => sum + estimateFileTokens(file), 0);
  }
  if (message.media?.length) {
    total += message.media.reduce((sum, media) => sum + estimateFileTokens({ data: media.data }), 0);
  }
  if (message.providerMetadata) {
    const {
      reasoning_content,
      reasoning,
      reasoning_details,
      geminiParts,
      encryptedReasoning,
      anthropicThinking,
      ...opaqueMetadata
    } = message.providerMetadata;
    if (typeof reasoning_content === "string") total += estimateTextTokens(reasoning_content);
    if (typeof reasoning === "string") total += estimateTextTokens(reasoning);
    // Conservatively estimate serialized replay payloads, not their decrypted reasoning-token usage.
    if (reasoning_details !== undefined) total += estimateStructuredTokens(reasoning_details);
    if (geminiParts !== undefined) total += estimateStructuredTokens(geminiParts);
    if (encryptedReasoning !== undefined) total += estimateStructuredTokens(encryptedReasoning);
    if (anthropicThinking !== undefined) total += estimateStructuredTokens(anthropicThinking);
    total += Math.min(estimateStructuredTokens(opaqueMetadata), 512);
  }
  return total;
}

export function estimateMessagesTokens(messages: ChatMessage[]): number {
  return messages.reduce((sum, message) => sum + estimateMessageTokens(message), 0);
}

/** Same estimator and reserves as provider fitting, without mutating the request or reducing the reply. */
export function measureContextBudget(messages: ChatMessage[], options: ContextFitOptions & { maxContext: number }) {
  const maxContext = normalizePositiveInteger(options.maxContext) ?? 1;
  const reservedTokens =
    contextSafetyMargin(maxContext) +
    estimateToolDefinitionTokens(options.tools) +
    (options.responseFormat ? estimateStructuredTokens(options.responseFormat) : 0);
  const maxTokens = normalizePositiveInteger(options.maxTokens) ?? 0;
  const inputBudget = Math.max(0, maxContext - reservedTokens - maxTokens);
  const estimatedTokens = estimateMessagesTokens(messages);
  return { maxContext, reservedTokens, maxTokens, inputBudget, estimatedTokens, fits: estimatedTokens <= inputBudget };
}

/** All that a request's prompt takes: its messages, its tools and its response format. */
export function estimatePromptTokens(
  messages: ChatMessage[],
  options: Pick<ContextFitOptions, "tools" | "responseFormat">,
): number {
  return (
    estimateMessagesTokens(messages) +
    estimateToolDefinitionTokens(options.tools) +
    (options.responseFormat ? estimateStructuredTokens(options.responseFormat) : 0)
  );
}

function cloneMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((message) => ({
    ...message,
    ...(message.images ? { images: [...message.images] } : {}),
    ...(message.files ? { files: message.files.map((file) => ({ ...file })) } : {}),
    ...(message.media ? { media: message.media.map((media) => ({ ...media })) } : {}),
    ...(message.tool_calls
      ? { tool_calls: message.tool_calls.map((call) => ({ ...call, function: { ...call.function } })) }
      : {}),
    ...(message.providerMetadata ? { providerMetadata: { ...message.providerMetadata } } : {}),
  }));
}

function truncateContent(content: string, targetTokens: number, preserveStartOnly: boolean): string {
  if (estimateTextTokens(content) <= targetTokens) return content;
  const availableTokens = Math.floor(targetTokens) - estimateTextTokens(TRUNCATION_MARKER);
  if (availableTokens <= 0) return sliceTextToTokenBudget(content, targetTokens);
  if (preserveStartOnly) return sliceTextToTokenBudget(content, availableTokens) + TRUNCATION_MARKER;
  const head = sliceTextToTokenBudget(content, Math.ceil(availableTokens * 0.65));
  const tail = sliceTextToTokenBudget(content, availableTokens - estimateTextTokens(head), true);
  return head + TRUNCATION_MARKER + tail;
}

/** The newest part of a text, such as a transcript. */
function truncateToEnd(content: string, targetTokens: number): string {
  if (estimateTextTokens(content) <= targetTokens) return content;
  const availableTokens = Math.floor(targetTokens) - estimateTextTokens(TRUNCATION_MARKER);
  return availableTokens > 0
    ? TRUNCATION_MARKER + sliceTextToTokenBudget(content, availableTokens, true)
    : sliceTextToTokenBudget(content, targetTokens, true);
}

/**
 * Shortens the marked texts (`scopedParts`) of these messages until the messages fit `budget` tokens. The longest texts
 * give way first, down to a common length, so one long text never leaves another long one whole at its cost.
 */
function shortenMarkedTexts(messages: ChatMessage[], budget: number, preserveStartOnly: boolean): void {
  // Positions, not text search: a person's message may quote another reply word for word. Each part is checked where it
  // was recorded, and the parts are rewritten so a later fit of these messages can shorten them again.
  const originals = messages.map((message) => {
    let end = 0;
    const parts = [...(message.scopedParts ?? [])]
      .sort((a, b) => a.start - b.start)
      .filter((part) => {
        if (part.start < end || !message.content.startsWith(part.text, part.start)) return false;
        end = part.start + part.text.length;
        return true;
      });
    return { message, content: message.content, parts };
  });
  const sizes = originals
    .flatMap(({ parts }) => parts.map((part) => estimateTextTokens(part.text)))
    .sort((a, b) => b - a);
  let excess = estimateMessagesTokens(messages) - budget;
  // Token counts of the pieces and of the whole differ a little, so a second round may take the rest.
  for (let round = 0; round < 4 && sizes.length > 0; round++) {
    let length = 0;
    let total = 0;
    for (let count = 1; count <= sizes.length; count++) {
      total += sizes[count - 1]!;
      length = Math.floor((total - excess) / count);
      if (length >= (sizes[count] ?? 0)) break;
    }
    length = Math.max(8, length);
    for (const { message, content, parts } of originals) {
      let next = "";
      let cursor = 0;
      message.scopedParts = parts.map((part) => {
        next += content.slice(cursor, part.start);
        cursor = part.start + part.text.length;
        const shortened = part.keepEnd
          ? truncateToEnd(part.text, length)
          : truncateContent(part.text, length, preserveStartOnly);
        const kept = { ...part, start: next.length, text: shortened };
        next += shortened;
        return kept;
      });
      message.content = next + content.slice(cursor);
    }
    const over = estimateMessagesTokens(messages) - budget;
    if (over <= 0 || length === 8) return;
    excess += over;
  }
}

function findOldestRemovableConversationBlock(
  messages: ChatMessage[],
  preferredKind?: ChatMessage["contextKind"],
  keep?: ChatMessage,
): { start: number; deleteCount: number } | null {
  for (let index = 0; index < messages.length - 1; index++) {
    const message = messages[index]!;
    // The newest user message is the turn being answered: dropping it leaves the model nothing to answer.
    if (message === keep) continue;
    if (preferredKind) {
      if (message.contextKind !== preferredKind) continue;
    } else if (message.role === "system") {
      continue;
    }

    let deleteCount = 1;
    if (message.role === "assistant" && message.tool_calls?.length) {
      for (let nextIndex = index + 1; nextIndex < messages.length - 1; nextIndex++) {
        if (messages[nextIndex]?.role !== "tool") break;
        deleteCount += 1;
      }
    }

    return { start: index, deleteCount };
  }

  return null;
}

const HISTORY_OPEN_PREFIX = /^(?:<(chat|recent)_history>\n|## (Chat|Recent) History\n)/;
// The closing tag ends the message, or only private notes follow it (appendRoleplayMessageNotes). A closing tag quoted
// earlier in a message is not the boundary.
const HISTORY_CLOSE_SUFFIX = /\n<\/(?:chat|recent)_history>(?:\n\n\[The user's private note on this message[\s\S]*)?$/;

/** Whether a history message from `from` on ends in a closing tag before another history part opens. */
function laterHistoryMessageClosesPart(messages: readonly ChatMessage[], from: number): boolean {
  for (let index = from; index < messages.length; index++) {
    const message = messages[index]!;
    if (message.contextKind !== "history" || typeof message.content !== "string") continue;
    if (HISTORY_OPEN_PREFIX.test(message.content)) return false;
    if (HISTORY_CLOSE_SUFFIX.test(message.content)) return true;
  }
  return false;
}

/**
 * Remove the oldest history block and keep the history wrapper whole: when the removed message opened
 * `<chat_history>` (or `<recent_history>`, or their markdown headings) and the part goes on, its opening tag
 * moves to the message that now starts the part. Returns the token estimate of what was removed.
 */
function spliceHistoryBlock(messages: ChatMessage[], block: { start: number; deleteCount: number }): number {
  const removed = messages.splice(block.start, block.deleteCount);
  const opener =
    typeof removed[0]?.content === "string" ? HISTORY_OPEN_PREFIX.exec(removed[0].content)?.[0] : undefined;
  const lastRemoved = removed.at(-1)?.content;
  // A removed message ending in a closing tag ended the part, unless a later history message of the same part ends in
  // one too: then the removed tag was quoted text (history text stays verbatim), and the part goes on.
  const partEnded =
    typeof lastRemoved === "string" &&
    HISTORY_CLOSE_SUFFIX.test(lastRemoved) &&
    !laterHistoryMessageClosesPart(messages, block.start);
  // A depth injection may sit between history messages: the tag goes to the next history message, not the injection.
  let nextIndex = block.start;
  while (nextIndex < messages.length && messages[nextIndex]!.contextKind !== "history") nextIndex++;
  const next = messages[nextIndex];
  if (
    opener &&
    !partEnded &&
    next &&
    next.contextKind === "history" &&
    typeof next.content === "string" &&
    !HISTORY_OPEN_PREFIX.test(next.content)
  ) {
    const added = estimateTextTokens(opener);
    // In place, not a copy: the fit tracks the turn being answered by identity, and this may be that message.
    next.content = `${opener}${next.content}`;
    // Merged replies inside the turn are recorded by position, so they move with the text.
    if (next.scopedParts?.length) {
      next.scopedParts = next.scopedParts.map((part) => ({ ...part, start: part.start + opener.length }));
    }
    return estimateMessagesTokens(removed) - added;
  }
  return estimateMessagesTokens(removed);
}

/** A name for a dropped prompt block: its XML tag or Markdown heading ("<npc_playbook>" -> "Npc Playbook"). */
export function promptBlockName(content: string): string {
  const first = content.trimStart().split("\n", 1)[0]!.trim();
  const tag = /^<([A-Za-z][\w.-]*)>$/u.exec(first)?.[1];
  if (tag) return tag.replace(/[_.-]+/gu, " ").replace(/\b\w/gu, (letter) => letter.toUpperCase());
  const heading = /^#{1,6}\s+(.+)$/u.exec(first)?.[1];
  if (heading) return heading.trim().slice(0, 60);
  return first.length > 40 ? `${first.slice(0, 40)}…` : first;
}

function findOldestRemovableSystemMessage(messages: ChatMessage[]): number {
  for (let index = 1; index < messages.length - 1; index++) {
    if (messages[index]?.role === "system") return index;
  }
  return -1;
}

function findLargestMessageIndex(
  messages: ChatMessage[],
  predicate: (message: ChatMessage, index: number) => boolean,
): number {
  let selectedIndex = -1;
  let selectedTokens = 0;

  for (let index = 0; index < messages.length; index++) {
    const message = messages[index]!;
    if (!predicate(message, index) || !message.content) continue;
    const tokenEstimate = estimateMessageTokens(message);
    if (tokenEstimate > selectedTokens) {
      selectedTokens = tokenEstimate;
      selectedIndex = index;
    }
  }

  return selectedIndex;
}

export function fitMessagesToContext(
  messages: ChatMessage[],
  options: ContextFitOptions,
  defaultMaxContext?: number,
): ContextFitResult {
  const requestedMaxTokens = normalizePositiveInteger(options.maxTokens);
  const maxContext = minDefined(
    normalizePositiveInteger(options.maxContext),
    normalizePositiveInteger(defaultMaxContext),
  );
  const estimatedTokensBefore = estimateMessagesTokens(messages);
  const definitionTokens =
    estimateToolDefinitionTokens(options.tools) +
    (options.responseFormat ? estimateStructuredTokens(options.responseFormat) : 0);

  if (maxContext && options.preserveContext) {
    const budget = measureContextBudget(messages, { ...options, maxContext });
    if (!budget.fits) {
      throw new ContextFitError(
        "The complete request exceeds the context cap. Reduce fixed prompt content, attachments or the reply reserve, or increase the cap.",
      );
    }
    return {
      messages,
      maxContext,
      maxTokens: requestedMaxTokens,
      inputBudget: budget.inputBudget,
      reservedTokens: budget.reservedTokens,
      estimatedTokensBefore,
      estimatedTokensAfter: estimatedTokensBefore,
      trimmed: false,
    };
  }

  if (!maxContext) {
    return {
      messages,
      maxTokens: requestedMaxTokens,
      reservedTokens: definitionTokens,
      estimatedTokensBefore,
      estimatedTokensAfter: estimatedTokensBefore,
      trimmed: false,
    };
  }

  const reservedTokens = contextSafetyMargin(maxContext) + definitionTokens;
  const usableWindow = Math.max(1, maxContext - reservedTokens);
  const reservedInputFloor = Math.min(MIN_INPUT_BUDGET_TOKENS, Math.max(0, usableWindow - 1));
  let maxTokens =
    requestedMaxTokens === undefined
      ? undefined
      : Math.max(1, Math.min(requestedMaxTokens, Math.max(1, usableWindow - reservedInputFloor)));
  let inputBudget = Math.max(0, usableWindow - (maxTokens ?? 0));

  // Single-shot prompts (Noodle refreshes, summarizers, other one-off builders) carry no
  // messages marked as history, so there is nothing in them that is safe to drop: the trimmer
  // below would delete the prompt body itself and leave only the trailing instruction. Give the
  // output budget back instead, and let the later passes handle a prompt that still cannot fit.
  const hasRemovableHistory = messages.some((message) => message.contextKind === "history");
  // A prompt of its own whose texts are marked gives those up before its reply falls below a quarter of the window.
  const hasMarkedTexts = !options.keepLatestUserTurn && messages.some((message) => message.scopedParts?.length);

  // If the requested output budget consumes nearly the whole context window,
  // make room for the prompt before trimming. Otherwise, prefer trimming old
  // history first so a large-but-valid response budget does not collapse to the
  // 128-token floor just because the prompt is slightly over budget.
  if (
    estimatedTokensBefore > inputBudget &&
    maxTokens !== undefined &&
    (inputBudget <= reservedInputFloor || !(hasRemovableHistory || hasMarkedTexts))
  ) {
    const minimumOutputBudget = hasMarkedTexts
      ? Math.max(1, Math.floor(usableWindow / 4))
      : Math.min(MIN_OUTPUT_BUDGET_TOKENS, Math.max(1, usableWindow - 1));
    const headroom = Math.min(OUTPUT_BUDGET_REDUCTION_HEADROOM_TOKENS, Math.max(0, usableWindow - 1));
    const maxTokensThatFitPrompt = Math.max(1, usableWindow - estimatedTokensBefore - headroom);
    const reducedMaxTokens = Math.max(minimumOutputBudget, Math.min(maxTokens, maxTokensThatFitPrompt));
    if (reducedMaxTokens < maxTokens) {
      maxTokens = reducedMaxTokens;
      inputBudget = Math.max(0, usableWindow - maxTokens);
    }
  }

  if (estimatedTokensBefore <= inputBudget) {
    return {
      messages,
      maxContext,
      maxTokens,
      requestedMaxTokens,
      inputBudget,
      reservedTokens,
      estimatedTokensBefore,
      estimatedTokensAfter: estimatedTokensBefore,
      trimmed: false,
    };
  }

  const fittedMessages = cloneMessages(messages);
  let estimatedTokensAfter = estimateMessagesTokens(fittedMessages);
  const hasAnnotatedHistory = hasRemovableHistory || hasMarkedTexts;
  // The turn being answered is never dropped to fit. A block after the history (a depth-0 preset section, post-history
  // instructions) can make the newest user message look like removable history, which would drop it first. Individual
  // group scoping sends other characters' replies with the user role; those are not the person's turn.
  let newestUserIndex = -1;
  for (let index = fittedMessages.length - 1; index >= 0; index--) {
    const message = fittedMessages[index]!;
    if (
      message.role === "user" &&
      !message.scopedToUserRole &&
      (message.contextKind === "history" || message.holdsPersonTurn)
    ) {
      newestUserIndex = index;
      break;
    }
  }
  const newestUser = newestUserIndex >= 0 ? fittedMessages[newestUserIndex] : undefined;
  // Without keepLatestUserTurn (agents, one-off prompts) it is kept only while it is still the latest history turn:
  // an old user message that the history has moved past may go to fit.
  const isLatestTurn =
    newestUser !== undefined &&
    !fittedMessages
      .slice(newestUserIndex + 1)
      .some((message) => (message.contextKind === "history" || message.holdsPersonTurn) && !message.scopedToUserRole);
  const keep = options.keepLatestUserTurn
    ? (newestUser ??
      // Formatting that merged the turns (Single user message) leaves no history message: the last message is the
      // transcript that holds the newest turn.
      (fittedMessages.at(-1)?.role === "user" ? fittedMessages.at(-1) : undefined))
    : isLatestTurn
      ? newestUser
      : undefined;
  // A chat send keeps it whole too, and stops with a clear error when it cannot fit; other callers may still shorten it.
  const keepWhole = options.keepLatestUserTurn === true && keep !== undefined;
  const droppedPromptSections: string[] = [];

  // The estimate is a sum over messages, so subtract what each pass removes. Recounting the whole prompt after every
  // removal took over a minute for a chat of a few thousand messages far over its window.
  let droppedHistory = 0;
  while (estimatedTokensAfter > inputBudget && fittedMessages.length > 1) {
    const block = findOldestRemovableConversationBlock(fittedMessages, "history", keep);
    if (!block) break;
    droppedHistory += block.deleteCount;
    estimatedTokensAfter -= spliceHistoryBlock(fittedMessages, block);
  }
  // Drop in whole steps: the history then starts at the same message for several turns, so a prompt cache
  // on it keeps hitting, and jumps a full step when the next one is due (chat setting "Drop in steps of").
  const dropStep = normalizeHistoryDropStep(options.historyDropStep);
  if (droppedHistory > 0 && dropStep > 1) {
    const target = Math.ceil(droppedHistory / dropStep) * dropStep;
    while (droppedHistory < target && fittedMessages.length > 1) {
      const block = findOldestRemovableConversationBlock(fittedMessages, "history", keep);
      // The step never takes the newest history message: the fit already kept it on purpose.
      let newestHistoryIndex = fittedMessages.length - 1;
      while (newestHistoryIndex >= 0 && fittedMessages[newestHistoryIndex]!.contextKind !== "history")
        newestHistoryIndex--;
      if (!block || block.start + block.deleteCount > newestHistoryIndex) break;
      // Rounding up is optional: it never reaches the newest user message, even when the budget alone could drop it.
      const guardIndex = fittedMessages.indexOf((keep ?? newestUser)!);
      if (guardIndex >= 0 && block.start + block.deleteCount > guardIndex) break;
      droppedHistory += block.deleteCount;
      estimatedTokensAfter -= spliceHistoryBlock(fittedMessages, block);
    }
  }

  // Some legacy/manual prompt paths do not annotate chat turns. Only treat
  // unmarked non-system messages as removable history when the whole prompt
  // lacks history hints; otherwise those messages may be preset/setup blocks.
  if (!hasAnnotatedHistory) {
    while (estimatedTokensAfter > inputBudget && fittedMessages.length > 1) {
      const block = findOldestRemovableConversationBlock(fittedMessages, undefined, keep);
      if (!block) break;
      estimatedTokensAfter -= spliceHistoryBlock(fittedMessages, block);
    }
  }

  // An agent's last turn also holds its request, and a one-off request may have story or card texts in its system prompt
  // too. When these are too long, the reply gives way down to a quarter of the window. After that the marked texts lose
  // their middle, so the instructions around them stay whole.
  const marked = keepWhole && keep ? [keep] : fittedMessages.filter((message) => message.scopedParts?.length);
  if (!keepWhole && marked.length > 0 && maxTokens !== undefined && estimatedTokensAfter > inputBudget) {
    maxTokens = Math.min(maxTokens, Math.max(Math.floor(usableWindow / 4), usableWindow - estimatedTokensAfter));
    inputBudget = Math.max(0, usableWindow - maxTokens);
  }

  // Other characters' replies that strict formatting merged into the turn being answered give way next, as they would
  // as separate messages; the person's own words stay whole.
  if (estimatedTokensAfter > inputBudget && marked.length > 0) {
    shortenMarkedTexts(marked, inputBudget - (estimatedTokensAfter - estimateMessagesTokens(marked)), keepWhole);
    estimatedTokensAfter = estimateMessagesTokens(fittedMessages);
  }

  if (estimatedTokensAfter > inputBudget && maxTokens !== undefined) {
    const minimumOutputBudget = Math.min(MIN_OUTPUT_BUDGET_TOKENS, Math.max(1, usableWindow - 1));
    const maxTokensThatFitPrompt = Math.max(1, usableWindow - estimatedTokensAfter);
    const reducedMaxTokens = Math.max(minimumOutputBudget, Math.min(maxTokens, maxTokensThatFitPrompt));
    if (reducedMaxTokens < maxTokens) {
      maxTokens = reducedMaxTokens;
      inputBudget = Math.max(0, usableWindow - maxTokens);
    }
  }

  while (estimatedTokensAfter > inputBudget && fittedMessages.length > 1) {
    const block = findOldestRemovableConversationBlock(fittedMessages, undefined, keep);
    if (!block) break;
    estimatedTokensAfter -= spliceHistoryBlock(fittedMessages, block);
  }

  while (estimatedTokensAfter > inputBudget && fittedMessages.length > 1) {
    const removableSystemIndex = findOldestRemovableSystemMessage(fittedMessages);
    if (removableSystemIndex < 0) break;
    const removed = fittedMessages.splice(removableSystemIndex, 1);
    // Named for the reply checkup, which otherwise only counted dropped history.
    const name = promptBlockName(removed[0]!.content ?? "");
    if (name) droppedPromptSections.push(name);
    estimatedTokensAfter -= estimateMessagesTokens(removed);
  }

  // Keep the usual history/output passes above. Before cutting core system instructions, shorten
  // a ruleset's optional reference; its prompt-safe text is one line, so it cannot close this block.
  for (const message of fittedMessages) {
    if (estimatedTokensAfter <= inputBudget) break;
    if (message.role !== "system" || !message.content.includes("<ruleset_gm_reference>")) continue;
    const reference = /(<ruleset_gm_reference>\nGame Master rules reference\n)([^\r\n]*)(\n<\/ruleset_gm_reference>)/u;
    message.content = message.content.replace(reference, (_block, before: string, text: string, after: string) => {
      const cut = " [GM rules reference cut for context limit]";
      const budget = Math.max(
        0,
        estimateTextTokens(text) - (estimatedTokensAfter - inputBudget) - estimateTextTokens(cut) - 4,
      );
      return `${before}${sliceTextToTokenBudget(text, budget)}${cut}${after}`;
    });
    estimatedTokensAfter = estimateMessagesTokens(fittedMessages);
  }

  let guard = 0;
  while (estimatedTokensAfter > inputBudget && guard < 12) {
    guard += 1;

    const systemIndex = findLargestMessageIndex(
      fittedMessages,
      (message, index) => message.role === "system" && index < fittedMessages.length,
    );
    if (systemIndex >= 0) {
      const message = fittedMessages[systemIndex]!;
      const nonContentTokens = estimateMessageTokens({ ...message, content: "" });
      const excessTokens = estimatedTokensAfter - inputBudget;
      const targetTokens = Math.max(8, estimateMessageTokens(message) - excessTokens - nonContentTokens);
      const truncated = truncateContent(message.content, targetTokens, true);
      if (truncated !== message.content) {
        message.content = truncated;
        estimatedTokensAfter = estimateMessagesTokens(fittedMessages);
        continue;
      }
    }

    const historicalIndex = findLargestMessageIndex(
      fittedMessages,
      (message, index) =>
        message.contextKind === "history" && index < fittedMessages.length - 1 && !(keepWhole && message === keep),
    );
    const fallbackHistoricalIndex =
      historicalIndex >= 0
        ? historicalIndex
        : findLargestMessageIndex(
            fittedMessages,
            (message, index) => index < fittedMessages.length - 1 && !(keepWhole && message === keep),
          );
    if (fallbackHistoricalIndex >= 0) {
      const message = fittedMessages[fallbackHistoricalIndex]!;
      const nonContentTokens = estimateMessageTokens({ ...message, content: "" });
      const excessTokens = estimatedTokensAfter - inputBudget;
      const targetTokens = Math.max(8, estimateMessageTokens(message) - excessTokens - nonContentTokens);
      const truncated = truncateContent(message.content, targetTokens, message.role === "system");
      if (truncated !== message.content) {
        message.content = truncated;
        estimatedTokensAfter = estimateMessagesTokens(fittedMessages);
        continue;
      }
    }

    const lastIndex = fittedMessages.length - 1;
    if (lastIndex >= 0 && !(keepWhole && fittedMessages[lastIndex] === keep)) {
      const message = fittedMessages[lastIndex]!;
      const nonContentTokens = estimateMessageTokens({ ...message, content: "" });
      const excessTokens = estimatedTokensAfter - inputBudget;
      const targetTokens = Math.max(8, estimateMessageTokens(message) - excessTokens - nonContentTokens);
      const truncated = truncateContent(message.content, targetTokens, false);
      if (truncated !== message.content) {
        message.content = truncated;
        estimatedTokensAfter = estimateMessagesTokens(fittedMessages);
        continue;
      }
    }

    break;
  }

  if (keepWhole && estimatedTokensAfter > inputBudget) {
    throw new ContextFitError(
      `The prompt does not fit in this model's Max context window even with every older message left out: it needs about ${estimatedTokensAfter} tokens, and ${inputBudget} are free after the reply space. Shorten your newest message, lower Max output tokens, or raise Max context window on the model's page.`,
    );
  }

  return {
    messages: fittedMessages,
    maxContext,
    maxTokens,
    requestedMaxTokens,
    inputBudget,
    reservedTokens,
    estimatedTokensBefore,
    estimatedTokensAfter,
    trimmed: estimatedTokensAfter < estimatedTokensBefore,
    ...(droppedPromptSections.length > 0 ? { droppedPromptSections } : {}),
  };
}

/** Provider metadata without the signed thinking a reply sends back (Anthropic's blocks, a gateway's
 *  `reasoning_details`), or undefined when nothing else is left. */
export function withoutReplayedThinkingMetadata(
  metadata: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!metadata) return undefined;
  const { anthropicThinking: _blocks, reasoning_details: _details, ...rest } = metadata;
  return Object.keys(rest).length ? rest : undefined;
}

/**
 * The messages without the thinking their replies would send back. On a Claude model with preserved thinking a block is
 * valid only after the system prompt, tools and messages it was written after; once those changed, the turns go
 * without it (the API accepts that, and Claude loses that reasoning). Once out, a block stays out.
 * https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/change-tools-or-instructions
 */
export function withoutReplayedThinking(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((message) => {
    const metadata = message.providerMetadata;
    if (!metadata || !("anthropicThinking" in metadata || "reasoning_details" in metadata)) return message;
    const { providerMetadata: _metadata, ...rest } = message;
    const providerMetadata = withoutReplayedThinkingMetadata(metadata);
    return providerMetadata ? { ...rest, providerMetadata } : rest;
  });
}

/** Whether `messages` starts with `earlier`, message for message: the request before it was not changed, only added to. */
export function startsWithMessages(messages: ChatMessage[], earlier: ChatMessage[]): boolean {
  return (
    earlier.length <= messages.length &&
    earlier.every(
      (message, index) => message === messages[index] || JSON.stringify(message) === JSON.stringify(messages[index]),
    )
  );
}

/**
 * Abstract base for all LLM providers.
 * Every provider must implement the `chat` method as an async generator.
 */
export abstract class BaseLLMProvider {
  protected customRequestHeaders: Record<string, string> = {};

  /** Bind validated connection options without exposing credentials through the facade. */
  public setCustomRequestHeaders(headers: Record<string, string>): void {
    this.customRequestHeaders = { ...headers };
  }

  constructor(
    protected baseUrl: string,
    protected apiKey: string,
    protected defaultMaxContext?: number,
    protected defaultOpenrouterProvider?: string | null,
    protected maxTokensOverride?: number | null,
  ) {}

  /** Cap output max_tokens to the connection-level override, if one is set. */
  protected applyMaxTokensCap(tokens: number): number {
    if (this.maxTokensOverride && tokens > this.maxTokensOverride) return this.maxTokensOverride;
    return tokens;
  }

  /** Returns the connection-level max output tokens override, if set. */
  public get maxTokensOverrideValue(): number | null {
    return this.maxTokensOverride ?? null;
  }

  /** Returns the configured context window for this provider connection, if known. */
  public get maxContextValue(): number | null {
    return typeof this.defaultMaxContext === "number" && Number.isFinite(this.defaultMaxContext)
      ? this.defaultMaxContext
      : null;
  }

  protected fitMessagesToContext(messages: ChatMessage[], options: ContextFitOptions & { model?: string }) {
    const fit = fitMessagesToContext(messages, options, this.defaultMaxContext);
    // A trim changed the messages the tool rounds' thinking was written after (see withoutReplayedThinking).
    // ponytail: a trim that leaves them as the last request had them drops the thinking too. Upgrade path: compare
    // with that request, as runToolRounds does with its own fit.
    return fit.trimmed && options.model && isClaudePreservedThinkingModel(options.model)
      ? { ...fit, messages: withoutReplayedThinking(fit.messages) }
      : fit;
  }

  protected logContextTrim(result: ContextFitResult, model: string): void {
    if (result.trimmed && result.inputBudget) {
      logger.warn(
        "[LLM context] Trimmed prompt for %s from ~%d to ~%d tokens (budget ~%d, maxContext=%d)",
        model,
        result.estimatedTokensBefore,
        result.estimatedTokensAfter,
        result.inputBudget!,
        result.maxContext!,
      );
    }
    // Report spending the reply budget on the prompt as well: a user whose configured Max Tokens
    // never reaches the provider has nothing else to go on (#6614). Single-shot prompts give that
    // budget back by design, so only the floor — where the model can no longer write a reply — is
    // worth a warning.
    const { requestedMaxTokens, maxTokens } = result;
    if (requestedMaxTokens === undefined || maxTokens === undefined || maxTokens >= requestedMaxTokens) return;
    const message =
      "[LLM context] Reply budget for %s reduced from %d to %d tokens to fit the prompt (~%d tokens, maxContext=%d)";
    const report = maxTokens <= MIN_OUTPUT_BUDGET_TOKENS ? logger.warn : logger.debug;
    report.call(logger, message, model, requestedMaxTokens, maxTokens, result.estimatedTokensAfter, result.maxContext!);
  }

  protected resolveOpenrouterProvider(openrouterProvider?: string | null): string | null | undefined {
    return openrouterProvider ?? this.defaultOpenrouterProvider;
  }

  protected applyCustomParameters(body: Record<string, unknown>, options: ChatOptions): void {
    if (!options.customParameters || Object.keys(options.customParameters).length === 0) return;
    const hadStructuralModel = Object.prototype.hasOwnProperty.call(body, "model");
    deepMergeRequestBody(body, options.customParameters);
    if (
      hadStructuralModel &&
      (typeof body.model !== "string" || body.model.trim().length === 0) &&
      options.model.trim().length > 0
    ) {
      logger.warn(
        "[LLM request] Ignoring customParameters.model because it would remove the configured model %s",
        options.model,
      );
      body.model = options.model;
    }
  }

  protected shouldSendParameter(options: ChatOptions, key: GenerationParameterSendKey): boolean {
    return options.enabledParameters?.[key] !== false;
  }

  /**
   * Stream a chat completion. Yields text chunks, optionally returns usage on completion.
   */
  abstract chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, LLMUsage | void, unknown>;

  /**
   * Non-streaming chat completion with tool-use support.
   * Default implementation collects from the streaming generator.
   * If onToken is provided, streams text chunks in real time.
   */
  async chatComplete(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
    let content = "";
    const useStream = options.stream ?? !!options.onToken;
    const gen = this.chat(messages, { ...options, stream: useStream });
    const returnPartialOnStreamFailure = (error: unknown): ChatCompletionResult => {
      if (!content) throw error;
      logger.warn(error, "LLM stream failed after partial content; returning partial completion");
      return { content, toolCalls: [], finishReason: options.signal?.aborted ? "abort" : "error", usage: undefined };
    };

    let result: IteratorResult<string, LLMUsage | void>;
    try {
      try {
        result = await gen.next();
      } catch (error) {
        return returnPartialOnStreamFailure(error);
      }
      while (!result.done) {
        if (result.value) markLlmRequestActivity();
        content += result.value;
        if (options.onToken) {
          await options.onToken(result.value);
        }
        try {
          result = await gen.next();
        } catch (error) {
          return returnPartialOnStreamFailure(error);
        }
      }
      const usage = result.value || undefined;
      return { content, toolCalls: [], finishReason: usage?.finishReason ?? "stop", usage };
    } finally {
      // Close the generator on every exit. A manual `next()` loop does not forward an early
      // return the way `yield*` would, so an `onToken` throw would leave the stream suspended
      // and an admission wrapper around it would never run its finally, leaking the slot.
      await gen.return(undefined).catch((closeError: unknown) => {
        logger.warn(closeError, "Failed to close the completion stream");
      });
    }
  }

  /**
   * Generate embeddings for one or more texts.
   * Default implementation calls the OpenAI-compatible /embeddings endpoint.
   * Override in provider subclasses that use a different API shape.
   */
  async embed(texts: string[], model: string, signal?: AbortSignal): Promise<number[][]> {
    const timeoutMs = getEmbeddingRequestTimeoutMs();
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const headers = this.embeddingHeaders();
    const res = await llmFetch(resolveEmbeddingEndpointUrl(this.baseUrl), {
      method: "POST",
      headers,
      body: JSON.stringify({ input: texts, model }),
      signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal,
      agentOptions: { bodyTimeout: timeoutMs, headersTimeout: timeoutMs },
      bufferResponse: true,
    });
    if (!res.ok) {
      const body = await res.text();
      throw llmHttpErrorFromResponse(`Embedding request failed (${res.status}): ${sanitizeApiError(body)}`, res, body);
    }
    const json = await res.json();
    return parseEmbeddingResponse(json);
  }

  /**
   * Embed documents given as OpenAI-style content parts (text and `image_url`), one vector each, through the same
   * /embeddings endpoint. Servers that run a model that reads pictures take it (llama.cpp's llama-server); others
   * refuse it, which the caller handles.
   */
  async embedContent(documents: unknown[][], model: string, signal?: AbortSignal): Promise<number[][]> {
    const timeoutMs = getEmbeddingRequestTimeoutMs();
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const res = await llmFetch(resolveEmbeddingEndpointUrl(this.baseUrl), {
      method: "POST",
      headers: this.embeddingHeaders(),
      body: JSON.stringify({ input: documents.map((content) => ({ content })), model }),
      signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal,
      agentOptions: { bodyTimeout: timeoutMs, headersTimeout: timeoutMs },
      bufferResponse: true,
    });
    if (!res.ok) {
      const body = await res.text();
      throw llmHttpErrorFromResponse(`Embedding request failed (${res.status}): ${sanitizeApiError(body)}`, res, body);
    }
    return parseEmbeddingResponse(await res.json());
  }

  protected embeddingHeaders(): Record<string, string> {
    return {
      ...this.customRequestHeaders,
      "Content-Type": "application/json",
      Authorization: `Bearer ${this.apiKey}`,
    };
  }
}

export function parseEmbeddingResponse(json: unknown): number[][] {
  const data = Array.isArray(json) ? json : isRecord(json) ? json.data : undefined;
  if (!Array.isArray(data)) {
    throw new Error("Embedding response did not include an embedding array.");
  }

  const items = data.map((item) => {
    if (!isRecord(item) || !Array.isArray(item.embedding)) {
      throw new Error("Embedding response contained an invalid embedding item.");
    }
    // #9960: a nested or non-numeric vector is refused here, where Test embedding and Vectorize see the reason,
    // rather than stored and then dropped at chat time.
    const problem = embeddingVectorProblem(item.embedding);
    if (problem) throw new Error(problem);
    const rawIndex = item.index;
    let index: number | null = null;
    if (rawIndex !== undefined) {
      if (!(typeof rawIndex === "number" && Number.isInteger(rawIndex) && rawIndex >= 0)) {
        throw new Error("Embedding response contained an invalid embedding index.");
      }
      index = rawIndex;
    }
    return {
      embedding: item.embedding as number[],
      index,
    };
  });

  const indexedCount = items.filter((item) => item.index !== null).length;
  if (indexedCount > 0 && indexedCount !== items.length) {
    throw new Error("Embedding response mixed indexed and unindexed items.");
  }

  if (indexedCount === items.length) {
    const ordered: number[][] = [];
    for (const item of items) {
      if (item.index! >= items.length || ordered[item.index!] !== undefined) {
        throw new Error("Embedding response contained duplicate or out-of-range indexes.");
      }
      ordered[item.index!] = item.embedding;
    }
    for (let index = 0; index < items.length; index += 1) {
      if (!ordered[index]) {
        throw new Error("Embedding response indexes did not cover every input.");
      }
    }
    return ordered;
  }

  return items.map((item) => item.embedding);
}

function isUnsafeRequestBodyKey(key: string): boolean {
  return key === "__proto__" || key === "constructor" || key === "prototype";
}

function deepMergeRequestBody(target: Record<string, unknown>, source: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(source)) {
    if (isUnsafeRequestBodyKey(key)) continue;
    if (value === undefined) continue;
    const current = target[key];
    if (isRecord(current) && isRecord(value)) {
      deepMergeRequestBody(current, value);
    } else {
      target[key] = value;
    }
  }
}
