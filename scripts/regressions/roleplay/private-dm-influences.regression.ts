// A private "DM with X" chat opened from a Roleplay passes influences and notes to that Roleplay only (#10961), with the
// same story card and "Passed to" card as the linked chat; the Roleplay reads them as texts in the story, with or
// without a link. An influence from a Merged group chat names the chat on its card, not the one who replied.
import assert from "node:assert/strict";

const { handleConversationSideEffectCommand } =
  await import("../../../packages/server/src/services/generation/conversation-side-effect-command-runtime.js");
const { injectConnectedConversationPromptBlocks } =
  await import("../../../packages/server/src/routes/generate/connected-conversation-injections.js");

type Row = Record<string, unknown> & { id: string };
const chatRows: Record<string, Row> = {
  rp: { id: "rp", name: "rp test chat 1", mode: "roleplay", connectedChatId: null, metadata: {} },
  "raven-dm": {
    id: "raven-dm",
    name: "DM with Raven",
    mode: "conversation",
    connectedChatId: null,
    characterIds: ["raven"],
    metadata: { dmOriginChatId: "rp", roleplayDmThread: true },
  },
  galchat: {
    id: "galchat",
    name: "GalChat",
    mode: "conversation",
    connectedChatId: "rp2",
    characterIds: ["jessica", "mia"],
    metadata: { groupChatMode: "merged" },
  },
  rp2: { id: "rp2", name: "Second story", mode: "roleplay", connectedChatId: "galchat", metadata: {} },
  stray: { id: "stray", name: "Stray", mode: "conversation", connectedChatId: null, metadata: {} },
};
const messagesByChat: Record<string, Row[]> = {
  "raven-dm": [
    {
      id: "texted",
      role: "user",
      content: "same. wanna talk?",
      extra: { roleplayDmOrigin: { sourceChatId: "rp", fromPersona: true } },
    },
    { id: "reply", role: "assistant", characterId: "raven", content: "come over. I'll leave the door open." },
  ],
};
const influences: Array<{
  id: string;
  sourceChatId: string;
  targetChatId: string;
  content: string;
  anchorMessageId?: string;
}> = [];
const notes: Array<{ sourceChatId: string; targetChatId: string; content: string }> = [];
const extras = new Map<string, Record<string, unknown>>();
const names: Record<string, string> = { raven: "Raven", jessica: "Jessica", mia: "Mia" };
const chats = {
  async getById(id: string) {
    return chatRows[id] ?? null;
  },
  async createInfluence(sourceChatId: string, targetChatId: string, content: string, anchorMessageId?: string) {
    const id = `inf-${influences.length + 1}`;
    influences.push({ id, sourceChatId, targetChatId, content, anchorMessageId });
    return id;
  },
  async createNote(sourceChatId: string, targetChatId: string, content: string) {
    notes.push({ sourceChatId, targetChatId, content });
  },
  async createMessage(input: Row & { chatId: string }) {
    (messagesByChat[input.chatId] ??= []).push({ ...input, id: `card-${input.chatId}-${Math.random()}` });
    return { id: "card" };
  },
  async updateMessageExtra(id: string, update: (existing: Record<string, unknown>) => Record<string, unknown>) {
    extras.set(id, { ...(extras.get(id) ?? {}), ...update(extras.get(id) ?? {}) });
  },
};
const chars = {
  async getById(id: string) {
    return names[id] ? { data: JSON.stringify({ name: names[id] }) } : null;
  },
  async list() {
    return [];
  },
  async update() {},
};

// --- The private chat's influence and note go to the Roleplay that opened it.
{
  await handleConversationSideEffectCommand({
    command: { type: "influence", content: "Raven asked Ylli to come over; she'll leave the door open." },
    characterId: "raven",
    chatId: "raven-dm",
    messageId: "reply",
    chars,
    chats,
  } as never);
  await handleConversationSideEffectCommand({
    command: { type: "note", content: "Raven's door code is 4711." },
    characterId: "raven",
    chatId: "raven-dm",
    messageId: "reply",
    chars,
    chats,
  } as never);
  assert.deepEqual(
    influences.map(({ sourceChatId, targetChatId }) => ({ sourceChatId, targetChatId })),
    [{ sourceChatId: "raven-dm", targetChatId: "rp" }],
  );
  assert.deepEqual(notes, [{ sourceChatId: "raven-dm", targetChatId: "rp", content: "Raven's door code is 4711." }]);
  const card = messagesByChat.rp!.at(-1)!;
  assert.deepEqual((card.extra as Record<string, unknown>).roleplayStoryInfluence, {
    influenceId: "inf-1",
    sourceChatId: "raven-dm",
    sourceChatName: "DM with Raven",
    sourceMessageId: "reply",
    characterId: "raven",
    characterName: "Raven",
    participantIds: ["raven"],
  });
  assert.deepEqual(extras.get("reply")?.sentInfluences, [
    {
      influenceId: "inf-1",
      targetChatId: "rp",
      targetChatName: "rp test chat 1",
      content: "Raven asked Ylli to come over; she'll leave the door open.",
    },
  ]);
}

// --- A chat with no story passes nothing.
{
  await handleConversationSideEffectCommand({
    command: { type: "influence", content: "nothing to pass" },
    characterId: null,
    chatId: "stray",
    messageId: null,
    chars,
    chats,
  } as never);
  assert.equal(influences.length, 1);
}

// --- A Merged group chat's card names the chat (finding 4).
{
  await handleConversationSideEffectCommand({
    command: { type: "influence", content: "Drinks at nine." },
    characterId: "jessica",
    chatId: "galchat",
    messageId: "g-reply",
    chars,
    chats,
  } as never);
  const card = messagesByChat.rp2!.at(-1)!;
  const story = (card.extra as Record<string, Record<string, unknown>>).roleplayStoryInfluence!;
  assert.equal(story.characterName, null, "the card falls back to the chat's name");
  assert.equal(story.sourceChatName, "GalChat");
}

// --- The Roleplay, with no link, reads the private chat's influence and note as texts in the story.
{
  const finalMessages: Array<{ role: "system" | "user" | "assistant"; content: string; [key: string]: unknown }> = [
    { role: "system", content: "You are the narrator." },
    { role: "user", content: "I head out into the rain." },
  ];
  const result = await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: null,
    isSceneChat: false,
    chatId: "rp",
    chats: {
      async listPendingInfluences(targetChatId: string) {
        return influences.filter((row) => row.targetChatId === targetChatId);
      },
      async markInfluenceConsumed() {},
      async listNotes(targetChatId: string) {
        return notes.filter((note) => note.targetChatId === targetChatId);
      },
      async getById(id: string) {
        return chatRows[id] ?? null;
      },
      async listMessages(chatId: string) {
        return (messagesByChat[chatId] ?? []) as never;
      },
    },
    finalMessages,
    influenceMode: "preview",
    readOnly: true,
    personaName: "Ylli",
    characterName: async (id: string) => names[id] ?? null,
  });
  assert.equal(result.influences.length, 1);
  assert.equal(result.influences[0]!.inWorld, true);
  assert.equal(result.influences[0]!.sourceChatName, "DM with Raven");
  // The reply remembers where the texts were sent, also after a regenerate reads it back (#11182).
  const { getRoleplayConnectedInfluences } = await import("../../../packages/shared/src/types/roleplay-command.js");
  const kept = (rows: typeof result.influences) =>
    getRoleplayConnectedInfluences({ connectedInfluences: JSON.parse(JSON.stringify(rows)) }).map(
      ({ characterName, private: isPrivate, groupName }) => ({ characterName, isPrivate, groupName }),
    );
  assert.deepEqual(kept(result.influences), [{ characterName: "Raven", isPrivate: true, groupName: undefined }]);
  messagesByChat.galchat = [{ id: "g-reply", role: "assistant", characterId: "jessica", content: "nine?" }];
  const fromGroup = async () =>
    kept(
      (
        await injectConnectedConversationPromptBlocks({
          chatMode: "roleplay",
          connectedChatId: "galchat",
          isSceneChat: false,
          chatId: "rp2",
          chats: {
            async listPendingInfluences(targetChatId: string) {
              return influences.filter((row) => row.targetChatId === targetChatId);
            },
            async markInfluenceConsumed() {},
            async listNotes() {
              return [];
            },
            async getById(id: string) {
              return chatRows[id] ?? null;
            },
            async listMessages(chatId: string) {
              return (messagesByChat[chatId] ?? []) as never;
            },
          },
          finalMessages: [{ role: "user", content: "I wait." }],
          influenceMode: "preview",
          readOnly: true,
          characterName: async (id: string) => names[id] ?? null,
        })
      ).influences,
    );
  assert.deepEqual(await fromGroup(), [{ characterName: null, isPrivate: undefined, groupName: "GalChat" }]);
  chatRows.galchat!.metadata = { groupChatMode: "individual" };
  assert.deepEqual(await fromGroup(), [{ characterName: "Jessica", isPrivate: undefined, groupName: "GalChat" }]);
  const prompt = finalMessages.map((message) => message.content).join("\n---\n");
  assert.match(prompt, /<story_texts>\nThese came up in Ylli's text messages with the characters \("DM with Raven"\)/);
  assert.match(prompt, /- Raven asked Ylli to come over/);
  assert.doesNotMatch(prompt, /led to it/, "the story's texts are in its history, not repeated here (#11157)");
  assert.match(
    prompt,
    /<story_notes>\nLasting facts from Ylli's text messages with the characters \("DM with Raven"\)/,
  );
  assert.doesNotMatch(prompt, /ooc_/, "a private chat's texts are never out-of-character notes");

  // Every note is there in full; on a small window the oldest give way and the newest stays.
  const notesFor = async (contents: string[], window?: { maxContext: number; maxTokens: number }) => {
    const noted: typeof finalMessages = [
      { role: "system", content: "You are the narrator." },
      { role: "user", content: "I head out into the rain." },
    ];
    await injectConnectedConversationPromptBlocks({
      chatMode: "roleplay",
      connectedChatId: null,
      isSceneChat: false,
      chatId: "rp",
      chats: {
        listPendingInfluences: async () => [],
        markInfluenceConsumed: async () => {},
        listNotes: async () => contents.map((content) => ({ content, sourceChatId: "raven-dm" })),
        getById: async (id: string) => chatRows[id] ?? null,
        listMessages: async () => [],
      },
      finalMessages: noted,
      influenceMode: "preview",
      window,
    });
    return noted.map((message) => message.content).join("\n");
  };
  const manyNotes = ["OLD", "MIDDLE", "NEW"].map((label) => `START-${label} ${"rain ".repeat(1200)}END-${label}`);
  const allNotes = await notesFor(manyNotes);
  for (const note of manyNotes) assert.ok(allNotes.includes(note), "a note is there from its start to its end");
  const fewNotes = await notesFor(manyNotes, { maxContext: 8000, maxTokens: 1000 });
  assert.ok(fewNotes.includes(`${manyNotes[2]}\n</story_notes>`), "the newest note stays whole");
  assert.doesNotMatch(fewNotes, /START-OLD/, "the oldest gives way");

  // An out-of-character link brings the messages that led to its influence; one hidden from one of the story's
  // characters stays out of them.
  chatRows.ooc = { id: "ooc", name: "OOC", mode: "conversation", connectedChatId: "rp", metadata: {} };
  messagesByChat.ooc = messagesByChat["raven-dm"]!;
  const comeOver = messagesByChat["raven-dm"]!.find((row) => /come over/.test(String(row.content)))!;
  const keptExtra = comeOver.extra;
  chatRows.rp!.characterIds = ["raven", "mia"];
  comeOver.extra = { ...(keptExtra as object), hiddenFromAICharacterIds: ["mia"] };
  const hiddenRun: typeof finalMessages = [
    { role: "system", content: "You are the narrator." },
    { role: "user", content: "I head out into the rain." },
  ];
  await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: "ooc",
    isSceneChat: false,
    chatId: "rp",
    chats: {
      async listPendingInfluences(targetChatId: string) {
        return influences
          .filter((row) => row.targetChatId === targetChatId)
          .map((row) => ({ ...row, sourceChatId: "ooc" }));
      },
      async markInfluenceConsumed() {},
      async listNotes() {
        return [];
      },
      async getById(id: string) {
        return chatRows[id] ?? null;
      },
      async listMessages(chatId: string) {
        return (messagesByChat[chatId] ?? []) as never;
      },
    },
    finalMessages: hiddenRun,
    influenceMode: "preview",
    readOnly: true,
    personaName: "Ylli",
    characterName: async (id: string) => names[id] ?? null,
  });
  const hiddenPrompt = hiddenRun.map((message) => message.content).join("\n---\n");
  assert.match(hiddenPrompt, /- Raven asked Ylli to come over/, "the influence itself still arrives");
  assert.match(hiddenPrompt, /The messages that led to it[^]*\[Ylli\]: same\. wanna talk\?/);
  assert.doesNotMatch(hiddenPrompt, /\[Raven\]: come over/, "the hidden text stays out of its excerpt");
  comeOver.extra = keptExtra;
  delete chatRows.rp!.characterIds;
  delete chatRows.ooc;
  delete messagesByChat.ooc;
}

console.log("private DM influences regression passed");
