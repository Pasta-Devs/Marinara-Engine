import { createRoomGameRuntime, type RoomGameRuntime } from "../services/multiplayer/game-runtime.js";
import type { MultiplayerService } from "../services/multiplayer/service.js";
import { guardSoloGameWrite } from "../services/multiplayer/pending-game-reply.js";
import { assertRoomGameSettled, hostsLiveRoom } from "../services/multiplayer/generation-policy.js";
import { sendSseEvent, startSseKeepalive, startSseReply } from "./generate/sse.js";
import type { ActiveAgentRun } from "./generate/retry-agents-route.js";
import { clampGenerationMaxOutputTokens } from "../services/generation/output-token-limits.js";
import { isPartyNpcId } from "../services/generation/game-party-utils.js";
import {
  TTS_SETTINGS_KEY,
  rollDieSecurely,
  rollSymbolDiceNotation,
  normalizeWeatherType,
  buildChatImageGenerationRecord,
  type MultiplayerStoredRoom,
  gameRouteConcludeSessionSchema,
  gameRouteDiceRollSchema,
  gameRouteGameStartSchema,
  gameRouteJsonRepairApplySchema,
  gameRouteMapBindingSchema,
  gameRouteMapGenerateSchema,
  gameRouteMapMoveSchema,
  gameRouteRecruitPartyMemberSchema,
  gameRouteRegenerateCharacterSheetSchema,
  gameRouteRegenerateSessionConclusionSchema,
  gameRouteRegenerateSessionLorebookSchema,
  gameRouteRemovePartyMemberSchema,
  gameRouteSetupSchema,
  gameRouteStartSessionSchema,
  gameRouteStateTransitionSchema,
  gameRouteUpdateCampaignProgressionSchema,
  gameRouteWorldBriefWriteSchema,
  gameRouteWorldCanonReadSchema,
  gameRouteWorldKitWriteSchema,
  gameRouteMarinaraJoinBodySchema,
  gameRouteMarinaraUpgradeLegacyPreviewQuerySchema,
  gameRouteMarinaraUpgradeLegacyBodySchema,
  gameRouteSkillCheckSchema,
  gameRouteMoraleSchema,
  gameRouteCombatRoundPartySchema,
  gameRouteCombatNarrateBodySchema,
  gameRouteCombatTacticalStartBodySchema,
  gameRouteCombatTacticalActionBodySchema,
  gameRouteTimeAdvanceBodySchema,
  gameRouteWeatherUpdateBodySchema,
  gameRouteEncounterRollBodySchema,
  gameRouteReputationUpdateBodySchema,
  gameRouteJournalEntryBodySchema,
  gameRouteTownInteriorQuerySchema,
  gameRouteTownVisitBodySchema,
  gameRouteMapWalkBodySchema,
  gameRouteMapLeaveBodySchema,
  gameRouteMapEnterBodySchema,
  gameRouteWorldTownQuerySchema,
  gameRouteWorldInteriorQuerySchema,
  gameRouteWorldKitsReadBodySchema,
  gameRouteWorldPeopleQuerySchema,
  gameRouteWorldBodySchema,
  gameRouteOverworldWalkBodySchema,
  gameRouteEntryIndexSchema,
  gameRouteJournalEntriesBodySchema,
  gameRouteNotesBodySchema,
  gameRouteExperienceStateBodySchema,
  gameRouteExperienceStateImportSchema,
  gameRouteExperienceGenerationSchema,
  gameRouteWidgetsBodySchema,
  gameRoutePartyTurnSchema,
  gameRouteSpotifyCandidatesSchema,
  gameRouteSpotifyPlaySchema,
  gameRouteSceneWrapSchema,
  gameRouteGenerateAssetsSchema,
  gameRouteGenerateSceneVideoSchema,
  gameRouteListStoryboardsQuerySchema,
  gameRouteGenerateStoryboardSchema,
  gameRouteCheckpointCreateSchema,
  gameRouteCheckpointLoadSchema,
  GAME_EXPERIENCE_ID_PATTERN,
  GAME_EXPERIENCE_ID_MAX_CHARS,
  MAX_EXPERIENCE_STATE_CHARS,
  readPersonaFields,
  recordOrEmpty,
} from "@marinara-engine/shared";
import {
  gameStoryFromMetadata,
  readStoryLedger,
  storyPlaceSeasons,
  storyState,
  worldEditsSchema,
  worldKitFile,
  readWorldKitFile,
  parseWorldKit,
  WORLD_STARTER_KITS,
  WORLD_SHARE_FILE_MAX_BYTES,
  worldKitArtFamily,
} from "@marinara-engine/shared";
import { gameDataEditRequestSchema } from "@marinara-engine/shared";
// Routes: Game Mode
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { randomInt } from "node:crypto";
import { sha256Hex } from "../utils/sha256.js";
import { z } from "zod";
import { IMPORTED_GAME_ENGINE_ANCHOR_PREFIX } from "../db/file-backed-store.js";
import { checkMapPack, readMapPack, type MapPackCheckInput } from "../services/game/map-pack.service.js";
import { AppError, appErrorFields } from "../lib/app-error.js";
import { debugJson, logger, logDebugOverride } from "../lib/logger.js";
import { failureLevel } from "../lib/log-context.js";
import { narrateCombatBeats, NoCombatNarratorError } from "../services/game/combat-narration.service.js";
import {
  buildWorldKitWritingPrompt,
  readWrittenWorldKit,
  worldKitRepairPrompt,
} from "../services/game/world-kit-writer.js";
import {
  buildWorldBriefPrompt,
  buildWorldCanonPrompt,
  loreBatches,
  mergeWorldCanon,
  readWrittenWorldBrief,
  worldBriefRepairPrompt,
} from "../services/game/world-brief-writer.js";
import { registerSequentialGameTasks, retainSequentialGameTask } from "../services/game/sequential-tasks.js";
import { createChatsStorage, withChatMetadataPatchQueue } from "../services/storage/chats.storage.js";
import { loadGameWorld, saveGameWorldSnapshot } from "../services/game/game-world.service.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import { createCharacterGalleryStorage } from "../services/storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../services/storage/persona-gallery.storage.js";
import { createGalleryStorage } from "../services/storage/gallery.storage.js";
import { createGameSceneVideosStorage } from "../services/storage/game-scene-videos.storage.js";
import { createGameStoryboardsStorage } from "../services/storage/game-storyboards.storage.js";
import {
  createGameStateStorage,
  parseStoredRulesetLive,
  parseStoredRulesetClocks,
} from "../services/storage/game-state.storage.js";
import {
  createGameEngineStateStorage,
  EXPERIENCE_GAME_TYPE_PREFIX,
} from "../services/storage/game-engine-state.storage.js";
import { createSpatialContextStorage } from "../services/storage/spatial-context.storage.js";
import { formatOwnerSpatialBreadcrumb, resolveOwnerSpatialProjection } from "../services/spatial-context/projection.js";
import {
  parseStoredSpatialDefinition,
  resolveEffectiveSpatialState,
} from "../services/spatial-context/state-resolution.js";
import {
  GameMapBindingError,
  updateGameMapBinding,
  type UpdateGameMapBindingInput,
} from "../services/spatial-context/game-map-binding.js";
import { createLorebooksStorage } from "../services/storage/lorebooks.storage.js";
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import { type ChatCompletionResult, type ChatMessage, type ChatOptions } from "../services/llm/base-provider.js";
import { isRollableDiceNotation, rollDice, symbolDiceResolution } from "../services/game/dice.service.js";
import { formatInitialGameGmConnectionError } from "../services/game/initial-game-setup.js";
import { buildPartySystemPrompt } from "../services/game/party-prompts.js";
import { normalizeCharacterLookupName } from "../services/game/name-normalization.js";
import { npcStoryProfilesFromRequest, npcStoryProfilesForReview } from "../services/game/npc-story-profile.js";
import {
  buildPromptMacroContext,
  resolveMacrosWithVariableSnapshot,
  setLorebookEntryCounts,
} from "../services/prompt/index.js";
import { listPartySprites } from "../services/game/sprite.service.js";
import {
  buildSceneAnalyzerSystemPrompt,
  buildSceneAnalyzerUserPrompt,
  compactImagePromptInstructions,
  type SceneAnalyzerContext,
} from "../services/sidecar/scene-analyzer.js";
import { postProcessSceneResult, type PostProcessContext } from "../services/sidecar/scene-postprocess.js";
import { buildMapGenerationPrompt } from "../services/game/map.service.js";
import {
  ensureGameMapId,
  getGameMapId,
  getGameMapsFromMeta,
  withActiveGameMapMeta,
} from "../services/game/map-position.service.js";
import { addMinutes, formatGameTime, createInitialTime, type GameTime } from "../services/game/time.service.js";
import { generateWeather, inferBiome, shouldWeatherChange } from "../services/game/weather.service.js";
import { processReputationActions } from "../services/game/reputation.service.js";
import { findCharAvatarFuzzy } from "../services/game/npc-avatar-utils.js";
import {
  buildCheckpointGameMetadataRestore,
  buildCheckpointWorldEditsRestore,
  readCheckpointCharacterIds,
  createCheckpointService,
  type CapturedEngineState,
  type CheckpointTrigger,
  type StoredCheckpointRow,
} from "../services/game/checkpoint.service.js";
import { stripGmCommandTags } from "../services/game/segment-edits.js";
import { processLorebooks, type LorebookScanResult } from "../services/lorebook/index.js";
import { resolveLorebookScopeExclusions } from "../services/lorebook/game-lorebook-scope.js";
import {
  VIDEO_GENERATION_SETTINGS_KEY,
  GAME_STORYBOARD_ANIMATION_DURATION_SECONDS_DEFAULT,
  normalizeVideoGenerationUserSettings,
  scoreMusic,
  musicAreaSlug,
  scoreAmbient,
  normalizeWorldCustomFields,
  parseTrackerFieldLocks,
  parseTrackerHiddenFields,
  gameWorldKitFromMetadata,
  gameWorldBattlefields,
  gameArtFamily,
  worldAssetsForFamily,
  lastGamePlace,
  worldPlaceInForce,
  worldPresent,
  worldOverworldSpot,
  worldTrip,
  worldIsSite,
  worldSettlementOf,
  worldSeason,
  worldSiteLocks,
  worldWalkFromMetadata,
  worldWalkJoined,
  worldTown,
  worldTownDoor,
  worldTownMinutes,
  worldTownPath,
  WORLD_WALK_STEPS_MAX,
  worldTownSpotFromMetadata,
  worldTownVisitFromMetadata,
  dungeonSetFor,
  dungeonSetForPlace,
  gameDungeonMapFromPlaceMap,
  gameDungeonMapSchema,
  gameDungeonOnWayOut,
  worldPlaceMap,
  worldCast,
  generateDungeonMap,
  gameDungeonSeed,
  gameDungeonMapFromDungeon,
  dungeonFromGameDungeonMap,
  dungeonPath,
  dungeonWalkMinutes,
  gameDungeonMapFromMetadata,
  gameDungeonWalkFromMetadata,
  type GameDungeonMap,
  type GameDungeonWalk,
  worldInterior,
  worldPlaceByName,
  worldAddedPlace,
  type WorldTownVisit,
  type GameWorld,
  type WorldWalk,
  readReputationTags,
  stripReputationTags,
  normalizeIllustratorImagesPerGeneration,
  resolveGameSetupArtStylePrompt,
  STORYBOARD_AGENT_ID,
  extractLeadingThinkingBlocks,
} from "@marinara-engine/shared";
import { parseJsonField, resolveVisibleGameStateAnchor } from "./generate/generate-route-utils.js";
import { fitMessagesToModelAccessContext } from "../services/generation/model-access-policy.js";
import { getChatGenerationTimeoutMs, isDebugAgentsEnabled, isOverworldGamesEnabled } from "../config/runtime-config.js";
import type {
  GameActiveState,
  GameSetupConfig,
  GameMap,
  GameNpc,
  GameStoryboardStatus,
  SceneIllustrationRequest,
  PartyArc,
} from "@marinara-engine/shared";
import { getAssetManifest } from "../services/game/asset-manifest.service.js";
import {
  generateNpcPortrait,
  generateBackground,
  generateSceneIllustration,
  resolveSceneIllustrationGenerationConcurrency,
  resolveSceneIllustrationReferenceImageLimit,
  supportsSceneIllustrationStructuredCharacterPrompts,
  buildBackgroundProviderPrompt,
  buildNpcPortraitProviderPrompt,
  buildSceneIllustrationProviderPrompt,
} from "../services/game/game-asset-generation.js";
import { resolveGalleryImagePath } from "../services/image/gallery-image-path.js";
import {
  generateVideo,
  removeSavedVideoFromDisk,
  saveVideoToDisk,
  type VideoReferenceImage,
} from "../services/video/video-generation.js";
import { resolveGameVideoRuntime, type GameVideoRuntime } from "../services/video/game-video-runtime.js";
import {
  buildStoryboardAnimationRefinementMessages,
  executeStoryboardImageAwareAnimation,
  redactStoryboardAnimationRefinementMessages,
  resolveStoryboardAnimationRefinement,
} from "../services/video/storyboard-animation-refinement.js";
import { resolveNovelAiCharacterPromptLimit } from "../services/image/character-prompts.js";
import {
  resolveConnectionImageDefaults,
  resolveConnectionImageQuality,
} from "../services/image/image-generation-defaults.js";
import { resolveImagePromptReviewSize } from "../services/image/image-prompt-review.js";
import {
  mergeSpatialLocationReferenceImages,
  resolveSpatialLocationReferenceImage,
} from "../services/image/spatial-location-reference.js";
import {
  resolveImageConnectionFallback,
  resolveVideoConnectionFallback,
} from "../services/generation/media-connection-fallback.js";
import {
  loadImageGenerationUserSettings,
  type ImageGenerationSize,
} from "../services/image/image-generation-settings.js";
import { createPromptOverridesStorage } from "../services/storage/prompt-overrides.storage.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { gameTtsEmotionIndicatorsEnabled } from "../services/tts-emotion-guidance.js";
import { applyStoryboardAgentSettings } from "../services/game/storyboard-agent-settings.js";
import {
  STORYBOARD_FALLBACK_BEAT_MAX_CHARS,
  completeStoryboardPlan,
  shouldRetryStoryboardWithoutReasoning,
  createStoryboardReviewPlanEnvelope,
  resolveStoryboardReviewPlanEnvelope,
  storyboardPlanHasRenderableKeyframe,
} from "../services/game/storyboard-planner-fallback.js";
import {
  selectPreviousSuccessfulStoryboard,
  selectRoleplayStoryboardEpisode,
} from "../services/roleplay/storyboard-episode.js";
import { buildRoleplayStoryboardMessages } from "../services/roleplay/storyboard-prompts.js";
import { compactVideoPromptText, excerptIllustrationPromptForVideo } from "../services/video/prompt-context.js";
import { loadGameVideoPrompt } from "../services/video/game-video-prompt.js";
import { resolveSceneVideoPrompt, SceneVideoPromptReviewError } from "../services/video/scene-video-prompt-review.js";
import { openGameSceneVideoFile } from "../platform/game-scene-video-files.js";
import { sendValidatedMediaFile } from "../utils/media-file-security.js";
import { passGameInventoryTime } from "../services/game/game-inventory.service.js";
import { gameRepliesBefore } from "../services/game/game-market.service.js";
import { notFound } from "../utils/not-found.js";
import { trimmedStringOrNull } from "../utils/large-json.js";
import {
  mergeStoredGenerationParameters,
  resolveConnection,
  createGameMainProvider,
  resolveStoredGameGenerationParameters,
  GAME_SETUP_DEFAULT_OUTPUT_TOKENS,
  gameGenOptions,
  runGameChatComplete,
  isLikelyTruncatedJsonResponse,
  resolveGameModelAccessPolicy,
  gameAssetGenerationLocks,
  acquireGameAssetGenerationLock,
  runGameChatStream,
  EXPERIENCE_GENERATION_MIN_OUTPUT_TOKENS,
  inheritsChatGenerationParameters,
  GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS,
  GAME_STORYBOARD_ILLUSTRATOR_TIMEOUT_MS,
  abortReasonAsError,
  GAME_STORYBOARD_ANIMATION_REFINEMENT_TIMEOUT_MS,
  GAME_STORYBOARD_VIDEO_FRAME_CONCURRENCY,
  GAME_STORYBOARD_IMAGE_FRAME_CONCURRENCY,
  GAME_ASSET_PORTRAIT_CONCURRENCY,
  GAME_ASSET_GENERATION_TIMEOUT_MS,
  createResponseAbortTracker,
} from "../services/game/game-generation-runtime.js";
import {
  jsonRepairErrorBody,
  isJsonRepairRouteResult,
  GameRouteRefusal,
  sendJsonRepairError,
} from "../services/game/game-request-results.js";
import {
  currentGameSessionNumber,
  isIllustrationAllowed,
  buildStoryboardCharacterContext,
  collectIllustrationCharacterAssets,
  buildGameIllustratorAppearanceContextBlock,
  formatIllustrationAssetDebug,
  emptyIllustrationCharacterAssetMaps,
  createIllustrationAppearanceResolver,
  addRequestedCharacterIllustrationAssets,
  addChatPersonaIllustrationAssets,
} from "../services/game/game-illustration-assets.js";
import { normalizeJournalMatch } from "../services/game/journal.service.js";
import { parseStoredJson } from "../services/game/jsonish.js";
import {
  type StoredChatRecord,
  parseMeta,
  parseJSON,
  parseChatCharacterIds,
  mirrorGameMessageToDiscord,
  updateLatestGameStateWithTrackerLocks,
  gameChatCardIds,
} from "../services/game/game-chat-records.js";
import { getStoredPartyCharacterIds, buildPartyNpcId } from "../services/game/game-party-roster.js";
import { type CreateGameRequest } from "../services/multiplayer/game-runtime.js";
import {
  normalizeStoryboardKeyframeCount,
  recoverStaleGameStoryboards,
  storyboardRecoveryCutoff,
  serializeGameTurnStoryboard,
  resolveMessageContentForSwipe,
  compactStoryboardSourceNarration,
  normalizeStoryboardSections,
  normalizeStoryboardDuration,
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
} from "../services/game/game-storyboards.js";
import { withWorldLock } from "../services/game/game-world.service.js";
import { normalizeMapGenerationContext } from "../services/game/map.service.js";
import {
  resolveGameImageConnectionId,
  selectLatestGameTurnNarration,
  createDynamicGameImagePromptGenerator,
  generatedBackgroundSlug,
  gameImagePromptReviewId,
  summarizeIllustrationFromNarration,
  readNpcStoryProfiles,
  undescribedPortraitNpcNames,
  pickFallbackBackgroundTag,
} from "../services/game/game-image-prompts.js";
import {
  buildSceneAssetNpcCandidates,
  type SceneAssetNpcAvatarEntry,
  upsertGameNpcAvatarEntries,
  addExistingNpcAvatar,
  buildNpcAvatarUrl,
  findNpcRecordByName,
  findRecordByName,
  resolveNpcPortraitAppearance,
  buildGeneratedNpcAvatarEntries,
} from "../services/game/scene-asset-npcs.js";
import {
  resolveGameVideoConnectionId,
  addGeneratedIllustrationToGallery,
  readOmniReferenceImage,
  sourceGalleryImagePathForMetadata,
  serializeGameSceneVideo,
  GAME_SCENE_VIDEO_FILENAME_RE,
  galleryImageBelongsToGameScope,
  sceneTitleFromGalleryImage,
  resolveGeneratedIllustrationAssetPath,
  sourceIllustrationPathForMetadata,
  sceneTitleFromIllustrationTag,
  collectOmniCharacterNames,
  latestNarrationSummary,
  buildOmniSettingLine,
} from "../services/game/game-scene-media.js";
import { selectSessionForNextStart } from "../services/game/session.service.js";
import { createGameMetaLoaders } from "../services/game/game-meta-loaders.js";
import { createGameSetup } from "../services/game/game-setup.service.js";
import { createGameSessions } from "../services/game/game-sessions.service.js";
import { createGameParty } from "../services/game/game-party.service.js";
import { createGameCombat } from "../services/game/game-combat.service.js";
import { createGameStateActions } from "../services/game/game-state-actions.service.js";
import { createGameJournal } from "../services/game/game-journal.service.js";
import { createGameWorldMaker } from "../services/game/game-world-maker.service.js";
import { createGameHandEdits } from "../services/game/game-data-edit.service.js";
import { createGameSceneMusic } from "../services/spotify/game-spotify-music.service.js";

/** Newest per-anchor experience saves kept per chat (#5102): swipe-back rewind only targets
 *  recent anchors and checkpoint restore reads the blob captured in the checkpoint row, so
 *  older rows are unreachable — pruning them bounds the chat's game_engine_state shard. */
const EXPERIENCE_STATE_KEEP_ANCHORS = 100;
/** Route-level body ceiling for the experience-state import (#5405): the PUT's per-save formula
 *  (up to 6 raw bytes per stored UTF-16 unit, for \uXXXX escapes) scaled by the row cap, plus a
 *  small per-row envelope for the anchor fields and a fixed slack for the array wrapper. Stays
 *  under the app-wide 256 MiB ceiling, so an oversize import still dies at the socket with 413. */
const EXPERIENCE_STATE_IMPORT_BODY_LIMIT =
  (MAX_EXPERIENCE_STATE_CHARS * 6 + 1_024) * EXPERIENCE_STATE_KEEP_ANCHORS + 16_384;

/** At most this many lore batches are read for one world, about 96,000 characters of lore. */
const WORLD_CANON_MAX_BATCHES = 8;

function createResponseAbortSignal(reply: FastifyReply, timeoutMs: number, label: string): AbortSignal {
  return createResponseAbortTracker(reply, timeoutMs, label).signal;
}

/** Sends a Game service's refusal, a JSON repair's 422 included, with its own status and body; any other result is
 *  returned for Fastify to send. */
function sendGameServiceResult(reply: FastifyReply, result: unknown): unknown {
  if (isJsonRepairRouteResult(result)) {
    sendJsonRepairError(reply, result.error, result.repair, result.validationError);
    return;
  }
  return result instanceof GameRouteRefusal ? reply.code(result.status).send(result.body) : result;
}

/** The status and body the error handler (middleware/error-handler.ts) answers `error` with, for a reply that is
 *  already an event stream, and the line it logs: a 5xx AppError at warn, an unexpected failure at error with its
 *  details kept off the wire. */
function gameRouteErrorEvent(
  error: unknown,
  route: string,
  id: string,
): { status: number; data: Record<string, unknown> } {
  if (error instanceof AppError) {
    if (error.statusCode >= 500) {
      logger[failureLevel(error, "warn")](error, `[${route}] Failed for %s`, id);
    }
    return { status: error.statusCode, data: { error: error.message, ...appErrorFields(error) } };
  }
  const statusCode = (error as { statusCode?: unknown } | null)?.statusCode;
  if (error instanceof Error && typeof statusCode === "number" && statusCode > 0) {
    return { status: statusCode, data: { error: error.message } };
  }
  logger.error(error, `[${route}] Failed for %s`, id);
  return { status: 500, data: { error: "Internal Server Error" } };
}

/** The status and body a long Game route's result refuses with, a JSON repair's 422 included; null for a result. */
function gameRouteRefusal(result: unknown): { status: number; data: Record<string, unknown> } | null {
  if (isJsonRepairRouteResult(result)) {
    return { status: 422, data: jsonRepairErrorBody(result.error, result.repair, result.validationError) };
  }
  return result instanceof GameRouteRefusal ? { status: result.status, data: result.body } : null;
}

/**
 * Answers a long Game route with its result (#10901, #10917, #10939): End session, Start session, Regenerate summary,
 * Campaign progression, Lorebook Keeper regeneration, map generation, world setup and the world wizard. A client that
 * accepts an event stream gets the headers at once and a keepalive every 15 s, so a reverse proxy that closes a request
 * with no answer (a Cloudflare Tunnel does after 100 s) no longer cuts a long model call short; the result, or its
 * refusal, is the stream's last event. Other clients get plain JSON. Unless the route hands its reply to the abort
 * tracker (the world wizard, which saves nothing), the work does not watch this reply: it finishes and saves after the
 * client goes away. `route` names the route in the log lines and `id` the chat or game it works on.
 */
async function sendGameRouteResult(
  request: FastifyRequest,
  reply: FastifyReply,
  route: string,
  id: string,
  work: Promise<unknown>,
): Promise<unknown> {
  let answered = false;
  const onClose = () => {
    if (!answered) logger.info(`[${route}] Client disconnected before the answer for %s`, id);
  };
  reply.raw.once("close", onClose);
  try {
    if (!String(request.headers.accept ?? "").includes("text/event-stream")) {
      const result = await work;
      const refusal = gameRouteRefusal(result);
      if (refusal) {
        reply.status(refusal.status).send(refusal.data);
        return;
      }
      return result;
    }

    startSseReply(reply, { "X-Accel-Buffering": "no" });
    reply.raw.flushHeaders?.();
    const stopKeepalive = startSseKeepalive(reply);
    try {
      const result = await work;
      const refusal = gameRouteRefusal(result);
      sendSseEvent(reply, refusal ? { type: "error", ...refusal } : { type: "done", data: result });
    } catch (error) {
      sendSseEvent(reply, { type: "error", ...gameRouteErrorEvent(error, route, id) });
    } finally {
      stopKeepalive();
      // Ended after a disconnect too, so Fastify and the Game queue (sequential-tasks.ts) see a finished reply.
      reply.raw.end();
    }
  } finally {
    answered = true;
    reply.raw.off("close", onClose);
  }
}

export interface GameRouteOptions {
  onRoomRuntimeReady?: (runtime: RoomGameRuntime) => void;
  roomSessions?: Pick<MultiplayerService, "continueGameSession" | "gameChanged">;
}

export async function gameRoutes(app: FastifyInstance, options: GameRouteOptions = {}) {
  app.addHook("preHandler", guardSoloGameWrite);
  registerSequentialGameTasks(app, [
    "/setup",
    "/session/conclude",
    "/session/conclude/apply-json",
    "/session/regenerate-lorebook",
    "/session/regenerate-conclusion",
    "/session/update-campaign-progression",
    "/character-sheet/regenerate",
    "/party/recruit",
    "/:chatId/experience-generation",
    "/party-turn",
    "/scene-wrap",
    "/storyboard/generate",
    "/generate-scene-video",
    "/generate-assets/preview",
    "/generate-assets",
    "/map/generate",
  ]);
  // Startup-wide storyboard recovery is gone (#5592): the per-request
  // sweeps below use storyboardRecoveryCutoff(), whose boot-time floor marks
  // every pre-boot in-progress row failed the first time its chat is read.
  const characterGallery = createCharacterGalleryStorage(app.db);
  const personaGallery = createPersonaGalleryStorage(app.db);

  const { loadGameAvatarLookup, buildHydratedGameMeta } = createGameMetaLoaders(app.db);

  const { executeCreateGame, executeSetupGame, setupGameResult, applyGameSetupJson, executeStartGame } =
    createGameSetup(
      app.db,
      () => (app as unknown as { activeGenerations?: Map<string, ActiveAgentRun> }).activeGenerations,
    );

  // POST /game/create
  app.post("/create", (req, reply) => executeCreateGame(req.body as CreateGameRequest, reply));

  // POST /game/setup
  app.post("/setup", (req, reply) => {
    const input = gameRouteSetupSchema.parse(req.body);
    return sendGameRouteResult(req, reply, "game/setup", input.chatId, setupGameResult(input));
  });

  // POST /game/setup/apply-json
  app.post("/setup/apply-json", async (req, reply) =>
    applyGameSetupJson(gameRouteJsonRepairApplySchema.parse(req.body), reply),
  );

  // POST /game/start
  app.post("/start", (req) => executeStartGame(gameRouteGameStartSchema.parse(req.body)));
  options.onRoomRuntimeReady?.(
    createRoomGameRuntime(app.db, {
      create: executeCreateGame,
      setup: executeSetupGame,
      start: executeStartGame,
    }),
  );

  const pendingSessionStarts = new Map<
    string,
    Promise<{ sessionChat: StoredChatRecord; sessionNumber: number; recap: string }>
  >();
  const pendingSessionConclusions = new Map<string, Promise<unknown>>();

  // POST /game/session/start
  registerSequentialGameTasks(app, ["/session/start"], async (request) => {
    const { gameId, sourceChatId } = gameRouteStartSessionSchema.parse(request.body);
    const sessions = await createChatsStorage(app.db).listByGroup(gameId);
    return selectSessionForNextStart(sessions, sourceChatId)?.id ?? null;
  });
  const {
    startGameSession,
    concludeGameSession,
    applySessionConclusionJson,
    regenerateSessionLorebook,
    applyLorebookKeeperJson,
    regenerateSessionConclusion,
    applyRegeneratedConclusionJson,
    updateCampaignProgression,
    applyCampaignProgressionJson,
  } = createGameSessions(app.db, options);

  app.post("/session/start", async (req, reply) => {
    const { gameId, sourceChatId, connectionId } = gameRouteStartSessionSchema.parse(req.body);
    // A party and a solo chat can share a campaign. Only retries from the same source share a result.
    const startKey = JSON.stringify([gameId, sourceChatId]);
    const existingStart = pendingSessionStarts.get(startKey);
    if (existingStart) return sendGameRouteResult(req, reply, "game/session/start", gameId, existingStart);

    const startSessionRequest = startGameSession({ gameId, sourceChatId, connectionId });

    pendingSessionStarts.set(startKey, startSessionRequest);

    try {
      return await sendGameRouteResult(req, reply, "game/session/start", gameId, startSessionRequest);
    } finally {
      if (pendingSessionStarts.get(startKey) === startSessionRequest) {
        pendingSessionStarts.delete(startKey);
      }
    }
  });

  // POST /game/session/conclude
  app.post("/session/conclude", async (req, reply) => {
    const { chatId, connectionId, streaming, nextSessionRequest } = gameRouteConcludeSessionSchema.parse(req.body);
    const existingConclusion = pendingSessionConclusions.get(chatId);
    if (existingConclusion) return sendGameRouteResult(req, reply, "game/session/conclude", chatId, existingConclusion);

    const conclusionRequest = concludeGameSession({ chatId, connectionId, streaming, nextSessionRequest }, (task) =>
      retainSequentialGameTask(req, task),
    );

    pendingSessionConclusions.set(chatId, conclusionRequest);
    try {
      return await sendGameRouteResult(req, reply, "game/session/conclude", chatId, conclusionRequest);
    } finally {
      if (pendingSessionConclusions.get(chatId) === conclusionRequest) {
        pendingSessionConclusions.delete(chatId);
      }
    }
  });

  // POST /game/session/conclude/apply-json
  const conclusionRepairSchema = gameRouteJsonRepairApplySchema.extend({ roundId: z.string().min(1).optional() });

  app.post("/session/conclude/apply-json", async (req, reply) => {
    const { chatId, roundId, rawJson, connectionId, nextSessionRequest } = conclusionRepairSchema.parse(req.body);
    const existingConclusion = pendingSessionConclusions.get(chatId);
    if (existingConclusion) {
      return sendGameServiceResult(reply, await existingConclusion);
    }

    const conclusionRequest = applySessionConclusionJson(
      { chatId, roundId, rawJson, connectionId, nextSessionRequest },
      (task) => retainSequentialGameTask(req, task),
    );

    pendingSessionConclusions.set(chatId, conclusionRequest);
    try {
      return sendGameServiceResult(reply, await conclusionRequest);
    } finally {
      if (pendingSessionConclusions.get(chatId) === conclusionRequest) {
        pendingSessionConclusions.delete(chatId);
      }
    }
  });

  // POST /game/session/regenerate-lorebook
  app.post("/session/regenerate-lorebook", async (req, reply) => {
    const input = gameRouteRegenerateSessionLorebookSchema.parse(req.body);
    const route = "game/session/regenerate-lorebook";
    return sendGameRouteResult(req, reply, route, input.chatId, regenerateSessionLorebook(input));
  });

  // POST /game/session/lorebook-keeper/apply-json
  app.post("/session/lorebook-keeper/apply-json", async (req, reply) =>
    sendGameServiceResult(reply, await applyLorebookKeeperJson(gameRouteJsonRepairApplySchema.parse(req.body))),
  );

  // POST /game/session/regenerate-conclusion
  app.post("/session/regenerate-conclusion", async (req, reply) => {
    const input = gameRouteRegenerateSessionConclusionSchema.parse(req.body);
    const route = "game/session/regenerate-conclusion";
    return sendGameRouteResult(req, reply, route, input.chatId, regenerateSessionConclusion(input));
  });

  // POST /game/session/regenerate-conclusion/apply-json
  app.post("/session/regenerate-conclusion/apply-json", async (req, reply) =>
    sendGameServiceResult(reply, await applyRegeneratedConclusionJson(gameRouteJsonRepairApplySchema.parse(req.body))),
  );

  // POST /game/session/update-campaign-progression
  app.post("/session/update-campaign-progression", async (req, reply) => {
    const input = gameRouteUpdateCampaignProgressionSchema.parse(req.body);
    const route = "game/session/update-campaign-progression";
    return sendGameRouteResult(req, reply, route, input.chatId, updateCampaignProgression(input));
  });

  // POST /game/session/update-campaign-progression/apply-json
  app.post("/session/update-campaign-progression/apply-json", async (req, reply) =>
    sendGameServiceResult(reply, await applyCampaignProgressionJson(gameRouteJsonRepairApplySchema.parse(req.body))),
  );

  const {
    regenerateCharacterSheet,
    joinMarinaraGame,
    previewMarinaraLegacyUpgrade,
    upgradeMarinaraLegacy,
    recruitPartyMember,
    removePartyMember,
  } = createGameParty(app.db);

  // POST /game/character-sheet/regenerate
  app.post("/character-sheet/regenerate", async (req, reply) =>
    regenerateCharacterSheet(gameRouteRegenerateCharacterSheetSchema.parse(req.body), (timeoutMs, label) =>
      createResponseAbortSignal(reply, timeoutMs, label),
    ),
  );

  // POST /game/marinara/join
  app.post("/marinara/join", async (req, reply) =>
    sendGameServiceResult(reply, await joinMarinaraGame(gameRouteMarinaraJoinBodySchema.parse(req.body))),
  );

  // GET /game/marinara/upgrade-legacy/preview
  app.get("/marinara/upgrade-legacy/preview", async (req, reply) =>
    sendGameServiceResult(
      reply,
      await previewMarinaraLegacyUpgrade(gameRouteMarinaraUpgradeLegacyPreviewQuerySchema.parse(req.query).chatId),
    ),
  );

  // POST /game/marinara/upgrade-legacy
  app.post("/marinara/upgrade-legacy", async (req, reply) =>
    sendGameServiceResult(
      reply,
      await upgradeMarinaraLegacy(gameRouteMarinaraUpgradeLegacyBodySchema.parse(req.body), (timeoutMs, label) =>
        createResponseAbortSignal(reply, timeoutMs, label),
      ),
    ),
  );

  // POST /game/party/recruit
  app.post("/party/recruit", async (req, reply) =>
    recruitPartyMember(gameRouteRecruitPartyMemberSchema.parse(req.body), (timeoutMs, label) =>
      createResponseAbortSignal(reply, timeoutMs, label),
    ),
  );

  // POST /game/party/remove
  app.post("/party/remove", async (req) => removePartyMember(gameRouteRemovePartyMemberSchema.parse(req.body)));

  // POST /game/dice/roll
  app.post("/dice/roll", async (req, reply) => {
    const { chatId, notation } = gameRouteDiceRollSchema.parse(req.body);
    if (isRollableDiceNotation(notation)) return { result: rollDice(notation) };
    // Anything else may name a symbol-pool game's own dice: "2 ability 1 proficiency vs 2 difficulty".
    const chat = chatId ? await createChatsStorage(app.db).getById(chatId) : null;
    const resolution = chat?.mode === "game" ? await symbolDiceResolution(parseMeta(chat.metadata), app.db) : null;
    const result = rollSymbolDiceNotation(resolution, notation, rollDieSecurely);
    if (!result) return reply.status(400).send({ error: "Invalid dice notation" });
    return { result };
  });

  const { rollSkillCheck, applyMorale, transitionGameState, advanceGameTime, rollGameEncounter, updateReputation } =
    createGameStateActions(app.db);

  // POST /game/skill-check

  // ponytail: dc stays capped at 40 here even when a ruleset's ladder reaches further. Generation
  // post-processing already honours the ladder; widen this when a ruleset needs the fallback too.
  app.post("/skill-check", async (req, reply) =>
    sendGameServiceResult(reply, await rollSkillCheck(gameRouteSkillCheckSchema.parse(req.body))),
  );

  // POST /game/morale
  app.post("/morale", async (req) => applyMorale(gameRouteMoraleSchema.parse(req.body)));

  // POST /game/state/transition
  app.post("/state/transition", async (req) => transitionGameState(gameRouteStateTransitionSchema.parse(req.body)));

  /**
   * One worldgen model call (kits, briefs and canon): the prompt, the reply read as JSON and
   * checked, and, when it does not hold together, the reasons sent back once. A failed connection is
   * answered the way world setup answers it. The prompt and reply are logged in debug mode. A closed
   * request still stops the call: the wizard's drafts are saved nowhere.
   */
  const askWorldModel = async <T>(args: {
    reply: FastifyReply;
    connectionId?: string;
    debugMode?: boolean;
    /** The route, for the log: "world-kit". */
    route: string;
    /** The watchdog's name for the call: "Setting kit". */
    title: string;
    prompt: { system: string; user: string };
    notJson: string;
    read: (data: unknown) => { ok: true; value: T } | { ok: false; issues: string[] };
    repair: (issues: string[]) => string;
    /** Room for the reply; a brief with its name lists needs more than a kit. */
    maxTokens?: number;
    /** The game's own generation settings, over the connection's (`gameRouteWorldKitWriteSchema`). */
    generationParameters?: unknown;
  }): Promise<{ ok: true; value: T } | { ok: false; status: number; error?: string; issues: string[] }> => {
    const debugLog = (message: string, ...rest: any[]) => logDebugOverride(args.debugMode === true, message, ...rest);
    const connections = createConnectionsStorage(app.db);
    const {
      conn,
      baseUrl,
      defaultGenerationParameters: connectionParameters,
    } = await resolveConnection(connections, args.connectionId, null);
    // The setup's reasoning effort, not the connection's, as world setup itself sends it.
    const defaultGenerationParameters = mergeStoredGenerationParameters(
      connectionParameters,
      args.generationParameters,
    );
    const provider = await createGameMainProvider(connections, conn, baseUrl);
    const messages: ChatMessage[] = [
      { role: "system", content: args.prompt.system },
      { role: "user", content: args.prompt.user },
    ];
    const overrides: Partial<ChatOptions> = {
      temperature: 0.7,
      maxTokens: clampGenerationMaxOutputTokens({
        provider: conn.provider,
        model: conn.model,
        maxTokens: args.maxTokens ?? 8192,
        maxTokensOverride: conn.maxTokensOverride,
      }),
      signal: createResponseAbortSignal(args.reply, getChatGenerationTimeoutMs(), args.title),
    };
    if (!defaultGenerationParameters?.reasoningEffort) {
      overrides.reasoningEffort = undefined;
      overrides.enableThinking = false;
    }
    const options = gameGenOptions(conn.model, overrides, defaultGenerationParameters, conn.provider);
    let issues: string[] = [];
    for (let attempt = 1; attempt <= 2; attempt++) {
      for (const message of messages) {
        debugLog(`[game/${args.route}] [%s] (%d chars):\n%s`, message.role, message.content.length, message.content);
      }
      let result: ChatCompletionResult;
      try {
        result = await runGameChatComplete(
          provider,
          messages,
          options,
          attempt === 1 ? args.title : `${args.title} retry`,
        );
      } catch (error) {
        const failure = formatInitialGameGmConnectionError(error);
        logger.warn(error, "[game/%s] GM connection failed", args.route);
        return { ok: false, status: failure.statusCode, error: failure.message, issues: [] };
      }
      const text = extractLeadingThinkingBlocks(
        result.content ?? "",
        defaultGenerationParameters?.customThinkingTags,
      ).content;
      debugLog(`[game/${args.route}] Response (%d chars):\n%s`, text.length, text);
      let data: unknown = null;
      try {
        data = parseJSON(text);
      } catch {
        /* refused below */
      }
      const read = data === null ? { ok: false as const, issues: [args.notJson] } : args.read(data);
      if (read.ok) return read;
      issues = read.issues;
      logger.warn("[game/%s] Refused on attempt %d: %s", args.route, attempt, issues.join("; "));
      messages.push({ role: "assistant", content: text }, { role: "user", content: args.repair(issues) });
    }
    return { ok: false, status: 422, issues };
  };

  // POST /game/world-kit
  // The model writes a setting kit from the player's own setting. Nothing is stored:
  // the kit goes back to the wizard, where the player can change any word before the game starts.
  // A kit that does not hold together is sent back once with the reasons, then refused with them.
  const writeWorldKit = async (input: z.infer<typeof gameRouteWorldKitWriteSchema>, reply: FastifyReply) => {
    const written = await askWorldModel({
      reply,
      connectionId: input.connectionId,
      debugMode: input.debugMode,
      generationParameters: input.generationParameters,
      route: "world-kit",
      title: "Setting kit",
      prompt: buildWorldKitWritingPrompt(input),
      notJson: "kit: The reply was not JSON",
      read: (data) => {
        const read = readWrittenWorldKit(data);
        return read.ok ? { ok: true, value: read.kit } : read;
      },
      repair: worldKitRepairPrompt,
    });
    if (written.ok) return { kit: written.value };
    return new GameRouteRefusal(written.status, {
      error: written.error ?? "The model could not write a setting kit that holds together.",
      issues: written.issues,
    });
  };
  app.post("/world-kit", async (req, reply) => {
    const input = gameRouteWorldKitWriteSchema.parse(req.body);
    return sendGameRouteResult(req, reply, "game/world-kit", "the world wizard", writeWorldKit(input, reply));
  });

  // POST /game/world-brief
  // The model writes a world's brief: what exists, in the kit's words, around the
  // places read from the player's lore, which it keeps exactly. Nothing is stored here either: the
  // wizard previews the compiled world and the brief is stored with the game.
  const writeWorldBrief = async (input: z.infer<typeof gameRouteWorldBriefWriteSchema>, reply: FastifyReply) => {
    const canon = input.canon ?? [];
    const canonEvents = input.canonEvents ?? [];
    const written = await askWorldModel({
      reply,
      connectionId: input.connectionId,
      debugMode: input.debugMode,
      generationParameters: input.generationParameters,
      route: "world-brief",
      title: "World brief",
      maxTokens: GAME_SETUP_DEFAULT_OUTPUT_TOKENS,
      prompt: buildWorldBriefPrompt({ ...input, canon, canonEvents, strict: input.grounding === "strict" }),
      notJson: "brief: The reply was not JSON",
      read: (data) => {
        const read = readWrittenWorldBrief(input.kit, data, canon, canonEvents);
        return read.ok ? { ok: true, value: { brief: read.brief, repairs: read.repairs } } : read;
      },
      repair: worldBriefRepairPrompt,
    });
    if (written.ok) return written.value;
    return new GameRouteRefusal(written.status, {
      error: written.error ?? "The model could not write a world brief that holds together.",
      issues: written.issues,
    });
  };
  app.post("/world-brief", async (req, reply) => {
    const input = gameRouteWorldBriefWriteSchema.parse(req.body);
    return sendGameRouteResult(req, reply, "game/world-brief", "the world wizard", writeWorldBrief(input, reply));
  });

  // POST /game/world-canon
  // The places the player's lore states, read in batches and each linked to the entries
  // that state it. The lorebooks are only read, never changed.
  const readWorldCanon = async (input: z.infer<typeof gameRouteWorldCanonReadSchema>, reply: FastifyReply) => {
    const wanted = input.entryIds ? new Set(input.entryIds) : null;
    const lorebooks = createLorebooksStorage(app.db);
    // Only what play would read: an off lorebook, folder or entry states nothing, and agent lore reads as the active
    // swipes read it (#9999).
    const rows = (await lorebooks.withActiveSwipes(
      await lorebooks.listEntriesByLorebooks(input.lorebookIds),
    )) as unknown as Array<{
      id: string;
      name?: string | null;
      content?: string | null;
    }>;
    const eligible = new Set(
      (
        await lorebooks.listEligibleEntriesByIds(
          rows.map((entry) => entry.id),
          { unlimited: true },
        )
      ).map((entry) => entry.id),
    );
    const entries = rows
      .filter((entry) => eligible.has(entry.id) && (!wanted || wanted.has(entry.id)) && (entry.content ?? "").trim())
      .map((entry) => ({ id: entry.id, name: entry.name ?? "", content: entry.content ?? "" }));
    if (entries.length === 0) {
      return new GameRouteRefusal(400, { error: "These lorebooks have no entries to read.", issues: [] });
    }
    const batches = loreBatches(entries).slice(0, WORLD_CANON_MAX_BATCHES);
    const read: unknown[] = [];
    for (const [index, batch] of batches.entries()) {
      const answer = await askWorldModel({
        reply,
        connectionId: input.connectionId,
        debugMode: input.debugMode,
        generationParameters: input.generationParameters,
        route: "world-canon",
        title: `Lore reading ${index + 1}`,
        prompt: buildWorldCanonPrompt(input.kit, batch),
        notJson: "places: The reply was not JSON",
        read: (data) =>
          data && typeof data === "object" && Array.isArray((data as { places?: unknown }).places)
            ? { ok: true, value: data }
            : { ok: false, issues: ['places: Return {"places": [...]}'] },
        repair: worldBriefRepairPrompt,
      });
      if (!answer.ok) {
        return new GameRouteRefusal(answer.status, {
          error: answer.error ?? "The model could not read the lore's places.",
          issues: answer.issues,
        });
      }
      read.push(answer.value);
    }
    const merged = mergeWorldCanon(input.kit, read, new Set(batches.flat().map((entry) => entry.id)));
    return {
      ...merged,
      entriesRead: batches.flat().length,
      entriesLeft: entries.length - batches.flat().length,
    };
  };
  app.post("/world-canon", async (req, reply) => {
    const input = gameRouteWorldCanonReadSchema.parse(req.body);
    return sendGameRouteResult(req, reply, "game/world-canon", "the world wizard", readWorldCanon(input, reply));
  });

  // POST /game/map/generate
  const generateMap = async ({
    chatId,
    locationType,
    context,
    connectionId,
  }: z.infer<typeof gameRouteMapGenerateSchema>): Promise<unknown> => {
    const mapContext = normalizeMapGenerationContext(context);
    const chats = createChatsStorage(app.db);
    const connections = createConnectionsStorage(app.db);

    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(connections, connectionId, chat);
    const provider = await createGameMainProvider(connections, conn, baseUrl);

    const messages: ChatMessage[] = [
      {
        role: "system",
        content: buildMapGenerationPrompt(locationType, mapContext, gameWorldBattlefields(parseMeta(chat.metadata))),
      },
      { role: "user", content: "Generate the map." },
    ];

    // Only the time limit stops it: a client that goes away (#10917) still gets its map saved.
    const mapAbortSignal = createResponseAbortTracker(
      null,
      getChatGenerationTimeoutMs(),
      "Game map generation",
      "chat",
    ).signal;
    const result = await runGameChatComplete(
      provider,
      messages,
      gameGenOptions(
        conn.model,
        {
          temperature: 0.6,
          signal: mapAbortSignal,
        },
        resolveStoredGameGenerationParameters(parseMeta(chat.metadata), defaultGenerationParameters),
        conn.provider,
      ),
      "Game map generation",
    );
    const mapExtraction = extractLeadingThinkingBlocks(result.content ?? "");
    const mapContent = mapExtraction.content;
    if (mapExtraction.thinking) {
      logger.debug(
        "[game/map/generate] Thinking tokens (%d chars):\n%s",
        mapExtraction.thinking.length,
        mapExtraction.thinking,
      );
    }

    let map: GameMap;
    try {
      map = parseJSON(mapContent) as GameMap;
    } catch {
      throw new Error("Failed to parse map from AI response");
    }

    // #10341: the model call above can take a while, and the chat may be saved in the meantime (a Chat
    // Settings change, a move on another map). Add the map to the chat's metadata as it is NOW, inside the
    // per-chat metadata queue, instead of writing back the copy read before the call.
    let mapWithId: GameMap = map;
    const saved = await chats.patchMetadata(chatId, async (current) => {
      const existingMaps = getGameMapsFromMeta(current);
      mapWithId = ensureGameMapId(map, existingMaps);
      const hydrated = await buildHydratedGameMeta(
        chatId,
        withActiveGameMapMeta({ ...current, gameMaps: existingMaps }, mapWithId),
      );
      // Only the keys adding a map and hydrating can change, so the rest of the chat stays as it is now.
      return {
        gameMap: hydrated.gameMap,
        gameMaps: hydrated.gameMaps,
        activeGameMapId: hydrated.activeGameMapId,
        gameJournal: hydrated.gameJournal,
        gameNpcs: hydrated.gameNpcs,
      };
    });
    if (!saved) throw new Error("Chat not found");
    const hydratedMeta = parseMeta(saved.metadata);

    return {
      map: (hydratedMeta.gameMap as GameMap) ?? mapWithId,
      maps: getGameMapsFromMeta(hydratedMeta),
      activeGameMapId: (hydratedMeta.activeGameMapId as string | null) ?? getGameMapId(hydratedMeta.gameMap as GameMap),
    };
  };
  app.post("/map/generate", async (req, reply) => {
    const input = gameRouteMapGenerateSchema.parse(req.body);
    return sendGameRouteResult(req, reply, "game/map/generate", input.chatId, generateMap(input));
  });

  // POST /game/map/move
  app.post("/map/move", async (req) => {
    const { chatId, position, mapId } = gameRouteMapMoveSchema.parse(req.body);
    const chats = createChatsStorage(app.db);

    // #10341: read, change and write the map inside the per-chat metadata queue, so a save that lands in
    // between (Chat Settings, a map being generated) is not overwritten with an older copy of the chat.
    let movedMap: GameMap | null = null;
    const saved = await chats.patchMetadata(chatId, async (current) => {
      const maps = getGameMapsFromMeta(current);
      const targetMapId =
        mapId ?? (current.activeGameMapId as string | null) ?? getGameMapId(current.gameMap as GameMap);
      const map =
        maps.find((entry, index) => getGameMapId(entry, index) === targetMapId) ?? (current.gameMap as GameMap | null);
      if (!map) throw new Error("No map exists for this game");

      const updatedMap = { ...map, partyPosition: position };

      if (map.type === "grid" && typeof position === "object" && "x" in position) {
        const cells = [...(map.cells || [])];
        const cellIdx = cells.findIndex((c) => c.x === position.x && c.y === position.y);
        if (cellIdx !== -1) {
          cells[cellIdx] = { ...cells[cellIdx]!, discovered: true };
          updatedMap.cells = cells;
        }
      } else if (map.type === "node" && typeof position === "string") {
        const nodes = [...(map.nodes || [])];
        const nodeIdx = nodes.findIndex((n) => n.id === position);
        if (nodeIdx !== -1) {
          nodes[nodeIdx] = { ...nodes[nodeIdx]!, discovered: true };
          updatedMap.nodes = nodes;
        }
      }

      // Resolve the destination's label so hydration's location-derived reconciliation
      // (syncGameMapMetaPartyPosition + reconcileJournal) runs against the explicit move
      // instead of the stale snapshot location.
      const explicitLocation =
        typeof position === "string"
          ? (updatedMap.nodes?.find((node) => node.id === position)?.label ?? position)
          : (updatedMap.cells?.find((cell) => cell.x === position.x && cell.y === position.y)?.label ?? null);

      const hydratedMeta = await buildHydratedGameMeta(chatId, withActiveGameMapMeta(current, updatedMap), {
        explicitLocation,
      });
      // syncGameMapMetaPartyPosition matches by label across all maps, so a label collision
      // could leave hydratedMeta.gameMap pointing at a different map than the one the client
      // clicked within. Anchor finalMap to the hydrated copy of the target map (falling back
      // to updatedMap) and re-apply the exact chosen position so the response stays consistent
      // with the user's click.
      const hydratedMaps = getGameMapsFromMeta(hydratedMeta);
      const hydratedTargetMap =
        hydratedMaps.find((entry, index) => getGameMapId(entry, index) === targetMapId) ?? updatedMap;
      const finalMap: GameMap = { ...hydratedTargetMap, partyPosition: position };
      movedMap = finalMap;
      const moved = withActiveGameMapMeta(hydratedMeta, finalMap);
      return {
        gameMap: moved.gameMap,
        gameMaps: moved.gameMaps,
        activeGameMapId: moved.activeGameMapId,
        gameJournal: moved.gameJournal,
        gameNpcs: moved.gameNpcs,
      };
    });
    if (!saved) throw new Error("Chat not found");
    const finalMeta = parseMeta(saved.metadata);

    return {
      map: (finalMeta.gameMap as GameMap) ?? movedMap,
      maps: getGameMapsFromMeta(finalMeta),
      activeGameMapId: (finalMeta.activeGameMapId as string | null) ?? getGameMapId(finalMeta.gameMap as GameMap),
    };
  });

  // PUT /game/map/binding
  app.put("/map/binding", async (req, reply) => {
    const input = gameRouteMapBindingSchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(input.chatId);
    if (!chat) return reply.status(404).send({ error: "Chat not found.", code: "game_chat_missing" });
    if (chat.mode !== "game") {
      return reply.status(400).send({ error: "Map bindings require a Game chat.", code: "game_mode_required" });
    }
    try {
      const bindingInput = input as UpdateGameMapBindingInput & { chatId: string };
      const updated = await chats.patchMetadata(input.chatId, (metadata) => {
        const definition = parseStoredSpatialDefinition(metadata);
        if (!definition?.enabled) {
          throw Object.assign(new Error("Enable and save the world map before binding Game maps."), {
            code: "spatial_definition_missing",
            statusCode: 409,
          });
        }
        if (
          input.spatialLocationId &&
          !definition.locations.some(
            (location) => location.id === input.spatialLocationId && location.status === "active",
          )
        ) {
          throw Object.assign(new Error("The selected hierarchical location no longer exists."), {
            code: "spatial_location_missing",
            statusCode: 400,
          });
        }
        return updateGameMapBinding(metadata, bindingInput);
      });
      if (!updated) return reply.status(404).send({ error: "Chat not found.", code: "game_chat_missing" });
      const updatedMetadata = parseMeta(updated.metadata);
      return {
        sessionChat: updated,
        map: updatedMetadata.gameMap as GameMap,
        maps: getGameMapsFromMeta(updatedMetadata),
        activeGameMapId:
          (updatedMetadata.activeGameMapId as string | null) ?? getGameMapId(updatedMetadata.gameMap as GameMap | null),
      };
    } catch (error) {
      if (
        error instanceof Error &&
        "statusCode" in error &&
        typeof error.statusCode === "number" &&
        "code" in error &&
        typeof error.code === "string"
      ) {
        return reply.status(error.statusCode).send({ error: error.message, code: error.code });
      }
      if (error instanceof GameMapBindingError) {
        return reply.status(400).send({ error: error.message, code: error.code });
      }
      throw error;
    }
  });

  app.get<{ Params: { gameId: string } }>("/:gameId/sessions", async (req) => {
    const chats = createChatsStorage(app.db);
    const sessions = await chats.listByGroup(req.params.gameId);
    return sessions
      .filter((c) => (c.mode as string) === "game")
      .sort((a, b) => {
        const ma = parseMeta(a.metadata);
        const mb = parseMeta(b.metadata);
        return ((ma.gameSessionNumber as number) || 0) - ((mb.gameSessionNumber as number) || 0);
      });
  });

  const { playCombatRound, startTacticalCombat, applyTacticalAction } = createGameCombat(app.db);

  // POST /game/combat/round
  app.post("/combat/round", async (req, reply) => {
    const parsed = gameRouteCombatRoundPartySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message });
    return sendGameServiceResult(reply, await playCombatRound(parsed.data));
  });

  // POST /game/combat/narrate
  // A batch of blows told as prose. 503 when no model is set up, and the screen keeps its own lines.
  app.post("/combat/narrate", async (req, reply) => {
    const parsed = gameRouteCombatNarrateBodySchema.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.issues[0]?.message });
    try {
      return await narrateCombatBeats(
        app.db,
        parsed.data,
        createResponseAbortSignal(reply, 90_000, "Battle narration"),
      );
    } catch (error) {
      if (error instanceof NoCombatNarratorError) return reply.code(503).send({ error: error.message });
      logger.warn(error, "[game/combat:narrate] narration failed");
      return reply.code(502).send({ error: error instanceof Error ? error.message : "Battle narration failed" });
    }
  });

  // Tactical (grid) combat
  // Alternative to classic menu combat. The battle engine lives in the shared
  // package (pure, deterministic, seeded); these endpoints are thin adapters.
  // State round-trips through the client exactly like classic combat — no DB
  // table; the client persists the snapshot to chat metadata.

  // POST /game/combat/tactical/start
  app.post("/combat/tactical/start", async (req, reply) => {
    const parsed = gameRouteCombatTacticalStartBodySchema.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path.length ? `${issue.path.join(".")}: ` : "";
      return reply
        .status(400)
        .send({ error: `Invalid tactical battle request: ${field}${issue?.message ?? "invalid input"}` });
    }
    return sendGameServiceResult(reply, await startTacticalCombat(parsed.data, () => randomInt(0, 0x1_0000_0000)));
  });

  // POST /game/combat/tactical/action
  app.post("/combat/tactical/action", async (req, reply) => {
    const parsed = gameRouteCombatTacticalActionBodySchema.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const field = issue?.path.length ? `${issue.path.join(".")}: ` : "";
      return reply
        .status(400)
        .send({ error: `Invalid tactical action request: ${field}${issue?.message ?? "invalid input"}` });
    }
    return sendGameServiceResult(reply, await applyTacticalAction(parsed.data));
  });

  // POST /game/time/advance
  app.post("/time/advance", async (req) => advanceGameTime(gameRouteTimeAdvanceBodySchema.parse(req.body)));

  /** The season where the party is, in a game with a world (1.351): held by its story, else the day's. */
  const gameSeasonHere = async (chatId: string, mode: string, meta: Record<string, unknown>) => {
    const world = mode === "game" ? await loadGameWorld(app.db, chatId, meta) : null;
    if (!world) return null;
    const day = ((meta.gameTime as GameTime | undefined) ?? createInitialTime()).day;
    const { here, seasons } = await overworldPlace(chatId, meta, world);
    return (here ? seasons[here] : undefined) ?? seasons["*"] ?? worldSeason(day);
  };

  // POST /game/weather/update
  app.post("/weather/update", async (req) => {
    const { chatId, action, location, type } = gameRouteWeatherUpdateBodySchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    // A game with a world has its own season where the party is: the one the story holds it at (1.351),
    // else the day's. Without one, the season sent.
    const season =
      (await gameSeasonHere(chat.id, chat.mode, meta)) ?? gameRouteWeatherUpdateBodySchema.parse(req.body).season;

    // "set" action from scene analyzer — apply the exact weather type
    if (action === "set" && type) {
      const biome = inferBiome(location);
      const weatherType = normalizeWeatherType(type);
      if (!weatherType) return { changed: false, weather: meta.gameWeather ?? null };
      const weather = generateWeather(biome, season, weatherType);

      // #5076: narrow queued patch so a concurrent metadata write is merged, not clobbered.
      await chats.patchMetadata(chatId, { gameWeather: weather });
      const gameStateStore = createGameStateStorage(app.db);
      await updateLatestGameStateWithTrackerLocks(gameStateStore, chatId, {
        weather: weather.type,
        temperature: `${weather.temperature}°C`,
      });
      return { changed: true, weather };
    }

    if (!shouldWeatherChange(action)) {
      return { changed: false, weather: meta.gameWeather ?? null };
    }

    const biome = inferBiome(location);
    const weather = generateWeather(biome, season);

    // #5076: narrow queued patch so a concurrent metadata write is merged, not clobbered.
    await chats.patchMetadata(chatId, { gameWeather: weather });

    // Also update the game state snapshot so WeatherEffects picks it up
    const gameStateStore = createGameStateStorage(app.db);
    await updateLatestGameStateWithTrackerLocks(gameStateStore, chatId, {
      weather: weather.type,
      temperature: `${weather.temperature}°C`,
    });

    return { changed: true, weather };
  });

  // POST /game/encounter/roll
  app.post("/encounter/roll", async (req) => rollGameEncounter(gameRouteEncounterRollBodySchema.parse(req.body)));

  // POST /game/reputation/update
  app.post("/reputation/update", async (req) => updateReputation(gameRouteReputationUpdateBodySchema.parse(req.body)));

  const { addJournalEntry, readJournal, editJournalEntry, deleteJournalEntry } = createGameJournal(app.db);

  // POST /game/journal/entry
  app.post("/journal/entry", async (req) => addJournalEntry(gameRouteJournalEntryBodySchema.parse(req.body)));

  // GET /game/:chatId/journal
  app.get<{ Params: { chatId: string } }>("/:chatId/journal", async ({ params: { chatId } }) => readJournal(chatId));

  // Whether this server lets players make Overworld games (MARINARA_OVERWORLD_GAMES); the wizard greys the
  // setting kit and world out when it does not.
  app.get("/overworld", async () => ({ enabled: isOverworldGamesEnabled() }));

  const {
    readWorldJournal,
    listGameWorlds,
    readWorldForEdits,
    readWorldTownForEditor,
    readWorldInteriorForEditor,
    saveWorldEdits,
    listWorldKits,
    readGameWorldKit,
    readWorldFile,
    readStory,
    saveStory,
    deleteStory,
    readWorldPeople,
    readWorld,
    giveGameWorld,
  } = createGameWorldMaker(app.db);

  // GET /game/:chatId/world-journal
  app.get<{ Params: { chatId: string } }>("/:chatId/world-journal", async (req, reply) =>
    sendGameServiceResult(reply, await readWorldJournal(req.params.chatId)),
  );

  // The overworld
  // Where the party is on it: where a walk it has pending took it, else the settlement of the place in
  // force, as a turn reads it.
  const overworldPlace = async (chatId: string, meta: Record<string, unknown>, world: GameWorld) => {
    const replies = await gameRepliesBefore(app.db, chatId);
    const present = worldPresent(world, replies.ledger);
    // The sites the story keeps closed until the Game Master opens them (design-game-overworld-sites.md).
    // Reveals from every session (carried ones first), not only this one's.
    const story = gameStoryFromMetadata(meta, world);
    const locks = worldSiteLocks(world, story, replies.all);
    // The places the story holds at a season whatever the day (1.351).
    const seasons = story
      ? storyPlaceSeasons(story, storyState(story, readStoryLedger(replies.all)).seasons, world)
      : {};
    const walk = worldWalkFromMetadata(meta);
    if (walk) return { here: walk.to, walk, present, placeName: undefined, locks, seasons };
    const place = worldPlaceInForce(
      world,
      lastGamePlace(replies.scoped),
      (await resolveOwnerSpatialProjection(chatId, {}, meta))?.currentLocationId,
    );
    return {
      here: worldOverworldSpot(world, present, place?.name)?.id ?? null,
      walk: null,
      present,
      locks,
      seasons,
      placeName: place?.name,
    };
  };

  // The town the party is in
  // Laid out from the world, with where in it the party stands: where it last walked to there, else the
  // building of the place in force when that is a place in town, else the square.
  const townOf = async (chatId: string, meta: Record<string, unknown>, world: GameWorld) => {
    const { here: overworldAt, present, placeName } = await overworldPlace(chatId, meta, world);
    // At a site a few steps out of its settlement, the party is still by that settlement's town.
    const here =
      overworldAt && worldIsSite(world, overworldAt)
        ? (worldSettlementOf(world, overworldAt)?.id ?? null)
        : overworldAt;
    const town = here ? worldTown(world, here, present) : null;
    if (!town) return null;
    const spot = worldTownSpotFromMetadata(meta);
    const named = placeName
      ? (worldPlaceByName(world.world, placeName)?.id ?? worldAddedPlace(world, present, placeName)?.place.id)
      : undefined;
    const at =
      (spot?.settlementId === town.settlementId && worldTownDoor(town, spot.at) ? spot.at : undefined) ??
      town.buildings.find((building) => named && building.placeId === named)?.id ??
      "square";
    const visit = worldTownVisitFromMetadata(meta);
    return { town, at, visit: visit?.settlementId === town.settlementId ? visit : null, pending: visit };
  };

  // GET /game/:chatId/town
  app.get<{ Params: { chatId: string } }>("/:chatId/town", async (req, reply) => {
    const chat = await createChatsStorage(app.db).getById(req.params.chatId);
    if (!chat) return notFound(reply, "Chat not found");
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(app.db, chat.id, meta) : null;
    const found = world ? await townOf(req.params.chatId, meta, world) : null;
    return { town: found ? { ...found.town, at: found.at, visit: found.visit } : null };
  });

  // GET /game/:chatId/town/interior?building=
  // The rooms of a building in the town the party is in, as the world keeps them.
  app.get<{ Params: { chatId: string } }>("/:chatId/town/interior", async (req, reply) => {
    const { building } = gameRouteTownInteriorQuerySchema.parse(req.query);
    const chat = await createChatsStorage(app.db).getById(req.params.chatId);
    if (!chat) return notFound(reply, "Chat not found");
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(app.db, chat.id, meta) : null;
    const found = world ? await townOf(req.params.chatId, meta, world) : null;
    if (!world || !found) return reply.status(400).send({ error: "The party is not in a town." });
    const interior = worldInterior(world, found.town, building);
    return interior ? { interior } : notFound(reply, "No such building in this town.");
  });

  // POST /game/:chatId/town/visit
  // A walk across town to a building or the square: its minutes on the game's clock, where the party
  // stands kept, and the visit kept for the next turn to tell the Game Master.
  app.post<{ Params: { chatId: string } }>("/:chatId/town/visit", async (req, reply) => {
    const { chatId } = req.params;
    const { to } = gameRouteTownVisitBodySchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(app.db, chat.id, meta) : null;
    const found = world ? await townOf(chatId, meta, world) : null;
    if (!found) return reply.status(400).send({ error: "The party is not in a town." });
    if (!worldTownDoor(found.town, to)) return reply.status(400).send({ error: "No such place in this town." });
    if (to === found.at) return reply.status(400).send({ error: "The party is already there." });
    const path = worldTownPath(found.town, found.at, to) ?? [];
    const minutes = worldTownMinutes(found.town, found.at, to);
    let visit: WorldTownVisit | undefined;
    let time: GameTime | undefined;
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      // A turn told the visit, another visit landed, or the party walked to another settlement, since the
      // town was read.
      if (
        (worldTownVisitFromMetadata(fresh)?.id ?? null) !== (found.pending?.id ?? null) ||
        (worldWalkFromMetadata(fresh)?.id ?? null) !== (worldWalkFromMetadata(meta)?.id ?? null)
      ) {
        throw Object.assign(new Error("The party has moved since; try again."), { statusCode: 409 });
      }
      visit = {
        id: crypto.randomUUID(),
        settlementId: found.town.settlementId,
        to,
        minutes: (found.visit?.minutes ?? 0) + minutes,
        // Every cell walked since the last turn told, for the story's step events (map events).
        steps: [...(found.visit?.steps ?? []), ...path].slice(-WORLD_WALK_STEPS_MAX),
      };
      time = addMinutes((fresh.gameTime as GameTime) ?? createInitialTime(), minutes);
      return { gameTownVisit: visit, gameTownSpot: { settlementId: found.town.settlementId, at: to }, gameTime: time };
    });
    if (!updated || !visit || !time) return notFound(reply, "Chat not found");
    await updateLatestGameStateWithTrackerLocks(createGameStateStorage(app.db), chatId, {
      time: formatGameTime(time),
    });
    await passGameInventoryTime(app.db, chatId, minutes);
    return { visit, at: to, path, minutes, time, formatted: formatGameTime(time) };
  });

  // Dungeon, cave and station maps
  // A map the Game Master opened with `[map:]`, kept on the chat as it was made: where the party stands
  // on it, a walk across it on the game's clock, kept for the next turn to tell, and the way out.

  // GET /game/:chatId/map: the game's map and the walk not yet told, or null for none.
  app.get<{ Params: { chatId: string } }>("/:chatId/map", async (req, reply) => {
    const chat = await createChatsStorage(app.db).getById(req.params.chatId);
    if (!chat) return notFound(reply, "Chat not found");
    const meta = parseMeta(chat.metadata);
    return { map: gameDungeonMapFromMetadata(meta), walk: gameDungeonWalkFromMetadata(meta) };
  });

  // POST /game/:chatId/map/walk: the party walks to a cell by the shortest way; the minutes go on the
  // clock and the walk waits for the next turn, joined to any walk not yet told.
  app.post<{ Params: { chatId: string } }>("/:chatId/map/walk", async (req, reply) => {
    const { chatId } = req.params;
    const body = gameRouteMapWalkBodySchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    let path: Array<{ x: number; y: number }> | null = null;
    let minutes = 0;
    let walk: GameDungeonWalk | undefined;
    let time: GameTime | undefined;
    let map: GameDungeonMap | undefined;
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      const kept = gameDungeonMapFromMetadata(fresh);
      if (!kept || kept.id !== body.map) {
        throw Object.assign(new Error("The party is not on that map."), { statusCode: 409 });
      }
      const cells = dungeonFromGameDungeonMap(kept);
      if (kept.at.x === body.x && kept.at.y === body.y) {
        throw Object.assign(new Error("The party is already there."), { statusCode: 400 });
      }
      path = dungeonPath(cells, kept.at, body);
      if (!path) throw Object.assign(new Error("There is no way there."), { statusCode: 400 });
      minutes = dungeonWalkMinutes(path.length);
      const pending = gameDungeonWalkFromMetadata(fresh);
      walk = {
        id: crypto.randomUUID(),
        map: kept.id,
        from: pending?.map === kept.id ? pending.from : kept.at,
        to: { x: body.x, y: body.y },
        minutes: Math.min(600, (pending?.map === kept.id ? pending.minutes : 0) + minutes),
        // On a map made by hand: its place and every cell walked, for the story's step events.
        ...(kept.hand && kept.place
          ? {
              place: kept.place,
              steps: [...(pending?.map === kept.id ? (pending.steps ?? []) : []), ...path!].slice(
                -WORLD_WALK_STEPS_MAX,
              ),
            }
          : {}),
      };
      map = { ...kept, at: { x: body.x, y: body.y } };
      time = addMinutes((fresh.gameTime as GameTime) ?? createInitialTime(), minutes);
      return { gameDungeonMap: map, gameDungeonWalk: walk, gameTime: time };
    });
    if (!updated || !walk || !time || !map) return notFound(reply, "Chat not found");
    await updateLatestGameStateWithTrackerLocks(createGameStateStorage(app.db), chatId, {
      time: formatGameTime(time),
    });
    await passGameInventoryTime(app.db, chatId, minutes);
    return { map, walk, path, minutes, time, formatted: formatGameTime(time) };
  });

  // POST /game/:chatId/map/leave: the party leaves by the way out it stands on; the next turn says so.
  app.post<{ Params: { chatId: string } }>("/:chatId/map/leave", async (req, reply) => {
    const { chatId } = req.params;
    const body = gameRouteMapLeaveBodySchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    let left: string | undefined;
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      const kept = gameDungeonMapFromMetadata(fresh);
      if (!kept || kept.id !== body.map) {
        throw Object.assign(new Error("The party is not on that map."), { statusCode: 409 });
      }
      if (!gameDungeonOnWayOut(kept)) {
        throw Object.assign(new Error("The way out is elsewhere."), { statusCode: 400 });
      }
      left = kept.name;
      return { gameDungeonMap: null, gameDungeonWalk: null, gameDungeonLeft: kept.name };
    });
    if (!updated || !left) return notFound(reply, "Chat not found");
    return { left };
  });

  // POST /game/:chatId/map/enter: the party goes down into the place in town it stands at (a cave, a
  // mine, a crypt, a sewer, by its words): its map, laid out from the game and the
  // place's name as the Game Master's `[map:]` would be, or the one the party is already on.
  app.post<{ Params: { chatId: string } }>("/:chatId/map/enter", async (req, reply) => {
    const { chatId } = req.params;
    const body = gameRouteMapEnterBodySchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(app.db, chat.id, meta) : null;
    if (!world) return reply.status(400).send({ error: "This game has no world." });
    // A site out in the world (design-game-overworld-sites.md): the one the party is at on the overworld.
    // Else a building in the town the party is in, where it stands.
    let building: { id: string; placeId?: string; name?: string } | undefined;
    let placeKey: string;
    if (body.place) {
      const { here, locks } = await overworldPlace(chatId, meta, world);
      if (here !== body.place || !worldIsSite(world, body.place))
        return reply.status(400).send({ error: "The party is not there." });
      if (locks.has(body.place)) return reply.status(400).send({ error: "That place is closed to the party for now." });
      building = { id: body.place, placeId: body.place };
      placeKey = body.place;
    } else {
      const found = await townOf(chatId, meta, world);
      if (!found) return reply.status(400).send({ error: "The party is not in a town." });
      if (found.at !== body.at) return reply.status(400).send({ error: "The party is not there." });
      building = found.town.buildings.find((each) => each.id === body.at);
      placeKey = building?.placeId ?? `${found.town.settlementId}:${building?.id}`;
    }
    const place = building?.placeId ? world.world.places.find((each) => each.id === building.placeId) : undefined;
    const name = building?.name ?? place?.name;
    const family = worldKitArtFamily(gameWorldKitFromMetadata(meta) ?? undefined);
    // A map made for the place by hand is the one gone down into; else one laid out
    // from its name, for a place whose words say it is one to go down into.
    const hand = building?.placeId ? worldPlaceMap(world, building.placeId) : null;
    const set =
      building && name
        ? (dungeonSetForPlace({ name, tags: place?.tags }, family) ?? (hand ? dungeonSetFor(undefined, family) : null))
        : null;
    if (!building || !name || !set) return reply.status(400).send({ error: "There is no going down here." });
    let map: GameDungeonMap | undefined;
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      const current = gameDungeonMapFromMetadata(fresh);
      if (current?.place === placeKey) {
        map = current;
        return { gameDungeonView: "map" };
      }
      // Another map the party is on (one the Game Master opened) is never thrown away for this one.
      if (current) throw Object.assign(new Error("The party is on another map; leave it first."), { statusCode: 409 });
      if (hand) {
        // A hand-made map the game cannot keep (made for a later Engine) is never half kept.
        const kept = gameDungeonMapSchema.safeParse(
          gameDungeonMapFromPlaceMap(
            hand,
            name,
            set,
            crypto.randomUUID(),
            placeKey,
            (person) => worldCast(world, person.replace(/-e?\d+$/u, "")).find((each) => each.id === person)?.name,
          ),
        );
        if (!kept.success) throw Object.assign(new Error("This place's map can't be read."), { statusCode: 400 });
        map = kept.data;
      } else {
        const made = generateDungeonMap(set.id, gameDungeonSeed(chatId, name), "medium");
        map = { ...gameDungeonMapFromDungeon(made, name, crypto.randomUUID()), place: placeKey };
      }
      return { gameDungeonMap: map, gameDungeonWalk: null, gameDungeonLeft: null, gameDungeonView: "map" };
    });
    if (!updated || !map) return notFound(reply, "Chat not found");
    return { map };
  });

  // The world editor: a game's world as compiled, its hand edits, a place's people
  // The editor draws the compiled world with its edit layer on top and saves the whole layer; the
  // Engine checks every layer against the world it edits.

  // GET /game/worlds: the games with a world, for an editor to pick from.
  app.get("/worlds", async () => listGameWorlds());

  // GET /game/:chatId/world/edit: the world as compiled (before any edit), in a shape an editor draws,
  // the stored edit layer, and the ways as they run with it.
  app.get<{ Params: { chatId: string } }>("/:chatId/world/edit", async (req, reply) =>
    sendGameServiceResult(reply, await readWorldForEdits(req.params.chatId)),
  );

  // GET /game/:chatId/world/town?settlement=: a settlement's town for a town editor.
  app.get<{ Params: { chatId: string } }>("/:chatId/world/town", async (req, reply) => {
    const { settlement } = gameRouteWorldTownQuerySchema.parse(req.query);
    return sendGameServiceResult(reply, await readWorldTownForEditor(req.params.chatId, settlement));
  });

  // GET /game/:chatId/world/interior?settlement=&building=: a building's rooms for a room editor.
  app.get<{ Params: { chatId: string } }>("/:chatId/world/interior", async (req, reply) => {
    const { settlement, building } = gameRouteWorldInteriorQuerySchema.parse(req.query);
    return sendGameServiceResult(reply, await readWorldInteriorForEditor(req.params.chatId, { settlement, building }));
  });

  // PUT /game/:chatId/world/edits: the whole edit layer, checked against the world; an empty one clears it.
  //
  // A caller that read the layer first may pass it as `expected`, the "Last write wins" of a maker
  // screen made safe: the layer is compared with it inside the write itself, so one saved by another
  // writer meanwhile is refused instead of replaced by this draft (#7743).
  app.put<{ Params: { chatId: string } }>("/:chatId/world/edits", async (req, reply) => {
    const { chatId } = req.params;
    const body = (req.body ?? {}) as { edits?: unknown; expected?: unknown };
    const parsed = worldEditsSchema.safeParse(body.edits);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return reply.status(400).send({ error: `The edits do not read: ${issue?.path.join(".")}: ${issue?.message}` });
    }
    return sendGameServiceResult(reply, await saveWorldEdits(chatId, body, parsed.data));
  });

  // Setting kits for a maker: the starter kits, the games' kits, and a kit checked and
  // written as a file, so a kit editor (Pixelforge's) never writes one this Engine would refuse

  // GET /game/world-kits: the starter kits, and each game's kit.
  app.get("/world-kits", async () => listWorldKits());

  // GET /game/world-kits/starter/:id: a starter kit, as a kit reads.
  app.get<{ Params: { id: string } }>("/world-kits/starter/:id", async (req, reply) => {
    const starter = WORLD_STARTER_KITS.find((kit) => kit.id === req.params.id);
    const read = starter ? parseWorldKit(starter) : null;
    if (!read?.ok) return notFound(reply, "No such starter kit.");
    return { kit: read.kit };
  });

  // GET /game/:chatId/world-kit: the kit a game keeps.
  app.get<{ Params: { chatId: string } }>("/:chatId/world-kit", async (req, reply) =>
    sendGameServiceResult(reply, await readGameWorldKit(req.params.chatId)),
  );

  // POST /game/world-kits/check {kit}: the kit as this Engine reads it, and as a kit file; or why not.
  app.post("/world-kits/check", async (req, reply) => {
    const read = parseWorldKit((req.body as { kit?: unknown } | undefined)?.kit);
    if (!read.ok) {
      return reply
        .status(400)
        .send({ error: `The kit does not read: ${read.issues[0]}`, issues: read.issues.slice(0, 20) });
    }
    return { kit: read.kit, file: worldKitFile(read.kit) };
  });

  // POST /game/world-kits/read {text}: a kit file, read; or why it cannot be.
  app.post("/world-kits/read", { bodyLimit: WORLD_SHARE_FILE_MAX_BYTES * 6 + 16_384 }, async (req, reply) => {
    const { text } = gameRouteWorldKitsReadBodySchema.parse(req.body);
    const read = readWorldKitFile(text);
    if (!read.ok) return reply.status(400).send({ error: read.issues[0], issues: read.issues });
    return { kit: read.kit, notes: read.notes };
  });

  // POST /game/experience/check (Capability API 1.350): a whole map pack an author is about to export,
  // checked as an installed one is read, without installing it.
  app.post("/experience/check", { bodyLimit: 128 * 1024 * 1024 }, async (req, reply) => {
    const body = req.body as Partial<MapPackCheckInput> | null;
    if (
      !body ||
      typeof body !== "object" ||
      !body.files ||
      typeof body.files !== "object" ||
      Array.isArray(body.files)
    ) {
      return reply.status(400).send({ error: "Send the map pack block, its files by path and its assets." });
    }
    const assets = Array.isArray(body.assets)
      ? body.assets.flatMap((asset) =>
          asset && typeof asset.path === "string" && Number.isFinite(asset.bytes)
            ? [{ path: asset.path, bytes: Number(asset.bytes) }]
            : [],
        )
      : [];
    return checkMapPack({ mapPack: body.mapPack, files: body.files as Record<string, unknown>, assets });
  });

  // GET /game/experience-map-pack/:packageId: an installed Experience's map pack, checked,
  // for the setup wizard to lock to and a game to draw with; null when it ships none.
  app.get<{ Params: { packageId: string } }>("/experience-map-pack/:packageId", async (req, reply) => {
    const read = await readMapPack(req.params.packageId);
    if (!read) return { mapPack: null };
    if (!read.ok)
      return reply.status(400).send({ error: `Marinara could not read this Experience's map pack: ${read.reason}` });
    return { mapPack: read.pack };
  });

  // GET /game/:chatId/world/file: the game's world as a share file: its kit, and its world
  app.get<{ Params: { chatId: string } }>("/:chatId/world/file", async (req, reply) =>
    sendGameServiceResult(reply, await readWorldFile(req.params.chatId)),
  );

  // A game's story script, for a maker: read, saved (checked against the game's world,
  // its hand edits included) and taken away. What the story has done so far is folded from the replies,
  // so a script changed mid-game never rewrites it.

  // GET /game/:chatId/story
  app.get<{ Params: { chatId: string } }>("/:chatId/story", async (req, reply) =>
    sendGameServiceResult(reply, await readStory(req.params.chatId)),
  );

  // PUT /game/:chatId/story {story, expected} — `story: null` takes the story away.
  //
  // A caller that read the story first may pass it as `expected`: compared inside the write itself, so a
  // story saved by another writer meanwhile is refused instead of replaced (#7743).
  app.put<{ Params: { chatId: string } }>("/:chatId/story", async (req, reply) =>
    sendGameServiceResult(reply, await saveStory(req.params.chatId, req.body)),
  );

  // DELETE /game/:chatId/story
  app.delete<{ Params: { chatId: string } }>("/:chatId/story", async (req, reply) =>
    sendGameServiceResult(reply, await deleteStory(req.params.chatId)),
  );

  // GET /game/:chatId/world/people?place=: a place's people as the game has them, edits applied.
  app.get<{ Params: { chatId: string } }>("/:chatId/world/people", async (req, reply) => {
    const { place } = gameRouteWorldPeopleQuerySchema.parse(req.query);
    return sendGameServiceResult(reply, await readWorldPeople(req.params.chatId, place));
  });

  // GET /game/:chatId/world — the game's world for its screen: as its snapshot keeps it, so the
  // screen never makes it again from the recipe.
  app.get<{ Params: { chatId: string } }>("/:chatId/world", async (req, reply) =>
    sendGameServiceResult(reply, await readWorld(req.params.chatId)),
  );

  // POST /game/:chatId/world {worldKit, world, worldSnapshot?, story?} — a world for a game made without
  // one, only ever when the player asks: checked as a new game's world is, kept as its
  // snapshot, then named in the session's metadata, so later sessions take it as they take any world. It
  // starts now: the game's past turns, map and people are left as they are.
  app.post<{ Params: { chatId: string } }>("/:chatId/world", async (req, reply) => {
    // A legacy game is not turned into an Overworld game while Overworld games are locked.
    if (!isOverworldGamesEnabled()) {
      return reply
        .status(403)
        .send({ error: "Overworld games are not available on this server yet.", code: "overworld_locked" });
    }
    const body = gameRouteWorldBodySchema.safeParse(req.body);
    if (!body.success) {
      const issue = body.error.issues[0];
      return reply.status(400).send({ error: `The world does not read: ${issue?.path.join(".")}: ${issue?.message}` });
    }
    return sendGameServiceResult(reply, await giveGameWorld(req.params.chatId, body.data));
  });

  // GET /game/:chatId/overworld
  app.get<{ Params: { chatId: string } }>("/:chatId/overworld", async (req, reply) => {
    const chat = await createChatsStorage(app.db).getById(req.params.chatId);
    if (!chat) return notFound(reply, "Chat not found");
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(app.db, chat.id, meta) : null;
    if (!world) return { overworld: null };
    const { here, walk, present, locks, seasons } = await overworldPlace(req.params.chatId, meta, world);
    // A hidden site is never sent: the player does not know it is there.
    const locked = Object.fromEntries([...locks].filter(([, lock]) => lock === "sealed"));
    const hidden = new Set([...locks].filter(([, lock]) => lock === "hidden").map(([id]) => id));
    return {
      overworld: {
        here,
        walk,
        ruined: present.ruined,
        // Only when the story keeps a site closed: an overworld without any reads as it always did.
        ...(Object.keys(locked).length ? { locked } : {}),
        ...(hidden.size ? { hidden: [...hidden] } : {}),
        // Only when the story holds a place at a season (1.351).
        ...(Object.keys(seasons).length ? { seasons } : {}),
      },
    };
  });

  // POST /game/:chatId/overworld/walk
  // A walk to a settlement along the world's ways: its route and days read here, never the client's, the
  // days passed on the game's clock, and the walk kept for the next turn to tell the Game Master.
  app.post<{ Params: { chatId: string } }>("/:chatId/overworld/walk", async (req, reply) => {
    const { chatId } = req.params;
    const { to } = gameRouteOverworldWalkBodySchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");
    const meta = parseMeta(chat.metadata);
    const world = chat.mode === "game" ? await loadGameWorld(app.db, chat.id, meta) : null;
    if (!world) return reply.status(400).send({ error: "This game has no world." });
    const { here, walk, locks } = await overworldPlace(chatId, meta, world);
    if (locks.has(to)) return reply.status(400).send({ error: "That place is closed to the party for now." });
    const route = here ? worldTrip(world, here, to) : null;
    if (!route) return reply.status(400).send({ error: "No way leads there from where the party is." });
    let walked: WorldWalk | undefined;
    let time: GameTime | undefined;
    const updated = await chats.patchMetadata(chatId, (fresh) => {
      // A turn told the walk, or another walk landed, since the route was read: the party is elsewhere.
      if ((worldWalkFromMetadata(fresh)?.id ?? null) !== (walk?.id ?? null)) {
        throw Object.assign(new Error("The party has moved since; try again."), { statusCode: 409 });
      }
      walked = worldWalkJoined(walk, route, crypto.randomUUID());
      time = addMinutes((fresh.gameTime as GameTime) ?? createInitialTime(), Math.round(route.days * 24 * 60));
      return { gameWorldWalk: walked, gameTime: time };
    });
    if (!updated || !walked || !time) return notFound(reply, "Chat not found");
    await updateLatestGameStateWithTrackerLocks(createGameStateStorage(app.db), chatId, {
      time: formatGameTime(time),
    });
    await passGameInventoryTime(app.db, chatId, Math.round(route.days * 24 * 60));
    return { walk: walked, route, time, formatted: formatGameTime(time) };
  });

  // PUT /game/:chatId/journal/entries/:entryIndex
  app.put<{ Params: { chatId: string; entryIndex: string } }>(
    "/:chatId/journal/entries/:entryIndex",
    async (req, reply) => {
      const entryIndex = gameRouteEntryIndexSchema.parse(req.params.entryIndex);
      const { title, content } = gameRouteJournalEntriesBodySchema.parse(req.body);
      return sendGameServiceResult(reply, await editJournalEntry(req.params.chatId, entryIndex, { title, content }));
    },
  );

  // DELETE /game/:chatId/journal/entries/:entryIndex
  app.delete<{ Params: { chatId: string; entryIndex: string } }>(
    "/:chatId/journal/entries/:entryIndex",
    async (req, reply) => {
      const entryIndex = gameRouteEntryIndexSchema.parse(req.params.entryIndex);
      return sendGameServiceResult(reply, await deleteJournalEntry(req.params.chatId, entryIndex));
    },
  );

  // PUT /game/:chatId/notes
  app.put<{ Params: { chatId: string } }>("/:chatId/notes", async (req) => {
    const { notes } = gameRouteNotesBodySchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(req.params.chatId);
    if (!chat) throw new Error("Chat not found");

    await chats.patchMetadata(req.params.chatId, () => ({ gamePlayerNotes: notes }));

    return { ok: true };
  });

  // Experience state (#5102)
  // Host-owned access to game_engine_state for the chat's stamped game-surface
  // Experience. Packages cannot reach this table any other way (their sanctioned
  // route registrar is privileged-only, unusable off loopback), so their world
  // state used to live in chat metadata — a whole-blob store no engine seam
  // rewinds. Rows here ride every lifecycle seam for free: swipe delete and
  // re-index, message/chat prunes, branch re-anchoring, and checkpoint restore
  // (the #5077 clone copies gameType verbatim, and resolveVisibleGameStateAnchor
  // honors the checkpoint_restore anchor, so a restored Experience world becomes
  // visible exactly like a restored turn-game).
  //
  // Scoping: rows use gameType "experience:<gameExperienceId>" and every read is
  // filtered to that namespace, so an Experience can only ever observe its own
  // chat's experience rows — never turn-game rows, never another Experience's.
  // (The reverse direction lives in the turn-game runner, whose reads and wipes
  // exclude the experience namespace.) The stamp is only honored on game-mode
  // chats: gameExperienceId is set once by game creation, and refusing other
  // modes keeps a metadata-patched stamp on a Conversation chat from ever
  // colliding with turn-game flows.
  // The stamp is re-validated on every read with the same shape rule the game-setup
  // schema enforces at stamping: the metadata PATCH route merges arbitrary keys, and a
  // malformed id (e.g. one containing a newline) must never reach the gameType
  // namespace, where it could slip past the turn-game runner's excludePrefix scope.
  const resolveExperienceStateGameType = (chat: { mode?: string | null; metadata?: unknown }): string | null => {
    if (chat.mode !== "game") return null;
    const id = parseMeta(chat.metadata).gameExperienceId;
    if (typeof id !== "string" || id.length > GAME_EXPERIENCE_ID_MAX_CHARS || !GAME_EXPERIENCE_ID_PATTERN.test(id)) {
      return null;
    }
    return `experience:${id}`;
  };

  // Saves within one chat are serialized through a promise tail: create() is a
  // delete-then-insert across an await, so two overlapping PUTs could otherwise
  // leave two rows at one anchor (and the store's stable createdAt tiebreak
  // would let the OLDER one win reads).
  const experienceStateWriteTails = new Map<string, Promise<unknown>>();
  const withExperienceStateWriteLock = async <T>(chatId: string, task: () => Promise<T>): Promise<T> => {
    const previous = experienceStateWriteTails.get(chatId) ?? Promise.resolve();
    const run = previous.then(task, task);
    const tail = run.catch(() => undefined);
    experienceStateWriteTails.set(chatId, tail);
    void tail.finally(() => {
      if (experienceStateWriteTails.get(chatId) === tail) experienceStateWriteTails.delete(chatId);
    });
    return run;
  };

  /**
   * The millisecond an experience-state write should be stamped with, given the namespace's
   * current newest row (#5405): the wall clock, or one past the newest row when the clock has
   * not moved past it yet. Every writer in the GET/PUT/import route family goes through here,
   * inside the write lock, so no two of THEIR rows can ever share a createdAt — see
   * CreateGameEngineStateInput.createdAt for why a tie is unsafe (neither tie-break the store
   * can apply returns the newest write). The checkpoint-restore clone also stamps through this
   * helper but does not yet hold the write lock, so a tie with an in-flight save remains
   * possible in that one narrow window (closed by #5406, which locks the restore block).
   * A bulk writer adds its row index to the returned base so the whole batch stays strictly
   * increasing.
   */
  /** The unified unreadable-row payload every read surface in this family emits
   * (single-row GET and the export alike): `stateUnparseable: true` is the always-truthy
   * discriminator (rawState can legitimately be ""), rawState is the stored value as a
   * STRING whatever shape the disk held, and the cap is the PUT's own ceiling. */
  const unreadableStatePayload = (
    value: unknown,
  ): { stateUnparseable: true; rawState: string; rawStateTruncated: boolean } => {
    const raw = typeof value === "string" ? value : (JSON.stringify(value) ?? "undefined");
    const rawStateTruncated = raw.length > MAX_EXPERIENCE_STATE_CHARS;
    return {
      stateUnparseable: true,
      rawState: rawStateTruncated ? raw.slice(0, MAX_EXPERIENCE_STATE_CHARS) : raw,
      rawStateTruncated,
    };
  };

  const experienceStateStampBase = (newest: { createdAt: string } | null): number => {
    const newestMs = newest ? Date.parse(newest.createdAt) : Number.NaN;
    // An unparseable stored stamp cannot order anything; fall back to the clock rather than NaN.
    return Number.isFinite(newestMs) ? Math.max(Date.now(), newestMs + 1) : Date.now();
  };

  // GET /game/:chatId/experience-state
  app.get<{ Params: { chatId: string } }>("/:chatId/experience-state", async (req, reply) => {
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(req.params.chatId);
    if (!chat) return reply.code(404).send({ error: "Chat not found" });
    const gameType = resolveExperienceStateGameType(chat);
    if (!gameType) {
      return reply.code(409).send({
        error: "This chat has no game-surface Experience, so it has no experience state",
      });
    }

    const storage = createGameEngineStateStorage(app.db);
    const messages = await chats.listMessages(req.params.chatId);
    const anchor = resolveVisibleGameStateAnchor(messages);
    // Anchor-first so swiping BACK to an anchored message (or a checkpoint
    // restore) rewinds the world the reader sees, mirroring turn-game
    // resolution. A brand-new swipe/anchor with no row of its own falls back to
    // the latest committed save — the world continues rather than resetting.
    const row = await storage.getForGeneration(req.params.chatId, { visibleAnchor: anchor, gameType });
    if (!row)
      return {
        exists: false,
        state: null,
        schemaVersion: null,
        anchor: null,
        committed: false,
        writeOrdinal: null,
        createdAt: null,
      };

    let state: unknown = null;
    // Set ONLY when the stored value is unreadable — `stateUnparseable: true` is the
    // corruption signal (always truthy, unlike `rawState`, which can legitimately be
    // an empty string). It keeps a corrupt row distinguishable from a legitimately
    // stored null: the PUT always stores JSON.stringify output, so a stored null is
    // the four-character string "null", never a missing or non-string column.
    let corrupt: { stateUnparseable: true; rawState: string; rawStateTruncated: boolean } | null = null;
    // The catch below exists because the stored value may not be what its type says —
    // so nothing in this block may re-assume it is a string. A missing key reads back
    // as null through the store's default path, and a hand-repaired shard can hold a
    // real object; both are corruption, and both must yield a 200 with a STRING
    // rawState rather than a 500 or a shape surprise.
    const storedIsString = typeof row.state === "string";
    if (!storedIsString) {
      logger.error("Non-string experience state on disk for chat %s (%s)", req.params.chatId, gameType);
      corrupt = unreadableStatePayload(row.state);
    } else {
      try {
        state = JSON.parse(row.state);
      } catch (err) {
        // On-disk corruption; surface an empty save rather than a 500. Hand the
        // unparseable text back (#5407): the package's own repair is a replacing PUT,
        // so without this the damaged bytes are destroyed unseen; with it a package
        // can preserve a bounded excerpt (a few KB in metadata, or a bug-report copy)
        // before repairing — the full blob does not belong in hot chat metadata.
        logger.error(err, "Unparseable experience state for chat %s (%s)", req.params.chatId, gameType);
        corrupt = unreadableStatePayload(row.state);
      }
    }
    return {
      exists: true,
      state,
      ...(corrupt ?? {}),
      schemaVersion: row.schemaVersion,
      anchor: { messageId: row.messageId, swipeIndex: row.swipeIndex },
      // False when the returned row is a fallback rather than the visible anchor's own
      // save (a brand-new swipe, or an anchor whose row was pruned): the world shown is
      // the latest save, not one written at what the reader is looking at. A package
      // that would rather refuse than continue a mismatched world can check this.
      anchorMatched: !!anchor && row.messageId === anchor.messageId && row.swipeIndex === anchor.swipeIndex,
      committed: row.committed === 1,
      // #5406: the returned ROW's ordinal, not the chat's high-water mark — swiping back must
      // surface the ordinal of the save the reader is actually looking at. Compare it against
      // `metadata.metadataWriteOrdinals["<your key>"]`: the higher value is the later write,
      // which is the whole boot-time "which store is newer" decision in one line. Null on rows
      // written before #5406 (and on clones of them); treat null as "unorderable" and fall back
      // to whatever conservative rule the package used before.
      writeOrdinal: row.writeOrdinal,
      createdAt: row.createdAt,
    };
  });

  // PUT /game/:chatId/experience-state
  // Route-level bodyLimit so an oversize save dies at the socket with 413 instead of
  // being buffered and parsed under the app-wide 256 MiB ceiling: the raw JSON body
  // can spend up to 6 bytes per stored UTF-16 unit (\uXXXX escapes), plus envelope.
  app.put<{ Params: { chatId: string } }>(
    "/:chatId/experience-state",
    { bodyLimit: MAX_EXPERIENCE_STATE_CHARS * 6 + 16_384 },
    async (req, reply) => {
      const body = gameRouteExperienceStateBodySchema.parse(req.body ?? {});
      const serialized = JSON.stringify(body.state);
      if (serialized === undefined) {
        return reply.code(422).send({ error: "state must be a JSON-serializable value" });
      }
      if (serialized.length > MAX_EXPERIENCE_STATE_CHARS) {
        return reply.code(422).send({
          error: `state must serialize to at most ${MAX_EXPERIENCE_STATE_CHARS} characters`,
        });
      }

      const chats = createChatsStorage(app.db);
      const chat = await chats.getById(req.params.chatId);
      if (!chat) return reply.code(404).send({ error: "Chat not found" });
      const gameType = resolveExperienceStateGameType(chat);
      if (!gameType) {
        return reply.code(409).send({
          error: "This chat has no game-surface Experience, so it cannot store experience state",
        });
      }

      // Anchor to the currently-visible message ("" live anchor before the first
      // one exists, like a turn-game's opening deal). storage.create replaces any
      // prior row of this gameType for the SAME anchor and inserts a fresh row
      // otherwise, so each narration turn keeps its own snapshot — the history
      // swipe-back rewind recovers. Checkpoint restore does NOT depend on these
      // rows: checkpoints capture the state blob by value at create time. Older
      // anchors beyond the newest EXPERIENCE_STATE_KEEP_ANCHORS are pruned so a
      // long campaign cannot balloon the chat's sharded table (every save
      // re-serializes the chat's whole game_engine_state shard).
      return withExperienceStateWriteLock(req.params.chatId, async () => {
        const messages = await chats.listMessages(req.params.chatId);
        const anchor = resolveVisibleGameStateAnchor(messages) ?? { messageId: "", swipeIndex: 0 };
        const storage = createGameEngineStateStorage(app.db);
        // #5406: allocate the shared per-chat ordinal INSIDE this write lock, so the value the
        // response reports is the one the row carries and two overlapping saves can never
        // report the same number. The allocator takes the metadata patch queue on top of this
        // lock (never the reverse), which is what serializes it against a metadata PATCH
        // allocating at the same moment. Null only if the chat vanished between the lookup
        // above and here; the save still lands, just unorderable.
        const writeOrdinal = await chats.allocateWriteOrdinal(req.params.chatId);
        const id = await storage.create({
          chatId: req.params.chatId,
          messageId: anchor.messageId,
          swipeIndex: anchor.swipeIndex,
          gameType,
          schemaVersion: body.schemaVersion,
          state: serialized,
          committed: body.committed,
          writeOrdinal,
          // Strictly newer than the namespace's current newest, not just now() (#5405). Two
          // saves inside the same millisecond — a package saving twice in one narration turn,
          // or a scripted loop — otherwise TIE on createdAt, and a tie is not resolved in
          // favor of the newer write: in-process the FIRST-inserted row wins the desc read,
          // and after a shard reload the LOWEST row id does. Reading the newest inside the
          // write lock and stepping past it keeps every save's recency unambiguous, which is
          // what makes the export's "oldest write first" ordering real.
          createdAt: new Date(
            experienceStateStampBase(await storage.getLatest(req.params.chatId, gameType)),
          ).toISOString(),
        });
        await storage.pruneToNewestAnchors(req.params.chatId, gameType, EXPERIENCE_STATE_KEEP_ANCHORS);
        return { ok: true, id, anchor, writeOrdinal };
      });
    },
  );

  // Experience save management: delete / export / import (#5405)
  // Three player-initiated verbs over the same namespace the GET/PUT above own.
  // Nothing automatic calls any of them: a package surfaces them behind explicit
  // player action ("New Game", "Free up space", "Back up this campaign"). All three
  // reuse resolveExperienceStateGameType, so a chat without a valid game-mode stamp
  // gets the same 409 the GET/PUT give and a missing chat the same 404; all three run
  // inside withExperienceStateWriteLock, so none of them can interleave with a concurrent
  // save's delete-then-insert (export included — a backup has to be atomic against a
  // concurrent save by construction). CSRF needs no route-level work: the app's
  // onRequest hook treats DELETE and POST as unsafe methods (UNSAFE_METHODS covers
  // POST/PUT/PATCH/DELETE) for every /api/ path, so both are origin-checked already.

  // DELETE /game/:chatId/experience-state
  // Removes every row of this chat's experience namespace. Turn-game rows and any
  // other writer's rows in the same chat are untouched (the delete is gameType-scoped).
  // Losing these rows does not strand old campaigns: checkpoints capture the world blob
  // by value at create time (engineStateData, #5102/#5077), so a restore still recovers
  // the world even with no surviving per-turn row.
  app.delete<{ Params: { chatId: string } }>("/:chatId/experience-state", async (req, reply) => {
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(req.params.chatId);
    if (!chat) return reply.code(404).send({ error: "Chat not found" });
    const gameType = resolveExperienceStateGameType(chat);
    if (!gameType) {
      return reply.code(409).send({
        error: "This chat has no game-surface Experience, so it has no experience state",
      });
    }

    return withExperienceStateWriteLock(req.params.chatId, async () => {
      const storage = createGameEngineStateStorage(app.db);
      // Counted inside the lock so `deleted` is what this call actually removed.
      const doomed = await storage.listForChat(req.params.chatId, gameType);
      if (doomed.length > 0) await storage.deleteForChat(req.params.chatId, gameType);
      logger.info("Deleted %d experience-state row(s) for chat %s (%s)", doomed.length, req.params.chatId, gameType);
      return { ok: true, deleted: doomed.length };
    });
  });

  // GET /game/:chatId/experience-state/export
  // Every row of the namespace, oldest write first, so a player can take a campaign
  // off-device. Deliberately unpaginated: the response can reach roughly
  // EXPERIENCE_STATE_KEEP_ANCHORS × MAX_EXPERIENCE_STATE_CHARS (~100 × 256K) of state
  // plus envelope. That is accepted for an explicit, player-triggered export — the
  // alternative (paging a save file) would hand packages a partial-export failure mode
  // for no benefit on a local-first server.
  app.get<{ Params: { chatId: string } }>("/:chatId/experience-state/export", async (req, reply) => {
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(req.params.chatId);
    if (!chat) return reply.code(404).send({ error: "Chat not found" });
    const gameType = resolveExperienceStateGameType(chat);
    if (!gameType) {
      return reply.code(409).send({
        error: "This chat has no game-surface Experience, so it has no experience state",
      });
    }

    // Read under the write lock so a backup is atomic against a concurrent save by
    // construction: without it an export interleaving with the PUT's delete-then-insert could
    // capture the namespace mid-rewrite and miss the anchor being replaced.
    return withExperienceStateWriteLock(req.params.chatId, async () => {
      const storage = createGameEngineStateStorage(app.db);
      const rows = await storage.listForChat(req.params.chatId, gameType);
      return {
        rows: rows.map((row) => {
          let state: unknown = null;
          let unreadable: ReturnType<typeof unreadableStatePayload> | null = null;
          // Same discipline as the single-row GET, same discriminator, same payload:
          // nothing here may re-assume the stored value is a string (JSON.parse(null)
          // coerces to "null" and returns null WITHOUT throwing, which would launder a
          // damaged null COLUMN into a legitimate stored null on the very verb that
          // exists to be the backup). An export is the last copy a player may ever
          // have, so unreadable rows carry their raw bytes rather than dropping them.
          if (typeof row.state !== "string") {
            logger.error("Non-string experience state on disk for chat %s (%s)", req.params.chatId, gameType);
            unreadable = unreadableStatePayload(row.state);
          } else {
            try {
              state = JSON.parse(row.state);
            } catch (err) {
              logger.error(err, "Unparseable experience state for chat %s (%s)", req.params.chatId, gameType);
              unreadable = unreadableStatePayload(row.state);
            }
          }
          return {
            messageId: row.messageId,
            swipeIndex: row.swipeIndex,
            state,
            schemaVersion: row.schemaVersion,
            committed: row.committed === 1,
            createdAt: row.createdAt,
            // Present only on unreadable rows. The import restores an untruncated
            // rawState VERBATIM (the row stays flagged on future reads — a faithful
            // backup restores what was there); a truncated one is skipped and counted.
            ...(unreadable ?? {}),
          };
        }),
      };
    });
  });

  // POST /game/:chatId/experience-state/import

  /** The anchor an imported row is actually stored at. Only ids that name a message of THIS
   *  chat survive verbatim; see the cascade note above the schema for why the rest must not. */
  const resolveImportAnchor = (messageId: string, chatMessageIds: ReadonlySet<string>): string => {
    // The "" live anchor is a sentinel, not an id: no message can ever carry it, so no cascade
    // can match it, and keeping it preserves a pre-narration save across a same-chat round trip.
    // A CROSS-chat import at "" does overwrite the destination's own "" row — accepted, because
    // that row is only reachable before the chat's first assistant message and replacing it is
    // the intended restore semantic; the cascade argument alone would not justify the pass-through.
    if (messageId === "") return messageId;
    // Already synthetic (re-importing an export OF an import). Re-prefixing would mint a second
    // anchor for the same save and duplicate the campaign instead of replacing it.
    if (messageId.startsWith(IMPORTED_GAME_ENGINE_ANCHOR_PREFIX)) return messageId;
    if (chatMessageIds.has(messageId)) return messageId;
    return `${IMPORTED_GAME_ENGINE_ANCHOR_PREFIX}${messageId}`;
  };

  app.post<{ Params: { chatId: string } }>(
    "/:chatId/experience-state/import",
    { bodyLimit: EXPERIENCE_STATE_IMPORT_BODY_LIMIT },
    async (req, reply) => {
      // Gate first: a missing chat or a chat with no game-surface Experience is refused
      // before any body work at all, so the reject path costs one chat read instead of a
      // parse plus a per-row serialize of a batch that was never going to be stored.
      const chats = createChatsStorage(app.db);
      const chat = await chats.getById(req.params.chatId);
      if (!chat) return reply.code(404).send({ error: "Chat not found" });
      const gameType = resolveExperienceStateGameType(chat);
      if (!gameType) {
        return reply.code(409).send({
          error: "This chat has no game-surface Experience, so it cannot store experience state",
        });
      }

      // Count-cap before the schema parse: the body limit is sized for full-size saves,
      // so it still admits millions of tiny rows. Rejecting on length first keeps a
      // pathological batch from being validated row by row before it is refused.
      const rawRows = (req.body as { rows?: unknown } | null | undefined)?.rows;
      if (Array.isArray(rawRows) && rawRows.length > EXPERIENCE_STATE_KEEP_ANCHORS) {
        return reply.code(422).send({
          error: `rows must contain at most ${EXPERIENCE_STATE_KEEP_ANCHORS} entries`,
        });
      }
      const body = gameRouteExperienceStateImportSchema.parse(req.body ?? {});

      // Serialize and bound every row up front so an invalid batch is refused whole
      // instead of half-applied: nothing is written until all of them pass.
      const pending: {
        /** The row's index in the request body, so a rejection names what the caller sent. */
        index: number;
        messageId: string;
        swipeIndex: number;
        state: string;
        schemaVersion: number;
        committed: boolean;
      }[] = [];
      let skipped = 0;
      for (const [index, row] of body.rows.entries()) {
        if (row.stateUnparseable) {
          // The export could not parse this row's stored bytes, so its `state: null` is an
          // absence of data, not data — storing it would launder on-disk corruption into a
          // legitimate empty save. A faithful backup restores `rawState` VERBATIM instead:
          // the row stays flagged on future reads, but nothing is lost and nothing lies.
          // A truncated capture is missing bytes and CANNOT be restored faithfully, so it
          // is skipped and counted rather than stored short.
          if (typeof row.rawState === "string" && !row.rawStateTruncated) {
            pending.push({
              index,
              messageId: row.messageId,
              swipeIndex: row.swipeIndex,
              state: row.rawState,
              schemaVersion: row.schemaVersion,
              committed: row.committed,
            });
          } else {
            skipped += 1;
            logger.warn(
              "Skipping unrestorable unparseable experience-state row %d for chat %s (%s)",
              index,
              req.params.chatId,
              gameType,
            );
          }
          continue;
        }
        const serialized = JSON.stringify(row.state);
        if (serialized === undefined) {
          return reply.code(422).send({ error: `rows[${index}].state must be a JSON-serializable value` });
        }
        if (serialized.length > MAX_EXPERIENCE_STATE_CHARS) {
          return reply.code(422).send({
            error: `rows[${index}].state must serialize to at most ${MAX_EXPERIENCE_STATE_CHARS} characters`,
          });
        }
        pending.push({
          index,
          messageId: row.messageId,
          swipeIndex: row.swipeIndex,
          state: serialized,
          schemaVersion: row.schemaVersion,
          committed: row.committed,
        });
      }

      // Resolve every anchor against THIS chat's messages before writing anything (see the
      // cascade note above the schema). Read outside the write lock deliberately: the lock
      // orders experience-state writes and never covers message creation, so holding it here
      // would buy nothing and only lengthen the critical section.
      const chatMessageIds = new Set<string>(
        pending.length > 0 ? (await chats.listMessages(req.params.chatId)).map((message) => message.id) : [],
      );
      const resolved = pending.map((row) => ({
        ...row,
        messageId: resolveImportAnchor(row.messageId, chatMessageIds),
      }));

      // Two rows at the same anchor would COLLAPSE: create() replaces any prior row of this
      // gameType at the same (message, swipe), so the later one silently overwrites the
      // earlier and the batch stores fewer saves than it was handed. Refuse the whole batch —
      // the same posture every other bound on this route takes — rather than pick a winner.
      const anchorFirstSeen = new Map<string, number>();
      for (const row of resolved) {
        const key = JSON.stringify([row.messageId, row.swipeIndex]);
        const first = anchorFirstSeen.get(key);
        if (first !== undefined) {
          return reply.code(422).send({
            error:
              `rows[${row.index}] and rows[${first}] resolve to the same anchor ` +
              `(messageId ${JSON.stringify(row.messageId)}, swipeIndex ${row.swipeIndex}); ` +
              `every row must have a distinct (messageId, swipeIndex) pair`,
          });
        }
        anchorFirstSeen.set(key, row.index);
      }

      return withExperienceStateWriteLock(req.params.chatId, async () => {
        const storage = createGameEngineStateStorage(app.db);
        // Recency comes from array ORDER, not from the exported createdAt. Honoring a
        // caller-supplied timestamp would let a far-future stamp permanently shadow every
        // later save and skew deleteAfter/getLatestAtOrBefore, so the batch is re-stamped
        // here, FORWARD from a base strictly past everything already in the namespace.
        // Stamping backwards from the base instead would push the batch's earliest rows
        // BEHIND a pre-existing recent row, and the post-write prune below — which keeps the
        // newest anchors — would then delete the import's own oldest saves.
        // Only pre-existing rows at anchors this batch does NOT touch can count as
        // "pruned": replacing the row at an incoming anchor is the intended write
        // (create() is delete-then-insert per anchor), not a cap eviction, so a
        // same-chat re-import must report pruned: 0. Key form matches anchorFirstSeen.
        const incomingAnchors = new Set(resolved.map((row) => JSON.stringify([row.messageId, row.swipeIndex])));
        const evictionCandidateIds = new Set(
          (await storage.listForChat(req.params.chatId, gameType))
            .filter((row) => !incomingAnchors.has(JSON.stringify([row.messageId, row.swipeIndex])))
            .map((row) => row.id),
        );
        const base = experienceStateStampBase(await storage.getLatest(req.params.chatId, gameType));
        const writtenIds = new Set<string>();
        for (const [index, row] of resolved.entries()) {
          writtenIds.add(
            await storage.create({
              chatId: req.params.chatId,
              messageId: row.messageId,
              swipeIndex: row.swipeIndex,
              gameType,
              schemaVersion: row.schemaVersion,
              state: row.state,
              committed: row.committed,
              // #5406: an import is an experience-store write like any other, so each row is
              // allocated a fresh ordinal here (in array order, inside this lock — strictly
              // increasing alongside the createdAt stamps). Leaving these null would make a
              // freshly imported campaign LOSE the boot comparison to the destination chat's
              // stale metadata mirror, resurrecting the pre-import world — the exact clobber
              // the ordinal exists to prevent. The exported writeOrdinal (a foreign chat's
              // counter space) is deliberately never honored, same as the exported createdAt.
              writeOrdinal: await chats.allocateWriteOrdinal(req.params.chatId),
              createdAt: new Date(base + index).toISOString(),
            }),
          );
        }
        // Same bound the PUT enforces: an import merged onto a live campaign can push the
        // namespace past the anchor cap.
        await storage.pruneToNewestAnchors(req.params.chatId, gameType, EXPERIENCE_STATE_KEEP_ANCHORS);
        // Report survivors, not intentions: the prune runs after the writes, so a response
        // counting what was handed to create() could name rows that no longer exist. Re-read
        // the namespace and count this call's own ids.
        const surviving = await storage.listForChat(req.params.chatId, gameType);
        const retained = surviving.reduce((count, row) => count + (writtenIds.has(row.id) ? 1 : 0), 0);
        // Pre-existing rows the merge evicted through the anchor cap. Named in the
        // response because an import onto a full campaign can evict ALL of them, and
        // a success payload that stays silent about that is a lie of omission.
        const survivingCandidates = surviving.reduce(
          (count, row) => count + (evictionCandidateIds.has(row.id) ? 1 : 0),
          0,
        );
        const pruned = evictionCandidateIds.size - survivingCandidates;
        logger.info(
          "Imported %d experience-state row(s) (%d retained, %d pre-existing pruned, %d skipped) for chat %s (%s)",
          writtenIds.size,
          retained,
          pruned,
          skipped,
          req.params.chatId,
          gameType,
        );
        return { ok: true, imported: writtenIds.size, retained, pruned, skipped };
      });
    },
  );

  app.post<{ Params: { chatId: string } }>(
    "/:chatId/experience-generation",
    // Entry IDs can outgrow 64 KiB before their selected content reaches the model context limit.
    { bodyLimit: 1024 * 1024 },
    async (req, reply) => {
      const input = gameRouteExperienceGenerationSchema.parse(req.body ?? {});
      const chats = createChatsStorage(app.db);
      const connections = createConnectionsStorage(app.db);
      const chat = await chats.getById(req.params.chatId);
      if (!chat) return reply.code(404).send({ error: "Chat not found" });
      const gameType = resolveExperienceStateGameType(chat);
      if (!gameType) {
        return reply.code(409).send({
          error: "This chat has no game-surface Experience, so it cannot run experience generation",
        });
      }

      const meta = parseMeta(chat.metadata);
      const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
        connections,
        input.connectionId,
        chat,
      );
      const gameGenerationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);
      const modelAccessPolicy = resolveGameModelAccessPolicy({
        provider: conn.provider,
        model: conn.model,
        maxContext: conn.maxContext,
        parameters: gameGenerationParameters,
      });
      const provider = await createGameMainProvider(connections, conn, baseUrl);

      // Player-selected lorebook entries
      // Default-off. Absent or empty runs nothing at all — no storage read, no
      // macro context, no append — so the messages below stay the ones this
      // route has always sent and every existing package is unaffected.
      //
      // Non-empty resolves the player's own per-entry picks through the same
      // machinery /setup's opening-scene block uses (:6691), because a
      // package-side re-assembly would silently disagree with the Engine's own
      // lore in the same chat. The package selects; the server assembles.
      // Entries are named by id and the storage layer still refuses a disabled
      // entry, a disabled book and an effectively-disabled folder, so a picker
      // cannot smuggle anything past the safeguards.
      //
      // This same flag decides whether the reply carries the lorebook key; the
      // protocol note at the return site is the whole of that contract.
      const lorebookSelectionRequested = (input.lorebookEntryIds?.length ?? 0) > 0;
      let lorebookContext: string | undefined;
      let lorebookSkippedEntries: LorebookScanResult["budgetSkippedEntries"] = [];
      let lorebookIncludedEntries = 0;
      if (lorebookSelectionRequested) {
        const characters = createCharactersStorage(app.db);
        const experienceSetupConfig = (meta.gameSetupConfig as GameSetupConfig | null) ?? null;
        const lorePersonaId = chat.personaId || experienceSetupConfig?.personaId || null;
        const lorePersona = lorePersonaId
          ? await characters
              .getPersona(lorePersonaId, req.params.chatId)
              .then((row) => (row ? readPersonaFields(row) : null))
          : null;
        const lorePersonaFields = {
          example: lorePersona?.mesExample ?? "",
          description: lorePersona?.description ?? "",
          personality: lorePersona?.personality ?? "",
          backstory: lorePersona?.backstory ?? "",
          appearance: lorePersona?.appearance ?? "",
          publicFace: lorePersona?.publicFace ?? "",
          scenario: lorePersona?.scenario ?? "",
        };
        const loreChatCharacterIds = parseChatCharacterIds(chat.characterIds);
        const loreCharacterIds = experienceSetupConfig
          ? getStoredPartyCharacterIds(meta, experienceSetupConfig, loreChatCharacterIds)
          : loreChatCharacterIds;
        const lorePromptMacroContext = await buildPromptMacroContext({
          db: app.db,
          characterIds: loreCharacterIds,
          personaName: lorePersona?.name ?? "User",
          personaDescription: lorePersonaFields.description,
          personaFields: lorePersonaFields,
          variables: {},
          chatId: req.params.chatId,
          lastGenerationType: "game_setup",
          idleDuration: "0 seconds",
        });
        let loreMacroLimitExceeded = false;
        const resolveLoreMacrosForFinal = (value: string, lorebookEntryCounts?: Readonly<Record<string, number>>) => {
          setLorebookEntryCounts(lorePromptMacroContext, lorebookEntryCounts);
          const macroBudget = { expansions: 0, exceeded: false };
          // Allow expansions that can fit the configured window, while retaining
          // bounded allocation and the resolver's recursion/count safeguards.
          const resolved = resolveMacrosWithVariableSnapshot(value, lorePromptMacroContext, {
            maxMacroOutputLength: Math.max(value.length, (modelAccessPolicy.effectiveMaxContext ?? 50_000) * 4),
            macroBudget,
          });
          loreMacroLimitExceeded ||= macroBudget.exceeded;
          return resolved;
        };
        const loreScopeExclusions = resolveLorebookScopeExclusions("game", meta);
        const lorebookResult = await processLorebooks(app.db, [], null, {
          chatId: req.params.chatId,
          characterIds: loreCharacterIds,
          personaId: lorePersonaId,
          excludedLorebookIds: loreScopeExclusions.excludedLorebookIds,
          excludedSourceAgentIds: loreScopeExclusions.excludedSourceAgentIds,
          entryStateOverrides: (meta.entryStateOverrides ?? meta.lorebookEntryStateOverrides) as
            Record<string, { ephemeral?: number | null; enabled?: boolean }> | undefined,
          forcedEntryIds: input.lorebookEntryIds,
          // The selection is exact. Without this the ordinary scope-based scan runs
          // beside it and every global book — plus anything bound to the party, the
          // persona or the chat — joins in, constants first, with no messages needed
          // to activate them. That is right for a chat turn and wrong here: the
          // player ticked a list, the readout reconciles against that list, and
          // unpicked content would also spend the budget the list needs.
          forcedEntriesOnly: true,
          // ScanOptions defaults these to ["chat"], which would silently refuse
          // an entry its author filtered to game_setup — the player would tick a
          // settlement and never learn why the world had not heard of it.
          generationTriggers: ["game_setup", "game"],
          // A ticked entry is a selection, not a dice roll: probability: 25 would
          // otherwise drop it three times in four, silently and unreproducibly.
          // Every other gate still bites, including enabled and the filters.
          ignoreForcedEntryProbability: true,
          resolveContent: resolveLoreMacrosForFinal,
        });
        if (loreMacroLimitExceeded) {
          return reply.code(422).send({
            code: "context_limit",
            truncated: false,
            error:
              "A selected lorebook entry exceeds the macro expansion limit for this world-generation request. Choose a larger-context connection or shorten its macros; no partial lore was sent.",
          });
        }
        const combinedLore = [
          lorebookResult.worldInfoBefore,
          ...lorebookResult.depthEntries.map((entry) => entry.content),
          lorebookResult.worldInfoAfter,
          ...Object.values(lorebookResult.outlets),
        ]
          .map((part) => part.trim())
          .filter(Boolean)
          .join("\n\n");
        lorebookSkippedEntries = lorebookResult.budgetSkippedEntries;
        lorebookIncludedEntries = lorebookResult.totalEntries;
        if (combinedLore) {
          lorebookContext = combinedLore;
          logger.info(
            "[game/experience-generation] Injecting %d selected lorebook entries (%d skipped by budget)",
            lorebookResult.totalEntries,
            lorebookSkippedEntries.length,
          );
        } else {
          // An answered selection that kept nothing is a real outcome the reply now
          // reports as includedEntries: 0, so it gets a line of its own rather than
          // reading as "the lore block never ran" in the log.
          logger.info(
            "[game/experience-generation] Selection of %d lorebook entries produced no content (%d reported by budget)",
            input.lorebookEntryIds?.length ?? 0,
            lorebookSkippedEntries.length,
          );
        }
      }

      const baseMessages: ChatMessage[] = [
        {
          role: "system",
          // The system slot, never userContent: the lore must not compete with the
          // player's own preferences against that field's separate 8,000 cap. The
          // append happens AFTER gameRouteExperienceGenerationSchema.parse because only the
          // server can resolve macros, so the lore never passes the 16,000-char
          // `instructions` cap — the completed prompt is checked against model context.
          content: lorebookContext
            ? `${input.instructions}\n\n## Lorebook entries selected for this world\n\n${lorebookContext}`
            : input.instructions,
        },
        {
          role: "user",
          content:
            `${input.userContent}\n\nREMEMBER: Output ONLY the requested JSON object — no prose, no markdown fences.`.trim(),
        },
      ];

      // Fast-fail when the chat's generation lock is held (a storyboard or
      // asset run can hold it for many minutes): parking here would consume a
      // five-minute socket per request and then surface as an opaque 500. The
      // has() check races the acquire by a tick at worst; the park it leaves
      // behind is then bounded by the other caller's own watchdog.
      if (gameAssetGenerationLocks.has(req.params.chatId)) {
        reply.header("Retry-After", "15");
        return reply.code(409).send({
          error: "This chat already has a generation in flight. Try again shortly.",
          code: "chat_busy",
        });
      }
      const signal = createResponseAbortSignal(reply, getChatGenerationTimeoutMs(), "Experience generation");
      const release = await acquireGameAssetGenerationLock(req.params.chatId, signal);
      try {
        const options = gameGenOptions(
          conn.model ?? "",
          { stream: false, maxTokens: 2048, signal },
          gameGenerationParameters,
          conn.provider,
        );
        options.maxTokens = clampGenerationMaxOutputTokens({
          provider: conn.provider,
          model: conn.model ?? "",
          maxTokens: options.maxTokens!,
          maxTokensOverride:
            input.maxTokens != null && conn.maxTokensOverride != null
              ? Math.min(input.maxTokens, conn.maxTokensOverride)
              : (input.maxTokens ?? conn.maxTokensOverride ?? null),
        });
        const maxTokens = options.maxTokens;
        // Set AFTER gameGenOptions (its suppressModelParameters branch drops
        // unknown overrides). Providers under that policy may STILL drop
        // response_format at their own layer — for them the prompt + tolerant
        // parser are the contract, which is also true of Anthropic and the
        // local sidecar by design. The FLAT json_schema form is the universal
        // donor shape: the OpenAI chat-completions normalizer re-nests it, the
        // Responses path consumes it as-is, and Google reads `.schema` first.
        options.responseFormat = input.schema
          ? { type: "json_schema", name: input.schemaName, schema: input.schema, strict: input.strictSchema }
          : { type: "json_object" };

        const debugLogsEnabled = input.debugMode || isDebugAgentsEnabled() || logger.isLevelEnabled("debug");
        const debugLog = (message: string, ...args: unknown[]) => {
          logDebugOverride(input.debugMode || isDebugAgentsEnabled(), message, ...args);
        };
        if (debugLogsEnabled) {
          debugLog(
            "[debug/game/experience-generation] chatId=%s model=%s gameType=%s maxTokens=%d strict=%s responseFormat=%s",
            req.params.chatId,
            conn.model ?? "",
            gameType,
            maxTokens,
            input.strictSchema,
            JSON.stringify(options.responseFormat),
          );
        }

        // Worst case THREE upstream calls per request: attempt 1 buffered, an
        // empty-buffered streamed rescue (attempt 1 only), and one repair
        // round-trip. The rate-limit class is sized with that fan-out in mind.
        const runAttempt = async (attemptMessages: ChatMessage[], allowStreamedRescue: boolean) => {
          if (debugLogsEnabled) {
            for (const message of attemptMessages) {
              debugLog("[debug/game/experience-generation] %s message:\n%s", message.role, message.content);
            }
          }
          const result = await runGameChatComplete(provider, attemptMessages, options, "Experience generation");
          let extraction = extractLeadingThinkingBlocks(
            result.content || "",
            gameGenerationParameters?.customThinkingTags,
          );
          let raw = extraction.content;
          let finishReason: string | null = result.finishReason ?? null;
          if (!raw.trim() && allowStreamedRescue) {
            // Some provider/model combos return empty content on the buffered
            // path (scene-wrap precedent). The streamed collection has no
            // reliable finish reason — the discarded buffered one must not be
            // allowed to condemn a complete streamed reply as truncated.
            logger.warn("[game/experience-generation] Empty buffered response, retrying with streamed collection");
            const streamed = await runGameChatStream(
              provider,
              attemptMessages,
              options,
              "Experience generation streamed retry",
            );
            extraction = extractLeadingThinkingBlocks(streamed, gameGenerationParameters?.customThinkingTags);
            raw = extraction.content;
            finishReason = null;
          }
          if (debugLogsEnabled) {
            debugLog(
              "[debug/game/experience-generation] raw response (%d chars, finishReason=%s):\n%s",
              raw.length,
              finishReason ?? "null",
              raw,
            );
          }
          return { raw, finishReason };
        };

        // Honor deliberately small package/connection caps; reject only context-induced collapse.
        const minimumOutputTokens = Math.min(EXPERIENCE_GENERATION_MIN_OUTPUT_TOKENS, maxTokens);
        let attemptMessages = baseMessages;
        let lastRaw = "";
        let lastFinishReason: string | null = null;
        for (let attempt = 1; attempt <= 2; attempt++) {
          const fit = fitMessagesToModelAccessContext({
            messages: attemptMessages,
            policy: modelAccessPolicy,
            maxTokens: options.maxTokens,
            responseFormat: options.responseFormat,
          });
          // This one-shot prompt has no disposable history. Dropping its system
          // tail would silently discard lore the player explicitly selected.
          const availableOutputTokens: number = fit.maxTokens ?? options.maxTokens ?? maxTokens;
          if (fit.trimmed || availableOutputTokens < minimumOutputTokens) {
            return reply.code(422).send({
              code: "context_limit",
              truncated: false,
              error:
                availableOutputTokens < minimumOutputTokens
                  ? `The world-generation selection leaves only ${availableOutputTokens} tokens for the answer; at least ${minimumOutputTokens} are needed. Choose a larger-context connection, fewer lore entries, or shorter instructions.`
                  : lorebookSelectionRequested
                    ? "The selected lorebook entries and world-generation instructions exceed this connection's context window. Choose a larger-context connection, fewer lore entries, or shorter instructions."
                    : "The world-generation instructions exceed this connection's context window. Choose a larger-context connection or shorten the instructions.",
              estimatedInputTokens: fit.estimatedTokensBefore,
              inputBudget: fit.inputBudget,
              availableOutputTokens,
              minimumOutputTokens,
            });
          }
          options.maxTokens = availableOutputTokens;
          debugLog(
            "[debug/game/experience-generation] attempt=%d fittedMaxTokens=%d inputTokens=%d",
            attempt,
            availableOutputTokens,
            fit.estimatedTokensBefore,
          );
          let raw: string;
          let finishReason: string | null;
          try {
            ({ raw, finishReason } = await runAttempt(attemptMessages, attempt === 1));
          } catch (error) {
            // A provider rejection (strict-schema refusal, 4xx, network) is a
            // degradation case for the package, not a server fault — but a
            // client abort/timeout stays a plain error.
            if (signal.aborted) throw error;
            const message = error instanceof Error ? error.message : String(error);
            logger.warn(error, "[game/experience-generation] Provider call failed: %s", message);
            return reply.code(422).send({
              error: `The model provider rejected the request: ${message}`,
              code: "provider_error",
              truncated: false,
            });
          }
          lastRaw = raw;
          lastFinishReason = finishReason;
          // The authoritative cut signal is checked BEFORE the parse: the
          // tolerant parser happily repairs a cut-off reply by closing its
          // containers, which would hand the package a silently amputated
          // document as ok:true — and there is no host-side semantic validator
          // behind this route to catch that. The heuristic container scan is
          // only consulted when the parse fails, so its rare false positives
          // on unusual-but-complete output cannot 422 a parseable reply.
          if (finishReason === "length") {
            return reply.code(422).send({
              error:
                "The model's JSON was cut off before it finished. Choose a larger-context connection, reduce the selected content, or increase the output limit if the context has room.",
              truncated: true,
              raw: raw.slice(0, 20_000),
              finishReason,
            });
          }
          try {
            const data = parseJSON(raw);
            // PROTOCOL — the lorebook key is a PRESENCE contract, not a content
            // one: it is on every reply to a request that carried a non-empty
            // lorebookEntryIds, and off every reply to one that did not. Key
            // present means THIS ENGINE ANSWERED THE SELECTION. Key absent means
            // this Engine predates the feature, and means nothing else.
            //
            // A selection where nothing survived therefore answers
            // { includedEntries: 0, skippedEntries: [...] } instead of going quiet.
            // Emitting only when something survived made those two cases the same
            // bytes on the wire, and the package half reads that shape as "every id
            // was refused" — a console warning plus a line stored with the seal
            // forever, on an Engine that had simply never been asked.
            //
            // skippedEntries is whatever skip records the gates happened to
            // produce, and is NOT a census of the refusals: it is the Engine's own
            // budget diagnostic (which is why a package reads it rather than
            // computing a second count that would disagree), and every gate that
            // runs BEFORE the budget leaves no record behind — a disabled entry, a
            // book storage refuses, an id that no longer exists. Those are visible
            // only as absence from includedEntries. includedEntries is the number
            // that always holds, and included + skipped is the whole selection only
            // when the budget was the only thing that bound.
            return lorebookSelectionRequested
              ? {
                  ok: true,
                  data,
                  lorebook: {
                    includedEntries: lorebookIncludedEntries,
                    skippedEntries: lorebookSkippedEntries.map((entry) => ({
                      id: entry.id,
                      name: entry.name,
                      lorebookName: entry.lorebookName,
                      estimatedTokens: entry.estimatedTokens,
                      blockedBy: entry.blockedBy,
                    })),
                  },
                }
              : { ok: true, data };
          } catch {
            if (isLikelyTruncatedJsonResponse(raw, finishReason ?? undefined)) {
              return reply.code(422).send({
                error:
                  "The model's JSON was cut off before it finished. Choose a larger-context connection, reduce the selected content, or increase the output limit if the context has room.",
                truncated: true,
                raw: raw.slice(0, 20_000),
                finishReason,
              });
            }
            if (attempt === 1) {
              // Repair round-trip: showing the model its own bad output plus a
              // correction converges far better than a blind re-run.
              attemptMessages = [
                ...baseMessages,
                { role: "assistant", content: raw.slice(0, 4_000) },
                {
                  role: "user",
                  content:
                    "That response was not the requested JSON. Reply again with ONLY the corrected JSON object — no prose, no fences.",
                },
              ];
            }
          }
        }
        // The package degrades to its own defaults; hand it the raw text so it
        // can log or salvage, never a hand-repair dialog (this is not a wizard).
        return reply.code(422).send({
          error: "The model did not return parseable JSON",
          truncated: false,
          raw: lastRaw.slice(0, 20_000),
          finishReason: lastFinishReason,
        });
      } finally {
        release();
      }
    },
  );

  const { saveWidgets, editGameData } = createGameHandEdits(app.db);

  // PUT /game/:chatId/widgets
  app.put<{ Params: { chatId: string } }>("/:chatId/widgets", async (req, reply) => {
    const { widgets: rawWidgets, expected } = gameRouteWidgetsBodySchema.parse(req.body);
    const checksBaseline = "expected" in ((req.body ?? {}) as object);
    return sendGameServiceResult(
      reply,
      await saveWidgets(req.params.chatId, { widgets: rawWidgets, expected }, checksBaseline),
    );
  });

  // PATCH /game/:chatId/data
  app.patch<{ Params: { chatId: string } }>("/:chatId/data", async (req, reply) => {
    const parsed = gameDataEditRequestSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "Invalid game data edit", issues: [] });
    const { edits } = parsed.data;
    if (new Set(edits.map((edit) => edit.key)).size !== edits.length) {
      return reply.status(400).send({ error: "Each key may be edited once per save", issues: [] });
    }
    return sendGameServiceResult(reply, await editGameData(req.params.chatId, edits));
  });

  // POST /game/party-turn

  app.post("/party-turn", async (req, reply) => {
    const input = gameRoutePartyTurnSchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    const connections = createConnectionsStorage(app.db);
    const chars = createCharactersStorage(app.db);

    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const setupConfig = meta.gameSetupConfig as GameSetupConfig | null;
    if (!setupConfig) throw new Error("No game setup config found");

    const gameActiveState = (meta.gameActiveState as string) || "exploration";
    let chatCharacterIds: string[] = [];
    try {
      chatCharacterIds =
        typeof chat.characterIds === "string"
          ? ((JSON.parse(chat.characterIds) as string[]) ?? [])
          : ((chat.characterIds as string[]) ?? []);
    } catch {
      chatCharacterIds = [];
    }
    const partyCharIds = getStoredPartyCharacterIds(meta, setupConfig, chatCharacterIds);

    // Resolve connection: explicit override → GM connection
    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
      connections,
      input.connectionId,
      chat,
    );
    const gameGenerationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);

    // Build party character cards
    const partyCards: Array<{ name: string; card: string }> = [];
    const partyIdNamePairs: Array<{ id: string; name: string }> = [];
    const gameNpcs = (meta.gameNpcs as GameNpc[]) ?? [];
    const gameCharCards = (meta.gameCharacterCards as Array<Record<string, unknown>>) ?? [];
    const gameCardByName = new Map<string, Record<string, unknown>>();
    for (const gc of gameCharCards) {
      if (typeof gc.name === "string" && gc.name.trim()) {
        gameCardByName.set(normalizeCharacterLookupName(gc.name), gc);
      }
    }
    for (const charId of partyCharIds) {
      try {
        const charRow = await chars.getById(charId, input.chatId);
        if (!charRow) continue;
        const charData = typeof charRow.data === "string" ? JSON.parse(charRow.data) : charRow.data;
        const description = typeof charData.description === "string" ? charData.description : "";
        const card = [
          `Name: ${charData.name}`,
          description ? `Description: ${description}` : null,
          charData.personality ? `Personality: ${charData.personality}` : null,
          charData.extensions?.backstory || charData.backstory
            ? `Backstory: ${charData.extensions?.backstory || charData.backstory}`
            : null,
          charData.extensions?.appearance || charData.appearance
            ? `Appearance: ${charData.extensions?.appearance || charData.appearance}`
            : null,
        ];

        const gameCard = gameCardByName.get(normalizeCharacterLookupName(String(charData.name || "")));
        if (gameCard) {
          if (typeof gameCard.class === "string" && gameCard.class.trim()) {
            card.push(`Class: ${gameCard.class}`);
          }
          if (Array.isArray(gameCard.abilities) && gameCard.abilities.length > 0) {
            card.push(`Abilities: ${gameCard.abilities.join(", ")}`);
          }
          if (Array.isArray(gameCard.strengths) && gameCard.strengths.length > 0) {
            card.push(`Strengths: ${gameCard.strengths.join(", ")}`);
          }
          if (Array.isArray(gameCard.weaknesses) && gameCard.weaknesses.length > 0) {
            card.push(`Weaknesses: ${gameCard.weaknesses.join(", ")}`);
          }
          const extra = gameCard.extra as Record<string, unknown> | undefined;
          if (extra) {
            for (const [key, value] of Object.entries(extra)) {
              if (value === null || value === undefined || value === "") continue;
              card.push(`${key}: ${String(value)}`);
            }
          }
        }

        const resolvedCard = card.filter(Boolean).join("\n");
        partyCards.push({ name: charData.name, card: resolvedCard });
        partyIdNamePairs.push({ id: charId, name: charData.name });
      } catch {
        /* skip unresolvable characters */
      }
    }

    for (const npcId of partyCharIds) {
      if (!isPartyNpcId(npcId)) continue;
      const npc = gameNpcs.find((candidate) => buildPartyNpcId(candidate.name) === npcId);
      if (!npc) continue;
      const card = [
        `Name: ${npc.name}`,
        "Source: Tracked NPC companion, not a character-library card",
        npc.description ? `Description: ${npc.description}` : null,
        npc.location ? `Last Known Location: ${npc.location}` : null,
        npc.notes?.length ? `Notes: ${npc.notes.join("; ")}` : null,
      ];

      const gameCard = gameCardByName.get(normalizeCharacterLookupName(npc.name));
      if (gameCard) {
        if (typeof gameCard.class === "string" && gameCard.class.trim()) {
          card.push(`Class: ${gameCard.class}`);
        }
        if (Array.isArray(gameCard.abilities) && gameCard.abilities.length > 0) {
          card.push(`Abilities: ${gameCard.abilities.join(", ")}`);
        }
        if (Array.isArray(gameCard.strengths) && gameCard.strengths.length > 0) {
          card.push(`Strengths: ${gameCard.strengths.join(", ")}`);
        }
        if (Array.isArray(gameCard.weaknesses) && gameCard.weaknesses.length > 0) {
          card.push(`Weaknesses: ${gameCard.weaknesses.join(", ")}`);
        }
        const extra = gameCard.extra as Record<string, unknown> | undefined;
        if (extra) {
          for (const [key, value] of Object.entries(extra)) {
            if (value === null || value === undefined || value === "") continue;
            card.push(`${key}: ${String(value)}`);
          }
        }
      }

      partyCards.push({ name: npc.name, card: card.filter(Boolean).join("\n") });
      partyIdNamePairs.push({ id: npcId, name: npc.name });
    }

    if (partyCards.length === 0) {
      return { raw: "" };
    }

    // Resolve player name
    let playerName = "Player";
    if (setupConfig.personaId) {
      try {
        const persona = (await chars.getPersona(setupConfig.personaId, input.chatId))?.data;
        if (persona) {
          playerName = persona.name || "Player";
        }
      } catch {
        /* ignore */
      }
    }
    let systemPrompt = buildPartySystemPrompt({
      ttsEmotionIndicatorsEnabled: gameTtsEmotionIndicatorsEnabled(
        await createAppSettingsStorage(app.db).get(TTS_SETTINGS_KEY),
      ),
      partyCards,
      playerName,
      gameActiveState,
      partyArcs: (meta.gamePartyArcs as PartyArc[]) || undefined,
      characterSprites: listPartySprites(partyIdNamePairs),
    });

    // Build user prompt with context
    const userPrompt = [
      `<gm_narration>`,
      input.narration,
      `</gm_narration>`,
      input.playerAction ? `\n<player_action>\n${input.playerAction}\n</player_action>` : "",
      `\nNow write the party's reactions using the [Name] [type] [expression]: format.`,
    ]
      .filter(Boolean)
      .join("\n");

    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];

    const provider = await createGameMainProvider(connections, conn, baseUrl);
    const partyTurnAbortSignal = createResponseAbortSignal(reply, getChatGenerationTimeoutMs(), "Game party turn");
    const result = await runGameChatComplete(
      provider,
      messages,
      gameGenOptions(
        conn.model ?? "",
        {
          maxTokens: 8192,
          signal: partyTurnAbortSignal,
        },
        gameGenerationParameters,
        conn.provider,
      ),
      "Game party turn",
    );
    const partyTurnExtraction = extractLeadingThinkingBlocks(
      result.content || "",
      gameGenerationParameters?.customThinkingTags,
    );
    const raw = partyTurnExtraction.content;
    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    if (partyTurnExtraction.thinking) {
      debugLog(
        "[game/party-turn] Thinking tokens (%d chars):\n%s",
        partyTurnExtraction.thinking.length,
        partyTurnExtraction.thinking,
      );
    }
    if (debugLogsEnabled) {
      debugLog("[party-turn/raw] chatId=%s model=%s chars=%d\n%s", input.chatId, conn.model ?? "", raw.length, raw);
    }

    // Extract and apply reputation tags from party response
    const repActions = readReputationTags(raw).map((tag) => ({ npcId: tag.id ?? tag.npcName, action: tag.action }));
    if (repActions.length > 0) {
      try {
        const currentNpcs = (meta.gameNpcs as GameNpc[]) ?? [];
        const { npcs: updatedNpcs } = processReputationActions(currentNpcs, repActions);
        // Re-read metadata to avoid clobbering concurrent scene asset updates
        const freshChat = await chats.getById(input.chatId);
        const freshMeta = freshChat ? parseMeta(freshChat.metadata) : meta;
        await chats.updateMetadata(input.chatId, { ...freshMeta, gameNpcs: updatedNpcs });
        logger.info(`[party-turn] Applied ${repActions.length} reputation change(s)`);
      } catch (err) {
        logger.warn(err, "[party-turn] Failed to apply reputation");
      }
    }

    // Strip reputation tags from the displayed content
    const cleanRaw = stripReputationTags(raw).trim();

    // Save party response as a message in the game chat
    const partyMsg = await chats.createMessage({
      chatId: input.chatId,
      role: "assistant",
      characterId: null,
      content: `[party-turn]\n${cleanRaw}`,
    });
    if (partyMsg?.id && partyTurnExtraction.thinking) {
      await chats.updateMessageExtra(partyMsg.id, { thinking: partyTurnExtraction.thinking });
    }
    mirrorGameMessageToDiscord(meta, cleanRaw, "Party");

    return { raw: cleanRaw };
  });

  const { findSceneMusic, playSceneMusic } = createGameSceneMusic(app.db);

  // POST /game/spotify/candidates
  app.post("/spotify/candidates", async (req, reply) =>
    sendGameServiceResult(reply, await findSceneMusic(gameRouteSpotifyCandidatesSchema.parse(req.body))),
  );

  // POST /game/spotify/play
  app.post("/spotify/play", async (req, reply) =>
    sendGameServiceResult(reply, await playSceneMusic(gameRouteSpotifyPlaySchema.parse(req.body))),
  );

  // POST /game/scene-wrap

  app.post("/scene-wrap", async (req, reply) => {
    const input = gameRouteSceneWrapSchema.parse(req.body);
    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    const chats = createChatsStorage(app.db);
    const connections = createConnectionsStorage(app.db);
    const agents = createAgentsStorage(app.db);

    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const sceneConnId = (meta.gameSceneConnectionId as string) || null;
    const requestedSceneConnId = input.connectionId ?? sceneConnId;
    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
      connections,
      requestedSceneConnId,
      chat,
    );
    const gameGenerationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters, {
      includeChatParameters: inheritsChatGenerationParameters({
        requestedConnectionId: requestedSceneConnId,
        resolvedConnectionId: conn.id,
        chatConnectionId: chat.connectionId,
      }),
    });
    const enableGen = !!meta.enableSpriteGeneration;
    const enableAutoGen = enableGen && meta.gameImageAutoGenerationEnabled !== false;
    const storyboardBackgroundVisualEnabled = meta.gameStoryboardViewerDisplayMode === "background";
    const enableAutoBackgroundGen = enableAutoGen && !storyboardBackgroundVisualEnabled;
    const imgConnId = await resolveGameImageConnectionId(meta, agents);
    const setupCfgForScene = meta.gameSetupConfig as Record<string, unknown> | null;
    const artStyleForScene = resolveGameSetupArtStylePrompt(setupCfgForScene);
    const latestSceneState = await createGameStateStorage(app.db)
      .getLatest(input.chatId)
      .catch(() => null);
    const imagePromptInstructions =
      typeof meta.gameImagePromptInstructions === "string"
        ? compactImagePromptInstructions(meta.gameImagePromptInstructions)
        : "";

    // Compute approximate turn number: count user messages + 1 (current turn)
    const allMsgs = await chats.listMessages(input.chatId);
    const approxTurnNumber = Math.max(1, allMsgs.filter((m) => m.role === "user").length + 1);
    const sessionNumber = currentGameSessionNumber(meta);
    const sceneCtx = {
      ...(input.context as unknown as SceneAnalyzerContext),
      turnNumber: approxTurnNumber,
      canGenerateBackgrounds: enableAutoBackgroundGen && !!imgConnId,
      canGenerateIllustrations:
        enableAutoGen && !!imgConnId && isIllustrationAllowed(meta, approxTurnNumber, sessionNumber),
      artStylePrompt: artStyleForScene || null,
      imagePromptInstructions: imagePromptInstructions || null,
      currentLocation: input.context.currentLocation ?? latestSceneState?.location ?? null,
      genre: input.context.genre ?? ((setupCfgForScene?.genre as string | undefined) || null),
      setting: input.context.setting ?? ((setupCfgForScene?.setting as string | undefined) || null),
      worldOverview: input.context.worldOverview ?? ((meta.gameWorldOverview as string | undefined) || null),
    };

    const systemPrompt = buildSceneAnalyzerSystemPrompt(sceneCtx);
    const userPrompt = buildSceneAnalyzerUserPrompt(input.narration, input.playerAction, sceneCtx);

    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ];

    if (debugLogsEnabled) {
      debugLog(
        "[debug/game/scene-analysis:connection] request chatId=%s model=%s narrationChars=%d playerActionChars=%d state=%s bgOptions=%d sfxOptions=%d widgets=%d npcs=%d streaming=%s generateBackgrounds=%s generateIllustration=%s",
        input.chatId,
        conn.model ?? "",
        input.narration.length,
        input.playerAction?.length ?? 0,
        input.context.currentState,
        input.context.availableBackgrounds.length,
        input.context.availableSfx.length,
        input.context.activeWidgets.length,
        input.context.trackedNpcs.length,
        input.streaming,
        !!sceneCtx.canGenerateBackgrounds,
        !!sceneCtx.canGenerateIllustrations,
      );
      debugLog("[debug/game/scene-analysis:connection] system prompt:\n%s", systemPrompt);
      debugLog("[debug/game/scene-analysis:connection] user prompt:\n%s", userPrompt);
    }

    const provider = await createGameMainProvider(connections, conn, baseUrl);
    logger.debug(
      "[game/scene-wrap] chatId=%s, model=%s, narration=%d chars, streaming=%s",
      input.chatId,
      conn.model,
      input.narration.length,
      input.streaming,
    );
    // Scene-wrap returns a single JSON payload to the caller, so the primary
    // request should stay on the buffered completion path regardless of the
    // UI's live-streaming toggle. Some GPT-5.5/OpenAI-compatible stacks return
    // empty content when `chatComplete()` is asked to stream this JSON route.
    const sceneWrapAbortSignal = createResponseAbortSignal(reply, getChatGenerationTimeoutMs(), "Game scene wrap");
    const sceneWrapOptions = gameGenOptions(
      conn.model ?? "",
      {
        stream: false,
        responseFormat: { type: "json_object" },
        signal: sceneWrapAbortSignal,
      },
      gameGenerationParameters,
      conn.provider,
    );
    const result = await runGameChatComplete(provider, messages, sceneWrapOptions, "Game scene wrap");

    let sceneWrapExtraction = extractLeadingThinkingBlocks(
      result.content || "",
      gameGenerationParameters?.customThinkingTags,
    );
    let raw = sceneWrapExtraction.content;
    // Some provider/model combos can still return empty content on the buffered
    // path. Retry once via streamed collection using the same JSON mode.
    if (!raw.trim()) {
      logger.warn("[game/scene-wrap] Empty buffered response, retrying with streamed JSON collection");
      const streamed = await runGameChatStream(provider, messages, sceneWrapOptions, "Game scene wrap streamed retry");
      sceneWrapExtraction = extractLeadingThinkingBlocks(streamed, gameGenerationParameters?.customThinkingTags);
      raw = sceneWrapExtraction.content;
    }
    if (debugLogsEnabled) {
      debugLog(
        "[debug/game/scene-analysis:connection] raw response chatId=%s model=%s chars=%d\n%s",
        input.chatId,
        conn.model ?? "",
        raw.length,
        raw,
      );
    }
    logger.debug("[game/scene-wrap] Response (%d chars): %s", raw.length, raw);
    if (sceneWrapExtraction.thinking) {
      logger.debug(
        "[game/scene-wrap] Thinking tokens (%d chars):\n%s",
        sceneWrapExtraction.thinking.length,
        sceneWrapExtraction.thinking,
      );
    }

    try {
      const rawParsed = parseJSON(raw);
      logger.debug("[game/scene-wrap] Parsed keys: %s", Object.keys(rawParsed as Record<string, unknown>).join(", "));

      // Post-process: fuzzy-match prose → real tags and normalize direction payloads.
      const ppCtx: PostProcessContext = {
        availableBackgrounds: input.context.availableBackgrounds,
        availableSfx: input.context.availableSfx,
        useSpotifyMusic: input.context.useSpotifyMusic,
        generateSoundEffects: input.context.generateSoundEffects,
        generateMusic: input.context.generateMusic,
        availableSpotifyTracks: input.context.availableSpotifyTracks,
        canGenerateBackgrounds: !!sceneCtx.canGenerateBackgrounds,
        validWidgetIds: new Set(
          input.context.activeWidgets
            .map((widget) =>
              widget && typeof widget === "object" && !Array.isArray(widget) ? (widget as { id?: unknown }).id : null,
            )
            .filter((id): id is string => typeof id === "string" && id.length > 0),
        ),
        characterNames: input.context.characterNames ?? [],
      };
      const parsed = postProcessSceneResult(rawParsed as import("@marinara-engine/shared").SceneAnalysis, ppCtx);

      // Dynamic music & ambient scoring
      // Replace LLM outputs with deterministic rule-based picks.
      // Read available tags from server-side manifest instead of client payload.
      const assetManifest = getAssetManifest();
      const allAssetKeys = Object.keys(assetManifest.assets ?? {});
      const serverMusicTags = allAssetKeys.filter((k) => k.startsWith("music:"));
      const serverAmbientTags = allAssetKeys.filter((k) => k.startsWith("ambient:"));

      if (input.context.useSpotifyMusic) {
        parsed.music = null;
      } else {
        // Scoring runs even with music generation enabled (#5161): generated
        // context tracks are ordinary scoreable library entries now, and the
        // analyzer no longer writes free-text music prompts.
        const scoredMusic = scoreMusic({
          state: (input.context.currentState as GameActiveState) ?? "exploration",
          weather: parsed.weather ?? input.context.currentWeather,
          timeOfDay: parsed.timeOfDay ?? input.context.currentTimeOfDay,
          musicGenre: parsed.musicGenre,
          musicIntensity: parsed.musicIntensity,
          locationSlug: musicAreaSlug(input.context.currentLocation),
          enemyTier: input.context.enemyTier,
          currentMusic: input.context.currentMusic,
          recentMusic: input.context.recentMusic,
          availableMusic: serverMusicTags,
          family: gameArtFamily(meta),
        });
        if (scoredMusic) {
          parsed.music = scoredMusic;
        } else if (parsed.music) {
          parsed.music = null;
        }
      }

      const scoredAmbient = scoreAmbient({
        state: (input.context.currentState as GameActiveState) ?? "exploration",
        weather: parsed.weather ?? input.context.currentWeather,
        timeOfDay: parsed.timeOfDay ?? input.context.currentTimeOfDay,
        locationKind: parsed.locationKind,
        currentAmbient: input.context.currentAmbient ?? null,
        availableAmbient: serverAmbientTags,
        background: parsed.background ?? input.context.currentBackground,
      });
      if (scoredAmbient) {
        parsed.ambient = scoredAmbient;
      } else if (parsed.ambient) {
        parsed.ambient = null;
      }

      if (!sceneCtx.canGenerateIllustrations) {
        (parsed as unknown as Record<string, unknown>).illustration = null;
      }

      // Scene asset preparation
      // When sprite generation is enabled, scene-wrap may resolve cheap local
      // assets such as character-library portraits.
      //
      // Keep image generation out of /scene-wrap. This route is the scene-analysis
      // response path; if an image provider stalls here, the client can hit its
      // scene-analysis timeout even though the analyzer already returned valid JSON.
      // Missing/generated assets are handled by the follow-up /game/generate-assets
      // request, which reports asset failures separately.
      if (!enableGen) {
        logger.debug("[game/scene-wrap] asset-gen skipped: enableSpriteGeneration=false");
      } else if (!enableAutoGen) {
        logger.debug("[game/scene-wrap] automatic visual generation skipped: gameImageAutoGenerationEnabled=false");
      } else if (storyboardBackgroundVisualEnabled) {
        logger.debug("[game/scene-wrap] background generation skipped: storyboard background display mode active");
      } else if (!imgConnId) {
        logger.debug("[game/scene-wrap] asset-gen skipped: no Illustrator image connection configured");
      }

      if (enableAutoGen && imgConnId && parsed && typeof parsed === "object") {
        const sceneResult = parsed as unknown as Record<string, unknown>;

        try {
          const imgConn = await connections.getWithKey(imgConnId);
          if (imgConn) {
            const charAvatarByName = await loadGameAvatarLookup(meta, parseChatCharacterIds(chat.characterIds));

            const illustration = sceneResult.illustration as SceneIllustrationRequest | null | undefined;
            if (illustration && sceneCtx.canGenerateIllustrations) {
              logger.debug("[game/scene-wrap] illustration generation deferred to /game/generate-assets");
            }

            // Background generation
            // Check if the scene analysis picked a bg tag that doesn't exist
            const chosenBg = (sceneResult.background as string) ?? null;
            if (chosenBg && chosenBg !== "black" && chosenBg !== "none") {
              const manifest = getAssetManifest();
              const tagExists =
                !!manifest.assets[chosenBg] ||
                Object.keys(manifest.assets).some(
                  (k) => k.startsWith("backgrounds:") && k.toLowerCase().includes(chosenBg.toLowerCase()),
                );

              if (tagExists) {
                logger.debug(`[game/scene-wrap] bg "${chosenBg}" already in manifest, skipping generation`);
              } else {
                logger.debug(`[game/scene-wrap] bg "${chosenBg}" not in manifest; generation will be deferred`);
              }
            }

            // NPC portrait generation
            // First, try to resolve avatars from the character library (cheap, in-memory).
            // Actual image generation for NPCs missing portraits is deferred to the client's
            // follow-up POST /game/generate-assets so it doesn't block scene-wrap — which
            // would otherwise keep the "Preparing the scene…" spinner waiting (or hit the
            // client-side safety timeout and let the user play before assets are ready).
            const stateStore = createGameStateStorage(app.db);
            const latestState = await stateStore.getLatest(input.chatId);
            const npcs = buildSceneAssetNpcCandidates(
              input.context.trackedNpcs ?? [],
              latestState?.presentCharacters,
              input.context.characterNames ?? [],
              input.narration,
            );
            const libResolvedNpcs: SceneAssetNpcAvatarEntry[] = [];
            for (const npc of npcs) {
              if (!npc.name) continue;
              const libAvatar = findCharAvatarFuzzy(npc.name, charAvatarByName);
              if (libAvatar && !npc.avatarUrl) {
                npc.avatarUrl = libAvatar;
                libResolvedNpcs.push({
                  name: npc.name,
                  description: npc.description,
                  gender: npc.gender,
                  pronouns: npc.pronouns,
                  avatarUrl: libAvatar,
                });
              }
            }

            // Persist any library-resolved avatars to chat metadata (no image gen involved)
            if (libResolvedNpcs.length > 0) {
              const chatsStore = createChatsStorage(app.db);
              const latestChat = await chatsStore.getById(input.chatId);
              if (latestChat) {
                const latestMeta = parseMeta(latestChat.metadata);
                const currentNpcs = (latestMeta.gameNpcs as GameNpc[]) ?? [];
                const nextNpcs = upsertGameNpcAvatarEntries(currentNpcs, libResolvedNpcs);
                if (nextNpcs !== currentNpcs) {
                  await chatsStore.updateMetadata(input.chatId, { ...latestMeta, gameNpcs: nextNpcs });
                }
              }
              (sceneResult as Record<string, unknown>).generatedNpcAvatars = libResolvedNpcs.map(
                ({ name, avatarUrl }) => ({ name, avatarUrl }),
              );
            }

            // Count NPCs that still need a portrait so logs make it clear what
            // the client's follow-up /generate-assets call will (or won't) do.
            const unresolvedNpcCount = npcs.filter((n) => !n.avatarUrl && n.name).length;
            logger.debug(
              `[game/scene-wrap] asset-gen summary: bg=${chosenBg ?? "none"}, npcs(library-resolved)=${libResolvedNpcs.length}, npcs(deferred to /generate-assets)=${unresolvedNpcCount}`,
            );
          }
        } catch (genErr) {
          logger.warn(genErr, "[game/scene-wrap] Asset generation error (non-fatal)");
        }
      }

      // Persist the resolved background to metadata so it survives refresh
      if (parsed.background) {
        try {
          const freshChat = await chats.getById(input.chatId);
          if (freshChat) {
            const freshMeta = parseMeta(freshChat.metadata);
            await chats.updateMetadata(input.chatId, { ...freshMeta, gameSceneBackground: parsed.background });
          }
        } catch {
          /* non-fatal */
        }
      }

      if (debugLogsEnabled) {
        debugLog("[debug/game/scene-analysis:connection] final result:\n%s", debugJson(parsed));
      }

      return { result: parsed };
    } catch (err) {
      // Model output stays out of non-debug lines, and a JSON parse message can quote it, so warn gets
      // only the error type and the length; the error and the text itself are at debug.
      logger.warn(
        { errorType: err instanceof Error ? err.name : typeof err, rawLength: raw.length },
        "[game/scene-wrap] Failed to parse LLM response as JSON",
      );
      logger.debug({ err }, "[game/scene-wrap] Unparsed LLM response: %s", raw.slice(0, 200));
      return { result: null, raw };
    }
  });

  // POST /game/generate-assets

  app.get<{
    Params: { chatId: string };
    Querystring: { messageId?: string; swipeIndex?: string; limit?: string };
  }>("/storyboards/:chatId", async (req, reply) => {
    const { chatId } = req.params;
    const query = gameRouteListStoryboardsQuerySchema.parse(req.query);
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const storyboards = createGameStoryboardsStorage(app.db);
    const gallery = createGalleryStorage(app.db);
    const sceneVideos = createGameSceneVideosStorage(app.db);
    await recoverStaleGameStoryboards(storyboards, storyboardRecoveryCutoff(), "storyboard list", chatId);
    const rows = query.messageId
      ? await storyboards.listForTurn(chatId, query.messageId, query.swipeIndex ?? 0)
      : await storyboards.listRecentByChatId(chatId, query.limit);
    return {
      storyboards: await Promise.all(
        rows.map((row) => serializeGameTurnStoryboard({ storyboards, gallery, sceneVideos, row })),
      ),
    };
  });

  app.post("/storyboard/generate", async (req, reply) => {
    const input = gameRouteGenerateStoryboardSchema.parse(req.body);
    const storyboardAbortSignal = createResponseAbortSignal(
      reply,
      GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS,
      "Game storyboard generation",
    );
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
      const chats = createChatsStorage(app.db);
      const connections = createConnectionsStorage(app.db);
      const agents = createAgentsStorage(app.db);
      const storyboards = createGameStoryboardsStorage(app.db);
      const sceneVideos = createGameSceneVideosStorage(app.db);
      const gallery = createGalleryStorage(app.db);
      const promptOverridesStorage = createPromptOverridesStorage(app.db);
      await recoverStaleGameStoryboards(storyboards, storyboardRecoveryCutoff(), "storyboard generate", input.chatId);

      const chat = await chats.getById(input.chatId);
      if (!chat) return notFound(reply, "Chat not found");
      const ownerMode = chat.mode === "game" ? "game" : chat.mode === "roleplay" ? "roleplay" : null;
      if (!ownerMode) {
        return reply.status(400).send({ error: "Storyboards are available only in Game and Roleplay chats." });
      }

      const message = await chats.getMessage(input.messageId);
      if (!message || message.chatId !== input.chatId) {
        return notFound(reply, ownerMode === "game" ? "GM message not found" : "Assistant message not found");
      }
      if (message.role !== "assistant" && message.role !== "narrator") {
        return reply.status(400).send({
          error:
            ownerMode === "game"
              ? "Storyboards can only be generated from GM narration turns."
              : "Storyboards can only be generated from completed assistant responses.",
        });
      }

      const rawNarration = await resolveMessageContentForSwipe(chats, message, input.swipeIndex);
      let sourceNarration = compactStoryboardSourceNarration(stripGmCommandTags(rawNarration));
      if (!sourceNarration) {
        return reply.status(400).send({
          error:
            ownerMode === "game"
              ? "This GM turn has no narration to storyboard."
              : "This response has no content to storyboard.",
        });
      }
      let sourceSections = normalizeStoryboardSections(input.sections, sourceNarration);

      const meta = await applyStoryboardAgentSettings(parseMeta(chat.metadata), agents, ownerMode);
      if (meta.storyboardAgentInstalled !== true) {
        return reply.status(409).send({
          error:
            ownerMode === "game"
              ? "Install the Storyboard Agent before generating Game storyboards."
              : "Install the Storyboard Agent before generating Roleplay storyboards.",
        });
      }
      if (meta.storyboardAgentActive !== true) {
        return reply.status(400).send({
          error:
            ownerMode === "game"
              ? "Add the Storyboard Agent to this Game chat before generating storyboards."
              : "Add the Storyboard Agent to this Roleplay chat before generating storyboards.",
        });
      }

      const allMessages = await chats.listMessages(input.chatId);
      let roleplayEpisodeSections: import("../services/roleplay/storyboard-episode.js").RoleplayStoryboardEpisodeSection[] =
        [];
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
          return reply.status(400).send({ error: "No completed Roleplay episode is available to storyboard." });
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
        return reply.status(400).send({
          error:
            ownerMode === "game"
              ? "Choose an image connection in the Storyboard Agent or Game Illustrator settings first."
              : "Choose an image connection in the Storyboard Agent settings first.",
        });
      }
      const imgConn = await connections.getWithKey(imgConnId);
      if (!imgConn) return notFound(reply, "Image generation connection not found");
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
        db: app.db,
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
      const latestState = await createGameStateStorage(app.db)
        .getByChatAndMessage(input.chatId, input.messageId, input.swipeIndex)
        .catch(() => null);
      const fallbackState =
        latestState ??
        (await createGameStateStorage(app.db)
          .getLatest(input.chatId)
          .catch(() => null));
      const charStore = createCharactersStorage(app.db);
      const storyboardCharacterContext = await buildStoryboardCharacterContext({
        db: app.db,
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
      const storyboardAppearanceAssets = collectIllustrationCharacterAssets({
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
      const imageSettings = await loadImageGenerationUserSettings(app.db);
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

      const buildStoryboardFrameIllustration = (frameIndex: number, slugPrefix: string) => {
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
        const characterIllustrationAssets = collectIllustrationCharacterAssets({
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
              buildStoryboardFrameIllustration(frameIndex, "storyboard-preview");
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
          ? await createGameStateStorage(app.db)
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
          buildStoryboardFrameIllustration(frame.index, storyboardRow.id.slice(0, 8));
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
            db: app.db,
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
      retainSequentialGameTask(req, backgroundRendering);

      return {
        storyboard: initialStoryboard,
      };
    } catch (err) {
      logger.warn(err, "[game/storyboard] Storyboard generation failed for chat %s", input.chatId);
      const message = err instanceof Error ? err.message : "Storyboard generation failed";
      return reply.status(502).send({ error: message });
    } finally {
      releaseStoryboardLock?.();
    }
  });

  app.get<{ Params: { chatId: string } }>("/scene-videos/:chatId", async (req, reply) => {
    const { chatId } = req.params;
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const videos = await createGameSceneVideosStorage(app.db).listByChatId(chatId);
    return { videos: videos.map((video) => serializeGameSceneVideo(video)) };
  });

  app.get<{ Params: { chatId: string; filename: string } }>(
    "/scene-videos/file/:chatId/:filename",
    async (req, reply) => {
      const { chatId, filename } = req.params;
      if (
        !chatId ||
        chatId.includes("..") ||
        chatId.includes("/") ||
        chatId.includes("\\") ||
        !GAME_SCENE_VIDEO_FILENAME_RE.test(filename)
      ) {
        return reply.status(400).send({ error: "Invalid scene video path" });
      }

      const normalizedFilePath = `${chatId}/${filename}`;
      const storage = createGameSceneVideosStorage(app.db);
      const videos = await storage.listByChatId(chatId);
      const matchingRow = videos.find((video) => video.filePath.replace(/\\/g, "/") === normalizedFilePath);
      if (!matchingRow) return notFound(reply, "Scene video not found");

      // A missing file fails the check with the same 404.
      const video = await openGameSceneVideoFile(chatId, filename);
      if (!video) return notFound(reply, "Scene video file not found");

      return sendValidatedMediaFile(reply, video, {
        method: req.method,
        rangeHeader: req.headers.range,
        cacheControl: "public, max-age=31536000, immutable",
      });
    },
  );

  app.post("/generate-scene-video", async (req, reply) => {
    const input = gameRouteGenerateSceneVideoSchema.parse(req.body);
    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };

    const chats = createChatsStorage(app.db);
    const connections = createConnectionsStorage(app.db);
    const sceneVideos = createGameSceneVideosStorage(app.db);
    const promptOverridesStorage = createPromptOverridesStorage(app.db);

    const chat = await chats.getById(input.chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const meta = parseMeta(chat.metadata);
    if (meta.gameSceneVideosEnabled === false) {
      return reply.status(400).send({ error: "Scene videos are disabled for this game." });
    }
    const videoConnectionId = await resolveGameVideoConnectionId(meta, connections);
    if (!videoConnectionId) {
      return reply.status(400).send({ error: "No video generation connection is configured for this game." });
    }

    const videoConn = await connections.getWithKey(videoConnectionId);
    if (!videoConn) return notFound(reply, "Video generation connection not found");
    if (videoConn.provider !== "video_generation") {
      return reply.status(400).send({ error: "The selected connection is not a video generation connection." });
    }

    const gallery = createGalleryStorage(app.db);
    const requestedGalleryImageId = input.galleryImageId?.trim();
    let illustrationTag = input.illustrationTag?.trim() || "";
    let sourceIllustrationPath: string;
    let sourceIllustrationPrompt = "";
    let sourceTitle = "";
    let sourceDescription = "";
    let referenceImage: VideoReferenceImage;

    if (requestedGalleryImageId) {
      // Deliberately unscoped: galleryImageBelongsToGameScope accepts sibling-chat images,
      // so the owning chat is not necessarily this one (permanent-lease risk accepted, #5611).
      const galleryImage = await gallery.getById(requestedGalleryImageId);
      if (!galleryImage || !(await galleryImageBelongsToGameScope(chats, chat, galleryImage.chatId))) {
        return notFound(reply, "Gallery illustration not found");
      }
      const galleryImagePath = resolveGalleryImagePath(galleryImage);
      if (!galleryImagePath) {
        return reply.status(400).send({ error: "The selected gallery illustration file could not be found." });
      }
      try {
        sourceIllustrationPath = sourceGalleryImagePathForMetadata(galleryImage);
        referenceImage = await readOmniReferenceImage(galleryImagePath, sourceIllustrationPath);
      } catch (err) {
        const message = err instanceof Error ? err.message : "The selected gallery illustration cannot be used.";
        return reply.status(400).send({ error: message });
      }
      illustrationTag = illustrationTag || `gallery:${galleryImage.id}`;
      sourceIllustrationPrompt = galleryImage.prompt ?? "";
      sourceTitle = sceneTitleFromGalleryImage(galleryImage);
      sourceDescription = `the selected gallery illustration (${galleryImage.id})`;
    } else {
      illustrationTag = illustrationTag || trimmedStringOrNull(meta.gameLastIllustrationTag) || "";
      if (!illustrationTag) {
        return reply.status(400).send({ error: "Generate a scene illustration before generating a scene video." });
      }

      const sourceIllustrationAssetPath = resolveGeneratedIllustrationAssetPath(illustrationTag);
      if (!sourceIllustrationAssetPath) {
        return reply.status(400).send({ error: "The current scene illustration file could not be found." });
      }
      try {
        sourceIllustrationPath = sourceIllustrationPathForMetadata(sourceIllustrationAssetPath);
        referenceImage = await readOmniReferenceImage(sourceIllustrationAssetPath, sourceIllustrationPath);
      } catch (err) {
        const message = err instanceof Error ? err.message : "The current scene illustration cannot be used.";
        return reply.status(400).send({ error: message });
      }
      sourceTitle = sceneTitleFromIllustrationTag(illustrationTag);
      sourceDescription = `the current scene illustration (${illustrationTag})`;
    }

    const videoRuntime = resolveGameVideoRuntime(videoConn);
    const {
      source,
      serviceHint,
      baseUrl,
      model,
      resolution,
      promptLimits,
      minDurationSeconds,
      maxDurationSeconds,
      publicReferenceUpload,
      comfyWorkflow,
      comfyLoras,
      comfyFps,
      customHeaders,
      atlasModelOptions,
      activeDefaults: activeVideoDefaults,
      hasStoredDefaults,
    } = videoRuntime;
    const videoSettings = normalizeVideoGenerationUserSettings(
      await createAppSettingsStorage(app.db).get(VIDEO_GENERATION_SETTINGS_KEY),
    );
    const fallbackDurationSeconds = hasStoredDefaults
      ? activeVideoDefaults.durationSeconds
      : videoSettings.sceneVideoDurationSeconds;
    const durationSeconds = Math.min(
      maxDurationSeconds,
      Math.max(minDurationSeconds, Math.trunc(input.durationSeconds ?? fallbackDurationSeconds)),
    );
    const aspectRatio = input.aspectRatio ?? activeVideoDefaults.aspectRatio;

    const latestState = await createGameStateStorage(app.db)
      .getLatest(input.chatId)
      .catch(() => null);
    const messages = await chats.listMessages(input.chatId);
    const setupConfig = (meta.gameSetupConfig as Record<string, unknown> | null) ?? null;
    const galleryItems = await gallery.listByChatId(input.chatId).catch(() => []);
    const latestIllustrationPrompt =
      sourceIllustrationPrompt ||
      (!requestedGalleryImageId
        ? galleryItems.find((item) => item.provider === "game_scene_illustration")?.prompt
        : "") ||
      "";
    const characterNames = collectOmniCharacterNames(meta, latestState);
    const promptDraft = await loadGameVideoPrompt({
      promptOverridesStorage,
      meta,
      debugMode: requestDebug,
      ctx: {
        sceneTitle: compactVideoPromptText(sourceTitle, promptLimits.title),
        narrationSummary: latestNarrationSummary(messages, promptLimits.narrationSummary),
        illustrationPrompt:
          excerptIllustrationPromptForVideo(latestIllustrationPrompt, promptLimits.illustrationPrompt) ||
          `Use the supplied first-frame illustration for ${sourceDescription}.`,
        charactersLine: characterNames.length
          ? characterNames.join(", ")
          : "preserve any visible characters from the reference image",
        settingLine: buildOmniSettingLine(setupConfig, latestState, meta, promptLimits.artStyle),
        artStyleLine:
          compactVideoPromptText(resolveGameSetupArtStylePrompt(setupConfig), promptLimits.artStyle) ||
          "match the supplied illustration",
        durationSeconds,
        aspectRatio,
        sourceIllustrationLine: `Use ${sourceDescription} as the first frame/reference image.`,
      },
    });
    let prompt: string;
    try {
      prompt = resolveSceneVideoPrompt({
        generatedPrompt: promptDraft,
        promptOverride: input.promptOverride,
        maxPromptLength: promptLimits.finalPrompt,
      });
    } catch (err) {
      if (err instanceof SceneVideoPromptReviewError) {
        return reply.status(err.statusCode).send({ error: err.message });
      }
      throw err;
    }

    if (input.previewOnly) {
      return {
        prompt,
        durationSeconds,
        aspectRatio,
        resolution: resolution ?? null,
        maxPromptLength: promptLimits.finalPrompt,
      };
    }

    const sceneVideoAbortSignal = createResponseAbortSignal(
      reply,
      GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS,
      "Game scene video generation",
    );
    const videoFallback = await resolveVideoConnectionFallback(connections, videoConn.id);

    logger.info(
      "[game/generate-scene-video] request: chatId=%s connection=%s source=%s model=%s duration=%d aspect=%s illustration=%s",
      input.chatId,
      videoConnectionId,
      source,
      model,
      durationSeconds,
      aspectRatio,
      illustrationTag,
    );
    if (debugLogsEnabled) {
      debugLog("[debug/game/scene-video] prompt:\n%s", prompt);
    }

    let savedFilePath: string | null = null;
    let metadataSaved = false;
    try {
      const generated = await generateVideo(source, baseUrl, videoConn.apiKey || "", serviceHint, {
        prompt,
        model,
        durationSeconds,
        aspectRatio,
        resolution,
        comfyWorkflow,
        comfyLoras,
        customHeaders,
        fps: comfyFps,
        atlasModelOptions,
        referenceImage,
        publicReferenceUpload,
        queue: input.queueMediaGenerationRequests,
        connectionKey: videoConnectionId,
        fallback: videoFallback,
        signal: sceneVideoAbortSignal,
      });
      const filePath = await saveVideoToDisk(input.chatId, generated.base64);
      savedFilePath = filePath;
      const row = await sceneVideos.create({
        chatId: input.chatId,
        filePath,
        sourceIllustrationTag: illustrationTag,
        sourceIllustrationPath,
        prompt,
        provider: source,
        model,
        durationSeconds,
        aspectRatio,
      });
      if (!row) throw new Error("Scene video metadata could not be saved");
      metadataSaved = true;

      await chats.patchMetadata(input.chatId, () => ({ gameLastSceneVideoId: row.id }));
      logger.info("[game/generate-scene-video] saved video %s for chat %s", row.id, input.chatId);
      return { video: serializeGameSceneVideo(row) };
    } catch (err) {
      if (savedFilePath && !metadataSaved) {
        await removeSavedVideoFromDisk(savedFilePath).catch((cleanupErr) => {
          logger.warn(
            cleanupErr,
            "[game/generate-scene-video] Failed to clean up orphaned video file %s",
            savedFilePath,
          );
        });
      }
      logger.warn(err, "[game/generate-scene-video] Scene video generation failed for chat %s", input.chatId);
      const message = err instanceof Error ? err.message : "Scene video generation failed";
      return reply.status(502).send({ error: message });
    }
  });

  app.post("/generate-assets/preview", async (req) => {
    const input = gameRouteGenerateAssetsSchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    const connections = createConnectionsStorage(app.db);
    const agents = createAgentsStorage(app.db);

    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const enableGen = !!meta.enableSpriteGeneration;
    const backgroundGenerationEnabled = meta.gameStoryboardViewerDisplayMode !== "background";
    const imgConnId = await resolveGameImageConnectionId(meta, agents);
    if (!enableGen || !imgConnId) return { items: [] };

    const imgConn = await connections.getWithKey(imgConnId);
    if (!imgConn) return { items: [] };

    const imageSettings = await loadImageGenerationUserSettings(app.db);
    const backgroundSize: ImageGenerationSize = input.imageSizes?.background ?? imageSettings.background;
    const portraitSize: ImageGenerationSize = input.imageSizes?.portrait ?? imageSettings.portrait;
    const styleProfiles = imageSettings.styleProfiles;

    const imgModel = imgConn.model || "";
    const imgBaseUrl = imgConn.baseUrl || "https://image.pollinations.ai";
    const imgApiKey = imgConn.apiKey || "";
    const imgSource = (imgConn as any).imageGenerationSource || imgModel;
    const imgComfyWorkflow = imgConn.comfyuiWorkflow || undefined;
    const imgServiceHint = imgConn.imageService || imgSource;
    const imgEndpointId = imgConn.imageEndpointId || undefined;
    const imgDefaults = resolveConnectionImageDefaults(imgConn);
    const imgQuality = resolveConnectionImageQuality(imgConn);
    const previewSizeFor = (prompt: string, size: ImageGenerationSize) =>
      resolveImagePromptReviewSize({
        connection: imgConn,
        prompt,
        width: size.width,
        height: size.height,
        imageDefaults: imgDefaults,
      });
    const promptOverridesStorage = createPromptOverridesStorage(app.db);
    const promptOverrideById = new Map(
      (input.promptOverrides ?? []).map((item) => [
        item.id,
        { prompt: item.prompt.trim(), negativePrompt: item.negativePrompt?.trim() || undefined },
      ]),
    );

    const setupCfg = meta.gameSetupConfig as Record<string, unknown> | null;
    const genre = (setupCfg?.genre as string) || "";
    const setting = (setupCfg?.setting as string) || "";
    const artStyle = resolveGameSetupArtStylePrompt(setupCfg);
    const styleProfileId =
      ((setupCfg?.imageStyleProfileId as string | undefined) ?? (meta.imageStyleProfileId as string | undefined)) ||
      null;
    const imagePromptInstructions =
      typeof meta.gameImagePromptInstructions === "string"
        ? compactImagePromptInstructions(meta.gameImagePromptInstructions)
        : "";
    const useAvatarReferences = input.useAvatarReferences ?? meta.gameImageUseAvatarReferences !== false;
    const includeCharacterAppearance =
      input.includeCharacterAppearance ?? meta.gameImageIncludeCharacterAppearance !== false;
    const latestImageState = await createGameStateStorage(app.db)
      .getLatest(input.chatId)
      .catch(() => null);
    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    const latestTurnNarration =
      meta.gameImageDynamicPromptEnabled === true
        ? selectLatestGameTurnNarration(await chats.listMessages(input.chatId))
        : null;
    const dynamicPromptGenerator = await createDynamicGameImagePromptGenerator({
      connections,
      agents,
      promptOverridesStorage,
      chat,
      meta,
      setupConfig: setupCfg,
      latestState: latestImageState,
      latestTurnNarration,
      debugLog: debugLogsEnabled ? debugLog : undefined,
    });

    const items: Array<{
      id: string;
      kind: "background" | "illustration" | "portrait";
      title: string;
      prompt: string;
      negativePrompt?: string;
      width: number;
      height: number;
    }> = [];
    let resolvedIllustration: Pick<SceneIllustrationRequest, "prompt" | "characters"> | undefined;
    let reviewedNpcStoryProfiles: ReturnType<typeof npcStoryProfilesForReview> | undefined;

    if (backgroundGenerationEnabled && input.backgroundTag) {
      const slug = generatedBackgroundSlug(input.backgroundTag, gameArtFamily(meta));
      const backgroundDescription =
        input.backgroundDescription?.trim() || input.backgroundTag.replace(/:/g, " ").replace(/-/g, " ");
      const promptOverride = promptOverrideById.get(gameImagePromptReviewId("background", slug));
      const compiledReviewPrompt = await buildBackgroundProviderPrompt({
        chatId: input.chatId,
        locationSlug: slug,
        sceneDescription: backgroundDescription,
        genre,
        setting,
        currentLocation: latestImageState?.location ?? null,
        currentWeather: latestImageState?.weather ?? null,
        currentTimeOfDay: latestImageState?.time ?? null,
        worldOverview: (meta.gameWorldOverview as string | undefined) ?? null,
        artStyle,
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
        dynamicPromptGenerator,
        size: backgroundSize,
        promptOverride: promptOverride?.prompt,
        negativePromptOverride: promptOverride?.negativePrompt,
      });
      const previewSize = previewSizeFor(compiledReviewPrompt.prompt, backgroundSize);
      items.push({
        id: gameImagePromptReviewId("background", slug),
        kind: "background",
        title: `Background: ${slug}`,
        prompt: compiledReviewPrompt.prompt,
        negativePrompt: compiledReviewPrompt.negativePrompt,
        width: previewSize.width,
        height: previewSize.height,
      });
    }

    if (input.illustration) {
      const allMsgs = await chats.listMessages(input.chatId);
      const approxTurnNumber = Math.max(1, allMsgs.filter((message) => message.role === "user").length + 1);
      const sessionNumber = currentGameSessionNumber(meta);
      if (input.forceIllustration === true || isIllustrationAllowed(meta, approxTurnNumber, sessionNumber)) {
        const charStore = createCharactersStorage(app.db);
        // The library plus the chat's own cards, so a party member moved to Personas keeps its references.
        const allChars = await charStore.listIncluding(gameChatCardIds(chat, meta));
        const illustrationCharacterAssets = emptyIllustrationCharacterAssetMaps();
        const resolveAppearance = createIllustrationAppearanceResolver({
          db: app.db,
          chat,
          meta,
          setupConfig: setupCfg,
          worldState: latestImageState,
        });
        // #9673: load only the library characters the illustration names, not the whole library.
        const loadedIllustrationCharacterIds = new Set<string>();
        const loadNamedIllustrationCharacters = (requestedNames: readonly string[]) =>
          addRequestedCharacterIllustrationAssets({
            maps: illustrationCharacterAssets,
            characters: allChars,
            requestedNames,
            loadedIds: loadedIllustrationCharacterIds,
            characterGallery,
            resolveAppearance,
            includeReferenceImage: useAvatarReferences,
          });
        await loadNamedIllustrationCharacters((input.illustration as SceneIllustrationRequest).characters ?? []);
        // #7053: the preview route previews the same prompt the real route sends,
        // so it must resolve the persona identically or the preview understates
        // the appearance a frame will actually carry.
        await addChatPersonaIllustrationAssets({
          maps: illustrationCharacterAssets,
          characters: charStore,
          personaGallery,
          chat,
          setupConfig: setupCfg,
          resolveAppearance,
        });
        const { charReferenceByName, charReferenceSourceByName, charAvatarByName, charDescriptionByName } =
          illustrationCharacterAssets;

        const originalIllustration = input.illustration as SceneIllustrationRequest;
        const illustrationReviewKey =
          originalIllustration.slug || originalIllustration.reason || originalIllustration.prompt.slice(0, 80);
        const appearanceContextAssets = collectIllustrationCharacterAssets({
          illustration: originalIllustration,
          characterNames: originalIllustration.characters ?? [],
          trackedNpcs: [],
          gameNpcs: Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [],
          charReferenceByName,
          charReferenceSourceByName,
          charAvatarByName,
          charDescriptionByName,
          includeReferenceImages: false,
          includeCharacterDescriptions: includeCharacterAppearance,
          maxReferenceImages: 0,
        });
        const characterAppearanceContextBlock = buildGameIllustratorAppearanceContextBlock(
          appearanceContextAssets.characterDescriptions,
        );
        let illustration = originalIllustration;
        illustration = await summarizeIllustrationFromNarration({
          connections,
          promptOverridesStorage,
          chat,
          meta,
          setupConfig: setupCfg,
          latestState: latestImageState,
          illustration,
          narration: input.illustrationNarration,
          characterAppearanceContextBlock,
        });
        // Narration can name characters the request did not; load just those as well.
        await loadNamedIllustrationCharacters(illustration.characters ?? []);
        resolvedIllustration = {
          prompt: illustration.prompt,
          characters: illustration.characters,
        };
        const promptOverride = promptOverrideById.get(gameImagePromptReviewId("illustration", illustrationReviewKey));
        const referenceImageLimit = resolveSceneIllustrationReferenceImageLimit({
          imgSource,
          imgModel,
          imgBaseUrl,
          imgService: imgServiceHint,
        });
        const ownerSpatialProjection = await resolveOwnerSpatialProjection(input.chatId, {}, meta);
        const spatialLocationReferenceImage = await resolveSpatialLocationReferenceImage({
          db: app.db,
          chatId: input.chatId,
          projection: ownerSpatialProjection?.ownerMode === "game" ? ownerSpatialProjection : null,
        });
        const characterIllustrationAssets = collectIllustrationCharacterAssets({
          illustration,
          characterNames: illustration.characters ?? [],
          trackedNpcs: [],
          gameNpcs: (meta.gameNpcs as GameNpc[]) ?? [],
          charReferenceByName,
          charReferenceSourceByName,
          charAvatarByName,
          charDescriptionByName,
          includeReferenceImages: useAvatarReferences,
          includeCharacterDescriptions: includeCharacterAppearance,
          maxReferenceImages: Math.max(0, referenceImageLimit - (spatialLocationReferenceImage ? 1 : 0)),
        });
        const illustrationAssets = {
          ...characterIllustrationAssets,
          referenceImages: mergeSpatialLocationReferenceImages(
            spatialLocationReferenceImage,
            characterIllustrationAssets.referenceImages,
            referenceImageLimit,
          ),
        };
        const compiledReviewPrompt = await buildSceneIllustrationProviderPrompt({
          chatId: input.chatId,
          title: illustration.title,
          prompt: illustration.prompt,
          reason: illustration.reason,
          characters: illustration.characters,
          characterDescriptions: illustrationAssets.characterDescriptions,
          slug: illustration.slug,
          genre,
          setting,
          artStyle,
          imagePromptInstructions,
          referenceImages: illustrationAssets.referenceImages,
          locationReferenceImageAttached: spatialLocationReferenceImage != null,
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
          dynamicPromptGenerator,
          size: backgroundSize,
          promptOverride: promptOverride?.prompt,
          negativePromptOverride: promptOverride?.negativePrompt,
          preserveFullScenePrompt: true,
        });
        const previewSize = previewSizeFor(compiledReviewPrompt.prompt, backgroundSize);
        items.push({
          id: gameImagePromptReviewId("illustration", illustrationReviewKey),
          kind: "illustration",
          title: illustration.reason ? `Illustration: ${illustration.reason}` : "Scene illustration",
          prompt: compiledReviewPrompt.prompt,
          negativePrompt: compiledReviewPrompt.negativePrompt,
          width: previewSize.width,
          height: previewSize.height,
        });
      }
    }

    if (input.npcsNeedingAvatars?.length) {
      const forceNpcAvatarNames = new Set(
        (input.forceNpcAvatarNames ?? []).map((name) => normalizeJournalMatch(name)).filter(Boolean),
      );
      const currentNpcs = (meta.gameNpcs as GameNpc[]) ?? [];
      const existingNpcAvatarByName = new Map<string, string>();
      for (const currentNpc of currentNpcs) {
        addExistingNpcAvatar(existingNpcAvatarByName, currentNpc.name, currentNpc.avatarUrl);
      }

      const latestState = await createGameStateStorage(app.db).getLatest(input.chatId);
      const presentCharacters = parseStoredJson<Array<Record<string, unknown>>>(latestState?.presentCharacters) ?? [];
      for (const presentCharacter of presentCharacters) {
        addExistingNpcAvatar(existingNpcAvatarByName, presentCharacter.name, presentCharacter.avatarPath);
      }

      for (const npc of input.npcsNeedingAvatars) {
        const generatedAvatarUrl = buildNpcAvatarUrl(input.chatId, npc.name);
        addExistingNpcAvatar(existingNpcAvatarByName, npc.name, generatedAvatarUrl);
      }

      const charAvatarByName = await loadGameAvatarLookup(meta, parseChatCharacterIds(chat.characterIds));
      // As generate-assets does: an NPC nothing describes yet is read from the story, so the prompt shown for review
      // is the one that would be drawn.
      const storyProfiles = await readNpcStoryProfiles({
        names: undescribedPortraitNpcNames(input.npcsNeedingAvatars, {
          forceNpcAvatarNames,
          existingNpcAvatarByName,
          charAvatarByName,
          currentNpcs,
          presentCharacters,
        }),
        connections,
        chats,
        chat,
        meta,
        setupConfig: setupCfg,
        debugLog: debugLogsEnabled ? debugLog : undefined,
      });
      // Sent back with the confirmed prompts, so generate-assets saves the profile these prompts were built from.
      reviewedNpcStoryProfiles = npcStoryProfilesForReview(input.npcsNeedingAvatars, storyProfiles);

      type PreviewAssetItem = (typeof items)[number];
      const portraitPreviewItems: Array<PreviewAssetItem | null> = new Array(input.npcsNeedingAvatars.length).fill(
        null,
      );
      let nextNpcIndex = 0;
      const runPortraitPreviewWorker = async () => {
        while (true) {
          const index = nextNpcIndex++;
          const npc = input.npcsNeedingAvatars?.[index];
          if (!npc) return;

          const normalizedNpcName = normalizeJournalMatch(npc.name);
          const forceNpcAvatar = forceNpcAvatarNames.has(normalizedNpcName);
          if (!forceNpcAvatar && existingNpcAvatarByName.get(normalizedNpcName)) continue;
          if (!forceNpcAvatar && findCharAvatarFuzzy(npc.name, charAvatarByName)) continue;
          const metadataNpc = findNpcRecordByName(currentNpcs, npc.name);
          const presentCharacter = findRecordByName(presentCharacters, npc.name);
          const storyProfile = storyProfiles.get(normalizeCharacterLookupName(npc.name));
          const appearance =
            resolveNpcPortraitAppearance(npc, metadataNpc, presentCharacter) || storyProfile?.description || "";
          const promptOverride = promptOverrideById.get(gameImagePromptReviewId("portrait", npc.name));

          const compiledReviewPrompt = await buildNpcPortraitProviderPrompt({
            chatId: input.chatId,
            npcName: npc.name,
            appearance,
            gender:
              trimmedStringOrNull(npc.gender) ??
              trimmedStringOrNull(metadataNpc?.gender) ??
              trimmedStringOrNull(presentCharacter?.gender) ??
              storyProfile?.gender,
            pronouns:
              trimmedStringOrNull(npc.pronouns) ??
              trimmedStringOrNull(metadataNpc?.pronouns) ??
              trimmedStringOrNull(presentCharacter?.pronouns) ??
              storyProfile?.pronouns,
            artStyle,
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
            dynamicPromptGenerator,
            size: portraitSize,
            promptOverride: promptOverride?.prompt,
            negativePromptOverride: promptOverride?.negativePrompt,
          });
          const previewSize = previewSizeFor(compiledReviewPrompt.prompt, portraitSize);
          portraitPreviewItems[index] = {
            id: gameImagePromptReviewId("portrait", npc.name),
            kind: "portrait",
            title: `Portrait: ${npc.name}`,
            prompt: compiledReviewPrompt.prompt,
            negativePrompt: compiledReviewPrompt.negativePrompt,
            width: previewSize.width,
            height: previewSize.height,
          };
        }
      };
      const portraitPreviewWorkerCount =
        meta.gameSequentialAgents === true || input.queueImageGenerationRequests
          ? 1
          : Math.min(GAME_ASSET_PORTRAIT_CONCURRENCY, input.npcsNeedingAvatars.length);
      await Promise.all(Array.from({ length: portraitPreviewWorkerCount }, () => runPortraitPreviewWorker()));
      items.push(...portraitPreviewItems.filter((item): item is PreviewAssetItem => item !== null));
    }

    return { items, resolvedIllustration, npcStoryProfiles: reviewedNpcStoryProfiles };
  });

  app.post("/generate-assets", async (req, reply) => {
    const input = gameRouteGenerateAssetsSchema.parse(req.body);
    const assetAbortSignal = createResponseAbortSignal(
      reply,
      GAME_ASSET_GENERATION_TIMEOUT_MS,
      "Game asset generation",
    );
    const releaseAssetGeneration = await acquireGameAssetGenerationLock(input.chatId, assetAbortSignal);
    try {
      const requestDebug = input.debugMode === true;
      const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
      const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
      const debugLog = (message: string, ...args: any[]) => {
        logDebugOverride(debugOverrideEnabled, message, ...args);
      };
      const chats = createChatsStorage(app.db);
      const connections = createConnectionsStorage(app.db);
      const agents = createAgentsStorage(app.db);

      logger.info(
        "[game/generate-assets] request: chatId=%s bg=%s npcs=%s queued=%s",
        input.chatId,
        input.backgroundTag ?? "none",
        input.npcsNeedingAvatars?.length ?? 0,
        input.queueImageGenerationRequests,
      );
      if (debugLogsEnabled) {
        debugLog(
          "[debug/game/generate-assets] request payload:\n%s",
          debugJson({
            chatId: input.chatId,
            backgroundTag: input.backgroundTag ?? null,
            backgroundDescriptionChars: input.backgroundDescription?.length ?? 0,
            forceBackground: input.forceBackground === true,
            npcsNeedingAvatars: input.npcsNeedingAvatars ?? [],
            illustration: input.illustration ?? null,
            illustrationNarrationChars: input.illustrationNarration?.length ?? 0,
            useAvatarReferences: input.useAvatarReferences ?? null,
            includeCharacterAppearance: input.includeCharacterAppearance ?? null,
            queueImageGenerationRequests: input.queueImageGenerationRequests,
          }),
        );
      }

      const chat = await chats.getById(input.chatId);
      if (!chat) throw new Error("Chat not found");

      const meta = parseMeta(chat.metadata);
      const enableGen = !!meta.enableSpriteGeneration;
      const backgroundGenerationEnabled = meta.gameStoryboardViewerDisplayMode !== "background";
      const imgConnId = await resolveGameImageConnectionId(meta, agents);

      if (!enableGen || !imgConnId) {
        logger.info(
          "[game/generate-assets] skipped: enableSpriteGeneration=%s imageConnectionConfigured=%s",
          enableGen,
          !!imgConnId,
        );
        return {
          generatedBackground: null,
          fallbackBackground: null,
          generatedIllustration: null,
          generatedNpcAvatars: [],
        };
      }

      const imgConn = await connections.getWithKey(imgConnId);
      if (!imgConn) {
        logger.info("[game/generate-assets] skipped: image connection %s not found", imgConnId);
        return {
          generatedBackground: null,
          fallbackBackground: null,
          generatedIllustration: null,
          generatedNpcAvatars: [],
        };
      }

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

      const setupCfg = meta.gameSetupConfig as Record<string, unknown> | null;
      const genre = (setupCfg?.genre as string) || "";
      const setting = (setupCfg?.setting as string) || "";
      const artStyle = resolveGameSetupArtStylePrompt(setupCfg);
      const styleProfileId =
        ((setupCfg?.imageStyleProfileId as string | undefined) ?? (meta.imageStyleProfileId as string | undefined)) ||
        null;
      const imagePromptInstructions =
        typeof meta.gameImagePromptInstructions === "string"
          ? compactImagePromptInstructions(meta.gameImagePromptInstructions)
          : "";
      const useAvatarReferences = input.useAvatarReferences ?? meta.gameImageUseAvatarReferences !== false;
      const includeCharacterAppearance =
        input.includeCharacterAppearance ?? meta.gameImageIncludeCharacterAppearance !== false;
      const latestImageState = await createGameStateStorage(app.db)
        .getLatest(input.chatId)
        .catch(() => null);
      const latestTurnNarration =
        meta.gameImageDynamicPromptEnabled === true
          ? selectLatestGameTurnNarration(await chats.listMessages(input.chatId))
          : null;
      const imageSettings = await loadImageGenerationUserSettings(app.db);
      const backgroundSize: ImageGenerationSize = input.imageSizes?.background ?? imageSettings.background;
      const portraitSize: ImageGenerationSize = input.imageSizes?.portrait ?? imageSettings.portrait;
      const styleProfiles = imageSettings.styleProfiles;
      const promptOverridesStorage = createPromptOverridesStorage(app.db);
      const promptOverrideById = new Map(
        (input.promptOverrides ?? []).map((item) => [
          item.id,
          { prompt: item.prompt.trim(), negativePrompt: item.negativePrompt?.trim() || undefined },
        ]),
      );
      const dynamicPromptGenerator = await createDynamicGameImagePromptGenerator({
        connections,
        agents,
        promptOverridesStorage,
        chat,
        meta,
        setupConfig: setupCfg,
        latestState: latestImageState,
        latestTurnNarration,
        debugLog: debugLogsEnabled ? debugLog : undefined,
        signal: assetAbortSignal,
      });

      let generatedBackground: string | null = null;
      let fallbackBackground: string | null = null;
      let generatedIllustration: { tag: string; segment?: number } | null = null;
      const generatedNpcAvatars: Array<{ name: string; avatarUrl: string }> = [];

      // Generate background
      if (!assetAbortSignal.aborted && backgroundGenerationEnabled && input.backgroundTag) {
        const slug = generatedBackgroundSlug(input.backgroundTag, gameArtFamily(meta));
        const backgroundDescription =
          input.backgroundDescription?.trim() || input.backgroundTag.replace(/:/g, " ").replace(/-/g, " ");
        const promptOverride = promptOverrideById.get(gameImagePromptReviewId("background", slug));

        const tag = await generateBackground({
          chatId: input.chatId,
          locationSlug: slug,
          sceneDescription: backgroundDescription,
          genre,
          setting,
          family: gameArtFamily(meta),
          currentLocation: latestImageState?.location ?? null,
          currentWeather: latestImageState?.weather ?? null,
          currentTimeOfDay: latestImageState?.time ?? null,
          worldOverview: (meta.gameWorldOverview as string | undefined) ?? null,
          artStyle,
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
          dynamicPromptGenerator,
          size: backgroundSize,
          promptOverride: promptOverride?.prompt,
          negativePromptOverride: promptOverride?.negativePrompt,
          force: input.forceBackground === true,
          signal: assetAbortSignal,
        });
        if (tag) {
          generatedBackground = tag;
        } else {
          fallbackBackground = pickFallbackBackgroundTag(
            input.backgroundTag,
            worldAssetsForFamily(getAssetManifest().assets, gameArtFamily(meta)) ?? {},
          );
          if (fallbackBackground) {
            logger.warn(
              '[game/generate-assets] background generation failed for "%s"; using fallback "%s"',
              input.backgroundTag,
              fallbackBackground,
            );
            const latestChat = await chats.getById(input.chatId);
            if (latestChat) {
              const latestMeta = parseMeta(latestChat.metadata);
              await chats.updateMetadata(input.chatId, { ...latestMeta, gameSceneBackground: fallbackBackground });
            }
          }
        }
      }

      // Generate rare VN illustration
      if (!assetAbortSignal.aborted && input.illustration) {
        const allMsgs = await chats.listMessages(input.chatId);
        const approxTurnNumber = Math.max(1, allMsgs.filter((message) => message.role === "user").length + 1);
        const sessionNumber = currentGameSessionNumber(meta);
        if (input.forceIllustration !== true && !isIllustrationAllowed(meta, approxTurnNumber, sessionNumber)) {
          logger.info("[game/generate-assets] illustration skipped: cooldown active");
        } else {
          const charStore = createCharactersStorage(app.db);
          // The library plus the chat's own cards, so a party member moved to Personas keeps its references.
          const allChars = await charStore.listIncluding(gameChatCardIds(chat, meta));
          const illustrationCharacterAssets = emptyIllustrationCharacterAssetMaps();
          const resolveAppearance = createIllustrationAppearanceResolver({
            db: app.db,
            chat,
            meta,
            setupConfig: setupCfg,
            worldState: latestImageState,
          });
          // #9673: load only the library characters the illustration names, not the whole library.
          const loadedIllustrationCharacterIds = new Set<string>();
          const loadNamedIllustrationCharacters = (requestedNames: readonly string[]) =>
            addRequestedCharacterIllustrationAssets({
              maps: illustrationCharacterAssets,
              characters: allChars,
              requestedNames,
              loadedIds: loadedIllustrationCharacterIds,
              characterGallery,
              resolveAppearance,
              includeReferenceImage: useAvatarReferences,
            });
          await loadNamedIllustrationCharacters((input.illustration as SceneIllustrationRequest).characters ?? []);
          // #7053: the chat persona is a visible participant like any character,
          // but only character rows were loaded here, so the persona never reached
          // `charDescriptionByName` and produced no appearance line at all.
          await addChatPersonaIllustrationAssets({
            maps: illustrationCharacterAssets,
            characters: charStore,
            personaGallery,
            chat,
            setupConfig: setupCfg,
            resolveAppearance,
          });
          const { charReferenceByName, charReferenceSourceByName, charAvatarByName, charDescriptionByName } =
            illustrationCharacterAssets;

          const originalIllustration = input.illustration as SceneIllustrationRequest;
          const illustrationReviewKey =
            originalIllustration.slug || originalIllustration.reason || originalIllustration.prompt.slice(0, 80);
          const appearanceContextAssets = collectIllustrationCharacterAssets({
            illustration: originalIllustration,
            characterNames: originalIllustration.characters ?? [],
            trackedNpcs: [],
            gameNpcs: Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [],
            charReferenceByName,
            charReferenceSourceByName,
            charAvatarByName,
            charDescriptionByName,
            includeReferenceImages: false,
            includeCharacterDescriptions: includeCharacterAppearance,
            maxReferenceImages: 0,
          });
          const characterAppearanceContextBlock = buildGameIllustratorAppearanceContextBlock(
            appearanceContextAssets.characterDescriptions,
          );
          let illustration = originalIllustration;
          illustration = await summarizeIllustrationFromNarration({
            connections,
            promptOverridesStorage,
            chat,
            meta,
            setupConfig: setupCfg,
            latestState: latestImageState,
            illustration,
            narration: input.illustrationNarration,
            characterAppearanceContextBlock,
            debugLog: debugLogsEnabled ? debugLog : undefined,
            signal: assetAbortSignal,
          });
          // Narration can name characters the request did not; load just those as well.
          await loadNamedIllustrationCharacters(illustration.characters ?? []);
          if (debugLogsEnabled) {
            debugLog(
              "[debug/game/illustration-references] library characters loaded=%d of %d",
              loadedIllustrationCharacterIds.size,
              allChars.length,
            );
          }
          const promptOverride = promptOverrideById.get(gameImagePromptReviewId("illustration", illustrationReviewKey));
          const referenceImageLimit = resolveSceneIllustrationReferenceImageLimit({
            imgSource,
            imgModel,
            imgBaseUrl,
            imgService: imgServiceHint,
          });
          const ownerSpatialProjection = await resolveOwnerSpatialProjection(input.chatId, {}, meta);
          const spatialLocationReferenceImage = await resolveSpatialLocationReferenceImage({
            db: app.db,
            chatId: input.chatId,
            projection: ownerSpatialProjection?.ownerMode === "game" ? ownerSpatialProjection : null,
          });
          const characterIllustrationAssets = collectIllustrationCharacterAssets({
            illustration,
            characterNames: illustration.characters ?? [],
            trackedNpcs: [],
            gameNpcs: (meta.gameNpcs as GameNpc[]) ?? [],
            charReferenceByName,
            charReferenceSourceByName,
            charAvatarByName,
            charDescriptionByName,
            charOwnerByReference: illustrationCharacterAssets.charOwnerByReference,
            includeReferenceImages: useAvatarReferences,
            includeCharacterDescriptions: includeCharacterAppearance,
            maxReferenceImages: Math.max(0, referenceImageLimit - (spatialLocationReferenceImage ? 1 : 0)),
          });
          const illustrationAssets = {
            ...characterIllustrationAssets,
            referenceImages: mergeSpatialLocationReferenceImages(
              spatialLocationReferenceImage,
              characterIllustrationAssets.referenceImages,
              referenceImageLimit,
            ),
          };
          if (debugLogsEnabled) {
            debugLog(
              "[debug/game/illustration-references] location=%s characters=%d total=%d limit=%d",
              spatialLocationReferenceImage ? "attached" : "none",
              characterIllustrationAssets.referenceImages.length,
              illustrationAssets.referenceImages.length,
              referenceImageLimit,
            );
          }
          const illustrationCount = normalizeIllustratorImagesPerGeneration(meta.illustratorImagesPerGeneration);
          const generatedTags: string[] = [];
          for (let variantIndex = 0; variantIndex < illustrationCount; variantIndex += 1) {
            let sentIllustrationPrompt: string | null = null;
            let sentIllustrationNegativePrompt = "";
            const tag = await generateSceneIllustration({
              chatId: input.chatId,
              title: illustration.title,
              prompt: illustration.prompt,
              reason: illustration.reason,
              characters: illustration.characters,
              characterDescriptions: illustrationAssets.characterDescriptions,
              slug:
                illustrationCount > 1
                  ? `${illustration.slug || "scene-illustration"}-variant-${variantIndex + 1}`
                  : illustration.slug,
              genre,
              setting,
              artStyle,
              imagePromptInstructions,
              referenceImages: illustrationAssets.referenceImages,
              locationReferenceImageAttached: spatialLocationReferenceImage != null,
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
              dynamicPromptGenerator,
              size: backgroundSize,
              promptOverride: promptOverride?.prompt,
              negativePromptOverride: promptOverride?.negativePrompt,
              preserveFullScenePrompt: true,
              onCompiledPrompt: (compiled) => {
                sentIllustrationPrompt = compiled.prompt;
                sentIllustrationNegativePrompt = compiled.negativePrompt;
              },
              signal: assetAbortSignal,
            });

            if (!tag) continue;
            await addGeneratedIllustrationToGallery({
              db: app.db,
              chatId: input.chatId,
              tag,
              illustration,
              model: imgModel,
              prompt: sentIllustrationPrompt,
              generation: buildChatImageGenerationRecord({
                prompt: sentIllustrationPrompt,
                connectionId: imgConn.id,
                negativePrompt: sentIllustrationNegativePrompt,
                referenceCharacterIds: illustrationAssets.referenceCharacterIds,
                referencePersonaId: illustrationAssets.referencePersonaId,
                referencePersonaSource: illustrationAssets.referencePersonaSource,
                locationImageId: spatialLocationReferenceImage ? ownerSpatialProjection?.referenceImageId : null,
              }),
            });
            generatedTags.push(tag);
          }

          const primaryTag = generatedTags[0];
          if (primaryTag) {
            generatedIllustration = {
              tag: primaryTag,
              ...(illustration.segment !== undefined ? { segment: illustration.segment } : {}),
            };
            const latestChat = await chats.getById(input.chatId);
            if (latestChat) {
              const latestMeta = parseMeta(latestChat.metadata);
              await chats.updateMetadata(input.chatId, {
                ...latestMeta,
                gameLastIllustrationTurn: approxTurnNumber,
                gameLastIllustrationSessionNumber: sessionNumber,
                gameLastIllustrationTag: primaryTag,
              });
            }
          }
        }
      }

      // Generate NPC avatars
      if (!assetAbortSignal.aborted && input.npcsNeedingAvatars?.length) {
        const forceNpcAvatarNames = new Set(
          (input.forceNpcAvatarNames ?? []).map((name) => normalizeJournalMatch(name)).filter(Boolean),
        );
        const latestChat = await chats.getById(input.chatId);
        const latestMeta = latestChat ? parseMeta(latestChat.metadata) : meta;
        const currentNpcs = (latestMeta.gameNpcs as GameNpc[]) ?? [];
        const existingNpcAvatarByName = new Map<string, string>();
        for (const currentNpc of currentNpcs) {
          addExistingNpcAvatar(existingNpcAvatarByName, currentNpc.name, currentNpc.avatarUrl);
        }

        const latestState = await createGameStateStorage(app.db).getLatest(input.chatId);
        const presentCharacters = parseStoredJson<Array<Record<string, unknown>>>(latestState?.presentCharacters) ?? [];
        for (const presentCharacter of presentCharacters) {
          addExistingNpcAvatar(existingNpcAvatarByName, presentCharacter.name, presentCharacter.avatarPath);
        }

        for (const npc of input.npcsNeedingAvatars) {
          const generatedAvatarUrl = buildNpcAvatarUrl(input.chatId, npc.name);
          addExistingNpcAvatar(existingNpcAvatarByName, npc.name, generatedAvatarUrl);
        }

        const charAvatarByName = await loadGameAvatarLookup(
          latestMeta,
          parseChatCharacterIds((latestChat ?? chat).characterIds),
        );

        // A portrait about to be drawn for an NPC nothing has described yet (a name-only request with the
        // Character Tracker off, say): read who they are from the story first, for the picture and the Journal.
        const undescribedNpcNames = undescribedPortraitNpcNames(input.npcsNeedingAvatars, {
          forceNpcAvatarNames,
          existingNpcAvatarByName,
          charAvatarByName,
          currentNpcs,
          presentCharacters,
        });
        // The profiles the prompt review showed come back with the confirmed prompts: reuse them, so a second
        // lookup that fails cannot leave the Journal entry blank under a portrait drawn from them.
        const reviewedStoryProfiles = npcStoryProfilesFromRequest(input.npcStoryProfiles);
        const readStoryProfiles = await readNpcStoryProfiles({
          names: undescribedNpcNames.filter((name) => !reviewedStoryProfiles.has(normalizeCharacterLookupName(name))),
          connections,
          chats,
          chat,
          meta: latestMeta,
          setupConfig: setupCfg,
          debugLog: debugLogsEnabled ? debugLog : undefined,
          signal: assetAbortSignal,
        });
        const storyProfiles = new Map([...readStoryProfiles, ...reviewedStoryProfiles]);

        let nextNpcIndex = 0;
        const runPortraitWorker = async () => {
          while (!assetAbortSignal.aborted) {
            const npc = input.npcsNeedingAvatars?.[nextNpcIndex++];
            if (!npc) return;

            try {
              const normalizedNpcName = normalizeJournalMatch(npc.name);
              const forceNpcAvatar = forceNpcAvatarNames.has(normalizedNpcName);
              const existingAvatarUrl = existingNpcAvatarByName.get(normalizedNpcName);
              if (!forceNpcAvatar && existingAvatarUrl) {
                logger.info('[game/generate-assets] NPC avatar exists, skipping generation: "%s"', npc.name);
                generatedNpcAvatars.push({ name: npc.name, avatarUrl: existingAvatarUrl });
                continue;
              }

              const libAvatar = findCharAvatarFuzzy(npc.name, charAvatarByName);
              if (!forceNpcAvatar && libAvatar) {
                generatedNpcAvatars.push({ name: npc.name, avatarUrl: libAvatar });
                continue;
              }
              const metadataNpc = findNpcRecordByName(currentNpcs, npc.name);
              const presentCharacter = findRecordByName(presentCharacters, npc.name);
              const storyProfile = storyProfiles.get(normalizeCharacterLookupName(npc.name));
              const appearance =
                resolveNpcPortraitAppearance(npc, metadataNpc, presentCharacter) || storyProfile?.description || "";
              const avatarUrl = await generateNpcPortrait({
                chatId: input.chatId,
                npcName: npc.name,
                appearance,
                gender:
                  trimmedStringOrNull(npc.gender) ??
                  trimmedStringOrNull(metadataNpc?.gender) ??
                  trimmedStringOrNull(presentCharacter?.gender) ??
                  storyProfile?.gender,
                pronouns:
                  trimmedStringOrNull(npc.pronouns) ??
                  trimmedStringOrNull(metadataNpc?.pronouns) ??
                  trimmedStringOrNull(presentCharacter?.pronouns) ??
                  storyProfile?.pronouns,
                artStyle,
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
                dynamicPromptGenerator,
                size: portraitSize,
                promptOverride: promptOverrideById.get(gameImagePromptReviewId("portrait", npc.name))?.prompt,
                negativePromptOverride: promptOverrideById.get(gameImagePromptReviewId("portrait", npc.name))
                  ?.negativePrompt,
                force: forceNpcAvatar,
                signal: assetAbortSignal,
              });
              if (avatarUrl) {
                generatedNpcAvatars.push({
                  name: npc.name,
                  avatarUrl: `${avatarUrl.split("?")[0]}?v=${Date.now()}`,
                });
              }
            } catch (err) {
              if (assetAbortSignal.aborted) throw err;
              logger.warn(err, '[game/generate-assets] Failed to generate NPC avatar for "%s"', npc.name);
            }
          }
        };
        const portraitWorkerCount =
          meta.gameSequentialAgents === true || input.queueImageGenerationRequests
            ? 1
            : Math.min(GAME_ASSET_PORTRAIT_CONCURRENCY, input.npcsNeedingAvatars.length);
        await Promise.all(Array.from({ length: portraitWorkerCount }, () => runPortraitWorker()));

        // Persist avatar URLs to NPC list in metadata
        if (generatedNpcAvatars.length > 0) {
          await chats.patchMetadata(input.chatId, (freshMeta) => {
            const freshNpcs = Array.isArray(freshMeta.gameNpcs) ? (freshMeta.gameNpcs as GameNpc[]) : [];
            // Built on the NPC list as it is now: one saved while the portraits were drawn is not new.
            const avatarEntries = buildGeneratedNpcAvatarEntries({
              generatedAvatars: generatedNpcAvatars,
              requested: input.npcsNeedingAvatars ?? [],
              currentNpcs: freshNpcs,
              presentCharacters,
              sceneLocation: latestState?.location,
              storyProfiles,
            });
            const nextNpcs = upsertGameNpcAvatarEntries(freshNpcs, avatarEntries);
            return nextNpcs !== freshNpcs ? { gameNpcs: nextNpcs } : {};
          });
        }
      }

      logger.info(
        "[game/generate-assets] result: bg=%s fallback=%s illustration=%s npcs=%s",
        generatedBackground ?? "none",
        fallbackBackground ?? "none",
        generatedIllustration?.tag ?? "none",
        generatedNpcAvatars.length,
      );
      if (debugLogsEnabled) {
        debugLog(
          "[debug/game/generate-assets] result payload:\n%s",
          JSON.stringify(
            { generatedBackground, fallbackBackground, generatedIllustration, generatedNpcAvatars },
            null,
            2,
          ),
        );
      }

      return { generatedBackground, fallbackBackground, generatedIllustration, generatedNpcAvatars };
    } finally {
      releaseAssetGeneration();
    }
  });

  // POST /game/checkpoint

  app.post("/checkpoint", async (req) => {
    const input = gameRouteCheckpointCreateSchema.parse(req.body);
    const checkpoints = createCheckpointService(app.db);
    const stateStore = createGameStateStorage(app.db);
    const spatialStore = createSpatialContextStorage();
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");

    const snapshot = await stateStore.getLatest(input.chatId);
    if (!snapshot) throw new Error("No game state snapshot to checkpoint");
    const spatialState = await resolveEffectiveSpatialState(input.chatId, {}, chat.metadata);
    const spatialSnapshot =
      spatialState.snapshot ??
      (spatialState.definition?.enabled && spatialState.currentLocationId
        ? await spatialStore.replaceBootstrap({
            chatId: input.chatId,
            currentLocationId: spatialState.currentLocationId,
            definitionRevision: spatialState.definitionRevision,
            source: "bootstrap",
            transitionCommandId: null,
            transitionPayloadHash: null,
          })
        : null);

    const id = await checkpoints.create({
      chatId: input.chatId,
      snapshotId: snapshot.id,
      spatialSnapshotId: spatialSnapshot?.id ?? null,
      messageId: snapshot.messageId,
      label: input.label,
      triggerType: input.triggerType as CheckpointTrigger,
      location: snapshot.location,
      gameState: null, // filled by caller if needed
      weather: snapshot.weather,
      timeOfDay: snapshot.time,
      turnNumber: null,
    });

    return { id };
  });

  // GET /game/:chatId/checkpoints
  // List all checkpoints for a chat.
  app.get("/:chatId/checkpoints", async (req) => {
    const { chatId } = req.params as { chatId: string };
    const checkpoints = createCheckpointService(app.db);
    return checkpoints.listForChat(chatId);
  });

  // DELETE /game/checkpoint/:id
  // Delete a specific checkpoint.
  app.delete("/checkpoint/:id", async (req) => {
    const { id } = req.params as { id: string };
    // Optional chatId keeps the lazy store from loading the whole table for a bare-id delete.
    const { chatId } = req.query as { chatId?: string };
    const checkpoints = createCheckpointService(app.db);
    await checkpoints.deleteById(id, typeof chatId === "string" && chatId ? chatId : undefined);
    return { ok: true };
  });

  // POST /game/checkpoint/load

  app.post("/checkpoint/load", async (req) => {
    const input = gameRouteCheckpointLoadSchema.parse(req.body);
    const checkpointSvc = createCheckpointService(app.db);
    const cp = await checkpointSvc.getById(input.checkpointId, input.chatId);
    if (!cp) throw new Error("Checkpoint not found");
    if (cp.chatId !== input.chatId) throw new Error("Checkpoint does not belong to this chat");

    // Stop can leave a reply awaiting recovery after the request passes the route hook.
    // Hold the queue from the fresh check through every restore write, including the anchor.
    // Both the experience and world writers take their own lock before the metadata queue.
    const capturedWorldEdits = parseJsonField<unknown>(cp.gameWorldEditsData, null);
    const restore = () =>
      withChatMetadataPatchQueue(input.chatId, () => restoreCheckpoint(input, cp, capturedWorldEdits));
    return withExperienceStateWriteLock(input.chatId, () =>
      capturedWorldEdits == null ? restore() : withWorldLock(`edits:${input.chatId}`, restore),
    );
  });

  async function restoreCheckpoint(
    input: z.infer<typeof gameRouteCheckpointLoadSchema>,
    cp: StoredCheckpointRow,
    capturedWorldEdits: unknown,
  ) {
    const stateStore = createGameStateStorage(app.db);
    const spatialStore = createSpatialContextStorage();
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");
    const metadata = parseMeta(chat.metadata);
    assertRoomGameSettled(metadata);
    const room = hostsLiveRoom(metadata) ? (metadata.multiplayer as MultiplayerStoredRoom) : undefined;
    if (room && Object.keys(recordOrEmpty(room.round?.submissions)).length)
      throw Object.assign(new Error("Finish the multiplayer round before loading a checkpoint."), { statusCode: 409 });

    // New checkpoints carry immutable copies because the live tracker rows can
    // still be edited after capture. Older checkpoints fall back to their row IDs.
    const snapshot =
      parseJsonField<NonNullable<Awaited<ReturnType<typeof stateStore.getById>>> | null>(cp.snapshotData, null) ??
      (await stateStore.getById(cp.snapshotId, input.chatId));
    if (!snapshot) throw new Error("Checkpoint snapshot was deleted and can no longer be restored");
    if (snapshot.chatId !== input.chatId) throw new Error("Checkpoint snapshot does not belong to this chat");
    const spatialSnapshot =
      parseJsonField<NonNullable<Awaited<ReturnType<typeof spatialStore.getById>>> | null>(
        cp.spatialSnapshotData,
        null,
      ) ?? (cp.spatialSnapshotId ? await spatialStore.getById(cp.spatialSnapshotId, input.chatId) : null);
    if (cp.spatialSnapshotId && !spatialSnapshot) {
      throw new Error("Checkpoint spatial snapshot was deleted and can no longer be restored");
    }
    if (spatialSnapshot && spatialSnapshot.chatId !== input.chatId) {
      throw new Error("Checkpoint spatial snapshot does not belong to this chat");
    }

    // Create a system message to mark the restore point
    const restoreMsg = await chats.createMessage({
      chatId: input.chatId,
      role: "system",
      characterId: null,
      content: `[Checkpoint restored: ${cp.label}]`,
      extra: {
        gameStateAnchor: "checkpoint_restore",
        checkpointId: cp.id,
      },
    });
    if (!restoreMsg) throw new Error("Failed to create restore message");

    // Clone the snapshot state onto the new message, preserving tracker field
    // locks and manual overrides so they keep protecting fields after a restore.
    // Tolerant parse: malformed JSON must not throw after the restore message is
    // already created, and an object value (not a string) must not be dropped.
    if (spatialSnapshot) {
      await spatialStore.replaceAtAnchor({
        chatId: input.chatId,
        messageId: restoreMsg.id,
        swipeIndex: 0,
        currentLocationId: spatialSnapshot.currentLocationId,
        definitionRevision: spatialSnapshot.definitionRevision,
        source: "definition_repair",
        transitionCommandId: null,
        transitionPayloadHash: null,
      });
    }
    const ownerSpatialProjection = await resolveOwnerSpatialProjection(
      input.chatId,
      {
        exactAnchor: { messageId: restoreMsg.id, swipeIndex: 0 },
      },
      chat.metadata,
    );
    const manualOverrides = parseJsonField<Record<string, string> | null>(snapshot.manualOverrides, null);
    if (manualOverrides && ownerSpatialProjection?.ownerMode === "game") {
      delete manualOverrides.location;
    }
    await stateStore.create(
      {
        chatId: input.chatId,
        messageId: restoreMsg.id,
        swipeIndex: 0,
        date: snapshot.date,
        time: snapshot.time,
        location:
          ownerSpatialProjection?.ownerMode === "game"
            ? formatOwnerSpatialBreadcrumb(ownerSpatialProjection)
            : snapshot.location,
        weather: snapshot.weather,
        temperature: snapshot.temperature,
        worldCustomFields: normalizeWorldCustomFields(parseJsonField(snapshot.worldCustomFields, [])),
        presentCharacters: parseJsonField(snapshot.presentCharacters, []),
        recentEvents: parseJsonField(snapshot.recentEvents, []),
        playerStats: parseJsonField(snapshot.playerStats, null),
        personaStats: parseJsonField(snapshot.personaStats, null),
        fieldLocks: parseTrackerFieldLocks(snapshot.fieldLocks),
        hiddenTrackerFields: parseTrackerHiddenFields(snapshot.hiddenTrackerFields),
        // Restoring a checkpoint restores the sheets as they stood then, spent slots included.
        rulesetLive: parseStoredRulesetLive(snapshot.rulesetLive),
        rulesetClocks: parseStoredRulesetClocks(snapshot.rulesetClocks),
        committed: true,
      },
      manualOverrides,
    );

    // #5077/#5102: engine-state snapshots (turn-games and game-surface Experiences) are anchored
    // per (message, swipe) INDEPENDENTLY of the game/spatial snapshots the checkpoint captures, so
    // checkpoints never carried them and a load left an active game on its post-checkpoint state.
    // Restore clones the blobs the checkpoint captured BY VALUE at create time (engineStateData —
    // one per gameType) onto the restore anchor, so getTurnGameView / the experience-state GET —
    // via the shared resolver's checkpoint_restore rule — rewind too. The pre-#5102 createdAt
    // re-lookup remains only for checkpoints created before engineStateData existed; it is invalid
    // for any writer that delete-recreates one anchor (experience saves, silent turn games),
    // whose row timestamps move PAST the checkpoint.
    const engineStore = createGameEngineStateStorage(app.db);
    const capturedEngineStates: CapturedEngineState[] = (() => {
      if (!cp.engineStateData) return [];
      try {
        const parsed = JSON.parse(cp.engineStateData);
        return Array.isArray(parsed)
          ? parsed.filter(
              (entry): entry is CapturedEngineState =>
                !!entry && typeof entry.gameType === "string" && typeof entry.state === "string",
            )
          : [];
      } catch (err) {
        // Corrupt capture: fall through to the legacy re-lookup below rather than
        // silently leaving the game on its post-checkpoint state.
        logger.error(
          err,
          "Unparseable checkpoint engineStateData for chat %s; using the legacy restore lookup",
          input.chatId,
        );
        return [];
      }
    })();
    // #5406: a restored row gets a FRESH ordinal, never the captured one. Reusing the captured
    // value would hand the same number out twice, and semantically the restore IS the newest
    // write to the experience store — which is exactly what stops a boot comparison from
    // deciding a stale chat-metadata copy (whose mirror kept advancing while the player was on
    // a later turn) is newer than the world the user just restored.
    //
    // The whole block runs inside the experience-state write lock, the same one the PUT holds.
    // Outside it, an autosave PUT landing at the restore anchor can allocate a HIGHER ordinal
    // than the restore and still lose the delete-then-insert race, leaving the surviving row
    // carrying the lower number — at which point the next boot comparison prefers the stale
    // chat-metadata copy and resurrects the pre-restore world, the exact clobber #5406 exists
    // to prevent. The restore already holds the metadata queue when allocating each ordinal.
    {
      // Only experience rows are ordered: a turn-game keeps a single store, so it has nothing to
      // compare against and its rows stay null (see game_engine_state.writeOrdinal).
      const restoreOrdinal = async (gameType: string) =>
        gameType.startsWith(EXPERIENCE_GAME_TYPE_PREFIX)
          ? await chats.allocateWriteOrdinal(input.chatId, { metadataQueueHeld: true })
          : null;
      if (capturedEngineStates.length > 0) {
        for (const captured of capturedEngineStates) {
          // Restore clones take the same monotonic stamp as the save/import family (#5405) —
          // an unstamped now() here could tie a concurrent save in the same millisecond,
          // and ties resolve differently in-process vs after a shard reload, so the NEXT
          // checkpoint's capture could flip between the restored blob and the newer save
          // across a restart.
          await engineStore.create({
            chatId: input.chatId,
            messageId: restoreMsg.id,
            swipeIndex: 0,
            gameType: captured.gameType,
            schemaVersion: typeof captured.schemaVersion === "number" ? captured.schemaVersion : 1,
            state: captured.state,
            committed: true,
            writeOrdinal: await restoreOrdinal(captured.gameType),
            createdAt: new Date(
              experienceStateStampBase(await engineStore.getLatest(input.chatId, captured.gameType)),
            ).toISOString(),
          });
        }
      } else {
        // No usable capture (pre-#5102 checkpoint, empty chat at capture time, or a
        // corrupt blob): the createdAt re-lookup is strictly better than nothing.
        const cpEngineRow = await engineStore.getLatestAtOrBefore(input.chatId, cp.createdAt);
        if (cpEngineRow) {
          await engineStore.create({
            chatId: input.chatId,
            messageId: restoreMsg.id,
            swipeIndex: 0,
            gameType: cpEngineRow.gameType,
            schemaVersion: cpEngineRow.schemaVersion,
            state: cpEngineRow.state,
            committed: true,
            writeOrdinal: await restoreOrdinal(cpEngineRow.gameType),
            // Stamped like every other writer in the family (#5418) — this branch was the
            // last unstamped one. An unstamped now() can land INSIDE the future window a
            // stamped burst legitimately runs ahead by (a full import stamps up to ~99 ms
            // past the clock), sorting the restored row BEHIND rows it supersedes for
            // getLatest, the anchor-cap prune, and the next checkpoint's capture lookup —
            // and, on experience rows, disagreeing with the fresh writeOrdinal above.
            // Unlike the captured branch this can stamp a TURN-GAME row: consistent (the
            // restore is genuinely the namespace's newest write), and in a namespace no
            // stamped writer ever touched the base collapses to plain now().
            createdAt: new Date(
              experienceStateStampBase(await engineStore.getLatest(input.chatId, cpEngineRow.gameType)),
            ).toISOString(),
          });
        }
      }
    }

    // Restore chat metadata fields from checkpoint: the game's own keys it captured (#7742), and the
    // active state. A checkpoint from before gameMetadataData leaves those keys as they are, as before.
    const capturedGameMetadata = parseJsonField<Record<string, unknown> | null>(cp.gameMetadataData, null);
    const restoresGameMetadata =
      !!capturedGameMetadata && typeof capturedGameMetadata === "object" && !Array.isArray(capturedGameMetadata);
    // #7783: the world's hand-edits layer comes back in the same queued write, so the story this
    // load restores and the edits it restores are put back together (a pair captured together
    // fits). It goes through the checks and the snapshot re-save of PUT /world/edits, never a
    // direct write to gameWorld; a capture from before the field leaves the layer as it is.
    let worldEditsWrite: { previous: unknown } | null = null;
    let worldEditsRefusal: string | null = null;
    const restorePatch = (current: Record<string, unknown>): Record<string, unknown> => {
      const patch: Record<string, unknown> = {
        ...(restoresGameMetadata ? buildCheckpointGameMetadataRestore(capturedGameMetadata, current) : {}),
        ...(cp.gameState ? { gameActiveState: cp.gameState as GameActiveState } : {}),
        ...(room && { multiplayer: { ...room, revision: room.revision + 1 } }),
      };
      // Checkpoints do not rewind session status. Keep a concluded party's history with it, even after Stop.
      if (current.gameSessionStatus === "concluded" && recordOrEmpty(current.multiplayer).role === "host")
        delete patch.gamePreviousSessionSummaries;
      if (capturedWorldEdits == null) return patch;
      // Checked against the metadata this load produces, the restored story included.
      const restored = buildCheckpointWorldEditsRestore(capturedWorldEdits, { ...current, ...patch });
      if (restored.refusal) {
        worldEditsRefusal = restored.refusal;
        return patch;
      }
      if (!restored.patch) return patch;
      worldEditsWrite = { previous: current.gameWorld };
      return { ...patch, ...restored.patch };
    };
    // The chat's characterIds column holds the party's library members, and session start trusts it
    // over gamePartyCharacterIds. So the load puts back the list it had at the save, in the same
    // queued write, or a member recruited after the save would come back at the next session.
    const capturedCharacterIds = parseJsonField<unknown>(cp.chatCharacterIdsData, null);
    const opts = { metadataQueueHeld: true };
    const applyRestore = async (storage: ReturnType<typeof createChatsStorage>) =>
      restoresGameMetadata && Array.isArray(capturedCharacterIds)
        ? await storage.patchMetadataWithCharacterIds(
            input.chatId,
            (current) => ({
              metadata: restorePatch(current),
              characterIds: readCheckpointCharacterIds(capturedCharacterIds),
            }),
            opts,
          )
        : cp.gameState || restoresGameMetadata || capturedWorldEdits != null || room
          ? await storage.patchMetadata(input.chatId, (current) => ({ ...restorePatch(current) }), opts)
          : null;
    // One save of a chat's edits at a time, the same lock PUT /world/edits holds — and the metadata
    // restore and the snapshot it implies are one transaction: a load that fails halfway must not
    // leave the restored story beside the snapshot of the world it replaced. The metadata queue is
    // taken before the transaction, the order chats.storage documents, and the patch runs with it
    // held so the write never waits on a queue the transaction is already serialising.
    if (capturedWorldEdits == null) await applyRestore(chats);
    else
      await app.db.transaction(async (tx) => {
        const saved = await applyRestore(createChatsStorage(tx));
        // Assigned only inside the queued updater, so read through a typed local.
        const worldEditsWritten = worldEditsWrite as { previous: unknown } | null;
        if (worldEditsWritten && saved) {
          await saveGameWorldSnapshot(tx, input.chatId, parseMeta(saved.metadata));
        }
      });
    const worldEditsSkip = worldEditsRefusal as string | null;
    if (worldEditsSkip) {
      // The load still restores everything else; only the layer is left as it is.
      logger.warn("[game/checkpoint] %s: World Edits not restored: %s", input.chatId, worldEditsSkip);
    }

    if (room) options.roomSessions?.gameChanged(input.chatId);
    return { ok: true, messageId: restoreMsg.id };
  }
}
