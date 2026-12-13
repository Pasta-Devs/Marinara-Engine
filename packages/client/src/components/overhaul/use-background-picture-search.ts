// Library > Backgrounds: finding pictures by what they show.
//
// When the Embeddings default reads pictures (Nemotron-3.5-Embed), the server keeps a vector of every library
// background's picture. The search box then also finds pictures whose names and tags say nothing about them, and a
// picture's ⋯ menu can list the pictures that look like it (copies first). Without such a model nothing here shows.
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError } from "../../lib/api-client";
import { i18n } from "../../localization/i18n";
import { useBackgroundWork } from "./use-background-work";

export type PictureReadingMode = "auto" | "ask";
export type PictureSearchStatus = {
  readsPictures: boolean;
  read: number;
  total: number;
  /** Library filenames with no picture vector yet. */
  unread: string[];
  /** "auto": new pictures are read once something needs them; "ask": only when the user asks. */
  mode: PictureReadingMode;
  paused: boolean;
  reading: boolean;
};
export type PictureMatch = { filename: string; score: number; samePicture?: boolean };

const SEARCH_KEY = ["backgrounds", "picture-search"] as const;
const STATUS_KEY = [...SEARCH_KEY, "status"] as const;

/** Whether pictures can be searched, and how many are read; asks again as the reading goes on. */
export function useBackgroundPictureSearchStatus() {
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: STATUS_KEY,
    queryFn: () => api.get<PictureSearchStatus>("/backgrounds/picture-search/status"),
    staleTime: 30_000,
    // The reading mode can be changed in another window; coming back asks again.
    refetchOnWindowFocus: "always",
  });
  // The top bar's background work says when another picture is read, or the reading stops.
  const job = useBackgroundWork().find((item) => item.kind === "background-pictures");
  const progress = job ? `${job.done ?? 0}` : "idle";
  const lastProgress = useRef(progress);
  useEffect(() => {
    if (progress === lastProgress.current) return;
    lastProgress.current = progress;
    void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
  }, [progress, queryClient]);
  // Each newly read picture can change what a search or "Find similar" finds: ask again for the ones on screen.
  const read = status.data?.read;
  const lastRead = useRef(read);
  useEffect(() => {
    if (read === lastRead.current) return;
    const first = lastRead.current === undefined;
    lastRead.current = read;
    if (first) return;
    void queryClient.invalidateQueries({ queryKey: SEARCH_KEY, predicate: (query) => query.queryKey[2] !== "status" });
  }, [read, queryClient]);
  return status;
}

/** Library backgrounds that show what `query` describes, best first; empty until the typing settles. */
export function useBackgroundPictureMatches(query: string, enabled: boolean) {
  const [settled, setSettled] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(query.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [query]);
  const active = enabled && settled.length >= 3 && settled === query.trim();
  const { data } = useQuery({
    queryKey: [...SEARCH_KEY, "matches", settled],
    queryFn: () => api.get<{ matches: PictureMatch[] }>(`/backgrounds/picture-search?q=${encodeURIComponent(settled)}`),
    enabled: active,
    staleTime: 30_000,
  });
  return active ? (data?.matches ?? []) : [];
}

/** Library backgrounds that look like `filename`, best first, or null while it has not been read. */
export function useSimilarBackgrounds(filename: string | null) {
  return useQuery({
    queryKey: [...SEARCH_KEY, "similar", filename],
    queryFn: async () => {
      try {
        const result = await api.get<{ matches: PictureMatch[] }>(
          `/backgrounds/picture-search/similar/${encodeURIComponent(filename!)}`,
        );
        return result.matches;
      } catch (error) {
        // 409: the picture has not been read yet. Anything else is a real failure the page offers to retry.
        if (error instanceof ApiError && error.status === 409) return null;
        throw error;
      }
    },
    enabled: !!filename,
    staleTime: 30_000,
  });
}

/** Read pictures now (null: every one not read yet), pause the reading, or choose whether new ones are read. */
export function usePictureReadingActions() {
  const queryClient = useQueryClient();
  // A failed request says so; the buttons do not wait on these.
  const settle = (request: Promise<unknown>) =>
    request
      .catch(() => toast.error(i18n.t("library.backgrounds.readingRequestFailed")))
      .finally(() => void queryClient.invalidateQueries({ queryKey: STATUS_KEY }));
  return {
    read: (filenames: string[] | null) => settle(api.post("/backgrounds/picture-search/read", { filenames })),
    pause: () => settle(api.post("/backgrounds/picture-search/pause", {})),
    setMode: (mode: PictureReadingMode) => settle(api.put("/backgrounds/picture-search/mode", { mode })),
  };
}
