import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AchievementEvent, AchievementStatusResponse, AchievementTrackResponse } from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { markAchievementUnlocksSeen, showAchievementUnlockToasts } from "../lib/achievement-toast";
import { useUIStore } from "../stores/ui.store";

export const achievementKeys = {
  all: ["achievements"] as const,
  status: () => [...achievementKeys.all, "status"] as const,
};

// Page-lifetime, like the announced ids it seeds. A per-hook flag would let a remounted Home treat
// an unlock that happened while it was away as the silent baseline and never announce it.
let packageUnlocksSeeded = false;

const KOFI_BADGE = "based_backer";

/** The phone apps have no link to Ko-fi, which this badge is for: only somebody who has it already sees and counts it. */
function withoutKofiBadge(status: AchievementStatusResponse): AchievementStatusResponse {
  if (status.progress.some((item) => item.id === KOFI_BADGE && item.unlocked)) return status;
  const definitions = status.definitions.filter((definition) => definition.id !== KOFI_BADGE);
  return { ...status, definitions, totalCount: definitions.length };
}

export function useAchievements(enabled = true) {
  const query = useQuery({
    queryKey: achievementKeys.status(),
    queryFn: () => api.get<AchievementStatusResponse>("/achievements"),
    select: RUNS_ON_PHONE ? withoutKofiBadge : undefined,
    enabled,
    staleTime: 30_000,
  });

  // Package badges unlock inside the server, so this refresh is the only place the client can
  // notice them. Engine badges are left alone: they announce themselves from `/achievements/track`,
  // and their catch-up unlocks are documented as silent.
  const data = query.data;
  useEffect(() => {
    if (!data) return;
    const packageIds = new Set(data.definitions.flatMap((definition) => (definition.source ? [definition.id] : [])));
    const unlocked = data.progress.filter((item) => item.unlocked && packageIds.has(item.id));
    if (!packageUnlocksSeeded) {
      packageUnlocksSeeded = true;
      markAchievementUnlocksSeen(unlocked);
      return;
    }
    if (useUIStore.getState().achievementsEnabled) showAchievementUnlockToasts(unlocked, data.definitions);
    else markAchievementUnlocksSeen(unlocked);
  }, [data]);

  return query;
}

interface TrackAchievementOptions {
  keepalive?: boolean;
}

export async function trackAchievementEvent(event: AchievementEvent, options: TrackAchievementOptions = {}) {
  const result = await api.post<AchievementTrackResponse>(
    "/achievements/track",
    { event },
    // Counters only: nothing another window shows, so the split view's other side isn't refreshed.
    options.keepalive ? { keepalive: true, sync: false } : { sync: false },
  );
  if (useUIStore.getState().achievementsEnabled) {
    showAchievementUnlockToasts(result.newlyUnlocked);
  }
  return result;
}

export function useTrackAchievement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (event: AchievementEvent) => trackAchievementEvent(event),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: achievementKeys.all });
    },
  });
}
