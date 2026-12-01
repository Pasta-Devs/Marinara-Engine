// Chat settings > Advanced Parameters shows the settings a model the chat only tries on its Connection is sent with:
// plain settings, not the saved Model's custom defaults (applyChatModelOverride). The model page still shows the
// saved Model's own.
import assert from "node:assert/strict";
import { createRequire } from "node:module";

process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { registerParameterPreviewRoute } =
  await import("../../../packages/server/src/routes/generate/parameter-preview-route.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } = await import("../../../packages/server/src/services/storage/connections.storage.js");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(async (scoped) => registerParameterPreviewRoute(scoped), { prefix: "/api/generate" });
try {
  const connections = createConnectionsStorage(db);
  const connection = await connections.create({
    name: "Kobold",
    provider: "custom",
    baseUrl: "http://127.0.0.1:5001/v1",
    model: "mock-rp-70b",
    apiKey: "",
    maxContext: 32768,
  });
  await connections.updateDefaultParameters(connection.id, {
    maxTokens: 8192,
    minP: 0.05,
    customParameters: { repetition_penalty: 1.05 },
    enabledParameters: { maxTokens: true, minP: true },
  });
  const chats = createChatsStorage(db);
  const chat = await chats.create({ name: "Tried", mode: "roleplay", characterIds: [], connectionId: connection.id });
  await chats.patchMetadata(chat.id, { modelOverride: { connectionId: connection.id, model: "mock-small-8b" } });
  const read = async (applyChatModel: boolean) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/parameters",
      payload: { connectionId: connection.id, chatId: chat.id, ...(applyChatModel ? { applyChatModel } : {}) },
    });
    assert.equal(response.statusCode, 200, response.body);
    return JSON.parse(response.body) as {
      parameters: Record<string, { value: unknown; source: string; enabled: boolean }>;
    };
  };
  const tried = await read(true);
  assert.notEqual(tried.parameters.maxTokens?.value, 8192, "a tried model is not sent the saved Model's Max Output");
  assert.notEqual(tried.parameters.maxTokens?.source, "connection");
  assert.equal(tried.parameters.minP?.enabled, false, "nor its Min P");
  assert.doesNotMatch(JSON.stringify(tried.parameters.customParameters?.value ?? {}), /repetition_penalty/);
  const saved = await read(false);
  assert.equal(saved.parameters.maxTokens?.value, 8192, "the model page reads the saved Model");
  assert.equal(saved.parameters.minP?.value, 0.05);
} finally {
  await app.close();
  await closeDB();
}
console.log("chat-tried-model-parameters regression passed");
