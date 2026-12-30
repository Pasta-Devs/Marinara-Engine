// The queue behind the "usageAndActivationStats" switch: lorebook entries and custom tools count in memory and write
// in one batch a moment later. Counting is best-effort by design: every failure is logged and swallowed, so it can
// never slow down or fail a generation.
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { isFeatureEnabled } from "./feature-settings.js";

const FLUSH_DELAY_MS = 2_000;

/** `write` saves what waits for each id. `label` names the counts in the log. */
export function createUsageStatsQueue<T>(label: string, write: (db: DB, batch: Map<string, T>) => Promise<void>) {
  let pending = new Map<string, T>();
  let pendingDb: DB | null = null;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  let flushChain: Promise<void> = Promise.resolve();

  /**
   * Write everything queued in one transaction. Safe to call at any time;
   * concurrent calls run one after another. Resolves even when the write fails.
   * ponytail: counts queued in the last FLUSH_DELAY_MS are lost on a hard exit.
   */
  function flush(db?: DB): Promise<void> {
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
    flushChain = flushChain.then(async () => {
      const target = db ?? pendingDb;
      if (!target || pending.size === 0) return;
      const batch = pending;
      pending = new Map();
      if (!isFeatureEnabled("usageAndActivationStats")) return;
      try {
        await write(target, batch);
      } catch (err) {
        logger.warn(err, "[%s] Failed to write %d stat(s); counts dropped", label, batch.size);
      }
    });
    return flushChain;
  }

  /** Let `count` add to what waits for each id. Synchronous, and never throws; the write happens later. */
  function record(db: DB, count: (pending: Map<string, T>) => void): void {
    if (!isFeatureEnabled("usageAndActivationStats")) return;
    try {
      count(pending);
      if (pending.size === 0) return;
      pendingDb = db;
      if (!flushTimer) {
        flushTimer = setTimeout(() => {
          flushTimer = null;
          void flush();
        }, FLUSH_DELAY_MS);
        flushTimer.unref?.();
      }
    } catch (err) {
      logger.debug(err, "[%s] Failed to queue stats", label);
    }
  }

  return { record, flush };
}
