import { randomUUID } from "node:crypto";
import { mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { ImageGenResult, SaveImageToDiskOptions } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { newId } from "../../utils/id-generator.js";
import { readImageDimensionsFromBuffer } from "../../utils/image-metadata.js";
import { isAllowedImageBuffer, resolveInside } from "../../utils/security.js";
import { getSharp } from "../../utils/sharp.js";
import { formatGeneratedImageFileForStorage } from "./generated-image-format.js";

export const GALLERY_DIR = join(DATA_DIR, "gallery");
const GENERATED_IMAGE_STAGING_DIR = resolveInside(GALLERY_DIR, ".staging", "generated");
const PROCESS_STARTED_AT = Date.now() - process.uptime() * 1000;
// Gemini's widest 4K canvas is 12288 × 1536. Leave room for its uncompressed RGBA pixels and PNG overhead.
export const MAX_FILE_IMAGE_PIXELS = 20_000_000;
export const MAX_FILE_IMAGE_BYTES = 80 * 1024 * 1024;

export type SavedImageGenResult = Omit<ImageGenResult, "base64"> & { filePath: string };

export function galleryImageDestination(chatId: string, ext: string, options: SaveImageToDiskOptions) {
  const owner = options.shared ? "shared" : chatId;
  const filename = `${newId()}.${ext}`;
  return { absolutePath: resolveInside(GALLERY_DIR, owner, filename), filePath: `${owner}/${filename}` };
}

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
        if (file && file.mtimeMs < PROCESS_STARTED_AT) await rm(path, { force: true });
        continue;
      }
      try {
        process.kill(pid, 0);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ESRCH") {
          await rm(path, { force: true });
        }
      }
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      logger.warn(error, "[image-gen] Could not sweep abandoned generated image files");
    }
  }
}

async function inspectImageFile(path: string) {
  const file = await open(path, "r");
  let header: Buffer;
  let image: ReturnType<typeof isAllowedImageBuffer>;
  try {
    const { size } = await file.stat();
    if (size > MAX_FILE_IMAGE_BYTES) throw new Error("Generated image exceeds the file size limit");
    // Common raster formats have their dimensions near the beginning. Never fall back to reading the whole file.
    const buffer = Buffer.alloc(Math.min(size, 1024 * 1024));
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    header = buffer.subarray(0, bytesRead);
    image = isAllowedImageBuffer(header);
    if (!image) throw new Error("Generated file is not a supported image");
    if (image.ext === "png") {
      const end = Buffer.alloc(12);
      if (size >= end.length) await file.read(end, 0, end.length, size - end.length);
      if (header.toString("ascii", 12, 16) !== "IHDR" || !end.equals(Buffer.from("0000000049454e44ae426082", "hex"))) {
        throw new Error("Generated PNG file is incomplete");
      }
    } else if (image.ext === "webp" && header.readUInt32LE(4) + 8 !== size) {
      throw new Error("Generated WebP file is incomplete");
    }
  } finally {
    await file.close();
  }
  let dimensions = readImageDimensionsFromBuffer(header);
  if (!dimensions) {
    const sharp = await getSharp();
    const metadata = await sharp?.(path, { limitInputPixels: MAX_FILE_IMAGE_PIXELS }).metadata();
    if (metadata?.width && metadata.height) dimensions = { width: metadata.width, height: metadata.height };
  }
  if (!dimensions) throw new Error("Could not read dimensions from the generated image");
  if (dimensions.width * dimensions.height > MAX_FILE_IMAGE_PIXELS) {
    throw new Error(`Generated image exceeds the ${MAX_FILE_IMAGE_PIXELS} pixel limit`);
  }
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
    const path = resolveInside(GENERATED_IMAGE_STAGING_DIR, `${process.pid}-${randomUUID()}.tmp`);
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
