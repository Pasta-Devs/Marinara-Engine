// Automatic backups without the files: the archive names, the retention count's bounds and the free-space message.
// platform/backup/automatic-backup-retention.ts lists and prunes the archives on disk.
export const AUTOMATIC_BACKUP_FILENAME = "marinara-automatic-backup.zip";
export const AUTOMATIC_BACKUP_RETENTION_MIN = 1;
export const AUTOMATIC_BACKUP_RETENTION_MAX = 9_999;
export const DEFAULT_AUTOMATIC_BACKUP_RETENTION_COUNT = 1;
export const AUTOMATIC_BACKUP_FREE_SPACE_HEADROOM_BYTES = 256 * 1024 * 1024;

export function parseAutomaticBackupRetentionCount(value: unknown): number | null {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= AUTOMATIC_BACKUP_RETENTION_MIN &&
    value <= AUTOMATIC_BACKUP_RETENTION_MAX
    ? value
    : null;
}

export function normalizeAutomaticBackupRetentionCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_AUTOMATIC_BACKUP_RETENTION_COUNT;
  }
  return Math.min(AUTOMATIC_BACKUP_RETENTION_MAX, Math.max(AUTOMATIC_BACKUP_RETENTION_MIN, Math.trunc(value)));
}

function formatBackupBytes(bytes: number): string {
  const gib = bytes / 1024 ** 3;
  return gib >= 1 ? `${gib.toFixed(1)} GiB` : `${Math.ceil(bytes / 1024 ** 2)} MiB`;
}

/** Settings-panel message when the backups disk cannot hold the next archive, or null when it can. */
export function automaticBackupFreeSpaceError(
  freeBytes: number,
  archiveBytes: number,
  backupLabel = "the automatic backup",
): string | null {
  const requiredBytes = archiveBytes + AUTOMATIC_BACKUP_FREE_SPACE_HEADROOM_BYTES;
  if (freeBytes >= requiredBytes) return null;
  return `Not enough free space for ${backupLabel}: ${formatBackupBytes(freeBytes)} free, about ${formatBackupBytes(requiredBytes)} needed.`;
}

export function automaticBackupArchiveFilename(date: Date, uniqueSuffix = ""): string {
  const timestamp = date.toISOString().replace(/[:.]/gu, "-");
  const suffix = uniqueSuffix.trim().replace(/[^a-zA-Z0-9_-]/gu, "");
  return `marinara-automatic-backup-${timestamp}${suffix ? `-${suffix}` : ""}.zip`;
}

export function isAutomaticBackupFilename(filename: string): boolean {
  return (
    filename === AUTOMATIC_BACKUP_FILENAME ||
    (filename.startsWith("marinara-automatic-backup-") && filename.endsWith(".zip"))
  );
}
