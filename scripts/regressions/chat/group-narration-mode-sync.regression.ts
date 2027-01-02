import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

// #6959: switching Merged Narrator and Individual must move the prompt identity and the
// context together, and Chat Settings must show the mode generation actually uses.
const store = makeTempStore("narration-mode");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { syncPersonaDmReplyCard } =
  await import("../../../packages/server/src/services/generation/roleplay-dm-command-runtime.js");
const { characterDataSchema, normalizeGroupChatMode } = await import("../../../packages/shared/dist/index.js");

const prompts: string[] = [];
const provider = await startFakeProvider((_request, response, raw) => {
  const { messages } = JSON.parse(raw) as { messages: Array<{ content: string }> };
  prompts.push(messages.map((message) => message.content).join("\n"));
  writeEventStream(response, [
    { choices: [{ index: 0, delta: { content: "A reply." }, finish_reason: "stop" }] },
    "[DONE]",
  ]);
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Narration fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: `${provider.origin}/v1`,
    maxContext: 32768,
    maxTokensOverride: 256,
  });
  assert(connection);
  const characters = createCharactersStorage(db);
  const joe = await characters.create(characterDataSchema.parse({ name: "Joe Smith", description: "JOE_CARD" }));
  const jane = await characters.create(characterDataSchema.parse({ name: "Jane Doe", description: "JANE_CARD" }));
  assert(joe && jane);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({ name: "Narration fixture", parameters: { maxTokens: 256 }, wrapFormat: "xml" });
  assert(preset);
  await presets.createSection({ presetId: preset.id, identifier: "role", name: "Role", content: "You are {{char}}." });
  for (const type of ["character", "chat_history"]) {
    await presets.createSection({
      presetId: preset.id,
      identifier: type,
      name: type,
      isMarker: true,
      markerConfig: { type },
    });
  }
  const chat = await chats.create({
    name: "Narration proof",
    mode: "roleplay",
    characterIds: [joe.id, jane.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, { enableAgents: false, enableTools: false, enableMemoryRecall: false });
  await chats.createMessage({ chatId: chat.id, role: "user", content: "Hello, everyone." });

  const setMode = async (groupChatMode: unknown) => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/chats/${chat.id}/metadata`,
      payload: { groupChatMode },
    });
    assert.equal(response.statusCode, 200, response.body);
    return JSON.parse(response.body).metadata.groupChatMode;
  };
  const generate = async (extra: Record<string, unknown> = {}) => {
    const start = prompts.length;
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, ...extra },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    // The Smart order picker has its own hidden prompt; only replies carry an identity.
    return prompts.slice(start).filter((prompt) => !prompt.includes("hidden response orchestrator"));
  };
  const identity = (prompt: string) => prompt.match(/You are ([^.]+)\./u)?.[1];
  const turn = (prompt: string) => prompt.match(/Respond ONLY as ([^.]+)\./u)?.[1];
  const expectMode = (mode: string, replies: string[], label: string) => {
    assert(replies.length > 0, `${label}: a reply was generated`);
    if (mode === "merged") {
      assert.equal(replies.length, 1, `${label}: Merged writes one reply`);
      assert.equal(identity(replies[0]!), "Joe Smith", `${label}: Merged keeps the narrator identity`);
      assert.equal(turn(replies[0]!), undefined, `${label}: Merged has no single-speaker turn`);
      assert(
        replies[0]!.includes("JOE_CARD") && replies[0]!.includes("JANE_CARD"),
        `${label}: Merged context carries the whole cast`,
      );
      return;
    }
    for (const reply of replies) {
      assert(turn(reply), `${label}: Individual names the speaker`);
      assert.equal(identity(reply), turn(reply), `${label}: Individual identity matches its turn`);
    }
  };
  const lastReply = async () => (await chats.listMessages(chat.id)).filter((m: any) => m.role === "assistant").at(-1)!;

  // A new chat has no stored mode yet, which is Merged.
  expectMode("merged", await generate(), "new chat send");
  // Toggle back and forth through the real route. The latest reply was written under the
  // other mode, and every way of asking for a reply must still follow the selected one.
  for (const mode of ["individual", "merged", "individual", "merged"]) {
    assert.equal(await setMode(mode), mode);
    const previous = await lastReply();
    expectMode(mode, await generate({ continueMessageId: previous.id }), `${mode} continue`);
    expectMode(mode, await generate({ regenerateMessageId: previous.id }), `${mode} swipe`);
    expectMode(mode, await generate(), `${mode} send`);
  }

  // A malformed mode can no longer be saved, and one already stored reads the same everywhere.
  assert.equal(await setMode(1), "merged", "the metadata route stores a mode generation understands");
  for (const stored of [1, "Individual", "bogus", null]) {
    await chats.patchMetadata(chat.id, { groupChatMode: stored });
    const shown = normalizeGroupChatMode(stored);
    assert.equal(shown, "merged", `${String(stored)} reads as the default Merged mode`);
    expectMode(shown, await generate(), `stored ${String(stored)}`);
  }
  // The reported chat: a profile-applied Individual + Smart chat shows and generates Individual.
  const reported = { appliedChatPresetId: "deleted-profile", groupChatMode: "individual", groupResponseOrder: "smart" };
  await chats.patchMetadata(chat.id, reported);
  expectMode(normalizeGroupChatMode(reported.groupChatMode), await generate(), "reported chat");

  // #11890: a Merged reply stays the Narrator's after a switch to Individual, though it is saved under the first
  // character. #11891: Change speaker then moves a saved reply, with every version it has, to who said it.
  const cast = await chats.create({
    name: "Who said it",
    mode: "roleplay",
    characterIds: [joe.id, jane.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(cast);
  await chats.patchMetadata(cast.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    groupChatMode: "merged",
    groupSpeakerNamesInHistory: true,
  });
  const opening = await chats.createMessage({ chatId: cast.id, role: "user", content: "Hello again." });
  await generate({ chatId: cast.id });
  const castReply = async () =>
    (await chats.listMessages(cast.id)).find((message: any) => message.role === "assistant")!;
  const merged = await castReply();
  assert.equal(merged.characterId, joe.id);
  await generate({ chatId: cast.id, regenerateMessageId: merged.id });
  await chats.patchMetadata(cast.id, { groupChatMode: "individual" });
  const janeReads = async () => {
    const [prompt] = await generate({ chatId: cast.id, forCharacterId: jane.id });
    // Each check reads the same history: only the reply under test.
    const last = (await chats.listMessages(cast.id)).at(-1)!;
    assert.notEqual(last.id, merged.id);
    await chats.removeMessage(last.id);
    return prompt!;
  };
  const exported = async () => (await app.inject({ url: `/api/chats/${cast.id}/export?format=text` })).body;
  let prompt = await janeReads();
  assert(prompt.includes("Narrator: A reply."), `Individual reads a Merged reply as the Narrator's:\n${prompt}`);
  assert(!prompt.includes("Joe Smith: A reply."), "and never as the first character's own line");
  assert.match(await exported(), /Narrator/u, "an export names the Narrator");
  assert.doesNotMatch(await exported(), /Joe Smith/u);
  await chats.updateMessageContent(merged.id, "{{char}} nods.");
  assert((await janeReads()).includes("Narrator: Joe Smith nods."), "{{char}} is still the one it was written with");
  await chats.updateMessageContent(merged.id, "A reply.");

  const speak = (messageId: string, characterId: string | null, chatId = cast.id) =>
    app.inject({ method: "POST", url: `/api/chats/${chatId}/messages/${messageId}/speaker`, payload: { characterId } });
  const record = (extra: unknown) => (typeof extra === "string" ? JSON.parse(extra) : extra) as Record<string, unknown>;
  await chats.updateMessageExtra(merged.id, { hiddenFromAICharacterIds: [jane.id, joe.id], thinking: "A thought." });
  const before = await castReply();
  const moved = await speak(merged.id, jane.id);
  assert.equal(moved.statusCode, 200, moved.body);
  let after = await castReply();
  assert.equal(after.characterId, jane.id);
  assert.deepEqual(
    [after.content, after.createdAt, after.activeSwipeIndex, record(after.extra).thinking],
    [before.content, before.createdAt, before.activeSwipeIndex, "A thought."],
    "the text, time, shown version and reasoning stay",
  );
  assert.deepEqual(record(after.extra).hiddenFromAICharacterIds, [joe.id], "never hidden from the one who says it");
  const versions = await chats.getSwipes(merged.id);
  assert.equal(versions.length, 2);
  assert(versions.every((version: any) => record(version.extra).speakerOverride === "character"));
  assert(
    versions.every((version: any) => (record(version.extra).mergedRosterCharacterIds as unknown[]).length === 2),
    "the saved roster stays, so the Narrator can be chosen again as they were",
  );
  await chats.updateMessageExtra(merged.id, { hiddenFromAICharacterIds: [] });
  prompt = await janeReads();
  assert(!/(?:Narrator|Joe Smith): A reply\./u.test(prompt), "the new speaker's own line is not somebody else's");
  assert.match(await exported(), /Jane Doe/u);

  assert.equal((await speak(merged.id, null)).statusCode, 200, "Roleplay offers the Narrator");
  after = await castReply();
  assert.equal(after.characterId, jane.id, "regenerating still has a character");
  assert((await janeReads()).includes("Narrator: A reply."));
  // A version written later belongs to whoever writes it.
  await generate({ chatId: cast.id, regenerateMessageId: merged.id });
  assert.equal(record((await castReply()).extra).speakerOverride, undefined);
  assert.doesNotMatch(await exported(), /Narrator/u);

  // The reply to a player's /dm is on the story's "Text from" card, which follows every version of the reply.
  const texts = await chats.create({ name: "Texts", mode: "conversation", characterIds: [joe.id, jane.id] });
  assert(texts);
  await chats.patchMetadata(texts.id, { groupChatMode: "individual" });
  const text = await chats.createMessage({
    chatId: texts.id,
    role: "user",
    content: "Awake?",
    extra: { roleplayDmOrigin: { fromPersona: true, sourceChatId: cast.id } },
  });
  assert(text);
  const dm = { chatId: texts.id, messageId: text.id, characterId: null, characterName: "Texts", private: false };
  await chats.createMessage({
    chatId: cast.id,
    role: "system",
    content: "[Text message from User to Texts]\nAwake?\n[End of text message]",
    extra: { roleplayPersonaDm: dm },
  });
  const answer = await chats.createMessage({
    chatId: texts.id,
    role: "assistant",
    characterId: joe.id,
    content: "Yes.",
  });
  assert(answer);
  const sync = () =>
    syncPersonaDmReplyCard(chats, {
      chatId: texts.id,
      replyMessageId: answer.id,
      characterName: async () => "Joe Smith",
    });
  await sync();
  await chats.addSwipe(answer.id, "Hardly.");
  await sync();
  const storyCard = async () => {
    const card = (await chats.listMessages(cast.id)).find((row: any) => record(row.extra).roleplayDmReply)!;
    return [
      card.content.split("\n").slice(0, 2).join(" "),
      (record(card.extra).roleplayDmReply as { characterId: string }).characterId,
    ];
  };
  assert.deepEqual(await storyCard(), ["[Text message from Joe Smith to User] Hardly.", joe.id]);
  assert.equal((await speak(answer.id, jane.id, texts.id)).statusCode, 200);
  assert.deepEqual(await storyCard(), ["[Text message from Jane Doe to User] Hardly.", jane.id]);
  await app.inject({
    method: "PUT",
    url: `/api/chats/${texts.id}/messages/${answer.id}/active-swipe`,
    payload: { index: 0 },
  });
  assert.deepEqual(await storyCard(), ["[Text message from Jane Doe to User] Yes.", jane.id]);

  // Refused: a character outside the chat, a user message, another chat's message, one character, no Narrator.
  const outsider = await characters.create(characterDataSchema.parse({ name: "Out Sider" }));
  assert(outsider && opening);
  assert.equal((await speak(merged.id, outsider.id)).statusCode, 400);
  assert.equal((await speak(opening.id, jane.id)).statusCode, 400);
  assert.equal((await speak(merged.id, jane.id, chat.id)).statusCode, 404);
  for (const [mode, characterIds, characterId] of [
    ["roleplay", [joe.id], joe.id],
    ["conversation", [joe.id, jane.id], null],
  ] as const) {
    const other = await chats.create({ name: "Refused", mode, characterIds: [...characterIds] });
    assert(other);
    const line = await chats.createMessage({
      chatId: other.id,
      role: "assistant",
      characterId: joe.id,
      content: "A line.",
    });
    assert.equal((await speak(line!.id, characterId, other.id)).statusCode, 400, `${mode}: refused`);
  }
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
process.stdout.write("Group narration mode sync regression passed.\n");
