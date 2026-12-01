import assert from "node:assert/strict";
import { buildIllustratorAppearanceAppendix } from "../../../packages/server/src/services/image/character-prompts.js";
import { resolveIllustratorCharacterReferences } from "../../../packages/server/src/services/image/illustrator-references.js";
import { parseManualIllustratorPromptPlan } from "../../../packages/server/src/services/generation/illustrator-manual-prompt-generation.js";

// #10018: with Attach Card Appearance on and no NovelAI captions, the server appended the appearance of everyone the
// reply mentioned, and repeated tags a writer that had the appearance reference already put in its prompt.

const cards = [
  { id: "jessica", name: "Jessica", appearance: "1girl, blonde hair, green eyes, freckles" },
  { id: "raven", name: "Raven", appearance: "raven (dc), purple hair, short hair, grey skin, forehead jewel" },
];
const charactersStore = {
  list: async () => cards.map(({ id, name, appearance }) => ({ id, data: { name, appearance } })),
};
const resolve = (requestedNames: string[], promptText: string) =>
  resolveIllustratorCharacterReferences({
    charactersStore,
    chatCharacters: cards.map(({ id, name }) => ({ id, name })),
    persona: { id: "persona", name: "Sam", appearance: "1boy, black hair" },
    requestedNames,
    promptText,
    includeReferenceImages: false,
    includePersonaWhenMentionedInPrompt: false,
  });

// The reply names Jessica; the picture is Raven alone (`[illustrate characters="Raven"]`).
const reply = "Jessica watches from the doorway while Raven meditates. Sam waits outside.";
const ravenOnly = await resolve(["Raven"], reply);
assert.deepEqual(ravenOnly.appearanceNames, ["Jessica", "Raven"], "references still match names in the reply");
assert.deepEqual(ravenOnly.requestedAppearanceNames, ["Raven"], "only the requested cast counts as pictured");

const appendix = (overrides: Partial<Parameters<typeof buildIllustratorAppearanceAppendix>[0]>) =>
  buildIllustratorAppearanceAppendix({
    sources: [],
    pictured: ["Raven"],
    characterPrompts: [],
    wroteCaptions: false,
    resolution: ravenOnly,
    prompt: "1girl, sitting, meditating, candlelight",
    writerHadAppearance: false,
    ...overrides,
  });

// Half 1: no captions → only the pictured cast, never someone the reply merely mentions.
assert.equal(
  appendix({}),
  "Raven's Appearance: raven (dc), purple hair, short hair, grey skin, forehead jewel",
  "Jessica is named in the reply but not in the picture",
);
assert.equal(appendix({ pictured: [] }), "", "nobody visible (a scenery shot) appends nothing");

// A writer that didn't say (no `characters` list, mostly custom agents) keeps the resolver's whole cast, as before.
assert.equal(
  appendix({ pictured: null }),
  [
    "Jessica's Appearance: 1girl, blonde hair, green eyes, freckles",
    "Raven's Appearance: raven (dc), purple hair, short hair, grey skin, forehead jewel",
  ].join("\n"),
);

// Aliases resolved by the reference resolver still count as pictured.
const byAlias = await resolve(["raven"], reply);
assert.deepEqual(byAlias.requestedAppearanceNames, ["Raven"]);

// The persona counts only when the writer names them.
const withPersona = await resolve(["Raven", "Sam"], reply);
assert.deepEqual(withPersona.requestedAppearanceNames, ["Raven", "Sam"]);
assert.match(
  appendix({ pictured: ["Raven", "Sam"], resolution: withPersona }),
  /^Sam's Appearance: 1boy, black hair$/mu,
);

// Half 2: the writer had the reference and wrote no captions (one visible character on NovelAI always does), so it
// put the traits in its prompt. Mostly there already → not appended again.
const copied = "1girl, Raven_(DC), {purple hair}, short hair, grey skin, sitting, meditating";
assert.equal(appendix({ writerHadAppearance: true, prompt: copied }), "", "Raven's tags are not repeated");
assert.equal(
  appendix({ pictured: null, writerHadAppearance: true, prompt: copied }),
  "Jessica's Appearance: 1girl, blonde hair, green eyes, freckles",
  "the repeat check holds when the writer didn't say who is visible, too",
);
// A writer that left them out still gets them.
assert.match(
  appendix({ writerHadAppearance: true, prompt: "1girl, sitting, meditating, purple hair" }),
  /^Raven's Appearance: /u,
  "fewer than half the tags in the prompt: appended",
);
// Without the reference the writer never saw the tags, so a coincidental overlap still appends.
assert.match(appendix({ prompt: copied }), /^Raven's Appearance: /u);
// Captions the writer wrote but validation dropped held its tags; the prompt may not have them, so append as before.
assert.match(appendix({ writerHadAppearance: true, wroteCaptions: true, prompt: copied }), /^Raven's Appearance: /u);

// Captions that survived: unchanged, uncaptioned pictured characters keep their line.
assert.equal(
  appendix({
    sources: ravenOnly.appearanceSources,
    pictured: ["Jessica", "Raven"],
    characterPrompts: [{ name: "Raven", prompt: "girl, raven (dc)", position: { x: 0.5, y: 0.5 } }],
    wroteCaptions: true,
    writerHadAppearance: true,
    prompt: copied,
  }),
  "Jessica's Appearance: 1girl, blonde hair, green eyes, freckles",
);

// An ensemble card gives only the members the writer pictured (local CodeRabbit, #10019).
const ensemble = {
  appearanceSources: [{ name: "Alice and Carol", appearance: "[Alice] 1girl, red hair | [Carol] 1girl, blue hair" }],
  requestedAppearanceNames: ["Alice and Carol"],
};
assert.equal(
  appendix({ pictured: ["Alice"], resolution: ensemble }),
  "Alice's Appearance: 1girl, red hair",
  "Carol shares the card but is not in the picture",
);
assert.equal(
  appendix({ pictured: ["Alice and Carol"], resolution: ensemble }),
  "Alice and Carol's Appearance: [Alice] 1girl, red hair | [Carol] 1girl, blue hair",
  "naming the card itself keeps the whole block",
);
assert.equal(
  appendix({ pictured: ["Alice"], resolution: ensemble, writerHadAppearance: true, prompt: "1girl, red hair, cafe" }),
  "",
  "the repeat check works per member",
);
// GitHub CodeRabbit, #10019: naming the card next to a member keeps the whole card.
const party = {
  appearanceSources: [{ name: "Party", appearance: "[Alice] 1girl, red hair | [Carol] 1girl, blue hair" }],
  requestedAppearanceNames: ["Party"],
};
assert.equal(
  appendix({ pictured: ["Party", "Alice"], resolution: party }),
  "Party's Appearance: [Alice] 1girl, red hair | [Carol] 1girl, blue hair",
);
// A card matched only in the reply still gives the member the writer pictured (its name isn't an alias of the card).
assert.equal(
  appendix({ pictured: ["Alice"], resolution: { ...party, requestedAppearanceNames: [] } }),
  "Alice's Appearance: 1girl, red hair",
);
// An ordinary character the reply only mentions stays out.
assert.equal(appendix({ pictured: ["Alice"], resolution: { ...ravenOnly, requestedAppearanceNames: [] } }), "");

// Both routes are covered end to end in image/illustrator-reply-images.regression.ts.

// The manual Illustration button and [illustrate] commands parse the writer's JSON: keep "didn't say" apart from "nobody".
assert.equal(parseManualIllustratorPromptPlan({ prompt: "a rainy street" })?.characters, undefined);
assert.deepEqual(parseManualIllustratorPromptPlan({ prompt: "a rainy street", characters: [] })?.characters, []);
assert.deepEqual(parseManualIllustratorPromptPlan({ prompt: "1girl", visibleCharacters: ["Raven"] })?.characters, [
  "Raven",
]);

console.log("illustrator appearance fallback regression passed");
