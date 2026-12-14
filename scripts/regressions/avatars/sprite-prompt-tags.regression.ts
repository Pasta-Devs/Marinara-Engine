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
} from "../../../packages/server/src/services/sprites/sprite-prompts.js";
import {
  applySpriteBackgroundInstruction,
  selectSpriteChromaMatte,
  spriteBackgroundContract,
} from "../../../packages/server/src/services/image/sprite-background.service.js";
import { appearanceAsTags } from "../../../packages/server/src/services/image/appearance-tags.js";
import {
  SPRITES_EXPRESSION_SHEET,
  SPRITES_FULL_BODY_SHEET,
} from "../../../packages/server/src/services/prompt-overrides/index.js";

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

// A prose appearance reaches NovelAI as tags, not as a sentence it reads as a caption; tags pass through.
assert.equal(
  buildSpriteTagPrompt({
    fullBody: false,
    single: true,
    labels: ["happy"],
    appearance: "A young woman with mint green hair and amber eyes. She wears a red scarf and a black and white dress.",
  }),
  "solo, portrait, upper body, looking at viewer, young woman, mint green hair, amber eyes, red scarf, black and white dress, happy, white background, simple background",
);
assert.equal(
  appearanceAsTags("Tall man, short black hair; he is wearing a long grey coat with silver buttons."),
  "tall man, short black hair, long grey coat, silver buttons",
);
assert.equal(appearanceAsTags("1girl, mint green hair, red scarf."), "1girl, mint green hair, red scarf");
assert.equal(
  appearanceAsTags("{{blue eyes}}, 1.2::smile::, long hair"),
  "{{blue eyes}}, 1.2::smile::, long hair",
  "NovelAI's own emphasis passes through whole",
);
assert.equal(
  appearanceAsTags("1girl, long hair, 1.5m tall"),
  "1girl, long hair, 1.5m tall",
  "a decimal isn't a sentence end",
);
assert.equal(
  appearanceAsTags("Tall: 180cm. Hair: black. Eyes: red."),
  "180cm tall, black hair, red eyes",
  "labelled fields keep the label with their value",
);
assert.equal(appearanceAsTags("  "), "");
// Grammatical prose becomes tags too, and a sentence the cutter can't read (another language) never reaches NovelAI.
assert.equal(appearanceAsTags("eyes are blue"), "blue eyes");
assert.equal(
  appearanceAsTags("Her eyes are blue. Her hair is long and black, and her skin is pale."),
  "blue eyes, long black hair, pale skin",
);
assert.equal(appearanceAsTags("She's short. Her eyes look green."), "short, green eyes");
assert.equal(
  appearanceAsTags(
    "Sie ist eine junge Frau mit langen blauen Haaren und grünen Augen, die immer einen roten Schal trägt.",
  ),
  "",
  "a sentence in another language is left out, not sent as a caption",
);
assert.equal(appearanceAsTags("長い黒髪と青い目を持つ少女。いつも赤いマフラーを巻いている。"), "");
assert.equal(appearanceAsTags("長い黒髪、青い目"), "長い黒髪, 青い目", "short tags in any language stay");
// Emphasis is kept whole even inside prose, commas included, and never makes the prose around it pass as tags.
assert.equal(
  appearanceAsTags("1girl, 1.2::smile, blush::, She has very long hair that reaches all the way down to her knees."),
  "1girl, 1.2::smile, blush::, very long hair",
);
assert.equal(appearanceAsTags("{red scarf}. She is tall and has freckles."), "{red scarf}, tall, freckles");
assert.equal(appearanceAsTags("-1::hat::, {{blue eyes}}, long hair"), "-1::hat::, {{blue eyes}}, long hair");
// The appearance keeps to its share of the prompt, cut at whole tags.
const many = Array.from({ length: 60 }, (_, index) => `tag${index}`).join(", ");
assert.equal(appearanceAsTags(many).split(", ").length, 30);
const longTags = Array.from({ length: 40 }, (_, index) => `1.1::very long tag number ${index}::`).join(", ");
const capped = appearanceAsTags(longTags);
assert.ok(capped.length <= 400, "the appearance is capped");
assert.ok(
  capped.split(", ").every((tag) => /^1\.1::very long tag number \d+::$/u.test(tag)),
  "and never cut inside a tag or its emphasis",
);

// The sheets' own layout lines never ask for the borders or separator lines their background negatives exclude.
for (const sheetPrompt of [
  SPRITES_EXPRESSION_SHEET.defaultBuilder(SPRITES_EXPRESSION_SHEET.exampleContext),
  SPRITES_FULL_BODY_SHEET.defaultBuilder(SPRITES_FULL_BODY_SHEET.exampleContext),
]) {
  assert.doesNotMatch(sheetPrompt, /gutter|thin straight borders|borders? or/iu);
  assert.match(sheetPrompt, /only by even empty background space, without any drawn line between cells/u);
  // Compiled for a prose model (Codex), the layout line still asks for no lines, never for lines.
  const compiled = compileSpritePrompt(sheetPrompt, {
    appearance: "mint green hair, red scarf",
    styleProfiles,
    imageDefaults: normalizeImageGenerationProfile({}, "openai").profile,
  });
  assert.match(compiled.prompt, /set apart from its neighbours only by even empty background space/u);
  assert.doesNotMatch(compiled.prompt, /(?:^|, )(?:frames|borders|separator lines|gutters|drawn line)\b/u);
  assert.match(compiled.negativePrompt, /\bdrawn line between cells\b/u);
}

// Portrait expression sprites are framed head and shoulders: a style profile's sprite tags ("full body, standing")
// stay out of them, and full-body sprites keep them.
for (const styleProfileId of ["danbooru", "anime"]) {
  const portraitTags = buildSpriteTagPrompt({ fullBody: false, single: true, labels: ["happy"], appearance: "1girl" });
  const options = {
    appearance: "1girl",
    styleProfiles,
    styleProfileId,
    imageDefaults: normalizeImageGenerationProfile({}, "novelai").profile,
  };
  const portrait = compileSpritePrompt(portraitTags, { ...options, spriteType: "expressions" }).prompt;
  assert.match(portrait, /\bportrait\b/u, `${styleProfileId}: portrait framing`);
  assert.doesNotMatch(portrait, /\bfull body\b|\bstanding\b/u, `${styleProfileId}: no full-body tags on a face`);
  const fullBodyTags = buildSpriteTagPrompt({ fullBody: true, single: true, labels: ["idle"], appearance: "1girl" });
  assert.match(compileSpritePrompt(fullBodyTags, { ...options, spriteType: "full-body" }).prompt, /\bfull body\b/u);
}

console.log("sprite prompt tags: ok");
