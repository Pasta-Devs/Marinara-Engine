// Safety copies and Undo Last Import: the record naming what an import wrote, and the functions that read, keep or
// delete it. platform/backup/safety-copy-files.ts writes, lists and deletes the copies themselves.
import { resolveInside } from "../../utils/security.js";
import { inArray } from "../../db/file-query.js";
import { FILE_BACKED_TABLES } from "../../db/file-table-rows.js";
import type { DB } from "../../db/connection.js";
import { isLazyUnitTable } from "../../db/file-backed-store.js";
import { getDataDir } from "../../utils/data-dir.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import {
  dataFolderHasFiles,
  listPreImportBackups,
  PRE_IMPORT_BACKUP_PATTERN,
  profileAssetExists,
  removePreImportBackupFiles,
} from "../../platform/backup/safety-copy-files.js";
import { normalizeProfileAssetPath } from "./profile-archive-rules.js";
import type { ProfileStorageSnapshot } from "./profile-archive-rules.js";
import { profileTableObjects, PROFILE_IMPORT_UNDO_SETTING, schemaPrimaryKeyColumn } from "./profile-rows.js";
import type { ProfileTableSnapshots } from "./profile-rows.js";
import {
  isLongTermMemoryAssetPath,
  LONG_TERM_MEMORY_FOLDERS,
  movedProfileAssetPaths,
  type MovedPackageFolder,
} from "./moved-package-folders.js";
import { logger } from "../../lib/logger.js";
import { removeFileIfPresent } from "../../platform/files.js";
/** What one import wrote: row keys by table, and file paths. Undo restores only these from the safety copy. */
export type ProfileImportWrites = { rows: Record<string, string[]>; files: string[] };

export type ProfileImportUndoRecord = ProfileImportWrites & { copy: string };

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

/** Delete Safety Copy: the record, then every copy and half-written copy, so nothing is left taking space. */
export async function removeAllPreImportBackups(db: DB) {
  await createAppSettingsStorage(db).remove(PROFILE_IMPORT_UNDO_SETTING);
  await removePreImportBackupFiles();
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
      await removeFileIfPresent(resolveInside(dataDir, path));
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
  /** The folders packages have copied: a file is checked, and restored, where the package reads it now. */
  moved: readonly MovedPackageFolder[] = [],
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
  const restoreAt = movedProfileAssetPaths(snapshot, moved);
  // The long-term memory vault is one set of files: keep the current one whole, or add the file's whole. Since
  // Long-Term Memory 1.8.0 it may be in the old folder or in the package's own, so both count.
  const hasMemoryVault = LONG_TERM_MEMORY_FOLDERS.some((folder) => dataFolderHasFiles(dataDir, folder));
  const files = (Array.isArray(snapshot.files) ? snapshot.files : []).filter((file) => {
    const path = normalizeProfileAssetPath(file?.path);
    if (!path) return true;
    if (hasMemoryVault && isLongTermMemoryAssetPath(path)) return false;
    return !profileAssetExists(dataDir, restoreAt.get(path) ?? path);
  });
  return { ...snapshot, tables, files };
}
