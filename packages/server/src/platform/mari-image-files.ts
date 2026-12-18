// Professor Mari's image tools' files in the app folders (#10605): a write or delete acts on a name in its checked real
// folder, a link at the name is refused, and writes go through a temporary file. services/mari-db/mari-images.service.ts
// decides which images to save, move or delete.
import { lstatSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { realPathInAppFolder } from "../utils/app-folder.js";
import { writeFileAtomic } from "./atomic-write.js";

// A write or delete acts on the file's own name in its checked real folder, so a link at that name is never followed.
export function appFileEntry(folder: string, path: string): string {
  return join(realPathInAppFolder(folder, dirname(path)), basename(path));
}

// The file's own name in its checked real folder, refused when that name is a link, dangling or not, wherever it
// points. The manifest and meta.json reads and every write share this, so a file a read accepts is one its write
// accepts, and a refusal comes before any image is saved or deleted.
export function unlinkedAppFile(folder: string, path: string): string {
  const entry = appFileEntry(folder, path);
  if (lstatSync(entry, { throwIfNoEntry: false })?.isSymbolicLink())
    throw new Error(`Linked app file refused: ${basename(entry)}`);
  return entry;
}

// Writes go to a new temporary file in the checked folder, renamed into place: a link already at the name is refused,
// and one that appears after the check is replaced by the rename, never followed.
export async function writeAppFile(folder: string, path: string, data: string | Buffer): Promise<void> {
  const entry = unlinkedAppFile(folder, path);
  await mkdir(dirname(entry), { recursive: true });
  await writeFileAtomic(entry, data);
}

/** An image file's bytes, links followed. */
export function readMariImageFile(path: string): Promise<Buffer> {
  return readFile(path);
}
