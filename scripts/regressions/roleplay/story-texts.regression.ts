// What is texted in a story's DM chats joins the Roleplay's history (#11157), through the real routes: one row per chat
// at the start of the next turn, before the player's message, with only what is new and not already in the story.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-story-texts-"));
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
const { STORY_TEXT_ROW_EXTRA, getRoleplayChatTexts, normalizeAdvancedMemorySettings, readRoleplayChatTexts } =
  await import("../../../packages/shared/src/index.js");
const { carryStoryTexts } = await import("../../../packages/server/src/services/conversation/story-texts.js");
const { roleplayRowEvent } = await import("../../../packages/server/src/services/conversation/chat-events.js");
const { selectAdvancedMemoryMessages } = await import("../../../packages/server/src/services/advanced-memory.js");

const extraOf = (row: { extra?: unknown }) =>
  (typeof row.extra === "string" ? JSON.parse(row.extra) : (row.extra ?? {})) as Record<string, any>;
const pause = () => new Promise((done) => setTimeout(done, 5));

const prompts: string[] = [];
const provider = createServer(async (req, res) => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.from(chunk));
  const body = JSON.parse(Buffer.concat(chunks).toString());
  prompts.push((body.messages as Array<{ content: string }>).map((message) => message.content).join("\n---\n"));
  const content = "*The rain goes on.*";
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
    maxContext: 16384,
    maxContextSource: "server",
  });
  assert.ok(connection);
  const characters = createCharactersStorage(db);
  const raven = (await characters.create(characterDataSchema.parse({ name: "Raven" })))!;
  const mia = (await characters.create(characterDataSchema.parse({ name: "Mia" })))!;
  const ylli = (await characters.createPersona({ persona: { name: "Ylli", description: "The player." } }))!;
  const base = { connectionId: connection.id, promptPresetId: null };
  const roleplay = (await chats.create({
    ...base,
    name: "Café RP",
    mode: "roleplay",
    characterIds: [raven.id, mia.id],
    personaId: ylli.id,
  }))!;
  const group = (await chats.create({
    ...base,
    name: "GalChat",
    mode: "conversation",
    characterIds: [raven.id, mia.id],
  }))!;
  const direct = (await chats.create({
    ...base,
    name: "DM with Raven",
    mode: "conversation",
    characterIds: [raven.id],
  }))!;
  await chats.connectChats(roleplay.id, group.id);
  await chats.patchMetadata(group.id, { linkedRoleplayInStory: true });
  await chats.patchMetadata(direct.id, { dmOriginChatId: roleplay.id, dmTargetCharacterId: raven.id });

  const say = async (
    chatId: string,
    role: "user" | "assistant",
    content: string,
    characterId: string | null = null,
    extra: Record<string, unknown> = {},
  ) => {
    await pause();
    return (await chats.createMessage({ chatId, role, characterId, content, extra }))!;
  };
  const turn = async (payload: Record<string, unknown>) => {
    await pause();
    prompts.length = 0;
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: roleplay.id, ...payload },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.body;
  };
  const cards = async () =>
    (await chats.listMessages(roleplay.id)).filter((row) => getRoleplayChatTexts(extraOf(row)) !== null);

  // Texts from before the story's last reply are old news; the first turn doesn't pull them in.
  await say(direct.id, "user", "an old text");
  await say(roleplay.id, "assistant", "*Raven leaves the café.*");

  // What the story already has stays out: the narrator's DM, the player's /dm, a reply with its own card. So does
  // what nobody in the story may read: hidden texts, and command-only rows.
  await say(direct.id, "assistant", "narrator dm", raven.id, { roleplayDmOrigin: { sourceChatId: roleplay.id } });
  await say(direct.id, "assistant", "carded reply", raven.id, {
    roleplayDmReplyCard: { chatId: roleplay.id, messageId: "card" },
  });
  await say(direct.id, "assistant", "hidden from the AI", raven.id, { hiddenFromAI: true });
  await say(direct.id, "assistant", "hidden from Mia", raven.id, { hiddenFromAICharacterIds: [mia.id] });
  await say(direct.id, "assistant", "command only", raven.id, { commandOnly: true });
  await say(direct.id, "user", "did you get home, {{char}}?");
  await say(direct.id, "assistant", "yeah. door's open if you want", raven.id, {
    sentInfluences: [
      { influenceId: "i", targetChatId: roleplay.id, targetChatName: "Café RP", content: "Raven left the door open." },
    ],
  });
  await say(group.id, "assistant", "narrator dm to the group", mia.id, {
    roleplayDmOrigin: { sourceChatId: roleplay.id },
  });
  await say(group.id, "assistant", "Raven: movie night?\nMia: only if I pick", raven.id);

  // A dry run reads them without saving anything.
  prompts.length = 0;
  const preview = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: roleplay.id, userMessage: "*I head over.*" },
  });
  assert.equal(preview.statusCode, 200, preview.body);
  assert.ok(
    prompts.some((prompt) => /door's open if you want[^]*I head over/.test(prompt)),
    prompts.join("\n"),
  );
  assert.equal((await cards()).length, 0, "a preview saves nothing");
  // With Advanced Memory on too, though memory picks from the saved history only.
  await chats.patchMetadata(roleplay.id, { advancedMemory: { enabled: true } });
  prompts.length = 0;
  const memoryPreview = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: roleplay.id, userMessage: "*I head over.*" },
  });
  assert.equal(memoryPreview.statusCode, 200, memoryPreview.body);
  assert.ok(
    prompts.some((prompt) => /door's open if you want[^]*I head over/.test(prompt)),
    prompts.join("\n"),
  );
  await chats.patchMetadata(roleplay.id, { advancedMemory: { enabled: false } });

  const stream = await turn({ userMessage: "*I head over.*" });
  const history = await chats.listMessages(roleplay.id);
  assert.deepEqual(
    history.map(({ role, content }) => ({ role, content })),
    [
      { role: "assistant", content: "*Raven leaves the café.*" },
      {
        role: "system",
        content:
          "[Text messages between Ylli and Raven]\n[Ylli]: did you get home, Raven?\n[Raven]: yeah. door's open if you want\n[End of text messages]",
      },
      {
        role: "system",
        content:
          '[Text messages in the group chat "GalChat"]\n[Raven]: movie night?\n[Mia]: only if I pick\n[End of text messages]',
      },
      { role: "user", content: "*I head over.*" },
      { role: "assistant", content: "*The rain goes on.*" },
    ],
  );
  assert.deepEqual(getRoleplayChatTexts(extraOf(history[1]!)), {
    chatId: direct.id,
    chatName: "DM with Raven",
    private: true,
    characterId: raven.id,
    characterName: "Raven",
    through: (await chats.listMessages(direct.id)).at(-1)!.createdAt,
  });
  assert.equal(
    readRoleplayChatTexts(history[1]!.content),
    "Ylli: did you get home, Raven?\nRaven: yeah. door's open if you want",
  );
  assert.ok(stream.includes(history[1]!.id), "the card is sent to the open chat");
  assert.ok(stream.indexOf(history[1]!.id) < stream.indexOf(history[3]!.id), "the open chat gets the cards first");
  const told = prompts.find((prompt) => prompt.includes("I head over"))!;
  assert.ok(told.indexOf("door's open if you want") > told.indexOf("Raven leaves the café"), told);
  assert.ok(told.indexOf("door's open if you want") < told.indexOf("I head over"), told);

  // Nothing new, no card; a card the player deleted doesn't come back, and later turns still read the other one.
  await chats.removeMessage(history[1]!.id);
  await turn({ userMessage: "*I knock.*" });
  assert.equal((await cards()).length, 1);
  assert.ok(prompts.some((prompt) => prompt.includes("movie night?") && !prompt.includes("door's open")));

  // A regenerate is the same turn again: a text written since waits for the next one.
  await say(direct.id, "user", "still up?");
  const lastReply = (await chats.listMessages(roleplay.id)).at(-1)!;
  await turn({ regenerateMessageId: lastReply.id });
  assert.equal((await cards()).length, 1);

  // A long exchange: the newest messages, and how many are missing.
  for (let index = 1; index <= 24; index++) await say(direct.id, "user", `text ${index}`);
  await turn({ userMessage: "*I wait.*" });
  const long = (await cards()).at(-1)!.content.split("\n");
  assert.equal(long[1], "(5 earlier left out)");
  assert.equal(long[2], "[Ylli]: text 5");
  assert.equal(long.length, 23);
  await turn({ userMessage: "*Still waiting.*" });
  assert.equal((await cards()).length, 2, "the ones left out don't drip in later");

  // An out-of-character link is no part of the story, and what was said meanwhile doesn't enter it afterwards.
  await chats.patchMetadata(group.id, { linkedRoleplayInStory: false });
  await say(group.id, "user", "ooc: I loved that scene");
  await turn({ userMessage: "*I sit down.*" });
  await chats.patchMetadata(group.id, { linkedRoleplayInStory: true });
  await turn({ userMessage: "*I stand up.*" });
  assert.equal((await cards()).length, 2);
  await say(group.id, "user", "on my way");
  await turn({ userMessage: "*I leave.*" });
  assert.match((await cards()).at(-1)!.content, /\[Ylli\]: on my way/);

  // Turning the link out of character and back again without a turn in between: still not part of the story.
  const setInStory = async (chatId: string, linkedRoleplayInStory: unknown, status = 200) => {
    const response = await app.inject({
      method: "PATCH",
      url: `/api/chats/${chatId}/metadata`,
      payload: { linkedRoleplayInStory },
    });
    assert.equal(response.statusCode, status, response.body);
  };
  await setInStory(group.id, "yes", 400);
  await setInStory(group.id, false);
  await say(group.id, "user", "ooc: brb, dinner");
  await setInStory(group.id, true);
  // A long message is carried whole, also when two characters speak in it.
  await say(group.id, "assistant", `Raven: ${"r".repeat(700)}\nMia: ${"m".repeat(400)}`, raven.id);
  await turn({ userMessage: "*I order tea.*" });
  assert.equal((await cards()).length, 4);
  const shared = (await cards()).at(-1)!.content;
  assert.ok(!shared.includes("dinner"), shared);
  assert.match(shared, /\[Raven\]: r{700}\n\[Mia\]: m{400}\n/);

  // Retrying a failed reply answers the message that is already there; new texts wait for the next one.
  await say(group.id, "user", "are you coming?");
  await say(roleplay.id, "user", "*I wave.*");
  await turn({});
  assert.equal((await cards()).length, 4);
  // Without a message of the player's own it is still a new turn when the story spoke last.
  await turn({});
  assert.match((await cards()).at(-1)!.content, /are you coming\?/);

  // When saving stops after the card and before the cursor, the next turn doesn't add the same text again.
  await say(group.id, "user", "said once");
  const { length: saved } = await carryStoryTexts({
    roleplayId: roleplay.id,
    chats: {
      getById: chats.getById.bind(chats),
      list: chats.list.bind(chats),
      listMessages: chats.listMessages.bind(chats),
      createMessage: chats.createMessage.bind(chats),
      patchMetadata: async () => {
        throw new Error("disk full");
      },
    },
    characterName: async () => "Raven",
    personaName: async () => "Ylli",
  });
  assert.equal(saved, 1, "the open chat still gets the card that was saved");
  await turn({ userMessage: "*I nod.*" });
  assert.equal((await cards()).filter((row) => row.content.includes("said once")).length, 1);

  // A Conversation's notes stay until the user clears them, however much they hold.
  for (const label of ["first", "second", "third"])
    await chats.createNote(group.id, roleplay.id, `${label} ${"n".repeat(3000)}`);
  assert.deepEqual((await chats.listNotes(roleplay.id)).map((note) => note.content.split(" ")[0]).sort(), [
    "first",
    "second",
    "third",
  ]);
  await chats.clearNotes(roleplay.id);

  // A scene is its own story.
  await chats.patchMetadata(roleplay.id, { sceneStatus: "active" });
  await say(group.id, "user", "during a scene");
  await turn({ userMessage: "*I look around.*" });
  assert.equal((await cards()).length, 6);

  // The first text of a new DM chat, written while a reply failed, waits for the next turn and isn't forgotten by then.
  // Connecting also leaves out what the chat said before.
  const second = (await chats.create({ ...base, name: "Second RP", mode: "roleplay", characterIds: [raven.id] }))!;
  const thread = (await chats.create({ ...base, name: "Raven", mode: "conversation", characterIds: [raven.id] }))!;
  const linkedInStory = (row: { metadata: unknown } | null) =>
    (typeof row?.metadata === "string" ? JSON.parse(row.metadata) : row?.metadata)?.linkedRoleplayInStory;
  const carriedIn = async () =>
    (await chats.listMessages(second.id))
      .filter((item) => getRoleplayChatTexts(extraOf(item)) !== null)
      .map((item) => item.content)
      .join("\n");
  const reply = async (payload: Record<string, unknown>) => {
    await pause();
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: second.id, ...payload },
    });
    assert.equal(response.statusCode, 200, response.body);
  };
  await chats.patchMetadata(thread.id, { dmOriginChatId: second.id, dmTargetCharacterId: raven.id });
  await say(second.id, "user", "*I knock.*");
  const textFromStory = (chatId: string, characterId: string) =>
    say(chatId, "assistant", "narrator dm", characterId, { roleplayDmOrigin: { sourceChatId: second.id } });
  await textFromStory(thread.id, raven.id);
  await say(thread.id, "user", "the first text");
  await reply({});
  assert.equal(await carriedIn(), "");
  await reply({ userMessage: "*I knock again.*" });
  assert.match(await carriedIn(), /the first text/);
  const old = (await chats.create({ ...base, name: "Old chat", mode: "conversation", characterIds: [raven.id] }))!;
  await say(old.id, "user", "from before the link");
  const connected = await app.inject({
    method: "POST",
    url: `/api/chats/${second.id}/connect`,
    payload: { targetChatId: old.id },
  });
  assert.equal(connected.statusCode, 200, connected.body);
  // A new link starts out of character (#11192): nothing said there is part of the story until the player says so.
  assert.equal(linkedInStory(await chats.getById(old.id)), false);
  await reply({ userMessage: "*I listen.*" });
  assert.doesNotMatch(await carriedIn(), /from before the link/);
  await setInStory(old.id, true);
  await textFromStory(old.id, raven.id);
  await say(old.id, "user", "from after the link");
  await reply({ userMessage: "*I wait.*" });
  assert.match(await carriedIn(), /from after the link/);
  assert.doesNotMatch(await carriedIn(), /from before the link/);

  // Linking a private DM chat keeps the texts that were waiting there: they were the story's before.
  await say(thread.id, "user", "waiting since before the link");
  const relinked = await app.inject({
    method: "POST",
    url: `/api/chats/${second.id}/connect`,
    payload: { targetChatId: thread.id },
  });
  assert.equal(relinked.statusCode, 200, relinked.body);
  assert.equal(linkedInStory(await chats.getById(thread.id)), true, "the chat this story opened stays part of it");
  await reply({ userMessage: "*I look at my phone.*" });
  assert.match(await carriedIn(), /waiting since before the link/);

  // The first card of a new DM chat can't be saved, but the reply is: the next turn still finds its texts.
  const aside = (await chats.create({ ...base, name: "Mia", mode: "conversation", characterIds: [mia.id] }))!;
  await chats.patchMetadata(aside.id, { dmOriginChatId: second.id, dmTargetCharacterId: mia.id });
  await textFromStory(aside.id, mia.id);
  await say(aside.id, "user", "the card that failed");
  const none = await carryStoryTexts({
    roleplayId: second.id,
    chats: {
      getById: chats.getById.bind(chats),
      list: chats.list.bind(chats),
      listMessages: chats.listMessages.bind(chats),
      createMessage: async () => {
        throw new Error("disk full");
      },
      patchMetadata: chats.patchMetadata.bind(chats),
    },
    characterName: async () => "Mia",
    personaName: async () => "Ylli",
  });
  assert.equal(none.length, 0);
  await say(second.id, "assistant", "*The rain goes on.*", raven.id);
  await reply({ userMessage: "*I listen.*" });
  assert.match(await carriedIn(), /the card that failed/);

  // The preview reads a retry as the live turn does, also when the player's last message is hidden from the AI.
  const dryRun = async () => {
    prompts.length = 0;
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: second.id },
    });
    assert.equal(response.statusCode, 200, response.body);
    return prompts.join("\n");
  };
  await say(thread.id, "user", "waiting for the next turn");
  assert.match(await dryRun(), /waiting for the next turn/);
  await say(second.id, "user", "*I say nothing.*");
  const unsaid = (await chats.listMessages(second.id)).at(-1)!;
  await chats.updateMessageExtra(unsaid.id, { hiddenFromAI: true });
  assert.doesNotMatch(await dryRun(), /waiting for the next turn/);

  // Once the story has heard back, the chat goes its own way: two more rounds, then only what is passed on.
  const own = (await chats.create({ ...base, name: "Own way", mode: "conversation", characterIds: [mia.id] }))!;
  await chats.patchMetadata(own.id, { dmOriginChatId: second.id, dmTargetCharacterId: mia.id });
  await say(own.id, "user", "before any text from the story");
  await textFromStory(own.id, mia.id);
  await say(own.id, "user", "answer one");
  await say(own.id, "assistant", "reply one", mia.id);
  await reply({ userMessage: "*I sit down.*" });
  for (const number of ["two", "three", "four"]) {
    await say(own.id, "user", `answer ${number}`);
    await say(own.id, "assistant", `reply ${number}`, mia.id);
  }
  await reply({ userMessage: "*I wait for her.*" });
  assert.match(await carriedIn(), /answer one[^]*answer two[^]*reply three/);
  assert.doesNotMatch(await carriedIn(), /before any text|four/);
  await say(own.id, "user", "off topic");
  await say(own.id, "assistant", "very off topic", mia.id);
  await reply({ userMessage: "*Still waiting.*" });
  await say(own.id, "user", "tell them I'm late");
  await say(own.id, "assistant", "will do", mia.id, {
    sentInfluences: [{ influenceId: "late", targetChatId: second.id, content: "Ylli is late." }],
  });
  await say(own.id, "user", "anyway, about that film");
  await reply({ userMessage: "*I order again.*" });
  assert.match(await carriedIn(), /tell them I'm late\n\[Mia\]: will do\n\[End/);
  assert.doesNotMatch(await carriedIn(), /off topic|that film/);

  // A Roleplay turn between the player's text and the reply that passes it on: the card still has both. Nothing of
  // it enters the story before that, and a round nobody passes on never does.
  await say(own.id, "assistant", "which one?", mia.id);
  await say(own.id, "user", "can you bring the umbrella?");
  await reply({ userMessage: "*I look outside.*" });
  assert.doesNotMatch(await carriedIn(), /umbrella/);
  await say(own.id, "assistant", "sure, bringing it", mia.id, {
    sentInfluences: [{ influenceId: "rain", targetChatId: second.id, content: "Mia brings the umbrella." }],
  });
  await reply({ userMessage: "*Rain starts.*" });
  assert.match(await carriedIn(), /bring the umbrella\?\n\[Mia\]: sure, bringing it\n\[End/);
  assert.doesNotMatch(await carriedIn(), /that film/);
  await say(own.id, "user", "did you see that match?");
  await reply({ userMessage: "*I yawn.*" });
  await say(own.id, "assistant", "what a match", mia.id);
  await say(own.id, "user", "I'm at the door");
  await reply({ userMessage: "*I stretch.*" });
  await say(own.id, "assistant", "come in", mia.id, {
    sentInfluences: [{ influenceId: "door", targetChatId: second.id, content: "Ylli is at the door." }],
  });
  await reply({ userMessage: "*I knock.*" });
  assert.match(await carriedIn(), /I'm at the door\n\[Mia\]: come in\n\[End/);
  assert.doesNotMatch(await carriedIn(), /match/);
  assert.equal((await carriedIn()).split("umbrella?").length, 2, "carried once");
  // Deleted, it doesn't come back, also while a newer round is still open.
  const doorCard = (await chats.listMessages(second.id)).find((item) => item.content.includes("at the door"))!;
  await chats.removeMessage(doorCard.id);
  await say(own.id, "user", "nice place");
  await reply({ userMessage: "*I look around.*" });
  assert.doesNotMatch(await carriedIn(), /at the door|nice place/);

  // A reply whose "Text from" card was saved, but not the mark on the reply, is in the story once.
  await textFromStory(own.id, mia.id);
  await say(own.id, "user", "did it arrive?");
  const answered = await say(own.id, "assistant", "got your text", mia.id);
  await say(second.id, "assistant", "[Text message from Mia to Ylli]\ngot your text\n[End of text message]", null, {
    roleplayDmReply: {
      chatId: own.id,
      messageId: answered.id,
      personaDmMessageId: "text",
      characterId: mia.id,
      characterName: "Mia",
      private: true,
    },
  });
  await reply({ userMessage: "*I read it.*" });
  assert.match(await carriedIn(), /did it arrive\?/);
  assert.doesNotMatch(await carriedIn(), /got your text/);

  // Both previews of a DM chat show the commands that reach the story.
  prompts.length = 0;
  const chatPreview = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: group.id, userMessage: "hey" },
  });
  assert.equal(chatPreview.statusCode, 200, chatPreview.body);
  assert.match(prompts.join("\n"), /\[influence: summary=[^]*\[note: text=/);
  const peek = await app.inject({ method: "POST", url: `/api/chats/${group.id}/peek-prompt`, payload: {} });
  assert.equal(peek.statusCode, 200, peek.body);
  assert.match(peek.body, /\[influence: summary=[^]*\[note: text=/);

  // Both previews say what time it is, as a reply's prompt does: the real clock, and the story's while a text from it
  // is being answered (#11182). The dry run counts its unsaved message as a round.
  const previewOf = async (chatId: string, userMessage: string) => {
    prompts.length = 0;
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId, userMessage },
    });
    assert.equal(response.statusCode, 200, response.body);
    return prompts.join("\n");
  };
  const peekPrompt = async (chatId: string) => {
    const response = await app.inject({ method: "POST", url: `/api/chats/${chatId}/peek-prompt`, payload: {} });
    assert.equal(response.statusCode, 200, response.body);
    return response.body;
  };
  const times = (prompt: string) => ({
    real: prompt.split("The current time and date:").length - 1,
    story: prompt.split("The time now is the time in the roleplay").length - 1,
  });
  const clock = (await chats.create({
    ...base,
    name: "DM with Mia",
    mode: "conversation",
    characterIds: [mia.id],
  }))!;
  await chats.patchMetadata(clock.id, { dmOriginChatId: second.id, dmTargetCharacterId: mia.id });
  await say(clock.id, "user", "hi");
  assert.deepEqual(times(await previewOf(clock.id, "hey")), { real: 1, story: 0 });
  assert.deepEqual(times(await peekPrompt(clock.id)), { real: 1, story: 0 });
  // The chat's presence window says the same, with the time on the Roleplay's tracker.
  const { createConversationPresence } =
    await import("../../../packages/server/src/services/conversation/conversation-presence.js");
  const sign = async (chatId: string) => (await createConversationPresence(db).conversationStatuses(chatId))!.storyTime;
  assert.equal(await sign(clock.id), null);
  await textFromStory(clock.id, mia.id);
  assert.deepEqual(await sign(clock.id), { now: null, roundsLeft: 8, roundsOnceHeard: 2 });
  for (let round = 1; round < 8; round++) {
    await say(clock.id, "user", `line ${round}`);
    await say(clock.id, "assistant", `answer ${round}`, mia.id);
  }
  const eighth = await previewOf(clock.id, "the eighth");
  assert.deepEqual(times(eighth), { real: 0, story: 1 });
  await say(clock.id, "user", "the eighth");
  assert.deepEqual(times(await peekPrompt(clock.id)), { real: 0, story: 1 });
  assert.equal((await sign(clock.id))?.roundsLeft, 1);
  await say(clock.id, "assistant", "answer 8", mia.id);
  assert.equal(await sign(clock.id), null, "the next message is on real time");
  assert.deepEqual(
    times(await previewOf(clock.id, "the ninth")),
    { real: 1, story: 0 },
    "the unsaved message is round 9",
  );

  // After the eighth reply the chat is back on real time.
  await say(clock.id, "user", "the ninth");

  // A prompt that places the block itself has it once, there.
  const placed = async (customSystemPrompt: string) => {
    await chats.patchMetadata(clock.id, { customSystemPrompt });
    return [await previewOf(clock.id, "hey"), await peekPrompt(clock.id)];
  };
  for (const prompt of await placed("Be brief. {{context}} END")) {
    assert.deepEqual(times(prompt), { real: 1, story: 0 });
    assert.match(prompt, /Be brief\.[^]*The current time and date:[^]*END/);
    assert.doesNotMatch(prompt, /\{\{context/);
  }
  for (const prompt of await placed("Be brief. {{#if context}}NOW {{context}}{{/if}} END"))
    assert.match(prompt, /Be brief\. NOW [^]*The current time and date:[^]*END/);

  // The DM chats don't read their own texts back as story events, and no other chat learns them here.
  const card = (await cards())[0]!;
  for (const chatId of [group.id, "another-chat"]) {
    const event = await roleplayRowEvent(card, {
      reader: { chatId, characterIds: new Set([raven.id]) },
      personaName: "Ylli",
      characterName: async () => "Raven",
      chatInfo: async () => null,
    });
    assert.equal(event, null);
  }

  // Advanced Memory reads text rows as story; other system rows stay out, so do text rows from before the marker.
  const row = (id: string, extra: Record<string, unknown>) => ({
    id,
    chatId: roleplay.id,
    role: "system",
    characterId: null,
    content: "text",
    activeSwipeIndex: 0,
    createdAt: "2026-12-19T00:00:00.000Z",
    extra: JSON.stringify(extra),
  });
  const selected = selectAdvancedMemoryMessages(
    [
      row("texts", extraOf(card)),
      row("dm", { ...STORY_TEXT_ROW_EXTRA, roleplayPersonaDm: {} }),
      row("old-dm", { roleplayPersonaDm: {} }),
      row("notice", {}),
    ] as never,
    normalizeAdvancedMemorySettings({}),
    [raven.id],
    false,
  );
  assert.deepEqual(
    selected.map(({ id }) => id),
    ["texts", "dm"],
  );
} finally {
  await app.close();
  provider.closeAllConnections();
  await new Promise<void>((done) => provider.close(() => done()));
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}

console.log("story texts regression passed");
process.exit(0);
