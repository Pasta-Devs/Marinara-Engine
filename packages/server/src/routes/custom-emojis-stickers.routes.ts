// Routes: Custom Emojis and Custom Stickers (global pools, managed in the
// emoji picker and the sticker selector). Both kinds share these routes.
import type { FastifyInstance } from "fastify";
import type { ZodType } from "zod";
import { existsSync, mkdirSync, unlinkSync, createWriteStream } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { pipeline } from "node:stream/promises";
import { createCustomEmojisStorage } from "../services/storage/custom-emojis.storage.js";
import { createCustomStickersStorage } from "../services/storage/custom-stickers.storage.js";
import { newId } from "../utils/id-generator.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { assertInsideDir } from "../utils/security.js";
import {
  resolveFlatMediaFile,
  sendValidatedMediaFile,
  validateImageAssetBuffer,
  validateImageAssetFile,
} from "../utils/media-file-security.js";
import { readImageDimensionsFromBuffer, readImageDimensionsFromFile } from "../utils/image-metadata.js";
import { logger } from "../lib/logger.js";
import { forgetDeletedAssetPictures } from "./generate/conversation-custom-assets.js";
import { isFileUniqueConstraintError } from "../db/file-schema.js";
import {
  CUSTOM_EMOJI_NAME_PATTERN,
  CUSTOM_EMOJI_MAX_DIMENSION,
  CUSTOM_STICKER_NAME_PATTERN,
  CUSTOM_STICKER_MAX_DIMENSION,
  updateCustomEmojiSchema,
  updateCustomStickerSchema,
  normalizeGalleryDescription,
  bytesToBase64,
} from "@marinara-engine/shared";
import { notFound } from "../utils/not-found.js";

const ALLOWED_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);
const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
};
const EXT_BY_MIME: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

type CustomImageRow = {
  id: string;
  name: string;
  filePath: string;
  width: number | null;
  height: number | null;
  description?: string | null;
};

type CustomImageKind = {
  /** "emoji" or "sticker": the word in messages and log lines. Plus "s", it keys the list in export and import bundles. */
  noun: string;
  /** Folder under DATA_DIR. It is also the API path segment and the export bundle's kind. */
  folder: string;
  table: string;
  namePattern: RegExp;
  maxDimension: number;
  updateSchema: ZodType<{ name: string }>;
  nameTaken: (name: string) => string;
  storage: ReturnType<typeof createCustomEmojisStorage> | ReturnType<typeof createCustomStickersStorage>;
};

function readDimension(raw: string | undefined): number | null {
  if (!raw) return null;
  const value = parseInt(raw, 10);
  return Number.isInteger(value) && value > 0 ? value : null;
}

function registerCustomImageRoutes(app: FastifyInstance, kind: CustomImageKind) {
  const { noun, storage } = kind;
  const root = join(DATA_DIR, kind.folder);
  const tooLargeError = `Custom ${noun}s must be at most ${kind.maxDimension}x${kind.maxDimension}px.`;

  function ensureDir() {
    if (!existsSync(root)) {
      mkdirSync(root, { recursive: true });
    }
    return root;
  }

  function withUrl<T extends { filePath: string }>(row: T) {
    return { ...row, url: `/api/${kind.folder}/file/${encodeURIComponent(row.filePath)}` };
  }

  function dimensionTooLarge(value: number | null): boolean {
    return value !== null && value > kind.maxDimension;
  }

  function isUniqueNameError(error: unknown): boolean {
    return isFileUniqueConstraintError(error, kind.table, ["name"]);
  }

  // List
  app.get("/", async () => {
    const rows = (await storage.list()) as CustomImageRow[];
    return rows.map(withUrl);
  });

  // Upload (multipart: file + name [+ width, height])
  app.post("/upload", async (req, reply) => {
    const data = await req.file();
    if (!data) return reply.status(400).send({ error: "No file uploaded" });

    const ext = extname(data.filename).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      return reply.status(400).send({ error: `Unsupported file type: ${ext}` });
    }

    const dir = ensureDir();
    const filename = `${newId()}${ext}`;
    let filePath: string;
    try {
      filePath = assertInsideDir(root, join(dir, filename));
    } catch {
      return reply.status(400).send({ error: "Invalid path" });
    }

    const cleanup = () => {
      if (existsSync(filePath)) unlinkSync(filePath);
    };
    // Write the bytes, then validate the fields (fields after the file part are only
    // available once the stream is consumed). Roll the file back on any rejection.
    try {
      await pipeline(data.file, createWriteStream(filePath));
    } catch (err) {
      cleanup();
      logger.warn(err, "Failed to receive custom %s upload %s", noun, filename);
      return reply.status(400).send({ error: `Failed to read uploaded ${noun} image.` });
    }

    const fields = data.fields as Record<string, { value?: string } | undefined>;
    const name = (fields?.name?.value ?? "").trim().toLowerCase();
    let width = readDimension(fields?.width?.value);
    let height = readDimension(fields?.height?.value);

    if (!kind.namePattern.test(name)) {
      cleanup();
      return reply.status(400).send({ error: "Name must be 1-32 lowercase letters, numbers, or underscores." });
    }
    if (dimensionTooLarge(width) || dimensionTooLarge(height)) {
      cleanup();
      return reply.status(400).send({ error: tooLargeError });
    }
    try {
      const dimensions = await readImageDimensionsFromFile(filePath);
      width = dimensions.width;
      height = dimensions.height;
    } catch (err) {
      cleanup();
      logger.warn(err, "Failed to validate custom %s dimensions for %s", noun, filename);
      return reply.status(400).send({ error: `Could not read ${noun} image dimensions.` });
    }
    if (dimensionTooLarge(width) || dimensionTooLarge(height)) {
      cleanup();
      return reply.status(400).send({ error: tooLargeError });
    }
    if (await storage.getByName(name)) {
      cleanup();
      return reply.status(409).send({ error: kind.nameTaken(name) });
    }

    try {
      const created = await storage.create({ name, filePath: filename, width, height });
      if (!created) throw new Error("create returned no row");
      return withUrl(created as CustomImageRow);
    } catch (err) {
      cleanup();
      if (isUniqueNameError(err)) {
        return reply.status(409).send({ error: kind.nameTaken(name) });
      }
      logger.error(err, "Failed to persist custom %s %s", noun, filename);
      return reply.status(500).send({ error: `Failed to save custom ${noun}` });
    }
  });

  // Serve the image
  app.get<{ Params: { filename: string } }>("/file/:filename", async (req, reply) => {
    const { filename } = req.params;
    if (filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
      return reply.status(400).send({ error: "Invalid path" });
    }
    const filePath = resolveFlatMediaFile(root, filename);
    if (!filePath || !existsSync(filePath)) return notFound(reply, "Not found");
    const image = await validateImageAssetFile(filePath, filename);
    if (!image) return notFound(reply, "Not found");
    return sendValidatedMediaFile(reply, image, { method: req.method, rangeHeader: req.headers.range });
  });

  // Rename
  app.patch<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const existing = (await storage.getById(req.params.id)) as CustomImageRow | null;
    if (!existing) return notFound(reply, `Custom ${noun} not found`);
    const data = kind.updateSchema.parse(req.body);
    const name = data.name.toLowerCase();
    const dup = await storage.getByName(name);
    if (dup && dup.id !== req.params.id) {
      return reply.status(409).send({ error: kind.nameTaken(name) });
    }
    try {
      const updated = (await storage.update(req.params.id, { name })) as CustomImageRow | null;
      if (!updated) return notFound(reply, `Custom ${noun} not found`);
      return withUrl(updated);
    } catch (err) {
      if (isUniqueNameError(err)) {
        return reply.status(409).send({ error: kind.nameTaken(name) });
      }
      logger.error(err, "Failed to rename custom %s %s", noun, existing.id);
      return reply.status(500).send({ error: `Failed to rename custom ${noun}` });
    }
  });

  // Delete (+ remove the file)
  app.delete<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const existing = (await storage.getById(req.params.id)) as CustomImageRow | null;
    if (!existing) return notFound(reply, `Custom ${noun} not found`);
    await storage.remove(req.params.id);
    try {
      const fp = resolveFlatMediaFile(root, existing.filePath);
      if (fp && existsSync(fp)) unlinkSync(fp);
    } catch (err) {
      logger.warn(err, "Failed to remove custom %s file %s", noun, existing.filePath);
    }
    // Its picture vector goes with it.
    await forgetDeletedAssetPictures();
    return { success: true };
  });

  // Export a set (all, or a selected subset) as a portable JSON bundle
  app.post<{ Body: { ids?: string[] } }>("/export", async (req) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids : null;
    const rows = (await storage.list()) as CustomImageRow[];
    const selected = ids ? rows.filter((row) => ids.includes(row.id)) : rows;

    const items: Array<{
      name: string;
      width: number | null;
      height: number | null;
      description?: string;
      dataUrl: string;
    }> = [];
    for (const row of selected) {
      const filePath = resolveFlatMediaFile(root, row.filePath);
      const mime = MIME_BY_EXT[extname(row.filePath).toLowerCase()];
      if (!mime || !filePath) continue;
      try {
        const buf = await readFile(filePath);
        if (!validateImageAssetBuffer(buf, row.filePath)) continue;
        items.push({
          name: row.name,
          width: row.width,
          height: row.height,
          ...(row.description ? { description: row.description } : {}),
          dataUrl: `data:${mime};base64,${bytesToBase64(buf)}`,
        });
      } catch (err) {
        logger.warn(err, "Skipping custom %s %s during export (file unreadable)", noun, row.name);
      }
    }

    return { kind: `marinara.${kind.folder}`, version: 1, exportedAt: new Date().toISOString(), [`${noun}s`]: items };
  });

  // Import a set (JSON bundle of base64 images); duplicates are skipped
  app.post<{
    Body: Record<
      string,
      Array<{ name?: unknown; dataUrl?: unknown; width?: unknown; height?: unknown; description?: unknown }> | undefined
    >;
  }>("/import", async (req) => {
    const list = req.body?.[`${noun}s`];
    const entries = Array.isArray(list) ? list : [];
    let imported = 0;
    let skipped = 0;

    for (const entry of entries) {
      const name = typeof entry.name === "string" ? entry.name.trim().toLowerCase() : "";
      const dataUrl = typeof entry.dataUrl === "string" ? entry.dataUrl : "";
      const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
      const mime = (match?.[1] ?? "").toLowerCase();
      const base64 = match?.[2] ?? "";
      const ext = EXT_BY_MIME[mime];

      if (!kind.namePattern.test(name) || !ext || !base64) {
        skipped++;
        continue;
      }
      if (await storage.getByName(name)) {
        skipped++;
        continue;
      }

      const buffer = Buffer.from(base64, "base64");
      if (!validateImageAssetBuffer(buffer, `${noun}${ext}`)) {
        skipped++;
        continue;
      }
      const dimensions = readImageDimensionsFromBuffer(buffer);
      if (!dimensions) {
        skipped++;
        continue;
      }
      const width = dimensions.width;
      const height = dimensions.height;
      if (dimensionTooLarge(width) || dimensionTooLarge(height)) {
        skipped++;
        continue;
      }

      const dir = ensureDir();
      const filename = `${newId()}${ext}`;
      let filePath: string;
      try {
        filePath = assertInsideDir(root, join(dir, filename));
      } catch {
        skipped++;
        continue;
      }

      try {
        await writeFile(filePath, buffer);
        await storage.create({
          name,
          filePath: filename,
          width,
          height,
          description: normalizeGalleryDescription(entry.description),
        });
        imported++;
      } catch (err) {
        if (existsSync(filePath)) unlinkSync(filePath);
        logger.warn(err, "Skipping custom %s %s during import", noun, name);
        skipped++;
      }
    }

    return { success: true, imported, skipped };
  });
}

export async function customEmojisRoutes(app: FastifyInstance) {
  registerCustomImageRoutes(app, {
    noun: "emoji",
    folder: "custom-emojis",
    table: "custom_emojis",
    namePattern: CUSTOM_EMOJI_NAME_PATTERN,
    maxDimension: CUSTOM_EMOJI_MAX_DIMENSION,
    updateSchema: updateCustomEmojiSchema,
    nameTaken: (name) => `An emoji named ":${name}:" already exists.`,
    storage: createCustomEmojisStorage(app.db),
  });
}

export async function customStickersRoutes(app: FastifyInstance) {
  registerCustomImageRoutes(app, {
    noun: "sticker",
    folder: "custom-stickers",
    table: "custom_stickers",
    namePattern: CUSTOM_STICKER_NAME_PATTERN,
    maxDimension: CUSTOM_STICKER_MAX_DIMENSION,
    updateSchema: updateCustomStickerSchema,
    nameTaken: (name) => `A sticker named "sticker:${name}:" already exists.`,
    storage: createCustomStickersStorage(app.db),
  });
}
