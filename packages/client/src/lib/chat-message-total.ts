// ──────────────────────────────────────────────
// The chat lists' Messages number
//
// The server keeps each chat's message count, and for a branch how many of those it copied from its parent at the
// fork. A row that stands for a whole group (a chat with its branches, or a game's sessions) counts every message
// once: each chat's own messages, without the history a branch copied.
// ──────────────────────────────────────────────
import type { Chat } from "@marinara-engine/shared";

type CountedChat = Pick<Chat, "messageCount" | "branchCopiedCount" | "metadata">;

/** Whether the server is still counting this chat (it has no number yet, or a branch has no copied count yet). */
export function chatAwaitsMessageCount(chat: CountedChat): boolean {
  if (typeof chat.messageCount !== "number") return true;
  const parent = (chat.metadata as Record<string, unknown> | undefined)?.branchParentChatId;
  return chat.branchCopiedCount == null && typeof parent === "string" && parent.length > 0;
}

/** The messages a chat adds to its group: its own, not the history a branch copied. */
function ownMessages(chat: CountedChat): number {
  return Math.max(0, (chat.messageCount ?? 0) - (chat.branchCopiedCount ?? 0));
}

/** Each group's total, every message counted once. A group with a chat still being counted has no total yet. */
export function groupMessageTotals(
  chats: readonly (CountedChat & Pick<Chat, "groupId">)[],
): Map<string, number | null> {
  const totals = new Map<string, number | null>();
  for (const chat of chats) {
    if (!chat.groupId) continue;
    const before = totals.has(chat.groupId) ? totals.get(chat.groupId)! : 0;
    totals.set(chat.groupId, before === null || chatAwaitsMessageCount(chat) ? null : before + ownMessages(chat));
  }
  return totals;
}

/** What a list row shows: the group's total for a row that stands for its group, else the chat's own count. */
export function chatRowMessageTotal(
  chat: CountedChat & Pick<Chat, "groupId">,
  totals: ReadonlyMap<string, number | null>,
  standsForGroup: boolean,
): number | null {
  if (standsForGroup && chat.groupId && totals.has(chat.groupId)) return totals.get(chat.groupId) ?? null;
  return typeof chat.messageCount === "number" ? chat.messageCount : null;
}

/** "1,204" in full up to 9,999, then "12k" so the column stays narrow. */
export function formatMessageTotal(count: number, locale?: string): string {
  return new Intl.NumberFormat(locale, count >= 10_000 ? { notation: "compact", maximumFractionDigits: 0 } : {}).format(
    count,
  );
}

/** The list with one chat's count set (from the open chat's own count). */
export function withChatMessageCount(rows: Chat[] | undefined, chatId: string, count: number): Chat[] | undefined {
  if (!rows) return rows;
  let changed = false;
  const next = rows.map((row) => {
    if (row.id !== chatId || row.messageCount === count) return row;
    changed = true;
    return { ...row, messageCount: count };
  });
  return changed ? next : rows;
}
