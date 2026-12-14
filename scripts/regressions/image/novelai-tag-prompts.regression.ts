// NovelAI's image models are trained on Danbooru tags, so whatever builds a prompt for a NovelAI connection writes
// tags: prose profiles (Auto, Natural, Hybrid) are used as Danbooru there, prompt writers are told to write tags,
// and the built-in sentence templates (avatar sheets, weather versions) have tag forms. Scene backgrounds also keep
// their scene when a tag grammar reshapes them, on every connection.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { composeGallerySheet } from "../../../packages/server/src/services/image/gallery-sheet-compose.js";
import {
  backgroundVersionInstruction,
  backgroundVersionTags,
  compileImagePrompt,
  createDefaultImageStyleProfileSettings,
  NOVELAI_TAG_PROMPT_INSTRUCTION,
  normalizeImageGenerationProfile,
  resolveImagePromptModeForService,
} from "../../../packages/shared/src/index.js";
import { CHARACTERS_AVATAR_PORTRAIT } from "../../../packages/server/src/services/prompt-overrides/index.js";
import { resolveImagePromptWriterInstructions } from "../../../packages/server/src/services/generation/image-prompt-instructions.js";
import {
  buildTaggedGalleryPicturePrompt,
  galleryPictureTemplateOwnsLayout,
} from "../../../packages/server/src/services/image/avatar-generation-prompt.js";
import {
  buildBackgroundProviderPrompt,
  buildNpcPortraitProviderPrompt,
  buildSceneIllustrationProviderPrompt,
  weatherVersionPictureInput,
} from "../../../packages/server/src/services/game/game-asset-generation.js";

const styleProfiles = createDefaultImageStyleProfileSettings();
const novelAiDefaults = normalizeImageGenerationProfile({}, "novelai").profile;
const openAiDefaults = normalizeImageGenerationProfile({}, "openai").profile;

// Prose grammars become Danbooru on NovelAI only; Off and tag grammars are kept.
assert.equal(resolveImagePromptModeForService("hybrid", "novelai"), "danbooru");
assert.equal(resolveImagePromptModeForService("natural", "NovelAI"), "danbooru");
assert.equal(resolveImagePromptModeForService("tagged", "novelai"), "tagged");
assert.equal(resolveImagePromptModeForService("off", "novelai"), "off");
assert.equal(resolveImagePromptModeForService("hybrid", "openai"), "hybrid");
assert.equal(resolveImagePromptModeForService("natural", undefined), "natural");

// The compiler uses the connection's service: on Auto, NovelAI compiles as Danbooru, OpenAI keeps Auto's Hybrid.
const novelAiCompiled = compileImagePrompt({
  kind: "avatar",
  prompt: "",
  userPositive: "1girl, auburn hair, green eyes",
  styleProfiles,
  styleProfileId: "auto",
  imageDefaults: novelAiDefaults,
});
assert.equal(novelAiCompiled.profile.promptMode, "danbooru");
assert.equal(
  compileImagePrompt({ kind: "avatar", prompt: "", styleProfiles, imageDefaults: openAiDefaults }).profile.promptMode,
  "hybrid",
);

// The avatar lead prompt, given the profile as NovelAI uses it, has no sentence in it.
assert.doesNotMatch(
  CHARACTERS_AVATAR_PORTRAIT.defaultBuilder({
    name: "Delaney",
    appearance: "",
    profileSubjectTags: "",
    promptMode: novelAiCompiled.profile.promptMode,
  }),
  /Create a|portrait for/u,
);

// Gallery sheet, background and cover pictures have tag forms that keep the user's text.
assert.equal(
  buildTaggedGalleryPicturePrompt("background", "rainy neon alley, ramen shop, night."),
  "no humans, scenery, landscape, wide shot, detailed background, rainy neon alley, ramen shop, night",
);
assert.match(
  buildTaggedGalleryPicturePrompt("character-sheet", "1girl, auburn hair"),
  /^solo, character sheet, .*auburn hair$/u,
);

// A reshaped scene background keeps the scene: the distiller used to keep only the template's own tags.
const scene =
  "A rain-soaked neon alley behind a ramen shop at night, steam rising from vents, puddles reflecting pink signs. Style: anime. No text.";
for (const imageDefaults of [novelAiDefaults, openAiDefaults]) {
  const background = compileImagePrompt({
    kind: "background",
    prompt: scene,
    styleProfiles,
    styleProfileId: "auto",
    imageDefaults,
    applyPromptModeToSourcePrompt: true,
  });
  assert.match(background.prompt, /A rain-soaked neon alley behind a ramen shop at night/u, background.prompt);
  assert.match(background.prompt, /puddles reflecting pink signs, Style: anime/u, background.prompt);
  assert.match(background.negativePrompt, /\btext\b/u);
}

// "no humans" is a Danbooru scenery tag, not an exclusion: it stays in the prompt instead of putting "humans" in the
// negative prompt. A real "no text" still moves.
for (const applyPromptModeToSourcePrompt of [false, true]) {
  const tagged = compileImagePrompt({
    kind: "illustration",
    prompt: "no humans, scenery, alley, no text",
    styleProfiles,
    imageDefaults: novelAiDefaults,
    applyPromptModeToSourcePrompt,
  });
  assert.match(tagged.prompt, /\bno humans\b/u, tagged.prompt);
  assert.doesNotMatch(tagged.negativePrompt, /\bhumans\b/u, tagged.negativePrompt);
  assert.doesNotMatch(tagged.prompt, /no text/u, tagged.prompt);
}

// Prompt writers for a NovelAI connection are told to write tags, before the connection's own instructions.
const novelAiConnection = {
  provider: "image_generation",
  baseUrl: "https://image.novelai.net",
  imageService: "novelai",
  imagePromptInstructions: "  Prefer soft lighting.  ",
};
assert.equal(
  resolveImagePromptWriterInstructions(novelAiConnection),
  `${NOVELAI_TAG_PROMPT_INSTRUCTION}\nPrefer soft lighting.`,
);
assert.equal(
  resolveImagePromptWriterInstructions({ ...novelAiConnection, imagePromptInstructions: null }),
  NOVELAI_TAG_PROMPT_INSTRUCTION,
);
// A NovelAI host with no service set still counts.
assert.equal(
  resolveImagePromptWriterInstructions({ baseUrl: "https://image.novelai.net", imagePromptInstructions: "" }),
  NOVELAI_TAG_PROMPT_INSTRUCTION,
);
assert.equal(
  resolveImagePromptWriterInstructions({
    provider: "image_generation",
    baseUrl: "https://chatgpt.com/backend-api/codex",
    imageService: "codex_chatgpt",
    imagePromptInstructions: "Prefer soft lighting.",
  }),
  "Prefer soft lighting.",
);
assert.equal(resolveImagePromptWriterInstructions(null), null);

// Weather and time-of-day versions: tags for NovelAI, sentences for everyone else.
assert.equal(
  backgroundVersionTags("rain", "night", "outdoors"),
  "no humans, scenery, outdoors, rain, wet, puddle, night, night sky, moonlight",
);
assert.equal(backgroundVersionTags("acid-rain", "", "indoors"), "no humans, scenery, indoors, window, acid rain");
assert.match(backgroundVersionInstruction("rain", "night", "outdoors"), /^Repaint the reference image/u);

// Sticker and emoji sheets: tags with one expression tag per cell, on the green screen the client cuts them from.
assert.equal(
  buildTaggedGalleryPicturePrompt("sticker-sheet", "1girl, auburn hair", { expressions: ["Happy", "sad", " "] }),
  "chibi, sticker, multiple views, variations, grid, white outline, solo, 1girl, auburn hair, happy, sad, green background, simple background, no text",
);
assert.match(
  buildTaggedGalleryPicturePrompt("emoji-sheet", "1boy", {
    expressions: ["angry"],
    sheetBackground: "transparent background",
  }),
  /^chibi, emoji, .*1boy, angry, transparent background$/u,
);

// Game templates. NovelAI gets tags without the templates' sentences or request labels; others keep the templates.
const gameRequest = {
  chatId: "novelai-tags",
  imgModel: "",
  imgBaseUrl: "",
  imgApiKey: "",
  styleProfiles,
  styleProfileId: "auto",
};
const wren = {
  ...gameRequest,
  npcName: "Wren",
  appearance: "A barefoot eleven-year-old ferry girl who saw a knight's horse near the Bellspire, freckles, straw hat",
};
const novelAiNpc = await buildNpcPortraitProviderPrompt({ ...wren, imgDefaults: novelAiDefaults });
assert.match(novelAiNpc.prompt, /\b1girl, solo, portrait, upper body\b/u, novelAiNpc.prompt);
assert.doesNotMatch(
  novelAiNpc.prompt,
  /Required canonical|Unless the description|\badult\b|no humans/u,
  novelAiNpc.prompt,
);
// An old man stays an old man (QC Dec 8 p10-10): "old" makes him elderly, and the woman he speaks of doesn't make
// him one.
const tomas = {
  ...gameRequest,
  npcName: "Tomas",
  appearance: "An old man with a grey beard, mending nets; he talks about his late wife and her garden",
};
const novelAiTomas = await buildNpcPortraitProviderPrompt({ ...tomas, imgDefaults: novelAiDefaults });
assert.match(
  novelAiTomas.prompt,
  /\b1boy, solo, portrait, upper body, looking at viewer, centered composition, elderly\b/u,
);
const openAiTomas = await buildNpcPortraitProviderPrompt({ ...tomas, imgDefaults: openAiDefaults });
assert.match(openAiTomas.prompt, /^male\b[\s\S]*Appearance: elderly\b/u, openAiTomas.prompt);
// The horse the girl saw is not her species, on any connection.
const openAiNpc = await buildNpcPortraitProviderPrompt({ ...wren, imgDefaults: openAiDefaults });
assert.doesNotMatch(openAiNpc.prompt, /Appearance: horse|non-human subject/u, openAiNpc.prompt);
// "Avoid text, letters, UI, …" keeps every item out of the prompt and in the negative prompt.
assert.doesNotMatch(openAiNpc.prompt, /\b(?:letters|watermarks|four-image grids)\b/u, openAiNpc.prompt);
assert.match(openAiNpc.negativePrompt, /\bwatermarks\b.*\bfour-image grids\b/u, openAiNpc.negativePrompt);

const illustration = {
  ...gameRequest,
  prompt:
    "Create a cinematic game scene illustration for the current moment.\nNarration: A Hush Wraith drifts out of the reedbed mist, a Smiling Sleeper shambling behind it.",
  title: "Manual scene illustration",
  reason: "Manual Gallery Illustrate request",
  characters: ["Marta"],
  characterDescriptions: ["Marta's Appearance: 1girl, red hair, chainmail"],
  artStyle: "painterly",
};
const novelAiScene = await buildSceneIllustrationProviderPrompt({ ...illustration, imgDefaults: novelAiDefaults });
assert.match(novelAiScene.prompt, /A Hush Wraith drifts out of the reedbed mist/u, novelAiScene.prompt);
assert.match(novelAiScene.prompt, /1girl, red hair, chainmail, painterly$/u, novelAiScene.prompt);
assert.doesNotMatch(novelAiScene.prompt, /Create a cinematic|Narration:|Manual|Characters:|Appearance:/u);
const openAiScene = await buildSceneIllustrationProviderPrompt({ ...illustration, imgDefaults: openAiDefaults });
assert.match(openAiScene.prompt, /A Hush Wraith drifts out of the reedbed mist/u, openAiScene.prompt);
assert.doesNotMatch(openAiScene.prompt, /Manual/u, openAiScene.prompt);

const novelAiLocation = await buildBackgroundProviderPrompt({
  ...gameRequest,
  imgDefaults: novelAiDefaults,
  locationSlug: "bell-town",
  sceneDescription: "river town with a bell tower in fog",
  genre: "fantasy",
  imagePromptInstructions: "muted colors",
});
assert.equal(
  novelAiLocation.prompt,
  "no humans, scenery, landscape, wide shot, detailed background, river town with a bell tower in fog, fantasy, muted colors",
);

// "Make a version" repaints the original with img2img on native NovelAI (a reference picture is only a likeness
// there, and a different place came back); other connections keep it as the canvas.
assert.deepEqual(
  weatherVersionPictureInput(
    {
      imgSource: "novelai",
      imgService: "novelai",
      imgBaseUrl: "https://image.novelai.net",
      imgModel: "nai-diffusion-4-5-full",
    },
    "BASE64",
  ),
  { editMode: "img2img", sourceImage: "BASE64", strength: 0.72 },
);
assert.deepEqual(
  weatherVersionPictureInput(
    {
      imgSource: "codex_chatgpt",
      imgService: "codex_chatgpt",
      imgBaseUrl: "https://chatgpt.com/backend-api/codex",
      imgModel: "",
    },
    "BASE64",
  ),
  { referenceImage: "BASE64", referenceIsCanvas: true },
);

// A prose model (Codex) gets the version as whole sentences: cut into comma clauses it read as a caption, and the
// picture came back almost unchanged.
const codexVersion = await buildBackgroundProviderPrompt({
  ...gameRequest,
  imgDefaults: openAiDefaults,
  locationSlug: "mountain_lake.jpg",
  sceneDescription: backgroundVersionInstruction("storm", "sunset", "outdoors"),
  providerReadyPrompt: true,
  preserveFullBackgroundPrompt: true,
});
assert.match(codexVersion.prompt, /different time of day\. Keep the exact same location/u, codexVersion.prompt);
assert.match(codexVersion.prompt, /The change must be obvious at a glance/u);

// NovelAI can't be held to a sticker grid by tags (asked for 4 it drew 12), so it draws each sticker on its own
// picture, with no sheet tags, and the server lays them out: exactly one sticker per cell on a flat green sheet,
// though each picture came on a slightly different green.
assert.equal(
  buildTaggedGalleryPicturePrompt("sticker-sheet", "1girl, red hair", { expressions: ["happy"], single: true }),
  "chibi, sticker, white outline, solo, 1girl, red hair, happy, green background, simple background, no text",
);
{
  const sharp = createRequire(new URL("../../../packages/server/package.json", import.meta.url))("sharp");
  const sticker = (green: string) =>
    sharp({ create: { width: 64, height: 64, channels: 3, background: green } })
      .composite([
        {
          input: { create: { width: 24, height: 24, channels: 3, background: "#d04060" } },
          left: 20,
          top: 20,
        },
      ])
      .png()
      .toBuffer();
  const sheet = await composeGallerySheet(
    [await sticker("#10f020"), await sticker("#30e010"), await sticker("#00ff00")],
    { cols: 2, rows: 2, width: 200, height: 200, seeThrough: false },
  );
  const { data, info } = await sharp(sheet).raw().toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height], [200, 200]);
  const pixel = (x: number, y: number) => [
    ...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3),
  ];
  assert.deepEqual(pixel(55, 15), [0, 255, 0], "the first sticker's own green became sheet green");
  assert.deepEqual(pixel(150, 15), [0, 255, 0], "and the second's");
  assert.deepEqual(pixel(50, 50), [208, 64, 96], "the drawing stays");
  assert.deepEqual(pixel(150, 150), [0, 255, 0], "an empty cell is sheet green");
}

console.log("novelai tag prompts: ok");

// A character sheet's template owns its layout and plain backdrop: the profile's scene tags (Danbooru's
// "cinematic composition, dramatic lighting") stay out of it. An avatar and a background keep their profile tags.
{
  const sheetPrompt = compileImagePrompt({
    kind: "illustration",
    prompt: buildTaggedGalleryPicturePrompt("character-sheet", "1girl, red hair"),
    styleProfiles,
    styleProfileId: "danbooru",
    imageDefaults: novelAiDefaults,
    omitProfileSubjectTags: galleryPictureTemplateOwnsLayout("character-sheet"),
  }).prompt;
  assert.match(sheetPrompt, /simple background/);
  assert.doesNotMatch(sheetPrompt, /dramatic lighting|cinematic composition|visual novel CG/);
  for (const purpose of ["cover", "sticker-sheet", "emoji-sheet"]) assert.ok(galleryPictureTemplateOwnsLayout(purpose));
  for (const purpose of ["avatar", "background", undefined])
    assert.equal(galleryPictureTemplateOwnsLayout(purpose), false);
}
