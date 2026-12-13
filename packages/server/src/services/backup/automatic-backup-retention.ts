import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { isAutomaticBackupFilename, normalizeAutomaticBackupRetentionCount } from "./automatic-backup-rules.js";

export {
  AUTOMATIC_BACKUP_FILENAME,
  AUTOMATIC_BACKUP_FREE_SPACE_HEADROOM_BYTES,
  AUTOMATIC_BACKUP_RETENTION_MAX,
  AUTOMATIC_BACKUP_RETENTION_MIN,
  automaticBackupArchiveFilename,
  automaticBackupFreeSpaceError,
  DEFAULT_AUTOMATIC_BACKUP_RETENTION_COUNT,
  isAutomaticBackupFilename,
  normalizeAutomaticBackupRetentionCount,
  parseAutomaticBackupRetentionCount,
} from "./automatic-backup-rules.js";

export type AutomaticBackupFile = {
  filename: string;
  path: string;
  modifiedAtMs: number;
};

export async function listAutomaticBackupFiles(backupsRoot: string): Promise<AutomaticBackupFile[]> {
  let entries;
  try {
    entries = await readdir(backupsRoot, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException | null)?.code === "ENOENT") return [];
    throw error;
  }

  const files: AutomaticBackupFile[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !isAutomaticBackupFilename(entry.name)) continue;
    const path = join(backupsRoot, entry.name);
    try {
      const fileStat = await stat(path);
      files.push({
        filename: entry.name,
        path,
        modifiedAtMs: fileStat.mtimeMs,
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException | null)?.code !== "ENOENT") throw error;
    }
  }

  return files.sort(
    (left, right) => right.modifiedAtMs - left.modifiedAtMs || right.filename.localeCompare(left.filename),
  );
}

export async function automaticBackupExists(backupsRoot: string): Promise<boolean> {
  return (await listAutomaticBackupFiles(backupsRoot)).length > 0;
}

export async function pruneAutomaticBackupFiles(backupsRoot: string, retentionCount: number): Promise<string[]> {
  const keep = normalizeAutomaticBackupRetentionCount(retentionCount);
  const files = await listAutomaticBackupFiles(backupsRoot);
  const removed: string[] = [];
  for (const file of files.slice(keep)) {
    await rm(file.path, { force: true });
    removed.push(file.filename);
  }
  return removed;
}
