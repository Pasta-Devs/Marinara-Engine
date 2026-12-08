// ──────────────────────────────────────────────
// Shared storage health summary contract (/api/health -> AppBanner)
// ──────────────────────────────────────────────

export type StorageHealthStatus = "ok" | "degraded" | "error";

export interface StorageHealthSummary {
  status: StorageHealthStatus;
  lastFlushError: string | null;
  dirtyTableCount: number;
  quarantinedTables: string[];
}
