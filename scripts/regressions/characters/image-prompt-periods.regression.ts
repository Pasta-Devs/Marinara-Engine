// Panel 7 p10-09: an appearance that ends with a full stop must not leave a double period in the image prompt
// ("…ten fingers.. Show multiple views"). Every builder that puts a full stop after the text trims the text's own.
import assert from "node:assert/strict";
import {
  CHARACTERS_LOREBOOK_COVER,
  CHARACTERS_REFERENCE_SHEET,
  CHARACTERS_GALLERY_BACKGROUND,
  CHARACTERS_STICKER_SHEET,
} from "../../../packages/server/src/services/prompt-overrides/registry/characters.ts";
import { SPRITES_ANIMATED_PORTRAIT } from "../../../packages/server/src/services/prompt-overrides/registry/sprites.ts";
import { GAME_BACKGROUND } from "../../../packages/server/src/services/prompt-overrides/registry/game-assets.ts";

const appearance = "Silver hair, green eyes, ten fingers. ";
const prompts = [
  CHARACTERS_REFERENCE_SHEET.defaultBuilder({ name: "Wren", appearance }),
  CHARACTERS_LOREBOOK_COVER.defaultBuilder({ name: "Wren", appearance }),
  CHARACTERS_GALLERY_BACKGROUND.defaultBuilder({ name: "Wren", appearance }),
  CHARACTERS_STICKER_SHEET.defaultBuilder({
    name: "Wren",
    appearance,
    count: 4,
    cols: 2,
    rows: 2,
    expressions: "happy, sad, angry, calm",
  }),
  SPRITES_ANIMATED_PORTRAIT.defaultBuilder({
    appearance,
    expression: "happy",
    durationSeconds: 3,
    aspectRatio: "9:16",
    backgroundInstruction: "",
  }),
  GAME_BACKGROUND.defaultBuilder({ sceneDescription: "A moonlit graveyard.", styleLine: "" }),
];
for (const prompt of prompts) {
  assert.doesNotMatch(prompt, /\.\s*\./u, `no double period: ${prompt.slice(0, 120)}`);
}
console.log("image prompt periods: OK");
