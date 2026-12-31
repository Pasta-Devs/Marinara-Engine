// Pictures drawn with a reply, through the real generate and retry routes on a fresh database in a temporary folder,
// with a stand-in text model and image service:
// - each image agent's picture uses that agent's own settings: a custom image agent's goes to its image connection,
//   not the Illustrator's;
// - the characters in the picture come from the user's latest message too, but the user's Persona is never added
//   just for being named; a writer's `characters` list, when it sends one, decides whose appearance is added (#10018);
// - a sentence of the connection's instructions that the prompt writer copied stays out of the picture's prompt (#7357);
// - Roleplay pictures use the Illustration size, and Game pictures the Game scene size;
// - the reply's activated lorebook entries send their pictures as references, an Outlet entry's only when a preset used
//   its Outlet (#9698);
// - a card that sends its character sheet does so without Send Avatar References, and NovelAI V5 gets it as a likeness
//   next to the connection's style plate (#11975);
// - the prompt writer is told whose picture and which style picture the image model gets, and only then (#11992);
// - an image connection can name another one for its pictures with references (#12129).
import assert from "node:assert/strict";
import { promises as dns } from "node:dns";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { mock } from "node:test";
import { giveCharacterSheet } from "../fixtures/character-sheet.js";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("illustrator-reply-images");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.IMAGE_LOCAL_URLS_ENABLED = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { characterDataSchema, replaceBuiltInAgentDefinitions } = await import("../../../packages/shared/dist/index.js");

replaceBuiltInAgentDefinitions([
  {
    id: "illustrator",
    name: "Illustrator",
    description: "Reply image fixture",
    phase: "post_processing",
    enabledByDefault: false,
    category: "misc",
    defaultTools: [],
    defaultSettings: { contextSize: 2 },
    defaultPromptTemplate: "ILLUSTRATOR_FIXTURE Return JSON.",
  },
]);

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
// Every request to the image service: which image connection it reached, the prompt and the size.
let failIllustrator = false;
// The image agents' `characters` list; undefined leaves the key out.
let writerCharacters: string[] | undefined;
// Guidance the writers copy into their prompt and style; "" copies none.
let copiedGuidance = "";
let storyReply = "The rain keeps falling.";
const fallbackRequests: Array<{ prompt: string; negative_prompt: string }> = [];
const images: Array<{ url: string; prompt: string; size: string }> = [];
const nativeCanvases: unknown[] = [];
let nativeImageWire = "";
// What each Illustrator prompt writer was asked, as one string.
const writerPrompts: string[] = [];
// Edit requests (they carry references): the prompt and the pictures, as raw base64.
const edits: Array<{ prompt: string; pictures: string[] }> = [];
const provider = await startFakeProvider((request, response, raw) => {
  const body = JSON.parse(raw || "{}");
  if (request.url?.endsWith(":generateContent")) {
    nativeCanvases.push(body.generationConfig?.imageConfig);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(nativeImageWire);
    return;
  }
  if (request.url?.includes("/fallback/")) {
    fallbackRequests.push(body);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ images: [png] }));
    return;
  }
  if (failIllustrator && request.url?.startsWith("/illustrator/")) {
    response.writeHead(500, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: "primary fixture unavailable" }));
    return;
  }
  if (request.url?.endsWith("/images/edits")) {
    const pictures = (body.images ?? [body.image]).map((image: { url: string }) => image.url.split(",")[1]);
    edits.push({ prompt: String(body.prompt), pictures });
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data: [{ b64_json: png }] }));
    return;
  }
  if (request.url?.endsWith("/images/generations")) {
    images.push({ url: request.url, prompt: String(body.prompt), size: String(body.size) });
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data: [{ b64_json: png }] }));
    return;
  }
  const prompt = JSON.stringify(body.messages ?? []);
  if (prompt.includes("ILLUSTRATOR_FIXTURE")) writerPrompts.push(prompt);
  // Both image agents describe a scene that names nobody and, by default, leave out `characters`, so who is in it
  // comes from the conversation. A list they do send says who is visible (#10018).
  const content =
    prompt.includes("ILLUSTRATOR_FIXTURE") || prompt.includes("PAINTER_FIXTURE")
      ? JSON.stringify({
          shouldGenerate: true,
          prompt: copiedGuidance ? `a rainy street at dusk. ${copiedGuidance}` : "a rainy street at dusk",
          ...(copiedGuidance ? { style: `${copiedGuidance}, cel shading` } : {}),
          ...(writerCharacters ? { characters: writerCharacters } : {}),
        })
      : storyReply;
  if (body.stream) {
    writeEventStream(response, [
      { choices: [{ index: 0, delta: { content }, finish_reason: null }] },
      { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
      "[DONE]",
    ]);
    return;
  }
  response.writeHead(200, { "content-type": "application/json" });
  response.end(JSON.stringify({ choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }] }));
});
const db = await getDB();
const chats = createChatsStorage(db);
const characters = createCharactersStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  const { origin } = provider;
  const connections = createConnectionsStorage(db);
  const text = await connections.create({
    name: "Text fixture",
    provider: "custom",
    baseUrl: `${origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
  });
  const imageConnection = (name: string, path: string) =>
    connections.create({
      name,
      provider: "image_generation",
      baseUrl: `${origin}${path}`,
      model: "dall-e-3",
      imageService: "openai",
      imageGenerationSource: "openai",
      apiKey: "fixture",
    });
  const illustratorImages = await imageConnection("Illustrator images", "/illustrator/v1");
  const painterImages = await imageConnection("Painter images", "/painter/v1");
  assert.ok(text && illustratorImages && painterImages);

  const agents = createAgentsStorage(db);
  const imageAgentSettings = { contextSize: 2, enabledTools: [], includeCharacterAppearance: true };
  await agents.create({
    type: "illustrator",
    name: "Illustrator",
    phase: "post_processing",
    connectionId: text.id,
    promptTemplate: "ILLUSTRATOR_FIXTURE Return JSON.",
    settings: { ...imageAgentSettings, imageConnectionId: illustratorImages.id },
  });
  const painter = await agents.create({
    type: "scene-painter",
    name: "Scene Painter",
    phase: "post_processing",
    connectionId: text.id,
    promptTemplate: "PAINTER_FIXTURE Return JSON.",
    settings: {
      ...imageAgentSettings,
      resultType: "image_prompt",
      customCapabilities: { trigger_image_generation: true },
      imageConnectionId: painterImages.id,
    },
  });
  assert.ok(painter);

  const card = (name: string) =>
    characters.create(characterDataSchema.parse({ name, extensions: { appearance: `${name.toUpperCase()}_LOOK` } }));
  const aster = await card("Aster");
  const brin = await card("Brin");
  const persona = await characters.createPersona({
    persona: { name: "Pat", description: "The user.", appearance: "PERSONA_LOOK" },
  });
  assert.ok(aster && brin && persona);

  const byConnection = () => {
    const found = Object.fromEntries(images.map((image) => [image.url.split("/")[1], image]));
    images.length = 0;
    return found;
  };
  const run = async (url: string, payload: Record<string, unknown>) => {
    const result = await app.inject({ method: "POST", url, payload });
    assert.equal(result.statusCode, 200, result.body);
    assert.ok(!result.body.includes('"type":"error"'), result.body);
    return result.body;
  };

  // ── Roleplay: a fresh reply, then a retry of both image agents ───────────────
  const roleplay = await chats.create({
    name: "Roleplay pictures",
    mode: "roleplay",
    characterIds: [aster.id, brin.id],
    connectionId: text.id,
    promptPresetId: null,
    personaId: persona.id,
  });
  assert.ok(roleplay);
  await chats.patchMetadata(roleplay.id, {
    enableAgents: true,
    activeAgentIds: [painter.type, "illustrator"],
    automaticSummaryEnabled: false,
  });
  const checkRoleplayPictures = (label: string) => {
    const pictures = byConnection();
    assert.deepEqual(Object.keys(pictures).sort(), ["illustrator", "painter"], `${label}: one picture per image agent`);
    for (const picture of Object.values(pictures)) {
      assert.match(picture.prompt, /BRIN_LOOK/u, `${label}: the user's latest message names Brin`);
      assert.doesNotMatch(picture.prompt, /ASTER_LOOK/u, `${label}: nobody named Aster`);
      assert.doesNotMatch(picture.prompt, /PERSONA_LOOK/u, `${label}: naming the user doesn't put them in the picture`);
      assert.equal(picture.size, "1024x1792", `${label}: Roleplay uses the portrait Illustration size`);
    }
  };
  const body = await run("/api/generate/", {
    chatId: roleplay.id,
    userMessage: "Brin and Pat watch the rain together.",
    streaming: false,
  });
  checkRoleplayPictures("reply");
  const assistant = (await chats.listMessages(roleplay.id)).filter((message) => message.role === "assistant").at(-1);
  assert.ok(assistant, body);
  await run("/api/generate/retry-agents", {
    chatId: roleplay.id,
    agentTypes: [painter.type, "illustrator"],
    forMessageId: assistant.id,
    streaming: false,
  });
  checkRoleplayPictures("retry");

  // #10018: Attach Card Appearance follows the writer's `characters`, not everyone the conversation names.
  const checkCast = (label: string, agents: string[], present: RegExp[], absent: RegExp[]) => {
    const pictures = byConnection();
    assert.deepEqual(Object.keys(pictures).sort(), agents, `${label}: one picture per image agent`);
    for (const picture of Object.values(pictures)) {
      for (const look of present) assert.match(picture.prompt, look, label);
      for (const look of absent) assert.doesNotMatch(picture.prompt, look, label);
    }
  };
  writerCharacters = [];
  await run("/api/generate/", { chatId: roleplay.id, userMessage: "Brin and Pat watch the rain.", streaming: false });
  // The built-in Illustrator waits for its run interval here; the custom painter shares the same image step.
  checkCast(
    "reply, `characters: []`: nobody is visible",
    ["painter"],
    [],
    [/BRIN_LOOK/u, /ASTER_LOOK/u, /PERSONA_LOOK/u],
  );
  writerCharacters = ["Aster"];
  const nextAssistant = (await chats.listMessages(roleplay.id))
    .filter((message) => message.role === "assistant")
    .at(-1);
  assert.ok(nextAssistant && nextAssistant.id !== assistant.id);
  await run("/api/generate/retry-agents", {
    chatId: roleplay.id,
    agentTypes: [painter.type, "illustrator"],
    forMessageId: nextAssistant.id,
    streaming: false,
  });
  checkCast(
    "retry, `characters: [Aster]`: Brin is only mentioned",
    ["illustrator", "painter"],
    [/ASTER_LOOK/u],
    [/BRIN_LOOK/u, /PERSONA_LOOK/u],
  );
  writerCharacters = undefined;

  // #7357: a sentence of the connection's instructions that the writer copied never reaches the image service, except
  // with the Off style, which sends the writer's words as they are.
  copiedGuidance = "Write everything in capital letters and describe the light first.";
  for (const connection of [illustratorImages, painterImages])
    await connections.update(connection.id, { imagePromptInstructions: copiedGuidance });
  for (const styleProfileId of ["auto", "off"]) {
    await chats.patchMetadata(roleplay.id, { imageStyleProfileId: styleProfileId });
    const checkCopiedGuidance = (route: string, agents: string[]) => {
      const label = `${route}, ${styleProfileId} style`;
      const pictures = byConnection();
      assert.deepEqual(Object.keys(pictures).sort(), agents, `${label}: one picture per image agent`);
      for (const { prompt } of Object.values(pictures)) {
        assert.match(prompt, /a rainy street at dusk/u, `${label}: the subject stays`);
        assert.match(prompt, /cel shading/u, `${label}: the writer's own style stays`);
        assert.equal(
          prompt.split(copiedGuidance.slice(0, -1)).length - 1,
          styleProfileId === "off" ? 2 : 0,
          `${label}: copies of the guidance in the prompt and the style`,
        );
      }
    };
    await run("/api/generate/", { chatId: roleplay.id, userMessage: "Brin waits.", streaming: false });
    checkCopiedGuidance("reply", ["painter"]);
    const guidedReply = (await chats.listMessages(roleplay.id))
      .filter((message) => message.role === "assistant")
      .at(-1);
    assert.ok(guidedReply);
    await run("/api/generate/retry-agents", {
      chatId: roleplay.id,
      agentTypes: [painter.type, "illustrator"],
      forMessageId: guidedReply.id,
      streaming: false,
    });
    checkCopiedGuidance("retry", ["illustrator", "painter"]);
  }
  await chats.patchMetadata(roleplay.id, { imageStyleProfileId: null });
  for (const connection of [illustratorImages, painterImages])
    await connections.update(connection.id, { imagePromptInstructions: null });
  copiedGuidance = "";

  // ── Game: pictures use the Game scene size ───────────────────────────────────
  // Game chats don't run the built-in Illustrator, but a custom image agent still draws there.
  const game = await chats.create({
    name: "Game pictures",
    mode: "game",
    characterIds: [],
    connectionId: text.id,
    promptPresetId: null,
  });
  assert.ok(game);
  await chats.patchMetadata(game.id, { enableAgents: true, activeAgentIds: [painter.type], enableTools: false });
  await run("/api/generate/", { chatId: game.id, userMessage: "We step into the rain.", streaming: false });
  const gamePictures = byConnection();
  assert.deepEqual(Object.keys(gamePictures), ["painter"]);
  assert.equal(gamePictures.painter!.size, "1792x1024", "Game uses the landscape Game scene size");
  // A differently compiled fallback must save its own request for later regeneration.
  const fallback = await connections.create({
    name: "Fallback pictures",
    provider: "image_generation",
    baseUrl: `${origin}/fallback`,
    model: "sdxl",
    imageService: "automatic1111",
    imageGenerationSource: "automatic1111",
    apiKey: "fixture",
    fallbackForAgents: true,
  });
  assert.ok(fallback);
  await connections.updateDefaultParameters(fallback.id, {
    imageGeneration: {
      version: 1,
      service: "automatic1111",
      seed: -1,
      automatic1111: { promptPrefix: "FALLBACK_POSITIVE", negativePromptPrefix: "FALLBACK_NEGATIVE" },
    },
  });
  assert.equal((await connections.getFallbackForImageGeneration())?.id, fallback.id);
  const { createGalleryStorage } = await import("../../../packages/server/src/services/storage/gallery.storage.js");
  const { parseChatImageGenerationRecord } = await import("../../../packages/shared/dist/index.js");
  const gallery = createGalleryStorage(db);
  const primaryRows = await gallery.listByChatId(roleplay.id);
  assert.ok(
    primaryRows.some((row) => parseChatImageGenerationRecord(row.generation)?.connectionId === illustratorImages.id),
  );
  assert.ok(
    primaryRows.every((row) => !parseChatImageGenerationRecord(row.generation)?.prompt?.includes("FALLBACK_POSITIVE")),
    "successful primary requests keep their original prompt",
  );
  failIllustrator = true;
  // A fresh chat exercises generation directly, without the earlier reply's Illustrator cadence checkpoint.
  const fallbackChat = await chats.create({
    name: "Fallback pictures",
    mode: "roleplay",
    characterIds: [brin.id],
    connectionId: text.id,
    promptPresetId: null,
  });
  assert.ok(fallbackChat);
  await chats.patchMetadata(fallbackChat.id, {
    enableAgents: true,
    activeAgentIds: ["illustrator"],
    automaticSummaryEnabled: false,
  });
  await run("/api/generate/", {
    chatId: fallbackChat.id,
    userMessage: "Brin watches the rain again.",
    streaming: false,
  });
  assert.equal(fallbackRequests.length, 1);
  assert.match(fallbackRequests[0]!.prompt, /FALLBACK_POSITIVE/u);
  assert.match(fallbackRequests[0]!.negative_prompt, /FALLBACK_NEGATIVE/u);
  const fallbackRow = (await gallery.listByChatId(fallbackChat.id)).find(
    (row) => parseChatImageGenerationRecord(row.generation)?.connectionId === fallback.id,
  );
  assert.ok(fallbackRow, "the result records the fallback connection");
  const fallbackRecord = parseChatImageGenerationRecord(fallbackRow.generation);
  assert.equal(fallbackRecord?.prompt, fallbackRequests[0]!.prompt);
  assert.equal(fallbackRecord?.negativePrompt, fallbackRequests[0]!.negative_prompt);

  // ── Lorebook entry pictures reach the image model (#9698) ───────────────────
  const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
  const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
  const { saveLorebookImage } = await import("../../../packages/server/src/services/lorebook/lorebook-images.js");
  const cloakPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
  const lorebooks = createLorebooksStorage(db);
  const book = await lorebooks.create({ name: "Props" } as Parameters<typeof lorebooks.create>[0]);
  assert.ok(book);
  const entry = async (name: string, picture: string, extra: Record<string, unknown> = {}) =>
    lorebooks.createEntry({
      lorebookId: book.id,
      name,
      content: `${name} lore.`,
      keys: [name.toLowerCase()],
      images: [{ ...(await saveLorebookImage(Buffer.from(picture, "base64"))), caption: "" }],
      ...extra,
    } as Parameters<typeof lorebooks.createEntry>[0]);
  assert.ok(await entry("Lantern", png));
  assert.ok(await entry("Cloak", cloakPng, { position: 7, outletName: "outfit" }));
  const xai = await connections.create({
    name: "Reference pictures",
    provider: "image_generation",
    baseUrl: `${origin}/xai/v1`,
    model: "grok-imagine-image",
    imageService: "xai",
    imageGenerationSource: "xai",
    apiKey: "fixture",
  });
  assert.ok(xai);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({ name: "Outlet preset", parameters: { maxTokens: 256, maxContext: 8192 } });
  assert.ok(preset);
  await presets.createSection({
    presetId: preset.id,
    identifier: "outfit",
    name: "Outfit",
    content: "{{outlet::outfit}}",
  });
  // A preset sends an entry's pictures only with its text, which goes where the preset's World Info marker is.
  await presets.createSection({
    presetId: preset.id,
    identifier: "world",
    name: "World Info",
    isMarker: true,
    markerConfig: { type: "world_info_before" },
  });
  await presets.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "Chat History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  const entryPictures = async (promptPresetId: string | null) => {
    const chat = await chats.create({
      name: "Entry pictures",
      mode: "roleplay",
      characterIds: [brin.id],
      connectionId: text.id,
      promptPresetId,
    });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, {
      enableAgents: true,
      activeAgentIds: ["illustrator"],
      automaticSummaryEnabled: false,
      activeLorebookIds: [book.id],
      illustratorImageConnectionId: xai.id,
      // "Reference pictures go to" holds lorebook pictures back only with avatar references on.
      illustratorReferencePictureTarget: "writer",
    });
    edits.length = 0;
    await run("/api/generate/", {
      chatId: chat.id,
      userMessage: "Brin lifts the lantern and the cloak.",
      streaming: false,
    });
    assert.equal(edits.length, 1, "the picture is drawn from references");
    return edits[0]!;
  };
  const plain = await entryPictures(null);
  assert.deepEqual(plain.pictures, [png], "without a preset no Outlet is used, so only the Lantern's picture goes");
  assert.match(plain.prompt, /reference images for Lantern\./u);
  const withOutlet = await entryPictures(preset.id);
  assert.deepEqual(withOutlet.pictures, [png, cloakPng], "the preset used the Cloak's Outlet");
  assert.match(withOutlet.prompt, /reference images for Lantern[;,] Cloak\./u);

  // ── Character sheets as references, on the wire to NovelAI V5 (#11975) ───────
  // Cora's card sends its sheet, Dane has only an avatar, and neither has an appearance written down.
  const sharp = requireServer("sharp");
  const solid = async (background: string): Promise<Buffer> =>
    sharp({ create: { width: 48, height: 64, channels: 3, background } })
      .png()
      .toBuffer();
  const pictureColors = { plate: "#ff0000", sheet: "#00ff00", avatar: "#0000ff" };
  type SentPicture = { picture: string; caption: string; strength: number };
  const novelAi: SentPicture[][] = [];
  const passFetch = globalThis.fetch;
  const passLookup = dns.lookup;
  mock.method(dns, "lookup", async (host: string, ...rest: unknown[]) =>
    host === "image.novelai.net"
      ? [{ address: "8.8.8.8", family: 4 }]
      : (passLookup as (...args: unknown[]) => Promise<unknown>)(host, ...rest),
  );
  mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    if (!String(input).startsWith("https://image.novelai.net/")) return passFetch(input, init);
    const form = init?.body;
    const sent = JSON.parse(
      form instanceof FormData ? await (form.get("request") as Blob).text() : String(form),
    ).parameters;
    const pictures: SentPicture[] = [];
    for (let index = 0; form instanceof FormData && form.has(`director_ref_${index}`); index++) {
      const bytes = Buffer.from(await (form.get(`director_ref_${index}`) as Blob).arrayBuffer());
      const { dominant } = await sharp(bytes).stats();
      const channel = ["r", "g", "b"].findIndex((key) => dominant[key] > 128);
      pictures.push({
        picture: Object.keys(pictureColors)[channel] ?? "unknown",
        caption: sent.director_reference_descriptions[index].caption.base_caption,
        strength: sent.director_reference_strength_values[index],
      });
    }
    novelAi.push(pictures);
    return new Response(new Uint8Array(Buffer.from(png, "base64")), { headers: { "content-type": "image/png" } });
  });
  mkdirSync(join(store.dir, "avatars"), { recursive: true });
  writeFileSync(join(store.dir, "avatars", "sheet-fixture.png"), await solid(pictureColors.avatar));
  const pictured = async (name: string) => {
    const created = await characters.create(characterDataSchema.parse({ name }));
    assert.ok(created);
    await characters.update(created.id, {}, "/api/avatars/file/sheet-fixture.png");
    return created;
  };
  const cora = await pictured("Cora Vale");
  const dane = await pictured("Dane Holt");
  await giveCharacterSheet({
    db,
    storeDir: store.dir,
    characterId: cora.id,
    picture: await solid(pictureColors.sheet),
  });
  const novelAiImages = await connections.create({
    name: "NovelAI pictures",
    provider: "image_generation",
    baseUrl: "https://image.novelai.net",
    model: "nai-diffusion-5-full",
    imageService: "novelai",
    imageGenerationSource: "novelai",
    apiKey: "fixture",
  });
  assert.ok(novelAiImages);
  await connections.updateDefaultParameters(novelAiImages.id, {
    imageGeneration: {
      version: 1,
      service: "novelai",
      seed: -1,
      novelai: {
        styleReferenceImage: `data:image/png;base64,${(await solid(pictureColors.plate)).toString("base64")}`,
      },
    },
  });
  writerCharacters = ["Cora", "Dane"];
  const sheetChat = async (meta: Record<string, unknown>, characterIds = [cora.id, dane.id]) => {
    const chat = await chats.create({
      name: "Sheet references",
      mode: "roleplay",
      characterIds,
      connectionId: text.id,
      promptPresetId: null,
    });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, {
      enableAgents: true,
      activeAgentIds: ["illustrator"],
      automaticSummaryEnabled: false,
      illustratorImageConnectionId: novelAiImages.id,
      illustratorIncludeCharacterAppearance: false,
      ...meta,
    });
    return chat;
  };
  const plate = { picture: "plate", caption: "style", strength: 0.6 };
  const likeness = (picture: string) => ({ picture, caption: "character&style_anyoutfit", strength: 1 });
  const drawn = async (url: string, payload: Record<string, unknown>, count = 1) => {
    novelAi.length = 0;
    await run(url, { streaming: false, ...payload });
    assert.equal(novelAi.length, count, "every picture is drawn once");
    return novelAi[0]!;
  };
  // What the prompt writer was told about the image model's pictures (#11992): whose looks to leave out, and whether a
  // style picture sets the style (then the Auto profile no longer asks it to infer one).
  const told = (prompt = writerPrompts.at(-1)!) => ({
    names: /The image model gets a reference picture of: ([^.]*)\. Leave out their body, hair and face\./u.exec(
      prompt,
    )?.[1],
    stylePicture: prompt.includes("A style picture sets the art style. Leave style empty."),
    styleBlock: prompt.includes("<illustrator_image_style>"),
  });
  const nothing = { names: undefined, stylePicture: false, styleBlock: true };
  // The fallback above starts from the picture instead of taking a likeness, so the prompt has to describe everyone.
  const withFallback = await sheetChat({ illustratorUseAvatarReferences: true });
  await drawn("/api/generate/", { chatId: withFallback.id, userMessage: "Cora and Dane watch the rain." });
  assert.deepEqual(told(), nothing, "a fallback that can't show who is who keeps both lines back");
  await connections.update(fallback.id, { fallbackForAgents: false });
  assert.equal(await connections.getFallbackForImageGeneration(), null);
  const sheetsOnly = await sheetChat({ illustratorUseAvatarReferences: false });
  assert.deepEqual(
    await drawn("/api/generate/", { chatId: sheetsOnly.id, userMessage: "Cora and Dane watch the rain." }),
    [plate, likeness("sheet")],
    "Send Avatar References off: the sheet goes, Dane's avatar doesn't",
  );
  const sheetTold = { names: "Cora Vale", stylePicture: true, styleBlock: false };
  assert.deepEqual(told(), sheetTold, "the writer of a reply's picture knows of Cora's sheet and the style picture");
  const lastReply = async (chatId: string) =>
    (await chats.listMessages(chatId)).filter((message) => message.role === "assistant").at(-1)!;
  // /illustrate and the Gallery's Illustrate button both go through retry-agents.
  const illustrate = async (chatId: string) =>
    drawn("/api/generate/retry-agents", {
      chatId,
      agentTypes: ["illustrator"],
      forMessageId: (await lastReply(chatId)).id,
      illustratorRetryTargets: ["illustration"],
      illustratorRequest: "Cora and Dane at the window",
    });
  assert.deepEqual(await illustrate(sheetsOnly.id), [plate, likeness("sheet")], "/illustrate sends the sheet too");
  assert.deepEqual(told(), sheetTold, "and so does the writer of /illustrate");
  assert.deepEqual(
    await drawn("/api/generate/retry-agents", {
      chatId: sheetsOnly.id,
      agentTypes: ["illustrator"],
      forMessageId: (await lastReply(sheetsOnly.id)).id,
    }),
    [plate, likeness("sheet")],
  );
  assert.deepEqual(told(), sheetTold, "and of Retry");
  // A style the person chose in words stays.
  await chats.patchMetadata(sheetsOnly.id, { imageStyleProfileId: "anime" });
  await illustrate(sheetsOnly.id);
  assert.deepEqual(told(), { names: "Cora Vale", stylePicture: false, styleBlock: true });
  assert.match(writerPrompts.at(-1)!, /Visual style instruction for the image prompt you write: /u);
  await chats.patchMetadata(sheetsOnly.id, { imageStyleProfileId: null });
  await chats.patchMetadata(sheetsOnly.id, { illustratorReferencePictureTarget: "writer" });
  assert.deepEqual(await illustrate(sheetsOnly.id), [plate], '"Reference pictures go to: Prompt writer" keeps it back');
  assert.deepEqual(told(), nothing, "the writer that sees the pictures itself describes them");
  const withAvatars = await sheetChat({ illustratorUseAvatarReferences: true });
  const everyone = [plate, likeness("sheet"), likeness("avatar")];
  assert.deepEqual(
    await drawn("/api/generate/", { chatId: withAvatars.id, userMessage: "Cora and Dane watch the rain." }),
    everyone,
    "Send Avatar References on: the sheet in place of Cora's avatar, and Dane's avatar",
  );
  const everyoneTold = { ...sheetTold, names: "Cora Vale, Dane Holt" };
  assert.deepEqual(told(), everyoneTold);
  assert.deepEqual(await illustrate(withAvatars.id), everyone);
  assert.deepEqual(told(), everyoneTold);
  // The style picture goes along when nobody has a picture too.
  const withoutPictures = await sheetChat({ illustratorUseAvatarReferences: false }, [dane.id]);
  assert.deepEqual(
    await drawn("/api/generate/", { chatId: withoutPictures.id, userMessage: "Dane watches the rain." }),
    [plate],
  );
  assert.deepEqual(told(), { names: undefined, stylePicture: true, styleBlock: false }, "and its writer is told of it");
  // [illustrate]: the storyteller names the cast. The Illustrator also draws this first reply on its own, with nobody.
  const commandChat = await sheetChat({
    illustratorUseAvatarReferences: false,
    roleplayCommandsEnabled: true,
    roleplayCommandToggles: { illustrate: true },
  });
  storyReply = '[illustrate: subject="the rain" characters="Cora Vale, Dane Holt"] The rain keeps falling.';
  writerCharacters = [];
  await drawn("/api/generate/", { chatId: commandChat.id, userMessage: "It rains." }, 2);
  assert.deepEqual(
    [...novelAi].sort((a, b) => a.length - b.length),
    [[plate], [plate, likeness("sheet")]],
    "[illustrate] sends the sheet of the card it names",
  );
  assert.deepEqual(told(), sheetTold, "and its writer is told of it, not of Dane");
  storyReply = "The rain keeps falling.";
  writerCharacters = undefined;
  const recorded = (await gallery.listByChatId(commandChat.id))
    .map((row) => parseChatImageGenerationRecord(row.generation)?.references.characterIds ?? [])
    .flat();
  assert.deepEqual(recorded, [cora.id], "Regenerate sends the sheet again, and still no avatar");
  mock.restoreAll();

  // ── Another connection for pictures with references (#12129) ────────────────
  // The Illustrator's own connection (DALL-E 3) takes no pictures; the one it names does. Reference pictures go to:
  // Automatic then means the image model, and the writer gets that connection's instructions.
  failIllustrator = false;
  await connections.update(xai.id, { imagePromptInstructions: "SECOND_RULES" });
  await connections.update(illustratorImages.id, {
    imagePromptInstructions: "FIRST_RULES",
    imageReferenceConnectionId: xai.id,
  });
  const drawnBy = async (chatId: string, url: string, payload: Record<string, unknown>) => {
    const known = new Set((await gallery.listByChatId(chatId)).map((row) => row.id));
    images.length = 0;
    edits.length = 0;
    await run(url, { chatId, streaming: false, ...payload });
    const rows = (await gallery.listByChatId(chatId)).filter((row) => !known.has(row.id));
    assert.deepEqual([rows.length, images.length + edits.length], [1, 1], "one picture is drawn and saved");
    const writer = writerPrompts.at(-1)!;
    return {
      pictures: edits[0]?.pictures.length ?? 0,
      model: rows[0]!.model,
      connectionId: parseChatImageGenerationRecord(rows[0]!.generation)?.connectionId,
      rules: ["FIRST_RULES", "SECOND_RULES"].filter((rules) => writer.includes(rules)),
      writerSees: writer.includes("data:image/"),
      told: told(writer).names,
    };
  };
  /** The picture of a new chat's reply, then of its Retry. */
  const replyAndRetry = async () => {
    const chat = await sheetChat(
      { illustratorUseAvatarReferences: true, illustratorImageConnectionId: illustratorImages.id },
      [dane.id],
    );
    const reply = await drawnBy(chat.id, "/api/generate/", { userMessage: "Dane watches the rain." });
    const forMessageId = (await lastReply(chat.id)).id;
    return [reply, await drawnBy(chat.id, "/api/generate/retry-agents", { agentTypes: ["illustrator"], forMessageId })];
  };
  const onFirst = { pictures: 0, model: illustratorImages.model, connectionId: illustratorImages.id };
  const onSecond = { pictures: 1, model: xai.model, connectionId: xai.id };
  const forSecond = { rules: ["SECOND_RULES"], writerSees: false, told: "Dane Holt" };
  writerCharacters = ["Dane"];
  for (const drawn of await replyAndRetry()) assert.deepEqual(drawn, { ...onSecond, ...forSecond });
  // The writer runs before the cast is known: with nobody in the picture there is no reference, so the first one draws.
  writerCharacters = [];
  for (const drawn of await replyAndRetry()) assert.deepEqual(drawn, { ...onFirst, ...forSecond });
  // Without the second connection Automatic sends the pictures to the writer, as before.
  writerCharacters = ["Dane"];
  await connections.update(illustratorImages.id, { imageReferenceConnectionId: null });
  const asBefore = { ...onFirst, rules: ["FIRST_RULES"], writerSees: true, told: undefined };
  for (const drawn of await replyAndRetry()) assert.deepEqual(drawn, asBefore);
  writerCharacters = undefined;

  // ── Who the writer is told about, by connection and cast (#11992) ────────────
  // Only people whose picture the image model is sure to get and to copy a look from: their looks are left out of the
  // prompt, so nothing would describe the others.
  const { collectIllustratorPictureMemory, IMAGE_MODEL_PICTURES_MEMORY_KEY, WRITER_REFERENCE_MEMORY_KEY } =
    await import("../../../packages/server/src/services/image/writer-reference-pictures.js");
  const { createCharacterGalleryStorage } =
    await import("../../../packages/server/src/services/storage/character-gallery.storage.js");
  type PictureArgs = Parameters<typeof collectIllustratorPictureMemory>[0];
  const novelAiV5 = await connections.getById(novelAiImages.id);
  assert.ok(novelAiV5);
  const novelAiWith = (settings: Record<string, unknown>) => ({
    ...novelAiV5,
    defaultParameters: { imageGeneration: { version: 1, service: "novelai", seed: -1, novelai: settings } },
  });
  const service = (imageService: string, baseUrl: string, imageModel: string, comfyuiWorkflow: string | null = null) =>
    ({ id: "other", model: imageModel, baseUrl, imageService, comfyuiWorkflow }) as PictureArgs["imageConnection"];
  const gpt = service("openai", "https://api.openai.com/v1", "gpt-image-2");
  const a1111 = service("automatic1111", "http://127.0.0.1:7861", "sdxl");
  const dropped = { ...novelAiV5, id: "old", model: "nai-diffusion-3" };
  const face = "/api/avatars/file/sheet-fixture.png";
  const cast = [
    { id: cora.id, name: "Cora Vale", avatarPath: face },
    { id: dane.id, name: "Dane Holt", avatarPath: face },
  ];
  const pat = { id: null, name: "Pat", avatarPath: face };
  const modelPictures = async (
    imageConnection: PictureArgs["imageConnection"],
    args: Partial<PictureArgs> & { fallback?: Record<string, unknown>; off?: string[] } = {},
  ) => {
    const { fallback: fallbackRow, off = [], ...rest } = args;
    const memory = await collectIllustratorPictureMemory({
      agentSettings: null,
      chatMeta: { illustratorUseAvatarReferences: true },
      imageConnection,
      connections: { getFallbackForImageGeneration: async () => fallbackRow ?? null },
      writer: { visionKey: "reference-lines", connectionId: "writer", imageInput: "text" },
      namedCards: [],
      mapsLocation: false,
      describesClip: false,
      cast: { chatCharacters: cast, persona: null },
      references: {
        charactersStore: characters,
        chatScope: {
          chatId: withAvatars.id,
          characterIds: [...(args.cast ?? { chatCharacters: cast }).chatCharacters.map((one) => one.id), ...off],
          getById: characters.getById,
        },
        characterGallery: createCharacterGalleryStorage(db),
      },
      ...rest,
    });
    assert.ok(!memory[WRITER_REFERENCE_MEMORY_KEY], "this writer doesn't read pictures");
    return (memory[IMAGE_MODEL_PICTURES_MEMORY_KEY] ?? null) as { names: string[]; stylePicture: boolean } | null;
  };
  const both = ["Cora Vale", "Dane Holt"];
  const withPersona = { cast: { chatCharacters: cast, persona: pat } };
  const comfy = service("comfyui", "http://127.0.0.1:8188", "", '{"1":{"inputs":{"image":"%reference_image%"}}}');
  const cases: Array<[string, Awaited<ReturnType<typeof modelPictures>>, string[] | null, boolean?]> = [
    ["NovelAI V5 with a style picture", await modelPictures(novelAiV5), both, true],
    ["NovelAI V5 without one", await modelPictures(novelAiWith({})), both],
    [
      "sheets only",
      await modelPictures(novelAiV5, { chatMeta: { illustratorUseAvatarReferences: false } }),
      ["Cora Vale"],
      true,
    ],
    ["the persona too", await modelPictures(novelAiV5, withPersona), [...both, "Pat"], true],
    [
      "nobody has a picture",
      await modelPictures(novelAiV5, {
        cast: { chatCharacters: [{ id: aster.id, name: "Aster" }], persona: { id: null, name: "Pat" } },
      }),
      [],
      true,
    ],
    [
      "a missing file, and a name two people share",
      await modelPictures(novelAiV5, {
        cast: {
          chatCharacters: [cast[1]!, { id: aster.id, name: "Aster", avatarPath: "/api/avatars/file/gone.png" }],
          persona: { id: null, name: "Dane Holt" },
        },
      }),
      [],
      true,
    ],
    ["a model that takes no pictures", await modelPictures(dropped), null],
    ["Pollinations", await modelPictures(service("pollinations", "https://image.pollinations.ai", "flux")), null],
    [
      "no pictures, though they are meant for the image model",
      await modelPictures(dropped, {
        chatMeta: { illustratorUseAvatarReferences: true, illustratorReferencePictureTarget: "image" },
      }),
      null,
    ],
    [
      "Prompt writer",
      await modelPictures(novelAiV5, {
        chatMeta: { illustratorUseAvatarReferences: true, illustratorReferencePictureTarget: "writer" },
      }),
      [],
      true,
    ],
    [
      "Both, with a writer that reads no pictures",
      await modelPictures(novelAiV5, {
        chatMeta: { illustratorUseAvatarReferences: true, illustratorReferencePictureTarget: "both" },
      }),
      both,
      true,
    ],
    // Services that start from the picture, or do with it what a workflow or the model behind them says.
    ["A1111 and Draw Things", await modelPictures(a1111), null],
    ["Arli", await modelPictures(service("arli", "https://api.arliai.com", "flux")), null],
    ["Stability", await modelPictures(service("stability", "https://api.stability.ai/v2beta", "sd3.5")), null],
    ["ComfyUI", await modelPictures(comfy), null],
    ["NanoGPT", await modelPictures(service("nanogpt", "https://nano-gpt.com/api/v1", "gpt-image-2")), null],
    ["a NovelAI proxy", await modelPictures({ ...novelAiV5, baseUrl: "https://proxy.example/v1" }), null],
    // Services that copy a likeness, up to the pictures each takes.
    ["GPT Image", await modelPictures(gpt), both],
    ["Gemini", await modelPictures(service("gemini_image", "https://g.example/v1beta", "gemini-3-pro-image")), both],
    ["xAI takes three", await modelPictures(xai, withPersona), [...both, "Pat"]],
    ["xAI, one for the Maps location", await modelPictures(xai, { ...withPersona, mapsLocation: true }), both],
    [
      "OpenRouter's Images API takes one",
      await modelPictures(service("openrouter", "https://openrouter.ai/api/v1", "krea/krea-2-medium")),
      ["Cora Vale"],
    ],
    [
      "a NovelAI budget of three, one for the style picture",
      await modelPictures(novelAiWith({ styleReferenceImage: png, referenceBudget: 3 }), withPersona),
      both,
      true,
    ],
    [
      "a budget of two keeps whoever the writer lists, so nobody is sure of it",
      await modelPictures(novelAiWith({ styleReferenceImage: png, referenceBudget: 2 }), withPersona),
      [],
      true,
    ],
    [
      "a budget the style picture fills",
      await modelPictures(novelAiWith({ styleReferenceImage: png, referenceBudget: 1 })),
      [],
      true,
    ],
    ["a budget of none", await modelPictures(novelAiWith({ styleReferenceImage: png, referenceBudget: 0 })), null],
    [
      "a chat member who is switched off may take the persona's slot",
      await modelPictures(xai, { ...withPersona, off: [brin.id] }),
      both,
    ],
    // The named cards of an Illustrate command; the storyteller's text may still bring in the others.
    ["named cards", await modelPictures(novelAiV5, { namedCards: ["Dane Holt"] }), ["Dane Holt"], true],
    [
      "a named card behind another in line for one picture",
      await modelPictures(service("openrouter", "https://openrouter.ai/api/v1", "krea/krea-2-medium"), {
        namedCards: ["Dane Holt"],
      }),
      null,
    ],
    [
      "the same card, picked alone",
      await modelPictures(service("openrouter", "https://openrouter.ai/api/v1", "krea/krea-2-medium"), {
        namedCards: ["Dane Holt"],
        onlyNamedCards: true,
      }),
      ["Dane Holt"],
    ],
    // The fallback connection draws from the same prompt.
    ["an A1111 fallback", await modelPictures(novelAiV5, { fallback: a1111 }), null],
    ["a fallback without pictures", await modelPictures(novelAiV5, { fallback: dropped }), null],
    ["a fallback that takes them, but no style picture", await modelPictures(novelAiV5, { fallback: gpt }), both],
    [
      "a fallback with a budget of two sends the first two",
      await modelPictures(gpt, { ...withPersona, fallback: novelAiWith({ referenceBudget: 2 }) }),
      both,
    ],
    [
      "a fallback that takes one picture, which may be the Maps location's",
      await modelPictures(novelAiWith({ referenceBudget: 2 }), {
        mapsLocation: true,
        fallback: service("openrouter", "https://openrouter.ai/api/v1", "krea/krea-2-medium"),
      }),
      null,
    ],
    ["a clip that doesn't start from the picture", await modelPictures(novelAiV5, { describesClip: true }), null],
  ];
  for (const [label, pictures, names, stylePicture = false] of cases) {
    assert.deepEqual(pictures, names && { names, stylePicture }, label);
  }

  // A writer that sees the pictures itself is asked to describe them, so it isn't told to leave them out.
  const seen = await collectIllustratorPictureMemory({
    agentSettings: { referencePictureTarget: "both" },
    chatMeta: { illustratorUseAvatarReferences: false },
    imageConnection: novelAiV5,
    connections,
    writer: { visionKey: "reference-lines-reads", connectionId: "writer", imageInput: "reads" },
    namedCards: [],
    mapsLocation: false,
    describesClip: false,
    cast: { chatCharacters: cast, persona: null },
    references: { charactersStore: characters, characterGallery: createCharacterGalleryStorage(db) },
  });
  assert.deepEqual(Object.keys(seen), [WRITER_REFERENCE_MEMORY_KEY]);
  // Generated Videos: a clip from the avatar or from nothing is made from the same prompt, without the pictures.
  const { offeredClipSkipsPicture } =
    await import("../../../packages/server/src/services/video/roleplay-illustrator-clips.js");
  assert.equal(
    offeredClipSkipsPicture(undefined, { sceneVideoFirstFrame: "prompt_only" }),
    false,
    "no clip is offered",
  );
  assert.equal(offeredClipSkipsPicture({ clipsOnly: false }, {}), false, "the clip starts from the new picture");
  assert.equal(offeredClipSkipsPicture({ clipsOnly: false }, { sceneVideoFirstFrame: "prompt_only" }), true);
  assert.equal(offeredClipSkipsPicture({ clipsOnly: true }, { sceneVideoFirstFrame: "avatar" }), true);

  const model = "gemini-3.1-flash-image";
  const nativeConnection = await connections.create({
    name: "Gemini 4K illustrations",
    provider: "image_generation",
    baseUrl: `${origin}/v1beta/models/${model}:generateContent`,
    model,
    imageService: "gemini_image",
    apiKey: "fixture",
  });
  const nativePng = await sharp({ create: { width: 5504, height: 3072, channels: 3, background: "#176879" } })
    .png()
    .toBuffer();
  nativeImageWire = JSON.stringify({
    candidates: [
      {
        content: {
          parts: [
            {
              inlineData: { mimeType: "image/png", data: nativePng.toString("base64") },
              thoughtSignature: "s".repeat(31 * 1024 * 1024),
            },
          ],
        },
      },
    ],
  });
  const { createAppSettingsStorage } =
    await import("../../../packages/server/src/services/storage/app-settings.storage.js");
  await createAppSettingsStorage(db).set(
    "ui",
    JSON.stringify({ imageIllustrationWidth: 3840, imageIllustrationHeight: 2160 }),
  );
  const nativeChat = await chats.create({
    name: "4K reply and retry",
    mode: "roleplay",
    characterIds: [brin.id],
    connectionId: text.id,
  });
  assert.ok(nativeChat);
  await chats.patchMetadata(nativeChat.id, {
    enableAgents: true,
    activeAgentIds: ["illustrator"],
    automaticSummaryEnabled: false,
    illustratorImageConnectionId: nativeConnection.id,
  });
  await run("/api/generate/", { chatId: nativeChat.id, userMessage: "Brin watches the rain.", streaming: false });
  const nativeReply = (await chats.listMessages(nativeChat.id)).find((row) => row.role === "assistant");
  assert.ok(nativeReply);
  await run("/api/generate/retry-agents", {
    chatId: nativeChat.id,
    agentTypes: ["illustrator"],
    forMessageId: nativeReply.id,
    streaming: false,
  });
  assert.deepEqual(nativeCanvases, [
    { aspectRatio: "16:9", imageSize: "4K" },
    { aspectRatio: "16:9", imageSize: "4K" },
  ]);
  const nativeRows = await gallery.listByChatId(nativeChat.id);
  assert.equal(nativeRows.length, 2, "reply and retry each store the image beyond the buffered response cap");
  for (const row of nativeRows) {
    assert.deepEqual([row.width, row.height], [5504, 3072]);
    assert.deepEqual((await sharp(join(store.dir, "gallery", row.filePath)).metadata()).width, row.width);
  }
  console.info(
    "Reply pictures follow their own agent, the latest user message, the mode's canvas size and the active entries.",
  );
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
