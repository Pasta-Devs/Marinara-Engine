// Shared on-disk image thumbnailer (backgrounds, gallery + game asset images)
import { createHash } from "node:crypto";
import { extname } from "../../platform/host-path.js";
import { realPathInAppFolder } from "../../utils/app-folder.js";
import type { ValidatedImageFile } from "../../utils/media-file-security.js";
import { openMediaStore, type MediaStore } from "../../platform/media-store.js";
import { logger } from "../../lib/logger.js";
import { logRateLimited } from "../../lib/log-rate-limit.js";
import { makeImagePreview, PREVIEW_TYPES, PREVIEWS_AT_ONCE } from "../../platform/image-preview.js";
import { extensionFromImageMime } from "../../utils/image-sniffing.js";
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
 * Extensions worth handing to the preview's maker. Anything else (animated GIF, SVG, audio, video — the game
 * asset route serves the whole directory) is rejected up front rather than re-failing a decode on
 * every request, because misses are not cached the way successes are.
 */
const THUMBABLE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".avif", ".tiff", ".tif", ".bmp"]);

/** A file a route has already opened and validated (utils/media-file-security validateImageAssetFile). */
export type ThumbSource = Pick<ValidatedImageFile, "handle" | "size" | "mtimeMs">;

/**
 * At most PREVIEWS_AT_ONCE previews are made at once, and requests for the same preview share one making. A waiting
 * preview has read nothing of its source yet, so opening a gallery of hundreds holds a few originals in memory at a
 * time, not one per tile.
 */
let previewSlotsTaken = 0;
const previewSlotQueue: Array<() => void> = [];
const previewsMaking = new Map<string, Promise<string | null>>();

async function withPreviewSlot<T>(task: () => Promise<T>): Promise<T> {
  if (previewSlotsTaken < PREVIEWS_AT_ONCE) previewSlotsTaken += 1;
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
 * should be served instead: unsupported width, animated source, or no preview made on this
 * platform (platform/image-preview.ts: `sharp` is an optional native dep).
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
  let previewKey: string;
  try {
    filePath = store.pathOf(path);
    const key = createHash("sha1").update(filePath).digest("hex").slice(0, 16);
    // Only a plain file at the name is a cache hit: a link there is replaced by the new preview, never served.
    // v3 also invalidates width-only previews that left portrait/tall images too large.
    previewKey = `v3-${width}-${validated.mtimeMs}-${key}`;
    for (const type of PREVIEW_TYPES) {
      const thumbName = previewName(previewKey, type);
      if (thumbs.lstatSync(thumbName)?.kind === "file") return thumbs.pathOf(thumbName);
    }
  } catch (error) {
    logger.warn(error instanceof Error ? error : new Error(String(error)), "Image thumbnail failed for %s", filePath);
    return null;
  }

  const making = previewsMaking.get(previewKey);
  if (making) return making;
  const made = withPreviewSlot(() => makePreview(filePath, width, { thumbs, previewKey, validated })).finally(() =>
    previewsMaking.delete(previewKey),
  );
  previewsMaking.set(previewKey, made);
  return made;
}

/** A preview's file name, whose extension is its type's: the maker's engine decides the type (platform/image-preview.ts). */
const previewName = (previewKey: string, type: string) => `${previewKey}.${extensionFromImageMime(type)}`;

async function makePreview(
  filePath: string,
  width: number,
  { thumbs, previewKey, validated }: { thumbs: MediaStore; previewKey: string; validated: ThumbSource },
): Promise<string | null> {
  try {
    // The validated file is the route's to close.
    const readSource = async () => {
      const input = Buffer.alloc(validated.size);
      const { bytesRead } = await validated.handle.read(input, 0, input.length, 0);
      if (bytesRead !== validated.size) throw new Error("The validated image changed size while it was read");
      return input;
    };
    const preview = await makeImagePreview(readSource, width);
    if (!preview) return null;
    const thumbName = previewName(previewKey, preview.type);
    try {
      await thumbs.write(thumbName, preview.bytes);
    } catch (error) {
      // Preview names are content-addressed: if another request already saved this one, use it.
      if (thumbs.lstatSync(thumbName)?.kind !== "file") throw error;
    }
    return thumbs.pathOf(thumbName);
  } catch (error) {
    logger.warn(error instanceof Error ? error : new Error(String(error)), "Image thumbnail failed for %s", filePath);
    return null;
  }
}
