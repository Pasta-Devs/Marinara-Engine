// NPC avatars: refreshing an avatar's revision, matching the same avatar file, and normalizing NPC names.
// NPC sprites: a tracked NPC linked to a character card by its exact name shows that card's full-body sprites.
import assert from "node:assert/strict";
import { linkNpcsToCards, resolveFullBodySprite } from "../../../packages/client/src/lib/game-full-body-pose.js";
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

// The player is Aria and Kael Stormborn is in the party. Emma and Kael have one card each, Lyra has two.
const libraryCards = [
  { id: "emma", name: "Emma" },
  { id: "kael", name: "Kael" },
  { id: "lyra-1", name: "Lyra" },
  { id: "lyra-2", name: "Lyra" },
  { id: "aria", name: "Aria" },
];
const linkedCards = linkNpcsToCards(["emma", "Guard", "Lyra", "Kael", "Aria"], libraryCards, [
  "Aria",
  "Kael Stormborn",
]);
assert.deepEqual(
  linkedCards.map((card) => card.id),
  ["emma"],
  "only an NPC named exactly as one card, in a name nobody in the game answers to, is linked",
);

const spritesById: Record<string, Array<{ expression: string }>> = {
  "kael-stormborn": [{ expression: "full_idle" }],
  emma: [{ expression: "happy" }, { expression: "full_idle" }, { expression: "full_happy" }],
};
const spriteCards = [{ id: "kael-stormborn", name: "Kael Stormborn" }, ...linkedCards].map((card) => ({
  ...card,
  sprites: spritesById[card.id],
}));
assert.deepEqual(resolveFullBodySprite({ mode: "dialogue", name: "Emma", token: "happy" }, spriteCards), {
  characterId: "emma",
  pose: "full_happy",
});
assert.deepEqual(resolveFullBodySprite({ mode: "combat", name: "Emma", token: "attack" }, spriteCards), {
  characterId: "emma",
  pose: "full_idle",
});
for (const unlinked of ["Guard", "Lyra"]) {
  assert.equal(resolveFullBodySprite({ mode: "dialogue", name: unlinked, token: "happy" }, spriteCards), null);
}
// A party member called by their first name is still that member, not the card named Kael.
assert.deepEqual(resolveFullBodySprite({ mode: "dialogue", name: "Kael", token: null }, spriteCards), {
  characterId: "kael-stormborn",
  pose: "full_idle",
});
