// Automatic backups: the settings and whether one is due, the archive left in the backups folder, and the rotation of
// the previous archive. The routes above it read and save settings and start it with the backup routes.
import { getDataDir } from "../../utils/data-dir.js";
import { runAsBackgroundWork } from "../background-work.js";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rename, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { writeFullBackupArchive } from "./profile-archive.js";
import {
  assertBackupFits,
  getBackupErrorMessage,
  getBackupsRoot,
  hardenPrivateBackupTree,
  PRIVATE_DIRECTORY_MODE,
} from "./backups-folder.js";
import {
  AUTOMATIC_BACKUP_FILENAME,
  automaticBackupArchiveFilename,
  automaticBackupExists,
  normalizeAutomaticBackupRetentionCount,
  pruneAutomaticBackupFiles,
} from "./automatic-backup-retention.js";

export const AUTOMATIC_BACKUP_SETTINGS_KEY = "automatic_backup";
export const AUTOMATIC_BACKUP_CHECK_INTERVAL_MS = 60 * 60 * 1000;
const AUTOMATIC_BACKUP_OMISSION_HISTORY_LIMIT = 1_000;
const AUTOMATIC_BACKUP_OMISSION_HISTORY_BYTES = 256 * 1024;

let automaticBackupLifecycleTail = Promise.resolve();

export type AutomaticBackupFrequency = "daily" | "weekly" | "monthly";
export type AutomaticBackupSettings = {
  enabled: boolean;
  frequency: AutomaticBackupFrequency;
  retentionCount: number;
  lastBackupAt: string | null;
  lastError: string | null;
  lastOmittedEntries: string[];
};
export type AutomaticBackupStatus = AutomaticBackupSettings & {
  nextBackupAt: string | null;
  backupExists: boolean;
  /** The data folder, shown read-only in Settings › Data. */
  dataDir: string;
};

export function limitAutomaticBackupOmissionHistory(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const entries: string[] = [];
  let bytes = 0;
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const entryBytes = Buffer.byteLength(entry, "utf8");
    if (bytes + entryBytes > AUTOMATIC_BACKUP_OMISSION_HISTORY_BYTES) break;
    entries.push(entry);
    bytes += entryBytes;
    if (entries.length >= AUTOMATIC_BACKUP_OMISSION_HISTORY_LIMIT) break;
  }
  return entries;
}

export function normalizeAutomaticBackupSettings(value: unknown): AutomaticBackupSettings {
  const candidate = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const frequency: AutomaticBackupFrequency =
    candidate.frequency === "weekly" || candidate.frequency === "monthly" ? candidate.frequency : "daily";
  return {
    enabled: candidate.enabled === true,
    frequency,
    retentionCount: normalizeAutomaticBackupRetentionCount(candidate.retentionCount),
    lastBackupAt: typeof candidate.lastBackupAt === "string" ? candidate.lastBackupAt : null,
    lastError: typeof candidate.lastError === "string" ? candidate.lastError : null,
    lastOmittedEntries: limitAutomaticBackupOmissionHistory(candidate.lastOmittedEntries),
  };
}

/** The stored settings text: the omission history is capped whenever it is written, however it got there. */
export function serializeAutomaticBackupSettings(settings: AutomaticBackupSettings): string {
  return JSON.stringify({
    ...settings,
    lastOmittedEntries: limitAutomaticBackupOmissionHistory(settings.lastOmittedEntries),
  });
}

function automaticBackupPeriodMs(frequency: AutomaticBackupFrequency) {
  if (frequency === "weekly") return 7 * 24 * 60 * 60 * 1000;
  if (frequency === "monthly") return 30 * 24 * 60 * 60 * 1000;
  return 24 * 60 * 60 * 1000;
}

function automaticBackupNextAt(settings: AutomaticBackupSettings) {
  if (!settings.enabled) return null;
  const lastBackupMs = settings.lastBackupAt ? Date.parse(settings.lastBackupAt) : Number.NaN;
  return new Date(
    Number.isFinite(lastBackupMs) ? lastBackupMs + automaticBackupPeriodMs(settings.frequency) : Date.now(),
  ).toISOString();
}

/** Serialize automatic backup rotation and retention pruning against the same archive directory. */
export async function withAutomaticBackupLifecycleLock<T>(task: () => Promise<T>): Promise<T> {
  const predecessor = automaticBackupLifecycleTail;
  let release: () => void = () => undefined;
  automaticBackupLifecycleTail = new Promise<void>((resolve) => {
    release = resolve;
  });
  await predecessor;
  try {
    return await task();
  } finally {
    release();
  }
}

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
    } catch (error) {
      if (hadPreviousBackup && archivedPreviousPath && !existsSync(finalPath) && existsSync(archivedPreviousPath)) {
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

/** The automatic backup's settings, its status, and the hourly check that writes one when it is due. */
export function createAutomaticBackupService(db: DB) {
  const storage = createAppSettingsStorage(db);
  let running = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  const loadSettings = async (): Promise<AutomaticBackupSettings> => {
    const raw = await storage.get(AUTOMATIC_BACKUP_SETTINGS_KEY);
    if (!raw) return normalizeAutomaticBackupSettings(null);
    try {
      return normalizeAutomaticBackupSettings(JSON.parse(raw));
    } catch {
      return normalizeAutomaticBackupSettings(null);
    }
  };
  const saveSettings = (settings: AutomaticBackupSettings) =>
    storage.set(AUTOMATIC_BACKUP_SETTINGS_KEY, serializeAutomaticBackupSettings(settings));
  const status = async (settings: AutomaticBackupSettings): Promise<AutomaticBackupStatus> => ({
    ...settings,
    nextBackupAt: automaticBackupNextAt(settings),
    backupExists: await automaticBackupExists(getBackupsRoot()),
    // Shown read-only in Settings › Data so people can find their files without reading the startup log.
    dataDir: getDataDir(),
  });

  const runIfDue = async (force = false) => {
    if (running) return;
    running = true;
    try {
      const settings = await loadSettings();
      if (!settings.enabled) return;
      const lastBackupMs = settings.lastBackupAt ? Date.parse(settings.lastBackupAt) : Number.NaN;
      const due =
        force ||
        !Number.isFinite(lastBackupMs) ||
        Date.now() - lastBackupMs >= automaticBackupPeriodMs(settings.frequency);
      if (!due) return;

      // Zipping the whole data folder is heavy on the disk: the top bar's Working list says so while it runs.
      const { removedBackups, omittedEntries } = await runAsBackgroundWork({ kind: "backup" }, () =>
        withAutomaticBackupLifecycleLock(() => writeAutomaticBackup(db, settings.retentionCount)),
      );
      const current = await loadSettings();
      await saveSettings({
        ...current,
        lastBackupAt: new Date().toISOString(),
        lastError: null,
        lastOmittedEntries: omittedEntries,
      });
      if (omittedEntries.length > 0) {
        logger.warn(
          "[backup] Automatic backup completed with %d omitted file(s); see RESTORE.txt in the archive",
          omittedEntries.length,
        );
      }
      logger.info("[backup] Automatic backup completed; pruned %d expired automatic archive(s)", removedBackups.length);
    } catch (error) {
      const message = getBackupErrorMessage(error, "Automatic backup failed");
      try {
        const current = await loadSettings();
        await saveSettings({ ...current, lastError: message });
      } catch (settingsError) {
        logger.error(settingsError, "[backup] Could not persist the automatic backup failure state");
      }
      logger.error(error, "[backup] Automatic backup failed");
    } finally {
      running = false;
    }
  };

  /** Start the hourly check and the run that catches up on a backup missed while the server was down. */
  const start = () => {
    if (timer) return;
    timer = setInterval(() => void runIfDue(), AUTOMATIC_BACKUP_CHECK_INTERVAL_MS);
    timer.unref();
    queueMicrotask(() => void runIfDue());
  };
  const stop = () => {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  };

  return { loadSettings, saveSettings, status, runIfDue, start, stop };
}
