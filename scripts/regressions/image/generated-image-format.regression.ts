import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { mock } from "node:test";

const directory = mkdtempSync(join(tmpdir(), "marinara-image-format-"));
process.env.DATA_DIR = directory;
process.env.FILE_STORAGE_DIR = join(directory, "storage");
process.env.LOG_LEVEL = "silent";
process.env.IMAGE_LOCAL_URLS_ENABLED = "true"; // Game background generators reach the local provider fixture.
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { appSettingsRoutes } = await import("../../../packages/server/src/routes/app-settings.routes.js");
const { backgroundsRoutes } = await import("../../../packages/server/src/routes/backgrounds.routes.js");
const { charactersRoutes } = await import("../../../packages/server/src/routes/characters.routes.js");
const { galleryRoutes } = await import("../../../packages/server/src/routes/gallery.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createCharacterGalleryStorage } =
  await import("../../../packages/server/src/services/storage/character-gallery.storage.js");
const { createPersonaGalleryStorage } =
  await import("../../../packages/server/src/services/storage/persona-gallery.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createGalleryStorage } = await import("../../../packages/server/src/services/storage/gallery.storage.js");
const { createCapabilityIntegrationHost } =
  await import("../../../packages/server/src/services/capability-packages/capability-integrations.service.js");
const { getSharp } = await import("../../../packages/server/src/services/image/sharp-runtime.js");
const { generateAndSaveGalleryImage, generateImage, saveImageToDisk, stageImageToDisk } =
  await import("../../../packages/server/src/services/image/image-generation.js");
const { applyGeneratedImageFormatUiSettingsValue, formatGeneratedImageForStorage } =
  await import("../../../packages/server/src/services/image/generated-image-format.js");
const { generateBackground, generateChatBackground, generateSceneIllustration } =
  await import("../../../packages/server/src/services/game/game-asset-generation.js");
const { buildAssetManifest } = await import("../../../packages/server/src/services/game/asset-manifest.service.js");
const { logger } = await import("../../../packages/server/src/lib/logger.js");
const { buildChatImageGenerationRecord, characterDataSchema } = await import("../../../packages/shared/dist/index.js");

const sharp = await getSharp();
const pixels = Buffer.alloc(64 * 64 * 4);
for (let i = 0; i < pixels.length; i += 4) {
  pixels[i] = (i * 17) % 256;
  pixels[i + 1] = (i * 31 + Math.floor(i / 256)) % 256;
  pixels[i + 2] = (i * 7 + Math.floor(i / 64)) % 256;
  pixels[i + 3] = [0, 1, 128, 254, 255][(i / 4) % 5]!;
}
const png = await sharp(pixels, { raw: { width: 64, height: 64, channels: 4 } })
  .png()
  .toBuffer();
let providerImage = png.toString("base64");
let generations = 0;
let lastRequestSize: unknown;
const geminiRequests: Array<{ path?: string; body: Record<string, unknown> }> = [];
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  lastRequestSize = body.size;
  generations++;
  response.setHeader("content-type", "application/json");
  if (request.url?.endsWith(":generateContent")) {
    geminiRequests.push({ path: request.url, body });
    response.end(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                { thought: true, inlineData: { data: "AAAA", mimeType: "image/png" } },
                { inlineData: { data: providerImage, mimeType: "image/png" } },
              ],
            },
          },
        ],
      }),
    );
  } else if (request.url?.endsWith("/chat/completions")) {
    geminiRequests.push({ path: request.url, body });
    response.end(
      JSON.stringify({ choices: [{ message: { content: `![image](data:image/png;base64,${providerImage})` } }] }),
    );
  } else {
    response.end(JSON.stringify({ data: [{ b64_json: providerImage }] }));
  }
});
await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
const address = provider.address();
assert.ok(address && typeof address !== "string");
const app = Fastify();
const db = await getDB();
app.decorate("db", db);
const settings = createAppSettingsStorage(db);
const generate = (preserveProviderOutput = false) =>
  generateImage("openai", `http://127.0.0.1:${address.port}/v1`, "fixture-key", "openai", {
    model: "gpt-image-1",
    prompt: "a forest",
    width: 64,
    height: 64,
    allowLocalUrls: true,
    preserveProviderOutput,
  });
try {
  await app.register(appSettingsRoutes, { prefix: "/app-settings" });
  await app.register(backgroundsRoutes, { prefix: "/backgrounds" });
  await app.register(charactersRoutes, { prefix: "/characters" });
  await app.register(galleryRoutes, { prefix: "/gallery" });
  const original = await generate();
  assert.equal(original.base64, png.toString("base64"), "the default keeps PNG bytes unchanged");
  assert.equal(original.ext, "png");
  assert.deepEqual([original.width, original.height], [64, 64]);
  assert.equal(lastRequestSize, "1024x1024", "reported dimensions do not modify the provider request");

  const geminiInput = { model: "gemini-3.1-flash-lite-image", prompt: "a teapot", width: 1280, height: 720 };
  const geminiBase = `http://127.0.0.1:${address.port}`;
  const nativeEndpoint = `${geminiBase}/v1beta/models/${geminiInput.model}:generateContent`;
  const native = await generateImage("gemini_image", nativeEndpoint, "fixture-key", "gemini_image", geminiInput);
  assert.equal(geminiRequests[0]?.path, "/v1beta/models/gemini-3.1-flash-lite-image:generateContent");
  assert.deepEqual(geminiRequests[0]?.body.generationConfig, {
    responseModalities: ["IMAGE", "TEXT"],
    imageConfig: { aspectRatio: "16:9" },
  });
  assert.deepEqual([native.width, native.height], [64, 64]);
  assert.equal(native.base64, providerImage);

  const warn = mock.method(logger, "warn");
  try {
    const compatible = await generateImage("gemini_image", `${geminiBase}/v1`, "fixture-key", "gemini_image", {
      ...geminiInput,
      debugMode: true,
    });
    assert.equal(geminiRequests[1]?.path, "/v1/chat/completions");
    assert.match(JSON.stringify(geminiRequests[1]?.body.messages), /16:9/);
    const payloadLog = warn.mock.calls.find(({ arguments: [message] }) => String(message).includes("chat-completions"));
    assert.match(String(payloadLog?.arguments[1]), /a teapot[\s\S]*Compose the image in a 16:9 aspect ratio/);
    assert.deepEqual([compatible.width, compatible.height], [64, 64]);
    assert.equal(compatible.base64, providerImage);
  } finally {
    warn.mock.restore();
  }
  const custom = await generateImage("gemini_image", nativeEndpoint, "fixture-key", "gemini_image", {
    ...geminiInput,
    model: "gemini-3-pro-image",
    width: 2048,
    height: 1152,
    imageDefaults: {
      version: 1,
      service: "api",
      seed: -1,
      customParameters: {
        generationConfig: { temperature: 0.4, imageConfig: { aspectRatio: "1:1" } },
      },
    },
  });
  assert.deepEqual(geminiRequests[2]?.body.generationConfig, {
    responseModalities: ["IMAGE", "TEXT"],
    temperature: 0.4,
    imageConfig: { aspectRatio: "1:1", imageSize: "2K" },
  });
  assert.deepEqual([custom.width, custom.height], [64, 64], "explicit provider sizing keeps the provider's canvas");

  for (const model of ["models/gemini-3.1-flash-image", " models/gemini-3.1-flash-image "]) {
    await generateImage("gemini_image", nativeEndpoint, "fixture-key", "gemini_image", {
      ...geminiInput,
      model,
      width: 512,
      height: 2048,
    });
    assert.equal(geminiRequests.at(-1)?.path, "/v1beta/models/gemini-3.1-flash-image:generateContent");
    assert.deepEqual(geminiRequests.at(-1)?.body.generationConfig, {
      responseModalities: ["IMAGE", "TEXT"],
      imageConfig: { aspectRatio: "1:4", imageSize: "2K" },
    });
  }
  // #10428: Google's own Nano Banana 3 takes the size tiers and the extended shapes too.
  await generateImage("gemini_image", nativeEndpoint, "fixture-key", "gemini_image", {
    ...geminiInput,
    model: "gemini-nano-banana-3",
    width: 2048,
    height: 256,
  });
  assert.equal(geminiRequests.at(-1)?.path, "/v1beta/models/gemini-nano-banana-3:generateContent");
  assert.deepEqual(geminiRequests.at(-1)?.body.generationConfig, {
    responseModalities: ["IMAGE", "TEXT"],
    imageConfig: { aspectRatio: "8:1", imageSize: "2K" },
  });

  const imageConnection = await createConnectionsStorage(db).create({
    name: "Image dimensions fixture",
    provider: "image_generation",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "image-dimensions-fixture",
    imageService: "openai",
    apiKey: "fixture-key",
    defaultForAgents: true,
  });
  const avatar = await app.inject({
    method: "POST",
    url: "/characters/avatar-generation",
    payload: { connectionId: imageConnection.id, appearance: "A person", width: 1536, height: 864 },
  });
  assert.equal(avatar.statusCode, 200, avatar.body);
  assert.equal(lastRequestSize, "1536x864");
  assert.deepEqual([avatar.json().width, avatar.json().height], [64, 64]);

  const chat = await createChatsStorage(db).create({
    name: "Image dimensions fixture",
    mode: "roleplay",
    characterIds: [],
    connectionId: null,
    promptPresetId: null,
    personaId: null,
  });
  assert.ok(chat);
  const artwork = await app.inject({
    method: "POST",
    url: `/gallery/${chat.id}/generate-image`,
    payload: { prompt: "A landscape" },
  });
  assert.equal(artwork.statusCode, 200, artwork.body);
  assert.equal(lastRequestSize, "1280x720");
  const savedArtwork = await createGalleryStorage(db).getById(artwork.json().id, chat.id);
  assert.deepEqual([savedArtwork?.width, savedArtwork?.height], [64, 64]);
  assert.deepEqual(readFileSync(join(directory, "gallery", artwork.json().filePath)), png);

  const regenerated = await app.inject({
    method: "POST",
    url: `/gallery/${chat.id}/images/${artwork.json().id}/regenerate`,
    payload: { prompt: "A landscape at dusk" },
  });
  assert.equal(regenerated.statusCode, 200, regenerated.body);
  assert.equal(lastRequestSize, "1280x720", "regeneration uses the original request canvas");
  const regeneratedImage = regenerated.json().image;
  assert.deepEqual([regeneratedImage.width, regeneratedImage.height], [64, 64]);

  const packageHost = createCapabilityIntegrationHost(["storage"], db);
  const packageImage = await packageHost.images.addToChatGallery!({
    chatId: chat.id,
    filePath: artwork.json().filePath,
    prompt: "A landscape",
    provider: "image_generation",
    model: "image-dimensions-fixture",
    width: 1280,
    height: 720,
  });
  const savedPackageImage = await createGalleryStorage(db).getById(packageImage.id, chat.id);
  assert.deepEqual([savedPackageImage?.width, savedPackageImage?.height], [64, 64]);

  const geminiConnection = await createConnectionsStorage(db).create({
    name: "Gemini native dimensions fixture",
    provider: "image_generation",
    baseUrl: nativeEndpoint,
    model: geminiInput.model,
    imageService: "gemini_image",
    apiKey: "fixture-key",
  });
  await createChatsStorage(db).updateMetadata(chat.id, { illustratorImageConnectionId: geminiConnection.id });
  // Match the dimensions returned by Gemini in the live LinkAPI check.
  const widePng = await sharp({ create: { width: 1376, height: 768, channels: 3, background: "#62a4cc" } })
    .png()
    .toBuffer();
  providerImage = widePng.toString("base64");
  const geminiArtwork = await app.inject({
    method: "POST",
    url: `/gallery/${chat.id}/generate-image`,
    payload: { prompt: "A teapot" },
  });
  assert.equal(geminiArtwork.statusCode, 200, geminiArtwork.body);
  assert.deepEqual(geminiRequests.at(-1)?.body.generationConfig, {
    responseModalities: ["IMAGE", "TEXT"],
    imageConfig: { aspectRatio: "16:9" },
  });
  const geminiImage = geminiArtwork.json();
  const savedGemini = await createGalleryStorage(db).getById(geminiImage.id, chat.id);
  assert.ok(typeof savedGemini?.generation === "string");
  assert.deepEqual(JSON.parse(savedGemini.generation).requestSize, { width: 1280, height: 720 });
  const geminiFile = readFileSync(join(directory, "gallery", geminiImage.filePath));
  const { width: nativeWidth, height: nativeHeight } = await sharp(geminiFile).metadata();
  assert.deepEqual([geminiImage.width, geminiImage.height], [nativeWidth, nativeHeight]);
  assert.deepEqual([savedGemini.width, savedGemini.height], [1376, 768]);
  assert.deepEqual(geminiFile, widePng);
  providerImage = png.toString("base64");

  const native4KConnection = await createConnectionsStorage(db).create({
    name: "Gemini native 4K avatar fixture",
    provider: "image_generation",
    baseUrl: nativeEndpoint,
    model: "gemini-3.1-flash-image",
    imageService: "gemini_image",
    apiKey: "fixture-key",
  });
  const beforeAvatar4K = generations;
  const oversizedAvatar = await app.inject({
    method: "POST",
    url: "/characters/avatar-generation",
    payload: { connectionId: native4KConnection.id, appearance: "A person", width: 3840, height: 2160 },
  });
  assert.equal(oversizedAvatar.statusCode, 400, oversizedAvatar.body);
  assert.equal(oversizedAvatar.json().code, "IMAGE_FILE_OUTPUT_REQUIRED");
  assert.equal(generations, beforeAvatar4K, "the inline avatar route must refuse 4K before making a request");

  const characters = createCharactersStorage(db);
  const character = await characters.create(characterDataSchema.parse({ name: "4K character" }));
  const persona = await characters.createPersona({ persona: { name: "4K persona", description: "" } });
  assert.ok(character && persona);
  const entityImage = {
    filePath: geminiImage.filePath,
    prompt: "A saved 4K image",
    generation: buildChatImageGenerationRecord({
      prompt: "A saved 4K image",
      connectionId: native4KConnection.id,
      requestSize: { width: 3840, height: 2160 },
    }),
  };
  const characterImage = await createCharacterGalleryStorage(db).create({ characterId: character.id, ...entityImage });
  const personaImage = await createPersonaGalleryStorage(db).create({ personaId: persona.id, ...entityImage });
  assert.ok(characterImage && personaImage);
  for (const url of [
    `/characters/${character.id}/gallery/${characterImage.id}/regenerate`,
    `/characters/personas/${persona.id}/gallery/${personaImage.id}/regenerate`,
  ]) {
    const response = await app.inject({ method: "POST", url, payload: { prompt: "Regenerate 4K" } });
    assert.equal(response.statusCode, 400, response.body);
    assert.equal(response.json().code, "IMAGE_FILE_OUTPUT_REQUIRED");
    assert.match(response.json().error, /original chat gallery.*new 2K image/);
  }
  assert.equal(generations, beforeAvatar4K, "entity gallery rejection must happen before submission");

  const updated = await app.inject({
    method: "PUT",
    url: "/app-settings/ui",
    payload: {
      value: JSON.stringify({ saveGeneratedImagesAsWebp: true, generatedImageWebpQuality: 95 }),
    },
  });
  assert.equal(updated.statusCode, 200, updated.body);
  const controller = new AbortController();
  const reason = new Error("cancelled during inline formatting");
  const toBuffer = sharp.prototype.toBuffer;
  const encoder = mock.method(sharp.prototype, "toBuffer", function (this: ReturnType<typeof sharp>) {
    controller.abort(reason);
    return Reflect.apply(toBuffer, this, []);
  });
  try {
    await assert.rejects(
      generateAndSaveGalleryImage("cancelled-inline", "openai", `${geminiBase}/v1`, "fixture-key", "openai", {
        model: "gpt-image-1",
        prompt: "an image cancelled during conversion",
        allowLocalUrls: true,
        signal: controller.signal,
      }),
      reason,
    );
    assert.equal(encoder.mock.callCount(), 1);
    assert.equal(existsSync(join(directory, "gallery", "cancelled-inline")), false);
  } finally {
    encoder.mock.restore();
  }
  const converted = await generate();
  assert.equal(converted.mimeType, "image/webp");
  assert.equal(converted.ext, "webp");
  assert.deepEqual([converted.width, converted.height], [64, 64]);
  assert.equal(
    (await generate(true)).base64,
    png.toString("base64"),
    "sprite/portrait intermediates keep original pixels and format",
  );
  const buffer = Buffer.from(converted.base64, "base64");
  assert.equal(buffer.toString("ascii", 8, 12), "WEBP");
  assert.deepEqual(
    await sharp(buffer).extractChannel("alpha").raw().toBuffer(),
    await sharp(png).extractChannel("alpha").raw().toBuffer(),
    "alpha bytes, including hidden metadata bits, survive",
  );
  assert.equal((await sharp(buffer).metadata()).width, 64);

  const saved = saveImageToDisk("chat", converted.base64, converted.ext, { shared: true });
  assert.match(saved, /^shared\/.*\.webp$/);
  assert.deepEqual(readFileSync(join(directory, "gallery", saved)), buffer);
  const staged = stageImageToDisk("chat", converted.base64, converted.ext);
  assert.match(staged.filePath, /\.webp$/);
  staged.promote();
  assert.deepEqual(readFileSync(join(directory, "gallery", staged.filePath)), buffer);
  staged.compensate();
  // The extension follows the image's bytes, not the type the provider claimed.
  assert.match(
    saveImageToDisk("chat", converted.base64, "png", { shared: true }),
    /^shared\/.*\.webp$/,
    "saved WebP bytes labelled PNG get .webp",
  );
  const mislabelled = stageImageToDisk("chat", converted.base64, "png");
  assert.match(mislabelled.filePath, /\.webp$/, "staged WebP bytes labelled PNG get .webp");
  mislabelled.compensate();

  // A stored preference is reloaded at startup, rather than relying on the browser sending it per request.
  applyGeneratedImageFormatUiSettingsValue(null);
  const secondApp = Fastify();
  secondApp.decorate("db", db);
  await secondApp.register(appSettingsRoutes, { prefix: "/app-settings" });
  assert.equal((await generate()).ext, "webp");
  await secondApp.close();

  // Backgrounds are resized from the provider's own pixels, then encoded once as the WebP the setting asks for.
  const backgroundRequest = {
    chatId: "webp-backgrounds",
    imgSource: "openai",
    imgModel: "gpt-image-1",
    imgBaseUrl: `http://127.0.0.1:${address.port}/v1`,
    imgApiKey: "fixture-key",
    size: { width: 32, height: 32 },
  };
  const resized = await sharp(png).resize(32, 32, { fit: "cover", position: "centre" }).png().toBuffer();
  const encodedOnce = await sharp(resized).keepMetadata().webp({ quality: 95, alphaQuality: 100 }).toBuffer();
  const location = { ...backgroundRequest, locationSlug: "webp-forest", sceneDescription: "a forest" };
  const chatBackground = await generateChatBackground(location);
  const gameBackground = await generateBackground(location);
  const illustration = await generateSceneIllustration({ ...backgroundRequest, prompt: "a forest", slug: "webp" });
  for (const [label, path] of [
    ["Roleplay background", join(directory, "backgrounds", String(chatBackground))],
    ["Game background", `${join(directory, "game-assets", ...String(gameBackground).split(":"))}.webp`],
    ["scene illustration", `${join(directory, "game-assets", ...String(illustration).split(":"))}.webp`],
  ] as const) {
    assert.match(path, /\.webp$/, `${label} is saved as WebP`);
    assert.deepEqual(readFileSync(path), encodedOnce, `${label} gets one lossy encode, after resizing`);
    const { width, height } = await sharp(path).metadata();
    assert.deepEqual([width, height], [32, 32], `${label} stores its resized pixels`);
  }

  // A forced remake of a chat background gets a new name per remake (generated-<place>--N) in the format the setting
  // asks for, and keeps the earlier pictures, their meta, folder and star. A later lookup finds the newest.
  // The Game tag path still regenerates in place: one file per slug, and every tag lookup finds it.
  const chatBackgroundDir = join(directory, "backgrounds");
  const gameBackgroundDir = join(directory, "game-assets", "backgrounds", "fantasy");
  const filesFor = (dir: string, slug: string) => readdirSync(dir).filter((file) => file.startsWith(`${slug}.`));
  const chatPlaceFiles = () =>
    readdirSync(chatBackgroundDir)
      .filter((file) => /^generated-webp-forest(--\d+)?\.[a-z]+$/u.test(file))
      .sort();
  const chatMetaKeys = () =>
    Object.keys(JSON.parse(readFileSync(join(chatBackgroundDir, "meta.json"), "utf-8")))
      .filter((file) => file.startsWith("generated-webp-forest"))
      .sort();
  const organizationPath = join(chatBackgroundDir, "organization.json");
  const organization = () => {
    const { assignments, favorites } = JSON.parse(readFileSync(organizationPath, "utf-8"));
    return { assignments, favorites };
  };
  const createdAt = "2026-11-01T00:00:00.000Z";
  const originalChatBackground = "generated-webp-forest.webp";
  assert.equal(chatBackground, originalChatBackground);
  const originalBytes = readFileSync(join(chatBackgroundDir, originalChatBackground));
  const starredOriginal = {
    assignments: { [`user:${originalChatBackground}`]: "folder-forest" },
    favorites: [`user:${originalChatBackground}`],
  };
  writeFileSync(
    organizationPath,
    JSON.stringify({
      folders: [{ id: "folder-forest", name: "Forest", createdAt, updatedAt: createdAt }],
      ...starredOriginal,
    }),
  );
  const remakes: string[] = [];
  for (const [saveGeneratedImagesAsWebp, ext, take] of [
    [false, "png", 2],
    [true, "webp", 3],
  ] as const) {
    await settings.set("ui", JSON.stringify({ saveGeneratedImagesAsWebp, generatedImageWebpQuality: 95 }));
    const filename = `generated-webp-forest--${take}.${ext}`;
    assert.equal(
      await generateChatBackground({ ...location, force: true }),
      filename,
      `remake ${take} gets a new name`,
    );
    remakes.push(filename);
    assert.equal(await generateChatBackground(location), filename, `a later Background agent lookup finds the newest`);
    assert.deepEqual(chatPlaceFiles(), [originalChatBackground, ...remakes].sort(), "earlier pictures are kept");
    assert.deepEqual(chatMetaKeys(), [originalChatBackground, ...remakes].sort(), "earlier pictures keep their meta");
    assert.deepEqual(organization(), starredOriginal, "the folder and star stay with the old picture");
    const newFile = await app.inject({ url: `/backgrounds/file/${filename}` });
    assert.equal(newFile.statusCode, 200);
    assert.equal(newFile.headers["content-type"], `image/${ext}`, `the remake follows the WebP setting`);
    assert.deepEqual(newFile.rawPayload, readFileSync(join(chatBackgroundDir, filename)));
    const oldReference = await app.inject({ url: `/backgrounds/file/${originalChatBackground}` });
    assert.equal(oldReference.statusCode, 200, "a chat that still names the old file shows the old picture");
    assert.equal(oldReference.headers["content-type"], "image/webp");
    assert.deepEqual(oldReference.rawPayload, originalBytes);
    assert.equal(await generateBackground({ ...location, force: true }), gameBackground);
    assert.deepEqual(filesFor(gameBackgroundDir, "webp-forest"), [`webp-forest.${ext}`]);
    const { assets } = buildAssetManifest();
    assert.equal(assets[String(gameBackground)]?.ext, `.${ext}`, `the Game tag resolves to the .${ext}`);
    assert.equal(assets["backgrounds:user:generated-webp-forest"]?.ext, ".webp", "the old user tag keeps its file");
    assert.equal(
      assets[`backgrounds:user:generated-webp-forest--${take}`]?.ext,
      `.${ext}`,
      "the remake has its own tag",
    );
  }
  // A failed or aborted remake leaves everything unchanged and creates nothing.
  assert.equal(await generateChatBackground({ ...location, force: true, signal: AbortSignal.abort() }), null);
  assert.equal(await generateBackground({ ...location, force: true, signal: AbortSignal.abort() }), null);
  assert.deepEqual(chatPlaceFiles(), [originalChatBackground, ...remakes].sort());
  assert.deepEqual(chatMetaKeys(), [originalChatBackground, ...remakes].sort());
  assert.deepEqual(organization(), starredOriginal);
  assert.equal(await generateChatBackground(location), remakes.at(-1), "the newest picture is still found");
  assert.deepEqual(filesFor(gameBackgroundDir, "webp-forest"), ["webp-forest.webp"]);
  assert.equal((await app.inject({ url: "/backgrounds/file/missing.png" })).statusCode, 404);

  // A leftover of the old picture in another format is not removed by a remake, and nothing loses its star.
  writeFileSync(join(chatBackgroundDir, "generated-webp-forest.png"), png);
  assert.equal(await generateChatBackground({ ...location, force: true }), "generated-webp-forest--4.webp");
  remakes.push("generated-webp-forest--4.webp");
  assert.deepEqual(chatPlaceFiles(), [originalChatBackground, "generated-webp-forest.png", ...remakes].sort());
  assert.deepEqual(organization(), starredOriginal);

  const withMetadata = {
    ...original,
    effectivePrompt: "fixture prompt",
    effectiveConnection: {
      connectionId: "fixture",
      connectionName: "Fixture",
      provider: "openai",
      model: "gpt-image-1",
    },
  };
  const metadataConverted = await formatGeneratedImageForStorage(withMetadata);
  assert.equal(metadataConverted.effectivePrompt, withMetadata.effectivePrompt);
  assert.deepEqual(metadataConverted.effectiveConnection, withMetadata.effectiveConnection);
  assert.equal(await formatGeneratedImageForStorage(metadataConverted), metadataConverted, "WebP is not re-encoded");

  const jpeg = await sharp(png).jpeg({ quality: 45 }).toBuffer();
  const tinyPng = await sharp(png).resize(1, 1).png().toBuffer();
  for (const [input, mimeType, ext] of [
    [jpeg, "image/jpeg", "jpg"],
    [tinyPng, "image/png", "png"],
  ] as const) {
    const encoded = await sharp(input).keepMetadata().webp({ quality: 95, alphaQuality: 100 }).toBuffer();
    assert.ok(encoded.length > input.length, `${ext} fixture must produce a larger WebP`);
    const source = { ...withMetadata, base64: input.toString("base64"), mimeType, ext };
    const selected = await formatGeneratedImageForStorage(source);
    assert.equal(selected.mimeType, "image/webp", "the explicit format selection also applies when WebP is larger");
    assert.equal(selected.ext, "webp");
    assert.deepEqual(Buffer.from(selected.base64, "base64"), encoded);
    assert.equal(selected.effectivePrompt, source.effectivePrompt);
    assert.deepEqual(selected.effectiveConnection, source.effectiveConnection);
    const filePath = saveImageToDisk("chat", selected.base64, selected.ext, { shared: true });
    assert.ok(filePath.endsWith(".webp"));
    assert.deepEqual(readFileSync(join(directory, "gallery", filePath)), encoded);
  }

  // Invalid quality never breaks generation. Boundary values are clamped and smaller quality reduces this fixture.
  await settings.set("ui", JSON.stringify({ saveGeneratedImagesAsWebp: true, generatedImageWebpQuality: -100 }));
  const smallest = await generate();
  await settings.set("ui", JSON.stringify({ saveGeneratedImagesAsWebp: true, generatedImageWebpQuality: 1000 }));
  const largest = await generate();
  assert.ok(Buffer.from(smallest.base64, "base64").length < Buffer.from(largest.base64, "base64").length);
  await settings.set("ui", JSON.stringify({ saveGeneratedImagesAsWebp: true, generatedImageWebpQuality: "invalid" }));
  assert.equal((await generate()).base64, converted.base64, "invalid quality uses 95");

  providerImage = "iVBORw0KGgo="; // A provider's undecodable image is retained rather than retried or discarded.
  const before = generations;
  const undecodable = await generate();
  assert.equal(undecodable.base64, providerImage);
  assert.equal(undecodable.ext, "png");
  assert.deepEqual([undecodable.width, undecodable.height], [undefined, undefined]);
  assert.equal(generations, before + 1);
  providerImage = png.toString("base64");
  for (const raw of ["{not json", "[]", JSON.stringify({ saveGeneratedImagesAsWebp: "true" })]) {
    await settings.set("ui", raw);
    assert.equal((await generate()).base64, png.toString("base64"));
  }
  await settings.remove("ui");
  assert.equal((await generate()).base64, png.toString("base64"), "removing settings restores PNG default");
} finally {
  applyGeneratedImageFormatUiSettingsValue(null);
  await app.close();
  await closeDB();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  rmSync(directory, { recursive: true, force: true });
}
console.info("Generated image format regression passed");
