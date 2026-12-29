import assert from "node:assert/strict";
import { generateImage, usesOpenRouterImagesApi } from "../../packages/server/src/services/image/image-generation.js";
import { startFakeProvider } from "./fixtures/fake-provider.js";

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const requests: Array<{ path: string; body: Record<string, unknown> }> = [];
let failureStatus = 404;
let failureMessage =
  "future/image-only is an image generation model and cannot be used with the chat/completions endpoint. Use the /api/v1/images endpoint instead.";
let imagesFail = false;
// What https://openrouter.ai/api/v1/images/models says about four models, served under /listed only; the other
// addresses have no list, so their requests go out by the built-in rules.
const values = (...listed: string[]) => ({ type: "enum", values: listed });
const listedModels = [
  {
    id: "black-forest-labs/flux-3-1-image",
    architecture: { output_modalities: ["image"] },
    supported_parameters: {
      resolution: values("1K", "1.5K", "2K", "2.5K", "3.5K", "4K"),
      aspect_ratio: values("1:1", "16:9", "2:3", "21:9"),
      output_format: values("jpeg", "png"),
      input_references: { type: "range", min: 0, max: 10 },
    },
  },
  {
    id: "sourceful/riverflow-v2.7-pro",
    architecture: { output_modalities: ["image"] },
    supported_parameters: {
      resolution: values("1K", "2K", "4K"),
      aspect_ratio: values("1:1", "16:9"),
      output_format: values("png", "jpeg", "webp"),
      background: values("auto", "transparent", "opaque"),
      input_references: { type: "range", min: 0, max: 10 },
    },
  },
  {
    id: "google/gemini-nano-banana-3",
    architecture: { output_modalities: ["image", "text"] },
    supported_parameters: {
      resolution: values("1K", "2K", "4K", "8K"),
      aspect_ratio: values("1:1", "16:9", "8:1"),
      background: values("auto", "transparent", "opaque"),
      input_references: { type: "range", min: 0, max: 14 },
    },
  },
  {
    id: "future/words-only",
    architecture: { output_modalities: ["image"] },
    supported_parameters: { resolution: values("2K"), aspect_ratio: values("1:1") },
  },
];
const server = await startFakeProvider((request, response, raw) => {
  if (request.method === "GET") {
    const listed = request.url === "/listed/api/v1/images/models";
    response.writeHead(listed ? 200 : 404, { "content-type": "application/json" });
    return response.end(JSON.stringify(listed ? { data: listedModels } : { error: { message: "No list" } }));
  }
  requests.push({ path: request.url ?? "", body: JSON.parse(raw) });
  response.setHeader("content-type", "application/json");
  if (["google/gemini-3.1-flash-image", "google/gemini-nano-banana-3"].includes(String(requests.at(-1)?.body.model))) {
    if (request.url?.startsWith("/listed") && request.url.endsWith("/images")) {
      response.end(JSON.stringify({ data: [{ b64_json: png }] }));
    } else if (request.url?.endsWith("/chat/completions")) {
      response.end(JSON.stringify({ choices: [{ message: { images: [{ url: `data:image/png;base64,${png}` }] } }] }));
    } else {
      response
        .writeHead(404)
        .end(JSON.stringify({ error: { message: "Gemini fixture accepts only chat completions" } }));
    }
  } else if (request.url?.endsWith("/images") && !imagesFail) {
    response.end(JSON.stringify({ data: [{ b64_json: png }] }));
  } else {
    response.statusCode = failureStatus;
    response.end(JSON.stringify({ error: { message: failureMessage, code: failureStatus } }));
  }
});
try {
  await generateImage("openrouter", `${server.origin}/api/v1`, "fixture-key", "openrouter", {
    model: "google/gemini-3.1-flash-image",
    prompt: "a tall banner",
    width: 512,
    height: 2048,
    allowLocalUrls: true,
  });
  assert.deepEqual(
    requests.map(({ path }) => path),
    ["/api/v1/chat/completions"],
  );
  assert.deepEqual(requests[0]?.body.image_config, { aspect_ratio: "1:4", image_size: "2K" });

  requests.length = 0;
  await generateImage("openrouter", `${server.origin}/api/v1`, "fixture-key", "openrouter", {
    model: "google/gemini-3.1-flash-image",
    prompt: "a landscape",
    width: 1280,
    height: 720,
    allowLocalUrls: true,
    imageDefaults: { service: "api", version: 1, seed: -1, customParameters: { image_config: { image_size: "4K" } } },
  });
  assert.deepEqual(
    requests.map(({ path }) => path),
    ["/api/v1/chat/completions"],
  );
  assert.deepEqual(requests[0]?.body.image_config, { aspect_ratio: "16:9", image_size: "4K" });

  // #10428: Nano Banana 3 takes the size tiers and the extended shapes, like Nano Banana 2.1.
  for (const [width, height, imageConfig] of [
    [3840, 480, { aspect_ratio: "8:1", image_size: "4K" }],
    [512, 2048, { aspect_ratio: "1:4", image_size: "2K" }],
  ] as const) {
    requests.length = 0;
    await generateImage("openrouter", `${server.origin}/api/v1`, "fixture-key", "openrouter", {
      model: "google/gemini-nano-banana-3",
      prompt: "a long panorama",
      width,
      height,
      allowLocalUrls: true,
    });
    assert.deepEqual(
      requests.map(({ path }) => path),
      ["/api/v1/chat/completions"],
    );
    assert.deepEqual(requests[0]?.body.image_config, imageConfig);
  }

  const generate = (model: string) =>
    generateImage("openrouter", `${server.origin}/api/v1`, "fixture-key", "openrouter", {
      model,
      prompt: "a moonlit laboratory",
      negativePrompt: "letters",
      width: 1024,
      height: 1536,
      referenceImages: [png],
      allowLocalUrls: true,
    });
  for (const model of ["qwen/qwen-image-3", "meta/muse-image"]) {
    requests.length = 0;
    assert.equal((await generate(model)).base64, png);
    assert.equal(requests.length, 1, `${model} must use the Images API directly`);
    assert.equal(requests[0]?.path, "/api/v1/images");
    assert.equal(requests[0]?.body.model, model);
    assert.equal(requests[0]?.body.aspect_ratio, "2:3");
    assert.match(String(requests[0]?.body.prompt), /letters/);
    assert.ok(Array.isArray(requests[0]?.body.input_references));
    assert.equal(requests[0]?.body.messages, undefined);
  }
  for (const status of [400, 404]) {
    failureStatus = status;
    requests.length = 0;
    assert.equal((await generate("future/image-only")).base64, png);
    assert.deepEqual(
      requests.map(({ path }) => path),
      ["/api/v1/chat/completions", "/api/v1/images"],
    );
    assert.equal(requests[1]?.body.model, "future/image-only");
  }
  for (const status of [401, 429, 500]) {
    failureStatus = status;
    requests.length = 0;
    await assert.rejects(generate("future/image-only"));
    assert.equal(requests.length, 1, "Non-validation failures must not trigger another generation");
  }
  failureStatus = 400;
  failureMessage = "Invalid model or missing image data";
  requests.length = 0;
  await assert.rejects(generate("future/image-only"));
  assert.equal(requests.length, 1);
  failureMessage =
    "future/image-only is an image generation model and cannot be used with the chat/completions endpoint. Use the /api/v1/images endpoint instead.";
  imagesFail = true;
  requests.length = 0;
  await assert.rejects(generate("future/image-only"), /OpenRouter Images API failed/);
  assert.equal(requests.length, 2, "An unsuccessful Images API retry must not loop");

  // OpenRouter's own list says what a model takes, so a new one needs no name in the app.
  imagesFail = false;
  requests.length = 0;
  await generateImage("openrouter", `${server.origin}/api/v1`, "fixture-key", "openrouter", {
    model: "sourceful/riverflow-v2.7-pro",
    prompt: "a red fox",
    transparentBackground: true,
    allowLocalUrls: true,
  });
  assert.equal(requests[0]!.path, "/api/v1/images", "a model known to draw transparency does so without the list");
  assert.deepEqual([requests[0]!.body.background, requests[0]!.body.output_format], ["transparent", "png"]);
  const listedRequest = async (model: string, extra: Partial<Parameters<typeof generateImage>[4]> = {}) => {
    requests.length = 0;
    await generateImage("openrouter", `${server.origin}/listed/api/v1`, "fixture-key", "openrouter", {
      model,
      prompt: "a red fox",
      width: 1920,
      height: 1080,
      allowLocalUrls: true,
      ...extra,
    });
    assert.equal(requests.length, 1, `${model} must be asked once`);
    return requests[0]!;
  };
  const twelvePictures = Array.from({ length: 12 }, () => png);
  const flux = await listedRequest("black-forest-labs/flux-3-1-image", {
    referenceImages: twelvePictures,
    transparentBackground: true,
  });
  assert.equal(flux.path, "/listed/api/v1/images");
  assert.equal((flux.body.input_references as unknown[]).length, 10, "FLUX 3.1 takes ten reference pictures");
  delete flux.body.input_references;
  assert.deepEqual(flux.body, {
    model: "black-forest-labs/flux-3-1-image",
    prompt: "a red fox",
    resolution: "2K",
    aspect_ratio: "16:9",
  });
  assert.deepEqual((await listedRequest("sourceful/riverflow-v2.7-pro", { transparentBackground: true })).body, {
    model: "sourceful/riverflow-v2.7-pro",
    prompt: "a red fox",
    resolution: "2K",
    background: "transparent",
    output_format: "png",
    aspect_ratio: "16:9",
  });
  const banana = await listedRequest("google/gemini-nano-banana-3", {
    referenceImages: twelvePictures,
    transparentBackground: true,
  });
  assert.equal(banana.path, "/listed/api/v1/images");
  assert.equal(banana.body.background, "transparent");
  assert.equal((banana.body.input_references as unknown[]).length, 12);
  const bananaCustom = await listedRequest("google/gemini-nano-banana-3", {
    imageDefaults: { service: "api", version: 1, seed: -1, customParameters: { image_config: { image_size: "8K" } } },
  });
  assert.equal(bananaCustom.path, "/listed/api/v1/chat/completions", "custom parameters are written for chat");
  assert.deepEqual(bananaCustom.body.image_config, { aspect_ratio: "16:9", image_size: "8K" });
  // Only the Images API draws a see-through background, whatever else the connection sends.
  const customParameters = { seed: 7 };
  const customSprite = await listedRequest("sourceful/riverflow-v2.7-pro", {
    transparentBackground: true,
    imageDefaults: { service: "api", version: 1, seed: -1, customParameters },
  });
  assert.equal(customSprite.path, "/listed/api/v1/images");
  assert.deepEqual([customSprite.body.background, customSprite.body.seed], ["transparent", 7]);
  assert.deepEqual((await listedRequest("future/words-only", { referenceImages: [png] })).body, {
    model: "future/words-only",
    prompt: "a red fox",
    resolution: "2K",
    aspect_ratio: "1:1",
  });
  assert.equal(
    (await listedRequest("krea/krea-2-large")).path,
    "/listed/api/v1/images",
    "an unlisted model by its name",
  );

  for (const model of [
    "microsoft/mai-image-2.5",
    "x-ai/grok-imagine-image-2.0",
    "black-forest-labs/flux.2-pro",
    "google/gemini-2.5-flash-image",
  ])
    assert.equal(usesOpenRouterImagesApi(model), false, "Existing chat-capable models retain their route");
} finally {
  await server.close();
}
console.info("OpenRouter image endpoint regression passed");
