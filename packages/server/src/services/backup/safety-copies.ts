// Safety copies and Undo Last Import: the record naming what an import wrote, and the functions that read, keep or
// delete it. platform/backup/safety-copy-files.ts writes, lists and deletes the copies themselves.
import { resolveInside } from "../../utils/security.js";
import { inArray } from "../../db/file-query.js";
import { chatPresets } from "../../db/schema/index.js";
import { FILE_BACKED_TABLES } from "../../db/file-table-rows.js";
import type { DB } from "../../db/connection.js";
import { isLazyUnitTable } from "../../db/file-backed-store.js";
import { logger } from "../../lib/logger.js";
import { DATA_FOLDERS } from "../../platform/data-layout.js";
import { removeLeftoverStagedAssets } from "../../platform/profile-import-staging.js";
import { getDataDir } from "../../utils/data-dir.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import {
  clearStoppedPreImportBackups,
  dataFolderHasFiles,
  listPreImportBackups,
  PRE_IMPORT_BACKUP_PATTERN,
  profileAssetExists,
  readImportJournal,
  removePreImportBackupFiles,
} from "../../platform/backup/safety-copy-files.js";
import { profileImportAssetCheck } from "../import/profile-import-assets.js";
import {
  BACKGROUND_PICTURE_PATH,
  CHAT_BACKGROUND_INDEX_PATHS,
  pruneChatBackgroundIndex,
} from "../game/chat-background-indexes.js";
import { MARI_PREVIEW_CHAT_ID, readManifest, restoreManifest } from "../mari-db/mari-preview-list.js";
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
import { removeFileIfPresent } from "../../platform/files.js";

/** What one import wrote: row keys by table, and file paths. Undo restores only these from the safety copy. */
export type ProfileImportWrites = {
  rows: Record<string, string[]>;
  files: string[];
  /**
   * The prompt preset and settings profiles that were the default and active ones until the import. Undo makes them so
   * again. They are not in `rows` for that: the import wrote nothing else in them, so edits made since stay.
   */
  replacedDefaults: string[];
  /**
   * The prompt preset and settings profiles that were the default and active ones when the import ended. Undo moves a
   * mark only while it is still on one of these: a default chosen since stays (#11570). Older records have none, and
   * their undo moves every mark.
   */
  defaultsAfter?: string[];
};

export type ProfileImportUndoRecord = ProfileImportWrites & {
  copy: string;
  /** Read from the journal of an import or undo that stopped midway, so some of `rows` and `files` may be as they were. */
  unfinished?: boolean;
};

let importsRunning = 0;

/** Marks a profile import as running, from before it takes the import lock; the returned function ends it. */
export function startProfileImport(): () => void {
  importsRunning++;
  let ended = false;
  return () => {
    if (!ended) importsRunning--;
    ended = true;
  };
}

/** Whether a profile import, an undo or Delete Safety Copy is running. */
export const isProfileImportRunning = () => importsRunning > 0;

/** The record is data anyone with database access could change, so only a well-formed one counts. */
export function parseUndoRecord(value: string | null | undefined): ProfileImportUndoRecord | null {
  try {
    const parsed = JSON.parse(value ?? "") as Partial<ProfileImportUndoRecord>;
    return typeof parsed.copy === "string" &&
      PRE_IMPORT_BACKUP_PATTERN.test(parsed.copy) &&
      typeof parsed.rows === "object" &&
      parsed.rows !== null &&
      Array.isArray(parsed.files)
      ? {
          copy: parsed.copy,
          rows: parsed.rows,
          files: parsed.files,
          // Records from before #11559 have none.
          replacedDefaults: Array.isArray(parsed.replacedDefaults) ? parsed.replacedDefaults : [],
          defaultsAfter: Array.isArray(parsed.defaultsAfter) ? parsed.defaultsAfter : undefined,
        }
      : null;
  } catch {
    return null;
  }
}

/**
 * What Undo Last Import can run from. The newest copy's journal comes first: it is there only while an import or undo
 * replaces data, so one found with none running was left by a stop. Without a journal it is the record, when that names
 * the newest copy. A newer copy means an older version's import stopped, and the record no longer describes the last one.
 */
export async function readUndoRecord(db: DB): Promise<ProfileImportUndoRecord | null> {
  const newest = (await listPreImportBackups()).at(-1);
  if (!newest) return null;
  const journal = parseUndoRecord(await readImportJournal(newest));
  if (journal?.copy === newest) return { ...journal, unfinished: true };
  const record = parseUndoRecord(await createAppSettingsStorage(db).get(PROFILE_IMPORT_UNDO_SETTING));
  return record?.copy === newest ? record : null;
}

/**
 * At start, before any import can run: deletes the files a stopped import or undo left that nothing needs. It puts
 * nothing back by itself; Undo Last Import does, when the person chooses it.
 */
export async function clearStoppedImports(db: DB): Promise<void> {
  try {
    await clearStoppedPreImportBackups();
    // Unreadable is the same as no Undo here: only staging folders that hold no original are removed.
    const record = await readUndoRecord(db).catch((error: unknown) => {
      logger.warn(error, "[backup] Could not read the record of the last profile import");
      return null;
    });
    await removeLeftoverStagedAssets(getDataDir(), record !== null);
    if (record?.unfinished) {
      logger.warn(
        "[backup] The last profile import or undo did not finish; Undo Last Import can put back what it replaced",
      );
    }
  } catch (error) {
    logger.warn(error, "[backup] Could not clear the files of a profile import that did not finish");
  }
}

/**
 * Delete Safety Copy, for the newest copy as the person confirmed it: `unfinished` says that the dialog told them what an
 * import or undo that did not finish loses with it. Returns false when that is not how things are now, and deletes
 * nothing. An older import that did not finish keeps its copy, which is offered next with its own warning.
 */
export async function deleteSafetyCopy(db: DB, confirmed: { copy?: string; unfinished: boolean }): Promise<boolean> {
  const newest = (await listPreImportBackups()).at(-1);
  if (newest) {
    if (newest !== confirmed.copy) return false;
    if (!confirmed.unfinished && (await readUndoRecord(db))?.unfinished) return false;
  }
  await createAppSettingsStorage(db).remove(PROFILE_IMPORT_UNDO_SETTING);
  await removePreImportBackupFiles(newest);
  return true;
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
  const files = new Set<string>(writes.files);
  // What was known about the backgrounds goes back with them, also when the import left an index as it was.
  if (writes.files.some((path) => BACKGROUND_PICTURE_PATH.test(path))) {
    for (const path of CHAT_BACKGROUND_INDEX_PATHS) files.add(path);
  }
  return {
    ...snapshot,
    tables,
    files: snapshot.files.filter((file) => files.has(normalizeProfileAssetPath(file?.path) ?? "")),
  };
}

/** What an import added, and its undo removes. */
export type ProfileImportAdditions = Pick<ProfileImportWrites, "rows" | "files">;

/**
 * What the last import added that wasn't here before it: the rows and files it wrote that its safety
 * copy doesn't have. Undo removes them, so undoing an import into an emptied library empties it again.
 */
export function rowsAndFilesAdded(copy: ProfileStorageSnapshot, writes: ProfileImportWrites): ProfileImportAdditions {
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

/**
 * Undo: delete the rows the import added, children first, inside the undo's transaction. The Default chat setup stays:
 * it is always empty, and the import may have kept the profile's in place of this install's.
 */
export async function removeRowsAdded(tx: DB, rows: ProfileImportWrites["rows"]) {
  for (const tableName of [...FILE_BACKED_TABLES].reverse()) {
    const keys = rows[tableName];
    const table = profileTableObjects.get(tableName);
    const keyColumn = table ? schemaPrimaryKeyColumn(table)?.key : undefined;
    if (!keys?.length || !table || !keyColumn) continue;
    const keep =
      tableName === "chat_presets"
        ? new Set((await tx.select().from(chatPresets)).filter((row) => row.isDefault === "true").map((row) => row.id))
        : null;
    const gone = keep ? keys.filter((key) => !keep.has(key)) : keys;
    for (let start = 0; start < gone.length; start += 500) {
      await tx
        .delete(table as any)
        .where(inArray((table as any)[keyColumn], gone.slice(start, start + 500)))
        .run();
    }
  }
}

/** Undo: remove the files the import added. A file that can't be removed is logged and left. */
export async function removeFilesAdded(paths: string[]) {
  const dataDir = getDataDir();
  // The list of Professor Mari's pictures and the background indexes also name pictures made since the import, so they
  // stay, without the pictures that went.
  const isJoined = (path: string) =>
    ["mari-picture-list", "background-index"].includes(profileImportAssetCheck(path).kind);
  for (const path of paths.filter((path) => !isJoined(path))) {
    try {
      await removeFileIfPresent(resolveInside(dataDir, path));
    } catch (error) {
      logger.warn(error, "[backup] Undo could not remove the imported file %s", path);
    }
  }
  try {
    const mariFolder = `${DATA_FOLDERS.gallery}/${MARI_PREVIEW_CHAT_ID}/`;
    if (paths.some((path) => path.startsWith(mariFolder)) && (await readManifest()).length > 0) {
      await restoreManifest("[]", "current");
    }
    if (paths.some((path) => BACKGROUND_PICTURE_PATH.test(path) || isJoined(path))) {
      for (const index of CHAT_BACKGROUND_INDEX_PATHS) await pruneChatBackgroundIndex(index);
    }
  } catch (error) {
    logger.warn(error, "[backup] Undo could not tidy the lists of imported pictures");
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
  const profileFiles = Array.isArray(snapshot.files) ? snapshot.files : [];
  // The list of Professor Mari's pictures is joined with the one here, never written over it (restoreManifest), so it
  // counts as missing while the profile has a picture this install's list doesn't name.
  const isMariList = (path: string) => profileImportAssetCheck(path).kind === "mari-picture-list";
  const mariFolder = `${DATA_FOLDERS.gallery}/${MARI_PREVIEW_CHAT_ID}/`;
  const listedHere = new Set((await readManifest().catch(() => [])).map((asset) => asset.filename));
  const bringsMariPictures = profileFiles.some((file) => {
    const path = normalizeProfileAssetPath(file?.path);
    return path?.startsWith(mariFolder) && !isMariList(path) && !listedHere.has(path.slice(mariFolder.length));
  });
  // The background library's indexes are joined with those here too (restoreChatBackgroundIndex). They bring what the
  // Engine knew about the pictures the import adds, so they count as missing while the profile has a picture of the
  // library, or of a card's gallery, that isn't here.
  const bringsBackgrounds = profileFiles.some((file) => {
    const path = normalizeProfileAssetPath(file?.path);
    return !!path && BACKGROUND_PICTURE_PATH.test(path) && !profileAssetExists(dataDir, path);
  });
  const files = profileFiles.filter((file) => {
    const path = normalizeProfileAssetPath(file?.path);
    if (!path) return true;
    if (hasMemoryVault && isLongTermMemoryAssetPath(path)) return false;
    if (isMariList(path)) return bringsMariPictures;
    if (profileImportAssetCheck(path).kind === "background-index") return bringsBackgrounds;
    return !profileAssetExists(dataDir, restoreAt.get(path) ?? path);
  });
  return { ...snapshot, tables, files };
}
