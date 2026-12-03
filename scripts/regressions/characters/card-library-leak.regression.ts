// A card filed in the persona library must never show up where the character library is listed
// (#10015, D3b). Lists, pages, name scans and groups filter by `library`; by-id reads don't, so a chat
// that references a card keeps resolving it whichever library the card is filed in.
//
// The persona card is planted with a raw insert, because nothing writes `library: "persona"` yet; the
// format-12 migration does. It shares its name with a character, so a leaking duplicate scan would
// pair them.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROFESSOR_MARI_ID, characterDataSchema } from "../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-library-leak-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [{ buildApp }, { getDB }, { characters, characterGroups }, { createCharactersStorage }] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/db/schema/index.js"),
    import("../../../packages/server/src/services/storage/characters.storage.js"),
  ]);
  app = await buildApp();
  await app.ready();
  const db = await getDB();
  const storage = createCharactersStorage(db);

  async function get(url: string) {
    const response = await app!.inject({ method: "GET", url });
    assert.equal(response.statusCode, 200, `GET ${url}: ${response.body}`);
    return response.json();
  }

  const sharedName = "Library Twin";
  const card = (name: string) =>
    JSON.stringify(characterDataSchema.parse({ name, description: "A wanderer with a lantern." }));
  const character = await storage.create(characterDataSchema.parse({ name: sharedName }));
  assert.ok(character);
  assert.equal(character.library, "character", "create files new cards in the character library");
  const twin = await storage.duplicateCharacter(character.id);
  assert.equal(twin?.library, "character", "a copy stays in its source's library");

  const timestamp = new Date().toISOString();
  const personaCardId = "library-leak-persona-card";
  await db.insert(characters).values({
    id: personaCardId,
    data: card(sharedName),
    comment: "",
    avatarPath: null,
    spriteFolderPath: null,
    library: "persona",
    createdAt: timestamp,
    updatedAt: timestamp,
  });
  const characterGroup = await storage.createGroup("Character party", "", [character.id]);
  assert.equal(characterGroup?.library, "character");
  const personaGroupId = "library-leak-persona-group";
  await db.insert(characterGroups).values({
    id: personaGroupId,
    name: "Persona party",
    description: "",
    characterIds: JSON.stringify([personaCardId]),
    library: "persona",
    createdAt: timestamp,
    updatedAt: timestamp,
  });

  const ids = (rows: Array<{ id: string }>) => rows.map((row) => row.id);
  const characterIds = [character.id, twin!.id].sort();

  // Storage lists default to the character library and can be asked for the persona one.
  // `list()` includes the seeded Professor Mari card; `listPage` hides built-ins unless asked.
  assert.deepEqual(ids(await storage.list()).sort(), [...characterIds, PROFESSOR_MARI_ID].sort());
  assert.deepEqual(ids(await storage.list({ library: "persona" })), [personaCardId]);
  for (const sort of [undefined, "name-asc", "favorites"]) {
    const page = await storage.listPage({ limit: 50, offset: 0, sort });
    assert.deepEqual(ids(page.items).sort(), characterIds, `listPage sort=${sort ?? "default"}`);
  }
  assert.deepEqual(ids((await storage.listPage({ limit: 50, offset: 0, search: "lantern" })).items), []);
  assert.deepEqual(ids((await storage.listPage({ limit: 50, offset: 0, library: "persona" })).items), [personaCardId]);
  assert.deepEqual(ids(await storage.listGroups()), [characterGroup!.id]);
  assert.deepEqual(ids(await storage.listGroups({ library: "persona" })), [personaGroupId]);

  // REST lists go through the same storage defaults.
  assert.deepEqual(ids((await get("/api/characters?limit=50")).items).sort(), characterIds);
  assert.deepEqual(ids((await get("/api/characters?limit=50&search=lantern")).items), []);
  const duplicates = await get("/api/characters/duplicates");
  assert.equal(duplicates.scanned, 2, "the duplicate finder scans the character library only");
  assert.ok(
    !JSON.stringify(duplicates.groups).includes(personaCardId),
    "a persona card is never offered as a duplicate",
  );
  assert.deepEqual(ids(await get("/api/characters/groups/list")), [characterGroup!.id]);

  // D4a: the same list routes read the persona library when asked, and refuse an unknown library.
  assert.deepEqual(ids((await get("/api/characters?limit=50&library=persona")).items), [personaCardId]);
  assert.deepEqual(ids((await get("/api/characters?limit=50&library=character")).items).sort(), characterIds);
  assert.deepEqual(ids((await get("/api/characters/catalog?limit=50")).items).sort(), characterIds);
  assert.deepEqual(ids((await get("/api/characters/catalog?limit=50&library=persona")).items), [personaCardId]);
  assert.deepEqual(
    ids((await get("/api/characters/catalog?limit=50&library=persona&search=lantern")).items),
    [personaCardId],
    "the persona catalog searches persona cards",
  );
  assert.deepEqual(
    ids((await get("/api/characters/catalog?limit=50&library=persona&folder=" + personaGroupId)).items),
    [personaCardId],
    "persona folders filter the persona catalog",
  );
  assert.deepEqual(
    ids((await get("/api/characters/catalog?limit=50&folder=" + personaGroupId)).items),
    [],
    "a persona folder holds nothing in the character catalog",
  );
  assert.deepEqual(ids(await get("/api/characters/groups/list?library=persona")), [personaGroupId]);
  for (const url of [
    "/api/characters?library=everyone",
    "/api/characters/catalog?library=",
    "/api/characters/catalog/tags?library=Persona",
    "/api/characters/groups/list?library=all",
  ]) {
    const response = await app!.inject({ method: "GET", url });
    assert.equal(response.statusCode, 400, `${url} is refused`);
  }

  // By-id reads never filter: a reference keeps resolving whichever library the card is in.
  assert.equal((await storage.getById(personaCardId))?.library, "persona");
  assert.deepEqual(ids(await storage.getByIds([personaCardId, character.id])), [personaCardId, character.id]);
  assert.deepEqual(ids(await storage.listSummariesByIds([personaCardId])), [personaCardId]);
  assert.equal((await storage.getGroupById(personaGroupId))?.library, "persona");

  // Mari rebuilds the whole row for an update and replaces it; the library must ride along, or the
  // store's column default would quietly refile the card as a character.
  const { MariDbService } = await import("../../../packages/server/src/services/mari-db/mari-db.service.js");
  const mari = new MariDbService(db);
  const patched = await mari.executeCli({
    argv: ["characters", "update", personaCardId, "--json", JSON.stringify({ description: "Patched." }), "--apply"],
  });
  assert.equal(patched.ok, true, `characters update succeeds: ${patched.error ?? ""}`);
  const afterPatch = await storage.getById(personaCardId);
  assert.equal(JSON.parse(afterPatch!.data).description, "Patched.");
  assert.equal(afterPatch!.library, "persona", "a Mari update keeps the card in its library");

  console.info("Card library leak regression passed.");
} finally {
  try {
    await app?.close();
  } finally {
    for (const [key, previous] of previousEnv) {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
    rmSync(dataDir, { recursive: true, force: true });
  }
}
