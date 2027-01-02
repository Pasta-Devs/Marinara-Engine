import {
  isJsonRecord,
  CONNECTION_MAX_CONTEXT_SOURCES,
  DECISION_SOURCES,
  type ConnectionMaxContextSource,
  createConnectionSchema,
  defaultDecisionStateTokens,
  resolveDecisionConnectionTimeoutMs,
  resolveTtsRequestTimeoutMs,
  type DecisionSource,
  type GenerativeAudioSource,
  normalizeImagePromptInstructions,
  normalizeVideoPromptInstructions,
  parsePinnedModels,
  predatesNanoGptCaching,
  resolveOpenAIImageQuality,
  shuffleWeightOf,
  PROVIDERS,
  isChatProvider,
  type APIProvider,
  type ImageGenerationQuality,
  createConnectionAccountSchema,
  type CreateConnectionAccountInput,
  stringOrEmpty,
} from "@marinara-engine/shared";
import type { CreateConnectionPayload } from "../hooks/use-connections";
import { FLAG_JOBS, matchesKind } from "./connection-jobs";
import { isConnectionFlagTrue } from "./connection-filters";

const JOB_FLAGS = ["isDefault", "defaultForAgents", "fallbackForMain", "fallbackForAgents"] as const;
type JobFlag = (typeof JOB_FLAGS)[number];

/** The feature settings that hold a Model id; they travel as a list on the Model's own row. */
export const FEATURE_KEYS = [
  "impersonateConnectionId",
  "mariConnectionId",
  "omnibarAsideConnectionId",
  "visionConnectionId",
  "scheduleConnectionId",
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
type FeatureSettings = Partial<Record<FeatureKey, string | null>>;

/** Imported Models that take over a feature setting, only where it is unset. */
export function featuresToApply(
  imported: ReadonlyArray<{ id: string; features: readonly FeatureKey[] }>,
  current: FeatureSettings | null | undefined,
) {
  const picks: Partial<Record<FeatureKey, string>> = {};
  for (const key of FEATURE_KEYS) {
    const pick = imported.find((i) => i.features.includes(key));
    if (pick && !current?.[key]) picks[key] = pick.id;
  }
  return picks;
}

/**
 * Imported Models that should take over a job, only where no existing Model holds it yet:
 * an import never silently replaces a Main or Agents pick the user already made.
 */
export function defaultsToApply(
  imported: ReadonlyArray<{ id: string; provider: string; flags: readonly JobFlag[] }>,
  rows: ReadonlyArray<Record<string, unknown> & { id: string; provider: string }>,
) {
  const picks = new Map<string, { id: string; flag: JobFlag; job: string }>();
  for (const job of FLAG_JOBS) {
    for (const flag of [job.flag, job.fallback]) {
      const taken = rows.some(
        (row) =>
          matchesKind(row, job.kind) && isConnectionFlagTrue(row[flag]) && !imported.some((i) => i.id === row.id),
      );
      const pick = imported.find((i) => matchesKind(i, job.kind) && i.flags.includes(flag));
      if (!taken && pick) picks.set(`${pick.id}:${flag}`, { id: pick.id, flag, job: job.key });
    }
  }
  return [...picks.values()];
}

function asMaxContextSource(value: unknown): ConnectionMaxContextSource | "" {
  return CONNECTION_MAX_CONTEXT_SOURCES.includes(value as ConnectionMaxContextSource)
    ? (value as ConnectionMaxContextSource)
    : "";
}

export type ConnectionTransferRow = {
  name?: unknown;
  provider?: unknown;
  baseUrl?: unknown;
  model?: unknown;
  pinnedModels?: unknown;
  maxContext?: unknown;
  maxContextSource?: unknown;
  maxTokensOverride?: unknown;
  maxParallelJobs?: unknown;
  maxRequestsPerMinute?: unknown;
  promptPresetId?: unknown;
  defaultParameters?: unknown;
  enableCaching?: unknown;
  anthropicExtendedCacheTtl?: unknown;
  cachingAtDepth?: unknown;
  cacheKeepWarm?: unknown;
  isDefault?: unknown;
  fallbackForMain?: unknown;
  useForRandom?: unknown;
  randomWeight?: unknown;
  defaultForAgents?: unknown;
  fallbackForAgents?: unknown;
  embeddingModel?: unknown;
  embeddingBaseUrl?: unknown;
  embeddingConnectionId?: unknown;
  openrouterProvider?: unknown;
  imageGenerationSource?: unknown;
  imageService?: unknown;
  videoGenerationSource?: unknown;
  videoService?: unknown;
  videoPromptInstructions?: unknown;
  audioSource?: unknown;
  audioGenerationSource?: unknown;
  audioGenerationCallbackUrl?: unknown;
  audioSoundEffectsModel?: unknown;
  decisionSource?: unknown;
  maxStateTokens?: unknown;
  decisionTimeoutMs?: unknown;
  audioVoice?: unknown;
  audioTimeoutMs?: unknown;
  audioSoundEffects?: unknown;
  audioMusic?: unknown;
  audioMusicEndpoint?: unknown;
  audioSoundEffectsEndpoint?: unknown;
  audioGenerationFormat?: unknown;
  service?: unknown;
  imageEndpointId?: unknown;
  imagePromptInstructions?: unknown;
  imageReferenceConnectionId?: unknown;
  imageGenerationQuality?: unknown;
  imageTransparency?: unknown;
  comfyuiWorkflow?: unknown;
  treatAsLocalEndpoint?: unknown;
  claudeFastMode?: unknown;
  accountId?: unknown;
};

export type SafeConnectionExport = {
  name: string;
  provider: APIProvider;
  baseUrl: string;
  model: string;
  /** Pinned model IDs travel like other settings; the saved model list does not. */
  pinnedModels: string[];
  maxContext: number;
  /** Where Max context came from, so a size the user set is still theirs after import; "" in older files. */
  maxContextSource: ConnectionMaxContextSource | "";
  maxTokensOverride: number | null;
  maxParallelJobs: number;
  maxRequestsPerMinute: number | null;
  promptPresetId: string | null;
  defaultParameters: Record<string, unknown> | null;
  enableCaching: boolean;
  anthropicExtendedCacheTtl: boolean;
  cachingAtDepth: number;
  cacheKeepWarm: number;
  isDefault: boolean;
  fallbackForMain: boolean;
  useForRandom: boolean;
  randomWeight: number;
  defaultForAgents: boolean;
  fallbackForAgents: boolean;
  features?: FeatureKey[];
  embeddingModel: string;
  embeddingBaseUrl: string;
  embeddingConnectionId: string | null;
  openrouterProvider: string | null;
  imageGenerationSource: string | null;
  imageService: string | null;
  videoGenerationSource: string | null;
  videoService: string | null;
  videoPromptInstructions: string | null;
  audioSource: string | null;
  audioGenerationSource: GenerativeAudioSource | null;
  audioGenerationCallbackUrl: string | null;
  audioSoundEffectsModel: string | null;
  decisionSource: DecisionSource | null;
  maxStateTokens: number | null;
  decisionTimeoutMs: number | null;
  audioVoice: string | null;
  audioTimeoutMs: number | null;
  audioSoundEffects: boolean;
  audioMusic: boolean;
  audioMusicEndpoint: string | null;
  audioSoundEffectsEndpoint: string | null;
  audioGenerationFormat: "binary" | "chat_completions";
  imageEndpointId: string | null;
  imagePromptInstructions: string | null;
  imageReferenceConnectionId: string | null;
  imageGenerationQuality: ImageGenerationQuality;
  imageTransparency: "supported" | "unsupported" | null;
  comfyuiWorkflow: string | null;
  treatAsLocalEndpoint: boolean;
  claudeFastMode: boolean;
};

export type ConnectionImportPayload = {
  connection: CreateConnectionPayload;
  defaultParameters: Record<string, unknown> | null;
  hasDefaultParameters: boolean;
  /** Defaults the file's Model held (Main, Agents, their fallbacks); not applied on create. */
  flags: JobFlag[];
  /** Feature settings (Impersonate, Professor Mari, quick chat, Vision) the file's Model held. */
  features: FeatureKey[];
};

const MAX_PARALLEL_JOBS = 16;

/** Version 2 adds `accounts` (Connections with their Models); Models without a Connection stay in `connections`. */
export function createConnectionExportEnvelope(
  connections: ConnectionTransferRow[],
  accounts: readonly ConnectionTransferAccount[] = [],
  features: FeatureSettings = {},
) {
  const accountIds = new Set(accounts.map((account) => account.id));
  const serialize = (row: ConnectionTransferRow) => {
    const id = (row as { id?: unknown }).id;
    const held = FEATURE_KEYS.filter((key) => typeof id === "string" && features[key] === id);
    return { ...serializeConnectionForExport(row), ...(held.length > 0 && { features: held }) };
  };
  return {
    kind: "marinara.connections",
    version: 2,
    exportedAt: new Date().toISOString(),
    notice: "API keys are intentionally not included.",
    ...(accounts.length > 0 && {
      accounts: accounts.map((account) => ({
        ...serializeAccountForExport(account),
        models: connections
          .filter((row) => typeof row.accountId === "string" && row.accountId === account.id)
          .map(serialize),
      })),
    }),
    connections: connections
      .filter((row) => typeof row.accountId !== "string" || !accountIds.has(row.accountId))
      .map(serialize),
  };
}

/** Only these Connection fields travel. The API key, management token, balance user id and usage keys never do. */
const ACCOUNT_EXPORT_FIELDS = [
  "name",
  "provider",
  "baseUrl",
  "icon",
  "enabled",
  "treatAsLocalEndpoint",
  "showUsageWidget",
  "showUsageFiveHour",
  "showUsageWeekly",
  "maxRequestsPerMinute",
  "maxParallelJobs",
] as const;

export type ConnectionTransferAccount = Partial<Record<(typeof ACCOUNT_EXPORT_FIELDS)[number] | "id", unknown>>;

function serializeAccountForExport(account: ConnectionTransferAccount) {
  return Object.fromEntries(ACCOUNT_EXPORT_FIELDS.map((key) => [key, account[key]]));
}

export type ConnectionImportPlan = {
  /** `account` or a Model is null when the entry is not valid; the import skips it. */
  accounts: Array<{ account: CreateConnectionAccountInput | null; models: Array<ConnectionImportPayload | null> }>;
  /** Models without a Connection, as every file version had them. */
  models: Array<ConnectionImportPayload | null>;
};

export function getConnectionImportPlan(value: unknown): ConnectionImportPlan {
  const accounts = isJsonRecord(value) && Array.isArray(value.accounts) ? value.accounts : [];
  return {
    accounts: accounts.map((entry) => {
      const parsed = isJsonRecord(entry)
        ? createConnectionAccountSchema.safeParse(serializeAccountForExport(entry))
        : null;
      return {
        account: parsed?.success ? parsed.data : null,
        models: (isJsonRecord(entry) && Array.isArray(entry.models) ? entry.models : []).map(
          normalizeImportedConnectionEntry,
        ),
      };
    }),
    models: getConnectionImportEntries(value).map(normalizeImportedConnectionEntry),
  };
}

export function getConnectionImportEntries(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (!isJsonRecord(value)) return [];

  if (Array.isArray(value.connections)) return value.connections;
  if (Array.isArray(value.items)) return value.items;
  if (Array.isArray(value.accounts)) return [];
  if (isJsonRecord(value.connection)) return [value.connection];
  return [value];
}

export function normalizeImportedConnectionEntry(value: unknown): ConnectionImportPayload | null {
  if (!isJsonRecord(value)) return null;

  const provider = asProvider(value.provider);
  const name = stringOrEmpty(value.name).trim();
  if (!provider || !name) return null;
  const model = stringOrEmpty(value.model).trim();
  if (isChatProvider(provider) && !model) return null;

  const decisionSource =
    provider === "decision" && DECISION_SOURCES.includes(value.decisionSource as DecisionSource)
      ? (value.decisionSource as DecisionSource)
      : null;
  const generativeAudioSource = asGenerativeAudioSource(value.audioGenerationSource);
  if (provider === "audio_generation" && !generativeAudioSource) return null;
  const defaultParameters = parseDefaultParameters(value.defaultParameters);
  const imageService = asNullableString(value.imageService ?? value.service);
  const videoService = provider === "video_generation" ? asNullableString(value.videoService ?? value.service) : null;

  return {
    connection: {
      name,
      provider,
      apiKey: "",
      baseUrl: stringOrEmpty(value.baseUrl),
      model,
      pinnedModels: parsePinnedModels(value.pinnedModels),
      maxContext: asPositiveInteger(value.maxContext, 128000),
      maxContextSource: asMaxContextSource(value.maxContextSource),
      isDefault: false,
      fallbackForMain: false,
      useForRandom: false,
      randomWeight: shuffleWeightOf(value.randomWeight),
      defaultForAgents: false,
      fallbackForAgents: false,
      enableCaching: asBoolean(value.enableCaching) && !predatesNanoGptCaching(value),
      anthropicExtendedCacheTtl: asBoolean(value.anthropicExtendedCacheTtl),
      cachingAtDepth: asNonNegativeInteger(value.cachingAtDepth, 5),
      cacheKeepWarm: value.cacheKeepWarm === -1 ? -1 : asNonNegativeInteger(value.cacheKeepWarm, 0),
      embeddingModel: stringOrEmpty(value.embeddingModel),
      embeddingBaseUrl: stringOrEmpty(value.embeddingBaseUrl),
      embeddingConnectionId: null,
      openrouterProvider: asNullableString(value.openrouterProvider),
      imageGenerationSource: asNullableString(value.imageGenerationSource),
      comfyuiWorkflow: asNullableString(value.comfyuiWorkflow),
      imageService,
      imageEndpointId: asNullableString(value.imageEndpointId),
      imagePromptInstructions: normalizeImagePromptInstructions(value.imagePromptInstructions),
      imageReferenceConnectionId: null,
      imageGenerationQuality: resolveOpenAIImageQuality(value.imageGenerationQuality, stringOrEmpty(value.model)),
      imageTransparency: asImageTransparency(value.imageTransparency),
      videoGenerationSource: provider === "video_generation" ? asNullableString(value.videoGenerationSource) : null,
      videoService,
      videoPromptInstructions:
        provider === "video_generation" ? normalizeVideoPromptInstructions(value.videoPromptInstructions) : null,
      decisionSource,
      maxStateTokens:
        provider === "decision"
          ? asBoundedPositiveInteger(value.maxStateTokens, defaultDecisionStateTokens(decisionSource), 30000)
          : null,
      decisionTimeoutMs:
        provider === "decision" ? asTimeoutMs(value.decisionTimeoutMs, resolveDecisionConnectionTimeoutMs) : null,
      credentialsFromConnectionId: null,
      audioSource: provider === "audio" ? asAudioGenerationSource(value.audioSource ?? value.service) : null,
      audioGenerationSource: provider === "audio_generation" ? generativeAudioSource : null,
      audioGenerationCallbackUrl:
        provider === "audio_generation" ? asNullableString(value.audioGenerationCallbackUrl) : null,
      audioSoundEffectsModel: provider === "audio_generation" ? asNullableString(value.audioSoundEffectsModel) : null,
      audioVoice: provider === "audio" ? asNullableString(value.audioVoice) : null,
      audioTimeoutMs: provider === "audio" ? asTimeoutMs(value.audioTimeoutMs, resolveTtsRequestTimeoutMs) : null,
      audioSoundEffects:
        (provider === "audio" || provider === "audio_generation") && asBoolean(value.audioSoundEffects),
      audioMusic: (provider === "audio" || provider === "audio_generation") && asBoolean(value.audioMusic),
      audioMusicEndpoint:
        provider === "audio" || provider === "audio_generation"
          ? asAudioGenerationEndpoint(value.audioMusicEndpoint)
          : null,
      audioSoundEffectsEndpoint:
        provider === "audio" || provider === "audio_generation"
          ? asAudioGenerationEndpoint(value.audioSoundEffectsEndpoint)
          : null,
      audioGenerationFormat:
        (provider === "audio" || provider === "audio_generation") && value.audioGenerationFormat === "chat_completions"
          ? "chat_completions"
          : "binary",
      promptPresetId: null,
      maxTokensOverride: asNullablePositiveInteger(value.maxTokensOverride),
      maxParallelJobs: asBoundedPositiveInteger(value.maxParallelJobs, 1, MAX_PARALLEL_JOBS),
      maxRequestsPerMinute: asNullableBoundedPositiveInteger(value.maxRequestsPerMinute, 600),
      treatAsLocalEndpoint: asBoolean(value.treatAsLocalEndpoint),
      claudeFastMode: asBoolean(value.claudeFastMode),
    },
    defaultParameters,
    hasDefaultParameters: Object.prototype.hasOwnProperty.call(value, "defaultParameters"),
    flags: JOB_FLAGS.filter((flag) => asBoolean(value[flag])),
    features: FEATURE_KEYS.filter((key) => Array.isArray(value.features) && value.features.includes(key)),
  };
}

function serializeConnectionForExport(connection: ConnectionTransferRow): SafeConnectionExport {
  const provider = asProvider(connection.provider) ?? "custom";
  const decisionSource =
    provider === "decision" && DECISION_SOURCES.includes(connection.decisionSource as DecisionSource)
      ? (connection.decisionSource as DecisionSource)
      : null;
  const isVideoProvider = provider === "video_generation";
  const isAudioProvider = provider === "audio";
  const isGenerativeAudioProvider = provider === "audio_generation";
  return {
    name: stringOrEmpty(connection.name) || "Unnamed connection",
    provider,
    baseUrl: stringOrEmpty(connection.baseUrl),
    model: stringOrEmpty(connection.model),
    pinnedModels: parsePinnedModels(connection.pinnedModels),
    maxContext: asPositiveInteger(connection.maxContext, 128000),
    maxContextSource: asMaxContextSource(connection.maxContextSource),
    maxTokensOverride: asNullablePositiveInteger(connection.maxTokensOverride),
    maxParallelJobs: asPositiveInteger(connection.maxParallelJobs, 1),
    maxRequestsPerMinute: asNullablePositiveInteger(connection.maxRequestsPerMinute),
    promptPresetId: asNullableString(connection.promptPresetId),
    defaultParameters: parseDefaultParameters(connection.defaultParameters),
    enableCaching: asBoolean(connection.enableCaching),
    anthropicExtendedCacheTtl: asBoolean(connection.anthropicExtendedCacheTtl),
    cachingAtDepth: asNonNegativeInteger(connection.cachingAtDepth, 5),
    cacheKeepWarm: connection.cacheKeepWarm === -1 ? -1 : asNonNegativeInteger(connection.cacheKeepWarm, 0),
    isDefault: asBoolean(connection.isDefault),
    fallbackForMain: asBoolean(connection.fallbackForMain),
    useForRandom: asBoolean(connection.useForRandom),
    randomWeight: shuffleWeightOf(connection.randomWeight),
    defaultForAgents: asBoolean(connection.defaultForAgents),
    fallbackForAgents: asBoolean(connection.fallbackForAgents),
    embeddingModel: stringOrEmpty(connection.embeddingModel),
    embeddingBaseUrl: stringOrEmpty(connection.embeddingBaseUrl),
    embeddingConnectionId: asNullableString(connection.embeddingConnectionId),
    openrouterProvider: asNullableString(connection.openrouterProvider),
    imageGenerationSource: asNullableString(connection.imageGenerationSource),
    imageService: asNullableString(connection.imageService ?? connection.service),
    videoGenerationSource: isVideoProvider ? asNullableString(connection.videoGenerationSource) : null,
    videoService: isVideoProvider ? asNullableString(connection.videoService ?? connection.service) : null,
    videoPromptInstructions: isVideoProvider
      ? normalizeVideoPromptInstructions(connection.videoPromptInstructions)
      : null,
    decisionSource,
    maxStateTokens:
      provider === "decision"
        ? asBoundedPositiveInteger(connection.maxStateTokens, defaultDecisionStateTokens(decisionSource), 30000)
        : null,
    decisionTimeoutMs:
      provider === "decision" ? asTimeoutMs(connection.decisionTimeoutMs, resolveDecisionConnectionTimeoutMs) : null,
    audioSource: isAudioProvider ? asNullableString(connection.audioSource ?? connection.service) : null,
    audioGenerationSource: isGenerativeAudioProvider
      ? asGenerativeAudioSource(asNullableString(connection.audioGenerationSource) ?? "elevenlabs")
      : null,
    audioGenerationCallbackUrl: isGenerativeAudioProvider
      ? asNullableString(connection.audioGenerationCallbackUrl)
      : null,
    audioSoundEffectsModel: isGenerativeAudioProvider ? asNullableString(connection.audioSoundEffectsModel) : null,
    audioVoice: isAudioProvider ? asNullableString(connection.audioVoice) : null,
    audioTimeoutMs: isAudioProvider ? asTimeoutMs(connection.audioTimeoutMs, resolveTtsRequestTimeoutMs) : null,
    audioSoundEffects: (isAudioProvider || isGenerativeAudioProvider) && asBoolean(connection.audioSoundEffects),
    audioMusic: (isAudioProvider || isGenerativeAudioProvider) && asBoolean(connection.audioMusic),
    audioMusicEndpoint:
      isAudioProvider || isGenerativeAudioProvider ? asAudioGenerationEndpoint(connection.audioMusicEndpoint) : null,
    audioSoundEffectsEndpoint:
      isAudioProvider || isGenerativeAudioProvider
        ? asAudioGenerationEndpoint(connection.audioSoundEffectsEndpoint)
        : null,
    audioGenerationFormat:
      (isAudioProvider || isGenerativeAudioProvider) && connection.audioGenerationFormat === "chat_completions"
        ? "chat_completions"
        : "binary",
    imageEndpointId: asNullableString(connection.imageEndpointId),
    imagePromptInstructions: normalizeImagePromptInstructions(connection.imagePromptInstructions),
    imageReferenceConnectionId: asNullableString(connection.imageReferenceConnectionId),
    imageGenerationQuality: resolveOpenAIImageQuality(
      connection.imageGenerationQuality,
      stringOrEmpty(connection.model),
    ),
    imageTransparency: asImageTransparency(connection.imageTransparency),
    comfyuiWorkflow: asNullableString(connection.comfyuiWorkflow),
    treatAsLocalEndpoint: asBoolean(connection.treatAsLocalEndpoint),
    claudeFastMode: asBoolean(connection.claudeFastMode),
  };
}

function asImageTransparency(value: unknown): "supported" | "unsupported" | null {
  return value === "supported" || value === "unsupported" ? value : null;
}

function asGenerativeAudioSource(value: unknown): GenerativeAudioSource | null {
  const parsed = createConnectionSchema.shape.audioGenerationSource.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function asAudioGenerationEndpoint(value: unknown): string | null {
  const parsed = createConnectionSchema.shape.audioMusicEndpoint.safeParse(value);
  return parsed.success ? parsed.data || null : null;
}

/** Unknown sources degrade to null (resolved as ElevenLabs) instead of failing the whole connection import. */
function asAudioGenerationSource(value: unknown): string | null {
  const text = asNullableString(value);
  return text === "openai" || text === "elevenlabs" || text === "pockettts" || text === "xai" ? text : null;
}

function parseDefaultParameters(value: unknown): Record<string, unknown> | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      return parseDefaultParameters(JSON.parse(trimmed));
    } catch {
      return null;
    }
  }

  const scrubbed = scrubTopLevelSecrets(value);
  return isJsonRecord(scrubbed) ? scrubbed : null;
}

function scrubTopLevelSecrets(value: unknown): unknown {
  if (!isJsonRecord(value)) return value;

  const next: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (isSecretFieldName(key)) continue;
    next[key] = entry;
  }
  return next;
}

function isSecretFieldName(key: string) {
  const normalized = key.toLowerCase().replace(/[\s_-]/g, "");
  return [
    "apikey",
    "apikeyencrypted",
    "authorization",
    "authheader",
    "password",
    "secret",
    "accesstoken",
    "refreshtoken",
    "bearertoken",
  ].includes(normalized);
}

function asProvider(value: unknown): APIProvider | null {
  if (typeof value !== "string") return null;
  return value in PROVIDERS ? (value as APIProvider) : null;
}

function asNullableString(value: unknown) {
  const text = stringOrEmpty(value).trim();
  return text || null;
}

function asBoolean(value: unknown) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.toLowerCase() === "true";
  return false;
}

function asPositiveInteger(value: unknown, fallback: number) {
  const numberValue = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numberValue)) return fallback;
  return Math.max(1, Math.round(numberValue));
}

function asBoundedPositiveInteger(value: unknown, fallback: number, max: number) {
  return Math.min(max, asPositiveInteger(value, fallback));
}

/** A Decision or audio connection's own time limit, or null to keep the default. */
function asTimeoutMs(value: unknown, resolve: (ms: number) => number) {
  // A blank string is unset, not zero: Number(" ") is 0, which would clamp to the minimum.
  const text = typeof value === "string" ? value.trim() : null;
  const numberValue = typeof value === "number" ? value : text ? Number(text) : NaN;
  return Number.isFinite(numberValue) ? resolve(numberValue) : null;
}

function asNonNegativeInteger(value: unknown, fallback: number) {
  const numberValue = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numberValue)) return fallback;
  return Math.max(0, Math.round(numberValue));
}

function asNullablePositiveInteger(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const numberValue = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numberValue)) return null;
  return Math.max(1, Math.round(numberValue));
}

function asNullableBoundedPositiveInteger(value: unknown, max: number) {
  const parsed = asNullablePositiveInteger(value);
  return parsed === null ? null : Math.min(max, parsed);
}
