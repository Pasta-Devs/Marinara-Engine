// The small copy of a picture that the picture routes send for `?w=`, made from the picture's bytes (#11270).
// services/image/image-thumbnail.ts decides when one is made, names it and keeps it. On a computer sharp makes it; the
// phone build has the web view make it (platform-web/image-preview.ts).
import { getSharp } from "../services/image/sharp-runtime.js";
import { isStillPng } from "../utils/image-metadata.js";

/** The types a preview made here may have, in the order a kept one is looked for. */
export const PREVIEW_TYPES: readonly string[] = ["image/webp"];

/** At most this many previews are made at once: sharp works on libuv's pool, four threads by default. */
export const PREVIEWS_AT_ONCE: number = 4;

/**
 * A preview of the picture whose bytes `read` gives: fitted inside `width` in both directions, turned upright by its
 * metadata, never enlarged, with its type. Null when the original should be sent, because it has more than one frame.
 * Rejects when it cannot be made; without sharp it has read nothing by then.
 */
export async function makeImagePreview(
  read: () => Promise<Buffer>,
  width: number,
): Promise<{ bytes: Uint8Array; type: string } | null> {
  const sharp = await getSharp();
  const input = await read();
  const image = sharp(input);
  const metadata = await image.metadata();
  if ((metadata.pages ?? 1) > 1) return null;
  // sharp does not expose APNG frame counts.
  if (metadata.format === "png" && !isStillPng(input)) return null;
  const bytes: Buffer = await image
    .rotate()
    .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 72 })
    .toBuffer();
  return { bytes, type: "image/webp" };
}
