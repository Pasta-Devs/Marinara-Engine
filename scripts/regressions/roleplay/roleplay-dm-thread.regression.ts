// In-world links and reply threads to a Roleplay DM (#10825): either switch makes a Roleplay ↔ Conversation link
// in-world, which words what crosses it as texts; a Conversation answering a Roleplay DM is told meeting in person
// continues in the Roleplay, naming the sender so other characters' plans keep [scene].
import assert from "node:assert/strict";

const { roleplayLinkIsInWorld, findRoleplayDmThread, describeRoleplayDmThread, roleplayDmThreadPromptLine } =
  await import("../../../packages/server/src/services/conversation/roleplay-dm-thread.js");
const { injectConnectedConversationPromptBlocks } =
  await import("../../../packages/server/src/routes/generate/connected-conversation-injections.js");

// --- In-world: either switch, and only for a Roleplay and a Conversation linked to each other.
{
  const roleplay = (metadata: unknown) => ({ id: "rp", mode: "roleplay", connectedChatId: "dm", metadata });
  const conversation = (metadata: unknown) => ({ id: "dm", mode: "conversation", connectedChatId: "rp", metadata });
  const dmOn = { roleplayDmCommandsEnabled: true };
  const followTime = { conversationFollowRoleplayTime: true };
  assert.equal(roleplayLinkIsInWorld(roleplay({}), conversation({})), false);
  assert.equal(roleplayLinkIsInWorld(roleplay(dmOn), conversation({})), true, "Allow character DMs");
  assert.equal(roleplayLinkIsInWorld(roleplay(JSON.stringify(dmOn)), conversation({})), true, "stored as JSON");
  assert.equal(roleplayLinkIsInWorld(roleplay({}), conversation(followTime)), true, "Follow roleplay time");
  assert.equal(
    roleplayLinkIsInWorld({ ...roleplay(dmOn), connectedChatId: "other" }, conversation({})),
    false,
    "the link must go both ways",
  );
  assert.equal(roleplayLinkIsInWorld({ ...roleplay(dmOn), mode: "game" }, conversation({})), false);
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

  const chatsById: Record<string, { id: string; mode: string; name: string }> = {
    rp: { id: "rp", mode: "roleplay", name: "Night Market" },
    group: { id: "group", mode: "conversation", name: "Group" },
  };
  const getChat = async (id: string) => chatsById[id] ?? null;
  const characterName = async (id: string) => (id === "raven" ? "Raven" : null);
  assert.deepEqual(
    await describeRoleplayDmThread({ conversation: { connectedChatId: "rp" }, messages: [dm], getChat, characterName }),
    { characterName: "Raven", roleplayName: "Night Market", linked: true },
  );
  assert.deepEqual(
    await describeRoleplayDmThread({
      conversation: { connectedChatId: null, metadata: { dmOriginChatId: "rp" } },
      messages: [dm],
      getChat,
      characterName,
    }),
    { characterName: "Raven", roleplayName: "Night Market", linked: true },
    "an unlinked DM thread still knows where it came from, and can pass things on to it (#10961)",
  );
  assert.equal(
    await describeRoleplayDmThread({
      conversation: { connectedChatId: "rp" },
      messages: chatter(3),
      getChat,
      characterName,
    }),
    null,
  );

  // The line names the sender, and suggests only commands that are on.
  const thread = { characterName: "Raven", roleplayName: "Night Market", linked: true };
  const both = roleplayDmThreadPromptLine(thread, { influenceEnabled: true, sceneEnabled: true });
  assert.match(both, /answers a text Raven sent in the roleplay "Night Market"/);
  assert.match(
    both,
    /If it leads to meeting Raven, pass that on with <influence> so it continues there instead of starting a \[scene\]\./,
  );
  assert.match(both, /Other plans in this chat are not affected\./);
  const noInfluence = roleplayDmThreadPromptLine(thread, { influenceEnabled: false, sceneEnabled: true });
  assert.ok(!noInfluence.includes("<influence>"), noInfluence);
  assert.match(noInfluence, /leave meeting in person to that roleplay instead of starting a \[scene\]/);
  const noScene = roleplayDmThreadPromptLine(thread, { influenceEnabled: true, sceneEnabled: false });
  assert.ok(!noScene.includes("[scene]"), noScene);
  const unlinked = roleplayDmThreadPromptLine(
    { ...thread, linked: false },
    { influenceEnabled: true, sceneEnabled: true },
  );
  assert.ok(!unlinked.includes("<influence>"), "an unlinked thread has no way to pass anything on");
}

// --- The Roleplay side: in-world words influences and notes as texts and drops the <ooc> channel; otherwise as before.
{
  const makeStore = (roleplayMeta: Record<string, unknown>) => ({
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
        ? { mode: "roleplay", name: "Night Market", connectedChatId: "dm", metadata: roleplayMeta }
        : id === "dm"
          ? { mode: "conversation", name: "Texts with Raven", connectedChatId: "rp", metadata: {} }
          : null;
    },
    async listMessages() {
      return [
        { id: "c1", role: "user", characterId: null, content: "omw", extra: {} },
        { id: "c2", role: "assistant", characterId: "raven", content: "finally", extra: {} },
      ];
    },
  });
  const run = async (roleplayMeta: Record<string, unknown>) => {
    const finalMessages = [
      { role: "system" as const, content: "You narrate." },
      { role: "user" as const, content: "I walk in." },
    ];
    const use = await injectConnectedConversationPromptBlocks({
      chatMode: "roleplay",
      connectedChatId: "dm",
      isSceneChat: false,
      chatId: "rp",
      chats: makeStore(roleplayMeta),
      finalMessages,
      influenceMode: "queue",
      personaName: "Ylli",
      characterName: async (id) => (id === "raven" ? "Raven" : null),
    });
    return { prompt: finalMessages.map((message) => message.content).join("\n\n"), use };
  };

  const inWorld = await run({ roleplayDmCommandsEnabled: true });
  assert.match(
    inWorld.prompt,
    /<story_texts>\nThese came up in Ylli's text messages with the characters \("Texts with Raven"\)/,
  );
  assert.match(inWorld.prompt, /The texts that led to it, for context only/);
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
