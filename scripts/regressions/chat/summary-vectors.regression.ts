// Saved Chat Summary vectors (#10957): keyed by chat, embedding space and text hash, gone with their chat.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-summary-vectors-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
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

  // --- Deleting the chat takes its vectors along ---
  await chats.remove(chat.id);
  assert.equal(await rowsFor(chat.id), 0, "vectors go with their chat");
  assert.equal(await rowsFor(other.id), 1);

  console.log("summary-vectors regression passed");
} finally {
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
