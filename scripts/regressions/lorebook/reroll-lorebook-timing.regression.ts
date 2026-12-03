import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A reroll (regenerate / new swipe) is another take on the same reply, not a new turn: it must leave the chat's
// lorebook sticky, cooldown, delay and ephemeral counters where the original reply left them (#10187).
const dir = mkdtempSync(join(tmpdir(), "marinara-reroll-lore-"));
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
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");

const provider = createServer(async (request, response) => {
  for await (const _chunk of request) void _chunk;
  const content = "The lantern sways.";
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});
const db = await getDB();
const chats = createChatsStorage(db);
const lorebooks = createLorebooksStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  assert.ok(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Local reroll lore fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 32768,
  });
  const chat = (await chats.create({
    name: "Reroll lore timing",
    mode: "roleplay",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: null,
  }))!;
  const book = (await lorebooks.create({ name: "Timed lore" }))!;
  const timed = { sticky: 3, cooldown: 3, delay: 2, ephemeral: 3 } as const;
  const ids: Record<string, string> = {};
  for (const [field, value] of Object.entries(timed)) {
    const entry = await lorebooks.createEntry({
      lorebookId: book.id,
      name: field,
      content: `LORE_${field.toUpperCase()}`,
      keys: ["lantern"],
      [field]: value,
    });
    ids[field] = entry!.id;
  }
  await chats.patchMetadata(chat.id, { enableAgents: false, enableTools: false, activeLorebookIds: [book.id] });

  const generate = async (regenerateMessageId?: string) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, streaming: true, regenerateMessageId },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.ok(!response.body.includes('"type":"error"'), response.body);
  };
  const lorebookState = async () => {
    const meta = JSON.parse((await chats.getById(chat.id))!.metadata);
    return { entryTimingStates: meta.entryTimingStates, entryStateOverrides: meta.entryStateOverrides };
  };

  await chats.createMessage({ chatId: chat.id, role: "user", content: "I raise the lantern." });
  await generate();
  const afterTurn = await lorebookState();
  // Control: the real turn advanced every counter, so the fixture exercises each kind of timing.
  assert.equal(afterTurn.entryTimingStates?.[ids.sticky!]?.stickyCount, 3, "A new turn starts the sticky hold");
  assert.equal(afterTurn.entryTimingStates?.[ids.cooldown!]?.cooldownRemaining, 3, "A new turn starts the cooldown");
  assert.equal(afterTurn.entryTimingStates?.[ids.delay!]?.delayRemaining, 1, "A new turn counts the delay down");
  assert.equal(afterTurn.entryStateOverrides?.[ids.ephemeral!]?.ephemeral, 2, "A new turn spends an ephemeral use");

  const reply = (await chats.listMessages(chat.id)).at(-1)!;
  assert.equal(reply.role, "assistant");
  for (const swipe of [1, 2]) {
    await generate(reply.id);
    assert.deepEqual(await lorebookState(), afterTurn, `Reroll ${swipe} leaves lorebook timing where the turn left it`);
    const rerolled = (await chats.getMessage(reply.id))!;
    assert.equal(rerolled.activeSwipeIndex, swipe, "The reroll adds a swipe to the same reply");
    const scan = JSON.parse(rerolled.extra ?? "{}").lorebookScan;
    assert.ok(
      scan?.activatedEntries?.some((entry: { id: string }) => entry.id === ids.sticky),
      "The rerolled swipe still records its own lorebook scan",
    );
  }

  // Control: the next real turn still advances the counters.
  await chats.createMessage({ chatId: chat.id, role: "user", content: "I walk on." });
  await generate();
  const nextTurn = await lorebookState();
  assert.equal(nextTurn.entryTimingStates?.[ids.sticky!]?.stickyCount, 2, "The next turn counts the sticky hold down");
  assert.equal(nextTurn.entryTimingStates?.[ids.cooldown!]?.cooldownRemaining, 2, "The next turn counts cooldown down");
} finally {
  provider.closeAllConnections();
  await new Promise<void>((done) => provider.close(() => done()));
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("Rerolls leave lorebook sticky, cooldown, delay and ephemeral counters where the turn left them.");
