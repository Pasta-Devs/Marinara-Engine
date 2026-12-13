// ──────────────────────────────────────────────
// Scroll to a place in a guide and keep it there while the guide settles (QC panel 8, V-02 / V-62).
//
// A guide renders in pieces: its Markdown, then code blocks' Copy buttons, find marks, lazy screenshots and the
// guide card. One scroll right after the first paint landed thousands of pixels short once the rest arrived. This
// scrolls only the reader (never the page around it, which scrollIntoView also moves), then scrolls again whenever
// the content changes size, for a short while, and stops the moment the person scrolls, taps or presses a key.
// ──────────────────────────────────────────────

/** How long the place is kept while the guide settles. */
export const SETTLE_FOR_MS = 1500;

/** The nearest ancestor that scrolls vertically (the Docs reader or the Docs window's body). */
export function scrollParentOf(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if (overflow === "auto" || overflow === "scroll") return node;
  }
  return null;
}

/** Scrolls `scroller` so `target`'s top sits `offset` px below its top edge. Only `scroller` moves. */
export function scrollTargetToTop(
  scroller: HTMLElement,
  target: HTMLElement,
  offset = 0,
  behavior: ScrollBehavior = "auto",
) {
  const top = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop - offset;
  const wanted = Math.max(0, Math.round(top));
  if (Math.abs(scroller.scrollTop - wanted) < 1) return;
  scroller.scrollTo({ top: wanted, behavior });
}

const STOP_EVENTS = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

/**
 * Calls `place` now, then again each time `content` changes size until `ms` pass or the person scrolls, taps or
 * presses a key. Returns a cancel. Without ResizeObserver (old browsers, tests) it places once.
 */
export function keepPlaceWhileSettling(
  content: HTMLElement,
  place: () => void,
  { ms = SETTLE_FOR_MS, onStop }: { ms?: number; onStop?: () => void } = {},
): () => void {
  let stopped = false;
  let observer: ResizeObserver | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    observer?.disconnect();
    if (timer !== null) clearTimeout(timer);
    for (const name of STOP_EVENTS) window.removeEventListener(name, stop, true);
    onStop?.();
  };
  place();
  if (typeof ResizeObserver === "undefined") {
    stop();
    return stop;
  }
  observer = new ResizeObserver(() => {
    if (!stopped) place();
  });
  observer.observe(content);
  for (const name of STOP_EVENTS) window.addEventListener(name, stop, true);
  timer = setTimeout(stop, ms);
  return stop;
}
