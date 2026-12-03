import assert from "node:assert/strict";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import multipart from "../../../packages/server/node_modules/@fastify/multipart/index.js";
import { closeDB, getDB } from "../../../packages/server/src/db/connection.js";
import { importRoutes } from "../../../packages/server/src/routes/import.routes.js";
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

  // Through the routes: the batch import numbers the files the Import window sends as new copies, and the Card
  // Browser import numbers a card when asked to.
  const app = Fastify();
  app.decorate("db", db);
  await app.register(multipart);
  await app.register(importRoutes, { prefix: "/api/import" });
  const nameOf = async (characterId: string) =>
    JSON.parse((await createCharactersStorage(db).getById(characterId))!.data).name as string;
  const batch = async (fields: Record<string, string>) => {
    const boundary = "marinara-reimport-copy-name";
    const parts = Object.entries(fields).map(
      ([key, value]) => `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`,
    );
    const response = await app.inject({
      method: "POST",
      url: "/api/import/st-character/batch",
      headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: Buffer.concat([
        Buffer.from(parts.join("")),
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="files"; filename="kes.json"\r\n` +
            "Content-Type: application/json\r\n\r\n",
        ),
        Buffer.from(JSON.stringify(card)),
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]),
    });
    const result = response.json().results[0] as { characterId?: string };
    assert.ok(result.characterId, response.body);
    return nameOf(result.characterId);
  };
  assert.equal(await batch({ copyTargets: JSON.stringify([0]) }), "Kes Marrow (3)", "a file added as a new copy");
  assert.equal(await batch({}), "Kes Marrow", "a file not marked as a copy keeps its name");
  const browser = await app.inject({
    method: "POST",
    url: "/api/import/st-character",
    payload: { ...structuredClone(card), addAsNumberedCopy: true },
  });
  assert.equal(await nameOf(browser.json().characterId), "Kes Marrow (4)", "the Card Browser can ask for a copy");
  await app.close();
  console.log("reimport copy name: OK");
} finally {
  await closeDB();
}
