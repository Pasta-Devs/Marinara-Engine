/**
 * A Max context window the user typed is never replaced by the app-open refresh, whatever the connection's own
 * server reports. Sizes from the server or the model list may still be corrected.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-user-context-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { connectionsRoutes } = await import("../../../packages/server/src/routes/connections.routes.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { mayRefreshConnectionMaxContext } = await import("../../../packages/shared/src/index.js");

assert.equal(mayRefreshConnectionMaxContext(12288, "user"), false);
assert.equal(mayRefreshConnectionMaxContext(128000, "user"), false, "a typed 128K is the user's too");
assert.equal(mayRefreshConnectionMaxContext(12288, ""), false, "an unrecorded size the user may have typed stays");
assert.equal(mayRefreshConnectionMaxContext(12288, undefined), false);
assert.equal(mayRefreshConnectionMaxContext(128000, ""), true, "the fallback size may be corrected");
assert.equal(mayRefreshConnectionMaxContext(8192, "server"), true);
assert.equal(mayRefreshConnectionMaxContext(8192, "catalog"), true);

let reported = 32768;
const server = createServer((req, res) => {
  // A llama.cpp server reports the context it was started with.
  if (req.method === "GET" && req.url === "/props") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ default_generation_settings: { n_ctx: reported } }));
    return;
  }
  res.writeHead(404).end();
});
const db = await getDB();
const connections = createConnectionsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.setErrorHandler((await import("../../../packages/server/src/middleware/error-handler.js")).errorHandler);
await app.register(connectionsRoutes, { prefix: "/api/connections" });
try {
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;
  const refresh = async () =>
    (await app.inject({ method: "POST", url: "/api/connections/refresh-local-context" })).json().updated as string[];
  const read = async (id: string) => (await connections.getById(id))!;

  // A new local connection with no size gets the fallback, which the server's own size replaces.
  const fresh = (await connections.create({ name: "Local", provider: "custom", baseUrl, model: "fixture" }))!;
  assert.equal(fresh.maxContext, 128000);
  assert.deepEqual(await refresh(), [fresh.id]);
  assert.equal((await read(fresh.id)).maxContext, 32768);
  assert.equal((await read(fresh.id)).maxContextSource, "server");
  assert.deepEqual(await refresh(), [], "an unchanged server value is not rewritten again");

  // The user types 12288 (the PATCH names no source): it is the user's and survives every refresh.
  const patched = await app.inject({
    method: "PATCH",
    url: `/api/connections/${fresh.id}`,
    payload: { maxContext: 12288 },
  });
  assert.equal(patched.statusCode, 200);
  assert.equal((await read(fresh.id)).maxContextSource, "user");
  reported = 65536;
  assert.deepEqual(await refresh(), []);
  assert.equal((await read(fresh.id)).maxContext, 12288, "a value the user set is never overwritten");

  // A save that resends the same size (other fields changed) keeps it the user's.
  await app.inject({ method: "PATCH", url: `/api/connections/${fresh.id}`, payload: { maxContext: 12288, name: "L" } });
  assert.equal((await read(fresh.id)).maxContextSource, "user");
  assert.deepEqual(await refresh(), []);
  assert.equal((await read(fresh.id)).maxContext, 12288);

  // The editor sends the source it tracked: a model-list pick may be corrected by the server again.
  await app.inject({
    method: "PATCH",
    url: `/api/connections/${fresh.id}`,
    payload: { maxContext: 8192, maxContextSource: "catalog" },
  });
  assert.deepEqual(await refresh(), [fresh.id]);
  assert.equal((await read(fresh.id)).maxContext, 65536);

  // A connection saved before sources were recorded keeps a size that is not the fallback.
  const legacy = (await connections.create({
    name: "Legacy",
    provider: "custom",
    baseUrl,
    model: "fixture",
    maxContext: 12288,
  }))!;
  assert.equal(legacy.maxContextSource, "");
  assert.deepEqual(await refresh(), []);
  assert.equal((await read(legacy.id)).maxContext, 12288);

  // A copy keeps where its size came from.
  const copy = await connections.duplicate(fresh.id);
  if (copy) assert.equal((await read(copy.id)).maxContextSource, (await read(fresh.id)).maxContextSource);
} finally {
  server.closeAllConnections();
  await new Promise<void>((done) => server.close(() => done()));
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}

console.log("user context size kept: ok");
