// Influences a linked Conversation passes to its Roleplay (#10825): the reply that uses one keeps it (a swipe replays
// it, later turns remember it), it is marked used only after that reply is saved, the turn that uses it sees the texts
// that led to it, and Peek shows it without using it up.
import assert from "node:assert/strict";

const { injectConnectedConversationPromptBlocks } =
  await import("../../../packages/server/src/routes/generate/connected-conversation-injections.js");
const { postProcessMessages } = await import("../../../packages/server/src/routes/generate/generate-route-utils.js");
const { dropPromptHistoryMessages } =
  await import("../../../packages/server/src/services/generation/prompt-message-scope.js");
const { conversationPromptHistoryContent } =
  await import("../../../packages/server/src/routes/generate/conversation-prompt-formatting.js");
const { handleConversationSideEffectCommand } =
  await import("../../../packages/server/src/services/generation/conversation-side-effect-command-runtime.js");
const { getRoleplayConnectedInfluences, getRoleplayStoryInfluence, getConversationSentInfluences } =
  await import("../../../packages/shared/src/types/roleplay-command.js");

type Influence = { id: string; content: string; sourceChatId: string; anchorMessageId: string | null; used: boolean };

function makeStore() {
  const influences: Influence[] = [];
  const chatsById: Record<string, { mode: string; name: string; connectedChatId: string | null; metadata: unknown }> = {
    rp: { mode: "roleplay", name: "Night Market", connectedChatId: "dm", metadata: {} },
    dm: { mode: "conversation", name: "Texts with Raven", connectedChatId: "rp", metadata: {} },
    game: { mode: "game", name: "Dungeon", connectedChatId: "dm", metadata: {} },
  };
  const long = "x".repeat(400);
  const messages = [
    { id: "c1", role: "user", characterId: null, content: "too old to show", extra: {} },
    { id: "c2", role: "assistant", characterId: "raven", content: "where are you", extra: {} },
    { id: "c3", role: "user", characterId: null, content: "hidden from the model", extra: { hiddenFromAI: true } },
    { id: "c4", role: "user", characterId: null, content: "on my way, five minutes", extra: {} },
    { id: "c5", role: "assistant", characterId: "raven", content: long, extra: {} },
    { id: "c6", role: "assistant", characterId: "raven", content: "hurry up", extra: {} },
    { id: "c7", role: "user", characterId: null, content: "after the anchor", extra: {} },
  ];
  const store = {
    influences,
    async listPendingInfluences(chatId: string) {
      return influences
        .filter((row) => !row.used && (chatId === "rp" || chatId === "game"))
        .map(({ used: _used, ...row }) => row);
    },
    async markInfluenceConsumed(id: string) {
      const row = influences.find((item) => item.id === id);
      if (row) row.used = true;
    },
    async listNotes() {
      return [];
    },
    async getById(chatId: string) {
      return chatsById[chatId] ?? null;
    },
    async listMessages(chatId: string) {
      return chatId === "dm" ? messages : [];
    },
  };
  return store;
}

const characterName = async (id: string) => (id === "raven" ? "Raven" : null);
const promptOf = () => [
  { role: "system" as const, content: "You narrate." },
  { role: "user" as const, content: "I walk in." },
];

// --- A reply uses the queue: the block names it and the texts that led to it; it stays queued until the save.
{
  const store = makeStore();
  store.influences.push({
    id: "i1",
    content: "Ylli promised Raven he'd come.",
    sourceChatId: "dm",
    anchorMessageId: "c6",
    used: false,
  });
  const finalMessages = promptOf();
  const use = await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: "dm",
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages,
    influenceMode: "queue",
    personaName: "Ylli",
    characterName,
  });
  const block = finalMessages.find((message) => message.content.includes("<ooc_influences>"))!.content;
  assert.match(block, /- Ylli promised Raven he'd come\./);
  assert.match(block, /\[Raven\]: where are you/);
  assert.match(block, /\[Ylli\]: on my way, five minutes/);
  assert.match(block, /\[Raven\]: hurry up/);
  assert.match(block, new RegExp(`\\[Raven\\]: ${"x".repeat(300)}…`), "a long text is cut at 300 characters");
  assert.ok(!block.includes("too old to show"), "only the last four texts up to the anchor");
  assert.ok(!block.includes("hidden from the model"));
  assert.ok(!block.includes("after the anchor"));
  // Maintainer-requested behavior change (#10870): the block now sits as its own positioned user injection
  // (`contextKind: "injection"`) right before the last user turn instead of mutating that history message, so
  // history re-wrapping never swallows it into <last_message> and Peek Prompt splits it into its own section.
  assert.ok(
    finalMessages.every((message) => message.role === "user" || !message.content.includes("<ooc_influences>")),
    "no separate system message for the block",
  );
  assert.equal(finalMessages.at(-2)!.role, "user");
  assert.equal((finalMessages.at(-2) as { contextKind?: string }).contextKind, "injection");
  assert.ok(finalMessages.at(-2)!.content.startsWith("<ooc_influences>"));
  assert.equal(finalMessages.at(-1)!.role, "user");
  assert.equal(finalMessages.at(-1)!.content, "I walk in.");
  const merged = postProcessMessages(finalMessages, { strictRoleFormatting: true });
  assert.equal(merged.at(-1)!.role, "user");
  assert.ok(merged.at(-1)!.content.startsWith("<ooc_influences>"));
  assert.ok(merged.at(-1)!.content.endsWith("\n\nI walk in."));
  assert.deepEqual(use.influences, [
    {
      id: "i1",
      content: "Ylli promised Raven he'd come.",
      sourceChatId: "dm",
      sourceChatName: "Texts with Raven",
      anchorMessageId: "c6",
      characterName: "Raven",
      inWorld: false,
    },
  ]);
  assert.equal(store.influences[0]!.used, false, "a reply that fails before its save leaves the influence queued");
  await use.consume();
  assert.equal(store.influences[0]!.used, true, "saved: marked used");

  // What the reply saved keeps it in the narrator's history on later turns, without the texts.
  const history = conversationPromptHistoryContent(
    { role: "assistant", content: "Raven looks up.", extra: { connectedInfluences: use.influences } },
    "roleplay",
  );
  assert.equal(
    history,
    'Out-of-character note from "Texts with Raven": Ylli promised Raven he\'d come.\n\nRaven looks up.',
  );
}

// --- A swipe replays what the reply it replaces used; it never takes new ones, and an empty list means none.
{
  const store = makeStore();
  store.influences.push({
    id: "new",
    content: "Arrived after the reply.",
    sourceChatId: "dm",
    anchorMessageId: "c6",
    used: false,
  });
  const saved = [
    {
      id: "old",
      content: "Raven is waiting outside.",
      sourceChatId: "dm",
      sourceChatName: "Texts with Raven",
      anchorMessageId: "c6",
      characterName: "Raven",
      inWorld: false,
    },
  ];
  const finalMessages = promptOf();
  const use = await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: "dm",
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages,
    influenceMode: "replay",
    replayExtra: { connectedInfluences: saved },
    personaName: "Ylli",
    characterName,
  });
  const block = finalMessages.find((message) => message.content.includes("<ooc_influences>"))!.content;
  assert.match(block, /- Raven is waiting outside\./);
  assert.match(block, /\[Raven\]: hurry up/, "the swipe gets the same texts");
  assert.ok(!block.includes("Arrived after the reply."));
  assert.deepEqual(use.influences, saved, "the swipe saves the same list again");
  await use.consume();
  assert.equal(store.influences[0]!.used, false, "a swipe leaves the queue alone");

  const none = promptOf();
  const empty = await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: "dm",
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages: none,
    influenceMode: "replay",
    replayExtra: {},
  });
  assert.ok(
    !none.some((message) => message.content.includes("<ooc_influences>")),
    "a reply that used none replays none",
  );
  assert.deepEqual(empty.influences, []);

  // The link was removed since: the swipe still uses what the replaced reply used, without the texts around it.
  const unlinked = promptOf();
  const kept = await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: null,
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages: unlinked,
    influenceMode: "replay",
    replayExtra: { connectedInfluences: saved },
  });
  const unlinkedBlock = unlinked.find((message) => message.content.includes("<ooc_influences>"))!.content;
  assert.match(unlinkedBlock, /- Raven is waiting outside./);
  assert.ok(!unlinkedBlock.includes("hurry up"), "no texts once the chats are no longer linked");
  assert.deepEqual(kept.influences, saved, "the swipe keeps the record");

  // Saved as texts in the story: the swipe keeps that wording though the link is gone.
  const inStory = saved.map((row) => ({ ...row, inWorld: true }));
  const unlinkedInWorld = promptOf();
  await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: null,
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages: unlinkedInWorld,
    influenceMode: "replay",
    replayExtra: { connectedInfluences: inStory },
  });
  const storyBlock = unlinkedInWorld.find((message) => message.content.includes("<story_texts>"))?.content ?? "";
  assert.match(storyBlock, /- Raven is waiting outside./, "replayed in-world wording");
  assert.ok(!unlinkedInWorld.some((message) => message.content.includes("<ooc_influences>")));
}

// --- Peek shows the queue and uses up nothing; impersonate and continue take none.
{
  const store = makeStore();
  store.influences.push({
    id: "i1",
    content: "Bring the umbrella.",
    sourceChatId: "dm",
    anchorMessageId: "c6",
    used: false,
  });
  const peek = promptOf();
  const preview = await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: "dm",
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages: peek,
    influenceMode: "preview",
  });
  assert.ok(peek.some((message) => message.content.includes("- Bring the umbrella.")));
  await preview.consume();
  assert.equal(store.influences[0]!.used, false);

  const impersonate = promptOf();
  await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: "dm",
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages: impersonate,
    influenceMode: "none",
  });
  assert.ok(!impersonate.some((message) => message.content.includes("<ooc_influences>")));
  assert.equal(store.influences[0]!.used, false);
}

// --- Only the linked Conversation's own messages give texts and a name; a package's or a Game's stay generic.
{
  const store = makeStore();
  store.influences.push(
    { id: "pkg", content: "A package note.", sourceChatId: "elsewhere", anchorMessageId: "c6", used: false },
    { id: "lost", content: "Its anchor is gone.", sourceChatId: "dm", anchorMessageId: "missing", used: false },
  );
  const finalMessages = promptOf();
  const use = await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: "dm",
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages,
    influenceMode: "queue",
    personaName: "Ylli",
    characterName,
  });
  const block = finalMessages.find((message) => message.content.includes("<ooc_influences>"))!.content;
  assert.ok(!block.includes("hurry up"), "no texts without a verified anchor in the linked chat");
  assert.deepEqual(
    use.influences.map(({ id, sourceChatId, characterName: name }) => [id, sourceChatId, name]),
    [
      ["pkg", null, null],
      ["lost", null, null],
    ],
  );
}

// --- Peek of a Game, even of an impersonate or a regenerate, uses up nothing.
{
  const store = makeStore();
  store.influences.push({ id: "g0", content: "Peeked.", sourceChatId: "dm", anchorMessageId: "c6", used: false });
  for (const influenceMode of ["none", "replay", "preview"] as const) {
    await injectConnectedConversationPromptBlocks({
      chatMode: "game",
      connectedChatId: "dm",
      isSceneChat: false,
      chatId: "game",
      chats: store,
      finalMessages: promptOf(),
      influenceMode,
      readOnly: true,
    });
  }
  assert.equal(store.influences[0]!.used, false);
}

// --- A Game keeps its old behaviour: used at once, no texts, nothing saved on the reply.
{
  const store = makeStore();
  store.influences.push({ id: "g1", content: "Session note.", sourceChatId: "dm", anchorMessageId: "c6", used: false });
  const finalMessages = promptOf();
  const use = await injectConnectedConversationPromptBlocks({
    chatMode: "game",
    connectedChatId: "dm",
    isSceneChat: false,
    chatId: "game",
    chats: store,
    finalMessages,
    influenceMode: "queue",
    personaName: "Ylli",
    characterName,
  });
  const block = finalMessages.find((message) => message.content.includes("<ooc_influences>"))!.content;
  assert.match(block, /outside the game/);
  assert.ok(!block.includes("hurry up"));
  assert.deepEqual(use.influences, []);
  assert.equal(store.influences[0]!.used, true);
}

// --- The Conversation message that passed it on records where it went; a reply that only did that becomes visible.
{
  const extras: Record<string, Record<string, unknown>> = {
    m1: { commandOnly: true, hiddenFromUser: true, hiddenFromAI: true },
  };
  const created: unknown[] = [];
  const storyRows: unknown[] = [];
  const chats = {
    async getById(id: string) {
      return id === "dm"
        ? { connectedChatId: "rp", characterIds: [] }
        : id === "rp"
          ? { connectedChatId: "dm", name: "Night Market", mode: "roleplay" }
          : null;
    },
    async createMessage(input: Record<string, unknown>) {
      storyRows.push(input);
      return input;
    },
    async createInfluence(...args: unknown[]) {
      created.push(args);
      return "inf-1";
    },
    async createNote() {
      return "note-1";
    },
    async updateMessageExtra(
      id: string,
      update: (existing: Record<string, unknown>) => Record<string, unknown> | null,
    ) {
      extras[id] = { ...extras[id], ...update(extras[id] ?? {}) };
      return extras[id];
    },
  };
  const chars = {
    async getById(id: string) {
      return id === "raven" ? { data: { name: "Raven" } } : null;
    },
    async list() {
      return [];
    },
    async update() {
      return null;
    },
  };
  const handled = await handleConversationSideEffectCommand({
    command: { type: "influence", content: "Raven is on her way." } as any,
    characterId: "raven",
    chatId: "dm",
    messageId: "m1",
    chars,
    chats,
  });
  assert.equal(handled, true);
  assert.deepEqual(created, [["dm", "rp", "Raven is on her way.", "m1"]]);
  assert.deepEqual(getConversationSentInfluences(extras.m1!), [
    { influenceId: "inf-1", targetChatId: "rp", targetChatName: "Night Market", content: "Raven is on her way." },
  ]);
  assert.equal(extras.m1!.hiddenFromUser, false);
  assert.equal(extras.m1!.hiddenFromAI, true, "the command text stays out of the model's view");
  // The Roleplay gets the card in its story right away, out of the model's view (the reply that uses it carries it).
  assert.equal(storyRows.length, 1);
  const story = storyRows[0] as { chatId: string; role: string; content: string; extra: Record<string, unknown> };
  assert.equal(story.chatId, "rp");
  assert.equal(story.role, "system");
  assert.equal(story.content, "Raven is on her way.");
  assert.equal(story.extra.hiddenFromAI, true);
  assert.deepEqual(getRoleplayStoryInfluence(story.extra), {
    influenceId: "inf-1",
    sourceChatId: "dm",
    sourceChatName: null,
    sourceMessageId: "m1",
    characterId: "raven",
    characterName: "Raven",
    participantIds: [],
  });
}

// --- A reply thread to this Roleplay's DM: the texts start at the DM, older ones are another conversation.
{
  const store = makeStore();
  const rows = await store.listMessages("dm");
  store.listMessages = async (chatId: string) =>
    chatId === "dm"
      ? rows.map((row) => (row.id === "c5" ? { ...row, extra: { roleplayDmOrigin: { sourceChatId: "rp" } } } : row))
      : [];
  store.influences.push({ id: "t1", content: "On my way.", sourceChatId: "dm", anchorMessageId: "c6", used: false });
  const finalMessages = promptOf();
  await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: "dm",
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages,
    influenceMode: "queue",
    personaName: "Ylli",
    characterName,
  });
  const block = finalMessages.find((message) => message.content.includes("<ooc_influences>"))!.content;
  assert.match(block, /\[Raven\]: hurry up/);
  assert.match(block, /\[Raven\]: x{10}/, "the DM itself is in");
  assert.ok(!block.includes("where are you"), "texts before the DM are left out");
  assert.ok(!block.includes("on my way, five minutes"));
}

// --- Many hidden rows after the DM: the search still finds it, so the old text stays out.
{
  const store = makeStore();
  const hidden = Array.from({ length: 12 }, (_, index) => ({
    id: `h${index}`,
    role: "assistant",
    characterId: "raven",
    content: `hidden ${index}`,
    extra: { hiddenFromAI: true },
  }));
  const rows = [
    { id: "old", role: "user", characterId: null, content: "an older, unrelated text", extra: {} },
    {
      id: "dm1",
      role: "assistant",
      characterId: "raven",
      content: "the DM",
      extra: { roleplayDmOrigin: { sourceChatId: "rp" } },
    },
    ...hidden,
    { id: "a1", role: "assistant", characterId: "raven", content: "see you there", extra: {} },
  ];
  store.listMessages = async (chatId: string) => (chatId === "dm" ? rows : []);
  store.influences.push({ id: "t2", content: "Coming.", sourceChatId: "dm", anchorMessageId: "a1", used: false });
  const finalMessages = promptOf();
  await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: "dm",
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages,
    influenceMode: "queue",
    personaName: "Ylli",
    characterName,
  });
  const block = finalMessages.find((message) => message.content.includes("<ooc_influences>"))!.content;
  assert.match(block, /\[Raven\]: the DM/);
  assert.match(block, /\[Raven\]: see you there/);
  assert.ok(!block.includes("an older, unrelated text"), block);
  assert.ok(!block.includes("hidden 0"), block);
}

// --- History scoping (`dropPromptHistoryMessages` -> `reassignHistoryLastMessageWrapper`) must leave
//     `<story_texts>` outside `<last_message>` without creating nested `<last_message>` tags (#10870).
{
  const store = makeStore();
  store.influences.push({
    id: "s1",
    content: "Raven is waiting outside.",
    sourceChatId: "dm",
    anchorMessageId: "c6",
    used: false,
  });
  store.getById = async (chatId: string) =>
    chatId === "dm"
      ? {
          mode: "conversation",
          name: "Texts with Raven",
          connectedChatId: "rp",
          metadata: {},
        }
      : {
          mode: "roleplay",
          name: "Night Market",
          connectedChatId: "dm",
          metadata: { roleplayDmCommandsEnabled: true },
        };
  const scopedPrompt: Array<{
    role: "system" | "user" | "assistant";
    content: string;
    contextKind?: "history" | "injection";
    sourceMessageId?: string;
  }> = [
    { role: "system", content: "You narrate." },
    { role: "user", content: "<chat_history>\nEarlier turn.", contextKind: "history", sourceMessageId: "m-drop" },
    {
      role: "assistant",
      content: "Earlier reply.\n</chat_history>",
      contextKind: "history",
      sourceMessageId: "m-keep-1",
    },
    {
      role: "user",
      content: "<last_message>\nI walk in.\n</last_message>",
      contextKind: "history",
      sourceMessageId: "m-last",
    },
  ];
  await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: "dm",
    isSceneChat: false,
    chatId: "rp",
    chats: store,
    finalMessages: scopedPrompt,
    influenceMode: "preview",
    personaName: "Ylli",
    characterName,
  });
  dropPromptHistoryMessages(scopedPrompt, (message) => message.sourceMessageId === "m-drop");
  const processed = postProcessMessages(scopedPrompt, { strictRoleFormatting: true });
  const finalUser = processed.at(-1)!;
  assert.equal(finalUser.role, "user");
  const openCount = (finalUser.content.match(/<last_message>/g) ?? []).length;
  const closeCount = (finalUser.content.match(/<\/last_message>/g) ?? []).length;
  assert.equal(openCount, 1, `expected exactly one <last_message>, got:\n${finalUser.content}`);
  assert.equal(closeCount, 1, `expected exactly one </last_message>, got:\n${finalUser.content}`);
  const storyCloseIdx = finalUser.content.indexOf("</story_texts>");
  const lastMsgOpenIdx = finalUser.content.indexOf("<last_message>");
  assert.ok(storyCloseIdx >= 0, `expected </story_texts> in final user turn, got:\n${finalUser.content}`);
  assert.ok(lastMsgOpenIdx >= 0, `expected <last_message> in final user turn, got:\n${finalUser.content}`);
  assert.ok(
    storyCloseIdx < lastMsgOpenIdx,
    `<story_texts> must stay outside <last_message>, got:\n${finalUser.content}`,
  );
}

// --- Saved records that lost their shape are dropped, not shown.
assert.deepEqual(
  getRoleplayConnectedInfluences({ connectedInfluences: [{ id: 1 }, null, { id: "a", content: " " }] }),
  [],
);

console.log("roleplay influence memory regression passed");
