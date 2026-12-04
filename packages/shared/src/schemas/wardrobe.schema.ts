import { z } from "zod";
import { lorebookEntryImageSchema, MAX_LOREBOOK_ENTRY_IMAGES } from "./lorebook.schema.js";

export const WARDROBE_ITEM_NAME_MAX = 60;
/** One line for pickers and the Character Tracker's `<wardrobe_options>` (#10155). */
export const WARDROBE_ITEM_DESCRIPTION_MAX = 120;
export const WARDROBE_ITEMS_MAX = 100;
export const WARDROBE_MODES = ["outfit", "transformation"] as const;
export const WARDROBE_TAG_MAX = 40;
export const WARDROBE_TAGS_MAX = 20;

/** Cuts at `max` UTF-16 units without leaving half an emoji: a cut that would end on a high surrogate stops one earlier. */
export function cutWardrobeText(value: string, max: number): string {
  if (value.length <= max) return value;
  const last = value.charCodeAt(max - 1);
  return value.slice(0, last >= 0xd800 && last < 0xdc00 ? max - 1 : max);
}

/**
 * A wardrobe item's tags (#10142): for sorting and for packages, never sent to a model. Strings only, trimmed and cut
 * to WARDROBE_TAG_MAX, empty ones dropped, duplicates dropped ignoring case (the first spelling stays), at most
 * WARDROBE_TAGS_MAX. Anything that is not an array gives no tags.
 */
export function normalizeWardrobeTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const tag = cutWardrobeText(entry.trim(), WARDROBE_TAG_MAX).trim();
    const key = tag.toLocaleLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
    if (tags.length >= WARDROBE_TAGS_MAX) break;
  }
  return tags;
}
export type WardrobeMode = (typeof WARDROBE_MODES)[number];

function cutDescription(value: string): string {
  return cutWardrobeText(value, WARDROBE_ITEM_DESCRIPTION_MAX);
}

/**
 * One wardrobe entry on a character or persona card (`extensions.wardrobe.items`, #10061).
 * An outfit adds to Appearance while a chat wears it; a transformation replaces Appearance.
 * The image fields mirror the card's Appearance image tags and their checkmark.
 */
export const wardrobeItemSchema = z.object({
  id: z.string().trim().min(1),
  /** Lenient like alternative labels: an over-long imported name is cut, not rejected. */
  name: z.string().transform((name) => name.trim().slice(0, WARDROBE_ITEM_NAME_MAX).trim()),
  mode: z.enum(WARDROBE_MODES),
  prose: z.string().default(""),
  /** Sorting tags (#10142), never sent to a model. Lenient: a bad value drops the tags, not the item. */
  tags: z.preprocess((value) => {
    const tags = normalizeWardrobeTags(value);
    return tags.length ? tags : undefined;
  }, z.array(z.string()).optional()),
  /**
   * The tags that work as keywords (#10176): when a recent message names one, `<current_wardrobe>` reminds the narrator
   * that the character owns this outfit or Form (#10255). A subset of `tags`; `normalizeWardrobeItems` drops the rest.
   */
  triggerTags: z.preprocess((value) => {
    const tags = normalizeWardrobeTags(value);
    return tags.length ? tags : undefined;
  }, z.array(z.string()).optional()),
  /**
   * A one-line summary (#10155), shown in Chat Settings and sent to the Character Tracker instead of the prose. Never
   * part of the story prompt, except as a keyword hint (#10176). Lenient: cut, not rejected; not trimmed, so typing a space in the editor keeps it.
   */
  description: z.preprocess(
    (value) => (typeof value === "string" && value ? cutDescription(value) : undefined),
    z.string().optional(),
  ),
  /**
   * The soft default outfit (#10170): worn while a chat picks no outfit, quietly (no `<current_wardrobe>` line).
   * Outfits only, one per card; `normalizeWardrobeItems` drops the mark everywhere else. Lenient: a bad value drops it.
   */
  default: z.boolean().optional().catch(undefined),
  imageTags: z.string().optional(),
  imageNegativeTags: z.string().optional(),
  imageTagsEnabled: z.boolean().optional(),
  /**
   * A folder from the owner's sprite catalog (#10076). While this item is worn, sprite pickers use that folder first.
   * Lenient: a malformed value drops the link, not the item. A folder that no longer exists means no folder.
   */
  spriteFolderId: z.string().trim().min(1).optional().catch(undefined),
  /**
   * Reference pictures for image generation (#10096), in the lorebook entry picture store and shape. An Outfit's go
   * along with the avatar / Character Sheet reference, a Form's replace it. Lenient per picture: a bad path drops alone.
   */
  images: z.preprocess((value) => {
    if (!Array.isArray(value)) return undefined;
    const kept = value.flatMap((image) => {
      const parsed = lorebookEntryImageSchema.safeParse(image);
      return parsed.success ? [parsed.data] : [];
    });
    return kept.length ? kept.slice(0, MAX_LOREBOOK_ENTRY_IMAGES) : undefined;
  }, z.array(lorebookEntryImageSchema).max(MAX_LOREBOOK_ENTRY_IMAGES).optional()),
});

export type WardrobeItem = z.infer<typeof wardrobeItemSchema>;

/** The card's wardrobe. A chat that picks no outfit wears the default outfit if one is marked, else the card as written. */
export const wardrobeSchema = z.object({
  items: z.array(wardrobeItemSchema).max(WARDROBE_ITEMS_MAX),
});

export type Wardrobe = z.infer<typeof wardrobeSchema>;

/** What one chat has picked for one character or persona. Stored on the chat, never on the card. */
export const wardrobePickSchema = z.object({
  formId: z.string().trim().min(1).optional(),
  outfitId: z.string().trim().min(1).optional(),
  /**
   * No outfit, not even the card's default (#10170): the card's Appearance as written. Only meaningful without
   * `outfitId`; lenient, a bad value drops it.
   */
  outfitOff: z.literal(true).optional().catch(undefined),
});

export type WardrobePick = z.infer<typeof wardrobePickSchema>;
