// Background agent candidates (Nov 2026): a gallery background labelled "dorm kitchen" lost to an
// unlabelled library file ("70c60b32-….jpg", a chateau) because gallery pictures were never listed and
// the agent was told to pick the closest match even when nothing fit. Now gallery pictures are listed by
// their places and description, unreadable unlabelled files are left out, the agent may answer null, and
// its gallery handle is turned into the gallery URL the chat stores.
import assert from "node:assert/strict";

const {
  backgroundAgentGalleryOwners,
  backgroundAgentHandleFor,
  buildBackgroundAgentCandidates,
  isUntellingBackgroundName,
  loadGalleryBackgroundAgentCandidates,
  resolveBackgroundAgentChoice,
} = await import("../../../packages/server/src/services/generation/background-agent-candidates.js");
const { executeAgent } = await import("../../../packages/server/src/services/agents/agent-executor.js");
const { makeCapturingProvider, makeRegressionAgentConfig, makeRegressionAgentContext } =
  await import("../fixtures/prompt-helpers.js");

// ── File names that say nothing ──
for (const name of [
  "70c60b32-6b8c-4047-9b79-197df0a6e126.jpg",
  "70c60b32-6b8c-4047-9b79-123456789012.jpg",
  "8b64cacbc47f4a5a829d28daf7d80000.png",
  "IMG_2041.jpg",
  "background (3).png",
  "12345.webp",
  "HCAKrxU75lStT0KQ15sK.png",
  "aB3dE5gH7jK9_mN2pQ4rS.png",
  "x7Kp2Qm9-Lr4Tz8Wn3Vb.webp",
]) {
  assert.equal(isUntellingBackgroundName(name), true, `${name} says nothing`);
}
for (const name of [
  "ancient_library.jpg",
  "generated-cramped-apartment-kitchen.png",
  "Black.jpg",
  "dorm kitchen.png",
  "castle_cliff_night_2.jpg",
  "district7_building12.jpg",
  "room101-basement2.png",
  "MyRoom_Night-2025.png",
  "forest-path-at-dusk-1080p.jpg",
]) {
  assert.equal(isUntellingBackgroundName(name), false, `${name} names a place`);
}

// ── Gallery pictures are candidates, by place and description ──
const bedroomDescription = `A dark bedroom with a big window. ${"Posters cover the walls. ".repeat(18)}A red door.`;
const gallery = await loadGalleryBackgroundAgentCandidates({
  characters: [{ id: "zion", name: "Zion" }],
  persona: { id: "alyssa", name: "Alyssa" },
  characterGallery: {
    async listByCharacterId() {
      return [
        { id: "kitchen", filePath: "characters/zion/k.png", customKind: "background", customName: "dorm kitchen" },
        {
          id: "bedroom",
          filePath: "characters/zion/b.png",
          customKind: "background",
          customName: "{{char}}'s bedroom, {{char}}'s room",
          description: bedroomDescription,
        },
        { id: "selfie", filePath: "characters/zion/s.png", customKind: "selfie", customName: "kitchen" },
        { id: "nothing", filePath: "characters/zion/n.png", customKind: "background", customName: "" },
      ];
    },
  },
  personaGallery: {
    async listByPersonaId() {
      return [
        { id: "pink", filePath: "personas/alyssa/p.png", customKind: "background", customName: "{{user}}'s bedroom" },
      ];
    },
  },
});
assert.deepEqual(
  gallery.map((item) => [item.filename, item.places]),
  [
    ["gallery:kitchen", ["dorm kitchen"]],
    ["gallery:bedroom", ["Zion's bedroom", "Zion's room"]],
    ["gallery:nothing", []],
    ["gallery:pink", ["Alyssa's bedroom"]],
  ],
  "only background pictures; {{char}}/{{user}} name the owner",
);
assert.equal(gallery[0]!.background, "/api/characters/zion/gallery/file/k.png");
assert.equal(gallery[1]!.description, bedroomDescription, "a long description is listed whole");

const library = [
  { filename: "70c60b32-6b8c-4047-9b79-197df0a6e126.jpg", tags: [] },
  { filename: "1c2757c3-4557-419f-a8bd-8de5ffd388d2.jpg", tags: ["palace", "hallway"] },
  { filename: "castle_cliff.jpg", tags: ["castle"] },
  { filename: "castle_cliff--wx-rain.jpg", tags: [] },
  { filename: "d990ed36-66d8-4dc5-96c6-912c04c75b62.jpg", tags: [] },
];
const { candidates, leftOut } = buildBackgroundAgentCandidates({
  library,
  gallery,
  chatMetadata: {
    locationBackgroundPins: [
      { id: "pin", names: ["the old study"], background: "d990ed36-66d8-4dc5-96c6-912c04c75b62.jpg" },
      { id: "gallery-pin", names: ["the attic"], background: "/api/characters/zion/gallery/file/n.png" },
    ],
  },
});
assert.deepEqual(leftOut, ["70c60b32-6b8c-4047-9b79-197df0a6e126.jpg"], "unlabelled random names are left out");
assert.deepEqual(
  candidates.map((item) => item.filename),
  [
    "gallery:kitchen",
    "gallery:bedroom",
    "gallery:nothing",
    "gallery:pink",
    "1c2757c3-4557-419f-a8bd-8de5ffd388d2.jpg",
    "castle_cliff.jpg",
    "d990ed36-66d8-4dc5-96c6-912c04c75b62.jpg",
  ],
  "tags label a random name; a pinned place labels one too (library or gallery); weather versions stay out",
);
assert.deepEqual(candidates.find((item) => item.filename === "gallery:nothing")!.places, ["the attic"]);
assert.equal(
  buildBackgroundAgentCandidates({ library: [], gallery }).candidates.some(
    (item) => item.filename === "gallery:nothing",
  ),
  false,
  "a gallery background with no places, no description and no pin has nothing to be picked by",
);
assert.deepEqual(candidates.at(-1)!.places, ["the old study"]);

// ── Answers: handles become what the chat stores; anything else is dropped ──
assert.equal(resolveBackgroundAgentChoice("gallery:kitchen", candidates), "/api/characters/zion/gallery/file/k.png");
assert.equal(resolveBackgroundAgentChoice("`Castle_Cliff.jpg`", candidates), "castle_cliff.jpg");
assert.equal(resolveBackgroundAgentChoice("70c60b32-6b8c-4047-9b79-197df0a6e126.jpg", candidates), null);
assert.equal(resolveBackgroundAgentChoice("null", candidates), null);
assert.equal(resolveBackgroundAgentChoice("kitchen.png", candidates), null);
assert.equal(backgroundAgentHandleFor("/api/characters/zion/gallery/file/k.png", candidates), "gallery:kitchen");
assert.equal(backgroundAgentHandleFor("castle_cliff.jpg", candidates), "castle_cliff.jpg");

// ── The prompt shows places, owners and the host rules ──
const capture = makeCapturingProvider('{"chosen":"gallery:kitchen","reason":"kitchen scene"}');
const result = await executeAgent(
  makeRegressionAgentConfig({ type: "background", name: "Background" }) as any,
  makeRegressionAgentContext({
    recentMessages: [{ role: "assistant", content: "Alyssa walks to the kettle in the kitchen." }],
    memory: {
      _availableBackgrounds: candidates,
      _unlabelledBackgroundsLeftOut: leftOut.length,
      _currentBackground: "castle_cliff.jpg",
    },
  }),
  capture.provider as any,
  "regression-model",
);
const prompt = capture.calls[0]!.map((message: { content: string }) => message.content).join("\n");
assert.match(prompt, /- gallery:kitchen \[source: Zion's gallery\] \[shows the place: dorm kitchen\]/u);
assert.ok(prompt.includes(`[looks like: ${bedroomDescription}]`));
assert.match(
  prompt,
  /return \{"chosen": null\}: keeping the current background is better than showing the wrong place/u,
);
assert.match(prompt, /1 library picture\(s\) with no tags and an unreadable file name are not listed/u);
assert.doesNotMatch(prompt, /70c60b32/u, "the unlabelled chateau is never offered");
assert.equal((result.data as { chosen?: string }).chosen, "gallery:kitchen", "the route resolves the handle");

// A custom agent allowed to change backgrounds sees the same list and rules.
const customCapture = makeCapturingProvider('{"chosen":null}');
await executeAgent(
  makeRegressionAgentConfig({
    type: "scene-dresser",
    name: "Scene Dresser",
    settings: { capabilities: { change_backgrounds: true }, resultType: "background_change" },
  }) as any,
  makeRegressionAgentContext({
    recentMessages: [{ role: "assistant", content: "Alyssa walks to the kettle in the kitchen." }],
    memory: { _availableBackgrounds: candidates, _unlabelledBackgroundsLeftOut: 0 },
  }),
  customCapture.provider as any,
  "regression-model",
);
const customPrompt = customCapture.calls[0]!.map((message: { content: string }) => message.content).join("\n");
assert.match(customPrompt, /- gallery:kitchen \[source: Zion's gallery\]/u, "custom background agents get the list");
assert.match(customPrompt, /<background_selection_rules>/u);

// ── Whose galleries count: the roster, active characters, and the user's identity ──
const roster = [{ id: "zion", name: "Zion" }];
const characterIdentity = backgroundAgentGalleryOwners({
  roster,
  active: [{ id: "zion", name: "Zion" }],
  identity: { source: "character", id: "alyssa-card", name: "Alyssa" },
});
assert.deepEqual(
  characterIdentity,
  {
    characters: [
      { id: "zion", name: "Zion" },
      { id: "alyssa-card", name: "Alyssa" },
    ],
    persona: null,
  },
  "a character-backed identity outside the roster still lends its gallery",
);
assert.deepEqual(
  backgroundAgentGalleryOwners({
    roster,
    identity: { source: "persona", id: "alyssa-persona", name: "Alyssa" },
  }),
  { characters: [{ id: "zion", name: "Zion" }], persona: { id: "alyssa-persona", name: "Alyssa" } },
  "a persona identity keeps the persona gallery",
);
assert.deepEqual(
  backgroundAgentGalleryOwners({
    roster,
    identity: { source: "character", id: "zion", name: "Zion" },
  }).characters,
  [{ id: "zion", name: "Zion" }],
  "no duplicate when the identity is already on the roster",
);

// ── The Illustrator's raw current background does not replace the Background agent's handle ──
const bothCapture = makeCapturingProvider('{"chosen":null}');
await executeAgent(
  makeRegressionAgentConfig({ type: "background", name: "Background" }) as any,
  makeRegressionAgentContext({
    recentMessages: [{ role: "assistant", content: "Alyssa walks to the kettle in the kitchen." }],
    memory: {
      _availableBackgrounds: candidates,
      _unlabelledBackgroundsLeftOut: 0,
      _currentBackground: "gallery:kitchen",
      _illustratorBackgroundGenerationEnabled: true,
      _illustratorCurrentBackground: "/api/gallery/file/zion/kitchen.png",
    },
  }),
  bothCapture.provider as any,
  "regression-model",
);
const bothPrompt = bothCapture.calls[0]!.map((message: { content: string }) => message.content).join("\n");
assert.match(bothPrompt, /<current_background>gallery:kitchen<\/current_background>/u);

console.log("background agent candidates: ok");
