import { avatarCropSchema } from "../schemas/avatar-crop.schema.js";
import { MAX_LOREBOOK_ENTRY_IMAGES } from "../schemas/lorebook.schema.js";
import {
  cutWardrobeText,
  normalizeWardrobeTags,
  WARDROBE_ITEM_DESCRIPTION_MAX,
  WARDROBE_ITEM_NAME_MAX,
  WARDROBE_ITEMS_MAX,
  type WardrobeItem,
  type WardrobeMode,
} from "../schemas/wardrobe.schema.js";
import type { AvatarCrop } from "../types/avatar-crop.js";
import { normalizeWardrobeItems, wardrobeTriggerSubset } from "./wardrobe.js";

export const MARINARA_WARDROBE_JSON_FORMAT = "marinara-wardrobe";
export const MARINARA_WARDROBE_JSON_VERSION = 1;
export const SLURP_WARDROBE_JSON_FORMAT = "slurp-wardrobe";

const MARINARA_WARDROBE_SCHEMA_NOTE =
  "items[]: name (up to 60 chars), mode (outfit | transformation), description (optional 1-line summary, up to 120 chars), prose (clothing or form description), tags (optional string[]), triggerTags (optional subset of tags), default (optional true on one outfit), imageTags (optional), imageNegativeTags (optional), imageTagsEnabled (optional boolean), images (optional embedded pictures). Up to " +
  WARDROBE_ITEMS_MAX +
  " items.";

const IMAGE_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;

/** A wardrobe picture serialized inside a JSON export when "Include pictures" is enabled (#10416). */
export interface WardrobeExportImage {
  dataUrl: string;
  caption: string;
  asAvatar?: true;
  avatarCrop?: AvatarCrop;
  notReference?: true;
  outfitOnly?: true;
}

/** One portable wardrobe item in a Marinara wardrobe JSON export (#10416). */
export interface WardrobeExportItem {
  name: string;
  mode: WardrobeMode;
  prose: string;
  description?: string;
  tags?: string[];
  triggerTags?: string[];
  default?: true;
  imageTags?: string;
  imageNegativeTags?: string;
  imageTagsEnabled?: boolean;
  images?: WardrobeExportImage[];
}

/** Envelope written by Marinara Engine's wardrobe JSON export (#10416). */
export interface WardrobeJsonExport {
  format: typeof MARINARA_WARDROBE_JSON_FORMAT;
  version: typeof MARINARA_WARDROBE_JSON_VERSION;
  schema: string;
  items: WardrobeExportItem[];
}

export type WardrobeJsonImportSource = "marinara" | "slurp" | "card" | "generic";
export type ParsedWardrobeImportItem = WardrobeExportItem;

export type WardrobeJsonParseError = "invalid_json" | "unrecognized_format";

export interface WardrobeJsonParseResult {
  items: ParsedWardrobeImportItem[];
  source: WardrobeJsonImportSource;
  skipped: number;
  truncated: number;
  error?: WardrobeJsonParseError;
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function trimString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function parseTagList(value: unknown): string[] {
  if (Array.isArray(value)) return normalizeWardrobeTags(value);
  if (typeof value === "string") return normalizeWardrobeTags(value.split(","));
  return [];
}

function parseImageTagString(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (Array.isArray(value)) {
    return value
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .join(", ");
  }
  return "";
}

function parseEmbeddedImages(value: unknown): WardrobeExportImage[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result: WardrobeExportImage[] = [];
  let hasAvatar = false;
  for (const raw of value) {
    const entry = record(raw);
    if (!entry) continue;
    const dataUrl = typeof entry.dataUrl === "string" ? entry.dataUrl.trim() : "";
    if (!IMAGE_DATA_URL_RE.test(dataUrl)) continue;
    const caption = typeof entry.caption === "string" ? entry.caption.trim() : "";
    const image: WardrobeExportImage = { dataUrl, caption };
    if (entry.notReference === true) image.notReference = true;
    if (entry.outfitOnly === true) image.outfitOnly = true;
    if (entry.asAvatar === true && !hasAvatar) {
      hasAvatar = true;
      image.asAvatar = true;
      const crop = avatarCropSchema.safeParse(entry.avatarCrop);
      if (crop.success) image.avatarCrop = crop.data;
    }
    result.push(image);
    if (result.length >= MAX_LOREBOOK_ENTRY_IMAGES) break;
  }
  return result.length ? result : undefined;
}

/**
 * Serializes a card's wardrobe items into Marinara's portable JSON envelope (#10416).
 * Omits card-local `id`, `spriteFolderId`, and server `images` paths unless `embeddedImages` supplies
 * base64 data URLs for an item's pictures.
 */
export function buildWardrobeJsonExport(
  items: readonly WardrobeItem[],
  embeddedImages?: ReadonlyMap<string, WardrobeExportImage[]>,
): WardrobeJsonExport {
  const normalized = normalizeWardrobeItems({ items });
  return {
    format: MARINARA_WARDROBE_JSON_FORMAT,
    version: MARINARA_WARDROBE_JSON_VERSION,
    schema: MARINARA_WARDROBE_SCHEMA_NOTE,
    items: normalized.map((item) => {
      const exported: WardrobeExportItem = {
        name: item.name,
        mode: item.mode,
        prose: item.prose,
      };
      if (item.description) exported.description = item.description;
      if (item.tags?.length) exported.tags = [...item.tags];
      if (item.triggerTags?.length) exported.triggerTags = [...item.triggerTags];
      if (item.default === true && item.mode === "outfit") exported.default = true;
      if (item.imageTags) exported.imageTags = item.imageTags;
      if (item.imageNegativeTags) exported.imageNegativeTags = item.imageNegativeTags;
      if (item.imageTagsEnabled === true) exported.imageTagsEnabled = true;
      const images = embeddedImages?.get(item.id);
      if (images?.length) exported.images = images;
      return exported;
    }),
  };
}

function locateList(data: unknown): { list: unknown[]; source: WardrobeJsonImportSource } | null {
  if (Array.isArray(data)) return { list: data, source: "generic" };
  const obj = record(data);
  if (!obj) return null;
  if (obj.format === SLURP_WARDROBE_JSON_FORMAT && Array.isArray(obj.looks)) {
    return { list: obj.looks, source: "slurp" };
  }
  if (obj.format === MARINARA_WARDROBE_JSON_FORMAT && Array.isArray(obj.items)) {
    return { list: obj.items, source: "marinara" };
  }
  if (Array.isArray(obj.items)) return { list: obj.items, source: "marinara" };
  if (Array.isArray(obj.looks)) return { list: obj.looks, source: "slurp" };
  const nestedWardrobe = record(obj.wardrobe);
  if (nestedWardrobe && Array.isArray(nestedWardrobe.items)) {
    return { list: nestedWardrobe.items, source: "marinara" };
  }
  const directCardWardrobe = record(record(obj.extensions)?.wardrobe);
  if (directCardWardrobe && Array.isArray(directCardWardrobe.items)) {
    return { list: directCardWardrobe.items, source: "card" };
  }
  const v2CardWardrobe = record(record(record(obj.data)?.extensions)?.wardrobe);
  if (v2CardWardrobe && Array.isArray(v2CardWardrobe.items)) {
    return { list: v2CardWardrobe.items, source: "card" };
  }
  if ("name" in obj || "prose" in obj || "description" in obj || "summary" in obj) {
    return { list: [obj], source: "generic" };
  }
  return null;
}

/**
 * Parses a Marinara wardrobe export, a Slurp wardrobe export, a Marinara character card JSON,
 * a bare array of items, or a single item object (#10416). Lenient per item: invalid entries are
 * counted in `skipped` rather than failing the whole import.
 */
export function parseWardrobeJsonImport(raw: string): WardrobeJsonParseResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { items: [], source: "generic", skipped: 0, truncated: 0, error: "invalid_json" };
  }
  const located = locateList(data);
  if (!located) {
    return { items: [], source: "generic", skipped: 0, truncated: 0, error: "unrecognized_format" };
  }

  const { list, source } = located;
  const truncated = Math.max(0, list.length - WARDROBE_ITEMS_MAX);
  const capped = list.slice(0, WARDROBE_ITEMS_MAX);
  const items: ParsedWardrobeImportItem[] = [];
  let skipped = 0;
  let hasDefault = false;

  for (const rawEntry of capped) {
    const entry = record(rawEntry);
    if (!entry) {
      skipped += 1;
      continue;
    }

    const name = cutWardrobeText(trimString(entry.name), WARDROBE_ITEM_NAME_MAX).trim();
    const isSlurpEntry = source === "slurp" || (typeof entry.summary === "string" && entry.prose === undefined);

    let mode: WardrobeMode = "outfit";
    let prose = "";
    let description: string | undefined;
    let tags: string[] = [];
    let triggerTags: string[] = [];
    let imageTags = "";
    let imageNegativeTags = "";
    let imageTagsEnabled: boolean | undefined;
    let isDefault: true | undefined;
    let images: WardrobeExportImage[] | undefined;

    if (isSlurpEntry) {
      // Slurp look shape: summary -> 1-line description, description ("Exact visual description") -> prose,
      // tags -> imageTags. If only summary exists, duplicate it into both description and prose.
      const summary = trimString(entry.summary);
      const visual = trimString(entry.description);
      if (summary && visual) {
        description = cutWardrobeText(summary, WARDROBE_ITEM_DESCRIPTION_MAX);
        prose = visual;
      } else if (summary) {
        description = cutWardrobeText(summary, WARDROBE_ITEM_DESCRIPTION_MAX);
        prose = summary;
      } else if (visual) {
        prose = visual;
      }
      const slurpTags = parseTagList(entry.tags);
      if (slurpTags.length) {
        imageTags = slurpTags.join(", ");
        imageTagsEnabled = true;
      }
    } else {
      const rawMode = trimString(entry.mode).toLowerCase();
      mode = rawMode === "transformation" || rawMode === "form" ? "transformation" : "outfit";
      const hasProse = typeof entry.prose === "string";
      const rawProse = trimString(entry.prose);
      const rawDescription = trimString(entry.description);
      const rawSummary = trimString(entry.summary);

      if (hasProse) {
        prose = rawProse;
        const summaryText = rawDescription || rawSummary;
        if (summaryText) description = cutWardrobeText(summaryText, WARDROBE_ITEM_DESCRIPTION_MAX);
      } else if (rawDescription) {
        prose = rawDescription;
        if (rawSummary) description = cutWardrobeText(rawSummary, WARDROBE_ITEM_DESCRIPTION_MAX);
      } else if (rawSummary) {
        prose = rawSummary;
        description = cutWardrobeText(rawSummary, WARDROBE_ITEM_DESCRIPTION_MAX);
      }

      tags = parseTagList(entry.tags);
      triggerTags = wardrobeTriggerSubset(tags, parseTagList(entry.triggerTags));
      imageTags = parseImageTagString(entry.imageTags);
      imageNegativeTags = parseImageTagString(entry.imageNegativeTags);
      if (typeof entry.imageTagsEnabled === "boolean") {
        imageTagsEnabled = entry.imageTagsEnabled;
      } else if (imageTags || imageNegativeTags) {
        imageTagsEnabled = true;
      }
      if (entry.default === true && mode === "outfit" && !hasDefault) {
        hasDefault = true;
        isDefault = true;
      }
      images = parseEmbeddedImages(entry.images);
    }

    if (!name && !prose && !description && !imageTags && !imageNegativeTags && !images?.length) {
      skipped += 1;
      continue;
    }

    const item: ParsedWardrobeImportItem = { name, mode, prose };
    if (description) item.description = description;
    if (tags.length) item.tags = tags;
    if (triggerTags.length) item.triggerTags = triggerTags;
    if (isDefault) item.default = true;
    if (imageTags) item.imageTags = imageTags;
    if (imageNegativeTags) item.imageNegativeTags = imageNegativeTags;
    if (imageTagsEnabled !== undefined) item.imageTagsEnabled = imageTagsEnabled;
    if (images?.length) item.images = images;
    items.push(item);
  }

  return { items, source, skipped, truncated };
}

/** Merges imported wardrobe items into the current list, enforcing the 100-item cap and single default outfit. */
export function mergeImportedWardrobeItems(
  existing: readonly WardrobeItem[],
  incoming: readonly WardrobeItem[],
  mode: "append" | "replace",
): { items: WardrobeItem[]; droppedForCap: number } {
  const combined = mode === "replace" ? [...incoming] : [...existing, ...incoming];
  const items = normalizeWardrobeItems({ items: combined });
  const droppedForCap = Math.max(0, combined.length - WARDROBE_ITEMS_MAX);
  return { items, droppedForCap };
}
