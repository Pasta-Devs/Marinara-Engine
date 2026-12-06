/**
 * A Max context window the user typed is never replaced by the app-open refresh, whatever the server reports
 * (user panel p4-01: 12288 came back as 32768 "assumed" after a reload). A size the server reported that equals the
 * 32K fallback reads as the server's, not as assumed (p4-08).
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
const { connectionMaxContextOrigin, mayRefreshConnectionMaxContext } =
  await import("../../../packages/shared/src/index.js");

// The UI's reading of a saved size.
assert.equal(connectionMaxContextOrigin(32768, "server"), "server", "a reported 32K is the server's, not assumed");
assert.equal(connectionMaxContextOrigin(32768, ""), "assumed");
assert.equal(connectionMaxContextOrigin(128000, undefined), "assumed");
assert.equal(connectionMaxContextOrigin(12288, ""), "unknown");
assert.equal(connectionMaxContextOrigin(12288, "user"), "user");
assert.equal(connectionMaxContextOrigin(12288, "bogus"), "unknown");
assert.equal(mayRefreshConnectionMaxContext(12288, "user"), false);
assert.equal(mayRefreshConnectionMaxContext(32768, "user"), false, "a typed 32K is the user's too");
assert.equal(mayRefreshConnectionMaxContext(12288, ""), false, "an unrecorded size the user may have typed stays");
assert.equal(mayRefreshConnectionMaxContext(32768, ""), true);
assert.equal(mayRefreshConnectionMaxContext(8192, "server"), true);
assert.equal(mayRefreshConnectionMaxContext(8192, "catalog"), true);

let reported = 32768;
const server = createServer((req, res) => {
  if (req.method === "GET" && req.url === "/v1/models") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ data: [{ id: "fixture", context_length: reported }] }));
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

  // A new local Model with no size: the 32K fallback, then the server's own 32K is recorded as the server's.
  const fresh = (await connections.create({ name: "Local", provider: "custom", baseUrl, model: "fixture" }))!;
  assert.equal(fresh.maxContext, 32768);
  assert.equal(connectionMaxContextOrigin(fresh.maxContext, fresh.maxContextSource), "assumed");
  assert.deepEqual(await refresh(), [fresh.id]);
  assert.equal((await read(fresh.id)).maxContext, 32768);
  assert.equal((await read(fresh.id)).maxContextSource, "server");
  assert.deepEqual(await refresh(), [], "an unchanged server value is not rewritten again");

  // The user types 12288 (the editor's PATCH names no source): it is the user's and survives every refresh.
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

  // A Model saved before sources were recorded keeps a size that is not a fallback (the user may have typed it).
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
