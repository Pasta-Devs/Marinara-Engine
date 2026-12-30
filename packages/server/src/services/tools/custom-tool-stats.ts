// Custom tools: usage statistics
// Counts each custom tool's calls and failures, from chats and agents alike, and keeps its newest failures. The tool
// executor reports every call; counts wait in memory and are written in a batch (features/usage-stats-queue.ts).
import { isJsonRecord, type CustomToolFailure, type CustomToolStats } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { eq, inArray } from "../../db/file-query.js";
import { customTools, customToolStats } from "../../db/schema/index.js";
import { isFeatureEnabled } from "../features/feature-settings.js";
import { createUsageStatsQueue } from "../features/usage-stats-queue.js";
import { clipText } from "../game/game-setup-blueprint.js";

const FAILURES_KEPT = 5;
const MAX_ARGUMENTS_LENGTH = 1_000;

/** One finished call of a custom tool; `failure` says why it failed, what the model sent and what the script wrote. */
export interface CustomToolCall {
  toolId: string;
  failure?: Omit<CustomToolFailure, "at">;
  at?: string;
}

type PendingCalls = Omit<CustomToolStats, "toolId" | "lastCalledAt"> & { lastCalledAt: string };

const queue = createUsageStatsQueue<PendingCalls>("custom-tool-stats", writeBatch);

/** Write every queued call now. */
export const flushCustomToolStats = queue.flush;

/** Note one call of a custom tool. Never throws; the write happens later in a batch. */
export function recordCustomToolCall(db: DB, { toolId, failure, at = new Date().toISOString() }: CustomToolCall): void {
  queue.record(db, (pending) => {
    const current = pending.get(toolId);
    const newest = failure ? [{ at, ...failure, arguments: clipText(failure.arguments, MAX_ARGUMENTS_LENGTH) }] : [];
    pending.set(toolId, {
      calls: (current?.calls ?? 0) + 1,
      failures: (current?.failures ?? 0) + newest.length,
      lastCalledAt: at,
      recentFailures: [...newest, ...(current?.recentFailures ?? [])].slice(0, FAILURES_KEPT),
    });
  });
}

/** The stored failures. A row can come from an imported profile, so anything that is not a failure is dropped. */
function parseFailures(stored: string): CustomToolFailure[] {
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (failure): failure is CustomToolFailure & Record<string, unknown> =>
          isJsonRecord(failure) &&
          typeof failure.at === "string" &&
          typeof failure.error === "string" &&
          typeof failure.arguments === "string" &&
          ["undefined", "string"].includes(typeof failure.console),
      )
      .slice(0, FAILURES_KEPT);
  } catch {
    return [];
  }
}

async function writeBatch(db: DB, batch: Map<string, PendingCalls>) {
  const ids = [...batch.keys()];
  await db.transaction(async (tx) => {
    // A tool deleted since its call has nothing left to count.
    const tools = await tx.select({ id: customTools.id }).from(customTools).where(inArray(customTools.id, ids));
    const rows = await tx.select().from(customToolStats).where(inArray(customToolStats.toolId, ids));
    const rowsById = new Map(rows.map((row) => [row.toolId, row]));
    for (const { id: toolId } of tools) {
      const added = batch.get(toolId)!;
      const row = rowsById.get(toolId);
      const values = {
        calls: (row?.calls ?? 0) + added.calls,
        failures: (row?.failures ?? 0) + added.failures,
        lastCalledAt: added.lastCalledAt,
        recentFailures: JSON.stringify(
          [...added.recentFailures, ...parseFailures(row?.recentFailures ?? "[]")].slice(0, FAILURES_KEPT),
        ),
      };
      if (row) await tx.update(customToolStats).set(values).where(eq(customToolStats.toolId, toolId));
      else await tx.insert(customToolStats).values({ toolId, ...values });
    }
  });
}

/** The statistics of every tool that was called (the others are simply absent), or none while the switch is off. */
export async function listCustomToolStats(db: DB): Promise<CustomToolStats[]> {
  if (!isFeatureEnabled("usageAndActivationStats")) return [];
  // The editor can open right after a call, before its count is written.
  await flushCustomToolStats(db);
  const rows = await db.select().from(customToolStats);
  return rows.map((row) => ({ ...row, recentFailures: parseFailures(row.recentFailures) }));
}

/** Start a tool's statistics over, calls that still wait in memory included. */
export async function clearCustomToolStats(db: DB, toolId: string): Promise<void> {
  await flushCustomToolStats(db);
  await db.delete(customToolStats).where(eq(customToolStats.toolId, toolId));
}
