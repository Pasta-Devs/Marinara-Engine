import AdmZip from "adm-zip";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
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
