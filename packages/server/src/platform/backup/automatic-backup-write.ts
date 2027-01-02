// The automatic backup's archive on disk: written beside the backups folder's other archives, the previous one rotated
// to a dated name, and the oldest pruned. services/backup/automatic-backups.ts decides when one is due.
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DB } from "../../db/connection.js";
import { flushDirectory, flushFile } from "../durable-file.js";
import { writeFullBackupArchive } from "./profile-archive.js";
import { assertBackupFits, getBackupsRoot, hardenPrivateBackupTree, PRIVATE_DIRECTORY_MODE } from "./backups-folder.js";
import {
  AUTOMATIC_BACKUP_FILENAME,
  automaticBackupArchiveFilename,
  pruneAutomaticBackupFiles,
} from "./automatic-backup-retention.js";

export async function writeAutomaticBackup(db: DB, retentionCount: number) {
  const backupsRoot = getBackupsRoot();
  const workingDir = await mkdtemp(join(tmpdir(), "marinara-automatic-backup-"));
  const pendingPath = join(backupsRoot, `${AUTOMATIC_BACKUP_FILENAME}.pending`);
  const finalPath = join(backupsRoot, AUTOMATIC_BACKUP_FILENAME);
  const legacyPreviousPath = join(backupsRoot, `${AUTOMATIC_BACKUP_FILENAME}.previous`);
  let archivedPreviousPath: string | null = null;
  try {
    await mkdir(backupsRoot, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    await hardenPrivateBackupTree(backupsRoot);
    await rm(pendingPath, { force: true });
    if (!existsSync(finalPath) && existsSync(legacyPreviousPath)) {
      await rename(legacyPreviousPath, finalPath);
    } else {
      await rm(legacyPreviousPath, { force: true });
    }
    const { omittedEntries } = await writeFullBackupArchive(
      db,
      pendingPath,
      "marinara-automatic-backup",
      workingDir,
      // A run that cannot fit would fail with ENOSPC and be retried in full every hour; refuse it up front (#6087).
      (archiveBytes) => assertBackupFits(backupsRoot, archiveBytes, "the automatic backup"),
    );
    // On disk for good before it takes the place of a backup that is.
    await flushFile(pendingPath, true);
    const hadPreviousBackup = existsSync(finalPath);
    try {
      if (hadPreviousBackup) {
        const previousStat = await stat(finalPath);
        archivedPreviousPath = join(
          backupsRoot,
          automaticBackupArchiveFilename(previousStat.mtime, crypto.randomUUID().slice(0, 8)),
        );
        await rename(finalPath, archivedPreviousPath);
      }
      await rename(pendingPath, finalPath);
      // Its name too, before older backups are deleted.
      await flushDirectory(backupsRoot, true);
    } catch (error) {
      // Also over the new backup when only that flush failed: every retry would leave one more otherwise.
      if (archivedPreviousPath && existsSync(archivedPreviousPath)) {
        await rename(archivedPreviousPath, finalPath).catch(() => {});
      }
      throw error;
    }
    return {
      removedBackups: await pruneAutomaticBackupFiles(backupsRoot, retentionCount),
      omittedEntries,
    };
  } finally {
    await rm(pendingPath, { force: true }).catch(() => {});
    await rm(workingDir, { recursive: true, force: true }).catch(() => {});
  }
}
