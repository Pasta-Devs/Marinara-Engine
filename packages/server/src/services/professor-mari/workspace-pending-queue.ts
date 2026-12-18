// Professor Mari's queued messages without the files: the limit, which chat ids and saved records are accepted, which
// messages may be sent now, the summary /status sends, and the loop that sends them in turn. workspace-pending-store.ts
// keeps the queue on disk and re-exports these.
import {
  isSubjectOnlyMariContext,
  type MariPendingMessage,
  type MariPendingMessageSummary,
} from "@marinara-engine/shared";

/** How a prompt() run ended. Only "finished" lets the next queued message go. */
export type MariPromptOutcome = "finished" | "stopped";

export const MAX_PENDING_MESSAGES_PER_CHAT = 20;

/** Chat ids go into a file path, so anything outside this shape is refused rather than cleaned. */
const SAFE_CHAT_ID = /^[A-Za-z0-9_-]{1,128}$/;

export class MariPendingStoreError extends Error {
  constructor(
    readonly code: "bad_chat_id" | "limit",
    message: string,
  ) {
    super(message);
    this.name = "MariPendingStoreError";
  }
}

export function isSafePendingChatId(chatId: string) {
  return SAFE_CHAT_ID.test(chatId);
}

export function isPendingMessage(value: unknown): value is MariPendingMessage {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.text === "string" &&
    typeof record.createdAt === "string" &&
    Array.isArray(record.attachments) &&
    Array.isArray(record.references)
  );
}

/** Send now is your words alone: files, `@` links and a field's context wait for a full send, the only place they are read. */
export function canSteer(message: Partial<Pick<MariPendingMessage, "attachments" | "references" | "context">>) {
  return (
    (message.attachments?.length ?? 0) === 0 &&
    (message.references?.length ?? 0) === 0 &&
    (!message.context || isSubjectOnlyMariContext(message.context))
  );
}

/** The shape /status and the pending routes send: no attachment data (a poll must stay small). */
export function summarizePending(message: MariPendingMessage): MariPendingMessageSummary {
  return {
    ...message,
    attachments: message.attachments.map((attachment) => ({
      name: attachment.name ?? attachment.filename ?? "attachment",
      type: attachment.type,
    })),
  };
}

/**
 * After a run, sends queued messages one at a time on the same reply. It continues only while the last run
 * "finished" and nobody else holds the slot (Decision 18: a drain never aborts another run, in this chat or
 * another). A run that throws propagates to the caller; the message it took is already saved as a user row by
 * prompt(), so it stays in the transcript with the normal failure and Retry, and the later ones stay held.
 */
export async function drainPendingMessages(args: {
  chatId: string;
  outcome: MariPromptOutcome;
  isBusy: () => boolean;
  takeNext: () => Promise<MariPendingMessage | null>;
  runPrompt: (message: MariPendingMessage) => Promise<MariPromptOutcome>;
  onNext?: (message: MariPendingMessage) => void;
  /** Called when a run took the slot while the next message was being read; it goes back to the front. */
  putBack?: (message: MariPendingMessage) => Promise<void>;
}) {
  let outcome = args.outcome;
  while (outcome === "finished") {
    if (args.isBusy()) return;
    const next = await args.takeNext();
    if (!next) return;
    if (args.isBusy()) {
      await args.putBack?.(next);
      return;
    }
    args.onNext?.(next);
    outcome = await args.runPrompt(next);
  }
}
