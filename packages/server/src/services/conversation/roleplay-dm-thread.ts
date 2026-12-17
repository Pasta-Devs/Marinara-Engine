// Roleplay ↔ Conversation links that are part of the story (#10825). A link is in-world when its Conversation follows
// the Roleplay's time (#10811) or the Roleplay lets characters send DMs (#10820): the Conversation is then text
// messages between the same characters, not an out-of-character chat about the story.
import { isRoleplayCommandEnabled } from "@marinara-engine/shared";

import { parseJsonRecord } from "../../utils/large-json.js";
import { linkedConversationFollowsRoleplayTime } from "./story-clock.js";

type ChatRow = { id: string; mode?: string | null; connectedChatId?: string | null; metadata?: unknown };

/** True when the Roleplay and the Conversation are linked to each other and either switch makes the link in-world. */
export function roleplayLinkIsInWorld(roleplay: ChatRow, conversation: ChatRow): boolean {
  if (roleplay.mode !== "roleplay" || conversation.mode !== "conversation") return false;
  if (roleplay.connectedChatId !== conversation.id || conversation.connectedChatId !== roleplay.id) return false;
  return (
    linkedConversationFollowsRoleplayTime(conversation, roleplay.id) ||
    isRoleplayCommandEnabled(parseJsonRecord(roleplay.metadata), "dm")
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

export type RoleplayDmThreadPrompt = {
  /** Who sent the DM the thread answers, or who the player texted; null when the thread doesn't say. */
  characterName: string | null;
  /** The player sent the first text, from the Roleplay (/dm). */
  fromUser?: boolean;
  roleplayName: string;
  /** The thread can pass things on with <influence>: the Roleplay is its linked chat, or the one a private chat came from. */
  linked: boolean;
};

/**
 * The Roleplay DM this Conversation is answering, for its prompt (#10825): its linked Roleplay, or for an unlinked
 * "DM with X" thread the Roleplay it came from. Null when the last few messages aren't a reply thread to one.
 */
export async function describeRoleplayDmThread(args: {
  conversation: { connectedChatId?: unknown; metadata?: unknown };
  messages: Array<{ role?: unknown; characterId?: unknown; extra?: unknown }>;
  getChat: (id: string) => Promise<{ id: string; mode?: string | null; name?: string | null } | null>;
  characterName: (id: string) => Promise<string | null>;
}): Promise<RoleplayDmThreadPrompt | null> {
  const meta = parseJsonRecord(args.conversation.metadata);
  const linkedId = typeof args.conversation.connectedChatId === "string" ? args.conversation.connectedChatId : null;
  const linked = linkedId ? await args.getChat(linkedId) : null;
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
    // A private DM chat passes things on to the Roleplay that opened it too (#10961).
    linked: roleplay === linked || !linkedId,
    ...(thread.fromUser ? { fromUser: true } : {}),
  };
}

/**
 * Tells the Conversation that a reply thread to a Roleplay DM is texting, and that meeting in person continues in the
 * Roleplay. It names the sender so other characters' plans in the chat (a shopping trip, an invitation) keep [scene].
 * Never suggests a command that is switched off.
 */
export function roleplayDmThreadPromptLine(
  thread: RoleplayDmThreadPrompt,
  options: { influenceEnabled: boolean; sceneEnabled: boolean },
): string {
  const who = thread.characterName ?? "the character";
  const handoff =
    thread.linked && options.influenceEnabled
      ? "pass that on with <influence> so it continues there"
      : "leave meeting in person to that roleplay";
  return [
    thread.fromUser
      ? `This exchange started with a text the user sent ${thread.characterName ?? "a character"} from the roleplay "${thread.roleplayName}". It is texting: being together in person happens in that roleplay.`
      : `This exchange answers a text ${thread.characterName ?? "a character"} sent in the roleplay "${thread.roleplayName}". It is texting: being together in person happens in that roleplay.`,
    `If it leads to meeting ${who}, ${handoff}${options.sceneEnabled ? " instead of starting a [scene]" : ""}. Other plans in this chat are not affected.`,
  ].join(" ");
}

/** A character's name by id for these prompts; null when the row is missing, unreadable or nameless. */
export function characterNameLookup(chars: { getById(id: string): Promise<{ data: unknown } | null> }) {
  return async (characterId: string): Promise<string | null> => {
    const name = parseJsonRecord((await chars.getById(characterId))?.data).name;
    return typeof name === "string" && name.trim() ? name : null;
  };
}
