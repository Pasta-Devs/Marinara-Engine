import {
  CHAT_WARDROBE_METADATA_KEY,
  normalizeWardrobeItems,
  normalizeWardrobeTags,
  wardrobeItemSchema,
  parseCardData,
  readChatWardrobePick,
  resolveActiveWardrobe,
  setChatWardrobePick,
  WARDROBE_OUTFIT_OFF,
  wardrobeTriggerSubset,
  type CapabilityWardrobeHost,
  type CapabilityWardrobeItem,
  type WardrobeItem,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import {
  createCharactersStorage,
  withCharacterUpdateQueue,
  withPersonaUpdateQueue,
} from "../storage/characters.storage.js";
import { listSpriteCatalog } from "../sprites/sprite-catalog.js";
import { readLorebookImageDataUrl } from "../lorebook/lorebook-images.js";
import { createCapabilityPersistenceHost } from "./capability-persistence.service.js";

/**
 * Capability API 1.839. Card reads need no permission; chat reads and writes use the persistence host. 1.841 adds
 * item tags and `setTags`, the one card write, with `character-write`. 1.842 adds the default outfit (#10170), 1.843 keyword tags (#10176).
 */
export function createCapabilityWardrobeHost(db: DB, permissions: readonly string[]): CapabilityWardrobeHost {
  const characters = createCharactersStorage(db);
  const persistence = createCapabilityPersistenceHost(db, permissions);
  const canWriteChats = permissions.includes("chat-write");
  const canWriteCards = permissions.includes("character-write");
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
    tags: item.tags ?? [],
    triggerTags: item.triggerTags ?? [],
    ...(item.default === true ? { default: true as const } : {}),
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
      // No chat, nothing worn: not even the default outfit (1.842), which only a chat wears.
      if (!chat || !card) return { outfit: null, form: null };
      const pick = readChatWardrobePick(chat.metadata, card.kind, ownerId);
      const active = resolveActiveWardrobe(card.wardrobe, pick);
      const { folders } = listSpriteCatalog(ownerId);
      return {
        outfit: active.outfit ? describe(active.outfit, folders) : null,
        form: active.form ? describe(active.form, folders) : null,
        ...(active.outfitIsDefault ? { outfitIsDefault: true as const } : {}),
        ...(pick?.outfitOff ? { outfitOff: true as const } : {}),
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
      if (options.outfitOff !== undefined && options.outfitOff !== true) {
        throw new Error("[capability] wardrobe.setActive: outfitOff must be true when given");
      }
      if (options.outfitOff && typeof options.outfitId === "string") {
        throw new Error("[capability] wardrobe.setActive: pass outfitOff or an outfitId, not both");
      }
      await persistence.patchChatMetadata!(options.chatId, (metadata) => {
        let next = metadata;
        if (options.outfitOff) next = setChatWardrobePick(next, card.kind, ownerId, "outfit", WARDROBE_OUTFIT_OFF);
        else if (options.outfitId !== undefined)
          next = setChatWardrobePick(next, card.kind, ownerId, "outfit", options.outfitId);
        if (options.formId !== undefined) next = setChatWardrobePick(next, card.kind, ownerId, "form", options.formId);
        // patchChatMetadata merges keys: undefined explicitly removes the last cleared pick's map.
        return { [CHAT_WARDROBE_METADATA_KEY]: next[CHAT_WARDROBE_METADATA_KEY] };
      });
    },
    async setTags(ownerId: string, itemId: string, tags: string[], options?: { triggerTags?: string[] }) {
      if (!canWriteCards) throw new Error('Writing a wardrobe requires the "character-write" permission.');
      const strings = (value: unknown) => Array.isArray(value) && value.every((tag) => typeof tag === "string");
      if (!strings(tags)) {
        throw new Error("[capability] wardrobe.setTags takes an array of strings");
      }
      const wantedTriggers = options?.triggerTags;
      if (wantedTriggers !== undefined && !strings(wantedTriggers)) {
        throw new Error("[capability] wardrobe.setTags: triggerTags must be an array of strings");
      }
      const next = normalizeWardrobeTags(tags);
      const found = await characters.getById(ownerId);
      if (!found) throw new Error(`[capability] wardrobe.setTags: owner ${ownerId} was not found`);
      // The same queues as the card's other writers, so none drops another's change: a persona editor saves on the
      // persona queue, character saves and updateCharacterExtensions (which takes persona ids) on the character
      // queue. Every card takes both, persona first: the card can move library after the read above, so the choice
      // can't depend on it. Nothing takes them the other way round.
      const queue = <T>(id: string, update: () => Promise<T>) =>
        withPersonaUpdateQueue(id, () => withCharacterUpdateQueue(id, update));
      return queue(ownerId, async () => {
        const row = await characters.getById(ownerId);
        if (!row) throw new Error(`[capability] wardrobe.setTags: owner ${ownerId} was not found`);
        const extensions = { ...(parseCardData(row.data).extensions ?? {}) } as Record<string, unknown>;
        // Patch the stored item in place: a package write (updateCharacterExtensions) stores the wardrobe without
        // normalising it, so the other items and fields stay exactly as stored.
        // A package may have stored it as JSON text; read it the way list (normalizeWardrobeItems) does and write
        // it back as the object every other writer stores.
        let stored = extensions.wardrobe;
        if (typeof stored === "string") {
          try {
            stored = JSON.parse(stored);
          } catch {
            stored = undefined;
          }
        }
        const wardrobe = (stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {}) as Record<
          string,
          unknown
        >;
        const items: unknown[] = Array.isArray(wardrobe.items) ? [...wardrobe.items] : [];
        // The first readable item with that id, the one normalizeWardrobeItems (and so list) shows.
        const index = items.findIndex((raw) => wardrobeItemSchema.safeParse(raw).data?.id === itemId);
        if (index < 0) throw new Error(`[capability] wardrobe.setTags: item ${itemId} was not found`);
        const { tags: storedTags, triggerTags: storedTriggers, ...rest } = items[index] as Record<string, unknown>;
        // Keywords (1.843) stay a subset of the tags, outfits only; without new ones the stored ones follow their tag.
        const triggers =
          rest.mode === "outfit"
            ? wardrobeTriggerSubset(next, normalizeWardrobeTags(wantedTriggers ?? storedTriggers))
            : [];
        const same = (stored: unknown, value: string[]) =>
          stored === undefined ? value.length === 0 : JSON.stringify(stored) === JSON.stringify(value);
        if (same(storedTags, next) && same(storedTriggers, triggers)) return next;
        items[index] = {
          ...rest,
          ...(next.length ? { tags: next } : {}),
          ...(triggers.length ? { triggerTags: triggers } : {}),
        };
        const nextWardrobe = { ...wardrobe, items };
        // The same raw extensions write as updateCharacterExtensions, for personas too: the persona codec
        // (updatePersona) would normalise every other item. Only the queue differs, the one the card's editor uses.
        await characters.update(
          ownerId,
          { extensions: { ...extensions, wardrobe: nextWardrobe } } as Parameters<typeof characters.update>[1],
          undefined,
          { skipVersionSnapshot: true, versionSource: "capability-package", mergeExtensions: false },
        );
        return next;
      });
    },
  });
}
