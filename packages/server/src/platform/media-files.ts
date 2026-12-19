// The media file checks that open the file (#10605): a file is used only while its real path is inside one of the
// configured media folders, and only an open file whose bytes pass utils/media-file-security.ts's checks is handed
// back. The caller sends the open file and closes it.
import { open, realpath, type FileHandle } from "node:fs/promises";
import { basename, extname, posix, resolve, win32 } from "node:path";
import { getDataDir, getFileStorageDir } from "../config/runtime-config.js";
import {
  SVG_EXTENSION,
  validateImageAssetBuffer,
  validateVideoAssetBuffer,
  type ValidatedImageAsset,
  type ValidatedVideoAsset,
} from "../utils/media-file-security.js";

const IMAGE_HEADER_BYTES = 4096;
const SVG_IMAGE_MAX_BYTES = 50 * 1024 * 1024;

export type ValidatedImageFile = ValidatedImageAsset & {
  handle: FileHandle;
  size: number;
  mtimeMs: number;
};

export type ValidatedVideoFile = ValidatedVideoAsset & {
  handle: FileHandle;
  size: number;
  mtimeMs: number;
};

/** Compare canonical paths using the host filesystem's case and separator rules. */
export function isCanonicalMediaPathInsideRoot(
  canonicalPath: string,
  canonicalRoot: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  const pathApi = platform === "win32" ? win32 : posix;
  const normalizeCase = (value: string) => (platform === "win32" ? value.toLowerCase() : value);
  const relativePath = pathApi.relative(normalizeCase(canonicalRoot), normalizeCase(canonicalPath));
  return (
    relativePath === "" ||
    (relativePath !== ".." && !relativePath.startsWith(`..${pathApi.sep}`) && !pathApi.isAbsolute(relativePath))
  );
}

/** Resolve symlinks and permit reads only from Marinara's configured media roots. */
async function resolveAllowedMediaPath(filePath: string, additionalRoot?: string): Promise<string | null> {
  let canonicalPath: string;
  try {
    canonicalPath = await realpath(resolve(filePath));
  } catch {
    return null;
  }

  for (const configuredRoot of new Set(
    [getDataDir(), getFileStorageDir(), additionalRoot].filter(Boolean) as string[],
  )) {
    try {
      const canonicalRoot = await realpath(resolve(configuredRoot));
      if (isCanonicalMediaPathInsideRoot(canonicalPath, canonicalRoot)) return canonicalPath;
    } catch {
      // A configured root may not exist yet; it cannot contain this file.
    }
  }
  return null;
}

/** Read only enough bytes to identify a raster image; SVG needs a full safety scan. */
export async function validateImageAssetFile(
  filePath: string,
  filename = basename(filePath),
  options: { allowSvg?: boolean; additionalRoot?: string } = {},
): Promise<ValidatedImageFile | null> {
  const safeFilePath = await resolveAllowedMediaPath(filePath, options.additionalRoot);
  if (!safeFilePath) return null;
  let handle: FileHandle | null = null;
  if (extname(filename).toLowerCase() === SVG_EXTENSION) {
    if (!options.allowSvg) return null;
    try {
      handle = await open(safeFilePath, "r");
      const file = await handle.stat();
      if (!file.isFile() || file.size > SVG_IMAGE_MAX_BYTES) throw new Error("Invalid SVG file");
      const bytes = Buffer.alloc(file.size + 1);
      const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
      if (bytesRead !== file.size) throw new Error("Incomplete SVG read");
      const image = validateImageAssetBuffer(bytes.subarray(0, bytesRead), filename, options);
      if (!image) throw new Error("Unsafe SVG file");
      return { ...image, handle, size: file.size, mtimeMs: file.mtimeMs };
    } catch {
      await handle?.close().catch(() => undefined);
      return null;
    }
  }

  try {
    handle = await open(safeFilePath, "r");
    const header = Buffer.alloc(IMAGE_HEADER_BYTES);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    const image = validateImageAssetBuffer(header.subarray(0, bytesRead), filename, options);
    if (!image) throw new Error("Invalid image file");
    const file = await handle.stat();
    if (!file.isFile()) throw new Error("Invalid image file");
    return { ...image, handle, size: file.size, mtimeMs: file.mtimeMs };
  } catch {
    await handle?.close().catch(() => undefined);
    return null;
  }
}

export async function validateVideoAssetFile(
  filePath: string,
  filename = basename(filePath),
  options: { additionalRoot?: string } = {},
): Promise<ValidatedVideoFile | null> {
  const safeFilePath = await resolveAllowedMediaPath(filePath, options.additionalRoot);
  if (!safeFilePath) return null;
  let handle: FileHandle | null = null;
  try {
    handle = await open(safeFilePath, "r");
    const header = Buffer.alloc(IMAGE_HEADER_BYTES);
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    const video = validateVideoAssetBuffer(header.subarray(0, bytesRead), filename);
    if (!video) throw new Error("Invalid video file");
    const file = await handle.stat();
    if (!file.isFile()) throw new Error("Invalid video file");
    return { ...video, handle, size: file.size, mtimeMs: file.mtimeMs };
  } catch {
    await handle?.close().catch(() => undefined);
    return null;
  }
}
