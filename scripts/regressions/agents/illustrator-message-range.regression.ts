// Exercise the real retry route: selected history, review/resume, image attachments, gallery opt-out and lorebook
// entry pictures as references.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { startFakeProvider } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("illustrator-range");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.IMAGE_LOCAL_URLS_ENABLED = "true";
process.env.LOG_LEVEL = "silent";

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { backgroundsRoutes } = await import("../../../packages/server/src/routes/backgrounds.routes.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createGalleryStorage } = await import("../../../packages/server/src/services/storage/gallery.storage.js");
const { createCharacterGalleryStorage } =
  await import("../../../packages/server/src/services/storage/character-gallery.storage.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { saveLorebookImage } = await import("../../../packages/server/src/services/lorebook/lorebook-images.js");
const { characterDataSchema, replaceBuiltInAgentDefinitions } = await import("../../../packages/shared/dist/index.js");
replaceBuiltInAgentDefinitions([
  {
    id: "illustrator",
    name: "Illustrator",
    description: "Range fixture",
    phase: "post_processing",
    enabledByDefault: true,
    category: "utility",
    defaultTools: [],
    defaultSettings: { contextSize: 1 },
    defaultPromptTemplate: "Write a scene image prompt.",
  },
]);
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const textRequests: string[] = [];
let backgroundPlanRequests = 0;
let imageRequests = 0;
const provider = await startFakeProvider((request, response, raw) => {
  const body = JSON.parse(raw);
  response.setHeader("content-type", "application/json");
  if (request.url?.endsWith("/images/generations")) {
    imageRequests++;
    response.end(JSON.stringify({ data: [{ b64_json: png }] }));
  } else if (JSON.stringify(body.messages).includes("character-free scene background prompt")) {
    // The Gallery Background prompt writer.
    backgroundPlanRequests++;
    const plan = { locationName: "old garden", prompt: "An overgrown garden at dusk", tags: ["garden"] };
    response.end(
      JSON.stringify({
        choices: [{ message: { role: "assistant", content: JSON.stringify(plan) } }],
        usage: { total_tokens: 20 },
      }),
    );
  } else {
    textRequests.push(JSON.stringify(body.messages));
    response.end(
      JSON.stringify({
        choices: [
          {
            message: {
              role: "assistant",
              content: JSON.stringify({
                prompt: "Aster in the old garden",
                characters: ["Aster"],
                reason: "Selected historical scene",
              }),
            },
          },
        ],
        usage: { total_tokens: 20 },
      }),
    );
  }
});
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(backgroundsRoutes, { prefix: "/api/backgrounds" });
await app.register(generateRoutes, { prefix: "/api/generate" });
const chats = createChatsStorage(db);
const gallery = createGalleryStorage(db);
const characterGallery = createCharacterGalleryStorage(db);
const settings = createAppSettingsStorage(db);
try {
  const baseUrl = `${provider.origin}/v1`;
  const connections = createConnectionsStorage(db);
  const textConnection = await connections.create({
    name: "Text fixture",
    provider: "custom",
    baseUrl,
    model: "fixture",
    apiKey: "fixture",
  });
  const imageConnection = await connections.create({
    name: "Image fixture",
    provider: "image_generation",
    baseUrl,
    model: "dall-e-3",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  const agents = createAgentsStorage(db);
  const illustrator = await agents.create({
    type: "illustrator",
    name: "Illustrator",
    phase: "post_processing",
    connectionId: textConnection.id,
    settings: {
      imageConnectionId: imageConnection.id,
      contextSize: 1,
      enabledTools: [],
      promptTemplates: [
        { id: "painterly-cinematic", name: "Painterly Cinematic", promptTemplate: "PAINTERLY_TEMPLATE_TEXT" },
        { id: "ink-wash", name: "Ink Wash", promptTemplate: "INK_WASH_TEMPLATE_TEXT" },
      ],
    },
  });
  const characters = createCharactersStorage(db);
  const character = await characters.create(
    characterDataSchema.parse({ name: "Aster", extensions: { appearance: "LIBRARY_ASTER_APPEARANCE" } }),
  );
  const chat = await chats.create({
    name: "Historical range",
    mode: "roleplay",
    characterIds: [character.id],
    connectionId: textConnection.id,
    promptPresetId: null,
  });
  assert.ok(chat);
  await chats.patchMetadata(chat.id, {
    enableAgents: true,
    activeAgentIds: ["illustrator"],
    advancedMemory: true,
    attachSummariesToAgents: true,
    illustratorUseAvatarReferences: false,
    illustratorIncludeCharacterAppearance: false,
  });
  const messages = [];
  for (const [role, content, extra] of [
    ["assistant", "OUTSIDE_EARLIER", {}],
    ["user", "SELECTED_GARDEN_REQUEST", {}],
    ["assistant", "HIDDEN_SCENE", { hiddenFromAI: true }],
    ["assistant", "SELECTED_GARDEN_RESPONSE", {}],
    ["user", "FUTURE_CONVERSATION", { isConversationStart: true }],
    ["assistant", "FUTURE_REPLY", {}],
  ] as const) {
    const message = await chats.createMessage({ chatId: chat.id, role, content, extra: { ...extra } });
    assert.ok(message);
    messages.push(message);
  }
  const range = [messages[1]!.id, messages[3]!.id];
  const retry = (overrides: Record<string, unknown> = {}) =>
    app.inject({
      method: "POST",
      url: "/api/generate/retry-agents",
      payload: {
        chatId: chat.id,
        agentTypes: ["illustrator"],
        streaming: false,
        illustratorRetryTargets: ["illustration"],
        illustratorMessageRange: range,
        ...overrides,
      },
    });
  const backgroundRetry = (overrides: Record<string, unknown> = {}) =>
    retry({
      illustratorMessageRange: undefined,
      illustratorRetryTargets: ["background"],
      agentPromptTemplateIds: { illustrator: "background" },
      ...overrides,
    });
  const readMetadata = (metadata: unknown): Record<string, unknown> =>
    typeof metadata === "string" ? JSON.parse(metadata) : (metadata as Record<string, unknown>);
  const parseEvents = (body: string) =>
    body
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => JSON.parse(line.slice(6)));
  await settings.set("ui", JSON.stringify({ autoSaveGeneratedImagesToGalleries: false }));
  const reviewed = await retry({ reviewImagePromptsBeforeSend: true });
  assert.equal(reviewed.statusCode, 200, reviewed.body);
  const review = parseEvents(reviewed.body).find((event) => event.type === "image_prompt_review");
  assert.ok(review, reviewed.body);
  assert.equal(imageRequests, 0, "prompt review must not generate an image yet");
  assert.equal(textRequests.length, 1);
  assert.match(textRequests[0]!, /SELECTED_GARDEN_REQUEST/);
  assert.match(textRequests[0]!, /SELECTED_GARDEN_RESPONSE/);
  assert.doesNotMatch(textRequests[0]!, /OUTSIDE_EARLIER|HIDDEN_SCENE|FUTURE_/);
  const override = { prompt: review.data.item.prompt, resultData: review.data.resultData };
  const resumed = await retry({ illustratorPromptReviewOverride: override });
  assert.ok(
    parseEvents(resumed.body).some((event) => event.type === "illustration"),
    resumed.body,
  );
  assert.equal(textRequests.length, 1, "review resume reuses the selected prompt");
  const images = await gallery.listByChatId(chat.id);
  assert.equal(images.length, 1, "opt-out preserves the chat gallery");
  assert.ok(existsSync(join(store.dir, "gallery", images[0]!.filePath)));
  assert.equal((await characterGallery.listByCharacterId(character.id)).length, 0);
  assert.equal(JSON.parse((await chats.getMessage(messages[3]!.id))!.extra).attachments.length, 1);
  assert.equal(
    JSON.parse((await chats.getMessage(messages[5]!.id))!.extra).attachments,
    undefined,
    "latest message must not receive a historical image",
  );

  // A single user message is a valid range, and the unchanged default still auto-saves.
  await settings.set("ui", "{}");
  const single = await retry({ illustratorMessageRange: [messages[1]!.id, messages[1]!.id] });
  assert.ok(
    parseEvents(single.body).some((event) => event.type === "illustration"),
    single.body,
  );
  assert.match(textRequests.at(-1)!, /SELECTED_GARDEN_REQUEST/);
  assert.doesNotMatch(textRequests.at(-1)!, /SELECTED_GARDEN_RESPONSE|FUTURE_|OUTSIDE_EARLIER/);
  assert.equal((await characterGallery.listByCharacterId(character.id)).length, 1);
  assert.equal(JSON.parse((await chats.getMessage(messages[1]!.id))!.extra).attachments.length, 1);

  const beforeRequests = textRequests.length + imageRequests;
  for (const invalid of [
    [],
    [messages[1]!.id],
    [null, null],
    [range[1], range[0]],
    ["other-chat", range[1]],
    [messages[2]!.id, messages[2]!.id],
  ]) {
    const result = await retry({ illustratorMessageRange: invalid });
    assert.ok(
      result.statusCode === 400 || parseEvents(result.body).some((event) => event.type === "error"),
      result.body,
    );
  }
  assert.equal((await retry({ agentTypes: ["illustrator", "echo-chamber"] })).statusCode, 400);
  assert.equal(textRequests.length + imageRequests, beforeRequests, "invalid ranges never call a provider");
  const ordinary = await retry({ illustratorMessageRange: undefined });
  assert.ok(
    parseEvents(ordinary.body).some((event) => event.type === "illustration"),
    ordinary.body,
  );
  assert.match(textRequests.at(-1)!, /FUTURE_REPLY/);
  assert.doesNotMatch(textRequests.at(-1)!, /SELECTED_GARDEN/);
  for (const activation of [
    { enableAgents: false, activeAgentIds: [] },
    { enableAgents: true, activeAgentIds: [] },
  ]) {
    await chats.patchMetadata(chat.id, activation);
    const metadataBefore = (await chats.getById(chat.id))!.metadata;
    const beforeImages = imageRequests;
    const manual = await retry({ illustratorMessageRange: undefined });
    assert.ok(
      parseEvents(manual.body).some((event) => event.type === "illustration"),
      manual.body,
    );
    assert.equal(imageRequests, beforeImages + 1, "an explicit request generates exactly one illustration");
    assert.equal(
      (await chats.getById(chat.id))!.metadata,
      metadataBefore,
      "manual generation never activates the agent",
    );
    const beforeAutomatic = textRequests.length + imageRequests;
    const inactiveRetry = await retry({ illustratorRetryTargets: undefined, illustratorMessageRange: undefined });
    assert.ok(
      parseEvents(inactiveRetry.body).some((event) => event.type === "error"),
      inactiveRetry.body,
    );
    assert.equal(textRequests.length + imageRequests, beforeAutomatic, "ordinary retries retain the active-agent gate");

    // The Gallery Background button is a one-off run too: it makes and applies a background without adding Illustrator.
    const beforeBackground = { plans: backgroundPlanRequests, images: imageRequests };
    const background = await backgroundRetry();
    const backgroundChange = parseEvents(background.body).find(
      (event) => event.type === "agent_result" && event.data?.resultType === "background_change",
    );
    assert.equal(backgroundChange?.data.data.generated, true, background.body);
    assert.equal(backgroundPlanRequests, beforeBackground.plans + 1, "a background request writes one plan");
    assert.equal(imageRequests, beforeBackground.images + 1, "a background request generates exactly one image");
    const metadataAfterBackground = readMetadata((await chats.getById(chat.id))!.metadata);
    assert.equal(
      metadataAfterBackground.background,
      backgroundChange.data.data.chosen,
      "the new background is applied",
    );
    assert.equal(metadataAfterBackground.enableAgents, activation.enableAgents, "Background never enables agents");
    assert.deepEqual(metadataAfterBackground.activeAgentIds, [], "Background never adds Illustrator to the chat");
    const beforeMixed = textRequests.length + backgroundPlanRequests + imageRequests;
    const mixed = await backgroundRetry({ illustratorRetryTargets: ["illustration", "background"] });
    assert.ok(
      parseEvents(mixed.body).some((event) => event.type === "error"),
      mixed.body,
    );
    assert.equal(
      textRequests.length + backgroundPlanRequests + imageRequests,
      beforeMixed,
      "only a background-only request skips the active-agent gate",
    );
  }

  // Illustrator uses DALL-E 3, which can't take the reference picture for a weather stencil.
  const remakeStencil = () =>
    app.inject({
      method: "POST",
      url: "/api/backgrounds/weather-art/remake",
      payload: { chatId: chat.id, part: "stencil" },
    });
  const beforeRemake = backgroundPlanRequests + imageRequests;
  const noReferences = await remakeStencil();
  assert.equal(noReferences.statusCode, 400, noReferences.body);
  assert.match(noReferences.json().error, /Illustrator image connection can't start from a picture/u);
  const illustratorSettings = readMetadata(illustrator.settings);
  await agents.update(illustrator.id, { settings: { ...illustratorSettings, imageConnectionId: null } });
  const noConnection = await remakeStencil();
  assert.equal(noConnection.statusCode, 400, noConnection.body);
  assert.equal(
    noConnection.json().error,
    "Choose an image connection for the Illustrator agent, or mark one as the default image connection.",
  );
  for (const reviewImagePromptsBeforeSend of [false, true]) {
    const response = await backgroundRetry({ reviewImagePromptsBeforeSend });
    const error = parseEvents(response.body).find(
      (event) => event.type === "agent_error" && event.data.retryTarget === "background",
    );
    assert.match(error?.data.error, /No image model is set for Illustrator or as the Images default/u, response.body);
  }
  assert.equal(backgroundPlanRequests + imageRequests, beforeRemake, "no plan or image without a usable connection");
  await agents.update(illustrator.id, { settings: illustratorSettings });

  const persona = await characters.createPersona({
    persona: { name: "Aster", description: "", appearance: "SELECTED_ASTER_APPEARANCE" },
  });
  assert.ok(persona);
  for (const appearance of ["FIRST_UNUSED_ASTER_APPEARANCE", "SECOND_UNUSED_ASTER_APPEARANCE"]) {
    await characters.createPersona({ persona: { name: "Aster", description: "", appearance } });
  }
  const personaChat = await chats.create({
    name: "Same-name personas",
    mode: "roleplay",
    characterIds: [],
    personaId: persona.id,
    connectionId: textConnection.id,
    promptPresetId: null,
  });
  assert.ok(personaChat);
  await chats.patchMetadata(personaChat.id, {
    enableAgents: true,
    activeAgentIds: ["illustrator"],
    illustratorIncludeCharacterAppearance: true,
  });
  await chats.createMessage({ chatId: personaChat.id, role: "user", content: "Aster enters the old garden." });
  const personaReview = await retry({
    chatId: personaChat.id,
    illustratorMessageRange: undefined,
    reviewImagePromptsBeforeSend: true,
  });
  const personaPrompt = parseEvents(personaReview.body).find((event) => event.type === "image_prompt_review");
  assert.ok(personaPrompt, personaReview.body);
  assert.match(personaPrompt.data.item.prompt, /SELECTED_ASTER_APPEARANCE/);
  assert.doesNotMatch(personaPrompt.data.item.prompt, /LIBRARY_ASTER_APPEARANCE|UNUSED_ASTER_APPEARANCE/);
  assert.doesNotMatch(textRequests.at(-1)!, /LIBRARY_ASTER_APPEARANCE|UNUSED_ASTER_APPEARANCE/);

  const customAgent = await agents.create({
    type: "custom-image-fixture",
    name: "Custom image fixture",
    phase: "post_processing",
    connectionId: textConnection.id,
    promptTemplate: "Write a scene image prompt.",
    settings: {
      imageConnectionId: imageConnection.id,
      customCapabilities: { trigger_image_generation: true },
      includeCharacterAppearance: true,
      resultType: "image_prompt",
    },
  });
  await chats.patchMetadata(personaChat.id, { activeAgentIds: ["illustrator", customAgent.type] });
  const customRetry = await retry({
    chatId: personaChat.id,
    agentTypes: ["custom-image-fixture"],
    illustratorRetryTargets: undefined,
    illustratorMessageRange: undefined,
    forceImageGeneration: true,
  });
  const customPrompt = parseEvents(customRetry.body).find((event) => event.type === "illustration");
  assert.ok(customPrompt, customRetry.body);
  assert.match(customPrompt.data.prompt, /SELECTED_ASTER_APPEARANCE/);
  assert.doesNotMatch(customPrompt.data.prompt, /LIBRARY_ASTER_APPEARANCE|UNUSED_ASTER_APPEARANCE/);

  // /illustrate template=…: that Prompt Mode writes the prompt once, the typed text is its guidance, and references and
  // appearance follow the chat's switches (#9409).
  mkdirSync(join(store.dir, "avatars"), { recursive: true });
  writeFileSync(join(store.dir, "avatars", "aster.png"), Buffer.from(png, "base64"));
  await characters.update(character.id, {}, "/api/avatars/file/aster.png");
  const templateChat = await chats.create({
    name: "One-off template",
    mode: "roleplay",
    characterIds: [character.id],
    connectionId: textConnection.id,
    promptPresetId: null,
  });
  assert.ok(templateChat);
  await chats.patchMetadata(templateChat.id, {
    agentPromptTemplateIds: { illustrator: "ink-wash" },
    illustratorUseAvatarReferences: true,
    // DALL-E 3 takes no reference pictures; on Automatic they would go to the prompt writer instead.
    illustratorReferencePictureTarget: "image",
    illustratorIncludeCharacterAppearance: true,
  });
  await chats.createMessage({ chatId: templateChat.id, role: "assistant", content: "Aster waits by the gate." });
  const templateRetry = (overrides: Record<string, unknown> = {}) =>
    retry({ chatId: templateChat.id, illustratorMessageRange: undefined, ...overrides });
  const oneOffRetry = (overrides: Record<string, unknown> = {}) =>
    templateRetry({
      agentPromptTemplateIds: { illustrator: "painterly-cinematic" },
      illustratorRequest: "  Aster holds open the gate x=y  ",
      reviewImagePromptsBeforeSend: true,
      ...overrides,
    });
  const oneOff = await oneOffRetry();
  const oneOffReview = parseEvents(oneOff.body).find((event) => event.type === "image_prompt_review");
  assert.ok(oneOffReview, oneOff.body);
  assert.match(textRequests.at(-1)!, /PAINTERLY_TEMPLATE_TEXT/, "the one-off Prompt Mode writes the prompt");
  assert.doesNotMatch(textRequests.at(-1)!, /INK_WASH_TEMPLATE_TEXT/);
  assert.ok(
    textRequests.at(-1)!.includes("Depict this explicit request: Aster holds open the gate x=y\\n"),
    "the trimmed guidance reaches the writer",
  );
  assert.match(oneOffReview.data.item.prompt, /LIBRARY_ASTER_APPEARANCE/, "Attach Card Appearance is on");
  assert.match(oneOffReview.data.item.prompt, /reference images of Aster/, "Send Avatar References is on");
  assert.deepEqual(
    readMetadata((await chats.getById(templateChat.id))!.metadata).agentPromptTemplateIds,
    { illustrator: "ink-wash" },
    "the chat's saved Prompt Mode is unchanged",
  );
  const imagesBeforeResume = imageRequests;
  const oneOffResumed = await templateRetry({
    illustratorPromptReviewOverride: {
      prompt: oneOffReview.data.item.prompt,
      resultData: oneOffReview.data.resultData,
    },
  });
  assert.ok(
    parseEvents(oneOffResumed.body).some((event) => event.type === "illustration"),
    oneOffResumed.body,
  );
  assert.equal(imageRequests, imagesBeforeResume + 1, "the reviewed one-off prompt draws one picture");
  const savedMode = await templateRetry();
  assert.ok(
    parseEvents(savedMode.body).some((event) => event.type === "illustration"),
    savedMode.body,
  );
  assert.match(textRequests.at(-1)!, /INK_WASH_TEMPLATE_TEXT/, "the next run uses the chat's own Prompt Mode");
  assert.doesNotMatch(textRequests.at(-1)!, /PAINTERLY_TEMPLATE_TEXT|Depict this explicit request/);
  await oneOffRetry({ illustratorRequest: "G".repeat(2100) });
  assert.ok(
    textRequests.at(-1)!.includes(`Depict this explicit request: ${"G".repeat(2000)}\\n`),
    "guidance is capped at 2,000 characters",
  );
  await chats.patchMetadata(templateChat.id, {
    illustratorUseAvatarReferences: false,
    illustratorIncludeCharacterAppearance: false,
  });
  const switchesOff = parseEvents((await oneOffRetry()).body).find((event) => event.type === "image_prompt_review");
  assert.ok(switchesOff);
  assert.doesNotMatch(switchesOff.data.item.prompt, /LIBRARY_ASTER_APPEARANCE|reference images of Aster/);

  // #9698: the reply's activated entry sends its picture to an image connection that takes references, and only there.
  const lorebooks = createLorebooksStorage(db);
  const book = await lorebooks.create({ name: "Wardrobe" } as Parameters<typeof lorebooks.create>[0]);
  assert.ok(book);
  const coat = await saveLorebookImage(Buffer.from(png, "base64"));
  const coatEntry = await lorebooks.createEntry({
    lorebookId: book.id,
    name: "Red coat",
    content: "Aster's red coat.",
    keys: ["coat"],
    images: [{ ...coat, caption: "festival wear" }],
  } as Parameters<typeof lorebooks.createEntry>[0]);
  assert.ok(coatEntry);
  await chats.createMessage({
    chatId: templateChat.id,
    role: "assistant",
    content: "Aster puts on the coat.",
    extra: {
      lorebookScan: { activatedEntries: [{ id: coatEntry.id, name: "Red coat", content: "Aster's red coat." }] },
    },
  });
  const gptImage = await connections.create({
    name: "GPT Image fixture",
    provider: "image_generation",
    baseUrl,
    model: "gpt-image-1",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  const a1111 = await connections.create({
    name: "SD Web UI fixture",
    provider: "image_generation",
    baseUrl,
    model: "fixture",
    imageService: "automatic1111",
    imageGenerationSource: "automatic1111",
    apiKey: "",
  });
  const promptWith = async (illustratorImageConnectionId: string, meta: Record<string, unknown> = {}) => {
    await chats.patchMetadata(templateChat.id, { illustratorImageConnectionId, ...meta });
    const event = parseEvents((await oneOffRetry()).body).find((item) => item.type === "image_prompt_review");
    assert.ok(event);
    return String(event.data.item.prompt);
  };
  assert.match(await promptWith(gptImage.id), /reference images for Red coat: festival wear\./);
  assert.doesNotMatch(await promptWith(imageConnection.id), /reference images for/, "DALL-E 3 takes no references");
  assert.doesNotMatch(await promptWith(a1111.id), /reference images for/, "SD Web UI would start from the picture");
  // "Reference pictures go to" holds lorebook pictures back only with Send Avatar References on.
  assert.match(
    await promptWith(gptImage.id, { illustratorReferencePictureTarget: "writer" }),
    /reference images for Red coat/,
  );
  assert.doesNotMatch(
    await promptWith(gptImage.id, { illustratorUseAvatarReferences: true }),
    /reference images for/,
    "Prompt writer keeps them back",
  );
  await chats.patchMetadata(templateChat.id, {
    illustratorUseAvatarReferences: false,
    illustratorReferencePictureTarget: "image",
  });
  const beforeInvalidRequests = textRequests.length + imageRequests;
  assert.equal((await oneOffRetry({ illustratorRequest: 5 })).statusCode, 400);
  assert.equal((await oneOffRetry({ illustratorRetryTargets: undefined })).statusCode, 400);
  assert.equal(textRequests.length + imageRequests, beforeInvalidRequests, "an invalid request calls no provider");

  replaceBuiltInAgentDefinitions([]);
  const beforeUninstalled = textRequests.length + imageRequests;
  const uninstalled = await retry({ illustratorMessageRange: undefined });
  assert.ok(
    parseEvents(uninstalled.body).some((event) => event.type === "error"),
    uninstalled.body,
  );
  assert.equal(
    textRequests.length + imageRequests,
    beforeUninstalled,
    "manual requests cannot revive an uninstalled package",
  );
  const beforeUninstalledBackground = textRequests.length + backgroundPlanRequests + imageRequests;
  const uninstalledBackground = await backgroundRetry();
  assert.ok(
    parseEvents(uninstalledBackground.body).some((event) => event.type === "error"),
    uninstalledBackground.body,
  );
  assert.equal(
    textRequests.length + backgroundPlanRequests + imageRequests,
    beforeUninstalledBackground,
    "a background request cannot revive an uninstalled package",
  );
  console.info(
    "Historical Illustrator range, review, gallery settings, one-off Prompt Mode and disabled-agent manual illustration and background regressions passed.",
  );
} finally {
  await provider.close();
  await app.close();
  await store.remove();
}
