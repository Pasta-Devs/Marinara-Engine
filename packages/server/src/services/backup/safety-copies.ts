// Safety copies and Undo Last Import: the full backup an import writes first, the record naming what it wrote, and the
// functions that read, keep or delete both. The archive it writes is built in profile-archive.ts.
import { resolveInside } from "../../utils/security.js";
import { inArray } from "../../db/file-query.js";
import { FILE_BACKED_TABLES } from "../../db/file-table-rows.js";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import type { DB } from "../../db/connection.js";
import { isLazyUnitTable } from "../../db/file-backed-store.js";
import { logger } from "../../lib/logger.js";
import { getDataDir } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { writeFullBackupArchive, normalizeProfileAssetPath } from "./profile-archive.js";
import type { ProfileStorageSnapshot } from "./profile-archive.js";
import { profileTableObjects, PROFILE_IMPORT_UNDO_SETTING, schemaPrimaryKeyColumn } from "./profile-rows.js";
import type { ProfileTableSnapshots } from "./profile-rows.js";
/** What one import wrote: row keys by table, and file paths. Undo restores only these from the safety copy. */
export type ProfileImportWrites = { rows: Record<string, string[]>; files: string[] };
import { assertBackupFits, getBackupsRoot, hardenPrivateBackupTree, PRIVATE_DIRECTORY_MODE } from "./backups-folder.js";

/**
 * Safety copies are named `marinara-before-import-<time>-<id>.zip`, so a new copy never replaces the
 * one the Undo record names. The time sorts by name, newest last.
 */
const PRE_IMPORT_BACKUP_PATTERN = /^marinara-before-import-[0-9TZ-]+-[0-9a-f]{8}\.zip$/u;

/** Root folder inside the safety copy; it must match the `marinara-backup-*` shape the backup reader accepts. */
const PRE_IMPORT_BACKUP_ROOT = "marinara-backup-before-import";

export type ProfileImportUndoRecord = ProfileImportWrites & { copy: string };

/** The finished safety copies in `backups/`, oldest first. */
export async function listPreImportBackups(): Promise<string[]> {
  const names = await readdir(getBackupsRoot()).catch(() => [] as string[]);
  return names.filter((name) => PRE_IMPORT_BACKUP_PATTERN.test(name)).sort();
}

/** The record is data anyone with database access could change, so only a well-formed one counts. */
export function parseUndoRecord(value: string | null | undefined): ProfileImportUndoRecord | null {
  try {
    const parsed = JSON.parse(value ?? "") as Partial<ProfileImportUndoRecord>;
    return typeof parsed.copy === "string" &&
      PRE_IMPORT_BACKUP_PATTERN.test(parsed.copy) &&
      typeof parsed.rows === "object" &&
      parsed.rows !== null &&
      Array.isArray(parsed.files)
      ? (parsed as ProfileImportUndoRecord)
      : null;
  } catch {
    return null;
  }
}

/**
 * The record Undo Last Import can run from: its copy must be the newest. A newer copy means an import
 * stopped before it finished saving, so this record no longer describes the last import.
 */
export async function readUndoRecord(db: DB): Promise<ProfileImportUndoRecord | null> {
  const record = parseUndoRecord(await createAppSettingsStorage(db).get(PROFILE_IMPORT_UNDO_SETTING));
  return record && (await listPreImportBackups()).at(-1) === record.copy ? record : null;
}

export async function removePreImportBackup(copy: string) {
  await rm(join(getBackupsRoot(), copy), { force: true }).catch((error: unknown) =>
    logger.warn(error, "[backup] Could not remove the safety copy %s", copy),
  );
}

/** Delete Safety Copy: the record, then every copy and half-written copy, so nothing is left taking space. */
export async function removeAllPreImportBackups(db: DB) {
  await createAppSettingsStorage(db).remove(PROFILE_IMPORT_UNDO_SETTING);
  const names = await readdir(getBackupsRoot()).catch(() => [] as string[]);
  let firstError: unknown;
  for (const name of names.filter((name) => PRE_IMPORT_BACKUP_PATTERN.test(name.replace(/\.pending$/u, "")))) {
    await rm(join(getBackupsRoot(), name), { force: true }).catch((error: unknown) => {
      firstError ??= error;
    });
  }
  if (firstError) throw firstError;
}

/** Keep only the rows and files the last import wrote, so Undo leaves everything else as it is now. */
export function onlyRowsAndFilesWritten(
  snapshot: ProfileStorageSnapshot,
  writes: ProfileImportWrites,
): ProfileStorageSnapshot {
  const tables: ProfileTableSnapshots = {};
  for (const [tableName, keys] of Object.entries(writes.rows)) {
    const table = profileTableObjects.get(tableName);
    const keyColumn = table ? schemaPrimaryKeyColumn(table)?.key : undefined;
    const rows = snapshot.tables[tableName];
    if (!keyColumn || !Array.isArray(rows) || !Array.isArray(keys)) continue;
    const written = new Set(keys);
    tables[tableName] = rows.filter((row) => written.has(String(row[keyColumn])));
  }
  const files = new Set(writes.files);
  return {
    ...snapshot,
    tables,
    files: snapshot.files.filter((file) => files.has(normalizeProfileAssetPath(file?.path) ?? "")),
  };
}

/**
 * What the last import added that wasn't here before it: the rows and files it wrote that its safety
 * copy doesn't have. Undo removes them, so undoing an import into an emptied library empties it again.
 */
export function rowsAndFilesAdded(copy: ProfileStorageSnapshot, writes: ProfileImportWrites): ProfileImportWrites {
  const rows: Record<string, string[]> = {};
  for (const [tableName, keys] of Object.entries(writes.rows)) {
    const table = profileTableObjects.get(tableName);
    const keyColumn = table ? schemaPrimaryKeyColumn(table)?.key : undefined;
    if (!keyColumn || !Array.isArray(keys)) continue;
    const before = new Set((copy.tables[tableName] ?? []).map((row) => String(row[keyColumn])));
    const added = keys.filter((key) => typeof key === "string" && !before.has(key));
    if (added.length > 0) rows[tableName] = [...new Set(added)];
  }
  const filesBefore = new Set(copy.files.map((file) => normalizeProfileAssetPath(file?.path) ?? ""));
  const files = writes.files.flatMap((path) => {
    const safePath = normalizeProfileAssetPath(path);
    // The long-term memory vault is restored whole by its own package; Undo leaves it alone.
    return safePath && !filesBefore.has(safePath) && !safePath.startsWith("long-term-memory/") ? [safePath] : [];
  });
  return { rows, files: [...new Set(files)] };
}

/** Undo: delete the rows the import added, children first, inside the undo's transaction. */
export async function removeRowsAdded(tx: DB, rows: ProfileImportWrites["rows"]) {
  for (const tableName of [...FILE_BACKED_TABLES].reverse()) {
    const keys = rows[tableName];
    const table = profileTableObjects.get(tableName);
    const keyColumn = table ? schemaPrimaryKeyColumn(table)?.key : undefined;
    if (!keys?.length || !table || !keyColumn) continue;
    for (let start = 0; start < keys.length; start += 500) {
      await tx
        .delete(table as any)
        .where(inArray((table as any)[keyColumn], keys.slice(start, start + 500)))
        .run();
    }
  }
}

/** Undo: remove the files the import added. A file that can't be removed is logged and left. */
export async function removeFilesAdded(paths: string[]) {
  const dataDir = getDataDir();
  for (const path of paths) {
    try {
      await rm(resolveInside(dataDir, path), { force: true });
    } catch (error) {
      logger.warn(error, "[backup] Undo could not remove the imported file %s", path);
    }
  }
}

/**
 * For "Keep my current versions": drop the rows and files this install already has, so the preview,
 * its warnings and the import only see what is missing. Lazily loaded tables (messages and the
 * like) are left for the import's `onConflictDoNothing`, which checks them without loading every
 * chat; the preview leaves their message count out for that reason.
 */
export async function withoutWhatAlreadyExists(
  db: DB,
  snapshot: ProfileStorageSnapshot,
): Promise<ProfileStorageSnapshot> {
  const tables: ProfileTableSnapshots = { ...snapshot.tables };
  for (const [tableName, rows] of Object.entries(snapshot.tables)) {
    const table = profileTableObjects.get(tableName);
    const keyColumn = table ? schemaPrimaryKeyColumn(table)?.key : undefined;
    if (!table || !keyColumn || !Array.isArray(rows) || isLazyUnitTable(tableName)) continue;
    const existing = new Set(
      ((await db.select().from(table as any)) as Array<Record<string, unknown>>).map((row) => String(row[keyColumn])),
    );
    // A malformed row stays in, so the import's own validation rejects the file as usual.
    tables[tableName] = rows.filter((row) => !existing.has(String(row?.[keyColumn])));
  }
  const dataDir = getDataDir();
  // The long-term memory vault is one set of files: keep the current one whole, or add the file's whole.
  const hasMemoryVault = existsSync(dataPath(dataDir, "longTermMemory"))
    ? readdirSync(dataPath(dataDir, "longTermMemory")).length > 0
    : false;
  const files = (Array.isArray(snapshot.files) ? snapshot.files : []).filter((file) => {
    const path = normalizeProfileAssetPath(file?.path);
    if (!path) return true;
    if (hasMemoryVault && path.startsWith("long-term-memory/")) return false;
    return !existsSync(join(dataDir, path));
  });
  return { ...snapshot, tables, files };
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
