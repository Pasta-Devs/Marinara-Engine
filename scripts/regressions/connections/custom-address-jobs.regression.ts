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
import ts from "typescript";

process.env.OPENAI_VIDEO_POLL_INTERVAL_MS = "5";
delete process.env.TTS_LOCAL_URLS_ENABLED;
const isolatedData = mkdtempSync(join(tmpdir(), "marinara-custom-address-jobs-"));
process.env.DATA_DIR = isolatedData;
process.env.FILE_STORAGE_DIR = join(isolatedData, "storage");

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const addDir = "packages/client/src/components/modals/create-connection";

// ── The menu lists it on every tab, and each tab's job reaches the "use it for" step ──
const shared = read(`${addDir}/shared.tsx`);
assert.match(shared, /custom: \["chat", "image", "video", "local"\]/, "an address offers video beside chat and images");
assert.match(shared, /SPEECH_SOURCE[\s\S]*?custom: "openai"/, "an address speaks through the OpenAI speech source");
assert.match(shared, /openai_video: "custom"/, "an address makes video through the Videos API source");
assert.match(
  shared,
  /services: \["linkapi", "nanogpt", "openrouter", "aihorde", "openai", "anthropic", "google", "custom"\]/,
  "it stays last in Recommended",
);
const list = read(`${addDir}/ServiceListStep.tsx`);
assert.match(list, /mediaBackendOf\(key\)\?\.job === "decision" \|\| key === "custom"/, "the Decision tab lists it");
assert.match(list, /open: \(\) => void chooseService\(key, type\)/, "a tile says which tab it was picked on");
const modal = read(`${addDir}/CreateConnectionModalContent.tsx`);
assert.match(modal, /setMenuJob\(menuType === "video" \|\| menuType === "voice" \|\| menuType === "decision"/);
assert.match(modal, /job=\{job \?\? menuJob\}/, "the tab's job is the job the step offers first");
assert.match(
  read(`${addDir}/ModelsStep.tsx`),
  /props\.service === "custom"\) return kind === "image" \? "openai" : "openai_video"/,
  "a job picker's Add sets up video at the address",
);
const mediaSource = read("packages/client/src/lib/media-source.ts");
assert.match(mediaSource, /SPEECH_SOURCE\[provider as keyof typeof SPEECH_SOURCE\]/);
assert.match(mediaSource, /VIDEO_SOURCE_VENDOR\)\s*\.filter/);

// ── "Use it for": rows for the asked job, a list to choose from, typed ids with the server's ids ──
const useFor = read(`${addDir}/UseForStep.tsx`);
const slice = (start: string, end: string) => {
  const first = useFor.indexOf(start);
  const last = useFor.indexOf(end, first);
  assert.ok(first >= 0 && last > first, `find ${start}`);
  return useFor.slice(first, last);
};
const { catalogMatchesKind, matchesKind } = await import("../../../packages/client/src/lib/connection-jobs.js");
const { speaksOpenAIChat } = await import("../../../packages/shared/src/constants/providers.js");
const usesOf = new Function(
  "context",
  `with (context) { ${ts.transpile(
    `${slice("const optionsOf", "\n\n/**")}\n${slice("export function usesOf", "interface UseForStepProps").replace("export ", "")}\nreturn usesOf;`,
    { target: ts.ScriptTarget.ES2022 },
  )} }`,
)({
  MODEL_LISTS: {},
  NATIVE_DECISION_SOURCE: {},
  JOB_OF: { chat: "main", image: "images", video: "video", audio: "voice", decision: "decision" },
  isDecisionCatalogModel: () => false,
  speaksOpenAIChat,
  catalogMatchesKind,
  matchesKind,
});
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
assert.match(useFor, /\(kind === "audio" && job === "voice"\)/, "Voice asked: a typed voice row");
assert.match(useFor, /\(kind === "video" && \(service !== "custom" \|\| job === "video"\)\)/);
assert.match(useFor, /\(kind === "decision" && job === "decision"\)/);
assert.match(useFor, /<datalist id=\{`\$\{listId\}-\$\{use\.job\}`\}>/, "a typed row offers the server's ids");
assert.match(useFor, /use\.kind === "audio" && speechIds\.length \? speechIds : catalogIds/);
assert.match(useFor, /<Select[\s\S]*?onChange=\{\(next\) => setChosen\(\{ \.\.\.chosen, \[use\.job\]: next \}\)\}/);
assert.match(useFor, /updateRow\.mutateAsync\(\{ id, audioVoice: voiceName\.trim\(\) \}\)/, "a typed voice is saved");
const en = JSON.parse(read("packages/client/src/localization/locales/en.json")) as Record<string, string>;
assert.equal(en["connections.add.voiceIdLabel"], "Voice");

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
assert.match(read("packages/server/src/routes/connections.routes.ts"), /error: connectionFailureMessage\(err\),/);
assert.match(
  read("packages/client/src/components/connections/ConnectionModelPicker.tsx"),
  /connection\.name\?\.trim\(\) === t\("connections\.loadedModel\.name"\)/,
  "a Default row that gets a model takes its name",
);

console.log("custom-address-jobs regression passed");
