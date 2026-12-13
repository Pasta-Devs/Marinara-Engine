// A card's role in a chat, not its library, decides what belongs to it (#10015, one door). A card can be a cast member
// in one chat and the player in another (it keeps its place when moved), so: deleting a card through either route
// clears both roles' traces (lorebook links of both kinds, Noodle accounts of both kinds); scene clips follow it in
// either role, through either route; the chats its Card Field Alternatives can use count both roles; and a card read
// for a chat it plays in as the Game's set-up player gets that chat's alternatives.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-role-union-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [{ buildApp }, { getDB }, schema, { eq }, { createNoodleStorage }, { createCharactersStorage }] =
    await Promise.all([
      import("../../../packages/server/src/app.js"),
      import("../../../packages/server/src/db/connection.js"),
      import("../../../packages/server/src/db/schema/index.js"),
      import("../../../packages/server/src/db/file-query.js"),
      import("../../../packages/server/src/services/storage/noodle.storage.js"),
      import("../../../packages/server/src/services/storage/characters.storage.js"),
    ]);
  app = await buildApp();
  await app.ready();
  const db = await getDB();

  const send = (method: string, url: string, payload?: unknown) =>
    app!.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
  const ok = async (method: string, url: string, payload?: unknown) => {
    const res = await send(method, url, payload);
    assert.ok(res.statusCode >= 200 && res.statusCode < 300, `${method} ${url} → ${res.statusCode} ${res.body}`);
    return res.statusCode === 204 ? null : res.json();
  };
  const newPersona = async (name: string) => (await ok("POST", "/api/characters/personas", { name })).id as string;
  const newCharacter = async (name: string) =>
    (await ok("POST", "/api/characters", { data: { name, description: `${name}.` } })).id as string;
  const lorebook = async (id: string) =>
    (await db.select().from(schema.lorebooks).where(eq(schema.lorebooks.id, id)))[0];
  const plantSceneVideo = async (id: string, chatId: string, shows: string[] | null = null) => {
    await db.insert(schema.gameSceneVideos).values({
      id,
      chatId,
      filePath: `scene-videos/${chatId}/${id}.mp4`,
      prompt: id,
      provider: "",
      model: "",
      durationSeconds: 5,
      aspectRatio: "16:9",
      characterIds: shows ? JSON.stringify(shows) : null,
      createdAt: "2026-01-01T00:00:00.000Z",
    });
  };
  const sceneClipIds = async (url: string) =>
    ((await ok("GET", url)).clips as Array<{ id: string }>)
      .map((clip) => clip.id)
      .filter((id) => id.startsWith("scene:"));

  // ── Delete: one cleanup through either route ──
  {
    const pia = await newPersona("Pia");
    const bo = await newCharacter("Bo");
    const shared = await ok("POST", "/api/lorebooks", { name: "Shared", personaIds: [pia], characterIds: [bo] });
    const onlyPia = await ok("POST", "/api/lorebooks", { name: "Pia's", personaIds: [pia] });
    const noodle = createNoodleStorage(db);
    for (const kind of ["persona", "character"]) {
      await db.insert(schema.noodleAccounts).values({
        id: `noodle-${kind}-pia`,
        kind,
        entityId: pia,
        handle: `pia_${kind}`,
        displayName: "Pia",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      });
    }

    await ok("DELETE", `/api/characters/personas/${pia}`);
    // Deleted goes to Recently deleted (QC panel 7 p2-01); the traces go when it is removed for good.
    await ok("DELETE", `/api/library-trash/persona/${pia}`);
    const links = await db
      .select()
      .from(schema.lorebookPersonaLinks)
      .where(eq(schema.lorebookPersonaLinks.personaId, pia));
    assert.equal(links.length, 0, "the persona's lorebook links go");
    assert.equal((await lorebook(shared.id))?.personaId, null, "a shared book loses the persona as owner");
    assert.equal((await lorebook(shared.id))?.characterId, bo, "and keeps its character");
    const orphan = await lorebook(onlyPia.id);
    assert.equal(orphan?.personaId, null);
    assert.equal(orphan?.enabled, "false", "a book left with no owner is switched off, as for a deleted character");
    assert.equal(await noodle.getAccountByEntity("persona", pia), null, "the persona's Noodle account goes");
    assert.equal(await noodle.getAccountByEntity("character", pia), null, "and one made while it was a character");

    // A legacy owner (the owner column, no link row) keeps the book when another linked card goes.
    const legacy = await newCharacter("Legacy");
    const linked = await newCharacter("Linked");
    const lena = await newPersona("Lena");
    const oldBook = await ok("POST", "/api/lorebooks", { name: "Old", personaIds: [lena], characterIds: [linked] });
    await db.update(schema.lorebooks).set({ characterId: legacy }).where(eq(schema.lorebooks.id, oldBook.id));
    await ok("DELETE", `/api/characters/personas/${lena}`);
    await ok("DELETE", `/api/library-trash/persona/${lena}`);
    assert.equal((await lorebook(oldBook.id))?.characterId, legacy, "the legacy owner stays");

    // A deleted Game Master leaves no top-level GM id; the set-up's own GM is kept.
    const gm = await newPersona("Gm");
    const gameChat = (await ok("POST", "/api/chats", { name: "Game", mode: "roleplay" })).id as string;
    await db
      .update(schema.chats)
      .set({ metadata: JSON.stringify({ gameGmCharacterId: gm, gameSetupConfig: { gmCharacterId: legacy } }) })
      .where(eq(schema.chats.id, gameChat));
    await ok("DELETE", `/api/characters/${gm}`);
    await ok("DELETE", `/api/library-trash/persona/${gm}`);
    const [gameRow] = await db.select().from(schema.chats).where(eq(schema.chats.id, gameChat));
    const gameMeta = JSON.parse(gameRow!.metadata);
    assert.equal(Object.hasOwn(gameMeta, "gameGmCharacterId"), false, "the deleted GM's id is dropped");
    assert.equal(gameMeta.gameSetupConfig.gmCharacterId, legacy, "another set-up GM stays");

    // The card route deletes a persona card too, and says "not found" for an unknown id.
    const quinn = await newPersona("Quinn");
    await ok("DELETE", `/api/characters/${quinn}`);
    assert.equal((await send("GET", `/api/characters/${quinn}`)).statusCode, 404);
    assert.equal((await send("DELETE", `/api/characters/no-such-card`)).statusCode, 404, "an unknown id is a 404");
    // The persona route keeps its guard: a character card is not a persona.
    assert.equal((await send("DELETE", `/api/characters/personas/${bo}`)).statusCode, 404);
    assert.equal((await send("GET", `/api/characters/${bo}`)).statusCode, 200, "and the character stays");
  }

  // ── Scene clips follow a card in either role, through either route ──
  {
    const cast = await newPersona("Cast persona");
    const player = await newCharacter("Player character");
    const castChat = (await ok("POST", "/api/chats", { name: "Cast", mode: "roleplay", characterIds: [cast] })).id;
    const playerChat = (await ok("POST", "/api/chats", { name: "Player", mode: "roleplay" })).id;
    await db.update(schema.chats).set({ personaCharacterId: player }).where(eq(schema.chats.id, playerChat));
    await plantSceneVideo("cast-clip", castChat);
    await plantSceneVideo("player-clip", playerChat);

    assert.deepEqual(await sceneClipIds(`/api/characters/personas/${cast}/gallery/clips`), ["scene:cast-clip"]);
    assert.deepEqual(await sceneClipIds(`/api/characters/${cast}/gallery/clips`), ["scene:cast-clip"]);
    assert.deepEqual(await sceneClipIds(`/api/characters/${player}/gallery/clips`), ["scene:player-clip"]);

    // A clip tagged with only someone else isn't the cast member's to delete, though it plays in that chat.
    await plantSceneVideo("other-clip", castChat, ["someone-else"]);
    assert.equal(
      (await send("DELETE", `/api/characters/personas/${cast}/gallery/clips/scene:other-clip`)).statusCode,
      404,
    );
    const otherRows = await db.select().from(schema.gameSceneVideos).where(eq(schema.gameSceneVideos.id, "other-clip"));
    assert.equal(otherRows.length, 1, "the refused delete leaves the clip");
    assert.deepEqual(
      await sceneClipIds(`/api/characters/personas/${cast}/gallery/clips`),
      ["scene:cast-clip"],
      "and the cast member's list doesn't show it either",
    );
    await db.delete(schema.gameSceneVideos).where(eq(schema.gameSceneVideos.id, "other-clip"));
    // Someone else's clip can't be deleted through a card that doesn't play in its chat.
    const foreign = await send("DELETE", `/api/characters/${player}/gallery/clips/scene:cast-clip`);
    assert.equal(foreign.statusCode, 404);
    await ok("DELETE", `/api/characters/personas/${cast}/gallery/clips/scene:cast-clip`);
    await ok("DELETE", `/api/characters/${player}/gallery/clips/scene:player-clip`);
    assert.equal((await db.select().from(schema.gameSceneVideos)).length, 0);
  }

  // ── Card Field Alternatives: both roles' chats; the Game's set-up player is projected ──
  {
    const pia = await newPersona("Alt Pia");
    const castChat = (await ok("POST", "/api/chats", { name: "B cast", mode: "roleplay", characterIds: [pia] })).id;
    const playerChat = (await ok("POST", "/api/chats", { name: "A player", mode: "roleplay", personaId: pia })).id;
    const game = (await ok("POST", "/api/chats", { name: "C game", mode: "game" })).id;
    await db
      .update(schema.chats)
      .set({ metadata: JSON.stringify({ gameSetupConfig: { personaId: pia } }) })
      .where(eq(schema.chats.id, game));

    const listed = (await ok("GET", `/api/characters/personas/${pia}/card-field-chats`)) as Array<{ id: string }>;
    assert.deepEqual(
      listed.map((chat) => chat.id),
      [playerChat, castChat, game],
      "the persona's chats as player, as cast member and as the Game's set-up player",
    );
    assert.deepEqual(
      await ok("GET", `/api/characters/${pia}/card-field-chats`),
      listed,
      "the same through the card route",
    );

    await ok("PATCH", `/api/characters/${pia}`, {
      data: {
        extensions: {
          cardFieldAlternatives: [{ id: "alt-1", field: "description", value: "In the game.", chatIds: [game] }],
        },
      },
    });
    const read = await createCharactersStorage(db).getById(pia, game);
    assert.equal(JSON.parse(read!.data).description, "In the game.", "the set-up player gets the Game's alternative");
  }

  console.log("card role union regression passed");
} finally {
  await app?.close();
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
