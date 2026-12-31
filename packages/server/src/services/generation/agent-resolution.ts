import { roomAgentAllowed } from "../multiplayer/generation-policy.js";
import { allowsDefaultChatModel } from "../llm/local-context-limit.js";
import {
  applyMusicDjChatFolder,
  BUILT_IN_AGENTS,
  customAgentHasCapability,
  DEFAULT_AGENT_TOOLS,
  getDefaultAgentPrompt,
  isBuiltInAgentHostManaged,
  isPackageMusicProvider,
  musicProviderForPlayerSource,
  type MusicPlayerSource,
  isBuiltInAgentRuntimeDisabled,
  isAgentConfigDeleted,
  isRetiredBuiltInAgentId,
  LOCAL_SIDECAR_CONNECTION_ID,
  mergeBuiltInAgentSettings,
  normalizeAgentPhaseValue,
  resolveAgentPromptTemplate,
  shouldSuppressUnknownModelParameters,
  type GenerationParameterSendMap,
  type ManagedGenerationParameterDefinition,
} from "@marinara-engine/shared";
import type { BaseLLMProvider } from "../llm/base-provider.js";
import { createLLMProvider } from "../llm/provider-registry.js";
import { getLocalSidecarProvider, LOCAL_SIDECAR_MODEL } from "../llm/local-sidecar.js";
import { localModels } from "../sidecar/local-models.js";
import { buildUtilitySidecarEntry } from "../utility-sidecar/utility-sidecar.provider.js";
import { UTILITY_SIDECAR_CONNECTION_ID } from "@marinara-engine/shared";
import type { ResolvedAgent } from "../agents/agent-pipeline.js";
import { logger } from "../../lib/logger.js";
import {
  buildAgentConnectionUnavailableWarning,
  buildDefaultAgentConnectionWarning,
  defaultAgentConnectionMayBill,
  buildLocalSidecarUnavailableWarning,
  resolveAgentConnectionId,
  type AgentConnectionWarning,
} from "../../routes/generate/agent-connection-guards.js";
import {
  resolveAgentConnectionParameters,
  resolveIllustratorChatReasoning,
  type AgentReasoningOptions,
} from "./agent-generation-parameters.js";
import { applyTextRewriteAgentChatSettings, normalizeProseGuardianPromptTemplate } from "./prose-guardian-settings.js";
import { applyKnowledgeAgentChatSettings } from "./knowledge-agent-settings.js";
import { applyAgentLorebookChatSettings } from "./agent-lorebook-triggers.js";
import { applyCustomAgentImageChatSettings } from "./custom-agent-image-settings.js";
import { withConnectionFallbackProvider, type FallbackConnection } from "../llm/connection-fallback-provider.js";
import type { GenerationFallbackNotifier } from "./fallback-notification.js";
import { resolveKnownMaxOutputTokens } from "./output-token-limits.js";
import { trimmedStringOrNull } from "../../utils/large-json.js";
import type { DB } from "../../db/connection.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";

type ConnectionsStore = {
  getWithKey(id: string): Promise<any | null>;
  unavailableReason?(id: string): Promise<{ reason: string } | null>;
  getDefaultForAgents(): Promise<any | null>;
  getFallbackForAgents(): Promise<any | null>;
};

type ResolveAgentPipelineAgentsArgs = {
  connections: ConnectionsStore;
  configuredAgents: any[];
  chatId: string;
  chatEnableAgents: boolean;
  hasPerChatAgentList: boolean;
  perChatAgentSet: Set<string>;
  agentPromptTemplateSelections: Record<string, string>;
  chatProvider: BaseLLMProvider;
  chatConnectionId: string;
  chatModel: string;
  /** The chat connection's provider and saved parameters, for agents that answer on the chat's connection (#7131). */
  chatConnectionProvider?: string;
  chatDefaultParameters?: unknown;
  /** Managed custom parameter definitions (Settings > Advanced) that connection values refer to. */
  managedParameterDefinitions?: ManagedGenerationParameterDefinition[];
  chatCustomParameters: Record<string, unknown>;
  chatTemperature?: number;
  chatEnabledParameters?: GenerationParameterSendMap;
  chatSuppressModelParameters: boolean;
  chatMaxOutputTokens: number | null;
  chatMaxParallelJobs: number;
  chatEnableCaching: boolean;
  chatAnthropicExtendedCacheTtl: boolean;
  chatCachingAtDepth: number;
  activeMusicPlayerSource?: MusicPlayerSource | null;
  chatMetadata?: Record<string, unknown>;
  /** The chat's whole roster: a one-character chat can use that character's Music DJ folder. */
  chatCharacterIds?: string[];
  /** Agents on the chat's connection fall back like the reply instead of through the agents fallback (routing). */
  chatConnectionMainFallback?: ChatConnectionMainFallback;
  /** The chat connection's name, so a fallback notice for an agent on it names the connection that failed. */
  chatConnectionName?: string;
  onFallback?: GenerationFallbackNotifier;
  resolveBaseUrl(connection: { baseUrl: string | null; provider: string }): string;
};

type ChatConnectionMainFallback = { connection: FallbackConnection | null; connectionName: string };

type AgentProviderCacheEntry = AgentReasoningOptions & {
  provider: BaseLLMProvider;
  model: string;
  customParameters: Record<string, unknown>;
  temperature?: number;
  suppressModelParameters: boolean;
  maxOutputTokens: number | null;
  maxParallelJobs: number;
  enableCaching: boolean;
  anthropicExtendedCacheTtl: boolean;
  cachingAtDepth: number;
};

type AgentConnectionResolution = {
  entry: AgentProviderCacheEntry | null;
  unavailableReason?: string;
  connectionName?: string;
  /** A phone holds the connection back until the person allows its provider. The agent waits, with no notice per turn. */
  waitsForPermission?: boolean;
};

/** The agent's connection id after its own pick, the chat's Illustrator pick and the agents default. */
export function resolveAgentConnectionRequest(args: {
  agentType: string;
  configuredConnectionId: string | null | undefined;
  defaultAgentConnectionId: string | null | undefined;
  chatMetadata?: Record<string, unknown>;
  localSidecarAvailable: boolean;
}): string | null | "skip-local-sidecar" {
  if (args.agentType !== "illustrator") {
    return resolveAgentConnectionId({
      requestedConnectionId: args.configuredConnectionId,
      defaultAgentConnectionId: args.defaultAgentConnectionId,
      localSidecarAvailable: args.localSidecarAvailable,
    });
  }

  // The chat's Prompt Model, then the agent's own, then the agents default, as every Illustrator prompt (#10800).
  return resolveAgentConnectionId({
    requestedConnectionId:
      trimmedStringOrNull(args.chatMetadata?.illustratorPromptConnectionId) ??
      trimmedStringOrNull(args.configuredConnectionId),
    defaultAgentConnectionId: args.defaultAgentConnectionId,
    localSidecarAvailable: args.localSidecarAvailable,
  });
}

/**
 * The connection id agents fall back to when they have no explicit one (#5539).
 *
 * The sidecar cannot hold the `defaultForAgents` row flag — it has no connection row — so its
 * default status lives in the sidecar config instead. The sentinel is substituted only while the
 * sidecar is actually available: fed into the default slot while unavailable it would bypass the
 * skip-local-sidecar guard (which only inspects the REQUESTED id) and surface a misleading
 * "connection was deleted" warning. A missing model falls back to the row default (or the chat
 * connection), because a default is a preference, unlike an explicit per-agent selection, which
 * skips the agent rather than running it elsewhere.
 */
export function resolveAgentsDefaultConnectionId(args: {
  useLocalSidecarAsAgentsDefault: boolean;
  localSidecarAvailable: boolean;
  rowDefaultConnectionId: string | null;
}): string | null {
  if (args.useLocalSidecarAsAgentsDefault && args.localSidecarAvailable) return LOCAL_SIDECAR_CONNECTION_ID;
  return args.rowDefaultConnectionId;
}

/**
 * What writes an Illustrator prompt when the chat's Prompt Model is empty, on every path that has no agent run of its
 * own (selfies, videos, composer pictures, gallery rewrites): the Illustrator agent's own Model, then the agents
 * default, then the chat's (`null` = Main). Illustrator runs resolve the same way through
 * `resolveAgentConnectionRequest` (#10800). Game scene images keep their scene model first.
 */
export async function resolveIllustratorPromptDefaultConnectionId(args: {
  db: DB;
  chatConnectionId: string | null | undefined;
}): Promise<string | null> {
  const illustrator = await createAgentsStorage(args.db).getByType("illustrator");
  return (
    trimmedStringOrNull(illustrator?.connectionId) ??
    resolveAgentsDefaultConnectionId({
      useLocalSidecarAsAgentsDefault: localModels.chat.getConfig().useAsAgentsDefault,
      localSidecarAvailable: localModels.chat.getConfiguredModelRef() !== null,
      rowDefaultConnectionId: (await createConnectionsStorage(args.db).getDefaultForAgents())?.id ?? null,
    }) ??
    trimmedStringOrNull(args.chatConnectionId)
  );
}

/**
 * A custom pre-generation agent that routes the chat's characters. The reply route runs it on its own, and on the
 * chat's model it fails over like the reply (chatConnectionMainFallback); the Agents list (#10017) says the same.
 */
export function isCharacterActivityAgent(
  agentType: string,
  phase: unknown,
  settings: Record<string, unknown>,
): boolean {
  return (
    !BUILT_IN_AGENTS.some((builtIn) => builtIn.id === agentType) &&
    normalizeAgentPhaseValue(phase) === "pre_generation" &&
    settings.resultType === "character_activity_update" &&
    customAgentHasCapability(settings, "manage_chat_characters")
  );
}

const AGENT_CONNECTION_UNAVAILABLE_TEXT = {
  deleted: "the configured connection was deleted",
  no_model: "no model is selected",
  no_base_url: "the Base URL is empty or cannot be resolved",
} as const;

/** Why the agent's connection is held back, for a run the person asked for. */
export const AGENT_CONNECTION_WAITS_TEXT = "this phone may not send to its provider yet; allow it under Connections";

/**
 * Why an agent's own connection cannot answer, or null when it can. Agent runs and the Agents list (#10017) both ask
 * this, so the list says what a run would do.
 */
export function agentConnectionUnavailableReason(
  connection: { model?: unknown; provider: string; baseUrl: string | null; treatAsLocalEndpoint?: unknown } | null,
  resolveBaseUrl: (connection: { baseUrl: string | null; provider: string }) => string,
): keyof typeof AGENT_CONNECTION_UNAVAILABLE_TEXT | null {
  if (!connection) return "deleted";
  const model = typeof connection.model === "string" ? connection.model.trim() : "";
  if (!model && !allowsDefaultChatModel(connection)) return "no_model";
  return resolveBaseUrl(connection) ? null : "no_base_url";
}

export type ResolvedAgentPipelineAgents = {
  enabledConfigs: any[];
  resolvedAgents: ResolvedAgent[];
  agentConnectionWarnings: AgentConnectionWarning[];
};

function parseAgentSettings(settings: unknown): Record<string, unknown> {
  if (!settings) return {};
  if (typeof settings === "string") {
    try {
      const parsed = JSON.parse(settings) as unknown;
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    } catch (error) {
      logger.warn(error, "[generate] Ignoring malformed agent settings JSON");
      return {};
    }
  }
  return typeof settings === "object" && !Array.isArray(settings) ? (settings as Record<string, unknown>) : {};
}

export function resolveEffectiveAgentSettings(args: {
  agentType: string;
  settings: unknown;
  activeMusicPlayerSource?: MusicPlayerSource | null;
  chatMetadata?: Record<string, unknown>;
  /** The chat's whole roster, not only the members speaking now. */
  chatCharacterIds?: string[];
}): Record<string, unknown> {
  const { agentType, activeMusicPlayerSource, chatMetadata, chatCharacterIds } = args;
  const parsed = parseAgentSettings(args.settings);
  let settings = BUILT_IN_AGENTS.some((agent) => agent.id === agentType)
    ? mergeBuiltInAgentSettings(agentType, parsed)
    : parsed;

  if (agentType === "spotify" && activeMusicPlayerSource) {
    settings = {
      ...settings,
      musicProvider: musicProviderForPlayerSource(activeMusicPlayerSource),
      musicPlayerSource: activeMusicPlayerSource,
      enabledTools: activeMusicPlayerSource === "spotify" ? [...(DEFAULT_AGENT_TOOLS.spotify ?? [])] : [],
    };
  }

  settings = applyTextRewriteAgentChatSettings(agentType, settings, chatMetadata);
  settings = applyKnowledgeAgentChatSettings(agentType, settings, chatMetadata);
  settings = applyCustomAgentImageChatSettings(agentType, settings, chatMetadata);
  settings = applyAgentLorebookChatSettings(agentType, settings, chatMetadata);
  settings = applyMusicDjChatFolder(agentType, settings, chatMetadata, chatCharacterIds);

  const usesNonSpotifyMusicSource =
    agentType === "spotify" &&
    (settings.musicProvider === "youtube" ||
      settings.musicPlayerSource === "youtube" ||
      settings.musicProvider === "custom" ||
      settings.musicPlayerSource === "custom" ||
      isPackageMusicProvider(settings.musicProvider) ||
      isPackageMusicProvider(settings.musicPlayerSource));
  // Spotify restores playback tools from an empty array; other built-ins treat
  // an empty array as an explicit opt-out.
  if (
    agentType === "spotify" &&
    !usesNonSpotifyMusicSource &&
    (!Array.isArray(settings.enabledTools) || settings.enabledTools.length === 0)
  ) {
    settings = { ...settings, enabledTools: [...(DEFAULT_AGENT_TOOLS.spotify ?? [])] };
  } else if (
    agentType !== "spotify" &&
    BUILT_IN_AGENTS.some((agent) => agent.id === agentType) &&
    !Array.isArray(settings.enabledTools) &&
    (DEFAULT_AGENT_TOOLS[agentType]?.length ?? 0) > 0
  ) {
    settings = { ...settings, enabledTools: [...DEFAULT_AGENT_TOOLS[agentType]!] };
  }

  return settings;
}

export function musicAgentUsesSource(settings: Record<string, unknown>, source: "youtube" | "custom"): boolean {
  return settings.musicProvider === source || settings.musicPlayerSource === source;
}

function packageMusicPromptTemplate(settings: Record<string, unknown>): string | null {
  const rawProvider = settings.musicProvider ?? settings.musicPlayerSource;
  const provider = isPackageMusicProvider(rawProvider) ? rawProvider : musicProviderForPlayerSource(rawProvider);
  if (!isPackageMusicProvider(provider)) return null;
  const templates = Array.isArray(settings.promptTemplates) ? settings.promptTemplates : [];
  const option = templates.find(
    (entry) =>
      !!entry &&
      typeof entry === "object" &&
      (entry as { id?: unknown }).id === provider &&
      typeof (entry as { promptTemplate?: unknown }).promptTemplate === "string",
  );
  return option ? ((option as { promptTemplate: string }).promptTemplate ?? null) : null;
}

export function getAgentFallbackPrompt(agentType: string, settings: Record<string, unknown>): string {
  if (agentType === "spotify" && musicAgentUsesSource(settings, "youtube")) {
    return getDefaultAgentPrompt("youtube");
  }
  if (agentType === "spotify" && musicAgentUsesSource(settings, "custom")) {
    return getDefaultAgentPrompt("local-music");
  }
  if (agentType === "spotify") {
    const packageTemplate = packageMusicPromptTemplate(settings);
    if (packageTemplate) return packageTemplate;
  }
  return getDefaultAgentPrompt(agentType);
}

async function resolveAgentConnectionProvider(args: {
  connections: ConnectionsStore;
  agentProviderCache: Map<string | null, AgentProviderCacheEntry>;
  connectionId: string | null;
  fallbackProvider: BaseLLMProvider;
  fallbackModel: string;
  fallbackConnectionProvider?: string;
  fallbackDefaultParameters?: unknown;
  managedParameterDefinitions?: ManagedGenerationParameterDefinition[];
  fallbackCustomParameters: Record<string, unknown>;
  fallbackTemperature?: number;
  fallbackEnabledParameters?: GenerationParameterSendMap;
  fallbackSuppressModelParameters: boolean;
  fallbackMaxOutputTokens: number | null;
  fallbackMaxParallelJobs: number;
  fallbackEnableCaching: boolean;
  fallbackAnthropicExtendedCacheTtl: boolean;
  fallbackCachingAtDepth: number;
  fallbackConnection: FallbackConnection | null;
  chatConnectionMainFallback?: ChatConnectionMainFallback;
  chatConnectionName?: string;
  primaryConnectionId: string;
  onFallback?: GenerationFallbackNotifier;
  resolveBaseUrl(connection: { baseUrl: string | null; provider: string }): string;
}): Promise<AgentConnectionResolution> {
  const cached = args.agentProviderCache.get(args.connectionId);
  if (cached) return { entry: cached };

  if (!args.connectionId) {
    const main = args.chatConnectionMainFallback;
    const fallbackConnection = main ? main.connection : args.fallbackConnection;
    const provider = withConnectionFallbackProvider({
      primary: args.fallbackProvider,
      primaryConnectionId: args.primaryConnectionId,
      primaryConnectionName: main?.connectionName ?? args.chatConnectionName,
      fallbackConnection,
      fallbackBaseUrl: fallbackConnection ? args.resolveBaseUrl(fallbackConnection) : "",
      category: main ? "main" : "agents",
      onFallback: args.onFallback,
    });
    // Agents on the chat's connection read that connection's saved parameters like any agent connection; the
    // temperature and send switches the caller passes keep their existing precedence.
    const reasoningSource = args.fallbackConnectionProvider
      ? {
          provider: args.fallbackConnectionProvider,
          model: args.fallbackModel,
          defaultParameters: args.fallbackDefaultParameters,
          managedParameterDefinitions: args.managedParameterDefinitions,
        }
      : undefined;
    const chatConnectionParameters = reasoningSource && resolveAgentConnectionParameters(reasoningSource);
    const resolved = {
      provider,
      model: args.fallbackModel,
      customParameters: chatConnectionParameters?.customParameters ?? args.fallbackCustomParameters,
      temperature: args.fallbackTemperature,
      enabledParameters: args.fallbackEnabledParameters,
      suppressModelParameters: args.fallbackSuppressModelParameters,
      maxOutputTokens: args.fallbackMaxOutputTokens,
      maxParallelJobs: args.fallbackMaxParallelJobs,
      enableCaching: args.fallbackEnableCaching,
      anthropicExtendedCacheTtl: args.fallbackAnthropicExtendedCacheTtl,
      cachingAtDepth: args.fallbackCachingAtDepth,
      generation: chatConnectionParameters?.generation,
      reasoningSource,
    };
    args.agentProviderCache.set(args.connectionId, resolved);
    return { entry: resolved };
  }

  const agentConn = await args.connections.getWithKey(args.connectionId);
  if (!agentConn && (await args.connections.unavailableReason?.(args.connectionId))?.reason === "permission") {
    return { entry: null, waitsForPermission: true };
  }
  const unavailable = agentConnectionUnavailableReason(agentConn, args.resolveBaseUrl);
  if (unavailable) {
    return {
      entry: null,
      unavailableReason: AGENT_CONNECTION_UNAVAILABLE_TEXT[unavailable],
      connectionName: agentConn?.name,
    };
  }

  const model = typeof agentConn.model === "string" ? agentConn.model.trim() : "";
  const agentBaseUrl = args.resolveBaseUrl(agentConn);

  const primaryProvider = createLLMProvider(
    agentConn.provider,
    agentBaseUrl,
    agentConn.apiKey,
    agentConn.maxContext,
    agentConn.openrouterProvider,
    agentConn.maxTokensOverride,
    agentConn.claudeFastMode === "true",
    agentConn.treatAsLocalEndpoint === "true",
    agentConn.defaultParameters,
  );
  const reasoningSource = {
    provider: agentConn.provider,
    model,
    maxContext: agentConn.maxContext,
    maxTokensOverride: agentConn.maxTokensOverride,
    defaultParameters: agentConn.defaultParameters,
    managedParameterDefinitions: args.managedParameterDefinitions,
  };
  const connectionParameters = resolveAgentConnectionParameters(reasoningSource);
  const resolved = {
    provider: withConnectionFallbackProvider({
      primary: primaryProvider,
      primaryConnectionId: agentConn.id,
      primaryConnectionName: agentConn.name,
      fallbackConnection: args.fallbackConnection,
      fallbackBaseUrl: args.fallbackConnection ? args.resolveBaseUrl(args.fallbackConnection) : "",
      category: "agents",
      onFallback: args.onFallback,
    }),
    model,
    customParameters: connectionParameters.customParameters,
    temperature: connectionParameters.temperature,
    enabledParameters: connectionParameters.enabledParameters,
    generation: connectionParameters.generation,
    reasoningSource,
    suppressModelParameters: shouldSuppressUnknownModelParameters(agentConn.provider, model),
    maxOutputTokens: resolveKnownMaxOutputTokens(agentConn.provider, model),
    maxParallelJobs: Number(agentConn.maxParallelJobs) || 1,
    enableCaching: agentConn.enableCaching === "true",
    anthropicExtendedCacheTtl: agentConn.anthropicExtendedCacheTtl === "true",
    cachingAtDepth: Number(agentConn.cachingAtDepth) || 5,
  };
  args.agentProviderCache.set(args.connectionId, resolved);
  return { entry: resolved };
}

export async function resolveAgentPipelineAgents({
  connections,
  configuredAgents,
  chatId,
  chatEnableAgents,
  hasPerChatAgentList,
  perChatAgentSet,
  agentPromptTemplateSelections,
  chatProvider,
  chatConnectionId,
  chatModel,
  chatConnectionProvider,
  chatDefaultParameters,
  managedParameterDefinitions,
  chatCustomParameters,
  chatTemperature,
  chatEnabledParameters,
  chatSuppressModelParameters,
  chatMaxOutputTokens,
  chatMaxParallelJobs,
  chatEnableCaching,
  chatAnthropicExtendedCacheTtl,
  chatCachingAtDepth,
  activeMusicPlayerSource,
  chatMetadata,
  chatCharacterIds,
  chatConnectionMainFallback,
  chatConnectionName,
  onFallback,
  resolveBaseUrl,
}: ResolveAgentPipelineAgentsArgs): Promise<ResolvedAgentPipelineAgents> {
  const deletedBuiltInTypes = new Set(
    configuredAgents
      .filter((agent) => BUILT_IN_AGENTS.some((builtIn) => builtIn.id === agent.type))
      .filter((agent) => isAgentConfigDeleted(agent.settings))
      .map((agent) => agent.type as string),
  );
  const enabledConfigs = configuredAgents.filter(
    (agent) =>
      roomAgentAllowed(agent.type as string, parseAgentSettings(agent.settings)) &&
      !isAgentConfigDeleted(agent.settings) &&
      !isBuiltInAgentHostManaged(agent.type as string) &&
      !isBuiltInAgentRuntimeDisabled(agent.type as string) &&
      !isRetiredBuiltInAgentId(agent.type as string),
  );
  const resolvedAgents: ResolvedAgent[] = [];
  const agentProviderCache = new Map<string | null, AgentProviderCacheEntry>();
  // An agent may explicitly select the local sidecar even when the global
  // "use for trackers" switch is off. The provider starts it on demand.
  const localSidecarAvailableForTrackers = localModels.chat.getConfiguredModelRef() !== null;

  if (localSidecarAvailableForTrackers) {
    agentProviderCache.set(LOCAL_SIDECAR_CONNECTION_ID, {
      provider: getLocalSidecarProvider(),
      model: LOCAL_SIDECAR_MODEL,
      customParameters: {},
      temperature: localModels.chat.getConfig().temperature,
      enabledParameters: { temperature: true },
      suppressModelParameters: false,
      maxOutputTokens: null,
      maxParallelJobs: localModels.chatServer.getEffectiveParallelJobs(),
      enableCaching: false,
      anthropicExtendedCacheTtl: false,
      cachingAtDepth: 5,
    });
  }

  const agentConnectionWarnings: AgentConnectionWarning[] = [];
  const skippedLocalSidecarAgents: string[] = [];
  /** Agents this run routed to the utility slot, so the UI can say which model answered. */
  const utilitySidecarAgents: string[] = [];
  const defaultAgentConnectionAgents: string[] = [];
  const unavailableConnectionWarnings = new Map<
    string,
    { reason: string; connectionName?: string; agentNames: string[] }
  >();
  const addUnavailableConnectionWarning = (
    agentName: string,
    resolution: Pick<AgentConnectionResolution, "unavailableReason" | "connectionName">,
  ) => {
    const reason = resolution.unavailableReason ?? "the connection is unavailable";
    const key = `${resolution.connectionName ?? ""}:${reason}`;
    const existing = unavailableConnectionWarnings.get(key);
    if (existing) {
      existing.agentNames.push(agentName);
    } else {
      unavailableConnectionWarnings.set(key, {
        reason,
        connectionName: resolution.connectionName,
        agentNames: [agentName],
      });
    }
  };
  const defaultAgentConn = await connections.getDefaultForAgents();
  const fallbackAgentConn = await connections.getFallbackForAgents();
  const defaultAgentConnectionId = resolveAgentsDefaultConnectionId({
    useLocalSidecarAsAgentsDefault: localModels.chat.getConfig().useAsAgentsDefault,
    localSidecarAvailable: localSidecarAvailableForTrackers,
    rowDefaultConnectionId: defaultAgentConn?.id ?? null,
  });
  for (const cfg of enabledConfigs) {
    if (hasPerChatAgentList && !perChatAgentSet.has(cfg.type)) continue;

    const settings = resolveEffectiveAgentSettings({
      agentType: cfg.type as string,
      settings: cfg.settings,
      activeMusicPlayerSource,
      chatMetadata,
      chatCharacterIds,
    });
    let selectedPromptTemplate = resolveAgentPromptTemplate({
      promptTemplate: normalizeProseGuardianPromptTemplate(cfg.type as string, cfg.promptTemplate),
      fallbackPromptTemplate: getAgentFallbackPrompt(cfg.type as string, settings),
      settings,
      selectedPromptTemplateId: agentPromptTemplateSelections[cfg.type as string] ?? null,
    });
    const effectiveConnectionId = resolveAgentConnectionRequest({
      agentType: cfg.type as string,
      configuredConnectionId: cfg.connectionId as string | null,
      defaultAgentConnectionId,
      chatMetadata,
      localSidecarAvailable: localSidecarAvailableForTrackers,
    });

    // The utility slot outranks this skip: if it serves this agent it can answer even
    // though the main sidecar — the connection the agent asked for — is unavailable.
    if (effectiveConnectionId === "skip-local-sidecar" && !localModels.utility.servesAgent(cfg.type as string)) {
      skippedLocalSidecarAgents.push(cfg.name ?? cfg.type);
      logger.warn(
        "[generate] Skipping agent %s for chat %s because Local Model was requested but the sidecar is unavailable",
        cfg.type,
        chatId,
      );
      continue;
    }

    let resolvedProvider = await resolveAgentConnectionProvider({
      connections,
      agentProviderCache,
      connectionId: effectiveConnectionId,
      fallbackProvider: chatProvider,
      fallbackModel: chatModel,
      fallbackConnectionProvider: chatConnectionProvider,
      fallbackDefaultParameters: chatDefaultParameters,
      managedParameterDefinitions,
      fallbackCustomParameters: chatCustomParameters,
      fallbackTemperature: chatTemperature,
      fallbackEnabledParameters: chatEnabledParameters,
      fallbackSuppressModelParameters: chatSuppressModelParameters,
      fallbackMaxOutputTokens: chatMaxOutputTokens,
      fallbackMaxParallelJobs: chatMaxParallelJobs,
      fallbackEnableCaching: chatEnableCaching,
      fallbackAnthropicExtendedCacheTtl: chatAnthropicExtendedCacheTtl,
      fallbackCachingAtDepth: chatCachingAtDepth,
      fallbackConnection: fallbackAgentConn,
      chatConnectionMainFallback,
      chatConnectionName,
      primaryConnectionId: effectiveConnectionId ?? chatConnectionId,
      onFallback,
      resolveBaseUrl,
    });
    // The utility slot outranks the agent's configured connection; see
    // buildUtilitySidecarEntry for the rule. Returns null when it serves someone else.
    const utilityEntry = await buildUtilitySidecarEntry(cfg.type as string);
    if (utilityEntry) {
      utilitySidecarAgents.push(cfg.name ?? (cfg.type as string));
      resolvedProvider = { entry: { ...utilityEntry } };
    } else if (effectiveConnectionId === UTILITY_SIDECAR_CONNECTION_ID) {
      // Explicitly chosen but not serving: warn rather than quietly answer with a
      // different model that needs a different prompt.
      resolvedProvider = { entry: null, unavailableReason: "the local model slot is not serving this agent" };
    }
    if (!resolvedProvider.entry) {
      if (resolvedProvider.waitsForPermission) continue;
      addUnavailableConnectionWarning(cfg.name ?? cfg.type, resolvedProvider);
      logger.warn(
        "[generate] Skipping agent %s for chat %s because its connection is unavailable: %s",
        cfg.type,
        chatId,
        resolvedProvider.unavailableReason ?? "unknown reason",
      );
      continue;
    }

    // Not when the utility slot took the run: warning about billing a paid default
    // connection that was never called is worse than saying nothing.
    if (
      defaultAgentConn &&
      effectiveConnectionId === defaultAgentConn.id &&
      !localModels.utility.servesAgent(cfg.type as string)
    ) {
      defaultAgentConnectionAgents.push(cfg.name ?? cfg.type);
    }

    resolvedAgents.push({
      id: cfg.id,
      type: cfg.type,
      name: cfg.name,
      isCustomAgent: !BUILT_IN_AGENTS.some((agent) => agent.id === cfg.type),
      phase: normalizeAgentPhaseValue(cfg.phase),
      promptTemplate: selectedPromptTemplate,
      // The connection that actually answered, not the one configured — otherwise a
      // run served by the utility slot still reports a paid connection.
      connectionId: utilityEntry ? utilityEntry.connectionId : effectiveConnectionId,
      settings,
      provider: resolvedProvider.entry.provider,
      model: resolvedProvider.entry.model,
      customParameters: resolvedProvider.entry.customParameters,
      temperature: resolvedProvider.entry.temperature,
      ...resolveIllustratorChatReasoning(cfg.type, resolvedProvider.entry, chatMetadata?.chatParameters),
      suppressModelParameters: resolvedProvider.entry.suppressModelParameters,
      maxOutputTokens: resolvedProvider.entry.maxOutputTokens,
      maxParallelJobs: resolvedProvider.entry.maxParallelJobs,
      enableCaching: resolvedProvider.entry.enableCaching,
      anthropicExtendedCacheTtl: resolvedProvider.entry.anthropicExtendedCacheTtl,
      cachingAtDepth: resolvedProvider.entry.cachingAtDepth,
    });
  }

  const resolvedTypes = new Set(resolvedAgents.map((agent) => agent.type));
  const builtInFallbacks =
    chatEnableAgents && hasPerChatAgentList
      ? BUILT_IN_AGENTS.filter((agent) => {
          if (resolvedTypes.has(agent.id)) return false;
          if (deletedBuiltInTypes.has(agent.id)) return false;
          if (isBuiltInAgentHostManaged(agent.id)) return false;
          if (isBuiltInAgentRuntimeDisabled(agent.id)) return false;
          return perChatAgentSet.has(agent.id);
        })
      : [];

  for (const builtIn of builtInFallbacks) {
    if (!roomAgentAllowed(builtIn.id)) continue;
    const builtInConnectionId = resolveAgentConnectionRequest({
      agentType: builtIn.id,
      configuredConnectionId: null,
      defaultAgentConnectionId,
      chatMetadata,
      localSidecarAvailable: localSidecarAvailableForTrackers,
    });

    if (builtInConnectionId === "skip-local-sidecar" && !localModels.utility.servesAgent(builtIn.id)) {
      skippedLocalSidecarAgents.push(builtIn.name);
      logger.warn(
        "[generate] Skipping built-in agent %s for chat %s because Local Model was requested but the sidecar is unavailable",
        builtIn.id,
        chatId,
      );
      continue;
    }

    let builtInConnection = await resolveAgentConnectionProvider({
      connections,
      agentProviderCache,
      connectionId: builtInConnectionId,
      fallbackProvider: chatProvider,
      fallbackModel: chatModel,
      fallbackConnectionProvider: chatConnectionProvider,
      fallbackDefaultParameters: chatDefaultParameters,
      managedParameterDefinitions,
      fallbackCustomParameters: chatCustomParameters,
      fallbackTemperature: chatTemperature,
      fallbackEnabledParameters: chatEnabledParameters,
      fallbackSuppressModelParameters: chatSuppressModelParameters,
      fallbackMaxOutputTokens: chatMaxOutputTokens,
      fallbackMaxParallelJobs: chatMaxParallelJobs,
      fallbackEnableCaching: chatEnableCaching,
      fallbackAnthropicExtendedCacheTtl: chatAnthropicExtendedCacheTtl,
      fallbackCachingAtDepth: chatCachingAtDepth,
      fallbackConnection: fallbackAgentConn,
      chatConnectionMainFallback,
      chatConnectionName,
      primaryConnectionId: builtInConnectionId ?? chatConnectionId,
      onFallback,
      resolveBaseUrl,
    });
    const builtInUtilityEntry = await buildUtilitySidecarEntry(builtIn.id);
    if (builtInUtilityEntry) {
      utilitySidecarAgents.push(builtIn.name);
      builtInConnection = { entry: { ...builtInUtilityEntry } };
    } else if (builtInConnectionId === UTILITY_SIDECAR_CONNECTION_ID) {
      builtInConnection = { entry: null, unavailableReason: "the local model slot is not serving this agent" };
    }
    if (!builtInConnection.entry) {
      if (builtInConnection.waitsForPermission) continue;
      addUnavailableConnectionWarning(builtIn.name, builtInConnection);
      logger.warn(
        "[generate] Skipping built-in agent %s for chat %s because its connection is unavailable: %s",
        builtIn.id,
        chatId,
        builtInConnection.unavailableReason ?? "unknown reason",
      );
      continue;
    }
    if (defaultAgentConn && builtInConnectionId === defaultAgentConn.id && !localModels.utility.servesAgent(builtIn.id))
      defaultAgentConnectionAgents.push(builtIn.name);
    const builtInSettings = resolveEffectiveAgentSettings({
      agentType: builtIn.id,
      settings: undefined,
      activeMusicPlayerSource,
      chatMetadata,
      chatCharacterIds,
    });
    let selectedPromptTemplate = resolveAgentPromptTemplate({
      promptTemplate: "",
      fallbackPromptTemplate: getAgentFallbackPrompt(builtIn.id, builtInSettings),
      settings: builtInSettings,
      selectedPromptTemplateId: agentPromptTemplateSelections[builtIn.id] ?? null,
    });
    resolvedAgents.push({
      id: `builtin:${builtIn.id}`,
      type: builtIn.id,
      name: builtIn.name,
      isCustomAgent: false,
      phase: normalizeAgentPhaseValue(builtIn.phase),
      promptTemplate: selectedPromptTemplate,
      connectionId: builtInUtilityEntry ? builtInUtilityEntry.connectionId : builtInConnectionId,
      settings: builtInSettings,
      provider: builtInConnection.entry.provider,
      model: builtInConnection.entry.model,
      customParameters: builtInConnection.entry.customParameters,
      temperature: builtInConnection.entry.temperature,
      ...resolveIllustratorChatReasoning(builtIn.id, builtInConnection.entry, chatMetadata?.chatParameters),
      suppressModelParameters: builtInConnection.entry.suppressModelParameters,
      maxOutputTokens: builtInConnection.entry.maxOutputTokens,
      maxParallelJobs: builtInConnection.entry.maxParallelJobs,
      enableCaching: builtInConnection.entry.enableCaching,
      anthropicExtendedCacheTtl: builtInConnection.entry.anthropicExtendedCacheTtl,
      cachingAtDepth: builtInConnection.entry.cachingAtDepth,
    });
  }

  // Smart group response selection is hidden runtime infrastructure now. It uses
  // the main generation provider directly instead of resolving a public agent.

  if (skippedLocalSidecarAgents.length > 0) {
    agentConnectionWarnings.push(buildLocalSidecarUnavailableWarning(skippedLocalSidecarAgents));
  }

  for (const warning of unavailableConnectionWarnings.values()) {
    agentConnectionWarnings.push(buildAgentConnectionUnavailableWarning(warning));
  }

  // A saved row is a paid-by-default risk; the built-in model and a local server bill nothing, so they never warn.
  if (defaultAgentConn && defaultAgentConnectionMayBill(defaultAgentConn) && defaultAgentConnectionAgents.length > 0) {
    agentConnectionWarnings.push(
      buildDefaultAgentConnectionWarning({
        agentNames: defaultAgentConnectionAgents,
        connectionId: defaultAgentConn.id,
        connectionName: defaultAgentConn.name,
        model: String(defaultAgentConn.model ?? "").trim(),
      }),
    );
  }

  logger.info(
    "[generate] Resolved %d agents for chat %s (enableAgents=%s, perChatList=%s, activeIds=[%s]): %s",
    resolvedAgents.length,
    chatId,
    chatEnableAgents,
    hasPerChatAgentList,
    Array.from(perChatAgentSet).join(","),
    resolvedAgents.map((agent) => `${agent.type}(${agent.phase})`).join(", "),
  );

  if (utilitySidecarAgents.length > 0) {
    // Recorded because the slot silently outranks the configured connection; without
    // this a run that went somewhere unexpected leaves no trace of where.
    logger.info("[generate] Utility model slot answered for: %s", utilitySidecarAgents.join(", "));
  }

  return {
    enabledConfigs,
    resolvedAgents,
    agentConnectionWarnings,
  };
}
