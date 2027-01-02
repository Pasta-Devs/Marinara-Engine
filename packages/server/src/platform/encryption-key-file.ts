// The saved encryption key, .encryption-key in the data folder (#10605): reading it, saving a new one and keeping it
// owner-only (key-file-permissions.ts). secret-cipher.ts checks what it holds and makes a new key when none is saved.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";

export { restrictKeyFile } from "./key-file-permissions.js";

/** The saved key's text, or "" when the file is missing or blank: either way no key is saved yet. */
export function readKeyFile(keyPath: string): string {
  return existsSync(keyPath) ? readFileSync(keyPath, "utf-8").trim() : "";
}

/**
 * Save a new key without ever leaving a short one, which the next start would refuse as corrupt. The key is written to
 * a temporary file beside the final name with the same mode, and renamed into place only while no key is saved there,
 * so a key another start saved meanwhile stays. Returns false in that case. A stop before the rename leaves at most a
 * temporary file holding a key that was never used. A rename rather than a hard link: exFAT drives have no hard links,
 * and a stop between link and unlink would leave a second name for the live key.
 */
export function saveNewKeyFile(keyPath: string, contents: string): boolean {
  const tempPath = `${keyPath}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    writeFileSync(tempPath, contents, { flag: "wx", mode: 0o600 });
    if (readKeyFile(keyPath)) return false;
    renameSync(tempPath, keyPath);
    return true;
  } finally {
    try {
      rmSync(tempPath, { force: true });
    } catch {
      // Best effort: a failed cleanup must not hide the result or the error above.
    }
  }
}
