import { repairEntityImageVariants } from "../services/image/entity-image-variants.js";
import { LOREBOOK_EXPORT_IMAGE_MAX_BYTES } from "../services/lorebook/lorebook-images.js";
import { embedCardReferenceImages, embedExportedWardrobeImages } from "../services/lorebook/wardrobe-images.js";
// ──────────────────────────────────────────────
// Routes: Characters, Personas & Groups
// ──────────────────────────────────────────────
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  buildChatImageGenerationRecord,
  parseChatImageGenerationRecord,
  canonicalizeLegacyPersonaInput,
  unassignCardFieldAlternatives,
  createCharacterSchema,
  updateCharacterSchema,
  createGroupSchema,
  updateGroupSchema,
  createPersonaGroupSchema,
  updatePersonaGroupSchema,
  personaCreateInputSchema,
  personaLocalPaintSchema,
  cardPersonaStatsSchema,
  rpgStatsSchema,
  normalizeNameAliases,
  personaUpdateInputSchema,
  avatarCropSchema,
  normalizeTrackerCardColorConfig,
  trackerCardColorConfigSchema,
  PROFESSOR_MARI_ID,
  CONVERSATION_CALL_CHARACTER_VIDEO_CLIP_KINDS,
  findImageStyleProfile,
  resolveImageStyleProfileForService,
  type ImageStyleProfile,
  MAX_FILE_SIZES,
  findDuplicateCharacters,
  applyCharacterTagEdit,
  normalizeCharacterTagEdit,
  isEmptyCharacterTagEdit,
  GREETING_IMAGE_BAKE_MAX_PER_REQUEST,
  restoreBakedGreetingImages,
  withoutBlankGreetings,
  imageConnectionMakesTransparentPicture,
  imageConnectionUsesTransparencyTags,
  NOVELAI_TRANSPARENCY_TAGS,
  resolveOpenAIGifAnimation,
  gallerySheetGrid,
  imageReferenceRoleNotes,
  parseGallerySheetNames,
  isTagPromptImageService,
  BUILT_IN_AGENTS,
  DEFAULT_AGENT_PROMPT_TEMPLATE_ID,
  getAgentPromptTemplateOptions,
  resolveDefaultAgentPromptTemplateId,
  mergeNegativePrompt,
  normalizeAvatarCrop,
  chatPlayerCardId,
  withoutImportTags,
} from "@marinara-engine/shared";
import type {
  CardLibrary,
  CharacterData,
  ConversationCallCharacterVideoClipKind,
  ExportEnvelope,
  ImageAnimation,
} from "@marinara-engine/shared";
import {
  createCharactersStorage,
  flatPersonaRow,
  personaCardRowFromStored,
  type PersonaCardRow,
  UnreadableCardVersionError,
  withCardUpdateQueue,
  withCharacterUpdateQueue,
  withPersonaUpdateQueue,
} from "../services/storage/characters.storage.js";
import { createCharacterCatalog } from "../services/storage/character-catalog.js";
import { registerLibraryTrashPurger } from "../services/storage/library-trash.js";
import { encodePersonaCreate, encodePersonaUpdate, projectPersona } from "../services/personas/persona-projector.js";
import { personaWriteFromEncoded } from "../services/personas/persona-card-storage.js";

/** The REST contract stays the flat `Persona` until the client reads cards (#10015 D4). */
function personaApi(row: PersonaCardRow) {
  return projectPersona(flatPersonaRow(row));
}
import { createCharacterGalleryStorage } from "../services/storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../services/storage/persona-gallery.storage.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import {
  createGameSceneVideosStorage,
  parseSceneVideoCharacterIds,
} from "../services/storage/game-scene-videos.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createLorebooksStorage } from "../services/storage/lorebooks.storage.js";
import { createNoodleStorage } from "../services/storage/noodle.storage.js";
import { createPromptOverridesStorage } from "../services/storage/prompt-overrides.storage.js";
import {
  CHARACTERS_EMOJI_SHEET,
  CHARACTERS_GALLERY_BACKGROUND,
  CHARACTERS_LOREBOOK_COVER,
  CHARACTERS_REFERENCE_SHEET,
  CHARACTERS_STICKER_SHEET,
  hasActivePromptOverride,
  loadPrompt,
} from "../services/prompt-overrides/index.js";
import {
  generateImage,
  imageConnectionReferencePictureLimit,
  ImageAnimationUnsupportedError,
  ImageFileOutputRequiredError,
} from "../services/image/image-generation.js";
import { avatarImageService } from "../services/avatars/generation/generation-context.js";
import {
  resolveConnectionImageDefaults,
  resolveConnectionImageQuality,
} from "../services/image/image-generation-defaults.js";
import { loadImageGenerationUserSettings } from "../services/image/image-generation-settings.js";
import { compileImagePrompt } from "../services/image/image-prompt-compiler.js";
import { composeGallerySheet } from "../services/image/gallery-sheet-compose.js";
import { readGalleryTagPayload } from "../services/image/gallery-tag-payload.js";
import { resolveImagePromptReviewSize } from "../services/image/image-prompt-review.js";
import { resolveImageConnectionFallback } from "../services/generation/media-connection-fallback.js";
import {
  buildAvatarPortraitLeadPrompt,
  buildOutfitFullBodyLeadPrompt,
  buildTaggedGalleryPicturePrompt,
  galleryPictureTemplateOwnsLayout,
  type TaggedGalleryPicturePurpose,
} from "../services/image/avatar-generation-prompt.js";
import {
  NOVELAI_V5_MAX_CHARACTER_PROMPTS,
  resolveNovelAiCharacterPromptLimit,
  sanitizeCharacterPrompts,
  supportsNovelAiCharacterPrompts,
} from "../services/image/character-prompts.js";
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import { getAgentFallbackPrompt, resolveEffectiveAgentSettings } from "../services/generation/agent-resolution.js";
import { downloadGreetingImage } from "../services/image/greeting-image-bake.js";
import { GREETING_IMAGE_BAKE_RATE_LIMIT } from "../middleware/rate-limit.js";
import {
  ConversationCallVideoClipAvatarMismatchError,
  ConversationCallVideoClipNotFoundError,
  ConversationCallVideoClipTrimError,
  ConversationCallVideoClipUploadError,
  ConversationCallVideoGenerationInProgressError,
  deleteConversationCallCharacterVideoClip,
  deleteConversationCallCustomVideoClip,
  getConversationCallCharacterVideoManifest,
  updateConversationCallCharacterVideoClipTrim,
  updateConversationCallCustomVideoClipTrim,
  uploadConversationCallCharacterVideoClip,
} from "../services/conversation/call-character-videos.service.js";
import { removeSavedVideoFromDisk } from "../services/video/video-generation.js";
import { copyFile, cp, lstat, writeFile, mkdir, readFile, readdir, stat, unlink } from "fs/promises";
import { basename, join, resolve, sep } from "path";
import { DATA_DIR } from "../utils/data-dir.js";
import {
  createJsonSlot,
  DataUrl,
  singleChunk,
  streamExportZip,
  streamJsonWithSlot,
  toByteStream,
  type JsonSlotPart,
} from "../utils/export-stream.js";
import { createWriteStream, existsSync, rmSync } from "fs";
import { normalizeTimestampOverrides } from "../services/import/import-timestamps.js";
import {
  assertInsideDir,
  extensionFromImageMime,
  isAllowedImageBuffer,
  resolveInside,
  toSafeExportName,
} from "../utils/security.js";
import {
  sendValidatedMediaFile,
  validateImageAssetFile,
  validateVideoAssetFile,
} from "../utils/media-file-security.js";
import { logger, logDebugOverride } from "../lib/logger.js";
import { isDebugAgentsEnabled } from "../config/runtime-config.js";
import { parseLibraryPageQuery } from "../utils/list-pagination.js";
import {
  resolveChatSummaryConnection,
  resolveChatSummaryTemperatureOptions,
} from "../services/chat-summary/connection-resolution.js";
import { resolveBaseUrl } from "../services/generation/connection-base-url.js";
import {
  CARD_FIELD_OUTPUT_LIMIT,
  cardFieldGenerationSchema,
  generateCardField,
} from "../services/generation/card-field-generation.js";
import { generateWardrobeItem, wardrobeItemGenerationSchema } from "../services/generation/wardrobe-item-generation.js";
import { importSTLorebook } from "../services/import/st-lorebook.importer.js";
import { MARINARA_EXPORT_MARKER } from "../services/import/st-character.importer.js";
import { embeddedSpriteSizesAreWithinLimits, MAX_EMBEDDED_SPRITE_COUNT } from "../services/import/marinara.importer.js";
import { readOptionalSpriteCatalog, spriteDirectory } from "../services/sprites/sprite-catalog.js";
import {
  clearEmbeddedLorebookFromCharacter,
  embedLorebookIntoCharacter,
  embeddedBookInStep,
  getEmbeddedLorebookId,
  syncCharacterBookFromLorebook,
} from "../services/lorebook/character-book-sync.js";
import { extname } from "path";
import { pipeline } from "stream/promises";
import { newId } from "../utils/id-generator.js";
import { createReplyFallbackNotifier } from "./generate/fallback-notification.js";
import { AvatarStorageError, removeAvatarOwner } from "../services/avatars/storage.js";
import {
  findGalleryRowByFilename,
  galleryFileHasReferences,
  resolveStoredGalleryFile,
  unlinkGalleryFileIfUnreferenced,
} from "../services/image/gallery-file-lifecycle.js";
import { parseThumbnailWidth, resolveThumbPath } from "../services/image/image-thumbnail.js";
import {
  collectCharacterAvatarPaths,
  mutateAvatarReferencesAndCleanup,
  removeUnattachedAvatarFile,
} from "../services/image/avatar-file-lifecycle.js";
import type { DB } from "../db/connection.js";
import {
  entityImageEditRoutes,
  resolveEntityImageGeneration,
  loadEntityImageGenerationSources,
} from "./entity-image-edit.routes.js";
import { notFound } from "../utils/not-found.js";
import {
  CardFolderConflictError,
  GALLERY_VIDEO_ROOTS,
  galleryVideoRoot,
  withCardLock,
} from "../services/storage/card-library-folders.js";

const CHARACTER_GALLERY_ROOT = join(DATA_DIR, "gallery", "characters");
const PERSONA_GALLERY_ROOT = join(DATA_DIR, "gallery", "personas");
const AVATAR_ROOT = join(DATA_DIR, "avatars");
const ALLOWED_GALLERY_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);
const ALLOWED_GALLERY_VIDEO_EXTS = new Set([".mp4", ".webm", ".mov"]);
const CHARACTER_CARD_PNG_KEYWORDS = new Set(["chara", "ccv3"]);
const PATH_SAFE_ID_RE = /^[A-Za-z0-9_-]+$/;
/** Card writing (Generate Description and the other wands) uses the Main model; its errors say so, not "chat summary". */
const CARD_FIELD_CONNECTION_ERRORS = {
  missing: "No model is set for Main. Pick one in Library > Connections.",
  unusable: "Main has no model that can write text. Pick a text model for Main in Library > Connections.",
};
const CALL_VIDEO_CLIP_LABELS = {
  idle: "Idle",
  talking: "Talking",
  laughing: "Laughing",
  angry: "Angry",
  crying: "Crying",
  sighing: "Sighing",
} as const;
const CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES = 250 * 1024 * 1024;
const ALLOWED_CALL_VIDEO_CLIP_UPLOAD_EXTS = new Set([".mp4"]);
const renameCardVersionSchema = z.object({ version: z.string().trim().min(1).max(100) });
const bakeGreetingImagesSchema = z.object({
  urls: z.array(z.string()).min(1).max(GREETING_IMAGE_BAKE_MAX_PER_REQUEST),
  bakedImages: z
    .array(z.object({ url: z.string(), file: z.string().min(1).max(255) }))
    .max(GREETING_IMAGE_BAKE_MAX_PER_REQUEST)
    .default([]),
});
type UploadedMultipartFile = NonNullable<Awaited<ReturnType<FastifyRequest["file"]>>>;

// Exactly { mode: "chat" } is the bare-chat clear sentinel: it clears paint/stat-icon state while preserving stored portrait framing.
function isTrackerCardClear(value: unknown): boolean {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    (value as Record<string, unknown>).mode === "chat"
  );
}

const TRACKER_CARD_PAINT_FIELDS = [
  "mode",
  "displayEnabled",
  "nameColor",
  "nameColorOpacity",
  "accentEnabled",
  "dialogueColor",
  "dialogueColorOpacity",
  "surfaceEnabled",
  "boxColor",
  "boxColorOpacity",
  "tintIntensity",
  "materialBrightness",
  "glowIntensity",
  "contrastIntensity",
  "portraitStageBackground",
] as const;

function applyPersonaTrackerCardPaint(currentValue: unknown, paint: Record<string, unknown>) {
  const current = normalizeTrackerCardColorConfig(parseCharacterDataRecord(currentValue));
  const next: Record<string, unknown> = { ...current, ...paint };
  for (const key of TRACKER_CARD_PAINT_FIELDS) if (!Object.hasOwn(paint, key)) delete next[key];
  for (const key of ["portraitFocusX", "portraitFocusY", "portraitZoom", "statIcons"] as const) {
    if (Object.hasOwn(current, key)) next[key] = current[key];
    else delete next[key];
  }
  return normalizeTrackerCardColorConfig(next);
}

function mergePersonaTrackerCardColors(currentValue: unknown, patch: Record<string, unknown>) {
  const current = parseCharacterDataRecord(currentValue),
    next = { ...current, ...patch };
  for (const key of ["portraitFocusX", "portraitFocusY", "portraitZoom"] as const) {
    if (Object.hasOwn(current, key)) next[key] = current[key];
    else delete next[key];
  }
  return next;
}

/** Optional texts a blank clears instead of storing `""`, as the persona route always did. */
const BLANK_CLEARED_CARD_TEXTS = ["phoneticName", "publicFace", "convoDisplayName", "aboutMe"] as const;
const TRACKER_CARD_PORTRAIT_FIELDS = ["portraitFocusX", "portraitFocusY", "portraitZoom"] as const;

/**
 * Card extensions the character schema passes through unchecked, checked with the persona schema's own definitions so
 * the card route takes exactly what the persona route took (#10321): a string, and two string arrays.
 */
const PERSONA_TYPED_CARD_EXTENSIONS = Object.entries({
  phoneticName: personaUpdateInputSchema.shape.phoneticName,
  nameAliases: personaUpdateInputSchema.shape.nameAliases,
  savedStatusOptions: personaUpdateInputSchema.shape.savedStatusOptions,
}) as Array<[string, z.ZodType]>;

/** A persona field as the persona route reads it: JSON text of an array or a tracker decoded first. */
function legacyPersonaValue(key: string, value: unknown): unknown {
  return (canonicalizeLegacyPersonaInput({ [key]: value }) as Record<string, unknown>)[key];
}

/**
 * A card write's extensions stored as the persona route stored them, for the card route's three doors (create, save,
 * avatar upload; #10321):
 * the persona-typed keys clear on `null` or `""` and are stored decoded (aliases cleaned), and tracker colours are
 * stored clamped and rounded, in the form they were sent (JSON text for a character). Only values the write changes
 * are touched, so a resave of an older card stores it as it was. Runs after `refusedCardExtensionWrite`.
 */
function canonicalCardExtensions(extensions: Record<string, unknown>, currentExtensions: unknown) {
  const current = parseCharacterDataRecord(currentExtensions);
  const changed = (key: string) =>
    Object.hasOwn(extensions, key) && JSON.stringify(extensions[key]) !== JSON.stringify(current[key]);
  const next = { ...extensions };
  for (const [key, schema] of PERSONA_TYPED_CARD_EXTENSIONS) {
    if (!changed(key)) continue;
    if (next[key] === null || next[key] === "") {
      next[key] = undefined;
      continue;
    }
    const parsed = schema.safeParse(legacyPersonaValue(key, next[key]));
    if (parsed.success) next[key] = key === "nameAliases" ? normalizeNameAliases(parsed.data) : parsed.data;
  }
  const tracker = next.trackerCardColors;
  if (tracker !== undefined && tracker !== null && tracker !== "" && changed("trackerCardColors")) {
    const parsed = trackerCardColorConfigSchema.safeParse(legacyPersonaValue("trackerCardColors", tracker));
    if (parsed.success)
      next.trackerCardColors = typeof tracker === "string" ? JSON.stringify(parsed.data) : parsed.data;
  }
  return next;
}

/** A card's `data` with its extensions made canonical; anything else passes through. */
function withCanonicalCardExtensions<T>(data: T, currentExtensions: unknown): T {
  const extensions = (data as { extensions?: unknown } | null | undefined)?.extensions;
  if (!extensions || typeof extensions !== "object" || Array.isArray(extensions)) return data;
  return {
    ...data,
    extensions: canonicalCardExtensions(extensions as Record<string, unknown>, currentExtensions),
  };
}

/**
 * A card save (`PATCH /characters/:id`) stored as the persona route stored it, in both libraries (#10015 D4d-2a): a
 * blank optional text clears its key (a stored `""` would count as an edit and make a version), name aliases are
 * cleaned, and tracker colours keep the stored portrait framing. Only the tracker route moves the framing; an
 * editor's copy of the colours may predate it.
 */
function normalizedCardDataUpdate<T extends { extensions?: unknown }>(update: T, currentExtensions: unknown): T {
  if (!update.extensions || typeof update.extensions !== "object" || Array.isArray(update.extensions)) return update;
  const extensions = canonicalCardExtensions(update.extensions as Record<string, unknown>, currentExtensions);
  for (const key of BLANK_CLEARED_CARD_TEXTS) {
    const value = extensions[key];
    if (typeof value === "string" && !value.trim()) extensions[key] = undefined;
  }
  const tracker = extensions.trackerCardColors;
  if (tracker !== undefined && tracker !== null && tracker !== "") {
    const stored = parseCharacterDataRecord(parseCharacterDataRecord(currentExtensions).trackerCardColors);
    const next: Record<string, unknown> = { ...parseCharacterDataRecord(tracker) };
    for (const key of TRACKER_CARD_PORTRAIT_FIELDS) {
      if (Object.hasOwn(stored, key)) next[key] = stored[key];
      else delete next[key];
    }
    extensions.trackerCardColors = typeof tracker === "string" ? JSON.stringify(next) : next;
  }
  return { ...update, extensions };
}

function buildTrackerCardPortraitClear(currentValue: unknown): Record<string, unknown> {
  const current = normalizeTrackerCardColorConfig(currentValue),
    result: Record<string, unknown> = { mode: "chat" };
  for (const key of ["portraitFocusX", "portraitFocusY", "portraitZoom"] as const)
    if (Object.hasOwn(current, key)) result[key] = current[key];
  return result;
}

type GalleryVideoEntry = {
  id: string;
  filename: string;
  label: string;
  prompt: string;
  provider: string;
  model: string;
  aspectRatio: string;
  durationSeconds: number | null;
  createdAt: string;
  updatedAt: string;
};

type GalleryVideoManifest = {
  version: 1;
  videos: GalleryVideoEntry[];
};

class CallVideoClipUploadTooLargeError extends Error {
  constructor() {
    super("Video call clip uploads must be 250 MB or smaller.");
  }
}

function isMultipartFileTruncated(data: UploadedMultipartFile) {
  return (data.file as typeof data.file & { truncated?: boolean }).truncated === true;
}

async function readCallVideoClipUploadBuffer(data: UploadedMultipartFile) {
  try {
    const buffer = await data.toBuffer();
    if (buffer.length > CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES || isMultipartFileTruncated(data)) {
      throw new CallVideoClipUploadTooLargeError();
    }
    return buffer;
  } catch (error) {
    if (error instanceof CallVideoClipUploadTooLargeError) throw error;
    if (isMultipartFileTruncated(data) || (error as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
      throw new CallVideoClipUploadTooLargeError();
    }
    throw error;
  }
}

/** Gallery image folders of both libraries; a card moved between them (#10015) can have pictures in either. */
const GALLERY_IMAGE_FOLDERS = [
  { root: CHARACTER_GALLERY_ROOT, folder: "characters" },
  { root: PERSONA_GALLERY_ROOT, folder: "personas" },
] as const;

/** A card's gallery folder in each library. Empty for an id that can't be a folder name. */
function cardGalleryDirs(id: string) {
  return isUnsafePathSegment(id) ? [] : GALLERY_IMAGE_FOLDERS.map(({ root }) => resolveInside(root, id));
}

/**
 * The gallery folder new pictures of a card go to: the one of the library it is filed in now, whichever route
 * the upload came through. `folder` is the stored path prefix (`personas/<id>`).
 */
async function ensureCardGalleryDir(id: string, library: string | null | undefined) {
  // Stored ids are not always app-made: a profile import or Mari can store any id.
  if (isUnsafePathSegment(id)) throw new Error("Invalid card id");
  const { root, folder } = GALLERY_IMAGE_FOLDERS[library === "persona" ? 1 : 0];
  const dir = resolveInside(root, id);
  await mkdir(dir, { recursive: true });
  return { dir, folder: `${folder}/${id}` };
}

function ensureGalleryVideoDir(root: string, entityId: string) {
  if (isUnsafePathSegment(entityId)) {
    throw new Error("Invalid gallery video id");
  }
  return resolveInside(root, entityId);
}

function galleryVideoManifestPath(root: string, entityId: string) {
  return assertInsideDir(root, join(ensureGalleryVideoDir(root, entityId), "manifest.json"));
}

async function readGalleryVideoManifest(root: string, entityId: string): Promise<GalleryVideoManifest> {
  try {
    const raw = await readFile(galleryVideoManifestPath(root, entityId), "utf8");
    const parsed = JSON.parse(raw) as Partial<GalleryVideoManifest>;
    return {
      version: 1,
      videos: Array.isArray(parsed.videos)
        ? parsed.videos.filter((entry): entry is GalleryVideoEntry => {
            return (
              !!entry &&
              typeof entry === "object" &&
              typeof entry.id === "string" &&
              typeof entry.filename === "string" &&
              !isUnsafePathSegment(entry.id) &&
              !isUnsafePathSegment(entry.filename)
            );
          })
        : [],
    };
  } catch {
    return { version: 1, videos: [] };
  }
}

async function writeGalleryVideoManifest(root: string, entityId: string, manifest: GalleryVideoManifest) {
  const dir = ensureGalleryVideoDir(root, entityId);
  await mkdir(dir, { recursive: true });
  await writeFile(galleryVideoManifestPath(root, entityId), JSON.stringify(manifest, null, 2));
}

function toGalleryVideoClip(input: {
  entry: GalleryVideoEntry;
  entityId: string;
  entityKind: "character" | "persona";
}) {
  const routeBase =
    input.entityKind === "character"
      ? `/api/characters/${input.entityId}/gallery/videos/file`
      : `/api/characters/personas/${input.entityId}/gallery/videos/file`;
  return {
    id: `uploaded:${input.entry.id}`,
    source: "uploaded-video" as const,
    label: input.entry.label || "Uploaded video",
    prompt: input.entry.prompt,
    status: "ready" as const,
    url: `${routeBase}/${encodeURIComponent(input.entry.filename)}`,
    createdAt: input.entry.createdAt,
    updatedAt: input.entry.updatedAt,
    origin: "uploaded" as const,
    durationSeconds: input.entry.durationSeconds,
    trimStartSeconds: null,
    trimEndSeconds: null,
    aspectRatio: input.entry.aspectRatio,
    provider: input.entry.provider,
    model: input.entry.model,
    chatId: null,
    chatName: null,
    clipKind: null,
  };
}

async function listGalleryVideoClips(root: string, entityId: string, entityKind: "character" | "persona") {
  const manifest = await readGalleryVideoManifest(root, entityId);
  return manifest.videos.map((entry) => toGalleryVideoClip({ entry, entityId, entityKind }));
}

async function removeGalleryVideoClip(root: string, entityId: string, clipId: string) {
  const videoId = clipId.slice("uploaded:".length);
  if (!videoId || isUnsafePathSegment(videoId)) return false;
  const manifest = await readGalleryVideoManifest(root, entityId);
  const entry = manifest.videos.find((video) => video.id === videoId);
  if (!entry) return false;
  const dir = ensureGalleryVideoDir(root, entityId);
  const filePath = resolveInside(dir, entry.filename);
  await unlink(filePath).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
  await writeGalleryVideoManifest(root, entityId, {
    version: 1,
    videos: manifest.videos.filter((video) => video.id !== videoId),
  });
  return true;
}

function isUnsafePathSegment(value: string) {
  return value === "." || value === ".." || value.includes("..") || value.includes("/") || value.includes("\\");
}

function parseCharacterDataRecord(raw: unknown): Record<string, unknown> {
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

function readCharacterDisplayName(raw: unknown, fallback = "Character") {
  const data = parseCharacterDataRecord(raw);
  return typeof data.name === "string" && data.name.trim() ? data.name.trim() : fallback;
}

function parseCharacterIdList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

/**
 * Whether a card plays in a chat, as a cast member or as the player (#10015, one door). A card moved to the other
 * library keeps its place in both, so its scene clips follow it either way.
 */
function chatHoldsCard(
  chat: { characterIds: unknown; personaId?: string | null; personaCharacterId?: string | null },
  cardId: string,
) {
  return parseCharacterIdList(chat.characterIds).includes(cardId) || chatPlayerCardId(chat) === cardId;
}

function parseConversationCallClipKind(value: string): ConversationCallCharacterVideoClipKind | null {
  return CONVERSATION_CALL_CHARACTER_VIDEO_CLIP_KINDS.includes(value as ConversationCallCharacterVideoClipKind)
    ? (value as ConversationCallCharacterVideoClipKind)
    : null;
}

function parseRouteRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function isRouteTrimSecondValue(value: unknown): value is number | null | undefined {
  return value === undefined || value === null || (typeof value === "number" && Number.isFinite(value));
}

function readMultipartStringField(fields: unknown, key: string): string {
  if (!fields || typeof fields !== "object") return "";
  const value = (fields as Record<string, unknown>)[key];
  const field = Array.isArray(value) ? value[0] : value;
  if (!field || typeof field !== "object") return "";
  const raw = (field as { value?: unknown }).value;
  return typeof raw === "string" ? raw.trim() : "";
}

function labelFromUploadedClipFilename(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? "";
  return base
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type AvatarGenerationPromptOverride = {
  id: string;
  prompt: string;
  negativePrompt?: string;
};

type AvatarGenerationBody = {
  connectionId?: string;
  name?: string;
  appearance?: string;
  /** The editor draft's negative image tags, sent only with an enabled image appearance; used for avatars only. */
  negativeTags?: string;
  purpose?: AvatarGenerationPurpose;
  /** Sticker and emoji sheets: the names drawn, one cell each, in grid order. */
  stickers?: string[];
  referenceImages?: string[];
  /** What each reference picture is for, in the same order (see IMAGE_REFERENCE_ROLES). */
  referenceRoles?: string[];
  /** NovelAI V5: false when the prompt names the outfit, so the references keep only the likeness. */
  preferReferenceOutfit?: boolean;
  width?: number;
  height?: number;
  styleProfileId?: string | null;
  debugMode?: boolean;
  promptOverrides?: AvatarGenerationPromptOverride[];
  /**
   * NovelAI V4+ per-character captions ({ name, prompt, negativePrompt?, position? }), as the Illustrator sends them:
   * native on a NovelAI connection that takes them (see GET /avatar-generation/prompt-writer), else added to the
   * prompt as "name: prompt" lines.
   */
  characterPrompts?: unknown[];
  /** One looping GIF drawn from the prompt alone; refused with 400 code "animation-unsupported" (see generateImage). */
  animation?: ImageAnimation;
};

type AvatarGenerationPurpose =
  "avatar" | "outfit" | "character-sheet" | "cover" | "background" | "sticker-sheet" | "emoji-sheet";

const AVATAR_GENERATION_PURPOSES: readonly AvatarGenerationPurpose[] = [
  "avatar",
  "outfit",
  "character-sheet",
  "cover",
  "background",
  "sticker-sheet",
  "emoji-sheet",
];

/** Each sticker a tag model draws on its own is this size, then fitted into its cell on the sheet. */
const GALLERY_STICKER_PICTURE_SIZE = 640;

/** Names a sticker or emoji sheet draws when the request sends none. */
const DEFAULT_GALLERY_SHEET_NAMES = [
  "happy",
  "laughing",
  "sad",
  "angry",
  "surprised",
  "love",
  "thinking",
  "sleepy",
  "thumbs up",
];

/** The draft's negative tags for the request's negative, for an avatar only (a sheet, cover or background is no one subject). */
function avatarGenerationNegativeTags(body: AvatarGenerationBody, kind: string): string | undefined {
  if (kind !== "avatar" || typeof body.negativeTags !== "string") return undefined;
  // Uncapped like the draft's appearance: a silent cut would drop the later tags (#10009 review).
  return mergeNegativePrompt("", body.negativeTags) || undefined;
}

function avatarGenerationPurposeInfo(purpose: AvatarGenerationBody["purpose"]) {
  switch (purpose) {
    case "character-sheet":
      return {
        kind: "illustration",
        label: "Character sheet",
        hardNegative: CHARACTER_SHEET_HARD_NEGATIVE_PROMPT,
      } as const;
    case "cover":
      return { kind: "illustration", label: "Lorebook cover", hardNegative: COVER_HARD_NEGATIVE_PROMPT } as const;
    // A wardrobe item's picture (#10462): an avatar in every respect but the framing, which shows the whole figure.
    case "outfit":
      return {
        kind: "avatar",
        label: "Wardrobe picture",
        hardNegative: OUTFIT_GENERATION_HARD_NEGATIVE_PROMPT,
      } as const;
    case "background":
      return {
        kind: "background",
        label: "Background",
        hardNegative: GALLERY_BACKGROUND_HARD_NEGATIVE_PROMPT,
      } as const;
    case "sticker-sheet":
      return {
        kind: "illustration",
        label: "Sticker sheet",
        hardNegative: STICKER_SHEET_HARD_NEGATIVE_PROMPT,
      } as const;
    case "emoji-sheet":
      return { kind: "illustration", label: "Emoji sheet", hardNegative: STICKER_SHEET_HARD_NEGATIVE_PROMPT } as const;
    default:
      return { kind: "avatar", label: "Avatar", hardNegative: AVATAR_GENERATION_HARD_NEGATIVE_PROMPT } as const;
  }
}

/** Canvas used when the client sends no size: sheets and backgrounds wide, covers and stickers square. */
function avatarGenerationDefaultSize(
  purpose: AvatarGenerationBody["purpose"],
  settings: Awaited<ReturnType<typeof loadImageGenerationUserSettings>>,
) {
  switch (purpose) {
    case "character-sheet":
      return settings.characterSheet;
    case "background":
      return settings.background;
    case "cover":
    case "sticker-sheet":
    case "emoji-sheet":
      return { width: settings.portrait.width, height: settings.portrait.width };
    default:
      return settings.portrait;
  }
}

const AVATAR_GENERATION_MAX_DIMENSION = 4096;
const AVATAR_GENERATION_MAX_PIXELS = 16_000_000;

function validateAvatarGenerationDimensions(width: unknown, height: unknown) {
  if (
    typeof width !== "number" ||
    typeof height !== "number" ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return { error: "width and height must be positive integers" as const };
  }
  if (width > AVATAR_GENERATION_MAX_DIMENSION || height > AVATAR_GENERATION_MAX_DIMENSION) {
    return { error: `width and height must not exceed ${AVATAR_GENERATION_MAX_DIMENSION}` as const };
  }
  if (width * height > AVATAR_GENERATION_MAX_PIXELS) {
    return { error: `width and height must not exceed ${AVATAR_GENERATION_MAX_PIXELS} total pixels` as const };
  }
  return { width, height };
}

const avatarGenerationPromptId = (name: string, purpose: AvatarGenerationBody["purpose"] = "avatar") =>
  `${purpose && AVATAR_GENERATION_PURPOSES.includes(purpose) ? purpose : "avatar"}:${
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 120) || (purpose === "cover" ? "lorebook" : "character")
  }`;

const AVATAR_GENERATION_HARD_NEGATIVE_PROMPT =
  "text, captions, logos, watermarks, borders, UI, collage layouts, duplicate faces, extra people, cropped-off heads";
const OUTFIT_GENERATION_HARD_NEGATIVE_PROMPT = `${AVATAR_GENERATION_HARD_NEGATIVE_PROMPT}, cropped legs, cropped feet, close-up`;
const COVER_HARD_NEGATIVE_PROMPT = "text, captions, logos, watermarks, borders, UI, lettering, title text";
const CHARACTER_SHEET_HARD_NEGATIVE_PROMPT =
  "text, captions, logos, watermarks, decorative borders, unrelated characters, extra limbs, inconsistent faces, cropped-off body parts";
const GALLERY_BACKGROUND_HARD_NEGATIVE_PROMPT =
  "people, characters, figures, faces, portraits, text, captions, logos, watermarks, borders, UI, panels, collage";
const STICKER_SHEET_HARD_NEGATIVE_PROMPT =
  "text, captions, speech bubbles, lettering, logos, watermarks, grid lines, frames, overlapping stickers, cropped stickers, busy background, unrelated characters, inconsistent faces";

/** Whether a gallery sheet is asked to come back see-through: sticker and emoji sheets on a Model that draws
 *  see-through pictures (its "Transparent backgrounds" setting, or a model known to). */
function gallerySheetWantsTransparency(
  purpose: AvatarGenerationBody["purpose"],
  conn: {
    model?: string | null;
    baseUrl?: string | null;
    imageGenerationSource?: string | null;
    imageService?: string | null;
    imageTransparency?: string | null;
  },
): boolean {
  if (purpose !== "sticker-sheet" && purpose !== "emoji-sheet") return false;
  const model = conn.model || "";
  const source = conn.imageGenerationSource || model;
  return imageConnectionMakesTransparentPicture({
    source,
    baseUrl: conn.baseUrl || "https://image.pollinations.ai",
    serviceHint: conn.imageService || source,
    model,
    imageTransparency:
      conn.imageTransparency === "supported" || conn.imageTransparency === "unsupported"
        ? conn.imageTransparency
        : null,
  });
}

/** Whether a see-through sheet request to this connection is written as NovelAI's transparency tags. */
function gallerySheetUsesTransparencyTags(conn: {
  model?: string | null;
  baseUrl?: string | null;
  imageGenerationSource?: string | null;
  imageService?: string | null;
}): boolean {
  const model = conn.model || "";
  const source = conn.imageGenerationSource || model;
  return imageConnectionUsesTransparencyTags({
    source,
    baseUrl: conn.baseUrl || "https://image.pollinations.ai",
    serviceHint: conn.imageService || source,
    model,
  });
}

/** Ask for a see-through sheet, keeping the green screen as the fallback the gallery keys out when the service
 *  paints a backdrop anyway. A prompt edited so it no longer names the green screen gets the request added. On
 *  NovelAI (`tags`) the request is its transparency tags with no green fallback, which a tag model would paint. */
export function withGallerySheetTransparency(prompt: string, tags = false): string {
  const greenScreen =
    /Plain flat solid pure green \(#00FF00\) background everywhere, like a green screen, (with no green in the [^;.]+?)(;|\.)/iu;
  if (tags) {
    const request = `${NOVELAI_TRANSPARENCY_TAGS}, no background`;
    if (greenScreen.test(prompt))
      return prompt.replace(greenScreen, (_match, _noGreen: string, end: string) => `${request}${end}`);
    return `${prompt.trimEnd()} ${request}.`;
  }
  if (greenScreen.test(prompt)) {
    return prompt.replace(
      greenScreen,
      (_match, noGreen: string, end: string) =>
        `Transparent background everywhere (no backdrop at all, real PNG alpha); only if transparency is impossible, a plain flat solid pure green (#00FF00) background like a green screen, ${noGreen}${end}`,
    );
  }
  return `${prompt.trimEnd()} Transparent background everywhere (no backdrop at all, real PNG alpha).`;
}

/** The generation prompt, followed by what each reference picture the connection will be sent is for. */
async function buildAvatarGenerationPrompt(
  promptOverridesStorage: ReturnType<typeof createPromptOverridesStorage>,
  body: AvatarGenerationBody,
  profile: Pick<ImageStyleProfile, "promptMode" | "subjectTags">,
  seeThrough = false,
  transparencyTags = false,
  singleSticker = false,
): Promise<string> {
  const prompt = await buildAvatarGenerationBasePrompt(
    promptOverridesStorage,
    body,
    profile,
    seeThrough,
    transparencyTags,
    singleSticker,
  );
  const notes = imageReferenceRoleNotes(body.referenceRoles ?? [], body.name ?? "");
  return notes ? `${prompt.trimEnd()}\n\n${notes}` : prompt;
}

/**
 * The roles of the reference pictures the connection is sent: no more than it takes, and, when the pictures
 * themselves came along, no more than arrived. A preview may come without the pictures.
 */
function sentAvatarReferenceRoles(body: AvatarGenerationBody, limit: number, sentPictures?: number): string[] {
  const roles = Array.isArray(body.referenceRoles) ? body.referenceRoles : [];
  return roles.slice(0, Math.min(limit, sentPictures ?? limit));
}

const TAGGED_GALLERY_PICTURE_TEMPLATES: Record<TaggedGalleryPicturePurpose, { key: string }> = {
  "character-sheet": CHARACTERS_REFERENCE_SHEET,
  background: CHARACTERS_GALLERY_BACKGROUND,
  cover: CHARACTERS_LOREBOOK_COVER,
  "sticker-sheet": CHARACTERS_STICKER_SHEET,
  "emoji-sheet": CHARACTERS_EMOJI_SHEET,
};

/**
 * The stickers or emoji a sheet on a tag model (NovelAI) draws one picture each, in order, or null to draw one sheet.
 * Tags can't hold the model to a grid: asked for 4 stickers, NovelAI drew 12. Only for the built-in templates in their
 * tag form; a template the user wrote is used as one sheet, as written.
 */
async function gallerySheetStickersDrawnEach(
  promptOverridesStorage: ReturnType<typeof createPromptOverridesStorage>,
  body: AvatarGenerationBody,
  profile: Pick<ImageStyleProfile, "promptMode">,
  service: string | undefined,
): Promise<string[] | null> {
  if (body.purpose !== "sticker-sheet" && body.purpose !== "emoji-sheet") return null;
  if (!isTagPromptImageService(service)) return null;
  if (profile.promptMode !== "danbooru" && profile.promptMode !== "tagged") return null;
  if (await hasActivePromptOverride(promptOverridesStorage, TAGGED_GALLERY_PICTURE_TEMPLATES[body.purpose]))
    return null;
  const names = parseGallerySheetNames(body.stickers);
  return names.length ? names : DEFAULT_GALLERY_SHEET_NAMES;
}

async function buildAvatarGenerationBasePrompt(
  promptOverridesStorage: ReturnType<typeof createPromptOverridesStorage>,
  body: AvatarGenerationBody,
  profile: Pick<ImageStyleProfile, "promptMode" | "subjectTags">,
  seeThrough = false,
  transparencyTags = false,
  singleSticker = false,
): Promise<string> {
  const name = body.name?.trim() || (body.purpose === "cover" ? "Lorebook" : "Character");
  const appearance = body.appearance?.trim() || name;
  const isSheet = body.purpose === "sticker-sheet" || body.purpose === "emoji-sheet";
  const parsedSheetNames = isSheet ? parseGallerySheetNames(body.stickers) : [];
  const stickers = parsedSheetNames.length ? parsedSheetNames : DEFAULT_GALLERY_SHEET_NAMES;
  const taggedPurpose = TAGGED_GALLERY_PICTURE_TEMPLATES[body.purpose as TaggedGalleryPicturePurpose];
  if (
    taggedPurpose &&
    (profile.promptMode === "danbooru" || profile.promptMode === "tagged") &&
    !(await hasActivePromptOverride(promptOverridesStorage, taggedPurpose))
  ) {
    // The built-in templates are sentences; a tag grammar gets tags. A template the user wrote is still used.
    return buildTaggedGalleryPicturePrompt(body.purpose as TaggedGalleryPicturePurpose, appearance, {
      single: singleSticker,
      expressions: stickers,
      sheetBackground: seeThrough
        ? transparencyTags
          ? `${NOVELAI_TRANSPARENCY_TAGS}, no background`
          : "transparent background"
        : undefined,
    });
  }
  if (body.purpose === "cover") {
    return loadPrompt(promptOverridesStorage, CHARACTERS_LOREBOOK_COVER, { name, appearance });
  }
  if (body.purpose === "character-sheet") {
    return loadPrompt(promptOverridesStorage, CHARACTERS_REFERENCE_SHEET, { name, appearance });
  }
  if (body.purpose === "background") {
    return loadPrompt(promptOverridesStorage, CHARACTERS_GALLERY_BACKGROUND, { name, appearance });
  }
  if (isSheet) {
    const { cols, rows } = gallerySheetGrid(stickers.length);
    const sheetPrompt = await loadPrompt(
      promptOverridesStorage,
      body.purpose === "emoji-sheet" ? CHARACTERS_EMOJI_SHEET : CHARACTERS_STICKER_SHEET,
      { name, appearance, count: stickers.length, cols, rows, expressions: stickers.join(", ") },
    );
    return seeThrough ? withGallerySheetTransparency(sheetPrompt, transparencyTags) : sheetPrompt;
  }
  if (body.purpose === "outfit") return buildOutfitFullBodyLeadPrompt({ name, promptMode: profile.promptMode });
  return buildAvatarPortraitLeadPrompt({
    name,
    profileSubjectTags: profile.subjectTags.avatar ?? "",
    promptMode: profile.promptMode,
  });
}

async function resolveAvatarGenerationConnection(app: FastifyInstance, body: AvatarGenerationBody) {
  if (body.purpose !== undefined && !AVATAR_GENERATION_PURPOSES.includes(body.purpose)) {
    return {
      error: `purpose must be ${AVATAR_GENERATION_PURPOSES.slice(0, -1).join(", ")} or ${AVATAR_GENERATION_PURPOSES.at(-1)}`,
    } as const;
  }
  if (!body.connectionId) {
    return { error: "connectionId is required" as const };
  }
  if (!body.appearance?.trim()) {
    return { error: "appearance description is required" as const };
  }

  const connections = createConnectionsStorage(app.db);
  const conn = await connections.getWithKey(body.connectionId);
  if (!conn || conn.provider !== "image_generation") {
    return { error: "Image generation connection not found or could not be decrypted" as const };
  }
  return { conn };
}

/** How many native NovelAI captions a connection takes: 0 for any connection that is not NovelAI V4+ on its own host. */
function nativeCaptionLimit(conn: { model?: unknown; baseUrl?: unknown }): number {
  return supportsNovelAiCharacterPrompts(conn) ? resolveNovelAiCharacterPromptLimit(String(conn.model ?? "")) : 0;
}

type ExportFormat = "native" | "compatible";

// Read an image file as a data URL, or null if the file is missing, outside
// the expected dir, or not a recognized image type. Used by native exports to
// embed binary data (avatars, sprites, gallery shots) directly into the JSON
// envelope so personas/characters round-trip with every image intact; the
// export writes the bytes as base64 a slice at a time (#8917).
async function readImageAsDataUrl(rootDir: string, filename: string): Promise<DataUrl | null> {
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) return null;
  let filepath: string;
  try {
    filepath = resolveInside(rootDir, filename);
  } catch {
    return null;
  }
  if (!existsSync(filepath)) return null;
  try {
    const buf = await readFile(filepath);
    const info = isAllowedImageBuffer(buf, extname(filename));
    if (!info) return null;
    return new DataUrl(info.mimeType, buf);
  } catch {
    return null;
  }
}

/** Sprite files a card export may embed, for the export window's size estimate (catalog.json is not one). */
const SPRITE_EXPORT_FILE_RE = /\.(png|jpe?g|webp|gif|avif|apng)$/i;

// Pull the avatar off disk for the persona/character row's avatarPath
// (format: /api/avatars/file/<filename>). Returns null if missing/invalid.
async function readAvatarDataUrl(avatarPath: string | null | undefined): Promise<DataUrl | null> {
  if (!avatarPath || typeof avatarPath !== "string") return null;
  const filename = avatarPath.split("?")[0]!.split("/").pop();
  if (!filename) return null;
  return readImageAsDataUrl(join(DATA_DIR, "avatars"), filename);
}

/** The byte check card-import pictures pass. A file that is not the image its name claims is
 *  deleted, so a gallery upload never keeps one. */
async function isValidUploadedGalleryImage(filePath: string, filename: string): Promise<boolean> {
  const galleryRoot = resolve(DATA_DIR, "gallery");
  const storedPath = resolve(filePath);
  if (!storedPath.startsWith(galleryRoot + sep)) return false;
  const image = await validateImageAssetFile(storedPath, filename);
  if (image) {
    await image.handle.close().catch(() => undefined);
    return true;
  }
  await unlink(storedPath).catch(() => undefined);
  return false;
}

/**
 * Clean up keeps the first picture each gallery image had, beside the gallery in a hidden folder, so
 * "Undo clean up" can bring it back however many times Clean up ran. One record per image id.
 */
const CLEAN_UP_ORIGINALS_FOLDER = ".clean-up-originals";
type CleanUpOriginal = { filename: string; width: number | null; height: number | null };

function cleanUpOriginalsDir(galleryDir: string) {
  return resolveInside(galleryDir, CLEAN_UP_ORIGINALS_FOLDER);
}

async function readCleanUpOriginal(galleryDir: string, imageId: string): Promise<CleanUpOriginal | null> {
  if (isUnsafePathSegment(imageId)) return null;
  const dir = cleanUpOriginalsDir(galleryDir);
  try {
    const record = JSON.parse(
      await readFile(resolveInside(dir, `${imageId}.json`), "utf8"),
    ) as Partial<CleanUpOriginal>;
    if (typeof record.filename !== "string" || isUnsafePathSegment(record.filename)) return null;
    if (!existsSync(resolveInside(dir, record.filename))) return null;
    return {
      filename: record.filename,
      width: typeof record.width === "number" ? record.width : null,
      height: typeof record.height === "number" ? record.height : null,
    };
  } catch {
    return null;
  }
}

/** The kept "Undo clean up" pictures of a card, from its gallery folders in both libraries. */
async function listCardCleanUpOriginalIds(id: string): Promise<Set<string>> {
  const kept = new Set<string>();
  for (const dir of cardGalleryDirs(id)) for (const imageId of await listCleanUpOriginalIds(dir)) kept.add(imageId);
  return kept;
}

/** The gallery folder that keeps this image's "Undo clean up" picture, in either library; null when none does. */
async function cleanUpOriginalHome(id: string, imageId: string) {
  for (const [index, dir] of cardGalleryDirs(id).entries()) {
    if (await readCleanUpOriginal(dir, imageId))
      return { dir, folder: `${GALLERY_IMAGE_FOLDERS[index]!.folder}/${id}` };
  }
  return null;
}

/** Drop an image's kept "Undo clean up" picture in both libraries' folders. */
async function removeCardCleanUpOriginal(id: string, imageId: string) {
  for (const dir of cardGalleryDirs(id)) await removeCleanUpOriginal(dir, imageId).catch(() => undefined);
}

/**
 * After a card delete: its gallery folders in both libraries (it may have been moved), each unless a picture in it is
 * still used elsewhere, and its uploaded-video folders. Every picture in the folder counts, not only the card's own
 * rows: another card or a chat can still point at a file here after this card dropped its row for it.
 */
async function removeCardGalleryFolders(db: FastifyInstance["db"], id: string) {
  if (isUnsafePathSegment(id)) return;
  for (const { root, folder } of GALLERY_IMAGE_FOLDERS) {
    const galleryDir = resolveInside(root, id);
    let files: string[];
    try {
      files = (await readdir(galleryDir, { withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name);
    } catch {
      continue;
    }
    // Older rows may hold Windows separators, and the character and global tables match the path exactly.
    const used = await Promise.all(
      files.map(async (file) => {
        const path = `${folder}/${id}/${file}`;
        return (
          (await galleryFileHasReferences(db, path)) || (await galleryFileHasReferences(db, path.replace(/\//g, "\\")))
        );
      }),
    );
    if (!used.some(Boolean)) rmSync(galleryDir, { recursive: true, force: true });
  }
  for (const videoRoot of Object.values(GALLERY_VIDEO_ROOTS)) {
    const videoDir = resolveInside(videoRoot, id);
    if (existsSync(videoDir)) rmSync(videoDir, { recursive: true, force: true });
  }
}

async function listCleanUpOriginalIds(galleryDir: string): Promise<Set<string>> {
  try {
    const entries = await readdir(cleanUpOriginalsDir(galleryDir));
    const ids = entries.filter((entry) => entry.endsWith(".json")).map((entry) => entry.slice(0, -".json".length));
    // Same check the restore uses, so the list only offers what can really be put back.
    const usable = await Promise.all(ids.map(async (id) => ((await readCleanUpOriginal(galleryDir, id)) ? id : null)));
    return new Set(usable.filter((id): id is string => id !== null));
  } catch {
    return new Set();
  }
}

/** Keep a copy of the image's current picture as its original, unless one is kept already. */
async function keepCleanUpOriginal(
  galleryDir: string,
  image: { id: string; filePath: string; width?: number | null; height?: number | null },
) {
  if (isUnsafePathSegment(image.id) || (await readCleanUpOriginal(galleryDir, image.id))) return;
  const stored = resolveStoredGalleryFile(image.filePath);
  if (!stored || !existsSync(stored.absolutePath)) return;
  const dir = cleanUpOriginalsDir(galleryDir);
  await mkdir(dir, { recursive: true });
  const filename = `${image.id}${extname(stored.filename).toLowerCase()}`;
  await copyFile(stored.absolutePath, resolveInside(dir, filename));
  const record: CleanUpOriginal = { filename, width: image.width ?? null, height: image.height ?? null };
  await writeFile(resolveInside(dir, `${image.id}.json`), JSON.stringify(record));
}

async function removeCleanUpOriginal(galleryDir: string, imageId: string) {
  if (isUnsafePathSegment(imageId)) return;
  const dir = cleanUpOriginalsDir(galleryDir);
  const original = await readCleanUpOriginal(galleryDir, imageId);
  // The record goes first: a stop in between leaves a stray picture, never a record without one.
  await unlink(resolveInside(dir, `${imageId}.json`)).catch(() => undefined);
  if (original) await unlink(resolveInside(dir, original.filename)).catch(() => undefined);
}

/**
 * "Undo clean up": put the kept original back as the image's picture. The row keeps its id, tag and
 * place; the cleaned picture goes once nothing else points at it.
 */
async function restoreCleanUpOriginal(input: {
  reply: FastifyReply;
  db: FastifyInstance["db"];
  dir: string;
  folder: string;
  /** The gallery folder that keeps the original (the card may have moved since it was kept). */
  originalDir: string;
  urlBase: string;
  image: { id: string; filePath: string };
  save: (patch: { filePath: string; width: number | null; height: number | null }) => Promise<unknown>;
}) {
  const original = await readCleanUpOriginal(input.originalDir, input.image.id);
  if (!original) return notFound(input.reply, "No earlier picture is kept for this image");
  const originalsDir = cleanUpOriginalsDir(input.originalDir);
  const filename = `${newId()}${extname(original.filename).toLowerCase()}`;
  const filePath = join(input.dir, filename);
  await copyFile(resolveInside(originalsDir, original.filename), filePath);
  if (!(await isValidUploadedGalleryImage(filePath, filename))) {
    return input.reply.status(400).send({ error: "The kept picture is not a valid image" });
  }
  const updated = await input.save({
    filePath: `${input.folder}/${filename}`,
    width: original.width,
    height: original.height,
  });
  await unlinkGalleryFileIfUnreferenced({ db: input.db, filePath: input.image.filePath });
  await removeCleanUpOriginal(input.originalDir, input.image.id);
  return { ...(updated as object), url: `${input.urlBase}/gallery/file/${encodeURIComponent(filename)}` };
}

/**
 * Swap a gallery image's picture for a new upload (the gallery's "Clean up" for stickers and emoji): the new
 * file is checked like any upload, the row keeps its id, tag and place, the first picture it ever had is kept
 * for "Undo clean up", and the old file goes once nothing else points at it.
 */
async function replaceGalleryImageFile(input: {
  req: FastifyRequest;
  reply: FastifyReply;
  db: FastifyInstance["db"];
  dir: string;
  /** Where the file is stored under the gallery folder, and the route its picture is served from. */
  folder: string;
  /** The gallery folder that keeps (or will keep) the first picture for "Undo clean up". */
  originalDir: string;
  urlBase: string;
  image: { id: string; filePath: string; width?: number | null; height?: number | null };
  save: (patch: { filePath: string; width: number | null; height: number | null }) => Promise<unknown>;
}) {
  const data = await input.req.file({ limits: { fileSize: CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES } });
  if (!data) return input.reply.status(400).send({ error: "No file uploaded" });
  const ext = extname(data.filename).toLowerCase();
  if (!ALLOWED_GALLERY_EXTS.has(ext)) return input.reply.status(400).send({ error: `Unsupported file type: ${ext}` });
  const filename = `${newId()}${ext}`;
  const filePath = join(input.dir, filename);
  await pipeline(data.file, createWriteStream(filePath));
  if (!(await isValidUploadedGalleryImage(filePath, filename))) {
    return input.reply.status(400).send({ error: "Unsupported or invalid image" });
  }
  await keepCleanUpOriginal(input.originalDir, input.image);
  const fields = data.fields as Record<string, { value?: string } | undefined>;
  const width = fields?.width?.value ? parseInt(fields.width.value, 10) : NaN;
  const height = fields?.height?.value ? parseInt(fields.height.value, 10) : NaN;
  const updated = await input.save({
    filePath: `${input.folder}/${filename}`,
    width: Number.isFinite(width) ? width : null,
    height: Number.isFinite(height) ? height : null,
  });
  await unlinkGalleryFileIfUnreferenced({ db: input.db, filePath: input.image.filePath });
  return { ...(updated as object), url: `${input.urlBase}/gallery/file/${encodeURIComponent(filename)}` };
}

async function copyGalleryImageToAvatar(
  entityKind: "character" | "persona",
  entityId: string,
  galleryFilePath: string,
  sourceImageId: string,
): Promise<string> {
  const galleryRoot = join(DATA_DIR, "gallery");
  const sourcePath = resolveInside(galleryRoot, galleryFilePath);
  const imageBuffer = await readFile(sourcePath);
  const imageInfo = isAllowedImageBuffer(imageBuffer, extname(sourcePath));
  if (!imageInfo) throw new Error("Unsupported or invalid gallery image");

  await mkdir(AVATAR_ROOT, { recursive: true });
  const filename = `${entityKind}-${entityId}.gallery64.${Buffer.from(sourceImageId).toString("base64url")}.${newId()}.${imageInfo.ext}`;
  const avatarFilePath = resolveInside(AVATAR_ROOT, filename);
  try {
    await writeFile(avatarFilePath, imageBuffer);
  } catch (error) {
    await removeUnattachedAvatarFile({ filePath: avatarFilePath });
    throw error;
  }
  return `/api/avatars/file/${filename}`;
}

// Read every sprite file in data/sprites/<id>/ for a PNG card as
// { filename, data }, or null past the portable card limits. Native exports
// stream sprites instead (spriteExportEntries).
async function readSpritesForId(
  id: string,
  enforcePortableLimits: true,
): Promise<Array<{ filename: string; data: string }> | null>;
async function readSpritesForId(
  id: string,
  enforcePortableLimits = false,
): Promise<Array<{ filename: string; data: string }> | null> {
  const dir = spriteDirectory(id);
  if (!existsSync(dir)) return [];
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }
  const sprites: Array<{ filename: string; data: string }> = [];
  const byteLengths: number[] = [];
  let totalBytes = 0;
  for (const entry of entries) {
    if (enforcePortableLimits) {
      try {
        const fileSize = (await stat(resolveInside(dir, entry))).size;
        if (fileSize > MAX_FILE_SIZES.SPRITE || totalBytes + fileSize > MAX_FILE_SIZES.CHARACTER_CARD) {
          return null;
        }
      } catch {
        continue;
      }
    }
    const dataUrl = (await readImageAsDataUrl(dir, entry))?.toString();
    if (dataUrl) {
      if (enforcePortableLimits) {
        if (sprites.length >= MAX_EMBEDDED_SPRITE_COUNT) return null;
        const byteLength = Buffer.byteLength(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
        if (!embeddedSpriteSizesAreWithinLimits([...byteLengths, byteLength])) return null;
        byteLengths.push(byteLength);
        totalBytes += byteLength;
      }
      sprites.push({ filename: entry, data: dataUrl });
    }
  }
  return sprites;
}

// Read each gallery image for an owner (metadata row + binary on disk) as it is
// written, so a large gallery is never held in memory at once (#7115).
async function* galleryExportEntries(
  db: DB,
  images: any[],
  characterSheetImageId: string | null,
): AsyncGenerator<Record<string, unknown>> {
  const sources = await loadEntityImageGenerationSources(db, images);
  for (const img of images) {
    const generation = parseChatImageGenerationRecord(await resolveEntityImageGeneration(db, img, sources));
    // img.filePath is stored relative to data/gallery/ — usually
    // "characters/<id>/<filename>", but GENERATED images keep their canonical
    // chat-scoped or "shared/<filename>" path. Resolve through the same helper
    // the serving route uses so those rows export their bytes too instead of
    // being silently dropped (which stranded card://self refs to them).
    const relPath: string = typeof img.filePath === "string" ? img.filePath : "";
    const storedFile = relPath ? resolveStoredGalleryFile(relPath) : null;
    if (!storedFile) continue;
    const dataUrl = await readImageAsDataUrl(storedFile.directory, storedFile.filename);
    if (!dataUrl) continue;
    yield {
      filename: storedFile.filename,
      data: dataUrl,
      prompt: img.prompt ?? "",
      ...(generation ? { generation } : {}),
      ...(img.variantGroupId
        ? { variantGroupId: img.variantGroupId, variantSelected: img.variantSelected ?? 0, createdAt: img.createdAt }
        : {}),
      provider: img.provider ?? "",
      model: img.model ?? "",
      width: img.width ?? null,
      height: img.height ?? null,
      // Gallery labels (custom emoji, sticker, background + place names) travel with the picture.
      ...(img.customKind ? { customKind: img.customKind, customName: img.customName ?? null } : {}),
      ...(img.description ? { description: img.description } : {}),
      ...(img.id === characterSheetImageId ? { isCharacterSheet: true } : {}),
    };
  }
}

// Read each sprite in data/sprites/<id>/ as it is written; import restores the
// same expression set under a new id.
async function* spriteExportEntries(id: string): AsyncGenerator<{ filename: string; data: DataUrl }> {
  if (!id) return;
  const dir = spriteDirectory(id);
  if (!existsSync(dir)) return;
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const data = await readImageAsDataUrl(dir, entry);
    if (data) yield { filename: entry, data };
  }
}

/** A native export whose avatar, sprites and gallery are streamed in at the slot. */
type NativeExport = { envelope: ExportEnvelope; slot: string; parts: JsonSlotPart[] };

function nativeExportImageParts(
  db: DB,
  avatarPath: string | null | undefined,
  ownerId: string,
  gallery: any[],
  characterSheetImageId: string | null,
): JsonSlotPart[] {
  return [
    { key: "avatar", value: () => readAvatarDataUrl(avatarPath) },
    { key: "sprites", items: spriteExportEntries(ownerId) },
    { key: "gallery", items: galleryExportEntries(db, gallery, characterSheetImageId) },
  ];
}

/** Stream a native export as JSON text: compact for single downloads, indented inside bulk ZIPs as before. */
function streamNativeExport({ envelope, slot, parts }: NativeExport, space = 0) {
  return streamJsonWithSlot(envelope, slot, parts, space);
}

function cardFieldAlternativesForExport(value: unknown) {
  try {
    return unassignCardFieldAlternatives(value);
  } catch (error) {
    // Malformed stored shapes fail closed; foreign assignment conflicts are already cleared above.
    if (error instanceof z.ZodError) return [];
    throw error;
  }
}

async function buildNativeCharacterExport(
  db: DB,
  char: { id: string; createdAt: string; updatedAt: string; comment?: string | null; avatarPath?: string | null },
  data: any,
  galleryStorage: { listByCharacterId: (id: string) => Promise<any[]> },
): Promise<NativeExport> {
  const extensions = parseCharacterDataRecord(data?.extensions);
  const characterSheetImageId =
    typeof extensions.characterSheetImageId === "string" ? extensions.characterSheetImageId : null;
  const portableExtensions: Record<string, unknown> = {
    ...extensions,
    cardFieldAlternatives: cardFieldAlternativesForExport(extensions.cardFieldAlternatives),
  };
  delete portableExtensions.characterSheetImageId;
  const portableData = { ...data, extensions: portableExtensions };
  const gallery = await galleryStorage.listByCharacterId(char.id);
  const slot = createJsonSlot();
  return {
    envelope: {
      type: "marinara_character",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        spec: "chara_card_v2",
        spec_version: "2.0",
        data: portableData,
        spriteCatalog: readOptionalSpriteCatalog(char.id),
        // avatar, sprites and gallery are streamed here, in that order.
        [slot]: 0,
        metadata: {
          createdAt: char.createdAt,
          updatedAt: char.updatedAt,
          comment: char.comment ?? "",
        },
      },
    },
    slot,
    parts: nativeExportImageParts(db, char.avatarPath, char.id, gallery, characterSheetImageId),
  };
}

/**
 * `keepOnboarding` is for the Compatible PNG route only. The PNG is the file
 * authors hand around, so a Marinara user importing it should still get the
 * card's onboarding; other front-ends ignore the unknown extension key. The
 * Compatible JSON export deliberately omits it, so that stays a clean V2 card.
 */
/** Crops a PNG to a saved source-rectangle avatar crop (normalized 0–1 coordinates); anything else is unchanged. */
export async function applyAvatarCropForExport(png: Buffer, rawCrop: unknown): Promise<Buffer> {
  const crop = normalizeAvatarCrop(rawCrop);
  if (!crop || !("srcWidth" in crop)) return png;
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(png).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (!width || !height) return png;
    const left = Math.max(0, Math.min(width - 1, Math.round(crop.srcX * width)));
    const top = Math.max(0, Math.min(height - 1, Math.round(crop.srcY * height)));
    const cropWidth = Math.max(1, Math.min(width - left, Math.round(crop.srcWidth * width)));
    const cropHeight = Math.max(1, Math.min(height - top, Math.round(crop.srcHeight * height)));
    if (left === 0 && top === 0 && cropWidth === width && cropHeight === height) return png;
    return await sharp(png).extract({ left, top, width: cropWidth, height: cropHeight }).png().toBuffer();
  } catch (err) {
    logger.warn(err, "Could not apply the avatar crop to a card export; exporting the whole picture");
    return png;
  }
}

export function buildCompatibleCharacterExport(
  data: any,
  sprites: Array<{ filename: string; data: string }> = [],
  { keepOnboarding = false, spriteCatalog }: { keepOnboarding?: boolean; spriteCatalog?: unknown } = {},
) {
  // Compatible cards carry no gallery, so baked greeting images go back to their web links. A blank greeting would
  // be a blank swipe in other apps (QC panel 3, p3-13).
  data = data ? withoutBlankGreetings(restoreBakedGreetingImages(data)) : data;
  const extensions = { ...parseCharacterDataRecord(data?.extensions) };
  extensions.cardFieldAlternatives = cardFieldAlternativesForExport(extensions.cardFieldAlternatives);
  delete extensions.bakedGreetingImages;
  const description = [typeof data?.description === "string" ? data.description : ""];
  for (const [key, label] of [
    ["backstory", "Backstory"],
    ["appearance", "Appearance"],
  ] as const) {
    const value = extensions[key];
    if (typeof value !== "string" || !value.trim()) continue;
    description.push(`${label}:\n${value}`);
    // V2 readers use description; omit the moved extension to avoid duplicate
    // prompt fields when this compatible card is imported back into Marinara.
    delete extensions[key];
  }
  delete extensions.characterSheetImageId;
  if (!keepOnboarding) delete extensions.onboarding;
  extensions.useCharacterSheetAsReference = false;
  // This library's own bookkeeping stays home (Nov 30 panel p3-03): how and from where the card was imported
  // (with a local lorebook id), the tags the import added ("Imported", "ST") and the version-history switch.
  // Native exports keep them.
  const exportTags =
    extensions.importMetadata && Array.isArray(data?.tags)
      ? withoutImportTags(
          data.tags,
          typeof extensions.botBrowserSource === "string" ? extensions.botBrowserSource : null,
        )
      : undefined;
  delete extensions.importMetadata;
  delete extensions.versioningEnabled;
  // Marinara's short summary is not a Chara Card V2 field: it travels under extensions.marinara, and an import
  // puts it back. The export marker tells Marinara a card file is its own export (no "Imported" / "ST" tags).
  const { summary, ...specData } = (data ?? {}) as Record<string, unknown>;
  // The import names an embedded book "<Character> — <Book>" in the Library; the card gets the book's own name back.
  const book = specData.character_book;
  if (book && typeof book === "object" && typeof (book as { name?: unknown }).name === "string") {
    const prefix = typeof specData.name === "string" ? `${specData.name} — ` : "";
    const bookName = (book as { name: string }).name;
    if (prefix.length > 3 && bookName.startsWith(prefix) && bookName.length > prefix.length) {
      specData.character_book = { ...(book as Record<string, unknown>), name: bookName.slice(prefix.length) };
    }
  }
  // Sprites travel only when this export adds them: a copy left in the stored card (an older import) stays home.
  const {
    sprites: _storedSprites,
    spriteCatalog: _storedCatalog,
    ...storedMarinara
  } = parseCharacterDataRecord(extensions.marinara);
  extensions.marinara = {
    ...storedMarinara,
    exportedBy: MARINARA_EXPORT_MARKER,
    ...(typeof summary === "string" && summary.trim() ? { summary } : {}),
    ...(sprites.length > 0 || spriteCatalog !== undefined
      ? { sprites, ...(spriteCatalog !== undefined ? { spriteCatalog } : {}) }
      : {}),
  };
  return {
    spec: "chara_card_v2",
    spec_version: "2.0",
    data: {
      ...specData,
      ...(exportTags ? { tags: exportTags } : {}),
      description: description.filter(Boolean).join("\n\n"),
      extensions,
    },
  };
}

async function buildNativePersonaExport(
  db: DB,
  persona: Record<string, unknown>,
  galleryStorage: { listByPersonaId: (id: string) => Promise<any[]> },
): Promise<NativeExport> {
  const {
    id: _id,
    createdAt,
    updatedAt,
    avatarPath,
    isActive: _isActive,
    characterSheetImageId: rawCharacterSheetImageId,
    ...personaData
  } = persona;
  const personaId = typeof _id === "string" ? _id : "";
  const characterSheetImageId = typeof rawCharacterSheetImageId === "string" ? rawCharacterSheetImageId : null;
  const gallery = personaId ? await galleryStorage.listByPersonaId(personaId) : [];
  const slot = createJsonSlot();
  return {
    envelope: {
      type: "marinara_persona",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        ...personaData,
        spriteCatalog: personaId ? readOptionalSpriteCatalog(personaId) : undefined,
        // avatar, sprites and gallery are streamed here, in that order.
        [slot]: 0,
        metadata: {
          createdAt,
          updatedAt,
        },
      },
    },
    slot,
    parts: nativeExportImageParts(
      db,
      typeof avatarPath === "string" ? avatarPath : null,
      personaId,
      gallery,
      characterSheetImageId,
    ),
  };
}

function buildCompatiblePersonaExport(persona: Record<string, unknown>) {
  const {
    id: _id,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    avatarPath: _avatarPath,
    isActive: _isActive,
    characterSheetImageId: _characterSheetImageId,
    useCharacterSheetAsReference: _useCharacterSheetAsReference,
    ...personaData
  } = persona;
  return {
    ...personaData,
    extensions: {
      marinara: {
        exportedAt: new Date().toISOString(),
        source: "Marinara Engine compatibility export",
      },
    },
  };
}

function canonicalizePersonaForExport(stored: PersonaCardRow): {
  row: Record<string, unknown>;
  usesFallbackName: boolean;
} {
  // Exports keep the flat persona file shape; build it from the card.
  const flat = flatPersonaRow(stored);
  const persona = flat as unknown as Record<string, unknown>;
  const projected = projectPersona(flat);
  const {
    id: _id,
    avatarPath: _avatarPath,
    isActive: _isActive,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...projectedFields
  } = projected;
  const validationFields: Record<string, unknown> = {
    ...projectedFields,
    cardFieldAlternatives: unassignCardFieldAlternatives(projectedFields.cardFieldAlternatives),
  };
  const usesFallbackName = typeof validationFields.name !== "string" || !validationFields.name.trim();

  if (usesFallbackName) validationFields.name = "Unnamed Persona";
  const topLevelPaintFields = ["nameColor", "dialogueColor", "boxColor"] as const;
  for (const field of topLevelPaintFields) {
    if (
      typeof validationFields[field] === "string" &&
      !personaLocalPaintSchema.safeParse(validationFields[field]).success
    ) {
      delete validationFields[field];
    }
  }
  const trackerCardColors = validationFields.trackerCardColors;
  if (trackerCardColors && typeof trackerCardColors === "object" && !Array.isArray(trackerCardColors)) {
    const repairedTrackerCardColors = { ...(trackerCardColors as Record<string, unknown>) };
    let removedTrackerPaint = false;
    for (const field of topLevelPaintFields) {
      if (
        typeof repairedTrackerCardColors[field] === "string" &&
        !personaLocalPaintSchema.safeParse(repairedTrackerCardColors[field]).success
      ) {
        delete repairedTrackerCardColors[field];
        removedTrackerPaint = true;
      }
    }
    if (removedTrackerPaint) validationFields.trackerCardColors = repairedTrackerCardColors;
  }

  const parsed = personaCreateInputSchema.safeParse(validationFields);
  if (!parsed.success) throw new Error("Persona export invariant failed after salvage");

  const { name, description, extra } = encodePersonaCreate(parsed.data);
  const row: Record<string, unknown> = { ...persona, ...extra, name, description };
  // Export the public boolean contract rather than the storage-only text flag
  // so compatible and native Persona payloads can be imported unchanged.
  row.cardFieldAlternatives = parsed.data.cardFieldAlternatives ?? [];
  row.versioningEnabled = parsed.data.versioningEnabled ?? true;
  // Same text-column-to-boolean conversion for the image-appearance toggle
  // (#7053): `row` is spread from the raw row above, so without this the export
  // carries "false" and the re-import fails schema validation.
  row.imageAppearanceEnabled = parsed.data.imageAppearanceEnabled ?? false;
  // The wardrobe as an object, not the storage column's JSON string (#10239); the callers embed its pictures.
  row.wardrobe = parsed.data.wardrobe ?? { items: [] };
  // Never restore raw rejected top-level paint over the repaired export copy.
  for (const field of topLevelPaintFields) if (!Object.hasOwn(parsed.data, field)) delete row[field];
  return { row, usesFallbackName };
}

/** The card paint keys checked like a persona's: one solid colour or one local gradient, never `url(…)` and the like. */
const CARD_PAINT_KEYS = ["nameColor", "dialogueColor", "boxColor"] as const;

function decodedJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return Symbol.for("invalid-json");
  }
}

/**
 * Why a card may not store this extensions patch, or null when it may. Only values the patch changes are checked, so a
 * card whose stored value predates the check can still be saved whole; `null` and `""` clear. Applies to both
 * libraries: persona colours were always checked, character colours now are too.
 */
export function refusedCardExtensionWrite(currentValue: unknown, patchValue: unknown): string | null {
  const patch = parseCharacterDataRecord(patchValue);
  const current = parseCharacterDataRecord(currentValue);
  const changed = (key: string) =>
    Object.hasOwn(patch, key) &&
    patch[key] !== null &&
    patch[key] !== "" &&
    JSON.stringify(patch[key]) !== JSON.stringify(current[key]);
  for (const key of CARD_PAINT_KEYS) {
    if (changed(key) && !personaLocalPaintSchema.safeParse(patch[key]).success) {
      return `${key} must be a solid color or one local gradient`;
    }
  }
  if (
    changed("trackerCardColors") &&
    !trackerCardColorConfigSchema.safeParse(legacyPersonaValue("trackerCardColors", patch.trackerCardColors)).success
  ) {
    return "trackerCardColors contains invalid values";
  }
  if (changed("avatarCrop") && !avatarCropSchema.safeParse(decodedJson(patch.avatarCrop)).success) {
    return "avatarCrop is not a valid crop";
  }
  // On a create too, as `POST /personas` checked them (#10321).
  for (const [key, schema] of PERSONA_TYPED_CARD_EXTENSIONS) {
    const parsed = changed(key) ? schema.safeParse(legacyPersonaValue(key, patch[key])) : null;
    if (parsed && !parsed.success) return issueMessage(key, parsed.error);
  }
  // Checked as the persona route checks them (#10015 D4d-2a): the persona editor saves through this route too. Only
  // on a save to an existing card, so a create or import keeps taking the stats an older card carries.
  if (currentValue === undefined) return null;
  const personaStats = changed("personaStats") ? cardPersonaStatsSchema.safeParse(patch.personaStats) : null;
  if (personaStats && !personaStats.success) return issueMessage("personaStats", personaStats.error);
  const rpgStats = changed("rpgStats") ? rpgStatsSchema.safeParse(patch.rpgStats) : null;
  if (rpgStats && !rpgStats.success) return issueMessage("rpgStats", rpgStats.error);
  return null;
}

/** "rpgStats.hp.value: Value cannot exceed maximum": the first issue, with its path. */
function issueMessage(key: string, error: { issues: Array<{ path: PropertyKey[]; message: string }> }) {
  const issue = error.issues[0];
  return issue ? [[key, ...issue.path.map(String)].join("."), issue.message].join(": ") : `${key} is not valid`;
}

type TrackerCardColorsWrite = { paint: Record<string, unknown> } | { portrait: Record<string, unknown> };

/** A tracker-card colours request: exactly one of `paint` (the colours) or `portrait` (the framing). */
function parseTrackerCardColorsWrite(body: unknown): TrackerCardColorsWrite | { error: string; issues?: unknown } {
  const record = (body ?? {}) as { paint?: unknown; portrait?: unknown };
  const hasPaint = record.paint !== undefined,
    hasPortrait = record.portrait !== undefined;
  if (hasPaint === hasPortrait) return { error: "Provide exactly one tracker-card paint or portrait update" };
  if (hasPaint) {
    if (!record.paint || typeof record.paint !== "object" || Array.isArray(record.paint))
      return { error: "Tracker-card paint must be a JSON object" };
    const parsed = trackerCardColorConfigSchema.safeParse(record.paint);
    if (!parsed.success) return { error: "Tracker-card paint contains invalid values", issues: parsed.error.issues };
    return { paint: parsed.data as Record<string, unknown> };
  }
  if (!record.portrait || typeof record.portrait !== "object" || Array.isArray(record.portrait))
    return { error: "Tracker-card portrait values must be finite numbers" };
  const parsed = trackerCardColorConfigSchema.safeParse(record.portrait);
  if (
    !parsed.success ||
    parsed.data.portraitFocusX === undefined ||
    parsed.data.portraitFocusY === undefined ||
    parsed.data.portraitZoom === undefined
  ) {
    return {
      error: "Tracker-card portrait contains invalid values",
      ...(parsed.success ? {} : { issues: parsed.error.issues }),
    };
  }
  return {
    portrait: {
      portraitFocusX: parsed.data.portraitFocusX,
      portraitFocusY: parsed.data.portraitFocusY,
      portraitZoom: parsed.data.portraitZoom,
    },
  };
}

/** The stored tracker-card colours after a paint or portrait write (either stored shape in). */
function applyTrackerCardColorsWrite(currentValue: unknown, write: TrackerCardColorsWrite) {
  return "paint" in write
    ? applyPersonaTrackerCardPaint(currentValue, write.paint)
    : normalizeTrackerCardColorConfig({ ...parseCharacterDataRecord(currentValue), ...write.portrait });
}

export async function validateCharacterGalleryReferences<T extends Record<string, unknown>>(
  characterId: string,
  characterDataUpdate: T,
  getGalleryImage: (imageId: string) => Promise<{ characterId: string } | null>,
): Promise<T> {
  const extensions = parseCharacterDataRecord(characterDataUpdate.extensions);
  if (!Object.hasOwn(extensions, "characterSheetImageId")) return characterDataUpdate;

  const selectedImageId =
    typeof extensions.characterSheetImageId === "string" ? extensions.characterSheetImageId : null;
  const selectedImage = selectedImageId ? await getGalleryImage(selectedImageId) : null;
  if (selectedImage?.characterId === characterId) return characterDataUpdate;

  return {
    ...characterDataUpdate,
    extensions: {
      ...extensions,
      characterSheetImageId: null,
      useCharacterSheetAsReference: false,
    },
  };
}

/** One door onto the card media routes: the card door (`/:id/...`) or the persona door (`/personas/:id/...`). */
type CardDoor = {
  prefix: "" | "/personas";
  /** "persona" on the persona door: a card in another library is "not found" there (today's getPersona guard). */
  library?: "persona";
  /** What the door passed where the twins differ only by "character" vs "persona". */
  kind: "character" | "persona";
  notFound: "Character not found" | "Persona not found";
  /** `/api/characters/${id}` or `/api/characters/personas/${id}`: the URL base inside answers. */
  urlBase: (id: string) => string;
};

export async function charactersRoutes(app: FastifyInstance) {
  await entityImageEditRoutes(app);
  const storage = createCharactersStorage(app.db);
  const catalog = createCharacterCatalog(app.db);
  const characterGallery = createCharacterGalleryStorage(app.db);
  const personaGallery = createPersonaGalleryStorage(app.db);

  /**
   * Where a replace or restore writes: the card's gallery folder in the library it is filed in now (the route's
   * library if the row is gone), and the folder that keeps the image's "Undo clean up" original, in either library.
   */
  async function cardGalleryWrite(id: string, imageId: string, routeLibrary: CardLibrary) {
    const target = await ensureCardGalleryDir(id, (await storage.getById(id))?.library ?? routeLibrary);
    return { ...target, originalDir: (await cleanUpOriginalHome(id, imageId))?.dir ?? target.dir };
  }
  const lorebooksStorage = createLorebooksStorage(app.db);
  const connections = createConnectionsStorage(app.db);
  const promptOverridesStorage = createPromptOverridesStorage(app.db);

  /**
   * The uploaded-video folder of a card, from the library it is filed in now, so the character and persona
   * video routes find a card's clips after a Move. Null when no card has that id.
   */
  async function cardVideoRoot(id: string) {
    const card = await storage.getById(id);
    return card ? galleryVideoRoot(card.library) : null;
  }

  /**
   * Read a card's per-library folder without the lock, and on a miss once more under it: a read that landed
   * while a Move renamed the folder waits for the move and reads the new place, while reads never wait behind
   * an upload in the common case.
   */
  async function readOrWaitForMove<T>(id: string, read: () => Promise<T | null>): Promise<T | null> {
    return (await read()) ?? withCardLock(id, read);
  }

  /** The card's uploaded gallery videos, from the library it is filed in now. */
  async function uploadedVideoClipsOf(id: string, entityKind: "character" | "persona") {
    const clips = await readOrWaitForMove(id, async () => {
      const videoRoot = await cardVideoRoot(id);
      const found = videoRoot ? await listGalleryVideoClips(videoRoot, id, entityKind) : [];
      return found.length > 0 ? found : null;
    });
    return clips ?? [];
  }

  /** Open one uploaded gallery video of the card, validated; null when there is none. */
  function openUploadedVideo(id: string, filename: string) {
    return readOrWaitForMove(id, async () => {
      const videoRoot = await cardVideoRoot(id);
      if (!videoRoot) return null;
      const filePath = resolveInside(ensureGalleryVideoDir(videoRoot, id), filename);
      if (!existsSync(filePath)) return null;
      return validateVideoAssetFile(filePath, filename);
    });
  }

  /** Save one uploaded gallery video and its manifest entry. Call under `withCardLock(id)`. */
  async function writeUploadedGalleryVideo(
    id: string,
    data: NonNullable<Awaited<ReturnType<FastifyRequest["file"]>>>,
  ): Promise<GalleryVideoEntry | "missing" | "too-large"> {
    const videoRoot = await cardVideoRoot(id);
    if (!videoRoot) {
      data.file.resume();
      return "missing";
    }
    const ext = extname(data.filename).toLowerCase();
    const videoId = newId();
    const filename = `${videoId}${ext}`;
    let filePath: string;
    try {
      const dir = ensureGalleryVideoDir(videoRoot, id);
      await mkdir(dir, { recursive: true });
      filePath = resolveInside(dir, filename);
    } catch (error) {
      data.file.resume();
      throw error;
    }
    await pipeline(data.file, createWriteStream(filePath));
    if (isMultipartFileTruncated(data)) {
      await unlink(filePath).catch(() => undefined);
      return "too-large";
    }

    const fields = data.fields as Record<string, unknown>;
    const timestamp = new Date().toISOString();
    const manifest = await readGalleryVideoManifest(videoRoot, id);
    const entry: GalleryVideoEntry = {
      id: videoId,
      filename,
      label: readMultipartStringField(fields, "label") || labelFromUploadedClipFilename(data.filename),
      prompt: readMultipartStringField(fields, "prompt") || "",
      provider: readMultipartStringField(fields, "provider") || "upload",
      model: readMultipartStringField(fields, "model") || "",
      aspectRatio: readMultipartStringField(fields, "aspectRatio") || "video",
      durationSeconds: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    await writeGalleryVideoManifest(videoRoot, id, {
      version: 1,
      videos: [entry, ...manifest.videos],
    });
    return entry;
  }

  // ── Characters ──

  /**
   * The card library a list route reads (#10015, D4a): `?library=persona` lists persona cards through the same
   * routes as characters. Missing means "character", so callers from before D4 see no change. Anything else is
   * refused, never silently read as the character library.
   */
  function readLibraryQuery(value: unknown, reply: FastifyReply): CardLibrary | null {
    if (value === undefined || value === "character") return "character";
    if (value === "persona") return "persona";
    void reply.code(400).send({ error: 'library must be "character" or "persona"' });
    return null;
  }

  app.get<{
    Querystring: {
      library?: string;
      includeBuiltIn?: string;
      limit?: string;
      offset?: string;
      search?: string;
      sort?: string;
      favoriteFilter?: string;
    };
  }>("/", async (req, reply) => {
    const library = readLibraryQuery(req.query.library, reply);
    if (!library) return reply;
    // #9114: every response is one bounded page. The unpaged branch returned the whole library as a single
    // JSON string, and a 21k-card library passed V8's string ceiling, so the request failed with an
    // invalid-length error before any bytes were written. Callers that want the library drain the pages.
    return storage.listPage({
      library,
      includeBuiltIn: req.query.includeBuiltIn === "true",
      ...parseLibraryPageQuery(req.query),
    });
  });

  app.get<{
    Querystring: {
      library?: string;
      includeBuiltIn?: string;
      limit?: string;
      offset?: string;
      search?: string;
      sort?: string;
      favoriteFilter?: string;
      tag?: string | string[];
      tagMode?: string;
      excludeTag?: string | string[];
      tagMatch?: string;
      untagged?: string;
      searchIn?: string;
      folder?: string;
      view?: string;
    };
  }>("/catalog", async (req, reply) => {
    const library = readLibraryQuery(req.query.library, reply);
    if (!library) return reply;
    const page = parseLibraryPageQuery(req.query);
    const list = (value: string | string[] | undefined) => (value === undefined ? [] : [value].flat());
    const folder = typeof req.query.folder === "string" ? req.query.folder : undefined;
    // The open folders of a nested tree (#10402) come as one comma-separated list of ids.
    if (folder?.includes(",") && folder.split(",").some((id) => !id || id === "none" || id === "any"))
      return reply.code(400).send({ error: 'folder must be "none", "any", or one or more comma-separated folder ids' });
    return catalog.list({
      library,
      view: req.query.view === "summary" ? "summary" : undefined,
      includeBuiltIn: req.query.includeBuiltIn === "true",
      limit: page.limit,
      offset: page.offset,
      search: page.search,
      sort: page.sort,
      favoriteFilter: page.favoriteFilter,
      tags: list(req.query.tag),
      tagMode: req.query.tagMode === "all" ? "all" : "any",
      excludeTags: list(req.query.excludeTag),
      tagMatch: req.query.tagMatch === "all" ? "all" : "any",
      untagged: req.query.untagged === "true",
      searchIn: req.query.searchIn === "names" || req.query.searchIn === "descriptions" ? req.query.searchIn : "all",
      folder,
    });
  });

  app.get<{ Querystring: { includeBuiltIn?: string; library?: string } }>("/catalog/tags", async (req, reply) => {
    const library = readLibraryQuery(req.query.library, reply);
    if (!library) return reply;
    return catalog.tags(req.query.includeBuiltIn === "true", library);
  });

  app.get<{ Querystring: { includeBuiltIn?: string } }>("/catalog/tag-counts", async (req) =>
    catalog.tagCounts(req.query.includeBuiltIn === "true"),
  );

  app.post<{ Body: { ids?: unknown } }>("/summaries", async (req) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((id): id is string => typeof id === "string") : [];
    return storage.listSummariesByIds(ids);
  });

  // ── Library maintenance: duplicate finder and bulk tag edits ──

  /** Read-only similarity suggestions; cards are never modified or deleted here. */
  app.get("/duplicates", async () => {
    const rows = (await storage.list()).filter((row) => row.id !== PROFESSOR_MARI_ID);
    const cards = rows.map((row) => ({ row, data: parseCharacterDataRecord(row.data) as Partial<CharacterData> }));
    const groups = findDuplicateCharacters(
      cards.map(({ row, data }) => ({
        id: row.id,
        name: typeof data.name === "string" ? data.name : "",
        description: typeof data.description === "string" ? data.description : "",
        personality: typeof data.personality === "string" ? data.personality : "",
      })),
    );
    const cardById = new Map(cards.map((card) => [card.row.id, card]));
    const preview = (value: unknown, length: number) =>
      typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, length) : "";
    return {
      scanned: cards.length,
      groups: groups.map((group) => ({
        ...group,
        characters: group.ids.flatMap((id) => {
          const card = cardById.get(id);
          if (!card) return [];
          const { row, data } = card;
          return [
            {
              id,
              name: typeof data.name === "string" ? data.name : "",
              comment: row.comment ?? "",
              avatarPath: row.avatarPath ?? null,
              creator: typeof data.creator === "string" ? data.creator : "",
              version: typeof data.character_version === "string" ? data.character_version : "",
              tags: Array.isArray(data.tags) ? data.tags.filter((tag): tag is string => typeof tag === "string") : [],
              description: preview(data.description, 280),
              personality: preview(data.personality, 160),
              descriptionLength: typeof data.description === "string" ? data.description.length : 0,
              createdAt: row.createdAt ?? null,
              updatedAt: row.updatedAt ?? null,
            },
          ];
        }),
      })),
    };
  });

  app.post("/bulk-tags", async (req, reply) => {
    const body = req.body as Record<string, unknown> | null;
    const rawIds = body && Array.isArray(body.ids) ? body.ids : [];
    const ids = [
      ...new Set(
        rawIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0).map((id) => id.trim()),
      ),
    ];
    if (ids.length === 0 || ids.length > 5000)
      return reply.status(400).send({ error: "Select between 1 and 5,000 characters" });
    if (ids.some((id) => id.length > 256)) return reply.status(400).send({ error: "Character ID is too long" });
    const edit = normalizeCharacterTagEdit({
      add: Array.isArray(body?.add) ? body.add.filter((tag): tag is string => typeof tag === "string") : [],
      remove: Array.isArray(body?.remove) ? body.remove.filter((tag): tag is string => typeof tag === "string") : [],
      rename: Array.isArray(body?.rename)
        ? body.rename.filter(
            (item): item is { from: string; to: string } =>
              !!item &&
              typeof item === "object" &&
              typeof (item as Record<string, unknown>).from === "string" &&
              typeof (item as Record<string, unknown>).to === "string",
          )
        : [],
    });
    if (isEmptyCharacterTagEdit(edit)) return reply.status(400).send({ error: "Provide at least one tag change" });
    const result = { updatedIds: [] as string[], unchangedIds: [] as string[], failedIds: [] as string[] };
    for (const id of ids) {
      if (id === PROFESSOR_MARI_ID) {
        result.failedIds.push(id);
        continue;
      }
      try {
        const outcome = await withCharacterUpdateQueue(id, () =>
          app.db.transaction(async () => {
            const current = await storage.getById(id);
            if (!current) return "missing" as const;
            const data = parseCharacterDataRecord(current.data) as Partial<CharacterData>;
            const tags = Array.isArray(data.tags)
              ? data.tags.filter((tag): tag is string => typeof tag === "string")
              : [];
            const nextTags = applyCharacterTagEdit(tags, edit);
            if (tags.length === nextTags.length && tags.every((tag, index) => tag === nextTags[index]))
              return "unchanged" as const;
            return (await storage.update(id, { tags: nextTags })) ? ("updated" as const) : ("missing" as const);
          }),
        );
        if (outcome === "updated") result.updatedIds.push(id);
        else if (outcome === "unchanged") result.unchangedIds.push(id);
        else result.failedIds.push(id);
      } catch (error) {
        req.log.error(error, "Failed to edit tags for character %s", id);
        result.failedIds.push(id);
      }
    }
    return result;
  });

  // The editor wands (card fields, wardrobe items #10461) use the summary connection policy, without saving the
  // generated draft. A closed request aborts the model call; the client words the output-limit error itself.
  const runEditorGeneration = async (
    kind: "character" | "persona",
    id: string,
    reply: FastifyReply,
    label: string,
    run: (
      connection: Extract<Awaited<ReturnType<typeof resolveChatSummaryConnection>>, { ok: true }>,
      signal: AbortSignal,
    ) => Promise<unknown>,
  ) => {
    const controller = new AbortController();
    const onClose = () => {
      if (!reply.raw.writableFinished) controller.abort(new Error(`${label} cancelled`));
    };
    reply.raw.once("close", onClose);
    if (reply.raw.destroyed) onClose();
    try {
      controller.signal.throwIfAborted();
      const entity = kind === "persona" ? await storage.getPersona(id) : await storage.getById(id);
      controller.signal.throwIfAborted();
      if (!entity) return notFound(reply, kind === "persona" ? "Persona not found" : "Character not found");
      const defaultConnection = await connections.getDefault();
      const connection = await resolveChatSummaryConnection({
        chatMetadata: {},
        defaultConnectionId: defaultConnection?.id,
        connections,
        resolveBaseUrl,
        errors: CARD_FIELD_CONNECTION_ERRORS,
      });
      controller.signal.throwIfAborted();
      if (!connection.ok) return reply.status(400).send({ error: connection.error });
      const body = await run(connection, controller.signal);
      controller.signal.throwIfAborted();
      return reply.send(body);
    } catch (error) {
      if (controller.signal.aborted || reply.raw.destroyed) return;
      logger.error(error, `${label} failed`);
      const code = (error as { code?: unknown } | null)?.code;
      return reply.status(502).send({
        error: error instanceof Error ? error.message : `${label} failed`,
        ...(code === CARD_FIELD_OUTPUT_LIMIT ? { code } : {}),
      });
    } finally {
      reply.raw.off("close", onClose);
    }
  };

  for (const kind of ["character", "persona"] as const) {
    const prefix = kind === "persona" ? "/personas/:id" : "/:id";
    app.post<{ Params: { id: string }; Body: unknown }>(`${prefix}/card-field/generate`, async (req, reply) => {
      const parsed = cardFieldGenerationSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: "Invalid card field generation request", issues: parsed.error.issues });
      }
      return runEditorGeneration(kind, req.params.id, reply, "Card field generation", async (connection, signal) => ({
        text: await generateCardField({ kind, entityId: req.params.id, ...parsed.data, connection, signal }),
      }));
    });
    app.post<{ Params: { id: string }; Body: unknown }>(`${prefix}/wardrobe-item/generate`, async (req, reply) => {
      const parsed = wardrobeItemGenerationSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply
          .status(400)
          .send({ error: "Invalid wardrobe item generation request", issues: parsed.error.issues });
      }
      return runEditorGeneration(kind, req.params.id, reply, "Wardrobe item generation", (connection, signal) =>
        generateWardrobeItem({ kind, entityId: req.params.id, request: parsed.data, connection, signal }),
      );
    });
  }

  app.post<{
    Params: { id: string };
    Body: {
      debugMode?: boolean;
      draft?: {
        name?: string;
        description?: string;
        personality?: string;
        scenario?: string;
        backstory?: string;
      };
    };
  }>("/:id/summary/generate", async (req, reply) => {
    const character = await storage.getById(req.params.id);
    if (!character) return notFound(reply, "Character not found");

    const data = parseCharacterDataRecord(character.data) as Partial<CharacterData>;
    const draft = req.body?.draft;
    if (typeof draft?.name === "string") data.name = draft.name;
    if (typeof draft?.description === "string") data.description = draft.description;
    if (typeof draft?.personality === "string") data.personality = draft.personality;
    if (typeof draft?.scenario === "string") data.scenario = draft.scenario;
    const backstory = typeof draft?.backstory === "string" ? draft.backstory : data.extensions?.backstory;
    const defaultConnection = await connections.getDefault();
    const resolved = await resolveChatSummaryConnection({
      chatMetadata: {},
      defaultConnectionId: defaultConnection?.id,
      connections,
      resolveBaseUrl,
      errors: CARD_FIELD_CONNECTION_ERRORS,
    });
    if (!resolved.ok) return reply.status(400).send({ error: resolved.error });

    const prompt = [
      "Write a concise metadata summary for this character card.",
      "Use one sentence or two short sentences, maximum 500 characters.",
      "Write in third person and describe the character's identity, role, personality, or central premise.",
      "Use only facts present in the card. Do not write instructions, dialogue, markdown, labels, or commentary.",
      "Return the summary text only.",
      "",
      `Name: ${typeof data.name === "string" ? data.name : ""}`,
      `Description: ${typeof data.description === "string" ? data.description : ""}`,
      `Personality: ${typeof data.personality === "string" ? data.personality : ""}`,
      `Backstory: ${typeof backstory === "string" ? backstory : ""}`,
      `Scenario: ${typeof data.scenario === "string" ? data.scenario : ""}`,
    ].join("\n");

    logDebugOverride(
      req.body?.debugMode === true || isDebugAgentsEnabled(),
      "[debug/characters/%s-summary] prompt:\n%s",
      req.params.id,
      prompt,
    );
    try {
      const result = await resolved.provider.chatComplete(
        [
          { role: "system", content: prompt },
          { role: "user", content: "Create the card summary." },
        ],
        {
          model: resolved.model,
          maxTokens: Math.min(resolved.provider.maxTokensOverrideValue ?? 256, 256),
          temperature: 0.35,
          enabledParameters: resolveChatSummaryTemperatureOptions(resolved).enabledParameters,
        },
      );
      const summary = (result.content ?? "")
        .replace(/^```(?:text)?/i, "")
        .replace(/```$/i, "")
        .trim()
        .slice(0, 500)
        .trim();
      if (!summary) return reply.status(502).send({ error: "Summary generation returned no text" });
      return reply.send({ summary });
    } catch (error) {
      logger.error(error, "Character summary generation failed");
      return reply
        .status(502)
        .send({ error: error instanceof Error ? error.message : "Character summary generation failed" });
    }
  });

  /** Generates an editable Conversation profile field from character-card data. */
  app.post<{
    Params: { id: string };
    Body: {
      target?: "aboutMe" | "behavior";
      debugMode?: boolean;
      draft?: {
        name?: string;
        description?: string;
        personality?: string;
        scenario?: string;
        backstory?: string;
        appearance?: string;
      };
    };
  }>("/:id/convo-profile/generate", async (req, reply) => {
    const character = await storage.getById(req.params.id);
    if (!character) return notFound(reply, "Character not found");
    if (req.body?.target !== "aboutMe" && req.body?.target !== "behavior") {
      return reply.status(400).send({ error: "Invalid Conversation profile target" });
    }

    const data = parseCharacterDataRecord(character.data) as Partial<CharacterData>;
    const draft = req.body.draft;
    const cardValue = (key: "name" | "description" | "personality" | "scenario") =>
      typeof draft?.[key] === "string" ? draft[key] : typeof data[key] === "string" ? data[key] : "";
    const extensions = parseCharacterDataRecord(data.extensions);
    const backstory = typeof draft?.backstory === "string" ? draft.backstory : extensions.backstory;
    const appearance = typeof draft?.appearance === "string" ? draft.appearance : extensions.appearance;
    const target = req.body.target;
    const prompt = [
      target === "aboutMe"
        ? "Write a short first-person About Me bio for this character's Conversation profile."
        : "Write a concise Conversation behavior directive for this character.",
      "Use only facts and traits present in the card.",
      target === "aboutMe"
        ? "Use the character's voice. Return the bio text only."
        : "Describe how the character should behave, speak, and respond in Conversation mode. Return the directive text only.",
      "Do not use labels, markdown, explanations, or invented facts.",
      "",
      `Name: ${cardValue("name")}`,
      `Description: ${cardValue("description")}`,
      `Personality: ${cardValue("personality")}`,
      `Scenario: ${cardValue("scenario")}`,
      `Backstory: ${typeof backstory === "string" ? backstory : ""}`,
      `Appearance: ${typeof appearance === "string" ? appearance : ""}`,
    ].join("\n");
    const defaultConnection = await connections.getDefault();
    const resolved = await resolveChatSummaryConnection({
      chatMetadata: {},
      defaultConnectionId: defaultConnection?.id,
      connections,
      resolveBaseUrl,
      errors: CARD_FIELD_CONNECTION_ERRORS,
    });
    if (!resolved.ok) return reply.status(400).send({ error: resolved.error });

    logDebugOverride(
      req.body?.debugMode === true || isDebugAgentsEnabled(),
      "[debug/characters/%s-convo-profile] prompt:\n%s",
      req.params.id,
      prompt,
    );
    try {
      const result = await resolved.provider.chatComplete(
        [
          { role: "system", content: prompt },
          { role: "user", content: "Write the profile text." },
        ],
        {
          model: resolved.model,
          maxTokens: Math.min(resolved.provider.maxTokensOverrideValue ?? 256, 256),
          temperature: 0.5,
          enabledParameters: resolveChatSummaryTemperatureOptions(resolved).enabledParameters,
        },
      );
      const text = (result.content ?? "")
        .replace(/^```(?:text)?/i, "")
        .replace(/```$/i, "")
        .trim()
        .slice(0, 1200)
        .trim();
      if (!text) return reply.status(502).send({ error: "Conversation profile generation returned no text" });
      return reply.send({ text });
    } catch (error) {
      logger.error(error, "Conversation profile generation failed");
      return reply
        .status(502)
        .send({ error: error instanceof Error ? error.message : "Conversation profile generation failed" });
    }
  });

  /**
   * What a package's image prompt writer needs to write for this connection as the Illustrator does: an Illustrator
   * prompt mode in full, `promptModeId` when it names one ("default" is Illustration), else the one selected as the
   * Illustrator's default (null while the Illustrator is not installed); and the native NovelAI captions the connection
   * takes (null for any other connection). The connection's own Image prompting instructions are on GET /api/connections.
   */
  app.get<{ Querystring: { connectionId?: string; promptModeId?: string } }>(
    "/avatar-generation/prompt-writer",
    async (req, reply) => {
      const conn = req.query.connectionId ? await connections.getById(req.query.connectionId) : null;
      if (!conn || conn.provider !== "image_generation") {
        return reply.status(404).send({ error: "Image generation connection not found" });
      }
      const limit = nativeCaptionLimit(conn);
      let illustratorPromptMode: { id: string; name: string; promptTemplate: string } | null = null;
      if (BUILT_IN_AGENTS.some((agent) => agent.id === "illustrator")) {
        const config = await createAgentsStorage(app.db).getByType("illustrator");
        const settings = resolveEffectiveAgentSettings({ agentType: "illustrator", settings: config?.settings ?? {} });
        const options = getAgentPromptTemplateOptions({
          promptTemplate: typeof config?.promptTemplate === "string" ? config.promptTemplate : "",
          fallbackPromptTemplate: getAgentFallbackPrompt("illustrator", settings),
          settings,
        });
        const wanted = req.query.promptModeId?.trim();
        const selectedId =
          wanted && options.some((entry) => entry.id === wanted)
            ? wanted
            : resolveDefaultAgentPromptTemplateId(settings);
        const option =
          options.find((entry) => entry.id === selectedId) ??
          options.find((entry) => entry.id === DEFAULT_AGENT_PROMPT_TEMPLATE_ID);
        if (option?.promptTemplate.trim()) {
          illustratorPromptMode = { id: option.id, name: option.name, promptTemplate: option.promptTemplate };
        }
      }
      return { illustratorPromptMode, characterPrompts: limit > 0 ? { limit } : null };
    },
  );

  app.post("/avatar-generation/preview", async (req, reply) => {
    const body = req.body as AvatarGenerationBody;
    const resolved = await resolveAvatarGenerationConnection(app, body);
    if ("error" in resolved) return reply.status(400).send({ error: resolved.error });

    const imageSettings = await loadImageGenerationUserSettings(app.db);
    const isCover = body.purpose === "cover";
    const purposeInfo = avatarGenerationPurposeInfo(body.purpose);
    const defaultSize = avatarGenerationDefaultSize(body.purpose, imageSettings);
    const dimensions = validateAvatarGenerationDimensions(
      body.width ?? defaultSize.width,
      body.height ?? defaultSize.height,
    );
    if ("error" in dimensions) return reply.status(400).send({ error: dimensions.error });
    const { width, height } = dimensions;
    const imageDefaults = resolveConnectionImageDefaults(resolved.conn);
    const avatarStyleProfile = resolveImageStyleProfileForService(
      findImageStyleProfile(
        imageSettings.styleProfiles,
        body.styleProfileId || imageDefaults?.styleProfileId || imageSettings.styleProfiles.defaultProfileId,
      ),
      imageDefaults?.service,
    );
    const referenceLimit = imageConnectionReferencePictureLimit(avatarImageService(resolved.conn));
    const compiled = compileImagePrompt({
      kind: purposeInfo.kind,
      prompt: await buildAvatarGenerationPrompt(
        promptOverridesStorage,
        {
          ...body,
          referenceRoles: sentAvatarReferenceRoles(
            body,
            referenceLimit,
            Array.isArray(body.referenceImages) ? body.referenceImages.length : undefined,
          ),
        },
        avatarStyleProfile,
        gallerySheetWantsTransparency(body.purpose, resolved.conn),
        gallerySheetUsesTransparencyTags(resolved.conn),
      ),
      userPositive: purposeInfo.kind === "avatar" ? body.appearance : undefined,
      negativePrompt: avatarGenerationNegativeTags(body, purposeInfo.kind),
      styleProfiles: imageSettings.styleProfiles,
      styleProfileId: body.styleProfileId,
      imageDefaults,
      hardNegative: purposeInfo.hardNegative,
      omitProfileSubjectTags: galleryPictureTemplateOwnsLayout(body.purpose) || body.purpose === "outfit",
    });
    const previewSize = resolveImagePromptReviewSize({
      connection: resolved.conn,
      prompt: compiled.prompt,
      width,
      height,
      imageDefaults,
    });

    return {
      items: [
        {
          id: avatarGenerationPromptId(body.name ?? (isCover ? "lorebook" : "character"), body.purpose),
          kind: purposeInfo.kind,
          title: `${purposeInfo.label}: ${body.name?.trim() || (isCover ? "Lorebook" : "Character")}`,
          prompt: compiled.prompt,
          negativePrompt: compiled.negativePrompt,
          width: previewSize.width,
          height: previewSize.height,
        },
      ],
    };
  });

  app.post("/avatar-generation", async (req, reply) => {
    const body = req.body as AvatarGenerationBody;
    const resolved = await resolveAvatarGenerationConnection(app, body);
    if ("error" in resolved) return reply.status(400).send({ error: resolved.error });

    const conn = resolved.conn;
    const imageSettings = await loadImageGenerationUserSettings(app.db);
    const isCover = body.purpose === "cover";
    const purposeInfo = avatarGenerationPurposeInfo(body.purpose);
    const defaultSize = avatarGenerationDefaultSize(body.purpose, imageSettings);
    const dimensions = validateAvatarGenerationDimensions(
      body.width ?? defaultSize.width,
      body.height ?? defaultSize.height,
    );
    if ("error" in dimensions) return reply.status(400).send({ error: dimensions.error });
    const { width, height } = dimensions;
    const rawPromptOverrides: unknown[] = Array.isArray(body.promptOverrides) ? body.promptOverrides : [];
    const promptOverrideById = new Map(
      rawPromptOverrides.flatMap((item) => {
        if (!item || typeof item !== "object") return [];
        const override = item as Record<string, unknown>;
        if (typeof override.id !== "string" || typeof override.prompt !== "string") return [];
        return [
          [
            override.id,
            {
              prompt: override.prompt.trim(),
              negativePrompt:
                typeof override.negativePrompt === "string" ? override.negativePrompt.trim() || undefined : undefined,
            },
          ] as const,
        ];
      }),
    );
    const promptOverride = promptOverrideById.get(
      avatarGenerationPromptId(body.name ?? (isCover ? "lorebook" : "character"), body.purpose),
    );
    const referenceImages = (body.referenceImages ?? [])
      .map((image) => image.trim())
      // A negative test walks the string; `^[A-Za-z0-9+/=\s]+$` recurses once per character in V8's regexp interpreter.
      .filter((image) => image.startsWith("data:image/") || (image.length > 0 && !/[^A-Za-z0-9+/=\s]/.test(image)))
      // Pictures past what the connection takes are not sent; the window shows them as "Not sent".
      .slice(0, imageConnectionReferencePictureLimit(avatarImageService(conn)));
    const referenceRoles = sentAvatarReferenceRoles(body, referenceImages.length, referenceImages.length);

    const imgModel = conn.model || "";
    const imgBaseUrl = conn.baseUrl || "https://image.pollinations.ai";
    const imgApiKey = conn.apiKey || "";
    const imgSource = conn.imageGenerationSource || imgModel;
    const imgServiceHint = conn.imageService || imgSource;
    const imageDefaults = resolveConnectionImageDefaults(conn);
    const avatarStyleProfile = resolveImageStyleProfileForService(
      findImageStyleProfile(
        imageSettings.styleProfiles,
        body.styleProfileId || imageDefaults?.styleProfileId || imageSettings.styleProfiles.defaultProfileId,
      ),
      imageDefaults?.service,
    );
    const imageFallback = await resolveImageConnectionFallback(connections, conn.id);
    const seeThrough = gallerySheetWantsTransparency(body.purpose, conn);
    const compiled = promptOverride
      ? {
          prompt: promptOverride.prompt,
          negativePrompt: promptOverride.negativePrompt || "",
        }
      : compileImagePrompt({
          kind: purposeInfo.kind,
          prompt: await buildAvatarGenerationPrompt(
            promptOverridesStorage,
            { ...body, referenceRoles },
            avatarStyleProfile,
            seeThrough,
            seeThrough && gallerySheetUsesTransparencyTags(conn),
          ),
          userPositive: purposeInfo.kind === "avatar" ? body.appearance : undefined,
          negativePrompt: avatarGenerationNegativeTags(body, purposeInfo.kind),
          styleProfiles: imageSettings.styleProfiles,
          styleProfileId: body.styleProfileId,
          imageDefaults,
          hardNegative: purposeInfo.hardNegative,
          omitProfileSubjectTags: galleryPictureTemplateOwnsLayout(body.purpose) || body.purpose === "outfit",
        });

    // Any connection keeps them: generateImage sends them natively where NovelAI takes them, else as prompt lines.
    const captionNames = (Array.isArray(body.characterPrompts) ? body.characterPrompts : []).map((entry) =>
      entry && typeof entry === "object" && typeof (entry as { name?: unknown }).name === "string"
        ? (entry as { name: string }).name.trim()
        : "",
    );
    const characterPrompts = sanitizeCharacterPrompts(
      body.characterPrompts,
      captionNames.filter(Boolean),
      nativeCaptionLimit(conn) || NOVELAI_V5_MAX_CHARACTER_PROMPTS,
    );

    const debugOverrideEnabled = body.debugMode === true || isDebugAgentsEnabled();
    logDebugOverride(
      debugOverrideEnabled,
      "[debug/characters/%s-generation] prompt:\n%s",
      body.purpose ?? "avatar",
      compiled.prompt,
    );
    if (characterPrompts.length) {
      logDebugOverride(
        debugOverrideEnabled,
        "[debug/characters/%s-generation] character prompts:\n%s",
        body.purpose ?? "avatar",
        JSON.stringify(characterPrompts, null, 2),
      );
    }
    if (compiled.negativePrompt) {
      logDebugOverride(
        debugOverrideEnabled,
        "[debug/characters/%s-generation] negative prompt:\n%s",
        body.purpose ?? "avatar",
        compiled.negativePrompt,
      );
    }

    // A tag model draws each sticker as its own picture, laid out on the sheet here, so the sheet has as many
    // stickers as asked and the gallery cuts them in order.
    const stickersDrawnEach = promptOverride
      ? null
      : await gallerySheetStickersDrawnEach(promptOverridesStorage, body, avatarStyleProfile, imageDefaults?.service);
    if (stickersDrawnEach) {
      try {
        const pictures: Buffer[] = [];
        let firstPrompt: { prompt: string; negativePrompt: string } | null = null;
        let lastResult: Awaited<ReturnType<typeof generateImage>> | null = null;
        for (const sticker of stickersDrawnEach) {
          const stickerPrompt = compileImagePrompt({
            kind: purposeInfo.kind,
            prompt: await buildAvatarGenerationPrompt(
              promptOverridesStorage,
              { ...body, stickers: [sticker], referenceRoles },
              avatarStyleProfile,
              seeThrough,
              seeThrough && gallerySheetUsesTransparencyTags(conn),
              true,
            ),
            styleProfiles: imageSettings.styleProfiles,
            styleProfileId: body.styleProfileId,
            imageDefaults,
            hardNegative: purposeInfo.hardNegative,
            omitProfileSubjectTags: galleryPictureTemplateOwnsLayout(body.purpose),
          });
          firstPrompt ??= stickerPrompt;
          logDebugOverride(
            debugOverrideEnabled,
            "[debug/characters/%s-generation] %s prompt:\n%s",
            body.purpose,
            sticker,
            stickerPrompt.prompt,
          );
          lastResult = await generateImage(imgModel, imgBaseUrl, imgApiKey, imgServiceHint, {
            prompt: stickerPrompt.prompt,
            negativePrompt: stickerPrompt.negativePrompt || undefined,
            model: imgModel || undefined,
            width: GALLERY_STICKER_PICTURE_SIZE,
            height: GALLERY_STICKER_PICTURE_SIZE,
            keepRequestedSize: true,
            referenceImage: referenceImages[0],
            referenceImages: referenceImages.length > 1 ? referenceImages : undefined,
            ...(body.preferReferenceOutfit === false ? { preferReferenceOutfit: false } : {}),
            imageEndpointId: conn.imageEndpointId || undefined,
            comfyWorkflow: conn.comfyuiWorkflow || undefined,
            imageDefaults,
            quality: resolveConnectionImageQuality(conn),
            ...(seeThrough ? { transparentBackground: true, preserveProviderOutput: true } : {}),
            debugMode: debugOverrideEnabled,
            fallback: imageFallback,
            onFallback: createReplyFallbackNotifier(reply),
          });
          pictures.push(Buffer.from(lastResult.base64, "base64"));
        }
        const { cols, rows } = gallerySheetGrid(pictures.length);
        const sheet = await composeGallerySheet(pictures, { cols, rows, width, height, seeThrough });
        return {
          image: `data:image/png;base64,${sheet.toString("base64")}`,
          prompt: firstPrompt?.prompt ?? "",
          generation: buildChatImageGenerationRecord({
            prompt: firstPrompt?.prompt ?? "",
            negativePrompt: firstPrompt?.negativePrompt,
            connectionId: lastResult?.effectiveConnection?.connectionId ?? conn.id,
          }),
          width,
          height,
          provider: lastResult?.effectiveConnection?.provider ?? conn.provider,
          model: lastResult?.effectiveConnection?.model || imgModel,
        };
      } catch (err) {
        logger.error(err, "%s generation failed", purposeInfo.label);
        return reply.status(500).send({
          error: err instanceof Error ? err.message : `${purposeInfo.label} generation failed`,
        });
      }
    }

    try {
      const result = await generateImage(imgModel, imgBaseUrl, imgApiKey, imgServiceHint, {
        prompt: compiled.prompt,
        negativePrompt: compiled.negativePrompt || undefined,
        model: imgModel || undefined,
        width,
        height,
        // The window states this canvas (Image settings' size for the purpose), so NovelAI's "Choose resolution
        // from character count" keeps it instead of swapping in a portrait or square size.
        keepRequestedSize: true,
        referenceImage: referenceImages[0],
        referenceImages: referenceImages.length > 1 ? referenceImages : undefined,
        ...(body.preferReferenceOutfit === false ? { preferReferenceOutfit: false } : {}),
        ...(characterPrompts.length ? { characterPrompts } : {}),
        imageEndpointId: conn.imageEndpointId || undefined,
        comfyWorkflow: conn.comfyuiWorkflow || undefined,
        imageDefaults,
        quality: resolveConnectionImageQuality(conn),
        // A see-through sheet keeps its alpha: no WebP re-encode, and the gallery skips keying a sheet already clear.
        ...(seeThrough ? { transparentBackground: true, preserveProviderOutput: true } : {}),
        ...(body.purpose === "background" ? { sceneBackground: true } : {}),
        animation:
          body.animation && typeof body.animation === "object" ? resolveOpenAIGifAnimation(body.animation) : undefined,
        debugMode: debugOverrideEnabled,
        fallback: imageFallback,
        onFallback: createReplyFallbackNotifier(reply),
      });
      return {
        image: `data:${result.mimeType};base64,${result.base64}`,
        prompt: result.effectivePrompt ?? compiled.prompt,
        generation: buildChatImageGenerationRecord({
          prompt: compiled.prompt,
          negativePrompt: compiled.negativePrompt,
          connectionId: result.effectiveConnection?.connectionId ?? conn.id,
          seed: result.seed,
          requestSize: result.requestSize ?? { width, height },
          ...(characterPrompts.length ? { characterPrompts } : {}),
        }),
        width: result.width,
        height: result.height,
        provider: result.effectiveConnection?.provider ?? conn.provider,
        model: result.effectiveConnection?.model || imgModel,
      };
    } catch (err) {
      if (err instanceof ImageAnimationUnsupportedError || err instanceof ImageFileOutputRequiredError) {
        return reply.status(400).send({ error: err.message, code: err.code });
      }
      logger.error(err, "%s generation failed", purposeInfo.label);
      return reply.status(500).send({
        error: err instanceof Error ? err.message : `${purposeInfo.label} generation failed`,
      });
    }
  });

  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const char = await storage.getById(req.params.id);
    if (!char) return notFound(reply, "Character not found");
    return char;
  });

  /**
   * Move a card to the other library (#10015, D4a). It keeps its id, history, gallery and chats; the
   * library lists it in the new place. Professor Mari stays a character.
   */
  app.post<{ Params: { id: string }; Body: { library?: unknown } }>("/:id/move", async (req, reply) => {
    const library = req.body?.library;
    if (library !== "character" && library !== "persona") {
      return reply.code(400).send({ error: 'library must be "character" or "persona"' });
    }
    if (req.params.id === PROFESSOR_MARI_ID) {
      return reply.code(400).send({ error: "Professor Mari stays in the character library." });
    }
    try {
      const moved = await withPersonaUpdateQueue(req.params.id, () =>
        storage.moveCardToLibrary(req.params.id, library),
      );
      if (!moved) return notFound(reply, "Card not found");
      return moved;
    } catch (error) {
      if (error instanceof CardFolderConflictError || error instanceof AvatarStorageError) {
        return reply.code(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });

  app.get<{ Params: { id: string } }>("/:id/versions", async (req, reply) => {
    const char = await storage.getById(req.params.id);
    if (!char) return notFound(reply, "Character not found");
    return storage.listVersions(req.params.id);
  });

  app.post<{ Params: { id: string; versionId: string } }>("/:id/versions/:versionId/restore", async (req, reply) => {
    // On the card's queue: a save that read the card before the restore can't write over it afterwards.
    let restored;
    try {
      restored = await withCardUpdateQueue(req.params.id, () =>
        storage.restoreVersion(req.params.id, req.params.versionId),
      );
    } catch (error) {
      if (error instanceof UnreadableCardVersionError) return reply.status(409).send({ error: error.message });
      throw error;
    }
    if (!restored) return notFound(reply, "Character version not found");
    return restored;
  });

  /**
   * Create a card in either library (#10015, one door). `library: "persona"` starts from every persona default and
   * runs the persona codec, as `POST /personas` does; colours are checked for both libraries.
   */
  app.post("/", async (req, reply) => {
    const input = createCharacterSchema.parse(req.body);
    const body = req.body as Record<string, unknown>;
    const library = body.library === undefined ? "character" : body.library;
    if (library !== "character" && library !== "persona") {
      return reply.code(400).send({ error: 'library must be "character" or "persona"' });
    }
    const refused = refusedCardExtensionWrite(undefined, input.data.extensions);
    if (refused) return reply.code(400).send({ error: refused });
    const avatarPath = typeof body.avatarPath === "string" ? body.avatarPath : undefined;
    const comment = typeof body.comment === "string" ? body.comment : undefined;
    const timestampOverrides = normalizeTimestampOverrides({ createdAt: body.createdAt, updatedAt: body.updatedAt });
    if (library === "persona") {
      // The sent card over the persona defaults, not the character defaults the create schema fills in.
      const created = await storage.createPersona(
        { data: withCanonicalCardExtensions(parseCharacterDataRecord(body.data), undefined), comment, avatarPath },
        { timestampOverrides },
      );
      return created
        ? storage.getById(created.id)
        : reply.code(500).send({ error: "Created card could not be loaded" });
    }
    return storage.create(withCanonicalCardExtensions(input.data, undefined), avatarPath, timestampOverrides, comment);
  });

  app.patch<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const body = req.body as Record<string, unknown>;
    const update = updateCharacterSchema.parse(req.body);
    const avatarPath = typeof body.avatarPath === "string" ? body.avatarPath : undefined;
    const comment = typeof body.comment === "string" ? body.comment : undefined;
    const versionSource = typeof body.versionSource === "string" ? body.versionSource : undefined;
    const versionReason = typeof body.versionReason === "string" ? body.versionReason : undefined;
    const skipVersionSnapshot = body.skipVersionSnapshot === true;
    const bumpVersion = body.bumpVersion === true;
    // Bulk summary generation sets this so a summary saved while generation was
    // in flight wins. Checked inside the per-character queue to stay atomic.
    const requireEmptySummary = body.requireEmptySummary === true;
    const characterDataUpdate = update.data ?? {};
    const result = await withCardUpdateQueue(req.params.id, async () => {
      const current = await storage.getById(req.params.id);
      const currentData = current ? (parseCharacterDataRecord(current.data) as Partial<CharacterData>) : undefined;
      if (requireEmptySummary) {
        if (typeof currentData?.summary === "string" && currentData.summary.trim()) return "summary-exists" as const;
      }
      if (!current) return null;
      const refused = refusedCardExtensionWrite(currentData?.extensions ?? {}, characterDataUpdate.extensions);
      if (refused) return { refused };
      const validatedDataUpdate = await validateCharacterGalleryReferences(
        req.params.id,
        normalizedCardDataUpdate(characterDataUpdate, currentData?.extensions),
        (imageId) => characterGallery.getById(imageId),
      );
      return storage.update(req.params.id, validatedDataUpdate, avatarPath, {
        comment,
        versionSource,
        versionReason,
        skipVersionSnapshot,
        bumpVersion,
      });
    });
    if (result === "summary-exists") return reply.status(409).send({ error: "Character already has a summary" });
    if (!result) return notFound(reply, "Character not found");
    if ("refused" in result) return reply.status(400).send({ error: result.refused });
    return result;
  });

  app.patch<{ Params: { id: string } }>("/:id/tracker-card-colors", async (req, reply) => {
    const write = parseTrackerCardColorsWrite(req.body);
    if ("error" in write) return reply.status(400).send(write);
    const updated = await withCardUpdateQueue(req.params.id, async () => {
      const char = await storage.getById(req.params.id);
      if (!char) return null;
      const currentExtensions = parseCharacterDataRecord(parseCharacterDataRecord(char.data).extensions);
      const trackerCardColors = JSON.stringify(applyTrackerCardColorsWrite(currentExtensions.trackerCardColors, write));
      return storage.update(
        req.params.id,
        { extensions: { trackerCardColors } } as unknown as Partial<CharacterData>,
        undefined,
        {
          skipVersionSnapshot: true,
          versionSource: "settings-tracker-card-colors",
          mergeExtensions: true,
        },
      );
    });
    if (!updated) return notFound(reply, "Character not found");
    return updated;
  });

  /**
   * Delete a card from either library (#10015, one door): it moves to Recently deleted. `library` keeps the persona
   * route's guard: a character id there stays "not found". Queue first, then the card lock (so a Move can't rename the
   * card's folders while the delete runs).
   */
  async function deleteCard(id: string, reply: FastifyReply, library?: "persona") {
    return withCardUpdateQueue(id, () =>
      withCardLock(id, async () => {
        const card = await storage.getById(id);
        if (!card || (library && card.library !== library)) {
          return notFound(reply, library === "persona" ? "Persona not found" : "Character not found");
        }
        // It goes to Recently deleted with its links and files (QC panel 7 p2-01); purgeCard removes it for good.
        await storage.trash(id);
        return reply.status(204).send();
      }),
    );
  }

  /**
   * Remove a card in Recently deleted for good: one storage `remove`, both avatar-model owners and both Noodle
   * account kinds, since the card may have been moved since it was made, then its gallery files and folders.
   */
  async function purgeCard(id: string): Promise<boolean> {
    return withCardUpdateQueue(id, () =>
      withCardLock(id, async () => {
        const card = await storage.getByIdIncludingTrashed(id);
        if (!card?.deletedAt) return false;
        const galleryImages = await characterGallery.listByCharacterId(id);
        await mutateAvatarReferencesAndCleanup({
          db: app.db,
          collectAvatarPaths: () => collectCharacterAvatarPaths(app.db, [id]),
          mutateReferences: () => storage.remove(id),
        });
        for (const ownerType of ["character", "persona"] as const) {
          await removeAvatarOwner({ ownerType, ownerId: id }).catch((err) =>
            logger.warn(err, "Failed to remove the avatar model of deleted card %s", id),
          );
        }
        // Otherwise the card's Noodle account and posts stay in the timeline forever as a ghost (issue #4295).
        for (const kind of ["character", "persona"] as const) {
          try {
            await createNoodleStorage(app.db).deleteAccountByEntity(kind, id);
          } catch (err) {
            logger.error(err, "Failed to clean up the %s Noodle account of deleted card %s", kind, id);
          }
        }
        for (const image of galleryImages) {
          await unlinkGalleryFileIfUnreferenced({ db: app.db, filePath: image.filePath });
        }
        await removeCardGalleryFolders(app.db, id);
        return true;
      }),
    );
  }
  registerLibraryTrashPurger(app.db, "card", purgeCard);

  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const { id } = req.params;
    if (isUnsafePathSegment(id)) {
      return reply.status(400).send({ error: "Invalid character ID" });
    }
    if (id === PROFESSOR_MARI_ID) {
      return reply.status(403).send({ error: "Professor Mari is a built-in character and cannot be deleted" });
    }
    return deleteCard(id, reply);
  });

  // ── Character Gallery ──

  // Every character's pictures labeled "background", in one request, for the background library.
  app.get("/gallery/backgrounds", async () => {
    const images = await characterGallery.listByCustomKind("background");
    return images.map((img) => ({
      id: img.id,
      characterId: img.characterId,
      customName: img.customName ?? null,
      url: `/api/characters/${img.characterId}/gallery/file/${encodeURIComponent(img.filePath.split("/").pop()!)}`,
    }));
  });

  /**
   * The media routes of a card (gallery, clips, uploaded videos, saved versions), registered once per door
   * (#10015, one door). The door decides the answer's shape (its id field, URLs and "not found" text); the
   * behaviour is one. The persona door keeps its guard: a card filed in another library is not found there.
   */
  function registerCardMediaRoutes(door: CardDoor) {
    const { prefix, kind } = door;
    const persona = door.library === "persona";
    const label = persona ? "Persona" : "Character";
    const versionNotFound = `${label} version not found`;
    const cardOf = (id: string) => (persona ? storage.getPersona(id) : storage.getById(id));
    const gallery = persona ? personaGallery : characterGallery;
    const ownerOf = (image: { characterId: string } | { personaId: string }) =>
      "characterId" in image ? image.characterId : image.personaId;

    app.get<{ Params: { id: string } }>(`${prefix}/:id/card-field-chats`, async (req, reply) => {
      if (!(await cardOf(req.params.id))) return notFound(reply, door.notFound);
      return storage.listCardFieldChats(req.params.id);
    });

    app.delete<{ Params: { id: string; versionId: string } }>(
      `${prefix}/:id/versions/:versionId`,
      async (req, reply) => {
        const deleted = persona
          ? await storage.deletePersonaVersion(req.params.id, req.params.versionId)
          : await storage.deleteVersion(req.params.id, req.params.versionId);
        if (!deleted) return notFound(reply, versionNotFound);
        return reply.status(204).send();
      },
    );

    app.patch<{ Params: { id: string; versionId: string } }>(
      `${prefix}/:id/versions/:versionId`,
      async (req, reply) => {
        const { version } = renameCardVersionSchema.parse(req.body);
        const renamed = persona
          ? await storage.renamePersonaVersion(req.params.id, req.params.versionId, version)
          : await storage.renameVersion(req.params.id, req.params.versionId, version);
        if (!renamed) return notFound(reply, versionNotFound);
        return renamed;
      },
    );

    app.post<{ Params: { id: string } }>(`${prefix}/:id/versions/reset`, async (req, reply) => {
      if (persona) {
        const reset = await withCardUpdateQueue(req.params.id, () => storage.resetPersonaVersions(req.params.id));
        if (!reset) return notFound(reply, door.notFound);
        return personaApi(reset);
      }
      const reset = await withCardUpdateQueue(req.params.id, () => storage.resetVersions(req.params.id));
      if (!reset) return notFound(reply, door.notFound);
      return reset;
    });

    app.get<{ Params: { id: string } }>(`${prefix}/:id/gallery`, async (req, reply) => {
      if (!(await cardOf(req.params.id))) return notFound(reply, door.notFound);

      await repairEntityImageVariants(app.db, kind, req.params.id);
      const images = persona
        ? await personaGallery.listByPersonaId(req.params.id)
        : await characterGallery.listByCharacterId(req.params.id);
      const kept = await listCardCleanUpOriginalIds(req.params.id);
      const generationSources = await loadEntityImageGenerationSources(app.db, images);
      return Promise.all(
        images.map(async (img) => ({
          ...img,
          generation: await resolveEntityImageGeneration(app.db, img, generationSources),
          hasCleanUpOriginal: kept.has(img.id),
          url: `${door.urlBase(req.params.id)}/gallery/file/${encodeURIComponent(img.filePath.split("/").pop()!)}`,
        })),
      );
    });

    app.get<{ Params: { id: string } }>(`${prefix}/:id/gallery/clips`, async (req, reply) => {
      const card = await cardOf(req.params.id);
      if (!card) return notFound(reply, door.notFound);

      const cardName = readCharacterDisplayName(card.data, label);
      const callManifest = await getConversationCallCharacterVideoManifest({
        characterId: req.params.id,
        characterName: cardName,
        avatarPath: card.avatarPath ?? null,
      });
      const callClips = callManifest.clips.map((clip) => ({
        id: `call:${clip.kind}`,
        source: "conversation-call" as const,
        label: CALL_VIDEO_CLIP_LABELS[clip.kind] ?? clip.kind,
        prompt: "",
        status: clip.status,
        url: clip.url,
        createdAt: clip.updatedAt ?? null,
        updatedAt: clip.updatedAt,
        origin: clip.origin ?? null,
        durationSeconds: null,
        trimStartSeconds: clip.trimStartSeconds ?? null,
        trimEndSeconds: clip.trimEndSeconds ?? null,
        aspectRatio: "16:9",
        provider: "",
        model: "",
        chatId: null,
        chatName: null,
        clipKind: clip.kind,
      }));
      const customCallClips = callManifest.customClips.map((clip) => ({
        id: `custom-call:${clip.id}`,
        source: "conversation-call-custom" as const,
        label: clip.label,
        prompt: clip.prompt,
        status: clip.status,
        url: clip.url,
        createdAt: clip.createdAt,
        updatedAt: clip.updatedAt,
        origin: clip.origin ?? null,
        durationSeconds: null,
        trimStartSeconds: clip.trimStartSeconds ?? null,
        trimEndSeconds: clip.trimEndSeconds ?? null,
        aspectRatio: "16:9",
        provider: "",
        model: "",
        chatId: null,
        chatName: null,
        clipKind: "custom" as const,
      }));

      const chatsStorage = createChatsStorage(app.db);
      const sceneVideos = createGameSceneVideosStorage(app.db);
      const allChats = await chatsStorage.list();
      const relatedChats = allChats.filter((chat) => chatHoldsCard(chat, req.params.id));
      const sceneVideoGroups = await Promise.all(
        relatedChats.map(async (chat) => ({
          chat,
          videos: await sceneVideos.listByChatId(chat.id),
        })),
      );
      const sceneClips = sceneVideoGroups.flatMap(({ chat, videos }) =>
        videos
          // A Conversation clip names who it shows; it reaches the card's gallery only when the card is one of
          // them. Untagged clips (older ones, Roleplay and Game Mode) keep belonging to the whole chat.
          .filter((video) => parseSceneVideoCharacterIds(video.characterIds)?.includes(req.params.id) ?? true)
          .map((video) => {
            const filename = video.filePath.split("/").pop() ?? "";
            const routePrefix = chat.mode === "game" ? "/api/game" : "/api/gallery";
            return {
              id: `scene:${video.id}`,
              source: chat.mode === "game" ? ("game-scene" as const) : ("scene-video" as const),
              label: chat.mode === "game" ? "Game scene" : "Scene video",
              prompt: video.prompt,
              status: "ready" as const,
              url: `${routePrefix}/scene-videos/file/${encodeURIComponent(chat.id)}/${encodeURIComponent(filename)}`,
              createdAt: video.createdAt,
              updatedAt: video.createdAt,
              origin: null,
              durationSeconds: video.durationSeconds,
              trimStartSeconds: null,
              trimEndSeconds: null,
              aspectRatio: video.aspectRatio,
              provider: video.provider,
              model: video.model,
              chatId: chat.id,
              chatName: chat.name,
              clipKind: null,
            };
          }),
      );
      const uploadedVideoClips = await uploadedVideoClipsOf(req.params.id, kind);

      const clips = [...customCallClips, ...callClips, ...uploadedVideoClips, ...sceneClips].sort((left, right) => {
        const leftTime = Date.parse(left.updatedAt ?? left.createdAt ?? "") || 0;
        const rightTime = Date.parse(right.updatedAt ?? right.createdAt ?? "") || 0;
        return rightTime - leftTime;
      });

      return { clips, callVideoGenerating: callManifest.generating };
    });

    app.post<{ Params: { id: string } }>(`${prefix}/:id/gallery/clips/upload`, async (req, reply) => {
      const { id } = req.params;
      const card = await cardOf(id);
      if (!card) return notFound(reply, door.notFound);

      const data = await req.file({ limits: { fileSize: CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES } });
      if (!data) {
        return reply.status(400).send({ error: "No file uploaded" });
      }

      const ext = extname(data.filename).toLowerCase();
      if (!ALLOWED_CALL_VIDEO_CLIP_UPLOAD_EXTS.has(ext)) {
        return reply.status(400).send({ error: "Video call clips must be MP4 files." });
      }

      let buffer: Buffer;
      try {
        buffer = await readCallVideoClipUploadBuffer(data);
      } catch (error) {
        if (error instanceof CallVideoClipUploadTooLargeError) {
          return reply.status(413).send({ error: error.message });
        }
        throw error;
      }
      if (buffer.length > CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES) {
        return reply.status(413).send({ error: "Video call clip uploads must be 250 MB or smaller." });
      }

      const fields = data.fields as Record<string, unknown>;
      const requestedKind = readMultipartStringField(fields, "kind");
      const clipKind = requestedKind ? parseConversationCallClipKind(requestedKind) : null;
      if (requestedKind && !clipKind) {
        return reply.status(400).send({ error: "Invalid call clip kind" });
      }

      const cardName = readCharacterDisplayName(card.data, label);
      const clipLabel = readMultipartStringField(fields, "label") || labelFromUploadedClipFilename(data.filename);
      try {
        return await uploadConversationCallCharacterVideoClip({
          characterId: id,
          characterName: cardName,
          avatarPath: card.avatarPath ?? null,
          buffer,
          label: clipLabel,
          kind: clipKind,
        });
      } catch (error) {
        if (error instanceof ConversationCallVideoClipUploadError) {
          return reply.status(400).send({ error: error.message });
        }
        if (error instanceof ConversationCallVideoGenerationInProgressError) {
          return reply.status(409).send({ error: error.message });
        }
        throw error;
      }
    });

    app.patch<{ Params: { id: string; clipId: string } }>(
      `${prefix}/:id/gallery/clips/:clipId/trim`,
      async (req, reply) => {
        const { id, clipId } = req.params;
        const card = await cardOf(id);
        if (!card) return notFound(reply, door.notFound);

        const cardName = readCharacterDisplayName(card.data, label);
        const body = parseRouteRecord(req.body);
        const { trimStartSeconds, trimEndSeconds } = body;
        if (!isRouteTrimSecondValue(trimStartSeconds) || !isRouteTrimSecondValue(trimEndSeconds)) {
          return reply.status(400).send({ error: "Clip trim values must be numbers, null, or omitted" });
        }

        try {
          if (clipId.startsWith("call:")) {
            const clipKind = parseConversationCallClipKind(clipId.slice("call:".length));
            if (!clipKind) return reply.status(400).send({ error: "Invalid call clip kind" });
            return await updateConversationCallCharacterVideoClipTrim({
              characterId: id,
              characterName: cardName,
              avatarPath: card.avatarPath ?? null,
              kind: clipKind,
              trimStartSeconds,
              trimEndSeconds,
            });
          }

          if (clipId.startsWith("custom-call:")) {
            const customClipId = clipId.slice("custom-call:".length);
            if (!/^[A-Za-z0-9_-]{6,80}$/.test(customClipId)) {
              return reply.status(400).send({ error: "Invalid custom clip id" });
            }
            return await updateConversationCallCustomVideoClipTrim({
              characterId: id,
              characterName: cardName,
              avatarPath: card.avatarPath ?? null,
              clipId: customClipId,
              trimStartSeconds,
              trimEndSeconds,
            });
          }
        } catch (error) {
          if (error instanceof ConversationCallVideoClipNotFoundError) {
            return notFound(reply, error.message);
          }
          if (error instanceof ConversationCallVideoClipTrimError) {
            return reply.status(400).send({ error: error.message });
          }
          if (error instanceof ConversationCallVideoClipAvatarMismatchError) {
            return reply.status(409).send({ error: error.message });
          }
          if (error instanceof ConversationCallVideoGenerationInProgressError) {
            return reply.status(409).send({ error: error.message });
          }
          throw error;
        }

        return reply.status(400).send({ error: "Unsupported clip type" });
      },
    );

    app.delete<{ Params: { id: string; clipId: string } }>(
      `${prefix}/:id/gallery/clips/:clipId`,
      async (req, reply) => {
        const { id, clipId } = req.params;
        const card = await cardOf(id);
        if (!card) return notFound(reply, door.notFound);

        const cardName = readCharacterDisplayName(card.data, label);

        if (clipId.startsWith("call:")) {
          const clipKind = parseConversationCallClipKind(clipId.slice("call:".length));
          if (!clipKind) return reply.status(400).send({ error: "Invalid call clip kind" });

          try {
            await deleteConversationCallCharacterVideoClip({
              characterId: id,
              characterName: cardName,
              avatarPath: card.avatarPath ?? null,
              kind: clipKind,
            });
          } catch (error) {
            if (error instanceof ConversationCallVideoGenerationInProgressError) {
              return reply.status(409).send({ error: error.message });
            }
            throw error;
          }
          return { success: true };
        }

        if (clipId.startsWith("custom-call:")) {
          const customClipId = clipId.slice("custom-call:".length);
          if (!/^[A-Za-z0-9_-]{6,80}$/.test(customClipId)) {
            return reply.status(400).send({ error: "Invalid custom clip id" });
          }
          let deleted = false;
          try {
            deleted = await deleteConversationCallCustomVideoClip({
              characterId: id,
              characterName: cardName,
              avatarPath: card.avatarPath ?? null,
              clipId: customClipId,
            });
          } catch (error) {
            if (error instanceof ConversationCallVideoGenerationInProgressError) {
              return reply.status(409).send({ error: error.message });
            }
            throw error;
          }
          if (!deleted) return notFound(reply, "Clip not found");
          return { success: true };
        }

        if (clipId.startsWith("scene:")) {
          const sceneVideoId = clipId.slice("scene:".length);
          if (!sceneVideoId) return reply.status(400).send({ error: "Invalid scene clip id" });

          const chatsStorage = createChatsStorage(app.db);
          const sceneVideos = createGameSceneVideosStorage(app.db);
          // Id-only lookup: the owning chat is only known after the read (permanent-lease risk accepted, #5611).
          const video = await sceneVideos.getById(sceneVideoId);
          if (!video) return notFound(reply, "Clip not found");

          const chat = await chatsStorage.getById(video.chatId);
          // As in the list: a tagged clip belongs only to the cards it shows; an untagged one to the whole chat.
          const shown = parseSceneVideoCharacterIds(video.characterIds)?.includes(id) ?? true;
          if (!chat || !chatHoldsCard(chat, id) || !shown) {
            return notFound(reply, "Clip not found");
          }

          await removeSavedVideoFromDisk(video.filePath);
          await sceneVideos.remove(video.id, video.chatId);
          return { success: true };
        }

        if (clipId.startsWith("uploaded:")) {
          const deleted = await withCardLock(id, async () => {
            const videoRoot = await cardVideoRoot(id);
            return videoRoot ? removeGalleryVideoClip(videoRoot, id, clipId) : false;
          });
          if (!deleted) return notFound(reply, "Clip not found");
          return { success: true };
        }

        return reply.status(400).send({ error: "Unsupported clip type" });
      },
    );

    app.post<{ Params: { id: string } }>(`${prefix}/:id/gallery/videos/upload`, async (req, reply) => {
      const { id } = req.params;
      if (!(await cardOf(id))) return notFound(reply, door.notFound);

      const data = await req.file({ limits: { fileSize: CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES } });
      if (!data) {
        return reply.status(400).send({ error: "No file uploaded" });
      }

      const ext = extname(data.filename).toLowerCase();
      if (!ALLOWED_GALLERY_VIDEO_EXTS.has(ext)) {
        data.file.resume();
        return reply.status(400).send({ error: `Unsupported video type: ${ext}` });
      }

      // Written under the card lock, into the folder of the library the card is filed in now, so a Move
      // can't rename the folder away mid-write (#10015, D4a).
      const entry = await withCardLock(id, () => writeUploadedGalleryVideo(id, data));
      if (entry === "missing") return notFound(reply, door.notFound);
      if (entry === "too-large") {
        return reply.status(413).send({ error: "Gallery video uploads must be 250 MB or smaller." });
      }
      return toGalleryVideoClip({ entry, entityId: id, entityKind: kind });
    });

    app.get<{ Params: { id: string; filename: string } }>(
      `${prefix}/:id/gallery/videos/file/:filename`,
      async (req, reply) => {
        const { id, filename } = req.params;
        if (isUnsafePathSegment(id) || isUnsafePathSegment(filename)) {
          return reply.status(400).send({ error: "Invalid path" });
        }

        const video = await openUploadedVideo(id, filename);
        if (!video) return notFound(reply, "Not found");

        return sendValidatedMediaFile(reply, video, { method: req.method, rangeHeader: req.headers.range });
      },
    );

    app.post<{ Params: { id: string } }>(`${prefix}/:id/gallery/upload`, async (req, reply) => {
      const { id } = req.params;
      if (!(await cardOf(id))) return notFound(reply, door.notFound);

      const data = await req.file({ limits: { fileSize: CALL_VIDEO_CLIP_UPLOAD_MAX_BYTES, fieldSize: 3_200_000 } });
      if (!data) {
        return reply.status(400).send({ error: "No file uploaded" });
      }

      const ext = extname(data.filename).toLowerCase();
      if (!ALLOWED_GALLERY_EXTS.has(ext)) {
        return reply.status(400).send({ error: `Unsupported file type: ${ext}` });
      }

      const target = await ensureCardGalleryDir(id, (await storage.getById(id))?.library ?? kind);
      const filename = `${newId()}${ext}`;
      const filePath = join(target.dir, filename);

      await pipeline(data.file, createWriteStream(filePath));
      if (!(await isValidUploadedGalleryImage(filePath, filename))) {
        return reply.status(400).send({ error: "Unsupported or invalid image" });
      }

      const fields = data.fields as Record<string, { value?: string } | undefined>;
      const prompt = fields?.prompt?.value ?? "";
      const provider = fields?.provider?.value ?? "";
      const model = fields?.model?.value ?? "";
      const generationValue = fields?.generation?.value;
      const generation =
        generationValue && generationValue.length <= 800_000 ? parseChatImageGenerationRecord(generationValue) : null;
      if (generationValue && !generation) {
        await unlink(filePath).catch(() => undefined);
        return reply.status(400).send({ error: "Invalid image generation metadata" });
      }
      const width = fields?.width?.value ? parseInt(fields.width.value, 10) : undefined;
      const height = fields?.height?.value ? parseInt(fields.height.value, 10) : undefined;
      const row = {
        filePath: `${target.folder}/${filename}`,
        generation,
        prompt,
        provider,
        model,
        width: Number.isFinite(width) ? width : undefined,
        height: Number.isFinite(height) ? height : undefined,
      };

      try {
        const image = persona
          ? await personaGallery.create({ personaId: id, ...row })
          : await characterGallery.create({ characterId: id, ...row });

        return {
          ...image,
          url: `${door.urlBase(id)}/gallery/file/${encodeURIComponent(filename)}`,
        };
      } catch (err) {
        // Roll back the just-written file so a metadata failure can't strand an orphan on disk.
        await unlink(filePath).catch(() => undefined);
        logger.error(err, "Failed to persist %s gallery image for %s", kind, id);
        return reply.status(500).send({ error: "Failed to save image metadata" });
      }
    });

    app.get<{ Params: { id: string; filename: string } }>(
      `${prefix}/:id/gallery/file/:filename`,
      async (req, reply) => {
        const { id, filename } = req.params;
        if (isUnsafePathSegment(id) || isUnsafePathSegment(filename)) {
          return reply.status(400).send({ error: "Invalid path" });
        }

        // Any library: a picture address saved while the card was a persona (a greeting, a background, a message) keeps
        // loading after it moved to Characters (#10015). Same image rows, same owner and filename checks.
        const image = findGalleryRowByFilename(await characterGallery.listByCharacterId(id), filename);
        const storedFile = image ? resolveStoredGalleryFile(image.filePath) : null;
        if (!storedFile || !existsSync(storedFile.absolutePath)) {
          return notFound(reply, "Not found");
        }

        const validatedImage = await validateImageAssetFile(storedFile.absolutePath, storedFile.filename);
        if (!validatedImage) return notFound(reply, "Not found");

        // ?w= asks for the shared downscaled WebP preview (the gallery grid's tiles, #10400); any miss (another width,
        // an animation, no sharp) serves the original.
        const width = parseThumbnailWidth((req.query as { w?: string }).w);
        const thumbPath = width ? await resolveThumbPath(storedFile.absolutePath, width, validatedImage) : null;
        const preview = thumbPath ? await validateImageAssetFile(thumbPath, basename(thumbPath)) : null;
        if (preview) await validatedImage.handle.close().catch(() => undefined);

        return sendValidatedMediaFile(reply, preview ?? validatedImage, {
          method: req.method,
          rangeHeader: req.headers.range,
        });
      },
    );

    app.delete<{ Params: { id: string; imageId: string } }>(`${prefix}/:id/gallery/:imageId`, async (req, reply) => {
      const { id, imageId } = req.params;
      const image = await gallery.getById(imageId);
      if (!image || ownerOf(image) !== id) {
        return notFound(reply, "Not found");
      }

      await gallery.remove(imageId);
      await withCardUpdateQueue(id, async () => {
        const character = await storage.getById(id);
        if (!character) return null;
        const characterData = parseCharacterDataRecord(character.data);
        const extensions = parseCharacterDataRecord(characterData.extensions);
        if (extensions.characterSheetImageId !== imageId) return character;
        return storage.update(
          id,
          {
            extensions: { characterSheetImageId: null, useCharacterSheetAsReference: false },
          } as Partial<CharacterData>,
          undefined,
          { skipVersionSnapshot: true, mergeExtensions: true },
        );
      });
      await unlinkGalleryFileIfUnreferenced({ db: app.db, filePath: image.filePath });
      if (!isUnsafePathSegment(id)) await removeCardCleanUpOriginal(id, imageId);
      return { success: true };
    });

    app.post<{ Params: { id: string; imageId: string } }>(
      `${prefix}/:id/gallery/:imageId/avatar`,
      async (req, reply) => {
        const { id, imageId } = req.params;
        const image = await gallery.getById(imageId);
        if (!image || ownerOf(image) !== id) {
          return notFound(reply, "Gallery image not found");
        }

        let avatarPath: string | null = null;
        // Set once the avatar write commits: from then on the card points at the copy, so it is never removed.
        let written = false;
        try {
          avatarPath = await copyGalleryImageToAvatar(kind, id, image.filePath, image.id);
          const copied = avatarPath;
          // The library check, the write and the answer share the card's queue, which a Move waits on too: the
          // persona door never writes a card that has just left the persona library, nor answers 404 after a write.
          const answer = await withCardUpdateQueue(id, async () => {
            if (persona && !(await storage.getPersona(id))) return null;
            const updated = await storage.updateAvatar(id, copied, { clearCrop: true });
            if (!updated) return null;
            written = true;
            // The answer is built from the committed row, with no second read that could fail after the save.
            return persona ? personaApi(personaCardRowFromStored(updated)) : updated;
          });
          if (answer) return answer;
          if (!written) await removeUnattachedAvatarFile({ avatarPath });
          return notFound(reply, door.notFound);
        } catch (error) {
          // The avatar is saved: never remove the copy or call it a failed upload.
          if (written) throw error;
          // The write is one transaction: when it threw, nothing points at the copy.
          if (avatarPath) await removeUnattachedAvatarFile({ avatarPath });
          logger.warn(error, "Failed to set %s %s avatar from gallery image %s", kind, id, imageId);
          return reply.status(400).send({ error: "Gallery image could not be used as an avatar" });
        }
      },
    );

    app.patch<{
      Params: { id: string; imageId: string };
      Body: { customKind?: string | null; customName?: string | null; width?: number; height?: number };
    }>(`${prefix}/:id/gallery/:imageId/tag`, async (req, reply) => {
      const { id, imageId } = req.params;
      const image = await gallery.getById(imageId);
      if (!image || ownerOf(image) !== id) {
        return notFound(reply, "Not found");
      }
      const tag = readGalleryTagPayload(req.body, { allowBackground: true });
      if ("error" in tag) return reply.status(400).send({ error: tag.error });
      return gallery.setTag(imageId, tag.patch);
    });

    app.post<{ Params: { id: string; imageId: string } }>(
      `${prefix}/:id/gallery/:imageId/replace`,
      async (req, reply) => {
        const { id, imageId } = req.params;
        const image = await gallery.getById(imageId);
        if (!image || ownerOf(image) !== id) return notFound(reply, "Not found");
        return replaceGalleryImageFile({
          req,
          reply,
          db: app.db,
          ...(await cardGalleryWrite(id, image.id, kind)),
          urlBase: door.urlBase(id),
          image,
          save: (patch) => gallery.replaceFile(imageId, patch),
        });
      },
    );

    app.post<{ Params: { id: string; imageId: string } }>(
      `${prefix}/:id/gallery/:imageId/restore-original`,
      async (req, reply) => {
        const { id, imageId } = req.params;
        const image = await gallery.getById(imageId);
        if (!image || ownerOf(image) !== id) return notFound(reply, "Not found");
        return restoreCleanUpOriginal({
          reply,
          db: app.db,
          ...(await cardGalleryWrite(id, image.id, kind)),
          urlBase: door.urlBase(id),
          image,
          save: (patch) => gallery.replaceFile(imageId, patch),
        });
      },
    );
  }

  registerCardMediaRoutes({
    prefix: "",
    kind: "character",
    notFound: "Character not found",
    urlBase: (id) => `/api/characters/${id}`,
  });
  registerCardMediaRoutes({
    prefix: "/personas",
    library: "persona",
    kind: "persona",
    notFound: "Persona not found",
    urlBase: (id) => `/api/characters/personas/${id}`,
  });

  // Saves web images from the greetings into the gallery, only when the user
  // asks (#7221). The editor then points the greetings at the saved copies.
  app.post<{ Params: { id: string } }>(
    "/:id/gallery/bake",
    { config: { rateLimit: GREETING_IMAGE_BAKE_RATE_LIMIT } },
    async (req, reply) => {
      const { urls, bakedImages } = bakeGreetingImagesSchema.parse(req.body ?? {});
      const char = await storage.getById(req.params.id);
      if (!char) return notFound(reply, "Character not found");
      // Paths use the stored id, never the raw route parameter.
      const id = char.id;

      const { dir, folder } = await ensureCardGalleryDir(id, char.library);
      const results: Array<{ url: string; file?: string; error?: string }> = [];
      const gallery = bakedImages.length ? await characterGallery.listByCharacterId(id) : [];
      for (const url of new Set(urls)) {
        const cached = bakedImages.find((entry) => entry.url === url);
        const row = cached ? findGalleryRowByFilename(gallery, cached.file) : null;
        const stored = row ? resolveStoredGalleryFile(row.filePath) : null;
        const validCopy = stored ? await validateImageAssetFile(stored.absolutePath, stored.filename) : null;
        if (stored && validCopy) {
          await validCopy.handle.close();
          results.push({ url, file: stored.filename });
          continue;
        }
        let image: Awaited<ReturnType<typeof downloadGreetingImage>>;
        try {
          image = await downloadGreetingImage(url);
        } catch (error) {
          logger.warn(error, "Could not download a greeting image from %s for character %s", URL.parse(url)?.host, id);
          results.push({ url, error: error instanceof Error ? error.message : "Download failed" });
          continue;
        }
        // App-generated name; nothing from the URL reaches the file system.
        const file = `${newId()}.${image.ext}`;
        let written = false;
        try {
          await writeFile(join(dir, file), image.buffer, { flag: "wx" });
          written = true;
          await characterGallery.create({
            characterId: id,
            filePath: `${folder}/${file}`,
            width: image.width,
            height: image.height,
          });
          results.push({ url, file });
        } catch (error) {
          if (written) await unlink(join(dir, file)).catch(() => undefined);
          // Storage errors can name server paths, so the client gets a plain message.
          logger.error(error, "Could not store a greeting image for character %s", id);
          results.push({ url, error: "The image could not be stored" });
        }
      }
      return { results };
    },
  );

  // ── Duplicate ──
  /** Duplicate a card in its own library (#10015, one door): a persona card copies the way `/personas/:id/duplicate` does. */
  app.post<{ Params: { id: string } }>("/:id/duplicate", async (req, reply) => {
    const card = await storage.getById(req.params.id);
    if (!card) return notFound(reply, "Character not found");
    if (card.library === "persona") {
      const copy = await storage.duplicatePersona(card.id);
      return copy ? storage.getById(copy.id) : notFound(reply, "Character not found");
    }
    const result = await storage.duplicateCharacter(req.params.id);
    if (!result) return notFound(reply, "Character not found");
    // The copy gets its own copy of the sprites and their folders (Nov 30 panel p3-09). Both folders go through
    // spriteDirectory (a linked sprite folder is refused), and links inside the folder are not copied, so a duplicate
    // can't carry a link to a file outside the sprites.
    try {
      const sourceSprites = spriteDirectory(req.params.id);
      if (existsSync(sourceSprites)) {
        await cp(sourceSprites, spriteDirectory(result.id), {
          recursive: true,
          errorOnExist: false,
          filter: async (source) => !(await lstat(source)).isSymbolicLink(),
        });
      }
    } catch (err) {
      logger.warn(err, "Duplicated character %s without its sprites", req.params.id);
    }
    return result;
  });

  // ── Export ──

  type ExportBudget = { remainingBytes: number };
  type CardExportRow = NonNullable<Awaited<ReturnType<typeof storage.getById>>>;
  type PersonaExportRow = NonNullable<Awaited<ReturnType<typeof storage.getPersona>>>;
  type CardBulkExportFormat = ExportFormat | "compatible-png";

  /**
   * Builds a Chara Card V2 PNG with the card's avatar baked in (works for characters and personas). Sprites go in
   * only when asked for: a Compatible card is for other apps, and a sprite set can make it many megabytes (panel 7
   * p10-07). Native keeps them always.
   */
  async function buildCardPngBuffer(
    char: CardExportRow,
    budget?: ExportBudget,
    { includeSprites = false }: { includeSprites?: boolean } = {},
  ): Promise<{ name: string; buffer: Buffer } | { limitExceeded: true }> {
    const sprites = includeSprites ? await readSpritesForId(char.id, true) : [];
    if (!sprites) return { limitExceeded: true };
    const charData = await embedCardReferenceImages(JSON.parse(char.data), budget);
    const v2Envelope = buildCompatibleCharacterExport(charData, sprites, {
      keepOnboarding: true,
      ...(includeSprites ? { spriteCatalog: readOptionalSpriteCatalog(char.id) } : {}),
    });

    let pngBuffer: Buffer;
    if (char.avatarPath) {
      const filename = char.avatarPath.split("?")[0]!.split("/").pop()!;
      const avatarFile = join(DATA_DIR, "avatars", filename);
      if (existsSync(avatarFile)) {
        try {
          const avatarBuffer = await readFile(avatarFile);
          const imageInfo = isAllowedImageBuffer(avatarBuffer, extname(filename));
          if (imageInfo?.mimeType === "image/png") {
            pngBuffer = avatarBuffer;
          } else if (imageInfo) {
            const sharp = (await import("sharp")).default;
            pngBuffer = await sharp(avatarBuffer).png().toBuffer();
          } else {
            pngBuffer = createMinimalPng();
          }
        } catch (err) {
          logger.warn(err, "Failed to prepare avatar PNG for character card export");
          pngBuffer = createMinimalPng();
        }
      } else {
        pngBuffer = createMinimalPng();
      }
    } else {
      pngBuffer = createMinimalPng();
    }

    // The card picture is the avatar as Marinara shows it: a crop chosen in the editor (a square of the source)
    // is applied, so the framing survives on Chub and SillyTavern (Nov 30 panel p3-01). No crop, or an old
    // zoom-style crop, exports the picture whole as before.
    if (char.avatarPath) {
      const uncropped = pngBuffer;
      pngBuffer = await applyAvatarCropForExport(pngBuffer, charData?.extensions?.avatarCrop);
      // The picture now is the crop, so the card must not carry it too: re-importing would crop twice.
      const envelopeExtensions = (v2Envelope as { data?: { extensions?: Record<string, unknown> } }).data?.extensions;
      if (pngBuffer !== uncropped && envelopeExtensions) delete envelopeExtensions.avatarCrop;
    }
    const charaBase64 = Buffer.from(JSON.stringify(v2Envelope), "utf-8").toString("base64");

    const resultPng = injectTextChunk(pngBuffer, "chara", charaBase64);
    return {
      name: String(charData.name || (char.library === "persona" ? "persona" : "character")),
      buffer: Buffer.from(resultPng),
    };
  }

  /** One file of a bulk export, read only as the ZIP is sent (#7115). */
  async function characterExportFile(
    char: CardExportRow,
    index: number,
    format: CardBulkExportFormat,
    budget: ExportBudget,
    includeSprites = false,
  ) {
    if (format === "compatible-png") {
      const built = await buildCardPngBuffer(char, budget, { includeSprites });
      if ("buffer" in built) {
        return {
          stem: toSafeExportName(built.name, `character-${index + 1}`),
          extension: "png",
          content: singleChunk(built.buffer),
        };
      }
      // Sprite collection exceeded PNG limit: fall back to compatible JSON for this card.
      const charData = await embedCardReferenceImages(JSON.parse(char.data), budget);
      return {
        stem: toSafeExportName(String(charData.name ?? "character"), `character-${index + 1}`),
        extension: "json",
        content: singleChunk(JSON.stringify(buildCompatibleCharacterExport(charData), null, 2)),
      };
    }
    const charData = await embedCardReferenceImages(JSON.parse(char.data), budget);
    return {
      stem: toSafeExportName(String(charData.name ?? "character"), `character-${index + 1}`),
      extension: format === "compatible" ? "json" : "marinara.json",
      content:
        format === "compatible"
          ? singleChunk(JSON.stringify(buildCompatibleCharacterExport(charData), null, 2))
          : streamNativeExport(await buildNativeCharacterExport(app.db, char, charData, characterGallery), 2),
    };
  }

  async function personaExportFile(
    persona: PersonaExportRow,
    index: number,
    format: CardBulkExportFormat,
    budget: ExportBudget,
    cardRow?: CardExportRow | null,
    includeSprites = false,
  ) {
    if (format === "compatible-png") {
      const row = cardRow ?? (await storage.getById(persona.id));
      if (row) {
        const built = await buildCardPngBuffer(row, budget, { includeSprites });
        if ("buffer" in built) {
          return {
            stem: toSafeExportName(built.name, `unnamed-persona-${index + 1}`),
            extension: "png",
            content: singleChunk(built.buffer),
          };
        }
      }
    }
    const canonical = canonicalizePersonaForExport(persona);
    canonical.row = await embedExportedWardrobeImages(canonical.row, budget);
    const useCompatible = format === "compatible" || format === "compatible-png";
    return {
      stem: toSafeExportName(
        canonical.usesFallbackName ? "" : String(canonical.row.name),
        `unnamed-persona-${index + 1}`,
      ),
      extension: useCompatible ? "json" : "marinara.json",
      content: useCompatible
        ? singleChunk(JSON.stringify(buildCompatiblePersonaExport(canonical.row), null, 2))
        : streamNativeExport(await buildNativePersonaExport(app.db, canonical.row, personaGallery), 2),
    };
  }

  /** A single persona export, the file `/personas/:id/export` sends. */
  async function sendPersonaExport(persona: PersonaExportRow, compatible: boolean, reply: FastifyReply) {
    const canonical = canonicalizePersonaForExport(persona);
    const row = await embedExportedWardrobeImages(canonical.row);
    reply.header(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(toSafeExportName(canonical.usesFallbackName ? "" : String(canonical.row.name), "unnamed-persona"))}.${compatible ? "json" : "marinara.json"}"`,
    );
    if (compatible) return reply.send(buildCompatiblePersonaExport(row));
    const nativeExport = await buildNativePersonaExport(app.db, row, personaGallery);
    return reply.type("application/json; charset=utf-8").send(toByteStream(streamNativeExport(nativeExport)));
  }

  /** A card exports in its own library's format (#10015, one door), so it imports back into the same library. */
  app.get<{ Params: { id: string }; Querystring: { format?: ExportFormat } }>("/:id/export", async (req, reply) => {
    const char = await storage.getById(req.params.id);
    if (!char) return notFound(reply, "Character not found");
    if (char.library === "persona") {
      const persona = await storage.getPersona(char.id);
      if (persona) return sendPersonaExport(persona, req.query.format === "compatible", reply);
    }
    const charData = await embedCardReferenceImages(JSON.parse(char.data));
    const compatible = req.query.format === "compatible";
    reply.header(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(charData.name || "character")}.${compatible ? "json" : "marinara.json"}"`,
    );
    if (compatible) return reply.send(buildCompatibleCharacterExport(charData));
    const nativeExport = await buildNativeCharacterExport(app.db, char, charData, characterGallery);
    return reply.type("application/json; charset=utf-8").send(toByteStream(streamNativeExport(nativeExport)));
  });

  app.post("/export-bulk", async (req, reply) => {
    const {
      ids,
      format = "native",
      includeSprites = false,
    } = req.body as { ids?: string[]; format?: CardBulkExportFormat; includeSprites?: boolean };
    if (!Array.isArray(ids) || ids.length === 0) {
      return reply.status(400).send({ error: "ids array is required" });
    }

    // Each card in its own library's format (#10015, one door). A batch of personas only is named like the persona
    // route's; any other batch, mixed ones included, like a character batch.
    const cards: Array<
      { kind: "character"; row: CardExportRow } | { kind: "persona"; row: PersonaExportRow; cardRow: CardExportRow }
    > = [];
    for (const id of ids) {
      const char = await storage.getById(id);
      if (!char) continue;
      const persona = char.library === "persona" ? await storage.getPersona(id) : null;
      cards.push(persona ? { kind: "persona", row: persona, cardRow: char } : { kind: "character", row: char });
    }
    if (cards.length === 0) {
      return notFound(reply, "No characters found for the provided ids");
    }

    // Each file, and each image inside it, is read only as the ZIP is sent (#7115).
    const exportBudget = { remainingBytes: LOREBOOK_EXPORT_IMAGE_MAX_BYTES };
    const files = (async function* () {
      for (const [index, card] of cards.entries()) {
        yield card.kind === "persona"
          ? await personaExportFile(card.row, index, format, exportBudget, card.cardRow, includeSprites === true)
          : await characterExportFile(card.row, index, format, exportBudget, includeSprites === true);
      }
    })();
    const batch = cards.every((card) => card.kind === "persona") ? "personas" : "characters";
    const zipPrefix =
      format === "compatible-png" ? "compatible-png" : format === "compatible" ? "compatible" : "marinara";

    return reply
      .header("Content-Type", "application/zip")
      .header("Content-Disposition", `attachment; filename="${zipPrefix}-${batch}.zip"`)
      .send(streamExportZip(files));
  });

  /** The card's own lorebook changed between the route's read and the import's commit (#10173). */
  class CardBookChangedError extends Error {}

  app.post<{ Params: { id: string } }>("/:id/embedded-lorebook/import", async (req, reply) => {
    // Lock order (#10173): chat metadata queues (a reimport takes them all), then the card's update queue, then the
    // import's transaction. A package holding a chat lock may be waiting on the card queue (updateCharacterExtensions),
    // so the card queue is never held while waiting for the chat queues. The card is read before the locks; under
    // them, beforeCommit checks that its book is unchanged, and the import starts over with the newer book if not.
    for (let attempt = 1; ; attempt++) {
      const char = await storage.getById(req.params.id);
      if (!char) return notFound(reply, "Character not found");

      const charData = JSON.parse(char.data) as Record<string, unknown>;
      const book = charData.character_book as { entries?: unknown[] } | null | undefined;
      const entries = Array.isArray(book?.entries) ? book.entries : [];
      if (entries.length === 0) {
        return reply.status(400).send({ error: "Character does not have an embedded lorebook" });
      }
      const bookAsRead = JSON.stringify(book ?? null);

      const extensions =
        charData.extensions && typeof charData.extensions === "object"
          ? (charData.extensions as Record<string, unknown>)
          : {};
      const importMetadata =
        extensions.importMetadata && typeof extensions.importMetadata === "object"
          ? (extensions.importMetadata as Record<string, unknown>)
          : {};
      const embeddedLorebookMetadata =
        importMetadata.embeddedLorebook && typeof importMetadata.embeddedLorebook === "object"
          ? (importMetadata.embeddedLorebook as Record<string, unknown>)
          : {};

      const pointerAsRead =
        typeof embeddedLorebookMetadata.lorebookId === "string" ? embeddedLorebookMetadata.lorebookId : null;

      let result: Awaited<ReturnType<typeof importSTLorebook>>;
      try {
        result = await importSTLorebook(
          // The card book's own settings (description, scan depth, token budget, recursion) come along.
          { ...book, name: String(charData.name ?? "Character Lorebook"), entries },
          app.db,
          {
            characterId: req.params.id,
            allowLocalImagePaths: true,
            namePrefix: String(charData.name ?? "Character"),
            existingLorebookId: pointerAsRead,
            aroundTransaction: (run) => withCharacterUpdateQueue(req.params.id, run),
            beforeCommit: async (tx, result) => {
              // Under the card queue (see above): the card as it is now, which no queued save can change before commit.
              const txCharacters = createCharactersStorage(tx);
              const fresh = await txCharacters.getById(req.params.id);
              if (!fresh) throw new Error("Character no longer exists");
              const freshData = JSON.parse(fresh.data) as Record<string, unknown>;
              const freshExtensions =
                freshData.extensions && typeof freshData.extensions === "object"
                  ? ({ ...(freshData.extensions as Record<string, unknown>) } as Record<string, unknown>)
                  : {};
              const freshImportMetadata =
                freshExtensions.importMetadata && typeof freshExtensions.importMetadata === "object"
                  ? (freshExtensions.importMetadata as Record<string, unknown>)
                  : {};
              const freshEmbedded =
                freshImportMetadata.embeddedLorebook && typeof freshImportMetadata.embeddedLorebook === "object"
                  ? (freshImportMetadata.embeddedLorebook as Record<string, unknown>)
                  : {};
              // The book and the pointer as the route read them: a different lorebook with the same content would pass
              // a book-only check, and the import would point the card back at the lorebook it read.
              const freshPointer = typeof freshEmbedded.lorebookId === "string" ? freshEmbedded.lorebookId : null;
              if (JSON.stringify(freshData.character_book ?? null) !== bookAsRead || freshPointer !== pointerAsRead) {
                throw new CardBookChangedError();
              }
              freshExtensions.importMetadata = {
                ...freshImportMetadata,
                embeddedLorebook: { ...freshEmbedded, hasEmbeddedLorebook: true, lorebookId: result.lorebookId },
              };

              const updated = await txCharacters.update(req.params.id, { extensions: freshExtensions as any });

              if (!updated) throw new Error("Character no longer exists");
              await syncCharacterBookFromLorebook(tx, result.lorebookId, { throwOnError: true });
            },
          },
        );
      } catch (error) {
        if (!(error instanceof CardBookChangedError)) throw error;
        if (attempt >= 3) {
          return reply
            .status(409)
            .send({ error: "The character's lorebook kept changing during the import; try again" });
        }
        continue;
      }

      return {
        success: true,
        lorebookId: result.lorebookId,
        entriesImported: result.entriesImported,
        reimported: result.reimported ?? false,
      };
    }
  });

  // Whether the card's embedded book matches its Lorebooks copy, for the editor's state line (panel 4 #49).
  app.get<{ Params: { id: string } }>("/:id/embedded-lorebook/status", async (req) => {
    return (await embeddedBookInStep(app.db, req.params.id)) ?? { lorebookId: null, inStep: true };
  });

  // Remove the embedded lorebook from this character's card: drop
  // data.character_book and the embeddedLorebook pointer. The user-initiated
  // inverse of embed/import; the linked standalone lorebook (if any) is kept.
  app.delete<{ Params: { id: string } }>("/:id/embedded-lorebook", async (req, reply) => {
    const cleared = await clearEmbeddedLorebookFromCharacter(app.db, req.params.id);
    if (!cleared) return notFound(reply, "Character not found");
    return { success: true };
  });

  // Embed a standalone/linked character lorebook INTO this character's card
  // (data.character_book) so it exports with the card — the inverse of the
  // import above. Writes the lorebook's current entries and the forward
  // pointer; future /lorebooks edits then keep the embedded copy in sync.
  app.post<{ Params: { id: string }; Body: { lorebookId?: string } }>(
    "/:id/embedded-lorebook/embed",
    async (req, reply) => {
      const lorebookId = typeof req.body?.lorebookId === "string" ? req.body.lorebookId.trim() : "";
      if (!lorebookId) return reply.status(400).send({ error: "lorebookId is required" });

      const char = await storage.getById(req.params.id);
      if (!char) return notFound(reply, "Character not found");

      const lorebook = (await lorebooksStorage.getById(lorebookId)) as Record<string, unknown> | null;
      if (!lorebook) return notFound(reply, "Lorebook not found");

      // A character card only carries a character-scoped book. Persona
      // lorebooks are identified by persona links and have no card slot.
      const personaIds = Array.isArray(lorebook.personaIds) ? (lorebook.personaIds as unknown[]) : [];
      if (
        personaIds.length > 0 ||
        typeof lorebook.personaId === "string" ||
        (typeof lorebook.category === "string" && lorebook.category !== "character")
      ) {
        return reply.status(400).send({ error: "Only character lorebooks can be embedded into a character card." });
      }

      // A card has a single character_book slot. Allow only when the slot is
      // empty or already belongs to this lorebook (refresh); never clobber a
      // different embedded book or an unpointered baked snapshot.
      const charData = JSON.parse(char.data) as Record<string, unknown>;
      const currentEmbeddedId = getEmbeddedLorebookId(charData);
      const hasBook = charData.character_book !== null && charData.character_book !== undefined;
      const slotBelongsToThis = currentEmbeddedId === lorebookId;
      const slotEmpty = !currentEmbeddedId && !hasBook;
      if (!slotBelongsToThis && !slotEmpty) {
        return reply
          .status(409)
          .send({ error: "This character already has an embedded lorebook. Remove it first, then embed this one." });
      }

      // Ensure the book is linked to this character so it auto-activates and
      // stays live-syncable — additively (union), never replacing other links.
      const linkedIds = Array.isArray(lorebook.characterIds) ? (lorebook.characterIds as string[]) : [];
      const linkAdded = !linkedIds.includes(req.params.id);
      if (linkAdded) {
        await lorebooksStorage.update(lorebookId, {
          characterIds: Array.from(new Set([...linkedIds, req.params.id])),
        });
      }

      let result: Awaited<ReturnType<typeof embedLorebookIntoCharacter>>;
      try {
        result = await embedLorebookIntoCharacter(app.db, req.params.id, lorebookId);
      } catch (err) {
        if (linkAdded) {
          try {
            await lorebooksStorage.update(lorebookId, { characterIds: linkedIds });
          } catch (rollbackErr) {
            logger.error(rollbackErr, "Failed to roll back lorebook link after embedded lorebook write failed");
          }
        }
        throw err;
      }
      return {
        success: true,
        lorebookId,
        entriesEmbedded: result.entriesEmbedded,
        refreshed: result.refreshed,
        characterBook: result.characterBook,
      };
    },
  );

  // ── Export as PNG ──

  /** What the sprites would add to a Compatible PNG: the export window shows it next to "Include sprites". */
  app.get<{ Params: { id: string } }>("/:id/export-png/sprites", async (req, reply) => {
    const char = await storage.getById(req.params.id);
    if (!char) return notFound(reply, "Character not found");
    const dir = spriteDirectory(char.id);
    let count = 0;
    let bytes = 0;
    if (existsSync(dir)) {
      for (const entry of await readdir(dir).catch(() => [] as string[])) {
        if (!SPRITE_EXPORT_FILE_RE.test(entry)) continue;
        try {
          bytes += (await stat(resolveInside(dir, entry))).size;
          count += 1;
        } catch {
          // A file that vanished or cannot be read is left out, as the export leaves it out.
        }
      }
    }
    // Base64 inside the PNG text chunk is about a third larger than the files.
    return { count, bytes: Math.ceil((bytes * 4) / 3) };
  });

  app.get<{ Params: { id: string }; Querystring: { sprites?: string } }>("/:id/export-png", async (req, reply) => {
    const char = await storage.getById(req.params.id);
    if (!char) return notFound(reply, "Character not found");

    const built = await buildCardPngBuffer(char, undefined, { includeSprites: req.query.sprites === "1" });
    if ("limitExceeded" in built) {
      return reply.status(413).send({ error: "Sprite collection exceeds compatible PNG export limits" });
    }

    const safeName = encodeURIComponent(built.name);
    return reply
      .header("Content-Type", "image/png")
      .header("Content-Disposition", `attachment; filename="${safeName}.png"`)
      .send(built.buffer);
  });

  // ── Avatar Upload ──

  app.post<{ Params: { id: string } }>("/:id/avatar", async (req, reply) => {
    const id = PATH_SAFE_ID_RE.exec(req.params.id)?.[0];
    if (!id) return reply.status(400).send({ error: "Invalid character ID" });
    const char = await storage.getById(id);
    if (!char) return notFound(reply, "Character not found");

    const body = req.body as { avatar?: string; filename?: string; data?: unknown };
    if (!body.avatar) {
      return reply.status(400).send({ error: "No avatar data provided" });
    }

    // avatar is a base64 data URL or raw base64
    let base64 = body.avatar;
    let ext = "png";
    if (base64.startsWith("data:")) {
      const match = base64.match(/^data:image\/([\w+]+);base64,/);
      if (match?.[1]) {
        ext = match[1].replace("+xml", "");
        base64 = base64.slice(base64.indexOf(",") + 1);
      }
    }
    const imageBuffer = Buffer.from(base64, "base64");
    const imageInfo = isAllowedImageBuffer(imageBuffer, `.${ext}`);
    if (!imageInfo) return reply.status(400).send({ error: "Unsupported or invalid avatar image" });
    ext = extensionFromImageMime(imageInfo.mimeType);

    const avatarsDir = join(DATA_DIR, "avatars");
    const filename = `character-${id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const filepath = resolveInside(avatarsDir, filename);
    const avatarPath = `/api/avatars/file/${filename}`;
    try {
      await mkdir(avatarsDir, { recursive: true });
      await writeFile(filepath, imageBuffer);
      const parsedData = body.data === undefined ? {} : (updateCharacterSchema.parse({ data: body.data }).data ?? {});
      const sentExtensions = parseCharacterDataRecord(parsedData.extensions);
      // A new picture drops the crop framed for the old one, unless this request sets the crop itself.
      const characterData = Object.hasOwn(sentExtensions, "avatarCrop")
        ? parsedData
        : { ...parsedData, extensions: { ...sentExtensions, avatarCrop: null } };
      const updated = await withCardUpdateQueue(id, async () => {
        const current = await storage.getById(id);
        const currentExtensions = current ? (parseCharacterDataRecord(current.data).extensions ?? {}) : undefined;
        const refused = refusedCardExtensionWrite(currentExtensions, characterData.extensions);
        if (refused) return { refused };
        const canonicalData = withCanonicalCardExtensions(characterData, currentExtensions);
        const validatedData = await validateCharacterGalleryReferences(id, canonicalData, (imageId) =>
          characterGallery.getById(imageId),
        );
        // The first picture of a card nobody has saved since creating it (the New character window's avatar)
        // is part of creating it, not an edit worth a history entry.
        // A request that only frames the new picture (the window's default crop for a tall picture) counts as that too.
        const onlyFramesPicture =
          body.data !== undefined &&
          Object.keys(parsedData).length === 1 &&
          Object.keys(sentExtensions).length === 1 &&
          Object.hasOwn(sentExtensions, "avatarCrop");
        const firstAvatarOfNewCard =
          (body.data === undefined || onlyFramesPicture) &&
          !char.avatarPath &&
          (char.createdAt ?? "") === (char.updatedAt ?? "");
        return storage.update(id, validatedData, avatarPath, {
          versionReason: body.data === undefined ? "Avatar update" : "Character card and avatar update",
          skipVersionSnapshot: firstAvatarOfNewCard,
        });
      });
      if (!updated || "refused" in updated) {
        await removeUnattachedAvatarFile({ avatarPath });
        return updated ? reply.status(400).send({ error: updated.refused }) : notFound(reply, "Character not found");
      }
      return updated;
    } catch (error) {
      await removeUnattachedAvatarFile({ filePath: filepath });
      throw error;
    }
  });

  app.delete<{ Params: { id: string } }>("/:id/avatar", async (req, reply) => {
    const { id } = req.params;
    const char = await storage.getById(id);
    if (!char) return notFound(reply, "Character not found");

    const updated = await withCardUpdateQueue(id, () => storage.updateAvatar(id, null, { clearCrop: true }));
    return updated ?? notFound(reply, "Character not found");
  });

  // ── Personas ──

  app.get<{ Querystring: { limit?: string; offset?: string; search?: string; sort?: string } }>(
    "/personas/list",
    async (req) => {
      const page = parseLibraryPageQuery(req.query);
      if (page.hasPaging) {
        const result = await storage.listPersonasPage({
          limit: page.limit,
          offset: page.offset,
          search: page.search,
          sort: page.sort,
        });
        return { ...result, items: result.items.map(personaApi) };
      }
      return (await storage.listPersonas()).map(personaApi);
    },
  );

  // Compatibility for older clients; there is no global Persona selection.
  app.get("/personas/active", async () => null);

  app.get<{ Params: { id: string } }>("/personas/:id", async (req, reply) => {
    const persona = await storage.getPersona(req.params.id);
    if (!persona) return notFound(reply, "Persona not found");
    return personaApi(persona);
  });

  app.get<{ Params: { id: string } }>("/personas/:id/versions", async (req, reply) => {
    const persona = await storage.getPersona(req.params.id);
    if (!persona) return notFound(reply, "Persona not found");
    return storage.listPersonaVersions(req.params.id);
  });

  app.post<{ Params: { id: string; versionId: string } }>(
    "/personas/:id/versions/:versionId/restore",
    async (req, reply) => {
      let restored;
      try {
        restored = await withCardUpdateQueue(req.params.id, () =>
          storage.restorePersonaVersion(req.params.id, req.params.versionId),
        );
      } catch (error) {
        if (error instanceof UnreadableCardVersionError) return reply.status(409).send({ error: error.message });
        throw error;
      }
      if (!restored) return notFound(reply, "Persona version not found");
      return personaApi(restored);
    },
  );

  app.post("/personas", async (req, reply) => {
    const parsed = personaCreateInputSchema.safeParse(canonicalizeLegacyPersonaInput(req.body));
    if (!parsed.success)
      return reply.status(400).send({ error: "Invalid persona payload", issues: parsed.error.issues });
    const { createdAt, updatedAt, ...input } = parsed.data;
    const { name, description, extra } = encodePersonaCreate(input);
    const created = await storage.createPersona(personaWriteFromEncoded({ ...extra, name, description }), {
      timestampOverrides: normalizeTimestampOverrides({ createdAt, updatedAt }),
    });
    if (!created) return reply.status(500).send({ error: "Created persona could not be loaded" });
    return personaApi(created);
  });

  app.patch<{ Params: { id: string } }>("/personas/:id", async (req, reply) => {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return reply.status(400).send({ error: "Persona update must be a JSON object" });
    }
    const rawBody = req.body as Record<string, unknown>;
    const rawTrackerCardColors = rawBody.trackerCardColors;
    const completeReset = rawTrackerCardColors === "";
    const hasCharacterSheetImageId = Object.hasOwn(rawBody, "characterSheetImageId");
    const hasUseCharacterSheetAsReference = Object.hasOwn(rawBody, "useCharacterSheetAsReference");
    const characterSheetImageId = rawBody.characterSheetImageId;
    if (hasCharacterSheetImageId && characterSheetImageId !== null && typeof characterSheetImageId !== "string") {
      return reply.status(400).send({ error: "characterSheetImageId must be a string or null" });
    }
    let useCharacterSheetAsReference: "true" | "false" | undefined;
    if (hasUseCharacterSheetAsReference) {
      const enabled = rawBody.useCharacterSheetAsReference;
      if (typeof enabled === "boolean") useCharacterSheetAsReference = String(enabled) as "true" | "false";
      else if (enabled === "true" || enabled === "false") useCharacterSheetAsReference = enabled;
      else return reply.status(400).send({ error: "useCharacterSheetAsReference must be a boolean" });
    }

    const parsed = personaUpdateInputSchema.safeParse(canonicalizeLegacyPersonaInput(rawBody));
    if (!parsed.success)
      return reply.status(400).send({ error: "Invalid persona update", issues: parsed.error.issues });
    const body = parsed.data;
    // Labels the version snapshot this update creates, like the character PATCH route.
    const versionOptions = {
      versionSource: typeof rawBody.versionSource === "string" ? rawBody.versionSource : undefined,
      versionReason: typeof rawBody.versionReason === "string" ? rawBody.versionReason : undefined,
      skipVersionSnapshot: rawBody.skipVersionSnapshot === true,
      bumpVersion: rawBody.bumpVersion === true,
    };
    // Save version with nothing else changed still raises the number.
    if (
      Object.keys(body).length === 0 &&
      !hasCharacterSheetImageId &&
      !hasUseCharacterSheetAsReference &&
      !versionOptions.bumpVersion
    ) {
      const current = await storage.getPersona(req.params.id);
      if (!current) return notFound(reply, "Persona not found");
      return personaApi(current);
    }

    const updated = await withPersonaUpdateQueue(req.params.id, async () => {
      let galleryFields: {
        characterSheetImageId?: string | null;
        useCharacterSheetAsReference?: "true" | "false";
      } = hasUseCharacterSheetAsReference ? { useCharacterSheetAsReference } : {};
      if (hasCharacterSheetImageId) {
        const imageId = typeof characterSheetImageId === "string" ? characterSheetImageId : null;
        const image = imageId ? await personaGallery.getById(imageId) : null;
        galleryFields =
          image && image.personaId === req.params.id
            ? { ...galleryFields, characterSheetImageId: imageId }
            : { characterSheetImageId: null, useCharacterSheetAsReference: "false" };
      }
      if (!Object.hasOwn(body, "trackerCardColors") || completeReset) {
        return storage.updatePersona(
          req.params.id,
          personaWriteFromEncoded({ ...encodePersonaUpdate(body), ...galleryFields }),
          versionOptions,
        );
      }
      const current = await storage.getPersona(req.params.id);
      if (!current) return null;
      const trackerCardColors = isTrackerCardClear(body.trackerCardColors)
        ? buildTrackerCardPortraitClear(flatPersonaRow(current).trackerCardColors)
        : mergePersonaTrackerCardColors(
            flatPersonaRow(current).trackerCardColors,
            body.trackerCardColors as Record<string, unknown>,
          );
      return storage.updatePersona(
        req.params.id,
        personaWriteFromEncoded({ ...encodePersonaUpdate({ ...body, trackerCardColors }), ...galleryFields }),
        versionOptions,
      );
    });
    if (!updated) return notFound(reply, "Persona not found");
    return personaApi(updated);
  });

  app.patch<{ Params: { id: string } }>("/personas/:id/tracker-card-colors", async (req, reply) => {
    const write = parseTrackerCardColorsWrite(req.body);
    if ("error" in write) return reply.status(400).send(write);
    const updated = await withCardUpdateQueue(req.params.id, async () => {
      const current = await storage.getPersona(req.params.id);
      if (!current) return null;
      const next = applyTrackerCardColorsWrite(flatPersonaRow(current).trackerCardColors, write);
      return storage.updatePersona(
        req.params.id,
        personaWriteFromEncoded({ trackerCardColors: JSON.stringify(next) }),
        { skipVersionSnapshot: true },
      );
    });
    if (!updated) return notFound(reply, "Persona not found");
    return personaApi(updated);
  });

  app.post<{ Params: { id: string } }>("/personas/:id/avatar", async (req, reply) => {
    const body = req.body as { avatar?: string; filename?: string };
    if (!body.avatar) return reply.status(400).send({ error: "No avatar data" });
    let base64 = body.avatar;
    let hintedExt = ".png";
    if (base64.startsWith("data:")) {
      const match = base64.match(/^data:image\/([\w+]+);base64,/);
      if (match?.[1]) hintedExt = `.${match[1].replace("+xml", "")}`;
    }
    if (base64.includes(",")) base64 = base64.split(",")[1]!;
    const imageBuffer = Buffer.from(base64, "base64");
    const imageInfo = isAllowedImageBuffer(imageBuffer, hintedExt);
    if (!imageInfo) return reply.status(400).send({ error: "Unsupported or invalid avatar image" });
    if (!(await storage.getPersona(req.params.id))) {
      return notFound(reply, "Persona not found");
    }
    const filename = `persona-${req.params.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${imageInfo.ext}`;
    const avatarsDir = join(DATA_DIR, "avatars");
    const avatarPath = `/api/avatars/file/${filename}`;
    try {
      await mkdir(avatarsDir, { recursive: true });
      const filepath = resolveInside(avatarsDir, filename);
      await writeFile(filepath, imageBuffer);
      const updated = await withPersonaUpdateQueue(req.params.id, () =>
        storage.updatePersona(req.params.id, personaWriteFromEncoded({ avatarPath, avatarCrop: "" }), {
          versionReason: "Avatar update",
        }),
      );
      if (!updated) {
        await removeUnattachedAvatarFile({ avatarPath });
        return notFound(reply, "Persona not found");
      }
      return personaApi(updated);
    } catch (error) {
      await removeUnattachedAvatarFile({ avatarPath });
      throw error;
    }
  });

  app.delete<{ Params: { id: string } }>("/personas/:id/avatar", async (req, reply) => {
    // ponytail: clear the card reference and retain files for frozen chat identities.
    // Reclaim them only after checking current, historical and trashed references.
    const updated = await withPersonaUpdateQueue(req.params.id, () =>
      storage.updatePersona(req.params.id, personaWriteFromEncoded({ avatarPath: null, avatarCrop: "" }), {
        versionReason: "Avatar removal",
      }),
    );
    if (!updated) return notFound(reply, "Persona not found");
    return personaApi(updated);
  });

  app.put("/personas/:id/activate", async (_req, reply) =>
    reply
      .status(410)
      .send({ error: "Global active personas have been retired. Select a persona in the chat instead." }),
  );

  app.delete<{ Params: { id: string } }>("/personas/:id", async (req, reply) => {
    const { id } = req.params;
    if (isUnsafePathSegment(id)) {
      return reply.status(400).send({ error: "Invalid persona id" });
    }
    return deleteCard(id, reply, "persona");
  });

  // ── Persona Duplicate ──
  app.post<{ Params: { id: string } }>("/personas/:id/duplicate", async (req, reply) => {
    const result = await storage.duplicatePersona(req.params.id);
    if (!result) return notFound(reply, "Persona not found");
    return personaApi(result);
  });

  // ── Persona Export ──

  app.get<{ Params: { id: string }; Querystring: { format?: ExportFormat } }>(
    "/personas/:id/export",
    async (req, reply) => {
      const persona = await storage.getPersona(req.params.id);
      if (!persona) return notFound(reply, "Persona not found");
      return sendPersonaExport(persona, req.query.format === "compatible", reply);
    },
  );

  app.post("/personas/export-bulk", async (req, reply) => {
    const {
      ids,
      format = "native",
      includeSprites = false,
    } = req.body as { ids?: string[]; format?: CardBulkExportFormat; includeSprites?: boolean };
    if (!Array.isArray(ids) || ids.length === 0) {
      return reply.status(400).send({ error: "ids array is required" });
    }

    const personas = [];
    for (const id of ids) {
      const persona = await storage.getPersona(id);
      if (persona) personas.push(persona);
    }
    if (personas.length === 0) {
      return notFound(reply, "No personas found for the provided ids");
    }

    // Each file, and each image inside it, is read only as the ZIP is sent (#7115).
    const exportBudget = { remainingBytes: LOREBOOK_EXPORT_IMAGE_MAX_BYTES };
    const files = (async function* () {
      for (const [index, persona] of personas.entries()) {
        yield await personaExportFile(persona, index, format, exportBudget, null, includeSprites === true);
      }
    })();
    const zipPrefix =
      format === "compatible-png" ? "compatible-png" : format === "compatible" ? "compatible" : "marinara";

    return reply
      .header("Content-Type", "application/zip")
      .header("Content-Disposition", `attachment; filename="${zipPrefix}-personas.zip"`)
      .send(streamExportZip(files));
  });

  // ── Character Groups ──

  app.get<{ Querystring: { library?: string } }>("/groups/list", async (req, reply) => {
    const library = readLibraryQuery(req.query.library, reply);
    if (!library) return reply;
    return storage.listGroups({ library });
  });

  app.get<{ Params: { id: string } }>("/groups/:id", async (req, reply) => {
    const group = await storage.getGroupById(req.params.id);
    if (!group) return notFound(reply, "Group not found");
    return group;
  });

  app.post("/groups", async (req) => {
    const input = createGroupSchema.parse(req.body);
    return storage.createGroup(input.name, input.description ?? "", input.characterIds ?? [], input.parentId ?? null);
  });

  app.patch<{ Params: { id: string } }>("/groups/:id", async (req) => {
    const input = updateGroupSchema.parse(req.body);
    return storage.updateGroup(req.params.id, input);
  });

  app.delete<{ Params: { id: string } }>("/groups/:id", async (req, reply) => {
    await storage.removeGroup(req.params.id);
    return reply.status(204).send();
  });

  // ── Persona Groups ──

  app.get("/persona-groups/list", async () => {
    return storage.listPersonaGroups();
  });

  app.get<{ Params: { id: string } }>("/persona-groups/:id", async (req, reply) => {
    const group = await storage.getPersonaGroupById(req.params.id);
    if (!group) return notFound(reply, "Persona group not found");
    return group;
  });

  app.post("/persona-groups", async (req) => {
    const input = createPersonaGroupSchema.parse(req.body);
    return storage.createPersonaGroup(
      input.name,
      input.description ?? "",
      input.personaIds ?? [],
      input.parentId ?? null,
    );
  });

  app.patch<{ Params: { id: string } }>("/persona-groups/:id", async (req) => {
    const input = updatePersonaGroupSchema.parse(req.body);
    return storage.updatePersonaGroup(req.params.id, input);
  });

  app.delete<{ Params: { id: string } }>("/persona-groups/:id", async (req, reply) => {
    await storage.removePersonaGroup(req.params.id);
    return reply.status(204).send();
  });
}

// ── PNG helpers ──

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** Create a minimal 1×1 transparent PNG (for characters without avatars). */
export function createMinimalPng(): Buffer {
  // IHDR chunk data: 1×1, 8-bit RGBA
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(1, 0); // width
  ihdrData.writeUInt32BE(1, 4); // height
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 6; // color type (RGBA)
  ihdrData[10] = 0; // compression
  ihdrData[11] = 0; // filter
  ihdrData[12] = 0; // interlace

  // IDAT: deflate-compressed scanline (filter byte 0 + 4 zero bytes for transparent pixel)
  // Pre-computed deflate of [0, 0, 0, 0, 0]
  const idatData = Buffer.from([0x78, 0x01, 0x62, 0x60, 0x60, 0x60, 0x60, 0x00, 0x00, 0x00, 0x05, 0x00, 0x01]);

  const chunks: Buffer[] = [
    PNG_SIGNATURE,
    buildChunk("IHDR", ihdrData),
    buildChunk("IDAT", idatData),
    buildChunk("IEND", Buffer.alloc(0)),
  ];
  return Buffer.concat(chunks);
}

/** Build a single PNG chunk (length + type + data + CRC). */
function buildChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcInput) >>> 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}

function readPngTextKeyword(chunkType: string, chunkData: Buffer): string | null {
  // zTXt keywords sit at the same null-terminated position; without it, a
  // re-exported Character Tavern card would keep stale compressed chara data
  // alongside the freshly injected tEXt chunk.
  if (chunkType !== "tEXt" && chunkType !== "iTXt" && chunkType !== "zTXt") return null;

  const nullIdx = chunkData.indexOf(0);
  if (nullIdx <= 0) return null;
  return chunkData.subarray(0, nullIdx).toString("latin1");
}

/** Inject a tEXt chunk into an existing PNG buffer, right before the first IDAT. */
export function injectTextChunk(png: Buffer, keyword: string, text: string): Buffer {
  // Validate PNG signature
  if (png.subarray(0, 8).compare(PNG_SIGNATURE) !== 0) {
    throw new Error("Invalid PNG signature");
  }

  // Build the tEXt chunk: keyword\0text
  const textData = Buffer.concat([Buffer.from(keyword, "latin1"), Buffer.from([0]), Buffer.from(text, "latin1")]);
  const textChunk = buildChunk("tEXt", textData);

  // Walk chunks, insert before first IDAT
  const parts: Buffer[] = [PNG_SIGNATURE];
  let offset = 8;
  let inserted = false;

  while (offset < png.length) {
    const chunkLen = png.readUInt32BE(offset);
    const chunkType = png.subarray(offset + 4, offset + 8).toString("ascii");
    const totalChunkSize = 4 + 4 + chunkLen + 4; // length + type + data + crc
    const chunkBuf = png.subarray(offset, offset + totalChunkSize);
    const chunkData = png.subarray(offset + 8, offset + 8 + chunkLen);
    const embeddedKeyword = readPngTextKeyword(chunkType, chunkData);

    if (embeddedKeyword && CHARACTER_CARD_PNG_KEYWORDS.has(embeddedKeyword)) {
      offset += totalChunkSize;
      continue;
    }

    if (chunkType === "IDAT" && !inserted) {
      parts.push(textChunk);
      inserted = true;
    }
    parts.push(chunkBuf);
    offset += totalChunkSize;
  }

  // If no IDAT found (shouldn't happen), append before end
  if (!inserted) {
    parts.splice(parts.length - 1, 0, textChunk);
  }

  return Buffer.concat(parts);
}

/** CRC-32 as used by PNG (ISO 3309 / ITU-T V.42). */
function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i]!;
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
