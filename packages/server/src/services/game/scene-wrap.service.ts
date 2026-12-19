// Game: wrapping up a scene (#10605): the model's analysis of the GM's narration and the assets it calls for.
import { resolveImagePromptWriterInstructions } from "../generation/image-prompt-instructions.js";
import { z } from "zod";
import {
  gameRouteSceneWrapSchema,
  resolveGameSetupArtStylePrompt,
  extractLeadingThinkingBlocks,
  scoreMusic,
  type GameActiveState,
  musicAreaSlug,
  gameArtFamily,
  scoreAmbient,
  type SceneIllustrationRequest,
  type GameNpc,
} from "@marinara-engine/shared";
import {
  type ResponseAbortSignal,
  resolveConnection,
  resolveStoredGameGenerationParameters,
  inheritsChatGenerationParameters,
  createGameMainProvider,
  gameGenOptions,
  runGameChatComplete,
  runGameChatStream,
} from "./game-generation-runtime.js";
import { isDebugAgentsEnabled, getChatGenerationTimeoutMs } from "../../config/runtime-config.js";
import { logger, logDebugOverride, debugJson } from "../../lib/logger.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { parseMeta, parseJSON, parseChatCharacterIds } from "./game-chat-records.js";
import { resolveGameImageConnectionId } from "./game-image-prompts.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import {
  compactImagePromptInstructions,
  type SceneAnalyzerContext,
  buildSceneAnalyzerSystemPrompt,
  buildSceneAnalyzerUserPrompt,
} from "../sidecar/scene-analyzer.js";
import { currentGameSessionNumber, isIllustrationAllowed } from "./game-illustration-assets.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { type PostProcessContext, postProcessSceneResult } from "../sidecar/scene-postprocess.js";
import { getAssetManifest } from "./asset-manifest.service.js";
import {
  buildSceneAssetNpcCandidates,
  type SceneAssetNpcAvatarEntry,
  upsertGameNpcAvatarEntries,
} from "./scene-asset-npcs.js";
import { findCharAvatarFuzzy } from "./npc-avatar-utils.js";
import type { DB } from "../../db/connection.js";
import { createGameMetaLoaders } from "./game-meta-loaders.js";

export function createSceneWrap(db: DB) {
  const { loadGameAvatarLookup } = createGameMetaLoaders(db);

  const wrapScene = async (input: z.infer<typeof gameRouteSceneWrapSchema>, abortSignal: ResponseAbortSignal) => {
    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);
    const agents = createAgentsStorage(db);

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
    const latestSceneState = await createGameStateStorage(db)
      .getLatest(input.chatId)
      .catch(() => null);
    // The scene model writes the illustration prompt, so it also gets the rule the image backend needs (NovelAI tags).
    const sceneImageConnection = imgConnId ? await connections.getWithKey(imgConnId).catch(() => null) : null;
    const imagePromptInstructions = compactImagePromptInstructions(
      resolveImagePromptWriterInstructions(
        sceneImageConnection
          ? { ...sceneImageConnection, imagePromptInstructions: meta.gameImagePromptInstructions }
          : { imagePromptInstructions: meta.gameImagePromptInstructions },
      ),
    );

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
    const sceneWrapAbortSignal = abortSignal(getChatGenerationTimeoutMs(), "Game scene wrap");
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
            const stateStore = createGameStateStorage(db);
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
              const chatsStore = createChatsStorage(db);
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
  };

  return { wrapScene };
}
