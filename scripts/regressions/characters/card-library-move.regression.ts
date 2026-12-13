// Moving a card between the character and persona libraries (#10015). `POST /api/characters/:id/move`
// refiles the card under the same id and takes the folders kept per library along (avatar models,
// uploaded gallery videos). A start after a move that stopped between the folder rename and the library
// write puts the folders back under the card's library.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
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

  const [
    { buildApp },
    { getDB },
    { createCharactersStorage },
    { withCardLock, cardLockWaiting },
    { reconcileCardLibraryFolders },
    { characters },
    { eq },
  ] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/services/storage/characters.storage.js"),
    import("../../../packages/server/src/services/storage/card-library-folders.js"),
    import("../../../packages/server/src/platform/card-folder-moves.js"),
    import("../../../packages/server/src/db/schema/index.js"),
    import("../../../packages/server/src/db/file-query.js"),
  ]);
  app = await buildApp();
  await app.ready();
  const db = await getDB();
  const storage = createCharactersStorage(db);
  // Delete goes to Recently deleted (QC panel 7 p2-01); its folders and files go when it is removed for good.
  const purgeCard = async (id: string) => {
    for (const kind of ["character", "persona"]) {
      if ((await app!.inject({ method: "DELETE", url: `/api/library-trash/${kind}/${id}` })).statusCode === 200) return;
    }
    assert.fail(`${id} is not in Recently deleted`);
  };

  const avatarDir = (library: string, id: string) => join(dataDir, "avatar-models", library, id);
  const videoDir = (library: string, id: string) => join(dataDir, "gallery", `${library}-videos`, id);
  const plant = (dir: string, file = "marker.txt") => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, file), dir);
  };
  const move = (id: string, library: unknown) =>
    app!.inject({ method: "POST", url: `/api/characters/${id}/move`, payload: { library } });
  const setLibrary = (id: string, library: string) =>
    db.update(characters).set({ library }).where(eq(characters.id, id));
  /**
   * Hold the card lock as a Move does between its folder rename and its library write, start `read`, and
   * write the library only once the read has either queued behind the lock (it missed and retries) or
   * answered (it doesn't retry). Returns the read's answer.
   */
  async function readDuringMove<T>(id: string, rename: () => void, library: string, read: () => Promise<T>) {
    let answer!: Promise<T>;
    await withCardLock(id, async () => {
      rename();
      answer = read();
      let settled = false;
      void answer.then(
        () => (settled = true),
        () => (settled = true),
      );
      const deadline = Date.now() + 10_000;
      while (!settled && cardLockWaiting(id) === 0 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      assert.ok(settled || cardLockWaiting(id) > 0, "the read reached the card lock or answered");
      await setLibrary(id, library);
    });
    return answer;
  }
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

  // 7. An avatar folder already waiting on the other side is a conflict too (409), and nothing moves.
  {
    plant(avatarDir("persona", card.id), "stray.txt");
    const response = await move(card.id, "persona");
    assert.equal(response.statusCode, 409, response.body);
    assert.equal((await storage.getById(card.id))?.library, "character");
    assert.ok(existsSync(join(videoDir("character", card.id), "marker.txt")), "the video folder stayed");
    rmSync(avatarDir("persona", card.id), { recursive: true, force: true });
  }

  // 8. A folder write waits for the card lock and then checks the card's library: a write that arrives
  //    while a move holds the lock lands nowhere once the card has left that library (no stray folder under
  //    the old library). The test holds the lock itself and flips the library, as the move does.
  {
    const racer = await storage.create(characterDataSchema.parse({ name: "Racer" }));
    const racerId = racer!.id;
    let write: Promise<{ statusCode: number; body: string }> | null = null;
    await withCardLock(racerId, async () => {
      write = app!.inject({
        method: "PUT",
        url: `/api/avatar-models/character/${racerId}`,
        payload: { enabled: true },
      });
      // Long enough for an unlocked write to check the owner and write its folder.
      await new Promise((resolve) => setTimeout(resolve, 400));
      await db.update(characters).set({ library: "persona" }).where(eq(characters.id, racerId));
    });
    const response = await write!;
    assert.equal(response.statusCode, 404, response.body);
    assert.equal(existsSync(avatarDir("character", racerId)), false, "nothing was written under the old library");
  }

  // 9. A chat keeps its persona after the persona moves to the character library; without the chat the
  //    persona lookups stay persona-only.
  {
    const persona = await app!.inject({
      method: "POST",
      url: "/api/characters/personas",
      payload: { name: "Traveller" },
    });
    assert.ok(persona.statusCode < 300, persona.body);
    const personaId = persona.json().id as string;
    const chatResponse = await app!.inject({
      method: "POST",
      url: "/api/chats",
      payload: { name: "Road trip", mode: "roleplay", personaId },
    });
    assert.ok(chatResponse.statusCode < 300, chatResponse.body);
    const chatId = chatResponse.json().id as string;
    assert.equal((await move(personaId, "character")).statusCode, 200);
    assert.equal((await storage.getPersona(personaId, chatId))?.id, personaId, "the chat still finds its persona");
    assert.equal(await storage.getPersona(personaId), null, "the persona library no longer lists it");
    const otherChat = await app!.inject({
      method: "POST",
      url: "/api/chats",
      payload: { name: "Other", mode: "roleplay" },
    });
    assert.equal(
      await storage.getPersona(personaId, otherChat.json().id as string),
      null,
      "a chat that doesn't use it as persona doesn't get it",
    );
  }

  // 10. After a move, an avatar delete through the old library's path leaves the avatar alone (404), and
  //     deleting the card removes its avatar folder from whichever library it is filed in.
  {
    const mover = await storage.create(characterDataSchema.parse({ name: "Mover" }));
    plant(avatarDir("character", mover!.id));
    assert.equal((await move(mover!.id, "persona")).statusCode, 200);
    const staleDelete = await app!.inject({ method: "DELETE", url: `/api/avatar-models/character/${mover!.id}` });
    assert.equal(staleDelete.statusCode, 404, staleDelete.body);
    const staleKind = await app!.inject({
      method: "DELETE",
      url: `/api/avatar-models/character/${mover!.id}/kinds/vrm`,
    });
    assert.equal(staleKind.statusCode, 404, staleKind.body);
    assert.ok(existsSync(join(avatarDir("persona", mover!.id), "marker.txt")), "the moved avatar is untouched");
    const removed = await app!.inject({ method: "DELETE", url: `/api/characters/${mover!.id}` });
    assert.equal(removed.statusCode, 204, removed.body);
    await purgeCard(mover!.id);
    assert.equal(existsSync(avatarDir("persona", mover!.id)), false, "the card delete found the moved folder");
  }

  // 11. A read that lands between a Move's folder rename and its library write waits for the move instead
  //     of answering "no avatar" for a card that has one. The test holds the lock and renames, as the move does.
  {
    const reader = await storage.create(characterDataSchema.parse({ name: "Reader" }));
    const readerId = reader!.id;
    const put = await app!.inject({
      method: "PUT",
      url: `/api/avatar-models/character/${readerId}`,
      payload: { enabled: true },
    });
    assert.equal(put.statusCode, 200, put.body);
    const response = await readDuringMove(
      readerId,
      () => {
        mkdirSync(join(dataDir, "avatar-models", "persona"), { recursive: true });
        renameSync(avatarDir("character", readerId), avatarDir("persona", readerId));
      },
      "persona",
      () => app!.inject({ method: "GET", url: `/api/avatar-models/character/${readerId}` }),
    );
    assert.equal(response.statusCode, 404, `the moved card is not answered as avatar-less: ${response.body}`);
    const moved = await app!.inject({ method: "GET", url: `/api/avatar-models/persona/${readerId}` });
    assert.equal(moved.json()?.enabled, true, "its avatar is read from the new library");
  }

  // 12. The same for uploaded videos, through both route families: a clip list or a video file read in the
  //     Move gap waits for the move and reads the new folder instead of coming back empty or 404.
  {
    const filmed = await storage.create(characterDataSchema.parse({ name: "Filmed" }));
    const filmedId = filmed!.id;
    const timestamp = new Date().toISOString();
    const plantVideo = (library: string) => {
      const dir = videoDir(library, filmedId);
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "clip-1.mp4"),
        Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypmp42"), Buffer.alloc(32)]),
      );
      writeFileSync(
        join(dir, "manifest.json"),
        JSON.stringify({
          version: 1,
          videos: [
            {
              id: "clip-1",
              filename: "clip-1.mp4",
              label: "Clip",
              prompt: "",
              provider: "upload",
              model: "",
              aspectRatio: "video",
              durationSeconds: null,
              createdAt: timestamp,
              updatedAt: timestamp,
            },
          ],
        }),
      );
    };
    const moveVideoDir = (from: string, to: string) => () => {
      mkdirSync(join(dataDir, "gallery", `${to}-videos`), { recursive: true });
      renameSync(videoDir(from, filmedId), videoDir(to, filmedId));
    };
    const uploadedIds = (body: string) =>
      (JSON.parse(body).clips as Array<{ id: string }>)
        .filter((clip) => clip.id.startsWith("uploaded:"))
        .map((clip) => clip.id);
    plantVideo("character");

    // Character routes, a move to the persona library.
    const characterList = await readDuringMove(filmedId, moveVideoDir("character", "persona"), "persona", () =>
      app!.inject({ method: "GET", url: `/api/characters/${filmedId}/gallery/clips` }),
    );
    assert.equal(characterList.statusCode, 200, characterList.body);
    assert.deepEqual(uploadedIds(characterList.body), ["uploaded:clip-1"], "the clip list still has the upload");
    const characterFile = await readDuringMove(filmedId, moveVideoDir("persona", "character"), "character", () =>
      app!.inject({ method: "GET", url: `/api/characters/${filmedId}/gallery/videos/file/clip-1.mp4` }),
    );
    assert.equal(characterFile.statusCode, 200, `the video still plays: ${characterFile.body}`);

    // Persona routes, a move to the character library (the card is a persona while the request starts).
    await setLibrary(filmedId, "persona");
    renameSync(videoDir("character", filmedId), videoDir("persona", filmedId));
    const personaList = await readDuringMove(filmedId, moveVideoDir("persona", "character"), "character", () =>
      app!.inject({ method: "GET", url: `/api/characters/personas/${filmedId}/gallery/clips` }),
    );
    assert.equal(personaList.statusCode, 200, personaList.body);
    assert.deepEqual(uploadedIds(personaList.body), ["uploaded:clip-1"]);
    await setLibrary(filmedId, "persona");
    renameSync(videoDir("character", filmedId), videoDir("persona", filmedId));
    const personaFile = await readDuringMove(filmedId, moveVideoDir("persona", "character"), "character", () =>
      app!.inject({ method: "GET", url: `/api/characters/personas/${filmedId}/gallery/videos/file/clip-1.mp4` }),
    );
    assert.equal(personaFile.statusCode, 200, personaFile.body);
  }

  // 13. Gallery pictures follow the card, not the route (pre-D4c). Pictures stay where they were saved, new
  //     ones go to the folder of the card's library now, "Undo clean up" finds an original kept before the
  //     move, and a delete leaves no gallery or video folder in either library.
  {
    const painter = await storage.create(characterDataSchema.parse({ name: "Painter" }));
    assert.ok(painter);
    const id = painter.id;
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
      "base64",
    );
    const boundary = "----card-library-move-regression";
    const upload = (url: string) =>
      app!.inject({
        method: "POST",
        url,
        headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
        payload: Buffer.concat([
          Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="pic.png"\r\nContent-Type: image/png\r\n\r\n`,
          ),
          png,
          Buffer.from(`\r\n--${boundary}--\r\n`),
        ]),
      });
    const galleryDir = (library: string) => join(dataDir, "gallery", library, id);
    const keptRecord = (library: string, imageId: string) =>
      join(galleryDir(library), ".clean-up-originals", `${imageId}.json`);

    const first = await upload(`/api/characters/${id}/gallery/upload`);
    assert.equal(first.statusCode, 200, first.body);
    const picture = first.json() as { id: string; filePath: string };
    assert.ok(picture.filePath.startsWith(`characters/${id}/`), picture.filePath);
    const cleaned = await upload(`/api/characters/${id}/gallery/${picture.id}/replace`);
    assert.equal(cleaned.statusCode, 200, cleaned.body);
    assert.ok(existsSync(keptRecord("characters", picture.id)), "the clean up kept the first picture");

    plant(videoDir("character", id), "clip.mp4");
    assert.equal((await move(id, "persona")).statusCode, 200);
    assert.ok(existsSync(join(videoDir("persona", id), "clip.mp4")), "the video folder moved with the card");
    plant(videoDir("character", id), "stray.mp4");

    const later = await upload(`/api/characters/${id}/gallery/upload`);
    assert.equal(later.statusCode, 200, later.body);
    assert.ok(
      (later.json() as { filePath: string }).filePath.startsWith(`personas/${id}/`),
      "a new picture goes to the folder of the card's library, whichever route it came through",
    );
    const listed = await app!.inject({ method: "GET", url: `/api/characters/personas/${id}/gallery` });
    assert.equal(listed.statusCode, 200, listed.body);
    const row = (listed.json() as Array<{ id: string; hasCleanUpOriginal: boolean }>).find(
      (image) => image.id === picture.id,
    );
    assert.equal(row?.hasCleanUpOriginal, true, "the gallery still offers Undo clean up after the move");

    const again = await upload(`/api/characters/personas/${id}/gallery/${picture.id}/replace`);
    assert.equal(again.statusCode, 200, again.body);
    assert.equal(existsSync(keptRecord("personas", picture.id)), false, "a second clean up keeps no second original");

    const undone = await app!.inject({
      method: "POST",
      url: `/api/characters/personas/${id}/gallery/${picture.id}/restore-original`,
    });
    assert.equal(undone.statusCode, 200, undone.body);
    assert.ok((undone.json() as { filePath: string }).filePath.startsWith(`personas/${id}/`));
    assert.equal(existsSync(keptRecord("characters", picture.id)), false, "the undo used up the kept original");

    const removed = await app!.inject({ method: "DELETE", url: `/api/characters/personas/${id}` });
    assert.equal(removed.statusCode, 204, removed.body);
    await purgeCard(id);
    for (const library of ["characters", "personas"]) {
      assert.equal(existsSync(galleryDir(library)), false, `no ${library} gallery folder is left`);
    }
    for (const library of ["character", "persona"]) {
      assert.equal(existsSync(videoDir(library, id)), false, `no ${library} video folder is left`);
    }
  }

  // 14. A Game read of the chat's player passes the chat id (pre-D4c), so a persona moved to Characters is still
  //     the player there: the party's Descriptions (read for temperaments) keep it.
  {
    const { partyLibraryDescriptions } =
      await import("../../../packages/server/src/services/game/marinara-card-classic.service.js");
    const created = await app!.inject({
      method: "POST",
      url: "/api/characters/personas",
      payload: { name: "Wanderer", description: "Walks at night." },
    });
    assert.ok(created.statusCode < 300, created.body);
    const personaId = created.json().id as string;
    const chatResponse = await app!.inject({
      method: "POST",
      url: "/api/chats",
      payload: { name: "Night walk", mode: "game", personaId },
    });
    assert.ok(chatResponse.statusCode < 300, chatResponse.body);
    const chat = chatResponse.json() as { id: string; characterIds: unknown; personaId: string | null };
    assert.equal((await move(personaId, "character")).statusCode, 200);
    const descriptions = await partyLibraryDescriptions(db, chat);
    assert.equal(descriptions.get("wanderer"), "Walks at night.", "the moved persona is still the chat's player");
  }

  // 15. A card delete keeps a gallery folder (in either library) that holds a picture another card still uses,
  //     even one the deleted card has no row for any more.
  {
    const { createCharacterGalleryStorage } =
      await import("../../../packages/server/src/services/storage/character-gallery.storage.js");
    const owner = await storage.create(characterDataSchema.parse({ name: "Owner" }));
    const keeper = await storage.create(characterDataSchema.parse({ name: "Keeper" }));
    assert.ok(owner && keeper);
    assert.equal((await move(owner.id, "persona")).statusCode, 200);
    const ownerDir = join(dataDir, "gallery", "characters", owner.id);
    plant(ownerDir, "kept.png");
    await createCharacterGalleryStorage(db).create({
      characterId: keeper.id,
      filePath: `characters/${owner.id}/kept.png`,
    });
    const removed = await app!.inject({ method: "DELETE", url: `/api/characters/personas/${owner.id}` });
    assert.equal(removed.statusCode, 204, removed.body);
    await purgeCard(owner.id);
    assert.ok(existsSync(join(ownerDir, "kept.png")), "the picture another card uses stays");

    // The same when the other card's row was saved with Windows separators.
    const oldOwner = await storage.create(characterDataSchema.parse({ name: "Old owner" }));
    assert.ok(oldOwner);
    const oldOwnerDir = join(dataDir, "gallery", "characters", oldOwner.id);
    plant(oldOwnerDir, "old.png");
    await createCharacterGalleryStorage(db).create({
      characterId: keeper.id,
      filePath: `characters\\${oldOwner.id}\\old.png`,
    });
    const removedOld = await app!.inject({ method: "DELETE", url: `/api/characters/${oldOwner.id}` });
    assert.equal(removedOld.statusCode, 204, removedOld.body);
    await purgeCard(oldOwner.id);
    assert.ok(existsSync(join(oldOwnerDir, "old.png")), "a picture referenced by a backslash path stays");
  }

  // 16. A persona picture's address saved before the card moved to Characters still loads.
  {
    const created = await app!.inject({
      method: "POST",
      url: "/api/characters/personas",
      payload: { name: "Sketcher" },
    });
    assert.ok(created.statusCode < 300, created.body);
    const sketcherId = created.json().id as string;
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
      "base64",
    );
    const boundary = "----card-library-move-sketch";
    const uploaded = await app!.inject({
      method: "POST",
      url: `/api/characters/personas/${sketcherId}/gallery/upload`,
      headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="sketch.png"\r\nContent-Type: image/png\r\n\r\n`,
        ),
        png,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]),
    });
    assert.equal(uploaded.statusCode, 200, uploaded.body);
    const savedUrl = (uploaded.json() as { url: string }).url;
    assert.ok(savedUrl.startsWith(`/api/characters/personas/${sketcherId}/gallery/file/`), savedUrl);
    assert.equal((await move(sketcherId, "character")).statusCode, 200);
    const served = await app!.inject({ method: "GET", url: savedUrl });
    assert.equal(served.statusCode, 200, `the saved persona picture address still loads: ${served.body}`);
    const otherOwner = await app!.inject({
      method: "GET",
      url: savedUrl.replace(sketcherId, card.id),
    });
    assert.equal(otherOwner.statusCode, 404, "another card's id doesn't reach the picture");
  }

  // 17. A cast card moved to Personas stays one of its chats' cards on the server. `listIncluding` adds the
  //     named ids from the other library; Game party removal finds the member; a conversation memory reaches it;
  //     the illustrator still knows its other names.
  {
    const [{ createChatsStorage }, { handleConversationSideEffectCommand }, { resolveIllustratorCharacterReferences }] =
      await Promise.all([
        import("../../../packages/server/src/services/storage/chats.storage.js"),
        import("../../../packages/server/src/services/generation/conversation-side-effect-command-runtime.js"),
        import("../../../packages/server/src/services/image/illustrator-references.js"),
      ]);
    const chatsStorage = createChatsStorage(db);
    const ranger = await storage.create(
      characterDataSchema.parse({ name: "Ranger Moss", extensions: { nameAliases: ["Lantern Keeper"] } }),
    );
    const bard = await storage.create(characterDataSchema.parse({ name: "Bard Fen" }));
    // Another library card with the same name, not in the chat: the cast card must win the memory.
    const rangerTwin = await storage.create(characterDataSchema.parse({ name: "Ranger Moss" }));
    assert.ok(ranger && bard && rangerTwin);
    assert.equal((await move(ranger.id, "persona")).statusCode, 200);

    const included = await storage.listIncluding([ranger.id, "no-such-card"]);
    assert.ok(
      included.some((row) => row.id === ranger.id),
      "listIncluding adds a named card from the other library",
    );
    assert.ok(
      included.some((row) => row.id === bard.id),
      "and keeps the library's own cards",
    );
    assert.equal(included.filter((row) => row.id === bard.id).length, 1, "a listed card is not added twice");

    const created = await app!.inject({
      method: "POST",
      url: "/api/chats",
      payload: { name: "Moss party", mode: "conversation", characterIds: [ranger.id, bard.id] },
    });
    assert.ok(created.statusCode < 300, created.body);
    const chatId = created.json().id as string;

    const handled = await handleConversationSideEffectCommand({
      command: { type: "memory", target: "Ranger Moss", summary: "shared the last apple" },
      characterId: bard.id,
      chatId,
      chars: storage,
      chats: chatsStorage,
    });
    assert.equal(handled, true);
    const rangerData = JSON.parse((await storage.getById(ranger.id))!.data as string) as {
      extensions?: { characterMemories?: Array<{ summary: string }> };
    };
    assert.deepEqual(
      rangerData.extensions?.characterMemories?.map((memory) => memory.summary),
      ["shared the last apple"],
      "the memory reaches a cast card moved to Personas",
    );
    const twinData = JSON.parse((await storage.getById(rangerTwin.id))!.data as string) as {
      extensions?: { characterMemories?: unknown[] };
    };
    assert.equal(twinData.extensions?.characterMemories, undefined, "not the same-name card outside the chat");

    const references = await resolveIllustratorCharacterReferences({
      charactersStore: storage,
      chatCharacters: [{ id: ranger.id, name: "Ranger Moss" }],
      requestedNames: ["Lantern Keeper"],
      promptText: "",
      includeReferenceImages: false,
    });
    assert.ok(
      references.characterIds.includes(ranger.id),
      "the illustrator matches a moved cast card by its other names",
    );

    await chatsStorage.update(chatId, { mode: "game" } as never);
    await chatsStorage.patchMetadata(chatId, () => ({
      gameSetupConfig: { partyCharacterIds: [ranger.id] },
      gamePartyCharacterIds: [ranger.id],
    }));
    const removed = await app!.inject({
      method: "POST",
      url: "/api/game/party/remove",
      payload: { chatId, characterName: "Ranger Moss" },
    });
    assert.equal(removed.statusCode, 200, `a party member moved to Personas can be removed: ${removed.body}`);
    assert.equal(removed.json().characterName, "Ranger Moss");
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
