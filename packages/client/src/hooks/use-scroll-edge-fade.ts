import { useEffect, useState } from "react";

/**
 * Marks a sideways-scrolling row with `data-more-before` / `data-more-after` while it has more to scroll that way,
 * so CSS can fade that edge and the row reads as scrollable (QC panel 8, V-102: the phone Home pill row was cut
 * with no hint). Works in right-to-left too: "after" is the reading direction's end.
 */
export function useScrollEdgeFade<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  useEffect(() => {
    if (!el) return;
    const update = () => {
      const travelled = Math.abs(el.scrollLeft);
      const room = el.scrollWidth - el.clientWidth;
      el.toggleAttribute("data-more-before", travelled > 1);
      el.toggleAttribute("data-more-after", room - travelled > 1);
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    observer?.observe(el);
    for (const child of Array.from(el.children)) observer?.observe(child);
    return () => {
      el.removeEventListener("scroll", update);
      observer?.disconnect();
    };
  }, [el]);
  return setEl;
}
