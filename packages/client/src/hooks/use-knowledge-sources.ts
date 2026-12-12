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

/** Page search status of files; invalidated when the Embeddings model changes, since readiness is per model. */
export const knowledgePageStatusKey = [...ksKeys.all, "pages"] as const;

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
  /** The embedding space the files are prepared for. */
  space: string;
  files: Record<string, KnowledgePageStatus>;
}

/**
 * The server was asked to get these files ready: how many times, and when last. A file that could not be read is
 * asked for again after a wait that doubles (30 s, 1 min, 2 min, 4 min), then once an hour; a file that got ready
 * is forgotten. Counted per embedding space, so a change of Embeddings model starts the count again.
 */
const pagePrepareTries = new Map<string, { tries: number; at: number }>();
const PAGE_PREPARE_MAX_TRIES = 5;
const PAGE_PREPARE_FIRST_WAIT_MS = 30_000;
/** The server keeps a file whose page pictures failed for an hour before it reads them again (file-pages.ts). */
const PAGE_PREPARE_LATE_WAIT_MS = 60 * 60_000;

const prepareKey = (space: string, id: string) => `${space}\n${id}`;

function mayAskToPrepare(key: string, now: number) {
  const tried = pagePrepareTries.get(key);
  if (!tried) return true;
  const wait =
    tried.tries >= PAGE_PREPARE_MAX_TRIES
      ? PAGE_PREPARE_LATE_WAIT_MS
      : PAGE_PREPARE_FIRST_WAIT_MS * 2 ** (tried.tries - 1);
  return now - tried.at >= wait;
}

/**
 * Page search status of these files. Asks the server to get a file ready, then polls while any is in progress.
 */
export function useKnowledgePageStatus(ids: string[], enabled: boolean) {
  const key = [...ids].sort().join(",");
  return useQuery({
    queryKey: [...knowledgePageStatusKey, key],
    enabled: enabled && ids.length > 0,
    queryFn: async () => {
      const status = await api.get<KnowledgePagesStatus>(`/knowledge-sources/pages?ids=${encodeURIComponent(key)}`);
      const now = Date.now();
      for (const [id, file] of Object.entries(status.files)) {
        if (file.state === "ready") pagePrepareTries.delete(prepareKey(status.space, id));
      }
      const waiting = Object.entries(status.files)
        .filter(([id, file]) => file.state === "none" && mayAskToPrepare(prepareKey(status.space, id), now))
        .map(([id]) => id);
      if (waiting.length > 0) {
        const keys = waiting.map((id) => prepareKey(status.space, id));
        const before = new Map(keys.map((key) => [key, pagePrepareTries.get(key)]));
        for (const key of keys) {
          pagePrepareTries.set(key, { tries: (pagePrepareTries.get(key)?.tries ?? 0) + 1, at: now });
        }
        try {
          await api.post("/knowledge-sources/pages/prepare", { ids: waiting });
          for (const id of waiting) status.files[id] = { state: "indexing", done: 0, total: 0 };
        } catch {
          // Not asked after all (the server could not be reached): this does not count as a try.
          for (const [key, tried] of before) {
            if (tried) pagePrepareTries.set(key, tried);
            else pagePrepareTries.delete(key);
          }
        }
      }
      return status;
    },
    refetchInterval: (query) => {
      const space = query.state.data?.space ?? "";
      const files = Object.entries(query.state.data?.files ?? {});
      if (files.some(([, file]) => file.state === "indexing")) return 3_000;
      // A file that could not be got ready is looked at again, to try once more after its wait.
      const unready = files.filter(([, file]) => file.state === "none");
      if (unready.length === 0) return false;
      const soon = unready.some(
        ([id]) => (pagePrepareTries.get(prepareKey(space, id))?.tries ?? 0) < PAGE_PREPARE_MAX_TRIES,
      );
      return soon ? PAGE_PREPARE_FIRST_WAIT_MS : PAGE_PREPARE_LATE_WAIT_MS;
    },
  });
}
