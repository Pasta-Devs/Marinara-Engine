/**
 * Image edits need a connection that sends the picture to its model (#7685). A provider that drops it
 * (Pollinations sends only the prompt and size) draws a new picture, as a blink or talk picture redrawn
 * as a full-body shot.
 *   - every backend generateImage calls has an entry in the reference-picture table, matching its adapter;
 *   - the 2D Avatars generator knows before anything is paid for which connections can edit its sprite: one
 *     that can't is never asked for an edit, and draws a new face with its blink and talk pictures instead
 *     (avatar-variant-composite.regression.ts covers the set);
 *   - a fallback connection that would drop the picture is skipped for an edit, one that takes it is used;
 *   - SpicyAPI, whose model's input schema decides, refuses an edit before a task is created;
 *   - Stability v2 uploads a reference's own bytes and type, whether it arrives as a data URL or as bare base64;
 *   - AUTOMATIC1111 and Draw Things img2img get the reference as plain base64 in `init_images`, from a data URL
 *     too: Draw Things answers a data URL with 422 "not valid Base64" (#9598);
 *   - a cut-out goes out on white instead of the backdrop colour left in its see-through pixels (#12295) and along
 *     its barely visible outline (#12331).
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import {
  imageEditValidationError,
  resolveImageEditCapabilities,
} from "../../../packages/shared/src/utils/image-edit.js";
import { makeTempStore } from "../fixtures/temp-store.js";

// Canvas editing is narrower than reference-picture support, and the UI and server share this decision.
{
  const target = (serviceHint: string, baseUrl = "https://images.example.test") => ({
    source: serviceHint,
    serviceHint,
    baseUrl,
  });
  const native = target("novelai", "https://image.novelai.net");
  assert.deepEqual(resolveImageEditCapabilities(native), {
    img2img: true,
    inpainting: true,
    noise: true,
    reuseSeed: true,
  });
  assert.equal(resolveImageEditCapabilities(target("novelai")).img2img, false);
  assert.equal(resolveImageEditCapabilities(target("openai")).img2img, false);
  assert.equal(resolveImageEditCapabilities(target("automatic1111")).inpainting, true);
  assert.deepEqual(resolveImageEditCapabilities(target("drawthings")), {
    img2img: true,
    inpainting: false,
    noise: false,
    reuseSeed: false,
  });
  assert.equal(imageEditValidationError(target("drawthings"), { editMode: "img2img" }), null);
  assert.match(
    imageEditValidationError(target("drawthings"), { editMode: "infill", maskImage: "mask" })!,
    /inpainting/,
  );
  assert.match(imageEditValidationError(target("automatic1111"), { editMode: "img2img", noise: 0.2 })!, /noise/);
  assert.match(imageEditValidationError(native, { editMode: "infill" })!, /painted mask/);
  assert.match(imageEditValidationError(native, { editMode: "img2img", maskImage: "mask" })!, /only valid/);
  assert.match(imageEditValidationError(target("automatic1111"), { reuseSeed: true })!, /seed/);
  assert.equal(imageEditValidationError(target("automatic1111"), { seedOverride: 123 }), null);
  assert.equal(imageEditValidationError(target("drawthings"), { seedOverride: 123 }), null);
  assert.match(imageEditValidationError(target("openai"), { seedOverride: 123 })!, /seed/);
}

const store = makeTempStore("image-edit-reference");
process.env.IMAGE_LOCAL_URLS_ENABLED = "true";

const { logger } = await import("../../../packages/server/src/lib/logger.js");
const { getSharp } = await import("../../../packages/server/src/services/image/sharp-runtime.js");
const {
  IMAGE_EDIT_REFERENCE_TOO_LARGE_MESSAGE,
  IMAGE_EDIT_UNSUPPORTED_MESSAGE,
  generateImage,
  imageConnectionTakesReferencePicture,
} = await import("../../../packages/server/src/services/image/image-generation.js");
const { drawAvatarImageEdit, resolveAvatarImageConnection } =
  await import("../../../packages/server/src/services/avatars/generation/generation-context.js");
const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");

assert.equal(
  IMAGE_EDIT_UNSUPPORTED_MESSAGE,
  "This image connection can't edit pictures. Choose one that accepts a reference picture.",
);

// ── The table, backend by backend ──
{
  const takes = (
    serviceHint: string,
    { baseUrl = "https://images.example.test/v1", model = "", comfyWorkflow = "" } = {},
  ) =>
    imageConnectionTakesReferencePicture({ source: serviceHint || model, baseUrl, serviceHint, model, comfyWorkflow });
  const withReference = JSON.stringify({ 1: { inputs: { image: "%reference_image%" } } });
  const withNumberedName = JSON.stringify({ 1: { inputs: { image: "%reference_image_name_01%" } } });
  // An edit sends one picture, into %reference_image% or the _01 slot only.
  const withLaterSlotOnly = JSON.stringify({ 1: { inputs: { image: "%reference_image_02%" } } });
  const withLaterNameSlotOnly = JSON.stringify({ 1: { inputs: { image: "%reference_image_name_03%" } } });
  const textOnly = JSON.stringify({ 1: { inputs: { text: "%prompt%" } } });
  const withReferenceAndNameSlot = JSON.stringify({
    1: { inputs: { image: "%reference_image%" } },
    2: { inputs: { image: "%reference_image_name_02%" } },
  });
  const cases: Array<[backend: string, label: string, expected: boolean, actual: boolean]> = [
    ["pollinations", "Pollinations sends only the prompt", false, takes("pollinations")],
    [
      "pollinations",
      "an avatar connection with no service and no URL is Pollinations",
      false,
      takes("", { baseUrl: "https://image.pollinations.ai" }),
    ],
    ["togetherai", "Together AI", false, takes("togetherai", { model: "black-forest-labs/FLUX.1-schnell-Free" })],
    ["horde", "Horde", false, takes("horde")],
    ["venice", "Venice", false, takes("venice", { model: "qwen-image-2" })],
    ["zai", "Z.AI", false, takes("zai", { model: "glm-image" })],
    ["fal", "fal.ai", false, takes("fal", { model: "fal-ai/flux/dev" })],
    ["openai", "GPT Image edits", true, takes("openai", { model: "gpt-image-1" })],
    ["openai", "DALL-E is asked for a new picture", false, takes("openai", { model: "dall-e-3" })],
    ["codex_chatgpt", "ChatGPT plan", true, takes("codex_chatgpt")],
    ["arli", "Arli img2img", true, takes("arli", { model: "fixture" })],
    ["nanogpt", "NanoGPT", true, takes("", { baseUrl: "https://nano-gpt.com/api/v1", model: "flux-kontext" })],
    ["openrouter", "OpenRouter", true, takes("openrouter", { model: "google/gemini-2.5-flash-image" })],
    ["xai", "xAI edits", true, takes("xai", { model: "grok-2-image" })],
    ["gemini_image", "Gemini image", true, takes("gemini_image", { model: "gemini-2.5-flash-image" })],
    ["automatic1111", "A1111 img2img", true, takes("automatic1111")],
    ["automatic1111", "Draw Things img2img", true, takes("drawthings")],
    ["spicyapi", "SpicyAPI (checked against the model when asked)", true, takes("spicyapi")],
    ["stability", "Stability v2 image-to-image", true, takes("stability", { baseUrl: "https://api.stability.ai" })],
    [
      "stability",
      "Stability v1 is text-to-image",
      false,
      takes("stability", { baseUrl: "https://api.stability.ai/v1" }),
    ],
    [
      "novelai",
      "NovelAI V4.5 precise reference",
      true,
      takes("novelai", { baseUrl: "https://image.novelai.net", model: "nai-diffusion-4-5-full" }),
    ],
    ["novelai", "NovelAI's default model", true, takes("novelai", { baseUrl: "https://image.novelai.net" })],
    [
      "novelai",
      "NovelAI V5 precise reference",
      true,
      takes("novelai", { baseUrl: "https://image.novelai.net", model: "nai-diffusion-5-full" }),
    ],
    [
      "novelai",
      "NovelAI V4 has no precise reference",
      false,
      takes("novelai", { baseUrl: "https://image.novelai.net", model: "nai-diffusion-4-full" }),
    ],
    [
      "novelai",
      "a NovelAI proxy gets them through chat completions",
      true,
      takes("novelai", { baseUrl: "https://proxy.example.test/v1", model: "nai-diffusion-5-full" }),
    ],
    ["atlas", "an Atlas Cloud edit model", true, takes("atlas", { model: "black-forest-labs/flux-kontext-dev" })],
    [
      "atlas",
      "an Atlas Cloud text-to-image model",
      false,
      takes("atlas", { model: "google/nano-banana/text-to-image" }),
    ],
    ["comfyui", "ComfyUI's built-in workflow", false, takes("comfyui")],
    ["comfyui", "a ComfyUI workflow without a slot", false, takes("comfyui", { comfyWorkflow: textOnly })],
    ["comfyui", "a ComfyUI workflow with a slot", true, takes("comfyui", { comfyWorkflow: withReference })],
    ["comfyui", "a numbered ComfyUI file slot", true, takes("comfyui", { comfyWorkflow: withNumberedName })],
    [
      "comfyui",
      "a ComfyUI workflow with only a later slot never gets the picture",
      false,
      takes("comfyui", { comfyWorkflow: withLaterSlotOnly }),
    ],
    [
      "comfyui",
      "a ComfyUI workflow with only a later file slot never gets the picture",
      false,
      takes("comfyui", { comfyWorkflow: withLaterNameSlotOnly }),
    ],
    ["swarmui", "SwarmUI prompt images", true, takes("swarmui")],
    ["swarmui", "a SwarmUI workflow without a slot", false, takes("swarmui", { comfyWorkflow: textOnly })],
    ["swarmui", "a SwarmUI workflow with a slot", true, takes("swarmui", { comfyWorkflow: withReference })],
    ["swarmui", "SwarmUI refuses file-name slots", false, takes("swarmui", { comfyWorkflow: withNumberedName })],
    [
      "swarmui",
      "SwarmUI refuses a file-name slot next to a picture slot",
      false,
      takes("swarmui", { comfyWorkflow: withReferenceAndNameSlot }),
    ],
    [
      "swarmui",
      "a SwarmUI workflow with only a later slot never gets the picture",
      false,
      takes("swarmui", { comfyWorkflow: withLaterSlotOnly }),
    ],
    ["runpod_comfyui", "a RunPod workflow without a slot", false, takes("runpod_comfyui", { comfyWorkflow: textOnly })],
    [
      "runpod_comfyui",
      "a RunPod workflow with a slot",
      true,
      takes("runpod_comfyui", { comfyWorkflow: withReference }),
    ],
    [
      "runpod_comfyui",
      "a RunPod workflow with only a later slot never gets the picture",
      false,
      takes("runpod_comfyui", { comfyWorkflow: withLaterSlotOnly }),
    ],
  ];
  for (const [, label, expected, actual] of cases) assert.equal(actual, expected, label);

  // A backend added to generateImage needs its own entry here (and in the table).
  const source = readFileSync(
    new URL("../../../packages/server/src/services/image/image-generation.ts", import.meta.url),
    "utf8",
  );
  const generate = source.slice(source.indexOf("export async function generateImage("));
  const dispatch = generate.slice(generate.indexOf("switch (resolvedSource)"), generate.indexOf("default:"));
  const backends = [...dispatch.matchAll(/case "([a-z0-9_]+)":/gu)].map((match) => match[1]!);
  assert.ok(backends.length >= 20, `generateImage dispatches every backend: ${backends.join(", ")}`);
  const covered = new Set(cases.map(([backend]) => backend));
  assert.deepEqual(
    backends.filter((backend) => !covered.has(backend)),
    [],
    "every backend generateImage calls is checked against its adapter",
  );
}

// ── The avatar generator knows which connections drop the picture ──
const db = await createFileNativeDB();
{
  const connections = createConnectionsStorage(db);
  const pollinations = await connections.create({
    name: "Pollinations",
    provider: "image_generation",
    imageService: "pollinations",
    model: "",
  } as never);
  const drops = await resolveAvatarImageConnection(db, pollinations.id);
  assert.equal(drops.canEdit, false, "Pollinations can't edit a sprite, so it draws a set instead");
  const gptImage = await connections.create({
    name: "GPT Image",
    provider: "image_generation",
    imageService: "openai",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-image-1",
  } as never);
  const resolved = await resolveAvatarImageConnection(db, gptImage.id);
  assert.equal(resolved.conn.id, gptImage.id, "a connection that edits pictures is used");
  assert.equal(resolved.canEdit, true, "and edits the sprite");
  // A connection can name another one for its pictures with references (#12129), and an edit is one.
  await connections.update(pollinations.id, { imageReferenceConnectionId: gptImage.id });
  const handedOver = await resolveAvatarImageConnection(db, pollinations.id);
  assert.deepEqual([handedOver.conn.id, handedOver.canEdit], [gptImage.id, true]);
}

// ── Fallbacks for an edit, and SpicyAPI's per-model check ──
const sharp = await getSharp();
const picture = await sharp({ create: { width: 64, height: 64, channels: 3, background: { r: 200, g: 120, b: 90 } } })
  .png()
  .toBuffer();
const requests: string[] = [];
/** Each Stability request's multipart body, with its content type, to read back the uploaded picture. */
const stabilityBodies: Array<{ body: Buffer; type: string }> = [];
/** Each SD Web UI API request's JSON body, to read back `init_images`. */
const sdApiBodies: Array<Record<string, unknown>> = [];
const server = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const url = request.url ?? "";
  requests.push(url);
  if (url.startsWith("/stability/")) {
    stabilityBodies.push({ body: Buffer.concat(chunks), type: String(request.headers["content-type"]) });
    response.setHeader("content-type", "image/png");
    response.end(picture);
    return;
  }
  if (url.startsWith("/sd/")) {
    sdApiBodies.push(JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>);
    response.setHeader("content-type", "application/json");
    response.end(
      JSON.stringify({
        images: [(sdApiBodies.at(-1)?.init_images as string[] | undefined)?.[0] ?? picture.toString("base64")],
      }),
    );
    return;
  }
  response.setHeader("content-type", "application/json");
  if (url.startsWith("/primary/")) {
    response.statusCode = 500;
    response.end(JSON.stringify({ error: { message: "primary is down" } }));
  } else if (url.startsWith("/spicy/api/v1/models/")) {
    const model = decodeURIComponent(url.slice("/spicy/api/v1/models/".length));
    const inputSchema = model.endsWith("/edit")
      ? { properties: { prompt: {}, image_urls: { maxItems: 1 } } }
      : { properties: { prompt: {}, width: {}, height: {} } };
    response.end(JSON.stringify({ code: 200, msg: "success", data: { model, inputSchema } }));
  } else if (url.startsWith("/spicy/")) {
    response.statusCode = 503;
    response.end(JSON.stringify({ code: 503, msg: "fixture stops here" }));
  } else {
    response.end(JSON.stringify({ data: [{ b64_json: picture.toString("base64") }] }));
  }
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const warnings: string[] = [];
const warn = logger.warn.bind(logger);
(logger as { warn: unknown }).warn = (...args: unknown[]) => {
  warnings.push(args.map(String).join(" "));
};
try {
  const { port } = server.address() as { port: number };
  const base = `http://127.0.0.1:${port}`;
  const fallback = (serviceHint: string, model: string) => ({
    connectionId: `fallback-${serviceHint}`,
    connectionName: `Fallback ${serviceHint}`,
    provider: "image_generation",
    source: model || serviceHint,
    baseUrl: `${base}/fallback/v1`,
    apiKey: "fixture-key",
    serviceHint,
    model,
  });
  const edit = (imageFallback: ReturnType<typeof fallback>) =>
    drawAvatarImageEdit({
      image: {
        conn: {
          id: "primary",
          provider: "image_generation",
          baseUrl: `${base}/primary/v1`,
          apiKey: "fixture-key",
          model: "gpt-image-1",
          imageService: "openai",
        } as never,
        fallback: imageFallback,
      },
      prompt: "Close both eyes.",
      source: { label: "neutral", png: picture, width: 64, height: 64, transparent: false, hash: "" },
      debug: false,
      logLabel: "pngtuber neutral eyes-closed",
    });

  requests.length = 0;
  await assert.rejects(edit(fallback("togetherai", "black-forest-labs/FLUX.1-schnell-Free")), /primary is down/u);
  assert.deepEqual(
    requests.filter((url) => url.startsWith("/fallback/")),
    [],
    "a fallback that would draw a new picture is never asked",
  );
  assert.ok(
    warnings.some((line) => line.includes("skipped fallback connection") && line.includes("fallback-togetherai")),
    "the skipped fallback is logged",
  );

  requests.length = 0;
  const kept = await edit(fallback("openai", "gpt-image-1"));
  assert.ok(kept.length > 0, "a fallback that edits pictures draws the edit");
  assert.deepEqual(
    requests.filter((url) => url.startsWith("/fallback/")),
    ["/fallback/v1/images/edits"],
    "the fallback is sent the picture",
  );

  // SpicyAPI reads the model's inputs first; a model without a picture input is refused before a task.
  const spicy = (model: string) =>
    generateImage("spicyapi", `${base}/spicy`, "fixture-key", "spicyapi", {
      prompt: "Close both eyes.",
      model,
      referenceImage: picture.toString("base64"),
      referenceIsCanvas: true,
      allowLocalUrls: true,
    });
  requests.length = 0;
  await assert.rejects(spicy("acme/text/text-to-image"), { message: IMAGE_EDIT_UNSUPPORTED_MESSAGE });
  assert.deepEqual(
    requests,
    ["/spicy/api/v1/models/acme/text/text-to-image"],
    "no task is created for a model that would redraw",
  );
  // A custom picture field is not the model's picture input: the edit is still refused before a task.
  requests.length = 0;
  await assert.rejects(
    generateImage("spicyapi", `${base}/spicy`, "fixture-key", "spicyapi", {
      prompt: "Close both eyes.",
      model: "acme/text/text-to-image",
      referenceImage: picture.toString("base64"),
      referenceIsCanvas: true,
      allowLocalUrls: true,
      imageDefaults: { customParameters: { image_url: "https://images.example.test/other.png" } } as never,
    }),
    { message: IMAGE_EDIT_UNSUPPORTED_MESSAGE },
  );
  assert.ok(!requests.some((url) => url.includes("createTask")), "no task for a custom picture field");
  // A picture too large to fit SpicyAPI's inline limit, and too broken to shrink, is dropped: the error says so
  // instead of claiming the model can't edit pictures, and no task is made.
  requests.length = 0;
  await assert.rejects(
    generateImage("spicyapi", `${base}/spicy`, "fixture-key", "spicyapi", {
      prompt: "Close both eyes.",
      model: "acme/picture/edit",
      referenceImage: Buffer.alloc(1_200_000, 7).toString("base64"),
      referenceIsCanvas: true,
      allowLocalUrls: true,
    }),
    { message: IMAGE_EDIT_REFERENCE_TOO_LARGE_MESSAGE },
  );
  assert.ok(!requests.some((url) => url.includes("createTask")), "no task for a picture that didn't fit");
  requests.length = 0;
  await assert.rejects(spicy("acme/picture/edit"), /fixture stops here/u);
  assert.ok(
    requests.some((url) => url.startsWith("/spicy/api/v1/jobs/createTask")),
    "a model with a picture input gets its task",
  );

  // Stability v2 image-to-image: the picture's real bytes, as a PNG, whatever form the reference came in.
  const dataUrl = `data:image/png;base64,${picture.toString("base64")}`;
  for (const [label, reference] of [
    ["a data URL", { referenceImage: dataUrl }],
    ["a data URL among several", { referenceImages: [dataUrl] }],
    ["bare base64", { referenceImage: picture.toString("base64") }],
  ] as const) {
    stabilityBodies.length = 0;
    await generateImage("stability", `${base}/stability`, "fixture-key", "stability", {
      prompt: "Two people at the lamp.",
      width: 768,
      height: 1344,
      allowLocalUrls: true,
      ...reference,
    });
    assert.equal(stabilityBodies.length, 1, label);
    const sent = stabilityBodies[0]!;
    const form = await new Response(sent.body, { headers: { "content-type": sent.type } }).formData();
    const image = form.get("image") as File;
    assert.ok(Buffer.from(await image.arrayBuffer()).equals(picture), `${label}: the picture's own bytes`);
    assert.equal(image.type, "image/png", label);
    assert.equal(form.get("mode"), "image-to-image", label);
  }

  // A1111 and Draw Things img2img: plain base64 in init_images, whatever form the reference came in. Draw Things
  // also gets the picture resized to the asked size, which it needs to match exactly.
  for (const service of ["automatic1111", "drawthings"]) {
    for (const [label, reference] of [
      ["a data URL", { referenceImage: dataUrl }],
      ["a data URL among several", { referenceImages: [dataUrl] }],
      ["bare base64", { referenceImage: picture.toString("base64") }],
    ] as const) {
      sdApiBodies.length = 0;
      await generateImage("", `${base}/sd`, "", service, {
        prompt: "A portrait by the window.",
        width: 64,
        height: 96,
        allowLocalUrls: true,
        ...reference,
      });
      assert.equal(sdApiBodies.length, 1, `${service}, ${label}`);
      const init = (sdApiBodies[0]!.init_images as string[] | undefined)?.[0] ?? "";
      assert.match(init, /^[A-Za-z0-9+/]+=*$/u, `${service}, ${label}: plain base64`);
      const sent = Buffer.from(init, "base64");
      if (service === "automatic1111") {
        assert.ok(sent.equals(picture), `${service}, ${label}: the picture's own bytes`);
      } else {
        const { format, width, height } = await sharp(sent).metadata();
        assert.deepEqual({ format, width, height }, { format: "png", width: 64, height: 96 }, `${service}, ${label}`);
      }
    }
  }
  // A cut-out: green left in its see-through left half, opaque on the right. It goes out as white there, still
  // see-through, its visible half untouched.
  const halfGreen = Buffer.alloc(64 * 64 * 4);
  for (let pixel = 0; pixel < 64 * 64; pixel++) {
    halfGreen.set(pixel % 64 < 32 ? [0, 177, 64, 0] : [200, 120, 90, 255], pixel * 4);
  }
  const cutout = await sharp(halfGreen, { raw: { width: 64, height: 64, channels: 4 } })
    .png()
    .toBuffer();
  const edges = async (file: Buffer) => {
    const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
    return [[...data.subarray(0, 4)], [...data.subarray((info.width - 1) * 4, info.width * 4)]];
  };
  const onWhite = [
    [255, 255, 255, 0],
    [200, 120, 90, 255],
  ];
  const cutoutUrl = `data:image/png;base64,${cutout.toString("base64")}`;
  const sentToStability = async (referenceImages: string[]) => {
    stabilityBodies.length = 0;
    await generateImage("stability", `${base}/stability`, "fixture-key", "stability", {
      prompt: "Two people at the lamp.",
      referenceImages,
      allowLocalUrls: true,
    });
    const { body, type } = stabilityBodies[0]!;
    const form = await new Response(body, { headers: { "content-type": type } }).formData();
    return Buffer.from(await (form.get("image") as File).arrayBuffer());
  };
  for (const reference of [cutoutUrl, cutout.toString("base64")]) {
    const sent = await sentToStability([reference]);
    assert.deepEqual(await edges(sent), onWhite, "Stability: the old backdrop is white");
    assert.ok((await sentToStability([sent.toString("base64")])).equals(sent), "a clean cut-out keeps its own bytes");
  }
  // The barely visible pixels along a cut-out's outline keep their alpha, not the backdrop's green (#12331).
  const faint = Buffer.from(halfGreen);
  for (let pixel = 0; pixel < 64 * 64; pixel++) if (pixel % 64 < 32) faint[pixel * 4 + 3] = 4;
  const faintCutout = await sharp(faint, { raw: { width: 64, height: 64, channels: 4 } })
    .png()
    .toBuffer();
  assert.deepEqual(
    await edges(await sentToStability([faintCutout.toString("base64")])),
    [
      [255, 255, 255, 4],
      [200, 120, 90, 255],
    ],
    "Stability: the faint outline is white too",
  );
  for (const [service, extra] of [
    ["automatic1111", { referenceImage: cutoutUrl }],
    ["automatic1111", { sourceImage: cutoutUrl, editMode: "img2img" }],
    ["drawthings", { referenceImage: cutoutUrl }],
  ] as const) {
    sdApiBodies.length = 0;
    await generateImage("", `${base}/sd`, "", service, {
      prompt: "A portrait by the window.",
      width: 128,
      height: 128,
      allowLocalUrls: true,
      ...extra,
    });
    const init = Buffer.from((sdApiBodies[0]!.init_images as string[])[0]!, "base64");
    assert.deepEqual(await edges(init), onWhite, `${service}: the old backdrop is white, resized or not`);
  }
  // Explicit editing uses the source canvas, not reference images or a stale requested size.
  for (const service of ["automatic1111", "drawthings"]) {
    sdApiBodies.length = 0;
    const result = await generateImage("", `${base}/sd`, "", service, {
      prompt: "A blue shirt.",
      sourceImage: dataUrl,
      editMode: "img2img",
      strength: 0.42,
      seedOverride: 123,
      width: 128,
      height: 96,
      referenceImage: "ignored reference",
      allowLocalUrls: true,
    });
    const body = sdApiBodies[0]!;
    const canvasSize = service === "drawthings" ? 128 : 64;
    assert.equal(result.width, canvasSize, "saved edit dimensions follow the prepared canvas");
    assert.equal(result.height, canvasSize);
    assert.equal(body.denoising_strength, 0.42, `${service}: explicit edit strength`);
    assert.equal(body.seed, 123, `${service}: explicit fixed seed`);
    assert.equal(body.width, canvasSize);
    assert.equal(body.height, canvasSize);
    assert.equal(body.mask, undefined);
    assert.equal(service === "drawthings" ? body.cfg_scale : body.guidance_scale, undefined);
    const sent = await sharp(Buffer.from((body.init_images as string[])[0]!, "base64"))
      .raw()
      .toBuffer();
    assert.ok(
      sent.equals(await sharp(picture).resize(canvasSize, canvasSize).raw().toBuffer()),
      `${service}: source canvas pixels`,
    );
  }

  // Draw Things converts pixel dimensions into 64px latent blocks and accepts 128..8192.
  const unaligned = await sharp({ create: { width: 600, height: 904, channels: 3, background: "#123456" } })
    .png()
    .toBuffer();
  sdApiBodies.length = 0;
  const aligned = await generateImage("", `${base}/sd`, "", "drawthings", {
    prompt: "A blue shirt.",
    sourceImage: unaligned.toString("base64"),
    editMode: "img2img",
    allowLocalUrls: true,
  });
  const alignedBody = sdApiBodies[0]!;
  assert.equal(alignedBody.width, 576);
  assert.equal(alignedBody.height, 896);
  assert.equal(aligned.width, alignedBody.width);
  assert.equal(aligned.height, alignedBody.height);
  const alignedSource = await sharp(Buffer.from((alignedBody.init_images as string[])[0]!, "base64")).metadata();
  assert.equal(alignedSource.width, aligned.width);
  assert.equal(alignedSource.height, aligned.height);
  const alignedOutput = await sharp(Buffer.from(aligned.base64, "base64")).metadata();
  assert.equal(alignedOutput.width, aligned.width);
  assert.equal(alignedOutput.height, aligned.height);

  const oversized = await sharp({ create: { width: 16384, height: 512, channels: 3, background: "#164e63" } })
    .png()
    .toBuffer();
  const scaled = await generateImage("", `${base}/sd`, "", "drawthings", {
    prompt: "A blue shirt.",
    sourceImage: oversized.toString("base64"),
    editMode: "img2img",
    allowLocalUrls: true,
  });
  assert.equal(scaled.width, 8192);
  assert.equal(scaled.height, 256, "oversized canvases scale both dimensions before grid alignment");

  const maskPixels = Buffer.alloc(64 * 64);
  maskPixels[13 * 64 + 17] = 255;
  const mask = await sharp(maskPixels, { raw: { width: 64, height: 64, channels: 1 } })
    .png()
    .toBuffer();
  sdApiBodies.length = 0;
  await generateImage("", `${base}/sd`, "", "automatic1111", {
    prompt: "A blue shirt.",
    sourceImage: dataUrl,
    editMode: "infill",
    maskImage: mask.toString("base64"),
    strength: 0.6,
    allowLocalUrls: true,
  });
  const body = sdApiBodies[0]!;
  const sentMask = await sharp(Buffer.from(body.mask as string, "base64"))
    .greyscale()
    .raw()
    .toBuffer();
  assert.equal(body.inpainting_mask_invert, 0, "white means redraw");
  assert.equal(body.mask_blur, 0);
  assert.equal(body.denoising_strength, 0.6);
  assert.ok(sentMask.equals(maskPixels), "A1111 mask retains single-pixel precision rather than NovelAI's 8x8 blocks");

  for (const [service, extra, message] of [
    ["drawthings", { editMode: "infill", maskImage: mask.toString("base64") }, /inpainting/],
    ["automatic1111", { editMode: "img2img", noise: 0.2 }, /noise/],
    ["openai", { editMode: "img2img" }, /image-to-image/],
    ["automatic1111", { editMode: "img2img", sourceImage: "" }, /source image/],
    [
      "automatic1111",
      {
        editMode: "infill",
        maskImage: (
          await sharp(Buffer.alloc(64 * 64), { raw: { width: 64, height: 64, channels: 1 } })
            .png()
            .toBuffer()
        ).toString("base64"),
      },
      /mask is empty/,
    ],
  ] as const) {
    sdApiBodies.length = 0;
    await assert.rejects(
      generateImage("", `${base}/sd`, "", service, {
        prompt: "Edit",
        sourceImage: dataUrl,
        allowLocalUrls: true,
        ...extra,
      }),
      message,
    );
    assert.equal(sdApiBodies.length, 0, `${service}: invalid edits make no provider request`);
  }

  requests.length = 0;
  await assert.rejects(
    generateImage("", `${base}/primary`, "", "automatic1111", {
      prompt: "Edit",
      sourceImage: dataUrl,
      editMode: "infill",
      maskImage: mask.toString("base64"),
      allowLocalUrls: true,
      fallback: { ...fallback("drawthings", ""), baseUrl: `${base}/sd` },
    }),
    /primary is down/,
  );
  assert.ok(
    !requests.some((url) => url.startsWith("/sd/")),
    "an inpainting edit never falls back to maskless Draw Things",
  );

  sdApiBodies.length = 0;
  await generateImage("", `${base}/primary`, "", "automatic1111", {
    prompt: "Edit",
    sourceImage: dataUrl,
    editMode: "img2img",
    strength: 0.4,
    allowLocalUrls: true,
    fallback: { ...fallback("drawthings", ""), baseUrl: `${base}/sd` },
    onFallback: async () => {},
  });
  assert.equal(sdApiBodies[0]!.denoising_strength, 0.4, "a compatible fallback retains the explicit edit");
} finally {
  (logger as { warn: unknown }).warn = warn;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await store.remove();
}
