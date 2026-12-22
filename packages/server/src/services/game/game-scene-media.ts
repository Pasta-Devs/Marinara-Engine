// Game: illustrations in a chat's gallery and the scene videos made from them (#10605). The saved files are read
// through platform/game-illustration-files.ts.
import type { DB } from "../../db/connection.js";
import {
  type SceneIllustrationRequest,
  type ChatImageGenerationRecord,
  bytesToBase64,
  type GeneratedSceneVideo,
  type GameSceneVideoAspectRatio,
  type GameNpc,
  gameRouteGenerateSceneVideoSchema,
  normalizeVideoGenerationUserSettings,
  VIDEO_GENERATION_SETTINGS_KEY,
  resolveGameSetupArtStylePrompt,
} from "@marinara-engine/shared";
import {
  findGeneratedIllustrationFile,
  illustrationFileName,
  readGeneratedIllustrationFile,
} from "../../platform/game-illustration-files.js";
import { readFileBytes } from "../../platform/files.js";
import { saveImageToDisk, readNovelAiPngSeed } from "../image/image-generation.js";
import { readImageDimensionsFromFile } from "../../utils/image-metadata.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createGameSceneVideosStorage } from "../storage/game-scene-videos.storage.js";
import {
  type VideoReferenceImage,
  generateVideo,
  saveVideoToDisk,
  removeSavedVideoFromDisk,
} from "../video/video-generation.js";
import { toVideoReferenceImage } from "../video/chat-video-generation.js";
import {
  excerptIllustrationPromptForVideo,
  summarizeVideoNarration,
  compactVideoPromptText,
} from "../video/prompt-context.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { trimmedStringOrNull } from "../../utils/large-json.js";
import { stripGmCommandTags } from "./segment-edits.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { parseStoredJson } from "./jsonish.js";
import { parseMeta } from "./game-chat-records.js";
import { GameRouteRefusal } from "./game-request-results.js";
import { z } from "zod";
import { type ResponseAbortSignal, GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS } from "./game-generation-runtime.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { createPromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import { resolveGalleryImagePath } from "../image/gallery-image-path.js";
import { resolveGameVideoRuntime } from "../video/game-video-runtime.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { loadGameVideoPrompt } from "../video/game-video-prompt.js";
import { resolveSceneVideoPrompt, SceneVideoPromptReviewError } from "../video/scene-video-prompt-review.js";
import { resolveVideoConnectionFallback } from "../generation/media-connection-fallback.js";

export async function addGeneratedIllustrationToGallery(opts: {
  db: DB;
  chatId: string;
  tag: string;
  illustration: SceneIllustrationRequest;
  model: string;
  prompt?: string | null;
  /** Game NPC portraits are not recorded as references; library characters, persona and location are. */
  generation?: ChatImageGenerationRecord | null;
}): Promise<ChatGalleryImageRow | null> {
  const prefix = "backgrounds:illustrations:";
  if (!opts.tag.startsWith(prefix)) return null;

  const slug = opts.tag.slice(prefix.length);
  if (!/^[a-z0-9-]+$/.test(slug)) return null;

  const assetPath = findGeneratedIllustrationFile(slug);
  if (!assetPath) return null;

  try {
    const { ext, bytes: assetBuffer } = await readGeneratedIllustrationFile(assetPath);
    const filePath = saveImageToDisk(opts.chatId, bytesToBase64(assetBuffer), ext);
    const fileSeed = opts.generation?.seed ?? readNovelAiPngSeed(assetBuffer) ?? undefined;
    const generation =
      opts.generation && opts.generation.seed === undefined && fileSeed !== undefined
        ? { ...opts.generation, seed: fileSeed }
        : (opts.generation ?? null);
    const dimensions = await readImageDimensionsFromFile(assetPath).catch((err) => {
      logger.debug(err, "[game/generate-assets] Could not read illustration dimensions for %s", assetPath);
      return null;
    });
    const gallery = createGalleryStorage(opts.db);
    const prompt =
      opts.prompt?.trim() || [opts.illustration.reason, opts.illustration.prompt].filter(Boolean).join("\n\n");
    return await gallery.create({
      chatId: opts.chatId,
      filePath,
      prompt,
      provider: "game_scene_illustration",
      model: opts.model || "unknown",
      ...(dimensions ?? {}),
      generation,
    });
  } catch (err) {
    logger.warn({ err, chatId: opts.chatId, tag: opts.tag }, "Failed to add game illustration to gallery");
    return null;
  }
}

const GENERATED_ILLUSTRATION_TAG_PREFIX = "backgrounds:illustrations:";

export const GAME_SCENE_VIDEO_FILENAME_RE = /^[A-Za-z0-9_-]+\.mp4$/;

type GameSceneVideoRow = NonNullable<Awaited<ReturnType<ReturnType<typeof createGameSceneVideosStorage>["getById"]>>>;

export type ChatGalleryImageRow = NonNullable<Awaited<ReturnType<ReturnType<typeof createGalleryStorage>["getById"]>>>;

function sceneVideoUrl(chatId: string, filePath: string): string {
  const filename = filePath.split(/[\\/]/).pop() ?? "";
  return `/api/game/scene-videos/file/${encodeURIComponent(chatId)}/${encodeURIComponent(filename)}`;
}

export function serializeGameSceneVideo(row: GameSceneVideoRow): GeneratedSceneVideo {
  const aspectRatio: GameSceneVideoAspectRatio = row.aspectRatio === "9:16" ? "9:16" : "16:9";
  return {
    id: row.id,
    chatId: row.chatId,
    filePath: row.filePath,
    url: sceneVideoUrl(row.chatId, row.filePath),
    sourceIllustrationTag: row.sourceIllustrationTag ?? null,
    sourceIllustrationPath: row.sourceIllustrationPath ?? null,
    prompt: row.prompt,
    provider: row.provider,
    model: row.model,
    durationSeconds: row.durationSeconds,
    aspectRatio,
    createdAt: row.createdAt,
  };
}

export function resolveGeneratedIllustrationAssetPath(tag: unknown): string | null {
  if (typeof tag !== "string" || !tag.startsWith(GENERATED_ILLUSTRATION_TAG_PREFIX)) return null;
  const slug = tag.slice(GENERATED_ILLUSTRATION_TAG_PREFIX.length);
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  return findGeneratedIllustrationFile(slug);
}

export async function readOmniReferenceImage(path: string, url?: string | null): Promise<VideoReferenceImage> {
  return toVideoReferenceImage(bytesToBase64(await readFileBytes(path)), url);
}

function titleCaseSlug(value: string): string {
  return value
    .split(/[-_:\s]+/)
    .map((part) => (part ? `${part[0]!.toUpperCase()}${part.slice(1)}` : ""))
    .filter(Boolean)
    .join(" ");
}

export function sceneTitleFromIllustrationTag(tag: string): string {
  const slug = tag.startsWith(GENERATED_ILLUSTRATION_TAG_PREFIX)
    ? tag.slice(GENERATED_ILLUSTRATION_TAG_PREFIX.length)
    : tag;
  return titleCaseSlug(slug) || "Current scene";
}

export function sceneTitleFromGalleryImage(image: ChatGalleryImageRow): string {
  const promptTitle = excerptIllustrationPromptForVideo(image.prompt, 96);
  if (promptTitle) return promptTitle;
  const filename = illustrationFileName(image.filePath).replace(/\.[^.]+$/, "");
  return titleCaseSlug(filename) || "Selected illustration";
}

export function sourceGalleryImagePathForMetadata(image: ChatGalleryImageRow): string {
  return `gallery/${image.filePath.replace(/\\/g, "/")}`;
}

export async function galleryImageBelongsToGameScope(
  chats: ReturnType<typeof createChatsStorage>,
  chat: Awaited<ReturnType<ReturnType<typeof createChatsStorage>["getById"]>>,
  imageChatId: string,
): Promise<boolean> {
  if (!chat) return false;
  if (imageChatId === chat.id) return true;
  if (chat.mode !== "game") return false;
  const meta = parseMeta(chat.metadata);
  const gameId = trimmedStringOrNull(meta.gameId) || chat.groupId || "";
  if (!gameId) return false;
  const sessions = await chats.listByGroup(gameId).catch(() => []);
  return sessions.some((session) => session.mode === "game" && session.id === imageChatId);
}

export function latestNarrationSummary(
  messages: Array<{ role?: string | null; content?: string | null }>,
  maxLength: number,
): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!message || message.role === "user") continue;
    const summary = summarizeVideoNarration(stripGmCommandTags(message.content ?? ""), maxLength);
    if (summary) return summary;
  }
  return "Animate the latest illustrated game scene with motion that fits the reference image.";
}

export function collectOmniCharacterNames(meta: Record<string, unknown>, latestState: unknown): string[] {
  const names = new Set<string>();
  const state = latestState && typeof latestState === "object" ? (latestState as Record<string, unknown>) : {};
  const presentCharacters = parseStoredJson<Array<Record<string, unknown>>>(state.presentCharacters) ?? [];
  for (const character of presentCharacters) {
    const name = trimmedStringOrNull(character.name);
    if (name) names.add(name);
  }
  const gameCards = Array.isArray(meta.gameCharacterCards)
    ? (meta.gameCharacterCards as Record<string, unknown>[])
    : [];
  for (const card of gameCards) {
    const name = trimmedStringOrNull(card.name);
    if (name) names.add(name);
  }
  const gameNpcs = Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [];
  for (const npc of gameNpcs.slice(0, 8)) {
    const name = trimmedStringOrNull(npc.name);
    if (name) names.add(name);
  }
  return Array.from(names).slice(0, 8);
}

export function buildOmniSettingLine(
  setupConfig: Record<string, unknown> | null,
  latestState: unknown,
  meta: Record<string, unknown>,
  maxPartLength: number,
): string {
  const state = latestState && typeof latestState === "object" ? (latestState as Record<string, unknown>) : {};
  const parts = [
    trimmedStringOrNull(setupConfig?.setting),
    trimmedStringOrNull(state.location),
    trimmedStringOrNull(state.weather),
    trimmedStringOrNull(state.time),
    trimmedStringOrNull(meta.gameSceneBackground),
  ].filter((part): part is string => Boolean(part));
  const compactParts = Array.from(
    new Set(parts.map((part) => compactVideoPromptText(part, maxPartLength)).filter(Boolean)),
  );
  return compactParts.length ? compactParts.join("; ") : "Current game scene.";
}

export async function resolveGameVideoConnectionId(
  meta: Record<string, unknown>,
  connections: ReturnType<typeof createConnectionsStorage>,
): Promise<string | null> {
  const chatConnectionId = trimmedStringOrNull(meta.gameVideoConnectionId);
  if (chatConnectionId) return chatConnectionId;

  const setupConfig = meta.gameSetupConfig as Record<string, unknown> | null;
  const setupConnectionId = trimmedStringOrNull(setupConfig?.videoConnectionId);
  if (setupConnectionId) return setupConnectionId;

  const defaultConnection = await connections.getDefaultForVideoGeneration();
  return defaultConnection?.id ?? null;
}

export function sourceIllustrationPathForMetadata(assetPath: string): string {
  return `game-assets/backgrounds/illustrations/${illustrationFileName(assetPath)}`;
}

/** A chat's scene videos: the list, and a new one made from a scene illustration. */
export function createSceneVideos(db: DB) {
  const listSceneVideos = async (chatId: string) => {
    const chats = createChatsStorage(db);
    const chat = await chats.getById(chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });

    const videos = await createGameSceneVideosStorage(db).listByChatId(chatId);
    return { videos: videos.map((video) => serializeGameSceneVideo(video)) };
  };

  const generateSceneVideo = async (
    input: z.infer<typeof gameRouteGenerateSceneVideoSchema>,
    abortSignal: ResponseAbortSignal,
  ) => {
    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };

    const chats = createChatsStorage(db);
    const connections = createConnectionsStorage(db);
    const sceneVideos = createGameSceneVideosStorage(db);
    const promptOverridesStorage = createPromptOverridesStorage(db);

    const chat = await chats.getById(input.chatId);
    if (!chat) return new GameRouteRefusal(404, { error: "Chat not found" });

    const meta = parseMeta(chat.metadata);
    if (meta.gameSceneVideosEnabled === false) {
      return new GameRouteRefusal(400, { error: "Scene videos are disabled for this game." });
    }
    const videoConnectionId = await resolveGameVideoConnectionId(meta, connections);
    if (!videoConnectionId) {
      return new GameRouteRefusal(400, { error: "No video generation connection is configured for this game." });
    }

    const videoConn = await connections.getWithKey(videoConnectionId);
    if (!videoConn) return new GameRouteRefusal(404, { error: "Video generation connection not found" });
    if (videoConn.provider !== "video_generation") {
      return new GameRouteRefusal(400, { error: "The selected connection is not a video generation connection." });
    }

    const gallery = createGalleryStorage(db);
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
        return new GameRouteRefusal(404, { error: "Gallery illustration not found" });
      }
      const galleryImagePath = resolveGalleryImagePath(galleryImage);
      if (!galleryImagePath) {
        return new GameRouteRefusal(400, { error: "The selected gallery illustration file could not be found." });
      }
      try {
        sourceIllustrationPath = sourceGalleryImagePathForMetadata(galleryImage);
        referenceImage = await readOmniReferenceImage(galleryImagePath, sourceIllustrationPath);
      } catch (err) {
        const message = err instanceof Error ? err.message : "The selected gallery illustration cannot be used.";
        return new GameRouteRefusal(400, { error: message });
      }
      illustrationTag = illustrationTag || `gallery:${galleryImage.id}`;
      sourceIllustrationPrompt = galleryImage.prompt ?? "";
      sourceTitle = sceneTitleFromGalleryImage(galleryImage);
      sourceDescription = `the selected gallery illustration (${galleryImage.id})`;
    } else {
      illustrationTag = illustrationTag || trimmedStringOrNull(meta.gameLastIllustrationTag) || "";
      if (!illustrationTag) {
        return new GameRouteRefusal(400, { error: "Generate a scene illustration before generating a scene video." });
      }

      const sourceIllustrationAssetPath = resolveGeneratedIllustrationAssetPath(illustrationTag);
      if (!sourceIllustrationAssetPath) {
        return new GameRouteRefusal(400, { error: "The current scene illustration file could not be found." });
      }
      try {
        sourceIllustrationPath = sourceIllustrationPathForMetadata(sourceIllustrationAssetPath);
        referenceImage = await readOmniReferenceImage(sourceIllustrationAssetPath, sourceIllustrationPath);
      } catch (err) {
        const message = err instanceof Error ? err.message : "The current scene illustration cannot be used.";
        return new GameRouteRefusal(400, { error: message });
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
      await createAppSettingsStorage(db).get(VIDEO_GENERATION_SETTINGS_KEY),
    );
    const fallbackDurationSeconds = hasStoredDefaults
      ? activeVideoDefaults.durationSeconds
      : videoSettings.sceneVideoDurationSeconds;
    const durationSeconds = Math.min(
      maxDurationSeconds,
      Math.max(minDurationSeconds, Math.trunc(input.durationSeconds ?? fallbackDurationSeconds)),
    );
    const aspectRatio = input.aspectRatio ?? activeVideoDefaults.aspectRatio;

    const latestState = await createGameStateStorage(db)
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
        return new GameRouteRefusal(err.statusCode, { error: err.message });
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

    const sceneVideoAbortSignal = abortSignal(GAME_SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Game scene video generation");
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
      return new GameRouteRefusal(502, { error: message });
    }
  };

  return { listSceneVideos, generateSceneVideo };
}
