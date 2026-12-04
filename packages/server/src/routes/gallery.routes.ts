// ──────────────────────────────────────────────
// Routes: Chat Gallery (upload, list, delete, serve)
// ──────────────────────────────────────────────
import type { FastifyInstance, FastifyReply } from "fastify";
import { existsSync, mkdirSync, readFileSync, unlinkSync } from "fs";
import { readFile, writeFile } from "fs/promises";
import { basename, extname, join } from "path";
import { z } from "zod";
import {
  buildChatImageGenerationRecord,
  findImageStyleProfile,
  imageEditValidationError,
  parseChatImageGenerationRecord,
  LOCAL_SIDECAR_CONNECTION_ID,
  mergeNegativePrompt,
  readImageAppearanceOverride,
  readImageNegativeTags,
  resolveImageBackend,
  resolveGameSetupArtStylePrompt,
  VIDEO_GENERATION_SETTINGS_KEY,
  normalizeVideoGenerationUserSettings,
  resolveSelfieImageConnectionId,
  selfieFollowsImagesDefault,
} from "@marinara-engine/shared";
import { createGalleryStorage } from "../services/storage/gallery.storage.js";
import { listSpriteCatalog } from "../services/sprites/sprite-catalog.js";
import { resolveChatUserIdentity } from "../services/chat-user-identity.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import { createCharacterGalleryStorage } from "../services/storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../services/storage/persona-gallery.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import { createGameSceneVideosStorage } from "../services/storage/game-scene-videos.storage.js";
import { createPromptOverridesStorage } from "../services/storage/prompt-overrides.storage.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { loadGameVideoPrompt } from "../services/video/game-video-prompt.js";
import { removeSavedVideoFromDisk, type VideoReferenceImage } from "../services/video/video-generation.js";
import { resolveGameVideoRuntime } from "../services/video/game-video-runtime.js";
import {
  NovelAiEditInputError,
  generateAndSaveGalleryImage,
  readNovelAiPngSeed,
  removeSavedImageFromDisk,
} from "../services/image/image-generation.js";
import { resolveGalleryImagePath } from "../services/image/gallery-image-path.js";
import { parseThumbnailWidth, resolveThumbPath } from "../services/image/image-thumbnail.js";
import {
  resolveConnectionImageDefaults,
  resolveConnectionImageQuality,
} from "../services/image/image-generation-defaults.js";
import { loadImageGenerationUserSettings } from "../services/image/image-generation-settings.js";
import {
  NOVELAI_CHARACTER_PROMPT_RULES,
  NOVELAI_V5_MAX_CHARACTER_PROMPTS,
  resolveNovelAiCharacterPromptLimit,
  supportsNovelAiCharacterPrompts,
} from "../services/image/character-prompts.js";
import {
  compileImagePrompt,
  formatImageStylePromptGuidance,
  removeCopiedPromptGuidance,
  resolveImageStyleGuidanceText,
} from "../services/image/image-prompt-compiler.js";
import {
  resolveImagePromptReviewSize,
  resolveReviewedImagePromptSubmission,
} from "../services/image/image-prompt-review.js";
import { buildBackgroundProviderPrompt } from "../services/game/game-asset-generation.js";
import { generateIllustratorImageVariants } from "../services/image/illustrator-image-variants.js";
import { persistChatImageVersionToEntityGalleries } from "../services/image/entity-image-variants.js";
import { persistGeneratedImageToEntityGalleries } from "../services/image/generated-image-entity-gallery.js";
import {
  deleteChatImageVersions,
  selectChatImageVersion,
  withChatImageVariantLock,
} from "../services/image/chat-image-variants.js";
import { readGalleryTagPayload } from "../services/image/gallery-tag-payload.js";
import { assignChatPictureToGallery } from "../services/image/assign-chat-gallery-image.js";
import {
  findGalleryRowByFilename,
  resolveStoredGalleryFile,
  storedGalleryFilename,
} from "../services/image/gallery-file-lifecycle.js";
import { resolveImageConnectionFallback } from "../services/generation/media-connection-fallback.js";
import { resolveIllustratorPromptRuntime } from "../services/generation/illustrator-prompt-runtime.js";
import { normalizeAgentMaxTokens } from "../services/generation/generation-parameters.js";
import { resolveAgentsDefaultConnectionId } from "../services/generation/agent-resolution.js";
import { sidecarModelService } from "../services/sidecar/sidecar-model.service.js";
import type { ChatMessage } from "../services/llm/base-provider.js";
import { resolveIllustratorImageConnectionId } from "../services/generation/illustrator-background-generation.js";
import { resolveConversationSelfieSystemPrompt } from "../services/conversation/selfie-prompt.js";
import {
  appendImagePromptInstructions,
  resolveImagePromptWriterInstructions,
} from "../services/generation/image-prompt-instructions.js";
import { imageConnectionTakesEntryPictures } from "../services/image/writer-reference-pictures.js";
import {
  suppressesReferencePromptLine,
  readRecordedReferencePictures,
  resolveIllustratorCharacterReferences,
} from "./generate/illustrator-references.js";
import { readSpatialLocationReferenceImageById } from "../services/image/spatial-location-reference.js";
import {
  assembleReferencePictures,
  referenceRoleOf,
  castReferenceLine,
  fitReferencesToBudget,
  referencePictureRoom,
  wardrobeRecordOf,
} from "../services/image/reference-budget.js";
import { resolveBaseUrl } from "./generate/generate-route-utils.js";
import {
  MARI_PREVIEW_CHAT_ID,
  MariImageValidationError,
  findMariPreviewFile,
  getMariImagesService,
  getMariPreviewAsset,
  isMariPreviewAssetRegenerable,
  readMariPreviewAssetSeed,
  swapMariPreviewAssetInMessage,
} from "../services/mari-db/mari-images.service.js";
import {
  compactVideoPromptText,
  excerptIllustrationPromptForVideo,
  resolveGalleryVideoNarrationSummary,
  formatRecentVideoContext,
  resolveGalleryVideoSourceExchange,
} from "../services/video/prompt-context.js";
import { resolveSceneVideoPrompt, SceneVideoPromptReviewError } from "../services/video/scene-video-prompt-review.js";
import {
  formatVideoAppearanceDetails,
  videoInstructionsUseAppearance,
} from "../services/video/appearance-reference.js";
import { writeRoleplayClipDirection } from "../services/video/roleplay-clip-writer.js";
import {
  generateConversationVideo,
  namesMentionedByPart,
  withoutQuotedSpeech,
  loadIllustratorContextSize,
} from "../services/generation/conversation-video-runtime.js";
import {
  ChatVideoError,
  generateAndSaveChatVideo,
  generateRoleplayClip,
  resolveChatVideoSetup,
  roleplayVideoFirstFrame,
  readWornFormVideoFrame,
  toVideoReferenceImage,
} from "../services/video/chat-video-generation.js";
import {
  readPreferredCharacterReferenceImage,
  readPreferredPersonaReferenceImage,
  recordedWardrobePathsFor,
} from "../services/image/illustrator-references.js";
import {
  attachVideoToMessage,
  buildChatVideoAttachment,
  resolveChatVideoAnchor,
  resolveSceneVideoConnectionId,
  type ChatVideoAnchor,
  serializeSceneVideo,
} from "../services/video/chat-video-messages.js";
import { isDebugAgentsEnabled } from "../config/runtime-config.js";
import { newId } from "../utils/id-generator.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { assertInsideDir, isAllowedImageBuffer, resolveInside } from "../utils/security.js";
import {
  sendValidatedMediaFile,
  validateImageAssetFile,
  validateVideoAssetFile,
} from "../utils/media-file-security.js";
import { debugJson, logger, logDebugOverride } from "../lib/logger.js";
import { tryParseJsonRecord } from "../lib/json-repair.js";
import { notFound } from "../utils/not-found.js";
import { parseJsonRecord, isRecord } from "../utils/large-json.js";
import { GALLERY_IMAGE_REGENERATE_RATE_LIMIT } from "../middleware/rate-limit.js";
import { readPersonaFields } from "@marinara-engine/shared";

/** A persona card row read as its fields (null when missing). */
const personaFieldsOrNull = <T extends Parameters<typeof readPersonaFields>[0]>(row: T | null) =>
  row ? readPersonaFields(row) : null;

const GALLERY_DIR = join(DATA_DIR, "gallery");
const SPRITES_DIR = join(DATA_DIR, "sprites");
const GAME_SCENE_VIDEOS_ROOT = join(DATA_DIR, "game-scene-videos");
const ALLOWED_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);
const GALLERY_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
const SCENE_VIDEO_FILENAME_RE = /^[A-Za-z0-9_-]+\.mp4$/;
const SCENE_VIDEO_GENERATION_TIMEOUT_MS = 31 * 60 * 1000;
const IMAGE_PROMPT_REWRITE_TIMEOUT_MS = 3 * 60 * 1000;

type ChatGalleryImageRow = NonNullable<Awaited<ReturnType<ReturnType<typeof createGalleryStorage>["getById"]>>>;
type ChatRow = NonNullable<Awaited<ReturnType<ReturnType<typeof createChatsStorage>["getById"]>>>;

interface ChatAssetBrowserItem {
  id: string;
  kind: "chat-gallery" | "character-gallery" | "persona-gallery" | "sprite";
  ownerType: "chat" | "character" | "persona";
  ownerId: string;
  ownerName: string;
  name: string;
  prompt: string;
  width: number | null;
  height: number | null;
  createdAt: string | null;
  url: string;
  cardUrl: string;
}

const generateSceneVideoSchema = z.object({
  chatId: z.string().min(1),
  galleryImageId: z.string().max(200).optional(),
  durationSeconds: z.number().int().min(1).max(60).optional(),
  aspectRatio: z.enum(["16:9", "9:16"]).optional(),
  promptOverride: z.string().trim().min(1).max(20_000).optional(),
  queueMediaGenerationRequests: z.boolean().optional().default(true),
  debugMode: z.boolean().optional().default(false),
});

type GenerateSceneVideoInput = z.infer<typeof generateSceneVideoSchema>;

class GallerySceneVideoRequestError extends Error {
  constructor(
    readonly statusCode: 400 | 404 | 502,
    message: string,
  ) {
    super(message);
    this.name = "GallerySceneVideoRequestError";
  }
}

const generateConversationSelfieSchema = z.object({
  characterId: z.string().min(1),
  context: z.string().max(2000).optional(),
  promptOverride: z.string().trim().min(1).max(200_000).optional(),
  negativePromptOverride: z.string().max(200_000).optional(),
  previewOnly: z.boolean().optional().default(false),
  queueImageGenerationRequests: z.boolean().optional().default(true),
  debugMode: z.boolean().optional().default(false),
});

const generateConversationVideoSchema = z.object({
  characterId: z.string().min(1),
  context: z.string().max(2000).optional(),
  /** Animate this gallery image (the clip then joins the newest reply) instead of sending a new video message. */
  galleryImageId: z.string().min(1).optional(),
  promptOverride: z.string().trim().min(1).max(200_000).optional(),
  /** The reviewed prompt of the selfie the clip starts from, when First frame makes one. */
  selfiePromptOverride: z.string().trim().min(1).max(200_000).optional(),
  selfieNegativePromptOverride: z.string().max(200_000).optional(),
  previewOnly: z.boolean().optional().default(false),
  queueMediaGenerationRequests: z.boolean().optional().default(true),
  debugMode: z.boolean().optional().default(false),
});

const mapsArtworkContextSchema = z
  .object({
    locationName: z.string().trim().max(200),
    locationDescription: z.string().trim().max(7_000),
    locationType: z.string().trim().max(120),
    parentLocationName: z.string().trim().max(200),
    parentLocationDescription: z.string().trim().max(7_000),
    locationPath: z.string().trim().max(2_000),
  })
  .strict();

const generateGalleryImageSchema = z.object({
  prompt: z.string().trim().min(1).max(7_000),
  title: z.string().trim().min(1).max(200).optional(),
  mapsArtworkContext: mapsArtworkContextSchema.optional(),
  promptOverride: z.string().trim().min(1).max(200_000).optional(),
  negativePromptOverride: z.string().max(200_000).optional(),
  debugMode: z.boolean().optional().default(false),
});

const galleryCharacterPromptSchema = z.object({
  name: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(1).max(20_000),
  negativePrompt: z.string().max(20_000).optional(),
  position: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
});

const extractedGalleryCharacterPromptSchema = galleryCharacterPromptSchema
  .extend({ position: galleryCharacterPromptSchema.shape.position.catch(undefined) })
  .strict();

/** Re-send an existing image's final request, possibly edited (#7767). */
export const regenerateGalleryImageSchema = z.object({
  prompt: z.string().trim().min(1).max(200_000),
  negativePrompt: z.string().max(200_000).optional(),
  characterPrompts: z.array(galleryCharacterPromptSchema).max(NOVELAI_V5_MAX_CHARACTER_PROMPTS).optional(),
  /** Another image connection to try; defaults to the one that made the image. */
  connectionId: z.string().trim().min(1).max(200).optional(),
  /** Message the image was opened from, so its attachment is swapped without scanning swipes. */
  messageId: z.string().trim().min(1).max(200).optional(),
  editMode: z.enum(["img2img", "infill"]).optional(),
  maskImage: z.string().trim().min(1).max(16_000_000).optional(),
  strength: z.number().finite().min(0.01).max(1).optional(),
  noise: z.number().finite().min(0).max(0.99).optional(),
  reuseSeed: z.boolean().optional(),
  debugMode: z.boolean().optional().default(false),
});

export const rewriteGalleryImagePromptSchema = regenerateGalleryImageSchema
  .omit({
    messageId: true,
    editMode: true,
    maskImage: true,
    strength: true,
    noise: true,
    reuseSeed: true,
  })
  .required({ negativePrompt: true, characterPrompts: true })
  .extend({ guidance: z.string().trim().max(4_000).optional() });

// #9387: Professor Mari's preview assets; chatId names her chat. Character prompts are the ones she sent with
// --character-prompts on a NovelAI connection.
const regenerateMariImageSchema = regenerateGalleryImageSchema.extend({
  chatId: z.string().trim().min(1).max(200).optional(),
});

const reviseMariImagePromptSchema = rewriteGalleryImagePromptSchema.extend({
  chatId: z.string().trim().min(1).max(200),
});

const rewrittenGalleryBasePromptSchema = regenerateGalleryImageSchema
  .pick({ prompt: true, negativePrompt: true })
  .required({ negativePrompt: true });

const extractedGalleryImagePromptSchema = rewrittenGalleryBasePromptSchema
  .extend({ characterPrompts: z.array(extractedGalleryCharacterPromptSchema).max(NOVELAI_V5_MAX_CHARACTER_PROMPTS) })
  .strict();

const rewrittenGalleryImagePromptSchema = rewrittenGalleryBasePromptSchema
  .extend({
    characterPrompts: z
      .array(
        z
          .object({
            id: z.number().int().nonnegative(),
            name: galleryCharacterPromptSchema.shape.name.optional(),
            prompt: z.string().trim().min(1).max(20_000),
            negativePrompt: z.string().max(20_000),
            position: extractedGalleryCharacterPromptSchema.shape.position,
          })
          .strict(),
      )
      .max(NOVELAI_V5_MAX_CHARACTER_PROMPTS),
  })
  .strict();

const previewGalleryImagesSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(200),
        title: z.string().trim().min(1).max(200),
        prompt: z.string().trim().min(1).max(7_000),
        mapsArtworkContext: mapsArtworkContextSchema.optional(),
      }),
    )
    .min(1)
    .max(500),
  debugMode: z.boolean().optional().default(false),
});

class GalleryImageRequestError extends Error {
  constructor(
    readonly statusCode: 400 | 404,
    message: string,
  ) {
    super(message);
    this.name = "GalleryImageRequestError";
  }
}

// Reject any chatId segment that could escape GALLERY_DIR (traversal, absolute
// path separators, empty, or NUL byte). Mirrors avatars.routes.ts isValidFilename
// but adds the empty/null-byte guards the gallery serve route omits.
export function isValidChatId(chatId: string): boolean {
  return (
    chatId.length > 0 &&
    !chatId.includes("..") &&
    !chatId.includes("/") &&
    !chatId.includes("\\") &&
    !chatId.includes("\0")
  );
}

function ensureDir(chatId: string) {
  const dir = join(GALLERY_DIR, chatId);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function parseChatMetadata(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
}

function buildGalleryImageUrl(image: { chatId?: string; filePath: string }, fallbackChatId: string) {
  const ownerChatId = image.chatId || fallbackChatId;
  const filename = storedGalleryFilename(image.filePath);
  return `/api/gallery/file/${encodeURIComponent(ownerChatId)}/${encodeURIComponent(filename)}`;
}

function expectedImageExt(ext: string): string {
  return ext === ".jpeg" ? "jpg" : ext.slice(1);
}

function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((value): value is string => typeof value === "string" && value.length > 0);
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string" && value.length > 0)
      : [];
  } catch {
    return [];
  }
}

function isSafeAssetSegment(value: string): boolean {
  return (
    value.length > 0 && !value.includes("..") && !value.includes("/") && !value.includes("\\") && !value.includes("\0")
  );
}

function getStoredFilename(filePath: string): string {
  return filePath.split(/[\\/]/).filter(Boolean).pop() ?? filePath;
}

function cardUrl(scope: string, ...segments: string[]): string {
  return `card://${scope}/${segments.map((segment) => encodeURIComponent(segment)).join("/")}`;
}

function getCharacterName(row: { data: unknown } | null, fallback: string): string {
  const data = parseJsonRecord(row?.data);
  return typeof data.name === "string" && data.name.trim() ? data.name.trim() : fallback;
}

function getPersonaName(row: { name?: string | null } | null, fallback: string): string {
  return typeof row?.name === "string" && row.name.trim() ? row.name.trim() : fallback;
}

function readTrimmedString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

async function resolveGalleryImageConnection(
  app: FastifyInstance,
  chatMode: string,
  metadata: Record<string, unknown>,
) {
  const agents = createAgentsStorage(app.db);
  const connections = createConnectionsStorage(app.db);
  const illustrator = await agents.getByType("illustrator").catch((err) => {
    logger.warn(err, "[gallery/generate-image] Failed to read Illustrator settings");
    return null;
  });
  const configuredId = resolveIllustratorImageConnectionId(
    chatMode,
    metadata,
    parseJsonRecord(illustrator?.settings).imageConnectionId,
  );
  let connection = configuredId ? await connections.getWithKey(configuredId) : null;
  if (configuredId && connection?.provider !== "image_generation") {
    connection = null;
  }
  if (configuredId && !connection) {
    logger.warn(
      "[gallery/generate-image] Image connection %s could not be resolved; using the default Images connection",
      configuredId,
    );
  }
  connection ??= await connections.getDefaultForImageGeneration();
  return { connection, connections };
}

export function resolveGalleryImageTarget(connection: {
  model: string | null;
  baseUrl: string | null;
  imageGenerationSource?: string | null;
  imageService?: string | null;
}) {
  const imageModel = connection.model || "";
  const imageSource = connection.imageGenerationSource || imageModel;
  return {
    imageModel,
    imageBaseUrl: connection.baseUrl || "https://image.pollinations.ai",
    imageSource,
    imageServiceHint: connection.imageService || imageSource,
  };
}

export function resolveGalleryCaptionLimit({
  imageModel,
  imageBaseUrl,
  imageSource,
  imageServiceHint,
}: ReturnType<typeof resolveGalleryImageTarget>): number {
  return supportsNovelAiCharacterPrompts({ baseUrl: imageBaseUrl, model: imageModel }) &&
    resolveImageBackend(imageSource, imageBaseUrl, imageServiceHint, imageModel) === "novelai"
    ? resolveNovelAiCharacterPromptLimit(imageModel)
    : 0;
}

export function galleryCaptionLimitError(limit: number, count: number): string | null {
  return limit > 0 && count > limit
    ? `This NovelAI model accepts up to ${limit} character prompts. Clear the extra character prompts or select another image model.`
    : null;
}

export async function resolveRegenerationImageConnection(
  app: FastifyInstance,
  connections: ReturnType<typeof createConnectionsStorage>,
  chatMode: string,
  metadata: Record<string, unknown>,
  selectedId: string | undefined,
  recordedId: string | null | undefined,
) {
  const preferredId = selectedId ?? recordedId;
  const preferred = preferredId ? await connections.getWithKey(preferredId) : null;
  if (preferred?.provider === "image_generation") return preferred;
  if (selectedId) return null;

  // Conversation selfies use the image connection configured for the chat.
  const conversationId =
    chatMode === "conversation"
      ? resolveSelfieImageConnectionId(
          metadata,
          selfieFollowsImagesDefault(metadata) ? (await connections.getDefaultForImageGeneration())?.id : null,
        ) || null
      : null;
  const conversation = conversationId ? await connections.getWithKey(conversationId) : null;
  if (conversation?.provider === "image_generation") return conversation;
  return (await resolveGalleryImageConnection(app, chatMode, metadata)).connection;
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0);
}

/**
 * The card's appearance text and its Image Appearance Override, kept apart (#7243).
 *
 * #7053 folded the override into the appearance, which left the prompt-builder with
 * the override alone — an unexplained token for a ComfyUI LoRA user — and no visual
 * context, so it discarded the token and invented a look.
 */
function getCharacterAppearance(data: Record<string, unknown>): {
  appearance: string;
  imageAppearance: string;
} {
  const extensions = parseJsonRecord(data.extensions);
  const appearance = (
    typeof extensions.appearance === "string"
      ? extensions.appearance
      : typeof data.appearance === "string"
        ? data.appearance
        : typeof data.description === "string"
          ? data.description
          : ""
  ).trim();
  return { appearance, imageAppearance: readImageAppearanceOverride(extensions, null) ?? "" };
}

function titleCaseSlug(value: string): string {
  return value
    .split(/[-_:\s]+/)
    .map((part) => (part ? `${part[0]!.toUpperCase()}${part.slice(1)}` : ""))
    .filter(Boolean)
    .join(" ");
}

function sceneTitleFromGalleryImage(image: ChatGalleryImageRow): string {
  const promptTitle = excerptIllustrationPromptForVideo(image.prompt, 96);
  if (promptTitle) return promptTitle;
  const filename = basename(image.filePath).replace(/\.[^.]+$/, "");
  return titleCaseSlug(filename) || "Selected illustration";
}

function sourceGalleryImagePathForMetadata(image: ChatGalleryImageRow): string {
  return `gallery/${image.filePath.replace(/\\/g, "/")}`;
}

// Kept apart from roleplay-clip-writer's copy on purpose: these reads off this file's parseChatMetadata binding are
// how the capability guard (capability-gm-verbs regression) knows `scenario` is the Engine's own chat-metadata key.
// A shared helper reading it off a parameter is invisible to that sweep, which would let a package claim the key.
function buildRoleplayVideoSettingLine(chat: ChatRow, meta: Record<string, unknown>, maxPartLength: number): string {
  const parts = [
    readTrimmedString(meta.groupScenarioText),
    readTrimmedString(meta.scenario),
    readTrimmedString(meta.sceneInstructions),
    readTrimmedString(meta.background),
    chat.name,
  ].filter((part): part is string => Boolean(part));
  const setting = Array.from(new Set(parts.map((part) => compactVideoPromptText(part, maxPartLength)).filter(Boolean)));
  return setting.length ? setting.join("; ") : "Current roleplay scene";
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

function buildSpriteAssets(
  ownerId: string,
  ownerName: string,
  ownerType: "character" | "persona",
): ChatAssetBrowserItem[] {
  const dir = join(SPRITES_DIR, ownerId);
  if (!existsSync(dir)) return [];

  try {
    return listSpriteCatalog(ownerId).sprites.map(({ filename, expression, label, url }) => {
      const cleanExpression = (label ?? expression).replace(/^full[_-]/i, "");
      return {
        id: `sprite:${ownerType}:${ownerId}:${filename}`,
        kind: "sprite" as const,
        ownerType,
        ownerId,
        ownerName,
        name: cleanExpression || filename,
        prompt: "",
        width: null,
        height: null,
        createdAt: null,
        url,
        cardUrl: cardUrl("sprites", ownerId, filename),
      };
    });
  } catch {
    return [];
  }
}

function spriteMatchesTarget(
  filename: string,
  category: "facial" | "fullbody",
  target: string,
  label?: string,
): boolean {
  const ext = extname(filename);
  const expression = filename.slice(0, -ext.length).toLowerCase();
  const targetExt = extname(target);
  const targetBase = (targetExt ? target.slice(0, -targetExt.length) : target).toLowerCase();
  const targetFile = target.toLowerCase();

  if (targetExt && filename.toLowerCase() === targetFile) return true;

  if (category === "facial") {
    if (/^full[_-]/i.test(expression)) return false;
    return expression === targetBase || label?.toLowerCase() === targetBase;
  }

  return (
    expression === targetBase ||
    expression === `full_${targetBase}` ||
    expression.replace(/^full[_-]/, "") === targetBase ||
    label?.toLowerCase().replace(/^full[_-]/, "") === targetBase
  );
}

export async function reviseImagePromptDraft(
  app: FastifyInstance,
  reply: FastifyReply,
  chat: { id: string; mode: string; metadata: unknown; connectionId: string | null },
  input: z.infer<typeof rewriteGalleryImagePromptSchema>,
  recordedConnectionId: string | null | undefined,
) {
  const signal = createResponseAbortSignal(reply, IMAGE_PROMPT_REWRITE_TIMEOUT_MS, "Gallery prompt rewriting");
  const chatId = chat.id;
  const metadata = parseChatMetadata(chat.metadata);
  const connections = createConnectionsStorage(app.db);
  const imageConnection = await resolveRegenerationImageConnection(
    app,
    connections,
    chat.mode,
    metadata,
    input.connectionId,
    recordedConnectionId,
  );
  if (input.connectionId && !imageConnection) {
    return reply.status(400).send({ error: "That image connection no longer exists." });
  }

  const imageTarget = imageConnection ? resolveGalleryImageTarget(imageConnection) : null;
  const captionLimit = imageTarget ? resolveGalleryCaptionLimit(imageTarget) : 0;
  const captionLimitError = galleryCaptionLimitError(captionLimit, input.characterPrompts.length);
  if (captionLimitError) return reply.status(400).send({ error: captionLimitError });
  const hasDraftCaptions = input.characterPrompts.length > 0;
  const userPrompt = JSON.stringify({
    prompt: input.prompt,
    negativePrompt: input.negativePrompt,
    // Without native captions, generation appends them to the prompt, so the model revises them too.
    ...(captionLimit > 0 || hasDraftCaptions
      ? { characterPrompts: input.characterPrompts.map((character, id) => ({ ...character, id })) }
      : {}),
    guidance: input.guidance ?? "",
  });
  if (userPrompt.length > 24_000) {
    return reply
      .status(400)
      .send({ error: "This prompt draft is too long for AI rewriting. Shorten the draft and try again." });
  }

  let runtime;
  let visibleMaxTokens;
  try {
    const illustrator = await createAgentsStorage(app.db).getByType("illustrator");
    visibleMaxTokens = normalizeAgentMaxTokens(parseJsonRecord(illustrator?.settings).maxTokens);
    const promptConnectionId =
      readTrimmedString(metadata.illustratorPromptConnectionId) ??
      readTrimmedString(illustrator?.connectionId) ??
      resolveAgentsDefaultConnectionId({
        useLocalSidecarAsAgentsDefault: sidecarModelService.getConfig().useAsAgentsDefault,
        localSidecarAvailable: sidecarModelService.getConfiguredModelRef() !== null,
        rowDefaultConnectionId: (await connections.getDefaultForAgents())?.id ?? null,
      }) ??
      chat.connectionId;
    runtime = await resolveIllustratorPromptRuntime({
      chatMetadata: metadata,
      defaultConnection: null,
      defaultConnectionId: promptConnectionId,
      connections,
      resolveBaseUrl,
    });
  } catch {
    logger.warn("[gallery/regenerate/prompt] Prompt Model unavailable for chat %s", chatId);
    return reply
      .status(400)
      .send({ error: "The Prompt Model is unavailable. Check the Illustrator and Agents model settings." });
  }

  const systemPrompt = appendImagePromptInstructions(
    [
      "Revise this existing image-generation draft according to the guidance field.",
      "Preserve the draft's subject, details, style and prompt syntax except where the guidance requests changes.",
      "If guidance is empty, offer alternate wording that faithfully describes the same image.",
      ...(captionLimit > 0
        ? [
            "This image connection supports native NovelAI character prompts. Apply changes to the main, negative and character prompts where relevant. Keep the main scene and individual character captions separate.",
            ...(hasDraftCaptions
              ? [
                  'Return only JSON in the format {"prompt":"…","negativePrompt":"…","characterPrompts":[{"id":0,"prompt":"…","negativePrompt":"…"}]}.',
                  "Return one entry for each input character with the same id. Add entries only for new characters requested in the guidance. For each new character, include a short name and assign the next unused id starting at the number of input characters. Update the main prompt's character counts and shared actions as needed.",
                  `Return at most ${captionLimit} captions in total.`,
                  "Omit position to keep an existing character's placement or leave a new character's placement automatic. If the guidance requests placement, include position as an object with numeric x and y between 0 and 1, where x runs left to right and y runs top to bottom.",
                ]
              : [
                  'Return only JSON in the format {"prompt":"…","negativePrompt":"…","characterPrompts":[{"name":"…","prompt":"…","negativePrompt":"…"}]}.',
                  "When a separate caption helps fulfill the guidance, move character-specific details from the draft into one caption per visible subject, including solo subjects. Use a short descriptive name if the draft gives no name. Keep counts, shared actions, composition and setting in the main prompt.",
                  `Return at most ${captionLimit} captions. Use an empty array when no separate caption is needed. Preserve the draft's characters.`,
                  ...NOVELAI_CHARACTER_PROMPT_RULES,
                ]),
          ]
        : hasDraftCaptions
          ? [
              'This image model has no native character prompts. Each character caption is appended to the main prompt as "name: prompt", so apply changes to the main, negative and character prompts where relevant, and keep them consistent.',
              'Return only JSON in the format {"prompt":"…","negativePrompt":"…","characterPrompts":[{"id":0,"prompt":"…","negativePrompt":"…"}]}.',
              "Return one entry for each input character with the same id. Do not add or remove characters; describe any new character in the main prompt.",
            ]
          : [
              "Apply changes to the main and negative prompts where relevant. Keep character descriptions in the main prompt.",
              'Return only JSON in the format {"prompt":"…","negativePrompt":"…"}.',
            ]),
      "Use an empty string for any negative prompt that should be blank.",
      "Image prompt instructions apply to the strings inside this JSON format.",
    ].join("\n"),
    resolveImagePromptWriterInstructions(imageConnection),
  );
  logDebugOverride(
    input.debugMode || isDebugAgentsEnabled(),
    "[debug/gallery/regenerate/prompt] system:\n%s\nuser:\n%s",
    systemPrompt,
    userPrompt,
  );
  const rejectRewrite = (error: string) => {
    logger.warn("[gallery/regenerate/prompt] Rewrite failed for chat %s: %s", chatId, error);
    return reply.status(502).send({ error });
  };
  const messages: ChatMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];
  let result;
  try {
    signal.throwIfAborted();
    result = await runtime.provider.chatComplete(messages, {
      model: runtime.model,
      ...(runtime.suppressModelParameters ? {} : runtime.resolveAgentPromptOptions(visibleMaxTokens, messages, 0.55)),
      suppressModelParameters: runtime.suppressModelParameters,
      preserveContext: true,
      enableCaching: runtime.enableCaching,
      anthropicExtendedCacheTtl: runtime.anthropicExtendedCacheTtl,
      signal,
    });
  } catch {
    return rejectRewrite("The Prompt Model request failed. Try again or check its connection.");
  }
  if (result.finishReason === "length") {
    return rejectRewrite(
      "The Prompt Model reached its output limit. Increase the limit or shorten the draft and try again.",
    );
  }
  const raw = (result.content ?? "").replace(/^\s*<think>[\s\S]*?<\/think>/i, "").trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(raw)?.[1] ?? raw;
  // Repair syntax only when the model supplied an object with a closing brace.
  const json = fenced.match(/\{[\s\S]*\}/)?.[0];
  const parsed = json ? tryParseJsonRecord(json) : null;
  if (!parsed) return rejectRewrite("The Prompt Model did not return a valid JSON object. Try revising again.");

  const invalidFields = "The Prompt Model returned missing or invalid prompt fields. Try revising again.";
  if (captionLimit === 0 && !hasDraftCaptions) {
    const base = rewrittenGalleryBasePromptSchema.safeParse(parsed);
    if (!base.success) return rejectRewrite(invalidFields);
    return { ...base.data, characterPrompts: [] };
  }
  if (captionLimit === 0) {
    // Revised in place: names and positions stay, so the captions still work if the user switches back to NovelAI.
    const revision = rewrittenGalleryImagePromptSchema.safeParse(parsed);
    if (!revision.success) return rejectRewrite(invalidFields);
    const byId = new Map(revision.data.characterPrompts.map((character) => [character.id, character]));
    if (
      byId.size !== input.characterPrompts.length ||
      revision.data.characterPrompts.length !== byId.size ||
      input.characterPrompts.some((_, id) => !byId.has(id))
    ) {
      return rejectRewrite("The Prompt Model returned missing, duplicate, or extra character IDs. Try revising again.");
    }
    return {
      prompt: revision.data.prompt,
      negativePrompt: revision.data.negativePrompt,
      characterPrompts: input.characterPrompts.map((original, id) => {
        const { prompt, negativePrompt } = byId.get(id)!;
        return { ...original, prompt, negativePrompt };
      }),
    };
  }
  if (Array.isArray(parsed.characterPrompts) && parsed.characterPrompts.length > captionLimit) {
    return rejectRewrite(
      `The Prompt Model returned ${parsed.characterPrompts.length} character prompts, but this NovelAI model accepts up to ${captionLimit}. Ask for fewer characters or select another image model.`,
    );
  }
  if (!hasDraftCaptions) {
    const extracted = extractedGalleryImagePromptSchema.safeParse(parsed);
    if (!extracted.success) return rejectRewrite(invalidFields);
    return extracted.data;
  }
  const revision = rewrittenGalleryImagePromptSchema.safeParse(parsed);
  if (!revision.success) return rejectRewrite(invalidFields);
  const revised = revision.data;
  const byId = new Map(revised.characterPrompts.map((character) => [character.id, character]));
  if (
    byId.size < input.characterPrompts.length ||
    byId.size !== revised.characterPrompts.length ||
    revised.characterPrompts.some((_, id) => !byId.has(id))
  ) {
    return rejectRewrite(
      "The Prompt Model returned missing, duplicate, or out-of-sequence character IDs. Try revising again.",
    );
  }
  return {
    prompt: revised.prompt,
    negativePrompt: revised.negativePrompt,
    characterPrompts: Array.from({ length: byId.size }, (_, id) => {
      const original = input.characterPrompts[id];
      const { name, prompt, negativePrompt, position } = byId.get(id)!;
      return {
        name: original?.name ?? name ?? `Character ${id + 1}`,
        prompt,
        negativePrompt,
        position: position ?? original?.position,
      };
    }),
  };
}

export async function galleryRoutes(app: FastifyInstance) {
  const storage = createGalleryStorage(app.db);
  const chats = createChatsStorage(app.db);
  const characters = createCharactersStorage(app.db);
  const characterGallery = createCharacterGalleryStorage(app.db);
  const personaGallery = createPersonaGalleryStorage(app.db);

  async function resolveGalleryImageGenerationContext(chatId: string, debugMode: boolean) {
    const chat = await chats.getById(chatId);
    if (!chat) throw new GalleryImageRequestError(404, "Chat not found");
    if (!new Set(["roleplay", "game"]).has(chat.mode)) {
      throw new GalleryImageRequestError(400, "Gallery image generation is available in Roleplay and Game modes.");
    }

    const metadata = parseChatMetadata(chat.metadata);
    if (chat.mode === "game" && metadata.enableSpriteGeneration !== true) {
      throw new GalleryImageRequestError(400, "Enable Game Illustrator in Chat settings before creating map artwork.");
    }
    if (chat.mode === "game" && !readTrimmedString(metadata.gameImageConnectionId)) {
      throw new GalleryImageRequestError(400, "Choose the Game Illustrator image connection in Chat settings first.");
    }
    const { connection: imageConnection, connections } = await resolveGalleryImageConnection(app, chat.mode, metadata);
    if (!imageConnection) {
      throw new GalleryImageRequestError(
        400,
        "Choose an image connection for Illustrator or set a default Images connection first.",
      );
    }

    const debugOverrideEnabled = debugMode || isDebugAgentsEnabled();
    const debugLog = (message: string, ...args: unknown[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    const imageSettings = await loadImageGenerationUserSettings(app.db);
    const imageDefaults = resolveConnectionImageDefaults(imageConnection);
    const setupConfig = parseJsonRecord(metadata.gameSetupConfig);
    const styleProfileId =
      readTrimmedString(setupConfig.imageStyleProfileId) ??
      readTrimmedString(metadata.imageStyleProfileId) ??
      imageDefaults?.styleProfileId ??
      imageSettings.styleProfiles.defaultProfileId;
    const styleProfile = findImageStyleProfile(imageSettings.styleProfiles, styleProfileId);
    const artStyle = resolveGameSetupArtStylePrompt(setupConfig);
    const genre = readTrimmedString(setupConfig.genre);
    const setting = readTrimmedString(setupConfig.setting);
    const worldOverview = readTrimmedString(metadata.gameWorldOverview);
    const imagePromptInstructions = readTrimmedString(metadata.gameImagePromptInstructions);
    const imageTarget = resolveGalleryImageTarget(imageConnection);
    const imageFallback = await resolveImageConnectionFallback(connections, imageConnection.id);

    return {
      chat,
      imageConnection,
      imageSettings,
      imageDefaults,
      styleProfileId,
      styleProfile,
      artStyle,
      genre,
      setting,
      worldOverview,
      imagePromptInstructions,
      ...imageTarget,
      imageFallback,
      debugLog,
      promptOverridesStorage: createPromptOverridesStorage(app.db),
    };
  }

  async function compileGalleryImageRequest(
    context: Awaited<ReturnType<typeof resolveGalleryImageGenerationContext>>,
    input: {
      title?: string;
      prompt: string;
      mapsArtworkContext?: z.infer<typeof mapsArtworkContextSchema>;
      promptOverride?: string;
      negativePromptOverride?: string;
    },
  ) {
    const compiled = await buildBackgroundProviderPrompt({
      chatId: context.chat.id,
      locationSlug: input.title?.trim() || "Gallery image",
      sceneDescription: input.prompt.trim(),
      mapsArtworkContext: {
        locationName: input.mapsArtworkContext?.locationName || input.title?.trim() || "Gallery image",
        locationDescription: input.mapsArtworkContext?.locationDescription || input.prompt.trim(),
        locationType: input.mapsArtworkContext?.locationType || "Location",
        parentLocationName: input.mapsArtworkContext?.parentLocationName || "",
        parentLocationDescription: input.mapsArtworkContext?.parentLocationDescription || "",
        locationPath:
          input.mapsArtworkContext?.locationPath || input.mapsArtworkContext?.locationName || input.title?.trim() || "",
        genre: context.genre ?? "",
        campaignArtStyle: context.artStyle,
        imageInstructions: context.imagePromptInstructions ?? "",
      },
      imgModel: context.imageModel,
      imgBaseUrl: context.imageBaseUrl,
      imgApiKey: context.imageConnection.apiKey || "",
      imgSource: context.imageSource,
      imgService: context.imageServiceHint,
      imgEndpointId: context.imageConnection.imageEndpointId || undefined,
      imgComfyWorkflow: context.imageConnection.comfyuiWorkflow || undefined,
      imgDefaults: context.imageDefaults,
      imgFallback: context.imageFallback,
      styleProfiles: context.imageSettings.styleProfiles,
      styleProfileId: context.styleProfileId,
      promptOverridesStorage: context.promptOverridesStorage,
      size: context.imageSettings.background,
      preserveFullBackgroundPrompt: true,
    });
    const reviewed = resolveReviewedImagePromptSubmission({
      generatedPrompt: compiled.prompt,
      generatedNegativePrompt: compiled.negativePrompt,
      promptOverride: input.promptOverride,
      negativePromptOverride: input.negativePromptOverride,
    });
    const size = resolveImagePromptReviewSize({
      connection: context.imageConnection,
      prompt: reviewed.prompt,
      width: context.imageSettings.background.width,
      height: context.imageSettings.background.height,
      imageDefaults: context.imageDefaults,
    });
    return { ...compiled, ...reviewed, ...size };
  }

  async function collectChatAssetParticipants(chat: {
    id: string;
    characterIds?: unknown;
    personaId?: string | null;
    personaCharacterId?: string | null;
  }) {
    const characterIds = new Set(parseStringArray(chat.characterIds));
    if (chat.personaCharacterId) characterIds.add(chat.personaCharacterId);
    const personaIds = new Set<string>();
    if (chat.personaId) personaIds.add(chat.personaId);

    const messages = await chats.listMessages(chat.id);
    for (const message of messages) {
      if (typeof message.characterId === "string" && message.characterId.trim()) {
        characterIds.add(message.characterId);
      }
      const extra = parseJsonRecord(message.extra);
      const personaSnapshot = isRecord(extra.personaSnapshot) ? extra.personaSnapshot : null;
      if (typeof personaSnapshot?.personaId === "string" && personaSnapshot.personaId.trim()) {
        if (personaSnapshot.source === "character") characterIds.add(personaSnapshot.personaId);
        else personaIds.add(personaSnapshot.personaId);
      }
    }

    return {
      characterIds: Array.from(characterIds),
      personaIds: Array.from(personaIds),
    };
  }

  async function collectChatSceneCharacterNames(chat: {
    id: string;
    characterIds?: unknown;
    personaId?: string | null;
  }): Promise<string[]> {
    const names = new Set<string>();
    const { characterIds, personaIds } = await collectChatAssetParticipants(chat);
    for (const characterId of characterIds.slice(0, 8)) {
      const character = await characters.getById(characterId, chat.id);
      const name = getCharacterName(character, "");
      if (name) names.add(name);
    }
    for (const personaId of personaIds.slice(0, 2)) {
      const persona = await characters.getPersona(personaId, chat.id).then(personaFieldsOrNull);
      const name = getPersonaName(persona, "");
      if (name) names.add(name);
    }
    return Array.from(names).slice(0, 10);
  }

  /**
   * Who a Roleplay clip shows, read from its prompt: chat characters and the persona named in full or by a name part
   * no one else in the chat shares. Gives their ids (for galleries) and their appearance lines.
   */
  async function resolveRoleplayClipCast(
    chat: Awaited<ReturnType<typeof chats.getById>> & {},
    promptText: string,
  ): Promise<{ characterIds: string[]; appearanceBlock: string | null }> {
    const chatCharacters = [];
    for (const id of (await collectChatAssetParticipants(chat)).characterIds) {
      const row = await characters.getById(id, chat.id);
      if (!row) continue;
      const data = parseJsonRecord(row.data);
      chatCharacters.push({
        id,
        name: readTrimmedString(data.name) ?? "",
        avatarPath: row.avatarPath ?? null,
        appearance: getCharacterAppearance(data).appearance,
      });
    }
    // A character played as the user is already listed; a persona joins when the prompt names them.
    const identity = await resolveChatUserIdentity(characters, chat);
    const persona =
      identity?.source === "persona"
        ? {
            id: identity.id,
            name: identity.name,
            avatarPath: identity.avatarPath,
            appearance: identity.appearance,
            appearanceOverride: identity.imageAppearanceOverride || null,
          }
        : null;
    const members = [...chatCharacters, ...(persona ? [persona] : [])].map(({ id, name }) => ({ id, name }));
    const mentioned = namesMentionedByPart(withoutQuotedSpeech(promptText), members);
    const cast = await resolveIllustratorCharacterReferences({
      charactersStore: characters,
      chatProjection: { chatId: chat.id, getById: characters.getById },
      chatCharacters,
      persona,
      requestedNames: members.filter(({ id }) => mentioned.has(id)).map(({ name }) => name),
      promptText,
      fallbackToChatCharacters: false,
      includeReferenceImages: false,
    });
    return {
      characterIds: cast.personaId ? [...cast.characterIds, cast.personaId] : cast.characterIds,
      appearanceBlock: cast.appearanceBlock,
    };
  }

  /**
   * The Roleplay video director's prompt for a clip: written by the Prompt Model from the exchange it shows,
   * following the video connection's Video Prompting Instructions, with the named characters' appearance lines
   * when the chat sends appearance with videos.
   */
  async function writeRoleplayClipPrompt(args: {
    chat: Awaited<ReturnType<typeof chats.getById>> & {};
    meta: Record<string, unknown>;
    videoConn: { videoPromptInstructions?: string | null };
    videoRuntime: ReturnType<typeof resolveGameVideoRuntime>;
    durationSeconds: number;
    aspectRatio: "16:9" | "9:16";
    sourceExchange: string;
    referenceImagePrompt: string;
    characterNames: string[];
    /** The clip has no picture of this moment, so the director describes the scene (Roleplay Clip Director). */
    withoutPicture?: boolean;
    debugMode?: boolean;
    signal?: AbortSignal;
  }): Promise<string> {
    // Instructions that speak to appearance get the people's appearance details to build in, as Illustrator clips do;
    // otherwise the named characters' appearance lines go after the prompt.
    const appearanceInPrompt =
      args.meta.illustratorVideoIncludeCharacterAppearance === true &&
      videoInstructionsUseAppearance(args.videoConn.videoPromptInstructions);
    let promptDraft: string;
    try {
      // The shared writer: the video connection's Video Prompting Instructions decide the prompt's format.
      promptDraft = await writeRoleplayClipDirection(app.db, {
        chat: args.chat,
        meta: args.meta,
        setup: {
          videoConn: args.videoConn,
          runtime: args.videoRuntime,
          durationSeconds: args.durationSeconds,
          aspectRatio: args.aspectRatio,
        },
        sourceExchange: args.sourceExchange,
        referenceImagePrompt: args.referenceImagePrompt,
        characterNames: args.characterNames,
        appearanceDetails: appearanceInPrompt
          ? formatVideoAppearanceDetails(
              (await resolveRoleplayClipCast(args.chat, args.sourceExchange)).appearanceBlock,
            )
          : undefined,
        withoutPicture: args.withoutPicture === true,
        debugMode: args.debugMode,
        signal: args.signal,
      });
    } catch (err) {
      if (err instanceof ChatVideoError) throw new GallerySceneVideoRequestError(err.statusCode, err.message);
      throw err;
    }
    if (args.meta.illustratorVideoIncludeCharacterAppearance === true && !appearanceInPrompt) {
      // The characters the direction names get their appearance lines, as Illustrator images do.
      const { appearanceBlock } = await resolveRoleplayClipCast(args.chat, promptDraft);
      if (appearanceBlock) promptDraft = `${promptDraft}\n\n${appearanceBlock}`;
    }
    return promptDraft;
  }

  async function prepareGallerySceneVideoRequest(input: GenerateSceneVideoInput, signal?: AbortSignal) {
    if (!isValidChatId(input.chatId)) {
      throw new GallerySceneVideoRequestError(400, "Invalid chatId");
    }

    const connections = createConnectionsStorage(app.db);
    const promptOverridesStorage = createPromptOverridesStorage(app.db);
    const chat = await chats.getById(input.chatId);
    if (!chat) throw new GallerySceneVideoRequestError(404, "Chat not found");

    const meta = parseChatMetadata(chat.metadata);
    const videoConnectionId = await resolveSceneVideoConnectionId(meta, connections);
    if (!videoConnectionId) {
      throw new GallerySceneVideoRequestError(400, "No video generation connection is configured for this chat.");
    }

    const videoConn = await connections.getWithKey(videoConnectionId);
    if (!videoConn) throw new GallerySceneVideoRequestError(404, "Video generation connection not found");
    if (videoConn.provider !== "video_generation") {
      throw new GallerySceneVideoRequestError(400, "The selected connection is not a video generation connection.");
    }

    const requestedGalleryImageId = input.galleryImageId?.trim();
    const galleryImages = requestedGalleryImageId ? [] : await storage.listByChatId(input.chatId);
    const galleryImage = requestedGalleryImageId
      ? await storage.getById(requestedGalleryImageId, input.chatId)
      : (galleryImages[0] ?? null);
    if (!galleryImage || galleryImage.chatId !== input.chatId) {
      throw new GallerySceneVideoRequestError(
        404,
        requestedGalleryImageId
          ? "Gallery illustration not found"
          : "Add or generate a gallery image before generating a scene video.",
      );
    }

    const videoRuntime = resolveGameVideoRuntime(videoConn);
    const videoSettings = normalizeVideoGenerationUserSettings(
      await createAppSettingsStorage(app.db).get(VIDEO_GENERATION_SETTINGS_KEY),
    );
    const fallbackDurationSeconds = videoRuntime.hasStoredDefaults
      ? videoRuntime.activeDefaults.durationSeconds
      : videoSettings.sceneVideoDurationSeconds;
    const durationSeconds = Math.min(
      videoRuntime.maxDurationSeconds,
      Math.max(videoRuntime.minDurationSeconds, Math.trunc(input.durationSeconds ?? fallbackDurationSeconds)),
    );
    const aspectRatio = input.aspectRatio ?? videoRuntime.activeDefaults.aspectRatio;
    const messages = await chats.listMessages(input.chatId);
    const swipes = await chats.listSwipesByMessageIds(messages.map((message) => message.id));
    const characterNames = await collectChatSceneCharacterNames(chat);
    let promptDraft = input.promptOverride?.trim() ?? "";
    if (!promptDraft && chat.mode === "roleplay") {
      // The same recent messages Illustrator reads (its context size), ending where the picture was made.
      const { sourceMessageId } = resolveGalleryVideoSourceExchange(messages, swipes, galleryImage.id);
      const recentContext = formatRecentVideoContext(messages, {
        count: await loadIllustratorContextSize(app.db),
        endMessageId: sourceMessageId,
      });
      promptDraft = await writeRoleplayClipPrompt({
        chat,
        meta,
        videoConn,
        videoRuntime,
        durationSeconds,
        aspectRatio,
        sourceExchange:
          recentContext || "Animate the illustrated Roleplay scene without advancing into a new story beat.",
        referenceImagePrompt: galleryImage.prompt ?? "",
        characterNames,
        debugMode: input.debugMode,
        signal,
      });
    } else if (!promptDraft) {
      promptDraft = await loadGameVideoPrompt({
        promptOverridesStorage,
        meta,
        debugMode: input.debugMode,
        ctx: {
          sceneTitle: compactVideoPromptText(sceneTitleFromGalleryImage(galleryImage), videoRuntime.promptLimits.title),
          narrationSummary: resolveGalleryVideoNarrationSummary(
            messages,
            swipes,
            galleryImage.id,
            videoRuntime.promptLimits.narrationSummary,
          ),
          illustrationPrompt:
            excerptIllustrationPromptForVideo(galleryImage.prompt, videoRuntime.promptLimits.illustrationPrompt) ||
            "Use the supplied first-frame gallery image as the visual source.",
          charactersLine: characterNames.length
            ? characterNames.join(", ")
            : "preserve any visible characters from the supplied image",
          settingLine: buildRoleplayVideoSettingLine(chat, meta, videoRuntime.promptLimits.artStyle),
          artStyleLine: "match the supplied gallery image",
          durationSeconds,
          aspectRatio,
          sourceIllustrationLine: `Use the selected gallery image (${galleryImage.id}) as the first frame/reference image.`,
        },
      });
    }
    const prompt = resolveSceneVideoPrompt({
      generatedPrompt: promptDraft,
      promptOverride: input.promptOverride,
      maxPromptLength: videoRuntime.promptLimits.finalPrompt,
    });
    return {
      chatMode: chat.mode,
      videoConnectionId,
      galleryImage,
      videoRuntime,
      durationSeconds,
      aspectRatio,
      prompt,
    };
  }

  async function findContextualSprite(
    chat: { id: string; characterIds?: unknown; personaId?: string | null },
    category: "facial" | "fullbody",
    target: string,
  ) {
    const { characterIds, personaIds } = await collectChatAssetParticipants(chat);
    const ownerIds = [...characterIds, ...personaIds];
    let labelMatch: { ownerId: string; filename: string } | null = null;
    for (const ownerId of ownerIds) {
      if (!isSafeAssetSegment(ownerId)) continue;
      const dir = join(SPRITES_DIR, ownerId);
      if (!existsSync(dir)) continue;
      try {
        const sprites = listSpriteCatalog(ownerId).sprites;
        const match = sprites.find((sprite) => spriteMatchesTarget(sprite.filename, category, target));
        if (match) return { ownerId, filename: match.filename };
        if (!labelMatch) {
          const labeled = sprites.find((sprite) =>
            spriteMatchesTarget(sprite.filename, category, target, sprite.label),
          );
          if (labeled) labelMatch = { ownerId, filename: labeled.filename };
        }
      } catch {
        // Ignore unreadable sprite folders and continue to the next participant.
      }
    }
    return labelMatch;
  }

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
      if (!storedFile || !existsSync(storedFile.absolutePath)) {
        return notFound(reply, "Not found");
      }
      const validatedImage = await validateImageAssetFile(storedFile.absolutePath, storedFile.filename);
      if (!validatedImage) return notFound(reply, "Not found");
      return sendValidatedMediaFile(reply, validatedImage, { method: req.method, rangeHeader: req.headers.range });
    }

    if (parts[0] === "sprites" && (parts[1] === "facial" || parts[1] === "fullbody") && parts[2]) {
      const target = parts[2];
      if (!isSafeAssetSegment(target)) return reply.status(400).send({ error: "Invalid sprite target" });
      const match = await findContextualSprite(chat, parts[1], target);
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
  app.get<{ Params: { chatId: string } }>("/assets/:chatId", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const assets: ChatAssetBrowserItem[] = [];
    const chatImages = await storage.listByChatId(chatId);
    for (const image of chatImages) {
      const filename = getStoredFilename(image.filePath);
      assets.push({
        id: `chat-gallery:${image.id}`,
        kind: "chat-gallery" as const,
        ownerType: "chat" as const,
        ownerId: chatId,
        ownerName: chat.name,
        name: filename,
        prompt: image.prompt ?? "",
        width: image.width,
        height: image.height,
        createdAt: image.createdAt,
        url: buildGalleryImageUrl(image, chatId),
        cardUrl: cardUrl("gallery", chatId, filename),
      });
    }

    const { characterIds, personaIds } = await collectChatAssetParticipants(chat);
    for (const characterId of characterIds) {
      if (!isSafeAssetSegment(characterId)) continue;
      const character = await characters.getById(characterId, chatId);
      if (!character) continue;
      const ownerName = getCharacterName(character, "Character");
      const images = await characterGallery.listByCharacterId(characterId);
      for (const image of images) {
        const filename = getStoredFilename(image.filePath);
        assets.push({
          id: `character-gallery:${image.id}`,
          kind: "character-gallery" as const,
          ownerType: "character" as const,
          ownerId: characterId,
          ownerName,
          name: filename,
          prompt: image.prompt ?? "",
          width: image.width,
          height: image.height,
          createdAt: image.createdAt,
          url: `/api/characters/${encodeURIComponent(characterId)}/gallery/file/${encodeURIComponent(filename)}`,
          cardUrl: cardUrl("characters", characterId, "gallery", filename),
        });
      }
      assets.push(...buildSpriteAssets(characterId, ownerName, "character"));
    }

    for (const personaId of personaIds) {
      if (!isSafeAssetSegment(personaId)) continue;
      const persona = await characters.getPersona(personaId, chat.id).then(personaFieldsOrNull);
      if (!persona) continue;
      const ownerName = getPersonaName(persona, "Persona");
      const images = await personaGallery.listByPersonaId(personaId);
      for (const image of images) {
        const filename = getStoredFilename(image.filePath);
        assets.push({
          id: `persona-gallery:${image.id}`,
          kind: "persona-gallery" as const,
          ownerType: "persona" as const,
          ownerId: personaId,
          ownerName,
          name: filename,
          prompt: image.prompt ?? "",
          width: image.width,
          height: image.height,
          createdAt: image.createdAt,
          url: `/api/characters/personas/${encodeURIComponent(personaId)}/gallery/file/${encodeURIComponent(filename)}`,
          cardUrl: cardUrl("personas", personaId, "gallery", filename),
        });
      }
      assets.push(...buildSpriteAssets(personaId, ownerName, "persona"));
    }

    return assets;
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

      const filePath = resolveInside(GAME_SCENE_VIDEOS_ROOT, chatId, filename);
      if (!existsSync(filePath)) return reply.status(404).send({ error: "Scene video file not found" });
      const video = await validateVideoAssetFile(filePath, filename);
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
      const prepared = await prepareGallerySceneVideoRequest(input, signal);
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
    let prepared: Awaited<ReturnType<typeof prepareGallerySceneVideoRequest>>;
    try {
      prepared = await prepareGallerySceneVideoRequest(input, sceneVideoAbortSignal);
    } catch (err) {
      if (err instanceof GallerySceneVideoRequestError || err instanceof SceneVideoPromptReviewError) {
        return reply.status(err.statusCode).send({ error: err.message });
      }
      throw err;
    }

    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: unknown[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    const { chatMode, videoConnectionId, galleryImage, videoRuntime, durationSeconds, aspectRatio, prompt } = prepared;
    const { source, model } = videoRuntime;

    const galleryImagePath = resolveGalleryImagePath(galleryImage);
    if (!galleryImagePath) {
      return reply.status(400).send({ error: "The selected gallery image file could not be found." });
    }

    let referenceImage: VideoReferenceImage;
    try {
      referenceImage = await toVideoReferenceImage(
        readFileSync(galleryImagePath).toString("base64"),
        sourceGalleryImagePathForMetadata(galleryImage),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "The selected gallery image cannot be used.";
      return reply.status(400).send({ error: message });
    }

    logger.info(
      "[gallery/generate-scene-video] request: chatId=%s connection=%s source=%s model=%s duration=%d aspect=%s image=%s",
      input.chatId,
      videoConnectionId,
      source,
      model,
      durationSeconds,
      aspectRatio,
      galleryImage.id,
    );
    if (debugLogsEnabled) {
      debugLog("[debug/gallery/scene-video] prompt:\n%s", prompt);
    }

    try {
      const video = await generateAndSaveChatVideo(
        app.db,
        { videoConnectionId, runtime: videoRuntime, durationSeconds, aspectRatio },
        {
          chatId: input.chatId,
          prompt,
          referenceImage,
          sourceTag: `gallery:${galleryImage.id}`,
          sourcePath: sourceGalleryImagePathForMetadata(galleryImage),
          queue: input.queueMediaGenerationRequests,
          signal: sceneVideoAbortSignal,
        },
      );
      // Shown inline under the newest reply, chosen now rather than before generating: the user may have sent
      // or swiped a message meanwhile. Game Mode keeps its clips in the gallery only. The video is saved by now,
      // so a failure to find or update the reply still reports success, with no messageId.
      let messageId: string | null = null;
      try {
        const anchor = chatMode === "game" ? null : resolveChatVideoAnchor(await chats.listMessages(input.chatId));
        if (anchor) {
          // Reported only when the clip really landed on the reply (it may have been deleted meanwhile).
          if (await attachVideoToMessage(chats, anchor, buildChatVideoAttachment(video))) messageId = anchor.messageId;
        }
      } catch (attachErr) {
        logger.warn(attachErr, "[gallery/generate-scene-video] Failed to attach video %s to a message", video.id);
      }
      return { video, messageId };
    } catch (err) {
      logger.warn(err, "[gallery/generate-scene-video] Scene video generation failed for chat %s", input.chatId);
      const message = err instanceof Error ? err.message : "Scene video generation failed";
      return reply.status(502).send({ error: message });
    }
  });

  app.post<{ Params: { chatId: string } }>("/:chatId/video", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });
    const input = generateConversationVideoSchema.parse(req.body);

    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");
    if (chat.mode !== "conversation") {
      return reply.status(400).send({ error: "Video messages are only available in Conversation mode." });
    }
    const chatCharacterIds = parseStringArray(chat.characterIds);
    if (!chatCharacterIds.includes(input.characterId)) {
      return reply.status(400).send({ error: "Selected character is not in this conversation." });
    }
    const charInfo = [];
    for (const id of chatCharacterIds) {
      const row = await characters.getById(id, chatId);
      if (!row) continue;
      const data = parseJsonRecord(row.data);
      const { appearance, imageAppearance } = getCharacterAppearance(data);
      charInfo.push({
        id,
        name: readTrimmedString(data.name) ?? "character",
        avatarPath: row.avatarPath ?? null,
        appearance,
        imageAppearanceOverride: imageAppearance || null,
      });
    }
    // The built-in local model has no stored connection; its id still reaches the Prompt Model, as /selfie does.
    const promptConnectionId = chat.connectionId ?? null;
    const storedPromptConnectionId =
      promptConnectionId && promptConnectionId !== LOCAL_SIDECAR_CONNECTION_ID ? promptConnectionId : null;

    try {
      const result = await generateConversationVideo({
        db: app.db,
        chatId,
        chatMeta: parseChatMetadata(chat.metadata),
        characterId: input.characterId,
        charInfo,
        // Who the user is (a persona, or a character played as the user), with their Appearance, for a clip that
        // names them. A played character already in the chat is matched as a chat character instead.
        persona: await (async () => {
          const identity = await resolveChatUserIdentity(characters, chat);
          return identity && !chatCharacterIds.includes(identity.id)
            ? {
                id: identity.id,
                name: identity.name,
                avatarPath: identity.avatarPath,
                appearance: identity.appearance,
                appearanceOverride: identity.imageAppearanceOverride || null,
              }
            : null;
        })(),
        promptConnection: storedPromptConnectionId
          ? await createConnectionsStorage(app.db).getWithKey(storedPromptConnectionId)
          : null,
        promptConnectionId,
        context: input.context,
        promptOverride: input.promptOverride,
        selfiePromptOverride: input.selfiePromptOverride,
        selfieNegativePromptOverride: input.selfieNegativePromptOverride,
        galleryImageId: input.galleryImageId,
        previewOnly: input.previewOnly,
        queue: input.queueMediaGenerationRequests,
        debugMode: input.debugMode,
        signal: createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Conversation video"),
      });
      if (!("video" in result)) return result;

      // A new clip arrives as its own message from the character; an animated picture joins the newest reply.
      // If the clip can't be attached, it stays in the gallery: the reply says so with a null messageId, and a
      // message created for it is removed rather than left empty.
      let messageId: string | null = null;
      let createdMessageId: string | null = null;
      try {
        let anchor: ChatVideoAnchor | null = null;
        if (input.galleryImageId) {
          anchor = resolveChatVideoAnchor(await chats.listMessages(chatId));
        } else {
          const message = await chats.createMessage({
            chatId,
            role: "assistant",
            characterId: input.characterId,
            content: "",
          });
          createdMessageId = message?.id ?? null;
          anchor = message ? { messageId: message.id, swipeIndex: 0 } : null;
        }
        if (anchor) {
          // Only a video message the character sent names it; an animated picture under someone's reply doesn't, so
          // later prompts never credit the character with a clip it didn't send.
          const attached = await attachVideoToMessage(
            chats,
            anchor,
            buildChatVideoAttachment(result.video, input.galleryImageId ? undefined : result.characterName),
          );
          // The message vanished before the clip landed: handled like a failed attach (an empty new message goes).
          if (!attached) throw new Error(`Message ${anchor.messageId} no longer has the swipe for this video`);
          messageId = anchor.messageId;
        }
      } catch (attachErr) {
        logger.warn(attachErr, "[gallery/video] Saved video %s but could not attach it", result.video.id);
        if (createdMessageId) {
          await chats.removeMessage(createdMessageId).catch((removeErr) => {
            logger.warn(removeErr, "[gallery/video] Could not remove empty message %s", createdMessageId);
          });
        }
      }
      return { video: result.video, messageId, firstFrame: result.firstFrame };
    } catch (err) {
      if (err instanceof ChatVideoError || err instanceof SceneVideoPromptReviewError) {
        return reply.status(err.statusCode).send({ error: err.message });
      }
      logger.warn(err, "[gallery/video] Conversation video failed for chat %s", chatId);
      return reply.status(502).send({ error: err instanceof Error ? err.message : "Video generation failed" });
    }
  });

  // Roleplay /video: a clip of the latest reply (or of what the user describes) under that reply, following the
  // chat's First frame. A new Illustrator picture is drawn by /illustrate first, so this answers needsPicture.
  app.post<{ Params: { chatId: string } }>("/:chatId/roleplay-video", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });
    const input = z
      .object({
        description: z.string().trim().max(2_000).optional(),
        debugMode: z.boolean().optional(),
        /** Return the written prompt for review instead of making the clip. */
        previewOnly: z.boolean().optional(),
        /** The prompt as the user reviewed it; skips writing a new one. */
        promptOverride: z.string().trim().max(20_000).optional(),
      })
      .parse(req.body ?? {});
    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");
    if (chat.mode !== "roleplay") return reply.status(400).send({ error: "This command is for Roleplay chats." });
    const meta = parseChatMetadata(chat.metadata);
    // Ends the clip's writing and making when the request goes away, as the other video routes do.
    const signal = createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Roleplay video");
    try {
      const setup = await resolveChatVideoSetup(app.db, meta);
      const connections = createConnectionsStorage(app.db);
      const illustrator = await createAgentsStorage(app.db).getByType("illustrator");
      const agentImageConnectionId = parseJsonRecord(illustrator?.settings).imageConnectionId;
      const hasImageConnection = Boolean(
        resolveIllustratorImageConnectionId("roleplay", meta, agentImageConnectionId) ||
        (await connections.getDefaultForImageGeneration()),
      );
      const firstFrame = roleplayVideoFirstFrame(meta, hasImageConnection);
      if (firstFrame === "picture") return { needsPicture: true };

      const messages = await chats.listMessages(chatId);
      if (!messages.some((message) => message.role === "assistant")) {
        return reply.status(400).send({ error: "Send a message before making a video." });
      }
      // The same recent messages Illustrator reads (its context size), the latest reply last, as /illustrate does.
      const exchange = formatRecentVideoContext(messages, { count: await loadIllustratorContextSize(app.db) });
      const maxPromptLength = setup.runtime.promptLimits.finalPrompt;
      const prompt = input.promptOverride
        ? resolveSceneVideoPrompt({ generatedPrompt: "", promptOverride: input.promptOverride, maxPromptLength })
        : await writeRoleplayClipPrompt({
            chat,
            meta,
            videoConn: setup.videoConn,
            videoRuntime: setup.runtime,
            durationSeconds: setup.durationSeconds,
            aspectRatio: setup.aspectRatio,
            sourceExchange: [input.description ? `Requested clip: ${input.description}` : "", exchange]
              .filter(Boolean)
              .join("\n\n"),
            referenceImagePrompt: "",
            // /video never animates a picture here (that path asks for one first), so the director describes the scene.
            withoutPicture: true,
            characterNames: await collectChatSceneCharacterNames(chat),
            debugMode: input.debugMode,
            signal,
          });
      if (input.previewOnly) {
        return {
          prompt,
          durationSeconds: setup.durationSeconds,
          aspectRatio: setup.aspectRatio,
          resolution: setup.runtime.resolution ?? null,
          maxPromptLength,
        };
      }
      // The Avatar first frame starts from whoever the description names first (the persona too), else from the
      // chat's first character with a usable avatar or sprite.
      let avatar: { base64: string; name: string } | null = null;
      const { characterIds, personaIds } = await collectChatAssetParticipants(chat);
      const shown = (await resolveRoleplayClipCast(chat, prompt)).characterIds;
      if (firstFrame !== "none") {
        const candidates: Array<{ name: string; read: () => Promise<{ base64: string } | null> }> = [];
        for (const id of characterIds) {
          const row = await characters.getById(id, chat.id);
          if (!row) continue;
          candidates.push({
            name: readTrimmedString(parseJsonRecord(row.data).name) ?? "",
            // A worn Form's picture starts the clip instead of the avatar (#10239).
            read: async () =>
              (await readWornFormVideoFrame(row.data)) ??
              (await readPreferredCharacterReferenceImage({
                characterId: id,
                avatarPath: row.avatarPath ?? null,
                characterGallery: createCharacterGalleryStorage(app.db),
              })),
          });
        }
        const personaRow =
          chat.personaId && personaIds.includes(chat.personaId)
            ? await characters.getPersona(chat.personaId, chat.id)
            : null;
        const persona = personaFieldsOrNull(personaRow);
        const people = [
          ...candidates,
          ...(persona
            ? [
                {
                  name: persona.name,
                  read: async () =>
                    (await readWornFormVideoFrame(personaRow?.data)) ??
                    (await readPreferredPersonaReferenceImage({
                      personaId: persona.id,
                      avatarPath: persona.avatarPath ?? null,
                      personaGallery,
                    })),
                },
              ]
            : []),
        ];
        const description = input.description ?? "";
        // Whole words only, so "Bram" doesn't match "Bramble" and "Al" doesn't match "also".
        const wordAt = (word: string) =>
          description
            .toLowerCase()
            .search(
              new RegExp(
                `(?<![\\p{L}\\p{N}])${word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?![\\p{L}\\p{N}])`,
                "u",
              ),
            );
        // A unique, capitalised part of a name counts too ("Lena" for "Dr. Lena Kowalski"), as in Conversation clips.
        const namedByPart = namesMentionedByPart(
          withoutQuotedSpeech(description),
          people.map((person) => ({ id: person.name, name: person.name })),
        );
        const named = (name: string) => {
          if (!name) return -1;
          const whole = wordAt(name);
          if (whole >= 0 || !namedByPart.has(name)) return whole;
          const parts = name
            .split(/[^\p{L}\p{N}]+/u)
            .filter((part) => part.length >= 2)
            .map(wordAt)
            .filter((index) => index >= 0);
          return parts.length ? Math.min(...parts) : -1;
        };
        const namedCandidates = people
          .filter((candidate) => named(candidate.name) >= 0)
          .sort((left, right) => named(left.name) - named(right.name));
        for (const candidate of [...namedCandidates, ...candidates]) {
          const image = await candidate.read();
          if (image) {
            avatar = { base64: image.base64, name: candidate.name };
            break;
          }
        }
      }
      const video = await generateRoleplayClip(app.db, {
        chatId,
        chatMeta: meta,
        prompt,
        firstFrame,
        avatar,
        // Filed under the people the clip shows; a clip that names no one belongs to the whole chat.
        characterIds: shown.length ? shown : [...characterIds, ...personaIds],
        queue: true,
        signal,
        debugMode: input.debugMode,
      });
      // Picked after generating, so a reply that arrived meanwhile gets the clip. The clip is saved by now, so a
      // failure to find or update the reply still reports it as made, with no messageId.
      let messageId: string | null = null;
      try {
        const anchor = resolveChatVideoAnchor(await chats.listMessages(chatId));
        // Reported only when the clip really landed on the reply (it may have been deleted meanwhile).
        if (anchor && (await attachVideoToMessage(chats, anchor, buildChatVideoAttachment(video)))) {
          messageId = anchor.messageId;
        }
      } catch (attachErr) {
        logger.warn(attachErr, "[gallery/roleplay-video] Saved video %s but could not attach it", video.id);
      }
      return { video, messageId };
    } catch (err) {
      if (
        err instanceof ChatVideoError ||
        err instanceof GallerySceneVideoRequestError ||
        err instanceof SceneVideoPromptReviewError
      ) {
        return reply.status(err.statusCode).send({ error: err.message });
      }
      logger.warn(err, "[gallery/roleplay-video] Roleplay video failed for chat %s", chatId);
      return reply.status(502).send({ error: err instanceof Error ? err.message : "Video generation failed" });
    }
  });

  app.post<{ Params: { chatId: string } }>("/:chatId/selfie", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

    const input = generateConversationSelfieSchema.parse(req.body);
    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: unknown[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };

    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");
    if (chat.mode !== "conversation") {
      return reply.status(400).send({ error: "Selfies from Gallery are only available in Conversation mode." });
    }

    const chatCharacterIds = parseStringArray(chat.characterIds);
    if (!chatCharacterIds.includes(input.characterId)) {
      return reply.status(400).send({ error: "Selected character is not in this conversation." });
    }

    const character = await characters.getById(input.characterId, chatId);
    if (!character) return notFound(reply, "Character not found");

    const meta = parseChatMetadata(chat.metadata);
    const connections = createConnectionsStorage(app.db);
    // The chat's own Selfie model, else the Images default once Generated Selfies is on.
    const imageConnectionId = resolveSelfieImageConnectionId(
      meta,
      selfieFollowsImagesDefault(meta) ? (await connections.getDefaultForImageGeneration())?.id : null,
    );
    if (!imageConnectionId) {
      return reply.status(400).send({
        error: "No image model for selfies. Choose one in Chat settings, or set the Images default under Connections.",
      });
    }
    const imageConn = await connections.getWithKey(imageConnectionId);
    if (!imageConn) return notFound(reply, "Image generation connection not found.");
    if (imageConn.provider !== "image_generation") {
      return reply.status(400).send({ error: "Selected selfie connection is not an image generation connection." });
    }

    const defaultPromptConnection =
      chat.connectionId && chat.connectionId !== LOCAL_SIDECAR_CONNECTION_ID
        ? await connections.getWithKey(chat.connectionId)
        : null;

    const characterData = parseJsonRecord(character.data);
    const characterName = readTrimmedString(characterData.name) ?? "character";
    const { appearance, imageAppearance } = getCharacterAppearance(characterData);
    // Same inputs the character-sent selfie passes (conversation-selfie-command-runtime.ts),
    // so `/selfie` and the gallery button get the personality and image-instruction blocks too.
    const personality = readTrimmedString(characterData.personality) ?? "";
    const characterImageInstructions =
      readTrimmedString(parseJsonRecord(characterData.extensions).conversationImageInstructions) ?? "";
    const selfiePromptTemplate = readTrimmedString(meta.selfiePrompt) ?? "";
    const selfieTags = readStringArray(meta.selfieTags);
    const selfiePositivePrompt = readTrimmedString(meta.selfiePositivePrompt) ?? selfieTags.join(", ").trim();
    const selfieNegativePrompt = readTrimmedString(meta.selfieNegativePrompt) ?? "";
    const promptOverridesStorage = createPromptOverridesStorage(app.db);
    const imageDefaults = resolveConnectionImageDefaults(imageConn);
    const imageSettings = await loadImageGenerationUserSettings(app.db);
    const configuredStyleProfileId =
      ((meta.gameSetupConfig as Record<string, unknown> | undefined)?.imageStyleProfileId as string | undefined) ??
      (meta.imageStyleProfileId as string | undefined) ??
      null;
    const styleProfileId =
      (typeof configuredStyleProfileId === "string" && configuredStyleProfileId.trim()
        ? configuredStyleProfileId.trim()
        : undefined) ??
      imageDefaults?.styleProfileId ??
      imageSettings.styleProfiles.defaultProfileId;
    // Style feeds the prompt-building model as guidance rather than being pasted
    // verbatim into the final image prompt (#4028).
    const styleGuidance = resolveImageStyleGuidanceText(imageSettings.styleProfiles, styleProfileId);
    const baseSelfieSystemPrompt = await resolveConversationSelfieSystemPrompt({
      promptOverridesStorage,
      chatPromptTemplate: selfiePromptTemplate,
      appearance,
      imageAppearance,
      charName: characterName,
      characterImageInstructions,
      personality,
    });
    const selfieSystemPrompt = styleGuidance
      ? `${baseSelfieSystemPrompt}${formatImageStylePromptGuidance(styleGuidance)}`
      : baseSelfieSystemPrompt;
    const selfieSystemPromptWithImageInstructions = appendImagePromptInstructions(
      selfieSystemPrompt,
      resolveImagePromptWriterInstructions(imageConn),
    );

    const selfieAbortSignal = createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Selfie generation");
    let promptRuntime;
    try {
      promptRuntime = await resolveIllustratorPromptRuntime({
        chatMetadata: meta,
        defaultConnection: defaultPromptConnection,
        defaultConnectionId: chat.connectionId,
        connections,
        resolveBaseUrl,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Selfie Prompt Model connection is unavailable.";
      return reply.status(400).send({ error: message });
    }
    const promptBuilder = promptRuntime.provider;
    const promptContext = input.context?.trim()
      ? `Context for the selfie: ${input.context.trim()}`
      : `Generate a casual selfie of ${characterName} based on the current conversation context.`;

    if (debugLogsEnabled) {
      debugLog("[debug/gallery/selfie] prompt-builder system:\n%s", selfieSystemPromptWithImageInstructions);
      debugLog("[debug/gallery/selfie] prompt-builder user:\n%s", promptContext);
    }

    let imagePrompt = input.promptOverride?.trim() ?? "";
    if (!imagePrompt) {
      try {
        const promptResult = await promptBuilder.chatComplete(
          [
            { role: "system", content: selfieSystemPromptWithImageInstructions },
            { role: "user", content: promptContext },
          ],
          {
            model: promptRuntime.model,
            ...(promptRuntime.suppressModelParameters ? {} : { temperature: 0.7, maxTokens: 8196 }),
            suppressModelParameters: promptRuntime.suppressModelParameters,
            signal: selfieAbortSignal,
            enableCaching: promptRuntime.enableCaching,
            anthropicExtendedCacheTtl: promptRuntime.anthropicExtendedCacheTtl,
          },
        );
        // A sentence of the guidance the writer copied word for word is not image-model text (#7357).
        imagePrompt = removeCopiedPromptGuidance(
          (promptResult.content ?? "").trim(),
          [styleGuidance, resolveImagePromptWriterInstructions(imageConn), characterImageInstructions],
          { promptMode: findImageStyleProfile(imageSettings.styleProfiles, styleProfileId).promptMode },
        );
      } catch (err) {
        logger.warn(err, "[gallery/selfie] Failed to build selfie image prompt for chat %s", chatId);
        const message = err instanceof Error ? err.message : "Failed to build selfie prompt";
        return reply.status(502).send({ error: message });
      }
    }

    if (!imagePrompt) {
      return reply.status(502).send({ error: "The conversation model returned an empty selfie prompt." });
    }

    const imageFallback = await resolveImageConnectionFallback(connections, imageConn.id);
    const suppressReferencePromptLine = suppressesReferencePromptLine(
      {
        model: imageConn.model,
        baseUrl: imageConn.baseUrl,
        imageService: imageConn.imageService,
        imageGenerationSource: imageConn.imageGenerationSource,
      },
      imageFallback,
    );
    let finalPrompt = selfiePositivePrompt ? `${imagePrompt}, ${selfiePositivePrompt}` : imagePrompt;
    let referenceImages: string[] | undefined;
    let referenceRoles: ReturnType<typeof referenceRoleOf>[] | undefined;
    let selfieWardrobe: { wardrobeImagePaths: string[]; wardrobeReplacedIds: string[] } | undefined;
    const selfieUseAvatarReferences = meta.selfieUseAvatarReferences === true;
    const selfieIncludeCharacterAppearance = meta.selfieIncludeCharacterAppearance === true;
    if (selfieUseAvatarReferences || selfieIncludeCharacterAppearance) {
      const referenceResolution = await resolveIllustratorCharacterReferences({
        charactersStore: characters,
        chatProjection: { chatId, getById: characters.getById },
        characterGallery,
        chatCharacters: [
          {
            id: character.id,
            name: characterName,
            avatarPath: character.avatarPath ?? null,
            appearance,
            // #7053: `appearance` above is already the override when one is
            // enabled, but pass it explicitly so the reference resolver's own
            // precedence cannot fall back to the raw card text.
            appearanceOverride: readImageAppearanceOverride(parseJsonRecord(characterData.extensions), null),
          },
        ],
        persona: null,
        requestedNames: [characterName],
        promptText: [characterName, input.context ?? "", imagePrompt].join("\n"),
        fallbackToChatCharacters: false,
        // One main picture (avatar, sheet or a worn Form's), then a worn item's other pictures where the connection
        // takes extras (#10096). One character, no persona, so nothing else can fill the room.
        maxReferences: 6,
        includeWardrobeExtras: imageConnectionTakesEntryPictures(imageConn),
      });
      if (selfieIncludeCharacterAppearance && referenceResolution.appearanceBlock) {
        finalPrompt += `\n\n${referenceResolution.appearanceBlock}`;
        logger.debug(
          "[gallery/selfie] Added character appearance notes for: %s",
          referenceResolution.appearanceNames.join(", "),
        );
      }
      if (selfieUseAvatarReferences && referenceResolution.referenceImages.length > 0) {
        // A NovelAI reference budget keeps the main picture first (#10227).
        const kept = fitReferencesToBudget(referenceResolution.referencePictures, referencePictureRoom(imageDefaults));
        if (kept.length > 0) {
          referenceImages = kept.map((picture) => picture.image);
          referenceRoles = kept.map(referenceRoleOf);
          // A worn Form's picture may stand in for the avatar; Regenerate sends the same (#10096).
          selfieWardrobe = wardrobeRecordOf(kept);
          const castLine = castReferenceLine(kept.map((picture) => picture.name));
          if (castLine && !suppressReferencePromptLine) {
            finalPrompt += `\n\n${castLine}`;
          }
          logger.debug(
            "[gallery/selfie] Sending character reference for: %s",
            kept.map((picture) => picture.name).join(", "),
          );
        }
      }
    }

    const selfieResolution = readTrimmedString(meta.selfieResolution) ?? "";
    const [selfieWidth, selfieHeight] = selfieResolution.split("x").map(Number) as [number, number];
    const width = Number.isSafeInteger(selfieWidth) && selfieWidth > 0 ? selfieWidth : imageSettings.selfie.width;
    const height = Number.isSafeInteger(selfieHeight) && selfieHeight > 0 ? selfieHeight : imageSettings.selfie.height;
    const compiledPrompt = compileImagePrompt({
      kind: "selfie",
      prompt: finalPrompt,
      // One character: its negative tags join the negative, like the character-sent selfie's lone subject.
      negativePrompt:
        (selfieIncludeCharacterAppearance
          ? mergeNegativePrompt(
              selfieNegativePrompt,
              readImageNegativeTags(parseJsonRecord(characterData.extensions)) ?? "",
            )
          : selfieNegativePrompt) || undefined,
      styleProfiles: imageSettings.styleProfiles,
      styleProfileId,
      imageDefaults,
      omitProfileStyleText: true,
      omitProfileSubjectTags: true,
    });
    const imageModel = imageConn.model || "";
    const imageBaseUrl = imageConn.baseUrl || "https://image.pollinations.ai";
    const imageSource = imageConn.imageGenerationSource || imageModel;
    const imageServiceHint = imageConn.imageService || imageSource;
    const promptSubmission = resolveReviewedImagePromptSubmission({
      generatedPrompt: compiledPrompt.prompt,
      generatedNegativePrompt: compiledPrompt.negativePrompt ?? "",
      promptOverride: input.promptOverride,
      negativePromptOverride: input.negativePromptOverride,
    });
    const providerPrompt = promptSubmission.prompt;
    const providerNegativePrompt = promptSubmission.negativePrompt;

    if (input.previewOnly) {
      const previewSize = resolveImagePromptReviewSize({
        connection: imageConn,
        prompt: providerPrompt,
        width,
        height,
        imageDefaults,
      });
      return {
        items: [
          {
            id: "conversation-selfie",
            kind: "selfie",
            title: `${characterName} selfie`,
            prompt: providerPrompt,
            ...(providerNegativePrompt ? { negativePrompt: providerNegativePrompt } : {}),
            width: previewSize.width,
            height: previewSize.height,
          },
        ],
      };
    }

    if (debugLogsEnabled) {
      debugLog("[debug/gallery/selfie] final image prompt:\n%s", providerPrompt);
      if (providerNegativePrompt) {
        debugLog("[debug/gallery/selfie] negative prompt:\n%s", providerNegativePrompt);
      }
    }

    const unsavedSelfiePaths = new Set<string>();
    try {
      const imageResults = await generateIllustratorImageVariants({
        count: meta.illustratorImagesPerGeneration,
        generate: async () => {
          const result = await generateAndSaveGalleryImage(
            chatId,
            imageSource,
            imageBaseUrl,
            imageConn.apiKey || "",
            imageServiceHint,
            {
              prompt: providerPrompt,
              negativePrompt: providerNegativePrompt || undefined,
              model: imageModel,
              width,
              height,
              imageEndpointId: imageConn.imageEndpointId || undefined,
              comfyWorkflow: imageConn.comfyuiWorkflow || undefined,
              imageDefaults,
              quality: resolveConnectionImageQuality(imageConn),
              referenceImages,
              referenceRoles,
              signal: selfieAbortSignal,
              fallback: imageFallback,
            },
            { shared: true },
          );
          unsavedSelfiePaths.add(result.filePath);
          return result;
        },
        onVariantError: (error, index) =>
          logger.warn(error, "[gallery/selfie] Variant %d failed for chat %s", index + 1, chatId),
      });
      const savedImages = [];
      for (const imageResult of imageResults) {
        const { filePath } = imageResult;
        const image = await storage.create({
          chatId,
          filePath,
          prompt: providerPrompt,
          provider: imageConn.provider ?? "image_generation",
          model: imageModel || "unknown",
          width: imageResult.width,
          height: imageResult.height,
          generation: buildChatImageGenerationRecord({
            prompt: providerPrompt,
            requestSize: { width, height },
            connectionId: imageResult.effectiveConnection?.connectionId ?? imageConn.id,
            negativePrompt: providerNegativePrompt,
            referenceCharacterIds: referenceImages ? [character.id] : [],
            ...(referenceImages ? selfieWardrobe : {}),
            seed: imageResult.seed,
          }),
        });
        if (!image) throw new Error("Generated selfie metadata could not be saved");
        unsavedSelfiePaths.delete(filePath);
        await persistGeneratedImageToEntityGalleries({
          enabled: imageSettings.autoSaveToGalleries,
          sourceFilePath: filePath,
          sourceChatImageId: image.id,
          generation: image.generation,
          characterIds: [character.id],
          characterGallery,
          personaGallery,
          prompt: providerPrompt,
          provider: imageConn.provider ?? "image_generation",
          model: imageModel || "unknown",
          width: imageResult.width,
          height: imageResult.height,
        });
        savedImages.push(image);
      }
      const image = savedImages[0];
      if (!image) throw new Error("Image provider did not return a selfie");
      logger.info(
        "[gallery/selfie] Generated %d selfie image(s) for %s in chat %s",
        savedImages.length,
        characterName,
        chatId,
      );
      return {
        ...image,
        url: buildGalleryImageUrl(image, chatId),
      };
    } catch (err) {
      logger.warn(err, "[gallery/selfie] Selfie generation failed for chat %s", chatId);
      const message = err instanceof Error ? err.message : "Selfie generation failed";
      return reply.status(502).send({ error: message });
    } finally {
      for (const filePath of unsavedSelfiePaths) {
        try {
          removeSavedImageFromDisk(filePath);
        } catch (error) {
          logger.warn(error, "[gallery/selfie] Could not remove an unrecorded selfie");
        }
      }
    }
  });

  app.post<{ Params: { chatId: string } }>("/:chatId/generate-image/preview", async (req, reply) => {
    const { chatId } = req.params;
    if (!isValidChatId(chatId)) return reply.status(400).send({ error: "Invalid chatId" });

    const input = previewGalleryImagesSchema.parse(req.body);
    try {
      const context = await resolveGalleryImageGenerationContext(chatId, input.debugMode);
      const items = await Promise.all(
        input.items.map(async (item) => {
          const compiled = await compileGalleryImageRequest(context, item);
          return {
            id: item.id,
            kind: "background" as const,
            title: item.title,
            sourcePrompt: item.prompt,
            prompt: compiled.prompt,
            negativePrompt: compiled.negativePrompt,
            width: compiled.width,
            height: compiled.height,
          };
        }),
      );
      return {
        requestCount: items.length,
        connection: {
          id: context.imageConnection.id,
          name: context.imageConnection.name,
          model: context.imageModel || "Default model",
          source:
            context.imageConnection.imageService ||
            context.imageConnection.imageGenerationSource ||
            context.imageConnection.provider,
        },
        styleProfile: {
          id: context.styleProfile.id,
          name: context.styleProfile.name,
        },
        campaign: {
          included: Boolean(context.artStyle),
          artStyleIncluded: Boolean(context.artStyle),
        },
        chatSettings: {
          imageInstructionsIncluded: Boolean(context.imagePromptInstructions),
        },
        width: items[0]?.width ?? context.imageSettings.background.width,
        height: items[0]?.height ?? context.imageSettings.background.height,
        items,
      };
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
    let context: Awaited<ReturnType<typeof resolveGalleryImageGenerationContext>>;
    let compiledPrompt: Awaited<ReturnType<typeof compileGalleryImageRequest>>;
    try {
      context = await resolveGalleryImageGenerationContext(chatId, input.debugMode);
      compiledPrompt = await compileGalleryImageRequest(context, input);
    } catch (err) {
      if (err instanceof GalleryImageRequestError) {
        return reply.status(err.statusCode).send({ error: err.message });
      }
      logger.warn(err, "[gallery/generate-image] Failed to compile Gallery image request for chat %s", chatId);
      return reply.status(500).send({ error: "Gallery image prompt compilation failed" });
    }

    const signal = createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Gallery image generation");

    context.debugLog("[debug/gallery/generate-image] prompt:\n%s", compiledPrompt.prompt);
    if (compiledPrompt.negativePrompt) {
      context.debugLog("[debug/gallery/generate-image] negative prompt:\n%s", compiledPrompt.negativePrompt);
    }

    let savedFilePath: string | null = null;
    let metadataSaved = false;
    try {
      const generated = await generateAndSaveGalleryImage(
        chatId,
        context.imageSource,
        context.imageBaseUrl,
        context.imageConnection.apiKey || "",
        context.imageServiceHint,
        {
          prompt: compiledPrompt.prompt,
          negativePrompt: compiledPrompt.negativePrompt || undefined,
          model: context.imageModel,
          width: compiledPrompt.width,
          height: compiledPrompt.height,
          imageEndpointId: context.imageConnection.imageEndpointId || undefined,
          comfyWorkflow: context.imageConnection.comfyuiWorkflow || undefined,
          imageDefaults: context.imageDefaults,
          quality: resolveConnectionImageQuality(context.imageConnection),
          signal,
          sceneBackground: true,
          fallback: context.imageFallback,
        },
      );
      const { filePath } = generated;
      savedFilePath = filePath;
      const image = await storage.create({
        chatId,
        filePath,
        prompt: compiledPrompt.prompt,
        provider: context.imageConnection.provider ?? "image_generation",
        model: context.imageModel || "unknown",
        width: generated.width,
        height: generated.height,
        generation: buildChatImageGenerationRecord({
          prompt: compiledPrompt.prompt,
          requestSize: { width: compiledPrompt.width, height: compiledPrompt.height },
          connectionId: context.imageConnection.id,
          negativePrompt: compiledPrompt.negativePrompt,
          seed: generated.seed,
        }),
      });
      if (!image) throw new Error("Generated Gallery image metadata could not be saved");
      metadataSaved = true;
      logger.info("[gallery/generate-image] Generated Gallery image for chat %s", chatId);
      return { ...image, url: buildGalleryImageUrl(image, chatId) };
    } catch (err) {
      if (savedFilePath && !metadataSaved) {
        try {
          removeSavedImageFromDisk(savedFilePath);
        } catch (cleanupErr) {
          logger.warn(cleanupErr, "[gallery/generate-image] Failed to clean up orphaned image file %s", savedFilePath);
        }
      }
      logger.warn(err, "[gallery/generate-image] Image generation failed for chat %s", chatId);
      return reply.status(502).send({
        error: err instanceof Error ? err.message : "Gallery image generation failed",
      });
    }
  });

  // Revise the editor's current draft. Only the image regeneration route saves and swaps images.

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
      return reviseImagePromptDraft(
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
    return reviseImagePromptDraft(app, reply, chat, draft, asset.connectionId);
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
        app,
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
      const chat = await chats.getById(chatId);
      if (!chat) return notFound(reply, "Chat not found");
      const original = await storage.getById(imageId, chatId);
      if (!original) return notFound(reply, "Image not found");
      const record = parseChatImageGenerationRecord(original.generation);

      const connectionsStore = createConnectionsStorage(app.db);
      const chatMeta = parseChatMetadata(chat.metadata);
      const imageConnection = await resolveRegenerationImageConnection(
        app,
        connectionsStore,
        chat.mode,
        chatMeta,
        input.connectionId,
        record?.connectionId,
      );
      if (input.connectionId && !imageConnection) {
        return reply.status(400).send({ error: "That image connection no longer exists." });
      }
      if (!imageConnection) {
        return reply
          .status(400)
          .send({ error: "Choose an image connection for Illustrator or set a default Images connection first." });
      }

      const imageSettings = await loadImageGenerationUserSettings(app.db);
      const imageDefaults = resolveConnectionImageDefaults(imageConnection);
      const imageTarget = resolveGalleryImageTarget(imageConnection);
      const { imageModel, imageBaseUrl, imageSource, imageServiceHint } = imageTarget;
      const imageFallback = await resolveImageConnectionFallback(connectionsStore, imageConnection.id);
      const editError = imageEditValidationError(
        { source: imageSource, baseUrl: imageBaseUrl, serviceHint: imageServiceHint, model: imageModel },
        input,
      );
      if (editError) return reply.status(400).send({ error: editError });

      let sourceBuffer: Buffer | null = null;
      if (input.editMode || (input.reuseSeed && record?.seed === undefined)) {
        const sourcePath = resolveGalleryImagePath(original);
        if (sourcePath) {
          try {
            sourceBuffer = await readFile(sourcePath);
          } catch {
            sourceBuffer = null;
          }
        }
        if (input.editMode && !sourceBuffer) {
          return reply.status(400).send({ error: "The original image file is no longer available on disk." });
        }
      }

      let seedOverride: number | undefined;
      if (input.reuseSeed) {
        const recoveredSeed = record?.seed ?? (sourceBuffer ? readNovelAiPngSeed(sourceBuffer) : null);
        if (recoveredSeed === null) {
          return reply.status(400).send({ error: "No original seed was found for this image." });
        }
        seedOverride = recoveredSeed;
      }

      const width = record?.requestSize?.width ?? original.width ?? imageSettings.illustration.width;
      const height = record?.requestSize?.height ?? original.height ?? imageSettings.illustration.height;
      const negativePrompt = (input.negativePrompt ?? record?.negativePrompt ?? "").trim();
      const characterPrompts = input.characterPrompts ?? record?.characterPrompts ?? [];
      const captionLimitError = galleryCaptionLimitError(
        resolveGalleryCaptionLimit(imageTarget),
        characterPrompts.length,
      );
      if (captionLimitError) return reply.status(400).send({ error: captionLimitError });

      const references = record?.references ?? {
        characterIds: [],
        personaId: null,
        personaSource: null,
        locationImageId: null,
      };
      // Sent and recorded only on a connection that takes entry pictures, so the record names what was sent (#9698).
      const lorebookImagePaths =
        input.editMode || !imageConnectionTakesEntryPictures(imageConnection)
          ? undefined
          : references.lorebookImagePaths;
      // Form pictures stand in for their owners on any connection; outfit extras only where extras are taken.
      const wardrobeImagePaths = recordedWardrobePathsFor(
        references.wardrobeImagePaths,
        references.wardrobeReplacedIds,
        imageConnectionTakesEntryPictures(imageConnection),
      );
      let referenceImages: string[] = [];
      let referenceRoles: ReturnType<typeof referenceRoleOf>[] = [];
      if (!input.editMode) {
        const locationImage = references.locationImageId
          ? await readSpatialLocationReferenceImageById({
              db: app.db,
              chatId,
              referenceImageId: references.locationImageId,
            })
          : null;
        const recorded = await readRecordedReferencePictures({
          characterIds: references.characterIds,
          personaId: references.personaId,
          chatId,
          personaSource: references.personaSource,
          lorebookImagePaths,
          wardrobeImagePaths,
          wardrobeReplacedIds: references.wardrobeReplacedIds,
          charactersStore: characters,
          characterGallery,
          personaGallery,
        });
        // The same pictures as first sent, fitted to the connection's NovelAI reference budget now (#10227).
        const assembled = await assembleReferencePictures({
          location: locationImage,
          cast: recorded.filter((picture) => picture.kind !== "lorebook"),
          readLorebook: async (room) => recorded.filter((picture) => picture.kind === "lorebook").slice(0, room),
          room: referencePictureRoom(imageDefaults),
        });
        referenceImages = assembled.images;
        referenceRoles = assembled.roles;
      }

      const debugOverrideEnabled = input.debugMode || isDebugAgentsEnabled();
      logDebugOverride(debugOverrideEnabled, "[debug/gallery/regenerate] final prompt:\n%s", input.prompt);
      if (negativePrompt) {
        logDebugOverride(debugOverrideEnabled, "[debug/gallery/regenerate] negative prompt:\n%s", negativePrompt);
      }
      if (characterPrompts.length > 0) {
        logDebugOverride(
          debugOverrideEnabled,
          "[debug/gallery/regenerate] character prompts:\n%s",
          debugJson(characterPrompts),
        );
      }
      if (input.editMode || seedOverride !== undefined) {
        logDebugOverride(
          debugOverrideEnabled,
          "[debug/gallery/regenerate] editMode=%s strength=%s noise=%s seedOverride=%s",
          input.editMode ?? "standard",
          input.strength ?? "default",
          input.noise ?? "default",
          seedOverride ?? "random",
        );
      }

      const signal = createResponseAbortSignal(reply, SCENE_VIDEO_GENERATION_TIMEOUT_MS, "Gallery image regeneration");
      let savedFilePath: string | null = null;
      let savedImageId: string | null = null;
      try {
        const generated = await generateAndSaveGalleryImage(
          chatId,
          imageSource,
          imageBaseUrl,
          imageConnection.apiKey || "",
          imageServiceHint,
          {
            prompt: input.prompt,
            negativePrompt: negativePrompt || undefined,
            model: imageModel,
            width,
            height,
            imageEndpointId: imageConnection.imageEndpointId || undefined,
            comfyWorkflow: imageConnection.comfyuiWorkflow || undefined,
            imageDefaults,
            quality: resolveConnectionImageQuality(imageConnection),
            ...(input.editMode
              ? {
                  editMode: input.editMode,
                  sourceImage: sourceBuffer!.toString("base64"),
                  ...(input.editMode === "infill"
                    ? { maskImage: input.maskImage, addOriginalImage: true }
                    : { noise: input.noise }),
                  strength: input.strength,
                }
              : referenceImages.length > 0
                ? { referenceImages, referenceRoles }
                : {}),
            ...(seedOverride !== undefined ? { seedOverride } : {}),
            ...(characterPrompts.length > 0 ? { characterPrompts } : {}),
            signal,
            debugMode: input.debugMode,
            fallback: imageFallback,
          },
          { shared: true },
        );
        const { filePath } = generated;
        savedFilePath = filePath;
        const prompt = generated.effectivePrompt ?? input.prompt;
        const provider = generated.effectiveConnection?.provider ?? imageConnection.provider ?? "image_generation";
        const model = generated.effectiveConnection?.model || imageModel || "unknown";
        const image = await storage.create({
          chatId,
          filePath,
          prompt,
          provider,
          model,
          width: generated.width,
          height: generated.height,
          generation: buildChatImageGenerationRecord({
            prompt: input.prompt,
            requestSize: generated.requestSize ?? { width, height },
            connectionId: generated.effectiveConnection?.connectionId ?? imageConnection.id,
            negativePrompt,
            characterPrompts,
            referenceCharacterIds: input.editMode ? [] : references.characterIds,
            referencePersonaId: input.editMode ? null : references.personaId,
            referencePersonaSource: input.editMode ? null : references.personaSource,
            locationImageId: input.editMode ? null : references.locationImageId,
            lorebookImagePaths,
            wardrobeImagePaths: input.editMode ? [] : wardrobeImagePaths,
            wardrobeReplacedIds: input.editMode ? [] : references.wardrobeReplacedIds,
            seed: generated.seed,
          }),
        });
        if (!image) throw new Error("Regenerated image metadata could not be saved");
        savedImageId = image.id;

        const selection = await selectChatImageVersion(app.db, chatId, image.id, original.id);
        const { replacedMessageIds, replacedKeyframeIds } = selection;
        // The gallery selection, message/swipe references and keyframes committed together.
        savedImageId = null;
        savedFilePath = null;

        await withChatImageVariantLock(chatId, async () => {
          // Deletion may have won the queue after selection. Never recreate copies of a deleted version.
          if (!(await storage.getById(image.id, chatId))) return;
          await persistChatImageVersionToEntityGalleries(app.db, {
            enabled: imageSettings.autoSaveToGalleries,
            chatId,
            imageId: image.id,
            characterIds: references.characterIds,
            personaIds: references.personaId ? [references.personaId] : [],
          });
        }).catch((galleryErr) =>
          logger.warn(galleryErr, "[gallery/regenerate] Could not copy image %s to entity galleries", image.id),
        );

        logger.info(
          "[gallery/regenerate] Regenerated image %s as %s for chat %s (messages=%d keyframes=%d)",
          original.id,
          image.id,
          chatId,
          replacedMessageIds.length,
          replacedKeyframeIds.length,
        );
        return selection;
      } catch (err) {
        if (savedImageId) {
          await storage
            .remove(savedImageId, chatId)
            .catch((cleanupErr) =>
              logger.warn(cleanupErr, "[gallery/regenerate] Failed to remove unused image row %s", savedImageId),
            );
        }
        if (savedFilePath) {
          try {
            removeSavedImageFromDisk(savedFilePath);
          } catch (cleanupErr) {
            logger.warn(cleanupErr, "[gallery/regenerate] Failed to clean up orphaned image file %s", savedFilePath);
          }
        }
        if (err instanceof NovelAiEditInputError) {
          return reply.status(400).send({ error: err.message });
        }
        logger.warn(err, "[gallery/regenerate] Image regeneration failed for chat %s", chatId);
        return reply.status(502).send({
          error: err instanceof Error ? err.message : "Image regeneration failed",
        });
      }
    },
  );

  // List all images for a chat
  app.get<{ Params: { chatId: string } }>("/:chatId", async (req) => {
    const { chatId } = req.params;
    const chat = await chats.getById(chatId);
    const meta = parseChatMetadata(chat?.metadata);
    const gameId = typeof meta.gameId === "string" && meta.gameId.trim() ? meta.gameId.trim() : chat?.groupId;
    const gameSessionIds =
      chat?.mode === "game" && gameId
        ? (await chats.listByGroup(gameId)).filter((session) => session.mode === "game").map((session) => session.id)
        : [chatId];
    const imageChatIds = Array.from(new Set([...gameSessionIds, chatId]));
    const images =
      imageChatIds.length > 1 ? await storage.listByChatIds(imageChatIds) : await storage.listByChatId(chatId);
    return images.map((img) => ({
      ...img,
      url: buildGalleryImageUrl(img, chatId),
    }));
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

    const dir = ensureDir(chatId);
    const filename = `${newId()}${ext}`;
    let filePath: string;
    try {
      filePath = assertInsideDir(GALLERY_DIR, join(dir, filename));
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
      await writeFile(filePath, buffer);
    } catch (err) {
      if (existsSync(filePath)) unlinkSync(filePath);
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
        filePath: `${chatId}/${filename}`,
        prompt,
        provider,
        model,
        width: Number.isFinite(width) ? width : undefined,
        height: Number.isFinite(height) ? height : undefined,
      });
    } catch (err) {
      if (existsSync(filePath)) unlinkSync(filePath);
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
    const storedFile = image
      ? resolveStoredGalleryFile(image.filePath, GALLERY_DIR)
      : chatId === MARI_PREVIEW_CHAT_ID
        ? await findMariPreviewFile(filename)
        : null;
    if (!storedFile || !existsSync(storedFile.absolutePath)) {
      return notFound(reply, "Not found");
    }

    const validatedImage = await validateImageAssetFile(storedFile.absolutePath, storedFile.filename);
    if (!validatedImage) return notFound(reply, "Not found");

    const width = parseThumbnailWidth((req.query as { w?: string }).w);
    const thumbPath = width ? await resolveThumbPath(storedFile.absolutePath, width) : null;
    const preview = thumbPath ? await validateImageAssetFile(thumbPath, basename(thumbPath)) : null;
    if (preview) {
      await validatedImage.handle.close().catch(() => undefined);
      return sendValidatedMediaFile(reply, preview, { method: req.method, rangeHeader: req.headers.range });
    }

    return sendValidatedMediaFile(reply, validatedImage, { method: req.method, rangeHeader: req.headers.range });
  });

  // Delete a gallery image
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
