// Create Backup, and the downloads the server prepares before a browser fetches them (#10605): a full backup and a
// profile export (profile-export.ts). A page asks for one, polls its state and opens the finished file by a link that
// works once, so neither it nor the server holds the file (#11684). routes/backup.routes.ts checks access and answers
// the requests.
import { bytesToBase64Url } from "@marinara-engine/shared";
import { flushDB, type DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { getBackupErrorMessage } from "../../platform/backup/backups-folder.js";
import {
  archiveFileSize,
  BACKUP_DOWNLOAD_PREFIX,
  createBackupFolder,
  createTemporaryArchivePath,
  removeTemporaryFolder,
} from "../../platform/backup/backup-route-files.js";
import { writeFullBackupArchive } from "../../platform/backup/profile-archive.js";
import { ProfileExportRefusedError } from "./profile-archive-rules.js";

/** `marinara-backup-<date>_<time>`, the name a new backup folder or download gets. */
function newBackupName() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").replace("T", "_").slice(0, 19);
  return `marinara-backup-${timestamp}`;
}

/** Create Backup: writes a full backup folder into the backups folder and returns its name. */
export async function createBackup(db: DB): Promise<string> {
  await flushDB();
  return createBackupFolder(db, newBackupName());
}

/** A file to prepare: how it is written, and what its download is called. */
export type DownloadContent = {
  /** One download of a kind is prepared at a time. */
  kind: "backup" | "profile";
  /** Two requests for one kind and format share the download being prepared; another format has to wait. */
  format?: string;
  /** What the privileged-access check and the log call it. */
  feature: string;
  /** Of its temporary folder. removeLeftoverDownloads knows each. */
  folderPrefix: string;
  filename: string;
  contentType: string;
  /** Writes the file to `filePath`; `folder` is the temporary folder it is in. */
  write: (filePath: string, folder: string) => Promise<{ omittedCount?: number } | void>;
};

/** Download Backup's file. */
export function backupDownload(db: DB): DownloadContent {
  const backupName = newBackupName();
  return {
    kind: "backup",
    feature: "Backup download",
    folderPrefix: BACKUP_DOWNLOAD_PREFIX,
    filename: `${backupName}.zip`,
    contentType: "application/zip",
    write: async (filePath, folder) => {
      const { omittedEntries } = await writeFullBackupArchive(db, filePath, backupName, folder);
      return { omittedCount: omittedEntries.length };
    },
  };
}

export type PreparedDownload = {
  content: DownloadContent;
  tempDir: string;
  archivePath: string;
  size: number;
  omittedCount?: number;
};

/** Writes a download at once, into a temporary folder that the caller removes when it is sent. */
export async function writeDownload(content: DownloadContent): Promise<PreparedDownload> {
  const { dir: tempDir, path: archivePath } = await createTemporaryArchivePath(content.folderPrefix, content.filename);
  try {
    const written = await content.write(archivePath, tempDir);
    return { content, tempDir, archivePath, size: await archiveFileSize(archivePath), ...written };
  } catch (err) {
    await removeTemporaryFolder(tempDir).catch(() => {});
    throw err;
  }
}

export type DownloadJob = Omit<PreparedDownload, "size"> & {
  status: "preparing" | "ready" | "failed";
  createdAt: number;
  completedAt?: number;
  stallWarningIssued?: boolean;
  workPromise?: Promise<void>;
  size?: number;
  /** Of a failed job: the message, and with a refusal what else the page gets (its code, for one). */
  failure?: { error: string } & Record<string, unknown>;
  downloadToken: string;
};

/**
 * Downloads prepared in the background, one of a kind at a time, so Safari can poll short status requests instead of
 * waiting on one request that may be cut off. A finished job is removed an hour after it ends.
 */
export function createDownloadJobs() {
  type Started = { jobId: string; status: DownloadJob["status"] };
  const jobs = new Map<string, DownloadJob>();
  /** The download being prepared, by its kind, from the request that started it on. */
  const active = new Map<DownloadContent["kind"], { format?: string; started: Promise<Started> }>();
  /** The files handed over in the last hour. Another page that waits for one hears that instead of an error. */
  const handedOver = new Map<string, { filename: string; at: number }>();
  let closed = false;
  const removeJob = async (jobId: string) => {
    const job = jobs.get(jobId);
    if (job?.status === "preparing") return;
    jobs.delete(jobId);
    if (job) await removeTemporaryFolder(job.tempDir).catch(() => {});
  };
  const cleanupTimer = setInterval(
    () => {
      const cutoff = Date.now() - 60 * 60 * 1_000;
      for (const [jobId, job] of jobs) {
        if (job.status === "preparing") {
          if (job.createdAt < cutoff && !job.stallWarningIssued) {
            job.stallWarningIssued = true;
            logger.warn("[backup] %s job %s is still preparing after one hour", job.content.feature, jobId);
          }
          continue;
        }
        if ((job.completedAt ?? job.createdAt) < cutoff) void removeJob(jobId);
      }
      for (const [jobId, { at }] of handedOver) if (at < cutoff) handedOver.delete(jobId);
    },
    5 * 60 * 1_000,
  );
  cleanupTimer.unref();

  const begin = async (content: DownloadContent): Promise<Started> => {
    const { kind } = content;
    const jobId = crypto.randomUUID();
    let tempDir: string;
    let archivePath: string;
    try {
      ({ dir: tempDir, path: archivePath } = await createTemporaryArchivePath(content.folderPrefix, content.filename));
    } catch (error) {
      active.delete(kind);
      throw error;
    }
    const job: DownloadJob = {
      status: "preparing",
      content,
      tempDir,
      archivePath,
      createdAt: Date.now(),
      downloadToken: bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32))),
    };
    jobs.set(jobId, job);

    job.workPromise = (async () => {
      try {
        const written = await content.write(archivePath, tempDir);
        job.size = await archiveFileSize(archivePath);
        job.omittedCount = written?.omittedCount;
        job.status = "ready";
      } catch (error) {
        if (error instanceof ProfileExportRefusedError) {
          job.failure = { ...error.reply, error: error.message };
        } else {
          job.failure = { error: getBackupErrorMessage(error, `${content.feature} failed`) };
          // After close() it fails because its folder is gone.
          if (!closed) logger.error(error, "[backup] %s failed", content.feature);
        }
        // Nobody can fetch what was written so far, and a full disk may be why it failed.
        await removeTemporaryFolder(tempDir).catch(() => {});
        job.status = "failed";
      } finally {
        job.completedAt = Date.now();
        active.delete(kind);
      }
    })();
    return { jobId, status: job.status };
  };

  return {
    get: (jobId: string) => jobs.get(jobId),
    handedOver: (jobId: string) => handedOver.get(jobId),

    /** Starts preparing a download, or joins the one of its kind being prepared. Null when that one has another format. */
    async start(content: DownloadContent): Promise<Started | null> {
      const current = active.get(content.kind);
      if (current) return current.format === content.format ? current.started : null;
      const started = begin(content);
      active.set(content.kind, { format: content.format, started });
      return started;
    },

    /** Hands a ready job's file to its download: the job leaves the list, and the reply removes its folder. */
    release(jobId: string) {
      const job = jobs.get(jobId);
      if (job) handedOver.set(jobId, { filename: job.content.filename, at: Date.now() });
      jobs.delete(jobId);
    },

    /**
     * Removes every job's folder, also of one that is still being written: nobody can fetch it now, and a large one
     * takes longer than the server has to stop (#11731). Without its folder the writer fails at its next file there, and
     * otherwise it ends with the process.
     */
    async close() {
      closed = true;
      clearInterval(cleanupTimer);
      await Promise.all([...jobs.values()].map((job) => removeTemporaryFolder(job.tempDir).catch(() => {})));
      jobs.clear();
    },
  };
}
