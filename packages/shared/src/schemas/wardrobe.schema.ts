import { z } from "zod";
import { lorebookEntryImageSchema, MAX_LOREBOOK_ENTRY_IMAGES } from "./lorebook.schema.js";

export const WARDROBE_ITEM_NAME_MAX = 60;
/** One line for pickers and the Character Tracker's `<wardrobe_options>` (#10155). */
export const WARDROBE_ITEM_DESCRIPTION_MAX = 120;
export const WARDROBE_ITEMS_MAX = 100;
export const WARDROBE_MODES = ["outfit", "transformation"] as const;
export type WardrobeMode = (typeof WARDROBE_MODES)[number];

/** Cuts at the cap without leaving half an emoji: a cut that would end on a high surrogate stops one unit earlier. */
function cutDescription(value: string): string {
  if (value.length <= WARDROBE_ITEM_DESCRIPTION_MAX) return value;
  const last = value.charCodeAt(WARDROBE_ITEM_DESCRIPTION_MAX - 1);
  const end = last >= 0xd800 && last < 0xdc00 ? WARDROBE_ITEM_DESCRIPTION_MAX - 1 : WARDROBE_ITEM_DESCRIPTION_MAX;
  return value.slice(0, end);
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
  /**
   * A one-line summary (#10155), shown in Chat Settings and sent to the Character Tracker instead of the prose. Never
   * part of the story prompt. Lenient: cut, not rejected; not trimmed, so typing a space in the editor keeps it.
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
