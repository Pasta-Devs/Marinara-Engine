// Durable files for the table store: fsync, writes that keep a .bak, quarantine of unreadable files, and JSON
// loads that fall back to the .bak.
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  renameSync,
  statSync,
} from "node:fs";
import { chmod, copyFile, open, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { isStorageYieldingSerializeEnabled } from "../config/runtime-config.js";
import { ShardFilesNotReadyError } from "../db/shard-file-wait.js";
import { logger } from "../lib/logger.js";
import { storeTemporaryPathFor } from "./atomic-write.js";
import { isWriterLeaseFolder } from "./data-layout.js";
import { writerLeaseLivenessPath } from "./writer-lease.js";

const PRIVATE_DIRECTORY_MODE = 0o700;
const PRIVATE_FILE_MODE = 0o600;

function hardenPrivateStorageTree(rootDir: string) {
  if (process.platform === "win32") return;
  const pending = [rootDir];
  const failures: Error[] = [];
  const applyPrivateMode = (path: string, mode: number) => {
    try {
      if ((statSync(path).mode & 0o077) !== 0) chmodSync(path, mode);
      if ((statSync(path).mode & 0o077) !== 0) throw new Error("group or other permission bits remain set");
    } catch (error) {
      try {
        if ((statSync(path).mode & 0o077) === 0) return;
      } catch {
        // Retain the original permission failure below.
      }
      failures.push(new Error(`Could not apply private permissions to ${path}`, { cause: error }));
    }
  };
  while (pending.length > 0) {
    const current = pending.pop()!;
    applyPrivateMode(current, PRIVATE_DIRECTORY_MODE);
    let entries: import("node:fs").Dirent[];
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch (error) {
      failures.push(new Error(`Could not inspect storage directory ${current}`, { cause: error }));
      continue;
    }
    for (const entry of entries) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) pending.push(path);
      // The one socket the storage folder may hold is a lease's, also in a lease folder a killed process left (#11486).
      else if (
        entry.isFile() ||
        (entry.isSocket() &&
          path === writerLeaseLivenessPath(current) &&
          isWriterLeaseFolder(relative(rootDir, current)))
      ) {
        applyPrivateMode(path, PRIVATE_FILE_MODE);
      } else failures.push(new Error(`Storage contains an unsupported filesystem entry: ${path}`));
    }
  }
  if (failures.length > 0) {
    throw new AggregateError(failures, "[file-storage] Private storage permissions could not be established");
  }
}

export type QuarantinedStorageTable = {
  table: string;
  files: Array<{
    from: string;
    to: string;
  }>;
};

const isWindows = process.platform === "win32";
const warnedFlushFailures = new Set<string>();

export function warnFlushFailure(kind: "file" | "directory", path: string, err: unknown) {
  const key = `${kind}:${path}`;
  if (warnedFlushFailures.has(key)) {
    logger.debug(err, "[file-storage] Failed to fsync %s %s", kind, path);
    return;
  }
  warnedFlushFailures.add(key);
  logger.warn(
    err,
    "[file-storage] Failed to fsync %s %s; crash recovery may rely on the operating system write cache.",
    kind,
    path,
  );
}

/** What a flush reports when the disk failed or is full, and not when the filesystem has no fsync. */
const LOST_WRITE_CODES = new Set(["EIO", "ENOSPC", "EDQUOT"]);
export const lostWrite = (error: unknown) => LOST_WRITE_CODES.has((error as NodeJS.ErrnoException | null)?.code ?? "");

/** With `required`, a flush that says the disk lost the write throws. A filesystem without fsync only logs. */
async function flushFile(path: string, required = false) {
  let handle: import("node:fs/promises").FileHandle | null = null;
  try {
    // Windows FlushFileBuffers requires a writable file handle. Opening the
    // just-written snapshot with r+ keeps fsync effective there without
    // truncating or rewriting the file.
    handle = await open(path, "r+");
    await handle.sync();
  } catch (err) {
    if (required && lostWrite(err)) throw err;
    // Best effort only. Some mobile filesystems reject fsync for app data.
    warnFlushFailure("file", path, err);
  } finally {
    if (handle !== null) {
      try {
        await handle.close();
      } catch {
        /* ignore */
      }
    }
  }
}

async function flushDirectory(path: string, required = false) {
  if (isWindows) {
    // Node cannot open/flush directory handles on Windows. File handles are
    // still flushed above; the directory metadata flush remains POSIX-only.
    return;
  }

  let handle: import("node:fs/promises").FileHandle | null = null;
  try {
    handle = await open(path, "r");
    await handle.sync();
  } catch (err) {
    if (required && lostWrite(err)) throw err;
    // Directory fsync is best effort across filesystems/platforms.
    warnFlushFailure("directory", path, err);
  } finally {
    if (handle !== null) {
      try {
        await handle.close();
      } catch {
        /* ignore */
      }
    }
  }
}

function looksNulFilled(path: string): boolean {
  // Cheap heuristic: a hard-crash-corrupted file shows up as NUL bytes from
  // byte 0, or as 0 length if the truncate landed but no writes flushed.
  // JSON tables/manifests always start with a printable character ([ or {),
  // so either case means the file is unusable as a backup source.
  let fd: number | null = null;
  try {
    fd = openSync(path, "r");
    const buf = Buffer.alloc(1);
    const bytesRead = readSync(fd, buf, 0, 1, 0);
    if (bytesRead === 0) return true;
    return buf[0] === 0;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

/**
 * UTF-16 code units per write when sliced saves are on. Encoding a whole large shard in one writeFile call blocked
 * the event loop for about 240 ms on a 100 MB chat (#10574); a slice this size encodes in a few milliseconds.
 */
const WRITE_SLICE_CHARS = 2 * 1024 * 1024;

/**
 * Cuts text into slices of at most `sliceChars` code units (one more when a cut would split a surrogate pair, so
 * an emoji never turns into two replacement characters). Joined, the slices are exactly `content`.
 * ponytail: the first cut still flattens the serializer's concatenated string in one step (about 100 ms for a
 * 100 MB shard). Serializing straight into slice-sized chunks would remove that; worth it only for bigger chats.
 */
function* textWriteSlices(content: string, sliceChars = WRITE_SLICE_CHARS): Generator<string> {
  let start = 0;
  while (start < content.length) {
    let end = Math.min(content.length, start + sliceChars);
    const last = content.charCodeAt(end - 1);
    if (end < content.length && last >= 0xd800 && last <= 0xdbff) end += 1;
    yield content.slice(start, end);
    start = end;
  }
}

async function atomicWriteFile(
  path: string,
  content: string | Iterable<string>,
  options: { refreshBackup?: boolean; requireFlush?: boolean } = {},
) {
  mkdirSync(dirname(path), { recursive: true, mode: PRIVATE_DIRECTORY_MODE });
  const tmpPath = storeTemporaryPathFor(path);
  const refreshBackup = options.refreshBackup ?? true;
  try {
    // Refresh the .bak via tmp + fsync + rename so a hard crash mid-write
    // can't leave both main and backup zero-filled (NTFS allocates blocks
    // and updates metadata before the cache manager flushes data).
    //
    // Skip the refresh when either:
    //   1. Caller opted out (refreshBackup=false): this write is repairing a
    //      file just recovered from .bak, so the still-corrupt primary is not
    //      valid backup input.
    //   2. The existing main is NUL-corrupted: copying garbage over a valid
    //      .bak would destroy the recovery source.
    if (refreshBackup && existsSync(path) && !looksNulFilled(path)) {
      const bakPath = `${path}.bak`;
      const bakTmpPath = storeTemporaryPathFor(bakPath);
      try {
        await copyFile(path, bakTmpPath);
        if (process.platform !== "win32") await chmod(bakTmpPath, PRIVATE_FILE_MODE);
        await flushFile(bakTmpPath);
        await rename(bakTmpPath, bakPath);
        await flushDirectory(dirname(bakPath));
      } catch (err) {
        try {
          if (existsSync(bakTmpPath)) await unlink(bakTmpPath);
        } catch {
          /* ignore */
        }
        logger.error(
          err,
          "[file-storage] Failed to refresh backup durably; backup may be stale and unusable for crash recovery (path=%s)",
          bakPath,
        );
      }
    }
    // Sliced: writeFile encodes and writes one slice at a time and awaits each write, so other requests run between.
    const data =
      typeof content === "string" && isStorageYieldingSerializeEnabled() && content.length > WRITE_SLICE_CHARS
        ? textWriteSlices(content)
        : content;
    await writeFile(tmpPath, data, { mode: PRIVATE_FILE_MODE });
    await flushFile(tmpPath, options.requireFlush);
    await rename(tmpPath, path);
    await flushDirectory(dirname(path), options.requireFlush);
  } catch (err) {
    try {
      if (existsSync(tmpPath)) await unlink(tmpPath);
    } catch {
      /* ignore */
    }
    throw err;
  }
}

type ParseResult<T> = {
  value: T;
  recoveredFromBackup: boolean;
  recoveredFromFallback: boolean;
  unreadablePaths: string[];
};

type QuarantinedFile = QuarantinedStorageTable["files"][number];

function describeStaleness(mainPath: string, backupPath: string): string {
  try {
    const mainMs = statSync(mainPath).mtimeMs;
    const bakMs = statSync(backupPath).mtimeMs;
    const deltaMs = Math.max(0, mainMs - bakMs);
    if (deltaMs < 1000) return "less than a second";
    const seconds = Math.floor(deltaMs / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ${minutes % 60}m`;
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  } catch {
    return "unknown";
  }
}

function corruptionTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function quarantinePath(path: string, timestamp: string) {
  let candidate = `${path}.corrupt-${timestamp}`;
  let suffix = 1;
  while (existsSync(candidate)) {
    suffix += 1;
    candidate = `${path}.corrupt-${timestamp}-${suffix}`;
  }
  return candidate;
}

async function quarantineUnrecoverableFiles(paths: string[], context: string): Promise<QuarantinedFile[]> {
  const timestamp = corruptionTimestamp();
  const quarantined: QuarantinedFile[] = [];
  const uniquePaths = [...new Set(paths)];
  for (const from of uniquePaths) {
    if (!existsSync(from)) continue;
    const to = quarantinePath(from, timestamp);
    try {
      await rename(from, to);
      quarantined.push({ from, to });
    } catch (err) {
      logger.error(
        err,
        "[file-storage] Failed to quarantine unrecoverable %s file %s; leaving it in place.",
        context,
        from,
      );
    }
  }
  return quarantined;
}

/** unlink that tolerates ONLY a missing file; every other failure propagates. */
async function unlinkIgnoringMissing(path: string) {
  try {
    await unlink(path);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") throw err;
  }
}

async function preserveMalformedRowSource(path: string, table: string): Promise<QuarantinedFile[]> {
  if (!existsSync(path)) return [];
  const to = quarantinePath(path, corruptionTimestamp());
  try {
    await copyFile(path, to);
    if (process.platform !== "win32") await chmod(to, PRIVATE_FILE_MODE);
    return [{ from: path, to }];
  } catch (err) {
    logger.error(
      err,
      "[file-storage] Failed to preserve table %s source %s before removing malformed rows.",
      table,
      path,
    );
    return [];
  }
}

/**
 * Synchronous twins of the two quarantine helpers above, for the lazy
 * unit-load path (#5592): shard loading happens inside synchronous
 * query evaluation (count/select/update/delete are sync up to their builder
 * boundary), so the recovery pipeline it reuses cannot await.
 */
function quarantineUnrecoverableFilesSync(paths: string[], context: string): QuarantinedFile[] {
  const timestamp = corruptionTimestamp();
  const quarantined: QuarantinedFile[] = [];
  for (const from of [...new Set(paths)]) {
    if (!existsSync(from)) continue;
    const to = quarantinePath(from, timestamp);
    try {
      renameSync(from, to);
      quarantined.push({ from, to });
    } catch (err) {
      logger.error(
        err,
        "[file-storage] Failed to quarantine unrecoverable %s file %s; leaving it in place.",
        context,
        from,
      );
    }
  }
  return quarantined;
}

function preserveMalformedRowSourceSync(path: string, table: string): QuarantinedFile[] {
  if (!existsSync(path)) return [];
  const to = quarantinePath(path, corruptionTimestamp());
  try {
    copyFileSync(path, to);
    if (process.platform !== "win32") chmodSync(to, PRIVATE_FILE_MODE);
    return [{ from: path, to }];
  } catch (err) {
    logger.error(
      err,
      "[file-storage] Failed to preserve table %s source %s before removing malformed rows.",
      table,
      path,
    );
    return [];
  }
}

/**
 * Reads and parses one JSON file with .bak fallback. `validateRoot` extends "unreadable" from "does not parse" to
 * "parses to the wrong shape" (#5601): a shard file whose root is valid JSON but not an array would otherwise load
 * as ZERO rows with no error, no quarantine, and a valid .bak sitting unused. A failed validation throws inside
 * the same read step, so the recovery ladder (backup fallback, then fallback-with-unreadablePaths for the
 * quarantine machinery downstream) applies to shape corruption identically.
 *
 * A ShardFilesNotReadyError from a read is passed on, never recovered from: a host that reads files asynchronously
 * throws it for a file the store did not wait for (#11270). Treated as corruption, it would quarantine a sound
 * file and load it as empty. Node's file reads never throw it.
 */
function parseJsonFile<T>(path: string, fallback: T, validateRoot?: (value: unknown) => boolean): ParseResult<T> {
  const read = (filePath: string): T => {
    const value = JSON.parse(readFileSync(filePath, "utf8")) as T;
    if (validateRoot && !validateRoot(value)) {
      throw new Error(`Valid JSON with an unexpected root shape in ${filePath}`);
    }
    return value;
  };
  if (!existsSync(path)) {
    const backupPath = `${path}.bak`;
    if (existsSync(backupPath)) {
      try {
        const value = read(backupPath);
        logger.warn(
          "[file-storage] %s is missing; recovering from %s. A fresh primary snapshot will be written on next save.",
          path,
          backupPath,
        );
        return {
          value,
          recoveredFromBackup: true,
          recoveredFromFallback: false,
          unreadablePaths: [],
        };
      } catch (backupErr) {
        if (backupErr instanceof ShardFilesNotReadyError) throw backupErr;
        logger.error(
          backupErr,
          "[file-storage] %s is missing and backup %s could not be used; continuing with fallback data.",
          path,
          backupPath,
        );
        return {
          value: fallback,
          recoveredFromBackup: false,
          recoveredFromFallback: true,
          unreadablePaths: [backupPath],
        };
      }
    }
    return { value: fallback, recoveredFromBackup: false, recoveredFromFallback: false, unreadablePaths: [] };
  }
  try {
    return {
      value: read(path),
      recoveredFromBackup: false,
      recoveredFromFallback: false,
      unreadablePaths: [],
    };
  } catch (err) {
    if (err instanceof ShardFilesNotReadyError) throw err;
    const backupPath = `${path}.bak`;
    if (existsSync(backupPath)) {
      const staleness = describeStaleness(path, backupPath);
      try {
        const value = read(backupPath);
        logger.error(
          err,
          "[file-storage] %s is corrupt; recovering from %s (backup is %s older). Edits made since the backup are unrecoverable.",
          path,
          backupPath,
          staleness,
        );
        return {
          value,
          recoveredFromBackup: true,
          recoveredFromFallback: false,
          unreadablePaths: [],
        };
      } catch (backupErr) {
        if (backupErr instanceof ShardFilesNotReadyError) throw backupErr;
        logger.error(
          err,
          "[file-storage] %s is corrupt and backup %s could not be used (backup is %s older); continuing with fallback data. Data in the primary and backup files is unrecoverable.",
          path,
          backupPath,
          staleness,
        );
        logger.error(backupErr, "[file-storage] Backup %s parse failure while recovering %s.", backupPath, path);
        return {
          value: fallback,
          recoveredFromBackup: false,
          recoveredFromFallback: true,
          unreadablePaths: [path, backupPath],
        };
      }
    }
    logger.error(
      err,
      "[file-storage] %s is corrupt and no usable backup exists; continuing with fallback data. Data in this file is unrecoverable.",
      path,
    );
    return { value: fallback, recoveredFromBackup: false, recoveredFromFallback: true, unreadablePaths: [path] };
  }
}

export {
  atomicWriteFile,
  corruptionTimestamp,
  flushDirectory,
  flushFile,
  hardenPrivateStorageTree,
  parseJsonFile,
  preserveMalformedRowSource,
  preserveMalformedRowSourceSync,
  PRIVATE_DIRECTORY_MODE,
  PRIVATE_FILE_MODE,
  quarantineUnrecoverableFiles,
  quarantineUnrecoverableFilesSync,
  textWriteSlices,
  unlinkIgnoringMissing,
};
