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

/**
 * One. WebKit decodes on the worker's thread, so a second gained it no time and held 40 to 106 MiB more at the peak (60
 * PNGs of 2,048 by 2,048, then 12 of 4,096 by 4,096, in WebKit 17.4).
 * ponytail: in Chromium two at once took 60 to 73% of the time, for 26 to 228 MiB more. If a gallery opens slowly on
 * Android phones, let Chromium make two.
 */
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
    // The file's own proportions: an engine rounds up the side it was not given.
    const { width: across, height: down } = size ?? bitmap;
    const longer = Math.max(across, down);
    if (longer <= width) return null;
    const shorter = Math.max(1, Math.round((Math.min(across, down) * width) / longer));
    canvas = bitmap.width >= bitmap.height ? new OffscreenCanvas(width, shorter) : new OffscreenCanvas(shorter, width);
    // Drawn in memory rather than on the GPU: its pixels are read back at once.
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("The web view gave no canvas to draw on");
    context.imageSmoothingQuality = "medium";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    if (isBlank(data)) throw new Error("The web view drew nothing");
    const made = await encode(canvas, data);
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
      // The brands of the file's first box, which is far shorter; "avis" is an image sequence's.
      return !text(8, 256).includes("avis");
    default:
      return false;
  }
}

/**
 * Whether every pixel is clear, or every one black. WebKit gives such a bitmap, and no error, for a picture whose data
 * it cannot decode; a picture that is all black loses only its preview.
 */
function isBlank(data: Uint8ClampedArray): boolean {
  const pixels = new Uint32Array(data.buffer);
  const first = pixels[0];
  return (first === 0 || first === 0xff000000) && pixels.every((pixel) => pixel === first);
}

/** The canvas as the smallest type this engine encodes that keeps it as it is. The qualities look alike. */
async function encode(canvas: OffscreenCanvas, pixels: Uint8ClampedArray): Promise<Blob> {
  if (encodesWebp) {
    const webp = await canvas.convertToBlob({ type: "image/webp", quality: 0.72 });
    if (webp.type === "image/webp") return webp;
    encodesWebp = false;
  }
  for (let alpha = 3; alpha < pixels.length; alpha += 4) {
    if (pixels[alpha] !== 255) return canvas.convertToBlob({ type: "image/png" });
  }
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.5 });
}
