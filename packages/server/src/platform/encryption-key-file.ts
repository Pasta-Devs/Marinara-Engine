// The saved encryption key, .encryption-key in the data folder (#10605): reading it, saving a new one and keeping it
// owner-only. utils/crypto.ts checks what it holds and makes a new key when none is saved.
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { userInfo } from "node:os";
import { logger } from "../lib/logger.js";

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

/**
 * Owner-only access to the key file. On Linux/macOS a key made by an older version, copied, or restored can be
 * readable by other accounts, so the mode is tightened on every start. Windows ignores the mode, so the file's
 * inherited permissions are replaced with full control for this account and SYSTEM only (best effort, once).
 */
export function restrictKeyFile(keyPath: string) {
  if (process.platform !== "win32") {
    try {
      if ((statSync(keyPath).mode & 0o077) !== 0) chmodSync(keyPath, 0o600);
    } catch (error) {
      logger.warn(error, "[CRYPTO] Could not make the encryption key file owner-only");
    }
    return;
  }
  let account = "";
  try {
    account = userInfo().username;
  } catch {
    return;
  }
  if (!account) return;
  const domain = process.env.USERDOMAIN?.trim();
  const principal = domain ? `${domain}\\${account}` : account;
  execFile(
    "icacls",
    [keyPath, "/inheritance:r", "/grant:r", `${principal}:F`, "/grant:r", "*S-1-5-18:F"],
    { windowsHide: true, timeout: 15_000 },
    (error) => {
      if (error) logger.warn(error, "[CRYPTO] Could not make the encryption key file owner-only");
    },
  );
}
