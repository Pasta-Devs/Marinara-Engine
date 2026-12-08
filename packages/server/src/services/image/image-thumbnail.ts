// ──────────────────────────────────────────────
// Shared on-disk image thumbnailer (backgrounds, gallery + game asset images)
// ──────────────────────────────────────────────
import { existsSync, lstatSync, mkdirSync, renameSync, statSync, unlinkSync } from "fs";
import { open, writeFile, type FileHandle } from "fs/promises";
import { createHash, randomUUID } from "crypto";
import { extname, join } from "path";
import { realPathInAppFolder } from "../../utils/app-folder.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { logger } from "../../lib/logger.js";
import { logRateLimited } from "../../lib/log-rate-limit.js";
import { getSharp } from "./sharp-runtime.js";
import {
  AVATAR_CARD_PREVIEW_WIDTH,
  AVATAR_ROW_PREVIEW_WIDTH,
  BACKGROUND_THUMBNAIL_WIDTH,
  CHAT_IMAGE_PREVIEW_WIDTH,
} from "@marinara-engine/shared";

// Sibling of the image directories, never inside them: the background library listing walks its own dir.
const THUMB_DIR = join(DATA_DIR, "backgrounds-thumbs");

/**
 * Fixed bounds only, so `?w=` cannot create arbitrarily many copies of each image.
 * Compact tiles and small avatars fit inside 320px, Library card pictures inside 640px,
 * mobile inline illustrations inside 1024px.
 */
const THUMB_WIDTHS = new Set([
  AVATAR_ROW_PREVIEW_WIDTH,
  BACKGROUND_THUMBNAIL_WIDTH,
  AVATAR_CARD_PREVIEW_WIDTH,
  CHAT_IMAGE_PREVIEW_WIDTH,
]);

/**
 * Extensions worth handing to sharp. Anything else (animated GIF, SVG, audio, video — the game
 * asset route serves the whole directory) is rejected up front rather than re-failing a decode on
 * every request, because misses are not cached the way successes are.
 */
const THUMBABLE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif", ".tiff", ".tif", ".bmp"]);

/** A file a route has already opened and validated (utils/media-file-security validateImageAssetFile). */
export type ThumbSource = { handle: FileHandle; size: number; mtimeMs: number };

/**
 * At most this many previews are made at once (sharp works on libuv's pool, four threads by default), and requests for
 * the same preview share one making. A waiting preview has read nothing of its source yet, so opening a gallery of
 * hundreds holds a few originals in memory at a time, not one per tile.
 */
const MAX_PREVIEWS_MAKING = 4;
let previewSlotsTaken = 0;
const previewSlotQueue: Array<() => void> = [];
const previewsMaking = new Map<string, Promise<string | null>>();

async function withPreviewSlot<T>(task: () => Promise<T>): Promise<T> {
  if (previewSlotsTaken < MAX_PREVIEWS_MAKING) previewSlotsTaken += 1;
  else await new Promise<void>((resolve) => previewSlotQueue.push(resolve));
  try {
    return await task();
  } finally {
    // The slot passes straight to the next waiting preview, so a new request cannot take it in between.
    const next = previewSlotQueue.shift();
    if (next) next();
    else previewSlotsTaken -= 1;
  }
}

/** Parse a `?w=` query value into a supported width, or null when the original should be served. */
export function parseThumbnailWidth(value: unknown): number | null {
  const width = Number(value);
  return Number.isFinite(width) && THUMB_WIDTHS.has(width) ? width : null;
}

/**
 * Downscaled copy of an image, cached on disk. Returns null whenever the original
 * should be served instead: unsupported width, animated source, or no `sharp` on this
 * platform (it is an optional native dep — see services/image/sharp-runtime).
 *
 * Cache key includes the source path and mtime so replacing a file serves the new image
 * immediately and two sources with the same basename never collide.
 * With `validated`, the preview is made from that open file, never from the path again: the name could lead to
 * another file by the time it is reopened (a link put there after the route's check).
 * ponytail: unused previews are not swept. There are two fixed sizes per source/version;
 * add a cache sweep if accumulated gallery previews become a storage burden.
 */
export async function resolveThumbPath(
  filePath: string,
  width: number,
  validated?: ThumbSource,
): Promise<string | null> {
  if (!THUMB_WIDTHS.has(width) || !THUMBABLE_EXTS.has(extname(filePath).toLowerCase())) return null;

  // Professor Mari's shell can make links in the data dir when it sits in her workspace, so the cache is held to its
  // real folder. While that folder is refused, every preview request serves the original, so this logs once a minute.
  let thumbDir: string;
  try {
    thumbDir = realPathInAppFolder(THUMB_DIR, THUMB_DIR);
  } catch (error) {
    logRateLimited(
      "warn",
      "image-thumbnail:cache-folder",
      error,
      "Serving original images: the preview folder %s leads out of its place in the data folder or cannot be resolved",
      THUMB_DIR,
    );
    return null;
  }

  let source: { size: number; mtimeMs: number };
  let thumbPath: string;
  try {
    // Inside the try: the source can vanish between the caller's existsSync and this stat.
    const key = createHash("sha1").update(filePath).digest("hex").slice(0, 16);
    source = validated ?? statSync(filePath);
    // Only a plain file at the name is a cache hit: a link there is replaced by the new preview, never served.
    // v3 also invalidates width-only previews that left portrait/tall images too large.
    thumbPath = join(thumbDir, `v3-${width}-${source.mtimeMs}-${key}.webp`);
    if (lstatSync(thumbPath, { throwIfNoEntry: false })?.isFile()) return thumbPath;
  } catch (error) {
    logger.warn(error instanceof Error ? error : new Error(String(error)), "Image thumbnail failed for %s", filePath);
    return null;
  }

  const making = previewsMaking.get(thumbPath);
  if (making) return making;
  const made = withPreviewSlot(() => makePreview(filePath, width, { thumbDir, thumbPath, source, validated })).finally(
    () => previewsMaking.delete(thumbPath),
  );
  previewsMaking.set(thumbPath, made);
  return made;
}

async function makePreview(
  filePath: string,
  width: number,
  {
    thumbDir,
    thumbPath,
    source,
    validated,
  }: { thumbDir: string; thumbPath: string; source: { size: number }; validated?: ThumbSource },
): Promise<string | null> {
  try {
    const sharp = await getSharp();
    let input: string | Buffer = filePath;
    if (validated) {
      input = Buffer.alloc(validated.size);
      const { bytesRead } = await validated.handle.read(input, 0, input.length, 0);
      if (bytesRead !== validated.size) throw new Error("The validated image changed size while it was read");
    }
    const image = sharp(input);
    const metadata = await image.metadata();
    if ((metadata.pages ?? 1) > 1) return null;
    if (metadata.format === "png") {
      // Sharp does not expose APNG frame counts. acTL must precede the first IDAT.
      // Read chunk headers, skipping metadata payloads rather than falling back to
      // a full-size image when (for example) provenance data exceeds 64 KiB.
      const handle = validated?.handle ?? (await open(filePath, "r"));
      let staticPng = false;
      try {
        const header = Buffer.alloc(8);
        // Bound both I/O and offsets for malformed/pathological files. Unknown
        // animation status still keeps the original instead of flattening it.
        for (let offset = 8, chunks = 0; offset + 12 <= source.size && chunks < 1024; chunks++) {
          const { bytesRead } = await handle.read(header, 0, header.length, offset);
          if (bytesRead !== header.length) break;
          const nextOffset = offset + 12 + header.readUInt32BE(0);
          if (nextOffset > source.size) break;
          const chunk = header.toString("ascii", 4, 8);
          if (chunk === "acTL") return null;
          if (chunk === "IDAT") {
            staticPng = true;
            break;
          }
          offset = nextOffset;
        }
      } finally {
        // The validated file is the route's to close.
        if (!validated) await handle.close();
      }
      if (!staticPng) return null;
    }
    const buffer = await image
      .rotate()
      .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 72 })
      .toBuffer();
    mkdirSync(thumbDir, { recursive: true });
    const temporaryPath = `${thumbPath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporaryPath, buffer, { flag: "wx" });
      try {
        renameSync(temporaryPath, thumbPath);
      } catch (error) {
        // On Windows, a concurrent winner may make rename fail because the target now exists.
        if (!lstatSync(thumbPath, { throwIfNoEntry: false })?.isFile()) throw error;
      }
    } finally {
      if (existsSync(temporaryPath)) unlinkSync(temporaryPath);
    }
    return thumbPath;
  } catch (error) {
    logger.warn(error instanceof Error ? error : new Error(String(error)), "Image thumbnail failed for %s", filePath);
    return null;
  }
}
