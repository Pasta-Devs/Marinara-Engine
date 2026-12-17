// The reply to the player's /dm comes back to the story (#10961): the first character reply after the text becomes a
// "Text from" card in the Roleplay, a regenerated reply rewrites it, and deleting the text, its "You texted" card or the
// reply takes the card along. Until a reply comes, the narrator is told for two story replies that it is still pending.
// Other chats see the card only when one of their characters sent it.
import assert from "node:assert/strict";

const { syncPersonaDmReplyCard, findPersonaDmPartners, isPersonaDmPairRow } =
  await import("../../../packages/server/src/services/generation/roleplay-dm-command-runtime.js");
const { pendingPersonaTexts, injectConnectedConversationPromptBlocks } =
  await import("../../../packages/server/src/routes/generate/connected-conversation-injections.js");
const { roleplayRowEvent, chatInfoLookup } =
  await import("../../../packages/server/src/services/conversation/chat-events.js");

type Row = { id: string; role: string; characterId?: string | null; content: string; extra?: Record<string, unknown> };
const chatRows: Record<string, { id: string; name: string; mode: string; characterIds: string[]; metadata?: unknown }> =
  {
    rp: { id: "rp", name: "Story", mode: "roleplay", characterIds: [] },
    "raven-dm": { id: "raven-dm", name: "DM with Raven", mode: "conversation", characterIds: ["raven"] },
    galchat: { id: "galchat", name: "GalChat", mode: "conversation", characterIds: ["jessica", "raven"] },
    other: { id: "other", name: "Other", mode: "conversation", characterIds: ["jessica"] },
  };
const messages: Record<string, Row[]> = {
  rp: [
    { id: "n1", role: "assistant", content: "Rain on the window." },
    {
      id: "you-texted",
      role: "system",
      content: "[Text message from Ylli to Raven]\nyou up?\n[End of text message]",
      extra: {
        roleplayPersonaDm: {
          chatId: "raven-dm",
          messageId: "text",
          characterId: "raven",
          characterName: "Raven",
          private: true,
        },
      },
    },
  ],
  "raven-dm": [
    {
      id: "text",
      role: "user",
      content: "you up?",
      extra: { roleplayDmOrigin: { sourceChatId: "rp", fromPersona: true } },
    },
    { id: "reply", role: "assistant", characterId: "raven", content: "always. come over." },
    { id: "later", role: "assistant", characterId: "raven", content: "door's open." },
  ],
};
let nextId = 0;
const chats = {
  async getById(id: string) {
    return chatRows[id] ?? null;
  },
  async listMessages(chatId: string) {
    return messages[chatId] ?? [];
  },
  async createMessage(input: {
    chatId: string;
    role: string;
    characterId: string | null;
    content: string;
    extra?: unknown;
  }) {
    const row = {
      id: `card-${++nextId}`,
      role: input.role,
      characterId: input.characterId,
      content: input.content,
      extra: input.extra as Record<string, unknown>,
    };
    (messages[input.chatId] ??= []).push(row);
    return { id: row.id, createdAt: new Date().toISOString() };
  },
  async updateMessageExtra(id: string, partial: Record<string, unknown>) {
    for (const rows of Object.values(messages)) {
      const row = rows.find((candidate) => candidate.id === id);
      if (row) row.extra = { ...(row.extra ?? {}), ...partial };
    }
  },
  async updateMessageContent(id: string, content: string) {
    for (const rows of Object.values(messages)) {
      const row = rows.find((candidate) => candidate.id === id);
      if (row) row.content = content;
    }
  },
} as unknown as Parameters<typeof syncPersonaDmReplyCard>[0];
const sync = (replyMessageId: string) =>
  syncPersonaDmReplyCard(chats, {
    chatId: "raven-dm",
    replyMessageId,
    personaName: "Ylli",
    characterName: async (id) => (id === "raven" ? "Raven" : null),
  });
const replyCards = () => messages.rp!.filter((row) => row.extra?.roleplayDmReply);

// Before any reply, the narrator is told the text is pending; after two story replies the hint is gone.
assert.deepEqual(pendingPersonaTexts(messages.rp!), ["Raven"]);
assert.deepEqual(
  pendingPersonaTexts([...messages.rp!, { role: "assistant" }, { role: "assistant" }]),
  [],
  "the pending hint expires after two story replies",
);

// Only the first reply after the text counts.
assert.equal(await sync("later"), null);
assert.equal(replyCards().length, 0);

assert.deepEqual(await sync("reply"), { roleplayChatId: "rp" });
const [card] = replyCards();
assert.ok(card);
assert.equal(card.role, "system");
assert.equal(card.content, "[Text message from Raven to Ylli]\nalways. come over.\n[End of text message]");
assert.deepEqual(card.extra?.roleplayDmReply, {
  chatId: "raven-dm",
  messageId: "reply",
  personaDmMessageId: "text",
  characterId: "raven",
  characterName: "Raven",
  private: true,
});
assert.deepEqual(messages["raven-dm"]![1]!.extra?.roleplayDmReplyCard, { chatId: "rp", messageId: card.id });
assert.deepEqual(pendingPersonaTexts(messages.rp!), [], "an answered text is not pending");

// Nothing changed: nothing written. A regenerated reply rewrites the same card.
assert.equal(await sync("reply"), null);
messages["raven-dm"]![1]!.content = "give me ten minutes.";
assert.deepEqual(await sync("reply"), { roleplayChatId: "rp" });
assert.equal(replyCards().length, 1);
assert.match(replyCards()[0]!.content, /give me ten minutes\./);

// The card is cross-chat state like the "You texted" card: Message Trash skips it.
assert.equal(isPersonaDmPairRow(card.extra), true);

// Deleting the reply takes its card; deleting the card leaves the reply.
assert.deepEqual(await findPersonaDmPartners(chats, "raven-dm", [messages["raven-dm"]![1]!]), [
  { chatId: "rp", messageId: card.id },
]);
assert.deepEqual(await findPersonaDmPartners(chats, "rp", [card]), []);
// Deleting either half of the text takes the reply card too.
const fromText = await findPersonaDmPartners(chats, "raven-dm", [messages["raven-dm"]![0]!]);
assert.deepEqual(fromText.map((partner) => partner.messageId).sort(), [card.id, "you-texted"].sort());
const fromCard = await findPersonaDmPartners(chats, "rp", [messages.rp![1]!]);
assert.deepEqual(fromCard.map((partner) => partner.messageId).sort(), [card.id, "text"].sort());

// Other chats: the sender's chats see it, the chat it came from and chats without Raven don't.
const context = (chatId: string) => ({
  reader: { chatId, characterIds: new Set(chatRows[chatId]!.characterIds) },
  personaName: "Ylli",
  characterName: (id: string) => (id === "raven" ? "Raven" : null),
  chatInfo: chatInfoLookup(async (id) => chatRows[id] ?? null),
});
assert.equal(await roleplayRowEvent(card, context("raven-dm")), null, "the reply's own chat already has it");
assert.equal(await roleplayRowEvent(card, context("other")), null, "Raven isn't in that chat");
assert.deepEqual(await roleplayRowEvent(card, context("galchat")), {
  messageId: card.id,
  speaker: null,
  text: 'Raven texted back Ylli privately: "give me ten minutes."',
});

// A Merged group chat answers in one row with every speaker, so the card names the chat and no single sender.
Object.assign(chatRows.galchat!, { metadata: { groupChatMode: "merged" } });
messages.galchat = [
  {
    id: "g-text",
    role: "user",
    content: "@Raven you up?",
    extra: { roleplayDmOrigin: { sourceChatId: "rp", fromPersona: true } },
  },
  { id: "g-reply", role: "assistant", characterId: "jessica", content: "Raven: yeah\nJessica: we're all up" },
];
messages.rp!.push({
  id: "you-texted-galchat",
  role: "system",
  content: "[Text message from Ylli to Raven]\nyou up?\n[End of text message]",
  extra: {
    roleplayPersonaDm: { chatId: "galchat", messageId: "g-text", characterId: "raven", characterName: "Raven" },
  },
});
assert.deepEqual(
  await syncPersonaDmReplyCard(chats, {
    chatId: "galchat",
    replyMessageId: "g-reply",
    personaName: "Ylli",
    characterName: async () => "Jessica",
  }),
  { roleplayChatId: "rp" },
);
const groupCard = messages.rp!.find(
  (row) => (row.extra?.roleplayDmReply as { chatId?: string })?.chatId === "galchat",
)!;
assert.equal((groupCard.extra!.roleplayDmReply as { characterName: string }).characterName, "GalChat");
assert.equal((groupCard.extra!.roleplayDmReply as { characterId: unknown }).characterId, null);
assert.match(groupCard.content, /^\[Text message from GalChat to Ylli\]/);

// Two characters called Raven: the one with another id never sees this Raven's texts by name.
const twin = {
  ...context("galchat"),
  reader: { chatId: "twin", characterIds: new Set(["raven-2"]), characterNames: new Set(["Raven"]) },
};
assert.equal(await roleplayRowEvent(card, twin), null, "a namesake with another id doesn't see the reply");

// The pending hint reaches the prompt before the last user turn, not in a room, and a regenerate reads only the story
// up to the reply it replaces.
const pendingStory: Row[] = [messages.rp![0]!, messages.rp![1]!, { id: "r1", role: "assistant", content: "…" }];
const injectStore = {
  async listPendingInfluences() {
    return [];
  },
  async markInfluenceConsumed() {},
  async listNotes() {
    return [];
  },
  async getById(id: string) {
    return chatRows[id] ?? null;
  },
  async listMessages() {
    return pendingStory;
  },
};
const promptWith = async (extra: Record<string, unknown>) => {
  const finalMessages = [
    { role: "system" as const, content: "system" },
    { role: "user" as const, content: "I wait." },
  ];
  await injectConnectedConversationPromptBlocks({
    chatMode: "roleplay",
    connectedChatId: null,
    isSceneChat: false,
    chatId: "rp",
    chats: injectStore,
    finalMessages,
    personaName: "Ylli",
    ...extra,
  });
  return finalMessages;
};
const fresh = await promptWith({});
assert.equal(fresh.length, 3);
assert.match(fresh[1]!.content, /<pending_texts>\nYlli texted Raven, who hasn't answered yet\./);
assert.equal(fresh[2]!.content, "I wait.", "the hint sits before the last user turn");
assert.equal((await promptWith({ inRoom: true })).length, 2, "a room gets no connected-chat context");
pendingStory.push({ id: "r2", role: "assistant", content: "…" });
assert.equal((await promptWith({})).length, 2, "expired after two story replies");
assert.equal(
  (await promptWith({ regenerateMessageId: "r2" })).length,
  3,
  "regenerating the second reply still sees it",
);

console.log("persona-dm-reply regression passed");
