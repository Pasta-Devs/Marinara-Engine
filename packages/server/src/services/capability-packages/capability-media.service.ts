// api.media (Capability API 1.867): the Engine's own pictures, which a package reads by the URL the Engine serves them
// at, and the pictures it saves into a chat's avatar folder (#10605). Every file goes through a media store
// (platform/media-store.ts) and the image checks the Engine's own file routes make, so a package needs neither node:fs
// nor the data folder's path for them.
import { openMediaStore, type MediaStore } from "../../platform/media-store.js";
import { realPathInAppFolder } from "../../utils/app-folder.js";
import { isPlainPictureName, validateImageAssetFile } from "../../utils/media-file-security.js";
import { isAllowedImageBuffer } from "../../utils/security.js";
import { decodeSafePathSegment, resolveOwnedGalleryPath } from "../image/gallery-file-lifecycle.js";
import { bundledSpriteStores } from "../sprites/sprite-files.js";

/** A picture's type as its bytes show it, its size in bytes and when it last changed (as File.lastModified). */
export type CapabilityMediaInfo = { mimeType: string; size: number; lastModified: number };
export type CapabilityMediaPicture = CapabilityMediaInfo & { bytes: Uint8Array };

export interface CapabilityMedia {
  /** What `read` would give, without the bytes; null when the URL names no picture it reads. */
  stat(url: string): Promise<CapabilityMediaInfo | null>;
  /**
   * The picture at an Engine URL: a character or persona avatar (/api/avatars/file/…), a chat's avatar
   * (/api/avatars/npc/…), a chat, character, persona or Global Gallery picture, or one of the client's bundled
   * sprites (/sprites/…, Professor Mari's among them). Null for any other URL, a missing file or one that is no
   * picture. A chat's pictures need the `chat-read` permission.
   */
  read(url: string): Promise<CapabilityMediaPicture | null>;
  /** Saves a picture into the chat's avatar folder under a new name and resolves its URL. Requires `storage`. */
  saveChatAvatar(chatId: string, data: Uint8Array): Promise<string>;
  /** Deletes a picture this package saved with saveChatAvatar; false when it is gone. Requires `storage`. */
  removeChatAvatar(url: string): Promise<boolean>;
}

const avatars = openMediaStore("avatars");
const npcAvatars = openMediaStore("npcAvatars");
const gallery = openMediaStore("gallery");
const globalGallery = openMediaStore("globalGallery");

/** A file an Engine URL names. `root` is a folder outside the data folder the file may be in (the client's). */
type MediaFile = { absolute: string; name: string; chat: boolean; root?: string };

/** The decoded parts of a URL path on this Engine ("/api/…", not "https://…"); null when one is unsafe. */
function urlParts(url: unknown): string[] | null {
  if (typeof url !== "string" || !url.startsWith("/") || url.startsWith("//")) return null;
  let pathname: string;
  try {
    pathname = new URL(url, "http://marinara.local").pathname;
  } catch {
    return null;
  }
  const parts = pathname.split("/").filter(Boolean).map(decodeSafePathSegment);
  return parts.every((part) => part !== null) ? (parts as string[]) : null;
}

/** A picture in the gallery folder of `owner` ("<chat id>", "characters/<id>"), or the shared one, as the routes read. */
function galleryFile(owner: string, name: string, chat: boolean): MediaFile {
  return { absolute: resolveOwnedGalleryPath(gallery.root, gallery.pathOf(owner), name), name, chat };
}

function storeFile(store: MediaStore, path: string, chat = false): MediaFile {
  return { absolute: store.pathOf(path), name: path.slice(path.lastIndexOf("/") + 1), chat };
}

/** The file an Engine media URL names, or null for a URL `read` does not take. */
function mediaFile(url: string): MediaFile | null {
  const parts = urlParts(url);
  if (!parts) return null;
  const [top, kind, a, b, c, d, e] = parts;
  try {
    if (top === "sprites" && parts.length > 1) {
      const path = parts.slice(1).join("/");
      const store = bundledSpriteStores.find((candidate) => candidate.existsSync(path));
      return store ? { ...storeFile(store, path), root: store.root } : null;
    }
    if (top !== "api") return null;
    if (kind === "avatars" && a === "file" && b && parts.length === 4) return storeFile(avatars, b);
    if (kind === "avatars" && a === "npc" && b && c && parts.length === 5) {
      return storeFile(npcAvatars, `${b}/${c}`, true);
    }
    if (kind === "gallery" && a === "file" && b && c && parts.length === 5) return galleryFile(b, c, true);
    if (kind === "global-gallery" && a === "file" && b && parts.length === 4) return storeFile(globalGallery, b);
    if (kind === "characters" && a === "personas" && c === "gallery" && d === "file" && b && e && parts.length === 7) {
      return galleryFile(`personas/${b}`, e, false);
    }
    if (kind === "characters" && b === "gallery" && c === "file" && a && d && parts.length === 6) {
      return galleryFile(`characters/${a}`, d, false);
    }
  } catch {
    // A path the store refuses names no picture.
  }
  return null;
}

/** A chat id as a folder name: what the chat avatar route takes, and never "." (the avatar folder itself). */
const isChatFolderName = (chatId: unknown): chatId is string =>
  typeof chatId === "string" && isPlainPictureName(chatId) && chatId !== ".";

/** api.media for one package. */
export function createCapabilityMedia(packageId: string, permissions: readonly string[]): CapabilityMedia {
  const needs = (permission: string, what: string) => {
    if (!permissions.includes(permission)) {
      throw new Error(`Capability package ${packageId} must declare the "${permission}" permission to ${what}`);
    }
  };
  // The names saveChatAvatar gives: the package id, "_" and 32 random hex digits, unlike any name the Engine gives.
  const savedName = new RegExp(`^${packageId}_[0-9a-f]{32}\\.(?:png|jpg|webp|gif|avif)$`, "u");

  async function open(url: string) {
    const file = mediaFile(url);
    if (!file) return null;
    if (file.chat) needs("chat-read", "read a chat's pictures");
    return validateImageAssetFile(file.absolute, file.name, { additionalRoot: file.root });
  }

  return Object.freeze({
    async stat(url: string) {
      const picture = await open(url);
      if (!picture) return null;
      await picture.handle.close();
      return { mimeType: picture.mimeType, size: picture.size, lastModified: Math.trunc(picture.mtimeMs) };
    },
    async read(url: string) {
      const picture = await open(url);
      if (!picture) return null;
      try {
        const data = await picture.handle.readFile();
        const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
        return { bytes, mimeType: picture.mimeType, size: bytes.byteLength, lastModified: Math.trunc(picture.mtimeMs) };
      } finally {
        await picture.handle.close();
      }
    },
    async saveChatAvatar(chatId: string, data: Uint8Array) {
      needs("storage", "save a chat avatar");
      if (!isChatFolderName(chatId)) throw new Error(`Capability package ${packageId} gave an invalid chat id`);
      const image = data instanceof Uint8Array ? isAllowedImageBuffer(data) : null;
      if (!image) throw new Error("A chat avatar must be a PNG, JPEG, WebP, GIF or AVIF picture");
      const name = `${packageId}_${crypto.randomUUID().replaceAll("-", "")}.${image.ext}`;
      const path = `${chatId}/${name}`;
      // The chat's folder must really be inside the avatar folder, as read and removeChatAvatar require: a folder that
      // links elsewhere would take the picture out of the data folder.
      try {
        realPathInAppFolder(npcAvatars.root, npcAvatars.pathOf(path));
      } catch (error) {
        throw new Error(`Chat ${JSON.stringify(chatId)}'s avatar folder leads out of the data folder`, {
          cause: error,
        });
      }
      await npcAvatars.write(path, data);
      return `/api/avatars/npc/${encodeURIComponent(chatId)}/${name}`;
    },
    async removeChatAvatar(url: string) {
      needs("storage", "remove a chat avatar");
      const parts = urlParts(url);
      const [top, kind, folder, chatId, name] = parts ?? [];
      if (
        parts?.length !== 5 ||
        top !== "api" ||
        kind !== "avatars" ||
        folder !== "npc" ||
        !isChatFolderName(chatId) ||
        !savedName.test(name ?? "")
      ) {
        throw new Error(`Capability package ${packageId} can remove only a chat avatar it saved`);
      }
      return npcAvatars.removeName(`${chatId}/${name}`);
    },
  });
}
