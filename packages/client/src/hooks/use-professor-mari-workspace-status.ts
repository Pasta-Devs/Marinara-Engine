import { useQuery } from "@tanstack/react-query";
import type { MariWorkspaceStatus } from "@marinara-engine/shared";
import { api, ApiError, requestTimeoutSignal } from "../lib/api-client";

export const professorMariWorkspaceStatusKeys = {
  all: ["professor-mari", "workspace", "status"] as const,
};

export const PROFESSOR_MARI_STATUS_DIALOG_INTERVAL_MS = 5_000;

/**
 * The omnibar dialog polls quickly while it is open and Mari is working. The always-mounted host
 * keeps a slow heartbeat on the same query key so work that finishes after a
 * close is still noticed — React Query shares one query between both, and the
 * shorter interval wins whenever the dialog is up.
 */
/**
 * The open dialog's check while Mari is idle. Every 5 s it was a request and a redraw of the whole omnibar for
 * nothing; a run she starts speeds it up again (below), and so does a run started from the omnibar itself.
 */
const PROFESSOR_MARI_STATUS_DIALOG_IDLE_INTERVAL_MS = 15_000;

export function useProfessorMariWorkspaceStatus(options?: { intervalMs?: number }) {
  const intervalMs = options?.intervalMs ?? PROFESSOR_MARI_STATUS_DIALOG_IDLE_INTERVAL_MS;
  return useQuery({
    queryKey: professorMariWorkspaceStatusKeys.all,
    queryFn: ({ signal }) =>
      api.get<MariWorkspaceStatus>("/professor-mari/workspace/status", {
        // A stalled request would otherwise keep every later poll waiting on it.
        signal: requestTimeoutSignal(10_000, signal),
      }),
    staleTime: 2_000,
    // Stop for a disabled workspace or a client that cannot access the route.
    // Transient network/server failures must keep the heartbeat alive or a
    // background run can finish without the UI ever noticing.
    refetchInterval: (query) => {
      if (query.state.data?.enabled === false) return false;
      const error = query.state.error;
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return false;
      // While she works the slow heartbeat speeds up, so the top-bar pill sees her finish promptly.
      // #10138: Stop clears `active` at once, but the run stays "running" until it unwinds; keep the fast pace.
      const working = query.state.data?.active || query.state.data?.latestRun?.outcome === "running";
      return working ? Math.min(intervalMs, PROFESSOR_MARI_STATUS_DIALOG_INTERVAL_MS) : intervalMs;
    },
    retry: false,
  });
}
