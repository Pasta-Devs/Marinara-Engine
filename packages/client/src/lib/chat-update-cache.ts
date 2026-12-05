// ──────────────────────────────────────────────
// What a chat change refetches
//
// Picking a character in a new chat's setup refetched the chat, the whole chat list, every branch group, the
// messages and the count, though the server's answer had already been written into the cache: 11-12 requests per
// pick (panel 4 #12). These say what still needs a refetch.
// ──────────────────────────────────────────────
import type { Chat } from "@marinara-engine/shared";

export type ChatUpdateRefetch = "detail" | "list" | "messages" | "messageCount" | "messagePeek" | "groups" | "group";

/**
 * The caches to refetch after a chat update. `cached`: the server's updated chat was written into the detail, list and
 * group caches (syncCachedChat), so those need no refetch, only the other branches of its group (they show the
 * renamed chat). A cast or persona change can add or rewrite greetings, so the messages refetch either way.
 */
export function chatUpdateRefetches(
  vars: { characterIds?: unknown; personaId?: unknown; personaCharacterId?: unknown; playerCardId?: unknown },
  cached: Pick<Chat, "groupId"> | null,
): ChatUpdateRefetch[] {
  const refetch: ChatUpdateRefetch[] = cached ? [] : ["detail", "list"];
  const persona =
    vars.personaId !== undefined || vars.personaCharacterId !== undefined || vars.playerCardId !== undefined;
  if (vars.characterIds !== undefined || persona) refetch.push("messages", "messageCount");
  if (persona) refetch.push("messagePeek");
  if (!cached) refetch.push("groups");
  else if (cached.groupId) refetch.push("group");
  return refetch;
}

/**
 * A new message moves its chat up the list the way the server does (it sets the chat's last-message time and update
 * time to the message's), so the list needs no refetch after each message.
 */
export function bumpChatRowForMessage(
  rows: Chat[] | undefined,
  chatId: string,
  at: string | null | undefined,
): Chat[] | undefined {
  if (!rows || !at) return rows;
  let changed = false;
  const next = rows.map((row) => {
    if (row.id !== chatId) return row;
    changed = true;
    return {
      ...row,
      lastMessageAt: at,
      updatedAt: at > row.updatedAt ? at : row.updatedAt,
      // The chat lists' Messages number counts the new one too (an uncounted chat waits for the server's count).
      ...(typeof row.messageCount === "number" ? { messageCount: row.messageCount + 1 } : {}),
    };
  });
  return changed ? next : rows;
}
