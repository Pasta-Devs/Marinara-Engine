/**
 * Pasta-Devs/Marinara-Engine#10173: the embedded-lorebook card writers (embed, sync, both clears, and the
 * import-the-card's-lorebook route) must read and write the card on `withCharacterUpdateQueue`, or a queued save of
 * the same card (editor, `updateCharacterExtensions`, wardrobe `setTags`) that lands in between is silently lost.
 *
 * Helpers: `db.update` on the characters table is wrapped so that, right before the helper's write lands, a queued
 * `updateExtensions` fires and the write pauses. Unqueued, that write finishes in the pause and the helper's stale
 * card overwrites it; queued, it waits its turn and both changes survive.
 * Import route: the test holds the card's queue the way the editor's save does (read, pause, write the whole
 * extensions back). Unqueued, the route's pointer write lands in the pause and the save drops it; queued, it waits.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-character-book-sync-queue-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.MARINARA_ENV_FILE = join(dir, ".env");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const schema = await import("../../../packages/server/src/db/schema/index.js");
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { charactersRoutes } = await import("../../../packages/server/src/routes/characters.routes.js");
const { createCharactersStorage, withCharacterUpdateQueue } =
  await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const {
  embedLorebookIntoCharacter,
  syncCharacterBookFromLorebook,
  clearCharacterEmbeddedLorebook,
  clearEmbeddedLorebookFromCharacter,
} = await import("../../../packages/server/src/services/lorebook/character-book-sync.js");
const { createChatsStorage, withChatMetadataPatchQueue } =
  await import("../../../packages/server/src/services/storage/chats.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/src/index.js");

const pause = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms));

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(charactersRoutes, { prefix: "/api/characters" });
try {
  const characters = createCharactersStorage(db);
  const lorebooks = createLorebooksStorage(db);

  const cardOf = async (id: string) => JSON.parse((await characters.getById(id))!.data as string);
  const embeddedPointer = (data: any) => data.extensions?.importMetadata?.embeddedLorebook?.lorebookId ?? null;

  /** A card with an existing wardrobeTags key (the concurrent write changes it, so a stale copy puts it back). */
  const makeCard = async (name: string, extra: Record<string, unknown> = {}) =>
    (await characters.create(characterDataSchema.parse({ name, extensions: { wardrobeTags: [] }, ...extra })))!;
  const makeBook = async (name: string, characterId: string, content = "Old fact") => {
    const book = (await lorebooks.create({ name, characterIds: [characterId] })) as { id: string };
    await lorebooks.createEntry({ lorebookId: book.id, name: "Fact", content });
    return book.id;
  };

  /** Runs `helper` while the first characters write it makes fires `concurrent` and pauses before landing. */
  async function raceInsideHelperWrite<T>(concurrent: () => Promise<unknown>, helper: () => Promise<T>): Promise<T> {
    const original = db.update;
    let fired = false;
    let pending: Promise<unknown> | undefined;
    db.update = ((table: unknown) => {
      const builder = original.call(db, table as never);
      if (table !== schema.characters || fired) return builder;
      fired = true;
      return {
        set: (values: unknown) => {
          const set = builder.set(values as never);
          return {
            where: async (condition: unknown) => {
              pending = concurrent();
              await pause();
              return set.where(condition as never);
            },
          };
        },
      };
    }) as typeof db.update;
    try {
      const result = await helper();
      await pending;
      assert.ok(fired, "the helper wrote the card");
      return result;
    } finally {
      db.update = original;
    }
  }
  /**
   * Resolves once the next request has joined the chat metadata queues: withAllChatMetadataQueues lists the chats to
   * lock, and once that read resolves it joins their queues synchronously (withPatchQueues), so a macrotask after the
   * read the request is waiting on them. By then the import route has read the card. A checkpoint, not a sleep, so the
   * races below really run between the route's read and its locks, with the request already at the held chat queue.
   */
  function reachesChatQueues(): Promise<void> {
    const original = db.select;
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        db.select = original;
        reject(new Error("the request never joined the chat metadata queues"));
      }, 5_000);
      db.select = ((...args: unknown[]) => {
        const builder = (original as (...a: unknown[]) => any).apply(db, args);
        const from = builder.from.bind(builder);
        builder.from = (table: unknown) => {
          const query = from(table);
          if (table !== schema.chats) return query;
          db.select = original;
          const then = query.then.bind(query);
          query.then = (onFulfilled?: (value: unknown) => unknown, onRejected?: (reason: unknown) => unknown) =>
            then((value: unknown) => {
              setImmediate(() => {
                clearTimeout(timer);
                resolve();
              });
              return onFulfilled ? onFulfilled(value) : value;
            }, onRejected);
          return query;
        };
        return builder;
      }) as typeof db.select;
    });
  }
  const tagWrite = (id: string, tag: string) => () => characters.updateExtensions(id, { wardrobeTags: [tag] });

  // 1. embedLorebookIntoCharacter
  {
    const card = await makeCard("Embed");
    const bookId = await makeBook("Embed lore", card.id);
    await raceInsideHelperWrite(tagWrite(card.id, "coat"), () => embedLorebookIntoCharacter(db, card.id, bookId));
    const data = await cardOf(card.id);
    assert.deepEqual(data.extensions.wardrobeTags, ["coat"], "embed keeps a concurrent card save");
    assert.equal(embeddedPointer(data), bookId, "embed sets the pointer");
    assert.equal(data.character_book?.entries?.[0]?.content, "Old fact", "embed writes the book");
  }

  // 2. syncCharacterBookFromLorebook
  {
    const card = await makeCard("Sync");
    const bookId = await makeBook("Sync lore", card.id);
    await embedLorebookIntoCharacter(db, card.id, bookId);
    const [entry] = (await lorebooks.listEntries(bookId)) as Array<{ id: string }>;
    await lorebooks.updateEntry(entry!.id, { content: "New fact" });
    const outcome = await raceInsideHelperWrite(tagWrite(card.id, "hat"), () =>
      syncCharacterBookFromLorebook(db, bookId, { throwOnError: true }),
    );
    assert.equal(outcome.status, "synced");
    const data = await cardOf(card.id);
    assert.deepEqual(data.extensions.wardrobeTags, ["hat"], "sync keeps a concurrent card save");
    assert.equal(data.character_book?.entries?.[0]?.content, "New fact", "sync writes the new book");
  }

  // 3. clearCharacterEmbeddedLorebook (the standalone lorebook is being deleted)
  {
    const card = await makeCard("Clear");
    const bookId = await makeBook("Clear lore", card.id);
    await embedLorebookIntoCharacter(db, card.id, bookId);
    await raceInsideHelperWrite(tagWrite(card.id, "scarf"), () => clearCharacterEmbeddedLorebook(db, card.id, bookId));
    const data = await cardOf(card.id);
    assert.deepEqual(data.extensions.wardrobeTags, ["scarf"], "clear keeps a concurrent card save");
    assert.equal(embeddedPointer(data), null, "clear drops the pointer");
    assert.equal(data.character_book ?? null, null, "clear drops the book");
  }

  // 4. clearEmbeddedLorebookFromCharacter ("Remove from card")
  {
    const card = await makeCard("Remove");
    const bookId = await makeBook("Remove lore", card.id);
    await embedLorebookIntoCharacter(db, card.id, bookId);
    const cleared = await raceInsideHelperWrite(tagWrite(card.id, "boots"), () =>
      clearEmbeddedLorebookFromCharacter(db, card.id),
    );
    assert.equal(cleared, true);
    const data = await cardOf(card.id);
    assert.deepEqual(data.extensions.wardrobeTags, ["boots"], "remove-from-card keeps a concurrent card save");
    assert.equal(embeddedPointer(data), null, "remove-from-card drops the pointer");
  }

  // 5. POST /:id/embedded-lorebook/import: a queued card save that starts as the import's transaction opens (after
  //    the route's first read) must not overwrite the import's pointer. The route holds the card's queue around the
  //    import, so the save waits and lands on top of it. Unqueued, the save reads the card before the transaction's
  //    write, waits for the transaction, then writes its stale copy back.
  {
    const card = await makeCard("Import", {
      character_book: { name: "Card lore", entries: [{ keys: ["fact"], content: "Card fact", enabled: true }] },
    });
    const originalTransaction = db.transaction;
    let save: Promise<unknown> | undefined;
    db.transaction = ((fn: never) => {
      // A microtask later, as a real save would start: not synchronously inside the queue callback that is starting.
      save ??= Promise.resolve().then(() => characters.updateExtensions(card.id, { wardrobeTags: ["gloves"] }));
      return originalTransaction(fn);
    }) as typeof db.transaction;
    let response;
    try {
      response = await app.inject({ method: "POST", url: `/api/characters/${card.id}/embedded-lorebook/import` });
      await save;
    } finally {
      db.transaction = originalTransaction;
    }
    assert.ok(save, "the import ran a transaction");
    assert.equal(response.statusCode, 200, response.body);
    const data = await cardOf(card.id);
    assert.deepEqual(data.extensions.wardrobeTags, ["gloves"], "the card save survives the import");
    assert.equal(embeddedPointer(data), response.json().lorebookId, "the import's pointer survives the card save");
  }

  // 6. A sync inside a lorebook transaction must not wait on the card queue: its holder's own write waits for the
  //    transaction, so waiting there would deadlock. The holder takes the queue, starts the transaction, then writes.
  {
    const card = await makeCard("Deadlock");
    const bookId = await makeBook("Deadlock lore", card.id);
    await embedLorebookIntoCharacter(db, card.id, bookId);
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<"deadlock">((resolve) => {
      timer = setTimeout(() => resolve("deadlock"), 5_000);
    });
    let txRun: Promise<unknown> | undefined;
    const run = withCharacterUpdateQueue(card.id, async () => {
      txRun = db.transaction(async (tx) => syncCharacterBookFromLorebook(tx, bookId, { throwOnError: true }));
      await pause();
      await characters.update(card.id, { extensions: { wardrobeTags: ["belt"] } } as never, undefined, {
        skipVersionSnapshot: true,
      });
      return "done" as const;
    });
    const outcome = await Promise.race([run, timeout]);
    clearTimeout(timer);
    assert.equal(outcome, "done", "a sync inside a transaction does not deadlock against the card queue");
    assert.equal(((await txRun) as { status: string }).status, "synced");
    assert.deepEqual((await cardOf(card.id)).extensions.wardrobeTags, ["belt"]);
  }

  // 7. A reimport takes every chat's metadata queue. A package holding one chat's lock (withChatLock) that then writes
  //    the card (updateCharacterExtensions → card queue) must not deadlock against it: the reimport must not hold the
  //    card queue while it waits for the chat queues.
  {
    const card = await makeCard("Reimport", {
      character_book: { name: "Card lore", entries: [{ keys: ["fact"], content: "Card fact", enabled: true }] },
    });
    const first = await app.inject({ method: "POST", url: `/api/characters/${card.id}/embedded-lorebook/import` });
    assert.equal(first.statusCode, 200, first.body);
    const chat = (await createChatsStorage(db).create({ name: "Locked", mode: "roleplay", characterIds: [card.id] }))!;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<"deadlock">((resolve) => {
      timer = setTimeout(() => resolve("deadlock"), 5_000);
    });
    let reimport: Promise<{ statusCode: number; body: string }> | undefined;
    const locked = withChatMetadataPatchQueue(chat.id, async () => {
      const reached = reachesChatQueues();
      reimport = app.inject({ method: "POST", url: `/api/characters/${card.id}/embedded-lorebook/import` });
      await reached;
      await characters.updateExtensions(card.id, { wardrobeTags: ["cape"] });
      return "done" as const;
    });
    const outcome = await Promise.race([locked, timeout]);
    clearTimeout(timer);
    assert.equal(outcome, "done", "a reimport does not deadlock against a chat lock holder writing the card");
    const response = await Promise.race([reimport!, timeout]);
    assert.notEqual(response, "deadlock");
    assert.equal((response as { statusCode: number }).statusCode, 200);
    const data = await cardOf(card.id);
    assert.deepEqual(data.extensions.wardrobeTags, ["cape"]);
    assert.equal(embeddedPointer(data), first.json().lorebookId, "the reimport keeps the pointer");
  }

  // 8. A card-book edit that lands while a reimport waits for the chat metadata queues (after the route read the card)
  //    must not be imported over with the old entries: the route checks the book under the card queue and starts over.
  {
    const card = await makeCard("Reimport race", {
      character_book: { name: "Card lore", entries: [{ keys: ["fact"], content: "Card fact", enabled: true }] },
    });
    const first = await app.inject({ method: "POST", url: `/api/characters/${card.id}/embedded-lorebook/import` });
    assert.equal(first.statusCode, 200, first.body);
    const lorebookId = first.json().lorebookId as string;
    const chat = (await createChatsStorage(db).create({ name: "Held", mode: "roleplay", characterIds: [card.id] }))!;
    let reimport: Promise<{ statusCode: number; body: string; json: () => any }> | undefined;
    await withChatMetadataPatchQueue(chat.id, async () => {
      const reached = reachesChatQueues();
      reimport = app.inject({ method: "POST", url: `/api/characters/${card.id}/embedded-lorebook/import` });
      await reached;
      const current = await cardOf(card.id);
      await withCharacterUpdateQueue(card.id, () =>
        characters.update(
          card.id,
          {
            character_book: {
              ...current.character_book,
              entries: [{ ...current.character_book.entries[0], content: "Edited fact" }],
            },
          } as never,
          undefined,
          { skipVersionSnapshot: true },
        ),
      );
    });
    const response = await reimport!;
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.json().lorebookId, lorebookId);
    const lore = (await lorebooks.listEntries(lorebookId)) as Array<{ content: string }>;
    assert.deepEqual(
      lore.map((entry) => entry.content),
      ["Edited fact"],
      "the reimport imports the edited card book, not the one it read first",
    );
    assert.equal(
      (await cardOf(card.id)).character_book?.entries?.[0]?.content,
      "Edited fact",
      "the card keeps the edit",
    );
  }

  console.log("character-book-sync-queue: ok");
} finally {
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
