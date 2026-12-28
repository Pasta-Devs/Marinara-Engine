import assert from "node:assert/strict";
import { logger } from "../../../packages/server/src/lib/logger.js";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { chats, memoryChunks, messages } from "../../../packages/server/src/db/schema/index.js";
import { resolveMemoryRecallEmbeddingSource } from "../../../packages/server/src/services/memory-recall-embedding.js";
import {
  chunkAndEmbedMessages,
  embedMemoryRecallTexts,
  rebuildMemoryChunks,
  recallMemories,
} from "../../../packages/server/src/services/memory-recall.js";
import { createChatsStorage } from "../../../packages/server/src/services/storage/chats.storage.js";
import { createConnectionsStorage } from "../../../packages/server/src/services/storage/connections.storage.js";
import { localEmbed } from "../../../packages/server/src/platform/local-models/local-embedder.js";
import { DATA_DIR } from "../../../packages/server/src/utils/data-dir.js";
import { shortVector } from "../../../packages/server/src/utils/short-vector.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-memory-revectorize-"));
process.env.FILE_STORAGE_DIR = dir;
const db = await createFileNativeDB();

try {
  const warnings: unknown[][] = [];
  const priorWarn = logger.warn;
  logger.warn = ((...args: unknown[]) => warnings.push(args)) as typeof logger.warn;
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      assert.deepEqual(await embedMemoryRecallTexts(["query"], { localEmbedder: async () => null }), []);
    }
    assert.equal(warnings.length, 1, "an unavailable local embedder warns only once");
    assert.match(String(warnings[0]![0]), /No embedder configured/);
    assert.deepEqual(await embedMemoryRecallTexts(["query"], { localEmbedder: async () => [] }), []);
    assert.equal(warnings.length, 2, "a malformed non-null result still reports its vector count");
    assert.match(String(warnings[1]![0]), /incomplete embedding results/);
  } finally {
    logger.warn = priorWarn;
  }
  const embeddingCalls: string[][] = [];
  const ordered = await embedMemoryRecallTexts(["א".repeat(70_000), "é".repeat(60_000), "third"], {
    embeddingSource: {
      spaceId: "test:batching",
      label: "batching",
      async embed(texts) {
        embeddingCalls.push(texts);
        return texts.map((text) => [text.length]);
      },
    },
  });
  assert.equal(embeddingCalls.length, 2, "large multilingual input is split into bounded provider requests");
  assert.ok(embeddingCalls.every((texts) => texts.reduce((total, text) => total + text.length, 0) <= 100_000));
  assert.deepEqual(
    ordered.map((vector) => vector[0]),
    [70_000, 60_000, 5],
    "vectors are flattened back into input order across embedding batches",
  );
  const countCalls: number[] = [];
  await embedMemoryRecallTexts(
    Array.from({ length: 65 }, (_, index) => `text-${index}`),
    {
      embeddingSource: {
        spaceId: "test:count-batching",
        label: "count-batching",
        async embed(texts) {
          countCalls.push(texts.length);
          return texts.map(() => [1]);
        },
      },
    },
  );
  assert.deepEqual(countCalls, [64, 1], "provider batches also respect the item-count limit");
  const responseAbortController = new AbortController();
  await assert.rejects(
    embedMemoryRecallTexts(["final response"], {
      signal: responseAbortController.signal,
      embeddingSource: {
        spaceId: "test:abort-final-response",
        label: "abort-final-response",
        async embed() {
          responseAbortController.abort(new DOMException("test abort", "AbortError"));
          return [[1]];
        },
      },
    }),
    /test abort/,
    "a cancellation delivered with the final provider response rejects returned vectors",
  );

  await db.insert(chats).values({ id: "chat-memory", name: "Memory", mode: "conversation" });
  for (let index = 0; index < 5; index += 1) {
    await db.insert(messages).values({
      id: `message-${index}`,
      chatId: "chat-memory",
      role: index % 2 === 0 ? "user" : "assistant",
      content: `Memory turn ${index}`,
      createdAt: `2026-08-10T10:00:0${index}.000Z`,
    });
  }

  let releaseOldEmbedding!: () => void;
  const oldEmbeddingReleased = new Promise<void>((resolve) => {
    releaseOldEmbedding = resolve;
  });
  let notifyOldEmbeddingStarted!: () => void;
  const oldEmbeddingStarted = new Promise<void>((resolve) => {
    notifyOldEmbeddingStarted = resolve;
  });
  let newEmbeddingStarted = false;

  const backgroundChunk = chunkAndEmbedMessages(
    db,
    "chat-memory",
    { userName: "User", characterNames: {} },
    {
      embeddingSource: {
        spaceId: "test:old-384:plain-v1",
        label: "old-384",
        async embed(texts) {
          notifyOldEmbeddingStarted();
          await oldEmbeddingReleased;
          return texts.map(() => Array.from({ length: 384 }, () => 0.25));
        },
      },
    },
  );
  await oldEmbeddingStarted;

  const rebuild = rebuildMemoryChunks(
    db,
    "chat-memory",
    { userName: "User", characterNames: {} },
    {
      embeddingSource: {
        spaceId: "test:new-768:plain-v1",
        label: "new-768",
        async embed(texts) {
          newEmbeddingStarted = true;
          return texts.map(() => Array.from({ length: 768 }, () => 0.5));
        },
      },
    },
  );

  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(newEmbeddingStarted, false, "re-vectorization waits for in-flight background chunking on the same chat");
  releaseOldEmbedding();
  await Promise.all([backgroundChunk, rebuild]);

  const stored = await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "chat-memory"));
  assert.equal(stored.length, 1, "re-vectorization replaces the prior native chunk exactly once");
  assert.equal(JSON.parse(stored[0]!.embedding ?? "[]").length, 768, "only vectors from the new model remain");
  assert.equal(
    stored[0]!.embeddingSpaceId,
    "test:new-768:plain-v1",
    "rebuilt memory chunks persist the active provider/model/profile identity",
  );

  // A model on this machine gives 32-bit floats. They are saved with the digits they need, and other numbers as they are.
  {
    const float32 = [0.1, -0.05, 1e-9, 1e-20, 2 ** -149, 0, 1, 1 / 3, -Math.PI / 100].map(Math.fround);
    assert.deepEqual(
      shortVector(float32).map(Math.fround),
      float32,
      "every number reads back as the same 32-bit float",
    );
    assert.deepEqual(shortVector([Math.fround(0.1), -Math.fround(0.05), 0, 0.5]), [0.1, -0.05, 0, 0.5]);
    const mixed = [Math.fround(0.1), 0.1];
    assert.deepEqual(shortVector(mixed), mixed, "one number that is no 32-bit float leaves the whole vector alone");

    const saveVector = async (chatId: string, vector: number[]) => {
      await db.insert(chats).values({ id: chatId, name: chatId, mode: "conversation" });
      for (let index = 0; index < 5; index += 1) {
        await db.insert(messages).values({
          id: `${chatId}-${index}`,
          chatId,
          role: "user",
          content: `Turn ${index}`,
          createdAt: `2026-08-10T10:00:0${index}.000Z`,
        });
      }
      const options = {
        embeddingSource: { spaceId: "test:digits", label: "digits", embed: async () => [vector] },
      };
      await chunkAndEmbedMessages(db, chatId, { userName: "User", characterNames: {} }, options);
      const [recalled] = await recallMemories(db, "query", [chatId], options);
      assert.ok(recalled && Math.abs(recalled.similarity - 1) < 1e-7, "the saved vector still matches its query");
      const [row] = await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, chatId));
      return row!.embedding as string;
    };
    const local = Array.from({ length: 384 }, (_, index) => Math.fround(Math.sin(index + 1) / 14));
    const savedLocal = await saveVector("digits-local", local);
    assert.deepEqual((JSON.parse(savedLocal) as number[]).map(Math.fround), local);
    assert.ok(savedLocal.length < JSON.stringify(local).length * 0.65, "a 32-bit vector takes much less text");
    const remote = Array.from({ length: 384 }, (_, index) => Math.sin(index + 1) / 14);
    assert.equal(await saveVector("digits-remote", remote), JSON.stringify(remote));
  }

  // Imported messages can share both timestamps at the edges of a chunk. Count every one of them.
  await db.insert(chats).values({ id: "ties", name: "Ties", mode: "conversation" });
  for (const [index, second] of [0, 0, 1, 2, 2].entries()) {
    await db.insert(messages).values({
      id: `tie-${index}`,
      chatId: "ties",
      role: "user",
      content: `Turn ${index}`,
      createdAt: `2026-08-10T10:00:0${second}.000Z`,
    });
  }
  const checkTies = async () => {
    await chunkAndEmbedMessages(
      db,
      "ties",
      { userName: "User", characterNames: {} },
      {
        embeddingSource: {
          spaceId: "test:ties",
          label: "ties",
          async embed(texts) {
            return texts.map(() => [1]);
          },
        },
      },
    );
    return db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "ties"));
  };
  const initialTies = await checkTies();
  assert.equal(initialTies.length, 1);
  assert.deepEqual(await checkTies(), initialTies, "equal timestamps at both ends leave the original chunk intact");
  await db.delete(messages).where(eq(messages.id, "tie-1"));
  assert.deepEqual(await checkTies(), [], "losing one message invalidates the chunk even when both anchors remain");

  for (let index = 5; index < 35; index += 1) {
    await db.insert(messages).values({
      id: `large-message-${index}`,
      chatId: "chat-memory",
      role: "user",
      content: `Large multilingual memory ${index} ${"א".repeat(20_000)}`,
      createdAt: `2026-08-10T10:${String(index).padStart(2, "0")}:00.000Z`,
    });
  }
  let failedBatch = false;
  await assert.rejects(
    rebuildMemoryChunks(
      db,
      "chat-memory",
      { userName: "User", characterNames: {} },
      {
        embeddingSource: {
          spaceId: "test:failed-revectorize",
          label: "failed-revectorize",
          async embed(texts) {
            if (failedBatch) return null;
            failedBatch = true;
            return texts.map(() => Array.from({ length: 768 }, () => 0.75));
          },
        },
      },
    ),
    /Memory rebuild failed/,
  );
  const preserved = await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "chat-memory"));
  assert.equal(preserved.length, 1, "partial re-vectorization preserves the previous index");
  assert.equal(JSON.parse(preserved[0]!.embedding ?? "[]").length, 768);
  assert.equal(preserved[0]!.embeddingSpaceId, "test:new-768:plain-v1");

  const originalRows = preserved.map(({ id, content, embedding, embeddingSpaceId }) => ({
    id,
    content,
    embedding,
    embeddingSpaceId,
  }));
  const controller = new AbortController();
  await assert.rejects(
    rebuildMemoryChunks(
      db,
      "chat-memory",
      { userName: "User", characterNames: {} },
      {
        signal: controller.signal,
        embeddingSource: {
          spaceId: "test:abort-final",
          label: "abort-final",
          async embed(texts) {
            controller.abort(new DOMException("test abort", "AbortError"));
            return texts.map(() => Array.from({ length: 768 }, () => 0.25));
          },
        },
      },
    ),
    /abort/i,
  );
  const afterAbort = await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "chat-memory"));
  assert.deepEqual(
    afterAbort.map(({ id, content, embedding, embeddingSpaceId }) => ({ id, content, embedding, embeddingSpaceId })),
    originalRows,
    "aborting during the final provider call leaves the prior native index intact",
  );

  const transactionFailingDb = new Proxy(db, {
    get(target, property, receiver) {
      if (property !== "transaction") return Reflect.get(target, property, receiver);
      return (work: (tx: typeof db) => Promise<unknown>) =>
        target.transaction((tx) =>
          work(
            new Proxy(tx, {
              get(txTarget, txProperty, txReceiver) {
                if (txProperty === "insert")
                  return () => ({
                    values: async () => {
                      throw new Error("injected insert failure");
                    },
                  });
                return Reflect.get(txTarget, txProperty, txReceiver);
              },
            }) as typeof db,
          ),
        );
    },
  });
  await assert.rejects(
    rebuildMemoryChunks(
      transactionFailingDb,
      "chat-memory",
      { userName: "User", characterNames: {} },
      {
        embeddingSource: {
          spaceId: "test:insert-failure",
          label: "insert-failure",
          async embed(texts) {
            return texts.map(() => Array.from({ length: 768 }, () => 0.5));
          },
        },
      },
    ),
    /injected insert failure/,
  );
  const afterInsertFailure = await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "chat-memory"));
  assert.deepEqual(
    afterInsertFailure.map(({ id, content, embedding, embeddingSpaceId }) => ({
      id,
      content,
      embedding,
      embeddingSpaceId,
    })),
    originalRows,
    "a replacement insert failure rolls back deletion of the old index",
  );

  await db.insert(memoryChunks).values({
    id: "imported-memory",
    chatId: "chat-memory",
    sourceChatId: "source-chat",
    content: "Imported memory survives native rebuild",
    embedding: JSON.stringify(Array.from({ length: 768 }, () => 0.1)),
    embeddingSpaceId: "test:imported",
    messageCount: 1,
    firstMessageAt: "2026-08-10T10:00:00.000Z",
    lastMessageAt: "2026-08-10T10:00:00.000Z",
    createdAt: "2026-08-10T10:00:00.000Z",
  });
  const emptyRebuildCount = await rebuildMemoryChunks(
    db,
    "chat-memory",
    { userName: "User", characterNames: {} },
    {
      readBehindMessageCount: 100,
      embeddingSource: {
        spaceId: "test:empty",
        label: "empty",
        async embed() {
          throw new Error("must not embed an empty rebuild");
        },
      },
    },
  );
  assert.equal(emptyRebuildCount, 0, "an empty native rebuild reports zero rebuilt native rows");
  const afterEmptyRebuild = await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "chat-memory"));
  assert.deepEqual(
    afterEmptyRebuild.map((row) => row.id),
    ["imported-memory"],
    "empty rebuild preserves imported rows",
  );

  await rebuildMemoryChunks(
    db,
    "chat-memory",
    { userName: "User", characterNames: {} },
    {
      embeddingSource: {
        spaceId: "test:restore-native",
        label: "restore-native",
        async embed(texts) {
          return texts.map(() => Array.from({ length: 768 }, () => 0.75));
        },
      },
    },
  );
  const beforeWriteAbort = await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "chat-memory"));
  const writeAbortController = new AbortController();
  const abortingInsertDb = new Proxy(db, {
    get(target, property, receiver) {
      if (property !== "transaction") return Reflect.get(target, property, receiver);
      return (work: (tx: typeof db) => Promise<unknown>) =>
        target.transaction((tx) =>
          work(
            new Proxy(tx, {
              get(txTarget, txProperty, txReceiver) {
                if (txProperty !== "insert") return Reflect.get(txTarget, txProperty, txReceiver);
                return (table: typeof memoryChunks) => {
                  const builder = txTarget.insert(table);
                  return {
                    values: async (rows: Array<typeof memoryChunks.$inferInsert>) => {
                      const result = await builder.values(rows);
                      writeAbortController.abort(new DOMException("abort during transaction write", "AbortError"));
                      return result;
                    },
                  };
                };
              },
            }) as typeof db,
          ),
        );
    },
  });
  await assert.rejects(
    rebuildMemoryChunks(
      abortingInsertDb,
      "chat-memory",
      { userName: "User", characterNames: {} },
      {
        signal: writeAbortController.signal,
        embeddingSource: {
          spaceId: "test:abort-write",
          label: "abort-write",
          async embed(texts) {
            return texts.map(() => Array.from({ length: 768 }, () => 0.5));
          },
        },
      },
    ),
    /abort during transaction write/,
  );
  const afterWriteAbort = await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "chat-memory"));
  assert.deepEqual(
    afterWriteAbort,
    beforeWriteAbort,
    "aborting during replacement insert rolls back native deletion and preserves imported rows",
  );

  const connections = createConnectionsStorage(db);
  const connectionDefaults = {
    provider: "openai" as const,
    baseUrl: "https://api.openai.com/v1",
    apiKey: "test-key",
    model: "gpt-5-mini",
    imagePath: null,
    maxContext: 128_000,
    isDefault: false,
    fallbackForMain: false,
    useForRandom: true,
    defaultForAgents: false,
    fallbackForAgents: false,
    enableCaching: false,
    anthropicExtendedCacheTtl: false,
    cachingAtDepth: 5,
    embeddingBaseUrl: "",
    embeddingConnectionId: null,
    openrouterProvider: null,
    imageGenerationSource: null,
    comfyuiWorkflow: null,
    imageService: null,
    imageEndpointId: null,
    imagePromptInstructions: null,
    imageGenerationQuality: "auto" as const,
    videoGenerationSource: null,
    videoService: null,
    promptPresetId: null,
    maxTokensOverride: null,
    maxParallelJobs: 1,
    treatAsLocalEndpoint: false,
    claudeFastMode: false,
  };
  await connections.create({ ...connectionDefaults, name: "Random without embeddings", embeddingModel: "" });
  const firstEligible = await connections.create({
    ...connectionDefaults,
    name: "Random embeddings A",
    embeddingModel: "text-embedding-3-small",
  });
  const secondEligible = await connections.create({
    ...connectionDefaults,
    name: "Random embeddings B",
    embeddingModel: "text-embedding-3-small",
  });
  assert.ok(firstEligible && secondEligible, "the deterministic random-pool fixture creates two eligible sources");
  const expectedSource = [firstEligible, secondEligible].sort((a, b) => a.id.localeCompare(b.id))[0]!;

  const randomPoolSource = await resolveMemoryRecallEmbeddingSource(db, { connectionId: "random" });
  assert.match(
    randomPoolSource?.label ?? "",
    new RegExp(`${expectedSource.name} \\(text-embedding-3-small\\)`, "u"),
    "random chats deterministically resolve the first embedding-capable pool member by ID",
  );

  // A chat's native JSONL export carries its Memory Recall chunks as text, and the import stores them as the chat's
  // own and has this install's embedder (the default connection's, here a local stub) make their vectors, so recall
  // works from the first reply. The chunker then carries on after the last imported chunk.
  let embedderWorks = true;
  let failedEmbeddings = 0;
  const embedder = await startFakeProvider((_request, response, raw) => {
    const input = JSON.parse(raw).input as string[];
    if (!embedderWorks) failedEmbeddings++;
    response.setHeader("content-type", "application/json");
    response.end(
      JSON.stringify({
        data: embedderWorks
          ? input.map((text, index) => ({ index, embedding: text.includes("lighthouse") ? [1, 0] : [0, 1] }))
          : [],
      }),
    );
  });
  const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
  const app = requireServer("fastify")();
  try {
    await connections.create({
      ...connectionDefaults,
      name: "Default with embeddings",
      provider: "custom",
      baseUrl: `${embedder.origin}/v1`,
      isDefault: true,
      useForRandom: false,
      embeddingModel: "fixture",
    });
    const installSource = await resolveMemoryRecallEmbeddingSource(db, {});
    assert.ok(installSource, "the default connection embeds");
    const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
    const { importSTChat } = await import("../../../packages/server/src/services/import/st-chat.importer.js");
    const chatsStorage = createChatsStorage(db);
    app.decorate("db", db);
    await app.register(chatsRoutes, { prefix: "/api/chats" });
    const names = { userName: "User", characterNames: {} };
    const at = (second: number) => `2026-08-11T09:00:${String(second).padStart(2, "0")}.000Z`;
    const source = (await chatsStorage.create({ name: "Lighthouse", mode: "conversation", characterIds: [] }))!;
    await chatsStorage.createMessagesBatch(
      source.id,
      Array.from({ length: 12 }, (_, index) => ({
        role: index % 2 ? ("assistant" as const) : ("user" as const),
        characterId: null,
        content: index < 5 ? `The lighthouse turn ${index}` : `Harbor turn ${index}`,
        createdAt: at(index),
      })),
    );
    await chunkAndEmbedMessages(db, source.id, names, {
      embeddingSource: {
        spaceId: "test:source-install",
        label: "source install",
        async embed(texts) {
          return texts.map(() => [0.5, 0.5]);
        },
      },
    });
    await db.insert(memoryChunks).values({
      id: "foreign-memory",
      chatId: source.id,
      sourceChatId: "other-chat",
      content: "A lighthouse memory imported from another chat",
      embedding: JSON.stringify([0.5, 0.5]),
      embeddingSpaceId: "test:source-install",
      messageCount: 5,
      firstMessageAt: "2026-08-01T00:00:00.000Z",
      lastMessageAt: "2026-08-01T00:00:04.000Z",
      createdAt: "2026-08-01T00:00:05.000Z",
    });

    const exported = await app.inject({ method: "GET", url: `/api/chats/${source.id}/export?format=jsonl` });
    assert.equal(exported.statusCode, 200, exported.body);
    const file: string = exported.body;
    const [headerLine, ...messageLines] = file.split("\n");
    const carried = JSON.parse(headerLine!).chat_metadata.marinara_metadata.memoryRecallChunks;
    assert.deepEqual(
      carried.map((chunk: Record<string, unknown>) => [chunk.firstMessageAt, chunk.lastMessageAt, chunk.sourceChatId]),
      [
        ["2026-08-01T00:00:00.000Z", "2026-08-01T00:00:04.000Z", "other-chat"],
        [at(0), at(4), undefined],
        [at(5), at(9), undefined],
      ],
      "the export carries the chat's chunks in story order, and marks the one it imported",
    );
    assert.ok(
      carried.every((chunk: Record<string, unknown>) => !("embedding" in chunk) && !("embeddingSpaceId" in chunk)),
      "the file carries no vectors",
    );
    const firstId = JSON.parse(messageLines[0]!).marinara_message_id;
    const lastId = JSON.parse(messageLines.at(-1)!).marinara_message_id;
    const excerpt = await app.inject({
      method: "GET",
      url: `/api/chats/${source.id}/export?format=jsonl&startMessageId=${firstId}&endMessageId=${lastId}`,
    });
    assert.equal(
      JSON.parse(excerpt.body.split("\n")[0]!).chat_metadata.marinara_metadata.memoryRecallChunks,
      undefined,
      "an excerpt leaves the chunks out",
    );

    const stored = async (chatId: string) =>
      (await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, chatId))).sort((left, right) =>
        left.firstMessageAt.localeCompare(right.firstMessageAt),
      );
    const imported = async (content: string) => {
      const result = await importSTChat(content, db);
      assert.ok("chatId" in result && result.chatId, JSON.stringify(result));
      return result.chatId;
    };
    const embedded = async (chatId: string) => {
      for (let attempt = 0; attempt < 100 && (await stored(chatId)).some((chunk) => !chunk.embedding); attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      return stored(chatId);
    };

    const copyId = await imported(file);
    const copyMessages = await chatsStorage.listMessages(copyId);
    assert.deepEqual(
      copyMessages.map((message) => message.createdAt),
      Array.from({ length: 12 }, (_, index) => at(index)),
      "imported messages keep the times the chunks name",
    );
    const copy = await embedded(copyId);
    assert.deepEqual(
      copy.map((chunk) => [chunk.firstMessageAt, chunk.lastMessageAt, chunk.sourceChatId]),
      [
        ["2026-08-01T00:00:00.000Z", "2026-08-01T00:00:04.000Z", "other-chat"],
        [at(0), at(4), null],
        [at(5), at(9), null],
      ],
      "the chat's own chunks come back as its own; the imported one keeps its source",
    );
    assert.ok(
      copy.every((chunk) => chunk.embedding && chunk.embeddingSpaceId === installSource.spaceId),
      "this install's embedder made every vector",
    );
    assert.equal(JSON.parse((await chatsStorage.getById(copyId))!.metadata).memoryRecallChunks, undefined);
    const recalled = await recallMemories(db, "the lighthouse", [copyId], { embeddingSource: installSource });
    assert.deepEqual(
      recalled.map((memory) => memory.imported).sort(),
      [false, true],
      "recall finds the reimported chunks before any reply",
    );
    for (let index = 12; index < 15; index++) {
      await chatsStorage.createMessage({ chatId: copyId, role: "user", content: `New turn ${index}` });
    }
    await chunkAndEmbedMessages(db, copyId, names, { embeddingSource: installSource });
    const continued = (await stored(copyId)).filter((chunk) => !chunk.sourceChatId);
    assert.deepEqual(
      continued.map((chunk) => chunk.firstMessageAt),
      [at(0), at(5), at(10)],
      "the chunker carries on after the last imported chunk, with no duplicate and no gap",
    );

    // Without an embedder at import the chunks wait; the chunker embeds them before reading its cursor.
    embedderWorks = false;
    const waitingId = await imported(file);
    for (let attempt = 0; attempt < 100 && failedEmbeddings === 0; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.ok(failedEmbeddings > 0, "the import tried to embed its chunks");
    embedderWorks = true;
    // The chunk it imported from another chat waits as well; while the embedder rejects it, the chat's own go on.
    const warned: unknown[][] = [];
    const priorWarn = logger.warn;
    logger.warn = ((...args: unknown[]) => warned.push(args)) as typeof logger.warn;
    try {
      await chunkAndEmbedMessages(db, waitingId, names, {
        embeddingSource: {
          ...installSource,
          async embed(texts, signal, inputType) {
            if (texts.some((text) => text.includes("another chat"))) throw new Error("FOREIGN_CHUNK_REJECTED");
            return installSource.embed(texts, signal, inputType);
          },
        },
      });
    } finally {
      logger.warn = priorWarn;
    }
    const waiting = (await stored(waitingId)).filter((chunk) => !chunk.sourceChatId);
    assert.deepEqual(
      waiting.map((chunk) => [chunk.firstMessageAt, Boolean(chunk.embedding)]),
      [
        [at(0), true],
        [at(5), true],
      ],
      "the chunker embeds the waiting chunks instead of chunking their messages again",
    );
    await chunkAndEmbedMessages(db, waitingId, names, { embeddingSource: installSource });
    const foreign = (await stored(waitingId)).find((chunk) => chunk.sourceChatId);
    assert.equal(
      foreign?.embeddingSpaceId,
      installSource.spaceId,
      "the chunk from another chat gets its vector once the embedder takes it",
    );
    assert.deepEqual(
      (await recallMemories(db, "the lighthouse", [waitingId], { embeddingSource: installSource }))
        .map((memory) => memory.imported)
        .sort(),
      [false, true],
    );
    assert.ok(
      warned.some(([error]) => error instanceof Error && error.message === "FOREIGN_CHUNK_REJECTED"),
      "the rejected chunk is logged, not thrown",
    );

    // A file from before chunks were exported imports as it did; a chunk of the chat's own that does not check out
    // brings back none of its own, which the chunker makes again from the messages.
    const header = JSON.parse(headerLine!);
    delete header.chat_metadata.marinara_metadata.memoryRecallChunks;
    assert.deepEqual(await stored(await imported([JSON.stringify(header), ...messageLines].join("\n"))), []);
    header.chat_metadata.marinara_metadata.memoryRecallChunks = carried.map(
      (chunk: Record<string, unknown>, index: number) => (index === 2 ? { ...chunk, messageCount: -1 } : chunk),
    );
    const partial = await embedded(await imported([JSON.stringify(header), ...messageLines].join("\n")));
    assert.deepEqual(
      partial.map((chunk) => chunk.sourceChatId),
      ["other-chat"],
    );

    // Change speaker while the embedder works (#11891): the chunk prepared under the earlier name is not saved.
    const spoken = (await chatsStorage.create({ name: "Speakers", mode: "roleplay", characterIds: ["bea", "cal"] }))!;
    await chatsStorage.createMessagesBatch(
      spoken.id,
      Array.from({ length: 5 }, (_, index) => ({
        role: "assistant" as const,
        characterId: "bea",
        content: `Turn ${index}`,
        createdAt: at(index),
      })),
    );
    const [firstLine] = await chatsStorage.listMessages(spoken.id);
    let speakerChanged = false;
    await chunkAndEmbedMessages(
      db,
      spoken.id,
      { userName: "User", characterNames: { bea: "Bea" } },
      {
        embeddingSource: {
          ...installSource,
          async embed(texts) {
            if (!speakerChanged) await chatsStorage.setMessageSpeaker(firstLine!.id, null);
            speakerChanged = true;
            return texts.map(() => [0, 1]);
          },
        },
      },
    );
    assert.deepEqual(
      (await stored(spoken.id)).map((chunk) => chunk.content.split("\n\n").slice(0, 2)),
      [["Narrator: Turn 0", "Bea: Turn 1"]],
      "the chunk names the speaker the message has now",
    );
  } finally {
    await app.close();
    await embedder.close();
  }
} finally {
  await db._fileStore.close();
  rmSync(dir, { recursive: true, force: true });
}

// #10197: by default ONNX Runtime pins a spinning thread to every core, so the embeddings made after each reply could
// hold every core of a small board. The local embedder asks for at most half the cores, with idle threads asleep. A
// stand-in model (unless one is already downloaded) and a stub session: no network, no inference. The embedder runs in
// a process of its own (#11698), which starts with this one's Node arguments, so the stub is loaded there with
// --import and writes down the options it was asked for. The stand-in goes
// only into a throwaway data folder, as scripts/run-regressions.mjs gives each file: an interrupted run would leave an
// empty model behind, and the embedder never downloads over it.
const modelDir = join(DATA_DIR, "models", "Xenova", "all-MiniLM-L6-v2");
if (!existsSync(modelDir) && !DATA_DIR.startsWith(tmpdir())) {
  console.log("Skipped the ONNX Runtime thread check: run it through scripts/run-regressions.mjs.");
} else {
  type SessionOptions = {
    intraOpNumThreads?: number;
    extra?: { session?: { intra_op?: { allow_spinning?: string } } };
  };
  const standIn = !existsSync(modelDir);
  if (standIn) {
    const model = { type: "WordLevel", vocab: { "[UNK]": 0 }, unk_token: "[UNK]" };
    const tokenizer = {
      model,
      normalizer: null,
      pre_tokenizer: null,
      post_processor: null,
      decoder: null,
      added_tokens: [],
    };
    const files = {
      "config.json": { model_type: "bert" },
      "tokenizer_config.json": { tokenizer_class: "BertTokenizer" },
      "tokenizer.json": tokenizer,
    };
    mkdirSync(join(modelDir, "onnx"), { recursive: true });
    for (const [name, json] of Object.entries(files)) writeFileSync(join(modelDir, name), JSON.stringify(json));
    writeFileSync(join(modelDir, "onnx", "model_quantized.onnx"), "");
  }
  const stubDir = mkdtempSync(join(tmpdir(), "marinara-onnx-stub-"));
  const asked = join(stubDir, "sessions.jsonl");
  const stub = join(stubDir, "stub.mjs");
  writeFileSync(
    stub,
    `import { appendFileSync } from "node:fs";
import { createRequire } from "node:module";
const server = ${JSON.stringify(new URL("../../../packages/server/package.json", import.meta.url).href)};
createRequire(server)("onnxruntime-node").InferenceSession.create = async (_model, options) => {
  appendFileSync(${JSON.stringify(asked)}, JSON.stringify(options) + "\\n");
  throw new Error("stub session");
};
`,
    "utf8",
  );
  process.execArgv.push("--import", pathToFileURL(stub).href);
  const priorWarn = logger.warn;
  logger.warn = (() => undefined) as typeof logger.warn;
  try {
    assert.equal(await localEmbed(["memory chunk"]), null, "the stub session never embeds");
    const sessions = readFileSync(asked, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as SessionOptions);
    assert.equal(sessions.length, 1, "the local embedder opens one ONNX Runtime session");
    const threads = sessions[0]!.intraOpNumThreads ?? 0;
    assert.ok(
      threads >= 1 && threads <= Math.max(1, Math.floor(availableParallelism() / 2)),
      `the local embedder uses at most half the cores (asked for ${threads || "all"} of ${availableParallelism()})`,
    );
    assert.equal(sessions[0]!.extra?.session?.intra_op?.allow_spinning, "0", "idle ONNX threads sleep, not spin");
  } finally {
    process.execArgv.splice(-2);
    logger.warn = priorWarn;
    rmSync(stubDir, { recursive: true, force: true });
    if (standIn) rmSync(modelDir, { recursive: true, force: true });
  }
}

console.log("Memory Recall re-vectorization regression checks passed.");
