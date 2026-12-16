// NPC avatars: refreshing an avatar's revision, matching the same avatar file, and normalizing NPC names.
// NPC sprites: a tracked NPC linked to a character card by its exact name shows that card's full-body sprites.
import assert from "node:assert/strict";
import {
  findSpeakerSprites,
  linkNpcsToCards,
  resolveFullBodySprite,
} from "../../../packages/client/src/lib/game-full-body-pose.js";
import {
  isSameNpcAvatarResource,
  normalizeNpcAvatarName,
  withFreshNpcAvatarRevision,
  withoutNpcAvatarRevision,
} from "../../../packages/client/src/lib/game-npc-avatar.js";

const refreshedNpcAvatar = withFreshNpcAvatarRevision("/avatars/npc/chat/albedo.png?size=small#portrait");
assert.match(refreshedNpcAvatar, /mariAvatarRevision=/u);
assert.equal(withoutNpcAvatarRevision(refreshedNpcAvatar), "/avatars/npc/chat/albedo.png?size=small#portrait");
assert.equal(isSameNpcAvatarResource(refreshedNpcAvatar, "/avatars/npc/chat/albedo.png?size=small#portrait"), true);
assert.equal(normalizeNpcAvatarName("Director Althea Voss Friendly"), normalizeNpcAvatarName("Director Althea Voss"));
assert.equal(normalizeNpcAvatarName("Benemy"), "benemy");
assert.equal(normalizeNpcAvatarName("Director__Althea--Voss Friendly"), normalizeNpcAvatarName("Director Althea Voss"));

// The player is Aria and Kael Stormborn is in the party. Emma, Kael and Mira Vale have one card each, Lyra has two.
const libraryCards = [
  { id: "emma", name: "Emma" },
  { id: "kael", name: "Kael" },
  { id: "mira", name: "Mira Vale" },
  { id: "lyra-1", name: "Lyra" },
  { id: "lyra-2", name: "Lyra" },
  { id: "aria", name: "Aria" },
];
const linkedCards = linkNpcsToCards(["emma", "Mira Vale", "Guard", "Lyra", "Kael", "Aria"], libraryCards, [
  "Aria",
  "Kael Stormborn",
]);
assert.deepEqual(
  linkedCards.map((card) => card.id),
  ["emma", "mira"],
  "only an NPC named exactly as one card, in a name nobody in the game answers to, is linked",
);

const spritesById: Record<string, Array<{ expression: string }>> = {
  "kael-stormborn": [{ expression: "full_idle" }],
  emma: [{ expression: "happy" }, { expression: "full_idle" }, { expression: "full_happy" }],
  mira: [{ expression: "full_idle" }],
};
const spriteCards = [
  { id: "kael-stormborn", name: "Kael Stormborn" },
  ...linkedCards.map((card) => ({ ...card, linked: true })),
].map((card) => ({ ...card, sprites: spritesById[card.id] }));
assert.deepEqual(resolveFullBodySprite({ mode: "dialogue", name: "Emma", token: "happy" }, spriteCards), {
  characterId: "emma",
  pose: "full_happy",
});
assert.deepEqual(resolveFullBodySprite({ mode: "combat", name: "Emma", token: "attack" }, spriteCards), {
  characterId: "emma",
  pose: "full_idle",
});
assert.deepEqual(resolveFullBodySprite({ mode: "dialogue", name: "Mira Vale", token: null }, spriteCards), {
  characterId: "mira",
  pose: "full_idle",
});
// A linked card answers to its exact name only: "Mira" is not the NPC linked to Mira Vale, nor "Emma Watson" Emma.
for (const unlinked of ["Guard", "Lyra", "Mira", "Emma Watson"]) {
  assert.equal(
    resolveFullBodySprite({ mode: "dialogue", name: unlinked, token: "happy" }, spriteCards),
    null,
    unlinked,
  );
}
// A party member called by their first name is still that member, not the card named Kael.
assert.deepEqual(resolveFullBodySprite({ mode: "dialogue", name: "Kael", token: null }, spriteCards), {
  characterId: "kael-stormborn",
  pose: "full_idle",
});

// Expression sprites too: the game's own answer to a variant of a name, a linked card to its exact name only.
const gameSprites = new Map([["kael stormborn", ["party Kael"]]]);
const linkedSprites = new Map([["mira vale", ["linked Mira"]]]);
assert.deepEqual(findSpeakerSprites(gameSprites, linkedSprites, "Kael"), ["party Kael"]);
assert.deepEqual(findSpeakerSprites(gameSprites, linkedSprites, "Mira Vale"), ["linked Mira"]);
assert.equal(findSpeakerSprites(gameSprites, linkedSprites, "Mira"), undefined);
