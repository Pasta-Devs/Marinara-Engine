// The files that hold the messages queued for Professor Mari (#10605): one JSON file per chat under
// DATA_DIR/storage/mari-pending. services/professor-mari/workspace-pending-store.ts keeps the queue; this module reads
// and writes the files for it.
import { mkdir, readFile, rm, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { getFileStorageDir } from "../config/runtime-config.js";
import { writeFileAtomic } from "../utils/atomic-write.js";
import { isSafePendingChatId, MariPendingStoreError } from "../services/professor-mari/workspace-pending-queue.js";

/** The folder the queued messages live in. The file tools' access policy refuses everything under it. */
export function getMariPendingDir() {
  return resolve(getFileStorageDir(), "mari-pending");
}

export function pendingFilePath(chatId: string) {
  if (!isSafePendingChatId(chatId)) {
    throw new MariPendingStoreError("bad_chat_id", "That chat id cannot be used for queued messages.");
  }
  // The id check already rules out a way out of the folder; this is the same rule in the shape scanners can follow.
  const folder = resolve(getMariPendingDir());
  const path = resolve(folder, `${chatId}.json`);
  if (!path.startsWith(`${folder}${sep}`)) {
    throw new MariPendingStoreError("bad_chat_id", "That chat id cannot be used for queued messages.");
  }
  return path;
}

/** The file's text, or null when there is no file. Throws when it exists but cannot be read. */
export async function readPendingFile(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw err;
  }
}

export async function writePendingFile(path: string, text: string): Promise<void> {
  await mkdir(getMariPendingDir(), { recursive: true });
  await writeFileAtomic(path, text, { mode: 0o600 });
}

export function removePendingFile(path: string): Promise<void> {
  return rm(path, { force: true });
}

/** The file's modification time and size. Throws when there is no file. */
export async function pendingFileSignature(path: string): Promise<{ mtimeMs: number; size: number }> {
  const stats = await stat(path);
  return { mtimeMs: stats.mtimeMs, size: stats.size };
}
