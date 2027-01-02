// The two steps of a package's adoptLegacyFolder (package-file-store.ts) that a phone's storage has no call for (#11270):
// a phone uses platform-web/adopted-file.ts instead.
import type { Stats } from "node:fs";
import { link, utimes } from "node:fs/promises";

/** Gives the copy at `path` the times of the file it was made from. */
export function keepFileTimes(path: string, original: Stats): Promise<void> {
  return utimes(path, original.atime, original.mtime);
}

/**
 * Gives the finished file at `staged` the name `target` too: whole at once, and never over a file that is there, which
 * fails with EEXIST. The caller removes `staged`.
 */
export function publishFile(staged: string, target: string): Promise<void> {
  return link(staged, target);
}
