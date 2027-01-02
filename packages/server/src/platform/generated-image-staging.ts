// The staging folder providers write generated images into before they reach the gallery. What counts as a complete
// image lives in services/image/generated-image-files.ts.
import { mkdir, open, readdir, rename, rm, stat, type FileHandle } from "node:fs/promises";
import { dirname } from "node:path";
import type { SaveImageToDiskOptions } from "@marinara-engine/shared";
import { logger } from "../lib/logger.js";
import { temporaryPathFor } from "./atomic-write.js";
import { resolveInside } from "../utils/security.js";
import { getSharp } from "../utils/sharp.js";
import { formatGeneratedImageFileForStorage } from "../services/image/generated-image-format.js";
import {
  GALLERY_DIR,
  MAX_FILE_IMAGE_BYTES,
  MAX_FILE_IMAGE_PIXELS,
  checkGeneratedImageBytes,
  checkGeneratedImagePixels,
  galleryImageDestination,
  type SavedImageGenResult,
} from "../services/image/generated-image-files.js";

const GENERATED_IMAGE_STAGING_DIR = resolveInside(GALLERY_DIR, ".staging", "generated");
const PROCESS_STARTED_AT = Date.now() - process.uptime() * 1000;

/** Reclaim files left by a server that stopped before its request could clean up. */
export async function sweepAbandonedGeneratedImages(): Promise<void> {
  try {
    for (const entry of await readdir(GENERATED_IMAGE_STAGING_DIR)) {
      // `.<pid>.<random>.tmp`, and `<pid>-<uuid>.tmp` from 2.5.4 and before.
      const owner = /^\.?(\d+)(?:\.[a-f0-9]{12}|-[a-f0-9-]{36})\.tmp$/.exec(entry);
      const pid = Number(owner?.[1]);
      if (!Number.isSafeInteger(pid) || pid <= 0) continue;
      const path = resolveInside(GENERATED_IMAGE_STAGING_DIR, entry);
      if (pid === process.pid) {
        // Container restarts can give the next server the same PID.
        const file = await stat(path).catch(() => null);
        if (!file || file.mtimeMs >= PROCESS_STARTED_AT) continue;
      } else {
        try {
          process.kill(pid, 0);
          continue;
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== "ESRCH") continue;
        }
      }
      await rm(path, { force: true }).catch((error: unknown) => {
        logger.warn(error, "[image-gen] Could not remove an abandoned generated image");
      });
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      logger.warn(error, "[image-gen] Could not sweep abandoned generated image files");
    }
  }
}

async function readImageBytes(file: FileHandle, length: number, position: number): Promise<Buffer> {
  const buffer = Buffer.alloc(length);
  let offset = 0;
  while (offset < length) {
    const { bytesRead } = await file.read(buffer, offset, length - offset, position + offset);
    if (!bytesRead) break;
    offset += bytesRead;
  }
  return buffer.subarray(0, offset);
}

/** Whether a staged PNG has no animation chunk before its first image data. */
async function isStillPng(path: string): Promise<boolean> {
  const file = await open(path, "r");
  try {
    const header = Buffer.alloc(8);
    for (let index = 0, offset = 8; index < 8192; index++) {
      const { bytesRead } = await file.read(header, 0, header.length, offset);
      if (bytesRead !== header.length) break;
      const type = header.toString("ascii", 4);
      if (type === "IDAT") return true;
      if (type === "acTL") break;
      offset += 12 + header.readUInt32BE(0);
    }
    return false;
  } finally {
    await file.close();
  }
}

/** A new staged file a provider's image streams into. Refused when the name is taken. */
export type StagedImageFile = { write(data: Uint8Array): Promise<void>; close(): Promise<void> };

export async function createStagedImageFile(path: string): Promise<StagedImageFile> {
  const handle = await open(path, "wx");
  return {
    write: (data) => handle.writeFile(data),
    close: () => handle.close(),
  };
}

async function inspectImageFile(path: string) {
  const file = await open(path, "r");
  let checked: Awaited<ReturnType<typeof checkGeneratedImageBytes>>;
  try {
    const { size } = await file.stat();
    if (size > MAX_FILE_IMAGE_BYTES) throw new Error("Generated image exceeds the file size limit");
    // Common raster formats have their dimensions near the beginning. Never fall back to reading the whole file.
    const header = await readImageBytes(file, Math.min(size, 1024 * 1024), 0);
    checked = await checkGeneratedImageBytes(header, size, (length, position) =>
      readImageBytes(file, length, position),
    );
  } finally {
    await file.close();
  }
  const { image } = checked;
  let { dimensions } = checked;
  if (!dimensions) {
    const sharp = await getSharp();
    const metadata = await sharp?.(path, { limitInputPixels: MAX_FILE_IMAGE_PIXELS }).metadata();
    if (metadata?.width && metadata.height) dimensions = { width: metadata.width, height: metadata.height };
  }
  checkGeneratedImagePixels(dimensions);
  return { ...image, ...dimensions };
}

/** Give a provider private paths to write to, then promote its validated output into the gallery. */
export async function withGeneratedImageFiles<T>(
  run: (files: {
    stagePath: () => string;
    save: (
      path: string,
      chatId: string,
      options: SaveImageToDiskOptions,
      signal: AbortSignal,
      preserveProviderOutput: boolean,
    ) => Promise<SavedImageGenResult>;
  }) => Promise<T>,
): Promise<T> {
  await mkdir(GENERATED_IMAGE_STAGING_DIR, { recursive: true });
  const staged = new Set<string>();
  const stagePath = () => {
    const path = temporaryPathFor(resolveInside(GENERATED_IMAGE_STAGING_DIR, String(process.pid)));
    staged.add(path);
    return path;
  };
  try {
    return await run({
      stagePath,
      async save(path, chatId, options, signal, preserveProviderOutput) {
        if (!staged.has(path)) throw new Error("Generated image file was not staged for this request");
        signal.throwIfAborted();
        let image = await inspectImageFile(path);
        if (!preserveProviderOutput) {
          const format = await formatGeneratedImageFileForStorage(
            path,
            stagePath,
            image.mimeType,
            MAX_FILE_IMAGE_PIXELS,
            isStillPng,
          );
          if (format) {
            try {
              const converted = await inspectImageFile(format);
              if (converted.width === image.width && converted.height === image.height) {
                image = converted;
                path = format;
              }
            } catch (error) {
              logger.warn(error, "[image-gen] Could not verify generated WebP; keeping the original image");
            }
          }
        }
        signal.throwIfAborted();
        const { absolutePath, filePath } = galleryImageDestination(chatId, image.ext, options);
        await mkdir(dirname(absolutePath), { recursive: true });
        signal.throwIfAborted();
        await rename(path, absolutePath);
        staged.delete(path);
        return { ...image, filePath };
      },
    });
  } finally {
    await Promise.all(
      [...staged].map((path) =>
        rm(path, { force: true }).catch((error: unknown) => {
          logger.warn(error, "[image-gen] Could not remove a staged generated image");
        }),
      ),
    );
  }
}
