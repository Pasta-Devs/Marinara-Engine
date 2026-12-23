import type { FastifyInstance, FastifyReply } from "fastify";
import { basename, dirname, extname } from "node:path";
import { z } from "zod";
import { parseChatImageGenerationRecord } from "@marinara-engine/shared";
import { createGalleryStorage } from "../services/storage/gallery.storage.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import { createCharacterGalleryStorage } from "../services/storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../services/storage/persona-gallery.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createGameSceneVideosStorage } from "../services/storage/game-scene-videos.storage.js";
import { removeSavedVideoFromDisk } from "../services/video/video-generation.js";
import { NovelAiEditInputError } from "../services/image/image-generation.js";
import { parseThumbnailWidth, resolveThumbPath } from "../services/image/image-thumbnail.js";
import { deleteChatImageVersions, selectChatImageVersion } from "../services/image/chat-image-variants.js";
import { readGalleryTagPayload } from "../services/image/gallery-tag-payload.js";
import { assignChatPictureToGallery } from "../services/image/assign-chat-gallery-image.js";
import { findGalleryRowByFilename, resolveStoredGalleryFile } from "../services/image/gallery-file-lifecycle.js";
import {
  MariImageValidationError,
  findMariPreviewFile,
  getMariImagesService,
  getMariPreviewAsset,
  isMariPreviewAssetRegenerable,
  readMariPreviewAssetSeed,
  swapMariPreviewAssetInMessage,
} from "../services/mari-db/mari-images.service.js";
import { MARI_PREVIEW_CHAT_ID } from "../services/mari-db/mari-preview-list.js";
import { SceneVideoPromptReviewError } from "../services/video/scene-video-prompt-review.js";
import { serializeSceneVideo } from "../services/video/chat-video-messages.js";
import { parseChatMetadata } from "../services/chats/chat-records.js";
import {
  GALLERY_DIR,
  SPRITES_DIR,
  buildGalleryImageUrl,
  createGalleryChatAssets,
  gallery,
  isSafeAssetSegment,
  isValidChatId,
  pageChatAssets,
} from "../services/gallery/gallery-chat-assets.js";
import {
  GalleryImageRequestError,
  resolveRegenerationImageConnection,
} from "../services/gallery/gallery-image-connection.js";
import { createGalleryImageRequests } from "../services/gallery/gallery-image-requests.js";
import { reviseImagePromptDraft } from "../services/gallery/gallery-prompt-revision.js";
import { createGallerySelfies } from "../services/gallery/gallery-selfie.js";
import { GallerySceneVideoRequestError, createGalleryVideos } from "../services/gallery/gallery-videos.js";
import {
  generateConversationSelfieSchema,
  generateConversationVideoSchema,
  generateGalleryImageSchema,
  generateSceneVideoSchema,
  previewGalleryImagesSchema,
  regenerateGalleryImageSchema,
  regenerateMariImageSchema,
  reviseMariImagePromptSchema,
  rewriteGalleryImagePromptSchema,
  roleplayVideoSchema,
} from "../services/gallery/gallery-schemas.js";
import { isDebugAgentsEnabled } from "../config/runtime-config.js";
import { newId } from "../utils/id-generator.js";
import { openMediaStore } from "../platform/media-store.js";
import { isAllowedImageBuffer, resolveInside } from "../utils/security.js";
import { sendValidatedMediaFile, validateImageAssetFile } from "../utils/media-file-security.js";
import { openGameSceneVideoFile } from "../platform/game-scene-video-files.js";
import { logger, logDebugOverride } from "../lib/logger.js";
import { notFound } from "../utils/not-found.js";
import { parseLibraryPageQuery, type LibraryPageQuery } from "../utils/list-pagination.js";
import { GALLERY_IMAGE_REGENERATE_RATE_LIMIT } from "../middleware/rate-limit.js";

const ALLOWED_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);
const GALLERY_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
const SCENE_VIDEO_FILENAME_RE = /^[A-Za-z0-9_-]+\.mp4$/;
const SCENE_VIDEO_GENERATION_TIMEOUT_MS = 31 * 60 * 1000;
const IMAGE_PROMPT_REWRITE_TIMEOUT_MS = 3 * 60 * 1000;

function expectedImageExt(ext: string): string {
  return ext === ".jpeg" ? "jpg" : ext.slice(1);
}

export function createResponseAbortSignal(reply: FastifyReply, timeoutMs: number, label: string): AbortSignal {
  const controller = new AbortController();
  let finished = false;
  const timeout = setTimeout(() => {
    if (!controller.signal.aborted) {
      controller.abort(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)} seconds`));
    }
  }, timeoutMs);
  timeout.unref?.();

  const cleanup = () => {
    clearTimeout(timeout);
    reply.raw.off("finish", onFinish);
    reply.raw.off("close", onClose);
  };
  const onFinish = () => {
    finished = true;
    cleanup();
  };
  const onClose = () => {
    if (!finished && !controller.signal.aborted) {
      controller.abort(new Error(`${label} cancelled because the client disconnected`));
    }
    cleanup();
  };

  reply.raw.once("finish", onFinish);
  reply.raw.once("close", onClose);
  if (reply.raw.destroyed && !reply.raw.writableFinished) onClose();
  return controller.signal;
}

/** Answers a gallery service's refusal with its status and `{ error }`; any other error goes on to Fastify. */
function answerGalleryRefusal(reply: FastifyReply, err: unknown) {
  if (err instanceof GalleryImageRequestError || err instanceof GallerySceneVideoRequestError) {
    return reply.status(err.statusCode).send({ error: err.message });
  }
  throw err;
}

/** Revise for the chat and card galleries: the revised draft, or the refusal with its status. */
export async function answerImagePromptRevision(
  app: FastifyInstance,
  reply: FastifyReply,
  chat: Parameters<typeof reviseImagePromptDraft>[1],
  input: Parameters<typeof reviseImagePromptDraft>[2],
  recordedConnectionId: string | null | undefined,
) {
  const signal = createResponseAbortSignal(reply, IMAGE_PROMPT_REWRITE_TIMEOUT_MS, "Gallery prompt rewriting");
  try {
    return await reviseImagePromptDraft(app.db, chat, input, recordedConnectionId, signal);
  } catch (err) {
    return answerGalleryRefusal(reply, err);
  }
}

export async function galleryRoutes(app: FastifyInstance) {
  const storage = createGalleryStorage(app.db);
  const chats = createChatsStorage(app.db);
  const characters = createCharactersStorage(app.db);
  const characterGallery = createCharacterGalleryStorage(app.db);
  const personaGallery = createPersonaGalleryStorage(app.db);
  const chatAssets = createGalleryChatAssets(app.db);
  const imageRequests = createGalleryImageRequests(app.db);
  const galleryVideos = createGalleryVideos(app.db);
  const takeGallerySelfie = createGallerySelfies(app.db);

  // Resolve short chat-scoped card:// links such as card://gallery/foo.png or card://sprites/facial/happy.png.
  app.get<{ Params: { chatId: string; "*": string } }>("/asset/:chatId/*", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const parts = req.params["*"].split("/").filter(Boolean);
    if (parts[0] === "gallery" && parts[1] && isSafeAssetSegment(parts[1])) {
      const filename = parts[1];
      if (!ALLOWED_EXTS.has(extname(filename).toLowerCase())) {
        return reply.status(400).send({ error: "Unsupported file type" });
      }
      const image = findGalleryRowByFilename(await storage.listByChatId(chatId), filename);
      const storedFile = image ? resolveStoredGalleryFile(image.filePath, GALLERY_DIR) : null;
      // A missing file fails validation with the same 404.
      if (!storedFile) return notFound(reply, "Not found");
      const validatedImage = await validateImageAssetFile(storedFile.absolutePath, storedFile.filename);
      if (!validatedImage) return notFound(reply, "Not found");
      return sendValidatedMediaFile(reply, validatedImage, { method: req.method, rangeHeader: req.headers.range });
    }

    if (parts[0] === "sprites" && (parts[1] === "facial" || parts[1] === "fullbody") && parts[2]) {
      const target = parts[2];
      if (!isSafeAssetSegment(target)) return reply.status(400).send({ error: "Invalid sprite target" });
      const match = await chatAssets.findContextualSprite(chat, parts[1], target);
      if (!match) return notFound(reply, "Sprite not found");
      const spritePath = resolveInside(SPRITES_DIR, match.ownerId, match.filename);
      const validatedImage = await validateImageAssetFile(spritePath, match.filename, { allowSvg: true });
      if (!validatedImage) return notFound(reply, "Sprite not found");
      if (validatedImage.isSvg) reply.header("Content-Security-Policy", "sandbox; default-src 'none'");
      return sendValidatedMediaFile(reply, validatedImage, { method: req.method, rangeHeader: req.headers.range });
    }

    return notFound(reply, "Asset not found");
  });

  // List all local assets relevant to a chat: chat gallery, participant card galleries, and sprites.
  // With no query, every asset. `search`, `limit` and `offset` page the matches (the gallery's image search).
  app.get<{ Params: { chatId: string }; Querystring: LibraryPageQuery }>("/assets/:chatId", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const assets = await chatAssets.listChatAssets(chat);
    const page = parseLibraryPageQuery(req.query);
    return page.hasPaging ? pageChatAssets(assets, chatId, page) : assets;
  });

  app.get<{ Params: { chatId: string } }>("/scene-videos/:chatId", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const videos = await createGameSceneVideosStorage(app.db).listByChatId(chatId);
    return { videos: videos.map((video) => serializeSceneVideo(video)) };
  });

  app.delete<{ Params: { chatId: string; id: string } }>("/scene-videos/:chatId/:id", async (req, reply) => {
    const { chatId, id } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

    const sceneVideos = createGameSceneVideosStorage(app.db);
    const video = await sceneVideos.getById(id, chatId);
    if (!video || video.chatId !== chatId) return notFound(reply, "Scene video not found");

    await sceneVideos.remove(video.id, video.chatId);
    await removeSavedVideoFromDisk(video.filePath).catch((error) => {
      logger.warn(error, "[gallery/scene-videos] Failed to remove video file %s", video.filePath);
    });
    return { success: true };
  });

  app.get<{ Params: { chatId: string; filename: string } }>(
    "/scene-videos/file/:chatId/:filename",
    async (req, reply) => {
      const { chatId, filename } = req.params;
      if (!isValidChatId(chatId) || !SCENE_VIDEO_FILENAME_RE.test(filename)) {
        return reply.status(400).send({ error: "Invalid scene video path" });
      }

      const normalizedFilePath = `${chatId}/${filename}`;
      const sceneVideos = createGameSceneVideosStorage(app.db);
      const videos = await sceneVideos.listByChatId(chatId);
      const matchingRow = videos.find((video) => video.filePath.replace(/\\/g, "/") === normalizedFilePath);
      if (!matchingRow) return notFound(reply, "Scene video not found");

      // A missing file fails validation with the same 404.
      const video = await openGameSceneVideoFile(chatId, filename);
      if (!video) return notFound(reply, "Scene video file not found");

      return sendValidatedMediaFile(reply, video, {
        method: req.method,
        rangeHeader: req.headers.range,
        cacheControl: "public, max-age=31536000, immutable",
      });
    },
  );

  app.post("/generate-scene-video/preview", async (req, reply) => {
    const input = generateSceneVideoSchema.parse(req.body);
    const signal = createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Scene video prompt preview");
    try {
      const prepared = await galleryVideos.prepareGallerySceneVideoRequest(input, signal);
      return {
        prompt: prepared.prompt,
        galleryImageId: prepared.galleryImage.id,
        durationSeconds: prepared.durationSeconds,
        aspectRatio: prepared.aspectRatio,
        resolution: prepared.videoRuntime.resolution ?? null,
        maxPromptLength: prepared.videoRuntime.promptLimits.finalPrompt,
      };
    } catch (err) {
      if (err instanceof GallerySceneVideoRequestError || err instanceof SceneVideoPromptReviewError) {
        return reply.status(err.statusCode).send({ error: err.message });
      }
      logger.warn(err, "[gallery/generate-scene-video/preview] Failed to prepare scene video prompt");
      return reply.status(500).send({ error: "Scene video prompt preview failed" });
    }
  });

  app.post("/generate-scene-video", async (req, reply) => {
    const input = generateSceneVideoSchema.parse(req.body);
    const sceneVideoAbortSignal = createResponseAbortSignal(
      reply,
      SCENE_VIDEO_GENERATION_TIMEOUT_MS,
      "Scene video generation",
    );
    try {
      return await galleryVideos.generateSceneVideo(input, sceneVideoAbortSignal);
    } catch (err) {
      if (err instanceof GallerySceneVideoRequestError || err instanceof SceneVideoPromptReviewError) {
        return reply.status(err.statusCode).send({ error: err.message });
      }
      throw err;
    }
  });

  app.post<{ Params: { chatId: string } }>("/:chatId/video", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });
    const input = generateConversationVideoSchema.parse(req.body);
    // The timeout starts where the service asks for the signal, after its checks, as before the move.
    const startSignal = () => createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Conversation video");
    try {
      return await galleryVideos.sendConversationVideo(chatId, input, startSignal);
    } catch (err) {
      return answerGalleryRefusal(reply, err);
    }
  });

  // Roleplay /video: a clip of the latest reply (or of what the user describes) under that reply, following the
  // chat's First frame. A new Illustrator picture is drawn by /illustrate first, so this answers needsPicture.
  app.post<{ Params: { chatId: string } }>("/:chatId/roleplay-video", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });
    const input = roleplayVideoSchema.parse(req.body ?? {});
    // Ends the clip's writing and making when the request goes away, as the other video routes do.
    const signal = createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Roleplay video");
    try {
      return await galleryVideos.makeRoleplayVideo(chatId, input, signal);
    } catch (err) {
      return answerGalleryRefusal(reply, err);
    }
  });

  app.post<{ Params: { chatId: string } }>("/:chatId/selfie", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

    const input = generateConversationSelfieSchema.parse(req.body);
    const startSignal = () => createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Selfie generation");
    try {
      return await takeGallerySelfie(chatId, input, startSignal);
    } catch (err) {
      return answerGalleryRefusal(reply, err);
    }
  });

  app.post<{ Params: { chatId: string } }>("/:chatId/generate-image/preview", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

    const input = previewGalleryImagesSchema.parse(req.body);
    try {
      return await imageRequests.previewGalleryImages(chatId, input);
    } catch (err) {
      if (err instanceof GalleryImageRequestError) {
        return reply.status(err.statusCode).send({ error: err.message });
      }
      logger.warn(err, "[gallery/generate-image] Failed to preview Gallery image requests for chat %s", chatId);
      return reply.status(500).send({ error: "Gallery image prompt preview failed" });
    }
  });

  app.post<{ Params: { chatId: string } }>("/:chatId/generate-image", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

    const input = generateGalleryImageSchema.parse(req.body);
    // One signal for the Prompt Model's writing and the drawing: a closed request stops both.
    const signal = createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Gallery image generation");
    try {
      return await imageRequests.generateGalleryImage(chatId, input, signal);
    } catch (err) {
      return answerGalleryRefusal(reply, err);
    }
  });

  // Revise the editor's current draft. Only the image regeneration route saves and swaps images.
  app.post<{ Params: { chatId: string; imageId: string } }>(
    "/:chatId/images/:imageId/regenerate/prompt",
    async (req, reply) => {
      const { chatId, imageId } = req.params;
      if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

      const input = rewriteGalleryImagePromptSchema.parse(req.body);
      const chat = await chats.getById(chatId);
      if (!chat) return notFound(reply, "Chat not found");
      const original = await storage.getById(imageId, chatId);
      if (!original) return notFound(reply, "Image not found");
      return answerImagePromptRevision(
        app,
        reply,
        chat,
        input,
        parseChatImageGenerationRecord(original.generation)?.connectionId,
      );
    },
  );

  // Professor Mari's generated images are preview assets (a manifest entry, no gallery row). Her chat's lightbox reads
  // the saved request here, revises it with the chat's Prompt Model and regenerates it as a new asset.
  const getMariChat = async (chatId: string) => {
    const chat = await chats.getById(chatId);
    return chat && parseChatMetadata(chat.metadata).internalAssistant === "professor-mari" ? chat : null;
  };

  app.get<{ Params: { assetId: string } }>("/mari-images/assets/:assetId", async (req, reply) => {
    const asset = await getMariPreviewAsset(req.params.assetId);
    if (!asset) return notFound(reply, "Image not found");
    const seed = asset.seed ?? (await readMariPreviewAssetSeed(asset));
    return {
      asset: seed !== undefined && asset.seed === undefined ? { ...asset, seed } : asset,
      regenerable: isMariPreviewAssetRegenerable(asset),
    };
  });

  app.post<{ Params: { assetId: string } }>("/mari-images/assets/:assetId/regenerate/prompt", async (req, reply) => {
    const { chatId, ...draft } = reviseMariImagePromptSchema.parse(req.body);
    const chat = await getMariChat(chatId);
    if (!chat) return notFound(reply, "Chat not found");
    const asset = await getMariPreviewAsset(req.params.assetId);
    if (!asset) return notFound(reply, "Image not found");
    return answerImagePromptRevision(app, reply, chat, draft, asset.connectionId);
  });

  // The new asset replaces the old one in the reply it was opened from (#9387); the old file stays in the manifest.
  app.post<{ Params: { assetId: string } }>(
    "/mari-images/assets/:assetId/regenerate",
    { config: { rateLimit: GALLERY_IMAGE_REGENERATE_RATE_LIMIT } },
    async (req, reply) => {
      const { assetId } = req.params;
      const input = regenerateMariImageSchema.parse(req.body);
      if (input.messageId && !input.chatId) return reply.status(400).send({ error: "messageId needs chatId" });
      const chat = input.chatId ? await getMariChat(input.chatId) : null;
      if (input.chatId && !chat) return notFound(reply, "Chat not found");
      const debugOverrideEnabled = input.debugMode || isDebugAgentsEnabled();
      logDebugOverride(debugOverrideEnabled, "[debug/gallery/mari-images/regenerate] final prompt:\n%s", input.prompt);
      if (input.editMode || input.reuseSeed) {
        logDebugOverride(
          debugOverrideEnabled,
          "[debug/gallery/mari-images/regenerate] editMode=%s strength=%s noise=%s reuseSeed=%s",
          input.editMode ?? "standard",
          input.strength ?? "default",
          input.noise ?? "default",
          Boolean(input.reuseSeed),
        );
      }

      let result;
      try {
        result = await getMariImagesService(app.db).regeneratePreviewAsset(assetId, {
          prompt: input.prompt,
          negativePrompt: input.negativePrompt,
          characterPrompts: input.characterPrompts,
          connectionId: input.connectionId,
          editMode: input.editMode,
          maskImage: input.maskImage,
          strength: input.strength,
          noise: input.noise,
          reuseSeed: input.reuseSeed,
          debugMode: input.debugMode,
        });
      } catch (err) {
        if (err instanceof MariImageValidationError || err instanceof NovelAiEditInputError) {
          return reply.status(400).send({ error: err.message });
        }
        logger.warn(err, "[gallery/mari-images/regenerate] Regenerating Mari image %s failed", assetId);
        return reply.status(502).send({ error: err instanceof Error ? err.message : "Image regeneration failed" });
      }
      if (!result) return notFound(reply, "Image not found");

      const swapped =
        chat && input.messageId
          ? await swapMariPreviewAssetInMessage(app.db, chat.id, input.messageId, result.previous, result.asset)
          : null;
      logger.info(
        "[gallery/mari-images/regenerate] Regenerated Mari image %s as %s (message swapped: %s)",
        assetId,
        result.asset.id,
        !!swapped,
      );
      return {
        asset: result.asset,
        regenerable: isMariPreviewAssetRegenerable(result.asset),
        replacedMessageIds: swapped ? [input.messageId] : [],
        // What the swap wrote, so her window patches its own transcript with exactly the stored text.
        replacedMessages: swapped && input.messageId ? [{ id: input.messageId, ...swapped }] : [],
      };
    },
  );

  // Share the exact inherited connection with the editor without exposing connection credentials.
  app.get<{ Params: { chatId: string; imageId: string } }>(
    "/:chatId/images/:imageId/edit-connection",
    async (req, reply) => {
      const { chatId, imageId } = req.params;
      if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });
      const chat = await chats.getById(chatId);
      if (!chat) return notFound(reply, "Chat not found");
      const image = await storage.getById(imageId, chatId);
      if (!image) return notFound(reply, "Image not found");
      const record = parseChatImageGenerationRecord(image.generation);
      const connection = await resolveRegenerationImageConnection(
        app.db,
        createConnectionsStorage(app.db),
        chat.mode,
        parseChatMetadata(chat.metadata),
        undefined,
        record?.connectionId,
      );
      return { connectionId: connection?.id ?? null };
    },
  );

  // Regenerate an existing image from its final request, optionally edited (#7767). The new image
  // replaces the old one wherever a message or storyboard frame shows it; the old one stays in the
  // gallery.
  app.post<{ Params: { chatId: string; imageId: string } }>(
    "/:chatId/images/:imageId/regenerate",
    { config: { rateLimit: GALLERY_IMAGE_REGENERATE_RATE_LIMIT } },
    async (req, reply) => {
      const { chatId, imageId } = req.params;
      if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

      const input = regenerateGalleryImageSchema.parse(req.body);
      const startSignal = () =>
        createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Gallery image regeneration");
      try {
        return await imageRequests.regenerateGalleryImage(chatId, imageId, input, startSignal);
      } catch (err) {
        return answerGalleryRefusal(reply, err);
      }
    },
  );

  app.get<{ Params: { chatId: string } }>("/:chatId", async (req) => {
    const { chatId } = req.params;
    return chatAssets.listChatGalleryImages(chatId);
  });

  // Upload an image to a chat's gallery
  app.post<{ Params: { chatId: string } }>("/:chatId/upload", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) {
      return reply.status(400).send({ error: "Invalid chatId" });
    }
    if (!(await chats.getById(chatId))) {
      return notFound(reply, "Chat not found");
    }

    const data = await req.file({ limits: { fileSize: GALLERY_UPLOAD_MAX_BYTES } });
    if (!data) {
      return reply.status(400).send({ error: "No file uploaded" });
    }

    const ext = extname(data.filename).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return reply.status(400).send({ error: `Unsupported file type: ${ext}` });
    }

    const filename = `${newId()}${ext}`;
    const filePath = `${chatId}/${filename}`;
    try {
      gallery.pathOf(filePath);
    } catch {
      return reply.status(400).send({ error: "Invalid path" });
    }

    let buffer: Buffer;
    try {
      buffer = await data.toBuffer();
    } catch (err) {
      const truncated = (data.file as typeof data.file & { truncated?: boolean }).truncated === true;
      const tooLarge = truncated || (err as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE";
      logger.warn(err, "Failed to receive chat gallery upload %s", data.filename);
      return reply.status(tooLarge ? 413 : 400).send({
        error: tooLarge ? "Gallery image is too large" : "Failed to read uploaded image",
      });
    }
    const detectedImage = isAllowedImageBuffer(buffer, ext);
    if (!detectedImage || detectedImage.ext !== expectedImageExt(ext)) {
      return reply.status(400).send({ error: "Unsupported or invalid image file" });
    }
    try {
      await gallery.write(filePath, buffer);
    } catch (err) {
      await gallery.remove(filePath);
      throw err;
    }

    // Parse optional metadata from fields
    const fields = data.fields as Record<string, { value?: string } | undefined>;
    const prompt = fields?.prompt?.value ?? "";
    const provider = fields?.provider?.value ?? "";
    const model = fields?.model?.value ?? "";
    const width = fields?.width?.value ? parseInt(fields.width.value, 10) : undefined;
    const height = fields?.height?.value ? parseInt(fields.height.value, 10) : undefined;

    let image;
    try {
      image = await storage.create({
        chatId,
        filePath,
        prompt,
        provider,
        model,
        width: Number.isFinite(width) ? width : undefined,
        height: Number.isFinite(height) ? height : undefined,
      });
    } catch (err) {
      await gallery.remove(filePath);
      logger.error(err, "Failed to persist chat gallery image %s", filename);
      return reply.status(500).send({ error: "Failed to save image metadata" });
    }

    return {
      ...image,
      url: buildGalleryImageUrl({ filePath: `${chatId}/${filename}` }, chatId),
    };
  });

  // Serve a gallery image
  app.get<{ Params: { chatId: string; filename: string } }>("/file/:chatId/:filename", async (req, reply) => {
    const { chatId, filename } = req.params;
    if (
      filename.includes("..") ||
      filename.includes("/") ||
      filename.includes("\\") ||
      chatId.includes("..") ||
      chatId.includes("/") ||
      chatId.includes("\\")
    ) {
      return reply.status(400).send({ error: "Invalid path" });
    }

    let image = findGalleryRowByFilename(await storage.listByChatId(chatId), filename);
    if (!image) {
      image = (await storage.listByChatAndFilePath(chatId, `${chatId}/${filename}`))[0] ?? null;
    }
    // Professor Mari's preview assets have no gallery row; their manifest says which files are hers to serve.
    const galleryFile = image ? resolveStoredGalleryFile(image.filePath, GALLERY_DIR) : null;
    const storedFile = image
      ? galleryFile
      : chatId === MARI_PREVIEW_CHAT_ID
        ? await findMariPreviewFile(filename)
        : null;
    // A missing file fails validation with the same 404.
    if (!storedFile) return notFound(reply, "Not found");

    const validatedImage = await validateImageAssetFile(storedFile.absolutePath, storedFile.filename);
    if (!validatedImage) return notFound(reply, "Not found");

    const width = parseThumbnailWidth((req.query as { w?: string }).w);
    // A preview is keyed by its original's absolute path, and Mari's preview file is named by its real path.
    const thumbPath = width
      ? galleryFile
        ? await resolveThumbPath(gallery, galleryFile.path, width, validatedImage)
        : await resolveThumbPath(
            openMediaStore("gallery", dirname(storedFile.absolutePath)),
            basename(storedFile.absolutePath),
            width,
            validatedImage,
          )
      : null;
    const preview = thumbPath ? await validateImageAssetFile(thumbPath, basename(thumbPath)) : null;
    if (preview) {
      await validatedImage.handle.close().catch(() => undefined);
      return sendValidatedMediaFile(reply, preview, { method: req.method, rangeHeader: req.headers.range });
    }

    return sendValidatedMediaFile(reply, validatedImage, { method: req.method, rangeHeader: req.headers.range });
  });

  // Label a chat picture (emoji, sticker or background + place names). Assigning the picture
  // to a character or persona carries the label into their gallery.
  app.patch<{
    Params: { chatId: string; imageId: string };
    Body: { customKind?: unknown; customName?: unknown };
  }>("/:chatId/images/:imageId/tag", async (req, reply) => {
    const { chatId, imageId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });
    const image = await storage.getById(imageId, chatId);
    if (!image || image.chatId !== chatId) return notFound(reply, "Not found");
    const tag = readGalleryTagPayload(req.body, { allowBackground: true });
    if ("error" in tag) return reply.status(400).send({ error: tag.error });
    const updated = await storage.setTag(imageId, chatId, tag.patch);
    return updated ? { ...updated, url: buildGalleryImageUrl(updated, chatId) } : notFound(reply, "Not found");
  });

  // Add a chat picture to a character's or persona's gallery, with its label. The gallery row
  // points at the same file (no second copy) and stays when the chat or the chat picture is deleted.
  app.post<{
    Params: { chatId: string; imageId: string };
    Body: { targetType?: unknown; targetId?: unknown };
  }>("/:chatId/images/:imageId/assign", async (req, reply) => {
    const { chatId, imageId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });
    const targetType = req.body?.targetType;
    const targetId = typeof req.body?.targetId === "string" ? req.body.targetId.trim() : "";
    if ((targetType !== "character" && targetType !== "persona") || !targetId) {
      return reply.status(400).send({ error: "targetType must be character or persona, with a targetId" });
    }
    const image = await storage.getById(imageId, chatId);
    if (!image || image.chatId !== chatId) return notFound(reply, "Not found");
    if (targetType === "character" ? !(await characters.getById(targetId)) : !(await characters.getPersona(targetId))) {
      return notFound(reply, targetType === "character" ? "Character not found" : "Persona not found");
    }
    const result = await assignChatPictureToGallery({
      image,
      target: { type: targetType, id: targetId },
      characterGallery,
      personaGallery,
      galleryRoot: GALLERY_DIR,
    });
    if (!result.ok) {
      return result.reason === "missing-file"
        ? notFound(reply, "The picture's file is missing")
        : reply.status(500).send({ error: "Could not add the picture" });
    }
    return {
      targetType,
      targetId,
      image: result.image,
      alreadyThere: result.alreadyThere,
      labelUpdated: result.labelUpdated,
    };
  });

  app.post<{ Params: { chatId: string; imageId: string } }>("/:chatId/images/:imageId/select", async (req, reply) => {
    const { chatId, imageId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });
    if (!(await storage.getById(imageId, chatId))) return notFound(reply, "Image not found");
    return selectChatImageVersion(app.db, chatId, imageId);
  });

  app.delete<{ Params: { chatId: string; imageId: string } }>(
    "/:chatId/images/:imageId/versions",
    async (req, reply) => {
      const { chatId, imageId } = req.params;
      if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });
      const { scope } = z.object({ scope: z.enum(["version", "others", "stack"]) }).parse(req.query);
      const { versionIds } = z.object({ versionIds: z.array(z.string()).min(1).optional() }).parse(req.body ?? {});
      if (scope !== "version" && !versionIds)
        return reply.status(400).send({ error: "Version confirmation is required" });
      if (!(await storage.getById(imageId, chatId))) return notFound(reply, "Image not found");
      return deleteChatImageVersions(app.db, chatId, imageId, scope, versionIds);
    },
  );

  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const { id } = req.params;
    // Optional chatId keeps the lazy store from loading the whole table for a bare-id lookup.
    const { chatId } = req.query as { chatId?: string };
    const image = await storage.getById(id, typeof chatId === "string" && chatId ? chatId : undefined);
    if (!image) {
      return notFound(reply, "Not found");
    }

    const deleted = await deleteChatImageVersions(app.db, image.chatId, image.id);
    return { success: true, ...deleted };
  });
}
