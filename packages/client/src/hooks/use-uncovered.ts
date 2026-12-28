import { useEffect, useState, type RefObject } from "react";

/**
 * Whether the element is wholly on screen with nothing drawn over it: no window, menu, message or keyboard. False until
 * the browser has looked.
 * ponytail: only Chromium looks for what covers an element (`trackVisibility`). WebKit answers for the screen's edges
 * alone. Upgrade path: ask document.elementFromPoint at the element's corners on a timer.
 */
export function useUncovered(ref: RefObject<Element | null>, watches: boolean): boolean {
  const [uncovered, setUncovered] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!watches || !element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const last = entries.at(-1) as IntersectionObserverEntry & { isVisible?: boolean };
        setUncovered(last.intersectionRatio > 0.98 && last.isVisible !== false);
      },
      // The DOM types leave out the two that Chromium has: it asks for at least 100 ms between its looks.
      { threshold: [0, 0.98, 1], trackVisibility: true, delay: 100 } as IntersectionObserverInit,
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, watches]);
  return uncovered;
}
