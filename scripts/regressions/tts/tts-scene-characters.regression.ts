// The speaker extractor learns which NPCs were in the scene of the reply it reads, also for an older reply or another
// swipe. Runs the client's own request against the real chats routes on a fresh database in a temporary folder.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-tts-scene-characters-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { extractRoleplayTTSSpeakers } =
  await import("../../../packages/client/src/lib/tts-roleplay-speaker-extractor.js");
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(chatsRoutes, { prefix: "/api/chats" });
const realFetch = globalThis.fetch;

try {
  const chat = await chats.create({ name: "Night train", mode: "roleplay", characterIds: [] });
  assert(chat);
  const replies = [];
  for (const name of ["Suzu", "Conductor"]) {
    const reply = await chats.createMessage({ chatId: chat.id, role: "assistant", characterId: null, content: "Hi." });
    assert(reply);
    replies.push(reply);
    const saved = await app.inject({
      method: "PATCH",
      url: `/api/chats/${chat.id}/game-state`,
      payload: {
        messageId: reply.id,
        swipeIndex: 0,
        manual: true,
        presentCharacters: [{ characterId: `npc-${name}`, name, emoji: "", mood: "", thoughts: "private" }],
      },
    });
    assert.equal(saved.statusCode, 200, saved.body);
  }

  let sent: string[] = [];
  globalThis.fetch = async (url, init) => {
    const path = String(url);
    if (path.includes("/tts/roleplay-speaker-extractor")) {
      sent = JSON.parse(String(init?.body)).characters;
      return Response.json({ segments: [] });
    }
    const answer = await app.inject({ method: "GET", url: path.slice(path.indexOf("/api/")) });
    assert(!answer.body.includes("private"), "only names and ids are sent");
    return new Response(answer.body, { status: answer.statusCode, headers: { "Content-Type": "application/json" } });
  };
  const namesFor = async (messageId: string, swipeIndex = 0) => {
    sent = [];
    await extractRoleplayTTSSpeakers({
      message: "Hi.",
      user: "Ash",
      debugMode: false,
      characters: ["Mira"],
      scene: { chatId: chat.id, messageId, swipeIndex, cardIds: [] },
    });
    return sent;
  };
  assert.deepEqual(await namesFor(replies[0]!.id), ["Mira", "Suzu"], "an older reply knows its own NPC");
  assert.deepEqual(await namesFor(replies[1]!.id), ["Mira", "Conductor"]);
  assert.deepEqual(await namesFor(replies[0]!.id, 3), ["Mira"], "a swipe without tracker data adds nobody");
} finally {
  globalThis.fetch = realFetch;
  await app.close();
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
