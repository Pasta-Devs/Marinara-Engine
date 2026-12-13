// ──────────────────────────────────────────────
// "Things to try" for Home: what the server's data and this app show as done, what was ticked or
// skipped here, and the next tasks to show. Finishing a trail unlocks its Explorer achievement.
// ──────────────────────────────────────────────
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { explorerAchievementEvent, type DiscoveryProgressResponse } from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import {
  coreTaskNeeded,
  finishedTrails,
  pickNextTasks,
  rankTrails,
  taskFitsDevice,
  THINGS_TO_TRY_TASKS,
} from "../lib/things-to-try";
import { useMatchMedia } from "./use-match-media";
import {
  hotTrail,
  markExplorerSent,
  readThingsToTry,
  recordThingsDone,
  THINGS_TO_TRY_CHANGED_EVENT,
  type ThingsToTryState,
} from "../lib/things-to-try-progress";
import { appDoneThings, watchThingsToTry } from "../lib/things-to-try-watch";
import { achievementKeys, trackAchievementEvent } from "./use-achievements";

export const discoveryKeys = { progress: ["discovery", "progress"] as const };

const CORE_TASKS = THINGS_TO_TRY_TASKS.filter((task) => task.trail === "core" && !task.optional);

let watchingSaves = false;
/**
 * Any saved change (a connection, a chat, a character…) can finish a task, so the saved progress is read again
 * a moment after each one: at once while Home shows, or the next time it opens.
 */
function refreshAfterSaves(queryClient: QueryClient) {
  if (watchingSaves) return;
  watchingSaves = true;
  let timer: ReturnType<typeof setTimeout> | null = null;
  queryClient.getMutationCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "success" || timer) return;
    timer = setTimeout(() => {
      timer = null;
      void queryClient.invalidateQueries({ queryKey: discoveryKeys.progress });
    }, 500);
  });
}

let snapshot: { raw: string | null; state: ThingsToTryState } | null = null;
function readSnapshot(): ThingsToTryState {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem("marinara:things-to-try:v1");
  } catch {
    raw = null;
  }
  if (!snapshot || snapshot.raw !== raw) snapshot = { raw, state: readThingsToTry() };
  return snapshot.state;
}

function subscribe(onChange: () => void) {
  window.addEventListener(THINGS_TO_TRY_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THINGS_TO_TRY_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * `reuse`: read what Home already loaded instead of asking the server again. The See all window's lists pass it:
 * the progress check reads the whole library, and running it again on every tab switch made the Deep dives tab
 * and its groups take seconds on a big library (QC panel 8, V-80). Saves still refresh it (refreshAfterSaves).
 */
export function useThingsToTry(enabled = true, { reuse = false }: { reuse?: boolean } = {}) {
  const queryClient = useQueryClient();
  refreshAfterSaves(queryClient);
  const query = useQuery({
    queryKey: discoveryKeys.progress,
    queryFn: () => api.get<DiscoveryProgressResponse>("/discovery/progress"),
    enabled,
    staleTime: 30_000,
    ...(reuse ? { refetchOnMount: false, refetchOnWindowFocus: false } : {}),
  });
  const state = useSyncExternalStore(subscribe, readSnapshot, () => readThingsToTry());

  // Saved data and the app's own state are recorded as done, and stay done from then on.
  useEffect(() => {
    if (!query.data) return;
    recordThingsDone([...query.data.done, ...appDoneThings()]);
    watchThingsToTry();
  }, [query.data]);

  const done = useMemo(() => new Set(Object.keys(state.done)), [state.done]);
  const skipped = useMemo(() => new Set(Object.keys(state.skipped)), [state.skipped]);
  const ticked = useMemo(() => new Set(Object.keys(state.ticked)), [state.ticked]);
  const trails = useMemo(() => rankTrails(query.data?.modes ?? null, hotTrail(state)), [query.data?.modes, state]);
  // A phone gesture is offered only where it works (V-23).
  const touch = useMatchMedia("(pointer: coarse)");
  const next = useMemo(() => pickNextTasks(done, skipped, trails, 3, touch), [done, skipped, trails, touch]);
  const finished = useMemo(() => finishedTrails(done, touch), [done, touch]);
  // Core tasks done, or no longer needed because what they lead to is done.
  const coreSettled = useMemo(
    () => CORE_TASKS.filter((task) => done.has(task.id) || !coreTaskNeeded(task, done)),
    [done],
  );

  // Each finished trail unlocks its Explorer achievement once.
  useEffect(() => {
    if (!state.started) return;
    const unsent = finished.filter((trail) => state.explorer[trail] === undefined);
    if (!unsent.length) return;
    for (const trail of unsent) {
      markExplorerSent(trail);
      void trackAchievementEvent(explorerAchievementEvent(trail))
        .then(() => queryClient.invalidateQueries({ queryKey: achievementKeys.all }))
        .catch(() => undefined);
    }
  }, [finished, queryClient, state.explorer, state.started]);

  return {
    loading: query.isLoading,
    ready: !!query.data && state.started,
    done,
    skipped,
    ticked,
    next,
    trails,
    finished,
    modes: query.data?.modes ?? null,
    touch,
    doneCount: THINGS_TO_TRY_TASKS.filter((task) => done.has(task.id) && taskFitsDevice(task, touch)).length,
    total: THINGS_TO_TRY_TASKS.filter((task) => taskFitsDevice(task, touch)).length,
    /** The core trail ("start here"), which a new person is counted against until it is finished (p1-14). */
    coreDoneCount: coreSettled.length,
    coreTotal: CORE_TASKS.length,
    coreFinished: coreSettled.length === CORE_TASKS.length,
  };
}
