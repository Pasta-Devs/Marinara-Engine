import { beginBackgroundWork } from "../background-work.js";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import {
  BUILTIN_EMBEDDING_CONNECTION_ID,
  LOCAL_SIDECAR_CONNECTION_ID,
  type LorebookEntry,
} from "@marinara-engine/shared";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { buildLorebookEntryEmbeddingText } from "./embeddings.js";
import { getLocalSidecarProvider, LOCAL_SIDECAR_MODEL } from "../llm/local-sidecar.js";
import { isEmbeddingVector } from "../llm/embedding-vector.js";
import {
  createMemoryRecallEmbeddingSpaceId,
  formatMemoryRecallEmbeddingTexts,
  readDefaultEmbeddingConnectionId,
  resolveDefaultEmbeddingSource,
  resolveMemoryRecallEmbeddingSource,
  resolvePseudoEmbeddingSource,
} from "../memory-recall-embedding.js";
import { localModels } from "../sidecar/local-models.js";

/** How many of a lorebook's entries hold vectors from a model other than the Embeddings default. Null when the lorebook is gone. */
export async function readLorebookVectorStatus(db: DB, lorebookId: string) {
  const storage = createLorebooksStorage(db);
  const lorebook = await storage.getById(lorebookId);
  if (!lorebook) return null;
  const defaultConnectionId = await readDefaultEmbeddingConnectionId(db);
  const defaultSource = defaultConnectionId ? await resolveDefaultEmbeddingSource(db) : null;
  if (!defaultConnectionId || !defaultSource?.spaceId) return { defaultSource: null, staleCount: 0 };
  const entries = (await storage.listEntries(lorebookId)) as Array<Record<string, unknown>>;
  const staleCount =
    (lorebook as Record<string, unknown>).excludeFromVectorization === true
      ? 0
      : entries.filter(
          (entry) =>
            entry.excludeFromVectorization !== true &&
            Array.isArray(entry.embedding) &&
            entry.embedding.length > 0 &&
            entry.embeddingSpaceId !== defaultSource.spaceId,
        ).length;
  return {
    defaultSource: { connectionId: defaultConnectionId, model: defaultSource.model ?? defaultSource.label },
    staleCount,
  };
}

export type LorebookVectorizeOutcome =
  | { ok: true; result: { vectorized: number; total: number; skipped: number } }
  | { ok: false; status: 400 | 404 | 409 | 502; error: string };

/** Embeds a lorebook's entries with the chosen connection's embedding source, all of them or only those missing a vector. */
export async function vectorizeLorebook(
  db: DB,
  lorebookId: string,
  body: { connectionId: string; onlyMissing?: boolean },
): Promise<LorebookVectorizeOutcome> {
  const storage = createLorebooksStorage(db);
  const useLocalSidecar = body.connectionId === LOCAL_SIDECAR_CONNECTION_ID;
  const useBuiltinEmbedding = body.connectionId === BUILTIN_EMBEDDING_CONNECTION_ID;

  const connStorage = createConnectionsStorage(db);
  const conn = useLocalSidecar || useBuiltinEmbedding ? null : await connStorage.getWithKey(body.connectionId);
  if (!useLocalSidecar && !useBuiltinEmbedding && !conn) {
    return { ok: false, status: 404, error: "Connection not found" };
  }
  // Resolve the source the way chat-time semantic matching does (Embedding Connection override
  // included), so stored entry vectors and query vectors land in the same embedding space.
  const remoteSource = useBuiltinEmbedding
    ? (resolvePseudoEmbeddingSource(BUILTIN_EMBEDDING_CONNECTION_ID, true) ?? null)
    : conn
      ? await resolveMemoryRecallEmbeddingSource(db, { activeConnection: conn }, true)
      : null;
  if (!useLocalSidecar && !remoteSource?.spaceId) {
    return {
      ok: false,
      status: 400,
      error: useBuiltinEmbedding
        ? "Download the built-in embedding model first (Connections, On this device)."
        : "No usable embedding source for this connection. Set an embedding model, or check its Embedding Connection.",
    };
  }

  const allEntries = await storage.listEntries(lorebookId);
  if (!allEntries.length) return { ok: true, result: { vectorized: 0, total: 0, skipped: 0 } };
  const lorebook = (await storage.getById(lorebookId)) as Record<string, unknown> | null;
  if (lorebook?.excludeFromVectorization === true) {
    return {
      ok: false,
      status: 409,
      error: "Enable Lorebook vectors and save the Lorebook before vectorizing its entries.",
    };
  }
  const vectorizableEntries = allEntries.filter(
    (entry) => !(entry as Record<string, unknown>).excludeFromVectorization,
  );
  if (vectorizableEntries.length === 0) {
    return {
      ok: false,
      status: 409,
      error: "Every entry is excluded from vectorization. Include at least one entry before vectorizing.",
    };
  }
  // #9960: a stored vector that is not a flat list of numbers (an earlier [[...]] from a URL without /v1) counts
  // as missing, so Vectorize missing entries replaces it.
  const entries = body.onlyMissing
    ? vectorizableEntries.filter((entry) => !isEmbeddingVector((entry as Record<string, unknown>).embedding))
    : vectorizableEntries;
  if (!entries.length)
    return { ok: true, result: { vectorized: 0, total: allEntries.length, skipped: allEntries.length } };

  const sidecarProfileModel = localModels.chat.getConfiguredModelRef() ?? LOCAL_SIDECAR_MODEL;
  const embeddingSpaceId =
    remoteSource?.spaceId ??
    createMemoryRecallEmbeddingSpaceId("sidecar", sidecarProfileModel, localModels.chat.getResolvedBackend());
  const embedDocuments = async (batchTexts: string[]): Promise<number[][]> => {
    if (!remoteSource) {
      return getLocalSidecarProvider().embed(
        formatMemoryRecallEmbeddingTexts(batchTexts, sidecarProfileModel, "document"),
        LOCAL_SIDECAR_MODEL,
      );
    }
    // The shared source formats the input profile itself, and throws the provider's error for the reply below.
    const embeddings = await remoteSource.embed(batchTexts, undefined, "document");
    if (!embeddings) {
      throw new Error(`Embedding request through ${remoteSource.label} failed. Check the server log for details.`);
    }
    return embeddings;
  };

  const texts = (entries as LorebookEntry[]).map(buildLorebookEntryEmbeddingText);
  const existingVectorEntries = body.onlyMissing
    ? (vectorizableEntries as Array<Record<string, unknown>>).filter((entry) => isEmbeddingVector(entry.embedding))
    : [];
  const existingEmbeddingDimension = Array.isArray(existingVectorEntries[0]?.embedding)
    ? existingVectorEntries[0].embedding.length
    : null;
  const hasUnknownEmbeddingSpace = existingVectorEntries.some(
    (entry) => typeof entry.embeddingSpaceId !== "string" || !entry.embeddingSpaceId.trim(),
  );
  const hasDifferentEmbeddingSpace = existingVectorEntries.some((entry) => entry.embeddingSpaceId !== embeddingSpaceId);
  if (hasUnknownEmbeddingSpace || hasDifferentEmbeddingSpace) {
    return {
      ok: false,
      status: 409,
      error:
        "The existing vectors use an unknown or different embedding provider, model, or input profile. Use Re-vectorize all entries before switching embedding sources.",
    };
  }

  // Keep requests small enough for local embedding providers.
  const BATCH_SIZE = 10;
  let vectorized = 0;
  const job = beginBackgroundWork({
    kind: "lorebook-vectors",
    label: typeof lorebook?.name === "string" ? lorebook.name : undefined,
    done: 0,
    total: texts.length,
  });
  try {
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
      const batchTexts = texts.slice(i, i + BATCH_SIZE);
      const batchEntries = entries.slice(i, i + BATCH_SIZE);
      let embeddings: number[][];
      try {
        embeddings = await embedDocuments(batchTexts);
      } catch (error) {
        logger.warn(error, "[lorebooks] Embedding batch failed");
        return {
          ok: false,
          status: 502,
          error: error instanceof Error ? error.message : "Lorebook embedding request failed",
        };
      }
      const usableEmbeddingCount = embeddings.filter(isEmbeddingVector).length;
      if (embeddings.length !== batchTexts.length || usableEmbeddingCount !== batchTexts.length) {
        return {
          ok: false,
          status: 502,
          error: `Lorebook embedding request returned ${usableEmbeddingCount}/${batchTexts.length} usable vectors.`,
        };
      }
      const batchEmbeddingDimension = embeddings.find((embedding) => embedding.length > 0)?.length ?? null;
      if (
        existingEmbeddingDimension &&
        batchEmbeddingDimension &&
        existingEmbeddingDimension !== batchEmbeddingDimension
      ) {
        return {
          ok: false,
          status: 409,
          error:
            "Embedding dimensions changed. Use Re-vectorize all entries instead of only missing entries before switching embedding models.",
        };
      }
      for (let j = 0; j < batchEntries.length; j++) {
        const entry = batchEntries[j] as Record<string, unknown>;
        if (embeddings[j]) {
          await storage.updateEntryEmbedding(entry.id as string, embeddings[j]!, embeddingSpaceId);
          vectorized++;
        }
      }
      job.update({ done: Math.min(texts.length, i + BATCH_SIZE) });
    }
  } finally {
    job.end();
  }

  return { ok: true, result: { vectorized, total: allEntries.length, skipped: allEntries.length - entries.length } };
}
