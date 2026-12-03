// One player card per chat (#10015, D5). A chat names its player in `personaCharacterId` (a card played from
// Characters) or `personaId` (a card from Personas); `chatPlayerCardId` reads them as one id, and the card's own
// library decides how the player reads. A card moved to the other library keeps its id in the chat and reads as its
// new library, with the chat's own field alternatives.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cardEntityBelongsToChat, chatPlayerCardId } from "../../../packages/shared/src/index.js";

// The id, either field.
assert.equal(chatPlayerCardId({ personaId: "p", personaCharacterId: null }), "p");
assert.equal(chatPlayerCardId({ personaId: "p", personaCharacterId: "c" }), "c", "a played character wins");
assert.equal(chatPlayerCardId({ personaId: "", personaCharacterId: "" }), null);
assert.equal(chatPlayerCardId(null), null);

// Membership: the player belongs to its chat whichever library reads it; another card doesn't.
assert.equal(cardEntityBelongsToChat({ personaId: "p" }, "character", "p"), true, "a persona moved to Characters");
assert.equal(
  cardEntityBelongsToChat({ personaCharacterId: "c" }, "persona", "c"),
  true,
  "a character moved to Personas",
);
assert.equal(cardEntityBelongsToChat({ personaId: "p", personaCharacterId: "c" }, "persona", "p"), false);
assert.equal(cardEntityBelongsToChat({ personaId: "p", personaCharacterId: "c" }, "character", "p"), false);

const dataDir = mkdtempSync(join(tmpdir(), "marinara-chat-player-card-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [{ buildApp }, { getDB }, { createCharactersStorage }, { resolveChatUserIdentity }] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/services/storage/characters.storage.js"),
    import("../../../packages/server/src/services/chat-user-identity.js"),
  ]);
  app = await buildApp();
  await app.ready();
  const storage = createCharactersStorage(await getDB());

  const post = async (url: string, payload: object) => {
    const response = await app!.inject({ method: "POST", url, payload });
    assert.ok(response.statusCode < 300, `${url}: ${response.statusCode} ${response.body}`);
    return response.json();
  };
  const persona = await post("/api/characters/personas", { name: "Pia", description: "Pia on her own" });
  const character = await post("/api/characters", {
    data: { name: "Bo", description: "Bo on his own", extensions: { rpgStats: { enabled: true } } },
  });
  const personaChat = await post("/api/chats", { name: "With Pia", mode: "roleplay", personaId: persona.id });
  const playAsChat = await post("/api/chats", {
    name: "As Bo",
    mode: "conversation",
    personaCharacterId: character.id,
  });
  const identity = (chat: { id: string; personaId?: string | null; personaCharacterId?: string | null }) =>
    resolveChatUserIdentity(storage, chat);

  // Each card reads as its library, by its one id.
  let pia = await identity(personaChat);
  assert.equal(pia?.source, "persona");
  assert.equal(pia?.id, persona.id);
  assert.equal(pia?.name, "Pia");
  let bo = await identity(playAsChat);
  assert.equal(bo?.source, "character");
  assert.equal(bo?.id, character.id);
  assert.ok(bo?.personaStats, "a played character keeps its RPG stats");

  // A missing card is no player: never the other field, never a global persona.
  assert.equal(await identity({ id: personaChat.id, personaId: "missing" }), null);
  assert.equal(
    await identity({ id: personaChat.id, personaId: persona.id, personaCharacterId: "missing" }),
    null,
    "a missing played character doesn't fall back to the chat's persona field",
  );

  // Moved, each card reads as its new library and keeps its id in the chat.
  const move = (id: string, library: string) => post(`/api/characters/${id}/move`, { library });
  await move(persona.id, "character");
  await move(character.id, "persona");
  pia = await identity(personaChat);
  assert.equal(pia?.source, "character", "a persona moved to Characters plays as a character");
  assert.equal(pia?.id, persona.id);
  assert.equal(pia?.name, "Pia");
  bo = await identity(playAsChat);
  assert.equal(bo?.source, "persona", "a played character moved to Personas plays as a persona");
  assert.equal(bo?.id, character.id);
  assert.equal(bo?.name, "Bo");

  // The chat's own field alternative follows the card into its new library.
  await app.inject({
    method: "PATCH",
    url: `/api/characters/${persona.id}`,
    payload: {
      data: {
        extensions: {
          cardFieldAlternatives: [
            { id: "alt-1", field: "description", value: "Pia in this chat", chatIds: [personaChat.id] },
          ],
        },
      },
    },
  });
  assert.equal((await identity(personaChat))?.description, "Pia in this chat");
  assert.equal((await identity({ personaId: persona.id }))?.description, "Pia on her own", "outside the chat");

  // One write: playerCardId names the card from either library and is filed by its library (#10015, D5, slice 2).
  const send = (method: string, url: string, payload: object) => app!.inject({ method, url, payload });
  const fields = (chat: { personaId: string | null; personaCharacterId: string | null }) => [
    chat.personaId,
    chat.personaCharacterId,
  ];
  const persona2 = await post("/api/characters/personas", { name: "Quinn" });
  const character2 = await post("/api/characters", { data: { name: "Rex" } });
  let chat = await post("/api/chats", { name: "Picked", mode: "roleplay", playerCardId: persona2.id });
  assert.deepEqual(fields(chat), [persona2.id, null], "a Personas card is filed as personaId");
  chat = (await send("PATCH", `/api/chats/${chat.id}`, { playerCardId: character2.id })).json();
  assert.deepEqual(fields(chat), [null, character2.id], "a Characters card is filed as personaCharacterId");
  chat = (await send("PATCH", `/api/chats/${chat.id}`, { playerCardId: null })).json();
  assert.deepEqual(fields(chat), [null, null], "null clears the player");
  assert.equal(
    (
      await send("POST", "/api/chats", {
        name: "Both",
        mode: "roleplay",
        playerCardId: persona2.id,
        personaId: persona2.id,
      })
    ).statusCode,
    400,
    "playerCardId with a legacy field is refused",
  );
  assert.equal(
    (await send("POST", "/api/chats", { name: "Missing", mode: "roleplay", playerCardId: "missing" })).statusCode,
    400,
  );
  chat = (await send("PATCH", `/api/chats/${chat.id}`, { personaId: persona2.id })).json();
  assert.deepEqual(fields(chat), [persona2.id, null], "the legacy field still works alone");

  // Game: only a card from Personas, checked on a new pick; a Game whose player moved since keeps playing.
  assert.equal(
    (await send("POST", "/api/chats", { name: "Game", mode: "game", playerCardId: character2.id })).statusCode,
    400,
  );
  assert.equal(
    (await send("POST", "/api/chats", { name: "Game", mode: "game", personaId: persona.id })).statusCode,
    400,
    "a persona moved to Characters can't be picked for a Game",
  );
  const game = await post("/api/chats", { name: "Game", mode: "game", playerCardId: persona2.id });
  assert.deepEqual(fields(game), [persona2.id, null]);
  await move(persona2.id, "character");
  const renamed = await send("PATCH", `/api/chats/${game.id}`, { name: "Game, renamed" });
  assert.equal(renamed.statusCode, 200, "a Game whose player moved keeps working");
  assert.equal(renamed.json().personaId, persona2.id);
  assert.equal((await send("PATCH", `/api/chats/${game.id}`, { personaId: persona2.id })).statusCode, 400);
  assert.equal(
    (await send("PATCH", `/api/chats/${personaChat.id}`, { mode: "game" })).statusCode,
    400,
    "a chat whose player is in Characters can't turn into a Game",
  );

  // A profile's persona moved to Characters still applies, filed as a played character; a Game skips it.
  const profile = await post("/api/chat-presets", {
    name: "With Quinn",
    mode: "roleplay",
    settings: { personaId: persona2.id },
  });
  const profiled = await post("/api/chats", { name: "Profiled", mode: "roleplay" });
  const applied = await post(`/api/chat-presets/${profile.id}/apply/${profiled.id}`, {});
  assert.deepEqual(fields(applied), [null, persona2.id]);
  const gameProfile = await post("/api/chat-presets", {
    name: "Game with Quinn",
    mode: "game",
    settings: { personaId: persona2.id },
  });
  const gameApplied = await post(`/api/chat-presets/${gameProfile.id}/apply/${game.id}`, {});
  assert.deepEqual(fields(gameApplied), [persona2.id, null], "the Game keeps its player, the profile's is skipped");

  // History reassign accepts the chat's player in either library.
  const reassigned = await send("POST", `/api/chats/${personaChat.id}/messages/reassign-persona`, { scope: "all" });
  assert.equal(reassigned.statusCode, 200, reassigned.body);

  console.log("chat player card regression passed");
} finally {
  await app?.close();
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
