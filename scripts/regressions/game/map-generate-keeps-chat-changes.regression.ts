import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

// #10341: generating a Game map waits for the model, and the chat can be saved in the meantime (a Chat Settings
// change). The map is now added to the chat as it is when the map arrives, so that change stays. Moving on the map
// reads and writes inside the same per-chat metadata queue. Checked through the real routes, on a fresh database in
// a temporary folder, against a local model that answers only when the test lets it.
const dataDir = mkdtempSync(join(tmpdir(), "marinara-map-generate-keeps-chat-changes-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const { gameRoutes } = await import("../../../packages/server/src/routes/game.routes.js");
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");

const generatedMap = {
  type: "node",
  name: "Harbor Ward",
  description: "Docks and the lighthouse.",
  nodes: [
    { id: "docks", emoji: "⚓", label: "Docks", x: 20, y: 50, discovered: true },
    { id: "lighthouse", emoji: "🗼", label: "Lighthouse", x: 80, y: 50, discovered: false },
  ],
  edges: [{ from: "docks", to: "lighthouse" }],
  partyPosition: "docks",
};

let modelReached: () => void = () => undefined;
const reachedModel = new Promise<void>((done) => (modelReached = done));
let answer: () => void = () => undefined;
const mayAnswer = new Promise<void>((done) => (answer = done));

function reply(response: ServerResponse, stream: boolean) {
  const content = JSON.stringify(generatedMap);
  if (!stream) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        id: "map",
        object: "chat.completion",
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
      }),
    );
    return;
  }
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\n`);
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
}

const server = createServer((request, response) => {
  let body = "";
  request.on("data", (part) => (body += part));
  request.on("end", () => {
    if (request.url !== "/v1/chat/completions") return void response.writeHead(404).end();
    const stream = (() => {
      try {
        return Boolean((JSON.parse(body) as { stream?: unknown }).stream);
      } catch {
        return false;
      }
    })();
    modelReached();
    void mayAnswer.then(() => reply(response, stream));
  });
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const { port } = server.address() as AddressInfo;

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(gameRoutes, { prefix: "/api/game" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Map maker",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${port}/v1`,
    model: "map-maker",
    apiKey: "",
  });
  assert(connection);
  const chats = createChatsStorage(db);
  const chat = await chats.create({ name: "Harbor", mode: "game", characterIds: [], connectionId: connection.id });
  assert(chat);
  await chats.patchMetadata(chat.id, { gameSessionStatus: "active", enableAgents: false });

  const generating = app.inject({
    method: "POST",
    url: "/api/game/map/generate",
    payload: { chatId: chat.id, locationType: "harbor", context: "Location: Harbor", connectionId: connection.id },
  });
  await reachedModel;
  // Saved from Chat Settings while the map is being generated.
  await chats.patchMetadata(chat.id, { enableAgents: true, gameNarratorNote: "Keep it rainy." });
  answer();

  const generated = await generating;
  assert.equal(generated.statusCode, 200, generated.body);
  const generatedBody = generated.json() as { map: { id?: string; name: string }; maps: unknown[] };
  assert.equal(generatedBody.map.name, "Harbor Ward");
  assert.equal(generatedBody.maps.length, 1);

  const afterGenerate = JSON.parse((await chats.getById(chat.id))!.metadata) as Record<string, unknown>;
  assert.equal(afterGenerate.enableAgents, true, "a setting saved while the map was generated is kept");
  assert.equal(afterGenerate.gameNarratorNote, "Keep it rainy.", "a key added while the map was generated is kept");
  assert.equal((afterGenerate.gameMap as { name: string }).name, "Harbor Ward", "the new map is saved");
  assert.equal(afterGenerate.activeGameMapId, generatedBody.map.id, "the new map is the active one");

  // A save still being written when the move arrives is kept, and the move marks the destination discovered.
  let releaseSave: () => void = () => undefined;
  const saveHeld = new Promise<void>((done) => (releaseSave = done));
  const saving = chats.patchMetadata(chat.id, async () => {
    await saveHeld;
    return { gameNarratorNote: "Now foggy." };
  });
  const moving = app.inject({
    method: "POST",
    url: "/api/game/map/move",
    payload: { chatId: chat.id, position: "lighthouse" },
  });
  await new Promise((done) => setTimeout(done, 50));
  releaseSave();
  await saving;
  const moved = await moving;
  assert.equal(moved.statusCode, 200, moved.body);
  const movedBody = moved.json() as {
    map: { partyPosition: unknown; nodes: Array<{ id: string; discovered: boolean }> };
  };
  assert.equal(movedBody.map.partyPosition, "lighthouse");
  assert.equal(movedBody.map.nodes.find((node) => node.id === "lighthouse")?.discovered, true);
  const afterMove = JSON.parse((await chats.getById(chat.id))!.metadata) as Record<string, unknown>;
  assert.equal(afterMove.gameNarratorNote, "Now foggy.");
  assert.equal(afterMove.enableAgents, true);
  assert.equal((afterMove.gameMap as { partyPosition: unknown }).partyPosition, "lighthouse");

  // A chat without a map still says so.
  const empty = await chats.create({ name: "Empty", mode: "game", characterIds: [], connectionId: connection.id });
  assert(empty);
  const noMap = await app.inject({
    method: "POST",
    url: "/api/game/map/move",
    payload: { chatId: empty.id, position: "docks" },
  });
  assert.notEqual(noMap.statusCode, 200);
  assert.match(noMap.body, /No map exists for this game/);

  console.log("map-generate-keeps-chat-changes: ok");
} finally {
  await app.close();
  server.close();
  await closeDB?.();
  rmSync(dataDir, { recursive: true, force: true });
}
