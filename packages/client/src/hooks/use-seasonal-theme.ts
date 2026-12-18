import { useCallback, useSyncExternalStore } from "react";
import { seasonalThemeFor, seasonYear } from "../lib/seasonal-themes";
import { useUIStore, type UIState } from "../stores/ui.store";

const MINUTE_MS = 60_000;

/** Share one stable Date across subscribers until the next local minute. */
function startOfMinute() {
  return new Date(Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS);
}

// One clock for the whole app. Every caller used to run its own interval and re-render on its tick: one per turn of
// Professor Mari's transcript, 42 with 40 turns open (#10139).
let minute = startOfMinute();
const minuteListeners = new Set<() => void>();
let minuteTimer: number | undefined;

// An open picker should change at midnight, even if the clock started halfway through a minute.
function scheduleMinute() {
  minuteTimer = window.setTimeout(
    () => {
      minute = startOfMinute();
      scheduleMinute();
      for (const notify of minuteListeners) notify();
    },
    MINUTE_MS - (Date.now() % MINUTE_MS),
  );
}

function subscribeMinuteAndStore(listener: () => void) {
  minuteListeners.add(listener);
  if (minuteTimer === undefined) {
    minute = startOfMinute();
    scheduleMinute();
  }
  const unsubscribeStore = useUIStore.subscribe(listener);
  return () => {
    unsubscribeStore();
    minuteListeners.delete(listener);
    if (minuteListeners.size > 0) return;
    window.clearTimeout(minuteTimer);
    minuteTimer = undefined;
  };
}

/**
 * `select(state, now)` from the UI store, read again once a minute, so dated windows open and close on time even
 * while the app stays open. A caller re-renders only when what it selects changes (by `Object.is`), not on every
 * tick, so `select` returns a primitive or an object that is kept (a pack).
 */
export function useUIStoreAtMinute<T>(select: (state: UIState, now: Date) => T): T {
  return useSyncExternalStore(subscribeMinuteAndStore, () => select(useUIStore.getState(), minute));
}

export function useSeasonalTheme() {
  // The `?seasonalPreview=` page keeps its decoration and greeting records in memory.
  const themeId = useUIStoreAtMinute((state, now) => seasonalThemeFor(state, now).themeId);
  const showGreeting = useUIStoreAtMinute((state, now) => seasonalThemeFor(state, now).showGreeting);
  const year = useUIStoreAtMinute((state, now) => {
    const worn = seasonalThemeFor(state, now).themeId;
    return worn ? seasonYear(worn, now) : now.getFullYear();
  });

  const markGreeted = useCallback(() => {
    if (themeId) useUIStore.getState().markSeasonalGreetingShown(themeId, year);
  }, [themeId, year]);

  const turnOff = useCallback(() => {
    if (themeId) useUIStore.getState().turnOffSeasonalTheme(themeId, year);
  }, [themeId, year]);

  return { themeId, showGreeting, markGreeted, turnOff };
}
