import type { DB } from "../db/connection.js";
import { z } from "zod";
import { isDebugAgentsEnabled } from "../config/runtime-config.js";
import { logDebugOverride } from "../lib/logger.js";
import { requireTranslatorPermission } from "./connections/provider-permission.js";
import { createConnectionsStorage } from "./storage/connections.storage.js";
import { createChatsStorage } from "./storage/chats.storage.js";
import { createAppSettingsStorage } from "./storage/app-settings.storage.js";
import { parseExtra } from "./generation/prompt-attachments.js";
import type { BaseLLMProvider, ChatOptions } from "./llm/base-provider.js";
import { createLLMProvider } from "./llm/provider-registry.js";
import { withConnectionFallbackProvider } from "./llm/connection-fallback-provider.js";
import { resolveAnthropicAdaptiveEffort } from "./llm/providers/anthropic.provider.js";
import {
  withAlwaysOnThinkingHeadroom,
  withConnectionThinkingHeadroom,
} from "./generation/agent-generation-parameters.js";
import { resolveStoredChatOptions, resolveStoredMaxTokens } from "./generation/generation-parameters.js";
import { clampGenerationMaxOutputTokens, resolveThinkingHeadroom } from "./generation/output-token-limits.js";
import {
  DEFAULT_TRANSLATION_SYSTEM_PROMPT,
  PROVIDERS,
  localAuthProviderBaseUrl,
  buildGameTranslationSource,
  resolveTranslationSystemPrompt,
  isClaudeAlwaysThinkingMediumDefaultModel,
  isClaudeManualThinkingModel,
  isClaudeStrictRequestModel,
  isStoredSecretPlaceholder,
  relevantGenerationParameters,
  shouldSuppressUnknownModelParameters,
  TRANSLATOR_DEFAULTS_SETTINGS_KEY,
  type TranslationConfig,
} from "@marinara-engine/shared";
import { decryptStoredSecret, readChatMetadataSecret } from "../utils/stored-secrets.js";
import { isDeeplxLocalUrlsEnabled } from "../config/runtime-config.js";
import { safeFetch, validateOutboundUrl } from "../utils/security.js";
import { resolveBaseUrl } from "../routes/generate/generate-route-utils.js";
import type { GenerationFallbackNotifier } from "./generation/fallback-notification.js";

const GOOGLE_MAX_LENGTH = 5000;

const translateSchema = z.object({
  chatId: z.string().optional(),
  debugMode: z.boolean().optional(),
  text: z.string().min(1).max(50000),
  provider: z.enum(["ai", "deeplx", "deepl", "google"]),
  targetLanguage: z.string().trim().min(1).max(100),
  connectionId: z.string().optional(),
  systemPrompt: z.string().max(5000).optional().nullable(),
  deeplApiKey: z.string().optional(),
  deeplxUrl: z
    .string()
    .url()
    .refine((u) => u.startsWith("http://") || u.startsWith("https://"), {
      message: "DeepLX URL must use http or https",
    })
    .optional(),
});

export async function translateText(db: DB, body: unknown, onFallback?: GenerationFallbackNotifier) {
  const input = translateSchema.parse(body);
  const connections = createConnectionsStorage(db);
  if (input.provider === "deepl") input.deeplApiKey = await resolveDeeplApiKey(db, input);
  switch (input.provider) {
    case "ai":
      return translateWithAI(input, connections, onFallback);
    case "deeplx":
      return translateWithDeepLX(input);
    case "deepl":
      return translateWithDeepL(input);
    case "google":
      return translateWithGoogle(input);
  }
}

/** Translate the saved, final swipe so closing the browser cannot skip translation or its persistence. */
export async function translateGeneratedMessage(
  db: DB,
  input: {
    chatId: string;
    messageId: string;
    swipeIndex: number;
    mode: string;
    config: TranslationConfig;
    debugMode?: boolean;
  },
  onFallback?: GenerationFallbackNotifier,
) {
  const chats = createChatsStorage(db);
  const message = await chats.getMessage(input.messageId);
  if (!message || message.chatId !== input.chatId || message.role !== "assistant") return null;
  const swipe = (await chats.getSwipes(message.id)).find((row) => row.index === input.swipeIndex);
  if (!swipe) return null;
  const extra = parseExtra(swipe.extra);
  if (extra.translationHidden === true || extra.hiddenFromUser === true || extra.commandOnly === true) return null;
  // Game shows a saved translation only when its source matches the text the Game screen builds.
  const text =
    input.mode === "game"
      ? buildGameTranslationSource({ id: message.id, role: message.role, content: swipe.content })
      : swipe.content;
  if (!text.trim() || (extra.translationSource === text && typeof extra.translation === "string" && extra.translation))
    return null;
  // Game can backfill older narration in the browser. Mark this source before
  // the provider call so a reconnect cannot start a second automatic attempt.
  if (
    !(await chats.updateMessageExtraForSwipe(
      message.id,
      swipe.index,
      { automaticTranslationSource: swipe.content },
      swipe.content,
    ))
  )
    return null;
  const { config } = input;
  const { translatedText } = await translateText(
    db,
    {
      chatId: input.chatId,
      text,
      provider: config.provider,
      targetLanguage: config.outputTargetLanguage,
      connectionId: config.connectionId,
      systemPrompt: config.outputSystemPrompt,
      // The chat's saved key is resolved from its settings (it is stored encrypted).
      deeplApiKey: decryptStoredSecret(config.deeplApiKey) || undefined,
      deeplxUrl: config.deeplxUrl,
      debugMode: input.debugMode,
    },
    onFallback,
  );
  if (!translatedText.trim()) throw new Error("Translation provider returned no text");
  return chats.updateMessageExtraForSwipe(
    message.id,
    swipe.index,
    {
      translation: translatedText,
      translationSource: text,
      translationHidden: false,
    },
    swipe.content,
  );
}

/** The connection's saved Reasoning Effort and Max Tokens, not yet fitted to its model or cap. */
function storedTranslationOptions(
  conn: { provider: string; model: string; defaultParameters: unknown },
  defaultMaxTokens: number,
): ChatOptions {
  const { reasoningEffort, enabledParameters } = resolveStoredChatOptions(
    conn.defaultParameters,
    conn.provider,
    conn.model,
  );
  return {
    model: conn.model,
    maxTokens: resolveStoredMaxTokens(conn.defaultParameters, defaultMaxTokens),
    reasoningEffort,
    enableThinking: !!reasoningEffort && reasoningEffort !== "none",
    enabledParameters: {
      maxTokens: enabledParameters?.maxTokens,
      reasoningEffort: enabledParameters?.reasoningEffort,
    },
  };
}

/**
 * Adds room for thinking to Max Tokens, within the model's maximum and the connection's cap. Most providers take
 * thinking from the same limit, and without the room a long translation stops mid-sentence (#11733). The room is sized
 * for the level this request sends, or for the model's own level when it thinks without one. A model without a
 * Reasoning Effort setting keeps the plain limit.
 */
function withThinkingRoom(options: ChatOptions, provider: string, maxTokensOverride: number | null): ChatOptions {
  const { model, reasoningEffort } = options;
  const limits = { provider, model, reasoningEffort, maxTokensOverride };
  const maxTokens = clampGenerationMaxOutputTokens({ ...limits, maxTokens: options.maxTokens ?? 4096 });
  if (provider === "anthropic") return claudeTranslationOptions({ ...options, maxTokens }, maxTokensOverride);
  const withHeadroom =
    options.enableThinking && relevantGenerationParameters({ provider, model }).has("reasoningEffort")
      ? withConnectionThinkingHeadroom
      : withAlwaysOnThinkingHeadroom;
  return { ...options, maxTokens: withHeadroom({ ...limits, maxTokens }) };
}

/** Anthropic's smallest thinking budget; its provider never adds less room than this. */
const CLAUDE_MIN_THINKING_TOKENS = 1024;

/** The Anthropic provider adds the room for thinking itself. This corrects what it starts from. */
function claudeTranslationOptions(options: ChatOptions, cap: number | null): ChatOptions {
  const { model, maxTokens = 4096, enabledParameters } = options;
  const levelOff = enabledParameters?.reasoningEffort === false;
  const level = resolveAnthropicAdaptiveEffort(options);
  if (isClaudeAlwaysThinkingMediumDefaultModel(model)) {
    // These models think whatever the setting says, and the provider gives them Medium's room when no level is saved,
    // but less for Low and none, nor any limit when Max Tokens is off too, for a switched-off level. Those two keep
    // Medium's room.
    if (level !== "low" && !levelOff) return options;
    const withRoom = maxTokens + resolveThinkingHeadroom("medium", maxTokens);
    return {
      ...options,
      maxTokens: clampGenerationMaxOutputTokens({
        provider: "anthropic",
        model,
        maxTokens: withRoom,
        maxTokensOverride: cap,
      }),
      enabledParameters: { ...enabledParameters, maxTokens: true },
    };
  }
  if (!cap || !options.enableThinking || levelOff || isClaudeStrictRequestModel(model)) return options;
  // The provider adds no thinking for a model name the catalog does not know, so nothing has to fit.
  if (shouldSuppressUnknownModelParameters("anthropic", model)) return options;
  // On the other models it adds the room after applying the connection's cap, so what it adds has to fit under the cap:
  // up to twice the answer's tokens, or up to the answer's own number (16000 at most) for the older manual budgets.
  if (cap <= CLAUDE_MIN_THINKING_TOKENS)
    return {
      ...options,
      reasoningEffort: undefined,
      enableThinking: false,
      enabledParameters: { ...enabledParameters, reasoningEffort: false },
    };
  const manual = isClaudeManualThinkingModel(model);
  const mostRoom = manual ? 16000 : resolveThinkingHeadroom(level, cap);
  const answer = Math.max(cap - mostRoom, Math.floor(cap / (manual ? 2 : 3)));
  return { ...options, maxTokens: Math.min(maxTokens, answer, cap - CLAUDE_MIN_THINKING_TOKENS) };
}

// AI Translation (via configured LLM connection)
async function translateWithAI(
  input: z.infer<typeof translateSchema>,
  connections: ReturnType<typeof createConnectionsStorage>,
  onFallback?: GenerationFallbackNotifier,
) {
  if (!input.connectionId) {
    throw Object.assign(new Error("Connection ID is required for AI translation"), { statusCode: 400 });
  }

  const conn = await connections.getWithKey(input.connectionId);
  if (!conn) {
    await connections.throwIfHeldBack(input.connectionId);
    throw Object.assign(new Error("API connection not found"), { statusCode: 400 });
  }

  let baseUrl = conn.baseUrl;
  if (!baseUrl) {
    const providerDef = PROVIDERS[conn.provider as keyof typeof PROVIDERS];
    baseUrl = providerDef?.defaultBaseUrl ?? "";
  }
  const localAuthBaseUrl = localAuthProviderBaseUrl(conn.provider);
  if (!baseUrl && localAuthBaseUrl) baseUrl = localAuthBaseUrl;
  if (!baseUrl) {
    throw Object.assign(new Error("No base URL configured for this connection"), { statusCode: 400 });
  }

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
  const cap = primary.maxTokensOverrideValue;
  const stored = storedTranslationOptions(conn, cap ?? 4096);
  const fallbackConnection = await connections.getFallbackForMain();
  const provider = withConnectionFallbackProvider({
    primary,
    // The room is worked out for the connection that answers. A fallback gets the saved values, not this one's limit.
    wrapProvider: (leg) => {
      const legProvider = leg === primary ? conn.provider : fallbackConnection!.provider;
      const sized: BaseLLMProvider = Object.create(leg);
      sized.chatComplete = (messages, options) =>
        leg.chatComplete(messages, withThinkingRoom(options, legProvider, leg.maxTokensOverrideValue));
      return sized;
    },
    primaryConnectionId: conn.id,
    fallbackConnection,
    fallbackBaseUrl: fallbackConnection ? resolveBaseUrl(fallbackConnection) : "",
    category: "main",
    onFallback,
  });
  const systemPrompt = resolveTranslationSystemPrompt(
    input.systemPrompt?.trim() || DEFAULT_TRANSLATION_SYSTEM_PROMPT,
    input.targetLanguage,
  );
  logDebugOverride(
    input.debugMode === true || isDebugAgentsEnabled(),
    "[translate] system=%s user=%s",
    systemPrompt,
    `Translate the following text to ${input.targetLanguage}:\n\n${input.text}`,
  );
  const result = await provider.chatComplete(
    [
      {
        role: "system",
        content: systemPrompt,
      },
      {
        role: "user",
        content: `Translate the following text to ${input.targetLanguage}:\n\n${input.text}`,
      },
    ],
    {
      // The level as this connection sends it: a Claude cap too small for any thinking leaves it out.
      ...withThinkingRoom(stored, conn.provider, cap),
      maxTokens: stored.maxTokens,
      debugMode: input.debugMode,
      temperature: 0.3,
    },
  );

  return { translatedText: (result.content ?? "").trim() };
}

// DeepLX Translation (self-hosted endpoint)
async function translateWithDeepLX(input: z.infer<typeof translateSchema>) {
  if (!input.deeplxUrl) {
    throw Object.assign(new Error("DeepLX URL is required"), { statusCode: 400 });
  }

  let url: URL;
  try {
    url = new URL("/translate", input.deeplxUrl);
  } catch {
    throw Object.assign(new Error("Invalid DeepLX URL"), { statusCode: 400 });
  }

  await validateOutboundUrl(url, {
    allowLocal: isDeeplxLocalUrlsEnabled(),
    allowedProtocols: ["https:", "http:"],
    flagName: "DEEPLX_LOCAL_URLS_ENABLED",
  }).catch((err) => {
    throw Object.assign(new Error(err instanceof Error ? err.message : "DeepLX URL is not allowed"), {
      statusCode: 400,
    });
  });

  requireTranslatorPermission(url.href);
  const response = await safeFetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: input.text,
      source_lang: "auto",
      target_lang: input.targetLanguage.toUpperCase(),
    }),
    signal: AbortSignal.timeout(15_000),
    policy: {
      allowLocal: isDeeplxLocalUrlsEnabled(),
      allowedProtocols: ["https:", "http:"],
      flagName: "DEEPLX_LOCAL_URLS_ENABLED",
    },
    maxResponseBytes: 1024 * 1024,
  }).catch((err) => {
    if (err.name === "TimeoutError") throw Object.assign(new Error("DeepLX request timed out"), { statusCode: 502 });
    throw err;
  });

  if (!response.ok) {
    throw Object.assign(new Error(`DeepLX returned ${response.status}`), { statusCode: 502 });
  }

  const data = (await response.json()) as { data?: string; alternatives?: string[] };
  const translated = data.data || data.alternatives?.[0] || "";
  return { translatedText: translated };
}

/**
 * Resolve the saved chat key, or translator defaults for requests without a chat id, on the server. Older clients
 * can still send a plaintext key. A mask or encrypted value selects the saved key instead of being sent to DeepL.
 */
export async function resolveDeeplApiKey(
  db: DB,
  input: { chatId?: string; deeplApiKey?: string },
): Promise<string | undefined> {
  const sent = input.deeplApiKey?.trim();
  if (sent && !isStoredSecretPlaceholder(sent)) return sent;
  if (!input.chatId) {
    const defaults = await createAppSettingsStorage(db).get(TRANSLATOR_DEFAULTS_SETTINGS_KEY);
    return readChatMetadataSecret(parseExtra(defaults), "translationDeeplApiKey") || undefined;
  }
  const chat = await createChatsStorage(db).getById(input.chatId);
  if (!chat) return undefined;
  return readChatMetadataSecret(parseExtra(chat.metadata), "translationDeeplApiKey") || undefined;
}

// DeepL API Translation (official)
async function translateWithDeepL(input: z.infer<typeof translateSchema>) {
  if (!input.deeplApiKey) {
    throw Object.assign(new Error("DeepL API key is required"), { statusCode: 400 });
  }

  const isFree = input.deeplApiKey.endsWith(":fx");
  const apiUrl = isFree ? "https://api-free.deepl.com/v2/translate" : "https://api.deepl.com/v2/translate";

  requireTranslatorPermission(apiUrl);
  const response = await safeFetch(apiUrl, {
    method: "POST",
    headers: {
      Authorization: `DeepL-Auth-Key ${input.deeplApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      text: [input.text],
      target_lang: input.targetLanguage.toUpperCase(),
    }),
    signal: AbortSignal.timeout(15_000),
    maxResponseBytes: 1024 * 1024,
  }).catch((err) => {
    if (err.name === "TimeoutError") throw Object.assign(new Error("DeepL request timed out"), { statusCode: 502 });
    throw err;
  });

  if (!response.ok) {
    throw Object.assign(new Error(`DeepL API returned ${response.status}`), { statusCode: 502 });
  }

  const data = (await response.json()) as { translations?: Array<{ text: string }> };
  return { translatedText: data.translations?.[0]?.text ?? "" };
}

// Google Translate (free API)
async function translateWithGoogle(input: z.infer<typeof translateSchema>) {
  if (input.text.length > GOOGLE_MAX_LENGTH) {
    throw Object.assign(
      new Error(
        `Text too long for Google Translate (max ${GOOGLE_MAX_LENGTH} characters). Use DeepL or AI provider for longer texts.`,
      ),
      { statusCode: 400 },
    );
  }

  const url = new URL("https://translate.googleapis.com/translate_a/single");
  url.searchParams.set("client", "gtx");
  url.searchParams.set("sl", "auto");
  url.searchParams.set("tl", input.targetLanguage);
  url.searchParams.set("dt", "t");
  url.searchParams.set("q", input.text);

  requireTranslatorPermission(url.href);
  const response = await safeFetch(url.toString(), {
    signal: AbortSignal.timeout(15_000),
    maxResponseBytes: 1024 * 1024,
  }).catch((err) => {
    if (err.name === "TimeoutError")
      throw Object.assign(new Error("Google Translate request timed out"), { statusCode: 502 });
    throw err;
  });

  if (!response.ok) {
    throw Object.assign(new Error(`Google Translate returned ${response.status}`), { statusCode: 502 });
  }

  const data = (await response.json()) as unknown;

  // Google returns nested arrays: [[["translated text", "original text", ...], ...], ...]
  let translated = "";
  if (Array.isArray(data) && Array.isArray(data[0])) {
    for (const segment of data[0]) {
      if (Array.isArray(segment) && segment[0]) {
        translated += segment[0];
      }
    }
  }

  return { translatedText: translated };
}
