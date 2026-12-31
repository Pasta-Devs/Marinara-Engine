// Retry Agents (#10605): applying a retry's results to the chat, as a fresh reply's agents would.
import { configuredPersonaPools } from "../../agents/persona-stat-bars.js";
import type { DB } from "../../../db/connection.js";
import { logger, logDebugOverride } from "../../../lib/logger.js";
import {
  findImageStyleProfile,
  type AgentContext,
  type SourceMessageRef,
  type AgentResult,
  buildChatImageGenerationRecord,
  removeCopiedPromptGuidance,
} from "@marinara-engine/shared";
import { fingerprintChatSummary } from "../../prompt/chat-summary-fingerprint.js";
import { createAgentsStorage } from "../../storage/agents.storage.js";
import { createCharactersStorage } from "../../storage/characters.storage.js";
import { createChatsStorage } from "../../storage/chats.storage.js";
import { createConnectionsStorage } from "../../storage/connections.storage.js";
import {
  animateGalleryImage,
  generateRoleplayClip,
  roleplayVideoFirstFrame,
} from "../../video/chat-video-generation.js";
import { attachVideoToMessage, buildChatVideoAttachment } from "../../video/chat-video-messages.js";
import { createRoleplayClipTools, resolveIllustratorVideoOffer } from "../../video/roleplay-illustrator-clips.js";
import { createCharacterGalleryStorage } from "../../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../../storage/persona-gallery.storage.js";
import { findLastUserMessageIdBefore } from "../message-history.js";
import { storyScenesOf } from "../text-rewrite-safety.js";
import {
  resolveConnectionImageDefaults,
  resolveConnectionImageQuality,
} from "../../image/image-generation-defaults.js";
import { loadImageGenerationUserSettings, resolveIllustratorImageSize } from "../../image/image-generation-settings.js";
import { compileImagePrompt } from "../../image/image-prompt-compiler.js";
import {
  resolveSpatialLocationReferenceImage,
  SPATIAL_LOCATION_REFERENCE_PROMPT_LINE,
} from "../../image/spatial-location-reference.js";
import {
  assembleReferencePictures,
  referenceRoleOf,
  lorebookPictures,
  recordedReferenceIds,
  referencePictureRoom,
} from "../../image/reference-budget.js";
import { persistGeneratedImageToEntityGalleries } from "../../image/generated-image-entity-gallery.js";
import { resolveImageConnectionFallback, resolveReferenceImageConnection } from "../media-connection-fallback.js";
import { readLorebookReferenceImages } from "../lorebook-image-prompt.js";
import type { GenerationFallbackNotifier } from "../fallback-notification.js";
import { createReplyFallbackNotifier } from "../../../routes/generate/fallback-notification.js";
import { mediaProviderLanesEnabled } from "../../image/image-generation-queue.js";
import { generateIllustratorImageVariants } from "../../image/illustrator-image-variants.js";
import { createPendingGalleryImages, generatedGalleryPictureDataUrl } from "../../image/gallery-image-generation.js";
import {
  imageConnectionTakesEntryPictures,
  illustratorReferencePictures,
  writtenStyleApplies,
} from "../../image/writer-reference-pictures.js";
import {
  generateCheckedPicture,
  normalizePictureCheckMode,
  parsePictureCheckLines,
  resolvePictureDecisionBackend,
  type PictureCheckLine,
} from "../../decision/picture-decisions.js";
import {
  buildIllustratorAppearanceAppendix,
  personaEntityId,
  readCharacterPrompts,
  readIllustratorImageAppearanceOverride,
  writtenCaptionLimit,
} from "../../image/character-prompts.js";
import { resolveImagePromptReviewSize } from "../../image/image-prompt-review.js";
import {
  resolveIllustratorPromptSubmission,
  type IllustratorPromptReviewOverride,
} from "../../image/illustrator-prompt-review.js";
import { createGameStateStorage } from "../../storage/game-state.storage.js";
import { createLorebooksStorage } from "../../storage/lorebooks.storage.js";
import {
  BACKGROUND_CHOICE_NOTE_KEY,
  LOCATION_BACKGROUND_PIN_SHOWN_KEY,
  backgroundTimeOfDay,
} from "@marinara-engine/shared";
import {
  illustratorTimeVersionsEnabled,
  illustratorWeatherVersionsEnabled,
} from "../illustrator-background-generation.js";
import {
  loadGalleryBackgroundPins,
  locationBackgroundPinsApply,
  pinnedSceneBackground,
} from "../location-background-pins.js";
import {
  formatOwnerSpatialBreadcrumb,
  projectGameSnapshotLocation,
  resolveOwnerSpatialProjection,
} from "../../spatial-context/projection.js";
import { parseExtra, parseGameStateRow, parseJsonField } from "../../../routes/generate/generate-route-utils.js";
import { isDebugAgentsEnabled } from "../../../config/runtime-config.js";
import { sendSseEvent } from "../../../routes/generate/sse.js";
import {
  buildIllustratorPromptSources,
  suppressesReferencePromptLine,
  mergeIllustratorNegativePrompt,
  illustratorPromptTemplateOwnsComposition,
  resolveIllustratorCharacterReferences,
} from "../../../routes/generate/illustrator-references.js";
import { needsForcedSnapshotFallback, resolveCustomAgentStyleProfileId } from "../custom-agent-image-settings.js";
import {
  generateIllustratorSceneBackground,
  illustratorBackgroundGenerationEnabled,
  illustratorRequestedBackground,
  illustratorTrackerLocationChanged,
  parseIllustratorBackgroundPlan,
  previewIllustratorSceneBackground,
  resolveIllustratorImageConnectionId,
} from "../illustrator-background-generation.js";
import { readManualIllustratorPickedCast } from "../illustrator-manual-prompt-generation.js";
import {
  isExclusiveIllustratorRetryTarget,
  shouldRetryIllustratorTarget,
  type IllustratorRetryTarget,
} from "../illustrator-retry-targets.js";
import { normalizeContextInjections } from "../../../routes/generate/agent-normalizers.js";
import {
  generateTrackerPortrait,
  trackerPortraitRewriteOption,
  trackerPortraitStyleProfileId,
} from "../../image/tracker-portrait.js";
import type { GameNpc } from "@marinara-engine/shared";
import {
  applyAgentResultEffect,
  personaWardrobeOwner,
  type AgentResultEffectOrigin,
  type BackgroundEffectTarget,
  type LorebookEffectTarget,
  type SpriteEffectTarget,
  type TrackerEffectTarget,
} from "../agent-result-effects/index.js";
import { loadCharacterPromptInfo } from "../character-prompt-context.js";
import { parseJsonRecord } from "../../../utils/large-json.js";
import {
  type ResolvedRetryAgent,
  type RetryLorebookEffectStatus,
  createRetryLorebookReembedder,
  findRetryResultAgent,
  customAgentCanApplyRetryResult,
  customAgentCanEmitRetryResult,
} from "./retry-agent-resolution.js";
import { retryLorebookImageEntries, retryIllustratorClipCast, readRetryTextRewrite } from "./retry-agent-execution.js";
import { describeDrawnBy, describeReviewReferences } from "../../image/review-references.js";
import { resolveImagePromptWriterInstructions } from "../image-prompt-instructions.js";

export async function applyRetryResultEffects(args: {
  db: DB;
  origin?: AgentResultEffectOrigin;
  strict?: boolean;
  /** The quests in the results are the whole list (a tracker backfill that replaces the old values). */
  replaceQuests?: boolean;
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
    db,
    origin = "retry",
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
  const chats = createChatsStorage(db);
  const agentsStore = createAgentsStorage(db);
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
    db,
    personaStats: agentContext.persona?.personaStats,
    personaPools: configuredPersonaPools(agentContext.persona?.rpgStats),
    personaCustomFields: agentContext.persona?.customFields,
    personaWardrobe: personaWardrobeOwner(agentContext.persona),
    replaceQuests: args.replaceQuests,
    canEditTrackers: (trackerResult) => customAgentCanApplyRetryResult(trackerResult, resolvedAgents, "edit_trackers"),
    loadSnapshot: loadRetryTargetGameStateSnapshot,
    emitGameStatePatch: (patch) => sendSseEvent(reply, { type: "game_state_patch", data: patch }),
    characters: {
      cards: agentContext.characters,
      loadInactiveCards: () => {
        const activeIds = new Set(agentContext.characters.map((character) => character.id));
        return loadCharacterPromptInfo({
          chars,
          characterIds: parseJsonField<string[]>(chat.characterIds, []).filter((id) => !activeIds.has(id)),
          chatMode: chat.mode,
          chatId,
        });
      },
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
          db,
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
            characterGallery: createCharacterGalleryStorage(db),
            personaGallery: createPersonaGalleryStorage(db),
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
    revectorizeEntry: createRetryLorebookReembedder(db, chat, chatMeta, signal),
    signal,
    onStatus: onLorebookEffectStatus,
  };
  // A game reply's scenes shown as written, which no rewrite may change.
  const engineScenes =
    chat?.mode === "game"
      ? storyScenesOf(retryMessageId ? (await chats.getMessage(retryMessageId))?.extra : null)
      : null;
  const strict = args.strict ? { afterAll: [] as Array<() => void> } : undefined;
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
      origin,
      strict,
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
          let chosenConnection = imageConnectionOverride ? await conns.getWithKey(imageConnectionOverride) : null;
          assertRetryActive();
          if (imageConnectionOverride && !chosenConnection) {
            logger.warn(
              "[retry-agents] Illustrator image connection %s could not be resolved; falling back to the default Images connection",
              imageConnectionOverride,
            );
          }
          chosenConnection ??= await conns.getDefaultForImageGeneration();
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
                db,
                chat,
                chatMeta: chatMeta,
                chatId,
                characterNames: agentContext.characters.map((character) => character.name),
                cast: () => clipCast,
                charactersStore: chars,
                characterGallery: createCharacterGalleryStorage(db),
                personaGallery: createPersonaGalleryStorage(db),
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
                  createChatsStorage(db),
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
          const clipOnlyFrame = clipsOnly ? roleplayVideoFirstFrame(chatMeta, Boolean(chosenConnection)) : "picture";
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
              const video = await generateRoleplayClip(db, {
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
          } else if (chosenConnection) {
            assertRetryActive();
            const { createGalleryStorage } = await import("../../storage/gallery.storage.js");
            assertRetryActive();
            const galleryStore = createGalleryStorage(db);
            const notifyImageFallback = createReplyFallbackNotifier(reply);

            const chatMeta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
            // As on a live turn: the reference pictures come first, since they decide which connection draws (#12129).
            const referenceConnection = await resolveReferenceImageConnection(conns, chosenConnection);
            assertRetryActive();
            // Collect optional character visual context. Prefer avatar portraits
            // for references, then fall back to full-body sprites.
            const subjectOnly = illustratorPromptReviewOverride?.subjectOnly === true;
            const {
              avatarReferencesOn,
              imageModelGetsReferences,
              include: includeReferences,
            } = illustratorReferencePictures({
              chatMeta,
              agentSettings: imagePromptAgent?.resolved.settings,
              imageConnection: referenceConnection,
              usesChatSettings: usesChatIllustratorSettings,
            });
            const spatialLocationReferenceImage = subjectOnly
              ? null
              : await resolveSpatialLocationReferenceImage({
                  db,
                  chatId,
                  projection:
                    retryOwnerSpatialProjection?.ownerMode === "roleplay" ? retryOwnerSpatialProjection : null,
                });
            assertRetryActive();
            let referenceImages: string[] | undefined;
            let referenceRoles: ReturnType<typeof referenceRoleOf>[] | undefined;
            const referenceRoom = referencePictureRoom(resolveConnectionImageDefaults(referenceConnection));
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
              characterGallery: createCharacterGalleryStorage(db),
              personaGallery: createPersonaGalleryStorage(db),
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
              includeReferenceImages: includeReferences,
              includePersonaWhenMentionedInPrompt: subjectOnly,
              ...(pickedCast ? { inferCharactersFromPrompt: false } : {}),
              includeWardrobeExtras: imageConnectionTakesEntryPictures(referenceConnection),
              // A reference budget picks among all of them (#10227); without one the location keeps a slot.
              maxReferences: spatialLocationReferenceImage && referenceRoom === null ? 5 : 6,
            });
            assertRetryActive();
            // Location, cast, then activated entries' pictures in what the cap leaves (#9698), where the connection
            // takes them; a NovelAI reference budget drops the least useful first (#10227). The stored scan does not
            // record which Outlets were used, so Outlet pictures stay out of a retry. "Reference pictures go to"
            // shows, and holds back lorebook pictures, only with avatar references on.
            const references = await assembleReferencePictures({
              location: spatialLocationReferenceImage,
              cast: referenceResolution.referencePictures,
              readLorebook:
                !subjectOnly &&
                (!avatarReferencesOn || imageModelGetsReferences) &&
                imageConnectionTakesEntryPictures(referenceConnection)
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
            if (references.images.length > 0) {
              referenceImages = references.images;
              referenceRoles = references.roles;
            }

            const imgConnFull = references.images.length > 0 ? referenceConnection : chosenConnection;
            // The writer ran before that was known and wrote for this one (resolveWriterImageConnection).
            const writerConnection =
              avatarReferencesOn && imageModelGetsReferences ? referenceConnection : chosenConnection;

            const imgModel = imgConnFull.model || "";
            const characterPromptLimit = writtenCaptionLimit(imgConnFull, writerConnection);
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
            const imageSettings = await loadImageGenerationUserSettings(db);
            assertRetryActive();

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
              resolveImagePromptWriterInstructions(writerConnection),
            ];
            // A style that was only the copied Style text is dropped; the prompt keeps the subject.
            const promptMode = findImageStyleProfile(
              imageSettings.styleProfiles,
              styleProfileId || imageDefaults?.styleProfileId,
            ).promptMode;
            // The writer's style was written for its connection's Style Profile; a drawing connection with another one
            // uses its own instead.
            const writerStyleApplies = writtenStyleApplies(styleProfileId, writerConnection, imgConnFull);
            const writerStyle = writerStyleApplies
              ? removeCopiedPromptGuidance(style, writerGuidance, { allowEmpty: true, promptMode })
              : "";
            const writerPrompt = removeCopiedPromptGuidance(imagePrompt, writerGuidance, { promptMode });
            const writerSources = buildIllustratorPromptSources({
              gameArtStylePrompt,
              generatedStyle: writerStyle,
              imagePrompt: writerPrompt,
              imagePositivePrompt,
              promptMode,
            });
            let fullPrompt = writerSources.prompt;
            const requestedNegativePrompt = [negativePrompt, savedNegativePrompt].filter(Boolean).join(", ");

            // A typed prompt has no writer to describe who is in it, so the named cast's look always comes along.
            const includeCharacterAppearance =
              subjectOnly ||
              (usesChatIllustratorSettings && typeof chatMeta.illustratorIncludeCharacterAppearance === "boolean"
                ? chatMeta.illustratorIncludeCharacterAppearance
                : imagePromptAgent?.resolved.settings?.includeCharacterAppearance === true);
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

            const compiledPrompt = compileImagePrompt({
              kind: "illustration",
              prompt: fullPrompt,
              negativePrompt: requestedNegativePrompt || undefined,
              styleProfiles: imageSettings.styleProfiles,
              styleProfileId,
              imageDefaults,
              generatedStyle: writerSources.generatedStyle,
              omitProfileStyleText:
                writerStyleApplies &&
                (illData._styleProfileInstructionApplied === true ||
                  typeof agentContext.memory._illustratorImageStyleInstruction === "string"),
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
                    writerStyleApplies &&
                    (illData._styleProfileInstructionApplied === true ||
                      typeof agentContext.memory._illustratorImageStyleInstruction === "string"),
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
                  ...(includeReferences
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
              pictureCheckMode === "off" ? null : await resolvePictureDecisionBackend(db, agentContext.signal);
            // A reviewed prompt can leave out what the written one asked for.
            const pictureDescription = illustratorPromptReviewOverride?.prompt.trim() || writerPrompt.trim();
            const pictureCheckLines: PictureCheckLine[] = [
              ...(pictureDescription
                ? [{ statement: `The picture matches this description: ${pictureDescription}` }]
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
                        debugMode: debugOverrideEnabled,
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
                  ...(includeReferences
                    ? recordedReferenceIds(
                        references,
                        { characterIds: referenceResolution.characterIds, personaId: referenceResolution.personaId },
                        referenceRoom,
                        includeReferences === "sheets",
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
                characterGallery: createCharacterGalleryStorage(db),
                personaGallery: createPersonaGalleryStorage(db),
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
                if (retryMessageId) {
                  const chatsDb = createChatsStorage(db);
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
                    ? await animateGalleryImage(db, {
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
                    : await generateRoleplayClip(db, {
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
            logger.info("[retry-agents] Illustrator generated %d image(s)", imageResults.length);
            logDebugOverride(
              debugMode || isDebugAgentsEnabled(),
              "[debug/retry-agents/illustrator] image reason: %s",
              (illData.reason as string | undefined) ?? imagePrompt,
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
  for (const start of strict?.afterAll ?? []) start();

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
        db,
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
