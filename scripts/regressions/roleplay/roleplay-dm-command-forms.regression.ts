// The Roleplay `dm` command in its tag forms (#10820). Some models write `<dm: … />` instead of `[dm: …]`; the
// tag has to send the DM and leave the Roleplay text, finished and while it streams, like the bracket form.
import assert from "node:assert/strict";
import { parseDirectMessageCommands } from "../../../packages/server/src/services/conversation/character-commands.js";
import {
  parseRoleplayCommands,
  RoleplayCommandStreamFilter,
} from "../../../packages/server/src/services/generation/roleplay-commands.js";
import { parseRoleplayDmReplyCommands } from "../../../packages/server/src/routes/generate/reply-commands.js";

const dm = (text: string) => {
  const parsed = parseDirectMessageCommands(text);
  return { text: parsed.cleanContent, dms: parsed.commands.map(({ character, message }) => ({ character, message })) };
};

// The bracket form is unchanged.
assert.deepEqual(dm('She texts you. [dm: character="Raven" message="Hi \\"you\\"."] Done.'), {
  text: "She texts you.  Done.",
  dms: [{ character: "Raven", message: 'Hi "you".' }],
});

// xiaomi/mimo-v2.6-pro's two replies from the report, verbatim.
const mimoOne =
  "*Raven stares at you for a long, unreadable moment, then pulls out her phone, taps the screen a few times, and sets it face-down on the table.* There. Now you have no excuse for leaving me alone.\n\n" +
  '<dm: character="Raven" message="You\'re annoying. But the hot chocolate was decent. Don\'t read into that." />';
assert.deepEqual(dm(mimoOne), {
  text: "*Raven stares at you for a long, unreadable moment, then pulls out her phone, taps the screen a few times, and sets it face-down on the table.* There. Now you have no excuse for leaving me alone.",
  dms: [{ character: "Raven", message: "You're annoying. But the hot chocolate was decent. Don't read into that." }],
});
const mimoTwo =
  "*A moment later, your phone buzzes.*\n\n" +
  '<dm: character="Raven" message="You could just say hello like a normal person instead of lurking in doorways. It\'s unsettling."\n/>\n\n' +
  "*I tuck the phone away without looking up from my book.* There.";
assert.deepEqual(dm(mimoTwo), {
  text: "*A moment later, your phone buzzes.*\n\n*I tuck the phone away without looking up from my book.* There.",
  dms: [
    {
      character: "Raven",
      message: "You could just say hello like a normal person instead of lurking in doorways. It's unsettling.",
    },
  ],
});

// `to="private"` picks the 1:1 chat (#10937); the same words inside the message are only text.
const target = (text: string) => parseDirectMessageCommands(text).commands.map(({ message, to }) => ({ message, to }));
assert.deepEqual(target('[dm: character="Raven" to="private" message="Just us."]'), [
  { message: "Just us.", to: "private" },
]);
assert.deepEqual(target('<dm character="Raven" to=private>Just us.</dm>'), [{ message: "Just us.", to: "private" }]);
assert.deepEqual(target('[dm: character="Raven" message="Say to=\\"private\\" to me."]'), [
  { message: 'Say to="private" to me.', to: undefined },
]);
assert.deepEqual(target('[dm: character="Raven" to="linked" message="Hi."]'), [{ message: "Hi.", to: undefined }]);
// Quotes inside the message end it only where parseQuotedParam ends it, so its to=private stays text.
assert.deepEqual(target('[dm: character="Raven" message="Say "hello to=private world" tomorrow"]'), [
  { message: 'Say "hello to=private world" tomorrow', to: undefined },
]);
// Curly quotes around the message hide a to= inside it too.
assert.deepEqual(target('[dm: character="Raven" message=\u2018Say to=private please.\u2019]'), [
  { message: "Say to=private please.", to: undefined },
]);
assert.deepEqual(target("[dm: character=\u201cRaven\u201d to=\u201cprivate\u201d message=\u201cJust us.\u201d]"), [
  { message: "Just us.", to: "private" },
]);

// The other tag shapes: no colon, no self-close, the message as the tag's body, `>` inside a value, curly quotes.
assert.deepEqual(dm('A <dm character="Raven" message="hi" /> B'), {
  text: "A  B",
  dms: [{ character: "Raven", message: "hi" }],
});
assert.deepEqual(dm('A <dm: character="Raven" message="8 > 7, \\"right\\"?"> B'), {
  text: "A  B",
  dms: [{ character: "Raven", message: '8 > 7, "right"?' }],
});
assert.deepEqual(dm('A <dm character="Raven">See you at 8.\nBring snacks.</dm> B'), {
  text: "A  B",
  dms: [{ character: "Raven", message: "See you at 8.\nBring snacks." }],
});
assert.deepEqual(dm("A <dm: character=“Raven” message=“quiet > loud”/> B"), {
  text: "A  B",
  dms: [{ character: "Raven", message: "quiet > loud" }],
});
// A paired tag with a message= ends at its </dm>; message= wins over the body.
assert.deepEqual(dm('A <dm character="Raven" message="hi">hi there</dm> B'), {
  text: "A  B",
  dms: [{ character: "Raven", message: "hi" }],
});
// Two DMs, one of each form, keep their order.
assert.deepEqual(
  dm('<dm character="Jessica" message="one" />\n[dm: character="Raven" message="two"]').dms.map((d) => d.message),
  ["one", "two"],
);
// A tag without a character or message, and plain `<dm>`, are prose.
assert.equal(dm("Text me <dm me later> or <dm>soon</dm>.").text, "Text me <dm me later> or <dm>soon</dm>.");
assert.deepEqual(dm("Text me <dm me later>.").dms, []);
// An unfinished tag is left as text, like an unfinished bracket.
assert.equal(dm('Hi <dm: character="Raven" message="oops').text, 'Hi <dm: character="Raven" message="oops');

// A DM with no message is hidden while streaming, so the saved reply drops it too, alone or beside a real DM.
{
  const reply = (text: string) =>
    parseRoleplayDmReplyCommands(text, {
      charInfo: [{ id: "raven", name: "Raven" }],
      listCharacters: async () => [],
    });
  assert.equal((await reply('A <dm character="Raven" /> B')).text, "A  B");
  assert.equal((await reply('A [dm: character="Raven"] B')).text, "A  B");
  const both = await reply('A <dm character="Raven" /> B [dm: character="Raven" message="hi"] C');
  assert.equal(both.text, "A  B  C");
  assert.equal(both.commands.length, 1);
  // The empty one is removed where it stands, not where the same text first appears inside the real DM.
  const quoted = await reply('Use <dm character="Raven" message="Type [dm:] later" /> then [dm:]');
  assert.equal(quoted.text, "Use  then");
  assert.equal(quoted.commands[0]!.message, "Type [dm:] later");
}

// The reply path resolves the target and strips the tag; a cardless target gets the visible fallback.
{
  const parsed = await parseRoleplayDmReplyCommands(mimoOne, {
    charInfo: [{ id: "raven", name: "Raven" }],
    listCharacters: async () => [],
  });
  assert.equal(parsed.commands.length, 1);
  assert.equal(parsed.commands[0]!.resolvedCharacterId, "raven");
  assert.ok(!parsed.text.includes("<dm"), parsed.text);
  assert.equal(parsed.activity.length, 1);
}

// While streaming, the tag never shows, however the chunks split it, and prose around it does.
const streamed = (text: string, size: number) => {
  const filter = new RoleplayCommandStreamFilter();
  let out = "";
  for (let i = 0; i < text.length; i += size) out += filter.push(text.slice(i, i + size));
  return out + filter.flush();
};
for (const size of [1, 2, 3, 7, 1000]) {
  const out = streamed(mimoTwo, size);
  assert.ok(!out.includes("<dm") && !out.includes("hello like a normal person"), `size ${size}: ${out}`);
  assert.ok(out.startsWith("*A moment later, your phone buzzes.*") && out.endsWith("There."), `size ${size}: ${out}`);
  const body = streamed('A <dm character="Raven">See you\nat 8</dm> B', size);
  assert.equal(body, "A  B", `size ${size}`);
  assert.equal(
    streamed("Text me <dm me later>, a < b, <dm>x</dm> <d", size),
    "Text me <dm me later>, a < b, <dm>x</dm> <d",
  );
  assert.equal(streamed("Ends with <dm", size), "Ends with <dm");
  // The prompt's `</commands>` copied into the reply (mimo, 2026-12-14) never shows; prose about commands does.
  const wrapped = '"Sit. Breathe."\n</commands>';
  assert.equal(streamed(wrapped, size), '"Sit. Breathe."\n', `size ${size}`);
  assert.equal(streamed('<commands >\n[notes: content="x"]\n</COMMANDS>\nA', size), "\n\n\nA", `size ${size}`);
  assert.equal(streamed("Her <commands are> law. a </c", size), "Her <commands are> law. a </c", `size ${size}`);
  // A tag that never gets its </dm> ends at its `>` when the reply ends: the prose after it is kept, as in the
  // saved text (the multiplayer room view pushes a finished message and flushes).
  assert.equal(
    streamed('A <dm: character="Raven" message="hi"> B [notes: content="x"] C', size),
    "A  B  C",
    `size ${size}`,
  );
  assert.equal(streamed('A <dm character="Raven" message="hi"> B', size), "A  B", `size ${size}`);
  // A paired tag with message= never shows its body or </dm> while streaming.
  assert.equal(streamed('A <dm character="Raven" message="hi">hi there</dm> B', size), "A  B", `size ${size}`);
}

console.log("roleplay-dm-command-forms: ok");

// The DM chat keeps the Roleplay message the DM answered as a context row, not as a message in the user's name.
{
  const { handleRoleplayDmCommand } =
    await import("../../../packages/server/src/services/generation/roleplay-dm-command-runtime.js");
  type Row = { id: string; role: string; content: string; characterId: string | null; extra: Record<string, unknown> };
  const chatsById: Record<string, Record<string, unknown>> = {
    rp: { id: "rp", name: "Story clock test RP", mode: "roleplay", connectedChatId: "convo", characterIds: ["raven"] },
    convo: {
      id: "convo",
      name: "Story clock test DMs",
      mode: "conversation",
      connectedChatId: "rp",
      characterIds: ["raven"],
      metadata: { linkedRoleplayInStory: true },
    },
  };
  const rows: Row[] = [];
  let nextId = 0;
  const chats = {
    getById: async (id: string) => (chatsById[id] as never) ?? null,
    list: async () => Object.values(chatsById) as never,
    listMessages: async (chatId: string) =>
      rows.filter((row) => (row as never as { chatId: string }).chatId === chatId),
    create: async () => null,
    createMessage: async (input: {
      chatId: string;
      role: string;
      characterId: string | null;
      content: string;
      extra?: Record<string, unknown>;
    }) => {
      const row = { id: `m${++nextId}`, ...input, extra: input.extra ?? {}, createdAt: new Date().toISOString() };
      rows.push(row);
      return row;
    },
    updateMessageExtra: async () => {
      throw new Error("the context row is tagged in the same insert");
    },
    // These commands carry no saved place, so nothing is written back.
    patchRoleplayCommandActivity: async () => {
      throw new Error("a DM without a saved place writes nothing back");
    },
    patchMetadata: async () => {},
    markAutonomousUnread: async () => {},
    remove: async () => {},
  };
  const actions: Array<Record<string, unknown>> = [];
  const send = () =>
    handleRoleplayDmCommand({
      command: { type: "dm", character: "Raven", message: "You're annoying.", resolvedCharacterId: "raven" },
      chatId: "rp",
      sourceChat: chatsById.rp as never,
      messageId: "reply",
      allChatMessages: [{ id: "u1", role: "user", content: "ooc request: could you send a dm?" }],
      chats,
      sendAssistantAction: (data) => actions.push(data),
    });
  await send();
  assert.deepEqual(
    rows.map(({ role, content }) => ({ role, content })),
    [
      { role: "system", content: "ooc request: could you send a dm?" },
      { role: "assistant", content: "You're annoying." },
    ],
  );
  assert.deepEqual(rows[0]!.extra.roleplayDmContext, {
    sourceChatId: "rp",
    sourceChatName: "Story clock test RP",
    sourceUserMessageId: "u1",
    sourceRole: "user",
  });
  assert.equal(actions.at(-1)?.contextMessageId, rows[0]!.id);
  // A swipe of the same reply posts the DM again but not a second context row.
  await send();
  assert.deepEqual(
    rows.map(({ role }) => role),
    ["system", "assistant", "assistant"],
  );
  // A user row copied before this change still counts as the context, so it isn't added next to it.
  rows.splice(0, rows.length, { ...rows[0]!, role: "user" });
  await send();
  assert.deepEqual(
    rows.map(({ role }) => role),
    ["user", "assistant"],
  );
  // A private text to someone outside both casts fails like any DM, and writes nothing to either chat (#10937).
  rows.length = 0;
  actions.length = 0;
  await handleRoleplayDmCommand({
    command: { type: "dm", character: "Stranger", message: "Hi.", resolvedCharacterId: "stranger", to: "private" },
    chatId: "rp",
    sourceChat: chatsById.rp as never,
    messageId: "reply",
    allChatMessages: [{ id: "u1", role: "user", content: "text the stranger" }],
    chats,
    sendAssistantAction: (data) => actions.push(data),
  });
  assert.deepEqual(rows, []);
  assert.deepEqual(actions, [{ action: "dm_failed", chatId: "rp", sourceChatId: "rp" }]);
}

// The Conversation prompt labels the row as Roleplay context, not as the user's own line.
{
  const { prepareConversationPromptHistory, roleplayDmContextPromptLine } =
    await import("../../../packages/server/src/routes/generate/conversation-history-runtime.js");
  const extra = {
    roleplayDmContext: { sourceChatId: "rp", sourceChatName: "Story clock test RP", sourceUserMessageId: "u1" },
  };
  const line =
    '(Context from the roleplay "Story clock test RP", not a message in this chat. Fel wrote there: ooc request: could you send a dm?)';
  assert.equal(
    roleplayDmContextPromptLine({ role: "system", content: "ooc request: could you send a dm?", extra }, "Fel"),
    line,
  );
  // A prompt-only regex already ran on the prepared text; the label wraps that text, not the stored row.
  assert.equal(
    roleplayDmContextPromptLine({ role: "system", content: "my SECRET plan", extra }, "Fel", "my MASKED plan"),
    '(Context from the roleplay "Story clock test RP", not a message in this chat. Fel wrote there: my MASKED plan)',
  );
  assert.equal(roleplayDmContextPromptLine({ role: "user", content: "hi", extra }, "Fel"), null);
  assert.equal(roleplayDmContextPromptLine({ role: "system", content: "Raven has joined the chat." }, "Fel"), null);

  const createdAt = "2026-07-15T17:00:00.000Z";
  const chatMessages = [
    { id: "ctx", role: "system", content: "ooc request: could you send a dm?", createdAt, extra },
    { id: "dm", role: "assistant", content: "You're annoying.", characterId: "raven", createdAt },
  ];
  const prepared = await prepareConversationPromptHistory({
    finalMessages: [
      { id: "ctx", role: "system", content: "ooc request: could you send a dm?", contextKind: "history" },
      { id: "dm", role: "assistant", content: "You're annoying.", contextKind: "history" },
    ],
    chatMessages,
    scopedMessages: chatMessages,
    chatMeta: {},
    chatId: "convo",
    chats: {
      async patchMetadata() {},
    },
    chars: {
      async getById() {
        return null;
      },
    },
    characterIds: ["raven"],
    allCharacterIds: ["raven"],
    convoCharInfo: [{ name: "Raven" }],
    convoCharNames: ["Raven"],
    personaName: "Fel",
    nowInstant: new Date("2026-07-15T18:00:00.000Z"),
    promptTimeZone: "UTC",
    wrapFormat: "xml",
    connection: { provider: "openai", apiKey: "", model: "regression-model" },
    connectionId: "regression-connection",
    baseUrl: "https://example.invalid/v1",
  } as never);
  const promptText = prepared.finalMessages.map((message) => message.content).join("\n");
  assert.ok(promptText.includes(line), promptText);
  assert.ok(!/Fel: ooc request/u.test(promptText), promptText);

  // On a summarized past day the row goes with the day: the summary replaces it.
  const yesterday = "2026-07-14T17:00:00.000Z";
  const pastMessages = [
    { id: "ctx", role: "system", content: "ooc request: could you send a dm?", createdAt: yesterday, extra },
    { id: "dm", role: "assistant", content: "You're annoying.", characterId: "raven", createdAt: yesterday },
    { id: "now", role: "user", content: "morning", createdAt },
  ];
  const past = await prepareConversationPromptHistory({
    finalMessages: [
      { id: "ctx", role: "system", content: "ooc request: could you send a dm?", contextKind: "history" },
      { id: "dm", role: "assistant", content: "You're annoying.", contextKind: "history" },
      { id: "now", role: "user", content: "morning", contextKind: "history" },
    ],
    chatMessages: pastMessages,
    scopedMessages: pastMessages,
    chatMeta: { summaryTailMessages: 0, daySummaries: { "14.07.2026": { summary: "DAY_SUMMARY", keyDetails: [] } } },
    chatId: "convo-past",
    chats: {
      async patchMetadata() {
        throw new Error("the existing day summary needs no patch");
      },
    },
    chars: {
      async getById() {
        return null;
      },
    },
    characterIds: ["raven"],
    allCharacterIds: ["raven"],
    convoCharInfo: [{ name: "Raven" }],
    convoCharNames: ["Raven"],
    personaName: "Fel",
    nowInstant: new Date("2026-07-15T18:00:00.000Z"),
    promptTimeZone: "UTC",
    wrapFormat: "xml",
    connection: { provider: "openai", apiKey: "", model: "regression-model" },
    connectionId: "regression-connection",
    baseUrl: "https://example.invalid/v1",
  } as never);
  const pastText = past.finalMessages.map((message) => message.content).join("\n");
  assert.ok(pastText.includes("DAY_SUMMARY"), pastText);
  assert.ok(!pastText.includes("ooc request"), pastText);
}

// After a restart, the DM chat's activity is rebuilt from its rows; the context row counts as the user's turn, as the
// user copy it replaced did, so autonomous follow-ups behave as before.
{
  const { getActivityState, initializeActivityFromMessages } =
    await import("../../../packages/server/src/services/conversation/autonomous.service.js");
  const contextAt = "2026-07-15T17:00:00.000Z";
  const dmAt = "2026-07-15T17:00:05.000Z";
  initializeActivityFromMessages("dm-thread-reseed", [
    {
      role: "system",
      createdAt: contextAt,
      extra: JSON.stringify({
        roleplayDmContext: { sourceChatId: "rp", sourceChatName: null, sourceUserMessageId: "u1" },
      }),
    },
    { role: "assistant", createdAt: dmAt, characterId: "raven" },
  ]);
  const state = getActivityState("dm-thread-reseed");
  assert.equal(state?.lastUserMessageAt, Date.parse(contextAt));
  assert.equal(state?.lastAssistantMessageAt, Date.parse(dmAt));
  assert.equal(state?.lastMessageRole, "assistant");
  // Other system rows still don't count as the user.
  initializeActivityFromMessages("dm-thread-plain-system", [
    { role: "system", createdAt: contextAt },
    { role: "assistant", createdAt: dmAt, characterId: "raven" },
  ]);
  assert.equal(getActivityState("dm-thread-plain-system"), undefined);
}

console.log("roleplay-dm-command-forms: context row ok");

// The saved text drops the copied wrapper too, keeps a roll's place in the original text, and leaves the user's own
// messages alone.
{
  assert.equal(parseRoleplayCommands('"Sit. Breathe."\n</commands>').content, '"Sit. Breathe."\n');
  const text = '<commands>\nA [roll: dice="1d20"] B\n</commands>';
  const parsed = parseRoleplayCommands(text);
  assert.equal(parsed.content, "\nA  B\n");
  assert.equal(text.slice(parsed.roll!.start, parsed.roll!.end), '[roll: dice="1d20"]');
}

// The wrapper is dropped around a DM but never from its values, which the DM parser reads later.
{
  const text = '<commands>\n[dm: character="Raven" message="Use <commands> for the list."]\n</commands>';
  assert.equal(
    parseRoleplayCommands(text).content,
    '\n[dm: character="Raven" message="Use <commands> for the list."]\n',
  );
}
