// ──────────────────────────────────────────────
// Storage migrations: refuse to start one the disk cannot finish
//
// A format migration rewrites table files and keeps the old bytes beside them
// (`.pre-shard`, `.pre-v11`). On a nearly full phone the copy or the rewrite
// fails halfway, which leaves a half-converted directory and an unreadable
// error. Checking free space first lets the server say so before anything
// changes.
// ──────────────────────────────────────────────
import { statfsSync } from "node:fs";
import { logger } from "../lib/logger.js";

/** Kept free on top of the migration's own writes (logs, the manifest, the next autosave). */
export const MIGRATION_FREE_SPACE_HEADROOM_BYTES = 64 * 1024 * 1024;

/** Thrown before a storage migration writes anything, when the disk cannot hold its output. */
export class StorageMigrationSpaceError extends Error {
  readonly freeBytes: number;
  readonly requiredBytes: number;

  constructor(freeBytes: number, requiredBytes: number, what: string) {
    super(
      `Not enough free space to update your data (${what}): ${formatBytes(freeBytes)} free, about ` +
        `${formatBytes(requiredBytes)} needed. Your data is safe: the update stopped before this step, and ` +
        `it picks up where it stopped once there is room. Free up space on this device, then restart ` +
        `Marinara Engine.`,
    );
    this.name = "StorageMigrationSpaceError";
    this.freeBytes = freeBytes;
    this.requiredBytes = requiredBytes;
  }
}

function formatBytes(bytes: number): string {
  const gib = bytes / 1024 ** 3;
  return gib >= 1 ? `${gib.toFixed(1)} GiB` : `${Math.ceil(bytes / 1024 ** 2)} MiB`;
}

type FreeSpaceProbe = (dir: string) => number | null;

const statfsProbe: FreeSpaceProbe = (dir) => {
  const stats = statfsSync(dir);
  return Number(stats.bavail) * Number(stats.bsize);
};

let probe: FreeSpaceProbe = statfsProbe;

/** Regressions replace the disk reading; `null` restores the real one. */
export function setMigrationFreeSpaceProbeForTests(next: FreeSpaceProbe | null) {
  probe = next ?? statfsProbe;
}

/**
 * Throws StorageMigrationSpaceError when `dir`'s disk has less than `bytesToWrite` plus the
 * headroom free. A disk that cannot be read is let through with a warning: the check must
 * never be the reason a working install fails to start.
 */
export function assertFreeSpaceForMigration(dir: string, bytesToWrite: number, what: string) {
  let freeBytes: number | null;
  try {
    freeBytes = probe(dir);
  } catch (error) {
    logger.warn(error, "[file-storage] Could not read free disk space; migrating %s unchecked", what);
    return;
  }
  if (freeBytes === null || !Number.isFinite(freeBytes)) return;
  const requiredBytes = Math.max(0, bytesToWrite) + MIGRATION_FREE_SPACE_HEADROOM_BYTES;
  if (freeBytes < requiredBytes) throw new StorageMigrationSpaceError(freeBytes, requiredBytes, what);
}
