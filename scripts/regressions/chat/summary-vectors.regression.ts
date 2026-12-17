// Saved Chat Summary vectors (#10957): keyed by chat, embedding space and text hash, gone with their chat.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startFakeProvider } from "../fixtures/fake-provider.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-summary-vectors-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { isSummaryVectorAutosavePending, startSummaryVectorAutosave, summaryVectorAutosaveSettled } =
  await import("../../../packages/server/src/services/generation/summary-vector-autosave.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { loadSummaryEmbeddings, pruneSummaryEmbeddings, saveSummaryEmbeddings } =
  await import("../../../packages/server/src/services/storage/summary-embeddings.storage.js");
const { chatSummaryEmbeddings } = await import("../../../packages/server/src/db/schema/index.js");
const { embedSummaryDocuments, summaryEmbeddingTextHash } =
  await import("../../../packages/server/src/services/generation/summary-document-embeddings.js");

/** A fake embedding source that counts what it embeds. `cacheIdentity` stands in for a restart: a new one misses
 * the in-memory cache, while `spaceId` decides which saved vectors match. */
const embedded: string[] = [];
function source(spaceId: string, cacheIdentity: string, dimension = 2) {
  return {
    spaceId,
    cacheIdentity,
    label: "fake",
    model: "fake",
    async embed(texts: string[]) {
      embedded.push(...texts);
      return texts.map((text) => Array.from({ length: dimension }, (_, index) => text.length + index));
    },
  };
}

const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });

/** Texts the fake embedding connection was asked to embed. */
const providerInputs: string[] = [];
const provider = await startFakeProvider((_request, response, raw) => {
  const body = JSON.parse(raw);
  providerInputs.push(...body.input);
  response.setHeader("content-type", "application/json");
  response.end(
    JSON.stringify({
      data: body.input.map((text: string, index: number) => ({ index, embedding: [text.length, 1] })),
    }),
  );
});

try {
  const chat = await chats.create({ name: "Vectors", mode: "roleplay", characterIds: [] });
  const other = await chats.create({ name: "Other", mode: "roleplay", characterIds: [] });
  assert(chat && other);

  // --- Storage: keyed by space and text hash, saving the same text again replaces it ---
  await saveSummaryEmbeddings(
    db,
    chat.id,
    "space-a",
    new Map([
      ["hash-1", [0.1, 0.2]],
      ["hash-2", [0.3, 0.4]],
    ]),
  );
  await saveSummaryEmbeddings(db, chat.id, "space-b", new Map([["hash-1", [9, 9, 9]]]));
  await saveSummaryEmbeddings(db, other.id, "space-a", new Map([["hash-1", [5, 5]]]));
  assert.deepEqual(
    [...(await loadSummaryEmbeddings(db, chat.id, "space-a"))].sort(),
    [
      ["hash-1", [0.1, 0.2]],
      ["hash-2", [0.3, 0.4]],
    ],
    "vectors come back per chat and space",
  );
  assert.deepEqual(
    [...(await loadSummaryEmbeddings(db, chat.id, "space-a", ["hash-2", "hash-9"]))],
    [["hash-2", [0.3, 0.4]]],
  );
  await saveSummaryEmbeddings(db, chat.id, "space-a", new Map([["hash-1", [0.7, 0.8]]]));
  assert.deepEqual((await loadSummaryEmbeddings(db, chat.id, "space-a")).get("hash-1"), [0.7, 0.8]);
  const rowsFor = async (chatId: string) =>
    (await db.select().from(chatSummaryEmbeddings)).filter((row) => row.chatId === chatId).length;
  assert.equal(await rowsFor(chat.id), 3, "a re-save replaces the row instead of adding one");

  // --- Prune keeps only these texts in this space, and leaves other chats alone ---
  assert.equal(await pruneSummaryEmbeddings(db, chat.id, "space-a", ["hash-2"]), 2);
  assert.deepEqual([...(await loadSummaryEmbeddings(db, chat.id, "space-a")).keys()], ["hash-2"]);
  assert.equal((await loadSummaryEmbeddings(db, chat.id, "space-b")).size, 0, "other spaces are pruned too");
  assert.equal(await rowsFor(other.id), 1);

  // --- Replies save the vectors they make and reuse them after a restart ---
  const story = await chats.create({ name: "Story", mode: "roleplay", characterIds: [] });
  assert(story);
  const store = { db, chatId: story.id };
  const embed = (texts: string[], options: object, dimension?: number) =>
    embedSummaryDocuments(texts, options, dimension, store);
  assert.equal((await embed(["alpha", "beta"], { embeddingSource: source("space-x", "boot-1") })).length, 2);
  assert.deepEqual(embedded.splice(0), ["alpha", "beta"]);
  assert.deepEqual(
    [...(await loadSummaryEmbeddings(db, story.id, "space-x")).keys()].sort(),
    [summaryEmbeddingTextHash("alpha"), summaryEmbeddingTextHash("beta")].sort(),
    "saved under the embedding space and the hash of the embedded text",
  );
  assert.deepEqual(await embed(["alpha", "beta"], { embeddingSource: source("space-x", "boot-2") }), [
    [5, 6],
    [4, 5],
  ]);
  assert.deepEqual(embedded.splice(0), [], "after a restart the saved vectors are used");
  await embed(["alpha", "gamma!"], { embeddingSource: source("space-x", "boot-3") });
  assert.deepEqual(embedded.splice(0), ["gamma!"], "an edited summary is embedded again, the rest is not");
  await embed(["alpha"], { embeddingSource: source("space-y", "boot-y") });
  assert.deepEqual(embedded.splice(0), ["alpha"], "another embedding model doesn't use these vectors");
  await embed(["beta"], { embeddingSource: source("space-x", "boot-4", 3) }, 3);
  assert.deepEqual(embedded.splice(0), ["beta"], "a saved vector of the wrong size is replaced");
  assert.equal((await loadSummaryEmbeddings(db, story.id, "space-x")).get(summaryEmbeddingTextHash("beta"))?.length, 3);
  const before = await rowsFor(story.id);
  await embedSummaryDocuments(["delta"], { embeddingSource: source("space-x", "boot-4") });
  assert.equal(await rowsFor(story.id), before, "without a store nothing is saved (dry runs)");

  // --- Routes: the panel's status and its Vectorize buttons ---
  const connection = await createConnectionsStorage(db).create({
    name: "Embeddings fixture",
    provider: "custom",
    model: "fixture",
    baseUrl: `${provider.origin}/v1`,
    apiKey: "fixture",
    embeddingModel: "fixture-embed",
  });
  const routed = await chats.create({
    name: "Routed",
    mode: "roleplay",
    characterIds: [],
    connectionId: connection.id,
  });
  assert(routed);
  const setEntries = (entries: object[]) => chats.patchMetadata(routed.id, { summaryEntries: entries });
  const entry = (id: string, content: string, enabled = true) => ({ id, title: id, content, enabled });
  await setEntries([
    entry("e1", "Ayla left town."),
    entry("e2", "Bram came back."),
    entry("e3", "Off for now.", false),
    entry("e4", "   "),
  ]);
  const status = async () =>
    (await app.inject({ method: "GET", url: `/api/chats/${routed.id}/summaries/vector-status` })).json();
  const vectorize = async (onlyMissing: boolean) => {
    const response = await app.inject({
      method: "POST",
      url: `/api/chats/${routed.id}/summaries/vectorize`,
      payload: { onlyMissing },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  };
  assert.deepEqual(
    await status(),
    { total: 2, vectorized: 0, available: true, model: "fixture-embed", ownSearch: false, pending: false },
    "enabled summaries with text count, through the chat's own embedding connection",
  );
  const refused = async () =>
    (
      await app.inject({
        method: "POST",
        url: `/api/chats/${routed.id}/summaries/vectorize`,
        payload: { onlyMissing: true },
      })
    ).statusCode;
  assert.equal(await refused(), 409, "nothing is embedded while Semantic retrieval is off");
  await chats.patchMetadata(routed.id, { semanticSummaryRetrievalEnabled: true, advancedMemory: { enabled: true } });
  assert.equal(await refused(), 409, "nor while Advanced Memory handles summary recall");
  await chats.patchMetadata(routed.id, { advancedMemory: { enabled: false } });
  assert.equal(providerInputs.length, 0);
  assert.deepEqual(await vectorize(true), { vectorized: 2, total: 2 });
  assert.equal(providerInputs.splice(0).length, 2);
  assert.equal((await status()).vectorized, 2);

  await setEntries([entry("e1", "Ayla left town."), entry("e2", "Bram came back, limping.")]);
  assert.equal((await status()).vectorized, 1, "an edited summary needs a new vector");
  await vectorize(true);
  assert.equal(providerInputs.splice(0).length, 1, "Vectorize missing embeds only the edited one");
  assert.equal(await rowsFor(routed.id), 2, "the edited-away text's vector is dropped");
  await vectorize(false);
  assert.equal(providerInputs.splice(0).length, 2, "Re-vectorize all embeds everything again");
  assert.deepEqual((await status()).vectorized, 2);

  // --- Vectorize on save: every summary save queues one background job per chat ---
  const stopAutosave = startSummaryVectorAutosave(db);
  try {
    await setEntries([
      entry("e1", "Ayla left town."),
      entry("e2", "Bram came back, limping."),
      entry("e5", "Cora arrived."),
    ]);
    assert.equal((await status()).pending, true, "the count says a save is still being vectorized");
    await summaryVectorAutosaveSettled(routed.id);
    assert.equal(providerInputs.splice(0).length, 1, "a save embeds only the new summary");
    assert.deepEqual(await status(), {
      total: 3,
      vectorized: 3,
      available: true,
      model: "fixture-embed",
      ownSearch: false,
      pending: false,
    });
    await setEntries([entry("e1", "Ayla left town."), entry("e5", "Cora arrived, soaked.")]);
    await summaryVectorAutosaveSettled(routed.id);
    assert.equal(providerInputs.splice(0).length, 1, "an edit embeds only the edited one");
    assert.equal(await rowsFor(routed.id), 2, "and drops the vectors of texts that are gone");
    await assert.rejects(
      chats.writeRowWithSummaryEntries(routed.id, [entry("e9", "Never saved.")], false, async () => {
        throw new Error("row write failed");
      }),
    );
    assert.equal(isSummaryVectorAutosavePending(routed.id), false, "a rolled-back save queues nothing");
    await setEntries([entry("e1", "Ayla left town.", false)]);
    await summaryVectorAutosaveSettled(routed.id);
    assert.equal(await rowsFor(routed.id), 0, "with no enabled summaries left, their vectors go too");
    assert.equal(providerInputs.length, 0);
    // Start the job while an outer transaction holding an uncommitted save is still open, from outside it (as
    // the timer does): it must wait for that transaction and read what committed.
    let settling: Promise<void> | undefined;
    await assert.rejects(
      db.transaction(async () => {
        await chats.writeRowWithSummaryEntries(routed.id, [entry("e8", "Rolled back.")], false, async () => undefined);
        settling = db._fileStore.outsideTransaction(() => summaryVectorAutosaveSettled(routed.id));
        await new Promise((resolve) => setTimeout(resolve, 50));
        throw new Error("outer transaction failed");
      }),
    );
    await settling;
    assert.equal(providerInputs.length, 0, "the job reads committed state, so an outer rollback embeds nothing");
    await chats.patchMetadata(routed.id, { semanticSummaryRetrievalEnabled: false });
    await setEntries([entry("e1", "Ayla left town."), entry("e6", "Dax waited.")]);
    await summaryVectorAutosaveSettled(routed.id);
    assert.equal(providerInputs.length, 0, "nothing is embedded on save while Semantic retrieval is off");
  } finally {
    await stopAutosave();
  }

  // --- Deleting the chat takes its vectors along ---
  await chats.remove(chat.id);
  assert.equal(await rowsFor(chat.id), 0, "vectors go with their chat");
  await saveSummaryEmbeddings(db, chat.id, "space-a", new Map([["late", [0.5, 0.6]]]));
  assert.equal(await rowsFor(chat.id), 0, "a save that finishes after the chat is deleted adds nothing");
  assert.equal(await rowsFor(other.id), 1);

  console.log("summary-vectors regression passed");
} finally {
  await app.close();
  await provider.close();
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
