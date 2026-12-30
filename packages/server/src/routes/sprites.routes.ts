import type { FastifyInstance, FastifyReply } from "fastify";
import { basename } from "../platform/host-path.js";
import { bytesToBase64 } from "@marinara-engine/shared";
import { z } from "zod";
import { appErrorFields, NotAvailableOnDeviceError } from "../lib/app-error.js";
import { logger } from "../lib/logger.js";
import { SPRITE_RENAME_RATE_LIMIT } from "../middleware/rate-limit.js";
import { getBackgroundRemoverStatus } from "../platform/background-remover.js";
import { pixelizeImage, PixelizeInputError } from "../services/image/pixelize.service.js";
import {
  appearanceMissing,
  appearanceMissingToDraw,
  SHEET_REFERENCE_UNSUPPORTED_MESSAGE,
  sheetReferenceUnsupported,
} from "../services/image/sheet-appearance.js";
import { SPRITE_CLEANUP_REVISION, type SpriteCleanupEngine } from "../services/image/sprite-background.service.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import {
  cleanupSavedSprites,
  deleteSprite,
  exportSprites,
  listSpriteInfos,
  normalizeSpriteCleanupEngine,
  renameSprite,
  resolveReferenceImageBase64,
  restoreSpriteCleanup,
  saveSpriteUpload,
  SpriteRequestError,
} from "../services/sprites/sprite-files.js";
import {
  cleanupSpriteCells,
  getSpriteCapabilities,
  prepareSpriteSheetGeneration,
  previewSpriteSheetPrompts,
  resolveSpriteImageConnection,
  SpriteGenerationTimeoutError,
} from "../services/sprites/sprite-generation.js";
import {
  prepareAnimatedExpressions,
  previewAnimatedExpressionPrompts,
  videoConnectionTakesReferences,
} from "../services/sprites/sprite-animated.js";
import { resolveFfmpegCommand } from "../platform/ffmpeg-gif.js";
import {
  listSpriteCatalog,
  readSpriteCatalog,
  writeSpriteCatalog,
  withSpriteCatalogLock,
} from "../services/sprites/sprite-catalog.js";
import {
  buildAnimatedExpressionList,
  isInvalidSpriteGridDimension,
  type SpriteGenerateAnimatedBody,
  type SpriteGenerateSheetBody,
} from "../services/sprites/sprite-prompts.js";
import { resolveCharacterSprite } from "../services/sprites/sprite-reuse.js";
import { sendValidatedMediaFile, validateImageAssetFile } from "../utils/media-file-security.js";
import { notFound } from "../utils/not-found.js";
import { openMediaStore } from "../platform/media-store.js";

const sprites = openMediaStore("sprites");

/** A refusal a sprite service raises; the route answers it with the service's status and `{ error }`. */
function sendSpriteError(reply: FastifyReply, error: unknown) {
  if (error instanceof SpriteRequestError) return reply.status(error.statusCode).send({ error: error.message });
  throw error;
}

export async function spritesRoutes(app: FastifyInstance) {
  const ownerParams = z.object({
    characterId: z
      .string()
      .min(1)
      .max(200)
      .refine((id) => !id.includes("..") && !/[/\\\u0000]/u.test(id)),
  });
  const folderInput = z.object({
    category: z.enum(["expressions", "full-body"]).optional(),
    name: z.string().trim().min(1).max(100),
  });
  app.get<{ Params: { characterId: string } }>("/:characterId/catalog", async (req, reply) => {
    if (!ownerParams.safeParse(req.params).success) return reply.code(400).send({ error: "Invalid sprite owner" });
    return listSpriteCatalog(req.params.characterId);
  });
  // The artwork rule for client views and package clients (capability host: runtime.sprites.resolve).
  const matchQuery = z.object({
    kind: z.enum(["expression", "full-body"]),
    expression: z.string().trim().max(160).optional(),
    outfit: z.string().trim().max(100).optional(),
    wardrobeItem: z.string().trim().max(200).nullable().optional(),
    selected: z.string().trim().max(200).optional(),
    maxReferences: z.coerce.number().int().min(1).max(4).optional(),
  });
  app.get<{ Params: { characterId: string } }>("/:characterId/match", async (req, reply) => {
    const query = matchQuery.safeParse(req.query);
    if (!ownerParams.safeParse(req.params).success || !query.success) {
      return reply.code(400).send({ error: "Invalid sprite match request" });
    }
    return resolveCharacterSprite(req.params.characterId, query.data, app.db);
  });
  app.post<{ Params: { characterId: string } }>("/:characterId/folders", async (req, reply) => {
    const body = folderInput.safeParse(req.body);
    if (!ownerParams.safeParse(req.params).success || !body.success)
      return reply.code(400).send({ error: "Invalid sprite folder" });
    return withSpriteCatalogLock(req.params.characterId, async () => {
      const catalog = await readSpriteCatalog(req.params.characterId);
      if (
        catalog.folders.some(
          (folder) =>
            folder.name.toLowerCase() === body.data.name.toLowerCase() &&
            folder.category === (body.data.category ?? "expressions"),
        )
      )
        return reply.code(409).send({ error: "A folder with that name already exists" });
      catalog.folders.push({ id: crypto.randomUUID(), ...body.data, category: body.data.category ?? "expressions" });
      await writeSpriteCatalog(req.params.characterId, catalog);
      return listSpriteCatalog(req.params.characterId);
    });
  });
  app.post<{ Params: { characterId: string } }>("/:characterId/folders/reorder", async (req, reply) => {
    const body = z
      .object({ category: z.enum(["expressions", "full-body"]), orderedIds: z.array(z.string().uuid()).max(400) })
      .safeParse(req.body);
    if (!ownerParams.safeParse(req.params).success || !body.success)
      return reply.code(400).send({ error: "Invalid sprite folder order" });
    return withSpriteCatalogLock(req.params.characterId, async () => {
      const catalog = await readSpriteCatalog(req.params.characterId);
      const folders = catalog.folders.filter((folder) => folder.category === body.data.category);
      const ids = new Set(body.data.orderedIds);
      if (
        ids.size !== body.data.orderedIds.length ||
        ids.size !== folders.length ||
        folders.some((folder) => !ids.has(folder.id))
      )
        return reply.code(409).send({ error: "Sprite folders changed; refresh before reordering" });
      const byId = new Map(folders.map((folder) => [folder.id, folder]));
      // The editor displays this array in reverse, keeping newly appended folders first.
      const reordered = body.data.orderedIds
        .slice()
        .reverse()
        .map((id) => byId.get(id)!);
      let index = 0;
      catalog.folders = catalog.folders.map((folder) =>
        folder.category === body.data.category ? reordered[index++]! : folder,
      );
      await writeSpriteCatalog(req.params.characterId, catalog);
      return listSpriteCatalog(req.params.characterId);
    });
  });
  app.patch<{ Params: { characterId: string; folderId: string } }>(
    "/:characterId/folders/:folderId",
    async (req, reply) => {
      const body = folderInput.safeParse(req.body);
      if (!ownerParams.safeParse(req.params).success || !body.success)
        return reply.code(400).send({ error: "Invalid sprite folder" });
      return withSpriteCatalogLock(req.params.characterId, async () => {
        const catalog = await readSpriteCatalog(req.params.characterId);
        const folder = catalog.folders.find((entry) => entry.id === req.params.folderId);
        if (!folder) return reply.code(404).send({ error: "Sprite folder not found" });
        if (
          catalog.folders.some(
            (entry) =>
              entry.id !== folder.id &&
              entry.category === folder.category &&
              entry.name.toLowerCase() === body.data.name.toLowerCase(),
          )
        )
          return reply.code(409).send({ error: "A folder with that name already exists" });
        if (body.data.category && body.data.category !== folder.category)
          return reply.code(400).send({ error: "A folder cannot change sprite type" });
        Object.assign(folder, body.data);
        await writeSpriteCatalog(req.params.characterId, catalog);
        return listSpriteCatalog(req.params.characterId);
      });
    },
  );
  app.delete<{ Params: { characterId: string; folderId: string } }>(
    "/:characterId/folders/:folderId",
    async (req, reply) => {
      if (!ownerParams.safeParse(req.params).success) return reply.code(400).send({ error: "Invalid sprite owner" });
      return withSpriteCatalogLock(req.params.characterId, async () => {
        const catalog = await readSpriteCatalog(req.params.characterId);
        if (!catalog.folders.some((folder) => folder.id === req.params.folderId))
          return reply.code(404).send({ error: "Sprite folder not found" });
        catalog.folders = catalog.folders.filter((folder) => folder.id !== req.params.folderId);
        for (const sprite of Object.values(catalog.sprites))
          if (sprite.folderId === req.params.folderId) sprite.folderId = null;
        await writeSpriteCatalog(req.params.characterId, catalog);
        return listSpriteCatalog(req.params.characterId);
      });
    },
  );
  app.post<{ Params: { characterId: string } }>("/:characterId/move", async (req, reply) => {
    const body = z
      .object({ expressions: z.array(z.string()).min(1).max(5000), folderId: z.string().uuid().nullable() })
      .safeParse(req.body);
    if (!ownerParams.safeParse(req.params).success || !body.success)
      return reply.code(400).send({ error: "Invalid sprite move" });
    return withSpriteCatalogLock(req.params.characterId, async () => {
      const catalog = await readSpriteCatalog(req.params.characterId);
      const sprites = await listSpriteInfos(req.params.characterId);
      if (body.data.folderId && !catalog.folders.some((folder) => folder.id === body.data.folderId))
        return reply.code(404).send({ error: "Sprite folder not found" });
      if (body.data.expressions.some((expression) => !sprites.some((sprite) => sprite.expression === expression)))
        return reply.code(404).send({ error: "Sprite not found" });
      const destination = catalog.folders.find((folder) => folder.id === body.data.folderId);
      if (
        destination &&
        body.data.expressions.some(
          (handle) => (handle.startsWith("full_") ? "full-body" : "expressions") !== destination.category,
        )
      )
        return reply.code(400).send({ error: "Sprites and destination folder must have the same type" });
      for (const expression of body.data.expressions) {
        const sprite = sprites.find((entry) => entry.expression === expression)!;
        catalog.sprites[expression] = { label: sprite.label, folderId: body.data.folderId };
      }
      await writeSpriteCatalog(req.params.characterId, catalog);
      return listSpriteCatalog(req.params.characterId);
    });
  });
  app.get("/capabilities", async () => ({
    ...(await getSpriteCapabilities()),
    backgroundRemover: getBackgroundRemoverStatus(),
  }));

  app.get("/cleanup/status", async () => ({
    backgroundRemover: getBackgroundRemoverStatus(),
    cleanupRevision: SPRITE_CLEANUP_REVISION,
  }));

  /**
   * GET /api/sprites/:characterId
   * List all sprite expressions for a character.
   */
  app.get<{ Params: { characterId: string } }>("/:characterId", async (req, reply) => {
    const { characterId } = req.params;
    if (characterId.includes("..") || characterId.includes("/") || characterId.includes("\\")) {
      return reply.status(400).send({ error: "Invalid character ID" });
    }
    return listSpriteInfos(characterId);
  });

  /**
   * POST /api/sprites/:characterId/export
   * Export selected sprite expressions as one zip with a folder inside.
   * Body: { expressions?: string[], folderName?: string }
   */
  app.post<{ Params: { characterId: string } }>("/:characterId/export", async (req, reply) => {
    try {
      const { folderName, archive } = await exportSprites(
        req.params.characterId,
        req.body as { expressions?: unknown; folderName?: unknown },
      );
      return reply
        .header("Content-Type", "application/zip")
        .header("Content-Disposition", `attachment; filename="${folderName}.zip"`)
        .send(archive);
    } catch (error) {
      return sendSpriteError(reply, error);
    }
  });

  /**
   * POST /api/sprites/:characterId
   * Upload a sprite image for a given expression.
   * Body: { expression: string, image: string (base64 data URL), folderId?: string | null, replaceExisting?: boolean }
   */
  app.post<{ Params: { characterId: string } }>("/:characterId", async (req, reply) => {
    if (!ownerParams.safeParse(req.params).success) return reply.status(400).send({ error: "Invalid character ID" });
    const characterId = basename(req.params.characterId);
    try {
      return await saveSpriteUpload(
        characterId,
        req.body as {
          expression?: string;
          image?: string;
          folderId?: string | null;
          replaceExisting?: boolean;
        },
      );
    } catch (error) {
      return sendSpriteError(reply, error);
    }
  });

  /**
   * POST /api/sprites/pixelize
   * Deterministic pixel-art post-processing (#5096): nearest-kernel downscale to
   * a target cell size, palette quantization against a caller-supplied ramp,
   * binary alpha, and a wrap-around seam score for tileability. Standalone like
   * the cleanup routes, so client-only capability packages can call it over REST.
   * Body: { imageBase64, targetWidth, targetHeight?, palette?, alphaThreshold? }
   * Returns: { imageBase64, report: { width, height, paletteSize, seamScoreX, seamScoreY, tileable } }
   */
  app.post("/pixelize", async (req, reply) => {
    const body = req.body as {
      imageBase64?: string;
      targetWidth?: number;
      targetHeight?: number;
      palette?: string[];
      alphaThreshold?: number;
    };
    const resolved = await resolveReferenceImageBase64(body.imageBase64);
    if (!resolved) {
      return reply.status(400).send({ error: "imageBase64 is required (data URL or raw base64)" });
    }
    // ~24MB decoded cap before Buffer.from allocates; the service enforces the
    // stricter pixel-dimension bounds from the image header.
    if (resolved.length > 32 * 1024 * 1024) {
      return reply.status(400).send({ error: "Image is too large to pixelize" });
    }
    if (!Number.isInteger(body.targetWidth)) {
      return reply.status(400).send({ error: "targetWidth is required" });
    }
    if (body.palette !== undefined && !Array.isArray(body.palette)) {
      return reply.status(400).send({ error: "palette must be an array of #rrggbb colors" });
    }
    try {
      const result = await pixelizeImage(Buffer.from(resolved, "base64"), {
        targetWidth: body.targetWidth as number,
        targetHeight: body.targetHeight,
        palette: body.palette?.map((entry) => String(entry)),
        alphaThreshold: body.alphaThreshold,
      });
      return { imageBase64: bytesToBase64(result.png), report: result.report };
    } catch (error) {
      if (error instanceof PixelizeInputError) {
        return reply.status(400).send({ error: error.message });
      }
      if (error instanceof Error && error.message.includes("Image processing is unavailable")) {
        // The documented sharp-unavailable answer (Android/Termux without a
        // native prebuild) — an actionable 503, never a bare 500.
        return reply.status(503).send({ error: error.message });
      }
      throw error;
    }
  });

  /**
   * POST /api/sprites/:characterId/cleanup-saved
   * Run background cleanup on already-saved sprite files and overwrite them as PNGs.
   * Body: { expressions?: string[], cleanupStrength?: number, engine?: "auto" | "backgroundremover" | "builtin" }
   */
  app.post<{ Params: { characterId: string } }>("/:characterId/cleanup-saved", async (req, reply) => {
    try {
      const payload = await cleanupSavedSprites(
        req.params.characterId,
        req.body as { expressions?: string[]; cleanupStrength?: number; engine?: SpriteCleanupEngine },
      );
      if (payload.processed === 0 && payload.failed.length > 0) {
        return reply.status(500).send({ ...payload, error: "No saved sprites were cleaned" });
      }
      return payload;
    } catch (error) {
      return sendSpriteError(reply, error);
    }
  });

  /**
   * POST /api/sprites/:characterId/cleanup-restore
   * Restore the previous saved sprite files from a cleanup backup.
   * Body: { backupId: string }
   */
  app.post<{ Params: { characterId: string } }>("/:characterId/cleanup-restore", async (req, reply) => {
    try {
      const payload = await restoreSpriteCleanup(req.params.characterId, req.body as { backupId?: string });
      if (payload.restored === 0 && payload.failed.length > 0) {
        return reply.status(500).send({ ...payload, error: "No saved sprites were restored" });
      }
      return payload;
    } catch (error) {
      return sendSpriteError(reply, error);
    }
  });

  /**
   * PATCH /api/sprites/:characterId/:expression
   * Rename a saved sprite without replacing its image.
   * Body: { expression: string }
   */
  app.patch<{ Params: { characterId: string; expression: string } }>(
    "/:characterId/:expression",
    { config: { rateLimit: SPRITE_RENAME_RATE_LIMIT } },
    async (req, reply) => {
      if (!ownerParams.safeParse(req.params).success) return reply.status(400).send({ error: "Invalid character ID" });
      const characterId = basename(req.params.characterId);
      try {
        return await renameSprite(characterId, req.params.expression, req.body);
      } catch (error) {
        return sendSpriteError(reply, error);
      }
    },
  );

  /**
   * DELETE /api/sprites/:characterId/:expression
   * Remove a sprite expression image.
   */
  app.delete<{ Params: { characterId: string; expression: string } }>(
    "/:characterId/:expression",
    async (req, reply) => {
      const { expression } = req.params;
      if (!ownerParams.safeParse(req.params).success) {
        return reply.status(400).send({ error: "Invalid character ID" });
      }
      const characterId = basename(req.params.characterId);
      try {
        await deleteSprite(characterId, expression);
        return reply.status(204).send();
      } catch (error) {
        return sendSpriteError(reply, error);
      }
    },
  );

  /**
   * GET /api/sprites/:characterId/file/:filename
   * Serve a sprite image file.
   */
  app.get<{ Params: { characterId: string; filename: string } }>("/:characterId/file/:filename", async (req, reply) => {
    const { characterId, filename } = req.params;

    // Prevent path traversal
    if (
      filename.includes("..") ||
      filename.includes("/") ||
      filename.includes("\\") ||
      characterId.includes("..") ||
      characterId.includes("/") ||
      characterId.includes("\\")
    ) {
      return reply.status(400).send({ error: "Invalid path" });
    }

    const path = `${characterId}/${filename}`;
    const filePath = sprites.pathOf(path);
    if (!sprites.existsSync(path)) {
      return notFound(reply, "Not found");
    }

    const image = await validateImageAssetFile(filePath, filename, { allowSvg: true });
    if (!image) return notFound(reply, "Not found");

    if (image.isSvg) reply.header("Content-Security-Policy", "sandbox; default-src 'none'");
    return sendValidatedMediaFile(reply, image, {
      method: req.method,
      rangeHeader: req.headers.range,
      cacheControl: "public, max-age=31536000, immutable",
    });
  });

  /**
   * POST /api/sprites/generate-sheet/preview
   * Build the exact sprite image prompt(s) before provider requests are sent.
   */
  app.post("/generate-sheet/preview", async (req, reply) => {
    const body = req.body as SpriteGenerateSheetBody;

    if (!body.connectionId) {
      return reply.status(400).send({ error: "connectionId is required" });
    }
    if (appearanceMissing(body)) {
      return reply.status(400).send({ error: "appearance description is required" });
    }
    if (!body.expressions || body.expressions.length === 0) {
      return reply.status(400).send({ error: "At least one expression is required" });
    }
    if (isInvalidSpriteGridDimension(body.cols) || isInvalidSpriteGridDimension(body.rows)) {
      return reply.status(400).send({ error: "cols and rows must be positive integers (max 8)" });
    }

    const connections = createConnectionsStorage(app.db);
    const chosen = await connections.getWithKey(body.connectionId);
    if (!chosen) {
      return notFound(reply, "Image generation connection not found or could not be decrypted");
    }
    const conn = await resolveSpriteImageConnection(connections, body, chosen);

    if (sheetReferenceUnsupported(body, conn)) {
      return reply.status(400).send({ error: SHEET_REFERENCE_UNSUPPORTED_MESSAGE });
    }

    const preview = await previewSpriteSheetPrompts(app.db, body, conn);
    if (!preview) {
      return reply.status(400).send({ error: "No expressions remain after applying the requested grid size" });
    }
    return preview;
  });

  /**
   * POST /api/sprites/generate-animated-expressions/preview
   * Build the exact animated portrait video prompt(s) before provider requests are sent.
   */
  app.post("/generate-animated-expressions/preview", async (req, reply) => {
    const body = req.body as SpriteGenerateAnimatedBody;

    if (!body.connectionId) {
      return reply.status(400).send({ error: "connectionId is required" });
    }
    if (appearanceMissing(body)) {
      return reply.status(400).send({ error: "appearance description is required" });
    }
    const expressions = buildAnimatedExpressionList(body);
    if (expressions.length === 0) {
      return reply.status(400).send({ error: "At least one expression is required" });
    }

    const connections = createConnectionsStorage(app.db);
    const conn = await connections.getWithKey(body.connectionId);
    if (!conn) {
      return notFound(reply, "Video generation connection not found or could not be decrypted");
    }
    if ((conn as Record<string, unknown>).provider !== "video_generation") {
      return reply.status(400).send({ error: "Selected connection is not a video generation connection" });
    }
    if (!body.appearance?.trim() && !videoConnectionTakesReferences(conn)) {
      return reply.status(400).send({ error: SHEET_REFERENCE_UNSUPPORTED_MESSAGE });
    }

    return previewAnimatedExpressionPrompts(app.db, body, expressions);
  });

  /**
   * POST /api/sprites/generate-animated-expressions
   * Generate short expression videos, convert them to GIF sprites, and return them as sprite cells.
   */
  app.post("/generate-animated-expressions", async (req, reply) => {
    const body = req.body as SpriteGenerateAnimatedBody;

    if (!body.connectionId) {
      return reply.status(400).send({ error: "connectionId is required" });
    }
    if (appearanceMissingToDraw(body)) {
      return reply.status(400).send({ error: "appearance description is required" });
    }
    const expressions = buildAnimatedExpressionList(body);
    if (expressions.length === 0) {
      return reply.status(400).send({ error: "At least one expression is required" });
    }

    const connections = createConnectionsStorage(app.db);
    const conn = await connections.getWithKey(body.connectionId);
    if (!conn) {
      return notFound(reply, "Video generation connection not found or could not be decrypted");
    }
    if ((conn as Record<string, unknown>).provider !== "video_generation") {
      return reply.status(400).send({ error: "Selected connection is not a video generation connection" });
    }
    if (!body.appearance?.trim() && !videoConnectionTakesReferences(conn)) {
      return reply.status(400).send({ error: SHEET_REFERENCE_UNSUPPORTED_MESSAGE });
    }
    try {
      resolveFfmpegCommand();
    } catch (err: any) {
      if (err instanceof NotAvailableOnDeviceError) throw err;
      return reply.status(500).send({ error: err?.message || "Animated expression GIF conversion is unavailable" });
    }

    const run = await prepareAnimatedExpressions(app.db, body, conn, connections, expressions);

    try {
      return await run();
    } catch (err: any) {
      logger.error(err, "Animated expression generation failed");
      const failedExpressions = Array.isArray(err?.failedExpressions)
        ? { failedExpressions: err.failedExpressions }
        : {};
      return reply.status(err instanceof SpriteGenerationTimeoutError ? 504 : 500).send({
        error: err?.message || "Animated expression generation failed",
        ...appErrorFields(err),
        ...failedExpressions,
      });
    }
  });

  /**
   * POST /api/sprites/generate-sheet
   * Generate a sprite sheet via image generation, then slice it into individual cells.
   * Body: { connectionId, appearance, referenceImages?, expressions: string[], cols, rows }
   * Returns: { sheetBase64, cells: [{ expression, base64 }] }
   */
  app.post("/generate-sheet", async (req, reply) => {
    const body = req.body as SpriteGenerateSheetBody;

    if (!body.connectionId) {
      return reply.status(400).send({ error: "connectionId is required" });
    }
    if (appearanceMissingToDraw(body)) {
      return reply.status(400).send({ error: "appearance description is required" });
    }
    if (!body.expressions || body.expressions.length === 0) {
      return reply.status(400).send({ error: "At least one expression is required" });
    }
    if (isInvalidSpriteGridDimension(body.cols) || isInvalidSpriteGridDimension(body.rows)) {
      return reply.status(400).send({ error: "cols and rows must be positive integers (max 8)" });
    }

    // Resolve image generation connection
    const connections = createConnectionsStorage(app.db);
    const chosen = await connections.getWithKey(body.connectionId);
    if (!chosen) {
      return notFound(reply, "Image generation connection not found or could not be decrypted");
    }
    const conn = await resolveSpriteImageConnection(connections, body, chosen);

    if (sheetReferenceUnsupported(body, conn)) {
      return reply.status(400).send({ error: SHEET_REFERENCE_UNSUPPORTED_MESSAGE });
    }

    const run = await prepareSpriteSheetGeneration(app.db, body, conn, connections);
    if (!run) {
      return reply.status(400).send({ error: "No expressions remain after applying the requested grid size" });
    }

    try {
      return await run();
    } catch (err: any) {
      logger.error(err, "Sprite sheet generation failed");
      const failedExpressions = Array.isArray(err?.failedExpressions)
        ? { failedExpressions: err.failedExpressions }
        : {};
      return reply.status(err instanceof SpriteGenerationTimeoutError ? 504 : 500).send({
        error: err?.message || "Sprite sheet generation failed",
        ...appErrorFields(err),
        ...failedExpressions,
      });
    }
  });

  /**
   * POST /api/sprites/cleanup
   * Apply background cleanup to already generated sprites.
   * Body: { cells: [{ expression, base64 }], cleanupStrength, engine?: "auto" | "backgroundremover" | "builtin" }
   * Returns: { cells: [{ expression, base64 }] }
   */
  app.post("/cleanup", async (req, reply) => {
    const body = req.body as {
      cells?: Array<{ expression?: string; base64?: string }>;
      cleanupStrength?: number;
      engine?: SpriteCleanupEngine;
    };

    if (!body.cells || body.cells.length === 0) {
      return reply.status(400).send({ error: "At least one cell is required" });
    }

    const cleanupStrength = Number.isFinite(body.cleanupStrength) ? Number(body.cleanupStrength) : 35;
    const cleanupEngine = normalizeSpriteCleanupEngine(body.engine);

    try {
      return await cleanupSpriteCells(body.cells, cleanupStrength, cleanupEngine);
    } catch (err: any) {
      if (err instanceof NotAvailableOnDeviceError) throw err;
      logger.error(err, "Sprite cleanup failed");
      return reply.status(500).send({
        error: err?.message || "Sprite cleanup failed",
      });
    }
  });
}
