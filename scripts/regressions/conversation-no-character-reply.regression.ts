import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider } from "./fixtures/fake-provider.js";
import { makeTempStore } from "./fixtures/temp-store.js";

// A Conversation chat with no character never answered: the presence check
// found nobody online, ended the request with a bare "done" and never called the model. With no
// character there is no presence to wait on, so the message is answered.
const store = makeTempStore("convo-no-character");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } = await import("../../packages/server/src/services/storage/connections.storage.js");

const reply = "Hello there, friend.";
let calls = 0;
const provider = await startFakeProvider((_req, res) => {
  calls++;
  res.writeHead(200, { "content-type": "text/event-stream" });
  res.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: reply }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Local fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
  });
  const chat = await chats.create({
    name: "Nobody here",
    mode: "conversation",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(chat);
  await chats.patchMetadata(chat.id, { enableAgents: false });
  const response = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: chat.id, connectionId: null, userMessage: "Is anyone there?" },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.ok(!response.body.includes('"type":"error"'), response.body);
  assert.equal(calls, 1, "the model is asked once");
  const messages = await chats.listMessages(chat.id);
  assert.deepEqual(
    messages.map((message: { role: string; content: string }) => [message.role, message.content]),
    [
      ["user", "Is anyone there?"],
      ["assistant", reply],
    ],
  );
} finally {
  await provider.close();
  await app.close();
  await store.remove();
}
console.log("A Conversation chat with no character answers the player.");
