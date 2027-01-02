import assert from "node:assert/strict";
import {
  parseConversationReplyCommands,
  parseRoleplayDmReplyCommands,
} from "../../packages/server/src/routes/generate/reply-commands.js";
import { stripCopiedPassedOnLines } from "../../packages/server/src/services/conversation/character-commands.js";
import { replaceBuiltInAgentDefinitions } from "../../packages/shared/dist/index.js";

// Pins the reply command parsing moved out of generate.routes.ts (#7573).

// [selfie] is an Illustrator command: it only counts while that package is installed.
replaceBuiltInAgentDefinitions([
  {
    id: "illustrator",
    name: "Illustrator",
    description: "Selfie fixture",
    phase: "post_processing",
    enabledByDefault: true,
    category: "utility",
    defaultTools: [],
    defaultSettings: {},
    defaultPromptTemplate: "",
  },
]);

const charInfo = [
  { id: "char-1", name: "Alice" },
  { id: "char-2", name: "Bob" },
];
const selfieMeta = { imageGenConnectionId: "image-default" };

// A "Passed to" line copied from the history is no command and no text: neither the shown reply nor the saved command
// text keeps it, and the real commands around it still run (#11182).
{
  const reply = (text: string) =>
    parseConversationReplyCommands(text, {
      chatId: "chat-1",
      chatMeta: selfieMeta,
      charInfo,
      targetCharId: "char-1",
      speakerAttribution: false,
    });
  const copied = reply('on my way\n[Passed to "Café RP": Alice heads to [the old] bar.]\nsee you');
  assert.equal(copied.text, "on my way\nsee you");
  assert.equal(copied.changed, true);
  assert.deepEqual(copied.commands, []);
  const both = reply('[Passed to the roleplay: old news] here [selfie: context="bar"]');
  assert.equal(both.text, "here");
  assert.equal(both.commandContent, 'here [selfie: context="bar"]');
  assert.deepEqual(
    both.commands.map((command) => command.type),
    ["selfie"],
  );
  assert.equal(reply('hey\n[Passed to "The "Big" RP": old news]\nyou').text, "hey\nyou", "quotes in the name");
  assert.equal(reply('hey\n[Passed to "RP": Alice sent [[a map]] to Bob.]\nyou').text, "hey\nyou", "two levels");
  assert.equal(reply('hi[Passed to "RP": old news] there').text, "hi there");
  const selfieCommands = (implicitSelfieText: string) =>
    parseConversationReplyCommands("see you", {
      chatId: "chat-1",
      chatMeta: selfieMeta,
      charInfo,
      targetCharId: "char-1",
      speakerAttribution: false,
      implicitSelfieText,
    }).commands;
  const selfie = (implicitSelfieText: string) => selfieCommands(implicitSelfieText).length;
  assert.equal(selfie("I just took a selfie for you!"), 1);
  assert.equal(selfie('[Passed to "RP": I just took a selfie for you!]'), 0, "a copied line takes no selfie");
  const scene = `on the pier${" with the harbour lights behind me".repeat(15)} and a red scarf`;
  assert.deepEqual(
    selfieCommands(`Sending you a selfie ${scene}`).map((command) => (command as { context?: string }).context),
    [scene],
    "what the sentence says about the selfie is kept whole",
  );
  // Merged group: the next speaker's line stays a line of its own.
  for (const said of ["hey ", ""])
    assert.equal(
      stripCopiedPassedOnLines(`Alice: ${said}[Passed to "RP": old news]\nBob: hi`),
      `Alice: ${said}\nBob: hi`,
    );
  for (const text of ["I passed to [the left]", "[Passed to you: nothing]", '[Passed to "RP": cut off'])
    assert.deepEqual({ text: reply(text).text, changed: reply(text).changed }, { text, changed: false });
  const started = Date.now();
  stripCopiedPassedOnLines('[Passed to "RP": ['.repeat(20000));
  stripCopiedPassedOnLines('[Passed to "": '.repeat(20000));
  stripCopiedPassedOnLines('[Passed to "RP": [['.repeat(20000));
  assert.ok(Date.now() - started < 500, "a reply full of openers costs one pass");
}

// Merged group: each speaker's selfie is credited to that speaker.
{
  const text = 'Alice: Here I am. [selfie: context="beach"]\nBob: Me too! [selfie: context="park"]';
  const parsed = parseConversationReplyCommands(text, {
    chatId: "chat-1",
    chatMeta: selfieMeta,
    charInfo,
    targetCharId: "char-1",
    speakerAttribution: true,
  });
  assert.equal(parsed.rawCount, 2);
  assert.deepEqual(
    parsed.commands.map((command) => command.type),
    ["selfie", "selfie"],
  );
  assert.deepEqual(parsed.commandCharacterIds, ["char-1", "char-2"], "each selfie belongs to its speaker");
  assert.equal(parsed.commandContent, text.trim(), "command content is the pre-parse reply");
  assert.equal(parsed.changed, true);
  assert.doesNotMatch(parsed.text, /\[selfie/u);
}

// [selfie: with="…"] names the others in a group selfie, in either order with context; the old forms read as before.
{
  const read = (text: string) =>
    parseConversationReplyCommands(text, {
      chatId: "chat-1",
      chatMeta: selfieMeta,
      charInfo,
      targetCharId: "char-1",
      speakerAttribution: false,
    });
  assert.deepEqual(read('[selfie: with="Bob" context="at the beach"]').commands, [
    { type: "selfie", context: "at the beach", withNames: ["Bob"] },
  ]);
  assert.deepEqual(read('[selfie: context="at the beach" with="Bob, Cy"]').commands, [
    { type: "selfie", context: "at the beach", withNames: ["Bob", "Cy"] },
  ]);
  assert.deepEqual(read('[selfie: with="Bob"]').commands, [{ type: "selfie", context: undefined, withNames: ["Bob"] }]);
  assert.deepEqual(read('[selfie: context="at the beach"]').commands, [{ type: "selfie", context: "at the beach" }]);
  assert.deepEqual(read('[selfie: "at the beach"]').commands, [{ type: "selfie", context: "at the beach" }]);
  assert.deepEqual(read("[selfie: at the beach]").commands, [{ type: "selfie", context: "at the beach" }]);
  assert.deepEqual(read("[selfie]").commands, [{ type: "selfie", context: undefined }]);
  assert.doesNotMatch(
    read('Hi [selfie: with="Bob" context="beach"]').text,
    /selfie/u,
    "the tag is hidden from the reply",
  );
}

// Without speaker attribution there is no per-command id list.
{
  const parsed = parseConversationReplyCommands("Hi [selfie]", {
    chatId: "chat-1",
    chatMeta: selfieMeta,
    charInfo,
    targetCharId: "char-1",
    speakerAttribution: false,
  });
  assert.equal(parsed.commandCharacterIds, null);
  assert.equal(parsed.commands.length, 1);
}

// Implicit selfie: no command written, but the reply claims a photo the user asked for.
{
  const text = "Sure, I just took a selfie at the beach for you!";
  const options = {
    chatId: "chat-1",
    chatMeta: selfieMeta,
    charInfo,
    targetCharId: "char-2",
    latestUserMessage: "Can you send me a selfie?",
  };
  const plain = parseConversationReplyCommands(text, { ...options, speakerAttribution: false });
  assert.equal(plain.changed, false);
  assert.equal(plain.rawCount, 0);
  assert.equal(plain.text, text);
  assert.deepEqual(
    plain.commands.map((command) => command.type),
    ["selfie"],
  );
  assert.equal(plain.commandContent, null, "a recovered selfie does not set command content");
  assert.equal(plain.commandCharacterIds, null, "no id list is created for a recovered selfie alone");

  // With an attributed id list, the recovered selfie is credited to the target.
  const withList = parseConversationReplyCommands("Bob: [react: 😀] I just took a selfie for you!", {
    ...options,
    speakerAttribution: true,
  });
  assert.deepEqual(
    withList.commands.map((command) => command.type),
    ["react", "selfie"],
  );
  assert.deepEqual(withList.commandCharacterIds, ["char-2", "char-2"], "the recovered selfie falls back to the target");

  const noImageGen = parseConversationReplyCommands(text, { ...options, chatMeta: {}, speakerAttribution: false });
  assert.deepEqual(noImageGen.commands, [], "no recovery without an image generation connection");
}

// Implicit selfie: a promised, conditional, uncertain or refused photo sends nothing, asked for or not; a photo sent
// now does, with its context from that sentence or bracketed action alone (#10926).
{
  const commandsFor = (text: string, latestUserMessage?: string) =>
    parseConversationReplyCommands(text, {
      chatId: "chat-1",
      chatMeta: selfieMeta,
      charInfo,
      targetCharId: "char-2",
      speakerAttribution: false,
      latestUserMessage,
    }).commands;
  for (const text of [
    "maybe if you ask nicely I'll send you a pic later. anyway, lunch was great",
    "I'll send you a selfie tomorrow, promise.",
    "If you're good I might send a pic.",
    "I can't send a pic right now, my phone is dead.",
    "Not sending you a photo, nice try.",
    "Gonna take a selfie for you tonight 😘",
    "I could send you a picture of the view, but you'd have to come see it.",
    "Here's a selfie I might send you tomorrow.",
  ]) {
    for (const asked of [undefined, "Can you send me a selfie?"]) {
      assert.deepEqual(
        commandsFor(text, asked),
        [],
        `no selfie for ${JSON.stringify(text)} (asked: ${Boolean(asked)})`,
      );
    }
  }
  for (const [text, context] of [
    ["sending you a pic from the cafe. anyway, lunch was great", "from the cafe."],
    ["Here's a selfie! Lunch was great, the soup was amazing.", undefined],
    ['"Here\'s a selfie." Anyway, lunch was great.', undefined],
    ["“Here’s a selfie.” Anyway, lunch was great.", undefined],
    ["Here's a pic of my lunch, if you want it.", "of my lunch, if you want it."],
    ["Ugh, fine. [sends a photo of her pouting at the camera] Happy now?", "of her pouting at the camera"],
    ["I'll send more later. [sends a selfie from the beach]", "from the beach"],
  ] as const) {
    assert.deepEqual(commandsFor(text), [{ type: "selfie", context }], `a selfie for ${JSON.stringify(text)}`);
  }
}

// Disabled commands are stripped from the text but leave no command content.
{
  const parsed = parseConversationReplyCommands("Hello there. [selfie]", {
    chatId: "chat-1",
    chatMeta: { ...selfieMeta, conversationCommandToggles: { selfie: false } },
    charInfo,
    targetCharId: "char-1",
    speakerAttribution: true,
  });
  assert.equal(parsed.rawCount, 1);
  assert.deepEqual(parsed.commands, []);
  assert.equal(parsed.commandContent, null);
  assert.equal(parsed.commandCharacterIds, null);
  assert.equal(parsed.changed, true);
  assert.equal(parsed.text, "Hello there.");
}

// Roleplay DM: a card target runs, a cardless target falls back to plain text.
{
  let listed = 0;
  const listCharacters = async () => {
    listed += 1;
    return [{ id: "char-3", data: JSON.stringify({ name: "Carol" }) }];
  };
  const parsed = await parseRoleplayDmReplyCommands(
    'She waves.\n[dm: character="Carol" message="Meet me later."]\n[dm: character="Stranger" message="Who are you?"]',
    { charInfo, listCharacters },
  );
  assert.equal(listed, 1);
  assert.equal(parsed.changed, true);
  assert.deepEqual(
    parsed.commands.map((command) => [command.resolvedCharacterId, command.resolvedCharacterName]),
    [["char-3", "Carol"]],
  );
  assert.deepEqual(
    parsed.activity.map((item) => item.command),
    [{ type: "dm", character: "Carol", message: "Meet me later." }],
  );
  assert.equal(parsed.text, 'She waves.\n\nStranger: "Who are you?"', "cardless target gets the fallback text");

  const none = await parseRoleplayDmReplyCommands("No messages here.\n\n\n", { charInfo, listCharacters });
  assert.equal(listed, 1, "listCharacters is not called without DM commands");
  const { text, changed, commands, activity, sent, prefixes } = none;
  assert.deepEqual(
    { text, changed, commands, activity, sent },
    {
      text: "No messages here.\n\n\n",
      changed: false,
      commands: [],
      activity: [],
      sent: [],
    },
  );
  assert.equal(prefixes.size, 0);
}

console.log("generate reply commands regression passed");
