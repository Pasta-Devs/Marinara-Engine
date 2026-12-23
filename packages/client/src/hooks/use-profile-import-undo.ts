// The safety copy Undo Last Import and Delete Safety Copy act on, read by Backup & Restore and by the banner for an
// import that did not finish. Browsers without privileged access get 403 once and show nothing.
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api-client";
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

export function useProfileImportUndoOffer() {
  return useQuery<ProfileImportUndoOffer>({
    queryKey: backupKeys.importProfileUndo(),
    queryFn: () => api.get("/backup/import-profile/undo"),
    retry: false,
    refetchInterval: (query) => (query.state.data?.running ? 5_000 : false),
  });
}
