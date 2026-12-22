// Keeping the saved encryption key (encryption-key-file.ts) owner-only (#10605). On Windows it needs the account and a
// program, so it is kept out of encryption-key-file.ts, whose file work the phone build runs unchanged.
import { execFile } from "node:child_process";
import { chmodSync, statSync } from "node:fs";
import { userInfo } from "node:os";
import { logger } from "../lib/logger.js";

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
