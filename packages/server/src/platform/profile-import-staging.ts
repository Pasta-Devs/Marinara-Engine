// Stages a profile import's asset files, then promotes, rolls back or cleans them up, so a failed import leaves the
// data folder as it was. Which paths may restore lives in services/import/profile-import-assets.ts.
import { createWriteStream, existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { spriteCatalogSchema } from "@marinara-engine/shared";
import { dirname, join } from "node:path";
import { Transform, type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { logger } from "../lib/logger.js";
import { finishCrc32, updateCrc32State } from "../utils/crc32.js";
import { resolveInside } from "../utils/security.js";
import { validateImageAssetFile, validateVideoAssetFile } from "../utils/media-file-security.js";
import { prepareImportedAdoptions } from "./package-file-store.js";
import {
  ProfileImportAssetValidationError,
  profileImportAssetCheck,
  safeRelativeAssetParts,
} from "../services/import/profile-import-assets.js";
import {
  BACKGROUND_PICTURE_PATH,
  CHAT_BACKGROUND_INDEX_PATHS,
  parseChatBackgroundIndex,
  restoreChatBackgroundIndex,
} from "../services/game/chat-background-indexes.js";
import { parseManifest, restoreManifest } from "../services/mari-db/mari-preview-list.js";

export type ProfileImportAssetStream = {
  stream: Readable;
  expectedCrc32: number;
};

export type ProfileImportAssetInput<TContents = Buffer | ProfileImportAssetStream> = {
  /** Where the file is written, relative to the data folder. */
  path: string;
  /** The file's path in the profile, when it is written elsewhere: it must pass that path's check. */
  checkedAs?: string;
  expectedSize: number;
  read: () => TContents | null | Promise<TContents | null>;
};

type StagedProfileImportAsset = {
  path: string;
  stagedPath: string;
  outputPath: string;
  backupPath: string;
  hadExistingOutput: boolean;
  promotionAttempted: boolean;
  /** An empty index the import adds for the pictures it replaces. It isn't counted as a file of the profile. */
  emptyIndex?: true;
};

export type StagedProfileImportAssets = {
  rootDir: string;
  assets: StagedProfileImportAsset[];
  skipped: Array<{ path: string; message: string }>;
  totalBytes: number;
};

/**
 * The staging folders of this version. An import whose stop leaves one has every original it replaced in its safety
 * copy, so the next start deletes it. Older versions' folders (`.profile-import-` and six characters) stay: they may
 * hold the only originals.
 */
const STAGING_PREFIX = ".profile-import-staging-";
/** In a staging folder: the originals an import has replaced so far. It is made with the first of them. */
const ROLLBACK_FOLDER = "rollback";

/**
 * At start, before any import can run: deletes what an import or undo that was stopped had staged. Without a safety copy
 * to undo from (`canUndo`), a folder that holds originals stays: on a filesystem without fsync, a power cut can lose the
 * copy and keep what came after it.
 */
export async function removeLeftoverStagedAssets(dataDir: string, canUndo: boolean): Promise<void> {
  for (const name of await readdir(dataDir).catch(() => [] as string[])) {
    if (!name.startsWith(STAGING_PREFIX)) continue;
    if (!canUndo && existsSync(join(dataDir, name, ROLLBACK_FOLDER))) {
      logger.warn("[backup] Kept %s: it holds files a stopped import replaced, and no safety copy has them", name);
      continue;
    }
    await rm(join(dataDir, name), { recursive: true, force: true }).catch((error: unknown) =>
      logger.warn(error, "[backup] Could not remove the staged files of a stopped import in %s", name),
    );
  }
}

async function validateProfileImportAsset(path: string, stagedPath: string, stagedRoot: string): Promise<void> {
  const check = profileImportAssetCheck(path);
  if (check.kind === "sprite-catalog") {
    try {
      spriteCatalogSchema.parse(JSON.parse(await readFile(stagedPath, "utf8")));
    } catch {
      throw new ProfileImportAssetValidationError(`Profile asset ${path} is not a valid sprite catalog.`);
    }
    return;
  }
  if (check.kind === "mari-picture-list") {
    if (!parseManifest(await readFile(stagedPath, "utf8"))) {
      throw new ProfileImportAssetValidationError(
        `Profile asset ${path} is not a valid list of Professor Mari's pictures.`,
      );
    }
    return;
  }
  if (check.kind === "background-index") {
    if (!parseChatBackgroundIndex(await readFile(stagedPath, "utf8"))) {
      throw new ProfileImportAssetValidationError(`Profile asset ${path} is not a valid index of the backgrounds.`);
    }
    return;
  }
  if (check.kind === "empty-marker") {
    const marker = await stat(stagedPath);
    if (marker.size !== 0) {
      throw new ProfileImportAssetValidationError(`Profile asset ${path} is not a supported image file.`);
    }
    return;
  }
  if (check.kind === "video") {
    const normalized = path.replace(/\\/g, "/");
    const video = await validateVideoAssetFile(stagedPath, normalized, { additionalRoot: stagedRoot });
    if (!video) {
      throw new ProfileImportAssetValidationError(`Profile asset ${path} is not a supported video file.`);
    }
    await video.handle.close();
    return;
  }
  if (check.kind === "refused-image") {
    throw new ProfileImportAssetValidationError(`Profile asset ${path} is not a supported image file.`);
  }
  if (check.kind === "none") return;
  const image = await validateImageAssetFile(stagedPath, path, { ...check.policy, additionalRoot: stagedRoot });
  if (!image) {
    throw new ProfileImportAssetValidationError(`Profile asset ${path} is not a supported image file.`);
  }
  await image.handle.close();
}

async function stageStreamedAsset(
  source: ProfileImportAssetStream,
  stagedPath: string,
  expectedSize: number,
  remainingBytes = Number.MAX_SAFE_INTEGER,
) {
  if (!Number.isSafeInteger(source.expectedCrc32) || source.expectedCrc32 < 0 || source.expectedCrc32 > 0xffffffff) {
    throw new ProfileImportAssetValidationError("Profile asset has an invalid CRC manifest.");
  }

  let bytesRead = 0;
  let crcState = 0xffffffff;
  const inspect = new Transform({
    transform(chunk: Buffer | Uint8Array | string, _encoding, callback) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytesRead += buffer.length;
      if (bytesRead > expectedSize || bytesRead > remainingBytes) {
        callback(new ProfileImportAssetValidationError("Profile archive restored assets are too large."));
        return;
      }
      crcState = updateCrc32State(crcState, buffer);
      callback(null, buffer);
    },
  });
  try {
    await pipeline(source.stream, inspect, createWriteStream(stagedPath, { mode: 0o600 }));
  } catch (error) {
    if (error instanceof ProfileImportAssetValidationError) throw error;
    throw new ProfileImportAssetValidationError("Profile asset could not be read from its archive.");
  }

  if (bytesRead !== expectedSize) {
    throw new ProfileImportAssetValidationError("Profile asset does not match its manifest size.");
  }
  const crc32 = finishCrc32(crcState);
  if (crc32 !== source.expectedCrc32) {
    throw new ProfileImportAssetValidationError("Profile asset failed its archive CRC check.");
  }
  return bytesRead;
}

export async function stageProfileImportAssets(
  dataDir: string,
  inputs: Array<ProfileImportAssetInput>,
  totalByteLimit = Number.MAX_SAFE_INTEGER,
): Promise<StagedProfileImportAssets> {
  await mkdir(dataDir, { recursive: true });
  const rootDir = await mkdtemp(join(dataDir, STAGING_PREFIX));
  const stagedDataDir = join(rootDir, "staged");
  const rollbackDataDir = join(rootDir, ROLLBACK_FOLDER);
  const assets: StagedProfileImportAsset[] = [];
  const skipped: StagedProfileImportAssets["skipped"] = [];
  const seenPaths = new Set<string>();
  const assetAt = (path: string, parts: string[]): StagedProfileImportAsset => ({
    path,
    stagedPath: resolveInside(stagedDataDir, ...parts),
    outputPath: resolveInside(dataDir, ...parts),
    backupPath: resolveInside(rollbackDataDir, ...parts),
    hadExistingOutput: false,
    promotionAttempted: false,
  });
  let totalBytes = 0;
  let declaredBytes = 0;

  try {
    for (const input of inputs) {
      // Checks and warnings name the file as the profile has it.
      const profilePath = input.checkedAs ?? input.path;
      const parts = safeRelativeAssetParts(input.path);
      if (seenPaths.has(input.path)) {
        throw new ProfileImportAssetValidationError(`Profile contains duplicate asset path ${input.path}.`);
      }
      seenPaths.add(input.path);
      if (!Number.isSafeInteger(input.expectedSize) || input.expectedSize < 0) {
        skipped.push({ path: profilePath, message: `Profile asset ${profilePath} has an invalid manifest size.` });
        continue;
      }
      if (declaredBytes + input.expectedSize > totalByteLimit) {
        throw new ProfileImportAssetValidationError(
          `Profile archive restored assets are too large (${declaredBytes + input.expectedSize} bytes, limit ${totalByteLimit} bytes).`,
        );
      }
      declaredBytes += input.expectedSize;

      const asset = assetAt(input.path, parts);
      const { stagedPath } = asset;
      try {
        const contents = await input.read();
        if (!contents) continue;
        await mkdir(dirname(stagedPath), { recursive: true });
        if (Buffer.isBuffer(contents)) {
          if (contents.byteLength !== input.expectedSize) {
            throw new ProfileImportAssetValidationError(
              `Profile asset ${profilePath} does not match its manifest size.`,
            );
          }
          await writeFile(stagedPath, contents, { mode: 0o600 });
        } else {
          try {
            await stageStreamedAsset(contents, stagedPath, input.expectedSize, totalByteLimit - totalBytes);
          } catch (error) {
            if (error instanceof ProfileImportAssetValidationError && !error.message.includes(profilePath)) {
              error.message = `Profile asset ${profilePath}: ${error.message}`;
            }
            throw error;
          }
        }
        await validateProfileImportAsset(profilePath, stagedPath, stagedDataDir);
      } catch (error) {
        if (!(error instanceof ProfileImportAssetValidationError)) throw error;
        await rm(stagedPath, { force: true }).catch(() => undefined);
        skipped.push({ path: profilePath, message: error.message });
        continue;
      }
      totalBytes += input.expectedSize;
      assets.push(asset);
    }

    // What is recorded here about a background goes when the import replaces it with another picture, also when the
    // profile has no index that can be read: an empty one is then joined with the one here (restoreChatBackgroundIndex).
    const replacesBackground = assets.some(
      ({ path, outputPath }) => BACKGROUND_PICTURE_PATH.test(path) && existsSync(outputPath),
    );
    for (const path of replacesBackground ? CHAT_BACKGROUND_INDEX_PATHS : []) {
      const asset = assetAt(path, safeRelativeAssetParts(path));
      if (assets.some((staged) => staged.path === path) || !existsSync(asset.outputPath)) continue;
      await mkdir(dirname(asset.stagedPath), { recursive: true });
      await writeFile(asset.stagedPath, "{}", { mode: 0o600 });
      assets.push({ ...asset, emptyIndex: true });
    }

    return { rootDir, assets, skipped, totalBytes };
  } catch (error) {
    await rm(rootDir, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }
}

/**
 * Checks a safety copy against what the staged files would replace. `missing` are the originals it doesn't hold.
 * `otherNames` are the names it holds an original under when the profile spells that name in another case or Unicode
 * form, which macOS and Windows take for the same file.
 */
export async function compareOriginalsWithCopy(
  stage: StagedProfileImportAssets,
  copied: ReadonlySet<string>,
): Promise<{ missing: string[]; otherNames: string[] }> {
  const dataDir = dirname(stage.rootDir);
  const fold = (path: string) => path.normalize("NFC").toLowerCase();
  let copiedByFoldedName: Map<string, string[]> | undefined;
  const missing: string[] = [];
  const otherNames: string[] = [];
  for (const asset of stage.assets) {
    if (copied.has(asset.path)) continue;
    const original = await stat(asset.outputPath).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (!original) continue;
    if (!copiedByFoldedName) {
      copiedByFoldedName = new Map();
      for (const path of copied)
        copiedByFoldedName.set(fold(path), [...(copiedByFoldedName.get(fold(path)) ?? []), path]);
    }
    let copiedAs: string | undefined;
    for (const name of copiedByFoldedName.get(fold(asset.path)) ?? []) {
      const named = await stat(join(dataDir, name)).catch(() => null);
      if (named && original.ino && named.ino === original.ino && named.dev === original.dev) copiedAs = name;
    }
    if (copiedAs) otherNames.push(copiedAs);
    else missing.push(asset.path);
  }
  return { missing, otherNames };
}

export async function promoteStagedProfileAssets(
  stage: StagedProfileImportAssets,
  undo = false,
  /** "Keep my current versions": the staged files are only those missing here. */
  keepExisting = false,
): Promise<void> {
  await prepareImportedAdoptions(dirname(stage.rootDir), stage.assets, undo);
  // Joined with what is here rather than moved over it, and last: each names pictures that are in place.
  const isJoined = ({ path }: StagedProfileImportAsset) =>
    ["mari-picture-list", "background-index"].includes(profileImportAssetCheck(path).kind);
  const moved = stage.assets.filter((asset) => !isJoined(asset));
  /** The pictures in place, each with the copy of the one it replaced. */
  const pictures = new Map<string, string | null>();
  for (const asset of [...moved, ...stage.assets.filter(isJoined)]) {
    await mkdir(dirname(asset.outputPath), { recursive: true });
    asset.hadExistingOutput = existsSync(asset.outputPath);
    if (asset.hadExistingOutput) {
      await mkdir(dirname(asset.backupPath), { recursive: true });
      await copyFile(asset.outputPath, asset.backupPath);
    }

    asset.promotionAttempted = true;
    const check = profileImportAssetCheck(asset.path);
    if (check.kind === "mari-picture-list") {
      const first = undo ? "restored" : keepExisting ? "current" : "newest";
      await restoreManifest(await readFile(asset.stagedPath, "utf8"), first);
      continue;
    }
    if (check.kind === "background-index") {
      await restoreChatBackgroundIndex(check.index, await readFile(asset.stagedPath, "utf8"), pictures);
      continue;
    }
    try {
      await rename(asset.stagedPath, asset.outputPath);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code !== "EEXIST" && code !== "EPERM") throw error;
      await rm(asset.outputPath, { force: true });
      await rename(asset.stagedPath, asset.outputPath);
    }
    if (check.kind === "image") pictures.set(asset.path, asset.hadExistingOutput ? asset.backupPath : null);
  }
}

export async function rollbackPromotedProfileAssets(stage: StagedProfileImportAssets): Promise<void> {
  const errors: unknown[] = [];
  for (const asset of [...stage.assets].reverse()) {
    if (!asset.promotionAttempted) continue;
    try {
      if (asset.hadExistingOutput) {
        await copyFile(asset.backupPath, asset.outputPath);
      } else {
        await rm(asset.outputPath, { force: true });
      }
    } catch (error) {
      errors.push(error);
    }
  }
  if (errors.length > 0) {
    throw new AggregateError(errors, `Failed to roll back ${errors.length} profile asset(s)`);
  }
}

export async function cleanupStagedProfileAssets(stage: StagedProfileImportAssets): Promise<void> {
  await rm(stage.rootDir, { recursive: true, force: true });
}
