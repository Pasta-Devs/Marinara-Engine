// The hash of the default game assets that ship with the Engine. seed-game-assets.ts records it once it has copied them,
// so a later start copies nothing until they change. scripts/build-web-core.mjs records it in the phone build's list of
// shipped files with this function, and the phone build's version (platform-web/game-assets-bundle-hash.ts) answers
// from that list, so a phone's start reads no asset to hash it (#11270).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Each file is read without blocking, one at a time, so the whole bundle (about 27 MB) is never held at once.
async function hashDirRecursive(src: string, relativeRoot = ""): Promise<string> {
  const hash = createHash("sha256");
  if (!existsSync(src)) return "";

  const entries = readdirSync(src).sort((a, b) => a.localeCompare(b));
  for (const entry of entries) {
    if (entry.startsWith(".")) continue;
    const srcPath = join(src, entry);
    const relativePath = relativeRoot ? `${relativeRoot}/${entry}` : entry;
    const stat = statSync(srcPath);
    if (stat.isDirectory()) {
      hash.update(relativePath);
      hash.update(await hashDirRecursive(srcPath, relativePath));
      continue;
    }
    hash.update(relativePath);
    hash.update(await readFile(srcPath));
  }

  return hash.digest("hex");
}

/**
 * The SHA-256, in hex, of the names and bytes under `folder`, the default game assets' folder; names that start with "."
 * are left out. Empty when the folder is missing.
 */
export function gameAssetsBundleHash(folder: string): Promise<string> {
  return hashDirRecursive(folder);
}
