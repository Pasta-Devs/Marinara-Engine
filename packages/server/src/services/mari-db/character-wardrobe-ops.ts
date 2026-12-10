/**
 * #10212: Professor Mari reads and edits a card's Wardrobe (`data.extensions.wardrobe`) item by item through
 * `character.wardrobe.get|update`, the way `character.onboarding.update` edits questions with `questionOps`.
 * `character.update` can only replace the whole list, so a one-outfit fix meant resending every item, and a
 * weaker model on a big wardrobe drops or garbles the ones it only meant to copy.
 */
import { describeReceived } from "./tool-error.js";
import {
  normalizeWardrobeItems,
  WARDROBE_ITEM_DESCRIPTION_MAX,
  WARDROBE_ITEMS_MAX,
  wardrobeItemSchema,
  wardrobeTriggerSubset,
  type WardrobeItem,
} from "@marinara-engine/shared";

type Row = Record<string, unknown>;

const isRecord = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value);

const ITEM_KEYS = Object.keys(wardrobeItemSchema.shape);
const OP_KEYS = ["add", "update", "remove", "after"];

function storedWardrobe(data: Row): Row {
  const extensions = isRecord(data.extensions) ? data.extensions : {};
  return isRecord(extensions.wardrobe) ? extensions.wardrobe : {};
}

/** `character.wardrobe.get` output: every item as the app reads it, pictures as a count (they can't be re-sent). */
export function describeCharacterWardrobe(data: Row) {
  const wardrobe = storedWardrobe(data);
  const items = normalizeWardrobeItems(wardrobe);
  const stored = Array.isArray(wardrobe.items) ? wardrobe.items.length : 0;
  return {
    items: items.map(({ images, ...item }) => ({ ...item, ...(images?.length ? { pictures: images.length } : {}) })),
    count: items.length,
    max: WARDROBE_ITEMS_MAX,
    ...(stored > items.length
      ? {
          note: `${stored - items.length} stored item(s) are unreadable (no id, name or mode, or a repeated id) and are not shown; the app doesn't show them either.`,
        }
      : {}),
  };
}

type Entry = { raw: unknown; item: WardrobeItem | null };

const label = (item: WardrobeItem) => `"${item.name}" (${item.id})`;

function parseItem(candidate: Row, what: string): WardrobeItem {
  const parsed = wardrobeItemSchema.safeParse(candidate);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(
      `Wardrobe not saved: ${what} is invalid (${issue?.path.join(".") || "item"}: ${issue?.message ?? "invalid"}). An item needs a name and a mode of "outfit" or "transformation".`,
    );
  }
  return parsed.data;
}

function assertItemKeys(value: unknown, what: string): asserts value is Row {
  if (!isRecord(value)) throw new Error(`Wardrobe not saved: ${what} must be an object.`);
  // character.wardrobe.get reports pictures as a count; an item echoed back from it carries that key.
  delete value.pictures;
  const unknown = Object.keys(value).filter((key) => !ITEM_KEYS.includes(key));
  if (unknown.length > 0) {
    throw new Error(
      `Wardrobe not saved: unknown item key(s) ${unknown.join(", ")} in ${what}. Item keys: ${ITEM_KEYS.join(", ")}.`,
    );
  }
}

/** An id made from the name: lowercase words joined by dashes, unique on the card. */
function idFromName(name: string, taken: Set<string>): string {
  const base =
    name
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "item";
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** Notices for what a sent item loses on the way in: a cut description, keywords that aren't tags. */
function itemNotices(sent: Row, item: WardrobeItem): string[] {
  const notices: string[] = [];
  if (typeof sent.description === "string" && sent.description.trim().length > WARDROBE_ITEM_DESCRIPTION_MAX) {
    notices.push(`${label(item)}: description is cut to ${WARDROBE_ITEM_DESCRIPTION_MAX} characters.`);
  }
  if (Array.isArray(sent.triggerTags)) {
    const kept = wardrobeTriggerSubset(item.tags, item.triggerTags);
    const keptLower = new Set(kept.map((tag) => tag.toLocaleLowerCase()));
    const dropped = sent.triggerTags.filter(
      (tag) => typeof tag === "string" && tag.trim() && !keptLower.has(tag.trim().toLocaleLowerCase()),
    );
    if (dropped.length > 0) {
      notices.push(
        `${label(item)}: triggerTags ${dropped.join(", ")} are dropped, because they aren't among its tags. Add them to tags too.`,
      );
    }
  }
  return notices;
}

/** The stored form of an added or changed item: parsed, keywords narrowed to its tags (#10255: Forms too), default only on outfits. */
function storedForm(item: WardrobeItem): WardrobeItem {
  const out: WardrobeItem = { ...item };
  const triggers = wardrobeTriggerSubset(out.tags, out.triggerTags);
  if (triggers.length) out.triggerTags = triggers;
  else delete out.triggerTags;
  if (out.default !== true || out.mode !== "outfit") delete out.default;
  return out;
}

export type WardrobeUpdateAction = "character.wardrobe.update" | "persona.wardrobe.update";

/**
 * The refusal for a call without a usable `itemOps`. It names the action she called and shows one whole call to copy:
 * DeepSeek 4.1 Flash sent `persona.wardrobe.update` four times with only `personaId` and `reason`, filling unrelated
 * fields with placeholders, and a message naming `character.wardrobe.update` with only the op shape didn't move her.
 */
function missingItemOpsError(action: WardrobeUpdateAction, itemOps: unknown): Error {
  const idKey = action === "persona.wardrobe.update" ? "personaId" : "characterId";
  const what =
    itemOps === undefined
      ? "itemOps is missing"
      : typeof itemOps === "string"
        ? "itemOps must be a JSON object, not a string"
        : "itemOps must be an object";
  const example = JSON.stringify({
    action,
    [idKey]: "<id>",
    itemOps: {
      add: [
        {
          name: "Volleyball kit",
          mode: "outfit",
          description: "team jersey, knee pads",
          prose: "A blue team jersey, black shorts and knee pads.",
        },
      ],
    },
    reason: "Adds a volleyball outfit",
    apply: true,
  });
  return new Error(
    `${action}: ${what} (${describeReceived(itemOps)}), so nothing was saved. itemOps holds the item changes, next to ${idKey}: {"add":[whole items],"update":[partial items with id or name],"remove":[ids or names],"after":"id or name"}. Example: ${example}`,
  );
}

/**
 * `character.wardrobe.update` (and `persona.wardrobe.update`): applies `itemOps` ({ add, update, remove, after }) to
 * the stored wardrobe. Items it doesn't touch are kept exactly as stored. Throws with a message she can fix and retry;
 * nothing is saved then. `action` is the name she called, for that message.
 */
export function buildWardrobeUpdate(
  data: Row,
  itemOps: unknown,
  action: WardrobeUpdateAction = "character.wardrobe.update",
): { wardrobe: Row; counts: { added: number; updated: number; removed: number }; notices: string[] } {
  if (!isRecord(itemOps)) throw missingItemOpsError(action, itemOps);
  const unknownOps = Object.keys(itemOps).filter((key) => !OP_KEYS.includes(key));
  if (unknownOps.length > 0)
    throw new Error(`itemOps accepts add, update, remove and after (got ${unknownOps.join(", ")}).`);
  for (const key of ["add", "update", "remove"]) {
    if (itemOps[key] !== undefined && !Array.isArray(itemOps[key])) throw new Error(`itemOps.${key} must be an array.`);
  }
  const adds = (itemOps.add ?? []) as unknown[];
  const updates = (itemOps.update ?? []) as unknown[];
  const removes = (itemOps.remove ?? []) as unknown[];
  if (adds.length + updates.length + removes.length === 0) {
    throw new Error("itemOps has nothing to do: send at least one add, update or remove.");
  }
  if (itemOps.after !== undefined && adds.length === 0)
    throw new Error("itemOps.after places an add batch; send add too.");

  const wardrobe = storedWardrobe(data);
  // Untouched items keep their stored form (raw), so an edit to one outfit can't reshape another.
  const entries: Entry[] = (Array.isArray(wardrobe.items) ? wardrobe.items : []).map((raw) => {
    const parsed = wardrobeItemSchema.safeParse(raw);
    return { raw, item: parsed.success ? parsed.data : null };
  });
  const counts = { added: 0, updated: 0, removed: 0 };
  const notices: string[] = [];
  const readable = () => entries.filter((entry): entry is { raw: unknown; item: WardrobeItem } => entry.item !== null);
  // `nameOnly`: an update's explicit `name` never matches another item's id (CodeRabbit on #10214).
  const find = (selector: unknown, nameOnly = false): number => {
    if (typeof selector !== "string" || !selector.trim()) {
      throw new Error("An item selector must be a nonempty id or name.");
    }
    const wanted = selector.trim();
    const items = readable();
    const byId = nameOnly ? [] : items.filter((entry) => entry.item.id === wanted);
    const matches = byId.length
      ? byId
      : items.filter((entry) => entry.item.name.toLocaleLowerCase() === wanted.toLocaleLowerCase());
    if (matches.length !== 1) {
      throw new Error(
        `Wardrobe not saved: ${matches.length ? "more than one" : "no"} item matches "${wanted}". Items: ${
          items.map((entry) => label(entry.item)).join(", ") || "none"
        }.${matches.length ? " Use the id." : ""}`,
      );
    }
    return entries.indexOf(matches[0]!);
  };
  // Ids that claimed the default, in order. The last one still on the card wins (CodeRabbit on #10214: a claim
  // removed later in the same call must not leave two defaults).
  const defaultClaims: string[] = [];
  // Only an item sent with default: true claims it; one that merely keeps a stored default doesn't take it back.
  const markDefault = (sent: Row, item: WardrobeItem) => {
    if (sent.default !== true) return;
    if (item.mode !== "outfit")
      throw new Error(`Wardrobe not saved: ${label(item)} is a transformation; only an outfit can be the default.`);
    defaultClaims.push(item.id);
  };

  for (const update of updates) {
    assertItemKeys(update, "an update");
    const selector = update.id ?? update.name;
    if (update.id === undefined && update.name === undefined) {
      throw new Error("Wardrobe not saved: each update names its item with id (or name, when the id is unknown).");
    }
    const index = find(selector, update.id === undefined);
    const current = entries[index]!;
    // `id` only selects (ids never change: chats store them). With an id, a sent name renames the item; without
    // one, the name was the selector.
    const fields: Row = { ...update };
    delete fields.id;
    if (update.id === undefined) delete fields.name;
    // A rename needs a name, as an add does: the Tracker and keywords skip unnamed items.
    if (fields.name !== undefined && (typeof fields.name !== "string" || !fields.name.trim())) {
      throw new Error(`Wardrobe not saved: ${label(current.item!)} needs a name; leave name out to keep it.`);
    }
    const merged: Row = { ...(isRecord(current.raw) ? current.raw : {}), ...fields };
    // null clears an optional field (description, tags, spriteFolderId, …).
    for (const [key, value] of Object.entries(fields)) if (value === null) delete merged[key];
    const item = storedForm(parseItem(merged, `the update to ${label(current.item!)}`));
    // Keywords are checked as merged, so a stored keyword whose tag this update removes is reported too.
    notices.push(...itemNotices({ ...fields, triggerTags: merged.triggerTags }, item));
    // Stored keys the schema doesn't know (a newer Engine's) stay; parsing would drop them.
    const unknownStored = Object.fromEntries(
      Object.entries(isRecord(current.raw) ? current.raw : {}).filter(([key]) => !ITEM_KEYS.includes(key)),
    );
    // Pictures this update doesn't send stay as stored: parsing would drop their fields the schema doesn't know.
    const keptImages =
      fields.images === undefined &&
      isRecord(current.raw) &&
      current.raw.images !== undefined &&
      item.images !== undefined
        ? { images: current.raw.images }
        : {};
    entries[index] = { raw: { ...unknownStored, ...item, ...keptImages }, item };
    markDefault(fields, item);
    counts.updated++;
  }

  for (const selector of removes) {
    const index = find(selector);
    // A removed item's claim goes with it, so an item added under the same id doesn't inherit it.
    const removedId = entries[index]!.item!.id;
    for (let claim = defaultClaims.indexOf(removedId); claim >= 0; claim = defaultClaims.indexOf(removedId)) {
      defaultClaims.splice(claim, 1);
    }
    entries.splice(index, 1);
    counts.removed++;
  }

  const taken = new Set(readable().map((entry) => entry.item.id));
  const added: Entry[] = [];
  for (const add of adds) {
    assertItemKeys(add, "an added item");
    if (typeof add.name !== "string" || !add.name.trim())
      throw new Error("Wardrobe not saved: an added item needs a name.");
    const id = typeof add.id === "string" && add.id.trim() ? add.id.trim() : idFromName(add.name, taken);
    if (taken.has(id)) {
      throw new Error(
        `Wardrobe not saved: an item with id "${id}" already exists. Change it with update, or pick another id.`,
      );
    }
    taken.add(id);
    const item = storedForm(parseItem({ ...add, id }, `the added item "${add.name.trim()}"`));
    notices.push(...itemNotices(add, item));
    added.push({ raw: item, item });
    counts.added++;
  }
  const at = itemOps.after === undefined ? entries.length : find(itemOps.after) + 1;
  entries.splice(at, 0, ...added);
  added.forEach((entry, offset) => markDefault(adds[offset] as Row, entry.item!));

  // A claim counts only while its item is still on the card and still the default (a later update in the same call
  // can clear the flag or make it a transformation).
  const keepId = [...defaultClaims]
    .reverse()
    .find((id) => readable().some((entry) => entry.item.id === id && entry.item.default === true));
  const keep = keepId === undefined ? -1 : entries.findIndex((entry) => entry.item?.id === keepId);
  if (keep >= 0) {
    entries.forEach((entry, index) => {
      if (index === keep || !entry.item?.default || !isRecord(entry.raw)) return;
      const { default: _cleared, ...rest } = entry.raw;
      entries[index] = { raw: rest, item: { ...entry.item, default: undefined } };
      notices.push(`${label(entry.item)} is no longer the default outfit; ${label(entries[keep]!.item!)} is.`);
    });
  }
  if (readable().length > WARDROBE_ITEMS_MAX) {
    throw new Error(`Wardrobe not saved: a card holds at most ${WARDROBE_ITEMS_MAX} items.`);
  }
  return { wardrobe: { ...wardrobe, items: entries.map((entry) => entry.raw) }, counts, notices };
}
