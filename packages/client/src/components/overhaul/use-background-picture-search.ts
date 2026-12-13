// Library > Backgrounds: finding pictures by what they show.
//
// When the Embeddings default reads pictures (Nemotron-3.5-Embed), the server keeps a vector of every library
// background's picture. The search box then also finds pictures whose names and tags say nothing about them, and a
// picture's ⋯ menu can list the pictures that look like it (copies first). Without such a model nothing here shows.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api-client";

export type PictureSearchStatus = { readsPictures: boolean; read: number; total: number };
export type PictureMatch = { filename: string; score: number; samePicture?: boolean };

const STATUS_KEY = ["backgrounds", "picture-search", "status"] as const;

/** Whether pictures can be searched, and how many are read; polls while pictures are still being read. */
export function useBackgroundPictureSearchStatus() {
  return useQuery({
    queryKey: STATUS_KEY,
    queryFn: () => api.get<PictureSearchStatus>("/backgrounds/picture-search/status"),
    staleTime: 30_000,
    refetchInterval: (query) => {
      const status = query.state.data;
      return status?.readsPictures && status.read < status.total ? 20_000 : false;
    },
  });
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
    queryKey: ["backgrounds", "picture-search", settled],
    queryFn: () => api.get<{ matches: PictureMatch[] }>(`/backgrounds/picture-search?q=${encodeURIComponent(settled)}`),
    enabled: active,
    staleTime: 30_000,
  });
  return active ? (data?.matches ?? []) : [];
}

/** Library backgrounds that look like `filename`, best first, or null while it has not been read. */
export function useSimilarBackgrounds(filename: string | null) {
  return useQuery({
    queryKey: ["backgrounds", "picture-search", "similar", filename],
    queryFn: async () => {
      try {
        const result = await api.get<{ matches: PictureMatch[] }>(
          `/backgrounds/picture-search/similar/${encodeURIComponent(filename!)}`,
        );
        return result.matches;
      } catch {
        return null;
      }
    },
    enabled: !!filename,
    staleTime: 30_000,
  });
}
