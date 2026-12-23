// Game: a scene's pictures (#10605): which NPC portraits, backgrounds and illustrations a scene still needs, and
// generating them.
import { z } from "zod";
import {
  gameRouteGenerateAssetsSchema,
  resolveGameSetupArtStylePrompt,
  type SceneIllustrationRequest,
  gameArtFamily,
  type GameNpc,
  worldAssetsForFamily,
  normalizeIllustratorImagesPerGeneration,
  buildChatImageGenerationRecord,
} from "@marinara-engine/shared";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { parseMeta, gameChatCardIds, parseChatCharacterIds } from "./game-chat-records.js";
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
} from "./game-image-prompts.js";
import { loadImageGenerationUserSettings, type ImageGenerationSize } from "../image/image-generation-settings.js";
import { resolveConnectionImageDefaults, resolveConnectionImageQuality } from "../image/image-generation-defaults.js";
import { resolveImagePromptReviewSize } from "../image/image-prompt-review.js";
import { createPromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import { compactImagePromptInstructions } from "../sidecar/scene-analyzer.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { logger, logDebugOverride, debugJson } from "../../lib/logger.js";
import { npcStoryProfilesForReview, npcStoryProfilesFromRequest } from "./npc-story-profile.js";
import {
  buildBackgroundProviderPrompt,
  resolveSceneIllustrationReferenceImageLimit,
  buildSceneIllustrationProviderPrompt,
  buildNpcPortraitProviderPrompt,
  generateBackground,
  generateSceneIllustration,
  generateNpcPortrait,
} from "./game-asset-generation.js";
import {
  currentGameSessionNumber,
  isIllustrationAllowed,
  emptyIllustrationCharacterAssetMaps,
  createIllustrationAppearanceResolver,
  addRequestedCharacterIllustrationAssets,
  addChatPersonaIllustrationAssets,
  collectIllustrationCharacterAssets,
  buildGameIllustratorAppearanceContextBlock,
} from "./game-illustration-assets.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { resolveOwnerSpatialProjection } from "../spatial-context/projection.js";
import {
  resolveSpatialLocationReferenceImage,
  mergeSpatialLocationReferenceImages,
} from "../image/spatial-location-reference.js";
import { normalizeJournalMatch } from "./journal.service.js";
import {
  addExistingNpcAvatar,
  buildNpcAvatarUrl,
  findNpcRecordByName,
  findRecordByName,
  resolveNpcPortraitAppearance,
  buildGeneratedNpcAvatarEntries,
  upsertGameNpcAvatarEntries,
} from "./scene-asset-npcs.js";
import { parseStoredJson } from "./jsonish.js";
import { findCharAvatarFuzzy } from "./npc-avatar-utils.js";
import { normalizeCharacterLookupName } from "./name-normalization.js";
import { trimmedStringOrNull } from "../../utils/large-json.js";
import {
  GAME_ASSET_PORTRAIT_CONCURRENCY,
  type ResponseAbortSignal,
  GAME_ASSET_GENERATION_TIMEOUT_MS,
  acquireGameAssetGenerationLock,
} from "./game-generation-runtime.js";
import { resolveImageConnectionFallback } from "../generation/media-connection-fallback.js";
import { getAssetManifest } from "./asset-manifest.service.js";
import { addGeneratedIllustrationToGallery } from "./game-scene-media.js";
import type { DB } from "../../db/connection.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { createGameMetaLoaders } from "./game-meta-loaders.js";

export function createGameAssets(db: DB) {
  const characterGallery = createCharacterGalleryStorage(db);

  const personaGallery = createPersonaGalleryStorage(db);

  const { loadGameAvatarLookup } = createGameMetaLoaders(db);

  const previewGameAssets = async (input: z.infer<typeof gameRouteGenerateAssetsSchema>) => {
    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);
    const agents = createAgentsStorage(db);

    const chat = await chats.getById(input.chatId);
    if (!chat) throw new Error("Chat not found");

    const meta = parseMeta(chat.metadata);
    const enableGen = !!meta.enableSpriteGeneration;
    const backgroundGenerationEnabled = meta.gameStoryboardViewerDisplayMode !== "background";
    const imgConnId = await resolveGameImageConnectionId(meta, agents);
    if (!enableGen || !imgConnId) return { items: [] };

    const imgConn = await connections.getWithKey(imgConnId);
    if (!imgConn) return { items: [] };

    const imageSettings = await loadImageGenerationUserSettings(db);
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
    const promptOverridesStorage = createPromptOverridesStorage(db);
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
    const latestImageState = await createGameStateStorage(db)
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
        const charStore = createCharactersStorage(db);
        // The library plus the chat's own cards, so a party member moved to Personas keeps its references.
        const allChars = await charStore.listIncluding(gameChatCardIds(chat, meta));
        const illustrationCharacterAssets = emptyIllustrationCharacterAssetMaps();
        const resolveAppearance = createIllustrationAppearanceResolver({
          db: db,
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
        const appearanceContextAssets = await collectIllustrationCharacterAssets({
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
          imageConnection: imgConn,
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
          db: db,
          chatId: input.chatId,
          projection: ownerSpatialProjection?.ownerMode === "game" ? ownerSpatialProjection : null,
        });
        const characterIllustrationAssets = await collectIllustrationCharacterAssets({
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
        await addExistingNpcAvatar(existingNpcAvatarByName, currentNpc.name, currentNpc.avatarUrl);
      }

      const latestState = await createGameStateStorage(db).getLatest(input.chatId);
      const presentCharacters = parseStoredJson<Array<Record<string, unknown>>>(latestState?.presentCharacters) ?? [];
      for (const presentCharacter of presentCharacters) {
        await addExistingNpcAvatar(existingNpcAvatarByName, presentCharacter.name, presentCharacter.avatarPath);
      }

      for (const npc of input.npcsNeedingAvatars) {
        const generatedAvatarUrl = buildNpcAvatarUrl(input.chatId, npc.name);
        await addExistingNpcAvatar(existingNpcAvatarByName, npc.name, generatedAvatarUrl);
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
  };

  const generateGameAssets = async (
    input: z.infer<typeof gameRouteGenerateAssetsSchema>,
    abortSignal: ResponseAbortSignal,
  ) => {
    const assetAbortSignal = abortSignal(GAME_ASSET_GENERATION_TIMEOUT_MS, "Game asset generation");
    const releaseAssetGeneration = await acquireGameAssetGenerationLock(input.chatId, assetAbortSignal);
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
      const latestImageState = await createGameStateStorage(db)
        .getLatest(input.chatId)
        .catch(() => null);
      const latestTurnNarration =
        meta.gameImageDynamicPromptEnabled === true
          ? selectLatestGameTurnNarration(await chats.listMessages(input.chatId))
          : null;
      const imageSettings = await loadImageGenerationUserSettings(db);
      const backgroundSize: ImageGenerationSize = input.imageSizes?.background ?? imageSettings.background;
      const portraitSize: ImageGenerationSize = input.imageSizes?.portrait ?? imageSettings.portrait;
      const styleProfiles = imageSettings.styleProfiles;
      const promptOverridesStorage = createPromptOverridesStorage(db);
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
          const charStore = createCharactersStorage(db);
          // The library plus the chat's own cards, so a party member moved to Personas keeps its references.
          const allChars = await charStore.listIncluding(gameChatCardIds(chat, meta));
          const illustrationCharacterAssets = emptyIllustrationCharacterAssetMaps();
          const resolveAppearance = createIllustrationAppearanceResolver({
            db: db,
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
          const appearanceContextAssets = await collectIllustrationCharacterAssets({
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
            imageConnection: imgConn,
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
            db: db,
            chatId: input.chatId,
            projection: ownerSpatialProjection?.ownerMode === "game" ? ownerSpatialProjection : null,
          });
          const characterIllustrationAssets = await collectIllustrationCharacterAssets({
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
          await addExistingNpcAvatar(existingNpcAvatarByName, currentNpc.name, currentNpc.avatarUrl);
        }

        const latestState = await createGameStateStorage(db).getLatest(input.chatId);
        const presentCharacters = parseStoredJson<Array<Record<string, unknown>>>(latestState?.presentCharacters) ?? [];
        for (const presentCharacter of presentCharacters) {
          await addExistingNpcAvatar(existingNpcAvatarByName, presentCharacter.name, presentCharacter.avatarPath);
        }

        for (const npc of input.npcsNeedingAvatars) {
          const generatedAvatarUrl = buildNpcAvatarUrl(input.chatId, npc.name);
          await addExistingNpcAvatar(existingNpcAvatarByName, npc.name, generatedAvatarUrl);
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
  };

  return { previewGameAssets, generateGameAssets };
}
