// Clear Data's files: emptying the data folder's media folders without blocking the server, counting what they hold,
// and the marker that remembers a clear the server stopped in the middle of. routes/admin.routes.ts decides what a
// clear removes and reports.
import { readFileSync } from "node:fs";
import { readdir, rm, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { logger } from "../lib/logger.js";
import { DATA_DIR } from "../utils/data-dir.js";

/** Parallel unlinks while clearing media folders. */
const EXPUNGE_FILE_CONCURRENCY = 8;
/** Written when a clear starts and removed when it finishes, so an interrupted clear can be finished later. */
const EXPUNGE_MARKER_FILENAME = "expunge-in-progress.json";

function expungeMarkerPath() {
  return join(DATA_DIR, EXPUNGE_MARKER_FILENAME);
}

/** The text of the marker an unfinished clear left. Throws when there is none. */
export function readExpungeMarker(): string {
  return readFileSync(expungeMarkerPath(), "utf8");
}

export function writeExpungeMarker(text: string): Promise<void> {
  return writeFile(expungeMarkerPath(), text, "utf8");
}

export function removeExpungeMarker(): Promise<void> {
  return unlink(expungeMarkerPath());
}

/**
 * Empties a folder without blocking the server: the old synchronous rmSync froze every request
 * for minutes on a big Windows library (antivirus scans each unlink), which looked like a crash.
 * Missing folders count as empty; entries that cannot be removed are skipped and counted out.
 */
export async function clearDirectory(dirPath: string, onProgress?: (removed: number) => void) {
  let entries: string[];
  try {
    entries = await readdir(dirPath);
  } catch {
    return 0;
  }
  let removed = 0;
  let next = 0;
  const worker = async () => {
    while (next < entries.length) {
      const full = join(dirPath, entries[next++]!);
      try {
        await rm(full, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
        removed++;
        onProgress?.(removed);
      } catch (err) {
        logger.warn(err, "Could not remove %s while clearing data", full);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(EXPUNGE_FILE_CONCURRENCY, entries.length) }, worker));
  return removed;
}

export async function countDirectoryEntries(dirPath: string) {
  try {
    return (await readdir(dirPath)).length;
  } catch {
    return 0;
  }
}
