// A package's own files on disk (#10605, Capability API 1.866): one folder per package under package-data, reached
// only through paths relative to it. The interface takes and returns web-standard values (strings, Uint8Array,
// Request, Response), so a native build can keep the same calls over its own storage.
import type { Stats } from "node:fs";
import { mkdir, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { writeFileAtomic } from "../utils/atomic-write.js";
import { resolveInside } from "../utils/security.js";
import { sha256Hex } from "../utils/sha256.js";
import { DATA_FOLDERS } from "./data-layout.js";
import {
  isMissing,
  lstatOrNull,
  openFolderFileStore,
  readFileBytes,
  walkFiles,
  type FolderFileInfo,
  type FolderFileStore,
} from "./folder-file-store.js";

export type PackageFileInfo = FolderFileInfo;

export type LegacyFolderAdoption = {
  /** "copied" now, "nothing-to-copy" when the folder does not exist, or "already-done" by an earlier call. */
  status: "copied" | "nothing-to-copy" | "already-done";
  files: number;
  bytes: number;
  /** Links and other entries that are not plain files or folders. They are never copied or followed. */
  skipped: string[];
};

export interface PackageFileStore extends FolderFileStore {
  /**
   * Copies the folder `folder` (relative to the data folder; the caller has checked the package may adopt it) into
   * `into` (relative to the store, its root when empty), which must be empty, and checks every copy. The outcome is
   * recorded in the store, so later calls return it without copying again, also when there was nothing to copy.
   */
  adoptLegacyFolder(folder: string, into?: string): Promise<LegacyFolderAdoption>;
}

/** The store's own folder, which package paths may not name: it holds the adoption records. */
export const ENGINE_FOLDER = ".marinara";
const ADOPTIONS_FILE = "legacy-folders.json";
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

/** The store's folder in the data folder, as path parts: package-data/<package id>. */
function storeSegments(packageId: string): string[] {
  return [...DATA_FOLDERS.packageData.split("/"), ...packageFilePathSegments(packageId)];
}

async function readAdoptionRecords(adoptionsPath: string): Promise<Record<string, AdoptionRecord>> {
  try {
    return JSON.parse(new TextDecoder().decode(await readFileBytes(adoptionsPath))) as Record<string, AdoptionRecord>;
  } catch (error) {
    if (isMissing(error)) return {};
    throw error;
  }
}

/** The names in `folder`, none when it does not exist. */
function namesIn(folder: string): Promise<string[]> {
  return readdir(folder).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException | null)?.code === "ENOENT") return [];
    throw error;
  });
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

/**
 * The old folders the package `packageId` has finished copying into its store, each with where its copy is: both
 * relative to the data folder, with "/" between names. An import restores an old folder's files to its copy.
 */
export async function adoptedLegacyFolders(dataDir: string, packageId: string): Promise<Map<string, string>> {
  const rootSegments = storeSegments(packageId);
  const recordsSegments = [...rootSegments, ENGINE_FOLDER, ADOPTIONS_FILE];
  await assertNoLinks(dataDir, recordsSegments, `${ENGINE_FOLDER}/${ADOPTIONS_FILE}`);
  const records = await readAdoptionRecords(join(dataDir, ...recordsSegments));
  const adopted = new Map<string, string>();
  for (const [folder, record] of Object.entries(records ?? {})) {
    if (record?.state !== "done" || typeof record.into !== "string") continue;
    // An imported profile can write this file too: a copy only counts at a path the store itself could use.
    let into: string[];
    try {
      into = record.into ? packageFilePathSegments(record.into) : [];
    } catch {
      continue;
    }
    adopted.set(folder, [...rootSegments, ...into].join("/"));
  }
  return adopted;
}

export function openPackageFileStore(dataDir: string, packageId: string): PackageFileStore {
  const rootSegments = storeSegments(packageId);
  const root = join(dataDir, ...rootSegments);
  const adoptionsPath = join(root, ENGINE_FOLDER, ADOPTIONS_FILE);

  /** The absolute path of a store path, after refusing traversal and any link on the way. */
  async function locate(path: string): Promise<{ absolute: string; stats: Stats | null }> {
    const segments = packageFilePathSegments(path);
    const stats = await assertNoLinks(dataDir, [...rootSegments, ...segments], path);
    return { absolute: resolveInside(root, ...segments), stats };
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
    const records = await readAdoptionRecords(adoptionsPath);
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
        const data = await readFileBytes(source.absolute);
        if (data.byteLength !== source.stats.size) throw new Error(`${folder}/${source.path} changed while copying`);
        const target = join(destination, ...source.path.split("/"));
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, data, { flag: "wx" });
        await utimes(target, source.stats.atime, source.stats.mtime);
        const copy = await readFileBytes(target);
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

  return {
    ...openFolderFileStore({
      root,
      locate,
      locateRoot: () => assertNoLinks(dataDir, rootSegments, packageId),
      hiddenFolder: ENGINE_FOLDER,
      invalidPath,
    }),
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
