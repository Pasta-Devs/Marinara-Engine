import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { sha256Hex } from "../../utils/sha256.js";
import type { MemoryRecallEmbeddingOptions } from "../memory-recall.js";
import { DEFAULT_LOCAL_MEMORY_EMBEDDING_SPACE_ID, embedMemoryRecallTexts } from "../memory-recall.js";
import { loadSummaryEmbeddings, saveSummaryEmbeddings } from "../storage/summary-embeddings.storage.js";

/** Where a chat's summary vectors are saved (#10957). Without it only the in-memory cache is used. */
export interface SummaryEmbeddingStore {
  db: DB;
  chatId: string;
}

/**
 * The embedding space saved vectors are filed under: the source's provider/model/URL identity, like lorebook
 * vectors, not its cache identity (that one hashes credentials). Null for a caller-supplied local embedder.
 */
export function summaryEmbeddingSpaceId(options: MemoryRecallEmbeddingOptions): string | null {
  if (options.embeddingSource) return options.embeddingSource.spaceId?.trim() || null;
  return options.localEmbedder ? null : DEFAULT_LOCAL_MEMORY_EMBEDDING_SPACE_ID;
}

/** The hash a saved vector is filed under: of the exact text that was embedded. */
export function summaryEmbeddingTextHash(text: string): string {
  return sha256Hex(text);
}

const MAX_CACHED_SUMMARY_EMBEDDINGS = 512;
const embeddings = new Map<string, number[]>();

function cacheKey(text: string, options: MemoryRecallEmbeddingOptions): string | null {
  const spaceId = options.embeddingSource
    ? options.embeddingSource.cacheIdentity?.trim() || options.embeddingSource.spaceId?.trim()
    : options.localEmbedder
      ? null
      : DEFAULT_LOCAL_MEMORY_EMBEDDING_SPACE_ID;
  if (!spaceId) return null;
  const contentHash = summaryEmbeddingTextHash(text);
  return `${spaceId}:${contentHash}`;
}

function rememberEmbedding(key: string | null, vector: number[]): void {
  if (!key) return;
  embeddings.set(key, vector);
  while (embeddings.size > MAX_CACHED_SUMMARY_EMBEDDINGS) {
    embeddings.delete(embeddings.keys().next().value!);
  }
}

/** Put freshly made vectors in the in-memory cache, replacing older ones for the same texts (Re-vectorize all). */
export function rememberSummaryDocumentEmbeddings(
  texts: readonly string[],
  options: MemoryRecallEmbeddingOptions,
  vectors: readonly number[][],
): void {
  // Connections sharing one embedding space cache under their own identities: drop every copy of these texts.
  const suffixes = new Set(texts.map((text) => `:${summaryEmbeddingTextHash(text)}`));
  for (const key of [...embeddings.keys()]) {
    if (suffixes.has(key.slice(key.lastIndexOf(":")))) embeddings.delete(key);
  }
  texts.forEach((text, index) => {
    if (vectors[index]) rememberEmbedding(cacheKey(text, options), vectors[index]!);
  });
}

/**
 * Reuse only complete document vectors from the same configured embedding space. With a `store`, vectors saved
 * for the chat are used too, and the ones it lacks are saved, so they outlive a restart (#10957).
 */
export async function embedSummaryDocuments(
  texts: string[],
  options: MemoryRecallEmbeddingOptions,
  expectedDimension?: number,
  store?: SummaryEmbeddingStore,
): Promise<number[][]> {
  if (texts.length === 0) return [];
  const keys = texts.map((text) => cacheKey(text, options));
  const result = new Array<number[] | undefined>(texts.length);
  const missing: number[] = [];
  const spaceId = store ? summaryEmbeddingSpaceId(options) : null;
  const hashes = spaceId ? texts.map(summaryEmbeddingTextHash) : [];
  let saved = new Map<string, number[]>();
  if (store && spaceId) {
    try {
      saved = await loadSummaryEmbeddings(store.db, store.chatId, spaceId, hashes);
    } catch (err) {
      logger.warn(err, "[chat-summary] Could not read saved summary vectors; embedding them again");
    }
  }
  const unsaved = new Map<string, number[]>();
  const fits = (vector: number[] | undefined): vector is number[] =>
    vector !== undefined && (!expectedDimension || vector.length === expectedDimension);

  for (let index = 0; index < texts.length; index += 1) {
    const key = keys[index];
    const cached = key ? embeddings.get(key) : undefined;
    const stored = spaceId ? saved.get(hashes[index]!) : undefined;
    if (fits(cached)) {
      result[index] = cached;
      embeddings.delete(key!);
      embeddings.set(key!, cached);
      if (spaceId && !fits(stored)) unsaved.set(hashes[index]!, cached);
    } else if (fits(stored)) {
      if (cached && key) embeddings.delete(key);
      result[index] = stored;
      rememberEmbedding(key ?? null, stored);
    } else {
      if (cached && key) embeddings.delete(key);
      missing.push(index);
    }
  }

  if (missing.length > 0) {
    const fresh = await embedMemoryRecallTexts(
      missing.map((index) => texts[index]!),
      {
        ...options,
        inputType: "document",
      },
    );
    if (fresh.length !== missing.length) return [];
    const dimension = fresh[0]?.length ?? 0;
    if (
      dimension === 0 ||
      (expectedDimension !== undefined && dimension !== expectedDimension) ||
      fresh.some((vector) => vector.length !== dimension || vector.some((value) => !Number.isFinite(value)))
    ) {
      return [];
    }
    for (let index = 0; index < missing.length; index += 1) {
      const position = missing[index]!;
      const vector = fresh[index]!;
      result[position] = vector;
      rememberEmbedding(keys[position] ?? null, vector);
      if (spaceId) unsaved.set(hashes[position]!, vector);
    }
  }

  if (store && spaceId && unsaved.size > 0) {
    try {
      await saveSummaryEmbeddings(store.db, store.chatId, spaceId, unsaved);
    } catch (err) {
      logger.warn(err, "[chat-summary] Could not save summary vectors; they stay in memory");
    }
  }

  return result.every((vector): vector is number[] => vector !== undefined) ? result : [];
}
