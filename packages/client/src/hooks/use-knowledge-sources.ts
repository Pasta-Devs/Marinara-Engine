// ──────────────────────────────────────────────
// React Query: Knowledge Source file hooks
// ──────────────────────────────────────────────
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api-client";

export interface KnowledgeSource {
  id: string;
  originalName: string;
  filename: string;
  size: number;
  uploadedAt: string;
}

const ksKeys = {
  all: ["knowledge-sources"] as const,
  list: () => [...ksKeys.all, "list"] as const,
};

export function useKnowledgeSources() {
  return useQuery({
    queryKey: ksKeys.list(),
    queryFn: () => api.get<KnowledgeSource[]>("/knowledge-sources"),
    staleTime: 60_000,
  });
}

export function useUploadKnowledgeSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return api.upload<KnowledgeSource>("/knowledge-sources/upload", form);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ksKeys.all });
    },
  });
}

export function useDeleteKnowledgeSource() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/knowledge-sources/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ksKeys.all });
    },
  });
}

/** How far "Search files by page" has got with a file. */
export type KnowledgePageStatus =
  | { state: "ready"; pages: number; pictures: boolean }
  | { state: "indexing"; done: number; total: number }
  | { state: "none" };

export interface KnowledgePagesStatus {
  /** The Embeddings model reads pictures, so PDF pages are found by what they show as well. */
  readsPictures: boolean;
  files: Record<string, KnowledgePageStatus>;
}

/** Files this page asked the server to get ready, so a file that cannot be read is not asked for again and again. */
const preparedPageFiles = new Set<string>();

/**
 * Page search status of these files. Asks the server once to get a file ready, then polls while any is in progress.
 */
export function useKnowledgePageStatus(ids: string[], enabled: boolean) {
  const key = [...ids].sort().join(",");
  return useQuery({
    queryKey: [...ksKeys.all, "pages", key],
    enabled: enabled && ids.length > 0,
    queryFn: async () => {
      const status = await api.get<KnowledgePagesStatus>(`/knowledge-sources/pages?ids=${encodeURIComponent(key)}`);
      const waiting = Object.entries(status.files)
        .filter(([id, file]) => file.state === "none" && !preparedPageFiles.has(id))
        .map(([id]) => id);
      if (waiting.length > 0) {
        for (const id of waiting) preparedPageFiles.add(id);
        await api.post("/knowledge-sources/pages/prepare", { ids: waiting });
        for (const id of waiting) status.files[id] = { state: "indexing", done: 0, total: 0 };
      }
      return status;
    },
    refetchInterval: (query) =>
      Object.values(query.state.data?.files ?? {}).some((file) => file.state === "indexing") ? 3_000 : false,
  });
}
