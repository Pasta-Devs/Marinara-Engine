// What a chat's gallery holds and who is in the chat: its own pictures, its people's card galleries and sprites, and
// the card:// links that name them.
import {
  chatAssetMatchesSearch,
  chatGalleryImageId,
  readPersonaFields,
  type ChatAssetBrowserItem,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { listSpriteCatalog } from "../sprites/sprite-catalog.js";
import { storedGalleryFilename } from "../image/gallery-file-lifecycle.js";
import { parseChatMetadata } from "../chats/chat-records.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { extname } from "../../platform/host-path.js";
import { openMediaStore } from "../../platform/media-store.js";
import { parseJsonRecord, isRecord } from "../../utils/large-json.js";
import { toPaginatedList, type PaginatedList } from "../../utils/list-pagination.js";

/** A persona card row read as its fields (null when missing). */
export const personaFieldsOrNull = <T extends Parameters<typeof readPersonaFields>[0]>(row: T | null) =>
  row ? readPersonaFields(row) : null;

export const GALLERY_DIR = dataPath(DATA_DIR, "gallery");
export const SPRITES_DIR = dataPath(DATA_DIR, "sprites");
export const gallery = openMediaStore("gallery", GALLERY_DIR);
const sprites = openMediaStore("sprites", SPRITES_DIR);

// Reject any chatId segment that could escape GALLERY_DIR (traversal, absolute
// path separators, empty, or NUL byte). Mirrors avatars.routes.ts isValidFilename
// but adds the empty/null-byte guards the gallery serve route omits.
export function isValidChatId(chatId: string): boolean {
  return (
    chatId.length > 0 &&
    !chatId.includes("..") &&
    !chatId.includes("/") &&
    !chatId.includes("\\") &&
    !chatId.includes("\0")
  );
}

export function buildGalleryImageUrl(image: { chatId?: string; filePath: string }, fallbackChatId: string) {
  const ownerChatId = image.chatId || fallbackChatId;
  const filename = storedGalleryFilename(image.filePath);
  return `/api/gallery/file/${encodeURIComponent(ownerChatId)}/${encodeURIComponent(filename)}`;
}

export function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((value): value is string => typeof value === "string" && value.length > 0);
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((value): value is string => typeof value === "string" && value.length > 0)
      : [];
  } catch {
    return [];
  }
}

export function isSafeAssetSegment(value: string): boolean {
  return (
    value.length > 0 && !value.includes("..") && !value.includes("/") && !value.includes("\\") && !value.includes("\0")
  );
}

function getStoredFilename(filePath: string): string {
  return filePath.split(/[\\/]/).filter(Boolean).pop() ?? filePath;
}

function cardUrl(scope: string, ...segments: string[]): string {
  return `card://${scope}/${segments.map((segment) => encodeURIComponent(segment)).join("/")}`;
}

function getCharacterName(row: { data: unknown } | null, fallback: string): string {
  const data = parseJsonRecord(row?.data);
  return typeof data.name === "string" && data.name.trim() ? data.name.trim() : fallback;
}

function getPersonaName(row: { name?: string | null } | null, fallback: string): string {
  return typeof row?.name === "string" && row.name.trim() ? row.name.trim() : fallback;
}

/**
 * The card's avatar as a browsable asset. Its avatar is the picture people think of first, so a cast with
 * no gallery images or sprites still has something to find under its name (panel 7 p10-12).
 */
function buildAvatarAsset(
  ownerId: string,
  ownerName: string,
  ownerType: "character" | "persona",
  avatarPath: string | null | undefined,
): ChatAssetBrowserItem[] {
  const url = typeof avatarPath === "string" ? avatarPath.trim() : "";
  if (!url.startsWith("/api/")) return [];
  return [
    {
      id: `avatar:${ownerType}:${ownerId}`,
      kind: "avatar" as const,
      ownerType,
      ownerId,
      ownerName,
      name: "avatar",
      prompt: "",
      width: null,
      height: null,
      createdAt: null,
      url,
      // Avatars have no card:// scope; the plain file URL renders the same in a message.
      cardUrl: url,
    },
  ];
}

async function buildSpriteAssets(
  ownerId: string,
  ownerName: string,
  ownerType: "character" | "persona",
): Promise<ChatAssetBrowserItem[]> {
  try {
    if (!sprites.existsSync(ownerId)) return [];
    return (await listSpriteCatalog(ownerId)).sprites.map(({ filename, expression, label, url }) => {
      const cleanExpression = (label ?? expression).replace(/^full[_-]/i, "");
      return {
        id: `sprite:${ownerType}:${ownerId}:${filename}`,
        kind: "sprite" as const,
        ownerType,
        ownerId,
        ownerName,
        name: cleanExpression || filename,
        prompt: "",
        width: null,
        height: null,
        createdAt: null,
        url,
        cardUrl: cardUrl("sprites", ownerId, filename),
      };
    });
  } catch {
    return [];
  }
}

function spriteMatchesTarget(
  filename: string,
  category: "facial" | "fullbody",
  target: string,
  label?: string,
): boolean {
  const ext = extname(filename);
  const expression = filename.slice(0, -ext.length).toLowerCase();
  const targetExt = extname(target);
  const targetBase = (targetExt ? target.slice(0, -targetExt.length) : target).toLowerCase();
  const targetFile = target.toLowerCase();

  if (targetExt && filename.toLowerCase() === targetFile) return true;

  if (category === "facial") {
    if (/^full[_-]/i.test(expression)) return false;
    return expression === targetBase || label?.toLowerCase() === targetBase;
  }

  return (
    expression === targetBase ||
    expression === `full_${targetBase}` ||
    expression.replace(/^full[_-]/, "") === targetBase ||
    label?.toLowerCase().replace(/^full[_-]/, "") === targetBase
  );
}

/**
 * One page of a chat's image search. `total` counts every match, and `chatImageIds` lists the pictures from the chat's
 * own gallery among them, so the app can count and select them all before every page has loaded.
 */
export function pageChatAssets(
  assets: ChatAssetBrowserItem[],
  chatId: string,
  { search, limit, offset }: { search: string; limit: number; offset: number },
): PaginatedList<ChatAssetBrowserItem> & { total: number; chatImageIds: string[] } {
  const matches = search ? assets.filter((asset) => chatAssetMatchesSearch(asset, search)) : assets;
  return {
    ...toPaginatedList(matches.slice(offset, offset + limit + 1), limit, offset),
    total: matches.length,
    chatImageIds: matches.flatMap((asset) => chatGalleryImageId(asset, chatId) ?? []),
  };
}

export function createGalleryChatAssets(db: DB) {
  const storage = createGalleryStorage(db);
  const chats = createChatsStorage(db);
  const characters = createCharactersStorage(db);
  const characterGallery = createCharacterGalleryStorage(db);
  const personaGallery = createPersonaGalleryStorage(db);

  async function collectChatAssetParticipants(chat: {
    id: string;
    characterIds?: unknown;
    personaId?: string | null;
    personaCharacterId?: string | null;
  }) {
    const characterIds = new Set(parseStringArray(chat.characterIds));
    if (chat.personaCharacterId) characterIds.add(chat.personaCharacterId);
    const personaIds = new Set<string>();
    if (chat.personaId) personaIds.add(chat.personaId);

    const messages = await chats.listMessages(chat.id);
    for (const message of messages) {
      if (typeof message.characterId === "string" && message.characterId.trim()) {
        characterIds.add(message.characterId);
      }
      const extra = parseJsonRecord(message.extra);
      const personaSnapshot = isRecord(extra.personaSnapshot) ? extra.personaSnapshot : null;
      if (typeof personaSnapshot?.personaId === "string" && personaSnapshot.personaId.trim()) {
        if (personaSnapshot.source === "character") characterIds.add(personaSnapshot.personaId);
        else personaIds.add(personaSnapshot.personaId);
      }
    }

    return {
      characterIds: Array.from(characterIds),
      personaIds: Array.from(personaIds),
    };
  }

  async function collectChatSceneCharacterNames(chat: {
    id: string;
    characterIds?: unknown;
    personaId?: string | null;
  }): Promise<string[]> {
    const names = new Set<string>();
    const { characterIds, personaIds } = await collectChatAssetParticipants(chat);
    for (const characterId of characterIds.slice(0, 8)) {
      const character = await characters.getById(characterId, chat.id);
      const name = getCharacterName(character, "");
      if (name) names.add(name);
    }
    for (const personaId of personaIds.slice(0, 2)) {
      const persona = await characters.getPersona(personaId, chat.id).then(personaFieldsOrNull);
      const name = getPersonaName(persona, "");
      if (name) names.add(name);
    }
    return Array.from(names).slice(0, 10);
  }

  async function findContextualSprite(
    chat: { id: string; characterIds?: unknown; personaId?: string | null },
    category: "facial" | "fullbody",
    target: string,
  ) {
    const { characterIds, personaIds } = await collectChatAssetParticipants(chat);
    const ownerIds = [...characterIds, ...personaIds];
    let labelMatch: { ownerId: string; filename: string } | null = null;
    for (const ownerId of ownerIds) {
      if (!isSafeAssetSegment(ownerId)) continue;
      if (!sprites.existsSync(ownerId)) continue;
      try {
        const sprites = (await listSpriteCatalog(ownerId)).sprites;
        const match = sprites.find((sprite) => spriteMatchesTarget(sprite.filename, category, target));
        if (match) return { ownerId, filename: match.filename };
        if (!labelMatch) {
          const labeled = sprites.find((sprite) =>
            spriteMatchesTarget(sprite.filename, category, target, sprite.label),
          );
          if (labeled) labelMatch = { ownerId, filename: labeled.filename };
        }
      } catch {
        // Ignore unreadable sprite folders and continue to the next participant.
      }
    }
    return labelMatch;
  }

  async function listChatAssets(chat: Awaited<ReturnType<typeof chats.getById>> & {}) {
    const chatId = chat.id;
    const assets: ChatAssetBrowserItem[] = [];
    const chatImages = await storage.listByChatId(chatId);
    for (const image of chatImages) {
      const filename = getStoredFilename(image.filePath);
      assets.push({
        id: `chat-gallery:${image.id}`,
        kind: "chat-gallery" as const,
        ownerType: "chat" as const,
        ownerId: chatId,
        ownerName: chat.name,
        name: filename,
        prompt: image.prompt ?? "",
        width: image.width,
        height: image.height,
        createdAt: image.createdAt,
        url: buildGalleryImageUrl(image, chatId),
        cardUrl: cardUrl("gallery", chatId, filename),
      });
    }

    const { characterIds, personaIds } = await collectChatAssetParticipants(chat);
    for (const characterId of characterIds) {
      if (!isSafeAssetSegment(characterId)) continue;
      const character = await characters.getById(characterId, chatId);
      if (!character) continue;
      const ownerName = getCharacterName(character, "Character");
      assets.push(...buildAvatarAsset(characterId, ownerName, "character", character.avatarPath));
      const images = await characterGallery.listByCharacterId(characterId);
      for (const image of images) {
        const filename = getStoredFilename(image.filePath);
        assets.push({
          id: `character-gallery:${image.id}`,
          kind: "character-gallery" as const,
          ownerType: "character" as const,
          ownerId: characterId,
          ownerName,
          name: filename,
          prompt: image.prompt ?? "",
          width: image.width,
          height: image.height,
          createdAt: image.createdAt,
          url: `/api/characters/${encodeURIComponent(characterId)}/gallery/file/${encodeURIComponent(filename)}`,
          cardUrl: cardUrl("characters", characterId, "gallery", filename),
        });
      }
      assets.push(...(await buildSpriteAssets(characterId, ownerName, "character")));
    }

    for (const personaId of personaIds) {
      if (!isSafeAssetSegment(personaId)) continue;
      const persona = await characters.getPersona(personaId, chat.id).then(personaFieldsOrNull);
      if (!persona) continue;
      const ownerName = getPersonaName(persona, "Persona");
      assets.push(...buildAvatarAsset(personaId, ownerName, "persona", persona.avatarPath));
      const images = await personaGallery.listByPersonaId(personaId);
      for (const image of images) {
        const filename = getStoredFilename(image.filePath);
        assets.push({
          id: `persona-gallery:${image.id}`,
          kind: "persona-gallery" as const,
          ownerType: "persona" as const,
          ownerId: personaId,
          ownerName,
          name: filename,
          prompt: image.prompt ?? "",
          width: image.width,
          height: image.height,
          createdAt: image.createdAt,
          url: `/api/characters/personas/${encodeURIComponent(personaId)}/gallery/file/${encodeURIComponent(filename)}`,
          cardUrl: cardUrl("personas", personaId, "gallery", filename),
        });
      }
      assets.push(...(await buildSpriteAssets(personaId, ownerName, "persona")));
    }

    return assets;
  }

  async function listChatGalleryImages(chatId: string) {
    const chat = await chats.getById(chatId);
    const meta = parseChatMetadata(chat?.metadata);
    const gameId = typeof meta.gameId === "string" && meta.gameId.trim() ? meta.gameId.trim() : chat?.groupId;
    const gameSessionIds =
      chat?.mode === "game" && gameId
        ? (await chats.listByGroup(gameId)).filter((session) => session.mode === "game").map((session) => session.id)
        : [chatId];
    const imageChatIds = Array.from(new Set([...gameSessionIds, chatId]));
    const images =
      imageChatIds.length > 1 ? await storage.listByChatIds(imageChatIds) : await storage.listByChatId(chatId);
    return images.map((img) => ({
      ...img,
      url: buildGalleryImageUrl(img, chatId),
    }));
  }

  return {
    collectChatAssetParticipants,
    collectChatSceneCharacterNames,
    findContextualSprite,
    listChatAssets,
    listChatGalleryImages,
  };
}
