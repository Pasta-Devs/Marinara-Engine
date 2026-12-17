import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider } from "./fixtures/fake-provider.js";
import { makeTempStore } from "./fixtures/temp-store.js";

const store = makeTempStore("world-kit-main");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../packages/server/src/db/connection.js");
const { gameRoutes } = await import("../../packages/server/src/routes/game.routes.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } = await import("../../packages/server/src/services/storage/connections.storage.js");
let content = '[react: emoji="😂"]';
const provider = await startFakeProvider((_req, res, raw) => {
  const body = JSON.parse(raw);
  if (body.stream) {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  } else {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
    );
  }
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(gameRoutes, { prefix: "/api/game" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Local fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
  });
  await createConnectionsStorage(db).update(connection.id, { isDefault: "true" });
  const response = await app.inject({
    method: "POST",
    url: "/api/game/world-kit",
    payload: { genre: "Fantasy", setting: "A small town", tone: "Heroic" },
  });
  assert.notEqual(response.statusCode, 500, "World kit without a connection must resolve to Main: " + response.body);
  console.log("World kit follows Main.");
} finally {
  await provider.close();
  await app.close();
  await store.remove();
}
