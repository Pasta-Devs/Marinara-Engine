import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("characterless");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
let content = '[react: emoji="😂"]';
const provider = await startFakeProvider((_req, res, raw) => {
  const body = JSON.parse(raw);
  if (body.stream) {
    writeEventStream(res, [
      { choices: [{ index: 0, delta: { content }, finish_reason: null }] },
      { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
      "[DONE]",
    ]);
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
    name: "No character",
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
    payload: { chatId: chat.id, userMessage: "Hi" },
  });
  assert.match(response.body, /"type":"error"/, "A chat nobody can answer must say so, not end silently");
  content = '[scene: scenario="A quiet laboratory"]';
  const sceneResponse = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: chat.id, userMessage: "Start a scene" },
  });
  assert.doesNotMatch(sceneResponse.body, /"type":"error"/, "Scene commands do not need a character");
  assert.match(sceneResponse.body, /"type":"message_saved"/, "Keep the enabled scene invitation");
  const invitation = (await chats.listMessages(chat.id)).find((message) => message.role === "assistant");
  assert.ok(invitation, "Save the assistant's scene invitation, not just the user's request");
  assert.ok(JSON.parse(invitation.extra as string).sceneRequest, "The invitation must keep its scene request");
  console.log("A character-less conversation reply ends with a visible error.");
} finally {
  await provider.close();
  await app.close();
  await store.remove();
}
