// Game: Asset Manifest Scanner
//
// Scans the game-assets directory tree and builds
// a tag → path manifest. Re-scans on demand or
// after uploads.
import { join, extname, relative, basename } from "../../platform/host-path.js";
import { WORLD_ART_FAMILIES, type MusicGenre, type MusicIntensity } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { realPathInAppFolder } from "../../utils/app-folder.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import {
  isLinkSync,
  makeFolderSync,
  pathExists,
  renameFileSync,
  fileInfo,
  listFolderEntries,
} from "../../platform/files.js";
import {
  GAME_ASSETS_DIR,
  listFolder,
  listGameAssetFolder,
  readPlainGameAssetFile,
  realGameAssetPath,
  uniqueDestinationPath,
  writeGameAssetFile,
} from "../../platform/game-asset-folder.js";

export {
  GAME_ASSETS_DIR,
  gameAssetEntry,
  listGameAssetFolder,
  openRealGameAssets,
  realGameAssetPath,
  writeGameAssetFile,
  type AssetFolderEntry,
  type RealGameAssets,
} from "../../platform/game-asset-folder.js";
const USER_BACKGROUNDS_DIR = dataPath(DATA_DIR, "backgrounds");
const MANIFEST_PATH = join(GAME_ASSETS_DIR, "manifest.json");
const META_PATH = join(GAME_ASSETS_DIR, "meta.json");

/** A note kept in `meta.json`, keyed by folder or file path: a folder's description, or a generated clip's prompt. */
export interface GameAssetMeta {
  description?: string;
}

/** Load `data/game-assets/meta.json`, keyed by folder or file path. */
export function readGameAssetMeta(): Record<string, GameAssetMeta> {
  try {
    // Only a plain file at the name is read, as getAssetManifest reads manifest.json: a link or a FIFO there reads as
    // empty (a FIFO would block the server), and writeGameAssetMeta refuses a link.
    const text = readPlainGameAssetFile(META_PATH);
    if (text === null) return {};
    const parsed: unknown = JSON.parse(text);
    // A root that is not an object (null, an array, a number) reads as empty, as malformed JSON does.
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, GameAssetMeta>)
      : {};
  } catch {
    return {};
  }
}

export function writeGameAssetMeta(meta: Record<string, GameAssetMeta>): void {
  writeGameAssetFile(META_PATH, JSON.stringify(meta, null, 2));
}

/**
 * Keep a generated clip's prompt as its description, so the manifest lists it and a later request worded differently
 * can still find the clip. Read and written synchronously, so two clips finishing together cannot drop each other's
 * note. Returns whether the note changed.
 */
export function describeGeneratedGameAsset(path: string, description: string): boolean {
  const text = description.trim().replace(/\s+/g, " ").slice(0, 500);
  if (!text) return false;
  const meta = readGameAssetMeta();
  if (meta[path]?.description === text) return false;
  meta[path] = { ...meta[path], description: text };
  writeGameAssetMeta(meta);
  return true;
}

/** Supported file extensions by asset category. */
const EXTENSIONS: Record<string, Set<string>> = {
  music: new Set([".mp3", ".ogg", ".wav", ".flac", ".m4a", ".aac", ".webm"]),
  sfx: new Set([".mp3", ".ogg", ".wav", ".flac", ".m4a", ".aac", ".webm"]),
  ambient: new Set([".mp3", ".ogg", ".wav", ".flac", ".m4a", ".aac", ".webm"]),
  sprites: new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg"]),
  backgrounds: new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif"]),
};

export interface AssetEntry {
  /** Tag for referencing in prompts, e.g. "music:combat:fantasy:intense:epic-battle" */
  tag: string;
  /** Category: music, sfx, sprites, backgrounds */
  category: string;
  /** Sub-category, e.g. "combat", "exploration", "generic-fantasy" */
  subcategory: string;
  /** Filename without extension */
  name: string;
  /** Relative path from game-assets root */
  path: string;
  ext: string;
  /** The note kept for this file in meta.json; a generated clip's prompt. */
  description?: string;
}

export interface AssetManifest {
  /** ISO timestamp of last scan */
  scannedAt: string;
  count: number;
  /** All assets indexed by tag */
  assets: Record<string, AssetEntry>;
  byCategory: Record<string, AssetEntry[]>;
}

const MUSIC_STATES = ["exploration", "dialogue", "combat", "travel_rest"] as const;
const LEGACY_MUSIC_STATE_SET = new Set<string>(MUSIC_STATES);

function inferLegacyMusicGenre(name: string, state: string): MusicGenre {
  const lower = name.toLowerCase();
  if (/(horror|dark|sinister|eerie|dread|nightmare|shadow|catastrophe|menace|hostility|desolate)/.test(lower)) {
    return "horror";
  }
  if (/(mystery|secret|hidden|ancient|arcane|illusion|truth|crypt|forgotten|unknown)/.test(lower)) {
    return "mystery";
  }
  if (/(romance|love|tender|sweet|adieu|lullaby|smile|felicitation|reverie|dreamy|devotion)/.test(lower)) {
    return "romance";
  }
  if (/(clockwork|industry|gear|city|urban|fontaine)/.test(lower)) {
    return "modern";
  }
  if (state === "dialogue" && /(town|cosy|peaceful|daily|summer|festival|chat|murmur)/.test(lower)) {
    return "slice_of_life";
  }
  return "fantasy";
}

function inferLegacyMusicIntensity(name: string, state: string): MusicIntensity {
  const lower = name.toLowerCase();
  if (
    state === "combat" ||
    /(battle|boss|fury|rage|wrath|combat|conflict|confrontation|pursuit|danger|thunder|rapid|force|war|climax)/.test(
      lower,
    )
  ) {
    return "intense";
  }
  if (/(tense|dark|mist|unrest|sinister|secret|snow|forgotten|rain|storm|night|menace|ominous|hollow)/.test(lower)) {
    return "tense";
  }
  return state === "exploration" ? "tense" : "calm";
}

// Moves files only from and into folders inside the real game-assets folder: a music/<state> folder linked outside it is
// skipped. Only files are moved, so a linked folder listed in a music/<state> folder is left alone.
function migrateLegacyFlatMusicAssets(): void {
  for (const state of MUSIC_STATES) {
    const stateDir = join(GAME_ASSETS_DIR, "music", state);

    for (const { name: entry, path: sourcePath, stat } of listGameAssetFolder(stateDir)) {
      if (!stat.isFile()) continue;

      const ext = extname(entry).toLowerCase();
      if (!EXTENSIONS.music?.has(ext)) continue;
      if (!LEGACY_MUSIC_STATE_SET.has(state)) continue;

      const name = basename(entry, ext);
      const genre = inferLegacyMusicGenre(name, state);
      const intensity = inferLegacyMusicIntensity(name, state);
      let destDir: string;
      try {
        destDir = realGameAssetPath(join(stateDir, genre, intensity));
      } catch (error) {
        logger.warn(error, "[game-assets] Left %s in place: its music folder leads outside game-assets", entry);
        continue;
      }
      if (!pathExists(destDir)) makeFolderSync(destDir);
      renameFileSync(sourcePath, uniqueDestinationPath(destDir, entry));
    }
  }
}

/** Ensure the base game-assets directory structure exists. */
export function ensureAssetDirs(): void {
  const dirs = [
    GAME_ASSETS_DIR,
    join(GAME_ASSETS_DIR, "music"),
    ...MUSIC_STATES.map((state) => join(GAME_ASSETS_DIR, "music", state)),
    join(GAME_ASSETS_DIR, "sfx", "ui"),
    join(GAME_ASSETS_DIR, "sfx", "combat"),
    join(GAME_ASSETS_DIR, "sfx", "exploration"),
    join(GAME_ASSETS_DIR, "ambient", "nature"),
    join(GAME_ASSETS_DIR, "ambient", "urban"),
    join(GAME_ASSETS_DIR, "ambient", "interior"),
    join(GAME_ASSETS_DIR, "sprites", "generic-fantasy"),
    join(GAME_ASSETS_DIR, "sprites", "generic-scifi"),
    // One folder per art family the Engine knows, where a setting's backgrounds go.
    ...WORLD_ART_FAMILIES.map((family) => join(GAME_ASSETS_DIR, "backgrounds", family)),
  ];
  // The folder itself may be a link (to another disk); every folder in it is created in its checked real path.
  makeFolderSync(GAME_ASSETS_DIR);
  for (const dir of dirs) {
    let realDir: string;
    try {
      realDir = realGameAssetPath(dir);
    } catch (error) {
      logger.warn(error, "[game-assets] Skipped creating %s: its real path is outside game-assets", dir);
      continue;
    }
    if (!pathExists(realDir)) makeFolderSync(realDir);
  }
  migrateLegacyFlatMusicAssets();
}

/** Recursively scan a directory for files matching the given extensions. */
function scanDir(
  bound: (path: string) => string,
  dir: string,
  allowedExts: Set<string>,
  linked = new Set<string>(),
): Array<{ rel: string; name: string; ext: string }> {
  const results: Array<{ rel: string; name: string; ext: string }> = [];

  for (const { name: entry, stat } of listFolder(bound, dir, linked)) {
    const full = join(dir, entry);
    if (stat.isDirectory()) {
      // Recurse into subdirectories, a linked one by its name here
      const sub = scanDir(bound, full, allowedExts, linked);
      results.push(...sub);
    } else if (stat.isFile()) {
      const ext = extname(entry).toLowerCase();
      if (allowedExts.has(ext)) {
        const rel = relative(GAME_ASSETS_DIR, full).replace(/\\/g, "/");
        const name = basename(entry, ext);
        results.push({ rel, name, ext });
      }
    }
  }
  return results;
}

/**
 * Build a tag from a relative path.
 * e.g. "music/combat/fantasy/intense/epic-battle.mp3" → "music:combat:fantasy:intense:epic-battle"
 */
function pathToTag(rel: string): string {
  const withoutExt = rel.replace(/\.[^.]+$/, "");
  return withoutExt.replace(/\//g, ":");
}

function parsePathParts(rel: string): { category: string; subcategory: string } {
  const parts = rel.split("/");
  return {
    category: parts[0] ?? "unknown",
    subcategory: parts[1] ?? "default",
  };
}

/**
 * Changes whenever a file or folder is added, removed or renamed in a scanned folder. Asynchronous, so it can
 * run between two package starts and spare the scan when a package wrote no asset.
 */
export async function assetFoldersStamp(): Promise<string> {
  const stamps: number[] = [];
  const visit = async (folder: string): Promise<void> => {
    try {
      stamps.push((await fileInfo(folder)).mtimeMs);
      for (const entry of await listFolderEntries(folder)) {
        if (entry.isDirectory) await visit(join(folder, entry.name));
      }
    } catch {
      stamps.push(0);
    }
  };
  await visit(GAME_ASSETS_DIR);
  await visit(USER_BACKGROUNDS_DIR);
  return stamps.join();
}

/** Scan the entire game-assets tree and build the manifest. */
export function buildAssetManifest(): AssetManifest {
  ensureAssetDirs();
  const assets: Record<string, AssetEntry> = {};
  const byCategory: Record<string, AssetEntry[]> = {};
  const meta = readGameAssetMeta();

  for (const [category, exts] of Object.entries(EXTENSIONS)) {
    const categoryDir = join(GAME_ASSETS_DIR, category);
    const files = scanDir(realGameAssetPath, categoryDir, exts);

    if (!byCategory[category]) byCategory[category] = [];

    for (const file of files) {
      const tag = pathToTag(file.rel);
      const { subcategory } = parsePathParts(file.rel);
      const entry: AssetEntry = {
        tag,
        category,
        subcategory,
        name: file.name,
        path: file.rel,
        ext: file.ext,
      };
      const description = meta[file.rel]?.description;
      if (typeof description === "string" && description) entry.description = description;
      assets[tag] = entry;
      byCategory[category]!.push(entry);
    }
  }

  // Also scan user-uploaded backgrounds from data/backgrounds/
  // Held to the real backgrounds folder like the other app folders (its images are served only from the data dir).
  const userBgFiles = scanDir(
    (path) => realPathInAppFolder(USER_BACKGROUNDS_DIR, path),
    USER_BACKGROUNDS_DIR,
    EXTENSIONS.backgrounds!,
  );
  if (!byCategory.backgrounds) byCategory.backgrounds = [];
  for (const file of userBgFiles) {
    // Tag format: "backgrounds:user:<filename>" — path is relative to GAME_ASSETS_DIR
    // but served via /api/backgrounds/<filename> so we store a special marker
    const tag = `backgrounds:user:${file.name}`;
    if (assets[tag]) continue;
    const entry: AssetEntry = {
      tag,
      category: "backgrounds",
      subcategory: "user",
      name: file.name,
      path: `__user_bg__/${file.name}${file.ext}`,
      ext: file.ext,
    };
    assets[tag] = entry;
    byCategory.backgrounds.push(entry);
  }

  const manifest: AssetManifest = {
    scannedAt: new Date().toISOString(),
    count: Object.keys(assets).length,
    assets,
    byCategory,
  };

  // Persist to disk for quick reload, as a new file renamed into place; a link at the name is left alone.
  if (isLinkSync(MANIFEST_PATH)) {
    logger.warn("[game-assets] Kept the asset manifest in memory: manifest.json is a link and is not written through");
  } else {
    writeGameAssetFile(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
  }

  return manifest;
}

/** Load manifest from cache or scan if missing. */
export function getAssetManifest(): AssetManifest {
  try {
    // Only a plain file at the name is read; a link there is never followed, and the manifest is rebuilt instead.
    const text = readPlainGameAssetFile(MANIFEST_PATH);
    if (text !== null) return JSON.parse(text);
  } catch {
    // Missing, corrupt or refused — rebuild
  }
  return buildAssetManifest();
}
