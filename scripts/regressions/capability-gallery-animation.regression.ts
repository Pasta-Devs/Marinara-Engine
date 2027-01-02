import assert from "node:assert/strict";
import { promises as dns } from "node:dns";
import { existsSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { VideoGenerationRequest } from "../../packages/shared/src/types/generation-integration.js";

const directory = mkdtempSync(join(tmpdir(), "marinara-gallery-animation-"));
const outside = mkdtempSync(join(tmpdir(), "marinara-gallery-animation-outside-"));
process.env.DATA_DIR = directory;
process.env.FILE_STORAGE_DIR = join(directory, "storage");
process.env.MARINARA_ENV_FILE = join(directory, ".env");
process.env.LOG_LEVEL = "silent";
const { createFileNativeDB } = await import("../../packages/server/src/db/file-backed-store.js");
const { createConnectionsStorage } = await import("../../packages/server/src/services/storage/connections.storage.js");
const { createGlobalGalleryStorage } =
  await import("../../packages/server/src/services/storage/global-gallery.storage.js");
const { createConnectionSchema } = await import("../../packages/shared/dist/index.js");
const { apiConnections } = await import("../../packages/server/src/db/schema/index.js");
const { eq } = await import("../../packages/server/src/db/file-query.js");
const { animateCapabilityGalleryImage } =
  await import("../../packages/server/src/services/capability-packages/capability-gallery-animation.service.js");
const { createCapabilityIntegrationHost } =
  await import("../../packages/server/src/services/capability-packages/capability-integrations.service.js");
const { withGlobalGalleryImageLifecycleLocks } =
  await import("../../packages/server/src/services/image/gallery-file-lifecycle.js");
const { getSharp } = await import("../../packages/server/src/utils/sharp.js");
const db = await createFileNativeDB();
const connections = createConnectionsStorage(db);
const gallery = createGlobalGalleryStorage(db);
const root = join(directory, "gallery", "global");
mkdirSync(root, { recursive: true });
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const calls: Array<{ source: string; baseUrl: string; key: string; service: string; request: VideoGenerationRequest }> =
  [];
const video = { base64: "fixture-mp4", mimeType: "video/mp4", ext: "mp4" } as const;
const provider: Parameters<typeof animateCapabilityGalleryImage>[2] = async (
  source,
  baseUrl,
  key,
  service,
  request,
) => {
  calls.push({ source, baseUrl, key, service, request });
  return video;
};
try {
  const primary = await connections.create(
    createConnectionSchema.parse({
      name: "Animation fixture",
      provider: "video_generation",
      videoGenerationSource: "openrouter",
      videoService: "openrouter",
      apiKey: "saved-primary-secret",
      model: "fixture-video-model",
    }),
  );
  await connections.updateDefaultParameters(primary.id, {
    videoGeneration: {
      service: "openrouter",
      customHeaders: { "X-Route": "gpu-a" },
      openrouter: { durationSeconds: 6, aspectRatio: "9:16", resolution: "480p" },
    },
  });
  const fallback = await connections.create(
    createConnectionSchema.parse({
      name: "Fallback fixture",
      provider: "video_generation",
      videoGenerationSource: "xai",
      apiKey: "saved-fallback-secret",
      model: "fallback-video-model",
      fallbackForAgents: true,
    }),
  );
  writeFileSync(join(root, "fixture.png"), png);
  const image = await gallery.createImage({ filePath: "global/fixture.png" });
  assert(image);
  const input = {
    connectionId: primary.id,
    galleryImageId: image.id,
    prompt: "Subtle wind in a looping illustration.",
  };
  for (const permissions of [[], ["network"], ["storage"]]) {
    const host = createCapabilityIntegrationHost(permissions, db);
    assert.throws(() => host.videos.animateGalleryImage!(input), /permission/);
  }
  const result = await animateCapabilityGalleryImage(db, input, provider);
  assert.deepEqual(result, video);
  assert(!JSON.stringify(result).includes("secret"), "the package receives no saved credentials or connection fields");
  assert.equal(calls[0].key, "saved-primary-secret", "only the host reads the decrypted saved key");
  assert.equal(calls[0].source, "openrouter");
  assert.equal(calls[0].request.model, "fixture-video-model");
  assert.equal(calls[0].request.durationSeconds, 6);
  assert.equal(calls[0].request.aspectRatio, "9:16");
  assert.equal(calls[0].request.resolution, "480p");
  assert.deepEqual(calls[0].request.customHeaders, { "X-Route": "gpu-a" }, "saved custom headers reach the provider");
  assert.equal(calls[0].request.referenceImage?.mimeType, "image/png");
  assert.equal(calls[0].request.referenceImage?.base64, png.toString("base64"));
  assert.equal(calls[0].request.referenceImage?.url, "/api/global-gallery/file/fixture.png");
  assert.equal(calls[0].request.lastFrameImage, undefined);
  assert.equal(calls[0].request.queue, true);
  assert.equal(calls[0].request.connectionKey, primary.id);
  assert.equal(calls[0].request.fallback?.connectionId, fallback.id);
  assert.equal(calls[0].request.fallback?.apiKey, "saved-fallback-secret");
  await animateCapabilityGalleryImage(
    db,
    { ...input, loop: true, durationSeconds: 5, aspectRatio: "16:9", debugMode: true },
    provider,
  );
  assert.deepEqual(calls[1].request.lastFrameImage, calls[1].request.referenceImage);
  assert.equal(calls[1].request.durationSeconds, 5);
  assert.equal(calls[1].request.aspectRatio, "16:9");
  assert.equal(calls[1].request.debugMode, true);
  const liveAbort = new AbortController();
  await animateCapabilityGalleryImage(db, { ...input, signal: liveAbort.signal }, provider);
  assert.equal(calls.at(-1)!.request.signal, liveAbort.signal, "cancellation reaches the queued provider");
  await connections.update(primary.id, { videoGenerationSource: "google_veo", videoService: "google_veo" });
  await animateCapabilityGalleryImage(db, { ...input, durationSeconds: 5 }, provider);
  assert.equal(calls.at(-1)!.request.durationSeconds, 8, "provider duration rules account for an image first frame");
  await connections.update(primary.id, { model: "gemini-omni-1.2-flash" });
  await animateCapabilityGalleryImage(db, { ...input, durationSeconds: 4 }, provider);
  assert.equal(calls.at(-1)!.request.durationSeconds, 4, "Omni on a Veo connection has Omni's lengths");
  await connections.update(primary.id, {
    videoGenerationSource: "openrouter",
    videoService: "openrouter",
    model: "fixture-video-model",
  });
  assert.equal(
    existsSync(join(directory, "game-scene-videos")),
    false,
    "the helper creates no chat rows or video files",
  );

  const beforeInvalid = calls.length;
  const wrong = await connections.create(createConnectionSchema.parse({ name: "Language", provider: "custom" }));
  const quarantined = await connections.create(
    createConnectionSchema.parse({
      name: "Unreviewed",
      provider: "video_generation",
      profileImportReviewRequired: true,
    }),
  );
  await db
    .update(apiConnections)
    .set({ profileImportReviewRequired: "true" })
    .where(eq(apiConnections.id, quarantined.id));
  for (const patch of [
    { connectionId: "missing" },
    { connectionId: wrong.id },
    { connectionId: quarantined.id },
    { galleryImageId: "missing" },
    { galleryImageId: "https://example.invalid/image.png" },
    { prompt: " " },
    { durationSeconds: NaN },
    { durationSeconds: 0 },
    { aspectRatio: "4:3" },
  ])
    await assert.rejects(animateCapabilityGalleryImage(db, { ...input, ...patch } as typeof input, provider));
  for (const path of ["../outside.png", "global/../fixture.png", "other/fixture.png", "global/missing.png"]) {
    const bad = await gallery.createImage({ filePath: path });
    assert(bad);
    await assert.rejects(animateCapabilityGalleryImage(db, { ...input, galleryImageId: bad.id }, provider));
  }
  writeFileSync(join(root, "invalid.png"), "not an image");
  const invalid = await gallery.createImage({ filePath: "global/invalid.png" });
  assert(invalid);
  await assert.rejects(animateCapabilityGalleryImage(db, { ...input, galleryImageId: invalid.id }, provider));
  writeFileSync(join(outside, "private.png"), png);
  symlinkSync(join(outside, "private.png"), join(root, "linked.png"));
  const linked = await gallery.createImage({ filePath: "global/linked.png" });
  assert(linked);
  await assert.rejects(animateCapabilityGalleryImage(db, { ...input, galleryImageId: linked.id }, provider));
  const abort = new AbortController();
  abort.abort();
  await assert.rejects(animateCapabilityGalleryImage(db, { ...input, signal: abort.signal }, provider), /abort/i);
  assert.equal(calls.length, beforeInvalid, "invalid, missing and cancelled inputs never contact the provider");
  await assert.rejects(
    animateCapabilityGalleryImage(db, input, async () => {
      throw new Error("fixture provider failure");
    }),
    /fixture provider failure/,
  );

  const sharp = await getSharp();
  assert(sharp, "the image conversion regression requires the installed image processor");
  const webp = await sharp({ create: { width: 2, height: 2, channels: 3, background: "pink" } })
    .webp()
    .toBuffer();
  writeFileSync(join(root, "fixture.webp"), webp);
  const converted = await gallery.createImage({ filePath: "global/fixture.webp" });
  assert(converted);
  await animateCapabilityGalleryImage(db, { ...input, galleryImageId: converted.id }, provider);
  assert.equal(calls.at(-1)!.request.referenceImage?.mimeType, "image/png");
  assert.notEqual(calls.at(-1)!.request.referenceImage?.base64, webp.toString("base64"));
  assert.equal(calls.at(-1)!.request.referenceImage?.url, undefined, "converted image bytes have no public URL");

  // Pictures a package sends along: a data URL or bare base64, in any format the gallery picture may have.
  const sentPictures = {
    lastFrameImage: `data:image/webp;base64,${webp.toString("base64")}`,
    characterImages: [
      { name: "  Anna ", image: png.toString("base64") },
      { name: "Ben", image: `data:image/png;base64,${png.toString("base64")}` },
    ],
  };
  const pngPicture = { base64: png.toString("base64"), mimeType: "image/png" };
  await animateCapabilityGalleryImage(db, { ...input, ...sentPictures, loop: true }, provider);
  const withPictures = calls.at(-1)!.request;
  assert.equal(withPictures.referenceImage?.base64, png.toString("base64"));
  assert.equal(withPictures.lastFrameImage?.mimeType, "image/png");
  const ending = await sharp(Buffer.from(withPictures.lastFrameImage!.base64, "base64")).metadata();
  assert.deepEqual([ending.format, ending.width], ["png", 2], "the last frame is the package's own, not the loop's");
  assert.deepEqual(withPictures.characterImages, [
    { ...pngPicture, name: "Anna" },
    { ...pngPicture, name: "Ben" },
  ]);
  // One that can't be read, or is larger than a gallery picture may be, is left out and the clip is made all the same.
  const tooLarge = Buffer.concat([png, Buffer.alloc(20 * 1024 * 1024)]).toString("base64");
  await animateCapabilityGalleryImage(
    db,
    {
      ...input,
      lastFrameImage: "data:image/png;base64,bm90IGEgcGljdHVyZQ==",
      characterImages: [{ name: "Cara", image: tooLarge }, ...sentPictures.characterImages],
    },
    provider,
  );
  assert.equal(calls.at(-1)!.request.lastFrameImage, undefined);
  assert.deepEqual(
    calls.at(-1)!.request.characterImages?.map(({ name }) => name),
    ["Anna", "Ben"],
  );
  await animateCapabilityGalleryImage(db, input, provider);
  assert.ok(!("characterImages" in calls.at(-1)!.request), "a request without them stays as it was");
  const beforeRefusal = calls.length;
  for (const characterImages of [
    Array.from({ length: 11 }, () => sentPictures.characterImages[0]!),
    [{ name: " ", image: png.toString("base64") }],
    [{ name: "Anna", image: "" }],
  ])
    await assert.rejects(animateCapabilityGalleryImage(db, { ...input, characterImages }, provider));
  assert.equal(calls.length, beforeRefusal);

  const filename = "Banner #1 + 100%.jpeg";
  const jpeg = await sharp({ create: { width: 2, height: 2, channels: 3, background: "pink" } })
    .jpeg()
    .toBuffer();
  writeFileSync(join(root, filename), jpeg);
  const jpegImage = await gallery.createImage({ filePath: `global/${filename}` });
  assert(jpegImage);
  await animateCapabilityGalleryImage(db, { ...input, galleryImageId: jpegImage.id }, provider);
  const relativeUrl = "/api/global-gallery/file/Banner%20%231%20%2B%20100%25.jpeg";
  assert.equal(calls.at(-1)!.request.referenceImage?.url, relativeUrl);
  assert.equal(calls.at(-1)!.request.referenceImage?.mimeType, "image/jpeg");
  assert.equal(calls.at(-1)!.request.referenceImage?.base64, jpeg.toString("base64"));

  const seedance = await connections.create(
    createConnectionSchema.parse({
      name: "Seedance public reference fixture",
      provider: "video_generation",
      videoGenerationSource: "seedance",
      videoService: "seedance",
      baseUrl: "https://8.8.8.8",
      apiKey: "fixture-only",
    }),
  );
  const seedanceInput = { ...input, connectionId: seedance.id, galleryImageId: jpegImage.id, loop: true };
  const originalFetch = globalThis.fetch;
  const originalPublicBase = process.env.VIDEO_REFERENCE_PUBLIC_BASE_URL;
  const submissions: Array<{ input: { image_urls: string[] } }> = [];
  await connections.update(fallback.id, { fallbackForAgents: false });
  globalThis.fetch = async (url, options) => {
    assert.equal(String(url), "https://8.8.8.8/v1/videos/generations");
    submissions.push(JSON.parse(String(options?.body)));
    return new Response(JSON.stringify({ error: "fixture stops before generation" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    delete process.env.VIDEO_REFERENCE_PUBLIC_BASE_URL;
    await assert.rejects(animateCapabilityGalleryImage(db, seedanceInput), /require.*publicly reachable HTTPS/);
    assert.equal(submissions.length, 0, "missing public configuration does not submit or upload an image");
    process.env.VIDEO_REFERENCE_PUBLIC_BASE_URL = "https://public.fixture.example";
    await assert.rejects(animateCapabilityGalleryImage(db, seedanceInput), /400.*fixture stops before generation/);
    assert.equal(submissions.length, 1, "the real Seedance adapter reaches the intercepted submission once");
    const publicUrl = `https://public.fixture.example${relativeUrl}`;
    assert.deepEqual(submissions[0].input.image_urls, [publicUrl, publicUrl]);
    await animateCapabilityGalleryImage(db, seedanceInput, provider);
    assert.equal(calls.at(-1)!.request.publicReferenceUpload, null, "temporary upload remains opt-in");
    await connections.updateDefaultParameters(seedance.id, {
      videoGeneration: {
        service: "seedance",
        seedance: { temporaryPublicReferenceUploadEnabled: true, temporaryPublicReferenceUploadExpiry: "1h" },
      },
    });
    await animateCapabilityGalleryImage(db, seedanceInput, provider);
    assert.deepEqual(calls.at(-1)!.request.publicReferenceUpload, { enabled: true, expiry: "1h" });
    assert.equal(
      calls.at(-1)!.request.referenceImage?.url,
      undefined,
      "explicit upload retains its byte-based reference even when a protected public origin is configured",
    );
    assert.equal(calls.at(-1)!.request.lastFrameImage?.url, undefined);
    assert.equal(submissions.length, 1, "the fixture makes no live provider or temporary-upload requests");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalPublicBase === undefined) delete process.env.VIDEO_REFERENCE_PUBLIC_BASE_URL;
    else process.env.VIDEO_REFERENCE_PUBLIC_BASE_URL = originalPublicBase;
    await connections.update(fallback.id, { fallbackForAgents: true });
  }

  // What a package is told a connection makes, before it writes the prompt for it.
  {
    const { videos } = createCapabilityIntegrationHost(["network"], db);
    const denied = createCapabilityIntegrationHost(["storage"], db).videos;
    assert.throws(() => denied.describe!(primary.id), /network permission/);
    const connect = async (service: string, model: string, more: object = {}) => {
      const saved = await connections.create(
        createConnectionSchema.parse({
          name: `Described ${service} ${model}`,
          provider: "video_generation",
          videoGenerationSource: service,
          videoService: service,
          apiKey: "described-secret",
          model,
          ...more,
        }),
      );
      return saved.id as string;
    };
    const listed = (id: string, frames: string[], inputs: string[]) => ({
      id,
      supported_durations: [4, 6, 8],
      supported_frame_images: frames,
      input_modalities: inputs.map((type) => ({ type })),
    });
    const atlasSchema = (duration: object | null, image: object) => ({
      components: { schemas: { Input: { properties: { prompt: {}, ...(duration ? { duration } : {}), ...image } } } },
    });
    const published: Record<string, unknown> = {
      "https://openrouter.ai/api/v1/videos/models": {
        data: [
          // Longer clips than the Engine's own list of models has for it.
          {
            ...listed("minimax/hailuo-3-max", ["first_frame"], ["text", "image"]),
            supported_durations: [5, 10, 15, 20],
          },
          listed("fixture/frames", ["first_frame"], ["text", "image"]),
          listed("fixture/both-frames", ["first_frame", "last_frame"], ["text", "image"]),
          {
            ...listed("google/gemini-omni-1.2-flash", ["first_frame", "last_frame"], ["text", "image"]),
            supported_durations: [3, 10, 15],
          },
          listed("fixture/reference", [], ["text", "image"]),
          listed("fixture/words", [], ["text"]),
        ],
      },
      "https://static.atlascloud.ai/model/schema/fixture-frames.json": atlasSchema(
        { type: "string", enum: ["5", "10"] },
        { image: { type: "string" } },
      ),
      "https://static.atlascloud.ai/model/schema/fixture-reference.json": atlasSchema(
        { type: "integer", minimum: 3, maximum: 12 },
        { reference_images: { type: "array" } },
      ),
      "https://static.atlascloud.ai/model/schema/fixture-words.json": atlasSchema(null, {}),
      "https://static.atlascloud.ai/model/schema/fixture-both-frames.json": atlasSchema(null, {
        image: { type: "string" },
        end_image: { type: "string" },
      }),
      "https://static.atlascloud.ai/model/schema/kwaivgi-kling-v4.0-reference-to-video.json": atlasSchema(
        { type: "integer", minimum: 3, maximum: 30 },
        { image: { type: "string" }, last_image: { type: "string" }, reference_images: { type: "array" } },
      ),
      "https://nano-gpt.com/api/v1/video-models?detailed=true": {
        data: ["kling-4.0", "pruna-ai/p-video-2-pro/text-to-video"].map((id) => ({
          id,
          supported_parameters: { parameters: { lastImageUrl: { aliases: ["lastImageDataUrl"] } } },
        })),
      },
    };
    const sent: Array<Record<string, unknown>> = [];
    const describedFetch = globalThis.fetch;
    const lookup = dns.lookup;
    dns.lookup = (async () => [{ address: "8.8.8.8", family: 4 }]) as typeof dns.lookup;
    await connections.update(fallback.id, { fallbackForAgents: false });
    globalThis.fetch = async (url, options) => {
      const answer = published[String(url)];
      if (answer) return new Response(JSON.stringify(answer), { headers: { "Content-Type": "application/json" } });
      assert.equal(String(url), "https://openrouter.ai/api/v1/videos");
      sent.push(JSON.parse(String(options?.body)));
      return new Response(JSON.stringify({ error: "fixture stops before generation" }), { status: 400 });
    };
    try {
      const usual = {
        promptMaxLength: 20_000,
        startsFromPicture: true,
        endsOnPicture: false,
        characterPictures: 0,
        instructions: "",
      };
      const newer = await connect("openrouter", "minimax/hailuo-3-max");
      const newest = { ...usual, minSeconds: 5, maxSeconds: 20, maxSecondsWithPictures: 20 };
      assert.deepEqual(await videos.describe!(newer), newest, "the first answer has OpenRouter's current lengths");
      const frames = await connect("openrouter", "fixture/frames");
      assert.deepEqual(await videos.describe!(frames), {
        ...usual,
        minSeconds: 4,
        maxSeconds: 8,
        maxSecondsWithPictures: 8,
      });
      await assert.rejects(animateCapabilityGalleryImage(db, { ...input, connectionId: frames, durationSeconds: 40 }));
      assert.equal(sent.at(-1)!.duration, 8, "the length a package is told is the one its request gets");
      const comfy = (...slots: string[]) => ({ comfyuiWorkflow: JSON.stringify({ 1: { inputs: slots } }) });
      const everySlot = ["%reference_image%", "%last_frame_image%", "%character_image_01%", "%character_image_03%"];
      const publicLinks = await connect("seedance", "seedance-2-0");
      await connections.updateDefaultParameters(publicLinks, {
        videoGeneration: { service: "seedance", seedance: { temporaryPublicReferenceUploadEnabled: true } },
      });
      const expected: Array<[id: string, info: { maxSeconds: number } & Record<string, unknown>]> = [
        [
          await connect("xai", "grok-imagine-video-1.5", { videoPromptInstructions: "  One slow shot.\n" }),
          {
            minSeconds: 1,
            maxSeconds: 15,
            promptMaxLength: 3800,
            instructions: "One slow shot.",
            endsOnPicture: true,
            characterPictures: 10,
          },
        ],
        [
          await connect("gemini_omni", "gemini-omni-1.2-flash"),
          { minSeconds: 3, maxSeconds: 15, endsOnPicture: true, characterPictures: 5, maxSecondsWithPictures: 10 },
        ],
        [await connect("google_veo", "veo-fixture"), { minSeconds: 8, maxSeconds: 8, endsOnPicture: true }],
        [await connect("seedance", "seedance-2-0"), { minSeconds: 4, maxSeconds: 15 }],
        [await connect("kling", "kling-4.5-preview"), { minSeconds: 3, maxSeconds: 45, endsOnPicture: true }],
        [await connect("kling", "kling-3.0-turbo"), { minSeconds: 3, maxSeconds: 15, promptMaxLength: 2500 }],
        [
          await connect("kling", "kling-4.0"),
          { minSeconds: 3, maxSeconds: 30, endsOnPicture: true, characterPictures: 9 },
        ],
        [await connect("kling", "kling-4.0-flash"), { minSeconds: 3, maxSeconds: 20, characterPictures: 9 }],
        [await connect("xai", "grok-imagine-video"), { minSeconds: 1, maxSeconds: 15, promptMaxLength: 3800 }],
        [publicLinks, { minSeconds: 4, maxSeconds: 15, endsOnPicture: true }],
        [
          await connect("seedance", "seedance-2-mini", { baseUrl: "https://toapis.com/v1" }),
          { minSeconds: 4, maxSeconds: 15 },
        ],
        [await connect("nanogpt", "fixture"), { minSeconds: 1, maxSeconds: 60 }],
        [
          await connect("nanogpt", "kling-4.0"),
          { minSeconds: 1, maxSeconds: 60, endsOnPicture: true, characterPictures: 9 },
        ],
        [
          await connect("nanogpt", "pruna-ai/p-video-2-pro/text-to-video"),
          { minSeconds: 1, maxSeconds: 60, endsOnPicture: true, characterPictures: 8 },
        ],
        [await connect("openrouter", "fixture/both-frames"), { minSeconds: 4, maxSeconds: 8, endsOnPicture: true }],
        [
          await connect("openrouter", "google/gemini-omni-1.2-flash"),
          { minSeconds: 3, maxSeconds: 15, endsOnPicture: true, maxSecondsWithPictures: 10 },
        ],
        [await connect("atlas", "fixture/both-frames"), { minSeconds: 1, maxSeconds: 60, endsOnPicture: true }],
        [
          await connect("atlas", "kwaivgi/kling-v4.0/reference-to-video"),
          { minSeconds: 3, maxSeconds: 30, endsOnPicture: true, characterPictures: 9 },
        ],
        [
          await connect("comfyui", "", comfy(...everySlot, "%character_image_name_04%")),
          { minSeconds: 1, maxSeconds: 60, endsOnPicture: true, characterPictures: 4 },
        ],
        [
          await connect("swarmui", "", comfy(...everySlot)),
          { minSeconds: 1, maxSeconds: 60, endsOnPicture: true, characterPictures: 3 },
        ],
        [await connect("openrouter", "fixture/reference"), { minSeconds: 4, maxSeconds: 8, startsFromPicture: false }],
        [await connect("openrouter", "fixture/words"), { minSeconds: 4, maxSeconds: 8, startsFromPicture: false }],
        [await connect("atlas", "fixture/frames"), { minSeconds: 5, maxSeconds: 10 }],
        [await connect("atlas", "fixture/reference"), { minSeconds: 3, maxSeconds: 12, startsFromPicture: false }],
        [await connect("atlas", "fixture/words"), { minSeconds: 1, maxSeconds: 60, startsFromPicture: false }],
        [
          await connect("comfyui", "", { comfyuiWorkflow: '{"1":{"inputs":{"image":"%reference_image_name%"}}}' }),
          { minSeconds: 1, maxSeconds: 60 },
        ],
        [
          await connect("comfyui", "", { comfyuiWorkflow: '{"1":{"inputs":{"text":"%prompt%"}}}' }),
          { minSeconds: 1, maxSeconds: 60, startsFromPicture: false },
        ],
      ];
      for (const [id, info] of expected) {
        const { name } = (await connections.getById(id))!;
        assert.deepEqual(
          await videos.describe!(id),
          { ...usual, maxSecondsWithPictures: info.maxSeconds, ...info },
          name,
        );
      }
      for (const connectionId of ["missing", wrong.id, quarantined.id, " "]) {
        const refusal = await animateCapabilityGalleryImage(db, { ...input, connectionId }, provider).catch(
          (error: Error) => error,
        );
        assert(refusal instanceof Error);
        if (connectionId.trim()) await assert.rejects(videos.describe!(connectionId), { message: refusal.message });
        else await assert.rejects(videos.describe!(connectionId));
      }
    } finally {
      globalThis.fetch = describedFetch;
      dns.lookup = lookup;
      await connections.update(fallback.id, { fallbackForAgents: true });
    }
  }

  let finish!: () => void, started!: () => void;
  const generating = new Promise<void>((resolve) => {
    started = resolve;
  });
  const blocked = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const pending = animateCapabilityGalleryImage(db, input, async () => {
    started();
    await blocked;
    return video;
  });
  await generating;
  const unlocked = await Promise.race([
    withGlobalGalleryImageLifecycleLocks([image.id], () => true),
    new Promise<false>((resolve) => {
      const timer = setTimeout(() => resolve(false), 1000);
      timer.unref();
    }),
  ]);
  finish();
  await pending;
  assert.equal(unlocked, true, "slow video generation does not hold the image's deletion lock");
} finally {
  await db._fileStore.close();
  rmSync(directory, { recursive: true, force: true });
  rmSync(outside, { recursive: true, force: true });
}
console.info(
  "Gallery animation uses saved credentials/defaults/fallback, validated artwork, loop frames, a package's own pictures and queued media without exposing secrets or creating chat records, and a package can ask what a connection makes.",
);
