import { allowsDefaultChatModel } from "./local-context-limit.js";
import type { ChatCompletionResult, ChatMessage, ChatOptions, LLMUsage } from "./base-provider.js";
import {
  BaseLLMProvider,
  LLMHttpError,
  isRateLimitError,
  withLlmQueueListener,
  withLlmRequestActivityListener,
  withLlmThinkingListener,
} from "./base-provider.js";
import { getFallbackFirstOutputTimeoutMs } from "../../config/runtime-config.js";
import { createLLMProvider } from "./provider-registry.js";
import { RateLimitAwareProvider, withRateLimitAwareProvider } from "./rate-limit-aware-provider.js";
import { logger } from "../../lib/logger.js";
import { errorMessageWithCause } from "../../utils/error-cause.js";
import {
  keepsCodexDefaultEffort,
  mergeCustomParameters,
  minContextLimit,
  parseStoredGenerationParameters,
} from "../generation/generation-parameters.js";
import {
  currentFallbackAgents,
  markFallbackStart,
  notifyGenerationFallback,
  type GenerationFallbackNotifier,
} from "../generation/fallback-notification.js";
import {
  isConnectionAdmissionFailure,
  splitConnectionAttemptAcrossFallback,
  withConnectionAdmissionProvider,
} from "../generation/connection-admission.js";

import type {
  FallbackConnection,
  GenerationFallbackNotice,
  GenerationFallbackReason,
  GenerationProviderOrigin,
} from "@marinara-engine/shared";
import { isTrueFlag } from "@marinara-engine/shared";
export type { FallbackConnection, GenerationProviderOrigin } from "@marinara-engine/shared";

type ConnectionFallbackProviderArgs = Omit<
  import("@marinara-engine/shared").CapabilityConnectionFallbackOptions,
  "primary"
> & {
  primary: BaseLLMProvider;
  wrapProvider?: (provider: BaseLLMProvider) => BaseLLMProvider;
};

type FallbackFailure = { reason: GenerationFallbackReason; status?: number; detail?: string };

const FAILURE_DETAIL_MAX = 200;

/** What the provider said, in one short line: "Invalid model: foo" from "OpenAI API error 400: Invalid model: foo". */
function failureDetail(error: unknown): string | undefined {
  const text = errorMessageWithCause(error, "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/^[^:\n]*\berror \d{3}:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!text || /^fetch failed$/i.test(text)) return undefined;
  return text.length > FAILURE_DETAIL_MAX ? `${text.slice(0, FAILURE_DETAIL_MAX - 1).trimEnd()}…` : text;
}

const NETWORK_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "EPIPE",
  "UND_ERR_SOCKET",
]);
const TIMEOUT_ERROR_CODES = new Set([
  "ETIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_HEADERS_TIMEOUT",
  "UND_ERR_BODY_TIMEOUT",
]);

/**
 * Sorts a primary failure into the short reason the fallback toast names (#7697).
 * ponytail: reads LLMHttpError statuses and Node error codes; a provider that throws a plain
 * Error is reported as "error" until it throws LLMHttpError too.
 */
export function describeFallbackFailure(error: unknown): FallbackFailure {
  const failure = classifyFallbackFailure(error);
  // The provider's own words go with the short reason, so "error 400" says what was wrong (QC7 p11-02).
  const detail = failureDetail(error);
  return detail ? { ...failure, detail } : failure;
}

function classifyFallbackFailure(error: unknown): FallbackFailure {
  if (error instanceof LLMHttpError) {
    const { status } = error;
    // Anthropic's 529 means the provider is overloaded, not that this key hit its limit.
    if (status === 529) return { reason: "server", status };
    if (isRateLimitError(error)) return { reason: "rate_limit", status };
    // Only 401 says the key was refused: a 403 can also be moderation or an unsupported region.
    if (status === 401) return { reason: "auth", status };
    if (status === 404) return { reason: "not_found", status };
    if (status === 408 || status === 504) return { reason: "timeout", status };
    return { reason: status >= 500 ? "server" : "error", status };
  }
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth += 1) {
    const candidate = current as { name?: unknown; code?: unknown; cause?: unknown };
    if (candidate.name === "TimeoutError") return { reason: "timeout" };
    if (typeof candidate.code === "string") {
      if (TIMEOUT_ERROR_CODES.has(candidate.code)) return { reason: "timeout" };
      if (NETWORK_ERROR_CODES.has(candidate.code)) return { reason: "network" };
    }
    current = candidate.cause;
  }
  // Node's fetch says "fetch failed" for every request that got no answer (a bad port, a refused or unknown address).
  if (error instanceof TypeError && /^fetch failed\b/i.test(error.message)) return { reason: "network" };
  return { reason: "error" };
}

function isAbortFailure(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true;
  if (!error || typeof error !== "object") return false;
  const candidate = error as { name?: unknown; code?: unknown };
  return candidate.name === "AbortError" || candidate.code === "ABORT_ERR";
}

export function prepareAssistantReasoningPrefillMessages(messages: ChatMessage[], supported: boolean): ChatMessage[] {
  if (supported) return messages;

  return messages.flatMap((message) => {
    const metadata = message.providerMetadata;
    if (metadata?.partial !== true || typeof metadata.reasoning_content !== "string") return [message];

    const { partial: _partial, reasoning_content: _reasoningContent, ...remainingMetadata } = metadata;
    const next: ChatMessage = { ...message };
    if (Object.keys(remainingMetadata).length > 0) next.providerMetadata = remainingMetadata;
    else delete next.providerMetadata;

    const hasPayload =
      !!next.content.trim() ||
      !!next.images?.length ||
      !!next.files?.length ||
      Object.keys(next.providerMetadata ?? {}).length > 0 ||
      !!next.tool_calls?.length ||
      !!next.tool_call_id;
    return hasPayload ? [next] : [];
  });
}

/**
 * The primary's first words must come within FALLBACK_FIRST_OUTPUT_TIMEOUT_MS; until then a silent primary is given
 * up for the fallback. A model that stalled with a fallback set waited out the 5-minute stream timeout, or longer
 * while its server sent keep-alives, and the fallback never answered. Once the primary has said
 * something, only the ordinary timeouts apply: a reply already shown cannot move to the fallback.
 */
export class FirstOutputDeadline {
  private readonly controller = new AbortController();
  readonly signal: AbortSignal;
  /** Rejects when the deadline passes; a race against it frees a call that does not stop on its signal. */
  readonly expired: Promise<never>;
  timedOut = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private fire: () => void = () => undefined;
  private endsAt = 0;
  /** Time left while the clock is stopped (see pause()); null while it runs. */
  private remaining: number | null = null;

  constructor(
    parent: AbortSignal | undefined,
    readonly ms: number = getFallbackFirstOutputTimeoutMs(),
  ) {
    this.signal = parent ? AbortSignal.any([parent, this.controller.signal]) : this.controller.signal;
    let reject: (reason: unknown) => void = () => undefined;
    this.expired = new Promise<never>((_resolve, rejectExpired) => {
      reject = rejectExpired;
    });
    this.expired.catch(() => undefined);
    // An unbounded deadline never fires: the call keeps only the ordinary timeouts.
    if (!Number.isFinite(ms)) {
      this.timer = null;
      return;
    }
    this.fire = () => {
      this.timer = null;
      this.timedOut = true;
      const reason = new DOMException(`The model said nothing for ${Math.round(ms / 1000)} s.`, "TimeoutError");
      this.controller.abort(reason);
      reject(reason);
    };
    this.start(ms);
  }

  private start(ms: number): void {
    this.endsAt = Date.now() + ms;
    this.timer = setTimeout(this.fire, ms);
    this.timer.unref?.();
  }

  /**
   * The clock stops while nothing is asked of the primary: its request waits for its account's turn, or the caller has
   * not taken the last piece yet.
   */
  pause(): void {
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = null;
    this.remaining = Math.max(0, this.endsAt - Date.now());
  }

  /** The primary's request goes out, or it is read again: the clock runs on from where it stopped. */
  resume(): void {
    if (this.remaining === null) return;
    const left = this.remaining;
    this.remaining = null;
    this.start(left);
  }

  /**
   * Hands the caller a piece of the primary's answer with the clock stopped. The caller may wait for a slow reader
   * before it has sent the piece on (#11270), and the primary is not read meanwhile: that is not the primary being
   * silent, and the fallback's words must not start while the caller still has some of the piece to send.
   */
  async handOver(deliver: () => unknown): Promise<void> {
    this.pause();
    try {
      await deliver();
    } finally {
      this.resume();
    }
  }

  /**
   * Runs a primary call under the deadline. The clock stops while the call waits in its account's queue, and a
   * thinking event meets the deadline even without text: Opus 5.6 and Sonnet 5.6 can reason for minutes before their
   * first summary.
   */
  watchPrimary<T>(operation: () => T): T {
    return withLlmThinkingListener(
      () => this.met(),
      () => withLlmQueueListener((waiting) => (waiting ? this.pause() : this.resume()), operation),
    );
  }

  /** The primary said something: from here on only the ordinary timeouts apply. */
  met(): void {
    // Heartbeats from the account queue are not the primary speaking: it has not been asked anything yet.
    if (this.remaining !== null) return;
    if (!this.timer) return;
    clearTimeout(this.timer);
    this.timer = null;
  }

  /** The chain is done with the primary, whatever happened: a call still queued never starts the clock again. */
  dispose(): void {
    this.remaining = null;
    this.met();
  }

  /** The reason the fallback toast names. */
  failure(): FallbackFailure {
    return { reason: "timeout", detail: `No answer within ${Math.round(this.ms / 1000)} s` };
  }
}

export function isFallbackConnectionUsable(
  fallbackConnection: FallbackConnection | null | undefined,
  primaryConnectionId: string,
  fallbackBaseUrl: string,
): fallbackConnection is FallbackConnection {
  return (
    !!fallbackConnection &&
    fallbackConnection.id !== primaryConnectionId &&
    (!!fallbackConnection.model?.trim() || allowsDefaultChatModel(fallbackConnection)) &&
    !!fallbackBaseUrl.trim()
  );
}

function fallbackOptions(options: ChatOptions, connection: FallbackConnection): ChatOptions {
  const stored = parseStoredGenerationParameters(connection.defaultParameters);
  const maxTokensOverride =
    typeof connection.maxTokensOverride === "number" && connection.maxTokensOverride > 0
      ? Math.floor(connection.maxTokensOverride)
      : null;
  const maxTokens =
    typeof stored?.maxTokens === "number"
      ? stored.maxTokens
      : typeof options.maxTokens === "number"
        ? options.maxTokens
        : undefined;
  const reasoningSendDisabled = stored?.enabledParameters?.reasoningEffort === false;
  const hasStoredReasoningEffort = stored?.reasoningEffort !== undefined;
  // A Codex fallback with no saved level keeps Codex's default rather than taking the main connection's level.
  const reasoningEffort =
    reasoningSendDisabled || keepsCodexDefaultEffort(connection.provider, stored)
      ? undefined
      : stored?.reasoningEffort === "maximum"
        ? "max"
        : stored?.reasoningEffort === null
          ? "none"
          : (stored?.reasoningEffort ?? options.reasoningEffort);
  const enableThinking = reasoningSendDisabled
    ? false
    : hasStoredReasoningEffort
      ? stored?.reasoningEffort !== null
      : options.enableThinking;

  return {
    ...options,
    model: connection.model,
    maxContext:
      typeof connection.maxContext === "number" && connection.maxContext > 0
        ? Math.floor(connection.maxContext)
        : options.maxContext,
    maxTokens: typeof maxTokens === "number" && maxTokensOverride ? Math.min(maxTokens, maxTokensOverride) : maxTokens,
    temperature: stored?.temperature ?? options.temperature,
    topP: stored?.topP ?? options.topP,
    topK: stored?.topK ?? options.topK,
    minP: stored?.minP ?? options.minP,
    frequencyPenalty: stored?.frequencyPenalty ?? options.frequencyPenalty,
    presencePenalty: stored?.presencePenalty ?? options.presencePenalty,
    reasoningEffort,
    enableThinking,
    verbosity: stored?.verbosity === null ? undefined : (stored?.verbosity ?? options.verbosity),
    serviceTier: stored?.serviceTier ?? options.serviceTier,
    stop: stored?.stopSequences ?? options.stop,
    customParameters: mergeCustomParameters(stored?.customParameters, options.customParameters),
    enabledParameters: stored?.enabledParameters,
    enableCaching: isTrueFlag(connection.enableCaching),
    anthropicExtendedCacheTtl: isTrueFlag(connection.anthropicExtendedCacheTtl),
    cachingAtDepth:
      typeof connection.cachingAtDepth === "number" && connection.cachingAtDepth >= 0 ? connection.cachingAtDepth : 5,
    openrouterProvider: connection.openrouterProvider ?? undefined,
    encryptedReasoningItems: undefined,
  };
}

export class ConnectionFallbackProvider extends BaseLLMProvider {
  constructor(
    private readonly primary: BaseLLMProvider,
    private readonly fallback: BaseLLMProvider,
    private readonly connection: FallbackConnection,
    private readonly category: "main" | "agents" | "feature",
    private readonly onFallback?: GenerationFallbackNotifier,
    /** Reports the one logical attempt's outcome once the primary-plus-fallback chain settles. */
    private readonly settleAttempt?: (outcome: "completed" | "failed") => Promise<void>,
    private readonly onProviderUsed?: (origin: GenerationProviderOrigin) => void,
    private readonly primarySupportsAssistantReasoningPrefill = true,
    private readonly fallbackSupportsAssistantReasoningPrefill = true,
    /** The connection that failed, so the notice can name it alongside the fallback. */
    private readonly primaryConnection?: { id: string; name?: string | null },
  ) {
    super(
      "",
      "",
      minContextLimit(primary.maxContextValue ?? undefined, fallback.maxContextValue ?? undefined),
      null,
      primary.maxTokensOverrideValue,
    );
  }

  private async logFallback(
    error: unknown,
    primaryModel: string | undefined,
    failure: FallbackFailure = describeFallbackFailure(error),
  ): Promise<void> {
    logger.warn(
      error,
      "[%s-fallback] Primary generation failed before producing usable output; retrying with %s (%s)",
      this.category,
      this.connection.name?.trim() || this.connection.id,
      this.connection.model,
    );
    const notice: GenerationFallbackNotice = {
      category: this.category,
      connectionId: this.connection.id,
      connectionName: this.connection.name?.trim() || this.connection.id,
      model: this.connection.model,
    };
    if (this.primaryConnection) {
      notice.failed = { connectionId: this.primaryConnection.id, ...failure };
      const primaryName = this.primaryConnection.name?.trim();
      if (primaryName) notice.failed.connectionName = primaryName;
      if (primaryModel?.trim()) notice.failed.model = primaryModel.trim();
    }
    const agents = currentFallbackAgents();
    if (agents?.length) notice.agents = agents.map((agent) => ({ ...agent }));
    try {
      await (this.onFallback ?? notifyGenerationFallback)(notice);
    } catch (noticeError) {
      logger.warn(noticeError, "[%s-fallback] Failed to report fallback activation", this.category);
    }
  }

  async *chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, LLMUsage | void, unknown> {
    // Only the whole chain's result is the logical attempt's outcome. Reporting a leg's own
    // result would record a successful fallback as the primary's failure, and would call an
    // empty-primary-then-rejected-fallback chain completed.
    //
    // Delivered output settles the attempt just as completion does: a consumer that walks away
    // after reading usable tokens, or a stream that breaks after emitting them, got what the
    // attempt was for. Tracking here rather than reusing chatChain's own flag covers tokens the
    // fallback leg delivered too — that flag only watches the primary.
    let delivered = false;
    let outcome: "completed" | "failed" = "failed";
    const chain = this.chatChain(messages, options);
    try {
      let result = await chain.next();
      while (!result.done) {
        delivered ||= result.value.trim().length > 0;
        yield result.value;
        result = await chain.next();
      }
      outcome = "completed";
      return result.value;
    } finally {
      // The manual loop does not forward an early return the way `yield*` would, so close the
      // chain explicitly or its own cleanup — and the admission slots it holds — never runs.
      await chain.return(undefined).catch((closeError: unknown) => {
        logger.warn(closeError, "[%s-fallback] Failed to close the fallback chain", this.category);
      });
      await this.settleAttempt?.(outcome === "completed" || delivered ? "completed" : "failed");
    }
  }

  private async *chatChain(
    messages: ChatMessage[],
    options: ChatOptions,
  ): AsyncGenerator<string, LLMUsage | void, unknown> {
    let emittedUsableOutput = false;
    let reportedPrimary = false;
    const reportPrimary = () => {
      if (reportedPrimary) return;
      reportedPrimary = true;
      this.onProviderUsed?.({ kind: "primary" });
    };
    // A reply asked for without streaming arrives all at once at the end: like chatComplete, it keeps the ordinary
    // timeouts instead of a deadline that would only cap its total time.
    const deadline = new FirstOutputDeadline(
      options.signal,
      options.stream === false ? Number.POSITIVE_INFINITY : undefined,
    );
    try {
      const primaryOptions: ChatOptions = {
        ...options,
        signal: deadline.signal,
        ...(options.onToken
          ? {
              onToken: async (chunk: string) => {
                // Given up on: a late or already-buffered primary callback must not reach the caller after the fallback.
                if (deadline.timedOut) return;
                emittedUsableOutput ||= chunk.trim().length > 0;
                if (chunk.trim().length > 0) {
                  deadline.met();
                  reportPrimary();
                }
                await deadline.handOver(() => options.onToken?.(chunk));
              },
            }
          : {}),
        // Reasoning is the model at work: a thinking model is not silent, whether or not the caller shows it.
        onThinking: (chunk: string) => {
          if (deadline.timedOut) return;
          if (chunk.trim()) deadline.met();
          options.onThinking?.(chunk);
        },
      };
      const generation = this.primary.chat(
        prepareAssistantReasoningPrefillMessages(messages, this.primarySupportsAssistantReasoningPrefill),
        primaryOptions,
      );
      try {
        const next = () => {
          const step = deadline.watchPrimary(() => generation.next());
          // A step still running when the deadline passed may fail later: that failure is no one's to report.
          step.catch(() => undefined);
          return Promise.race([step, deadline.expired]);
        };
        let result = await next();
        while (!result.done) {
          emittedUsableOutput ||= result.value.trim().length > 0;
          if (result.value.trim().length > 0) {
            deadline.met();
            reportPrimary();
          }
          // The caller's time with the piece is not the primary's, as in handOver().
          deadline.pause();
          yield result.value;
          deadline.resume();
          result = await next();
        }
        if (emittedUsableOutput || options.signal?.aborted) {
          if (emittedUsableOutput) reportPrimary();
          return result.value;
        }
      } finally {
        // Drive the primary to completion if our consumer abandoned us mid-stream. The manual
        // loop above does not forward an early return the way `yield*` would, so without this
        // an admission wrapper around the primary never runs its own finally and leaks the
        // connection's foreground slot for the lifetime of the process. A cleanup rejection is
        // logged rather than thrown: the provider error the catch below inspects is what decides
        // whether we fall back, and it must not be replaced by a teardown failure. A primary that
        // missed its deadline may still be stuck in a call that ignores its signal: it closes on its
        // own time, and the fallback does not wait for it.
        const closing = generation.return(undefined).catch((closeError: unknown) => {
          logger.warn(closeError, "[%s-fallback] Failed to close the primary generation stream", this.category);
        });
        if (!deadline.timedOut) await closing;
      }
      await this.logFallback(new Error("Primary provider returned an empty completion"), options.model, {
        reason: "empty",
      });
    } catch (error) {
      if (deadline.timedOut && !emittedUsableOutput && !options.signal?.aborted) {
        await this.logFallback(error, options.model, deadline.failure());
      } else {
        if (emittedUsableOutput || isAbortFailure(error, options.signal) || isConnectionAdmissionFailure(error))
          throw error;
        await this.logFallback(error, options.model);
      }
    } finally {
      deadline.dispose();
    }
    options.signal?.throwIfAborted();
    markFallbackStart();
    let reportedFallback = false;
    const reportFallback = () => {
      if (reportedFallback) return;
      reportedFallback = true;
      this.onProviderUsed?.({
        kind: "fallback",
        provider: this.connection.provider,
        model: this.connection.model,
      });
    };
    const nextOptions = fallbackOptions(options, this.connection);
    if (nextOptions.onToken) {
      const onToken = nextOptions.onToken;
      nextOptions.onToken = async (chunk: string) => {
        if (chunk.trim().length > 0) reportFallback();
        await onToken(chunk);
      };
    }
    const fallbackGeneration = this.fallback.chat(
      prepareAssistantReasoningPrefillMessages(messages, this.fallbackSupportsAssistantReasoningPrefill),
      nextOptions,
    );
    try {
      let result = await fallbackGeneration.next();
      while (!result.done) {
        if (result.value.trim().length > 0) reportFallback();
        yield result.value;
        result = await fallbackGeneration.next();
      }
      reportFallback();
      return result.value;
    } finally {
      await fallbackGeneration.return(undefined).catch((closeError: unknown) => {
        logger.warn(closeError, "[%s-fallback] Failed to close the fallback generation stream", this.category);
      });
    }
  }

  async chatComplete(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
    let outcome: "completed" | "failed" = "failed";
    try {
      const result = await this.chatCompleteChain(messages, options);
      outcome = "completed";
      return result;
    } finally {
      await this.settleAttempt?.(outcome);
    }
  }

  private async chatCompleteChain(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
    // Text the primary already streamed through onToken has reached the caller, so a fallback
    // reply would be appended after it, exactly as in chatChain. A keepalive-only onToken kept
    // nothing, so its caller still gets the fallback's reply.
    let emittedUsableOutput = false;
    // A caller that reads the reply token by token shows when the model speaks. One that asked for a streamed reply
    // without reading tokens only sees the provider's data arrive, so any data counts as an answer then. A reply that
    // is not streamed arrives all at once at the end, so a deadline would only cap its total time: it keeps the
    // ordinary timeouts instead.
    // Streamed the way the providers decide it: an explicit `stream` wins, else a caller with onToken streams.
    const streamed = options.stream ?? !!options.onToken;
    const deadline = new FirstOutputDeadline(options.signal, streamed ? undefined : Number.POSITIVE_INFINITY);
    try {
      const primaryOptions: ChatOptions = {
        ...options,
        signal: deadline.signal,
        ...(options.onToken
          ? {
              onToken: async (chunk: string) => {
                // Given up on: a late or already-buffered primary callback must not reach the caller after the fallback.
                if (deadline.timedOut) return;
                if (chunk.trim().length > 0) {
                  deadline.met();
                  if (!options.onTokenKeepaliveOnly) emittedUsableOutput = true;
                }
                await deadline.handOver(() => options.onToken?.(chunk));
              },
            }
          : {}),
        onThinking: (chunk: string) => {
          if (deadline.timedOut) return;
          if (chunk.trim()) deadline.met();
          options.onThinking?.(chunk);
        },
      };
      const call = () =>
        deadline.watchPrimary(() =>
          this.primary.chatComplete(
            prepareAssistantReasoningPrefillMessages(messages, this.primarySupportsAssistantReasoningPrefill),
            primaryOptions,
          ),
        );
      // A caller with onToken hears the model's own text (shown or not), so the deadline waits for that: raw bytes
      // such as SSE keepalive comments are not output. Without onToken, any data from the model counts.
      const pending = options.onToken ? call() : withLlmRequestActivityListener(() => deadline.met(), call);
      pending.catch(() => undefined);
      const result = await Promise.race([pending, deadline.expired]);
      deadline.met();
      const hasUsableOutput = emittedUsableOutput || Boolean(result.content?.trim()) || result.toolCalls.length > 0;
      if (hasUsableOutput || options.signal?.aborted) {
        if (hasUsableOutput) this.onProviderUsed?.({ kind: "primary" });
        return result;
      }
      await this.logFallback(new Error("Primary provider returned an empty completion"), options.model, {
        reason: "empty",
      });
    } catch (error) {
      if (deadline.timedOut && !emittedUsableOutput && !options.signal?.aborted) {
        await this.logFallback(error, options.model, deadline.failure());
      } else {
        if (emittedUsableOutput || isAbortFailure(error, options.signal) || isConnectionAdmissionFailure(error))
          throw error;
        await this.logFallback(error, options.model);
      }
    } finally {
      deadline.dispose();
    }
    options.signal?.throwIfAborted();
    markFallbackStart();
    const result = await this.fallback.chatComplete(
      prepareAssistantReasoningPrefillMessages(messages, this.fallbackSupportsAssistantReasoningPrefill),
      fallbackOptions(options, this.connection),
    );
    this.onProviderUsed?.({
      kind: "fallback",
      provider: this.connection.provider,
      model: this.connection.model,
    });
    return result;
  }

  async embed(texts: string[], model: string, signal?: AbortSignal): Promise<number[][]> {
    return this.primary.embed(texts, model, signal);
  }

  async embedContent(documents: unknown[][], model: string, signal?: AbortSignal): Promise<number[][]> {
    return this.primary.embedContent(documents, model, signal);
  }
}

export function withConnectionFallbackProvider({
  primary,
  wrapProvider = (provider) => provider,
  primaryConnectionId,
  primaryConnectionName,
  fallbackConnection,
  fallbackBaseUrl,
  category,
  onFallback,
  onProviderUsed,
  admissionMode = { kind: "foreground" },
  primarySupportsAssistantReasoningPrefill = true,
  fallbackSupportsAssistantReasoningPrefill = true,
}: ConnectionFallbackProviderArgs): BaseLLMProvider {
  const { primaryMode, fallbackMode, settle } = splitConnectionAttemptAcrossFallback(admissionMode);
  // A primary that is already wrapped (createLLMProvider with a connectionId, or a capability package passing
  // one to llm.withFallback) is unwrapped: the layer added below replaces it. Two layers would take two shared
  // account slots for one request and deadlock at a cap of 1.
  const primaryLeg = primary instanceof RateLimitAwareProvider ? primary.provider : primary;
  if (!isFallbackConnectionUsable(fallbackConnection, primaryConnectionId, fallbackBaseUrl)) {
    // No fallback exists, so the primary is the whole logical attempt and owns its own outcome.
    // Rate-limit-aware wraps outside admission so a 429 pauses/retries this connection here too —
    // the main chat/agent path builds `primary` without a connectionId, so it is added here.
    return withRateLimitAwareProvider(
      withConnectionAdmissionProvider(wrapProvider(primaryLeg), primaryConnectionId, admissionMode),
      primaryConnectionId,
    );
  }
  // A fallback exists, so a transient failure on the primary goes straight to it instead of
  // waiting out a transient backoff first (PROVIDER_RETRY_TRANSIENT_ERRORS). Rate limits are
  // unchanged.
  const admittedPrimary = withRateLimitAwareProvider(
    withConnectionAdmissionProvider(wrapProvider(primaryLeg), primaryConnectionId, primaryMode),
    primaryConnectionId,
    { transientRetry: false },
  );
  const fallback = withRateLimitAwareProvider(
    withConnectionAdmissionProvider(
      wrapProvider(
        createLLMProvider(
          fallbackConnection.provider,
          fallbackBaseUrl,
          fallbackConnection.apiKey,
          fallbackConnection.maxContext,
          fallbackConnection.openrouterProvider,
          fallbackConnection.maxTokensOverride,
          isTrueFlag(fallbackConnection.claudeFastMode),
          isTrueFlag(fallbackConnection.treatAsLocalEndpoint),
          fallbackConnection.defaultParameters,
        ),
      ),
      fallbackConnection.id,
      fallbackMode,
    ),
    fallbackConnection.id,
  );
  return new ConnectionFallbackProvider(
    admittedPrimary,
    fallback,
    fallbackConnection,
    category,
    onFallback,
    settle,
    onProviderUsed,
    primarySupportsAssistantReasoningPrefill,
    fallbackSupportsAssistantReasoningPrefill,
    { id: primaryConnectionId, name: primaryConnectionName },
  );
}
