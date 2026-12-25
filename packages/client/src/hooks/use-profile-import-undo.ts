// The safety copy Undo Last Import and Delete Safety Copy act on, read by Backup & Restore and by the banner for an
// import that did not finish. Browsers without privileged access get 403 once and show nothing.
import { queryOptions, QueryObserver, useQuery, type QueryClient } from "@tanstack/react-query";
import { api, requestTimeoutSignal } from "../lib/api-client";
import { backupKeys } from "../lib/query-keys";

export type ProfileImportUndoOffer = {
  /** Whether Undo Last Import can run; a copy without it can still be deleted. */
  available: boolean;
  savedAt?: string;
  /** The copy's name. Undo and Delete send it back, so they act on the copy the person confirmed. */
  copy?: string;
  /** An import or undo stopped midway, so some items may be replaced and others not. */
  unfinished?: boolean;
  /** An import, undo or delete is running on the server, perhaps one this page lost the connection to. */
  running?: boolean;
};

const ASK_AGAIN_MS = 5_000;
/** Asks in a row without an answer before the Engine counts as unreachable: a phone's network needs a while to return. */
const UNANSWERED_ASKS = 4;

const profileImportUndoOffer = queryOptions({
  queryKey: backupKeys.importProfileUndo(),
  // An import waits for this answer before it is sent, so an ask always ends. An Engine that imports can be slow.
  queryFn: () =>
    api.get<ProfileImportUndoOffer>("/backup/import-profile/undo", { signal: requestTimeoutSignal(30_000) }),
  retry: false,
  // The Engine may run on this device, where it answers without a network.
  networkMode: "always",
});

export function useProfileImportUndoOffer() {
  return useQuery({
    ...profileImportUndoOffer,
    refetchInterval: (query) => (query.state.data?.running ? ASK_AGAIN_MS : false),
  });
}

/** What the Engine offers right now, to compare with once an import or undo has ended. Null when it does not say. */
export function askProfileImportUndoOffer(qc: QueryClient): Promise<ProfileImportUndoOffer | null> {
  return qc.fetchQuery({ ...profileImportUndoOffer, staleTime: 0 }).catch(() => null);
}

/**
 * Asks now, and again until no import or undo runs; a hidden page waits until it is shown. Null when the Engine can't be
 * reached.
 */
function askUntilNothingRuns(qc: QueryClient): Promise<ProfileImportUndoOffer | null> {
  return new Promise((resolve) => {
    let unanswered = 0;
    const observer = new QueryObserver(qc, { ...profileImportUndoOffer, staleTime: 0, refetchInterval: ASK_AGAIN_MS });
    const stop = observer.subscribe(({ fetchStatus, isError, data }) => {
      if (fetchStatus !== "idle") return;
      unanswered = isError ? unanswered + 1 : 0;
      if (isError ? unanswered < UNANSWERED_ASKS : data?.running) return;
      stop();
      resolve(isError ? null : (data ?? null));
    });
  });
}

/**
 * What became of an import or undo whose connection broke before its answer came. The Engine goes on without the page,
 * so it is asked once nothing runs any more. `before` is what it offered just before the start: an import that finished
 * left a new safety copy, and an undo used its copy up. Without a `before` nothing can be compared, so it stays unknown.
 */
export async function findLostProfileImport(
  qc: QueryClient,
  before: ProfileImportUndoOffer | null,
  undo: boolean,
): Promise<"finished" | "failed" | "unknown"> {
  const now = await askUntilNothingRuns(qc);
  // An import that already ran back then leaves its own new copy.
  if (!now || !before || before.running) return "unknown";
  // The undo's record goes when it commits, its copy just after. A copy that could not be deleted stays without one.
  if (undo && now.copy === before.copy && !now.available) return "unknown";
  const finished = undo
    ? // Copies sort by time. A newer one is from another import since, and an older one is offered once this one is gone.
      (now.copy ?? "") < (before.copy ?? "")
    : now.available && !now.unfinished && now.copy !== before.copy;
  return finished ? "finished" : "failed";
}
