// Game: a turn's storyboards (#10605): listing them and generating one, frames and pictures.
import { z } from "zod";
import {
  gameRouteListStoryboardsQuerySchema,
  gameRouteGenerateStoryboardSchema,
  GAME_STORYBOARD_ANIMATION_DURATION_SECONDS_DEFAULT,
  type GameNpc,
  resolveGameSetupArtStylePrompt,
  type SceneIllustrationRequest,
  buildChatImageGenerationRecord,
  extractLeadingThinkingBlocks,
  type GameStoryboardStatus,
  STORYBOARD_AGENT_ID,
} from "@marinara-engine/shared";
import { createChatsStorage } from "../storage/chats.storage.js";
import { GameRouteRefusal } from "./game-request-results.js";
import { createGameStoryboardsStorage } from "../storage/game-storyboards.storage.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createGameSceneVideosStorage } from "../storage/game-scene-videos.storage.js";
import {
  recoverStaleGameStoryboards,
  storyboardRecoveryCutoff,
  serializeGameTurnStoryboard,
  resolveMessageContentForSwipe,
  compactStoryboardSourceNarration,
  normalizeStoryboardSections,
  normalizeStoryboardDuration,
  normalizeStoryboardKeyframeCount,
  selectStoryboardAppearanceCharacterNames,
  buildStoryboardIllustratorMessages,
  buildStoryboardRoleplayContextBlock,
  type PlannedStoryboard,
  sanitizeStoryboardPlan,
  compactStoryboardText,
  fallbackStoryboardPlan,
  reconcileStoryboardFrameForRendering,
  resolveStoryboardCharacterPromptsForImage,
  storyboardSlug,
  storyboardTurnNumberForMessage,
  storyboardSectionsForRange,
  buildStoryboardSectionsBlock,
  buildStoryboardGalleryAnimatePrompt,
} from "./game-storyboards.js";
import {
  type ResponseAbortSignal,
  GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS,
  acquireGameAssetGenerationLock,
  resolveConnection,
  inheritsChatGenerationParameters,
  resolveStoredGameGenerationParameters,
  mergeStoredGenerationParameters,
  createGameMainProvider,
  gameGenOptions,
  runGameChatComplete,
  GAME_STORYBOARD_ILLUSTRATOR_TIMEOUT_MS,
  abortReasonAsError,
  GAME_STORYBOARD_ANIMATION_REFINEMENT_TIMEOUT_MS,
  isLikelyTruncatedJsonResponse,
  GAME_STORYBOARD_VIDEO_FRAME_CONCURRENCY,
  GAME_STORYBOARD_IMAGE_FRAME_CONCURRENCY,
} from "./game-generation-runtime.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { logger, logDebugOverride, debugJson } from "../../lib/logger.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createPromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import { stripGmCommandTags } from "./segment-edits.js";
import { applyStoryboardAgentSettings } from "./storyboard-agent-settings.js";
import { parseMeta } from "./game-chat-records.js";
import { selectPreviousSuccessfulStoryboard, selectRoleplayStoryboardEpisode } from "../roleplay/storyboard-episode.js";
import { trimmedStringOrNull } from "../../utils/large-json.js";
import { resolveGameImageConnectionId } from "./game-image-prompts.js";
import {
  resolveSceneIllustrationReferenceImageLimit,
  supportsSceneIllustrationStructuredCharacterPrompts,
  buildSceneIllustrationProviderPrompt,
  generateSceneIllustration,
  resolveSceneIllustrationGenerationConcurrency,
} from "./game-asset-generation.js";
import { resolveOwnerSpatialProjection, formatOwnerSpatialBreadcrumb } from "../spatial-context/projection.js";
import {
  resolveSpatialLocationReferenceImage,
  mergeSpatialLocationReferenceImages,
} from "../image/spatial-location-reference.js";
import { resolveNovelAiCharacterPromptLimit } from "../image/character-prompts.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import {
  buildStoryboardCharacterContext,
  collectIllustrationCharacterAssets,
  buildGameIllustratorAppearanceContextBlock,
  currentGameSessionNumber,
  formatIllustrationAssetDebug,
} from "./game-illustration-assets.js";
import { buildRoleplayStoryboardMessages } from "../roleplay/storyboard-prompts.js";
import {
  resolveStoryboardReviewPlanEnvelope,
  storyboardPlanHasRenderableKeyframe,
  STORYBOARD_FALLBACK_BEAT_MAX_CHARS,
  completeStoryboardPlan,
  shouldRetryStoryboardWithoutReasoning,
  createStoryboardReviewPlanEnvelope,
} from "./storyboard-planner-fallback.js";
import { resolveConnectionImageDefaults, resolveConnectionImageQuality } from "../image/image-generation-defaults.js";
import {
  resolveImageConnectionFallback,
  resolveVideoConnectionFallback,
} from "../generation/media-connection-fallback.js";
import { loadImageGenerationUserSettings } from "../image/image-generation-settings.js";
import { compactImagePromptInstructions } from "../sidecar/scene-analyzer.js";
import { resolveImagePromptReviewSize } from "../image/image-prompt-review.js";
import { sha256Hex } from "../../utils/sha256.js";
import { type GameVideoRuntime, resolveGameVideoRuntime } from "../video/game-video-runtime.js";
import {
  resolveGameVideoConnectionId,
  addGeneratedIllustrationToGallery,
  readOmniReferenceImage,
  sourceGalleryImagePathForMetadata,
} from "./game-scene-media.js";
import { resolveGalleryImagePath } from "../image/gallery-image-path.js";
import {
  executeStoryboardImageAwareAnimation,
  buildStoryboardAnimationRefinementMessages,
  redactStoryboardAnimationRefinementMessages,
  resolveStoryboardAnimationRefinement,
} from "../video/storyboard-animation-refinement.js";
import { generateVideo, saveVideoToDisk, removeSavedVideoFromDisk } from "../video/video-generation.js";
import type { DB } from "../../db/connection.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";

export function createGameStoryboards(db: DB) {
  // Startup-wide storyboard recovery is gone (#5592): the per-request
  // sweeps below use storyboardRecoveryCutoff(), whose boot-time floor marks
  // every pre-boot in-progress row failed the first time its chat is read.
  const characterGallery = createCharacterGalleryStorage(db);

  const personaGallery = createPersonaGalleryStorage(db);

  const listStoryboards = async (chatId: string, query: z.infer<typeof gameRouteListStoryboardsQuerySchema>) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });

    const storyboards = createGameStoryboardsStorage(db);
    const gallery = createGalleryStorage(db);
    const sceneVideos = createGameSceneVideosStorage(db);
    await recoverStaleGameStoryboards(storyboards, storyboardRecoveryCutoff(), "storyboard list", chatId);
    const rows = query.messageId
      ? await storyboards.listForTurn(chatId, query.messageId, query.swipeIndex ?? 0)
      : await storyboards.listRecentByChatId(chatId, query.limit);
    return {
      storyboards: await Promise.all(
        rows.map((row) => serializeGameTurnStoryboard({ storyboards, gallery, sceneVideos, row })),
      ),
    };
  };

  const generateStoryboard = async (
    input: z.infer<typeof gameRouteGenerateStoryboardSchema>,
    abortSignal: ResponseAbortSignal,
    retainTask: (task: Promise<unknown>) => void,
  ) => {
    const storyboardAbortSignal = abortSignal(GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Game storyboard generation");
    let releaseStoryboardLock: (() => void) | null = await acquireGameAssetGenerationLock(
      `storyboard:${input.chatId}`,
      storyboardAbortSignal,
    );
    const storyboardStartedAt = Date.now();
    try {
      const requestDebug = input.debugMode === true;
      const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
      const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
      const debugLog = (message: string, ...args: any[]) => {
        logDebugOverride(debugOverrideEnabled, message, ...args);
      };
      const chats = createChatsStorage(db);
      const connections = createConnectionsStorage(db);
      const agents = createAgentsStorage(db);
      const storyboards = createGameStoryboardsStorage(db);
      const sceneVideos = createGameSceneVideosStorage(db);
      const gallery = createGalleryStorage(db);
      const promptOverridesStorage = createPromptOverridesStorage(db);
      await recoverStaleGameStoryboards(storyboards, storyboardRecoveryCutoff(), "storyboard generate", input.chatId);

      const chat = await chats.getById(input.chatId);
      if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });
      const ownerMode = chat.mode === "game" ? "game" : chat.mode === "roleplay" ? "roleplay" : null;
      if (!ownerMode) {
        return new GameRouteRefusal(400, { error: "Storyboards are available only in Game and Roleplay chats." });
      }

      const message = await chats.getMessage(input.messageId);
      if (!message || message.chatId !== input.chatId) {
        return new GameRouteRefusal(404, {
          error: ownerMode === "game" ? "GM message not found" : "Assistant message not found",
        });
      }
      if (message.role !== "assistant" && message.role !== "narrator") {
        return new GameRouteRefusal(400, {
          error:
            ownerMode === "game"
              ? "Storyboards can only be generated from GM narration turns."
              : "Storyboards can only be generated from completed assistant responses.",
        });
      }

      const rawNarration = await resolveMessageContentForSwipe(chats, message, input.swipeIndex);
      let sourceNarration = compactStoryboardSourceNarration(stripGmCommandTags(rawNarration));
      if (!sourceNarration) {
        return new GameRouteRefusal(400, {
          error:
            ownerMode === "game"
              ? "This GM turn has no narration to storyboard."
              : "This response has no content to storyboard.",
        });
      }
      let sourceSections = normalizeStoryboardSections(input.sections, sourceNarration);

      const meta = await applyStoryboardAgentSettings(parseMeta(chat.metadata), agents, ownerMode);
      if (meta.storyboardAgentInstalled !== true) {
        return new GameRouteRefusal(409, {
          error:
            ownerMode === "game"
              ? "Install the Storyboard Agent before generating Game storyboards."
              : "Install the Storyboard Agent before generating Roleplay storyboards.",
        });
      }
      if (meta.storyboardAgentActive !== true) {
        return new GameRouteRefusal(400, {
          error:
            ownerMode === "game"
              ? "Add the Storyboard Agent to this Game chat before generating storyboards."
              : "Add the Storyboard Agent to this Roleplay chat before generating storyboards.",
        });
      }

      const allMessages = await chats.listMessages(input.chatId);
      let roleplayEpisodeSections: import("../roleplay/storyboard-episode.js").RoleplayStoryboardEpisodeSection[] = [];
      let roleplaySourceNarrationHash: string | null = null;
      if (ownerMode === "roleplay") {
        if (input.automatic && meta.roleplayStoryboardAutoGenerateMode === "manual") {
          return { skipped: true, reason: "manual" };
        }
        const existingForMessage = await storyboards.listForTurn(input.chatId, input.messageId, input.swipeIndex);
        if (
          input.automatic &&
          existingForMessage.some((row) => row.status !== "failed" && row.sourceNarrationHash.trim().length > 0)
        ) {
          return { skipped: true, reason: "duplicate" };
        }
        const previousSuccessfulStoryboard = selectPreviousSuccessfulStoryboard(
          await storyboards.listByChatId(input.chatId),
          allMessages,
          input.messageId,
        );
        const previousSuccessfulMessageId = previousSuccessfulStoryboard?.messageId ?? null;
        const previousSuccessfulMessageIndex = previousSuccessfulMessageId
          ? allMessages.findIndex((candidate) => candidate.id === previousSuccessfulMessageId)
          : -1;
        const episodeCandidates =
          previousSuccessfulMessageIndex >= 0 ? allMessages.slice(previousSuccessfulMessageIndex) : allMessages;
        const resolvedMessages = await Promise.all(
          episodeCandidates.map(async (candidate) => ({
            ...candidate,
            activeSwipeIndex: candidate.id === input.messageId ? input.swipeIndex : candidate.activeSwipeIndex,
            content:
              candidate.id === input.messageId
                ? sourceNarration
                : compactStoryboardSourceNarration(
                    stripGmCommandTags(
                      await resolveMessageContentForSwipe(chats, candidate, candidate.activeSwipeIndex ?? 0),
                    ),
                  ),
          })),
        );
        const episode = selectRoleplayStoryboardEpisode({
          messages: resolvedMessages,
          currentMessageId: input.messageId,
          previousSuccessfulMessageId,
          runInterval: meta.roleplayStoryboardRunInterval,
          automatic: input.automatic,
        });
        if (episode.status === "skip") {
          if (episode.reason === "interval") return { skipped: true, reason: "interval" };
          return new GameRouteRefusal(400, { error: "No completed Roleplay episode is available to storyboard." });
        }
        sourceNarration = episode.sourceNarration;
        roleplaySourceNarrationHash = episode.sourceNarrationHash;
        roleplayEpisodeSections = episode.sections;
        sourceSections = episode.sections.map((section) => ({
          index: section.index,
          kind: section.kind,
          speaker: section.speaker,
          content: section.content,
        }));
      }
      const storyboardDurationSeconds = normalizeStoryboardDuration(
        input.durationSeconds ??
          (ownerMode === "game"
            ? meta.gameStoryboardAnimationDurationSeconds
            : meta.roleplayStoryboardAnimationDurationSeconds),
        GAME_STORYBOARD_ANIMATION_DURATION_SECONDS_DEFAULT,
      );
      const storyboardKeyframeCount = normalizeStoryboardKeyframeCount(
        input.keyframeCount,
        normalizeStoryboardKeyframeCount(
          ownerMode === "game" ? meta.gameStoryboardKeyframeCount : meta.roleplayStoryboardKeyframeCount,
        ),
      );
      const generateStoryboardVideos =
        input.generateVideos ??
        (ownerMode === "game"
          ? meta.gameStoryboardAutoGenerationEnabled === true
          : meta.roleplayStoryboardAutoGenerateMode === "animation");
      const enableGen =
        (ownerMode === "game" && !!meta.enableSpriteGeneration) ||
        trimmedStringOrNull(meta.storyboardAgentImageConnectionId) !== null;
      const imgConnId =
        trimmedStringOrNull(meta.storyboardAgentImageConnectionId) ??
        (ownerMode === "game" ? await resolveGameImageConnectionId(meta, agents) : null);
      if (!enableGen || !imgConnId) {
        return new GameRouteRefusal(400, {
          error:
            ownerMode === "game"
              ? "Choose an image connection in the Storyboard Agent or Game Illustrator settings first."
              : "Choose an image connection in the Storyboard Agent settings first.",
        });
      }
      const imgConn = await connections.getWithKey(imgConnId);
      if (!imgConn) return new GameRouteRefusal(404, { error: "Image generation connection not found" });
      const storyboardImageRequestContext = {
        imgSource: (imgConn as any).imageGenerationSource || imgConn.model || "",
        imgModel: imgConn.model || "",
        imgBaseUrl: imgConn.baseUrl || "https://image.pollinations.ai",
        imgService: imgConn.imageService || (imgConn as any).imageGenerationSource || imgConn.model || "",
      };
      const storyboardReferenceImageLimit = resolveSceneIllustrationReferenceImageLimit(storyboardImageRequestContext);
      const storyboardSpatialProjection =
        (await resolveOwnerSpatialProjection(
          input.chatId,
          { exactAnchor: { messageId: input.messageId, swipeIndex: input.swipeIndex } },
          meta,
        )) ?? (await resolveOwnerSpatialProjection(input.chatId, { throughMessageId: input.messageId }, meta));
      const spatialLocationReferenceImage = await resolveSpatialLocationReferenceImage({
        db: db,
        chatId: input.chatId,
        projection: storyboardSpatialProjection?.ownerMode === ownerMode ? storyboardSpatialProjection : null,
      });
      const useNovelAiCharacterPrompts =
        ownerMode === "game"
          ? meta.gameStoryboardUseNovelAiCharacterPrompts !== false
          : meta.roleplayStoryboardUseNovelAiCharacterPrompts !== false;
      const providerSupportsStructuredCharacterPrompts =
        supportsSceneIllustrationStructuredCharacterPrompts(storyboardImageRequestContext);
      const structuredCharacterPrompts = useNovelAiCharacterPrompts && providerSupportsStructuredCharacterPrompts;
      const storyboardCharacterPromptLimit = structuredCharacterPrompts
        ? resolveNovelAiCharacterPromptLimit(storyboardImageRequestContext.imgModel)
        : 0;
      const storyboardMaxVisibleCharacters = structuredCharacterPrompts
        ? Math.min(storyboardCharacterPromptLimit, storyboardReferenceImageLimit)
        : storyboardReferenceImageLimit;

      const sceneConnId =
        trimmedStringOrNull(meta.storyboardAgentPromptConnectionId) ||
        (ownerMode === "game"
          ? trimmedStringOrNull(meta.gameSceneConnectionId) ||
            trimmedStringOrNull((meta.gameSetupConfig as Record<string, unknown> | null)?.sceneConnectionId)
          : null);
      const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(connections, sceneConnId, chat);
      const includeChatParameters = inheritsChatGenerationParameters({
        requestedConnectionId: sceneConnId,
        resolvedConnectionId: conn.id,
        chatConnectionId: chat.connectionId,
      });
      const parameters =
        ownerMode === "game"
          ? resolveStoredGameGenerationParameters(meta, defaultGenerationParameters, { includeChatParameters })
          : mergeStoredGenerationParameters(
              defaultGenerationParameters,
              includeChatParameters ? meta.chatParameters : undefined,
            );
      const provider = await createGameMainProvider(connections, conn, baseUrl);

      const setupCfg = ownerMode === "game" ? ((meta.gameSetupConfig as Record<string, unknown> | null) ?? null) : null;
      const latestState = await createGameStateStorage(db)
        .getByChatAndMessage(input.chatId, input.messageId, input.swipeIndex)
        .catch(() => null);
      const fallbackState =
        latestState ??
        (await createGameStateStorage(db)
          .getLatest(input.chatId)
          .catch(() => null));
      const charStore = createCharactersStorage(db);
      const storyboardCharacterContext = await buildStoryboardCharacterContext({
        db: db,
        characters: charStore,
        characterGallery,
        personaGallery,
        chat,
        meta,
        setupConfig: setupCfg,
        latestState: fallbackState,
      });
      const includeCharacterAppearance = meta.storyboardAgentIncludeCharacterAppearance !== false;
      const storyboardAppearanceCharacterNames = selectStoryboardAppearanceCharacterNames({
        sourceNarration,
        sections: sourceSections,
        allowedCharacterNames: storyboardCharacterContext.allowedCharacterNames,
        activePersonaName: storyboardCharacterContext.personaName,
      });
      const storyboardAppearanceAssets = await collectIllustrationCharacterAssets({
        illustration: {
          prompt: sourceNarration,
          characters: storyboardAppearanceCharacterNames,
        },
        characterNames: storyboardAppearanceCharacterNames,
        trackedNpcs: storyboardCharacterContext.trackedNpcs,
        gameNpcs: ownerMode === "game" && Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [],
        charReferenceByName: storyboardCharacterContext.charReferenceByName,
        charReferenceSourceByName: storyboardCharacterContext.charReferenceSourceByName,
        charAvatarByName: storyboardCharacterContext.charAvatarByName,
        charDescriptionByName: storyboardCharacterContext.charDescriptionByName,
        includeReferenceImages: false,
        includeCharacterDescriptions: true,
        maxReferenceImages: 0,
      });
      const storyboardAppearanceContextBlock = buildGameIllustratorAppearanceContextBlock(
        storyboardAppearanceAssets.characterDescriptions,
      );
      const illustratorMessages =
        ownerMode === "game"
          ? await buildStoryboardIllustratorMessages({
              meta,
              setupConfig: setupCfg,
              latestState: fallbackState,
              sourceNarration,
              sections: sourceSections,
              keyframeCount: storyboardKeyframeCount,
              durationSeconds: storyboardDurationSeconds,
              aspectRatio: input.aspectRatio,
              generateVideos: generateStoryboardVideos,
              allowedCharacterNames: storyboardCharacterContext.allowedCharacterNames,
              maxVisibleCharacters: storyboardMaxVisibleCharacters,
              structuredCharacterPrompts,
              characterPromptLimit: storyboardCharacterPromptLimit,
              characterAppearanceContextBlock: storyboardAppearanceContextBlock,
            })
          : buildRoleplayStoryboardMessages({
              meta,
              sections: roleplayEpisodeSections,
              keyframeCount: storyboardKeyframeCount,
              durationSeconds: storyboardDurationSeconds,
              aspectRatio: input.aspectRatio,
              generateVideos: generateStoryboardVideos,
              continuityContextBlock: buildStoryboardRoleplayContextBlock({
                allowedCharacterNames: storyboardCharacterContext.allowedCharacterNames,
                latestState: fallbackState,
                spatialBreadcrumb:
                  storyboardSpatialProjection?.ownerMode === "roleplay"
                    ? formatOwnerSpatialBreadcrumb(storyboardSpatialProjection)
                    : null,
              }),
              characterAppearanceContextBlock: storyboardAppearanceContextBlock,
              characterPromptLimit: storyboardCharacterPromptLimit,
            });
      if (debugLogsEnabled) {
        debugLog(
          "[debug/%s/storyboard-planner] nativeCharacterPrompts=%s settingEnabled=%s providerSupported=%s",
          ownerMode,
          structuredCharacterPrompts,
          useNovelAiCharacterPrompts,
          providerSupportsStructuredCharacterPrompts,
        );
        debugLog("[debug/%s/storyboard-planner] messages:\n%s", ownerMode, debugJson(illustratorMessages.messages));
      }

      let illustratorErrorMessage: string | null = null;
      let plan: PlannedStoryboard;
      const storyboardPlanSanitizerOptions = {
        sourceNarration,
        sections: sourceSections,
        keyframeCount: storyboardKeyframeCount,
        durationSeconds: storyboardDurationSeconds,
        aspectRatio: input.aspectRatio,
        allowedCharacterNames: storyboardCharacterContext.allowedCharacterNames,
        maxVisibleCharacters: storyboardMaxVisibleCharacters,
      } as const;
      let usedFallbackStoryboardPlanner = false;
      if (input.plannedStoryboard !== undefined) {
        const reviewedStoryboard = resolveStoryboardReviewPlanEnvelope(input.plannedStoryboard);
        illustratorErrorMessage = reviewedStoryboard.plannerError;
        const reviewedPlanHasRenderableKeyframe = storyboardPlanHasRenderableKeyframe(reviewedStoryboard.plan);
        usedFallbackStoryboardPlanner = reviewedStoryboard.usedFallbackPlanner || !reviewedPlanHasRenderableKeyframe;
        if (!reviewedPlanHasRenderableKeyframe && !illustratorErrorMessage) {
          illustratorErrorMessage =
            "Reviewed storyboard contained no usable keyframes. Marinara used narration-based fallback keyframes and skipped video generation.";
        }
        plan = sanitizeStoryboardPlan(reviewedStoryboard.plan, {
          ...storyboardPlanSanitizerOptions,
          narrationBeatMaxChars: usedFallbackStoryboardPlanner ? STORYBOARD_FALLBACK_BEAT_MAX_CHARS : undefined,
        });
        if (debugLogsEnabled) {
          debugLog("[debug/game/storyboard-illustrator] using reviewed client storyboard plan");
        }
      } else {
        try {
          const plannerOptions = gameGenOptions(
            conn.model ?? "",
            {
              stream: false,
              maxTokens: Math.min(
                32_000,
                Math.max(structuredCharacterPrompts ? 3600 : 2200, storyboardKeyframeCount * 900),
              ),
              responseFormat: { type: "json_object" },
              signal: storyboardAbortSignal,
            },
            parameters,
            conn.provider,
          );
          const parsedPlan = await completeStoryboardPlan({
            retryWithoutReasoning: shouldRetryStoryboardWithoutReasoning(
              { provider: conn.provider, baseUrl, treatAsLocalEndpoint: conn.treatAsLocalEndpoint },
              plannerOptions.reasoningEffort,
            ),
            customThinkingTags: parameters?.customThinkingTags,
            generate: async (withoutReasoning) => {
              if (withoutReasoning)
                logger.warn("[game/storyboard] Retrying unusable local planner output without reasoning");
              const result = await runGameChatComplete(
                provider,
                illustratorMessages.messages,
                {
                  ...plannerOptions,
                  ...(withoutReasoning
                    ? {
                        reasoningEffort: "none",
                        enabledParameters: { ...plannerOptions.enabledParameters, reasoningEffort: true },
                      }
                    : {}),
                },
                "Game storyboard illustrator",
                GAME_STORYBOARD_ILLUSTRATOR_TIMEOUT_MS,
              );
              if (debugLogsEnabled)
                debugLog(
                  "[debug/game/storyboard-illustrator] finishReason=%s usage=%s raw response:\n%s",
                  result.finishReason,
                  JSON.stringify(result.usage ?? null),
                  result.content,
                );
              return result;
            },
          });
          plan = sanitizeStoryboardPlan(parsedPlan, storyboardPlanSanitizerOptions);
        } catch (err) {
          if (storyboardAbortSignal.aborted) {
            throw abortReasonAsError(storyboardAbortSignal, "Game storyboard generation cancelled");
          }
          usedFallbackStoryboardPlanner = true;
          const plannerFailureReason = compactStoryboardText(err instanceof Error ? err.message : "", 900);
          illustratorErrorMessage = [
            plannerFailureReason ? `Storyboard planner failed: ${plannerFailureReason}` : "Storyboard planner failed.",
            "Marinara used narration-based fallback keyframes and skipped video generation.",
          ].join(" ");
          logger.warn(
            err,
            "[game/storyboard] Storyboard Illustrator failed; using fallback images and skipping video generation",
          );
          plan = fallbackStoryboardPlan({
            sourceNarration,
            sections: sourceSections,
            keyframeCount: storyboardKeyframeCount,
            durationSeconds: storyboardDurationSeconds,
            aspectRatio: input.aspectRatio,
            allowedCharacterNames: storyboardCharacterContext.allowedCharacterNames,
            maxVisibleCharacters: storyboardMaxVisibleCharacters,
          });
        }
      }
      const includeCharacterAppearanceAtRender = includeCharacterAppearance && usedFallbackStoryboardPlanner;

      const imgModel = imgConn.model || "";
      const imgBaseUrl = imgConn.baseUrl || "https://image.pollinations.ai";
      const imgApiKey = imgConn.apiKey || "";
      const imgSource = (imgConn as any).imageGenerationSource || imgModel;
      const imgComfyWorkflow = imgConn.comfyuiWorkflow || undefined;
      const imgServiceHint = imgConn.imageService || imgSource;
      const imgEndpointId = imgConn.imageEndpointId || undefined;
      const imgDefaults = resolveConnectionImageDefaults(imgConn);
      const imgQuality = resolveConnectionImageQuality(imgConn);
      const imgFallback = await resolveImageConnectionFallback(connections, imgConn.id);
      const imageSettings = await loadImageGenerationUserSettings(db);
      const backgroundSize = ownerMode === "game" ? imageSettings.game : imageSettings.illustration;
      const styleProfiles = imageSettings.styleProfiles;
      const genre = (setupCfg?.genre as string) || "";
      const setting = (setupCfg?.setting as string) || "";
      const artStyle = resolveGameSetupArtStylePrompt(setupCfg);
      const styleProfileId =
        ((setupCfg?.imageStyleProfileId as string | undefined) ?? (meta.imageStyleProfileId as string | undefined)) ||
        null;
      const imagePromptInstructions =
        ownerMode === "game" && typeof meta.gameImagePromptInstructions === "string"
          ? compactImagePromptInstructions(meta.gameImagePromptInstructions)
          : "";
      const useAvatarReferences = meta.storyboardAgentUseAvatarReferences !== false;
      const useStoryboardPromptTemplate =
        ownerMode === "game"
          ? meta.gameStoryboardUsePromptTemplate !== false
          : meta.roleplayStoryboardUsePromptTemplate !== false;
      const storyboardImagePromptTemplateId = trimmedStringOrNull(
        ownerMode === "game" ? meta.gameStoryboardImagePromptTemplateId : meta.roleplayStoryboardImagePromptTemplateId,
      );
      const storyboardImagePromptTemplates =
        ownerMode === "game" ? meta.gameStoryboardImagePromptTemplates : meta.roleplayStoryboardImagePromptTemplates;
      const { charReferenceByName, charReferenceSourceByName, charAvatarByName, charDescriptionByName } =
        storyboardCharacterContext;
      const storyboardPromptOverrideById = new Map(
        (input.promptOverrides ?? []).map((item) => [
          item.id,
          { prompt: item.prompt.trim(), negativePrompt: item.negativePrompt?.trim() || undefined },
        ]),
      );

      const buildStoryboardFrameIllustration = async (frameIndex: number, slugPrefix: string) => {
        const plannedFrame = reconcileStoryboardFrameForRendering({
          frame: plan.keyframes[frameIndex] ?? plan.keyframes[0]!,
          allowedCharacterNames: storyboardCharacterContext.allowedCharacterNames,
          sourceNarration,
          maxVisibleCharacters: storyboardMaxVisibleCharacters,
        });
        const characterPrompts = structuredCharacterPrompts
          ? resolveStoryboardCharacterPromptsForImage({
              prompts: plannedFrame.characterPrompts,
              characters: plannedFrame.characters,
              characterDescriptions: charDescriptionByName,
              includeCharacterAppearance: includeCharacterAppearanceAtRender,
              limit: storyboardCharacterPromptLimit,
            })
          : [];
        const illustration: SceneIllustrationRequest = {
          title: plannedFrame.title,
          prompt: plannedFrame.imagePrompt || plannedFrame.mangaPanelPrompt || plannedFrame.narrationBeat,
          reason: plannedFrame.narrationBeat || `Storyboard keyframe ${frameIndex + 1}`,
          characters: plannedFrame.characters,
          characterPrompts,
          slug: storyboardSlug(`${slugPrefix}-${frameIndex + 1}-${plannedFrame.title}`, `storyboard-${frameIndex + 1}`),
        };
        const characterIllustrationAssets = await collectIllustrationCharacterAssets({
          illustration,
          characterNames: plannedFrame.characters,
          trackedNpcs: storyboardCharacterContext.trackedNpcs,
          gameNpcs: ownerMode === "game" ? ((meta.gameNpcs as GameNpc[]) ?? []) : [],
          charReferenceByName,
          charReferenceSourceByName,
          charAvatarByName,
          charDescriptionByName,
          charOwnerByReference: storyboardCharacterContext.charOwnerByReference,
          includeReferenceImages: useAvatarReferences,
          includeCharacterDescriptions: includeCharacterAppearanceAtRender && characterPrompts.length === 0,
          maxReferenceImages: Math.max(0, storyboardReferenceImageLimit - (spatialLocationReferenceImage ? 1 : 0)),
        });
        const illustrationAssets = {
          ...characterIllustrationAssets,
          referenceImages: mergeSpatialLocationReferenceImages(
            spatialLocationReferenceImage,
            characterIllustrationAssets.referenceImages,
            storyboardReferenceImageLimit,
          ),
        };
        const ensureCharacterAppearance = includeCharacterAppearanceAtRender && characterPrompts.length === 0;
        return { plannedFrame, characterPrompts, illustration, illustrationAssets, ensureCharacterAppearance };
      };

      if (input.previewOnly) {
        const items = await Promise.all(
          plan.keyframes.map(async (_frame, frameIndex) => {
            const { plannedFrame, illustration, illustrationAssets, ensureCharacterAppearance } =
              await buildStoryboardFrameIllustration(frameIndex, "storyboard-preview");
            const compiled = await buildSceneIllustrationProviderPrompt({
              chatId: input.chatId,
              title: illustration.title,
              prompt: illustration.prompt,
              reason: illustration.reason,
              characters: illustration.characters,
              characterDescriptions: illustrationAssets.characterDescriptions,
              ensureCharacterAppearance,
              slug: illustration.slug,
              genre,
              setting,
              artStyle,
              imagePromptInstructions,
              referenceImages: illustrationAssets.referenceImages,
              locationReferenceImageAttached: spatialLocationReferenceImage != null,
              characterPrompts: illustration.characterPrompts,
              imgSource,
              imgModel,
              imgBaseUrl,
              imgApiKey,
              imgService: imgServiceHint,
              imgEndpointId,
              imgComfyWorkflow,
              imgDefaults,
              imgQuality,
              styleProfiles,
              styleProfileId,
              promptOverridesStorage,
              size: backgroundSize,
              useGamePromptTemplate: useStoryboardPromptTemplate,
              storyboardImagePromptTemplateId,
              storyboardImagePromptTemplates,
              preserveFullScenePrompt: true,
            });
            if (debugLogsEnabled) {
              debugLog(
                "[debug/game/storyboard-image-preview] frame=%d prompt:\n%s\nnegativePrompt:\n%s",
                frameIndex + 1,
                compiled.prompt,
                compiled.negativePrompt,
              );
            }
            const previewSize = resolveImagePromptReviewSize({
              connection: imgConn,
              prompt: compiled.prompt,
              width: backgroundSize.width,
              height: backgroundSize.height,
              imageDefaults: imgDefaults,
            });
            return {
              id: `storyboard:${frameIndex}`,
              kind: "illustration" as const,
              title: `Keyframe ${frameIndex + 1}: ${plannedFrame.title}`,
              prompt: compiled.prompt,
              negativePrompt: compiled.negativePrompt,
              width: previewSize.width,
              height: previewSize.height,
            };
          }),
        );
        return {
          items,
          plannedStoryboard: createStoryboardReviewPlanEnvelope({
            plan,
            plannerError: illustratorErrorMessage,
            usedFallbackPlanner: usedFallbackStoryboardPlanner,
          }),
          plannerWarning: illustratorErrorMessage,
        };
      }

      const snapshot =
        ownerMode === "game"
          ? await createGameStateStorage(db)
              .getByChatAndMessage(input.chatId, input.messageId, input.swipeIndex)
              .catch(() => null)
          : null;
      const storyboardRow = await storyboards.create({
        chatId: input.chatId,
        messageId: input.messageId,
        swipeIndex: input.swipeIndex,
        snapshotId: snapshot?.id ?? null,
        sessionNumber: ownerMode === "game" ? currentGameSessionNumber(meta) : null,
        turnNumber: ownerMode === "game" ? storyboardTurnNumberForMessage(allMessages, input.messageId) : null,
        title: plan.title,
        sourceNarration,
        sourceNarrationHash: roleplaySourceNarrationHash ?? sha256Hex(sourceNarration),
        status: "rendering_images",
        provider: conn.provider,
        model: conn.model ?? "",
        directorPrompt: illustratorMessages.systemPrompt,
        error: illustratorErrorMessage,
      });
      if (!storyboardRow) throw new Error("Storyboard metadata could not be saved");
      await storyboards.replaceKeyframes(
        storyboardRow.id,
        plan.keyframes.map((frame, index) => ({
          index,
          title: frame.title,
          sectionStartIndex: frame.sectionStartIndex,
          sectionEndIndex: frame.sectionEndIndex,
          anchorQuote: frame.anchorQuote,
          anchorKind: frame.anchorKind,
          narrationBeat: frame.narrationBeat,
          mangaPanelPrompt: frame.mangaPanelPrompt,
          imagePrompt: frame.imagePrompt,
          videoPrompt: frame.videoPrompt,
          characters: JSON.stringify(frame.characters),
          continuityNotes: frame.continuityNotes,
          cameraMotion: frame.cameraMotion,
          transitionHint: frame.transitionHint,
          durationSeconds: frame.durationSeconds,
          aspectRatio: frame.aspectRatio,
          status: "planned",
        })),
      );

      let videoRuntime: GameVideoRuntime | null = null;
      let videoPromptInstructions: string | null = null;
      let videoFallback: Awaited<ReturnType<typeof resolveVideoConnectionFallback>> = undefined;
      if (generateStoryboardVideos && !usedFallbackStoryboardPlanner) {
        const videoConnectionId =
          trimmedStringOrNull(meta.storyboardAgentVideoConnectionId) ??
          (ownerMode === "game" ? await resolveGameVideoConnectionId(meta, connections) : null);
        const videoConn = videoConnectionId ? await connections.getWithKey(videoConnectionId) : null;
        if (videoConn?.provider === "video_generation") {
          videoRuntime = resolveGameVideoRuntime(videoConn);
          videoPromptInstructions = videoConn.videoPromptInstructions;
          videoFallback = await resolveVideoConnectionFallback(connections, videoConn.id);
        }
      }

      const frameRows = await storyboards.listKeyframes(storyboardRow.id);
      const backgroundController = new AbortController();
      const backgroundSignal = backgroundController.signal;
      type StoryboardFrameRenderResult = {
        generatedImage: boolean;
        generatedVideo: boolean;
        imageFailure: boolean;
        videoFailure: boolean;
      };
      const renderStoryboardFrame = async (frame: (typeof frameRows)[number]): Promise<StoryboardFrameRenderResult> => {
        if (backgroundSignal.aborted) {
          await storyboards.updateKeyframe(frame.id, {
            status: "failed",
            error: "Storyboard generation was cancelled.",
          });
          return { generatedImage: false, generatedVideo: false, imageFailure: true, videoFailure: false };
        }
        await storyboards.updateKeyframe(frame.id, { status: "rendering_image", error: null });
        const { plannedFrame, characterPrompts, illustration, illustrationAssets, ensureCharacterAppearance } =
          await buildStoryboardFrameIllustration(frame.index, storyboardRow.id.slice(0, 8));
        await storyboards.updateKeyframe(frame.id, {
          imagePrompt: plannedFrame.imagePrompt,
          mangaPanelPrompt: plannedFrame.mangaPanelPrompt,
          characters: JSON.stringify(plannedFrame.characters),
        });
        if (debugLogsEnabled) {
          debugLog(
            "[debug/game/storyboard-image-assets] frame=%d visibleCharacters=%s referenceLimit=%d attachedRefs=%d requested=%s details=%s",
            frame.index + 1,
            plannedFrame.characters.join(", ") || "none",
            illustrationAssets.maxReferenceImages,
            illustrationAssets.referenceImages.length,
            illustrationAssets.requestedNames.join(", ") || "none",
            formatIllustrationAssetDebug(illustrationAssets),
          );
          if (characterPrompts.length > 0) {
            debugLog(
              "[debug/game/storyboard-image-assets] frame=%d nativeCharacterPrompts=%d prompts:\n%s",
              frame.index + 1,
              characterPrompts.length,
              debugJson(characterPrompts),
            );
          }
        }
        let sentIllustrationPrompt: string | null = null;
        let sentIllustrationNegativePrompt = "";
        const promptOverride = storyboardPromptOverrideById.get(`storyboard:${frame.index}`);
        try {
          const tag = await generateSceneIllustration({
            chatId: input.chatId,
            title: illustration.title,
            prompt: illustration.prompt,
            reason: illustration.reason,
            characters: illustration.characters,
            characterDescriptions: illustrationAssets.characterDescriptions,
            ensureCharacterAppearance,
            slug: illustration.slug,
            genre,
            setting,
            artStyle,
            imagePromptInstructions,
            referenceImages: illustrationAssets.referenceImages,
            locationReferenceImageAttached: spatialLocationReferenceImage != null,
            characterPrompts: illustration.characterPrompts,
            imgSource,
            imgModel,
            imgBaseUrl,
            imgApiKey,
            imgService: imgServiceHint,
            imgEndpointId,
            imgComfyWorkflow,
            imgDefaults,
            imgQuality,
            imgFallback,
            styleProfiles,
            styleProfileId,
            debugLog: debugLogsEnabled ? debugLog : undefined,
            promptOverridesStorage,
            size: backgroundSize,
            promptOverride: promptOverride?.prompt,
            negativePromptOverride: promptOverride?.negativePrompt,
            useGamePromptTemplate: useStoryboardPromptTemplate,
            storyboardImagePromptTemplateId,
            storyboardImagePromptTemplates,
            preserveFullScenePrompt: true,
            onCompiledPrompt: (compiled) => {
              sentIllustrationPrompt = compiled.prompt;
              sentIllustrationNegativePrompt = compiled.negativePrompt;
            },
            signal: backgroundSignal,
          });
          if (!tag) throw new Error("Image provider did not return a storyboard keyframe.");
          const galleryImage = await addGeneratedIllustrationToGallery({
            db: db,
            chatId: input.chatId,
            tag,
            illustration,
            model: imgModel,
            prompt: sentIllustrationPrompt,
            generation: buildChatImageGenerationRecord({
              prompt: sentIllustrationPrompt,
              connectionId: imgConn.id,
              negativePrompt: sentIllustrationNegativePrompt,
              characterPrompts: illustration.characterPrompts,
              referenceCharacterIds: illustrationAssets.referenceCharacterIds,
              referencePersonaId: illustrationAssets.referencePersonaId,
              referencePersonaSource: illustrationAssets.referencePersonaSource,
              locationImageId: spatialLocationReferenceImage ? storyboardSpatialProjection?.referenceImageId : null,
            }),
          });
          if (!galleryImage) throw new Error("Storyboard keyframe image could not be saved to gallery.");
          await storyboards.updateKeyframe(frame.id, { chatImageId: galleryImage.id, status: "image_complete" });

          if (videoRuntime) {
            await storyboards.update(storyboardRow.id, { status: "rendering_videos" }, storyboardRow.chatId);
            await storyboards.updateKeyframe(frame.id, { status: "rendering_video" });
            let savedFilePath: string | null = null;
            let metadataSaved = false;
            try {
              const galleryImagePath = resolveGalleryImagePath(galleryImage);
              if (!galleryImagePath) throw new Error("Storyboard keyframe image file could not be found.");
              const referenceImage = await readOmniReferenceImage(
                galleryImagePath,
                sourceGalleryImagePathForMetadata(galleryImage),
              );
              const refinementSourceSections = storyboardSectionsForRange(
                sourceSections,
                plannedFrame.sectionStartIndex,
                plannedFrame.sectionEndIndex,
              );
              const animationExecution = await executeStoryboardImageAwareAnimation({
                referenceImage,
                motionIntent: plannedFrame.narrationBeat,
                refinementEnabled: meta.storyboardAgentImageAwareShotPlanningEnabled !== false,
                refine: async (exactReferenceImage) => {
                  const refinementMessages = buildStoryboardAnimationRefinementMessages({
                    templates: meta.storyboardAgentAnimationRefinementTemplates,
                    templateId: meta.storyboardAgentAnimationRefinementTemplateId,
                    title: plannedFrame.title,
                    motionIntent: plannedFrame.narrationBeat,
                    imagePrompt: galleryImage.prompt || plannedFrame.imagePrompt,
                    sourceSections:
                      refinementSourceSections.length > 0
                        ? buildStoryboardSectionsBlock(refinementSourceSections)
                        : plannedFrame.anchorQuote,
                    characters: plannedFrame.characters,
                    durationSeconds: plannedFrame.durationSeconds,
                    aspectRatio: plannedFrame.aspectRatio,
                    referenceImage: exactReferenceImage,
                    videoPromptInstructions,
                  });
                  if (debugLogsEnabled) {
                    debugLog(
                      "[debug/%s/storyboard-animation-refinement] frame=%d messages:\n%s",
                      ownerMode,
                      frame.index + 1,
                      debugJson(redactStoryboardAnimationRefinementMessages(refinementMessages)),
                    );
                  }
                  const refinementResult = await runGameChatComplete(
                    provider,
                    refinementMessages,
                    gameGenOptions(
                      conn.model ?? "",
                      {
                        stream: false,
                        maxTokens: 800,
                        signal: backgroundSignal,
                      },
                      parameters,
                      conn.provider,
                    ),
                    "Storyboard illustration-aware animation planner",
                    GAME_STORYBOARD_ANIMATION_REFINEMENT_TIMEOUT_MS,
                  );
                  const refinementContent = refinementResult.content || "";
                  if (isLikelyTruncatedJsonResponse(refinementContent, refinementResult.finishReason)) {
                    throw new Error("Animation Planner returned a truncated image-aware motion beat");
                  }
                  const extraction = extractLeadingThinkingBlocks(refinementContent, parameters?.customThinkingTags);
                  const refinement = resolveStoryboardAnimationRefinement(
                    extraction.content,
                    plannedFrame.narrationBeat,
                    [videoPromptInstructions],
                  );
                  if (!refinement) {
                    throw new Error("Animation Planner returned no usable image-aware motion beat");
                  }
                  if (debugLogsEnabled) {
                    debugLog(
                      "[debug/%s/storyboard-animation-refinement] frame=%d classification=%s refined motion:\n%s",
                      ownerMode,
                      frame.index + 1,
                      refinement.classification,
                      refinement.narrationBeat,
                    );
                  }
                  return refinement;
                },
                onRefinementError: (err) => {
                  if (backgroundSignal.aborted) {
                    throw abortReasonAsError(backgroundSignal, "Storyboard animation refinement cancelled");
                  }
                  logger.warn(
                    err,
                    "[game/storyboard] illustration-aware animation refinement failed for frame %s; using planned motion beat",
                    frame.id,
                  );
                  if (debugLogsEnabled) {
                    debugLog(
                      "[debug/%s/storyboard-animation-refinement] frame=%d fallback=planned-motion-beat",
                      ownerMode,
                      frame.index + 1,
                    );
                  }
                },
                formatPrompt: async (narrationBeat) => {
                  const promptBuild = await buildStoryboardGalleryAnimatePrompt({
                    promptOverridesStorage,
                    galleryImage,
                    plannedFrame: { ...plannedFrame, narrationBeat },
                    frameIndex: frame.index,
                    setupConfig: setupCfg,
                    latestState: fallbackState,
                    meta,
                    artStyle,
                    promptLimits: videoRuntime.promptLimits,
                    ownerMode,
                    debugMode: requestDebug,
                  });
                  return promptBuild.prompt;
                },
                persistPrompt: async ({ prompt, classification }) => {
                  await storyboards.updateKeyframe(frame.id, {
                    videoPrompt: prompt,
                    animationSuitability: classification,
                  });
                  if (debugLogsEnabled) {
                    debugLog("[debug/game/storyboard-video] frame=%d prompt:\n%s", frame.index + 1, prompt);
                  }
                },
                generateVideo: ({ prompt, referenceImage: exactReferenceImage }) =>
                  generateVideo(
                    videoRuntime.source,
                    videoRuntime.baseUrl,
                    videoRuntime.apiKey,
                    videoRuntime.serviceHint,
                    {
                      prompt,
                      model: videoRuntime.model,
                      durationSeconds: Math.min(videoRuntime.maxDurationSeconds, plannedFrame.durationSeconds),
                      aspectRatio: plannedFrame.aspectRatio,
                      resolution: videoRuntime.resolution,
                      comfyWorkflow: videoRuntime.comfyWorkflow,
                      comfyLoras: videoRuntime.comfyLoras,
                      customHeaders: videoRuntime.customHeaders,
                      fps: videoRuntime.comfyFps,
                      atlasModelOptions: videoRuntime.atlasModelOptions,
                      referenceImage: exactReferenceImage,
                      publicReferenceUpload: videoRuntime.publicReferenceUpload,
                      fallback: videoFallback,
                      debugMode: debugOverrideEnabled,
                      signal: backgroundSignal,
                    },
                  ),
              });
              const generated = animationExecution.generated;
              const prompt = animationExecution.prompt;
              const filePath = await saveVideoToDisk(input.chatId, generated.base64);
              savedFilePath = filePath;
              const videoRow = await sceneVideos.create({
                chatId: input.chatId,
                filePath,
                sourceIllustrationTag: `storyboard:${storyboardRow.id}:${frame.index}`,
                sourceIllustrationPath: sourceGalleryImagePathForMetadata(galleryImage),
                prompt,
                provider: videoRuntime.source,
                model: videoRuntime.model,
                durationSeconds: Math.min(videoRuntime.maxDurationSeconds, plannedFrame.durationSeconds),
                aspectRatio: plannedFrame.aspectRatio,
              });
              if (!videoRow) throw new Error("Storyboard video metadata could not be saved.");
              metadataSaved = true;
              await storyboards.updateKeyframe(frame.id, { sceneVideoId: videoRow.id, status: "complete" });
              return { generatedImage: true, generatedVideo: true, imageFailure: false, videoFailure: false };
            } catch (err) {
              if (savedFilePath && !metadataSaved) {
                await removeSavedVideoFromDisk(savedFilePath).catch((cleanupErr) => {
                  logger.warn(cleanupErr, "[game/storyboard] Failed to clean up orphaned video file %s", savedFilePath);
                });
              }
              const message = err instanceof Error ? err.message : "Storyboard keyframe video generation failed";
              logger.warn(err, "[game/storyboard] video generation failed for frame %s", frame.id);
              await storyboards.updateKeyframe(frame.id, { status: "image_complete", error: message });
              return { generatedImage: true, generatedVideo: false, imageFailure: false, videoFailure: true };
            }
          }
          return { generatedImage: true, generatedVideo: false, imageFailure: false, videoFailure: false };
        } catch (err) {
          const message = err instanceof Error ? err.message : "Storyboard keyframe image generation failed";
          logger.warn(err, "[game/storyboard] image generation failed for frame %s", frame.id);
          await storyboards.updateKeyframe(frame.id, { status: "failed", error: message });
          return { generatedImage: false, generatedVideo: false, imageFailure: true, videoFailure: false };
        }
      };
      const frameResults: StoryboardFrameRenderResult[] = [];
      let nextFrameIndex = 0;
      const runFrameWorker = async () => {
        while (nextFrameIndex < frameRows.length) {
          const index = nextFrameIndex;
          nextFrameIndex += 1;
          const frame = frameRows[index];
          if (!frame) continue;
          frameResults[index] = await renderStoryboardFrame(frame);
        }
      };
      const requestedFrameWorkerLimit =
        meta.gameSequentialAgents === true
          ? 1
          : videoRuntime
            ? GAME_STORYBOARD_VIDEO_FRAME_CONCURRENCY
            : GAME_STORYBOARD_IMAGE_FRAME_CONCURRENCY;
      const frameWorkerLimit = resolveSceneIllustrationGenerationConcurrency(
        {
          imgSource,
          imgModel,
          imgBaseUrl,
          imgService: imgServiceHint,
        },
        requestedFrameWorkerLimit,
      );
      const frameWorkerCount = Math.min(frameWorkerLimit, frameRows.length);
      const initialStoryboard = await serializeGameTurnStoryboard({
        storyboards,
        gallery,
        sceneVideos,
        row: storyboardRow,
      });
      const releaseBackgroundStoryboardLock = releaseStoryboardLock;
      releaseStoryboardLock = null;

      const backgroundRendering = (async () => {
        const backgroundTimeout = setTimeout(() => {
          backgroundController.abort(
            new Error(
              `Game storyboard media rendering timed out after ${Math.round(GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS / 1000)} seconds`,
            ),
          );
        }, GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS);
        backgroundTimeout.unref?.();

        try {
          await Promise.all(Array.from({ length: frameWorkerCount }, () => runFrameWorker()));
          const imageFailures = frameResults.filter((result) => result.imageFailure).length;
          const generatedImages = frameResults.filter((result) => result.generatedImage).length;
          const videoFailures = frameResults.filter((result) => result.videoFailure).length;
          const generatedVideos = frameResults.filter((result) => result.generatedVideo).length;

          const finalStatus: GameStoryboardStatus =
            generatedImages === 0
              ? "failed"
              : imageFailures > 0 ||
                  generatedImages < plan.keyframes.length ||
                  videoFailures > 0 ||
                  (videoRuntime && generatedVideos < plan.keyframes.length)
                ? "partial"
                : "complete";
          const updatedStoryboard = await storyboards.update(
            storyboardRow.id,
            { status: finalStatus },
            storyboardRow.chatId,
          );
          if (!updatedStoryboard) throw new Error("Storyboard metadata could not be reloaded");
          const storyboardAgentConfigId = trimmedStringOrNull(meta.storyboardAgentConfigId);
          if (ownerMode === "roleplay" && generatedImages > 0 && storyboardAgentConfigId) {
            await agents
              .saveRun({
                agentConfigId: storyboardAgentConfigId,
                chatId: input.chatId,
                messageId: input.messageId,
                result: {
                  agentId: storyboardAgentConfigId,
                  agentType: STORYBOARD_AGENT_ID,
                  type: "image_prompt",
                  data: {
                    storyboardId: storyboardRow.id,
                    ownerMode,
                    generatedImages,
                    generatedVideos,
                  },
                  tokensUsed: 0,
                  durationMs: Date.now() - storyboardStartedAt,
                  success: true,
                  error: null,
                },
              })
              .catch((runError) => {
                logger.warn(runError, "[storyboard] Failed to save successful Roleplay Storyboard cadence run");
              });
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : "Storyboard media rendering failed";
          logger.warn(err, "[game/storyboard] background media rendering failed for storyboard %s", storyboardRow.id);
          await storyboards
            .update(storyboardRow.id, { status: "failed", error: message }, storyboardRow.chatId)
            .catch((updateErr) => {
              logger.warn(
                updateErr,
                "[game/storyboard] failed to persist background media rendering error for storyboard %s",
                storyboardRow.id,
              );
            });
        } finally {
          clearTimeout(backgroundTimeout);
          releaseBackgroundStoryboardLock?.();
        }
      })();
      retainTask(backgroundRendering);

      return {
        storyboard: initialStoryboard,
      };
    } catch (err) {
      logger.warn(err, "[game/storyboard] Storyboard generation failed for chat %s", input.chatId);
      const message = err instanceof Error ? err.message : "Storyboard generation failed";
      return new GameRouteRefusal(502, { error: message });
    } finally {
      releaseStoryboardLock?.();
    }
  };

  return { listStoryboards, generateStoryboard };
}
