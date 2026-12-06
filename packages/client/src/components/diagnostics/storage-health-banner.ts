// ──────────────────────────────────────────────
// Pure storage-health banner state derivation (#10340)
// ──────────────────────────────────────────────

export type StorageHealthStatus = "ok" | "degraded" | "error";

export type StorageHealthInfo = {
  status: StorageHealthStatus;
  lastFlushError: string | null;
  dirtyTableCount: number;
  quarantinedTables: string[];
};

export type StorageBannerState =
  | {
      kind: "flush-error";
      id: "storage-flush-error";
      dismissible: false;
      error: string;
      dirtyTableCount: number;
      quarantinedTables: string[];
    }
  | {
      kind: "quarantined";
      id: string;
      dismissible: true;
      quarantinedTables: string[];
    };

/**
 * Decides whether the app-wide storage health banner should be shown from the
 * signed-in `/api/health` storage section.
 *
 * - An active disk flush error always wins and stays non-dismissible until a
 *   subsequent flush clears `lastFlushError`.
 * - Startup-quarantined tables show a critical banner keyed by the sorted
 *   table list so new quarantined tables surface even after dismissal.
 */
export function selectStorageBannerState(storage: StorageHealthInfo | null | undefined): StorageBannerState | null {
  if (!storage) return null;
  const error = typeof storage.lastFlushError === "string" ? storage.lastFlushError.trim() : "";
  const quarantinedTables = Array.isArray(storage.quarantinedTables)
    ? [
        ...new Set(
          storage.quarantinedTables.filter((name): name is string => typeof name === "string" && name.length > 0),
        ),
      ].sort()
    : [];

  if (error) {
    return {
      kind: "flush-error",
      id: "storage-flush-error",
      dismissible: false,
      error,
      dirtyTableCount: typeof storage.dirtyTableCount === "number" ? storage.dirtyTableCount : 0,
      quarantinedTables,
    };
  }

  if (quarantinedTables.length > 0) {
    return {
      kind: "quarantined",
      id: `storage-quarantined:${quarantinedTables.join(",")}`,
      dismissible: true,
      quarantinedTables,
    };
  }

  return null;
}
