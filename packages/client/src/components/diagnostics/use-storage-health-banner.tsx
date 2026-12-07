// ──────────────────────────────────────────────
// Diagnostic: disk save failure and quarantined-table banner (#10340)
// ──────────────────────────────────────────────
// Reads the signed-in /api/health storage section (reusing the shared ["health"]
// query) so failed disk writes (for example ENOSPC on a full disk) and
// startup-quarantined tables warn the user immediately instead of failing only
// in the server log.
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api, isRequestTimeoutError, requestTimeoutSignal } from "../../lib/api-client";
import { executeStateNavigation } from "../../lib/state-navigation";
import type { AppBannerCandidate } from "../ui/AppBanner";
import { selectStorageBannerState, type StorageHealthInfo } from "./storage-health-banner";

const STORAGE_HEALTH_POLL_MS = 30_000;
const STORAGE_HEALTH_TIMEOUT_MS = 10_000;

type HealthWithStorage = {
  storage?: StorageHealthInfo | null;
};

export function useStorageHealthBanner(): AppBannerCandidate | null {
  const { t, i18n } = useTranslation();
  const { data, refetch } = useQuery<HealthWithStorage>({
    queryKey: ["health"],
    queryFn: ({ signal }) => api.get("/health", { signal: requestTimeoutSignal(STORAGE_HEALTH_TIMEOUT_MS, signal) }),
    staleTime: 25_000,
    refetchInterval: STORAGE_HEALTH_POLL_MS,
    refetchIntervalInBackground: false,
    retry: (failureCount, error) => !isRequestTimeoutError(error) && failureCount < 1,
  });

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void refetch();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [refetch]);

  const state = selectStorageBannerState(data?.storage);
  if (!state) return null;

  const formatTables = (tables: string[]) => new Intl.ListFormat(i18n.language).format(tables);
  const openBackups = (
    <button
      type="button"
      onClick={() => executeStateNavigation({ kind: "settings", tab: "advanced", sectionId: "backup-export" })}
      className="min-h-11 shrink-0 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
    >
      {t("ui.diagnostics.storageHealthBanner.openBackups")}
    </button>
  );

  if (state.kind === "flush-error") {
    return {
      id: state.id,
      severity: "critical",
      dismissible: false,
      title: t("ui.diagnostics.storageHealthBanner.flushTitle"),
      body: t("ui.diagnostics.storageHealthBanner.flushBody"),
      details: (
        <div className="space-y-1">
          <p className="font-mono break-words">{state.error}</p>
          {state.quarantinedTables.length > 0 && (
            <p>
              {t("ui.diagnostics.storageHealthBanner.quarantinedSummary", {
                tables: formatTables(state.quarantinedTables),
              })}
            </p>
          )}
        </div>
      ),
      actions: openBackups,
    };
  }

  const tables = formatTables(state.quarantinedTables);
  return {
    id: state.id,
    severity: "critical",
    dismissible: true,
    title: t("ui.diagnostics.storageHealthBanner.quarantinedTitle"),
    body: t("ui.diagnostics.storageHealthBanner.quarantinedBody", { tables }),
    details: (
      <p className="font-mono break-words">{t("ui.diagnostics.storageHealthBanner.quarantinedSummary", { tables })}</p>
    ),
    actions: openBackups,
  };
}
