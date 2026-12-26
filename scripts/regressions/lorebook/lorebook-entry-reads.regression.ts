// Reading lorebook entries. The store holds a stored vector as packed numbers, and a read must hand out the numbers
// in the saved text without writing that text out again. One reply reads its active entries once: the scan uses the
// list the reply has already read, and reads again when the filters differ or a lorebook changed in between.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { type RegressionCase, runNamedCases } from "../fixtures/named-cases.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("lorebook-entry-reads");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { lorebookEntries } = await import("../../../packages/server/src/db/schema/index.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");

/** No other list of numbers in this file has this length, so a vector is known by it. */
const DIMENSIONS = 37;
const vectorText = (seed: number) =>
  JSON.stringify(Array.from({ length: DIMENSIONS }, (_, index) => Math.fround(Math.sin(seed * 100 + index))));

/**
 * What `run` does with stored vectors: how often one is written out as text or read back from it, and how often one
 * is copied out of the store, which each read of an entry does once.
 */
async function countVectorWork(run: () => Promise<unknown>) {
  const { stringify, parse } = JSON;
  const from = Array.from;
  const work = { text: 0, copies: 0 };
  const isVector = (value: unknown) => Array.isArray(value) && value.length === DIMENSIONS;
  JSON.stringify = ((...args: Parameters<typeof stringify>) => {
    if (isVector(args[0])) work.text += 1;
    return stringify(...args);
  }) as typeof stringify;
  JSON.parse = ((...args: Parameters<typeof parse>) => {
    const value = parse(...args);
    if (isVector(value)) work.text += 1;
    return value;
  }) as typeof parse;
  Array.from = ((...args: Parameters<typeof from>) => {
    if ((args[0] as unknown) instanceof Float64Array && args[0].length === DIMENSIONS) work.copies += 1;
    return from(...args);
  }) as typeof from;
  try {
    await run();
  } finally {
    Object.assign(JSON, { stringify, parse });
    Array.from = from;
  }
  return work;
}

const prompts: string[] = [];
const provider = await startFakeProvider((_request, response, raw) => {
  prompts.push(raw);
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "The tide turns." }, finish_reason: null }] })}\n\n` +
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});
const db = await getDB();
const chats = createChatsStorage(db);
const lorebooks = createLorebooksStorage(db);
const presets = createPromptsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });

const book = (await lorebooks.create({ name: "Harbor", excludeFromVectorization: false }))!;
const addEntry = async (name: string, order: number, embedding: string | null) => {
  const entry = (await lorebooks.createEntry({
    lorebookId: book.id,
    name,
    content: `LORE_${name}`,
    keys: ["harbor"],
    order,
  }))!;
  // Put in as a whole row, as a restart loads it: the store packs a vector when it takes in a row, not when a later
  // save changes the column.
  const byId = eq(lorebookEntries.id, entry.id);
  const [row] = await db.select().from(lorebookEntries).where(byId);
  await db.delete(lorebookEntries).where(byId);
  await db.insert(lorebookEntries).values({ ...row!, embedding, embeddingSpaceId: embedding && "made-up" });
  return entry.id;
};
// The third text is not how JSON.stringify writes its numbers, so the store keeps it as text.
const saved: Array<[string, string | null]> = [
  ["PACKED", vectorText(1)],
  ["PLAIN", null],
  ["AS_TEXT", "[1.0, 2.50, -0]"],
  ["ALSO_PACKED", vectorText(2)],
];
const ids: string[] = [];
for (const [index, [name, embedding]] of saved.entries()) ids.push(await addEntry(name, index, embedding));
const filters = { chatId: "chat", characterIds: [], personaId: null, activeLorebookIds: [book.id] };

const connection = (await createConnectionsStorage(db).create({
  name: "Local entry reads fixture",
  provider: "custom",
  baseUrl: `${provider.origin}/v1`,
  model: "fixture",
  apiKey: "fixture",
  maxContext: 32768,
}))!;
const preset = (await presets.create({ name: "Lore preset", parameters: { maxTokens: 256, maxContext: 8192 } }))!;
await presets.createSection({
  presetId: preset.id,
  identifier: "lore",
  name: "Lore",
  isMarker: true,
  markerConfig: { type: "world_info_before" },
});
await presets.createSection({
  presetId: preset.id,
  identifier: "history",
  name: "History",
  isMarker: true,
  markerConfig: { type: "chat_history" },
});

const reply = async (mode: "roleplay" | "conversation" | "game", promptPresetId: string | null) => {
  const chat = (await chats.create({
    name: mode,
    mode,
    characterIds: [],
    connectionId: connection.id,
    promptPresetId,
  }))!;
  await chats.patchMetadata(chat.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    activeLorebookIds: [book.id],
  });
  await chats.createMessage({ chatId: chat.id, role: "user", content: "We reach the harbor." });
  prompts.length = 0;
  // A save waiting from the setup would write the vectors to disk as text during the reply.
  await db._fileStore.flush();
  return countVectorWork(async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, streaming: true },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.ok(!response.body.includes('"type":"error"'), response.body);
  });
};

const cases: RegressionCase[] = [
  {
    name: "every read of an entry gives the numbers in its saved text, as a list of its own",
    async run() {
      const expected = saved.map(([, text]) => (text === null ? null : (JSON.parse(text) as number[])));
      const reads: Record<string, () => Promise<unknown[]>> = {
        listEntries: () => lorebooks.listEntries(book.id),
        listEntriesByLorebooks: () => lorebooks.listEntriesByLorebooks([book.id]),
        listEligibleEntriesByIds: () => lorebooks.listEligibleEntriesByIds(ids),
        listActiveEntries: () => lorebooks.listActiveEntries(filters),
        getEntry: () => Promise.all(ids.map((id) => lorebooks.getEntry(id))),
      };
      const entries = (await reads.listEntries!()) as Array<Record<string, unknown>>;
      assert.deepEqual(
        entries.map((entry) => entry.name),
        saved.map(([name]) => name),
      );
      for (const [name, read] of Object.entries(reads)) {
        const first = (await read()) as Array<{ embedding: number[] | null }>;
        assert.deepEqual(
          first.map((entry) => entry.embedding),
          expected,
          name,
        );
        assert.ok(first[0]!.embedding instanceof Array, `${name} gives a plain list`);
        assert.deepEqual(first, entries, `${name} gives the same entries`);
        // The store keeps its own numbers: writing to a list that was read changes nothing in it.
        first[0]!.embedding![0] = 99;
        assert.deepEqual(((await read()) as typeof first)[0]!.embedding, expected[0], name);
      }
      // A read that does not ask for packed vectors, a backup's for one, still gets the saved text.
      const rows = (await db.select().from(lorebookEntries).orderBy(lorebookEntries.order)) as Array<{
        embedding: string | null;
      }>;
      assert.deepEqual(
        rows.map((row) => row.embedding),
        saved.map(([, text]) => text),
      );
    },
  },
  {
    name: "a request's list of active entries is read again once anything it depends on has changed",
    async run() {
      const read = {};
      const names = async (used = filters) =>
        (await lorebooks.listActiveEntries(used, read)).map((entry) => (entry as unknown as { name: string }).name);
      const all = saved.map(([name]) => name);
      const first = await lorebooks.listActiveEntries(filters, read);
      assert.equal(
        await lorebooks.listActiveEntries({ ...filters }, read),
        first,
        "the same filters give the same list",
      );
      assert.notEqual(await lorebooks.listActiveEntries(filters, {}), first, "another request reads for itself");
      assert.deepEqual(await names({ ...filters, activeLorebookIds: [] }), [], "other filters are another list");
      assert.deepEqual(await names(), all);

      await lorebooks.updateEntry(ids[0]!, { enabled: false });
      assert.deepEqual(await names(), all.slice(1), "an entry turned off in between is gone");
      await lorebooks.updateEntry(ids[0]!, { enabled: true });
      assert.deepEqual(await names(), all, "and back once it is on again");

      const folder = (await lorebooks.createFolder(book.id, { name: "Closed", enabled: false } as never))!;
      await lorebooks.updateEntry(ids[1]!, { folderId: folder.id });
      assert.deepEqual(await names(), [all[0], ...all.slice(2)], "an entry moved into a folder that is off is gone");
      await lorebooks.updateFolder(folder.id, { enabled: true }, book.id);
      assert.deepEqual(await names(), all, "and back once the folder is on");
      await lorebooks.updateEntry(ids[1]!, { folderId: null });
      await lorebooks.removeFolder(folder.id, book.id);

      const linked = { ...filters, activeLorebookIds: [], characterIds: ["mira"] };
      assert.deepEqual(await names(linked), []);
      await lorebooks.update(book.id, { characterIds: ["mira"] });
      assert.deepEqual(await names(linked), all, "a book linked to the character in between is read");
      await lorebooks.update(book.id, { characterIds: [], enabled: false });
      assert.deepEqual(await names(), [], "a book turned off in between is not");
      await lorebooks.update(book.id, { enabled: true });
      assert.deepEqual(await names(), all);
    },
  },
  ...(
    [
      ["Roleplay with a preset", "roleplay", preset.id],
      ["Roleplay without a preset", "roleplay", null],
      ["Conversation", "conversation", null],
      ["Game", "game", null],
    ] as const
  ).map(([label, mode, presetId]) => ({
    name: `one reply reads its lorebook entries once, and no vector goes through text: ${label}`,
    async run() {
      const work = await reply(mode, presetId);
      for (const [name] of saved) assert.ok(prompts[0]?.includes(`LORE_${name}`), `${name} reaches the model`);
      assert.deepEqual(work, { text: 0, copies: 2 }, "each of the two packed vectors is copied out once");
    },
  })),
];

try {
  await runNamedCases(cases);
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
