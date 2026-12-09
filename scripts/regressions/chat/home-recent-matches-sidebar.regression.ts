import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// QC7 p5-10: Home's "Recent chats" orders by the same last-activity time as the sidebar's "Recent" sort (the last
// message, else when the chat was made) and shows that time. A settings edit (updatedAt only) does not move a chat up.
const dir = mkdtempSync(join(tmpdir(), "marinara-home-recent-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
try {
  const storage = createChatsStorage(await getDB());
  const ids: string[] = [];
  for (let index = 0; index < 14; index += 1) {
    const chat = await storage.create({ name: `Chat ${index}`, mode: "roleplay", characterIds: [] });
    assert(chat);
    await storage.createMessage({ chatId: chat.id, role: "user", content: `Hi ${index}` });
    ids.push(chat.id);
    await sleep(3);
  }
  // The oldest chat gets a settings edit: newest updatedAt, oldest activity.
  await storage.update(ids[0]!, { name: "Renamed" } as never);
  // The second oldest gets a regenerated reply: activity.
  await sleep(3);
  await storage.markReplyActivity(ids[1]!);

  const { buildApp } = await import("../../../packages/server/src/app.js");
  const app = await buildApp();
  try {
    await app.ready();
    const feed = await app.inject({ method: "GET", url: "/api/chats/home-feed" });
    assert.equal(feed.statusCode, 200, feed.body);
    const rows = (feed.json() as { recentChats: Array<{ chat: { id: string; activityAt: string } }> }).recentChats;
    const shown = rows.map((row) => row.chat.id);
    assert.equal(shown.length, 12);
    assert.equal(shown[0], ids[1], "a regenerated reply is the latest activity");
    assert(!shown.includes(ids[0]!), "a renamed but idle chat is not recent");
    const all = await Promise.all(shown.map((id) => storage.getById(id)));
    for (const [index, row] of rows.entries()) {
      assert.equal(row.chat.activityAt, all[index]!.lastMessageAt, "Home shows the last-activity time");
    }
    const times = rows.map((row) => Date.parse(row.chat.activityAt));
    assert.deepEqual(
      times,
      [...times].sort((a, b) => b - a),
      "ordered newest activity first",
    );
  } finally {
    await app.close();
  }
} finally {
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("home-recent-matches-sidebar regression passed");
