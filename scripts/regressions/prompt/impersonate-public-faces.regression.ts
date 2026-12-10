// #9427: with Impersonate's Send Public Faces switch on, an impersonated Roleplay turn sees a character that has a
// Public Face only as its name and Public Face. Every other part of that card stays out, through a preset and
// without one, in the preview, and when the impersonated message is regenerated. A character with no Public Face
// keeps its full card, and turns that are not impersonated are unchanged. #10252 does the same for the persona on
// character replies, through a chat's Send Public Face switch.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-impersonate-faces-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");
type Message = { role: string; content: string };
const prompts: Message[][] = [];
let outputs: string[] = [];
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  prompts.push(JSON.parse(Buffer.concat(chunks).toString()).messages);
  const content = outputs.shift();
  assert.notEqual(content, undefined, "unexpected provider request");
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});

// Every part of Alice's card except her name and Public Face, each with its own marker.
const ALICE_PRIVATE = [
  "ALICE_DESCRIPTION",
  "ALICE_PERSONALITY",
  "ALICE_BACKSTORY",
  "ALICE_APPEARANCE",
  "ALICE_SCENARIO",
  "ALICE_SYSTEM_PROMPT",
  "ALICE_EXAMPLE",
  "ALICE_POST_HISTORY",
  "ALICE_DEPTH",
];
// Only the preset's Character marker sends RPG attributes.
const ALICE_RPG = "Lockpicking";
const ALICE_FACE = "ALICE_FACE: Alice keeps the inn.";
const BOB_CARD = ["BOB_DESCRIPTION", "BOB_EXAMPLE", "BOB_POST_HISTORY", "BOB_DEPTH"];

const db = await getDB();
const chats = createChatsStorage(db);
const characters = createCharactersStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });
try {
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  assert(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Impersonate fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    maxContext: 32768,
    maxTokensOverride: 256,
  });
  assert(connection);
  const alice = await characters.create(
    characterDataSchema.parse({
      name: "Alice",
      description: "ALICE_DESCRIPTION: secretly a thief.",
      personality: "ALICE_PERSONALITY",
      scenario: "ALICE_SCENARIO",
      system_prompt: "ALICE_SYSTEM_PROMPT",
      mes_example: "<START>\n{{char}}: ALICE_EXAMPLE",
      post_history_instructions: "ALICE_POST_HISTORY",
      extensions: {
        backstory: "ALICE_BACKSTORY",
        appearance: "ALICE_APPEARANCE",
        publicFace: "ALICE_FACE: {{char}} keeps the inn.",
        depth_prompt: { prompt: "ALICE_DEPTH", depth: 2, role: "system" },
        rpgStats: { enabled: true, attributes: [{ name: ALICE_RPG, value: 9 }], hp: { value: 10, max: 10 } },
      },
    }),
  );
  const bob = await characters.create(
    characterDataSchema.parse({
      name: "Bob",
      description: "BOB_DESCRIPTION",
      mes_example: "<START>\n{{char}}: BOB_EXAMPLE",
      post_history_instructions: "BOB_POST_HISTORY",
      extensions: { publicFace: "  ", depth_prompt: { prompt: "BOB_DEPTH", depth: 2, role: "system" } },
    }),
  );
  assert(alice && bob);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({
    name: "Impersonate fixture",
    parameters: { maxTokens: 256, maxContext: 32768 },
    wrapFormat: "xml",
  });
  assert(preset);
  for (const [identifier, type] of [
    ["cards", "character"],
    ["examples", "dialogue_examples"],
    ["history", "chat_history"],
  ] as const) {
    await presets.createSection({
      presetId: preset.id,
      identifier,
      name: identifier,
      isMarker: true,
      markerConfig: { type },
    });
  }
  const chat = await chats.create({
    name: "Impersonate faces",
    mode: "roleplay",
    // Alice second, so her face's {{char}} only becomes "Alice" when it resolves as its owner.
    characterIds: [bob.id, alice.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, { enableAgents: false, enableTools: false, enableMemoryRecall: false });
  await chats.createMessage({ chatId: chat.id, role: "assistant", characterId: alice.id, content: "Welcome in." });

  const generate = async (extra: Record<string, unknown>) => {
    outputs = ["A reply."];
    const start = prompts.length;
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, ...extra },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    assert.equal(prompts.length - start, 1);
    return JSON.stringify(prompts.at(-1));
  };
  const preview = async (extra: Record<string, unknown>) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: chat.id, returnPrompt: true, ...extra },
    });
    assert.equal(response.statusCode, 200, response.body);
    return JSON.stringify(response.json().prompt.messages);
  };
  let alicePrivate = ALICE_PRIVATE;
  const assertFaces = (text: string, label: string) => {
    assert(text.includes(ALICE_FACE), `${label}: Alice's Public Face, macros resolved as her`);
    for (const marker of [...alicePrivate, ALICE_RPG]) assert(!text.includes(marker), `${label}: ${marker} stays out`);
    for (const marker of BOB_CARD)
      assert(text.includes(marker), `${label}: Bob has no Public Face, so ${marker} stays`);
  };
  const assertFullCards = (text: string, label: string) => {
    assert(!text.includes("ALICE_FACE"), `${label}: no Public Face`);
    for (const marker of [...alicePrivate, ...BOB_CARD]) assert(text.includes(marker), `${label}: ${marker} is sent`);
  };
  const lastUserMessageId = async () => {
    const messages = await chats.listMessages(chat.id);
    const row = messages.filter((message) => message.role === "user").at(-1);
    assert(row);
    return row.id;
  };

  for (const withPreset of [true, false]) {
    await chats.update(chat.id, { promptPresetId: withPreset ? preset.id : null });
    const label = withPreset ? "preset" : "no preset";
    alicePrivate = withPreset ? [...ALICE_PRIVATE, ALICE_RPG] : ALICE_PRIVATE;

    assertFaces(await generate({ impersonate: true, impersonatePublicFaces: true }), `${label} impersonate`);
    const facedTurn = await lastUserMessageId();
    assertFullCards(await generate({ impersonate: true }), `${label} impersonate, switch off`);
    const fullTurn = await lastUserMessageId();
    assertFullCards(await generate({ impersonatePublicFaces: true }), `${label} character reply`);

    // Regenerate sends no impersonate settings: the saved message's own choice carries over.
    assertFaces(await generate({ regenerateMessageId: facedTurn }), `${label} regenerated Public Face turn`);
    assertFullCards(await generate({ regenerateMessageId: fullTurn }), `${label} regenerated full-card turn`);

    if (withPreset) {
      assertFaces(await preview({ impersonate: true, impersonatePublicFaces: true }), "preview");
      assertFullCards(await preview({ impersonate: true }), "preview, switch off");

      // The "none" wrap format drops labels, so each face is named.
      await presets.update(preset.id, { wrapFormat: "none" });
      assert(
        (await generate({ impersonate: true, impersonatePublicFaces: true })).includes(`Alice: ${ALICE_FACE}`),
        "a face is named under the none wrap format",
      );
      await presets.update(preset.id, { wrapFormat: "xml" });
    }
  }

  // #10252: with a chat's Send Public Face switch on, character replies see the persona as its name, Public Face and
  // RPG attributes. Turns written as the persona (impersonated, or a regenerated user message), a blank Public Face
  // and the switch off keep the full persona.
  const IVY_PRIVATE = [
    "IVY_DESCRIPTION",
    "IVY_PERSONALITY",
    "IVY_BACKSTORY",
    "IVY_APPEARANCE",
    "IVY_SCENARIO",
    "IVY_EXAMPLE",
  ];
  const IVY_FACE = "IVY_FACE: Ivy runs the stables.";
  const IVY_RPG = "Horsemanship";
  const ivyFields = {
    description: "IVY_DESCRIPTION: a runaway heir.",
    personality: "IVY_PERSONALITY",
    backstory: "IVY_BACKSTORY",
    appearance: "IVY_APPEARANCE",
    scenario: "IVY_SCENARIO",
    mes_example: "{{user}}: IVY_EXAMPLE",
    personaStats: {
      enabled: false,
      bars: [],
      rpgStats: { enabled: true, attributes: [{ name: IVY_RPG, value: 7 }], hp: { value: 10, max: 10 } },
    },
  };
  const ivy = await characters.createPersona({
    persona: { name: "Ivy", ...ivyFields, publicFace: "IVY_FACE: {{user}} runs the stables." },
  });
  const blankIvy = await characters.createPersona({ persona: { name: "Ivy", ...ivyFields, publicFace: "  " } });
  assert(ivy && blankIvy);
  await presets.createSection({
    presetId: preset.id,
    identifier: "persona",
    name: "persona",
    isMarker: true,
    markerConfig: { type: "persona" },
  });
  await chats.update(chat.id, { personaId: ivy.id });
  const assertPersonaFace = (text: string, label: string) => {
    assert(text.includes(IVY_FACE), `${label}: the persona's Public Face, {{user}} resolved`);
    for (const marker of IVY_PRIVATE) assert(!text.includes(marker), `${label}: ${marker} stays out`);
    assert(text.includes(IVY_RPG), `${label}: the persona's RPG attributes are still sent`);
  };
  const assertFullPersona = (text: string, label: string) => {
    assert(!text.includes("IVY_FACE"), `${label}: no persona Public Face`);
    for (const marker of IVY_PRIVATE) assert(text.includes(marker), `${label}: ${marker} is sent`);
  };
  const lastAssistantMessageId = async () => {
    const row = (await chats.listMessages(chat.id)).filter((message) => message.role === "assistant").at(-1);
    assert(row);
    return row.id;
  };
  for (const withPreset of [true, false]) {
    await chats.update(chat.id, { promptPresetId: withPreset ? preset.id : null });
    const label = withPreset ? "preset" : "no preset";
    await chats.patchMetadata(chat.id, { personaPublicFaceEnabled: false });
    assertFullPersona(await generate({}), `${label} persona, switch off`);
    await chats.patchMetadata(chat.id, { personaPublicFaceEnabled: true });
    assertPersonaFace(await generate({}), `${label} persona, switch on`);
    assertPersonaFace(
      await generate({ regenerateMessageId: await lastAssistantMessageId() }),
      `${label} persona, regenerated reply`,
    );
    assertFullPersona(await generate({ impersonate: true }), `${label} persona, impersonated turn`);
    // A message you typed has no saved replay, so only its role says the model rewrites it as the persona.
    const typed = await chats.createMessage({ chatId: chat.id, role: "user", content: "A line I typed." });
    assert(typed);
    assertFullPersona(await generate({ regenerateMessageId: typed.id }), `${label} persona, regenerated user message`);
    if (withPreset) {
      assertPersonaFace(await preview({}), "persona preview");
      // The extension preview builds its own persona block, without RPG attributes.
      const parts = await preview({ promptParts: { includePersona: true } });
      assert(parts.includes(IVY_FACE), "promptParts preview: the persona's Public Face");
      for (const marker of IVY_PRIVATE) assert(!parts.includes(marker), `promptParts preview: ${marker} stays out`);
      await presets.update(preset.id, { wrapFormat: "none" });
      assert((await generate({})).includes(`Ivy: ${IVY_FACE}`), "the persona's face is named under none");
      await presets.update(preset.id, { wrapFormat: "xml" });
    }
  }
  await chats.update(chat.id, { personaId: blankIvy.id });
  assertFullPersona(await generate({}), "a blank persona Public Face keeps the full persona");
  await chats.update(chat.id, { personaId: null });

  // Peek Prompt's live preview (a new chat has no saved prompt): through the Persona marker, and through Peek's own
  // persona fallback when the preset has no Persona marker.
  const bare = await presets.create({
    name: "No Persona marker",
    parameters: { maxTokens: 256, maxContext: 32768 },
    wrapFormat: "xml",
  });
  assert(bare);
  for (const [identifier, type] of [
    ["cards", "character"],
    ["history", "chat_history"],
  ] as const) {
    await presets.createSection({
      presetId: bare.id,
      identifier,
      name: identifier,
      isMarker: true,
      markerConfig: { type },
    });
  }
  // A fresh Roleplay chat, so chat variables start empty.
  const faceChat = async (presetId: string | null, personaId: string, personaPublicFaceEnabled: boolean) => {
    const created = await chats.create({
      name: "Persona faces",
      mode: "roleplay",
      characterIds: [alice.id],
      connectionId: connection.id,
      promptPresetId: presetId,
      personaId,
    });
    assert(created);
    await chats.patchMetadata(created.id, {
      enableAgents: false,
      enableTools: false,
      enableMemoryRecall: false,
      personaPublicFaceEnabled,
    });
    await chats.createMessage({ chatId: created.id, role: "assistant", characterId: alice.id, content: "Welcome in." });
    return created.id;
  };
  const peekPrompt = async (chatId: string, label: string) => {
    const peek = await app.inject({ method: "POST", url: `/api/chats/${chatId}/peek-prompt`, payload: {} });
    assert.equal(peek.statusCode, 200, peek.body);
    assert.equal(peek.json().source, "live_preview", `Peek Prompt, ${label}: a live preview`);
    return JSON.stringify(peek.json().messages);
  };
  assertPersonaFace(
    await peekPrompt(await faceChat(preset.id, ivy.id, true), "Persona marker"),
    "Peek Prompt, Persona marker",
  );

  // A Public Face's macros run before the preset assembles only on turns that send it. Peek's own fallback resolves
  // the face with the preset's own variables.
  const varIvy = await characters.createPersona({
    persona: { name: "Ivy", ...ivyFields, publicFace: "{{setvar::faceVar::FACE_SET}}IVY_FACE: {{presetVar}}" },
  });
  assert(varIvy);
  await presets.createSection({
    presetId: preset.id,
    identifier: "variables",
    name: "variables",
    content: "FACE_VAR=[{{getvar::faceVar}}]",
  });
  await presets.update(bare.id, { variableValues: { presetVar: "PRESET_SET" } });
  const offChatId = await faceChat(preset.id, varIvy.id, false);
  const generateIn = async (chatId: string) => {
    outputs = ["A reply."];
    const response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId } });
    assert.equal(response.statusCode, 200, response.body);
    return JSON.stringify(prompts.at(-1));
  };
  assert(
    (await generateIn(offChatId)).includes("FACE_VAR=[]"),
    "switch off: the unsent Public Face sets no variable before the preset reads it",
  );
  // Peek's live preview is the send's own assembly (QC7 p4-01): with a preset that has no Persona marker it shows the
  // persona exactly as a send does, and adds no persona block of its own.
  for (const persona of [ivy, varIvy]) {
    const bareChatId = await faceChat(bare.id, persona.id, true);
    const barePeek = await peekPrompt(bareChatId, "no Persona marker");
    const bareSend = await generateIn(bareChatId);
    assert.equal(barePeek.includes("IVY_FACE"), bareSend.includes("IVY_FACE"), "Peek shows the face only if sent");
    for (const marker of IVY_PRIVATE) {
      assert.equal(barePeek.includes(marker), bareSend.includes(marker), `Peek shows ${marker} only if sent`);
    }
  }

  // A face that starts with a short line, such as the persona's name, still goes out when that line already appears
  // earlier in the prompt: in the chat history without a preset, and in a preset section.
  const namedIvy = await characters.createPersona({
    persona: { name: "Ivy", ...ivyFields, publicFace: "Ivy\nIVY_FACE: runs the stables." },
  });
  assert(namedIvy);
  const namedFace = "IVY_FACE: runs the stables.";
  const noPresetChatId = await faceChat(null, namedIvy.id, true);
  await chats.createMessage({
    chatId: noPresetChatId,
    role: "assistant",
    characterId: alice.id,
    content: "Ivy waves.",
  });
  assert(
    (await generateIn(noPresetChatId)).includes(namedFace),
    "no-preset fallback: a face whose first line is known",
  );
  await presets.createSection({ presetId: preset.id, identifier: "stables", name: "stables", content: "Ivy waves." });
  assert(
    (await peekPrompt(await faceChat(preset.id, namedIvy.id, true), "named face")).includes(namedFace),
    "Peek, Persona marker: a face whose first line is known",
  );
  // A preset section that already sends the face, indented by its wrapper: Peek shows one copy, as the send does.
  const faceSection = await presets.create({
    name: "Face section",
    parameters: { maxTokens: 256, maxContext: 32768 },
    wrapFormat: "xml",
  });
  assert(faceSection);
  await presets.createSection({
    presetId: faceSection.id,
    identifier: "cards",
    name: "cards",
    isMarker: true,
    markerConfig: { type: "character" },
  });
  await presets.createSection({
    presetId: faceSection.id,
    identifier: "my_look",
    name: "my_look",
    content: "{{personaPublicFace}}",
  });
  const twoLineIvy = await characters.createPersona({
    persona: { name: "Ivy", ...ivyFields, publicFace: "IVY_FACE: runs the stables.\nIVY_FACE_TWO: hums." },
  });
  assert(twoLineIvy);
  const facePeek = await peekPrompt(await faceChat(faceSection.id, twoLineIvy.id, true), "face section");
  assert.equal(facePeek.split("IVY_FACE_TWO").length - 1, 1, "Peek, face section: one copy of an indented face");
  // Markdown has no persona tags for Peek to find, so it compares the face with the escaped copy the Persona marker
  // sent: a heading on a later line comes out as "\#".
  const headingIvy = await characters.createPersona({
    persona: { name: "Ivy", ...ivyFields, publicFace: "IVY_FACE: runs the stables.\n# IVY_HEADING" },
  });
  assert(headingIvy);
  await presets.update(preset.id, { wrapFormat: "markdown" });
  const markdownPeek = await peekPrompt(await faceChat(preset.id, headingIvy.id, true), "markdown heading");
  await presets.update(preset.id, { wrapFormat: "xml" });
  assert.equal(markdownPeek.split("IVY_HEADING").length - 1, 1, "Peek, markdown: one copy of a face with a heading");
  await presets.update(faceSection.id, { wrapFormat: "markdown" });
  const markdownSectionPeek = await peekPrompt(
    await faceChat(faceSection.id, headingIvy.id, true),
    "markdown face section heading",
  );
  await presets.update(faceSection.id, { wrapFormat: "xml" });
  assert.equal(
    markdownSectionPeek.split("IVY_HEADING").length - 1,
    1,
    "Peek, markdown section: one copy of an unescaped face with a heading",
  );

  // Game chats ignore the switch: the card's own post-history instructions still reach the Game Master, and the
  // saved replay does not claim Public Faces were sent.
  await chats.update(chat.id, { mode: "game", promptPresetId: null });
  const earlierIds = new Set((await chats.listMessages(chat.id)).map((message) => message.id));
  const game = await generate({ impersonate: true, impersonatePublicFaces: true });
  assert(game.includes("ALICE_POST_HISTORY") && !game.includes("ALICE_FACE"), "Game chats keep their card text");
  const gameTurn = (await chats.listMessages(chat.id)).find(
    (message) => message.role === "user" && !earlierIds.has(message.id),
  );
  const gameExtra = typeof gameTurn?.extra === "string" ? JSON.parse(gameTurn.extra) : gameTurn?.extra;
  assert.equal(gameExtra?.generationReplay?.impersonate, true, "the Game impersonate turn is saved");
  assert.notEqual(gameExtra?.generationReplay?.impersonatePublicFaces, true, "its replay records full cards");

  console.log("Impersonate Public Faces passed: preset, no preset, preview, regenerate, empty face and other turns.");
} finally {
  await app.close();
  provider.closeAllConnections();
  await new Promise<void>((done) => provider.close(() => done()));
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
