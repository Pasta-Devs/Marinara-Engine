import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeImageGenerationProfile } from "../../../packages/shared/src/constants/image-generation-defaults.js";
import { normalizeVideoGenerationProfile } from "../../../packages/shared/src/constants/video-generation-defaults.js";
import { generateImage } from "../../../packages/server/src/services/image/image-generation.js";
import { resolveConnectionImageDefaults } from "../../../packages/server/src/services/image/image-generation-defaults.js";
import { startFakeProvider } from "../fixtures/fake-provider.js";

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const validHeaders = { "x-test-header": "test-value", "ngrok-skip-browser-warning": "true" };

// Reserved and malformed names must not survive normalization, so a hand-edited
// connection can never smuggle credentials or transport headers into requests.
// Reserved and malformed names fail the whole object closed, so a hand-edited
// connection can never smuggle credentials or transport headers into requests.
const smuggledHeaders = {
  ...validHeaders,
  Authorization: "Bearer smuggled",
  Cookie: "smuggled",
  "x-api-key": "smuggled",
  "Content-Type": "smuggled",
};
assert.equal(
  normalizeImageGenerationProfile(
    { version: 1, service: "comfyui", seed: -1, customHeaders: smuggledHeaders },
    "comfyui",
  ).profile.customHeaders,
  undefined,
);
assert.equal(
  normalizeVideoGenerationProfile({
    version: 1,
    service: "comfyui",
    comfyui: { loras: [] },
    customHeaders: smuggledHeaders,
  }).profile.customHeaders,
  undefined,
);
// Valid non-secret headers survive normalization on both profiles.
const normalizedImage = normalizeImageGenerationProfile(
  { version: 1, service: "comfyui", seed: -1, customHeaders: validHeaders },
  "comfyui",
).profile;
assert.deepEqual(normalizedImage.customHeaders, validHeaders);
const normalizedVideo = normalizeVideoGenerationProfile({
  version: 1,
  service: "comfyui",
  comfyui: { loras: [] },
  customHeaders: validHeaders,
}).profile;
assert.deepEqual(normalizedVideo.customHeaders, validHeaders);
assert.equal(normalizeImageGenerationProfile({}, "comfyui").profile.customHeaders, undefined);

const requests: Array<{ url: string; method: string; headers: Record<string, string | undefined> }> = [];
const server = await startFakeProvider((request, response) => {
  requests.push({
    url: request.url!,
    method: request.method!,
    headers: {
      authorization: request.headers.authorization,
      "x-test-header": request.headers["x-test-header"],
      "ngrok-skip-browser-warning": request.headers["ngrok-skip-browser-warning"],
    },
  });
  response.setHeader("content-type", "application/json");
  if (request.url!.startsWith("/prompt") && request.method === "POST") {
    response.end(JSON.stringify({ prompt_id: "p1" }));
  } else if (request.url!.startsWith("/history/")) {
    response.end(
      JSON.stringify({
        p1: {
          status: { status_str: "success", completed: true },
          outputs: { 9: { images: [{ filename: "out.png", subfolder: "", type: "output" }] } },
        },
      }),
    );
  } else if (request.url!.startsWith("/upload/image")) {
    response.end(JSON.stringify({ name: "uploaded.png" }));
  } else if (request.url!.startsWith("/view")) {
    response.setHeader("content-type", "image/png");
    response.end(Buffer.from(png, "base64"));
  } else {
    response.statusCode = 404;
    response.end(JSON.stringify({ error: "unexpected request" }));
  }
});
try {
  const baseUrl = server.origin;
  const imageDefaults = resolveConnectionImageDefaults({
    imageService: "comfyui",
    defaultParameters: JSON.stringify({
      imageGeneration: {
        version: 1,
        service: "comfyui",
        seed: -1,
        customHeaders: validHeaders,
        comfyui: { uploadPlaceholderOnMissingReference: false },
      },
    }),
  });
  assert.deepEqual(imageDefaults?.customHeaders, validHeaders);

  const result = await generateImage("comfyui", baseUrl, "fixture-key", "comfyui", {
    prompt: "a bowl of spaghetti",
    width: 64,
    height: 64,
    referenceImage: png,
    comfyWorkflow: JSON.stringify({
      1: { class_type: "LoadImage", inputs: { image: "%reference_image_name%" } },
      2: { class_type: "KSampler", inputs: { seed: "%seed%" } },
    }),
    imageDefaults,
    allowLocalUrls: true,
  });
  assert.equal(result.mimeType, "image/png");

  const byUrl = (prefix: string) => requests.filter(({ url }) => url.startsWith(prefix));
  assert.equal(byUrl("/upload/image").length, 1, "reference upload runs once");
  assert.equal(byUrl("/prompt").length, 1, "workflow queues once");
  assert.ok(byUrl("/history/").length >= 1, "history is polled");
  assert.equal(byUrl("/view").length, 1, "result downloads once");
  for (const { url, headers } of requests) {
    assert.equal(headers.authorization, "Bearer fixture-key", `${url} carries the API key as Bearer`);
    assert.equal(headers["x-test-header"], "test-value", `${url} carries custom headers`);
    assert.equal(headers["ngrok-skip-browser-warning"], "true", `${url} carries custom headers`);
  }
} finally {
  await server.close();
}

// Stop while ComfyUI holds its answer to /prompt (a render gate): the prompt carries our own id, so the queued
// render is taken off ComfyUI's queue instead of running on after Stop.
{
  const seen: string[] = [];
  let sentPromptId = "";
  let promptArrived!: () => void;
  const arrived = new Promise<void>((resolve) => (promptArrived = resolve));
  const gate = await startFakeProvider((request, response, body) => {
    seen.push(`${request.method} ${request.url} ${body}`.trim());
    response.setHeader("content-type", "application/json");
    if (request.url === "/prompt") {
      sentPromptId = (JSON.parse(body) as { prompt_id: string }).prompt_id;
      promptArrived();
      return; // held, as a render gate holds it
    }
    if (request.url === "/queue" && request.method === "GET") {
      response.end(JSON.stringify({ queue_running: [], queue_pending: [[0, sentPromptId, {}, {}, []]] }));
      return;
    }
    response.end("{}");
  });
  try {
    const stop = new AbortController();
    const run = generateImage("comfyui", gate.origin, "", "comfyui", {
      prompt: "a bowl of spaghetti",
      width: 64,
      height: 64,
      comfyWorkflow: JSON.stringify({ 2: { class_type: "KSampler", inputs: { seed: "%seed%" } } }),
      allowLocalUrls: true,
      signal: stop.signal,
    });
    await arrived;
    stop.abort();
    await assert.rejects(run);
    for (let wait = 0; wait < 50 && !seen.some((line) => line.startsWith("POST /queue")); wait++) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.match(sentPromptId, /^[0-9a-f-]{36}$/u, "the prompt is sent with an id of our own");
    assert.ok(
      seen.includes(`POST /queue {"delete":["${sentPromptId}"]}`),
      `the stopped prompt is taken off ComfyUI's queue: ${seen.join(" | ")}`,
    );
  } finally {
    await gate.close();
  }
}

// #4237-#4240: an older ComfyUI video profile keeps the 16 FPS it always had, a set FPS is kept, and a local ComfyUI video's history is read with the size limit for large replies.
{
  assert.equal(
    normalizeVideoGenerationProfile({
      service: "comfyui",
      comfyui: { durationSeconds: 6, aspectRatio: "16:9", resolution: "720p" },
    }).profile.comfyui.fps,
    16,
    "Legacy ComfyUI video profiles must retain the historical 16 FPS default",
  );
  assert.equal(
    normalizeVideoGenerationProfile({
      service: "comfyui",
      comfyui: { durationSeconds: 6, fps: 24, aspectRatio: "16:9", resolution: "720p" },
    }).profile.comfyui.fps,
    24,
    "ComfyUI video profiles must preserve a configured FPS",
  );
  const videoGenerationSource = readFileSync(
    new URL("../../../packages/server/src/services/video/video-generation.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    videoGenerationSource,
    /comfyUiVideoFetch\(\s*`\$\{base\}\/history\/\$\{encodeURIComponent\(promptId\)\}`,[\s\S]{0,120}MAX_VIDEO_JSON_RESPONSE_BYTES/u,
    "Local ComfyUI video history must use the bounded large JSON response cap",
  );
}
console.info("Local ComfyUI requests carry API-key Authorization plus validated custom headers.");
