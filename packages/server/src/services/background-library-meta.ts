// backgrounds/meta.json holds the tags of each picture in the background library, keyed by file name. Every read and
// write of the file goes through here.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isRecord } from "../utils/large-json.js";
import { writeFileAtomicSync } from "../utils/atomic-write.js";

/** The file as written: entries are not checked, so a caller that needs clean tags shapes them itself. */
export type BackgroundMeta = Record<string, { tags: string[] }>;

const metaPath = (backgroundsDir: string) => join(backgroundsDir, "meta.json");

/**
 * The tags file of the library in `backgroundsDir`. A missing, unreadable or malformed file, or one whose root is not an
 * object, reads as empty: it drops the tags, never the pictures.
 */
export function readBackgroundMeta(backgroundsDir: string): BackgroundMeta {
  try {
    const parsed: unknown = JSON.parse(readFileSync(metaPath(backgroundsDir), "utf-8"));
    return isRecord(parsed) ? (parsed as BackgroundMeta) : {};
  } catch {
    return {};
  }
}

/** Replaces the file whole, atomically: a reader sees the old file or the new one, never half of one. */
export function writeBackgroundMeta(backgroundsDir: string, meta: BackgroundMeta): void {
  mkdirSync(backgroundsDir, { recursive: true });
  writeFileAtomicSync(metaPath(backgroundsDir), JSON.stringify(meta, null, 2));
}

/**
 * Reads, changes and writes the file in one synchronous step, so updates run one at a time in this process and none
 * loses another's change. `change` must not wait on anything.
 */
export function updateBackgroundMeta(backgroundsDir: string, change: (meta: BackgroundMeta) => void): void {
  const meta = readBackgroundMeta(backgroundsDir);
  change(meta);
  writeBackgroundMeta(backgroundsDir, meta);
}
