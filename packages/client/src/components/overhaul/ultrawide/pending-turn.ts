// ──────────────────────────────────────────────
// Ultrawide Home: the reply just sent from the Continue panel, shown before the chat has saved it
// ──────────────────────────────────────────────
import type { Message } from "@marinara-engine/shared";

/** A reply just sent, shown at once while the chat saves it and answers (QC panel 4 #50). */
export type PendingTurn = { chatId: string; content: string; sentAt: number };

/** Server and browser clocks can differ a little; a saved copy of the reply is matched within this window. */
const PENDING_MATCH_SLACK_MS = 5 * 60_000;

export function pendingTurnMessage(pending: PendingTurn): Message {
  return {
    id: `uw-pending-${pending.sentAt}`,
    chatId: pending.chatId,
    role: "user",
    characterId: null,
    content: pending.content,
    activeSwipeIndex: 0,
    swipeCount: 1,
    createdAt: new Date(pending.sentAt).toISOString(),
    extra: { displayText: null, isGenerated: false, tokenCount: null, generationInfo: null },
  };
}

/** Whether the loaded turns already hold the reply that was sent. */
export function pendingTurnSaved(messages: readonly Message[] | null, pending: PendingTurn): boolean {
  return (messages ?? []).some((message) => {
    if (message.role !== "user" || message.content.trim() !== pending.content) return false;
    const at = Date.parse(message.createdAt);
    return Number.isNaN(at) || at >= pending.sentAt - PENDING_MATCH_SLACK_MS;
  });
}
