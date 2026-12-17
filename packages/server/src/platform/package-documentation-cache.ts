// Saved copies of package guides on disk: one JSON file per guide in the documentation cache folder.
// services/capability-packages/package-documentation.service.ts decides what a copy holds, whether it is still good
// and how many to keep.
import { lstat, mkdir, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { writeFileAtomic } from "../utils/atomic-write.js";

/** The saved copy `name`, or null when it is larger than `maxBytes`. Throws when it can't be read. */
export async function readDocumentationCacheFile(
  cacheRoot: string,
  name: string,
  maxBytes: number,
): Promise<string | null> {
  const path = join(cacheRoot, name);
  if ((await lstat(path)).size > maxBytes) return null;
  return readFile(path, "utf8");
}

export async function writeDocumentationCacheFile(cacheRoot: string, name: string, text: string): Promise<void> {
  await mkdir(cacheRoot, { recursive: true });
  await writeFileAtomic(join(cacheRoot, name), text, { mode: 0o600 });
}

/** Deletes the oldest saved copies until at most `keep` are left. */
export async function pruneDocumentationCache(cacheRoot: string, keep: number): Promise<void> {
  const files = (await readdir(cacheRoot)).filter((name) => /^[a-f0-9]{64}\.json$/u.test(name));
  if (files.length > keep) {
    const ages = await Promise.all(
      files.map(async (name) => ({ name, time: (await lstat(join(cacheRoot, name))).mtimeMs })),
    );
    ages.sort((a, b) => b.time - a.time);
    await Promise.all(ages.slice(keep).map(({ name }) => rm(join(cacheRoot, name), { force: true })));
  }
}
