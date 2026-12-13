// Where generated images go and what counts as a complete one. The staging folder and its file reads live in
// platform/generated-image-staging.ts.
import type { ImageGenResult, SaveImageToDiskOptions } from "@marinara-engine/shared";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { newId } from "../../utils/id-generator.js";
import { readImageDimensionsFromBuffer, type ImageDimensions } from "../../utils/image-metadata.js";
import { isAllowedImageBuffer, resolveInside } from "../../utils/security.js";

export const GALLERY_DIR = dataPath(DATA_DIR, "gallery");
// Gemini's widest 4K canvas is 12288 × 1536. Leave room for its uncompressed RGBA pixels and PNG overhead.
export const MAX_FILE_IMAGE_PIXELS = 20_000_000;
export const MAX_FILE_IMAGE_BYTES = 80 * 1024 * 1024;

export type SavedImageGenResult = Omit<ImageGenResult, "base64"> & { filePath: string };

export function galleryImageDestination(chatId: string, ext: string, options: SaveImageToDiskOptions) {
  const owner = options.shared ? "shared" : chatId;
  const filename = `${newId()}.${ext}`;
  return { absolutePath: resolveInside(GALLERY_DIR, owner, filename), filePath: `${owner}/${filename}` };
}

/**
 * The format of a generated image file of `size` bytes from its first bytes, and its dimensions when the header holds
 * them. `readAt` reads the file's end. Throws when the file is not a supported image or is incomplete.
 */
export async function checkGeneratedImageBytes(
  header: Buffer,
  size: number,
  readAt: (length: number, position: number) => Promise<Buffer>,
) {
  const image = isAllowedImageBuffer(header);
  if (!image) throw new Error("Generated file is not a supported image");
  if (image.ext === "png") {
    const end = size >= 12 ? await readAt(12, size - 12) : Buffer.alloc(0);
    if (header.toString("ascii", 12, 16) !== "IHDR" || !end.equals(Buffer.from("0000000049454e44ae426082", "hex"))) {
      throw new Error("Generated PNG file is incomplete");
    }
  } else if (image.ext === "jpg") {
    const end = await readAt(2, size - 2);
    if (end[0] !== 0xff || end[1] !== 0xd9) throw new Error("Generated JPEG file is incomplete");
  } else if (image.ext === "webp" && header.readUInt32LE(4) + 8 !== size) {
    throw new Error("Generated WebP file is incomplete");
  }
  const dimensions = readImageDimensionsFromBuffer(header, size);
  if (image.ext === "webp" && !dimensions) throw new Error("Generated WebP file is incomplete or invalid");
  return { image, dimensions };
}

/** Throws unless the dimensions are known and within MAX_FILE_IMAGE_PIXELS. */
export function checkGeneratedImagePixels(dimensions: ImageDimensions | null): asserts dimensions is ImageDimensions {
  if (!dimensions) throw new Error("Could not read dimensions from the generated image");
  if (dimensions.width * dimensions.height > MAX_FILE_IMAGE_PIXELS) {
    throw new Error(`Generated image exceeds the ${MAX_FILE_IMAGE_PIXELS} pixel limit`);
  }
}
