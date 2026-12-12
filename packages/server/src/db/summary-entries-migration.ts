import type { DB } from "./connection.js";
import { chats } from "./schema/index.js";
import { logger } from "../lib/logger.js";
import { createChatsStorage } from "../services/storage/chats.storage.js";

/**
 * Move summary entries still kept in a chat's metadata into `chat_summary_entries` (#10629).
 *
 * Runs at every startup, not once: an older build writes entries back into the metadata after a downgrade, and the
 * next upgrade has to move those too. A chat row without the key costs one string search. A chat with it gets the
 * empty metadata write that moves the key into rows (merged with rows already there, by entry id), which loads that
 * chat's records once.
 */
export async function moveSummaryEntriesOutOfChatRows(db: DB) {
  const started = performance.now();
  const storage = createChatsStorage(db);
  const rows = await db.select({ id: chats.id, metadata: chats.metadata }).from(chats);
  let moved = 0;
  let failed = 0;
  for (const row of rows) {
    if (typeof row.metadata !== "string" || !row.metadata.includes('"summaryEntries"')) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(row.metadata);
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== "object" || !Object.hasOwn(parsed, "summaryEntries")) continue;
    try {
      await storage.patchMetadata(row.id, {}, { touchUpdatedAt: false });
      moved += 1;
    } catch (error) {
      failed += 1;
      logger.warn(
        error,
        "[summary-entries] Could not move the summary entries of chat %s; retrying next startup",
        row.id,
      );
    }
  }
  if (moved || failed) {
    logger.info(
      { moved, failed, ms: Math.round(performance.now() - started) },
      "[summary-entries] Moved chat summary entries out of chat metadata",
    );
  }
  return { moved, failed };
}
