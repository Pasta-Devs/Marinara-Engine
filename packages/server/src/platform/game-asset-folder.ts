// The game-assets folder on disk (#10605): its real-path checks, link refusals, folder listing and writes.
// services/game/asset-manifest.service.ts decides what the files mean (the manifest, the tags, the legacy music
// sorting) and re-exports the names here that other files import from it.
import { lstatSync, readdirSync, readFileSync, mkdirSync, type Stats } from "node:fs";
import { basename, dirname, extname, join, relative } from "node:path";
import { logger } from "../lib/logger.js";
import { realPathInRealFolder } from "../utils/app-folder.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { writeFileAtomicSync } from "./atomic-write.js";
import { dataPath } from "./data-layout.js";
import { realPathSync } from "./files.js";
import { openMediaStore } from "./media-store.js";

export const GAME_ASSETS_DIR = dataPath(DATA_DIR, "gameAssets");

// Professor Mari's shell can make links inside the data dir when it sits in her workspace, so a game-assets path is
// never used as written. game-assets itself may be a link (moved to another disk), so, as the file route does, it is
// held to its own real path: a path is used only while it resolves inside it, and a link inside that leads out is
// refused. See realPathInAppFolder for the check-then-use window.
// ponytail: a game-assets folder replaced as a whole by a link is followed like a user's own move to another disk;
// extending the shell sandbox's read-only rule to the data dir's app folders (#8797) keeps that link from being made.
export function realGameAssetPath(path: string): string {
  return realPathInRealFolder(GAME_ASSETS_DIR, path);
}

// The name `path` in its checked real folder, to rename, delete, read or copy. A rename or delete acts on a link at
// the name, never through it, and a link there is accepted only while it leads inside the real game-assets folder.
export function gameAssetEntry(path: string): string {
  const entry = join(realGameAssetPath(dirname(path)), basename(path));
  if (lstatSync(entry, { throwIfNoEntry: false })?.isSymbolicLink()) realGameAssetPath(entry);
  return entry;
}

/**
 * game-assets at its real place, for the game assets routes (#10605): the media store at the folder's real path.
 * `folder` and `entry` run realGameAssetPath and gameAssetEntry on a path in game-assets and give the checked place as
 * a path in that store, so the store acts on the very place that was checked. Throws while game-assets has no real path.
 */
export function openRealGameAssets() {
  const store = openMediaStore("gameAssets", realPathSync(GAME_ASSETS_DIR));
  const inStore = (checked: string) => relative(store.root, checked);
  return {
    ...store,
    folder: (path: string) => inStore(realGameAssetPath(join(GAME_ASSETS_DIR, path))),
    entry: (path: string) => inStore(gameAssetEntry(join(GAME_ASSETS_DIR, path))),
  };
}

export type RealGameAssets = ReturnType<typeof openRealGameAssets>;

// Writes a new temporary file in the checked real folder and renames it over the name, so a link that appears at the
// name later is replaced, never followed. A link already at the name is refused.
export function writeGameAssetFile(path: string, data: string | Uint8Array): void {
  const entry = join(realGameAssetPath(dirname(path)), basename(path));
  if (lstatSync(entry, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error(`Linked game asset file refused: ${basename(entry)}`);
  }
  mkdirSync(dirname(entry), { recursive: true });
  writeFileAtomicSync(entry, data);
}

/**
 * The text of the plain file at the game-assets name `path`, or null when none is there: a link, a folder or a FIFO
 * (which would block the server) reads as none. Throws when the name's folder leads out of game-assets.
 */
export function readPlainGameAssetFile(path: string): string | null {
  const entry = gameAssetEntry(path);
  return lstatSync(entry, { throwIfNoEntry: false })?.isFile() ? readFileSync(entry, "utf-8") : null;
}

export interface AssetFolderEntry {
  name: string;
  /** The name in the folder's checked real path. */
  path: string;
  /** lstat of a real entry; lstat of a link's real target. */
  stat: Stats;
}

// The file identity of `path`, or undefined once it is gone. One folder can be reached under several spellings (another
// case or Unicode form on a disk that ignores them, a Windows short name), and Node's realpath keeps the spelling a link
// is written in, so a walk tells folders apart by identity, never by path. bigint keeps a Windows 64-bit file index exact.
function folderKey(path: string): string | undefined {
  const id = lstatSync(path, { bigint: true, throwIfNoEntry: false });
  return id && `${id.dev}:${id.ino}`;
}

// Whether `key` is the folder `dir` or one above it.
function isFolderOrAbove(key: string, dir: string): boolean {
  for (let folder = dir; ; folder = dirname(folder)) {
    if (folderKey(folder) === key) return true;
    if (dirname(folder) === folder) return false;
  }
}

// The entries of `dir`, read in its real path held by `bound`. A link is kept only while it leads to a file or a folder
// inside; the caller enters a linked folder by the link's name, and its entries are held the same way. `linked` holds the
// identities of the folders one walk entered through a link, so a link to the folder being listed or one above it, or to
// a folder the walk already entered through a link, is skipped: a link cycle ends with one warning, and each folder is
// entered through a link at most once. Anything else is skipped with a warning, never thrown, since startup scans here.
// ponytail: a second link to a folder already entered through a link is skipped, so that folder is listed under the name
// the walk reaches first, and a cycle through two or more links is listed once around before it ends. Upgrade by tracking
// the folders on the current branch to tell a cycle from a second link, with a listing budget to bound the work. A disk
// that reports no file numbers (ino 0) gives its folders one identity, so its folder links are skipped.
export function listFolder(bound: (path: string) => string, dir: string, linked: Set<string>): AssetFolderEntry[] {
  let realDir: string;
  let names: string[];
  try {
    realDir = bound(dir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    logger.warn(error, "[game-assets] Skipped %s: its real path is outside its folder", dir);
    return [];
  }
  try {
    names = readdirSync(realDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const entries: AssetFolderEntry[] = [];
  for (const name of names) {
    if (name.startsWith(".")) continue; // skip hidden files
    const path = join(realDir, name);
    // lstat, not the readdir entry type, decides what is a link: Windows readdir can report other reparse points (cloud
    // placeholders, for one) as links, while lstat reports only symlinks and junctions.
    const own = lstatSync(path, { throwIfNoEntry: false });
    if (!own) continue; // removed while listing
    if (!own.isSymbolicLink()) {
      entries.push({ name, path, stat: own });
      continue;
    }
    let target: string;
    let stat: Stats;
    try {
      target = bound(path);
      stat = lstatSync(target);
    } catch (error) {
      logger.warn(error, "[game-assets] Skipped link %s: it leads outside its folder", join(dir, name));
      continue;
    }
    if (stat.isFile()) {
      entries.push({ name, path, stat });
      continue;
    }
    if (!stat.isDirectory()) {
      logger.warn("[game-assets] Skipped link %s: it leads to neither a file nor a folder", join(dir, name));
      continue;
    }
    const key = folderKey(target);
    if (!key) continue; // removed while listing
    if (linked.has(key) || isFolderOrAbove(key, realDir)) {
      logger.warn(
        "[game-assets] Skipped linked folder %s: this scan already lists the folder it leads to",
        join(dir, name),
      );
      continue;
    }
    linked.add(key);
    entries.push({ name, path, stat });
  }
  return entries;
}

/** The entries of a game-assets folder; see listFolder. Pass one `linked` set down a recursive walk. */
export function listGameAssetFolder(dir: string, linked = new Set<string>()): AssetFolderEntry[] {
  return listFolder(realGameAssetPath, dir, linked);
}

export function uniqueDestinationPath(destDir: string, filename: string): string {
  const ext = extname(filename);
  const base = basename(filename, ext);
  let candidate = join(destDir, filename);
  let suffix = 2;
  while (lstatSync(candidate, { throwIfNoEntry: false })) {
    candidate = join(destDir, `${base}-${suffix}${ext}`);
    suffix++;
  }
  return candidate;
}
