// ──────────────────────────────────────────────
// Ultrawide: how wide the main area is
//
// The ultrawide layout follows the main area (#mari-main, the `mari-main` container), not the window, so each side of
// a split view and a narrower window with a wide sidebar follow their own width. ultrawide.css uses the same
// breakpoints as container queries; this hook is for the parts that are code (a panel that renders or not, a click
// that selects instead of opening).
//   base : main < 120rem        nothing changes (1440, 1920 and 2048 windows look exactly as before)
//   wide : 120rem <= main < 170rem (about 2300-3100px windows): one side panel, 30rem
//   ultra: main >= 170rem (3440 and up): a wider panel
// ──────────────────────────────────────────────
import { useSyncExternalStore } from "react";

export type UwTier = "base" | "wide" | "ultra";

export const UW_WIDE_REM = 120;
export const UW_ULTRA_REM = 170;

/** The tier for a main area `width` px wide when 1rem is `remPx` px. */
export function uwTierFor(width: number, remPx: number): UwTier {
  const rem = remPx > 0 ? width / remPx : 0;
  if (rem >= UW_ULTRA_REM) return "ultra";
  if (rem >= UW_WIDE_REM) return "wide";
  return "base";
}

// One observer for the whole app: every panel and page reads the same width.
let width = 0;
let tier: UwTier = "base";
let observed: Element | null = null;
let observer: ResizeObserver | null = null;
const listeners = new Set<() => void>();

function rootRem() {
  if (typeof document === "undefined") return 16;
  return parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
}

function publish(next: number) {
  if (next === width) return;
  width = next;
  // 1rem is read here, not on every render (a text size change also resizes the main area's content).
  tier = uwTierFor(next, rootRem());
  for (const listener of listeners) listener();
}

/** Watch #mari-main (again, when the shell has replaced it since). */
function watchMain() {
  if (typeof document === "undefined" || typeof ResizeObserver === "undefined") return;
  const main = document.getElementById("mari-main");
  if (main === observed) return;
  observer?.disconnect();
  observed = main;
  if (!main) {
    publish(0);
    return;
  }
  observer ??= new ResizeObserver((entries) => {
    const entry = entries[entries.length - 1];
    if (entry) publish(entry.contentRect.width);
  });
  observer.observe(main);
  publish(main.clientWidth);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  watchMain();
  // The shell mounts #mari-main in the same commit as the first pages: look again once it is in the document.
  const frame = typeof requestAnimationFrame === "function" ? requestAnimationFrame(watchMain) : 0;
  return () => {
    if (frame) cancelAnimationFrame(frame);
    listeners.delete(listener);
    if (!listeners.size) {
      observer?.disconnect();
      observed = null;
    }
  };
}

/** The main area's width in px (0 before the shell is up). */
export function useMainAreaWidth(): number {
  return useSyncExternalStore(
    subscribe,
    () => width,
    () => 0,
  );
}

/** base, wide or ultra for the main area (re-renders only when the tier changes). */
export function useMainAreaTier(): UwTier {
  return useSyncExternalStore(
    subscribe,
    () => tier,
    () => "base" as const,
  );
}
