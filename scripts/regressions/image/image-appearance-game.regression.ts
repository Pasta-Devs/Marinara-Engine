// #7053: the Game preview and generation routes must carry the selected persona's
// image appearance into the actual provider prompt, not merely load its record.
// #7419: Character Tracker portraits carry the tracked outfit to the provider too.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { join } from "node:path";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("game-image-appearance");
process.env.MARINARA_ENV_FILE = join(store.dir, ".env");
writeFileSync(process.env.MARINARA_ENV_FILE, "");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.IMAGE_LOCAL_URLS_ENABLED = "true";
process.env.LOG_LEVEL = "silent";

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { gameRoutes } = await import("../../../packages/server/src/routes/game.routes.js");
const { avatarsRoutes } = await import("../../../packages/server/src/routes/avatars.routes.js");
const { buildTrackerPortraitPrompt, generateTrackerPortrait, trackerPortraitRewriteOption } =
  await import("../../../packages/server/src/services/image/tracker-portrait.js");
const {
  buildTrackerPortraitRewriteMessages,
  cleanRewrittenTrackerPortraitPrompt,
  isFailedTrackerPortraitRewriteFinishReason,
  resolveTrackerPortraitRewriteConnection,
  rewriteTrackerPortraitPrompt,
} = await import("../../../packages/server/src/services/image/tracker-portrait-rewriter.js");
const {
  compileImagePrompt,
  DEFAULT_IMAGE_STYLE_PROFILES,
  DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
  LOCAL_SIDECAR_CONNECTION_ID,
  UTILITY_SIDECAR_CONNECTION_ID,
  characterDataSchema,
  isCustomTrackerPortraitRewritePrompt,
  parseChatImageGenerationRecord,
  replaceBuiltInAgentDefinitions,
  resolveTrackerPortraitRewriteSettings,
  serializeTrackerPortraitRewriteSettings,
  shouldShowTrackerPortraitRewriteEditor,
} = await import("../../../packages/shared/dist/index.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createGalleryStorage } = await import("../../../packages/server/src/services/storage/gallery.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { personaWriteFromEncoded } =
  await import("../../../packages/server/src/services/personas/persona-card-storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const imagePrompts: string[] = [];
const imageRequests: Array<{ url: string; prompt: string; hasReference: boolean }> = [];
const plannerPrompts: string[] = [];
const chatCompletionRequests: Array<{ messages: Array<{ role: string; content: string }> }> = [];
const providerErrors: unknown[] = [];
let failImages = false;
let failChatCompletions = false;
let chatCompletionContent: string | null = null;
// Holds the next image request open until released, so a test can act while a portrait is being made.
let expectedImageUrl = "/v1/images/generations";
let holdImages: { reached: () => void; released: Promise<void> } | null = null;
const provider = createServer(async (request, response) => {
  if (request.url === "/v1/chat/completions") {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
        messages?: Array<{ role: string; content: string }>;
      };
      assert.ok(Array.isArray(body.messages));
      chatCompletionRequests.push({ messages: body.messages });
      plannerPrompts.push(body.messages.map((message) => message.content).join("\n"));
      if (failChatCompletions) {
        response.writeHead(500, { "content-type": "text/plain" });
        response.end("Chat completion failed");
        return;
      }
      const content =
        chatCompletionContent ??
        JSON.stringify({
          title: "Garden meeting",
          keyframes: [
            {
              title: "Meeting",
              narrationBeat: "Macro Mari meets Aster and Boreal.",
              imagePrompt: "Macro Mari meets Aster and Boreal beside a marble fountain in a quiet sunlit garden.",
              characters: ["Macro Mari", "Aster", "Boreal"],
            },
          ],
        });
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          choices: [
            {
              message: {
                role: "assistant",
                content,
              },
              finish_reason: "stop",
            },
          ],
        }),
      );
      return;
    } catch (error) {
      providerErrors.push(error);
      response.writeHead(500);
      response.end("Unexpected chat fixture error");
      return;
    }
  }
  if (failImages) {
    response.writeHead(500);
    response.end("Image service down");
    return;
  }
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
      prompt?: unknown;
      messages?: Array<{ role: string; content: string }>;
    };
    assert.equal(request.url, expectedImageUrl, "the fixture only allows image or planner requests");
    assert.equal(typeof body.prompt, "string");
    const bodyRecord = body as Record<string, unknown>;
    imagePrompts.push(body.prompt as string);
    imageRequests.push({
      url: request.url,
      prompt: body.prompt as string,
      hasReference: Boolean(bodyRecord.image || (Array.isArray(bodyRecord.images) && bodyRecord.images.length > 0)),
    });
    const hold = holdImages;
    holdImages = null;
    if (hold) {
      hold.reached();
      await hold.released;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data: [{ b64_json: png }] }));
  } catch (error) {
    providerErrors.push(error);
    response.writeHead(500);
    response.end("Unexpected fixture request");
  }
});

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(gameRoutes, { prefix: "/api/game" });
await app.register(avatarsRoutes, { prefix: "/api/avatars" });

try {
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  assert.ok(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Game image appearance fixture",
    provider: "image_generation",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "dall-e-3",
    imageService: "openai",
    imageGenerationSource: "openai",
    apiKey: "fixture",
  });
  await createAppSettingsStorage(db).set("ui", JSON.stringify({ autoSaveGeneratedImagesToGalleries: false }));
  const characters = createCharactersStorage(db);
  const chats = createChatsStorage(db);
  const appearance = "Copper curls, a moss-green coat, and a silver walking stick.";
  const override = "silver hair, azure eyes, embroidered white coat";
  const persona = await characters.createPersona(
    personaWriteFromEncoded({
      name: "Fel Lockheart",
      description: "Persona fixture",
      appearance,
      imageAppearanceEnabled: "true",
      imageAppearance: override,
    }),
  );
  assert.ok(persona);

  for (const scenario of [
    { name: "enabled", enabled: "true", text: override, selection: "chat", expected: override },
    { name: "disabled", enabled: "false", text: override, selection: "chat", expected: appearance },
    { name: "blank", enabled: "true", text: "   ", selection: "chat", expected: appearance },
    { name: "setup fallback", enabled: "true", text: override, selection: "setup", expected: override },
    { name: "unselected", enabled: "true", text: override, selection: "none", expected: null },
  ] as const) {
    await characters.updatePersona(
      persona.id,
      personaWriteFromEncoded({
        imageAppearanceEnabled: scenario.enabled,
        imageAppearance: scenario.text,
      }),
    );
    const chat = await chats.create({
      name: `Game image appearance: ${scenario.name}`,
      mode: "game",
      characterIds: [],
      personaId: scenario.selection === "chat" ? persona.id : null,
    });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, {
      enableSpriteGeneration: true,
      gameImageConnectionId: connection.id,
      gameImageDynamicPromptEnabled: false,
      gameSetupConfig: scenario.selection === "setup" ? { personaId: persona.id } : {},
    });
    const payload = {
      chatId: chat.id,
      illustration: {
        prompt: "Fel Lockheart stands beside a fountain in a quiet sunlit garden.",
        characters: ["Fel Lockheart"],
        slug: `appearance-${scenario.name.replaceAll(" ", "-")}`,
      },
      forceIllustration: true,
      includeCharacterAppearance: true,
      useAvatarReferences: false,
      queueImageGenerationRequests: false,
      imageSizes: { background: { width: 64, height: 64 } },
    };
    const callsBeforePreview = imagePrompts.length;
    const preview = await app.inject({ method: "POST", url: "/api/game/generate-assets/preview", payload });
    assert.equal(preview.statusCode, 200, `${scenario.name}: ${preview.body}`);
    const items = preview.json<{ items: Array<{ kind: string; prompt: string }> }>().items;
    assert.equal(items.length, 1, `${scenario.name}: preview returns one illustration`);
    assert.equal(items[0]?.kind, "illustration");
    assert.equal(imagePrompts.length, callsBeforePreview, "preview must not generate an image");

    const generated = await app.inject({ method: "POST", url: "/api/game/generate-assets", payload });
    assert.equal(generated.statusCode, 200, `${scenario.name}: ${generated.body}`);
    assert.deepEqual(providerErrors, []);
    assert.ok(generated.json().generatedIllustration?.tag, `${scenario.name}: image generation succeeds`);
    assert.equal(imagePrompts.length, callsBeforePreview + 1, `${scenario.name}: one image reaches the provider`);
    const sentPrompt = imagePrompts.at(-1)!;
    // OpenAI appends the separate negative prompt as "Do not include" prose.
    assert.ok(sentPrompt.startsWith(items[0]!.prompt), `${scenario.name}: the provider retains the preview prompt`);
    for (const prompt of [items[0]!.prompt, sentPrompt]) {
      if (scenario.expected) {
        assert.ok(prompt.includes(scenario.expected), `${scenario.name}: selected appearance reaches the prompt`);
      }
      if (scenario.expected !== appearance) assert.ok(!prompt.includes(appearance), `${scenario.name}: no prose leak`);
      if (scenario.expected !== override) assert.ok(!prompt.includes(override), `${scenario.name}: no override leak`);
    }
  }

  // #8402: appearance macros use the selected chat's variables before preview or dispatch.
  const macroPersona = await characters.createPersona(
    personaWriteFromEncoded({
      name: "Macro Mari",
      description: "Macro fixture",
      appearance: "An ordinary blue cloak.",
      imageAppearanceEnabled: "true",
      imageAppearance: "silver {{getvar::coat}} armor",
    }),
  );
  assert.ok(macroPersona);
  const macroChat = await chats.create({
    name: "Game appearance macro proof",
    mode: "game",
    characterIds: [],
    personaId: macroPersona.id,
  });
  assert.ok(macroChat);
  await chats.patchMetadata(macroChat.id, {
    enableSpriteGeneration: true,
    gameImageConnectionId: connection.id,
    gameImageDynamicPromptEnabled: false,
    macroVariables: { coat: "emerald velvet" },
  });
  const macroPayload = {
    chatId: macroChat.id,
    illustration: {
      prompt: "Macro Mari waits beside a marble fountain in a quiet sunlit garden.",
      characters: ["Macro Mari"],
      slug: "macro-proof",
    },
    forceIllustration: true,
    includeCharacterAppearance: true,
    useAvatarReferences: false,
    queueImageGenerationRequests: false,
    imageSizes: { background: { width: 64, height: 64 } },
  };
  const macroPreview = await app.inject({
    method: "POST",
    url: "/api/game/generate-assets/preview",
    payload: macroPayload,
  });
  assert.equal(macroPreview.statusCode, 200, macroPreview.body);
  const macroGenerated = await app.inject({ method: "POST", url: "/api/game/generate-assets", payload: macroPayload });
  assert.equal(macroGenerated.statusCode, 200, macroGenerated.body);
  const macroPrompts = [macroPreview.json().items[0].prompt as string, imagePrompts.at(-1)!];
  assert.ok(macroPrompts[1]!.startsWith(macroPrompts[0]!), "actual generation retains the preview appearance prompt");
  for (const prompt of macroPrompts) {
    assert.ok(prompt.includes("silver emerald velvet armor"), `selected-chat appearance macro is expanded: ${prompt}`);
    assert.doesNotMatch(prompt, /\{\{getvar::coat\}\}/u);
  }

  // Each card owns {{char}}; {{user}} and variables belong to the selected chat.
  // A local setter can affect its own appearance without writing chat variables or other cards.
  await characters.updatePersona(macroPersona.id, {
    persona: {
      appearance: "{{user}} wears a {{getvar::coat}} cloak",
      imageAppearance: "{{setvar::coat::golden silk}}{{user}} wears {{getvar::coat}} robes",
    },
  });
  const macroCards = await Promise.all(
    ["Aster", "Boreal"].map((name) =>
      characters.create(
        characterDataSchema.parse({
          name,
          description:
            name === "Aster" ? "{{setvar::coat::stale-default}}An old default." : "An ordinary character description.",
          extensions: {
            appearance: "{{char}} wears {{coat}} cloth beside {{user}} (roster {{characters}})",
            imageAppearanceEnabled: true,
            imageAppearance: "{{char}} wears {{getvar::coat}} armor beside {{user}} (roster {{characters}})",
          },
        }),
      ),
    ),
  );
  assert.ok(macroCards.every(Boolean));
  const cardIds = macroCards.map((card) => card!.id);
  const scopedChats = [];
  for (const coat of ["emerald velvet", "cobalt linen"]) {
    const chat = await chats.create({
      name: `Macro scope ${coat}`,
      mode: "game",
      // Legacy sessions may keep their authoritative party in metadata while this column is empty.
      characterIds: coat === "emerald velvet" ? [] : cardIds,
      personaId: macroPersona.id,
    });
    assert.ok(chat);
    await chats.patchMetadata(chat.id, {
      enableSpriteGeneration: true,
      gameImageConnectionId: connection.id,
      gameImageDynamicPromptEnabled: false,
      gamePartyCharacterIds: cardIds,
      macroVariables: { coat },
    });
    scopedChats.push({ chat, coat });
  }
  for (const scenario of [
    {
      name: "override",
      enabled: true,
      override: "{{char}} wears {{getvar::coat}} armor beside {{user}} (roster {{characters}})",
      clothing: "armor",
    },
    {
      name: "disabled",
      enabled: false,
      override: "{{char}} wears {{getvar::coat}} armor beside {{user}} (roster {{characters}})",
      clothing: "cloth",
    },
    { name: "blank", enabled: true, override: " ", clothing: "cloth" },
  ]) {
    for (const id of cardIds)
      await characters.update(id, {
        extensions: { imageAppearanceEnabled: scenario.enabled, imageAppearance: scenario.override },
      });
    await characters.updatePersona(
      macroPersona.id,
      personaWriteFromEncoded({
        imageAppearanceEnabled: scenario.enabled ? "true" : "false",
        ...(scenario.name === "blank"
          ? { imageAppearance: " " }
          : { imageAppearance: "{{setvar::coat::golden silk}}{{user}} wears {{getvar::coat}} robes" }),
      }),
    );
    const beforeCards = await Promise.all(cardIds.map((id) => characters.getById(id)));
    const beforePersona = await characters.getPersona(macroPersona.id);
    for (const { chat, coat } of scopedChats) {
      const beforeChat = await chats.getById(chat.id);
      const payload = {
        ...macroPayload,
        chatId: chat.id,
        illustration: {
          prompt: "Macro Mari meets Aster and Boreal beside a marble fountain in a quiet sunlit garden.",
          characters: ["Macro Mari", "Aster", "Boreal"],
          slug: `scoped-${scenario.name}`,
        },
      };
      const count = imagePrompts.length;
      const preview = await app.inject({ method: "POST", url: "/api/game/generate-assets/preview", payload });
      assert.equal(preview.statusCode, 200, preview.body);
      assert.equal(imagePrompts.length, count, "scoped preview makes no image call");
      const generated = await app.inject({ method: "POST", url: "/api/game/generate-assets", payload });
      assert.equal(generated.statusCode, 200, generated.body);
      assert.equal(imagePrompts.length, count + 1, "one scoped image request is dispatched");
      const previewPrompt = preview.json().items[0].prompt as string;
      assert.ok(imagePrompts.at(-1)!.startsWith(previewPrompt), "scoped preview matches actual dispatch");
      for (const prompt of [previewPrompt, imagePrompts.at(-1)!]) {
        for (const name of ["Aster", "Boreal"])
          assert.ok(
            prompt.includes(`${name} wears ${coat} ${scenario.clothing} beside Macro Mari (roster Aster, Boreal)`),
            `${scenario.name}: ${name} has its own owner and chat scope: ${prompt}`,
          );
        assert.ok(
          prompt.includes(
            scenario.name === "override" ? "Macro Mari wears golden silk robes" : `Macro Mari wears a ${coat} cloak`,
          ),
          `${scenario.name}: selected persona appearance resolves`,
        );
        assert.doesNotMatch(prompt, /\{\{/u, "no macro syntax reaches image generation");
        assert.ok(
          !prompt.includes(coat === "emerald velvet" ? "cobalt linen" : "emerald velvet"),
          "another chat's variables do not leak",
        );
      }
      const afterChat = await chats.getById(chat.id);
      assert.deepEqual(
        JSON.parse(afterChat!.metadata).macroVariables,
        JSON.parse(beforeChat!.metadata).macroVariables,
        "appearance resolution never saves local macro writes",
      );
    }
    assert.deepEqual(
      await Promise.all(cardIds.map((id) => characters.getById(id))),
      beforeCards,
      "preview and generation do not rewrite character cards",
    );
    assert.deepEqual(
      await characters.getPersona(macroPersona.id),
      beforePersona,
      "preview and generation do not rewrite the persona",
    );
  }

  // A nested card field can contain a grouped block: it still describes only this owner.
  for (let index = 0; index < cardIds.length; index += 1) {
    await characters.update(cardIds[index]!, {
      description: index === 0 ? "ASTER_ONLY" : "BOREAL_ONLY",
      extensions: {
        appearance: "[\n{{char}} wears {{description}} insignia\n]",
        imageAppearanceEnabled: true,
        imageAppearance: "{{appearance}} beside {{user}} with roster {{characters}}",
      },
    });
  }
  const groupedPayload = {
    ...macroPayload,
    chatId: scopedChats[0]!.chat.id,
    illustration: {
      prompt: "Aster and Boreal wait beside a marble fountain in a quiet sunlit garden.",
      characters: ["Aster", "Boreal"],
      slug: "grouped-owner-appearances",
    },
  };
  const groupedPreview = await app.inject({
    method: "POST",
    url: "/api/game/generate-assets/preview",
    payload: groupedPayload,
  });
  assert.equal(groupedPreview.statusCode, 200, groupedPreview.body);
  const groupedGenerated = await app.inject({
    method: "POST",
    url: "/api/game/generate-assets",
    payload: groupedPayload,
  });
  assert.equal(groupedGenerated.statusCode, 200, groupedGenerated.body);
  for (const prompt of [groupedPreview.json().items[0].prompt as string, imagePrompts.at(-1)!]) {
    for (const [name, own, other] of [
      ["Aster", "ASTER_ONLY", "BOREAL_ONLY"],
      ["Boreal", "BOREAL_ONLY", "ASTER_ONLY"],
    ]) {
      const line = prompt.split("\n").find((part) => part.startsWith(`${name}'s Appearance:`));
      assert.ok(line?.includes(`${name} wears ${own}`), `${name}: grouped field keeps its owner`);
      assert.ok(!line?.includes(other), `${name}: another owner's traits must not leak`);
      assert.ok(line?.includes("roster Aster, Boreal"), `${name}: scalar roster stays complete`);
    }
  }

  // Capture the real storyboard planner request, not only its final image preview.
  replaceBuiltInAgentDefinitions([
    {
      id: "storyboard",
      name: "Storyboard",
      description: "Local planner fixture",
      phase: "post_processing",
      enabledByDefault: false,
      category: "misc",
    },
  ]);
  const plannerConnection = await createConnectionsStorage(db).create({
    name: "Local storyboard planner",
    provider: "openai",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture-model",
    apiKey: "fixture",
  });
  await createAgentsStorage(db).create({
    type: "storyboard",
    name: "Storyboard",
    phase: "post_processing",
    connectionId: plannerConnection.id,
    settings: {
      imageConnectionId: connection.id,
      promptTemplates: [
        { id: "fixture-planner", name: "Fixture", promptTemplate: "Plan the supplied scene as a JSON storyboard." },
      ],
      illustrationPlannerTemplateIds: ["fixture-planner"],
    },
  });
  const storyboardChat = scopedChats[0]!.chat;
  await chats.patchMetadata(storyboardChat.id, {
    activeAgentIds: ["storyboard"],
    gameSceneConnectionId: plannerConnection.id,
    gameStoryboardUsePromptTemplate: false,
  });
  const narration = await chats.createMessage({
    chatId: storyboardChat.id,
    role: "assistant",
    content: "Macro Mari meets Aster and Boreal beside a marble fountain in a quiet sunlit garden.",
  });
  assert.ok(narration);
  for (const id of cardIds)
    await characters.update(id, {
      extensions: {
        appearance: "{{char}} wears {{coat}} cloth beside {{user}} on {{date.world_state}} at {{time.world_state}}",
      },
    });
  await characters.updatePersona(macroPersona.id, {
    persona: {
      appearance: "{{user}} wears a {{getvar::coat}} cloak on {{date.world_state}} at {{time.world_state}}",
    },
  });
  const states = createGameStateStorage(db);
  await states.create({
    chatId: storyboardChat.id,
    messageId: narration.id,
    swipeIndex: 0,
    date: "1480-03-04",
    time: "06:15",
    location: null,
    weather: null,
    temperature: null,
    presentCharacters: [],
    recentEvents: [],
    playerStats: null,
    personaStats: null,
    committed: true,
  });
  const newerNarration = await chats.createMessage({
    chatId: storyboardChat.id,
    role: "assistant",
    content: "A later scene, years after the garden meeting.",
  });
  assert.ok(newerNarration);
  await states.create({
    chatId: storyboardChat.id,
    messageId: newerNarration.id,
    swipeIndex: 0,
    date: "1600-12-25",
    time: "23:45",
    location: null,
    weather: null,
    temperature: null,
    presentCharacters: [],
    recentEvents: [],
    playerStats: null,
    personaStats: null,
    committed: true,
  });
  for (const enabled of [false, true]) {
    for (const id of cardIds)
      await characters.update(id, {
        extensions: {
          imageAppearanceEnabled: enabled,
          imageAppearance:
            "{{char}} wears {{getvar::coat}} armor beside {{user}} on {{date.world_state}} at {{time.world_state}}",
        },
      });
    await characters.updatePersona(
      macroPersona.id,
      personaWriteFromEncoded({
        imageAppearanceEnabled: enabled ? "true" : "false",
        imageAppearance:
          "{{setvar::coat::golden silk}}{{user}} wears {{getvar::coat}} robes on {{date.world_state}} at {{time.world_state}}",
      }),
    );
    const beforeStoryboardCards = await Promise.all(cardIds.map((id) => characters.getById(id)));
    const beforeStoryboardPersona = await characters.getPersona(macroPersona.id);
    const beforeStoryboardVariables = JSON.parse((await chats.getById(storyboardChat.id))!.metadata).macroVariables;
    const imageCount = imagePrompts.length;
    const plannerCount = plannerPrompts.length;
    const storyboard = await app.inject({
      method: "POST",
      url: "/api/game/storyboard/generate",
      payload: {
        chatId: storyboardChat.id,
        messageId: narration.id,
        keyframeCount: 1,
        generateVideos: false,
        previewOnly: true,
      },
    });
    assert.equal(storyboard.statusCode, 200, storyboard.body);
    assert.equal(
      storyboard.json().plannerWarning,
      null,
      "the fake planner returned a valid plan, without a hidden fallback",
    );
    assert.equal(plannerPrompts.length, plannerCount + 1, "the actual storyboard planner is called once");
    assert.equal(imagePrompts.length, imageCount, "storyboard planning preview generates no image");
    for (const expected of [
      `Aster wears emerald velvet ${enabled ? "armor" : "cloth"} beside Macro Mari on 1480-03-04 at 06:15`,
      `Boreal wears emerald velvet ${enabled ? "armor" : "cloth"} beside Macro Mari on 1480-03-04 at 06:15`,
      `Macro Mari wears ${enabled ? "golden silk robes" : "a emerald velvet cloak"} on 1480-03-04 at 06:15`,
    ])
      assert.ok(
        plannerPrompts.at(-1)!.includes(expected),
        `storyboard planner receives resolved appearance: ${expected}`,
      );
    assert.doesNotMatch(plannerPrompts.at(-1)!, /\{\{(?:getvar::coat|coat|char|user)\}\}/u);
    assert.doesNotMatch(
      plannerPrompts.at(-1)!,
      /1600-12-25|23:45|stale-default/u,
      "historical storyboard appearance must not borrow the latest scene's clock",
    );
    assert.deepEqual(await Promise.all(cardIds.map((id) => characters.getById(id))), beforeStoryboardCards);
    assert.deepEqual(await characters.getPersona(macroPersona.id), beforeStoryboardPersona);
    assert.deepEqual(
      JSON.parse((await chats.getById(storyboardChat.id))!.metadata).macroVariables,
      beforeStoryboardVariables,
    );
  }
  assert.deepEqual(providerErrors, []);

  // #8396: details from the reported tracker appearance must survive every style profile.
  const reportedNpc = {
    name: "Yunyun Lian",
    appearance: "5’2”, fluffy pink bunny ears, light pink hair, blue eyes, curvy figure.",
    outfit: "Knight Corps uniform",
  };
  for (const profile of DEFAULT_IMAGE_STYLE_PROFILES) {
    const compiled = compileImagePrompt({
      kind: "portrait",
      prompt: buildTrackerPortraitPrompt(reportedNpc, true),
      styleProfiles: { defaultProfileId: profile.id, profiles: DEFAULT_IMAGE_STYLE_PROFILES },
      styleProfileId: profile.id,
    });
    for (const detail of ["5’2”", "fluffy pink bunny ears", "light pink hair", "blue eyes", "curvy figure"]) {
      assert.ok(compiled.prompt.includes(detail), `${profile.id}: missing reported detail ${detail}`);
    }
    assert.ok(compiled.prompt.includes(reportedNpc.outfit), `${profile.id}: missing the outfit`);
  }
  const longNpc = {
    name: "Long Portrait",
    appearance: `${Array.from({ length: 700 }, (_, i) => `distinctive embroidered marking ${i}`).join(", ")}, opal antlers`,
    outfit: `${Array.from({ length: 80 }, (_, i) => `layer ${i} has its own geometric stitching`).join(". ")}. Brass anklets`,
  };
  const longPortrait = buildTrackerPortraitPrompt(longNpc, true);
  assert.ok(longNpc.appearance.length > 20_000, "exercise the former tracker request field limit too");
  assert.ok(longPortrait.includes(longNpc.appearance), "the complete appearance survives prompt assembly");
  assert.ok(longPortrait.includes(longNpc.outfit), "the complete outfit survives prompt assembly");
  assert.ok(longPortrait.includes("Brass anklets"), "the last outfit detail survives prompt assembly");
  for (const profile of DEFAULT_IMAGE_STYLE_PROFILES) {
    const compiled = compileImagePrompt({
      kind: "portrait",
      prompt: longPortrait,
      styleProfiles: { defaultProfileId: profile.id, profiles: DEFAULT_IMAGE_STYLE_PROFILES },
      styleProfileId: profile.id,
    });
    for (const detail of ["marking 0", "marking 350", "marking 699", "opal antlers", "layer 79", "Brass anklets"]) {
      assert.ok(compiled.prompt.includes(detail), `${profile.id}: missing long-prompt detail ${detail}`);
    }
  }

  // #7419: the tracker's outfit is included only when requested, for every style profile.
  const npc = {
    name: "Brannoc",
    appearance: "Short man with a messy brown beard and grey eyes.",
    outfit: "a simple red tunic",
  };
  const lookOnly = buildTrackerPortraitPrompt(npc, false);
  const lookAndOutfit = buildTrackerPortraitPrompt(npc, true);
  assert.ok(!lookOnly.includes("tunic"), "Look leaves the outfit out");
  assert.equal(buildTrackerPortraitPrompt({ ...npc, outfit: null }, true), lookOnly, "no outfit adds nothing");
  assert.equal(buildTrackerPortraitPrompt({ ...npc, outfit: "  " }, true), lookOnly, "a blank outfit adds nothing");
  // Tracker fields are raw model output; a list instead of text must not stop the portrait.
  assert.equal(buildTrackerPortraitPrompt({ ...npc, outfit: ["red tunic"] }, true), lookOnly, "a non-text outfit");
  // Every sentence of a layered outfit survives style compilation.
  const layeredOutfit = buildTrackerPortraitPrompt(
    { ...npc, outfit: "Barefoot. Loose linen trousers and a sleeveless grey vest!" },
    true,
  );
  for (const profile of DEFAULT_IMAGE_STYLE_PROFILES) {
    const compile = (prompt: string) =>
      compileImagePrompt({
        kind: "portrait",
        prompt,
        styleProfiles: { defaultProfileId: profile.id, profiles: DEFAULT_IMAGE_STYLE_PROFILES },
        styleProfileId: profile.id,
      }).prompt;
    assert.match(compile(lookAndOutfit), /simple red tunic/, `${profile.id}: the outfit reaches the image prompt`);
    assert.match(compile(lookAndOutfit), /brown beard/, `${profile.id}: so does the look`);
    assert.doesNotMatch(compile(lookOnly), /tunic/, `${profile.id}: Look stays without the outfit`);
    assert.match(compile(layeredOutfit), /Barefoot/, `${profile.id}: the first outfit sentence`);
    assert.match(compile(layeredOutfit), /linen trousers.*grey vest/, `${profile.id}: and the next one`);
  }

  // The portrait buttons: the route needs the tracker's image connection, sends the chosen prompt,
  // and keeps the old portrait when the image service fails.
  const trackerChat = await chats.create({ name: "Tracker portraits", mode: "roleplay", characterIds: [] });
  assert.ok(trackerChat);
  const portraitUrl = `/api/avatars/npc/${trackerChat.id}/generate`;
  const noConnection = await app.inject({ method: "POST", url: portraitUrl, payload: { ...npc, includeOutfit: true } });
  assert.equal(noConnection.statusCode, 400, noConnection.body);
  await createAgentsStorage(db).create({
    type: "character-tracker",
    name: "Character Tracker",
    phase: "post_processing",
    settings: { imageConnectionId: connection.id },
  });
  for (const profile of DEFAULT_IMAGE_STYLE_PROFILES) {
    await chats.patchMetadata(trackerChat.id, { imageStyleProfileId: profile.id });
    for (const character of [reportedNpc, longNpc]) {
      const generated = await app.inject({
        method: "POST",
        url: portraitUrl,
        payload: { ...character, includeOutfit: true },
      });
      assert.equal(generated.statusCode, 200, `${profile.id}: ${generated.body}`);
      const sent = imagePrompts.at(-1)!;
      for (const field of [character.appearance, character.outfit]) {
        // Tag grammar replaces terminal sentence punctuation with its list separator.
        assert.ok(
          sent.includes(field.replace(/[.!?]+$/u, "")),
          `${profile.id}: the provider receives the complete tracker field`,
        );
      }
    }
  }
  for (const includeOutfit of [false, true]) {
    const callsBefore = imagePrompts.length;
    const generated = await app.inject({ method: "POST", url: portraitUrl, payload: { ...npc, includeOutfit } });
    assert.equal(generated.statusCode, 200, generated.body);
    assert.match(
      generated.json().avatarPath,
      new RegExp(`^/api/avatars/npc/${trackerChat.id}/brannoc\\.png\\?v=\\d+$`),
    );
    assert.equal(imagePrompts.length, callsBefore + 1, "one image reaches the provider");
    assert.match(imagePrompts.at(-1)!, /brown beard/);
    assert.equal(imagePrompts.at(-1)!.includes("simple red tunic"), includeOutfit, `includeOutfit=${includeOutfit}`);
  }
  const portraitFile = join(store.dir, "avatars", "npc", trackerChat.id, "brannoc.png");
  writeFileSync(portraitFile, "old portrait");
  failImages = true;
  const failed = await app.inject({ method: "POST", url: portraitUrl, payload: { ...npc, includeOutfit: true } });
  failImages = false;
  assert.equal(failed.statusCode, 502, failed.body);
  assert.doesNotMatch(failed.body, /Image service down/, "the provider's own error text stays in the server log");
  assert.equal(readFileSync(portraitFile, "utf8"), "old portrait", "a failed portrait keeps the old one");

  // While a portrait is being made, a second request for it is refused (no second paid image),
  // and a portrait the user uploads meanwhile is kept, not overwritten when the first one arrives.
  let releaseImage = () => {};
  const imageReached = new Promise<void>((reached) => {
    holdImages = { reached, released: new Promise<void>((release) => (releaseImage = release)) };
  });
  // inject() only sends once awaited, so start it now.
  const pending = Promise.resolve(
    app.inject({ method: "POST", url: portraitUrl, payload: { ...npc, includeOutfit: true } }),
  );
  await imageReached;
  const callsWhileBusy = imagePrompts.length;
  const busy = await app.inject({ method: "POST", url: portraitUrl, payload: { ...npc, includeOutfit: false } });
  assert.equal(busy.statusCode, 409, busy.body);
  assert.equal(imagePrompts.length, callsWhileBusy, "the refused request never reaches the provider");
  const uploadedPng = Buffer.concat([Buffer.from(png, "base64"), Buffer.from("user upload")]);
  const upload = await app.inject({
    method: "POST",
    url: `/api/avatars/npc/${trackerChat.id}`,
    payload: { name: npc.name, avatar: `data:image/png;base64,${uploadedPng.toString("base64")}` },
  });
  assert.equal(upload.statusCode, 200, upload.body);
  // The header is now sliced instead of matched, so pin the two answers that differ from the replaced
  // `/^data:image\/([\w.+-]+);base64,(.+)$/`: its marker was case-sensitive, and `.` also excluded U+2028/U+2029.
  for (const [avatar, expected, why] of [
    [`data:image/png;BASE64,${uploadedPng.toString("base64")}`, 400, ";BASE64 is not the marker the pattern accepted"],
    [
      `data:image/png;base64,${uploadedPng.toString("base64").slice(0, 8)}${String.fromCharCode(0x2028)}tail`,
      400,
      "U+2028 is a line terminator",
    ],
    [`data:image/png;base64,${uploadedPng.toString("base64")}`, 200, "a plain data URL still saves"],
  ] as const) {
    const answer = await app.inject({
      method: "POST",
      url: `/api/avatars/npc/${trackerChat.id}`,
      payload: { name: npc.name, avatar },
    });
    assert.equal(answer.statusCode, expected, `${why}: ${answer.body}`);
  }
  releaseImage();
  const late = await pending;
  assert.equal(late.statusCode, 409, late.body);
  assert.ok(readFileSync(portraitFile).equals(uploadedPng), "the upload made meanwhile is kept");
  const afterwards = await app.inject({ method: "POST", url: portraitUrl, payload: { ...npc, includeOutfit: true } });
  assert.equal(afterwards.statusCode, 200, afterwards.body);
  assert.ok(readFileSync(portraitFile).equals(Buffer.from(png, "base64")), "a later portrait replaces it again");

  // Card-backed tracker scene portraits: override tags verbatim + tracker Look + optional Outfit,
  // unique per-scene filenames, concurrent 409 lock, and the off-by-default reference image toggle.
  const avatarsDir = join(store.dir, "avatars");
  mkdirSync(avatarsDir, { recursive: true });
  writeFileSync(join(avatarsDir, "kitty-ref.png"), Buffer.from(png, "base64"));
  const kittyOverride = "kitty_pryde, 1girl, brown hair, ponytail, x-men";
  const kittyCard = await characters.create(
    characterDataSchema.parse({
      name: "Kitty Pryde",
      description: "Phasing mutant.",
      extensions: {
        appearance: "Old card prose that override replaces.",
        imageAppearanceEnabled: true,
        imageAppearance: kittyOverride,
      },
    }),
    "/api/avatars/file/kitty-ref.png",
  );
  assert.ok(kittyCard);
  const trackerAgent = await createAgentsStorage(db).getByType("character-tracker");
  assert.ok(trackerAgent);

  // Override ON: override tags verbatim + extra Look scene details, without falling back to card prose.
  const kittyOverrideWithLook = await app.inject({
    method: "POST",
    url: portraitUrl,
    payload: {
      characterId: kittyCard.id,
      name: "Kitty Pryde",
      appearance: "smudge of dirt on left cheek",
      outfit: "cream trousers, black sleeveless turtleneck",
      includeOutfit: true,
    },
  });
  assert.equal(kittyOverrideWithLook.statusCode, 200, kittyOverrideWithLook.body);
  const firstSceneUrl = kittyOverrideWithLook.json().avatarPath as string;
  assert.match(firstSceneUrl, new RegExp(`^/api/avatars/npc/${trackerChat.id}/scene-kitty-pryde-[a-f0-9]{8}\\.png$`));
  const firstScenePrompt = imagePrompts.at(-1)!;
  assert.ok(firstScenePrompt.includes(kittyOverride), "override tags survive verbatim");
  assert.ok(firstScenePrompt.includes("smudge of dirt on left cheek"), "extra tracker Look details survive");
  assert.ok(firstScenePrompt.includes("cream trousers, black sleeveless turtleneck"), "outfit included");
  assert.ok(!firstScenePrompt.includes("Old card prose"), "card prose stays excluded when override is on");

  // Override ON + empty Look + includeOutfit false: still keeps override and omits card prose and outfit.
  const kittyOverrideOnly = await app.inject({
    method: "POST",
    url: portraitUrl,
    payload: {
      characterId: kittyCard.id,
      name: "Kitty Pryde",
      appearance: null,
      outfit: "cream trousers, black sleeveless turtleneck",
      includeOutfit: false,
    },
  });
  assert.equal(kittyOverrideOnly.statusCode, 200, kittyOverrideOnly.body);
  const secondSceneUrl = kittyOverrideOnly.json().avatarPath as string;
  assert.match(secondSceneUrl, new RegExp(`^/api/avatars/npc/${trackerChat.id}/scene-kitty-pryde-[a-f0-9]{8}\\.png$`));
  assert.notEqual(secondSceneUrl, firstSceneUrl, "each card scene portrait writes a unique file");
  const firstDiskFile = join(store.dir, "avatars", "npc", trackerChat.id, firstSceneUrl.split("/").pop()!);
  const secondDiskFile = join(store.dir, "avatars", "npc", trackerChat.id, secondSceneUrl.split("/").pop()!);
  assert.ok(existsSync(firstDiskFile) && existsSync(secondDiskFile), "earlier scene portrait stays on disk");
  const secondScenePrompt = imagePrompts.at(-1)!;
  assert.ok(secondScenePrompt.includes(kittyOverride));
  assert.ok(!secondScenePrompt.includes("Old card prose"));
  assert.ok(!secondScenePrompt.includes("cream trousers"));

  // Concurrent card scene portrait request for the same character still returns 409.
  let releaseCardHold = () => {};
  const cardHoldReached = new Promise<void>((reached) => {
    holdImages = { reached, released: new Promise<void>((release) => (releaseCardHold = release)) };
  });
  const pendingCard = Promise.resolve(
    app.inject({
      method: "POST",
      url: portraitUrl,
      payload: { characterId: kittyCard.id, name: "Kitty Pryde", includeOutfit: true },
    }),
  );
  await cardHoldReached;
  const busyCard = await app.inject({
    method: "POST",
    url: portraitUrl,
    payload: { characterId: kittyCard.id, name: "Kitty Pryde", includeOutfit: false },
  });
  assert.equal(busyCard.statusCode, 409, busyCard.body);
  releaseCardHold();
  const settledCard = await pendingCard;
  assert.equal(settledCard.statusCode, 200, settledCard.body);

  // Missing card id returns 404 instead of falling back to NPC generation.
  const requestCountBeforeMissing = imageRequests.length;
  const missingCardResponse = await app.inject({
    method: "POST",
    url: portraitUrl,
    payload: { characterId: "missing-card-id", name: "Alice", includeOutfit: false },
  });
  assert.equal(missingCardResponse.statusCode, 404, missingCardResponse.body);
  assert.equal(imageRequests.length, requestCountBeforeMissing, "missing characterId makes no image call");

  // Override OFF: uses tracker Look, and falls back to card extensions.appearance when tracker Look is empty.
  const plainCard = await characters.create(
    characterDataSchema.parse({
      name: "Plain Card",
      extensions: { appearance: "Card appearance fallback", imageAppearanceEnabled: false },
    }),
  );
  assert.ok(plainCard);
  const withLook = await app.inject({
    method: "POST",
    url: portraitUrl,
    payload: { characterId: plainCard.id, name: "Plain Card", appearance: "Tracker look wins", includeOutfit: false },
  });
  assert.equal(withLook.statusCode, 200, withLook.body);
  assert.ok(imagePrompts.at(-1)!.includes("Tracker look wins"));
  assert.ok(!imagePrompts.at(-1)!.includes("Card appearance fallback"));

  const withFallback = await app.inject({
    method: "POST",
    url: portraitUrl,
    payload: { characterId: plainCard.id, name: "Plain Card", appearance: "  ", includeOutfit: false },
  });
  assert.equal(withFallback.statusCode, 200, withFallback.body);
  assert.ok(imagePrompts.at(-1)!.includes("Card appearance fallback"));

  // Reference image toggle (useCardReferenceInPortraits): off by default, sends reference when enabled.
  const xaiConn = await createConnectionsStorage(db).create({
    name: "xAI reference fixture",
    provider: "image_generation",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "grok-2-image",
    imageService: "xai",
    imageGenerationSource: "xai",
    apiKey: "fixture",
  });
  await createAgentsStorage(db).update(trackerAgent.id, { settings: { imageConnectionId: xaiConn.id } });
  const refOff = await app.inject({
    method: "POST",
    url: portraitUrl,
    payload: { characterId: kittyCard.id, name: "Kitty Pryde", includeOutfit: false },
  });
  assert.equal(refOff.statusCode, 200, refOff.body);
  assert.equal(imageRequests.at(-1)!.url, "/v1/images/generations");
  assert.equal(imageRequests.at(-1)!.hasReference, false, "reference stays off when toggle is disabled");

  await createAgentsStorage(db).update(trackerAgent.id, {
    settings: { imageConnectionId: xaiConn.id, useCardReferenceInPortraits: true },
  });
  expectedImageUrl = "/v1/images/edits";
  const refOn = await app
    .inject({
      method: "POST",
      url: portraitUrl,
      payload: { characterId: kittyCard.id, name: "Kitty Pryde", includeOutfit: false },
    })
    .finally(() => {
      expectedImageUrl = "/v1/images/generations";
    });
  assert.equal(refOn.statusCode, 200, refOn.body);
  assert.equal(imageRequests.at(-1)!.url, "/v1/images/edits");
  assert.equal(imageRequests.at(-1)!.hasReference, true, "card avatar reaches provider when toggle is on");
  assert.ok(imagePrompts.at(-1)!.includes("reference image of Kitty Pryde"), "reference likeness line included");

  // The game's image connection names xAI for its pictures with references (#12129): a scene or a storyboard frame with
  // Kitty goes there with her avatar, one with nobody stays, and the Gallery names whichever drew.
  await createConnectionsStorage(db).update(connection.id, { imageReferenceConnectionId: xaiConn.id });
  const gallery = createGalleryStorage(db);
  const sceneChat = await chats.create({ name: "Two connections", mode: "game", characterIds: [kittyCard.id] });
  assert.ok(sceneChat);
  await chats.patchMetadata(sceneChat.id, {
    enableSpriteGeneration: true,
    gameImageConnectionId: connection.id,
    gameImageDynamicPromptEnabled: false,
    activeAgentIds: ["storyboard"],
    gameSceneConnectionId: plannerConnection.id,
    gameStoryboardUsePromptTemplate: false,
  });
  const beat = await chats.createMessage({ chatId: sceneChat.id, role: "assistant", content: "Kitty Pryde waits." });
  assert.ok(beat);
  for (const [cast, url, drawnBy] of [
    [["Kitty Pryde"], "/v1/images/edits", xaiConn],
    [[], "/v1/images/generations", connection],
  ] as const) {
    const label = cast[0] ?? "nobody";
    const prompt = `${cast[0] ?? "A heron"} waits beside a still lake at dawn.`;
    chatCompletionContent = JSON.stringify({
      title: "Lake",
      keyframes: [{ title: "Lake", narrationBeat: prompt, imagePrompt: prompt, characters: cast }],
    });
    const payloads = {
      "generate-assets": {
        illustration: { prompt, characters: cast, slug: `two-connections-${cast.length}` },
        forceIllustration: true,
        useAvatarReferences: true,
        queueImageGenerationRequests: false,
      },
      "storyboard/generate": { messageId: beat.id, keyframeCount: 1, generateVideos: false },
    };
    for (const [route, payload] of Object.entries(payloads)) {
      const known = new Set((await gallery.listByChatId(sceneChat.id)).map((row) => row.id));
      const findNew = async () => (await gallery.listByChatId(sceneChat.id)).find((row) => !known.has(row.id));
      expectedImageUrl = url;
      const drawn = await app.inject({
        method: "POST",
        url: `/api/game/${route}`,
        payload: { chatId: sceneChat.id, ...payload },
      });
      assert.equal(drawn.statusCode, 200, drawn.body);
      // A storyboard answers first and draws its frames afterwards.
      const deadline = Date.now() + 10_000;
      while (!(await findNew()) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 25));
      const row = await findNew();
      assert.ok(row, `${route}, ${label}: the picture is saved`);
      assert.deepEqual([imageRequests.at(-1)!.url, imageRequests.at(-1)!.hasReference], [url, cast.length > 0], route);
      assert.equal(row.model, drawnBy.model, `${route}, ${label}`);
      assert.equal(parseChatImageGenerationRecord(row.generation)?.connectionId, drawnBy.id, `${route}, ${label}`);
    }
  }
  chatCompletionContent = null;
  expectedImageUrl = "/v1/images/generations";
  await createConnectionsStorage(db).update(connection.id, { imageReferenceConnectionId: null });

  // Upload with scenePortrait: true writes distinct immutable filenames.
  const upload1 = await app.inject({
    method: "POST",
    url: `/api/avatars/npc/${trackerChat.id}`,
    payload: { name: "Kitty Pryde", avatar: `data:image/png;base64,${png}`, scenePortrait: true },
  });
  const upload2 = await app.inject({
    method: "POST",
    url: `/api/avatars/npc/${trackerChat.id}`,
    payload: { name: "Kitty Pryde", avatar: `data:image/png;base64,${png}`, scenePortrait: true },
  });
  assert.equal(upload1.statusCode, 200, upload1.body);
  assert.equal(upload2.statusCode, 200, upload2.body);
  const upload1Url = upload1.json().avatarPath as string;
  const upload2Url = upload2.json().avatarPath as string;
  assert.match(upload1Url, new RegExp(`^/api/avatars/npc/${trackerChat.id}/scene-kitty-pryde-[a-f0-9]{8}\\.png$`));
  assert.notEqual(upload1Url, upload2Url);

  // Optional AI portrait prompt rewriter (#9748): settings resolution, message construction,
  // cleaning, Illustrator->AgentDefault->Chat->Main fallback priority, and route execution.
  assert.deepEqual(resolveTrackerPortraitRewriteSettings(null), {
    enabled: false,
    prompt: DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
  });
  assert.deepEqual(
    resolveTrackerPortraitRewriteSettings({ rewritePortraitPrompts: true, portraitRewritePrompt: "  " }),
    {
      enabled: true,
      prompt: DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
    },
  );
  assert.deepEqual(
    resolveTrackerPortraitRewriteSettings({
      rewritePortraitPrompts: true,
      portraitRewritePrompt: "  Custom prompt line  ",
    }),
    { enabled: true, prompt: "Custom prompt line" },
  );
  assert.equal(isCustomTrackerPortraitRewritePrompt(` ${DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT}\n`), false);
  assert.equal(isCustomTrackerPortraitRewritePrompt("Custom prompt line"), true);
  assert.equal(shouldShowTrackerPortraitRewriteEditor({ enabled: true, editing: false, prompt: "" }), true);
  assert.equal(
    shouldShowTrackerPortraitRewriteEditor({
      enabled: false,
      editing: false,
      prompt: DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
    }),
    false,
  );
  assert.deepEqual(
    serializeTrackerPortraitRewriteSettings({
      enabled: false,
      prompt: DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
    }),
    {},
  );
  assert.deepEqual(
    trackerPortraitRewriteOption(
      { rewritePortraitPrompts: true, portraitRewritePrompt: "Custom" },
      { illustratorPromptConnectionId: "ill-prompt-1" },
      "chat-conn-1",
    ),
    {
      enabled: true,
      prompt: "Custom",
      chatConnectionId: "chat-conn-1",
      illustratorPromptConnectionId: "ill-prompt-1",
    },
  );

  const builtWithOutfit = buildTrackerPortraitRewriteMessages({
    systemPrompt: DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
    character: {
      name: "Kitty Pryde",
      imageAppearance: "kitty pryde, 1girl, brown hair, smile",
      appearance: "fair skin, single silver hoop earring",
      mood: "flustered",
      outfit: "cream trousers, sleeveless black turtleneck bodysuit",
    },
    includeOutfit: true,
    promptMode: "hybrid",
    portraitTags: "solo, portrait, upper body, looking at viewer",
    imagePromptInstructions: "Prefer painterly brushwork over glossy shading.",
  });
  assert.equal(builtWithOutfit.preferTags, true);
  assert.ok(builtWithOutfit.messages[0]!.content.includes("<image_prompting_instructions>"));
  assert.ok(builtWithOutfit.messages[0]!.content.includes("Prefer painterly brushwork"));
  const payloadWithOutfit = JSON.parse(builtWithOutfit.messages[1]!.content) as Record<string, unknown>;
  assert.equal(payloadWithOutfit.mood, "flustered");
  assert.equal(payloadWithOutfit.outfit, "cream trousers, sleeveless black turtleneck bodysuit");
  assert.equal(payloadWithOutfit.portraitTags, "solo, portrait, upper body, looking at viewer");

  const builtLookOnly = buildTrackerPortraitRewriteMessages({
    systemPrompt: "Rewrite concisely.",
    character: {
      name: "Brannoc",
      appearance: "short beard",
      outfit: "red tunic",
      mood: "guarded",
    },
    includeOutfit: false,
    promptMode: "natural",
    portraitTags: "",
  });
  assert.equal(builtLookOnly.preferTags, false);
  const payloadLookOnly = JSON.parse(builtLookOnly.messages[1]!.content) as Record<string, unknown>;
  assert.equal("outfit" in payloadLookOnly, false, "outfit stays omitted when includeOutfit is false");
  assert.equal(payloadLookOnly.mood, "guarded");

  assert.equal(
    cleanRewrittenTrackerPortraitPrompt('```\n"kitty pryde, 1girl,\nflustered, sleeveless black turtleneck,"\n```', {
      promptMode: "hybrid",
      preferTags: true,
    }),
    "kitty pryde, 1girl, flustered, sleeveless black turtleneck",
  );
  assert.equal(
    cleanRewrittenTrackerPortraitPrompt("Prefer painterly brushwork over glossy shading.", {
      imagePromptInstructions: "Prefer painterly brushwork over glossy shading.",
      promptMode: "hybrid",
      preferTags: false,
    }),
    "",
  );

  // Connection resolution skips image/video and unavailable sidecar connections in priority order.
  const connStoreRecords = new Map([
    [
      "img-conn",
      {
        id: "img-conn",
        provider: "image_generation",
        model: "dall-e-3",
        baseUrl: "http://example.invalid",
        apiKey: "k",
      },
    ],
    [
      "ill-conn",
      {
        id: "ill-conn",
        provider: "openai_compatible",
        model: "ill-model",
        baseUrl: "http://example.invalid/v1",
        apiKey: "k",
      },
    ],
    [
      "agent-def",
      {
        id: "agent-def",
        provider: "openai_compatible",
        model: "def-model",
        baseUrl: "http://example.invalid/v1",
        apiKey: "k",
      },
    ],
    [
      "chat-conn",
      {
        id: "chat-conn",
        provider: "openai_compatible",
        model: "chat-model",
        baseUrl: "http://example.invalid/v1",
        apiKey: "k",
      },
    ],
    [
      "main-def",
      {
        id: "main-def",
        provider: "openai_compatible",
        model: "main-model",
        baseUrl: "http://example.invalid/v1",
        apiKey: "k",
      },
    ],
  ]);
  const testConnStore = {
    getWithKey: async (id: string) => connStoreRecords.get(id) ?? null,
    getDefault: async () => connStoreRecords.get("main-def") ?? null,
    getFallbackForAgents: async () => null,
  };
  assert.equal(
    (
      await resolveTrackerPortraitRewriteConnection({
        connections: testConnStore,
        illustratorPromptConnectionId: "img-conn",
        illustratorConnectionId: "ill-conn",
        defaultAgentConnectionId: "agent-def",
        chatConnectionId: "chat-conn",
        localSidecarAvailable: false,
      })
    )?.model,
    "ill-model",
    "skips image connection and picks Illustrator LLM",
  );
  assert.equal(
    (
      await resolveTrackerPortraitRewriteConnection({
        connections: testConnStore,
        illustratorConnectionId: LOCAL_SIDECAR_CONNECTION_ID,
        defaultAgentConnectionId: "agent-def",
        chatConnectionId: "chat-conn",
        localSidecarAvailable: false,
      })
    )?.model,
    "def-model",
    "skips unavailable local sidecar and falls back to Agents default",
  );
  assert.equal(
    (
      await resolveTrackerPortraitRewriteConnection({
        connections: testConnStore,
        illustratorConnectionId: null,
        defaultAgentConnectionId: null,
        chatConnectionId: null,
        localSidecarAvailable: false,
      })
    )?.model,
    "main-model",
    "falls back through chat connection to Main default",
  );
  assert.equal(
    (
      await resolveTrackerPortraitRewriteConnection({
        connections: testConnStore,
        illustratorConnectionId: null,
        defaultAgentConnectionId: null,
        chatConnectionId: "deleted-chat-conn",
        localSidecarAvailable: false,
      })
    )?.model,
    "main-model",
    "falls back from an unavailable or deleted chat connection to Main default",
  );
  assert.equal(
    await resolveTrackerPortraitRewriteConnection({
      connections: {
        getWithKey: async (id: string) => (id === "img-conn" ? connStoreRecords.get("img-conn")! : null),
        getDefault: async () => null,
        getFallbackForAgents: async () => null,
      },
      illustratorConnectionId: "img-conn",
      chatConnectionId: "missing",
      localSidecarAvailable: false,
    }),
    null,
    "returns null cleanly when no text connection exists",
  );

  // Utility sidecar slot: uses utility entry when serving "illustrator", skips to next candidate otherwise.
  let utilityProviderCalls = 0;
  const fakeUtilityEntry = {
    connectionId: "utility-sidecar:illustrator",
    provider: {
      chatComplete: async () => {
        utilityProviderCalls += 1;
        return { content: "utility_rewritten_prompt", finishReason: "stop" };
      },
    } as never,
    model: "utility-sidecar",
    customParameters: {},
    temperature: 0,
    enabledParameters: { temperature: true },
    suppressModelParameters: false,
    maxOutputTokens: null,
    maxParallelJobs: 1,
    enableCaching: false,
    anthropicExtendedCacheTtl: false,
    cachingAtDepth: 5,
  };
  const utilityFromIllustrator = await resolveTrackerPortraitRewriteConnection({
    connections: testConnStore,
    illustratorConnectionId: UTILITY_SIDECAR_CONNECTION_ID,
    defaultAgentConnectionId: "agent-def",
    chatConnectionId: "chat-conn",
    localSidecarAvailable: false,
    resolveUtilitySidecarEntry: async (agentType) => (agentType === "illustrator" ? fakeUtilityEntry : null),
  });
  assert.equal(utilityFromIllustrator?.connectionId, "utility-sidecar:illustrator");
  assert.equal(utilityFromIllustrator?.model, "utility-sidecar");
  const utilityCallResult = await utilityFromIllustrator!.provider.chatComplete(
    [{ role: "user", content: "test" }],
    utilityFromIllustrator!.resolveCallOptions([{ role: "user", content: "test" }]),
  );
  assert.equal(utilityCallResult.content, "utility_rewritten_prompt");
  assert.equal(utilityProviderCalls, 1);

  const utilityFromPerChatOverride = await resolveTrackerPortraitRewriteConnection({
    connections: testConnStore,
    illustratorPromptConnectionId: UTILITY_SIDECAR_CONNECTION_ID,
    illustratorConnectionId: "ill-conn",
    defaultAgentConnectionId: "agent-def",
    chatConnectionId: "chat-conn",
    localSidecarAvailable: false,
    resolveUtilitySidecarEntry: async (agentType) => (agentType === "illustrator" ? fakeUtilityEntry : null),
  });
  assert.equal(utilityFromPerChatOverride?.connectionId, "utility-sidecar:illustrator");

  const utilitySkippedWhenOtherAgentServed = await resolveTrackerPortraitRewriteConnection({
    connections: testConnStore,
    illustratorConnectionId: UTILITY_SIDECAR_CONNECTION_ID,
    defaultAgentConnectionId: "agent-def",
    chatConnectionId: "chat-conn",
    localSidecarAvailable: false,
    resolveUtilitySidecarEntry: async (agentType) => (agentType === "lorebook-keeper" ? fakeUtilityEntry : null),
  });
  assert.equal(
    utilitySkippedWhenOtherAgentServed?.model,
    "def-model",
    "unserved utility slot skips cleanly to Agents default",
  );

  assert.equal(isFailedTrackerPortraitRewriteFinishReason("error"), true);
  assert.equal(isFailedTrackerPortraitRewriteFinishReason("abort"), true);
  assert.equal(isFailedTrackerPortraitRewriteFinishReason("stop"), false);
  assert.equal(isFailedTrackerPortraitRewriteFinishReason(undefined), false);

  const mockRewriteInput = {
    db: {} as never,
    systemPrompt: DEFAULT_TRACKER_PORTRAIT_REWRITE_PROMPT,
    character: {
      name: "Kitty Pryde",
      imageAppearance: "kitty pryde, 1girl, brown hair",
    },
    includeOutfit: false,
    promptMode: "danbooru" as const,
  };
  const makeMockRuntime = (content: string, finishReason: string) => ({
    ...fakeUtilityEntry,
    provider: {
      chatComplete: async () => ({ content, finishReason }),
    } as never,
    resolveCallOptions: () => ({ model: "utility-sidecar", maxTokens: 320 }),
  });
  assert.equal(
    await rewriteTrackerPortraitPrompt({
      ...mockRewriteInput,
      runtime: makeMockRuntime("partial_output_before_error", "error") as never,
    }),
    null,
    "error finishReason rejects non-empty partial rewrite text so direct prompt fallback runs",
  );
  assert.equal(
    await rewriteTrackerPortraitPrompt({
      ...mockRewriteInput,
      runtime: makeMockRuntime("partial_output_before_abort", "abort") as never,
    }),
    null,
    "abort finishReason rejects non-empty partial rewrite text so direct prompt fallback runs",
  );
  assert.equal(
    await rewriteTrackerPortraitPrompt({
      ...mockRewriteInput,
      runtime: makeMockRuntime("1girl, brown hair, portrait", "stop") as never,
    }),
    "1girl, brown hair, portrait",
    "stop finishReason accepts cleaned rewrite text",
  );

  // Route E2E with rewrite ON: sends Illustrator LLM rewrite to image backend without hardcoded tail,
  // forwarding Mood, custom system prompt, and fallback on chat completion error.
  const illustratorTextConn = await createConnectionsStorage(db).create({
    name: "Illustrator text fixture",
    provider: "openai_compatible",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "test-rewriter",
    apiKey: "fixture",
  });
  await createAgentsStorage(db).create({
    type: "illustrator",
    name: "Illustrator",
    phase: "post_processing",
    connectionId: illustratorTextConn.id,
    settings: {},
  });
  await chats.patchMetadata(trackerChat.id, { imageStyleProfileId: "auto" });
  await createAgentsStorage(db).update(trackerAgent.id, {
    settings: { imageConnectionId: connection.id },
  });

  // Toggle OFF makes no chat completion request even though Illustrator LLM exists.
  const llmCallsBeforeOff = chatCompletionRequests.length;
  const rewriteOffRes = await app.inject({
    method: "POST",
    url: portraitUrl,
    payload: {
      characterId: kittyCard.id,
      name: "Kitty Pryde",
      appearance: "fair skin, earring",
      mood: "flustered",
      outfit: "cream trousers, sleeveless black turtleneck",
      includeOutfit: true,
    },
  });
  assert.equal(rewriteOffRes.statusCode, 200, rewriteOffRes.body);
  assert.equal(chatCompletionRequests.length, llmCallsBeforeOff, "rewriter stays idle when toggle is off");
  assert.match(imagePrompts.at(-1)!, /Character portrait, head and shoulders, detailed face, high quality/);

  // Toggle ON with custom prompt uses rewritten output and omits hardcoded tail.
  await createAgentsStorage(db).update(trackerAgent.id, {
    settings: {
      imageConnectionId: connection.id,
      rewritePortraitPrompts: true,
      portraitRewritePrompt: "Custom system instruction for portrait tags.",
    },
  });
  chatCompletionContent = "kitty_pryde, 1girl, brown hair, flustered, sleeveless black turtleneck";
  const rewriteOnRes = await app
    .inject({
      method: "POST",
      url: portraitUrl,
      payload: {
        characterId: kittyCard.id,
        name: "Kitty Pryde",
        appearance: "flushed cheeks, earring",
        mood: "flustered",
        outfit: "cream trousers, sleeveless black turtleneck",
        includeOutfit: true,
      },
    })
    .finally(() => {
      chatCompletionContent = null;
    });
  assert.equal(rewriteOnRes.statusCode, 200, rewriteOnRes.body);
  assert.equal(chatCompletionRequests.length, llmCallsBeforeOff + 1, "one rewriter LLM request ran");
  const sentLlmMessages = chatCompletionRequests.at(-1)!.messages;
  assert.ok(sentLlmMessages[0]!.content.includes("Custom system instruction for portrait tags."));
  const sentUserJson = JSON.parse(sentLlmMessages[1]!.content) as Record<string, unknown>;
  assert.equal(sentUserJson.imageAppearance, kittyOverride);
  assert.equal(sentUserJson.mood, "flustered");
  assert.equal(sentUserJson.outfit, "cream trousers, sleeveless black turtleneck");
  const rewrittenImagePrompt = imagePrompts.at(-1)!;
  assert.ok(rewrittenImagePrompt.includes("kitty_pryde, 1girl, brown hair, flustered, sleeveless black turtleneck"));
  assert.doesNotMatch(
    rewrittenImagePrompt,
    /Character portrait, head and shoulders, detailed face, high quality/,
    "rewritten prompt omits hardcoded head-and-shoulders tail",
  );
  assert.doesNotMatch(rewrittenImagePrompt, /cream trousers/, "rewriter filtered lower-body garments");

  // Rewriter failure falls back cleanly to buildTrackerPortraitPrompt and still saves the portrait.
  failChatCompletions = true;
  const rewriteFallbackRes = await app
    .inject({
      method: "POST",
      url: portraitUrl,
      payload: {
        characterId: kittyCard.id,
        name: "Kitty Pryde",
        appearance: "flushed cheeks",
        mood: "flustered",
        outfit: "cream trousers, sleeveless black turtleneck",
        includeOutfit: true,
      },
    })
    .finally(() => {
      failChatCompletions = false;
    });
  assert.equal(rewriteFallbackRes.statusCode, 200, rewriteFallbackRes.body);
  assert.match(
    imagePrompts.at(-1)!,
    /Character portrait, head and shoulders, detailed face, high quality/,
    "LLM failure falls back to direct prompt",
  );

  // Even a throwing custom rewriter falls back cleanly to buildTrackerPortraitPrompt instead of aborting portrait generation.
  const thrownFallbackUrl = await generateTrackerPortrait({
    db,
    connectionId: connection.id,
    chatId: trackerChat.id,
    styleProfileId: "auto",
    character: { name: "Throwing Fallback", appearance: "hazel eyes", outfit: "wool coat" },
    includeOutfit: true,
    rewritePrompt: { enabled: true },
    rewriteFn: async () => {
      throw new Error("Injected rewriter failure");
    },
  });
  assert.match(thrownFallbackUrl, new RegExp(`^/api/avatars/npc/${trackerChat.id}/throwing-fallback\\.png$`));
  assert.match(imagePrompts.at(-1)!, /hazel eyes/);
  assert.match(imagePrompts.at(-1)!, /Character portrait, head and shoulders, detailed face, high quality/);

  // The card's negative tags reach the portrait's negative prompt, which OpenAI appends as "Do not include" prose.
  assert.doesNotMatch(imagePrompts.at(-1)!, /NEG_TAG_X/, "no tags, nothing added");
  await generateTrackerPortrait({
    db,
    connectionId: connection.id,
    chatId: trackerChat.id,
    styleProfileId: "auto",
    character: { name: "Tagged Portrait", appearance: "hazel eyes" },
    includeOutfit: false,
    negativeTags: "NEG_TAG_X",
  });
  assert.match(
    imagePrompts.at(-1)!,
    /\n\nDo not include: [^\n]*NEG_TAG_X/,
    "the card's negative tags join the portrait's negative",
  );
  assert.doesNotMatch(
    imagePrompts.at(-1)!.split("\n\nDo not include:")[0]!,
    /NEG_TAG_X/,
    "the negative tags stay out of the positive",
  );

  // Auto-generate avatars passes no negativeTags: a card-backed row reads them from its card.
  const negativeCard = await characters.create(
    characterDataSchema.parse({
      name: "Card Negatives",
      description: "Tracker card.",
      extensions: { appearance: "grey eyes", imageAppearanceEnabled: true, imageNegativeTags: "NEG_CARD_Y" },
    }),
  );
  assert.ok(negativeCard);
  await generateTrackerPortrait({
    db,
    connectionId: connection.id,
    chatId: trackerChat.id,
    styleProfileId: "auto",
    character: { name: "Card Negatives", appearance: "grey eyes", characterId: negativeCard.id },
    includeOutfit: false,
  });
  assert.match(imagePrompts.at(-1)!, /\n\nDo not include: [^\n]*NEG_CARD_Y/, "an auto-drawn card row keeps its tags");
  await generateTrackerPortrait({
    db,
    connectionId: connection.id,
    chatId: trackerChat.id,
    styleProfileId: "auto",
    character: { name: "Card Negatives", appearance: "grey eyes", characterId: negativeCard.id },
    includeOutfit: false,
    negativeTags: null,
  });
  assert.doesNotMatch(imagePrompts.at(-1)!, /NEG_CARD_Y/, "an explicit null (manual route, no card) reads nothing");

  console.info(
    "Game image appearance route regression passed (5 plain-text and 8 macro preview/dispatch pairs; 2 historical storyboard planner cases).",
  );
  console.info(
    "Character Tracker portrait regression passed (prompt assembly, card scene portraits, portrait route, and optional AI rewriter).",
  );
} finally {
  await app.close();
  provider.closeAllConnections(); // a failed assertion can leave a held image request open
  await new Promise<void>((resolve, reject) => provider.close((error) => (error ? reject(error) : resolve())));
  await store.remove();
}
