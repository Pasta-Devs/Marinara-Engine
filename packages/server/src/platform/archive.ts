import AdmZip from "adm-zip";
import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdir, open } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { promisify } from "node:util";
import { createGunzip } from "node:zlib";
import { resolveInside } from "../utils/security.js";

const execFileAsync = promisify(execFile);

export interface ExtractArchiveOptions {
  /** How long `tar` may run to unpack a .tar.gz. The listing of its entries before that gets two minutes. */
  timeoutMs: number;
  /** The most bytes of `tar -tzf` output read before the listing fails. Node's default is 1 MiB. */
  maxListingBytes?: number;
}

/**
 * Unpacks a .zip (with adm-zip) or a .tar.gz (with the `tar` program) into `targetDir`. Every entry's path is checked
 * to stay inside `targetDir` before anything is written, and one that leaves it throws. Other file types throw too.
 */
export async function extractArchive(
  archivePath: string,
  targetDir: string,
  options: ExtractArchiveOptions,
): Promise<void> {
  if (archivePath.endsWith(".zip")) {
    const zip = new AdmZip(archivePath);
    for (const entry of zip.getEntries()) resolveInside(targetDir, entry.entryName);
    zip.extractAllTo(targetDir, true);
    return;
  }
  if (archivePath.endsWith(".tar.gz")) {
    const { stdout } = await execFileAsync("tar", ["-tzf", archivePath], {
      timeout: 120_000,
      maxBuffer: options.maxListingBytes ?? 1024 * 1024,
    });
    for (const entry of stdout.split(/\r?\n/u).filter(Boolean)) resolveInside(targetDir, entry);
    await execFileAsync("tar", ["-xzf", archivePath, "-C", targetDir], { timeout: options.timeoutMs });
    return;
  }
  throw new Error(`Unsupported archive format: ${archivePath}`);
}

/**
 * Unpacks an npm package tarball (.tgz) into `targetDir`, without its leading `package/` folder, in Node on every
 * system. Only regular files are written. A link or any other kind of entry, or a path that leaves `targetDir`, throws
 * before that entry is written; files written before it stay for the caller to delete with its scratch folder.
 */
export async function extractNpmTarball(archivePath: string, targetDir: string): Promise<void> {
  const source = createReadStream(archivePath);
  const gunzip = createGunzip();
  source.on("error", (error) => gunzip.destroy(error)).pipe(gunzip);
  try {
    await unpackTarEntries(gunzip[Symbol.asyncIterator]() as AsyncIterator<Buffer>, targetDir);
  } finally {
    gunzip.destroy();
    // Windows cannot delete the archive while it is open, so wait for it to close.
    if (!source.closed) await new Promise<void>((done) => source.destroy().once("close", () => done()));
  }
}

async function unpackTarEntries(chunks: AsyncIterator<Buffer>, targetDir: string): Promise<void> {
  let buffered: Buffer = Buffer.alloc(0);
  /** Up to `max` bytes, or null at the end of the archive. */
  const next = async (max: number): Promise<Buffer | null> => {
    if (buffered.length === 0) {
      const chunk = await chunks.next();
      if (chunk.done) return null;
      buffered = chunk.value;
    }
    const part = buffered.subarray(0, max);
    buffered = buffered.subarray(part.length);
    return part;
  };
  const read = async (size: number, write?: (part: Buffer) => Promise<unknown>): Promise<Buffer> => {
    const parts: Buffer[] = [];
    for (let left = size; left > 0;) {
      const part = await next(left);
      if (!part) throw new Error("The archive ends in the middle of an entry");
      if (write) await write(part);
      else parts.push(part);
      left -= part.length;
    }
    return Buffer.concat(parts);
  };
  const field = (header: Buffer, start: number, length: number) =>
    header.toString("utf8", start, start + length).replace(/\0[\s\S]*$/u, "");
  let paxPath: string | null = null;
  for (;;) {
    const first = await next(512);
    if (!first) return;
    const header = first.length === 512 ? first : Buffer.concat([first, await read(512 - first.length)]);
    if (header.every((byte) => byte === 0)) return;
    const size = Number.parseInt(field(header, 124, 12).trim() || "0", 8);
    if (!Number.isSafeInteger(size) || size < 0) throw new Error("The archive has an entry of unreadable size");
    const padding = (512 - (size % 512)) % 512;
    const type = field(header, 156, 1) || "0";
    const prefix = field(header, 345, 155);
    const name = paxPath ?? (prefix ? `${prefix}/${field(header, 0, 100)}` : field(header, 0, 100));
    paxPath = null;
    if (type === "x" || type === "g") {
      // A pax header: its `path` record names the next entry. A global one changes nothing here.
      const records = (await read(size + padding)).toString("utf8", 0, size);
      if (type === "x") paxPath = /(?:^|\n)\d+ path=([^\n]*)\n/u.exec(records)?.[1] ?? null;
      continue;
    }
    if (type === "5") {
      // Folders are made as their files need them.
      await read(size + padding);
      continue;
    }
    if (type !== "0") throw new Error(`Refused archive entry ${name}: only regular files are unpacked`);
    const relativePath = name.startsWith("package/") ? name.slice("package/".length) : "";
    const output = relativePath ? resolveInside(targetDir, relativePath) : resolve(targetDir);
    if (output === resolve(targetDir)) throw new Error(`Refused archive entry ${name}: not inside package/`);
    await mkdir(dirname(output), { recursive: true });
    const file = await open(output, "wx", 0o644);
    try {
      // writeFile writes the whole chunk at the current position; write() may stop short.
      await read(size, (part) => file.writeFile(part));
    } finally {
      await file.close();
    }
    await read(padding);
  }
}
