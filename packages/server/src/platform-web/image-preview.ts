// platform/image-preview.ts for the phone build (#11270). There is no sharp on a phone: the web view decodes, scales and
// encodes the picture in the core's worker, with createImageBitmap and an OffscreenCanvas. Measured in Chromium 124 and
// WebKit 17.4, the floor's engines, and in this repository's Playwright (Chromium 160, WebKit 27.2):
// - Chromium encodes WebP. WebKit answers PNG when asked for WebP, so there an opaque picture becomes a JPEG and one
//   with any transparency a PNG. The type is read from what came back, never assumed;
// - giving createImageBitmap the size avoids a full-size bitmap in both (64 MiB for 4,096 by 4,096). Its "high" quality
//   leaves jagged edges in Chromium 124 and in both WebKits when a picture shrinks more than twofold; "medium" does not;
// - with one side given, every engine keeps the proportions of a picture turned by its metadata, but Chromium 124 gives
//   that side to the picture as stored and the others to the picture as shown. So the bitmap may come back larger than
//   asked, and drawing it fits it.
// WebKit decodes on the worker's thread, so the core answers nothing else meanwhile; Chromium encodes there.
import type * as Platform from "../platform/image-preview.js";
import { logRateLimited } from "../lib/log-rate-limit.js";
import { isStillPng, pngOrientation, readImageDimensionsFromBuffer } from "../utils/image-metadata.js";
import { isAllowedImageBuffer } from "../utils/image-sniffing.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./image-preview.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const PREVIEW_TYPES: typeof Platform.PREVIEW_TYPES = ["image/webp", "image/jpeg", "image/png"];

export const PREVIEWS_AT_ONCE: typeof Platform.PREVIEWS_AT_ONCE = 1;

/** Until this engine answers another type for it. */
let encodesWebp = true;

/** Null for every picture whose original should be sent: a failure too, which is logged at most once a minute. */
export const makeImagePreview: typeof Platform.makeImagePreview = async (read, width) => {
  let bitmap: ImageBitmap | undefined;
  let canvas: OffscreenCanvas | undefined;
  try {
    const bytes = await read();
    if (!showsOnePicture(bytes)) return null;
    // An AVIF's header is not read, so it is decoded at its full size.
    const size = readImageDimensionsFromBuffer(bytes);
    if (size && Math.max(size.width, size.height) <= width) return null;
    const picture = new Blob([bytes]);
    bitmap = !size
      ? await createImageBitmap(picture)
      : size.width >= size.height
        ? await createImageBitmap(picture, { resizeWidth: width, resizeQuality: "medium" })
        : await createImageBitmap(picture, { resizeHeight: width, resizeQuality: "medium" });
    const scale = Math.min(1, width / Math.max(bitmap.width, bitmap.height));
    if (!size && scale === 1) return null;
    canvas = new OffscreenCanvas(
      Math.max(1, Math.round(bitmap.width * scale)),
      Math.max(1, Math.round(bitmap.height * scale)),
    );
    // Drawn in memory rather than on the GPU: its pixels are read back at once.
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("The web view gave no canvas to draw on");
    context.imageSmoothingQuality = "medium";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const made = await encode(canvas, context);
    return { bytes: new Uint8Array(await made.arrayBuffer()), type: made.type };
  } catch (error) {
    logRateLimited(
      "warn",
      "image-preview",
      error,
      "Serving an original image: the web view could not make its preview",
    );
    return null;
  } finally {
    // Their pixels are freed now, not when the engine next collects garbage.
    bitmap?.close();
    if (canvas) canvas.width = 0;
  }
};

/**
 * Whether the bytes are one still picture that the web view shows as it shows the original, from the file's own header.
 * False when that cannot be told: a GIF, and a WebP or AVIF marked as animated, whatever number of frames it holds.
 */
function showsOnePicture(bytes: Uint8Array): boolean {
  const text = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  switch (isAllowedImageBuffer(bytes)?.ext) {
    case "jpg":
      return true;
    case "png":
      // Chromium 124 turns a PNG by its EXIF block in a page but not here, so a preview would lie on its side.
      return isStillPng(bytes) && pngOrientation(bytes) === 1;
    case "webp":
      return !(text(12, 16) === "VP8X" && bytes[20]! & 0b10);
    case "avif":
      // The brands of the file's first box; "avis" is an image sequence's.
      return !text(8, Math.min(256, new DataView(bytes.buffer, bytes.byteOffset).getUint32(0))).includes("avis");
    default:
      return false;
  }
}

/** The canvas as the smallest type this engine encodes that keeps it as it is. The qualities look alike. */
async function encode(canvas: OffscreenCanvas, context: OffscreenCanvasRenderingContext2D): Promise<Blob> {
  if (encodesWebp) {
    const webp = await canvas.convertToBlob({ type: "image/webp", quality: 0.72 });
    if (webp.type === "image/webp") return webp;
    encodesWebp = false;
  }
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let alpha = 3; alpha < data.length; alpha += 4) {
    if (data[alpha] !== 255) return canvas.convertToBlob({ type: "image/png" });
  }
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.5 });
}
