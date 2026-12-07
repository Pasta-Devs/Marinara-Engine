// ──────────────────────────────────────────────
// Intentional animations the tap timings box should not count as a tap's work
//
// A game's narration types itself out for seconds after Next. Its ticks are the effect itself, not work the tap
// left behind, but each tick that drew in over 50 ms kept the tap's row open: Next read "smooth >= 8000" on an iPad
// (QC panel 5). While one of these runs, the box (components/layout/TapTimings.tsx) still records the longest frame
// but does not keep the row open for its slow frames.
// ──────────────────────────────────────────────

let running = 0;
let started = 0;

/** Marks an intentional animation as running; call the returned function once when it stops. */
export function beginIntentionalAnimation(): () => void {
  running += 1;
  started += 1;
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    running -= 1;
  };
}

/**
 * A token that changes whenever an intentional animation starts or stops, or null while none runs. A frame drawn
 * while the token stayed the same is the animation's own; one where it changed did the work that started or
 * stopped it (the next narration segment's render), which counts.
 */
export function intentionalAnimationToken(): string | null {
  return running > 0 ? `${started}:${running}` : null;
}
