// The files an import reads and writes: the SillyTavern folder a bulk import scans and reads, and the pictures and
// files the importers write into the data folder. services/import decides what to read, what it means and where it
// goes; this module only touches the disk.
import { copyFile, lstat, mkdir, open, readdir, readFile, stat, unlink, writeFile } from "node:fs/promises";
import { existsSync, readdirSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";

/** A folder entry: its name and whether it is a file or a folder (links are neither). */
export type FolderEntry = { name: string; isFile(): boolean; isDirectory(): boolean };

export function pathExists(path: string): boolean {
  return existsSync(path);
}

export function readFolderEntries(dir: string): Promise<FolderEntry[]> {
  return readdir(dir, { withFileTypes: true });
}

export function readTextFile(path: string): Promise<string> {
  return readFile(path, "utf-8");
}

export function readFileBytes(path: string): Promise<Buffer> {
  return readFile(path);
}

/** When the file was last changed. */
export async function fileTimes(path: string): Promise<{ mtime: Date }> {
  return stat(path);
}

export async function createFolder(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
}

export function writeFileBytes(path: string, bytes: Uint8Array): Promise<void> {
  return writeFile(path, bytes);
}

export function copyFileTo(source: string, destination: string): Promise<void> {
  return copyFile(source, destination);
}

export function removeFile(path: string): Promise<void> {
  return unlink(path);
}

// The SillyTavern folder

/** Try multiple possible ST data folder layouts */
export function resolveSTDataDir(rootPath: string): string | null {
  // 1. Check data/default-user (most common)
  const defaultUser = join(rootPath, "data", "default-user");
  if (existsSync(join(defaultUser, "characters"))) return defaultUser;

  // 2. Check ALL user profile folders under data/ (ST allows custom profile names)
  const dataParent = join(rootPath, "data");
  if (existsSync(dataParent)) {
    try {
      const entries = readdirSync(dataParent, { withFileTypes: true });
      for (const e of entries) {
        if (!e.isDirectory()) continue;
        const candidate = join(dataParent, e.name);
        if (existsSync(join(candidate, "characters"))) return candidate;
      }
    } catch {
      // skip if unreadable
    }
  }

  // 3. Legacy / alternative layouts
  if (existsSync(join(rootPath, "public", "characters"))) return join(rootPath, "public");
  if (existsSync(join(rootPath, "characters"))) return rootPath;

  return null;
}

export async function listFiles(dir: string, ext?: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && (!ext || extname(e.name).toLowerCase() === ext))
    .map((e) => join(dir, e.name));
}

export async function listFilesRecursive(dir: string, ext?: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      results.push(...(await listFilesRecursive(full, ext)));
    } else if (!ext || extname(e.name).toLowerCase() === ext) {
      results.push(full);
    }
  }
  return results;
}

/** The longest chat header line read while scanning (a header holds the chat's metadata, never its messages). */
const MAX_CHAT_HEADER_BYTES = 8 * 1024 * 1024;
/**
 * The largest chat file imported. A chat is read whole to import it, and one far past this would take the server
 * down with it (Node's heap and string limits) instead of failing on its own.
 */
export const MAX_ST_CHAT_FILE_BYTES = 256 * 1024 * 1024;

/**
 * The first line of a text file inside `root`, read in chunks; "" when the file is empty, its first line is too long,
 * the path leads outside `root`, or the file is a link (it could point anywhere; folder links are never walked into).
 */
export async function readFirstLine(root: string, path: string): Promise<string> {
  const base = resolve(root);
  const file = resolve(path);
  if (!file.startsWith(base + sep)) return "";
  if ((await lstat(file)).isSymbolicLink()) return "";
  const handle = await open(file, "r");
  try {
    const chunks: Buffer[] = [];
    let total = 0;
    const chunk = Buffer.alloc(64 * 1024);
    while (total < MAX_CHAT_HEADER_BYTES) {
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, total);
      if (bytesRead === 0) break;
      const piece = chunk.subarray(0, bytesRead);
      const newline = piece.indexOf(0x0a);
      if (newline >= 0) {
        chunks.push(Buffer.from(piece.subarray(0, newline)));
        return Buffer.concat(chunks).toString("utf-8").replace(/\r$/u, "");
      }
      chunks.push(Buffer.from(piece));
      total += bytesRead;
    }
    // A file with one line and no newline is all header; one past the limit is not a chat this can list.
    return total < MAX_CHAT_HEADER_BYTES ? Buffer.concat(chunks).toString("utf-8").replace(/\r$/u, "") : "";
  } finally {
    await handle.close();
  }
}

export async function readChatFile(path: string): Promise<string> {
  const { size } = await stat(path);
  if (size > MAX_ST_CHAT_FILE_BYTES) {
    throw new Error(
      `the file is ${Math.round(size / (1024 * 1024))} MB, over the ${MAX_ST_CHAT_FILE_BYTES / (1024 * 1024)} MB a chat import can read`,
    );
  }
  return readFile(path, "utf-8");
}
