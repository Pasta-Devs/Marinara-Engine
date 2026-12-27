import type { DB } from "../../db/connection.js";
import { and, eq, inArray } from "../../db/file-query.js";
import { chatSummaryEmbeddings, chats } from "../../db/schema/index.js";
import { isPackedVector, vectorNumbers } from "../../utils/packed-vector.js";
import { newId } from "../../utils/id-generator.js";
import { shortVector } from "../../utils/short-vector.js";

/**
 * Saved Chat Summary vectors (#10957). Rows are keyed by chat, embedding space and a hash of the exact embedded
 * text, so summary saves, edits and reorders need no hooks: a changed text simply has no row yet.
 */

/** A projected select surfaces the store's packed vector, an unprojected one the JSON text (#5592). */
function readVector(value: unknown): number[] | null {
  if (isPackedVector(value)) return vectorNumbers(value);
  if (typeof value !== "string" || !value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) &&
      parsed.length > 0 &&
      parsed.every((item) => typeof item === "number" && Number.isFinite(item))
      ? (parsed as number[])
      : null;
  } catch {
    return null;
  }
}

/** The chat's saved vectors in one embedding space, by text hash; only the asked-for hashes when given. */
export async function loadSummaryEmbeddings(
  db: DB,
  chatId: string,
  spaceId: string,
  textHashes?: Iterable<string>,
): Promise<Map<string, number[]>> {
  const wanted = textHashes ? new Set(textHashes) : null;
  const rows = await db
    .select({ textHash: chatSummaryEmbeddings.textHash, embedding: chatSummaryEmbeddings.embedding })
    .from(chatSummaryEmbeddings)
    .where(and(eq(chatSummaryEmbeddings.chatId, chatId), eq(chatSummaryEmbeddings.spaceId, spaceId)));
  const vectors = new Map<string, number[]>();
  for (const row of rows) {
    if (wanted && !wanted.has(row.textHash)) continue;
    const vector = readVector(row.embedding);
    if (vector) vectors.set(row.textHash, vector);
  }
  return vectors;
}

/** Save vectors by text hash, replacing any saved for the same text in the same space. */
export async function saveSummaryEmbeddings(
  db: DB,
  chatId: string,
  spaceId: string,
  vectors: ReadonlyMap<string, number[]>,
): Promise<void> {
  if (vectors.size === 0) return;
  const hashes = [...vectors.keys()];
  await db.transaction(async () => {
    // A chat deleted while its summaries were being embedded keeps no vectors: the insert doesn't check the parent.
    const [parent] = await db.select({ id: chats.id }).from(chats).where(eq(chats.id, chatId)).limit(1);
    if (!parent) return;
    await db
      .delete(chatSummaryEmbeddings)
      .where(
        and(
          eq(chatSummaryEmbeddings.chatId, chatId),
          eq(chatSummaryEmbeddings.spaceId, spaceId),
          inArray(chatSummaryEmbeddings.textHash, hashes),
        ),
      );
    await db.insert(chatSummaryEmbeddings).values(
      hashes.map((textHash) => ({
        id: newId(),
        chatId,
        textHash,
        spaceId,
        embedding: JSON.stringify(shortVector(vectors.get(textHash)!)),
      })),
    );
  });
}

/** Drop the chat's saved vectors other than these texts in this space. Resolves to the number dropped. */
export async function pruneSummaryEmbeddings(
  db: DB,
  chatId: string,
  spaceId: string,
  keepTextHashes: Iterable<string>,
): Promise<number> {
  const keep = new Set(keepTextHashes);
  const rows = await db
    .select({
      id: chatSummaryEmbeddings.id,
      textHash: chatSummaryEmbeddings.textHash,
      spaceId: chatSummaryEmbeddings.spaceId,
    })
    .from(chatSummaryEmbeddings)
    .where(eq(chatSummaryEmbeddings.chatId, chatId));
  const drop = rows.filter((row) => row.spaceId !== spaceId || !keep.has(row.textHash)).map((row) => row.id);
  if (drop.length > 0) await db.delete(chatSummaryEmbeddings).where(inArray(chatSummaryEmbeddings.id, drop));
  return drop.length;
}
