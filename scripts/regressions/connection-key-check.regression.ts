// A wrong key must fail the test for providers whose /models list is public. A key pasted with a line break is used
// and stored without it.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify from "../../packages/server/node_modules/fastify/fastify.js";
import { buildKeyCheck } from "../../packages/server/src/services/connections/connection-tests.js";
import { connectionsRoutes } from "../../packages/server/src/routes/connections.routes.js";
import { eq } from "../../packages/server/src/db/file-query.js";
import { apiConnections } from "../../packages/server/src/db/schema/index.js";
import {
  createConnectionAccountsStorage,
  linkConnectionAccounts,
} from "../../packages/server/src/services/storage/connection-accounts.storage.js";
import { createConnectionsStorage } from "../../packages/server/src/services/storage/connections.storage.js";
import { decryptApiKey, encryptApiKey } from "../../packages/server/src/utils/crypto.js";
import { startFakeProvider } from "./fixtures/fake-provider.js";

assert.deepEqual(buildKeyCheck("nanogpt", "https://nano-gpt.com/api/v1"), {
  url: "https://nano-gpt.com/api/check-balance",
  method: "POST",
});
assert.equal(buildKeyCheck("openrouter", "https://openrouter.ai/api/v1/")?.url, "https://openrouter.ai/api/v1/key");
assert.equal(buildKeyCheck("openai", "https://api.openai.com/v1"), null);

const previousDirectory = process.env.FILE_STORAGE_DIR;
const directory = mkdtempSync(join(tmpdir(), "marinara-test-key-check-"));
process.env.FILE_STORAGE_DIR = directory;
process.env.PROVIDER_LOCAL_URLS_ENABLED = "true";

const hits: string[] = [];
const authorizations: Array<string | undefined> = [];
const provider = await startFakeProvider((request, response) => {
  hits.push(`${request.method} ${request.url}`);
  authorizations.push(request.headers.authorization);
  const ok = request.url === "/v1/models" || request.headers.authorization === "Bearer good";
  response.writeHead(ok ? 200 : 401, { "content-type": "application/json" });
  response.end(JSON.stringify(ok ? { data: [] } : { error: "bad key" }));
});
const { createFileNativeDB } = await import("../../packages/server/src/db/file-backed-store.js");
const db = await createFileNativeDB();
const storage = createConnectionsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(connectionsRoutes, { prefix: "/api/connections" });
const baseUrl = `${provider.origin}/v1`;

try {
  const test = async (apiKey: string) => {
    const row = await storage.create({ name: "OR", provider: "openrouter", baseUrl, apiKey, model: "m" });
    return (await app.inject({ method: "POST", url: `/api/connections/${row.id}/test` })).json();
  };
  const bad = await test("fake");
  assert.equal(bad.success, false, JSON.stringify(bad));
  assert.match(bad.message, /401/);
  assert.equal((await test("good")).success, true);
  assert.ok(hits.includes("GET /v1/key"), hits.join());

  // A key wrapped over two lines, with another line break at its end. The space inside is not ours to change.
  const pasted = " sk-madeupfirsthalf\r\nmadeup secondhalf\n";
  const clean = "sk-madeupfirsthalfmadeup secondhalf";
  const accounts = createConnectionAccountsStorage(db);
  const nanogpt = { provider: "nanogpt" as const, baseUrl, apiKey: pasted, managementToken: pasted };
  const read = async (id: string) => (await storage.getWithKey(id))?.apiKey;
  const row = await storage.create({ name: "Pasted", model: "m", ...nanogpt });
  assert.equal(await read(row.id), clean);
  assert.equal(await storage.getManagementToken(row.id), clean);
  await storage.update(row.id, { apiKey: "other", managementToken: "other" });
  await storage.update(row.id, { apiKey: pasted, managementToken: pasted });
  assert.equal(decryptApiKey((await storage.getById(row.id))!.apiKeyEncrypted), clean, "stored clean");
  assert.equal(await storage.getManagementToken(row.id), clean);
  const account = await accounts.create({ name: "Pasted", ...nanogpt });
  const changed = await accounts.update(account.id, { apiKey: `${pasted}2`, managementToken: `${pasted}2` });
  for (const [stored, key] of [
    [account, clean],
    [changed!, `${clean}2`],
  ] as const) {
    assert.equal(decryptApiKey(stored.apiKeyEncrypted), key);
    assert.equal(decryptApiKey(stored.managementTokenEncrypted), key);
  }

  // Google Cloud's service account key is a JSON file of several lines, and stays the same JSON.
  const service = { client_email: "a@example.com", private_key: "-----BEGIN-----\nmade up\n-----END-----\n" };
  const vertex = { name: "Vertex", provider: "google_vertex" as const, baseUrl, model: "m" };
  const file = await storage.create({ ...vertex, apiKey: JSON.stringify(service, null, 2) });
  assert.deepEqual(JSON.parse((await read(file.id))!), service);

  // Test and the live check send a typed key without its line break.
  authorizations.length = 0;
  const typed = { method: "POST", payload: { provider: "custom", baseUrl, apiKey: pasted } } as const;
  const custom = await storage.create({ name: "Typed", provider: "custom", baseUrl, apiKey: "", model: "m" });
  const tested = (await app.inject({ ...typed, url: `/api/connections/${custom.id}/test` })).json();
  assert.equal(tested.success, true, JSON.stringify(tested));
  const checked = (await app.inject({ ...typed, url: "/api/connections/check" })).json();
  assert.equal(checked.modelCount, 0, JSON.stringify(checked));
  assert.deepEqual(authorizations, [`Bearer ${clean}`, `Bearer ${clean}`]);

  // A key saved before keys were cleaned is cleaned when it is read, and still shares a Connection with its clean twin.
  const twins = [];
  for (const name of ["Saved earlier", "Saved now"]) {
    twins.push(await storage.create({ name, provider: "custom", baseUrl, apiKey: `${pasted}twin`, model: name }));
  }
  const earlier = encryptApiKey(`${pasted}twin`);
  await db.update(apiConnections).set({ apiKeyEncrypted: earlier }).where(eq(apiConnections.id, twins[0]!.id));
  assert.equal(await read(twins[0]!.id), `${clean}twin`);
  await linkConnectionAccounts(db);
  const [first, second] = await Promise.all(twins.map(async ({ id }) => (await storage.getById(id))!.accountId));
  assert.ok(first);
  assert.equal(first, second);
  assert.equal((await linkConnectionAccounts(db)).detached, 0);
} finally {
  await app.close();
  await provider.close();
  if (previousDirectory === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousDirectory;
  rmSync(directory, { recursive: true, force: true });
}
console.log("connection key check regression passed");
