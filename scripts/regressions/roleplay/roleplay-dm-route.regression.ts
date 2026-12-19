// A Roleplay reply that writes the dm command as a tag (#10820), through the real generate route: the tag never
// streams, the saved reply has none, the linked Conversation gets a context row and the DM, and its next prompt reads
// the row as Roleplay context rather than as the user's own line.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-roleplay-dm-route-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/src/schemas/character.schema.js");

// mimo-v2.6-pro's reply from the report, split into small chunks so the tag crosses chunk edges.
const reply =
  "*Raven sits in the dim café corner. A moment later, your phone buzzes.*\n\n" +
  '<dm: character="Raven" message="You could just say hello like a normal person instead of lurking in doorways. It\'s unsettling." />\n\n' +
  "*I tuck the phone away without looking up from my book.* There.\n</commands>";
const prompts: string[] = [];
let content = reply;
const provider = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  prompts.push(JSON.stringify(body.messages));
  const delta = (text: string) =>
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: text }, finish_reason: null }] })}\n\n`;
  if (body.stream) {
    res.writeHead(200, { "content-type": "text/event-stream" });
    for (let i = 0; i < content.length; i += 5) res.write(delta(content.slice(i, i + 5)));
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
    maxContext: 8192,
    maxContextSource: "server",
  });
  assert.ok(connection);
  const raven = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Raven" }));
  assert.ok(raven);
  const roleplay = await chats.create({
    name: "Story clock test RP",
    mode: "roleplay",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  const conversation = await chats.create({
    name: "Story clock test DMs",
    mode: "conversation",
    characterIds: [raven.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  assert.ok(roleplay && conversation);
  await chats.connectChats(roleplay.id, conversation.id);
  await chats.patchMetadata(roleplay.id, { roleplayDmCommandsEnabled: true });
  await chats.patchMetadata(conversation.id, { linkedRoleplayInStory: true });

  const ooc = "ooc request: could you make use of the dm command to send a dm?";
  const turn = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: roleplay.id, userMessage: ooc },
  });
  assert.equal(turn.statusCode, 200, turn.body);
  assert.ok(!turn.body.includes('"type":"error"'), turn.body);
  assert.ok(prompts[0]!.includes("never as an XML or HTML tag"), "the Roleplay commands block asks for brackets");

  // Nothing of the tag reaches the client while streaming.
  const streamed = turn.body
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => {
      try {
        return JSON.parse(line.slice(6)) as { type?: string; data?: unknown };
      } catch {
        return null;
      }
    })
    .filter((event) => event?.type === "token" && typeof event.data === "string")
    .map((event) => event!.data as string)
    .join("");
  assert.ok(streamed.includes("your phone buzzes"), streamed);
  assert.ok(!streamed.includes("<dm") && !streamed.includes("lurking in doorways"), streamed);
  assert.ok(!streamed.includes("commands>"), streamed);

  // The saved reply has no tag; the prose around it stays.
  const roleplayMessages = await chats.listMessages(roleplay.id);
  const saved = roleplayMessages.filter((message) => message.role === "assistant").at(-1);
  assert.ok(saved, "the Roleplay reply was saved");
  assert.ok(!saved.content.includes("<dm") && !saved.content.includes("lurking"), saved.content);
  assert.ok(!saved.content.includes("commands>"), saved.content);
  assert.ok(saved.content.includes("I tuck the phone away"), saved.content);

  // The DM's activity knows where it was written and where it went (#10825): the card sits after the buzz and opens
  // Raven's DM in the linked Conversation.
  const savedExtra = typeof saved.extra === "string" ? JSON.parse(saved.extra) : saved.extra;
  const dmActivity = (savedExtra.roleplayCommandActivity as Array<Record<string, any>>).find(
    (item) => item.command.type === "dm",
  );
  assert.ok(dmActivity, JSON.stringify(savedExtra.roleplayCommandActivity));
  assert.equal(
    saved.content.slice(0, dmActivity.contentOffset).trimEnd(),
    "*Raven sits in the dim café corner. A moment later, your phone buzzes.*",
  );

  // The linked Conversation: a context row (not a user row), then Raven's DM.
  const dmRows = await chats.listMessages(conversation.id);
  assert.deepEqual(
    dmRows.map(({ role, content: text }) => ({ role, text })),
    [
      { role: "system", text: ooc },
      {
        role: "assistant",
        text: "You could just say hello like a normal person instead of lurking in doorways. It's unsettling.",
      },
    ],
  );
  const contextExtra = typeof dmRows[0]!.extra === "string" ? JSON.parse(dmRows[0]!.extra) : dmRows[0]!.extra;
  assert.equal(contextExtra.roleplayDmContext.sourceChatName, "Story clock test RP");
  // The DM row says which Roleplay reply sent it, and the reply's activity points back at the row.
  const dmExtra = typeof dmRows[1]!.extra === "string" ? JSON.parse(dmRows[1]!.extra) : dmRows[1]!.extra;
  assert.deepEqual(dmExtra.roleplayDmOrigin, { sourceChatId: roleplay.id, sourceMessageId: saved.id });
  const delivered = (await chats.getMessage(saved.id))!;
  const deliveredExtra = typeof delivered.extra === "string" ? JSON.parse(delivered.extra) : delivered.extra;
  assert.deepEqual(
    (deliveredExtra.roleplayCommandActivity as Array<Record<string, any>>).find((item) => item.command.type === "dm")!
      .dm,
    { chatId: conversation.id, messageId: dmRows[1]!.id, characterName: "Raven", characterId: raven!.id },
  );

  // The Conversation's next prompt reads the row as Roleplay context, never as the user's own line.
  content = "Hey.";
  const before = prompts.length;
  const next = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: conversation.id, userMessage: "no, it's perfect, thanks Raven." },
  });
  assert.equal(next.statusCode, 200, next.body);
  const conversationPrompt = prompts.slice(before).find((prompt) => prompt.includes("thanks Raven"));
  assert.ok(conversationPrompt, "the Conversation reply reached the model");
  assert.ok(
    conversationPrompt.includes('Context from the roleplay \\"Story clock test RP\\", not a message in this chat.'),
    conversationPrompt,
  );
  // On its own day too, the context stays in the history right before the DM, not in the system prompt (#10825).
  const contextTurn = (JSON.parse(conversationPrompt) as Array<{ role: string; content: string }>).find((message) =>
    message.content.includes("Context from the roleplay"),
  );
  assert.equal(contextTurn?.role, "user", conversationPrompt);
  assert.ok(conversationPrompt.includes("never as XML or HTML tags"), "the Conversation commands block asks too");
  // Answering Raven's DM is texting: meeting her in person goes back to the Roleplay, not into a [scene] (#10825).
  assert.ok(
    conversationPrompt.includes("This exchange answers a text Raven sent in that roleplay."),
    conversationPrompt,
  );
  assert.ok(conversationPrompt.includes("These texts happen in that story"), "the link is part of the story");
  assert.ok(conversationPrompt.includes("The time now is the time in the roleplay"), conversationPrompt);
  assert.doesNotMatch(conversationPrompt, /The current time and date/, "the real clock stays out of the story's texts");
  assert.ok(
    conversationPrompt.includes("Except: Raven's texts here answer a text from the roleplay"),
    "the [scene] lines carry the exception",
  );

  // The Roleplay's next turn remembers the DM it sent, though the command was stripped from the reply.
  const beforeRoleplay = prompts.length;
  const again = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: roleplay.id, userMessage: "*I wave from the door.*" },
  });
  assert.equal(again.statusCode, 200, again.body);
  const roleplayPrompt = prompts.slice(beforeRoleplay).find((prompt) => prompt.includes("I wave from the door"));
  assert.ok(roleplayPrompt, "the Roleplay reply reached the model");
  assert.ok(
    roleplayPrompt.includes(
      "[Text message from Raven]\\nYou could just say hello like a normal person instead of lurking in doorways.",
    ),
    roleplayPrompt,
  );

  // `to="private"` sends past the linked Conversation, into a 1:1 chat with Raven (#10937).
  content = '*Her phone lights up.* [dm: character="Raven" to="private" message="Only for you."]';
  const privateTurn = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: roleplay.id, userMessage: "*I check my phone.*" },
  });
  assert.equal(privateTurn.statusCode, 200, privateTurn.body);
  assert.ok(
    !(await chats.listMessages(conversation.id)).some((message) => message.content === "Only for you."),
    "the linked Conversation does not get the private DM",
  );
  const privateChat = (await chats.list()).find((chat) => chat.name === "DM with Raven");
  assert.ok(privateChat, "a private DM chat was created");
  assert.ok((await chats.listMessages(privateChat.id)).some((message) => message.content === "Only for you."));

  // An out-of-character link (#11192): the narrator is told texts go to private chats, and they do. The linked chat's
  // characters talk about the story again, and the DM they answered before is no exchange in it anymore.
  await chats.patchMetadata(conversation.id, { linkedRoleplayInStory: false });
  content = '*Another buzz.* [dm: character="Raven" message="Not for the group."]';
  const beforeOoc = prompts.length;
  const oocTurn = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: roleplay.id, userMessage: "*I look down again.*" },
  });
  assert.equal(oocTurn.statusCode, 200, oocTurn.body);
  const oocPrompt = prompts.slice(beforeOoc).find((prompt) => prompt.includes("I look down again"))!;
  assert.ok(oocPrompt.includes("It arrives in a private 1:1 chat with that character."), oocPrompt);
  assert.ok(!oocPrompt.includes("shared chat"), oocPrompt);
  assert.ok(oocPrompt.includes("<ooc_instruction>"), oocPrompt);
  const has = async (chatId: string) =>
    (await chats.listMessages(chatId)).some((message) => message.content === "Not for the group.");
  assert.equal(await has(conversation.id), false, "the out-of-character chat gets no text from the story");
  assert.equal(await has(privateChat.id), true);
  content = "Hey.";
  const beforeTalk = prompts.length;
  const talk = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: conversation.id, userMessage: "that scene was great" },
  });
  assert.equal(talk.statusCode, 200, talk.body);
  const talkPrompt = prompts.slice(beforeTalk).find((prompt) => prompt.includes("that scene was great"))!;
  assert.ok(!talkPrompt.includes("This exchange answers a text"), talkPrompt);
  assert.ok(!talkPrompt.includes("These texts happen in that story"), talkPrompt);
  assert.ok(!talkPrompt.includes("The time now is the time in the roleplay"), talkPrompt);
} finally {
  provider.closeAllConnections();
  if (provider.listening) await new Promise<void>((done) => provider.close(() => done()));
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("roleplay-dm-route: ok");
