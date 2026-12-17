// Lorebook entry pictures on disk (#10605): saving a new one and reading one without following a link swapped in for
// it. services/lorebook/lorebook-images.ts checks the pictures and the paths that name them.
import { constants } from "node:fs";
import { lstat, mkdir, open, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { realPathInRealFolder } from "../utils/app-folder.js";

/** Saves the bytes under a name no file in `folder` has yet ("wx" refuses a clash), creating the folder when missing. */
export async function writeNewLorebookImageFile(folder: string, filename: string, bytes: Uint8Array): Promise<void> {
  await mkdir(folder, { recursive: true });
  await writeFile(join(folder, filename), bytes, { flag: "wx" });
}

/**
 * The bytes of `filename` in `folder`, or null when it is not a plain file inside the folder, is larger than
 * `maxBytes`, or is not the file that was checked. Throws when it cannot be read.
 */
export async function readLorebookImageFile(
  folder: string,
  filename: string,
  maxBytes: number,
): Promise<Buffer | null> {
  // The real-path check refuses a file link that leads out of the folder. Like O_NOFOLLOW, it follows a link to the
  // images folder itself (moved to another disk), as before.
  const checkedPath = realPathInRealFolder(folder, join(folder, filename));
  const checked = await lstat(checkedPath, { bigint: true });
  if (!checked.isFile()) return null;
  // Windows has no O_NOFOLLOW (it is undefined there), so the open follows a link swapped in after the check. Only
  // the file that was checked is read: the one opened must be that same file.
  // ponytail: a volume with no file IDs (FAT32, exFAT) reports ino 0 for every file, so there the size and creation
  // time alone tell the files apart. Upgrade path: open with FILE_FLAG_OPEN_REPARSE_POINT through a native helper.
  const file = await open(checkedPath, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const stat = await file.stat({ bigint: true });
    const sameFile =
      stat.ino === checked.ino &&
      stat.dev === checked.dev &&
      stat.size === checked.size &&
      stat.birthtimeNs === checked.birthtimeNs;
    if (!sameFile) return null;
    if (!stat.isFile() || stat.size > BigInt(maxBytes)) return null;
    const buffer = Buffer.alloc(Number(stat.size));
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (bytesRead !== buffer.length) return null;
    return buffer;
  } finally {
    await file.close();
  }
}
