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
 * The list in the sidebar shrinks into its top-bar button, speeding up as it goes, and the button glows and wiggles
 * like a home beacon. `go` puts it away at once, so the sidebar shuts (or shows what it showed before) while a
 * picture of the list flies home, not after it: zapping the list itself left a hole until it was gone, and only then
 * did the page slide shut. Reduced motion, or nothing to see: `go` alone.
 */
function zapHome(id: AsidePanelId, go: () => void) {
  const element = sidebarPanel();
  const slot = element?.parentElement;
  const shell = element?.closest<HTMLElement>('[data-component="AppShell"]');
  const button = document.querySelector<HTMLElement>(panelButtonSelector(id));
  if (!element || !slot || !shell || !button || reducedMotion() || !element.offsetWidth) {
    go();
    return;
  }
  const from = element.getBoundingClientRect();
  // Toward the button where it is now: the top bar grows into the sidebar's room while it closes, so the button
  // moves on the way and the picture follows it each frame, or it lands where the button was.
  const towardButton = (): Keyframe[] => {
    const home = button.getBoundingClientRect();
    const dx = home.left + home.width / 2 - (from.left + from.width / 2);
    const dy = home.top + home.height / 2 - (from.top + from.height / 2);
    return [
      { transform: "translate(0, 0) scale(1)", opacity: 1, borderRadius: "0px" },
      { transform: `translate(${dx}px, ${dy}px) scale(0.06)`, opacity: 0, borderRadius: "48px" },
    ];
  };
  // The picture: a copy of the list where it shows, over the page and the top bar, that nothing can reach.
  const picture = element.cloneNode(true) as HTMLElement;
  picture.removeAttribute("data-component");
  picture.setAttribute("aria-hidden", "true");
  picture.inert = true;
  picture.style.setProperty("--mari-right-panel-width", slot.style.getPropertyValue("--mari-right-panel-width"));
  Object.assign(picture.style, {
    position: "fixed",
    left: `${from.left}px`,
    top: `${from.top}px`,
    right: "auto",
    bottom: "auto",
    width: `${from.width}px`,
    height: `${from.height}px`,
    margin: "0",
    zIndex: "60",
    pointerEvents: "none",
    transition: "none",
  });
  shell.appendChild(picture);
  // The sidebar closes in the zap's time, not the later, gentler close of a panel that left for a window (globals.css).
  slot.dataset.asideZap = "";
  go();
  button.dataset.homeBeacon = "near";
  const zap = picture.animate(towardButton(), {
    duration: ZAP_MS,
    easing: "cubic-bezier(0.55, 0, 0.75, 0.2)",
    fill: "forwards",
  });
  let following = requestAnimationFrame(function follow() {
    (zap.effect as KeyframeEffect | null)?.setKeyframes(towardButton());
    following = requestAnimationFrame(follow);
  });
  const done = () => {
    cancelAnimationFrame(following);
    picture.remove();
    delete slot.dataset.asideZap;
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
  useEffect(
    () =>
      useUIStore.subscribe((state) => {
        if (!selectPanelAsideDone(state)) return;
        const { id, sidebarChanged } = state.panelAside!;
        // Changed meanwhile (out of the sidebar, or switched away and back): nothing to zap; the sidebar stays as it is.
        if (sidebarChanged || !selectPanelInSidebar(state, id)) {
          state.returnPanelAside();
          return;
        }
        zapHome(id, () => useUIStore.getState().returnPanelAside());
      }),
    [],
  );
}
