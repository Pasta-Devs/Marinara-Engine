import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { professorMariKeys } from "../lib/query-keys";

export type MariDoc = { path: string; title: string };

/** The canonical docs Professor Mari can open (the `@` picker's Docs group). */
export function useMariDocs() {
  return useQuery({
    queryKey: professorMariKeys.docs,
    queryFn: () => api.get<MariDoc[]>("/professor-mari/workspace/docs"),
    staleTime: 10 * 60_000,
  });
}
