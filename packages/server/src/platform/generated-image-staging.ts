// The staging folder providers write generated images into before they reach the gallery. What counts as a complete
// image lives in services/image/generated-image-files.ts.
import { mkdir, open, readdir, rename, rm, stat, type FileHandle } from "node:fs/promises";
import { dirname } from "node:path";
import type { SaveImageToDiskOptions } from "@marinara-engine/shared";
import { logger } from "../lib/logger.js";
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
      const owner = /^(\d+)-[a-f0-9-]{36}\.tmp$/.exec(entry);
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
    const path = resolveInside(GENERATED_IMAGE_STAGING_DIR, `${process.pid}-${crypto.randomUUID()}.tmp`);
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
