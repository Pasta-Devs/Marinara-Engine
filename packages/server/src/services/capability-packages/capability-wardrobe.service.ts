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
  type CapabilityWardrobeItemChanges,
  type WardrobeItem,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createCharactersStorage, withCardUpdateQueue } from "../storage/characters.storage.js";
import { listSpriteCatalog } from "../sprites/sprite-catalog.js";
import { readLorebookImageDataUrl } from "../lorebook/lorebook-images.js";
import { createCapabilityPersistenceHost } from "./capability-persistence.service.js";
import { buildWardrobeUpdate } from "../mari-db/character-wardrobe-ops.js";

/** The package fields `addItem` and `updateItem` take (1.853), and the stored item key each one writes. */
const ITEM_INPUT_KEYS = {
  name: "name",
  kind: "mode",
  summary: "description",
  description: "prose",
  tags: "tags",
  triggerTags: "triggerTags",
  default: "default",
} as const;
/** The fields `null` clears. */
const CLEARABLE = new Set(["summary", "description", "tags", "triggerTags"]);

/** A package's item fields as stored item keys, checked; Mari's item ops validate the rest. */
function itemFields(input: unknown, method: string): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error(`[capability] wardrobe.${method} takes an object of item fields`);
  }
  const unknown = Object.keys(input).filter((key) => !(key in ITEM_INPUT_KEYS));
  if (unknown.length > 0) {
    throw new Error(
      `[capability] wardrobe.${method}: unknown field(s) ${unknown.join(", ")}; fields: ${Object.keys(ITEM_INPUT_KEYS).join(", ")}`,
    );
  }
  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    const bad = (expected: string) => new Error(`[capability] wardrobe.${method}: ${key} must be ${expected}`);
    if (value === null) {
      if (!CLEARABLE.has(key)) throw bad("given, not null");
    } else if (key === "kind") {
      if (value !== "outfit" && value !== "form") throw bad('"outfit" or "form"');
    } else if (key === "default") {
      if (typeof value !== "boolean") throw bad("a boolean");
    } else if (key === "tags" || key === "triggerTags") {
      if (!Array.isArray(value) || !value.every((tag) => typeof tag === "string")) throw bad("an array of strings");
    } else if (typeof value !== "string") throw bad("a string");
    const stored = ITEM_INPUT_KEYS[key as keyof typeof ITEM_INPUT_KEYS];
    fields[stored] = key === "kind" ? (value === "form" ? "transformation" : "outfit") : value;
  }
  return fields;
}

/** The stored wardrobe object; a package may have stored it as JSON text (read the way list does). */
function storedWardrobeObject(stored: unknown): Record<string, unknown> {
  let value = stored;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      value = undefined;
    }
  }
  return (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
}

/**
 * Capability API 1.839. Card reads need no permission; chat reads and writes use the persistence host. 1.841 adds
 * item tags and `setTags`, the one card write, with `character-write`. 1.842 adds the default outfit (#10170), 1.843 keyword tags (#10176),
 * 1.853 `addItem`, `updateItem` and item summaries (#10466).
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
    summary: item.description ?? "",
    spriteFolder: folders.find((folder) => folder.id === item.spriteFolderId)?.name ?? null,
    pictures: (item.images ?? []).map((image, index) => ({
      index,
      ...(image.caption ? { label: image.caption } : {}),
    })),
    tags: item.tags ?? [],
    triggerTags: item.triggerTags ?? [],
    ...(item.default === true ? { default: true as const } : {}),
  });
  /**
   * addItem and updateItem (1.853): Mari's item ops on the stored wardrobe, in the card's update queue, written the
   * way setTags writes. `plan` sees the items before the write and returns the ops and which item to answer with.
   */
  const writeItems = async (
    ownerId: string,
    method: string,
    plan: (before: WardrobeItem[]) => {
      ops: Record<string, unknown>;
      pick: (after: WardrobeItem[]) => WardrobeItem | undefined;
    },
  ): Promise<CapabilityWardrobeItem> => {
    if (!canWriteCards) throw new Error('Writing a wardrobe requires the "character-write" permission.');
    if (!(await characters.getById(ownerId))) {
      throw new Error(`[capability] wardrobe.${method}: owner ${ownerId} was not found`);
    }
    return withCardUpdateQueue(ownerId, async () => {
      const row = await characters.getById(ownerId);
      if (!row) throw new Error(`[capability] wardrobe.${method}: owner ${ownerId} was not found`);
      const extensions = { ...(parseCardData(row.data).extensions ?? {}) } as Record<string, unknown>;
      const wardrobe = storedWardrobeObject(extensions.wardrobe);
      const { ops, pick } = plan(normalizeWardrobeItems(wardrobe));
      let next: Record<string, unknown>;
      try {
        next = buildWardrobeUpdate({ extensions: { wardrobe } }, ops).wardrobe;
      } catch (err) {
        throw new Error(`[capability] wardrobe.${method}: ${err instanceof Error ? err.message : String(err)}`);
      }
      const item = pick(normalizeWardrobeItems(next));
      if (!item) throw new Error(`[capability] wardrobe.${method}: the item could not be read back`);
      // The same raw extensions write as setTags: untouched items stay exactly as stored.
      await characters.update(
        ownerId,
        { extensions: { ...extensions, wardrobe: next } } as Parameters<typeof characters.update>[1],
        undefined,
        { skipVersionSnapshot: true, versionSource: "capability-package", mergeExtensions: false },
      );
      return describe(item, listSpriteCatalog(ownerId).folders);
    });
  };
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
      // The card's update queue, shared by every writer of either library, so none drops another's change.
      return withCardUpdateQueue(ownerId, async () => {
        const row = await characters.getById(ownerId);
        if (!row) throw new Error(`[capability] wardrobe.setTags: owner ${ownerId} was not found`);
        const extensions = { ...(parseCardData(row.data).extensions ?? {}) } as Record<string, unknown>;
        // Patch the stored item in place: a package write (updateCharacterExtensions) stores the wardrobe without
        // normalising it, so the other items and fields stay exactly as stored.
        // A package may have stored it as JSON text; read it the way list (normalizeWardrobeItems) does and write
        // it back as the object every other writer stores.
        const wardrobe = storedWardrobeObject(extensions.wardrobe);
        const items: unknown[] = Array.isArray(wardrobe.items) ? [...wardrobe.items] : [];
        // The first readable item with that id, the one normalizeWardrobeItems (and so list) shows.
        const index = items.findIndex((raw) => wardrobeItemSchema.safeParse(raw).data?.id === itemId);
        if (index < 0) throw new Error(`[capability] wardrobe.setTags: item ${itemId} was not found`);
        const { tags: storedTags, triggerTags: storedTriggers, ...rest } = items[index] as Record<string, unknown>;
        // Keywords (1.843) stay a subset of the tags, on Forms too since 1.85x (#10255); without new ones the stored
        // ones follow their tag.
        const triggers = wardrobeTriggerSubset(next, normalizeWardrobeTags(wantedTriggers ?? storedTriggers));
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
    async addItem(ownerId: string, item: Parameters<NonNullable<CapabilityWardrobeHost["addItem"]>>[1]) {
      const fields = itemFields(item, "addItem");
      if (typeof fields.name !== "string" || !fields.name.trim()) {
        throw new Error("[capability] wardrobe.addItem: an item needs a name");
      }
      if (fields.mode === undefined) throw new Error('[capability] wardrobe.addItem: kind must be "outfit" or "form"');
      return writeItems(ownerId, "addItem", (before) => ({
        ops: { add: [fields] },
        // The one id the card didn't have before.
        pick: (after) => after.find((entry) => !before.some((old) => old.id === entry.id)),
      }));
    },
    async updateItem(ownerId: string, itemId: string, changes: CapabilityWardrobeItemChanges) {
      if (typeof itemId !== "string" || !itemId.trim()) {
        throw new Error("[capability] wardrobe.updateItem: itemId must be a nonempty string");
      }
      const fields = itemFields(changes, "updateItem");
      if (Object.keys(fields).length === 0) throw new Error("[capability] wardrobe.updateItem: nothing to change");
      return writeItems(ownerId, "updateItem", (before) => {
        // By id only: Mari's ops also match a name, which an id must never fall back to.
        if (!before.some((entry) => entry.id === itemId)) {
          throw new Error(`[capability] wardrobe.updateItem: item ${itemId} was not found`);
        }
        return { ops: { update: [{ ...fields, id: itemId }] }, pick: (after) => after.find((e) => e.id === itemId) };
      });
    },
  });
}
