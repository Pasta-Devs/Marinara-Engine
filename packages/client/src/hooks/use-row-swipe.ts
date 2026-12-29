import { useEffect, useState, type RefObject } from "react";
import { COARSE_POINTER_QUERY, matchesMediaQuery } from "./use-match-media";

// Only one row stays open at a time.
let closeOpenRow: (() => void) | null = null;

/** Swipe a row left to uncover its actions, on a touch screen. `ref` marks an element inside the row. */
export function useRowSwipe(ref: RefObject<HTMLElement | null>, width: number) {
  const [row, setRow] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const node = ref.current?.parentElement;
    if (!node || !matchesMediaQuery(COARSE_POINTER_QUERY)) return;
    setRow(node);
    let start: { x: number; y: number; from: number } | null = null;
    let offset = 0;
    let swiping = false;
    let swallowClick = false;
    const show = (next: number, settle: boolean) => {
      offset = next;
      node.style.setProperty("--row-swipe", `${next}px`);
      node.toggleAttribute("data-row-swiped", next !== 0);
      node.toggleAttribute("data-row-settling", settle);
    };
    const close = () => show(0, true);
    const onStart = (event: TouchEvent) => {
      swallowClick = false;
      swiping = false;
      const touch = event.touches.length === 1 ? event.touches[0] : undefined;
      start = touch ? { x: touch.clientX, y: touch.clientY, from: offset } : null;
    };
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      // A lifted row (hold to drag) belongs to the drag.
      if (!start || !touch || node.hasAttribute("data-drag-source")) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (!swiping) {
        if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        swiping = true;
        if (closeOpenRow && closeOpenRow !== close) closeOpenRow();
        closeOpenRow = close;
      }
      const raw = Math.min(0, start.from + dx);
      // Past the end the row drags on, but heavily.
      const next = raw < -width ? -width + (raw + width) * 0.2 : raw;
      // A tick where letting go would open it (Android; iOS has no web vibration).
      if (next < -width / 2 !== offset < -width / 2) navigator.vibrate?.(8);
      show(next, false);
    };
    const onEnd = () => {
      if (swiping) {
        swallowClick = true;
        show(offset < -width / 2 ? -width : 0, true);
      }
      start = null;
      swiping = false;
    };
    // The lift that ends a swipe is not a tap, and a tap on an open row only closes it.
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest("[data-row-swipe-actions]")) return;
      if (!swallowClick && offset === 0) return;
      event.preventDefault();
      event.stopPropagation();
      if (!swallowClick) close();
      swallowClick = false;
    };
    const onOutside = (event: TouchEvent) => {
      if (offset !== 0 && !node.contains(event.target as Node)) close();
    };
    node.ownerDocument.addEventListener("touchstart", onOutside, { passive: true });
    const previousTouchAction = node.style.touchAction;
    node.style.touchAction = "pan-y";
    node.setAttribute("data-row-swipe", "");
    node.addEventListener("touchstart", onStart, { passive: true });
    node.addEventListener("touchmove", onMove, { passive: true });
    node.addEventListener("touchend", onEnd);
    node.addEventListener("touchcancel", onEnd);
    node.addEventListener("click", onClick, true);
    return () => {
      node.ownerDocument.removeEventListener("touchstart", onOutside);
      node.style.touchAction = previousTouchAction;
      node.removeAttribute("data-row-swipe");
      close();
      node.removeEventListener("touchstart", onStart);
      node.removeEventListener("touchmove", onMove);
      node.removeEventListener("touchend", onEnd);
      node.removeEventListener("touchcancel", onEnd);
      node.removeEventListener("click", onClick, true);
      if (closeOpenRow === close) closeOpenRow = null;
    };
  }, [ref, width]);

  return { row, close: () => closeOpenRow?.() };
}
