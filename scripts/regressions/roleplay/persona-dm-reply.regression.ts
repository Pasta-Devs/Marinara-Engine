// The reply to the player's /dm comes back to the story (#10961): the first character reply after the text becomes a
// "Text from" card in the Roleplay, a regenerated reply rewrites it, and deleting the text, its "You texted" card or the
// reply takes the card along. Until a reply comes, the narrator is told for two story replies that it is still pending.
// Other chats see the card only when one of their characters sent it.
import assert from "node:assert/strict";
import type { Message } from "@marinara-engine/shared";
import { storyThreads } from "../../../packages/client/src/lib/story-phone.js";

const { syncPersonaDmReplyCard, findPersonaDmPartners, isPersonaDmPairRow, answersPersonaDmText } =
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
  async removeMessage(id: string) {
    for (const rows of Object.values(messages)) {
      const index = rows.findIndex((candidate) => candidate.id === id);
      if (index >= 0) rows.splice(index, 1);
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
assert.deepEqual(messages["raven-dm"]![1]!.extra?.roleplayDmReplyCard, {
  chatId: "rp",
  messageId: card.id,
  personaDmMessageId: "text",
  characterId: "raven",
  characterName: "Raven",
});

// A long reply comes back to the story whole.
{
  const replyRow = messages["raven-dm"]![1]!;
  const short = replyRow.content;
  replyRow.content = `${"always. bring the others along. ".repeat(200)}come over.`;
  await sync("reply");
  assert.equal(
    replyCards()[0]!.content,
    `[Text message from Raven to Ylli]\n${replyRow.content}\n[End of text message]`,
    "no part of a long reply is left out",
  );
  replyRow.content = short;
  await sync("reply");
}

// The phone shows the story's cards, newest thread first and each exchange in reading order.
{
  const row = (id: string, content: string, extra: unknown): Message => ({
    id,
    chatId: "rp",
    role: "system",
    characterId: null,
    activeSwipeIndex: 0,
    createdAt: "2026-01-01T00:00:00Z",
    content,
    extra: extra as Message["extra"],
  });
  const sent = messages.rp![1]!;
  const privateText = row(sent.id, sent.content, JSON.stringify(sent.extra));
  const group = { chatId: "galchat", messageId: "ask", characterId: "raven", characterName: "Raven", private: false };
  const threads = storyThreads("rp", [
    privateText,
    // The same chat can later become the linked Conversation. Its old private texts stay separate.
    row("linked", "See you there.", {
      roleplayPersonaDm: { ...group, chatId: "raven-dm", messageId: "meet" },
    }),
    row("group", "Coffee?\nMy treat.", { roleplayPersonaDm: group }),
    row("answer", "[Text message from Jessica to Ylli]\nYes!\n[End of text message]", {
      roleplayDmReply: {
        ...group,
        messageId: "yes",
        personaDmMessageId: "ask",
        characterId: "jessica",
        characterName: "Jessica",
      },
    }),
    row(card.id, card.content, card.extra),
    { ...privateText, chatId: "another-story" },
    { ...privateText, role: "user" },
    row("hidden", "Hidden from the reader.", { roleplayPersonaDm: group, hiddenFromUser: true }),
    row("ooc", "Not part of the story.", { roleplayDmContext: { sourceChatId: "rp" } }),
    row("broken", "Bad JSON", "{"),
    row("invalid", "No destination", { roleplayPersonaDm: { ...group, chatId: "" } }),
    row("incomplete", "No answered message", { roleplayDmReply: group }),
  ]);
  assert.deepEqual(
    threads.map((thread) => [thread.chatId, thread.private, thread.texts.map((text) => text.id)]),
    [
      ["raven-dm", true, [sent.id, card.id]],
      ["galchat", false, ["group", "answer"]],
      ["raven-dm", false, ["linked"]],
    ],
  );
  assert.deepEqual(
    threads.flatMap(({ texts }) => texts.map((item) => [item.sent, item.name, item.characterId, item.text])),
    [
      [true, "Raven", "raven", "you up?"],
      [false, "Raven", "raven", "always. come over."],
      [true, "Raven", "raven", "Coffee?\nMy treat."],
      [false, "Jessica", "jessica", "Yes!"],
      [true, "Raven", "raven", "See you there."],
    ],
  );
}

assert.equal(
  messages["raven-dm"]![1]!.extra?.roleplayPersonaDmTextId,
  "text",
  "the reply is bound to its text on its own row, not only through the card link",
);
// The binding is written before the receipt, so a failed receipt write still leaves the reply bound to its text.
{
  const replyRow = messages["raven-dm"]![1]!;
  const kept = replyRow.extra;
  const receipt = messages.rp!.find((row) => row.id === "you-texted")!;
  replyRow.extra = { ...kept, roleplayPersonaDmTextId: undefined };
  receipt.extra!.roleplayPersonaDmAnswered = false;
  const failing = {
    ...chats,
    async updateMessageExtra(id: string, partial: Record<string, unknown>) {
      if (id === "you-texted") throw new Error("receipt write failed");
      return chats.updateMessageExtra(id, partial);
    },
  };
  await assert.rejects(
    syncPersonaDmReplyCard(failing, {
      chatId: "raven-dm",
      replyMessageId: "reply",
      characterName: async () => "Raven",
    }),
  );
  assert.equal(replyRow.extra!.roleplayPersonaDmTextId, "text", "bound before the receipt write failed");
  receipt.extra!.roleplayPersonaDmAnswered = true;
  replyRow.extra = kept;
}
// A reply stays with the text it answered: if its link names another (deleted) text, an older one never takes it over.
{
  const replyRow = messages["raven-dm"]![1]!;
  const kept = replyRow.extra;
  const keptContent = replyRow.content;
  replyRow.content = "an answer to something else";
  replyRow.extra = {
    ...kept,
    roleplayDmReplyCard: { ...(kept!.roleplayDmReplyCard as object), personaDmMessageId: "gone" },
    roleplayPersonaDmTextId: "gone",
  };
  const cardAt = messages.rp!.indexOf(card);
  const laterRow = messages["raven-dm"]!.find((row) => row.id === "later")!;
  const keptLater = laterRow.extra;
  assert.deepEqual(await sync("reply"), { roleplayChatId: "rp" }, "the card another swipe wrote leaves");
  assert.equal(messages.rp!.includes(card), false);
  assert.doesNotMatch(JSON.stringify(messages.rp), /something else/);
  // The real answer after it now answers the text, so it takes the card; the rejected swipe keeps its binding.
  const handedTo = replyCards().filter(
    (row) => (row.extra!.roleplayDmReply as { messageId: string }).messageId === "later",
  );
  assert.equal(handedTo.length, 1, "the later answer gets the card");
  assert.equal(replyRow.extra!.roleplayPersonaDmTextId, "gone");
  // Hide it, then pick the swipe that answered this text: the hidden answer holds the text's place, so the card the
  // hand-over gave the later reply goes, and no card shows it.
  Object.assign(replyRow, { extra: { ...kept, hiddenFromAI: true }, content: keptContent });
  await sync("reply");
  assert.deepEqual(
    replyCards().map((row) => (row.extra!.roleplayDmReply as { messageId: string }).messageId),
    [],
    "no card while the first answer is hidden",
  );
  for (const row of handedTo) if (messages.rp!.includes(row)) messages.rp!.splice(messages.rp!.indexOf(row), 1);
  laterRow.extra = keptLater;
  messages.rp!.splice(cardAt, 0, card);
  Object.assign(replyRow, { extra: kept, content: keptContent });
}
// Which rows answer a text (the bulk /hide scan uses the same check): words, and bound to it or to nothing.
assert.equal(answersPersonaDmText({ role: "assistant", content: "hi" }, "text"), true);
assert.equal(
  answersPersonaDmText({ role: "assistant", content: "hi", extra: { roleplayPersonaDmTextId: "text" } }, "text"),
  true,
);
assert.equal(
  answersPersonaDmText({ role: "assistant", content: "hi", extra: { roleplayPersonaDmTextId: "gone" } }, "text"),
  false,
  "a reply to a deleted text is no answer to this one",
);
assert.equal(answersPersonaDmText({ role: "assistant", content: "  " }, "text"), false);
assert.equal(answersPersonaDmText({ role: "assistant", content: "x", extra: { commandOnly: true } }, "text"), false);
// A text the narrator sent into the private thread while the player's text waits is no answer to it.
assert.equal(
  answersPersonaDmText(
    {
      role: "assistant",
      content: "Look up.",
      extra: { roleplayDmOrigin: { sourceChatId: "rp", sourceMessageId: "r" } },
    },
    "text",
  ),
  false,
);
// A narrator text in the thread before the real answer owns no card: hiding it leaves the answer's card as it is.
{
  const before = replyCards().length;
  assert.ok(before > 0);
  messages["raven-dm"]!.splice(1, 0, {
    id: "narrator-text",
    role: "assistant",
    characterId: "raven",
    content: "Look up.",
    extra: { roleplayDmOrigin: { sourceChatId: "rp", sourceMessageId: "n1" }, hiddenFromAI: true },
  });
  assert.equal(await sync("narrator-text"), null);
  assert.equal(replyCards().length, before);
  messages["raven-dm"]!.splice(1, 1);
}
// Two cards for one text (two syncs racing): the next sync keeps the first and removes the other.
messages.rp!.push({ ...card, id: "dup-card", extra: { ...card.extra } });
assert.deepEqual(await sync("reply"), { roleplayChatId: "rp" });
assert.equal(
  messages.rp!.some((row) => row.id === "dup-card"),
  false,
);
assert.ok(messages.rp!.includes(card));
assert.deepEqual(pendingPersonaTexts(messages.rp!), [], "an answered text is not pending");
assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, true, "the text itself remembers it was answered");
assert.deepEqual(
  pendingPersonaTexts(messages.rp!.filter((row) => row !== card)),
  [],
  "deleting only the card doesn't make the text pending again",
);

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
const unanswered: Row = {
  ...messages.rp![1]!,
  extra: { roleplayPersonaDm: messages.rp![1]!.extra!.roleplayPersonaDm },
};
const pendingStory: Row[] = [messages.rp![0]!, unanswered, { id: "r1", role: "assistant", content: "…" }];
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

// A reply that held only commands leaves an empty anchor row: no answer. Regenerating an older reply updates its own
// card, not the newest text's. A swipe picked later (no persona given) keeps the name the text was sent under.
chatRows["mia-dm"] = { id: "mia-dm", name: "DM with Mia", mode: "conversation", characterIds: ["mia"] };
const textOf = (id: string, message: string): Row => ({
  id,
  role: "user",
  content: message,
  extra: { roleplayDmOrigin: { sourceChatId: "rp", fromPersona: true } },
});
const youTexted = (id: string, messageId: string): Row => ({
  id,
  role: "system",
  content: "[Text message from Ylli to Mia]\nhey\n[End of text message]",
  extra: {
    roleplayPersonaDm: { chatId: "mia-dm", messageId, characterId: "mia", characterName: "Mia", private: true },
  },
});
messages["mia-dm"] = [
  textOf("m-text-1", "hey"),
  { id: "m-anchor", role: "assistant", characterId: "mia", content: "", extra: { commandOnly: true } },
  { id: "m-reply-1", role: "assistant", characterId: "mia", content: "hi!" },
  textOf("m-text-2", "dinner?"),
  { id: "m-reply-2", role: "assistant", characterId: "mia", content: "sure" },
];
messages.rp!.push(youTexted("mia-texted-1", "m-text-1"), youTexted("mia-texted-2", "m-text-2"));
const syncMia = (replyMessageId: string) =>
  syncPersonaDmReplyCard(chats, {
    chatId: "mia-dm",
    replyMessageId,
    characterName: async (id) => (id === "mia" ? "Mia" : null),
  });
const miaCard = (textId: string) =>
  messages.rp!.find(
    (row) => (row.extra?.roleplayDmReply as { personaDmMessageId?: string })?.personaDmMessageId === textId,
  );
// A command-only anchor is no answer: syncing it publishes the real reply after it.
assert.deepEqual(await syncMia("m-anchor"), { roleplayChatId: "rp" });
assert.equal((miaCard("m-text-1")!.extra!.roleplayDmReply as { messageId: string }).messageId, "m-reply-1");
assert.equal(await syncMia("m-reply-1"), null, "already published");
assert.deepEqual(await syncMia("m-reply-2"), { roleplayChatId: "rp" });
messages["mia-dm"]![2]!.content = "hi! long day";
assert.deepEqual(await syncMia("m-reply-1"), { roleplayChatId: "rp" }, "the older reply is regenerated");
assert.match(miaCard("m-text-1")!.content, /^\[Text message from Mia to Ylli\]\nhi! long day/);
assert.match(miaCard("m-text-2")!.content, /\nsure\n/, "the newer card is untouched");
// Picking a saved swipe again keeps the audience its card was written for, even after someone joined the chat; a
// regenerated reply takes the cast it has now.
const groupCardAudience = () => (groupCard.extra!.roleplayDmReply as { participantIds?: string[] }).participantIds;
assert.deepEqual(groupCardAudience(), ["jessica", "raven"]);
chatRows.galchat!.characterIds = ["jessica", "raven", "mia"];
messages.galchat![1]!.content = "Raven: still up\nJessica: same";
const syncGroup = (keepAudience: boolean) =>
  syncPersonaDmReplyCard(chats, {
    chatId: "galchat",
    replyMessageId: "g-reply",
    personaName: "Ylli",
    keepAudience,
    characterName: async () => "Jessica",
  });
assert.deepEqual(await syncGroup(true), { roleplayChatId: "rp" });
assert.deepEqual(groupCardAudience(), ["jessica", "raven"], "a picked swipe keeps its audience");
messages.galchat![1]!.content = "Raven: up again";
assert.deepEqual(await syncGroup(false), { roleplayChatId: "rp" });
assert.deepEqual(groupCardAudience(), ["jessica", "raven", "mia"], "a new reply goes to the cast now");

// A picked swipe keeps who its card says answered, even after the chat changed between individual and Merged.
{
  const before = { ...(card.extra!.roleplayDmReply as Record<string, unknown>) };
  Object.assign(chatRows["raven-dm"]!, { characterIds: ["raven", "mia"], metadata: { groupChatMode: "merged" } });
  messages["raven-dm"]![1]!.content = "older swipe text";
  assert.deepEqual(
    await syncPersonaDmReplyCard(chats, {
      chatId: "raven-dm",
      replyMessageId: "reply",
      keepAudience: true,
      characterName: async () => "Raven",
    }),
    { roleplayChatId: "rp" },
  );
  const after = card.extra!.roleplayDmReply as Record<string, unknown>;
  assert.equal(after.characterId, before.characterId, "still Raven's answer");
  assert.equal(after.participantIds, undefined, "no cast added to a one-to-one answer");
  assert.match(card.content, /older swipe text/);
  Object.assign(chatRows["raven-dm"]!, { characterIds: ["raven"], metadata: undefined });

  // A swipe that holds no answer (only a note) takes the card back, and the text is pending again. The fixture's
  // "later" reply would answer the text itself, so it steps aside for these cases.
  const laterRow = messages["raven-dm"]!.splice(2, 1)[0]!;
  assert.equal(laterRow.id, "later");
  const replyRow = messages["raven-dm"]![1]!;
  const kept = { content: replyRow.content, extra: replyRow.extra };
  Object.assign(replyRow, { content: "", extra: { ...replyRow.extra, commandOnly: true } });
  assert.deepEqual(
    await syncPersonaDmReplyCard(chats, {
      chatId: "raven-dm",
      replyMessageId: "reply",
      characterName: async () => "Raven",
    }),
    { roleplayChatId: "rp" },
  );
  assert.equal(
    replyCards().filter((row) => (row.extra!.roleplayDmReply as { chatId: string }).chatId === "raven-dm").length,
    0,
  );
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, false);
  Object.assign(replyRow, kept);

  const ravenCards = () =>
    replyCards().filter((row) => (row.extra!.roleplayDmReply as { chatId: string }).chatId === "raven-dm");
  const syncShown = () =>
    syncPersonaDmReplyCard(chats, {
      chatId: "raven-dm",
      replyMessageId: "reply",
      keepAudience: true,
      characterName: async () => "Raven",
    });
  // Picked again after the blank swipe took its card, the answer keeps its own audience, saved on the swipe, even
  // though the chat became a Merged group with Mia in between.
  Object.assign(chatRows["raven-dm"]!, { characterIds: ["raven", "mia"], metadata: { groupChatMode: "merged" } });
  assert.deepEqual(await syncShown(), { roleplayChatId: "rp" });
  const recreated = ravenCards()[0]!.extra!.roleplayDmReply as Record<string, unknown>;
  assert.equal(recreated.characterId, before.characterId, "still Raven's answer");
  assert.equal(recreated.participantIds, undefined, "Mia was not there for it");
  Object.assign(chatRows["raven-dm"]!, { characterIds: ["raven"], metadata: undefined });

  // A reply hidden from the AI takes its card out of the story; it still came, so the text stays answered.
  replyRow.extra = { ...replyRow.extra, hiddenFromAI: true };
  assert.deepEqual(await syncShown(), { roleplayChatId: "rp" });
  assert.equal(ravenCards().length, 0);
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, true);
  assert.equal(replyRow.extra!.roleplayPersonaDmTextId, "text", "a hidden reply keeps the text it answered");
  // With no card link, that saved id still keeps it from answering another (older) text.
  const hiddenExtra = replyRow.extra;
  replyRow.extra = { ...hiddenExtra, roleplayDmReplyCard: undefined, roleplayPersonaDmTextId: "gone" };
  messages.rp![1]!.extra!.roleplayPersonaDmAnswered = false;
  assert.equal(await syncShown(), null);
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, false, "not answered by another text's reply");
  messages.rp![1]!.extra!.roleplayPersonaDmAnswered = true;
  replyRow.extra = hiddenExtra;

  // A blank swipe makes the text pending again even when no card is left to remove.
  Object.assign(replyRow, { content: "", extra: { ...kept.extra, commandOnly: true } });
  assert.deepEqual(await syncShown(), { roleplayChatId: "rp" });
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, false);
  assert.equal(await syncShown(), null, "nothing left to change");

  // Then a hidden swipe with text: still no card, but the text counts as answered again.
  Object.assign(replyRow, { content: kept.content, extra: { ...kept.extra, hiddenFromAI: true } });
  assert.deepEqual(await syncShown(), { roleplayChatId: "rp" });
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, true);
  assert.equal(ravenCards().length, 0);
  Object.assign(replyRow, kept);
  await syncShown();

  // A later reply that holds only a note leaves the first one's answer alone.
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, true);
  messages["raven-dm"]!.push({
    id: "later-note",
    chatId: "raven-dm",
    role: "assistant",
    characterId: "raven",
    content: "",
    extra: { commandOnly: true },
  } as (typeof messages)["raven-dm"][number]);
  assert.equal(
    await syncPersonaDmReplyCard(chats, {
      chatId: "raven-dm",
      replyMessageId: "later-note",
      characterName: async () => "Raven",
    }),
    null,
  );
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, true, "still answered by the first reply");
  assert.equal(ravenCards().length, 1);
  messages["raven-dm"]!.pop();

  // A reply hidden from some characters carries that onto its card, and showing it to them again clears it there.
  // A swipe with the same words but another audience (saved before a cast change) still rewrites the card's audience.
  const cardReply = () => ravenCards()[0]!.extra!.roleplayDmReply as Record<string, unknown>;
  const rightAudience = cardReply().participantIds;
  cardReply().participantIds = ["stale"];
  assert.deepEqual(await syncShown(), { roleplayChatId: "rp" });
  assert.deepEqual(cardReply().participantIds, rightAudience);

  const hiddenFor = () => ravenCards()[0]!.extra!.hiddenFromAICharacterIds;
  replyRow.extra = { ...kept.extra, hiddenFromAICharacterIds: ["mia"] };
  assert.deepEqual(await syncShown(), { roleplayChatId: "rp" });
  assert.deepEqual(hiddenFor(), ["mia"]);
  replyRow.extra = { ...kept.extra, hiddenFromAICharacterIds: [] };
  assert.deepEqual(await syncShown(), { roleplayChatId: "rp" });
  assert.deepEqual(hiddenFor(), []);
  replyRow.extra = kept.extra;

  // A command-only row before the real answer keeps the text answered when it is synced (hidden, edited, picked).
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, true);
  messages["raven-dm"]!.splice(1, 0, {
    id: "anchor",
    chatId: "raven-dm",
    role: "assistant",
    characterId: "raven",
    content: "",
    extra: { commandOnly: true, hiddenFromAI: true },
  } as (typeof messages)["raven-dm"][number]);
  await syncPersonaDmReplyCard(chats, {
    chatId: "raven-dm",
    replyMessageId: "anchor",
    characterName: async () => "Raven",
  });
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, true, "the reply after it answered the text");
  assert.deepEqual(
    ravenCards().map((row) => (row.extra!.roleplayDmReply as { messageId: string }).messageId),
    ["reply"],
    "the reply after it keeps the one card",
  );
  messages["raven-dm"]!.splice(1, 1);
  messages["raven-dm"]!.push(laterRow);

  // A blank row after a blank answer is no answer either: the text is pending again.
  const keptReply = { content: replyRow.content, extra: replyRow.extra };
  const keptLater = laterRow.content;
  replyRow.content = "";
  laterRow.content = "";
  await syncShown();
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, false, "two blank rows answer nothing");

  // A real reply after the blank one is the first answer: it answers the text and gets the card.
  const laterExtraBefore = laterRow.extra;
  laterRow.content = keptLater;
  assert.deepEqual(
    await syncPersonaDmReplyCard(chats, {
      chatId: "raven-dm",
      replyMessageId: "later",
      characterName: async () => "Raven",
    }),
    { roleplayChatId: "rp" },
  );
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, true, "the real reply after a blank one answers");
  const laterCards = ravenCards().filter(
    (row) => (row.extra!.roleplayDmReply as { messageId: string }).messageId === "later",
  );
  assert.equal(laterCards.length, 1);
  for (const row of laterCards) messages.rp!.splice(messages.rp!.indexOf(row), 1);
  laterRow.extra = laterExtraBefore;
  Object.assign(replyRow, keptReply);
  laterRow.content = keptLater;
  await syncShown();

  // Nor does a later reply saved as the answer to another (deleted) text.
  const keptReplyContent = replyRow.content;
  const keptLaterExtra = laterRow.extra;
  replyRow.content = "";
  laterRow.extra = { ...(keptLaterExtra ?? {}), roleplayPersonaDmTextId: "gone" };
  await syncShown();
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, false, "another text's answer answers nothing here");
  replyRow.content = keptReplyContent;
  laterRow.extra = keptLaterExtra;
  await syncShown();

  // Blanking the answer that holds the card hands the card to the real answer after it.
  const laterExtraBeforeHandOver = laterRow.extra;
  replyRow.content = "";
  assert.deepEqual(await syncShown(), { roleplayChatId: "rp" });
  const handedTo = ravenCards().filter(
    (row) => (row.extra!.roleplayDmReply as { messageId: string }).messageId === "later",
  );
  assert.equal(handedTo.length, 1, "the real answer after the blank one gets the card");
  assert.equal(messages.rp![1]!.extra?.roleplayPersonaDmAnswered, true);
  for (const row of handedTo) messages.rp!.splice(messages.rp!.indexOf(row), 1);
  laterRow.extra = laterExtraBeforeHandOver;
  replyRow.content = keptReplyContent;
  await syncShown();

  // The hand-over also runs when the card was already gone (deleted by hand), and it skips a reply saved as the answer
  // to another (deleted) text.
  const replyCardNow = ravenCards().find(
    (row) => (row.extra!.roleplayDmReply as { messageId: string }).messageId === "reply",
  )!;
  messages.rp!.splice(messages.rp!.indexOf(replyCardNow), 1);
  const otherAnswer = {
    id: "other-answer",
    chatId: "raven-dm",
    role: "assistant",
    characterId: "raven",
    content: "an answer to a deleted text",
    extra: { roleplayPersonaDmTextId: "gone" },
  } as (typeof messages)["raven-dm"][number];
  messages["raven-dm"]!.splice(messages["raven-dm"]!.indexOf(replyRow) + 1, 0, otherAnswer);
  const laterExtraBeforeSecond = laterRow.extra;
  replyRow.content = "";
  await syncShown();
  const secondHandOver = ravenCards().filter(
    (row) => (row.extra!.roleplayDmReply as { messageId: string }).messageId === "later",
  );
  assert.equal(secondHandOver.length, 1, "the eligible later reply gets the card, not the other text's answer");
  assert.equal(otherAnswer.extra!.roleplayPersonaDmTextId, "gone", "the other text's answer keeps its binding");
  for (const row of secondHandOver) messages.rp!.splice(messages.rp!.indexOf(row), 1);
  messages["raven-dm"]!.splice(messages["raven-dm"]!.indexOf(otherAnswer), 1);
  laterRow.extra = laterExtraBeforeSecond;
  replyRow.content = keptReplyContent;
  await syncShown();
}

// The text is marked answered before the card is written, so a failed card write still leaves it answered.
{
  const failing = Object.create(chats) as typeof chats & { createMessage: unknown };
  messages["fail-dm"] = [
    textOf("f-text", "hello?"),
    { id: "f-reply", role: "assistant", characterId: "mia", content: "hi" },
  ];
  chatRows["fail-dm"] = { id: "fail-dm", name: "DM with Mia", mode: "conversation", characterIds: ["mia"] };
  const card = youTexted("fail-texted", "f-text");
  card.extra = { roleplayPersonaDm: { ...(card.extra!.roleplayPersonaDm as object), chatId: "fail-dm" } };
  messages.rp!.push(card);
  failing.createMessage = async () => {
    throw new Error("disk full");
  };
  await assert.rejects(
    syncPersonaDmReplyCard(failing, {
      chatId: "fail-dm",
      replyMessageId: "f-reply",
      characterName: async () => "Mia",
    }),
  );
  assert.equal(card.extra?.roleplayPersonaDmAnswered, true);
}

// A reply whose backlink write failed still takes its card when deleted: found through the chat's story link.
Object.assign(chatRows["mia-dm"]!, { metadata: { dmOriginChatId: "rp", dmTargetCharacterId: "mia" } });
const unmarkedReply = { ...messages["mia-dm"]![4]!, extra: {} };
assert.deepEqual(await findPersonaDmPartners(chats, "mia-dm", [unmarkedReply]), [
  { chatId: "rp", messageId: miaCard("m-text-2")!.id },
]);

console.log("persona-dm-reply regression passed");
