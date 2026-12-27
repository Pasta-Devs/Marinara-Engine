import { useEffect, useState } from "react";

/**
 * Returns a `Date` that refreshes on a fixed cadence, so components that derive conversation
 * presence from schedules or expiring overrides re-render when time alone changes the status. 60 s
 * matches the presence pill's server refetch.
 *
 * Pass the value into the presence computation and any memo dependency array: its identity changes
 * each tick. One interval per consumer (place it at a list root, not per row). The timer pauses
 * while the tab is hidden and refreshes at once when it becomes visible again.
 */
export function usePresenceClock(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    // Guard non-DOM environments (tests / any non-browser runtime); the client
    // normally runs in a browser where `document` exists.
    if (typeof document === "undefined") return;

    let timer: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (timer == null) timer = setInterval(() => setNow(new Date()), intervalMs);
    };
    const stop = () => {
      if (timer != null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        setNow(new Date()); // catch up immediately on re-show
        start();
      }
    };

    if (!document.hidden) start();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [intervalMs]);

  return now;
}
