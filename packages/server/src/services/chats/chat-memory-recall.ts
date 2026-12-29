// A chat's Memory recall: its chunks, their export and import between chats, and rebuilding them from the messages.
import { logger } from "../../lib/logger.js";
import {
  BUILT_IN_AGENTS,
  customAgentHasCapability,
  getAgentContextSources,
  isAgentConfigDeleted,
  isExternallyImportedAgent,
  steppedLimitFloor,
} from "@marinara-engine/shared";
import type {
  ChatMemoryChunk,
  ChatMemoryRecallExportChunk,
  ChatMemoryRecallExportPayload,
  ChatMemoryRecallImportResult,
  ExportEnvelope,
} from "@marinara-engine/shared";
import { getCustomAgentImportPolicy } from "../agents/custom-agent-import-policy.service.js";
import { resolveEffectiveAgentSettings } from "../generation/agent-resolution.js";
import { roomAgentAllowed } from "../multiplayer/generation-policy.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import {
  chunkAndEmbedMessages,
  insertMemoryChunks,
  rebuildMemoryChunks,
  type ChunkAndEmbedMessagesOptions,
} from "../memory-recall.js";
import { newId } from "../../utils/id-generator.js";
import { vectorNumbers, type PackedVector } from "../../utils/packed-vector.js";
import { memoryChunks } from "../../db/schema/index.js";
import { and, desc, eq, inArray } from "../../db/file-query.js";
import { parseExtra, chatHistoryDropStep } from "../../routes/generate/generate-route-utils.js";
import { isMemoryRecallOn } from "../../routes/generate/memory-recall-policy.js";
import {
  isMemoryRecallVectorizerAvailable,
  resetMemoryRecallVectorizerCache,
  resolveMemoryRecallEmbeddingSource,
} from "../memory-recall-embedding.js";
import { isLocalEmbedderAvailable } from "../../platform/local-models/local-embedder.js";
import { isRecord } from "../../utils/large-json.js";
import { shortVector } from "../../utils/short-vector.js";
import { ChatRequestError } from "./chat-request-error.js";
import type { DB } from "../../db/connection.js";
import { isUsableTimestamp, parseChatMetadata, type ChatsStorage } from "./chat-records.js";

const MEMORY_RECALL_IMPORT_BATCH_SIZE = 500;

function toSafeExportName(name: string, fallback: string) {
  const safe = name
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 80);
  return safe || fallback;
}

function normalizeMemoryEmbedding(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  if (value.length === 0) return null;
  const vector: number[] = [];
  for (const item of value) {
    if (typeof item !== "number" || !Number.isFinite(item)) return null;
    vector.push(item);
  }
  return vector;
}

function parseMemoryEmbedding(raw: string | PackedVector | null): number[] | null {
  if (!raw) return null;
  // Projected selects hand back the store's packed vector (#5592); the
  // export payload keeps its plain-array JSON shape either way.
  if (typeof raw !== "string") return normalizeMemoryEmbedding(vectorNumbers(raw));
  try {
    return normalizeMemoryEmbedding(JSON.parse(raw));
  } catch {
    return null;
  }
}

function normalizeMemoryRecallImportChunk(value: unknown, importedAt: string): ChatMemoryRecallExportChunk | null {
  if (!isRecord(value) || typeof value.content !== "string" || value.content.trim().length === 0) return null;
  const messageCount =
    Number.isInteger(value.messageCount) && Number(value.messageCount) > 0 ? Number(value.messageCount) : 1;
  const firstMessageAt = isUsableTimestamp(value.firstMessageAt) ? value.firstMessageAt : importedAt;
  const lastMessageAt = isUsableTimestamp(value.lastMessageAt) ? value.lastMessageAt : firstMessageAt;
  const createdAt = isUsableTimestamp(value.createdAt) ? value.createdAt : importedAt;

  return {
    content: value.content,
    embedding: normalizeMemoryEmbedding(value.embedding),
    embeddingSpaceId:
      typeof value.embeddingSpaceId === "string" && value.embeddingSpaceId.trim()
        ? value.embeddingSpaceId.trim()
        : null,
    messageCount,
    firstMessageAt,
    lastMessageAt,
    createdAt,
  };
}

/** A Memory recall chunk in a chat's native JSONL export: text only, since the importing install makes the vectors. */
export type ChatTranscriptMemoryChunk = Omit<ChatMemoryRecallExportChunk, "embedding" | "embeddingSpaceId"> & {
  /** Set on a chunk the chat imported from another chat. */
  sourceChatId?: string;
};

function getMemoryRecallChunkImportKey(
  chunk: Pick<ChatMemoryRecallExportChunk, "content" | "firstMessageAt" | "lastMessageAt">,
): string {
  return JSON.stringify([chunk.firstMessageAt, chunk.lastMessageAt, chunk.content]);
}

function readMemoryRecallImportPayload(
  body: unknown,
): { chunks: ChatMemoryRecallExportChunk[]; skipped: number; sourceChatId: string | null } | null {
  if (!isRecord(body) || body.type !== "marinara_memory_recall" || body.version !== 1) return null;
  const data = body.data;
  if (!isRecord(data) || !Array.isArray(data.chunks)) return null;
  const sourceChat = data.sourceChat;
  if (!isRecord(sourceChat) || typeof sourceChat.id !== "string" || sourceChat.id.trim().length === 0) {
    return null;
  }
  const sourceChatId = sourceChat.id.trim();

  const importedAt = new Date().toISOString();
  const chunks: ChatMemoryRecallExportChunk[] = [];
  for (const chunk of data.chunks) {
    const normalized = normalizeMemoryRecallImportChunk(chunk, importedAt);
    if (normalized) chunks.push(normalized);
  }
  return { chunks, skipped: data.chunks.length - chunks.length, sourceChatId };
}

export async function memoryRecallEmbeddingSource(db: DB, storage: ChatsStorage, chatId: string) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  const source = await resolveMemoryRecallEmbeddingSource(db, {
    chatMetadata: chat.metadata,
    connectionId: chat.connectionId,
  });
  return { ownSearch: !source && isLocalEmbedderAvailable(), model: source?.model ?? null };
}

export async function listChatMemoryChunks(db: DB, storage: ChatsStorage, chatId: string) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  const vectorizerAvailable = await isMemoryRecallVectorizerAvailable(db, {
    chatMetadata: chat.metadata,
    connectionId: chat.connectionId,
  });

  const chunks = await db
    .select({
      id: memoryChunks.id,
      chatId: memoryChunks.chatId,
      content: memoryChunks.content,
      embedding: memoryChunks.embedding,
      messageCount: memoryChunks.messageCount,
      firstMessageAt: memoryChunks.firstMessageAt,
      lastMessageAt: memoryChunks.lastMessageAt,
      createdAt: memoryChunks.createdAt,
    })
    .from(memoryChunks)
    .where(eq(memoryChunks.chatId, chatId))
    .orderBy(desc(memoryChunks.lastMessageAt));

  return chunks.map(
    ({ embedding, ...chunk }) =>
      ({
        ...chunk,
        hasEmbedding: !!embedding,
        embeddingStatus: embedding ? "vectorized" : vectorizerAvailable ? "pending" : "unavailable",
      }) satisfies ChatMemoryChunk,
  );
}

/** A chat's Memory recall chunks in story order, for its Memory recall export and its native chat file. */
export function listMemoryRecallChunks(db: DB, chatId: string) {
  return db
    .select({
      content: memoryChunks.content,
      embedding: memoryChunks.embedding,
      embeddingSpaceId: memoryChunks.embeddingSpaceId,
      messageCount: memoryChunks.messageCount,
      sourceChatId: memoryChunks.sourceChatId,
      firstMessageAt: memoryChunks.firstMessageAt,
      lastMessageAt: memoryChunks.lastMessageAt,
      createdAt: memoryChunks.createdAt,
    })
    .from(memoryChunks)
    .where(eq(memoryChunks.chatId, chatId))
    .orderBy(memoryChunks.firstMessageAt);
}

/** The Memory recall export of a chat, and the name its file is saved under. */
export async function exportChatMemoryRecall(db: DB, storage: ChatsStorage, chatId: string) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });

  const chunks = await listMemoryRecallChunks(db, chatId);

  const payload: ChatMemoryRecallExportPayload = {
    sourceChat: {
      id: chat.id,
      name: chat.name,
      mode: chat.mode,
      memoryCount: chunks.length,
    },
    chunks: chunks.map((chunk) => ({
      content: chunk.content,
      embedding: parseMemoryEmbedding(chunk.embedding),
      embeddingSpaceId: chunk.embeddingSpaceId,
      messageCount: chunk.messageCount,
      firstMessageAt: chunk.firstMessageAt,
      lastMessageAt: chunk.lastMessageAt,
      createdAt: chunk.createdAt,
    })),
  };
  const envelope: ExportEnvelope<ChatMemoryRecallExportPayload> = {
    type: "marinara_memory_recall",
    version: 1,
    exportedAt: new Date().toISOString(),
    data: payload,
  };

  return { envelope, filename: `${toSafeExportName(chat.name || "chat", "chat")}-memory-recall.marinara.json` };
}

export async function importChatMemoryRecall(
  db: DB,
  storage: ChatsStorage,
  chatId: string,
  body: unknown,
  query: { replace?: string },
) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });

  const parsed = readMemoryRecallImportPayload(body);
  if (!parsed) {
    logger.warn("[memory-recall] Rejected invalid import payload for chat %s", chatId);
    throw new ChatRequestError(400, { error: "Invalid memory recall export file" });
  }
  if (parsed.chunks.length === 0) {
    logger.warn("[memory-recall] Rejected import with no usable chunks for chat %s", chatId);
    throw new ChatRequestError(400, { error: "No usable memory chunks found in this export file" });
  }

  const replace = query.replace === "true";
  const importedSourceChatId = parsed.sourceChatId && parsed.sourceChatId !== chatId ? parsed.sourceChatId : null;
  const existingChunkIds = replace
    ? await db.select({ id: memoryChunks.id }).from(memoryChunks).where(eq(memoryChunks.chatId, chatId))
    : [];

  const existing = replace
    ? []
    : await db
        .select({
          content: memoryChunks.content,
          firstMessageAt: memoryChunks.firstMessageAt,
          lastMessageAt: memoryChunks.lastMessageAt,
        })
        .from(memoryChunks)
        .where(eq(memoryChunks.chatId, chatId));
  const existingKeys = new Set(existing.map(getMemoryRecallChunkImportKey));

  let skipped = parsed.skipped;
  const rowsToInsert: Array<typeof memoryChunks.$inferInsert> = [];
  for (const chunk of parsed.chunks) {
    const key = getMemoryRecallChunkImportKey(chunk);
    if (existingKeys.has(key)) {
      skipped++;
      continue;
    }

    rowsToInsert.push({
      id: newId(),
      chatId,
      content: chunk.content,
      embedding: chunk.embedding ? JSON.stringify(shortVector(chunk.embedding)) : null,
      embeddingSpaceId: chunk.embedding ? (chunk.embeddingSpaceId ?? null) : null,
      messageCount: chunk.messageCount,
      sourceChatId: importedSourceChatId,
      firstMessageAt: chunk.firstMessageAt,
      lastMessageAt: chunk.lastMessageAt,
      createdAt: chunk.createdAt,
    });
    existingKeys.add(key);
  }

  await insertMemoryChunks(db, rowsToInsert);

  if (replace && existingChunkIds.length > 0) {
    for (let i = 0; i < existingChunkIds.length; i += MEMORY_RECALL_IMPORT_BATCH_SIZE) {
      const ids = existingChunkIds.slice(i, i + MEMORY_RECALL_IMPORT_BATCH_SIZE).map((chunk) => chunk.id);
      await db.delete(memoryChunks).where(and(eq(memoryChunks.chatId, chatId), inArray(memoryChunks.id, ids)));
    }
  }

  const imported = rowsToInsert.length;
  logger.info(
    "[memory-recall] Imported %d memory chunks into chat %s (skipped %d, replaced=%s)",
    imported,
    chatId,
    skipped,
    replace,
  );

  return {
    imported,
    skipped,
    replaced: replace,
  } satisfies ChatMemoryRecallImportResult;
}

type StoredChat = NonNullable<Awaited<ReturnType<ChatsStorage["getById"]>>>;

/** What the chunker needs to know of a chat outside a reply: who wrote its messages, its embedder and its limit. */
async function memoryChunkingInputs(
  db: DB,
  chat: StoredChat,
): Promise<{
  nameMap: { userName: string; characterNames: Record<string, string> };
  options: ChunkAndEmbedMessagesOptions;
}> {
  const characterIds: string[] = Array.isArray(chat.characterIds)
    ? chat.characterIds
    : typeof chat.characterIds === "string"
      ? JSON.parse(chat.characterIds)
      : [];
  const charactersStore = createCharactersStorage(db);
  const characterNames: Record<string, string> = {};
  for (const characterId of characterIds) {
    const row = await charactersStore.getById(characterId);
    if (!row) continue;
    try {
      const data = JSON.parse(row.data as string) as { name?: unknown };
      characterNames[characterId] = typeof data.name === "string" && data.name.trim() ? data.name : "Character";
    } catch {
      characterNames[characterId] = "Character";
    }
  }

  const identity = await resolveChatUserIdentity(charactersStore, chat);
  const userName = identity?.name ?? "User";

  const embeddingSource = await resolveMemoryRecallEmbeddingSource(db, {
    chatMetadata: chat.metadata,
    connectionId: chat.connectionId,
  });
  const chatMeta = parseExtra(chat.metadata) as Record<string, unknown>;
  const contextMessageLimit = chatMeta.contextMessageLimit;
  return {
    nameMap: { userName, characterNames },
    options: {
      embeddingSource,
      readBehindMessageCount: steppedLimitFloor(contextMessageLimit, chatHistoryDropStep(chatMeta, chat.mode)),
    },
  };
}

export async function refreshChatMemoryRecall(db: DB, storage: ChatsStorage, chatId: string) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  resetMemoryRecallVectorizerCache();

  const { nameMap, options } = await memoryChunkingInputs(db, chat);
  const rebuilt = await rebuildMemoryChunks(db, chatId, nameMap, options);
  return { rebuilt };
}

/**
 * Whether something can read the memories of the chat as it is stored now: its Memory recall, or a custom agent of the
 * chat that is given recalled memories, which gets them with Memory recall off too.
 */
export async function chatMemoriesAreRead(db: DB, storage: ChatsStorage, chatId: string): Promise<boolean> {
  const chat = await storage.getById(chatId);
  if (!chat) return false;
  const chatMetadata = parseChatMetadata(chat.metadata);
  if (isMemoryRecallOn(chat.mode, chatMetadata)) return true;
  const active = Array.isArray(chatMetadata.activeAgentIds) ? chatMetadata.activeAgentIds : [];
  if (chatMetadata.enableAgents !== true || active.length === 0) return false;
  const importsEnabled = (await getCustomAgentImportPolicy(db)).enabled;
  return (await createAgentsStorage(db).list()).some((agent) => {
    if (!active.includes(agent.type)) return false;
    // A reply leaves these out too: agents that a multiplayer room blocks, removed ones, and imported ones while custom
    // imports are off.
    if (!roomAgentAllowed(agent.type, parseExtra(agent.settings)) || isAgentConfigDeleted(agent.settings)) return false;
    if (!importsEnabled && isExternallyImportedAgent(agent.type, agent.settings)) return false;
    const settings = resolveEffectiveAgentSettings({ agentType: agent.type, settings: agent.settings, chatMetadata });
    const isCustomAgent = !BUILT_IN_AGENTS.some((builtIn) => builtIn.id === agent.type);
    return (
      customAgentHasCapability(settings, "access_vectors") &&
      getAgentContextSources({ isCustomAgent, settings }).recalledMemories
    );
  });
}

const embedderIdentity = (source: ChunkAndEmbedMessagesOptions["embeddingSource"]) =>
  source?.cacheIdentity ?? source?.spaceId ?? null;

/** One chat at a time, so a settings profile applied to many chats does not embed them all at once. */
let catchUpQueue: Promise<void> = Promise.resolve();

/**
 * Call after a save that can turn a chat's Memory recall on. When it did, the messages written while it was off are
 * chunked and embedded in the background. A catch-up that is cut short (recall goes off again, the embedder fails, the
 * server stops) goes on after the chat's next reply.
 */
export function catchUpWhenMemoryRecallTurnsOn(
  db: DB,
  storage: ChatsStorage,
  chat: { id: string; mode: string },
  previousMeta: Record<string, unknown>,
  savedMeta: Record<string, unknown>,
): void {
  if (isMemoryRecallOn(chat.mode, previousMeta) || !isMemoryRecallOn(chat.mode, savedMeta)) return;
  catchUpQueue = catchUpQueue.then(async () => {
    // A new turn of the event loop, so the save is answered before the work starts.
    await new Promise((resolve) => setTimeout(resolve, 0));
    try {
      const current = await storage.getById(chat.id);
      if (!current || !isMemoryRecallOn(current.mode, parseChatMetadata(current.metadata))) return;
      const { nameMap, options } = await memoryChunkingInputs(db, current);
      if (!options.embeddingSource && !isLocalEmbedderAvailable()) return;
      const embedder = embedderIdentity(options.embeddingSource);
      await chunkAndEmbedMessages(db, chat.id, nameMap, {
        ...options,
        isWanted: async () => {
          const now = await storage.getById(chat.id);
          if (!now || !(await chatMemoriesAreRead(db, storage, chat.id))) return false;
          // When the person has picked another embedder since, the one picked before gets no more of the chat.
          return (
            embedder ===
            embedderIdentity(
              await resolveMemoryRecallEmbeddingSource(db, {
                chatMetadata: now.metadata,
                connectionId: now.connectionId,
              }),
            )
          );
        },
      });
    } catch (err) {
      logger.warn(err, "[memory-recall] Could not catch up chat %s; its next reply goes on", chat.id);
    }
  });
}

export async function clearChatMemoryRecall(db: DB, storage: ChatsStorage, chatId: string) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  await db.delete(memoryChunks).where(eq(memoryChunks.chatId, chatId));
}

export async function deleteChatMemoryChunk(db: DB, storage: ChatsStorage, chatId: string, memoryId: string) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  await db.delete(memoryChunks).where(and(eq(memoryChunks.chatId, chatId), eq(memoryChunks.id, memoryId)));
}
