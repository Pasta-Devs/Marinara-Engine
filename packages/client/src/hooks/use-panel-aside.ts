import { useCallback, useEffect } from "react";
import { afterHeldEditorLeave, heldEditorLeaves } from "../lib/editor-leave";
import { selectPanelAsideDone, selectPanelInSidebar, useUIStore, type AsidePanelId } from "../stores/ui.store";
import { REDUCED_MOTION_QUERY } from "./use-match-media";

/** Stepping aside, the list flies from its window into the sidebar this long. */
const FLY_IN_MS = 300;
/** Its editor closed, the list flies from the sidebar back into its window this long. */
const FLY_OUT_MS = 300;

const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia(REDUCED_MOTION_QUERY).matches;

const sidebarPanel = () => document.querySelector<HTMLElement>('[data-component="SidebarSlotPanel"]');

/** Where the panel's window shows now, or null while it does not. */
function windowRect(id: AsidePanelId): DOMRect | null {
  const panel = document.querySelector<HTMLElement>(`[data-panel-float="${id}"] .mari-snap-float__panel`);
  const rect = panel?.getBoundingClientRect();
  return rect && rect.width > 0 && rect.height > 0 ? rect : null;
}

/** The sidebar panel's box without the slide's translate (it may be sliding open). */
function restingRect(element: HTMLElement): DOMRect {
  const rect = element.getBoundingClientRect();
  const transform = getComputedStyle(element).transform;
  const matrix = transform && transform !== "none" ? new DOMMatrixReadOnly(transform) : null;
  return new DOMRect(
    rect.left - (matrix?.e ?? 0),
    rect.top - (matrix?.f ?? 0),
    element.offsetWidth,
    element.offsetHeight,
  );
}

/**
 * The list, now in the sidebar, starts as its window's shape where the window was and flies into its place there,
 * instead of the sidebar's slide. `data-aside-flight` lets it leave the slot's clip meanwhile (globals.css).
 */
function flyIntoSidebar(from: DOMRect) {
  if (reducedMotion()) return;
  // After the commit that moved the panel into the sidebar.
  requestAnimationFrame(() => {
    const element = sidebarPanel();
    if (!element) return;
    // Marked first: the sidebar then opens at once under the flight instead of sliding open itself, which a slow
    // editor mount starts late, so the list landed in a sidebar still opening (clipped and nudged).
    element.dataset.asideFlight = "";
    const to = restingRect(element);
    if (!to.width || !to.height) {
      delete element.dataset.asideFlight;
      return;
    }
    // Only the transform animates, so the flight stays on the compositor while the editor mounts.
    element.style.transformOrigin = "0 0";
    const flight = element.animate(
      [
        {
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`,
        },
        { transform: "translate(0, 0) scale(1)" },
      ],
      { duration: FLY_IN_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
    const done = () => {
      delete element.dataset.asideFlight;
      element.style.transformOrigin = "";
    };
    flight.finished.then(done, done);
  });
}

/**
 * #10141: its editor closed, the list leaves the sidebar the way it came: its window starts as the list's shape where
 * the list showed and flies back to its own place, open, instead of the window's usual entrance. `go` puts it back at
 * once, so the sidebar shuts (or shows what it showed before) in the flight's time. Reduced motion, or nothing to see:
 * `go` alone.
 */
function flyOutOfSidebar(id: AsidePanelId, go: () => void) {
  const element = sidebarPanel();
  const slot = element?.parentElement;
  if (!element || !slot || reducedMotion() || !element.offsetWidth) {
    go();
    return;
  }
  const from = element.getBoundingClientRect();
  // The sidebar closes in the flight's time, not the later, gentler close of a panel that left for a window
  // (globals.css), which left a copy of the list sliding away under the flight.
  slot.dataset.asideReturn = "";
  go();
  const cleanUp = () => delete slot.dataset.asideReturn;
  // After the commit that opened the window, before its first paint.
  requestAnimationFrame(() => {
    const panel = document.querySelector<HTMLElement>(`[data-panel-float="${id}"] .mari-snap-float__panel`);
    if (!panel) return cleanUp();
    // Its box from the vars it is placed by (an entrance's scale would skew a drawn rect), scaled around its own
    // origin (top centre).
    const style = getComputedStyle(panel);
    const to = {
      left: parseFloat(style.left),
      top: parseFloat(style.top),
      width: parseFloat(style.width),
      height: parseFloat(style.height),
    };
    if (![to.left, to.top, to.width, to.height].every(Number.isFinite) || !to.width || !to.height) return cleanUp();
    const [ox = to.width / 2, oy = 0] = style.transformOrigin.split(" ").map(parseFloat);
    const sx = from.width / to.width;
    const sy = from.height / to.height;
    const dx = from.left - to.left - ox * (1 - sx);
    const dy = from.top - to.top - oy * (1 - sy);
    // This flight is its entrance: the window's own (a fade and scale from its place) is dropped.
    for (const animation of panel.getAnimations()) animation.cancel();
    const flight = panel.animate(
      [{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transform: "translate(0, 0) scale(1)" }],
      { duration: FLY_OUT_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
    );
    flight.finished.then(cleanUp, cleanUp);
  });
}

/**
 * #10122: an editor opener for a library panel (or Connections, #10124). An item opened from the panel while its
 * window floats free or full screen opens its editor, and the window steps into the sidebar so the editor is not
 * hidden under it; the store decides whether it steps aside (not from a dock or the sidebar). An editor with unsaved
 * changes may hold the move (its leave warning): the window then steps aside only once the move goes ahead, and stays
 * as it is if you keep editing (#10147, CodeRabbit).
 */
export function useAsideOpener<A extends unknown[]>(id: AsidePanelId, open: (...args: A) => void) {
  return useCallback(
    (...args: A) => {
      const from = windowRect(id);
      const held = heldEditorLeaves();
      open(...args);
      if (heldEditorLeaves() !== held) afterHeldEditorLeave(() => stepAside(id, windowRect(id)));
      else stepAside(id, from);
    },
    [id, open],
  );
}

/** The editor opened: the window steps aside, flying from `from`, where it showed, into the sidebar. */
function stepAside(id: AsidePanelId, from: DOMRect | null) {
  useUIStore.getState().stepPanelAside(id);
  const now = useUIStore.getState();
  if (from && now.panelAside?.id === id && selectPanelInSidebar(now, id)) flyIntoSidebar(from);
}

/**
 * #10122: once the editor a window stepped aside for has closed, the panel goes back to its window: open, flying out of
 * the sidebar, while it was still there (#10141).
 */
export function usePanelAsideReturn() {
  useEffect(
    () =>
      useUIStore.subscribe((state) => {
        if (!selectPanelAsideDone(state)) return;
        const { id } = state.panelAside!;
        // Out of the sidebar meanwhile (another panel, Chats, closed): a closed window, nothing to fly; the sidebar stays
        // as it is.
        if (!selectPanelInSidebar(state, id)) {
          state.returnPanelAside();
          return;
        }
        flyOutOfSidebar(id, () => useUIStore.getState().returnPanelAside());
      }),
    [],
  );
}
