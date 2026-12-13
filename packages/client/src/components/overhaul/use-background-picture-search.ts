// Library > Backgrounds: finding pictures by what they show.
//
// When the Embeddings default reads pictures (Nemotron-3.5-Embed), the server keeps a vector of every library
// background's picture. The search box then also finds pictures whose names and tags say nothing about them, and a
// picture's ⋯ menu can list the pictures that look like it (copies first). Without such a model nothing here shows.
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../../lib/api-client";

export type PictureSearchStatus = { readsPictures: boolean; read: number; total: number };
export type PictureMatch = { filename: string; score: number; samePicture?: boolean };

const SEARCH_KEY = ["backgrounds", "picture-search"] as const;
const STATUS_KEY = [...SEARCH_KEY, "status"] as const;

/** Whether pictures can be searched, and how many are read; polls while pictures are still being read. */
export function useBackgroundPictureSearchStatus() {
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: STATUS_KEY,
    queryFn: () => api.get<PictureSearchStatus>("/backgrounds/picture-search/status"),
    staleTime: 30_000,
    refetchInterval: (query) => {
      const status = query.state.data;
      return status?.readsPictures && status.read < status.total ? 20_000 : false;
    },
  });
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
