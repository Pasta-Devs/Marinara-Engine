// #10307: an NPC met mid-session reached the game's NPC list through a portrait, saved as a name and a picture only
// (no description, gender, pronouns or location, and a name slug for an id), and nothing filled it in later.
// generate-assets now saves who the NPC is from the Character Tracker's row, and the scene's location for a new NPC
// or one in the scene, never for a known NPC whose portrait is redrawn from elsewhere.
import assert from "node:assert/strict";
import type { GameNpc } from "../../../packages/shared/src/types/game.js";
import {
  gameBondOffScreenPairs,
  gameBondWeek,
  gameBondWeekText,
} from "../../../packages/shared/src/features/game-bonds.js";
import {
  GAME_MEMORIES_KEPT,
  gameMemoriesAfterReplies,
  gameMemoriesText,
  gameMemoryEditsAfterSwipeRemoval,
  gameMemoryNameMentioned,
  gameMemoryPeopleNamed,
} from "../../../packages/shared/src/features/game-memories.js";
import { readGameMemories } from "../../../packages/server/src/services/game/game-memories.service.js";
import {
  buildGeneratedNpcAvatarEntries,
  upsertGameNpcAvatarEntries,
} from "../../../packages/server/src/services/game/scene-asset-npcs.js";

const known: GameNpc = {
  id: "brask-id",
  name: "Guildmaster Brask",
  emoji: "🧑",
  description: "A scarred Arcanine.",
  descriptionSource: "model",
  gender: "",
  pronouns: null,
  location: "",
  reputation: 10,
  notes: ["met"],
  avatarUrl: null,
};
const away: GameNpc = { ...known, id: "vey-id", name: "Archivist Vey", description: "A Gardevoir.", location: "" };

const entries = buildGeneratedNpcAvatarEntries({
  generatedAvatars: [
    { name: "Pip", avatarUrl: "/api/avatars/npc/c/pip.webp" },
    { name: "Quill", avatarUrl: "/api/avatars/npc/c/quill.webp" },
    { name: "Guildmaster Brask", avatarUrl: "/api/avatars/npc/c/brask.webp" },
    { name: "Archivist Vey", avatarUrl: "/api/avatars/npc/c/vey.webp" },
  ],
  // A portrait asked for from the narration: a name and nothing else.
  requested: [
    { name: "Pip", description: "", gender: null, pronouns: null },
    { name: "Quill", description: "" },
    { name: "Guildmaster Brask", description: "", gender: "", pronouns: null },
    { name: "Archivist Vey", description: "" },
  ],
  currentNpcs: [known, away],
  presentCharacters: [
    // The packaged tracker keeps gender and pronouns in its custom fields.
    {
      name: "Pip",
      appearance: "A small Pichu with a torn scarf.",
      customFields: { Gender: "male", Pronouns: "he/him" },
    },
    { name: "Guildmaster Brask", appearance: "ignored: he has a description", gender: "male" },
  ],
  sceneLocation: "Treasure Town",
});
const byName = new Map(entries.map((entry) => [entry.name, entry]));

// A new NPC the tracker knows: who they are, and where the scene is.
assert.equal(byName.get("Pip")?.description, "A small Pichu with a torn scarf.");
assert.equal(byName.get("Pip")?.gender, "male");
assert.equal(byName.get("Pip")?.pronouns, "he/him");
assert.equal(byName.get("Pip")?.location, "Treasure Town");
// A new NPC the tracker has no row for: still the scene they were asked for in.
assert.equal(byName.get("Quill")?.description, "");
assert.equal(byName.get("Quill")?.location, "Treasure Town");
// A known NPC in the scene: their own description stays; a blank gender takes the tracker's.
assert.equal(byName.get("Guildmaster Brask")?.description, "A scarred Arcanine.");
assert.equal(byName.get("Guildmaster Brask")?.gender, "male");
assert.equal(byName.get("Guildmaster Brask")?.location, "Treasure Town");
// A known NPC redrawn while not in the scene: no location from where the party happens to be.
assert.equal(byName.get("Archivist Vey")?.location, null);

const saved = upsertGameNpcAvatarEntries([known, away], entries);
const pip = saved.find((npc) => npc.name === "Pip");
assert.ok(pip);
assert.match(pip.id, /^[0-9a-f-]{36}$/u, "a new NPC gets a UUID like setup's NPCs, not a name slug");
assert.equal(pip.descriptionSource, "narration");
assert.equal(pip.location, "Treasure Town");
assert.equal(pip.gender, "male");
const quill = saved.find((npc) => npc.name === "Quill");
assert.equal(quill?.gender, null);
assert.equal(quill?.pronouns, null);
const brask = saved.find((npc) => npc.name === "Guildmaster Brask");
assert.equal(brask?.id, "brask-id");
assert.equal(brask?.descriptionSource, "model");
assert.equal(brask?.location, "Treasure Town");
assert.equal(brask?.reputation, 10);
assert.equal(saved.find((npc) => npc.name === "Archivist Vey")?.location, "");

// Follow-up: with the Character Tracker off, a portrait for an NPC the story introduced (Soot) had nothing to draw
// from or save. generate-assets now reads who they are from the story, and saves it as the model's description.
const { buildNpcStoryProfileMessages, npcStoryProfilesForReview, npcStoryProfilesFromRequest, parseNpcStoryProfiles } =
  await import("../../../packages/server/src/services/game/npc-story-profile.js");
const storyMessages = buildNpcStoryProfileMessages({
  names: ["Soot"],
  transcript: "[assistant] A Quilava named Soot leaps down from Wattlewatch Tower, flames flickering on his back.",
  setting: "Pokemon Mystery Dungeon",
});
assert.match(String(storyMessages[1]?.content), /- Soot/u);
assert.match(String(storyMessages[1]?.content), /Quilava named Soot/u);
const longStory = `STORY_START ${"The tide turns under the old bridge. ".repeat(900)}STORY_END`;
const longStoryMessages = buildNpcStoryProfileMessages({ names: ["Soot"], transcript: longStory });
assert.ok(longStoryMessages[1]?.content.includes(longStory), "the story is read whole");
const storyProfiles = parseNpcStoryProfiles(
  '```json\n{"npcs":[{"name":"Soot","description":"A Quilava scout with flames along his back.","gender":"male","pronouns":"he/him"},' +
    '{"name":"Stranger","description":"Not asked for."},{"name":"Ember","description":""}]}\n```',
  ["Soot", "Ember"],
);
assert.deepEqual([...storyProfiles.keys()], ["soot"], "only names asked for, and only with a description");
assert.equal(storyProfiles.get("soot")?.gender, "male");
assert.equal(parseNpcStoryProfiles("not json", ["Soot"]).size, 0);

const [sootEntry] = buildGeneratedNpcAvatarEntries({
  generatedAvatars: [{ name: "Soot", avatarUrl: "/api/avatars/npc/c/soot.webp" }],
  requested: [{ name: "Soot", description: "" }],
  currentNpcs: [],
  presentCharacters: [],
  sceneLocation: "Wattlewatch Tower",
  storyProfiles,
});
assert.equal(sootEntry?.description, "A Quilava scout with flames along his back.");
assert.equal(sootEntry?.descriptionSource, "model");
assert.equal(sootEntry?.pronouns, "he/him");
const [soot] = upsertGameNpcAvatarEntries([], sootEntry ? [sootEntry] : []);
assert.equal(soot?.descriptionSource, "model", "the Journal shows a model description");
assert.equal(soot?.gender, "male");
assert.equal(soot?.location, "Wattlewatch Tower");
// A known description is never replaced by the story profile.
const [kept] = buildGeneratedNpcAvatarEntries({
  generatedAvatars: [{ name: "Soot", avatarUrl: "/api/avatars/npc/c/soot.webp" }],
  requested: [{ name: "Soot", description: "" }],
  currentNpcs: [{ ...known, id: "soot-id", name: "Soot", description: "Set by the user.", descriptionSource: "user" }],
  presentCharacters: [],
  sceneLocation: null,
  storyProfiles,
});
assert.equal(kept?.description, "Set by the user.");
assert.equal(kept?.descriptionSource, undefined);

// The profiles a prompt review was built from come back with the confirmed prompts and are reused, so the Journal
// gets them even if a second read of the story fails.
const reviewRows = npcStoryProfilesForReview([{ name: "Soot" }, { name: "soot" }, { name: "Ember" }], storyProfiles);
assert.deepEqual(reviewRows, [
  { name: "Soot", description: "A Quilava scout with flames along his back.", gender: "male", pronouns: "he/him" },
]);
assert.equal(npcStoryProfilesForReview([{ name: "Ember" }], storyProfiles), undefined);
const reviewed = npcStoryProfilesFromRequest([
  ...(reviewRows ?? []),
  { name: "Ember", description: "   " },
  { name: "Ash", description: "A Charmander.", gender: " ", pronouns: null },
]);
assert.deepEqual([...reviewed.keys()], ["soot", "ash"], "blank descriptions are dropped");
assert.deepEqual(reviewed.get("soot"), storyProfiles.get("soot"));
assert.equal(reviewed.get("ash")?.gender, null, "a blank gender is missing");

// #10908: the player could upload or draw an NPC's portrait but not say what they look like, so a recurring NPC
// drifted from picture to picture. The look the player writes in the Journal (`imageAppearance`) is now what their
// portraits and the scene illustrations they are in draw, in place of the description, and nothing automatic
// writes or drops it.
const { collectIllustrationCharacterAssets } =
  await import("../../../packages/server/src/services/game/game-illustration-assets.js");
const { resolveNpcPortraitAppearance } = await import("../../../packages/server/src/services/game/scene-asset-npcs.js");
const { buildNpcPortraitProviderPrompt, buildSceneIllustrationProviderPrompt } =
  await import("../../../packages/server/src/services/game/game-asset-generation.js");
const { addNameLookupEntry } = await import("../../../packages/server/src/services/game/npc-avatar-utils.js");
const { processReputationActions } = await import("../../../packages/server/src/services/game/reputation.service.js");
const { normalizeNextSessionNpcs } = await import("../../../packages/server/src/services/game/next-session-plan.js");

const look = "short silver hair, black eyepatch, crimson longcoat";
const mira: GameNpc = {
  ...known,
  id: "mira-id",
  name: "Mira",
  description: "A tall elf ranger in green leathers.",
  descriptionSource: "model",
  imageAppearance: `  ${look}\n`,
};
const miraRow = { name: "Mira", appearance: "Long blonde hair, a green cloak.", outfit: "Green cloak", mood: "Wary" };
const imageRequest = { imgModel: "unused", imgBaseUrl: "", imgApiKey: "" };

// Her portrait is drawn from the look alone: not her description, not the Character Tracker's row.
const portraitAppearance = resolveNpcPortraitAppearance({ description: mira.description }, mira, miraRow);
assert.equal(portraitAppearance, look);
const portrait = await buildNpcPortraitProviderPrompt({
  ...imageRequest,
  chatId: "c",
  npcName: "Mira",
  appearance: portraitAppearance,
});
assert.ok(portrait.prompt.includes(look), "the look reaches the portrait prompt");
assert.doesNotMatch(portrait.prompt, /elf ranger|blonde/u);
// An empty look is today's portrait: her description and the tracker's row.
assert.match(
  resolveNpcPortraitAppearance({ description: null }, { ...mira, imageAppearance: " " }, miraRow),
  /elf ranger/u,
);

// A scene with her in it. A library card that happens to share her name loses to the look this game set; Bram's card
// still describes Bram.
const cards = new Map<string, string>();
addNameLookupEntry(cards, "Mira", "A bard with curly red hair.");
addNameLookupEntry(cards, "Bram", "A stocky dwarf smith with a braided beard.");
const sceneLines = async (characters: string[], npc: GameNpc, cardLookup = cards) =>
  (
    await collectIllustrationCharacterAssets({
      illustration: { prompt: "An argument on the dock at dusk.", characters },
      characterNames: [],
      trackedNpcs: [{ name: "Mira", description: miraRow.appearance }],
      gameNpcs: [npc],
      charReferenceByName: new Map(),
      charReferenceSourceByName: new Map(),
      charAvatarByName: new Map(),
      charDescriptionByName: cardLookup,
      includeReferenceImages: false,
    })
  ).characterDescriptions;
const scene = await sceneLines(["Mira", "Bram"], mira);
assert.deepEqual(scene, [
  `Mira's Appearance: ${look}`,
  "Bram's Appearance: A stocky dwarf smith with a braided beard.",
]);
const scenePrompt = await buildSceneIllustrationProviderPrompt({
  ...imageRequest,
  chatId: "c",
  prompt: "An argument on the dock at dusk.",
  characters: ["Mira", "Bram"],
  characterDescriptions: scene,
});
assert.ok(scenePrompt.prompt.includes(look), "the look reaches the scene illustration prompt");
assert.doesNotMatch(scenePrompt.prompt, /curly red hair|blonde|elf ranger/u);
// The scene names her with a title: the look still comes before her description.
const bramOnly = new Map<string, string>();
addNameLookupEntry(bramOnly, "Bram", "A stocky dwarf smith with a braided beard.");
assert.deepEqual(await sceneLines(["Captain Mira"], mira, bramOnly), [`Captain Mira's Appearance: ${look}`]);
// An empty look is today's scene: the card with her name first.
assert.deepEqual(await sceneLines(["Mira"], { ...mira, imageAppearance: "" }), [
  "Mira's Appearance: A bard with curly red hair.",
]);
// Captain Mira has a look and Mira, another NPC, has only her description. A scene with "Mira" drew her with the
// captain's look through the name word they share; she keeps her own description now. With no NPC named Mira, the
// captain's look still answers to "Mira", after a card with that name.
const captain: GameNpc = { ...mira, id: "captain-id", name: "Captain Mira", description: "" };
const plainMira: GameNpc = { ...mira, imageAppearance: undefined };
const npcSceneLines = async (
  characters: string[],
  npcs: GameNpc[],
  cardLookup = bramOnly,
  trackedNpcs: Array<Record<string, unknown>> = [],
) =>
  (
    await collectIllustrationCharacterAssets({
      illustration: { prompt: "An argument on the dock at dusk.", characters },
      characterNames: [],
      trackedNpcs,
      gameNpcs: npcs,
      charReferenceByName: new Map(),
      charReferenceSourceByName: new Map(),
      charAvatarByName: new Map(),
      charDescriptionByName: cardLookup,
      includeReferenceImages: false,
    })
  ).characterDescriptions;
assert.deepEqual(await npcSceneLines(["Mira", "Captain Mira"], [captain, plainMira]), [
  "Mira's Appearance: A tall elf ranger in green leathers.",
  `Captain Mira's Appearance: ${look}`,
]);
assert.deepEqual(await npcSceneLines(["Mira"], [captain]), [`Mira's Appearance: ${look}`]);
assert.deepEqual(await npcSceneLines(["Mira"], [captain], cards), ["Mira's Appearance: A bard with curly red hair."]);
// The Mira who is only in the Character Tracker, not in the game's NPCs, keeps her tracker description too.
assert.deepEqual(
  await npcSceneLines(["Mira"], [captain], bramOnly, [{ name: "Mira", description: miraRow.appearance }]),
  [`Mira's Appearance: ${miraRow.appearance}`],
);

// Nothing automatic writes or drops the look: a portrait saved for her, a reputation change and the next session's
// NPCs all keep it as the player wrote it.
const [savedMira] = upsertGameNpcAvatarEntries(
  [mira],
  buildGeneratedNpcAvatarEntries({
    generatedAvatars: [{ name: "Mira", avatarUrl: "/api/avatars/npc/c/mira.webp" }],
    requested: [{ name: "Mira", description: miraRow.appearance }],
    currentNpcs: [mira],
    presentCharacters: [miraRow],
    sceneLocation: "The dock",
  }),
);
assert.equal(savedMira?.avatarUrl, "/api/avatars/npc/c/mira.webp");
assert.equal(savedMira?.imageAppearance, mira.imageAppearance);
const [helpedMira] = processReputationActions([mira], [{ npcId: "Mira", action: "helped" }]).npcs;
assert.equal(helpedMira?.reputation, 25);
assert.equal(helpedMira?.imageAppearance, mira.imageAppearance);
const nextSessionNpcs = normalizeNextSessionNpcs(
  [
    { name: "Mira", description: "Rewritten by the model." },
    { name: "Oren", description: "A ferryman." },
  ],
  [mira],
);
assert.equal(nextSessionNpcs[0]?.imageAppearance, mira.imageAppearance);
assert.equal(nextSessionNpcs[1]?.imageAppearance, undefined, "only the player writes a look");

// #11785: a reputation tag about a named NPC the game did not track yet changed nobody, so the NPC never reached the
// Journal, and a short form of a tracked name ("Bram" for "Elder Bram") was dropped too.
{
  const { processReputationActions } = await import("../../../packages/server/src/services/game/reputation.service.js");
  const bram: GameNpc = { ...known, id: "bram", name: "Elder Bram", reputation: 0, notes: [] };
  const gilbert: GameNpc = { ...known, id: "gilbert", name: "Старый Гилберт", reputation: 0, notes: [] };
  const result = processReputationActions(
    [bram, gilbert],
    [
      { npcId: "Thorne", action: "helped" },
      { npcId: "Bram", action: "helped" },
      { npcId: "Гилберт", action: "helped" },
      // An unknown id with its tag's name still finds the NPC by name.
      { npcId: "p5-1", npcName: "Thorne", action: "questioned" },
      // Never an NPC: an id alone, or a member of the party.
      { npcId: "p9-2", action: "helped" },
      { npcId: "Vane", action: "helped" },
    ],
    { excludedNames: ["Vane"] },
  );
  const after = new Map(result.npcs.map((npc) => [npc.name, npc]));
  assert.equal(after.get("Thorne")?.reputation, 15, "a new named NPC is tracked with the change");
  assert.equal(after.get("Thorne")?.notes.length, 1, "a change worth nothing adds no +0 note to a known NPC");
  assert.equal(after.get("Elder Bram")?.reputation, 15, "a short name finds the tracked NPC");
  assert.equal(after.get("Старый Гилберт")?.reputation, 15, "also in Cyrillic");
  assert.equal(result.npcs.length, 3);
  assert.deepEqual(result.added, ["Thorne"]);
  assert.deepEqual(
    result.skipped.map((entry) => entry.reason),
    ["not-a-name", "party"],
  );

  // A short name two NPCs share is not guessed, and adds no third.
  const twoBrams = processReputationActions(
    [bram, { ...bram, id: "bram-2", name: "Bram Smith" }],
    [{ npcId: "Bram", action: "insulted" }],
  );
  assert.equal(twoBrams.npcs.length, 2);
  assert.ok(twoBrams.npcs.every((npc) => npc.reputation === 0));
  assert.equal(twoBrams.skipped[0]?.reason, "ambiguous");
  // A short form of a party member's name adds no NPC either.
  const partyShort = processReputationActions([], [{ npcId: "Bram", action: "helped" }], {
    excludedNames: ["Elder Bram"],
  });
  assert.equal(partyShort.npcs.length, 0);
  assert.equal(partyShort.skipped[0]?.reason, "party");
  // A party name that reads like an id is still the party's.
  const unit = processReputationActions([], [{ npcId: "Unit 7", action: "helped" }], { excludedNames: ["Unit 7"] });
  assert.equal(unit.skipped[0]?.reason, "party");

  // A new NPC whose name's id is taken gets a free one, never an existing NPC's.
  const taken = processReputationActions(
    [
      { ...bram, id: "thorne", name: "Gatekeeper", reputation: 7, notes: ["kept"] },
      { ...bram, id: "thorne-2", name: "Watchman", reputation: 9, notes: ["kept"] },
    ],
    [{ npcId: "Thorne", action: "helped" }],
  );
  assert.equal(taken.npcs.length, 3);
  assert.equal(taken.npcs.find((npc) => npc.id === "thorne-2")?.reputation, 9);
  assert.equal(taken.npcs.find((npc) => npc.name === "Thorne")?.id, "thorne-3");

  // "Sam" is never "Samantha".
  const sam = processReputationActions(
    [{ ...bram, id: "samantha", name: "Samantha" }],
    [{ npcId: "Sam", action: "helped" }],
  );
  assert.equal(sam.npcs.find((npc) => npc.id === "samantha")?.reputation, 0);
}

// A reputation change the model words freely still moves the NPC: an impact level with a reason, a known action in
// any case, a clamped number. A change worth nothing writes no "+0" note.
{
  const { processReputationActions } = await import("../../../packages/server/src/services/game/reputation.service.js");
  const { readReputationTags } = await import("../../../packages/shared/src/utils/game-tag-parser.js");
  const base: GameNpc = { ...known, id: "ada", name: "Ada", reputation: 0, notes: ["kept"] };
  const tags = readReputationTags('[reputation: npc="Ada" impact="Moderate Up" reason="Impressed by the repair"]');
  assert.deepEqual(tags, [
    { npcName: "Ada", action: "Impressed by the repair", impact: "Moderate Up", reason: "Impressed by the repair" },
  ]);
  const run = (change: Record<string, unknown>) =>
    processReputationActions([base], [{ npcId: "ada", ...change }]).npcs.find((npc) => npc.id === "ada")!;
  const impressed = run({ impact: tags[0]!.impact, reason: tags[0]!.reason });
  assert.equal(impressed.reputation, 8);
  assert.equal(impressed.notes.at(-1), "[+8 → 8 (neutral)] Impressed by the repair");
  assert.equal(run({ action: "Traded Fair" }).reputation, 8, "an old action word in any case still counts");
  assert.equal(run({ action: "x", modifier: 90 }).reputation, 30, "a given number is clamped");
  const prose = run({ action: "Impressed by skilled repair" });
  assert.equal(prose.reputation, 0);
  assert.deepEqual(prose.notes, ["kept"], "no +0 line");
  assert.equal(run({ action: "CONSTRUCTOR" }).reputation, 0, "an inherited name is no action word");
  const unnoted = processReputationActions([{ ...base, notes: [] }], [{ npcId: "ada", action: "questioned" }]).npcs[0]!;
  assert.equal(unnoted.notes.length, 1, "an NPC with no notes keeps a first one, so the Journal lists them");
  assert.deepEqual(
    readReputationTags('[reputation: npc="Ada" reason="shared a meal"]'),
    [],
    "a reason alone moves nobody",
  );
  assert.equal(
    readReputationTags(`[reputation: npc="Ada" action="helped" reason="${"x".repeat(900)}"]`)[0]!.reason!.length,
    500,
  );
}

// A party member's bond with the player is its own tracking ([bond:]), never an NPC's reputation.
{
  const { gameBondsAfterReplies, gameBondPairs, gameBondKey } =
    await import("../../../packages/shared/src/features/game-bonds.js");
  const names = ["Mira", "Vane", "Ash"];
  const book = gameBondsAfterReplies({}, ['[bond: a="Mira" b="Ash" by="12" why="she took the blow for him"]'], names);
  const [pair] = gameBondPairs(book, names);
  assert.deepEqual([pair?.a, pair?.b, pair?.value, pair?.band], ["Mira", "Ash", 12, "friendly"]);
  const { buildPartySystemPrompt } = await import("../../../packages/server/src/services/game/party-prompts.js");
  const prompt = buildPartySystemPrompt({ partyCards: [], playerName: "Ash", gameActiveState: "exploration" } as never);
  assert.ok(prompt.includes('[bond: a="Party Member" b="Ash or another party member"'));
  assert.ok(!prompt.includes("[reputation:"), "the party never tags its own bonds as reputation");
  // A party turn's bonds and the Game Master's are read in turn order, so near the top a +20 then a -20 gives 80.
  const { gameBondTellings } = await import("../../../packages/server/src/services/game/game-bonds.service.js");
  const tellings = gameBondTellings([
    { role: "assistant", content: '[bond: a="Mira" b="Ash" by="20"]' },
    {
      role: "assistant",
      content: "[party-turn]\nMira sulks.",
      extra: JSON.stringify({ gameBondTags: '[bond: a="Mira" b="Ash" by="-20"]' }),
    },
  ]);
  const [top] = gameBondPairs(
    gameBondsAfterReplies({ [gameBondKey("Mira", "Ash")]: { value: 95 } }, tellings, names),
    names,
  );
  assert.equal(top?.value, 80, "a later party turn's change lands after the Game Master's earlier one");
  // Continuing a reply reads its bonds and none after it; regenerating one leaves its own out.
  const { gameBondTellingsFor } = await import("../../../packages/server/src/services/game/game-bonds.service.js");
  const turns = [
    { id: "r1", role: "assistant", content: "[bond: one]" },
    { id: "r2", role: "assistant", content: "[bond: two]" },
    { id: "r3", role: "assistant", content: "[bond: three]" },
  ];
  assert.deepEqual(gameBondTellingsFor(turns, { continuingMessageId: "r2" }), ["[bond: one]", "[bond: two]"]);
  assert.deepEqual(gameBondTellingsFor(turns, { replacingMessageId: "r2" }), ["[bond: one]"]);
}

// Each person keeps their own memories (2027-01-02): the Game Master's [remember:] tags, read from the replies in turn
// order with the day each was told on, carried between sessions, and corrected or deleted by the player.
{
  const turns = [
    { id: "u1", role: "user", content: "I pay the guard." },
    {
      id: "r1",
      role: "assistant",
      content: 'The guard waves her through. [remember: who="Mira" what="The player paid my debt to the guard."]',
      extra: { gameDay: 2 },
    },
    { id: "p1", role: "assistant", content: '[party-turn] [remember: who="Mira" what="Party turns are not the GM."]' },
    {
      id: "r2",
      role: "assistant",
      content:
        "[remember: who='mira' what='The player lied about the map.'] [remember: who=\"Old Tom\" what=\"Met the player at the ford.\"]",
      extra: { gameDay: 3 },
    },
  ];
  const book = readGameMemories({}, turns);
  assert.deepEqual(
    book.mira?.memories.map((memory) => [memory.id, memory.day, memory.text]),
    [
      ["r1~0:0", 2, "The player paid my debt to the guard."],
      ["r2~0:0", 3, "The player lied about the map."],
    ],
    "a person's memories come from the Game Master's replies only, oldest first, with their day",
  );
  assert.equal(book["old tom"]?.name, "Old Tom");
  assert.equal(
    readGameMemories({}, turns, { replacingMessageId: "r2" }).mira?.memories.length,
    1,
    "a regeneration does not read the memories of the reply it replaces",
  );
  const edited = readGameMemories(
    {
      gameMemories: { mira: book.mira },
      gameMemoryEdits: { "r1~0:0": "The player paid the guard for me.", "r2~0:0": null },
    },
    [],
  );
  assert.deepEqual(
    edited.mira?.memories.map((memory) => memory.text),
    ["The player paid the guard for me."],
    "carried memories keep the player's edits and lose the deleted one",
  );
  assert.deepEqual(readGameMemories({ gameMemoryEdits: { "r2~0:1": null } }, turns)["old tom"], undefined);
  // An edit follows its memory only: another swipe of the same reply is another telling.
  const swiped = turns.map((turn) =>
    turn.id === "r1"
      ? { ...turn, activeSwipeIndex: 1, content: '[remember: who="Tom" what="The player shouted at me."]' }
      : turn,
  );
  assert.equal(
    readGameMemories({ gameMemoryEdits: { "r1~0:0": "Edited." } }, swiped).tom?.memories[0]?.text,
    "The player shouted at me.",
    "an edit of swipe 0 never lands on swipe 1's memory",
  );
  // Deleting a swipe drops its edits and moves the later swipes' edits down with them.
  assert.deepEqual(
    { ...gameMemoryEditsAfterSwipeRemoval({ "r1~0:0": "A.", "r1~2:1": null, "r2~0:0": "B.", old: "C." }, "r1", 0) },
    { "r1~1:1": null, "r2~0:0": "B.", old: "C." },
  );
  assert.equal(gameMemoryEditsAfterSwipeRemoval({ "r2~0:0": "B." }, "r1", 0), null, "no edit of the reply, no change");
  // A person is named by a word of their name, short names too, never inside another word.
  assert.equal(gameMemoryNameMentioned("Bo", "I ask Bo about the road."), true);
  assert.equal(gameMemoryNameMentioned("Old Man", "She told many tales."), false);
  assert.equal(gameMemoryNameMentioned("Mira Voss", "Voss waves."), true);
  assert.equal(gameMemoryNameMentioned("Bo Li", "I ask Bo about the road."), true, "a short part written as a name");
  assert.equal(gameMemoryNameMentioned("Do Han", "What do you want?"), false, "a short part as an ordinary word");
  assert.equal(gameMemoryNameMentioned("bo li", "I ask Bo about the road."), true, "a name stored in lower case");
  assert.equal(gameMemoryNameMentioned("明月", "我问明月。"), true, "a script without spaces is looked for as it is");
  // A person may be called anything, "constructor" too.
  const odd = readGameMemories({}, [
    {
      id: "r9",
      role: "assistant",
      content: '[remember: who="Constructor" what="Built the bridge."] [remember: who="__proto__" what="Odd."]',
    },
  ]);
  assert.equal(odd.constructor?.memories[0]?.text, "Built the bridge.");
  assert.equal(Object.keys(odd).length, 2);
  const many = gameMemoriesAfterReplies(
    {},
    Array.from({ length: GAME_MEMORIES_KEPT + 5 }, (_, index) => ({
      id: `m${index}`,
      content: `[remember: who="Mira" what="Memory ${index}"]`,
    })),
  );
  assert.equal(many.mira?.memories.length, GAME_MEMORIES_KEPT, "only the latest memories are kept");
  assert.equal(many.mira?.memories[0]?.text, "Memory 5");
  const text = gameMemoriesText(gameMemoryPeopleNamed(book, ["Mira", "Tom", "Nobody"]), "Ash");
  assert.match(text, /Mira:\n- \(Day 2\) The player paid my debt to the guard\.\n- \(Day 3\) The player lied/u);
  assert.match(
    text,
    /Old Tom:\n- \(Day 3\) Met the player at the ford\./u,
    "a first name finds the one person it fits",
  );
  assert.match(text, /Of Ash they know only what they saw, were told or remember here/u);
  assert.equal(gameMemoriesText(gameMemoryPeopleNamed(book, ["Nobody"])), "");
}

// Companions' bonds go on between scenes (2027-01-02): once a week the Engine picks the pairs, the Game Master settles them.
{
  const party = ["Ann", "Bo", "Cy", "Di"];
  const week = gameBondOffScreenPairs(party, 2);
  assert.equal(week.length, 3, "at most three pairs a week");
  assert.deepEqual(gameBondOffScreenPairs(party, 2), week, "the same week picks the same pairs");
  assert.ok(week.every(([a, b]) => party.includes(a) && party.includes(b) && a !== b));
  assert.deepEqual(gameBondOffScreenPairs(["Ann", "Bo"], 5), [["Ann", "Bo"]]);
  assert.deepEqual(
    gameBondOffScreenPairs(["Ann", " ann", "Bo"], 1),
    [["Ann", "Bo"]],
    "a name listed twice is one person",
  );
  assert.equal(gameBondWeek(1), 0);
  assert.equal(gameBondWeek(7), 0);
  assert.equal(gameBondWeek(8), 1, "day 8 begins the second week");
  assert.match(gameBondWeekText([["Ann", "Bo"]]), /Ann and Bo spent time together without the player.*\[bond:\]/su);
  assert.equal(gameBondWeekText([]), "");
}
