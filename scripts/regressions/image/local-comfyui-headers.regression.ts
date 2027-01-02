import assert from "node:assert/strict";
import { normalizeImageGenerationProfile } from "../../../packages/shared/src/constants/image-generation-defaults.js";
import { normalizeVideoGenerationProfile } from "../../../packages/shared/src/constants/video-generation-defaults.js";
import { startFakeProvider } from "../fixtures/fake-provider.js";

// A video may have 2 MB here, which lets a video's history have about 3.7 MB. Read when the server code loads.
process.env.VIDEO_GEN_MAX_RESPONSE_BYTES = String(2 * 1024 * 1024);
process.env.LOG_LEVEL = "silent";
const { generateImage } = await import("../../../packages/server/src/services/image/image-generation.js");
const { resolveConnectionImageDefaults } =
  await import("../../../packages/server/src/services/image/image-generation-defaults.js");
const { testConnection } = await import("../../../packages/server/src/services/connections/connection-tests.js");
const { fetchComfyUiLoaderModelNames } =
  await import("../../../packages/server/src/services/connections/model-discovery.js");
const { localUrlPolicyForProvider } =
  await import("../../../packages/server/src/services/connections/provider-requests.js");
const { generateVideo } = await import("../../../packages/server/src/services/video/video-generation.js");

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

// Which of ComfyUI's two sets of routes the stand-in answers: all of them, only the ones under /api (a later
// ComfyUI), or only the ones without it (a proxy that forwards nothing else).
let answers: "both" | "api" | "plain" = "both";
// More than the 2 MB other video replies may have: the history repeats the whole workflow (#4240).
let historyBytes = 3 * 1024 * 1024;
let failing = false;
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.alloc(12)]);
const requests: Array<{ url: string; method: string; headers: Record<string, string | undefined> }> = [];
const uploads: string[] = [];
let lastPrompt = "";
const server = await startFakeProvider((request, response, body) => {
  requests.push({
    url: request.url!,
    method: request.method!,
    headers: {
      authorization: request.headers.authorization,
      "x-test-header": request.headers["x-test-header"],
      "ngrok-skip-browser-warning": request.headers["ngrok-skip-browser-warning"],
    },
  });
  const underApi = request.url!.startsWith("/api/");
  const route = underApi ? request.url!.slice("/api".length) : request.url!;
  const posted = request.method === "POST";
  response.setHeader("content-type", "application/json");
  if (answers !== "both" && underApi !== (answers === "api")) {
    // ComfyUI's file server takes over where a route is missing, and it only knows GET.
    response.statusCode = posted ? 405 : 404;
    response.end();
  } else if (failing) {
    response.statusCode = 503;
    response.end();
  } else if (route === "/prompt" && posted) {
    lastPrompt = body;
    response.end(JSON.stringify({ prompt_id: body.includes("VideoNode") ? "video" : "image" }));
  } else if (route === "/history/image") {
    response.end(
      JSON.stringify({
        image: {
          status: { status_str: "success", completed: true },
          outputs: { 9: { images: [{ filename: "out.png", subfolder: "", type: "output" }] } },
        },
      }),
    );
  } else if (route === "/history/video") {
    response.end(
      JSON.stringify({
        video: {
          prompt: "x".repeat(historyBytes),
          status: { status_str: "success", completed: true },
          outputs: { 9: { gifs: [{ filename: "out.mp4", subfolder: "", type: "output" }] } },
        },
      }),
    );
  } else if (route === "/upload/image" && posted) {
    // A fixture picture whose bytes are a word is saved under that word.
    const word = /\r\n\r\n([a-z]+)\r\n/u.exec(body)?.[1];
    if (word) uploads.push(word);
    response.end(JSON.stringify({ name: word ? `${word}.png` : "uploaded.png" }));
  } else if (route.startsWith("/view?")) {
    const video = route.includes("out.mp4");
    response.setHeader("content-type", video ? "video/mp4" : "image/png");
    response.end(video ? mp4 : Buffer.from(png, "base64"));
  } else if (route === "/system_stats") {
    response.end("{}");
  } else if (route === "/object_info/CheckpointLoaderSimple") {
    response.end(
      JSON.stringify({ CheckpointLoaderSimple: { input: { required: { ckpt_name: [["a.safetensors"], {}] } } } }),
    );
  } else {
    response.statusCode = 404;
    response.end(JSON.stringify({ error: "unexpected request" }));
  }
});
try {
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

  const drawImage = (baseUrl: string) =>
    generateImage("comfyui", baseUrl, "fixture-key", "comfyui", {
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
  const makeVideo = (baseUrl: string) =>
    generateVideo("comfyui", baseUrl, "fixture-key", "comfyui", {
      prompt: "a bowl of spaghetti",
      durationSeconds: 2,
      aspectRatio: "16:9",
      resolution: "480p",
      referenceImage: { base64: png, mimeType: "image/png" },
      comfyWorkflow: JSON.stringify({ 1: { class_type: "VideoNode", inputs: { image: "%reference_image_name%" } } }),
      customHeaders: validHeaders,
    });
  const urlsSince = (start: number) => requests.slice(start).map(({ url }) => url.replace(/\?.*/u, ""));

  // A workflow's slots for a last frame and for people get their own pictures, or else the nearest there is, and each
  // picture is uploaded once.
  {
    const word = (text: string) => ({
      base64: Buffer.from(text).toString("base64"),
      mimeType: "image/png" as const,
    });
    const slots = {
      first: "%reference_image_name%",
      second: "%reference_image_name_02%",
      last: "%last_frame_image_name%",
      lastData: "%last_frame_image%",
      one: "%character_image_name_01%",
      two: "%character_image_name_02%",
      four: "%character_image_name_04%",
      fourData: "%character_image_04%",
      oneData: "%character_image_01%",
    };
    const fill = async (workflowSlots: Record<string, string>, pictures: object) => {
      uploads.length = 0;
      await generateVideo("comfyui", server.origin, "fixture-key", "comfyui", {
        prompt: "a bowl of spaghetti",
        durationSeconds: 2,
        aspectRatio: "16:9",
        referenceImage: word("first"),
        comfyWorkflow: JSON.stringify({
          1: { class_type: "VideoNode", inputs: { ...workflowSlots, text: "%prompt%" } },
        }),
        customHeaders: validHeaders,
        ...pictures,
      });
      const { text, ...inputs } = JSON.parse(lastPrompt).prompt[1].inputs;
      assert.equal(text, "a bowl of spaghetti", "ComfyUI gets no line about the pictures");
      return inputs;
    };
    const data = (text: string) => word(text).base64;
    const people = [
      { ...word("anna"), name: "Anna" },
      { ...word("ben"), name: "Ben" },
    ];
    const own = { first: "first.png", second: "first.png" };
    assert.deepEqual(await fill(slots, { lastFrameImage: word("last"), characterImages: people }), {
      ...own,
      last: "last.png",
      lastData: data("last"),
      one: "anna.png",
      two: "ben.png",
      four: "ben.png",
      fourData: data("ben"),
      oneData: data("anna"),
    });
    assert.deepEqual(uploads, ["first", "last", "anna", "ben"]);
    assert.deepEqual(await fill(slots, {}), {
      ...own,
      last: "first.png",
      lastData: data("first"),
      one: "first.png",
      two: "first.png",
      four: "first.png",
      fourData: data("first"),
      oneData: data("first"),
    });
    assert.deepEqual(uploads, ["first"]);
    // A workflow without these slots gets what it got before.
    const { first, second } = slots;
    assert.deepEqual(await fill({ first, second }, { lastFrameImage: word("last"), characterImages: people }), own);
    assert.deepEqual(uploads, ["first"]);
    requests.length = 0;
  }

  // #12275: ComfyUI warns about every route without /api and will drop them, so each request goes to the new one.
  const baseUrl = server.origin;
  assert.equal((await drawImage(baseUrl)).mimeType, "image/png");
  assert.deepEqual(urlsSince(0), ["/api/upload/image", "/api/prompt", "/api/history/image", "/api/view"]);
  let start = requests.length;
  assert.equal((await makeVideo(baseUrl)).mimeType, "video/mp4");
  assert.deepEqual(urlsSince(start), ["/api/upload/image", "/api/prompt", "/api/history/video", "/api/view"]);

  start = requests.length;
  const connection = {
    provider: "image_generation",
    imageGenerationSource: "comfyui",
    baseUrl,
    apiKey: "fixture-key",
    model: "",
    defaultParameters: JSON.stringify({
      imageGeneration: { version: 1, service: "comfyui", seed: -1, customHeaders: validHeaders, comfyui: {} },
    }),
  };
  const check = () => testConnection(undefined as never, connection as never, false);
  const listModels = () =>
    fetchComfyUiLoaderModelNames(
      baseUrl,
      "CheckpointLoaderSimple",
      "ckpt_name",
      { ...validHeaders, Authorization: "Bearer fixture-key" },
      localUrlPolicyForProvider("image_generation", "comfyui"),
    );
  assert.equal((await check()).success, true);
  assert.deepEqual((await listModels()).names, ["a.safetensors"]);
  assert.deepEqual(urlsSince(start), ["/api/system_stats", "/api/object_info/CheckpointLoaderSimple"]);

  // A video's history has a limit of its own.
  historyBytes = 4 * 1024 * 1024;
  await assert.rejects(makeVideo(baseUrl), /Outbound response exceeded/u);
  historyBytes = 3 * 1024 * 1024;

  // A proxy that forwards only the old routes keeps working, and is asked the new way until an old route answered well.
  answers = "plain";
  failing = true;
  assert.equal((await check()).success, false);
  failing = false;
  start = requests.length;
  assert.equal((await check()).success, true);
  assert.deepEqual((await listModels()).names, ["a.safetensors"]);
  assert.equal((await drawImage(baseUrl)).mimeType, "image/png");
  assert.equal((await makeVideo(baseUrl)).mimeType, "video/mp4");
  assert.deepEqual(urlsSince(start), [
    "/api/system_stats",
    "/system_stats",
    "/object_info/CheckpointLoaderSimple",
    ...["/upload/image", "/prompt", "/history/image", "/view"],
    ...["/upload/image", "/prompt", "/history/video", "/view"],
  ]);

  // Once ComfyUI behind that address drops the old routes, the next request finds the new ones again.
  answers = "api";
  start = requests.length;
  assert.equal((await drawImage(baseUrl)).mimeType, "image/png");
  assert.deepEqual(urlsSince(start), [
    "/upload/image",
    "/api/upload/image",
    ...["/api/prompt", "/api/history/image", "/api/view"],
  ]);

  // An address saved with /api already names the new routes.
  start = requests.length;
  assert.equal((await drawImage(`${baseUrl}/api/`)).mimeType, "image/png");
  assert.deepEqual(urlsSince(start), ["/api/upload/image", "/api/prompt", "/api/history/image", "/api/view"]);

  for (const { url, headers } of requests) {
    assert.equal(headers.authorization, "Bearer fixture-key", `${url} carries the API key as Bearer`);
    assert.equal(headers["x-test-header"], "test-value", `${url} carries custom headers`);
    assert.equal(headers["ngrok-skip-browser-warning"], "true", `${url} carries custom headers`);
  }
} finally {
  await server.close();
}

// #4237-#4240: an older ComfyUI video profile keeps the 16 FPS it always had, a set FPS is kept.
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
}
console.info("Local ComfyUI requests carry API-key Authorization plus validated custom headers.");
