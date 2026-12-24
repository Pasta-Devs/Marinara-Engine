import type { FastifyInstance } from "fastify";
import { RESOURCE_LIST_RATE_LIMIT } from "../middleware/rate-limit.js";
import { logger } from "../lib/logger.js";
import { NotAvailableOnDeviceError } from "../lib/app-error.js";
import { temporaryPathFor } from "../platform/atomic-write.js";
import { join, extname, basename, dirname, relative, resolve, sep } from "../platform/host-path.js";
import { z } from "zod";
import { assetTagNeedsMatch, base64ToBytes, utf8ByteLength } from "@marinara-engine/shared";
import {
  GAME_ASSETS_DIR,
  buildAssetManifest,
  getAssetManifest,
  openRealGameAssets,
  readGameAssetMeta,
  writeGameAssetFile,
  writeGameAssetMeta,
  type RealGameAssets,
} from "../services/game/asset-manifest.service.js";
import { folderContainsBundledGameAssets, isBundledGameAsset } from "../services/game/native-game-assets.js";
import {
  isAssetMeaningMatchEnabled,
  rankAssetsByMeaning,
  setAssetMeaningMatchEnabled,
  warmAssetMeaningVectorsLater,
} from "../services/game/asset-meaning-match.service.js";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { getSharp } from "../utils/sharp.js";
import { openFolderInFileManager } from "../platform/open-folder-in-file-manager.js";
import { fileInfoSync, makeFolderSync, openFileForReading, readFileBytes, realPathSync } from "../platform/files.js";
import { parseThumbnailWidth, resolveThumbPath } from "../services/image/image-thumbnail.js";
import {
  sendValidatedMediaFile,
  validateImageAssetFile,
  type ValidatedVideoFile,
} from "../utils/media-file-security.js";
import { notFound } from "../utils/not-found.js";
import { openUnchangedMusicFile, pickMusicFolder } from "../platform/local-music-folder.js";
import {
  MIME_MAP,
  MUSIC_FILE_EXTENSIONS,
  IMAGE_EXTS,
  TEXT_EXTS,
  VALID_CATEGORIES,
  MAX_UPLOAD_BYTES,
  MAX_TEXT_BYTES,
  isSafePath,
  musicDjFolderFile,
  cleanupFile,
  sanitizeAssetFilename,
  uniqueFilename,
  prepareAssetTarget,
  finishAssetUpload,
  shouldNormalizeGeneratedBackground,
  normalizeGeneratedBackgroundBuffer,
  normalizeGeneratedBackgroundFile,
  buildTree,
  moveGameAssetFiles,
  copyGameAssetFiles,
  deleteGameAssetFiles,
} from "../services/game/game-asset-files.js";

const uploadSchema = z.object({
  /** Category: music, ambient, sfx, sprites, backgrounds */
  category: z.string().refine((c) => VALID_CATEGORIES.has(c), "Invalid category"),
  /** Sub-category folder, e.g. "combat", "custom", "generic-fantasy" */
  subcategory: z.string().max(100),
  /** Filename (including extension) */
  filename: z.string().min(1).max(200),
  /** Base64-encoded file data (with or without data URL prefix) */
  data: z.string().min(1),
});

function fieldValue(fields: unknown, name: string): string | undefined {
  const value = (fields as Record<string, { value?: unknown } | undefined> | undefined)?.[name]?.value;
  return typeof value === "string" ? value : undefined;
}

/**
 * Register all game-asset routes on the given Fastify instance.
 *
 * Endpoints:
 * - GET  /manifest
 * - POST /rescan
 * - GET  /meaning-match
 * - PUT  /meaning-match
 * - POST /resolve
 * - GET  /file/*
 * - POST /upload
 * - DELETE /file/*
 * - POST /open-folder
 * - GET  /tree
 * - PATCH /folders/description
 * - POST /folders
 * - DELETE /folders/*
 * - POST /rename
 * - POST /move
 * - POST /copy
 * - POST /move-bulk
 * - POST /copy-bulk
 * - POST /delete-bulk
 * - GET  /file-content/*
 * - PUT  /file-content/*
 * - GET  /file-info/*
 *
 * @param app - Fastify instance
 */
export async function gameAssetsRoutes(app: FastifyInstance) {
  app.get("/manifest", { config: { rateLimit: RESOURCE_LIST_RATE_LIMIT } }, async () => {
    return getAssetManifest();
  });

  app.post("/rescan", async () => {
    const manifest = buildAssetManifest();
    warmAssetMeaningVectorsLater(app.db);
    return { scannedAt: manifest.scannedAt, count: manifest.count };
  });

  // GET/PUT /game-assets/meaning-match
  // "Match assets by meaning": off by default, since the first run vectorizes the whole library.
  app.get("/meaning-match", async () => ({ enabled: await isAssetMeaningMatchEnabled(app.db) }));

  app.put("/meaning-match", async (req) => {
    const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
    await setAssetMeaningMatchEnabled(app.db, enabled);
    if (enabled) warmAssetMeaningVectorsLater(app.db);
    return { enabled };
  });

  // POST /game-assets/resolve
  // Game Mode's requests matched by meaning, best first, for the client's shared resolver to try before keywords.
  app.post("/resolve", async (req) => {
    const { requests } = z
      .object({
        requests: z
          .array(
            z.object({
              tag: z.string().trim().min(1).max(1_000),
              category: z.enum(["music", "sfx", "ambient", "backgrounds"]),
            }),
          )
          .max(50),
      })
      .parse(req.body);
    if (!(await isAssetMeaningMatchEnabled(app.db))) return { enabled: false, matches: requests.map(() => []) };
    const manifest = getAssetManifest();
    const matches: string[][] = [];
    for (const request of requests) {
      matches.push(
        assetTagNeedsMatch(request.tag, request.category, manifest.assets)
          ? await rankAssetsByMeaning(app.db, request.tag, request.category, { manifest })
          : [],
      );
    }
    return { enabled: true, matches };
  });

  // GET /game-assets/file/*
  // Serves any file under game-assets/ by relative path
  app.get("/file/*", async (req, reply) => {
    const wildcard = (req.params as Record<string, string>)["*"];
    if (!wildcard || !isSafePath(wildcard)) {
      return reply.status(400).send({ error: "Invalid path" });
    }

    const safeRelativePath = wildcard
      .split("/")
      .map((segment) => basename(segment))
      .join("/");
    if (safeRelativePath !== wildcard) {
      return reply.status(400).send({ error: "Invalid path" });
    }
    let assets: RealGameAssets;
    let filePath: string;
    try {
      assets = openRealGameAssets();
      filePath = realPathSync(resolve(GAME_ASSETS_DIR, safeRelativePath));
      const rootPrefix = assets.root.endsWith(sep) ? assets.root : `${assets.root}${sep}`;
      if (!filePath.startsWith(rootPrefix)) throw new Error("Asset path escapes the game-assets directory");
    } catch {
      return notFound(reply, "Asset not found");
    }

    const ext = extname(wildcard).toLowerCase();
    const mime = MIME_MAP[ext] ?? "application/octet-stream";

    if (IMAGE_EXTS.has(ext)) {
      const image = await validateImageAssetFile(filePath, safeRelativePath, { allowSvg: true });
      if (!image) return notFound(reply, "Asset not found");
      // A generated preview is a passive picture even if the source path is swapped after validation.
      const width = parseThumbnailWidth((req.query as { w?: string }).w);
      // The store at the folder's real place, so the preview is keyed by the file's real path.
      const thumbPath = width ? await resolveThumbPath(assets, relative(assets.root, filePath), width, image) : null;
      if (thumbPath) {
        await image.handle.close().catch(() => undefined);
        return reply
          .header("Content-Type", MIME_MAP[extname(thumbPath)] ?? "image/webp")
          .header("Cache-Control", "public, max-age=604800")
          .send((await openFileForReading(thumbPath)).createReadStream());
      }
      if (image.isSvg) reply.header("Content-Security-Policy", "sandbox; default-src 'none'");
      return sendValidatedMediaFile(reply, image, {
        method: req.method,
        rangeHeader: req.headers.range,
        cacheControl: "public, max-age=604800",
      });
    }
    if (MUSIC_FILE_EXTENSIONS.has(ext)) {
      // The checked real path, opened and sent in parts with the ranges audio elements ask for: the phone build's
      // router has no reply.sendFile() (#11270). Cache-Control stays public, max-age=0, which @fastify/static sent.
      let handle: ValidatedVideoFile["handle"] | undefined;
      let file: Awaited<ReturnType<ValidatedVideoFile["handle"]["stat"]>>;
      try {
        handle = await openFileForReading(filePath);
        file = await handle.stat();
        if (!file.isFile()) throw new Error("Not a file");
      } catch {
        await handle?.close().catch(() => undefined);
        return notFound(reply, "Asset not found");
      }
      reply.header("Content-Type", mime);
      return sendValidatedMediaFile(
        reply,
        { mimeType: mime, handle, size: file.size, mtimeMs: file.mtimeMs },
        { method: req.method, rangeHeader: req.headers.range },
      );
    }
    return reply
      .header("Content-Type", "application/octet-stream")
      .header("Content-Disposition", `attachment; filename="${basename(safeRelativePath).replace(/["\\]/g, "_")}"`)
      .header("Cache-Control", "no-store")
      .send((await openFileForReading(filePath)).createReadStream());
  });

  // GET /game-assets/local-music-file?path=:encoded
  // Serves an audio file selected through the local music folder picker.
  app.get("/local-music-file", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Custom music folder picker" })) return;

    const { path: encoded } = (req.query as { path?: string }) ?? {};
    if (!encoded) {
      return reply.status(400).send({ error: "Missing music file" });
    }

    let filePath = "";
    try {
      filePath = new TextDecoder("utf-8", { ignoreBOM: true }).decode(base64ToBytes(encoded));
    } catch {
      return reply.status(400).send({ error: "Invalid music file" });
    }

    const ext = extname(filePath).toLowerCase();
    if (!MUSIC_FILE_EXTENSIONS.has(ext)) {
      return reply.status(400).send({ error: "Unsupported music file type" });
    }

    // A file outside the Music DJ folders answers like a missing one, so the route cannot probe the device.
    const canonicalPath = await musicDjFolderFile(app.db, filePath);
    let isFile = false;
    try {
      isFile = !!canonicalPath && fileInfoSync(canonicalPath).isFile;
    } catch {
      isFile = false;
    }
    // The real file must be audio too: a link named like a track can point at any file in the folder's tree.
    const realExt = canonicalPath ? extname(canonicalPath).toLowerCase() : "";
    if (!canonicalPath || !isFile || !MUSIC_FILE_EXTENSIONS.has(realExt)) {
      return notFound(reply, "Music file not found");
    }

    // Bind the check to the file actually opened (#8915): see openUnchangedMusicFile.
    const file = await openUnchangedMusicFile(canonicalPath, (path) => musicDjFolderFile(app.db, path));
    if (!file) return notFound(reply, "Music file not found");

    // Sent from that handle, with the byte ranges WebKit's audio element needs before it plays a source (#11270).
    return sendValidatedMediaFile(
      reply,
      { ...file, mimeType: MIME_MAP[realExt] ?? "application/octet-stream" },
      { method: req.method, rangeHeader: req.headers.range, cacheControl: "private, max-age=60" },
    );
  });

  app.post("/upload", async (req, reply) => {
    const contentType = req.headers["content-type"] ?? "";
    if (contentType.includes("multipart/form-data")) {
      const file = await req.file({ limits: { fileSize: MAX_UPLOAD_BYTES + 1 } });
      if (!file) {
        return reply.status(400).send({ error: "No file uploaded" });
      }

      const category = fieldValue(file.fields, "category") ?? "";
      const subcategory = fieldValue(file.fields, "subcategory") ?? "custom";
      if (!VALID_CATEGORIES.has(category)) {
        return reply.status(400).send({ error: "Invalid category" });
      }

      let target;
      try {
        target = prepareAssetTarget(category, subcategory, file.filename);
      } catch (error) {
        return reply.status(400).send({ error: error instanceof Error ? error.message : "Invalid upload" });
      }

      const { assets } = target;
      // A short hidden name beside the target: the store's write streams to a temporary name of its own first.
      const tempPath = temporaryPathFor(join(dirname(target.targetPath), "upload"));
      try {
        await assets.write(tempPath, file.file);
      } catch (error) {
        cleanupFile(assets, tempPath);
        const truncated = (file.file as typeof file.file & { truncated?: boolean }).truncated === true;
        return reply.status(truncated ? 400 : 500).send({
          error: truncated
            ? `File too large: ${file.filename} exceeds the 50MB upload limit.`
            : "Failed to upload file",
          ...(truncated ? {} : { detail: String(error) }),
        });
      }

      const writtenSize = assets.statSync(tempPath)?.size ?? 0;
      const ext = extname(file.filename).toLowerCase();
      const isTextFile = TEXT_EXTS.has(ext);
      const maxBytes = isTextFile ? MAX_TEXT_BYTES : MAX_UPLOAD_BYTES;
      const maxLabel = isTextFile ? "10MB" : "50MB";

      if (writtenSize > maxBytes || (file.file as typeof file.file & { truncated?: boolean }).truncated === true) {
        cleanupFile(assets, tempPath);
        return reply.status(400).send({
          error: `File too large: ${file.filename} is ${(writtenSize / 1024 / 1024).toFixed(1)} MB. Max size: ${maxLabel}.`,
        });
      }

      try {
        await normalizeGeneratedBackgroundFile(
          category,
          subcategory,
          assets,
          tempPath,
          extname(target.safeName).toLowerCase(),
        );
        const processedSize = assets.statSync(tempPath)?.size ?? 0;
        if (processedSize > maxBytes) {
          cleanupFile(assets, tempPath);
          return reply.status(400).send({
            error: `File too large after processing: ${file.filename} is ${(processedSize / 1024 / 1024).toFixed(1)} MB. Max size: ${maxLabel}.`,
          });
        }

        if (assets.lstatSync(target.targetPath)) {
          cleanupFile(assets, tempPath);
          return reply.status(409).send({ error: "A file with that name already exists" });
        }
        assets.moveSync(tempPath, target.targetPath);
      } catch (error) {
        cleanupFile(assets, tempPath);
        return reply.status(500).send({ error: "Failed to process uploaded file", detail: String(error) });
      }
      return finishAssetUpload(category, subcategory, target.safeName);
    }

    const { category, subcategory, filename, data } = uploadSchema.parse(req.body);

    if (!isSafePath(subcategory) || !isSafePath(filename)) {
      return reply.status(400).send({ error: "Invalid path segments" });
    }

    let target;
    try {
      target = prepareAssetTarget(category, subcategory, filename);
    } catch (error) {
      return reply.status(400).send({ error: error instanceof Error ? error.message : "Invalid upload" });
    }

    // Strip data URL prefix if present
    const base64Match = data.match(/^data:[^;]+;base64,(.+)$/);
    const rawBase64 = base64Match ? base64Match[1]! : data;
    let buffer: Uint8Array = Buffer.from(rawBase64, "base64");

    const ext = extname(filename).toLowerCase();
    const isTextFile = TEXT_EXTS.has(ext);
    const maxBytes = isTextFile ? MAX_TEXT_BYTES : MAX_UPLOAD_BYTES;
    const maxLabel = isTextFile ? "10MB" : "50MB";

    if (buffer.length > maxBytes) {
      return reply.status(400).send({
        error: `File too large: ${filename} is ${(buffer.length / 1024 / 1024).toFixed(1)} MB. Max size: ${maxLabel}.`,
      });
    }

    if (shouldNormalizeGeneratedBackground(category, subcategory, ext)) {
      buffer = await normalizeGeneratedBackgroundBuffer(buffer, ext);
    }
    if (buffer.length > maxBytes) {
      return reply.status(400).send({
        error: `File too large after processing: ${filename} is ${(buffer.length / 1024 / 1024).toFixed(1)} MB. Max size: ${maxLabel}.`,
      });
    }

    writeGameAssetFile(target.assets.pathOf(target.targetPath), buffer);

    return finishAssetUpload(category, subcategory, target.safeName);
  });

  app.delete("/file/*", async (req, reply) => {
    const wildcard = (req.params as Record<string, string>)["*"];
    if (!wildcard || !isSafePath(wildcard)) {
      return reply.status(400).send({ error: "Invalid path" });
    }

    const filePath = join(GAME_ASSETS_DIR, wildcard);
    let assets: RealGameAssets;
    let entry: string;
    try {
      assets = openRealGameAssets();
      entry = assets.entry(wildcard);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }
    if (!assets.existsSync(entry)) {
      return notFound(reply, "Asset not found");
    }
    if (isBundledGameAsset(filePath)) {
      return reply.status(403).send({ error: "Cannot delete native assets" });
    }

    assets.removeSync(entry);

    buildAssetManifest();

    return { deleted: wildcard };
  });

  app.post("/open-folder", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { loopbackOnly: true, feature: "Game assets folder opening" })) return;
    const { subfolder } = (req.body as { subfolder?: string }) ?? {};
    const folder = subfolder && isSafePath(subfolder) ? subfolder : "";
    const target = join(GAME_ASSETS_DIR, folder);
    let assets: RealGameAssets;
    let realTarget: string;
    try {
      assets = openRealGameAssets();
      realTarget = assets.folder(folder);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }
    if (!assets.existsSync(realTarget)) makeFolderSync(assets.pathOf(realTarget));
    try {
      await openFolderInFileManager(assets.pathOf(realTarget));
    } catch (err) {
      if (err instanceof NotAvailableOnDeviceError) throw err;
      logger.warn(err, "Could not open game assets folder");
      return reply.status(500).send({ error: "Could not open game assets folder" });
    }
    return reply.send({ ok: true, path: target });
  });

  app.post("/pick-local-music-folder", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Custom music folder picker" })) return;
    const selected = await pickMusicFolder();
    if (!selected) return reply.status(400).send({ success: false, error: "No folder selected" });
    return { success: true, path: selected };
  });

  app.get("/tree", async () => {
    const meta = readGameAssetMeta();
    const children = buildTree(GAME_ASSETS_DIR, "", meta);
    return { name: "game-assets", path: "", type: "folder" as const, children, description: meta[""]?.description };
  });

  app.patch("/folders/description", async (req, reply) => {
    const schema = z.object({
      path: z.string().min(1).max(300),
      description: z.string().max(500),
    });
    const { path: folderPath, description } = schema.parse(req.body);

    if (!isSafePath(folderPath)) {
      return reply.status(400).send({ error: "Invalid folder path" });
    }

    let assets: RealGameAssets;
    let target: string;
    try {
      assets = openRealGameAssets();
      target = assets.folder(folderPath);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }

    if (!assets.existsSync(target) || !fileInfoSync(assets.pathOf(target)).isDirectory) {
      return notFound(reply, "Folder not found");
    }

    const meta = readGameAssetMeta();
    if (description.trim()) {
      meta[folderPath] = { ...meta[folderPath], description: description.trim() };
    } else {
      delete meta[folderPath]?.description;
      if (meta[folderPath] && Object.keys(meta[folderPath]).length === 0) {
        delete meta[folderPath];
      }
    }
    writeGameAssetMeta(meta);
    return { path: folderPath, description: description.trim() || null };
  });

  app.post("/folders", async (req, reply) => {
    const schema = z.object({
      path: z.string().min(1).max(300),
    });
    const { path: folderPath } = schema.parse(req.body);

    if (!isSafePath(folderPath)) {
      return reply.status(400).send({ error: "Invalid folder path" });
    }

    let assets: RealGameAssets;
    let target: string;
    try {
      assets = openRealGameAssets();
      target = assets.folder(folderPath);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }

    if (assets.existsSync(target)) {
      return reply.status(409).send({ error: "Folder already exists" });
    }

    makeFolderSync(assets.pathOf(target));
    buildAssetManifest();
    return { created: folderPath };
  });

  app.delete("/folders/*", async (req, reply) => {
    const wildcard = (req.params as Record<string, string>)["*"];
    if (!wildcard || !isSafePath(wildcard)) {
      return reply.status(400).send({ error: "Invalid folder path" });
    }

    const folderPath = join(GAME_ASSETS_DIR, wildcard);
    // Checked on the normalized path, so "sprites/" or "sprites/." is still the sprites category. Lower-cased because a
    // case-insensitive disk (macOS, Windows) opens "Sprites" as the same folder.
    const folderName = relative(GAME_ASSETS_DIR, folderPath).toLowerCase();
    if (!folderName || VALID_CATEGORIES.has(folderName)) {
      return reply.status(403).send({ error: "Cannot delete root category folders" });
    }
    let assets: RealGameAssets;
    let target: string;
    try {
      assets = openRealGameAssets();
      target = assets.entry(wildcard);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }

    if (!assets.existsSync(target)) {
      return notFound(reply, "Folder not found");
    }

    if (!fileInfoSync(assets.pathOf(target)).isDirectory) {
      return reply.status(400).send({ error: "Not a directory" });
    }

    if (folderContainsBundledGameAssets(folderPath)) {
      return reply.status(403).send({ error: "Cannot delete folders containing native assets" });
    }

    const entries = assets.listSync(target);
    const visibleEntries = entries.filter((e) => !e.startsWith("."));
    const recursive = (req.query as { recursive?: string }).recursive === "true";

    if (visibleEntries.length > 0 && !recursive) {
      return reply.status(400).send({ error: "Folder is not empty", fileCount: visibleEntries.length });
    }

    try {
      if (recursive && visibleEntries.length > 0) {
        await assets.remove(target);
      } else {
        assets.removeEmptyFolderSync(target);
      }
    } catch (err) {
      return reply.status(500).send({ error: "Failed to delete folder", detail: String(err) });
    }

    buildAssetManifest();
    return { deleted: wildcard, recursive };
  });

  app.post("/rename", async (req, reply) => {
    const schema = z.object({
      path: z.string().min(1).max(500),
      newName: z.string().min(1).max(200),
    });
    const { path: filePath, newName } = schema.parse(req.body);

    if (!isSafePath(filePath) || !isSafePath(newName)) {
      return reply.status(400).send({ error: "Invalid path or name" });
    }

    let assets: RealGameAssets;
    let oldFull: string;
    try {
      assets = openRealGameAssets();
      oldFull = assets.entry(filePath);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }

    if (!assets.existsSync(oldFull)) {
      return notFound(reply, "File not found");
    }

    // The new name goes in the same checked real folder.
    const newFull = join(dirname(oldFull), sanitizeAssetFilename(newName));

    if (assets.lstatSync(newFull)) {
      return reply.status(409).send({ error: "A file with that name already exists" });
    }

    assets.moveSync(oldFull, newFull);
    buildAssetManifest();
    const rel = filePath.replace(/\/[^/]+$/, "");
    const newRel = rel ? `${rel}/${basename(newFull)}` : basename(newFull);
    return { oldPath: filePath, newPath: newRel };
  });

  app.post("/move", async (req, reply) => {
    const schema = z.object({
      path: z.string().min(1).max(500),
      targetFolder: z.string().min(1).max(300),
    });
    const { path: filePath, targetFolder } = schema.parse(req.body);

    if (!isSafePath(filePath) || !isSafePath(targetFolder)) {
      return reply.status(400).send({ error: "Invalid path or target folder" });
    }

    let assets: RealGameAssets;
    let oldFull: string;
    try {
      assets = openRealGameAssets();
      oldFull = assets.entry(filePath);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }

    if (!assets.existsSync(oldFull)) {
      return notFound(reply, "File not found");
    }

    if (!fileInfoSync(assets.pathOf(oldFull)).isFile) {
      return reply.status(400).send({ error: "Not a file" });
    }
    if (isBundledGameAsset(join(GAME_ASSETS_DIR, filePath))) {
      return reply.status(403).send({ error: "Cannot move native assets" });
    }

    let destDir: string;
    try {
      destDir = assets.folder(targetFolder);
    } catch {
      return reply.status(400).send({ error: "Target escapes game assets directory" });
    }

    if (!assets.existsSync(destDir)) makeFolderSync(assets.pathOf(destDir));

    const safeName = uniqueFilename(assets, destDir, basename(filePath));
    const newFull = join(destDir, safeName);
    assets.moveSync(oldFull, newFull);
    buildAssetManifest();

    const newRel = `${targetFolder}/${safeName}`;
    return { oldPath: filePath, newPath: newRel };
  });

  app.post("/copy", async (req, reply) => {
    const schema = z.object({
      path: z.string().min(1).max(500),
      targetFolder: z.string().min(1).max(300),
    });
    const { path: filePath, targetFolder } = schema.parse(req.body);

    if (!isSafePath(filePath) || !isSafePath(targetFolder)) {
      return reply.status(400).send({ error: "Invalid path or target folder" });
    }

    let assets: RealGameAssets;
    let oldFull: string;
    try {
      assets = openRealGameAssets();
      oldFull = assets.entry(filePath);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }

    if (!assets.existsSync(oldFull)) {
      return notFound(reply, "File not found");
    }

    let destDir: string;
    try {
      destDir = assets.folder(targetFolder);
    } catch {
      return reply.status(400).send({ error: "Target escapes game assets directory" });
    }

    if (!assets.existsSync(destDir)) makeFolderSync(assets.pathOf(destDir));

    const safeName = uniqueFilename(assets, destDir, basename(filePath));
    const newFull = join(destDir, safeName);
    assets.copySync(oldFull, newFull);
    buildAssetManifest();

    const newRel = `${targetFolder}/${safeName}`;
    return { sourcePath: filePath, newPath: newRel };
  });

  app.post("/move-bulk", async (req, reply) => {
    const schema = z.object({
      paths: z.array(z.string().min(1).max(500)).min(1).max(100),
      targetFolder: z.string().min(1).max(300),
    });
    const { paths, targetFolder } = schema.parse(req.body);

    if (!isSafePath(targetFolder)) {
      return reply.status(400).send({ error: "Invalid target folder" });
    }
    let assets: RealGameAssets;
    let destDir: string;
    try {
      assets = openRealGameAssets();
      destDir = assets.folder(targetFolder);
    } catch {
      return reply.status(400).send({ error: "Target escapes game assets directory" });
    }
    if (!assets.existsSync(destDir)) makeFolderSync(assets.pathOf(destDir));

    const { succeeded, failed } = moveGameAssetFiles(assets, destDir, paths);
    return { succeeded, failed, targetFolder };
  });

  app.post("/copy-bulk", async (req, reply) => {
    const schema = z.object({
      paths: z.array(z.string().min(1).max(500)).min(1).max(100),
      targetFolder: z.string().min(1).max(300),
    });
    const { paths, targetFolder } = schema.parse(req.body);

    if (!isSafePath(targetFolder)) {
      return reply.status(400).send({ error: "Invalid target folder" });
    }
    let assets: RealGameAssets;
    let destDir: string;
    try {
      assets = openRealGameAssets();
      destDir = assets.folder(targetFolder);
    } catch {
      return reply.status(400).send({ error: "Target escapes game assets directory" });
    }
    if (!assets.existsSync(destDir)) makeFolderSync(assets.pathOf(destDir));

    const { succeeded, failed } = copyGameAssetFiles(assets, destDir, paths);
    return { succeeded, failed, targetFolder };
  });

  app.post("/delete-bulk", async (req) => {
    const schema = z.object({
      paths: z.array(z.string().min(1).max(500)).min(1).max(100),
    });
    const { paths } = schema.parse(req.body);

    return deleteGameAssetFiles(paths);
  });

  app.get("/file-content/*", async (req, reply) => {
    const wildcard = (req.params as Record<string, string>)["*"];
    if (!wildcard || !isSafePath(wildcard)) {
      return reply.status(400).send({ error: "Invalid path" });
    }

    let assets: RealGameAssets;
    let filePath: string;
    try {
      assets = openRealGameAssets();
      filePath = assets.entry(wildcard);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }

    if (!assets.existsSync(filePath)) {
      return notFound(reply, "File not found");
    }

    if (!fileInfoSync(assets.pathOf(filePath)).isFile) {
      return reply.status(400).send({ error: "Not a file" });
    }

    const ext = extname(wildcard).toLowerCase();
    if (!TEXT_EXTS.has(ext)) {
      return reply.status(400).send({ error: "Not a text file" });
    }

    // ignoreBOM keeps a leading byte-order mark in the text, as Node's UTF-8 reading did.
    const content = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await readFileBytes(assets.pathOf(filePath)));
    return { content };
  });

  app.put("/file-content/*", async (req, reply) => {
    const wildcard = (req.params as Record<string, string>)["*"];
    if (!wildcard || !isSafePath(wildcard)) {
      return reply.status(400).send({ error: "Invalid path" });
    }

    let assets: RealGameAssets;
    let filePath: string;
    try {
      assets = openRealGameAssets();
      filePath = assets.entry(wildcard);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }

    const body = req.body as { content?: string };
    if (typeof body.content !== "string") {
      return reply.status(400).send({ error: "Missing content" });
    }
    if (utf8ByteLength(body.content) > MAX_TEXT_BYTES) {
      return reply.status(413).send({ error: `File too large (max ${MAX_TEXT_BYTES} bytes)` });
    }

    const ext = extname(wildcard).toLowerCase();
    if (!TEXT_EXTS.has(ext)) {
      return reply.status(400).send({ error: "Not a text file" });
    }

    // Saved as a new file renamed into place in the checked real folder, never through a link at the name.
    if (assets.lstatSync(filePath)?.kind === "link") {
      return reply.status(400).send({ error: "Cannot save over a linked file" });
    }
    writeGameAssetFile(assets.pathOf(filePath), body.content);
    return { saved: wildcard };
  });

  app.get("/file-info/*", async (req, reply) => {
    const wildcard = (req.params as Record<string, string>)["*"];
    if (!wildcard || !isSafePath(wildcard)) {
      return reply.status(400).send({ error: "Invalid path" });
    }

    let assets: RealGameAssets;
    let filePath: string;
    try {
      assets = openRealGameAssets();
      filePath = assets.entry(wildcard);
    } catch {
      return reply.status(400).send({ error: "Path escapes game assets directory" });
    }

    if (!assets.existsSync(filePath)) {
      return notFound(reply, "File not found");
    }

    const stat = fileInfoSync(assets.pathOf(filePath));
    const info: Record<string, unknown> = {
      name: basename(filePath),
      size: stat.size,
      // Rounded to the millisecond as Node's stat dates are, so it matches the tree's `modified`.
      modified: new Date(Math.round(stat.mtimeMs)).toISOString(),
      created: assets.createdSync(filePath).toISOString(),
    };

    if (stat.isFile) {
      const ext = extname(wildcard).toLowerCase();
      if (IMAGE_EXTS.has(ext)) {
        const sharp = await getSharp();
        if (sharp) {
          try {
            const metadata = await sharp(assets.pathOf(filePath)).metadata();
            info.width = metadata.width;
            info.height = metadata.height;
            info.format = metadata.format;
          } catch (error) {
            logger.debug(error, "[game-assets] Could not extract image metadata for %s", wildcard);
          }
        }
      }
    }

    return info;
  });
}
