// Service: Memory Recall
// Chunks conversation messages into groups, embeds them, and provides
// semantic recall: given a query, find the most relevant past
// conversation fragments from specified chats.
import { isNarratorMessage, NARRATOR_SPEAKER_NAME } from "@marinara-engine/shared";
import { z } from "zod";
import { eq, desc, and, gt, inArray, isNotNull, isNull, lt } from "../db/file-query.js";
import type { DB } from "../db/connection.js";
import { chats, messages, memoryChunks } from "../db/schema/index.js";
import { newId, now } from "../utils/id-generator.js";
import { shortVector } from "../utils/short-vector.js";
import { localEmbed } from "../platform/local-models/local-embedder.js";
import { isEmbeddingVector } from "./llm/embedding-vector.js";
import { logger } from "../lib/logger.js";
import type { PackedVector } from "../utils/packed-vector.js";
import { parseRoleplayUserCommands } from "./generation/roleplay-commands.js";
import { isLiteBuild } from "../config/runtime-config.js";
const isLite = isLiteBuild();
let warnedUnavailableEmbeddingSource = false;

/** How many messages per chunk. */
const CHUNK_SIZE = 5;

/** Keep embedding requests comfortably below common 8k-token embedding ceilings. */
const MAX_EMBEDDING_CHUNK_CHARS = 18_000;

/** The most chunks a chat file brings back. Each is at most what the chunker stores: an embedding chunk and its label. */
const MAX_RESTORED_CHUNKS = 100_000;
const MAX_RESTORED_CHUNK_CHARS = MAX_EMBEDDING_CHUNK_CHARS + 64;
const restoredTimestampSchema = z
  .string()
  .max(64)
  .refine((value) => !Number.isNaN(Date.parse(value)));
/** A chunk as a chat's native export carries it (`marinara_metadata.memoryRecallChunks`): text only, no vector. */
const restoredChunkSchema = z.object({
  content: z
    .string()
    .max(MAX_RESTORED_CHUNK_CHARS)
    .refine((value) => value.trim().length > 0),
  messageCount: z.number().int().min(0),
  firstMessageAt: restoredTimestampSchema,
  lastMessageAt: restoredTimestampSchema,
  createdAt: restoredTimestampSchema,
  /** Set on a chunk the chat imported from another chat; the chat's own chunks have none. */
  sourceChatId: z.string().min(1).max(256).optional(),
});

// Providers commonly cap both input count and aggregate token count. Keep the
// latter bounded with a character budget as well: a fixed item count can still
// exceed a provider's context window when chunks contain long or multilingual
// text. A singleton longer than this budget is kept intact so its vector still
// corresponds to the original input.
const MAX_EMBEDDING_BATCH_TEXTS = 64;
const MAX_EMBEDDING_BATCH_CHARS = 100_000;

/** New chunks embedded and saved in one pass. A long backlog takes several, so recall can use what is ready. */
const CHUNKS_PER_PASS = 64;

/** Minimum similarity score to include a memory in results. */
const SIMILARITY_THRESHOLD = 0.25;

/** Maximum number of recalled memories per generation. */
export const DEFAULT_TOP_K = 8;
export const DEFAULT_LOCAL_MEMORY_EMBEDDING_SPACE_ID = "local:Xenova/all-MiniLM-L6-v2:plain-v1";
const memoryMutationTails = new Map<string, Promise<void>>();

async function serializeMemoryMutation<T>(chatId: string, task: () => Promise<T>): Promise<T> {
  const previous = memoryMutationTails.get(chatId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  memoryMutationTails.set(chatId, current);

  await previous.catch(() => undefined);
  try {
    return await task();
  } finally {
    release();
    if (memoryMutationTails.get(chatId) === current) memoryMutationTails.delete(chatId);
  }
}

// Cosine similarity

function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0,
    magA = 0,
    magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    magA += a[i]! * a[i]!;
    magB += b[i]! * b[i]!;
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

function parseStoredEmbedding(value: string | PackedVector | null): number[] | PackedVector | null {
  if (!value) return null;
  // The store holds memory_chunks embeddings as packed vectors (#5592); projected selects hand the vector back directly, so recall skips
  // the per-chunk JSON.parse entirely. The string branch remains for values
  // the store declined to pack (non-canonical text) and for callers that pass
  // freshly serialized embeddings.
  if (typeof value !== "string") return value;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every((item) => typeof item === "number" && Number.isFinite(item))
      ? parsed
      : null;
  } catch {
    return null;
  }
}

// Public API

export interface RecalledMemory {
  chatId: string;
  content: string;
  similarity: number;
  firstMessageAt: string;
  lastMessageAt: string;
  /** Imported from another chat's memories, so none of its messages are in this chat's prompt. */
  imported: boolean;
}

export interface MemoryRecallEmbeddingSource {
  /** Stable identity for the provider/model vector space, when known. */
  spaceId?: string;
  /** Opaque request identity for process-local caches; may vary with credentials or routing headers. */
  cacheIdentity?: string;
  label: string;
  /** The model and base URL it embeds with, when known; Connections > Test embedding reports them. */
  model?: string;
  endpoint?: string;
  embed(texts: string[], signal?: AbortSignal, inputType?: MemoryRecallEmbeddingInputType): Promise<number[][] | null>;
  /**
   * Only on a source whose model reads pictures: embed documents that are pictures (with any text that goes with
   * them), in the same space as `embed`, so a text query finds them. Null when the call failed or the server turned
   * pictures down; callers then fall back to the text alone.
   */
  embedPictures?(documents: EmbeddingPictureDocument[], signal?: AbortSignal): Promise<number[][] | null>;
}

/** A document embedded from a picture: a data URL, and any text that belongs with it (a page's own words). */
export interface EmbeddingPictureDocument {
  picture: string;
  text?: string;
}

export type MemoryRecallEmbeddingInputType = "document" | "query";

export interface MemoryRecallEmbeddingOptions {
  embeddingSource?: MemoryRecallEmbeddingSource | null;
  localEmbedder?: (texts: string[], signal?: AbortSignal) => Promise<number[][] | null>;
  signal?: AbortSignal;
  /** Whether the text is being indexed or used to search an existing index. */
  inputType?: MemoryRecallEmbeddingInputType;
}

export interface RecallMemoriesOptions extends MemoryRecallEmbeddingOptions {
  topK?: number;
  /** Exclude chunks covering this message timestamp or anything newer. */
  excludeFromMessageAt?: string | null;
  /**
   * The messages of `chatId` that the prompt sends, by creation time. A chunk of that chat covering one of them is
   * skipped, so recall never repeats what the prompt already holds. Imported chunks came from another chat and stay.
   * With no chunk left, recall returns nothing without embedding the query.
   */
  sentMessages?: { chatId: string; times: readonly string[] };
}

/** First message at or after a timestamp, or strictly after it for an inclusive end. */
function messageBoundary(sortedTimes: readonly string[], time: string, after = false): number {
  let low = 0;
  let high = sortedTimes.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const value = sortedTimes[middle]!;
    if (value < time || (after && value === time)) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Whether a chunk spanning `firstMessageAt`..`lastMessageAt` covers a message created at one of `sortedTimes`. */
export function chunkCoversSentMessage(
  chunk: { firstMessageAt: string; lastMessageAt: string },
  sortedTimes: readonly string[],
): boolean {
  const low = messageBoundary(sortedTimes, chunk.firstMessageAt);
  return low < sortedTimes.length && sortedTimes[low]! <= chunk.lastMessageAt;
}

export interface ChunkAndEmbedMessagesOptions extends MemoryRecallEmbeddingOptions {
  /**
   * Keep the most recent N messages out of durable memory chunks. This lets
   * recall operate as read-behind storage for messages that have left the
   * active prompt window.
   */
  readBehindMessageCount?: number | null;
  /** Asked before each pass, once it is this call's turn on the chat. False leaves the rest for a later call. */
  isWanted?: () => Promise<boolean>;
}

/** `more`: messages are left to chunk. `failed`: the embedder gave no usable vectors. */
type ChunkingPass = "done" | "more" | "failed";

function resolveMemoryEmbeddingSpaceId(options: MemoryRecallEmbeddingOptions): string | null {
  if (options.embeddingSource) return options.embeddingSource.spaceId?.trim() || null;
  return DEFAULT_LOCAL_MEMORY_EMBEDDING_SPACE_ID;
}

export async function embedMemoryRecallTexts(
  texts: string[],
  options: MemoryRecallEmbeddingOptions = {},
): Promise<number[][]> {
  if (texts.length === 0) return [];

  const batches: string[][] = [];
  let current: string[] = [];
  let currentChars = 0;
  for (const text of texts) {
    const wouldExceedChars = current.length > 0 && currentChars + text.length > MAX_EMBEDDING_BATCH_CHARS;
    const wouldExceedCount = current.length >= MAX_EMBEDDING_BATCH_TEXTS;
    if (wouldExceedChars || wouldExceedCount) {
      batches.push(current);
      current = [];
      currentChars = 0;
    }
    current.push(text);
    currentChars += text.length;
  }
  if (current.length > 0) batches.push(current);

  const allEmbeddings: number[][] = [];
  let expectedDimension: number | null = null;
  for (const batch of batches) {
    if (options.signal?.aborted) {
      throw options.signal.reason ?? new DOMException("Embedding was aborted", "AbortError");
    }

    const embeddings = options.embeddingSource
      ? await options.embeddingSource.embed(batch, options.signal, options.inputType ?? "document")
      : await (options.localEmbedder ?? localEmbed)(batch, options.signal);
    if (options.signal?.aborted) {
      throw options.signal.reason ?? new DOMException("Embedding was aborted", "AbortError");
    }
    if (!embeddings) {
      if (!options.embeddingSource && !warnedUnavailableEmbeddingSource) {
        warnedUnavailableEmbeddingSource = true;
        logger.warn(
          "[memory-recall] No embedder configured; memory recall is disabled until an embedding source is available",
        );
      }
      return [];
    }
    if (embeddings.length !== batch.length) {
      logger.warn(
        "[memory-recall] Embedding source returned %d/%d vectors; discarding incomplete embedding results",
        embeddings.length,
        batch.length,
      );
      return [];
    }

    for (const embedding of embeddings) {
      if (!isEmbeddingVector(embedding)) {
        logger.warn("[memory-recall] Embedding source returned an invalid vector; preserving existing memory chunks");
        return [];
      }
      expectedDimension ??= embedding.length;
      if (embedding.length !== expectedDimension) {
        logger.warn(
          "[memory-recall] Embedding source returned mixed dimensions (%d and %d); preserving existing memory chunks",
          expectedDimension,
          embedding.length,
        );
        return [];
      }
      allEmbeddings.push(embedding);
    }
  }

  if (options.embeddingSource) {
    logger.debug(
      "[memory-recall] Used configured embedding source %s in %d bounded batch(es)",
      options.embeddingSource.label,
      batches.length,
    );
  }
  return allEmbeddings;
}

function normalizeReadBehindMessageCount(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
  return Math.floor(value);
}

function splitLongMemoryText(text: string, maxChars = MAX_EMBEDDING_CHUNK_CHARS): string[] {
  const normalized = text.trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  const parts: string[] = [];
  let remaining = normalized;

  while (remaining.length > maxChars) {
    const windowText = remaining.slice(0, maxChars);
    const breakAt =
      Math.max(windowText.lastIndexOf("\n\n"), windowText.lastIndexOf("\n"), windowText.lastIndexOf(". ")) || maxChars;
    const sliceAt = breakAt < maxChars * 0.5 ? maxChars : breakAt;
    const part = remaining.slice(0, sliceAt).trim();
    if (part) parts.push(part);
    remaining = remaining.slice(sliceAt).trim();
  }

  if (remaining) parts.push(remaining);
  return parts;
}

function splitMemoryChunksForEmbedding<T extends { content: string; messageCount: number }>(chunks: T[]): T[] {
  const expanded: T[] = [];
  let splitCount = 0;
  for (const chunk of chunks) {
    const parts = splitLongMemoryText(chunk.content);
    if (parts.length <= 1) {
      expanded.push({ ...chunk, content: parts[0] ?? chunk.content });
      continue;
    }
    splitCount += parts.length - 1;
    for (let index = 0; index < parts.length; index += 1) {
      expanded.push({
        ...chunk,
        messageCount: index === 0 ? chunk.messageCount : 0,
        content: `[Memory chunk part ${index + 1}/${parts.length}]\n${parts[index]}`,
      });
    }
  }
  if (splitCount > 0) {
    logger.debug("[memory-recall] Split oversized memory input into %d additional embedding chunk(s)", splitCount);
  }
  return expanded;
}

async function pruneStaleNativeMemoryChunks(
  db: DB,
  chatId: string,
  currentMessages: Array<{ createdAt: string }>,
): Promise<void> {
  const chunks = await db
    .select({
      id: memoryChunks.id,
      messageCount: memoryChunks.messageCount,
      firstMessageAt: memoryChunks.firstMessageAt,
      lastMessageAt: memoryChunks.lastMessageAt,
    })
    .from(memoryChunks)
    .where(and(eq(memoryChunks.chatId, chatId), isNull(memoryChunks.sourceChatId)))
    .orderBy(memoryChunks.firstMessageAt);

  if (chunks.length === 0) return;

  // The store orders strings by locale. Use the same lexical order here as the timestamp comparisons below.
  const messageTimes = currentMessages.map((message) => message.createdAt).sort();
  let invalidateFrom: string | null = null;

  for (const chunk of chunks) {
    const start = messageBoundary(messageTimes, chunk.firstMessageAt);
    const end = messageBoundary(messageTimes, chunk.lastMessageAt, true);
    const hasAnchors = messageTimes[start] === chunk.firstMessageAt && messageTimes[end - 1] === chunk.lastMessageAt;
    if (!hasAnchors || (chunk.messageCount > 0 && end - start !== chunk.messageCount)) {
      invalidateFrom = chunk.firstMessageAt;
      break;
    }
  }

  if (!invalidateFrom) return;

  const staleIds = chunks.filter((chunk) => chunk.firstMessageAt >= invalidateFrom).map((chunk) => chunk.id);
  for (let i = 0; i < staleIds.length; i += 500) {
    await db
      .delete(memoryChunks)
      .where(
        and(
          eq(memoryChunks.chatId, chatId),
          isNull(memoryChunks.sourceChatId),
          inArray(memoryChunks.id, staleIds.slice(i, i + 500)),
        ),
      );
  }

  logger.debug(
    "[memory-recall] Pruned %d stale native chunk(s) for chat %s from %s",
    staleIds.length,
    chatId,
    invalidateFrom,
  );
}

async function pruneNativeMemoryChunksAfter(
  db: DB,
  chatId: string,
  lastEligibleMessageAt: string | null,
): Promise<void> {
  if (!lastEligibleMessageAt) {
    await db.delete(memoryChunks).where(and(eq(memoryChunks.chatId, chatId), isNull(memoryChunks.sourceChatId)));
    logger.debug(
      "[memory-recall] Pruned native chunks for chat %s because all messages are still in active context",
      chatId,
    );
    return;
  }

  await db
    .delete(memoryChunks)
    .where(
      and(
        eq(memoryChunks.chatId, chatId),
        isNull(memoryChunks.sourceChatId),
        gt(memoryChunks.lastMessageAt, lastEligibleMessageAt),
      ),
    );
}

/**
 * Embed this chat's chunks stored without a vector: a reimported chat's, whose file carries text only. Until then recall
 * skips them and the chunk cursor does not see them. `ownOnly` leaves out chunks imported from another chat. False when
 * the embedder gave no usable vectors; the chunks stay pending.
 */
async function embedPendingChunks(
  db: DB,
  chatId: string,
  embeddingSpaceId: string,
  options: MemoryRecallEmbeddingOptions,
  ownOnly: boolean,
): Promise<boolean> {
  const pending = await db
    .select({ id: memoryChunks.id, content: memoryChunks.content })
    .from(memoryChunks)
    .where(
      and(
        eq(memoryChunks.chatId, chatId),
        isNull(memoryChunks.embedding),
        ownOnly ? isNull(memoryChunks.sourceChatId) : undefined,
      ),
    );
  if (pending.length === 0) return true;
  const embeddings = await embedMemoryRecallTexts(
    pending.map((chunk) => chunk.content),
    { ...options, inputType: "document" },
  );
  if (embeddings.length !== pending.length) return false;
  await db.transaction(async (tx) => {
    for (let i = 0; i < pending.length; i++) {
      await tx
        .update(memoryChunks)
        .set({ embedding: JSON.stringify(shortVector(embeddings[i]!)), embeddingSpaceId })
        .where(eq(memoryChunks.id, pending[i]!.id));
    }
  });
  logger.debug("[memory-recall] Embedded %d pending chunk(s) for chat %s", pending.length, chatId);
  return true;
}

/** Store memory chunks a batch at a time, so a long chat's thousands of rows do not go in as one write. */
export async function insertMemoryChunks(db: DB, rows: Array<typeof memoryChunks.$inferInsert>): Promise<void> {
  for (let i = 0; i < rows.length; i += 500) await db.insert(memoryChunks).values(rows.slice(i, i + 500));
}

/**
 * Store the Memory Recall chunks a chat's native export carries (text only) in the chat imported from it, and return
 * how many. The chat's own chunks stay its own (no sourceChatId): their times are its messages' times, so the chunk
 * cursor carries on after the last one, and recall leaves out a chunk whose messages the prompt still sends. One that
 * does not check out could leave a gap the cursor never fills, so the chat's own chunks come back only all together;
 * otherwise the chunker makes them again from the messages.
 */
export async function restoreMemoryChunks(db: DB, chatId: string, value: unknown): Promise<number> {
  if (value === undefined) return 0;
  const list = z.array(z.unknown()).max(MAX_RESTORED_CHUNKS).safeParse(value);
  if (!list.success) {
    logger.warn(
      "[memory-recall] Left out the imported memory chunks of chat %s: not a list of at most %d",
      chatId,
      MAX_RESTORED_CHUNKS,
    );
    return 0;
  }
  const parsed = list.data.map((chunk) => restoredChunkSchema.safeParse(chunk));
  const complete = parsed.every((chunk) => chunk.success);
  const rows = parsed.flatMap((chunk) =>
    chunk.success && (complete || chunk.data.sourceChatId)
      ? [
          {
            ...chunk.data,
            id: newId(),
            chatId,
            embedding: null,
            embeddingSpaceId: null,
            sourceChatId: chunk.data.sourceChatId ?? null,
          },
        ]
      : [],
  );
  if (rows.length < list.data.length) {
    logger.warn(
      "[memory-recall] Left out %d imported memory chunk(s) of chat %s that did not check out",
      list.data.length - rows.length,
      chatId,
    );
  }
  await insertMemoryChunks(db, rows);
  return rows.length;
}

/**
 * Embed a reimported chat's chunks with this install's embedder, after leaving out the chat's own that no longer match
 * its messages, as the chunker would.
 */
export async function embedPendingMemoryChunks(
  db: DB,
  chatId: string,
  options: MemoryRecallEmbeddingOptions = {},
): Promise<boolean> {
  if (isLite) return true;
  const embeddingSpaceId = resolveMemoryEmbeddingSpaceId(options);
  if (!embeddingSpaceId) return false;
  return serializeMemoryMutation(chatId, async () => {
    const chatMessages = await db
      .select({ createdAt: messages.createdAt })
      .from(messages)
      .where(eq(messages.chatId, chatId))
      .orderBy(messages.createdAt);
    await pruneStaleNativeMemoryChunks(db, chatId, chatMessages);
    return embedPendingChunks(db, chatId, embeddingSpaceId, options, false);
  });
}

/** When the last message in the chat's own chunks was written: the chunker carries on after it. */
async function lastChunkedMessageAt(db: DB, chatId: string): Promise<string | null> {
  const [last] = await db
    .select({ lastMessageAt: memoryChunks.lastMessageAt })
    .from(memoryChunks)
    .where(and(eq(memoryChunks.chatId, chatId), isNull(memoryChunks.sourceChatId), isNotNull(memoryChunks.embedding)))
    .orderBy(desc(memoryChunks.lastMessageAt))
    .limit(1);
  return last?.lastMessageAt ?? null;
}

/** What a chunk's line is made from. */
function chunkSource(message: { role: string; characterId: string | null; content: string; extra: string }): string {
  return JSON.stringify([message.content, isNarratorMessage(message) ? null : message.characterId]);
}

/** Chunk and embed the chat's next un-chunked messages, at most CHUNKS_PER_PASS chunks of them. */
async function chunkAndEmbedPass(
  db: DB,
  chatId: string,
  /** Map from role → display name. Used to format "Name: content" lines. */
  nameMap: { userName: string; characterNames: Record<string, string> },
  options: ChunkAndEmbedMessagesOptions = {},
  { forceReplace = false, firstPass = true } = {},
): Promise<ChunkingPass> {
  if (isLite) return "done";
  const embeddingSpaceId = resolveMemoryEmbeddingSpaceId(options);
  if (!embeddingSpaceId) {
    logger.warn("[memory-recall] Skipping memory chunking because the active embedding source has no space ID");
    return "failed";
  }

  const existingEmbeddingSpaces = await db
    .select({ embeddingSpaceId: memoryChunks.embeddingSpaceId })
    .from(memoryChunks)
    .where(and(eq(memoryChunks.chatId, chatId), isNull(memoryChunks.sourceChatId), isNotNull(memoryChunks.embedding)));
  const replaceExisting =
    forceReplace || existingEmbeddingSpaces.some((chunk) => chunk.embeddingSpaceId !== embeddingSpaceId);
  // Another call indexed the chat again with a newly chosen embedding model since this one began. That index stands.
  if (replaceExisting && !firstPass) return "done";
  if (replaceExisting && existingEmbeddingSpaces.length > 0) {
    logger.debug(
      "[memory-recall] Preparing a replacement native memory index for chat %s because the embedding provider, model, or input profile changed",
      chatId,
    );
  }

  const allMessages = await db
    .select({
      id: messages.id,
      role: messages.role,
      characterId: messages.characterId,
      content: messages.content,
      extra: messages.extra,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(eq(messages.chatId, chatId))
    .orderBy(messages.createdAt);
  const sourceAtStart = new Map(allMessages.map((message) => [message.id, chunkSource(message)]));
  const [chat] = await db.select({ mode: chats.mode }).from(chats).where(eq(chats.id, chatId)).limit(1);
  if (chat?.mode === "roleplay") {
    for (const message of allMessages) {
      if (message.role === "user") message.content = parseRoleplayUserCommands(message.content).content;
    }
  }

  if (!replaceExisting && firstPass) await pruneStaleNativeMemoryChunks(db, chatId, allMessages);

  const readBehindMessageCount = normalizeReadBehindMessageCount(options.readBehindMessageCount);
  const eligibleMessages =
    readBehindMessageCount > 0
      ? allMessages.slice(0, Math.max(0, allMessages.length - readBehindMessageCount))
      : allMessages;

  if (readBehindMessageCount > 0 && !replaceExisting && firstPass) {
    await pruneNativeMemoryChunksAfter(db, chatId, eligibleMessages.at(-1)?.createdAt ?? null);
  }

  if (!replaceExisting && firstPass) {
    // A reimported chat's own chunks get their vectors first, so the cursor below carries on after them.
    if (!(await embedPendingChunks(db, chatId, embeddingSpaceId, options, true))) return "failed";
    // Then the chunks it imported from other chats, which the cursor never reads: when the embedder rejects them they
    // wait for the next pass instead of holding up the chat's own chunking.
    // ponytail: a chunk that never embeds costs one embedding request a pass; give up after a few failures if it shows.
    try {
      if (!(await embedPendingChunks(db, chatId, embeddingSpaceId, options, false)))
        logger.warn(
          "[memory-recall] Chunks chat %s imported from other chats got no vectors; the next pass retries",
          chatId,
        );
    } catch (err) {
      if (options.signal?.aborted) throw err;
      logger.warn(
        err,
        "[memory-recall] Could not embed the chunks chat %s imported from other chats; the next pass retries",
        chatId,
      );
    }
  }

  const after = replaceExisting ? null : await lastChunkedMessageAt(db, chatId);

  const unchunked = after ? eligibleMessages.filter((message) => message.createdAt > after) : eligibleMessages;

  if (unchunked.length < CHUNK_SIZE) {
    if (replaceExisting) {
      await db.transaction(async (tx) => {
        if (options.signal?.aborted)
          throw options.signal.reason ?? new DOMException("Embedding was aborted", "AbortError");
        await tx.delete(memoryChunks).where(and(eq(memoryChunks.chatId, chatId), isNull(memoryChunks.sourceChatId)));
        if (options.signal?.aborted)
          throw options.signal.reason ?? new DOMException("Embedding was aborted", "AbortError");
      });
    }
    return "done";
  } // not enough to form a chunk yet

  const chunksToCreate: Array<{
    content: string;
    messageCount: number;
    firstMessageAt: string;
    lastMessageAt: string;
  }> = [];

  // Only chunk complete groups — leftover messages wait for next round
  const completeCount = Math.floor(unchunked.length / CHUNK_SIZE) * CHUNK_SIZE;
  // A replacement goes in whole, since it takes the place of an index that still works until then.
  let passCount = replaceExisting ? completeCount : Math.min(completeCount, CHUNKS_PER_PASS * CHUNK_SIZE);
  // The next pass starts after a time, so a pass does not end between messages with the same one.
  while (passCount < completeCount && unchunked[passCount]!.createdAt === unchunked[passCount - 1]!.createdAt)
    passCount += CHUNK_SIZE;
  for (let i = 0; i < passCount; i += CHUNK_SIZE) {
    const group = unchunked.slice(i, i + CHUNK_SIZE);
    const lines = group.map((m) => {
      const name =
        m.role === "user"
          ? nameMap.userName
          : m.role === "system" || isNarratorMessage(m)
            ? NARRATOR_SPEAKER_NAME
            : ((m.characterId && nameMap.characterNames[m.characterId]) ?? "Character");
      return `${name}: ${m.content}`;
    });
    chunksToCreate.push({
      content: lines.join("\n\n"),
      messageCount: group.length,
      firstMessageAt: group[0]!.createdAt,
      lastMessageAt: group[group.length - 1]!.createdAt,
    });
  }

  if (chunksToCreate.length === 0) return "done";
  const embeddableChunks = splitMemoryChunksForEmbedding(chunksToCreate);
  if (embeddableChunks.length === 0) return "done";

  const texts = embeddableChunks.map((c) => c.content);
  const embeddings = await embedMemoryRecallTexts(texts, { ...options, inputType: "document" });
  if (
    embeddings.length !== embeddableChunks.length ||
    embeddings.some((embedding) => !Array.isArray(embedding) || embedding.length === 0)
  ) {
    logger.debug(
      "[memory-recall] Skipping %d memory chunk(s) for chat %s because embedding generation returned %d/%d usable vectors",
      embeddableChunks.length,
      chatId,
      embeddings.filter((embedding) => Array.isArray(embedding) && embedding.length > 0).length,
      embeddableChunks.length,
    );
    return "failed";
  }

  const embeddingDimension = embeddings[0]!.length;
  const existingEmbeddedChunk = await db
    .select({ embedding: memoryChunks.embedding })
    .from(memoryChunks)
    .where(and(eq(memoryChunks.chatId, chatId), isNull(memoryChunks.sourceChatId), isNotNull(memoryChunks.embedding)))
    .limit(1);
  const existingEmbedding = parseStoredEmbedding(existingEmbeddedChunk[0]?.embedding ?? null);
  if (
    !replaceExisting &&
    existingEmbedding !== null &&
    existingEmbedding.length > 0 &&
    existingEmbedding.length !== embeddingDimension
  ) {
    logger.warn(
      "[memory-recall] Skipping memory chunk insert for chat %s because embedding dimension changed from %d to %d. Rebuild memories before mixing embedding models.",
      chatId,
      existingEmbedding.length,
      embeddingDimension,
    );
    return "failed";
  }

  // Stage every replacement row before touching the current index.
  const timestamp = now();
  const rows: (typeof memoryChunks.$inferInsert)[] = [];
  for (let i = 0; i < embeddableChunks.length; i++) {
    const chunk = embeddableChunks[i]!;
    rows.push({
      id: newId(),
      chatId,
      content: chunk.content,
      embedding: JSON.stringify(shortVector(embeddings[i]!)),
      embeddingSpaceId,
      messageCount: chunk.messageCount,
      firstMessageAt: chunk.firstMessageAt,
      lastMessageAt: chunk.lastMessageAt,
      createdAt: timestamp,
    });
  }

  if (options.signal?.aborted) throw options.signal.reason ?? new DOMException("Embedding was aborted", "AbortError");
  const savedCount = await db.transaction(async (tx) => {
    if (options.signal?.aborted) throw options.signal.reason ?? new DOMException("Embedding was aborted", "AbortError");
    // A message can be edited, swiped, given another speaker or deleted while the embedder works. Storage then drops
    // the saved chunks from that message on, and new ones must not leave a gap behind them. Of these chunks, only
    // those before it still hold.
    if (!replaceExisting && (await lastChunkedMessageAt(tx, chatId)) !== after) return 0;
    const currentSource = new Map(
      (
        await tx
          .select({
            id: messages.id,
            role: messages.role,
            characterId: messages.characterId,
            content: messages.content,
            extra: messages.extra,
          })
          .from(messages)
          .where(eq(messages.chatId, chatId))
      ).map((message) => [message.id, chunkSource(message)]),
    );
    const changed = unchunked
      .slice(0, passCount)
      .find((message) => currentSource.get(message.id) !== sourceAtStart.get(message.id));
    const current = changed ? rows.filter((row) => row.lastMessageAt < changed.createdAt) : rows;
    if (replaceExisting) {
      await tx.delete(memoryChunks).where(and(eq(memoryChunks.chatId, chatId), isNull(memoryChunks.sourceChatId)));
    }
    if (current.length > 0) await tx.insert(memoryChunks).values(current);
    if (options.signal?.aborted) throw options.signal.reason ?? new DOMException("Embedding was aborted", "AbortError");
    return current.length;
  });

  logger.debug("[memory-recall] Created %d chunk(s) for chat %s", savedCount, chatId);
  return savedCount < rows.length || passCount < completeCount ? "more" : "done";
}

/**
 * Chunk any un-chunked messages for a given chat and embed them. Called after a reply, and when Memory Recall comes on.
 * Neither waits for it. Each pass is saved on its own, so one that is cut short leaves the next call only the rest.
 */
export async function chunkAndEmbedMessages(
  db: DB,
  chatId: string,
  nameMap: { userName: string; characterNames: Record<string, string> },
  options: ChunkAndEmbedMessagesOptions = {},
): Promise<void> {
  let pass: ChunkingPass = "more";
  for (let firstPass = true; pass === "more"; firstPass = false) {
    pass = await serializeMemoryMutation(chatId, async () =>
      !options.isWanted || (await options.isWanted())
        ? chunkAndEmbedPass(db, chatId, nameMap, options, { firstPass })
        : "done",
    );
  }
}

/**
 * Rebuild all memory-recall chunks for a chat from the current message log.
 */
export async function rebuildMemoryChunks(
  db: DB,
  chatId: string,
  nameMap: { userName: string; characterNames: Record<string, string> },
  options: ChunkAndEmbedMessagesOptions = {},
): Promise<number> {
  if (isLite) return 0;

  return serializeMemoryMutation(chatId, async () => {
    let pass = await chunkAndEmbedPass(db, chatId, nameMap, options, { forceReplace: true });
    if (pass === "failed")
      throw new Error(
        "Memory rebuild failed because embeddings were unavailable or invalid; the previous index was preserved",
      );
    // A message changed while it ran: carry on from there.
    while (pass === "more") pass = await chunkAndEmbedPass(db, chatId, nameMap, options, { firstPass: false });
    if (pass === "failed")
      throw new Error(
        "Memory rebuild stopped at a message that changed because embeddings were unavailable or invalid",
      );

    const rebuilt = await db
      .select({ id: memoryChunks.id })
      .from(memoryChunks)
      .where(and(eq(memoryChunks.chatId, chatId), isNull(memoryChunks.sourceChatId)));
    return rebuilt.length;
  });
}

/**
 * Recall relevant conversation memories for a given query.
 * Searches only the specified chat IDs for relevant chunks.
 */
export async function recallMemories(
  db: DB,
  query: string,
  chatIds: string[],
  options: RecallMemoriesOptions = {},
): Promise<RecalledMemory[]> {
  if (isLite) return [];
  if (chatIds.length === 0) return [];
  const embeddingSpaceId = resolveMemoryEmbeddingSpaceId(options);
  if (!embeddingSpaceId) {
    logger.warn("[memory-recall] Skipping recall because the active embedding source has no space ID");
    return [];
  }

  const matchingChatIds = chatIds.slice(0, 50);
  const excludeFromMessageAt = options.excludeFromMessageAt?.trim() || null;
  const sentChatId = options.sentMessages?.chatId;
  const sentTimes = options.sentMessages ? [...options.sentMessages.times].sort() : [];

  // Load every embedded chunk in scope before scoring. Applying a recency cap
  // here would exclude old-but-relevant memories before cosine similarity can
  // evaluate them.
  const loadedChunks = await db
    .select({
      id: memoryChunks.id,
      chatId: memoryChunks.chatId,
      sourceChatId: memoryChunks.sourceChatId,
      content: memoryChunks.content,
      embedding: memoryChunks.embedding,
      embeddingSpaceId: memoryChunks.embeddingSpaceId,
      firstMessageAt: memoryChunks.firstMessageAt,
      lastMessageAt: memoryChunks.lastMessageAt,
    })
    .from(memoryChunks)
    .where(
      and(
        inArray(memoryChunks.chatId, matchingChatIds),
        isNotNull(memoryChunks.embedding),
        excludeFromMessageAt ? lt(memoryChunks.lastMessageAt, excludeFromMessageAt) : undefined,
      ),
    );
  const chunks = loadedChunks.filter(
    (chunk) => chunk.chatId !== sentChatId || chunk.sourceChatId || !chunkCoversSentMessage(chunk, sentTimes),
  );

  if (chunks.length === 0) return [];

  // Embed the query only once there is a chunk to compare it with.
  const queryEmbeddings = await embedMemoryRecallTexts([query], { ...options, inputType: "query" });
  if (!queryEmbeddings || queryEmbeddings.length === 0) return [];
  const queryEmbedding = queryEmbeddings[0]!;
  if (queryEmbedding.length === 0) return [];
  const sourceIds = [...new Set(chunks.map((chunk) => chunk.sourceChatId ?? chunk.chatId))];
  const sourceModes = new Map(
    (await db.select({ id: chats.id, mode: chats.mode }).from(chats).where(inArray(chats.id, sourceIds))).map(
      (chat) => [chat.id, chat.mode],
    ),
  );

  let dimensionMismatchLogged = false;
  let sourceMismatchLogged = false;

  const scored = chunks
    .map((chunk): RecalledMemory | null => {
      if (chunk.embeddingSpaceId !== embeddingSpaceId) {
        if (!sourceMismatchLogged) {
          sourceMismatchLogged = true;
          logger.warn(
            "[memory-recall] Skipping one or more memory chunks from an unknown or different embedding provider, model, or input profile. Rebuild memories before recall.",
          );
        }
        return null;
      }
      const embedding = parseStoredEmbedding(chunk.embedding);
      if (!embedding || embedding.length !== queryEmbedding.length) {
        if (!dimensionMismatchLogged) {
          dimensionMismatchLogged = true;
          logger.warn(
            "[memory-recall] Skipping one or more memory chunks with embedding dimensions that do not match the query vector. Refresh memories after changing embedding models.",
          );
        }
        return null;
      }
      return {
        chatId: chunk.chatId,
        // Imported chunks keep their source mode. Missing sources fail closed without rewriting the archive.
        content: ["conversation", "game"].includes(sourceModes.get(chunk.sourceChatId ?? chunk.chatId) ?? "")
          ? chunk.content
          : parseRoleplayUserCommands(chunk.content).content,
        similarity: cosineSimilarity(queryEmbedding, embedding),
        firstMessageAt: chunk.firstMessageAt,
        lastMessageAt: chunk.lastMessageAt,
        imported: Boolean(chunk.sourceChatId),
      };
    })
    .filter((s): s is RecalledMemory => s !== null && s.similarity >= SIMILARITY_THRESHOLD)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, options.topK ?? DEFAULT_TOP_K);

  return scored;
}
