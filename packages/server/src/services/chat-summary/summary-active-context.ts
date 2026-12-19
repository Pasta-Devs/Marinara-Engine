// The Chat Summary section of a Roleplay chat's Active Context (#11136): the summaries the latest reply used, and why.
import {
  estimateTextTokens,
  normalizeAdvancedMemorySettings,
  normalizeChatSummaryEntries,
  sortChatSummaryEntries,
  type ChatSummaryActiveContext,
  type ChatSummaryEntry,
  type ChatSummaryPick,
  type ChatSummaryPickReason,
} from "@marinara-engine/shared";
import { parseJsonRecord } from "../../utils/large-json.js";
import { resolveSummaryEntryBounds } from "../generation/roleplay-summary-runtime.js";
import { summaryEntriesAlwaysInPrompt } from "../generation/roleplay-summary-retrieval.js";
import { ChatRequestError } from "../chats/chat-request-error.js";
import type { ChatsStorage } from "../chats/chat-records.js";

/**
 * The picks whose text reached a reply's readers. Shared text reaches everyone; an entry of private notes alone only
 * reaches the characters its notes name, so another responder's prompt drops it. `readerIds` null keeps every pick.
 */
export function summaryPicksReaching(
  picks: readonly ChatSummaryPick[],
  entriesById: ReadonlyMap<string, ChatSummaryEntry>,
  readerIds: readonly string[] | null,
): ChatSummaryPick[] {
  if (!readerIds) return [...picks];
  return picks.filter((pick) => {
    const entry = entriesById.get(pick.id);
    if (!entry || entry.content.trim()) return true;
    return (entry.privateNotes ?? []).some((note) => note.characterIds.some((id) => readerIds.includes(id)));
  });
}

const PICK_REASONS = new Set<ChatSummaryPickReason>(["always", "recent", "recalled"]);
/** Recalled (older) summaries come first, as in the prompt's Older Summaries / Recent Summaries split. */
const REASON_ORDER: Record<ChatSummaryPickReason, number> = { recalled: 0, recent: 1, always: 2 };

/** The picks a reply saved as `extra.chatSummaryScan`, or null when it saved none (or something unreadable). */
export function readChatSummaryScan(extra: unknown): ChatSummaryPick[] | null {
  const scan = parseJsonRecord(parseJsonRecord(extra).chatSummaryScan);
  if (!Array.isArray(scan.entries)) return null;
  return scan.entries.flatMap((raw): ChatSummaryPick[] => {
    const pick = parseJsonRecord(raw);
    if (typeof pick.id !== "string" || !PICK_REASONS.has(pick.reason as ChatSummaryPickReason)) return [];
    const reason = pick.reason as ChatSummaryPickReason;
    return [
      reason === "recalled" && typeof pick.score === "number" && Number.isFinite(pick.score)
        ? { id: pick.id, reason, score: pick.score }
        : { id: pick.id, reason },
    ];
  });
}

export async function chatSummaryActiveContext(
  storage: ChatsStorage,
  chatId: string,
): Promise<ChatSummaryActiveContext> {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  const none: ChatSummaryActiveContext = { status: "none", entries: [], totalTokens: 0, enabledCount: 0 };
  if (chat.mode !== "roleplay") return none;

  const meta = parseJsonRecord(chat.metadata);
  const entries = normalizeChatSummaryEntries(await storage.getSummaryEntries(chat.id, chat.metadata), {
    legacySummary: typeof meta.summary === "string" ? meta.summary : null,
  });
  const enabledCount = entries.filter((entry) => entry.enabled).length;
  // Advanced Memory keeps the enabled entries as its own constant summaries and decides per reader what each says.
  if (normalizeAdvancedMemorySettings(meta.advancedMemory).enabled) {
    return { ...none, status: "advanced-memory", enabledCount };
  }

  const messages = await storage.listMessages(chat.id);
  const messageOrder = new Map(messages.map((message, index) => [message.id, index + 1]));
  const latestReply = [...messages]
    .reverse()
    .find((message) => message.role === "assistant" || message.role === "narrator");
  let picks: ChatSummaryPick[] | null = null;
  if (latestReply) {
    const swipes = await storage.getSwipes(latestReply.id);
    const activeSwipe = swipes.find((swipe) => swipe.index === latestReply.activeSwipeIndex);
    picks = readChatSummaryScan(activeSwipe?.extra) ?? readChatSummaryScan(latestReply.extra);
  }
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  // A recorded list none of whose entries still exist (a branch or import gave them new ids) says nothing about now.
  const recorded = picks !== null && (picks.length === 0 || picks.some((pick) => byId.has(pick.id)));
  if (!recorded) {
    // The next reply surely gets these: every enabled summary, or with Semantic retrieval the newest ones.
    const reason: ChatSummaryPickReason = meta.semanticSummaryRetrievalEnabled === true ? "recent" : "always";
    picks = summaryEntriesAlwaysInPrompt({ ...meta, summaryEntries: entries }, [], { messageOrder }).map((entry) => ({
      id: entry.id,
      reason,
    }));
  }

  const pickById = new Map((picks ?? []).map((pick) => [pick.id, pick]));
  const rows = sortChatSummaryEntries(entries)
    .filter((entry) => pickById.has(entry.id))
    .map((entry) => {
      const pick = pickById.get(entry.id)!;
      const privateNotes = entry.privateNotes ?? [];
      return {
        id: entry.id,
        title: entry.title,
        ...(entry.timeframe ? { timeframe: entry.timeframe } : {}),
        content: entry.content,
        privateNotes,
        range: resolveSummaryEntryBounds(entry, messageOrder),
        reason: pick.reason,
        ...(pick.score !== undefined ? { score: pick.score } : {}),
        tokens: estimateTextTokens([entry.content, ...privateNotes.map((note) => note.text)].join("\n")),
      };
    })
    // Stable: the Chat Summary list's order (the prompt's) stays within each group.
    .sort((left, right) => REASON_ORDER[left.reason] - REASON_ORDER[right.reason]);
  return {
    status: recorded ? "recorded" : "estimate",
    entries: rows,
    totalTokens: rows.reduce((sum, row) => sum + row.tokens, 0),
    enabledCount,
  };
}
