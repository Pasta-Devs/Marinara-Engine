import { normalizeAdvancedMemorySettings, type ChatSummaryEntry } from "@marinara-engine/shared";
import { sha256Hex } from "../../utils/sha256.js";

/** What a fingerprint reads of a message: its id, to find it, and the text it shows (its active swipe). */
export interface SummarySourceMessage {
  id: string;
  content: string;
}

/**
 * Stored on a combined entry when one of the summaries it was made from was already out of date: it matches no
 * messages, so the combined entry shows as changed until it is re-summarized or kept (#10996).
 */
export const STALE_SUMMARY_SOURCE_FINGERPRINT = "stale";

/**
 * Fingerprint of the messages a summary covers (#10996): a hash of each covered message's text in the entry's order,
 * with null for a message that is gone. The ids only pick the messages, so a branch or an import with new message ids
 * keeps matching, and nothing but the text counts: hiding a message from the AI leaves it unchanged.
 */
export function summarySourceFingerprint(messageIds: readonly string[], textById: ReadonlyMap<string, string>): string {
  return `v1:${sha256Hex(JSON.stringify(messageIds.map((id) => textById.get(id) ?? null)))}`;
}

/** A fingerprint as this file makes it: what a proposal may carry back to the approval commit. */
export function isSummarySourceFingerprint(value: unknown): value is string {
  return typeof value === "string" && /^v1:[0-9a-f]{64}$/u.test(value);
}

/** Each message's text by id, for `summarySourceFingerprint`. */
export function summarySourceTexts(messages: readonly SummarySourceMessage[]): Map<string, string> {
  return new Map(messages.map((message) => [message.id, message.content]));
}

/** The fingerprint of the messages a summary is written from, as they were sent to the model. */
export function fingerprintSummaryMessages(messages: readonly SummarySourceMessage[]): string {
  return summarySourceFingerprint(
    messages.map((message) => message.id),
    summarySourceTexts(messages),
  );
}

/**
 * Whether an entry's messages changed since it was written. An entry without a fingerprint (written before #10996, or
 * covering no messages) never counts as changed.
 */
export function isSummaryEntryStale(
  entry: Pick<ChatSummaryEntry, "sourceFingerprint" | "messageIds">,
  textById: ReadonlyMap<string, string>,
): boolean {
  if (!entry.sourceFingerprint || !entry.messageIds?.length) return false;
  return entry.sourceFingerprint !== summarySourceFingerprint(entry.messageIds, textById);
}

/** Whether a replace changed what a person reads of an entry (title, timeframe, text, notes): a hand edit. */
export function summaryEntryTextChanged(
  before: Pick<ChatSummaryEntry, "title" | "timeframe" | "content" | "privateNotes">,
  after: Pick<ChatSummaryEntry, "title" | "timeframe" | "content" | "privateNotes">,
): boolean {
  return (
    before.title !== after.title ||
    (before.timeframe ?? "") !== (after.timeframe ?? "") ||
    before.content !== after.content ||
    JSON.stringify(before.privateNotes ?? []) !== JSON.stringify(after.privateNotes ?? [])
  );
}

/**
 * Whether a chat shows summaries whose messages changed: Roleplay chats with Advanced Memory off. Advanced Memory owns
 * its summaries and rewrites them on its own, so they are never marked or stamped.
 */
export function summaryStalenessTracked(
  chatMode: string | null | undefined,
  chatMeta: Record<string, unknown>,
): boolean {
  return chatMode === "roleplay" && !normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled;
}
