// One way for other chats to read a Roleplay (#10961): story narration for every reader, the texts it embeds and the
// cards for what crossed between chats only for a chat whose characters sent or got them, and never a card whose other
// end is the reader itself.
import assert from "node:assert/strict";

const { roleplayEvents, roleplayRowEvent, formatChatEventLine, chatInfoLookup } =
  await import("../../../packages/server/src/services/conversation/chat-events.js");
const { storyLinkOf, storyChatIdOf } = await import("../../../packages/server/src/services/conversation/story-link.js");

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
        participantIds: ["jessica", "mia"],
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
  const dm = { mode: "conversation", connectedChatId: null, characterIds: '["raven"]' };
  assert.deepEqual(storyLinkOf({ ...dm, metadata: '{"dmOriginChatId":"rp","dmTargetCharacterId":"raven"}' }), {
    storyChatId: "rp",
    kind: "private",
  });
  assert.equal(
    storyLinkOf({ ...dm, characterIds: ["raven", "mia"], metadata: { dmOriginChatId: "rp" } }),
    null,
    "a DM chat someone added characters to is a group now, not the story's",
  );
  assert.equal(
    storyLinkOf({ ...dm, characterIds: ["mia"], metadata: { dmOriginChatId: "rp", dmTargetCharacterId: "raven" } }),
    null,
    "nor one whose character was swapped out",
  );
  assert.deepEqual(
    storyLinkOf({ mode: "conversation", connectedChatId: "other", metadata: { dmOriginChatId: "rp" } }),
    { storyChatId: "other", kind: "linked" },
    "a DM chat linked since belongs to its link",
  );
  assert.equal(storyLinkOf({ mode: "roleplay", connectedChatId: "c", metadata: {} }), null);
  assert.equal(
    storyChatIdOf({ ...dm, metadata: { dmOriginChatId: "rp" } }),
    "rp",
    "a DM chat that recorded no character",
  );
}

// --- The Connected Roleplay block a private DM chat gets: the story with Raven's texts, never empty of what happened.
{
  const { resolveConversationConnectedChatContext } =
    await import("../../../packages/server/src/routes/generate/conversation-connected-context.js");
  const story = {
    chatId: "raven-dm",
    storyKind: "private" as const,
    connectedChatId: "rp",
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
    wrapFormat: "xml" as const,
  };
  const result = await resolveConversationConnectedChatContext(story);
  assert.equal(result.storyTime, null, "nothing to answer: real time and schedules");
  const dm = { role: "assistant", characterId: "raven", extra: { roleplayDmOrigin: { sourceChatId: "rp" } } };
  const answering = await resolveConversationConnectedChatContext({ ...story, messages: [dm] });
  assert.deepEqual(answering.storyTime, { now: null });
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
  // The bracket form, read as the parser reads it: a quoted value may hold a "]".
  const bracket = {
    ...reply,
    extra: {
      ...reply.extra,
      conversationCommandContent: 'See you there! [influence: summary="Meet at the bar [the old one] at nine."] Bye.',
    },
  };
  assert.equal(
    conversationPromptHistoryContent(bracket, "conversation"),
    'See you there!  Bye.\n[Passed to "rp test chat 1": Jessica will meet Ylli at nine.]',
  );
  // Model output full of openers costs one pass, not a regex backtracking over it.
  const noisy = { ...reply, extra: { ...reply.extra, conversationCommandContent: "[influence:".repeat(20000) } };
  const started = Date.now();
  conversationPromptHistoryContent(noisy, "conversation");
  assert.ok(Date.now() - started < 500, "an unclosed command stays as written, quickly");
}

// --- A chat named like a tag keeps its name through the seeded "Clean HTML (Outgoing Prompt)" regex, and the line for an
// influence the story used says where the texts were sent, like its DMs do (#11182).
{
  const { conversationPromptHistoryContent } =
    await import("../../../packages/server/src/routes/generate/conversation-prompt-formatting.js");
  const { CLEAN_HTML_FIND_REGEX } = await import("../../../packages/server/src/db/seed-regex.js");
  const { formatRoleplayChatTexts } = await import("../../../packages/shared/src/types/roleplay-command.js");
  const cleaned = (text: string) => text.replace(new RegExp(CLEAN_HTML_FIND_REGEX, "g"), "");
  const used = (influence: Record<string, unknown>) =>
    cleaned(
      conversationPromptHistoryContent(
        {
          role: "assistant",
          content: "*Rain.*",
          extra: {
            connectedInfluences: [
              { id: "i", content: "Drinks at nine.", sourceChatName: "<Night Owls>", inWorld: true, ...influence },
            ],
          },
        },
        "roleplay",
      ),
    ).split("\n")[0];
  assert.equal(used({ characterName: "Raven", private: true }), "From the private texts with Raven: Drinks at nine.");
  assert.equal(
    used({ characterName: "Raven", groupName: "<Night Owls>" }),
    'From the texts with Raven in the group chat "Night Owls": Drinks at nine.',
  );
  assert.equal(used({ groupName: "<3 gang" }), 'From the texts in the group chat "<3 gang": Drinks at nine.');
  assert.equal(used({ characterName: "Raven" }), "From the texts with Raven: Drinks at nine.", "used before #11182");
  assert.equal(used({ inWorld: false }), 'Out-of-character note from "Night Owls": Drinks at nine.');

  const raw = '[dm: character="Raven" message="hey"]';
  const dm = { chatId: "c", messageId: "m", characterName: "Raven" };
  const sentDm = (groupName: unknown) =>
    conversationPromptHistoryContent(
      {
        role: "assistant",
        content: "*Rain.*",
        extra: {
          roleplayCommandActivity: [
            { raw, command: { type: "dm", character: "Raven", message: "hey" }, dm: { ...dm, groupName } },
          ],
        },
      },
      "roleplay",
    );
  assert.match(cleaned(sentDm("<Night Owls>")), /message from Raven in the group chat "Night Owls"\]/);
  assert.match(sentDm(["<Night Owls>"]), /message from Raven\]/, "an import's odd value leaves the rest");
  const passedOn = conversationPromptHistoryContent(
    {
      role: "assistant",
      content: "ok",
      extra: { sentInfluences: [{ influenceId: "i", targetChatId: "rp", targetChatName: "<RP>", content: "x" }] },
    },
    "conversation",
  );
  assert.equal(cleaned(passedOn), 'ok\n[Passed to "RP": x]');
  const texts = { personaName: "Ylli", characterName: null, lines: ["[Raven]: hey"], leftOut: 0 };
  assert.match(cleaned(formatRoleplayChatTexts({ ...texts, chatName: "<Night Owls>" })), /group chat "Night Owls"\]/);
}

// --- The influence stripper keeps the text's own offsets and goes on past a command that never closes.
{
  const { stripInfluenceCommands } =
    await import("../../../packages/server/src/services/conversation/character-commands.js");
  assert.equal(stripInfluenceCommands("İ <influence>secret</influence> tail"), "İ  tail", "İ lowercases to two units");
  assert.equal(
    stripInfluenceCommands('[influence: "unclosed] <INFLUENCE>x</Influence> tail'),
    '[influence: "unclosed]  tail',
    "an unclosed bracket stays, the complete tag after it goes",
  );
  assert.equal(stripInfluenceCommands("<influence>open [influence: a] b"), "<influence>open  b");
  assert.equal(stripInfluenceCommands('a [influence: summary="x ] y"] b'), "a  b", "a quoted ] stays inside");
}

// --- A name with " to " in it: the card's own character name says where the envelope splits.
{
  const { readRoleplayTextEnvelope } = await import("../../../packages/shared/src/types/roleplay-command.js");
  const line = "[Text message from Ylli to Road to Nowhere]\nhi\n[End of text message]";
  assert.deepEqual(readRoleplayTextEnvelope(line, { to: "Road to Nowhere" }), { from: "Ylli", to: "Road to Nowhere" });
  const reply = "[Text message from Road to Nowhere to Ylli]\nhey\n[End of text message]";
  assert.deepEqual(readRoleplayTextEnvelope(reply, { from: "Road to Nowhere" }), {
    from: "Road to Nowhere",
    to: "Ylli",
  });
  // A persona with " to " in its name, on both cards.
  assert.deepEqual(
    readRoleplayTextEnvelope("[Text message from Raven to Back to Black]\nhey\n[End of text message]", {
      from: "Raven",
    }),
    { from: "Raven", to: "Back to Black" },
  );
  assert.deepEqual(
    readRoleplayTextEnvelope("[Text message from Back to Black to Raven]\nhi\n[End of text message]", { to: "Raven" }),
    { from: "Back to Black", to: "Raven" },
  );
}

// --- Audiences saved on the card: a text to everyone reached the cast the chat had then, not one who joined later.
{
  const toEveryone = {
    id: "to-everyone",
    role: "system",
    content: "[Text message from Ylli to everyone]\nwho's in?\n[End of text message]",
    extra: {
      roleplayPersonaDm: {
        chatId: "galchat",
        messageId: "g9",
        characterId: null,
        characterName: "everyone",
        private: false,
        recipientIds: ["jessica"],
      },
    },
  };
  const third = { name: "Third", characterIds: ["mia", "raven"] };
  const reader = (characterIds: string[]) => ({
    ...context("raven-dm"),
    reader: {
      chatId: "third",
      characterIds: new Set(characterIds),
      characterNames: new Set(characterIds.map((id) => names[id]!)),
    },
    chatInfo: chatInfoLookup(async (id) => (id === "third" ? third : (chatRows[id] ?? null))),
  });
  assert.equal(await roleplayRowEvent(toEveryone, reader(["mia", "raven"])), null, "Mia joined GalChat later");
  assert.match(
    formatChatEventLine((await roleplayRowEvent(toEveryone, reader(["jessica"])))!),
    /Ylli texted everyone in "GalChat"/,
  );
  // The persona the text was sent as, even when the reader's chat has another one.
  const asAnother = { ...context("raven-dm"), personaName: "Someone Else" };
  const card = rows.find((row) => row.id === "texted-jessica")!;
  const thirdReader = {
    ...asAnother,
    reader: { chatId: "third", characterIds: new Set(["jessica"]), characterNames: new Set(["Jessica"]) },
  };
  assert.match(formatChatEventLine((await roleplayRowEvent(card, thirdReader))!), /^\(Ylli texted Jessica/);
  // An influence card hidden by hand (Hide from AI) stays hidden from other readers too.
  const influence = rows.find((row) => row.id === "influence-card")!;
  const hiddenByHand = { ...influence, extra: { ...influence.extra, visibilityManual: true } };
  assert.ok(await roleplayRowEvent(influence, thirdReader), "the card is hidden from the story's own prompt only");
  // A card saved before the audience lists names nobody: the chat's cast now may hold someone who joined later.
  const legacyInfluence = structuredClone(influence);
  delete (legacyInfluence.extra.roleplayStoryInfluence as { participantIds?: string[] }).participantIds;
  assert.equal(await roleplayRowEvent(legacyInfluence, thirdReader), null);
  const legacyToEveryone = structuredClone(toEveryone);
  delete (legacyToEveryone.extra.roleplayPersonaDm as { recipientIds?: string[] }).recipientIds;
  assert.equal(await roleplayRowEvent(legacyToEveryone, reader(["jessica"])), null, "nor a text to everyone");
  assert.equal(await roleplayRowEvent(hiddenByHand, thirdReader), null);
}

// --- A long scene goes whole, and so does each text in it.
{
  const long = {
    id: "long",
    role: "assistant",
    content: `${"Rain. ".repeat(400)}\n\nShe puts the phone away. END-OF-SCENE`,
    extra: {
      roleplayDocuments: [],
      roleplayCommandActivity: [dmActivity("Raven", "raven", "raven-dm", "late text")],
    },
  };
  const event = await roleplayRowEvent(long, context("galchat"));
  assert.ok(event, "narration is for every reader");
  const ravenReader = {
    ...context("galchat"),
    reader: { chatId: "third", characterIds: new Set(["raven"]), characterNames: new Set(["Raven"]) },
  };
  const withText = await roleplayRowEvent(long, ravenReader);
  assert.match(withText!.text, /late text/, "the text after a long scene still reaches the one who sent it");
  assert.match(withText!.text, /END-OF-SCENE/, "with the end of the narration around it");
  // A long sender name and a long text: the text and its closing line are whole.
  const longName = "Alexandria Montgomery-Featherstonehaugh the Third";
  const body = `${"y".repeat(6000)} END-OF-TEXT`;
  const named = {
    ...long,
    id: "long-name",
    extra: { ...long.extra, roleplayCommandActivity: [dmActivity(longName, "raven", "raven-dm", body)] },
  };
  const whole = await roleplayRowEvent(named, ravenReader);
  assert.ok(whole!.text.includes(`${body}\n[End of text message]`), "the text isn't cut");
  // The player's own turn, their /dm, the reply to it and a passed-on influence carry their whole text too.
  const third = {
    ...context("galchat"),
    reader: { chatId: "third", characterIds: new Set(["jessica"]), characterNames: new Set(["Jessica"]) },
  };
  const reply = { chatId: "galchat", messageId: "g2", personaDmMessageId: "g1", characterId: "jessica" };
  for (const row of [
    { id: "turn", role: "user", extra: {} },
    { id: "reply", role: "system", extra: { roleplayDmReply: { ...reply, characterName: "Jessica", private: false } } },
    ...rows.filter((row) => row.id === "texted-jessica" || row.id === "influence-card"),
  ]) {
    const text = (await roleplayRowEvent({ ...row, content: body }, third))?.text ?? "";
    assert.ok(text.includes(body), `${row.id} arrives whole`);
  }
}

// --- A "From <roleplay>" copy from before #10820 is the story's, not something the persona said.
{
  const { conversationRowEvents } = await import("../../../packages/server/src/services/conversation/chat-events.js");
  const legacy = {
    id: "legacy",
    role: "user",
    content: "The door creaks open.",
    extra: { roleplayDmSourceChatId: "rp", roleplayDmSourceUserMessageId: "m1" },
  };
  const ctx = { personaName: "Ylli", characterName: () => null, memberNames: [] };
  assert.deepEqual(await conversationRowEvents(legacy, ctx), [
    { messageId: "legacy", speaker: null, text: "From the roleplay: The door creaks open." },
  ]);
}

console.log("chat-events regression passed");
