// The backup routes' file work: the backup folders Create Backup writes into the backups folder, the temporary
// archives that downloads, exports and uploads pass through, the size limit on a profile JSON upload, and the avatar
// files the legacy importer restores. services/backup decides what to write, and routes/backup.routes.ts answers the
// requests.
import { Transform } from "node:stream";
import { join, resolve, sep } from "node:path";
import { createReadStream, createWriteStream, existsSync, readdirSync, statSync } from "node:fs";
import { cp, mkdir, writeFile, stat, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pipeline } from "node:stream/promises";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { MESSAGE_INDEX_CACHE_FILENAME, STORAGE_WRITER_LEASE_FILENAME } from "../../db/file-backed-store.js";
import { getDataDir } from "../../utils/data-dir.js";
import { buildBackupRestoreNotes } from "../../services/backup/profile-archive-rules.js";
import { renameWithRetry } from "../atomic-write.js";
import { DATA_FOLDERS } from "../data-layout.js";
import { flushDirectory, flushFile } from "../durable-file.js";
import { getBackupsRoot, hardenPrivateBackupTree, PRIVATE_DIRECTORY_MODE } from "./backups-folder.js";
import { BACKUP_DIRS, copyPersistedEncryptionKey, resolveBackupDir, writeNativeProfileZip } from "./profile-archive.js";
import { PRIVATE_FILE_MODE } from "./stored-zip.js";

/** A new temporary folder named from `prefix`, and the path of `fileName` inside it. */
export async function createTemporaryArchivePath(prefix: string, fileName: string) {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  return { dir, path: join(dir, fileName) };
}

export function removeTemporaryFolder(dirPath: string): Promise<void> {
  return rm(dirPath, { recursive: true, force: true });
}

export async function archiveFileSize(archivePath: string): Promise<number> {
  return (await stat(archivePath)).size;
}

export function openArchiveFile(archivePath: string) {
  return createReadStream(archivePath);
}

/** Streams an uploaded archive to `archivePath`; full backups can exceed the profile limit, so it is not buffered. */
export async function saveUploadedArchive(file: NodeJS.ReadableStream, archivePath: string): Promise<void> {
  await pipeline(file, createWriteStream(archivePath));
}

/**
 * The upload passed on unchanged until it holds more than `limitBytes`, then failed with a 413 error carrying
 * `message`. Fastify's received length still reads through, so its own body checks keep working.
 */
export function limitUploadBody(payload: NodeJS.ReadableStream, limitBytes: number, message: string) {
  let received = 0;
  const limiter = new Transform({
    transform(chunk, _encoding, callback) {
      received += Buffer.isBuffer(chunk) ? chunk.length : Buffer.byteLength(String(chunk));
      if (received > limitBytes) {
        const error = new Error(message) as Error & { statusCode: number };
        error.statusCode = 413;
        callback(error);
        return;
      }
      callback(null, chunk);
    },
  });
  const receivedEncodedLength = Number(
    (payload as NodeJS.ReadableStream & { receivedEncodedLength?: number }).receivedEncodedLength,
  );
  Object.defineProperty(limiter, "receivedEncodedLength", {
    configurable: true,
    get: () => {
      const currentLength = Number(
        (payload as NodeJS.ReadableStream & { receivedEncodedLength?: number }).receivedEncodedLength,
      );
      return Number.isFinite(currentLength) ? currentLength : receivedEncodedLength;
    },
  });
  void pipeline(payload, limiter).catch(() => {
    (payload as NodeJS.ReadableStream & { destroy: () => void }).destroy();
    limiter.destroy();
  });
  return limiter;
}

/** A backup folder Create Backup is still writing, or was when the Engine stopped. listBackupFolders leaves it out. */
const UNFINISHED_BACKUP_PREFIX = ".unfinished-marinara-backup-";
/** The names in use by a Create Backup that is running: its hidden folder, which no clean-up may take, then its name. */
const backupNamesInUse = new Set<string>();

/** Deletes the folders a stopped Create Backup left. */
export async function removeUnfinishedBackupFolders(): Promise<void> {
  const backupsRoot = getBackupsRoot();
  for (const name of await readdir(backupsRoot).catch(() => [] as string[])) {
    if (!name.startsWith(UNFINISHED_BACKUP_PREFIX) || backupNamesInUse.has(name)) continue;
    await rm(join(backupsRoot, name), { recursive: true, force: true }).catch((error: unknown) =>
      logger.warn(error, "[backup] Could not remove the unfinished backup folder %s", name),
    );
  }
}

/**
 * Create Backup: a folder in the backups folder with the profile ZIP, the restore notes and the data. It is written
 * under a hidden name and gets `backupName` once it is complete, or that name with a number when a backup made in the
 * same second has it. Returns the name it got.
 */
export async function createBackupFolder(db: DB, backupName: string): Promise<string> {
  const dataDir = getDataDir();
  const backupsRoot = getBackupsRoot();
  const unfinishedName = `${UNFINISHED_BACKUP_PREFIX}${crypto.randomUUID().slice(0, 8)}`;
  const backupDir = join(backupsRoot, unfinishedName);

  let written = backupDir;
  let name = "";
  backupNamesInUse.add(unfinishedName);
  try {
    await removeUnfinishedBackupFolders();
    await mkdir(backupDir, { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
    await writeNativeProfileZip(db, join(backupDir, "marinara-profile.zip"), true);
    await writeFile(join(backupDir, "RESTORE.txt"), buildBackupRestoreNotes(), {
      encoding: "utf8",
      mode: PRIVATE_FILE_MODE,
    });

    await copyPersistedEncryptionKey(dataDir, backupDir);

    // Copy data directories.
    for (const dirName of BACKUP_DIRS) {
      const src = resolveBackupDir(dataDir, dirName);
      if (existsSync(src)) {
        // The writer lease is per-process runtime state (owner.json, plus a live socket on Docker and
        // Termux that cp cannot copy); a restored copy blocks startup on another host (#6083). The kept message index
        // is made again from the message files, and would match none of the restored ones.
        const leftOut =
          dirName === DATA_FOLDERS.storage
            ? [STORAGE_WRITER_LEASE_FILENAME, MESSAGE_INDEX_CACHE_FILENAME].map((name) => join(src, name))
            : [];
        await cp(src, join(backupDir, dirName), { recursive: true, filter: (source) => !leftOut.includes(source) });
      }
    }

    await hardenPrivateBackupTree(backupDir);
    // The profile ZIP, the notes and the key are on disk for good before the folder is listed as a backup.
    // ponytail: the copied data folders are left to the operating system, so a power cut seconds later can lose files
    // of theirs. Flushing each took a backup of 2,400 files from 1.6 to 5 seconds; do that if by-hand restores need it.
    for (const entry of await readdir(backupDir, { withFileTypes: true })) {
      if (entry.isFile()) await flushFile(join(backupDir, entry.name), true);
    }
    await flushDirectory(backupDir, true);

    // Checked and reserved in one step, so two backups that end together can't both see the name as free.
    const taken = (candidate: string) => backupNamesInUse.has(candidate) || existsSync(join(backupsRoot, candidate));
    name = backupName;
    for (let number = 2; taken(name); number++) name = `${backupName}-${number}`;
    backupNamesInUse.add(name);
    await renameWithRetry(backupDir, join(backupsRoot, name));
    written = join(backupsRoot, name);
    await flushDirectory(backupsRoot, true);
    return name;
  } catch (error) {
    await rm(written, { recursive: true, force: true }).catch((removeError: unknown) =>
      logger.warn(removeError, "[backup] Could not remove the failed backup folder %s", written),
    );
    throw error;
  } finally {
    backupNamesInUse.delete(unfinishedName);
    backupNamesInUse.delete(name);
  }
}

/** The `marinara-backup-*` folders in the backups folder, newest first. */
export function listBackupFolders(): Array<{ name: string; createdAt: string }> {
  const backupsRoot = getBackupsRoot();
  if (!existsSync(backupsRoot)) return [];

  return (
    readdirSync(backupsRoot)
      // The name first: a hidden folder may be gone, renamed, before stat reaches it.
      .filter((name) => name.startsWith("marinara-backup-") && statSync(join(backupsRoot, name)).isDirectory())
      .map((name) => {
        const p = join(backupsRoot, name);
        const st = statSync(p);
        return { name, createdAt: st.birthtime.toISOString() };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  );
}

/**
 * Deletes the backup folder `name` from the backups folder; false when there is none. The caller checks the name; a
 * name that leads outside the backups folder, or to the folder itself, throws.
 */
export async function removeBackupFolder(name: string): Promise<boolean> {
  // The caller's name check already rules out a way out of the folder; this is the same rule in the shape scanners
  // can follow.
  const backupsRoot = resolve(getBackupsRoot());
  const backupDir = resolve(backupsRoot, name);
  if (!backupDir.startsWith(`${backupsRoot}${sep}`)) throw new Error("Invalid backup name");

  if (!existsSync(backupDir)) return false;

  await rm(backupDir, { recursive: true, force: true });
  return true;
}

export async function createAvatarsFolder(avatarDir: string): Promise<void> {
  await mkdir(avatarDir, { recursive: true });
}

export function writeAvatarFile(avatarFile: string, bytes: Uint8Array): Promise<void> {
  return writeFile(avatarFile, bytes);
}

export function removeAvatarFile(avatarFile: string): Promise<void> {
  return rm(avatarFile, { force: true });
}
