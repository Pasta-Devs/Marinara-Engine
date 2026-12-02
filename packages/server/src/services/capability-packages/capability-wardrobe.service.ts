import {
  CHAT_WARDROBE_METADATA_KEY,
  normalizeWardrobeItems,
  parseCardData,
  readChatWardrobePick,
  resolveActiveWardrobe,
  setChatWardrobePick,
  type CapabilityWardrobeHost,
  type CapabilityWardrobeItem,
  type WardrobeItem,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { listSpriteCatalog } from "../sprites/sprite-catalog.js";
import { readLorebookImageDataUrl } from "../lorebook/lorebook-images.js";
import { createCapabilityPersistenceHost } from "./capability-persistence.service.js";

/** Capability API 1.839. Card reads need no permission; chat reads and writes use the persistence host. */
export function createCapabilityWardrobeHost(db: DB, permissions: readonly string[]): CapabilityWardrobeHost {
  const characters = createCharactersStorage(db);
  const persistence = createCapabilityPersistenceHost(db, permissions);
  const canWriteChats = permissions.includes("chat-write");
  const owner = async (ownerId: string) => {
    // Both libraries share this table and authored card shape; getById reads either without chat projection.
    const row = await characters.getById(ownerId);
    return row
      ? {
          kind: row.library === "persona" ? ("persona" as const) : ("character" as const),
          wardrobe: parseCardData(row.data).extensions?.wardrobe,
        }
      : null;
  };
  const describe = (
    item: WardrobeItem,
    folders: ReturnType<typeof listSpriteCatalog>["folders"],
  ): CapabilityWardrobeItem => ({
    id: item.id,
    name: item.name,
    kind: item.mode === "transformation" ? "form" : "outfit",
    description: item.prose,
    spriteFolder: folders.find((folder) => folder.id === item.spriteFolderId)?.name ?? null,
    pictures: (item.images ?? []).map((image, index) => ({
      index,
      ...(image.caption ? { label: image.caption } : {}),
    })),
  });
  return Object.freeze({
    async list(ownerId: string) {
      const card = await owner(ownerId);
      const { folders } = listSpriteCatalog(ownerId);
      return normalizeWardrobeItems(card?.wardrobe).map((item) => describe(item, folders));
    },
    async readPicture(ownerId: string, itemId: string, index: number) {
      if (!Number.isInteger(index) || index < 0) return null;
      const card = await owner(ownerId);
      const image = normalizeWardrobeItems(card?.wardrobe).find((item) => item.id === itemId)?.images?.[index];
      if (!image) return null;
      const dataUrl = await readLorebookImageDataUrl(image.path);
      const match = dataUrl?.match(/^data:([^;]+);base64,(.+)$/u);
      return match ? { mimeType: match[1]!, base64: match[2]! } : null;
    },
    async active(ownerId: string, { chatId }: { chatId: string }) {
      const chat = await persistence.getChat(chatId);
      const card = await owner(ownerId);
      const active = resolveActiveWardrobe(
        card?.wardrobe,
        chat && card ? readChatWardrobePick(chat.metadata, card.kind, ownerId) : null,
      );
      const { folders } = listSpriteCatalog(ownerId);
      return {
        outfit: active.outfit ? describe(active.outfit, folders) : null,
        form: active.form ? describe(active.form, folders) : null,
      };
    },
    async setActive(ownerId: string, options: Parameters<CapabilityWardrobeHost["setActive"]>[1]) {
      if (!canWriteChats) throw new Error("Package persistence requires chat-write permission.");
      const card = await owner(ownerId);
      if (!card) throw new Error(`[capability] wardrobe.setActive: owner ${ownerId} was not found`);
      const items = normalizeWardrobeItems(card.wardrobe);
      for (const [field, mode] of [
        ["outfitId", "outfit"],
        ["formId", "transformation"],
      ] as const) {
        const id = options[field];
        if (id !== undefined && id !== null && !items.some((item) => item.id === id && item.mode === mode)) {
          throw new Error(`[capability] wardrobe.setActive: ${field} must name an existing ${mode} item`);
        }
      }
      await persistence.patchChatMetadata!(options.chatId, (metadata) => {
        let next = metadata;
        if (options.outfitId !== undefined)
          next = setChatWardrobePick(next, card.kind, ownerId, "outfit", options.outfitId);
        if (options.formId !== undefined) next = setChatWardrobePick(next, card.kind, ownerId, "form", options.formId);
        // patchChatMetadata merges keys: undefined explicitly removes the last cleared pick's map.
        return { [CHAT_WARDROBE_METADATA_KEY]: next[CHAT_WARDROBE_METADATA_KEY] };
      });
    },
  });
}
