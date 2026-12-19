// Shared on-disk image thumbnailer (backgrounds, gallery + game asset images)
import { createHash } from "node:crypto";
import { extname } from "../../platform/host-path.js";
import { realPathInAppFolder } from "../../utils/app-folder.js";
import type { ValidatedImageFile } from "../../utils/media-file-security.js";
import { openMediaStore, type MediaStore } from "../../platform/media-store.js";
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
const THUMB_DIR = openMediaStore("backgroundThumbnails").root;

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
export type ThumbSource = Pick<ValidatedImageFile, "handle" | "size" | "mtimeMs">;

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
 * Cache key includes the source's absolute path and mtime so replacing a file serves the new image
 * immediately and two sources with the same basename never collide.
 * The source is `path` in `store`, which the route has opened and checked as `validated`. The preview is made from
 * that open file, never from the path again: the name could lead to another file by the time it is reopened (a link
 * put there after the route's check).
 * Returns the preview's absolute path, for the route to check and send.
 * ponytail: unused previews are not swept. There are two fixed sizes per source/version;
 * add a cache sweep if accumulated gallery previews become a storage burden.
 */
export async function resolveThumbPath(
  store: MediaStore,
  path: string,
  width: number,
  validated: ThumbSource,
): Promise<string | null> {
  if (!THUMB_WIDTHS.has(width) || !THUMBABLE_EXTS.has(extname(path).toLowerCase())) return null;

  // Professor Mari's shell can make links in the data dir when it sits in her workspace, so the cache is held to its
  // real folder. While that folder is refused, every preview request serves the original, so this logs once a minute.
  let thumbs: MediaStore;
  try {
    thumbs = openMediaStore("backgroundThumbnails", realPathInAppFolder(THUMB_DIR, THUMB_DIR));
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

  let filePath = path;
  let thumbName: string;
  let thumbPath: string;
  try {
    filePath = store.pathOf(path);
    const key = createHash("sha1").update(filePath).digest("hex").slice(0, 16);
    // Only a plain file at the name is a cache hit: a link there is replaced by the new preview, never served.
    // v3 also invalidates width-only previews that left portrait/tall images too large.
    thumbName = `v3-${width}-${validated.mtimeMs}-${key}.webp`;
    thumbPath = thumbs.pathOf(thumbName);
    if (thumbs.lstatSync(thumbName)?.kind === "file") return thumbPath;
  } catch (error) {
    logger.warn(error instanceof Error ? error : new Error(String(error)), "Image thumbnail failed for %s", filePath);
    return null;
  }

  const making = previewsMaking.get(thumbPath);
  if (making) return making;
  const made = withPreviewSlot(() => makePreview(filePath, width, { thumbs, thumbName, thumbPath, validated })).finally(
    () => previewsMaking.delete(thumbPath),
  );
  previewsMaking.set(thumbPath, made);
  return made;
}

async function makePreview(
  filePath: string,
  width: number,
  {
    thumbs,
    thumbName,
    thumbPath,
    validated,
  }: { thumbs: MediaStore; thumbName: string; thumbPath: string; validated: ThumbSource },
): Promise<string | null> {
  try {
    const sharp = await getSharp();
    const input = Buffer.alloc(validated.size);
    const { bytesRead } = await validated.handle.read(input, 0, input.length, 0);
    if (bytesRead !== validated.size) throw new Error("The validated image changed size while it was read");
    const image = sharp(input);
    const metadata = await image.metadata();
    if ((metadata.pages ?? 1) > 1) return null;
    if (metadata.format === "png") {
      // Sharp does not expose APNG frame counts. acTL must precede the first IDAT.
      // Read chunk headers, skipping metadata payloads rather than falling back to
      // a full-size image when (for example) provenance data exceeds 64 KiB.
      // The validated file is the route's to close.
      const { handle, size } = validated;
      let staticPng = false;
      const header = Buffer.alloc(8);
      // Bound both I/O and offsets for malformed/pathological files. Unknown
      // animation status still keeps the original instead of flattening it.
      for (let offset = 8, chunks = 0; offset + 12 <= size && chunks < 1024; chunks++) {
        const { bytesRead } = await handle.read(header, 0, header.length, offset);
        if (bytesRead !== header.length) break;
        const nextOffset = offset + 12 + header.readUInt32BE(0);
        if (nextOffset > size) break;
        const chunk = header.toString("ascii", 4, 8);
        if (chunk === "acTL") return null;
        if (chunk === "IDAT") {
          staticPng = true;
          break;
        }
        offset = nextOffset;
      }
      if (!staticPng) return null;
    }
    const buffer = await image
      .rotate()
      .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 72 })
      .toBuffer();
    try {
      await thumbs.write(thumbName, buffer);
    } catch (error) {
      // Preview names are content-addressed: if another request already saved this one, use it.
      if (thumbs.lstatSync(thumbName)?.kind !== "file") throw error;
    }
    return thumbPath;
  } catch (error) {
    logger.warn(error instanceof Error ? error : new Error(String(error)), "Image thumbnail failed for %s", filePath);
    return null;
  }
}
