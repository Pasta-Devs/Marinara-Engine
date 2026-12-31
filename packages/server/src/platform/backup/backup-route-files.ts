// The backup routes' file work: the backup folders Create Backup writes into the backups folder, the temporary
// archives that downloads, exports and uploads pass through, the size limit on a profile JSON upload, and the avatar
// files the legacy importer restores. services/backup decides what to write, and routes/backup.routes.ts answers the
// requests.
import { whileCopyingStorage } from "../../db/storage-copy-hold.js";
import { Transform } from "node:stream";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { createReadStream, createWriteStream, existsSync, readdirSync, statSync } from "node:fs";
import { chmod, copyFile, cp, lstat, mkdir, writeFile, stat, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { pipeline } from "node:stream/promises";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { getDataDir } from "../../utils/data-dir.js";
import { sha256Hex } from "../../utils/sha256.js";
import { buildBackupRestoreNotes } from "../../services/backup/profile-archive-rules.js";
import { isTemporaryFile, renameWithRetry } from "../atomic-write.js";
import { isMessageIndexCacheFile } from "../message-index-cache.js";
import { DATA_FOLDERS, isWriterLeaseFolder } from "../data-layout.js";
import { flushDirectory, flushFile } from "../durable-file.js";
import { isMissing } from "../folder-file-store.js";
import { hostName, processNamespace } from "../host-machine.js";
import { processIsAlive } from "../session-postmortem.js";
import { getBackupsRoot, hardenPrivateBackupTree, PRIVATE_DIRECTORY_MODE } from "./backups-folder.js";
import { BACKUP_DIRS, copyPersistedEncryptionKey, resolveBackupDir, writeNativeProfileZip } from "./profile-archive.js";
import { PRIVATE_FILE_MODE } from "./stored-zip.js";

export const BACKUP_DOWNLOAD_PREFIX = "marinara-backup-download-";
export const PROFILE_EXPORT_PREFIX = "marinara-profile-export-";

/**
 * This computer or container, in the name of a temporary folder. A container's own temporary folder is on its root file
 * system. One that is mounted can be shared with a container of the same name that counts its processes apart, so there
 * the mark holds the process namespace too.
 */
function hostMark(): string {
  let namespace = processNamespace();
  if (namespace && statSync(tmpdir()).dev === statSync("/").dev) namespace = "";
  return sha256Hex(`${hostName()} ${namespace}`).slice(0, 8);
}

/**
 * A prepared download's temporary folder: its prefix, the process that made it and where that runs, and mkdtemp's six
 * letters. Versions up to 2.5.4 left the two in the middle out.
 */
const DOWNLOAD_FOLDER = new RegExp(
  `^(?:${BACKUP_DOWNLOAD_PREFIX}|${PROFILE_EXPORT_PREFIX})(?:(\\d+)-([0-9a-f]{8})-)?[A-Za-z0-9]{6}$`,
  "u",
);
/** The temporary folders this run made. A clean-up takes none of them. */
const foldersOfThisRun = new Set<string>();

/** A new temporary folder named from `prefix`, and the path of `fileName` inside it. */
export async function createTemporaryArchivePath(prefix: string, fileName: string) {
  const dir = await mkdtemp(join(tmpdir(), `${prefix}${process.pid}-${hostMark()}-`));
  foldersOfThisRun.add(basename(dir));
  return { dir, path: join(dir, fileName) };
}

export function removeTemporaryFolder(dirPath: string): Promise<void> {
  return rm(dirPath, { recursive: true, force: true });
}

/**
 * Deletes the prepared downloads an earlier run left in the temporary folder: a server that is killed or crashes can't
 * delete them itself, and each can be as large as the whole library (#11731). It takes only a folder, never a link, that
 * has a name made here and belongs to this account. While the process in the name runs, a second Engine may be writing
 * it. When that can't be asked, because the name has none or another computer or container made it, the folder goes a
 * day after its last change: a finished download is given up after an hour.
 */
export async function removeLeftoverDownloads(): Promise<void> {
  const parent = tmpdir();
  const names = await readdir(parent).catch((error: unknown) => {
    logger.warn(error, "[backup] Could not look for downloads an earlier run left");
    return [];
  });
  for (const name of names) {
    const made = DOWNLOAD_FOLDER.exec(name);
    if (!made || foldersOfThisRun.has(name)) continue;
    const path = join(parent, name);
    try {
      const folder = await lstat(path);
      if (!folder.isDirectory() || (process.getuid && folder.uid !== process.getuid())) continue;
      const pid = Number(made[1]);
      const inUse =
        made[2] === hostMark()
          ? // A restarted container often gives the server the same process id again.
            pid !== process.pid && processIsAlive(pid)
          : Date.now() - folder.mtimeMs < 24 * 60 * 60 * 1_000;
      if (inUse) continue;
      await removeTemporaryFolder(path);
      logger.info("[backup] Removed %s, a download an earlier run left", name);
    } catch (error) {
      if (!isMissing(error)) logger.warn(error, "[backup] Could not remove %s, a download an earlier run left", name);
    }
  }
}

export async function archiveFileSize(archivePath: string): Promise<number> {
  return (await stat(archivePath)).size;
}

export function openArchiveFile(archivePath: string) {
  return createReadStream(archivePath);
}

/** Streams an upload or an export to `archivePath`. Full backups can exceed the profile limit, so nothing is buffered. */
export async function writeArchiveStream(file: NodeJS.ReadableStream, archivePath: string): Promise<void> {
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

/** Whether `path` is no longer there: the folder it was in lists it no more, or is gone itself. */
async function isGone(path: string): Promise<boolean> {
  try {
    return !(await readdir(dirname(path))).includes(basename(path));
  } catch (error) {
    if (isMissing(error)) return true;
    throw error;
  }
}

/** One entry of copyDataFolder: a folder with what is in it, a file, or a link as a link. */
async function copyEntry(source: string, destination: string, leaveOut: (path: string) => boolean, again = true) {
  if (leaveOut(source)) return;
  let names: string[];
  try {
    const stats = await lstat(source);
    if (stats.isFile()) return await copyFile(source, destination);
    if (!stats.isDirectory()) return await cp(source, destination);
    names = await readdir(source);
  } catch (error) {
    // A backup folder that was removed gives the same error, and so does a name that is listed and can't be opened,
    // as one that is not UTF-8. Those files are missing from the backup, so only a source that is gone is let go.
    if (!isMissing(error)) throw error;
    if (await isGone(source)) {
      logger.debug("[backup] %s was gone before it could be copied", source);
      return;
    }
    // Once more, for a file that was moved away and replaced, as an updated Google font is.
    if (!again) throw error;
    return copyEntry(source, destination, leaveOut, false);
  }
  await mkdir(destination);
  for (const name of names) await copyEntry(join(source, name), join(destination, name), leaveOut);
}

/**
 * Copies `folder` as cp does, but goes on when a file or folder in it is gone by the time its turn comes: the Engine and
 * the person work on while it is copied. cp ends there with ENOENT, and its filter, the only say a caller has, comes
 * before it looks (#11479). cp still makes the folder, with its own refusals: one that holds the backup, for example.
 */
async function copyDataFolder(folder: string, destination: string, leaveOut: (path: string) => boolean) {
  await cp(folder, destination, { recursive: true, filter: (path) => path === folder });
  // A folder that is a link to another place is copied as that link.
  if (!(await lstat(destination)).isDirectory()) return;
  // cp gives it the original's mode, which may refuse new files. It ends with this one (hardenPrivateBackupTree).
  await chmod(destination, PRIVATE_DIRECTORY_MODE);
  for (const name of await readdir(folder)) await copyEntry(join(folder, name), join(destination, name), leaveOut);
  // Throws when the folder itself is gone, as with a drive that was unplugged: every file in it looked deleted then.
  await stat(folder);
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

    // A table conversion waits while the folders are copied (#12231).
    await whileCopyingStorage(async () => {
      // Copy data directories.
      for (const dirName of BACKUP_DIRS) {
        const src = resolveBackupDir(dataDir, dirName);
        if (existsSync(src)) {
          // The writer lease is per-process runtime state (owner.json, plus a live socket on Docker and
          // Termux that cp cannot copy); a restored copy blocks startup on another host (#6083).
          const ofThisProcess = (path: string) => isWriterLeaseFolder(path) || isMessageIndexCacheFile(path);
          await copyDataFolder(
            src,
            join(backupDir, dirName),
            (path) =>
              isTemporaryFile(basename(path)) ||
              (dirName === DATA_FOLDERS.storage && ofThisProcess(relative(src, path))),
          );
        }
      }
    });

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
