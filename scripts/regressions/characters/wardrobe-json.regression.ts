// #10416: JSON wardrobe import and export (Marinara format, Slurp format, card JSON, and generic LLM JSON).
import assert from "node:assert/strict";
import {
  buildWardrobeJsonExport,
  mergeImportedWardrobeItems,
  parseWardrobeJsonImport,
  SLURP_WARDROBE_JSON_FORMAT,
  WARDROBE_ITEMS_MAX,
  type WardrobeExportImage,
  type WardrobeItem,
} from "../../../packages/shared/src/index.js";

const pngDataUrl =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

// 1. Marinara round-trip: portable fields survive, local id / spriteFolderId / server image paths are omitted unless embedded.
const sourceItems: WardrobeItem[] = [
  {
    id: "item-1",
    name: "Café date",
    mode: "outfit",
    description: "cream cardigan and pleated skirt",
    prose: "Cream knit cardigan over a pleated navy skirt.",
    tags: ["date", "everyday"],
    triggerTags: ["date"],
    default: true,
    imageTags: "cream cardigan, pleated skirt",
    imageNegativeTags: "jacket",
    imageTagsEnabled: true,
    spriteFolderId: "folder-local-1",
    images: [{ path: "/api/lorebooks/entry-images/local.png", caption: "front", asAvatar: true }],
  },
  {
    id: "item-2",
    name: "Wolf",
    mode: "transformation",
    prose: "A large silver wolf.",
    tags: ["beast"],
    triggerTags: ["wolf"], // not in tags -> stripped by normalizeWardrobeItems
    imageTags: "silver wolf",
    imageTagsEnabled: false,
  },
];

const exportedPlain = buildWardrobeJsonExport(sourceItems);
assert.equal(exportedPlain.wardrobe.items.length, 2);
assert.equal("id" in exportedPlain.wardrobe.items[0]!, false);
assert.equal("spriteFolderId" in exportedPlain.wardrobe.items[0]!, false);
assert.equal(exportedPlain.wardrobe.items[0]!.images, undefined, "server image paths are omitted by default");
assert.equal(exportedPlain.wardrobe.items[1]!.triggerTags, undefined, "triggerTags outside tags are stripped");

const reparsedPlain = parseWardrobeJsonImport(JSON.stringify(exportedPlain));
assert.equal(reparsedPlain.source, "marinara");
assert.equal(reparsedPlain.skipped, 0);
assert.equal(reparsedPlain.items.length, 2);
assert.deepEqual(reparsedPlain.items[0], {
  name: "Café date",
  mode: "outfit",
  prose: "Cream knit cardigan over a pleated navy skirt.",
  description: "cream cardigan and pleated skirt",
  tags: ["date", "everyday"],
  triggerTags: ["date"],
  default: true,
  imageTags: "cream cardigan, pleated skirt",
  imageNegativeTags: "jacket",
  imageTagsEnabled: true,
});
assert.deepEqual(reparsedPlain.items[1], {
  name: "Wolf",
  mode: "transformation",
  prose: "A large silver wolf.",
  tags: ["beast"],
  imageTags: "silver wolf",
  imageTagsEnabled: false,
});

// 2. Export with embedded images preserves avatar/reference metadata and validates data URLs on import.
const embedded = new Map<string, WardrobeExportImage[]>([
  [
    "item-1",
    [
      {
        dataUrl: pngDataUrl,
        caption: "Front view",
        asAvatar: true,
        avatarCrop: { srcX: 0.1, srcY: 0.1, srcWidth: 0.6, srcHeight: 0.6 },
        outfitOnly: true,
      },
    ],
  ],
]);
const exportedWithImages = buildWardrobeJsonExport(sourceItems, embedded);
const reparsedWithImages = parseWardrobeJsonImport(JSON.stringify(exportedWithImages));
assert.deepEqual(reparsedWithImages.items[0]?.images, [
  {
    dataUrl: pngDataUrl,
    caption: "Front view",
    asAvatar: true,
    avatarCrop: { srcX: 0.1, srcY: 0.1, srcWidth: 0.6, srcHeight: 0.6 },
    outfitOnly: true,
  },
]);

// Non-data-URL image paths in untrusted JSON are dropped rather than accepted.
const untrustedImages = parseWardrobeJsonImport(
  JSON.stringify({
    items: [
      {
        name: "Sneaky",
        mode: "outfit",
        prose: "Hoodie",
        images: [
          { dataUrl: "https://example.com/evil.png", caption: "no" },
          { dataUrl: "javascript:alert(1)", caption: "no" },
          { dataUrl: pngDataUrl, caption: "yes" },
        ],
      },
    ],
  }),
);
assert.equal(untrustedImages.items[0]?.images?.length, 1);
assert.equal(untrustedImages.items[0]?.images?.[0]?.caption, "yes");

// 3. Slurp wardrobe JSON mapping:
// - summary -> description, description -> prose, tags -> imageTags (enabled)
// - only summary -> duplicated into description AND prose
// - only description -> prose only
const slurpJson = JSON.stringify({
  format: SLURP_WARDROBE_JSON_FORMAT,
  version: 1,
  looks: [
    {
      name: "Home Loungewear",
      summary: "Tight white tank, micro-shorts, beige haramaki.",
      description: "A tight, low-cut white tank top paired with micro-shorts and a beige haramaki.",
      tags: ["tank top", "micro-shorts", "haramaki"],
      suitability: "both",
      enabled: true,
    },
    {
      name: "Summary Only",
      summary: "Oversized hoodie and socks.",
      tags: ["hoodie"],
    },
    {
      name: "Prose Only",
      description: "A tailored black blazer over a crisp white shirt.",
    },
  ],
});
const parsedSlurp = parseWardrobeJsonImport(slurpJson);
assert.equal(parsedSlurp.source, "slurp");
assert.equal(parsedSlurp.skipped, 0);
assert.equal(parsedSlurp.items.length, 3);
assert.deepEqual(parsedSlurp.items[0], {
  name: "Home Loungewear",
  mode: "outfit",
  description: "Tight white tank, micro-shorts, beige haramaki.",
  prose: "A tight, low-cut white tank top paired with micro-shorts and a beige haramaki.",
  imageTags: "tank top, micro-shorts, haramaki",
  imageTagsEnabled: true,
});
assert.deepEqual(parsedSlurp.items[1], {
  name: "Summary Only",
  mode: "outfit",
  description: "Oversized hoodie and socks.",
  prose: "Oversized hoodie and socks.",
  imageTags: "hoodie",
  imageTagsEnabled: true,
});
assert.deepEqual(parsedSlurp.items[2], {
  name: "Prose Only",
  mode: "outfit",
  prose: "A tailored black blazer over a crisp white shirt.",
});

// 4. Character card JSON (V2 `data.extensions.wardrobe.items`) and generic bare array / single object.
const cardJson = parseWardrobeJsonImport(
  JSON.stringify({
    spec: "chara_card_v2",
    data: {
      name: "Jayden",
      extensions: {
        wardrobe: {
          items: [{ id: "old", name: "Pikachu hoodie", mode: "outfit", prose: "Yellow fleece hoodie." }],
        },
      },
    },
  }),
);
assert.equal(cardJson.source, "card");
assert.equal(cardJson.items.length, 1);
assert.equal(cardJson.items[0]?.name, "Pikachu hoodie");

const nativeCardJson = parseWardrobeJsonImport(
  JSON.stringify({
    type: "marinara_character",
    version: 1,
    data: {
      spec: "chara_card_v2",
      data: {
        name: "Jayden",
        extensions: {
          wardrobe: {
            items: [{ id: "old", name: "Anniversary dress", mode: "outfit", prose: "Red silk dress." }],
          },
        },
      },
    },
  }),
);
assert.equal(nativeCardJson.source, "card");
assert.equal(nativeCardJson.items.length, 1);
assert.equal(nativeCardJson.items[0]?.name, "Anniversary dress");

const bareArray = parseWardrobeJsonImport(
  JSON.stringify([
    { name: "Dragon", mode: "form", prose: "Scaled red dragon.", tags: "winged, fire" },
    { name: "LLM Outfit", description: "A flowing emerald silk evening gown with gold embroidery." },
    { name: "Spirit Form", mode: "transformation", summary: "Translucent silver spirit." },
    { default: true },
    { name: "Real Default", mode: "outfit", prose: "Hoodie.", default: true },
    "not an object",
    {},
  ]),
);
assert.equal(bareArray.source, "generic");
assert.equal(bareArray.items.length, 4);
assert.equal(bareArray.skipped, 3);
assert.equal(bareArray.items[0]?.mode, "transformation");
assert.deepEqual(bareArray.items[0]?.tags, ["winged", "fire"]);
assert.equal(bareArray.items[1]?.prose, "A flowing emerald silk evening gown with gold embroidery.");
assert.equal(bareArray.items[1]?.description, undefined);
assert.equal(bareArray.items[2]?.mode, "transformation", "explicit mode is kept even when summary is used");
assert.equal(bareArray.items[2]?.prose, "Translucent silver spirit.");
assert.equal(bareArray.items[3]?.default, true, "skipped empty default entry does not consume default slot");

const singleObject = parseWardrobeJsonImport(JSON.stringify({ name: "Raincoat", prose: "Yellow slicker." }));
assert.equal(singleObject.items.length, 1);
assert.equal(singleObject.items[0]?.name, "Raincoat");

// 5. Invalid JSON and unrecognized objects report structured errors.
assert.equal(parseWardrobeJsonImport("{not valid").error, "invalid_json");
assert.equal(parseWardrobeJsonImport('{"foo": 123}').error, "unrecognized_format");

// 6. Merge helper: append keeps existing default and enforces 100-item cap; replace swaps list.
const existing: WardrobeItem[] = [
  { id: "e1", name: "Existing Default", mode: "outfit", prose: "Jeans.", default: true },
];
const incoming: WardrobeItem[] = [
  { id: "n1", name: "Imported Default", mode: "outfit", prose: "Dress.", default: true },
  { id: "n2", name: "Imported Two", mode: "outfit", prose: "Coat." },
];
const appended = mergeImportedWardrobeItems(existing, incoming, "append");
assert.equal(appended.droppedForCap, 0);
assert.equal(appended.items.length, 3);
assert.equal(appended.items[0]?.default, true, "existing default stays");
assert.equal(appended.items[1]?.default, undefined, "incoming default yields when appending");

const replaced = mergeImportedWardrobeItems(existing, incoming, "replace");
assert.equal(replaced.items.length, 2);
assert.equal(replaced.items[0]?.id, "n1");
assert.equal(replaced.items[0]?.default, true);

const overflow = Array.from({ length: WARDROBE_ITEMS_MAX + 5 }, (_, i) => ({
  id: `i-${i}`,
  name: `Look ${i}`,
  mode: "outfit" as const,
  prose: "Text",
}));
const cappedMerge = mergeImportedWardrobeItems([], overflow, "replace");
assert.equal(cappedMerge.items.length, WARDROBE_ITEMS_MAX);
assert.equal(cappedMerge.droppedForCap, 5);

console.log("wardrobe-json.regression.ts passed");
