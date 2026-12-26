import assert from "node:assert/strict";
import { LIMITS } from "../../../packages/shared/src/constants/defaults.js";
import {
  noodleTimelineVoiceDefaultText,
  NOODLE_ADULT_PLATFORM_POLICY,
  NOODLE_CONGRUENCY_INSTRUCTION,
  NOODLE_CREATIVE_FORMAT_INSTRUCTIONS,
  noodleCreativeFormatInstructions,
  NOODLE_LEGACY_TONE_INSTRUCTION,
  NOODLE_PERSONA_AUTHORSHIP_INSTRUCTION,
  NOODLE_PERSONA_IDENTITY_INSTRUCTION,
  NOODLE_RANDOM_USER_TREATMENT_INSTRUCTION,
  NOODLE_TONE_INSTRUCTIONS,
  NOODLE_TIMELINE_BASE_DEFAULT_PROMPT,
} from "../../../packages/server/src/services/noodle/noodle-prompt.js";
import { resolveIllustratorCharacterReferences } from "../../../packages/server/src/services/image/illustrator-references.js";
import { resolveStoredMaxTokens } from "../../../packages/server/src/services/generation/generation-parameters.js";
import { clampGenerationMaxOutputTokens } from "../../../packages/server/src/services/generation/output-token-limits.js";
import {
  NOODLE_IMAGE_POST,
  NOODLE_TIMELINE_BASE,
  NOODLE_TIMELINE_VOICE,
} from "../../../packages/server/src/services/prompt-overrides/registry/noodle.js";

assert.strictEqual(resolveStoredMaxTokens(null, 6144), 6144);
assert.strictEqual(resolveStoredMaxTokens({}, 6144), 6144);
assert.strictEqual(resolveStoredMaxTokens({ imageGenerationSource: "comfyui" }, 6144), 6144);
assert.strictEqual(
  resolveStoredMaxTokens(JSON.stringify({ maxTokens: 16_000, enabledParameters: { maxTokens: true } }), 6144),
  16_000,
);
assert.strictEqual(resolveStoredMaxTokens({ maxTokens: 16_000, enabledParameters: { maxTokens: false } }, 6144), 6144);
assert.strictEqual(
  clampGenerationMaxOutputTokens({
    provider: "custom",
    model: "kimi-k2.7",
    maxTokens: resolveStoredMaxTokens({ maxTokens: 16_000 }, 6144),
    maxTokensOverride: 8192,
  }),
  8192,
);

assert.match(NOODLE_PERSONA_AUTHORSHIP_INSTRUCTION, /controlled exclusively by the user/u);
assert.match(
  NOODLE_PERSONA_AUTHORSHIP_INSTRUCTION,
  /Never generate posts, replies, likes, reposts, poll votes, or follows/u,
);
assert.match(NOODLE_PERSONA_IDENTITY_INSTRUCTION, /separate user identity/);
assert.match(
  NOODLE_TIMELINE_BASE_DEFAULT_PROMPT,
  /^You write a fake social media timeline for Marinara Engine's in-app parody site called Noodle\./u,
);
assert.equal(NOODLE_TIMELINE_BASE_DEFAULT_PROMPT.includes(NOODLE_ADULT_PLATFORM_POLICY), true);
assert.equal(NOODLE_TIMELINE_BASE_DEFAULT_PROMPT.includes(NOODLE_PERSONA_AUTHORSHIP_INSTRUCTION), true);
assert.equal(NOODLE_TIMELINE_BASE_DEFAULT_PROMPT.includes(NOODLE_PERSONA_IDENTITY_INSTRUCTION), true);
assert.match(NOODLE_TIMELINE_BASE_DEFAULT_PROMPT, /Return JSON only\. No prose outside the JSON object\.$/u);
assert.equal(NOODLE_TIMELINE_BASE.defaultBuilder({}), NOODLE_TIMELINE_BASE_DEFAULT_PROMPT);
assert.equal(NOODLE_CREATIVE_FORMAT_INSTRUCTIONS.length, 3);
assert.match(NOODLE_CREATIVE_FORMAT_INSTRUCTIONS[0], /create polls in their own posts and vote in polls/u);
assert.match(NOODLE_CREATIVE_FORMAT_INSTRUCTIONS[0], /polls are optional, not a quota/u);
assert.match(NOODLE_CREATIVE_FORMAT_INSTRUCTIONS[1], /Standard Unicode emojis are allowed in post and reply content/u);
assert.match(NOODLE_CREATIVE_FORMAT_INSTRUCTIONS[1], /not every post or reply needs one/u);
assert.match(NOODLE_CREATIVE_FORMAT_INSTRUCTIONS[2], /allowed to be assholes to each other/u);
assert.match(NOODLE_CREATIVE_FORMAT_INSTRUCTIONS[2], /revive old grievances, form rivalries/u);
assert.match(NOODLE_CREATIVE_FORMAT_INSTRUCTIONS[2], /permission, not a quota/u);
assert.doesNotMatch(noodleCreativeFormatInstructions(false).join("\n"), /random users?/iu);
assert.match(noodleCreativeFormatInstructions(false)[0] ?? "", /^- Characters may create polls/u);

assert.equal(NOODLE_TONE_INSTRUCTIONS.length, 2);
assert.match(NOODLE_TONE_INSTRUCTIONS[0], /must come from each character's own Personality\/Description\/Backstory/u);
assert.match(NOODLE_TONE_INSTRUCTIONS[0], /Do not make every account sound equally enthusiastic/u);
assert.match(NOODLE_TONE_INSTRUCTIONS[1], /ground yourself in that account's stated personality traits/u);
assert.match(NOODLE_TONE_INSTRUCTIONS[1], /should not sound like an enthusiastic extrovert/u);
assert.match(NOODLE_CONGRUENCY_INSTRUCTION, /react to, quote, subtweet, or argue with each other's posts/u);

// Source the appearance block from the real resolver rather than a hand-written string, so the
// shared block's framing is covered by this test and not only the Noodle-side template.
const noodleImageReferences = await resolveIllustratorCharacterReferences({
  charactersStore: { list: async () => [] },
  chatCharacters: [{ id: "dottore", name: "Dottore", avatarPath: null, appearance: "blue hair and a white mask" }],
  persona: null,
  requestedNames: ["Dottore"],
  promptText: "Dottore",
  includeReferenceImages: false,
});
assert.equal(noodleImageReferences.appearanceBlock, "Dottore's Appearance: blue hair and a white mask");

const defaultNoodleImagePrompt = NOODLE_IMAGE_POST.defaultBuilder({
  authorName: "Dottore",
  postContent: "This entire post must not be sent to ComfyUI.",
  draftPrompt: "cel-shaded laboratory selfie",
  userInstructions: "Create a social-media-ready character image. Mention build, clothing, pose, lighting.",
  characterDescription: noodleImageReferences.appearanceBlock ?? "",
  characterPersonality: "precise, arrogant, impatient",
  characterImageInstructions: "stark lab photography with cold lighting",
});
assert.match(defaultNoodleImagePrompt, /^cel-shaded laboratory selfie/u);
assert.match(defaultNoodleImagePrompt, /Dottore's Appearance: blue hair and a white mask/u);
assert.doesNotMatch(defaultNoodleImagePrompt, /Character appearance notes:/u);
assert.doesNotMatch(defaultNoodleImagePrompt, /This entire post/u);
assert.doesNotMatch(defaultNoodleImagePrompt, /Output only|Draft image idea|Post text/u);

// The image model must never receive text written for a language model. Settings instructions go
// to the timeline model instead, and the surviving blocks carry no labels or framing sentences.
assert.doesNotMatch(defaultNoodleImagePrompt, /social-media-ready character image|Mention build/u);
assert.doesNotMatch(
  defaultNoodleImagePrompt,
  /Character personality and traits:|Character-specific image instructions:|Let these traits naturally influence/u,
);
// The poster's personality and image habits guide the Noodle package's image-prompt rewrite, not the
// image model, so the default no longer pastes them (Noodle 1.5.2, Pasta-Devs/Marinara-Agents#1278).
// This mirrors the package-owned default; keep the two in step.
assert.doesNotMatch(defaultNoodleImagePrompt, /precise, arrogant, impatient/u);
assert.doesNotMatch(defaultNoodleImagePrompt, /stark lab photography/u);
assert.equal(
  defaultNoodleImagePrompt,
  `cel-shaded laboratory selfie\n\n${noodleImageReferences.appearanceBlock}`,
  "the default sends the visual idea and appearance notes only",
);

// The Noodle package caps its lorebook budget at this shared limit.
assert.equal(LIMITS.NOODLE_LOREBOOK_TOKEN_BUDGET_MAX, 8192);

// noodleTimelineVoiceDefaultText(enhanced) feeds the "Noodle Timeline Voice & Tone" prompt
// override default (NOODLE_TIMELINE_VOICE.defaultBuilder). `enhanced=false` (the setting's
// default, enableEnhancedTimelineWriting off) must reproduce the exact pre-toggle text so
// existing users see no change until they opt in; `enhanced=true` is the new tone/congruency text.
assert.match(NOODLE_RANDOM_USER_TREATMENT_INSTRUCTION, /Random user accounts are not characters/u);
const expectedLegacyVoiceText = [
  NOODLE_LEGACY_TONE_INSTRUCTION,
  NOODLE_RANDOM_USER_TREATMENT_INSTRUCTION,
  ...NOODLE_CREATIVE_FORMAT_INSTRUCTIONS,
].join("\n");
const expectedEnhancedVoiceText = [
  ...NOODLE_TONE_INSTRUCTIONS,
  NOODLE_RANDOM_USER_TREATMENT_INSTRUCTION,
  ...NOODLE_CREATIVE_FORMAT_INSTRUCTIONS,
  NOODLE_CONGRUENCY_INSTRUCTION,
].join("\n");
assert.equal(noodleTimelineVoiceDefaultText(false), expectedLegacyVoiceText);
assert.equal(noodleTimelineVoiceDefaultText(true), expectedEnhancedVoiceText);
assert.equal(
  noodleTimelineVoiceDefaultText(false, false),
  [NOODLE_LEGACY_TONE_INSTRUCTION, ...noodleCreativeFormatInstructions(false)].join("\n"),
);
assert.equal(NOODLE_TIMELINE_VOICE.key, "noodle.timelineVoice");
assert.equal(NOODLE_TIMELINE_VOICE.defaultBuilder({ enhanced: "false" }), expectedLegacyVoiceText);
assert.equal(NOODLE_TIMELINE_VOICE.defaultBuilder({ enhanced: "true" }), expectedEnhancedVoiceText);
assert.doesNotMatch(
  NOODLE_TIMELINE_VOICE.defaultBuilder({ enhanced: "false", allowRandomUsers: "false" }),
  /random users?/iu,
);
assert.equal(NOODLE_TIMELINE_VOICE.defaultBuilder({ enhanced: "garbage" }), expectedLegacyVoiceText);

console.info("Noodle prompt regression passed.");
