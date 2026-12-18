import assert from "node:assert/strict";
import { request } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { brotliDecompressSync, gunzipSync } from "node:zlib";

const dataDir = await mkdtemp(join(tmpdir(), "marinara-chat-list-payload-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const { chats } = await import("../../packages/server/src/db/schema/chats.js");
const { chatsRoutes } = await import("../../packages/server/src/routes/chats.routes.js");
const { compressJsonHook } = await import("../../packages/server/src/platform/compress-json.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");

const db = await getDB();
const metadata = { summary: "A retained story detail. ".repeat(200_000), tags: ["payload-proof"] };
const embedding = JSON.stringify(Array.from({ length: 160_000 }, (_, i) => (i % 1000) / 1000));
await db.insert(chats).values({
  id: "payload-proof",
  name: "Retained chat",
  mode: "roleplay",
  characterIds: "[]",
  metadata: JSON.stringify(metadata),
  embedding,
  writeOrdinalCounter: 42,
  lastMessageAt: "2026-10-30T00:00:00.000Z",
  createdAt: "2026-10-30T00:00:00.000Z",
  updatedAt: "2026-10-30T00:00:00.000Z",
});
const app = Fastify();
app.decorate("db", db);
app.addHook("onSend", compressJsonHook);
await app.register(chatsRoutes, { prefix: "/api/chats" });
await app.listen({ host: "127.0.0.1", port: 0 });
const { port } = app.server.address() as AddressInfo;
const storage = createChatsStorage(db);

after(async () => {
  await app.close();
  await closeDB();
  await rm(dataDir, { recursive: true, force: true });
});

function get(encoding?: string) {
  return new Promise<{ headers: Record<string, string | string[] | undefined>; body: Buffer }>((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port, path: "/api/chats", headers: encoding ? { "accept-encoding": encoding } : {} },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => resolve({ headers: res.headers, body: Buffer.concat(chunks) }));
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end();
  });
}

test("chat lists retain public metadata without returning stored vectors or write counters", async () => {
  const result = await get();
  const [chat] = JSON.parse(result.body.toString());
  assert.ok(!Object.hasOwn(chat, "embedding"), "the list does not transfer the internal embedding");
  assert.ok(!Object.hasOwn(chat, "writeOrdinalCounter"), "the list does not transfer the internal counter");
  assert.equal(chat.id, "payload-proof");
  assert.deepEqual(chat.characterIds, []);
  assert.deepEqual(chat.metadata, metadata, "complete public metadata is retained, including large summaries");
  const stored = await storage.getById("payload-proof");
  assert.equal(stored?.embedding, embedding, "response projection never removes the stored vector");
  assert.equal(stored?.writeOrdinalCounter, 42);
});

test("large returned chat lists compress over real HTTP and stay plain for internal injection", async () => {
  for (const encoding of ["br", "gzip"] as const) {
    const response = await get(encoding);
    assert.equal(response.headers["content-encoding"], encoding, "lists over 4 MiB still compress");
    const body = encoding === "br" ? brotliDecompressSync(response.body) : gunzipSync(response.body);
    assert.ok(body.length > 4 * 1024 * 1024, "the proof exercises an above-cap body after projection too");
    assert.ok(response.body.length < body.length / 10);
    assert.deepEqual(JSON.parse(body.toString())[0].metadata, metadata);
    assert.match(String(response.headers.vary), /Accept-Encoding/i);
    assert.equal(Number(response.headers["content-length"]), response.body.length);
  }
  const plain = await get("identity");
  assert.equal(plain.headers["content-encoding"], undefined);
  assert.deepEqual(JSON.parse(plain.body.toString())[0].metadata, metadata);
  assert.match(String(plain.headers.vary), /Accept-Encoding/i);
  const internal = await app.inject({ url: "/api/chats", headers: { "accept-encoding": "br, gzip" } });
  assert.equal(internal.headers["content-encoding"], undefined);
  assert.deepEqual(internal.json()[0].metadata, metadata);
});

test("the app's list view leaves out heavy metadata and keeps the rest (#10579)", async () => {
  const response = await app.inject({ url: "/api/chats?view=list" });
  assert.equal(response.statusCode, 200);
  const [chat] = response.json();
  assert.equal(chat.id, "payload-proof");
  assert.deepEqual(chat.metadata, { tags: metadata.tags }, "the list view drops the summary and keeps other metadata");
  assert.ok(!Object.hasOwn(chat, "embedding"), "the list view does not transfer the internal embedding either");
  assert.equal((await app.inject({ url: "/api/chats?view=full" })).statusCode, 400, "an unknown view is refused");
});

test("the list filters by mode and the counts cover the chats it shows", async () => {
  const { replaceBuiltInAgentDefinitions } = await import("../../packages/shared/dist/index.js");
  replaceBuiltInAgentDefinitions([
    {
      id: "story-planner",
      name: "Story Planner",
      description: "Counts fixture",
      phase: "pre_generation",
      enabledByDefault: false,
      category: "utility",
      defaultTools: [],
      defaultSettings: {},
      defaultPromptTemplate: "Fixture",
      packageId: "story-writer",
    },
    {
      id: "story-editor",
      name: "Story Editor",
      description: "Counts fixture",
      phase: "post_processing",
      enabledByDefault: false,
      category: "utility",
      defaultTools: [],
      defaultSettings: {},
      defaultPromptTemplate: "Fixture",
      packageId: "story-writer",
    },
  ]);
  const agentsOn = (ids: string[]) => JSON.stringify({ enableAgents: true, activeAgentIds: ids });
  const row = (id: string, mode: string, updatedAt: string, characterIds: string[], metadata = "{}") => ({
    id,
    name: id,
    mode,
    characterIds: JSON.stringify(characterIds),
    metadata,
    createdAt: updatedAt,
    updatedAt,
  });
  await db
    .insert(chats)
    .values([
      row(
        "count-roleplay",
        "roleplay",
        "2026-10-29T00:00:00.000Z",
        ["ana", "ben"],
        agentsOn(["story-planner", "story-editor"]),
      ),
      row("count-game", "game", "2026-10-28T00:00:00.000Z", ["ana"], agentsOn(["story-planner", "loose-agent"])),
      row(
        "count-conversation",
        "conversation",
        "2026-10-27T00:00:00.000Z",
        ["ben"],
        JSON.stringify({ activeAgentIds: ["story-planner"] }),
      ),
      row(
        "count-mari-home",
        "conversation",
        "2026-10-26T00:00:00.000Z",
        ["ana"],
        JSON.stringify({ internalAssistant: "professor-mari" }),
      ),
    ]);

  const filtered = await app.inject({ url: "/api/chats?view=list&mode=game,roleplay" });
  assert.equal(filtered.statusCode, 200);
  assert.deepEqual(
    filtered.json().map((chat: { id: string }) => chat.id),
    ["payload-proof", "count-roleplay", "count-game"],
    "only chats in the asked modes, in the list's own order",
  );
  assert.deepEqual(
    (await app.inject({ url: "/api/chats?mode=conversation" })).json().map((chat: { id: string }) => chat.id),
    ["count-conversation"],
    "Mari's Home threads stay hidden from a filtered list",
  );
  assert.equal(
    (await app.inject({ url: "/api/chats?mode=roleplay,story" })).statusCode,
    400,
    "an unknown mode is refused",
  );
  assert.equal(
    (await app.inject({ url: "/api/chats?mode=roleplay&mode=game" })).statusCode,
    400,
    "a repeated mode is refused, not a server error",
  );

  const counts = async (by: string) => (await app.inject({ url: `/api/chats/counts?by=${by}` })).json();
  assert.deepEqual(
    await counts("mode"),
    { roleplay: 2, game: 1, conversation: 1 },
    "Mari's Home thread is not counted",
  );
  assert.deepEqual(await counts("character"), { ana: 2, ben: 2 });
  assert.deepEqual(
    await counts("package"),
    { "story-writer": 2, "loose-agent": 1 },
    "a package counts once per chat with agents on; an agent no package owns counts under its own id",
  );
  for (const url of ["/api/chats/counts", "/api/chats/counts?by=folder"]) {
    const refused = await app.inject({ url });
    assert.equal(refused.statusCode, 400, `${url} is refused`);
  }
});
