import { useSyncExternalStore } from "react";
import { useUIStore } from "../stores/ui.store";
import { ambientEffectsReduced } from "../lib/reduced-motion";

let reducedMotionQuery: MediaQueryList | null = null;
const reducedMotionListeners = new Set<() => void>();

function getReducedMotionQuery(): MediaQueryList | null {
  if (reducedMotionQuery) return reducedMotionQuery;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return null;
  reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  return reducedMotionQuery;
}

function notifyReducedMotionListeners() {
  reducedMotionListeners.forEach((listener) => listener());
}

function subscribeToReducedMotion(listener: () => void) {
  reducedMotionListeners.add(listener);
  const query = getReducedMotionQuery();
  if (query && reducedMotionListeners.size === 1) {
    query.addEventListener("change", notifyReducedMotionListeners);
  }
  return () => {
    reducedMotionListeners.delete(listener);
    if (query && reducedMotionListeners.size === 0) {
      query.removeEventListener("change", notifyReducedMotionListeners);
    }
  };
}

function getSystemPreference(): boolean {
  return getReducedMotionQuery()?.matches === true;
}

/** Particles, rotating previews, text reveal: off by their own switch, by Reduce motion, or by the system. */
export function useReducedAmbientEffects(): boolean {
  const manualPreference = useUIStore((state) => state.reduceAmbientEffects);
  const a11yReduceMotion = useUIStore((state) => state.a11yReduceMotion);
  const systemPreference = useSyncExternalStore(subscribeToReducedMotion, getSystemPreference, () => false);

  return ambientEffectsReduced(manualPreference, a11yReduceMotion, systemPreference);
}

/** Transitions and animations everywhere (Accessibility › Reduce motion, or the system's setting). */
export function useReducedMotionSetting(): boolean {
  const a11yReduceMotion = useUIStore((state) => state.a11yReduceMotion);
  const systemPreference = useSyncExternalStore(subscribeToReducedMotion, getSystemPreference, () => false);
  return a11yReduceMotion || systemPreference;
}
