// Plain file work for logic that needs a file or folder but nothing more (#10605): whether it exists, its text or
// bytes, text added to its end, the entries in a folder, its size and time, free disk space, making a folder and
// removing a file or folder. Each function wraps one Node call and keeps its behaviour, so a call that threw before
// still throws. Writes that need a temporary name and a rename, owner-only modes or link checks keep their own module
// in this folder.
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statfsSync,
  statSync,
  unlinkSync,
  type Stats,
} from "node:fs";
import {
  appendFile,
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  rm,
  stat,
  statfs,
  unlink,
  writeFile,
} from "node:fs/promises";

/** What logic reads from a file's stat. `mtimeMs` and `ino` are as Node reports them. */
export type FileInfo = { isFile: boolean; isDirectory: boolean; size: number; mtimeMs: number; ino: number };

function fileInfoOf(stats: Stats): FileInfo {
  return {
    isFile: stats.isFile(),
    isDirectory: stats.isDirectory(),
    size: stats.size,
    mtimeMs: stats.mtimeMs,
    ino: stats.ino,
  };
}

export function pathExists(path: string): boolean {
  return existsSync(path);
}

/** Follows links. Throws when nothing is at `path`. */
export function fileInfoSync(path: string): FileInfo {
  return fileInfoOf(statSync(path));
}

/** Follows links. Undefined when nothing is at `path`. */
export function findFileInfoSync(path: string): FileInfo | undefined {
  const stats = statSync(path, { throwIfNoEntry: false });
  return stats ? fileInfoOf(stats) : undefined;
}

/** Follows links. Throws when nothing is at `path`. */
export async function fileInfo(path: string): Promise<FileInfo> {
  return fileInfoOf(await stat(path));
}

/** The entry at `path` itself, a link not followed (so a link is neither a file nor a folder); undefined when none. */
export function linkInfoSync(path: string): FileInfo | undefined {
  const stats = lstatSync(path, { throwIfNoEntry: false });
  return stats ? fileInfoOf(stats) : undefined;
}

/** The entry at `path` itself, a link not followed (so a link is neither a file nor a folder). Throws when none. */
export async function linkInfo(path: string): Promise<FileInfo> {
  return fileInfoOf(await lstat(path));
}

/** Bytes this account may still write on the disk that holds `path`. */
export function freeDiskBytesSync(path: string): number {
  const stats = statfsSync(path);
  return Number(stats.bavail) * Number(stats.bsize);
}

/** Bytes this account may still write on the disk that holds `path`. */
export async function freeDiskBytes(path: string): Promise<number> {
  const stats = await statfs(path);
  return Number(stats.bavail) * Number(stats.bsize);
}

export function realPathSync(path: string): string {
  return realpathSync(path);
}

export function readTextFileSync(path: string): string {
  return readFileSync(path, "utf8");
}

/** `path` may also be a file URL, such as a bundled file found from `import.meta.url`. */
export function readTextFile(path: string | URL): Promise<string> {
  return readFile(path, "utf8");
}

/** Writes the bytes as the whole file in place, creating it or replacing what it held; no temporary name. */
export function writeFileBytes(path: string, bytes: Uint8Array): Promise<void> {
  return writeFile(path, bytes);
}

/** Adds UTF-8 text to the end of the file, creating the file when it is missing. */
export async function appendTextFile(path: string, text: string): Promise<void> {
  await appendFile(path, text, "utf8");
}

/** The file opened for reading, as Node's file handle: read at a position, stat, close. The caller closes it. */
export function openFileForReading(path: string) {
  return open(path, "r");
}

export function readFileBytesSync(path: string): Uint8Array {
  return readFileSync(path);
}

export function readFileBytes(path: string): Promise<Uint8Array> {
  return readFile(path);
}

/** The names in a folder, without the folder's path. */
export function listFolderSync(path: string): string[] {
  return readdirSync(path);
}

/** The names of the folders in a folder, without the folder's path. A link to a folder is not counted. */
export function listSubfoldersSync(path: string): string[] {
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
}

/** The names in a folder, without the folder's path. */
export function listFolder(path: string): Promise<string[]> {
  return readdir(path);
}

/** The entries in a folder, each as itself: a link is neither a file nor a folder. */
export async function listFolderEntries(
  path: string,
): Promise<Array<{ name: string; isFile: boolean; isDirectory: boolean }>> {
  return (await readdir(path, { withFileTypes: true })).map((entry) => ({
    name: entry.name,
    isFile: entry.isFile(),
    isDirectory: entry.isDirectory(),
  }));
}

/** Creates the folder and any missing parents; an existing folder is left as it is. */
export function makeFolderSync(path: string): void {
  mkdirSync(path, { recursive: true });
}

/** Creates the folder and any missing parents; an existing folder is left as it is. */
export async function makeFolder(path: string): Promise<void> {
  await mkdir(path, { recursive: true });
}

/** Throws when the file is missing, as unlink does; the error's `code` is then "ENOENT". */
export function removeFileSync(path: string): void {
  unlinkSync(path);
}

/** Throws when the file is missing, as unlink does; the error's `code` is then "ENOENT". */
export async function removeFile(path: string): Promise<void> {
  await unlink(path);
}

/** Removes a file; a missing file is no error, a folder is one. */
export async function removeFileIfPresent(path: string): Promise<void> {
  await rm(path, { force: true });
}

/** Removes a folder and everything in it; a missing folder is no error. */
export function removeFolderSync(path: string): void {
  rmSync(path, { recursive: true, force: true });
}

/** Removes a folder and everything in it; a missing folder is no error. */
export async function removeFolder(path: string): Promise<void> {
  await rm(path, { recursive: true, force: true });
}
