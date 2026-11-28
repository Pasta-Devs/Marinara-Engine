// NovelAI's image models are trained on Danbooru tags, so whatever builds a prompt for a NovelAI connection writes
// tags: prose profiles (Auto, Natural, Hybrid) are used as Danbooru there, prompt writers are told to write tags,
// and the built-in sentence templates (avatar sheets, weather versions) have tag forms. Scene backgrounds also keep
// their scene when a tag grammar reshapes them, on every connection.
import assert from "node:assert/strict";
import {
  backgroundVersionInstruction,
  backgroundVersionTags,
  compileImagePrompt,
  createDefaultImageStyleProfileSettings,
  NOVELAI_TAG_PROMPT_INSTRUCTION,
  normalizeImageGenerationProfile,
  resolveImagePromptModeForService,
} from "../../../packages/shared/src/index.js";
import { resolveImagePromptWriterInstructions } from "../../../packages/server/src/services/generation/image-prompt-instructions.js";
import {
  buildAvatarPortraitLeadPrompt,
  buildTaggedGalleryPicturePrompt,
} from "../../../packages/server/src/services/image/avatar-generation-prompt.js";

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
  buildAvatarPortraitLeadPrompt({
    name: "Delaney",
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

console.log("novelai tag prompts: ok");
