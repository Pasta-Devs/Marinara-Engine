import assert from "node:assert/strict";
import { closeDB, getDB } from "../../../packages/server/src/db/connection.js";
import { importSTLorebook } from "../../../packages/server/src/services/import/st-lorebook.importer.js";
import { createLorebooksStorage } from "../../../packages/server/src/services/storage/lorebooks.storage.js";

// The online browser sends a lorebook's source tags with the import; they land on the new lorebook.
const db = await getDB();
const lorebooks = createLorebooksStorage(db);
try {
  const tagged = await importSTLorebook(
    {
      name: "Tagged atlas",
      tags: ["Fantasy", " Worldbuilding ", "Fantasy", "", 7],
      entries: [{ keys: ["atlas"], content: "An atlas." }],
    },
    db,
  );
  assert.deepEqual((await lorebooks.getById(tagged.lorebookId))!.tags, ["Fantasy", "Worldbuilding"]);

  // A file without tags imports with none, as before.
  const plain = await importSTLorebook({ name: "Plain atlas", entries: [{ keys: ["plain"], content: "Plain." }] }, db);
  assert.deepEqual((await lorebooks.getById(plain.lorebookId))!.tags, []);

  // User panel p5-11: a card's own lorebook is a Character lorebook, and the category it was exported with comes
  // back on re-import, instead of the keyword guess's "World".
  const { toCharacterBook } = await import("../../../packages/server/src/services/lorebook/character-book-sync.js");
  const { createCharactersStorage } =
    await import("../../../packages/server/src/services/storage/characters.storage.js");
  const { characterDataSchema } = await import("../../../packages/shared/src/index.js");
  const owner = (await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Juno" })))!;
  const exported = toCharacterBook({ name: "Juno lore", category: "character" }, []);
  assert.equal((exported.extensions as Record<string, unknown>).marinaraCategory, "character");
  const reimported = await importSTLorebook(
    { ...exported, entries: [{ keys: ["kingdom"], content: "The kingdom's history." }] },
    db,
    { characterId: owner.id },
  );
  assert.equal(reimported.category, "character");
  const npcExport = await importSTLorebook(
    { name: "Crew", extensions: { marinaraCategory: "npc" }, entries: [{ keys: ["a"], content: "A." }] },
    db,
    { characterId: owner.id },
  );
  assert.equal(npcExport.category, "npc", "an exported category wins");
  const cardBook = await importSTLorebook({ name: "Card", entries: [{ keys: ["b"], content: "The realm." }] }, db, {
    characterId: owner.id,
  });
  assert.equal(cardBook.category, "character", "a card's own book defaults to Character");
  const worldFile = await importSTLorebook({ name: "Atlas", entries: [{ keys: ["c"], content: "The realm." }] }, db);
  assert.equal(worldFile.category, "world", "a standalone World Info file keeps the keyword guess");
} finally {
  await closeDB();
}
