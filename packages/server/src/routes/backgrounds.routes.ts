import type { FastifyInstance, FastifyReply } from "fastify";
import { existsSync, mkdirSync, readdirSync, unlinkSync, renameSync, statSync, readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join, extname, basename, parse as parsePath } from "node:path";
import { z } from "zod";
import { DATA_DIR } from "../utils/data-dir.js";
import { dataPath } from "../platform/data-layout.js";
import { logDebugOverride } from "../lib/logger.js";
import { isDebugAgentsEnabled } from "../config/runtime-config.js";
import { buildAssetManifest, GAME_ASSETS_DIR, getAssetManifest } from "../services/game/asset-manifest.service.js";
import {
  moveBackgroundAssignment,
  pruneBackgroundLibraryOrganization,
  readBackgroundLibraryOrganization,
  removeBackgroundFolder,
  writeBackgroundLibraryOrganization,
  type BackgroundLibraryOrganization,
} from "../services/background-library-organization.js";
import {
  readBackgroundMeta,
  readBackgroundMetaForUpdate,
  writeBackgroundMeta,
} from "../services/background-library-meta.js";
import { assertInsideDir, isAllowedImageBuffer, resolveInside } from "../utils/security.js";
import { sendValidatedMediaFile, validateImageAssetFile } from "../utils/media-file-security.js";
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import {
  forgetBackgroundPictures,
  libraryPictureSearchStatus,
  moveBackgroundPictures,
  pauseBackgroundPictureReading,
  readBackgroundPictures,
  SAME_PICTURE_SIMILARITY,
  setPictureReadingMode,
  searchLibraryBackgroundsByPicture,
  similarLibraryBackgrounds,
} from "../services/generation/background-picture-ranking.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createGameStateStorage } from "../services/storage/game-state.storage.js";
import { createPromptOverridesStorage } from "../services/storage/prompt-overrides.storage.js";
import {
  buildBackgroundProviderPrompt,
  generateChatBackground,
  replacedGeneratedChatBackgroundPath,
  chatBackgroundWindowMaskPath,
  chatBackgroundPainted,
  chatBackgroundPlainPicture,
  normalizeChatBackgroundName,
  isChatBackgroundWeatherVersion,
  isChatBackgroundVersionOnly,
  removeChatBackgroundVersionsOf,
  renameChatBackgroundVersionsOf,
  chatBackgroundScenePrompt,
  chatBackgroundPlaceWords,
  existingChatBackgroundVersion,
  chatBackgroundVersionParts,
  generateChatBackgroundWeatherVersion,
  generateChatBackgroundWindowMask,
  saveUploadedChatBackgroundVersion,
  turnOffChatBackgroundWindowMask,
  type ChatBackgroundGenRequest,
} from "../services/game/game-asset-generation.js";
import {
  resolveConnectionImageDefaults,
  resolveConnectionImageQuality,
} from "../services/image/image-generation-defaults.js";
import { loadImageGenerationUserSettings } from "../services/image/image-generation-settings.js";
import { imageConnectionTakesReferencePicture } from "../services/image/image-generation.js";
import { resolveImagePromptReviewSize } from "../services/image/image-prompt-review.js";
import { parseThumbnailWidth, resolveThumbPath } from "../services/image/image-thumbnail.js";
import { resolveImageConnectionFallback } from "../services/generation/media-connection-fallback.js";
import {
  BACKGROUND_TIME_VERSIONS,
  BACKGROUND_WEATHER_VERSIONS,
  parseBackgroundWeatherVersionName,
  resolveGameSetupArtStylePrompt,
  sceneShelter,
} from "@marinara-engine/shared";
import { parseJsonRecord, trimmedStringOrNull } from "../utils/large-json.js";
import { isBundledBackgroundFile } from "../platform/seed-backgrounds.js";
import { notFound } from "../utils/not-found.js";

const BG_DIR = dataPath(DATA_DIR, "backgrounds");

// Ensure directory exists
function ensureDir() {
  if (!existsSync(BG_DIR)) {
    mkdirSync(BG_DIR, { recursive: true });
  }
}

interface BgMeta {
  tags: string[];
}
type MetaMap = Record<string, BgMeta>;

export function normalizeBackgroundMeta(value: unknown): MetaMap {
  const meta = Object.create(null) as MetaMap;
  if (!value || typeof value !== "object" || Array.isArray(value)) return meta;

  for (const [filename, entry] of Object.entries(value)) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const tags = (entry as { tags?: unknown }).tags;
    if (!Array.isArray(tags)) continue;
    meta[filename] = { tags: tags.filter((tag): tag is string => typeof tag === "string") };
  }
  return meta;
}

function readMeta(): MetaMap {
  ensureDir();
  return normalizeBackgroundMeta(readBackgroundMeta(BG_DIR));
}

function readMetaForUpdate(): MetaMap {
  ensureDir();
  return normalizeBackgroundMeta(readBackgroundMetaForUpdate(BG_DIR));
}

const writeMeta = (meta: MetaMap) => writeBackgroundMeta(BG_DIR, meta);

const readOrganization = () => readBackgroundLibraryOrganization(BG_DIR);
const writeOrganization = (organization: BackgroundLibraryOrganization) =>
  writeBackgroundLibraryOrganization(BG_DIR, organization);

/** Every background id the library can currently show, so organization writes can't reference ghosts. */
function knownBackgroundIds(): Set<string> {
  ensureDir();
  const userIds = readdirSync(BG_DIR)
    .filter((filename) => ALLOWED_EXTS.has(extname(filename).toLowerCase()))
    .map((filename) => `user:${filename}`);
  const gameIds = (getAssetManifest().byCategory.backgrounds ?? [])
    .filter((entry) => !entry.path.startsWith("__user_bg__/"))
    .map((entry) => `game:${entry.tag}`);
  return new Set([...userIds, ...gameIds]);
}

function fileSize(filePath: string): number {
  try {
    return statSync(filePath).size;
  } catch {
    return -1;
  }
}

function fileCreatedAt(filePath: string): string {
  try {
    const stats = statSync(filePath);
    const timestamp = stats.birthtimeMs > 0 ? stats.birthtime : stats.mtime;
    return timestamp.toISOString();
  } catch {
    return new Date(0).toISOString();
  }
}

const ALLOWED_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);
const BACKGROUND_UPLOAD_MAX_BYTES = 20 * 1024 * 1024;
const SCENE_BACKGROUND_MODES = new Set(["roleplay", "game"]);

const generateSceneBackgroundSchema = z.object({
  chatId: z.string().min(1),
  sceneDescription: z.string().min(1).max(1200),
  locationSlug: z.string().max(180).optional(),
  reason: z.string().max(300).optional(),
  force: z.boolean().optional().default(false),
  promptOverrides: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        prompt: z.string().min(1).max(7000),
        negativePrompt: z.string().max(7000).optional(),
      }),
    )
    .max(1)
    .optional(),
  debugMode: z.boolean().optional().default(false),
});

const backgroundFolderNameSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

const backgroundAssignmentSchema = z.object({
  backgroundId: z.string().trim().min(1).max(500),
  folderId: z.string().trim().min(1).max(100).nullable(),
});

const backgroundFavoriteSchema = z.object({
  backgroundId: z.string().trim().min(1).max(500),
  favorite: z.boolean(),
});

/** Sanitise a filename: keep alphanumeric, spaces, hyphens, underscores, dots. */
function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9 _.\-]/g, "").trim();
}

/** Given a desired filename, return a unique filename that doesn't collide with existing files. */
function uniqueFilename(desired: string): string {
  if (!existsSync(join(BG_DIR, desired))) return desired;
  const { name, ext } = parsePath(desired);
  let i = 2;
  while (existsSync(join(BG_DIR, `${name}_${i}${ext}`))) i++;
  return `${name}_${i}${ext}`;
}

/** A file named `desired` (or `desired_2`, `desired_3`, …) with exactly these bytes, if there is one. */
function findSameBackground(desired: string, bytes: Buffer): string | null {
  const { name, ext } = parsePath(desired);
  const candidates = [desired];
  for (let i = 2; i < 50; i++) candidates.push(`${name}_${i}${ext}`);
  for (const candidate of candidates) {
    const path = join(BG_DIR, candidate);
    if (!existsSync(path)) continue;
    try {
      if (statSync(path).size !== bytes.length) continue;
      if (readFileSync(path).equals(bytes)) return candidate;
    } catch {
      /* unreadable: treat as different */
    }
  }
  return null;
}

function encodeAssetPath(path: string): string {
  return path
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

async function readIllustratorImageConnectionId(
  agents: ReturnType<typeof createAgentsStorage>,
): Promise<string | null> {
  const agent = await agents.getByType("illustrator");
  return trimmedStringOrNull(parseJsonRecord(agent?.settings).imageConnectionId);
}

async function resolveSceneBackgroundImageConnection(
  connections: ReturnType<typeof createConnectionsStorage>,
  agents: ReturnType<typeof createAgentsStorage>,
  mode: string,
  metadata: Record<string, unknown>,
) {
  const candidates: string[] = [];
  const pushCandidate = (id: string | null) => {
    if (id && !candidates.includes(id)) candidates.push(id);
  };

  if (mode === "game") {
    pushCandidate(trimmedStringOrNull(metadata.gameImageConnectionId));
  } else {
    pushCandidate(trimmedStringOrNull(metadata.illustratorImageConnectionId));
  }
  pushCandidate(await readIllustratorImageConnectionId(agents));

  for (const id of candidates) {
    const conn = await connections.getWithKey(id);
    if (conn?.provider === "image_generation") return conn;
  }

  return connections.getDefaultForImageGeneration();
}

const WEATHER_ART_CONNECTION_ERRORS = {
  "no-connection": "Choose an image connection for the Illustrator agent, or mark one as the default image connection.",
  "no-reference": "The Illustrator image connection can't start from a picture, so it can't remake this one.",
} as const;

/** The image connection that makes a chat's weather and time of day versions, or why there is none. */
async function resolveWeatherArtConnection(
  db: FastifyInstance["db"],
  mode: unknown,
  metadata: Record<string, unknown>,
) {
  const connection = await resolveSceneBackgroundImageConnection(
    createConnectionsStorage(db),
    createAgentsStorage(db),
    String(mode ?? ""),
    metadata,
  );
  if (!connection) return { connection: null, error: "no-connection" as const };
  if (
    !imageConnectionTakesReferencePicture({
      source: (connection as any).imageGenerationSource || connection.model || "",
      baseUrl: connection.baseUrl || "https://image.pollinations.ai",
      serviceHint: connection.imageService || (connection as any).imageGenerationSource || "",
      model: connection.model || "",
      comfyWorkflow: connection.comfyuiWorkflow || undefined,
    })
  ) {
    return { connection: null, error: "no-reference" as const };
  }
  return { connection, error: null };
}

/** Every chat whose background is one of the renamed files now names the file's new name. */
async function pointChatsAtRenamedBackgrounds(
  chats: ReturnType<typeof createChatsStorage>,
  renamed: ReadonlyMap<string, string>,
): Promise<void> {
  const fileUrl = (name: string) => `/api/backgrounds/file/${encodeURIComponent(name)}`;
  const newName = (value: unknown): string | null => {
    const current = trimmedStringOrNull(value);
    if (!current) return null;
    for (const [from, to] of renamed) {
      if (current === from) return to;
      if (current === fileUrl(from)) return fileUrl(to);
    }
    return null;
  };
  for (const chat of await chats.listIncludingTrashed()) {
    if (!newName(parseJsonRecord(chat.metadata).background)) continue;
    await chats.patchMetadata(
      chat.id,
      (current) => {
        const next = newName(current.background);
        return next ? { background: next } : {};
      },
      { touchUpdatedAt: false },
    );
  }
}

function backgroundTagForFilename(filename: string): string {
  return `backgrounds:user:${parsePath(filename).name}`;
}

function sceneBackgroundPromptReviewId(input: { chatId: string; locationSlug?: string; reason?: string }): string {
  const suffix = input.locationSlug?.trim() || input.reason?.trim() || "current-scene";
  return `background:${input.chatId}:${suffix}`.slice(0, 200);
}

export async function backgroundsRoutes(app: FastifyInstance) {
  // List all backgrounds (includes tags)
  app.get("/", async () => {
    ensureDir();
    const meta = readMeta();
    const organization = readOrganization();
    const favorites = new Set(organization.favorites);
    const files = readdirSync(BG_DIR).filter((f) => {
      const ext = extname(f).toLowerCase();
      return ALLOWED_EXTS.has(ext);
    });
    // Versions of one picture share their plain picture; look it up once per list.
    const plainPictures = new Map<string, string | null>();
    const plainPictureOf = (filename: string): string | null => {
      const { baseStem, ext } = parseBackgroundWeatherVersionName(filename);
      const key = `${baseStem}.${ext}`;
      if (!plainPictures.has(key)) plainPictures.set(key, chatBackgroundPlainPicture(filename));
      return plainPictures.get(key) ?? null;
    };
    const userBackgrounds = files.map((filename) => {
      const id = `user:${filename}`;
      return {
        id,
        filename,
        url: `/api/backgrounds/file/${encodeURIComponent(filename)}`,
        tags: meta[filename]?.tags ?? [],
        source: "user" as const,
        // One of the pictures Marinara ships: the picker labels it "Built-in" rather than "My upload".
        ...(isBundledBackgroundFile(filename, fileSize(join(BG_DIR, filename))) ? { builtIn: true } : {}),
        editable: true,
        deletable: true,
        renameable: true,
        createdAt: fileCreatedAt(join(BG_DIR, filename)),
        folderId: organization.assignments[id] ?? null,
        favorite: favorites.has(id),
        // A weather or time of day version names its plain picture (a library file or a gallery address), so the
        // Library can show it under that picture.
        ...(isChatBackgroundWeatherVersion(filename) ? { versionOf: plainPictureOf(filename) } : {}),
      };
    });

    const gameAssetBackgrounds = (getAssetManifest().byCategory.backgrounds ?? [])
      .filter((entry) => !entry.path.startsWith("__user_bg__/"))
      .map((entry) => {
        const id = `game:${entry.tag}`;
        return {
          id,
          filename: `${entry.name}${entry.ext}`,
          url: `/api/game-assets/file/${encodeAssetPath(entry.path)}`,
          tags: entry.subcategory ? [entry.subcategory] : [],
          source: "game_asset" as const,
          tag: entry.tag,
          editable: false,
          deletable: false,
          renameable: false,
          createdAt: fileCreatedAt(join(GAME_ASSETS_DIR, entry.path)),
          folderId: organization.assignments[id] ?? null,
          favorite: favorites.has(id),
        };
      });

    return [...userBackgrounds, ...gameAssetBackgrounds];
  });

  // List all unique tags (for autocomplete)
  app.get("/tags", async () => {
    const meta = readMeta();
    const tagSet = new Set<string>();
    for (const entry of Object.values(meta)) {
      for (const t of entry.tags) tagSet.add(t);
    }
    for (const entry of getAssetManifest().byCategory.backgrounds ?? []) {
      if (!entry.path.startsWith("__user_bg__/") && entry.subcategory) tagSet.add(entry.subcategory);
    }
    return [...tagSet].sort();
  });

  // Finding library backgrounds by what their pictures show (an Embeddings model that reads pictures, such as Nemotron).
  app.get("/picture-search/status", async () => libraryPictureSearchStatus(app.db));

  app.get("/picture-search", async (req) => {
    const parsed = z.object({ q: z.string().trim().min(1).max(300) }).safeParse(req.query);
    if (!parsed.success) return { matches: [] };
    return { matches: await searchLibraryBackgroundsByPicture(app.db, parsed.data.q) };
  });

  app.get("/picture-search/similar/:filename", async (req, reply) => {
    const filename = basename((req.params as { filename: string }).filename);
    const matches = await similarLibraryBackgrounds(app.db, filename, 12);
    if (!matches) return reply.status(409).send({ error: "This picture has not been read yet" });
    return {
      matches: matches.map((match) => ({ ...match, samePicture: match.score >= SAME_PICTURE_SIMILARITY })),
    };
  });

  // Read pictures now (all, a folder's or one), pause, and whether new pictures are read without asking.
  app.post("/picture-search/read", async (req, reply) => {
    const parsed = z
      .object({ filenames: z.array(z.string().min(1).max(500)).max(5000).nullable().optional() })
      .safeParse(req.body ?? {});
    if (!parsed.success) return reply.status(400).send({ error: "Invalid picture list" });
    const filenames = parsed.data.filenames?.map((filename) => basename(filename)) ?? null;
    if (!(await readBackgroundPictures(app.db, filenames))) {
      return reply.status(409).send({ error: "The Embeddings model does not read pictures" });
    }
    return { ok: true };
  });

  app.post("/picture-search/pause", async () => {
    pauseBackgroundPictureReading();
    return { ok: true };
  });

  app.put("/picture-search/mode", async (req, reply) => {
    const parsed = z.object({ mode: z.enum(["auto", "ask"]) }).safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "mode must be auto or ask" });
    await setPictureReadingMode(parsed.data.mode);
    return { mode: parsed.data.mode };
  });

  app.get("/folders", async () => readOrganization().folders);

  app.post("/folders", async (req, reply) => {
    const parsed = backgroundFolderNameSchema.safeParse(req.body);
    if (!parsed.success)
      return reply.status(400).send({ error: "Folder name is required and must be 80 characters or fewer" });
    const organization = readOrganization();
    const now = new Date().toISOString();
    const folder = { id: crypto.randomUUID(), name: parsed.data.name, createdAt: now, updatedAt: now };
    organization.folders.push(folder);
    writeOrganization(organization);
    return folder;
  });

  app.patch("/folders/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = backgroundFolderNameSchema.safeParse(req.body);
    if (!parsed.success)
      return reply.status(400).send({ error: "Folder name is required and must be 80 characters or fewer" });
    const organization = readOrganization();
    const folder = organization.folders.find((candidate) => candidate.id === id);
    if (!folder) return notFound(reply, "Folder not found");
    folder.name = parsed.data.name;
    folder.updatedAt = new Date().toISOString();
    writeOrganization(organization);
    return folder;
  });

  app.delete("/folders/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const organization = readOrganization();
    if (!organization.folders.some((folder) => folder.id === id)) {
      return notFound(reply, "Folder not found");
    }
    writeOrganization(removeBackgroundFolder(organization, id));
    return { success: true };
  });

  app.patch("/organization", async (req, reply) => {
    const parsed = backgroundAssignmentSchema.safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "A valid backgroundId and folderId are required" });
    const organization = readOrganization();
    if (parsed.data.folderId && !organization.folders.some((folder) => folder.id === parsed.data.folderId)) {
      return notFound(reply, "Folder not found");
    }

    const knownIds = knownBackgroundIds();
    if (!knownIds.has(parsed.data.backgroundId)) {
      return notFound(reply, "Background not found");
    }

    if (parsed.data.folderId) organization.assignments[parsed.data.backgroundId] = parsed.data.folderId;
    else delete organization.assignments[parsed.data.backgroundId];
    writeOrganization(pruneBackgroundLibraryOrganization(organization, knownIds));
    return { success: true, folderId: parsed.data.folderId };
  });

  app.patch("/favorite", async (req, reply) => {
    const parsed = backgroundFavoriteSchema.safeParse(req.body);
    if (!parsed.success)
      return reply.status(400).send({ error: "A valid backgroundId and favorite flag are required" });
    const knownIds = knownBackgroundIds();
    if (!knownIds.has(parsed.data.backgroundId)) {
      return notFound(reply, "Background not found");
    }

    const organization = readOrganization();
    const favorites = new Set(organization.favorites);
    if (parsed.data.favorite) favorites.add(parsed.data.backgroundId);
    else favorites.delete(parsed.data.backgroundId);
    writeOrganization(pruneBackgroundLibraryOrganization({ ...organization, favorites: [...favorites] }, knownIds));
    return { success: true, favorite: parsed.data.favorite };
  });

  // Upload a new background (preserves original filename)
  app.post("/upload", async (req, reply) => {
    ensureDir();
    const data = await req.file({ limits: { fileSize: BACKGROUND_UPLOAD_MAX_BYTES } });
    if (!data) {
      return reply.status(400).send({ error: "No file uploaded" });
    }

    const ext = extname(data.filename).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return reply.status(400).send({ error: `Unsupported file type: ${ext}` });
    }

    // Use the original filename (sanitised) instead of a UUID
    const sanitized = sanitizeFilename(basename(data.filename));
    let buffer: Buffer;
    try {
      buffer = await data.toBuffer();
    } catch (err) {
      if ((err as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
        return reply.status(413).send({ error: "Background image is too large" });
      }
      throw err;
    }
    if (!isAllowedImageBuffer(buffer, ext)) {
      return reply.status(400).send({ error: "Unsupported or invalid image file" });
    }
    // ?dedupe=1 (a theme's backgrounds, installed again on update): the same picture under the same
    // name, or a numbered copy of it, is already in the gallery, so it isn't added a second time.
    if (sanitized && (req.query as { dedupe?: string } | undefined)?.dedupe === "1") {
      const existing = findSameBackground(sanitized, buffer);
      if (existing) {
        return {
          success: true,
          duplicate: true,
          filename: existing,
          url: `/api/backgrounds/file/${encodeURIComponent(existing)}`,
          tags: readMeta()[existing]?.tags ?? [],
        };
      }
    }
    const safeName = sanitized ? uniqueFilename(sanitized) : uniqueFilename(`background${ext}`);
    const filePath = assertInsideDir(BG_DIR, join(BG_DIR, safeName));
    // Fail before saving the picture if meta.json exists but cannot be read; read again after the write, so no other
    // change can land between this read and the metadata write.
    readMetaForUpdate();
    await writeFile(filePath, buffer);

    // Store metadata
    const meta = readMetaForUpdate();
    meta[safeName] = { tags: [] };
    writeMeta(meta);

    // Rebuild game asset manifest so scene analysis picks up new backgrounds
    buildAssetManifest();

    return {
      success: true,
      filename: safeName,
      url: `/api/backgrounds/file/${encodeURIComponent(safeName)}`,
      tags: [],
    };
  });

  async function resolveSceneBackgroundRequest(
    input: z.infer<typeof generateSceneBackgroundSchema>,
    reply: FastifyReply,
  ) {
    const debugOverrideEnabled = input.debugMode === true || isDebugAgentsEnabled();
    const debugLog = (message: string, ...args: any[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(input.chatId);
    if (!chat) return { response: notFound(reply, "Chat not found") };

    const mode = String(chat.mode ?? "");
    if (!SCENE_BACKGROUND_MODES.has(mode)) {
      return {
        response: reply
          .status(400)
          .send({ error: "Scene background generation is available in Roleplay and Game modes." }),
      };
    }

    const metadata = parseJsonRecord(chat.metadata);
    const connections = createConnectionsStorage(app.db);
    const agents = createAgentsStorage(app.db);
    const imgConn = await resolveSceneBackgroundImageConnection(connections, agents, mode, metadata);
    if (!imgConn) {
      return {
        response: reply.status(400).send({
          error:
            "Choose an image generation connection for the Illustrator agent, or mark one as the default image connection.",
        }),
      };
    }

    const setupConfig = parseJsonRecord(metadata.gameSetupConfig);
    const gameState =
      mode === "game"
        ? await createGameStateStorage(app.db)
            .getLatest(input.chatId)
            .catch(() => null)
        : null;
    const imageSettings = await loadImageGenerationUserSettings(app.db);
    const imageFallback = await resolveImageConnectionFallback(connections, imgConn.id);
    const styleProfileId =
      trimmedStringOrNull(setupConfig.imageStyleProfileId) ?? trimmedStringOrNull(metadata.imageStyleProfileId);
    const locationSlug = input.locationSlug?.trim() || input.reason?.trim() || chat.name || "current-scene";
    const promptOverride = (input.promptOverrides ?? []).find(
      (item) => item.id === sceneBackgroundPromptReviewId(input),
    );

    return {
      context: {
        chat,
        metadata,
        mode,
        imageSettings,
        imageFallback,
        imgConn,
        gameState,
        setupConfig,
        styleProfileId,
        locationSlug,
        promptOverride,
        debugLog,
        debugMode: debugOverrideEnabled,
      },
    };
  }

  app.post("/generate-scene/preview", async (req, reply) => {
    const input = generateSceneBackgroundSchema.parse(req.body);
    const resolved = await resolveSceneBackgroundRequest(input, reply);
    if ("response" in resolved) return resolved.response;
    const { context } = resolved;

    const compiled = await buildBackgroundProviderPrompt({
      chatId: input.chatId,
      locationSlug: context.locationSlug,
      sceneDescription: input.sceneDescription.trim(),
      genre: trimmedStringOrNull(context.setupConfig.genre) ?? undefined,
      setting: trimmedStringOrNull(context.setupConfig.setting) ?? undefined,
      currentLocation: context.gameState?.location ?? null,
      currentWeather: context.gameState?.weather ?? null,
      currentTimeOfDay: context.gameState?.time ?? null,
      worldOverview: trimmedStringOrNull(context.metadata.gameWorldOverview),
      artStyle: resolveGameSetupArtStylePrompt(context.setupConfig) || undefined,
      imgModel: context.imgConn.model || "",
      imgBaseUrl: context.imgConn.baseUrl || "https://image.pollinations.ai",
      imgApiKey: context.imgConn.apiKey || "",
      imgSource: (context.imgConn as any).imageGenerationSource || context.imgConn.model || "",
      imgService: context.imgConn.imageService || (context.imgConn as any).imageGenerationSource || "",
      imgEndpointId: context.imgConn.imageEndpointId || undefined,
      imgComfyWorkflow: context.imgConn.comfyuiWorkflow || undefined,
      imgDefaults: resolveConnectionImageDefaults(context.imgConn),
      imgQuality: resolveConnectionImageQuality(context.imgConn),
      imgFallback: context.imageFallback,
      styleProfiles: context.imageSettings.styleProfiles,
      styleProfileId: context.styleProfileId,
      promptOverridesStorage: createPromptOverridesStorage(app.db),
      size: context.imageSettings.background,
      promptOverride: context.promptOverride?.prompt,
      negativePromptOverride: context.promptOverride?.negativePrompt,
    });
    const previewSize = resolveImagePromptReviewSize({
      connection: context.imgConn,
      prompt: compiled.prompt,
      width: context.imageSettings.background.width,
      height: context.imageSettings.background.height,
      imageDefaults: resolveConnectionImageDefaults(context.imgConn),
    });

    return {
      items: [
        {
          id: sceneBackgroundPromptReviewId(input),
          kind: "background",
          title: "Scene background",
          prompt: compiled.prompt,
          negativePrompt: compiled.negativePrompt,
          width: previewSize.width,
          height: previewSize.height,
        },
      ],
    };
  });

  app.post("/generate-scene", async (req, reply) => {
    const input = generateSceneBackgroundSchema.parse(req.body);
    const resolved = await resolveSceneBackgroundRequest(input, reply);
    if ("response" in resolved) return resolved.response;
    const { context } = resolved;

    const filename = await generateChatBackground({
      chatId: input.chatId,
      locationSlug: context.locationSlug,
      sceneDescription: input.sceneDescription.trim(),
      genre: trimmedStringOrNull(context.setupConfig.genre) ?? undefined,
      setting: trimmedStringOrNull(context.setupConfig.setting) ?? undefined,
      currentLocation: context.gameState?.location ?? null,
      currentWeather: context.gameState?.weather ?? null,
      currentTimeOfDay: context.gameState?.time ?? null,
      worldOverview: trimmedStringOrNull(context.metadata.gameWorldOverview),
      artStyle: resolveGameSetupArtStylePrompt(context.setupConfig) || undefined,
      reason: input.reason?.trim() || "Manual Gallery background request",
      sourceMode: context.mode === "game" ? "game" : "roleplay",
      imgModel: context.imgConn.model || "",
      imgBaseUrl: context.imgConn.baseUrl || "https://image.pollinations.ai",
      imgApiKey: context.imgConn.apiKey || "",
      imgSource: (context.imgConn as any).imageGenerationSource || context.imgConn.model || "",
      imgService: context.imgConn.imageService || (context.imgConn as any).imageGenerationSource || "",
      imgEndpointId: context.imgConn.imageEndpointId || undefined,
      imgComfyWorkflow: context.imgConn.comfyuiWorkflow || undefined,
      imgDefaults: resolveConnectionImageDefaults(context.imgConn),
      imgQuality: resolveConnectionImageQuality(context.imgConn),
      imgFallback: context.imageFallback,
      styleProfiles: context.imageSettings.styleProfiles,
      styleProfileId: context.styleProfileId,
      debugLog: context.debugLog,
      // Debug mode also logs the payload the image provider gets, as the other image routes do (QC panel 8, L4).
      debugMode: context.debugMode,
      promptOverridesStorage: createPromptOverridesStorage(app.db),
      size: context.imageSettings.background,
      force: input.force,
      promptOverride: context.promptOverride?.prompt,
      negativePromptOverride: context.promptOverride?.negativePrompt,
    });

    if (!filename) {
      return reply.status(500).send({ error: "Background image generation failed. Check the image connection." });
    }

    const url = `/api/backgrounds/file/${encodeURIComponent(filename)}`;
    return {
      success: true,
      filename,
      url,
      tag: backgroundTagForFilename(filename),
    };
  });

  // Remake the open chat's weather art when the user doesn't like it: the weather or time of day version itself
  // (repainted from its plain picture), its window stencil, or no stencil at all.
  const remakeWeatherArtSchema = z.object({
    chatId: z.string().min(1).max(200),
    part: z.enum(["picture", "stencil", "no-stencil", "version"]),
    /** For "version": the weather to show ("" keeps the plain picture's own) and the time of day. */
    weather: z
      .enum(["", "clear", ...BACKGROUND_WEATHER_VERSIONS])
      .optional()
      .default(""),
    time: z
      .enum(["", ...BACKGROUND_TIME_VERSIONS])
      .optional()
      .default(""),
    debugMode: z.boolean().optional().default(false),
  });
  /**
   * Whether "Make a version" can run for this chat, before anyone clicks: the background must be a library picture,
   * and an image connection that starts from a picture must be set for the Illustrator (or as the default).
   */
  app.get("/weather-art/status", async (req, reply) => {
    const chatId = trimmedStringOrNull((req.query as { chatId?: unknown }).chatId);
    if (!chatId) return reply.status(400).send({ error: "chatId is required" });
    const chat = await createChatsStorage(app.db).getById(chatId);
    if (!chat) return reply.status(404).send({ error: "Chat not found" });
    const metadata = parseJsonRecord(chat.metadata);
    const background = normalizeChatBackgroundName(metadata.background);
    const plain = background ? chatBackgroundPlainPicture(background) : null;
    if (!plain) return { ready: false, reason: "not-library" };
    // What the plain picture was painted as, so the picker can name it and not offer it as a new version.
    const painted = chatBackgroundPainted(plain);
    const resolved = await resolveWeatherArtConnection(app.db, chat.mode, metadata);
    return resolved.connection ? { ready: true, painted } : { ready: false, reason: resolved.error, painted };
  });

  /**
   * The user's own picture as a weather and/or time of day version of the chat's background (no image
   * model needed): saved under the version's name, then shown while the chat still shows the picture
   * it started from. Query: chatId, weather, time (as for a remade version).
   */
  const uploadVersionQuerySchema = remakeWeatherArtSchema.pick({ chatId: true, weather: true, time: true });
  app.post("/weather-art/upload", async (req, reply) => {
    const query = uploadVersionQuerySchema.safeParse(req.query ?? {});
    if (!query.success) return reply.status(400).send({ error: "chatId, weather and time are required" });
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(query.data.chatId);
    if (!chat) return reply.status(404).send({ error: "Chat not found" });
    const background = normalizeChatBackgroundName(parseJsonRecord(chat.metadata).background);
    const plain = background ? chatBackgroundPlainPicture(background) : null;
    if (!background || !plain) {
      return reply.status(400).send({ error: "This chat's background isn't a picture from your library." });
    }
    const wanted = chatBackgroundVersionParts(plain, query.data.weather, query.data.time);
    if (!wanted.weather && !wanted.time) {
      return reply.status(400).send({ error: "The plain picture already shows this weather and time of day." });
    }
    const data = await req.file({ limits: { fileSize: BACKGROUND_UPLOAD_MAX_BYTES } });
    if (!data) return reply.status(400).send({ error: "No file uploaded" });
    const ext = extname(data.filename).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) return reply.status(400).send({ error: `Unsupported file type: ${ext}` });
    let buffer: Buffer;
    try {
      buffer = await data.toBuffer();
    } catch (err) {
      if ((err as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
        return reply.status(413).send({ error: "Background image is too large" });
      }
      throw err;
    }
    if (!isAllowedImageBuffer(buffer, ext)) {
      return reply.status(400).send({ error: "Unsupported or invalid image file" });
    }
    const filename = saveUploadedChatBackgroundVersion(plain, wanted.weather, wanted.time, buffer, ext);
    if (!filename) return reply.status(400).send({ error: "This picture's name is too long for versions." });
    let shown = false;
    await chats.patchMetadata(query.data.chatId, (current) => {
      if (normalizeChatBackgroundName(current.background) !== background) return {};
      shown = true;
      return { background: filename };
    });
    return { success: true, filename, shown };
  });

  app.post("/weather-art/remake", async (req, reply) => {
    const input = remakeWeatherArtSchema.parse(req.body);
    const chats = createChatsStorage(app.db);
    const chat = await chats.getById(input.chatId);
    if (!chat) return reply.status(404).send({ error: "Chat not found" });
    const metadata = parseJsonRecord(chat.metadata);
    const background = normalizeChatBackgroundName(metadata.background);
    const plain = background ? chatBackgroundPlainPicture(background) : null;
    if (!background || !plain) {
      return reply.status(400).send({ error: "This chat's background isn't a picture from your library." });
    }
    if (input.part === "no-stencil") {
      if (!turnOffChatBackgroundWindowMask(plain)) {
        return reply.status(500).send({ error: "The window stencil couldn't be turned off." });
      }
      return { success: true, filename: background };
    }
    /** Shows a picture only while the chat still shows the one this request started from. */
    const showIfStillShown = async (filename: string) => {
      let shown = false;
      await chats.patchMetadata(input.chatId, (current) => {
        if (normalizeChatBackgroundName(current.background) !== background) return {};
        shown = true;
        return { background: filename };
      });
      return shown;
    };
    // A version the user asked for: shown at once when it was made before, otherwise made below.
    // A part the plain picture already shows is left out, as in the story's own versions.
    const wanted = input.part === "version" ? chatBackgroundVersionParts(plain, input.weather, input.time) : null;
    if (wanted) {
      const existing = existingChatBackgroundVersion(plain, wanted.weather, wanted.time);
      if (existing) {
        // Nothing to change: the picture shown already has this weather and time (a night picture asked for night).
        if (existing === background) return { success: true, filename: existing, shown: true, alreadyShown: true };
        const shown = await showIfStillShown(existing);
        return { success: true, filename: existing, shown, existed: true };
      }
    }
    const { version, time } = wanted
      ? { version: wanted.weather, time: wanted.time }
      : parseBackgroundWeatherVersionName(background);
    if (input.part === "picture" && !version && !time) {
      return reply
        .status(400)
        .send({ error: "The background is the plain picture, not a weather or time of day version." });
    }
    const connections = createConnectionsStorage(app.db);
    const weatherArtConnection = await resolveWeatherArtConnection(app.db, chat.mode, metadata);
    if (!weatherArtConnection.connection) {
      return reply.status(400).send({ error: WEATHER_ART_CONNECTION_ERRORS[weatherArtConnection.error] });
    }
    const imgConn = weatherArtConnection.connection;
    const debugOverrideEnabled = input.debugMode === true || isDebugAgentsEnabled();
    const gameState = await createGameStateStorage(app.db)
      .getLatest(input.chatId)
      .catch(() => null);
    const imageSettings = await loadImageGenerationUserSettings(app.db);
    const request: ChatBackgroundGenRequest = {
      chatId: input.chatId,
      locationSlug: plain,
      // The picture's own place: the story's location may be somewhere else entirely.
      sceneDescription: chatBackgroundScenePrompt(plain) || chatBackgroundPlaceWords(plain) || "the same place",
      currentLocation: gameState?.location ?? null,
      imgModel: imgConn.model || "",
      imgBaseUrl: imgConn.baseUrl || "https://image.pollinations.ai",
      imgApiKey: imgConn.apiKey || "",
      imgSource: (imgConn as any).imageGenerationSource || imgConn.model || "",
      imgService: imgConn.imageService || (imgConn as any).imageGenerationSource || "",
      imgEndpointId: imgConn.imageEndpointId || undefined,
      imgComfyWorkflow: imgConn.comfyuiWorkflow || undefined,
      imgDefaults: resolveConnectionImageDefaults(imgConn),
      imgQuality: resolveConnectionImageQuality(imgConn),
      imgFallback: await resolveImageConnectionFallback(connections, imgConn.id),
      styleProfiles: imageSettings.styleProfiles,
      size: imageSettings.background,
      providerReadyPrompt: true,
      debugLog: (message: string, ...args: any[]) => logDebugOverride(debugOverrideEnabled, message, ...args),
      debugMode: debugOverrideEnabled,
    };
    if (input.part === "stencil") {
      const mask = await generateChatBackgroundWindowMask({ ...request, baseFilename: plain });
      if (!mask) {
        return reply
          .status(500)
          .send({ error: "The window stencil couldn't be made. Check the Illustrator image connection." });
      }
      return { success: true, filename: background, stencil: mask === "none" ? "none" : "made" };
    }
    const outcome: { unchanged?: boolean } = {};
    const filename = await generateChatBackgroundWeatherVersion({
      ...request,
      baseFilename: plain,
      version,
      time,
      shelter: sceneShelter(gameState?.location ?? null),
      scenePrompt: chatBackgroundScenePrompt(plain),
      outcome,
    });
    if (!filename && outcome.unchanged) {
      return reply.status(422).send({
        error: "The new version came back almost the same as the picture, so it wasn't kept. Try again.",
        code: "version_unchanged",
      });
    }
    if (!filename) {
      return reply.status(500).send({ error: "The picture couldn't be made. Check the Illustrator image connection." });
    }
    // Only when the chat still shows the picture that was remade: a background picked meanwhile stays.
    const shown = await showIfStillShown(filename);
    return { success: true, filename, shown };
  });

  // Set tags for a background
  app.patch("/:filename/tags", async (req, reply) => {
    const { filename } = req.params as { filename: string };
    if (filename.includes("..") || filename.includes("/")) {
      return reply.status(400).send({ error: "Invalid filename" });
    }

    const filePath = resolveInside(BG_DIR, filename);
    if (!existsSync(filePath)) {
      return notFound(reply, "Not found");
    }

    const body = req.body as { tags?: string[] };
    if (!Array.isArray(body?.tags)) {
      return reply.status(400).send({ error: "tags must be an array of strings" });
    }

    // Sanitise: lowercase, trim, unique, limit length
    const tags = [
      ...new Set(
        body.tags
          .map((t: unknown) =>
            String(t)
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9 _-]/g, ""),
          )
          .filter((t) => t.length > 0 && t.length <= 40),
      ),
    ];

    const meta = readMetaForUpdate();
    if (!meta[filename]) meta[filename] = { tags: [] };
    meta[filename].tags = tags;
    writeMeta(meta);

    return { success: true, tags };
  });

  // Rename a background file
  app.patch("/:filename/rename", async (req, reply) => {
    const { filename } = req.params as { filename: string };
    if (filename.includes("..") || filename.includes("/")) {
      return reply.status(400).send({ error: "Invalid filename" });
    }

    const filePath = resolveInside(BG_DIR, filename);
    if (!existsSync(filePath)) {
      return notFound(reply, "Not found");
    }
    // A version's name says which picture it belongs to: renamed by hand it would turn into a picture of its own.
    if (isChatBackgroundVersionOnly(filename)) {
      return reply.status(400).send({ error: "Rename the picture this version belongs to; its versions follow it." });
    }

    const body = req.body as { name?: string };
    if (!body?.name || typeof body.name !== "string") {
      return reply.status(400).send({ error: "name is required" });
    }

    // Keep the existing extension
    const ext = extname(filename).toLowerCase();
    const rawName = sanitizeFilename(body.name.replace(/\.[^.]+$/, "")); // strip any extension they included
    if (!rawName) {
      return reply.status(400).send({ error: "Name is empty after sanitisation" });
    }

    const desired = `${rawName}${ext}`;
    if (desired === filename) {
      return { success: true, filename, url: `/api/backgrounds/file/${encodeURIComponent(filename)}` };
    }

    const newFilename = uniqueFilename(desired);
    const newPath = resolveInside(BG_DIR, newFilename);

    // Read before renaming, so a meta.json that cannot be read stops the rename instead of failing after it.
    const meta = readMetaForUpdate();
    renameSync(filePath, newPath);

    // Move metadata entry
    if (meta[filename]) {
      meta[newFilename] = meta[filename];
      delete meta[filename];
    }
    writeMeta(meta);

    // Its weather and time of day versions, scene note and window stencil follow it.
    const renamed: Array<[string, string]> = [
      [filename, newFilename],
      ...renameChatBackgroundVersionsOf(filename, newFilename),
    ];
    let organization = readOrganization();
    for (const [from, to] of renamed) {
      organization = moveBackgroundAssignment(organization, `user:${from}`, `user:${to}`);
    }
    writeOrganization(organization);

    // Rebuild game asset manifest
    buildAssetManifest();

    // Chats showing the picture or one of its versions keep showing it under its new name.
    await pointChatsAtRenamedBackgrounds(createChatsStorage(app.db), new Map(renamed));
    // Its picture vector moves with it, so the renamed picture is not read again.
    await moveBackgroundPictures(renamed);

    return {
      success: true,
      oldFilename: filename,
      filename: newFilename,
      url: `/api/backgrounds/file/${encodeURIComponent(newFilename)}`,
      renamed: Object.fromEntries(renamed),
    };
  });

  // Serve a background file
  app.get("/file/:filename", async (req, reply) => {
    ensureDir();
    const { filename } = req.params as { filename: string };
    const requestedWidth = parseThumbnailWidth((req.query as { w?: string }).w);

    // Prevent path traversal
    if (filename.includes("..") || filename.includes("/")) {
      return reply.status(400).send({ error: "Invalid filename" });
    }

    let filePath = resolveInside(BG_DIR, filename);
    if (!existsSync(filePath)) {
      // A background regenerated in another format replaced this file, so older references show the new image.
      const replacement = replacedGeneratedChatBackgroundPath(filename);
      if (!replacement) return notFound(reply, "Not found");
      filePath = assertInsideDir(BG_DIR, replacement);
    }

    const image = await validateImageAssetFile(filePath, filename);
    if (!image) return notFound(reply, "Not found");

    // Downscaled variant when asked for one; falls back to the original on any miss.
    const thumbPath = requestedWidth ? await resolveThumbPath(filePath, requestedWidth) : null;
    const preview = thumbPath ? await validateImageAssetFile(thumbPath, basename(thumbPath)) : null;
    if (preview) await image.handle.close().catch(() => undefined);

    return sendValidatedMediaFile(reply, preview ?? image, {
      method: req.method,
      rangeHeader: req.headers.range,
      cacheControl: "no-cache, must-revalidate",
    });
  });

  // The window stencil of a background (or of the plain picture a weather version was made from):
  // the drawn weather falls only where its glass is. 404 when the picture has none.
  app.get("/weather-mask/:filename", async (req, reply) => {
    ensureDir();
    const { filename } = req.params as { filename: string };
    if (filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
      return reply.status(400).send({ error: "Invalid filename" });
    }
    const maskPath = chatBackgroundWindowMaskPath(filename);
    if (!maskPath) return reply.status(404).send({ error: "Not found" });
    const image = await validateImageAssetFile(assertInsideDir(BG_DIR, maskPath), basename(maskPath));
    if (!image) return reply.status(404).send({ error: "Not found" });
    return sendValidatedMediaFile(reply, image, {
      method: req.method,
      rangeHeader: req.headers.range,
      cacheControl: "no-cache, must-revalidate",
    });
  });

  // Delete a background
  app.delete("/:filename", async (req, reply) => {
    ensureDir();
    const { filename } = req.params as { filename: string };

    if (filename.includes("..") || filename.includes("/")) {
      return reply.status(400).send({ error: "Invalid filename" });
    }

    const filePath = resolveInside(BG_DIR, filename);
    if (!existsSync(filePath)) {
      return notFound(reply, "Not found");
    }

    // A plain picture takes its weather and time of day versions with it: without it they are nameless leftovers.
    const isVersion = isChatBackgroundVersionOnly(filename);
    // Read before deleting, so a meta.json that cannot be read stops the delete instead of failing after it.
    const meta = readMetaForUpdate();
    unlinkSync(filePath);
    const removedVersions = isVersion ? [] : removeChatBackgroundVersionsOf(parsePath(filename).name, filename);

    // Remove from metadata
    delete meta[filename];
    writeMeta(meta);

    let organization = readOrganization();
    for (const removed of [filename, ...removedVersions]) {
      organization = moveBackgroundAssignment(organization, `user:${removed}`, null);
    }
    writeOrganization(organization);

    // Rebuild game asset manifest
    buildAssetManifest();

    // Its picture vector goes with it (versions have none of their own).
    await forgetBackgroundPictures([filename, ...removedVersions]);

    return { success: true, removedVersions };
  });
}
