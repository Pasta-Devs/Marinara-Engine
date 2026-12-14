// Roleplay ↔ Conversation links that are part of the story (#10825). A link is in-world when its Conversation follows
// the Roleplay's time (#10811) or the Roleplay lets characters send DMs (#10820): the Conversation is then text
// messages between the same characters, not an out-of-character chat about the story.
import { isRoleplayCommandEnabled } from "@marinara-engine/shared";

import { linkedConversationFollowsRoleplayTime } from "./story-clock.js";

type ChatRow = { id: string; mode?: string | null; connectedChatId?: string | null; metadata?: unknown };

function parseRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** True when the Roleplay and the Conversation are linked to each other and either switch makes the link in-world. */
export function roleplayLinkIsInWorld(roleplay: ChatRow, conversation: ChatRow): boolean {
  if (roleplay.mode !== "roleplay" || conversation.mode !== "conversation") return false;
  if (roleplay.connectedChatId !== conversation.id || conversation.connectedChatId !== roleplay.id) return false;
  return (
    linkedConversationFollowsRoleplayTime(conversation, roleplay.id) ||
    isRoleplayCommandEnabled(parseRecord(roleplay.metadata), "dm")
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
): { characterId: string | null } | null {
  const recent = messages.slice(-DM_THREAD_WINDOW);
  for (let index = recent.length - 1; index >= 0; index--) {
    const message = recent[index]!;
    const extra = parseRecord(message.extra);
    const origin = parseRecord(extra.roleplayDmOrigin);
    if (message.role === "assistant" && origin.sourceChatId === roleplayChatId)
      return { characterId: typeof message.characterId === "string" ? message.characterId : null };
    const context = parseRecord(extra.roleplayDmContext);
    if (message.role === "system" && context.sourceChatId === roleplayChatId) {
      const next = recent.slice(index + 1).find((row) => row.role === "assistant");
      return { characterId: typeof next?.characterId === "string" ? next.characterId : null };
    }
  }
  return null;
}

export type RoleplayDmThreadPrompt = {
  /** Who sent the DM the thread answers; null when the thread doesn't say. */
  characterName: string | null;
  roleplayName: string;
  /** The thread can pass things on with <influence>: the Roleplay is the Conversation's linked chat. */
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
  const meta = parseRecord(args.conversation.metadata);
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
    linked: roleplay === linked,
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
    `This exchange answers a text ${thread.characterName ?? "a character"} sent in the roleplay "${thread.roleplayName}". It is texting: being together in person happens in that roleplay.`,
    `If it leads to meeting ${who}, ${handoff}${options.sceneEnabled ? " instead of starting a [scene]" : ""}. Other plans in this chat are not affected.`,
  ].join(" ");
}
