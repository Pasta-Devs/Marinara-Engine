import assert from "node:assert/strict";
import {
  narrowSpritesToFolder,
  wardrobeSpriteFolderChoices,
  type CatalogSprite,
  type CharacterSpriteCatalog,
  type WardrobeSpriteLink,
} from "../../../packages/shared/src/index.js";
import { resolveSpriteDisplayExpression } from "../../../packages/client/src/components/chat/sprite-display-expression.js";

// #10076: a worn wardrobe item's sprite folder narrows what the Expression Engine may pick and what the overlay shows.
const sprite = (expression: string, label: string, folderId: string | null): CatalogSprite => ({
  expression,
  label,
  folderId,
  filename: `${expression}.png`,
  url: `/sprites/x/${expression}.png`,
  folderName: null,
});
const catalog: CharacterSpriteCatalog = {
  folders: [
    { id: "pj", name: "Pyjamas", category: "expressions" },
    { id: "pj-body", name: "pyjamas", category: "full-body" },
    { id: "coat", name: "Coat", category: "expressions" },
    { id: "front", name: "Front view", category: "expressions" },
  ],
  sprites: [
    sprite("happy", "happy", null),
    sprite("happy_talk", "happy_talk", null),
    sprite("angry", "angry", null),
    sprite("happy_pajamas", "happy", "pj"),
    sprite("sad_pajamas", "sad", "pj"),
    sprite("happy_coat", "happy", "coat"),
    sprite("full_idle", "full_idle", null),
    sprite("full_wave", "full_wave", null),
    sprite("full_idle_pajamas", "full_idle", "pj-body"),
    sprite("surprised_front", "surprised", "front"),
  ],
};
const outfit = (folderId: string): WardrobeSpriteLink => ({ folderId, locked: false });
const form = (folderId: string): WardrobeSpriteLink => ({ folderId, locked: true });
const handles = (link: WardrobeSpriteLink | null) =>
  narrowSpritesToFolder(catalog, link)
    .map((entry) => entry.expression)
    .sort();

// An Outfit: the folder first, stand-ins for what it lacks.
assert.deepEqual(
  handles(outfit("pj")),
  ["angry", "full_idle_pajamas", "full_wave", "happy_pajamas", "sad_pajamas", "surprised_front"],
  "the folder's sprites, plain ones for what it lacks, a filed one only when no plain one exists, and the same-named body folder",
);
assert.equal(
  handles(outfit("pj")).includes("happy_coat"),
  false,
  "another outfit's take on a covered expression stays out",
);
assert.equal(
  handles(outfit("pj")).includes("happy_talk"),
  false,
  "a covered expression drops its plain frames too, so faces don't mix outfits",
);
assert.deepEqual(
  handles(outfit("pj-body")),
  handles(outfit("pj")),
  "a link to the full-body folder finds the faces folder of the same name",
);
assert.deepEqual(
  handles(outfit("coat")),
  ["angry", "full_idle", "full_wave", "happy_coat", "sad_pajamas", "surprised_front"],
  "no full-body folder for the outfit: plain bodies win over another outfit's; with no plain sad, any folder's fills in",
);

// A Form is locked: a family its folder has sprites in shows only those; a family it has none of keeps stand-ins.
assert.deepEqual(
  handles(form("pj")),
  ["full_idle_pajamas", "happy_pajamas", "sad_pajamas"],
  "a Form shows only its own faces and bodies",
);
assert.deepEqual(
  handles(form("coat")),
  ["full_idle", "full_wave", "happy_coat"],
  "a Form without a body folder keeps the plain bodies, so nothing goes blank",
);

// A sprite without a folderId field at all (not null) is unfiled too, also when the family has no folder.
const loose = { ...sprite("full_jump", "full_jump", null), folderId: undefined } as unknown as CatalogSprite;
assert.equal(
  narrowSpritesToFolder({ ...catalog, sprites: [...catalog.sprites, loose] }, outfit("coat")).includes(loose),
  true,
);
assert.deepEqual(
  narrowSpritesToFolder(catalog, outfit("gone")),
  catalog.sprites,
  "a folder that is gone means no folder",
);
assert.deepEqual(narrowSpritesToFolder(catalog, null), catalog.sprites, "nothing worn: every sprite");

// The overlay's own fallback (`neutral` before the Expression Engine runs) lands in the worn folder.
const raven: CharacterSpriteCatalog = {
  folders: [
    { id: "white", name: "White Raven", category: "expressions" },
    { id: "possessed", name: "Possessed", category: "expressions" },
  ],
  sprites: [
    sprite("neutral", "neutral", null),
    sprite("sad", "sad", null),
    sprite("neutral_white", "neutral_white", "white"),
    sprite("neutral_possessed", "neutral_possessed", "possessed"),
  ],
};
const shown = (link: WardrobeSpriteLink | null, expression: string) =>
  resolveSpriteDisplayExpression(narrowSpritesToFolder(raven, link), expression, ["expressions"])?.expression;
assert.equal(shown(outfit("white"), "neutral"), "neutral_white", "the outfit's neutral is the base");
assert.equal(shown(outfit("white"), "sad"), "sad", "what the outfit lacks stays plain");
assert.equal(
  shown(outfit("white"), "neutral_possessed"),
  "neutral_white",
  "another folder's stored handle maps into the worn one",
);
assert.equal(shown(null, "neutral"), "neutral", "nothing worn: the plain base");
// A talk frame renamed to a face's handle still reads as a frame by its label.
assert.equal(
  resolveSpriteDisplayExpression(
    [sprite("neutral_white", "neutral_white_talk", "white"), sprite("smile", "neutral_white", "white")],
    "neutral",
    ["expressions"],
  )?.expression,
  "smile",
  "a frame is skipped by its label as well as its handle",
);
// #10097: a folder listing its talk frame first still shows the face itself, not the open mouth.
const whiteFolder = ["amused_white", "neutral_white_talk", "neutral_white_blink", "neutral_white", "sad_white"].map(
  (name) => sprite(name, name, "white"),
);
assert.equal(
  resolveSpriteDisplayExpression(whiteFolder, "neutral", ["expressions"])?.expression,
  "neutral_white",
  "the default face skips talk and blink frames",
);

console.log("wardrobe sprites regression passed");

// #10309: the item's sprite menu lists faces and full-body folders, one choice per name. A pair stores the faces
// folder's id (what older links point to); a lone full-body folder is listed and stores its own; a link to either half
// finds the pair.
const choices = wardrobeSpriteFolderChoices([
  { id: "beach-body", name: "Beach", category: "full-body" },
  { id: "raven-face", name: "White Raven", category: "expressions" },
  { id: "raven-body", name: " white raven ", category: "full-body" },
  { id: "front", name: "Front view", category: null },
]);
assert.deepEqual(
  choices.map((choice) => [choice.id, choice.name, choice.expressions, choice.fullBody, choice.folderIds]),
  [
    ["beach-body", "Beach", false, true, ["beach-body"]],
    ["raven-face", "White Raven", true, true, ["raven-face", "raven-body"]],
    ["front", "Front view", true, false, ["front"]],
  ],
);
const bodyFirst = wardrobeSpriteFolderChoices([
  { id: "b", name: "Gala", category: "full-body" },
  { id: "f", name: "Gala", category: "expressions" },
]);
assert.deepEqual(
  bodyFirst.map((choice) => [choice.id, choice.expressions, choice.fullBody]),
  [["f", true, true]],
  "the faces folder's id wins, whichever comes first",
);
assert.equal(
  choices.find((choice) => choice.folderIds.includes("raven-body"))?.id,
  "raven-face",
  "a stored full-body link selects its pair",
);
assert.deepEqual(wardrobeSpriteFolderChoices([]), []);
// Two folders of the same name and kind (an import can hold them) stay two choices (CodeRabbit on #10314); the second
// still pairs with the other kind's folder, as the narrowing does.
assert.deepEqual(
  wardrobeSpriteFolderChoices([
    { id: "g1", name: "Gala", category: "expressions" },
    { id: "g2", name: "Gala", category: "expressions" },
    { id: "gb", name: "Gala", category: "full-body" },
  ]).map((choice) => [choice.id, choice.expressions, choice.fullBody, choice.folderIds]),
  [
    ["g1", true, true, ["g1", "gb"]],
    ["g2", true, true, ["g2"]],
  ],
);
