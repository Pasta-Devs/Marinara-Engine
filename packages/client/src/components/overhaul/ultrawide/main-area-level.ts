// ──────────────────────────────────────────────
// Ultrawide: how wide the main area is (Settings and Home)
//
// The ultrawide panels follow the MAIN AREA's width, not the window's, so each side of a split view
// follows its own width (owner, Dec 2). The same breakpoints as the CSS container queries on
// `container: mari-main` (styles/ultrawide-settings-home.css):
//   base  : main < 120rem  -> nothing changes
//   wide  : 120rem <= main < 170rem  (about 2560px windows)
//   ultra : main >= 170rem            (about 3440px windows)
// ──────────────────────────────────────────────
import { useEffect, useState } from "react";

export type MainAreaLevel = "base" | "wide" | "ultra";

export const UW_WIDE_REM = 120;
export const UW_ULTRA_REM = 170;

/** The level for a main area `widthPx` wide when one rem is `remPx`. */
export function mainAreaLevel(widthPx: number, remPx = 16): MainAreaLevel {
  const rem = remPx > 0 ? remPx : 16;
  const width = widthPx / rem;
  if (width >= UW_ULTRA_REM) return "ultra";
  if (width >= UW_WIDE_REM) return "wide";
  return "base";
}

function readLevel(): MainAreaLevel {
  if (typeof document === "undefined") return "base";
  const main = document.getElementById("mari-main");
  if (!main) return "base";
  const remPx = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return mainAreaLevel(main.getBoundingClientRect().width, remPx);
}

/**
 * The main area's level, kept up to date as the window, the sidebar or a split view resizes it.
 * Below wide it is "base", and the ultrawide panels render nothing at all.
 */
export function useMainAreaLevel(enabled = true): MainAreaLevel {
  const [level, setLevel] = useState<MainAreaLevel>(() => (enabled ? readLevel() : "base"));
  useEffect(() => {
    if (!enabled) {
      setLevel("base");
      return;
    }
    const update = () => setLevel(readLevel());
    update();
    const main = document.getElementById("mari-main");
    if (!main || typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(main);
    // The text size setting changes what a rem is without resizing the main area.
    observer.observe(document.documentElement);
    return () => observer.disconnect();
  }, [enabled]);
  return enabled ? level : "base";
}
