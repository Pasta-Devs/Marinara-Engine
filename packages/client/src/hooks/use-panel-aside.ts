import { useCallback, useEffect } from "react";
import { panelButtonSelector } from "../components/layout/PanelFloatHost";
import { selectPanelAsideDone, selectPanelInSidebar, useUIStore, type AsidePanelId } from "../stores/ui.store";

/** Stepping aside, the list flies from its window into the sidebar this long. */
const FLY_IN_MS = 300;
/** Its editor closed, the list is zapped from the sidebar into its top-bar button this long. */
const ZAP_MS = 260;

const reducedMotion = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
    const to = restingRect(element);
    if (!to.width || !to.height) return;
    element.dataset.asideFlight = "";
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
 * The list in the sidebar shrinks into its top-bar button, speeding up as it goes, and the button glows and wiggles
 * like a home beacon; then `go` puts it away. Reduced motion, or nothing to see: `go` at once.
 */
function zapHome(id: AsidePanelId, go: () => void) {
  const element = sidebarPanel();
  const button = document.querySelector<HTMLElement>(panelButtonSelector(id));
  if (!element || !button || reducedMotion() || !element.offsetWidth) {
    go();
    return;
  }
  const from = element.getBoundingClientRect();
  const home = button.getBoundingClientRect();
  const dx = home.left + home.width / 2 - (from.left + from.width / 2);
  const dy = home.top + home.height / 2 - (from.top + from.height / 2);
  element.dataset.asideFlight = "";
  button.dataset.homeBeacon = "near";
  const zap = element.animate(
    [
      { transform: "translate(0, 0) scale(1)", opacity: 1, borderRadius: "0px" },
      { transform: `translate(${dx}px, ${dy}px) scale(0.06)`, opacity: 0, borderRadius: "48px" },
    ],
    { duration: ZAP_MS, easing: "cubic-bezier(0.55, 0, 0.75, 0.2)", fill: "forwards" },
  );
  let gone = false;
  const done = () => {
    if (gone) return;
    gone = true;
    go();
    // The sidebar shows what it showed before in this same element: visible again once that has rendered.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        zap.cancel();
        delete element.dataset.asideFlight;
      }),
    );
    window.setTimeout(() => {
      if (button.dataset.homeBeacon === "near") delete button.dataset.homeBeacon;
    }, 420);
  };
  zap.finished.then(done, done);
}

/**
 * #10122: an editor opener for a library panel. An item opened from the panel while its window floats free or full
 * screen opens its editor, and the window steps into the sidebar so the editor is not hidden under it; the store
 * decides whether it steps aside (not from a dock or the sidebar).
 */
export function useAsideOpener<A extends unknown[]>(id: AsidePanelId, open: (...args: A) => void) {
  return useCallback(
    (...args: A) => {
      const from = windowRect(id);
      open(...args);
      useUIStore.getState().stepPanelAside(id);
      const now = useUIStore.getState();
      if (from && now.panelAside?.id === id && selectPanelInSidebar(now, id)) flyIntoSidebar(from);
    },
    [id, open],
  );
}

/** #10122: once the editor a library window stepped aside for has closed, the panel is zapped back onto its button. */
export function usePanelAsideReturn() {
  useEffect(() => {
    let zapping = false;
    return useUIStore.subscribe((state) => {
      if (zapping || !selectPanelAsideDone(state)) return;
      const { id, sidebarChanged } = state.panelAside!;
      // Changed meanwhile (out of the sidebar, or switched away and back): nothing to zap; the sidebar stays as it is.
      if (sidebarChanged || !selectPanelInSidebar(state, id)) {
        state.returnPanelAside();
        return;
      }
      zapping = true;
      zapHome(id, () => {
        zapping = false;
        // An item opened from the list during the zap keeps it aside.
        if (selectPanelAsideDone(useUIStore.getState())) useUIStore.getState().returnPanelAside();
      });
    });
  }, []);
}
