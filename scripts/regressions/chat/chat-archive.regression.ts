import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Owner call 18: Archive puts a chat away without deleting it. PUT /api/chats/:id/archived marks the chat and every
// branch in its group, the chat list reports archivedAt, Home's Recent chats leaves it out, and Unarchive brings it
// back. Archiving does not move the chat's updatedAt, so it keeps its place when it returns.
const dir = mkdtempSync(join(tmpdir(), "marinara-chat-archive-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");

type ListedChat = { id: string; archivedAt: string | null; updatedAt: string };
try {
  const storage = createChatsStorage(await getDB());
  const kept = await storage.create({ name: "Kept", mode: "roleplay", characterIds: [] });
  const trunk = await storage.create({ name: "Put away", mode: "roleplay", characterIds: [], groupId: "g-archive" });
  const branch = await storage.create({ name: "Put away 2", mode: "roleplay", characterIds: [], groupId: "g-archive" });
  const trashed = await storage.create({ name: "Gone", mode: "roleplay", characterIds: [] });
  assert(kept && trunk && branch && trashed);
  for (const chat of [kept, trunk, branch]) {
    await storage.createMessage({ chatId: chat.id, role: "user", content: `Hello from ${chat.name}` });
  }
  await storage.trash([trashed.id]);

  const { buildApp } = await import("../../../packages/server/src/app.js");
  const app = await buildApp();
  try {
    await app.ready();
    const list = async () => {
      const response = await app.inject({ method: "GET", url: "/api/chats" });
      assert.equal(response.statusCode, 200, response.body);
      return new Map((response.json() as ListedChat[]).map((chat) => [chat.id, chat]));
    };
    const homeIds = async () => {
      const response = await app.inject({ method: "GET", url: "/api/chats/home-feed" });
      assert.equal(response.statusCode, 200, response.body);
      return (response.json() as { recentChats: Array<{ chat: { id: string } }> }).recentChats.map(
        (row) => row.chat.id,
      );
    };
    const archive = (id: string, archived: unknown) =>
      app.inject({ method: "PUT", url: `/api/chats/${id}/archived`, payload: { archived } });

    const before = await list();
    assert.equal(before.get(trunk.id)?.archivedAt, null, "a chat starts unarchived");
    assert.deepEqual(new Set(await homeIds()), new Set([kept.id, trunk.id, branch.id]));

    assert.equal((await archive(trunk.id, "yes")).statusCode, 400, "archived must be a boolean");
    assert.equal((await archive(trashed.id, true)).statusCode, 404, "a chat in Recently deleted can't be archived");
    assert.equal((await archive("missing", true)).statusCode, 404);

    const archived = await archive(trunk.id, true);
    assert.equal(archived.statusCode, 200, archived.body);
    assert.ok((archived.json() as ListedChat).archivedAt, "the answer carries archivedAt");
    const after = await list();
    assert.ok(after.get(trunk.id)?.archivedAt, "the chat is archived");
    assert.ok(after.get(branch.id)?.archivedAt, "its branch is archived with it");
    assert.equal(after.get(kept.id)?.archivedAt, null, "other chats stay");
    assert.equal(after.get(trunk.id)?.updatedAt, before.get(trunk.id)?.updatedAt, "archiving keeps updatedAt");
    assert.deepEqual(await homeIds(), [kept.id], "Home's Recent chats leaves archived chats out");

    // Archiving again keeps the first time.
    const firstTime = after.get(trunk.id)?.archivedAt;
    await archive(branch.id, true);
    assert.equal((await list()).get(trunk.id)?.archivedAt, firstTime);

    const restored = await archive(branch.id, false);
    assert.equal(restored.statusCode, 200, restored.body);
    const back = await list();
    assert.equal(back.get(trunk.id)?.archivedAt, null, "Unarchive from any branch brings the group back");
    assert.equal(back.get(branch.id)?.archivedAt, null);
    assert.deepEqual(new Set(await homeIds()), new Set([kept.id, trunk.id, branch.id]));
  } finally {
    await app.close();
  }
} finally {
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("chat-archive regression passed");
