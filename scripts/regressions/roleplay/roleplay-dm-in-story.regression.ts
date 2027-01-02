// A Roleplay DM as part of the story (#10825): the DM keeps its place in the reply, other commands' places survive
// its removal, and the DM runtime writes where the message landed onto exactly its own saved record.
import assert from "node:assert/strict";
import type { RoleplayCommandActivity } from "@marinara-engine/shared";

const { parseRoleplayDmReplyCommands } = await import("../../../packages/server/src/routes/generate/reply-commands.js");
const { handleRoleplayDmCommand } =
  await import("../../../packages/server/src/services/generation/roleplay-dm-command-runtime.js");
const { getRoleplayDirectMessages } = await import("../../../packages/shared/src/types/roleplay-command.js");

// --- Places: the DM's card goes where it was written; an unknown target becomes prose, "$&" and all.
{
  const whisper = '[whisper: character="Fel" text="psst"]';
  const raw = '[dm: character="Raven" message="Look up."]';
  const unknown = '[dm: character="Nobody" message="It costs $& now."]';
  const reply = `The train slows.\n\n${raw}\n\nShe pockets the phone. ${whisper} Later. ${unknown} End.`;
  const parsed = await parseRoleplayDmReplyCommands(reply, {
    charInfo: [{ id: "raven", name: "Raven" }],
    listCharacters: async () => [],
  });
  assert.equal(parsed.sent.length, 1);
  const [{ activity, command }] = parsed.sent;
  assert.equal(command.resolvedCharacterId, "raven");
  assert.equal(parsed.prefixes.get(activity), "The train slows.");
  assert.equal(
    parsed.text,
    `The train slows.\n\nShe pockets the phone. ${whisper} Later. Nobody: "It costs $& now." End.`,
  );
  // A whisper parsed earlier saved the text before it with the DM still in it: rewriting gives the text the reply keeps.
  const whisperPrefix = reply.slice(0, reply.indexOf(whisper));
  assert.equal(parsed.rewrite(whisperPrefix), "The train slows.\n\n\n\nShe pockets the phone. ");
  assert.ok(parsed.text.startsWith(parsed.rewrite(whisperPrefix).replace(/\n{3,}/g, "\n\n")));
  // No DM: nothing to place or rewrite.
  const none = await parseRoleplayDmReplyCommands("Just prose.", { charInfo: [], listCharacters: async () => [] });
  assert.equal(none.changed, false);
  assert.equal(none.rewrite("Just prose."), "Just prose.");
}

// --- Delivery: written onto the record at the saved place, and only while it is still this DM.
type Swipe = { index: number; extra: Record<string, unknown> };
function store(
  activity: RoleplayCommandActivity[],
  options: { failPost?: boolean; linkedCast?: string[]; storyCast?: string[] } = {},
) {
  const swipes = new Map<string, Swipe[]>([["reply", [{ index: 0, extra: { roleplayCommandActivity: activity } }]]]);
  const rows: Array<Record<string, unknown>> = [];
  let nextId = 0;
  return {
    rows,
    activity: () => swipes.get("reply")![0]!.extra.roleplayCommandActivity as RoleplayCommandActivity[],
    chats: {
      getById: async (id: string) =>
        (id === "rp"
          ? {
              id: "rp",
              name: "Train RP",
              mode: "roleplay",
              connectedChatId: "convo",
              characterIds: options.storyCast ?? ["raven"],
            }
          : id === "convo"
            ? {
                id: "convo",
                name: "Texts",
                mode: "conversation",
                connectedChatId: "rp",
                metadata: { linkedRoleplayInStory: true },
                characterIds: options.linkedCast ?? ["raven"],
              }
            : null) as never,
      list: async () => [],
      listMessages: async () => [],
      create: async (input: Record<string, unknown>) => ({ id: "private", ...input }) as never,
      createMessage: async (input: Record<string, unknown>) => {
        if (options.failPost && input.role === "assistant") throw new Error("disk full");
        const row = { id: `m${++nextId}`, ...input, createdAt: new Date().toISOString() };
        rows.push(row);
        return row as never;
      },
      updateMessageExtra: async () => {},
      patchRoleplayCommandActivity: async (
        id: string,
        swipeIndex: number,
        update: (items: RoleplayCommandActivity[]) => RoleplayCommandActivity[] | null,
      ) => {
        const swipe = swipes.get(id)?.find((row) => row.index === swipeIndex);
        if (!swipe) return null;
        const next = update(swipe.extra.roleplayCommandActivity as RoleplayCommandActivity[]);
        if (next) swipe.extra.roleplayCommandActivity = next;
        return next;
      },
      patchMetadata: async () => {},
      markAutonomousUnread: async () => {},
      remove: async () => {},
      removeMessage: async (id: string) => {
        const at = rows.findIndex((row) => row.id === id);
        if (at >= 0) rows.splice(at, 1);
      },
    },
  };
}
const raw = '[dm: character="Raven" message="Look up."]';
const dmRecord = (): RoleplayCommandActivity => ({
  command: { type: "dm", character: "Raven", message: "Look up." },
  raw,
});
const whisperRecord: RoleplayCommandActivity = {
  command: { type: "whisper", character: "Fel", text: "psst" },
  raw: '[whisper: character="Fel" text="psst"]',
};
const send = (chats: ReturnType<typeof store>["chats"], rawText = raw, storyCast: string[] = ["raven"]) =>
  handleRoleplayDmCommand({
    command: {
      type: "dm",
      character: "Raven",
      message: "Look up.",
      raw: rawText,
      resolvedCharacterId: "raven",
      resolvedCharacterName: "Raven",
      roleplayActivityTarget: { messageId: "reply", swipeIndex: 0, activityIndex: 1 },
    },
    chatId: "rp",
    sourceChat: { id: "rp", name: "Train RP", connectedChatId: "convo", characterIds: storyCast },
    messageId: "reply",
    allChatMessages: [],
    chats,
    sendAssistantAction: () => {},
  });

{
  const delivered = store([whisperRecord, dmRecord()]);
  await send(delivered.chats);
  const dmRow = delivered.rows.find((row) => row.role === "assistant")!;
  assert.deepEqual(dmRow.extra, { roleplayDmOrigin: { sourceChatId: "rp", sourceMessageId: "reply" } });
  assert.deepEqual(delivered.activity()[1]!.dm, {
    chatId: "convo",
    messageId: dmRow.id,
    characterName: "Raven",
    characterId: "raven",
  });
  assert.equal(delivered.activity()[0], whisperRecord, "the whisper beside it is untouched");
  const [card] = getRoleplayDirectMessages({ roleplayCommandActivity: delivered.activity() });
  assert.equal(card?.index, 1);
  assert.equal(card?.dm.characterName, "Raven");

  // The record at that place is another DM now (edited since): it keeps what it had.
  const moved = store([whisperRecord, dmRecord()]);
  await send(moved.chats, '[dm: character="Raven" message="Something else."]');
  assert.equal(moved.activity()[1]!.dm, undefined);

  // Posting failed: the notice says so, and no card shows.
  const broken = store([whisperRecord, dmRecord()], { failPost: true });
  await send(broken.chats);
  assert.equal(broken.activity()[1]!.error, "roleplay.commands.errors.dmFailed");
  assert.deepEqual(getRoleplayDirectMessages({ roleplayCommandActivity: broken.activity() }), []);
}

// --- Only the linked chat's own characters text there. Raven is in the story but not the group chat: her text opens a
// private chat, instead of showing up in the group under another member's name. A stranger to both is refused.
{
  const outsider = store([whisperRecord, dmRecord()], { linkedCast: ["jubilee"], storyCast: ["raven", "jubilee"] });
  await send(outsider.chats, raw, ["raven", "jubilee"]);
  const dmRow = outsider.rows.find((row) => row.role === "assistant")!;
  assert.equal(dmRow.chatId, "private");
  assert.equal(outsider.activity()[1]!.dm?.chatId, "private");
  assert.equal(outsider.activity()[1]!.dm?.private, true);

  // A long text and the player's long line before it are saved whole in the new chat.
  const wordy = store([whisperRecord, dmRecord()], { linkedCast: ["jubilee"], storyCast: ["raven", "jubilee"] });
  const longText = `${"Look up at the lights. ".repeat(300)}TEXT-END`;
  const longLine = `${"I wave at Raven again. ".repeat(300)}LINE-END`;
  await handleRoleplayDmCommand({
    command: {
      type: "dm",
      character: "Raven",
      message: longText,
      raw,
      resolvedCharacterId: "raven",
      resolvedCharacterName: "Raven",
      roleplayActivityTarget: { messageId: "reply", swipeIndex: 0, activityIndex: 1 },
    },
    chatId: "rp",
    sourceChat: { id: "rp", name: "Train RP", connectedChatId: "convo", characterIds: ["raven", "jubilee"] },
    messageId: "reply",
    allChatMessages: [{ id: "u1", role: "user", content: longLine }],
    chats: wordy.chats,
    sendAssistantAction: () => {},
  });
  assert.deepEqual(
    [longLine, longText].map((text) => wordy.rows.some((row) => String(row.content).includes(text))),
    [true, true],
  );
  const group = store([whisperRecord, dmRecord()], { linkedCast: ["raven", "jubilee"] });
  await send(group.chats);
  assert.equal(group.activity()[1]!.dm?.groupName, "Texts");

  const stranger = store([whisperRecord, dmRecord()], { linkedCast: ["jubilee"], storyCast: ["jubilee"] });
  await send(stranger.chats, raw, ["jubilee"]);
  assert.equal(stranger.rows.length, 0);
  assert.equal(stranger.activity()[1]!.error, "roleplay.commands.errors.dmFailed");

  // The DM save fails in a private thread: the story line copied in for it is removed again.
  const failed = store([whisperRecord, dmRecord()], { linkedCast: ["jubilee"], failPost: true });
  failed.chats.list = async () =>
    [{ id: "dm-raven", mode: "conversation", characterIds: ["raven"], metadata: { dmOriginChatId: "rp" } }] as never;
  await handleRoleplayDmCommand({
    command: {
      type: "dm",
      character: "Raven",
      message: "Look up.",
      raw,
      resolvedCharacterId: "raven",
      resolvedCharacterName: "Raven",
      roleplayActivityTarget: { messageId: "reply", swipeIndex: 0, activityIndex: 1 },
    },
    chatId: "rp",
    sourceChat: { id: "rp", name: "Train RP", connectedChatId: "convo", characterIds: ["raven"] },
    messageId: "reply",
    allChatMessages: [{ id: "u1", role: "user", content: "I wave at Raven." }],
    chats: failed.chats,
    sendAssistantAction: () => {},
  });
  assert.equal(failed.activity()[1]!.error, "roleplay.commands.errors.dmFailed");
  assert.deepEqual(failed.rows, [], "no story line is left in the reused thread");

  // The same in the linked chat, for one of its members.
  const failedLinked = store([whisperRecord, dmRecord()], { failPost: true });
  await handleRoleplayDmCommand({
    command: {
      type: "dm",
      character: "Raven",
      message: "Look up.",
      raw,
      resolvedCharacterId: "raven",
      resolvedCharacterName: "Raven",
      roleplayActivityTarget: { messageId: "reply", swipeIndex: 0, activityIndex: 1 },
    },
    chatId: "rp",
    sourceChat: { id: "rp", name: "Train RP", connectedChatId: "convo", characterIds: ["raven"] },
    messageId: "reply",
    allChatMessages: [{ id: "u1", role: "user", content: "I wave at Raven." }],
    chats: failedLinked.chats,
    sendAssistantAction: () => {},
  });
  assert.equal(failedLinked.activity()[1]!.error, "roleplay.commands.errors.dmFailed");
  assert.deepEqual(failedLinked.rows, [], "no story line is left in the linked chat");

  // The Roleplay can't be read again: the DM fails rather than trusting the copy from the start of the turn.
  const unreadable = store([whisperRecord, dmRecord()], { linkedCast: ["jubilee"], storyCast: ["raven", "jubilee"] });
  const readRoleplay = unreadable.chats.getById;
  let roleplayReads = 0;
  unreadable.chats.getById = async (id: string) => {
    // The link lookup reads the Roleplay first; the read before the cast check is the one that fails.
    if (id === "rp" && ++roleplayReads > 1) throw new Error("storage busy");
    return readRoleplay(id);
  };
  await send(unreadable.chats, raw, ["raven", "jubilee"]);
  assert.equal(unreadable.rows.length, 0);
  assert.equal(unreadable.activity()[1]!.error, "roleplay.commands.errors.dmFailed");

  // The Roleplay was deleted during the turn: the DM fails rather than using the copy from its start.
  const deleted = store([whisperRecord, dmRecord()], { linkedCast: ["jubilee"], storyCast: ["raven", "jubilee"] });
  const readDeleted = deleted.chats.getById;
  let deletedReads = 0;
  deleted.chats.getById = async (id: string) => (id === "rp" && ++deletedReads > 1 ? (null as never) : readDeleted(id));
  await send(deleted.chats, raw, ["raven", "jubilee"]);
  assert.equal(deleted.rows.length, 0);
  assert.equal(deleted.activity()[1]!.error, "roleplay.commands.errors.dmFailed");

  // Removed from the story during the turn: the Roleplay read when it began still lists Raven, the one now does not.
  const removed = store([whisperRecord, dmRecord()], { linkedCast: ["jubilee"], storyCast: ["jubilee"] });
  await send(removed.chats, raw, ["raven", "jubilee"]);
  assert.equal(removed.rows.length, 0);
  assert.equal(removed.activity()[1]!.error, "roleplay.commands.errors.dmFailed");
}

// --- The story line copied in with a DM counts as the player's turn at its own time, before the DM: the character
// stays the last speaker, however long the save took.
{
  const { getActivityState, clearChatActivity, recordUserActivity } =
    await import("../../../packages/server/src/services/conversation/autonomous.service.js");
  const timed = store([whisperRecord, dmRecord()]);
  let clock = Date.now() - 10_000;
  const create = timed.chats.createMessage;
  timed.chats.createMessage = async (input: Record<string, unknown>) => {
    const row = (await create(input)) as Record<string, unknown>;
    row.createdAt = new Date(++clock).toISOString();
    return row as never;
  };
  clearChatActivity("convo");
  await handleRoleplayDmCommand({
    command: {
      type: "dm",
      character: "Raven",
      message: "Look up.",
      raw,
      resolvedCharacterId: "raven",
      resolvedCharacterName: "Raven",
      roleplayActivityTarget: { messageId: "reply", swipeIndex: 0, activityIndex: 1 },
    },
    chatId: "rp",
    sourceChat: { id: "rp", name: "Train RP", connectedChatId: "convo", characterIds: ["raven"] },
    messageId: "reply",
    allChatMessages: [{ id: "u1", role: "user", content: "I wave at Raven." }],
    chats: timed.chats,
    sendAssistantAction: () => {},
  });
  assert.equal(timed.rows.filter((row) => row.role === "system").length, 1, "the story line was copied in");
  assert.equal(getActivityState("convo")?.lastMessageRole, "assistant");
  clearChatActivity("convo");

  // A player message lands while the DM saves: it is newer than both rows, so the player stays the last speaker.
  const overtaken = store([whisperRecord, dmRecord()]);
  const createOvertaken = overtaken.chats.createMessage;
  overtaken.chats.createMessage = async (input: Record<string, unknown>) => {
    const row = (await createOvertaken(input)) as Record<string, unknown>;
    row.createdAt = new Date(++clock).toISOString();
    if (input.role === "assistant") recordUserActivity("convo");
    return row as never;
  };
  await handleRoleplayDmCommand({
    command: {
      type: "dm",
      character: "Raven",
      message: "Look up.",
      raw,
      resolvedCharacterId: "raven",
      resolvedCharacterName: "Raven",
      roleplayActivityTarget: { messageId: "reply", swipeIndex: 0, activityIndex: 1 },
    },
    chatId: "rp",
    sourceChat: { id: "rp", name: "Train RP", connectedChatId: "convo", characterIds: ["raven"] },
    messageId: "reply",
    allChatMessages: [{ id: "u1", role: "user", content: "I wave at Raven." }],
    chats: overtaken.chats,
    sendAssistantAction: () => {},
  });
  assert.equal(getActivityState("convo")?.lastMessageRole, "user");
  clearChatActivity("convo");
}

// --- The dm command tells the narrator who is in the linked chat, and where everyone else's text goes.
{
  const { buildRoleplayCommandsReminder } =
    await import("../../../packages/server/src/services/generation/roleplay-commands.js");
  const reminder = (linkedChat?: { name: string; characterNames: string[] } | null) =>
    buildRoleplayCommandsReminder({
      metadata: { roleplayCommandsEnabled: true, roleplayCommandToggles: { dm: true } },
      privateAvailable: false,
      availableAgentIds: new Set(),
      format: "none",
      characterNames: ["Jubilee", "Bobby Drake"],
      linkedChat,
    });
  const linked = reminder({ name: 'The "Group" Chat', characterNames: ["Jubilee", "Kitty"] });
  assert.match(linked, /\[dm: character="Jubilee \| Bobby Drake"/u);
  assert.match(linked, /shared chat "The 'Group' Chat" if the character is in it \(Jubilee, Kitty\)/u);
  assert.match(linked, /a text from anyone else arrives in a private 1:1 chat/u);
  assert.match(reminder(null), /It arrives in a private 1:1 chat with that character\./u);
  assert.doesNotMatch(reminder(null), /shared chat/u);
  // Unknown (the read failed): nothing about where texts go, rather than a wrong "private".
  assert.doesNotMatch(reminder(undefined), /It arrives/u);
  assert.match(
    reminder(undefined),
    /do not repeat the message in narration\.\n|do not repeat the message in narration\.$/u,
  );
}

// --- The narrator's history keeps a sent DM where its card is, marked so the seeded Clean HTML regex (which strips every
// tag from history) leaves it readable as a text, not as narration.
{
  const { conversationPromptHistoryContent } =
    await import("../../../packages/server/src/routes/generate/conversation-prompt-formatting.js");
  const { CLEAN_HTML_FIND_REGEX } = await import("../../../packages/server/src/db/seed-regex.js");
  const before = "*Her phone buzzes.*";
  const history = conversationPromptHistoryContent(
    {
      role: "assistant",
      content: `${before}\n\n*She puts it away.*`,
      extra: {
        roleplayCommandActivity: [
          {
            command: { type: "dm", character: "Raven", message: "Cafe on 5th." },
            raw: '[dm: character="Raven" message="Cafe on 5th."]',
            contentOffset: before.length,
            contentAnchor: before,
            dm: { chatId: "convo", messageId: "m1", characterName: "Raven" },
          },
        ],
      },
    },
    "roleplay",
  );
  const twoAtOnce = conversationPromptHistoryContent(
    {
      role: "assistant",
      content: `${before}\n\n*She puts it away.*`,
      extra: {
        roleplayCommandActivity: ["First.", "Second."].map((message, index) => ({
          command: { type: "dm", character: "Raven", message },
          raw: `[dm: character="Raven" message="${message}"]`,
          contentOffset: before.length,
          contentAnchor: before,
          dm: { chatId: "convo", messageId: `m${index}`, characterName: "Raven" },
        })),
      },
    },
    "roleplay",
  );
  assert.ok(twoAtOnce.indexOf("First.") < twoAtOnce.indexOf("Second."), twoAtOnce);
  assert.ok(twoAtOnce.indexOf("Second.") < twoAtOnce.indexOf("She puts it away"), twoAtOnce);
  // Spaces before two DMs at one place: both markers stay whole and in order.
  const spaced = conversationPromptHistoryContent(
    {
      role: "assistant",
      content: "Alpha.   Beta.",
      extra: {
        roleplayCommandActivity: ["First.", "Second."].map((message, index) => ({
          command: { type: "dm", character: "Raven", message },
          raw: `[dm: character="Raven" message="${message}"]`,
          contentOffset: 9,
          contentAnchor: "Alpha.   ",
          dm: { chatId: "convo", messageId: `s${index}`, characterName: "Raven" },
        })),
      },
    },
    "roleplay",
  );
  assert.equal(
    spaced,
    "Alpha.\n\n[Text message from Raven]\nFirst.\n[End of text message]\n\n[Text message from Raven]\nSecond.\n[End of text message]\n\nBeta.",
  );
  // The narrator can tell a private text from one in a group chat (#11157).
  const [privately, inGroup] = [{ private: true }, { groupName: "Night Owls" }].map((where) =>
    conversationPromptHistoryContent(
      {
        role: "assistant",
        content: "",
        extra: {
          roleplayCommandActivity: [
            { ...dmRecord(), dm: { chatId: "convo", messageId: "w", characterName: "Raven", ...where } },
          ],
        },
      },
      "roleplay",
    ),
  );
  assert.equal(privately, "[Private text message from Raven]\nLook up.\n[End of text message]");
  assert.equal(inGroup, '[Text message from Raven in the group chat "Night Owls"]\nLook up.\n[End of text message]');
  const cleaned = history.replace(new RegExp(CLEAN_HTML_FIND_REGEX, "g"), "");
  assert.equal(
    cleaned,
    "*Her phone buzzes.*\n\n[Text message from Raven]\nCafe on 5th.\n[End of text message]\n\n*She puts it away.*",
  );
}

console.log("roleplay-dm-in-story: ok");
