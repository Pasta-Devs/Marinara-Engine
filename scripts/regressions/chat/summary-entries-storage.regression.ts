// Chat summary entries live in their own table, one row per entry, not in the chat row's metadata (#10629).
// Every metadata writer leaves them alone unless it carries them, reads get them back unchanged, and the startup
// move takes entries still in a chat row (an older build's, after a downgrade) into the table, merged by entry id.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-summary-entries-storage-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { FILE_BACKED_TABLES, encodeShardKey } = await import("../../../packages/server/src/db/file-backed-store.js");
const { chats: chatsTable } = await import("../../../packages/server/src/db/schema/index.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { chatPresetsRoutes } = await import("../../../packages/server/src/routes/chat-presets.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createChatPresetsStorage } =
  await import("../../../packages/server/src/services/storage/chat-presets.storage.js");
const { createCapabilityPersistenceHost } =
  await import("../../../packages/server/src/services/capability-packages/capability-persistence.service.js");
const { moveSummaryEntriesOutOfChatRows } =
  await import("../../../packages/server/src/db/summary-entries-migration.js");
const db = await getDB();
const chats = createChatsStorage(db);
const presets = createChatPresetsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });
await app.register(chatPresetsRoutes, { prefix: "/api/chat-presets" });

type Entry = Record<string, unknown> & { id: string };
const entry = (id: string, messageIds: string[], extra: Record<string, unknown> = {}): Entry => ({
  id,
  kind: "rolling",
  origin: "manual",
  title: `Entry ${id}`,
  content: `What happened in ${id}.`,
  enabled: true,
  messageIds,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  ...extra,
});
const storedRow = async (chatId: string) => {
  const [row] = await db.select().from(chatsTable).where(eq(chatsTable.id, chatId));
  assert(row);
  return { raw: row.metadata as string, metadata: JSON.parse(row.metadata as string) as Record<string, unknown> };
};
const assertRowHoldsNoEntries = async (chatId: string, step: string) => {
  const { metadata } = await storedRow(chatId);
  assert.equal(Object.hasOwn(metadata, "summaryEntries"), false, `${step}: the chat row keeps no summary entries`);
};
const ids = async (chatId: string) => ((await chats.getSummaryEntries(chatId)) as Entry[]).map((item) => item.id);
const getChat = async (chatId: string) => {
  const response = await app.inject({ method: "GET", url: `/api/chats/${chatId}` });
  assert.equal(response.statusCode, 200, response.body);
  return response.json() as { metadata: Record<string, unknown> };
};
const patchMetadata = async (chatId: string, payload: Record<string, unknown>) => {
  const response = await app.inject({ method: "PATCH", url: `/api/chats/${chatId}/metadata`, payload });
  assert.equal(response.statusCode, 200, response.body);
  return response.json() as { metadata: Record<string, unknown> };
};
const createChat = async () => {
  const chat = await chats.create({ name: "Summaries", mode: "roleplay", characterIds: [] });
  assert(chat);
  const messageIds: string[] = [];
  for (let turn = 1; turn <= 6; turn++) {
    const message = await chats.createMessage({
      chatId: chat.id,
      role: turn % 2 ? "user" : "assistant",
      characterId: null,
      content: `Turn ${turn}.`,
    });
    assert(message);
    messageIds.push(message.id);
  }
  return { chatId: chat.id, messageIds };
};

try {
  // ── Writes: a save carrying entries stores them as rows, losslessly, and keeps the compiled summary in the row ──
  const { chatId, messageIds } = await createChat();
  const seeded = [
    // Unknown fields and their order survive the round trip.
    entry("a", messageIds.slice(0, 2), { futureField: { nested: [1, 2] } }),
    entry("b", messageIds.slice(2, 4)),
    entry("c", [], { enabled: false }),
  ];
  await chats.patchMetadata(chatId, { summary: "Compiled summary.", summaryEntries: seeded });
  await assertRowHoldsNoEntries(chatId, "object patch");
  assert.equal((await storedRow(chatId)).metadata.summary, "Compiled summary.", "the compiled summary stays");
  assert.deepEqual(await chats.getSummaryEntries(chatId), seeded, "entries come back unchanged");
  assert.equal(
    JSON.stringify(await chats.getSummaryEntries(chatId)),
    JSON.stringify(seeded),
    "entries come back with the same key order",
  );
  assert.deepEqual((await getChat(chatId)).metadata.summaryEntries, seeded, "GET /chats/:id carries the entries");

  // ── An absent key never deletes rows; null clears them ──
  const before = await ids(chatId);
  await chats.updateMetadata(chatId, { ...(await storedRow(chatId)).metadata, tags: ["whole-write"] });
  assert.deepEqual(await ids(chatId), before, "a whole metadata write without the key keeps the entries");
  await chats.patchMetadata(chatId, (current) => ({ tags: [...(current.tags as string[]), "updater"] }));
  assert.deepEqual(await ids(chatId), before, "an updater that leaves the key out keeps the entries");
  await assert.rejects(
    chats.patchMetadata(chatId, (current) => ({ summaryEntries: current.summaryEntries ?? [] })),
    /withSummaryEntries/,
    "an updater cannot rebuild entries it never saw",
  );
  assert.deepEqual(await ids(chatId), before, "the refused updater wrote nothing");
  await chats.patchMetadata(
    chatId,
    (current) => {
      assert.deepEqual(current.summaryEntries, seeded, "an updater that asks for the entries gets them");
      return { summaryEntries: [...(current.summaryEntries as Entry[]), entry("d", [])] };
    },
    { withSummaryEntries: true },
  );
  assert.deepEqual(await ids(chatId), ["a", "b", "c", "d"], "an updater that asks for the entries can add one");

  // ── Every metadata route keeps the entries; settings replies leave the key out instead of saying "none" ──
  const unrelated = await patchMetadata(chatId, { tags: ["route"] });
  assert.equal(Object.hasOwn(unrelated.metadata, "summaryEntries"), false, "a settings reply leaves the key out");
  assert.deepEqual(await ids(chatId), ["a", "b", "c", "d"], "a settings save keeps the entries");
  const hidden = await patchMetadata(chatId, { hideSummarisedMessages: true, summaryTailMessages: 0 });
  assert.deepEqual(
    (hidden.metadata.summaryEntries as Entry[]).map((item) => item.id),
    ["a", "b", "c", "d"],
    "hiding summarised messages keeps every entry and its reply carries them",
  );
  await assertRowHoldsNoEntries(chatId, "hide toggle");
  const edited = await patchMetadata(chatId, { summaryEntries: [entry("e", [])] });
  assert.deepEqual(
    (edited.metadata.summaryEntries as Entry[]).map((item) => item.id),
    ["e"],
    "a save that carries entries replaces them, and its reply carries them",
  );
  await chats.patchMetadata(chatId, { summaryEntries: seeded, hideSummarisedMessages: false });

  // A profile that turns hiding on reads the real entries, never one made up from the compiled summary.
  const profile = await presets.create({
    name: "Hides summaries",
    mode: "roleplay",
    settings: { metadata: { hideSummarisedMessages: true } },
  });
  assert(profile);
  const applied = await app.inject({ method: "POST", url: `/api/chat-presets/${profile.id}/apply/${chatId}` });
  assert.equal(applied.statusCode, 200, applied.body);
  assert.deepEqual(await ids(chatId), ["a", "b", "c"], "applying a profile keeps the same entries, none made up");
  await assertRowHoldsNoEntries(chatId, "profile apply");

  // The Summaries panel's own route works on the rows.
  const toggled = await app.inject({
    method: "PATCH",
    url: `/api/chats/${chatId}/summary-entries`,
    payload: { operation: "reorder", entryIds: ["c", "b", "a"] },
  });
  assert.equal(toggled.statusCode, 200, toggled.body);
  assert.deepEqual(await ids(chatId), ["c", "b", "a"], "a reorder keeps the new order");
  await assertRowHoldsNoEntries(chatId, "summary route");

  // ── Packages: chat records carry the entries; a whole-blob write never stores them in the row ──
  const host = createCapabilityPersistenceHost(db);
  const packageMetadata = (record: { metadata: unknown } | null | undefined) => {
    assert(record && typeof record.metadata === "string");
    return JSON.parse(record.metadata) as Record<string, unknown>;
  };
  const expected = await chats.getSummaryEntries(chatId);
  const record = packageMetadata(await host.getChat(chatId));
  assert.deepEqual(record.summaryEntries, expected, "getChat carries the entries");
  assert.equal(record.summary, (await storedRow(chatId)).metadata.summary, "and the rest of the metadata");
  assert.deepEqual(
    packageMetadata((await host.listChats()).find((item) => item.id === chatId)).summaryEntries,
    expected,
    "listChats carries the entries",
  );
  const bare = await createChat();
  assert.equal(
    Object.hasOwn(packageMetadata(await host.getChat(bare.chatId)), "summaryEntries"),
    false,
    "a chat without entries gets no key, as before",
  );
  // hierarchical-maps reads a chat and writes its whole metadata back with its own key added.
  await host.updateChatMetadata({
    chatId,
    metadata: { ...record, packageKey: 1 },
    updatedAt: new Date().toISOString(),
  });
  await assertRowHoldsNoEntries(chatId, "package metadata write");
  assert.equal((await storedRow(chatId)).metadata.packageKey, 1, "the package's own key is stored");
  assert.deepEqual(await ids(chatId), ["c", "b", "a"], "a package's read-modify-write keeps the entries");
  const { summaryEntries: _omitted, ...withoutEntries } = record;
  await host.updateChatActivity({
    chatId,
    lastMessageAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    metadata: { ...withoutEntries, packageKey: 2 },
  });
  assert.deepEqual(await ids(chatId), ["c", "b", "a"], "a package write without the key leaves the entries alone");
  await host.updateChatMetadata({
    chatId,
    metadata: { ...record, summaryEntries: expected.slice(1) },
    updatedAt: new Date().toISOString(),
  });
  assert.deepEqual(await ids(chatId), ["b", "a"], "a package write that carries entries replaces them");
  await assertRowHoldsNoEntries(chatId, "package activity write");

  // ── The full chat list keeps the entries; the app's slim list leaves them out ──
  type ListedChat = { id: string; metadata: Record<string, unknown> };
  const listedChat = async (url: string) => {
    const response = await app.inject({ method: "GET", url });
    assert.equal(response.statusCode, 200, response.body);
    const found = (response.json() as ListedChat[]).find((item) => item.id === chatId);
    assert(found, `${url} lists the chat`);
    return found;
  };
  assert.deepEqual(
    (await listedChat("/api/chats")).metadata.summaryEntries,
    await chats.getSummaryEntries(chatId),
    "the full chat list keeps the entries",
  );
  assert.equal(
    Object.hasOwn((await listedChat("/api/chats?view=list")).metadata, "summaryEntries"),
    false,
    "?view=list leaves them out",
  );

  // ── Startup move: entries left in a chat row go to the table; an id in both takes the row's newer copy ──
  const legacy = await createChat();
  const legacyEntries = [entry("x", legacy.messageIds.slice(0, 1)), entry("y", [])];
  await db
    .update(chatsTable)
    .set({ metadata: JSON.stringify({ summary: "Old build.", summaryEntries: legacyEntries }) })
    .where(eq(chatsTable.id, legacy.chatId));
  assert.equal(
    Object.hasOwn((await storedRow(legacy.chatId)).metadata, "summaryEntries"),
    true,
    "control: the old build's row holds its entries",
  );
  assert.deepEqual(await chats.getSummaryEntries(legacy.chatId), [], "control: no rows yet");
  assert.deepEqual(
    await chats.getSummaryEntries(legacy.chatId, (await storedRow(legacy.chatId)).raw),
    legacyEntries,
    "a read before the move still sees the row's entries",
  );

  const downgraded = await createChat();
  await chats.patchMetadata(downgraded.chatId, { summaryEntries: [entry("p", []), entry("q", [])] });
  await db
    .update(chatsTable)
    .set({
      metadata: JSON.stringify({ summaryEntries: [entry("q", [], { content: "Newer q." }), entry("r", [])] }),
    })
    .where(eq(chatsTable.id, downgraded.chatId));

  assert.deepEqual(
    (packageMetadata(await host.getChat(downgraded.chatId)).summaryEntries as Entry[]).map((item) => item.id),
    ["p", "q", "r"],
    "a package reading a row that still holds entries gets them merged with the rows",
  );

  const firstMove = await moveSummaryEntriesOutOfChatRows(db);
  assert.deepEqual(firstMove, { moved: 2, failed: 0 }, "the move takes both chats whose rows hold entries");
  assert.deepEqual(await chats.getSummaryEntries(legacy.chatId), legacyEntries, "the old build's entries moved");
  assert.equal((await storedRow(legacy.chatId)).metadata.summary, "Old build.", "the compiled summary stays");
  await assertRowHoldsNoEntries(legacy.chatId, "startup move");
  const merged = (await chats.getSummaryEntries(downgraded.chatId)) as Entry[];
  assert.deepEqual(
    merged.map((item) => [item.id, item.content]),
    [
      ["p", "What happened in p."],
      ["q", "Newer q."],
      ["r", "What happened in r."],
    ],
    "rows and a downgraded build's entries merge by id, the row's copy winning",
  );
  await assertRowHoldsNoEntries(downgraded.chatId, "merge");
  assert.deepEqual(await moveSummaryEntriesOutOfChatRows(db), { moved: 0, failed: 0 }, "a second run moves nothing");

  // ── A move cut short (rows on disk, chat row not yet) runs again without adding anything twice ──
  assert(
    FILE_BACKED_TABLES.indexOf("chat_summary_entries") < FILE_BACKED_TABLES.indexOf("chats"),
    "saves write the summary entries before the chat rows that no longer hold them",
  );
  const torn = await createChat();
  const tornEntries = [entry("t", []), { kind: "rolling", content: "An entry from before ids." }];
  await chats.replaceSummaryEntries(torn.chatId, tornEntries);
  await db
    .update(chatsTable)
    .set({ metadata: JSON.stringify({ summaryEntries: tornEntries }) })
    .where(eq(chatsTable.id, torn.chatId));
  assert.deepEqual(
    await moveSummaryEntriesOutOfChatRows(db),
    { moved: 1, failed: 0 },
    "the cut-short chat moves again",
  );
  assert.deepEqual(await chats.getSummaryEntries(torn.chatId), tornEntries, "nothing is added twice, ids or not");
  await assertRowHoldsNoEntries(torn.chatId, "resumed move");

  // ── The entries and the chat row are written together ──
  const raced = await createChat();
  await Promise.all([
    chats.updateMetadata(raced.chatId, { summaryEntries: [entry("a1", []), entry("a2", [])] }),
    chats.updateMetadata(raced.chatId, { summaryEntries: [entry("b1", [])] }),
  ]);
  const racedIds = (await ids(raced.chatId)).join(",");
  assert(["a1,a2", "b1"].includes(racedIds), `two writers at once leave one list, not both (got ${racedIds})`);

  await assert.rejects(
    chats.writeRowWithSummaryEntries(raced.chatId, [entry("lost", [])], false, async () => {
      throw new Error("row write failed");
    }),
    /row write failed/,
  );
  assert.equal((await ids(raced.chatId)).join(","), racedIds, "a failed row write puts the old entries back");

  // A move never lands inside a flush: on disk, a chat row without the key has its entries next to it. The flush
  // first writes 200 other chats' entries, one file at a time; the move starts while it is busy with them.
  const busyChats: string[] = [];
  for (let index = 0; index < 200; index++) {
    const busy = await chats.create({ name: `Busy ${index}`, mode: "roleplay", characterIds: [] });
    assert(busy);
    await chats.replaceSummaryEntries(busy.id, [entry(`busy-${index}`, [])]);
    busyChats.push(busy.id);
  }
  const flushed = await createChat();
  await db
    .update(chatsTable)
    .set({ metadata: JSON.stringify({ summaryEntries: [entry("m", [])] }) })
    .where(eq(chatsTable.id, flushed.chatId));
  const shardFile = (table: string, chatId: string) =>
    join(db._fileStore.rootDir, "tables", table, `${encodeShardKey(chatId)}.json`);
  const onDisk = () => {
    const file = shardFile("chats", flushed.chatId);
    const row = existsSync(file)
      ? (JSON.parse(readFileSync(file, "utf8")) as Array<Record<string, unknown>>).find(
          (item) => item.id === flushed.chatId,
        )
      : undefined;
    assert(row, "the chat row is on disk");
    const entries = shardFile("chat_summary_entries", flushed.chatId);
    return {
      rowHoldsEntries: Object.hasOwn(JSON.parse(row.metadata as string), "summaryEntries"),
      entryRows: existsSync(entries) ? (JSON.parse(readFileSync(entries, "utf8")) as unknown[]).length : 0,
    };
  };
  assert.equal(existsSync(shardFile("chat_summary_entries", busyChats[0]!)), false, "control: nothing saved yet");
  const flushing = db._fileStore.flush();
  while (!existsSync(shardFile("chat_summary_entries", busyChats[0]!))) {
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(
    existsSync(shardFile("chat_summary_entries", busyChats.at(-1)!)),
    false,
    "control: the flush is mid-way",
  );
  await chats.patchMetadata(flushed.chatId, {});
  await flushing;
  const during = onDisk();
  assert(during.rowHoldsEntries || during.entryRows === 1, "a flush never saves the slim row without its entries");
  await db._fileStore.flush();
  assert.deepEqual(onDisk(), { rowHoldsEntries: false, entryRows: 1 }, "the next flush saves the move whole");

  // ── Deleting a chat removes its entries ──
  await chats.remove(chatId);
  assert.deepEqual(await chats.getSummaryEntries(chatId), [], "a deleted chat leaves no entries behind");

  console.log("summary entries storage regression passed");
} finally {
  await app.close();
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
