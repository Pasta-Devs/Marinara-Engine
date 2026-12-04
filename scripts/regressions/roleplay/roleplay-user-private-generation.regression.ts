import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-user-private-"));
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
const { characterDataSchema, getRoleplayCommandActivity, getRoleplayWhispers } =
  await import("../../../packages/shared/dist/index.js");
const { latestRoleplayUserInput } =
  await import("../../../packages/server/src/services/generation/roleplay-commands.js");
const { dropPromptHistoryMessages } =
  await import("../../../packages/server/src/services/generation/prompt-message-scope.js");
const prompts: string[] = [];
let outputs: string[] = [];
let selectorAnswer: string[] = [];
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  prompts.push(JSON.stringify(body.messages));
  if (prompts.at(-1)!.includes("hidden response orchestrator")) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(
      JSON.stringify({
        choices: [{ message: { role: "assistant", content: JSON.stringify(selectorAnswer) }, finish_reason: "stop" }],
      }),
    );
    return;
  }
  const content = outputs.shift();
  assert.notEqual(content, undefined, "unexpected provider request");
  response.writeHead(200, { "content-type": "text/event-stream" });
  // Split every character, including command prefixes, escaped quotes and brackets.
  for (const character of content!)
    response.write(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: character }, finish_reason: null }] })}\n\n`,
    );
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});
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
    name: "User private fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 32768,
    maxTokensOverride: 512,
  });
  assert(connection);
  const participants = await Promise.all(
    ["Alice", "Bob", "Narrator"].map((name) => characters.create(characterDataSchema.parse({ name }))),
  );
  const [alice, bob, narrator] = participants;
  assert(alice && bob && narrator);
  selectorAnswer = [bob.id];
  const persona = await characters.createPersona({ persona: { name: "Mari", description: "The player." } });
  assert(persona);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({
    name: "User private fixture",
    parameters: { maxTokens: 512, maxContext: 32768, strictRoleFormatting: true },
    wrapFormat: "xml",
  });
  assert(preset);
  await presets.createSection({
    presetId: preset.id,
    identifier: "rules",
    name: "Rules",
    content: "Respond as {{char}}.",
  });
  await presets.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "Chat History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  const chat = await chats.create({
    name: "User private proof",
    mode: "roleplay",
    characterIds: [alice.id, bob.id, narrator.id],
    personaId: persona.id,
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    roleplayCommandsEnabled: true,
    roleplayCommandToggles: { whisper: true, notes: true },
    roleplayWhisperAudience: "narrator",
    roleplayCommandNarratorId: narrator.id,
    groupChatMode: "individual",
    groupResponseOrder: "manual",
  });
  await chats.createMessage({ chatId: chat.id, role: "user", content: "Begin." });
  const generate = async (output: string, forCharacterId = alice.id, options: Record<string, unknown> = {}) => {
    outputs = [output];
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, forCharacterId, ...options },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    assert.equal(outputs.length, 0);
    return response;
  };
  const preview = async (forCharacterId: string, options: Record<string, unknown> = {}) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: chat.id, forCharacterId, returnPrompt: true, ...options },
    });
    assert.equal(response.statusCode, 200, response.body);
    return JSON.stringify(response.json().prompt.messages);
  };
  const post = await app.inject({
    method: "POST",
    url: `/api/chats/${chat.id}/messages`,
    payload: {
      role: "user",
      content:
        'Before. [whisper: character="Bob" text="USER_WHISPER_SECRET"] After. [notes: content="USER_FIRST_INTENT_SECRET"]',
    },
  });
  assert.equal(post.statusCode, 200, post.body);
  const userMessage = post.json();
  assert.equal(userMessage.content, "Before.  After. ");
  assert.deepEqual(getRoleplayWhispers(JSON.parse(userMessage.extra))[0]?.recipient, { id: bob.id, kind: "character" });
  for (const id of [alice.id, bob.id, narrator.id]) {
    await generate("Public response.", id);
    for (const content of [prompts.at(-1)!, await preview(id)]) {
      assert.equal(
        content.includes("USER_WHISPER_SECRET"),
        id !== alice.id,
        "only bound recipient and appointed narrator receive user whisper",
      );
      assert.equal(
        content.includes("USER_FIRST_INTENT_SECRET"),
        id === narrator.id,
        "user notes belong only to appointed narrator",
      );
      if (id !== alice.id)
        assert(
          content.indexOf("Before.") < content.indexOf("USER_WHISPER_SECRET") &&
            content.indexOf("USER_WHISPER_SECRET") < content.indexOf("After."),
        );
    }
  }
  assert(
    (await preview(alice.id, { impersonate: true })).includes("USER_WHISPER_SECRET"),
    "the user's persona, as sender, receives its own whisper while impersonating",
  );
  await generate("Recipient response.", bob.id, {
    userMessage:
      'Public action. [whisper: character="Bob" text="GENERATE_SECRET"] [notes: content="REVISED_USER_PLAN_SECRET"]',
  });
  assert(prompts.at(-1)!.includes("GENERATE_SECRET"));
  assert(!prompts.at(-1)!.includes("REVISED_USER_PLAN_SECRET"));
  const savedUsers = (await chats.listMessages(chat.id)).filter((message) => message.role === "user");
  assert.equal(savedUsers.at(-1)!.content, "Public action.  ");
  const narratorPreview = await preview(narrator.id);
  assert(narratorPreview.includes("REVISED_USER_PLAN_SECRET"));
  assert(!narratorPreview.includes("USER_FIRST_INTENT_SECRET"), "new user notes replace previous intentions");
  for (const id of [alice.id, bob.id, narrator.id]) {
    const content = await preview(id, {
      userMessage: 'Draft. [whisper: character="Bob" text="DRAFT_WHISPER_SECRET"] [notes: content="DRAFT_PLAN_SECRET"]',
    });
    assert.equal(
      content.includes("DRAFT_WHISPER_SECRET"),
      id !== alice.id,
      "unsaved whisper preview uses same audience",
    );
    assert.equal(
      content.includes("DRAFT_PLAN_SECRET"),
      id === narrator.id,
      "unsaved notes preview belongs only to narrator",
    );
  }
  // A message that is only a whisper is not there at all for anyone it does not reach.
  const sneak = await app.inject({
    method: "POST",
    url: `/api/chats/${chat.id}/messages`,
    payload: { role: "user", content: '[whisper: character="Bob" text="SNEAK_SECRET"]' },
  });
  assert.equal(sneak.statusCode, 200, sneak.body);
  const unseen = [
    await preview(alice.id),
    (await generate("Alice looks around.", alice.id), prompts.at(-1)!),
    await preview(alice.id),
  ];
  for (const content of unseen) {
    assert(!content.includes("SNEAK_SECRET") && !content.includes("[Private whisper"), "no trace for others");
    assert.equal(content.split("</last_message>").length, 2, "the last message keeps its wrapper");
    assert.equal(content.split("</chat_history>").length, 2, "the history keeps its wrapper");
  }
  for (const id of [bob.id, narrator.id])
    assert((await preview(id)).includes("SNEAK_SECRET"), "recipient and narrator");
  assert(
    (await preview(alice.id, { impersonate: true })).includes("SNEAK_SECRET"),
    "the user's persona, as sender, keeps it while impersonating",
  );
  // A note the user shares on it with someone still reaches them.
  await chats.updateMessageExtra(sneak.json().id, { privateNote: "NOTE_FOR_ALICE", privateNoteRecipientId: alice.id });
  assert((await preview(alice.id)).includes("NOTE_FOR_ALICE"), "a shared note keeps its message");
  // {{input}} gets no text from a turn that is only a whisper.
  const sneakHistory = [{ id: sneak.json().id, role: "user", content: "", extra: sneak.json().extra }];
  assert.equal(
    latestRoleplayUserInput([{ id: sneak.json().id, role: "user", content: "[Private whisper]" }], sneakHistory),
    "",
  );
  // A public document in a reply that is otherwise a whisper stays public.
  await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    characterId: narrator.id,
    content: "",
    extra: {
      roleplayCommandActivity: [
        {
          command: { type: "document", title: "Map", content: "PUBLIC_MAP_TEXT", documentType: "note" },
          raw: "[document]",
        },
        {
          command: { type: "whisper", character: "Bob", text: "DOC_WHISPER_SECRET" },
          raw: "[whisper]",
          whisperRecipient: { id: bob.id, kind: "character" },
        },
      ],
    },
  });
  const documentView = await preview(alice.id);
  assert(documentView.includes("PUBLIC_MAP_TEXT") && !documentView.includes("DOC_WHISPER_SECRET"), "public document");
  // Dropping a message never removes an empty reasoning prefill.
  const dropped = [
    { id: "kept", role: "user" as const, content: "<chat_history>\nKEPT", contextKind: "history" as const },
    { id: "gone", role: "user" as const, content: "GONE\n</chat_history>", contextKind: "history" as const },
    { role: "assistant" as const, content: "", providerMetadata: { reasoning: true } },
  ];
  dropPromptHistoryMessages(dropped, (message) => message.id === "gone");
  assert.deepEqual(
    dropped.map((message) => message.content),
    ["<last_message>\nKEPT\n</last_message>", ""],
  );
  const beforeSmart = prompts.length;
  await generate("Smart answer.", undefined, {
    forCharacterId: undefined,
    smartResponse: true,
    userMessage:
      'Public Smart turn. [whisper: character="Bob" text="SMART_WHISPER_SECRET"] [notes: content="SMART_PLAN_SECRET"]',
  });
  const smartPrompts = prompts.slice(beforeSmart);
  const selector = smartPrompts.find((prompt) => prompt.includes("hidden response orchestrator"));
  assert(selector, "real Smart selector was invoked");
  // Speaker selection reads whispers like every agent (#7430): a whisper to Bob can make Bob the one who replies.
  assert(
    selector.includes("Public Smart turn. [Private whisper to Bob: SMART_WHISPER_SECRET]"),
    "speaker selection reads a whisper at its place, marked as private to its recipient",
  );
  assert(!/PLAN_SECRET|INTENT_SECRET/u.test(selector), "speaker selection never receives private notes");

  await generate('[notes: content="ALICE_PLAN_SECRET"] Alice speaks.', alice.id);
  await generate('[notes: content="BOB_PLAN_SECRET"] Bob speaks.', bob.id);
  await generate('[notes: content="NARRATOR_PLAN_SECRET"] Narrator speaks.', narrator.id);
  for (const content of [await preview(narrator.id)]) {
    for (const secret of ["ALICE_PLAN_SECRET", "BOB_PLAN_SECRET", "NARRATOR_PLAN_SECRET", "SMART_PLAN_SECRET"])
      assert(content.includes(secret), secret);
  }
  await chats.patchMetadata(chat.id, { inactiveCharacterIds: [alice.id] });
  await generate("Narrator follows the active cast.", narrator.id);
  for (const content of [prompts.at(-1)!, await preview(narrator.id)]) {
    assert(!content.includes("ALICE_PLAN_SECRET"), "disabled character notes stay out of narrator context");
    for (const secret of ["BOB_PLAN_SECRET", "NARRATOR_PLAN_SECRET", "SMART_PLAN_SECRET"])
      assert(content.includes(secret), secret);
  }
  await chats.patchMetadata(chat.id, { inactiveCharacterIds: [] });
  assert(
    (await preview(narrator.id)).includes("ALICE_PLAN_SECRET"),
    "re-enabling restores notes without deleting stored state",
  );
  await chats.update(chat.id, { characterIds: [bob.id, narrator.id] });
  await generate("Narrator follows current membership.", narrator.id);
  for (const content of [prompts.at(-1)!, await preview(narrator.id)]) {
    assert(!content.includes("ALICE_PLAN_SECRET"), "removed character notes stay out of narrator context");
    assert(content.includes("BOB_PLAN_SECRET"));
  }
  const invalid = await app.inject({
    method: "POST",
    url: `/api/chats/${chat.id}/messages`,
    payload: {
      role: "user",
      content: 'Visible. [whisper: character="Mari" text="INVALID_PERSONA_SECRET"] [notes: content="UNFINISHED_SECRET',
    },
  });
  assert.equal(invalid.statusCode, 200, invalid.body);
  assert(!invalid.json().content.includes("SECRET"));
  assert(!(await preview(narrator.id)).includes("INVALID_PERSONA_SECRET"));
  const invalidActivity = JSON.parse(invalid.json().extra).roleplayCommandActivity;
  assert(
    invalidActivity.some(
      (item: { error?: string; raw: string }) =>
        item.error === "roleplay.commands.errors.invalidPrivate" && item.raw.includes("UNFINISHED_SECRET"),
    ),
    "unfinished user input is retained for recovery",
  );
  for (const [tag, secret] of [
    ['[notes: wrong="MALFORMED_USER_SECRET"]', "MALFORMED_USER_SECRET"],
    [`[whisper: character="Bob" text="OVERSIZED_USER_SECRET${"x".repeat(32_000)}"]`, "OVERSIZED_USER_SECRET"],
    [
      Array.from({ length: 24 }, () => '[notes: content="allowed note"]').join(" ") +
        ' [notes: content="OVER_LIMIT_USER_SECRET"]',
      "OVER_LIMIT_USER_SECRET",
    ],
  ]) {
    const recovery = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/messages`,
      payload: { role: "user", content: `Public recovery text. ${tag}` },
    });
    assert.equal(recovery.statusCode, 200, recovery.body);
    assert(!recovery.json().content.includes(secret!));
    const activity = JSON.parse(recovery.json().extra).roleplayCommandActivity;
    assert(
      activity.some(
        (item: { error?: string; raw: string }) =>
          item.error === "roleplay.commands.errors.invalidPrivate" && item.raw.includes(secret!),
      ),
      "invalid private text is retained in an error activity",
    );
    assert(!(await preview(narrator.id)).includes(secret!), "invalid command recovery is owner-only");
  }

  await chats.patchMetadata(chat.id, { roleplayCommandsEnabled: false });
  await generate("Public only.", bob.id, {
    userMessage: 'Visible. [whisper: character="Bob" text="DISABLED_SECRET"] [notes: content="DISABLED_NOTES_SECRET"]',
  });
  assert(!prompts.at(-1)!.includes("DISABLED_SECRET"));
  await chats.patchMetadata(chat.id, { roleplayCommandsEnabled: true });
  assert(!(await preview(narrator.id)).includes("DISABLED_NOTES_SECRET"));

  // Legacy raw user rows predate command extraction. They must not acquire a new recipient on read.
  const { messages: messageTable } = await import("../../../packages/server/src/db/schema/index.js");
  const { eq } = await import("../../../packages/server/src/db/file-query.js");
  await db
    .update(messageTable)
    .set({
      content: 'Old public. [whisper: character="Bob" text="LEGACY_SECRET"] [notes: content="LEGACY_PLAN_SECRET"]',
    })
    .where(eq(messageTable.id, userMessage.id));
  await generate("Legacy-safe reply.", narrator.id);
  for (const content of [prompts.at(-1)!, await preview(narrator.id)]) {
    assert(!content.includes("LEGACY_SECRET") && !content.includes("LEGACY_PLAN_SECRET"));
    assert(content.includes("Old public."));
  }

  // A whisper typed while editing the narrator's reply works like one the narrator wrote.
  const narratorReply = await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    characterId: narrator.id,
    content: "Old narration.",
  });
  assert(narratorReply);
  const edited = await app.inject({
    method: "PATCH",
    url: `/api/chats/${chat.id}/messages/${narratorReply.id}`,
    payload: {
      content:
        'The fog lifts. [whisper: character="Bob" text=""EDITED_SECRET," a voice breathes.\nOnly you hear it."] The bells ring.',
    },
  });
  assert.equal(edited.statusCode, 200, edited.body);
  const editedMessage = edited.json() as { content: string; extra: unknown };
  assert.equal(editedMessage.content, "The fog lifts.  The bells ring.");
  const editedExtra =
    typeof editedMessage.extra === "string" ? JSON.parse(editedMessage.extra) : (editedMessage.extra as object);
  assert.deepEqual(
    getRoleplayWhispers(editedExtra).map(({ recipient, command }) => [recipient.id, command.text]),
    [[bob.id, '"EDITED_SECRET," a voice breathes.\nOnly you hear it.']],
  );
  assert((await preview(bob.id)).includes("EDITED_SECRET"));
  assert(!(await preview(alice.id)).includes("EDITED_SECRET"));
  // A reply's whisper can go to the persona, so one typed into an edit can too, with typographic quotes (#7411).
  const personaReply = await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    characterId: narrator.id,
    content: "The fog lifts. [whisper character=Mari PERSONA_SECRET] The bells ring.",
  });
  assert(personaReply);
  const personaEdit = await app.inject({
    method: "PATCH",
    url: `/api/chats/${chat.id}/messages/${personaReply.id}`,
    payload: { content: "The fog lifts. [whisper: character=”Mari” text=”PERSONA_SECRET”] The bells ring." },
  });
  assert.equal(personaEdit.statusCode, 200, personaEdit.body);
  const personaMessage = personaEdit.json() as { content: string; extra: unknown };
  assert.equal(personaMessage.content, "The fog lifts.  The bells ring.");
  const personaExtra =
    typeof personaMessage.extra === "string" ? JSON.parse(personaMessage.extra) : (personaMessage.extra as object);
  assert.deepEqual(
    getRoleplayWhispers(personaExtra).map(({ recipient, command }) => [recipient, command.text]),
    [[{ id: persona.id, kind: "persona" }, "PERSONA_SECRET"]],
  );
  for (const id of [alice.id, bob.id]) assert(!(await preview(id)).includes("PERSONA_SECRET"));
  // Your own message still whispers only to characters.
  const selfWhisper = await chats.createMessage({
    chatId: chat.id,
    role: "user",
    characterId: null,
    content: '[whisper: character="Mari" text="SELF_SECRET"]',
  });
  assert.deepEqual(
    getRoleplayCommandActivity(JSON.parse(String(selfWhisper!.extra))).map((item) => item.error),
    ["roleplay.commands.errors.whisperRecipient"],
  );
  await chats.removeMessage(selfWhisper!.id);
  // Generated rewrites keep bracketed prose; only typed edits are read as commands.
  await chats.updateMessageContent(narratorReply.id, "A rewrite keeps [notes about the harbor] as prose.");
  assert.equal(
    (await chats.getMessage(narratorReply.id))?.content,
    "A rewrite keeps [notes about the harbor] as prose.",
  );
  console.log(
    "User Roleplay private commands passed: manual/direct generation, recipient and narrator privacy, Smart selection, preview parity, legacy input and active-member notes.",
  );
} finally {
  await app.close();
  provider.closeAllConnections();
  await new Promise<void>((done) => provider.close(() => done()));
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
