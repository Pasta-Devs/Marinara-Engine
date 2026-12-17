// A package's own files on disk (#10605, Capability API 1.866): one folder per package under package-data, reached
// only through paths relative to it. The interface takes and returns web-standard values (strings, Uint8Array,
// Request, Response), so a native build can keep the same calls over its own storage.
import { constants, type Stats } from "node:fs";
import { lstat, mkdir, open, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { renameWithRetry, writeFileAtomic } from "../utils/atomic-write.js";
import { planFileAnswer } from "../utils/media-file-security.js";
import { resolveInside } from "../utils/security.js";
import { sha256Hex } from "../utils/sha256.js";
import { DATA_FOLDERS } from "./data-layout.js";

export type PackageFileInfo = {
  /** Relative to the store, with "/" between folders. */
  path: string;
  kind: "file" | "folder";
  /** Bytes; 0 for a folder. */
  size: number;
  /** Milliseconds since 1970, as File.lastModified. */
  lastModified: number;
};

export type LegacyFolderAdoption = {
  /** "copied" now, "nothing-to-copy" when the folder does not exist, or "already-done" by an earlier call. */
  status: "copied" | "nothing-to-copy" | "already-done";
  files: number;
  bytes: number;
  /** Links and other entries that are not plain files or folders. They are never copied or followed. */
  skipped: string[];
};

export interface PackageFileStore {
  /** The file's bytes, or null when there is none. */
  read(path: string): Promise<Uint8Array | null>;
  /** The file as UTF-8 text, or null when there is none. */
  readText(path: string): Promise<string | null>;
  /** Replaces the whole file at once: a reader sees the old or the new content. Creates its folders. */
  write(path: string, data: Uint8Array | string): Promise<void>;
  /** Adds to the end of the file, creating it and its folders. Not atomic: use it for logs. */
  append(path: string, data: Uint8Array | string): Promise<void>;
  /** Renames a file or folder inside the store, replacing a file at `to`. */
  move(from: string, to: string): Promise<void>;
  /** Deletes a file or a whole folder. False when there was nothing to delete. */
  remove(path: string): Promise<boolean>;
  /** Every file whose path starts with `prefix` (all files without one), sorted by path. */
  list(prefix?: string): Promise<PackageFileInfo[]>;
  stat(path: string): Promise<PackageFileInfo | null>;
  /** A response that sends the file, with ranges, HEAD and conditional requests; 404 when there is none. */
  serve(path: string, request: Request, options?: { contentType?: string; cacheControl?: string }): Promise<Response>;
  /**
   * Copies the folder `folder` (relative to the data folder; the caller has checked the package may adopt it) into
   * `into` (relative to the store, its root when empty), which must be empty, and checks every copy. The outcome is
   * recorded in the store, so later calls return it without copying again, also when there was nothing to copy.
   */
  adoptLegacyFolder(folder: string, into?: string): Promise<LegacyFolderAdoption>;
}

/** The store's own folder, which package paths may not name: it holds the adoption records. */
const ENGINE_FOLDER = ".marinara";
const ADOPTIONS_FILE = "legacy-folders.json";
const NO_FOLLOW = constants.O_NOFOLLOW ?? 0;
const SEGMENT = /^[^/\\:\0]+$/u;

type AdoptionRecord =
  { state: "copying"; into: string } | { state: "done"; into: string; files: number; bytes: number; at: string };

/** One adoption at a time per store: two at once would each take the other's copy for a leftover. */
const adoptionQueues = new Map<string, Promise<unknown>>();

function invalidPath(path: string, reason: string): Error {
  return new Error(`Package file path ${JSON.stringify(path)} ${reason}`);
}

/** The parts of a store path. Throws for an absolute path, "." or "..", a backslash, ":" or the Engine's folder. */
export function packageFilePathSegments(path: string): string[] {
  if (typeof path !== "string" || !path) throw invalidPath(String(path), "must be a non-empty string");
  if (path.startsWith("/")) throw invalidPath(path, "must be relative to the package's folder");
  const segments = path.split("/");
  for (const segment of segments) {
    if (!SEGMENT.test(segment) || segment === "." || segment === "..") {
      throw invalidPath(path, 'must use "/" between names and contain no empty, ".", "..", "\\" or ":" parts');
    }
  }
  // Windows and macOS take ".MARINARA" for the same folder.
  if (segments[0]?.toLowerCase() === ENGINE_FOLDER) throw invalidPath(path, "names the Engine's own folder");
  return segments;
}

function isMissing(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code === "ENOENT" || code === "ENOTDIR";
}

/** The names in `folder`, none when it does not exist. */
function namesIn(folder: string): Promise<string[]> {
  return readdir(folder).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException | null)?.code === "ENOENT") return [];
    throw error;
  });
}

async function lstatOrNull(path: string): Promise<Stats | null> {
  try {
    return await lstat(path);
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

/** Fails when an existing part of `segments` below `base` is a link. Returns the stats of the last part, if any. */
async function assertNoLinks(base: string, segments: readonly string[], shown: string): Promise<Stats | null> {
  let current = base;
  let stats: Stats | null = null;
  for (const segment of segments) {
    current = join(current, segment);
    stats = await lstatOrNull(current);
    if (!stats) return null;
    if (stats.isSymbolicLink()) throw invalidPath(shown, "passes through a link, which the Engine does not follow");
  }
  return stats;
}

function info(path: string, stats: Stats): PackageFileInfo {
  const folder = stats.isDirectory();
  return {
    path,
    kind: folder ? "folder" : "file",
    size: folder ? 0 : stats.size,
    lastModified: Math.trunc(stats.mtimeMs),
  };
}

async function readNoFollow(path: string): Promise<Uint8Array> {
  const handle = await open(path, constants.O_RDONLY | NO_FOLLOW);
  try {
    return new Uint8Array(await handle.readFile());
  } finally {
    await handle.close();
  }
}

/** The plain files under `folder` with their paths relative to it; links and other entries go to `skipped`. */
async function walkFiles(folder: string, prefix: string, skipped: string[], skipTop?: string) {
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

export function openPackageFileStore(dataDir: string, packageId: string): PackageFileStore {
  const rootSegments = [...DATA_FOLDERS.packageData.split("/"), ...packageFilePathSegments(packageId)];
  const root = join(dataDir, ...rootSegments);
  const adoptionsPath = join(root, ENGINE_FOLDER, ADOPTIONS_FILE);

  /** The absolute path of a store path, after refusing traversal and any link on the way. */
  async function locate(path: string): Promise<{ absolute: string; stats: Stats | null }> {
    const segments = packageFilePathSegments(path);
    const stats = await assertNoLinks(dataDir, [...rootSegments, ...segments], path);
    return { absolute: resolveInside(root, ...segments), stats };
  }

  async function readAdoptions(): Promise<Record<string, AdoptionRecord>> {
    try {
      return JSON.parse(new TextDecoder().decode(await readNoFollow(adoptionsPath))) as Record<string, AdoptionRecord>;
    } catch (error) {
      if (isMissing(error)) return {};
      throw error;
    }
  }

  async function writeAdoptions(records: Record<string, AdoptionRecord>): Promise<void> {
    await assertNoLinks(dataDir, [...rootSegments, ENGINE_FOLDER], ENGINE_FOLDER);
    await mkdir(dirname(adoptionsPath), { recursive: true });
    await writeFileAtomic(adoptionsPath, JSON.stringify(records, null, 2));
  }

  /** Whether `destination` holds anything, the Engine's own folder aside. */
  async function holdsFiles(destination: string): Promise<boolean> {
    return (await namesIn(destination)).some((name) => destination !== root || name !== ENGINE_FOLDER);
  }

  async function clear(destination: string): Promise<void> {
    if (destination !== root) return rm(destination, { recursive: true, force: true });
    for (const name of await namesIn(root)) {
      if (name !== ENGINE_FOLDER) await rm(join(root, name), { recursive: true, force: true });
    }
  }

  async function adopt(folder: string, into: string): Promise<LegacyFolderAdoption> {
    const sourceSegments = folder.split("/");
    if (sourceSegments.some((segment) => !SEGMENT.test(segment) || segment === "." || segment === "..")) {
      throw invalidPath(folder, "is not a folder inside the data folder");
    }
    const { absolute: destination, stats: destinationStats } = into
      ? await locate(into)
      : { absolute: root, stats: null };
    await assertNoLinks(dataDir, rootSegments, packageId);
    const records = await readAdoptions();
    const record = records[folder];
    if (record?.state === "done") {
      return { status: "already-done", files: record.files, bytes: record.bytes, skipped: [] };
    }
    // A record left at "copying" means the Engine stopped mid-copy: what that destination holds is that copy.
    if (record?.state === "copying") await clear(join(root, ...(record.into ? record.into.split("/") : [])));
    const remaining = { ...records };
    delete remaining[folder];
    const finish = async (files: number, bytes: number) => {
      const done: AdoptionRecord = { state: "done", into, files, bytes, at: new Date().toISOString() };
      await writeAdoptions({ ...remaining, [folder]: done });
    };
    const sourceStats = await assertNoLinks(dataDir, sourceSegments, folder);
    if (!sourceStats) {
      await finish(0, 0);
      return { status: "nothing-to-copy", files: 0, bytes: 0, skipped: [] };
    }
    if (!sourceStats.isDirectory()) throw invalidPath(folder, "is not a folder");
    if (destinationStats && !destinationStats.isDirectory()) throw invalidPath(into, "is a file; adopt into a folder");
    if (await holdsFiles(destination)) {
      throw new Error(
        `Package ${packageId} already keeps files in ${into || "its folder"}; adopt into an empty folder`,
      );
    }

    await writeAdoptions({ ...remaining, [folder]: { state: "copying", into } });
    try {
      const skipped: string[] = [];
      const sources = await walkFiles(join(dataDir, ...sourceSegments), "", skipped);
      // Refuse, before copying, a file api.files could not reach afterwards, such as "a:b" or a top ".marinara".
      for (const source of sources) packageFilePathSegments(into ? `${into}/${source.path}` : source.path);
      let bytes = 0;
      for (const source of sources) {
        const data = await readNoFollow(source.absolute);
        if (data.byteLength !== source.stats.size) throw new Error(`${folder}/${source.path} changed while copying`);
        const target = join(destination, ...source.path.split("/"));
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, data, { flag: "wx" });
        await utimes(target, source.stats.atime, source.stats.mtime);
        const copy = await readNoFollow(target);
        if (copy.byteLength !== data.byteLength || sha256Hex(copy) !== sha256Hex(data)) {
          throw new Error(`The copy of ${folder}/${source.path} does not match the original`);
        }
        bytes += data.byteLength;
      }
      await finish(sources.length, bytes);
      return { status: "copied", files: sources.length, bytes, skipped };
    } catch (error) {
      // Leave everything as it was: no copy, no record, and the old folder untouched. Should this cleanup fail, the
      // record stays at "copying" and the next call removes the copy before it starts again.
      await clear(destination)
        .then(() => writeAdoptions(remaining))
        .catch(() => undefined);
      throw error;
    }
  }

  async function read(path: string): Promise<Uint8Array | null> {
    const { absolute, stats } = await locate(path);
    if (!stats?.isFile()) return null;
    return readNoFollow(absolute);
  }

  return {
    read,
    async readText(path) {
      const bytes = await read(path);
      return bytes ? new TextDecoder().decode(bytes) : null;
    },
    async write(path, data) {
      const { absolute } = await locate(path);
      await mkdir(dirname(absolute), { recursive: true });
      await writeFileAtomic(absolute, data);
    },
    async append(path, data) {
      const { absolute } = await locate(path);
      await mkdir(dirname(absolute), { recursive: true });
      const handle = await open(absolute, constants.O_WRONLY | constants.O_CREAT | constants.O_APPEND | NO_FOLLOW);
      try {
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
      const start = folder
        ? await locate(folder)
        : { absolute: root, stats: await assertNoLinks(dataDir, rootSegments, packageId) };
      if (!start.stats?.isDirectory()) return [];
      const files = await walkFiles(start.absolute, folder, [], folder ? undefined : ENGINE_FOLDER);
      return files
        .filter((file) => file.path.startsWith(prefix))
        .map((file) => info(file.path, file.stats))
        .sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
    },
    async stat(path) {
      const { stats } = await locate(path);
      return stats ? info(path, stats) : null;
    },
    async serve(path, request, options = {}) {
      const { absolute, stats: found } = await locate(path);
      if (!found?.isFile()) return new Response(null, { status: 404 });
      // The headers come from the file this handle sends, so a write that replaces it meanwhile cannot mix two files.
      const handle = await open(absolute, constants.O_RDONLY | NO_FOLLOW).catch((error: unknown) => {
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
          "Cache-Control": options.cacheControl ?? "private, max-age=0",
          ETag: plan.etag,
          "Last-Modified": plan.lastModified,
          // A stored file opened on its own must not run as a page of the Engine's origin.
          "Content-Security-Policy": "sandbox; default-src 'none'",
          "X-Content-Type-Options": "nosniff",
        });
        if (plan.notModified) return new Response(null, { status: 304, headers });
        headers.set("Content-Type", options.contentType ?? "application/octet-stream");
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
        // The stream closes the handle when it ends or fails.
        const body = ReadableStream.from(handle.createReadStream({ start, end }));
        streaming = true;
        return new Response(body, { status, headers });
      } finally {
        if (!streaming) await handle.close();
      }
    },
    adoptLegacyFolder(folder, into = "") {
      const previous = adoptionQueues.get(root) ?? Promise.resolve();
      const next = previous.catch(() => undefined).then(() => adopt(folder, into));
      adoptionQueues.set(root, next);
      void next
        .finally(() => {
          if (adoptionQueues.get(root) === next) adoptionQueues.delete(root);
        })
        .catch(() => undefined);
      return next;
    },
  };
}
