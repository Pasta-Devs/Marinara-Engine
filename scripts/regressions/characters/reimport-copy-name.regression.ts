import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { closeDB, getDB } from "../../../packages/server/src/db/connection.js";
import { importSTCharacter } from "../../../packages/server/src/services/import/st-character.importer.js";
import { nameImportedCopy, numberedCopyName } from "../../../packages/server/src/services/import/import-copy-name.js";
import { createCharactersStorage } from "../../../packages/server/src/services/storage/characters.storage.js";

// Panel 4 #48: re-importing a card you have and choosing "Add as a new character" made an identical twin. The new
// one is now named "Name (2)", then "(3)", like new chats are numbered.

assert.equal(numberedCopyName("Kes Marrow", ["Kes Marrow"]), "Kes Marrow (2)");
assert.equal(numberedCopyName("Kes Marrow", ["Kes Marrow", "kes marrow (2)"]), "Kes Marrow (3)", "case-blind");
assert.equal(numberedCopyName("Kes Marrow (2)", ["Kes Marrow", "Kes Marrow (2)"]), "Kes Marrow (3)");
assert.equal(numberedCopyName("  ", []), "Character (2)");

const db = await getDB();
try {
  const card = { spec: "chara_card_v2", data: { name: "Kes Marrow", description: "A ferryman.", creator: "p2" } };
  const first = await importSTCharacter(structuredClone(card), db);
  const second = await importSTCharacter(structuredClone(card), db);
  assert.ok(first.success && second.success && "characterId" in second && second.characterId);
  const before = await createCharactersStorage(db).getById(second.characterId!);
  assert.equal(await nameImportedCopy(db, second.characterId!), "Kes Marrow (2)");
  const after = await createCharactersStorage(db).getById(second.characterId!);
  assert.equal(JSON.parse(after!.data).name, "Kes Marrow (2)");
  assert.equal(after!.updatedAt, before!.updatedAt, "the import time is kept");
  assert.equal(
    (await createCharactersStorage(db).listVersions(second.characterId!)).length,
    (await createCharactersStorage(db).listVersions(first.characterId!)).length,
    "numbering the name adds no version",
  );

  const routes = readFileSync(new URL("../../../packages/server/src/routes/import.routes.ts", import.meta.url), "utf8");
  assert.match(routes, /copyTargets\.has\(fileIndex\)/u, "the batch import numbers the files added as new copies");
  assert.match(routes, /addAsNumberedCopy/u, "the Card Browser import can ask for a numbered copy");
  const modal = readFileSync(
    new URL("../../../packages/client/src/components/modals/ImportCharacterModal.tsx", import.meta.url),
    "utf8",
  );
  assert.match(modal, /form\.append\("copyTargets"/u, "the Import window sends the cards added as new");
  console.log("reimport copy name: OK");
} finally {
  await closeDB();
}
