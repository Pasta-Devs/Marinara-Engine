// backgrounds/meta.json holds the tags of each picture in the background library, keyed by file name. Every read and
// write of the file goes through here.
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { isRecord } from "../utils/large-json.js";
import { writeFileAtomicSync } from "../utils/atomic-write.js";

/** The file as written: entries are not checked, so a caller that needs clean tags shapes them itself. */
export type BackgroundMeta = Record<string, { tags: string[] }>;

const metaPath = (backgroundsDir: string) => join(backgroundsDir, "meta.json");

function loadBackgroundMeta(backgroundsDir: string, forUpdate: boolean): BackgroundMeta {
  let text: string;
  try {
    text = readFileSync(metaPath(backgroundsDir), "utf-8");
  } catch (error) {
    // A missing file is an empty library. Any other read error may hide tags that are still on disk, so an update
    // refuses to write over them.
    if (!forUpdate || (error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? (parsed as BackgroundMeta) : {};
  } catch {
    return {};
  }
}

/**
 * The tags file of the library in `backgroundsDir`. A missing, unreadable or malformed file, or one whose root is not an
 * object, reads as empty: it drops the tags, never the pictures.
 */
export const readBackgroundMeta = (backgroundsDir: string): BackgroundMeta => loadBackgroundMeta(backgroundsDir, false);

/**
 * The tags file read for a change that will be written back: missing or malformed reads as empty, as above, but a file
 * that exists and cannot be read throws, so the write never replaces tags it could not see.
 */
export const readBackgroundMetaForUpdate = (backgroundsDir: string): BackgroundMeta =>
  loadBackgroundMeta(backgroundsDir, true);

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
  const meta = readBackgroundMetaForUpdate(backgroundsDir);
  change(meta);
  writeBackgroundMeta(backgroundsDir, meta);
}
