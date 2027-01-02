// Conversation selfies, from the /selfie command and the Gallery, through the real code with a stand-in text model
// and image service, on a fresh database in a temporary folder:
// - the chat's own image prompt connection writes the prompt;
// - debug mode logs the prompt writer's system prompt;
// - a group selfie, asked for in the request, describes every character and not the user's Persona, and is saved to
//   every depicted character's gallery; an ordinary selfie only to the speaker's;
// - a selfie of one character adds that card's negative tags to the negative prompt, a group selfie adds none;
// - the Gallery's selfie (and /selfie) posts the picture as a message from the character, and its prompt writer reads
//   the recent conversation with the request last; words in the conversation never make it a group shot, and a
//   selfie that fails or is only previewed posts nothing;
// - the persona's selfie (#10507) is drawn from the persona's look, posted as the user's message with who sent it,
//   saved to the persona's gallery and read back in Peek Prompt as "[Fel sent a selfie: …]"; the persona's own group
//   selfie has the whole cast in it;
// - an activated lorebook entry's picture goes only to an image connection that takes references, and never to one
//   that would start the picture from it.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { giveCharacterSheet } from "../fixtures/character-sheet.js";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("conversation-selfie-command");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.IMAGE_LOCAL_URLS_ENABLED = "true";
process.env.LOG_LEVEL = "silent";

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { galleryRoutes } = await import("../../../packages/server/src/routes/gallery.routes.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { handleConversationSelfieCommand, splitSelfieCaption } =
  await import("../../../packages/server/src/services/generation/conversation-selfie-command-runtime.js");
const { buildConversationCommandsReminder } =
  await import("../../../packages/server/src/services/generation/conversation-command-runtime.js");
const { resolveConversationSelfieConnectionId } =
  await import("../../../packages/server/src/services/generation/conversation-selfie-connection.js");
const { createGalleryStorage } = await import("../../../packages/server/src/services/storage/gallery.storage.js");
const { logger } = await import("../../../packages/server/src/lib/logger.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createCharacterGalleryStorage } =
  await import("../../../packages/server/src/services/storage/character-gallery.storage.js");
const { createPersonaGalleryStorage } =
  await import("../../../packages/server/src/services/storage/persona-gallery.storage.js");
const { characterDataSchema, parseChatImageGenerationRecord, replaceBuiltInAgentDefinitions } =
  await import("../../../packages/shared/dist/index.js");
const { saveLorebookImage } = await import("../../../packages/server/src/services/lorebook/lorebook-images.js");

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const sheetPng = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
// Which address each prompt-writer request reached, and every prompt sent to the image service.
const writerUrls: string[] = [];
// What each prompt-writer request asked, as JSON of its messages.
const writerRequests: string[] = [];
// What the prompt writer answers; the caption cases give it a closing `Caption:` line.
let writerAnswer = "selfie taken by Pat, cafe";
const imagePrompts: string[] = [];
// Reference pictures sent: init images to SD Web UI, edit inputs to xAI.
const initImages: string[] = [];
// The negative prompt of every SD Web UI request.
const negativePrompts: string[] = [];
let nativeCanvas: unknown;
let nativeImageWire = "";
const provider = await startFakeProvider((request, response, raw) => {
  const body = JSON.parse(raw);
  response.setHeader("content-type", "application/json");
  if (request.url?.startsWith("/fail/")) {
    response.statusCode = 500;
    response.end(JSON.stringify({ error: { message: "FIXTURE_IMAGE_DOWN" } }));
    return;
  }
  if (request.url?.endsWith(":generateContent")) {
    nativeCanvas = body.generationConfig?.imageConfig;
    imagePrompts.push(String(body.contents[0].parts.at(-1).text));
    response.end(nativeImageWire);
    return;
  }
  if (request.url?.endsWith("/images/generations") || request.url?.endsWith("/images/edits")) {
    imagePrompts.push(String(body.prompt));
    if (body.image?.url) initImages.push(String(body.image.url).split(",")[1]!);
    response.end(JSON.stringify({ data: [{ b64_json: png }] }));
    return;
  }
  if (request.url?.includes("/sdapi/v1/")) {
    imagePrompts.push(String(body.prompt));
    negativePrompts.push(String(body.negative_prompt ?? ""));
    initImages.push(...(body.init_images ?? []));
    response.end(JSON.stringify({ images: [png] }));
    return;
  }
  writerUrls.push(request.url ?? "");
  writerRequests.push(JSON.stringify(body.messages ?? []));
  // The writer names the user, Pat, who is taking the photo, as a real model often does.
  response.end(
    JSON.stringify({
      choices: [{ message: { role: "assistant", content: writerAnswer }, finish_reason: "stop" }],
      usage: { total_tokens: 20 },
    }),
  );
});
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(galleryRoutes, { prefix: "/api/gallery" });
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });
const chats = createChatsStorage(db);
const characters = createCharactersStorage(db);
const characterGallery = createCharacterGalleryStorage(db);
try {
  const connections = createConnectionsStorage(db);
  const writer = (name: string, path: string) =>
    connections.create({
      name,
      provider: "custom",
      baseUrl: `${provider.origin}${path}`,
      model: "fixture",
      apiKey: "fixture",
    });
  const text = await writer("Text fixture", "/v1");
  const chatWriter = await writer("Chat image prompt writer", "/chat-writer/v1");
  const image = await connections.create({
    name: "Image fixture",
    provider: "image_generation",
    baseUrl: `${provider.origin}/v1`,
    model: "dall-e-3",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  assert.ok(text && chatWriter && image);

  const aster = await characters.create(
    characterDataSchema.parse({
      name: "Aster",
      appearance: "ASTER_LOOK",
      extensions: { imageAppearanceEnabled: true, imageNegativeTags: "NEG_ASTER" },
    }),
  );
  const brin = await characters.create(
    characterDataSchema.parse({
      name: "Brin",
      appearance: "BRIN_LOOK",
      extensions: { imageAppearanceEnabled: true, imageNegativeTags: "NEG_BRIN" },
    }),
  );
  assert.ok(aster && brin);
  const conversation = await chats.create({
    name: "Conversation",
    mode: "conversation",
    characterIds: [aster.id, brin.id],
    connectionId: text.id,
  });
  assert.ok(conversation);
  const chatMeta = { imageGenConnectionId: image.id, selfieIncludeCharacterAppearance: true };
  await chats.patchMetadata(conversation.id, chatMeta);

  let lastEvents: Array<Record<string, unknown>> = [];
  const selfie = async (options: {
    command?: Record<string, unknown>;
    generationGuide?: string;
    chatMeta?: Record<string, unknown>;
    debugMode?: boolean;
    withNegativeTags?: boolean;
    /** The reply a character's own [selfie] belongs to; a selfie asked for by hand has none. */
    messageId?: string;
    lorebookImageEntries?: Parameters<typeof handleConversationSelfieCommand>[0]["lorebookImageEntries"];
  }) => {
    writerUrls.length = 0;
    imagePrompts.length = 0;
    initImages.length = 0;
    negativePrompts.length = 0;
    const events: Array<Record<string, unknown>> = [];
    const handled = await handleConversationSelfieCommand({
      command: (options.command ?? { type: "selfie" }) as Parameters<
        typeof handleConversationSelfieCommand
      >[0]["command"],
      characterId: aster.id,
      chatId: conversation.id,
      messageId: options.messageId,
      characterWritten: Boolean(options.messageId),
      chatMeta: options.chatMeta ?? chatMeta,
      charInfo: [
        {
          id: aster.id,
          name: "Aster",
          appearance: "ASTER_LOOK",
          ...(options.withNegativeTags ? { imageNegativeTags: "NEG_ASTER" } : {}),
        },
        {
          id: brin.id,
          name: "Brin",
          appearance: "BRIN_LOOK",
          ...(options.withNegativeTags ? { imageNegativeTags: "NEG_BRIN" } : {}),
        },
      ],
      persona: { id: null, name: "Pat", appearance: "PERSONA_LOOK" },
      promptConnection: (await connections.getWithKey(text.id))!,
      promptConnectionId: text.id,
      generationGuide: options.generationGuide ?? null,
      debugMode: options.debugMode,
      serviceTier: null,
      db,
      chars: characters,
      chats,
      connections,
      sendEvent: (event) => events.push(event),
      lorebookImageEntries: options.lorebookImageEntries,
    });
    assert.equal(handled, true);
    lastEvents = events;
    assert.equal(imagePrompts.length, 1, JSON.stringify(events));
    return imagePrompts[0]!;
  };
  const galleryCount = async (characterId: string) => (await characterGallery.listByCharacterId(characterId)).length;

  // An ordinary selfie describes and keeps only the character taking it.
  const solo = await selfie({});
  assert.match(solo, /ASTER_LOOK/u);
  assert.doesNotMatch(solo, /BRIN_LOOK/u);
  assert.equal(await galleryCount(aster.id), 1);
  assert.equal(await galleryCount(brin.id), 0);

  // A group selfie asked for in the request describes everyone in the chat, never the user's Persona, and lands in
  // every depicted character's gallery.
  const group = await selfie({ generationGuide: "Take a group selfie with everyone, Pat included." });
  assert.match(group, /ASTER_LOOK/u);
  assert.match(group, /BRIN_LOOK/u, "the guided request makes it a group selfie");
  assert.doesNotMatch(group, /PERSONA_LOOK/u, "the user taking the photo is not in it");
  assert.equal(await galleryCount(aster.id), 2);
  assert.equal(await galleryCount(brin.id), 1, "a group selfie is saved to every depicted character");

  // The chat's own image prompt connection writes the prompt, for /selfie and for the Gallery's selfie button.
  const ownWriterMeta = { ...chatMeta, illustratorPromptConnectionId: chatWriter.id };
  assert.equal(writerUrls[0], "/v1/chat/completions", "without a chat setting, the chat's connection writes");
  await selfie({ chatMeta: ownWriterMeta });
  assert.deepEqual(writerUrls, ["/chat-writer/v1/chat/completions"]);
  await chats.patchMetadata(conversation.id, ownWriterMeta);
  writerUrls.length = 0;
  const gallerySelfie = await app.inject({
    method: "POST",
    url: `/api/gallery/${conversation.id}/selfie`,
    payload: { characterId: aster.id, previewOnly: true },
  });
  assert.equal(gallerySelfie.statusCode, 200, gallerySelfie.body);
  assert.deepEqual(writerUrls, ["/chat-writer/v1/chat/completions"]);

  // #9698: an activated entry's picture reaches a connection that takes references, and only such a connection.
  const coat = await saveLorebookImage(Buffer.from(png, "base64"));
  const coatEntries = [
    { id: "coat", name: "Red coat", content: "", position: 0, images: [{ ...coat, caption: "festival wear" }] },
  ];
  const textOnlyImage = await selfie({ lorebookImageEntries: coatEntries });
  assert.doesNotMatch(textOnlyImage, /reference images for/u, "DALL-E 3 takes no references");
  const a1111 = await connections.create({
    name: "A1111 fixture",
    provider: "image_generation",
    baseUrl: provider.origin,
    model: "fixture",
    imageService: "automatic1111",
    imageGenerationSource: "automatic1111",
    apiKey: "",
  });
  assert.ok(a1111);
  const startPicture = await selfie({
    chatMeta: { ...chatMeta, imageGenConnectionId: a1111.id },
    lorebookImageEntries: coatEntries,
  });
  assert.deepEqual(initImages, [], "SD Web UI would draw over the entry's picture, so it gets none");
  assert.doesNotMatch(startPicture, /reference images for/u);
  const xai = await connections.create({
    name: "xAI fixture",
    provider: "image_generation",
    baseUrl: `${provider.origin}/v1`,
    model: "grok-imagine-image",
    imageService: "xai",
    imageGenerationSource: "xai",
    apiKey: "fixture",
  });
  assert.ok(xai);
  const withReference = await selfie({
    chatMeta: { ...chatMeta, imageGenConnectionId: xai.id },
    lorebookImageEntries: coatEntries,
  });
  assert.deepEqual(initImages, [png], "the entry's picture is sent as the reference");
  assert.match(withReference, /reference images for Red coat: festival wear\./u);

  // A selfie of one character adds that card's negative tags; a group selfie adds nobody's, and with the appearance
  // switch off neither does the Gallery's selfie.
  const a1111Meta = { ...chatMeta, imageGenConnectionId: a1111.id, selfieNegativePrompt: "CHAT_NEG" };
  await selfie({ chatMeta: a1111Meta, withNegativeTags: true });
  assert.match(negativePrompts[0]!, /CHAT_NEG/u);
  assert.match(negativePrompts[0]!, /NEG_ASTER/u, "one character's negative tags join the negative prompt");
  assert.doesNotMatch(negativePrompts[0]!, /NEG_BRIN/u);
  await selfie({
    chatMeta: a1111Meta,
    generationGuide: "Take a group selfie with everyone.",
    withNegativeTags: true,
  });
  assert.match(negativePrompts[0]!, /CHAT_NEG/u);
  assert.doesNotMatch(negativePrompts[0]!, /NEG_ASTER|NEG_BRIN/u, "a group selfie adds no one's negative tags");
  await selfie({ chatMeta: { ...a1111Meta, selfieIncludeCharacterAppearance: false }, withNegativeTags: true });
  assert.doesNotMatch(negativePrompts[0]!, /NEG_ASTER/u, "the tags follow the include-appearance switch");
  const galleryNegatives = async (includeAppearance: boolean) => {
    await chats.patchMetadata(conversation.id, { ...a1111Meta, selfieIncludeCharacterAppearance: includeAppearance });
    negativePrompts.length = 0;
    const response = await app.inject({
      method: "POST",
      url: `/api/gallery/${conversation.id}/selfie`,
      payload: { characterId: aster.id },
    });
    assert.equal(response.statusCode, 200, response.body);
    return negativePrompts[0] ?? "";
  };
  const galleryWith = await galleryNegatives(true);
  assert.match(galleryWith, /CHAT_NEG/u);
  assert.match(galleryWith, /NEG_ASTER/u, "the Gallery selfie adds its character's negative tags");
  assert.doesNotMatch(await galleryNegatives(false), /NEG_ASTER/u);

  // The Gallery's selfie (and /selfie) is posted as a message from the character. Its writer reads the recent
  // conversation, with the request last, and "group selfie" talk in the conversation keeps it a selfie of one.
  await chats.patchMetadata(conversation.id, {
    imageGenConnectionId: image.id,
    selfieIncludeCharacterAppearance: true,
    selfieNegativePrompt: "",
  });
  const longMessage = `Look, JELLYFISH! ${"The whole tank glows and hums. ".repeat(100)}And then the lights go out.`;
  await chats.createMessage({ chatId: conversation.id, role: "user", characterId: null, content: longMessage });
  await chats.createMessage({
    chatId: conversation.id,
    role: "assistant",
    characterId: aster.id,
    content: "We should take a group selfie with everyone sometime.",
  });
  writerRequests.length = 0;
  imagePrompts.length = 0;
  const posted = await app.inject({
    method: "POST",
    url: `/api/gallery/${conversation.id}/selfie`,
    payload: { characterId: aster.id, context: "at the beach" },
  });
  assert.equal(posted.statusCode, 200, posted.body);
  const postedBody = posted.json() as { id: string; url: string; messageId: string | null };
  const asked = writerRequests.at(-1) ?? "";
  assert.match(asked, /The latest moment of this conversation:[\s\S]*JELLYFISH/u, "the writer reads the conversation");
  assert.ok(asked.includes(longMessage), "a long message whole");
  assert.match(asked, /JELLYFISH[\s\S]*Context for the selfie: at the beach/u, "the request comes after it");
  assert.match(imagePrompts.at(-1) ?? "", /ASTER_LOOK/u);
  assert.doesNotMatch(imagePrompts.at(-1) ?? "", /BRIN_LOOK/u, "conversation words never make it a group selfie");
  assert.ok(postedBody.messageId, "the selfie is posted in the chat");
  const postedMessage = await chats.getMessage(postedBody.messageId);
  assert.equal(postedMessage?.role, "assistant");
  assert.equal(postedMessage?.characterId, aster.id, "the character who took it sends it");
  const postedAttachments = (JSON.parse(String(postedMessage?.extra ?? "{}")) as { attachments?: unknown[] })
    .attachments as Array<Record<string, unknown>>;
  assert.equal(postedAttachments.length, 1);
  assert.equal(postedAttachments[0]!.type, "image");
  assert.match(String(postedAttachments[0]!.filename), /^selfie_aster_1\./u, "later replies read it as a sent selfie");
  assert.equal(postedAttachments[0]!.galleryId, postedBody.id);
  assert.equal(postedAttachments[0]!.characterName, "Aster");
  const swipeExtra = JSON.parse(String((await chats.getSwipes(postedBody.messageId))[0]?.extra ?? "{}"));
  assert.equal(swipeExtra.attachments?.length, 1, "the first swipe keeps the picture too");

  // A previewed selfie or one whose picture fails posts nothing.
  const messageCount = async () => (await chats.listMessages(conversation.id)).length;
  const countBefore = await messageCount();
  const previewed = await app.inject({
    method: "POST",
    url: `/api/gallery/${conversation.id}/selfie`,
    payload: { characterId: aster.id, previewOnly: true },
  });
  assert.equal(previewed.statusCode, 200, previewed.body);
  assert.equal(await messageCount(), countBefore, "a preview posts no message");
  const downImage = await connections.create({
    name: "Image that fails",
    provider: "image_generation",
    baseUrl: `${provider.origin}/fail/v1`,
    model: "dall-e-3",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  assert.ok(downImage);
  await chats.patchMetadata(conversation.id, { imageGenConnectionId: downImage.id });
  const failed = await app.inject({
    method: "POST",
    url: `/api/gallery/${conversation.id}/selfie`,
    payload: { characterId: aster.id },
  });
  assert.equal(failed.statusCode, 502, failed.body);
  assert.equal(await messageCount(), countBefore, "a failed selfie posts no message");
  await chats.patchMetadata(conversation.id, { imageGenConnectionId: image.id });

  // The persona's selfie: the persona's look only, the persona's negative tags when alone, posted as the user's
  // message (which asks for no reply) and saved to the persona's gallery.
  const noPersona = await app.inject({
    method: "POST",
    url: `/api/gallery/${conversation.id}/selfie`,
    payload: { persona: true },
  });
  assert.equal(noPersona.statusCode, 400, "a chat without a persona has nobody to take it of");
  const fel = await characters.createPersona({
    persona: {
      name: "Fel",
      description: "",
      appearance: "FEL_LOOK",
      imageAppearanceEnabled: true,
      imageNegativeTags: "NEG_FEL",
    },
  });
  assert.ok(fel);
  const personaChat = await chats.create({
    name: "Persona selfies",
    mode: "conversation",
    characterIds: [aster.id, brin.id],
    personaId: fel.id,
    connectionId: text.id,
  });
  assert.ok(personaChat);
  await chats.patchMetadata(personaChat.id, a1111Meta);
  const personaSelfie = async (context: string) => {
    writerRequests.length = 0;
    imagePrompts.length = 0;
    negativePrompts.length = 0;
    const response = await app.inject({
      method: "POST",
      url: `/api/gallery/${personaChat.id}/selfie`,
      payload: { persona: true, context },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json() as { id: string; messageId: string | null };
  };
  const asterSelfies = await galleryCount(aster.id);
  const own = await personaSelfie("in the rain");
  assert.match(writerRequests.at(-1) ?? "", /Fel/u, "the writer is told whose selfie it is");
  assert.match(imagePrompts[0]!, /FEL_LOOK/u);
  assert.doesNotMatch(imagePrompts[0]!, /ASTER_LOOK|BRIN_LOOK/u, "the persona's selfie shows only the persona");
  assert.match(negativePrompts[0]!, /NEG_FEL/u, "alone, the persona's negative tags join the negative");
  assert.ok(own.messageId, "the persona's selfie is posted in the chat");
  const ownMessage = await chats.getMessage(own.messageId);
  assert.equal(ownMessage?.role, "user", "as the user's own message");
  assert.equal(ownMessage?.characterId ?? null, null);
  const ownExtra = JSON.parse(String(ownMessage?.extra ?? "{}")) as {
    attachments?: Array<Record<string, unknown>>;
    personaSnapshot?: Record<string, unknown>;
  };
  assert.match(String(ownExtra.attachments?.[0]?.filename), /^selfie_fel_1\./u);
  assert.equal(ownExtra.attachments?.[0]?.characterName, "Fel");
  assert.equal(ownExtra.personaSnapshot?.personaId, fel.id, "the message keeps who sent it");
  assert.equal(ownExtra.personaSnapshot?.name, "Fel");
  assert.equal((await createPersonaGalleryStorage(db).listByPersonaId(fel.id)).length, 1, "the persona's gallery");
  assert.equal(await galleryCount(aster.id), asterSelfies, "no character's gallery");
  await personaSelfie("a group selfie with everyone");
  assert.match(imagePrompts[0]!, /FEL_LOOK/u);
  assert.match(imagePrompts[0]!, /ASTER_LOOK[\s\S]*BRIN_LOOK|BRIN_LOOK[\s\S]*ASTER_LOOK/u, "with the whole cast");
  assert.doesNotMatch(negativePrompts[0]!, /NEG_FEL|NEG_ASTER|NEG_BRIN/u, "a group selfie adds no one's tags");
  // Peek Prompt shows the next reply reading the selfie in the user's message.
  const peek = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: personaChat.id, returnPrompt: true },
  });
  assert.equal(peek.statusCode, 200, peek.body);
  assert.match(JSON.stringify(peek.json().prompt), /\[Fel sent a selfie: selfie taken by Pat/u);
  // The hover peek builds its own history: the media-only selfie message is not an empty turn there either.
  const hoverPeek = await app.inject({ method: "POST", url: `/api/chats/${personaChat.id}/peek-prompt`, payload: {} });
  assert.equal(hoverPeek.statusCode, 200, hoverPeek.body);
  assert.match(hoverPeek.body, /\[Fel sent a selfie: selfie taken by Pat/u, "peek-prompt carries the selfie note");

  // The writer closes with a one-line caption. It never reaches the image model; the picture's description, the
  // attachment and the history note carry it, and the prompt review hands it back for Generate.
  assert.deepEqual(splitSelfieCaption('a, b\n\n**Caption:** "Aster waves."'), {
    prompt: "a, b",
    caption: "Aster waves.",
  });
  assert.deepEqual(splitSelfieCaption("a, b\nCaption:\nAster waves."), { prompt: "a, b", caption: "Aster waves." });
  assert.deepEqual(splitSelfieCaption("a, b, caption text"), { prompt: "a, b, caption text", caption: null });
  assert.deepEqual(splitSelfieCaption("Caption: Aster waves.\na, b"), { prompt: "a, b", caption: "Aster waves." });
  assert.deepEqual(splitSelfieCaption('a, b\nCaption: "Aster waves." '), { prompt: "a, b", caption: "Aster waves." });
  assert.deepEqual(splitSelfieCaption("a, b\nCaption: Aster waves.\nc, d"), {
    prompt: "a, b\nc, d",
    caption: "Aster waves.",
  });
  const caption = "Aster grins over a latte at the cafe.";
  writerAnswer = `selfie of Aster, cafe, soft light\n\nCaption: ${caption}`;
  writerRequests.length = 0;
  imagePrompts.length = 0;
  const captionPreview = await app.inject({
    method: "POST",
    url: `/api/gallery/${personaChat.id}/selfie`,
    payload: { characterId: aster.id, previewOnly: true },
  });
  assert.equal(captionPreview.statusCode, 200, captionPreview.body);
  assert.match(writerRequests.at(-1) ?? "", /starts with `Caption:`/u, "the writer is asked for a caption");
  const reviewItem = captionPreview.json().items[0] as { prompt: string; caption?: string };
  assert.equal(reviewItem.caption, caption, "the review gets the caption");
  assert.doesNotMatch(reviewItem.prompt, /Caption|latte/u, "the prompt under review has no caption");
  const writerCalls = writerRequests.length;
  const reviewedSelfie = await app.inject({
    method: "POST",
    url: `/api/gallery/${personaChat.id}/selfie`,
    payload: { characterId: aster.id, promptOverride: reviewItem.prompt, captionOverride: reviewItem.caption },
  });
  assert.equal(reviewedSelfie.statusCode, 200, reviewedSelfie.body);
  assert.equal(writerRequests.length, writerCalls, "a reviewed prompt skips the writer");
  assert.doesNotMatch(imagePrompts.at(-1) ?? "", /Caption|latte/u, "the image model never sees the caption");
  const reviewed = reviewedSelfie.json() as { id: string; messageId: string; description?: string | null };
  assert.equal(reviewed.description, caption, "the picture's description is the caption");
  const captionedExtra = () =>
    chats.getMessage(reviewed.messageId).then(
      (message) =>
        JSON.parse(String(message?.extra ?? "{}")) as {
          attachments?: Array<{ selfieCaption?: string; galleryId?: string }>;
        },
    );
  assert.equal((await captionedExtra()).attachments?.[0]?.selfieCaption, caption, "the attachment carries it");
  const captionPeek = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: personaChat.id, returnPrompt: true },
  });
  assert.ok(
    JSON.stringify(captionPeek.json().prompt).includes(`[Aster sent a selfie: ${caption}]`),
    "the next reply reads the caption, not the prompt",
  );
  // Regenerate with the same prompt keeps the caption; an edited prompt drops it, from the picture and the note.
  const regenerate = async (prompt: string) =>
    app.inject({
      method: "POST",
      url: `/api/gallery/${personaChat.id}/images/${(await captionedExtra()).attachments?.[0]?.galleryId}/regenerate`,
      payload: { prompt, messageId: reviewed.messageId },
    });
  // A vision caption describes the shown picture only, so a new version drops it.
  const seeded = (await captionedExtra()).attachments!;
  await chats.updateMessageExtra(reviewed.messageId, {
    attachments: seeded.map((attachment) => ({
      ...attachment,
      imageCaption: "OLD_VISION",
      imageCaptionPromptKey: "k",
    })),
  });
  const same = await regenerate(reviewItem.prompt);
  assert.equal(same.statusCode, 200, same.body);
  assert.equal((same.json() as { image: { description?: string | null } }).image.description, caption);
  assert.equal((await captionedExtra()).attachments?.[0]?.selfieCaption, caption, "the redraw keeps the caption");
  assert.doesNotMatch(
    JSON.stringify((await captionedExtra()).attachments),
    /OLD_VISION|imageCaptionPromptKey/u,
    "the old vision caption goes",
  );
  const edited = await regenerate("selfie of Aster at the beach");
  assert.equal(edited.statusCode, 200, edited.body);
  assert.equal((edited.json() as { image: { description?: string | null } }).image.description ?? null, null);
  assert.equal((await captionedExtra()).attachments?.[0]?.selfieCaption, undefined, "an edited redraw drops it");
  assert.ok((await createGalleryStorage(db).listByChatId(personaChat.id)).some((row) => row.description === caption));
  // The writer reads the chat, so it can echo "group selfie with everyone" from it: only the request makes a group.
  writerAnswer = "group selfie with everyone at the beach";
  await chats.createMessage({
    chatId: personaChat.id,
    role: "user",
    characterId: null,
    content: "Remember our group selfie with everyone?",
  });
  imagePrompts.length = 0;
  const echoed = await app.inject({
    method: "POST",
    url: `/api/gallery/${personaChat.id}/selfie`,
    payload: { characterId: aster.id, context: "at the beach" },
  });
  assert.equal(echoed.statusCode, 200, echoed.body);
  assert.match(imagePrompts.at(-1) ?? "", /ASTER_LOOK/u);
  assert.doesNotMatch(imagePrompts.at(-1) ?? "", /BRIN_LOOK|FEL_LOOK/u, "the writer's echo of the chat makes no group");
  writerAnswer = "selfie taken by Pat, cafe";

  // A group selfie: the sender takes it and the people named are in it (selfie form, /selfie with="…", a character's
  // own [selfie: with="…"]). The cast follows the list, and the history note names the others.
  const groupSelfie = async (chatId: string, payload: Record<string, unknown>) => {
    writerRequests.length = 0;
    imagePrompts.length = 0;
    negativePrompts.length = 0;
    initImages.length = 0;
    const response = await app.inject({ method: "POST", url: `/api/gallery/${chatId}/selfie`, payload });
    assert.equal(response.statusCode, 200, response.body);
    return response.json() as { id: string; messageId: string | null };
  };
  const attachmentOf = async (messageId: string | null) => {
    assert.ok(messageId, "the selfie is posted in the chat");
    const extra = JSON.parse(String((await chats.getMessage(messageId))?.extra ?? "{}")) as {
      attachments?: Array<Record<string, unknown>>;
    };
    return extra.attachments![0]!;
  };
  const peekHas = async (chatId: string, note: string) => {
    const peeked = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId, returnPrompt: true },
    });
    assert.equal(peeked.statusCode, 200, peeked.body);
    return JSON.stringify(peeked.json().prompt).includes(note);
  };
  const asterWithBrin = await groupSelfie(personaChat.id, {
    characterId: aster.id,
    withCharacterIds: [brin.id],
    context: "at the beach",
  });
  assert.match(imagePrompts[0]!, /ASTER_LOOK/u);
  assert.match(imagePrompts[0]!, /BRIN_LOOK/u, "the other person named is in it");
  assert.doesNotMatch(imagePrompts[0]!, /FEL_LOOK/u, "the user is not in it unless named");
  assert.doesNotMatch(negativePrompts[0]!, /NEG_ASTER|NEG_BRIN/u, "a group selfie adds no one's negative tags");
  assert.match(writerRequests.at(-1) ?? "", /group selfie taken by Aster, with Brin in it/u, "the writer is told who");
  const asterWithBrinAttachment = await attachmentOf(asterWithBrin.messageId);
  assert.deepEqual(asterWithBrinAttachment.withNames, ["Brin"]);
  assert.equal(asterWithBrinAttachment.characterName, "Aster", "the one who took it is still the sender");
  assert.equal((await chats.getMessage(asterWithBrin.messageId!))?.characterId, aster.id);
  assert.ok(await peekHas(personaChat.id, "[Aster sent a selfie with Brin: "), "the note names the others");
  // The user can be in it too, and the sender can be the user.
  const asterWithFel = await groupSelfie(personaChat.id, { characterId: aster.id, withPersona: true });
  assert.match(imagePrompts[0]!, /ASTER_LOOK/u);
  assert.match(imagePrompts[0]!, /FEL_LOOK/u, "the persona is in it");
  assert.deepEqual((await attachmentOf(asterWithFel.messageId)).withNames, ["Fel"]);
  assert.ok(await peekHas(personaChat.id, "[Aster sent a selfie with Fel: "));
  const felWithBoth = await groupSelfie(personaChat.id, { persona: true, withCharacterIds: [aster.id, brin.id] });
  assert.match(imagePrompts[0]!, /FEL_LOOK/u);
  assert.match(imagePrompts[0]!, /ASTER_LOOK/u);
  assert.match(imagePrompts[0]!, /BRIN_LOOK/u);
  assert.deepEqual((await attachmentOf(felWithBoth.messageId)).withNames, ["Aster", "Brin"]);
  assert.ok(await peekHas(personaChat.id, "[Fel sent a selfie with Aster and Brin: "), "two others read as 'A and B'");
  // The user's own "group selfie with everyone" records the characters it expanded to.
  const felEveryone = await groupSelfie(personaChat.id, { persona: true, context: "a group selfie with everyone" });
  assert.match(imagePrompts[0]!, /BRIN_LOOK/u);
  assert.deepEqual([...((await attachmentOf(felEveryone.messageId)).withNames as string[])].sort(), ["Aster", "Brin"]);
  // Without others the selfie is as it was: no field, no "with".
  const alone = await groupSelfie(personaChat.id, { characterId: aster.id });
  assert.doesNotMatch(imagePrompts[0]!, /BRIN_LOOK|FEL_LOOK/u);
  assert.equal("withNames" in (await attachmentOf(alone.messageId)), false);
  // Someone who isn't in the chat, the sender twice, or the user as both sender and extra are refused or ignored.
  const refused = await app.inject({
    method: "POST",
    url: `/api/gallery/${personaChat.id}/selfie`,
    payload: { characterId: aster.id, withCharacterIds: ["not-in-this-chat"] },
  });
  assert.equal(refused.statusCode, 400, refused.body);
  const twice = await app.inject({
    method: "POST",
    url: `/api/gallery/${personaChat.id}/selfie`,
    payload: { persona: true, withPersona: true },
  });
  assert.equal(twice.statusCode, 400, twice.body);

  // A crowded chat, with the sender last in chat order: the sender and 6 others are all drawn, and a 7th other is
  // refused for the limit (not for being outside the chat). Naming a group scopes the cast to it, so a name in the
  // request ("at Cora Smith's house") adds no one; a lone selfie still picks that up.
  const crowd = [];
  for (const [index, name] of ["Cy0", "Cy1", "Cy2", "Cy3", "Cy4", "Cy5", "Cora Smith"].entries()) {
    const member = await characters.create(
      characterDataSchema.parse({
        name,
        appearance: index < 6 ? `CROWD${index}_LOOK` : "CORA_LOOK",
        extensions: { imageAppearanceEnabled: true },
      }),
    );
    assert.ok(member);
    crowd.push(member);
  }
  const crowdChat = await chats.create({
    name: "Crowd selfies",
    mode: "conversation",
    characterIds: [...crowd.map((member) => member.id), brin.id, aster.id],
    personaId: fel.id,
    connectionId: text.id,
  });
  assert.ok(crowdChat);
  await chats.patchMetadata(crowdChat.id, a1111Meta);
  const sixOthers = crowd.slice(0, 6);
  const crowded = await groupSelfie(crowdChat.id, {
    characterId: aster.id,
    withCharacterIds: sixOthers.map((member) => member.id),
    context: "at Cora Smith's house",
  });
  assert.ok(crowded.id);
  assert.match(imagePrompts[0]!, /ASTER_LOOK/u, "the sender keeps their appearance with 6 others");
  for (let index = 0; index < 6; index += 1) assert.match(imagePrompts[0]!, new RegExp(`CROWD${index}_LOOK`, "u"));
  assert.doesNotMatch(imagePrompts[0]!, /CORA_LOOK/u, "a name in the request adds no one to a named group");
  await groupSelfie(crowdChat.id, { characterId: aster.id, context: "at Cora Smith's house" });
  assert.match(imagePrompts[0]!, /CORA_LOOK/u, "precondition: a lone selfie still picks up a name from the request");
  const tooMany = await app.inject({
    method: "POST",
    url: `/api/gallery/${crowdChat.id}/selfie`,
    payload: { characterId: aster.id, withCharacterIds: [...sixOthers, brin].map((member) => member.id) },
  });
  assert.equal(tooMany.statusCode, 400, tooMany.body);
  assert.match(tooMany.body, /at most 6 people/u, "refused for the limit, not for a stranger");

  // A character's own [selfie: with="Brin"] counts only where Character Exchanges is on, and only for characters of
  // the chat; otherwise it is a solo selfie.
  const withBrinCommand = { type: "selfie", withNames: ["brin", "Nobody"] };
  const soloByDefault = await selfie({ command: withBrinCommand });
  assert.doesNotMatch(soloByDefault, /BRIN_LOOK/u, "Character Exchanges off: a solo selfie");
  assert.equal(
    "withNames" in (lastEvents.find((event) => event.type === "selfie")!.data as { attachment: object }).attachment,
    false,
  );
  const grouped = await selfie({ command: withBrinCommand, chatMeta: { ...chatMeta, characterExchanges: true } });
  assert.match(grouped, /ASTER_LOOK/u);
  assert.match(grouped, /BRIN_LOOK/u, "Character Exchanges on: Brin is in it");
  assert.deepEqual(
    (lastEvents.find((event) => event.type === "selfie")!.data as { attachment: { withNames?: string[] } }).attachment
      .withNames,
    ["Brin"],
    "a name that is nobody in the chat is dropped",
  );

  // "Group selfie with everyone" in a character's own [selfie] follows Character Exchanges: off, it shows only the
  // sender; on, the chat's cast. Asked for by hand, the wording still means the whole chat.
  const reply = await chats.createMessage({
    chatId: conversation.id,
    role: "assistant",
    characterId: aster.id,
    content: "Smile!",
  } as never);
  assert.ok(reply);
  const everyoneCommand = { type: "selfie", context: "group selfie with everyone" };
  const writtenOff = await selfie({ command: everyoneCommand, messageId: reply.id });
  assert.match(writtenOff, /ASTER_LOOK/u);
  assert.doesNotMatch(
    writtenOff,
    /BRIN_LOOK/u,
    "a character's group wording, Character Exchanges off: the sender only",
  );
  // A name in the request does not bring the other character back either: not their look, not their gallery.
  const namedCommand = { type: "selfie", context: "group selfie with everyone, Brin beside Aster" };
  const brinGalleryBefore = await galleryCount(brin.id);
  const namedOff = await selfie({ command: namedCommand, messageId: reply.id });
  assert.match(namedOff, /ASTER_LOOK/u);
  assert.doesNotMatch(namedOff, /BRIN_LOOK/u, "a name in a character's request adds no one, Character Exchanges off");
  assert.equal(await galleryCount(brin.id), brinGalleryBefore, "and Brin's gallery gets nothing");
  const namedByHand = await selfie({ command: namedCommand });
  assert.match(namedByHand, /BRIN_LOOK/u, "asked for by hand, the same words still bring Brin");
  const writtenOn = await selfie({
    command: everyoneCommand,
    messageId: reply.id,
    chatMeta: { ...chatMeta, characterExchanges: true },
  });
  assert.match(writtenOn, /BRIN_LOOK/u, "Character Exchanges on: the chat's cast");
  assert.deepEqual(
    (lastEvents.find((event) => event.type === "selfie")!.data as { attachment: { withNames?: string[] } }).attachment
      .withNames,
    ["Brin"],
    "the expanded cast is recorded for the history note",
  );
  const byHand = await selfie({ command: everyoneCommand });
  assert.match(byHand, /BRIN_LOOK/u, "asked for by hand, group wording still means the chat's cast");

  // The instruction mentions with="…" only where it can work: Character Exchanges on, and two or more characters.
  const reminderFor = async (meta: Record<string, unknown>, characterIds: string[]) =>
    (await buildConversationCommandsReminder({
      enabled: true,
      chatMode: "conversation",
      chatMeta: meta,
      characterIds,
      personaName: "Fel",
      chatId: conversation.id,
      musicPlayerEnabled: false,
      chats: { list: async () => [] },
      chars: { getById: async () => null },
      agentsStore: {} as never,
      db,
      wrapFormat: "none",
      resolvePromptMacros: (value) => value,
    })) ?? "";
  // [selfie] is an Illustrator command: it is offered only while that package is installed.
  replaceBuiltInAgentDefinitions([
    {
      id: "illustrator",
      name: "Illustrator",
      description: "Selfie fixture",
      phase: "post_processing",
      enabledByDefault: true,
      category: "utility",
      defaultTools: [],
      defaultSettings: {},
      defaultPromptTemplate: "",
    },
  ]);
  const plainReminder = await reminderFor(chatMeta, [aster.id, brin.id]);
  assert.match(plainReminder, /\[selfie\]/u, "the selfie command is offered");
  assert.doesNotMatch(plainReminder, /with="Name, Name"/u, "no with= while Character Exchanges is off");
  assert.match(await reminderFor({ ...chatMeta, characterExchanges: true }, [aster.id, brin.id]), /with="Name, Name"/u);
  assert.doesNotMatch(
    await reminderFor({ ...chatMeta, characterExchanges: true }, [aster.id]),
    /with="Name, Name"/u,
    "no with= with one character",
  );

  // An empty Selfie model follows the default Images model (#10823). With neither, [selfie] is not offered at all.
  const emptyMeta = { ...chatMeta, imageGenConnectionId: "", conversationCommandToggles: { selfie: true } };
  const neverTurnedOn = { ...chatMeta, imageGenConnectionId: "" };
  assert.equal(await resolveConversationSelfieConnectionId(emptyMeta, connections), null);
  assert.doesNotMatch(await reminderFor(emptyMeta, [aster.id]), /\[selfie\]/u, "no image model: no selfie command");
  await connections.update(image.id, { defaultForAgents: true });
  assert.equal(await resolveConversationSelfieConnectionId(emptyMeta, connections), image.id, "the Images default");
  assert.match(await reminderFor(emptyMeta, [aster.id]), /\[selfie\]/u, "the default Images model offers [selfie]");
  await selfie({ chatMeta: emptyMeta }); // drawn by the default Images model: one image request
  assert.equal(
    await resolveConversationSelfieConnectionId(neverTurnedOn, connections),
    null,
    "a chat that never turned Selfies on does not start them because a default Images model exists",
  );
  assert.doesNotMatch(await reminderFor(neverTurnedOn, [aster.id]), /\[selfie\]/u);
  assert.equal(
    await resolveConversationSelfieConnectionId({ imageGenConnectionId: "chat-pick" }, connections),
    "chat-pick",
    "the chat's own Selfie model wins",
  );
  await connections.update(image.id, { defaultForAgents: false });

  // #11975: a card that sends its character sheet does so without Send Avatar References; a plain avatar waits for it.
  const xaiMeta = { ...chatMeta, imageGenConnectionId: xai.id };
  mkdirSync(join(store.dir, "avatars"), { recursive: true });
  writeFileSync(join(store.dir, "avatars", "aster.png"), Buffer.from(png, "base64"));
  await characters.update(aster.id, {}, "/api/avatars/file/aster.png");
  await selfie({ chatMeta: xaiMeta });
  assert.deepEqual(initImages, [], "no avatar goes with the setting off");
  await giveCharacterSheet({
    db,
    storeDir: store.dir,
    characterId: aster.id,
    picture: Buffer.from(sheetPng, "base64"),
  });
  assert.match(await selfie({ chatMeta: xaiMeta }), /reference images of Aster/u);
  assert.deepEqual(initImages, [sheetPng], "the sheet goes");
  await selfie({ chatMeta: { ...xaiMeta, selfieUseAvatarReferences: true } });
  assert.deepEqual(initImages, [sheetPng], "and stands in for the avatar with the setting on");
  // DALL-E 3 never sees a reference picture, so none is prompted for or recorded for Regenerate.
  const recordedSheets = async () =>
    (await createGalleryStorage(db).listByChatId(conversation.id)).filter((row) =>
      parseChatImageGenerationRecord(row.generation)?.references.characterIds.includes(aster.id),
    ).length;
  const sheetsSent = await recordedSheets();
  assert.ok(sheetsSent >= 2, "the pictures drawn from the sheet record its card");
  assert.doesNotMatch(await selfie({}), /reference images/u);
  assert.equal(await recordedSheets(), sheetsSent, "no picture went, so none is recorded");
  // Unless its connection names xAI for the pictures with references (#12129): the Gallery then names xAI.
  const drawnByXai = async () =>
    (await createGalleryStorage(db).listByChatId(conversation.id)).filter(
      (row) => row.model === xai.model && parseChatImageGenerationRecord(row.generation)?.connectionId === xai.id,
    ).length;
  const drawnBefore = await drawnByXai();
  await connections.update(image.id, { imageReferenceConnectionId: xai.id });
  assert.match(await selfie({}), /reference images of Aster/u);
  assert.deepEqual(initImages, [sheetPng]);
  assert.equal(await drawnByXai(), drawnBefore + 1);
  await connections.update(image.id, { imageReferenceConnectionId: null });

  const model = "gemini-3.1-flash-image";
  const nativeConnection = await connections.create({
    name: "Gemini 4K selfies",
    provider: "image_generation",
    baseUrl: `${provider.origin}/v1beta/models/${model}:generateContent`,
    model,
    imageService: "gemini_image",
    apiKey: "fixture",
  });
  const sharp = requireServer("sharp");
  const nativePng = await sharp({ create: { width: 3072, height: 5504, channels: 3, background: "#176879" } })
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
  await createAppSettingsStorage(db).set("ui", JSON.stringify({ imageSelfieWidth: 2160, imageSelfieHeight: 3840 }));
  await selfie({ chatMeta: { ...chatMeta, imageGenConnectionId: nativeConnection.id } });
  assert.deepEqual(nativeCanvas, { aspectRatio: "9:16", imageSize: "4K" });
  const nativeRow = (await createGalleryStorage(db).listByChatId(conversation.id)).find((row) => row.model === model);
  assert.ok(nativeRow, "the command must store a selfie when its response exceeds the buffered limit");
  assert.deepEqual([nativeRow.width, nativeRow.height], [3072, 5504]);
  const stored = await sharp(join(store.dir, "gallery", nativeRow.filePath)).metadata();
  assert.deepEqual([stored.width, stored.height], [nativeRow.width, nativeRow.height]);

  // Debug mode logs the system prompt the prompt writer is given.
  const logged: string[] = [];
  const warn = logger.warn.bind(logger);
  logger.warn = ((message: unknown, ...rest: unknown[]) => {
    logged.push([message, ...rest].map(String).join("\n"));
  }) as typeof logger.warn;
  try {
    await selfie({ debugMode: true });
  } finally {
    logger.warn = warn;
  }
  assert.ok(
    logged.some((line) => line.startsWith("[debug/commands/selfie] prompt-builder system:") && line.includes("Aster")),
    "debug mode logs the prompt writer's system prompt",
  );
  console.info("Conversation selfies use the chat's prompt writer, log in debug mode and handle group shots.");
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
