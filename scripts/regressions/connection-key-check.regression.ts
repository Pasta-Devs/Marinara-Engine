// A wrong key must fail the test for providers whose /models list is public. A key pasted with a line break is used
// and stored without it.
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { promises as dns } from "node:dns";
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

  // #11903: a stand-in for Vertex AI. As at Google, the model list lives outside the project and refuses API keys, and
  // counting tokens needs the project and the model.
  const project = "/v1/projects/my-project/locations/global";
  const vertexHits: Array<{ url: string; project?: string | string[]; secret: boolean }> = [];
  let listAllowed = true;
  const google = await startFakeProvider((request, response, body) => {
    const send = (status: number, json: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(json));
    };
    const url = new URL(request.url!, "http://localhost");
    if (url.pathname === "/token") return send(200, { access_token: "ya29.signed-in", expires_in: 3600 });
    vertexHits.push({
      url: `${request.method} ${request.url}`,
      project: request.headers["x-goog-user-project"],
      secret: "x-api-key" in request.headers,
    });
    const token = /^Bearer ya29\./u.test(request.headers.authorization ?? "");
    if (url.pathname === "/v1beta1/publishers/google/models") {
      if (!token) return send(401, { error: { message: "API keys are not supported by this API." } });
      if (!listAllowed) return send(403, { error: { message: "Permission denied to list." } });
      const second = url.searchParams.get("pageToken") === "2";
      return send(200, {
        publisherModels: [{ name: `publishers/google/models/${second ? "gemini-b" : "gemini-a"}` }],
        ...(second ? {} : { nextPageToken: "2" }),
      });
    }
    const counted = new RegExp(`^${project}/publishers/google/models/([^/:]+):countTokens$`, "u").exec(url.pathname);
    if (request.method === "POST" && counted) {
      if (!token && request.headers["x-goog-api-key"] !== "good") return send(401, { error: { message: "bad key" } });
      if (!counted[1]!.startsWith("gemini-")) return send(404, { error: { message: "Publisher Model not found." } });
      return JSON.parse(body).contents[0].role === "user" ? send(200, { totalTokens: 1 }) : send(400, {});
    }
    response.writeHead(404, { "content-type": "text/html" });
    response.end("<!DOCTYPE html><title>Error 404 (Not Found)!!1</title>");
  });
  try {
    const { privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });
    const serviceAccount = JSON.stringify({
      client_email: "a@example.com",
      private_key: privateKey,
      token_uri: `${google.origin}/token`,
    });
    const vertexBase = `${google.origin}${project}`;
    const probe = async (apiKey: string, model: string) => {
      vertexHits.length = 0;
      const { id } = await storage.create({
        name: "Vertex",
        provider: "google_vertex",
        baseUrl: vertexBase,
        apiKey,
        model,
      });
      const tested = (await app.inject({ method: "POST", url: `/api/connections/${id}/test` })).json();
      const listed = await app.inject({ method: "GET", url: `/api/connections/${id}/models?refresh=true` });
      return { tested, listed, ids: listed.json().models?.map((model: { id: string }) => model.id) };
    };
    const access = async (apiKey: string) => {
      const payload = { provider: "google_vertex", baseUrl: vertexBase, apiKey };
      return (await app.inject({ method: "POST", url: "/api/connections/check", payload })).json();
    };

    const signedIn = await probe(serviceAccount, "gemini-a");
    assert.equal(signedIn.tested.success, true, JSON.stringify(signedIn.tested));
    assert.deepEqual(signedIn.ids, ["gemini-a", "gemini-b"], signedIn.listed.body);
    assert.deepEqual(vertexHits, [
      { url: `POST ${project}/publishers/google/models/gemini-a:countTokens`, project: undefined, secret: false },
      { url: "GET /v1beta1/publishers/google/models?pageSize=100", project: undefined, secret: false },
      { url: "GET /v1beta1/publishers/google/models?pageSize=100&pageToken=2", project: undefined, secret: false },
    ]);
    assert.equal((await access(serviceAccount)).modelCount, 2);

    // A person's token names the project that the list counts against.
    assert.deepEqual((await probe("ya29.person", "gemini-a")).ids, ["gemini-a", "gemini-b"]);
    assert.equal(vertexHits.at(-1)?.project, "my-project");

    const missing = (await probe(serviceAccount, "no-such-model")).tested;
    assert.equal(missing.success, false, "a model that cannot reply fails the test");
    assert.match(missing.message, /404.*Publisher Model not found/u);

    // An API key gets no list from Google, so Marinara's own is shown and the test still tells good from bad.
    const withKey = await probe("good", "gemini-a");
    assert.equal(withKey.tested.success, true, JSON.stringify(withKey.tested));
    assert.ok(withKey.ids.includes("gemini-3.8-flash"), withKey.listed.body);
    assert.equal((await access("good")).keyOk, true);
    assert.equal((await probe("bad", "gemini-a")).tested.success, false);
    assert.equal((await access("bad")).keyOk, false);

    // An account that may reply but not list models has a working key.
    listAllowed = false;
    const unlisted = await probe(serviceAccount, "gemini-a");
    assert.equal(unlisted.tested.success, true);
    assert.match(unlisted.listed.json().error, /403.*Permission denied to list/u);
    assert.deepEqual(await access(serviceAccount), {
      supported: true,
      reachable: true,
      keyOk: true,
      modelCount: null,
      status: 200,
      error: null,
    });
  } finally {
    await google.close();
  }

  // Kling: Test connection asks for the account's unit packs, which is free, and never starts a clip.
  const { fetch: realFetch } = globalThis;
  const { lookup: realLookup } = dns;
  const klingCalls: string[] = [];
  dns.lookup = (async () => [{ address: "8.8.8.8", family: 4 }]) as typeof dns.lookup;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    klingCalls.push(`${init?.method} ${url.origin}${url.pathname}`);
    const from = Number(url.searchParams.get("start_time"));
    assert.ok(from > 0 && from < Number(url.searchParams.get("end_time")));
    return new Headers(init?.headers).get("authorization") === "Bearer good"
      ? Response.json({ code: 0, message: "SUCCEED", data: { code: 0, resource_pack_subscribe_infos: [] } })
      : Response.json({ code: 1002, message: "Authorization is invalid" }, { status: 401 });
  }) as typeof fetch;
  try {
    const testKling = async (apiKey: string) => {
      const { id } = await storage.create({
        name: "Kling",
        provider: "video_generation",
        videoGenerationSource: "kling",
        videoService: "kling",
        baseUrl: "https://api-singapore.klingai.com",
        apiKey,
        model: "kling-4.0",
      });
      const listed = await app.inject({ method: "GET", url: `/api/connections/${id}/models?refresh=true` });
      assert.deepEqual(
        listed.json().models.map((model: { id: string }) => model.id),
        ["kling-4.5-preview", "kling-4.0", "kling-4.0-flash", "kling-3.0-turbo"],
      );
      return (await app.inject({ method: "POST", url: `/api/connections/${id}/test` })).json();
    };
    assert.equal((await testKling("good")).success, true);
    const refused = await testKling("bad-key");
    assert.equal(refused.success, false);
    assert.equal(refused.errorCode, "AUTH_REJECTED");
    assert.equal(refused.message, "Kling did not accept this API key. Kling says: Authorization is invalid (1002)");
    assert.deepEqual(klingCalls, Array(2).fill("GET https://api-singapore.klingai.com/account/costs"));
  } finally {
    globalThis.fetch = realFetch;
    dns.lookup = realLookup;
  }

  // Test and the live check send a typed key without its line break.
  authorizations.length = 0;
  const typed = { method: "POST", payload: { provider: "custom", baseUrl, apiKey: pasted } } as const;
  const custom = await storage.create({ name: "Typed", provider: "custom", baseUrl, apiKey: "", model: "m" });
  const tested = (await app.inject({ ...typed, url: `/api/connections/${custom.id}/test` })).json();
  assert.equal(tested.success, true, JSON.stringify(tested));
  const checked = (await app.inject({ ...typed, url: "/api/connections/check" })).json();
  assert.equal(checked.modelCount, 0, JSON.stringify(checked));
  // An address that is only half typed gets an answer, also from a provider whose key has its own check.
  const halfTyped = { provider: "nanogpt", baseUrl: "https://", apiKey: "good" };
  const answered = await app.inject({ method: "POST", url: "/api/connections/check", payload: halfTyped });
  assert.equal(answered.statusCode, 200, answered.body);
  assert.ok(answered.json().error, answered.body);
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
