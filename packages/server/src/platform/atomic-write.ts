// Whole-file writes through a hidden temporary name and a rename (#10605), so readers see the old or the new content.
import { randomBytes } from "node:crypto";
import { renameSync, rmSync, writeFileSync } from "node:fs";
import { rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

type AtomicWriteOptions = { mode?: number };

// Windows refuses a rename for a moment while a scanner, indexer or viewer holds either name
// open without delete sharing. Retry briefly, then let the error reach the caller.
const RENAME_RETRY_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);
const RENAME_RETRY_DELAYS_MS = [20, 40, 80, 160];

function shouldRetryRename(error: unknown, attempt: number): boolean {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return attempt < RENAME_RETRY_DELAYS_MS.length && code !== undefined && RENAME_RETRY_CODES.has(code);
}

export async function renameWithRetry(
  from: string,
  to: string,
  renameOnce: (from: string, to: string) => Promise<void> = rename,
): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await renameOnce(from, to);
    } catch (error) {
      if (!shouldRetryRename(error, attempt)) throw error;
      await new Promise((resolve) => setTimeout(resolve, RENAME_RETRY_DELAYS_MS[attempt]));
    }
  }
}

export function renameWithRetrySync(
  from: string,
  to: string,
  renameOnce: (from: string, to: string) => void = renameSync,
): void {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return renameOnce(from, to);
    } catch (error) {
      if (!shouldRetryRename(error, attempt)) throw error;
      pauseSync(RENAME_RETRY_DELAYS_MS[attempt]!);
    }
  }
}

/**
 * Blocks the thread for `ms`, where it may. A web view's page has no SharedArrayBuffer (Android), or has one only when
 * cross-origin isolated and may not wait on its main thread (iOS), so the phone build tries again at once (#11270).
 */
function pauseSync(ms: number): void {
  if (typeof SharedArrayBuffer !== "function") return;
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    // A page's main thread may not wait.
  }
}

// The names of temporary files (#11479). Whatever writes one in a folder that backups copy takes its name from one of the
// next two functions. Backups leave such files out by isTemporaryFile, so change the three together.

/**
 * A hidden, unique name beside the target ("wx" refuses a clash): same filesystem for the rename, and listings that
 * skip dotfiles or `.tmp` never show a half-written file.
 */
export function temporaryPathFor(path: string): string {
  return join(dirname(path), `.${basename(path)}.${randomBytes(6).toString("hex")}.tmp`);
}

/** The table store's, for a table's file and its .bak (durable-file.ts). */
export function storeTemporaryPathFor(path: string): string {
  return `${path}.tmp-${process.pid}-${Date.now()}`;
}

/** Whether a file of this name is still being written, or was when its writer stopped. */
export function isTemporaryFile(name: string): boolean {
  return /^\..+\.[0-9a-f]{12}\.tmp$|\.tmp-\d+-\d+$/u.test(name);
}

/**
 * Write a whole file so readers see the old or the new content, never half of it.
 * `data` may be a stream, written to the temporary name as it arrives.
 * The parent directory must exist. No fsync: use file-backed-store for data that
 * must survive power loss.
 */
export async function writeFileAtomic(
  path: string,
  data: string | Uint8Array | AsyncIterable<Uint8Array>,
  options: AtomicWriteOptions = {},
): Promise<void> {
  const temp = temporaryPathFor(path);
  try {
    await writeFile(temp, data, { flag: "wx", mode: options.mode });
    await renameWithRetry(temp, path);
  } catch (error) {
    await rm(temp, { force: true }).catch(() => undefined);
    throw error;
  }
}

export function writeFileAtomicSync(path: string, data: string | Uint8Array, options: AtomicWriteOptions = {}): void {
  const temp = temporaryPathFor(path);
  try {
    writeFileSync(temp, data, { flag: "wx", mode: options.mode });
    renameWithRetrySync(temp, path);
  } catch (error) {
    try {
      rmSync(temp, { force: true });
    } catch {
      /* best-effort cleanup */
    }
    throw error;
  }
}
