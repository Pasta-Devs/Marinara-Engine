// The game-assets folder's file work for the game-assets routes: which files each category takes, upload targets and
// names, generated backgrounds, the folder tree, bulk moves, copies and deletes, and the Music DJ folder check.
import { logger } from "../../lib/logger.js";
import { join, extname, basename, resolve } from "../../platform/host-path.js";
import { MUSIC_GENRES, MUSIC_INTENSITIES, listMusicDjFolders } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { chats } from "../../db/schema/index.js";
import {
  GAME_ASSETS_DIR,
  buildAssetManifest,
  listGameAssetFolder,
  openRealGameAssets,
  writeGameAssetFile,
  type GameAssetMeta,
  type RealGameAssets,
} from "./asset-manifest.service.js";
import { folderContainsBundledGameAssets, isBundledGameAsset } from "./native-game-assets.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { getSharp } from "../../utils/sharp.js";
import { fileInfoSync, makeFolderSync, readFileBytes, realPath } from "../../platform/files.js";
import { isCanonicalMediaPathInsideRoot } from "../../utils/media-file-security.js";

export const MIME_MAP: Record<string, string> = {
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

export const MUSIC_FILE_EXTENSIONS = new Set([".mp3", ".ogg", ".wav", ".flac", ".m4a", ".aac", ".webm"]);
const CATEGORY_EXTENSIONS: Record<string, Set<string>> = {
  music: MUSIC_FILE_EXTENSIONS,
  sfx: MUSIC_FILE_EXTENSIONS,
  ambient: MUSIC_FILE_EXTENSIONS,
  sprites: new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"]),
  backgrounds: new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif"]),
};
export const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"]);
export const TEXT_EXTS = new Set([".txt", ".md", ".json", ".yaml", ".yml", ".js", ".ts", ".tsx", ".css", ".html"]);
export const VALID_CATEGORIES = new Set(Object.keys(CATEGORY_EXTENSIONS));
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_TEXT_BYTES = 10 * 1024 * 1024;
const GENERATED_BACKGROUND_WIDTH = 1280;
const GENERATED_BACKGROUND_HEIGHT = 720;
const GENERATED_BACKGROUND_MAX_INPUT_PIXELS = 32_000_000;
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
export function isSafePath(segment: string): boolean {
  return !segment.includes("..") && !segment.includes("\\") && !/^\//.test(segment);
}

/**
 * The real path of `filePath` when it lies inside a folder the Music DJ plays from: its default folder, a
 * character's or a chat's (#8901). Links and `..` are resolved on both sides first, so neither can reach a file
 * outside those folders (#8915).
 */
export async function musicDjFolderFile(db: DB, filePath: string): Promise<string | null> {
  let canonicalPath: string;
  try {
    canonicalPath = await realPath(resolve(filePath));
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
      if (isCanonicalMediaPathInsideRoot(canonicalPath, await realPath(resolve(folder)))) return canonicalPath;
    } catch {
      // A folder that no longer exists holds no files.
    }
  }
  return null;
}

export function cleanupFile(assets: RealGameAssets, path: string): void {
  try {
    assets.removeSync(path);
  } catch {
    /* best-effort cleanup */
  }
}

/**
 * Sanitize an uploaded filename for safe filesystem storage.
 * Normalizes Unicode, removes special chars, collapses spaces to hyphens.
 * @param filename - Raw filename from upload
 * @returns Clean filename safe to write to disk
 */
export function sanitizeAssetFilename(filename: string): string {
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
export function uniqueFilename(assets: RealGameAssets, dir: string, filename: string): string {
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
export function prepareAssetTarget(category: string, subcategory: string, filename: string) {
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
        "Music folder must be state/genre/intensity, e.g. exploration/fantasy/calm, or use a setting's family instead of the genre, e.g. combat/wuxia/intense",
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
export function finishAssetUpload(category: string, subcategory: string, filename: string) {
  const manifest = buildAssetManifest();
  const rel = `${category}/${subcategory}/${filename}`;
  const tag = rel.replace(/\.[^.]+$/, "").replace(/\//g, ":");
  return { tag, path: rel, manifestCount: manifest.count };
}

export function shouldNormalizeGeneratedBackground(category: string, subcategory: string, ext: string) {
  if (category !== "backgrounds") return false;
  if (!subcategory.split("/").includes("generated")) return false;
  return ext === ".png" || ext === ".jpg" || ext === ".jpeg" || ext === ".webp";
}

export async function normalizeGeneratedBackgroundBuffer(buffer: Uint8Array, ext: string): Promise<Uint8Array> {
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

export async function normalizeGeneratedBackgroundFile(
  category: string,
  subcategory: string,
  assets: RealGameAssets,
  path: string,
  ext: string,
) {
  if (!shouldNormalizeGeneratedBackground(category, subcategory, ext)) return;
  const normalized = await normalizeGeneratedBackgroundBuffer(await readFileBytes(assets.pathOf(path)), ext);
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
export function buildTree(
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

/** Moves each file into `destDir`, a folder in `assets`, and rescans when any moved; a file that cannot move is
 *  listed in `failed` with the reason. */
export function moveGameAssetFiles(assets: RealGameAssets, destDir: string, paths: string[]) {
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
  return { succeeded, failed };
}

/** Copies each file into `destDir`, a folder in `assets`, and rescans when any was copied; a file that cannot be
 *  copied is listed in `failed` with the reason. */
export function copyGameAssetFiles(assets: RealGameAssets, destDir: string, paths: string[]) {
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
  return { succeeded, failed };
}

/** Deletes each file and rescans when any was deleted; a file that cannot be deleted is listed in `failed` with the
 *  reason. */
export function deleteGameAssetFiles(paths: string[]) {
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
}
