// Deleting a chat moves it to Recently deleted for 30 days instead of removing it (QC panel 4 #1, owner's call): it
// leaves every list and search, keeps its messages, comes back with Restore (a group's branches together), and is
// removed for good by Delete now, Empty trash, or the sweep once the retention period has passed.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-chat-trash-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

let app: { close(): Promise<void>; inject(options: Record<string, unknown>): Promise<any>; db: any } | null = null;
try {
  const { buildApp } = await import("../../../packages/server/src/app.js");
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
  const { MESSAGE_TRASH_RETENTION_DAYS } = await import("../../../packages/shared/src/index.ts");
  app = (await buildApp()) as unknown as typeof app;
  await app!.ready();
  const inject = async (method: string, url: string, payload?: unknown) => {
    const response = await app!.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    assert.ok(response.statusCode < 300, `${method} ${url}: ${response.statusCode} ${response.body}`);
    return response.statusCode === 204 ? null : response.json();
  };
  const listIds = async () => ((await inject("GET", "/api/chats")) as Array<{ id: string }>).map((chat) => chat.id);
  const trash = async () => (await inject("GET", "/api/chats/trash")) as Array<{ id: string; deletedAt: string }>;

  // One chat: delete, then it is only in Recently deleted, with its messages kept.
  const lantern = await inject("POST", "/api/chats", { name: "Wren", mode: "roleplay", characterIds: [] });
  await inject("POST", `/api/chats/${lantern.id}/messages`, { role: "user", content: "the lantern swings" });
  await inject("DELETE", `/api/chats/${lantern.id}`);
  assert.equal((await listIds()).includes(lantern.id), false, "a deleted chat leaves the chat list");
  const trashed = await trash();
  assert.deepEqual(
    trashed.map((chat) => chat.id),
    [lantern.id],
  );
  assert.ok(!Number.isNaN(Date.parse(trashed[0]!.deletedAt)), "the row says when it was deleted");
  const search = await inject("GET", "/api/chat-insights/search?q=lantern");
  assert.equal(search.results.length, 0, "search skips chats in Recently deleted");
  await inject("POST", `/api/chats/trash/${lantern.id}/restore`);
  assert.ok((await listIds()).includes(lantern.id), "Restore puts the chat back");
  assert.equal((await trash()).length, 0);
  const messages = (await inject("GET", `/api/chats/${lantern.id}/messages`)) as Array<{ content: string }>;
  assert.ok(
    messages.some((message) => message.content === "the lantern swings"),
    "its messages come back with it",
  );
  const found = await inject("GET", "/api/chat-insights/search?q=lantern");
  assert.equal(found.results.length, 1, "a restored chat is searchable again");

  // A group: every branch goes to Recently deleted with one delete time, and comes back together.
  await inject("POST", `/api/chats/${lantern.id}/messages`, { role: "user", content: "second line" });
  const branchA = await inject("POST", `/api/chats/${lantern.id}/branch`, {});
  const branchB = await inject("POST", `/api/chats/${lantern.id}/branch`, {});
  const groupId = branchA.groupId as string;
  assert.ok(groupId);
  await inject("DELETE", `/api/chats/group/${groupId}?force=true`);
  const groupTrash = await trash();
  assert.deepEqual(
    groupTrash.map((chat) => chat.id).sort(),
    [lantern.id, branchA.id, branchB.id].sort(),
    "all three branches wait in Recently deleted",
  );
  assert.equal(new Set(groupTrash.map((chat) => chat.deletedAt)).size, 1, "deleted together, one delete time");
  assert.deepEqual(await inject("GET", `/api/chats/group/${groupId}`), [], "the group lists no branches");
  await inject("POST", `/api/chats/trash/${branchB.id}/restore`);
  const back = await listIds();
  assert.ok(
    [lantern.id, branchA.id, branchB.id].every((id) => back.includes(id)),
    "Restore brings the group back",
  );

  // A single branch deleted later is its own row, and keeps its number for a branch made meanwhile.
  await inject("DELETE", `/api/chats/${branchA.id}`);
  const branchC = await inject("POST", `/api/chats/${lantern.id}/branch`, {});
  assert.notEqual(
    branchC.metadata.branchNumber,
    branchA.metadata.branchNumber,
    "a trashed branch's number is never handed out again",
  );
  assert.deepEqual(
    (await trash()).map((chat) => chat.id),
    [branchA.id],
  );

  // A linked partner stops pointing at a trashed chat, and the link comes back on restore.
  const convo = await inject("POST", "/api/chats", { name: "Wren", mode: "conversation", characterIds: [] });
  const store = createChatsStorage(app!.db);
  await store.connectChats(lantern.id, convo.id);
  await inject("DELETE", `/api/chats/${convo.id}`);
  assert.equal((await store.getById(lantern.id))?.connectedChatId ?? null, null, "the partner drops the link");
  await inject("POST", `/api/chats/trash/${convo.id}/restore`);
  assert.equal((await store.getById(lantern.id))?.connectedChatId, convo.id, "restore relinks the partner");

  // Delete now removes it for good.
  await inject("DELETE", `/api/chats/trash/${branchA.id}`);
  assert.equal((await app!.inject({ method: "GET", url: `/api/chats/${branchA.id}` })).statusCode, 404);
  assert.equal((await trash()).length, 0);

  // The sweep removes a chat only after the retention period.
  await inject("DELETE", `/api/chats/${convo.id}`);
  const day = 24 * 60 * 60 * 1000;
  assert.equal(await store.purgeExpiredTrash(Date.now() + (MESSAGE_TRASH_RETENTION_DAYS - 1) * day), 0);
  assert.equal((await trash()).length, 1, "still restorable a day before the period ends");
  assert.equal(await store.purgeExpiredTrash(Date.now() + (MESSAGE_TRASH_RETENTION_DAYS + 1) * day), 1);
  assert.equal((await trash()).length, 0);
  assert.equal((await app!.inject({ method: "GET", url: `/api/chats/${convo.id}` })).statusCode, 404);

  // Empty trash.
  await inject("DELETE", `/api/chats/${branchC.id}`);
  assert.deepEqual(await inject("DELETE", "/api/chats/trash"), { purged: 1 });
  assert.equal((await trash()).length, 0);

  console.log("chat trash: ok");
} finally {
  await app?.close();
  rmSync(dataDir, { recursive: true, force: true });
}
