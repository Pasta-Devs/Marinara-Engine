import { useCallback, useSyncExternalStore } from "react";

/** The chat's phone presentation (below Tailwind's `md`): windows show as sheets, and minimizable ones as bubbles. */
export const PHONE_LAYOUT_QUERY = "(max-width: 767px)";
/** Below Tailwind's `sm`. */
export const NARROW_PHONE_QUERY = "(max-width: 639px)";
export const NARROW_TOUCH_PHONE_QUERY = "(max-width: 639px) and (pointer: coarse)";
/** Tailwind's `sm`, `md` and `lg` and up. */
export const SM_UP_QUERY = "(min-width: 640px)";
export const MD_UP_QUERY = "(min-width: 768px)";
export const LG_UP_QUERY = "(min-width: 1024px)";
export const COARSE_POINTER_QUERY = "(pointer: coarse)";
export const FINE_POINTER_QUERY = "(pointer: fine)";
export const TOUCH_ONLY_QUERY = "(hover: none) and (pointer: coarse)";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Whether a CSS media query matches right now, for a one-off read such as in an event handler. False where there is
 *  no window or no matchMedia. A component that renders from the answer uses `useMatchMedia`. */
export function matchesMediaQuery(query: string): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(query).matches;
}

/** Whether a CSS media query currently matches; re-renders when it changes. */
export function useMatchMedia(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => matchesMediaQuery(query),
    () => false,
  );
}
