import { useMemo, useRef } from "react";
import { useQueries } from "@tanstack/react-query";
import type { Character } from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { characterKeys } from "./use-characters";

export function useCardsByIds(ids: readonly string[], enabled = true) {
  return useCardDetails(ids, enabled).data;
}

export function useCardDetails(ids: readonly string[], enabled = true) {
  const queries = useQueries({
    queries: Array.from(new Set(ids)).map((id) => ({
      queryKey: characterKeys.detail(id),
      queryFn: () => api.get<Character>(`/characters/${id}`),
      enabled,
      retry: false,
      staleTime: 5 * 60_000,
    })),
  });
  const rowsRef = useRef<Character[]>([]);
  const data = useMemo(() => {
    const next = queries.map((query) => query.data).filter((row): row is Character => !!row);
    const previous = rowsRef.current;
    if (previous.length === next.length && next.every((row, index) => row === previous[index])) return previous;
    rowsRef.current = next;
    return next;
  }, [queries]);
  return { data, isLoading: queries.some((query) => query.isLoading) };
}
