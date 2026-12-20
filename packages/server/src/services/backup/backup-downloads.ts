// Create Backup and Download Backup (#10605): the backup's name, writing it, and the prepared downloads Safari polls
// for. routes/backup.routes.ts checks access and answers the requests.
import { bytesToBase64Url } from "@marinara-engine/shared";
import { flushDB, type DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { getBackupErrorMessage } from "../../platform/backup/backups-folder.js";
import {
  archiveFileSize,
  createBackupFolder,
  createTemporaryArchivePath,
  removeTemporaryFolder,
} from "../../platform/backup/backup-route-files.js";
import { writeFullBackupArchive } from "../../platform/backup/profile-archive.js";

/** `marinara-backup-<date>_<time>`, the name a new backup folder or download gets. */
function newBackupName() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
  return `marinara-backup-${timestamp}`;
}

/** Create Backup: writes a full backup folder into the backups folder and returns its name. */
export async function createBackup(db: DB): Promise<string> {
  await flushDB();
  const backupName = newBackupName();
  await createBackupFolder(db, backupName);
  return backupName;
}

/** A full backup ZIP in a temporary folder, which the caller removes once the download is sent. */
export async function writeBackupDownload(db: DB) {
  const backupName = newBackupName();
  const { dir: tempDir, path: archivePath } = await createTemporaryArchivePath(
    "marinara-backup-download-",
    `${backupName}.zip`,
  );
  try {
    const { omittedEntries } = await writeFullBackupArchive(db, archivePath, backupName, tempDir);
    const size = await archiveFileSize(archivePath);
    return { backupName, tempDir, archivePath, size, omittedCount: omittedEntries.length };
  } catch (err) {
    await removeTemporaryFolder(tempDir).catch(() => {});
    throw err;
  }
}

export type BackupDownloadJob = {
  status: "preparing" | "ready" | "failed";
  backupName: string;
  tempDir: string;
  archivePath: string;
  createdAt: number;
  completedAt?: number;
  stallWarningIssued?: boolean;
  workPromise?: Promise<void>;
  size?: number;
  omittedCount?: number;
  error?: string;
  downloadToken: string;
};

/**
 * Backup downloads prepared in the background, one at a time, so Safari can poll short status requests instead of
 * waiting on one request that may be cut off. A finished job is removed an hour after it ends.
 */
export function createBackupDownloadJobs(db: DB) {
  const backupDownloadJobs = new Map<string, BackupDownloadJob>();
  let activeBackupDownloadJobId: string | null = null;
  const removeBackupDownloadJob = async (jobId: string) => {
    const job = backupDownloadJobs.get(jobId);
    if (job?.status === "preparing") return;
    backupDownloadJobs.delete(jobId);
    if (job) await removeTemporaryFolder(job.tempDir).catch(() => {});
  };
  const backupDownloadCleanupTimer = setInterval(
    () => {
      const cutoff = Date.now() - 60 * 60 * 1_000;
      for (const [jobId, job] of backupDownloadJobs) {
        if (job.status === "preparing") {
          if (job.createdAt < cutoff && !job.stallWarningIssued) {
            job.stallWarningIssued = true;
            logger.warn("[backup] Asynchronous backup download job %s is still preparing after one hour", jobId);
          }
          continue;
        }
        if ((job.completedAt ?? job.createdAt) < cutoff) void removeBackupDownloadJob(jobId);
      }
    },
    5 * 60 * 1_000,
  );
  backupDownloadCleanupTimer.unref();

  return {
    get: (jobId: string) => backupDownloadJobs.get(jobId),

    /**
     * Starts preparing a download, or returns the one being prepared. Null when one is being prepared but its job is
     * already gone.
     */
    async start(): Promise<{ jobId: string; status: BackupDownloadJob["status"] } | null> {
      if (activeBackupDownloadJobId) {
        const activeJob = backupDownloadJobs.get(activeBackupDownloadJobId);
        return activeJob ? { jobId: activeBackupDownloadJobId, status: activeJob.status } : null;
      }
      const jobId = crypto.randomUUID();
      activeBackupDownloadJobId = jobId;
      const backupName = newBackupName();
      let tempDir: string;
      let archivePath: string;
      try {
        ({ dir: tempDir, path: archivePath } = await createTemporaryArchivePath(
          "marinara-backup-download-",
          `${backupName}.zip`,
        ));
      } catch (error) {
        activeBackupDownloadJobId = null;
        throw error;
      }
      const job: BackupDownloadJob = {
        status: "preparing",
        backupName,
        tempDir,
        archivePath,
        createdAt: Date.now(),
        downloadToken: bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32))),
      };
      backupDownloadJobs.set(jobId, job);

      job.workPromise = (async () => {
        try {
          const { omittedEntries } = await writeFullBackupArchive(db, archivePath, backupName, tempDir);
          const archiveSize = await archiveFileSize(archivePath);
          job.status = "ready";
          job.completedAt = Date.now();
          job.size = archiveSize;
          job.omittedCount = omittedEntries.length;
        } catch (error) {
          job.status = "failed";
          job.completedAt = Date.now();
          job.error = getBackupErrorMessage(error, "Backup download failed");
          logger.error(error, "[backup] Asynchronous backup download failed");
        } finally {
          if (activeBackupDownloadJobId === jobId) activeBackupDownloadJobId = null;
        }
      })();
      void job.workPromise;
      return { jobId, status: job.status };
    },

    /** Hands a ready job's archive to its download: the job leaves the list, and the reply removes its folder. */
    release(jobId: string) {
      backupDownloadJobs.delete(jobId);
    },

    /** Waits for the downloads being prepared, then removes every job's folder. */
    async close() {
      clearInterval(backupDownloadCleanupTimer);
      await Promise.allSettled(
        [...backupDownloadJobs.values()].flatMap((job) => (job.workPromise ? [job.workPromise] : [])),
      );
      await Promise.all([...backupDownloadJobs.keys()].map(removeBackupDownloadJob));
    },
  };
}
