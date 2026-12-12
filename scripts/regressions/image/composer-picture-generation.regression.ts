import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";

// The composer's Generate a picture (#10570): `POST /gallery/:chatId/generate-image` with `kind: "picture"` works in
// Conversation, takes the chat's image connection there, sends the description with the picked people's looks at the
// chosen shape, saves to the gallery without posting a message, and refuses characters from outside the chat.

const directory = mkdtempSync(join(tmpdir(), "marinara-composer-picture-"));
process.env.DATA_DIR = directory;
process.env.FILE_STORAGE_DIR = join(directory, "storage");
process.env.LOG_LEVEL = "silent";
process.env.IMAGE_LOCAL_URLS_ENABLED = "true";

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { galleryRoutes } = await import("../../../packages/server/src/routes/gallery.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createGalleryStorage } = await import("../../../packages/server/src/services/storage/gallery.storage.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { resolveImagePromptReviewSize } =
  await import("../../../packages/server/src/services/image/image-prompt-review.js");
const { DEFAULT_NOVELAI_DEFAULTS } =
  await import("../../../packages/shared/src/constants/image-generation-defaults.js");
const { getSharp } = await import("../../../packages/server/src/services/image/sharp-runtime.js");
const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");

const sharp = await getSharp();
const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 200, g: 40, b: 90 } } })
  .png()
  .toBuffer();

const requests: Array<{ prompt: string; size: unknown }> = [];
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  requests.push({ prompt: String(body.prompt ?? ""), size: body.size });
  response.setHeader("content-type", "application/json");
  response.end(JSON.stringify({ data: [{ b64_json: png.toString("base64") }] }));
});
await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
const address = provider.address();
assert.ok(address && typeof address !== "string");

const app = Fastify();
const db = await getDB();
app.decorate("db", db);

try {
  await app.register(galleryRoutes, { prefix: "/gallery" });
  const connections = createConnectionsStorage(db);
  const characters = createCharactersStorage(db);
  const chats = createChatsStorage(db);

  const image = await connections.create({
    name: "Picture fixture",
    provider: "image_generation",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "image-dimensions-fixture",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  assert.ok(image);
  const mira = await characters.create(
    characterDataSchema.parse({ name: "Mira", extensions: { appearance: "MIRA_LOOK" } }),
  );
  const stranger = await characters.create(
    characterDataSchema.parse({ name: "Stranger", extensions: { appearance: "STRANGER" } }),
  );
  const pat = await characters.createPersona({ persona: { name: "Pat", description: "", appearance: "PAT_LOOK" } });
  assert.ok(mira && stranger && pat);

  const conversation = await chats.create({
    name: "Picture conversation",
    mode: "conversation",
    characterIds: [mira.id],
    personaId: pat.id,
    connectionId: null,
  });
  assert.ok(conversation);
  await chats.patchMetadata(conversation.id, { imageGenConnectionId: image.id });

  const generate = (chatId: string, payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: `/gallery/${chatId}/generate-image`, payload });

  // Maps artwork keeps its Roleplay and Game gate.
  const background = await generate(conversation.id, { prompt: "A lighthouse" });
  assert.equal(background.statusCode, 400, "the background kind still refuses Conversation");
  assert.equal(requests.length, 0);

  // A square picture of Mira and the persona, in Conversation, with the chat's image connection.
  const picture = await generate(conversation.id, {
    kind: "picture",
    shape: "square",
    prompt: "A cat asleep on a sofa",
    characterIds: [mira.id],
    includePersona: true,
  });
  assert.equal(picture.statusCode, 200, picture.body);
  assert.equal(requests.length, 1, "the chat's image connection made the picture");
  assert.equal(requests[0]!.size, "1024x1024", "square uses the portrait size");
  assert.match(requests[0]!.prompt, /A cat asleep on a sofa/u, "the description is sent as written");
  assert.match(requests[0]!.prompt, /MIRA_LOOK/u, "a picked character's looks are added");
  assert.match(requests[0]!.prompt, /PAT_LOOK/u, "the persona's looks are added when asked for");
  assert.match(requests[0]!.prompt, /Mira's Appearance: MIRA_LOOK/u, "prose looks come as an appearance note");
  const saved = await createGalleryStorage(db).getById(picture.json().id, conversation.id);
  assert.ok(saved, "the picture is saved to the chat gallery");
  assert.ok(typeof saved.generation === "string", "with a generation record, so Try again can regenerate it");
  assert.equal(
    JSON.parse(saved.generation).keepRequestedSize,
    true,
    "the record says the shape was picked, so Try again keeps it",
  );
  assert.ok(existsSync(join(directory, "gallery", picture.json().filePath)));
  assert.equal((await chats.listMessages(conversation.id)).length, 0, "no message is posted");

  // The prompt review: previewOnly answers with the compiled prompt and size, and draws and saves nothing.
  const galleryBefore = (await createGalleryStorage(db).listByChatId(conversation.id)).length;
  const requestsBefore = requests.length;
  const preview = await generate(conversation.id, {
    kind: "picture",
    shape: "square",
    prompt: "A fox in the snow",
    characterIds: [mira.id],
    previewOnly: true,
  });
  assert.equal(preview.statusCode, 200, preview.body);
  const [reviewItem] = preview.json().items;
  assert.match(reviewItem.prompt, /A fox in the snow/u, "the preview carries the compiled prompt");
  assert.match(reviewItem.prompt, /MIRA_LOOK/u);
  assert.deepEqual([reviewItem.width, reviewItem.height], [1024, 1024], "and the size");
  assert.equal(requests.length, requestsBefore, "a preview asks the image server for nothing");
  assert.equal(
    (await createGalleryStorage(db).listByChatId(conversation.id)).length,
    galleryBefore,
    "and saves nothing",
  );

  // What the review came back with is what the image server gets, at the computed size.
  const reviewed = await generate(conversation.id, {
    kind: "picture",
    shape: "square",
    prompt: "A fox in the snow",
    promptOverride: "REVIEWED_PROMPT_TEXT",
    queueImageGenerationRequests: false,
  });
  assert.equal(reviewed.statusCode, 200, reviewed.body);
  assert.ok(requests.at(-1)!.prompt.startsWith("REVIEWED_PROMPT_TEXT"), "the reviewed prompt reaches the image server");
  assert.doesNotMatch(requests.at(-1)!.prompt, /A fox in the snow/u, "instead of the compiled one");
  assert.equal(requests.at(-1)!.size, "1024x1024");
  const queued = await generate(conversation.id, {
    kind: "picture",
    shape: "square",
    prompt: "A fox in the snow",
    queueImageGenerationRequests: true,
  });
  assert.equal(queued.statusCode, 200, queued.body);

  // Wide and Tall read the background and illustration sizes; nobody picked adds no looks.
  const wide = await generate(conversation.id, { kind: "picture", shape: "wide", prompt: "A harbour at dawn" });
  assert.equal(wide.statusCode, 200, wide.body);
  assert.equal(requests.at(-1)!.size, "1280x720");
  assert.doesNotMatch(requests.at(-1)!.prompt, /MIRA_LOOK|PAT_LOOK/u);
  const tall = await generate(conversation.id, { kind: "picture", shape: "tall", prompt: "A tall tower" });
  assert.equal(tall.statusCode, 200, tall.body);
  assert.equal(requests.at(-1)!.size, "896x1280");

  // Each shape keeps its shape whatever Image settings hold: a NovelAI-style 832×1216 portrait size still makes a
  // square, no bigger than the setting's pixel count, and a background set tall still makes a wide picture.
  await createAppSettingsStorage(db).set(
    "ui",
    JSON.stringify({
      imagePortraitWidth: 832,
      imagePortraitHeight: 1216,
      imageBackgroundWidth: 720,
      imageBackgroundHeight: 1280,
    }),
  );
  const square = await generate(conversation.id, { kind: "picture", shape: "square", prompt: "A teacup" });
  assert.equal(square.statusCode, 200, square.body);
  assert.equal(requests.at(-1)!.size, "960x960", "square stays square within the portrait size's pixels");
  const turned = await generate(conversation.id, { kind: "picture", shape: "wide", prompt: "A long road" });
  assert.equal(turned.statusCode, 200, turned.body);
  assert.equal(requests.at(-1)!.size, "1280x720", "wide turns a tall background size round");
  await createAppSettingsStorage(db).set(
    "ui",
    JSON.stringify({ imageIllustrationWidth: 1024, imageIllustrationHeight: 1024 }),
  );
  const fromSquare = await generate(conversation.id, { kind: "picture", shape: "tall", prompt: "A tall tree" });
  assert.equal(fromSquare.statusCode, 200, fromSquare.body);
  assert.equal(requests.at(-1)!.size, "832x1216", "tall makes 2:3 from a square Illustrations size");

  // NovelAI's size-by-subject-count setting would turn one person into 832×1216; a picked shape keeps its size.
  const novelAi = { baseUrl: "https://image.novelai.net", model: "nai-diffusion-4-5-full", imageService: "novelai" };
  const bySubjects = {
    version: 1 as const,
    service: "novelai" as const,
    seed: -1,
    novelai: { ...DEFAULT_NOVELAI_DEFAULTS, dynamicResolutionBySubjectCount: true },
  };
  const novelAiSize = (keepRequestedSize?: boolean) =>
    resolveImagePromptReviewSize({
      connection: novelAi,
      prompt: "1girl, reading",
      width: 960,
      height: 960,
      imageDefaults: bySubjects,
      keepRequestedSize,
    });
  assert.deepEqual(novelAiSize(), { width: 832, height: 1216 }, "without the flag the subject count decides");
  assert.deepEqual(novelAiSize(true), { width: 960, height: 960 }, "a picked shape keeps its size");

  // A character from outside the chat is refused before anything is generated.
  const before = requests.length;
  const outsider = await generate(conversation.id, { kind: "picture", prompt: "Hi", characterIds: [stranger.id] });
  assert.equal(outsider.statusCode, 400, outsider.body);
  assert.equal(requests.length, before);

  // Image tags ("Use for image prompts") go on the end of the prompt as written, with no appearance note.
  await characters.update(mira.id, {
    extensions: { appearance: "MIRA_LOOK", imageAppearanceEnabled: true, imageAppearance: "1girl, MIRA_TAGS" },
  });
  const tagged = await generate(conversation.id, { kind: "picture", prompt: "A cafe", characterIds: [mira.id] });
  assert.equal(tagged.statusCode, 200, tagged.body);
  const taggedPrompt = requests.at(-1)!.prompt;
  assert.match(taggedPrompt, /\n1girl, MIRA_TAGS(\n|$)/u, "the tags end the prompt as written");
  assert.doesNotMatch(taggedPrompt, /Appearance:|MIRA_LOOK/u, "no appearance note or prose for a tagged character");
} finally {
  await app.close();
  await closeDB();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  rmSync(directory, { recursive: true, force: true });
}

console.info("Composer picture generation regression passed");
