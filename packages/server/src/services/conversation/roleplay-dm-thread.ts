// Roleplay ↔ Conversation links that are part of the story (#10825). The link has one choice, shown in both chats
// (#11192): out of character, a chat about the story, or part of the story, text messages between the same characters.
import { getConversationSentInfluences, isRoleplayCommandEnabled } from "@marinara-engine/shared";

import { parseJsonRecord } from "../../utils/large-json.js";
import { linkedConversationFollowsRoleplayTime } from "./story-clock.js";

type ChatRow = { id: string; mode?: string | null; connectedChatId?: string | null; metadata?: unknown };

/**
 * Conversation metadata: its link to a Roleplay is part of the story. Saved on the Conversation only, so the two chats
 * can't disagree; the Roleplay's settings read and write it there. Every link has it: connecting sets it, and links from
 * before it existed got it at startup (`linked-roleplay-in-story-migration.ts`).
 */
export const LINKED_ROLEPLAY_IN_STORY_KEY = "linkedRoleplayInStory";
/** On the same Conversation: false keeps the Roleplay's scene and characters out of its prompt (#11206). */
export const LINKED_ROLEPLAY_STATE_SHARED_KEY = "linkedRoleplayStateShared";

/** True for a Roleplay and a Conversation linked to each other. */
export function isRoleplayConversationLink(roleplay: ChatRow, conversation: ChatRow): boolean {
  return (
    roleplay.mode === "roleplay" &&
    conversation.mode === "conversation" &&
    roleplay.connectedChatId === conversation.id &&
    conversation.connectedChatId === roleplay.id
  );
}

/** A running scene is linked to the Conversation it started from, but has no choice: the link ends with the scene. */
export function isActiveSceneChat(chat: { metadata?: unknown }): boolean {
  return parseJsonRecord(chat.metadata).sceneStatus === "active";
}

/** The rule before the link had its own choice: either switch made it part of the story. Scenes still go by it. */
export function oldSwitchesMakeLinkInWorld(roleplay: ChatRow, conversation: ChatRow): boolean {
  return (
    linkedConversationFollowsRoleplayTime(conversation, roleplay.id) ||
    isRoleplayCommandEnabled(parseJsonRecord(roleplay.metadata), "dm")
  );
}

/** True when the Roleplay and the Conversation are linked to each other and the link is part of the story. */
export function roleplayLinkIsInWorld(roleplay: ChatRow, conversation: ChatRow): boolean {
  if (!isRoleplayConversationLink(roleplay, conversation)) return false;
  if (isActiveSceneChat(roleplay)) return oldSwitchesMakeLinkInWorld(roleplay, conversation);
  return parseJsonRecord(conversation.metadata)[LINKED_ROLEPLAY_IN_STORY_KEY] === true;
}

/**
 * Whether texts from the Roleplay go to its linked Conversation: only when the link is part of the story. Otherwise they
 * go to private chats (#11192). A running scene always texts the Conversation it started from, as it ends with it.
 */
export function linkTakesStoryTexts(roleplay: ChatRow, conversation: ChatRow): boolean {
  return (
    isRoleplayConversationLink(roleplay, conversation) &&
    (isActiveSceneChat(roleplay) || roleplayLinkIsInWorld(roleplay, conversation))
  );
}

/** How far back a reply thread to a Roleplay DM still counts as the current exchange. */
const DM_THREAD_WINDOW = 10;

/**
 * The Roleplay DM the Conversation is answering, if its last few messages are a reply thread to one: a DM the Roleplay
 * sent (`roleplayDmOrigin`), or for DMs sent before that marker existed, the "From <roleplay>" context row before it.
 * Returns the sender, so a prompt can name who the thread is with and leave other characters' plans alone.
 */
export function findRoleplayDmThread(
  messages: Array<{ role?: unknown; characterId?: unknown; extra?: unknown }>,
  roleplayChatId: string,
): { characterId: string | null; fromUser?: true } | null {
  const recent = messages.slice(-DM_THREAD_WINDOW);
  for (let index = recent.length - 1; index >= 0; index--) {
    const message = recent[index]!;
    const extra = parseJsonRecord(message.extra);
    const origin = parseJsonRecord(extra.roleplayDmOrigin);
    if (message.role === "assistant" && origin.sourceChatId === roleplayChatId)
      return { characterId: typeof message.characterId === "string" ? message.characterId : null };
    // The player's own text from the Roleplay (/dm, #10937).
    if (message.role === "user" && origin.sourceChatId === roleplayChatId && origin.fromPersona === true)
      return { characterId: typeof origin.characterId === "string" ? origin.characterId : null, fromUser: true };
    const context = parseJsonRecord(extra.roleplayDmContext);
    if (message.role === "system" && context.sourceChatId === roleplayChatId) {
      // Only when the DM it introduced follows it directly; a row whose DM never arrived is no thread, even when
      // an ordinary reply comes later.
      const next = recent.slice(index + 1).find((row) => row.role !== "system");
      if (next?.role === "assistant")
        return { characterId: typeof next.characterId === "string" ? next.characterId : null };
    }
  }
  return null;
}

/** The loop lasts this many rounds after the last text from the story, and this many once the story has heard back. */
const STORY_LOOP_ROUNDS = 8;
const STORY_LOOP_ROUNDS_AFTER_HEARING_BACK = 2;

type StoryLoopRow = { role?: unknown; characterId?: unknown; extra?: unknown; createdAt?: unknown };

type StoryLoop = { rounds: number; turnAt: string | null; roundsSinceHeard: number | null };

/**
 * Which messages of a DM chat belong to its Roleplay (#11157). A text from the story (the narrator's or the player's
 * /dm) opens a loop: until it closes, the chat is on the story's time and its texts join the story. The rest of the
 * time the chat has the real clock and the characters' schedules, and what is said there stays there.
 *
 * The story has heard back once the chat sent it an influence, or once the player wrote in the Roleplay again. Each
 * influence gives the loop its last rounds anew. An influence outside a loop takes only its own round along.
 *
 * A round is the player's message with every reply to it. Someone who already spoke in it starts the next one, which
 * also counts messages the characters send on their own.
 */
export function readStoryLoop(args: {
  messages: readonly StoryLoopRow[];
  roleplayChatId: string;
  roleplayMessages: ReadonlyArray<{ role?: unknown; createdAt?: unknown }>;
}): {
  /** The loop is open after the last message. */
  open: boolean;
  /** Per message, whether it belongs to the story. */
  inStory: boolean[];
  /** Where the last round starts while it isn't the story's: a later reply in it can still pass it on. */
  pendingFrom: number | null;
  /** How many rounds from now on are the story's, with a last one that still waits for its reply. */
  roundsLeft: number;
  /** How many are left from when the story hears back; null once it has. */
  roundsOnceHeard: number | null;
} {
  const inStory = args.messages.map(() => false);
  let loop: StoryLoop | null = null;
  let roundStart = 0;
  let roundInStory = true;
  let roundPassedOn = false;
  let spoke = new Set<unknown>();
  let previousRole: unknown = null;

  args.messages.forEach((message, index) => {
    if (message.role !== "user" && message.role !== "assistant") return;
    const extra = parseJsonRecord(message.extra);
    const at = String(message.createdAt ?? "");
    const speaker = message.characterId ?? null;
    if (parseJsonRecord(extra.roleplayDmOrigin).sourceChatId === args.roleplayChatId) {
      const turn = args.roleplayMessages.find((row) => row.role === "user" && String(row.createdAt ?? "") > at);
      loop = { rounds: 0, turnAt: turn ? String(turn.createdAt) : null, roundsSinceHeard: null };
      roundStart = index;
      roundPassedOn = false;
      spoke = new Set(message.role === "assistant" ? [speaker] : []);
      // What the player writes next is a round of its own, also right after their own /dm.
      previousRole = null;
      inStory[index] = true;
      roundInStory = true;
      return;
    }
    if (loop?.turnAt && loop.turnAt < at) {
      loop.turnAt = null;
      loop.roundsSinceHeard ??= 0;
    }
    if (message.role === "user" ? previousRole !== "user" : spoke.has(speaker)) {
      roundStart = index;
      roundPassedOn = false;
      spoke = new Set();
      if (loop) {
        loop.rounds += 1;
        if (loop.roundsSinceHeard !== null) loop.roundsSinceHeard += 1;
        if (loop.rounds > STORY_LOOP_ROUNDS || (loop.roundsSinceHeard ?? 0) > STORY_LOOP_ROUNDS_AFTER_HEARING_BACK)
          loop = null;
      }
    }
    if (message.role === "assistant") spoke.add(speaker);
    previousRole = message.role;
    if (getConversationSentInfluences(extra).some((influence) => influence.targetChatId === args.roleplayChatId)) {
      if (loop) loop.roundsSinceHeard = 0;
      else {
        roundPassedOn = true;
        inStory.fill(true, roundStart, index);
      }
    }
    roundInStory = loop !== null || roundPassedOn;
    inStory[index] = roundInStory;
  });
  const last = loop as StoryLoop | null;
  // A turn the player took in the Roleplay since the last text counts as soon as the next one is written.
  const sinceHeard = last ? (last.roundsSinceHeard ?? (last.turnAt ? 0 : null)) : null;
  const left = last
    ? Math.min(
        STORY_LOOP_ROUNDS - last.rounds,
        sinceHeard === null ? STORY_LOOP_ROUNDS : STORY_LOOP_ROUNDS_AFTER_HEARING_BACK - sinceHeard,
      )
    : 0;
  return {
    open: last !== null,
    inStory,
    pendingFrom: roundInStory ? null : roundStart,
    roundsLeft: last && previousRole === "user" ? left + 1 : left,
    roundsOnceHeard: last && sinceHeard === null ? STORY_LOOP_ROUNDS_AFTER_HEARING_BACK : null,
  };
}

export type RoleplayDmThreadPrompt = {
  /** Who sent the DM the thread answers, or who the player texted; null when the thread doesn't say. */
  characterName: string | null;
  /** The player sent the first text, from the Roleplay (/dm). */
  fromUser?: boolean;
  roleplayName: string;
};

/**
 * The Roleplay DM this Conversation is answering, for its prompt (#10825): its linked Roleplay, or for an unlinked
 * "DM with X" thread the Roleplay it came from. Null when the last few messages aren't a reply thread to one, or the
 * link is out of character: older texts in such a chat are no longer an exchange in the story.
 */
export async function describeRoleplayDmThread(args: {
  conversation: ChatRow;
  messages: Array<{ role?: unknown; characterId?: unknown; extra?: unknown }>;
  getChat: (id: string) => Promise<(ChatRow & { name?: string | null }) | null>;
  characterName: (id: string) => Promise<string | null>;
}): Promise<RoleplayDmThreadPrompt | null> {
  const meta = parseJsonRecord(args.conversation.metadata);
  const linkedId = args.conversation.connectedChatId;
  const linked = linkedId ? await args.getChat(linkedId) : null;
  if (linked?.mode === "roleplay" && !linkTakesStoryTexts(linked, args.conversation)) return null;
  const roleplay =
    linked?.mode === "roleplay"
      ? linked
      : typeof meta.dmOriginChatId === "string"
        ? await args.getChat(meta.dmOriginChatId)
        : null;
  if (!roleplay || roleplay.mode !== "roleplay") return null;
  const thread = findRoleplayDmThread(args.messages, roleplay.id);
  if (!thread) return null;
  return {
    characterName: thread.characterId ? await args.characterName(thread.characterId) : null,
    roleplayName: roleplay.name?.trim() || "the roleplay",
    ...(thread.fromUser ? { fromUser: true } : {}),
  };
}

/**
 * Tells the Conversation that a reply thread to a Roleplay DM is texting, and that meeting in person continues in the
 * Roleplay. It names the sender so other characters' plans in the chat (a shopping trip, an invitation) keep [scene].
 * What to pass on is the influence command's own line, next to the other commands. Never names [scene] when it is off.
 */
export function roleplayDmThreadPromptLine(thread: RoleplayDmThreadPrompt, options: { sceneEnabled: boolean }): string {
  const who = thread.characterName ?? "the character";
  return [
    thread.fromUser
      ? `This exchange started with a text the user sent ${thread.characterName ?? "a character"} from that roleplay. It is texting.`
      : `This exchange answers a text ${thread.characterName ?? "a character"} sent in that roleplay. It is texting.`,
    `Being together with ${who} in person happens in the roleplay${options.sceneEnabled ? ", not in a [scene] here" : ""}. Other plans in this chat are not affected.`,
  ].join(" ");
}

/** A character's name by id for these prompts; null when the row is missing, unreadable or nameless. */
export function characterNameLookup(chars: { getById(id: string): Promise<{ data: unknown } | null> }) {
  return async (characterId: string): Promise<string | null> => {
    const name = parseJsonRecord((await chars.getById(characterId))?.data).name;
    return typeof name === "string" && name.trim() ? name : null;
  };
}
