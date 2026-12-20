import type { ImageGenResult } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { getSharp } from "./sharp-runtime.js";
import { base64ToBytes, bytesToBase64 } from "@marinara-engine/shared";

let saveAsWebp = false;
let webpQuality = 95;

/** Mirror the synced UI preference, including startup, profile restore and settings removal. */
export function applyGeneratedImageFormatUiSettingsValue(value: string | null): void {
  let settings: Record<string, unknown> = {};
  try {
    const parsed: unknown = value ? JSON.parse(value) : null;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) settings = parsed as Record<string, unknown>;
  } catch {
    // An absent or invalid preference keeps the original provider output.
  }
  saveAsWebp = settings.saveGeneratedImagesAsWebp === true;
  const quality = settings.generatedImageWebpQuality;
  webpQuality =
    typeof quality === "number" && Number.isFinite(quality) ? Math.max(1, Math.min(100, Math.round(quality))) : 95;
}

export async function loadGeneratedImageFormatUiSettings(storage: { get(key: string): Promise<string | null> }) {
  applyGeneratedImageFormatUiSettingsValue(await storage.get("ui"));
}

/** Convert once before callers save the image, so file contents, MIME type and extension agree. */
export async function formatGeneratedImageForStorage(result: ImageGenResult): Promise<ImageGenResult> {
  if (!saveAsWebp || (result.mimeType !== "image/png" && result.mimeType !== "image/jpeg")) return result;
  try {
    const input = base64ToBytes(result.base64);
    // Some sharp builds decode only the first APNG frame. Leave animated PNGs intact.
    if (result.mimeType === "image/png") {
      const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
      for (let offset = 8; offset + 12 <= input.length;) {
        const type = String.fromCharCode(...input.subarray(offset + 4, offset + 8));
        if (type === "acTL") return result;
        if (type === "IDAT") break;
        offset += 12 + view.getUint32(offset);
      }
    }
    const sharp = await getSharp();
    const image = sharp(input);
    const buffer = await image.keepMetadata().webp({ quality: webpQuality, alphaQuality: 100 }).toBuffer();
    return { ...result, base64: bytesToBase64(buffer), mimeType: "image/webp", ext: "webp" };
  } catch (error) {
    // A local encoding problem must never discard a paid result or trigger another provider generation.
    logger.warn(error, "[image-gen] WebP conversion unavailable; keeping the original generated image");
    return result;
  }
}

/**
 * Apply the same preference without pulling the source or encoded WebP into a JS buffer. `isStillPng` reads the staged
 * file's chunk headers (platform/generated-image-staging.ts).
 */
export async function formatGeneratedImageFileForStorage(
  source: string,
  stagePath: () => string,
  mimeType: string,
  limitInputPixels: number,
  isStillPng: (path: string) => Promise<boolean>,
): Promise<string | null> {
  if (!saveAsWebp || (mimeType !== "image/png" && mimeType !== "image/jpeg")) return null;
  try {
    if (mimeType === "image/png" && !(await isStillPng(source))) return null;
    const sharp = await getSharp();
    const output = stagePath();
    await sharp(source, { limitInputPixels })
      .keepMetadata()
      .webp({ quality: webpQuality, alphaQuality: 100 })
      .toFile(output);
    return output;
  } catch (error) {
    logger.warn(error, "[image-gen] WebP conversion unavailable; keeping the original generated image");
    return null;
  }
}
