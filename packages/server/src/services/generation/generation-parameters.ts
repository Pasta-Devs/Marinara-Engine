import { partialInput } from "@marinara-engine/shared";
import {
  DEFAULT_AGENT_MAX_TOKENS,
  MIN_AGENT_MAX_TOKENS,
  generationParametersSchema,
  isClaudeStrictRequestModel,
  capabilityModelId,
  rejectsClaudeAssistantPrefill,
  isGeminiStrictRequestModel,
  resolveProviderReasoningEffort,
  GENERATION_PARAMETER_SEND_KEYS,
  normalizeThinkingTagPairs,
  type GenerationParameterSendMap,
  type GenerationParameters,
} from "@marinara-engine/shared";
import type { BaseLLMProvider, ChatOptions } from "../llm/base-provider.js";
import { isRecord } from "../../utils/large-json.js";
import { parseExtra } from "./prompt-attachments.js";

export function normalizeMaxContext(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return undefined;
  return Math.floor(value);
}

export function normalizeAgentMaxTokens(value: unknown, fallback = DEFAULT_AGENT_MAX_TOKENS): number {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(MIN_AGENT_MAX_TOKENS, Math.trunc(parsed));
}

export function applyProviderMaxTokensOverride(provider: BaseLLMProvider, maxTokens: number): number {
  return provider.maxTokensOverrideValue !== null ? Math.min(maxTokens, provider.maxTokensOverrideValue) : maxTokens;
}

export function resolveStoredMaxTokens(defaultParameters: unknown, calculatedMaxTokens: number): number {
  let parsed = defaultParameters;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return calculatedMaxTokens;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return calculatedMaxTokens;
  const source = parsed as Record<string, unknown>;
  const enabledParameters = generationParametersSchema.shape.enabledParameters.safeParse(source.enabledParameters);
  if (enabledParameters.success && enabledParameters.data?.maxTokens === false) return calculatedMaxTokens;
  if (!Object.prototype.hasOwnProperty.call(source, "maxTokens") || source.maxTokens === undefined) {
    return calculatedMaxTokens;
  }
  const maxTokens = generationParametersSchema.shape.maxTokens.safeParse(source.maxTokens);
  return maxTokens.success ? maxTokens.data : calculatedMaxTokens;
}

/**
 * Resolve the connection's standard generation defaults for non-preset generation paths. A caller that sends the
 * reasoningEffort sizes its max tokens with withAlwaysOnThinkingHeadroom, so the medium named for Gemini 4 Argon and
 * Carbon with nothing saved leaves room for the answer.
 */
export function resolveStoredChatOptions(
  defaultParameters: unknown,
  provider: string,
  model: string,
): Partial<ChatOptions> {
  let parsed = defaultParameters;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return {};
    }
  }
  if (parsed == null) {
    // Nothing saved: Argon and Carbon still think at medium, so name that level as a saved Off would.
    const reasoningEffort = resolveProviderReasoningEffort({ provider, model, reasoningEffort: undefined });
    return reasoningEffort ? { reasoningEffort } : {};
  }
  const result = partialInput(generationParametersSchema).safeParse(parsed);
  if (!result.success) return {};
  const parameters = result.data;
  const reasoningEffort = resolveProviderReasoningEffort({
    provider,
    model,
    reasoningEffort: parameters.reasoningEffort,
  });
  return {
    temperature: parameters.temperature,
    topP: parameters.topP,
    topK: parameters.topK,
    minP: parameters.minP,
    frequencyPenalty: parameters.frequencyPenalty,
    presencePenalty: parameters.presencePenalty,
    reasoningEffort:
      parameters.enabledParameters?.reasoningEffort === false
        ? undefined
        : parameters.reasoningEffort === null && !reasoningEffort
          ? "none"
          : (reasoningEffort ?? undefined),
    verbosity: parameters.verbosity ?? undefined,
    serviceTier: parameters.serviceTier,
    stop: parameters.stopSequences,
    customParameters: parameters.customParameters,
    enabledParameters: parameters.enabledParameters,
  };
}

export function minContextLimit(...limits: Array<number | undefined>): number | undefined {
  let resolved: number | undefined;
  for (const limit of limits) {
    if (limit === undefined) continue;
    resolved = resolved === undefined ? limit : Math.min(resolved, limit);
  }
  return resolved;
}

export function normalizeChatTopP(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  if (value < 0) return undefined;
  return Math.min(value, 1);
}

export function readChatCompletionsReasoningMetadata(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Record<string, unknown>;
  const metadata: Record<string, unknown> = {};
  if (typeof source.reasoning_content === "string" && source.reasoning_content) {
    metadata.reasoning_content = source.reasoning_content;
  }
  if (typeof source.reasoning === "string" && source.reasoning) {
    metadata.reasoning = source.reasoning;
  }
  if (Array.isArray(source.reasoning_details) && source.reasoning_details.length) {
    metadata.reasoning_details = source.reasoning_details;
  }
  return Object.keys(metadata).length ? metadata : undefined;
}

export function shouldReplayStoredChatCompletionsReasoning(provider: string, model: string): boolean {
  if (provider !== "openrouter") return true;
  const normalizedModel = model.toLowerCase();
  return !normalizedModel.startsWith("google/gemini") && !normalizedModel.includes("/gemini-");
}

type PastReasoningSettings = { excludePastReasoning?: unknown; pastReasoningLimit?: unknown };
const PAST_REASONING_KEYS = new Set([
  "geminiParts",
  "reasoning_content",
  "reasoning",
  "reasoning_details",
  "encryptedReasoning",
]);

function resolvePastReasoningLimit(settings: PastReasoningSettings): number {
  const value = settings.pastReasoningLimit;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 1;
}

/** Apply the allowance after target/audience filtering, before context fitting. */
export function limitPastReasoningMetadata<
  T extends {
    role: string;
    contextKind?: string;
    providerMetadata?: Record<string, unknown>;
  },
>(messages: T[], settings: PastReasoningSettings): T[] {
  const limit = resolvePastReasoningLimit(settings);
  let kept = 0;
  const limited = [...messages];
  for (let index = limited.length - 1; index >= 0; index--) {
    const message = limited[index]!;
    const metadata = message.providerMetadata;
    if (
      message.role !== "assistant" ||
      message.contextKind !== "history" ||
      !metadata ||
      metadata.partial === true ||
      !Object.keys(metadata).some((key) => PAST_REASONING_KEYS.has(key))
    )
      continue;
    if (settings.excludePastReasoning === false && (limit === 0 || kept++ < limit)) continue;
    const remaining = Object.fromEntries(Object.entries(metadata).filter(([key]) => !PAST_REASONING_KEYS.has(key)));
    const withoutReasoning = { ...message };
    if (Object.keys(remaining).length) withoutReasoning.providerMetadata = remaining;
    else delete withoutReasoning.providerMetadata;
    limited[index] = withoutReasoning;
  }
  return limited;
}

/** Keep provider-native reasoning on its original message; plain assistant turns do not consume the limit. */
export function collectPastReasoningMetadata(
  messages: Array<{ id: string; role: string; extra?: unknown }>,
  settings: PastReasoningSettings,
  provider: string,
  model: string,
): Map<string, Record<string, unknown>> {
  const selected = new Map<string, Record<string, unknown>>();
  if (settings.excludePastReasoning !== false) return selected;
  const limit = resolvePastReasoningLimit(settings);
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]!;
    if (message.role !== "assistant") continue;
    const extra = parseExtra(message.extra);
    // An earlier part of a split reply (#7481) holds reasoning about later parts that may be hidden from this reader.
    if (extra.hiddenFromAI === true || extra.roleplayPrivateContext === true || extra.continuesAfterSceneBreak === true)
      continue;
    const metadata: Record<string, unknown> = {};
    if (
      (provider === "google" || provider === "google_vertex") &&
      Array.isArray(extra.geminiParts) &&
      extra.geminiParts.some(
        (part) =>
          part &&
          typeof part === "object" &&
          (part.thought === true || (typeof part.thoughtSignature === "string" && part.thoughtSignature)),
      )
    ) {
      metadata.geminiParts = extra.geminiParts;
    }
    if (supportsAssistantReasoningPrefill(provider) && shouldReplayStoredChatCompletionsReasoning(provider, model)) {
      Object.assign(metadata, readChatCompletionsReasoningMetadata(extra.chatCompletionsReasoning));
      // Local templates can consume thinking extracted from custom tags even without native reasoning deltas.
      if (
        provider === "custom" &&
        !Object.keys(metadata).length &&
        typeof extra.thinking === "string" &&
        extra.thinking
      ) {
        metadata.reasoning_content = extra.thinking;
      }
    }
    if (
      ["openai", "xai", "custom"].includes(provider) &&
      Array.isArray(extra.encryptedReasoning) &&
      extra.encryptedReasoning.length
    ) {
      metadata.encryptedReasoning = extra.encryptedReasoning;
    }
    if (!Object.keys(metadata).length) continue;
    selected.set(message.id, metadata);
    if (limit > 0 && selected.size >= limit) break;
  }
  return selected;
}

function isGeminiFunctionCallPart(part: unknown): boolean {
  return !!part && typeof part === "object" && (part as { functionCall?: unknown }).functionCall != null;
}

/**
 * Fold one tool round's Gemini parts into the parts saved on the finished message.
 *
 * A tool turn is several rounds but one saved message: its content is every round's text
 * joined together, so its parts have to be every round's parts. Keeping a single slot would
 * save the last round only, and `formatGoogleContents` replays stored parts *instead of* the
 * content — so the turn would read back to the model as half of what the player saw, with
 * nothing in the transcript to show for it.
 *
 * functionCall parts are dropped. The tool exchange is not saved as messages, so a replayed
 * call would arrive with no matching functionResponse, which Gemini rejects outright.
 */
export function appendRoundGeminiParts(
  saved: unknown[] | null,
  providerMetadata: Record<string, unknown> | undefined,
): unknown[] | null {
  const roundParts = providerMetadata?.geminiParts;
  if (!Array.isArray(roundParts)) return saved;
  const replayable = roundParts.filter((part) => !isGeminiFunctionCallPart(part));
  if (!replayable.length) return saved;
  return saved ? [...saved, ...replayable] : replayable;
}

/**
 * Whether the connection uses the OpenAI-style message shape that can carry a partial reasoning prefill. Mistral is
 * left out: its messages have no reasoning_content or partial field.
 *
 * DeepSeek is left out too, and for a different reason: it only accepts a reasoning prefill through chat prefix
 * completion, which requires the `/beta` base URL and a `prefix: true` flag on the final assistant message. The
 * default `/v1` endpoint we ship has neither, so a prefill built here would be sent in a format DeepSeek rejects.
 * Adding it back is a real option — DeepSeek's own docs cover it — but it means the beta endpoint and the flag,
 * not just this allowlist.
 */
export function supportsAssistantReasoningPrefill(provider: string): boolean {
  return ["openrouter", "nanogpt", "xai", "cohere", "arli", "zai", "custom"].includes(provider);
}

/**
 * Connections that refuse a request ending on an assistant message (a prefill): Claude (Subscription) with any model,
 * since its Agent SDK prompt is user-only, and by any provider Claude Opus 5.5 and 5.6, Sonnet 5.5 and 5.6, and Gemini
 * 4 Argon and Carbon, 3.5 Flash-Lite and 3.6 to 3.8 Flash. Their providers turn such a request into a continuation, so
 * the Assistant Prefill goes into the chat history for them instead (endPromptOnAssistantPrefill).
 */
export function rejectsFinalAssistantMessage(provider: string, model: string): boolean {
  return (
    provider === "claude_subscription" ||
    (provider === "anthropic" && rejectsClaudeAssistantPrefill(model)) ||
    // Claude 4.5 cannot prefill while thinking, and the prompt is built before the effort is known, so its prefill
    // always goes into the history. https://platform.claude.com/docs/en/build-with-claude/thinking
    (provider === "anthropic" && /claude-(?:opus|sonnet|haiku)-4[.-]5(?:$|[-:])/u.test(capabilityModelId(model))) ||
    isClaudeStrictRequestModel(model) ||
    isGeminiStrictRequestModel(model, provider)
  );
}

/**
 * Codex (ChatGPT login) follows the reasoning effort only once the connection or the chat picks a level (Default is
 * not one). Until then it sends none, so Codex chats keep the model's own level and plan usage instead of the preset's,
 * the built-in Maximum or the one scenes force.
 */
export function keepsCodexDefaultEffort(
  provider: string | null | undefined,
  ...layers: Array<{ reasoningEffort?: unknown } | null | undefined>
): boolean {
  return provider?.toLowerCase() === "openai_chatgpt" && layers.every((layer) => layer?.reasoningEffort == null);
}

export type StoredGenerationParameters = Partial<GenerationParameters>;

export function resolveProviderTopK(topK: number): number | undefined {
  const normalized = Number.isFinite(topK) ? Math.max(0, Math.trunc(topK)) : 0;
  return normalized > 0 ? normalized : undefined;
}

export function normalizeServiceTier(value: unknown): "flex" | "priority" | null {
  return value === "flex" || value === "priority" ? value : null;
}

export function mergeCustomParameters(
  base: Record<string, unknown> | null | undefined,
  next: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(base ?? {})) {
    if (!isUnsafeCustomParameterKey(key)) merged[key] = value;
  }
  if (!next) return merged;
  for (const [key, value] of Object.entries(next)) {
    if (isUnsafeCustomParameterKey(key)) continue;
    if (value === undefined) continue;
    const current = merged[key];
    if (isRecord(current) && isRecord(value)) {
      merged[key] = mergeCustomParameters(current, value);
    } else {
      merged[key] = value;
    }
  }
  return merged;
}

function isUnsafeCustomParameterKey(key: string): boolean {
  return key === "__proto__" || key === "constructor" || key === "prototype";
}

/** Parse connection/chat stored generation parameters without injecting schema defaults. */
export function parseStoredGenerationParameters(raw: unknown): StoredGenerationParameters | null {
  let parsed = raw;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const result = partialInput(generationParametersSchema).safeParse(parsed);
  if (result.success) return result.data;

  // Older installs or extension callers may leave one malformed field in an
  // otherwise useful parameter blob. Salvage valid scalar fields instead of
  // dropping the whole advanced-parameter fallback.
  const source = parsed as Record<string, unknown>;
  const out: StoredGenerationParameters = {};
  // Each salvaged field is checked against its own schema, so a bad field drops only itself.
  for (const key of [
    "temperature",
    "topP",
    "topK",
    "minP",
    "maxTokens",
    "maxContext",
    "frequencyPenalty",
    "presencePenalty",
    "reasoningEffort",
    "verbosity",
    "serviceTier",
    "customHeaders",
  ] as const) {
    if (source[key] === undefined) continue;
    const field = generationParametersSchema.shape[key].safeParse(source[key]);
    if (field.success) (out as Record<string, unknown>)[key] = field.data;
  }
  if (typeof source.assistantPrefill === "string") out.assistantPrefill = source.assistantPrefill;
  if (typeof source.assistantReasoningPrefill === "string") {
    out.assistantReasoningPrefill = source.assistantReasoningPrefill;
  }
  if (Array.isArray(source.customThinkingTags)) {
    out.customThinkingTags = normalizeThinkingTagPairs(source.customThinkingTags);
  }
  if (isRecord(source.customParameters)) {
    out.customParameters = mergeCustomParameters({}, source.customParameters);
  }
  if (isRecord(source.managedCustomParameters)) {
    const managedCustomParameters = generationParametersSchema.shape.managedCustomParameters.safeParse(
      source.managedCustomParameters,
    );
    if (managedCustomParameters.success) out.managedCustomParameters = managedCustomParameters.data;
  }
  if (isRecord(source.enabledParameters)) {
    const enabledParameters: GenerationParameterSendMap = {};
    for (const key of GENERATION_PARAMETER_SEND_KEYS) {
      if (typeof source.enabledParameters[key] === "boolean") enabledParameters[key] = source.enabledParameters[key];
    }
    if (Object.keys(enabledParameters).length > 0) out.enabledParameters = enabledParameters;
  }
  for (const key of [
    "squashSystemMessages",
    "showThoughts",
    "useMaxContext",
    "strictRoleFormatting",
    "singleUserMessage",
  ] as const) {
    const value = source[key];
    if (typeof value === "boolean") out[key] = value;
  }
  if (Array.isArray(source.stopSequences) && source.stopSequences.every((item) => typeof item === "string")) {
    out.stopSequences = source.stopSequences;
  }
  return Object.keys(out).length > 0 ? out : null;
}
