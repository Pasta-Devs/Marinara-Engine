// The files Professor Mari's record changes leave under the storage folder's journal/ (#10605): one journal file per
// change, the history, and one file per change that can still be undone. services/mari-db/mari-db.service.ts decides what
// goes in them. Plain file work, so a phone runs this module as it is (platform-web/runs-unchanged.txt, #11270).
import { existsSync, readdirSync, rmSync } from "node:fs";
import { appendFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join, resolve, sep } from "node:path";
import { getFileStorageDir } from "../config/runtime-config.js";
import { logger } from "../lib/logger.js";
import { writeFileAtomic } from "./atomic-write.js";
import { newId } from "../utils/id-generator.js";

export function mariDbJournalDir() {
  return join(getFileStorageDir(), "journal");
}

/** The storage folder's own name, which `mari db` help shows beside the journal folder. */
export function mariDbStorageFolderName() {
  return basename(getFileStorageDir());
}

function historyPath() {
  return join(mariDbJournalDir(), "mari-db-history.jsonl");
}

export function mariDbHistoryExists() {
  return existsSync(historyPath());
}

export function readMariDbHistory(): Promise<string> {
  return readFile(historyPath(), "utf8");
}

export async function clearMariDbHistory(): Promise<void> {
  await mkdir(mariDbJournalDir(), { recursive: true });
  await writeFile(historyPath(), "", "utf8");
}

export async function appendMariDbHistory(line: string): Promise<void> {
  await mkdir(mariDbJournalDir(), { recursive: true });
  await appendFile(historyPath(), line, "utf8");
}

/** Writes one operation's journal file under the journal folder and returns its path. */
export async function writeMariDbJournal(filename: string, text: string): Promise<string> {
  const dir = mariDbJournalDir();
  await mkdir(dir, { recursive: true });
  const path = join(dir, filename);
  await writeFile(path, text, "utf8");
  return path;
}

function pendingDir() {
  return join(mariDbJournalDir(), "pending");
}

export function pendingSidecarPath(id: string) {
  // Defense-in-depth against path traversal: every caller already passes a server-generated
  // newId() (a 21-char nanoid) or a route id that first matched a pending record, so a traversal
  // value can't reach here — but never build a filesystem path from an id that isn't a safe token.
  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new Error(`Invalid pending review id: ${id}`);
  }
  // The id check already rules out a way out of the folder; this is the same rule in the shape scanners can follow.
  const folder = resolve(pendingDir());
  const path = resolve(folder, `${id}.json`);
  if (!path.startsWith(`${folder}${sep}`)) {
    throw new Error(`Invalid pending review id: ${id}`);
  }
  return path;
}

export async function writePendingSidecarFile(finalPath: string, text: string): Promise<void> {
  await mkdir(pendingDir(), { recursive: true });
  await writeFileAtomic(finalPath, text);
}

// rmSync({ force: true }) only swallows ENOENT; on Windows a locked or AV-held file still
// throws EPERM/EBUSY/EISDIR. Sidecar cleanup is always best-effort, so never let it propagate.
export function safeRm(path: string): void {
  try {
    rmSync(path, { force: true });
  } catch (err) {
    logger.warn(err, "[mari-db] failed to remove pending review file %s", path);
  }
}

/** Awaited: a phone tells of a rename its storage refused only to a caller that waits for it. */
export async function retirePendingSidecar(id: string): Promise<string | null> {
  const finalPath = pendingSidecarPath(id);
  if (!existsSync(finalPath)) return null;
  const retiredPath = `${finalPath}.${process.pid}.${newId()}.done`;
  try {
    await rename(finalPath, retiredPath);
    return retiredPath;
  } catch (err) {
    logger.warn(err, "[mari-db] failed to retire pending review %s", id);
    // A phone's storage may move the file and then refuse. It goes back, since the next start deletes retired files.
    if (existsSync(retiredPath) && !existsSync(finalPath)) {
      await rename(retiredPath, finalPath).catch((undoErr: unknown) =>
        logger.warn(undoErr, "[mari-db] failed to put pending review %s back", id),
      );
    }
    throw err;
  }
}

/** Puts a retired review file back under its id. Rejects when it cannot. */
export async function reactivatePendingSidecarFile(retiredPath: string, id: string): Promise<void> {
  await rename(retiredPath, pendingSidecarPath(id));
}

/** The pending reviews folder's file names, or null when the folder does not exist. */
export function listPendingSidecarFiles(): string[] | null {
  const dir = pendingDir();
  if (!existsSync(dir)) return null;
  return readdirSync(dir);
}

export function pendingSidecarFilePath(file: string) {
  return join(pendingDir(), file);
}

/** The review id a pending review file's name holds. */
export function pendingSidecarFileId(file: string) {
  return basename(file, ".json");
}

/** Read asynchronously: a phone has no file's bytes at hand for a synchronous read. */
export function readPendingSidecarFile(path: string): Promise<string> {
  return readFile(path, "utf8");
}
