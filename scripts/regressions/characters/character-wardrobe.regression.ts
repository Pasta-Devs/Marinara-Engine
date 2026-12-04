import assert from "node:assert/strict";
import {
  activeWardrobeOutfitTags,
  activeWardrobeSpriteLink,
  chatWardrobeSpriteLink,
  setChatWardrobePick,
  activeWardrobeOutfitText,
  applyCardWardrobe,
  applyCharacterCardFieldAlternatives,
  cardFromPersona,
  characterDataSchema,
  characterExtensionsSchema,
  canonicalizeLegacyPersonaInput,
  normalizeWardrobeItems,
  splitWardrobeOutfit,
  personaCreateInputSchema,
  personaFromCard,
  personaUpdateInputSchema,
  readPersonaFields,
  readChatWardrobePick,
  readImageAppearanceOverride,
  readImageNegativeTags,
  resolveDeferredCharacterMacros,
  resolveCharacterScopedMacros,
  resolveMacros,
  setChatWardrobePick,
  type MacroContext,
} from "../../../packages/shared/src/index.js";

const wardrobe = {
  items: [
    {
      id: "pj",
      name: "Pyjamas",
      mode: "outfit",
      prose: "Green cat-print pyjamas.",
      imageTags: "pajamas, animal print",
      imageNegativeTags: "shoes",
      imageTagsEnabled: true,
    },
    { id: "coat", name: "Coat", mode: "outfit", prose: "A long grey coat." },
    {
      id: "esper",
      name: "Esper overdrive",
      mode: "transformation",
      prose: "Floating, eyes glowing green.",
      imageTags: "levitation, glowing eyes",
      imageNegativeTags: "standing",
      imageTagsEnabled: true,
    },
    { id: "wolf", name: "Wolf", mode: "transformation", prose: "A grey wolf." },
    { id: "possessed", name: "Possessed", mode: "transformation", prose: "" },
    {
      id: "masked",
      name: "Masked",
      mode: "transformation",
      prose: "",
      imageTags: "mask",
      imageTagsEnabled: true,
    },
    { id: "hat", name: "Hat", mode: "outfit", prose: "" },
  ],
};
const card = {
  name: "Tatsumaki",
  extensions: {
    appearance: "Petite, green hair.",
    imageAppearance: "1girl, petite, green hair",
    imageNegativeTags: "bangs",
    imageAppearanceEnabled: true,
    wardrobe,
  },
};
const ext = (data: Record<string, unknown>) => data.extensions as Record<string, unknown>;
const imageTags = (data: Record<string, unknown>) =>
  readImageAppearanceOverride(ext(data), ext(data).appearance as string);

// Nothing picked, or only unknown / mismatched ids: the very same card object.
assert.equal(applyCardWardrobe(card, null), card);
assert.equal(applyCardWardrobe(card, { outfitId: "missing" }), card);
assert.equal(applyCardWardrobe(card, { formId: "pj", outfitId: "esper" }), card, "mode must match the slot");

// Outfit with ticked tags: Appearance gains the line, tags and negatives are appended / merged.
const pj = applyCardWardrobe(card, { outfitId: "pj" });
assert.equal(ext(pj).appearance, "Petite, green hair.\n\nOutfit (Pyjamas): Green cat-print pyjamas.");
assert.equal(imageTags(pj), "1girl, petite, green hair, pajamas, animal print");
assert.equal(readImageNegativeTags(ext(pj)), "bangs, shoes");
assert.equal(activeWardrobeOutfitText(pj), "Outfit (Pyjamas): Green cat-print pyjamas.");
assert.equal(card.extensions.appearance, "Petite, green hair.", "the authored card is not mutated");

// Outfit without tags: its prose is appended to the card's tags so the picture still shows it.
const coat = applyCardWardrobe(card, { outfitId: "coat" });
assert.equal(imageTags(coat), "1girl, petite, green hair, A long grey coat.");
assert.equal(readImageNegativeTags(ext(coat)), "bangs");

// Card tags off: image prompts read the prose, which already carries the outfit line.
const proseCard = { ...card, extensions: { ...card.extensions, imageAppearanceEnabled: false } };
const proseCoat = applyCardWardrobe(proseCard, { outfitId: "coat" });
assert.equal(imageTags(proseCoat), "Petite, green hair.\n\nOutfit (Coat): A long grey coat.");
assert.equal(readImageNegativeTags(ext(proseCoat)), null);
// ...and an outfit's negatives tick the checkmark without replacing the prose with empty tags.
const prosePj = applyCardWardrobe(proseCard, { outfitId: "pj" });
assert.equal(imageTags(prosePj), "Petite, green hair.\n\nOutfit (Pyjamas): Green cat-print pyjamas.");
assert.equal(readImageNegativeTags(ext(prosePj)), "shoes", "the card's switched-off negatives stay out");
// ...and an outfit written only as ticked tags still reaches the prose (CodeRabbit, #10062).
const tagsOnlyCard = {
  ...proseCard,
  extensions: {
    ...proseCard.extensions,
    wardrobe: {
      items: [
        { id: "swim", name: "Swimsuit", mode: "outfit", prose: "", imageTags: "swimsuit", imageTagsEnabled: true },
      ],
    },
  },
};
const swim = applyCardWardrobe(tagsOnlyCard, { outfitId: "swim" });
assert.equal(imageTags(swim), "Petite, green hair.\n\nOutfit (Swimsuit): swimsuit");
assert.equal(activeWardrobeOutfitText(swim), "Outfit (Swimsuit): swimsuit");
assert.equal(activeWardrobeOutfitTags(swim), null, "a prose card appends no tags to label");

// The prompt writer gets the worn outfit split off as its own line; direct image paths keep the plain list (Ylli, #10062).
assert.deepEqual(activeWardrobeOutfitTags(pj), { name: "Pyjamas", tags: "pajamas, animal print" });
assert.deepEqual(splitWardrobeOutfit(imageTags(pj)!, activeWardrobeOutfitTags(pj)), {
  appearance: "1girl, petite, green hair",
  outfit: "Outfit (Pyjamas): pajamas, animal print",
});
assert.deepEqual(splitWardrobeOutfit(imageTags(coat)!, activeWardrobeOutfitTags(coat)), {
  appearance: "1girl, petite, green hair",
  outfit: "Outfit (Coat): A long grey coat.",
});
assert.deepEqual(
  splitWardrobeOutfit(imageTags(swim)!, activeWardrobeOutfitTags(swim), activeWardrobeOutfitText(swim)),
  { appearance: "Petite, green hair.", outfit: "Outfit (Swimsuit): swimsuit" },
  "a prose card's outfit line is split off too",
);
assert.deepEqual(splitWardrobeOutfit("1girl, red dress", activeWardrobeOutfitTags(pj)), {
  appearance: "1girl, red dress",
  outfit: "",
});
assert.deepEqual(splitWardrobeOutfit("1girl", null), { appearance: "1girl", outfit: "" });
// Only at a tag boundary: "dress" never cuts "sundress" (CodeRabbit, #10062).
assert.deepEqual(splitWardrobeOutfit("1girl, sundress", { name: "D", tags: "dress" }), {
  appearance: "1girl, sundress",
  outfit: "",
});
// The override arrives whitespace-collapsed; authored double spaces or newlines in the outfit tags still match.
assert.deepEqual(splitWardrobeOutfit("1girl, red hat, white  dress", { name: "W", tags: "red hat,\n white   dress" }), {
  appearance: "1girl",
  outfit: "Outfit (W): red hat, white dress",
});

// Form replaces Appearance (labelled, #10097), tags and negatives.
const esper = applyCardWardrobe(card, { formId: "esper" });
assert.equal(ext(esper).appearance, "Form (Esper overdrive): Floating, eyes glowing green.");
assert.equal(imageTags(esper), "levitation, glowing eyes");
assert.equal(readImageNegativeTags(ext(esper)), "standing");
assert.equal(activeWardrobeOutfitText(esper), "");

// Form without its own tags falls back to its prose, never the card's tags (another look).
const wolf = applyCardWardrobe(card, { formId: "wolf" });
assert.equal(imageTags(wolf), "Form (Wolf): A grey wolf.");
assert.equal(readImageNegativeTags(ext(wolf)), null);

// Form + outfit: the outfit goes on top of the form.
const both = applyCardWardrobe(card, { formId: "esper", outfitId: "pj" });
assert.equal(
  ext(both).appearance,
  "Form (Esper overdrive): Floating, eyes glowing green.\n\nOutfit (Pyjamas): Green cat-print pyjamas.",
);
assert.equal(imageTags(both), "levitation, glowing eyes, pajamas, animal print");
assert.equal(readImageNegativeTags(ext(both)), "standing, shoes");
assert.deepEqual(ext(both).wardrobeActive, {
  form: { id: "esper", name: "Esper overdrive", description: "Floating, eyes glowing green." },
  outfit: {
    id: "pj",
    name: "Pyjamas",
    prose: "Green cat-print pyjamas.",
    description: "Green cat-print pyjamas.",
    tags: "pajamas, animal print",
  },
  spriteFolderId: null,
  spriteFolderLocked: false,
});

// A Form with no prose (#10097) keeps the card's look, tags included, and names itself.
const possessed = applyCardWardrobe(card, { formId: "possessed" });
assert.equal(ext(possessed).appearance, "Petite, green hair.\n\nCurrent form: Possessed");
assert.equal(imageTags(possessed), "1girl, petite, green hair");
assert.equal(readImageNegativeTags(ext(possessed)), "bangs");
// ...unless it ticks its own tags, which still replace the card's, and print as its line (#10255: prose, description, tags).
const masked = applyCardWardrobe(card, { formId: "masked" });
assert.equal(ext(masked).appearance, "Petite, green hair.\n\nForm (Masked): mask");
assert.equal(imageTags(masked), "mask");
// An outfit with no prose still names itself, for {{outfit}} too.
const hat = applyCardWardrobe(card, { outfitId: "hat" });
assert.equal(ext(hat).appearance, "Petite, green hair.\n\nCurrent outfit: Hat");
assert.equal(activeWardrobeOutfitText(hat), "Current outfit: Hat");
assert.equal(
  ext(applyCardWardrobe(card, { formId: "possessed", outfitId: "hat" })).appearance,
  "Petite, green hair.\n\nCurrent form: Possessed\n\nCurrent outfit: Hat",
);

// Sprite folders (#10076): the Form's folder wins over the Outfit's; a malformed link drops alone.
const foldered = {
  ...card,
  extensions: {
    ...card.extensions,
    wardrobe: {
      items: card.extensions.wardrobe.items.map((item: { id: string }) =>
        item.id === "pj"
          ? { ...item, spriteFolderId: "folder-pj" }
          : item.id === "esper"
            ? { ...item, spriteFolderId: "folder-esper" }
            : item.id === "coat"
              ? { ...item, spriteFolderId: 42 }
              : item,
      ),
    },
  },
};
assert.deepEqual(activeWardrobeSpriteLink(applyCardWardrobe(foldered, { outfitId: "pj" })), {
  folderId: "folder-pj",
  locked: false,
});
assert.deepEqual(
  activeWardrobeSpriteLink(applyCardWardrobe(foldered, { formId: "esper", outfitId: "pj" })),
  { folderId: "folder-esper", locked: true },
  "the Form's folder wins and is locked",
);
assert.deepEqual(
  activeWardrobeSpriteLink(applyCardWardrobe(foldered, { formId: "wolf", outfitId: "pj" })),
  { folderId: "folder-pj", locked: false },
  "a Form without a folder leaves the Outfit's, unlocked",
);
assert.equal(
  activeWardrobeSpriteLink(applyCardWardrobe(foldered, { outfitId: "coat" })),
  null,
  "a malformed link is dropped",
);
// The client reads the same link from the chat's pick and the card's own wardrobe, without the projection.
const pickedChat = setChatWardrobePick(
  setChatWardrobePick({}, "character", "c1", "outfit", "pj"),
  "character",
  "c1",
  "form",
  "esper",
);
assert.deepEqual(chatWardrobeSpriteLink(pickedChat, "character", "c1", foldered.extensions.wardrobe), {
  folderId: "folder-esper",
  locked: true,
});
assert.equal(chatWardrobeSpriteLink(pickedChat, "character", "other", foldered.extensions.wardrobe), null);
// One card id, either library: a card moved to Personas still wears its pick from before the move (#10015, D5).
assert.deepEqual(chatWardrobeSpriteLink(JSON.stringify(pickedChat), "persona", "c1", foldered.extensions.wardrobe), {
  folderId: "folder-esper",
  locked: true,
});
assert.equal(
  normalizeWardrobeItems(foldered.extensions.wardrobe).some((item) => item.id === "coat"),
  true,
  "the item survives a malformed link",
);
assert.equal(activeWardrobeSpriteLink(card), null);

// Legacy top-level appearance follows the projection.
const legacy = applyCardWardrobe({ ...card, appearance: "old" }, { outfitId: "coat" });
assert.equal(legacy.appearance, ext(legacy).appearance);

// An Appearance alternative is the base an outfit adds to.
const withAlternative = {
  ...card,
  extensions: {
    ...card.extensions,
    cardFieldAlternatives: [{ id: "alt", field: "appearance", value: "Older, long hair.", chatIds: ["c1"] }],
  },
};
const altThenOutfit = applyCardWardrobe(applyCharacterCardFieldAlternatives(withAlternative, "c1"), {
  outfitId: "coat",
});
assert.equal(ext(altThenOutfit).appearance, "Older, long hair.\n\nOutfit (Coat): A long grey coat.");

// Lenient normalization: a broken item drops alone, duplicates keep the first.
assert.deepEqual(
  normalizeWardrobeItems({
    items: [
      { id: "a", name: "A", mode: "outfit" },
      { id: "b", mode: "hat" },
      { id: "a", name: "dup", mode: "outfit" },
    ],
  }).map((item) => [item.id, item.name, item.prose]),
  [["a", "A", ""]],
);
assert.deepEqual(normalizeWardrobeItems("not json"), []);
assert.equal(
  normalizeWardrobeItems({ items: [{ id: "x", name: "y".repeat(80), mode: "outfit" }] })[0]!.name.length,
  60,
);

// Chat picks: per card and slot, cleared slots and empty maps leave the metadata.
let metadata: Record<string, unknown> = { other: 1 };
metadata = setChatWardrobePick(metadata, "character", "t", "outfit", "pj");
metadata = setChatWardrobePick(metadata, "character", "t", "form", "esper");
metadata = setChatWardrobePick(metadata, "persona", "u", "outfit", "gym");
assert.deepEqual(readChatWardrobePick(metadata, "character", "t"), { outfitId: "pj", formId: "esper" });
assert.deepEqual(readChatWardrobePick(JSON.stringify(metadata), "persona", "u"), { outfitId: "gym" });
metadata = setChatWardrobePick(metadata, "character", "t", "form", null);
assert.deepEqual(readChatWardrobePick(metadata, "character", "t"), { outfitId: "pj" });
// One id is one card in either library (#10015, D5): moved to Personas, it keeps its pick, and a write moves it there.
assert.deepEqual(readChatWardrobePick(metadata, "persona", "t"), { outfitId: "pj" });
metadata = setChatWardrobePick(metadata, "persona", "t", "form", "esper");
assert.deepEqual((metadata.wardrobe as Record<string, unknown>)["persona:t"], { outfitId: "pj", formId: "esper" });
assert.equal((metadata.wardrobe as Record<string, unknown>)["character:t"], undefined);
metadata = setChatWardrobePick(metadata, "persona", "t", "form", null);
metadata = setChatWardrobePick(metadata, "persona", "t", "outfit", null);
metadata = setChatWardrobePick(metadata, "persona", "u", "outfit", null);
assert.deepEqual(metadata, { other: 1 });
assert.equal(readChatWardrobePick(null, "character", "t"), null);

// Outfit macros read only the worn outfit, separately from the projected appearance.
const macroContext: MacroContext = {
  user: "User",
  char: card.name,
  characters: [card.name],
  variables: {},
  characterFields: { outfit: activeWardrobeOutfitText(pj) },
  personaFields: { outfit: activeWardrobeOutfitText(coat) },
};
assert.equal(resolveMacros("{{outfit}}", macroContext), "Outfit (Pyjamas): Green cat-print pyjamas.");
assert.equal(resolveMacros("{{personaOutfit}}", macroContext), "Outfit (Coat): A long grey coat.");
assert.equal(resolveMacros("{{outfit}}", { ...macroContext, characterFields: undefined }), "");
assert.equal(resolveMacros("{{personaOutfit}}", { ...macroContext, personaFields: undefined }), "");
assert.equal(resolveMacros("{{outfit}}", { ...macroContext, characterFields: {} }), "");
assert.equal(resolveMacros("{{personaOutfit}}", { ...macroContext, personaFields: {} }), "");
// Per-character blocks resolve each character's own outfit, not the outer context's (CodeRabbit, #10062).
assert.equal(
  resolveCharacterScopedMacros("{{char}}: {{outfit}}", { name: "A", outfit: "Outfit (Coat): A long grey coat." }),
  "A: Outfit (Coat): A long grey coat.",
);
assert.equal(
  resolveCharacterScopedMacros("{{char}}: {{outfit}}", { name: "B", outfit: "Outfit (Pyjamas): Green pyjamas." }),
  "B: Outfit (Pyjamas): Green pyjamas.",
);
assert.equal(resolveCharacterScopedMacros("{{char}}: {{outfit}}", { name: "C" }), "C: ");
assert.equal(resolveMacros("{{#if outfit}}dressed{{else}}none{{/if}}", macroContext), "dressed");
assert.equal(resolveMacros("{{#if personaOutfit}}dressed{{else}}none{{/if}}", macroContext), "dressed");
const deferredOutfit = resolveMacros("{{outfit}}", macroContext, { deferCharacterMacros: "all" });
assert.equal(
  resolveDeferredCharacterMacros(deferredOutfit, { name: "Other", outfit: activeWardrobeOutfitText(coat) }),
  "Outfit (Coat): A long grey coat.",
);
assert.equal(
  resolveMacros("{{persona}}", {
    ...macroContext,
    personaFields: { appearance: ext(coat).appearance as string, outfit: activeWardrobeOutfitText(coat) },
  }),
  ext(coat).appearance,
  "the joined persona does not duplicate its outfit",
);

// Persona saves/imports keep valid items even when a sibling item is malformed.
const good = { id: "a", name: "Coat", mode: "outfit" as const, prose: "A long grey coat." };
const mixedWardrobe = { items: [good, { id: "b", mode: "hat" }] };
assert.deepEqual(characterExtensionsSchema.parse({ wardrobe: mixedWardrobe }).wardrobe, { items: [good] });
assert.equal(characterExtensionsSchema.parse({}).wardrobe, undefined);
assert.equal(personaUpdateInputSchema.parse({}).wardrobe, undefined);
for (const value of [mixedWardrobe, JSON.stringify(mixedWardrobe)]) {
  assert.deepEqual(personaCreateInputSchema.parse({ name: "Player", wardrobe: value }).wardrobe, { items: [good] });
  assert.deepEqual(personaUpdateInputSchema.parse({ wardrobe: value }).wardrobe, { items: [good] });
  assert.deepEqual(
    personaCreateInputSchema.parse(canonicalizeLegacyPersonaInput({ name: "Player", wardrobe: value })).wardrobe,
    { items: [good] },
  );
}

// Both shared persona readers preserve the wardrobe after a flat persona becomes a card.
const flatPersona = { ...personaFromCard(characterDataSchema.parse({ name: "Player" })), wardrobe: { items: [good] } };
const personaCard = cardFromPersona(flatPersona);
assert.deepEqual(personaFromCard(personaCard).wardrobe, flatPersona.wardrobe);
assert.deepEqual(readPersonaFields({ id: "player", data: personaCard }).wardrobe, flatPersona.wardrobe);
assert.deepEqual(readPersonaFields({ id: "player", data: JSON.stringify(personaCard) }).wardrobe, flatPersona.wardrobe);

// Per-character markers build their {{outfit}} from the card as read for the chat (CodeRabbit, #10062).
const { characterMacroProfileFromData } =
  await import("../../../packages/server/src/services/prompt/marker-expander.js");
assert.equal(characterMacroProfileFromData(pj).outfit, "Outfit (Pyjamas): Green cat-print pyjamas.");
assert.equal(characterMacroProfileFromData(card).outfit, "", "nothing worn: {{outfit}} stays empty");

console.log("character wardrobe regression passed");
