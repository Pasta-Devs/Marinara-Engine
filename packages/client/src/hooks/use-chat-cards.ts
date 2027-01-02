import { useMemo, useRef } from "react";
import { useQueries } from "@tanstack/react-query";
import { isGamePartyNpcId, type Character } from "@marinara-engine/shared";
import { api, ApiError } from "../lib/api-client";
import { characterKeys } from "./use-characters";

export function useCardsByIds(ids: readonly string[], enabled = true) {
  return useCardDetails(ids, enabled).data;
}

export function useCardDetails(ids: readonly string[], enabled = true) {
  const cardIds = Array.from(new Set(ids)).filter((id) => !isGamePartyNpcId(id));
  const queries = useQueries({
    queries: cardIds.map((id) => ({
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
  // A failed background refresh can still leave a usable full card in the cache.
  const failed = queries.flatMap((query, index) => {
    if (!query.isError || query.data) return [];
    const missing = query.error instanceof ApiError && query.error.status === 404;
    return [{ id: cardIds[index]!, missing, refetch: query.refetch }];
  });
  return {
    data,
    isLoading: enabled && queries.some((query) => query.isPending),
    failed,
    retryFailed: () => {
      for (const card of failed) void card.refetch();
    },
  };
}
