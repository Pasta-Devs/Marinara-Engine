// Retry Agents (#10605): which agents a retry runs, on which connection and prompt format, and the checks on what
// each may write.
import { allowsDefaultChatModel } from "../../llm/local-context-limit.js";
import { applyChatModelOverride, readChatModelOverride } from "../connection-resolution.js";
import { logger } from "../../../lib/logger.js";
import {
  BUILT_IN_AGENTS,
  getCustomAgentResultCapability,
  customAgentHasCapability,
  parseLorebookWriterOrder,
  isAgentAvailableInChatMode,
  isAgentConfigDeleted,
  isExternallyImportedAgent,
  isBuiltInAgentRuntimeDisabled,
  isBuiltInAgentHostManaged,
  isRetiredBuiltInAgentId,
  normalizeAgentPhaseValue,
  normalizeAgentPromptTemplateSelectionMap,
  resolveAgentPromptTemplate,
  findKnownModel,
  shouldSuppressUnknownModelParameters,
  type AgentContext,
  type SourceMessageRef,
  type AgentResult,
  type APIProvider,
  type ChatMode,
  type WrapFormat,
  type ManagedGenerationParameterDefinition,
  type WardrobeSpriteLink,
  type PersonaWardrobeChoices,
  type MusicPlayerSource,
} from "@marinara-engine/shared";
import {
  resolveAgentConnectionParameters,
  resolveIllustratorChatReasoning,
  type AgentReasoningOptions,
} from "../agent-generation-parameters.js";
import type { ResolvedAgent } from "../../agents/agent-pipeline.js";
import type { BaseLLMProvider } from "../../llm/base-provider.js";
import { getLocalSidecarProvider, LOCAL_SIDECAR_MODEL } from "../../llm/local-sidecar.js";
import { createLLMProvider } from "../../llm/provider-registry.js";
import { withConnectionFallbackProvider } from "../../llm/connection-fallback-provider.js";
import { localModels } from "../../sidecar/local-models.js";
import { buildUtilitySidecarEntry } from "../../utility-sidecar/utility-sidecar.provider.js";
import { UTILITY_SIDECAR_CONNECTION_ID } from "@marinara-engine/shared";
import { createAgentsStorage } from "../../storage/agents.storage.js";
import { createConnectionsStorage } from "../../storage/connections.storage.js";
import { createPromptsStorage } from "../../storage/prompts.storage.js";
import {
  isMemoryRecallVectorizerAvailable,
  resolveMemoryRecallEmbeddingSource,
} from "../../memory-recall-embedding.js";
import { warmLorebookEntryEmbeddings } from "../../lorebook/embeddings.js";
import type { GenerationFallbackNotifier } from "../fallback-notification.js";
import type { LorebookEntry } from "@marinara-engine/shared";
import { parseExtra, parseJsonField, resolveBaseUrl } from "../../../routes/generate/generate-route-utils.js";
import { getLorebookNamingScheme } from "../../../routes/generate/lorebook-keeper-utils.js";
import {
  buildLorebookWriteApprovalProposal,
  isAgentWriteApprovalEnvelope,
  stampLorebookWriteApprovalSource,
} from "../../../routes/generate/agent-write-approval.js";
import { filterGameInternalAgentIds } from "../../lorebook/game-lorebook-scope.js";
import { buildGenerationPromptPresetCandidates } from "../../../routes/generate/prompt-preset-selection.js";
import {
  buildAgentConnectionUnavailableWarning,
  buildDefaultAgentConnectionWarning,
  defaultAgentConnectionMayBill,
  buildLocalSidecarUnavailableWarning,
  isLocalSidecarConnectionId,
  type AgentConnectionWarning,
} from "../../../routes/generate/agent-connection-guards.js";
import { normalizeProseGuardianPromptTemplate } from "../prose-guardian-settings.js";
import { resolveCustomWritableLorebookIds } from "../agent-prompt-runtime.js";
import {
  getAgentFallbackPrompt,
  AGENT_CONNECTION_WAITS_TEXT,
  resolveAgentConnectionRequest,
  resolveAgentsDefaultConnectionId,
  resolveEffectiveAgentSettings,
} from "../agent-resolution.js";
import { readPersonaFields } from "@marinara-engine/shared";
import { pickFromRandomPool } from "../../connections/random-pool.js";
import { parseJsonRecord } from "../../../utils/large-json.js";

export const personaFieldsOrNull = <T extends Parameters<typeof readPersonaFields>[0]>(row: T | null) =>
  row ? readPersonaFields(row) : null;

export type PersonaContext = {
  // Persona-store ID only. A character-backed user identity keeps this null so
  // persona lookups, lorebooks, and persona galleries stay correct. [PR #5583]
  personaId: string | null;
  // ID of the active user identity regardless of source (persona or character).
  identityId: string | null;
  identitySource: "persona" | "character" | null;
  personaName: string;
  personaDescription: string;
  personaFields: {
    example?: string;
    phoneticName?: string;
    personality?: string;
    scenario?: string;
    backstory?: string;
    appearance?: string;
    publicFace?: string;
    outfit?: string;
    currentWardrobe?: string;
    wardrobeTriggers?: string;
  };
  /** Image-prompt appearance override (#7053); empty when the user has none. */
  imageAppearanceOverride: string;
  /** Negative image tags (#10009); empty when the user has none. */
  imageNegativeTags: string;
  /** The worn outfit's segment inside the image tags, labelled for the prompt writer only (#10061). */
  wardrobeOutfitTags?: { name: string; tags: string } | null;
  /** The sprite folder the worn Form or Outfit links (#10076); the Expression Engine picks from it first, only from it for a Form. */
  wardrobeSpriteLink?: WardrobeSpriteLink | null;
  /** Every sprite folder the wardrobe links, worn or not (#10095): unworn ones stay out of a plain roll. */
  wardrobeSpriteFolderIds?: string[];
  /** The outfits and Forms Persona Stats may change (#10465). */
  wardrobeChoices?: PersonaWardrobeChoices | null;
  /** Other names (`nameAliases`) of the user identity. */
  nameAliases?: string[];
  personaAvatarPath?: string | null;
  personaStats: any;
  /** The persona card's tracker custom fields (#11940). */
  customFields?: NonNullable<AgentContext["persona"]>["customFields"];
  rpgStats: any;
};

export type ResolvedRetryAgent = {
  cfg: any;
  resolved: ResolvedAgent;
  agentProvider: any;
  agentModel: string;
};

export type RetryLorebookEffectStatus = "applied" | "pending_approval" | "failed";

export const isBuiltInAgentType = (agentType: string) => BUILT_IN_AGENTS.some((agent) => agent.id === agentType);

/** The chat's memory-recall embedding source, the way the retry context resolves it; unavailable on any failure. */
async function resolveRetryLorebookEmbedding(
  db: Parameters<typeof resolveMemoryRecallEmbeddingSource>[0],
  chat: { connectionId?: unknown },
  chatMeta: Record<string, unknown>,
): Promise<{ available: boolean; source: Awaited<ReturnType<typeof resolveMemoryRecallEmbeddingSource>> | null }> {
  try {
    const connectionId = typeof chat.connectionId === "string" ? chat.connectionId : null;
    const source = await resolveMemoryRecallEmbeddingSource(db, { chatMetadata: chatMeta, connectionId });
    const available =
      source !== null || (await isMemoryRecallVectorizerAvailable(db, { chatMetadata: chatMeta, connectionId }));
    return { available, source };
  } catch (err) {
    logger.warn(err, "[retry-agents] Could not resolve the embedding source for updated lorebook entries");
    return { available: false, source: null };
  }
}

/**
 * Embeds an updated lorebook entry again (storage clears its embedding with its old content), so semantic recall keeps
 * finding it. The embedding source is resolved on the first updated entry only: most retries update none.
 */
export function createRetryLorebookReembedder(
  db: Parameters<typeof resolveMemoryRecallEmbeddingSource>[0],
  chat: { connectionId?: unknown },
  chatMeta: Record<string, unknown>,
  signal: AbortSignal | undefined,
): (entry: LorebookEntry) => Promise<void> {
  let embedding: ReturnType<typeof resolveRetryLorebookEmbedding> | null = null;
  return async (entry) => {
    embedding ??= resolveRetryLorebookEmbedding(db, chat, chatMeta);
    const resolved = await embedding;
    if (!resolved.available) return;
    await warmLorebookEntryEmbeddings(db, [entry], { embeddingSource: resolved.source, signal });
  };
}

export function findRetryResultAgent(result: AgentResult, agents: ResolvedRetryAgent[]): ResolvedAgent | null {
  return (
    agents.find((entry) => entry.resolved.id === result.agentId || entry.resolved.type === result.agentType)
      ?.resolved ?? null
  );
}

export function customAgentCanApplyRetryResult(
  result: AgentResult,
  agents: ResolvedRetryAgent[],
  capability: Parameters<typeof customAgentHasCapability>[1],
): boolean {
  if (isBuiltInAgentType(result.agentType)) return true;
  const agent = findRetryResultAgent(result, agents);
  return agent ? customAgentHasCapability(agent.settings, capability) : false;
}

export function customAgentCanEmitRetryResult(result: AgentResult, agents: ResolvedRetryAgent[]): boolean {
  if (isBuiltInAgentType(result.agentType)) return true;
  if (result.type === "lorebook_update") {
    return (
      customAgentCanApplyRetryResult(result, agents, "edit_lorebooks") ||
      customAgentCanApplyRetryResult(result, agents, "create_lorebooks")
    );
  }
  const capability = getCustomAgentResultCapability(result.type);
  return capability ? customAgentCanApplyRetryResult(result, agents, capability) : true;
}

function hasAgentJsonParseError(result: AgentResult): boolean {
  return (
    result.success &&
    !!result.data &&
    typeof result.data === "object" &&
    (result.data as { parseError?: unknown }).parseError === true
  );
}

export function markInvalidJsonAgentResult(result: AgentResult): AgentResult {
  if (!hasAgentJsonParseError(result)) return result;
  return {
    ...result,
    success: false,
    error: `Agent returned invalid JSON instead of the requested ${result.type} format. Check this agent's model/connection settings and try again.`,
  };
}

export function markRetryLorebookResultForApproval(args: {
  result: AgentResult;
  chatId: string;
  chatName: string | null | undefined;
  agentContext: AgentContext;
  resolvedAgents: ResolvedRetryAgent[];
  sourceMessageRefs: SourceMessageRef[];
}): AgentResult {
  const { result, chatId, chatName, agentContext, resolvedAgents } = args;
  if (result.type === "lorebook_update" && isAgentWriteApprovalEnvelope(result.data)) {
    return { ...result, data: stampLorebookWriteApprovalSource(result.data, result.agentId, args.sourceMessageRefs) };
  }
  if (
    !result.success ||
    result.type !== "lorebook_update" ||
    !result.data ||
    typeof result.data !== "object" ||
    isAgentWriteApprovalEnvelope(result.data)
  ) {
    return result;
  }
  const data = result.data as Record<string, unknown>;
  const updates = Array.isArray(data.updates)
    ? data.updates.filter((update): update is Record<string, unknown> => {
        return !!update && typeof update === "object" && !Array.isArray(update);
      })
    : [];
  if (updates.length === 0) return result;

  const entry = resolvedAgents.find(
    (candidate) => candidate.resolved.id === result.agentId || candidate.resolved.type === result.agentType,
  );
  const resultAgent = entry?.resolved;
  const isBuiltInLorebookAgent = isBuiltInAgentType(result.agentType);
  const customCanEditLorebooks =
    isBuiltInLorebookAgent || (resultAgent ? customAgentHasCapability(resultAgent.settings, "edit_lorebooks") : false);
  const customCanCreateLorebooks =
    isBuiltInLorebookAgent ||
    (resultAgent ? customAgentHasCapability(resultAgent.settings, "create_lorebooks") : false);
  if (!customCanEditLorebooks && !customCanCreateLorebooks) return result;

  const customWritableLorebookIds =
    !isBuiltInLorebookAgent && resultAgent
      ? resolveCustomWritableLorebookIds(resultAgent.settings)
      : agentContext.writableLorebookIds;
  const writableLorebookIds = customCanEditLorebooks ? customWritableLorebookIds : null;
  const preferredTargetLorebookId =
    !isBuiltInLorebookAgent && resultAgent
      ? (writableLorebookIds?.[0] ?? null)
      : typeof agentContext.memory._lorebookKeeperTargetLorebookId === "string"
        ? (agentContext.memory._lorebookKeeperTargetLorebookId as string)
        : null;
  if (!customCanCreateLorebooks && !preferredTargetLorebookId && !writableLorebookIds?.length) return result;

  const writableLorebookIdSet = writableLorebookIds ? new Set(writableLorebookIds) : null;
  const writableLorebooks = Array.isArray(agentContext.memory._writableLorebooks)
    ? (agentContext.memory._writableLorebooks as Array<{ id: string; name: string }>).filter(
        (book) => !writableLorebookIdSet || writableLorebookIdSet.has(book.id),
      )
    : undefined;
  const existingEntries = Array.isArray(agentContext.memory._existingLorebookEntries)
    ? (agentContext.memory._existingLorebookEntries as Array<{ name?: string | null; content?: string | null }>)
    : undefined;
  return {
    ...result,
    data: {
      ...data,
      requiresApproval: true,
      approval: buildLorebookWriteApprovalProposal({
        chatId,
        agentType: result.agentType,
        agentName: entry?.cfg?.name ?? entry?.resolved.name ?? result.agentType,
        updates,
        preferredTargetLorebookId,
        writableLorebookIds,
        allowTargetRouting: !isBuiltInLorebookAgent || agentContext.memory._lorebookKeeperTargetIsExplicit !== true,
        writableLorebooks,
        writerOrder:
          resultAgent?.isCustomAgent === true
            ? parseLorebookWriterOrder(resultAgent.settings.newLorebookEntryOrder)
            : undefined,
        lorebookNamingScheme: getLorebookNamingScheme(resultAgent?.settings),
        worldName: agentContext.characters[0]?.world ?? chatName,
        existingEntries,
        sourceAgentId: result.agentId,
        sourceMessageRefs: args.sourceMessageRefs,
      }),
    },
  };
}

type ResolvedRetryAgents = {
  conn: any;
  enabledConfigs: any[];
  resolvedAgents: ResolvedRetryAgent[];
  warnings: AgentConnectionWarning[];
};

export function parseJsonIfString<T>(value: T | string): T {
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

function normalizeWrapFormat(value: unknown): WrapFormat {
  return value === "markdown" || value === "none" || value === "xml" ? value : "xml";
}

export function isChatAgentsEnabled(chatMeta: Record<string, unknown>): boolean {
  if (chatMeta.enableAgents === true || chatMeta.enableAgents === "true") return true;
  if (chatMeta.enableAgents === false || chatMeta.enableAgents === "false") return false;
  return Array.isArray(chatMeta.activeAgentIds)
    ? chatMeta.activeAgentIds.some((id) => typeof id === "string" && id.trim().length > 0)
    : false;
}

function normalizeRetryAgentTypeId(agentType: string): string {
  return agentType === "youtube" ? "spotify" : agentType;
}

export function resolveActiveRetryAgentTypes(chatMode: ChatMode, chatMeta: Record<string, unknown>): Set<string> {
  if (!isChatAgentsEnabled(chatMeta)) return new Set();
  const activeAgentIds = Array.isArray(chatMeta.activeAgentIds)
    ? chatMeta.activeAgentIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
    : [];
  const normalizedActiveIds = activeAgentIds.map((agentType) => normalizeRetryAgentTypeId(agentType.trim()));
  return new Set(
    filterGameInternalAgentIds(chatMode, normalizedActiveIds).filter((agentType) =>
      isAgentAvailableInChatMode(chatMode, agentType),
    ),
  );
}

export async function resolveRetryAgentWrapFormat(args: {
  chat: any;
  chatMode: ChatMode;
  conn: any | null;
  presets: ReturnType<typeof createPromptsStorage>;
}): Promise<WrapFormat> {
  if (args.chatMode === "conversation" || args.chatMode === "game") {
    return "xml";
  }

  const candidates = buildGenerationPromptPresetCandidates({
    chatMode: args.chatMode,
    chatPromptPresetId: args.chat.promptPresetId,
    connectionPromptPresetId: args.conn?.promptPresetId,
  });
  for (const candidate of candidates) {
    const preset = await args.presets.getById(candidate.id);
    if (preset) return normalizeWrapFormat(preset.wrapFormat);
  }
  return "xml";
}

/** Exported for the agent-connection-parameters regression. */
export async function resolveRetryAgents(args: {
  agentTypes: string[];
  manualIllustration?: boolean;
  chat: any;
  conns: ReturnType<typeof createConnectionsStorage>;
  agentsStore: ReturnType<typeof createAgentsStorage>;
  agentPromptTemplateIds?: unknown;
  activeMusicPlayerSource?: MusicPlayerSource | null;
  allowExternalAgentImports: boolean;
  managedParameterDefinitions?: ManagedGenerationParameterDefinition[];
  onFallback?: GenerationFallbackNotifier;
}): Promise<ResolvedRetryAgents> {
  const { agentTypes, chat, conns, agentsStore, agentPromptTemplateIds, activeMusicPlayerSource, onFallback } = args;
  const chatMode = ((chat as { mode?: ChatMode }).mode ?? "conversation") as ChatMode;
  const chatMeta = parseExtra((chat as { metadata?: unknown }).metadata);
  const chatCharacterIds = parseJsonField<string[]>((chat as { characterIds?: unknown }).characterIds, []);
  const agentPromptTemplateSelections = {
    ...normalizeAgentPromptTemplateSelectionMap(chatMeta.agentPromptTemplateIds),
    ...normalizeAgentPromptTemplateSelectionMap(agentPromptTemplateIds),
  };
  const activeAgentTypeSet = resolveActiveRetryAgentTypes(chatMode, chatMeta);
  // A one-shot Gallery/slash request does not opt the chat into automatic agent runs.
  if (
    args.manualIllustration &&
    chatMode === "roleplay" &&
    BUILT_IN_AGENTS.some((agent) => agent.id === "illustrator")
  ) {
    activeAgentTypeSet.add("illustrator");
  }
  const normalizedAgentTypes = agentTypes.map(normalizeRetryAgentTypeId);
  const agentTypeSet = new Set(
    filterGameInternalAgentIds(chatMode, normalizedAgentTypes)
      .filter((agentType) => isAgentAvailableInChatMode(chatMode, agentType))
      .filter((agentType) => activeAgentTypeSet.has(agentType)),
  );
  const allConfigs = await agentsStore.list();
  const skippedImportedConfigs = args.allowExternalAgentImports
    ? []
    : allConfigs.filter((config) => isExternallyImportedAgent(config.type, config.settings));
  if (skippedImportedConfigs.length > 0) {
    logger.debug(
      "[agents] Retry skipped %d externally imported Agent configurations because custom imports are disabled",
      skippedImportedConfigs.length,
    );
  }
  const configs = allConfigs.filter(
    (config) => args.allowExternalAgentImports || !isExternallyImportedAgent(config.type, config.settings),
  );
  const deletedBuiltInTypes = new Set(
    configs
      .filter((config: any) => BUILT_IN_AGENTS.some((agent) => agent.id === config.type))
      .filter((config: any) => isAgentConfigDeleted(config.settings))
      .map((config: any) => config.type as string),
  );
  for (const agentType of deletedBuiltInTypes) {
    agentTypeSet.delete(agentType);
  }
  const enabledConfigs = configs.filter(
    (config: any) =>
      !isAgentConfigDeleted(config.settings) &&
      !isBuiltInAgentRuntimeDisabled(config.type) &&
      !isBuiltInAgentHostManaged(config.type) &&
      !isRetiredBuiltInAgentId(config.type) &&
      agentTypeSet.has(config.type),
  );
  const resolvedTypeSet = new Set(enabledConfigs.map((config: any) => config.type));
  const builtInFallbackConfigs = BUILT_IN_AGENTS.filter(
    (agent) =>
      agentTypeSet.has(agent.id) &&
      !resolvedTypeSet.has(agent.id) &&
      !isBuiltInAgentRuntimeDisabled(agent.id) &&
      !isBuiltInAgentHostManaged(agent.id) &&
      !isRetiredBuiltInAgentId(agent.id),
  );

  const setupConfig = parseJsonRecord(chatMeta.gameSetupConfig);
  const gameSceneConnectionId =
    typeof chatMeta.gameSceneConnectionId === "string" ? chatMeta.gameSceneConnectionId.trim() : "";
  const setupSceneConnectionId =
    typeof setupConfig.sceneConnectionId === "string" ? setupConfig.sceneConnectionId.trim() : "";
  const defaultAgentConn = await conns.getDefaultForAgents();
  const fallbackAgentConn = await conns.getFallbackForAgents();
  const wrapRetryAgentProvider = (primary: BaseLLMProvider, primaryConnectionId: string) =>
    withConnectionFallbackProvider({
      primary,
      primaryConnectionId,
      fallbackConnection: fallbackAgentConn,
      fallbackBaseUrl: fallbackAgentConn ? resolveBaseUrl(fallbackAgentConn) : "",
      category: "agents",
      onFallback,
    });
  type RetryAgentConnectionResolution = {
    entry:
      | (AgentReasoningOptions & {
          connectionId: string | null;
          provider: any;
          model: string;
          customParameters: Record<string, unknown>;
          temperature?: number;
          suppressModelParameters: boolean;
          maxOutputTokens: number | null;
          maxParallelJobs: number;
          enableCaching: boolean;
          anthropicExtendedCacheTtl: boolean;
          cachingAtDepth: number;
        })
      | null;
    unavailableReason?: string;
    connectionName?: string;
  };
  let connForPromptDefaults: any | null = null;
  const resolveStoredRetryConnection = (
    connectionId: string | null,
    storedConn: any,
  ): RetryAgentConnectionResolution => {
    const model = typeof storedConn.model === "string" ? storedConn.model.trim() : "";
    if (!model && !allowsDefaultChatModel(storedConn)) {
      return { entry: null, unavailableReason: "no model is selected", connectionName: storedConn.name };
    }

    const baseUrl = resolveBaseUrl(storedConn);
    if (!baseUrl) {
      return {
        entry: null,
        unavailableReason: "the Base URL is empty or cannot be resolved",
        connectionName: storedConn.name,
      };
    }

    const knownModel = findKnownModel(storedConn.provider as APIProvider, model);
    // Start with the connection defaults (#7131). Illustrator applies the chat's reasoning after selecting a connection.
    const reasoningSource = {
      provider: storedConn.provider,
      model,
      maxContext: storedConn.maxContext,
      maxTokensOverride: storedConn.maxTokensOverride,
      defaultParameters: storedConn.defaultParameters,
      managedParameterDefinitions: args.managedParameterDefinitions,
    };
    const connectionParameters = resolveAgentConnectionParameters(reasoningSource);
    connForPromptDefaults ??= storedConn;
    const primaryProvider = createLLMProvider(
      storedConn.provider,
      baseUrl,
      storedConn.apiKey,
      storedConn.maxContext,
      storedConn.openrouterProvider,
      storedConn.maxTokensOverride,
      storedConn.claudeFastMode === "true",
      storedConn.treatAsLocalEndpoint === "true",
      storedConn.defaultParameters,
    );
    return {
      entry: {
        connectionId,
        provider: wrapRetryAgentProvider(primaryProvider, connectionId ?? storedConn.id),
        model,
        customParameters: connectionParameters.customParameters,
        temperature: connectionParameters.temperature,
        enabledParameters: connectionParameters.enabledParameters,
        generation: connectionParameters.generation,
        reasoningSource,
        suppressModelParameters: shouldSuppressUnknownModelParameters(storedConn.provider, model),
        maxOutputTokens: knownModel?.maxOutput && knownModel.maxOutput > 0 ? Math.floor(knownModel.maxOutput) : null,
        maxParallelJobs: Number(storedConn.maxParallelJobs) || 1,
        enableCaching: storedConn.enableCaching === "true",
        anthropicExtendedCacheTtl: storedConn.anthropicExtendedCacheTtl === "true",
        cachingAtDepth: Number(storedConn.cachingAtDepth) || 5,
      },
    };
  };
  const resolveFallbackRetryConnection = async (): Promise<RetryAgentConnectionResolution> => {
    let connId =
      typeof chat.connectionId === "string" && chat.connectionId.trim()
        ? chat.connectionId.trim()
        : gameSceneConnectionId ||
          setupSceneConnectionId ||
          defaultAgentConn?.id ||
          (await conns.getDefault())?.id ||
          null;

    if (!connId) {
      return {
        entry: null,
        unavailableReason: "no chat, game scene, or default agent connection is configured",
      };
    }

    if (connId === "random") {
      const pool = await conns.listRandomPool();
      if (!pool.length) {
        return {
          entry: null,
          unavailableReason: "no connections are marked for the random pool",
        };
      }
      const picked = pickFromRandomPool(pool);
      connId = picked.id;
    }

    const fallbackConn = await conns.getWithKey(connId);
    if (!fallbackConn) {
      return { entry: null, unavailableReason: "the configured fallback connection was deleted" };
    }

    // Agents on the chat's own Model use the chat's catalog pick, as in generation.
    return resolveStoredRetryConnection(
      null,
      connId === chat.connectionId ? applyChatModelOverride(fallbackConn, readChatModelOverride(chat)) : fallbackConn,
    );
  };
  const fallbackConnection = await resolveFallbackRetryConnection();
  const retryAgentConnectionCache = new Map<string, RetryAgentConnectionResolution>();
  const resolvedAgents: ResolvedRetryAgent[] = [];
  const skippedLocalSidecarAgents: string[] = [];
  const defaultAgentConnectionAgents: string[] = [];
  /** Agents this run routed to the utility slot, so the UI can say which model answered. */
  const utilitySidecarAgents: string[] = [];
  // Explicit per-agent sidecar selection is valid independently of the global
  // tracker default; the provider starts the configured model on demand.
  const localSidecarAvailableForTrackers = localModels.chat.getConfiguredModelRef() !== null;
  // Mirrors resolveAgentPipelineAgents: retries must honor the same agents
  // default as first runs, or a retried agent silently changes backend (#5539).
  const defaultAgentConnectionId = resolveAgentsDefaultConnectionId({
    useLocalSidecarAsAgentsDefault: localModels.chat.getConfig().useAsAgentsDefault,
    localSidecarAvailable: localSidecarAvailableForTrackers,
    rowDefaultConnectionId: (defaultAgentConn?.id as string | undefined) ?? null,
  });
  const unavailableConnectionWarnings = new Map<
    string,
    { reason: string; connectionName?: string; agentNames: string[] }
  >();
  const addUnavailableConnectionWarning = (
    agentName: string,
    resolution: { unavailableReason?: string; connectionName?: string },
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
  const resolveRetryAgentConnection = async (connectionId: string | null): Promise<RetryAgentConnectionResolution> => {
    if (!connectionId) {
      return fallbackConnection;
    }

    const cachedConnection = retryAgentConnectionCache.get(connectionId);
    if (cachedConnection) return cachedConnection;

    let resolution: RetryAgentConnectionResolution;
    if (isLocalSidecarConnectionId(connectionId) && localSidecarAvailableForTrackers) {
      const primaryProvider = getLocalSidecarProvider();
      resolution = {
        entry: {
          connectionId,
          provider: wrapRetryAgentProvider(primaryProvider, connectionId),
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
        },
      };
    } else {
      const agentConn = await conns.getWithKey(connectionId);
      resolution = agentConn
        ? resolveStoredRetryConnection(connectionId, agentConn)
        : {
            entry: null,
            unavailableReason:
              (await conns.unavailableReason(connectionId))?.reason === "permission"
                ? AGENT_CONNECTION_WAITS_TEXT
                : "the configured connection was deleted",
          };
    }

    retryAgentConnectionCache.set(connectionId, resolution);
    return resolution;
  };
  /**
   * The utility slot outranks the agent's configured connection.
   *
   * When an agent has a purpose-trained model installed in the utility slot and that slot is
   * answering, the run goes there. When the slot is off, missing, or serving a different agent,
   * this returns the resolution untouched.
   *
   * It never mutates the main sidecar's config or provider.
   */
  const applyUtilitySidecarOverride = async (
    agentType: string,
    resolution: RetryAgentConnectionResolution,
    requestedConnectionId?: string | null,
  ): Promise<RetryAgentConnectionResolution> => {
    const utilityEntry = await buildUtilitySidecarEntry(agentType);
    if (!utilityEntry) {
      // An operator who explicitly picked the local model must not be silently answered
      // by a different one: the two need different prompts, and the wrong pairing looks
      // like a broken model rather than a wrong setting.
      if (requestedConnectionId === UTILITY_SIDECAR_CONNECTION_ID) {
        return {
          entry: null,
          unavailableReason: "the local model slot is not serving this agent",
        };
      }
      return resolution;
    }
    utilitySidecarAgents.push(agentType);
    return {
      entry: {
        ...utilityEntry,
        provider: wrapRetryAgentProvider(utilityEntry.provider, utilityEntry.connectionId),
      },
    };
  };

  const defaultAgentConnection = defaultAgentConn
    ? await resolveRetryAgentConnection(defaultAgentConn.id as string)
    : null;

  for (const cfg of enabledConfigs) {
    const effectiveConnectionId = resolveAgentConnectionRequest({
      agentType: cfg.type as string,
      configuredConnectionId: cfg.connectionId as string | null,
      defaultAgentConnectionId,
      chatMetadata: chatMeta,
      localSidecarAvailable: localSidecarAvailableForTrackers,
    });

    // The utility slot outranks this skip: if it serves this agent it can answer even
    // though the main sidecar — the connection the agent asked for — is unavailable.
    if (effectiveConnectionId === "skip-local-sidecar" && !localModels.utility.servesAgent(cfg.type as string)) {
      skippedLocalSidecarAgents.push(cfg.name ?? cfg.type);
      logger.warn(
        "[retry-agents] Skipping agent %s because Local Model was requested but the sidecar is unavailable",
        cfg.type,
      );
      continue;
    }

    const agentConnection = await applyUtilitySidecarOverride(
      cfg.type as string,
      await resolveRetryAgentConnection(effectiveConnectionId),
      effectiveConnectionId,
    );
    if (!agentConnection.entry) {
      addUnavailableConnectionWarning(cfg.name ?? cfg.type, agentConnection);
      logger.warn(
        "[retry-agents] Skipping agent %s because its connection is unavailable: %s",
        cfg.type,
        agentConnection.unavailableReason ?? "unknown reason",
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

    const settings = resolveEffectiveAgentSettings({
      agentType: cfg.type as string,
      settings: cfg.settings,
      activeMusicPlayerSource,
      chatMetadata: chatMeta,
      chatCharacterIds,
    });
    const selectedPromptTemplate = resolveAgentPromptTemplate({
      promptTemplate: normalizeProseGuardianPromptTemplate(cfg.type as string, cfg.promptTemplate),
      fallbackPromptTemplate: getAgentFallbackPrompt(cfg.type as string, settings),
      settings,
      selectedPromptTemplateId: agentPromptTemplateSelections[cfg.type as string] ?? null,
    });

    resolvedAgents.push({
      cfg,
      resolved: {
        id: cfg.id,
        type: cfg.type,
        name: cfg.name,
        isCustomAgent: !BUILT_IN_AGENTS.some((agent) => agent.id === cfg.type),
        phase: normalizeAgentPhaseValue(cfg.phase),
        promptTemplate: selectedPromptTemplate,
        // The connection that actually answered; the override may have replaced it.
        connectionId: agentConnection.entry.connectionId ?? effectiveConnectionId,
        settings,
        customParameters: agentConnection.entry.customParameters,
        temperature: agentConnection.entry.temperature,
        ...resolveIllustratorChatReasoning(cfg.type, agentConnection.entry, chatMeta.chatParameters),
        suppressModelParameters: agentConnection.entry.suppressModelParameters,
        maxOutputTokens: agentConnection.entry.maxOutputTokens,
        enableCaching: agentConnection.entry.enableCaching,
        anthropicExtendedCacheTtl: agentConnection.entry.anthropicExtendedCacheTtl,
        cachingAtDepth: agentConnection.entry.cachingAtDepth,
        provider: agentConnection.entry.provider,
        model: agentConnection.entry.model,
        maxParallelJobs: agentConnection.entry.maxParallelJobs,
      },
      agentProvider: agentConnection.entry.provider,
      agentModel: agentConnection.entry.model,
    });
  }

  if (utilitySidecarAgents.length > 0) {
    // Recorded because the slot silently outranks the configured connection; without
    // this a run that went somewhere unexpected leaves no trace of where.
    logger.info("[retry-agents] Utility model slot answered for: %s", utilitySidecarAgents.join(", "));
  }

  const warnings: AgentConnectionWarning[] = [];

  for (const builtIn of builtInFallbackConfigs) {
    const builtInConnectionId = resolveAgentConnectionRequest({
      agentType: builtIn.id,
      configuredConnectionId: null,
      defaultAgentConnectionId,
      chatMetadata: chatMeta,
      localSidecarAvailable: localSidecarAvailableForTrackers,
    });

    if (builtInConnectionId === "skip-local-sidecar" && !localModels.utility.servesAgent(builtIn.id)) {
      skippedLocalSidecarAgents.push(builtIn.name);
      logger.warn(
        "[retry-agents] Skipping built-in agent %s because Local Model was requested but the sidecar is unavailable",
        builtIn.id,
      );
      continue;
    }

    const builtInConnection = await applyUtilitySidecarOverride(
      builtIn.id,
      (defaultAgentConn && builtInConnectionId === defaultAgentConn.id
        ? defaultAgentConnection
        : await resolveRetryAgentConnection(builtInConnectionId)) ?? { entry: null },
      builtInConnectionId,
    );
    if (!builtInConnection?.entry) {
      addUnavailableConnectionWarning(builtIn.name, builtInConnection ?? {});
      logger.warn(
        "[retry-agents] Skipping built-in agent %s because its connection is unavailable: %s",
        builtIn.id,
        builtInConnection?.unavailableReason ?? "unknown reason",
      );
      continue;
    }
    if (defaultAgentConn && builtInConnectionId === defaultAgentConn.id && !localModels.utility.servesAgent(builtIn.id))
      defaultAgentConnectionAgents.push(builtIn.name);

    const settings = resolveEffectiveAgentSettings({
      agentType: builtIn.id,
      settings: undefined,
      activeMusicPlayerSource,
      chatMetadata: chatMeta,
      chatCharacterIds,
    });
    const selectedPromptTemplate = resolveAgentPromptTemplate({
      promptTemplate: "",
      fallbackPromptTemplate: getAgentFallbackPrompt(builtIn.id, settings),
      settings,
      selectedPromptTemplateId: agentPromptTemplateSelections[builtIn.id] ?? null,
    });

    resolvedAgents.push({
      cfg: { id: `builtin:${builtIn.id}`, type: builtIn.id, name: builtIn.name } as any,
      resolved: {
        id: `builtin:${builtIn.id}`,
        type: builtIn.id,
        name: builtIn.name,
        isCustomAgent: false,
        phase: normalizeAgentPhaseValue(builtIn.phase),
        promptTemplate: selectedPromptTemplate,
        connectionId: builtInConnection.entry.connectionId,
        settings,
        customParameters: builtInConnection.entry.customParameters,
        temperature: builtInConnection.entry.temperature,
        ...resolveIllustratorChatReasoning(builtIn.id, builtInConnection.entry, chatMeta.chatParameters),
        suppressModelParameters: builtInConnection.entry.suppressModelParameters,
        maxOutputTokens: builtInConnection.entry.maxOutputTokens,
        enableCaching: builtInConnection.entry.enableCaching,
        anthropicExtendedCacheTtl: builtInConnection.entry.anthropicExtendedCacheTtl,
        cachingAtDepth: builtInConnection.entry.cachingAtDepth,
        provider: builtInConnection.entry.provider,
        model: builtInConnection.entry.model,
        maxParallelJobs: builtInConnection.entry.maxParallelJobs,
      },
      agentProvider: builtInConnection.entry.provider,
      agentModel: builtInConnection.entry.model,
    });
  }

  for (const warning of unavailableConnectionWarnings.values()) {
    warnings.push(buildAgentConnectionUnavailableWarning(warning));
  }

  if (skippedLocalSidecarAgents.length > 0) {
    warnings.push(buildLocalSidecarUnavailableWarning(skippedLocalSidecarAgents));
  }

  // A saved row is a paid-by-default risk; the built-in model and a local server bill nothing, so they never warn.
  if (defaultAgentConn && defaultAgentConnectionMayBill(defaultAgentConn) && defaultAgentConnectionAgents.length > 0) {
    warnings.push(
      buildDefaultAgentConnectionWarning({
        agentNames: defaultAgentConnectionAgents,
        connectionId: defaultAgentConn.id,
        connectionName: defaultAgentConn.name,
        model: String(defaultAgentConn.model ?? "").trim(),
      }),
    );
  }

  return { conn: connForPromptDefaults, enabledConfigs, resolvedAgents, warnings };
}
