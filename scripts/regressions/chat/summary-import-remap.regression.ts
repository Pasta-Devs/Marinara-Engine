// Chat Summary entries follow their messages through a Marinara export and import (#11135), also in a chat without
// Advanced Memory settings: the covered and hidden messages, the ranges and the automatic summary's last message point
// at the imported copies, and an entry whose messages are unchanged doesn't show "Messages changed".
import assert from "node:assert/strict";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("summary-import-remap");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { importSTChat, remapImportedChatSummary } =
  await import("../../../packages/server/src/services/import/st-chat.importer.js");
const { fingerprintSummaryMessages } =
  await import("../../../packages/server/src/services/generation/summary-source-fingerprint.js");

type StoredEntry = {
  id: string;
  title: string;
  content: string;
  origin: string;
  enabled: boolean;
  messageIds?: string[];
  hiddenMessageIds?: string[];
  rangeStartIndex?: number;
  rangeEndIndex?: number;
  sourceFingerprint?: string;
};

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });
await app.ready();
const chats = createChatsStorage(db);

const entriesOf = async (chatId: string) => {
  const entries = (await chats.getSummaryEntries(chatId, (await chats.getById(chatId))!.metadata)) as StoredEntry[];
  return new Map(entries.map((entry) => [entry.title, entry]));
};
const metadataOf = async (chatId: string) =>
  JSON.parse((await chats.getById(chatId))!.metadata as string) as Record<string, unknown>;
const staleIds = async (chatId: string) => {
  const response = await app.inject({ method: "GET", url: `/api/chats/${chatId}/summary-entries/stale` });
  assert.equal(response.statusCode, 200, response.body);
  return (response.json() as { staleEntryIds: string[] }).staleEntryIds;
};
const exportChat = async (chatId: string) => {
  const response = await app.inject({ method: "GET", url: `/api/chats/${chatId}/export?format=jsonl` });
  assert.equal(response.statusCode, 200, response.body.slice(0, 300));
  return response.body;
};
const headerOf = (transcript: string) =>
  JSON.parse(transcript.split("\n")[0]!) as { chat_metadata: { marinara_metadata: Record<string, unknown> } };
const importChat = async (transcript: string) => {
  const imported = (await importSTChat(transcript, db, { mode: "roleplay" })) as { chatId?: string };
  assert.ok(imported.chatId, JSON.stringify(imported));
  return imported.chatId;
};

try {
  // A Roleplay chat that never had Advanced Memory settings. Message 3 shows its second swipe and messages 1-2 were
  // hidden by the summary that covers them, so the fingerprints read active text and hidden messages.
  const source = (await chats.create({ name: "Lighthouse", mode: "roleplay", characterIds: [] }))!;
  const sourceIds: string[] = [];
  for (let index = 0; index < 7; index++) {
    const role = index % 2 ? ("assistant" as const) : ("user" as const);
    sourceIds.push((await chats.createMessage({ chatId: source.id, role, content: `Line ${index + 1}` }))!.id);
  }
  await chats.addSwipe(sourceIds[2]!, "Line 3, told again");
  await chats.setActiveSwipe(sourceIds[2]!, 1);
  for (const id of sourceIds.slice(0, 2)) await chats.updateMessageExtra(id, { hiddenFromAI: true });
  const sent = await chats.listMessages(source.id);
  assert.equal(sent[2]!.content, "Line 3, told again", "precondition: the second swipe is the active text");
  const now = new Date().toISOString();
  const entry = (
    title: string,
    origin: "manual" | "automated",
    from: number,
    to: number,
    hidden: number[] = [],
  ): StoredEntry & Record<string, unknown> => ({
    id: `entry-${title.toLowerCase()}`,
    kind: "rolling",
    origin,
    title,
    content: `${title} of the story.`,
    enabled: true,
    sourceMode: "last",
    messageIds: sourceIds.slice(from, to + 1),
    ...(hidden.length ? { hiddenMessageIds: hidden.map((index) => sourceIds[index]!) } : {}),
    messageCount: to - from + 1,
    rangeStartIndex: from + 1,
    rangeEndIndex: to + 1,
    sourceFingerprint: fingerprintSummaryMessages(sent.slice(from, to + 1)),
    tokenEstimate: 4,
    createdAt: now,
    updatedAt: now,
  });
  await chats.patchMetadata(source.id, {
    summaryEntries: [
      entry("Opening", "manual", 0, 3, [0, 1]),
      entry("Middle", "automated", 4, 5),
      // Its last message is deleted below, so it covers a message the export doesn't carry.
      entry("Ending", "automated", 5, 6),
    ],
    lastAutomaticSummaryMessageId: sourceIds[5],
  });
  await chats.removeMessage(sourceIds[6]!);
  const sourceEntries = await entriesOf(source.id);
  assert.deepEqual(
    await staleIds(source.id),
    [sourceEntries.get("Ending")!.id],
    "precondition: only the entry that lost a message shows as changed in the source chat",
  );

  // --- Without Advanced Memory ------------------------------------------------------------------------------------
  const transcript = await exportChat(source.id);
  assert.equal(
    headerOf(transcript).chat_metadata.marinara_metadata.advancedMemory,
    undefined,
    "precondition: the export carries no Advanced Memory settings",
  );
  const plainId = await importChat(transcript);
  const plainIds = (await chats.listMessages(plainId)).map((message) => message.id);
  assert.equal(plainIds.length, 6);
  const plain = await entriesOf(plainId);
  const opening = plain.get("Opening")!;
  assert.deepEqual(opening.messageIds, plainIds.slice(0, 4), "an entry covers the imported copies of its messages");
  assert.deepEqual(opening.hiddenMessageIds, plainIds.slice(0, 2), "and still claims the messages it hid");
  assert.deepEqual([opening.rangeStartIndex, opening.rangeEndIndex], [1, 4]);
  assert.equal(opening.sourceFingerprint, sourceEntries.get("Opening")!.sourceFingerprint, "fingerprints carry over");
  const middle = plain.get("Middle")!;
  assert.deepEqual(middle.messageIds, plainIds.slice(4, 6));
  assert.deepEqual([middle.rangeStartIndex, middle.rangeEndIndex], [5, 6]);
  const ending = plain.get("Ending");
  assert.ok(ending, "an automatic entry that lost a message keeps its text without Advanced Memory");
  assert.deepEqual(ending.messageIds, [plainIds[5]], "and covers the message that came along");
  assert.deepEqual([ending.rangeStartIndex, ending.rangeEndIndex, ending.enabled], [6, 6, true]);
  assert.equal(
    (await metadataOf(plainId)).lastAutomaticSummaryMessageId,
    plainIds[5],
    "the automatic summary goes on from the imported copy of its last message",
  );
  assert.deepEqual(
    await staleIds(plainId),
    [ending.id],
    "unchanged messages stay current; the entry that lost one shows as changed, as in the source chat",
  );

  // The new chat is open while the remap waits for its turn, so a summary saved there meanwhile already names the
  // chat's own messages: without Advanced Memory those references stay. Running the remap again shows it.
  const plainMetadata = {
    ...(await metadataOf(plainId)),
    summaryEntries: await chats.getSummaryEntries(plainId, (await chats.getById(plainId))!.metadata),
  };
  const again = remapImportedChatSummary(plainMetadata, new Map(), plainIds, { advancedMemory: false });
  assert.deepEqual(
    JSON.parse(JSON.stringify(again.summaryEntries)),
    plainMetadata.summaryEntries,
    "entries written in the new chat keep their links",
  );
  assert.equal(again.lastAutomaticSummaryMessageId, plainIds[5], "and so does the automatic summary's last message");
  const againWithMemory = remapImportedChatSummary(plainMetadata, new Map(), plainIds, { advancedMemory: true });
  assert.deepEqual(
    againWithMemory.summaryEntries.map((entry) => [entry.title, entry.enabled, entry.messageIds]),
    [["Opening", false, undefined]],
    "Advanced Memory keeps its own rule, which looks ids up in the export only",
  );

  // --- An export from before messages carried their ids -----------------------------------------------------------
  const withoutMessageIds = transcript
    .split("\n")
    .map((line, index) => {
      if (index === 0 || !line.trim()) return line;
      const message = JSON.parse(line) as Record<string, unknown>;
      delete message.marinara_message_id;
      return JSON.stringify(message);
    })
    .join("\n");
  const oldId = await importChat(withoutMessageIds);
  const old = await entriesOf(oldId);
  assert.deepEqual([...old.keys()].sort(), ["Ending", "Middle", "Opening"], "no entry is lost");
  for (const [title, imported] of old) {
    const exported = sourceEntries.get(title)!;
    assert.equal(imported.content, `${title} of the story.`);
    assert.equal(imported.enabled, true, `${title} stays on`);
    assert.deepEqual(
      [imported.messageIds, imported.hiddenMessageIds],
      [undefined, undefined],
      `${title} no longer claims messages it can't find`,
    );
    assert.deepEqual(
      [imported.rangeStartIndex, imported.rangeEndIndex],
      [exported.rangeStartIndex, exported.rangeEndIndex],
      `${title} keeps its range: the whole chat came in order`,
    );
  }
  assert.equal((await metadataOf(oldId)).lastAutomaticSummaryMessageId, null);
  assert.deepEqual(await staleIds(oldId), []);

  // --- With Advanced Memory settings (unchanged path) ------------------------------------------------------------
  await chats.patchMetadata(source.id, { advancedMemory: { enabled: false } });
  const memoryTranscript = await exportChat(source.id);
  assert.ok(headerOf(memoryTranscript).chat_metadata.marinara_metadata.advancedMemory, "precondition");
  const memoryId = await importChat(memoryTranscript);
  const memoryIds = (await chats.listMessages(memoryId)).map((message) => message.id);
  const memory = await entriesOf(memoryId);
  assert.deepEqual(memory.get("Opening")!.messageIds, memoryIds.slice(0, 4));
  assert.deepEqual(memory.get("Opening")!.hiddenMessageIds, memoryIds.slice(0, 2));
  assert.deepEqual(memory.get("Middle")!.messageIds, memoryIds.slice(4, 6));
  assert.equal(memory.has("Ending"), false, "Advanced Memory still drops an automatic entry that lost a message");
  assert.equal((await metadataOf(memoryId)).lastAutomaticSummaryMessageId, memoryIds[5]);
  assert.deepEqual(await staleIds(memoryId), []);
} finally {
  await app.close();
  await store.remove();
}

console.log("summary-import-remap regression passed");
