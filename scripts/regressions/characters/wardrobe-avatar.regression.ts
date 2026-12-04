// #10274: one picture of a wardrobe item can stand in for the wearer's avatar in a chat that wears the item. A worn
// Form decides (its picture or the plain avatar); an Outfit's picture shows only when no Form is worn.
import assert from "node:assert/strict";
import {
  chatWardrobeAvatar,
  normalizeWardrobeItems,
  resolveActiveWardrobe,
  setChatWardrobePick,
  wardrobeAvatar,
} from "../../../packages/shared/src/index.js";

const path = (n: number) => `/api/lorebooks/entry-images/11111111-2222-4333-8444-55555555555${n}.png`;
const crop = { srcX: 0.25, srcY: 0, srcWidth: 0.5, srcHeight: 0.4 };
const items = [
  {
    id: "wolf",
    name: "Wolf",
    mode: "transformation",
    prose: "A grey wolf.",
    images: [
      { path: path(1), caption: "sheet" },
      { path: path(2), caption: "face", asAvatar: true, avatarCrop: crop },
    ],
  },
  { id: "ghost", name: "Ghost", mode: "transformation", prose: "Pale and see-through.", images: [{ path: path(3) }] },
  { id: "bare", name: "Bare", mode: "transformation", description: "no prose, so the default stays" },
  {
    id: "casual",
    name: "Casual",
    mode: "outfit",
    default: true,
    prose: "Jeans and a hoodie.",
    images: [{ path: path(4), caption: "", asAvatar: true }],
  },
  { id: "coat", name: "Coat", mode: "outfit", prose: "A long coat." },
];
const wardrobe = { items };
const worn = (pick: Parameters<typeof resolveActiveWardrobe>[1]) =>
  wardrobeAvatar(resolveActiveWardrobe(wardrobe, pick));

assert.deepEqual(worn({ formId: "wolf" }), { path: path(2), crop }, "a worn Form's avatar picture, with its crop");
assert.deepEqual(worn(null), { path: path(4), crop: null }, "the default outfit's picture, uncropped");
assert.deepEqual(worn({ outfitId: "casual" }), { path: path(4), crop: null }, "the default picked by hand");
assert.equal(worn({ outfitId: "coat" }), null, "an outfit without an avatar picture: the plain avatar");
assert.equal(worn({ outfitOff: true }), null, "no outfit: the plain avatar");
assert.equal(
  worn({ formId: "ghost", outfitId: "casual" }),
  null,
  "a Form without an avatar picture decides: the plain avatar, not the outfit's picture under it",
);
assert.deepEqual(
  worn({ formId: "wolf", outfitId: "casual" }),
  { path: path(2), crop },
  "a Form's picture beats an outfit's",
);
assert.equal(
  worn({ formId: "bare" }),
  null,
  "a Form without prose keeps the default outfit on, but still decides the avatar",
);

// The chat's pick, read from chat metadata like the sprite link.
const metadata = setChatWardrobePick({}, "character", "raven", "form", "wolf");
assert.deepEqual(chatWardrobeAvatar(metadata, "character", "raven", wardrobe), { path: path(2), crop });
assert.deepEqual(chatWardrobeAvatar(metadata, "character", "someone-else", wardrobe), { path: path(4), crop: null });
assert.equal(chatWardrobeAvatar(metadata, "persona", "raven", undefined), null, "no wardrobe: the plain avatar");

// Normalisation: one avatar picture per item, and only it keeps a crop; a bad crop drops alone.
const normalized = normalizeWardrobeItems({
  items: [
    {
      id: "two",
      name: "Two",
      mode: "outfit",
      images: [
        { path: path(1), caption: "", asAvatar: true, avatarCrop: { srcX: 2, srcY: 0, srcWidth: 1, srcHeight: 1 } },
        { path: path(2), caption: "", asAvatar: true, avatarCrop: crop },
        { path: path(3), caption: "", avatarCrop: crop },
        { path: path(4), caption: "", asAvatar: "yes" },
      ],
    },
  ],
});
assert.deepEqual(
  normalized[0]?.images,
  [
    { path: path(1), caption: "", asAvatar: true },
    { path: path(2), caption: "" },
    { path: path(3), caption: "" },
    { path: path(4), caption: "" },
  ],
  "the first marked picture stays the avatar; a crop outside the picture and the extra marks drop",
);

console.log("wardrobe-avatar: ok");
