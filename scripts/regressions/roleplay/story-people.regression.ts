// What a DM chat knows about its characters from the Roleplay's Character Tracker (#11202), through the real generate,
// dry-run and Peek routes: everyone there reads mood, outfit and whereabouts. A character who gets their own prompt reads
// only their own thoughts and goal, one prompt for a whole group holds everyone's, and one that writes as the user holds
// nobody's. It is always there, in and out of character, unless the chat's switch is off (#11206).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("story-people");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { buildConversationCurrentContextBlock } =
  await import("../../../packages/server/src/routes/generate/conversation-context-block.js");
const { resolveConversationConnectedChatContext } =
  await import("../../../packages/server/src/routes/generate/conversation-connected-context.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createGameStateStorage } = await import("../../../packages/server/src/services/storage/game-state.storage.js");
const { characterCustomFieldTrackerLockKey, characterDataSchema, characterTrackerLockKey, worldTrackerLockKey } =
  await import("../../../packages/shared/dist/index.js");

type PromptMessage = { role: string; content: unknown };
const requests: PromptMessage[][] = [];
const provider = await startFakeProvider(async (_request, response, raw) => {
  const index = requests.push(JSON.parse(raw || "{}").messages ?? []) - 1;
  writeEventStream(response, [
    { choices: [{ index: 0, delta: { content: `Reply ${index}.` }, finish_reason: "stop" }] },
    "[DONE]",
  ]);
});
const db = await getDB();
const chats = createChatsStorage(db);
const states = createGameStateStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });

const joined = (messages: PromptMessage[]) =>
  messages
    .map(({ content }) => (typeof content === "string" ? content : JSON.stringify(content)))
    .join("\n")
    .replace(/\n\s+/gu, "\n");
const PRIVATE = /_THOUGHT|_GOAL/u;

try {
  const connection = (await createConnectionsStorage(db).create({
    name: "Story people fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 8192,
  }))!;
  const characters = createCharactersStorage(db);
  const character = async (name: string) =>
    (await characters.create(
      characterDataSchema.parse({
        name,
        extensions: { conversationStatusOverride: { status: "online", createdAt: new Date().toISOString() } },
      }),
    ))!.id;
  const [ada, bea, cleo, dot] = [
    await character("Ada"),
    await character("Bea"),
    await character("Cleo"),
    await character("Dot"),
  ];
  const person = (characterId: string, name: string, more: Record<string, unknown> = {}) => ({
    characterId,
    name,
    emoji: "",
    mood: `${name.toUpperCase()}_MOOD`,
    appearance: `${name.toUpperCase()}_LOOKS`,
    outfit: `${name.toUpperCase()}_OUTFIT`,
    thoughts: `${name.toUpperCase()}_THOUGHT`,
    customFields: { Goal: `${name.toUpperCase()}_GOAL`, Rank: `${name.toUpperCase()}_RANK` },
    stats: [],
    ...more,
  });

  /** A Roleplay: Bea, Dot (then still an unnamed-id NPC) and Cleo in the library earlier, Ada and Cleo in the kitchen now. */
  const story = async (options: { meta?: Record<string, unknown>; hidden?: Record<string, boolean> } = {}) => {
    const rp = (await chats.create({ name: "Manor", mode: "roleplay", characterIds: [ada, bea, cleo, dot] }))!.id;
    await chats.patchMetadata(rp, {
      enableAgents: true,
      activeAgentIds: ["world-state", "character-tracker"],
      ...options.meta,
    });
    const scene = async (place: string, time: string, people: unknown[], committed: boolean) => {
      await chats.createMessage({ chatId: rp, role: "user", content: "Go on.", characterId: null });
      const reply = (await chats.createMessage({ chatId: rp, role: "assistant", content: place, characterId: ada }))!;
      await states.create({
        chatId: rp,
        messageId: reply.id,
        swipeIndex: 0,
        date: "Monday",
        time,
        location: place,
        weather: null,
        temperature: null,
        worldCustomFields: [],
        presentCharacters: people,
        recentEvents: [],
        playerStats: null,
        personaStats: null,
        hiddenTrackerFields: options.hidden ?? {},
        committed,
      } as never);
    };
    await scene(
      "Library",
      "8 PM",
      [person(bea, "Bea"), person("npc-dot-1", "Dot"), person(cleo, "Cleo", { mood: "CLEO_OLD_MOOD" })],
      true,
    );
    // The newest reply's state is not committed before the next message.
    await scene("Kitchen", "9 PM", [person(ada, "Ada"), person(cleo, "Cleo")], false);
    return rp;
  };
  const texts = async (rp: string, characterIds: string[], meta: Record<string, unknown> = {}) => {
    const chat = (await chats.create({
      name: "Texts",
      mode: "conversation",
      characterIds,
      connectionId: connection.id,
    }))!.id;
    await chats.connectChats(rp, chat);
    await chats.patchMetadata(chat, {
      enableAgents: false,
      enableTools: false,
      enableMemoryRecall: false,
      linkedRoleplayInStory: true,
      ...meta,
    });
    // The text from the story that puts the chat on the story's time.
    const dm = (await chats.createMessage({
      chatId: chat,
      role: "assistant",
      content: "You up?",
      characterId: characterIds[0]!,
    }))!;
    await chats.updateMessageExtra(dm.id, { roleplayDmOrigin: { sourceChatId: rp } });
    return chat;
  };
  const post = async (url: string, payload: Record<string, unknown>) => {
    const result = await app.inject({ method: "POST", url, payload });
    assert.equal(result.statusCode, 200, result.body);
    assert(!result.body.includes('"type":"error"'), result.body);
    return result;
  };
  const send = async (chatId: string, extra: Record<string, unknown> = {}) => {
    requests.length = 0;
    await post("/api/generate/", { chatId, userMessage: "Hello there.", streaming: true, ...extra });
    return requests.map(joined);
  };
  const dryRun = async (chatId: string, extra: Record<string, unknown> = {}) =>
    joined(
      (await post("/api/generate/dryRun", { chatId, returnPrompt: true, userMessage: "Hi.", ...extra })).json().prompt
        .messages,
    );
  const peek = async (chatId: string) =>
    joined((await post(`/api/chats/${chatId}/peek-prompt`, { current: true })).json().messages);

  // ── One to one ───────────────────────────────────────────────────────────────
  const rp = await story();
  const solo = await texts(rp, [ada]);
  const ADA_NOW = "- Ada (in the scene now; location: Kitchen; mood: ADA_MOOD; outfit: ADA_OUTFIT)";
  for (const prompt of [await dryRun(solo), await peek(solo), (await send(solo))[0]!]) {
    assert(prompt.includes(ADA_NOW), prompt);
    assert.match(prompt, /<characters>\nHow the roleplay last showed the characters in this chat:\n- Ada/u);
    assert.match(
      prompt,
      /<context>[^]*Your thoughts in the roleplay right now: ADA_THOUGHT\nYour goal [^\n]*ADA_GOAL/u,
    );
    assert.doesNotMatch(prompt, /BEA_|CLEO_|DOT_|ADA_LOOKS|ADA_RANK/u, "only this chat's people, only these fields");
  }
  // Writing as the user, no character's thoughts are in the prompt.
  const asUser = await dryRun(solo, { impersonate: true });
  assert(asUser.includes(ADA_NOW), asUser);
  assert.doesNotMatch(asUser, PRIVATE);
  const mine = (await chats.listMessages(solo)).find((message) => message.role === "user")!;
  const [rewritten] = await send(solo, { userMessage: null, regenerateMessageId: mine.id });
  assert(rewritten?.includes(ADA_NOW), rewritten);
  assert.doesNotMatch(rewritten, PRIVATE);
  const rewrittenPreview = await dryRun(solo, { userMessage: null, regenerateMessageId: mine.id });
  assert(rewrittenPreview.includes(ADA_NOW), rewrittenPreview);
  assert.doesNotMatch(rewrittenPreview, PRIVATE, "the dry run of it agrees");

  // Someone who left: what the story last showed, marked as then. Dot was tracked as an NPC and is found by their card.
  for (const [id, name] of [
    [bea, "Bea"],
    [dot, "Dot"],
  ] as const) {
    const key = name.toUpperCase();
    const prompt = await dryRun(await texts(await story(), [id]));
    assert(
      prompt.includes(
        `- ${name} (not in the scene now; last seen: Library, 8 PM, Monday; mood then: ${key}_MOOD; outfit then: ${key}_OUTFIT)`,
      ),
      prompt,
    );
    assert.match(prompt, new RegExp(`Your thoughts when the roleplay last showed you: ${key}_THOUGHT`, "u"));
  }

  // ── Groups ───────────────────────────────────────────────────────────────────
  const group = await texts(await story(), [ada, bea], {
    groupChatMode: "individual",
    groupResponseOrder: "sequential",
  });
  const replies = await send(group);
  assert.equal(replies.length, 2, "both answer");
  const saved = await chats.listMessages(group);
  for (const [id, own, other] of [
    [ada, "ADA", "BEA"],
    [bea, "BEA", "ADA"],
  ] as const) {
    // The saved reply says whose prompt it was: the provider numbers its answers.
    const prompt = replies.find((_, index) =>
      saved.some((message) => message.characterId === id && message.content.includes(`Reply ${index}.`)),
    );
    assert(prompt, `${own} answered`);
    assert(prompt.includes(`${own}_THOUGHT`) && prompt.includes(`${own}_GOAL`), `${own} gets their own thoughts`);
    assert(prompt.includes(`mood: ADA_MOOD`) && prompt.includes("mood then: BEA_MOOD"), "everyone reads the moods");
    assert.doesNotMatch(prompt, new RegExp(`${other}_THOUGHT|${other}_GOAL`, "u"), `${own} reads none of ${other}'s`);
  }
  assert.doesNotMatch(await peek(group), PRIVATE, "Peek's shared prompt belongs to no one in particular");
  const ADA_FULL = `${ADA_NOW.slice(0, -1)}; thoughts: ADA_THOUGHT; goal: ADA_GOAL)`;
  const merged = await texts(await story(), [ada, bea], { groupChatMode: "merged" });
  for (const prompt of [...(await send(merged)), await dryRun(merged), await peek(merged)]) {
    assert(prompt.includes(ADA_FULL), prompt);
    assert.match(prompt, /- Bea \(not in the scene now;[^\n]*; thoughts then: BEA_THOUGHT; goal then: BEA_GOAL\)/u);
    assert.match(prompt, /the other characters don't know them/u);
    assert.doesNotMatch(prompt, /Your thoughts|Your goal/u);
  }
  // Writing as the user, also from one prompt for everyone.
  for (const chatId of [merged, solo]) {
    const own = (await chats.listMessages(chatId)).find((message) => message.role === "user")!;
    for (const prompt of [
      ...(await send(chatId, { userMessage: null, regenerateMessageId: own.id })),
      await dryRun(chatId, { impersonate: true }),
    ]) {
      assert(prompt.includes("ADA_MOOD"), prompt);
      assert.doesNotMatch(prompt, PRIVATE);
    }
  }

  // A merged group stays a group when the other card is gone.
  const halfGone = await texts(await story(), [ada, "deleted-card"], { groupChatMode: "merged" });
  for (const prompt of [...(await send(halfGone)), await dryRun(halfGone), await peek(halfGone)]) {
    assert(prompt.includes(ADA_FULL), prompt);
    assert.doesNotMatch(prompt, /Your thoughts/u, "one readable card does not make it a one-to-one chat");
  }

  // The chat lost a character while a reply was being made: the characters the reply is for still decide.
  const { ownStoryLines } = await resolveConversationConnectedChatContext({
    chatId: solo,
    characterIds: [ada, bea],
    repliesIndividually: true,
    connectedChatId: rp,
    messages: await chats.listMessages(solo),
    chatMeta: { linkedRoleplayInStory: true },
    personaName: "Fel",
    chats,
    chars: characters,
    gameStateStore: states,
    agentsStore: createAgentsStorage(db),
    wrapFormat: "xml",
  });
  assert.equal(ownStoryLines.byCharacter.size, 2);
  assert.equal(ownStoryLines.soleCharacterId, null);

  // A reply by someone whose card is gone gets nobody's thoughts, also when only one character is left.
  const contextFor = (primaryCharacterId: string | null) =>
    buildConversationCurrentContextBlock({
      nowInstant: new Date(),
      convoCharInfo: [{ charId: ada, name: "Ada", status: "online", activity: "" }],
      finalMessages: [],
      personaName: "Fel",
      ownStoryLines: { byCharacter: new Map([[ada, ["ADA_THOUGHT"]]]), soleCharacterId: ada },
      primaryCharacterId,
      wrapFormat: "xml",
    });
  assert.match(contextFor(null), PRIVATE);
  assert.doesNotMatch(contextFor("gone"), PRIVATE);

  // ── Out of character, and the switch ─────────────────────────────────────────
  // Switched in the middle of an exchange: real time again, and the same people as the parts they play.
  const REAL_TIME = /The current time and date:/u;
  await chats.patchMetadata(solo, { linkedRoleplayInStory: false });
  for (const prompt of [await dryRun(solo), await peek(solo), (await send(solo))[0]!]) {
    assert.match(prompt, REAL_TIME);
    assert.match(prompt, /<scene>\nThe scene in the roleplay now, not where or when this chat is:\nLocation: Kitchen/u);
    assert.match(
      prompt,
      /<characters>\nHow the roleplay last showed the characters played by the people in this chat\./u,
    );
    assert(prompt.includes(ADA_NOW), prompt);
    assert.match(prompt, /Your character's thoughts in the roleplay right now: ADA_THOUGHT\nYour character's goal/u);
    assert.doesNotMatch(prompt, /Your thoughts/u);
  }
  // Off, in either kind of link: no scene, nobody, no thoughts. What happened there still is.
  const setSwitch = async (chatId: string, linkedRoleplayStateShared: unknown) =>
    (
      await app.inject({
        method: "PATCH",
        url: `/api/chats/${chatId}/metadata`,
        payload: { linkedRoleplayStateShared },
      })
    ).statusCode;
  assert.equal(await setSwitch(solo, "no"), 400);
  for (const chatId of [solo, merged]) {
    assert.equal(await setSwitch(chatId, false), 200);
    for (const prompt of [await dryRun(chatId), await peek(chatId), (await send(chatId))[0]!]) {
      assert.match(prompt, /<recent_messages>[^]*Kitchen/u);
      assert.doesNotMatch(prompt, /ADA_|BEA_|<characters>|<scene>/u);
    }
    assert.equal(await setSwitch(chatId, true), 200);
  }
  await chats.patchMetadata(solo, { linkedRoleplayInStory: true });
  assert((await dryRun(solo)).includes(ADA_NOW), "and back");
  // A private chat that the Roleplay opened has no link, and goes by the same switch.
  const privateChat = await texts(await story(), [ada]);
  const origin = (await chats.getById(privateChat))!.connectedChatId;
  await chats.disconnectChat(privateChat);
  await chats.patchMetadata(privateChat, { dmOriginChatId: origin, dmTargetCharacterId: ada });
  const privatePrompt = await dryRun(privateChat);
  assert(privatePrompt.includes(ADA_NOW) && privatePrompt.includes("Location: Kitchen"), privatePrompt);
  assert.match(privatePrompt, /Your thoughts in the roleplay right now: ADA_THOUGHT/u);
  await setSwitch(privateChat, false);
  assert.doesNotMatch(await dryRun(privateChat), /ADA_|<characters>|<scene>/u);
  // An out-of-character group: one prompt for all holds everyone's, each character's own only theirs.
  await chats.patchMetadata(merged, { linkedRoleplayInStory: false });
  const mergedOoc = await dryRun(merged);
  assert(mergedOoc.includes(ADA_FULL) && mergedOoc.includes("thoughts then: BEA_THOUGHT"), mergedOoc);
  assert.match(mergedOoc, /characters played by the people in this chat/u);
  await chats.patchMetadata(group, { linkedRoleplayInStory: false });
  for (const prompt of await send(group)) {
    assert.match(prompt, /Your character's thoughts[^\n]*(?:ADA|BEA)_THOUGHT/u);
    assert(!(prompt.includes("ADA_THOUGHT") && prompt.includes("BEA_THOUGHT")), prompt);
  }
  // Off does not take the story's clock away while a text is answered.
  const clockOnly = await texts(await story(), [ada], { linkedRoleplayStateShared: false });
  const clockPrompt = await dryRun(clockOnly);
  assert.doesNotMatch(clockPrompt, REAL_TIME);
  assert.doesNotMatch(clockPrompt, /ADA_/u);

  // No text from the story to answer: the chat is on real time, and still knows its people.
  const quiet = await texts(await story(), [ada]);
  for (const message of await chats.listMessages(quiet)) await chats.removeMessage(message.id);
  const quietPrompt = await dryRun(quiet);
  assert.match(quietPrompt, REAL_TIME);
  assert(quietPrompt.includes(ADA_NOW) && quietPrompt.includes("Your thoughts in the roleplay right now"), quietPrompt);

  // A running scene has no choice: its people are the ones in the chat.
  const sceneChat = await texts(
    await story({ meta: { sceneStatus: "active", roleplayDmCommandsEnabled: false } }),
    [ada],
    {
      linkedRoleplayInStory: false,
    },
  );
  const scenePrompt = await dryRun(sceneChat);
  assert(scenePrompt.includes(ADA_NOW), scenePrompt);
  assert.doesNotMatch(scenePrompt, /played by|Your character's|not where or when/u);

  // ── When nobody is read ──────────────────────────────────────────────────────
  // A character who left the Roleplay is no longer one of its people, though old states still hold them.
  const left = await story();
  const leftTexts = await texts(left, [ada, bea], { groupChatMode: "merged" });
  await chats.update(left, { characterIds: [ada, cleo, dot] });
  const afterLeaving = await dryRun(leftTexts);
  assert(afterLeaving.includes(ADA_FULL), afterLeaving);
  assert.doesNotMatch(afterLeaving, /BEA_/u);
  // The Character Tracker is off in the Roleplay: what it saved before must not read as now.
  for (const meta of [{ activeAgentIds: ["world-state"] }, { enableAgents: false }]) {
    assert.doesNotMatch(await dryRun(await texts(await story({ meta }), [ada])), /ADA_/u);
  }

  // ── Fields that stay out ─────────────────────────────────────────────────────
  const beaRow = { characterId: bea, name: "Bea" };
  const hidden = await dryRun(
    await texts(
      await story({
        hidden: {
          [characterTrackerLockKey(beaRow, 0, "mood")]: true,
          [characterTrackerLockKey(beaRow, 0, "thoughts")]: true,
          [characterCustomFieldTrackerLockKey(beaRow, 0, "Goal", "value")]: true,
          [worldTrackerLockKey("location")]: true,
        },
      }),
      [bea],
    ),
  );
  assert(hidden.includes("- Bea (not in the scene now; last seen: 8 PM, Monday; outfit then: BEA_OUTFIT)"), hidden);
  assert.doesNotMatch(hidden, PRIVATE);
  const hiddenPlace = await dryRun(
    await texts(await story({ hidden: { [worldTrackerLockKey("location")]: true } }), [ada]),
  );
  assert(hiddenPlace.includes("- Ada (in the scene now; mood: ADA_MOOD"), hiddenPlace);
  // Hidden under the id the NPC had before it was known as the card.
  const dotHidden = await dryRun(
    await texts(
      await story({
        hidden: {
          [characterTrackerLockKey({ characterId: "npc-dot-1", name: "Dot" }, 0, "thoughts")]: true,
          [characterCustomFieldTrackerLockKey({ characterId: "npc-dot-1", name: "Dot" }, 0, "Goal", "value")]: true,
        },
      }),
      [dot],
    ),
  );
  assert(dotHidden.includes("DOT_MOOD"));
  assert.doesNotMatch(dotHidden, PRIVATE);
  // Without the World State tracker the saved place and time are old.
  const noWorld = await dryRun(
    await texts(await story({ meta: { activeAgentIds: ["character-tracker"] } }), [ada, bea]),
  );
  assert(noWorld.includes("- Ada (in the scene now; mood: ADA_MOOD"), noWorld);
  assert(noWorld.includes("- Bea (not in the scene now; mood then: BEA_MOOD"), noWorld);
  // Switched off in the Character Tracker's settings.
  await createAgentsStorage(db).create({
    type: "character-tracker",
    name: "Character Tracker",
    description: "",
    phase: "post_processing",
    enabled: true,
    connectionId: null,
    promptTemplate: "",
    settings: { characterFieldsOff: ["outfit", "thoughts"] },
  } as never);
  const fieldsOff = await dryRun(solo);
  assert(fieldsOff.includes("- Ada (in the scene now; location: Kitchen; mood: ADA_MOOD)"), fieldsOff);
  assert.doesNotMatch(fieldsOff, /ADA_THOUGHT/u);
  assert.match(fieldsOff, /ADA_GOAL/u);

  console.log("Story people regression passed.");
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
