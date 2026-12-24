// A package's own files on disk (#10605, Capability API 1.866): one folder per package under package-data, reached
// only through paths relative to it. The interface takes and returns web-standard values (strings, Uint8Array,
// Request, Response), so a native build can keep the same calls over its own storage.
import { createHash } from "node:crypto";
import { createReadStream, type Stats } from "node:fs";
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { safeRelativeAssetParts } from "../services/import/profile-import-assets.js";
import { ProfileImportRequestError } from "../services/import/profile-import-errors.js";
import { keepFileTimes, publishFile } from "./adopted-file.js";
import { temporaryPathFor, writeFileAtomic } from "./atomic-write.js";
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
  /** Source paths not copied, including links, restored name collisions and unchanged files left by the exporter. */
  skipped: string[];
};

export interface PackageFileStore extends FolderFileStore {
  /**
   * Copies the folder `folder` (relative to the data folder; the caller has checked the package may adopt it) into
   * `into` (relative to the store, its root when empty), which must be empty unless restored from a profile.
   * Records the outcome so later calls return it without copying again, even when there was nothing to copy.
   */
  adoptLegacyFolder(folder: string, into?: string): Promise<LegacyFolderAdoption>;
}

/** The store's own folder, which package paths may not name: it holds the adoption records. */
export const ENGINE_FOLDER = ".marinara";
const ADOPTIONS_FILE = "legacy-folders.json";
const SEGMENT = /^[^/\\:\0]+$/u;

type AdoptionRecord =
  | { state: "copying"; into: string }
  | { state: "done"; into: string; files: number; bytes: number; at: string; skipped?: string[] }
  // An older package can still edit an imported file before it updates. Skip only unchanged, abandoned copies.
  | { state: "restored"; into: string; abandoned: Record<string, string> };

// A profile can replace any package's files. Keep the copy record and its files together while
// either operation decides where to write, publishes the files and rolls back a failed write.
const migrationQueues = new Map<string, Promise<void>>();

export async function acquirePackageMigrationLock(dataDir: string): Promise<() => void> {
  const key = resolve(dataDir);
  const previous = migrationQueues.get(key);
  let release!: () => void;
  const current = new Promise<void>((done) => {
    release = done;
  });
  migrationQueues.set(key, current);
  await previous;
  return () => {
    if (migrationQueues.get(key) === current) migrationQueues.delete(key);
    release();
  };
}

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
 * An imported copy record describes another install. Keep local completions and let the package copy its remaining
 * files on update, once its manifest grants access to the old folder. No path in the imported record is opened here.
 */
export async function prepareImportedAdoptions(
  dataDir: string,
  assets: readonly { path: string; stagedPath: string }[],
  undo: boolean,
) {
  // Index only the folders named by a copy record. The archive can contain many unrelated files.
  const imports = new Map<string, Map<string, AdoptionRecord>>();
  type Pending = { record: AdoptionRecord; abandoned: Record<string, string> };
  const pending = new Map<string, Pending[]>();
  // Check every affected store, even when keeping existing files excluded its copy record from the import.
  const stores = new Map<string, Record<string, AdoptionRecord>>();
  for (const asset of assets) {
    const parts = safeRelativeAssetParts(asset.path);
    const id = parts[1];
    if (parts[0]?.toLowerCase() !== DATA_FOLDERS.packageData || !id) continue;
    let localRecords = stores.get(id);
    if (!localRecords) {
      const segments = [...storeSegments(id), ENGINE_FOLDER, ADOPTIONS_FILE];
      await assertNoLinks(dataDir, segments, asset.path);
      localRecords = await readAdoptionRecords(join(dataDir, ...segments));
      if (Object.values(localRecords).some((record) => record?.state === "copying")) {
        throw new ProfileImportRequestError(
          `The ${id} package has an unfinished file copy. Let the package finish copying its files before importing this profile.`,
        );
      }
      stores.set(id, localRecords);
    }
    if (parts.length !== 4 || parts[2]?.toLowerCase() !== ENGINE_FOLDER || parts[3]?.toLowerCase() !== ADOPTIONS_FILE)
      continue;
    const records = new Map(Object.entries(localRecords));
    const imported = await readAdoptionRecords(asset.stagedPath);
    if (undo) {
      // The safety copy belongs to this install. Restore its exact set of pending folders, retaining
      // any local copies the package has completed since the import.
      const saved = new Map(Object.entries(imported));
      for (const [folder, record] of records) {
        if (record?.state === "done" && saved.get(folder)?.state !== "done") saved.set(folder, record);
      }
      imports.set(asset.stagedPath, saved);
      continue;
    }
    for (const [folder, record] of Object.entries(imported ?? {})) {
      if (!record || typeof record.into !== "string" || !["done", "copying", "restored"].includes(record.state))
        continue;
      const local = records.get(folder);
      if (local?.state === "done") continue;
      // An imported record cannot authorize clearing a restored destination.
      const abandoned: Record<string, string> = Object.assign(
        Object.create(null),
        local?.state === "restored" ? local.abandoned : {},
      );
      records.set(folder, { state: "restored", into: record.into, abandoned });
      const copies = pending.get(folder) ?? [];
      copies.push({ record, abandoned });
      pending.set(folder, copies);
    }
    imports.set(asset.stagedPath, records);
  }
  if (!imports.size) return;
  for (const { path: assetPath, stagedPath } of assets) {
    const path = safeRelativeAssetParts(assetPath).join("/");
    let digest: string | undefined;
    for (let i = path.indexOf("/"); i >= 0; i = path.indexOf("/", i + 1)) {
      for (const { record, abandoned } of pending.get(path.slice(0, i)) ?? []) {
        const relative = path.slice(i + 1);
        // A re-export before the update can include both stale and live files in the old folder.
        if (record.state === "done") {
          if (!digest) {
            const hash = createHash("sha256");
            for await (const chunk of createReadStream(stagedPath)) hash.update(chunk);
            digest = hash.digest("hex");
          }
          abandoned[relative] = digest;
        } else if (record.state === "restored" && typeof record.abandoned?.[relative] === "string") {
          abandoned[relative] = record.abandoned[relative];
        } else {
          delete abandoned[relative];
        }
      }
    }
  }
  for (const [path, records] of imports) {
    await writeFile(path, JSON.stringify(Object.fromEntries(records), null, 2));
  }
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
    await assertNoLinks(dataDir, [...rootSegments, ENGINE_FOLDER, ADOPTIONS_FILE], packageId);
    const records = await readAdoptionRecords(adoptionsPath);
    const record = records[folder];
    if (record?.state === "done") {
      return { status: "already-done", files: record.files, bytes: record.bytes, skipped: record.skipped ?? [] };
    }
    const restored = record?.state === "restored" && record.into === into ? record : null;
    // A record left at "copying" means the Engine stopped mid-copy: what that destination holds is that copy.
    if (record?.state === "copying" && record.into === into) await clear(destination);
    const remaining = { ...records };
    delete remaining[folder];
    const finish = async (files: number, bytes: number, skipped: string[] = []) => {
      const done: AdoptionRecord = {
        state: "done",
        into,
        files,
        bytes,
        at: new Date().toISOString(),
        ...(skipped.length ? { skipped } : {}),
      };
      await writeAdoptions({ ...remaining, [folder]: done });
    };
    const sourceStats = await assertNoLinks(dataDir, sourceSegments, folder);
    if (!sourceStats) {
      await finish(0, 0);
      return { status: "nothing-to-copy", files: 0, bytes: 0, skipped: [] };
    }
    if (!sourceStats.isDirectory()) throw invalidPath(folder, "is not a folder");
    if (destinationStats && !destinationStats.isDirectory()) throw invalidPath(into, "is a file; adopt into a folder");
    if (!restored && (await holdsFiles(destination))) {
      throw new Error(
        `Package ${packageId} already keeps files in ${into || "its folder"}; adopt into an empty folder`,
      );
    }

    // Keep the imported record until the merge finishes. A retry must never clear a restored destination.
    if (!restored) await writeAdoptions({ ...remaining, [folder]: { state: "copying", into } });
    const added: { path: string; hash: string }[] = [];
    let recording = false;
    try {
      const skipped: string[] = [];
      const sources = await walkFiles(join(dataDir, ...sourceSegments), "", skipped);
      // Refuse, before copying, a file api.files could not reach afterwards, such as "a:b" or a top ".marinara".
      for (const source of sources) packageFilePathSegments(into ? `${into}/${source.path}` : source.path);
      let bytes = 0;
      for (const source of sources) {
        const parts = source.path.split("/");
        if (restored && (await assertNoLinks(destination, parts, source.path))) {
          skipped.push(source.path);
          continue;
        }
        const data = await readFileBytes(source.absolute);
        if (data.byteLength !== source.stats.size) throw new Error(`${folder}/${source.path} changed while copying`);
        const hash = sha256Hex(data);
        if (restored?.abandoned[source.path] === hash) {
          skipped.push(source.path);
          continue;
        }
        const target = join(destination, ...parts);
        await mkdir(dirname(target), { recursive: true });
        // On restart a merge skips existing files. Publish only verified bytes and never replace a file
        // another writer created in the meantime. An interrupted write stays in the Engine's hidden folder.
        const staged = restored ? temporaryPathFor(join(dirname(adoptionsPath), "adopted")) : target;
        try {
          await writeFile(staged, data, { flag: "wx" });
          await keepFileTimes(staged, source.stats);
          const copy = await readFileBytes(staged);
          if (copy.byteLength !== data.byteLength || sha256Hex(copy) !== hash) {
            throw new Error(`The copy of ${folder}/${source.path} does not match the original`);
          }
          if (restored) await publishFile(staged, target);
          added.push({ path: target, hash });
        } finally {
          if (restored) await rm(staged, { force: true });
        }
        bytes += data.byteLength;
      }
      recording = true;
      await finish(added.length, bytes, skipped);
      return { status: "copied", files: added.length, bytes, skipped };
    } catch (error) {
      // A phone's storage may put the finished record in place and still refuse the rename. The next call believes that
      // record and copies nothing, so its files stay. They also stay when the record cannot be read.
      if (recording) {
        const finished = await readAdoptionRecords(adoptionsPath).then(
          (now) => now[folder]?.state === "done",
          () => true,
        );
        if (finished) throw error;
      }
      if (restored) {
        // The package may have written one of these files since: remove only what still holds the bytes this merge copied.
        // ponytail: a write between the check and the removal is still lost. api.files.write would have to take the
        // migration lock to prevent that.
        for (const { path, hash } of added) {
          await readFileBytes(path)
            .then((data) => (sha256Hex(data) === hash ? rm(path, { force: true }) : undefined))
            .catch(() => undefined);
        }
        throw error;
      }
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
    async adoptLegacyFolder(folder, into = "") {
      const release = await acquirePackageMigrationLock(dataDir);
      try {
        return await adopt(folder, into);
      } finally {
        release();
      }
    },
  };
}
