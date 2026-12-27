import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { readImportTagOptions, type ExportEnvelope, type ImportTagOptions } from "@marinara-engine/shared";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { BACKUP_RATE_LIMIT } from "../middleware/rate-limit.js";
import { startSseKeepalive } from "./generate/sse.js";
import { safeCompareString } from "../utils/security.js";
import { getProfileImportJsonLimitSetting } from "../config/runtime-config.js";
import { logger } from "../lib/logger.js";
import { getDataDir } from "../utils/data-dir.js";
import { acquirePackageMigrationLock } from "../platform/package-file-store.js";
import { ProfileImportRequestError } from "../services/import/profile-import-errors.js";
import {
  parseProfileImportSelection,
  ProfileImportSelectionError,
  type ProfileImportSelection,
} from "../services/backup/profile-import-selection.js";
import { parseAutomaticBackupRetentionCount } from "../platform/backup/automatic-backup-retention.js";
import {
  createAutomaticBackupService,
  withAutomaticBackupLifecycleLock,
} from "../services/backup/automatic-backups.js";
import { getBackupErrorMessage, getBackupsRoot, hardenPrivateBackupTree } from "../platform/backup/backups-folder.js";
import {
  createTemporaryArchivePath,
  limitUploadBody,
  listBackupFolders,
  openArchiveFile,
  removeBackupFolder,
  removeLeftoverDownloads,
  removeTemporaryFolder,
  removeUnfinishedBackupFolders,
  writeArchiveStream,
} from "../platform/backup/backup-route-files.js";
import {
  profileExportDownload,
  profileJsonExport,
  type ProfileExportFormat,
} from "../services/backup/profile-export.js";
import {
  clearStoppedImports,
  deleteSafetyCopy,
  isProfileImportRunning,
  readUndoRecord,
  startProfileImport,
} from "../services/backup/safety-copies.js";
import { listPreImportBackups, preImportBackupSavedAt } from "../platform/backup/safety-copy-files.js";
import { notFound } from "../utils/not-found.js";
import {
  PROFILE_IMPORT_BODY_LIMIT_BYTES,
  ProfileExportRefusedError,
  type ProfileImportInput,
} from "../services/backup/profile-archive-rules.js";
import { readProfileImportArchive } from "../platform/backup/profile-archive.js";
import {
  backupDownload,
  createBackup,
  createDownloadJobs,
  writeDownload,
  type PreparedDownload,
} from "../services/backup/backup-downloads.js";
import {
  createProfileImportPreviews,
  importProfile,
  planProfileImport,
  readUndoImportInput,
  type ProfileImportProgress,
} from "../services/backup/profile-import.js";
import { PROFILE_IMPORT_TAGS_HEADER } from "../services/backup/profile-rows.js";
import { type ProfileImportAdditions } from "../services/backup/safety-copies.js";

// Moved to services/backup; kept here for the callers that import them from this file.
export {
  quarantineProfileApiConnectionRow,
  PROFILE_IMPORT_TAGS_HEADER,
  tagProfileImportRow,
  quarantineProfileConnectionAccountRow,
  sanitizeProfileTableRows,
} from "../services/backup/profile-rows.js";
export { buildBackupRestoreNotes } from "../services/backup/profile-archive-rules.js";
export {
  collectBackupDirectorySourcesForRegression,
  inspectStoredBackupArchiveForRegression,
  isPermittedLargeStoredBackupEntry,
  readStoredBackupAssetForRegression,
  readStoredBackupImportForRegression,
  writeStoredBackupArchiveForRegression,
} from "../platform/backup/profile-archive.js";

const PROFILE_IMPORT_RUNNING_CODE = "PROFILE_IMPORT_RUNNING";
const SAFETY_COPY_CHANGED_CODE = "SAFETY_COPY_CHANGED";

export function buildPreparedBackupDownloadUrl(jobId: string, token: string): string {
  return `/api/backup/download/file/${encodeURIComponent(jobId)}?token=${encodeURIComponent(token)}`;
}

export function isPreparedBackupDownloadTokenValid(expected: string, provided: unknown): boolean {
  return typeof provided === "string" && provided.length > 0 && safeCompareString(provided, expected);
}

/** Any other format than these two is the native one, which older callers don't name. */
function profileExportFormat(format: unknown): ProfileExportFormat {
  return format === "compatible" || format === "zip" ? format : "native";
}

function sendProfileImportRequestError(reply: FastifyReply, err: ProfileImportRequestError) {
  const message = err.message || "Profile import file could not be read.";
  return reply.status(400).send({ error: "Invalid profile export", message });
}

// Undo Last Import and Delete Safety Copy act on what the person confirmed, now or not at all. Both replies carry the
// sentence in `error` too: a tab from before these codes shows that field for a refused delete.
function sendProfileImportRunning(reply: FastifyReply) {
  const message = "An import or undo is still running. Wait until it finishes, then try again.";
  return reply.status(409).send({ error: message, message, code: PROFILE_IMPORT_RUNNING_CODE });
}

/** The newest safety copy is not the one the person confirmed or not as they saw it, or an older tab didn't name one. */
function sendSafetyCopyChanged(reply: FastifyReply, named: boolean) {
  const message = named
    ? "The safety copy changed after this page showed it. Check what the page says about it now, then choose again."
    : "This page is from an older version of Marinara Engine. Reload it, then choose again.";
  return reply.status(409).send({ error: message, message, code: SAFETY_COPY_CHANGED_CODE });
}

function cleanupTempDirAfterReply(reply: FastifyReply, dirPath: string) {
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    void removeTemporaryFolder(dirPath).catch((err) => {
      logger.warn(err, "[backup] Failed to remove the temporary folder of a download");
    });
  };
  reply.raw.once("finish", cleanup);
  reply.raw.once("close", cleanup);
}

/** Streams a written download and removes its folder afterwards. */
async function sendDownload(reply: FastifyReply, download: PreparedDownload) {
  const { content, tempDir, archivePath, size, omittedCount } = download;
  // The page can leave while its file is written. No event then ends the reply once more to remove the folder.
  if (reply.raw.destroyed) {
    await removeTemporaryFolder(tempDir);
    return reply.hijack();
  }
  try {
    cleanupTempDirAfterReply(reply, tempDir);
    if (omittedCount !== undefined) reply.header("X-Marinara-Backup-Omitted-Count", omittedCount.toString());
    return reply
      .header("Content-Type", content.contentType)
      .header("Content-Disposition", `attachment; filename="${content.filename}"`)
      .header("Content-Length", size.toString())
      .send(openArchiveFile(archivePath));
  } catch (err) {
    await removeTemporaryFolder(tempDir).catch(() => {});
    throw err;
  }
}

async function readProfileImportRequest(req: FastifyRequest): Promise<ProfileImportInput> {
  const contentType = String(req.headers["content-type"] ?? "").toLowerCase();
  if (!contentType.includes("multipart/form-data")) {
    const envelope = req.body as ExportEnvelope;
    return { envelope };
  }

  const { dir: uploadDir, path: archivePath } = await createTemporaryArchivePath(
    "marinara-profile-import-",
    "profile.zip",
  );
  try {
    // Full backups can exceed the profile export limit; stream them to disk before validating their contents.
    let receivedFile = false;
    for await (const part of req.parts({
      limits: { fields: 0, parts: 1, files: 1, fileSize: Number.MAX_SAFE_INTEGER },
    })) {
      if (part.type !== "file") throw new ProfileImportRequestError("No profile archive uploaded.");
      if (receivedFile) throw new ProfileImportRequestError("Only one profile archive is allowed.");
      receivedFile = true;
      const fileStream = part.file as typeof part.file & { truncated?: boolean };
      await writeArchiveStream(fileStream, archivePath);
      if (fileStream.truncated) throw new ProfileImportRequestError("Profile archive upload was truncated.");
    }
    if (!receivedFile) throw new ProfileImportRequestError("No profile archive uploaded.");
    return {
      ...(await readProfileImportArchive(archivePath)),
      cleanup: () => removeTemporaryFolder(uploadDir),
    };
  } catch (err) {
    await removeTemporaryFolder(uploadDir).catch(() => {});
    if ((err as { code?: string }).code === "FST_REQ_FILE_TOO_LARGE") {
      throw new ProfileImportRequestError("Profile archive upload was truncated.");
    }
    if (err instanceof ProfileImportRequestError) throw err;
    throw new ProfileImportRequestError(getBackupErrorMessage(err, "Profile archive could not be read."));
  }
}

function sendBackupRouteError(reply: FastifyReply, err: unknown, operation: string) {
  const message = getBackupErrorMessage(err, `${operation} failed. Check the server logs for details.`);
  const logError = err instanceof Error ? err : new Error(message);
  logger.error(logError, "[backup] %s failed", operation);
  const statusCode =
    err && typeof err === "object" && "statusCode" in err && typeof err.statusCode === "number" ? err.statusCode : 500;
  return reply.status(statusCode).send({
    error: `${operation} failed`,
    message,
  });
}

export async function backupRoutes(app: FastifyInstance) {
  await hardenPrivateBackupTree(getBackupsRoot());
  // The routes answer only after this, so no import or backup is running yet.
  await clearStoppedImports(app.db);
  await removeUnfinishedBackupFolders();
  await removeLeftoverDownloads();
  const downloads = createDownloadJobs();
  app.addHook("onClose", async () => downloads.close());

  const profileImportPreviews = createProfileImportPreviews();
  app.addHook("onClose", async () => profileImportPreviews.close());

  const automaticBackups = createAutomaticBackupService(app.db);
  app.addHook("onClose", async () => automaticBackups.stop());

  app.get("/automatic", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Automatic backup settings" })) return;
    return automaticBackups.status(await automaticBackups.loadSettings());
  });

  app.put<{
    Body: { enabled?: unknown; frequency?: unknown; retentionCount?: unknown };
  }>("/automatic", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Automatic backup settings" })) return;
    const parsedRetentionCount =
      req.body?.retentionCount === undefined ? undefined : parseAutomaticBackupRetentionCount(req.body.retentionCount);
    if (
      typeof req.body?.enabled !== "boolean" ||
      !["daily", "weekly", "monthly"].includes(String(req.body?.frequency)) ||
      parsedRetentionCount === null
    ) {
      return reply.status(400).send({ error: "Invalid automatic backup settings" });
    }
    return automaticBackups.updateSettings({
      enabled: req.body.enabled,
      frequency: req.body.frequency,
      retentionCount: parsedRetentionCount,
    });
  });

  automaticBackups.start();

  // Create a full backup folder
  app.post("/", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Backup creation" })) return;
    try {
      const backupName = await createBackup(app.db);

      return reply.send({
        success: true,
        backupName,
      });
    } catch (err) {
      return sendBackupRouteError(reply, err, "Backup creation");
    }
  });

  // Download a full backup as a single zip — client-side saves to a
  // user-chosen location via the browser's Save dialog / File System Access
  // API. Preferred on Android where the on-disk data folder isn't reachable.
  app.post("/download", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Backup download" })) return;
    try {
      return sendDownload(reply, await writeDownload(backupDownload(app.db)));
    } catch (err) {
      return sendBackupRouteError(reply, err, "Backup download");
    }
  });

  // Safari can terminate a request that receives no response bytes while a
  // large archive is being assembled. Start that work asynchronously and let
  // the client poll short status requests before opening the finished stream.
  app.post("/download/start", { config: { rateLimit: BACKUP_RATE_LIMIT } }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Backup download" })) return;
    const started = await downloads.start(backupDownload(app.db));
    if (!started) return reply.status(409).send({ error: "A backup download is already being prepared" });
    return reply.status(202).send(started);
  });

  // The same for Export Profile, whose page reads the status and the file from the two routes below as well.
  app.post<{ Querystring: { format?: string } }>(
    "/export-profile/start",
    { config: { rateLimit: BACKUP_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Profile export" })) return;
      const started = await downloads.start(profileExportDownload(app.db, profileExportFormat(req.query.format)));
      if (!started) {
        return reply.status(409).send({
          error: "Another profile export is still being prepared. Try again when it is done.",
        });
      }
      return reply.status(202).send(started);
    },
  );

  app.get<{ Params: { jobId: string } }>(
    "/download/status/:jobId",
    { config: { rateLimit: BACKUP_RATE_LIMIT } },
    async (req, reply) => {
      const job = downloads.get(req.params.jobId);
      const feature = job?.content.feature ?? "Backup download";
      if (!requirePrivilegedAccess(req, reply, { feature })) return;
      if (!job) {
        const handedOver = downloads.handedOver(req.params.jobId);
        if (!handedOver) return notFound(reply, "Download not found or expired");
        return reply.send({ status: "handed-over", filename: handedOver.filename });
      }
      return reply.send({
        status: job.status,
        filename: job.content.filename,
        ...(job.status === "ready"
          ? {
              size: job.size,
              omittedCount: job.omittedCount ?? 0,
              downloadUrl: buildPreparedBackupDownloadUrl(req.params.jobId, job.downloadToken),
            }
          : {}),
        ...(job.status === "failed" ? job.failure : {}),
      });
    },
  );

  app.get<{ Params: { jobId: string }; Querystring: { token?: string } }>(
    "/download/file/:jobId",
    { exposeHeadRoute: false, config: { rateLimit: BACKUP_RATE_LIMIT } },
    async (req, reply) => {
      const jobId = req.params.jobId;
      const job = downloads.get(jobId);
      // Two pages can wait for one file. The page that opens the link second stays as it is: on a 204 a browser leaves
      // nowhere, where an error would take the place of the app. A browser names a page load in Sec-Fetch-Mode only over
      // HTTPS or on this computer, and the iPhone app leaves that header out, but every page load asks for HTML.
      const pageLoad = req.headers["sec-fetch-mode"] === "navigate" || req.headers.accept?.includes("text/html");
      if (!job && pageLoad) return reply.status(204).send();
      const feature = job?.content.feature ?? "Backup download";
      const oneTimeCapabilityAuthorized = job
        ? isPreparedBackupDownloadTokenValid(job.downloadToken, req.query.token)
        : false;
      if (!requirePrivilegedAccess(req, reply, { feature, oneTimeCapabilityAuthorized })) return;
      if (!job) return notFound(reply, "Download not found or expired");
      if (job.status === "failed") return reply.status(500).send(job.failure);
      if (job.status !== "ready" || job.size === undefined) {
        return reply.status(409).send({ error: "This download is still being prepared" });
      }
      downloads.release(jobId);
      return sendDownload(reply, { ...job, size: job.size });
    },
  );

  app.get("/", { config: { rateLimit: BACKUP_RATE_LIMIT } }, async () => listBackupFolders());

  app.delete<{ Params: { name: string } }>("/:name", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Backup deletion" })) return;
    const { name } = req.params;
    // Sanitize: only allow backup folder names
    if (!/^marinara-backup-[\w-]+$/.test(name)) {
      return reply.status(400).send({ error: "Invalid backup name" });
    }
    if (!(await removeBackupFolder(name))) {
      return notFound(reply, "Backup not found");
    }

    return { success: true };
  });

  // Profile Export
  // Native keeps the original profile JSON shape; ZIP is offered when JSON gets too large. The page asks for a prepared
  // download instead (/export-profile/start); this one request with the whole file as its answer is for other callers.
  app.get<{ Querystring: { format?: string } }>("/export-profile", async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Profile export" })) return;

    try {
      const format = profileExportFormat(req.query.format);
      if (format !== "native") return sendDownload(reply, await writeDownload(profileExportDownload(app.db, format)));
      const { body, bytes } = await profileJsonExport(app.db);
      return reply
        .header("Content-Type", "application/json; charset=utf-8")
        .header("Content-Disposition", `attachment; filename="marinara-profile.json"`)
        .header("Content-Length", bytes.toString())
        .send(body);
    } catch (err) {
      if (err instanceof ProfileExportRefusedError) return reply.status(413).send(err.reply);
      return sendBackupRouteError(reply, err, "Profile export");
    }
  });

  // Profile Import
  // Accepts a profile JSON envelope or profile ZIP archive and creates all entities.
  app.delete<{ Params: { token: string } }>(
    "/import-profile-preview/:token",
    { config: { rateLimit: BACKUP_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Profile import" })) return;
      await profileImportPreviews.discard(req.params.token);
      return { success: true };
    },
  );

  /** `undo` imports the safety copy the last import saved, instead of an uploaded file, and saves no new copy. */
  const handleProfileImport = async (req: FastifyRequest, reply: FastifyReply, undo: boolean) => {
    if (!requirePrivilegedAccess(req, reply, { feature: undo ? "Undo profile import" : "Profile import" })) return;

    const wantsProgressStream = String(req.headers.accept ?? "").includes("text/event-stream");
    const query = req.query as { preview?: unknown; keepExisting?: unknown; copy?: unknown } | undefined;
    const previewOnly = !undo && query?.preview === "true";
    // "Keep my current versions, only add what's missing": nothing already here is written over.
    const keepExisting = !undo && query?.keepExisting === "true";
    const providedPreviewToken =
      typeof req.headers["x-profile-preview-token"] === "string" ? req.headers["x-profile-preview-token"].trim() : "";
    // Undo puts back what was there before the import: it never tags those rows as imported.
    const importTags: ImportTagOptions = undo
      ? { imported: false, source: false }
      : readImportTagOptions(req.headers[PROFILE_IMPORT_TAGS_HEADER]);
    // "Choose what to import": the kinds and items ticked on the review page. It comes with the
    // preview token, because the file itself was already sent with the preview.
    let selection: ProfileImportSelection | null = null;
    if (!undo && !previewOnly && providedPreviewToken) {
      try {
        selection = parseProfileImportSelection((req.body as { selection?: unknown } | undefined)?.selection);
      } catch (err) {
        if (err instanceof ProfileImportSelectionError) {
          // The preview stays reserved for this file; a corrected choice can still use it.
          return reply.status(400).send({ error: "Invalid import choice", message: err.message });
        }
        throw err;
      }
    }
    // An undo never waits behind an import to undo that one instead.
    if (undo && isProfileImportRunning()) return sendProfileImportRunning(reply);
    let endImport = undo ? startProfileImport() : undefined;
    let release: (() => void) | undefined;
    let importInput: ProfileImportInput | undefined;
    let retainInputForPreview = false;
    /** Undo: what the last import added (not in its safety copy), removed along with putting rows back. */
    let undoRemovals: ProfileImportAdditions | null = null;
    try {
      // Keep an Undo archive available until its reader has finished. Read uploads outside the lock.
      if (undo) release = await acquirePackageMigrationLock(getDataDir());
      const undoRecord = undo ? await readUndoRecord(app.db) : null;
      if (undo) {
        if (!undoRecord) {
          return reply.status(404).send({
            error: "No safety copy",
            message: "There is no saved copy from before an import to put back.",
          });
        }
        if (undoRecord.copy !== query?.copy) return sendSafetyCopyChanged(reply, query?.copy !== undefined);
        try {
          ({ importInput, undoRemovals } = await readUndoImportInput(undoRecord));
        } catch (err) {
          if (err instanceof ProfileImportRequestError) {
            return sendProfileImportRequestError(reply, err);
          }
          return sendBackupRouteError(reply, err, "Undo profile import");
        }
      } else if (!previewOnly && providedPreviewToken) {
        const previewInput = await profileImportPreviews.take(providedPreviewToken);
        if (!previewInput) {
          return reply.status(410).send({
            error: "Profile preview unavailable",
            message: "Profile preview is no longer available. Select the file again before importing.",
          });
        }
        importInput = previewInput;
      } else {
        // Before the upload is written: a phone that is nearly full may not have room for both copies (#11575).
        if (previewOnly) await profileImportPreviews.discard();
        try {
          importInput = await readProfileImportRequest(req);
        } catch (err) {
          if (err instanceof ProfileImportRequestError) {
            return sendProfileImportRequestError(reply, err);
          }
          const message = err instanceof Error ? err.message : "Profile import file could not be read.";
          return reply.status(400).send({ error: "Invalid profile export", message });
        }
      }

      // Plan against the same completed copies that will be present at publication or rollback.
      // Uploads and previews need no lock. Consuming a preview plans the import again.
      if (!undo && !previewOnly) {
        endImport = startProfileImport();
        release = await acquirePackageMigrationLock(getDataDir());
      }
      const envelope = importInput.envelope;
      if (!envelope || envelope.type !== "marinara_profile" || envelope.version !== 1) {
        return reply.status(400).send({ error: "Invalid profile export" });
      }

      let plan = await planProfileImport(app.db, envelope, importInput, { keepExisting, previewOnly, selection });
      const { warnings, totalItems } = plan;

      if (plan.preview) {
        const previewToken = await profileImportPreviews.keep(importInput);
        retainInputForPreview = true;
        return {
          success: true,
          preview: true,
          imported: plan.preview.imported,
          warnings,
          previewToken,
          totalItems,
          contents: plan.preview.contents,
          ...(plan.preview.fileContents ? { fileContents: plan.preview.fileContents } : {}),
          undoable: plan.preview.undoable,
          keepsExisting: plan.preview.keepsExisting,
        };
      }

      const sendEvent = (event: { type: string; data?: unknown; [key: string]: unknown }) => {
        if (wantsProgressStream && !reply.raw.destroyed) {
          reply.raw.write(`data: ${JSON.stringify(event)}\n\n`);
        }
      };
      const sendProgress = (progress: ProfileImportProgress) => {
        sendEvent({ type: "progress", data: progress });
      };

      // The safety copy and staging can each run for minutes without a progress event; without
      // a keepalive a proxy or tunnel may close the idle stream while the import carries on.
      let stopKeepalive = () => {};
      if (wantsProgressStream) {
        reply.raw.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        stopKeepalive = startSseKeepalive(reply);
        sendEvent({
          type: "started",
          data: {
            label: undo ? "Undoing the last import" : "Profile import started",
            totalItems,
          },
        });
      }

      try {
        const payload = await importProfile(app.db, plan, {
          undo,
          undoRecord,
          keepExisting,
          readAsset: importInput.readAsset,
          onProgress: wantsProgressStream ? sendProgress : undefined,
          importTags,
          undoRemovals,
        });
        if (wantsProgressStream) {
          sendEvent({ type: "done", data: payload });
          reply.raw.end();
          return;
        }
        return payload;
      } catch (err) {
        if (wantsProgressStream) {
          const message = getBackupErrorMessage(err, "Profile import failed. Check the server logs for details.");
          if (!(err instanceof ProfileImportRequestError)) {
            const logError = err instanceof Error ? err : new Error(message);
            logger.error(logError, "[backup] Profile import failed");
          }
          sendEvent({
            type: "error",
            data: {
              error: err instanceof ProfileImportRequestError ? "Invalid profile export" : "Profile import failed",
              message,
            },
          });
          reply.raw.end();
          return;
        }
        if (err instanceof ProfileImportRequestError) {
          return sendProfileImportRequestError(reply, err);
        }
        return sendBackupRouteError(reply, err, "Profile import");
      } finally {
        stopKeepalive();
      }
    } finally {
      release?.();
      endImport?.();
      if (!retainInputForPreview) await importInput?.cleanup?.();
    }
  };
  const profileImportJsonBodyLimit = async (
    req: FastifyRequest,
    _reply: FastifyReply,
    payload: NodeJS.ReadableStream,
  ) => {
    const contentType = String(req.headers["content-type"] ?? "").toLowerCase();
    if (contentType.includes("multipart/form-data")) return payload;
    const configured = getProfileImportJsonLimitSetting();
    const limitBytes = Number.isFinite(configured) && configured > 0 ? configured : PROFILE_IMPORT_BODY_LIMIT_BYTES;
    const message = "Profile import JSON exceeds the upload limit.";
    // A body whose stated length is above the limit is refused before any of it is read.
    if (Number(req.headers["content-length"]) > limitBytes) {
      throw Object.assign(new Error(message), { statusCode: 413 });
    }
    return limitUploadBody(payload, limitBytes, message);
  };
  app.post(
    "/import-profile",
    {
      bodyLimit: Number.MAX_SAFE_INTEGER,
      config: { rateLimit: BACKUP_RATE_LIMIT },
      preParsing: profileImportJsonBodyLimit,
    },
    (req, reply) => handleProfileImport(req, reply, false),
  );

  // The newest safety copy, for the Undo and Delete Safety Copy buttons, which send its name back. `unfinished` is a copy
  // whose import or undo stopped midway. One from an older version's stopped import can't be undone from, but can still
  // be deleted to free its space.
  app.get("/import-profile/undo", { config: { rateLimit: BACKUP_RATE_LIMIT } }, async (req, reply) => {
    if (!requirePrivilegedAccess(req, reply, { feature: "Undo profile import" })) return;
    // While something runs, what this says can change without the page doing anything, so the page asks again until
    // nothing does. Read before the files and again after them, for one that ends or starts in between.
    let running = isProfileImportRunning();
    const newest = (await listPreImportBackups()).at(-1);
    const savedAt = newest ? await preImportBackupSavedAt(newest) : null;
    const record = savedAt ? await readUndoRecord(app.db) : null;
    running ||= isProfileImportRunning();
    if (!savedAt) return { available: false, running };
    return {
      available: Boolean(record),
      savedAt: savedAt.toISOString(),
      copy: newest,
      unfinished: record?.unfinished === true && !running,
      running,
    };
  });
  app.post("/import-profile/undo", { config: { rateLimit: BACKUP_RATE_LIMIT } }, (req, reply) =>
    handleProfileImport(req, reply, true),
  );
  // Frees the space the safety copy takes without undoing anything; Android can't reach the folder.
  app.delete<{ Querystring: { copy?: string; unfinished?: string } }>(
    "/import-profile/undo",
    { config: { rateLimit: BACKUP_RATE_LIMIT } },
    async (req, reply) => {
      if (!requirePrivilegedAccess(req, reply, { feature: "Delete profile import safety copy" })) return;
      if (isProfileImportRunning()) return sendProfileImportRunning(reply);
      const endDelete = startProfileImport();
      try {
        // An import that starts now waits for this lock before it writes its own copy.
        const { copy, unfinished } = req.query;
        const deleted = await withAutomaticBackupLifecycleLock(() =>
          deleteSafetyCopy(app.db, { copy, unfinished: unfinished === "true" }),
        );
        return deleted ? { success: true } : sendSafetyCopyChanged(reply, copy !== undefined);
      } finally {
        endDelete();
      }
    },
  );
}
