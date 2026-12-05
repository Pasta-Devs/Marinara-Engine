import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const dataDir = await mkdtemp(join(tmpdir(), "marinara-chat-message-counts-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { chats } = await import("../../../packages/server/src/db/schema/chats.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { branchCopiedMessageCount, waitForChatMessageCountBackfill } =
  await import("../../../packages/server/src/services/storage/chat-message-counts.js");
const { chatAwaitsMessageCount, chatRowMessageTotal, formatMessageTotal, groupMessageTotals } =
  await import("../../../packages/client/src/lib/chat-message-total.js");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });
const storage = createChatsStorage(db);

after(async () => {
  await app.close();
  await closeDB();
  await rm(dataDir, { recursive: true, force: true });
});

async function addMessages(chatId: string, count: number, prefix = "Line") {
  const ids: string[] = [];
  for (let i = 0; i < count; i++) {
    const message = await storage.createMessage({
      chatId,
      role: i % 2 ? "assistant" : "user",
      content: `${prefix} ${i}`,
    });
    ids.push(message!.id);
  }
  return ids;
}

async function listRow(id: string) {
  const response = await app.inject({ url: "/api/chats" });
  return (response.json() as Array<Record<string, unknown>>).find((row) => row.id === id)!;
}

test("a fork's copied history is everything up to the fork message, and nothing for a non-branch", () => {
  const at = (id: string, createdAt: string) => ({ id, createdAt });
  const branch = { branchParentChatId: "p", branchMessageId: "b" };
  assert.equal(branchCopiedMessageCount({}, [at("a", "1")]), null);
  assert.equal(branchCopiedMessageCount(branch, [at("a", "1"), at("b", "2"), at("c", "3")]), 2);
  // Copies that share one time (an import) are all copied history, whatever order their new ids sort in.
  assert.equal(branchCopiedMessageCount(branch, [at("z", "1"), at("b", "1"), at("a", "1"), at("n", "2")]), 3);
  assert.equal(branchCopiedMessageCount(JSON.stringify({ branchParentChatId: "p" }), [at("a", "1")]), 0);
  // The fork message deleted since: the count saved before stays, capped at what is left.
  assert.equal(branchCopiedMessageCount({ ...branch, branchMessageId: "gone" }, [at("a", "1"), at("x", "2")], 5), 2);
  assert.equal(branchCopiedMessageCount({ ...branch, branchMessageId: "gone" }, [at("a", "1"), at("x", "2")], 1), 1);
});

test("the chat list carries each chat's message count and keeps it in step with sends and deletes", async () => {
  const chat = await storage.create({ name: "Counted", mode: "roleplay", characterIds: [] });
  const ids = await addMessages(chat!.id, 12);
  assert.equal((await listRow(chat!.id)).messageCount, 12);
  await storage.removeMessage(ids[3]!);
  assert.equal((await listRow(chat!.id)).messageCount, 11, "a delete counts again");

  const branchResponse = await app.inject({
    method: "POST",
    url: `/api/chats/${chat!.id}/branch`,
    payload: { upToMessageId: ids[5] },
  });
  assert.ok(branchResponse.statusCode < 300, branchResponse.body);
  const branch = branchResponse.json() as { id: string };
  await addMessages(branch.id, 4, "Branch");
  const parentRow = await listRow(chat!.id);
  const branchRow = await listRow(branch.id);
  assert.equal(branchRow.branchCopiedCount, 5, "the branch is counted when it is made, with no background pass");
  assert.equal(branchRow.messageCount, 9);
  const totals = groupMessageTotals([parentRow, branchRow] as never);
  const groupId = parentRow.groupId as string;
  assert.ok(groupId, "branching puts both chats in one group");
  assert.equal(totals.get(groupId), 15, "the group counts the shared history once: 11 + 4");
});

test("chats saved before counts existed are counted in the background and the list waits for them", async () => {
  const chat = await storage.create({ name: "Old chat", mode: "conversation", characterIds: [] });
  await addMessages(chat!.id, 3);
  await db.update(chats).set({ messageCount: null, branchCopiedCount: null }).where(eq(chats.id, chat!.id));
  const first = await listRow(chat!.id);
  assert.equal(first.messageCount, null);
  assert.equal(chatAwaitsMessageCount(first as never), true);
  await waitForChatMessageCountBackfill();
  const counted = await listRow(chat!.id);
  assert.equal(counted.messageCount, 3);
  assert.equal(chatAwaitsMessageCount(counted as never), false);
});

test("rows show the group total only when they stand for the group, and big numbers stay short", () => {
  const totals = new Map<string, number | null>([["g", 30]]);
  const row = { messageCount: 10, branchCopiedCount: null, metadata: {}, groupId: "g" };
  assert.equal(chatRowMessageTotal(row as never, totals, true), 30);
  assert.equal(chatRowMessageTotal(row as never, totals, false), 10);
  assert.equal(formatMessageTotal(950), "950");
  assert.notEqual(formatMessageTotal(12_345), "12345");
});
