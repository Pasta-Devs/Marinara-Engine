// Game: the model calls Game Mode makes (#10605): the connection and its stored parameters, the call options, the
// Request timeouts watchdog and the one-asset-run-per-chat lock.
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { type GameChatModel, resolveGameConnection } from "./connection.service.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import { withConnectionFallbackProvider } from "../llm/connection-fallback-provider.js";
import { resolveBaseUrl } from "../generation/connection-base-url.js";
import {
  type GenerationParameters,
  type GameInitialSetupConnectionSnapshot,
  partialInput,
  generationParametersSchema,
  type GenerationParameterSendMap,
  type APIProvider,
  isClaudeNoSamplingModel,
} from "@marinara-engine/shared";
import {
  type ModelAccessPolicy,
  resolveModelAccessPolicy,
  mergeModelContextLimit,
  resolveStoredModelContextLimit,
} from "../generation/model-access-policy.js";
import { jsonishLooksTruncated } from "./jsonish.js";
import type { ChatOptions, ChatMessage, ChatCompletionResult } from "../llm/base-provider.js";
import {
  mergeCustomParameters,
  resolveStoredChatOptions,
  resolveStoredMaxTokens,
} from "../generation/generation-parameters.js";
import { withAlwaysOnThinkingHeadroom } from "../generation/agent-generation-parameters.js";
import { GenerationTimeoutError } from "../../lib/app-error.js";
import { getChatGenerationTimeoutMs } from "../../config/runtime-config.js";
import { logger } from "../../lib/logger.js";

export async function resolveConnection(
  connections: Pick<ReturnType<typeof createConnectionsStorage>, "getWithKey" | "listRandomPool">,
  connId: string | null | undefined,
  chat: GameChatModel,
) {
  const { conn, baseUrl } = await resolveGameConnection(connections, connId, chat);
  return { conn, baseUrl, defaultGenerationParameters: parseStoredGenerationParameters(conn.defaultParameters) };
}

export async function createGameMainProvider(
  connections: ReturnType<typeof createConnectionsStorage>,
  conn: Awaited<ReturnType<ReturnType<typeof createConnectionsStorage>["getWithKey"]>>,
  baseUrl: string,
) {
  if (!conn) throw new Error("API connection not found");
  const primary = createLLMProvider(
    conn.provider,
    baseUrl,
    conn.apiKey,
    conn.maxContext,
    conn.openrouterProvider,
    conn.maxTokensOverride,
    conn.claudeFastMode === "true",
    conn.treatAsLocalEndpoint === "true",
    conn.defaultParameters,
  );
  const fallbackConnection = await connections.getFallbackForMain();
  return withConnectionFallbackProvider({
    primary,
    primaryConnectionId: conn.id,
    fallbackConnection,
    fallbackBaseUrl: fallbackConnection ? resolveBaseUrl(fallbackConnection) : "",
    category: "main",
  });
}

export type StoredGenerationParameters = Partial<GenerationParameters>;

type InitialSetupConnectionRow = {
  name?: unknown;
  provider?: unknown;
  model?: unknown;
  imageGenerationSource?: unknown;
  imageService?: unknown;
  videoGenerationSource?: unknown;
  videoService?: unknown;
  audioSource?: unknown;
};

export function snapshotInitialSetupConnection(
  connection: InitialSetupConnectionRow | null | undefined,
): GameInitialSetupConnectionSnapshot | null {
  if (!connection || typeof connection.name !== "string" || !connection.name.trim()) return null;
  const firstString = (...values: unknown[]) =>
    values.find((value): value is string => typeof value === "string" && value.trim().length > 0)?.trim() ?? null;
  return {
    name: connection.name.trim(),
    provider: firstString(connection.provider),
    model: firstString(connection.model),
    service: firstString(
      connection.imageService,
      connection.videoService,
      connection.audioSource,
      connection.imageGenerationSource,
      connection.videoGenerationSource,
    ),
  };
}

export function parseStoredGenerationParameters(raw: unknown): StoredGenerationParameters | null {
  let parsed = raw;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }

  const result = partialInput(generationParametersSchema).safeParse(parsed);
  return result.success ? result.data : null;
}

export function mergeStoredGenerationParameters(...sources: Array<unknown>): StoredGenerationParameters | null {
  const merged: StoredGenerationParameters = {};
  for (const source of sources) {
    const parsed = parseStoredGenerationParameters(source);
    if (parsed) {
      const { customParameters, enabledParameters, ...rest } = parsed;
      Object.assign(merged, rest);
      if (customParameters) {
        merged.customParameters = mergeCustomParameters(merged.customParameters, customParameters);
      }
      if (enabledParameters) {
        merged.enabledParameters = { ...(merged.enabledParameters ?? {}), ...enabledParameters };
      }
    }
  }
  return Object.keys(merged).length > 0 ? merged : null;
}

function mergeEnabledParameters(
  ...sources: Array<GenerationParameterSendMap | null | undefined>
): GenerationParameterSendMap | undefined {
  const merged: GenerationParameterSendMap = {};
  for (const source of sources) {
    if (source) Object.assign(merged, source);
  }
  return Object.keys(merged).length > 0 ? merged : undefined;
}

/**
 * Chat-wide generation parameters (`meta.chatParameters`) are edited against the chat's own
 * connection. A dedicated satellite connection (Scene Analysis, illustrator prompt, storyboard
 * planner) must run on its own defaults only: provider-specific `customParameters` such as an
 * OpenRouter `provider` routing object otherwise leak into a provider that rejects them.
 *
 * The chat parameters are inherited only when the resolved connection is the chat's own
 * connection. A chat on the random pool has no single id to compare against, so it inherits
 * whenever no dedicated connection was requested. A fallback to some other connection (for
 * example the default agent connection) never inherits, even when nothing was requested.
 */
export function inheritsChatGenerationParameters(args: {
  requestedConnectionId: string | null | undefined;
  resolvedConnectionId: string;
  chatConnectionId: string | null | undefined;
}): boolean {
  const requested = args.requestedConnectionId || null;
  if (args.resolvedConnectionId === args.chatConnectionId) return true;
  if (requested) return requested === args.chatConnectionId;
  return args.chatConnectionId === "random";
}

export function resolveStoredGameGenerationParameters(
  meta: Record<string, unknown> | null | undefined,
  connectionDefaults: StoredGenerationParameters | null | undefined,
  options: { includeChatParameters?: boolean } = {},
) {
  const { includeChatParameters = true } = options;
  const setupConfig = (meta?.gameSetupConfig as Record<string, unknown> | null | undefined) ?? null;
  return mergeStoredGenerationParameters(
    connectionDefaults,
    setupConfig?.generationParameters,
    includeChatParameters ? meta?.chatParameters : undefined,
  );
}

export function resolveGameModelAccessPolicy(args: {
  provider: APIProvider | string | null | undefined;
  model: string | null | undefined;
  maxContext?: unknown;
  parameters: StoredGenerationParameters | null | undefined;
}): ModelAccessPolicy {
  const policy = resolveModelAccessPolicy({
    provider: args.provider,
    model: args.model,
    maxContext: args.maxContext,
  });
  return {
    ...policy,
    effectiveMaxContext: mergeModelContextLimit(
      policy,
      policy.effectiveMaxContext,
      resolveStoredModelContextLimit(policy, args.parameters),
    ),
  };
}

export function isLengthFinishReason(finishReason: unknown): boolean {
  return typeof finishReason === "string" && finishReason.trim().toLowerCase() === "length";
}

export function isLikelyTruncatedJsonResponse(raw: string, finishReason: unknown): boolean {
  return isLengthFinishReason(finishReason) || jsonishLooksTruncated(raw);
}

export function assertCompleteGameJson(raw: string, finishReason: unknown) {
  if (isLikelyTruncatedJsonResponse(raw, finishReason))
    throw new Error(
      "The response was cut off before its JSON completed. Increase this connection's max output tokens or use a model with a larger output limit, then try again.",
    );
}

/** Helper settings are defaults; saved connection/chat parameters take precedence. */
export function gameGenOptions(
  model: string,
  defaults: Partial<ChatOptions> = {},
  parameters: StoredGenerationParameters | null = null,
  provider?: APIProvider | string | null,
): ChatOptions {
  const stored = resolveStoredChatOptions(parameters, provider ?? "", model);
  const maxTokens = resolveStoredMaxTokens(parameters, defaults.maxTokens ?? 8192);
  const options: ChatOptions = {
    model,
    temperature: 1,
    topP: 1,
    ...defaults,
    ...Object.fromEntries(Object.entries(stored).filter(([, value]) => value !== undefined)),
    maxTokens,
    maxContext: parameters?.maxContext ?? defaults.maxContext,
    customParameters: mergeCustomParameters(defaults.customParameters, stored.customParameters),
    enabledParameters: mergeEnabledParameters(defaults.enabledParameters, stored.enabledParameters),
  };
  // Explicitly disabling a setting must also clear a helper default. A level named with nothing saved (Gemini 4 Argon
  // and Carbon) is sent too, so the call thinks with it.
  if (
    stored.reasoningEffort !== undefined ||
    parameters?.reasoningEffort !== undefined ||
    parameters?.enabledParameters?.reasoningEffort === false
  ) {
    options.reasoningEffort = stored.reasoningEffort;
    options.enableThinking = !!stored.reasoningEffort && stored.reasoningEffort !== "none";
  }
  if (parameters?.verbosity !== undefined) options.verbosity = stored.verbosity;
  options.maxTokens = withAlwaysOnThinkingHeadroom({
    provider: provider ?? "",
    model,
    maxTokens,
    reasoningEffort: options.reasoningEffort,
  });

  if (resolveModelAccessPolicy({ provider, model }).suppressModelParameters) {
    return {
      model,
      suppressModelParameters: true,
      maxTokens: options.maxTokens,
      maxContext: options.maxContext,
      stream: options.stream,
      onToken: options.onToken,
      onTokenKeepaliveOnly: options.onTokenKeepaliveOnly,
      onThinking: options.onThinking,
      onResponseParts: options.onResponseParts,
      signal: options.signal,
      customParameters: options.customParameters,
      enabledParameters: options.enabledParameters,
    };
  }
  if (isClaudeNoSamplingModel(model)) {
    delete options.temperature;
    delete options.topP;
    delete options.topK;
  }
  return options;
}

export const GAME_SETUP_DEFAULT_OUTPUT_TOKENS = 16_384;

export const EXPERIENCE_GENERATION_MIN_OUTPUT_TOKENS = 1_024;

export const SESSION_CONCLUSION_DEFAULT_OUTPUT_TOKENS = 8192;

export const CAMPAIGN_PROGRESSION_DEFAULT_OUTPUT_TOKENS = SESSION_CONCLUSION_DEFAULT_OUTPUT_TOKENS;

export const GAME_ASSET_GENERATION_TIMEOUT_MS = 45 * 60 * 1000;

export const GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS = 31 * 60 * 1000;

export const GAME_STORYBOARD_ILLUSTRATOR_TIMEOUT_MS = 3 * 60 * 1000;

export const GAME_STORYBOARD_ANIMATION_REFINEMENT_TIMEOUT_MS = 60 * 1000;

export const GAME_ASSET_PORTRAIT_CONCURRENCY = 2;

export const GAME_STORYBOARD_IMAGE_FRAME_CONCURRENCY = 4;

export const GAME_STORYBOARD_VIDEO_FRAME_CONCURRENCY = 2;

export const gameAssetGenerationLocks = new Map<string, Promise<void>>();

/** Which Request timeouts row limits a Game model call: Text generation, or Game image prompts. */
export type GameGenerationTimeoutSetting = "chat" | "imagePrompt";

export class GameGenerationTimeoutError extends GenerationTimeoutError {
  constructor(label: string, timeoutMs: number, setting: GameGenerationTimeoutSetting) {
    super(label, timeoutMs, { task: setting === "imagePrompt" ? "imagePrompt" : "text", setting });
    this.name = "GameGenerationTimeoutError";
  }
}

function createGameGenerationWatchdog(
  controller: AbortController,
  label: string,
  timeoutMs: number,
  setting: GameGenerationTimeoutSetting,
) {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timeoutError = new GameGenerationTimeoutError(label, timeoutMs, setting);
  let rejectTimeout: (error: GameGenerationTimeoutError) => void = () => {};
  const promise = new Promise<never>((_, reject) => {
    rejectTimeout = reject;
  });
  const reset = () => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => {
      controller.abort(timeoutError);
      rejectTimeout(timeoutError);
    }, timeoutMs);
    timeout.unref?.();
  };
  const clear = () => {
    if (timeout) clearTimeout(timeout);
  };

  reset();
  return { promise, reset, clear };
}

/** The part of a reply the abort tracker watches: its response finishing, or closing first. */
type ResponseEvents = {
  raw: {
    once(event: "finish" | "close", listener: () => void): unknown;
    off(event: "finish" | "close", listener: () => void): unknown;
  };
};

/** `setting` names the Request timeouts row `timeoutMs` comes from, so running out answers the 504 the Game wait
 *  answers (#10923); without it the timer raises a plain Error. */
export function createResponseAbortTracker(
  reply: ResponseEvents | null,
  timeoutMs: number,
  label: string,
  setting?: GameGenerationTimeoutSetting,
): { signal: AbortSignal; touch: () => void; cleanup: () => void } {
  const controller = new AbortController();
  let finished = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const abort = (reason: Error) => {
    if (!controller.signal.aborted) controller.abort(reason);
  };
  const touch = () => {
    if (controller.signal.aborted) return;
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => {
      abort(
        setting
          ? new GameGenerationTimeoutError(label, timeoutMs, setting)
          : new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)} seconds`),
      );
    }, timeoutMs);
    timeout.unref?.();
  };

  const cleanup = () => {
    if (timeout) clearTimeout(timeout);
    reply?.raw.off("finish", onFinish);
    reply?.raw.off("close", onClose);
  };
  const onFinish = () => {
    finished = true;
    cleanup();
  };
  const onClose = () => {
    if (!finished) abort(new Error(`${label} cancelled because the client disconnected`));
    cleanup();
  };

  reply?.raw.once("finish", onFinish);
  reply?.raw.once("close", onClose);
  touch();
  return { signal: controller.signal, touch, cleanup };
}

/** A model call's AbortSignal, from the route: it times out after `timeoutMs`, and stops when the client disconnects. */
export type ResponseAbortSignal = (timeoutMs: number, label: string) => AbortSignal;

// Game calls wait for the Text generation timeout (CHAT_GENERATION_TIMEOUT_MS) between outputs, like
// chats. Thinking is output too: a reasoning model can think for minutes before its first token (#7177).
// Calls without onToken keep a total cap, even on providers that always stream their thinking.
export async function runGameChatComplete(
  provider: { chatComplete(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> },
  messages: ChatMessage[],
  options: ChatOptions,
  label: string,
  timeoutMs = getChatGenerationTimeoutMs(),
  timeoutSetting: GameGenerationTimeoutSetting = "chat",
): Promise<ChatCompletionResult> {
  const controller = new AbortController();
  const parentSignal = options.signal;
  const abortFromParent = () => controller.abort(parentSignal?.reason);
  if (parentSignal?.aborted) {
    abortFromParent();
  } else {
    parentSignal?.addEventListener("abort", abortFromParent, { once: true });
  }

  const watchdog = createGameGenerationWatchdog(controller, label, timeoutMs, timeoutSetting);
  const { onToken, onThinking } = options;
  const watchedOptions: ChatOptions = {
    ...options,
    signal: controller.signal,
    ...(onToken
      ? {
          onToken: async (chunk: string) => {
            watchdog.reset();
            await onToken(chunk);
          },
          onThinking: (chunk: string) => {
            watchdog.reset();
            onThinking?.(chunk);
          },
        }
      : {}),
  };

  try {
    const result = await Promise.race([provider.chatComplete(messages, watchedOptions), watchdog.promise]);
    // A provider whose stream was aborted ends it quietly with what it had, often nothing. That is no
    // reply to parse (a world setup whose stream was cut came back as an
    // empty world): the call fails at once, with why it was stopped.
    if (controller.signal.aborted) throw abortReasonAsError(controller.signal, `${label} was cancelled`);
    return result;
  } finally {
    watchdog.clear();
    parentSignal?.removeEventListener("abort", abortFromParent);
  }
}

export async function runGameChatStream(
  provider: { chat(messages: ChatMessage[], options: ChatOptions): AsyncIterable<string> },
  messages: ChatMessage[],
  options: ChatOptions,
  label: string,
  timeoutMs = getChatGenerationTimeoutMs(),
  timeoutSetting: GameGenerationTimeoutSetting = "chat",
): Promise<string> {
  const controller = new AbortController();
  const parentSignal = options.signal;
  const abortFromParent = () => controller.abort(parentSignal?.reason);
  if (parentSignal?.aborted) {
    abortFromParent();
  } else {
    parentSignal?.addEventListener("abort", abortFromParent, { once: true });
  }

  const watchdog = createGameGenerationWatchdog(controller, label, timeoutMs, timeoutSetting);
  const onThinking = options.onThinking;
  const streamOptions: ChatOptions = {
    ...options,
    signal: controller.signal,
    stream: true,
    onThinking: (chunk: string) => {
      watchdog.reset();
      onThinking?.(chunk);
    },
  };
  const streamPromise = (async () => {
    let streamed = "";
    for await (const chunk of provider.chat(messages, streamOptions)) {
      watchdog.reset();
      streamed += chunk;
    }
    return streamed;
  })();

  try {
    return await Promise.race([streamPromise, watchdog.promise]);
  } finally {
    watchdog.clear();
    parentSignal?.removeEventListener("abort", abortFromParent);
  }
}

export function abortReasonAsError(signal: AbortSignal, fallback: string): Error {
  return signal.reason instanceof Error ? signal.reason : new Error(fallback);
}

function waitForPreviousGameAssetGeneration(
  chatId: string,
  previous: Promise<void>,
  signal: AbortSignal,
): Promise<void> {
  if (signal.aborted) return Promise.reject(abortReasonAsError(signal, "Game asset generation cancelled"));

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      signal.removeEventListener("abort", onAbort);
    };
    const onAbort = () => {
      cleanup();
      reject(abortReasonAsError(signal, "Game asset generation cancelled"));
    };

    signal.addEventListener("abort", onAbort, { once: true });
    previous
      .catch(() => undefined)
      .then(() => {
        cleanup();
        resolve();
      });

    logger.info("[game/generate-assets] waiting for in-flight asset generation for chat %s", chatId);
  });
}

export async function acquireGameAssetGenerationLock(chatId: string, signal: AbortSignal): Promise<() => void> {
  const previous = gameAssetGenerationLocks.get(chatId);
  if (previous) {
    await waitForPreviousGameAssetGeneration(chatId, previous, signal);
  }

  let releasePromise: () => void = () => undefined;
  const current = new Promise<void>((resolve) => {
    releasePromise = resolve;
  });
  gameAssetGenerationLocks.set(chatId, current);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    releasePromise();
    if (gameAssetGenerationLocks.get(chatId) === current) {
      gameAssetGenerationLocks.delete(chatId);
    }
  };
}
