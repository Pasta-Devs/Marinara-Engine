// Safety copies on disk: the full backup Import Profile writes into the backups folder before it overwrites anything,
// the journal kept beside a copy while an import or undo replaces data, and the functions that list and delete those
// files and check what the data folder already holds. services/backup/safety-copies.ts keeps the Undo record and
// decides what Undo restores.
import { existsSync, readdirSync, statSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { renameWithRetry } from "../atomic-write.js";
import { atomicWriteFile, flushDirectory, flushFile } from "../durable-file.js";
import { ENGINE_FOLDER } from "../package-file-store.js";
import { writeFullBackupArchive } from "./profile-archive.js";
import { assertBackupFits, getBackupsRoot, hardenPrivateBackupTree, PRIVATE_DIRECTORY_MODE } from "./backups-folder.js";

/**
 * Safety copies are named `marinara-before-import-<time>-<id>.zip`, so a new copy never replaces the
 * one the Undo record names. The time sorts by name, newest last.
 */
export const PRE_IMPORT_BACKUP_PATTERN = /^marinara-before-import-[0-9TZ-]+-[0-9a-f]{8}\.zip$/u;

/** A safety copy, or a file that belongs to one: `.pending`, `.journal` or a journal still being written. */
const SAFETY_COPY_FILE = /^(marinara-before-import-[0-9TZ-]+-[0-9a-f]{8}\.zip)(?:\.pending|\.journal(?:\.tmp-.+)?)?$/u;

/** The copy until its import starts replacing data. No list shows it, and the next start deletes it. */
const pendingPathOf = (copy: string) => `${preImportBackupPath(copy)}.pending`;
/**
 * Beside a copy from just before data is replaced until all of it is saved: which rows and files are replaced. An empty
 * one is done with, and only its removal failed.
 */
const journalPathOf = (copy: string) => `${preImportBackupPath(copy)}.journal`;

/** Root folder inside the safety copy; it must match the `marinara-backup-*` shape the backup reader accepts. */
const PRE_IMPORT_BACKUP_ROOT = "marinara-backup-before-import";

/** The finished safety copies in `backups/`, oldest first. */
export async function listPreImportBackups(): Promise<string[]> {
  const names = await readdir(getBackupsRoot()).catch(() => [] as string[]);
  return names.filter((name) => PRE_IMPORT_BACKUP_PATTERN.test(name)).sort();
}

export function preImportBackupPath(copy: string): string {
  return join(getBackupsRoot(), copy);
}

/** When the safety copy `copy` was last written, or null when it can't be read. */
export async function preImportBackupSavedAt(copy: string): Promise<Date | null> {
  const safetyCopy = await stat(join(getBackupsRoot(), copy)).catch(() => null);
  return safetyCopy ? safetyCopy.mtime : null;
}

/** Deletes the copy `copy`, finished or not, then its journal: a journal without a copy is ignored. */
export async function removePreImportBackup(copy: string) {
  for (const path of [preImportBackupPath(copy), pendingPathOf(copy)]) {
    await rm(path, { force: true }).catch((error: unknown) =>
      logger.warn(error, "[backup] Could not remove the safety copy file %s", path),
    );
  }
  await removeImportJournal(copy);
}

/**
 * The copy `confirmed` with its journal, and every other copy and half-written one, so nothing is left taking space.
 * Another copy with a journal stays: it holds what an older import that never finished replaced, and is offered next.
 * Throws the first failure.
 */
export async function removePreImportBackupFiles(confirmed: string | undefined) {
  const names = await readdir(getBackupsRoot()).catch(() => [] as string[]);
  let firstError: unknown;
  for (const name of names.sort()) {
    const copy = SAFETY_COPY_FILE.exec(name)?.[1];
    if (!copy || (copy !== confirmed && names.includes(copy) && hasImportJournal(copy))) continue;
    await rm(join(getBackupsRoot(), name), { force: true }).catch((error: unknown) => {
      firstError ??= error;
    });
  }
  if (firstError) throw firstError;
}

/** The journal beside `copy`; null when there is none, so the import or undo that used the copy finished. */
export function readImportJournal(copy: string): Promise<string | null> {
  return readFile(journalPathOf(copy), "utf8").catch(() => null);
}

/** Whether `copy` has a journal, readable or not: an import or undo with it stopped before it ended. Never throws. */
export function hasImportJournal(copy: string): boolean {
  const path = journalPathOf(copy);
  try {
    return existsSync(path) && statSync(path).size > 0;
  } catch {
    // It is gone by now, or can't be checked. Then it counts, so that nothing deletes the copy.
    return existsSync(path);
  }
}

/** Saves the journal beside `copy` for good before anything is replaced. */
export function writeImportJournal(copy: string, journal: string): Promise<void> {
  return atomicWriteFile(journalPathOf(copy), journal, { refreshBackup: false, requireFlush: true });
}

/**
 * The import or undo that used `copy` has saved everything, or put everything back. The journal is emptied first and
 * that is flushed: a removal can fail, or be lost in a power cut, and a journal that came back would offer an undo that
 * is done, over what the person changed since. A file another program holds is tried again (`recursive` turns retries on).
 */
export async function removeImportJournal(copy: string) {
  const path = journalPathOf(copy);
  if (!existsSync(path)) return;
  const failed = (error: unknown) =>
    logger.warn(error, "[backup] Could not remove the journal of the safety copy %s", copy);
  await writeFile(path, "")
    .then(() => flushFile(path))
    .catch(failed);
  await rm(path, { force: true, recursive: true, maxRetries: 4, retryDelay: 50 }).catch(failed);
}

/**
 * Gives a pending copy its name, just before its import replaces the first file. The journal is on disk by then, so a
 * copy under its own name without one belongs to an import that finished, or to an older version's.
 */
export async function finishPreImportBackup(copy: string) {
  await renameWithRetry(pendingPathOf(copy), preImportBackupPath(copy));
  await flushDirectory(getBackupsRoot(), true);
}

/**
 * While no import or undo runs: deletes the copies whose import had replaced nothing when the Engine stopped, and
 * journals without a copy. A pending copy with a journal is kept under its own name, since a power cut can lose the
 * rename and keep what came after it. A file that can't be cleared now is left for the next time.
 */
export async function clearStoppedPreImportBackups() {
  const backupsRoot = getBackupsRoot();
  const names = new Set(await readdir(backupsRoot).catch(() => [] as string[]));
  for (const name of [...names].sort()) {
    const copy = SAFETY_COPY_FILE.exec(name)?.[1];
    if (!copy || name === copy) continue;
    const pending = names.has(`${copy}.pending`);
    try {
      const journal = hasImportJournal(copy);
      if (name === `${copy}.pending` && journal && !names.has(copy)) {
        await finishPreImportBackup(copy);
      } else if (name !== `${copy}.journal` || !journal || !(names.has(copy) || pending)) {
        await rm(join(backupsRoot, name), { force: true });
      }
    } catch (error) {
      logger.warn(error, "[backup] Could not clear %s, which a stopped profile import left", name);
    }
  }
}

/**
 * Whether the folder `folder` (relative to the data folder, with "/" between names) holds anything. A package store's
 * own records folder doesn't count: a package that copied an empty folder into its store's root holds nothing yet.
 */
export function dataFolderHasFiles(dataDir: string, folder: string): boolean {
  const path = join(dataDir, ...folder.split("/"));
  return existsSync(path) && readdirSync(path).some((name) => name.toLowerCase() !== ENGINE_FOLDER);
}

/** Whether a normalized profile asset path already exists in the data folder. */
export function profileAssetExists(dataDir: string, path: string): boolean {
  return existsSync(join(dataDir, path));
}

/**
 * Full backup written just before Import Profile overwrites rows, so the import can be undone from Settings. Returns its
 * file name and the profile paths of the files it holds. It stays pending until finishPreImportBackup, so a stop before
 * anything is replaced leaves the previous copy the newest one, with its Undo.
 */
export async function writePreImportBackup(db: DB): Promise<{ copy: string; files: ReadonlySet<string> }> {
  const backupsRoot = getBackupsRoot();
  const copy = `marinara-before-import-${new Date().toISOString().replace(/[:.]/gu, "-")}-${randomBytes(4).toString("hex")}.zip`;
  const pendingPath = pendingPathOf(copy);
  const workingDir = await mkdtemp(join(tmpdir(), "marinara-pre-import-backup-"));
  try {
    await mkdir(backupsRoot, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    await hardenPrivateBackupTree(backupsRoot);
    // Imports run one at a time and Delete holds the backup lock too, so what is unfinished now was left by a stop.
    await clearStoppedPreImportBackups();
    const { profileFiles } = await writeFullBackupArchive(
      db,
      pendingPath,
      PRE_IMPORT_BACKUP_ROOT,
      workingDir,
      (archiveBytes) => assertBackupFits(backupsRoot, archiveBytes, "a safety copy"),
    );
    // On disk for good before the import replaces what it holds.
    await flushFile(pendingPath, true);
    return { copy, files: new Set(profileFiles) };
  } catch (error) {
    await rm(pendingPath, { force: true }).catch(() => {});
    throw error;
  } finally {
    await rm(workingDir, { recursive: true, force: true }).catch(() => {});
  }
}
