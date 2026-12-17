// Which story a Conversation belongs to (#10961): its linked chat, or for a private "DM with X" chat opened from a
// Roleplay (#10820, #10937) the Roleplay that opened it. One answer for every path that reads the story, passes
// influences or notes to it, or cleans them up again.
import { parseJsonRecord } from "../../utils/large-json.js";

type ChatLike = { mode?: string | null; connectedChatId?: unknown; metadata?: unknown };

export type StoryLink = {
  /** The linked chat (a Roleplay or a Game), or the Roleplay a private DM chat came from. */
  storyChatId: string;
  /** `linked`: the chat's own link. `private`: an unlinked DM chat opened from a Roleplay. */
  kind: "linked" | "private";
};

/** The story chat a Conversation passes influences and notes to and reads, from its own row; null for none. */
export function storyLinkOf(chat: ChatLike | null | undefined): StoryLink | null {
  if (!chat || chat.mode !== "conversation") return null;
  if (typeof chat.connectedChatId === "string" && chat.connectedChatId)
    return { storyChatId: chat.connectedChatId, kind: "linked" };
  const origin = parseJsonRecord(chat.metadata).dmOriginChatId;
  return typeof origin === "string" && origin ? { storyChatId: origin, kind: "private" } : null;
}

/** The story chat's id, or null: the target of a Conversation's `<influence>` and `<note>`. */
export function storyChatIdOf(chat: ChatLike | null | undefined): string | null {
  return storyLinkOf(chat)?.storyChatId ?? null;
}

/**
 * True when `chat` is one of the Conversations whose story is `storyChatId`: its linked chat, or a private DM chat that
 * Roleplay opened. A Roleplay reads influences from both.
 */
export function isStoryChatOf(chat: ChatLike | null | undefined, storyChatId: string): boolean {
  return storyChatIdOf(chat) === storyChatId;
}
