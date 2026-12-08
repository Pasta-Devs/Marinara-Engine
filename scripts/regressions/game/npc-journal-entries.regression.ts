// #10307: an NPC met mid-session reached the game's NPC list through a portrait, saved as a name and a picture only
// (no description, gender, pronouns or location, and a name slug for an id), and nothing filled it in later.
// generate-assets now saves who the NPC is from the Character Tracker's row, and the scene's location for a new NPC
// or one in the scene, never for a known NPC whose portrait is redrawn from elsewhere.
import assert from "node:assert/strict";
import type { GameNpc } from "../../../packages/shared/src/types/game.js";
import {
  buildGeneratedNpcAvatarEntries,
  upsertGameNpcAvatarEntries,
} from "../../../packages/server/src/routes/game.routes.js";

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
