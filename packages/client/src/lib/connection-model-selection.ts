// What picking a model changes on a connection, and the merged model list a picker shows. The full
// connection editor and the quick model pickers share these, so a pick has the same effect everywhere.
import {
  rankModelMatch,
  type APIProvider,
  type ConnectionModelCost,
  type KnownModel,
  type ModelCatalogPricing,
  type ModelParameterCapabilities,
  type VideoModelLimits,
} from "@marinara-engine/shared";

/** A model as a provider's model list reports it (see GET /connections/:id/models). */
export type RemoteConnectionModel = {
  id: string;
  name: string;
  context?: number;
  maxOutput?: number;
  capabilities?: ModelParameterCapabilities;
  /** NanoGPT: whether the model is covered by the subscription. */
  subscriptionIncluded?: boolean;
  /** NanoGPT: input tokens charged per token of subscription quota (2 = 2x). */
  inputTokenMultiplier?: number;
  /** AI Horde: how many volunteers run the model now, and the work waiting for them. */
  workers?: number;
  queued?: number;
  /** The cost badge the server worked out; left out when unknown. */
  cost?: Exclude<ConnectionModelCost, null>;
  /** USD per million tokens, when the provider lists prices. */
  pricing?: ModelCatalogPricing;
  deprecated?: true;
  /** When the provider retires the model (ISO date). */
  retiresAt?: string;
  /** What the model accepts ("text", "image", ...), when the provider says. */
  inputModalities?: string[];
  /** What the model produces, when the provider reports it. */
  outputModalities?: string[];
  /** The lengths and sizes a video model takes, when the provider lists them. */
  videoLimits?: VideoModelLimits;
};

export type ConnectionModelOption = {
  id: string;
  name: string;
  context: number;
  maxOutput: number;
  capabilities?: ModelParameterCapabilities;
  subscriptionIncluded?: boolean;
  inputTokenMultiplier?: number;
  cost?: Exclude<ConnectionModelCost, null>;
  pricing?: ModelCatalogPricing;
  deprecated?: true;
  retiresAt?: string;
  /** A decision model (NanoGPT lists them with the `decisions` output): it answers yes/no questions, never chat. */
  decision?: true;
  /** A speech model: it only makes audio, so it is listed for Voice, never for a chat. */
  speech?: true;
  /** Came from the provider's own list rather than Marinara's built-in one. */
  isRemote: boolean;
};

const STALE_GROK_CLI_MODEL_IDS = new Set(["grok-build-latest", "grok-build-0.1"]);

/** Grok CLI retired these IDs; an empty model makes the CLI use its own default. */
export function normalizeGrokCliEditorModel(provider: APIProvider | string, model: string): string {
  return provider === "grok_subscription" && STALE_GROK_CLI_MODEL_IDS.has(model.trim()) ? "" : model;
}

/**
 * The connection fields a model pick sets: the model, its context window when known, and the provider's
 * output limit when the provider's own list reports one. Every other field, such as the vision, image or
 * embedding model, is left alone.
 */
export function connectionFieldsForModelPick(
  provider: APIProvider | string,
  model: { id: string; context?: number; maxOutput?: number; isRemote?: boolean },
): { model: string; maxContext?: number; maxTokensOverride?: number } {
  return {
    model: normalizeGrokCliEditorModel(provider, model.id),
    ...(model.context ? { maxContext: Number(model.context) } : {}),
    ...(model.isRemote && model.maxOutput ? { maxTokensOverride: Number(model.maxOutput) } : {}),
  };
}

/**
 * The provider's list first, then Marinara's built-in models it did not report, each ID once. A provider entry
 * that leaves out its context window takes the built-in model's, so picking it still sets the context. With
 * `listKnown` off, the built-in models only fill those gaps and are not listed themselves.
 */
/** Whether a catalog entry is a decision model, which only the Decision job can use (#9310). */
export function isDecisionCatalogModel(model: { outputModalities?: readonly string[] }): boolean {
  return !!model.outputModalities?.some((output) => output.toLowerCase() === "decisions");
}

/** Whether a catalog entry only makes audio, so the Voice job can use it and a chat cannot (#11356). */
function isSpeechCatalogModel(model: { outputModalities?: readonly string[] }): boolean {
  return !!model.outputModalities?.length && model.outputModalities.every((output) => /^(audio|speech)$/i.test(output));
}

export function mergeConnectionModelOptions(
  remoteModels: readonly RemoteConnectionModel[],
  knownModels: readonly KnownModel[],
  listKnown = true,
): ConnectionModelOption[] {
  const known = new Map(knownModels.map((model) => [model.id, model]));
  const seen = new Set<string>();
  const options: ConnectionModelOption[] = [];
  for (const model of remoteModels) {
    if (!model.id || seen.has(model.id)) continue;
    seen.add(model.id);
    options.push({
      id: model.id,
      name: model.name || model.id,
      context: model.context || known.get(model.id)?.context || 0,
      maxOutput: model.maxOutput ?? 0,
      capabilities: model.capabilities,
      subscriptionIncluded: model.subscriptionIncluded,
      inputTokenMultiplier: model.inputTokenMultiplier,
      cost: model.cost,
      pricing: model.pricing,
      deprecated: model.deprecated,
      retiresAt: model.retiresAt,
      ...(isDecisionCatalogModel(model) ? { decision: true as const } : {}),
      ...(isSpeechCatalogModel(model) ? { speech: true as const } : {}),
      isRemote: true,
    });
  }
  for (const model of listKnown ? knownModels : []) {
    if (seen.has(model.id)) continue;
    seen.add(model.id);
    options.push({ ...model, subscriptionIncluded: undefined, inputTokenMultiplier: undefined, isRemote: false });
  }
  return options;
}

/** The parameters in a model's name, in billions: 31 in "gemma-4-31B-it", 35 in "Qwen4-35B-A3B", 7 in "Mixtral-8x7B". */
const MODEL_SIZE = /(?:^|[^a-z\d.]|\dx)(\d+(?:\.\d+)?)b(?![a-z\d])/i;

/**
 * The model a new AI Horde account starts on. Volunteers run the models, so the list changes by the hour and often
 * starts with tiny ones that answer nonsense. This takes the model most of them run, then the one with the shorter
 * queue, among those of 7B and more that can take what AI Horde always serves without an account: 4,096 tokens of
 * prompt and 512 of reply. Undefined for every other list.
 */
export function busiestVolunteerModel<T extends RemoteConnectionModel>(models: readonly T[]): T | undefined {
  return models
    .filter(
      ({ id, workers, context = 0, maxOutput = 0 }) =>
        workers && Number(MODEL_SIZE.exec(id)?.[1]) >= 7 && context >= 4096 + 512 && maxOutput >= 512,
    )
    .sort((a, b) => b.workers! - a.workers! || (a.queued ?? 0) - (b.queued ?? 0))[0];
}

/** Models whose ID or name contains the search text, ignoring case; prefix matches first. */
export function filterConnectionModelOptions<T extends { id: string; name: string }>(
  options: readonly T[],
  search: string,
): readonly T[] {
  if (!search.trim()) return options;
  return options
    .map((model) => ({ model, rank: rankModelMatch(search, model) }))
    .filter((entry) => entry.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.model);
}
