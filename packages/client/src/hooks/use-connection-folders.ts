// React Query: Connection Folder hooks — the user's own folders for Models, shown when the Connections list and
// quick picker group by folder. A Model sits in one folder (its `folderId`) or in none.
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  ConnectionFolder,
  CreateConnectionFolderInput,
  MoveConnectionAccountToFolderInput,
  MoveConnectionToFolderInput,
  ReorderConnectionsInFolderInput,
  ReorderFoldersInput,
  UpdateFolderInput,
} from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { connectionKeys } from "./use-connections";
import { connectionAccountKeys } from "./use-connection-accounts";
import { commitFolderParent, withPendingParents, type PendingFolderMove } from "../lib/folder-tree";

export const connectionFolderKeys = {
  all: ["connection-folders"] as const,
  list: () => [...connectionFolderKeys.all, "list"] as const,
};

/** Mutation key of connection folder updates, so useConnectionFolders can show a move while it is saving (#10402). */
const connectionFolderUpdateKey = ["connection-folder-update"] as const;

export function useConnectionFolders() {
  const pending = useMutationState({
    filters: { mutationKey: connectionFolderUpdateKey, status: "pending" },
    select: (mutation) => mutation.state.variables as PendingFolderMove,
  });
  return useQuery({
    queryKey: connectionFolderKeys.list(),
    queryFn: () => api.get<ConnectionFolder[]>("/connection-folders"),
    select: (folders) => withPendingParents(folders, pending),
    staleTime: 2 * 60_000,
  });
}

export function useCreateConnectionFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateConnectionFolderInput) => api.post<ConnectionFolder>("/connection-folders", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: connectionFolderKeys.list() }),
  });
}

export function useUpdateConnectionFolder() {
  const qc = useQueryClient();
  return useMutation({
    // One at a time, so quick successive moves (#10402) are saved in the order they were made.
    scope: { id: "connection-folder-update" },
    mutationFn: ({ id, ...data }: UpdateFolderInput & { id: string }) =>
      api.patch<ConnectionFolder>(`/connection-folders/${id}`, data),
    mutationKey: connectionFolderUpdateKey,
    onSuccess: async (_folder, input) => {
      await commitFolderParent(qc, connectionFolderKeys.list(), input);
      return qc.invalidateQueries({ queryKey: connectionFolderKeys.list() });
    },
  });
}

/** The server moves the folder's Models and account cards to its parent before it deletes the folder. */
export function useDeleteConnectionFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/connection-folders/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: connectionFolderKeys.list() });
      qc.invalidateQueries({ queryKey: connectionKeys.list() });
      qc.invalidateQueries({ queryKey: connectionAccountKeys.list() });
    },
  });
}

export function useMoveConnectionToFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: MoveConnectionToFolderInput) => api.post("/connection-folders/move-connection", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: connectionKeys.list() }),
  });
}

/** Moves an account card and its Models into a folder (#10799); an account without Models moves too. */
const accountMoveKey = ["connection-account-move"] as const;

/**
 * Whether a move of this account is still running, from any caller (the Folder menu or a drag): read when deciding,
 * so a choice of the folder the cache still shows queues a move back instead of being dropped. Other accounts' moves
 * don't count.
 */
export function useAccountMovePending() {
  const qc = useQueryClient();
  return (accountId: string) =>
    qc.isMutating({
      mutationKey: accountMoveKey,
      predicate: (mutation) =>
        (mutation.state.variables as MoveConnectionAccountToFolderInput | undefined)?.accountId === accountId,
    }) > 0;
}

export function useMoveConnectionAccountToFolder() {
  const qc = useQueryClient();
  return useMutation({
    // A second drop waits for the first move to settle, so the last one wins.
    scope: { id: "connection-account-move" },
    mutationKey: accountMoveKey,
    mutationFn: (data: MoveConnectionAccountToFolderInput) => api.post("/connection-folders/move-account", data),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: connectionKeys.list() }),
        qc.invalidateQueries({ queryKey: connectionAccountKeys.list() }),
      ]),
  });
}

export function useReorderConnectionFolders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderedIds: ReorderFoldersInput["orderedIds"]) =>
      api.post("/connection-folders/reorder", { orderedIds } satisfies ReorderFoldersInput),
    onSuccess: () => qc.invalidateQueries({ queryKey: connectionFolderKeys.list() }),
  });
}

export function useReorderConnections() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: ReorderConnectionsInFolderInput) => api.post("/connection-folders/reorder-connections", data),
    // A reorder can pin an older account card to its folder (#10799), so the accounts refresh too.
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: connectionKeys.list() }),
        qc.invalidateQueries({ queryKey: connectionAccountKeys.list() }),
      ]),
  });
}
