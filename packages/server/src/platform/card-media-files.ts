// A card's media files on disk (#10605): its gallery folders in both libraries, the pictures "Clean up" keeps for
// "Undo clean up", its uploaded gallery videos and their manifest (through media stores at the library video
// folders), avatar files, and the files a card export reads.
// The card routes' logic in services/characters calls these; nothing here answers a request.
import { copyFile, cp, lstat, writeFile, mkdir, readFile, readdir, stat, unlink } from "node:fs/promises";
import { basename, extname, join, resolve, sep } from "node:path";
import { createWriteStream, existsSync, rmSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import { MAX_FILE_SIZES, base64ByteLength } from "@marinara-engine/shared";
import type { DB } from "../db/connection.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { DATA_FOLDERS, dataPath } from "./data-layout.js";
import { DataUrl } from "../utils/export-stream.js";
import { isAllowedImageBuffer, resolveInside } from "../utils/security.js";
import {
  validateImageAssetFile,
  validateVideoAssetFile,
  type ValidatedImageFile,
} from "../utils/media-file-security.js";
import { newId } from "../utils/id-generator.js";
import { createMinimalPng } from "../utils/png-chunks.js";
import { logger } from "../lib/logger.js";
import { embeddedSpriteSizesAreWithinLimits, MAX_EMBEDDED_SPRITE_COUNT } from "../services/import/marinara.importer.js";
import { spriteDirectory } from "../services/sprites/sprite-catalog.js";
import {
  galleryFileHasReferences,
  resolveStoredGalleryFile,
  unlinkGalleryFileIfUnreferenced,
} from "../services/image/gallery-file-lifecycle.js";
import { parseThumbnailWidth, resolveThumbPath } from "../services/image/image-thumbnail.js";
import { openMediaStore } from "./media-store.js";
import { GALLERY_VIDEO_ROOTS } from "../services/storage/card-library-folders.js";
import { type CardRefusal, refuse } from "../services/characters/card-refusal.js";

const CHARACTER_GALLERY_ROOT = dataPath(DATA_DIR, "gallery", "characters");
const PERSONA_GALLERY_ROOT = dataPath(DATA_DIR, "gallery", "personas");
export const ALLOWED_GALLERY_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);

/** An uploaded file as the multipart reader hands it over: its name, its bytes as a stream and the fields sent with it. */
export type UploadedFilePart = {
  filename: string;
  file: NodeJS.ReadableStream & AsyncIterable<Uint8Array> & { truncated?: boolean };
  fields: unknown;
};

/** The extension of an uploaded file's name, lower case with its dot, as `path.extname` reads it. */
export function uploadExtension(filename: string): string {
  return extname(filename).toLowerCase();
}

export type GalleryVideoEntry = {
  id: string;
  filename: string;
  label: string;
  prompt: string;
  provider: string;
  model: string;
  aspectRatio: string;
  durationSeconds: number | null;
  createdAt: string;
  updatedAt: string;
};

type GalleryVideoManifest = {
  version: 1;
  videos: GalleryVideoEntry[];
};

export function isMultipartFileTruncated(data: UploadedFilePart) {
  return (data.file as typeof data.file & { truncated?: boolean }).truncated === true;
}

/** Gallery image folders of both libraries; a card moved between them (#10015) can have pictures in either. */
const GALLERY_IMAGE_FOLDERS = [
  { root: CHARACTER_GALLERY_ROOT, folder: "characters" },
  { root: PERSONA_GALLERY_ROOT, folder: "personas" },
] as const;

/** A card's gallery folder in each library. Empty for an id that can't be a folder name. */
function cardGalleryDirs(id: string) {
  return isUnsafePathSegment(id) ? [] : GALLERY_IMAGE_FOLDERS.map(({ root }) => resolveInside(root, id));
}

/**
 * The gallery folder new pictures of a card go to: the one of the library it is filed in now, whichever route
 * the upload came through. `folder` is the stored path prefix (`personas/<id>`).
 */
export async function ensureCardGalleryDir(id: string, library: string | null | undefined) {
  // Stored ids are not always app-made: a profile import or Mari can store any id.
  if (isUnsafePathSegment(id)) throw new Error("Invalid card id");
  const { root, folder } = GALLERY_IMAGE_FOLDERS[library === "persona" ? 1 : 0];
  const dir = resolveInside(root, id);
  await mkdir(dir, { recursive: true });
  return { dir, folder: `${folder}/${id}` };
}

/**
 * The uploaded videos of one library, `root` being its video folder (services/storage/card-library-folders.ts): a store
 * at that folder, so a card's id names a folder in it only.
 */
function galleryVideoStore(root: string) {
  return openMediaStore("gallery", root);
}

/** A card's video folder in its library's video store. Throws for an id that can't be a folder name. */
function galleryVideoFolder(entityId: string) {
  if (isUnsafePathSegment(entityId)) {
    throw new Error("Invalid gallery video id");
  }
  return entityId;
}

export async function readGalleryVideoManifest(root: string, entityId: string): Promise<GalleryVideoManifest> {
  try {
    const bytes = await galleryVideoStore(root).read(`${galleryVideoFolder(entityId)}/manifest.json`);
    if (!bytes) return { version: 1, videos: [] };
    // ignoreBOM keeps a leading byte-order mark in the text, as Node's UTF-8 reading did.
    const parsed = JSON.parse(
      new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes),
    ) as Partial<GalleryVideoManifest>;
    return {
      version: 1,
      videos: Array.isArray(parsed.videos)
        ? parsed.videos.filter((entry): entry is GalleryVideoEntry => {
            return (
              !!entry &&
              typeof entry === "object" &&
              typeof entry.id === "string" &&
              typeof entry.filename === "string" &&
              !isUnsafePathSegment(entry.id) &&
              !isUnsafePathSegment(entry.filename)
            );
          })
        : [],
    };
  } catch {
    return { version: 1, videos: [] };
  }
}

async function writeGalleryVideoManifest(root: string, entityId: string, manifest: GalleryVideoManifest) {
  await galleryVideoStore(root).write(
    `${galleryVideoFolder(entityId)}/manifest.json`,
    JSON.stringify(manifest, null, 2),
  );
}

export async function removeGalleryVideoClip(root: string, entityId: string, clipId: string) {
  const videoId = clipId.slice("uploaded:".length);
  if (!videoId || isUnsafePathSegment(videoId)) return false;
  const manifest = await readGalleryVideoManifest(root, entityId);
  const entry = manifest.videos.find((video) => video.id === videoId);
  if (!entry) return false;
  // A missing file is no error: the manifest entry still goes.
  galleryVideoStore(root).removeSync(`${galleryVideoFolder(entityId)}/${entry.filename}`);
  await writeGalleryVideoManifest(root, entityId, {
    version: 1,
    videos: manifest.videos.filter((video) => video.id !== videoId),
  });
  return true;
}

/** One uploaded gallery video of the card in `videoRoot`, validated; null when there is none. */
export async function openGalleryVideoFile(videoRoot: string, id: string, filename: string) {
  const videos = galleryVideoStore(videoRoot);
  const path = `${galleryVideoFolder(id)}/${filename}`;
  if (!videos.existsSync(path)) return null;
  return validateVideoAssetFile(videos.pathOf(path), filename);
}

/** Save one uploaded gallery video and its manifest entry in `videoRoot`. Call under `withCardLock(id)`. */
export async function writeUploadedGalleryVideo(
  videoRoot: string,
  id: string,
  data: UploadedFilePart,
): Promise<GalleryVideoEntry | "too-large"> {
  const ext = extname(data.filename).toLowerCase();
  const videoId = newId();
  const filename = `${videoId}${ext}`;
  const videos = galleryVideoStore(videoRoot);
  const path = `${id}/${filename}`;
  try {
    galleryVideoFolder(id);
    // Streamed to a temporary name as it arrives, then renamed into place.
    await videos.write(path, data.file);
  } catch (error) {
    data.file.resume();
    throw error;
  }
  if (isMultipartFileTruncated(data)) {
    try {
      videos.removeSync(path);
    } catch {
      // Best effort, as before: the upload is refused either way.
    }
    return "too-large";
  }

  const fields = data.fields as Record<string, unknown>;
  const timestamp = new Date().toISOString();
  const manifest = await readGalleryVideoManifest(videoRoot, id);
  const entry: GalleryVideoEntry = {
    id: videoId,
    filename,
    label: readMultipartStringField(fields, "label") || labelFromUploadedClipFilename(data.filename),
    prompt: readMultipartStringField(fields, "prompt") || "",
    provider: readMultipartStringField(fields, "provider") || "upload",
    model: readMultipartStringField(fields, "model") || "",
    aspectRatio: readMultipartStringField(fields, "aspectRatio") || "video",
    durationSeconds: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await writeGalleryVideoManifest(videoRoot, id, {
    version: 1,
    videos: [entry, ...manifest.videos],
  });
  return entry;
}

export function isUnsafePathSegment(value: string) {
  return value === "." || value === ".." || value.includes("..") || value.includes("/") || value.includes("\\");
}

export function readMultipartStringField(fields: unknown, key: string): string {
  if (!fields || typeof fields !== "object") return "";
  const value = (fields as Record<string, unknown>)[key];
  const field = Array.isArray(value) ? value[0] : value;
  if (!field || typeof field !== "object") return "";
  const raw = (field as { value?: unknown }).value;
  return typeof raw === "string" ? raw.trim() : "";
}

export function labelFromUploadedClipFilename(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? "";
  return base
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Read an image file as a data URL, or null if the file is missing, outside
// the expected dir, or not a recognized image type. Used by native exports to
// embed binary data (avatars, sprites, gallery shots) directly into the JSON
// envelope so personas/characters round-trip with every image intact; the
// export writes the bytes as base64 a slice at a time (#8917).
export async function readImageAsDataUrl(rootDir: string, filename: string): Promise<DataUrl | null> {
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) return null;
  let filepath: string;
  try {
    filepath = resolveInside(rootDir, filename);
  } catch {
    return null;
  }
  if (!existsSync(filepath)) return null;
  try {
    const buf = await readFile(filepath);
    const info = isAllowedImageBuffer(buf, extname(filename));
    if (!info) return null;
    return new DataUrl(info.mimeType, buf);
  } catch {
    return null;
  }
}

// Pull the avatar off disk for the persona/character row's avatarPath
// (format: /api/avatars/file/<filename>). Returns null if missing/invalid.
export async function readAvatarDataUrl(avatarPath: string | null | undefined): Promise<DataUrl | null> {
  if (!avatarPath || typeof avatarPath !== "string") return null;
  const filename = avatarPath.split("?")[0]!.split("/").pop();
  if (!filename) return null;
  return readImageAsDataUrl(dataPath(DATA_DIR, "avatars"), filename);
}

/** The byte check card-import pictures pass. A file that is not the image its name claims is
 *  deleted, so a gallery upload never keeps one. */
async function isValidUploadedGalleryImage(filePath: string, filename: string): Promise<boolean> {
  const galleryRoot = resolve(DATA_DIR, DATA_FOLDERS.gallery);
  const storedPath = resolve(filePath);
  if (!storedPath.startsWith(galleryRoot + sep)) return false;
  const image = await validateImageAssetFile(storedPath, filename);
  if (image) {
    await image.handle.close().catch(() => undefined);
    return true;
  }
  await unlink(storedPath).catch(() => undefined);
  return false;
}

/**
 * Write a gallery upload named `filename` into `dir` and check its bytes. Null when it is not a valid image (the file
 * is gone by then); otherwise `discard` removes the file again when its row can't be saved.
 */
export async function writeGalleryUploadFile(dir: string, filename: string, data: UploadedFilePart) {
  const filePath = join(dir, filename);

  await pipeline(data.file, createWriteStream(filePath));
  if (!(await isValidUploadedGalleryImage(filePath, filename))) return null;
  return { discard: () => unlink(filePath).catch(() => undefined) };
}

/** Save a picture downloaded for a greeting as a new file `file` in `dir`; `discard` removes it again. */
export async function writeGalleryPictureFile(dir: string, file: string, bytes: Uint8Array) {
  await writeFile(join(dir, file), bytes, { flag: "wx" });
}

export async function discardGalleryPictureFile(dir: string, file: string) {
  await unlink(join(dir, file)).catch(() => undefined);
}

/**
 * The stored picture of a gallery row, checked. `w` asks for the shared downscaled WebP preview (the gallery grid's
 * tiles, #10400); any miss (another width, an animation, no sharp) gives the original. Null when there is no row, or
 * its file is missing or not a valid image.
 */
export async function openGalleryPictureFile(
  image: { filePath: string } | null | undefined,
  w: string | undefined,
): Promise<ValidatedImageFile | null> {
  const storedFile = image ? resolveStoredGalleryFile(image.filePath) : null;
  if (!storedFile || !existsSync(storedFile.absolutePath)) return null;

  const validatedImage = await validateImageAssetFile(storedFile.absolutePath, storedFile.filename);
  if (!validatedImage) return null;

  const width = parseThumbnailWidth(w);
  const thumbPath = width
    ? await resolveThumbPath(openMediaStore("gallery"), storedFile.path, width, validatedImage)
    : null;
  const preview = thumbPath ? await validateImageAssetFile(thumbPath, basename(thumbPath)) : null;
  if (preview) await validatedImage.handle.close().catch(() => undefined);
  return preview ?? validatedImage;
}

/**
 * Clean up keeps the first picture each gallery image had, beside the gallery in a hidden folder, so
 * "Undo clean up" can bring it back however many times Clean up ran. One record per image id.
 */
const CLEAN_UP_ORIGINALS_FOLDER = ".clean-up-originals";
type CleanUpOriginal = { filename: string; width: number | null; height: number | null };

function cleanUpOriginalsDir(galleryDir: string) {
  return resolveInside(galleryDir, CLEAN_UP_ORIGINALS_FOLDER);
}

async function readCleanUpOriginal(galleryDir: string, imageId: string): Promise<CleanUpOriginal | null> {
  if (isUnsafePathSegment(imageId)) return null;
  const dir = cleanUpOriginalsDir(galleryDir);
  try {
    const record = JSON.parse(
      await readFile(resolveInside(dir, `${imageId}.json`), "utf8"),
    ) as Partial<CleanUpOriginal>;
    if (typeof record.filename !== "string" || isUnsafePathSegment(record.filename)) return null;
    if (!existsSync(resolveInside(dir, record.filename))) return null;
    return {
      filename: record.filename,
      width: typeof record.width === "number" ? record.width : null,
      height: typeof record.height === "number" ? record.height : null,
    };
  } catch {
    return null;
  }
}

/** The kept "Undo clean up" pictures of a card, from its gallery folders in both libraries. */
export async function listCardCleanUpOriginalIds(id: string): Promise<Set<string>> {
  const kept = new Set<string>();
  for (const dir of cardGalleryDirs(id)) for (const imageId of await listCleanUpOriginalIds(dir)) kept.add(imageId);
  return kept;
}

/** The gallery folder that keeps this image's "Undo clean up" picture, in either library; null when none does. */
export async function cleanUpOriginalHome(id: string, imageId: string) {
  for (const [index, dir] of cardGalleryDirs(id).entries()) {
    if (await readCleanUpOriginal(dir, imageId))
      return { dir, folder: `${GALLERY_IMAGE_FOLDERS[index]!.folder}/${id}` };
  }
  return null;
}

/** Drop an image's kept "Undo clean up" picture in both libraries' folders. */
export async function removeCardCleanUpOriginal(id: string, imageId: string) {
  for (const dir of cardGalleryDirs(id)) await removeCleanUpOriginal(dir, imageId).catch(() => undefined);
}

/**
 * After a card delete: its gallery folders in both libraries (it may have been moved), each unless a picture in it is
 * still used elsewhere, and its uploaded-video folders. Every picture in the folder counts, not only the card's own
 * rows: another card or a chat can still point at a file here after this card dropped its row for it.
 */
export async function removeCardGalleryFolders(db: DB, id: string) {
  if (isUnsafePathSegment(id)) return;
  for (const { root, folder } of GALLERY_IMAGE_FOLDERS) {
    const galleryDir = resolveInside(root, id);
    let files: string[];
    try {
      files = (await readdir(galleryDir, { withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name);
    } catch {
      continue;
    }
    // Older rows may hold Windows separators, and the character and global tables match the path exactly.
    const used = await Promise.all(
      files.map(async (file) => {
        const path = `${folder}/${id}/${file}`;
        return (
          (await galleryFileHasReferences(db, path)) || (await galleryFileHasReferences(db, path.replace(/\//g, "\\")))
        );
      }),
    );
    if (!used.some(Boolean)) rmSync(galleryDir, { recursive: true, force: true });
  }
  for (const videoRoot of Object.values(GALLERY_VIDEO_ROOTS)) await galleryVideoStore(videoRoot).remove(id);
}

async function listCleanUpOriginalIds(galleryDir: string): Promise<Set<string>> {
  try {
    const entries = await readdir(cleanUpOriginalsDir(galleryDir));
    const ids = entries.filter((entry) => entry.endsWith(".json")).map((entry) => entry.slice(0, -".json".length));
    // Same check the restore uses, so the list only offers what can really be put back.
    const usable = await Promise.all(ids.map(async (id) => ((await readCleanUpOriginal(galleryDir, id)) ? id : null)));
    return new Set(usable.filter((id): id is string => id !== null));
  } catch {
    return new Set();
  }
}

/** Keep a copy of the image's current picture as its original, unless one is kept already. */
async function keepCleanUpOriginal(
  galleryDir: string,
  image: { id: string; filePath: string; width?: number | null; height?: number | null },
) {
  if (isUnsafePathSegment(image.id) || (await readCleanUpOriginal(galleryDir, image.id))) return;
  const stored = resolveStoredGalleryFile(image.filePath);
  if (!stored || !existsSync(stored.absolutePath)) return;
  const dir = cleanUpOriginalsDir(galleryDir);
  await mkdir(dir, { recursive: true });
  const filename = `${image.id}${extname(stored.filename).toLowerCase()}`;
  await copyFile(stored.absolutePath, resolveInside(dir, filename));
  const record: CleanUpOriginal = { filename, width: image.width ?? null, height: image.height ?? null };
  await writeFile(resolveInside(dir, `${image.id}.json`), JSON.stringify(record));
}

async function removeCleanUpOriginal(galleryDir: string, imageId: string) {
  if (isUnsafePathSegment(imageId)) return;
  const dir = cleanUpOriginalsDir(galleryDir);
  const original = await readCleanUpOriginal(galleryDir, imageId);
  // The record goes first: a stop in between leaves a stray picture, never a record without one.
  await unlink(resolveInside(dir, `${imageId}.json`)).catch(() => undefined);
  if (original) await unlink(resolveInside(dir, original.filename)).catch(() => undefined);
}

/**
 * "Undo clean up": put the kept original back as the image's picture. The row keeps its id, tag and
 * place; the cleaned picture goes once nothing else points at it.
 */
export async function restoreCleanUpOriginal(input: {
  db: DB;
  dir: string;
  folder: string;
  /** The gallery folder that keeps the original (the card may have moved since it was kept). */
  originalDir: string;
  urlBase: string;
  image: { id: string; filePath: string };
  save: (patch: { filePath: string; width: number | null; height: number | null }) => Promise<unknown>;
}): Promise<CardRefusal | Record<string, unknown>> {
  const original = await readCleanUpOriginal(input.originalDir, input.image.id);
  if (!original) return refuse(404, "No earlier picture is kept for this image");
  const originalsDir = cleanUpOriginalsDir(input.originalDir);
  const filename = `${newId()}${extname(original.filename).toLowerCase()}`;
  const filePath = join(input.dir, filename);
  await copyFile(resolveInside(originalsDir, original.filename), filePath);
  if (!(await isValidUploadedGalleryImage(filePath, filename))) {
    return refuse(400, "The kept picture is not a valid image");
  }
  const updated = await input.save({
    filePath: `${input.folder}/${filename}`,
    width: original.width,
    height: original.height,
  });
  await unlinkGalleryFileIfUnreferenced({ db: input.db, filePath: input.image.filePath });
  await removeCleanUpOriginal(input.originalDir, input.image.id);
  return { ...(updated as object), url: `${input.urlBase}/gallery/file/${encodeURIComponent(filename)}` };
}

/**
 * Swap a gallery image's picture for a new upload (the gallery's "Clean up" for stickers and emoji): the new
 * file is checked like any upload, the row keeps its id, tag and place, the first picture it ever had is kept
 * for "Undo clean up", and the old file goes once nothing else points at it.
 */
export async function replaceGalleryImageFile(input: {
  /** Reads the upload from the request; undefined when none was sent. */
  readUpload: () => Promise<UploadedFilePart | undefined>;
  db: DB;
  dir: string;
  /** Where the file is stored under the gallery folder, and the route its picture is served from. */
  folder: string;
  /** The gallery folder that keeps (or will keep) the first picture for "Undo clean up". */
  originalDir: string;
  urlBase: string;
  image: { id: string; filePath: string; width?: number | null; height?: number | null };
  save: (patch: { filePath: string; width: number | null; height: number | null }) => Promise<unknown>;
}): Promise<CardRefusal | Record<string, unknown>> {
  const data = await input.readUpload();
  if (!data) return refuse(400, "No file uploaded");
  const ext = extname(data.filename).toLowerCase();
  if (!ALLOWED_GALLERY_EXTS.has(ext)) return refuse(400, `Unsupported file type: ${ext}`);
  const filename = `${newId()}${ext}`;
  const filePath = join(input.dir, filename);
  await pipeline(data.file, createWriteStream(filePath));
  if (!(await isValidUploadedGalleryImage(filePath, filename))) {
    return refuse(400, "Unsupported or invalid image");
  }
  await keepCleanUpOriginal(input.originalDir, input.image);
  const fields = data.fields as Record<string, { value?: string } | undefined>;
  const width = fields?.width?.value ? parseInt(fields.width.value, 10) : NaN;
  const height = fields?.height?.value ? parseInt(fields.height.value, 10) : NaN;
  const updated = await input.save({
    filePath: `${input.folder}/${filename}`,
    width: Number.isFinite(width) ? width : null,
    height: Number.isFinite(height) ? height : null,
  });
  await unlinkGalleryFileIfUnreferenced({ db: input.db, filePath: input.image.filePath });
  return { ...(updated as object), url: `${input.urlBase}/gallery/file/${encodeURIComponent(filename)}` };
}

export async function copyGalleryImageToAvatar(
  entityKind: "character" | "persona",
  entityId: string,
  galleryFilePath: string,
  sourceImageId: string,
): Promise<string> {
  const gallery = openMediaStore("gallery");
  const imageBuffer = await gallery.read(galleryFilePath);
  if (!imageBuffer) throw new Error("Gallery image not found");
  const imageInfo = isAllowedImageBuffer(imageBuffer, extname(gallery.pathOf(galleryFilePath)));
  if (!imageInfo) throw new Error("Unsupported or invalid gallery image");

  const filename = `${entityKind}-${entityId}.gallery64.${Buffer.from(sourceImageId).toString("base64url")}.${newId()}.${imageInfo.ext}`;
  // Atomic: a write that fails leaves nothing at the name to clean up.
  await openMediaStore("avatars").write(filename, imageBuffer);
  return `/api/avatars/file/${filename}`;
}

/** The card's avatar as PNG bytes for a PNG card: as stored when it is a PNG, converted otherwise, else a blank PNG. */
export async function readAvatarAsPng(avatarPath: string | null | undefined): Promise<Buffer> {
  let pngBuffer: Buffer;
  if (avatarPath) {
    const filename = avatarPath.split("?")[0]!.split("/").pop()!;
    const avatarFile = dataPath(DATA_DIR, "avatars", filename);
    if (existsSync(avatarFile)) {
      try {
        const avatarBuffer = await readFile(avatarFile);
        const imageInfo = isAllowedImageBuffer(avatarBuffer, extname(filename));
        if (imageInfo?.mimeType === "image/png") {
          pngBuffer = avatarBuffer;
        } else if (imageInfo) {
          const sharp = (await import("sharp")).default;
          pngBuffer = await sharp(avatarBuffer).png().toBuffer();
        } else {
          pngBuffer = createMinimalPng();
        }
      } catch (err) {
        logger.warn(err, "Failed to prepare avatar PNG for character card export");
        pngBuffer = createMinimalPng();
      }
    } else {
      pngBuffer = createMinimalPng();
    }
  } else {
    pngBuffer = createMinimalPng();
  }
  return pngBuffer;
}

// Read every sprite file in data/sprites/<id>/ for a PNG card as
// { filename, data }, or null past the portable card limits. Native exports
// stream sprites instead (spriteExportEntries).
export async function readSpritesForId(
  id: string,
  enforcePortableLimits: true,
): Promise<Array<{ filename: string; data: string }> | null>;
export async function readSpritesForId(
  id: string,
  enforcePortableLimits = false,
): Promise<Array<{ filename: string; data: string }> | null> {
  const dir = spriteDirectory(id);
  if (!existsSync(dir)) return [];
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }
  const sprites: Array<{ filename: string; data: string }> = [];
  const byteLengths: number[] = [];
  let totalBytes = 0;
  for (const entry of entries) {
    if (enforcePortableLimits) {
      try {
        const fileSize = (await stat(resolveInside(dir, entry))).size;
        if (fileSize > MAX_FILE_SIZES.SPRITE || totalBytes + fileSize > MAX_FILE_SIZES.CHARACTER_CARD) {
          return null;
        }
      } catch {
        continue;
      }
    }
    const dataUrl = (await readImageAsDataUrl(dir, entry))?.toString();
    if (dataUrl) {
      if (enforcePortableLimits) {
        if (sprites.length >= MAX_EMBEDDED_SPRITE_COUNT) return null;
        const byteLength = base64ByteLength(dataUrl.slice(dataUrl.indexOf(",") + 1));
        if (!embeddedSpriteSizesAreWithinLimits([...byteLengths, byteLength])) return null;
        byteLengths.push(byteLength);
        totalBytes += byteLength;
      }
      sprites.push({ filename: entry, data: dataUrl });
    }
  }
  return sprites;
}

// Read each sprite in data/sprites/<id>/ as it is written; import restores the
// same expression set under a new id.
export async function* spriteExportEntries(id: string): AsyncGenerator<{ filename: string; data: DataUrl }> {
  if (!id) return;
  const dir = spriteDirectory(id);
  if (!existsSync(dir)) return;
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const data = await readImageAsDataUrl(dir, entry);
    if (data) yield { filename: entry, data };
  }
}

const SPRITE_EXPORT_FILE_RE = /\.(png|jpe?g|webp|gif|avif|apng)$/i;

/** What a card's sprites would add to a Compatible PNG: the export window shows it next to "Include sprites". */
export async function cardSpriteExportSize(spriteDir: string): Promise<{ count: number; bytes: number }> {
  let count = 0;
  let bytes = 0;
  if (existsSync(spriteDir)) {
    for (const entry of await readdir(spriteDir).catch(() => [] as string[])) {
      if (!SPRITE_EXPORT_FILE_RE.test(entry)) continue;
      try {
        bytes += (await stat(resolveInside(spriteDir, entry))).size;
        count += 1;
      } catch {
        // A file that vanished or cannot be read is left out, as the export leaves it out.
      }
    }
  }
  // Base64 inside the PNG text chunk is about a third larger than the files.
  return { count, bytes: Math.ceil((bytes * 4) / 3) };
}

/**
 * The copy of a card gets its own copy of the sprites and their folders (Nov 30 panel p3-09). Both folders come from
 * spriteDirectory (a linked sprite folder is refused), and links inside the folder are not copied, so a duplicate
 * can't carry a link to a file outside the sprites.
 */
export async function copyCardSprites(sourceDir: string, targetDir: string): Promise<void> {
  if (!existsSync(sourceDir)) return;
  await cp(sourceDir, targetDir, {
    recursive: true,
    errorOnExist: false,
    filter: async (source) => !(await lstat(source)).isSymbolicLink(),
  });
}
