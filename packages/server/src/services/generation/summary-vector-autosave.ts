import { AsyncResource } from "node:async_hooks";
import { normalizeAdvancedMemorySettings, normalizeChatSummaryEntries } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { isMemoryRecallVectorizerAvailable, resolveMemoryRecallEmbeddingSource } from "../memory-recall-embedding.js";
import { createChatsStorage, onSummaryEntriesChanged } from "../storage/chats.storage.js";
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
 * Saved Chat Summary vectors (#10957): the texts semantic retrieval embeds (each enabled entry's content, as
 * written) and the embedding source a reply of this chat would use, resolved the same way.
 */
export async function summaryVectorContext(db: DB, chat: SummaryVectorChat) {
  const texts = [
    ...new Set(
      normalizeChatSummaryEntries(await createChatsStorage(db).getSummaryEntries(chat.id, chat.metadata))
        .filter((entry) => entry.enabled && entry.content.trim())
        .map((entry) => entry.content),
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
  const chat = await createChatsStorage(db).getById(chatId);
  if (!chat || !summaryVectorsEligible(chat)) return;
  const { texts, options, spaceId } = await summaryVectorContext(db, chat);
  if (!spaceId) return;
  if (texts.length > 0) {
    // A hung provider must not leave the count pending forever.
    const timed = { ...options, signal: AbortSignal.timeout(EMBED_TIMEOUT_MS) };
    if ((await embedSummaryDocuments(texts, timed, undefined, { db, chatId })).length !== texts.length) return;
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
  job.timer = setTimeout(() => run(chatId), SAVE_DELAY_MS);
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
  // Bound here, outside any transaction: a save notifies from its writer's async context, and a timer started there
  // would make the job's own transactions look nested in the file-backed store.
  const unsubscribe = onSummaryEntriesChanged(AsyncResource.bind(schedule));
  return async () => {
    unsubscribe();
    for (const job of jobs.values()) if (job.timer) clearTimeout(job.timer);
    await Promise.all([...jobs.values()].map((job) => job.running?.catch(() => undefined)));
    jobs.clear();
    if (activeDb === db) activeDb = null;
  };
}
