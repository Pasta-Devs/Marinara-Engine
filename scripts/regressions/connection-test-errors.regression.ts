// Connection Test failures keep their real cause. A private host the server guard refuses
// must surface its own code (the client words it, naming the flag), not a bare "network"; and a
// speech row's Test must send the row's key the same way the voice path does. A request that gets no
// answer says why, from the error's cause, without a key or what the server sent. A refused header is not quoted.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Fastify from "../../packages/server/node_modules/fastify/fastify.js";
import { connectionsRoutes } from "../../packages/server/src/routes/connections.routes.js";
import { connectionAccountsRoutes } from "../../packages/server/src/routes/connection-accounts.routes.js";
import { createConnectionsStorage } from "../../packages/server/src/services/storage/connections.storage.js";
import { errorMessageWithCause, errorMessageWithReason } from "../../packages/server/src/utils/error-reason.js";
import { startFakeProvider } from "./fixtures/fake-provider.js";

const previousDirectory = process.env.FILE_STORAGE_DIR;
const directory = mkdtempSync(join(tmpdir(), "marinara-test-errors-"));
process.env.FILE_STORAGE_DIR = directory;
delete process.env.PROVIDER_LOCAL_URLS_ENABLED;
delete process.env.TTS_LOCAL_URLS_ENABLED;

const authorizations: Array<string | undefined> = [];
const provider = await startFakeProvider((request, response) => {
  authorizations.push(request.headers.authorization);
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ data: [] }));
});

const { createFileNativeDB } = await import("../../packages/server/src/db/file-backed-store.js");
const db = await createFileNativeDB();
const storage = createConnectionsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(connectionsRoutes, { prefix: "/api/connections" });
await app.register(connectionAccountsRoutes, { prefix: "/api/connection-accounts" });
const baseUrl = `${provider.origin}/v1`;

try {
  // Guard refuses a private (non-loopback) host: the decision Test reports why.
  const decision = await storage.create({
    name: "Private decision",
    provider: "decision",
    baseUrl: "http://10.255.255.1/v1",
    apiKey: "k",
    model: "m",
    decisionSource: "openai_compatible",
  });
  const refused = await app.inject({ method: "POST", url: `/api/connections/${decision.id}/test` });
  const refusedBody = refused.json();
  assert.equal(refusedBody.success, false, refused.body);
  assert.equal(refusedBody.errorCode, "private_address");

  // A speech row's Test sends its key as a Bearer header, as /tts/speak does.
  process.env.TTS_LOCAL_URLS_ENABLED = "true";
  const audio = await storage.create({
    name: "Voice",
    provider: "audio",
    baseUrl,
    apiKey: "audio-key",
    model: "",
    audioSource: "openai",
  });
  const tested = await app.inject({ method: "POST", url: `/api/connections/${audio.id}/test` });
  assert.equal(tested.json().success, true, tested.body);
  assert.deepEqual(authorizations, ["Bearer audio-key"]);

  // The Add window's case: the row is linked to an account, its own key is empty.
  const account = await app.inject({
    method: "POST",
    url: "/api/connection-accounts",
    payload: { name: "Shared", provider: "custom", baseUrl, apiKey: "account-key", model: "m" },
  });
  assert.equal(account.statusCode, 201, account.body);
  const linked = await storage.create({
    name: "Linked voice",
    provider: "audio",
    baseUrl,
    apiKey: "",
    model: "",
    audioSource: "openai",
    accountId: account.json().account.id,
  });
  authorizations.length = 0;
  const linkedTest = await app.inject({ method: "POST", url: `/api/connections/${linked.id}/test` });
  assert.equal(linkedTest.json().success, true, linkedTest.body);
  assert.deepEqual(authorizations, ["Bearer account-key"]);

  // Nothing listens there any more: each test names the refused connection, once.
  const stopped = await startFakeProvider(() => undefined);
  await stopped.close();
  const run = async (origin: string, test: string) => {
    const { id } = await storage.create({
      name: "No answer",
      provider: "custom",
      baseUrl: `${origin}/v1`,
      apiKey: "closed-key",
      model: "m",
      embeddingModel: "e",
    });
    return (await app.inject({ method: "POST", url: `/api/connections/${id}/${test}` })).json();
  };
  const reason = `fetch failed: connect ECONNREFUSED 127.0.0.1:${stopped.port}`;
  assert.equal((await run(stopped.origin, "test")).message, `Connection failed: ${reason}`);
  // The test message is read by the user, so the overhaul says it in words (reachability.ts).
  assert.equal(
    (await run(stopped.origin, "test-message")).error,
    `The server refused the connection (ECONNREFUSED 127.0.0.1:${stopped.port}). It may be off. ` +
      "The connection is made from the Marinara server; check that the server is reachable there.",
  );
  assert.equal((await run(stopped.origin, "test-embedding")).message, reason);
  // `localhost` is tried on both its addresses, so Node reports two failures under an empty message.
  assert.match(
    (await run(`http://localhost:${stopped.port}`, "test")).message,
    new RegExp(`^Connection failed: fetch failed: connect ECONNREFUSED \\S+:${stopped.port}$`, "u"),
  );

  // An address the rules refuse answers as before.
  assert.equal(
    (await run("http://10.255.255.1", "test")).message,
    "Connection failed: Refused to fetch http://10.255.255.1/v1/models: '10.255.255.1' (resolved to 10.255.255.1) is " +
      "in a private, loopback, metadata, or reserved IP range. Set PROVIDER_LOCAL_URLS_ENABLED=true in your .env file " +
      "to allow this (changes take effect within ~2s without a restart).",
  );

  // What a cause may add, and what it may not.
  const failed = (cause: unknown) => errorMessageWithReason(new TypeError("fetch failed", { cause }));
  const broken = new TypeError("terminated", { cause: new Error("other side closed") });
  assert.equal(errorMessageWithReason(new Error("terminated", { cause: broken })), "terminated: other side closed");
  assert.equal(failed(new Error("fetch failed")), "fetch failed");
  assert.equal(failed(undefined), "fetch failed");
  assert.equal(failed("not an error"), "fetch failed");
  assert.equal(errorMessageWithReason("not an error"), "Unknown error");
  assert.equal(failed(new Error("one\n  two ")), "fetch failed: one two");
  assert.equal(failed(new Error("n".repeat(5_000))), `fetch failed: ${"n".repeat(300)}…`);
  const secret = "Bearer abcdefghijklmnopqrstuvwxyz";
  assert.equal(failed(new Error(`Bad value ${secret}`)), "fetch failed: Bad value Bearer [redacted]");
  // Safari quotes a header value it refuses; a JSON error quotes the reply; OkHttp, on Android, quotes the first line.
  assert.equal(failed(new TypeError(`Header 'x-token' has invalid value: '${secret}'`)), "fetch failed");
  const unreadable = new Error("Unreadable reply", { cause: new SyntaxError('Unexpected token, "the reply"') });
  assert.equal(errorMessageWithReason(unreadable), "Unreadable reply");
  assert.equal(failed(new Error("Unexpected status line: the reply")), "fetch failed: Unexpected status line");

  // A header value with a line break is refused before anything is sent, and Node and Safari quote it whole.
  const halves = ["sk-madeupfirsthalf", "madeupsecondhalf"];
  const value = `Bearer ${halves.join("\n")}`;
  const refusals: Error[] = [];
  for (const build of [() => new Headers({ authorization: value }), () => new Headers().set("x-api-key", value)]) {
    assert.throws(build, (error: Error) => refusals.push(error) > 0 && error.message.includes(value));
  }
  refusals.push(new TypeError(`Header 'authorization' has invalid value: '${value}'`));
  const plain =
    "A request header holds a character it cannot carry, often a line break pasted with an API key or a custom header. " +
    "Paste the key or the header again.";
  for (const error of refusals) {
    assert.equal(errorMessageWithReason(error), plain);
    assert.equal(errorMessageWithCause(error, 300_000), plain);
    assert.equal(
      errorMessageWithCause(new Error("Captioning failed", { cause: error })),
      `Captioning failed: ${plain}`,
    );
    // Under fetch's own failure it is one of the reply's headers that a phone's web view refused.
    assert.equal(errorMessageWithCause(new TypeError("fetch failed", { cause: error })), "fetch failed");
  }
  // A key that reaches an error another way is not shown whole; other messages stay as they are.
  for (const say of [errorMessageWithReason, errorMessageWithCause]) {
    assert.equal(say(new Error(`Wrong key ${halves.join("")}`)), "Wrong key sk-[redacted]");
    assert.equal(say(new Error("OpenAI API error 401: Incorrect key")), "OpenAI API error 401: Incorrect key");
  }
} finally {
  await app.close();
  await provider.close();
  if (previousDirectory === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousDirectory;
  rmSync(directory, { recursive: true, force: true });
}
console.log("connection test errors regression passed");
