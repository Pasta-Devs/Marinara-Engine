import assert from "node:assert/strict";
import {
  matchWardrobeTriggers,
  normalizeWardrobeItems,
  wardrobeHintBlock,
  wardrobeTriggerCandidates,
  WARDROBE_TRIGGER_MAX,
  type WardrobeTriggerCandidate,
} from "../../../packages/shared/src/index.js";

// #10176: tags marked as keywords bring up matching saved outfits in <current_wardrobe>.

// Trigger tags are a subset of the tags, in the tag's spelling, outfits only.
const [club, wolf] = normalizeWardrobeItems({
  items: [
    {
      id: "club",
      name: "Club Night",
      mode: "outfit",
      prose: "Black shorts.",
      tags: ["Party", "night"],
      triggerTags: ["party", "gym", "PARTY"],
    },
    { id: "wolf", name: "Wolf", mode: "transformation", prose: "Fur.", tags: ["night"], triggerTags: ["night"] },
  ],
});
assert.deepEqual(club!.triggerTags, ["Party"], "unknown keys dropped, the tag's spelling kept, no duplicates");
assert.deepEqual(wolf!.triggerTags, ["night"], "forms take keywords too (#10255)");
assert.equal(
  normalizeWardrobeItems({ items: [{ id: "a", name: "A", mode: "outfit", triggerTags: ["x"] }] })[0]!.triggerTags,
  undefined,
  "no tags, no keywords",
);

// Candidates: outfits with keywords, minus the one worn (the soft default included), description before prose.
const card = (wornId: string | null) => ({
  name: "Miyu",
  extensions: {
    wardrobe: {
      items: [
        { id: "casual", name: "Casual", mode: "outfit", prose: "A hoodie.", tags: ["casual"], triggerTags: ["casual"] },
        {
          id: "club",
          name: "Club Night",
          mode: "outfit",
          prose: "Black shorts and a moss-green top with a long story behind it.",
          description: "black shorts, moss-green top",
          tags: ["party"],
          triggerTags: ["party"],
        },
        { id: "gala", name: "Gala", mode: "outfit", prose: "A gown.", tags: ["formal"] },
        { id: "long", name: "Long", mode: "outfit", prose: "x".repeat(300), tags: ["gym"], triggerTags: ["gym"] },
      ],
    },
    wardrobeActive: { outfit: wornId ? { id: wornId, name: "", prose: "" } : null, form: null },
  },
});
const all = wardrobeTriggerCandidates(card(null));
assert.deepEqual(
  all.map((candidate) => candidate.name),
  ["Casual", "Club Night", "Long"],
  "no keywords, no candidate",
);
assert.equal(all[1]!.description, "black shorts, moss-green top", "the description wins over the prose");
assert.ok(all[2]!.description.length <= 121 && all[2]!.description.endsWith("…"), "long prose is cut");
// The cut never keeps half an emoji (CodeRabbit on #10190): 119 letters, then an emoji across the limit.
const emojiCut = wardrobeTriggerCandidates({
  extensions: {
    wardrobe: {
      items: [
        {
          id: "e",
          name: "Emoji",
          mode: "outfit",
          prose: "a".repeat(119) + "\u{1F600} and more",
          tags: ["fun"],
          triggerTags: ["fun"],
        },
      ],
    },
  },
})[0]!.description;
assert.equal(emojiCut, "a".repeat(119) + "…", "a cut through an emoji stops before it");
assert.deepEqual(
  wardrobeTriggerCandidates(card("casual")).map((candidate) => candidate.name),
  ["Club Night", "Long"],
  "the worn outfit is not suggested",
);

// Matching: whole words, ignoring case, keys only.
const candidates = wardrobeTriggerCandidates(card(null));
const names = (matched: WardrobeTriggerCandidate[]) => matched.map((candidate) => candidate.name);
assert.deepEqual(names(matchWardrobeTriggers(candidates, "Let's go to the PARTY tonight!", 0)), ["Club Night"]);
assert.deepEqual(names(matchWardrobeTriggers(candidates, "A partygoer waved.", 0)), [], "whole words only");
assert.deepEqual(names(matchWardrobeTriggers(candidates, "Club Night was fun.", 0)), [], "the name is not a key");
assert.deepEqual(names(matchWardrobeTriggers(candidates, "", 0)), []);

// The cap and the shuffle: with 4 matches, seeds 2 apart (the message count moves by about 2 a turn) show all of them.
const casuals = ["A", "B", "C", "D"].map((name) => ({ name, description: "", keys: ["casual"] }));
const shown = new Set<string>();
for (const seed of [10, 12, 14]) {
  const matched = matchWardrobeTriggers(casuals, "something casual", seed);
  assert.equal(matched.length, WARDROBE_TRIGGER_MAX);
  for (const candidate of matched) shown.add(candidate.name);
}
assert.deepEqual([...shown].sort(), ["A", "B", "C", "D"], "every casual outfit takes a turn");
assert.deepEqual(names(matchWardrobeTriggers(casuals, "casual", 3)), ["D", "A", "B"], "the window wraps");

// The block: plural, grouped, worded so it doesn't steer.
assert.equal(
  wardrobeHintBlock("Miyu", [
    { name: "Club Night", description: "black shorts, moss-green top", keys: [] },
    { name: "Weekend", description: "", keys: [] },
  ]),
  "Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change:\n" +
    "- Club Night: black shorts, moss-green top\n- Weekend",
);
assert.equal(wardrobeHintBlock("Miyu", []), "");
// Forms (#10255): their own line, after the outfits.
assert.equal(
  wardrobeHintBlock("Miyu", [
    { kind: "form", name: "Wolf", description: "grey fur, yellow eyes", keys: [] },
    { kind: "outfit", name: "Weekend", description: "", keys: [] },
  ]),
  "Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change:\n- Weekend\n" +
    "Forms Miyu can take that fit the scene, to use only if the story calls for one:\n- Wolf: grey fur, yellow eyes",
);
// A Form with keywords is a candidate unless worn.
const shifter = (formWorn: boolean) => ({
  extensions: {
    wardrobe: {
      items: [
        { id: "wolf", name: "Wolf", mode: "transformation", prose: "Grey fur.", tags: ["moon"], triggerTags: ["moon"] },
      ],
    },
    wardrobeActive: { outfit: null, form: formWorn ? { id: "wolf", name: "Wolf" } : null },
  },
});
assert.deepEqual(wardrobeTriggerCandidates(shifter(false)), [
  { kind: "form", name: "Wolf", description: "Grey fur.", keys: ["moon"] },
]);
assert.deepEqual(wardrobeTriggerCandidates(shifter(true)), [], "the worn Form is not suggested");

// Through storage: the builder reads the projected cards and the last 2 scanned messages.
const { buildApp } = await import("../../../packages/server/src/app.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { collectCurrentWardrobeEntries, personaScanValues } =
  await import("../../../packages/server/src/services/prompt/macro-context.js");

// Reference and macro scans read the persona fields, but not the keyword outfits: only matched ones reach the prompt.
assert.deepEqual(
  personaScanValues({
    appearance: "Tall",
    wardrobeTriggers: JSON.stringify([{ name: "Gala", description: "{{char::Bob}}", keys: ["gala"] }]),
  }),
  ["Tall"],
);
assert.deepEqual(personaScanValues(undefined), []);
const { characterDataSchema, setChatWardrobePick, CHAT_WARDROBE_METADATA_KEY } =
  await import("../../../packages/shared/src/index.js");
const app = await buildApp();
await app.ready();
try {
  async function request(method: "POST" | "PATCH" | "GET", url: string, payload?: unknown) {
    const response = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    assert.equal(response.statusCode, 200, `${method} ${url}: ${response.body}`);
    return response.json();
  }
  const wardrobe = {
    items: [
      { id: "home", name: "Home", mode: "outfit", prose: "A grey hoodie.", default: true },
      {
        id: "club",
        name: "Club Night",
        mode: "outfit",
        prose: "{{char}}'s black shorts.",
        tags: ["party"],
        triggerTags: ["party"],
      },
    ],
  };
  const miyu = await request("POST", "/api/characters", {
    data: characterDataSchema.parse({ name: "Miyu", extensions: { wardrobe } }),
  });
  // A second cast member owning an outfit with the same name and text: its group must not be dropped as a duplicate.
  const rin = await request("POST", "/api/characters", {
    data: characterDataSchema.parse({
      name: "Rin",
      extensions: {
        wardrobe: {
          items: [
            {
              id: "club",
              name: "Club Night",
              mode: "outfit",
              prose: "Shorts.",
              tags: ["party"],
              triggerTags: ["party"],
            },
          ],
        },
      },
    }),
  });
  const chat = await request("POST", "/api/chats", { name: "Club", mode: "roleplay", characterIds: [miyu.id, rin.id] });
  const db = await getDB();
  const ctx = { chatId: chat.id, user: "Fel" } as never;
  const collect = (scan: Array<{ role: string; content: string }>, macroCtx = ctx) =>
    collectCurrentWardrobeEntries(db, [miyu.id, rin.id], macroCtx, "xml", scan).then((entries) =>
      entries.map((entry) => entry.content).join("\n"),
    );

  assert.equal(await collect([{ role: "user", content: "Quiet night in." }]), "", "nothing named, no block");
  const both = await collect([
    { role: "system", content: "party (a system line is not scanned)" },
    { role: "user", content: "Want to go to a party?" },
  ]);
  assert.match(
    both,
    /Saved outfits Miyu owns that fit the scene, to use only if the story calls for a change:\n\s*- Club Night: Miyu's black shorts\./,
  );
  assert.match(both, /Saved outfits Rin owns that fit the scene[^\n]*\n\s*- Club Night: Shorts\./, "Rin's group stays");
  assert.doesNotMatch(both, /What these characters wear/, "only hints: no worn header (the default is quiet)");
  assert.equal(
    await collect([
      { role: "user", content: "There was a party last week." },
      { role: "assistant", content: "Mm." },
      { role: "user", content: "Anyway." },
    ]),
    "",
    "only the last 2 messages are scanned",
  );

  // A worn outfit keeps its header, the hints follow; the worn outfit itself is not suggested.
  await request("PATCH", `/api/chats/${chat.id}/metadata`, {
    [CHAT_WARDROBE_METADATA_KEY]: setChatWardrobePick({}, "character", miyu.id, "outfit", "club")[
      CHAT_WARDROBE_METADATA_KEY
    ],
  });
  const worn = await collect([{ role: "user", content: "party!" }]);
  assert.match(
    worn,
    /What these characters wear, or have turned into, in this chat now.[^\n]*\n\s*Miyu is wearing the "Club Night" outfit/,
  );
  assert.doesNotMatch(worn, /Miyu owns/, "the worn outfit is not suggested");
  assert.match(worn, /Rin owns/);

  // The persona's candidates ride in personaFields as JSON and resolve as the persona.
  const persona = await collect([{ role: "assistant", content: "Gym time." }], {
    chatId: chat.id,
    user: "Fel",
    personaFields: {
      wardrobeTriggers: JSON.stringify([{ name: "Gym Kit", description: "{{user}}'s leggings", keys: ["gym"] }]),
    },
  } as never);
  assert.match(persona, /Saved outfits Fel owns that fit the scene[^\n]*\n\s*- Gym Kit: Fel's leggings/);
  assert.doesNotMatch(
    await collect([{ role: "user", content: "gym" }], {
      chatId: chat.id,
      user: "Fel",
      personaFields: { wardrobeTriggers: "not json" },
    } as never),
    /Fel owns/,
    "malformed candidates give none",
  );
} finally {
  await app.close();
}
console.log("wardrobe tag triggers regression passed");
