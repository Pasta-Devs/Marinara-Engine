// ──────────────────────────────────────────────
// React Query: Chat Folder hooks
// ──────────────────────────────────────────────
import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import type {
  ChatFolder,
  CreateChatFolderInput,
  MoveChatToFolderInput,
  ReorderFoldersInput,
  UpdateFolderInput,
} from "@marinara-engine/shared";
import { chatKeys } from "./use-chats";
import { commitFolderParent, withPendingParents, type PendingFolderMove } from "../lib/folder-tree";

export const folderKeys = {
  all: ["chat-folders"] as const,
  list: () => [...folderKeys.all, "list"] as const,
};

/** Mutation key of chat folder updates, so useChatFolders can show a move while it is saving (#10402). */
const chatFolderUpdateKey = ["chat-folder-update"] as const;

export function useChatFolders() {
  const pending = useMutationState({
    filters: { mutationKey: chatFolderUpdateKey, status: "pending" },
    select: (mutation) => mutation.state.variables as PendingFolderMove,
  });
  return useQuery({
    queryKey: folderKeys.list(),
    queryFn: () => api.get<ChatFolder[]>("/chat-folders"),
    select: (folders) => withPendingParents(folders, pending),
    placeholderData: (previousData) => previousData,
    staleTime: 2 * 60_000,
  });
}

export function useCreateFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateChatFolderInput) => api.post<ChatFolder>("/chat-folders", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: folderKeys.list() }),
  });
}

export function useUpdateFolder() {
  const qc = useQueryClient();
  return useMutation({
    // One at a time, so quick successive moves (#10402) are saved in the order they were made.
    scope: { id: "chat-folder-update" },
    mutationFn: ({ id, ...data }: UpdateFolderInput & { id: string }) =>
      api.patch<ChatFolder>(`/chat-folders/${id}`, data),
    mutationKey: chatFolderUpdateKey,
    onSuccess: async (_folder, input) => {
      await commitFolderParent(qc, folderKeys.list(), input);
      return qc.invalidateQueries({ queryKey: folderKeys.list() });
    },
  });
}

export function useDeleteFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/chat-folders/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: folderKeys.list() });
      qc.invalidateQueries({ queryKey: chatKeys.list() });
    },
  });
}

export function useReorderFolders() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderedIds: ReorderFoldersInput["orderedIds"]) =>
      api.post("/chat-folders/reorder", { orderedIds } satisfies ReorderFoldersInput),
    onSuccess: () => qc.invalidateQueries({ queryKey: folderKeys.list() }),
  });
}

export function useMoveChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: MoveChatToFolderInput) => api.post("/chat-folders/move-chat", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: chatKeys.list() }),
  });
}
