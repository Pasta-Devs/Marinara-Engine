import assert from "node:assert/strict";
import {
  characterDataSchema,
  supportedCapabilityApi,
  WARDROBE_ITEM_DESCRIPTION_MAX,
} from "../../../packages/shared/src/index.js";

// #10466 (Capability API 1.853): packages add wardrobe items and change one, through Mari's item ops; items gain a
// summary (the one-line description the tracker sees). Untouched items stay exactly as stored; there is no delete.
const dataDir = process.env.DATA_DIR;
assert.ok(dataDir, "the regression runner provides a throwaway DATA_DIR");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createCapabilityWardrobeHost } =
  await import("../../../packages/server/src/services/capability-packages/capability-wardrobe.service.js");

assert.ok(supportedCapabilityApi.minor >= 853, "the Engine supports 1.853");

const db = await getDB();
try {
  const items = [
    { id: "suit", name: "Suit", mode: "outfit", prose: "A charcoal suit.", default: true, packageNote: 7 },
    { id: "wolf", name: "Wolf", mode: "transformation", prose: "A grey wolf.", description: "a grey wolf" },
  ];
  const characters = createCharactersStorage(db);
  const card = characterDataSchema.parse({ name: "Villager", extensions: { wardrobe: { items } } });
  const character = (await characters.create(card))!;
  const persona = (await characters.createPersona({ data: card }))!;
  // A field packages can't see, stored raw the way a package write (updateCharacterExtensions) stores it.
  await characters.updateExtensions(character.id, { wardrobe: { items } });
  const reader = createCapabilityWardrobeHost(db, []);
  const writer = createCapabilityWardrobeHost(db, ["character-write"]);
  const raw = (id = character.id) =>
    characters.getById(id).then((row) => {
      const data = typeof row!.data === "string" ? JSON.parse(row!.data) : row!.data;
      const wardrobe = data.extensions.wardrobe;
      return (typeof wardrobe === "string" ? JSON.parse(wardrobe) : wardrobe).items as Record<string, unknown>[];
    });

  // list shows the summary, empty when none.
  assert.deepEqual(
    (await reader.list(character.id)).map((item) => [item.id, item.summary]),
    [
      ["suit", ""],
      ["wolf", "a grey wolf"],
    ],
  );

  // Writing needs character-write; bad input throws and saves nothing.
  await assert.rejects(reader.addItem!(character.id, { name: "Coat", kind: "outfit" }), /character-write/u);
  await assert.rejects(writer.addItem!("nobody", { name: "Coat", kind: "outfit" }), /owner nobody was not found/u);
  await assert.rejects(writer.addItem!(character.id, { kind: "outfit" } as never), /needs a name/u);
  await assert.rejects(writer.addItem!(character.id, { name: "Coat" } as never), /kind must be/u);
  await assert.rejects(writer.addItem!(character.id, { name: "Coat", kind: "hat" } as never), /kind must be/u);
  await assert.rejects(
    writer.addItem!(character.id, { name: "Coat", kind: "outfit", pictures: [] } as never),
    /unknown field\(s\) pictures/u,
  );
  await assert.rejects(
    writer.addItem!(character.id, { name: "Coat", kind: "outfit", tags: "red" } as never),
    /tags must be/u,
  );
  await assert.rejects(
    writer.addItem!(character.id, { name: "Fox", kind: "form", default: true }),
    /only an outfit can be the default/u,
  );
  assert.equal((await raw()).length, 2, "nothing was saved");

  // addItem: a new id from the name, every field, read back as list shows it.
  const swim = await writer.addItem!(character.id, {
    name: "Swimsuit",
    kind: "outfit",
    summary: "red one-piece",
    description: "A red one-piece swimsuit.",
    tags: ["Beach", "red"],
    triggerTags: ["Beach", "Pool"],
    default: true,
  });
  assert.deepEqual(
    { ...swim, id: undefined },
    {
      id: undefined,
      name: "Swimsuit",
      kind: "outfit",
      description: "A red one-piece swimsuit.",
      summary: "red one-piece",
      spriteFolder: null,
      pictures: [],
      tags: ["Beach", "red"],
      triggerTags: ["Beach"],
      default: true,
    },
    "keywords that aren't tags are dropped",
  );
  assert.ok(swim.id && swim.id !== "suit" && swim.id !== "wolf");
  let stored = await raw();
  assert.deepEqual(
    stored.map((item) => item.id),
    ["suit", "wolf", swim.id],
    "added at the end",
  );
  assert.equal(stored[0]!.default, undefined, "the new default takes over from the old one");
  assert.equal(stored[0]!.packageNote, 7, "untouched items keep their own fields");
  assert.equal(stored[2]!.mode, "outfit");
  assert.equal(stored[2]!.description, "red one-piece");
  assert.equal(stored[2]!.prose, "A red one-piece swimsuit.");

  const fox = await writer.addItem!(character.id, { name: "Fox", kind: "form", summary: "x".repeat(200) });
  assert.equal(fox.kind, "form");
  assert.equal(fox.summary, "x".repeat(WARDROBE_ITEM_DESCRIPTION_MAX), "a long summary is cut");

  // updateItem: by id only, fields left out stay, null clears, the id never changes.
  await assert.rejects(writer.updateItem!(character.id, "Suit", { name: "Tux" }), /item Suit was not found/u);
  await assert.rejects(writer.updateItem!(character.id, "suit", {}), /nothing to change/u);
  await assert.rejects(writer.updateItem!(character.id, "suit", { name: null } as never), /name must be given/u);
  const tux = await writer.updateItem!(character.id, "suit", { name: "Tux", summary: "black tie", tags: ["Gala"] });
  assert.deepEqual(
    [tux.id, tux.name, tux.summary, tux.description, tux.tags],
    ["suit", "Tux", "black tie", "A charcoal suit.", ["Gala"]],
  );
  const cleared = await writer.updateItem!(character.id, "suit", { summary: null, description: null, tags: null });
  assert.deepEqual([cleared.summary, cleared.description, cleared.tags], ["", "", []]);
  stored = await raw();
  assert.equal(stored[0]!.packageNote, 7, "an updated item keeps fields packages can't see");
  assert.equal(stored[0]!.description, undefined);

  // A picture field the schema doesn't know survives an update that doesn't touch pictures.
  const picture = {
    path: "/api/lorebooks/entry-images/0b1c2d3e-4f50-4617-8899-aabbccddeeff.png",
    caption: "front",
    packageNote: 3,
  };
  await characters.updateExtensions(character.id, {
    wardrobe: { items: (await raw()).map((item) => (item.id === "suit" ? { ...item, images: [picture] } : item)) },
  });
  await writer.updateItem!(character.id, "suit", { summary: "black tie again" });
  assert.deepEqual((await raw())[0]!.images, [picture], "stored pictures stay as written");

  const made = await writer.updateItem!(character.id, "suit", { default: true });
  assert.equal(made.default, true);
  assert.equal((await raw()).find((item) => item.id === swim.id)!.default, undefined, "one default at a time");
  await assert.rejects(writer.updateItem!(character.id, "wolf", { default: true }), /only an outfit/u);
  const outfit = await writer.updateItem!(character.id, "wolf", { kind: "outfit" });
  assert.equal(outfit.kind, "outfit", "the kind can change");

  // Personas too, and a wardrobe a package stored as JSON text.
  const hat = await writer.addItem!(persona.id, { name: "Hat", kind: "outfit" });
  assert.equal((await reader.list(persona.id)).at(-1)?.id, hat.id);
  await characters.updateExtensions(character.id, {
    wardrobe: JSON.stringify({ items: [{ id: "robe", name: "Robe", mode: "outfit", prose: "", packageNote: 1 }] }),
  });
  await writer.updateItem!(character.id, "robe", { description: "A white bathrobe." });
  const fromText = await characters.getById(character.id);
  const data = typeof fromText!.data === "string" ? JSON.parse(fromText!.data) : fromText!.data;
  assert.equal(typeof data.extensions.wardrobe, "object", "written back as an object");
  assert.deepEqual(data.extensions.wardrobe.items[0], {
    id: "robe",
    name: "Robe",
    mode: "outfit",
    prose: "A white bathrobe.",
    packageNote: 1,
  });
} finally {
  await closeDB();
}
