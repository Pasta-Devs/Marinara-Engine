import assert from "node:assert/strict";
import { createServer } from "node:http";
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
  assert.match(result.json().error, /ECONNREFUSED/);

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
