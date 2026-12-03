import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closeDB, getDB } from "../../../packages/server/src/db/connection.js";
import { importSTCharacter } from "../../../packages/server/src/services/import/st-character.importer.js";
import { embeddedBookInStep } from "../../../packages/server/src/services/lorebook/character-book-sync.js";
import { createCharactersStorage } from "../../../packages/server/src/services/storage/characters.storage.js";

// Panel 4 #49: the embedded-lorebook row offered "Update card from library" and "Overwrite library copy from card"
// at all times while the help said edits sync on their own. The row now shows one state line, and "Update card from
// library" only when the card's copy differs from the Lorebooks copy; the rest is in the row's ⋯ menu.

const db = await getDB();
try {
  const imported = await importSTCharacter(
    {
      spec: "chara_card_v2",
      data: {
        name: "Wren",
        description: "A cartographer.",
        character_book: {
          name: "Wren lore",
          entries: [{ keys: ["harbor"], content: "The watch changes at midnight." }],
        },
      },
    },
    db,
    { importEmbeddedLorebook: true },
  );
  assert.ok(imported.success && "characterId" in imported && imported.characterId);
  const id = imported.characterId!;
  const fresh = await embeddedBookInStep(db, id);
  assert.ok(fresh?.lorebookId, "the import made a linked Lorebooks copy");
  assert.equal(fresh.inStep, true, "a fresh import is in step");

  const characters = createCharactersStorage(db);
  const row = await characters.getById(id);
  const data = JSON.parse(row!.data) as { character_book: { entries: Array<{ content: string }> } };
  data.character_book.entries[0]!.content = "Edited on the card only.";
  await characters.update(id, { character_book: data.character_book } as never, undefined, {
    skipVersionSnapshot: true,
  });
  assert.equal((await embeddedBookInStep(db, id))?.inStep, false, "a card-only edit shows the copies differ");

  const section = readFileSync(
    new URL("../../../packages/client/src/components/lorebooks/LorebookAssignmentSection.tsx", import.meta.url),
    "utf8",
  );
  assert.match(section, /embeddedInStep \? null : \(/u, "Update card from library only when the copies differ");
  assert.match(section, /<KitMoreButton/u, "the embedded row's other actions are in a ⋯ menu");
  assert.doesNotMatch(section, /mari-row-control--badge bg-emerald-500\/15/u, "no button-like Embedded chip");
  console.log("embedded lorebook in step: OK");
} finally {
  await closeDB();
}
