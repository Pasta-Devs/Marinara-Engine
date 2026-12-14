import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("group-mentions");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");

let outputs: string[] = [];
const prompts: string[] = [];
const provider = await startFakeProvider((request, response, raw) => {
  const body = JSON.parse(raw || "{}");
  if (request.url?.endsWith("/api/extra/abort")) {
    response.writeHead(200).end("{}");
    return;
  }
  prompts.push(JSON.stringify(body.messages));
  const content = outputs.shift();
  assert.notEqual(content, undefined, "mentions must not create an unbounded chain");
  writeEventStream(response, [{ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] }, "[DONE]"]);
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  const connection = await createConnectionsStorage(db).create({
    name: "Mention fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: `${provider.origin}/v1`,
    maxTokensOverride: 256,
    maxContext: 8192,
  });
  assert(connection);
  const cast = await Promise.all(
    ["Alice", "Bob", "Charlie Brown"].map((name) =>
      createCharactersStorage(db).create(
        characterDataSchema.parse({
          name,
          extensions: {
            convoDisplayName: name === "Bob" ? "Bobby" : name,
            conversationStatusOverride: { status: "online", createdAt: new Date().toISOString() },
          },
        }),
      ),
    ),
  );
  assert(cast.every(Boolean));
  const [alice, bob, charlie] = cast as Array<{ id: string }>;
  const presets = createPromptsStorage(db);
  const preset = await presets.create({ name: "Mention fixture", parameters: { maxTokens: 256, maxContext: 8192 } });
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
    name: "History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  const turn = async (chatId: string, replies: string[], input: Record<string, unknown> = {}) => {
    outputs = [...replies];
    prompts.length = 0;
    const result = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: {
        chatId,
        forCharacterId: alice!.id,
        streaming: true,
        skipPresenceDelay: true,
        ...input,
      },
    });
    assert.equal(result.statusCode, 200, result.body);
    assert(!result.body.includes('"type":"error"'), result.body);
    assert.equal(outputs.length, 0, `every invited speaker should respond: ${result.body}`);
    const events = result.body
      .split("\n")
      .filter((line) => line.startsWith("data: "))
      .map((line) => JSON.parse(line.slice(6)));
    const completed = new Set<string>();
    for (const event of events) {
      if (event.type === "message_saved") completed.add(event.data.characterId);
      if (event.type === "response_queue") {
        assert(
          event.data.characterIds.every((id: string) => !completed.has(id)),
          "the visible response queue must not restore speakers who already replied",
        );
      }
    }
    return events.filter((event) => event.type === "group_turn").map((event) => event.data.characterId);
  };
  for (const mode of ["roleplay", "conversation"] as const) {
    const chat = await chats.create({
      name: "Mention routing",
      mode,
      characterIds: cast.map((character) => character!.id),
      connectionId: connection.id,
      promptPresetId: preset.id,
    });
    assert(chat);
    await chats.patchMetadata(chat.id, {
      enableAgents: false,
      enableMemoryRecall: false,
      groupChatMode: "individual",
      groupResponseOrder: "manual",
      characterExchanges: true,
    });
    await chats.createMessage({ chatId: chat.id, role: "user", content: "What do you think?" });
    assert.deepEqual(
      await turn(chat.id, ["@Bob, your turn.", "Ask @Charlie Brown!", "Thanks, @Alice and @Bob."]),
      [alice!.id, bob!.id, charlie!.id],
      `${mode}: mentions chain once per available character`,
    );
    assert.match(prompts[1]!, /@Bob, your turn/, "the invited speaker sees the handoff");
    assert.match(prompts[2]!, /Ask @Charlie Brown/, "later invitations see preceding replies");
    const handoffInvite = /with @Name to invite their next reply/;
    if (mode === "roleplay") {
      assert.match(prompts[0]!, /Respond ONLY as Alice\./, "Roleplay keeps the reply-as reminder");
      assert(
        prompts.every((prompt) => !handoffInvite.test(prompt)),
        "Roleplay never asks for @-pings (#7319)",
      );
      // Prompt peek shows the prompt saved with the latest reply.
      const peeked = (await chats.listMessages(chat.id)).at(-1)!;
      const cachedPrompt = JSON.stringify(JSON.parse(peeked.extra as string).cachedPrompt);
      assert.match(cachedPrompt, /Respond ONLY as Charlie Brown\./, "prompt peek keeps the reminder");
      assert.doesNotMatch(cachedPrompt, handoffInvite, "prompt peek has no @-ping instruction (#7319)");
    } else {
      assert(
        prompts.every((prompt) => handoffInvite.test(prompt)),
        "Conversation still invites @Name handoffs",
      );
    }
    if (mode === "conversation") {
      assert.deepEqual(
        await turn(chat.id, ["Hello @Bobby!", "Hello."]),
        [alice!.id, bob!.id],
        "display-name mentions route too",
      );
      const characters = createCharactersStorage(db);
      const bobRow = await characters.getById(bob!.id);
      const bobData = JSON.parse(bobRow!.data);
      await characters.update(bob!.id, {
        extensions: {
          ...bobData.extensions,
          conversationStatusOverride: { status: "offline", createdAt: new Date().toISOString() },
        },
      });
      assert.deepEqual(await turn(chat.id, ["Hello @Bobby!"]), [alice!.id], "offline characters stay out of handoffs");
      await characters.update(bob!.id, bobData);
      const { getAutonomousDailyBudget } =
        await import("../../../packages/server/src/services/conversation/autonomous.service.js");
      await chats.patchMetadata(chat.id, {
        autonomousDailyCapOverride: 1,
        autonomousDailyBudget: { date: getAutonomousDailyBudget({}).date, counts: { [bob!.id]: 1 } },
      });
      assert.deepEqual(
        await turn(chat.id, ["Hello @Bob!"], { autonomous: true }),
        [alice!.id],
        "autonomous mentions respect the recipient's daily limit",
      );
      await chats.patchMetadata(chat.id, { autonomousDailyCapOverride: 3, autonomousDailyBudget: null });
      assert.deepEqual(
        await turn(chat.id, ["Hi @Bob and @Charlie Brown!", "Hello."], { autonomous: true }),
        [alice!.id, bob!.id],
        "autonomous handoffs leave the Individual group's last shared check-in of the day (#7055)",
      );
      // Without a schedule, the limit comes from the card's talkativeness, as in /autonomous/check.
      await characters.update(bob!.id, { extensions: { ...bobData.extensions, talkativeness: 0.2 } });
      await chats.patchMetadata(chat.id, {
        autonomousDailyCapOverride: null,
        autonomousDailyBudget: { date: getAutonomousDailyBudget({}).date, counts: { [charlie!.id]: 2 } },
      });
      assert.deepEqual(
        await turn(chat.id, ["Hello @Bob!"], { autonomous: true }),
        [alice!.id],
        "a quiet card's own daily limit stops the handoff (#7055)",
      );
      await characters.update(bob!.id, bobData);
      await chats.patchMetadata(chat.id, { autonomousDailyCapOverride: null, autonomousDailyBudget: null });
    }
    await chats.patchMetadata(chat.id, { inactiveCharacterIds: [bob!.id] });
    assert.deepEqual(
      await turn(chat.id, ["Hello @Bob!"]),
      [alice!.id],
      "mentions never activate an inactive character",
    );
    await chats.patchMetadata(chat.id, { inactiveCharacterIds: [] });
    assert.deepEqual(
      await turn(chat.id, ["Email alice@Bob.com, mention @Nobody or @BobbyLong."]),
      [alice!.id],
      `${mode}: unknown names and email addresses do not route`,
    );
    assert.deepEqual(
      await turn(chat.id, ["@Charlie Brown and @Bob, hello!", "Hello.", "Good day."]),
      [alice!.id, bob!.id, charlie!.id],
      `${mode}: multiple mentions use the existing roster order`,
    );
    await chats.patchMetadata(chat.id, { groupResponseOrder: "sequential" });
    assert.deepEqual(
      await turn(chat.id, ["@Charlie Brown, first!", "Hello.", "Then me."], { forCharacterId: undefined }),
      [alice!.id, charlie!.id, bob!.id],
      `${mode}: mentions prioritize the existing queue without duplicating it`,
    );
    const latest = (await chats.listMessages(chat.id)).at(-1)!;
    await turn(chat.id, ["@Alice and @Charlie Brown."], { forCharacterId: bob!.id, regenerateMessageId: latest.id });
    assert.equal(prompts.length, 1, "a swipe never triggers other speakers");
    await turn(chat.id, ["And @Alice."], { forCharacterId: bob!.id, continueMessageId: latest.id });
    assert.equal(prompts.length, 1, "continuing a reply never routes a new turn");
    await chats.patchMetadata(chat.id, { groupChatMode: "merged" });
    await turn(chat.id, ["@Bob, hello."], { userMessage: "Carry on." });
    assert.equal(prompts.length, 1, "merged mode keeps one generation");
  }
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
process.stdout.write("Group mention routing regressions passed.\n");
