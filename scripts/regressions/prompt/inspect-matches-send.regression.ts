// Prompt viewer Inspect (POST /api/generate/dryRun) shows what a send gives the model: the character card and persona
// a Roleplay chat without a preset sends, and a Conversation turn's timestamped history, card and context block.
// Peek prompt's live preview (POST /api/chats/:id/peek-prompt with current) of that Roleplay chat shows the same request.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { characterDataSchema } from "../../../packages/shared/src/index.js";

process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createConnectionAccountsStorage } =
  await import("../../../packages/server/src/services/storage/connection-accounts.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");

type Msg = { role: string; content: string };
const sent: Msg[][] = [];
const provider = createServer(async (request, response) => {
  let raw = "";
  for await (const chunk of request) raw += chunk;
  sent.push(JSON.parse(raw).messages);
  const chunk = { choices: [{ index: 0, delta: { content: "Noted." }, finish_reason: null }] };
  const stop = { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] };
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(`data: ${JSON.stringify(chunk)}\n\ndata: ${JSON.stringify(stop)}\n\ndata: [DONE]\n\n`);
});
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });
// The context block's clock reads minutes; compare prompts with the times taken out.
const normalize = (messages: Msg[]) =>
  messages.map((message) => ({
    role: message.role,
    content: String(message.content ?? "").replace(/\d{1,2}:\d{2}(?:\s?[AP]M)?/g, "<time>"),
  }));
try {
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  assert(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Inspect fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 32768,
  });
  // A server of your own, saved under the name the Connections page heads it with.
  const accountId = (await createConnectionsStorage(db).getById(connection.id))?.accountId;
  assert(accountId, "a new Model gets an account");
  await createConnectionAccountsStorage(db).update(accountId, { name: "KoboldCpp" });
  const accountName = "KoboldCpp";
  const characters = createCharactersStorage(db);
  const persona = await characters.createPersona({
    persona: { name: "Sam", description: "SAM_QUIET_DOCKHAND_PERSONA" },
  });
  assert(persona);
  const wren = await characters.create(
    characterDataSchema.parse({
      name: "Wren",
      description: "WREN_CARTOGRAPHER_CARD",
      personality: "WREN_PERSONALITY",
    }),
  );
  const chats = createChatsStorage(db);
  for (const mode of ["roleplay", "conversation"] as const) {
    const chat = await chats.create({
      name: `Inspect ${mode}`,
      mode,
      characterIds: [wren.id],
      connectionId: connection.id,
      promptPresetId: null,
    });
    await chats.update(chat.id, { personaId: persona.id });
    await chats.patchMetadata(chat.id, {
      enableAgents: false,
      enableTools: false,
      enableMemoryRecall: false,
      authorNotes: "AUTHOR_NOTE_RAIN",
      authorNotesDepth: 1,
    });
    await chats.createMessage({ chatId: chat.id, role: "user", content: "Hello there." });
    await chats.createMessage({ chatId: chat.id, role: "assistant", characterId: wren.id, content: "Hi." });
    await chats.createMessage({ chatId: chat.id, role: "user", content: "Where to tonight?" });

    const preview = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: {
        chatId: chat.id,
        returnPrompt: true,
        injectChatSummary: true,
        injectLorebook: true,
        injectTrackers: true,
      },
    });
    assert.equal(preview.statusCode, 200, preview.body);
    const inspected = (JSON.parse(preview.body).prompt.messages as Msg[]) ?? [];
    assert.match(JSON.stringify(inspected), /WREN_CARTOGRAPHER_CARD/, `${mode}: Inspect includes the character card`);
    assert.match(JSON.stringify(inspected), /SAM_QUIET_DOCKHAND_PERSONA/, `${mode}: Inspect includes the persona`);
    // The views name the account as the Connections page does, not "custom" (QC panel 3 p4-16).
    assert.equal(JSON.parse(preview.body).parameters?.accountName, accountName, preview.body.slice(0, 400));

    // Peek prompt (message Actions) previews the next request live; without a preset it showed only the history.
    let peeked: Msg[] | null = null;
    if (mode === "roleplay") {
      const peek = await app.inject({
        method: "POST",
        url: `/api/chats/${chat.id}/peek-prompt`,
        payload: { current: true },
      });
      assert.equal(peek.statusCode, 200, peek.body);
      const peekBody = JSON.parse(peek.body);
      assert.equal(peekBody.source, "live_preview", peek.body.slice(0, 400));
      peeked = (peekBody.messages as Msg[]) ?? [];
      assert.match(JSON.stringify(peeked), /WREN_CARTOGRAPHER_CARD/, "Peek prompt includes the character card");
      assert.match(JSON.stringify(peeked), /SAM_QUIET_DOCKHAND_PERSONA/, "Peek prompt includes the persona");
      assert(
        peeked.some((message) => message.role === "system" && /SAM_QUIET_DOCKHAND_PERSONA/.test(message.content)),
        "Peek prompt carries the persona in a system block",
      );
    }

    const before = sent.length;
    const result = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: chat.id } });
    assert.equal(result.statusCode, 200, result.body);
    assert(!result.body.includes('"type":"error"'), result.body);
    assert(sent.length > before, `${mode}: generation reaches the provider`);
    const real = sent[before]!;
    assert.deepEqual(normalize(inspected), normalize(real), `${mode}: Inspect shows the request a send makes`);
    if (peeked) assert.deepEqual(normalize(peeked), normalize(real), "Peek prompt shows the request a send makes");
    const reply = (await createChatsStorage(db).listMessages(chat.id)).at(-1);
    const info = JSON.parse(String(reply?.extra ?? "{}")).generationInfo;
    assert.equal(info?.accountName, accountName, `${mode}: Peek's header names the account`);
  }

  // A preset chat with no picks of its own (an imported SillyTavern preset) sends the preset's default choices;
  // Inspect read only the chat's picks and showed the first options instead.
  const presets = createPromptsStorage(db);
  const preset = await presets.create({ name: "Choices fixture", parameters: { maxTokens: 256, maxContext: 32768 } });
  assert(preset);
  await presets.createSection({
    presetId: preset.id,
    identifier: "rules",
    name: "Rules",
    content: "Narrate in POV_{{pov}}.",
  });
  await presets.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  await presets.createChoiceBlock({
    presetId: preset.id,
    variableName: "pov",
    question: "Point of view?",
    options: [
      { id: "first", label: "First", value: "FIRST_OPTION" },
      { id: "second", label: "Second", value: "DEFAULT_OPTION" },
    ],
    multiSelect: false,
    separator: ", ",
    randomPick: false,
    displayMode: "auto",
    optionSort: "manual",
  });
  await presets.update(preset.id, { defaultChoices: { pov: "DEFAULT_OPTION" } });
  const presetChat = await chats.create({
    name: "Inspect preset",
    mode: "roleplay",
    characterIds: [wren.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  await chats.patchMetadata(presetChat.id, { enableAgents: false, enableTools: false, enableMemoryRecall: false });
  await chats.createMessage({ chatId: presetChat.id, role: "user", content: "Go on." });
  const presetPreview = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: presetChat.id, returnPrompt: true, injectLorebook: true, injectTrackers: true },
  });
  assert.equal(presetPreview.statusCode, 200, presetPreview.body);
  const presetInspected = (JSON.parse(presetPreview.body).prompt.messages as Msg[]) ?? [];
  assert.match(JSON.stringify(presetInspected), /POV_DEFAULT_OPTION/, "Inspect uses the preset's default choice");
  const presetBefore = sent.length;
  const presetSend = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: presetChat.id } });
  assert.equal(presetSend.statusCode, 200, presetSend.body);
  assert(sent.length > presetBefore, "preset chat: generation reaches the provider");
  assert.deepEqual(
    normalize(presetInspected),
    normalize(sent[presetBefore]!),
    "preset chat: Inspect shows the request a send makes",
  );
} finally {
  await app.close();
  provider.close();
  await closeDB();
}
console.log("inspect-matches-send regression passed");
