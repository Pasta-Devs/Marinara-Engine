// ──────────────────────────────────────────────
// Hook: the chat glides to its new place instead of jumping
//
// Opening or closing the Library, docked Chat settings or a window docked beside the chat resizes the chat area in
// one frame, and the room it then makes for a Tracker panel moves it again a frame or two later: the messages
// jumped twice (tester, Dec 9). This watches the chat area and, whenever it moves or resizes, slides the chat's
// content from where it was drawn to where it now sits (one glide, even when the second change comes mid-way). The
// picture and the layers over it are not moved: they stay put, full width, behind the chat.
// Not while the window itself is being resized (that follows the pointer) or with Reduce motion on.
// ──────────────────────────────────────────────
import { useLayoutEffect, type RefObject } from "react";
import { prefersReducedMotion } from "../lib/reduced-motion";

const GLIDE_MS = 240;
/**
 * The content holds still this long before it moves: the room made for a Tracker panel follows the panel's own
 * change a frame or two later, and within this wait both become one glide instead of one that turns back.
 */
const GLIDE_HOLD_MS = 50;
const GLIDE_EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
/** Under this the change isn't worth a glide (a scrollbar appearing, rounding). */
const MIN_SHIFT_PX = 2;
/** The chat's picture, weather and tint (globals.css keeps them full width under a Tracker panel). */
const STILL_LAYERS = '[data-mari-part="backdrop"], [data-mari-part="weather"], .rpg-overlay, .rpg-vignette';
/** The messages' column: it can move by more or less than the area does (it makes its own room for the panel). */
const COLUMN = '[data-roleplay-chat-column="true"]';

/**
 * Where the chat's message column starts, as drawn (its right end with Chat position on the right). The text lines
 * start there, so holding that edge steady and gliding it reads as the chat moving; the column's width changes at
 * once (its lines wrap again), which a glide of its middle showed as a jump of both edges.
 */
function anchorOf(area: HTMLElement): number {
  const rect = (area.querySelector<HTMLElement>(COLUMN) ?? area).getBoundingClientRect();
  return area.dataset.chatPosition === "right" ? rect.right : rect.left;
}

export function useChatGlide(areaRef: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area || typeof ResizeObserver === "undefined" || typeof area.animate !== "function") return;
    let anchor = anchorOf(area);
    let viewportWidth = window.innerWidth;
    let glides: Animation[] = [];

    // The column changes width on its own as it makes room for a Tracker panel (and mounts after the area).
    let column: HTMLElement | null = null;
    const watchColumn = () => {
      const next = area.querySelector<HTMLElement>(COLUMN);
      if (next === column) return;
      if (column) observer.unobserve(column);
      column = next;
      if (column) observer.observe(column);
    };

    // ResizeObserver calls back after layout and before paint, so the content never shows in its new place first.
    const observer = new ResizeObserver(() => {
      // Where a running glide has the column now, then where the column rests without it: the glide's offset.
      const drawn = anchorOf(area);
      for (const glide of glides) glide.cancel();
      glides = [];
      const next = anchorOf(area);
      const resized = window.innerWidth !== viewportWidth;
      viewportWidth = window.innerWidth;
      // From where it was last drawn (its old place, moved by the glide's offset) to its new place.
      const shift = anchor - next + (drawn - next);
      anchor = next;
      watchColumn();
      if (resized || Math.abs(shift) < MIN_SHIFT_PX || prefersReducedMotion()) return;
      for (const child of area.children) {
        if (!(child instanceof HTMLElement) || child.matches(STILL_LAYERS)) continue;
        glides.push(
          child.animate([{ translate: `${shift}px 0` }, { translate: "0 0" }], {
            duration: GLIDE_MS,
            delay: GLIDE_HOLD_MS,
            fill: "backwards",
            easing: GLIDE_EASE,
            // Added to the element's own translate, so a layer that has one keeps it.
            composite: "add",
          }),
        );
      }
    });
    observer.observe(area);
    watchColumn();
    return () => {
      observer.disconnect();
      for (const glide of glides) glide.cancel();
    };
  }, [areaRef]);
}
