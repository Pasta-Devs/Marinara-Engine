// #10170: one outfit per card can be the soft default. A chat that picks no outfit wears it like a picked one
// (Appearance, {{outfit}}, image tags, sprites, reference pictures, the tracker's options), but quietly: no
// <current_wardrobe> reminder. A picked outfit replaces it.
import assert from "node:assert/strict";
import {
  activeWardrobeOutfitTags,
  activeWardrobeOutfitText,
  activeWardrobeReferenceImages,
  activeWardrobeSpriteLink,
  applyCardWardrobe,
  currentWardrobeLines,
  defaultWardrobeOutfit,
  normalizeWardrobeItems,
  readChatWardrobePick,
  setChatWardrobePick,
  WARDROBE_OUTFIT_OFF,
  resolveActiveWardrobe,
  wardrobeOutfitChoices,
} from "../../../packages/shared/src/index.js";

const picture = { path: "/api/lorebooks/entry-images/11111111-2222-4333-8444-555555555555.png", caption: "Casual" };
const items = [
  { id: "wolf", name: "Wolf", mode: "transformation", prose: "A grey wolf.", default: true },
  {
    id: "casual",
    name: "Casual",
    mode: "outfit",
    prose: "Jeans and a hoodie.",
    description: "jeans, hoodie",
    imageTags: "jeans, hoodie",
    imageTagsEnabled: true,
    spriteFolderId: "folder-casual",
    images: [picture],
    default: true,
  },
  { id: "swim", name: "Swimsuit", mode: "outfit", prose: "A black one-piece.", default: true },
  { id: "gala", name: "Gala", mode: "outfit", prose: "A long red dress.", default: "yes" },
];
const card = {
  name: "Raven",
  extensions: {
    appearance: "Tall, dark hair.",
    imageAppearanceEnabled: true,
    imageAppearance: "tall, dark hair",
    wardrobe: { items },
  },
};

// Only the first outfit keeps the mark; a transformation never has it; a non-boolean drops alone.
const normalized = normalizeWardrobeItems(card.extensions.wardrobe);
assert.deepEqual(
  normalized.map((item) => [item.id, item.default]),
  [
    ["wolf", undefined],
    ["casual", true],
    ["swim", undefined],
    ["gala", undefined],
  ],
);
assert.equal(normalized.length, 4, "a bad mark drops, not the item");
assert.equal(defaultWardrobeOutfit(card.extensions.wardrobe)?.id, "casual");
assert.equal(defaultWardrobeOutfit({ items: [items[2]!].map((item) => ({ ...item, default: false })) }), null);

// No pick: the default is worn, and says so.
const none = resolveActiveWardrobe(card.extensions.wardrobe, null);
assert.equal(none.outfit?.id, "casual");
assert.equal(none.outfitIsDefault, true);
// A picked outfit wins and is not the default; a pick of a deleted outfit falls back to the default.
assert.equal(resolveActiveWardrobe(card.extensions.wardrobe, { outfitId: "swim" }).outfitIsDefault, undefined);
assert.equal(resolveActiveWardrobe(card.extensions.wardrobe, { outfitId: "gone" }).outfit?.id, "casual");
// #10255: a Form whose prose replaces Appearance takes the default off; an outfit over it is an explicit pick.
const formOnly = resolveActiveWardrobe(card.extensions.wardrobe, { formId: "wolf" });
assert.deepEqual([formOnly.form?.id, formOnly.outfit, formOnly.outfitIsDefault], ["wolf", null, undefined]);
const formAndDefault = resolveActiveWardrobe(card.extensions.wardrobe, { formId: "wolf", outfitId: "casual" });
assert.deepEqual(
  [formAndDefault.outfit?.id, formAndDefault.outfitIsDefault],
  ["casual", undefined],
  "the default picked under a Form is a real pick",
);
// A Form without prose falls through: the card's look and its default stay.
const bareFormItems = items.map((item) => (item.id === "wolf" ? { ...item, prose: "" } : item));
const bareForm = resolveActiveWardrobe({ items: bareFormItems }, { formId: "wolf" });
assert.deepEqual([bareForm.form?.id, bareForm.outfit?.id, bareForm.outfitIsDefault], ["wolf", "casual", true]);

// The projection with no pick wears it everywhere a picked outfit reaches.
const projected = applyCardWardrobe(card, null);
const extensions = projected.extensions as Record<string, unknown>;
assert.equal(extensions.appearance, "Tall, dark hair.\n\nOutfit (Casual): Jeans and a hoodie.");
assert.equal(extensions.imageAppearance, "tall, dark hair, jeans, hoodie", "its image tags join the card's");
assert.equal(activeWardrobeOutfitText(projected), "Outfit (Casual): Jeans and a hoodie.", "{{outfit}}");
assert.deepEqual(activeWardrobeOutfitTags(projected), { name: "Casual", tags: "jeans, hoodie" });
assert.deepEqual(activeWardrobeSpriteLink(projected), { folderId: "folder-casual", locked: false }, "its sprites");
assert.deepEqual(
  activeWardrobeReferenceImages(projected).map((entry) => [entry.mode, entry.name, entry.images.length]),
  [["outfit", "Casual", 1]],
  "its reference pictures",
);
// Quietly: no <current_wardrobe> line for it.
assert.deepEqual(currentWardrobeLines("Raven", projected), []);
// The Form alone: its line, and no default under it (#10255).
const wolf = applyCardWardrobe(card, { formId: "wolf" });
assert.equal((wolf.extensions as Record<string, unknown>).appearance, "Form (Wolf): A grey wolf.");
assert.deepEqual(currentWardrobeLines("Raven", wolf), ['Raven has taken the "Wolf" form: A grey wolf.']);
// The default put on over it by hand is reminded like any pick.
assert.deepEqual(currentWardrobeLines("Raven", applyCardWardrobe(card, { formId: "wolf", outfitId: "casual" })), [
  'Raven has taken the "Wolf" form: A grey wolf.',
  'Raven is wearing the "Casual" outfit: jeans, hoodie.',
]);
// The tracker sees it as worn, and as the default.
const choices = wardrobeOutfitChoices(projected, 80);
assert.equal(choices.wornOutfitId, "casual");
assert.equal(choices.wornOutfitIsDefault, true);

// A picked outfit replaces it and gets the reminder as before.
const picked = applyCardWardrobe(card, { outfitId: "swim" });
assert.equal(
  (picked.extensions as Record<string, unknown>).appearance,
  "Tall, dark hair.\n\nOutfit (Swimsuit): A black one-piece.",
);
assert.deepEqual(currentWardrobeLines("Raven", picked), ['Raven is wearing the "Swimsuit" outfit: A black one-piece.']);
assert.equal(wardrobeOutfitChoices(picked, 80).wornOutfitIsDefault, false);
// Picking the default by name is a full outfit (#10286): the same Appearance line, plus its reminder, and the tracker
// sees a pick, not the default.
const pickedDefault = applyCardWardrobe(card, { outfitId: "casual" });
assert.equal(
  (pickedDefault.extensions as Record<string, unknown>).appearance,
  "Tall, dark hair.\n\nOutfit (Casual): Jeans and a hoodie.",
);
assert.deepEqual(currentWardrobeLines("Raven", pickedDefault), [
  'Raven is wearing the "Casual" outfit: jeans, hoodie.',
]);
assert.equal(wardrobeOutfitChoices(pickedDefault, 80).wornOutfitIsDefault, false);
assert.equal(resolveActiveWardrobe(card.extensions.wardrobe, { outfitId: "casual" }).outfitIsDefault, undefined);
// It stays a pick under a Form without prose too, where the quiet default would also be worn.
assert.deepEqual(
  currentWardrobeLines(
    "Raven",
    applyCardWardrobe(
      { ...card, extensions: { ...card.extensions, wardrobe: { items: bareFormItems } } },
      { formId: "wolf", outfitId: "casual" },
    ),
  ),
  ['Raven has taken the "Wolf" form.', 'Raven is wearing the "Casual" outfit: jeans, hoodie.'],
);

// An explicit "None" takes the default off too: the card as written (Ylli, 2026-12-03).
const off = setChatWardrobePick({}, "character", "raven", "outfit", WARDROBE_OUTFIT_OFF);
const offPick = readChatWardrobePick(off, "character", "raven");
assert.deepEqual(offPick, { outfitOff: true }, "an off-only pick is kept");
assert.equal(resolveActiveWardrobe(card.extensions.wardrobe, offPick).outfit, null);
assert.equal((applyCardWardrobe(card, offPick).extensions as Record<string, unknown>).appearance, "Tall, dark hair.");
// Picking an outfit, or clearing the slot, ends "off"; a Form pick keeps it.
assert.deepEqual(
  readChatWardrobePick(setChatWardrobePick(off, "character", "raven", "outfit", "swim"), "character", "raven"),
  { outfitId: "swim" },
);
assert.equal(
  readChatWardrobePick(setChatWardrobePick(off, "character", "raven", "outfit", null), "character", "raven"),
  null,
  "clearing goes back to the default",
);
assert.deepEqual(
  readChatWardrobePick(setChatWardrobePick(off, "character", "raven", "form", "wolf"), "character", "raven"),
  { outfitOff: true, formId: "wolf" },
);

// Any id is kept, even one holding a NUL (CodeRabbit on #10172): the menu encodes item ids and the tracker's off
// state is a Symbol, so nothing has to be dropped to keep them apart.
assert.deepEqual(
  normalizeWardrobeItems({
    items: [
      { id: "\u0000none", name: "Odd", mode: "outfit", prose: "" },
      { id: "ok", name: "Fine", mode: "outfit", prose: "" },
    ],
  }).map((item) => item.id),
  ["\u0000none", "ok"],
);
assert.deepEqual(
  readChatWardrobePick(
    { wardrobe: { "character:raven": { outfitId: "\u0000off", formId: "wolf" } } },
    "character",
    "raven",
  ),
  { formId: "wolf", outfitId: "\u0000off" },
);

// A card without a default projects as before: untouched with no pick.
const plain = { name: "Crow", extensions: { appearance: "Black feathers.", wardrobe: { items: [items[2]!] } } };
const plainItems = {
  ...plain,
  extensions: { ...plain.extensions, wardrobe: { items: [{ ...items[2]!, default: false }] } },
};
assert.equal(applyCardWardrobe(plainItems, null), plainItems, "nothing to wear returns the card itself");
const bare = { name: "Finch", extensions: { appearance: "Small." } };
assert.equal(applyCardWardrobe(bare, null), bare, "a card with no wardrobe is untouched");
// The one-item card above marks its only outfit default, so it is worn.
assert.equal(activeWardrobeOutfitText(applyCardWardrobe(plain, null)), "Outfit (Swimsuit): A black one-piece.");
