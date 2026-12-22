// Saved sprite files
// Uploading, exporting, renaming, deleting and background-cleaning a character's saved sprites (with the cleanup's
// backups), and reading a picture a request gives as a data URL, base64 or a local avatar or sprite URL.
import { base64ToBytes, bytesToBase64, type SpriteCatalog } from "@marinara-engine/shared";
import { MemoryZip } from "../../lib/zip-writer.js";
import { basename, dirname, extname, fileURLToPath, resolve } from "../../platform/host-path.js";
import { logger } from "../../lib/logger.js";
import { openMediaStore, type MediaStore } from "../../platform/media-store.js";
import { readFileBytes } from "../../platform/files.js";
import { validateImageAssetBuffer } from "../../utils/media-file-security.js";
import {
  removeSpriteBackgroundPng,
  type SpriteCleanupEngine,
  type UsedSpriteCleanupEngine,
} from "../image/sprite-background.service.js";
import {
  listSpriteCatalog,
  readSpriteCatalog,
  spriteDirectory,
  writeSpriteCatalog,
  withSpriteCatalogLock,
} from "./sprite-catalog.js";
import { normalizeSpriteExpression } from "./sprite-prompts.js";

const spriteStore = openMediaStore("sprites");
const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
// The client's bundled sprites (/sprites/...), read through stores at their folders.
const clientPublicSprites = openMediaStore("sprites", resolve(MODULE_DIR, "../../../../client/public/sprites"));
const clientDistSprites = openMediaStore("sprites", resolve(MODULE_DIR, "../../../../client/dist/sprites"));
/** The client's bundled sprites (Professor Mari's among them), the source folder before the built copy. */
export const bundledSpriteStores: readonly MediaStore[] = [clientPublicSprites, clientDistSprites];
const SPRITE_FILE_RE = /\.(png|jpg|jpeg|gif|webp|avif|svg)$/i;
const CLEANUP_INPUT_FILE_RE = /\.(png|jpg|jpeg|webp|avif)$/i;
const SPRITE_EXPORT_NAME_RE = /[^a-z0-9._ -]+/gi;

interface SpriteCleanupBackupEntry {
  expression: string;
  originalFilename: string;
  cleanedFilename: string;
  backupFilename: string;
}

interface SpriteCleanupBackupManifest {
  id: string;
  createdAt: string;
  entries: SpriteCleanupBackupEntry[];
}

/** A refusal the sprite routes answer with `statusCode` and `{ error: message }`. */
export class SpriteRequestError extends Error {
  readonly statusCode: 400 | 404 | 409 | 500;
  constructor(statusCode: 400 | 404 | 409 | 500, message: string) {
    super(message);
    this.name = "SpriteRequestError";
    this.statusCode = statusCode;
  }
}

function sanitizeSpriteExportName(raw: unknown, fallback: string): string {
  const value = typeof raw === "string" ? raw.trim() : "";
  const normalized = value.replace(/[\\/]/g, "_").replace(SPRITE_EXPORT_NAME_RE, "_").replace(/\s+/g, " ").trim();
  let start = 0;
  let end = normalized.length;
  const isUnsafeEdge = (character: string | undefined) =>
    character === "." || character === "_" || character === "-" || character?.trim() === "";
  while (start < end && isUnsafeEdge(normalized[start])) start++;
  while (end > start && isUnsafeEdge(normalized[end - 1])) end--;
  const sanitized = normalized.slice(start, end);
  return sanitized || fallback;
}

export function normalizeSpriteCleanupEngine(raw: unknown): SpriteCleanupEngine {
  if (typeof raw !== "string") return "auto";
  const value = raw.trim().toLowerCase();
  if (value === "backgroundremover" || value === "background-remover" || value === "ai") return "backgroundremover";
  if (value === "builtin" || value === "built-in" || value === "matte" || value === "white") return "builtin";
  return "auto";
}

/** Bytes a store read, as the Buffer the image helpers and the zip take (no copy). */
function asBuffer(bytes: Uint8Array): Buffer {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function isSafeBackupId(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9-]+$/i.test(value) && !value.includes("..");
}

export async function listSpriteInfos(characterId: string) {
  return (await listSpriteCatalog(characterId)).sprites;
}

export function looksLikeBase64(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length < 32) return false;
  // A negative test walks the string; `^[A-Za-z0-9+/=\r\n]+$` recurses once per character in V8's regexp interpreter.
  return !/[^A-Za-z0-9+/=\r\n]/.test(trimmed);
}

export function extractBase64ImageData(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("data:")) {
    const comma = trimmed.indexOf(",");
    if (comma < 0) return "";
    return trimmed.slice(comma + 1);
  }

  return trimmed;
}

export function normalizeLocalImagePath(input: string): string {
  const value = input.trim();
  if (!value) return "";
  if (value.startsWith("/")) return value.split("?")[0] ?? value;
  try {
    const url = new URL(value);
    return url.pathname;
  } catch {
    return value.split("?")[0] ?? value;
  }
}

// Files are read asynchronously: on a phone a synchronous read is refused for a file nothing made readable
// (platform-web/device-files.ts), and these readers would take that refusal for a picture that is not there.
async function readSafeNestedFile(store: MediaStore, pathSegments: string[]): Promise<string | undefined> {
  if (pathSegments.length === 0) return undefined;
  const decoded = pathSegments.map((segment) => decodeURIComponent(segment));
  if (
    decoded.some((segment) => !segment || segment.includes("..") || segment.includes("/") || segment.includes("\\"))
  ) {
    return undefined;
  }
  // The store refuses a path that leads out of its folder, and the folder itself is no file to read.
  const path = decoded.join("/");
  try {
    if (!store.existsSync(path)) return undefined;
    return bytesToBase64(await readFileBytes(store.pathOf(path)));
  } catch {
    return undefined;
  }
}

/** Accepts data URL, raw base64, or local avatar/sprite URL and returns base64 if resolvable. */
export async function resolveReferenceImageBase64(input?: string): Promise<string | undefined> {
  if (!input?.trim()) return undefined;
  const value = input.trim();

  if (value.startsWith("data:")) {
    const comma = value.indexOf(",");
    if (comma < 0) return undefined;
    const b64 = value.slice(comma + 1);
    return looksLikeBase64(b64) ? b64 : undefined;
  }

  const path = normalizeLocalImagePath(value);
  if (path.startsWith("/api/avatars/file/")) {
    const filenameRaw = path.split("/").pop();
    if (!filenameRaw) return undefined;
    const filename = decodeURIComponent(filenameRaw);
    if (filename.includes("..") || filename.includes("/") || filename.includes("\\")) return undefined;
    try {
      const avatars = openMediaStore("avatars");
      if (!avatars.existsSync(filename)) return undefined;
      return bytesToBase64(await readFileBytes(avatars.pathOf(filename)));
    } catch {
      return undefined;
    }
  }

  if (path.startsWith("/api/avatars/npc/")) {
    const parts = path.split("/").filter(Boolean);
    const chatId = parts[3] ? decodeURIComponent(parts[3]) : "";
    const filename = parts[4] ? decodeURIComponent(parts[4]) : "";
    if (!chatId || !filename) return undefined;
    if (
      chatId.includes("..") ||
      chatId.includes("/") ||
      chatId.includes("\\") ||
      filename.includes("..") ||
      filename.includes("/") ||
      filename.includes("\\")
    ) {
      return undefined;
    }
    try {
      const npcAvatars = openMediaStore("npcAvatars");
      const path = `${chatId}/${filename}`;
      if (!npcAvatars.existsSync(path)) return undefined;
      return bytesToBase64(await readFileBytes(npcAvatars.pathOf(path)));
    } catch {
      return undefined;
    }
  }

  if (path.startsWith("/sprites/")) {
    const segments = path.split("/").filter(Boolean).slice(1);
    return (
      (await readSafeNestedFile(clientPublicSprites, segments)) ??
      (await readSafeNestedFile(clientDistSprites, segments))
    );
  }

  if (path.startsWith("/api/sprites/")) {
    const parts = path.split("/").filter(Boolean);
    const characterId = parts[2] ? decodeURIComponent(parts[2]) : "";
    const filename = parts[4] ? decodeURIComponent(parts[4]) : "";
    if (!characterId || !filename) return undefined;
    return await readSafeNestedFile(spriteStore, [characterId, filename]);
  }

  if (looksLikeBase64(value)) return value;
  return undefined;
}

/** One zip of a character's sprites (every one, or the `expressions` asked for) inside a folder, each in its sprite
 *  folder, with the catalog for those sprites. */
export async function exportSprites(
  characterId: string,
  body: { expressions?: unknown; folderName?: unknown },
): Promise<{ folderName: string; archive: Buffer }> {
  if (characterId.includes("..") || characterId.includes("/") || characterId.includes("\\")) {
    throw new SpriteRequestError(400, "Invalid character ID");
  }

  if (!spriteStore.existsSync(characterId)) {
    throw new SpriteRequestError(404, "No sprites found");
  }

  const requestedExpressions =
    Array.isArray(body.expressions) && body.expressions.length > 0
      ? new Set(body.expressions.map((expr) => normalizeSpriteExpression(String(expr))).filter(Boolean))
      : null;
  const files = spriteStore.listSync(characterId).filter((filename) => SPRITE_FILE_RE.test(filename));
  const targets = files.filter((filename) => {
    const expression = filename.slice(0, -extname(filename).length);
    return !requestedExpressions || requestedExpressions.has(normalizeSpriteExpression(expression));
  });

  if (targets.length === 0) {
    throw new SpriteRequestError(404, "No matching sprites found");
  }

  const folderName = sanitizeSpriteExportName(body.folderName, `sprites-${characterId}`);
  const zip = new MemoryZip();
  // One read of the catalog for the sprites and their folders, so a folder changed while the pictures are read can't
  // leave the exported catalog naming a folder it doesn't hold.
  const catalog = await listSpriteCatalog(characterId);
  // listSpriteCatalog answers a refused sprite folder (a link) with no sprites; the export refuses it instead.
  spriteDirectory(characterId);
  const metadata: SpriteCatalog = { version: 1, folders: catalog.folders, sprites: {} };
  const selected = catalog.sprites.filter((sprite) => targets.includes(sprite.filename));
  for (const sprite of selected) {
    const folder = sprite.folderName ? sanitizeSpriteExportName(sprite.folderName, sprite.folderId!) : "Unfiled";
    zip.addFile(
      `${folderName}/${folder}/${sprite.filename}`,
      asBuffer(await readFileBytes(spriteStore.pathOf(`${characterId}/${sprite.filename}`))),
    );
  }
  metadata.sprites = Object.fromEntries(
    selected.map((sprite) => [sprite.expression, { label: sprite.label, folderId: sprite.folderId }]),
  );
  if (selected.length !== catalog.sprites.length) {
    metadata.folders = metadata.folders.filter((folder) => selected.some((sprite) => sprite.folderId === folder.id));
  }
  zip.addFile(`${folderName}/catalog.json`, Buffer.from(JSON.stringify(metadata, null, 2)));

  return { folderName, archive: zip.toBuffer() };
}

/** Saves an uploaded sprite (base64 or a data URL) under its expression label and returns it. With `folderId` in the
 *  body it goes to that folder, and a label already there is replaced only with `replaceExisting`. */
export async function saveSpriteUpload(
  characterId: string,
  body: {
    expression?: string;
    image?: string;
    folderId?: string | null;
    replaceExisting?: boolean;
  },
) {
  return withSpriteCatalogLock(characterId, async () => {
    if (!body || typeof body.expression !== "string" || !body.expression.trim()) {
      throw new SpriteRequestError(400, "Expression label is required");
    }
    if (typeof body.image !== "string" || !body.image) {
      throw new SpriteRequestError(400, "No image data provided");
    }

    let expression = normalizeSpriteExpression(body.expression);
    if (!expression) {
      throw new SpriteRequestError(400, "Expression label must include at least one letter or number");
    }
    if (expression.length > 160) throw new SpriteRequestError(400, "Expression label must be at most 160 characters");

    // Parse base64
    let base64 = body.image;
    let ext = "png";
    if (base64.startsWith("data:")) {
      const match = base64.match(/^data:image\/([\w+]+);base64,/);
      if (match?.[1]) {
        ext = match[1].replace("+xml", "").toLowerCase();
        base64 = base64.slice(base64.indexOf(",") + 1);
      }
    }

    const image = base64ToBytes(base64);
    if (!SPRITE_FILE_RE.test(`.${ext}`) || !validateImageAssetBuffer(image, `sprite.${ext}`, { allowSvg: true }))
      throw new SpriteRequestError(400, "Unsupported sprite image");

    const catalog = await readSpriteCatalog(characterId);
    const current = await listSpriteInfos(characterId);
    const label = expression;
    if (Object.hasOwn(body, "folderId")) {
      if (body.folderId !== null && !catalog.folders.some((folder) => folder.id === body.folderId))
        throw new SpriteRequestError(400, "Invalid destination folder");
      const destination = catalog.folders.find((folder) => folder.id === body.folderId);
      if (destination && destination.category !== (label.startsWith("full_") ? "full-body" : "expressions"))
        throw new SpriteRequestError(400, "Sprite and destination folder must have the same type");
      const matches = current.filter(
        (sprite) => sprite.label.toLowerCase() === label.toLowerCase() && sprite.folderId === body.folderId,
      );
      if (matches.length > 0) {
        if (body.replaceExisting !== true)
          throw new SpriteRequestError(409, "An expression with that name already exists in this folder");
        if (matches.length > 1)
          throw new SpriteRequestError(
            409,
            "More than one sprite has that name in this folder. Replace a specific sprite instead.",
          );
        expression = matches[0]!.expression;
      } else if (current.some((sprite) => sprite.expression.toLowerCase() === expression.toLowerCase()))
        expression = `${expression}_sprite_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
    }
    const previous = current.find((sprite) => sprite.expression.toLowerCase() === expression.toLowerCase());
    if (previous) expression = previous.expression;
    const filename = basename(
      previous && extname(previous.filename).toLowerCase() === `.${ext}` ? previous.filename : `${expression}.${ext}`,
    );
    const filepath = `${characterId}/${filename}`;
    if (spriteStore.lstatSync(filepath)?.kind === "link")
      throw new SpriteRequestError(400, "Linked sprite file refused");
    await spriteStore.write(filepath, image);
    if (previous && previous.filename !== filename)
      spriteStore.removeSync(`${characterId}/${basename(previous.filename)}`);
    catalog.sprites[expression] = {
      label: previous?.label ?? label,
      folderId: previous ? previous.folderId : (body.folderId ?? null),
    };
    await writeSpriteCatalog(characterId, catalog);
    return (await listSpriteInfos(characterId)).find((sprite) => sprite.expression === expression);
  });
}

/** Cleans the background of saved sprites (every one, or the `expressions` asked for) and saves each as a PNG, keeping
 *  the originals in a backup that restoreSpriteCleanup puts back. */
export async function cleanupSavedSprites(
  characterId: string,
  body: { expressions?: string[]; cleanupStrength?: number; engine?: SpriteCleanupEngine },
) {
  if (characterId.includes("..") || characterId.includes("/") || characterId.includes("\\")) {
    throw new SpriteRequestError(400, "Invalid character ID");
  }

  if (!spriteStore.existsSync(characterId)) {
    throw new SpriteRequestError(404, "No sprites found");
  }

  const requestedExpressions =
    Array.isArray(body.expressions) && body.expressions.length > 0
      ? new Set(body.expressions.map((expr) => normalizeSpriteExpression(String(expr))).filter(Boolean))
      : null;
  const cleanupStrength = Number.isFinite(body.cleanupStrength) ? Number(body.cleanupStrength) : 35;
  const cleanupEngine = normalizeSpriteCleanupEngine(body.engine);

  const files = spriteStore.listSync(characterId).filter((filename) => SPRITE_FILE_RE.test(filename));
  const targets = files.filter((filename) => {
    const expression = filename.slice(0, -extname(filename).length);
    return !requestedExpressions || requestedExpressions.has(normalizeSpriteExpression(expression));
  });

  if (targets.length === 0) {
    throw new SpriteRequestError(404, "No matching sprites found");
  }

  const backupId = `${Date.now()}-${crypto.randomUUID()}`;
  const backupDir = `${characterId}/.cleanup-backups/${backupId}`;
  const manifest: SpriteCleanupBackupManifest = {
    id: backupId,
    createdAt: new Date().toISOString(),
    entries: [],
  };
  const failed: Array<{ expression: string; error: string }> = [];
  const engineCounts: Record<UsedSpriteCleanupEngine, number> = {
    backgroundremover: 0,
    builtin: 0,
  };
  let processed = 0;

  for (const filename of targets) {
    const expression = filename.slice(0, -extname(filename).length);
    const inputPath = `${characterId}/${filename}`;

    try {
      if (!CLEANUP_INPUT_FILE_RE.test(filename)) {
        throw new Error("Only PNG, JPEG, WEBP, and AVIF sprites can be background-cleaned");
      }

      const input = asBuffer(await readFileBytes(spriteStore.pathOf(inputPath)));
      const output = await removeSpriteBackgroundPng(input, cleanupStrength, cleanupEngine);
      const outputFilename = `${expression}.png`;
      const outputPath = `${characterId}/${outputFilename}`;
      // The backup keeps the bytes the cleanup read.
      await spriteStore.write(`${backupDir}/${filename}`, input);
      manifest.entries.push({
        expression,
        originalFilename: filename,
        cleanedFilename: outputFilename,
        backupFilename: filename,
      });
      await spriteStore.write(`${backupDir}/manifest.json`, JSON.stringify(manifest, null, 2));
      await spriteStore.write(outputPath, output.buffer);

      if (filename !== outputFilename) {
        try {
          spriteStore.removeSync(inputPath);
        } catch (unlinkErr) {
          logger.warn(unlinkErr, "Failed to remove original sprite after cleanup");
        }
      }

      engineCounts[output.engine] += 1;
      processed += 1;
    } catch (err) {
      logger.warn(err, 'Saved sprite "%s" background cleanup failed', expression);
      failed.push({
        expression,
        error: err instanceof Error ? err.message : "Cleanup failed",
      });
    }
  }

  if (manifest.entries.length === 0) {
    await spriteStore.remove(backupDir);
  }

  return {
    processed,
    failed,
    backupId: manifest.entries.length > 0 ? backupId : null,
    engine: cleanupEngine,
    backgroundRemoverProcessed: engineCounts.backgroundremover,
    builtinProcessed: engineCounts.builtin,
    sprites: await listSpriteInfos(characterId),
  };
}

/** Puts back the saved sprites a cleanup replaced, from the backup `backupId`. */
export async function restoreSpriteCleanup(characterId: string, body: { backupId?: string }) {
  if (characterId.includes("..") || characterId.includes("/") || characterId.includes("\\")) {
    throw new SpriteRequestError(400, "Invalid character ID");
  }

  if (!isSafeBackupId(body.backupId)) {
    throw new SpriteRequestError(400, "Invalid backup ID");
  }

  const backupDir = `${characterId}/.cleanup-backups/${body.backupId}`;
  const manifestPath = `${backupDir}/manifest.json`;

  if (!spriteStore.existsSync(manifestPath)) {
    throw new SpriteRequestError(404, "Cleanup backup was not found");
  }

  let manifest: SpriteCleanupBackupManifest;
  try {
    // ignoreBOM keeps a leading byte-order mark in the text, as Node's UTF-8 reading did.
    const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(
      await readFileBytes(spriteStore.pathOf(manifestPath)),
    );
    manifest = JSON.parse(text) as SpriteCleanupBackupManifest;
  } catch {
    throw new SpriteRequestError(500, "Cleanup backup manifest is unreadable");
  }

  let restored = 0;
  const failed: Array<{ expression: string; error: string }> = [];

  for (const entry of manifest.entries) {
    try {
      if (
        !entry.backupFilename ||
        !entry.originalFilename ||
        entry.backupFilename.includes("..") ||
        entry.originalFilename.includes("..") ||
        entry.cleanedFilename.includes("..") ||
        entry.backupFilename.includes("/") ||
        entry.originalFilename.includes("/") ||
        entry.cleanedFilename.includes("/") ||
        entry.backupFilename.includes("\\") ||
        entry.originalFilename.includes("\\") ||
        entry.cleanedFilename.includes("\\")
      ) {
        throw new Error("Backup entry has an invalid filename");
      }

      await spriteStore.write(
        `${characterId}/${entry.originalFilename}`,
        await readFileBytes(spriteStore.pathOf(`${backupDir}/${entry.backupFilename}`)),
      );
      if (entry.cleanedFilename !== entry.originalFilename) {
        try {
          spriteStore.removeSync(`${characterId}/${entry.cleanedFilename}`);
        } catch {
          // A cleaned file that cannot be removed stays; the original is back.
        }
      }
      restored += 1;
    } catch (err) {
      logger.warn(err, 'Saved sprite "%s" cleanup restore failed', entry.expression);
      failed.push({
        expression: entry.expression,
        error: err instanceof Error ? err.message : "Restore failed",
      });
    }
  }

  if (restored > 0 && failed.length === 0) {
    await spriteStore.remove(backupDir);
  }

  return {
    restored,
    failed,
    sprites: await listSpriteInfos(characterId),
  };
}

/** Renames a saved sprite's label to the body's `expression`, keeping its image, file and folder, and returns it. */
export async function renameSprite(characterId: string, expression: string, body: unknown) {
  return withSpriteCatalogLock(characterId, async () => {
    const nextExpression =
      body &&
      typeof body === "object" &&
      !Array.isArray(body) &&
      typeof (body as { expression?: unknown }).expression === "string"
        ? normalizeSpriteExpression((body as { expression: string }).expression)
        : "";
    if (!nextExpression) {
      throw new SpriteRequestError(400, "Expression label must include at least one letter or number");
    }
    if (nextExpression.length > 160)
      throw new SpriteRequestError(400, "Expression label must be at most 160 characters");

    if (!spriteStore.existsSync(characterId)) throw new SpriteRequestError(404, "No sprites found");

    const files = spriteStore.listSync(characterId);
    const source = files.find((filename) => {
      const ext = extname(filename);
      return SPRITE_FILE_RE.test(filename) && filename.slice(0, -ext.length) === expression;
    });
    if (!source) throw new SpriteRequestError(404, "Expression not found");

    const catalog = await readSpriteCatalog(characterId);
    const sprites = await listSpriteInfos(characterId);
    const sprite = sprites.find((entry) => entry.expression === expression)!;
    if (nextExpression.startsWith("full_") !== expression.startsWith("full_"))
      throw new SpriteRequestError(400, "Keep the sprite category when renaming");
    const hasNameCollision = sprites.some(
      (entry) =>
        entry.expression !== expression &&
        entry.folderId === sprite.folderId &&
        entry.label.toLowerCase() === nextExpression.toLowerCase(),
    );
    if (hasNameCollision) {
      throw new SpriteRequestError(409, "An expression with that name already exists");
    }

    catalog.sprites[expression] = { label: nextExpression, folderId: sprite.folderId };
    await writeSpriteCatalog(characterId, catalog);
    return (await listSpriteInfos(characterId)).find((entry) => entry.expression === expression);
  });
}

/** Deletes a saved sprite's image and its catalog entry. */
export async function deleteSprite(characterId: string, expression: string): Promise<void> {
  await withSpriteCatalogLock(characterId, async () => {
    if (!spriteStore.existsSync(characterId)) throw new SpriteRequestError(404, "No sprites found");
    const match = spriteStore
      .listSync(characterId)
      .find((file) => SPRITE_FILE_RE.test(file) && file.slice(0, -extname(file).length) === expression);
    if (!match) throw new SpriteRequestError(404, "Expression not found");
    const catalog = await readSpriteCatalog(characterId);
    delete catalog.sprites[expression];
    spriteStore.removeSync(`${characterId}/${basename(match)}`);
    await writeSpriteCatalog(characterId, catalog);
  });
}
