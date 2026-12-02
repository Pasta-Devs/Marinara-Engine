import { useEffect, type RefObject } from "react";
import { isPullLanding } from "../lib/pull-to-open";

/**
 * Marks <html data-<flag>="true"> while another surface (Professor Mari, an editor, a full panel) sits on top of
 * the element, or the element is hidden. CSS uses it to stop ambient animations nobody can see: on phones they
 * kept a CPU core 40-60% busy under covering screens.
 *
 * Event driven, no polling: DOM changes and resizes schedule one cheap hit test (a few elementFromPoint calls),
 * plus a trailing check so slide-in panels are judged after their transition.
 */
export function useCoveredSurfaceFlag(ref: RefObject<HTMLElement | null>, datasetKey: string) {
  useEffect(() => {
    const root = document.documentElement;
    let settleTimer: number | null = null;
    let trailingTimer: number | null = null;
    let landingWaitStart: number | null = null;

    const isCovered = () => {
      const element = ref.current;
      if (!element || !element.isConnected) return true;
      const rect = element.getBoundingClientRect();
      const left = Math.max(rect.left, 0);
      const right = Math.min(rect.right, window.innerWidth);
      const top = Math.max(rect.top, 0);
      const bottom = Math.min(rect.bottom, window.innerHeight);
      if (right - left < 2 || bottom - top < 2) return true;
      const xs = [0.25, 0.5, 0.75].map((f) => left + (right - left) * f);
      const ys = [0.25, 0.5, 0.75].map((f) => top + (bottom - top) * f);
      for (const x of xs) {
        for (const y of ys) {
          const hit = document.elementFromPoint(x, y);
          if (hit && element.contains(hit)) return false;
        }
      }
      return true;
    };

    const check = () => {
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      settleTimer = null;
      // #10090: flipping the flag restyles the covered surface's whole subtree; mid-reveal that cost a frame. The
      // pull's circle lands within about a second, so look again shortly, but never wait on it for more than 2 s.
      if (isPullLanding()) {
        landingWaitStart ??= performance.now();
        if (performance.now() - landingWaitStart < 2_000) {
          settleTimer = window.setTimeout(check, 150);
          return;
        }
      }
      landingWaitStart = null;
      if (isCovered()) root.dataset[datasetKey] = "true";
      else delete root.dataset[datasetKey];
    };

    const schedule = () => {
      if (settleTimer === null) settleTimer = window.setTimeout(check, 120);
      if (trailingTimer !== null) window.clearTimeout(trailingTimer);
      trailingTimer = window.setTimeout(() => {
        trailingTimer = null;
        check();
      }, 600);
    };

    check();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "hidden", "data-state", "aria-hidden", "open"],
    });
    window.addEventListener("resize", schedule);
    document.addEventListener("visibilitychange", schedule);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      document.removeEventListener("visibilitychange", schedule);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      if (trailingTimer !== null) window.clearTimeout(trailingTimer);
      delete root.dataset[datasetKey];
    };
  }, [ref, datasetKey]);
}
