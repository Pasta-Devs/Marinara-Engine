// Chat Summary requests carry the chat's cast and the Context Sources the chat picks (#10946).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-summary-context-sources-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { characterDataSchema, createLorebookEntrySchema, createLorebookSchema } =
  await import("../../../packages/shared/dist/index.js");

const db = await getDB();
const chats = createChatsStorage(db);
const characters = createCharactersStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });

/** The user message of every summary request the fake provider saw. */
const requests: string[] = [];
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  requests.push(String(body.messages.at(-1)?.content ?? ""));
  response.setHeader("content-type", "application/json");
  response.end(
    JSON.stringify({
      choices: [
        { message: { role: "assistant", content: '{"summary":"Done.","title":"Done"}' }, finish_reason: "stop" },
      ],
    }),
  );
});

try {
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Summary fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    maxContext: 32768,
  });
  assert(connection);

  const ayla = await characters.create(
    characterDataSchema.parse({
      name: "Ayla",
      description: "AYLA-CARD-SECRET",
      extensions: { publicFace: "A courier with a limp." },
    }),
  );
  const bram = await characters.create(
    characterDataSchema.parse({
      name: "Bram",
      description: "BRAM-CARD-SECRET",
      extensions: { publicFace: "The night guard." },
    }),
  );
  const mari = await characters.createPersona({ persona: { name: "Mari", description: "PERSONA-SECRET" } });
  assert(ayla && bram && mari);

  const chat = await chats.create({
    name: "Context sources",
    mode: "roleplay",
    characterIds: [ayla.id, bram.id],
    personaId: mari.id,
    connectionId: connection.id,
  });
  assert(chat);
  // Bram is out of the current scene, but a summary may cover a scene he was in.
  await chats.patchMetadata(chat.id, { automaticSummaryEnabled: false, inactiveCharacterIds: [bram.id] });
  const ids: string[] = [];
  for (let turn = 1; turn <= 5; turn++) {
    const message = await chats.createMessage({
      chatId: chat.id,
      role: turn % 2 ? "user" : "assistant",
      characterId: turn % 2 ? null : ayla.id,
      // The harbor comes up only in the range's first message; the zeppelin only after the range.
      content: turn === 1 ? "Turn 1. We reach the harbor." : turn === 5 ? "Turn 5. A zeppelin." : `Turn ${turn}.`,
    });
    assert(message);
    ids.push(message.id);
  }
  // Tracker snapshots: the scene moves from the docks to the gate inside the range, and a later message
  // (#5, past the range) and an unaccepted snapshot (#3) must not show.
  const gameStates = createGameStateStorage(db);
  const snapshot = (messageId: string, scene: { date: string; time: string; location: string }, committed = true) =>
    gameStates.create({
      chatId: chat.id,
      messageId,
      swipeIndex: 0,
      ...scene,
      weather: null,
      temperature: null,
      presentCharacters: [{ characterId: ayla.id, name: "Ayla", emoji: "", mood: "TRACKED-MOOD", stats: [] }],
      recentEvents: [],
      playerStats: null,
      personaStats: null,
      committed,
    } as never);
  await snapshot(ids[1]!, { date: "Day 1", time: "Night", location: "Docks" });
  await snapshot(ids[2]!, { date: "Day 1", time: "Night", location: "UNACCEPTED-PLACE" }, false);
  await snapshot(ids[3]!, { date: "Day 2", time: "Dawn", location: "Gate" });
  await snapshot(ids[4]!, { date: "Day 9", time: "Noon", location: "LATER-PLACE" });

  const summarize = async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/generate-summary`,
      payload: { rangeStartIndex: 1, rangeEndIndex: 4 },
    });
    assert.equal(response.statusCode, 200, response.body);
    const content = requests.at(-1);
    assert(content, "the provider saw the summary request");
    return content;
  };
  const setSources = async (sources: unknown) => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/chats/${chat.id}/metadata`,
      payload: { summaryContextSources: sources },
    });
    assert.equal(response.statusCode, 200, response.body);
  };

  // Default: the whole cast by name, then cards and persona at Public Face, all before the chat log.
  const defaults = await summarize();
  assert.match(defaults, /<characters_in_chat>[\s\S]*- Ayla\n- Bram\n<\/characters_in_chat>/u);
  assert.match(defaults, /A courier with a limp\./u);
  assert.match(defaults, /The night guard\./u, "a disabled character's card is sent too");
  assert.doesNotMatch(defaults, /AYLA-CARD-SECRET|BRAM-CARD-SECRET/u, "Public Face never sends the full card");
  assert.match(defaults, /<user_persona>\nName: Mari\n/u);
  assert.doesNotMatch(defaults, /PERSONA-SECRET/u);
  assert(defaults.indexOf("</lore>") < defaults.indexOf("Recent conversation:"), "context comes before the chat log");

  // A per-chat override wins over the default.
  await setSources({ characters: "full", persona: "off" });
  const stored = (await chats.getById(chat.id))!;
  const storedSources = JSON.parse(String(stored.metadata)).summaryContextSources;
  assert.equal(storedSources.trackerData, false, "the route stores a normalized value");
  const full = await summarize();
  assert.match(full, /AYLA-CARD-SECRET/u);
  assert.match(full, /BRAM-CARD-SECRET/u);
  assert.doesNotMatch(full, /<user_persona>/u);

  // Both card sources off: the cast list stays, the lore block goes.
  await setSources({ characters: "off", persona: "off" });
  const off = await summarize();
  assert.match(off, /<characters_in_chat>/u);
  assert.doesNotMatch(off, /<lore>/u);

  // Lorebook entries come from a scan of the summarized messages: all of them, though the book scans 1 deep.
  const lorebooks = createLorebooksStorage(db);
  const book = await lorebooks.create(createLorebookSchema.parse({ name: "Port lore", isGlobal: true, scanDepth: 1 }));
  assert(book);
  for (const [name, key] of [
    ["Harbor", "harbor"],
    ["Zeppelin", "zeppelin"],
  ] as const) {
    await lorebooks.createEntry(
      createLorebookEntrySchema.parse({
        lorebookId: book.id,
        name,
        content: `${name.toUpperCase()}-LORE for {{user}}`,
        keys: [key],
      }),
    );
  }
  await lorebooks.createEntry(
    createLorebookEntrySchema.parse({ lorebookId: book.id, name: "Always", content: "CONSTANT-LORE", constant: true }),
  );
  // Delayed entries: one whose delay ran out still counts (today's cooldown doesn't), one still delayed doesn't.
  const delayed = async (name: string) =>
    (await lorebooks.createEntry(
      createLorebookEntrySchema.parse({
        lorebookId: book.id,
        name,
        content: `${name}-LORE`,
        keys: ["harbor"],
        delay: 3,
      }),
    ))!;
  const ready = await delayed("READY");
  const waiting = await delayed("WAITING");
  await chats.patchMetadata(chat.id, {
    entryTimingStates: {
      [ready.id]: { lastActivatedAt: 1, stickyCount: 0, cooldownRemaining: 5, delayRemaining: 0 },
      [waiting.id]: { lastActivatedAt: null, stickyCount: 0, cooldownRemaining: 0, delayRemaining: 2 },
    },
  });
  const timingBefore = JSON.parse(String((await chats.getById(chat.id))!.metadata)).entryTimingStates;
  await chats.patchMetadata(chat.id, { authorNotes: "AUTHOR-NOTE for {{user}}" });

  // Tracker Data, lorebook entries and author notes are off by default.
  assert.doesNotMatch(await summarize(), /<lorebook_entries>|<author_notes>|HARBOR-LORE|AUTHOR-NOTE/u);

  await setSources({ characters: "off", persona: "off", lorebookEntries: true, authorNotes: true });
  const lore = await summarize();
  assert.match(
    lore,
    /<lorebook_entries>\n[^\n]*\n[\s\S]*<entry id="[^"]+" name="Harbor">\nHARBOR-LORE for Mari\n<\/entry>\n[\s\S]*<\/lorebook_entries>/u,
  );
  assert.doesNotMatch(lore, /ZEPPELIN-LORE/u, "messages after the range don't activate entries");
  assert.doesNotMatch(lore, /CONSTANT-LORE/u, "always-on entries aren't what the messages mention");
  assert.match(lore, /READY-LORE/u, "a delay that ran out counts, today's cooldown doesn't");
  assert.doesNotMatch(lore, /WAITING-LORE/u, "an entry still delayed today was delayed then too");
  assert.deepEqual(
    JSON.parse(String((await chats.getById(chat.id))!.metadata)).entryTimingStates,
    timingBefore,
    "a summary never moves the chat's lorebook timing",
  );
  assert.match(lore, /<author_notes>\nAUTHOR-NOTE for Mari\n<\/author_notes>/u);
  assert(lore.indexOf("<author_notes>") < lore.indexOf("<lorebook_entries>"), "the chat-wide block comes first");

  // Tracker Data off by default.
  assert.doesNotMatch(defaults, /<tracker_state>|<scene_changes>/u);

  // Tracker Data, scene only: the state as of the range's last message and the scene changes inside it.
  await setSources({ characters: "off", persona: "off", trackerData: true, trackerDataSections: ["scene"] });
  const scene = await summarize();
  assert.match(
    scene,
    /<tracker_state>\nThe tracker as of the last message being summarized:\n\{[^\n]*"location":"Gate"/u,
  );
  assert.doesNotMatch(scene, /TRACKED-MOOD/u, "sections the chat didn't pick stay out");
  assert.match(
    scene,
    /<scene_changes>\n.*\n- #2: date Day 1; time Night; location Docks\n- #4: date Day 2; time Dawn; location Gate\n<\/scene_changes>/u,
  );
  assert.doesNotMatch(scene, /LATER-PLACE|UNACCEPTED-PLACE/u);

  // Characters section only: the tracked characters, no scene list.
  await setSources({ characters: "off", persona: "off", trackerData: true, trackerDataSections: ["characters"] });
  const tracked = await summarize();
  assert.match(tracked, /TRACKED-MOOD/u);
  assert.doesNotMatch(tracked, /<scene_changes>|"location"/u);

  // Null clears the override back to the default.
  await setSources(null);
  assert.match(await summarize(), /A courier with a limp\./u);

  console.log("summary-context-sources regression passed");
} finally {
  await app.close();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
