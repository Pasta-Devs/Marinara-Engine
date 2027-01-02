import assert from "node:assert/strict";
import { promises as dns } from "node:dns";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "marinara-openrouter-videos-"));
process.env.DATA_DIR = directory;
process.env.FILE_STORAGE_DIR = join(directory, "storage");
process.env.OPENROUTER_VIDEO_POLL_INTERVAL_MS = "1";
process.env.LOG_LEVEL = "silent";
const originalFetch = globalThis.fetch;
const originalLookup = dns.lookup;
dns.lookup = (async () => [{ address: "8.8.8.8", family: 4 }]) as typeof dns.lookup;
const requests: Array<{ url: URL; body: Record<string, unknown> | null }> = [];
// The shape of https://openrouter.ai/api/v1/videos/models on 2026-12-29, one entry per way a model differs.
const seconds = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const listed = (
  id: string,
  durations: number[] | null,
  resolutions: string[] | null,
  frames: string[],
  soundSwitch: boolean,
  extra: object = {},
) => ({
  id,
  name: `Listed ${id}`,
  supported_durations: durations,
  supported_resolutions: resolutions,
  supported_aspect_ratios: ["16:9", "9:16"],
  supported_frame_images: frames,
  required_input_modalities: ["text"],
  input_modalities: [{ type: "text" }, { type: "image" }],
  output_modalities: [
    { type: "video", supported_parameters: soundSwitch ? { generate_audio: { type: "boolean" } } : {} },
  ],
  ...extra,
});
const both = ["first_frame", "last_frame"];
const models = [
  listed("minimax/hailuo-3-max", seconds(5, 15), ["768p", "480p"], both, false),
  listed("bytedance/seedance-2.6", [-1, ...seconds(4, 30)], ["720p", "1080p", "4K"], both, true),
  listed("black-forest-labs/flux-3-1-video", seconds(5, 20), ["720p", "1080p", "2K", "4K"], ["first_frame"], false),
  listed("meta/muse-video-2", seconds(4, 30), ["720p"], [], false),
  listed("tbc/mischief-2", [5, 10, 15], ["768p"], both, true),
  listed("minimax/hailuo-3", seconds(5, 15), ["2K"], both, true),
  listed("google/veo-3.1", [4, 6, 8], ["720p", "1080p", "4K"], both, true),
  listed("google/gemini-omni-1.2-flash", seconds(3, 15), ["720p"], both, false),
  listed("minimax/hailuo-2.3", [6, 10], ["1080p"], ["first_frame"], false, { supported_aspect_ratios: ["16:9"] }),
];
const needsAClip = listed("runway/aleph-2", null, null, both, false, { required_input_modalities: ["video"] });
const mp4 = Buffer.from("000000186674797069736f6d0000020069736f6d6d703432", "hex");
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
globalThis.fetch = async (input, init) => {
  const url = new URL(String(input));
  assert.equal(url.origin, "https://openrouter.ai", "no real network or third-party endpoint is contacted");
  const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : null;
  requests.push({ url, body });
  assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer fixture-key");
  if (url.pathname === "/api/v1/videos/models") return json({ data: [...models, needsAClip] });
  if (url.pathname.endsWith("/videos/models")) return json({ error: { message: "down" } }, 503);
  if (url.pathname.endsWith("/content")) return new Response(mp4, { headers: { "content-type": "video/mp4" } });
  if (init?.method === "POST") return json({ id: "fixture-job" });
  return json({ id: "fixture-job", status: "completed" });
};
const requireServer = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../packages/server/src/db/connection.js");
const { connectionsRoutes } = await import("../../packages/server/src/routes/connections.routes.js");
const { generateVideo } = await import("../../packages/server/src/services/video/video-generation.js");
const { resolveGameVideoRuntime } = await import("../../packages/server/src/services/video/game-video-runtime.js");
const { keptModelList, untilAborted } = await import("../../packages/server/src/services/media/kept-model-list.js");
const { MODEL_LISTS, inferVideoSource, normalizeVideoGenerationProfile } =
  await import("../../packages/shared/dist/index.js");
const app = Fastify();
app.decorate("db", await getDB());
try {
  await app.register(connectionsRoutes, { prefix: "/connections" });
  for (const model of models) assert.equal(inferVideoSource(model.id, ""), "openrouter");
  assert.equal(inferVideoSource("models/gemini-omni-1.2-flash", ""), "gemini_omni", "Google's own names stay Google's");
  const create = async (baseUrl: string) => {
    const created = await app.inject({
      method: "POST",
      url: "/connections",
      payload: {
        name: `Video models fixture ${baseUrl}`,
        provider: "video_generation",
        videoGenerationSource: "openrouter",
        videoService: "openrouter",
        model: "minimax/hailuo-3-max",
        baseUrl,
        apiKey: "fixture-key",
      },
    });
    assert.equal(created.statusCode, 200, created.body);
    return created.json().id as string;
  };
  const id = await create("https://openrouter.ai/api/v1");
  const discovery = await app.inject({ method: "GET", url: `/connections/${id}/models?refresh=true` });
  assert.equal(discovery.statusCode, 200, discovery.body);
  assert.deepEqual(
    discovery.json().models.map((entry: { id: string }) => entry.id),
    models.map((model) => model.id),
    "the picker shows OpenRouter's own list without the models that work on somebody's own clip",
  );
  assert.deepEqual(discovery.json().models[1], {
    id: "bytedance/seedance-2.6",
    name: "Listed bytedance/seedance-2.6",
    videoLimits: { durations: seconds(4, 30), resolutions: ["720p", "1080p", "4K"] },
  });
  assert.equal(requests.length, 1);
  const unreadable = "https://openrouter.ai/unreadable/v1";
  const withoutList = await create(unreadable);
  const builtIn = await app.inject({ method: "GET", url: `/connections/${withoutList}/models` });
  assert.deepEqual(
    builtIn.json().models.map((entry: { id: string }) => entry.id),
    MODEL_LISTS.video_generation.map((entry: { id: string }) => entry.id),
    "without the list the built-in models are offered",
  );

  const profile = normalizeVideoGenerationProfile({
    service: "openrouter",
    openrouter: {
      durationSeconds: 15,
      resolution: "768p",
      aspectRatio: "9:16",
    },
  }).profile;
  assert.equal(profile.openrouter.resolution, "768p", "saved H3 Max resolution is not replaced by 720p");
  const saved = await app.inject({
    method: "PATCH",
    url: `/connections/${id}`,
    payload: {
      defaultParameters: JSON.stringify({ videoGeneration: profile }),
    },
  });
  assert.equal(saved.statusCode, 200, saved.body);
  const reloaded = (await app.inject({ method: "GET", url: `/connections/${id}` })).json();
  assert.equal(resolveGameVideoRuntime(reloaded).resolution, "768p");
  assert.equal(
    resolveGameVideoRuntime({ ...reloaded, model: "google/veo-3.1" }).resolution,
    "720p",
    "switching away from H3 Max clears its saved 768p resolution",
  );
  assert.equal(
    resolveGameVideoRuntime({ ...reloaded, videoGenerationSource: "nanogpt", videoService: "nanogpt" }).resolution,
    "720p",
    "NanoGPT's shared defaults never inherit H3 Max's 768p resolution",
  );

  const seedance = resolveGameVideoRuntime({ ...reloaded, model: "bytedance/seedance-2.6" });
  assert.deepEqual([1, 12.7, 60].map(seedance.fitDuration), [4, 12, 30], "the list also sets the range");
  const veo = resolveGameVideoRuntime({ ...reloaded, model: "google/veo-3.1" });
  assert.equal(veo.fitDuration(7), 6, "a clip is saved with the length the model makes");
  const omni = resolveGameVideoRuntime({ videoGenerationSource: "google_veo", videoService: "google_veo", model: "" });
  assert.deepEqual([1, 12, 60].map(omni.fitDuration), [3, 12, 15], "a Veo connection without a model runs Omni");

  // A cancelled clip does not wait for a slow list, and two reads of one list are one request.
  const slowList = keptModelList("fixture", (entry) => entry);
  let answer: (response: Response) => void = () => {};
  let reads = 0;
  const readSlowly = () => {
    reads += 1;
    return new Promise<Response>((resolve) => (answer = resolve));
  };
  const first = slowList.load("https://example.test/models", readSlowly, true);
  const second = slowList.load("https://example.test/models", readSlowly, true);
  const cancelled = new AbortController();
  const waiting = untilAborted(first, cancelled.signal);
  cancelled.abort();
  await assert.rejects(waiting, { name: "AbortError" });
  answer(json({ data: [{ id: "Fixture/Model" }] }));
  assert.equal((await second)?.has("fixture/model"), true);
  assert.equal(reads, 1);

  type Request = Parameters<typeof generateVideo>[4];
  const generate = (
    baseUrl: string,
    model: string,
    durationSeconds: number,
    resolution: Request["resolution"],
    picture: Request["referenceImage"] = { base64: "iVBORw0KGgo=", mimeType: "image/png" },
  ) =>
    generateVideo("openrouter", baseUrl, "fixture-key", "openrouter", {
      model,
      prompt: "rain above a forest",
      durationSeconds,
      aspectRatio: "9:16",
      resolution,
      referenceImage: picture,
      lastFrameImage: picture,
    });
  const sentRequest = async (...args: Parameters<typeof generate>) => {
    const result = await generate(...args);
    assert.equal(result.base64, mp4.toString("base64"));
    return requests.filter((entry) => entry.body).at(-1)!.body!;
  };
  const frameTypes = (body: Record<string, unknown>) =>
    (body.frame_images as Array<{ frame_type: string }> | undefined)?.map((frame) => frame.frame_type);
  // The list decides the length, the size (the next one up when the chosen one is missing), the picture and the sound.
  for (const [model, duration, resolution, expectedDuration, expectedResolution, frames, sound] of [
    ["minimax/hailuo-3-max", 1, "720p", 5, "768p", both, undefined],
    ["minimax/hailuo-3-max", 60, "480p", 15, "480p", both, undefined],
    ["bytedance/seedance-2.6", 60, "480p", 30, "720p", both, false],
    ["black-forest-labs/flux-3-1-video", 3, "1080p", 5, "1080p", ["first_frame"], undefined],
    ["meta/muse-video-2", 10, "1080p", 10, "720p", undefined, undefined],
    ["tbc/mischief-2", 8, "720p", 10, "768p", both, false],
    ["minimax/hailuo-3", 8, "720p", 8, "2K", both, false],
    ["google/veo-3.1", 10, "768p", 8, "720p", both, false],
    ["google/veo-3.1", 5, "1080p", 4, "1080p", both, false],
    // Its list says 15 seconds, but Google makes at most ten between two pictures.
    ["google/gemini-omni-1.2-flash", 15, "720p", 10, "720p", both, undefined],
    ["future/video", 25, "1080p", 25, "1080p", both, false],
  ] as const) {
    const body = await sentRequest("https://openrouter.ai/api/v1", model, duration, resolution);
    assert.equal(body.model, model);
    assert.equal(body.duration, expectedDuration, model);
    assert.equal(body.resolution, expectedResolution, model);
    assert.equal(body.aspect_ratio, "9:16");
    assert.equal(body.generate_audio, sound, model);
    assert.deepEqual(frameTypes(body), frames, model);
    // Muse Video takes a picture only as a reference.
    assert.equal((body.input_references as unknown[] | undefined)?.length, frames ? undefined : 1, model);
  }
  // OpenRouter takes no pictures of people beside the frames, and a clip that has them goes out as one without.
  const frame = { base64: "iVBORw0KGgo=", mimeType: "image/png" } as const;
  const framesOnly = await sentRequest("https://openrouter.ai/api/v1", "google/veo-3.1", 8, "720p");
  await generateVideo("openrouter", "https://openrouter.ai/api/v1", "fixture-key", "openrouter", {
    model: "google/veo-3.1",
    prompt: "rain above a forest",
    durationSeconds: 8,
    aspectRatio: "9:16",
    resolution: "720p",
    referenceImage: frame,
    lastFrameImage: frame,
    characterImages: [{ ...frame, name: "Anna" }],
  });
  assert.deepEqual(requests.filter((entry) => entry.body).at(-1)!.body, framesOnly);
  const landscapeOnly = await sentRequest("https://openrouter.ai/api/v1", "minimax/hailuo-2.3", 8, "720p");
  assert.ok(!("aspect_ratio" in landscapeOnly), "a shape the model has not got is left out");
  // A cut-out sprite starts the clip on white, not on the backdrop colour left in its see-through pixels (#12295).
  const sharp = requireServer("sharp") as typeof import("sharp").default;
  const cutout = await sharp({
    create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 177, b: 64, alpha: 0 } },
  })
    .png()
    .toBuffer();
  const image = { base64: cutout.toString("base64"), mimeType: "image/png" } as const;
  await generate("https://openrouter.ai/api/v1", "google/veo-3.1", 8, "720p", image);
  const frames = requests.filter((entry) => entry.body).at(-1)!.body!.frame_images as Array<{
    image_url: { url: string };
  }>;
  for (const frame of frames) {
    const pixels = await sharp(Buffer.from(frame.image_url.url.split(",")[1]!, "base64"))
      .raw()
      .toBuffer();
    assert.deepEqual([...pixels.subarray(0, 4)], [255, 255, 255, 0]);
  }
  assert.equal(frames.length, 2, "both the first and the last frame");
  // Without the list, requests go out with the built-in values.
  for (const [model, duration, resolution, expectedDuration, expectedResolution] of [
    ["minimax/hailuo-3-max", 1, "720p", 5, "768p"],
    ["bytedance/seedance-2.5", 60, "1080p", 30, "1080p"],
    ["google/veo-3.1", 8, "768p", 8, "720p"],
    ["future/video", 25, "1080p", 25, "1080p"],
  ] as const) {
    const body = await sentRequest(unreadable, model, duration, resolution);
    assert.deepEqual([body.duration, body.resolution], [expectedDuration, expectedResolution], model);
    assert.equal(body.generate_audio, false);
    assert.deepEqual(frameTypes(body), both);
  }
  assert.equal(
    requests.filter((entry) => entry.url.pathname === "/api/v1/videos/models").length,
    1,
    "requests reuse the list the picker read",
  );
} finally {
  globalThis.fetch = originalFetch;
  dns.lookup = originalLookup;
  await app.close();
  await closeDB();
  rmSync(directory, { recursive: true, force: true });
}
console.info("OpenRouter video models regression passed");
