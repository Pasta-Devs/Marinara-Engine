// Copies of pictures for Professor Mari to look at. `mari images look`, generate, edit and adjust return them on the
// command result's `images` (data URLs, #9342); her runtime attaches them to her next request, like pictures the user
// attached. Without this she picked "the best" of several versions blind.
import { getSharp } from "../image/sharp-runtime.js";

export type LookTransparency = {
  /** The source has pixels that are not fully opaque. */
  present: boolean;
  /** Some of them are only partly see-through (soft edges, glass), not just cut out. */
  partial: boolean;
  /** What the preview shows behind see-through pixels. */
  previewBackground: "checkerboard" | null;
};

export type LookImage = {
  data: string;
  mimeType: string;
  /** The picture's own size and the size the model gets, as "WxH" (null when unknown). */
  original: string | null;
  sent: string;
  /** The preview's size in bytes. */
  bytes: number;
  /** Quality or size was lowered further to fit PREVIEW_BYTE_LIMIT. */
  sizeLimited: boolean;
  transparency: LookTransparency;
};

/** Big enough to judge composition, colour and edges; small enough that a few cost little. */
const LOOK_MAX_SIDE = 1024;

/** Small pictures (stickers, weather sprites) are enlarged to this so their colours and outlines can be judged. */
const LOOK_MIN_SIDE = 384;

/** Eight retained looks take at most ~2.8 MB as base64, leaving room for history and tools on small gateways. */
const PREVIEW_BYTE_LIMIT = 256 * 1024;

/**
 * See-through parts are shown on a mid-grey checkerboard: the checks say "transparent, not painted grey", and on mid
 * tones neither white art nor dark outlines vanish (on white or black they did).
 */
const CHECK_SHADES = [104, 152] as const;
const CHECK_SIZE = 16;

function checkerboard(width: number, height: number) {
  const checks = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const shade = CHECK_SHADES[(Math.floor(x / CHECK_SIZE) + Math.floor(y / CHECK_SIZE)) % 2]!;
      const offset = (y * width + x) * 3;
      checks.fill(shade, offset, offset + 3);
    }
  }
  return checks;
}

/**
 * A model-only JPEG copy for the model to look at, at most 1024 px (or `maxSide`) and at least 384 px on the longest
 * side, and at most 256 KiB. Transparent pixels are laid over a checkerboard and reported in `transparency`; the
 * original asset is never changed. Before, a 48 px snowflake reached the model at 48 px and its pink outline looked
 * white, and a detailed PNG could take megabytes of every later request.
 */
export async function lookCopy(buffer: Buffer, maxSide = LOOK_MAX_SIDE): Promise<LookImage | null> {
  try {
    const sharp = await getSharp();
    const source = sharp(buffer, { limitInputPixels: 40_000_000 }).rotate();
    const meta = await source.metadata();
    let present = false;
    let partial = false;
    if (meta.hasAlpha) {
      const alpha = await source.clone().extractChannel("alpha").raw().toBuffer();
      for (const value of alpha) {
        if (value < 255) present = true;
        if (value > 0 && value < 255) partial = true;
        if (present && partial) break;
      }
    }
    const longest = Math.max(Number(meta.width ?? 0), Number(meta.height ?? 0));
    const enlarge = longest > 0 && longest < LOOK_MIN_SIDE;
    const original = meta.width && meta.height ? `${meta.width}x${meta.height}` : null;

    let edge = enlarge ? LOOK_MIN_SIDE : maxSide;
    let quality = 82;
    let sizeLimited = false;
    for (;;) {
      const { data: pixels, info } = await source
        .clone()
        .resize(
          edge,
          edge,
          enlarge
            ? { fit: "inside", kernel: longest <= 96 ? "nearest" : "lanczos3" }
            : { fit: "inside", withoutEnlargement: true },
        )
        .toColourspace("srgb")
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const raw = { width: info.width, height: info.height, channels: 4 as const };
      const preview = present
        ? sharp(checkerboard(info.width, info.height), { raw: { ...raw, channels: 3 } }).composite([
            { input: pixels, raw },
          ])
        : sharp(pixels, { raw }).removeAlpha();
      const data = await preview.jpeg({ quality }).toBuffer();
      if (data.length <= PREVIEW_BYTE_LIMIT || edge <= 1) {
        return {
          data: data.toString("base64"),
          mimeType: "image/jpeg",
          original,
          sent: `${info.width}x${info.height}`,
          bytes: data.length,
          sizeLimited,
          transparency: { present, partial, previewBackground: present ? "checkerboard" : null },
        };
      }
      sizeLimited = true;
      if (quality > 65) quality = 65;
      else edge = Math.max(1, Math.floor(edge * 0.8));
    }
  } catch {
    return null;
  }
}

/** Data URLs for a command result's `images`, skipping pictures that couldn't be read. */
export function lookDataUrls(copies: Array<LookImage | null>): string[] {
  return copies.filter((copy): copy is LookImage => !!copy).map((copy) => `data:${copy.mimeType};base64,${copy.data}`);
}
