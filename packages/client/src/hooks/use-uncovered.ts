import { useEffect, useState, type RefObject } from "react";

/** How far apart the places are that are looked at: a round button of 28 pixels, the smallest, never fits between. */
const STEP = 18;
/** The same for a window, a menu or a message, looked for with each change of the page. */
const WIDE_STEP = 60;
/** The first place lies this far inside, past rounded corners. */
const EDGE = 8;

/** Whether the element is wholly on screen and nothing that can be touched lies over it. */
function isUncovered(element: Element, step: number) {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  if (right - left <= 2 * EDGE || bottom - top <= 2 * EDGE) return false;
  // An iPhone's keyboard lies over the page, which keeps its height below it.
  const seen = window.visualViewport;
  if (seen && bottom > seen.offsetTop + seen.height + 1) return false;
  const places = (from: number, to: number) => {
    const between = Array.from({ length: Math.ceil((to - from) / step) }, (_, at) => from + at * step);
    return [...between, to];
  };
  const columns = places(left + EDGE, right - EDGE);
  return places(top + EDGE, bottom - EDGE).every((y) =>
    // Outside the window there is no element at a place.
    columns.every((x) => element.contains(document.elementFromPoint(x, y))),
  );
}

/**
 * Whether the element is wholly on screen with no window, menu, button or message over it, looked at twice a second
 * while `watches`. The browser's own way (IntersectionObserver with `trackVisibility`) is Chromium's alone, and it says
 * no under a see-through layer that only decorates the page. With `atOnce` it says no in the same frame as a window, a
 * menu or a message comes, for an element that something outside the page lies over.
 */
export function useUncovered(ref: RefObject<Element | null>, watches: boolean, atOnce = false): boolean {
  const [uncovered, setUncovered] = useState(false);
  useEffect(() => {
    if (!watches) return;
    const look = () => setUncovered(!!ref.current && isUncovered(ref.current, STEP));
    look();
    const timer = setInterval(look, 500);
    let frame = 0;
    const changes = new MutationObserver(() => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        if (ref.current && !isUncovered(ref.current, WIDE_STEP)) setUncovered(false);
      });
    });
    if (atOnce) {
      changes.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style", "hidden", "open"],
      });
    }
    return () => {
      clearInterval(timer);
      changes.disconnect();
      cancelAnimationFrame(frame);
      setUncovered(false);
    };
  }, [ref, watches, atOnce]);
  return uncovered;
}
