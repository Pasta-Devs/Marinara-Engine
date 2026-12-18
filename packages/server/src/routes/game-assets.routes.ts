import type { FastifyInstance } from "fastify";
import { logger } from "../lib/logger.js";
import { open, realpath, stat } from "node:fs/promises";
import { join, extname, basename, dirname, relative, resolve, sep } from "node:path";
import { execFile } from "node:child_process";
import { platform } from "node:os";
import { z } from "zod";
import {
  MUSIC_GENRES,
  MUSIC_INTENSITIES,
  assetTagNeedsMatch,
  base64ToBytes,
  listMusicDjFolders,
  utf8ByteLength,
} from "@marinara-engine/shared";
import type { DB } from "../db/connection.js";
import { chats } from "../db/schema/index.js";
import {
  GAME_ASSETS_DIR,
  buildAssetManifest,
  getAssetManifest,
  listGameAssetFolder,
  openRealGameAssets,
  readGameAssetMeta,
  writeGameAssetFile,
  writeGameAssetMeta,
  type GameAssetMeta,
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
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import { getSharp } from "../utils/sharp.js";
import { openFolderInFileManager } from "../platform/open-folder-in-file-manager.js";
import { fileInfoSync, makeFolderSync, openFileForReading, realPathSync } from "../platform/files.js";
import { parseThumbnailWidth, resolveThumbPath } from "../services/image/image-thumbnail.js";
import {
  isCanonicalMediaPathInsideRoot,
  sendValidatedMediaFile,
  validateImageAssetFile,
} from "../utils/media-file-security.js";
import { notFound } from "../utils/not-found.js";

const MIME_MAP: Record<string, string> = {
  // Audio
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".webm": "audio/webm",
  // Images
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
};

const MUSIC_FILE_EXTENSIONS = new Set([".mp3", ".ogg", ".wav", ".flac", ".m4a", ".aac", ".webm"]);
const CATEGORY_EXTENSIONS: Record<string, Set<string>> = {
  music: MUSIC_FILE_EXTENSIONS,
  sfx: MUSIC_FILE_EXTENSIONS,
  ambient: MUSIC_FILE_EXTENSIONS,
  sprites: new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"]),
  backgrounds: new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif"]),
};
const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"]);
const TEXT_EXTS = new Set([".txt", ".md", ".json", ".yaml", ".yml", ".js", ".ts", ".tsx", ".css", ".html"]);
const VALID_CATEGORIES = new Set(Object.keys(CATEGORY_EXTENSIONS));
const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const MAX_TEXT_BYTES = 10 * 1024 * 1024;
const GENERATED_BACKGROUND_WIDTH = 1280;
const GENERATED_BACKGROUND_HEIGHT = 720;
const GENERATED_BACKGROUND_MAX_INPUT_PIXELS = 32_000_000;
const PICK_FOLDER_TIMEOUT_MS = 60_000;
const MUSIC_STATES = ["exploration", "dialogue", "combat", "travel_rest"] as const;
const MUSIC_STATE_SET = new Set<string>(MUSIC_STATES);
const MUSIC_GENRE_SET = new Set<string>(MUSIC_GENRES);
/** A setting's art family, whose music a game of that setting plays, may stand where a
 *  genre does: `combat/wuxia/intense`. */
const MUSIC_FAMILY = /^[a-z][a-z0-9_]{0,39}$/;
const MUSIC_INTENSITY_SET = new Set<string>(MUSIC_INTENSITIES);

/**
 * Reject path-traversal attempts in a URL segment.
 * @param segment - URL path segment to validate
 * @returns true if the segment contains no `..`, backslashes, or leading slashes
 */
function isSafePath(segment: string): boolean {
  return !segment.includes("..") && !segment.includes("\\") && !/^\//.test(segment);
}

/**
 * The real path of `filePath` when it lies inside a folder the Music DJ plays from: its default folder, a
 * character's or a chat's (#8901). Links and `..` are resolved on both sides first, so neither can reach a file
 * outside those folders (#8915).
 */
async function musicDjFolderFile(db: DB, filePath: string): Promise<string | null> {
  let canonicalPath: string;
  try {
    canonicalPath = await realpath(resolve(filePath));
  } catch {
    return null;
  }
  const [musicDj, chatRows] = await Promise.all([
    createAgentsStorage(db).getByType("spotify"),
    db.select({ metadata: chats.metadata }).from(chats),
  ]);
  const folders = listMusicDjFolders(
    musicDj?.settings,
    chatRows.map((row) => row.metadata),
  );
  for (const folder of folders) {
    try {
      if (isCanonicalMediaPathInsideRoot(canonicalPath, await realpath(resolve(folder)))) return canonicalPath;
    } catch {
      // A folder that no longer exists holds no files.
    }
  }
  return null;
}

function pickMusicFolder(): Promise<string | null> {
  return new Promise((resolve) => {
    let resolved = false;
    const done = (val: string | null) => {
      if (resolved) return;
      resolved = true;
      resolve(val);
    };

    const timer = setTimeout(() => done(null), PICK_FOLDER_TIMEOUT_MS);
    const cleanup = () => clearTimeout(timer);
    const os = platform();

    if (os === "darwin") {
      execFile(
        "osascript",
        ["-e", 'POSIX path of (choose folder with prompt "Select your music folder")'],
        (err, stdout) => {
          cleanup();
          if (err) return done(null);
          const p = stdout.trim().replace(/\/$/, "");
          done(p || null);
        },
      );
    } else if (os === "win32") {
      const ps = [
        "-STA",
        "-NoProfile",
        "-Command",
        `Add-Type -AssemblyName System.Windows.Forms;` +
          `$f = New-Object System.Windows.Forms.Form;` +
          `$f.TopMost = $true;` +
          `$f.WindowState = 'Minimized';` +
          `$f.ShowInTaskbar = $false;` +
          `$f.Show();` +
          `$f.Hide();` +
          `$d = New-Object System.Windows.Forms.FolderBrowserDialog;` +
          `$d.Description = 'Select your music folder';` +
          `if ($d.ShowDialog($f) -eq 'OK') { $d.SelectedPath } else { '' };` +
          `$f.Dispose()`,
      ];
      execFile("powershell.exe", ps, (err, stdout) => {
        cleanup();
        if (err) return done(null);
        const p = stdout.trim();
        done(p || null);
      });
    } else {
      execFile("zenity", ["--file-selection", "--directory", "--title=Select your music folder"], (err, stdout) => {
        if (!err && stdout.trim()) {
          cleanup();
          return done(stdout.trim());
        }
        execFile("kdialog", ["--getexistingdirectory", ".", "--title", "Select your music folder"], (err2, stdout2) => {
          cleanup();
          if (err2) return done(null);
          const p = stdout2.trim();
          done(p || null);
        });
      });
    }
  });
}

function cleanupFile(assets: RealGameAssets, path: string): void {
  try {
    assets.removeSync(path);
  } catch {
    /* best-effort cleanup */
  }
}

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
 * Sanitize an uploaded filename for safe filesystem storage.
 * Normalizes Unicode, removes special chars, collapses spaces to hyphens.
 * @param filename - Raw filename from upload
 * @returns Clean filename safe to write to disk
 */
function sanitizeAssetFilename(filename: string): string {
  const original = basename(filename).trim();
  const ext = extname(original).toLowerCase();
  const stem = basename(original, ext)
    .normalize("NFKD")
    .replace(/[^\w .-]+/g, "_")
    .replace(/\s+/g, "-")
    .replace(/_+/g, "_")
    .replace(/^[.-]+|[.-]+$/g, "");
  return `${stem || "asset"}${ext}`;
}

/**
 * Generate a unique filename inside a directory by appending a counter
 * if the base name already exists.
 * @param assets - game-assets at its real place
 * @param dir - Target directory, a path in `assets`
 * @param filename - Desired filename
 * @returns Unique filename (e.g. "asset.png" or "asset-1.png")
 */
function uniqueFilename(assets: RealGameAssets, dir: string, filename: string): string {
  const ext = extname(filename);
  const stem = basename(filename, ext);
  let candidate = filename;
  let counter = 1;
  // lstat, not exists: a dangling link counts as taken, so a new file never lands on a link.
  while (assets.lstatSync(join(dir, candidate))) {
    candidate = `${stem}-${counter}${ext}`;
    counter += 1;
  }
  return candidate;
}

/**
 * Validate upload parameters and compute the safe target path on disk.
 *
 * Checks:
 * - Path safety (no traversal)
 * - Music folder structure (state/genre/intensity)
 * - Extension matches category rules (or is a text file)
 *
 * @param category - Top-level category (music, sfx, sprites, etc.)
 * @param subcategory - Subfolder path inside the category
 * @param filename - Original uploaded filename
 * @returns Object with the real game-assets store, safeName, and targetPath (a path in that store)
 * @throws Error if validation fails
 */
function prepareAssetTarget(category: string, subcategory: string, filename: string) {
  if (!isSafePath(subcategory)) {
    throw new Error("Invalid subcategory");
  }

  const ext = extname(filename).toLowerCase();
  const isTextFile = TEXT_EXTS.has(ext);
  const allowedExts = CATEGORY_EXTENSIONS[category];
  if (!isTextFile && !allowedExts?.has(ext)) {
    const typeLabel =
      category === "music" || category === "sfx" || category === "ambient"
        ? "audio files"
        : category === "sprites" || category === "backgrounds"
          ? "images"
          : "files";
    const extList = allowedExts ? Array.from(allowedExts).join(", ") : "";
    throw new Error(`Can't upload ${ext} to ${category}. This folder only accepts ${typeLabel} (${extList})`);
  }

  if (category === "music") {
    const parts = subcategory.split("/").filter(Boolean);
    const [state, genre, intensity] = parts;
    if (
      parts.length !== 3 ||
      !state ||
      !genre ||
      !intensity ||
      !MUSIC_STATE_SET.has(state) ||
      !(MUSIC_GENRE_SET.has(genre) || MUSIC_FAMILY.test(genre)) ||
      !MUSIC_INTENSITY_SET.has(intensity)
    ) {
      throw new Error(
        "Music folder must be state/genre/intensity, e.g. exploration/fantasy/calm, or a setting's family in place of the genre, e.g. combat/wuxia/intense",
      );
    }
  }

  // The target folder is created and written in its checked real path, never through a link that leads out.
  let assets: RealGameAssets;
  let targetDir: string;
  try {
    assets = openRealGameAssets();
    targetDir = assets.folder(join(category, subcategory));
  } catch {
    throw new Error("Path escapes game assets directory");
  }
  if (!assets.existsSync(targetDir)) makeFolderSync(assets.pathOf(targetDir));

  const safeName = uniqueFilename(assets, targetDir, sanitizeAssetFilename(filename));
  const targetPath = join(targetDir, safeName);
  return { assets, safeName, targetPath };
}

/**
 * Finalize an upload by rebuilding the asset manifest.
 * @param category - Top-level category
 * @param subcategory - Subfolder path
 * @param filename - Safe filename on disk
 * @returns Object with tag, path, and manifest count
 */
function finishAssetUpload(category: string, subcategory: string, filename: string) {
  const manifest = buildAssetManifest();
  const rel = `${category}/${subcategory}/${filename}`;
  const tag = rel.replace(/\.[^.]+$/, "").replace(/\//g, ":");
  return { tag, path: rel, manifestCount: manifest.count };
}

function shouldNormalizeGeneratedBackground(category: string, subcategory: string, ext: string) {
  if (category !== "backgrounds") return false;
  if (!subcategory.split("/").includes("generated")) return false;
  return ext === ".png" || ext === ".jpg" || ext === ".jpeg" || ext === ".webp";
}

async function normalizeGeneratedBackgroundBuffer(buffer: Uint8Array, ext: string): Promise<Uint8Array> {
  const sharp = await getSharp();
  if (!sharp) return buffer;

  try {
    const pipeline = sharp(buffer, {
      limitInputPixels: GENERATED_BACKGROUND_MAX_INPUT_PIXELS,
      failOn: "warning",
    })
      .rotate()
      .resize(GENERATED_BACKGROUND_WIDTH, GENERATED_BACKGROUND_HEIGHT, { fit: "cover" });

    if (ext === ".jpg" || ext === ".jpeg") {
      return await pipeline.jpeg({ quality: 92 }).toBuffer();
    }
    if (ext === ".webp") {
      return await pipeline.webp({ quality: 92 }).toBuffer();
    }
    return await pipeline.png().toBuffer();
  } catch (error) {
    logger.warn(error, "[game-assets] Failed to normalize generated background upload");
    return buffer;
  }
}

async function normalizeGeneratedBackgroundFile(
  category: string,
  subcategory: string,
  assets: RealGameAssets,
  path: string,
  ext: string,
) {
  if (!shouldNormalizeGeneratedBackground(category, subcategory, ext)) return;
  const normalized = await normalizeGeneratedBackgroundBuffer(assets.readSync(path), ext);
  writeGameAssetFile(assets.pathOf(path), normalized);
}

// Tree helpers

interface TreeNode {
  name: string;
  path: string;
  type: "folder" | "file";
  children?: TreeNode[];
  ext?: string;
  description?: string;
  size?: number;
  modified?: string;
  native?: boolean;
}

/**
 * Recursively build a tree of folders and files under a directory.
 *
 * Skips hidden files, `manifest.json`, and `meta.json` at root.
 * Sorts folders first, then alphabetically.
 *
 * @param dir - Absolute directory to scan
 * @param relPrefix - Relative prefix for building node paths
 * @param meta - Loaded folder metadata
 * @param linked - Identities of the folders this walk entered through a link (see listGameAssetFolder)
 * @returns Array of TreeNode objects
 */
function buildTree(
  dir: string,
  relPrefix: string,
  meta: Record<string, GameAssetMeta>,
  linked = new Set<string>(),
): TreeNode[] {
  const nodes: TreeNode[] = [];

  // Listed like the manifest scan: a link is followed only while it leads inside game-assets, and a link cycle ends.
  for (const { name: entry, stat } of listGameAssetFolder(dir, linked)) {
    if (entry === "manifest.json" && relPrefix === "") continue;
    if (entry === "meta.json" && relPrefix === "") continue;

    const full = join(dir, entry);
    const rel = relPrefix ? `${relPrefix}/${entry}` : entry;

    if (stat.isDirectory()) {
      const children = buildTree(full, rel, meta, linked);
      nodes.push({
        name: entry,
        path: rel,
        type: "folder",
        children,
        description: meta[rel]?.description,
        native: folderContainsBundledGameAssets(full),
      });
    } else if (stat.isFile()) {
      const ext = extname(entry).toLowerCase();
      nodes.push({
        name: entry,
        path: rel,
        type: "file",
        ext,
        size: stat.size,
        modified: stat.mtime.toISOString(),
        native: isBundledGameAsset(full),
      });
    }
  }

  // Sort: folders first, then alphabetically
  nodes.sort((a, b) => {
    if (a.type === b.type) return a.name.localeCompare(b.name);
    return a.type === "folder" ? -1 : 1;
  });

  return nodes;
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
  // GET /game-assets/manifest
  app.get("/manifest", async () => {
    return getAssetManifest();
  });

  // POST /game-assets/rescan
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
      // A generated WebP is passive even if the source path is swapped after validation.
      const width = parseThumbnailWidth((req.query as { w?: string }).w);
      // The store at the folder's real place, so the preview is keyed by the file's real path.
      const thumbPath = width ? await resolveThumbPath(assets, relative(assets.root, filePath), width, image) : null;
      if (thumbPath) {
        await image.handle.close().catch(() => undefined);
        return reply
          .header("Content-Type", "image/webp")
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
      return reply
        .header("Content-Type", mime)
        .header("Cache-Control", "public, max-age=604800")
        .sendFile(safeRelativePath, GAME_ASSETS_DIR);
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

    // Bind the check to the file actually opened: a link swapped in after the check would make the open follow it,
    // so the opened file must still be the one at a path inside the folders (same device and inode) (#8915).
    let handle: Awaited<ReturnType<typeof open>>;
    try {
      handle = await open(canonicalPath, "r");
    } catch {
      return notFound(reply, "Music file not found");
    }
    let sameFile = false;
    try {
      // A failure reading the folders is a server error, as at the first check; only the filesystem answers 404.
      const recheck = await musicDjFolderFile(app.db, canonicalPath);
      try {
        const [opened, current] = await Promise.all([handle.stat(), recheck ? stat(recheck) : null]);
        sameFile = !!current && opened.isFile() && current.dev === opened.dev && current.ino === opened.ino;
      } catch {
        sameFile = false;
      }
    } catch (err) {
      await handle.close().catch(() => undefined);
      logger.error(err, "Music file recheck failed");
      throw err;
    }
    if (!sameFile) {
      await handle.close().catch(() => undefined);
      return notFound(reply, "Music file not found");
    }

    const mime = MIME_MAP[realExt] ?? "application/octet-stream";
    const stream = handle.createReadStream();
    return reply.header("Content-Type", mime).header("Cache-Control", "private, max-age=60").send(stream);
  });

  // POST /game-assets/upload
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
      const tempPath = join(dirname(target.targetPath), `.upload-${crypto.randomUUID()}.tmp`);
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

  // DELETE /game-assets/file/*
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

    // Rebuild manifest after deletion
    buildAssetManifest();

    return { deleted: wildcard };
  });

  // POST /game-assets/open-folder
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
      logger.warn(err, "Could not open game assets folder");
      return reply.status(500).send({ error: "Could not open game assets folder" });
    }
    return reply.send({ ok: true, path: target });
  });

  // POST /game-assets/pick-local-music-folder
  app.post("/pick-local-music-folder", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Custom music folder picker" })) return;
    const selected = await pickMusicFolder();
    if (!selected) return reply.status(400).send({ success: false, error: "No folder selected" });
    return { success: true, path: selected };
  });

  // GET /game-assets/tree
  app.get("/tree", async () => {
    const meta = readGameAssetMeta();
    const children = buildTree(GAME_ASSETS_DIR, "", meta);
    return { name: "game-assets", path: "", type: "folder" as const, children, description: meta[""]?.description };
  });

  // PATCH /game-assets/folders/description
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

  // POST /game-assets/folders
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

  // DELETE /game-assets/folders/*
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

  // POST /game-assets/rename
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

  // POST /game-assets/move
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

  // POST /game-assets/copy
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

  // POST /game-assets/move-bulk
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

    const succeeded: string[] = [];
    const failed: { path: string; error: string }[] = [];

    for (const filePath of paths) {
      if (!isSafePath(filePath)) {
        failed.push({ path: filePath, error: "Invalid path" });
        continue;
      }
      let oldFull: string;
      try {
        oldFull = assets.entry(filePath);
      } catch {
        failed.push({ path: filePath, error: "Path escapes game assets directory" });
        continue;
      }
      if (!assets.existsSync(oldFull)) {
        failed.push({ path: filePath, error: "File not found" });
        continue;
      }
      if (!fileInfoSync(assets.pathOf(oldFull)).isFile) {
        failed.push({ path: filePath, error: "Not a file" });
        continue;
      }
      if (isBundledGameAsset(join(GAME_ASSETS_DIR, filePath))) {
        failed.push({ path: filePath, error: "Cannot move native assets" });
        continue;
      }
      const safeName = uniqueFilename(assets, destDir, basename(filePath));
      const newFull = join(destDir, safeName);
      assets.moveSync(oldFull, newFull);
      succeeded.push(filePath);
    }

    if (succeeded.length > 0) buildAssetManifest();
    return { succeeded, failed, targetFolder };
  });

  // POST /game-assets/copy-bulk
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

    const succeeded: string[] = [];
    const failed: { path: string; error: string }[] = [];

    for (const filePath of paths) {
      if (!isSafePath(filePath)) {
        failed.push({ path: filePath, error: "Invalid path" });
        continue;
      }
      let oldFull: string;
      try {
        oldFull = assets.entry(filePath);
      } catch {
        failed.push({ path: filePath, error: "Path escapes game assets directory" });
        continue;
      }
      if (!assets.existsSync(oldFull)) {
        failed.push({ path: filePath, error: "File not found" });
        continue;
      }
      if (!fileInfoSync(assets.pathOf(oldFull)).isFile) {
        failed.push({ path: filePath, error: "Not a file" });
        continue;
      }
      const safeName = uniqueFilename(assets, destDir, basename(filePath));
      const newFull = join(destDir, safeName);
      assets.copySync(oldFull, newFull);
      succeeded.push(filePath);
    }

    if (succeeded.length > 0) buildAssetManifest();
    return { succeeded, failed, targetFolder };
  });

  // POST /game-assets/delete-bulk
  app.post("/delete-bulk", async (req) => {
    const schema = z.object({
      paths: z.array(z.string().min(1).max(500)).min(1).max(100),
    });
    const { paths } = schema.parse(req.body);

    const succeeded: string[] = [];
    const failed: { path: string; error: string }[] = [];

    for (const filePath of paths) {
      if (!isSafePath(filePath)) {
        failed.push({ path: filePath, error: "Invalid path" });
        continue;
      }
      let assets: RealGameAssets;
      let full: string;
      try {
        assets = openRealGameAssets();
        full = assets.entry(filePath);
      } catch {
        failed.push({ path: filePath, error: "Path escapes game assets directory" });
        continue;
      }
      if (!assets.existsSync(full)) {
        failed.push({ path: filePath, error: "File not found" });
        continue;
      }
      if (!fileInfoSync(assets.pathOf(full)).isFile) {
        failed.push({ path: filePath, error: "Not a file" });
        continue;
      }
      if (isBundledGameAsset(join(GAME_ASSETS_DIR, filePath))) {
        failed.push({ path: filePath, error: "Cannot delete native assets" });
        continue;
      }
      assets.removeSync(full);
      succeeded.push(filePath);
    }

    if (succeeded.length > 0) buildAssetManifest();
    return { succeeded, failed };
  });

  // GET /game-assets/file-content/*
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
    const content = new TextDecoder("utf-8", { ignoreBOM: true }).decode(assets.readSync(filePath));
    return { content };
  });

  // PUT /game-assets/file-content/*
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

  // GET /game-assets/file-info/*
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
