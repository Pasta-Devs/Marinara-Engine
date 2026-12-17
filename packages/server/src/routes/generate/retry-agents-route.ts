import { errorMessageWithCause } from "../../utils/error-cause.js";
import { allowsDefaultChatModel } from "../../services/llm/local-context-limit.js";
import { applyChatModelOverride, readChatModelOverride } from "../../services/generation/connection-resolution.js";
import { resolveImagePromptWriterInstructions } from "../../services/generation/image-prompt-instructions.js";
import { configuredPersonaPools } from "../../services/agents/persona-stat-bars.js";
import { normalizePromptTimeZone, resolveConversationTimeZone } from "../../services/conversation/timezone.js";
import type { FastifyInstance } from "fastify";
import type { ConversationPresenceSkips } from "./conversation-presence-runtime.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import {
  activeWardrobeReferenceImages,
  BUILT_IN_AGENTS,
  findImageStyleProfile,
  DEFAULT_AGENT_TOOLS,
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
  resolveMacros,
  resolveGameSetupArtStylePrompt,
  resolveAgentPromptTemplate,
  findKnownModel,
  shouldSuppressUnknownModelParameters,
  type AgentCallDebugEvent,
  type AgentContext,
  type SourceMessageRef,
  type AgentResult,
  type APIProvider,
  type ChatMode,
  type WrapFormat,
  type ManagedGenerationParameterDefinition,
  CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY,
  activeWardrobeOutfitTags,
  activeWardrobeSpriteLink,
  wardrobeLinkedSpriteFolderIds,
  wardrobeOutfitChoices,
  TRACKER_WARDROBE_DESCRIPTION_MAX,
  type WardrobeSpriteLink,
  type PersonaWardrobeChoices,
  activeWardrobeOutfitText,
  buildChatImageGenerationRecord,
  parseManagedGenerationParameterDefinitions,
  removeCopiedPromptGuidance,
  normalizeMusicPlayerSource,
  musicPackageSourceId,
  isPackageMusicProvider,
  isBuiltInMusicPlayerSource,
  type MusicPlayerSource,
} from "@marinara-engine/shared";
import {
  resolveAgentConnectionParameters,
  resolveIllustratorChatReasoning,
  type AgentReasoningOptions,
} from "../../services/generation/agent-generation-parameters.js";
import { listCharacterSprites } from "../../services/game/sprite.service.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import {
  AGENT_PHASE_MAX_CONCURRENT_GROUPS,
  getAgentBatchLane,
  normalizeAgentMaxParallelJobs,
  settleAgentJobsWithConcurrencyLimit,
  shouldUseToolsDuringAgentExecution,
  type ResolvedAgent,
} from "../../services/agents/agent-pipeline.js";
import {
  buildAgentPromptMacroContext,
  effectiveAgentPromptTemplate,
  executeAgent,
  executeAgentBatch,
  normalizeAgentContextSize,
  normalizeAuthorNotesDepth,
  resolveAgentResultType,
} from "../../services/agents/agent-executor.js";
import { DECISION_SETTINGS_KEYS, resolveDecisionBackend } from "../../services/decision/decision-default.js";
import {
  answerAgentTemplateDecisions,
  latestTurnDecisionId,
  replyDecisionTurnId,
} from "../../services/decision/prompt-decisions.js";
import type { DecisionMessage } from "../../services/generation/agent-activation-questions.js";
import { createAppSettingsStorage } from "../../services/storage/app-settings.storage.js";
import { createAgentConcurrencyLimiter } from "../../services/agents/agent-concurrency.js";
import type { BaseLLMProvider } from "../../services/llm/base-provider.js";
import { getLocalSidecarProvider, LOCAL_SIDECAR_MODEL } from "../../services/llm/local-sidecar.js";
import { createLLMProvider } from "../../services/llm/provider-registry.js";
import { withConnectionFallbackProvider } from "../../services/llm/connection-fallback-provider.js";
import { localModels } from "../../services/sidecar/local-models.js";
import { buildUtilitySidecarEntry } from "../../services/utility-sidecar/utility-sidecar.provider.js";
import {
  DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY,
  normalizeNameAliases,
  parseDecisionPromptQuestionLimit,
  readImageAppearanceOverride,
  readImageNegativeTags,
  UTILITY_SIDECAR_CONNECTION_ID,
} from "@marinara-engine/shared";
import { buildSpotifyDjConstraints } from "../../services/spotify/spotify-dj-constraints.js";
import { fingerprintChatSummary } from "../../services/prompt/chat-summary-fingerprint.js";
import {
  buildPromptMacroContext,
  normalizeChatMacroVariables,
  resolveCharacterMacroData,
  resolvePromptIdleDuration,
  resolvePromptMessageMacros,
} from "../../services/prompt/index.js";
import { cardPromptText } from "../../services/prompt/card-text.js";
import { getAssetManifest } from "../../services/game/asset-manifest.service.js";
import { readBackgroundMeta } from "../../services/background-library-meta.js";
import { createAgentsStorage } from "../../services/storage/agents.storage.js";
import { loadPriorBeholderState } from "../../services/agents/beholder-state.js";
import { getCustomAgentImportPolicy } from "../../services/agents/custom-agent-import-policy.service.js";
import { createCharactersStorage } from "../../services/storage/characters.storage.js";
import { personaPromptFields, resolveChatUserIdentity } from "../../services/chat-user-identity.js";
import { createChatsStorage } from "../../services/storage/chats.storage.js";
import { createConnectionsStorage } from "../../services/storage/connections.storage.js";
import {
  animateGalleryImage,
  generateRoleplayClip,
  roleplayVideoFirstFrame,
} from "../../services/video/chat-video-generation.js";
import { attachVideoToMessage, buildChatVideoAttachment } from "../../services/video/chat-video-messages.js";
import {
  createRoleplayClipTools,
  resolveIllustratorVideoOffer,
} from "../../services/video/roleplay-illustrator-clips.js";
import type {
  IllustratorChatCharacterReference,
  IllustratorPersonaReference,
} from "../../services/image/illustrator-references.js";
import { createCharacterGalleryStorage } from "../../services/storage/character-gallery.storage.js";
import {
  backgroundAgentGalleryOwners,
  backgroundAgentHandleFor,
  backgroundAgentStoredValues,
  buildBackgroundAgentCandidates,
  loadGalleryBackgroundAgentCandidates,
  resolveBackgroundAgentChoice,
  type BackgroundAgentCandidate,
} from "../../services/generation/background-agent-candidates.js";
import { addPictureDescribedBackgrounds } from "../../services/generation/background-picture-ranking.js";
import { createPersonaGalleryStorage } from "../../services/storage/persona-gallery.storage.js";
import { createPromptsStorage } from "../../services/storage/prompts.storage.js";
import { findLastUserMessageIdBefore } from "../../services/generation/message-history.js";
import {
  storyScenesOf,
  textRewriteChangesEngineText,
  textRewriteDropsProtectedMarkup,
} from "../../services/generation/text-rewrite-safety.js";
import {
  resolveConnectionImageDefaults,
  resolveConnectionImageQuality,
} from "../../services/image/image-generation-defaults.js";
import { injectMemoryRecallContext } from "../../services/generation/memory-recall-context.js";
import { buildCommittedTrackerSections } from "../../services/generation/committed-tracker-context.js";
import {
  loadCharacterTrackerFieldsOff,
  loadPersonaStatsFieldSettings,
  omitPersonaStatsFieldsFromAgentContext,
  omitCharacterTrackerFieldsFromAgentContext,
  resolveLivePromptPools,
} from "../../services/agents/agent-tracker-context.js";
import {
  buildDirectorSecretPlotAgent,
  buildSecretPlotStateFromMemory,
} from "../../services/generation/director-secret-plot-runtime.js";
import {
  appendTrackerLorebookBatchContextKey,
  applyTrackerLorebookContextPolicy,
  getTrackerAgentTypes,
} from "../../services/generation/tracker-agent-context.js";
import {
  isMemoryRecallVectorizerAvailable,
  resolveMemoryRecallEmbeddingSource,
} from "../../services/memory-recall-embedding.js";
import { warmLorebookEntryEmbeddings } from "../../services/lorebook/embeddings.js";
import {
  loadImageGenerationUserSettings,
  resolveIllustratorImageSize,
} from "../../services/image/image-generation-settings.js";
import { compileImagePrompt } from "../../services/image/image-prompt-compiler.js";
import {
  resolveSpatialLocationReferenceImage,
  SPATIAL_LOCATION_REFERENCE_PROMPT_LINE,
} from "../../services/image/spatial-location-reference.js";
import {
  assembleReferencePictures,
  referenceRoleOf,
  lorebookPictures,
  recordedReferenceIds,
  referencePictureRoom,
} from "../../services/image/reference-budget.js";
import { persistGeneratedImageToEntityGalleries } from "../../services/image/generated-image-entity-gallery.js";
import { describeDrawnBy, describeReviewReferences } from "../../services/image/review-references.js";
import { resolveImageConnectionFallback } from "../../services/generation/media-connection-fallback.js";
import { readLorebookReferenceImages } from "../../services/generation/lorebook-image-prompt.js";
import type { GenerationFallbackNotifier } from "../../services/generation/fallback-notification.js";
import { createReplyFallbackNotifier } from "./fallback-notification.js";
import { mediaProviderLanesEnabled } from "../../services/image/image-generation-queue.js";
import { generateIllustratorImageVariants } from "../../services/image/illustrator-image-variants.js";
import {
  createPendingGalleryImages,
  generatedGalleryPictureDataUrl,
} from "../../services/image/gallery-image-generation.js";
import {
  WRITER_REFERENCE_MEMORY_KEY,
  collectWriterReferencePictures,
  imageConnectionTakesEntryPictures,
  imageModelGetsReferencePictures,
  readWriterReferenceNames,
  writerVisionKey,
  type WriterReferencePayload,
} from "../../services/image/writer-reference-pictures.js";
import {
  generateCheckedPicture,
  normalizePictureCheckMode,
  parsePictureCheckLines,
  resolvePictureDecisionBackend,
  type PictureCheckLine,
} from "../../services/decision/picture-decisions.js";
import {
  buildIllustratorAppearanceAppendix,
  IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY,
  IMAGE_NEGATIVE_TAGS_MEMORY_KEY,
  personaEntityId,
  readCharacterPrompts,
  readIllustratorImageAppearanceOverride,
  resolveNovelAiCharacterPromptLimit,
  supportsNovelAiCharacterPrompts,
} from "../../services/image/character-prompts.js";
import { resolveImagePromptReviewSize } from "../../services/image/image-prompt-review.js";
import {
  parseIllustratorPromptReviewOverride,
  resolveIllustratorPromptSubmission,
  type IllustratorPromptReviewOverride,
} from "../../services/image/illustrator-prompt-review.js";
import { createGameStateStorage } from "../../services/storage/game-state.storage.js";
import { normalizeCharacterRpgStats } from "../../services/generation/character-prompt-context.js";
import { createLorebooksStorage } from "../../services/storage/lorebooks.storage.js";
import { normalizeGenerationReplay } from "./generation-replay.js";
import { createAgentLorebookTriggerResolver } from "../../services/generation/agent-lorebook-triggers.js";
import {
  normalizeStoredLorebookGenerationTriggers,
  resolveLorebookGenerationTriggers,
  resolveLorebookTokenBudget,
} from "../../services/generation/lorebook-generation-runtime.js";
import {
  BACKGROUND_CHOICE_NOTE_KEY,
  LOCATION_BACKGROUND_PIN_SHOWN_KEY,
  backgroundTimeOfDay,
  type Lorebook,
  type LorebookEntry,
} from "@marinara-engine/shared";
import {
  illustratorTimeVersionsEnabled,
  illustratorWeatherVersionsEnabled,
} from "../../services/generation/illustrator-background-generation.js";
import {
  loadGalleryBackgroundPins,
  locationBackgroundPinsApply,
  pinnedSceneBackground,
} from "../../services/generation/location-background-pins.js";
import type { GameStateForScanning } from "../../services/lorebook/keyword-scanner.js";
import { filterRelevantLorebooks } from "../../services/lorebook/index.js";
import {
  inlineProviderScanContent,
  storedContentForTextlessScanEntries,
} from "../../services/lorebook/lorebook-scan-compaction.js";
import { createCustomToolsStorage } from "../../services/storage/custom-tools.storage.js";
import {
  agentCurrentLocationFromProjection,
  formatOwnerSpatialBreadcrumb,
  projectGameSnapshotLocation,
  resolveOwnerSpatialProjection,
} from "../../services/spatial-context/projection.js";
import {
  collectLatestTrackerCharacterHistory,
  isMessageHiddenFromAI,
  parseExtra,
  parseGameStateRow,
  parseJsonField,
  resolveActiveCharacterIds,
  resolveCharacterNameMap,
  resolveGroupGenerationMode,
  resolveBaseUrl,
  resolveRoleplayChatSummaryForPrompt,
  resolveVisibleGameStateAnchor,
  resolveKnowledgeSourceLorebookIds,
} from "./generate-route-utils.js";
import { shouldAttachSummariesToAgents } from "../../services/generation/roleplay-summary-retrieval.js";
import { roleplayAgentsSeeWhispers, roleplayAgentText } from "../../services/generation/roleplay-commands.js";
import {
  buildHistoricalLorebookKeeperContext,
  CUSTOM_LOREBOOK_BACKFILL_CURSOR_KEY,
  customAgentUsesLorebookBackfill,
  customAgentUsesLorebookReadBehind,
  customLorebookReadBehindRunKey,
  getCustomLorebookBackfillChunk,
  getCustomLorebookBackfillSettings,
  getCustomLorebookReadBehindMessages,
  getLorebookKeeperBackfillTargets,
  getLorebookNamingScheme,
  getLorebookKeeperSettings,
  loadLorebookKeeperExistingEntries,
  persistLorebookKeeperUpdates,
  resolveLorebookKeeperTarget,
  tryClaimCustomLorebookReadBehindRun,
} from "./lorebook-keeper-utils.js";
import {
  agentWriteApprovalRequired,
  buildLorebookWriteApprovalProposal,
  isAgentWriteApprovalEnvelope,
  stampLorebookWriteApprovalSource,
} from "./agent-write-approval.js";
import {
  filterGameInternalAgentIds,
  resolveLorebookScopeExclusions,
} from "../../services/lorebook/game-lorebook-scope.js";
import { isDebugAgentsEnabled, LOREBOOK_BACKFILL_MAX_TOOL_ROUNDS } from "../../config/runtime-config.js";
import {
  finalizeCapabilityAgentResults,
  prepareCapabilityAgentContexts,
} from "../../services/capability-packages/capability-agent-runtime.service.js";
import { isSseReplyWritable, sendSseEvent, startSseKeepalive, startSseReply } from "./sse.js";
import { buildGenerationPromptPresetCandidates } from "./prompt-preset-selection.js";
import {
  buildAgentConnectionUnavailableWarning,
  buildDefaultAgentConnectionWarning,
  defaultAgentConnectionMayBill,
  buildLocalSidecarUnavailableWarning,
  isLocalSidecarConnectionId,
  type AgentConnectionWarning,
} from "./agent-connection-guards.js";
import {
  buildAvailableSpriteCharacter,
  completeRequiredSpriteExpressionEntries,
  normalizeRequiredSpriteExpressionIds,
  playerTurnAwaitsExpression,
  normalizeSpriteDisplayModes,
  validateSpriteExpressionEntries,
} from "./expression-agent-utils.js";
import {
  buildIllustratorPromptSources,
  suppressesReferencePromptLine,
  mergeIllustratorNegativePrompt,
  illustratorPromptTemplateOwnsComposition,
  resolveIllustratorCharacterReferences,
} from "./illustrator-references.js";
import {
  explicitlyRequestsTextRewrite,
  isBuiltInTextRewriteAgentType,
  mergePairedBuiltInRewriteAgents,
  normalizeProseGuardianPromptTemplate,
  sharesBuiltInRewriteRequest,
} from "../../services/generation/prose-guardian-settings.js";
import {
  forceImageGenerationScopeError,
  needsForcedSnapshotFallback,
  resolveCustomAgentStyleProfileId,
} from "../../services/generation/custom-agent-image-settings.js";
import {
  generateIllustratorSceneBackground,
  illustratorBackgroundGenerationEnabled,
  illustratorRequestedBackground,
  illustratorTrackerLocationChanged,
  parseIllustratorBackgroundPlan,
  previewIllustratorSceneBackground,
  resolveIllustratorImageConnectionId,
  illustratorAttachesCardAppearance,
  illustratorCaptionMemory,
  resolveIllustratorCharacterPromptInstruction,
  resolveIllustratorPromptStyle,
} from "../../services/generation/illustrator-background-generation.js";
import {
  runManualIllustratorRequest,
  withManualIllustratorCast,
  readManualIllustratorPickedCast,
  resolveManualIllustratorCastNames,
  withManualIllustratorCastRequest,
  writeManualIllustratorPromptPlan,
} from "../../services/generation/illustrator-manual-prompt-generation.js";
import {
  isExclusiveIllustratorRetryTarget,
  parseIllustratorRetryTargets,
  shouldRetryIllustratorTarget,
  type IllustratorRetryTarget,
} from "../../services/generation/illustrator-retry-targets.js";
import { normalizeContextInjections } from "./agent-normalizers.js";
import { resolveCustomWritableLorebookIds } from "../../services/generation/agent-prompt-runtime.js";
import {
  getAgentFallbackPrompt,
  musicAgentUsesSource,
  resolveAgentConnectionRequest,
  resolveAgentsDefaultConnectionId,
  resolveEffectiveAgentSettings,
} from "../../services/generation/agent-resolution.js";
import { resolveAgentGenerationTools } from "../../services/generation/tool-resolution-runtime.js";
import {
  generateTrackerPortrait,
  trackerPortraitRewriteOption,
  trackerPortraitStyleProfileId,
} from "../../services/image/tracker-portrait.js";
import type { GameNpc } from "@marinara-engine/shared";
import {
  applyAgentResultEffect,
  personaWardrobeOwner,
  type BackgroundEffectTarget,
  type LorebookEffectTarget,
  type SpriteEffectTarget,
  type TrackerEffectTarget,
} from "../../services/generation/agent-result-effects/index.js";
import {
  buildRetryAgentPersona,
  resolveIdentityCharacterScopes,
} from "../../services/generation/identity-context-runtime.js";
import {
  readSpotifyPlaybackTrackUri,
  readSpotifyStringField,
  readSpotifyTrackUris,
  type SpotifyRuntimeAgent,
} from "../../services/generation/spotify-agent-runtime.js";
import { readPersonaFields } from "@marinara-engine/shared";
import { pickFromRandomPool } from "../../services/connections/random-pool.js";
import { parseJsonRecord } from "../../utils/large-json.js";

/** A persona card row read as its fields (null when missing). */
const personaFieldsOrNull = <T extends Parameters<typeof readPersonaFields>[0]>(row: T | null) =>
  row ? readPersonaFields(row) : null;

type PersonaContext = {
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
  rpgStats: any;
};

type ResolvedRetryAgent = {
  cfg: any;
  resolved: ResolvedAgent;
  agentProvider: any;
  agentModel: string;
};

type RetryLorebookEffectStatus = "applied" | "pending_approval" | "failed";

const isBuiltInAgentType = (agentType: string) => BUILT_IN_AGENTS.some((agent) => agent.id === agentType);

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
function createRetryLorebookReembedder(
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

function findRetryResultAgent(result: AgentResult, agents: ResolvedRetryAgent[]): ResolvedAgent | null {
  return (
    agents.find((entry) => entry.resolved.id === result.agentId || entry.resolved.type === result.agentType)
      ?.resolved ?? null
  );
}

function customAgentCanApplyRetryResult(
  result: AgentResult,
  agents: ResolvedRetryAgent[],
  capability: Parameters<typeof customAgentHasCapability>[1],
): boolean {
  if (isBuiltInAgentType(result.agentType)) return true;
  const agent = findRetryResultAgent(result, agents);
  return agent ? customAgentHasCapability(agent.settings, capability) : false;
}

function customAgentCanEmitRetryResult(result: AgentResult, agents: ResolvedRetryAgent[]): boolean {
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

function markInvalidJsonAgentResult(result: AgentResult): AgentResult {
  if (!hasAgentJsonParseError(result)) return result;
  return {
    ...result,
    success: false,
    error: `Agent returned invalid JSON instead of the requested ${result.type} format. Check this agent's model/connection settings and try again.`,
  };
}

function markRetryLorebookResultForApproval(args: {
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

function parseJsonIfString<T>(value: T | string): T {
  return (typeof value === "string" ? JSON.parse(value) : value) as T;
}

function normalizeWrapFormat(value: unknown): WrapFormat {
  return value === "markdown" || value === "none" || value === "xml" ? value : "xml";
}

function isChatAgentsEnabled(chatMeta: Record<string, unknown>): boolean {
  if (chatMeta.enableAgents === true || chatMeta.enableAgents === "true") return true;
  if (chatMeta.enableAgents === false || chatMeta.enableAgents === "false") return false;
  return Array.isArray(chatMeta.activeAgentIds)
    ? chatMeta.activeAgentIds.some((id) => typeof id === "string" && id.trim().length > 0)
    : false;
}

function normalizeRetryAgentTypeId(agentType: string): string {
  return agentType === "youtube" ? "spotify" : agentType;
}

function resolveActiveRetryAgentTypes(chatMode: ChatMode, chatMeta: Record<string, unknown>): Set<string> {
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

async function resolveRetryAgentWrapFormat(args: {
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

function getGameImageStylePrompt(chat: any, chatMeta: Record<string, unknown>): string {
  if (((chat as any).mode ?? "conversation") !== "game") return "";
  const setupConfig = parseJsonRecord(chatMeta.gameSetupConfig);
  return resolveGameSetupArtStylePrompt(setupConfig);
}

async function resolveManualIllustratorStyleInstruction(args: {
  app: FastifyInstance;
  chatMode: unknown;
  chatMeta: Record<string, unknown>;
  conns: ReturnType<typeof createConnectionsStorage>;
  illustratorAgent: ResolvedAgent;
}): Promise<string> {
  return (
    await resolveIllustratorPromptStyle({
      db: args.app.db,
      connections: args.conns,
      illustratorAgent: args.illustratorAgent,
      chatMode: args.chatMode,
      chatMetadata: args.chatMeta,
    })
  ).styleInstruction;
}

async function executeManualIllustratorPromptRequest(args: {
  app: FastifyInstance;
  chat: any;
  chatMeta: Record<string, unknown>;
  conns: ReturnType<typeof createConnectionsStorage>;
  illustratorEntry: ResolvedRetryAgent;
  agentContext: AgentContext;
  debugMode: boolean;
  /** Scene guidance typed after /illustrate template=…, depicted by the selected Prompt Mode's writer. */
  request?: string;
  /** The people /illustrate characters="…" picked: the picture's cast, as for [illustrate: characters="…"]. */
  characterNames?: string[];
  writerReferences: RetryWriterReferences;
}): Promise<AgentResult> {
  const startedAt = Date.now();
  try {
    const cachedStyleInstruction = args.agentContext.memory._illustratorImageStyleInstruction;
    const styleInstruction =
      typeof cachedStyleInstruction === "string"
        ? cachedStyleInstruction
        : await resolveManualIllustratorStyleInstruction({
            app: args.app,
            chatMode: args.chat.mode,
            chatMeta: args.chatMeta,
            conns: args.conns,
            illustratorAgent: args.illustratorEntry.resolved,
          });
    const imageConnectionId = resolveIllustratorImageConnectionId(
      args.chat.mode,
      args.chatMeta,
      args.illustratorEntry.resolved.settings.imageConnectionId,
    );
    let imageConnection = imageConnectionId ? await args.conns.getById(imageConnectionId).catch(() => null) : null;
    imageConnection ??= await args.conns.getDefaultForImageGeneration().catch(() => null);
    const writerReferences = await args.writerReferences(args.illustratorEntry, imageConnection);
    // Caption rules and appearance reference come from the retry setup's memory, as in the generate route.
    return await runManualIllustratorRequest({
      illustratorAgent: args.illustratorEntry.resolved,
      context: writerReferences
        ? {
            ...args.agentContext,
            memory: { ...args.agentContext.memory, [WRITER_REFERENCE_MEMORY_KEY]: writerReferences },
          }
        : args.agentContext,
      styleInstruction,
      imagePromptInstructions: resolveImagePromptWriterInstructions(imageConnection) ?? undefined,
      request: args.request,
      // Pictures and clips / Clips only: the planner may ask for a clip, as the Illustrator agent can.
      videoOffer:
        args.agentContext.memory._generatedVideos && typeof args.agentContext.memory._generatedVideos === "object"
          ? (args.agentContext.memory._generatedVideos as Parameters<
              typeof writeManualIllustratorPromptPlan
            >[0]["videoOffer"])
          : null,
      signal: args.agentContext.signal,
      debugLog: (message, ...values) => logDebugOverride(args.debugMode || isDebugAgentsEnabled(), message, ...values),
      // The writer already followed the style profile, so the image step doesn't append its text again.
      data: {
        _styleProfileInstructionApplied: true,
        ...(args.characterNames?.length
          ? {
              characters: resolveManualIllustratorCastNames(args.agentContext, args.characterNames),
              pickedCharacters: args.characterNames,
            }
          : {}),
      },
    });
  } catch (error) {
    return {
      agentId: args.illustratorEntry.resolved.id,
      agentType: "illustrator",
      type: "image_prompt",
      data: null,
      tokensUsed: 0,
      durationMs: Date.now() - startedAt,
      success: false,
      error: error instanceof Error ? error.message : "Manual Illustrator prompt generation failed",
    };
  }
}

/**
 * Who a re-run Illustrator can show, for its picture references and its clips alike: the chat's characters, a
 * character used as the user, and the persona, read from the agent context.
 */
type ImageConnectionArg = Parameters<typeof collectWriterReferencePictures>[0]["imageConnection"];
type RetryWriterReferences = (
  entry: ResolvedRetryAgent,
  imageConnection: ImageConnectionArg | null,
) => Promise<WriterReferencePayload | null>;

/** The Illustrator writer's reference pictures for a retry or a Gallery illustration, routed like a chat run. */
/** The retried turn's activated entries that carry pictures, re-read from storage (the scan stores ids only). */
async function retryLorebookImageEntries(
  agentContext: AgentContext,
  lorebooksStore: ReturnType<typeof createLorebooksStorage>,
) {
  return (
    await Promise.all(
      (agentContext.activatedLorebookEntries ?? []).map((entry) => lorebooksStore.getEntry(entry.id).catch(() => null)),
    )
  ).flatMap((row) => {
    const entry = row as unknown as LorebookEntry | null;
    return entry?.images?.length ? [{ ...entry, images: entry.images }] : [];
  });
}

function retryWriterReferences(args: {
  app: FastifyInstance;
  chat: any;
  chatId: string;
  chatMeta: Record<string, unknown>;
  conns: ReturnType<typeof createConnectionsStorage>;
  chars: ReturnType<typeof createCharactersStorage>;
  agentContext: AgentContext;
}): RetryWriterReferences {
  return async (entry, imageConnection) => {
    if (entry.resolved.type !== "illustrator" || !imageConnection) return null;
    const connectionId = entry.resolved.connectionId;
    const writerConnection = connectionId ? await args.conns.getById(connectionId).catch(() => null) : null;
    return collectWriterReferencePictures({
      agentSettings: entry.resolved.settings,
      chatMeta: args.chatMeta,
      imageConnection,
      writer: {
        visionKey: writerVisionKey(connectionId, entry.agentModel),
        connectionId: connectionId ?? "",
        imageInput: (writerConnection as { imageInput?: string | null } | null)?.imageInput,
      },
      namedCards: readWriterReferenceNames(args.agentContext.memory),
      lorebookImageEntries: () => retryLorebookImageEntries(args.agentContext, createLorebooksStorage(args.app.db)),
      cast: await retryIllustratorClipCast(args.agentContext, args.chars, args.chatId),
      references: {
        charactersStore: args.chars,
        chatScope:
          args.chat.mode === "roleplay"
            ? {
                chatId: args.chatId,
                characterIds: parseJsonField<string[]>(args.chat.characterIds, []),
                getById: args.chars.getById,
              }
            : undefined,
        // Conversation chats have no chatScope: the chat's own rows, so the writer sees the wardrobe this chat wears.
        chatProjection: { chatId: args.chatId, getById: args.chars.getById },
        characterGallery: createCharacterGalleryStorage(args.app.db),
        personaGallery: createPersonaGalleryStorage(args.app.db),
      },
    });
  };
}

async function retryIllustratorClipCast(
  agentContext: AgentContext,
  chars: ReturnType<typeof createCharactersStorage>,
  chatId: string,
): Promise<{ chatCharacters: IllustratorChatCharacterReference[]; persona: IllustratorPersonaReference | null }> {
  const identityId =
    typeof agentContext.memory._userIdentityId === "string" ? agentContext.memory._userIdentityId : null;
  const identitySource =
    agentContext.memory._userIdentitySource === "persona" || agentContext.memory._userIdentitySource === "character"
      ? agentContext.memory._userIdentitySource
      : null;
  const avatarPath =
    typeof agentContext.memory._personaAvatarPath === "string" ? agentContext.memory._personaAvatarPath : null;
  const chatCharacters: IllustratorChatCharacterReference[] = agentContext.characters.map((character) => ({
    id: character.id,
    name: character.name,
    appearance: character.appearance,
    appearanceOverride: readIllustratorImageAppearanceOverride(agentContext.memory, character.id),
  }));
  if (
    identitySource === "character" &&
    identityId &&
    agentContext.persona &&
    !chatCharacters.some((character) => character.id === identityId)
  ) {
    chatCharacters.push({
      id: identityId,
      name: agentContext.persona.name,
      avatarPath,
      appearance: agentContext.persona.appearance,
      appearanceOverride: readIllustratorImageAppearanceOverride(agentContext.memory, identityId),
    });
  }
  const personaRow = identitySource === "persona" && identityId ? await chars.getPersona(identityId, chatId) : null;
  const personaFields = personaFieldsOrNull(personaRow);
  const persona: IllustratorPersonaReference | null =
    identitySource === "persona" && identityId && agentContext.persona
      ? {
          id: identityId,
          name: agentContext.persona.name,
          avatarPath: typeof personaFields?.avatarPath === "string" ? personaFields.avatarPath : avatarPath,
          appearance: agentContext.persona.appearance,
          appearanceOverride:
            typeof agentContext.memory._personaImageAppearanceOverride === "string" &&
            agentContext.memory._personaImageAppearanceOverride.trim()
              ? agentContext.memory._personaImageAppearanceOverride.trim()
              : null,
          characterSheetImageId:
            typeof personaFields?.characterSheetImageId === "string" ? personaFields.characterSheetImageId : null,
          useCharacterSheetAsReference: personaFields?.useCharacterSheetAsReference === true,
          nameAliases: agentContext.persona.nameAliases ?? [],
          wardrobeImages: personaRow ? activeWardrobeReferenceImages(personaRow.data) : [],
        }
      : null;
  return { chatCharacters, persona };
}

async function resolvePersonaContext(
  chars: ReturnType<typeof createCharactersStorage>,
  chat: any,
): Promise<PersonaContext> {
  let personaName = "User";
  let personaId: string | null = null;
  let identityId: string | null = null;
  let identitySource: "persona" | "character" | null = null;
  let personaDescription = "";
  let personaFields: PersonaContext["personaFields"] = {};
  let personaStats: any = null;
  let rpgStats: any = null;
  let imageAppearanceOverride = "";
  let imageNegativeTags = "";

  const chatMode = ((chat as { mode?: ChatMode }).mode ?? "conversation") as ChatMode;
  const persona = await resolveChatUserIdentity(chars, {
    id: chat.id,
    personaId: chat.personaId,
    personaCharacterId: chat.personaCharacterId,
    mode: chatMode,
  });

  if (!persona) {
    return {
      personaId,
      identityId,
      identitySource,
      personaName,
      personaDescription,
      personaFields,
      personaStats,
      rpgStats,
      imageAppearanceOverride,
      imageNegativeTags,
    };
  }

  identityId = persona.id as string;
  identitySource = persona.source;
  personaId = persona.source === "persona" ? (persona.id as string) : null;
  personaName = persona.name;
  personaDescription = cardPromptText(persona.description);
  const personaAvatarPath = typeof persona.avatarPath === "string" ? persona.avatarPath : null;
  imageAppearanceOverride = persona.imageAppearanceOverride ?? "";
  imageNegativeTags = persona.imageNegativeTags ?? "";
  personaFields = personaPromptFields(persona);

  if (persona.personaStats) {
    try {
      const parsed = parseJsonIfString<any>(persona.personaStats);
      if (parsed?.enabled) personaStats = parsed;
      if (parsed?.rpgStats?.enabled) rpgStats = parsed.rpgStats;
    } catch {
      // Ignore malformed JSON in legacy rows.
    }
  }

  return {
    personaId,
    identityId,
    identitySource,
    personaName,
    personaDescription,
    personaFields,
    personaAvatarPath,
    personaStats,
    rpgStats,
    imageAppearanceOverride,
    imageNegativeTags,
    wardrobeOutfitTags: persona.wardrobeOutfitTags,
    wardrobeSpriteLink: persona.wardrobeSpriteLink,
    wardrobeSpriteFolderIds: persona.wardrobeSpriteFolderIds,
    wardrobeChoices: persona.wardrobeChoices,
    nameAliases: persona.nameAliases ?? [],
  };
}

function musicPlayerSourceFromMusicSettings(settings: Record<string, unknown>): MusicPlayerSource {
  const raw = settings.musicPlayerSource ?? settings.musicProvider;
  if (isBuiltInMusicPlayerSource(raw)) return raw;
  const packageId = musicPackageSourceId(raw);
  if (packageId) return `package:${packageId}`;
  return isPackageMusicProvider(raw) ? `package:${raw}` : "spotify";
}

export function resolveRetryAgentContextPolicy(resolvedAgents: readonly ResolvedAgent[]): {
  contextSize: number;
  customAgentVectorAccessEnabled: boolean;
  musicPlayerSource: MusicPlayerSource | null;
} {
  const contextSize =
    resolvedAgents.length > 0
      ? Math.max(...resolvedAgents.map((agent) => normalizeAgentContextSize(agent.settings.contextSize)))
      : normalizeAgentContextSize(undefined);
  const customAgentVectorAccessEnabled = resolvedAgents.some((agent) =>
    customAgentHasCapability(agent.settings, "access_vectors"),
  );
  const musicAgent = resolvedAgents.find((agent) => agent.type === "spotify" || agent.type === "youtube");
  const musicSettings = musicAgent?.settings ?? {};
  const musicPlayerSource = musicAgent
    ? musicAgent.type === "youtube" || musicAgentUsesSource(musicSettings, "youtube")
      ? "youtube"
      : musicAgentUsesSource(musicSettings, "custom")
        ? "custom"
        : musicPlayerSourceFromMusicSettings(musicSettings)
    : null;
  return { contextSize, customAgentVectorAccessEnabled, musicPlayerSource };
}

export function resolveLorebookKeeperRetryAnchor(target: { id: string; activeSwipeIndex?: number | null }): {
  messageId: string;
  swipeIndex: number;
} {
  return { messageId: target.id, swipeIndex: target.activeSwipeIndex ?? 0 };
}

function resolveRetryLorebookGenerationTriggers(
  messages: Array<{ id: string; role?: unknown; content?: string }>,
  target: { id: string; extra?: unknown; activeSwipeIndex?: number | null } | null | undefined,
  chatMode: string,
): string[] {
  const targetExtra = parseExtra(target?.extra);
  const saved = normalizeStoredLorebookGenerationTriggers(targetExtra.lorebookGenerationTriggers, chatMode);
  if (saved) return saved;
  const targetIndex = target ? messages.findIndex((message) => message.id === target.id) : messages.length;
  const previous = messages
    .slice(0, targetIndex < 0 ? messages.length : targetIndex)
    .filter((message) => message.role === "user" || message.role === "assistant")
    .at(-1);
  const replay = normalizeGenerationReplay(targetExtra.generationReplay);
  return resolveLorebookGenerationTriggers(
    {
      ...replay,
      userMessage: replay?.userMessage ?? (previous?.role === "user" ? previous.content : null),
      regenerateMessageId: target && (target.activeSwipeIndex ?? 0) > 0 ? target.id : null,
    },
    chatMode,
  );
}

type RetryAgentPhaseToolInputs = {
  requestBody: Record<string, unknown>;
  promptCharacterIds: string[];
  agentContext: AgentContext;
};

function resolveRetryTargetCharacterId(
  activeCharacterIds: string[],
  selectedTargetMessage: { role?: unknown; characterId?: unknown } | null | undefined,
): string | null {
  return selectedTargetMessage?.role === "assistant" &&
    typeof selectedTargetMessage.characterId === "string" &&
    activeCharacterIds.includes(selectedTargetMessage.characterId)
    ? selectedTargetMessage.characterId
    : null;
}

/**
 * {{idle_duration}} as the retried turn read it (#10885): a normal turn counts from the activity before the user
 * message that started it. A reply saved with a typed message's triggers counts from before the newest user message
 * ahead of it, past the earlier group replies of its turn; any other reply counts from before itself, and from before
 * a user message right ahead of it.
 * ponytail: replies keep no turn id, so a group turn with no typed message (autonomous, Continue, guided) still
 * counts from its own earlier replies; save the turn id on each reply to bound those too.
 */
function resolveRetryIdleDuration(
  messages: any[],
  reply: { id?: unknown; extra?: unknown } | null | undefined,
): string {
  const replyIndex = reply ? messages.findIndex((message) => message.id === reply.id) : -1;
  const beforeReply = replyIndex >= 0 ? messages.slice(0, replyIndex) : messages;
  const extra = parseExtra(reply?.extra);
  const typedTurn =
    Array.isArray(extra.lorebookGenerationTriggers) &&
    extra.lorebookGenerationTriggers.includes("chat") &&
    !normalizeGenerationReplay(extra.generationReplay)?.generationGuide;
  const turnIndex = typedTurn
    ? beforeReply.map((message) => message.role).lastIndexOf("user")
    : beforeReply.at(-1)?.role === "user"
      ? beforeReply.length - 1
      : -1;
  return resolvePromptIdleDuration(turnIndex >= 0 ? beforeReply.slice(0, turnIndex) : beforeReply);
}

export function resolveRetryAgentPhaseToolInputs(args: {
  requestBody: Record<string, unknown>;
  agentContext: AgentContext;
  preGenerationAgentContext: AgentContext | null;
  selectedTargetMessage: { role?: unknown; characterId?: unknown } | null | undefined;
}): {
  default: RetryAgentPhaseToolInputs;
  preGeneration: RetryAgentPhaseToolInputs | null;
} {
  const resolveForContext = (agentContext: AgentContext): RetryAgentPhaseToolInputs => {
    const activeCharacterIds = agentContext.characters.map((character) => character.id);
    const targetCharacterId = resolveRetryTargetCharacterId(activeCharacterIds, args.selectedTargetMessage);
    const requestBody = { ...args.requestBody };
    if (targetCharacterId) {
      requestBody.forCharacterId = targetCharacterId;
    } else {
      delete requestBody.forCharacterId;
    }
    return {
      agentContext,
      requestBody,
      promptCharacterIds: targetCharacterId ? [targetCharacterId] : activeCharacterIds,
    };
  };
  return {
    default: resolveForContext(args.agentContext),
    preGeneration: args.preGenerationAgentContext ? resolveForContext(args.preGenerationAgentContext) : null,
  };
}

async function buildRetryAgentContext(args: {
  selectedTargetMessage: { role?: unknown; characterId?: unknown } | null | undefined;
  signal: AbortSignal;
  lorebookGenerationTriggers: string[];
  cyoaAgentWillRun: boolean;
  /** The player's direction for a Guided CYOA re-roll; read only when the CYOA agent runs. */
  cyoaGuidance?: string;
  chatId: string;
  /** Prose Beholder should read instead of the chat, when the operator typed a correction. */
  beholderDirective?: string;
  /** Set when the retry targets a specific earlier message rather than the latest turn. */
  historicalAnchorId?: string | null;
  db: Parameters<typeof buildPromptMacroContext>[0]["db"];
  chat: any;
  chatMeta: Record<string, unknown>;
  currentBackground: string | null;
  recentMessages: any[];
  resolvedAgents: ResolvedAgent[];
  lastAssistant: any;
  chars: ReturnType<typeof createCharactersStorage>;
  personaContext: PersonaContext;
  gameStateStore: ReturnType<typeof createGameStateStorage>;
  lorebooksStore: ReturnType<typeof createLorebooksStorage>;
  streaming: boolean;
  wrapFormat: WrapFormat;
  forceIllustratorBackgroundGeneration: boolean;
  /** Snapshot button (#4682): tell retried custom image agents the user explicitly requested an image. */
  forceCustomImageGeneration: boolean;
  /** Draw a picture only: no clip is offered or made (the caller animates the picture itself). */
  illustratorStillOnly?: boolean;
  /**
   * When retrying agents for a specific assistant message (e.g. refreshing cached prompt injections),
   * use the game-state snapshot committed for that message+swipe — not the latest chat snapshot.
   */
  historicalGameStateAnchor?: { messageId: string; swipeIndex: number } | null;
  /** When false, do not fall back to the current latest snapshot if no historical anchor exists. */
  useLatestGameStateFallback?: boolean;
}) {
  const {
    cyoaAgentWillRun,
    chatId,
    db,
    chat,
    chatMeta,
    currentBackground,
    recentMessages,
    resolvedAgents,
    lastAssistant,
    chars,
    personaContext,
    gameStateStore,
    lorebooksStore,
    streaming,
    wrapFormat,
    forceIllustratorBackgroundGeneration,
    forceCustomImageGeneration,
    historicalGameStateAnchor,
    useLatestGameStateFallback = true,
  } = args;
  const resolvedAgentTypes = new Set(resolvedAgents.map((agent) => agent.type));

  const allCharacterIds: string[] =
    typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : (chat.characterIds ?? []);
  const characterIds = resolveActiveCharacterIds(allCharacterIds, chatMeta, {
    mode: (chat as any).mode ?? "conversation",
    allowEmpty: true,
  });
  const activeLorebookIds: string[] = Array.isArray(chatMeta.activeLorebookIds)
    ? (chatMeta.activeLorebookIds as string[])
    : [];
  const charInfo: AgentContext["characters"] = [];
  const characterTagsById = new Map<string, string[]>();
  for (const cid of characterIds) {
    const charRow = await chars.getById(cid, chatId);
    if (!charRow) continue;
    const charData = parseJsonIfString<Record<string, unknown>>(charRow.data as string);
    characterTagsById.set(
      cid,
      Array.isArray(charData.tags) ? charData.tags.filter((tag): tag is string => typeof tag === "string") : [],
    );
    const extensions =
      charData.extensions && typeof charData.extensions === "object" && !Array.isArray(charData.extensions)
        ? (charData.extensions as Record<string, unknown>)
        : {};
    const outfitChoices = wardrobeOutfitChoices(charData, TRACKER_WARDROBE_DESCRIPTION_MAX);
    charInfo.push({
      id: cid,
      name: (charData.name as string | undefined) ?? "Unknown",
      nameAliases: normalizeNameAliases(extensions.nameAliases),
      world: cardPromptText(extensions.world) || undefined,
      description: cardPromptText(charData.description),
      personality: cardPromptText(charData.personality) || undefined,
      scenario: cardPromptText(charData.scenario) || undefined,
      systemPrompt: cardPromptText(charData.system_prompt) || undefined,
      backstory: cardPromptText(extensions.backstory ?? charData.backstory) || undefined,
      appearance: cardPromptText(extensions.appearance ?? charData.appearance) || undefined,
      outfit: activeWardrobeOutfitText(charData) || undefined,
      wardrobeOutfitTags: activeWardrobeOutfitTags(charData),
      wardrobeSpriteLink: activeWardrobeSpriteLink(charData),
      wardrobeSpriteFolderIds: wardrobeLinkedSpriteFolderIds(charData),
      wardrobeOutfits: outfitChoices.outfits,
      wardrobeOutfitId: outfitChoices.wornOutfitId,
      wardrobeOutfitIsDefault: outfitChoices.wornOutfitIsDefault,
      wardrobeForms: outfitChoices.forms,
      wardrobeFormId: outfitChoices.wornFormId,
      publicFace: cardPromptText(extensions.publicFace) || undefined,
      mesExample: cardPromptText(charData.mes_example) || undefined,
      firstMes: cardPromptText(charData.first_mes) || undefined,
      postHistoryInstructions: cardPromptText(charData.post_history_instructions) || undefined,
      avatarPath: typeof charRow.avatarPath === "string" ? charRow.avatarPath : null,
      avatarCrop: extensions.avatarCrop ?? null,
      rpgStats: normalizeCharacterRpgStats(extensions.rpgStats),
    });
  }

  const availableCharacterIds = charInfo.map((character) => character.id);
  const targetCharacterId = resolveRetryTargetCharacterId(availableCharacterIds, args.selectedTargetMessage);
  const promptCharacterIds = targetCharacterId ? [targetCharacterId] : availableCharacterIds;
  const attachmentCharacterTags = new Set(promptCharacterIds.flatMap((id) => characterTagsById.get(id) ?? []));

  const lorebookCharacterIds =
    personaContext.identitySource === "character" &&
    personaContext.identityId &&
    !characterIds.includes(personaContext.identityId)
      ? [...characterIds, personaContext.identityId]
      : characterIds;
  const initialMacroVariables = normalizeChatMacroVariables(chatMeta.macroVariables);
  const retryMacroVariables = { ...initialMacroVariables };
  const promptWorldState = historicalGameStateAnchor
    ? await gameStateStore.getByChatAndMessage(
        chatId,
        historicalGameStateAnchor.messageId,
        historicalGameStateAnchor.swipeIndex,
      )
    : useLatestGameStateFallback
      ? await gameStateStore.getForGeneration(chatId, {
          preferLatestVisible: true,
          visibleAnchor: lastAssistant ? resolveVisibleGameStateAnchor([lastAssistant]) : null,
        })
      : null;
  const promptMacroContext = await buildPromptMacroContext({
    db,
    worldState: promptWorldState,
    characterIds,
    personaName: personaContext.personaName,
    personaDescription: personaContext.personaDescription,
    personaFields: personaContext.personaFields,
    variables: {},
    localVariables: retryMacroVariables,
    groupScenarioOverrideText:
      typeof chatMeta.groupScenarioText === "string" && (chatMeta.groupScenarioText as string).trim()
        ? (chatMeta.groupScenarioText as string).trim()
        : null,
    lastInput: [...recentMessages].reverse().find((message: any) => message.role === "user")?.content,
    chatId,
    lastGenerationType: "retry_agents",
    // A pre-generation retry reads the history before its reply and has no last assistant, so it names the reply.
    idleDuration: resolveRetryIdleDuration(recentMessages, lastAssistant ?? args.selectedTargetMessage),
    // The zone a normal turn uses: a retry has no browser zone, so it reads the one the chat saved.
    timeZone:
      chat.mode === "conversation"
        ? resolveConversationTimeZone(chatMeta)
        : normalizePromptTimeZone(chatMeta.promptTimeZone),
    macroSources: [
      ...recentMessages.map((message: any) => (typeof message.content === "string" ? message.content : "")),
      // Agent prompts and the author's note too, so `{{include::...}}` in them has lorebooks to read (#7212).
      ...resolvedAgents.flatMap((agent) => [agent.promptTemplate, JSON.stringify(agent.settings)]),
      typeof chatMeta.authorNotes === "string" ? chatMeta.authorNotes : "",
    ],
  });
  const historyMacroProfilesById = (await resolveCharacterMacroData(db, allCharacterIds, chatId)).profilesById;
  const resolveHistoryMessageMacros = <T extends { content: string; characterId?: string | null }>(
    messages: T[],
  ): T[] => resolvePromptMessageMacros(messages, promptMacroContext, historyMacroProfilesById);
  for (const character of charInfo) {
    const resolveCharacterPromptText = (value?: string): string | undefined => {
      if (!value) return value;
      return resolveHistoryMessageMacros([{ content: value, characterId: character.id }])[0]?.content ?? value;
    };
    character.description = resolveCharacterPromptText(character.description) ?? "";
    character.personality = resolveCharacterPromptText(character.personality);
    character.scenario = resolveCharacterPromptText(character.scenario);
    character.systemPrompt = resolveCharacterPromptText(character.systemPrompt);
    character.backstory = resolveCharacterPromptText(character.backstory);
    character.appearance = resolveCharacterPromptText(character.appearance);
    // Resolved like Appearance, which ends with it, so the writer can still split the outfit off.
    character.outfit = resolveCharacterPromptText(character.outfit);
    character.mesExample = resolveCharacterPromptText(character.mesExample);
    character.firstMes = resolveCharacterPromptText(character.firstMes);
    character.postHistoryInstructions = resolveCharacterPromptText(character.postHistoryInstructions);
  }
  const contextPolicy = resolveRetryAgentContextPolicy(resolvedAgents);
  const agentSlice = recentMessages.slice(-contextPolicy.contextSize);
  // Every agent reads Roleplay whispers, each with its recipient's name (#7430). Null where they don't.
  const agentWhisperNames = roleplayAgentsSeeWhispers(chat.mode, chatMeta)
    ? new Map<string, string>([
        ...(await resolveCharacterNameMap(allCharacterIds, (id) => chars.getById(id))),
        [personaContext.identityId ?? "user", personaContext.personaName],
      ])
    : null;
  const resolvedAgentSlice = resolveHistoryMessageMacros(
    agentSlice.map((message: any) => ({
      ...message,
      content: (message.content as string) ?? "",
      characterId: typeof message.characterId === "string" && message.characterId ? message.characterId : null,
    })),
  );
  const retryCommittedSnapshots = await gameStateStore.getCommittedForMessages(
    chatId,
    agentSlice.filter((message: any) => message.role === "assistant"),
  );
  const retryVisibleAnchor =
    historicalGameStateAnchor ??
    (useLatestGameStateFallback && lastAssistant ? resolveVisibleGameStateAnchor([lastAssistant]) : null);
  const retryVisibleHistorySnapshot = retryVisibleAnchor
    ? await gameStateStore.getByChatAndMessage(chatId, retryVisibleAnchor.messageId, retryVisibleAnchor.swipeIndex)
    : null;
  // ponytail: bounded to 100 committed snapshots per retry to avoid full-chat scans; add a per-chat character
  // history index if returning characters absent >100 turns need older saved fields restored.
  const characterTrackerHistory =
    resolvedAgentTypes.has("character-tracker") ||
    resolvedAgents.some((agent) => resolveAgentResultType(agent) === "character_tracker_update")
      ? collectLatestTrackerCharacterHistory(
          await gameStateStore.getRecent(chatId, 100, retryVisibleHistorySnapshot?.createdAt),
        )
      : [];
  const retryOwnerSpatialProjection = retryVisibleAnchor
    ? ((await resolveOwnerSpatialProjection(chatId, { exactAnchor: retryVisibleAnchor }, chatMeta)) ??
      (await resolveOwnerSpatialProjection(chatId, { throughMessageId: retryVisibleAnchor.messageId }, chatMeta)))
    : await resolveOwnerSpatialProjection(chatId, {}, chatMeta);
  const resolvedLastAssistantContent = lastAssistant
    ? (resolveHistoryMessageMacros([
        {
          content: (lastAssistant.content as string) ?? "",
          characterId:
            typeof lastAssistant.characterId === "string" && lastAssistant.characterId
              ? lastAssistant.characterId
              : null,
        },
      ])[0]?.content ??
      ((lastAssistant.content as string) || ""))
    : "";
  const resolvePersonaPromptText = (value?: string): string | undefined => {
    if (!value) return value;
    return resolveHistoryMessageMacros([{ content: value, characterId: null }])[0]?.content ?? value;
  };

  const chatMode = ((chat as { mode?: ChatMode }).mode ?? "conversation") as ChatMode;
  const customAgentVectorAccessEnabled = contextPolicy.customAgentVectorAccessEnabled;
  const lastAssistantExtra = lastAssistant ? parseExtra((lastAssistant as any).extra) : {};
  const rawLorebookScan =
    lastAssistantExtra.lorebookScan &&
    typeof lastAssistantExtra.lorebookScan === "object" &&
    !Array.isArray(lastAssistantExtra.lorebookScan)
      ? (lastAssistantExtra.lorebookScan as Record<string, unknown>)
      : {};
  // Scans compacted by the opt-in LOREBOOK_COMPACT_STORED_SCANS keep no entry text; use the stored entry text, as the
  // active swipes read it (#9999), as the scan did.
  const storedLoreContentById = await storedContentForTextlessScanEntries(rawLorebookScan, async (id) => {
    const entry = await lorebooksStore.getEntry(id);
    return entry ? ((await lorebooksStore.withActiveSwipes([entry]))[0] ?? null) : null;
  });
  // Stored scan text was resolved when it was generated; the stored entry text still holds its macros.
  const scanEntryContent = (row: Record<string, unknown>): string | undefined => {
    if (typeof row.content === "string") return row.content;
    // An inline provider entry has no stored row; its compacted scan keeps one resolved copy on providerEntry.
    const inline = inlineProviderScanContent(row);
    if (inline !== undefined) return inline;
    const stored = typeof row.id === "string" ? storedLoreContentById.get(row.id) : undefined;
    if (stored === undefined) return undefined;
    return resolveHistoryMessageMacros([{ content: stored, characterId: null }])[0]?.content ?? stored;
  };
  const activatedLorebookEntries = (
    Array.isArray(rawLorebookScan.activatedEntries) ? rawLorebookScan.activatedEntries : []
  ).flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const row = entry as Record<string, unknown>;
    const content = scanEntryContent(row);
    return typeof row.id === "string" && typeof content === "string"
      ? [{ id: row.id, name: typeof row.name === "string" ? row.name : undefined, content }]
      : [];
  });
  const semanticLorebookEntries = (
    Array.isArray(rawLorebookScan.activatedEntries) ? rawLorebookScan.activatedEntries : []
  ).flatMap((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const row = entry as Record<string, unknown>;
    const activationSources = Array.isArray(row.activationSources) ? row.activationSources : [];
    const matchedKeys = Array.isArray(row.matchedKeys) ? row.matchedKeys : [];
    const semanticMatch =
      row.matchType === "semantic" ||
      activationSources.includes("semantic") ||
      matchedKeys.some((key) => typeof key === "string" && key.startsWith("[semantic:"));
    const content = scanEntryContent(row);
    if (!semanticMatch || typeof row.id !== "string" || typeof content !== "string") return [];
    return [
      {
        id: row.id,
        content,
        ...(typeof row.semanticScore === "number" && Number.isFinite(row.semanticScore)
          ? { semanticScore: row.semanticScore }
          : {}),
      },
    ];
  });
  let recalledAgentVectorMemories: string[] = [];
  let embeddingSource: Awaited<ReturnType<typeof resolveMemoryRecallEmbeddingSource>> | null = null;
  let summaryVectorizerAvailable = false;
  const agentsWithLorebookTriggers = resolvedAgents.filter(
    (agent) =>
      agent.settings.chatLorebookAttachmentEnabled === true ||
      (!isBuiltInAgentType(agent.type) && agent.settings.triggerLorebooksForAgentCalls === true),
  );
  if (
    customAgentVectorAccessEnabled ||
    chatMeta.semanticSummaryRetrievalEnabled === true ||
    agentsWithLorebookTriggers.length > 0
  ) {
    try {
      const connectionId = typeof chat.connectionId === "string" ? chat.connectionId : null;
      embeddingSource = await resolveMemoryRecallEmbeddingSource(db, {
        chatMetadata: chatMeta,
        connectionId,
      });
      if (chatMeta.semanticSummaryRetrievalEnabled === true || agentsWithLorebookTriggers.length > 0) {
        summaryVectorizerAvailable =
          embeddingSource !== null ||
          (await isMemoryRecallVectorizerAvailable(db, {
            chatMetadata: chatMeta,
            connectionId,
          }));
      }
    } catch (err) {
      logger.warn(err, "[retry-agents] Failed to resolve vector context");
    }
  }
  if (customAgentVectorAccessEnabled) {
    try {
      const latestUserMessage = [...resolvedAgentSlice]
        .reverse()
        .find((message: any) => message.role === "user" && message.content?.trim());
      recalledAgentVectorMemories = await injectMemoryRecallContext({
        db,
        messages: [],
        currentInputMessages: latestUserMessage ? [{ role: "user", content: String(latestUserMessage.content) }] : [],
        chatId,
        embeddingSource,
        contextLimit: undefined,
        sendProgress: () => {},
        resolveMacros: (value) => resolveMacros(value, promptMacroContext, { trimResult: false }),
        wrapFormat,
      });
    } catch (err) {
      logger.warn(err, "[retry-agents] Failed to resolve custom-agent vector context");
    }
  }
  const agentSummaryMessageOrder = new Map<string, number>();
  for (let index = 0; index < recentMessages.length; index += 1) {
    const id = recentMessages[index]?.id;
    if (typeof id === "string" && id) agentSummaryMessageOrder.set(id, index + 1);
  }
  const activeChatSummary = shouldAttachSummariesToAgents(chatMode, chatMeta)
    ? await resolveRoleplayChatSummaryForPrompt({
        chatMode,
        chatMetadata: chatMeta,
        messages: resolvedAgentSlice,
        // Pass messageOrder only (no sent-history cutoff): recentMessages may start after a
        // conversation-start marker and individual agents can slice shorter than agentSlice.
        historyContext: { messageOrder: agentSummaryMessageOrder },
        vectorizerAvailable: summaryVectorizerAvailable,
        embeddingOptions: { embeddingSource },
        embeddingStore: { db, chatId },
      })
    : null;
  const agentContext: AgentContext = {
    sequentialExecution: chatMode === "game" && chatMeta.gameSequentialAgents === true,
    chatId,
    chatMode,
    wrapFormat,
    // Only ever set for a directive; every other run reads the story.
    narrationOverride: args.beholderDirective,
    idleDuration: promptMacroContext.idleDuration,
    timeZone: promptMacroContext.timeZone,
    recentMessages: agentSlice.map((message: any, index: number) => {
      const resolved = resolvedAgentSlice[index];
      const nextMessage: AgentContext["recentMessages"][number] = {
        id: typeof message.id === "string" ? message.id : undefined,
        role: message.role,
        content: roleplayAgentText(resolved?.content ?? message.content, message, agentWhisperNames),
        characterId: message.characterId ?? undefined,
        ...(typeof message.createdAt === "string" ? { createdAt: message.createdAt } : {}),
      };
      if (message.role === "assistant") {
        const messageSwipeIndex =
          typeof message.activeSwipeIndex === "number" &&
          Number.isInteger(message.activeSwipeIndex) &&
          message.activeSwipeIndex >= 0
            ? message.activeSwipeIndex
            : 0;
        const snapRow =
          retryVisibleHistorySnapshot &&
          message.id === retryVisibleHistorySnapshot.messageId &&
          messageSwipeIndex === retryVisibleHistorySnapshot.swipeIndex
            ? retryVisibleHistorySnapshot
            : retryCommittedSnapshots.get(message.id as string);
        if (snapRow) {
          nextMessage.gameState = parseGameStateRow(snapRow as Record<string, unknown>);
        }
      }
      return nextMessage;
    }),
    mainResponse: resolvedLastAssistantContent,
    loadPreviousOutput: (agentId) =>
      createAgentsStorage(db).getPreviousOutput(
        agentId,
        chatId,
        agentSlice.at(-1)?.id,
        typeof lastAssistant?.id === "string" ? lastAssistant.id : undefined,
      ),
    gameState: null,
    currentLocation: agentCurrentLocationFromProjection(retryOwnerSpatialProjection),
    characters: charInfo,
    chatCharacters: allCharacterIds.flatMap((id) => {
      const profile = historyMacroProfilesById.get(id);
      return profile ? [{ id, name: profile.name, active: characterIds.includes(id) }] : [];
    }),
    characterTrackerHistory: characterTrackerHistory as unknown as AgentContext["characterTrackerHistory"],
    persona: buildRetryAgentPersona(
      {
        identityId: personaContext.identityId,
        name: personaContext.personaName,
        description: personaContext.personaDescription,
        ...personaContext.personaFields,
        personaStats: personaContext.personaStats,
        rpgStats: personaContext.rpgStats,
        wardrobeOutfitTags: personaContext.wardrobeOutfitTags ?? null,
        // A persona that is one of the chat's characters, active or not, is the Character Tracker's (#10465).
        wardrobeChoices:
          personaContext.wardrobeChoices && !allCharacterIds.includes(personaContext.wardrobeChoices.id)
            ? personaContext.wardrobeChoices
            : null,
        nameAliases: personaContext.nameAliases ?? [],
      },
      resolvePersonaPromptText,
    ),
    writableLorebookIds: null,
    chatSummary: activeChatSummary,
    authorNotes:
      typeof chatMeta.authorNotes === "string" && chatMeta.authorNotes.trim()
        ? resolveMacros(chatMeta.authorNotes, promptMacroContext, { trimResult: false }).trim()
        : null,
    authorNotesDepth: normalizeAuthorNotesDepth(chatMeta.authorNotesDepth),
    activatedLorebookEntries,
    ...(customAgentVectorAccessEnabled
      ? {
          vectorContext: {
            recalledMemories: recalledAgentVectorMemories,
            semanticLorebookEntries,
          },
        }
      : {}),
    streaming,
    memory: {},
    lorebookEntryCounts: promptMacroContext.lorebookEntryCounts,
    lorebookIncludes: promptMacroContext.lorebookIncludes,
  };

  const previousBeholderState = await loadPriorBeholderState({
    agentsStore: createAgentsStorage(db),
    chatId,
    chatMode,
    activeAgentIds: resolvedAgentTypes,
    chatEnableAgents: isChatAgentsEnabled(chatMeta),
    // A retry re-runs a message, so it starts from the state as it was BEFORE that
    // message and re-derives. A directive does not replace a turn — it states a fact on
    // top of what is there now — so excluding the last message would silently discard
    // everything that turn established. Observed: a directive about one character wiped
    // every other character from the panel.
    // A retry re-runs a message, so it starts from the state as it was BEFORE that
    // message and re-derives it. A directive does not replace a turn — it states a fact
    // on top of what is there now — so excluding the last message would silently discard
    // everything that turn established. Observed: a directive about one character wiped
    // every other character from the panel.
    //
    // But only when the directive is about the current turn. With a historical anchor
    // the run IS a re-run of an earlier message, and dropping the exclusion there let it
    // be seeded from a message after the one being redone.
    excludeMessageId:
      (args.beholderDirective && !args.historicalAnchorId) || typeof lastAssistant?.id !== "string"
        ? null
        : lastAssistant.id,
  });
  if (previousBeholderState) agentContext.memory._beholderState = previousBeholderState;
  // A re-run Illustrator (or custom image agent) is offered clips exactly as on a fresh reply: Illustrator makes and a
  // working video connection. Only agents that make images are shown the offer.
  const videoOffer = args.illustratorStillOnly
    ? null
    : await resolveIllustratorVideoOffer(chat.mode, chatMeta, createConnectionsStorage(db));
  if (videoOffer) agentContext.memory._generatedVideos = videoOffer;

  const gameImageStylePrompt = getGameImageStylePrompt(chat, chatMeta);
  if (gameImageStylePrompt) {
    agentContext.memory._gameImageStylePrompt = gameImageStylePrompt;
  }
  if (personaContext.personaId) {
    agentContext.memory._personaId = personaContext.personaId;
    // #7053: set unconditionally (mirrors the generate route). The reader treats
    // this key as authoritative, so leaving it unset when the override is empty
    // would let a stale value survive on a reused memory object.
    agentContext.memory._personaImageAppearanceOverride = personaContext.imageAppearanceOverride ?? "";
    agentContext.memory._personaImageNegativeTags = personaContext.imageNegativeTags ?? "";
  }
  if (personaContext.identityId) {
    agentContext.memory._userIdentityId = personaContext.identityId;
    agentContext.memory._userIdentitySource = personaContext.identitySource;
    agentContext.memory._personaAvatarPath = personaContext.personaAvatarPath ?? null;
  }

  if (resolvedAgentTypes.has("lorebook-keeper")) {
    const lorebookKeeperSettings = getLorebookKeeperSettings(chatMeta);
    const { writableLorebookIds, writableLorebooks, targetLorebookId, targetLorebookName } =
      await resolveLorebookKeeperTarget({
        lorebooksStore,
        chatId,
        characterIds: lorebookCharacterIds,
        personaId: personaContext.personaId,
        activeLorebookIds,
        preferredTargetLorebookId: lorebookKeeperSettings.targetLorebookId,
      });
    agentContext.writableLorebookIds = writableLorebookIds;
    agentContext.memory._writableLorebooks = writableLorebooks;
    agentContext.memory._lorebookKeeperTargetIsExplicit =
      !!targetLorebookId && targetLorebookId === lorebookKeeperSettings.targetLorebookId;
    if (targetLorebookId) {
      agentContext.memory._lorebookKeeperTargetLorebookId = targetLorebookId;
    }
    if (targetLorebookName) {
      agentContext.memory._lorebookKeeperTargetLorebookName = targetLorebookName;
    }
    const existingEntries = await loadLorebookKeeperExistingEntries(lorebooksStore, targetLorebookId);
    if (existingEntries.length > 0) {
      agentContext.memory._existingLorebookEntries = existingEntries;
    }
  }

  const customWritableLorebookIds = new Set(
    resolvedAgents
      .filter((agent) => agent.isCustomAgent === true && customAgentHasCapability(agent.settings, "edit_lorebooks"))
      .flatMap((agent) => resolveCustomWritableLorebookIds(agent.settings) ?? []),
  );
  if (customWritableLorebookIds.size > 0) {
    const allLorebooks = (await lorebooksStore.list()) as unknown as Array<{ id: string; name?: string | null }>;
    const writableLorebooks = new Map(
      (Array.isArray(agentContext.memory._writableLorebooks)
        ? (agentContext.memory._writableLorebooks as Array<{ id: string; name: string }>)
        : []
      ).map((book) => [book.id, book]),
    );
    for (const book of allLorebooks) {
      if (customWritableLorebookIds.has(book.id)) {
        writableLorebooks.set(book.id, { id: book.id, name: book.name?.trim() || book.id });
      }
    }
    agentContext.memory._writableLorebooks = [...writableLorebooks.values()];
  }

  // The saved tracker state this context reads, located as the turn sees it, and the message it
  // belongs to (undefined: the latest).
  let trackerStateRow: Parameters<typeof buildCommittedTrackerSections>[0]["latestGameState"] = null;
  let trackerStateMessageId: string | undefined;
  if (historicalGameStateAnchor) {
    const snap = await gameStateStore.getByChatAndMessage(
      chatId,
      historicalGameStateAnchor.messageId,
      historicalGameStateAnchor.swipeIndex,
    );
    trackerStateRow = projectGameSnapshotLocation(snap, retryOwnerSpatialProjection);
    trackerStateMessageId = historicalGameStateAnchor.messageId;
    if (snap) {
      const parsedGameState = parseGameStateRow(snap as Record<string, unknown>);
      agentContext.gameState =
        projectGameSnapshotLocation(parsedGameState, retryOwnerSpatialProjection) ?? parsedGameState;
    } else {
      agentContext.gameState = null;
    }
  } else if (useLatestGameStateFallback) {
    const visibleAnchor = lastAssistant ? resolveVisibleGameStateAnchor([lastAssistant]) : null;
    const latestGS = await gameStateStore.getForGeneration(chatId, {
      preferLatestVisible: true,
      visibleAnchor,
    });
    trackerStateRow = projectGameSnapshotLocation(latestGS, retryOwnerSpatialProjection);
    trackerStateMessageId = typeof lastAssistant?.id === "string" ? lastAssistant.id : undefined;
    if (latestGS) {
      const parsedGameState = parseGameStateRow(latestGS as Record<string, unknown>);
      agentContext.gameState =
        projectGameSnapshotLocation(parsedGameState, retryOwnerSpatialProjection) ?? parsedGameState;
    }
  }
  // `{{agent::TYPE}}` in retried templates reads the trackers' state saved on that same message (#9658).
  const activeTrackerTypes = resolveActiveRetryAgentTypes(chatMode, chatMeta);
  const readsTrackerState = !!historicalGameStateAnchor || useLatestGameStateFallback;
  const agentsStore = createAgentsStorage(db);
  // Fields switched off in the Character Tracker's settings stay out of every prompt (#10266).
  const characterFieldsOff = await loadCharacterTrackerFieldsOff(agentsStore);
  omitCharacterTrackerFieldsFromAgentContext(agentContext, characterFieldsOff);
  const personaFieldSettings = await loadPersonaStatsFieldSettings(agentsStore);
  const livePools = await resolveLivePromptPools({
    agentsEnabled: isChatAgentsEnabled(chatMeta),
    activeAgentIds: activeTrackerTypes,
    personaFieldSettings,
    characterFieldsOff,
    readSnapshot: () => agentContext.gameState,
  });
  agentContext.personaPoolsLive = livePools.personaPoolsLive;
  agentContext.liveCharacterPoolKeys = livePools.liveCharacterPoolKeys;
  omitPersonaStatsFieldsFromAgentContext(agentContext, personaFieldSettings);
  const beholderConfig =
    readsTrackerState && chatMode === "roleplay" && activeTrackerTypes.has("beholder")
      ? await agentsStore.getByType("beholder")
      : null;
  agentContext.trackerMacroData = buildCommittedTrackerSections({
    chatEnableAgents: isChatAgentsEnabled(chatMeta),
    activeAgentIds: activeTrackerTypes,
    latestGameState: trackerStateRow,
    beholderState: beholderConfig
      ? await agentsStore.getPreviousOutput(beholderConfig.id, chatId, trackerStateMessageId)
      : null,
    wrapFormat,
    characterFieldsOff,
    personaFieldSettings,
  });

  // CYOA re-rolls: inject the previous choices so the agent generates a fresh,
  // meaningfully different set instead of repeating the last batch. Mirrors
  // the same injection in the main generate route.
  if (cyoaAgentWillRun && lastAssistant) {
    const lastExtra = parseExtra((lastAssistant as any).extra);
    if (lastExtra.cyoaChoices) {
      agentContext.memory._lastCyoaChoices = lastExtra.cyoaChoices;
    }
  }
  if (cyoaAgentWillRun && args.cyoaGuidance) {
    agentContext.memory._cyoaGuidance = args.cyoaGuidance;
  }

  // If the expression agent is being retried, load available sprite expressions per character
  if (resolvedAgentTypes.has("expression")) {
    try {
      const spriteDisplayModes = normalizeSpriteDisplayModes(chatMeta.spriteDisplayModes);
      const selectedSpriteIds = new Set(
        Array.isArray(chatMeta.spriteCharacterIds)
          ? chatMeta.spriteCharacterIds.filter((id): id is string => typeof id === "string")
          : [],
      );
      const restrictToSelectedSprites = selectedSpriteIds.size > 0;
      const hasPersonaExpressionSource = agentContext.recentMessages.some(
        (message) => message.role === "user" && message.content.trim(),
      );
      // As on generation, the persona needs an expression only while the retried reply belongs to the turn the
      // player wrote. Read the history up to that reply, not the agents' trimmed context.
      const retriedIndex = recentMessages.findIndex((message: any) => message.id === lastAssistant?.id);
      const personaTurn =
        !!personaContext.identityId && retriedIndex > 0 && playerTurnAwaitsExpression(recentMessages, retriedIndex);
      const perChar: Array<{
        characterId: string;
        characterName: string;
        expressions: string[];
        expressionChoices?: string[];
      }> = [];
      for (const char of agentContext.characters) {
        if (restrictToSelectedSprites && !selectedSpriteIds.has(char.id)) continue;
        const sprites = listCharacterSprites(char.id, {
          link: char.wardrobeSpriteLink,
          linkedFolderIds: char.wardrobeSpriteFolderIds,
        });
        if (!sprites) continue;
        const spriteCharacter = buildAvailableSpriteCharacter(char.id, char.name, sprites, spriteDisplayModes);
        if (spriteCharacter) perChar.push(spriteCharacter);
      }
      const includePersonaSprite =
        !!personaContext.identityId &&
        (hasPersonaExpressionSource ||
          personaTurn ||
          !restrictToSelectedSprites ||
          selectedSpriteIds.has(personaContext.identityId) ||
          chatMeta.expressionAvatarsEnabled === true);
      if (
        personaContext.identityId &&
        includePersonaSprite &&
        !perChar.some((entry) => entry.characterId === personaContext.identityId)
      ) {
        const sprites = listCharacterSprites(personaContext.identityId, {
          link: personaContext.wardrobeSpriteLink,
          linkedFolderIds: personaContext.wardrobeSpriteFolderIds,
        });
        if (sprites) {
          const spritePersona = buildAvailableSpriteCharacter(
            personaContext.identityId,
            personaContext.personaName,
            sprites,
            spriteDisplayModes,
          );
          if (spritePersona) perChar.push(spritePersona);
        }
      }
      const expressionTargetIds = new Set<string>();
      if (lastAssistant?.characterId && typeof lastAssistant.characterId === "string") {
        expressionTargetIds.add(lastAssistant.characterId);
      } else if (lastAssistant?.role === "user" && personaContext.identityId) {
        expressionTargetIds.add(personaContext.identityId);
      }
      if (personaTurn) expressionTargetIds.add(personaContext.identityId!);
      const mergedRoleplayResponse =
        lastAssistant?.role === "assistant" &&
        chatMode === "roleplay" &&
        allCharacterIds.length > 1 &&
        resolveGroupGenerationMode(chatMode, chatMeta.groupChatMode) === "merged";
      const targetedSprites =
        expressionTargetIds.size > 0 && !mergedRoleplayResponse
          ? perChar.filter((sprite) => expressionTargetIds.has(sprite.characterId))
          : perChar;
      if (targetedSprites.length > 0 || expressionTargetIds.size > 0) {
        agentContext.memory._availableSprites = targetedSprites;
        if (expressionTargetIds.size > 0) {
          agentContext.memory._expressionTargetIds = [...expressionTargetIds];
        }
      }
    } catch (err) {
      logger.warn(err, "[retry-agents] Failed to load available sprites for retry");
    }
  }

  // If the background agent (or a custom agent allowed to change backgrounds) is being retried, load the
  // available backgrounds into context: a background answer is only applied when it is on this list.
  if (
    resolvedAgentTypes.has("background") ||
    resolvedAgents.some(
      (agent) => !isBuiltInAgentType(agent.type) && customAgentHasCapability(agent.settings, "change_backgrounds"),
    )
  ) {
    try {
      const { readdirSync, existsSync } = await import("node:fs");
      const { extname } = await import("node:path");
      const availableBackgrounds: Array<{
        filename: string;
        tags: string[];
        source?: "user" | "game_asset";
      }> = [];
      const bgDir = dataPath(DATA_DIR, "backgrounds");
      if (existsSync(bgDir)) {
        const exts = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);
        const files = readdirSync(bgDir).filter((f: string) => exts.has(extname(f).toLowerCase()));
        const meta = readBackgroundMeta(bgDir);
        availableBackgrounds.push(
          ...files.map((f: string) => ({
            filename: f,
            tags: meta[f]?.tags ?? [],
            source: "user" as const,
          })),
        );
      }
      availableBackgrounds.push(
        ...(getAssetManifest().byCategory.backgrounds ?? [])
          .filter((entry) => !entry.path.startsWith("__user_bg__/"))
          .map((entry) => ({
            filename: `gameAsset:${entry.path}`,
            tags: entry.subcategory ? [entry.subcategory] : [],
            source: "game_asset" as const,
          })),
      );
      // Same list as on generation: gallery backgrounds by their places, no unreadable unlabelled files.
      const galleryCandidates =
        (chat as { mode?: unknown }).mode === "roleplay"
          ? await loadGalleryBackgroundAgentCandidates({
              // The whole chat roster (an inactive character's room is still a place the story can go),
              // plus the user's identity: a character-backed one by its character gallery.
              ...backgroundAgentGalleryOwners({
                roster: [
                  ...(await resolveCharacterNameMap(allCharacterIds, (id) => chars.getById(id, chatId)).catch(
                    () => new Map<string, string>(),
                  )),
                ].map(([id, name]) => ({ id, name })),
                active: agentContext.characters.map((character) => ({ id: character.id, name: character.name })),
                identity: personaContext.identitySource
                  ? {
                      source: personaContext.identitySource,
                      id: personaContext.identityId,
                      name: personaContext.personaName,
                    }
                  : null,
              }),
              characterGallery: createCharacterGalleryStorage(db),
              personaGallery: createPersonaGalleryStorage(db),
            }).catch(() => [])
          : [];
      const { candidates, leftOut } = await addPictureDescribedBackgrounds(
        db,
        buildBackgroundAgentCandidates({
          library: availableBackgrounds,
          gallery: galleryCandidates,
          chatMetadata: chatMeta,
        }),
        args.signal,
      );
      agentContext.memory._availableBackgrounds = candidates;
      agentContext.memory._unlabelledBackgroundsLeftOut = leftOut.length;
      agentContext.memory._currentBackground = backgroundAgentHandleFor(currentBackground, candidates);
    } catch (err) {
      logger.warn(err, "[retry-agents] Failed to load available backgrounds for retry");
    }
  }

  if (
    resolvedAgentTypes.has("illustrator") &&
    (forceIllustratorBackgroundGeneration ||
      illustratorBackgroundGenerationEnabled((chat as { mode?: unknown }).mode, chatMeta))
  ) {
    agentContext.memory._illustratorBackgroundGenerationEnabled = true;
    // Raw value for the Illustrator; _currentBackground stays the Background agent's handle.
    agentContext.memory._illustratorCurrentBackground = currentBackground;
  }

  // Scoped to single-agent retries: memory is shared across the batch, and the
  // snapshot button (#4682) only ever targets one agent — enforce that here so
  // a multi-agent force request can't leak the directive to unrelated agents.
  if (forceCustomImageGeneration && resolvedAgentTypes.size === 1) {
    agentContext.memory._forceImageGeneration = true;
  }

  if (contextPolicy.musicPlayerSource === "youtube") {
    const mode = ((chat as any).mode ?? "conversation") as string;
    agentContext.memory._youtubeDjConstraints = {
      manualRetry: true,
      forceFreshPick: true,
      mode,
      retryNote:
        mode === "game"
          ? "This is a manual Music DJ YouTube retry from game mode. Pick a fresh fitting track now with action 'play' and a new searchQuery; do not keep the current track merely because it still fits."
          : "This is a manual Music DJ YouTube retry. Pick a fresh fitting track now with action 'play' and a new searchQuery.",
    };
  }

  const packageMusicSourceId = musicPackageSourceId(contextPolicy.musicPlayerSource);
  if (contextPolicy.musicPlayerSource === "custom" || packageMusicSourceId) {
    const mode = ((chat as any).mode ?? "conversation") as string;
    const providerName = packageMusicSourceId
      ? packageMusicSourceId
          .split(/[-_]/)
          .filter(Boolean)
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(" ")
      : "Custom";
    agentContext.memory._customMusicDjConstraints = {
      manualRetry: true,
      forceFreshPick: true,
      mode,
      retryNote: packageMusicSourceId
        ? mode === "game"
          ? `This is a manual Music DJ ${providerName} retry from game mode. Pick a fresh fitting music intent now with action 'play'; do not keep the current choice merely because it still fits.`
          : `This is a manual Music DJ ${providerName} retry. Pick a fresh fitting music intent now with action 'play'.`
        : mode === "game"
          ? `This is a manual Music DJ ${providerName} retry from game mode. Pick a fresh fitting local track path now with action 'play'; do not keep the current track merely because it still fits.`
          : `This is a manual Music DJ ${providerName} retry. Pick a fresh fitting local track path now with action 'play'.`,
    };
  }

  if (contextPolicy.musicPlayerSource === "spotify") {
    const mode = ((chat as any).mode ?? "conversation") as string;
    agentContext.memory._spotifyDjConstraints = {
      ...buildSpotifyDjConstraints({
        chatMode: mode,
        chatMeta,
        manualRetry: true,
        forceFreshPick: true,
      }),
      retryNote:
        mode === "game"
          ? "This is a manual Music DJ Spotify retry from game mode. Pick a fresh fitting track now and call spotify_play unless Spotify playback is unavailable; do not keep the current track merely because it still fits."
          : "This is a manual Music DJ Spotify retry from roleplay. Pick a fresh fitting queue now and call spotify_play unless Spotify playback is unavailable.",
    };
  }

  if (agentsWithLorebookTriggers.length > 0) {
    const lorebookScopeExclusions = resolveLorebookScopeExclusions(chat.mode, chatMeta);
    const scopedLorebookIds = new Set(
      filterRelevantLorebooks((await lorebooksStore.list()) as unknown as Lorebook[], {
        chatId,
        characterIds: [
          ...promptCharacterIds,
          ...(personaContext.identitySource === "character" && personaContext.identityId
            ? [personaContext.identityId]
            : []),
        ],
        personaId: personaContext.personaId,
        activeLorebookIds,
        ...lorebookScopeExclusions,
      }).map((book) => book.id),
    );
    agentContext.triggeredLorebookEntriesByAgentId = await createAgentLorebookTriggerResolver({
      agents: agentsWithLorebookTriggers.map((agent) => ({
        id: agent.id,
        contextSize: normalizeAgentContextSize(agent.settings.contextSize),
        ...(!isBuiltInAgentType(agent.type) && agent.settings.triggerLorebooksForAgentCalls === true
          ? resolveKnowledgeSourceLorebookIds({ settings: agent.settings, chatActiveLorebookIds: activeLorebookIds })
          : { sourceLorebookIds: [], source: "none" as const }),
        additionalManualLorebookIds:
          agent.settings.chatLorebookAttachmentEnabled === true &&
          typeof agent.settings.chatAttachedLorebookId === "string"
            ? [agent.settings.chatAttachedLorebookId]
            : [],
      })),
      activeCharacterIds: promptCharacterIds,
      activeCharacterTags: [...attachmentCharacterTags],
      embeddingSource,
      entryStateOverrides:
        (chatMeta.entryStateOverrides as Record<string, { enabled?: boolean; ephemeral?: number | null }>) ?? {},
      filterSourceLorebookIds: async (ids, source) =>
        source === "chat_active" ? ids.filter((id) => scopedLorebookIds.has(id)) : ids,
      gameState: agentContext.gameState as GameStateForScanning | null,
      generationTriggers: args.lorebookGenerationTriggers,
      // #9999: agents read lore as the active swipes do, not what a swiped-away reply wrote.
      listEntriesByLorebookIds: async (ids) =>
        (await lorebooksStore.withActiveSwipes(await lorebooksStore.listEntriesByLorebooks(ids))) as LorebookEntry[],
      listLorebooks: async () => (await lorebooksStore.list()) as unknown as Lorebook[],
      resolveContent: (value) => resolveMacros(value, promptMacroContext, { trimResult: false }),
      tokenBudget: resolveLorebookTokenBudget(chatMeta),
      vectorizerAvailable: summaryVectorizerAvailable,
      signal: args.signal,
    })(agentContext.recentMessages);
  }
  return {
    agentContext,
    characterTrackerHistory,
    initialMacroVariables,
    macroVariables: retryMacroVariables,
    agentWhisperNames,
  };
}

async function persistRetryMacroVariables(
  chats: ReturnType<typeof createChatsStorage>,
  chatId: string,
  initialVariables: Record<string, string>,
  macroVariables: Record<string, string>,
  signal: AbortSignal,
): Promise<void> {
  signal.throwIfAborted();
  const normalizedVariables = normalizeChatMacroVariables(macroVariables);
  const requestChanges = Object.fromEntries(
    Object.entries(normalizedVariables).filter(([name, value]) => initialVariables[name] !== value),
  );
  if (Object.keys(requestChanges).length === 0) return;
  await chats.patchMetadata(
    chatId,
    (current) => {
      signal.throwIfAborted();
      return {
        ...current,
        macroVariables: normalizeChatMacroVariables({
          ...normalizeChatMacroVariables(current.macroVariables),
          ...requestChanges,
        }),
      };
    },
    { touchUpdatedAt: false },
  );
  signal.throwIfAborted();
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
        : { entry: null, unavailableReason: "the configured connection was deleted" };
    }

    retryAgentConnectionCache.set(connectionId, resolution);
    return resolution;
  };
  /**
   * The utility slot outranks the agent's configured connection.
   *
   * When an agent has a purpose-trained model installed in the utility slot and that
   * slot is answering, the run goes there — that model is the reason it was installed.
   * When the slot is off, missing, or serving a different agent, this returns the
   * resolution untouched and the agent's own connection is used.
   *
   * Deliberately additive: it never mutates the main sidecar's config or provider, and
   * an agent with no utility model installed takes exactly the path it did before.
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

const retryProviderIds = new WeakMap<object, number>();
let nextRetryProviderId = 0;

function retryProviderKey(provider: unknown): string {
  if ((typeof provider !== "object" && typeof provider !== "function") || provider === null) {
    return `primitive:${String(provider)}`;
  }
  let id = retryProviderIds.get(provider);
  if (id === undefined) {
    id = nextRetryProviderId++;
    retryProviderIds.set(provider, id);
  }
  return `provider:${id}`;
}

async function executeSpotifyRetryToolJson(
  entry: ResolvedRetryAgent,
  name: string,
  args: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (!entry.resolved.toolContext) return { error: "Spotify tool context is unavailable." };
  const raw = await entry.resolved.toolContext.executeToolCall({
    id: `spotify-retry-${name}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    type: "function",
    function: {
      name,
      arguments: JSON.stringify(args),
    },
  });
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : { raw };
  } catch {
    return { raw };
  }
}

function getSpotifyTracks(data: Record<string, unknown>): Array<{ uri: string; name: string; artist: string }> {
  const tracks = Array.isArray(data.tracks) ? data.tracks : [];
  return tracks
    .map((track) => {
      if (!track || typeof track !== "object") return null;
      const record = track as Record<string, unknown>;
      const uri = typeof record.uri === "string" ? record.uri : "";
      if (!uri.startsWith("spotify:track:")) return null;
      return {
        uri,
        name: typeof record.name === "string" ? record.name : "Unknown track",
        artist: typeof record.artist === "string" ? record.artist : "",
      };
    })
    .filter((track): track is { uri: string; name: string; artist: string } => track !== null);
}

function buildSpotifyRetryQuery(result: AgentResult, context: AgentContext): { query: string; mood: string } {
  const mood = readSpotifyStringField(result.data, "mood");
  const searchQuery = readSpotifyStringField(result.data, "searchQuery");
  const scene = typeof context.mainResponse === "string" ? context.mainResponse.replace(/\[[^\]]+\]/g, " ") : "";
  const compactScene = scene.replace(/\s+/g, " ").trim().slice(0, 600);
  return {
    query: [searchQuery, mood, compactScene].filter(Boolean).join(" "),
    mood,
  };
}

function isBlockingSpotifyRetryToolError(error: string | null | undefined): error is string {
  return (
    !!error && /(not configured|not connected|token|scope|premium|active spotify device|playback failed)/i.test(error)
  );
}

async function applyDeterministicSpotifyRetryFallback(args: {
  entry: ResolvedRetryAgent;
  result: AgentResult;
  context: AgentContext;
  constraints: Record<string, unknown>;
}): Promise<AgentResult> {
  const { entry, result, context, constraints } = args;
  if (!entry.resolved.toolContext) {
    return { ...result, success: false, error: "Spotify tool context is unavailable." };
  }

  const { query, mood } = buildSpotifyRetryQuery(result, context);
  const current = await executeSpotifyRetryToolJson(entry, "spotify_get_current_playback", {});
  const currentUri = readSpotifyPlaybackTrackUri(current) ?? "";

  const artist = typeof constraints.artist === "string" ? constraints.artist.trim() : "";
  const sourceType = typeof constraints.sourceType === "string" ? constraints.sourceType : "liked";
  const playlistId =
    typeof constraints.playlistId === "string" && constraints.playlistId.trim()
      ? constraints.playlistId.trim()
      : sourceType === "playlist"
        ? ""
        : "liked";

  let sourceResult: Record<string, unknown>;
  if (artist) {
    sourceResult = await executeSpotifyRetryToolJson(entry, "spotify_search", {
      query: [`artist:"${artist}"`, query || mood || "instrumental scene music"].filter(Boolean).join(" "),
      limit: 20,
    });
  } else {
    sourceResult = await executeSpotifyRetryToolJson(entry, "spotify_get_playlist_tracks", {
      playlistId: playlistId || "liked",
      query: query || mood || "scene instrumental",
      mood: mood || undefined,
      candidateLimit: 40,
    });
  }

  const tracks = getSpotifyTracks(sourceResult);
  if (tracks.length === 0) {
    const sourceError = typeof sourceResult.error === "string" ? sourceResult.error : "No Spotify candidates found.";
    return { ...result, success: false, error: sourceError };
  }

  const picked = tracks.find((track) => track.uri !== currentUri) ?? tracks[0]!;
  const play = await executeSpotifyRetryToolJson(entry, "spotify_play", {
    uri: picked.uri,
    reason: "Manual Music DJ Spotify retry fallback",
  });
  if (play.applied !== true) {
    const playError = typeof play.error === "string" ? play.error : "Spotify play did not apply playback.";
    return { ...result, success: false, error: playError };
  }
  const playbackPending = play.playbackPending === true;
  const playedUri = readSpotifyPlaybackTrackUri(play);
  if (!playbackPending && playedUri !== picked.uri) {
    return {
      ...result,
      success: false,
      error: "Spotify accepted the retry, but the active track did not change to the selected song.",
    };
  }
  const repeatState = readSpotifyStringField(play, "repeatState") || readSpotifyStringField(play, "repeat");
  if (!playbackPending && repeatState && repeatState !== "track") {
    return {
      ...result,
      success: false,
      error: `Spotify accepted the retry, but repeat-track did not stick (current repeat: ${repeatState}).`,
    };
  }

  return {
    ...result,
    success: true,
    error: null,
    data: {
      action: "play",
      mood: mood || null,
      searchQuery: query || null,
      trackUris: [picked.uri],
      trackNames: [`${picked.name}${picked.artist ? ` — ${picked.artist}` : ""}`],
      volume: null,
      deterministicFallbackApplied: true,
      repeat: play.repeat ?? null,
      repeatState: repeatState || null,
      currentUri: playedUri ?? null,
      device: readSpotifyStringField(play, "device") || null,
      display: readSpotifyStringField(play, "display") || null,
      playbackPending,
    },
  };
}

export async function validateSpotifyRetryPlayback(
  entry: ResolvedRetryAgent,
  result: AgentResult,
  context: AgentContext,
): Promise<AgentResult> {
  if (entry.resolved.type !== "spotify") return result;
  if (result.type !== "spotify_control") return result;
  const spotifyAgent = entry.resolved as SpotifyRuntimeAgent;
  const spotifyToolError = spotifyAgent.__spotifyToolError;
  if (isBlockingSpotifyRetryToolError(spotifyToolError)) {
    return { ...result, success: false, error: spotifyToolError };
  }

  const constraints =
    context.memory._spotifyDjConstraints && typeof context.memory._spotifyDjConstraints === "object"
      ? (context.memory._spotifyDjConstraints as Record<string, unknown>)
      : {};
  const forceFreshPick = constraints.manualRetry === true || constraints.forceFreshPick === true;
  if (!forceFreshPick) return result;

  const toolCalls = spotifyAgent.__spotifyToolCalls;
  const spotifyPlayCalled = toolCalls instanceof Set && toolCalls.has("spotify_play");
  const spotifyPlayApplied = spotifyAgent.__spotifyPlayApplied === true;
  const spotifyPlayError = spotifyAgent.__spotifyPlayError;
  const spotifyPlayUris = Array.isArray(spotifyAgent.__spotifyPlayUris) ? spotifyAgent.__spotifyPlayUris : [];
  const spotifyPlayUri = spotifyPlayUris.length === 1 ? spotifyPlayUris[0] : null;
  const spotifyPlayIsSingleTrack = !!spotifyPlayUri && spotifyPlayUri.startsWith("spotify:track:");
  const currentBeforePlay = spotifyAgent.__spotifyCurrentBeforePlayUri;
  const currentAfterPlay = spotifyAgent.__spotifyCurrentAfterPlayUri;
  const repeatAfterPlay = spotifyAgent.__spotifyRepeatAfterPlayState;
  const playbackPending = spotifyAgent.__spotifyPlaybackPending === true;
  if (constraints.mode !== "game" && spotifyPlayCalled && spotifyPlayApplied) {
    return result;
  }

  if (
    spotifyPlayCalled &&
    spotifyPlayApplied &&
    spotifyPlayIsSingleTrack &&
    currentBeforePlay !== spotifyPlayUri &&
    currentAfterPlay === spotifyPlayUri &&
    (!repeatAfterPlay || repeatAfterPlay === "track")
  ) {
    return result;
  }

  if (spotifyPlayCalled && spotifyPlayApplied && playbackPending) {
    return {
      ...result,
      success: true,
      error: null,
      data:
        result.data && typeof result.data === "object"
          ? {
              ...(result.data as Record<string, unknown>),
              playbackPending: true,
              toolPlaybackApplied: true,
              currentUri: currentAfterPlay ?? null,
              repeatState: repeatAfterPlay || null,
            }
          : {
              action: "play",
              trackUris: spotifyPlayUris,
              playbackPending: true,
              toolPlaybackApplied: true,
              currentUri: currentAfterPlay ?? null,
              repeatState: repeatAfterPlay || null,
            },
    };
  }

  if (spotifyPlayCalled && spotifyPlayApplied) {
    return applyDeterministicSpotifyRetryFallback({ entry, result, context, constraints });
  }

  const uris = readSpotifyTrackUris(result.data);
  const requestedTrackUri = uris.find((uri) => uri.startsWith("spotify:track:")) ?? null;
  if (!spotifyPlayCalled && result.success && requestedTrackUri && entry.resolved.toolContext) {
    const fallbackResult = await entry.resolved.toolContext.executeToolCall({
      id: `spotify-retry-fallback-${Date.now()}`,
      type: "function",
      function: {
        name: "spotify_play",
        arguments: JSON.stringify({
          uri: requestedTrackUri,
          reason: "Manual Music DJ Spotify retry fallback",
        }),
      },
    });
    try {
      const parsed = JSON.parse(fallbackResult) as Record<string, unknown>;
      if (parsed.applied === true) {
        const fallbackCurrentBefore = spotifyAgent.__spotifyCurrentBeforePlayUri;
        const fallbackPlayedUri = readSpotifyPlaybackTrackUri(parsed);
        const fallbackRepeatState =
          readSpotifyStringField(parsed, "repeatState") || readSpotifyStringField(parsed, "repeat");
        const fallbackPlaybackPending = parsed.playbackPending === true;
        if (
          !fallbackPlaybackPending &&
          (fallbackCurrentBefore === requestedTrackUri ||
            fallbackPlayedUri !== requestedTrackUri ||
            (fallbackRepeatState && fallbackRepeatState !== "track"))
        ) {
          return applyDeterministicSpotifyRetryFallback({ entry, result, context, constraints });
        }
        return {
          ...result,
          data:
            result.data && typeof result.data === "object"
              ? {
                  ...(result.data as Record<string, unknown>),
                  toolFallbackApplied: true,
                  currentUri: fallbackPlayedUri,
                  repeatState: fallbackRepeatState || null,
                  playbackPending: fallbackPlaybackPending,
                }
              : {
                  action: "play",
                  trackUris: [requestedTrackUri],
                  toolFallbackApplied: true,
                  currentUri: fallbackPlayedUri,
                  repeatState: fallbackRepeatState || null,
                  playbackPending: fallbackPlaybackPending,
                },
        };
      }
      if (typeof parsed.error === "string") {
        return { ...result, success: false, error: parsed.error };
      }
    } catch {
      // Fall through to explicit failure below.
    }
  }

  if (!spotifyPlayCalled) {
    return applyDeterministicSpotifyRetryFallback({ entry, result, context, constraints });
  }

  return {
    ...result,
    success: false,
    error:
      typeof spotifyPlayError === "string" && spotifyPlayError.trim()
        ? spotifyPlayError
        : "Music DJ Spotify retry finished without applying spotify_play.",
  };
}

function isImagePromptRetryAgent(entry: ResolvedRetryAgent): boolean {
  return (
    entry.resolved.type === "illustrator" ||
    (entry.resolved.isCustomAgent === true &&
      customAgentHasCapability(entry.resolved.settings, "trigger_image_generation"))
  );
}

async function resolveRetryImagePromptContext(args: {
  entry: ResolvedRetryAgent;
  context: AgentContext;
  conns?: ReturnType<typeof createConnectionsStorage>;
  chatMode?: ChatMode;
  chatMeta?: Record<string, unknown>;
  writerReferences?: RetryWriterReferences;
}): Promise<AgentContext> {
  const memory = { ...args.context.memory };
  delete memory._imagePromptInstructions;
  delete memory[WRITER_REFERENCE_MEMORY_KEY];

  if (!args.conns || !args.chatMode || !args.chatMeta) {
    return { ...args.context, memory };
  }

  const imageConnectionId =
    args.entry.resolved.type === "illustrator"
      ? resolveIllustratorImageConnectionId(
          args.chatMode,
          args.chatMeta,
          args.entry.resolved.settings.imageConnectionId,
        )
      : typeof args.entry.resolved.settings.imageConnectionId === "string"
        ? args.entry.resolved.settings.imageConnectionId.trim()
        : "";
  let imageConnection = imageConnectionId ? await args.conns.getById(imageConnectionId).catch(() => null) : null;
  imageConnection ??= await args.conns.getDefaultForImageGeneration().catch(() => null);
  const imagePromptInstructions = resolveImagePromptWriterInstructions(imageConnection);
  if (imagePromptInstructions) memory._imagePromptInstructions = imagePromptInstructions;
  const writerReferences = await args.writerReferences?.(args.entry, imageConnection);
  if (writerReferences) memory[WRITER_REFERENCE_MEMORY_KEY] = writerReferences;
  return { ...args.context, memory };
}

/** What a retried text rewrite does to `currentText`. The rewrite chain and the apply step must agree.
 *  `engineScenes` is set for a game reply: the scenes it shows as written. */
function readRetryTextRewrite(
  result: AgentResult,
  currentText: string | null | undefined,
  engineScenes: readonly string[] | null = null,
) {
  const rewriteData = result.data as Record<string, unknown>;
  const editedText = typeof rewriteData.editedText === "string" ? rewriteData.editedText : "";
  const changes = Array.isArray(rewriteData.changes)
    ? (rewriteData.changes as Array<{ description: string }>)
    : [{ description: "Rewrote the assistant response." }];
  const editNeededValue = rewriteData.editNeeded;
  const strictEditNeeded = isBuiltInTextRewriteAgentType(result.agentType);
  const rewriteAllowed =
    editNeededValue === false ? false : strictEditNeeded ? explicitlyRequestsTextRewrite(editNeededValue) : true;
  const droppedProtectedMarkup =
    (strictEditNeeded && textRewriteDropsProtectedMarkup(currentText, editedText)) ||
    // A game reply keeps what the Engine wrote into it, as a rewrite after a turn does.
    (engineScenes !== null && textRewriteChangesEngineText(currentText, editedText, engineScenes));
  const changedMessage =
    rewriteAllowed && !droppedProtectedMarkup && editedText.trim().length > 0 && editedText !== currentText;
  return { editedText, changes, strictEditNeeded, droppedProtectedMarkup, changedMessage };
}

async function executeRetryBatches(
  agentContext: AgentContext,
  resolvedAgents: ResolvedRetryAgent[],
  preGenerationContext?: AgentContext | null,
  conns?: ReturnType<typeof createConnectionsStorage>,
  chatMode?: ChatMode,
  chatMeta?: Record<string, unknown>,
  customLorebookReadBehindContexts: ReadonlyMap<string, AgentContext> = new Map(),
  preparedCapabilityContexts: Map<string, AgentContext> = new Map(),
  agentMainResponse?: string,
  engineScenes: readonly string[] | null = null,
  writerReferences?: RetryWriterReferences,
) {
  const retryAgents = mergeRetryPairedBuiltInRewriteAgents(resolvedAgents);
  const effectiveChatMode: ChatMode = chatMode ?? (agentContext.chatMode as ChatMode);
  const attachLorebooksToTrackers = effectiveChatMode === "roleplay" && chatMeta?.attachLorebooksToTrackers === true;
  const trackerAgentTypes = getTrackerAgentTypes();
  const providerModelGroups = new Map<
    string,
    { agents: ResolvedRetryAgent[]; provider: any; model: string; context: AgentContext; maxParallelJobs: number }
  >();
  const connectionLimits = new Map<string, number>();

  // Agents read the retried reply with its whispers (#7430); rewrite agents still edit its public text.
  const agentFacingContext =
    agentMainResponse === undefined ? agentContext : { ...agentContext, mainResponse: agentMainResponse };
  for (const entry of retryAgents) {
    const lane = getAgentBatchLane(entry.resolved);
    const phaseContext =
      preGenerationContext && entry.resolved.phase === "pre_generation"
        ? preGenerationContext
        : lane === "rewrite"
          ? agentContext
          : agentFacingContext;
    const baseContext = customLorebookReadBehindContexts.get(entry.resolved.id) ?? phaseContext;
    const isTracker = trackerAgentTypes.has(entry.resolved.type);
    const context = applyTrackerLorebookContextPolicy({
      context: baseContext,
      chatMode: effectiveChatMode,
      isTracker,
      attachLorebooksToTrackers,
    });
    const baseContextKind = customLorebookReadBehindContexts.has(entry.resolved.id)
      ? `read-behind:${entry.resolved.batchContextKey ?? entry.resolved.id}`
      : baseContext === preGenerationContext
        ? "pre_generation"
        : "default";
    const contextKind =
      effectiveChatMode === "roleplay" && isTracker
        ? appendTrackerLorebookBatchContextKey(baseContextKind, attachLorebooksToTrackers)
        : baseContextKind;
    const connectionKey = retryProviderKey(entry.agentProvider);
    const maxParallelJobs = normalizeAgentMaxParallelJobs(entry.resolved.maxParallelJobs);
    connectionLimits.set(
      connectionKey,
      Math.min(connectionLimits.get(connectionKey) ?? maxParallelJobs, maxParallelJobs),
    );
    // Rewrite agents all edit the same reply, so they form one chain whatever their connection.
    const key =
      lane === "rewrite" ? `rewrite::${contextKind}` : `${connectionKey}::${entry.agentModel}::${contextKind}::${lane}`;
    if (!providerModelGroups.has(key)) {
      providerModelGroups.set(key, {
        agents: [],
        provider: entry.agentProvider,
        model: entry.agentModel,
        context,
        maxParallelJobs,
      });
    } else {
      const group = providerModelGroups.get(key)!;
      group.maxParallelJobs = Math.max(group.maxParallelJobs, maxParallelJobs);
    }
    providerModelGroups.get(key)!.agents.push(entry);
  }

  const isRewriteChain = (group: { agents: ResolvedRetryAgent[] }) =>
    getAgentBatchLane(group.agents[0]!.resolved) === "rewrite";
  const jobGroups = [...providerModelGroups.values()].flatMap((group) => {
    const jobCount = Math.min(normalizeAgentMaxParallelJobs(group.maxParallelJobs), group.agents.length);
    if (jobCount <= 1 || isRewriteChain(group)) return [group];
    const chunks = Array.from({ length: jobCount }, () => [] as ResolvedRetryAgent[]);
    for (let index = 0; index < group.agents.length; index++) {
      chunks[index % jobCount]!.push(group.agents[index]!);
    }
    return chunks
      .filter((agents) => agents.length > 0)
      .map((agents) => ({
        ...group,
        agents,
      }));
  });

  if (jobGroups.length > AGENT_PHASE_MAX_CONCURRENT_GROUPS) {
    logger.warn(
      "[retry-agents] Limiting %d job groups to %d concurrent agent request group(s)",
      jobGroups.length,
      AGENT_PHASE_MAX_CONCURRENT_GROUPS,
    );
  }

  const results: AgentResult[] = [];
  // Like a fresh reply, each connection runs at most its Max Parallel Agent Jobs requests at once.
  const connectionLimiters = new Map(
    [...connectionLimits].map(([key, limit]) => [
      key,
      createAgentConcurrencyLimiter(agentContext.sequentialExecution ? 1 : limit),
    ]),
  );
  const groupSettled = await settleAgentJobsWithConcurrencyLimit(
    jobGroups,
    agentContext.sequentialExecution ? 1 : AGENT_PHASE_MAX_CONCURRENT_GROUPS,
    async function runGroup(group: (typeof jobGroups)[number]): Promise<AgentResult[]> {
      if (isRewriteChain(group) && group.agents.length > 1) {
        // As after a fresh reply, each rewrite agent edits the text the one before it left.
        // Run side by side, they all started from the same text and the last one erased the others.
        const chainResults: AgentResult[] = [];
        let mainResponse = group.context.mainResponse;
        for (const entry of group.agents) {
          const entryResults = await runGroup({
            ...group,
            agents: [entry],
            provider: entry.agentProvider,
            model: entry.agentModel,
            context: { ...group.context, mainResponse },
          });
          for (const result of entryResults) {
            if (result.success && result.type === "text_rewrite" && result.data && typeof result.data === "object") {
              const rewrite = readRetryTextRewrite(result, mainResponse, engineScenes);
              if (rewrite.changedMessage) mainResponse = rewrite.editedText;
            }
          }
          chainResults.push(...entryResults);
        }
        return chainResults;
      }

      const runProviderJob = connectionLimiters.get(retryProviderKey(group.provider))!;
      const groupAgents = group.agents.map((agent) => agent.resolved);
      const preparedGroupContext = await prepareCapabilityAgentContexts(groupAgents, group.context);
      for (const agent of groupAgents) preparedCapabilityContexts.set(agent.id, preparedGroupContext);

      const toolAgents = group.agents.filter((agent) => shouldUseToolsDuringAgentExecution(agent.resolved));
      const batchAgents = group.agents.filter((agent) => !shouldUseToolsDuringAgentExecution(agent.resolved));
      const imagePromptAgents = batchAgents.filter(isImagePromptRetryAgent);
      const regularBatchAgents = batchAgents.filter((agent) => !isImagePromptRetryAgent(agent));
      const groupResults: AgentResult[] = [];

      if (regularBatchAgents.length > 0) {
        const configs = regularBatchAgents.map((agent) => agent.resolved);
        const batchResults = await executeAgentBatch(
          configs,
          preparedGroupContext,
          group.provider,
          group.model,
          undefined,
          runProviderJob,
        );
        for (const result of batchResults) {
          const entry = regularBatchAgents.find(
            (agent) => agent.resolved.id === result.agentId || agent.resolved.type === result.agentType,
          );
          groupResults.push(
            entry?.resolved.type === "spotify"
              ? await validateSpotifyRetryPlayback(entry, result, preparedGroupContext)
              : result,
          );
        }
      }

      for (const entry of imagePromptAgents) {
        const imagePromptContext = await resolveRetryImagePromptContext({
          entry,
          context: preparedGroupContext,
          conns,
          chatMode,
          chatMeta,
          writerReferences,
        });
        groupResults.push(
          await runProviderJob(() =>
            executeAgent(entry.resolved, imagePromptContext, group.provider, group.model, entry.resolved.toolContext),
          ),
        );
      }

      for (const entry of toolAgents) {
        const toolContext = isImagePromptRetryAgent(entry)
          ? await resolveRetryImagePromptContext({
              entry,
              context: preparedGroupContext,
              conns,
              chatMode,
              chatMeta,
              writerReferences,
            })
          : preparedGroupContext;
        const result = await runProviderJob(() =>
          executeAgent(entry.resolved, toolContext, group.provider, group.model, entry.resolved.toolContext),
        );
        groupResults.push(await validateSpotifyRetryPlayback(entry, result, preparedGroupContext));
      }

      return groupResults;
    },
  );

  for (const outcome of groupSettled) {
    if (outcome.status === "fulfilled") {
      results.push(...outcome.value);
    } else {
      logger.error(outcome.reason, "[retry-agents] Group failed");
    }
  }

  return results;
}

function mergeRetryPairedBuiltInRewriteAgents(entries: ResolvedRetryAgent[]): ResolvedRetryAgent[] {
  const builtInRewriteEntries = entries.filter((entry) => sharesBuiltInRewriteRequest(entry.resolved));
  if (builtInRewriteEntries.length <= 1) return entries;

  const firstMergeIndex = Math.min(...builtInRewriteEntries.map((entry) => entries.indexOf(entry)));
  const mergedResolved = mergePairedBuiltInRewriteAgents(builtInRewriteEntries.map((entry) => entry.resolved))[0];
  if (!mergedResolved) return entries;
  const mergedEntry: ResolvedRetryAgent = {
    ...builtInRewriteEntries[0]!,
    resolved: mergedResolved,
  };

  const merged: ResolvedRetryAgent[] = [];
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]!;
    if (index === firstMergeIndex) merged.push(mergedEntry);
    if (sharesBuiltInRewriteRequest(entry.resolved)) continue;
    merged.push(entry);
  }
  return merged;
}

async function persistRetryResults(
  agentsStore: ReturnType<typeof createAgentsStorage>,
  chatId: string,
  messageId: string,
  results: AgentResult[],
  messageIdsByAgentId: ReadonlyMap<string, string> = new Map(),
  signal?: AbortSignal,
) {
  for (const result of results) {
    if (signal?.aborted) return;
    if (result.agentType === "illustrator" || result.type === "image_prompt") continue;
    try {
      await agentsStore.saveRun({
        agentConfigId: result.agentId,
        chatId,
        messageId: messageIdsByAgentId.get(result.agentId) ?? messageId,
        result,
      });
    } catch {
      // Non-critical write; keep streaming the rest of the results.
    }
  }
}

async function executeLorebookKeeperRetries(args: {
  lorebookKeeperAgent: ResolvedRetryAgent;
  baseContext: AgentContext;
  messages: any[];
  readBehindMessages: number;
  lastProcessedMessageId: string | null;
  backfillUnprocessed: boolean;
  lorebooksStore: ReturnType<typeof createLorebooksStorage>;
  chatId: string;
  chatName: string | null | undefined;
  requireApproval: boolean;
  /** Embeds an updated entry again, as generate does. */
  revectorizeEntry: (entry: LorebookEntry) => Promise<void>;
  buildHistoricalContext: (
    base: AgentContext,
    messages: any[],
    targetId: string,
    entries: ResolvedRetryAgent[],
  ) => Promise<AgentContext | null>;
}): Promise<Array<{ messageId: string; swipeIndex: number; result: AgentResult }>> {
  const {
    lorebookKeeperAgent,
    baseContext,
    messages,
    readBehindMessages,
    lastProcessedMessageId,
    backfillUnprocessed,
    lorebooksStore,
    chatId,
    chatName,
    requireApproval,
    revectorizeEntry,
    buildHistoricalContext,
  } = args;

  const eligibleTargets = getLorebookKeeperBackfillTargets(messages, readBehindMessages, lastProcessedMessageId);
  const targets = backfillUnprocessed ? eligibleTargets : eligibleTargets.slice(-1);
  if (targets.length === 0) return [];

  let preferredTargetLorebookId =
    typeof baseContext.memory._lorebookKeeperTargetLorebookId === "string"
      ? (baseContext.memory._lorebookKeeperTargetLorebookId as string)
      : null;

  const results: Array<{ messageId: string; swipeIndex: number; result: AgentResult }> = [];
  for (const target of targets) {
    if (baseContext.signal?.aborted) return results;
    const startedAt = Date.now();
    try {
      const retryContext = await buildHistoricalContext(baseContext, messages, target.id, [lorebookKeeperAgent]);
      if (!retryContext) continue;

      if (preferredTargetLorebookId) {
        retryContext.memory._lorebookKeeperTargetLorebookId = preferredTargetLorebookId;
      }
      const existingEntries = await loadLorebookKeeperExistingEntries(lorebooksStore, preferredTargetLorebookId);
      if (baseContext.signal?.aborted) return results;
      if (existingEntries.length > 0) {
        retryContext.memory._existingLorebookEntries = existingEntries;
      }

      const rawResult = await executeAgent(
        lorebookKeeperAgent.resolved,
        retryContext,
        lorebookKeeperAgent.agentProvider,
        lorebookKeeperAgent.agentModel,
      );
      if (baseContext.signal?.aborted) return results;
      const result = requireApproval
        ? markRetryLorebookResultForApproval({
            result: rawResult,
            chatId,
            chatName,
            agentContext: retryContext,
            resolvedAgents: [lorebookKeeperAgent],
            sourceMessageRefs: [{ id: target.id, swipeIndex: target.activeSwipeIndex ?? 0 }],
          })
        : rawResult;

      if (
        result.success &&
        result.type === "lorebook_update" &&
        result.data &&
        typeof result.data === "object" &&
        !isAgentWriteApprovalEnvelope(result.data)
      ) {
        const lkData = result.data as Record<string, unknown>;
        const updates = (lkData.updates as Array<Record<string, unknown>>) ?? [];
        if (updates.length > 0) {
          if (baseContext.signal?.aborted) return results;
          preferredTargetLorebookId = await persistLorebookKeeperUpdates({
            signal: baseContext.signal,
            lorebooksStore,
            chatId,
            chatName,
            preferredTargetLorebookId,
            writableLorebookIds: retryContext.writableLorebookIds,
            allowTargetRouting: retryContext.memory._lorebookKeeperTargetIsExplicit !== true,
            writableLorebooks: Array.isArray(retryContext.memory._writableLorebooks)
              ? (retryContext.memory._writableLorebooks as Array<{ id: string; name: string }>)
              : undefined,
            lorebookNamingScheme: getLorebookNamingScheme(lorebookKeeperAgent.resolved.settings),
            worldName: retryContext.characters[0]?.world ?? chatName,
            // Anchored for the message-delete lore cascade.
            sourceAgentId: "lorebook-keeper",
            sourceMessageRefs: [{ id: target.id, swipeIndex: target.activeSwipeIndex ?? 0 }],
            updates,
            revectorizeEntry,
          });
          if (baseContext.signal?.aborted) return results;
        }
      }

      if (baseContext.signal?.aborted) return results;
      results.push({ ...resolveLorebookKeeperRetryAnchor(target), result });
    } catch (err) {
      if (baseContext.signal?.aborted) return results;
      logger.error(err, "[retry-agents] Lorebook Keeper retry failed for target message %s", target.id);
      results.push({
        ...resolveLorebookKeeperRetryAnchor(target),
        result: {
          agentId: lorebookKeeperAgent.resolved.id,
          agentType: lorebookKeeperAgent.resolved.type,
          type: "lorebook_update",
          data: null,
          tokensUsed: 0,
          durationMs: Date.now() - startedAt,
          success: false,
          error: err instanceof Error ? err.message : "Lorebook Keeper failed",
        },
      });
    }
  }

  return results;
}

async function applyRetryResultEffects(args: {
  app: FastifyInstance;
  reply: any;
  chatId: string;
  chat: any;
  retryMessageId: string;
  retrySwipeIndex: number;
  generationId: string;
  results: AgentResult[];
  agentContext: AgentContext;
  /** Unfiltered Character Tracker history for result persistence (prompt-facing context drops disabled fields). */
  characterTrackerHistory?: Array<Record<string, unknown>>;
  /** Raw (unresolved) stored content of the message being retried, used as the
   *  stale-edit baseline so macros in the message do not falsely trip the guard. */
  mainResponseRaw: string;
  lorebooksStore: ReturnType<typeof createLorebooksStorage>;
  gameStateStore: ReturnType<typeof createGameStateStorage>;
  lorebookSourceMessageRefsByAgent?: ReadonlyMap<string, SourceMessageRef[]>;
  conns: ReturnType<typeof createConnectionsStorage>;
  chars: ReturnType<typeof createCharactersStorage>;
  resolvedAgents: ResolvedRetryAgent[];
  queueImageGenerationRequests: boolean;
  reviewImagePromptsBeforeSend: boolean;
  illustratorPromptReviewOverride: IllustratorPromptReviewOverride | null;
  illustratorRetryTargets: IllustratorRetryTarget[] | undefined;
  illustratorStillOnly: boolean;
  forceImageGeneration: boolean;
  debugMode: boolean;
  secretPlotRerollMode?: "full" | "turn_only";
  signal: AbortSignal;
  onLorebookEffectStatus?: (agentId: string, status: RetryLorebookEffectStatus) => void;
  onFallback?: GenerationFallbackNotifier;
}) {
  const {
    app,
    reply,
    chatId,
    chat,
    retryMessageId,
    retrySwipeIndex,
    generationId,
    results,
    agentContext,
    characterTrackerHistory,
    mainResponseRaw,
    lorebooksStore,
    gameStateStore,
    conns,
    chars,
    resolvedAgents,
    reviewImagePromptsBeforeSend,
    illustratorPromptReviewOverride,
    illustratorRetryTargets,
    illustratorStillOnly,
    forceImageGeneration,
    debugMode,
    secretPlotRerollMode,
    signal,
    onLorebookEffectStatus,
    onFallback,
  } = args;
  const assertRetryActive = () => signal.throwIfAborted();
  assertRetryActive();
  const sortedResults = [...results].sort(
    (a, b) => (a.type === "game_state_update" ? 0 : 1) - (b.type === "game_state_update" ? 0 : 1),
  );
  const chats = createChatsStorage(app.db);
  const agentsStore = createAgentsStorage(app.db);
  const chatMeta = parseExtra(chat.metadata) as Record<string, unknown>;
  const isManualIllustratorBackgroundRequest = isExclusiveIllustratorRetryTarget(illustratorRetryTargets, "background");
  const isManualIllustratorImageRequest = isExclusiveIllustratorRetryTarget(illustratorRetryTargets, "illustration");
  let currentResponseForRewrite = agentContext.mainResponse;
  const retryOwnerSpatialProjection =
    (retryMessageId
      ? await resolveOwnerSpatialProjection(
          chatId,
          {
            exactAnchor: { messageId: retryMessageId, swipeIndex: retrySwipeIndex },
          },
          chatMeta,
        )
      : null) ??
    (retryMessageId
      ? await resolveOwnerSpatialProjection(chatId, { throughMessageId: retryMessageId }, chatMeta)
      : await resolveOwnerSpatialProjection(chatId, {}, chatMeta));
  assertRetryActive();
  const retryCompatibilityLocation =
    retryOwnerSpatialProjection?.ownerMode === "game"
      ? formatOwnerSpatialBreadcrumb(retryOwnerSpatialProjection)
      : null;
  const originalResponseBeforeRewrite = agentContext.mainResponse;
  // Stale-edit baseline tracked in the raw (unresolved) domain to match the
  // stored message content. `currentResponseForRewrite` is macro-resolved, so
  // comparing it against the raw stored content falsely trips on any message
  // containing literal {{...}} macros.
  let expectedStoredMessageContent = mainResponseRaw;
  let retryBaseGameStateSnapshotPromise: ReturnType<typeof gameStateStore.getForGeneration> | null = null;
  const loadRetryBaseGameStateSnapshot = async () => {
    assertRetryActive();
    retryBaseGameStateSnapshotPromise ??= gameStateStore
      .getForGeneration(chatId, {
        preferLatestVisible: true,
        visibleAnchor: retryMessageId ? { messageId: retryMessageId, swipeIndex: retrySwipeIndex } : null,
        excludeMessageId: retryMessageId || null,
      })
      .then((snapshot) => projectGameSnapshotLocation(snapshot, retryOwnerSpatialProjection));
    const snapshot = await retryBaseGameStateSnapshotPromise;
    assertRetryActive();
    return snapshot;
  };
  const buildSnapshotUpdateOptions = async () => {
    const baseSnapshot = await loadRetryBaseGameStateSnapshot();
    assertRetryActive();
    return {
      baseSnapshot,
      ...(retryCompatibilityLocation !== null ? { compatibilityLocation: retryCompatibilityLocation } : {}),
    };
  };
  const loadRetryTargetGameStateSnapshot = async () => {
    assertRetryActive();
    if (!retryMessageId) {
      const latest = await gameStateStore.getLatest(chatId);
      assertRetryActive();
      if (latest) return projectGameSnapshotLocation(latest, retryOwnerSpatialProjection);

      assertRetryActive();
      await gameStateStore.create({
        chatId,
        messageId: "",
        swipeIndex: 0,
        date: null,
        time: null,
        location: retryCompatibilityLocation,
        weather: null,
        temperature: null,
        worldCustomFields: [],
        presentCharacters: [],
        recentEvents: [],
        playerStats: null,
        personaStats: null,
        fieldLocks: null,
        hiddenTrackerFields: null,
      });
      assertRetryActive();
      const created = await gameStateStore.getLatest(chatId);
      assertRetryActive();
      return projectGameSnapshotLocation(created, retryOwnerSpatialProjection);
    }
    const existing = await gameStateStore.getByChatAndMessage(chatId, retryMessageId, retrySwipeIndex);
    assertRetryActive();
    if (existing) return projectGameSnapshotLocation(existing, retryOwnerSpatialProjection);
    const updateOptions = await buildSnapshotUpdateOptions();
    assertRetryActive();
    const created = await gameStateStore.updateByMessage(
      retryMessageId,
      retrySwipeIndex,
      chatId,
      {},
      undefined,
      updateOptions,
    );
    assertRetryActive();
    return created;
  };
  const updateRetryTargetGameStateSnapshot = async (fields: Record<string, unknown>) => {
    assertRetryActive();
    if (retryMessageId) {
      const updateOptions = await buildSnapshotUpdateOptions();
      assertRetryActive();
      const updated = await gameStateStore.updateByMessage(
        retryMessageId,
        retrySwipeIndex,
        chatId,
        fields as any,
        undefined,
        updateOptions,
      );
      assertRetryActive();
      return updated;
    }
    await loadRetryTargetGameStateSnapshot();
    assertRetryActive();
    const updated = await gameStateStore.updateLatest(chatId, fields as any);
    assertRetryActive();
    return updated;
  };

  const characterTrackerSettings =
    resolvedAgents.find((entry) => entry.resolved.type === "character-tracker")?.resolved.settings ?? null;
  const retryTrackerEffects: TrackerEffectTarget = {
    db: app.db,
    personaStats: agentContext.persona?.personaStats,
    personaPools: configuredPersonaPools(agentContext.persona?.rpgStats),
    personaWardrobe: personaWardrobeOwner(agentContext.persona),
    canEditTrackers: (trackerResult) => customAgentCanApplyRetryResult(trackerResult, resolvedAgents, "edit_trackers"),
    loadSnapshot: loadRetryTargetGameStateSnapshot,
    emitGameStatePatch: (patch) => sendSseEvent(reply, { type: "game_state_patch", data: patch }),
    characters: {
      cards: agentContext.characters,
      history:
        characterTrackerHistory ??
        ((agentContext.characterTrackerHistory ?? []) as unknown as Array<Record<string, unknown>>),
      gameNpcs: Array.isArray(chatMeta.gameNpcs) ? (chatMeta.gameNpcs as GameNpc[]) : [],
      settings: characterTrackerSettings,
      fieldsOffAtStart: agentContext.characterTrackerFieldsOff,
      agentSettings: (trackerResult) =>
        resolvedAgents.find(
          (entry) => entry.resolved.id === trackerResult.agentId || entry.resolved.type === trackerResult.agentType,
        )?.resolved.settings ?? null,
      emitWardrobeChanged: (changes) => sendSseEvent(reply, { type: "wardrobe_changed", data: { changes } }),
      emitMetadataPatch: (patch) => sendSseEvent(reply, { type: "metadata_patch", data: patch }),
      loadBaseline: loadRetryTargetGameStateSnapshot,
      save: (presentCharacters, movedKeys) => updateRetryTargetGameStateSnapshot({ presentCharacters, ...movedKeys }),
      // The portraits finish after this route has answered and its signal has fired, so these skip the abort checks.
      loadForBackgroundSave: () =>
        retryMessageId
          ? gameStateStore.getByChatAndMessage(chatId, retryMessageId, retrySwipeIndex)
          : gameStateStore.getLatest(chatId),
      saveInBackground: (presentCharacters) =>
        retryMessageId
          ? gameStateStore.updateByMessage(retryMessageId, retrySwipeIndex, chatId, { presentCharacters } as any)
          : gameStateStore.updateLatest(chatId, { presentCharacters } as any),
      drawPortrait: (character, { connectionId, includeOutfit }) =>
        generateTrackerPortrait({
          db: app.db,
          connectionId,
          chatId,
          styleProfileId: trackerPortraitStyleProfileId(chatMeta),
          character,
          includeOutfit,
          rewritePrompt: trackerPortraitRewriteOption(characterTrackerSettings, chatMeta, chat.connectionId),
          debugMode,
          onFallback,
        }),
    },
    world: {
      loadPrevious: async () => (await loadRetryTargetGameStateSnapshot()) ?? (await loadRetryBaseGameStateSnapshot()),
      // A retry never moves the party on the spatial map; the map's place just stays the stored location.
      resolveAuthoritativeLocation: async (guidance) => {
        if (retryCompatibilityLocation !== null && guidance !== null) {
          logger.debug("[retry-agents] Ignoring generated Game location for spatially authoritative chat %s", chatId);
        }
        return retryCompatibilityLocation;
      },
      patchScope: "sent",
      save: async (fields) => {
        if (Object.keys(fields).length > 0) await updateRetryTargetGameStateSnapshot(fields);
      },
      chatMeta,
      mapOwnedBySpatial: retryCompatibilityLocation !== null,
      emitGameMapUpdate: (map) => sendSseEvent(reply, { type: "game_map_update", data: map }),
    },
  };
  // Pinned places and weather/time versions read the retried reply's tracker state, like generate reads this turn's.
  const retryTrackedState = async () => {
    const row = retryMessageId
      ? await gameStateStore.getByChatAndMessage(chatId, retryMessageId, retrySwipeIndex)
      : await gameStateStore.getLatest(chatId);
    return row ? parseGameStateRow(row as Record<string, unknown>) : agentContext.gameState;
  };
  const retryUserIdentity =
    typeof agentContext.memory._userIdentityId === "string" &&
    (agentContext.memory._userIdentitySource === "persona" || agentContext.memory._userIdentitySource === "character")
      ? {
          id: agentContext.memory._userIdentityId,
          source: agentContext.memory._userIdentitySource,
          name: agentContext.persona?.name ?? "User",
        }
      : null;
  // A pinned place applied this turn keeps its picture: retry's Illustrator background tail reads no pins itself.
  let retryPinAppliedThisTurn = false;
  let retryGalleryPins: ReturnType<typeof loadGalleryBackgroundPins> | null = null;
  const retryGalleryPinsForChat = () =>
    (retryGalleryPins ??=
      chat?.mode === "roleplay"
        ? loadGalleryBackgroundPins({
            // A character-backed user identity's places are in its character gallery, a persona's in the persona's.
            characters: [
              ...agentContext.characters.map((character) => ({ id: character.id, name: character.name })),
              ...(retryUserIdentity?.source === "character" &&
              !agentContext.characters.some((character) => character.id === retryUserIdentity.id)
                ? [{ id: retryUserIdentity.id, name: retryUserIdentity.name }]
                : []),
            ],
            persona:
              retryUserIdentity?.source === "persona"
                ? { id: retryUserIdentity.id, name: retryUserIdentity.name }
                : null,
            characterGallery: createCharacterGalleryStorage(app.db),
            personaGallery: createPersonaGalleryStorage(app.db),
          }).catch((err: unknown) => {
            logger.warn(err, "[location-backgrounds] Could not load gallery background pins");
            return [];
          })
        : Promise.resolve([]));
  const retryBackgroundEffects: BackgroundEffectTarget = {
    canChangeBackground: (backgroundResult) => customAgentCanEmitRetryResult(backgroundResult, resolvedAgents),
    versionState: async () => {
      const weatherOn = illustratorWeatherVersionsEnabled(chat?.mode, chatMeta);
      const timeOn = illustratorTimeVersionsEnabled(chat?.mode, chatMeta);
      if (!weatherOn && !timeOn) return { weather: "", time: "" };
      const state = await retryTrackedState().catch(() => agentContext.gameState);
      const weather = weatherOn
        ? state?.weather?.trim() ||
          (chatMeta.illustratorDecisionWeatherCheck === true && typeof chatMeta.illustratorDecisionWeather === "string"
            ? chatMeta.illustratorDecisionWeather
            : "")
        : "";
      const time = timeOn
        ? (backgroundTimeOfDay(state?.time) ? (state?.time ?? "") : "") ||
          (chatMeta.illustratorDecisionTimeCheck === true && typeof chatMeta.illustratorDecisionTime === "string"
            ? chatMeta.illustratorDecisionTime
            : "")
        : "";
      return { weather, time };
    },
    pinsApply: async () => locationBackgroundPinsApply(chat?.mode, chatMeta, await retryGalleryPinsForChat()),
    pinnedBackground: async () => {
      const state = await retryTrackedState();
      const retried = retryMessageId ? await chats.getMessage(retryMessageId) : null;
      const speakerName =
        retried?.role === "user"
          ? (agentContext.persona?.name ?? "User")
          : (agentContext.characters.find((character) => character.id === retried?.characterId)?.name ?? null);
      const pinned = await pinnedSceneBackground({
        chatMode: chat?.mode,
        chatMetadata: chatMeta,
        location: state?.location ?? null,
        projection: retryOwnerSpatialProjection,
        userName: agentContext.persona?.name ?? "User",
        characterNames: agentContext.characters.map((character) => character.name),
        speakerName,
        weather: state?.weather ?? null,
        weatherVersions: illustratorWeatherVersionsEnabled(chat?.mode, chatMeta),
        time: state?.time ?? null,
        timeVersions: illustratorTimeVersionsEnabled(chat?.mode, chatMeta),
        galleryPins: await retryGalleryPinsForChat(),
      });
      // A pinned place owns the background this turn, shown now or already on arrival.
      if (pinned) retryPinAppliedThisTurn = true;
      return pinned;
    },
    shownBeforePick: () =>
      typeof chatMeta.background === "string" && chatMeta.background.trim() ? chatMeta.background.trim() : null,
    readMetadata: async () => parseExtra((await chats.getById(chatId))?.metadata) as Record<string, unknown>,
    writeMetadata: async (patch) => {
      // chatMeta stays as the agents saw it: the Illustrator background tail compares the stored picture to it and
      // skips when this effect changed the background.
      // The keys are written out (not the patch itself) so capability-gm-verbs can read what this commits.
      if (LOCATION_BACKGROUND_PIN_SHOWN_KEY in patch) {
        await chats.patchMetadata(chatId, {
          background: patch.background,
          [BACKGROUND_CHOICE_NOTE_KEY]: patch[BACKGROUND_CHOICE_NOTE_KEY],
          [LOCATION_BACKGROUND_PIN_SHOWN_KEY]: patch[LOCATION_BACKGROUND_PIN_SHOWN_KEY],
        });
      } else {
        await chats.patchMetadata(chatId, {
          background: patch.background,
          [BACKGROUND_CHOICE_NOTE_KEY]: patch[BACKGROUND_CHOICE_NOTE_KEY],
        });
      }
      sendSseEvent(reply, { type: "metadata_patch", data: patch });
    },
    // Only generate's Illustrator background tail reads what showed this turn.
    markShown: () => {},
    emitFinalPick: (backgroundResult, chosen) =>
      sendSseEvent(reply, {
        type: "agent_result",
        data: {
          agentType: backgroundResult.agentType,
          agentName:
            resolvedAgents.find((entry) => entry.resolved.type === backgroundResult.agentType)?.cfg?.name ??
            backgroundResult.agentType,
          resultType: "background_change",
          data: { chosen },
          success: true,
          error: null,
          chatId,
          messageId: retryMessageId || null,
          swipeIndex: retryMessageId ? retrySwipeIndex : null,
          generationId,
        },
      }),
  };
  // Retry runs for one message, so there are no earlier Individual replies to give their own expression (#7712).
  const retrySpriteEffects: SpriteEffectTarget = {
    userIdentityId:
      typeof agentContext.memory._userIdentityId === "string" ? agentContext.memory._userIdentityId : null,
    characterIds: agentContext.characters.map((character) => character.id),
    findPersonaMessageId: async () =>
      retryMessageId ? await findLastUserMessageIdBefore(chats, chatId, retryMessageId) : null,
    individualReplyTargets: new Map(),
  };
  const retryLorebookEffects: LorebookEffectTarget = {
    lorebooksStore,
    findAgent: (result) => findRetryResultAgent(result, resolvedAgents),
    agentContext,
    chatName: (chat as any).name,
    // Anchor retried lore to the regenerated turn (or the read-behind message) so message deletion can cascade it.
    sourceMessageRefs: (result) =>
      args.lorebookSourceMessageRefsByAgent?.get(result.agentId) ??
      (retryMessageId ? [{ id: retryMessageId, swipeIndex: retrySwipeIndex ?? 0 }] : undefined),
    revectorizeEntry: createRetryLorebookReembedder(app.db, chat, chatMeta, signal),
    signal,
    onStatus: onLorebookEffectStatus,
  };
  // A game reply's scenes shown as written, which no rewrite may change.
  const engineScenes =
    chat?.mode === "game"
      ? storyScenesOf(retryMessageId ? (await chats.getMessage(retryMessageId))?.extra : null)
      : null;
  for (const result of sortedResults) {
    if (signal.aborted) return;
    if (result.success && result.type === "text_rewrite" && result.data && typeof result.data === "object") {
      try {
        const { editedText, changes, strictEditNeeded, droppedProtectedMarkup, changedMessage } = readRetryTextRewrite(
          result,
          currentResponseForRewrite,
          engineScenes,
        );
        if (droppedProtectedMarkup) {
          logger.warn(
            "[retry-agents] Skipping %s rewrite because it dropped protected markup from message %s",
            result.agentType,
            retryMessageId,
          );
        }
        if (retryMessageId && changedMessage) {
          const currentMessage = await chats.getMessage(retryMessageId);
          assertRetryActive();
          if ((currentMessage?.content ?? "") !== expectedStoredMessageContent) {
            logger.info(
              "[retry-agents] Skipping rewrite for message %s because the message was edited during agent retry",
              retryMessageId,
            );
            // Skip only this stale rewrite — later results (tracker, quest, persona,
            // cyoa, illustrator, sprite) must still be applied.
            continue;
          }
          currentResponseForRewrite = editedText;
          // We just wrote editedText, so that becomes the new expected stored content.
          expectedStoredMessageContent = editedText;
          assertRetryActive();
          await chats.updateMessageContent(retryMessageId, editedText);
          assertRetryActive();
          const originalText = strictEditNeeded ? originalResponseBeforeRewrite : null;
          if (originalText) {
            assertRetryActive();
            await chats.updateMessageExtra(retryMessageId, {
              proseGuardianOriginalText: originalText,
              proseGuardianRewrittenText: editedText,
              proseGuardianRewrittenAt: new Date().toISOString(),
            });
            assertRetryActive();
          }
          assertRetryActive();
          sendSseEvent(reply, {
            type: "text_rewrite",
            data: {
              editedText,
              changes,
              rewriteApplied: true,
              ...(originalText ? { originalText, agentType: result.agentType } : {}),
            },
          });
        }
      } catch (err) {
        assertRetryActive();
        logger.warn(err, "[retry-agents] Failed to apply text rewrite");
      }
    }

    // Keep message.extra.contextInjections in sync when retrying agents that emit injectable text,
    // so regenerate/swipe replays the edited or re-run snippet instead of stale cache.
    if (
      retryMessageId &&
      result.success &&
      result.agentType !== "beholder" &&
      (result.type === "context_injection" || result.type === "director_event")
    ) {
      const text =
        typeof result.data === "string"
          ? result.data
          : result.data && typeof result.data === "object"
            ? String((result.data as { text?: string }).text ?? "")
            : "";
      try {
        const msg = await chats.getMessage(retryMessageId);
        assertRetryActive();
        if (msg) {
          const extra = parseExtra(msg.extra) as Record<string, unknown>;
          let list = normalizeContextInjections(extra.contextInjections).filter(
            (entry) => entry.agentType !== "secret-plot-driver",
          );
          const trimmedText = text.trim();
          if (trimmedText) {
            const agentName = resolvedAgents.find((entry) => entry.resolved.type === result.agentType)?.cfg.name;
            const entry = { agentType: result.agentType, agentName, text: trimmedText };
            const idx = list.findIndex((e) => e.agentType === result.agentType);
            if (idx >= 0) list[idx] = entry;
            else list.push(entry);
          } else {
            list = list.filter((e) => e.agentType !== result.agentType);
          }
          const chatSummaryFingerprint = fingerprintChatSummary(chatMeta.summary);
          assertRetryActive();
          await chats.updateMessageExtraForSwipe(retryMessageId, retrySwipeIndex, {
            contextInjections: list,
            chatSummaryFingerprint,
          });
          assertRetryActive();
        }
      } catch {
        assertRetryActive();
        /* non-critical */
      }
    }

    if (result.success && result.type === "secret_plot" && result.data && typeof result.data === "object") {
      try {
        const plotData = result.data as Record<string, unknown>;
        const agentConfigId = resolvedAgents.find((entry) => entry.resolved.type === "director")?.resolved.id ?? null;
        if (agentConfigId) {
          if (secretPlotRerollMode !== "turn_only" && plotData.overarchingArc !== undefined) {
            assertRetryActive();
            await agentsStore.setMemory(agentConfigId, chatId, "overarchingArc", plotData.overarchingArc ?? null);
            assertRetryActive();
          }
        }
      } catch (err) {
        assertRetryActive();
        logger.warn(err, "[retry-agents] Failed to persist secret plot memory");
      }
    }

    // Effects shared with normal generation (CYOA choices, World State, the trackers, the sprite expressions, the
    // Background agent and lorebook updates so far, #9508). Sprite expressions were validated before the SSE send;
    // this saves them.
    await applyAgentResultEffect(result, {
      origin: "retry",
      chatId,
      messageId: retryMessageId,
      swipeIndex: retrySwipeIndex,
      chats,
      trackers: retryTrackerEffects,
      sprites: retrySpriteEffects,
      background: retryBackgroundEffects,
      lorebook: retryLorebookEffects,
      signal,
    });

    // ILLUSTRATOR: generate image from agent prompt
    if (
      shouldRetryIllustratorTarget(illustratorRetryTargets, "illustration") &&
      result.success &&
      result.type === "image_prompt" &&
      result.data &&
      typeof result.data === "object"
    ) {
      const resultAgent = resolvedAgents.find((agent) => agent.resolved.id === result.agentId);
      const fallbackIllustratorAgent = resolvedAgents.find((agent) => agent.resolved.type === "illustrator");
      const imagePromptAgent =
        resultAgent ?? (result.agentType === "illustrator" ? fallbackIllustratorAgent : undefined);
      const usesChatIllustratorSettings =
        resultAgent?.resolved.type === "illustrator" || (!resultAgent && result.agentType === "illustrator");
      const illustratorFailureName = imagePromptAgent?.cfg.name ?? "Illustrator";
      const galleryImages = createPendingGalleryImages(chatId);
      try {
        const illData = result.data as Record<string, unknown>;
        // Snapshot button (#4682): force generation for custom image agents only —
        // the vanilla Illustrator has its own manual path (illustratorRetryTargets).
        const shouldGenerate =
          isManualIllustratorImageRequest ||
          (forceImageGeneration && !usesChatIllustratorSettings) ||
          illData.shouldGenerate === true;
        // A typed /illustrate prompt (as reviewed) is the subject; the chat's style and the named cast's
        // appearance are added around it below, like a written prompt.
        const subjectOnly = illustratorPromptReviewOverride?.subjectOnly === true;
        const imagePrompt = (
          (subjectOnly ? illustratorPromptReviewOverride?.prompt : undefined) ??
          (illData.prompt as string) ??
          ""
        ).trim();
        const negativePrompt = (
          (subjectOnly ? illustratorPromptReviewOverride?.negativePrompt : undefined) ??
          (illData.negativePrompt as string) ??
          ""
        ).trim();
        const style = ((illData.style as string) ?? "").trim();
        const illCharacters = Array.isArray(illData.characters) ? (illData.characters as string[]) : [];
        // A cast picked in /illustrate: the image step resolves those people as picked and infers no one from the text.
        const pickedCast = readManualIllustratorPickedCast(illData);

        if (shouldGenerate && imagePrompt) {
          const rawImagePositivePrompt = imagePromptAgent?.resolved.settings?.imagePositivePrompt;
          const rawSavedNegativePrompt = imagePromptAgent?.resolved.settings?.imageNegativePrompt;
          const imagePositivePrompt = typeof rawImagePositivePrompt === "string" ? rawImagePositivePrompt.trim() : "";
          const savedNegativePrompt = typeof rawSavedNegativePrompt === "string" ? rawSavedNegativePrompt.trim() : "";
          const imageConnectionOverride = usesChatIllustratorSettings
            ? resolveIllustratorImageConnectionId(
                chat.mode,
                chatMeta,
                imagePromptAgent?.resolved.settings?.imageConnectionId,
              )
            : typeof imagePromptAgent?.resolved.settings?.imageConnectionId === "string"
              ? imagePromptAgent.resolved.settings.imageConnectionId.trim()
              : "";
          let imgConnFull = imageConnectionOverride ? await conns.getWithKey(imageConnectionOverride) : null;
          assertRetryActive();
          if (imageConnectionOverride && !imgConnFull) {
            logger.warn(
              "[retry-agents] Illustrator image connection %s could not be resolved; falling back to the default Images connection",
              imageConnectionOverride,
            );
          }
          imgConnFull ??= await conns.getDefaultForImageGeneration();
          assertRetryActive();
          // Generated Videos: a re-run follows Illustrator makes and First frame, as a fresh reply does.
          // A still-only re-run draws the first frame for a clip its caller makes, so it never makes one of its own.
          const videoOffer =
            retryMessageId && !illustratorStillOnly
              ? await resolveIllustratorVideoOffer(chat.mode, chatMeta, conns)
              : null;
          assertRetryActive();
          const writtenMotion = typeof illData.videoPrompt === "string" ? illData.videoPrompt.trim() : "";
          const clipsOnly = videoOffer?.clipsOnly === true;
          // A clip the writer chose without saying how it moves is skipped (Pictures and clips); Clips only always
          // makes one.
          const wantsVideo = clipsOnly || (!!videoOffer && illData.generateVideo === true && !!writtenMotion);
          const clipCast = await retryIllustratorClipCast(agentContext, chars, chatId);
          const clipTools = videoOffer
            ? createRoleplayClipTools({
                db: app.db,
                chat,
                chatMeta: chatMeta,
                chatId,
                characterNames: agentContext.characters.map((character) => character.name),
                cast: () => clipCast,
                charactersStore: chars,
                characterGallery: createCharacterGalleryStorage(app.db),
                personaGallery: createPersonaGalleryStorage(app.db),
                debugMode,
                signal,
              })
            : null;
          const clipAppearance = chatMeta.illustratorVideoIncludeCharacterAppearance === true;
          // A saved clip counts as made: failing to add it to the reply only logs, and it stays in the Gallery.
          const attachRetryClip = async (video: Parameters<typeof buildChatVideoAttachment>[0]) => {
            let attachedTo: string | null = null;
            try {
              if (
                retryMessageId &&
                (await attachVideoToMessage(
                  createChatsStorage(app.db),
                  { messageId: retryMessageId, swipeIndex: retrySwipeIndex },
                  buildChatVideoAttachment(video),
                ))
              ) {
                attachedTo = retryMessageId;
              }
            } catch (attachErr) {
              logger.warn(attachErr, "[retry-agents] Saved clip %s but could not attach it", video.id);
            }
            sendSseEvent(reply, {
              type: "video",
              data: {
                messageId: attachedTo,
                videoUrl: video.url,
                videoId: video.id,
                characterName: imagePromptAgent?.cfg.name ?? "Illustrator",
              },
            });
          };
          // Clips only, starting from the avatar or from no picture: no picture is drawn at all.
          const clipOnlyFrame = clipsOnly ? roleplayVideoFirstFrame(chatMeta, Boolean(imgConnFull)) : "picture";
          if (clipTools && clipOnlyFrame !== "picture" && retryMessageId) {
            try {
              // No picture shows this moment, so the Clip Director writes the whole clip (scene and motion).
              const prompt = await clipTools.writeClipPrompt({
                messageId: retryMessageId,
                request: [imagePrompt, writtenMotion].filter(Boolean).join("\n"),
                withoutPicture: true,
                castNames: pickedCast ?? undefined,
              });
              assertRetryActive();
              const cast = await clipTools.resolveClipCast(
                pickedCast ?? illCharacters,
                prompt,
                clipOnlyFrame !== "none",
                !!pickedCast,
              );
              const video = await generateRoleplayClip(app.db, {
                chatId,
                chatMeta: chatMeta,
                prompt,
                firstFrame: clipOnlyFrame,
                avatar: cast.avatar,
                characterIds: cast.characterIds,
                appearanceBlock: clipAppearance ? cast.appearanceBlock : null,
                queue: true,
                signal,
                debugMode,
              });
              assertRetryActive();
              await attachRetryClip(video);
              await agentsStore
                .saveRun({ agentConfigId: result.agentId, chatId, messageId: retryMessageId, result })
                .catch((err) => logger.warn(err, "[retry-agents] Failed to persist successful Illustrator run"));
            } catch (videoErr) {
              assertRetryActive();
              logger.warn(videoErr, "[retry-agents] Illustrator clip failed");
              sendSseEvent(reply, {
                type: "video_error",
                data: { error: videoErr instanceof Error ? videoErr.message : String(videoErr) },
              });
            }
          } else if (imgConnFull) {
            assertRetryActive();
            const { createGalleryStorage } = await import("../../services/storage/gallery.storage.js");
            assertRetryActive();
            const galleryStore = createGalleryStorage(app.db);
            const notifyImageFallback = createReplyFallbackNotifier(reply);

            const imgModel = imgConnFull.model || "";
            const characterPromptLimit = supportsNovelAiCharacterPrompts(imgConnFull)
              ? resolveNovelAiCharacterPromptLimit(imgModel)
              : 0;
            const illustratorCharacterPrompts = readCharacterPrompts(
              illData,
              illCharacters.filter((name): name is string => typeof name === "string"),
              characterPromptLimit,
            );
            if (illustratorCharacterPrompts.length > 0) {
              logger.debug(
                "[retry-agents] Illustrator sending %d native NovelAI character caption(s): %s",
                illustratorCharacterPrompts.length,
                illustratorCharacterPrompts.map((entry) => entry.name).join(", "),
              );
            }
            const imgBaseUrl = imgConnFull.baseUrl || "https://image.pollinations.ai";
            const imgApiKey = imgConnFull.apiKey || "";
            const imgSource = (imgConnFull as any).imageGenerationSource || imgModel;
            const imgServiceHint = imgConnFull.imageService || imgSource;
            const imageFallback = await resolveImageConnectionFallback(conns, imgConnFull.id);
            assertRetryActive();
            const suppressReferencePromptLine = suppressesReferencePromptLine(
              {
                model: imgModel,
                baseUrl: imgBaseUrl,
                imageService: imgServiceHint,
                imageGenerationSource: imgSource,
              },
              imageFallback,
            );
            const imageDefaults = resolveConnectionImageDefaults(imgConnFull);
            const imageSettings = await loadImageGenerationUserSettings(app.db);
            assertRetryActive();

            const chatMeta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
            const setupConfig = parseJsonRecord(chatMeta.gameSetupConfig);
            const styleProfileId = resolveCustomAgentStyleProfileId({
              usesChatIllustratorSettings,
              agentSettings: imagePromptAgent?.resolved.settings,
              availableProfiles: imageSettings.styleProfiles.profiles,
              gameStyleProfileId: setupConfig.imageStyleProfileId,
              chatStyleProfileId: chatMeta.imageStyleProfileId,
            });
            const illustrationSize = resolveIllustratorImageSize(
              chat.mode === "game" ? imageSettings.game : imageSettings.illustration,
              illData.aspectRatio,
            );
            const imgWidth = illustrationSize.width;
            const imgHeight = illustrationSize.height;

            const gameArtStylePrompt =
              typeof agentContext.memory._gameImageStylePrompt === "string"
                ? agentContext.memory._gameImageStylePrompt
                : "";
            // The writer follows the Style text and the connection's instructions; a sentence of
            // them it copied word for word is not image-model text (#7357).
            const writerGuidance = [
              typeof agentContext.memory._illustratorImageStyleInstruction === "string"
                ? agentContext.memory._illustratorImageStyleInstruction
                : null,
              resolveImagePromptWriterInstructions(imgConnFull),
            ];
            // A style that was only the copied Style text is dropped; the prompt keeps the subject.
            const promptMode = findImageStyleProfile(
              imageSettings.styleProfiles,
              styleProfileId || imageDefaults?.styleProfileId,
            ).promptMode;
            const writerStyle = removeCopiedPromptGuidance(style, writerGuidance, { allowEmpty: true, promptMode });
            const writerSources = buildIllustratorPromptSources({
              gameArtStylePrompt,
              generatedStyle: writerStyle,
              imagePrompt: removeCopiedPromptGuidance(imagePrompt, writerGuidance, { promptMode }),
              imagePositivePrompt,
              promptMode,
            });
            let fullPrompt = writerSources.prompt;
            const requestedNegativePrompt = [negativePrompt, savedNegativePrompt].filter(Boolean).join(", ");

            // Collect optional character visual context. Prefer avatar portraits
            // for references, then fall back to full-body sprites.
            const avatarReferencesOn =
              usesChatIllustratorSettings && typeof chatMeta.illustratorUseAvatarReferences === "boolean"
                ? chatMeta.illustratorUseAvatarReferences
                : imagePromptAgent?.resolved.settings?.useAvatarReferences === true;
            // The image model gets none for "Prompt writer", or for "Automatic" when it cannot take them.
            const imageModelGetsReferences =
              !usesChatIllustratorSettings ||
              imageModelGetsReferencePictures(chatMeta, imagePromptAgent?.resolved.settings, imgConnFull);
            const useAvatarRefs = imageModelGetsReferences && avatarReferencesOn;
            // A typed prompt has no writer to describe who is in it, so the named cast's look always comes along.
            const includeCharacterAppearance =
              subjectOnly ||
              (usesChatIllustratorSettings && typeof chatMeta.illustratorIncludeCharacterAppearance === "boolean"
                ? chatMeta.illustratorIncludeCharacterAppearance
                : imagePromptAgent?.resolved.settings?.includeCharacterAppearance === true);
            const spatialLocationReferenceImage = subjectOnly
              ? null
              : await resolveSpatialLocationReferenceImage({
                  db: app.db,
                  chatId,
                  projection:
                    retryOwnerSpatialProjection?.ownerMode === "roleplay" ? retryOwnerSpatialProjection : null,
                });
            assertRetryActive();
            let referenceImages: string[] | undefined;
            let referenceRoles: ReturnType<typeof referenceRoleOf>[] | undefined;
            const referenceRoom = referencePictureRoom(imageDefaults);
            const chatScope =
              chat.mode === "roleplay"
                ? {
                    chatId,
                    characterIds: parseJsonField<string[]>(chat.characterIds, []),
                    getById: chars.getById,
                  }
                : undefined;
            const referenceResolution = await resolveIllustratorCharacterReferences({
              charactersStore: chars,
              chatScope,
              // Conversation chats have no chatScope: project the chat's own rows so a worn Form is the chat's.
              chatProjection: { chatId, getById: chars.getById },
              characterGallery: createCharacterGalleryStorage(app.db),
              personaGallery: createPersonaGalleryStorage(app.db),
              // The same cast its clips use: the chat's characters, a character used as the user, and the persona.
              ...clipCast,
              requestedNames: pickedCast ?? illCharacters.filter((name): name is string => typeof name === "string"),
              // A typed prompt pictures only who it names.
              promptText: subjectOnly
                ? imagePrompt
                : [
                    [...agentContext.recentMessages].reverse().find((message) => message.role === "user")?.content ??
                      "",
                    imagePrompt,
                    style,
                    typeof illData.reason === "string" ? illData.reason : "",
                    agentContext.mainResponse ?? "",
                  ].join("\n"),
              fallbackToChatCharacters: false,
              includeReferenceImages: useAvatarRefs,
              includePersonaWhenMentionedInPrompt: subjectOnly,
              ...(pickedCast ? { inferCharactersFromPrompt: false } : {}),
              includeWardrobeExtras: imageConnectionTakesEntryPictures(imgConnFull),
              // A reference budget picks among all of them (#10227); without one the location keeps a slot.
              maxReferences: spatialLocationReferenceImage && referenceRoom === null ? 5 : 6,
            });
            assertRetryActive();
            if (includeCharacterAppearance) {
              const appearanceBlock = buildIllustratorAppearanceAppendix({
                sources: [
                  ...agentContext.characters.map((character) => ({
                    name: character.name,
                    appearance:
                      readIllustratorImageAppearanceOverride(agentContext.memory, character.id) ??
                      character.appearance ??
                      "",
                  })),
                  ...(agentContext.persona
                    ? [
                        {
                          name: agentContext.persona.name,
                          appearance:
                            readIllustratorImageAppearanceOverride(
                              agentContext.memory,
                              personaEntityId(agentContext.memory),
                            ) ??
                            agentContext.persona.appearance ??
                            "",
                        },
                      ]
                    : []),
                  ...referenceResolution.appearanceSources,
                ],
                // No `characters` list at all: the writer didn't say who is visible, so the resolver's cast stands.
                pictured:
                  !subjectOnly && Array.isArray(illData.characters)
                    ? illCharacters.filter((name): name is string => typeof name === "string")
                    : null,
                characterPrompts: illustratorCharacterPrompts,
                wroteCaptions: Array.isArray(illData.characterPrompts) && illData.characterPrompts.length > 0,
                resolution: referenceResolution,
                prompt: fullPrompt,
                // Same rule as `agentAttachesCardAppearance`: who was handed the card appearance reference.
                writerHadAppearance:
                  !subjectOnly &&
                  (imagePromptAgent?.resolved.type === "illustrator"
                    ? agentContext.memory._illustratorCaptionAppearanceReference === true
                    : imagePromptAgent?.resolved.settings?.includeCharacterAppearance === true),
              });
              if (appearanceBlock) {
                fullPrompt += `\n\n${appearanceBlock}`;
                logger.debug("[retry-agents] Illustrator Added appearance for characters without native captions");
              }
            }
            // Location, cast, then activated entries' pictures in what the cap leaves (#9698), where the connection
            // takes them; a NovelAI reference budget drops the least useful first (#10227). The stored scan does not
            // record which Outlets were used, so Outlet pictures stay out of a retry. "Reference pictures go to"
            // shows, and holds back lorebook pictures, only with avatar references on.
            const references = await assembleReferencePictures({
              location: spatialLocationReferenceImage,
              cast: useAvatarRefs ? referenceResolution.referencePictures : [],
              readLorebook:
                !subjectOnly &&
                (!avatarReferencesOn || imageModelGetsReferences) &&
                imageConnectionTakesEntryPictures(imgConnFull)
                  ? async (room) =>
                      lorebookPictures(
                        await readLorebookReferenceImages(
                          await retryLorebookImageEntries(agentContext, lorebooksStore),
                          room,
                        ),
                      )
                  : null,
              room: referenceRoom,
            });
            assertRetryActive();
            if (references.cast.length > 0) {
              if (references.castLine && !suppressReferencePromptLine) fullPrompt += `\n\n${references.castLine}`;
              logger.debug(
                "[retry-agents] Illustrator sending %d character reference(s) for: %s",
                references.cast.length,
                references.cast.map((picture) => picture.name).join(", "),
              );
            }
            if (references.locationKept) {
              fullPrompt += `\n\n${SPATIAL_LOCATION_REFERENCE_PROMPT_LINE}`;
              logger.debug("[retry-agents] Illustrator sending the current Maps location reference image first");
            }
            if (references.lorebookLine) {
              if (!suppressReferencePromptLine) fullPrompt += `\n\n${references.lorebookLine}`;
              logger.debug(
                "[retry-agents] Illustrator sending %d lorebook reference(s) for: %s",
                references.lorebook.length,
                references.lorebook.map((picture) => picture.name).join("; "),
              );
            }
            if (references.images.length > 0) {
              referenceImages = references.images;
              referenceRoles = references.roles;
            }

            const compiledPrompt = compileImagePrompt({
              kind: "illustration",
              prompt: fullPrompt,
              negativePrompt: requestedNegativePrompt || undefined,
              styleProfiles: imageSettings.styleProfiles,
              styleProfileId,
              imageDefaults,
              generatedStyle: writerSources.generatedStyle,
              omitProfileStyleText:
                illData._styleProfileInstructionApplied === true ||
                typeof agentContext.memory._illustratorImageStyleInstruction === "string",
              omitProfileSubjectTags: illustratorPromptTemplateOwnsComposition(
                imagePromptAgent?.resolved.promptTemplate ?? "",
                promptMode,
              ),
            });
            const finalNegativePrompt = mergeIllustratorNegativePrompt(
              compiledPrompt.profile.promptMode,
              compiledPrompt.prompt,
              compiledPrompt.negativePrompt,
              requestedNegativePrompt,
              imgConnFull,
            );
            const promptSubmission = resolveIllustratorPromptSubmission({
              generatedPrompt: compiledPrompt.prompt,
              generatedNegativePrompt: finalNegativePrompt,
              reviewOverride: subjectOnly ? null : illustratorPromptReviewOverride,
            });
            const fallbackCompiledPrompt = imageFallback
              ? compileImagePrompt({
                  kind: "illustration",
                  prompt: fullPrompt,
                  negativePrompt: requestedNegativePrompt || undefined,
                  styleProfiles: imageSettings.styleProfiles,
                  styleProfileId,
                  imageDefaults: imageFallback.imageDefaults,
                  generatedStyle: writerSources.generatedStyle,
                  omitProfileStyleText:
                    illData._styleProfileInstructionApplied === true ||
                    typeof agentContext.memory._illustratorImageStyleInstruction === "string",
                  omitProfileSubjectTags: illustratorPromptTemplateOwnsComposition(
                    imagePromptAgent?.resolved.promptTemplate ?? "",
                    findImageStyleProfile(
                      imageSettings.styleProfiles,
                      styleProfileId || imageFallback.imageDefaults?.styleProfileId,
                    ).promptMode,
                  ),
                })
              : null;
            const fallbackPromptSubmission =
              imageFallback && fallbackCompiledPrompt
                ? resolveIllustratorPromptSubmission({
                    generatedPrompt: fallbackCompiledPrompt.prompt,
                    generatedNegativePrompt: mergeIllustratorNegativePrompt(
                      fallbackCompiledPrompt.profile.promptMode,
                      fallbackCompiledPrompt.prompt,
                      fallbackCompiledPrompt.negativePrompt,
                      requestedNegativePrompt,
                      imageFallback,
                    ),
                    reviewOverride: subjectOnly ? null : illustratorPromptReviewOverride,
                  })
                : null;
            const providerAwareImageFallback =
              imageFallback && fallbackPromptSubmission
                ? {
                    ...imageFallback,
                    prompt: fallbackPromptSubmission.prompt,
                    negativePrompt: fallbackPromptSubmission.negativePrompt || null,
                  }
                : undefined;

            // A forced custom-agent snapshot (#4682) skips prompt review: the
            // camera press is itself the explicit user request, and the review
            // approval round-trip only supports the vanilla Illustrator.
            const skipReviewForForcedSnapshot = forceImageGeneration && !usesChatIllustratorSettings;
            if (reviewImagePromptsBeforeSend && !illustratorPromptReviewOverride && !skipReviewForForcedSnapshot) {
              const previewSize = resolveImagePromptReviewSize({
                connection: imgConnFull,
                prompt: promptSubmission.prompt,
                width: imgWidth,
                height: imgHeight,
                imageDefaults,
              });
              // Which model draws, and where each reference picture goes (ComfyUI placeholders included).
              const reviewReferences = await describeReviewReferences({
                connection: imgConnFull,
                images: referenceImages ?? [],
                labels: [
                  ...(spatialLocationReferenceImage ? [{ name: "", from: "location" as const }] : []),
                  ...(useAvatarRefs
                    ? referenceResolution.referenceNames.map((name, index) => ({
                        name,
                        from: referenceResolution.referenceSources[index] ?? ("avatar" as const),
                      }))
                    : []),
                ],
                blanksFilled: imageDefaults?.comfyui?.uploadPlaceholderOnMissingReference === true,
              });
              const reviewStyleId = styleProfileId || imageDefaults?.styleProfileId || null;
              assertRetryActive();
              sendSseEvent(reply, {
                type: "image_prompt_review",
                data: {
                  chatId,
                  item: {
                    id: "roleplay-scene-illustration",
                    kind: "illustration",
                    title: "Scene illustration",
                    prompt: promptSubmission.prompt,
                    ...(promptSubmission.negativePrompt ? { negativePrompt: promptSubmission.negativePrompt } : {}),
                    width: previewSize.width,
                    height: previewSize.height,
                    drawnBy: describeDrawnBy({
                      connection: imgConnFull,
                      fallback: imageFallback,
                      styleName: reviewStyleId
                        ? findImageStyleProfile(imageSettings.styleProfiles, reviewStyleId).name
                        : null,
                    }),
                    ...(reviewReferences ? { references: reviewReferences } : {}),
                    ...(illustratorCharacterPrompts.length > 0
                      ? { characterPrompts: illustratorCharacterPrompts }
                      : {}),
                  },
                  resultData: illData,
                },
              });
              continue;
            }

            const debugOverrideEnabled = debugMode || isDebugAgentsEnabled();
            logDebugOverride(
              debugOverrideEnabled,
              "[debug/retry-agents/illustrator] final prompt:\n%s",
              promptSubmission.prompt,
            );
            if (promptSubmission.negativePrompt) {
              logDebugOverride(
                debugOverrideEnabled,
                "[debug/retry-agents/illustrator] final negative prompt:\n%s",
                promptSubmission.negativePrompt,
              );
            }
            logger.debug(
              "[retry-agents] Illustrator image request queue=%s connection=%s",
              mediaProviderLanesEnabled() ? "enabled" : "disabled",
              imgConnFull.id?.trim() || `${imgServiceHint}:${imgBaseUrl}:${imgModel}`,
            );
            assertRetryActive();
            sendSseEvent(reply, {
              type: "illustration_queued",
              data: { messageId: retryMessageId, reason: illData.reason },
            });
            // Optional picture check, as on a live turn.
            const pictureCheckMode = normalizePictureCheckMode(chatMeta.pictureCheck);
            const pictureCheckBackend =
              pictureCheckMode === "off" ? null : await resolvePictureDecisionBackend(app.db, agentContext.signal);
            const pictureCheckLines: PictureCheckLine[] = [
              ...(imagePrompt.trim()
                ? [{ statement: `The picture matches this description: ${imagePrompt.trim().slice(0, 300)}` }]
                : []),
              ...parsePictureCheckLines(chatMeta.pictureCheckLines),
            ];
            const imageResults = await generateIllustratorImageVariants({
              count: chatMeta.illustratorImagesPerGeneration,
              generate: async () =>
                (
                  await generateCheckedPicture({
                    mode: pictureCheckMode,
                    backend: pictureCheckBackend,
                    lines: pictureCheckLines,
                    label: "Illustrator",
                    toDataUrl: generatedGalleryPictureDataUrl,
                    discard: galleryImages.discard,
                    generate: () =>
                      galleryImages.generate(imgModel, imgBaseUrl, imgApiKey, imgServiceHint, {
                        prompt: promptSubmission.prompt,
                        negativePrompt: promptSubmission.negativePrompt || undefined,
                        model: imgModel,
                        width: imgWidth,
                        height: imgHeight,
                        imageEndpointId: imgConnFull.imageEndpointId || undefined,
                        comfyWorkflow: (imgConnFull as any).comfyuiWorkflow || undefined,
                        imageDefaults,
                        quality: resolveConnectionImageQuality(imgConnFull),
                        referenceImages,
                        referenceRoles,
                        ...(illustratorCharacterPrompts.length > 0
                          ? { characterPrompts: illustratorCharacterPrompts }
                          : {}),
                        signal: agentContext.signal,
                        fallback: providerAwareImageFallback,
                        onFallback: (notice) => {
                          assertRetryActive();
                          notifyImageFallback(notice);
                        },
                      }),
                  })
                ).result,
              onVariantError: (error, index) =>
                logger.warn(error, "[retry-agents] Illustrator image variant %d failed", index + 1),
            });
            assertRetryActive();

            // Clips only: the picture is the clip's first frame, shown only if the clip fails.
            const pictureShows: Array<() => Promise<void>> = [];
            let firstGalleryImageId: string | null = null;
            for (const [variantIndex, imageResult] of imageResults.entries()) {
              assertRetryActive();
              const renderedPrompt = imageResult.effectivePrompt ?? promptSubmission.prompt;
              assertRetryActive();
              const { filePath } = imageResult;
              // A fallback connection may have rendered this variant; record
              // the connection that actually produced it.
              const effectiveImageProvider =
                imageResult.effectiveConnection?.provider ?? imgConnFull.provider ?? "image_generation";
              const effectiveImageModel = imageResult.effectiveConnection?.model || imgModel || "unknown";
              const galleryEntry = await galleryStore.create({
                chatId,
                filePath,
                prompt: renderedPrompt,
                provider: effectiveImageProvider,
                model: effectiveImageModel,
                width: imageResult.width,
                height: imageResult.height,
                generation: buildChatImageGenerationRecord({
                  prompt: promptSubmission.prompt,
                  connectionId: imageResult.effectiveConnection?.connectionId ?? imgConnFull.id,
                  negativePrompt: promptSubmission.negativePrompt,
                  characterPrompts: illustratorCharacterPrompts,
                  ...(useAvatarRefs
                    ? recordedReferenceIds(
                        references,
                        { characterIds: referenceResolution.characterIds, personaId: referenceResolution.personaId },
                        referenceRoom,
                      )
                    : { referenceCharacterIds: [], referencePersonaId: null }),
                  locationImageId: references.locationKept ? retryOwnerSpatialProjection?.referenceImageId : null,
                  lorebookImagePaths: references.lorebookLine
                    ? references.lorebook.map((picture) => picture.lorebookPath!)
                    : undefined,
                  wardrobeImagePaths: references.wardrobeImagePaths,
                  wardrobeReplacedIds: references.wardrobeReplacedIds,
                  seed: imageResult.seed,
                  requestSize: { width: imgWidth, height: imgHeight },
                }),
              });
              if (!galleryEntry) throw new Error("Illustration gallery entry could not be saved");
              galleryImages.keep(imageResult);
              assertRetryActive();
              await persistGeneratedImageToEntityGalleries({
                enabled: imageSettings.autoSaveToGalleries,
                sourceFilePath: filePath,
                sourceChatImageId: galleryEntry?.id,
                generation: galleryEntry?.generation,
                characterIds: referenceResolution.characterIds,
                personaIds: referenceResolution.personaId ? [referenceResolution.personaId] : [],
                characterGallery: createCharacterGalleryStorage(app.db),
                personaGallery: createPersonaGalleryStorage(app.db),
                prompt: renderedPrompt,
                provider: effectiveImageProvider,
                model: effectiveImageModel,
                width: imageResult.width,
                height: imageResult.height,
                signal,
              });
              assertRetryActive();

              firstGalleryImageId ??= galleryEntry.id;
              const filename = filePath.split("/").pop()!;
              const imageUrl = `/api/gallery/file/${chatId}/${encodeURIComponent(filename)}`;
              const showPicture = async () => {
                // Attach to message
                if (retryMessageId) {
                  const chatsDb = createChatsStorage(app.db);
                  const attachment = {
                    type: "image",
                    url: imageUrl,
                    filename: `illustration_${variantIndex + 1}.${imageResult.ext}`,
                    prompt: renderedPrompt,
                    galleryId: (galleryEntry as any)?.id,
                  };
                  assertRetryActive();
                  await chatsDb.appendSwipeAttachment(retryMessageId, retrySwipeIndex, attachment);
                  assertRetryActive();
                  await chatsDb.appendMessageAttachmentForActiveSwipe(retryMessageId, retrySwipeIndex, attachment);
                  assertRetryActive();
                }

                assertRetryActive();
                sendSseEvent(reply, {
                  type: "illustration",
                  data: {
                    messageId: retryMessageId,
                    imageUrl,
                    prompt: renderedPrompt,
                    reason: illData.reason,
                    galleryId: (galleryEntry as any)?.id,
                  },
                });
              };
              if (clipsOnly && wantsVideo) pictureShows.push(showPicture);
              else await showPicture();
            }
            // The clip, as on a fresh reply: Clips only animates (or starts from the First frame), and Pictures and
            // clips adds one when the writer asked for it. A failed clip leaves its pictures in the reply.
            if (clipTools && wantsVideo && retryMessageId && firstGalleryImageId) {
              try {
                const videoFirstFrame = roleplayVideoFirstFrame(chatMeta, true, true);
                const appearanceBlock = clipAppearance ? referenceResolution.appearanceBlock : null;
                const video =
                  videoFirstFrame === "picture"
                    ? await animateGalleryImage(app.db, {
                        chatId,
                        chatMeta: chatMeta,
                        galleryImageId: firstGalleryImageId,
                        motionPrompt:
                          writtenMotion ||
                          (await clipTools.writeClipPrompt({
                            messageId: retryMessageId,
                            request: "",
                            withoutPicture: false,
                            referenceImagePrompt: imagePrompt,
                            castNames: pickedCast ?? undefined,
                          })),
                        // Filed under the people the picture shows (and the persona), as the picture is.
                        characterIds: referenceResolution.personaId
                          ? [...referenceResolution.characterIds, referenceResolution.personaId]
                          : referenceResolution.characterIds,
                        appearanceBlock,
                        queue: true,
                        signal,
                        debugMode,
                      })
                    : await generateRoleplayClip(app.db, {
                        chatId,
                        chatMeta: chatMeta,
                        prompt: await clipTools.writeClipPrompt({
                          messageId: retryMessageId,
                          request: [imagePrompt, writtenMotion].filter(Boolean).join("\n"),
                          withoutPicture: true,
                          castNames: pickedCast ?? undefined,
                        }),
                        firstFrame: videoFirstFrame,
                        avatar:
                          videoFirstFrame === "none"
                            ? null
                            : (
                                await clipTools.resolveClipCast(
                                  pickedCast ?? illCharacters,
                                  imagePrompt,
                                  true,
                                  !!pickedCast,
                                )
                              ).avatar,
                        characterIds: referenceResolution.personaId
                          ? [...referenceResolution.characterIds, referenceResolution.personaId]
                          : referenceResolution.characterIds,
                        appearanceBlock,
                        queue: true,
                        signal,
                        debugMode,
                      });
                assertRetryActive();
                await attachRetryClip(video);
                // The clip replaced its pictures; they stay in the Gallery.
                pictureShows.length = 0;
              } catch (videoErr) {
                assertRetryActive();
                logger.warn(videoErr, "[retry-agents] Illustrator clip failed");
                sendSseEvent(reply, {
                  type: "video_error",
                  data: { error: videoErr instanceof Error ? videoErr.message : String(videoErr) },
                });
              }
            }
            // Pictures held back for a clip that wasn't made; one that can't be added doesn't hold back the others.
            for (const show of pictureShows.splice(0)) {
              await show().catch((err) => logger.warn(err, "[retry-agents] Could not show a picture"));
            }
            logger.info(
              "[retry-agents] Illustrator generated %d image(s): %s...",
              imageResults.length,
              (illData.reason as string | undefined)?.slice(0, 80) ?? imagePrompt.slice(0, 80),
            );
            if (retryMessageId) {
              try {
                assertRetryActive();
                await agentsStore.saveRun({
                  agentConfigId: result.agentId,
                  chatId,
                  messageId: retryMessageId,
                  result,
                });
                assertRetryActive();
              } catch (err) {
                assertRetryActive();
                logger.warn(err, "[retry-agents] Failed to persist successful Illustrator run");
              }
            }
          } else {
            logger.warn(
              "[retry-agents] Illustrator wants to generate but no image generation connection is configured",
            );
            assertRetryActive();
            sendSseEvent(reply, {
              type: "agent_error",
              data: {
                // Attribute to the agent that actually ran (custom snapshot vs vanilla).
                agentType: result.agentType,
                agentName: illustratorFailureName,
                retryTarget: "illustration",
                code: "image_connection_missing",
                error:
                  "No image model is set for this agent or as the Images default in the Connections sidebar. Pick one there or in the agent's settings.",
              },
            });
          }
        } else if (forceImageGeneration && !usesChatIllustratorSettings) {
          // Snapshot button (#4682): the forced agent still declined or returned
          // no prompt — surface it so the camera press never looks like a no-op.
          assertRetryActive();
          sendSseEvent(reply, {
            type: "agent_error",
            data: {
              agentType: result.agentType,
              agentName: illustratorFailureName,
              retryTarget: "illustration",
              error:
                "The agent ran but did not produce an image prompt. Try again, or adjust its prompt template so it always returns a prompt when an image is requested.",
            },
          });
        }
      } catch (illErr) {
        assertRetryActive();
        logger.error(illErr, "[retry-agents] Illustrator image generation failed");
        assertRetryActive();
        sendSseEvent(reply, {
          type: "agent_error",
          data: {
            // Attribute the failure to the agent that actually ran — a custom
            // agent's snapshot failure must not be reported as the Illustrator.
            agentType: result.agentType,
            agentName: illustratorFailureName,
            retryTarget: "illustration",
            error: illErr instanceof Error ? illErr.message : "Image generation failed",
          },
        });
      } finally {
        galleryImages.cleanup();
      }
    } else if (needsForcedSnapshotFallback(forceImageGeneration === true, result)) {
      // Snapshot button (#4682): the forced agent SUCCEEDED without a usable
      // image_prompt payload (different result type, or null data), so nothing
      // above surfaces the outcome — without this the camera press would be a
      // silent no-op. Failed results already reach the client via agent_result.
      const forcedAgent = resolvedAgents.find((agent) => agent.resolved.id === result.agentId);
      if (forcedAgent && forcedAgent.resolved.type !== "illustrator") {
        assertRetryActive();
        sendSseEvent(reply, {
          type: "agent_error",
          data: {
            agentType: result.agentType,
            agentName: forcedAgent.cfg.name ?? "Agent",
            retryTarget: "illustration",
            error:
              "The agent completed without producing an image prompt. Check that its result type is set to Image Prompt and that its template returns a prompt when an image is requested.",
          },
        });
      }
    }
  }

  assertRetryActive();
  const illustratorResult = sortedResults.find(
    (result) =>
      result.success &&
      result.type === "image_prompt" &&
      result.data &&
      typeof result.data === "object" &&
      (result.agentType === "illustrator" ||
        resolvedAgents.some((entry) => entry.resolved.id === result.agentId && entry.resolved.type === "illustrator")),
  );
  const resultEntry = illustratorResult
    ? resolvedAgents.find((entry) => entry.resolved.id === illustratorResult.agentId)
    : null;
  const illustratorEntry = illustratorResult
    ? resultEntry?.resolved.type === "illustrator"
      ? resultEntry
      : resolvedAgents.find((entry) => entry.resolved.type === "illustrator")
    : null;
  if (
    illustratorResult &&
    illustratorEntry &&
    shouldRetryIllustratorTarget(illustratorRetryTargets, "background") &&
    (isManualIllustratorBackgroundRequest ||
      illustratorBackgroundGenerationEnabled((chat as { mode?: unknown }).mode, chatMeta))
  ) {
    const backgroundAtDecision =
      typeof chatMeta.background === "string" && chatMeta.background.trim() ? chatMeta.background.trim() : null;
    try {
      const freshChat = await chats.getById(chatId);
      assertRetryActive();
      const freshMeta = parseExtra(freshChat?.metadata) as Record<string, unknown>;
      const backgroundBeforeGeneration =
        typeof freshMeta.background === "string" && freshMeta.background.trim() ? freshMeta.background.trim() : null;
      if (backgroundBeforeGeneration !== backgroundAtDecision) {
        logger.info(
          "[retry-agents/illustrator-background] Skipping automatic background because the active background changed after the Illustrator decision",
        );
        return;
      }
      // The pinned picture may already have been the stored one, so the check above can't see the pin.
      if (retryPinAppliedThisTurn) {
        logger.info("[retry-agents/illustrator-background] Skipping automatic background: a pinned place shows here");
        return;
      }

      const latestSnapshot = await loadRetryTargetGameStateSnapshot();
      assertRetryActive();
      const latestGameState = latestSnapshot
        ? parseGameStateRow(latestSnapshot as Record<string, unknown>)
        : agentContext.gameState;
      const illData = illustratorResult.data as Record<string, unknown>;
      const requestedBackground =
        isManualIllustratorBackgroundRequest || illustratorRequestedBackground(illData.generateBackground);
      const trackerLocationChanged = illustratorTrackerLocationChanged(
        agentContext.gameState?.location,
        latestGameState?.location,
      );
      if (!requestedBackground && !trackerLocationChanged) return;
      const backgroundDecisionReason = isManualIllustratorBackgroundRequest
        ? "Manual Gallery background request"
        : requestedBackground
          ? typeof illData.reason === "string"
            ? illData.reason
            : undefined
          : `Tracker location changed from ${agentContext.gameState?.location || "an unspecified location"} to ${latestGameState?.location}.`;
      if (trackerLocationChanged && !requestedBackground) {
        logger.info(
          '[retry-agents/illustrator-background] Tracker location changed from "%s" to "%s"; generating despite a false Illustrator background decision',
          agentContext.gameState?.location || "(none)",
          latestGameState?.location,
        );
      }
      const backgroundArgs = {
        db: app.db,
        chatId,
        chatName: chat.name,
        chatMode: ((chat as { mode?: unknown }).mode === "game" ? "game" : "roleplay") as "game" | "roleplay",
        chatMetadata: freshMeta,
        currentBackground:
          backgroundBeforeGeneration ??
          (typeof agentContext.memory._illustratorCurrentBackground === "string"
            ? agentContext.memory._illustratorCurrentBackground
            : null),
        illustratorAgent: illustratorEntry.resolved,
        assistantResponse: agentContext.mainResponse ?? "",
        decisionReason: backgroundDecisionReason,
        gameState: latestGameState,
        recentMessages: agentContext.recentMessages,
        force: isManualIllustratorBackgroundRequest,
        signal: agentContext.signal,
        debugLog: (message: string, ...values: unknown[]) =>
          logDebugOverride(debugMode || isDebugAgentsEnabled(), message, ...values),
      };
      if (isManualIllustratorBackgroundRequest && reviewImagePromptsBeforeSend && !illustratorPromptReviewOverride) {
        const preview = await previewIllustratorSceneBackground(backgroundArgs);
        assertRetryActive();
        sendSseEvent(reply, {
          type: "image_prompt_review",
          data: {
            chatId,
            item: {
              id: "roleplay-scene-background",
              kind: "background",
              title: "Scene background",
              prompt: preview.prompt,
              ...(preview.negativePrompt ? { negativePrompt: preview.negativePrompt } : {}),
              width: preview.width,
              height: preview.height,
            },
            resultData: { ...illData, generateBackground: true, backgroundPlan: preview.plan },
          },
        });
        return;
      }

      const generated = await generateIllustratorSceneBackground({
        ...backgroundArgs,
        planOverride: illustratorPromptReviewOverride
          ? (parseIllustratorBackgroundPlan(illData.backgroundPlan) ?? undefined)
          : undefined,
        promptOverride: illustratorPromptReviewOverride?.prompt,
        negativePromptOverride: illustratorPromptReviewOverride?.negativePrompt,
      });
      assertRetryActive();

      const chatAfterGeneration = await chats.getById(chatId);
      assertRetryActive();
      const metaAfterGeneration = parseExtra(chatAfterGeneration?.metadata) as Record<string, unknown>;
      const backgroundAfterGeneration =
        typeof metaAfterGeneration.background === "string" && metaAfterGeneration.background.trim()
          ? metaAfterGeneration.background.trim()
          : null;
      if (backgroundAfterGeneration !== backgroundAtDecision) {
        logger.info(
          "[retry-agents/illustrator-background] Saved %s without activating it because the background changed during generation",
          generated.filename,
        );
        return;
      }

      assertRetryActive();
      await chats.patchMetadata(chatId, { background: generated.filename });
      assertRetryActive();
      sendSseEvent(reply, {
        type: "agent_result",
        data: {
          agentType: "illustrator",
          agentName: illustratorEntry.cfg?.name ?? illustratorEntry.resolved.name ?? "Illustrator",
          resultType: "background_change",
          data: {
            chosen: generated.filename,
            generated: true,
            location: generated.locationName,
            reason: generated.reason,
            tags: generated.tags,
          },
          success: true,
          error: null,
          chatId,
          messageId: retryMessageId || null,
          swipeIndex: retryMessageId ? retrySwipeIndex : null,
          generationId,
        },
      });
      logger.info(
        '[retry-agents/illustrator-background] Generated and activated "%s" for %s',
        generated.filename,
        generated.locationName,
      );
    } catch (backgroundError) {
      assertRetryActive();
      logger.error(backgroundError, "[retry-agents/illustrator-background] Automatic scene background failed");
      assertRetryActive();
      sendSseEvent(reply, {
        type: "agent_error",
        data: {
          agentType: "illustrator",
          agentName: illustratorEntry.cfg?.name ?? illustratorEntry.resolved.name ?? "Illustrator",
          retryTarget: "background",
          error: `Background generation failed: ${
            backgroundError instanceof Error ? backgroundError.message : String(backgroundError)
          }`,
        },
      });
    }
  }
}

export type ActiveAgentRun = {
  abortController: AbortController;
  /** Cancels only agent work when the main response shares this run. */
  agentAbortController?: AbortController;
  backendUrl: string | null;
  messageId: string | null;
  swipeIndex: number | null;
  /** #9999: a retry that has read the chat but not yet named its message and swipe; a swipe delete waits for it. */
  targetPending?: boolean;
  /** #10413: a Conversation reply's presence waits, which Reply now and Reply all end early. */
  presenceSkips?: ConversationPresenceSkips;
  /** #10955: the id the client gave this run; a Stop that sends another id leaves it running. */
  stopId?: string;
};

export async function runRetrySetupPhase<T>(signal: AbortSignal, operation: () => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  const result = await operation();
  signal.throwIfAborted();
  return result;
}

/** The most people one manual illustration can name, and the longest name. */
const ILLUSTRATOR_CHARACTER_NAMES_MAX = 12;
const ILLUSTRATOR_CHARACTER_NAME_MAX_LENGTH = 100;

/**
 * The names `/illustrate characters="…"` picked, trimmed and de-duplicated. `undefined` when none were given; `null`
 * (a 400) when the value is not a list of at most 12 non-empty strings of at most 100 characters.
 */
export function parseIllustratorCharacterNames(raw: unknown): string[] | undefined | null {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw) || raw.length > ILLUSTRATOR_CHARACTER_NAMES_MAX) return null;
  const names: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") return null;
    const name = entry.trim();
    if (!name || name.length > ILLUSTRATOR_CHARACTER_NAME_MAX_LENGTH) return null;
    if (!names.some((existing) => existing.toLowerCase() === name.toLowerCase())) names.push(name);
  }
  return names.length > 0 ? names : undefined;
}

/**
 * A Guided CYOA re-roll's direction, trimmed and bounded like `illustratorRequest`. `undefined` when none was typed;
 * `null` (a 400) when the value is not a string or the retry re-rolls anything besides the CYOA choices, because an
 * agent batched with CYOA shares its prompt and would read the guidance too.
 */
export function parseCyoaGuidance(raw: unknown, agentTypes: readonly string[]): string | undefined | null {
  if (raw === undefined) return undefined;
  if (typeof raw !== "string" || agentTypes.length !== 1 || agentTypes[0] !== "cyoa") return null;
  return raw.trim().slice(0, 2000) || undefined;
}

export async function registerRetryAgentsRoute(
  app: FastifyInstance,
  activeCustomLorebookReadBehindRuns: Set<string>,
  activeAgentRuns: Map<string, Set<ActiveAgentRun>>,
) {
  const chats = createChatsStorage(app.db);
  const conns = createConnectionsStorage(app.db);
  const chars = createCharactersStorage(app.db);
  const agentsStore = createAgentsStorage(app.db);
  const gameStateStore = createGameStateStorage(app.db);
  const lorebooksStore = createLorebooksStorage(app.db);
  const customToolsStore = createCustomToolsStorage(app.db);
  const presets = createPromptsStorage(app.db);

  app.post<{
    Body: {
      chatId: string;
      agentTypes: string[];
      streaming?: boolean;
      debugMode?: boolean;
      /** Background currently displayed on the active chat surface. */
      currentBackground?: string | null;
      /** Serialize Roleplay Illustrator provider calls when enabled. */
      queueImageGenerationRequests?: boolean;
      /** Pause a manual Illustrator retry after prompt compilation so the client can review it. */
      reviewImagePromptsBeforeSend?: boolean;
      /** Override prompt modes for this retry without changing the chat's saved selections. */
      agentPromptTemplateIds?: unknown;
      /** Resume a reviewed Illustrator retry without running the Illustrator LLM a second time. */
      illustratorPromptReviewOverride?: unknown;
      /** Limit an Illustrator retry to visual jobs that failed in the original run. */
      illustratorRetryTargets?: unknown;
      /** Draw the Illustrator picture only, never a clip: Roleplay /video animates it afterwards. */
      illustratorStillOnly?: boolean;
      /** Inclusive stored-message IDs selected by /illustrate range=N-M. */
      illustratorMessageRange?: unknown;
      /** Scene guidance from /illustrate template=…: the manual prompt writer depicts it. */
      illustratorRequest?: unknown;
      /** Who /illustrate characters="…" picked: the manual prompt writer depicts only these people. */
      illustratorCharacterNames?: unknown;
      /** Force image generation for retried custom image agents' results (snapshot button, #4682). */
      forceImageGeneration?: boolean;
      lorebookKeeperBackfill?: boolean;
      customLorebookBackfill?: boolean;
      /** When set, scope history and game state to this assistant message (as at original generation), not the latest turn. */
      forMessageId?: string;
      /**
       * Prose for Beholder to read instead of the chat's recent messages.
       *
       * The operator typing a correction — "her sword is broken" — rather than waiting
       * for the story to say it. Runs through this route rather than a route of its own
       * so it inherits connection resolution, the local model slot, prompt selection and
       * the state merge, all of which would otherwise have to be duplicated.
       */
      beholderDirective?: string;
      musicPlayerSource?: MusicPlayerSource;
      musicPlayerEnabled?: boolean;
      /** Secret Plot re-run mode: full = refresh arc+turn data, turn_only = preserve arc and refresh only turn guidance. */
      secretPlotRerollMode?: "full" | "turn_only";
      /** The player's direction for a Guided CYOA re-roll. */
      cyoaGuidance?: unknown;
    };
  }>("/retry-agents", async (request, reply) => {
    const {
      chatId,
      agentTypes,
      streaming = true,
      debugMode = false,
      currentBackground: requestedCurrentBackground,
      queueImageGenerationRequests = true,
      reviewImagePromptsBeforeSend = false,
      agentPromptTemplateIds,
      illustratorPromptReviewOverride: rawIllustratorPromptReviewOverride,
      illustratorRetryTargets: rawIllustratorRetryTargets,
      illustratorStillOnly = false,
      illustratorMessageRange,
      illustratorRequest: rawIllustratorRequest,
      illustratorCharacterNames: rawIllustratorCharacterNames,
      forceImageGeneration = false,
      lorebookKeeperBackfill = false,
      customLorebookBackfill = false,
      forMessageId,
      beholderDirective,
      musicPlayerSource = "spotify",
      musicPlayerEnabled = true,
      secretPlotRerollMode,
      cyoaGuidance: rawCyoaGuidance,
    } = request.body;
    const illustratorPromptReviewOverride = rawIllustratorPromptReviewOverride
      ? parseIllustratorPromptReviewOverride(rawIllustratorPromptReviewOverride)
      : null;
    const illustratorRetryTargets = parseIllustratorRetryTargets(rawIllustratorRetryTargets);
    if (!chatId || !agentTypes?.length) {
      return reply.status(400).send({ error: "chatId and agentTypes are required" });
    }
    if (rawIllustratorPromptReviewOverride && !illustratorPromptReviewOverride) {
      return reply.status(400).send({ error: "Invalid Illustrator prompt review override" });
    }
    if (illustratorRetryTargets === null) {
      return reply.status(400).send({ error: "Invalid Illustrator retry targets" });
    }
    if (illustratorRetryTargets && !agentTypes.includes("illustrator")) {
      return reply.status(400).send({ error: "Illustrator retry targets require an Illustrator retry" });
    }
    if (typeof illustratorStillOnly !== "boolean" || (illustratorStillOnly && !agentTypes.includes("illustrator"))) {
      return reply.status(400).send({ error: "illustratorStillOnly requires an Illustrator retry" });
    }
    // Trimmed and bounded once, here, so neither call site has to remember to.
    const sanitisedDirective =
      typeof beholderDirective === "string" && beholderDirective.trim()
        ? beholderDirective.trim().slice(0, 2000)
        : undefined;

    if (customLorebookBackfill && (agentTypes.length !== 1 || lorebookKeeperBackfill || forMessageId)) {
      return reply.status(400).send({ error: "Custom lorebook backfill requires exactly one custom agent" });
    }
    const isManualIllustratorBackgroundRequest = isExclusiveIllustratorRetryTarget(
      illustratorRetryTargets,
      "background",
    );
    const isManualIllustratorImageRequest = isExclusiveIllustratorRetryTarget(illustratorRetryTargets, "illustration");

    if (
      illustratorMessageRange !== undefined &&
      (!Array.isArray(illustratorMessageRange) ||
        illustratorMessageRange.length !== 2 ||
        !illustratorMessageRange.every((id) => typeof id === "string" && id.trim()) ||
        agentTypes.length !== 1 ||
        agentTypes[0] !== "illustrator" ||
        !isManualIllustratorImageRequest ||
        forMessageId ||
        lorebookKeeperBackfill ||
        customLorebookBackfill)
    ) {
      return reply.status(400).send({ error: "Invalid Illustrator message range" });
    }
    if (
      rawIllustratorRequest !== undefined &&
      (typeof rawIllustratorRequest !== "string" || !isManualIllustratorImageRequest)
    ) {
      return reply.status(400).send({ error: "Invalid Illustrator request" });
    }
    // Trimmed and bounded like beholderDirective.
    const illustratorRequest =
      typeof rawIllustratorRequest === "string" ? rawIllustratorRequest.trim().slice(0, 2000) || undefined : undefined;
    const illustratorCharacterNames = parseIllustratorCharacterNames(rawIllustratorCharacterNames);
    if (
      illustratorCharacterNames === null ||
      (illustratorCharacterNames && (!isManualIllustratorImageRequest || illustratorPromptReviewOverride))
    ) {
      return reply.status(400).send({ error: "Invalid Illustrator character names" });
    }
    const cyoaGuidance = parseCyoaGuidance(rawCyoaGuidance, agentTypes);
    if (cyoaGuidance === null) {
      return reply.status(400).send({ error: "Invalid CYOA guidance" });
    }

    startSseReply(reply, { "X-Accel-Buffering": "no" });

    // Illustrator saves its output to the chat even if the mobile tab disappears.
    // Explicit Stop still cancels through activeAgentRuns; other retries retain
    // their existing disconnect cancellation.
    const preserveIllustratorOnDisconnect = agentTypes.every((agentType) => agentType === "illustrator");
    const abortController = new AbortController();
    const assertRetrySetupActive = () => abortController.signal.throwIfAborted();
    const notifyFallback = createReplyFallbackNotifier(reply);
    const onFallback: typeof notifyFallback = (notice) => {
      if (!abortController.signal.aborted) notifyFallback(notice);
    };
    const activeAgentRun: ActiveAgentRun = {
      abortController,
      backendUrl: null,
      messageId: null,
      swipeIndex: null,
      targetPending: true,
    };
    const runs = activeAgentRuns.get(chatId) ?? new Set<ActiveAgentRun>();
    runs.add(activeAgentRun);
    activeAgentRuns.set(chatId, runs);
    const generationId = crypto.randomUUID();
    const customLorebookReadBehindRunKeys = new Set<string>();
    let clientDisconnected = false;
    const stopSseKeepalive = startSseKeepalive(reply);
    const onClientClose = () => {
      clientDisconnected = true;
      if (!preserveIllustratorOnDisconnect) abortController.abort();
    };
    reply.raw.on("close", onClientClose);

    try {
      const chat = await runRetrySetupPhase(abortController.signal, () => chats.getById(chatId));
      if (!chat) {
        throw new Error("Chat not found");
      }

      const chatMeta = parseExtra(chat.metadata);
      const currentBackgroundSource =
        requestedCurrentBackground !== undefined ? requestedCurrentBackground : chatMeta.background;
      const currentBackground =
        typeof currentBackgroundSource === "string" && currentBackgroundSource.trim()
          ? currentBackgroundSource.trim()
          : null;
      const requireAgentWriteApproval = agentWriteApprovalRequired(chatMeta);
      const allMessages = await runRetrySetupPhase(abortController.signal, () => chats.listMessages(chatId));
      let startIdx = 0;
      for (let index = allMessages.length - 1; index >= 0; index--) {
        const extra = parseExtra(allMessages[index]!.extra);
        if (extra.isConversationStart) {
          startIdx = index;
          break;
        }
      }
      let recentMessages = startIdx > 0 ? allMessages.slice(startIdx) : allMessages;
      let lastAssistant = [...recentMessages].reverse().find((message: any) => message.role === "assistant");
      let historicalGameStateAnchor: { messageId: string; swipeIndex: number } | null = null;
      let preGenerationRecentMessages: any[] | null = null;
      let preGenerationGameStateAnchor: { messageId: string; swipeIndex: number } | null = null;

      if (forMessageId) {
        const anchor = allMessages.find((m) => m.id === forMessageId);
        if (!anchor || anchor.role !== "assistant") {
          throw new Error("forMessageId must refer to an assistant message in this chat");
        }
        const anchorIdx = allMessages.findIndex((m) => m.id === forMessageId);
        if (anchorIdx < startIdx) {
          throw new Error("Anchor message is before the conversation start marker");
        }
        preGenerationRecentMessages = allMessages.slice(startIdx, anchorIdx);
        recentMessages = allMessages.slice(startIdx, anchorIdx + 1);
        lastAssistant = anchor;
        historicalGameStateAnchor = {
          messageId: anchor.id,
          swipeIndex: anchor.activeSwipeIndex ?? 0,
        };
      }

      if (Array.isArray(illustratorMessageRange)) {
        if (chat.mode !== "roleplay") throw new Error("Illustrator message ranges require Roleplay mode");
        const first = allMessages.findIndex((message) => message.id === illustratorMessageRange[0]);
        const last = allMessages.findIndex((message) => message.id === illustratorMessageRange[1]);
        if (first < 0 || last < first || last - first >= 200) {
          throw new Error("Choose an existing message or a range of up to 200 messages in this chat");
        }
        // An explicit historical range may precede the current conversation/Advanced Memory boundary.
        recentMessages = allMessages.slice(first, last + 1);
      }

      const unfilteredRecentMessages = recentMessages;

      const supportsHiddenFromAI = chat.mode === "conversation" || chat.mode === "roleplay";
      if (supportsHiddenFromAI) {
        recentMessages = recentMessages.filter((message: any) => !isMessageHiddenFromAI(message));
        if (preGenerationRecentMessages) {
          preGenerationRecentMessages = preGenerationRecentMessages.filter(
            (message: any) => !isMessageHiddenFromAI(message),
          );
        }
        if (!forMessageId) {
          lastAssistant = [...recentMessages].reverse().find((message: any) => message.role === "assistant");
        }
      }
      const preGenerationLastAssistant = preGenerationRecentMessages
        ? [...preGenerationRecentMessages].reverse().find((message: any) => message.role === "assistant")
        : null;
      if (preGenerationLastAssistant) {
        preGenerationGameStateAnchor = {
          messageId: preGenerationLastAssistant.id,
          swipeIndex: preGenerationLastAssistant.activeSwipeIndex ?? 0,
        };
      }
      const rangeTarget = illustratorMessageRange ? recentMessages.at(-1) : undefined;
      if (illustratorMessageRange) {
        if (!rangeTarget) throw new Error("The selected range has no messages visible to the AI");
        historicalGameStateAnchor = lastAssistant ? resolveVisibleGameStateAnchor([lastAssistant]) : null;
      }
      let retryMessageId = rangeTarget?.id ?? lastAssistant?.id ?? "";
      let retrySwipeIndex = (rangeTarget ?? lastAssistant)?.activeSwipeIndex ?? 0;
      activeAgentRun.messageId = retryMessageId || null;
      activeAgentRun.swipeIndex = retryMessageId ? retrySwipeIndex : null;
      // A backfill names its own, earlier target from this same read below; until then a swipe delete waits.
      if (!customLorebookBackfill) activeAgentRun.targetPending = false;

      const activeMusicPlayerSource =
        musicPlayerEnabled === false ? null : normalizeMusicPlayerSource(musicPlayerSource);
      const customAgentImportPolicy = await runRetrySetupPhase(abortController.signal, () =>
        getCustomAgentImportPolicy(app.db),
      );
      const managedParameterDefinitions = await runRetrySetupPhase(abortController.signal, async () =>
        parseManagedGenerationParameterDefinitions(
          await createAppSettingsStorage(app.db).get(CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY),
        ),
      );
      const { conn, enabledConfigs, resolvedAgents, warnings } = await runRetrySetupPhase(abortController.signal, () =>
        resolveRetryAgents({
          agentTypes,
          // Gallery Illustrate and Background are one-off runs, so neither needs Illustrator added to the chat.
          manualIllustration:
            (isManualIllustratorImageRequest || isManualIllustratorBackgroundRequest) &&
            agentTypes.length === 1 &&
            agentTypes[0] === "illustrator",
          chat,
          conns,
          agentsStore,
          agentPromptTemplateIds,
          activeMusicPlayerSource,
          allowExternalAgentImports: customAgentImportPolicy.enabled,
          managedParameterDefinitions,
          onFallback,
        }),
      );
      if (illustratorMessageRange) {
        for (const entry of resolvedAgents) {
          entry.resolved.settings = { ...entry.resolved.settings, contextSize: recentMessages.length };
        }
      }
      let customLorebookBackfillTarget: { agentConfigId: string; messageId: string; swipeIndex: number } | null = null;
      if (customLorebookBackfill) {
        const entry = resolvedAgents[0];
        if (!entry || resolvedAgents.length !== 1 || !customAgentUsesLorebookBackfill(entry.resolved)) {
          throw new Error("This custom agent is not configured for lorebook history backfill");
        }
        const settings = getCustomLorebookBackfillSettings(entry.resolved.settings);
        const memory = await runRetrySetupPhase(abortController.signal, () =>
          agentsStore.getMemory(entry.resolved.id, chatId),
        );
        const cursor =
          typeof memory[CUSTOM_LOREBOOK_BACKFILL_CURSOR_KEY] === "string"
            ? (memory[CUSTOM_LOREBOOK_BACKFILL_CURSOR_KEY] as string)
            : null;
        const chunk = getCustomLorebookBackfillChunk(
          recentMessages,
          getCustomLorebookReadBehindMessages(entry.resolved.settings),
          cursor,
          settings.chunkSize,
          unfilteredRecentMessages,
        );
        if (!chunk) {
          sendSseEvent(reply, {
            type: "custom_lorebook_backfill_empty",
            data: { agentType: entry.resolved.type },
          });
          sendSseEvent(reply, { type: "done", data: "" });
          return;
        }
        const runKey = customLorebookReadBehindRunKey(chatId, entry.resolved.id, chunk.target.id);
        if (!tryClaimCustomLorebookReadBehindRun(activeCustomLorebookReadBehindRuns, runKey)) {
          throw new Error("This custom agent backfill chunk is already running");
        }
        customLorebookReadBehindRunKeys.add(runKey);
        recentMessages = chunk.messages;
        lastAssistant = chunk.target;
        retryMessageId = chunk.target.id;
        retrySwipeIndex = chunk.target.activeSwipeIndex ?? 0;
        activeAgentRun.messageId = retryMessageId;
        activeAgentRun.swipeIndex = retrySwipeIndex;
        activeAgentRun.targetPending = false;
        historicalGameStateAnchor = resolveLorebookKeeperRetryAnchor(chunk.target);
        entry.resolved.settings = {
          ...entry.resolved.settings,
          contextSize: Math.max(1, chunk.messages.length),
        };
        customLorebookBackfillTarget = {
          agentConfigId: entry.resolved.id,
          ...resolveLorebookKeeperRetryAnchor(chunk.target),
        };
      }
      const lorebookGenerationTriggers = resolveRetryLorebookGenerationTriggers(
        recentMessages,
        rangeTarget ?? lastAssistant,
        chat.mode,
      );
      const chatMode = ((chat as { mode?: ChatMode }).mode ?? "conversation") as ChatMode;
      const retryWrapFormat = await runRetrySetupPhase(abortController.signal, () =>
        resolveRetryAgentWrapFormat({
          chat,
          chatMode,
          conn,
          presets,
        }),
      );
      const secretPlotDirectorRetry =
        secretPlotRerollMode && resolvedAgents.find((entry) => entry.resolved.type === "director");
      if (secretPlotDirectorRetry) {
        secretPlotDirectorRetry.resolved = buildDirectorSecretPlotAgent(secretPlotDirectorRetry.resolved);
      }
      const cyoaAgentWillRun = resolvedAgents.some((e) => e.resolved.type === "cyoa");
      const retryPersonaContext = await runRetrySetupPhase(abortController.signal, () =>
        resolvePersonaContext(chars, chat),
      );
      const retryContextArgs: Parameters<typeof buildRetryAgentContext>[0] = {
        selectedTargetMessage: rangeTarget ?? lastAssistant,
        signal: abortController.signal,
        lorebookGenerationTriggers,
        cyoaAgentWillRun,
        cyoaGuidance,
        chatId,
        beholderDirective: sanitisedDirective,
        historicalAnchorId: rangeTarget?.id ?? forMessageId ?? null,
        db: app.db,
        chat,
        chatMeta: illustratorMessageRange
          ? { ...chatMeta, attachSummariesToAgents: false, semanticSummaryRetrievalEnabled: false }
          : chatMeta,
        currentBackground,
        recentMessages,
        resolvedAgents: resolvedAgents.map((entry) => entry.resolved),
        lastAssistant,
        chars,
        personaContext: retryPersonaContext,
        gameStateStore,
        lorebooksStore,
        streaming,
        wrapFormat: retryWrapFormat,
        forceIllustratorBackgroundGeneration: isManualIllustratorBackgroundRequest,
        forceCustomImageGeneration: forceImageGeneration === true,
        illustratorStillOnly,
        historicalGameStateAnchor,
        useLatestGameStateFallback: !illustratorMessageRange,
      };
      const buildContext = (overrides: Partial<typeof retryContextArgs> = {}) =>
        runRetrySetupPhase(abortController.signal, () => buildRetryAgentContext({ ...retryContextArgs, ...overrides }));
      const agentContextResult = await buildContext();
      const agentContext = agentContextResult.agentContext;
      agentContext.signal = abortController.signal;
      // Lorebook Keeper and read-behind runs read whispers too (#7430).
      const agentWhisperNames = agentContextResult.agentWhisperNames;
      const agentHistory = agentWhisperNames
        ? recentMessages.map((message: any) => ({
            ...message,
            content: roleplayAgentText(message.content, message, agentWhisperNames),
          }))
        : recentMessages;
      const buildHistoricalContext = async (
        baseContext: AgentContext,
        messages: any[],
        targetId: string,
        entries: ResolvedRetryAgent[],
      ): Promise<AgentContext | null> => {
        const context = buildHistoricalLorebookKeeperContext(baseContext, messages, targetId);
        const referenceAgents = entries.filter(
          (entry) =>
            entry.resolved.settings.chatLorebookAttachmentEnabled === true ||
            (!isBuiltInAgentType(entry.resolved.type) &&
              entry.resolved.settings.triggerLorebooksForAgentCalls === true),
        );
        if (!context || referenceAgents.length === 0 || targetId === (rangeTarget ?? lastAssistant)?.id) return context;
        const targetIndex = recentMessages.findIndex((message: any) => message.id === targetId);
        if (targetIndex < 0) throw new Error("Historical reference target is outside the retry history");
        const target = recentMessages[targetIndex]!;
        // Reuse historical identity/macros/state and scanning; keep the established tools/effects/memory context.
        // The returned local macro variables are intentionally not persisted a second time.
        const prepared = await buildContext({
          selectedTargetMessage: target,
          lorebookGenerationTriggers: resolveRetryLorebookGenerationTriggers(recentMessages, target, chat.mode),
          recentMessages: recentMessages.slice(0, targetIndex + 1),
          resolvedAgents: referenceAgents.map((entry) => entry.resolved),
          lastAssistant: target,
          historicalAnchorId: target.id,
          historicalGameStateAnchor: resolveLorebookKeeperRetryAnchor(target),
          useLatestGameStateFallback: false,
          cyoaAgentWillRun: false,
        });
        context.triggeredLorebookEntriesByAgentId = prepared.agentContext.triggeredLorebookEntriesByAgentId;
        return context;
      };
      const hasPreGenerationRetries = resolvedAgents.some((entry) => entry.resolved.phase === "pre_generation");
      const preGenerationAgentContextResult =
        hasPreGenerationRetries && preGenerationRecentMessages
          ? await runRetrySetupPhase(abortController.signal, () =>
              buildRetryAgentContext({
                selectedTargetMessage: rangeTarget ?? lastAssistant,
                signal: abortController.signal,
                lorebookGenerationTriggers,
                cyoaAgentWillRun: false,
                beholderDirective: sanitisedDirective,
                chatId,
                db: app.db,
                chat,
                chatMeta,
                currentBackground,
                recentMessages: preGenerationRecentMessages,
                resolvedAgents: resolvedAgents.map((entry) => entry.resolved),
                lastAssistant: null,
                chars,
                personaContext: retryPersonaContext,
                gameStateStore,
                lorebooksStore,
                streaming,
                wrapFormat: retryWrapFormat,
                forceIllustratorBackgroundGeneration: isManualIllustratorBackgroundRequest,
                forceCustomImageGeneration: forceImageGeneration === true,
                illustratorStillOnly,
                historicalGameStateAnchor: preGenerationGameStateAnchor,
                useLatestGameStateFallback: false,
              }),
            )
          : null;
      const preGenerationAgentContext = preGenerationAgentContextResult?.agentContext ?? null;
      if (preGenerationAgentContext) preGenerationAgentContext.signal = abortController.signal;
      await runRetrySetupPhase(abortController.signal, () =>
        persistRetryMacroVariables(
          chats,
          chatId,
          agentContextResult.initialMacroVariables,
          agentContextResult.macroVariables,
          abortController.signal,
        ),
      );
      if (preGenerationAgentContextResult) {
        await runRetrySetupPhase(abortController.signal, () =>
          persistRetryMacroVariables(
            chats,
            chatId,
            preGenerationAgentContextResult.initialMacroVariables,
            preGenerationAgentContextResult.macroVariables,
            abortController.signal,
          ),
        );
      }

      // Decision statements in the retried agents' templates (#6569), asked the way the
      // live turn asked them: pre-generation agents read the chat before the reply, the
      // others read it with the reply, and a turn already asked keeps its answers.
      await runRetrySetupPhase(abortController.signal, async () => {
        try {
          const decisionSettings = createAppSettingsStorage(app.db);
          const decisionModelId =
            (await decisionSettings.get(DECISION_SETTINGS_KEYS.localDefault)) ??
            (await conns.getDefaultForDecision())?.id ??
            null;
          const limit = parseDecisionPromptQuestionLimit(
            await decisionSettings.get(DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY),
          );
          let backend: Awaited<ReturnType<typeof resolveDecisionBackend>> | undefined;
          const getBackend = async () =>
            (backend ??= await resolveDecisionBackend(
              {
                getLocalDefault: () => decisionSettings.get(DECISION_SETTINGS_KEYS.localDefault),
                getThinkingPreGeneration: async () =>
                  (await decisionSettings.get(DECISION_SETTINGS_KEYS.thinkingPreGeneration)) === "true",
                getDefaultConnection: () => conns.getDefaultForDecision(),
                getConnectionWithKey: (id) => conns.getWithKey(id),
                debugMode,
              },
              abortController.signal,
            ));
          const toDecisionMessages = (messages: any[], context: AgentContext): DecisionMessage[] =>
            messages.map((message) => ({
              role: message.role,
              name:
                message.role === "user"
                  ? retryPersonaContext.personaName
                  : (context.characters.find((character) => character.id === message.characterId)?.name ?? "Narrator"),
              content: typeof message.content === "string" ? message.content : "",
            }));
          const retried = resolvedAgents.map((entry) => entry.resolved);
          const answer = (
            agents: ResolvedAgent[],
            context: AgentContext,
            messages: any[],
            turnId: string | null,
            afterReply: boolean,
          ) =>
            answerAgentTemplateDecisions({
              agents: agents.map((agent) => ({
                template: effectiveAgentPromptTemplate(agent),
                settings: agent.settings,
              })),
              macroContext: buildAgentPromptMacroContext(context),
              messages: toDecisionMessages(messages, context),
              turnId,
              chatId,
              decisionModelId,
              limit,
              getBackend,
              afterReply,
            });
          if (preGenerationAgentContext && preGenerationRecentMessages) {
            // Asked like the live turn asked them, before the reply: the same key, and a
            // reasoning model holds off unless the user opted into waiting for it.
            preGenerationAgentContext.decisions = await answer(
              retried.filter((agent) => agent.phase === "pre_generation"),
              preGenerationAgentContext,
              preGenerationRecentMessages,
              latestTurnDecisionId(preGenerationRecentMessages),
              false,
            );
          }
          agentContext.decisions = await answer(
            preGenerationAgentContext ? retried.filter((agent) => agent.phase !== "pre_generation") : retried,
            agentContext,
            recentMessages,
            lastAssistant
              ? replyDecisionTurnId(
                  lastAssistant.id,
                  typeof lastAssistant.content === "string" ? lastAssistant.content : "",
                )
              : latestTurnDecisionId(recentMessages),
            true,
          );
        } catch (error) {
          // A Decision model that cannot start or answer never fails the retry: its
          // statements read as no, as they do on a live turn.
          if (abortController.signal.aborted) throw error;
          logger.warn(error, "[retry-agents] Decision answers unavailable for chat %s; they read as no", chatId);
        }
      });

      const activeLorebookIds = Array.isArray(chatMeta.activeLorebookIds)
        ? chatMeta.activeLorebookIds.filter(
            (value): value is string => typeof value === "string" && value.trim().length > 0,
          )
        : [];
      const lorebookScopeExclusions = resolveLorebookScopeExclusions(chatMode, chatMeta, { chatId });
      const phaseToolInputs = resolveRetryAgentPhaseToolInputs({
        requestBody: request.body as unknown as Record<string, unknown>,
        agentContext,
        preGenerationAgentContext,
        selectedTargetMessage: rangeTarget ?? lastAssistant,
      });
      const attachAgentTools = async (entries: ResolvedRetryAgent[], toolInputs: RetryAgentPhaseToolInputs) => {
        assertRetrySetupActive();
        if (entries.length === 0) return;
        const context = toolInputs.agentContext;
        const toolAgents = entries.map((entry) => entry.resolved);
        if (customLorebookBackfill) {
          for (const agent of toolAgents) {
            const enabledTools = Array.isArray(agent.settings.enabledTools) ? agent.settings.enabledTools : [];
            agent.settings = {
              ...agent.settings,
              enabledTools: enabledTools.filter((toolName) => toolName === "save_lorebook_entry"),
              // Every round saves an entry, so a chunk with many to save gets the rounds for them.
              toolRounds: LOREBOOK_BACKFILL_MAX_TOOL_ROUNDS,
            };
          }
        }
        if (activeMusicPlayerSource === null) {
          const spotifyToolNames = new Set(DEFAULT_AGENT_TOOLS.spotify ?? []);
          for (const agent of toolAgents) {
            const enabledTools = Array.isArray(agent.settings.enabledTools) ? agent.settings.enabledTools : [];
            agent.settings = {
              ...agent.settings,
              enabledTools: enabledTools.filter(
                (toolName): toolName is string => typeof toolName === "string" && !spotifyToolNames.has(toolName),
              ),
            };
          }
        }
        const characterScopes = resolveIdentityCharacterScopes(toolInputs.promptCharacterIds, {
          id: typeof context.memory._userIdentityId === "string" ? context.memory._userIdentityId : null,
          source: context.memory._userIdentitySource === "character" ? "character" : null,
        });
        await resolveAgentGenerationTools({
          requestBody: toolInputs.requestBody,
          chatId,
          chatMetadata: chatMeta,
          chats,
          agentsStore,
          customToolsStore,
          lorebooksStore,
          resolvedAgents: toolAgents,
          enabledConfigs,
          promptCharacterIds: characterScopes.promptCharacterIds,
          lorebookCharacterIds: characterScopes.lorebookCharacterIds,
          personaId:
            typeof context.memory._personaId === "string" && context.memory._personaId.trim()
              ? context.memory._personaId
              : null,
          activeLorebookIds,
          excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
          excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
          gameSpotifyMusicEnabled: activeMusicPlayerSource !== null,
          agentContext: context,
          getLorebookSourceMessageRefs: (agent) => {
            const historical = customLorebookReadBehindTargets.get(agent.id);
            return historical
              ? [{ id: historical.messageId, swipeIndex: historical.swipeIndex }]
              : retryMessageId
                ? [{ id: retryMessageId, swipeIndex: retrySwipeIndex }]
                : [];
          },
          emitMetadataPatch: (patch) => {
            assertRetrySetupActive();
            sendSseEvent(reply, { type: "metadata_patch", data: patch });
          },
          observeSpotifyPlaybackBeforePlay: true,
        });
        assertRetrySetupActive();
      };
      const preGenerationToolAgents = preGenerationAgentContext
        ? resolvedAgents.filter((entry) => entry.resolved.phase === "pre_generation")
        : [];
      if (phaseToolInputs.preGeneration) {
        await runRetrySetupPhase(abortController.signal, () =>
          attachAgentTools(preGenerationToolAgents, phaseToolInputs.preGeneration!),
        );
      }
      await runRetrySetupPhase(abortController.signal, () =>
        attachAgentTools(
          resolvedAgents.filter((entry) => !preGenerationToolAgents.includes(entry)),
          phaseToolInputs.default,
        ),
      );

      // #7053: per-character image-prompt appearance overrides, read from each
      // card's extensions. Built BEFORE the illustrator-only branch below: a retry
      // targeting only a custom `trigger_image_generation` agent resolves no
      // Illustrator prompt writer at all, yet its image prompt still needs the
      // overrides. Also outside the `characterPromptInstruction` branch, because
      // an empty instruction must not silently drop them.
      let imageAppearanceOverrides: Record<string, string> | null = null;
      // #10009: negative image tags ride along in the same reads; only the prompt writer uses them.
      let imageNegativeTags: Record<string, string> | null = null;
      try {
        const retryImageAppearanceOverrides: Record<string, string> = {};
        const retryImageNegativeTags: Record<string, string> = {};
        // Fetch concurrently: this runs inside the request path and each lookup
        // touches storage, so a sequential await per character adds up on a large
        // cast. A miss or failure is a no-op (no override). Read chat-scoped, so a
        // chat's Appearance alternative brings its own image tags (#9605), as on the
        // first run (character-prompt-context.ts).
        const retryCharRows = await Promise.all(
          agentContext.characters.map((character) => chars.getById(character.id, chatId).catch(() => null)),
        );
        agentContext.characters.forEach((character, index) => {
          const charRow = retryCharRows[index];
          if (!charRow) return;
          // `parseJsonRecord` is the tolerant record parse: a malformed
          // card row degrades to "no override" instead of throwing out of
          // override-building, which is a no-op for this feature.
          const charData = parseJsonRecord(charRow.data) as Record<string, unknown>;
          const charExtensions =
            charData.extensions && typeof charData.extensions === "object"
              ? (charData.extensions as Record<string, unknown>)
              : {};
          const override = readImageAppearanceOverride(charExtensions, null);
          if (override) retryImageAppearanceOverrides[character.id] = override;
          const negativeTags = readImageNegativeTags(charExtensions);
          if (negativeTags) retryImageNegativeTags[character.id] = negativeTags;
        });
        // Personas are keyed by their own id so both halves stay symmetric.
        const retryPersonaIdForOverride = personaEntityId(agentContext.memory);
        const retryPersonaOverride = agentContext.memory._personaImageAppearanceOverride;
        if (
          retryPersonaIdForOverride &&
          agentContext.persona &&
          typeof retryPersonaOverride === "string" &&
          retryPersonaOverride
        ) {
          retryImageAppearanceOverrides[retryPersonaIdForOverride] = retryPersonaOverride;
        }
        const retryPersonaNegativeTags = agentContext.memory._personaImageNegativeTags;
        if (
          retryPersonaIdForOverride &&
          agentContext.persona &&
          typeof retryPersonaNegativeTags === "string" &&
          retryPersonaNegativeTags
        ) {
          retryImageNegativeTags[retryPersonaIdForOverride] = retryPersonaNegativeTags;
        }
        // #7053: a character-backed user identity keys its override by
        // `_userIdentityId`, not `_personaId`. The loop above only covers ids
        // present in `agentContext.characters`; load the row when the identity is
        // not among them so the user's own card keeps its override.
        const retryIdentityIdForOverride =
          typeof agentContext.memory._userIdentityId === "string" ? agentContext.memory._userIdentityId : null;
        if (
          retryIdentityIdForOverride &&
          (!retryImageAppearanceOverrides[retryIdentityIdForOverride] ||
            !retryImageNegativeTags[retryIdentityIdForOverride]) &&
          agentContext.memory._userIdentitySource === "character"
        ) {
          const identityRow = await chars.getById(retryIdentityIdForOverride, chatId).catch(() => null);
          const identityData = identityRow ? (parseJsonRecord(identityRow.data) as Record<string, unknown>) : {};
          const identityExtensions =
            identityData.extensions && typeof identityData.extensions === "object"
              ? (identityData.extensions as Record<string, unknown>)
              : {};
          const identityOverride = readImageAppearanceOverride(identityExtensions, null);
          if (identityOverride) retryImageAppearanceOverrides[retryIdentityIdForOverride] ??= identityOverride;
          const identityNegativeTags = readImageNegativeTags(identityExtensions);
          if (identityNegativeTags) retryImageNegativeTags[retryIdentityIdForOverride] ??= identityNegativeTags;
        }
        imageAppearanceOverrides =
          Object.keys(retryImageAppearanceOverrides).length > 0 ? retryImageAppearanceOverrides : null;
        imageNegativeTags = Object.keys(retryImageNegativeTags).length > 0 ? retryImageNegativeTags : null;
      } catch (error) {
        if (abortController.signal.aborted) throw error;
        logger.warn(error, "[retry-agents] Failed to resolve image appearance overrides");
      }
      if (imageAppearanceOverrides) {
        agentContext.memory[IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY] = imageAppearanceOverrides;
        if (preGenerationAgentContext) {
          preGenerationAgentContext.memory[IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY] = imageAppearanceOverrides;
        }
      }
      if (imageNegativeTags) {
        agentContext.memory[IMAGE_NEGATIVE_TAGS_MEMORY_KEY] = imageNegativeTags;
        if (preGenerationAgentContext) {
          preGenerationAgentContext.memory[IMAGE_NEGATIVE_TAGS_MEMORY_KEY] = imageNegativeTags;
        }
      }

      const retryIllustratorPromptAgent = resolvedAgents.find((entry) => entry.resolved.type === "illustrator");
      if (retryIllustratorPromptAgent) {
        try {
          const { styleInstruction } = await runRetrySetupPhase(abortController.signal, () =>
            resolveIllustratorPromptStyle({
              db: app.db,
              connections: conns,
              illustratorAgent: retryIllustratorPromptAgent.resolved,
              chatMode,
              chatMetadata: chatMeta,
            }),
          );
          agentContext.memory._illustratorImageStyleInstruction = styleInstruction;
          if (preGenerationAgentContext) {
            preGenerationAgentContext.memory._illustratorImageStyleInstruction = styleInstruction;
          }
        } catch (error) {
          if (abortController.signal.aborted) throw error;
          logger.warn(error, "[retry-agents] Failed to resolve image style instruction for the prompt writer");
        }
        // #7053: the appearance override map is built above, before this
        // Illustrator-only branch, so custom image agents and cards without a
        // caption instruction both keep their overrides.
        try {
          const { instruction: characterPromptInstruction } = await runRetrySetupPhase(abortController.signal, () =>
            resolveIllustratorCharacterPromptInstruction({
              connections: conns,
              illustratorAgent: retryIllustratorPromptAgent.resolved,
              chatMode,
              chatMetadata: chatMeta,
            }),
          );
          // The same entries as the generate route; the Illustration button's manual writer reads them too.
          const captionMemory = illustratorCaptionMemory({
            characterPromptInstruction,
            attachCardAppearance: illustratorAttachesCardAppearance(
              chatMeta,
              retryIllustratorPromptAgent.resolved.settings,
            ),
            hasNegativeTags: !!imageNegativeTags,
          });
          Object.assign(agentContext.memory, captionMemory);
          if (preGenerationAgentContext) Object.assign(preGenerationAgentContext.memory, captionMemory);
        } catch (error) {
          if (abortController.signal.aborted) throw error;
          logger.warn(error, "[retry-agents] Failed to resolve character prompt instruction for the prompt writer");
        }
      }
      agentContext.agentProgress = (event) => {
        if (!abortController.signal.aborted) sendSseEvent(reply, { type: "agent_progress", data: event });
      };
      if (preGenerationAgentContext) preGenerationAgentContext.agentProgress = agentContext.agentProgress;
      if (debugMode) {
        const emitRetryAgentDebug = (event: AgentCallDebugEvent) => {
          if (abortController.signal.aborted) return;
          sendSseEvent(reply, { type: "agent_debug", data: event });
        };
        agentContext.agentDebug = emitRetryAgentDebug;
        if (preGenerationAgentContext) preGenerationAgentContext.agentDebug = emitRetryAgentDebug;
      }
      if (secretPlotDirectorRetry && secretPlotRerollMode === "turn_only") {
        try {
          const memory = await runRetrySetupPhase(abortController.signal, () =>
            agentsStore.getMemory(secretPlotDirectorRetry.resolved.id, chatId),
          );
          const state = buildSecretPlotStateFromMemory(memory);
          if (Object.keys(state).length > 0) {
            agentContext.memory._secretPlotState = state;
            if (preGenerationAgentContext) preGenerationAgentContext.memory._secretPlotState = state;
          }
        } catch (err) {
          if (abortController.signal.aborted) throw err;
          logger.warn(err, "[retry-agents] Failed to load Narrative Director secret plot memory");
        }
      }

      assertRetrySetupActive();
      sendSseEvent(reply, { type: "agent_start", data: { phase: "retry" } });
      for (const warning of warnings) {
        assertRetrySetupActive();
        sendSseEvent(reply, { type: "agent_warning", data: warning });
      }
      if (resolvedAgents.length === 0) {
        logger.warn("[retry-agents] No runnable agents resolved for chatId=%s agentTypes=%j", chatId, agentTypes);
        throw new Error(
          "No runnable agents were found for this retry. Add tracker agents to this chat or check their connection settings.",
        );
      }
      // Snapshot force (#4682) is a single-custom-image-agent contract: the flag
      // applies to every image_prompt result in the batch and its directive only
      // makes sense for agents that can emit one, so reject ineligible forced
      // requests up front instead of guarding each downstream effect site.
      const forceScopeError = forceImageGenerationScopeError(
        forceImageGeneration === true,
        resolvedAgents.map((entry) => ({
          isCustomAgent: entry.resolved.isCustomAgent,
          canEmitImagePrompt: customAgentHasCapability(entry.resolved.settings, "trigger_image_generation"),
        })),
      );
      if (forceScopeError) {
        logger.warn(
          "[retry-agents] Rejected forceImageGeneration: %d agents resolved for chatId=%s agentTypes=%j",
          resolvedAgents.length,
          chatId,
          agentTypes,
        );
        throw new Error(forceScopeError);
      }
      const lorebookKeeperAgent = resolvedAgents.find((entry) => entry.resolved.type === "lorebook-keeper") ?? null;
      const customLorebookReadBehindTargets = new Map<
        string,
        { context: AgentContext; messageId: string; swipeIndex: number }
      >();
      const nonLorebookAgents: ResolvedRetryAgent[] = [];
      for (const entry of resolvedAgents) {
        if (entry.resolved.type === "lorebook-keeper") continue;
        if (customLorebookBackfillTarget) {
          if (entry.resolved.id !== customLorebookBackfillTarget.agentConfigId) continue;
          const context = await buildHistoricalContext(
            agentContext,
            agentHistory,
            customLorebookBackfillTarget.messageId,
            [entry],
          );
          if (!context) continue;
          customLorebookReadBehindTargets.set(entry.resolved.id, {
            context,
            messageId: customLorebookBackfillTarget.messageId,
            swipeIndex: customLorebookBackfillTarget.swipeIndex,
          });
          nonLorebookAgents.push(entry);
          continue;
        }
        const readBehindMessages = getCustomLorebookReadBehindMessages(entry.resolved.settings);
        if (!customAgentUsesLorebookReadBehind(entry.resolved)) {
          nonLorebookAgents.push(entry);
          continue;
        }
        const target = getLorebookKeeperBackfillTargets(recentMessages, readBehindMessages, null).at(-1);
        if (!target) continue;
        const runKey = customLorebookReadBehindRunKey(chatId, entry.resolved.id, target.id);
        if (!tryClaimCustomLorebookReadBehindRun(activeCustomLorebookReadBehindRuns, runKey)) continue;
        customLorebookReadBehindRunKeys.add(runKey);
        const context = await buildHistoricalContext(agentContext, agentHistory, target.id, [entry]);
        if (!context) continue;
        entry.resolved.batchContextKey = `message:${target.id}`;
        customLorebookReadBehindTargets.set(entry.resolved.id, {
          context,
          ...resolveLorebookKeeperRetryAnchor(target),
        });
        nonLorebookAgents.push(entry);
      }
      if (
        (illustratorPromptReviewOverride || isManualIllustratorBackgroundRequest || isManualIllustratorImageRequest) &&
        (nonLorebookAgents.length !== 1 || nonLorebookAgents[0]?.resolved.type !== "illustrator")
      ) {
        throw new Error("Manual Illustrator requests require exactly one resolved Illustrator agent");
      }
      if (cyoaAgentWillRun) {
        logger.info(
          "[retry-agents] CYOA re-roll chatId=%s assistantMessageId=%s guided=%s",
          chatId,
          lastAssistant?.id ?? "none",
          cyoaGuidance ? "yes" : "no",
        );
      }
      const preparedCapabilityContexts = new Map<string, AgentContext>();
      // /illustrate characters="…": the writer's cast, references and captions follow the picked names.
      const manualIllustratorContext = withManualIllustratorCast(agentContext, illustratorCharacterNames);
      const rawResults = illustratorPromptReviewOverride
        ? [
            {
              agentId: nonLorebookAgents[0]!.resolved.id,
              agentType: "illustrator",
              type: "image_prompt",
              data: { ...illustratorPromptReviewOverride.resultData, shouldGenerate: true },
              tokensUsed: 0,
              durationMs: 0,
              success: true,
              error: null,
            } satisfies AgentResult,
          ]
        : isManualIllustratorBackgroundRequest
          ? [
              {
                agentId: nonLorebookAgents[0]!.resolved.id,
                agentType: "illustrator",
                type: "image_prompt",
                data: {
                  generateBackground: true,
                  reason: "Manual Gallery background request",
                },
                tokensUsed: 0,
                durationMs: 0,
                success: true,
                error: null,
              } satisfies AgentResult,
            ]
          : isManualIllustratorImageRequest
            ? [
                await executeManualIllustratorPromptRequest({
                  app,
                  chat,
                  chatMeta,
                  conns,
                  illustratorEntry: nonLorebookAgents[0]!,
                  agentContext: manualIllustratorContext,
                  debugMode,
                  request: withManualIllustratorCastRequest(illustratorRequest, illustratorCharacterNames),
                  characterNames: illustratorCharacterNames,
                  writerReferences: retryWriterReferences({
                    app,
                    chat,
                    chatId,
                    chatMeta,
                    conns,
                    chars,
                    agentContext: manualIllustratorContext,
                  }),
                }),
              ]
            : nonLorebookAgents.length > 0
              ? await executeRetryBatches(
                  agentContext,
                  nonLorebookAgents,
                  preGenerationAgentContext,
                  conns,
                  chatMode,
                  chatMeta,
                  new Map([...customLorebookReadBehindTargets].map(([agentId, target]) => [agentId, target.context])),
                  preparedCapabilityContexts,
                  agentWhisperNames
                    ? roleplayAgentText(agentContext.mainResponse ?? "", lastAssistant, agentWhisperNames)
                    : undefined,
                  // The rewrite chain keeps a game reply's Engine text as the apply step does.
                  chatMode === "game"
                    ? storyScenesOf(retryMessageId ? (await chats.getMessage(retryMessageId))?.extra : null)
                    : null,
                  retryWriterReferences({ app, chat, chatId, chatMeta, conns, chars, agentContext }),
                )
              : [];
      if (abortController.signal.aborted) return;
      let results = rawResults.map(markInvalidJsonAgentResult).map((result) =>
        requireAgentWriteApproval
          ? markRetryLorebookResultForApproval({
              result,
              chatId,
              chatName: (chat as any).name,
              agentContext,
              resolvedAgents: nonLorebookAgents,
              sourceMessageRefs: customLorebookReadBehindTargets.has(result.agentId)
                ? [
                    {
                      id: customLorebookReadBehindTargets.get(result.agentId)!.messageId,
                      swipeIndex: customLorebookReadBehindTargets.get(result.agentId)!.swipeIndex,
                    },
                  ]
                : retryMessageId
                  ? [{ id: retryMessageId, swipeIndex: retrySwipeIndex }]
                  : [],
            })
          : result,
      );
      const runFinalizer = agentContext.sequentialExecution
        ? createAgentConcurrencyLimiter(1)
        : <T>(task: () => Promise<T>) => task();
      results = await Promise.all(
        results.map((result) =>
          runFinalizer(async () => {
            const entry = nonLorebookAgents.find((agent) => agent.resolved.id === result.agentId);
            const preparedContext = preparedCapabilityContexts.get(result.agentId);
            if (!entry || !preparedContext) return result;
            return (await finalizeCapabilityAgentResults([result], [entry.resolved], preparedContext))[0] ?? result;
          }),
        ),
      );
      let rawLorebookKeeperRunEntries: Array<{ messageId: string; swipeIndex: number; result: AgentResult }> = [];
      if (lorebookKeeperAgent) {
        try {
          rawLorebookKeeperRunEntries = await executeLorebookKeeperRetries({
            lorebookKeeperAgent,
            baseContext: agentContext,
            messages: agentHistory,
            readBehindMessages: getLorebookKeeperSettings(chatMeta).readBehindMessages,
            lastProcessedMessageId:
              (await agentsStore.getLastSuccessfulRunByType("lorebook-keeper", chatId))?.messageId ?? null,
            backfillUnprocessed: lorebookKeeperBackfill,
            buildHistoricalContext,
            lorebooksStore,
            chatId,
            chatName: (chat as any).name,
            requireApproval: requireAgentWriteApproval,
            revectorizeEntry: createRetryLorebookReembedder(app.db, chat, chatMeta, abortController.signal),
          });
        } catch (err) {
          if (abortController.signal.aborted) return;
          logger.error(err, "[retry-agents] Lorebook Keeper retry failed; applying other agent results");
          sendSseEvent(reply, {
            type: "agent_error",
            data: {
              agentType: "lorebook-keeper",
              agentName: lorebookKeeperAgent.cfg?.name ?? "Lorebook Keeper",
              error: err instanceof Error ? err.message : "Lorebook Keeper failed",
            },
          });
        }
      }
      const lorebookKeeperRunEntries = rawLorebookKeeperRunEntries.map((entry) => ({
        ...entry,
        result: markInvalidJsonAgentResult(entry.result),
      }));
      if (abortController.signal.aborted) return;

      // ── Pre-validate expression results before sending SSE events ──
      // Validation must happen before the SSE send, otherwise the client receives
      // unvalidated expressions that may not have matching sprite files.
      for (const result of results) {
        if (result.success && result.type === "sprite_change" && result.data && typeof result.data === "object") {
          const spriteData = result.data as {
            expressions?: Array<{
              characterId: string;
              characterName?: string;
              expression: string;
              transition?: string;
            }>;
          };
          const availableSprites = agentContext.memory._availableSprites as
            Array<{ characterId: string; characterName: string; expressions: string[] }> | undefined;
          if (Array.isArray(availableSprites)) {
            const rawExpressions = Array.isArray(spriteData.expressions) ? spriteData.expressions : [];
            const validation = validateSpriteExpressionEntries(rawExpressions, availableSprites);
            let validatedExpressions = validation.expressions;
            if (!Array.isArray(spriteData.expressions) && rawExpressions.length === 0) {
              logger.warn("[retry-agents] Expression agent returned no expression entries — filling required targets");
            }
            for (const warning of validation.warnings) {
              logger.warn("[retry-agents] %s", warning.message);
            }
            const requiredExpressionTargetIds = normalizeRequiredSpriteExpressionIds(
              agentContext.memory._expressionTargetIds,
            );
            if (requiredExpressionTargetIds.length > 0) {
              // A short agent context can leave out the player's message, so fall back to the full history.
              const latestUserExpressionSource =
                [...agentContext.recentMessages]
                  .reverse()
                  .find((message) => message.role === "user" && message.content.trim())?.content ??
                [...recentMessages]
                  .reverse()
                  .find(
                    (message: any) =>
                      message.role === "user" && typeof message.content === "string" && message.content.trim(),
                  )?.content ??
                "";
              const userIdentityId =
                typeof agentContext.memory._userIdentityId === "string" ? agentContext.memory._userIdentityId : "";
              const sourceTextByCharacterId = new Map<string, string>();
              if (userIdentityId && latestUserExpressionSource.trim()) {
                sourceTextByCharacterId.set(userIdentityId, latestUserExpressionSource);
              }
              const completion = completeRequiredSpriteExpressionEntries(
                validatedExpressions,
                availableSprites,
                requiredExpressionTargetIds,
                {
                  defaultSourceText: agentContext.mainResponse ?? "",
                  sourceTextByCharacterId,
                },
              );
              validatedExpressions = completion.expressions;
              for (const warning of completion.warnings) {
                logger.warn("[retry-agents] %s", warning.message);
              }
            }
            spriteData.expressions = validatedExpressions;
          } else if (!Array.isArray(availableSprites)) {
            // No sprite catalog loaded — drop expressions entirely so unvalidated data is never forwarded
            spriteData.expressions = [];
          }
        }
      }

      // The Background agent answers with a handle: send what the chat stores (file name or gallery URL), or nothing.
      // The shared effect shows and saves it after the results go out, like generate (#9508).
      for (const result of results) {
        if (!result.success || result.type !== "background_change") continue;
        // A custom agent without the background permission never changes the background.
        if (!customAgentCanEmitRetryResult(result, resolvedAgents)) continue;
        if (!result.data || typeof result.data !== "object") continue;
        const bgData = result.data as { chosen?: unknown; reason?: unknown };
        const candidates = agentContext.memory._availableBackgrounds as BackgroundAgentCandidate[] | undefined;
        if (typeof bgData.chosen !== "string") continue;
        if (!candidates) {
          // No list to check the answer against: keep the current background.
          logger.warn(
            '[retry-agents] Background choice "%s" dropped: the background list could not be loaded',
            bgData.chosen,
          );
          bgData.chosen = null;
          continue;
        }
        const handle = bgData.chosen;
        bgData.chosen = backgroundAgentStoredValues(candidates).has(handle)
          ? handle
          : resolveBackgroundAgentChoice(handle, candidates);
        if (!bgData.chosen) {
          logger.warn('[retry-agents] Background agent chose "%s", which is not listed; ignored', handle);
          continue;
        }
      }

      for (const result of results) {
        if (abortController.signal.aborted) return;
        if (!customAgentCanEmitRetryResult(result, resolvedAgents)) continue;
        const cfg = resolvedAgents.find((entry) => entry.resolved.type === result.agentType)?.cfg;
        const historicalTarget = customLorebookReadBehindTargets.get(result.agentId);
        sendSseEvent(reply, {
          type: "agent_result",
          data: {
            agentType: result.agentType,
            agentName: cfg?.name ?? result.agentType,
            resultType: result.type,
            data: result.data,
            tokensUsed: result.tokensUsed,
            success: result.success,
            error: result.error,
            durationMs: result.durationMs,
            chatId,
            messageId: historicalTarget?.messageId ?? (retryMessageId || null),
            swipeIndex: historicalTarget?.swipeIndex ?? (retryMessageId ? retrySwipeIndex : null),
            generationId,
          },
        });
      }

      if (cyoaAgentWillRun) {
        const cyoaRetry = results.find((r) => r.agentType === "cyoa");
        if (cyoaRetry && !cyoaRetry.success) {
          logger.warn("[retry-agents] CYOA re-roll failed chatId=%s: %s", chatId, cyoaRetry.error ?? "unknown");
        }
      }

      for (const entry of lorebookKeeperRunEntries) {
        if (abortController.signal.aborted) return;
        if (!customAgentCanEmitRetryResult(entry.result, resolvedAgents)) continue;
        const cfg = lorebookKeeperAgent?.cfg;
        sendSseEvent(reply, {
          type: "agent_result",
          data: {
            agentType: entry.result.agentType,
            agentName: cfg?.name ?? entry.result.agentType,
            resultType: entry.result.type,
            data: entry.result.data,
            tokensUsed: entry.result.tokensUsed,
            success: entry.result.success,
            error: entry.result.error,
            durationMs: entry.result.durationMs,
            chatId,
            messageId: entry.messageId,
            swipeIndex: entry.swipeIndex,
            generationId,
          },
        });
      }

      const permittedResults = results.filter((result) => customAgentCanEmitRetryResult(result, resolvedAgents));
      if (abortController.signal.aborted) return;
      await persistRetryResults(
        agentsStore,
        chatId,
        retryMessageId,
        permittedResults,
        new Map([...customLorebookReadBehindTargets].map(([agentId, target]) => [agentId, target.messageId])),
        abortController.signal,
      );
      for (const entry of lorebookKeeperRunEntries) {
        if (abortController.signal.aborted) return;
        try {
          await agentsStore.saveRun({
            agentConfigId: entry.result.agentId,
            chatId,
            messageId: entry.messageId,
            result: entry.result,
          });
        } catch {
          // Non-critical write; keep processing remaining results.
        }
      }
      if (abortController.signal.aborted) return;
      let customLorebookBackfillEffectStatus: RetryLorebookEffectStatus | null = null;
      await applyRetryResultEffects({
        app,
        reply,
        chatId,
        chat,
        retryMessageId,
        retrySwipeIndex,
        generationId,
        results: customLorebookBackfillTarget
          ? permittedResults.filter((result) => result.type === "lorebook_update")
          : permittedResults,
        agentContext,
        characterTrackerHistory: agentContextResult.characterTrackerHistory,
        mainResponseRaw: ((rangeTarget ?? lastAssistant)?.content as string) ?? "",
        lorebooksStore,
        gameStateStore,
        conns,
        chars,
        resolvedAgents: nonLorebookAgents,
        lorebookSourceMessageRefsByAgent: new Map(
          [...customLorebookReadBehindTargets].map(([agentId, target]) => [
            agentId,
            [{ id: target.messageId, swipeIndex: target.swipeIndex }],
          ]),
        ),
        queueImageGenerationRequests,
        reviewImagePromptsBeforeSend,
        illustratorPromptReviewOverride,
        illustratorRetryTargets,
        illustratorStillOnly,
        forceImageGeneration: forceImageGeneration === true,
        debugMode,
        onFallback,
        secretPlotRerollMode,
        signal: abortController.signal,
        onLorebookEffectStatus: customLorebookBackfillTarget
          ? (agentId, status) => {
              if (agentId === customLorebookBackfillTarget.agentConfigId) {
                customLorebookBackfillEffectStatus = status;
              }
            }
          : undefined,
      });

      if (customLorebookBackfillTarget && customLorebookBackfillEffectStatus === "applied") {
        // Backfill exposes only idempotent lorebook writes, so a cursor write
        // failure can safely retry this chunk without duplicating effects.
        await agentsStore.setMemory(
          customLorebookBackfillTarget.agentConfigId,
          chatId,
          CUSTOM_LOREBOOK_BACKFILL_CURSOR_KEY,
          customLorebookBackfillTarget.messageId,
        );
      }

      if (abortController.signal.aborted) return;
      sendSseEvent(reply, { type: "done", data: "" });
    } catch (err) {
      if (abortController.signal.aborted) return;
      const message = errorMessageWithCause(err, "Agent retry failed");
      sendSseEvent(reply, { type: "error", data: message });
    } finally {
      const activeRunsForChat = activeAgentRuns.get(chatId);
      activeRunsForChat?.delete(activeAgentRun);
      if (activeRunsForChat?.size === 0) activeAgentRuns.delete(chatId);
      for (const runKey of customLorebookReadBehindRunKeys) {
        activeCustomLorebookReadBehindRuns.delete(runKey);
      }
      stopSseKeepalive();
      reply.raw.off("close", onClientClose);
      if (!clientDisconnected && isSseReplyWritable(reply)) {
        reply.raw.end();
      }
    }
  });
}
