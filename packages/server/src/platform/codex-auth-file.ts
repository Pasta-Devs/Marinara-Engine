// The Codex CLI's sign-in, auth.json in CODEX_HOME or ~/.codex (#10605). services/llm/openai-chatgpt-auth.ts reads
// the tokens in it and refreshes them.
import { chmod, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { logger } from "../lib/logger.js";

function getCodexHome(): string {
  const configured = process.env.CODEX_HOME?.trim();
  return configured || join(homedir(), ".codex");
}

export function getCodexAuthFilePath(): string {
  return join(getCodexHome(), "auth.json");
}

/** The file's text. Throws when it cannot be read; the error's `code` is "ENOENT" when there is no file. */
export function readCodexAuthFileText(authFilePath: string): Promise<string> {
  return readFile(authFilePath, "utf8");
}

/**
 * Saves the Codex sign-in owner-only and whole: a temp file beside it, then a rename, so a crash or a full disk
 * mid-write can't leave the user's Codex login half written. If the rename is refused (Windows, while another
 * program holds the file open), it falls back to writing in place as before. Creates the folder when it is missing.
 */
export async function writeCodexAuthFile(authFilePath: string, contents: string) {
  await mkdir(dirname(authFilePath), { recursive: true });
  const tempPath = `${authFilePath}.${process.pid}.${Date.now()}.tmp`;
  // A failed temp write (a full disk) rejects here and leaves auth.json untouched.
  try {
    await writeFile(tempPath, contents, { encoding: "utf8", mode: 0o600 });
  } catch (error) {
    await rm(tempPath, { force: true }).catch(() => {});
    throw error;
  }
  try {
    await rename(tempPath, authFilePath);
  } catch (error) {
    // Only a refused rename (Windows, while another program holds auth.json open) falls back to writing in place.
    await rm(tempPath, { force: true }).catch(() => {});
    logger.debug(error, "[openai-chatgpt] Atomic auth save failed; writing in place");
    await writeFile(authFilePath, contents, { encoding: "utf8", mode: 0o600 });
  }
  await chmod(authFilePath, 0o600).catch(() => {});
}
