// One player card per chat (#10015, D5). A chat names its player in `personaCharacterId` (a card played from
// Characters) or `personaId` (a card from Personas); `chatPlayerCardId` reads them as one id, and the card's own
// library decides how the player reads. A card moved to the other library keeps its id in the chat and reads as its
// new library, with the chat's own field alternatives.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  cardEntityBelongsToChat,
  chatPlayerCardId,
  findChatPlayerCard,
  lorebookLinkedToCards,
  readChatWardrobePick,
  setChatWardrobePick,
} from "../../../packages/shared/src/index.js";
import { deriveActiveLorebookViews } from "../../../packages/client/src/lib/chat-lorebooks.js";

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

// Clients find the player in the list of the library it lives in now (#10015, D5, slice 5).
const charactersList = [{ id: "c" }, { id: "p" }];
const personasList = [{ id: "q" }];
assert.deepEqual(findChatPlayerCard({ personaId: "p" }, charactersList, personasList), {
  library: "character",
  card: { id: "p" },
});
assert.deepEqual(findChatPlayerCard({ personaCharacterId: "q" }, charactersList, personasList), {
  library: "persona",
  card: { id: "q" },
});
assert.equal(findChatPlayerCard({ personaId: "x" }, charactersList, personasList), null);
assert.equal(findChatPlayerCard({}, charactersList, personasList), null);
assert.equal(
  findChatPlayerCard({ personaCharacterId: "q" }, [{ id: "q", library: "persona" }], personasList)?.library,
  "persona",
  "a fetched row merged into the Characters list counts in its own library",
);
assert.equal(
  findChatPlayerCard({ personaCharacterId: "p" }, charactersList, [{ id: "p" }])?.library,
  "character",
  "a stale list holding it twice: the field breaks the tie",
);

// A card keeps its lorebooks in either role: links match by id, whichever list holds it (#10015, D5, slice 3).
assert.equal(lorebookLinkedToCards({ personaIds: ["p"] }, ["c", "p"]), true, "a moved persona's books, as cast");
assert.equal(lorebookLinkedToCards({ characterId: "c" }, [null, "c"]), true, "a moved character's book, as player");
assert.equal(lorebookLinkedToCards({ personaId: "p", characterIds: ["c"] }, ["x", null]), false);
assert.equal(lorebookLinkedToCards({ personaId: null, characterId: null }, [null, undefined]), false);

// Chat Settings says why a book is active by the same rule: the player's books read as "Persona" in either library.
const reasons = (chat: {
  id: string;
  characterIds: string[];
  personaId?: string | null;
  personaCharacterId?: string | null;
}) =>
  Object.fromEntries(
    deriveActiveLorebookViews({
      activeLorebookIds: [],
      excludedLorebookIds: [],
      chat: { personaId: null, ...chat } as never,
      lorebooks: [
        { id: "pia-book", enabled: true, personaIds: ["p"] },
        { id: "bo-book", enabled: true, characterIds: ["c"] },
      ] as never,
    }).map((view) => [view.id, view.activeReasons]),
  );
assert.deepEqual(reasons({ id: "a", characterIds: [], personaId: "p" }), { "pia-book": ["Persona"] });
assert.deepEqual(
  reasons({ id: "b", characterIds: [], personaCharacterId: "c" }),
  { "bo-book": ["Persona"] },
  "a played character's book",
);
assert.deepEqual(reasons({ id: "c", characterIds: ["p"] }), { "pia-book": ["Character"] }, "a persona in the cast");

// A card's wardrobe pick follows it to the other library; a write moves it to the card's current kind.
const worn = { wardrobe: { "persona:p": { outfitId: "coat" } } };
assert.deepEqual(readChatWardrobePick(worn, "character", "p"), { outfitId: "coat" }, "the pick from before the move");
assert.deepEqual(
  readChatWardrobePick(
    { wardrobe: { "persona:p": { outfitId: "coat" }, "character:p": { formId: "wolf" } } },
    "character",
    "p",
  ),
  { formId: "wolf" },
  "the card's own kind wins",
);
assert.deepEqual(setChatWardrobePick(worn, "character", "p", "form", "wolf"), {
  wardrobe: { "character:p": { outfitId: "coat", formId: "wolf" } },
});
assert.deepEqual(setChatWardrobePick(worn, "character", "p", "outfit", null), {}, "clearing doesn't bring it back");
assert.deepEqual(
  setChatWardrobePick(
    { wardrobe: { "persona:p": { outfitId: "coat" }, "character:p": { formId: "wolf" } } },
    "character",
    "p",
    "form",
    null,
  ),
  {},
  "a pick left under the old kind goes too",
);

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

  const [
    { buildApp },
    { getDB },
    { createCharactersStorage },
    { resolveChatUserIdentity },
    { createChatsStorage },
    { filterRelevantLorebooks, loadLorebookIncludes },
    { createCapabilityPersistenceHost },
  ] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/services/storage/characters.storage.js"),
    import("../../../packages/server/src/services/chat-user-identity.js"),
    import("../../../packages/server/src/services/storage/chats.storage.js"),
    import("../../../packages/server/src/services/lorebook/index.js"),
    import("../../../packages/server/src/services/capability-packages/capability-persistence.service.js"),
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
  const identity = (chat: { id?: string; personaId?: string | null; personaCharacterId?: string | null }) =>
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
  const cy = await post("/api/characters", { data: { name: "Cy", description: "Cy, played, then a persona" } });
  const cyChat = await post("/api/chats", { name: "As Cy", mode: "roleplay", playerCardId: cy.id });
  assert.deepEqual(fields(cyChat), [null, cy.id]);
  await move(cy.id, "persona");
  const cyGame = await send("PATCH", `/api/chats/${cyChat.id}`, { mode: "game" });
  assert.equal(cyGame.statusCode, 200, "a played character moved to Personas can turn its chat into a Game");
  assert.deepEqual(fields(cyGame.json()), [cy.id, null], "refiled where a Game reads its player");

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

  // Lorebooks: a book linked to Pia as a persona still belongs to her chat once she plays from Characters.
  const piaBook = await post("/api/lorebooks", { name: "Pia's book", personaIds: [persona.id] });
  const boBook = await post("/api/lorebooks", { name: "Bo's book", characterIds: [character.id] });
  const otherBook = await post("/api/lorebooks", { name: "Nobody's book" });
  const includes = async (chatId: string) => (await loadLorebookIncludes(await getDB(), chatId)).currentBookIds;
  assert.ok((await includes(personaChat.id)).includes(piaBook.id), "a moved persona keeps her books");
  assert.ok((await includes(playAsChat.id)).includes(boBook.id), "a played character keeps his books");
  assert.ok(!(await includes(personaChat.id)).includes(otherBook.id));
  // Generation hands a player from Characters over as cast (`characterIds`), the moved persona included.
  const scoped = (filters: object) =>
    filterRelevantLorebooks([piaBook, boBook, otherBook], filters).map((book: { id: string }) => book.id);
  assert.deepEqual(scoped({ chatId: personaChat.id, characterIds: [persona.id], personaId: null }), [piaBook.id]);
  assert.deepEqual(scoped({ chatId: playAsChat.id, characterIds: [], personaId: character.id }), [boBook.id]);
  assert.ok(!(await includes(personaChat.id)).includes(boBook.id));

  // The real path: the scan Pia's chat runs (the player as cast, by her new library) still fires her book's entry.
  const piaEntry = await post(`/api/lorebooks/${piaBook.id}/entries`, {
    name: "Pia lore",
    content: "Pia keeps a lantern.",
    keys: ["lantern"],
    constant: true,
  });
  const scan = await send("GET", `/api/lorebooks/scan/${personaChat.id}`, {});
  assert.equal(scan.statusCode, 200, scan.body);
  assert.ok(
    scan.json().entries.some((entry: { id: string }) => entry.id === piaEntry.id),
    "a moved persona's lore still fires in her chat",
  );

  // The Lorebooks panel's Active list: the player (and the cast) match a book by either link list.
  const activeList = async (query: string) => {
    const page = await send("GET", `/api/lorebooks?limit=50&offset=0&active=true&${query}`, {});
    assert.equal(page.statusCode, 200, page.body);
    return page.json().items.map((book: { id: string }) => book.id) as string[];
  };
  const boActive = await activeList(`personaId=${character.id}&chatId=${playAsChat.id}`);
  assert.ok(boActive.includes(boBook.id), "a played character's books are active in his chat");
  assert.ok(!boActive.includes(piaBook.id) && !boActive.includes(otherBook.id));
  const castActive = await activeList(`characterIds=${persona.id}&chatId=${personaChat.id}`);
  assert.ok(castActive.includes(piaBook.id), "a persona in the cast brings her persona-linked books");
  assert.ok(!castActive.includes(boBook.id) && !castActive.includes(otherBook.id));

  // Attribution: messages sent before and after a move are one group, and reassign moves them all.
  const chats = createChatsStorage(await getDB());
  for (const source of ["persona", "character", "character"]) {
    await chats.createMessage({
      chatId: personaChat.id,
      role: "user",
      characterId: null,
      content: `as ${source}`,
      extra: { personaSnapshot: { personaId: persona.id, source, name: "Pia" } },
    });
  }
  const summary = (await send("GET", `/api/chats/${personaChat.id}/messages/persona-attributions`, {})).json();
  assert.equal(summary.identities.length, 1, JSON.stringify(summary.identities));
  assert.equal(summary.identities[0].count, 3);
  const reassignedScoped = await send("POST", `/api/chats/${personaChat.id}/messages/reassign-persona`, {
    scope: "persona",
    sourcePersonaId: persona.id,
    sourcePersonaSource: "persona",
  });
  assert.equal(reassignedScoped.statusCode, 200, reassignedScoped.body);
  assert.equal(reassignedScoped.json().updatedCount, 3, "an old client's source doesn't split the card's messages");

  // Packages read the player from either library, by where the card lives now (Capability API 1.844).
  const persistence = createCapabilityPersistenceHost(await getDB());
  assert.deepEqual((await persistence.getChat(personaChat.id))?.player, { id: persona.id, library: "character" });
  assert.equal((await persistence.getChat(personaChat.id))?.personaId, persona.id, "the stored field stays");
  assert.deepEqual((await persistence.getChat(playAsChat.id))?.player, { id: character.id, library: "persona" });
  assert.equal((await persistence.getChat(playAsChat.id))?.personaId, null);
  assert.equal((await persistence.getChat(profiled.id))?.player?.library, "character");
  const listed = new Map((await persistence.listChats()).map((record) => [record.id, record.player]));
  assert.deepEqual(listed.get(playAsChat.id), { id: character.id, library: "persona" });
  const nobody = await post("/api/chats", { name: "Nobody", mode: "roleplay" });
  assert.equal((await persistence.getChat(nobody.id))?.player, null);
  await chats.update(nobody.id, { personaId: "missing" });
  assert.equal((await persistence.getChat(nobody.id))?.player, null, "a missing card is no player");

  console.log("chat player card regression passed");
} finally {
  try {
    await app?.close();
  } finally {
    for (const [key, value] of previousEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(dataDir, { recursive: true, force: true });
  }
}
