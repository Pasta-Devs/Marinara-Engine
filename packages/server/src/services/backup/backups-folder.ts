// The backups folder: where every backup and safety copy lives, the private permissions it gets, the free-space check
// before an archive is written, and the message a failed backup reports. The archive writers are in profile-archive.ts.
import { existsSync } from "node:fs";
import { chmod, readdir, statfs } from "node:fs/promises";
import { join } from "node:path";
import { dataPath } from "../../platform/data-layout.js";
import { logger } from "../../lib/logger.js";
import { getDataDir } from "../../utils/data-dir.js";
import { automaticBackupFreeSpaceError } from "./automatic-backup-retention.js";
import { PRIVATE_FILE_MODE } from "./stored-zip.js";

export const PRIVATE_DIRECTORY_MODE = 0o700;

export async function hardenPrivateBackupTree(rootPath: string): Promise<void> {
  if (process.platform === "win32" || !existsSync(rootPath)) return;
  try {
    await chmod(rootPath, PRIVATE_DIRECTORY_MODE);
    const entries = await readdir(rootPath, { withFileTypes: true });
    for (const entry of entries) {
      const path = join(rootPath, entry.name);
      if (entry.isDirectory()) await hardenPrivateBackupTree(path);
      else if (entry.isFile()) await chmod(path, PRIVATE_FILE_MODE);
    }
  } catch (err) {
    logger.warn(err, "[backup] Could not apply private permissions to %s", rootPath);
  }
}

/** Resolve the directory shared by automatic archives and user-created backup folders. */
export function getBackupsRoot(): string {
  return dataPath(getDataDir(), "backups");
}

/** Throw the Settings-panel message when the backups disk cannot hold an archive of this size. */
export async function assertBackupFits(backupsRoot: string, archiveBytes: number, backupLabel: string) {
  const freeBytes = await statfs(backupsRoot)
    .then((fsStat) => Number(fsStat.bavail) * Number(fsStat.bsize))
    .catch((error) => {
      const logError = error instanceof Error ? error : new Error(String(error));
      logger.warn(logError, "[backup] Could not read free disk space; writing %s unchecked", backupLabel);
      return null;
    });
  const error = freeBytes === null ? null : automaticBackupFreeSpaceError(freeBytes, archiveBytes, backupLabel);
  if (error) throw new Error(error);
}

export function getBackupErrorMessage(err: unknown, fallback: string) {
  if (err instanceof Error && err.message.trim()) return err.message;
  if (typeof err === "string" && err.trim()) return err;
  return fallback;
}
