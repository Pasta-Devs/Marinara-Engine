import assert from "node:assert/strict";
import { createServer } from "node:http";
import { promises as dns } from "node:dns";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { mock } from "node:test";
import { join } from "node:path";
import { createRequire } from "node:module";
import { giveCharacterSheet } from "../fixtures/character-sheet.js";
import { makeTempStore } from "../fixtures/temp-store.js";

// The composer's Generate a picture (#10570): `POST /gallery/:chatId/generate-image` with `kind: "picture"` works in
// Conversation, takes the chat's image connection there, sends the description with the picked people's looks at the
// chosen shape, saves to the gallery without posting a message, and refuses characters from outside the chat.

const store = makeTempStore("composer-picture");
process.env.LOG_LEVEL = "silent";
process.env.IMAGE_LOCAL_URLS_ENABLED = "true";
process.env.PROVIDER_LOCAL_URLS_ENABLED = "true";

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { galleryRoutes } = await import("../../../packages/server/src/routes/gallery.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createGalleryStorage } = await import("../../../packages/server/src/services/storage/gallery.storage.js");
const { parseChatImageGenerationRecord } = await import("../../../packages/shared/src/utils/chat-image-generation.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { resolveImagePromptReviewSize } =
  await import("../../../packages/server/src/services/image/image-prompt-review.js");
const { DEFAULT_NOVELAI_DEFAULTS } =
  await import("../../../packages/shared/src/constants/image-generation-defaults.js");
const { getSharp } = await import("../../../packages/server/src/services/image/sharp-runtime.js");
const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");
const { resolveImageConnectionFallback, resolveReferenceImageConnection } =
  await import("../../../packages/server/src/services/generation/media-connection-fallback.js");
const { imageConnectionTakesReferencePicture } =
  await import("../../../packages/server/src/services/image/image-generation.js");

const sharp = await getSharp();
const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 200, g: 40, b: 90 } } })
  .png()
  .toBuffer();

const requests: Array<{ prompt: string; size: unknown; url: string; pictures: number; steps?: unknown }> = [];
// The fake Prompt Model: what it was asked and what it answers.
const writerRequests: Array<{ system: string; user: string }> = [];
let writerOutput = "";
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString("latin1");
  // GPT Image edits (a picture with references) arrive as multipart: count the attached pictures and read the prompt.
  const multipart = /multipart\/form-data/u.test(request.headers["content-type"] ?? "");
  const body = multipart
    ? {
        prompt: /name="prompt"\r\n\r\n([\s\S]*?)\r\n--/u.exec(raw)?.[1] ?? "",
        size: /name="size"\r\n\r\n([\s\S]*?)\r\n--/u.exec(raw)?.[1],
        images: Array.from(raw.matchAll(/name="image(?:\[\])?"/gu)),
      }
    : JSON.parse(raw);
  response.setHeader("content-type", "application/json");
  if (request.url?.endsWith("/chat/completions")) {
    const messages = body.messages as Array<{ role: string; content: string }>;
    writerRequests.push({
      system: messages.find((message) => message.role === "system")?.content ?? "",
      user: messages.find((message) => message.role === "user")?.content ?? "",
    });
    response.end(
      JSON.stringify({ choices: [{ message: { role: "assistant", content: writerOutput }, finish_reason: "stop" }] }),
    );
    return;
  }
  requests.push({
    prompt: String(body.prompt ?? ""),
    size: body.size,
    url: request.url ?? "",
    pictures: (body.images ?? body.init_images ?? (body.image ? [body.image] : [])).length,
    steps: body.steps,
  });
  response.end(JSON.stringify({ data: [{ b64_json: png.toString("base64") }], images: [png.toString("base64")] }));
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
  assert.ok(existsSync(join(store.dir, "gallery", picture.json().filePath)));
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

  // Write the prompt for me (#10570 follow-up): the Prompt Model turns the description into the image prompt.
  // Without a Prompt Model the request says so and draws nothing.
  const noModel = await generate(conversation.id, {
    kind: "picture",
    prompt: "A dragon over a lake",
    writePrompt: true,
    characterIds: [mira.id],
  });
  assert.equal(noModel.statusCode, 400, noModel.body);
  assert.match(noModel.json().error, /No prompt model to write the picture's prompt/u);
  assert.equal(writerRequests.length, 0);

  const promptModel = await connections.create({
    name: "Prompt model fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture-prompt-model",
    apiKey: "fixture",
  });
  assert.ok(promptModel);
  await chats.patchMetadata(conversation.id, { illustratorPromptConnectionId: promptModel.id });
  writerOutput = JSON.stringify({
    prompt: "WRITTEN_PROMPT a dragon over a lake",
    negativePrompt: "WRITTEN_NEGATIVE",
    characterPrompts: [{ name: "Mira", prompt: "girl, WRITTEN_CAPTION" }],
  });
  const requestsBeforeWriter = requests.length;
  const written = await generate(conversation.id, {
    kind: "picture",
    prompt: "A dragon over a lake",
    writePrompt: true,
    characterIds: [mira.id],
    includePersona: true,
  });
  assert.equal(written.statusCode, 200, written.body);
  assert.equal(writerRequests.length, 1, "the Prompt Model wrote the prompt once");
  assert.match(writerRequests[0]!.user, /A dragon over a lake/u, "it reads the description");
  assert.match(writerRequests[0]!.user, /Mira \(image tags\): 1girl, MIRA_TAGS/u, "and the picked people's looks");
  assert.match(writerRequests[0]!.user, /Pat \(appearance\): PAT_LOOK/u);
  assert.equal(requests.length, requestsBeforeWriter + 1);
  const writtenPrompt = requests.at(-1)!.prompt;
  assert.match(writtenPrompt, /^WRITTEN_PROMPT a dragon over a lake/u, "the written prompt reaches the image server");
  assert.doesNotMatch(
    writtenPrompt,
    /A dragon over a lake\n|Appearance:|\n1girl, MIRA_TAGS/u,
    "looks are not added twice",
  );
  assert.deepEqual(
    parseChatImageGenerationRecord(
      (await createGalleryStorage(db).getById(written.json().id, conversation.id))!.generation,
    )?.characterPrompts,
    [],
    "a connection without captions records none",
  );
  assert.equal(written.json().usesReferences, false);

  // Review: the writer runs for the preview and nothing is drawn; a reviewed prompt skips it.
  const writerPreview = await generate(conversation.id, {
    kind: "picture",
    prompt: "A dragon over a lake",
    writePrompt: true,
    previewOnly: true,
  });
  assert.equal(writerPreview.statusCode, 200, writerPreview.body);
  assert.match(writerPreview.json().items[0].prompt, /^WRITTEN_PROMPT/u);
  assert.match(writerPreview.json().items[0].negativePrompt, /WRITTEN_NEGATIVE/u);
  assert.equal(writerRequests.length, 2);
  assert.equal(requests.length, requestsBeforeWriter + 1, "a preview draws nothing");
  const reviewedWriter = await generate(conversation.id, {
    kind: "picture",
    prompt: "A dragon over a lake",
    writePrompt: true,
    promptOverride: "MY_REVIEWED_PROMPT",
  });
  assert.equal(reviewedWriter.statusCode, 200, reviewedWriter.body);
  assert.equal(writerRequests.length, 2, "a reviewed prompt is not written over");
  assert.ok(requests.at(-1)!.prompt.startsWith("MY_REVIEWED_PROMPT"));

  // NovelAI takes per-character captions: the writer's with the switch on, a tagged person's own tags with it off.
  const novelAiRequests: Array<{ parameters: any }> = [];
  const realFetch = globalThis.fetch;
  const dnsMock = mock.method(dns, "lookup", async (hostname: string) => {
    assert.equal(hostname, "image.novelai.net");
    return [{ address: "8.8.8.8", family: 4 }];
  });
  const fetchMock = mock.method(globalThis, "fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.origin === "https://image.novelai.net") {
      novelAiRequests.push(JSON.parse(String(init?.body)));
      return new Response(new Uint8Array(png), { status: 200, headers: { "content-type": "image/png" } });
    }
    return realFetch(input, init);
  });
  try {
    const novelAiConnection = await connections.create({
      name: "NovelAI picture fixture",
      provider: "image_generation",
      baseUrl: "https://image.novelai.net",
      model: "nai-diffusion-4-5-full",
      imageService: "novelai",
      apiKey: "fixture",
    });
    assert.ok(novelAiConnection);
    await chats.patchMetadata(conversation.id, { imageGenConnectionId: novelAiConnection.id });
    const captionsOf = (request: { parameters: any }) =>
      (request.parameters.v4_prompt.caption.char_captions as Array<{ char_caption: string }>).map(
        (entry) => entry.char_caption,
      );

    writerOutput = JSON.stringify({
      prompt: "WRITTEN_PROMPT two figures",
      negativePrompt: "",
      characterPrompts: [
        { name: "Mira", prompt: "girl, WRITTEN_CAPTION" },
        { name: "Nobody In The Chat", prompt: "boy, invented" },
      ],
    });
    const naiPreview = await generate(conversation.id, {
      kind: "picture",
      prompt: "Two figures",
      writePrompt: true,
      previewOnly: true,
      characterIds: [mira.id],
    });
    assert.equal(naiPreview.statusCode, 200, naiPreview.body);
    assert.deepEqual(
      naiPreview.json().items[0].characterPrompts,
      [{ name: "Mira", prompt: "girl, WRITTEN_CAPTION" }],
      "the review carries the writer's captions, cleaned against the picked people",
    );
    assert.equal(novelAiRequests.length, 0);
    const naiWritten = await generate(conversation.id, {
      kind: "picture",
      prompt: "Two figures",
      writePrompt: true,
      characterIds: [mira.id],
    });
    assert.equal(naiWritten.statusCode, 200, naiWritten.body);
    assert.deepEqual(captionsOf(novelAiRequests.at(-1)!), ["girl, WRITTEN_CAPTION"]);
    assert.match(novelAiRequests.at(-1)!.parameters.v4_prompt.caption.base_caption, /WRITTEN_PROMPT/u);
    assert.match(writerRequests.at(-1)!.system, /native NovelAI character prompts/u);
    assert.deepEqual(
      parseChatImageGenerationRecord(
        (await createGalleryStorage(db).getById(naiWritten.json().id, conversation.id))!.generation,
      )?.characterPrompts,
      [{ name: "Mira", prompt: "girl, WRITTEN_CAPTION" }],
      "the record keeps the captions, so Regenerate sends them again",
    );

    // A person with image tags the writer left uncaptioned keeps their looks: the tags end the written prompt, unless
    // the writer already put them there.
    writerOutput = JSON.stringify({ prompt: "WRITTEN_PROMPT alone", negativePrompt: "", characterPrompts: [] });
    const uncaptioned = await generate(conversation.id, {
      kind: "picture",
      prompt: "One figure",
      writePrompt: true,
      previewOnly: true,
      characterIds: [mira.id],
    });
    assert.equal(uncaptioned.statusCode, 200, uncaptioned.body);
    assert.match(uncaptioned.json().items[0].prompt, /^WRITTEN_PROMPT alone\n1girl, MIRA_TAGS(\n|$)/u);
    writerOutput = JSON.stringify({
      prompt: "WRITTEN_PROMPT 1girl, MIRA_TAGS",
      negativePrompt: "",
      characterPrompts: [],
    });
    const alreadyThere = await generate(conversation.id, {
      kind: "picture",
      prompt: "One figure",
      writePrompt: true,
      previewOnly: true,
      characterIds: [mira.id],
    });
    assert.equal(
      alreadyThere.json().items[0].prompt,
      "WRITTEN_PROMPT 1girl, MIRA_TAGS",
      "tags are not added twice, also when one sits inside a phrase",
    );
    // Tag by tag: a tag the writer already used is not repeated, the missing one still is.
    writerOutput = JSON.stringify({ prompt: "WRITTEN_PROMPT, 1girl", negativePrompt: "", characterPrompts: [] });
    const partly = await generate(conversation.id, {
      kind: "picture",
      prompt: "One figure",
      writePrompt: true,
      previewOnly: true,
      characterIds: [mira.id],
    });
    assert.equal(partly.json().items[0].prompt, "WRITTEN_PROMPT, 1girl\nMIRA_TAGS", "only the missing tag is added");

    // The preview's captions are clamped to what the confirming request accepts back unchanged.
    writerOutput = JSON.stringify({
      prompt: "WRITTEN_PROMPT long",
      negativePrompt: "",
      characterPrompts: [{ name: "Mira", prompt: `girl, ${"x".repeat(25_000)}` }],
    });
    const longCaption = await generate(conversation.id, {
      kind: "picture",
      prompt: "One figure",
      writePrompt: true,
      previewOnly: true,
      characterIds: [mira.id],
    });
    assert.equal(longCaption.statusCode, 200, longCaption.body);
    const longCaptions = longCaption.json().items[0].characterPrompts;
    assert.ok(longCaptions[0].prompt.length <= 20_000, "a long caption is clamped");
    const confirmedLong = await generate(conversation.id, {
      kind: "picture",
      prompt: "One figure",
      characterIds: [mira.id],
      promptOverride: longCaption.json().items[0].prompt,
      characterPromptsOverride: longCaptions,
    });
    assert.equal(confirmedLong.statusCode, 200, confirmedLong.body);

    // Switch off: Mira's image tags become her own caption and no longer end the prompt; Pat's prose stays a note.
    const writerCallsBefore = writerRequests.length;
    const naiTagged = await generate(conversation.id, {
      kind: "picture",
      prompt: "Two friends at a cafe",
      characterIds: [mira.id],
      includePersona: true,
    });
    assert.equal(naiTagged.statusCode, 200, naiTagged.body);
    assert.equal(writerRequests.length, writerCallsBefore, "the writer stays off");
    assert.deepEqual(captionsOf(novelAiRequests.at(-1)!), ["1girl, MIRA_TAGS"]);
    const taggedBase = novelAiRequests.at(-1)!.parameters.v4_prompt.caption.base_caption as string;
    assert.match(taggedBase, /Two friends at a cafe/u);
    assert.match(taggedBase, /Pat's Appearance: PAT_LOOK/u);
    assert.doesNotMatch(taggedBase, /MIRA_TAGS/u, "the tags are not on the end as well");
    assert.deepEqual(
      parseChatImageGenerationRecord(
        (await createGalleryStorage(db).getById(naiTagged.json().id, conversation.id))!.generation,
      )?.characterPrompts,
      [{ name: "Mira", prompt: "1girl, MIRA_TAGS" }],
    );
    const taggedPreview = await generate(conversation.id, {
      kind: "picture",
      prompt: "Two friends at a cafe",
      characterIds: [mira.id],
      previewOnly: true,
    });
    assert.deepEqual(taggedPreview.json().items[0].characterPrompts, [{ name: "Mira", prompt: "1girl, MIRA_TAGS" }]);

    // A reviewed prompt carries the reviewed captions back; [] clears them; more than the model takes is refused.
    const reviewedCaptions = await generate(conversation.id, {
      kind: "picture",
      prompt: "Two friends at a cafe",
      characterIds: [mira.id],
      promptOverride: "REVIEWED_BASE",
      characterPromptsOverride: [{ name: "Mira", prompt: "girl, EDITED_CAPTION" }],
    });
    assert.equal(reviewedCaptions.statusCode, 200, reviewedCaptions.body);
    assert.deepEqual(captionsOf(novelAiRequests.at(-1)!), ["girl, EDITED_CAPTION"]);
    const clearedCaptions = await generate(conversation.id, {
      kind: "picture",
      prompt: "Two friends at a cafe",
      characterIds: [mira.id],
      promptOverride: "REVIEWED_BASE",
      characterPromptsOverride: [],
    });
    assert.equal(clearedCaptions.statusCode, 200, clearedCaptions.body);
    assert.deepEqual(captionsOf(novelAiRequests.at(-1)!), []);
    const tooMany = await generate(conversation.id, {
      kind: "picture",
      prompt: "A crowd",
      promptOverride: "REVIEWED_BASE",
      characterPromptsOverride: Array.from({ length: 7 }, (_, index) => ({ name: `P${index}`, prompt: "x" })),
    });
    assert.equal(tooMany.statusCode, 400, tooMany.body);
  } finally {
    fetchMock.mock.restore();
    dnsMock.mock.restore();
  }
  await chats.patchMetadata(conversation.id, { imageGenConnectionId: image.id });

  // Reviewed captions are not dropped silently: a connection that takes none refuses them.
  const noCaptions = await generate(conversation.id, {
    kind: "picture",
    prompt: "Two friends at a cafe",
    characterIds: [mira.id],
    promptOverride: "REVIEWED_BASE",
    characterPromptsOverride: [{ name: "Mira", prompt: "girl, EDITED_CAPTION" }],
  });
  assert.equal(noCaptions.statusCode, 400, noCaptions.body);
  assert.match(noCaptions.json().error, /no longer takes character captions/u);

  // Reference pictures follow the chat's avatar setting, are sent with the picture and recorded for Regenerate.
  mkdirSync(join(store.dir, "avatars"), { recursive: true });
  writeFileSync(join(store.dir, "avatars", "avi.png"), png);
  const avi = await characters.create(
    characterDataSchema.parse({ name: "Avi", extensions: { appearance: "AVI_LOOK" } }),
    "/api/avatars/file/avi.png",
  );
  assert.ok(avi);
  const referenceChat = await chats.create({
    name: "Picture references",
    mode: "conversation",
    characterIds: [avi.id],
    personaId: pat.id,
    connectionId: null,
  });
  assert.ok(referenceChat);
  // Only GPT Image models take reference pictures through the OpenAI service.
  const editsImage = await connections.create({
    name: "Picture edits fixture",
    provider: "image_generation",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "gpt-image-1",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  assert.ok(editsImage);
  await chats.patchMetadata(referenceChat.id, { imageGenConnectionId: editsImage.id });

  const withoutReferences = await generate(referenceChat.id, {
    kind: "picture",
    prompt: "Avi waves",
    characterIds: [avi.id],
  });
  assert.equal(withoutReferences.statusCode, 200, withoutReferences.body);
  assert.equal(requests.at(-1)!.pictures, 0, "no pictures go with the setting off");
  assert.equal(withoutReferences.json().usesReferences, false);

  await chats.patchMetadata(referenceChat.id, { selfieUseAvatarReferences: true });
  const withReferences = await generate(referenceChat.id, {
    kind: "picture",
    prompt: "Avi waves",
    characterIds: [avi.id],
    queueImageGenerationRequests: false,
  });
  assert.equal(withReferences.statusCode, 200, withReferences.body);
  assert.equal(requests.at(-1)!.url.endsWith("/images/edits"), true, "the picture goes out with its reference");
  assert.equal(requests.at(-1)!.pictures, 1);
  assert.match(
    requests.at(-1)!.prompt,
    /Attached are reference images of Avi/u,
    "the prompt names whose pictures are attached",
  );
  assert.equal(withReferences.json().usesReferences, true);
  const referenceRecord = parseChatImageGenerationRecord(
    (await createGalleryStorage(db).getById(withReferences.json().id, referenceChat.id))!.generation,
  );
  assert.deepEqual(referenceRecord?.references?.characterIds, [avi.id], "the record keeps whose pictures were sent");
  const referencePreview = await generate(referenceChat.id, {
    kind: "picture",
    prompt: "Avi waves",
    characterIds: [avi.id],
    previewOnly: true,
  });
  assert.equal(referencePreview.json().items[0].usesReferences, true);
  assert.match(referencePreview.json().items[0].prompt, /Attached are reference images of Avi/u);
  const regenerated = await app.inject({
    method: "POST",
    url: `/gallery/${referenceChat.id}/images/${withReferences.json().id}/regenerate`,
    payload: { prompt: requests.at(-1)!.prompt },
  });
  assert.equal(regenerated.statusCode, 200, regenerated.body);
  assert.equal(requests.at(-1)!.pictures, 1, "Regenerate sends the recorded pictures again");
  // With the setting off, only a card that sends its character sheet has a picture to send (#11975).
  await chats.patchMetadata(referenceChat.id, { selfieUseAvatarReferences: false });
  const zoe = await characters.create(characterDataSchema.parse({ name: "Zoe" }));
  assert.ok(zoe);
  await giveCharacterSheet({ db, storeDir: store.dir, characterId: zoe.id, picture: png });
  const sheetChat = await chats.create({
    name: "Sheet references",
    mode: "conversation",
    characterIds: [avi.id, zoe.id],
    connectionId: null,
  });
  assert.ok(sheetChat);
  await chats.patchMetadata(sheetChat.id, { imageGenConnectionId: editsImage.id });
  const sheetPicture = await generate(sheetChat.id, {
    kind: "picture",
    prompt: "Avi and Zoe wave",
    characterIds: [avi.id, zoe.id],
    queueImageGenerationRequests: false,
  });
  assert.equal(sheetPicture.statusCode, 200, sheetPicture.body);
  assert.equal(requests.at(-1)!.pictures, 1, "Zoe's sheet goes, Avi's avatar doesn't");
  assert.match(requests.at(-1)!.prompt, /Attached are reference images of Zoe\b/u);
  assert.deepEqual(
    parseChatImageGenerationRecord(
      (await createGalleryStorage(db).getById(sheetPicture.json().id, sheetChat.id))!.generation,
    )?.references?.characterIds,
    [zoe.id],
    "Regenerate sends Zoe's picture again, not Avi's",
  );
  // Write the prompt for me in Roleplay: the Prompt Model is told of the sheet of someone with no written looks, so it
  // doesn't make any up (#11992). Avi's looks are written down, so it uses those.
  writerOutput = JSON.stringify({ prompt: "WRITTEN_PROMPT two friends", negativePrompt: "" });
  const roleplayChat = await chats.create({
    name: "Sheet references in Roleplay",
    mode: "roleplay",
    characterIds: [avi.id, zoe.id],
    connectionId: null,
  });
  assert.ok(roleplayChat);
  await chats.patchMetadata(roleplayChat.id, {
    illustratorImageConnectionId: editsImage.id,
    illustratorPromptConnectionId: promptModel.id,
    illustratorUseAvatarReferences: true,
  });
  await chats.patchMetadata(sheetChat.id, { illustratorPromptConnectionId: promptModel.id });
  const writerSystem = async (chatId: string, picked: Record<string, unknown> = {}) => {
    const writtenPreview = await generate(chatId, {
      kind: "picture",
      prompt: "Avi and Zoe wave",
      writePrompt: true,
      previewOnly: true,
      characterIds: [avi.id, zoe.id],
      ...picked,
    });
    assert.equal(writtenPreview.statusCode, 200, writtenPreview.body);
    return writerRequests.at(-1)!.system;
  };
  const zoeLine = "The image model gets a reference picture of: Zoe. Leave out their body, hair and face.";
  assert.ok((await writerSystem(roleplayChat.id)).includes(zoeLine));
  const noLine = /reference picture of/u;
  assert.doesNotMatch(await writerSystem(sheetChat.id), noLine, "Conversation's picture prompt stays as it is");
  const otherZoe = await characters.createPersona({ persona: { name: "Zoe", description: "" } });
  await chats.update(roleplayChat.id, { personaId: otherZoe!.id });
  assert.doesNotMatch(
    await writerSystem(roleplayChat.id, { includePersona: true }),
    noLine,
    "the persona Zoe has no picture, so the name alone would cover her too",
  );
  await chats.patchMetadata(roleplayChat.id, { illustratorReferencePictureTarget: "writer" });
  assert.doesNotMatch(await writerSystem(roleplayChat.id), noLine, "her sheet doesn't reach the image model");
  await chats.patchMetadata(roleplayChat.id, { illustratorReferencePictureTarget: "auto" });
  await chats.patchMetadata(referenceChat.id, { selfieUseAvatarReferences: true });
  // The setting is on, but this image model takes no reference pictures: none are sent, reported or recorded.
  await chats.patchMetadata(referenceChat.id, { imageGenConnectionId: image.id });
  const requestsBeforeNoRefs = requests.length;
  const modelWithoutReferences = await generate(referenceChat.id, {
    kind: "picture",
    prompt: "Avi waves",
    characterIds: [avi.id],
    queueImageGenerationRequests: false,
  });
  assert.equal(modelWithoutReferences.statusCode, 200, modelWithoutReferences.body);
  assert.equal(requests.length, requestsBeforeNoRefs + 1);
  assert.equal(requests.at(-1)!.pictures, 0, "no pictures go to a model that takes none");
  assert.equal(modelWithoutReferences.json().usesReferences, false);
  assert.doesNotMatch(requests.at(-1)!.prompt, /Attached are reference images/u);
  assert.deepEqual(
    parseChatImageGenerationRecord(
      (await createGalleryStorage(db).getById(modelWithoutReferences.json().id, referenceChat.id))!.generation,
    )?.references?.characterIds ?? [],
    [],
    "and none are recorded",
  );
  await chats.patchMetadata(referenceChat.id, { imageGenConnectionId: editsImage.id });
  const nobodyPicked = await generate(referenceChat.id, { kind: "picture", prompt: "A quiet lake" });
  assert.equal(nobodyPicked.json().usesReferences, false, "nobody picked, nothing to attach");

  // An image connection can name another one for its pictures with references (#12129). That one then draws them with
  // its own model, settings and Style Profile, and the Gallery names it; pictures without a reference stay put.
  const second = await connections.create({
    name: "Takes the references",
    provider: "image_generation",
    baseUrl: `http://127.0.0.1:${address.port}/second`,
    model: "redraws-pictures",
    imageService: "automatic1111",
    imageGenerationSource: "automatic1111",
    imageReferenceConnectionId: editsImage.id,
  });
  assert.ok(second);
  await connections.updateDefaultParameters(second.id, {
    imageGeneration: {
      version: 1,
      service: "automatic1111",
      seed: -1,
      styleProfileId: "cinematic",
      automatic1111: { steps: 7 },
    },
  });
  const handOver = (imageReferenceConnectionId: string | null) =>
    connections.update(image.id, { imageReferenceConnectionId });
  await handOver(second.id);
  await chats.patchMetadata(referenceChat.id, { imageGenConnectionId: image.id });
  const secondStyle = /Cinematic key art/u;
  const drawnBy = async (payload: Record<string, unknown>) => {
    const drawn = await generate(referenceChat.id, {
      kind: "picture",
      queueImageGenerationRequests: false,
      ...payload,
    });
    assert.equal(drawn.statusCode, 200, drawn.body);
    const row = (await createGalleryStorage(db).getById(drawn.json().id, referenceChat.id))!;
    return {
      row,
      request: requests.at(-1)!,
      connectionId: parseChatImageGenerationRecord(row.generation)?.connectionId,
      usesReferences: drawn.json().usesReferences,
    };
  };
  const wave = { prompt: "Avi waves", characterIds: [avi.id] };
  const handedOver = await drawnBy(wave);
  const redraw = "/second/sdapi/v1/img2img";
  assert.equal(handedOver.request.url, redraw, "the second connection draws, not the one it names itself");
  assert.deepEqual([handedOver.request.pictures, handedOver.request.steps], [1, 7], "with its own settings");
  assert.match(handedOver.request.prompt, secondStyle, "in its own Style Profile");
  assert.equal(handedOver.usesReferences, true);
  assert.deepEqual([handedOver.row.model, handedOver.connectionId], [second.model, second.id], "the Gallery names it");
  const handedOverPreview = await generate(referenceChat.id, { kind: "picture", ...wave, previewOnly: true });
  assert.match(handedOverPreview.json().items[0].prompt, secondStyle, "the review shows that connection's prompt");
  await chats.patchMetadata(referenceChat.id, { imageStyleProfileId: "anime" });
  const chatStyled = (await drawnBy(wave)).request.prompt;
  assert.match(chatStyled, /anime/iu, "the chat's Style Profile still wins");
  assert.doesNotMatch(chatStyled, secondStyle);
  await chats.patchMetadata(referenceChat.id, { imageStyleProfileId: null });

  const lake = await drawnBy({ prompt: "A quiet lake" });
  assert.equal(lake.request.url, "/v1/images/generations", "a picture of nobody stays on the first connection");
  assert.doesNotMatch(lake.request.prompt, secondStyle);
  assert.deepEqual([lake.row.model, lake.connectionId], [image.model, image.id]);

  // Regenerate follows the picture's record, whatever the first connection says by then.
  await handOver(null);
  const again = await app.inject({
    method: "POST",
    url: `/gallery/${referenceChat.id}/images/${handedOver.row.id}/regenerate`,
    payload: { prompt: handedOver.request.prompt },
  });
  assert.equal(again.statusCode, 200, again.body);
  assert.equal(requests.at(-1)!.url, redraw);

  // Nothing set, a connection without reference support, one that makes no pictures, itself: all as before.
  const textOnly = await connections.create({
    name: "Text only",
    provider: "image_generation",
    baseUrl: `http://127.0.0.1:${address.port}/text-only/v1`,
    model: "dall-e-3",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  assert.ok(textOnly);
  for (const [label, target] of [
    ["nothing set", null],
    ["a target without reference support", textOnly.id],
    ["a target that makes no pictures", promptModel.id],
    ["itself", image.id],
  ] as const) {
    await handOver(target);
    const kept = await drawnBy(wave);
    assert.equal(kept.request.url, "/v1/images/generations", label);
    assert.equal(kept.request.pictures, 0, label);
    assert.equal(kept.connectionId, image.id, label);
  }
  // Deleting the second connection clears the field; a copy keeps it.
  await handOver(second.id);
  assert.equal((await connections.duplicate(image.id))?.imageReferenceConnectionId, second.id);
  await connections.remove(second.id);
  const cleared = await connections.getById(image.id);
  assert.equal(cleared?.imageReferenceConnectionId, null);
  assert.equal((await drawnBy(wave)).connectionId, image.id);
  const gone = { ...cleared!, imageReferenceConnectionId: second.id };
  assert.equal(await resolveReferenceImageConnection(connections, gone), gone, "a target that is gone changes nothing");
  await chats.patchMetadata(referenceChat.id, { imageGenConnectionId: editsImage.id });

  // A fallback that made the picture counts only if its own request takes references: a Pollinations-source connection
  // with a GPT Image model name sends none, though the model name alone would read as OpenAI. (Pollinations calls a
  // fixed public host, so the route's fallback run is not driven here; this checks the decision it relies on.)
  const pollinationsFallback = await connections.create({
    name: "Pollinations fallback fixture",
    provider: "image_generation",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "gpt-image-1",
    imageGenerationSource: "pollinations",
    apiKey: "fixture",
    fallbackForAgents: true,
  } as never);
  assert.ok(pollinationsFallback);
  assert.doesNotMatch(await writerSystem(roleplayChat.id), noLine, "a fallback without pictures would draw a stranger");
  const fallback = await resolveImageConnectionFallback(connections, editsImage.id);
  assert.equal(fallback?.connectionId, pollinationsFallback.id);
  assert.equal(imageConnectionTakesReferencePicture(fallback!), false, "a Pollinations fallback takes no references");
  assert.equal(
    imageConnectionTakesReferencePicture({
      source: "gpt-image-1",
      baseUrl: `http://127.0.0.1:${address.port}/v1`,
      serviceHint: "openai",
      model: "gpt-image-1",
    }),
    true,
    "the same model on the OpenAI service does",
  );
} finally {
  await app.close();
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  await store.remove();
}

console.info("Composer picture generation regression passed");
