import { sha256Hex } from "../../utils/sha256.js";
import { extname } from "../../utils/posix-path.js";
import { spriteCatalogSchema, type SpriteCatalog, type CharacterSpriteCatalog } from "@marinara-engine/shared";
import { openMediaStore } from "../../platform/media-store.js";
import { readFileBytes } from "../../platform/files.js";
import { logRateLimited } from "../../lib/log-rate-limit.js";

const IMAGE = /\.(png|jpg|jpeg|gif|webp|avif|svg)$/iu;
const queues = new Map<string, Promise<unknown>>();
const spriteStore = openMediaStore("sprites");

export function spriteDirectory(ownerId: string): string {
  if (!ownerId || ownerId.includes("..") || /[/\\\u0000]/u.test(ownerId)) throw Error("Invalid sprite owner");
  if (spriteStore.existsSync(ownerId) && spriteStore.lstatSync(ownerId)?.kind === "link") {
    throw Error("Linked sprite directory refused");
  }
  return spriteStore.pathOf(ownerId);
}

/** Upgrade legacy character-wide folders without changing or deleting image assets. */
function separateSpriteFolders(catalog: SpriteCatalog): SpriteCatalog {
  for (const folder of [...catalog.folders]) {
    if (folder.category) continue;
    const members = Object.entries(catalog.sprites).filter(([, sprite]) => sprite.folderId === folder.id);
    const hasFullBody = members.some(([handle]) => handle.startsWith("full_"));
    const hasExpressions = members.some(([handle]) => !handle.startsWith("full_"));
    folder.category = hasFullBody && !hasExpressions ? "full-body" : "expressions";
    if (hasFullBody && hasExpressions) {
      const hex = sha256Hex(folder.id + "/full-body");
      const id =
        hex.slice(0, 8) +
        "-" +
        hex.slice(8, 12) +
        "-4" +
        hex.slice(13, 16) +
        "-8" +
        hex.slice(17, 20) +
        "-" +
        hex.slice(20, 32);
      if (catalog.folders.some((existing) => existing.id === id)) throw Error("Conflicting legacy folder identity");
      catalog.folders.push({ ...folder, id, category: "full-body" });
      for (const [handle, sprite] of members) if (handle.startsWith("full_")) sprite.folderId = id;
    }
  }
  return catalog;
}

/**
 * The owner's catalog. Read asynchronously: on a phone a synchronous read is refused for a file nothing made readable
 * (platform-web/device-files.ts), and readOptionalSpriteCatalog would take that refusal for an unreadable catalog.
 */
export async function readSpriteCatalog(ownerId: string): Promise<SpriteCatalog> {
  spriteDirectory(ownerId);
  const file = `${ownerId}/catalog.json`;
  if (!spriteStore.existsSync(file)) return { version: 1, folders: [], sprites: {} };
  if (spriteStore.lstatSync(file)?.kind !== "file") throw Error("Invalid sprite catalog file");
  // ignoreBOM keeps a leading byte-order mark in the text, as Node's UTF-8 reading did.
  const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(await readFileBytes(spriteStore.pathOf(file)));
  const catalog = spriteCatalogSchema.parse(JSON.parse(text));
  const ids = new Set(catalog.folders.map((folder) => folder.id));
  if (ids.size !== catalog.folders.length) {
    throw Error("Invalid sprite folder references");
  }
  if (Object.values(catalog.sprites).some((sprite) => sprite.folderId && !ids.has(sprite.folderId))) {
    throw Error("Invalid sprite membership");
  }
  return separateSpriteFolders(catalog);
}

export async function readOptionalSpriteCatalog(ownerId: string): Promise<SpriteCatalog> {
  // Directory checks must not be swallowed by the metadata fallback.
  spriteDirectory(ownerId);
  try {
    return await readSpriteCatalog(ownerId);
  } catch (err) {
    logRateLimited(
      "warn",
      `sprite-catalog:${ownerId}`,
      err,
      "Unreadable sprite catalog for %s; listing images without folder metadata",
      ownerId,
    );
    return { version: 1, folders: [], sprites: {} };
  }
}

export async function writeSpriteCatalog(ownerId: string, value: SpriteCatalog): Promise<void> {
  const catalog = separateSpriteFolders(spriteCatalogSchema.parse(value));
  spriteDirectory(ownerId);
  await spriteStore.write(`${ownerId}/catalog.json`, JSON.stringify(catalog, null, 2) + "\n");
}

export async function withSpriteCatalogLock<T>(ownerId: string, action: () => Promise<T>): Promise<T> {
  spriteDirectory(ownerId);
  const previous = queues.get(ownerId) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(action);
  queues.set(ownerId, next);
  try {
    return await next;
  } finally {
    if (queues.get(ownerId) === next) queues.delete(ownerId);
  }
}

export async function listSpriteCatalog(ownerId: string): Promise<CharacterSpriteCatalog> {
  try {
    spriteDirectory(ownerId);
    const catalog = await readOptionalSpriteCatalog(ownerId);
    const sprites: CharacterSpriteCatalog["sprites"] = [];
    for (const filename of spriteStore.existsSync(ownerId)
      ? spriteStore
          .listSync(ownerId)
          .filter((file) => IMAGE.test(file))
          .sort((a, b) => a.localeCompare(b))
      : []) {
      try {
        const file = spriteStore.lstatSync(`${ownerId}/${filename}`);
        if (file?.kind === "link") {
          logRateLimited("warn", `sprite-links:${ownerId}`, undefined, "Skipping linked sprite files for %s", ownerId);
          continue;
        }
        if (file?.kind !== "file") continue;
        const expression = filename.slice(0, -extname(filename).length);
        const metadata = (Object.hasOwn(catalog.sprites, expression) ? catalog.sprites[expression] : undefined) ?? {
          label: expression.slice(0, 160),
          folderId: null,
        };
        sprites.push({
          ...metadata,
          expression,
          filename,
          url: `/api/sprites/${encodeURIComponent(ownerId)}/file/${encodeURIComponent(filename)}?v=${file.lastModified}`,
          folderName: catalog.folders.find((folder) => folder.id === metadata.folderId)?.name ?? null,
        });
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT")
          logRateLimited("warn", `sprite-files:${ownerId}`, err, "Skipping unreadable sprite files for %s", ownerId);
      }
    }
    return { folders: catalog.folders, sprites };
  } catch (err) {
    logRateLimited("warn", `sprite-list:${ownerId}`, err, "Unable to list sprites for %s", ownerId);
    return { folders: [], sprites: [] };
  }
}

/** Import only memberships whose image was successfully restored; never accept filesystem paths from metadata. */
export async function restoreSpriteCatalog(
  ownerId: string,
  value: unknown,
  restored: ReadonlyMap<string, string>,
): Promise<void> {
  if (value === undefined) return;
  const imported = spriteCatalogSchema.parse(value);
  const folderIds = new Set(imported.folders.map((folder) => folder.id));
  if (folderIds.size !== imported.folders.length) throw Error("Invalid imported sprite folders");
  const existing = (await listSpriteCatalog(ownerId)).sprites;
  const sprites = Object.fromEntries(
    [...restored].flatMap(([original, expression]) => {
      const metadata = Object.hasOwn(imported.sprites, original) ? imported.sprites[original] : undefined;
      if (!metadata || (metadata.folderId && !folderIds.has(metadata.folderId))) return [];
      const sprite = existing.find((entry) => entry.expression === expression);
      if (!sprite || metadata.label.startsWith("full_") !== expression.startsWith("full_")) return [];
      const folder = imported.folders.find((entry) => entry.id === metadata.folderId);
      const wrongType =
        folder?.category && folder.category !== (expression.startsWith("full_") ? "full-body" : "expressions");
      return [[expression, { ...metadata, folderId: wrongType ? null : metadata.folderId }]];
    }),
  );
  await writeSpriteCatalog(ownerId, { ...imported, sprites });
}
