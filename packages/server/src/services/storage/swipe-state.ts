// ──────────────────────────────────────────────
// Per-swipe state: rows keyed by (message, swipe)
// ──────────────────────────────────────────────
import { and, eq, gt, isNull, or } from "../../db/file-query.js";
import type { DB } from "../../db/connection.js";
import {
  agentRuns,
  gameDicePools,
  gameEngineState,
  gameStateSnapshots,
  gameTurnStoryboards,
  spatialContextSnapshots,
} from "../../db/schema/index.js";

/**
 * Tables that keep rows per telling of a reply, keyed by `messageId` + `swipeIndex` (#10178). Deleting a swipe deletes
 * its rows here and moves the rows of later swipes down one, so each row stays with the telling it was made for.
 * A new table with a `swipeIndex` column goes here, or in `SWIPE_INDEX_EXEMPT_TABLES` with the reason; the swipe-state
 * regression fails until it is in one of them.
 */
export const SWIPE_KEYED_TABLES = [
  gameStateSnapshots,
  spatialContextSnapshots,
  gameEngineState,
  // A dice-pool row left behind would answer the next regenerate of this message.
  gameDicePools,
  // Saved agent runs: `getPreviousOutput` reads the run of the swipe on screen (#10179).
  agentRuns,
  // Keyframes go with their storyboard by the store's cascade (#10179).
  gameTurnStoryboards,
] as const;

/** Tables with a `swipeIndex` column that must not follow swipe deletes, by table name, with the reason. */
export const SWIPE_INDEX_EXEMPT_TABLES: Readonly<Record<string, string>> = {};

type SwipeKeyedTable = (typeof SWIPE_KEYED_TABLES)[number];

/** Drop the rows saved for swipe `index` of a message and move the later swipes' rows down one. */
export async function removeSwipeKeyedRows(db: DB, chatId: string, messageId: string, index: number) {
  for (const table of SWIPE_KEYED_TABLES as readonly SwipeKeyedTable[]) {
    // Every table in the list has these four columns; one table type lets a single loop serve them all.
    const t = table as typeof gameStateSnapshots;
    const ofMessage = and(eq(t.chatId, chatId), eq(t.messageId, messageId));
    // A row with no swipe number (a legacy agent run) belongs to the first telling, so it goes with swipe 0.
    const removed = index === 0 ? or(eq(t.swipeIndex, 0), isNull(t.swipeIndex)) : eq(t.swipeIndex, index);
    await db.delete(t).where(and(ofMessage, removed));
    const later = await db
      .select()
      .from(t)
      .where(and(ofMessage, gt(t.swipeIndex, index)))
      // Lowest first, so each row moves into the number the one before it just left.
      .orderBy(t.swipeIndex);
    for (const row of later) {
      await db
        .update(t)
        .set({ swipeIndex: row.swipeIndex - 1 })
        .where(and(eq(t.chatId, chatId), eq(t.id, row.id)));
    }
  }
}
