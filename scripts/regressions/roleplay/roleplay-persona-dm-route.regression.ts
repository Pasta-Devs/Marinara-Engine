// The player texts a character from a Roleplay (/dm, #10937), through the real routes: the linked Conversation gets a
// "From <roleplay>" card and the player's text, the Roleplay gets a row the narrator reads, the character's reply reads
// the exchange as texting from the story, and `private` opens a 1:1 chat instead.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-roleplay-persona-dm-"));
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
const { characterDataSchema } = await import("../../../packages/shared/src/schemas/character.schema.js");
const { sendPersonaRoleplayDm, PersonaDmError } =
  await import("../../../packages/server/src/services/generation/roleplay-dm-command-runtime.js");

const extraOf = (row: { extra?: unknown }) =>
  (typeof row.extra === "string" ? JSON.parse(row.extra) : (row.extra ?? {})) as Record<string, any>;

const prompts: string[] = [];
const provider = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  prompts.push(JSON.stringify(body.messages));
  const content = "On my way.";
  if (body.stream) {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\n`);
    res.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  } else {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }] }),
    );
  }
});

const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.setErrorHandler((await import("../../../packages/server/src/middleware/error-handler.js")).errorHandler);
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });
try {
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  assert.ok(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Local fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 32768,
    maxContextSource: "server",
  });
  assert.ok(connection);
  const characters = createCharactersStorage(db);
  const raven = await characters.create(characterDataSchema.parse({ name: "Raven" }));
  const stranger = await characters.create(characterDataSchema.parse({ name: "Stranger" }));
  assert.ok(raven && stranger);
  const roleplay = await chats.create({
    name: "Café RP",
    mode: "roleplay",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  const conversation = await chats.create({
    name: "Café texts",
    mode: "conversation",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(roleplay && conversation);
  await chats.connectChats(roleplay.id, conversation.id);
  await chats.patchMetadata(conversation.id, { linkedRoleplayInStory: true });
  // Longer than any text the player may send: the story line goes along whole.
  const storyLine = `*The café is quiet. ${"Rain runs down the window. ".repeat(200)}Raven left an hour ago.*`;
  const narration = await chats.createMessage({
    chatId: roleplay.id,
    role: "assistant",
    characterId: null,
    content: storyLine,
  });
  assert.ok(narration);

  const send = (payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: `/api/chats/${roleplay.id}/persona-dm`, payload });

  // Not someone in the story or the linked chat, or nothing to say: refused, nothing written.
  assert.equal((await send({ characterId: stranger.id, message: "Hi" })).statusCode, 400);
  assert.equal((await send({ characterId: raven.id, message: "  " })).statusCode, 400);
  assert.equal((await chats.listMessages(conversation.id)).length, 0);

  const sent = await send({ characterId: raven.id, message: "Where are you?" });
  assert.equal(sent.statusCode, 200, sent.body);
  const result = sent.json() as Record<string, unknown>;
  assert.equal(result.chatId, conversation.id);
  assert.equal(result.linked, true);
  assert.equal(result.replyFor, raven.id, "a 1:1 chat: Raven answers");

  // The Conversation: where the story stands, then the player's text.
  const rows = await chats.listMessages(conversation.id);
  assert.deepEqual(
    rows.map(({ role, content }) => ({ role, content })),
    [
      { role: "system", content: storyLine },
      { role: "user", content: "Where are you?" },
    ],
  );
  assert.equal(extraOf(rows[0]!).roleplayDmContext.sourceChatName, "Café RP");
  assert.equal(extraOf(rows[0]!).roleplayDmContext.sourceRole, "assistant", "the story reply is not the player's");
  assert.deepEqual(extraOf(rows[1]!).roleplayDmOrigin, {
    sourceChatId: roleplay.id,
    sourceMessageId: narration.id,
    fromPersona: true,
    characterId: raven.id,
  });

  // The Roleplay: a row in the narrator's bracket form that opens the text.
  const storyRow = (await chats.listMessages(roleplay.id)).at(-1)!;
  assert.equal(storyRow.role, "system");
  assert.equal(storyRow.content, "[Text message from User to Raven]\nWhere are you?\n[End of text message]");
  assert.deepEqual(extraOf(storyRow).roleplayPersonaDm, {
    chatId: conversation.id,
    messageId: rows[1]!.id,
    characterId: raven.id,
    characterName: "Raven",
    private: false,
  });

  // Raven's reply reads the exchange as texting that started in the story, and doesn't see the player's own text
  // twice as a Roleplay line.
  const reply = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: conversation.id, forCharacterId: raven.id },
  });
  assert.equal(reply.statusCode, 200, reply.body);
  const conversationPrompt = prompts.at(-1)!;
  assert.ok(
    conversationPrompt.includes("This exchange started with a text the user sent Raven from that roleplay"),
    conversationPrompt,
  );
  assert.ok(!conversationPrompt.includes("[Text message from User to Raven]"), conversationPrompt);
  // The story card names its author: the story, not the player (a narrator's dm quotes the player's own message).
  assert.ok(conversationPrompt.includes("The story there: *The café is quiet."), conversationPrompt);
  assert.ok(!conversationPrompt.includes("wrote there"), conversationPrompt);
  const { roleplayDmContextPromptLine } =
    await import("../../../packages/server/src/routes/generate/conversation-history-runtime.js");
  const narratorCard = (sourceRole?: string) =>
    roleplayDmContextPromptLine(
      {
        id: "card",
        role: "system",
        characterId: null,
        content: "*I wave.*",
        extra: { roleplayDmContext: { sourceChatName: "Café RP", ...(sourceRole ? { sourceRole } : {}) } },
      } as never,
      "Ylli",
    );
  assert.ok(narratorCard("user")?.includes("Ylli wrote there: *I wave.*"));
  assert.ok(narratorCard()?.includes("Ylli wrote there: *I wave.*"), "rows from before sourceRole keep the wording");
  assert.ok(narratorCard("assistant")?.includes("The story there: *I wave.*"));

  // The narrator reads the text in history on the next turn.
  const turn = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: roleplay.id, userMessage: "*I put my phone away.*" },
  });
  assert.equal(turn.statusCode, 200, turn.body);
  const roleplayPrompt = prompts.find((prompt) => prompt.includes("I put my phone away"));
  assert.ok(roleplayPrompt?.includes("[Text message from User to Raven]\\nWhere are you?"), roleplayPrompt);

  // `private`: a 1:1 chat with Raven, reused the next time, with the story card only once per narrator reply.
  const first = (await send({ characterId: raven.id, message: "Just us.", private: true })).json() as Record<
    string,
    unknown
  >;
  assert.equal(first.linked, false);
  assert.equal(first.created, true);
  const again = (await send({ characterId: raven.id, message: "Still there?", private: true })).json() as Record<
    string,
    unknown
  >;
  assert.equal(again.chatId, first.chatId);
  assert.equal(again.created, false);
  const privateChat = (await chats.getById(first.chatId as string))!;
  assert.equal(privateChat.name, "DM with Raven");
  const privateRows = await chats.listMessages(privateChat.id);
  assert.equal(privateRows.filter((row) => row.role === "system").length, 1);
  assert.deepEqual(
    privateRows.filter((row) => row.role === "user").map((row) => row.content),
    ["Just us.", "Still there?"],
  );
  assert.equal(
    (await chats.listMessages(conversation.id)).filter((row) => row.role === "user").length,
    1,
    "the linked Conversation got nothing from the private texts",
  );

  // A private thread reads its Roleplay like a linked chat does, and passes things on to it with [influence] (#10961).
  const privateReply = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: privateChat.id, forCharacterId: raven.id },
  });
  assert.equal(privateReply.statusCode, 200, privateReply.body);
  const privatePrompt = prompts.at(-1)!;
  assert.ok(privatePrompt.includes("Connected roleplay: Café RP"), privatePrompt);
  assert.ok(privatePrompt.includes("Raven left an hour ago"), privatePrompt);
  assert.ok(privatePrompt.includes("[influence: summary="), "a private thread can pass things on to its own Roleplay");
  assert.ok(privatePrompt.includes("[note: text="), "a private thread can save notes to its own Roleplay");

  // A story character who isn't in the linked Conversation couldn't answer there: their text goes to a private chat.
  const ylli = await characters.createPersona({ persona: { name: "Ylli", description: "The player." } });
  assert.ok(ylli);
  await chats.update(roleplay.id, { characterIds: [raven.id, stranger.id], personaId: ylli.id });
  const readExtra = (value: unknown): Record<string, any> =>
    (typeof value === "string" ? JSON.parse(value) : (value ?? {})) as Record<string, any>;
  // A reply hidden from the Stranger (`/hide N Stranger`) stays out of the Stranger's story card.
  const hidden = await chats.createMessage({
    chatId: roleplay.id,
    role: "assistant",
    characterId: raven.id,
    content: "Raven whispers the secret plan to you alone.",
  });
  await chats.updateMessageExtra(hidden!.id, { hiddenFromAICharacterIds: [stranger.id] });
  // Texting Raven copies it into the linked chat, still hidden from the Stranger there.
  await send({ characterId: raven.id, message: "Did you tell anyone?" });
  const linkedCard = (await chats.listMessages(conversation.id)).find((row) =>
    String(row.content).includes("secret plan"),
  );
  assert.deepEqual(readExtra(linkedCard?.extra).hiddenFromAICharacterIds, [stranger.id]);
  const unlinked = (await send({ characterId: stranger.id, message: "Who are you?" })).json() as Record<
    string,
    unknown
  >;
  assert.equal(unlinked.linked, false);
  assert.equal(unlinked.replyFor, stranger.id);
  const strangerChat = (await chats.getById(unlinked.chatId as string))!;
  assert.equal(strangerChat.name, "DM with Stranger");
  const strangerMeta =
    typeof strangerChat.metadata === "string" ? JSON.parse(strangerChat.metadata) : strangerChat.metadata;
  assert.equal(strangerMeta.dmOriginChatId, roleplay.id, "the fallback chat is a Roleplay DM thread");
  const strangerReceipt = (await chats.listMessages(roleplay.id))
    .map((row) => readExtra(row.extra).roleplayPersonaDm as { chatId?: string; private?: boolean } | undefined)
    .find((receipt) => receipt?.chatId === unlinked.chatId);
  assert.equal(strangerReceipt?.private, true);
  const strangerText = (await chats.listMessages(unlinked.chatId as string)).find((row) => row.role === "user");
  assert.equal(readExtra(strangerText?.extra).personaSnapshot?.name, "Ylli", "the text keeps who sent it");

  // An out-of-character link (#11192): a text to one character goes to the private chat. The linked chat's characters
  // can still be texted.
  await chats.patchMetadata(conversation.id, { linkedRoleplayInStory: false });
  await chats.update(roleplay.id, { characterIds: [stranger.id] });
  const oocRows = (await chats.listMessages(conversation.id)).length;
  const ooc = await send({ characterId: raven.id, message: "Are we still on?" });
  assert.equal(ooc.statusCode, 200, ooc.body);
  assert.equal(ooc.json().linked, false);
  assert.equal(ooc.json().chatId, first.chatId, "Raven's private chat, reused");
  assert.equal((await chats.listMessages(conversation.id)).length, oocRows, "nothing from the story in that chat");
  // To everyone it is an ordinary message in that chat: no story card before it, no mark on it, no row in the Roleplay.
  const storyRows = (await chats.listMessages(roleplay.id)).length;
  const oocEveryone = await send({ message: "Anyone up?" });
  assert.equal(oocEveryone.statusCode, 200, oocEveryone.body);
  assert.equal(oocEveryone.json().outOfCharacter, true);
  assert.equal(oocEveryone.json().chatId, conversation.id);
  const oocAdded = (await chats.listMessages(conversation.id)).slice(oocRows);
  assert.deepEqual(
    oocAdded.map((row) => [row.role, row.content, readExtra(row.extra).roleplayDmOrigin ?? null]),
    [["user", "Anyone up?", null]],
  );
  assert.equal(readExtra(oocAdded[0]!.extra).personaSnapshot?.name, "Ylli");
  assert.equal((await chats.listMessages(roleplay.id)).length, storyRows, "the story hears nothing of it");
  await chats.patchMetadata(conversation.id, { linkedRoleplayInStory: true });
  await chats.update(roleplay.id, { characterIds: [raven.id, stranger.id] });

  // No link at all: a plain /dm goes to the private chat.
  await chats.disconnectChat(roleplay.id);
  const noLink = (await send({ characterId: raven.id, message: "Back yet?" })).json() as Record<string, unknown>;
  assert.equal(noLink.linked, false);
  assert.equal(noLink.chatId, first.chatId, "Raven's private chat, reused");
  const strangerCard = (await chats.listMessages(unlinked.chatId as string)).find((row) => row.role === "system");
  assert.ok(strangerCard && !String(strangerCard.content).includes("secret plan"), "hidden narration stays out");

  // Private is one-to-one: once the thread has another character, a new 1:1 chat starts.
  await chats.update(first.chatId as string, { characterIds: [raven.id, stranger.id] });
  const fresh = (await send({ characterId: raven.id, message: "Just us again.", private: true })).json() as Record<
    string,
    unknown
  >;
  assert.equal(fresh.created, true);
  assert.notEqual(fresh.chatId, first.chatId);

  // The service checks the cast itself, where it writes: someone in neither chat (say, removed after the route's
  // check) gets nothing written and no thread opened.
  const ghost = await characters.create(characterDataSchema.parse({ name: "Ghost" }));
  assert.ok(ghost);
  const chatCount = (await chats.list()).length;
  const roleplayRows = (await chats.listMessages(roleplay.id)).length;
  await assert.rejects(
    sendPersonaRoleplayDm({
      chats,
      roleplayChatId: roleplay.id,
      characterId: ghost.id,
      characterName: "Ghost",
      personaName: "Ylli",
      message: "Are you there?",
      private: true,
    }),
    PersonaDmError,
  );
  assert.equal((await chats.list()).length, chatCount, "no private thread for someone outside both casts");
  assert.equal((await chats.listMessages(roleplay.id)).length, roleplayRows, "no receipt in the Roleplay");

  // A text that fails to save takes its new story card with it, in a chat that already existed.
  await chats.createMessage({
    chatId: roleplay.id,
    role: "assistant",
    characterId: null,
    content: "*Rain on the glass.*",
  });
  // Disconnected above, so the send falls back to Raven's existing private chat.
  const reusedRows = (await chats.listMessages(fresh.chatId as string)).length;
  const failingChats = new Proxy(chats, {
    get(target, key) {
      const value = Reflect.get(target, key);
      if (key === "createMessage") {
        return async (message: { role: string }) => {
          if (message.role === "user") throw new Error("disk full");
          return value.call(target, message);
        };
      }
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as typeof chats;
  await assert.rejects(
    sendPersonaRoleplayDm({
      chats: failingChats,
      roleplayChatId: roleplay.id,
      characterId: raven.id,
      characterName: "Raven",
      personaName: "Ylli",
      message: "This one won't save.",
    }),
    /disk full/,
  );
  assert.equal((await chats.listMessages(fresh.chatId as string)).length, reusedRows, "no orphan story card");

  // Everyone in the linked chat: no character, the chat's name on the card, nobody in particular answers.
  const everyoneNoLink = await send({ message: "Anyone around?" });
  assert.equal(everyoneNoLink.statusCode, 400, "everyone needs a linked chat");
  await chats.connectChats(roleplay.id, conversation.id);
  assert.equal((await send({ message: "Just me", private: true })).statusCode, 400, "private needs a character");
  const everyone = await send({ message: "Anyone free tonight?" });
  assert.equal(everyone.statusCode, 200, everyone.body);
  const everyoneResult = everyone.json() as Record<string, unknown>;
  assert.equal(everyoneResult.chatId, conversation.id);
  assert.equal(everyoneResult.linked, true);
  assert.equal(everyoneResult.replyFor, null);
  const everyoneText = (await chats.listMessages(conversation.id)).find(
    (row) => row.content === "Anyone free tonight?",
  );
  assert.ok(everyoneText, "no @ prefix without a character");
  assert.equal(readExtra(everyoneText.extra).roleplayDmOrigin.characterId, null);
  const everyoneCard = (await chats.listMessages(roleplay.id)).at(-1)!;
  assert.equal(
    everyoneCard.content,
    "[Text message from Ylli to Café texts]\nAnyone free tonight?\n[End of text message]",
  );
  assert.equal(readExtra(everyoneCard.extra).roleplayPersonaDm.characterId, null);
  assert.equal(readExtra(everyoneCard.extra).roleplayPersonaDm.characterName, "Café texts");

  // Several characters in the linked chat: "@Name" in front, so the group's mention logic pings just them. The
  // Roleplay's row keeps the plain text.
  await chats.update(conversation.id, { characterIds: [raven.id, stranger.id] });
  assert.equal((await send({ characterId: raven.id, message: "Hey you" })).statusCode, 200);
  const mentioned = (await chats.listMessages(conversation.id)).find((row) => String(row.content).endsWith("Hey you"));
  assert.equal(mentioned?.content, "@Raven Hey you");
  assert.equal(
    (await chats.listMessages(roleplay.id)).at(-1)!.content,
    "[Text message from Ylli to Raven]\nHey you\n[End of text message]",
  );

  // Paired delete: the card and the text go together, from either side, one by one or in bulk.
  const del = (chatId: string, messageId: string) =>
    app.inject({ method: "DELETE", url: `/api/chats/${chatId}/messages/${messageId}?trash=false` });
  const pair = async (message: string) => {
    await send({ characterId: raven.id, message });
    const card = (await chats.listMessages(roleplay.id)).at(-1)!;
    const receipt = readExtra(card.extra).roleplayPersonaDm as { messageId: string };
    return { cardId: card.id, textId: receipt.messageId };
  };
  const ids = async (chatId: string) => (await chats.listMessages(chatId)).map((row) => row.id);
  const first1 = await pair("One");
  const gone1 = await del(roleplay.id, first1.cardId);
  assert.equal(gone1.statusCode, 200, gone1.body);
  assert.deepEqual((gone1.json() as { affectedChatIds?: string[] }).affectedChatIds, [conversation.id]);
  assert.ok(!(await ids(conversation.id)).includes(first1.textId), "the text goes with its card");
  const second = await pair("Two");
  const gone2 = await del(conversation.id, second.textId);
  assert.deepEqual((gone2.json() as { affectedChatIds?: string[] }).affectedChatIds, [roleplay.id]);
  assert.ok(!(await ids(roleplay.id)).includes(second.cardId), "the card goes with its text");
  const third = await pair("Three");
  const bulk = await app.inject({
    method: "POST",
    url: `/api/chats/${roleplay.id}/messages/bulk-delete`,
    payload: { messageIds: [third.cardId] },
  });
  assert.equal(bulk.statusCode, 200, bulk.body);
  assert.ok(!(await ids(conversation.id)).includes(third.textId), "bulk delete pairs too");
  // Raven's replies and "From" story cards stay.
  assert.ok(
    (await chats.listMessages(conversation.id)).some((row) => row.role === "system"),
    "story cards stay",
  );

  // A branched copy of the Roleplay holds a receipt for the original's text: deleting it leaves that text alone.
  const original = await pair("Four");
  const copy = await chats.create({
    name: "Café RP (copy)",
    mode: "roleplay",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(copy);
  const copiedCard = await chats.createMessage({
    chatId: copy.id,
    role: "system",
    characterId: null,
    content: "[Text message from Ylli to Raven]\nFour\n[End of text message]",
    extra: {
      roleplayPersonaDm: {
        chatId: conversation.id,
        messageId: original.textId,
        characterId: raven.id,
        characterName: "Raven",
        private: false,
      },
    },
  });
  assert.ok(copiedCard?.id);
  assert.equal((await del(copy.id, copiedCard.id)).statusCode, 200);
  assert.ok((await ids(conversation.id)).includes(original.textId), "the original's text stays");
  assert.ok((await ids(roleplay.id)).includes(original.cardId), "the original's card stays");

  // The paired delete goes through the partner chat's own delete path: deleting the text drops the Roleplay's
  // automatic-summary anchor that pointed at its card, which only Advanced Memory's trim does (a raw row delete doesn't).
  const summarized = await pair("Five");
  await chats.patchMetadata(roleplay.id, { lastAutomaticSummaryMessageId: summarized.cardId });
  assert.equal((await del(conversation.id, summarized.textId)).statusCode, 200);
  assert.ok(!(await ids(roleplay.id)).includes(summarized.cardId), "the card goes with its text");
  assert.equal(
    readExtra((await chats.getById(roleplay.id))!.metadata).lastAutomaticSummaryMessageId ?? null,
    null,
    "the summary anchor on the deleted card is trimmed",
  );

  // Longer than 4000 characters: refused with nothing written, not cut.
  const beforeLong = { linked: (await ids(conversation.id)).length, story: (await ids(roleplay.id)).length };
  const tooLong = await send({ characterId: raven.id, message: "x".repeat(4001) });
  assert.equal(tooLong.statusCode, 400, tooLong.body);
  assert.equal((await ids(conversation.id)).length, beforeLong.linked);
  assert.equal((await ids(roleplay.id)).length, beforeLong.story);
  assert.equal((await send({ characterId: raven.id, message: "y".repeat(4000) })).statusCode, 200, "4000 still fits");

  // A failed or empty receipt write takes the text, its story card and a chat this send created back out.
  const newbie = await characters.create(characterDataSchema.parse({ name: "Newbie" }));
  assert.ok(newbie);
  await chats.update(roleplay.id, { characterIds: [raven.id, stranger.id, newbie.id] });
  const failingReceipt = (mode: "throw" | "empty") =>
    new Proxy(chats, {
      get(target, key) {
        const value = Reflect.get(target, key);
        if (key === "createMessage") {
          return async (message: { role: string; extra?: unknown }) => {
            if (message.role === "system" && "roleplayPersonaDm" in ((message.extra as object | undefined) ?? {})) {
              if (mode === "throw") throw new Error("disk full");
              return null;
            }
            return value.call(target, message);
          };
        }
        return typeof value === "function" ? value.bind(target) : value;
      },
    }) as typeof chats;
  const receiptSend = (store: typeof chats, characterId: string, name: string, privateText: boolean) =>
    sendPersonaRoleplayDm({
      chats: store,
      roleplayChatId: roleplay.id,
      characterId,
      characterName: name,
      personaName: "Ylli",
      message: "Receipt trouble.",
      private: privateText,
    });
  for (const mode of ["throw", "empty"] as const) {
    const linkedBefore = await ids(conversation.id);
    const storyBefore = await ids(roleplay.id);
    await assert.rejects(
      receiptSend(failingReceipt(mode), raven.id, "Raven", false),
      mode === "throw" ? /disk full/ : /Failed to save/,
    );
    assert.deepEqual(await ids(conversation.id), linkedBefore, `${mode}: no text and no card left in the chat`);
    assert.deepEqual(await ids(roleplay.id), storyBefore, `${mode}: nothing new in the Roleplay`);
    const chatsBefore = (await chats.list()).length;
    await assert.rejects(receiptSend(failingReceipt(mode), newbie.id, "Newbie", true));
    assert.equal((await chats.list()).length, chatsBefore, `${mode}: the chat this send created is removed`);
  }

  // A stale link: the Conversation was relinked to another Roleplay, but this one still points at it. It isn't this
  // story's chat anymore, so a text from here goes private and the Conversation gets nothing.
  const otherStory = await chats.create({
    name: "Other RP",
    mode: "roleplay",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(otherStory);
  await chats.connectChats(otherStory.id, conversation.id);
  assert.equal((await chats.getById(roleplay.id))!.connectedChatId, conversation.id, "the pointer is stale");
  const linkedRowsNow = await ids(conversation.id);
  const stale = await send({ characterId: raven.id, message: "Still linked?" });
  assert.equal(stale.statusCode, 200, stale.body);
  assert.equal((stale.json() as Record<string, unknown>).linked, false);
  assert.notEqual((stale.json() as Record<string, unknown>).chatId, conversation.id);
  assert.deepEqual(await ids(conversation.id), linkedRowsNow, "the other story's chat got nothing");
} finally {
  provider.closeAllConnections();
  if (provider.listening) await new Promise<void>((done) => provider.close(() => done()));
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("roleplay-persona-dm-route: ok");
