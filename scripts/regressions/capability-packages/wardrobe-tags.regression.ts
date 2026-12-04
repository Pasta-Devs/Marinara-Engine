import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  characterDataSchema,
  normalizeWardrobeTags,
  wardrobeItemSchema,
  WARDROBE_TAG_MAX,
  WARDROBE_TAGS_MAX,
} from "../../../packages/shared/src/index.js";

// #10142: wardrobe items carry sorting tags; packages read them and change one item's tags without touching the rest.
const dataDir = process.env.DATA_DIR;
assert.ok(dataDir, "the regression runner provides a throwaway DATA_DIR");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createCapabilityWardrobeHost } =
  await import("../../../packages/server/src/services/capability-packages/capability-wardrobe.service.js");

// Normalisation: trimmed, cut, deduplicated ignoring case (first spelling stays), capped, strings only.
assert.deepEqual(normalizeWardrobeTags([" Date ", "date", "", "  ", 5, null, "Formal"]), ["Date", "Formal"]);
assert.deepEqual(normalizeWardrobeTags(["x".repeat(WARDROBE_TAG_MAX + 10)]), ["x".repeat(WARDROBE_TAG_MAX)]);
assert.equal(normalizeWardrobeTags(Array.from({ length: 30 }, (_, i) => `t${i}`)).length, WARDROBE_TAGS_MAX);
assert.deepEqual(normalizeWardrobeTags("date"), [], "a non-array gives no tags");
assert.deepEqual(
  normalizeWardrobeTags(["a".repeat(WARDROBE_TAG_MAX - 1) + "😀"]),
  ["a".repeat(WARDROBE_TAG_MAX - 1)],
  "a cut never keeps half an emoji",
);
// Lenient on the card: bad tags drop alone, the item stays; no tags means no key.
const lenient = wardrobeItemSchema.parse({ id: "a", name: "A", mode: "outfit", tags: "date" });
assert.equal(lenient.tags, undefined);
assert.equal(wardrobeItemSchema.parse({ id: "a", name: "A", mode: "outfit", tags: [] }).tags, undefined);
assert.deepEqual(wardrobeItemSchema.parse({ id: "a", name: "A", mode: "outfit", tags: ["Date "] }).tags, ["Date"]);

const db = await getDB();
try {
  const items = [
    { id: "suit", name: "Suit", mode: "outfit", prose: "A charcoal suit.", tags: ["Formal", "date"] },
    { id: "gym", name: "Gym gear", mode: "outfit", prose: "Shorts.", imageTags: "shorts" },
    { id: "wolf", name: "Wolf", mode: "transformation", prose: "A grey wolf." },
  ];
  const characters = createCharactersStorage(db);
  const card = characterDataSchema.parse({ name: "Villager", extensions: { wardrobe: { items } } });
  const character = (await characters.create(card))!;
  const persona = (await characters.createPersona({ data: card }))!;
  const reader = createCapabilityWardrobeHost(db, []);
  const writer = createCapabilityWardrobeHost(db, ["character-write"]);

  const listed = await reader.list(character.id);
  assert.deepEqual(
    listed.map((item) => [item.id, item.tags]),
    [
      ["suit", ["Formal", "date"]],
      ["gym", []],
      ["wolf", []],
    ],
    "list returns each item's tags, empty when none",
  );

  await assert.rejects(reader.setTags!(character.id, "gym", ["sport"]), /character-write/u);
  await assert.rejects(writer.setTags!(character.id, "missing", ["x"]), /item missing was not found/u);
  await assert.rejects(writer.setTags!(randomUUID(), "gym", ["x"]), /owner .* was not found/u);
  await assert.rejects(writer.setTags!(character.id, "gym", "sport" as unknown as string[]), /array of strings/u);

  assert.deepEqual(await writer.setTags!(character.id, "gym", [" Sport ", "sport", "Workout"]), ["Sport", "Workout"]);
  const raw = () =>
    characters.getById(character.id).then((row) => {
      const data = typeof row!.data === "string" ? JSON.parse(row!.data) : row!.data;
      return data.extensions.wardrobe.items as Record<string, unknown>[];
    });
  let stored = await raw();
  assert.deepEqual(stored[1]!.tags, ["Sport", "Workout"]);
  assert.equal(stored[1]!.imageTags, "shorts", "the item's other fields stay");
  assert.equal(stored[1]!.prose, "Shorts.");
  assert.deepEqual(stored[0]!.tags, ["Formal", "date"], "other items keep their tags");
  assert.equal(stored.length, 3);

  // Two items tagged at once both keep their tags: the writes take turns on the card's queue.
  await Promise.all([
    writer.setTags!(character.id, "suit", ["Wedding"]),
    writer.setTags!(character.id, "wolf", ["Halloween"]),
  ]);
  stored = await raw();
  assert.deepEqual(
    stored.map((item) => item.tags),
    [["Wedding"], ["Sport", "Workout"], ["Halloween"]],
  );

  // [] clears the key.
  assert.deepEqual(await writer.setTags!(character.id, "wolf", []), []);
  stored = await raw();
  assert.equal(Object.hasOwn(stored[2]!, "tags"), false, "clearing removes the key");

  // 1.843 (#10176): keyword tags, a subset of the tags, outfits only.
  await assert.rejects(
    writer.setTags!(character.id, "suit", ["x"], { triggerTags: "x" as unknown as string[] }),
    /triggerTags must be an array of strings/u,
  );
  await writer.setTags!(character.id, "suit", ["Wedding", "Party"], { triggerTags: ["party", "gala"] });
  stored = await raw();
  assert.deepEqual(stored[0]!.triggerTags, ["Party"], "only real tags, in the tag's spelling");
  assert.deepEqual(
    (await reader.list(character.id)).map((item) => [item.id, item.triggerTags]),
    [
      ["suit", ["Party"]],
      ["gym", []],
      ["wolf", []],
    ],
  );
  await writer.setTags!(character.id, "suit", ["Wedding", "Party", "Night"]);
  assert.deepEqual((await raw())[0]!.triggerTags, ["Party"], "without options the keywords stay with their tag");
  await writer.setTags!(character.id, "suit", ["Wedding"]);
  assert.equal(Object.hasOwn((await raw())[0]!, "triggerTags"), false, "removing the tag removes its keyword");
  await writer.setTags!(character.id, "wolf", ["Night"], { triggerTags: ["Night"] });
  stored = await raw();
  assert.deepEqual(stored[2]!.tags, ["Night"]);
  assert.deepEqual(stored[2]!.triggerTags, ["Night"], "a form takes keywords too (1.845, #10255)");
  await writer.setTags!(character.id, "wolf", []);

  // A wardrobe a package stored raw (updateCharacterExtensions doesn't normalise) keeps its other items as stored.
  await characters.updateExtensions(character.id, {
    wardrobe: {
      items: [
        { id: "suit", name: "Suit", mode: "outfit", prose: "" },
        { id: "raw", name: "  Raw  ", mode: "outfit", prose: "", packageNote: { kept: true } },
        { name: "unreadable, no id" },
      ],
    },
  });
  await writer.setTags!(character.id, "suit", ["Gala"]);
  stored = await raw();
  assert.equal(stored[1]!.name, "  Raw  ", "another item's stored name is not rewritten");
  assert.deepEqual(stored[1]!.packageNote, { kept: true }, "another item's extra field stays");
  assert.equal(stored.length, 3, "an unreadable entry stays as stored");

  // Personas take the same write through their own queue and keep the rest of the card.
  assert.deepEqual(await writer.setTags!(persona.id, "suit", ["Gala"]), ["Gala"]);
  const personaItems = await reader.list(persona.id);
  assert.deepEqual(
    personaItems.map((item) => [item.id, item.tags]),
    [
      ["suit", ["Gala"]],
      ["gym", []],
      ["wolf", []],
    ],
  );
  const personaRow = await characters.getPersona(persona.id);
  assert.ok(personaRow, "it still reads as a persona after the write");
  assert.equal(personaRow.data.name, "Villager", "the rest of the persona card stays");

  // A raw persona wardrobe (updateCharacterExtensions takes persona ids too) keeps its other items as stored.
  await characters.updateExtensions(persona.id, {
    wardrobe: {
      items: [
        { id: "suit", name: "Suit", mode: "outfit", prose: "" },
        { id: "raw", name: "  Raw  ", mode: "outfit", prose: "", packageNote: { kept: true } },
        { name: "unreadable, no id" },
      ],
    },
  });
  await writer.setTags!(persona.id, "suit", ["Gala"]);
  const personaStored = (await characters.getById(persona.id))!;
  const personaRaw = (JSON.parse(personaStored.data as string).extensions.wardrobe.items ?? []) as Record<
    string,
    unknown
  >[];
  assert.deepEqual(personaRaw[0]!.tags, ["Gala"]);
  assert.equal(personaRaw[1]!.name, "  Raw  ", "a persona's other item keeps its stored name");
  assert.deepEqual(personaRaw[1]!.packageNote, { kept: true }, "and its extra field");
  assert.equal(personaRaw.length, 3, "and an unreadable entry stays");

  // A package write to the same persona at the same moment (updateCharacterExtensions, character queue) is kept.
  await Promise.all([
    writer.setTags!(persona.id, "suit", ["Ball"]),
    characters.updateExtensions(persona.id, { packageNote: "kept" }),
  ]);
  const raced = JSON.parse((await characters.getById(persona.id))!.data as string).extensions;
  assert.equal(raced.packageNote, "kept", "a concurrent extensions write to the persona survives setTags");
  assert.deepEqual(raced.wardrobe.items[0].tags, ["Ball"]);

  // A wardrobe stored as JSON text (list reads it) can be tagged too; it is written back as an object.
  await characters.updateExtensions(character.id, {
    wardrobe: JSON.stringify({ items: [{ id: "suit", name: "Suit", mode: "outfit", prose: "", packageNote: 1 }] }),
  });
  assert.deepEqual(await writer.setTags!(character.id, "suit", ["Gala"]), ["Gala"]);
  stored = await raw();
  assert.deepEqual(stored[0]!.tags, ["Gala"]);
  assert.equal(stored[0]!.packageNote, 1, "the decoded item keeps its own fields");
} finally {
  await closeDB();
}
