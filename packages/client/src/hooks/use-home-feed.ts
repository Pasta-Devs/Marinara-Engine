import { useQuery } from "@tanstack/react-query";
import type { HomeFeedSnapshot } from "@marinara-engine/shared";
import { api } from "../lib/api-client";

export const homeFeedKeys = {
  all: ["home-feed"] as const,
  snapshot: () => [...homeFeedKeys.all, "snapshot"] as const,
};

export function useHomeFeed() {
  return useQuery({
    queryKey: homeFeedKeys.snapshot(),
    queryFn: () => api.get<HomeFeedSnapshot>("/chats/home-feed"),
    staleTime: 30_000,
    // Home's Recent chats catch up when the app comes back to the front, like the chat list: a chat deleted or
    // renamed on another device no longer waits for a reload (QC panel 4 fix round, Low 10).
    refetchOnWindowFocus: true,
  });
}
