// ──────────────────────────────────────────────
// Hook: the seasonal theme worn now, and its greeting
// ──────────────────────────────────────────────
import { useCallback, useSyncExternalStore } from "react";
import { seasonalThemeFor, seasonYear } from "../lib/seasonal-themes";
import { useUIStore, type UIState } from "../stores/ui.store";

const MINUTE_MS = 60_000;

/** The current minute as a number, so an unchanged minute re-renders nothing. */
function startOfMinute() {
  return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}

// One clock for the whole app. Every caller used to run its own interval and re-render on its tick: one per turn of
// Professor Mari's transcript, 42 with 40 turns open (#10139).
let minute = startOfMinute();
const minuteListeners = new Set<() => void>();
let minuteTimer: number | undefined;

function subscribeMinuteAndStore(listener: () => void) {
  minuteListeners.add(listener);
  if (minuteTimer === undefined) {
    minute = startOfMinute();
    minuteTimer = window.setInterval(() => {
      minute = startOfMinute();
      for (const notify of minuteListeners) notify();
    }, MINUTE_MS);
  }
  const unsubscribeStore = useUIStore.subscribe(listener);
  return () => {
    unsubscribeStore();
    minuteListeners.delete(listener);
    if (minuteListeners.size > 0) return;
    window.clearInterval(minuteTimer);
    minuteTimer = undefined;
  };
}

/**
 * `select(state, now)` from the UI store, read again once a minute, so dated windows open and close on time even
 * while the app stays open. A caller re-renders only when what it selects changes (by `Object.is`), not on every
 * tick, so `select` returns a primitive or an object that is kept (a pack).
 */
export function useUIStoreAtMinute<T>(select: (state: UIState, now: Date) => T): T {
  return useSyncExternalStore(subscribeMinuteAndStore, () => select(useUIStore.getState(), new Date(minute)));
}

export function useSeasonalTheme() {
  // The `?seasonalPreview=` page keeps its greeting and "Turn it off" in the store, unsaved, so trying it never
  // saves anything and Professor Mari's dated pack sees them too.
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
