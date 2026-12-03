// "OpenAI-compatible address" (the custom service) is offered on the New connection menu's Video, Voice and Decision
// tabs as it is on Image, and what it sets up does the job: speech at {address}/audio/speech, video through the
// Videos API (POST /videos, poll, /content: Sora's shape), and decisions from a chat model's log-probabilities. Also
// the QC panel 4 #30 fixes to the "use it for" step: a list to choose from, server ids offered for a typed ID, no
// "Default" for Ollama, and a refused test that says so in words.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

process.env.OPENAI_VIDEO_POLL_INTERVAL_MS = "5";
delete process.env.TTS_LOCAL_URLS_ENABLED;
const isolatedData = mkdtempSync(join(tmpdir(), "marinara-custom-address-jobs-"));
process.env.DATA_DIR = isolatedData;
process.env.FILE_STORAGE_DIR = join(isolatedData, "storage");

// The New connection steps are Vite modules (provider icons through import.meta.glob); the shim lets node load them.
await import("../fixtures/vite-module-shim.js");
const storedItems = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage ??= {
  getItem: (key: string) => storedItems.get(key) ?? null,
  setItem: (key: string, value: string) => void storedItems.set(key, String(value)),
  removeItem: (key: string) => void storedItems.delete(key),
};
const { SERVICE_GROUPS, SPEECH_SOURCE, VIDEO_SOURCE_VENDOR, kindsOf } =
  await import("../../../packages/client/src/components/modals/create-connection/shared.js");
const { typesOf } = await import("../../../packages/client/src/components/modals/create-connection/ServiceListStep.js");
const { usesOf, offersTypedRow } =
  await import("../../../packages/client/src/components/modals/create-connection/UseForStep.js");
const { mediaSources } = await import("../../../packages/client/src/lib/media-source.js");

// ── The menu lists it on every tab, and each tab's job reaches the "use it for" step ──
assert.ok(kindsOf("custom").includes("video"), "an address offers video beside chat and images");
assert.ok(typesOf("custom").includes("video"), "the Video tab lists it");
assert.ok(typesOf("custom").includes("decision"), "the Decision tab lists it");
assert.equal(SPEECH_SOURCE.custom, "openai", "an address speaks through the OpenAI speech source");
assert.deepEqual(mediaSources("custom", "audio"), ["openai"]);
assert.equal(VIDEO_SOURCE_VENDOR.openai_video, "custom", "an address makes video through the Videos API source");
assert.deepEqual(mediaSources("custom", "video"), ["openai_video"]);
const recommended = SERVICE_GROUPS.find((group: { id: string }) => group.id === "popular")!.services as string[];
assert.equal(recommended.at(-1), "custom", "it stays last in Recommended");

// ── "Use it for": rows for the asked job, a list to choose from ──
const catalog = [
  { id: "mock-rp-70b", name: "Mock RP 70B" },
  { id: "mock-small-8b", name: "Mock Small 8B" },
  { id: "tts-1", name: "tts-1" },
];
const [main, voice] = usesOf(["chat", "audio"], "custom", [], catalog);
assert.equal(main.job, "main");
assert.deepEqual(
  main.options?.map((option: { id: string }) => option.id),
  ["mock-rp-70b", "mock-small-8b"],
  "with more than one fitting model, Main offers a list (QC panel 4 #30)",
);
assert.equal(voice.model, "tts-1", "a speech model in the server's list is offered for Voice");
assert.equal(voice.options, undefined, "one fitting model is not a list");
const [decision] = usesOf(["decision"], "custom", [], catalog.slice(0, 2), "decision");
assert.equal(decision?.job, "decision", "asked for Decision, a chat model is offered and its test decides");
const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
assert.equal(en["connections.add.voiceIdLabel"], "Voice");

// ── QC panel 4 fix round, Low 7: an address picked from the Voice, Video or Decision tab gets no empty Images row, and
// "Use it" on an account the user already has does not toast "added" ──
const customKinds = ["chat", "image", "video", "audio", "decision"];
for (const job of ["voice", "video", "decision"])
  assert.equal(offersTypedRow("image", customKinds, "custom", job), false, `no empty Images row from the ${job} tab`);
assert.equal(offersTypedRow("image", customKinds, "custom", null), true, "from Text or Image it keeps its Images row");
assert.equal(offersTypedRow("image", customKinds, "openai", "voice"), true, "a vendor's own image row stays");
assert.equal(offersTypedRow("audio", customKinds, "custom", "voice"), true, "the Voice tab's own row stays");
assert.match(en["connections.add.alreadyConnectedCount_other"] ?? "", /already connected/);
const modalSource = readFileSync(
  new URL(
    "../../../packages/client/src/components/modals/create-connection/CreateConnectionModalContent.tsx",
    import.meta.url,
  ),
  "utf8",
);
assert.match(modalSource, /openUseFor\(\{ accountId, connectionId: row\.id, fresh: false, existingName \}\)/);
assert.match(modalSource, /if \(account\.existingName\)[\s\S]{0,200}connections\.add\.alreadyConnected/);

// ── Video: the Videos API at the address, on this computer ──
const { generateVideo, openAiVideoSeconds, openAiVideoSize, buildOpenAiVideosUrl, normalizeVideoService } =
  await import("../../../packages/server/src/services/video/video-generation.js");
const { inferVideoSource, VIDEO_GENERATION_SOURCES } =
  await import("../../../packages/shared/src/constants/model-lists.js");
assert.equal(inferVideoSource("openai_video", "http://127.0.0.1:7950/v1"), "openai_video");
assert.equal(normalizeVideoService("openai_video"), "openai_video");
assert.ok(VIDEO_GENERATION_SOURCES.some((source: { id: string }) => source.id === "openai_video"));
assert.deepEqual([1, 4, 5, 8, 9, 30].map(openAiVideoSeconds), [4, 4, 8, 8, 12, 12]);
assert.equal(openAiVideoSize("9:16", undefined), "720x1280");
assert.equal(openAiVideoSize("16:9", "1080p"), "1792x1024");
assert.equal(buildOpenAiVideosUrl("http://127.0.0.1:1/v1/", "videos/a"), "http://127.0.0.1:1/v1/videos/a");

const mp4 = Buffer.from("00000018667479706d703432000000006d70343269736f6d", "hex");
const wav = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WAVEfmt ")]);
const seen: Array<{ method: string; url: string; auth?: string; body: string }> = [];
let polls = 0;
const server = createServer(async (request, response) => {
  let body = "";
  for await (const chunk of request) body += chunk;
  seen.push({ method: request.method!, url: request.url!, auth: request.headers.authorization, body });
  if (request.method === "POST" && request.url === "/v1/videos") {
    response.writeHead(200, { "content-type": "application/json" });
    return response.end(JSON.stringify({ id: "video_1", object: "video", status: "queued" }));
  }
  if (request.method === "GET" && request.url === "/v1/videos/video_1") {
    polls += 1;
    response.writeHead(200, { "content-type": "application/json" });
    return response.end(JSON.stringify({ id: "video_1", status: polls < 2 ? "in_progress" : "completed" }));
  }
  if (request.method === "GET" && request.url === "/v1/videos/video_1/content") {
    response.writeHead(200, { "content-type": "video/mp4" });
    return response.end(mp4);
  }
  if (request.method === "POST" && request.url === "/v1/audio/speech") {
    response.writeHead(200, { "content-type": "audio/wav" });
    return response.end(wav);
  }
  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ error: { message: "not found" } }));
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
assert.ok(address && typeof address === "object");
const base = `http://127.0.0.1:${address.port}/v1`;
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
let app: ReturnType<typeof Fastify> | undefined;
let storeDb:
  | Awaited<ReturnType<typeof import("../../../packages/server/src/db/file-backed-store.js").createFileNativeDB>>
  | undefined;
try {
  const video = await generateVideo("openai_video", base, "fixture-key", "openai_video", {
    prompt: "A lighthouse in fog",
    model: "mock-video",
    durationSeconds: 5,
    aspectRatio: "16:9",
  });
  assert.equal(video.base64, mp4.toString("base64"), "the finished job's MP4 is the result");
  const start = seen.find((entry) => entry.method === "POST" && entry.url === "/v1/videos");
  assert.deepEqual(JSON.parse(start!.body), {
    prompt: "A lighthouse in fog",
    seconds: "8",
    size: "1280x720",
    model: "mock-video",
  });
  assert.equal(start!.auth, "Bearer fixture-key");
  assert.ok(polls >= 2, "the job is polled until it completes");

  // ── Voice: speech at the address, on this computer, without TTS_LOCAL_URLS_ENABLED ──
  const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
  const { createConnectionsStorage } =
    await import("../../../packages/server/src/services/storage/connections.storage.js");
  const { createConnectionSchema } = await import("../../../packages/shared/src/schemas/connection.schema.js");
  const { ttsRoutes } = await import("../../../packages/server/src/routes/tts.routes.js");
  const db = await createFileNativeDB();
  storeDb = db;
  const speech = await createConnectionsStorage(db).create(
    createConnectionSchema.parse({
      name: "tts-1",
      provider: "audio",
      audioSource: "openai",
      baseUrl: base,
      model: "tts-1",
      audioVoice: "alloy",
    }),
  );
  app = Fastify();
  app.decorate("db", db);
  await app.register(ttsRoutes, { prefix: "/api/tts" });
  const spoken = await app.inject({
    method: "POST",
    url: "/api/tts/speak",
    payload: { text: "Hello there", audioConnectionId: speech!.id },
  });
  assert.equal(spoken.statusCode, 200, spoken.body);
  const said = JSON.parse(seen.find((entry) => entry.url === "/v1/audio/speech")!.body);
  assert.equal(said.model, "tts-1");
  assert.equal(said.voice, "alloy");
  assert.equal(said.input, "Hello there");
} finally {
  await app?.close();
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

// ── #30: no "Default" for Ollama; a refused test in words ──
const { accountAllowsLoadedModel } =
  await import("../../../packages/server/src/services/storage/connection-accounts.storage.js");
assert.equal(accountAllowsLoadedModel({ provider: "custom", baseUrl: "http://127.0.0.1:8080/v1" } as never), true);
assert.equal(
  accountAllowsLoadedModel({ provider: "custom", baseUrl: "http://localhost:11434/v1" } as never),
  false,
  "Ollama needs a model name, so it gets no Default",
);
const { connectionFailureMessage } = await import("../../../packages/server/src/services/connections/reachability.js");
const refused = Object.assign(new TypeError("fetch failed"), {
  cause: Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:6553"), { code: "ECONNREFUSED" }),
});
assert.equal(
  connectionFailureMessage(refused),
  "The server refused the connection (ECONNREFUSED 127.0.0.1:6553). It may be off. The connection is made from the Marinara server; check that the server is reachable there.",
);
assert.equal(connectionFailureMessage(new Error("API returned 401: bad key")), "API returned 401: bad key");
// The Test button's answer uses those words.
{
  const closed = createServer();
  await new Promise<void>((resolve) => closed.listen(0, "127.0.0.1", resolve));
  const closedPort = (closed.address() as { port: number }).port;
  await new Promise<void>((resolve) => closed.close(() => resolve()));
  const { createConnectionsStorage } =
    await import("../../../packages/server/src/services/storage/connections.storage.js");
  const { createConnectionSchema } = await import("../../../packages/shared/src/schemas/connection.schema.js");
  const { connectionsRoutes } = await import("../../../packages/server/src/routes/connections.routes.js");
  const db = storeDb!;
  const off = await createConnectionsStorage(db).create(
    createConnectionSchema.parse({
      name: "Off",
      provider: "custom",
      baseUrl: `http://127.0.0.1:${closedPort}/v1`,
      model: "mock-rp-70b",
    }),
  );
  const routes = Fastify();
  routes.decorate("db", db);
  await routes.register(connectionsRoutes, { prefix: "/api/connections" });
  try {
    const tested = await routes.inject({ method: "POST", url: `/api/connections/${off!.id}/test-message` });
    const answer = tested.json() as { success: boolean; error?: string };
    assert.equal(answer.success, false);
    assert.match(answer.error ?? "", /^The server refused the connection \(ECONNREFUSED/u, 'not "fetch failed"');
  } finally {
    await routes.close();
  }
}

console.log("custom-address-jobs regression passed");
