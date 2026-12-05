// ──────────────────────────────────────────────
// Chat message counts: the chat lists' Messages column and sort
//
// Each chat row keeps how many messages it holds (`messageCount`), and a branch also how many of them it copied from
// its parent at the fork (`branchCopiedCount`), so a group with branches can be counted once per message. Every
// message write keeps them in step; chats saved before the columns existed are counted once, in the background,
// a few at a time so a big library is never loaded into memory at once.
// ──────────────────────────────────────────────
import type { DB } from "../../db/connection.js";
import { chats, messages } from "../../db/schema/index.js";
import { eq } from "../../db/file-query.js";

type CountDb = Pick<DB, "select" | "update">;

function readMetadata(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (typeof raw !== "string" || !raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const readId = (value: unknown) => (typeof value === "string" && value ? value : null);

/** Whether the chat is a branch of another chat (it copied the parent's history up to the fork). */
export function isBranchChat(metadata: unknown): boolean {
  return readId(readMetadata(metadata).branchParentChatId) !== null;
}

/**
 * How many of a branch's messages are copied history: everything up to and including its fork message. A branch of an
 * empty chat copied nothing. A fork message that is gone (deleted since) can't be placed: then nothing counts as
 * copied rather than guessing. Null for a chat that is not a branch.
 */
export function branchCopiedMessageCount(metadata: unknown, orderedMessageIds: readonly string[]): number | null {
  const meta = readMetadata(metadata);
  if (!readId(meta.branchParentChatId)) return null;
  const fork = readId(meta.branchMessageId);
  if (!fork) return 0;
  const index = orderedMessageIds.indexOf(fork);
  return index >= 0 ? index + 1 : 0;
}

/** Counts one chat's messages again and saves both numbers on its row. */
export async function refreshChatMessageCounts(db: CountDb, chatId: string): Promise<void> {
  const chatRows = await db.select({ metadata: chats.metadata }).from(chats).where(eq(chats.id, chatId)).limit(1);
  const chat = chatRows[0];
  if (!chat) return;
  const rows = await db
    .select({ id: messages.id })
    .from(messages)
    .where(eq(messages.chatId, chatId))
    .orderBy(messages.createdAt, messages.id);
  await db
    .update(chats)
    .set({
      messageCount: rows.length,
      branchCopiedCount: branchCopiedMessageCount(
        chat.metadata,
        rows.map((row) => row.id),
      ),
    })
    .where(eq(chats.id, chatId));
}

/** One more message in the chat: adds it to a counted chat (an uncounted one is counted later in full). */
export async function bumpChatMessageCount(db: CountDb, chatId: string, added = 1): Promise<void> {
  const rows = await db.select({ messageCount: chats.messageCount }).from(chats).where(eq(chats.id, chatId)).limit(1);
  const current = rows[0]?.messageCount;
  if (typeof current !== "number") return;
  await db
    .update(chats)
    .set({ messageCount: current + added })
    .where(eq(chats.id, chatId));
}

/** The chats a list still has to count: never counted, or a branch whose copied history isn't counted yet. */
export function chatNeedsMessageCount(chat: {
  messageCount?: number | null;
  branchCopiedCount?: number | null;
  metadata?: unknown;
}): boolean {
  if (typeof chat.messageCount !== "number") return true;
  return chat.branchCopiedCount == null && isBranchChat(chat.metadata);
}

/** Chats counted between memory trims: each count makes that chat's messages resident (same pace as row previews). */
const COUNT_TRIM_EVERY_CHATS = 16;

let backfill: Promise<void> | null = null;

/**
 * Counts the chats `chatIds` that still need it, in the background. Returns at once; a second call while one runs
 * waits on nothing and starts nothing (the next list request picks up whatever is left).
 */
export function startChatMessageCountBackfill(
  db: DB,
  chatIds: readonly string[],
  trimResident?: () => Promise<void>,
): void {
  if (backfill || chatIds.length === 0) return;
  backfill = (async () => {
    let counted = 0;
    for (const chatId of chatIds) {
      try {
        await refreshChatMessageCounts(db, chatId);
      } catch {
        // A chat that can't be read now stays uncounted; the next list tries again.
      }
      if (++counted % COUNT_TRIM_EVERY_CHATS === 0) await trimResident?.().catch(() => {});
    }
    await trimResident?.().catch(() => {});
  })().finally(() => {
    backfill = null;
  });
}

/** For tests: wait for a running background count. */
export async function waitForChatMessageCountBackfill(): Promise<void> {
  await backfill;
}
