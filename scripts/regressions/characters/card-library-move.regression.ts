// Moving a card between the character and persona libraries (#10015, D4a). `POST /api/characters/:id/move`
// refiles the card under the same id and takes the folders kept per library along (avatar models,
// uploaded gallery videos). A start after a move that stopped between the folder rename and the library
// write puts the folders back under the card's library.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROFESSOR_MARI_ID, characterDataSchema } from "../../../packages/shared/src/index.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-library-move-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [{ buildApp }, { getDB }, { createCharactersStorage }, { reconcileCardLibraryFolders }] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/services/storage/characters.storage.js"),
    import("../../../packages/server/src/services/storage/card-library-folders.js"),
  ]);
  app = await buildApp();
  await app.ready();
  const db = await getDB();
  const storage = createCharactersStorage(db);

  const avatarDir = (library: string, id: string) => join(dataDir, "avatar-models", library, id);
  const videoDir = (library: string, id: string) => join(dataDir, "gallery", `${library}-videos`, id);
  const plant = (dir: string, file = "marker.txt") => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, file), dir);
  };
  const move = (id: string, library: unknown) =>
    app!.inject({ method: "POST", url: `/api/characters/${id}/move`, payload: { library } });
  const listIds = async (library: string) =>
    (
      (await (await app!.inject({ method: "GET", url: `/api/characters?limit=50&library=${library}` })).json())
        .items as Array<{ id: string }>
    ).map((row) => row.id);

  const card = await storage.create(characterDataSchema.parse({ name: "Wanderer", description: "Carries a lantern." }));
  assert.ok(card);
  const group = await storage.createGroup("Travellers", "", [card.id]);
  plant(avatarDir("character", card.id));
  plant(videoDir("character", card.id));

  // 1. A move refiles the card, keeps its id and data, takes its folders and leaves its old folder.
  {
    const response = await move(card.id, "persona");
    assert.equal(response.statusCode, 200, response.body);
    const moved = response.json();
    assert.equal(moved.id, card.id);
    assert.equal(moved.library, "persona");
    assert.equal(JSON.parse(moved.data).description, "Carries a lantern.", "the card is unchanged");
    assert.ok(existsSync(join(avatarDir("persona", card.id), "marker.txt")), "the avatar folder moved");
    assert.ok(existsSync(join(videoDir("persona", card.id), "marker.txt")), "the video folder moved");
    assert.equal(existsSync(avatarDir("character", card.id)), false);
    assert.equal(existsSync(videoDir("character", card.id)), false);
    assert.deepEqual(await listIds("persona"), [card.id], "the persona library lists it");
    assert.equal((await listIds("character")).includes(card.id), false, "the character library no longer does");
    const folder = await storage.getGroupById(group!.id);
    assert.deepEqual(JSON.parse(folder!.characterIds), [], "it left the character folder");
    const byId = await app!.inject({ method: "GET", url: `/api/characters/${card.id}` });
    assert.equal(byId.statusCode, 200, "a reference by id still resolves it");
  }

  // 2. Moving to the library it is already in changes nothing.
  {
    const response = await move(card.id, "persona");
    assert.equal(response.statusCode, 200);
    assert.ok(existsSync(join(videoDir("persona", card.id), "marker.txt")));
  }

  // 3. A folder already waiting on the other side refuses the move and moves nothing.
  {
    plant(videoDir("character", card.id), "stray.txt");
    const response = await move(card.id, "character");
    assert.equal(response.statusCode, 409, response.body);
    assert.equal((await storage.getById(card.id))?.library, "persona", "the card stays where it was");
    assert.ok(existsSync(join(avatarDir("persona", card.id), "marker.txt")), "its avatar folder too");
    rmSync(videoDir("character", card.id), { recursive: true, force: true });
  }

  // 4. Refusals.
  assert.equal((await move(card.id, "everyone")).statusCode, 400);
  assert.equal((await move(card.id, undefined)).statusCode, 400);
  assert.equal((await move(PROFESSOR_MARI_ID, "persona")).statusCode, 400, "Professor Mari stays a character");
  assert.equal((await move("no-such-card", "persona")).statusCode, 404);

  // 5. A move back brings everything home.
  {
    const response = await move(card.id, "character");
    assert.equal(response.statusCode, 200, response.body);
    assert.ok(existsSync(join(avatarDir("character", card.id), "marker.txt")));
    assert.ok(existsSync(join(videoDir("character", card.id), "marker.txt")));
  }

  // 6. Start-up repair: folders left under the other library (a stop mid-move) go back under the card's.
  {
    rmSync(avatarDir("character", card.id), { recursive: true, force: true });
    rmSync(videoDir("character", card.id), { recursive: true, force: true });
    plant(avatarDir("persona", card.id));
    plant(videoDir("persona", card.id));
    const orphanId = "card-library-move-orphan";
    plant(avatarDir("persona", orphanId));
    const other = await storage.create(characterDataSchema.parse({ name: "Twice" }));
    plant(videoDir("character", other!.id), "kept.txt");
    plant(videoDir("persona", other!.id), "both.txt");

    assert.equal(await reconcileCardLibraryFolders(db), 2, "the card's two folders moved back");
    assert.ok(existsSync(join(avatarDir("character", card.id), "marker.txt")));
    assert.ok(existsSync(join(videoDir("character", card.id), "marker.txt")));
    assert.equal(existsSync(avatarDir("persona", card.id)), false);
    assert.ok(existsSync(avatarDir("persona", orphanId)), "a folder with no card is left alone");
    assert.equal(
      readFileSync(join(videoDir("character", other!.id), "kept.txt"), "utf8"),
      videoDir("character", other!.id),
      "a folder on both sides is left alone",
    );
    assert.ok(existsSync(join(videoDir("persona", other!.id), "both.txt")));
    assert.equal(await reconcileCardLibraryFolders(db), 0, "a second start has nothing to do");
  }

  console.info("Card library move regression passed.");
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
