import { useEffect, useState, type RefObject } from "react";

/** How far apart the places are that are looked at: a round button of 28 pixels, the smallest, never fits between. */
const STEP = 18;
/** The first place lies this far inside, past rounded corners. */
const EDGE = 8;

/** Whether the element is wholly on screen and nothing that can be touched lies over it. */
function isUncovered(element: Element) {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  if (right - left <= 2 * EDGE || bottom - top <= 2 * EDGE) return false;
  const places = (from: number, to: number) => {
    const between = Array.from({ length: Math.ceil((to - from) / STEP) }, (_, at) => from + at * STEP);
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
 * no under a see-through layer that only decorates the page.
 */
export function useUncovered(ref: RefObject<Element | null>, watches: boolean): boolean {
  const [uncovered, setUncovered] = useState(false);
  useEffect(() => {
    if (!watches) return;
    const look = () => setUncovered(!!ref.current && isUncovered(ref.current));
    look();
    const timer = setInterval(look, 500);
    return () => {
      clearInterval(timer);
      setUncovered(false);
    };
  }, [ref, watches]);
  return uncovered;
}
