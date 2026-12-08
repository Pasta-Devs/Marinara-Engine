// ──────────────────────────────────────────────
// The "Failed · Retry" line under a message whose reply failed
//
// The failure is kept on the message itself (extra.replyFailed, the reason), so the line is still there after a
// reload and on your other devices (QC panel 5, M15), not only in the memory of the device that sent it. It shows
// while that message is the chat's last one; once a reply comes after it, the mark is cleared again.
// ──────────────────────────────────────────────
import { parseMessageExtraRecord } from "./chat-message-extra";

export const FAILED_REPLY_EXTRA_KEY = "replyFailed";

type MessageLike = { id: string; role: string; extra?: unknown };

export type FailedReplyState = {
  /** The message the line shows under, or null. */
  messageId: string | null;
  reason: string | undefined;
  /** Save the failure on this message (a fresh failure on this device). */
  persist: { messageId: string; reason: string } | null;
  /** Clear the saved failure on these (a reply came after them, or the line was dismissed). */
  clear: string[];
};

export function resolveFailedReply(
  messages: readonly MessageLike[] | undefined,
  options: {
    /** This device's live failure for this chat ("Generate reply"), with its reason. */
    liveReason: string | null;
    streaming: boolean;
    /** Edited or deleted: the line goes away for this message. */
    dismissedId: string | null;
  },
): FailedReplyState {
  const list = messages ?? [];
  const last = list[list.length - 1];
  const lastIsUser = !!last && last.role === "user";
  const savedReason = (message: MessageLike) => {
    const value = parseMessageExtraRecord(message.extra)[FAILED_REPLY_EXTRA_KEY];
    return typeof value === "string" && value ? value : null;
  };
  const clear = list
    .filter((message) => savedReason(message) !== null && (message !== last || message.id === options.dismissedId))
    .map((message) => message.id);
  const lastSaved = last ? savedReason(last) : null;
  const persist =
    !options.streaming &&
    lastIsUser &&
    options.liveReason &&
    last.id !== options.dismissedId &&
    lastSaved !== options.liveReason
      ? { messageId: last.id, reason: options.liveReason }
      : null;
  const reason = options.liveReason ?? lastSaved ?? undefined;
  const shown = !options.streaming && lastIsUser && last.id !== options.dismissedId && reason !== undefined;
  return { messageId: shown ? last.id : null, reason: shown ? reason : undefined, persist, clear };
}
