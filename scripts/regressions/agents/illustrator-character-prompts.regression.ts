// Guards native NovelAI per-character captions for the roleplay Illustrator.
//
// The storyboard planner already emits characterPrompts with normalized centers; the Illustrator
// reuses the same sanitizer and instruction block, and the caption cap follows the model:
// V5 accepts 22 characters while V4/V4.5 stop at 6. Anything past the cap used to be dropped
// silently, and a non-NovelAI connection must never receive the instruction at all.
import assert from "node:assert/strict";
import {
  buildIllustratorCharacterPromptInstruction,
  buildMariCharacterPromptRules,
  buildStoryboardCharacterPromptInstruction,
  buildUncaptionedCharacterAppearanceBlock,
  readCharacterPrompts,
  resolveNovelAiCharacterPromptLimit,
  sanitizeCharacterPrompts,
  supportsNovelAiCharacterPrompts,
} from "../../../packages/server/src/services/image/character-prompts.js";
import {
  illustratorAttachesCardAppearance,
  illustratorCaptionMemory,
  resolveIllustratorCharacterPromptInstruction,
} from "../../../packages/server/src/services/generation/illustrator-background-generation.js";
import {
  buildManualIllustratorCharacterPromptInstruction,
  readManualIllustratorPickedCast,
  resolveManualIllustratorCastNames,
  runManualIllustratorRequest,
  withManualIllustratorCast,
  withManualIllustratorCastRequest,
} from "../../../packages/server/src/services/generation/illustrator-manual-prompt-generation.js";
import { makeCapturingProvider, makeRegressionAgentConfig } from "../fixtures/prompt-helpers.js";
import {
  illustratorCastNameMatches,
  selectIllustratorNamedCast,
} from "../../../packages/server/src/services/image/illustrator-references.js";
import {
  readWriterReferenceNames,
  WRITER_REFERENCE_NAMES_MEMORY_KEY,
} from "../../../packages/server/src/services/image/writer-reference-pictures.js";
import { parseIllustratorCharacterNames } from "../../../packages/server/src/routes/generate/retry-agents-route.js";
import { readFileSync } from "node:fs";

// Caption cap follows the model generation.
assert.equal(resolveNovelAiCharacterPromptLimit("nai-diffusion-5-full"), 22);
assert.equal(resolveNovelAiCharacterPromptLimit("nai-diffusion-5-curated"), 22);
assert.equal(resolveNovelAiCharacterPromptLimit("nai-diffusion-4-5-full"), 6);
assert.equal(resolveNovelAiCharacterPromptLimit("nai-diffusion-4-curated-preview"), 6);

// Only a native NovelAI connection on a V4+ model can take structured captions.
assert.equal(
  supportsNovelAiCharacterPrompts({ model: "nai-diffusion-5-full", baseUrl: "https://image.novelai.net" }),
  true,
);
assert.equal(
  supportsNovelAiCharacterPrompts({ model: "nai-diffusion-3", baseUrl: "https://image.novelai.net" }),
  false,
  "V3 has no character captions",
);
assert.equal(
  supportsNovelAiCharacterPrompts({ model: "nai-diffusion-5-full", baseUrl: "https://linkapi.ai/v1" }),
  false,
  "proxies speak OpenAI chat completions, not the native NovelAI body",
);
assert.equal(
  supportsNovelAiCharacterPrompts({ model: "aMixIllustrious_aMix.safetensors", baseUrl: "http://127.0.0.1:8188" }),
  false,
);

// Sanitizer: name matching, dedupe, position clamping, defaults, and the cap.
const roster = ["Imogen McSweeney", "Vivianne", "Bartender"];
const sanitized = sanitizeCharacterPrompts(
  [
    { name: "imogen mcsweeney", prompt: "  girl, copper hair,   green eyes ", position: { x: 1.4, y: -0.2 } },
    { name: "Imogen McSweeney", prompt: "duplicate entry must be dropped" },
    { name: "Nobody Here", prompt: "unknown names are dropped" },
    {
      name: "Vivianne",
      prompt: "girl, platinum hair",
      negativePrompt: "copper hair",
      position: { x: 0.333, y: "0.5" },
    },
    { name: "Bartender", prompt: "" },
  ],
  roster,
  22,
);
assert.equal(sanitized.length, 2, "duplicate, unknown, and empty entries are dropped");
assert.equal(sanitized[0]!.name, "Imogen McSweeney", "matched name keeps the roster spelling");
assert.equal(sanitized[0]!.prompt, "girl, copper hair, green eyes", "whitespace is compacted");
assert.deepEqual(sanitized[0]!.position, { x: 1, y: 0 }, "positions clamp to the unit square");
assert.equal(sanitized[1]!.negativePrompt, "copper hair");
assert.deepEqual(sanitized[1]!.position, { x: 0.33, y: 0.5 }, "positions round to two decimals and coerce strings");
const longCaption = "embroidered silver threads, ".repeat(100) + "opal antlers";
const longExclusions = "incorrect fur markings, ".repeat(100) + "missing anklets";
const fullCaption = sanitizeCharacterPrompts(
  [{ name: roster[0], prompt: longCaption, negativePrompt: longExclusions }],
  roster,
  22,
)[0]!;
assert.equal(fullCaption.prompt, longCaption, "the character caption is not clipped at 1,400 characters");
assert.equal(fullCaption.negativePrompt, longExclusions, "character exclusions are not clipped at 700 characters");

const noPositions = sanitizeCharacterPrompts(
  [
    { name: "Imogen McSweeney", prompt: "girl" },
    { name: "Vivianne", prompt: "girl" },
  ],
  roster,
  22,
);
assert.deepEqual(
  noPositions.map((entry) => "position" in entry),
  [false, false],
  "a caption without a position stays without one, so NovelAI places it (#10018)",
);

const crowd = Array.from({ length: 10 }, (_, index) => `Colonist ${index + 1}`);
const crowdPrompts = crowd.map((name) => ({ name, prompt: `girl, ${name}` }));
assert.equal(sanitizeCharacterPrompts(crowdPrompts, crowd, 6).length, 6, "V4.5 cap keeps the first six");
assert.equal(sanitizeCharacterPrompts(crowdPrompts, crowd, 22).length, 10, "V5 keeps every entry under 22");
assert.equal(sanitizeCharacterPrompts(crowdPrompts, [], 22).length, 0, "no roster means no captions");

// Instruction block names the field and the cap so the prompt writer stays inside it.
const instruction = buildIllustratorCharacterPromptInstruction(22);
assert.match(instruction, /characterPrompts/);
assert.match(instruction, /\b22\b/);
assert.match(instruction, /source#/, "action-role syntax is taught");
assert.match(instruction, /x 0 left to 1 right/, "position semantics are taught");
// #10018: one caption per visible named character, a solo one included, so fixed traits always have a caption.
assert.match(instruction, /even when only one is visible, spelled exactly as in "characters"/u);
assert.match(instruction, /No visible named character: return \[\]/u);
assert.match(instruction, /"position": leave it out unless the scene has a clear layout/u);
assert.match(instruction, /"position"\?: \{/u, "the shape marks position optional");
assert.doesNotMatch(instruction, /zero or one|two or more/iu, "no rule leaves a lone character without a caption");
// Game storyboards and Professor Mari follow the same rules in their own fields.
const storyboardInstruction = buildStoryboardCharacterPromptInstruction(6);
assert.match(storyboardInstruction, /Extend every keyframe with "characterPrompts"/u);
assert.match(storyboardInstruction, /even when only one is visible, spelled exactly as in keyframe\.characters/u);
assert.match(storyboardInstruction, /Base keyframe\.imagePrompt:/u);
assert.match(storyboardInstruction, /At most 6;/u);
const mariRules = buildMariCharacterPromptRules(22).join("\n");
assert.match(mariRules, /--character-prompts/u);
assert.match(mariRules, /even when only one is visible\. No visible named character: leave --character-prompts out\./u);
assert.match(mariRules, /Base --prompt:/u);
assert.doesNotMatch(mariRules, /zero or one|two or more/iu);

// The resolver only produces an instruction for a native NovelAI image connection.
type FakeConnection = {
  id: string;
  model: string;
  baseUrl: string;
  imageService?: string | null;
  imageGenerationSource?: string | null;
};
const naiConnection: FakeConnection = {
  id: "nai",
  model: "nai-diffusion-5-full",
  baseUrl: "https://image.novelai.net",
  imageService: "novelai",
};
const comfyConnection: FakeConnection = {
  id: "comfy",
  model: "aMixIllustrious_aMix.safetensors",
  baseUrl: "http://127.0.0.1:8188",
  imageService: "comfyui",
};
const fakeStore = (connections: FakeConnection[], defaultId: string | null) => ({
  getWithKey: async (id: string) => connections.find((entry) => entry.id === id) ?? null,
  getDefaultForImageGeneration: async () => connections.find((entry) => entry.id === defaultId) ?? null,
});
const illustratorAgent = (imageConnectionId: string | null) => ({ settings: { imageConnectionId } }) as never;

const viaAgentSetting = await resolveIllustratorCharacterPromptInstruction({
  connections: fakeStore([naiConnection, comfyConnection], "comfy") as never,
  illustratorAgent: illustratorAgent("nai"),
  chatMode: "roleplay",
  chatMetadata: {},
});
assert.match(viaAgentSetting.instruction, /characterPrompts/, "agent-level NovelAI connection enables captions");
assert.equal(viaAgentSetting.limit, 22);

const viaDefault = await resolveIllustratorCharacterPromptInstruction({
  connections: fakeStore([naiConnection, comfyConnection], "nai") as never,
  illustratorAgent: illustratorAgent(null),
  chatMode: "roleplay",
  chatMetadata: {},
});
assert.match(viaDefault.instruction, /characterPrompts/, "default image connection is honoured");

const chatOverride = await resolveIllustratorCharacterPromptInstruction({
  connections: fakeStore([naiConnection, comfyConnection], "nai") as never,
  illustratorAgent: illustratorAgent("nai"),
  chatMode: "roleplay",
  chatMetadata: { illustratorImageConnectionId: "comfy" },
});
assert.equal(chatOverride.instruction, "", "a chat pinned to ComfyUI gets no NovelAI instruction");
assert.equal(chatOverride.limit, 0);

console.log("illustrator character prompts regression passed");

// The manual Illustration button keeps the raw captions on its plan so dispatch can validate them.
{
  const { parseManualIllustratorPromptPlan } =
    await import("../../../packages/server/src/services/generation/illustrator-manual-prompt-generation.js");
  const plan = parseManualIllustratorPromptPlan({
    prompt: "2girls, tavern",
    characters: ["Imogen McSweeney", "Vivianne"],
    characterPrompts: [{ name: "Vivianne", prompt: "girl, platinum hair" }],
  });
  assert.ok(plan);
  assert.equal(plan!.characterPrompts.length, 1, "manual plan keeps characterPrompts for dispatch-time validation");
  assert.equal(
    parseManualIllustratorPromptPlan({ prompt: "1girl" })!.characterPrompts.length,
    0,
    "missing characterPrompts parse as an empty list",
  );
}

// The agent executor only renders the block the host resolved; anything else stays silent.
{
  const { buildIllustratorCharacterPromptInstructionBlock } =
    await import("../../../packages/server/src/services/agents/agent-executor.js");
  assert.equal(buildIllustratorCharacterPromptInstructionBlock(undefined), "");
  assert.equal(buildIllustratorCharacterPromptInstructionBlock(42), "");
  assert.equal(
    buildIllustratorCharacterPromptInstructionBlock(buildIllustratorCharacterPromptInstruction(22)),
    buildIllustratorCharacterPromptInstruction(22),
  );
}

console.log("illustrator character prompts regression (manual + executor) passed");

// Card appearance reaches the prompt writer as a reference block; the writer decides how to use it.
{
  const { buildCharacterAppearanceReferenceBlock, splitEnsembleAppearance } =
    await import("../../../packages/server/src/services/image/character-prompts.js");
  const sourced = buildIllustratorCharacterPromptInstruction(22);
  assert.match(sourced, /verbatim/i, "Danbooru-tagged card appearance is to be copied verbatim");
  assert.match(sourced, /outfit/i, "clothing is sourced from the tracker outfit");

  const ensemble =
    "[MALI] petite, tan, black hair, thong | [DARCIE] 1girl, solo, toned, pale skin, blue hair |, [ZOE] short hair";
  const segments = splitEnsembleAppearance(ensemble);
  assert.deepEqual(
    segments?.map((entry) => entry.name),
    ["MALI", "DARCIE", "ZOE"],
    "bracket markers split the block, with or without a stray comma after the pipe",
  );
  assert.equal(segments?.[0]?.appearance, "petite, tan, black hair, thong");
  assert.equal(splitEnsembleAppearance("1girl, solo, red hair"), null, "single-character blocks are not split");

  const block = buildCharacterAppearanceReferenceBlock([
    { name: "Darcie and Mali", appearance: ensemble },
    { name: "Blake", appearance: "A tall man with black hair and green eyes." },
    { name: "Empty", appearance: "   " },
  ]);
  assert.match(block, /<character_appearance_reference>/);
  assert.match(block, /\[MALI\] petite, tan, black hair, thong/, "ensemble segments are listed per character");
  assert.match(block, /\[DARCIE\] 1girl, solo, toned, pale skin, blue hair/);
  assert.match(block, /\[ZOE\] short hair/, "every segment is offered; the writer picks who is visible");
  assert.match(block, /\[Blake\] A tall man with black hair and green eyes\./, "single cards keep their own name");
  assert.doesNotMatch(block, /\[Empty\]/, "blank appearance fields are skipped");
  assert.match(block, /verbatim/i, "fixed traits are to be copied verbatim into the caption");
  assert.match(block, /outfit|clothing/i, "clothing tags are a default the scene or tracker overrides");
  assert.equal(buildCharacterAppearanceReferenceBlock([]), "", "no appearance means no block");
  const customReference = buildCharacterAppearanceReferenceBlock([{ name: "Blake", appearance: "silver hair" }], false);
  assert.match(customReference, /\[Blake\] silver hair/);
  assert.match(customReference, /instead of the normal card appearance/);
  assert.doesNotMatch(customReference, /Danbooru|caption|Do not repeat/);

  const oversized = buildCharacterAppearanceReferenceBlock(
    Array.from({ length: 40 }, (_, index) => ({ name: `Colonist ${index + 1}`, appearance: "x".repeat(400) })),
  );
  for (let index = 0; index < 40; index += 1) {
    assert.ok(oversized.includes(`[Colonist ${index + 1}] ${"x".repeat(400)}`), "every appearance is retained");
  }
}

// #10009: per-character negative tags reach only the prompt writer, which is their one owner.
{
  const {
    buildCharacterAppearanceReferenceBlock,
    buildIllustratorImageNegativeTags,
    IMAGE_NEGATIVE_TAGS_MEMORY_KEY,
    readIllustratorImageNegativeTags,
  } = await import("../../../packages/server/src/services/image/character-prompts.js");

  const map = buildIllustratorImageNegativeTags(
    [
      { id: "char-1", imageNegativeTags: "bangs, blunt bangs" },
      { id: "char-2", imageNegativeTags: "" },
    ],
    { id: "persona-1", imageNegativeTags: "glasses" },
  );
  assert.deepEqual(map, { "char-1": "bangs, blunt bangs", "persona-1": "glasses" }, "empty negatives are left out");
  assert.equal(buildIllustratorImageNegativeTags([{ id: "char-1" }], { id: null, imageNegativeTags: "x" }), null);
  const memory = { [IMAGE_NEGATIVE_TAGS_MEMORY_KEY]: map };
  assert.equal(readIllustratorImageNegativeTags(memory, "char-1"), "bangs, blunt bangs");
  assert.equal(readIllustratorImageNegativeTags(memory, "char-2"), null);
  assert.equal(readIllustratorImageNegativeTags(memory, null), null);

  const native = buildCharacterAppearanceReferenceBlock([
    { name: "Kakeru", appearance: "1girl, long hair, swept back hair", negativeTags: "bangs,   blunt bangs" },
    { name: "Raven", appearance: "1girl, short hair, bob cut" },
  ]);
  assert.match(native, /\[Kakeru\] 1girl, long hair, swept back hair/);
  assert.match(native, /\[Kakeru\] Negative tags: bangs, blunt bangs/, "negatives get their own line");
  assert.doesNotMatch(native, /\[Raven\] Negative tags/, "a card without negatives gets no negative line");
  // #10061: the chat's worn outfit gets its own line, so no label sits inside a tag run the writer copies.
  const dressed = buildCharacterAppearanceReferenceBlock([
    {
      name: "Raven",
      appearance: "1girl, short hair",
      outfit: "Outfit (White Raven): white dress",
      negativeTags: "hat",
    },
  ]);
  assert.match(
    dressed,
    /\[Raven\] 1girl, short hair\n\[Raven\] Outfit \(White Raven\): white dress\n\[Raven\] Negative tags: hat/u,
  );
  assert.match(dressed, /A "\[Name\] Outfit \(name\):" line is what this chat dressed them in/u);
  assert.match(native, /verbatim into that character's caption negativePrompt/);
  // #10018: a lone character has a caption too, so every visible character's negatives go in its
  // own caption negativePrompt, never the picture's top-level one.
  assert.match(
    native,
    /When they are visible, copy those tags verbatim into that character's caption negativePrompt, unless a tag directly conflicts/u,
    "every visible character's negatives go in its own caption",
  );
  assert.doesNotMatch(native, /top-level "negativePrompt"/u, "no top-level route for a lone character on NovelAI");
  assert.match(native, /directly conflicts with what the scene describes/, "the scene may overrule a tag");
  assert.match(native, /Never put them in a positive prompt/);

  const shared = buildCharacterAppearanceReferenceBlock(
    [{ name: "Kakeru", appearance: "long hair", negativeTags: "bangs" }],
    false,
  );
  assert.match(shared, /\[Kakeru\] Negative tags: bangs/);
  assert.match(shared, /only visible character, copy those tags verbatim into the top-level "negativePrompt"/);
  assert.match(shared, /several characters are visible, leave them out of "negativePrompt"/);
  assert.doesNotMatch(shared, /caption/, "no caption wording without native captions");

  const withoutNegatives = buildCharacterAppearanceReferenceBlock([{ name: "Raven", appearance: "short hair" }]);
  assert.doesNotMatch(withoutNegatives, /Negative tags/, "the rule only appears when a card has negatives");

  const negativesOnly = buildCharacterAppearanceReferenceBlock([
    { name: "Kakeru", appearance: "", negativeTags: "bangs" },
  ]);
  assert.match(negativesOnly, /\[Kakeru\] Negative tags: bangs/, "negatives without appearance still reach the writer");
  assert.doesNotMatch(negativesOnly, /\[Kakeru\] (?!Negative)/u, "no empty appearance line");

  const ensemble = buildCharacterAppearanceReferenceBlock([
    { name: "Duo", appearance: "[MALI] black hair | [ZOE] short hair", negativeTags: "hat" },
  ]);
  assert.match(ensemble, /\[MALI\] Negative tags: hat/, "an ensemble card's negatives go to each named character");
  assert.match(ensemble, /\[ZOE\] Negative tags: hat/);

  // Without NovelAI captions the server appends the appearance, so the writer gets the negatives alone.
  const { buildCharacterNegativeTagsReferenceBlock } =
    await import("../../../packages/server/src/services/image/character-prompts.js");
  const alone = buildCharacterNegativeTagsReferenceBlock([
    { name: "Kakeru", appearance: "1girl, long hair", negativeTags: "bangs" },
    { name: "Raven", appearance: "short hair" },
    { name: "Duo", appearance: "[MALI] black hair | [ZOE] short hair", negativeTags: "hat" },
  ]);
  assert.match(alone, /^<character_negative_tags>/u);
  assert.match(alone, /\[Kakeru\] Negative tags: bangs/);
  assert.match(alone, /\[MALI\] Negative tags: hat/);
  assert.match(alone, /When several characters are visible, leave them out of "negativePrompt"/u);
  assert.doesNotMatch(alone, /long hair|short hair|black hair|\[Raven\]/u, "no appearance: the server appends that");
  assert.equal(buildCharacterNegativeTagsReferenceBlock([{ name: "Raven", appearance: "short hair" }]), "");

  // Illustrate commands and the manual writer: the same split.
  const manualContext = {
    characters: [{ id: "char-1", name: "Kakeru", appearance: "1girl, long hair" }],
    persona: null,
    memory,
  } as unknown as Parameters<typeof buildManualIllustratorCharacterPromptInstruction>[0];
  const manualAlone = buildManualIllustratorCharacterPromptInstruction(manualContext, undefined, true) ?? "";
  assert.match(manualAlone, /<character_negative_tags>[\s\S]*\[Kakeru\] Negative tags: bangs, blunt bangs/u);
  assert.doesNotMatch(manualAlone, /long hair/u);
  assert.equal(buildManualIllustratorCharacterPromptInstruction(manualContext, undefined, false), undefined);

  // Both routes and the executor flag the built-in Illustrator for that block outside the caption branch,
  // through one helper: without captions, the negatives alone, and only when there are some to place.
  const captionMemory = (characterPromptInstruction: string, attachCardAppearance: boolean, hasNegativeTags: boolean) =>
    illustratorCaptionMemory({ characterPromptInstruction, attachCardAppearance, hasNegativeTags });
  assert.deepEqual(captionMemory("", true, true), { _illustratorNegativeTagsReference: true });
  assert.deepEqual(captionMemory("", true, false), {});
  assert.deepEqual(captionMemory("", false, true), {});
  assert.deepEqual(captionMemory("rules", true, true), {
    _illustratorCharacterPromptInstruction: "rules",
    _illustratorCaptionAppearanceReference: true,
  });
  assert.deepEqual(captionMemory("rules", false, true), { _illustratorCharacterPromptInstruction: "rules" });
  // The chat's own Attach card appearance switch wins over the agent default, either way.
  assert.equal(illustratorAttachesCardAppearance({}, { includeCharacterAppearance: true }), true);
  assert.equal(illustratorAttachesCardAppearance({}, {}), false);
  assert.equal(
    illustratorAttachesCardAppearance(
      { illustratorIncludeCharacterAppearance: false },
      { includeCharacterAppearance: true },
    ),
    false,
  );
  assert.equal(illustratorAttachesCardAppearance({ illustratorIncludeCharacterAppearance: true }, {}), true);
  const read = (path: string) => readFileSync(new URL(`../../../packages/server/src/${path}`, import.meta.url), "utf8");
  const routeSources = [
    read("services/generation/run-generation.ts"),
    // Retry Agents: the run and the manual Illustrator request it starts.
    ["run-agent-retry", "retry-agent-execution"]
      .map((name) => read(`services/generation/agent-retry/${name}.ts`))
      .join("\n"),
  ];
  for (const source of routeSources) {
    assert.match(source, /illustratorCaptionMemory\(\{/u);
    // Both manual callers go through the one entry, which reads that memory.
    assert.match(source, /runManualIllustratorRequest\(\{/u);
    assert.doesNotMatch(source, /buildManualIllustratorCharacterPromptInstruction/u);
  }
  const executorSource = readFileSync(
    new URL("../../../packages/server/src/services/agents/agent-executor.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    executorSource,
    /agentTypes\.includes\("illustrator"\) && context\.memory\._illustratorNegativeTagsReference === true\s*\? buildCharacterNegativeTagsReferenceBlock\(appearanceSources\)/u,
  );
}

// #7053: an enabled, non-empty card override replaces the card appearance for
// IMAGE prompts only, and falls back to the normal appearance otherwise.
{
  const { readIllustratorAppearance, normalizeIllustratorAppearance, resolveIllustratorCharacterReferences } =
    await import("../../../packages/server/src/services/image/illustrator-references.js");
  const {
    IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY,
    buildIllustratorImageAppearanceOverrides,
    readIllustratorImageAppearanceOverride,
  } = await import("../../../packages/server/src/services/image/character-prompts.js");

  const override = "1girl, silver hair, green eyes, oversized hoodie";
  const normalAppearance = "A tall woman with silver hair and green eyes.";

  // Enabled + non-empty -> the override wins.
  assert.equal(
    readIllustratorAppearance({
      appearance: normalAppearance,
      extensions: { appearance: normalAppearance, imageAppearanceEnabled: true, imageAppearance: override },
    }),
    override,
    "an enabled non-empty override replaces the card appearance",
  );
  // Disabled -> fall back, even though text is present.
  assert.equal(
    readIllustratorAppearance({
      appearance: normalAppearance,
      extensions: { appearance: normalAppearance, imageAppearanceEnabled: false, imageAppearance: override },
    }),
    normalizeIllustratorAppearance(normalAppearance),
    "a disabled toggle falls back to the normal appearance",
  );
  // Enabled but blank -> fall back (blank must never blank the prompt).
  assert.equal(
    readIllustratorAppearance({
      appearance: normalAppearance,
      extensions: { appearance: normalAppearance, imageAppearanceEnabled: true, imageAppearance: "   " },
    }),
    normalizeIllustratorAppearance(normalAppearance),
    "an enabled but empty override falls back to the normal appearance",
  );
  // The toggle alone must not enable anything without text.
  assert.equal(
    readIllustratorAppearance({ appearance: normalAppearance, extensions: { imageAppearanceEnabled: true } }),
    normalizeIllustratorAppearance(normalAppearance),
  );
  // Normalization still applies to the override (macro comments stripped, whitespace normalized).
  assert.equal(
    readIllustratorAppearance({
      appearance: normalAppearance,
      extensions: {
        imageAppearanceEnabled: true,
        imageAppearance: "1girl, red hair{{// a stray macro comment}}",
      },
    }),
    "1girl, red hair",
    "the override is macro-stripped by the existing normalizer, not used raw",
  );
  assert.equal(
    readIllustratorAppearance({
      appearance: normalAppearance,
      extensions: { imageAppearanceEnabled: true, imageAppearance: "y".repeat(9000) },
    }),
    "y".repeat(9000),
    "the complete override is preserved by the normalizer",
  );

  // Personas are keyed by their own id, so both halves stay symmetric.
  const map = buildIllustratorImageAppearanceOverrides([{ id: "char-1", imageAppearanceOverride: override }], {
    id: "persona-1",
    imageAppearanceOverride: "1boy, black coat",
  });
  assert.deepEqual(map, { "char-1": override, "persona-1": "1boy, black coat" });
  const memory = { [IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY]: map };
  assert.equal(readIllustratorImageAppearanceOverride(memory, "persona-1"), "1boy, black coat");
  assert.equal(readIllustratorImageAppearanceOverride(memory, "char-1"), override);
  assert.equal(readIllustratorImageAppearanceOverride(memory, "absent"), null, "an unknown id falls back");
  assert.equal(readIllustratorImageAppearanceOverride({}, "char-1"), null, "no map means no override");
  assert.equal(
    buildIllustratorImageAppearanceOverrides([{ id: "char-1" }], null),
    null,
    "no overrides anywhere means no map is stored",
  );

  // A caller-supplied appearance must NOT beat an explicit card override.
  const resolved = await resolveIllustratorCharacterReferences({
    charactersStore: { list: async () => [] },
    chatCharacters: [{ id: "char-1", name: "Blake", appearance: normalAppearance, appearanceOverride: override }],
    requestedNames: ["Blake"],
    promptText: "Blake",
  });
  assert.equal(
    resolved.appearanceSources.find((source) => source.name === "Blake")?.appearance,
    override,
    "the card override wins over the caller-supplied appearance",
  );

  // #7053 regression (selfie path): a caller that supplies the RAW card
  // appearance but omits `appearanceOverride` must NOT have its text silently
  // used when the store row carries an override — otherwise the system prompt
  // and the appended appearance block disagree on the same request.
  const rawCallerResolved = await resolveIllustratorCharacterReferences({
    charactersStore: {
      list: async () => [
        {
          id: "char-2",
          // Store rows carry the card as a JSON `data` blob; the override lives
          // in its `extensions` bag.
          data: {
            name: "Ada",
            appearance: normalAppearance,
            extensions: {
              appearance: normalAppearance,
              imageAppearanceEnabled: true,
              imageAppearance: override,
            },
          },
          avatarPath: null,
        },
      ],
    },
    chatCharacters: [{ id: "char-2", name: "Ada", appearance: normalAppearance }],
    requestedNames: ["Ada"],
    promptText: "Ada",
  });
  assert.equal(
    rawCallerResolved.appearanceSources.find((source) => source.name === "Ada")?.appearance,
    override,
    "a store-row override still wins when the caller omits appearanceOverride",
  );

  // #7053 regression (Chroma / NanoGPT appearance block): personas take the SAME
  // override-wins rule as characters. `appearanceBlock` is appended verbatim to
  // the provider prompt by non-NovelAI providers, so a persona that kept sending
  // raw prose shipped the very text this feature exists to keep away from image
  // models — while characters in the same block sent clean tags.
  const personaResolved = await resolveIllustratorCharacterReferences({
    charactersStore: { list: async () => [] },
    chatCharacters: [],
    persona: {
      id: "persona-1",
      name: "Fel Lockheart",
      appearance: normalAppearance,
      appearanceOverride: override,
    },
    requestedNames: ["Fel Lockheart"],
    promptText: "Fel Lockheart",
  });
  assert.equal(
    personaResolved.appearanceSources.find((source) => source.name === "Fel Lockheart")?.appearance,
    override,
    "a persona override wins over the persona's own appearance in the appended block",
  );
  assert.match(
    personaResolved.appearanceBlock ?? "",
    /Fel Lockheart's Appearance: 1girl, silver hair, green eyes, oversized hoodie/,
    "the appended persona line uses the override tags, not the Appearance prose",
  );
  assert.doesNotMatch(
    personaResolved.appearanceBlock ?? "",
    /A tall woman with silver hair/,
    "the persona's raw Appearance prose must not reach the engine-appended block",
  );

  // Disabled/empty persona override falls back to the normal appearance.
  const personaFallback = await resolveIllustratorCharacterReferences({
    charactersStore: { list: async () => [] },
    chatCharacters: [],
    persona: { id: "persona-2", name: "Nadia", appearance: normalAppearance, appearanceOverride: null },
    requestedNames: ["Nadia"],
    promptText: "Nadia",
  });
  assert.equal(
    personaFallback.appearanceSources.find((source) => source.name === "Nadia")?.appearance,
    normalAppearance,
    "a persona without an override keeps its normal appearance for image prompts",
  );

  // The picks as typed reach the image step: "Alice" is the card Alice Smith, and with the persona called Smith the
  // canonical spelling would re-resolve to the persona too.
  const castChars = [
    { id: "alice", name: "Alice Smith", avatarPath: null, appearance: "ALICE_LOOK" },
    { id: "cora", name: "Cora", avatarPath: null, appearance: "CORA_LOOK" },
  ];
  const smith = { id: "persona-smith", name: "Smith", appearance: "SMITH_LOOK" };
  const resolveCast = (requestedNames: string[], extra: Record<string, unknown> = {}) =>
    resolveIllustratorCharacterReferences({
      charactersStore: { list: async () => [] },
      chatCharacters: castChars,
      persona: smith,
      requestedNames,
      promptText: "Cora waits outside",
      ...extra,
    });
  const picked = await resolveCast(["Alice"], { inferCharactersFromPrompt: false });
  assert.deepEqual(picked.characterIds, ["alice"]);
  assert.equal(picked.personaId, null, "picking Alice adds no persona");
  const canonicalNames = resolveManualIllustratorCastNames(
    { characters: castChars as never, persona: smith as never },
    ["Alice"],
  );
  assert.deepEqual(canonicalNames, ["Alice Smith"]);
  assert.equal(
    (await resolveCast(canonicalNames)).personaId,
    smith.id,
    "precondition: the canonical spelling alone would pull in the persona",
  );
  assert.equal(
    readManualIllustratorPickedCast({ characters: canonicalNames, pickedCharacters: ["Alice"] })?.join(),
    "Alice",
    "the manual run's data carries the picks as typed",
  );
  assert.equal(readManualIllustratorPickedCast({ characters: canonicalNames }), null, "no cast picked, no marker");

  // With a cast picked, a name in the scene text adds no one; without one, inference stays.
  const noInference = await resolveCast(["Alice"], {
    inferCharactersFromPrompt: false,
    includePersonaWhenMentionedInPrompt: false,
  });
  assert.deepEqual(noInference.characterIds, ["alice"], "Cora in the text is not in the picture");
  assert.deepEqual(
    noInference.appearanceSources.map((source) => source.name),
    ["Alice Smith"],
  );
  assert.deepEqual((await resolveCast(["Alice"])).characterIds, ["alice", "cora"], "inference stays otherwise");

  // A character and the persona with one name keep their own appearance lines.
  const twins = await resolveIllustratorCharacterReferences({
    charactersStore: { list: async () => [] },
    chatCharacters: [{ id: "aster", name: "Aster", avatarPath: null, appearance: "CARD_LOOK" }],
    persona: { id: "persona-aster", name: "Aster", appearance: "PERSONA_LOOK" },
    requestedNames: ["Aster"],
    promptText: "",
  });
  assert.deepEqual(
    twins.appearanceSources.map((source) => source.appearance),
    ["CARD_LOOK", "PERSONA_LOOK"],
    "the persona's look isn't lost to a character with the same name",
  );
  const same = await resolveCast(["Alice", "alice smith"], { inferCharactersFromPrompt: false });
  assert.equal(same.appearanceSources.filter((source) => source.name === "Alice Smith").length, 1);
}

// The executor composes the instruction and the appearance reference; both are host-resolved.
{
  const { buildIllustratorCharacterPromptInstructionBlock } =
    await import("../../../packages/server/src/services/agents/agent-executor.js");
  const instruction = buildIllustratorCharacterPromptInstruction(22);
  const composed = buildIllustratorCharacterPromptInstructionBlock(
    instruction,
    "<character_appearance_reference>x</character_appearance_reference>",
  );
  assert.ok(composed.startsWith(instruction), "instruction comes first");
  assert.match(composed, /<character_appearance_reference>x<\/character_appearance_reference>$/);
  assert.equal(
    buildIllustratorCharacterPromptInstructionBlock(
      undefined,
      "<character_appearance_reference>x</character_appearance_reference>",
    ),
    "<character_appearance_reference>x</character_appearance_reference>",
    "custom image agents keep appearance references without a native caption instruction",
  );
}

console.log("illustrator character prompts regression (appearance reference) passed");

for (const baseUrl of ["http://image.novelai.net", "https://image.novelai.net.evil.invalid"]) {
  assert.equal(supportsNovelAiCharacterPrompts({ baseUrl, model: "nai-diffusion-5-full" }), false);
}
const collidingNames = ["Anne-Marie", "Anne Marie"];
assert.deepEqual(
  sanitizeCharacterPrompts(
    collidingNames.map((name) => ({ name, prompt: "girl" })),
    collidingNames,
    22,
  ).map((c) => c.name),
  collidingNames,
  "distinct exact names survive even when their normalized spellings collide",
);
assert.deepEqual(
  sanitizeCharacterPrompts([{ name: "anne marie", prompt: "girl" }], collidingNames, 22),
  [],
  "ambiguous normalized names must not assign one character's traits to another",
);
assert.equal(
  buildUncaptionedCharacterAppearanceBlock(
    [
      { name: "Ensemble", appearance: "[Aster] red hair, old coat | [Briar] blue hair | [Absent] green hair" },
      { name: "Mari", appearance: "silver hair" },
      { name: "Briar", appearance: "duplicate must not be added" },
    ],
    ["Aster", "Briar", "Mari"],
    [{ name: "Aster", prompt: "girl, red hair, new dress", position: { x: 0.5, y: 0.5 } }],
  ),
  "Briar's Appearance: blue hair\nMari's Appearance: silver hair",
  "partial captions retain only uncovered visible appearances, including ensemble segments and the persona",
);

const appearancePrefix = "Aster's Appearance: ";
const atLimitAppearance = "x".repeat(8000 - appearancePrefix.length);
assert.equal(
  buildUncaptionedCharacterAppearanceBlock(
    [
      { name: "Aster", appearance: atLimitAppearance },
      { name: "Briar", appearance: "blue hair" },
    ],
    ["Aster", "Briar"],
    [],
  ),
  appearancePrefix + atLimitAppearance + "\nBriar's Appearance: blue hair",
  "appearance fallback retains later characters past the former reference budget",
);
assert.equal(
  buildUncaptionedCharacterAppearanceBlock([{ name: "Aster", appearance: atLimitAppearance + "x" }], ["Aster"], []),
  appearancePrefix + atLimitAppearance + "x",
  "a long first appearance is retained in full",
);

assert.equal(
  buildUncaptionedCharacterAppearanceBlock(
    [
      { name: "Aster", appearance: atLimitAppearance + "x" },
      { name: "Briar", appearance: "blue hair" },
    ],
    ["Aster", "Briar"],
    [],
  ),
  appearancePrefix + atLimitAppearance + "x\nBriar's Appearance: blue hair",
  "long entries and later appearances are both retained",
);

// Illustrate commands write their prompt like the Illustration button, so they get the same
// NovelAI caption rules and card appearance reference instead of a flattened appended block.
{
  const instruction = buildIllustratorCharacterPromptInstruction(22);
  const context = {
    characters: [{ id: "char-1", name: "Jayden", appearance: "1girl, black hair, black eyes" }],
    persona: { name: "Fel", appearance: "1boy, green eyes" },
    memory: {},
  } as unknown as Parameters<typeof buildManualIllustratorCharacterPromptInstruction>[0];
  assert.equal(buildManualIllustratorCharacterPromptInstruction(context, undefined, true), undefined);
  assert.equal(buildManualIllustratorCharacterPromptInstruction(context, instruction, false), instruction);
  const withAppearance = buildManualIllustratorCharacterPromptInstruction(context, instruction, true) ?? "";
  assert.ok(withAppearance.startsWith(instruction));
  assert.match(withAppearance, /<character_appearance_reference>/u);
  assert.match(withAppearance, /\[Jayden\] 1girl, black hair, black eyes/u);
  assert.match(withAppearance, /\[Fel\] 1boy, green eyes/u);

  const generateRouteSource = readFileSync(
    new URL("../../../packages/server/src/services/generation/run-generation.ts", import.meta.url),
    "utf8",
  );
  const commandWriter = generateRouteSource.slice(
    generateRouteSource.indexOf("result = await runManualIllustratorRequest({"),
    generateRouteSource.indexOf(
      "} else {",
      generateRouteSource.indexOf("result = await runManualIllustratorRequest({"),
    ),
  );
  assert.ok(commandWriter.length > 0);
  // The command's cast is the picture's cast.
  assert.match(commandWriter, /characters: command\.characters/u);
  // Naming characters in a command no longer forces avatar references past the chat's switch.
  assert.doesNotMatch(generateRouteSource, /commandTarget\.command\.characters\?\.length/u);
  // The named cast is the whole cast: both the context line and the writer's request say "only".
  assert.doesNotMatch(generateRouteSource, /Depict these participants\./u);
  assert.match(
    commandWriter,
    /Involved characters: \$\{command\.characters\.join\(", "\)\}\. Depict only these participants\./u,
  );
}

// [illustrate: characters="…"] narrows the writer's appearance reference to the named cards:
// the persona stays out unless named, matched with the caption name normalizer. No names
// (automatic Illustrator, the Illustration button) keeps the whole cast and the persona.
{
  const instruction = buildIllustratorCharacterPromptInstruction(22);
  const castContext = (names?: string[]) =>
    ({
      characters: [
        { id: "char-raven", name: "Raven", appearance: "1girl, silver hair, red eyes" },
        { id: "char-jayden", name: "Jayden", appearance: "1girl, black hair, black eyes" },
      ],
      persona: { name: "Fel Lockheart", appearance: "1boy, green eyes, scar" },
      memory: names ? { [WRITER_REFERENCE_NAMES_MEMORY_KEY]: names } : {},
    }) as unknown as Parameters<typeof buildManualIllustratorCharacterPromptInstruction>[0];

  const ravenOnly = buildManualIllustratorCharacterPromptInstruction(castContext(["raven"]), instruction, true) ?? "";
  assert.match(ravenOnly, /\[Raven\] 1girl, silver hair, red eyes/u, "a named card is matched case-insensitively");
  assert.doesNotMatch(ravenOnly, /Jayden/u, "an unnamed card stays out");
  assert.doesNotMatch(ravenOnly, /Fel Lockheart|green eyes, scar/u, "an unnamed persona stays out");

  // First names and nicknames match like the reference pictures: "Raven" names "Raven Blackwood".
  const fullNames = {
    characters: [
      { id: "char-raven", name: "Raven Blackwood", appearance: "1girl, silver hair" },
      { id: "char-jayden", name: "Jayden", appearance: "1girl, black hair" },
    ],
    persona: { name: "Felix Lockheart", appearance: "1boy, green eyes, scar" },
    memory: { [WRITER_REFERENCE_NAMES_MEMORY_KEY]: ["Raven", "Felix"] },
  } as unknown as Parameters<typeof buildManualIllustratorCharacterPromptInstruction>[0];
  const firstNames = buildManualIllustratorCharacterPromptInstruction(fullNames, instruction, true) ?? "";
  assert.match(firstNames, /\[Raven Blackwood\] 1girl, silver hair/u, "a first name names the full card");
  assert.match(firstNames, /\[Felix Lockheart\] /u, "a first name names the persona");
  assert.doesNotMatch(firstNames, /Jayden/u);
  // Same alias rules as the reference pictures: a persona token under four letters is no alias on its own.
  assert.equal(illustratorCastNameMatches("Fel", "Fel Lockheart", "persona"), false);
  assert.equal(illustratorCastNameMatches("Raven", "Raven Blackwood", "character"), true);
  // An exact card name wins over aliases, as in the reference resolver: "Raven" picks the card "Raven" alone.
  const exactFirst = selectIllustratorNamedCast(["raven"], [{ name: "Raven Blackwood" }, { name: "Raven" }], {
    name: "Felix",
  });
  assert.deepEqual(exactFirst, { characters: [{ name: "Raven" }], persona: false });
  // An alias that names two cards names neither, as the reference pictures reject it.
  assert.deepEqual(
    selectIllustratorNamedCast(["Raven"], [{ name: "Raven Blackwood" }, { name: "Raven Night" }], null),
    { characters: [], persona: false },
  );
  assert.deepEqual(
    selectIllustratorNamedCast(["Raven Night"], [{ name: "Raven Blackwood" }, { name: "Raven Night" }], null),
    { characters: [{ name: "Raven Night" }], persona: false },
  );
  // A card's Other names (nameAliases) count, e.g. a nickname copied from the character tracker,
  // when one card alone has it; a card's own exact name still wins over another card's Other name.
  const nicknamed = [
    { name: "Raven Blackwood", nameAliases: ["Birdie", "Rae"] },
    { name: "Jayden", nameAliases: ["Jay", "Rae"] },
    { name: "Bird" },
  ];
  assert.deepEqual(selectIllustratorNamedCast(["birdie"], nicknamed, null).characters, [nicknamed[0]]);
  assert.deepEqual(selectIllustratorNamedCast(["Jay"], nicknamed, null).characters, [nicknamed[1]]);
  assert.deepEqual(
    selectIllustratorNamedCast(["Rae"], nicknamed, null).characters,
    [],
    "a shared Other name names neither",
  );
  assert.deepEqual(
    selectIllustratorNamedCast(
      ["Bird"],
      [
        { name: "Raven Blackwood", nameAliases: ["Bird"] },
        { name: "Jayden", nameAliases: ["Bird"] },
        { name: "Bird Watcher" },
      ],
      null,
    ).characters,
    [],
    "an ambiguous Other name does not fall through to another card's name alias",
  );
  assert.deepEqual(
    selectIllustratorNamedCast(["Bird"], [...nicknamed, { name: "Wren", nameAliases: ["Bird"] }], null).characters,
    [nicknamed[2]],
    "an exact card name wins over another card's Other name",
  );
  const nicknameContext = {
    characters: [
      { id: "char-raven", name: "Raven Blackwood", nameAliases: ["Birdie"], appearance: "1girl, silver hair" },
      { id: "char-jayden", name: "Jayden", appearance: "1girl, black hair" },
    ],
    persona: { name: "Felix Lockheart", appearance: "1boy, green eyes, scar" },
    memory: { [WRITER_REFERENCE_NAMES_MEMORY_KEY]: ["Birdie"] },
  } as unknown as Parameters<typeof buildManualIllustratorCharacterPromptInstruction>[0];
  const byNickname = buildManualIllustratorCharacterPromptInstruction(nicknameContext, instruction, true) ?? "";
  assert.match(byNickname, /\[Raven Blackwood\] 1girl, silver hair/u, "an Other name picks the card for the writer");
  assert.doesNotMatch(byNickname, /Jayden|Felix/u);
  // The persona's Other names pick it too.
  const personaNickname = {
    ...nicknameContext,
    persona: { name: "Felix Lockheart", nameAliases: ["Fox"], appearance: "1boy, green eyes, scar" },
    memory: { [WRITER_REFERENCE_NAMES_MEMORY_KEY]: ["fox"] },
  } as unknown as Parameters<typeof buildManualIllustratorCharacterPromptInstruction>[0];
  const byPersonaNickname = buildManualIllustratorCharacterPromptInstruction(personaNickname, instruction, true) ?? "";
  assert.match(byPersonaNickname, /\[Felix Lockheart\] 1boy, green eyes, scar/u, "a persona Other name picks it");
  assert.doesNotMatch(byPersonaNickname, /Raven|Jayden/u);

  // A cast of names with no card (an NPC) leaves no appearance reference at all.
  const npcOnly = buildManualIllustratorCharacterPromptInstruction(castContext(["Old Tom"]), instruction, true) ?? "";
  assert.doesNotMatch(npcOnly, /<character_appearance_reference>|Raven|Jayden|Fel/u);
  assert.equal(buildManualIllustratorCharacterPromptInstruction(castContext(["Old Tom"]), undefined, true), undefined);

  const withPersona =
    buildManualIllustratorCharacterPromptInstruction(castContext(["Raven", "fel lockheart"]), instruction, true) ?? "";
  assert.match(withPersona, /\[Raven\] 1girl, silver hair, red eyes/u);
  assert.match(withPersona, /\[Fel Lockheart\] 1boy, green eyes, scar/u, "naming the persona brings it back");
  assert.doesNotMatch(withPersona, /Jayden/u);

  for (const unnamed of [castContext(), castContext([])]) {
    const everyone = buildManualIllustratorCharacterPromptInstruction(unnamed, instruction, true) ?? "";
    assert.match(everyone, /\[Raven\] /u, "no names keeps the whole cast");
    assert.match(everyone, /\[Jayden\] /u);
    assert.match(everyone, /\[Fel Lockheart\] /u, "no names keeps the persona");
  }

  // The negatives-only variant (no captions) narrows the same way.
  const negativeContext = (names?: string[]) =>
    ({
      characters: [{ id: "char-raven", name: "Raven", appearance: "1girl" }],
      persona: { name: "Fel Lockheart", appearance: "1boy" },
      memory: {
        _illustratorImageNegativeTags: { "char-raven": "wings", "persona-fel": "glasses" },
        _personaId: "persona-fel",
        ...(names ? { [WRITER_REFERENCE_NAMES_MEMORY_KEY]: names } : {}),
      },
    }) as unknown as Parameters<typeof buildManualIllustratorCharacterPromptInstruction>[0];
  const negativesAll = buildManualIllustratorCharacterPromptInstruction(negativeContext(), undefined, true) ?? "";
  const negativesRaven =
    buildManualIllustratorCharacterPromptInstruction(negativeContext(["Raven"]), undefined, true) ?? "";
  assert.match(negativesAll, /wings/u);
  assert.match(negativesAll, /glasses/u, "precondition: the persona's negatives are listed without a cast");
  assert.match(negativesRaven, /wings/u);
  assert.doesNotMatch(negativesRaven, /glasses/u, "an unnamed persona's negatives stay out");
}

// /illustrate characters="…" (the composer's "Who's in it") hands its names to the manual writer the way the narrator's
// tag does: the writer's appearance reference, reference pictures and captions follow the picked cast, and the request
// names them. The picked "Raven" matches "Raven Blackwood"; "Me" arrives as the persona's name.
{
  const instruction = buildIllustratorCharacterPromptInstruction(22);
  const base = {
    characters: [
      { id: "char-raven", name: "Raven Blackwood", appearance: "1girl, silver hair" },
      { id: "char-beast", name: "Beast Boy", appearance: "1boy, green skin" },
    ],
    persona: { name: "Felix Lockheart", appearance: "1boy, green eyes, scar" },
    memory: {},
  } as unknown as Parameters<typeof withManualIllustratorCast>[0];

  assert.equal(withManualIllustratorCast(base, undefined), base, "nobody picked leaves the context as it is");
  assert.equal(withManualIllustratorCast(base, []), base);
  const picked = withManualIllustratorCast(base, ["Raven", "Felix Lockheart"]);
  assert.deepEqual(readWriterReferenceNames(picked.memory), ["Raven", "Felix Lockheart"]);
  assert.deepEqual(readWriterReferenceNames(base.memory), [], "the original context is not touched");

  const castOnly = buildManualIllustratorCharacterPromptInstruction(picked, instruction, true) ?? "";
  assert.match(castOnly, /\[Raven Blackwood\] 1girl, silver hair/u);
  assert.match(castOnly, /\[Felix Lockheart\] /u, "Me arrives as the persona's name");
  assert.doesNotMatch(castOnly, /Beast Boy|green skin/u, "an unpicked card stays out of the writer's cards");
  const everyone = buildManualIllustratorCharacterPromptInstruction(base, instruction, true) ?? "";
  assert.match(everyone, /Beast Boy/u, "precondition: nobody picked keeps the whole cast");

  assert.equal(withManualIllustratorCastRequest("on the roof", undefined), "on the roof");
  assert.equal(withManualIllustratorCastRequest(undefined, []), undefined);
  assert.equal(
    withManualIllustratorCastRequest("on the roof", ["Raven", "Beast Boy"]),
    "on the roof\nInvolved characters: Raven, Beast Boy. Depict only these participants.",
  );
  assert.equal(
    withManualIllustratorCastRequest(undefined, ["Raven"]),
    "Involved characters: Raven. Depict only these participants.",
  );

  // A short name follows through caption validation: the writer captions "Raven Blackwood", and the picture's
  // `characters` list has to spell her the same way or the caption is dropped as an unknown name.
  const writerData = { characterPrompts: [{ name: "Raven Blackwood", prompt: "1girl, silver hair" }] };
  assert.deepEqual(
    readCharacterPrompts(writerData, ["Raven"], 6),
    [],
    "precondition: the typed short name alone drops the writer's caption",
  );
  const canonical = resolveManualIllustratorCastNames(base, ["Raven", "Felix Lockheart", "Nobody", "raven"]);
  assert.deepEqual(canonical, ["Raven Blackwood", "Felix Lockheart", "Nobody"], "unmatched names stay as typed");
  assert.deepEqual(
    readCharacterPrompts(writerData, canonical, 6).map((entry) => entry.name),
    ["Raven Blackwood"],
    "the writer's caption survives validation",
  );

  // The request body: trimmed, de-duplicated, bounded; anything else is a 400 (null).
  assert.equal(parseIllustratorCharacterNames(undefined), undefined);
  assert.equal(parseIllustratorCharacterNames([]), undefined);
  assert.deepEqual(parseIllustratorCharacterNames([" Raven ", "raven", "Beast Boy"]), ["Raven", "Beast Boy"]);
  assert.equal(parseIllustratorCharacterNames("Raven"), null);
  assert.equal(parseIllustratorCharacterNames([1]), null);
  assert.equal(parseIllustratorCharacterNames([" "]), null);
  assert.equal(parseIllustratorCharacterNames(["x".repeat(101)]), null);
  assert.equal(parseIllustratorCharacterNames(Array.from({ length: 13 }, (_, i) => `P${i}`)), null);
  assert.equal(parseIllustratorCharacterNames(Array.from({ length: 12 }, (_, i) => `P${i}`))?.length, 12);
}

// The one manual entry reads the caption rules and appearance reference from the setup's memory, as the
// Illustration button and [illustrate] both did by hand, and the host owns shouldGenerate.
{
  const instruction = buildIllustratorCharacterPromptInstruction(22);
  const run = async (memory: Record<string, unknown>, data?: Record<string, unknown>) => {
    const capture = makeCapturingProvider('{"prompt":"rain","characters":["Jayden"]}');
    const result = await runManualIllustratorRequest({
      illustratorAgent: {
        ...makeRegressionAgentConfig({ type: "illustrator" }),
        provider: capture.provider,
        model: "regression-model",
      } as any,
      context: {
        chatId: "chat-1",
        chatMode: "roleplay",
        recentMessages: [{ role: "user", content: "Jayden waves." }],
        characters: [{ id: "char-1", name: "Jayden", appearance: "1girl, black hair" }],
        persona: null,
        memory,
      } as any,
      data,
    });
    return { result, system: String(capture.calls[0]![0]!.content) };
  };
  const captioned = await run({
    _illustratorCharacterPromptInstruction: instruction,
    _illustratorCaptionAppearanceReference: true,
  });
  assert.ok(captioned.system.includes(instruction));
  assert.match(captioned.system, /\[Jayden\] 1girl, black hair/u);
  assert.equal(captioned.result.success, true);
  assert.equal(captioned.result.type, "image_prompt");
  assert.deepEqual((captioned.result.data as Record<string, unknown>).characters, ["Jayden"]);
  assert.equal((captioned.result.data as Record<string, unknown>).shouldGenerate, true);
  // Captions without Attach card appearance: the rules alone.
  const rulesOnly = await run({ _illustratorCharacterPromptInstruction: instruction });
  assert.ok(rulesOnly.system.includes(instruction));
  assert.doesNotMatch(rulesOnly.system, /<character_appearance_reference>/u);
  // The caller's fields win: [illustrate] names its cast; the button marks the style profile as applied.
  const command = await run({}, { characters: ["Raven"], generateBackground: false });
  assert.deepEqual((command.result.data as Record<string, unknown>).characters, ["Raven"]);
  assert.equal((command.result.data as Record<string, unknown>).generateBackground, false);
  assert.doesNotMatch(command.system, /<character_appearance_reference>|<character_negative_tags>/u);
  console.log("illustrator character prompts regression (one manual entry) passed");
}
