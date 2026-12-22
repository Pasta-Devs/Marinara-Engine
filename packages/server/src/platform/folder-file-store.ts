// A store over one folder on disk (#10605): the calls a package's files (package-file-store.ts) and the Engine's media
// folders (media-store.ts) share. Paths are relative to the folder; each store decides which paths it refuses and
// whether it follows a link at a file's name. The interface takes and returns web-standard values (strings,
// Uint8Array, Request, Response), so a native build can keep the same calls over its own storage.
import { constants, type Stats } from "node:fs";
import { lstat, mkdir, open, readdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { renameWithRetry, writeFileAtomic } from "./atomic-write.js";
import { planFileAnswer } from "../utils/media-file-security.js";

export type FolderFileInfo = {
  /** Relative to the store, with "/" between folders. */
  path: string;
  kind: "file" | "folder";
  /** Bytes; 0 for a folder. */
  size: number;
  /** Milliseconds since 1970, as File.lastModified. */
  lastModified: number;
};

export type FolderFileWriteOptions = {
  /** Owner-only (0600) where the system has such modes; Windows keeps its own access rules. */
  private?: boolean;
};

/** The mode of a private file: read and write for its owner only. */
const PRIVATE_FILE_MODE = 0o600;

export interface FolderFileStore {
  /** The file's bytes, or null when there is none. */
  read(path: string): Promise<Uint8Array | null>;
  /** The file as UTF-8 text, or null when there is none. */
  readText(path: string): Promise<string | null>;
  /** Replaces the whole file at once: a reader sees the old or the new content. Creates its folders. */
  write(path: string, data: Uint8Array | string, options?: FolderFileWriteOptions): Promise<void>;
  /** Adds to the end of the file, creating it and its folders. Not atomic: use it for logs. */
  append(path: string, data: Uint8Array | string, options?: FolderFileWriteOptions): Promise<void>;
  /** Renames a file or folder inside the store, replacing a file at `to`. */
  move(from: string, to: string): Promise<void>;
  /** Deletes a file or a whole folder. False when there was nothing to delete. */
  remove(path: string): Promise<boolean>;
  /** Every file whose path starts with `prefix` (all files without one), sorted by path. */
  list(prefix?: string): Promise<FolderFileInfo[]>;
  stat(path: string): Promise<FolderFileInfo | null>;
  /** A response that sends the file, with ranges, HEAD and conditional requests; 404 when there is none. */
  serve(path: string, request: Request, options?: { contentType?: string; cacheControl?: string }): Promise<Response>;
}

/** Where a store path is on disk, and what is there now (null for nothing). */
export type FolderFileLocation = { absolute: string; stats: Stats | null };

export type FolderFileStoreOptions = {
  /** The folder on disk. */
  root: string;
  /** Locates a store path, throwing for one the store refuses. */
  locate(path: string): Promise<FolderFileLocation>;
  /** What is at the root now (null for nothing), throwing when the store may not use it. */
  locateRoot(): Promise<Stats | null>;
  /** Opens a file through a link at its name (the media folders, as before) instead of refusing it (packages). */
  followLinks?: boolean;
  /** A folder at the top of the store that list() leaves out: the package store's own records. */
  hiddenFolder?: string;
  /** The error for a path the store cannot use, so each store words it as before. */
  invalidPath?: (path: string, reason: string) => Error;
};

const NO_FOLLOW = constants.O_NOFOLLOW ?? 0;

export function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code === "ENOENT" || code === "ENOTDIR";
}

export async function lstatOrNull(path: string): Promise<Stats | null> {
  try {
    return await lstat(path);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

export function folderFileInfo(path: string, stats: Stats): FolderFileInfo {
  const folder = stats.isDirectory();
  return {
    path,
    kind: folder ? "folder" : "file",
    size: folder ? 0 : stats.size,
    lastModified: Math.trunc(stats.mtimeMs),
  };
}

/** The file's bytes, refusing a link at its name unless `followLinks`. */
export async function readFileBytes(path: string, followLinks = false): Promise<Uint8Array> {
  const handle = await open(path, constants.O_RDONLY | (followLinks ? 0 : NO_FOLLOW));
  try {
    return new Uint8Array(await handle.readFile());
  } finally {
    await handle.close();
  }
}

/** The plain files under `folder` with their paths relative to it; links and other entries go to `skipped`. */
export async function walkFiles(folder: string, prefix: string, skipped: string[], skipTop?: string) {
  const files: Array<{ path: string; absolute: string; stats: Stats }> = [];
  const entries = await readdir(folder, { withFileTypes: true }).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  for (const entry of entries) {
    if (entry.name === skipTop) continue;
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    const absolute = join(folder, entry.name);
    if (entry.isDirectory()) files.push(...(await walkFiles(absolute, path, skipped)));
    else if (entry.isFile()) files.push({ path, absolute, stats: await lstat(absolute) });
    else skipped.push(path);
  }
  return files;
}

export function openFolderFileStore(options: FolderFileStoreOptions): FolderFileStore {
  const { root, locate, locateRoot, hiddenFolder } = options;
  const invalidPath =
    options.invalidPath ?? ((path: string, reason: string) => new Error(`File path ${JSON.stringify(path)} ${reason}`));
  const followLinks = options.followLinks === true;
  const openFlags = followLinks ? 0 : NO_FOLLOW;

  async function read(path: string): Promise<Uint8Array | null> {
    const { absolute, stats } = await locate(path);
    if (!stats?.isFile()) return null;
    return readFileBytes(absolute, followLinks);
  }

  return {
    read,
    async readText(path) {
      const bytes = await read(path);
      return bytes ? new TextDecoder().decode(bytes) : null;
    },
    async write(path, data, writeOptions) {
      const { absolute } = await locate(path);
      await mkdir(dirname(absolute), { recursive: true });
      await writeFileAtomic(absolute, data, { mode: writeOptions?.private ? PRIVATE_FILE_MODE : undefined });
    },
    async append(path, data, writeOptions) {
      const { absolute } = await locate(path);
      await mkdir(dirname(absolute), { recursive: true });
      const mode = writeOptions?.private ? PRIVATE_FILE_MODE : undefined;
      const flags = constants.O_WRONLY | constants.O_CREAT | constants.O_APPEND | openFlags;
      const handle = await open(absolute, flags, mode);
      try {
        // The mode above applies only to a file this call creates; one that was there already is made private too.
        if (mode !== undefined) await handle.chmod(mode);
        await handle.writeFile(data);
      } finally {
        await handle.close();
      }
    },
    async move(from, to) {
      const source = await locate(from);
      const target = await locate(to);
      if (!source.stats) throw invalidPath(from, "names nothing to move");
      await mkdir(dirname(target.absolute), { recursive: true });
      await renameWithRetry(source.absolute, target.absolute);
    },
    async remove(path) {
      const { absolute, stats } = await locate(path);
      if (!stats) return false;
      await rm(absolute, { recursive: true, force: true });
      return true;
    },
    async list(prefix = "") {
      const folder = prefix.includes("/") ? prefix.slice(0, prefix.lastIndexOf("/")) : "";
      const start = folder ? await locate(folder) : { absolute: root, stats: await locateRoot() };
      if (!start.stats?.isDirectory()) return [];
      const files = await walkFiles(start.absolute, folder, [], folder ? undefined : hiddenFolder);
      return files
        .filter((file) => file.path.startsWith(prefix))
        .map((file) => folderFileInfo(file.path, file.stats))
        .sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
    },
    async stat(path) {
      const { stats } = await locate(path);
      return stats ? folderFileInfo(path, stats) : null;
    },
    async serve(path, request, serveOptions = {}) {
      const { absolute, stats: found } = await locate(path);
      if (!found?.isFile()) return new Response(null, { status: 404 });
      // The headers come from the file this handle sends, so a write that replaces it meanwhile cannot mix two files.
      const handle = await open(absolute, constants.O_RDONLY | openFlags).catch((error: unknown) => {
        if (isMissing(error)) return null;
        throw error;
      });
      if (!handle) return new Response(null, { status: 404 });
      let streaming = false;
      try {
        const stats = await handle.stat();
        if (!stats.isFile()) return new Response(null, { status: 404 });
        const plan = planFileAnswer(
          {
            ifNoneMatch: request.headers.get("if-none-match") ?? undefined,
            ifModifiedSince: request.headers.get("if-modified-since") ?? undefined,
            ifRange: request.headers.get("if-range") ?? undefined,
            range: request.headers.get("range") ?? undefined,
          },
          stats.size,
          stats.mtimeMs,
        );
        const headers = new Headers({
          "Cache-Control": serveOptions.cacheControl ?? "private, max-age=0",
          ETag: plan.etag,
          "Last-Modified": plan.lastModified,
          // A stored file opened on its own must not run as a page of the Engine's origin.
          "Content-Security-Policy": "sandbox; default-src 'none'",
          "X-Content-Type-Options": "nosniff",
        });
        if (plan.notModified) return new Response(null, { status: 304, headers });
        headers.set("Content-Type", serveOptions.contentType ?? "application/octet-stream");
        headers.set("Accept-Ranges", "bytes");
        if (plan.range === "unsatisfiable") {
          headers.set("Content-Range", `bytes */${stats.size}`);
          return new Response(null, { status: 416, headers });
        }
        const start = plan.range?.start ?? 0;
        const end = plan.range?.end ?? stats.size - 1;
        headers.set("Content-Length", String(stats.size === 0 ? 0 : end - start + 1));
        const status = plan.range ? 206 : 200;
        if (plan.range) headers.set("Content-Range", `bytes ${start}-${end}/${stats.size}`);
        if (request.method === "HEAD" || stats.size === 0) return new Response(null, { status, headers });
        // ReadableStream.from(handle.createReadStream(...)) without the call, which the phone build's oldest web views
        // lack (#11270): a piece is read only when one is asked for, and the stream closes the handle when it ends,
        // fails or is cancelled.
        const pieces = handle.createReadStream({ start, end })[Symbol.asyncIterator]();
        const body = new ReadableStream<Uint8Array>(
          {
            async pull(controller) {
              const next = await pieces.next();
              if (next.done) controller.close();
              else controller.enqueue(next.value);
            },
            async cancel(reason) {
              await pieces.return?.(reason);
            },
          },
          { highWaterMark: 0 },
        );
        streaming = true;
        return new Response(body, { status, headers });
      } finally {
        if (!streaming) await handle.close();
      }
    },
  };
}
