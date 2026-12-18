// The Engine's media folders (#10605): one store per media folder of the data layout, on the core a package's files
// use (folder-file-store.ts). Paths are relative to the folder, and one that leads out of it is refused, as
// resolveInside refused it before. A link at a name is followed where the image code followed it before; the members
// that remove or list in the real folder hold their path to the folder's real place, as realPathInAppFolder does.
// lstatSync looks at a link itself, for the callers that refuse one (the preview cache, the sprite folders), and
// openInRealFolder opens a file only while its real place is inside the folder's real place (the avatar model files).
// The *Sync members keep synchronous callers (a gallery save, a staged Noodle image, the game assets routes) synchronous.
import {
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  statSync,
  unlinkSync,
  type Stats,
} from "node:fs";
import { mkdir, open, readdir, realpath, stat, unlink, type FileHandle } from "node:fs/promises";
import { basename, dirname, join, sep } from "node:path";
import { realPathInAppFolder } from "../utils/app-folder.js";
import { renameWithRetrySync, writeFileAtomic, writeFileAtomicSync } from "../utils/atomic-write.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { resolveInside } from "../utils/security.js";
import { dataPath, type DataFolder } from "./data-layout.js";
import {
  folderFileInfo,
  isMissing,
  openFolderFileStore,
  type FolderFileInfo,
  type FolderFileStore,
} from "./folder-file-store.js";

/** The data folders that hold users' pictures, videos, sounds, fonts and documents. */
export const MEDIA_FOLDERS = [
  "avatars",
  "npcAvatars",
  "sprites",
  "avatarModels",
  "backgrounds",
  "backgroundThumbnails",
  "gallery",
  "globalGallery",
  "gameSceneVideos",
  "conversationCallCharacterVideos",
  "fonts",
  "knowledgeSources",
  "gameAssets",
  "customEmojis",
  "customStickers",
  "notificationSounds",
  "lorebookImages",
  "promptImages",
  "agentImages",
  "connectionImages",
] as const satisfies readonly DataFolder[];

export type MediaFolder = (typeof MEDIA_FOLDERS)[number];

/** What is at a path itself, a link there not followed: "other" is neither a file, a folder nor a link. */
export type MediaEntryInfo = { kind: "file" | "folder" | "link" | "other"; lastModified: number };

/** A path whose folder's real place is outside the store's real folder (a link, or a link above it). */
export class MediaFolderEscapeError extends Error {}

export interface MediaStore extends FolderFileStore {
  /** The folder on disk, for code that still hands a path to sharp or to utils/media-file-security.ts. */
  readonly root: string;
  /** The absolute path of `path`. Throws when it leads out of the folder; reads nothing. */
  pathOf(path: string): string;
  /**
   * Replaces the whole file at once, creating its folders: a reader sees the old or the new content. `data` may be a
   * stream (an upload), written to a temporary name as it arrives. A link at the name is replaced, its target not read.
   */
  write(path: string, data: Uint8Array | string | AsyncIterable<Uint8Array>): Promise<void>;
  /** Whether anything is at `path`, following a link. */
  existsSync(path: string): boolean;
  /** The file or folder at `path`, following a link; null when there is none. */
  statSync(path: string): FolderFileInfo | null;
  /** What is at `path` itself, a link there not followed; null when nothing is (a missing folder above it throws). */
  lstatSync(path: string): MediaEntryInfo | null;
  /**
   * When the file at `path` was made, following a link: its birth time, or its last change on a disk that keeps none.
   * Throws when there is none.
   */
  createdSync(path: string): Date;
  /** The file's bytes. Throws when there is none. */
  readSync(path: string): Uint8Array;
  /** Replaces the whole file at once, creating its folders. */
  writeSync(path: string, data: Uint8Array | string): void;
  /** Renames a file or folder inside the store, creating the folders of `to`. */
  moveSync(from: string, to: string): void;
  /** Copies the file at `from`, following a link there, to `to`. Throws when anything is at `to` already. */
  copySync(from: string, to: string): void;
  /** Deletes the file at `path`. False when there was none; a folder is refused. */
  removeSync(path: string): boolean;
  /** Deletes the folder at `path`. Throws when it holds anything or is not a folder (a link to one included). */
  removeEmptyFolderSync(path: string): void;
  /** The names in the folder `path` (the store's own folder when empty), none when it does not exist. */
  listSync(path?: string): string[];
  /**
   * Deletes the name `path` in its folder's real place: a link at the name is removed, never followed. False when
   * there was nothing. Throws MediaFolderEscapeError, deleting nothing, when that folder is a link or behind one.
   */
  removeName(path: string): Promise<boolean>;
  /**
   * The plain files directly in the store's folder, listed in its real place (links and folders left out); none
   * when it does not exist. Throws MediaFolderEscapeError when the folder is a link or behind one.
   */
  realFileNames(): Promise<string[]>;
  /**
   * Opens the file at `path` for reading, links followed, only while its real place is inside the store's real
   * folder. Null when it is not, or nothing can be opened there. The caller checks what it opened and closes it.
   */
  openInRealFolder(path: string): Promise<FileHandle | null>;
}

async function statOrNull(path: string): Promise<Stats | null> {
  try {
    return await stat(path);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

function escapeError(path: string, cause: unknown): MediaFolderEscapeError {
  return new MediaFolderEscapeError(`Media path ${JSON.stringify(path)} leads out of its folder's real place`, {
    cause,
  });
}

/** The store of one media folder. `root` puts it elsewhere: a test's own folder. */
export function openMediaStore(folder: MediaFolder, root: string = dataPath(DATA_DIR, folder)): MediaStore {
  const pathOf = (path: string) => resolveInside(root, path);
  const core = openFolderFileStore({
    root,
    locate: async (path) => {
      const absolute = pathOf(path);
      return { absolute, stats: await statOrNull(absolute) };
    },
    locateRoot: () => statOrNull(root),
    followLinks: true,
    invalidPath: (path, reason) => new Error(`Media path ${JSON.stringify(path)} ${reason}`),
  });

  return {
    ...core,
    root,
    pathOf,
    async write(path, data) {
      const absolute = pathOf(path);
      await mkdir(dirname(absolute), { recursive: true });
      await writeFileAtomic(absolute, data);
    },
    existsSync: (path) => existsSync(pathOf(path)),
    statSync(path) {
      try {
        return folderFileInfo(path, statSync(pathOf(path)));
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    lstatSync(path) {
      const stats = lstatSync(pathOf(path), { throwIfNoEntry: false });
      if (!stats) return null;
      const kind = stats.isSymbolicLink() ? "link" : stats.isFile() ? "file" : stats.isDirectory() ? "folder" : "other";
      return { kind, lastModified: Math.trunc(stats.mtimeMs) };
    },
    createdSync(path) {
      const stats = statSync(pathOf(path));
      return stats.birthtimeMs > 0 ? stats.birthtime : stats.mtime;
    },
    readSync: (path) => readFileSync(pathOf(path)),
    writeSync(path, data) {
      const absolute = pathOf(path);
      mkdirSync(dirname(absolute), { recursive: true });
      writeFileAtomicSync(absolute, data);
    },
    moveSync(from, to) {
      const source = pathOf(from);
      const target = pathOf(to);
      mkdirSync(dirname(target), { recursive: true });
      renameWithRetrySync(source, target);
    },
    copySync: (from, to) => copyFileSync(pathOf(from), pathOf(to), constants.COPYFILE_EXCL),
    removeSync(path) {
      try {
        unlinkSync(pathOf(path));
        return true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
        throw error;
      }
    },
    removeEmptyFolderSync: (path) => rmdirSync(pathOf(path)),
    listSync(path = "") {
      try {
        return readdirSync(pathOf(path));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw error;
      }
    },
    async removeName(path) {
      let target: string;
      try {
        const absolute = pathOf(path);
        target = join(realPathInAppFolder(root, dirname(absolute)), basename(absolute));
      } catch (error) {
        throw escapeError(path, error);
      }
      try {
        await unlink(target);
        return true;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
        throw error;
      }
    },
    async realFileNames() {
      let realRoot: string;
      try {
        realRoot = realPathInAppFolder(root, root);
      } catch (error) {
        throw escapeError("", error);
      }
      try {
        const entries = await readdir(realRoot, { withFileTypes: true });
        return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw error;
      }
    },
    async openInRealFolder(path) {
      try {
        const realRoot = await realpath(root);
        const realPath = await realpath(pathOf(path));
        if (!realPath.startsWith(realRoot + sep)) return null;
        return await open(realPath, "r");
      } catch {
        return null;
      }
    },
  };
}
