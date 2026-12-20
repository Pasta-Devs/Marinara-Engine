// Saved vectors of a chat's summaries: how many are saved, and making them on request.
import { logger } from "../../lib/logger.js";
import { embedMemoryRecallTexts } from "../memory-recall.js";
import {
  embedSummaryDocuments,
  rememberSummaryDocumentEmbeddings,
  summaryEmbeddingTextHash,
} from "../generation/summary-document-embeddings.js";
import {
  isSummaryVectorAutosavePending,
  summaryVectorContext,
  summaryVectorsEligible,
} from "../generation/summary-vector-autosave.js";
import {
  loadSummaryEmbeddings,
  pruneSummaryEmbeddings,
  saveSummaryEmbeddings,
} from "../storage/summary-embeddings.storage.js";
import { ChatRequestError } from "../chats/chat-request-error.js";
import type { DB } from "../../db/connection.js";
import type { ChatsStorage } from "../chats/chat-records.js";

export async function summaryVectorStatus(db: DB, storage: ChatsStorage, chatId: string) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  const { texts, source, spaceId } = await summaryVectorContext(db, chat);
  const saved = spaceId ? await loadSummaryEmbeddings(db, chat.id, spaceId) : new Map();
  return {
    total: texts.length,
    vectorized: texts.filter((text) => saved.has(summaryEmbeddingTextHash(text))).length,
    available: spaceId !== null,
    model: source?.model ?? null,
    ownSearch: spaceId !== null && !source,
    pending: isSummaryVectorAutosavePending(chat.id),
  };
}

export async function vectorizeChatSummaries(
  db: DB,
  storage: ChatsStorage,
  chatId: string,
  body: { onlyMissing?: boolean } | undefined,
) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  // Only what a reply would embed: a Roleplay chat with Semantic retrieval on and Advanced Memory off.
  if (!summaryVectorsEligible(chat)) {
    throw new ChatRequestError(409, { error: "Semantic retrieval is off for this chat" });
  }
  const { texts, options, spaceId } = await summaryVectorContext(db, chat);
  if (!spaceId) throw new ChatRequestError(409, { error: "No embedding model is set up for this chat" });
  const store = { db, chatId: chat.id };
  try {
    if (body?.onlyMissing === false) {
      // Re-vectorize all: embed every text afresh, past both the saved vectors and the in-memory cache.
      const fresh = texts.length > 0 ? await embedMemoryRecallTexts(texts, { ...options, inputType: "document" }) : [];
      const dimension = fresh[0]?.length ?? 0;
      if (
        fresh.length !== texts.length ||
        (texts.length > 0 && dimension === 0) ||
        fresh.some((vector) => vector.length !== dimension || vector.some((value) => !Number.isFinite(value)))
      ) {
        throw new ChatRequestError(502, { error: "The embedding model returned no usable vectors" });
      }
      await saveSummaryEmbeddings(
        db,
        chat.id,
        spaceId,
        new Map(texts.map((text, index) => [summaryEmbeddingTextHash(text), fresh[index]!])),
      );
      rememberSummaryDocumentEmbeddings(texts, options, fresh);
    } else {
      if ((await embedSummaryDocuments(texts, options, undefined, store)).length !== texts.length) {
        throw new ChatRequestError(502, { error: "The embedding model returned no usable vectors" });
      }
      // Replies keep going on vectors they couldn't save; a click asked for saved ones, so check.
      const saved = await loadSummaryEmbeddings(db, chat.id, spaceId, texts.map(summaryEmbeddingTextHash));
      if (saved.size < texts.length) {
        throw new ChatRequestError(500, { error: "The vectors were made but could not be saved" });
      }
    }
  } catch (err) {
    if (err instanceof ChatRequestError) throw err;
    logger.warn(err, "[chat-summary] Vectorizing summaries failed for chat %s", chat.id);
    throw new ChatRequestError(502, { error: err instanceof Error ? err.message : "Vectorizing summaries failed" });
  }
  // Vectors of edited-away texts or another embedding model would never be read again.
  await pruneSummaryEmbeddings(db, chat.id, spaceId, texts.map(summaryEmbeddingTextHash));
  return { vectorized: texts.length, total: texts.length };
}
