// Sprite prompts keep every requested face and every excluded background where it belongs, on every connection, and
// a NovelAI connection gets them as Danbooru tags instead of the sheet contracts' sentences, which it drew as text
// ("MANDATORY SPRITE SHEET LAYOUT") across a sheet that then sliced wrong.
import assert from "node:assert/strict";
import {
  createDefaultImageStyleProfileSettings,
  normalizeImageGenerationProfile,
} from "../../../packages/shared/src/index.js";
import {
  buildSpriteTagPrompt,
  compileSpritePrompt,
  spriteConnectionTakesTags,
} from "../../../packages/server/src/routes/sprites.routes.js";
import {
  applySpriteBackgroundInstruction,
  selectSpriteChromaMatte,
  spriteBackgroundContract,
} from "../../../packages/server/src/services/image/sprite-background.service.js";
import { SPRITES_EXPRESSION_SHEET } from "../../../packages/server/src/services/prompt-overrides/index.js";

const styleProfiles = createDefaultImageStyleProfileSettings();
const expressions = ["neutral", "happy", "sad", "angry", "surprised", "smirk"];
const matte = selectSpriteChromaMatte("mint green hair, red scarf");
const background = { matte, nativeTransparentPng: false, removeBackground: true };

// The built-in expression sheet, with a removed background, on a prose connection and on NovelAI's.
const sheet = applySpriteBackgroundInstruction(
  SPRITES_EXPRESSION_SHEET.defaultBuilder({
    cols: 2,
    rows: 3,
    expressionCount: 6,
    expressionList: expressions.join(", "),
    appearance: "mint green hair, red scarf",
  }),
  background,
);
for (const service of ["openai", "novelai"] as const) {
  const compiled = compileSpritePrompt(sheet, {
    appearance: "mint green hair, red scarf",
    styleProfiles,
    imageDefaults: normalizeImageGenerationProfile({}, service).profile,
  });
  // Every requested face stays in the prompt; none becomes a negative tag.
  for (const expression of expressions) {
    assert.match(compiled.prompt, new RegExp(`\\b${expression}\\b`, "u"), `${service}: ${expression} kept`);
    assert.doesNotMatch(compiled.negativePrompt, new RegExp(`\\b${expression}\\b`, "u"), `${service}: ${expression}`);
  }
  // Excluded backdrops and layouts are negatives, never positive tags.
  for (const excluded of ["gray background", "checkerboard pattern", "transparency grid", "comic page", "collage"]) {
    assert.doesNotMatch(compiled.prompt, new RegExp(`(?:^|, )${excluded}\\b`, "u"), `${service}: ${excluded}`);
    assert.match(compiled.negativePrompt, new RegExp(`\\b${excluded}\\b`, "u"), `${service}: ${excluded} negative`);
  }
}

// NovelAI connections take tags; others don't.
assert.equal(
  spriteConnectionTakesTags({
    baseUrl: "https://image.novelai.net",
    imageService: "novelai",
    model: "nai-diffusion-4-5-full",
  }),
  true,
);
assert.equal(
  spriteConnectionTakesTags({ baseUrl: "https://chatgpt.com/backend-api/codex", imageService: "codex_chatgpt" }),
  false,
);
assert.equal(spriteConnectionTakesTags(undefined), false);

// The tag sheet: one expression tag per cell in reading order, and the matte as tags, with no sentences.
const tagSheet = applySpriteBackgroundInstruction(
  buildSpriteTagPrompt({ fullBody: false, single: false, labels: expressions, appearance: "1girl, mint green hair." }),
  { ...background, tags: true },
);
assert.equal(
  tagSheet,
  `expression chart, character sheet, multiple views, portrait, upper body, same character, grid, 1girl, mint green hair, ${expressions.join(", ")}, ${matte.id} background, simple background`,
);
assert.doesNotMatch(tagSheet, /MANDATORY|must|perfectly flat/u);
assert.equal(spriteBackgroundContract({ ...background, tags: true }), "");
assert.match(spriteBackgroundContract(background), /^MANDATORY BACKGROUND CONTRACT/u);
assert.equal(
  buildSpriteTagPrompt({ fullBody: true, single: true, labels: ["victory_pose"], appearance: "1boy" }),
  "solo, full body, standing, looking at viewer, 1boy, victory pose, white background, simple background",
);

console.log("sprite prompt tags: ok");
