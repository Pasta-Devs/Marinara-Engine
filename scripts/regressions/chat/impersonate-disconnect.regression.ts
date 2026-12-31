// A real HTTP disconnect in the middle of a streamed generation (a mobile app backgrounded and its socket dropped).
// Normal, guided and impersonate generations all keep running and save their reply. An explicit Stop through
// POST /generate/abort still cancels an impersonate run. A run that fails after the disconnect leaves its reason in
// GET /generate/status (#11882), and a rate-limited one says what it waits for (#11883).
import assert from "node:assert/strict";
import { request as httpRequest, type ServerResponse } from "node:http";
import { createRequire } from "node:module";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("impersonate-disconnect");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
process.env.PROVIDER_LOCAL_URLS_ENABLED = "true";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");

// The provider streams one chunk, then holds the response open until the test releases it.
let held = Promise.withResolvers<ServerResponse>();
/** While set, the provider refuses every request as rate limited and names this many seconds to wait. */
let retryAfter: number | null = null;
let refusals = 0;
const provider = await startFakeProvider((_request, response) => {
  if (retryAfter !== null) {
    refusals += 1;
    response.writeHead(429, { "content-type": "application/json", "retry-after": String(retryAfter) });
    response.end(JSON.stringify({ error: { message: "Too many requests today.", code: 429 } }));
    return;
  }
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.write(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "Half " }, finish_reason: null }] })}\n\n`,
  );
  held.resolve(response);
});
const finish = (response: ServerResponse) => {
  response.write(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "a reply." }, finish_reason: null }] })}\n\n`,
  );
  response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\n`);
  response.end("data: [DONE]\n\n");
};

const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
const streamClosed = new Map<string, ReturnType<typeof Promise.withResolvers<void>>>();
app.addHook("preHandler", (request, reply, done) => {
  if (request.url === "/api/generate/" || request.url === "/api/generate") {
    const chatId = (request.body as { chatId: string }).chatId;
    reply.raw.once("close", () => streamClosed.get(chatId)?.resolve());
  }
  done();
});
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });

async function waitUntil(check: () => Promise<boolean>, description: string) {
  const deadline = Date.now() + 10_000;
  while (!(await check())) {
    assert.ok(Date.now() < deadline, description);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const results: Record<string, { survived: boolean; saved: string }> = {};
let stopped: { saved: string } | null = null;
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Disconnect fixture",
    provider: "openrouter",
    baseUrl: `${provider.origin}/openrouter.ai/api/v1`,
    model: "meta-llama/llama-3.3-70b-instruct",
    apiKey: "fixture",
    maxContext: 32768,
    maxTokensOverride: 512,
  });
  assert(connection);
  const alice = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Alice" }));
  assert(alice);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({
    name: "Disconnect fixture",
    parameters: { maxTokens: 512, maxContext: 32768 },
    wrapFormat: "xml",
  });
  assert(preset);
  await presets.createSection({ presetId: preset.id, identifier: "rules", name: "Rules", content: "Rules." });
  await presets.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "Chat History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  await app.listen({ host: "127.0.0.1", port: 0 });
  const appAddress = app.server.address();
  assert(appAddress && typeof appAddress === "object");
  const appUrl = `http://127.0.0.1:${appAddress.port}`;

  const cases = {
    normal: {},
    guided: { generationGuide: "Alice opens the door.", generationGuideSource: "guide" },
    impersonate: { impersonate: true, userMessage: "wave at Alice" },
    "impersonate-stop": { impersonate: true, userMessage: "wave at Alice" },
  } as const;

  for (const [label, extra] of Object.entries(cases)) {
    const stop = label === "impersonate-stop";
    const chat = await chats.create({
      name: label,
      mode: "roleplay",
      characterIds: [alice.id],
      connectionId: connection.id,
      promptPresetId: preset.id,
    });
    assert(chat);
    await chats.patchMetadata(chat.id, { enableAgents: false, enableTools: false });
    await chats.createMessage({ chatId: chat.id, role: "user", content: "I knock." });
    await chats.createMessage({ chatId: chat.id, role: "assistant", characterId: alice.id, content: "Who is it?" });
    const before = (await chats.listMessages(chat.id)).length;

    held = Promise.withResolvers<ServerResponse>();
    streamClosed.set(chat.id, Promise.withResolvers<void>());
    const body = JSON.stringify({ chatId: chat.id, streaming: true, stopId: label, ...extra });
    const sse = Promise.withResolvers<import("node:http").IncomingMessage>();
    const client = httpRequest(
      `${appUrl}/api/generate/`,
      { method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(body) } },
      (response) => {
        response.on("data", () => {});
        response.on("error", () => {});
        sse.resolve(response);
      },
    );
    client.on("error", (error) => sse.reject(error));
    client.end(body);

    const providerResponse = await Promise.race([
      held.promise,
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`${label}: provider never called`)), 10_000).unref(),
      ),
    ]);
    const stream = await sse.promise;
    const active = async () =>
      (await app.inject({ method: "GET", url: `/api/generate/status/${chat.id}` })).json().active === true;
    assert.equal(await active(), true, `${label}: run is active before the disconnect`);

    let survived = false;
    if (stop) {
      // An earlier run's Stop that arrives late leaves this run going (#10955).
      const stopFor = async (stopId: string) =>
        (await app.inject({ method: "POST", url: "/api/generate/abort", payload: { chatId: chat.id, stopId } })).json();
      assert.equal((await stopFor("earlier")).aborted, false, `${label}: a late Stop for another run found this one`);
      assert.equal(await active(), true, `${label}: a late Stop for another run stopped this one`);
      // The user presses Stop: the client posts /abort with the id its request sent.
      assert.equal((await stopFor(label)).aborted, true, `${label}: /abort found the run`);
      stream.destroy();
    } else {
      // The phone goes to the background: the socket drops. No /abort is sent.
      stream.destroy();
      await streamClosed.get(chat.id)!.promise;
      await new Promise((resolve) => setTimeout(resolve, 100));
      survived = await active();
    }

    if (!providerResponse.writableEnded && !providerResponse.destroyed) finish(providerResponse);
    await waitUntil(async () => !(await active()), `${label}: run did not settle`);
    const after = await chats.listMessages(chat.id);
    const added = after.slice(before);
    const saved = added.length ? added.map((m) => `${m.role}: ${JSON.stringify(m.content)}`).join("; ") : "nothing";
    if (stop) stopped = { saved };
    else results[label] = { survived, saved };
  }

  // A provider that stays rate limited: each retry is announced, then the turn fails without a reply.
  const chat = await chats.create({
    name: "rate limited",
    mode: "roleplay",
    characterIds: [alice.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, { enableAgents: false, enableTools: false });
  await chats.createMessage({ chatId: chat.id, role: "user", content: "I knock." });
  type SseEvent = { type: string; data: unknown };
  /** Sends the turn; `onEvent` can return "leave" to drop the socket, as a backgrounded phone does. */
  const send = (stopId: string, onEvent: (event: SseEvent) => "leave" | void) =>
    new Promise<SseEvent[]>((resolve, reject) => {
      const events: SseEvent[] = [];
      const body = JSON.stringify({ chatId: chat.id, streaming: true, stopId });
      const headers = { "content-type": "application/json", "content-length": Buffer.byteLength(body) };
      const client = httpRequest(`${appUrl}/api/generate/`, { method: "POST", headers }, (response) => {
        let text = "";
        response.setEncoding("utf8");
        response.on("data", (chunk: string) => {
          text += chunk;
          const blocks = text.split("\n\n");
          text = blocks.pop()!;
          for (const block of blocks) {
            if (!block.startsWith("data: ")) continue;
            const event = JSON.parse(block.slice(6)) as SseEvent;
            events.push(event);
            if (onEvent(event) === "leave") response.destroy();
          }
        });
        response.on("error", () => {});
        response.on("close", () => resolve(events));
      });
      client.on("error", reject);
      client.end(body);
    });
  const status = async () => (await app.inject({ method: "GET", url: `/api/generate/status/${chat.id}` })).json();
  const pauses = (events: SseEvent[]) =>
    events.filter((event) => (event.data as { phase?: unknown } | null)?.phase === "rate_limited");

  retryAfter = 0;
  const heard = await send("heard", () => {});
  assert.deepEqual(
    pauses(heard).map((event) => event.data),
    [1, 2, 3, 4, 5, 6].map((attempt) => ({ phase: "rate_limited", attempt, maxAttempts: 6, delayMs: 0 })),
    "every retry is announced with its number and its wait",
  );
  const errorText = heard.find((event) => event.type === "error")?.data;
  assert.match(String(errorText), /429.*Too many requests today\./u);

  await send("lost", (event) => (event.type === "progress" ? "leave" : undefined));
  await waitUntil(async () => !(await status()).active, "the rate-limited run did not settle");
  assert.deepEqual(
    (await status()).failure,
    { stopId: "lost", message: errorText },
    "the lost turn's failure is kept with the text the stream carries",
  );

  // Stop ends a pause at once, long before the wait is over, and the next turn has dropped the old failure.
  retryAfter = 30;
  refusals = 0;
  const pausedAt = Promise.withResolvers<number>();
  const stoppedTurn = send("stopped", (event) => {
    if (pauses([event]).length) pausedAt.resolve(performance.now());
  });
  const start = await pausedAt.promise;
  const failureWhilePaused = (await status()).failure;
  await app.inject({ method: "POST", url: "/api/generate/abort", payload: { chatId: chat.id, stopId: "stopped" } });
  await stoppedTurn;
  await waitUntil(async () => !(await status()).active, "the stopped run did not settle");
  assert.equal(failureWhilePaused, undefined, "a new turn clears the last failure");
  assert.ok(performance.now() - start < 5_000, "Stop does not wait for the pause to end");
  assert.equal(refusals, 1, "a stopped pause sends no further request");
  retryAfter = null;
} finally {
  await provider.close();
  app.server.closeAllConnections();
  await app.close();
  await store.remove();
}

for (const [label, r] of Object.entries(results))
  console.info(`${label.padEnd(12)} still running after disconnect: ${r.survived}  saved: ${r.saved}`);
for (const [label, r] of Object.entries(results)) {
  assert.equal(r.survived, true, `${label}: a passive disconnect must not stop the generation`);
  assert.notEqual(r.saved, "nothing", `${label}: the reply must be saved after a passive disconnect`);
}
assert.match(results.impersonate!.saved, /^user: "Half a reply\."$/u, "the impersonated turn is saved as a user row");
assert(stopped, "the Stop case ran");
console.info(`impersonate-stop saved: ${stopped.saved}`);
assert.doesNotMatch(stopped.saved, /a reply\./u, "an explicit Stop cancels the impersonate run");
console.info("Generations survive a passive disconnect; Stop still cancels.");
