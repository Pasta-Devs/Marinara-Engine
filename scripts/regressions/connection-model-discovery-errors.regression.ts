import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createServer as createSocketServer, type AddressInfo } from "node:net";
import Fastify from "../../packages/server/node_modules/fastify/fastify.js";
import { connectionsRoutes } from "../../packages/server/src/routes/connections.routes.js";
import { createConnectionsStorage } from "../../packages/server/src/services/storage/connections.storage.js";
import { discoverQuietly } from "../../packages/server/src/services/connections/model-discovery.js";
import { createFileNativeDB } from "../../packages/server/src/db/file-backed-store.js";

const provider = createServer((request, response) => {
  const valid = request.headers.authorization === "Bearer valid-key" || request.headers["xi-api-key"] === "valid-key";
  response.writeHead(valid ? 200 : 401, { "content-type": "application/json" });
  response.end(JSON.stringify(valid ? { data: [{ id: "fixture-model" }] } : { error: "Invalid API key" }));
});
const app = Fastify();
try {
  const db = await createFileNativeDB();
  const storage = createConnectionsStorage(db);
  app.decorate("db", db);
  await app.register(connectionsRoutes, { prefix: "/api/connections" });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert.ok(address && typeof address !== "string");
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;
  for (const apiKey of ["bad-key", "", "valid-key"]) {
    const row = await storage.create({ name: "Discovery", provider: "custom", baseUrl, apiKey, model: "" });
    const result = await app.inject({ method: "GET", url: `/api/connections/${row.id}/models` });
    assert.equal(result.statusCode, apiKey === "valid-key" ? 200 : 401, result.body);
    if (apiKey === "valid-key") assert.equal(result.json().models[0].id, "fixture-model");
    else assert.match(result.json().error, /401.*Invalid API key/);
  }
  for (const audioSource of ["openai", "elevenlabs"] as const) {
    const row = await storage.create({
      name: `Audio ${audioSource}`,
      provider: "audio",
      audioSource,
      baseUrl,
      apiKey: audioSource === "openai" ? "valid-key" : "",
      model: "",
    });
    const result = await app.inject({ method: "GET", url: `/api/connections/${row.id}/models` });
    assert.equal(result.statusCode, 200, result.body);
    const ids = result.json().models.map((model: { id: string }) => model.id);
    if (audioSource === "openai") assert.deepEqual(ids, ["fixture-model"]);
    else {
      assert.ok(ids.includes("eleven_multilingual_v2"), "ElevenLabs uses the TTS fallback catalog without a key");
      assert.ok(!ids.includes("fixture-model"));
    }
  }
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  const row = await storage.create({ name: "Offline", provider: "custom", baseUrl, apiKey: "key", model: "" });
  const result = await app.inject({ method: "GET", url: `/api/connections/${row.id}/models` });
  assert.equal(result.statusCode, 502, result.body);
  const from = "The connection is made from the Marinara server; check that the provider is reachable there.";
  assert.deepEqual(result.json(), {
    error: `Failed to fetch models: fetch failed (ECONNREFUSED). ${from}`,
    unreachable: true,
  });

  // A failure without one of Node's codes says its reason, and not what the server sent.
  const notHttp = createSocketServer((socket) => {
    socket.on("error", () => undefined);
    socket.once("data", () => socket.end("SSH-2.0-what-the-server-sent\r\n"));
  });
  await new Promise<void>((resolve) => notHttp.listen(0, "127.0.0.1", resolve));
  try {
    const { port } = notHttp.address() as AddressInfo;
    const listAt = async (baseUrl: string) => {
      const { id } = await storage.create({ name: "No list", provider: "custom", baseUrl, apiKey: "key", model: "" });
      return app.inject({ method: "GET", url: `/api/connections/${id}/models` });
    };
    const garbled = await listAt(`http://127.0.0.1:${port}/v1`);
    assert.equal(garbled.statusCode, 502, garbled.body);
    assert.match(
      garbled.json().error,
      /^Failed to fetch models: fetch failed: Response does not match the HTTP\/1\.1 protocol \([^)]*\)\. The connection /u,
    );
    assert.doesNotMatch(garbled.body, /what-the-server-sent/u);
    assert.equal(garbled.json().unreachable, true);

    // An address the rules refuse answers as before, with the setting that allows it.
    const refused = await listAt("http://10.255.255.1/v1");
    assert.equal(refused.statusCode, 502, refused.body);
    assert.deepEqual(refused.json(), {
      error:
        "Failed to fetch models: Refused to fetch http://10.255.255.1/v1/models: '10.255.255.1' (resolved to " +
        "10.255.255.1) is in a private, loopback, metadata, or reserved IP range. Set PROVIDER_LOCAL_URLS_ENABLED=true " +
        `in your .env file to allow this (changes take effect within ~2s without a restart).. ${from}`,
      blocked: true,
      blockedFlag: "PROVIDER_LOCAL_URLS_ENABLED",
    });
  } finally {
    await new Promise<void>((resolve) => notHttp.close(() => resolve()));
  }

  // A key that no header can carry: nothing was sent, so the provider is not called unreachable, and the key is not quoted.
  const refusedKey = await discoverQuietly({
    ...(await storage.getWithKey(row.id))!,
    apiKey: "sk-madeupfirsthalf\nmadeupsecondhalf",
  });
  if (refusedKey.ok) throw new Error("a header with a line break must not be sent");
  assert.equal(refusedKey.unreachable, false);
  assert.equal(refusedKey.blocked, false);
  assert.equal(
    refusedKey.error,
    "Failed to fetch models: A request header holds a character it cannot carry, often a line break pasted with an " +
      "API key or a custom header. Paste the key or the header again.",
  );

  // A provider that answers with its own failure keeps that status as data for the background readers, and the
  // route body stays as it was: no internal field leaks to the client.
  const rateLimited = createServer((_request, response) => {
    response.writeHead(429, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: "slow down" }));
  });
  await new Promise<void>((resolve) => rateLimited.listen(0, "127.0.0.1", resolve));
  try {
    const limitedAddress = rateLimited.address();
    assert.ok(limitedAddress && typeof limitedAddress !== "string");
    const limitedRow = await storage.create({
      name: "Rate limited",
      provider: "custom",
      baseUrl: `http://127.0.0.1:${limitedAddress.port}/v1`,
      apiKey: "key",
      model: "",
    });
    const quiet = await discoverQuietly((await storage.getWithKey(limitedRow.id))!);
    if (quiet.ok) throw new Error("a 429 must read as a failure");
    assert.equal(quiet.status, 429);
    assert.equal(quiet.transient, true);
    const limited = await app.inject({ method: "GET", url: `/api/connections/${limitedRow.id}/models` });
    assert.equal(limited.statusCode, 502, limited.body);
    assert.equal("providerStatus" in limited.json(), false, "the provider status stays inside the server");
  } finally {
    await new Promise<void>((resolve) => rateLimited.close(() => resolve()));
  }
} finally {
  await app.close();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
}
console.log("connection model discovery errors regression passed");
