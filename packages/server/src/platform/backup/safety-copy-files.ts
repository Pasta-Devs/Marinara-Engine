// Safety copies on disk: the full backup Import Profile writes into the backups folder before it overwrites anything,
// and the functions that list and delete those copies and check what the data folder already holds.
// services/backup/safety-copies.ts keeps the Undo record and decides what Undo restores.
import { existsSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { ENGINE_FOLDER } from "../package-file-store.js";
import { writeFullBackupArchive } from "./profile-archive.js";
import { assertBackupFits, getBackupsRoot, hardenPrivateBackupTree, PRIVATE_DIRECTORY_MODE } from "./backups-folder.js";

/**
 * Safety copies are named `marinara-before-import-<time>-<id>.zip`, so a new copy never replaces the
 * one the Undo record names. The time sorts by name, newest last.
 */
export const PRE_IMPORT_BACKUP_PATTERN = /^marinara-before-import-[0-9TZ-]+-[0-9a-f]{8}\.zip$/u;

/** Root folder inside the safety copy; it must match the `marinara-backup-*` shape the backup reader accepts. */
const PRE_IMPORT_BACKUP_ROOT = "marinara-backup-before-import";

/** The finished safety copies in `backups/`, oldest first. */
export async function listPreImportBackups(): Promise<string[]> {
  const names = await readdir(getBackupsRoot()).catch(() => [] as string[]);
  return names.filter((name) => PRE_IMPORT_BACKUP_PATTERN.test(name)).sort();
}

export function preImportBackupPath(copy: string): string {
  return join(getBackupsRoot(), copy);
}

/** When the safety copy `copy` was last written, or null when it can't be read. */
export async function preImportBackupSavedAt(copy: string): Promise<Date | null> {
  const safetyCopy = await stat(join(getBackupsRoot(), copy)).catch(() => null);
  return safetyCopy ? safetyCopy.mtime : null;
}

export async function removePreImportBackup(copy: string) {
  await rm(join(getBackupsRoot(), copy), { force: true }).catch((error: unknown) =>
    logger.warn(error, "[backup] Could not remove the safety copy %s", copy),
  );
}

/** Every safety copy and half-written copy, so nothing is left taking space. Throws the first failure. */
export async function removePreImportBackupFiles() {
  const names = await readdir(getBackupsRoot()).catch(() => [] as string[]);
  let firstError: unknown;
  for (const name of names.filter((name) => PRE_IMPORT_BACKUP_PATTERN.test(name.replace(/\.pending$/u, "")))) {
    await rm(join(getBackupsRoot(), name), { force: true }).catch((error: unknown) => {
      firstError ??= error;
    });
  }
  if (firstError) throw firstError;
}

/**
 * Whether the folder `folder` (relative to the data folder, with "/" between names) holds anything. A package store's
 * own records folder doesn't count: a package that copied an empty folder into its store's root holds nothing yet.
 */
export function dataFolderHasFiles(dataDir: string, folder: string): boolean {
  const path = join(dataDir, ...folder.split("/"));
  return existsSync(path) && readdirSync(path).some((name) => name.toLowerCase() !== ENGINE_FOLDER);
}

/** Whether a normalized profile asset path already exists in the data folder. */
export function profileAssetExists(dataDir: string, path: string): boolean {
  return existsSync(join(dataDir, path));
}

/**
 * Full backup written just before Import Profile overwrites rows, so the import can be undone from
 * Settings. Returns its file name. The previous copy stays until this import's record replaces its own.
 */
export async function writePreImportBackup(db: DB): Promise<string> {
  const backupsRoot = getBackupsRoot();
  const copy = `marinara-before-import-${new Date().toISOString().replace(/[:.]/gu, "-")}-${randomBytes(4).toString("hex")}.zip`;
  const finalPath = join(backupsRoot, copy);
  const pendingPath = `${finalPath}.pending`;
  const workingDir = await mkdtemp(join(tmpdir(), "marinara-pre-import-backup-"));
  try {
    await mkdir(backupsRoot, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    await hardenPrivateBackupTree(backupsRoot);
    // Callers hold the backup lock, so a half-written copy found now was left by a stop mid-write.
    for (const name of await readdir(backupsRoot)) {
      if (name.endsWith(".pending") && PRE_IMPORT_BACKUP_PATTERN.test(name.replace(/\.pending$/u, ""))) {
        await rm(join(backupsRoot, name), { force: true });
      }
    }
    await writeFullBackupArchive(db, pendingPath, PRE_IMPORT_BACKUP_ROOT, workingDir, (archiveBytes) =>
      assertBackupFits(backupsRoot, archiveBytes, "a safety copy"),
    );
    await rename(pendingPath, finalPath);
    return copy;
  } finally {
    await rm(pendingPath, { force: true }).catch(() => {});
    await rm(workingDir, { recursive: true, force: true }).catch(() => {});
  }
}
