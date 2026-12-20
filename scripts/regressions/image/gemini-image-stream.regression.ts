import assert from "node:assert/strict";
import { randomFillSync } from "node:crypto";
import { once } from "node:events";
import fs, { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { mock } from "node:test";
import { gzipSync } from "node:zlib";

const directory = await mkdtemp(join(tmpdir(), "marinara-gemini-stream-"));
process.env.DATA_DIR = directory;
process.env.FILE_STORAGE_DIR = join(directory, "storage");
process.env.LOG_LEVEL = "silent";
process.env.IMAGE_LOCAL_URLS_ENABLED = "true";
delete process.env.IMAGE_GEN_MAX_RESPONSE_BYTES;

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { chatImages } = await import("../../../packages/server/src/db/schema/index.js");
const { galleryRoutes } = await import("../../../packages/server/src/routes/gallery.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createGalleryStorage } = await import("../../../packages/server/src/services/storage/gallery.storage.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { generateAndSaveGalleryImage, generateImage, ImageFileOutputRequiredError } =
  await import("../../../packages/server/src/services/image/image-generation.js");
const { createPendingGalleryImages, generatedGalleryPictureDataUrl } =
  await import("../../../packages/server/src/services/image/gallery-image-generation.js");
const { generateCheckedPicture } = await import("../../../packages/server/src/services/decision/picture-decisions.js");
const { applyGeneratedImageFormatUiSettingsValue } =
  await import("../../../packages/server/src/services/image/generated-image-format.js");
const { applyMediaQueueUiSettingsValue } =
  await import("../../../packages/server/src/services/image/image-generation-queue.js");
const { MAX_FILE_IMAGE_BYTES } = await import("../../../packages/server/src/services/image/generated-image-files.js");
const { withGeneratedImageFiles, sweepAbandonedGeneratedImages } =
  await import("../../../packages/server/src/platform/generated-image-staging.js");
const { streamGeminiImage } = await import("../../../packages/server/src/services/image/gemini-image-stream.js");
const { safeFetch } = await import("../../../packages/server/src/utils/security.js");
const { getSharp } = await import("../../../packages/server/src/services/image/sharp-runtime.js");

const sharp = await getSharp();
const shape = { width: 5504, height: 3072, channels: 3 };
const largePng = await sharp(randomFillSync(Buffer.alloc(shape.width * shape.height * shape.channels)), { raw: shape })
  .png({ compressionLevel: 0 })
  .toBuffer();
const largeData = largePng.toString("base64");
assert.ok(largeData.length > 30 * 1024 * 1024);
const smallPng = await sharp({ create: { ...shape, background: "#285b7e" } })
  .png()
  .toBuffer();

const inline = (data: string) =>
  JSON.stringify({
    candidates: [
      {
        content: {
          parts: [
            { inlineData: { data: "AQ==", mimeType: "image/png" }, thought: true },
            { inlineData: { data: "", mimeType: "image/png" } },
            { inline_data: { data, mime_type: "image/png" } },
          ],
        },
      },
    ],
  });
const requestedConfigs: unknown[] = [];
let replyMode = "large";
let countFallback = 0;
const slowRequestStarted = Promise.withResolvers<void>();
const provider = createServer(async (request, response) => {
  if (request.url === "/gzip") {
    response.writeHead(200, { "Content-Encoding": "gzip" });
    response.end(gzipSync("x".repeat(64 * 1024)));
    return;
  }
  const chunks: Uint8Array[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const payload = JSON.parse(Buffer.concat(chunks).toString());
  if (!request.url?.endsWith(":generateContent")) {
    countFallback++;
    response.writeHead(500).end("Fallback should not have been called");
    return;
  }
  requestedConfigs.push(payload.generationConfig);
  response.writeHead(200, { "Content-Type": "application/json" });
  if (replyMode === "slow" && payload.contents[0].parts[0].text === "hold the response open") {
    response.write('{"candidates":[{"content":{"parts":[{"inlineData":{"data":"' + "AAAA".repeat(8192));
    slowRequestStarted.resolve();
    return;
  }
  if (replyMode === "large") {
    response.write('{"candidates":[{"content":{"parts":[{"inlineData":{"data":"');
    for (let offset = 0; offset < largeData.length; offset += 64 * 1024) {
      if (response.destroyed) return;
      if (!response.write(largeData.slice(offset, offset + 64 * 1024))) {
        // A buffered client may reject the body while the fixture is still sending it.
        const drain = await new Promise<boolean>((resolve) => {
          const onDrain = () => {
            response.off("close", onClose);
            resolve(true);
          };
          const onClose = () => {
            response.off("drain", onDrain);
            resolve(false);
          };
          response.once("drain", onDrain);
          response.once("close", onClose);
        });
        if (!drain) return;
      }
    }
    response.write('","mimeType":"image/png"},"thoughtSignature":"');
    const signatureChunk = "s".repeat(64 * 1024);
    for (let index = 0; index < 32; index++) response.write(signatureChunk);
    response.end('"}]}}]}');
  } else if (replyMode === "truncated") {
    response.end(inline(smallPng.toString("base64")).slice(0, -2));
  } else if (replyMode === "invalid") {
    response.end(inline("AAAA&==="));
  } else if (replyMode === "pixels") {
    const png = Buffer.from(smallPng);
    png.writeUInt32BE(20_000, 16);
    response.end(inline(png.toString("base64")));
  } else if (replyMode === "short-png") {
    response.end(inline(smallPng.subarray(0, 32).toString("base64")));
  } else if (replyMode === "bad-signature") {
    response.end('{"thought_signature":"bad\\q",' + inline(smallPng.toString("base64")).slice(1));
  } else if (replyMode === "oversize-metadata") {
    response.end('{"other":"' + "m".repeat(1024 * 1024) + '",' + inline(smallPng.toString("base64")).slice(1));
  } else {
    response.end(inline(smallPng.toString("base64")));
  }
});
provider.listen(0, "127.0.0.1");
await once(provider, "listening");

const app = Fastify();
try {
  const address = provider.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  const model = "gemini-3.1-flash-image";
  const endpoint = `${base}/v1beta/models/${model}:generateContent`;
  const input = { model, prompt: "A painted valley", width: 3840, height: 2160 };
  const galleryDir = join(directory, "gallery");
  const staging = join(galleryDir, ".staging", "generated");
  const db = await getDB();
  app.decorate("db", db);
  await app.register(galleryRoutes, { prefix: "/gallery" });
  const connection = await createConnectionsStorage(db).create({
    name: "Native Gemini 4K fixture",
    provider: "image_generation",
    imageService: "gemini_image",
    baseUrl: endpoint,
    model,
    apiKey: "fixture",
    defaultForAgents: true,
  });
  const chat = await createChatsStorage(db).create({
    name: "Gemini 4K fixture",
    mode: "roleplay",
    characterIds: [],
    connectionId: null,
    promptPresetId: null,
    personaId: null,
  });
  assert.ok(chat);
  await createChatsStorage(db).updateMetadata(chat.id, { illustratorImageConnectionId: connection.id });
  await createAppSettingsStorage(db).set(
    "ui",
    JSON.stringify({ imageBackgroundWidth: 3840, imageBackgroundHeight: 2160 }),
  );
  const generate = () =>
    app.inject({ method: "POST", url: `/gallery/${chat.id}/generate-image`, payload: { prompt: input.prompt } });
  const checkDimensions = async (image: { id: string; filePath: string; width: number; height: number }) => {
    const { width, height } = await sharp(join(galleryDir, image.filePath)).metadata();
    const gallery = await createGalleryStorage(db).getById(image.id, chat.id);
    assert.deepEqual([width, height], [shape.width, shape.height]);
    assert.deepEqual([image.width, image.height], [width, height]);
    assert.deepEqual([gallery?.width, gallery?.height], [width, height]);
  };
  const generated = await generate();
  assert.equal(generated.statusCode, 200, generated.body);
  const first = generated.json();
  await checkDimensions(first);
  assert.deepEqual(await readFile(join(galleryDir, first.filePath)), largePng);
  assert.deepEqual(requestedConfigs.at(-1), {
    responseModalities: ["IMAGE", "TEXT"],
    imageConfig: { aspectRatio: "16:9", imageSize: "4K" },
  });
  assert.deepEqual(await readdir(staging), []);

  const decisionPreview = await generatedGalleryPictureDataUrl(first);
  assert.ok(decisionPreview?.startsWith("data:image/jpeg;base64,"));
  const preview = await sharp(Buffer.from(decisionPreview!.split(",")[1]!, "base64")).metadata();
  assert.equal(Math.max(preview.width, preview.height), 512);
  assert.deepEqual(
    await readFile(join(galleryDir, first.filePath)),
    largePng,
    "checking a picture preserves its bytes",
  );

  const beforeInline = requestedConfigs.length;
  await assert.rejects(
    generateImage("gemini_image", endpoint, "fixture", "gemini_image", input),
    ImageFileOutputRequiredError,
  );
  assert.equal(requestedConfigs.length, beforeInline, "inline flows reject native 4K before sending a request");
  await assert.rejects(
    generateAndSaveGalleryImage(chat.id, "gemini_image", endpoint, "fixture", "gemini_image", {
      ...input,
      width: 2048,
      height: 1152,
    }),
    /Outbound response exceeded 31457280 bytes/,
  );

  replyMode = "small";
  applyGeneratedImageFormatUiSettingsValue(JSON.stringify({ saveGeneratedImagesAsWebp: true }));
  const regenerated = await app.inject({
    method: "POST",
    url: `/gallery/${chat.id}/images/${first.id}/regenerate`,
    payload: { prompt: "A second valley" },
  });
  applyGeneratedImageFormatUiSettingsValue(null);
  assert.equal(regenerated.statusCode, 200, regenerated.body);
  const second = regenerated.json().image;
  assert.match(second.filePath, /^shared\/.*\.webp$/);
  await checkDimensions(second);
  assert.deepEqual(await readdir(staging), []);

  const customInput = {
    ...input,
    width: 1280,
    height: 720,
    imageDefaults: {
      version: 1,
      service: "api",
      seed: -1,
      customParameters: {
        generation_config: { image_config: { image_size: "4K" } },
      },
    } as const,
    fallback: {
      source: "openai",
      baseUrl: base,
      apiKey: "fixture",
      serviceHint: "openai",
      model: "fixture",
      provider: "image_generation",
      connectionId: "fixture",
      connectionName: "fixture",
    },
  };
  const beforeCustom = requestedConfigs.length;
  await assert.rejects(
    generateImage("gemini_image", endpoint, "fixture", "gemini_image", { ...customInput, fallback: undefined }),
    ImageFileOutputRequiredError,
  );
  assert.equal(requestedConfigs.length, beforeCustom, "explicit 4K also fails before a paid request");

  const batch = createPendingGalleryImages(chat.id);
  const generatedPaths: string[] = [];
  let calls = 0;
  const { result: selected } = await generateCheckedPicture({
    mode: "best_of_two",
    backend: {
      mediaTokens: { picture: 1 },
      calibration: { defaultThreshold: 0.5 },
      ask: async () => new Map([["c0", ++calls === 1 ? 0.1 : 0.9]]),
    } as never,
    lines: [{ statement: "The picture matches the prompt." }],
    label: "4K fixture",
    toDataUrl: generatedGalleryPictureDataUrl,
    discard: batch.discard,
    generate: async () => {
      const image = await batch.generate("gemini_image", endpoint, "fixture", "gemini_image", input);
      generatedPaths.push(image.filePath);
      return image;
    },
  });
  assert.equal(calls, 2);
  assert.equal(selected.filePath, generatedPaths[1]);
  await assert.rejects(readFile(join(galleryDir, generatedPaths[0]!)), /ENOENT/);
  batch.cleanup();
  await assert.rejects(readFile(join(galleryDir, selected.filePath)), /ENOENT/, "an unrecorded winner is cleaned up");

  for (const [mode, expected] of [
    ["truncated", /JSON/],
    ["invalid", /Invalid base64/],
    ["pixels", /pixel limit/],
    ["short-png", /PNG file is incomplete/],
    ["bad-signature", /JSON/],
    ["oversize-metadata", /metadata is too large/],
  ] as const) {
    replyMode = mode;
    await assert.rejects(
      generateAndSaveGalleryImage(chat.id, "gemini_image", endpoint, "fixture", "gemini_image", customInput),
      expected,
    );
    assert.deepEqual(await readdir(staging), []);
  }
  assert.deepEqual(await readdir(join(galleryDir, chat.id)), [first.filePath.split("/").at(-1)]);
  assert.equal(countFallback, 0);

  replyMode = "small";
  await writeFile(join(galleryDir, "blocked-owner"), "an existing file at the proposed owner directory");
  await assert.rejects(
    generateAndSaveGalleryImage("blocked-owner", "gemini_image", endpoint, "fixture", "gemini_image", customInput),
    /EEXIST|ENOTDIR/,
  );
  assert.equal(countFallback, 0, "A local file save failure must not generate another image");
  assert.deepEqual(await readdir(staging), []);

  const insert = db.insert;
  db.insert = ((table: Parameters<typeof insert>[0]) => {
    if (table === chatImages) throw new Error("Fixture rejected the gallery row");
    return insert.call(db, table);
  }) as typeof insert;
  try {
    const failed = await generate();
    assert.equal(failed.statusCode, 502);
    assert.match(failed.body, /Fixture rejected the gallery row/);
  } finally {
    db.insert = insert;
  }
  assert.deepEqual(await readdir(join(galleryDir, chat.id)), [first.filePath.split("/").at(-1)]);
  assert.deepEqual(await readdir(staging), []);

  replyMode = "slow";
  applyMediaQueueUiSettingsValue(JSON.stringify({ queueImageGenerationRequests: false }));
  const controller = new AbortController();
  const countBefore = requestedConfigs.length;
  const waiting = generateAndSaveGalleryImage(chat.id, "gemini_image", endpoint, "fixture", "gemini_image", {
    ...customInput,
    prompt: "hold the response open",
    signal: controller.signal,
  });
  const aborted = assert.rejects(waiting, /fixture cancelled/);
  await slowRequestStarted.promise;
  const secondWait = generateAndSaveGalleryImage(
    chat.id,
    "gemini_image",
    endpoint,
    "other-fixture",
    "gemini_image",
    input,
  );
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(requestedConfigs.length, countBefore + 1, "4K streams share one slot even with provider queuing off");
  controller.abort(new Error("fixture cancelled"));
  await aborted;
  await secondWait;
  assert.equal(requestedConfigs.length, countBefore + 2);
  assert.equal(countFallback, 0);
  assert.deepEqual(await readdir(staging), []);

  let chunksRead = 0;
  const gzip = await safeFetch(`${base}/gzip`, {
    bufferResponse: false,
    maxResponseBytes: 4096,
    decodeCompressedResponse: true,
    policy: { allowLoopback: true, allowedProtocols: ["http:"] },
    onResponseData: () => chunksRead++,
  });
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(chunksRead, 0, "Returning a stream must not drain the body before the caller reads it");
  await assert.rejects(gzip.text(), /Outbound response exceeded 4096 bytes/);

  // The same parser must work if every byte, including a JSON escape, is split across reads.
  const encoded = Buffer.from(
    '{"text":"skipped \\u0041 \\" text",' +
      inline(smallPng.subarray(0, 32).toString("base64")).replace("iVB", "\\u0069VB").slice(1),
  );
  await withGeneratedImageFiles(async (files) => {
    let index = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(stream) {
        if (index === encoded.length) stream.close();
        else stream.enqueue(encoded.subarray(index, ++index));
      },
    });
    const file = await streamGeminiImage(body, files.stagePath, AbortSignal.timeout(5000));
    assert.deepEqual(await readFile(file), smallPng.subarray(0, 32));
  });
  // Put the thought flag after the oversized data so the parser has to defer the selection.
  const oversizedPartResponse = (thought: boolean) => {
    let remaining = MAX_FILE_IMAGE_BYTES + 1;
    const block = Buffer.from("A".repeat(64 * 1024));
    return new ReadableStream<Uint8Array>({
      start(stream) {
        stream.enqueue(Buffer.from('{"candidates":[{"content":{"parts":[{"inlineData":{"data":"'));
      },
      pull(stream) {
        if (remaining > 0) {
          stream.enqueue(block);
          remaining -= (block.length / 4) * 3;
          return;
        }
        stream.enqueue(
          Buffer.from(
            `","mimeType":"image/png"},"thought":${thought}},{"inlineData":{"data":"AQ==","mimeType":"image/png"}}]}}]}`,
          ),
        );
        stream.close();
      },
    });
  };
  await withGeneratedImageFiles(async ({ stagePath }) => {
    const accepted = await streamGeminiImage(oversizedPartResponse(true), stagePath, AbortSignal.timeout(15000));
    assert.deepEqual(await readFile(accepted), Buffer.from([1]));
    await assert.rejects(
      streamGeminiImage(oversizedPartResponse(false), stagePath, AbortSignal.timeout(15000)),
      /decoded image size limit/,
    );
  });
  assert.deepEqual(await readdir(staging), []);

  const stageAndSave = (bytes: Buffer) =>
    withGeneratedImageFiles(async ({ stagePath, save }) => {
      const path = stagePath();
      await writeFile(path, bytes);
      return save(path, "format-validation", {}, AbortSignal.timeout(5000), true);
    });
  const smallRgb = { width: 12, height: 8, channels: 3, background: "#285b7e" } as const;
  const tinyPng = await sharp({ create: smallRgb }).png().toBuffer();
  const openFile = fs.open;
  const shortReads = mock.method(fs, "open", async (path: string, flags: string) => {
    const file = await openFile(path, flags);
    const read = file.read.bind(file);
    file.read = ((buffer: Buffer, offset: number, length: number, position: number) =>
      read(buffer, offset, Math.min(length, 5), position)) as typeof file.read;
    return file;
  });
  syncBuiltinESMExports();
  try {
    const saved = await stageAndSave(tinyPng);
    assert.deepEqual([saved.width, saved.height], [12, 8]);
    assert.deepEqual(await readFile(join(galleryDir, saved.filePath)), tinyPng);
    assert.ok(shortReads.mock.callCount() > 0);
  } finally {
    shortReads.mock.restore();
    syncBuiltinESMExports();
  }

  const jpeg = await sharp(tinyPng).jpeg().toBuffer();
  assert.equal((await stageAndSave(jpeg)).ext, "jpg");
  await assert.rejects(stageAndSave(jpeg.subarray(0, -2)), /Generated JPEG file is incomplete/);
  const webp = await sharp(tinyPng).webp().toBuffer();
  assert.equal(webp.toString("ascii", 12, 16), "VP8 ");
  const overrun = Buffer.from(webp);
  overrun.writeUInt32LE(overrun.length, 16);
  await assert.rejects(stageAndSave(overrun), /Generated WebP file is incomplete/);
  const raw = { width: 1536, height: 512, channels: 3 } as const;
  const largeWebp = await sharp(randomFillSync(Buffer.alloc(raw.width * raw.height * raw.channels)), { raw })
    .webp({ lossless: true })
    .toBuffer();
  assert.ok(largeWebp.length > 1024 * 1024);
  const savedWebp = await stageAndSave(largeWebp);
  assert.deepEqual([savedWebp.width, savedWebp.height], [raw.width, raw.height]);
  assert.deepEqual(await readdir(staging), []);

  // Startup cleanup only targets temp images owned by a dead process.
  const name = "12345678-1234-1234-1234-123456789abc.tmp";
  await mkdir(staging, { recursive: true });
  await writeFile(join(staging, `2147483647-${name}`), "abandoned");
  await writeFile(join(staging, "2147483647-12345678-bbbb-bbbb-bbbb-123456789abc.tmp"), "also abandoned");
  const recycled = join(staging, `${process.pid}-12345678-aaaa-aaaa-aaaa-123456789abc.tmp`);
  await writeFile(recycled, "abandoned before a container restart");
  const past = new Date(Date.now() - 24 * 60 * 60 * 1000);
  await utimes(recycled, past, past);
  await writeFile(join(staging, `${process.pid}-${name}`), "active");
  const removeFile = fs.rm;
  let denied = "";
  const firstFailure = mock.method(fs, "rm", async (path: string, options: { force?: boolean }) => {
    if (!denied && basename(path).startsWith("2147483647-")) {
      denied = basename(path);
      throw Object.assign(new Error("Fixture denied removal"), { code: "EACCES" });
    }
    await removeFile(path, options);
  });
  syncBuiltinESMExports();
  try {
    await sweepAbandonedGeneratedImages();
    assert.ok(denied);
    assert.deepEqual((await readdir(staging)).sort(), [denied, `${process.pid}-${name}`].sort());
  } finally {
    firstFailure.mock.restore();
    syncBuiltinESMExports();
  }
  await sweepAbandonedGeneratedImages();
  assert.deepEqual(await readdir(staging), [`${process.pid}-${name}`]);
} finally {
  await app.close();
  await closeDB();
  provider.closeAllConnections();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  assert.equal(directory.startsWith(join(tmpdir(), "marinara-gemini-stream-")), true);
  await rm(directory, { recursive: true, force: true });
}

console.info("Native Gemini 4K streaming regression passed.");
