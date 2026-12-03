import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getAvatarCropStyle, getCardArtStyle } from "../../../packages/client/src/lib/utils.js";

// Panel 4 #35: the Library grid's 3:4 art box cut the top of 2:3 card pictures, where many carry the name. A picture
// with no crop now keeps its top; a stored crop still decides.

assert.deepEqual(getCardArtStyle(null), { objectPosition: "50% 0" }, "no crop: the top of the picture stays whole");
assert.deepEqual(getCardArtStyle(undefined), { objectPosition: "50% 0" });

const crop = { srcX: 0.1, srcY: 0.2, srcWidth: 0.5, srcHeight: 0.5 };
assert.deepEqual(getCardArtStyle(crop), getAvatarCropStyle(crop), "a stored crop wins");

const library = readFileSync(
  new URL("../../../packages/client/src/components/characters/CharacterLibraryView.tsx", import.meta.url),
  "utf8",
);
assert.match(library, /avatarStyle: getCardArtStyle\(card\.avatarCrop\)/u, "the card gallery uses the card art style");
