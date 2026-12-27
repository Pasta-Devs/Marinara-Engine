// What a start learns from the `messages` shard files, kept as one JSON file for the next start (#11270). A start needs
// the chat of every message and which rows sit in another chat's file, and learning it anew means reading every message
// file whole. With this file it reads only those whose size or time changed (loadFileSnapshots in file-table-disk.ts).
//
// The message files stay the only truth. This file can be deleted at any time and costs the next start one full read;
// one that is damaged, or of another format or storage version, is ignored whole. An Engine without this code neither
// reads nor removes it, and backups leave it out.
import { logger } from "../lib/logger.js";
import { isRecord } from "../utils/large-json.js";
import { atomicWriteFile } from "./durable-file.js";

/** Beside manifest.json in the storage folder, never under tables/, whose names are tables and shards. */
export const MESSAGE_INDEX_CACHE_FILENAME = "message-index-cache.json";

/**
 * Whether a file directly in the storage folder is this one, or the temporary one a write of it leaves there until it
 * takes the name. Backups leave both out: the store makes the file again from the message files, and it would match none
 * of a restored backup's.
 */
export const isMessageIndexCacheFile = (name: string) => name.startsWith(MESSAGE_INDEX_CACHE_FILENAME);

/** Raise it when the fields below, or what the start reads out of a message file, change. */
const FORMAT = 1;

/** The longest stretch (ms) the text is built for before other work runs, as for a shard's save. */
const BUILD_BUDGET_MS = 12;

/** A file's size and modification time: both the same, and the file counts as unchanged. */
export type FileStamp = { size: number; mtimeMs: number };

/** What the start learned from one `messages` file. */
export type HarvestedRows = {
  /** Every message id, in row order. */
  ids: string[];
  /**
   * The chat that owns each id, as [index of the first id, owning key] where it changes. One entry for a file that
   * holds its own chat's rows only.
   */
  owners: Array<[number, string]>;
};

/** One `messages` file as it was read: `name` is its name without ".json". */
export type HarvestedShard = FileStamp & HarvestedRows & { name: string };

function isHarvestedShard(value: unknown): value is HarvestedShard {
  if (!isRecord(value)) return false;
  const { name, size, mtimeMs, ids, owners } = value;
  if (typeof name !== "string" || name === "") return false;
  if (!Number.isSafeInteger(size) || (size as number) < 0) return false;
  if (!Number.isFinite(mtimeMs) || (mtimeMs as number) <= 0) return false;
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) return false;
  if (!Array.isArray(owners) || (owners.length === 0) !== (ids.length === 0)) return false;
  let previous = -1;
  return owners.every((owner: unknown, position) => {
    if (!Array.isArray(owner) || owner.length !== 2) return false;
    const [first, key] = owner as [unknown, unknown];
    if (!Number.isSafeInteger(first) || typeof key !== "string" || key === "") return false;
    const inOrder = position === 0 ? first === 0 : (first as number) > previous && (first as number) < ids.length;
    previous = first as number;
    return inOrder;
  });
}

/**
 * The files the last start kept, by name. `read` gives the file's text or throws, as when there is none. Empty then, and
 * when any part of the text cannot be trusted.
 */
export function readMessageIndexCache(read: () => string, storageVersion: number): Map<string, HarvestedShard> {
  const none = new Map<string, HarvestedShard>();
  let value: unknown;
  try {
    value = JSON.parse(read());
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") {
      logger.debug(err, "[file-storage] The kept message index cannot be read; reading every message file");
    }
    return none;
  }
  const files = new Map<string, HarvestedShard>();
  const usable =
    isRecord(value) &&
    value.format === FORMAT &&
    value.storageVersion === storageVersion &&
    Array.isArray(value.files) &&
    value.files.every((file: unknown) => {
      if (!isHarvestedShard(file) || files.has(file.name)) return false;
      files.set(file.name, file);
      return true;
    });
  if (usable) return files;
  logger.debug("[file-storage] The kept message index is of another version or damaged; reading every message file");
  return none;
}

/** Replaces the file. It gets no .bak: a start without it reads the message files. */
export async function writeMessageIndexCache(path: string, storageVersion: number, files: readonly HarvestedShard[]) {
  let text = `{"format":${FORMAT},"storageVersion":${storageVersion},"files":[`;
  let sliceStart = performance.now();
  for (const [position, file] of files.entries()) {
    text += (position > 0 ? "," : "") + JSON.stringify(file);
    if (performance.now() - sliceStart >= BUILD_BUDGET_MS) {
      await new Promise<void>((resolve) => setImmediate(resolve));
      sliceStart = performance.now();
    }
  }
  await atomicWriteFile(path, `${text}]}`, { refreshBackup: false });
}
