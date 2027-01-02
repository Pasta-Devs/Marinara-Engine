// Automatic backups: the settings and whether one is due, saving new settings, and the hourly check that starts one. The
// backup routes read and change the settings and start it. platform/backup/automatic-backup-write.ts writes the archive.
import { getDataDir } from "../../utils/data-dir.js";
import { runAsBackgroundWork } from "../background-work.js";
import {
  capabilityModuleRuntime,
  CapabilityServerStoppingError,
} from "../capability-packages/capability-module-runtime.service.js";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { getBackupErrorMessage, getBackupsRoot } from "../../platform/backup/backups-folder.js";
import { automaticBackupExists, pruneAutomaticBackupFiles } from "../../platform/backup/automatic-backup-retention.js";
import { writeAutomaticBackup } from "../../platform/backup/automatic-backup-write.js";
import { normalizeAutomaticBackupRetentionCount } from "./automatic-backup-rules.js";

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
      // A full backup copies every package's data, which a starting package may be moving.
      // Waited for before the settings are read, so a change made meanwhile counts.
      await capabilityModuleRuntime.waitForPackages(null);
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
      // Quitting while packages load: no backup was tried, so none failed.
      if (error instanceof CapabilityServerStoppingError) return;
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

  /**
   * Saves the settings the Settings panel sent, removes the archives past a lowered retention count, and starts a backup
   * when one is due: always when the backups were just switched on or none exists yet. Returns the new status.
   */
  const updateSettings = async (change: {
    enabled: boolean;
    frequency: unknown;
    retentionCount: number | undefined;
  }) => {
    const current = await loadSettings();
    const next = normalizeAutomaticBackupSettings({
      ...current,
      enabled: change.enabled,
      frequency: change.frequency,
      retentionCount: change.retentionCount ?? current.retentionCount,
      lastError: null,
      lastOmittedEntries: [],
    });
    await saveSettings(next);
    const backupsRoot = getBackupsRoot();
    const removedBackups = await withAutomaticBackupLifecycleLock(() =>
      pruneAutomaticBackupFiles(backupsRoot, next.retentionCount),
    );
    if (removedBackups.length > 0) {
      logger.info(
        "[backup] Automatic backup retention changed; pruned %d expired automatic archive(s)",
        removedBackups.length,
      );
    }
    if (next.enabled) {
      const hasAutomaticBackup = await automaticBackupExists(backupsRoot);
      queueMicrotask(() => void runIfDue(!current.enabled || !hasAutomaticBackup));
    }
    return status(next);
  };

  return { loadSettings, saveSettings, status, runIfDue, start, stop, updateSettings };
}
