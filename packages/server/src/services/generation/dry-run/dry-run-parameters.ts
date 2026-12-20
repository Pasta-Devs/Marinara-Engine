// The extension dry run (#10605): the generation parameters it sends and reports. It starts from its own minimal
// defaults, layers the preset, connection and chat over them, then applies the provider rules POST /api/generate does.
// ponytail: a narrower copy of resolveGenerationParameters (provider-generation-runtime.ts), which also applies managed
// custom parameters, the Game output cap and stop sequences. Moving the dry run onto it changes what extensions get,
// so it waits for a change that means to.
import {
  DEFAULT_GENERATION_PARAMS,
  capabilityModelId,
  isClaudeNoSamplingModel,
  relevantGenerationParameters,
  resolveProviderReasoningEffort,
  type GenerationParameterSendKey,
  type GenerationParameters,
  type GenerationParameterSendMap,
} from "@marinara-engine/shared";
import { chatValueSendSwitches } from "../provider-generation-runtime.js";
import type { ChatOptions } from "../../llm/base-provider.js";
import type { AssemblerOutput } from "../../prompt/assembler.js";
import {
  keepsCodexDefaultEffort,
  mergeCustomParameters,
  normalizeChatTopP,
  normalizeServiceTier,
  resolveProviderTopK,
  type parseStoredGenerationParameters,
} from "../generation-parameters.js";
import {
  mergeModelContextLimit,
  resolveStoredModelContextLimit,
  type ModelAccessPolicy,
} from "../model-access-policy.js";

type StoredParameters = ReturnType<typeof parseStoredGenerationParameters>;

export type DryRunParameters = {
  temperature: number | undefined;
  maxTokens: number;
  topP: number | undefined;
  topK: number;
  minP: number;
  frequencyPenalty: number;
  presencePenalty: number;
  showThoughts: boolean;
  reasoningEffort: GenerationParameters["reasoningEffort"];
  verbosity: "low" | "medium" | "high" | null;
  serviceTier: "flex" | "priority" | null;
  assistantPrefill: string;
  customParameters: Record<string, unknown>;
  enabledParameters: GenerationParameterSendMap | undefined;
  stopSequences: string[];
  effectiveMaxContext: number | undefined;
};

/** What the provider rules decide from the layered parameters. */
export type DryRunSendParameters = {
  enableThinking: boolean;
  providerReasoningEffort: ChatOptions["reasoningEffort"];
  providerTopK: number | undefined;
};

/** Minimal, safe parameter defaults (still allow chat-level overrides). */
export function createDryRunParameters(policy: ModelAccessPolicy): DryRunParameters {
  return {
    temperature: 1,
    maxTokens: 4096,
    topP: 1,
    topK: 0,
    minP: 0,
    frequencyPenalty: 0,
    presencePenalty: 0,
    showThoughts: true,
    // The send's starting level (generate.routes.ts), so a chat that sets none previews the level it sends (QC7 p11-03).
    reasoningEffort: DEFAULT_GENERATION_PARAMS.reasoningEffort,
    verbosity: null,
    serviceTier: null,
    assistantPrefill: "",
    customParameters: {},
    enabledParameters: undefined,
    stopSequences: [],
    effectiveMaxContext: policy.effectiveMaxContext,
  };
}

/** One saved layer (a Conversation or Game preset, the connection, the chat) over the parameters so far. */
export function applyDryRunParameterOverrides(
  parameters: DryRunParameters,
  policy: ModelAccessPolicy,
  params: StoredParameters,
  options: { chatLayer?: boolean } = {},
): void {
  if (!params) return;
  if (typeof params.temperature === "number") parameters.temperature = params.temperature;
  if (typeof params.maxTokens === "number") parameters.maxTokens = params.maxTokens;
  parameters.topP = normalizeChatTopP(params.topP) ?? parameters.topP;
  if (typeof params.topK === "number") parameters.topK = params.topK;
  if (typeof params.minP === "number") parameters.minP = params.minP;
  if (typeof params.frequencyPenalty === "number") parameters.frequencyPenalty = params.frequencyPenalty;
  if (typeof params.presencePenalty === "number") parameters.presencePenalty = params.presencePenalty;
  if (typeof params.showThoughts === "boolean") parameters.showThoughts = params.showThoughts;
  if (params.reasoningEffort !== undefined) parameters.reasoningEffort = params.reasoningEffort;
  if (params.verbosity !== undefined) parameters.verbosity = params.verbosity;
  if (params.serviceTier !== undefined) parameters.serviceTier = normalizeServiceTier(params.serviceTier);
  if (typeof params.assistantPrefill === "string") parameters.assistantPrefill = params.assistantPrefill;
  parameters.customParameters = mergeCustomParameters(parameters.customParameters, params.customParameters);
  if (params.enabledParameters) {
    parameters.enabledParameters = { ...(parameters.enabledParameters ?? {}), ...params.enabledParameters };
  }
  // Kept as written: a leading newline ("\nUser:") is part of a stop string (as in resolveGenerationParameters).
  if (Array.isArray(params.stopSequences)) {
    parameters.stopSequences = params.stopSequences.filter((value) => value.trim().length > 0);
  }
  if (options.chatLayer) {
    const implied = chatValueSendSwitches(params);
    if (implied) parameters.enabledParameters = { ...(parameters.enabledParameters ?? {}), ...implied };
  }

  parameters.effectiveMaxContext = mergeModelContextLimit(
    policy,
    parameters.effectiveMaxContext,
    resolveStoredModelContextLimit(policy, params),
  );
}

/** The values an assembled preset sets (the caller skips the stock Universal preset). */
export function applyAssembledDryRunParameters(
  parameters: DryRunParameters,
  assembled: AssemblerOutput["parameters"],
): void {
  parameters.temperature = assembled.temperature;
  parameters.topP = assembled.topP ?? 1;
  parameters.topK = assembled.topK ?? 0;
  parameters.minP = assembled.minP ?? 0;
  parameters.frequencyPenalty = assembled.frequencyPenalty ?? 0;
  parameters.presencePenalty = assembled.presencePenalty ?? 0;
  parameters.showThoughts = assembled.showThoughts ?? true;
  parameters.reasoningEffort = assembled.reasoningEffort ?? null;
  parameters.verbosity = assembled.verbosity ?? null;
  parameters.serviceTier = assembled.serviceTier ?? null;
  parameters.assistantPrefill = assembled.assistantPrefill ?? "";
  parameters.customParameters = mergeCustomParameters(parameters.customParameters, assembled.customParameters);
  if (assembled.enabledParameters) {
    parameters.enabledParameters = { ...(parameters.enabledParameters ?? {}), ...assembled.enabledParameters };
  }
  parameters.stopSequences = (assembled.stopSequences ?? []).filter((value) => value.trim().length > 0);
}

/** Parameter normalization (mirror /api/generate). Adjusts `parameters` for the model and returns what it decided. */
export function resolveDryRunSendParameters(
  parameters: DryRunParameters,
  connection: { provider?: string | null; model?: string | null },
  connectionParams: StoredParameters,
  chatParams: StoredParameters,
): DryRunSendParameters {
  // The model as the send reads it for capabilities (resolveGenerationParameters): tag prefixes and modifier suffixes
  // off, so a reasoning level resolves the same way.
  const modelLower = capabilityModelId(connection.model ?? "");
  const providerLower = (connection.provider ?? "").toLowerCase();
  if (keepsCodexDefaultEffort(providerLower, connectionParams, chatParams)) parameters.reasoningEffort = null;

  const resolvedEffort = resolveProviderReasoningEffort({
    provider: providerLower,
    model: modelLower,
    reasoningEffort: parameters.reasoningEffort,
  });

  // When reasoning effort is set, force showThoughts on (matches /generate's display behavior).
  if (resolvedEffort && !parameters.showThoughts) {
    parameters.showThoughts = true;
  }

  // enableThinking activates provider reasoning mode (separate from showing thoughts).
  const enableThinking = !!resolvedEffort;
  const providerReasoningEffort: ChatOptions["reasoningEffort"] =
    parameters.enabledParameters?.reasoningEffort === false
      ? undefined
      : parameters.reasoningEffort === null && !resolvedEffort
        ? providerLower === "openai_chatgpt"
          ? undefined
          : "none"
        : (resolvedEffort ?? undefined);

  // Claude adaptive-only models: ALL sampling params removed except max_tokens (provider returns 400 otherwise).
  const isClaudeNoSampling = isClaudeNoSamplingModel(modelLower);
  if (isClaudeNoSampling) {
    parameters.temperature = undefined;
    parameters.topP = undefined;
    parameters.topK = 0;
    parameters.frequencyPenalty = 0;
    parameters.presencePenalty = 0;
  }

  // Claude 4.5/4.6: only temperature supported — strip other sampling params.
  const isClaudeTemperatureOnly =
    !isClaudeNoSampling &&
    (/claude-(opus|sonnet)-4-[56]/.test(modelLower) || /claude-(opus|sonnet)-4\.[56]/.test(modelLower));
  // Claude Opus/Sonnet 4.5 and 4.6 reject temperature and top_p together, so top_p goes; top_k is still accepted.
  if (isClaudeTemperatureOnly) {
    parameters.topP = undefined;
    parameters.frequencyPenalty = 0;
    parameters.presencePenalty = 0;
  }
  return { enableThinking, providerReasoningEffort, providerTopK: resolveProviderTopK(parameters.topK) };
}

/** The parameters a returned prompt reports, as the request would send them. */
// What the request would carry: a setting whose Send switch is off is left out, as the provider leaves it out, so
// this preview agrees with Peek prompt's record of a real reply.
export function dryRunParameterReport(args: {
  connection: { provider: string; model: string };
  accountName?: string | null;
  baseUrl: string;
  parameters: DryRunParameters;
  send: DryRunSendParameters;
  maxTokens: number | undefined;
  policy: ModelAccessPolicy;
}) {
  const { parameters: p, send } = args;
  const suppress = args.policy.suppressModelParameters;
  // A setting this provider and model never put in the request (min_p and top_k beyond a self-hosted server,
  // verbosity beyond GPT-5) is left out too, so Inspect lists what the request body would carry, as Peek does.
  const reachesRequest = relevantGenerationParameters({
    provider: args.connection.provider,
    model: args.connection.model,
    baseUrl: args.baseUrl,
    reasoningEffort: p.reasoningEffort,
  });
  const sentParameter = <T>(key: GenerationParameterSendKey, value: T): T | undefined =>
    suppress || p.enabledParameters?.[key] === false || (key !== "reasoningEffort" && !reachesRequest.has(key))
      ? undefined
      : value;
  return {
    provider: args.connection.provider,
    ...(args.accountName !== undefined ? { accountName: args.accountName } : {}),
    model: args.connection.model,
    temperature: sentParameter("temperature", p.temperature),
    maxTokens: p.enabledParameters?.maxTokens === false ? undefined : args.maxTokens,
    maxContext: suppress ? undefined : (p.effectiveMaxContext ?? args.policy.connectionMaxContext),
    topP: sentParameter("topP", p.topP),
    topK: sentParameter("topK", send.providerTopK),
    minP: sentParameter("minP", p.minP || undefined),
    frequencyPenalty: sentParameter("frequencyPenalty", p.frequencyPenalty || undefined),
    presencePenalty: sentParameter("presencePenalty", p.presencePenalty || undefined),
    // Thinking is on only when a level is sent: its switch off (or no level) sends none.
    enableThinking:
      suppress || send.providerReasoningEffort === undefined || send.providerReasoningEffort === "none"
        ? undefined
        : send.enableThinking || undefined,
    reasoningEffort: sentParameter("reasoningEffort", send.providerReasoningEffort),
    verbosity: sentParameter("verbosity", p.verbosity || undefined),
    serviceTier: p.serviceTier || undefined,
    showThoughts: p.showThoughts || undefined,
    assistantPrefill: p.assistantPrefill || undefined,
    customParameters: Object.keys(p.customParameters).length > 0 ? p.customParameters : undefined,
    stop: p.stopSequences.length > 0 ? p.stopSequences : undefined,
    suppressModelParameters: suppress || undefined,
  };
}

/** The options the dry run's model call sends, streamed (with `onToken`) or not. */
export function dryRunChatOptions(args: {
  model: string;
  parameters: DryRunParameters;
  send: DryRunSendParameters;
  maxTokens: number | undefined;
  policy: ModelAccessPolicy;
  preserveContext: boolean;
  historyDropStep: number;
  excludePastReasoning: boolean;
  signal: AbortSignal;
  onToken?: (chunk: string) => Promise<void>;
}): ChatOptions {
  const { parameters: p, send, policy } = args;
  return {
    preserveContext: args.preserveContext,
    historyDropStep: args.historyDropStep,
    model: args.model,
    temperature: p.temperature,
    maxTokens: args.maxTokens,
    maxContext: policy.suppressModelParameters ? undefined : (p.effectiveMaxContext ?? policy.connectionMaxContext),
    topP: p.topP,
    topK: send.providerTopK,
    frequencyPenalty: p.frequencyPenalty || undefined,
    presencePenalty: p.presencePenalty || undefined,
    minP: p.minP || undefined,
    enableThinking: send.enableThinking,
    reasoningEffort: send.providerReasoningEffort,
    excludePastReasoning: args.excludePastReasoning,
    verbosity: p.verbosity ?? undefined,
    serviceTier: p.serviceTier,
    customParameters: p.customParameters,
    enabledParameters: p.enabledParameters,
    suppressModelParameters: policy.suppressModelParameters,
    ...(args.onToken ? { onToken: args.onToken } : {}),
    signal: args.signal,
  };
}
