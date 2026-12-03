import { QueryClient } from "@tanstack/react-query";

/**
 * The Library's lists (characters, personas, lorebooks, presets, connections, agents, tools, regex scripts...): they
 * change only when you edit them, and every edit refetches them, so they keep for 5 minutes instead of 30 s and
 * refetch when you come back to the app after that (an edit made on another device). Opening Chat settings refetched
 * a dozen of them every time after 30 s (panel 4 #12).
 */
export const LIBRARY_LIST_QUERY_OPTIONS = { staleTime: 5 * 60_000, refetchOnWindowFocus: true } as const;

/** The one React Query cache. The app renders with it, and agent packages use it through the host namespace. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
