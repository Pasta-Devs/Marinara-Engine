import { REASONING_EFFORT_LEVELS } from "../types/prompt.js";
import {
  capabilityModelId,
  supportsMinimalReasoningEffort,
  bareCapabilityModelId,
  hasFixedCompatibleSampling,
  lacksCompatibleReasoningEffort,
  isOpenAIAlwaysNoSamplingModel,
  isClaudeManualThinkingModel,
  isClaudeAlwaysThinkingMediumDefaultModel,
  isCohereReasoningModel,
  supportsGeminiThinking,
  usesGeminiMinimalDefault,
  impliesProxyThinking,
  isClaudeNoSamplingModel,
  isClaudeTemperatureOnlyModel,
  isGeminiSamplingIgnoredModel,
  isMistralAdjustableReasoningModel,
  isMistralGlm53Model,
  isNanoGptMiniMaxM31FlashModel,
  isOpenAIAlwaysReasoningGpt5Model,
  isOpenAIGpt6Model,
  isXaiAutoReasoningModel,
  isXaiConfigurableReasoningModel,
  resolveProviderReasoningEffort,
  shouldSuppressUnknownModelParameters,
} from "./model-lists.js";

/**
 * Which chat generation settings actually change the request for a connection, and what the provider calls each
 * choice.
 *
 * The rules mirror the request builders: provider-generation-runtime.ts (route-level clearing) and each provider
 * implementation. They were derived by sending every setting through the real provider code to a local stub, one
 * change at a time, and keeping only the settings that changed the request. The regression
 * `generation-parameter-relevance` repeats that comparison, so a provider change that makes a hidden setting matter
 * fails the focused regression instead of silently hiding a working control.
 *
 * Live model data (effort levels, verbosity support, OpenRouter's per-model parameter list) only ever narrows the
 * result: a control the request builder would not send stays hidden even if the provider says the model accepts it.
 * Provider ids not listed here are sent through the generic OpenAI-compatible path, so they get its rules and keep
 * nearly every control.
 */

export type GenerationParameterKey =
  | "temperature"
  | "maxTokens"
  | "topP"
  | "topK"
  | "minP"
  | "frequencyPenalty"
  | "presencePenalty"
  | "reasoningEffort"
  | "verbosity"
  | "serviceTier"
  | "assistantPrefill"
  | "assistantReasoningPrefill"
  | "customThinkingTags"
  | "customParameters";

export type StoredEffortLevel = (typeof REASONING_EFFORT_LEVELS)[number];
export type StoredVerbosityLevel = "low" | "medium" | "high";

/** What a model accepts, as reported live by its provider. Every field is optional: absent means not reported. */
export interface ModelParameterCapabilities {
  /** Effort levels the model accepts, in Marinara's stored names. */
  effortLevels?: StoredEffortLevel[];
  /** The provider's own name for each accepted level, shown as reported. */
  effortLabels?: Partial<Record<StoredEffortLevel, string>>;
  /** The provider's own description of each level, when it gives one. */
  effortDescriptions?: Partial<Record<StoredEffortLevel, string>>;
  /** The level the provider uses when none is sent. */
  defaultEffort?: string;
  adaptiveThinking?: boolean;
  fastMode?: boolean;
  /** Temperature, top-p and top-k are rejected by this model family. */
  samplingRejected?: boolean;
  /** Whether the model accepts a verbosity setting, and the provider's default, when the provider reports it. */
  verbosity?: { supported: boolean; default?: string };
  /** The provider lists log-probabilities for this model, which the Decision model needs. */
  logprobs?: boolean;
  /** The exact settings the provider lists for this model (OpenRouter). Settings missing from it are ignored upstream. */
  supportedParameters?: GenerationParameterKey[];
  /** Settings this service refused for this model, which the Engine now leaves out (parameter-refusals.ts). */
  refusedParameters?: GenerationParameterKey[];
}

export interface GenerationParameterContext {
  provider?: string | null;
  model?: string | null;
  capabilities?: ModelParameterCapabilities | null;
  /** The current effort choice. Some models only take temperature while reasoning is off; null means Off. */
  reasoningEffort?: StoredEffortLevel | null;
  /** The connection's base URL, for endpoints whose rules depend on the host (native GLM). */
  baseUrl?: string | null;
}

export interface GenerationParameterChoice<T> {
  value: T;
  /** The provider's name for the choice; null for the "off" or "none" choice, which the UI names itself. */
  label: string | null;
  description?: string;
  /** The provider's default level: on the null choice it names the level used when nothing is sent. */
  providerDefault?: string;
  /** This choice is the level the provider uses when nothing is sent. */
  isProviderDefault?: boolean;
  /** For the null choice: "default" when it leaves the provider's default level in place rather than turning reasoning off. */
  kind?: "off" | "default";
}

const ALL: GenerationParameterKey[] = [
  "temperature",
  "maxTokens",
  "topP",
  "topK",
  "minP",
  "frequencyPenalty",
  "presencePenalty",
  "reasoningEffort",
  "verbosity",
  "serviceTier",
  "assistantPrefill",
  "assistantReasoningPrefill",
  "customThinkingTags",
  "customParameters",
];
/** Every chat generation setting a Model's default parameters may hold. */
export const GENERATION_PARAMETER_KEYS: readonly GenerationParameterKey[] = ALL;

const SAMPLING: GenerationParameterKey[] = ["temperature", "topP", "topK", "frequencyPenalty", "presencePenalty"];

/** Ids sent through OpenAIProvider under their own provider kind (provider-registry.ts). */
const OPENAI_COMPATIBLE = new Set([
  "openai",
  "openrouter",
  "nanogpt",
  "xai",
  "mistral",
  "cohere",
  "arli",
  "deepseek",
  "zai",
]);
const KNOWN_PROVIDERS = new Set([
  ...OPENAI_COMPATIBLE,
  "custom",
  "openai_chatgpt",
  "anthropic",
  "claude_subscription",
  "grok_subscription",
  "google",
  "google_vertex",
  "local_sidecar",
]);

/** Settings a provider never sends, whatever the model. */
const NEVER_SENT: Record<string, GenerationParameterKey[]> = {
  // The Agent SDK request carries only model, thinking, effort, fast mode and whitelisted custom keys. Max tokens only
  // sizes the history trim; it does not limit the reply.
  claude_subscription: [
    "temperature",
    "maxTokens",
    "topP",
    "topK",
    "frequencyPenalty",
    "presencePenalty",
    "verbosity",
    "serviceTier",
    "assistantReasoningPrefill",
  ],
  anthropic: ["topP", "frequencyPenalty", "presencePenalty", "verbosity", "serviceTier", "assistantReasoningPrefill"],
  // The ChatGPT (Codex) Responses wrapper sends only the reasoning effort from the generation settings.
  openai_chatgpt: [
    "temperature",
    "maxTokens",
    "topP",
    "topK",
    "frequencyPenalty",
    "presencePenalty",
    "serviceTier",
    "verbosity",
    "assistantReasoningPrefill",
    "customParameters",
  ],
  // The Grok CLI takes the prompt only.
  grok_subscription: [
    "temperature",
    "maxTokens",
    "topP",
    "topK",
    "frequencyPenalty",
    "presencePenalty",
    "reasoningEffort",
    "verbosity",
    "serviceTier",
    "assistantReasoningPrefill",
    "customParameters",
  ],
  google: ["verbosity", "serviceTier", "assistantReasoningPrefill"],
  google_vertex: ["verbosity", "serviceTier", "assistantReasoningPrefill"],
  local_sidecar: ["verbosity", "serviceTier", "assistantReasoningPrefill"],
  xai: ["topK", "serviceTier"],
  openai: ["topK", "serviceTier", "assistantReasoningPrefill"],
  openrouter: ["topK"],
  nanogpt: ["topK"],
  // Mistral has no field for prefilled reasoning.
  mistral: ["topK", "serviceTier", "assistantReasoningPrefill"],
  cohere: ["topK", "serviceTier"],
  arli: ["topK", "serviceTier"],
  // DeepSeek documents no verbosity and no top_k/min_p, and marks both penalties
  // deprecated ("will not take effect"). Temperature is listed, but has no effect
  // in thinking mode, which is why it is hidden while an effort level is active.
  // Its reasoning prefill is hidden too: that needs chat prefix completion, which
  // requires DeepSeek's /beta endpoint and a `prefix: true` flag (see
  // supportsAssistantReasoningPrefill). A visible prefill control here would build
  // a request the default /v1 endpoint rejects.
  deepseek: [
    "verbosity",
    "topK",
    "frequencyPenalty",
    "presencePenalty",
    "serviceTier",
    "assistantPrefill",
    "assistantReasoningPrefill",
  ],
  // Z.AI's chat API takes temperature, top_p, max_tokens, thinking and reasoning_effort; it has no top_k, penalties or
  // verbosity. https://docs.z.ai/api-reference/llm/chat-completion
  zai: ["topK", "verbosity", "frequencyPenalty", "presencePenalty", "serviceTier"],
  custom: ["serviceTier"],
};

const RESPONSES_ONLY_PREFIXES = ["gpt-5.6", "gpt-5.5", "gpt-5.4", "codex-"];
const RESPONSES_ONLY_SUFFIXES = ["-codex", "-codex-max", "-codex-mini"];
const XAI_MULTI_AGENT_MODEL = "grok-4.20-multi-agent";

function isOpenAIReasoningModel(model: string): boolean {
  model = bareCapabilityModelId(model);
  return /^(o1|o3|o4)/.test(model) || model.startsWith("gpt-5") || isOpenAIGpt6Model(model);
}

function isNativeGlmHost(baseUrl: string | null | undefined): boolean {
  if (!baseUrl) return false;
  try {
    const host = new URL(baseUrl).hostname.toLowerCase();
    return (
      host === "api.z.ai" ||
      host.endsWith(".api.z.ai") ||
      host === "open.bigmodel.cn" ||
      host.endsWith(".open.bigmodel.cn")
    );
  } catch {
    return false;
  }
}

function hasActiveEffort(effort: StoredEffortLevel | null | undefined): boolean {
  // Unknown counts as active: every stored default is an active level.
  return effort !== null;
}

/** Anthropic models where "off" really turns thinking off (anthropic.provider.ts supportsAnthropicThinkingDisable). */
export function supportsClaudeThinkingDisable(model: string): boolean {
  return /claude-(?:opus|sonnet)-(?:5(?:$|[-.])|4[.-][678](?:$|-))/u.test(model.toLowerCase());
}

/** The settings worth showing for this provider, model, current effort and live capabilities. */
export function relevantGenerationParameters(context: GenerationParameterContext): Set<GenerationParameterKey> {
  const rawProvider = String(context.provider ?? "").trim();
  if (!rawProvider) return new Set(ALL.filter((key) => key !== "serviceTier"));
  const provider = KNOWN_PROVIDERS.has(rawProvider) ? rawProvider : "custom";
  const model = capabilityModelId(String(context.model ?? ""));
  const bare = bareCapabilityModelId(model);
  const caps = context.capabilities ?? null;
  const effortActive =
    hasActiveEffort(context.reasoningEffort) ||
    !!resolveProviderReasoningEffort({ provider, model, reasoningEffort: context.reasoningEffort });
  // Claude thinking: an unset effort sends none, so only a stored level (or one the provider resolves) counts.
  const thinkingSent =
    context.reasoningEffort != null ||
    !!resolveProviderReasoningEffort({ provider, model, reasoningEffort: context.reasoningEffort });
  const hidden = new Set<GenerationParameterKey>(NEVER_SENT[provider] ?? []);
  const hide = (...keys: GenerationParameterKey[]) => keys.forEach((key) => hidden.add(key));

  if (model) {
    // Providers with a built-in catalog send only max tokens and custom parameters for a model they do not know.
    // OpenRouter still sends effort for unknown models.
    if (shouldSuppressUnknownModelParameters(provider, model)) {
      hide(...SAMPLING);
      if (provider !== "openrouter") hide("reasoningEffort");
      hide("verbosity");
    }

    // The generation route clears sampling for Claude model ids on every provider.
    if (isClaudeNoSamplingModel(model)) hide(...SAMPLING);
    else if (isClaudeTemperatureOnlyModel(model)) {
      hide("topP", "frequencyPenalty", "presencePenalty");
      // Thinking refuses temperature and top_k on every route that reaches Anthropic, not only the native API.
      if (thinkingSent || impliesProxyThinking(String(context.model ?? ""))) hide("temperature", "topK");
    }

    // Claude thinking rejects temperature and top_k, so the request drops both (anthropic.provider.ts). A `-thinking`
    // proxy id thinks even with effort off.
    if (provider === "anthropic" && (thinkingSent || impliesProxyThinking(String(context.model ?? ""))))
      hide("temperature", "topK");

    if (provider === "openai_chatgpt" && !isOpenAIReasoningModel(model)) hide("reasoningEffort");

    if (provider === "google" || provider === "google_vertex") {
      if (!supportsGeminiThinking(model)) {
        hide("reasoningEffort");
      }
    }

    // Gemini 3 and 4 ignore temperature, top-p and top-k and do not support penalties, so every request but a custom
    // endpoint's leaves them out, including OpenRouter's and NanoGPT's.
    if (isGeminiSamplingIgnoredModel(model) && provider !== "custom") hide(...SAMPLING);

    if (provider === "custom") {
      // Custom endpoints keep sampling unless the model is GPT-5.5 or 5.6, which reject it.
      if (
        isOpenAIAlwaysNoSamplingModel(model) ||
        isOpenAIAlwaysReasoningGpt5Model(model) ||
        (isOpenAIGpt6Model(model) && effortActive)
      )
        hide(...SAMPLING);
      // Verbosity goes only to GPT-5 and GPT-6 ids (openai.provider.ts supportsGpt5Verbosity).
      if (!bare.startsWith("gpt-5") && !isOpenAIGpt6Model(model)) hide("verbosity");
    }

    if (hasFixedCompatibleSampling(model, provider)) {
      hide("temperature", "topP");
      if (/^kimi-/u.test(bare)) hide("frequencyPenalty", "presencePenalty");
    }
    if (lacksCompatibleReasoningEffort(model, provider)) hide("reasoningEffort");
    if (provider === "claude_subscription" && isClaudeManualThinkingModel(model)) hide("reasoningEffort");

    if (OPENAI_COMPATIBLE.has(provider)) {
      if (!bare.startsWith("gpt-5") && !isOpenAIGpt6Model(model)) hide("verbosity");

      // GPT-6 samples only with effort "none"; Astra and 6.1 Sol cannot turn reasoning off.
      const noSampling =
        /^(o1|o3|o4)/.test(bare) ||
        isOpenAIAlwaysNoSamplingModel(model) ||
        isOpenAIAlwaysReasoningGpt5Model(model) ||
        ((bare.startsWith("gpt-5") || isOpenAIGpt6Model(model)) && effortActive) ||
        (bare.startsWith("gpt-5") && impliesProxyThinking(String(context.model ?? "")));
      if (noSampling) hide("temperature", "topP", "frequencyPenalty", "presencePenalty");

      // Responses API models never carry penalties. GPT-6 uses it everywhere but OpenRouter.
      if (
        RESPONSES_ONLY_PREFIXES.some((prefix) => bare.startsWith(prefix)) ||
        RESPONSES_ONLY_SUFFIXES.some((suffix) => bare.endsWith(suffix)) ||
        (isOpenAIGpt6Model(model) && provider !== "openrouter")
      ) {
        hide("frequencyPenalty", "presencePenalty");
      }

      if (model === XAI_MULTI_AGENT_MODEL) hide("maxTokens");

      if (provider === "openrouter") {
        // Configurable Grok models keep effort on OpenRouter; all Grok models reject penalties.
        if (model.startsWith("x-ai/grok-")) {
          hide("frequencyPenalty", "presencePenalty");
          if (!isXaiConfigurableReasoningModel(model)) hide("reasoningEffort");
        }
      } else if (provider === "xai") {
        const xaiReasoningModel =
          model.startsWith("x-ai/grok-") ||
          isXaiConfigurableReasoningModel(model) ||
          isXaiAutoReasoningModel(model) ||
          model === XAI_MULTI_AGENT_MODEL;
        if (xaiReasoningModel) hide("frequencyPenalty", "presencePenalty");
        if (!isXaiConfigurableReasoningModel(model) && model !== XAI_MULTI_AGENT_MODEL) hide("reasoningEffort");
      } else {
        const glm =
          model.includes("glm") &&
          (provider === "nanogpt" ||
            // Z.AI's own API: thinking starts with GLM 4.5.
            ((isNativeGlmHost(context.baseUrl) || provider === "zai") &&
              /(?:^|\/)glm-(?:4\.[5-9]|[5-9])/u.test(model)));
        const mistralReasoning =
          provider === "mistral" && (isMistralAdjustableReasoningModel(model) || isMistralGlm53Model(model));
        // DeepSeek takes reasoning_effort for all of its chat models, so effort stays whatever the model id is.
        const deepseekReasoning = provider === "deepseek";
        // Pro uses top_p without thinking; Flash uses it while thinking.
        // https://api-docs.deepseek.com/guides/thinking_mode
        if (deepseekReasoning) {
          if (effortActive) hide("temperature");
          if (bare.startsWith("deepseek-v4-pro") ? effortActive : !effortActive) hide("topP");
        }
        if (
          provider !== "nanogpt" &&
          !deepseekReasoning &&
          !isOpenAIReasoningModel(model) &&
          !glm &&
          !mistralReasoning &&
          !(provider === "cohere" && isCohereReasoningModel(model)) &&
          !/^kimi-k3(?:$|[-:])/u.test(bare)
        ) {
          hide("reasoningEffort");
        }
      }
    }
  }

  if (caps?.samplingRejected) hide("temperature", "topP", "topK");
  if (caps?.effortLevels && caps.effortLevels.length === 0) hide("reasoningEffort");
  if (caps?.verbosity && !caps.verbosity.supported) hide("verbosity");
  if (caps?.supportedParameters && caps.supportedParameters.length > 0) {
    const listed = new Set(caps.supportedParameters);
    for (const key of [...SAMPLING, "maxTokens", "reasoningEffort", "verbosity"] as GenerationParameterKey[]) {
      if (!listed.has(key)) hide(key);
    }
  }
  // Min P is sent only by the built-in model and OpenAI-compatible custom servers, where they send Top K. Anthropic and
  // Google send Top K but not Min P. A refusal hides only the setting it names, so it comes after.
  if (hidden.has("topK") || (provider !== "custom" && provider !== "local_sidecar")) hide("minP");
  if (caps?.refusedParameters?.length) hide(...caps.refusedParameters);

  return new Set(ALL.filter((key) => !hidden.has(key)));
}

/** Hosted model families whose own APIs have no min-p setting. */
const HOSTED_FAMILY = /^(?:gemini-|claude-|gpt-|o[134](?:$|-)|grok-|deepseek-|kimi-|glm-|mistral-|magistral-)/u;

/**
 * Settings a custom endpoint still sends but the model behind it ignores, judged from the model id alone. The
 * request is unchanged (a proxy may honour them); the editors only tuck these behind "Show unsupported parameters".
 */
export function modelIgnoredGenerationParameters(context: GenerationParameterContext): Set<GenerationParameterKey> {
  const ignored = new Set<GenerationParameterKey>();
  const rawProvider = String(context.provider ?? "").trim();
  if (!rawProvider || (KNOWN_PROVIDERS.has(rawProvider) && rawProvider !== "custom")) return ignored;
  const model = capabilityModelId(String(context.model ?? ""));
  if (!model) return ignored;
  const bare = bareCapabilityModelId(model).replace(/^models\//u, "");
  if (isGeminiSamplingIgnoredModel(model)) [...SAMPLING, "minP" as const].forEach((key) => ignored.add(key));
  if (HOSTED_FAMILY.test(bare)) ignored.add("minP");
  return ignored;
}

/**
 * The effort buttons to offer, named the way the provider names them.
 *
 * With a live catalog the levels and names are the provider's own. Otherwise each stored level is named by the value
 * actually sent for this model, and levels that send the same value are shown once (keeping the one currently
 * selected), so a model without an extra-high level does not show three buttons that all send "high".
 */
export function reasoningEffortChoices(
  context: GenerationParameterContext & { selected?: StoredEffortLevel | null },
): Array<GenerationParameterChoice<StoredEffortLevel | null>> {
  const choices = effortChoicesFor(context);
  // Opus 5.5, Opus 5.6 and Sonnet 5.6 cannot turn thinking off through any service, gateways included.
  return isClaudeAlwaysThinkingMediumDefaultModel(String(context.model ?? ""))
    ? choices.filter((choice) => choice.value !== null)
    : choices;
}

function effortChoicesFor(
  context: GenerationParameterContext & { selected?: StoredEffortLevel | null },
): Array<GenerationParameterChoice<StoredEffortLevel | null>> {
  const provider = String(context.provider ?? "").trim();
  const model = capabilityModelId(String(context.model ?? ""));
  const caps = context.capabilities ?? null;
  // ChatGPT (Codex) has no off level; sending nothing keeps the model's own default.
  const minimalDefault = (provider === "google" || provider === "google_vertex") && usesGeminiMinimalDefault(model);
  const off: GenerationParameterChoice<null> = minimalDefault
    ? { value: null, label: null, kind: "default", providerDefault: "minimal" }
    : provider === "openai_chatgpt"
      ? {
          value: null,
          label: null,
          kind: "default",
          ...(caps?.defaultEffort
            ? { description: `Provider default: ${caps.defaultEffort}`, providerDefault: caps.defaultEffort }
            : {}),
        }
      : { value: null, label: null };

  if (caps?.effortLevels && caps.effortLevels.length > 0) {
    const groups = new Map<string, GenerationParameterChoice<StoredEffortLevel>>();
    for (const level of caps.effortLevels) {
      const sent = resolveProviderReasoningEffort({ provider, model, reasoningEffort: level }) ?? level;
      const unchanged = sent === level || (level === "maximum" && sent === "max");
      if (!groups.has(sent) || context.selected === level)
        groups.set(sent, {
          value: level,
          label: unchanged ? (caps.effortLabels?.[level] ?? sent) : sent,
          ...(unchanged && caps.effortDescriptions?.[level] ? { description: caps.effortDescriptions[level] } : {}),
        });
    }
    const levels = [...groups.values()];
    const offSendsLevel = !!resolveProviderReasoningEffort({ provider, model, reasoningEffort: null });
    if (provider === "openai_chatgpt") return offSendsLevel ? levels : [off, ...levels];
    // Adaptive-only Claude models keep thinking on; "off" only works where the model can disable it.
    const offWorks =
      !offSendsLevel &&
      !(provider === "nanogpt" && isNanoGptMiniMaxM31FlashModel(model)) &&
      (!caps.adaptiveThinking || supportsClaudeThinkingDisable(model));
    return offWorks ? [off, ...levels] : levels;
  }

  const levels =
    context.selected === "minimal" || supportsMinimalReasoningEffort(provider, model)
      ? REASONING_EFFORT_LEVELS
      : REASONING_EFFORT_LEVELS.filter((level) => level !== "minimal");
  if (!provider) {
    return [off, ...levels.map((level) => ({ value: level, label: level }))];
  }

  const groups = new Map<string, StoredEffortLevel[]>();
  for (const level of levels) {
    const sent = resolveProviderReasoningEffort({ provider, model, reasoningEffort: level }) ?? level;
    const group = groups.get(sent) ?? [];
    group.push(level);
    groups.set(sent, group);
  }
  // Models that map Off to an active level only offer their supported effort levels.
  const offSendsLevel = !!resolveProviderReasoningEffort({ provider, model, reasoningEffort: null });
  const choices: Array<GenerationParameterChoice<StoredEffortLevel | null>> = offSendsLevel ? [] : [off];
  for (const [sent, levels] of groups) {
    const keep = context.selected && levels.includes(context.selected) ? context.selected : levels[0]!;
    choices.push({ value: keep, label: sent });
  }
  return choices;
}

const VERBOSITY_LEVELS: StoredVerbosityLevel[] = ["low", "medium", "high"];

/** The verbosity buttons to offer, named with the provider's API values; the provider's default is described. */
export function verbosityChoices(
  context: GenerationParameterContext,
): Array<GenerationParameterChoice<StoredVerbosityLevel | null>> {
  const providerDefault = context.capabilities?.verbosity?.default;
  return [
    {
      value: null,
      label: null,
      ...(providerDefault ? { description: `Provider default: ${providerDefault}`, providerDefault } : {}),
    },
    ...VERBOSITY_LEVELS.map((level) => ({
      value: level,
      label: level,
      ...(providerDefault === level ? { description: "Provider default", isProviderDefault: true } : {}),
    })),
  ];
}
