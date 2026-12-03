import type { LorebookEntryImage } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import {
  decodeLorebookImages,
  discardImportedLorebookImages,
  embedCharacterBookImages,
  embedLorebookImages,
  LOREBOOK_EXPORT_IMAGE_MAX_BYTES,
  saveDecodedLorebookImages,
} from "./lorebook-images.js";

/**
 * Wardrobe item reference pictures (#10096) live in the lorebook entry picture store and share its shape, limits and
 * export form. These helpers carry them across a card export and import like `embedCharacterBookImages` does for the
 * embedded lorebook.
 */

type CardData = Record<string, any>;
type Decoded = Awaited<ReturnType<typeof decodeLorebookImages>>;

function wardrobeItems(data: CardData): Array<Record<string, unknown>> | null {
  const items = data?.extensions?.wardrobe?.items;
  return Array.isArray(items) ? items : null;
}

/** Export: each wardrobe item's pictures become `{ dataUrl, caption }`; a missing file is skipped. */
export async function embedWardrobeImages<T extends CardData>(
  data: T,
  exportBudget = { remainingBytes: LOREBOOK_EXPORT_IMAGE_MAX_BYTES },
): Promise<T> {
  const items = wardrobeItems(data);
  if (!items?.some((item) => Array.isArray(item?.images) && item.images.length > 0)) return data;
  const portable = [];
  for (const item of items) {
    if (!Array.isArray(item?.images) || item.images.length === 0) {
      portable.push(item);
      continue;
    }
    const [embedded] = await embedLorebookImages([{ name: item.name, images: item.images }], exportBudget);
    portable.push({ ...item, images: embedded!.images });
  }
  const extensions = data.extensions as CardData;
  return { ...data, extensions: { ...extensions, wardrobe: { ...extensions.wardrobe, items: portable } } };
}

/** Every picture a card export carries: the embedded lorebook's and the wardrobe's, against one budget. */
export async function embedCardReferenceImages<T extends CardData>(
  data: T,
  exportBudget = { remainingBytes: LOREBOOK_EXPORT_IMAGE_MAX_BYTES },
): Promise<T> {
  return embedWardrobeImages(await embedCharacterBookImages(data, exportBudget), exportBudget);
}

export interface RestoredWardrobeImages {
  saved: LorebookEntryImage[][];
  decoded: Decoded[];
}

/**
 * Import: writes each wardrobe item's embedded pictures (`{ dataUrl, caption }`) to the store and replaces them with
 * local paths, in place on `data` (the object holding `extensions`). Runs before the card is parsed, because the
 * schema keeps only local paths. A path from another installation, or an item whose pictures don't decode, loses its
 * pictures alone; the import goes on. Pass the result to `discardRestoredWardrobeImages` if the import then fails.
 */
export async function restoreWardrobeImages(data: CardData | null | undefined): Promise<RestoredWardrobeImages> {
  const restored: RestoredWardrobeImages = { saved: [], decoded: [] };
  const items = data ? wardrobeItems(data) : null;
  if (!items) return restored;
  try {
    for (const item of items) {
      if (!item || typeof item !== "object" || !("images" in item)) continue;
      let decoded: Decoded = [];
      try {
        const embedded = Array.isArray(item.images)
          ? item.images.filter((image) => image && typeof image === "object" && "dataUrl" in image)
          : [];
        decoded = await decodeLorebookImages(embedded);
      } catch (error) {
        logger.warn(
          error,
          "[wardrobe] Skipping the reference pictures of imported wardrobe item %s",
          String(item.name),
        );
      }
      const saved = await saveDecodedLorebookImages(decoded);
      restored.decoded.push(decoded);
      restored.saved.push(saved);
      if (saved.length) item.images = saved;
      else delete item.images;
    }
  } catch (error) {
    await discardRestoredWardrobeImages(restored);
    throw error;
  }
  return restored;
}

/** Rolls back the pictures `restoreWardrobeImages` wrote, for an import that failed after it. */
export async function discardRestoredWardrobeImages(restored: RestoredWardrobeImages): Promise<void> {
  await discardImportedLorebookImages(restored.saved, restored.decoded);
}
