import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

// #10312: a provider that drops the connection partway through a streamed reply ("terminated: other side closed")
// keeps the text that already arrived, as the reply on a send and as a new swipe on a regenerate. A drop before any
// text still ends with an error and saves no reply.
const dir = mkdtempSync(join(tmpdir(), "marinara-dropped-stream-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");

// Streams `tokens`, then cuts the socket without finishing the response.
let tokens: string[] = [];
const provider = createServer((req, res) => {
  req.resume();
  req.on("end", () => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.flushHeaders();
    for (const content of tokens) {
      res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\n`);
    }
    setTimeout(() => res.socket?.destroy(), 50);
  });
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
const events = (body: string) =>
  body
    .split("\n")
    .filter((line) => line.startsWith("data: ") && line !== "data: [DONE]")
    .map((line) => JSON.parse(line.slice(6)) as { type: string; data?: unknown })
    .filter((event) => event.type !== "token");
try {
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  assert.ok(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Dropping fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture",
    apiKey: "fixture",
  });
  const character = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Brannoc" }));
  assert.ok(connection && character);
  const chat = await chats.create({
    name: "Dropped stream",
    mode: "roleplay",
    characterIds: [character.id],
    connectionId: connection.id,
  });
  assert.ok(chat);
  await chats.patchMetadata(chat.id, { enableAgents: false });
  const generate = async (payload: Record<string, unknown>) =>
    events(
      (
        await app.inject({
          method: "POST",
          url: "/api/generate/",
          payload: { chatId: chat.id, streaming: true, ...payload },
        })
      ).body,
    );
  const replies = async () => (await chats.listMessages(chat.id)).filter((message) => message.role === "assistant");

  tokens = ["The lantern flickers ", "as he steps into the cellar"];
  const sent = await generate({ userMessage: "Go down." });
  assert.deepEqual(
    sent.find((event) => event.type === "reply_interrupted"),
    { type: "reply_interrupted", data: "terminated: other side closed" },
    JSON.stringify(sent),
  );
  assert.equal(
    sent.find((event) => event.type === "error"),
    undefined,
    JSON.stringify(sent),
  );
  const [reply] = await replies();
  assert.ok(reply, "the partial reply is saved");
  assert.equal(reply.content, "The lantern flickers as he steps into the cellar");

  tokens = ["Brannoc stops ", "on the last stair"];
  await generate({ regenerateMessageId: reply.id });
  const swipes = await chats.getSwipes(reply.id);
  assert.deepEqual(
    swipes.map((swipe: { content: string }) => swipe.content),
    ["The lantern flickers as he steps into the cellar", "Brannoc stops on the last stair"],
    "a regenerate keeps its partial reply as a new swipe",
  );

  tokens = [];
  const empty = await generate({ userMessage: "Again." });
  assert.equal(
    empty.find((event) => event.type === "error")?.data,
    "terminated: other side closed",
    JSON.stringify(empty),
  );
  assert.equal((await replies()).length, 1, "a drop before any text saves no reply");
  console.log("A reply the provider cuts off keeps the text that arrived.");
} finally {
  provider.closeAllConnections();
  provider.close();
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
