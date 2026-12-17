import { normalizeAdvancedMemorySettings, normalizeChatSummaryEntries } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { isMemoryRecallVectorizerAvailable, resolveMemoryRecallEmbeddingSource } from "../memory-recall-embedding.js";
import { createChatsStorage, onSummaryEntriesChanged } from "../storage/chats.storage.js";
import { summaryEmbeddingText } from "./summary-private-notes.js";
import { pruneSummaryEmbeddings } from "../storage/summary-embeddings.storage.js";
import {
  embedSummaryDocuments,
  summaryEmbeddingSpaceId,
  summaryEmbeddingTextHash,
} from "./summary-document-embeddings.js";

interface SummaryVectorChat {
  id: string;
  mode?: string | null;
  metadata: unknown;
  connectionId: string | null;
}

/** Replies only recall summaries by meaning in Roleplay chats with Semantic retrieval on and Advanced Memory off. */
export function summaryVectorsEligible(chat: Pick<SummaryVectorChat, "mode" | "metadata">): boolean {
  const meta = parseJsonRecord(chat.metadata);
  return (
    chat.mode === "roleplay" &&
    meta.semanticSummaryRetrievalEnabled === true &&
    !normalizeAdvancedMemorySettings(meta.advancedMemory).enabled
  );
}

/**
 * Saved Chat Summary vectors (#10957): the texts semantic retrieval embeds (each enabled entry's shared text,
 * `summaryEmbeddingText`) and the embedding source a reply of this chat would use, resolved the same way.
 */
export async function summaryVectorContext(db: DB, chat: SummaryVectorChat) {
  const texts = [
    ...new Set(
      normalizeChatSummaryEntries(await createChatsStorage(db).getSummaryEntries(chat.id, chat.metadata))
        .filter((entry) => entry.enabled)
        .map(summaryEmbeddingText)
        .filter(Boolean),
    ),
  ];
  const target = { chatMetadata: chat.metadata, connectionId: chat.connectionId };
  const source = await resolveMemoryRecallEmbeddingSource(db, target);
  const available = source !== null || (await isMemoryRecallVectorizerAvailable(db, target));
  const options = { embeddingSource: source };
  return { texts, source, options, spaceId: available ? summaryEmbeddingSpaceId(options) : null };
}

const SAVE_DELAY_MS = 1500;
const EMBED_TIMEOUT_MS = 5 * 60_000;
const jobs = new Map<
  string,
  { timer: ReturnType<typeof setTimeout> | null; running: Promise<void> | null; dirty: boolean }
>();
let activeDb: DB | null = null;

/** Embed whatever the chat's summaries lack. Only logs on failure: a summary save never waits on or fails with it. */
async function vectorizeChat(db: DB, chatId: string): Promise<void> {
  // Read inside a transaction of its own: it queues behind any still-open one, so a save nested in a longer
  // transaction is read only after that one commits, and a rolled-back one never.
  const context = await db.transaction(async () => {
    const chat = await createChatsStorage(db).getById(chatId);
    return chat && summaryVectorsEligible(chat) ? summaryVectorContext(db, chat) : null;
  });
  if (!context?.spaceId) return;
  const { texts, options, spaceId } = context;
  if (texts.length > 0) {
    // A hung provider or a stalled local model load must not keep the count pending, or shutdown waiting, past the
    // deadline: race it. A late result is dropped, since the embedding calls check the aborted signal.
    const signal = AbortSignal.timeout(EMBED_TIMEOUT_MS);
    const deadline = new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
    );
    const embedded = await Promise.race([
      embedSummaryDocuments(texts, { ...options, signal }, undefined, { db, chatId }),
      deadline,
    ]);
    if (embedded.length !== texts.length) return;
  }
  // Prune only from a snapshot no newer save has overtaken.
  if (!jobs.get(chatId)?.dirty) await pruneSummaryEmbeddings(db, chatId, spaceId, texts.map(summaryEmbeddingTextHash));
}

function run(chatId: string): void {
  const job = jobs.get(chatId);
  const db = activeDb;
  if (!job) return;
  job.timer = null;
  if (!db) {
    jobs.delete(chatId);
    return;
  }
  if (job.running) {
    job.dirty = true;
    return;
  }
  job.dirty = false;
  job.running = vectorizeChat(db, chatId)
    .catch((err) => logger.warn(err, "[chat-summary] Could not vectorize summaries of chat %s after a save", chatId))
    .finally(() => {
      job.running = null;
      if (job.dirty) schedule(chatId);
      else if (!job.timer) jobs.delete(chatId);
    });
}

function schedule(chatId: string): void {
  const job = jobs.get(chatId) ?? { timer: null, running: null, dirty: false };
  jobs.set(chatId, job);
  if (job.timer) clearTimeout(job.timer);
  if (job.running) job.dirty = true;
  // A save notifies from its writer's async context; a timer started there would make the job's transactions nested.
  const startTimer = () => setTimeout(() => run(chatId), SAVE_DELAY_MS);
  job.timer = activeDb ? activeDb._fileStore.outsideTransaction(startTimer) : startTimer();
}

/** Whether a save of this chat's summaries is still waiting to be vectorized. */
export function isSummaryVectorAutosavePending(chatId: string): boolean {
  return jobs.has(chatId);
}

/** Resolves once nothing is queued or running for these chats (or any chat). For tests. */
export async function summaryVectorAutosaveSettled(chatId?: string): Promise<void> {
  while (true) {
    const pending = [...jobs.entries()].filter(([id]) => chatId === undefined || id === chatId);
    if (pending.length === 0) return;
    for (const [id, job] of pending) {
      if (job.timer) {
        clearTimeout(job.timer);
        run(id);
      }
    }
    for (const [id, job] of pending) if (!job.timer && !job.running) jobs.delete(id);
    await Promise.all(pending.map(([, job]) => job.running?.catch(() => undefined)));
  }
}

/**
 * Vectorize summaries as they are saved (Ylli, #10957): every save of a chat's summaries queues one job per chat,
 * which embeds only the texts without a saved vector. Started once with the server; returns the stop function.
 */
export function startSummaryVectorAutosave(db: DB): () => Promise<void> {
  activeDb = db;
  const unsubscribe = onSummaryEntriesChanged(schedule);
  return async () => {
    unsubscribe();
    for (const job of jobs.values()) if (job.timer) clearTimeout(job.timer);
    await Promise.all([...jobs.values()].map((job) => job.running?.catch(() => undefined)));
    jobs.clear();
    if (activeDb === db) activeDb = null;
  };
}
