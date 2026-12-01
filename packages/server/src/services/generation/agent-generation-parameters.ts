import {
  relevantGenerationParameters,
  resolveProviderReasoningEffort,
  type CapabilityLanguageModelCompletionOptions,
  type ChatOptions,
  type GenerationParameterSendMap,
  type ManagedGenerationParameterDefinition,
} from "@marinara-engine/shared";
import {
  parseStoredGenerationParameters,
  type StoredGenerationParameters,
} from "../../routes/generate/generate-route-utils.js";
import { resolveModelAccessPolicy } from "./model-access-policy.js";
import { clampGenerationMaxOutputTokens, resolveThinkingHeadroom } from "./output-token-limits.js";
import {
  resolveGenerationParameters,
  type GenerationParameterArgs,
  type ResolvedGenerationParameters,
} from "./provider-generation-runtime.js";

/**
 * The saved connection parameters an agent call sends (#7131), resolved by the same code as the main chat. Fields are
 * present only when the connection saved them, so an agent on a connection without custom defaults sends what it
 * always did.
 */
export type AgentGenerationParameters = {
  topP?: number;
  topK?: number;
  minP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  verbosity?: "low" | "medium" | "high";
  serviceTier?: "flex" | "priority";
  /** The model rejects sampling parameters, so the agent's own temperature is not sent either. */
  omitTemperature?: true;
  /**
   * Present only when the connection chose a reasoning level or Off, or saved none on a model that thinks without one
   * (Gemini 4 Argon and Carbon); it replaces the agent's own default.
   */
  reasoning?: { reasoningEffort?: ChatOptions["reasoningEffort"]; enableThinking: boolean };
  /** The provider counts thinking inside max tokens, so a call that thinks needs room left for the answer. */
  thinkingHeadroom?: true;
};

export type AgentConnectionParameters = {
  customParameters: Record<string, unknown>;
  temperature?: number;
  enabledParameters?: GenerationParameterSendMap;
  generation: AgentGenerationParameters;
};

type ConnectionParameterSource = {
  provider: string;
  model: string;
  maxContext?: unknown;
  maxTokensOverride?: number | null;
  defaultParameters: unknown;
  managedParameterDefinitions?: ManagedGenerationParameterDefinition[];
};

/**
 * Anthropic sizes its own thinking budget on top of max tokens; Codex, Claude Subscription and the Grok CLI never send
 * max tokens. Every other provider counts reasoning inside the limit.
 */
const PROVIDERS_WITHOUT_THINKING_HEADROOM = new Set([
  "anthropic",
  "claude_subscription",
  "openai_chatgpt",
  "grok_subscription",
]);

/** Connection-only starting point: nothing is chosen, so only what the connection saved is sent. */
function connectionOnlyBaseline(): GenerationParameterArgs["initial"] {
  return {
    temperature: undefined,
    maxTokens: 0,
    topP: undefined,
    topK: 0,
    minP: 0,
    frequencyPenalty: 0,
    presencePenalty: 0,
    showThoughts: false,
    reasoningEffort: undefined,
    verbosity: null,
    serviceTier: null,
    assistantPrefill: "",
    assistantReasoningPrefill: "",
    customThinkingTags: [],
    customParameters: {},
    enabledParameters: undefined,
    stopSequences: [],
    effectiveMaxContext: undefined,
  };
}

/**
 * Resolve one connection's saved parameters through the main chat's rules (send switches, reasoning normalisation,
 * Codex Default, Claude sampling limits, managed custom parameters). Illustrator can also supply chat reasoning.
 */
export function resolveConnectionGenerationParameters(
  source: ConnectionParameterSource,
  chatReasoning?: Pick<StoredGenerationParameters, "reasoningEffort" | "enabledParameters">,
): ResolvedGenerationParameters {
  return resolveGenerationParameters({
    connection: {
      provider: source.provider,
      model: source.model,
      maxTokensOverride: source.maxTokensOverride,
      defaultParameters: source.defaultParameters,
    },
    chatMode: "agent",
    isSceneChat: false,
    chatParameters: chatReasoning,
    managedParameterDefinitions: source.managedParameterDefinitions ?? [],
    modelAccessPolicy: resolveModelAccessPolicy({
      provider: source.provider,
      model: source.model,
      maxContext: source.maxContext,
    }),
    initial: connectionOnlyBaseline(),
  });
}

/** The connection's own Send switch for a parameter; on unless it was switched off. */
function connectionSends(resolved: ResolvedGenerationParameters, key: keyof GenerationParameterSendMap): boolean {
  return resolved.enabledParameters?.[key] !== false;
}

/** Gemini 4 Argon and Carbon on Google and Vertex think at medium even when asked for no level or Off. */
function thinksWithoutLevel(provider: string, model: string): boolean {
  return resolveProviderReasoningEffort({ provider, model, reasoningEffort: undefined }) !== null;
}

/**
 * A level counts as chosen only when it was saved, is sent, and the model shows Reasoning Effort.
 * Codex keeps its own level while the saved value is Default (null). With `unsetCountsAsOff`, no saved level counts as
 * a saved Off when Off still names a level: Gemini 4 Argon and Carbon think at medium either way, so the call sends
 * that level and gets room for it.
 */
function choseReasoning(
  source: ConnectionParameterSource,
  resolved: ResolvedGenerationParameters,
  unsetCountsAsOff = false,
): boolean {
  const chosen =
    resolved.parameterSources.reasoningEffort === "connection" ||
    resolved.parameterSources.reasoningEffort === "chat" ||
    (unsetCountsAsOff && thinksWithoutLevel(source.provider, source.model));
  if (!chosen || !connectionSends(resolved, "reasoningEffort")) return false;
  if (source.provider.toLowerCase() === "openai_chatgpt" && resolved.reasoningEffort == null) return false;
  return relevantGenerationParameters({ provider: source.provider, model: source.model }).has("reasoningEffort");
}

function definedOnly<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as T;
}

function resolveAgentReasoning(
  source: ConnectionParameterSource,
  resolved: ResolvedGenerationParameters,
): AgentGenerationParameters["reasoning"] {
  if (!choseReasoning(source, resolved, true)) return undefined;
  return definedOnly({ reasoningEffort: resolved.providerReasoningEffort, enableThinking: resolved.enableThinking });
}

/**
 * What a connection contributes to the agent calls made through it. Values behind a switched-off Send switch are left
 * out here, so an agent on the chat's connection, which sends with the chat's switches, still never sends them.
 */
export function resolveAgentConnectionParameters(source: ConnectionParameterSource): AgentConnectionParameters {
  const resolved = resolveConnectionGenerationParameters(source);
  const sent = <T>(key: keyof GenerationParameterSendMap, value: T) =>
    connectionSends(resolved, key) ? value : undefined;
  return {
    customParameters: resolved.customParameters,
    temperature: resolved.temperature,
    enabledParameters: resolved.enabledParameters,
    generation: definedOnly<AgentGenerationParameters>({
      topP: sent("topP", resolved.topP),
      topK: sent("topK", resolved.providerTopK),
      minP: resolved.minP || undefined,
      frequencyPenalty: sent("frequencyPenalty", resolved.frequencyPenalty || undefined),
      presencePenalty: sent("presencePenalty", resolved.presencePenalty || undefined),
      verbosity: sent("verbosity", resolved.verbosity ?? undefined),
      serviceTier: resolved.serviceTier ?? undefined,
      omitTemperature: resolved.isClaudeNoSampling ? true : undefined,
      reasoning: resolveAgentReasoning(source, resolved),
      thinkingHeadroom: PROVIDERS_WITHOUT_THINKING_HEADROOM.has(source.provider.toLowerCase()) ? undefined : true,
    }),
  };
}

export type AgentReasoningOptions = {
  generation?: AgentGenerationParameters;
  enabledParameters?: GenerationParameterSendMap;
  reasoningSource?: ConnectionParameterSource;
};

/** Apply chat reasoning after selecting the connection, since other agents can share the cached connection. */
export function resolveIllustratorChatReasoning(
  agentType: string,
  { generation, enabledParameters, reasoningSource }: AgentReasoningOptions,
  chatParameters: unknown,
): Pick<AgentReasoningOptions, "generation" | "enabledParameters"> {
  if (agentType !== "illustrator" || !reasoningSource) return { generation, enabledParameters };

  const chat = parseStoredGenerationParameters(chatParameters);
  const chatSendsReasoning = chat?.enabledParameters?.reasoningEffort;
  if (chat?.reasoningEffort === undefined && chatSendsReasoning === undefined) return { generation, enabledParameters };

  const resolved = resolveConnectionGenerationParameters(reasoningSource, {
    reasoningEffort: chat?.reasoningEffort,
    enabledParameters: chatSendsReasoning === undefined ? undefined : { reasoningEffort: chatSendsReasoning },
  });
  const reasoningEffort = resolved.enabledParameters?.reasoningEffort;
  return {
    generation: {
      ...generation,
      reasoning: resolveAgentReasoning(reasoningSource, resolved),
    },
    enabledParameters: reasoningEffort === undefined ? enabledParameters : { ...enabledParameters, reasoningEffort },
  };
}

/** The visible answer budget plus room for thinking, when this call thinks on a provider that counts it. */
export function withThinkingHeadroom(
  visibleMaxTokens: number,
  generation: AgentGenerationParameters | undefined,
  enabledParameters: GenerationParameterSendMap | undefined,
): number {
  const effort = generation?.reasoning?.reasoningEffort;
  if (!generation?.thinkingHeadroom || !effort || effort === "none") return visibleMaxTokens;
  if (enabledParameters?.reasoningEffort === false) return visibleMaxTokens;
  return visibleMaxTokens + resolveThinkingHeadroom(effort, visibleMaxTokens);
}

/**
 * A one-off call's answer budget with room for thinking added where the connection's provider counts
 * thinking inside max tokens and does not add the room itself, capped at what the model and the
 * connection allow. Unchanged when the call does not think.
 */
export function withConnectionThinkingHeadroom(args: {
  provider: string;
  model: string;
  maxTokens: number;
  reasoningEffort: string | null | undefined;
  maxTokensOverride?: number | null;
}): number {
  const effort = args.reasoningEffort;
  if (!effort || effort === "none" || PROVIDERS_WITHOUT_THINKING_HEADROOM.has(args.provider.toLowerCase()))
    return args.maxTokens;
  return Math.max(
    args.maxTokens,
    clampGenerationMaxOutputTokens({
      provider: args.provider,
      model: args.model,
      maxTokens: args.maxTokens + resolveThinkingHeadroom(effort, args.maxTokens),
      maxTokensOverride: args.maxTokensOverride,
    }),
  );
}

/**
 * The answer budget for a helper call that sends resolveStoredChatOptions' level. On a model that thinks without a
 * level (Gemini 4 Argon and Carbon) that level is there even with nothing saved, so the call gets the room an agent
 * gets; every other model keeps the budget its helper calls always had.
 */
export function withAlwaysOnThinkingHeadroom(args: Parameters<typeof withConnectionThinkingHeadroom>[0]): number {
  if (!thinksWithoutLevel(args.provider, args.model)) return args.maxTokens;
  // They think at their default even when no level is sent (Reasoning Effort's Send switch off, or none), so the room
  // is sized from that level; the request itself still leaves the level out.
  const sent = args.reasoningEffort && args.reasoningEffort !== "none" ? args.reasoningEffort : null;
  const effort =
    sent ?? resolveProviderReasoningEffort({ provider: args.provider, model: args.model, reasoningEffort: undefined });
  return withConnectionThinkingHeadroom({ ...args, reasoningEffort: effort });
}

type CapabilityChatOptions = Pick<
  ChatOptions,
  | "temperature"
  | "maxTokens"
  | "topP"
  | "topK"
  | "minP"
  | "frequencyPenalty"
  | "presencePenalty"
  | "reasoningEffort"
  | "enableThinking"
  | "verbosity"
  | "serviceTier"
  | "customParameters"
  | "enabledParameters"
>;

/**
 * Merge a package's language-model request with the connection's saved parameters (#7131). A value the connection
 * saved and sends wins; anything it leaves unset keeps the package's own request, as before. A switched-off Reasoning
 * Effort or Max Tokens is not sent at all, as on chat and agent calls; Temperature and Verbosity start switched off,
 * so there the package's own value stays. Max tokens is the package's, plus thinking room when the connection raised
 * the reasoning level, or the connection's own switched-on Max Tokens when that is larger (see below).
 */
export function resolveCapabilityChatOptions(
  source: ConnectionParameterSource,
  options: Pick<
    CapabilityLanguageModelCompletionOptions,
    "temperature" | "maxTokens" | "reasoningEffort" | "verbosity"
  >,
): CapabilityChatOptions {
  const resolved = resolveConnectionGenerationParameters(source);
  const sends = (key: keyof GenerationParameterSendMap) => connectionSends(resolved, key);
  const saved = (key: string) => resolved.parameterSources[key] === "connection";
  const merged: CapabilityChatOptions = {
    temperature: options.temperature,
    maxTokens: options.maxTokens,
    reasoningEffort: options.reasoningEffort,
    verbosity: options.verbosity,
  };
  if (saved("temperature") && sends("temperature") && resolved.temperature !== undefined) {
    merged.temperature = resolved.temperature;
  }
  if (resolved.isClaudeNoSampling) merged.temperature = undefined;
  if (sends("topP")) merged.topP = resolved.topP;
  if (sends("topK")) merged.topK = resolved.providerTopK;
  merged.minP = resolved.minP || undefined;
  if (sends("frequencyPenalty")) merged.frequencyPenalty = resolved.frequencyPenalty || undefined;
  if (sends("presencePenalty")) merged.presencePenalty = resolved.presencePenalty || undefined;
  if (saved("verbosity") && sends("verbosity") && resolved.verbosity) merged.verbosity = resolved.verbosity;
  if (saved("serviceTier") && resolved.serviceTier) merged.serviceTier = resolved.serviceTier;
  if (Object.keys(resolved.customParameters).length > 0) merged.customParameters = resolved.customParameters;
  const switchedOff = (["reasoningEffort", "maxTokens"] as const).filter((key) => !sends(key));
  if (switchedOff.length > 0) merged.enabledParameters = Object.fromEntries(switchedOff.map((key) => [key, false]));

  const effort = resolved.providerReasoningEffort;
  if (choseReasoning(source, resolved) && effort) {
    merged.reasoningEffort = effort;
    merged.enableThinking = resolved.enableThinking;
    if (
      effort !== "none" &&
      effort !== options.reasoningEffort &&
      typeof options.maxTokens === "number" &&
      !PROVIDERS_WITHOUT_THINKING_HEADROOM.has(source.provider.toLowerCase())
    ) {
      // The caps only trim the added room; the package's own request is never cut below what it asked for.
      merged.maxTokens = Math.max(
        options.maxTokens,
        clampGenerationMaxOutputTokens({
          provider: source.provider,
          model: source.model,
          maxTokens: options.maxTokens + resolveThinkingHeadroom(effort, options.maxTokens),
          maxTokensOverride: source.maxTokensOverride,
        }),
      );
    }
  }
  // The maintainer's (2026-11-16): a package call gets the connection's switched-on Max Tokens whenever that is larger
  // than what the package asked for, capped as any call is at the model's output limit. A story package's chapters,
  // arcs and summaries hit their own smaller limit while the connection allowed 65536. It only raises a limit the
  // package named: a new connection saves 4096 with the switch on, which would cut a package's longer request short,
  // and a call that names none keeps the provider's own (Dottore, #9328).
  const connectionMax = savedConnectionMaxTokens(source, resolved);
  if (connectionMax !== undefined && typeof merged.maxTokens === "number" && connectionMax > merged.maxTokens) {
    merged.maxTokens = connectionMax;
  }
  return definedOnly(merged);
}

/** The connection's own Max Tokens when it saved one with its Send switch on, capped at the model's output limit. */
function savedConnectionMaxTokens(
  source: ConnectionParameterSource,
  resolved: ResolvedGenerationParameters,
): number | undefined {
  if (resolved.parameterSources.maxTokens !== "connection" || !connectionSends(resolved, "maxTokens")) return undefined;
  if (!(resolved.maxTokens > 0)) return undefined;
  return clampGenerationMaxOutputTokens({
    provider: source.provider,
    model: source.model,
    maxTokens: resolved.maxTokens,
    maxTokensOverride: source.maxTokensOverride,
  });
}

/**
 * The connection's switched-on Max Tokens for a helper call with a fixed allowance of its own (#10027), which takes
 * it only when it is larger, as package calls do: it never lowers the call's own allowance.
 */
export function resolveConnectionMaxTokens(source: ConnectionParameterSource): number | undefined {
  return savedConnectionMaxTokens(source, resolveConnectionGenerationParameters(source));
}
