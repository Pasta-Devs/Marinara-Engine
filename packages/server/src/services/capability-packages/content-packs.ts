import { z } from "zod";
import { contentPacksForInstall, type ContentPack, type InstalledCapabilityPackage } from "@marinara-engine/shared";
import {
  capabilityPackagesPath,
  packagePathInside,
  readPackageFile,
} from "../../platform/capability-package-folders.js";
import { writeFileAtomic } from "../../platform/atomic-write.js";
import { linkInfo, listFolderEntries, makeFolder, removeFolder } from "../../platform/files.js";
import { safeFetch } from "../../utils/security.js";
import { isAllowedImageBuffer } from "../../utils/image-sniffing.js";
import { sha256Hex } from "../../utils/sha256.js";
import { logger } from "../../lib/logger.js";

const MAX_INDEX = 512 * 1024;
const digest = /^[a-f0-9]{64}$/u;
const packIndex = z
  .object({
    files: z
      .array(
        z
          .object({
            path: z
              .string()
              .max(160)
              .regex(/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:png|jpg|jpeg|gif|webp|json)$/u),
            bytes: z
              .number()
              .int()
              .positive()
              .max(16 * 1024 * 1024),
            sha256: z.string().regex(digest),
          })
          .strict(),
      )
      .min(1)
      .max(1024),
  })
  .strict();

type PackFile = z.infer<typeof packIndex>["files"][number];

/** Only the manager supplies the official artifact root. No downloaded field can select a host or redirect. */
async function download(url: string, maximum: number) {
  const response = await safeFetch(url, {
    policy: { allowedOrigins: ["https://raw.githubusercontent.com"], allowedProtocols: ["https:"], maxRedirects: 0 },
    maxResponseBytes: maximum,
    signal: AbortSignal.timeout(120_000),
  });
  if (response.status !== 200) throw new Error(`Content pack download returned HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

// No publisher filenames on disk. Check every ancestor below the package store before creating, reading or pruning.
async function folder(id: string, hash?: string, create = false) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(id) || (hash !== undefined && !digest.test(hash)))
    throw new Error("Invalid pack path");
  let dir = capabilityPackagesPath();
  if (create) await makeFolder(dir);
  if (!(await linkInfo(dir)).isDirectory) throw new Error("Invalid package store");
  for (const part of ["content-packs", `agent-${id}`, ...(hash ? [hash] : [])]) {
    dir = packagePathInside(dir, part);
    if (create) await makeFolder(dir);
    if (!(await linkInfo(dir)).isDirectory) throw new Error("Invalid content pack folder");
  }
  return dir;
}

async function checkedBytes<T>(
  file: string,
  hash: string,
  maximum: number,
  url: string | undefined,
  validate: (data: Buffer) => T,
) {
  const info = await linkInfo(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  if (info && !info.isFile) throw new Error("Invalid content pack file");
  if (info && info.size <= maximum) {
    const data = await readPackageFile(file);
    const after = await linkInfo(file);
    if (!after.isFile || info.ino !== after.ino || info.size !== after.size || info.mtimeMs !== after.mtimeMs)
      throw new Error("Content pack file changed during verification");
    if (data.length <= maximum && sha256Hex(data) === hash) return validate(data);
  }
  if (!url) throw new Error("Content pack file missing or changed");
  const data = await download(url, maximum);
  if (data.length > maximum || sha256Hex(data) !== hash) throw new Error("Content pack checksum mismatch");
  const verified = validate(data);
  await writeFileAtomic(file, data, { mode: 0o600 });
  return verified;
}

async function readIndex(dir: string, pack: ContentPack, source?: string) {
  return checkedBytes(
    packagePathInside(dir, "index.json"),
    pack.sha256,
    Math.min(MAX_INDEX, pack.bytes),
    source && `${source}/index.json`,
    (bytes) => {
      const { files } = packIndex.parse(JSON.parse(bytes.toString("utf8")));
      if (
        files.reduce((sum, file) => sum + file.bytes, bytes.length) !== pack.bytes ||
        new Set(files.map((file) => file.path.toLowerCase())).size !== files.length
      ) {
        throw new Error("Invalid content pack size or duplicate paths");
      }
      return files;
    },
  );
}

async function readAsset(dir: string, file: PackFile, source?: string) {
  return checkedBytes(
    packagePathInside(dir, file.sha256),
    file.sha256,
    file.bytes,
    source && `${source}/${file.path}`,
    (data) => {
      if (data.length !== file.bytes) throw new Error("Content pack file size mismatch");
      // The route sets a fixed MIME type and nosniff. Reject active documents masquerading as artwork too.
      const ext = file.path.split(".").pop();
      if (ext === "json") JSON.parse(data.toString("utf8"));
      else if (isAllowedImageBuffer(data)?.ext !== (ext === "jpeg" ? "jpg" : ext))
        throw new Error("Invalid content pack image");
      return data;
    },
  );
}

export class ContentPackDownloadError extends Error {}

/** Files survive interruption. Nothing becomes visible until the manager commits the selection to the registry. */
export async function prepareContentPacks(root: string, id: string, packs: ContentPack[]) {
  for (const pack of packs) {
    try {
      const dir = await folder(id, pack.sha256, true);
      const source = `${root}/content-packs/${id}/${pack.sha256}`;
      const files = await readIndex(dir, pack, source);
      for (const file of files) await readAsset(dir, file, source);
    } catch (cause) {
      throw new ContentPackDownloadError(
        `Could not download or verify content pack "${pack.name}". Try again to resume.`,
        { cause },
      );
    }
  }
}

export async function readContentPackAsset(installed: InstalledCapabilityPackage, packId: string, path: string) {
  const pack = contentPacksForInstall(installed.manifest, installed).find((item) => item.id === packId);
  if (!pack || installed.id !== installed.manifest.id) return null;
  const dir = await folder(installed.id, pack.sha256);
  const file = (await readIndex(dir, pack)).find((item) => item.path === path);
  if (!file) return null;
  return { data: await readAsset(dir, file), sha256: file.sha256 };
}

/** Serialize downloads and removals per Agent, outside the registry lock. A second client reuses verified files. */
const changes = new Map<string, Promise<unknown>>();
export async function changePackage<T>(id: string, action: () => Promise<T>): Promise<T> {
  const task = (changes.get(id) ?? Promise.resolve()).then(action, action);
  changes.set(id, task);
  try {
    return await task;
  } finally {
    if (changes.get(id) === task) changes.delete(id);
  }
}

/** A failed update keeps its partial files up to the next attempt. Retain both sides of a possible runtime rollback. */
export async function pruneContentPacks(
  id: string,
  installed?: InstalledCapabilityPackage,
  staging: ContentPack[] = [],
) {
  try {
    const dir = await folder(id);
    const keep = new Set(staging.map((pack) => pack.sha256));
    if (installed) {
      for (const pack of contentPacksForInstall(installed.manifest, installed)) keep.add(pack.sha256);
      if (installed.previousManifest) {
        for (const pack of installed.previousManifest.contributions?.contentPacks ?? []) {
          if (pack.required || installed.previousOptionalContentPacks?.includes(pack.id)) keep.add(pack.sha256);
        }
      }
    }
    for (const entry of await listFolderEntries(dir)) {
      if (entry.isDirectory && digest.test(entry.name) && !keep.has(entry.name))
        await removeFolder(packagePathInside(dir, entry.name));
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT")
      logger.warn(error, "Could not clean up content packs for %s", id);
  }
}
