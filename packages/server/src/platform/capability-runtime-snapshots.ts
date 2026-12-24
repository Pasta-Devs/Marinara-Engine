// The package runtime copies on disk (#10605). Each activation loads a package's server from a read-only copy of its
// verified files under capability-runtime-snapshots, removed when the package stops and swept at the next start.
// services/capability-packages/capability-module-runtime.service.ts decides when a package activates and what it gets.
import { existsSync } from "node:fs";
import { chmod, lstat, mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { CapabilityPackageManifest, InstalledCapabilityPackage } from "@marinara-engine/shared";
import { logger } from "../lib/logger.js";
import { normalizeArchivePath } from "../services/capability-packages/package-install-gate.js";
import { DATA_DIR } from "../utils/data-dir.js";
import {
  linkCapabilityNativeDependencies,
  linkCapabilityPackageDependencies,
  linkCapabilitySnapshotDependencies,
} from "./capability-native-dependencies.service.js";
import { dataPath } from "./data-layout.js";

/** Bytes of the regular files under a path. Links are counted as nothing and never followed. */
async function treeBytes(path: string): Promise<number> {
  const stats = await lstat(path);
  if (!stats.isDirectory()) return stats.isFile() ? stats.size : 0;
  let total = 0;
  for (const name of await readdir(path)) total += await treeBytes(join(path, name));
  return total;
}

/** Runtime copies are written read-only (0400), which Windows refuses to delete. Links are skipped, so nothing
 *  outside the copy changes. */
async function makeTreeWritable(path: string): Promise<void> {
  const stats = await lstat(path);
  if (stats.isSymbolicLink()) return;
  if (!stats.isDirectory()) return chmod(path, 0o600);
  await chmod(path, 0o700);
  for (const name of await readdir(path)) await makeTreeWritable(join(path, name));
}

async function removeRuntimeSnapshot(path: string): Promise<void> {
  try {
    await rm(path, { recursive: true, force: true });
  } catch {
    // EPERM or EACCES on Windows and for read-only folders; some Node versions report the latter as ENOTEMPTY.
    await makeTreeWritable(path);
    await rm(path, { recursive: true, force: true });
  }
}

/**
 * Deletes every runtime copy in `snapshotsRoot` except the shared `node_modules` links. A copy lives only as long as
 * the process that made it, and a crash or a kill skips its cleanup, so at startup none of them can be in use. Only
 * `start()` calls this, and it runs after storage.open took the writer lease: a second Engine on the same data folder
 * stops there and never reaches a running Engine's copies. Never throws.
 */
export async function sweepCapabilityRuntimeSnapshots(
  snapshotsRoot: string,
): Promise<{ removed: number; bytes: number }> {
  let names: string[];
  try {
    names = await readdir(snapshotsRoot);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      logger.warn(error, "Could not read the package runtime copies in %s", snapshotsRoot);
    }
    return { removed: 0, bytes: 0 };
  }
  let removed = 0;
  let bytes = 0;
  for (const name of names) {
    if (name === "node_modules") continue;
    const path = join(snapshotsRoot, name);
    try {
      const size = await treeBytes(path).catch(() => 0);
      await removeRuntimeSnapshot(path);
      removed += 1;
      bytes += size;
    } catch (error) {
      logger.warn(error, "Could not remove the old package runtime copy %s", path);
    }
  }
  if (removed > 0) {
    logger.info("Removed %d old package runtime copies (%s MB)", removed, (bytes / 1e6).toFixed(1));
  }
  return { removed, bytes };
}

/** Links the native SDK helpers beside the runtime copies and the Engine's node_modules into the packages folder. */
export async function linkCapabilityRuntimeDependencies(): Promise<void> {
  try {
    await linkCapabilityNativeDependencies(dataPath(DATA_DIR, "capabilityRuntimeSnapshots"));
  } catch (error) {
    logger.warn(error, "Could not link native package runtime dependencies");
  }
  await linkCapabilityPackageDependencies(
    dataPath(DATA_DIR, "capabilityPackages"),
    resolve(dirname(fileURLToPath(import.meta.url)), "../../node_modules"),
  );
}

/** Why this device cannot run the package's server code, or null. A computer runs every package's. */
export const packageServerIssue = (_manifest: CapabilityPackageManifest): string | null => null;

/** Writes a read-only copy of the verified files and returns its server entrypoint and the cleanup that removes it. */
export async function createVerifiedRuntimeSnapshot(
  installed: InstalledCapabilityPackage,
  verified: { entrypoint: string; files: ReadonlyMap<string, Uint8Array> },
) {
  const snapshotsRoot = dataPath(DATA_DIR, "capabilityRuntimeSnapshots");
  const root = join(snapshotsRoot, `${installed.id}-${installed.version}-${crypto.randomUUID()}`);
  const { client, phoneServer } = installed.manifest.entrypoints;
  const notLoadedHere = new Set([client, phoneServer].flatMap((path) => (path ? [normalizeArchivePath(path)] : [])));
  await mkdir(snapshotsRoot, { recursive: true, mode: 0o700 });
  await mkdir(root, { mode: 0o700 });
  try {
    for (const [relativePath, data] of verified.files) {
      // The server never loads the browser bundle, about half of a copy's bytes, nor its own build for phones. Every
      // other file is copied: a package server may read its own assets (Quartermaster reads icons/ beside server.mjs).
      if (notLoadedHere.has(relativePath) && relativePath !== verified.entrypoint) continue;
      const output = join(root, relativePath);
      await mkdir(dirname(output), { recursive: true, mode: 0o700 });
      await writeFile(output, data, { flag: "wx", mode: 0o400 });
    }
    await writeFile(join(root, "manifest.json"), JSON.stringify(installed.manifest), { flag: "wx", mode: 0o400 });
    if (!existsSync(join(root, "node_modules"))) {
      await linkCapabilitySnapshotDependencies(
        root,
        resolve(dirname(fileURLToPath(import.meta.url)), "../../node_modules"),
      );
    }
    return {
      entrypoint: join(root, verified.entrypoint),
      cleanup: () => removeRuntimeSnapshot(root),
    };
  } catch (error) {
    try {
      await removeRuntimeSnapshot(root);
    } catch (cleanupError) {
      logger.warn(cleanupError, "Could not remove failed package runtime snapshot %s", root);
    }
    throw error;
  }
}

/** Loads a runtime copy's server entrypoint as an ES module. */
export function importRuntimeEntrypoint(entrypoint: string): Promise<unknown> {
  return import(pathToFileURL(entrypoint).href);
}
