// In-world links and reply threads to a Roleplay DM (#10825): a link that is part of the story (#11192) words what
// crosses it as texts; a Conversation answering a Roleplay DM is told meeting in person
// continues in the Roleplay, naming the sender so other characters' plans keep [scene].
import assert from "node:assert/strict";

const {
  roleplayLinkIsInWorld,
  readStoryLoop,
  findRoleplayDmThread,
  describeRoleplayDmThread,
  roleplayDmThreadPromptLine,
} = await import("../../../packages/server/src/services/conversation/roleplay-dm-thread.js");
const { injectConnectedConversationPromptBlocks } =
  await import("../../../packages/server/src/routes/generate/connected-conversation-injections.js");

// --- In-world: the link's own choice, and only for a Roleplay and a Conversation linked to each other (#11192).
{
  const roleplay = (metadata: unknown) => ({ id: "rp", mode: "roleplay", connectedChatId: "dm", metadata });
  const conversation = (metadata: unknown) => ({ id: "dm", mode: "conversation", connectedChatId: "rp", metadata });
  const dmOn = { roleplayDmCommandsEnabled: true };
  const followTime = { conversationFollowRoleplayTime: true };
  const inStory = { linkedRoleplayInStory: true };
  assert.equal(roleplayLinkIsInWorld(roleplay({}), conversation({})), false);
  assert.equal(roleplayLinkIsInWorld(roleplay({}), conversation(inStory)), true);
  assert.equal(roleplayLinkIsInWorld(roleplay({}), conversation(JSON.stringify(inStory))), true, "stored as JSON");
  assert.equal(
    roleplayLinkIsInWorld(roleplay(dmOn), conversation({ ...followTime, linkedRoleplayInStory: false })),
    false,
    "the two switches don't decide it anymore",
  );
  assert.equal(
    roleplayLinkIsInWorld({ ...roleplay({}), connectedChatId: "other" }, conversation(inStory)),
    false,
    "the link must go both ways",
  );
  assert.equal(roleplayLinkIsInWorld({ ...roleplay({}), mode: "game" }, conversation(inStory)), false);
  // A running scene has no choice and keeps the old rule; one that ended and was linked again is a Roleplay like any.
  const scene = (sceneStatus: string, metadata = {}) => roleplay({ ...metadata, sceneStatus });
  assert.equal(roleplayLinkIsInWorld(scene("active"), conversation(inStory)), false);
  assert.equal(roleplayLinkIsInWorld(scene("active", dmOn), conversation({})), true);
  assert.equal(roleplayLinkIsInWorld(scene("concluded"), conversation(inStory)), true);
}

// --- Story time: from a text of the story until it heard back and two more rounds, eight rounds at most.
{
  type Row = { role: string; characterId?: string; extra?: unknown };
  const dm: Row = { role: "assistant", characterId: "raven", extra: { roleplayDmOrigin: { sourceChatId: "rp" } } };
  const ownDm: Row = { role: "user", extra: { roleplayDmOrigin: { sourceChatId: "rp", fromPersona: true } } };
  const you: Row = { role: "user" };
  const says = (characterId: string): Row => ({ role: "assistant", characterId });
  const passesOn = (characterId: string): Row => ({
    ...says(characterId),
    extra: { sentInfluences: [{ influenceId: "i", targetChatId: "rp", content: "Ylli is on the way." }] },
  });
  const round = [you, says("raven"), says("mia"), says("kit")];
  const rounds = (n: number) => Array.from({ length: n }, () => round).flat();
  // Row n is written at second n; `turns`: the player wrote in the Roleplay after that many rows.
  const at = (seconds: number) => new Date(Date.UTC(2026, 0, 1) + seconds * 1000).toISOString();
  const read = (rows: Row[], ...turns: number[]) =>
    readStoryLoop({
      messages: rows.map((row, index) => ({ ...row, createdAt: at(index) })),
      roleplayChatId: "rp",
      roleplayMessages: turns.map((after) => ({ role: "user", createdAt: at(after - 0.5) })),
    });
  const open = (rows: Row[], ...turns: number[]) => read(rows, ...turns).open;

  assert.equal(open(rounds(1)), false, "no text from the story: real time and schedules");
  assert.equal(open([dm]), true);
  assert.equal(open([ownDm, says("raven")]), true, "the player's /dm too");
  assert.equal(open([{ ...dm, extra: { roleplayDmOrigin: { sourceChatId: "other" } } }, you]), false);

  assert.equal(open([dm, ...rounds(8)]), true, "a round is one message and all its replies");
  assert.equal(open([dm, ...rounds(8), you]), false, "eight rounds at most");
  assert.equal(open([dm, ...rounds(9), dm, you]), true, "a new text starts it again");
  assert.equal(open([dm, ...Array.from({ length: 8 }, () => says("raven"))]), true);
  assert.equal(open([dm, ...Array.from({ length: 9 }, () => says("raven"))]), false, "unanswered, it ends as well");

  const passed = [dm, you, passesOn("raven"), says("mia")];
  assert.equal(open([...passed, ...rounds(2)]), true, "two more rounds after an influence");
  assert.equal(open([...passed, ...rounds(2), you]), false);
  assert.equal(open([...passed, you, passesOn("raven"), ...rounds(2)]), true, "each influence gives two again");
  const always = Array.from({ length: 8 }, () => [you, passesOn("raven")]).flat();
  assert.equal(open([dm, ...always]), true);
  assert.equal(open([dm, ...always, you]), false, "but never more than eight");

  const answered = [dm, ...rounds(1)];
  assert.equal(open([...answered, ...rounds(2)], answered.length), true, "a Roleplay turn counts as passed on");
  assert.equal(open([...answered, ...rounds(2), you], answered.length), false);
  assert.equal(open([...rounds(1), dm, ...rounds(3)], round.length), true, "the turn that sent the text doesn't");
  const later = answered.length + round.length;
  assert.equal(open([...answered, ...rounds(2), you], answered.length, later), false, "only the first turn counts");
  assert.equal(open([...passed, ...rounds(3), you, passesOn("raven"), you]), false, "closed, it stays closed");

  // How long it lasts, as the presence window says it (#11182): counted ahead, it is how many more rounds are the
  // story's, with one that still waits for its reply.
  const lasts = (rows: Row[], ...turns: number[]) => {
    const chat = [...rows];
    const { roundsLeft, roundsOnceHeard } = read(chat, ...turns);
    let count = 0;
    if (chat.at(-1)?.role === "user" && open(chat, ...turns)) count += chat.push(...round.slice(1)) && 1;
    while (chat.push(...round) && open(chat, ...turns)) count++;
    assert.equal(roundsLeft, count, "the sign says what happens");
    return [roundsLeft, roundsOnceHeard];
  };
  assert.deepEqual(lasts(rounds(2)), [0, null], "no text from the story, no sign");
  assert.deepEqual(lasts([dm]), [8, 2]);
  assert.deepEqual(lasts([dm, ...rounds(7)]), [1, 2]);
  assert.deepEqual(lasts([dm, ...rounds(7), you]), [1, 2], "the eighth still waits for its reply");
  assert.equal(open([dm, ...rounds(8)]), true);
  assert.deepEqual(lasts([dm, ...rounds(8)]), [0, 2], "open, but the next message is on real time");
  assert.deepEqual(lasts(passed), [2, null]);
  assert.deepEqual(lasts([...passed, ...rounds(2)]), [0, null]);
  assert.deepEqual(lasts([...answered], answered.length), [2, null], "a Roleplay turn counts before the next text");
  assert.deepEqual(lasts([...answered, you], answered.length), [2, null]);

  // What belongs to the story: the loop, and the round of something passed on outside it.
  const told = (rows: Row[], ...turns: number[]) =>
    read(rows, ...turns)
      .inStory.map((yes) => (yes ? "x" : "."))
      .join("");
  assert.equal(told(rounds(2)), "........", "other talk stays in its chat");
  assert.equal(told([...rounds(1), dm, ...rounds(4)], round.length + 1), "....x" + "x".repeat(8) + "........");
  assert.equal(told([...rounds(1), you, says("mia"), passesOn("raven"), says("kit"), ...rounds(1)]), "....xxxx....");

  // A last round that isn't the story's can still be passed on by a reply to come.
  const pending = (rows: Row[]) => read(rows).pendingFrom;
  assert.equal(pending([]), null);
  assert.equal(pending([you]), 0);
  assert.equal(pending([...rounds(1), you, you, says("mia")]), round.length);
  assert.equal(pending([...rounds(1), you, passesOn("raven"), says("mia")]), null);
  assert.equal(pending([...rounds(1), dm]), null);
}

// --- The thread: a DM the Roleplay sent, or for older DMs the context row before it; only the last ten messages.
{
  const dm = { role: "assistant", characterId: "raven", extra: { roleplayDmOrigin: { sourceChatId: "rp" } } };
  const chatter = (n: number) => Array.from({ length: n }, () => ({ role: "user", characterId: null, extra: {} }));
  assert.deepEqual(findRoleplayDmThread([dm, ...chatter(3)], "rp"), { characterId: "raven" });
  assert.equal(findRoleplayDmThread([dm, ...chatter(10)], "rp"), null, "an old DM no longer makes it a thread");
  assert.equal(findRoleplayDmThread([dm], "another-rp"), null);
  const context = {
    role: "system",
    characterId: null,
    extra: JSON.stringify({ roleplayDmContext: { sourceChatId: "rp" } }),
  };
  assert.deepEqual(
    findRoleplayDmThread([context, { role: "assistant", characterId: "kit", extra: {} }, ...chatter(2)], "rp"),
    { characterId: "kit" },
  );
  assert.equal(findRoleplayDmThread([context], "rp"), null, "a context row whose DM never arrived is no thread");
  assert.equal(
    findRoleplayDmThread(
      [context, { role: "user", extra: {} }, { role: "assistant", characterId: "kit", extra: {} }],
      "rp",
    ),
    null,
    "a DM that failed after its context row: a later ordinary reply is not that DM",
  );

  const chatsById: Record<string, { id: string; mode: string; name: string; connectedChatId: string }> = {
    rp: { id: "rp", mode: "roleplay", name: "Night Market", connectedChatId: "dm" },
    group: { id: "group", mode: "conversation", name: "Group", connectedChatId: "" },
  };
  const linkedChat = (linkedRoleplayInStory: boolean) => ({
    id: "dm",
    mode: "conversation",
    connectedChatId: "rp",
    metadata: { linkedRoleplayInStory },
  });
  const getChat = async (id: string) => chatsById[id] ?? null;
  const characterName = async (id: string) => (id === "raven" ? "Raven" : null);
  assert.deepEqual(
    await describeRoleplayDmThread({ conversation: linkedChat(true), messages: [dm], getChat, characterName }),
    { characterName: "Raven", roleplayName: "Night Market" },
  );
  assert.equal(
    await describeRoleplayDmThread({ conversation: linkedChat(false), messages: [dm], getChat, characterName }),
    null,
    "an out-of-character chat answers no text from the story (#11192)",
  );
  // A running scene texts the Conversation it started from, whatever its link to the Roleplay says.
  assert.equal(
    (
      await describeRoleplayDmThread({
        conversation: linkedChat(false),
        messages: [dm],
        getChat: async () => ({ ...chatsById.rp!, metadata: { sceneStatus: "active" } }),
        characterName,
      })
    )?.characterName,
    "Raven",
  );
  assert.deepEqual(
    await describeRoleplayDmThread({
      conversation: { id: "dm", mode: "conversation", connectedChatId: null, metadata: { dmOriginChatId: "rp" } },
      messages: [dm],
      getChat,
      characterName,
    }),
    { characterName: "Raven", roleplayName: "Night Market" },
    "an unlinked DM thread still knows where it came from, and can pass things on to it (#10961)",
  );
  assert.equal(
    await describeRoleplayDmThread({
      conversation: linkedChat(true),
      messages: chatter(3),
      getChat,
      characterName,
    }),
    null,
  );

  // The line names the sender, and names [scene] only when it is on.
  const thread = { characterName: "Raven", roleplayName: "Night Market" };
  const both = roleplayDmThreadPromptLine(thread, { sceneEnabled: true });
  assert.match(both, /answers a text Raven sent in that roleplay/);
  assert.match(both, /Being together with Raven in person happens in the roleplay, not in a \[scene\] here\./);
  assert.match(both, /Other plans in this chat are not affected\./);
  const noScene = roleplayDmThreadPromptLine(thread, { sceneEnabled: false });
  assert.ok(!noScene.includes("[scene]"), noScene);
}

// --- [influence] and [note] in the commands list (#11157): worded for the link, and read back by the parser.
{
  const { storyCommandLines } =
    await import("../../../packages/server/src/services/generation/conversation-command-runtime.js");
  const { parseCharacterCommands } =
    await import("../../../packages/server/src/services/conversation/character-commands.js");
  const lines = (
    story: Partial<Parameters<typeof storyCommandLines>[0]["story"]>,
    options: Partial<Parameters<typeof storyCommandLines>[0]> = {},
  ) =>
    storyCommandLines({
      story: { mode: "roleplay", name: "Night Market", inWorld: true, exampleName: "Raven", ...story },
      influenceEnabled: true,
      noteEnabled: true,
      answersRoleplayText: false,
      personaName: "Ylli",
      ...options,
    });

  const texts = lines({}).influence.join("\n");
  assert.match(texts, /^- \[influence: summary="/);
  assert.match(texts, /Use this freely/);
  assert.doesNotMatch(texts, /the story is waiting/);
  assert.match(lines({}, { answersRoleplayText: true }).influence.join("\n"), /the story is waiting/);
  const ooc = lines({ inWorld: false }).influence.join("\n");
  assert.match(ooc, /tell Raven to meet us/);
  assert.doesNotMatch(
    ooc,
    /These texts happen in that story/,
    "an out-of-character link is not told it is in the story",
  );
  assert.match(lines({ mode: "game", inWorld: false }).note.join("\n"), /the game "Night Market"/);

  assert.deepEqual(lines({}, { influenceEnabled: false }).influence, []);
  assert.doesNotMatch(lines({}, { influenceEnabled: false }).note.join("\n"), /\[influence\]/);
  assert.deepEqual(lines({}, { noteEnabled: false }).note, []);

  // What the examples teach, with the quotes and brackets a model really writes inside them; the old tags still work.
  const parsed = (text: string) => {
    const { commands, cleanContent } = parseCharacterCommands(text);
    return { commands, cleanContent: cleanContent.trim() };
  };
  assert.deepEqual(parsed('see you [influence: summary="Raven said "come over" and Ylli is [finally] on the way."]'), {
    commands: [{ type: "influence", content: 'Raven said "come over" and Ylli is [finally] on the way.' }],
    cleanContent: "see you",
  });
  assert.deepEqual(parsed('ok [note: text="Raven owes Ylli a coffee."]').commands, [
    { type: "note", content: "Raven owes Ylli a coffee." },
  ]);
  assert.deepEqual(parsed("ok <influence>Ylli is on the way.</influence>").commands, [
    { type: "influence", content: "Ylli is on the way." },
  ]);
}

// --- The Roleplay side: in-world words influences and notes as texts and drops the <ooc> channel; otherwise as before.
{
  const makeStore = (conversationMeta: Record<string, unknown>) => ({
    used: [] as string[],
    async listPendingInfluences() {
      return [{ id: "i1", content: "Ylli is on his way.", sourceChatId: "dm", anchorMessageId: "c2" }];
    },
    async markInfluenceConsumed(id: string) {
      this.used.push(id);
    },
    async listNotes() {
      return [{ content: "Raven owes Ylli a coffee." }];
    },
    async getById(id: string) {
      return id === "rp"
        ? { mode: "roleplay", name: "Night Market", connectedChatId: "dm", metadata: {} }
        : id === "dm"
          ? { mode: "conversation", name: "Texts with Raven", connectedChatId: "rp", metadata: conversationMeta }
          : null;
    },
    async listMessages() {
      return [
        { id: "c1", role: "user", characterId: null, content: "omw", extra: {} },
        { id: "c2", role: "assistant", characterId: "raven", content: "finally", extra: {} },
      ];
    },
  });
  const run = async (conversationMeta: Record<string, unknown>) => {
    const finalMessages = [
      { role: "system" as const, content: "You narrate." },
      { role: "user" as const, content: "I walk in." },
    ];
    const use = await injectConnectedConversationPromptBlocks({
      chatMode: "roleplay",
      connectedChatId: "dm",
      isSceneChat: false,
      chatId: "rp",
      chats: makeStore(conversationMeta),
      finalMessages,
      influenceMode: "queue",
      personaName: "Ylli",
      characterName: async (id) => (id === "raven" ? "Raven" : null),
    });
    return { prompt: finalMessages.map((message) => message.content).join("\n\n"), use };
  };

  const inWorld = await run({ linkedRoleplayInStory: true });
  assert.match(
    inWorld.prompt,
    /<story_texts>\nThese came up in Ylli's text messages with the characters \("Texts with Raven"\)/,
  );
  assert.doesNotMatch(inWorld.prompt, /led to it/, "the story's texts are in its history (#11157)");
  assert.match(inWorld.prompt, /<story_notes>\nLasting facts from Ylli's text messages/);
  assert.ok(
    !inWorld.prompt.includes("<ooc_influences>") && !inWorld.prompt.includes("out-of-character"),
    inWorld.prompt,
  );
  assert.ok(!inWorld.prompt.includes("<ooc_instruction>"), "no fourth-wall channel in an in-world link");
  assert.equal(inWorld.use.influences[0]!.inWorld, true, "the reply remembers it as texts");

  const ooc = await run({});
  assert.match(ooc.prompt, /<ooc_influences>\nThe following out-of-character notes/);
  assert.match(ooc.prompt, /The messages that led to it, for context only/);
  assert.match(ooc.prompt, /<conversation_notes>/);
  assert.match(ooc.prompt, /<ooc_instruction>/);
  assert.equal(ooc.use.influences[0]!.inWorld, false);
}

console.log("roleplay dm thread regression passed");
