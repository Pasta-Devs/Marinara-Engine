// ──────────────────────────────────────────────
// Reduce motion, for code that animates by itself (QC panel 3 p7-02)
//
// The CSS side (accessibility-css.ts) stops animations and CSS smooth scrolling, but a scroll asked for in code with
// `behavior: "smooth"` overrides `scroll-behavior`. Every scrollIntoView / scrollTo / scrollBy that would glide asks
// here: the app's own Reduce motion (Settings › Appearance) or the system's setting makes it jump instead.
// ──────────────────────────────────────────────

/** True while the app's Reduce motion is on (App.tsx marks the page) or the system asks for less motion. */
export function prefersReducedMotion(): boolean {
  if (typeof document !== "undefined" && document.documentElement.dataset.marinaraReducedEffects === "true")
    return true;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The scroll behavior to use: "smooth" becomes "auto" (an instant jump) while motion is reduced. */
export function scrollBehavior(wanted: ScrollBehavior = "smooth"): ScrollBehavior {
  return wanted === "smooth" && prefersReducedMotion() ? "auto" : wanted;
}

/**
 * Accessibility › Reduce motion as saved. Until QC panel 4 (#38) it was the same switch as Effects › Reduce ambient
 * effects, so a store saved before then (no a11yReduceMotion yet) keeps full reduced motion where that one was on.
 */
export function a11yReduceMotionFromPersisted(persisted: Record<string, unknown>): boolean {
  if (typeof persisted.a11yReduceMotion === "boolean") return persisted.a11yReduceMotion;
  return persisted.reduceAmbientEffects === true;
}

/** Ambient effects are turned down by their own switch, by Reduce motion, or by the system's reduced motion. */
export function ambientEffectsReduced(manual: boolean, a11yReduceMotion: boolean, system: boolean): boolean {
  return manual || a11yReduceMotion || system;
}
