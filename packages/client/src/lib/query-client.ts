import { QueryClient, focusManager } from "@tanstack/react-query";

/**
 * The Library's lists (characters, personas, lorebooks, presets, connections, agents, tools, regex scripts...): they
 * change only when you edit them, and every edit refetches them, so they keep for 5 minutes instead of 30 s and
 * refetch when you come back to the app after that (an edit made on another device). Opening Chat settings refetched
 * a dozen of them every time after 30 s (panel 4 #12).
 */
export const LIBRARY_LIST_QUERY_OPTIONS = { staleTime: 5 * 60_000, refetchOnWindowFocus: true } as const;
import { keepCachedSummaryEntries } from "./chat-summary-cache";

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

/**
 * "Back to the app" also counts when the window gets focus while it was visible all along (two windows side by side, a
 * second monitor): React Query only listens for the page becoming visible, so the chat list stayed stale after a
 * rename or a new chat on another device until Refresh (QC panel 5, X19).
 */
if (typeof window !== "undefined" && typeof document !== "undefined") {
  focusManager.setEventListener((handleFocus) => {
    const onChange = () => handleFocus();
    document.addEventListener("visibilitychange", onChange, false);
    window.addEventListener("focus", onChange, false);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      window.removeEventListener("focus", onChange);
    };
  });
}

keepCachedSummaryEntries(queryClient);
