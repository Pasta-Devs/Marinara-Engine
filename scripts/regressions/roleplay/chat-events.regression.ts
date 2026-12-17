// One way for other chats to read a Roleplay (#10961): story narration for every reader, the texts it embeds and the
// cards for what crossed between chats only for a chat whose characters sent or got them, and never a card whose other
// end is the reader itself.
import assert from "node:assert/strict";

const { roleplayEvents, roleplayRowEvent, formatChatEventLine, chatInfoLookup } =
  await import("../../../packages/server/src/services/conversation/chat-events.js");
const { storyLinkOf, isStoryChatOf } = await import("../../../packages/server/src/services/conversation/story-link.js");

const chatRows: Record<string, { name: string; characterIds: string[] }> = {
  galchat: { name: "GalChat", characterIds: ["jessica", "mia"] },
  "raven-dm": { name: "DM with Raven", characterIds: ["raven"] },
};
const names: Record<string, string> = { jessica: "Jessica", mia: "Mia", raven: "Raven" };
const context = (chatId: string) => ({
  reader: {
    chatId,
    characterIds: new Set(chatRows[chatId]!.characterIds),
    characterNames: new Set(chatRows[chatId]!.characterIds.map((id) => names[id]!)),
  },
  personaName: "Ylli",
  characterName: (id: string) => names[id] ?? null,
  chatInfo: chatInfoLookup(async (id) => chatRows[id] ?? null),
});

const narration = "The rain eases as Ylli steps out.";
const dmActivity = (character: string, characterId: string | undefined, chatId: string, message: string) => ({
  raw: `[dm: character="${character}" message="${message}"]`,
  command: { type: "dm", character, message },
  dm: { chatId, messageId: `${chatId}-msg`, characterName: character, ...(characterId ? { characterId } : {}) },
});
const rows = [
  {
    id: "texted-jessica",
    role: "system",
    content: "[Text message from Ylli to Jessica]\nanyone up for drinks?\n[End of text message]",
    extra: {
      roleplayPersonaDm: {
        chatId: "galchat",
        messageId: "g1",
        characterId: "jessica",
        characterName: "Jessica",
        private: false,
      },
    },
  },
  {
    id: "influence-card",
    role: "system",
    content: "Jessica will meet Ylli at the bar at nine.",
    extra: {
      hiddenFromAI: true,
      roleplayStoryInfluence: {
        influenceId: "inf1",
        sourceChatId: "galchat",
        sourceChatName: "GalChat",
        characterName: "Jessica",
      },
    },
  },
  {
    id: "narrator",
    role: "assistant",
    characterId: null,
    content: narration,
    extra: {
      roleplayCommandActivity: [
        dmActivity("Raven", "raven", "galchat", "can't sleep. you?"),
        dmActivity("Jessica", "jessica", "raven-dm", "see you at nine"),
        // Saved before texts carried the sender's id: matched by name.
        dmActivity("Raven", undefined, "elsewhere", "old text"),
      ],
      connectedInfluences: [{ id: "inf1", content: "Jessica will meet Ylli at the bar at nine.", inWorld: true }],
    },
  },
  {
    id: "texted-raven",
    role: "system",
    content: "[Text message from Ylli to Raven]\nsame. wanna talk?\n[End of text message]",
    extra: {
      roleplayPersonaDm: {
        chatId: "raven-dm",
        messageId: "r1",
        characterId: "raven",
        characterName: "Raven",
        private: true,
      },
    },
  },
  {
    id: "hidden-from-raven",
    role: "user",
    content: "I check my phone.",
    extra: { hiddenFromAICharacterIds: ["raven"] },
  },
  { id: "hidden", role: "user", content: "secret", extra: { hiddenFromAI: true } },
];

// --- Raven's private chat: narration, the texts Raven sent, the GalChat card only if she were in GalChat (she isn't).
{
  const lines = (await roleplayEvents(rows, context("raven-dm"), 20)).map((event) => formatChatEventLine(event));
  assert.equal(lines.length, 1, lines.join("\n"));
  const [narrator] = lines;
  assert.match(narrator!, /^\[Narrator\]: The rain eases/);
  assert.match(narrator!, /\[Text message from Raven\]\ncan't sleep\. you\?/, "Raven sent it: she knows it");
  assert.match(narrator!, /old text/, "an older text matched by the sender's name");
  assert.doesNotMatch(narrator!, /see you at nine/, "Jessica's text went to this chat: it is its own message there");
  assert.doesNotMatch(narrator!, /bar at nine/, "the influence the reply used shows as its card, not twice");
  assert.ok(!lines.some((line) => line.includes("same. wanna talk")), "the text to this chat is its own message");
  assert.ok(!lines.some((line) => line.includes("anyone up for drinks")), "Raven isn't in GalChat");
  assert.ok(!lines.some((line) => line.includes("I check my phone")), "hidden from Raven with /hide");
}

// --- GalChat: the influence came from it and the text went to it (its own messages); the private text stays private.
{
  const lines = (await roleplayEvents(rows, context("galchat"), 20)).map((event) => formatChatEventLine(event));
  assert.ok(!lines.some((line) => line.includes("same. wanna talk")), "Ylli texted Raven privately");
  assert.ok(!lines.some((line) => line.includes("anyone up for drinks")), "GalChat already has this text");
  assert.ok(!lines.some((line) => line.includes("bar at nine")), "GalChat passed this on itself");
  const narrator = lines.find((line) => line.startsWith("[Narrator]"))!;
  assert.match(narrator, /see you at nine/, "Jessica sent it to Raven's chat; she knows it");
  assert.doesNotMatch(narrator, /can't sleep/, "Raven's text went to GalChat: its own message there");
  assert.ok(lines.includes("[Ylli]: I check my phone."));
  assert.ok(!lines.some((line) => line.includes("secret")));
}

// --- A third chat with Jessica and Raven sees both cards as events.
{
  chatRows.third = { name: "Third", characterIds: ["jessica", "raven"] };
  const ctx = context("third");
  const texted = await roleplayRowEvent(rows[3]!, ctx);
  assert.equal(formatChatEventLine(texted!), '(Ylli texted Raven privately: "same. wanna talk?")');
  const toGalChat = await roleplayRowEvent(rows[0]!, ctx);
  assert.equal(formatChatEventLine(toGalChat!), '(Ylli texted Jessica in "GalChat": "anyone up for drinks?")');
  const card = await roleplayRowEvent(rows[1]!, ctx);
  assert.equal(
    formatChatEventLine(card!),
    '(From Ylli\'s texts with Jessica in "GalChat": Jessica will meet Ylli at the bar at nine.)',
  );
}

// --- The window counts events the reader sees, newest first.
{
  const events = await roleplayEvents(rows, context("galchat"), 1);
  assert.equal(events.length, 1);
  assert.equal(events[0]!.messageId, "hidden-from-raven");
}

// --- The story link: a link, or an unlinked DM chat's origin Roleplay.
{
  assert.deepEqual(storyLinkOf({ mode: "conversation", connectedChatId: "rp", metadata: {} }), {
    storyChatId: "rp",
    kind: "linked",
  });
  assert.deepEqual(storyLinkOf({ mode: "conversation", connectedChatId: null, metadata: '{"dmOriginChatId":"rp"}' }), {
    storyChatId: "rp",
    kind: "private",
  });
  assert.deepEqual(
    storyLinkOf({ mode: "conversation", connectedChatId: "other", metadata: { dmOriginChatId: "rp" } }),
    { storyChatId: "other", kind: "linked" },
    "a DM chat linked since belongs to its link",
  );
  assert.equal(storyLinkOf({ mode: "roleplay", connectedChatId: "c", metadata: {} }), null);
  assert.equal(isStoryChatOf({ mode: "conversation", metadata: { dmOriginChatId: "rp" } }, "rp"), true);
  assert.equal(isStoryChatOf({ mode: "conversation", metadata: { dmOriginChatId: "rp" } }, "rp2"), false);
}

// --- The Connected Roleplay block a private DM chat gets: the story with Raven's texts, never empty of what happened.
{
  const { resolveConversationConnectedChatContext } =
    await import("../../../packages/server/src/routes/generate/conversation-connected-context.js");
  const result = await resolveConversationConnectedChatContext({
    chatId: "raven-dm",
    connectedChatId: "rp",
    conversationCommandsEnabled: false,
    chatMeta: {},
    personaName: "Ylli",
    chats: {
      async getById(id: string) {
        if (id === "rp") return { id: "rp", name: "rp test chat 1", mode: "roleplay", characterIds: ["raven"] };
        const row = chatRows[id];
        return row ? { id, mode: "conversation", ...row } : null;
      },
      async listMessages() {
        return rows;
      },
    },
    chars: {
      async getById(id: string) {
        return names[id] ? { data: JSON.stringify({ name: names[id] }) } : null;
      },
    },
    gameStateStore: {
      async getLatestCommitted() {
        return null;
      },
      async getLatest() {
        return null;
      },
      async getForGeneration() {
        return null;
      },
    },
    wrapFormat: "xml",
  });
  assert.match(result.connectedChatBlock ?? "", /\[Text message from Raven\]\s+can't sleep\. you\?/);
  assert.doesNotMatch(result.connectedChatBlock ?? "", /anyone up for drinks/);
}

// --- What a Conversation reply passed on is remembered as its card says it, not as a bare tag.
{
  const { conversationPromptHistoryContent } =
    await import("../../../packages/server/src/routes/generate/conversation-prompt-formatting.js");
  const reply = {
    role: "assistant",
    content: "See you there!",
    extra: {
      conversationCommandContent: "See you there! <influence>Jessica will meet Ylli at nine.</influence>",
      sentInfluences: [
        {
          influenceId: "inf1",
          targetChatId: "rp",
          targetChatName: "rp test chat 1",
          content: "Jessica will meet Ylli at nine.",
        },
      ],
    },
  };
  assert.equal(
    conversationPromptHistoryContent(reply, "conversation"),
    'See you there!\n[Passed to "rp test chat 1": Jessica will meet Ylli at nine.]',
  );
  const withoutCard = { ...reply, extra: { conversationCommandContent: "Hi <influence>x</influence>" } };
  assert.equal(conversationPromptHistoryContent(withoutCard, "conversation"), "Hi <influence>x</influence>");
}

console.log("chat-events regression passed");
