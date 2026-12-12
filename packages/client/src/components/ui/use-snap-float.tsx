import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import type { ResizeEdge } from "../../lib/floating-window-layout";
import {
  areaMaxRect,
  clampFloatRect,
  dockDropFits,
  docksAfterDrop,
  docksSqueezedBy,
  docksOnSide,
  dockToLeave,
  earlierDocksWidth,
  floatDockWidth,
  middleDockCap,
  nearBeacon,
  middleResizeCap,
  middleSpare,
  otherDocksRoom,
  outsideDockWidth,
  resizeFloatDock,
  resizeFloatRect,
  SNAP_EDGE_PX,
  snapZoneAt,
  snapZoneRect,
  unsnapFloatRect,
  withSidebarRoom,
  type DockRoom,
  type DockSide,
  type FloatDocks,
  type FloatLimits,
  type FloatRect,
  type FloatView,
  type SnapZone,
} from "../../lib/snap-dock-layout";
import {
  isFloatPanel,
  selectOneSidebarOpen,
  selectSharedSidebarWidth,
  useUIStore,
  type UIState,
} from "../../stores/ui.store";
import { zapInto, zapReducedMotion } from "../../lib/zap-home";
import { floatDockSpace, writeFloatZonePreview } from "./FloatZonePreview";
import { WindowResizeGrip, isWindowResizeCorner } from "./WindowResizeGrip";
import { REDUCED_MOTION_QUERY } from "../../hooks/use-match-media";

/** Presses on these inside a header are clicks, not the start of a move. */
const HEADER_CONTROLS = "button, a, input, textarea, select, label, [role='tab'], [role='slider'], [contenteditable]";
/** A press has to travel this far before it moves the window, so a click on the header stays a click. */
const DRAG_THRESHOLD_PX = 4;
const EDGES: ResizeEdge[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
/** How far a panel has to be pulled before it tears off into a floating window, in rem: a deliberate pull. */
const TEAR_OFF_REM = 8.5;
/**
 * The rubber band before it tears (#10021): a pull of d shows R·d/(d+R), so it gives easily at first and resists
 * more the further it goes. R in rem.
 */
const TEAR_OFF_GIVE_REM = 1.5;
/** Released before it tore, it springs back with a wobble this long. */
const SPRING_BACK_MS = 450;
/** Torn off, the new window pops in this long. */
const TEAR_POP_MS = 220;
/** Torn out of a button, the new window grows out of it to under the pointer this long (#10047). */
const TEAR_GROW_MS = 260;
/** Leaving a place of another shape (a dock, full screen, the sidebar), the window morphs out of it this long. */
const LEAVE_MORPH_MS = 260;
/** Dropped on its home button, the window collapses into it this long before it goes home. */
const HOME_COLLAPSE_MS = 170;
/**
 * Out of a button, a fast pull has to go further before it tears, so a quick swipe across the top bar never pulls a
 * panel out: from the slow speed up to the fast one (px/ms), the tear distance grows by up to this share.
 */
const FLICK_SLOW_PX_MS = 0.5;
const FLICK_FAST_PX_MS = 2;
const FLICK_EXTRA = 0.5;
/** How quickly a flick's speed fades once the pointer slows, in ms: a pause lets it go, a release right after keeps it. */
const FLICK_MEMORY_MS = 100;

const prefersReducedMotion = () =>
  typeof window.matchMedia === "function" && window.matchMedia(REDUCED_MOTION_QUERY).matches;

/** Each pulled panel's running spring, so a new press stops it instead of fighting it. */
const springs = new WeakMap<HTMLElement, Animation>();

/**
 * A pulled panel let go before it tore springs back to its place: a damped wobble that overshoots about a fifth of
 * the pull, so a long pull wobbles more than a short one. Reduced motion: a plain snap.
 */
function springBack(panel: HTMLElement, from: { x: number; y: number }): Animation | null {
  panel.style.removeProperty("translate");
  if (prefersReducedMotion() || Math.hypot(from.x, from.y) < 1) return null;
  const steps = 18;
  const frames: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const k = i === steps ? 0 : Math.exp(-5 * t) * Math.cos(3 * Math.PI * t);
    frames.push({ translate: `${from.x * k}px ${from.y * k}px` });
  }
  const spring = panel.animate(frames, { duration: SPRING_BACK_MS, easing: "linear" });
  springs.set(panel, spring);
  return spring;
}

/** The click that follows a release on `element` is not a click: it ended a pull (#10047). */
function swallowClick(element: HTMLElement) {
  const swallow = (click: Event) => {
    click.preventDefault();
    click.stopPropagation();
  };
  element.addEventListener("click", swallow, { capture: true, once: true });
  // The click comes in the same task as the release, if at all.
  window.setTimeout(() => element.removeEventListener("click", swallow, { capture: true }), 0);
}

/**
 * A window's entrance under the pointer, waiting for it to render: `from` is the place it showed in before (a dock,
 * full screen, the sidebar, its own window), which it morphs out of; `out` is a button it grows out of when it showed
 * nowhere (a closed panel pulled out of its top-bar button); neither, it pops in.
 */
interface PendingPop {
  from?: FloatRect;
  out?: { x: number; y: number };
}

const rectOf = (rect: DOMRect): FloatRect => ({
  left: rect.left,
  top: rect.top,
  width: rect.width,
  height: rect.height,
});

/** A window's own panel: what the entrance and the collapse animate. */
const windowPanel = (hostRef: RefObject<HTMLElement | null>) =>
  hostRef.current?.querySelector<HTMLElement>(":scope > .mari-snap-float__panel, :scope > .mari-float-panel") ?? null;

/**
 * Where the panel's layout box is (its CSS place, before any scale) and the point it scales around. The vars it is
 * placed by give the box; a panel placed otherwise falls back to its drawn rect.
 */
function layoutBox(panel: HTMLElement) {
  const style = getComputedStyle(panel);
  const px = (value: string) => (value.endsWith("px") ? parseFloat(value) : NaN);
  let box: FloatRect = {
    left: px(style.left),
    top: px(style.top),
    width: px(style.width),
    height: px(style.height),
  };
  if (![box.left, box.top, box.width, box.height].every(Number.isFinite)) box = rectOf(panel.getBoundingClientRect());
  const [ox = box.width / 2, oy = 0] = style.transformOrigin.split(" ").map(parseFloat);
  return { box, ox, oy };
}

/**
 * The window that just tore off pops in under the pointer; torn out of a button, it grows out of that button instead
 * (`out`, the stretched button's centre), so it visibly comes from there. It starts when its window renders: in the
 * layout effect that draws it, before its first paint, so it never shows at full size first; or two frames on, for a
 * window that was already showing. The last keyframe is left out, so it settles at whatever scale its CSS gives it
 * (the held lift while moved, or none). Reduced motion: it is just there.
 */
function popIn(hostRef: RefObject<HTMLElement | null>, pendingRef: { current: PendingPop | null }, pop: PendingPop) {
  if (prefersReducedMotion()) return;
  pendingRef.current = pop;
  // A window already showing is drawn at its new place by the handler that called this: right after it, still
  // before the next paint. One that opens now is started by the layout effect that draws it; the frames are the
  // fallback.
  queueMicrotask(() => runPop(hostRef, pendingRef));
  requestAnimationFrame(() => requestAnimationFrame(() => runPop(hostRef, pendingRef)));
}

function runPop(hostRef: RefObject<HTMLElement | null>, pendingRef: { current: PendingPop | null }) {
  const pop = pendingRef.current;
  const panel = windowPanel(hostRef);
  if (!pop || !panel) return;
  pendingRef.current = null;
  if (pop.from) {
    // A shape morph (#10047): it starts as exactly the place it left, scaled to that shape around its own origin, and
    // grows into its window under the pointer (one keyframe at offset 0, so it ends at its own CSS). On `transform`, not `scale`: the held lift starts a CSS transition on
    // `scale` in the same frame, and a transition beats an animation of the same property. The lift composes with it.
    const { box, ox, oy } = layoutBox(panel);
    if (!(box.width > 0 && box.height > 0)) return;
    const sx = pop.from.width / box.width;
    const sy = pop.from.height / box.height;
    const dx = pop.from.left - (box.left + ox - sx * ox);
    const dy = pop.from.top - (box.top + oy - sy * oy);
    panel.animate(
      [
        {
          transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
          offset: 0,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        },
      ],
      {
        duration: LEAVE_MORPH_MS,
      },
    );
    return;
  }
  if (!pop.out) {
    panel.animate([{ scale: "0.9" }, { scale: "1.02", offset: 0.6 }], {
      duration: TEAR_POP_MS,
      easing: "ease-out",
    });
    return;
  }
  // It scales from its top centre (CSS), so that point starts on the button. The easing is per leg, not on the whole
  // run: eased as a whole, the grow leg was over in ~45ms of the 180 (#10047, Ylli's recording). Now the grow takes
  // about 190ms, and it settles to the held scale in the rest.
  const { box, ox, oy } = layoutBox(panel);
  const dx = pop.out.x - (box.left + ox);
  const dy = pop.out.y - (box.top + oy);
  panel.animate(
    [
      { translate: `${dx}px ${dy}px`, scale: "0.28", opacity: 0.35, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      { translate: "0px 0px", scale: "0.995", opacity: 1, offset: 0.72, easing: "ease-in-out" },
    ],
    { duration: TEAR_GROW_MS },
  );
}
/**
 * Dropped on its home button (#10047), the window collapses into it where it was let go, then goes home. The release
 * does not settle it (`leaving`), and it keeps its homing look (faded, smaller) meanwhile, so no CSS transition on
 * its place, scale or opacity fights the collapse. Reduced motion: it goes home at once.
 */
function collapseHome(hostRef: RefObject<HTMLElement | null>, home: DOMRect, go: () => void) {
  const host = hostRef.current;
  const panel = windowPanel(hostRef);
  if (!host || !panel || prefersReducedMotion()) {
    go();
    return;
  }
  host.dataset.snapFloatHoming = "";
  const { box, ox, oy } = layoutBox(panel);
  const style = getComputedStyle(panel);
  // The homing scale is already on it, around the same origin: the transform's move is in its scaled space.
  const lift = style.scale === "none" ? 1 : parseFloat(style.scale) || 1;
  const dx = (home.left + home.width / 2 - (box.left + ox)) / lift;
  const dy = (home.top + home.height / 2 - (box.top + oy)) / lift;
  const collapse = panel.animate(
    [
      { transform: "none", opacity: style.opacity },
      { transform: `translate(${dx}px, ${dy}px) scale(${0.12 / lift})`, opacity: 0 },
    ],
    { duration: HOME_COLLAPSE_MS, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
  );
  let gone = false;
  const done = () => {
    if (gone) return;
    gone = true;
    go();
    // It unmounts once home; if it stays (a store that keeps it showing), it must not stay invisible or faded.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        collapse.cancel();
        delete host.dataset.snapFloatHoming;
      }),
    );
  };
  collapse.finished.then(done, done);
}

/** How long a dropped window glides into its place (matches the CSS transition). */
const SETTLE_MS = 200;

export const floatRemPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/** AppShell sends it when the full-width top bar comes, goes or changes height: the docks start below it. */
export const FLOAT_VIEW_CHANGE_EVENT = "mari:float-view-change";

/**
 * The viewport, and the bottom of the app's top bar, which the whole-screen zone stays below. While the bar spans
 * the whole window (AppShell), the side docks start below it too.
 */
export const readFloatView = (): FloatView => {
  const bar = document.querySelector('[data-component="TopBar"]');
  const top = bar?.getBoundingClientRect().bottom ?? 0;
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    top,
    ...(bar?.closest("[data-full-width-top-bar]") ? { dockTop: top } : {}),
  };
};

/**
 * The panel and the resize frame, which are drawn where the host's rectangle says. The rectangle is written on these
 * inline, not as custom properties on the host: a custom property is inherited by everything under the host, so each
 * move restyled the whole window (Prof. Mari's thread, in Firefox) and the drag slowed as the thread grew.
 */
const DRAWN_BOXES =
  ":scope > .mari-snap-float__panel, :scope > .mari-float-panel, :scope > .mari-snap-float__frame, :scope > .mari-float-frame";

/**
 * The boxes each host's rectangle was written on. A box can stop matching `DRAWN_BOXES` before it is cleared (Prof.
 * Mari's panel loses `mari-float-panel` in the same commit that stops her floating), so clearing goes by this list.
 */
const writtenBoxes = new WeakMap<HTMLElement, Set<HTMLElement>>();

function writeRect(host: HTMLElement | null, rect: FloatRect) {
  if (!host) return;
  const written = writtenBoxes.get(host) ?? new Set<HTMLElement>();
  writtenBoxes.set(host, written);
  for (const box of host.querySelectorAll<HTMLElement>(DRAWN_BOXES)) {
    written.add(box);
    box.style.left = `${rect.left}px`;
    box.style.top = `${rect.top}px`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;
  }
}

function clearRect(host: HTMLElement | null) {
  if (!host) return;
  for (const box of writtenBoxes.get(host) ?? []) {
    for (const name of ["left", "top", "width", "height"]) box.style.removeProperty(name);
  }
  writtenBoxes.delete(host);
}

/** Where a snapping window is: its free rectangle, the zone it snapped to, and its side dock's width. */
export interface SnapFloatPlace {
  rect: FloatRect | null;
  zone: SnapZone | null;
  dockWidth: number | null;
}

export interface SnapFloatOptions {
  /** Its id in the dock registry (`ui.store` `floatDocks`). */
  dockId: string;
  limits: FloatLimits;
  /** Floating and shown: only then is its rectangle written and its dock reserved. */
  active: boolean;
  /** The element whose panel and resize frame (its direct children) are drawn at its rectangle. */
  hostRef: RefObject<HTMLElement | null>;
  /** Its place as the store holds it (subscribed, so a change redraws it). */
  place: SnapFloatPlace;
  /** The same, read live: gestures commit through the store and read back what it says. */
  readPlace: () => SnapFloatPlace;
  setPlace: (rect: FloatRect, zone: SnapZone | null) => void;
  setDockWidth: (width: number) => void;
  /** Where its first float opens. */
  startRect: (view: FloatView, remPx: number) => FloatRect;
  /**
   * A panel the window can be pulled out of while it is not floating (Prof. Mari's editor companion). The pull
   * resists until it tears; `onTear` then makes it float at `origin`, under the pointer.
   */
  tearOff?: {
    enabled: boolean;
    panelRef: RefObject<HTMLElement | null>;
    onTear: (origin: FloatRect) => void;
    /** Torn off and let go near where it tore from, in the same press (#10024): it goes home instead. */
    onReattach?: () => void;
  };
  /**
   * A zone that means something else here (the left edge beside an editor is Mari's companion place): `preview`
   * returns the outline to draw instead, or null for the zone's own; `drop` returns true when it handled the drop.
   */
  zoneTarget?: {
    preview: (zone: SnapZone, gesture: ZoneGesture) => FloatRect | null;
    drop: (zone: SnapZone, gesture: ZoneGesture) => boolean;
  };
  /**
   * Its way home while it is held (#10047): the button found by `selector` lights up, and a drop near it calls
   * `onDrop` instead of landing in a zone.
   */
  homeBeacon?: {
    selector: string;
    onDrop: () => void;
  };
  /**
   * Its entrance and exit when it opens or closes (#10080): docked at a side, it slides in from its screen edge with
   * the app's room for it and back out; free, it fades and scales in and out. While `exiting`, the host keeps it drawn
   * (no longer `active`: its dock is already given back, so the room shrinks with it); `onExited` says it is gone.
   * Left out, it just appears and goes (Prof. Mari: the omnibar opens and closes her).
   */
  presence?: {
    exiting: boolean;
    onExited: () => void;
    /**
     * Its top-bar button while it is on screen (#10240): closed, the window zaps into it (lib/zap-home) instead of
     * sliding or fading out. Read when it starts to close.
     */
    home?: () => HTMLElement | null;
  };
}

/** A docked window's slide in and out: the room's own (`.mari-dock-space` in globals.css), so they move as one. */
export const DOCK_SLIDE_MS = 220;
const DOCK_SLIDE_EASE = "cubic-bezier(0.16, 1, 0.3, 1)";
/** A free window's fade and scale in, and out. */
const FREE_IN_MS = 180;
const FREE_OUT_MS = 140;
const FREE_SCALE = "scale(0.96)";

/**
 * Where a closed window is, seen from where it shows: past its screen edge when docked (past the docks outside it too,
 * so an inner dock leaves by the edge instead of under its neighbour), faded and smaller when free.
 */
const awayFrame = (zone: SnapZone | null, outside: number): Keyframe =>
  zone === "left" || zone === "right"
    ? { transform: `translateX(calc(${zone === "left" ? "-100% - " : "100% + "}${outside}px))` }
    : { transform: FREE_SCALE, opacity: 0 };

/**
 * A press that pulls the window out of something other than its own header (#10047: its top-bar button). That element
 * gives under the pull like the sidebar does, then the window tears off under the pointer, floating or not before.
 */
export interface SnapFloatPull {
  element: HTMLElement;
  /** How far it is pulled before it tears, in rem. */
  tearRem: number;
  /** The rubber band's R in rem (TEAR_OFF_GIVE_REM): smaller is stiffer. */
  giveRem: number;
  /** Where the panel shows now while its window does not (the sidebar it is open in): it morphs out of there. */
  source?: HTMLElement | null;
}

/** The press a zone target sees: `tornOff` while the window has just been pulled out of its panel by this press. */
export interface ZoneGesture {
  tornOff: boolean;
}

/** What the other windows' docks leave this one (#10004), from the registry. */
interface DockContext {
  /** The docks between it and the screen edge on its side: where its side dock starts. */
  outside: number;
  /** The docks ranked before it, on both sides: its dock gets at most half of what they leave. */
  taken: number;
  /** The other docks on each side: free, it stays between them, and their inner edges are its snap edges. */
  room: DockRoom;
  /** What the full-screen zone leaves: the other docks and the open sidebar (withSidebarRoom, #10021). */
  maxRoom: DockRoom;
  /** What the docks may take between them, so the top bar keeps its whole row (middleSpare, #10024). */
  spare: number;
  /** Its side dock's widest, for the same reason (middleDockCap). */
  cap: number;
}

/** The one sidebar on its side, as AppShell reserves it: its shared width while it shows, else nothing. */
const readSidebar = (state: UIState): { side: DockSide; width: number } => ({
  side: state.sidebarSide,
  width: selectOneSidebarOpen(state) ? selectSharedSidebarWidth(state) : 0,
});

/**
 * The docks a window's own side dock sits beside. A floating panel takes its side from another panel (one panel per
 * zone, #10024), so only the docks that are not panels count (Prof. Mari's, outermost); she sits beside them all.
 */
const dockNeighbours = (docks: FloatDocks, dockId: string): FloatDocks =>
  isFloatPanel(dockId)
    ? Object.fromEntries(Object.entries(docks).filter(([id]) => id === dockId || !isFloatPanel(id)))
    : docks;

const dockContext = (
  docks: FloatDocks,
  dockId: string,
  zone: SnapZone | null,
  sidebar: { side: DockSide; width: number },
  spare: number,
  min: number,
): DockContext => {
  const room = otherDocksRoom(docks, dockId);
  const neighbours = dockNeighbours(docks, dockId);
  return {
    outside: zone === "left" || zone === "right" ? outsideDockWidth(neighbours, dockId, zone) : 0,
    taken: earlierDocksWidth(neighbours, dockId),
    room,
    maxRoom: withSidebarRoom(room, sidebar),
    spare,
    cap: middleDockCap(docks, dockId, min, spare),
  };
};

const readDocks = () => useUIStore.getState().floatDocks;

/** Read now, from the store and the screen. `min` is the window's narrowest (FloatLimits.minWidth). */
const readDockContext = (dockId: string, zone: SnapZone | null, min: number) => {
  const state = useUIStore.getState();
  const sidebar = readSidebar(state);
  const spare = middleSpare(window.innerWidth, sidebar.width, state.topbarNeed);
  return dockContext(state.floatDocks, dockId, zone, sidebar, spare, min);
};

/** How far from its button a held panel counts as home (#10047): generous, so it is no needle's eye. */
const HOME_BEACON_REACH_REM = 5;

/** How far a docked panel moves in while Prof. Mari hovers its edge: she will squeeze in outside it (#10047). */
const SQUEEZE_NUDGE_REM = 1.5;

const dockHost = (id: string) => document.querySelector<HTMLElement>(`[data-float-dock-id="${CSS.escape(id)}"]`);

/** The hosts of the windows docked further in on a side than this one: they sit against its width. */
const followerHosts = (dockId: string, side: "left" | "right"): HTMLElement[] => {
  const onSide = docksOnSide(useUIStore.getState().floatDocks, side);
  const mine = onSide.findIndex((dock) => dock.id === dockId);
  return onSide
    .slice(mine + 1)
    .map((dock) => document.querySelector<HTMLElement>(`[data-float-dock-id="${CSS.escape(dock.id)}"]`))
    .filter((host): host is HTMLElement => host !== null);
};

/**
 * A floating window that moves, resizes and snaps like Prof. Mari's (#9818, shared by #10004). It is dragged by its
 * header, resized from its edges, and snaps to the left half, the right half or the whole screen when dropped at
 * that edge. Docked at a side, the app makes room for it (AppShell reads `floatDocks`), beside the docks that sit
 * outside it (FLOAT_DOCK_ORDER).
 */
export function useSnapFloat({
  dockId,
  limits,
  active,
  hostRef,
  place,
  readPlace,
  setPlace,
  setDockWidth,
  startRect,
  tearOff,
  zoneTarget,
  homeBeacon,
  presence,
}: SnapFloatOptions) {
  const [view, setView] = useState(readFloatView);
  // The outline of the zone a drag would drop it into, drawn under it. Moved by hand, never by React state.
  const previewRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const { zone } = place;
  // The other windows' docks (DockContext). Subscribed as numbers, so it follows them and nothing else.
  const outside = useUIStore((s) =>
    zone === "left" || zone === "right" ? outsideDockWidth(dockNeighbours(s.floatDocks, dockId), dockId, zone) : 0,
  );
  const taken = useUIStore((s) => earlierDocksWidth(dockNeighbours(s.floatDocks, dockId), dockId));
  const roomLeft = useUIStore((s) => otherDocksRoom(s.floatDocks, dockId).left);
  const roomRight = useUIStore((s) => otherDocksRoom(s.floatDocks, dockId).right);
  // The open sidebar, which the full-screen zone stops at (#10021). Numbers, like the docks.
  const sidebarSide = useUIStore((s) => s.sidebarSide);
  const sidebarWidth = useUIStore((s) => readSidebar(s).width);
  // The app's middle keeps the top bar's whole row (#10024): what the docks may take, and this one's widest.
  const spare = useUIStore((s) => middleSpare(view.width, readSidebar(s).width, s.topbarNeed));
  const cap = useUIStore((s) => middleDockCap(s.floatDocks, dockId, limits.minWidth, spare));

  // A layout effect: a window resized while it was elsewhere must not paint one frame at the old size.
  useLayoutEffect(() => {
    if (!active) return;
    const onResize = () => setView(readFloatView());
    onResize();
    window.addEventListener("resize", onResize);
    window.addEventListener(FLOAT_VIEW_CHANGE_EVENT, onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener(FLOAT_VIEW_CHANGE_EVENT, onResize);
    };
  }, [active]);

  const drawnRect = (at: SnapFloatPlace, atView: FloatView, docks: DockContext): FloatRect => {
    const remPx = floatRemPx();
    if (at.zone === "max") return areaMaxRect(atView, docks.maxRoom);
    if (at.zone)
      return snapZoneRect(
        at.zone,
        atView,
        floatDockWidth(at.dockWidth, atView, remPx, limits, docks.taken, docks.cap),
        docks.outside,
      );
    // Free, it floats over the docks, like over the sidebar (#10047): only the screen bounds it. Clamped when drawn,
    // not saved, so a window left off screen by a smaller screen gets its place back.
    return clampFloatRect(at.rect ?? startRect(atView, remPx), atView, limits);
  };
  const room = { left: roomLeft, right: roomRight };
  const drawn = drawnRect(place, view, {
    outside,
    taken,
    room,
    maxRoom: withSidebarRoom(room, { side: sidebarSide, width: sidebarWidth }),
    spare,
    cap,
  });
  const drawnRef = useRef(drawn);
  drawnRef.current = drawn;
  const { left, top, width, height } = drawn;
  // One gesture at a time: a second press (another finger, a pen) while one runs is ignored.
  const gestureRef = useRef(false);
  // A window collapsing into its home button takes no new press until it is home: that would hand the new gesture a
  // window about to go to the sidebar, and its arrival would cut the gesture off.
  const homingRef = useRef(false);
  // What the running gesture last drew, and whether it lifts the window (held while moved).
  const liveRef = useRef<{ rect: FloatRect | null; moving: boolean; leaving?: boolean }>({ rect: null, moving: false });
  // A tear-off's entrance, started when its window renders (popIn).
  const pendingPopRef = useRef<PendingPop | null>(null);
  // A zone change that is not this window's own gesture (another panel took its zone, #10024) glides it to its new
  // place instead of jumping. Runs before the rect is written, in the same commit.
  const zoneRef = useRef(zone);
  useLayoutEffect(() => {
    const before = zoneRef.current;
    zoneRef.current = zone;
    const host = hostRef.current;
    if (!active || before === zone || gestureRef.current || !host) return;
    host.dataset.floatSettling = "true";
    const timer = window.setTimeout(() => delete host.dataset.floatSettling, SETTLE_MS + 50);
    // Cut short (closed, or moved again), it stops gliding too: a window kept drawn would otherwise glide every
    // later resize behind the pointer (#10081 review).
    return () => {
      window.clearTimeout(timer);
      delete host.dataset.floatSettling;
    };
  }, [active, zone, hostRef]);
  const exiting = presence?.exiting ?? false;
  useLayoutEffect(() => {
    // Leaving, it keeps its place until it is gone (presence).
    if (!active) return exiting ? undefined : clearRect(hostRef.current);
    // A tear-off opens the window mid-drag (#10021): until the release it is drawn where the drag has it, not at its
    // tear-off place, and it is held up like any moved window.
    if (gestureRef.current) {
      const live = liveRef.current;
      if (live.rect) writeRect(hostRef.current, live.rect);
      if (live.moving && hostRef.current) hostRef.current.dataset.snapFloatMoving = "";
      // After the handler that tore it has drawn it where the pointer is, still before its first paint.
      queueMicrotask(() => runPop(hostRef, pendingPopRef));
      return;
    }
    writeRect(hostRef.current, { left, top, width, height });
  }, [active, exiting, left, top, width, height, hostRef]);

  // Opened or closed (#10080, presence): after the rect is written, before the first paint. Only a plain open: a
  // tear-off has its own entrance (popIn). One keyframe, so each ends at the window's own CSS; reopened while it was
  // still leaving, it comes back from wherever the exit had got to. Any opening ends a running exit, a tear-off too:
  // its fill would otherwise hold the window away again once the tear-off's own entrance ends.
  const exitRef = useRef<Animation | null>(null);
  const shownRef = useRef(active);
  const presenceRef = useRef(presence);
  presenceRef.current = presence;
  useLayoutEffect(() => {
    const was = shownRef.current;
    shownRef.current = active;
    if (!presenceRef.current || !active || was) return;
    const panel = windowPanel(hostRef);
    const exit = exitRef.current;
    exitRef.current = null;
    let from: Keyframe = awayFrame(zone, outside);
    if (panel && exit) {
      const style = getComputedStyle(panel);
      from = { transform: style.transform === "none" ? "none" : style.transform, opacity: style.opacity };
    }
    exit?.cancel();
    if (!panel || gestureRef.current || pendingPopRef.current || prefersReducedMotion()) return;
    const docked = zone === "left" || zone === "right";
    panel.animate([{ ...from, offset: 0 }], {
      duration: docked ? DOCK_SLIDE_MS : FREE_IN_MS,
      easing: DOCK_SLIDE_EASE,
    });
    // Only on opening: a zone change while open glides it (floatSettling).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, hostRef]);
  useLayoutEffect(() => {
    if (!exiting) return;
    const panel = windowPanel(hostRef);
    const done = () => presenceRef.current?.onExited();
    if (!panel || prefersReducedMotion()) return done();
    const docked = zone === "left" || zone === "right";
    // #10240: with its button on screen, it zaps into it, docked or free; the room a dock gave back opens meanwhile.
    // Reduce Ambient Animations & Effects keeps the plain exit.
    const home = zapReducedMotion() ? null : (presenceRef.current?.home?.() ?? null);
    const exit = home
      ? zapInto(panel, home, layoutBox(panel))
      : panel.animate([awayFrame(zone, outside)], {
          duration: docked ? DOCK_SLIDE_MS : FREE_OUT_MS,
          easing: docked ? DOCK_SLIDE_EASE : "cubic-bezier(0.4, 0, 1, 1)",
          fill: "forwards",
        });
    exitRef.current = exit;
    // Cancelled (reopened mid-exit): it stays. Finished, it is gone, and the next opening starts from away again.
    exit.finished.then(
      () => {
        if (exitRef.current === exit) exitRef.current = null;
        done();
      },
      () => {},
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exiting, hostRef]);

  // Docked at a side, the app makes room for it like a third sidebar. Cleared whenever it stops showing, so the app
  // never stays pushed with nothing there.
  const dockSide = active && (zone === "left" || zone === "right") ? zone : null;
  // Left only when it stops docking: a new width updates its entry in place, so it keeps its place in the docking
  // order the room for the top bar goes by (middleDockCap, #10024).
  useLayoutEffect(() => {
    if (!dockSide) return;
    return () => useUIStore.getState().setFloatDock(dockId, null);
  }, [dockId, dockSide]);
  useLayoutEffect(() => {
    if (!dockSide) return;
    useUIStore.getState().setFloatDock(dockId, { side: dockSide, width, min: limits.minWidth });
  }, [dockId, dockSide, width, limits.minWidth]);

  // The room for the docks shrank (a narrower screen, the sidebar opened or widened) and they no longer fit at their
  // minimum: the last one docked glides out to its free place, so the top bar keeps its row (#10024). Prof. Mari
  // never leaves (dockToLeave).
  const leaving = useUIStore((s) => dockSide !== null && dockToLeave(s.floatDocks, spare) === dockId);
  useEffect(() => {
    if (!leaving || gestureRef.current) return;
    // Decided from the store after the commit, not from this render: in a swap the panel leaving the side is still
    // registered when the one taking it first renders.
    const state = useUIStore.getState();
    const now = middleSpare(window.innerWidth, readSidebar(state).width, state.topbarNeed);
    if (dockToLeave(state.floatDocks, now) !== dockId) return;
    const at = readPlace();
    if (at.zone !== "left" && at.zone !== "right") return;
    setPlace(at.rect ?? startRect(readFloatView(), floatRemPx()), null);
  }, [leaving, dockId, readPlace, setPlace, startRect]);

  // Marks its host, so a dock further out can carry it along while it is resized (followerHosts).
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!active || !host) return;
    host.dataset.floatDockId = dockId;
    return () => {
      delete host.dataset.floatDockId;
      host.style.removeProperty("translate");
    };
  }, [active, dockId, hostRef]);

  // A gesture can outlive floating (Ctrl+K to Search mid-drag): its end must not reserve the dock again.
  const activeRef = useRef(active);
  activeRef.current = active;
  const abortRef = useRef<(() => void) | null>(null);
  // Only on leaving: a tear-off becomes active mid-gesture and must keep going.
  useLayoutEffect(() => {
    if (!active) return;
    return () => abortRef.current?.();
  }, [active]);

  /**
   * Runs one pointer gesture on `handle`; `onMove` returns the rectangle to draw, `onEnd` commits it. A gesture
   * that ends without a release that moved it (cancelled, capture lost, a click) calls `onCancel` instead.
   * `releaseOnly`: a release with nothing drawn yet still counts, when `onMove` tells a click from a move itself.
   */
  const track = (
    event: PointerEvent<HTMLElement>,
    onMove: (move: globalThis.PointerEvent) => FloatRect | null,
    onEnd: (last: FloatRect) => void,
    onCancel?: () => void,
    releaseOnly = false,
  ) => {
    const handle = event.currentTarget;
    const pointerId = event.pointerId;
    // First: capture throws for a pointer that is already gone, and the window must not stay locked in a gesture.
    handle.setPointerCapture(pointerId);
    gestureRef.current = true;
    liveRef.current = { rect: null, moving: false };
    let last: FloatRect | null = null;
    // What holds the press: the handle, or the body once the handle has left the page mid-gesture (#10065).
    let holder: HTMLElement = handle;
    const listen = (element: HTMLElement) => {
      element.addEventListener("pointermove", move);
      element.addEventListener("pointerup", end);
      element.addEventListener("pointercancel", end);
      // Capture can be lost without a pointerup (the window loses focus mid-drag): end the gesture there too.
      element.addEventListener("lostpointercapture", end);
    };
    const unlisten = (element: HTMLElement) => {
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", end);
      element.removeEventListener("pointercancel", end);
      element.removeEventListener("lostpointercapture", end);
    };
    // The handle can leave the page while it is held: Chats' own header goes when the list moves into the window it
    // was torn into. The browser then drops the capture and tells only the document, so the release would never
    // arrive and the window would stay locked mid-drag. The body takes the press over instead.
    const orphaned = (lost: Event) => {
      if (!(lost instanceof globalThis.PointerEvent) || lost.pointerId !== pointerId || lost.target !== document)
        return;
      if (holder !== handle || handle.isConnected) return;
      unlisten(handle);
      try {
        document.body.setPointerCapture(pointerId);
      } catch {
        end(lost);
        return;
      }
      holder = document.body;
      listen(holder);
    };
    const stop = () => {
      unlisten(holder);
      if (holder !== handle) unlisten(handle);
      document.removeEventListener("lostpointercapture", orphaned);
      gestureRef.current = false;
      abortRef.current = null;
      if (hostRef.current) delete hostRef.current.dataset.snapFloatMoving;
      setDragging(false);
    };
    const move = (next: globalThis.PointerEvent) => {
      if (next.pointerId !== pointerId) return;
      const rect = onMove(next);
      if (!rect) return;
      if (!last) setDragging(true);
      last = rect;
      liveRef.current.rect = rect;
      writeRect(hostRef.current, rect);
    };
    const end = (up: Event) => {
      if (up instanceof globalThis.PointerEvent && up.pointerId !== pointerId) return;
      // Moves are coalesced per frame, so the release point can be past the last move: take it into account. The
      // header's gesture also takes it when nothing was drawn yet (a quick pull past the tear-off distance tears on the
      // release, #10024); a resize handle clicked without a move stays a click.
      const final =
        up.type === "pointerup" && (last || releaseOnly) ? (onMove(up as globalThis.PointerEvent) ?? last) : null;
      stop();
      if (final) onEnd(final);
      else onCancel?.();
      // Collapsing into its home button (collapseHome): it goes home from where it was let go, not via its place.
      if (liveRef.current.leaving) return;
      // Draw what the store now says. A drop into the zone it was already in changes nothing the layout effect
      // watches, so without this it would stay where the drag left it. It glides there.
      const now = readPlace();
      const settled = drawnRect(now, readFloatView(), readDockContext(dockId, now.zone, limits.minWidth));
      const host = hostRef.current;
      if (host) {
        host.dataset.floatSettling = "true";
        window.setTimeout(() => delete host.dataset.floatSettling, SETTLE_MS + 50);
      }
      writeRect(host, settled);
      // The outline melts into where it landed.
      writeFloatZonePreview(previewRef.current, settled, false);
    };
    listen(handle);
    document.addEventListener("lostpointercapture", orphaned);
    // The window went away mid-gesture: it ends as cancelled, so nothing it changed for the gesture stays behind.
    abortRef.current = () => {
      stop();
      onCancel?.();
    };
  };

  /** Starts a move or pull with this press; false when it does not take it (another one runs, a control, ...). */
  const onHeaderPointerDown = (event: PointerEvent<HTMLElement>, from?: SnapFloatPull): boolean => {
    if (
      !(active || tearOff?.enabled || from) ||
      gestureRef.current ||
      homingRef.current ||
      event.button !== 0 ||
      (!from && (event.target as Element).closest(HEADER_CONTROLS))
    )
      return false;
    // No text selection or focus change while it is moved.
    event.preventDefault();
    const view = readFloatView();
    const remPx = floatRemPx();
    const at = readPlace();
    // Other windows do not dock or leave while this one moves; only its own dock changes, and it is not counted.
    const { taken: takenAtStart } = readDockContext(dockId, null, limits.minWidth);
    const startX = event.clientX;
    const startY = event.clientY;
    const panel = from?.element ?? tearOff?.panelRef.current ?? null;
    // A torn-off panel is drawn where it is; it has to tear off before it moves. Pulled out of something else, the
    // window tears off too, floating or not: it jumps under the pointer.
    const tearing = panel !== null && (from !== undefined || !active);
    let torn = !tearing;
    const panelRect = tearing ? panel.getBoundingClientRect() : null;
    // Where it shows now, if anywhere but the panel it tears out of: its own window, or (pulled out of a button) the
    // sidebar it is open in. It morphs out of there.
    const shownAt: FloatRect | null = active
      ? { ...drawnRef.current }
      : from?.source
        ? rectOf(from.source.getBoundingClientRect())
        : null;
    const start: FloatRect = panelRect
      ? { left: panelRect.left, top: panelRect.top, width: panelRect.width, height: panelRect.height }
      : drawnRef.current;
    // A snapped (or torn-off) window leaves its place at its free size, still under the pointer.
    // Pulled out of a button at the screen's edge, it is not clamped here: each move is, so once the pointer leaves the
    // edge the window sits under it at the same share as on the button.
    const unsnapped =
      at.zone || tearing ? unsnapFloatRect(at.rect ?? startRect(view, remPx), start, { x: startX, y: startY }) : start;
    const origin = at.zone || (tearing && !from) ? clampFloatRect(unsnapped, view, limits) : unsnapped;
    // Leaving a side dock gives the app its room back at once, not on release.
    const fromDock = active && (at.zone === "left" || at.zone === "right");
    const tearPx = (from?.tearRem ?? TEAR_OFF_REM) * remPx;
    const giveR = (from?.giveRem ?? TEAR_OFF_GIVE_REM) * remPx;
    let give = { x: 0, y: 0 };
    const releaseGive = () => panel?.style.removeProperty("translate");
    // While pulled, the panel is marked, so its place can lift it like a card (CSS); unmarked once it is back.
    const endPull = () => {
      if (panel) delete panel.dataset.snapFloatPulling;
    };
    if (tearing) springs.get(panel)?.cancel();
    // Where the pointer was last, from the press: the release decides tear, reattach or spring back from it.
    let pulled = { x: 0, y: 0 };
    // How fast the pointer has moved lately (px/ms): it jumps to a faster move at once and fades by time, so a flick
    // of a few frames counts in full, the release right after it (no move of its own) keeps it, and only a pause lets
    // it go. Out of a button, a flick needs a longer pull.
    let speed = 0;
    let movedAt = event.timeStamp;
    // Whether the pointer ever went past the drag threshold: a tug brought back to the press point is still no click.
    let tugged = false;
    const giveAt = (dx: number, dy: number) => {
      const k = giveR / (Math.hypot(dx, dy) + giveR);
      return { x: dx * k, y: dy * k };
    };
    let target: SnapZone | null = null;
    let moved = false;
    // The docked panels nudged in while this window hovers their edge to squeeze in outside them (docksSqueezedBy).
    let squeezed: { hosts: HTMLElement[]; key: string } = { hosts: [], key: "" };
    const squeeze = (ids: string[], side: DockSide | null) => {
      const key = side ? `${side}:${ids.join(",")}` : "";
      if (key === squeezed.key) return;
      const glide = !window.matchMedia(REDUCED_MOTION_QUERY).matches;
      for (const host of squeezed.hosts) host.style.removeProperty("translate");
      const hosts = side ? ids.map(dockHost).filter((host): host is HTMLElement => host !== null) : [];
      const by = SQUEEZE_NUDGE_REM * remPx * (side === "left" ? 1 : -1);
      for (const host of hosts) {
        if (glide) host.style.transition = `translate ${SETTLE_MS}ms ease-out`;
        host.style.setProperty("translate", `${by}px 0`);
      }
      const left = squeezed.hosts.filter((host) => !hosts.includes(host));
      window.setTimeout(() => {
        for (const host of left) if (!host.style.translate) host.style.removeProperty("transition");
      }, SETTLE_MS);
      squeezed = { hosts, key };
    };
    // The home beacon (#10047): its own top-bar button lights up once it moves, and brightens with the pointer near
    // it. A press that starts within its reach (a pull out of the button itself, or a sidebar header beside it) arms it
    // only once the pointer has left that reach, so a short pull never sends it straight back.
    const beaconReach = HOME_BEACON_REACH_REM * remPx;
    let beacon: HTMLElement | null = null;
    let homeArmed = false;
    let home = false;
    const goHome = (next: boolean) => {
      home = next;
      if (beacon) beacon.dataset.homeBeacon = next ? "near" : "armed";
      // Held over home, the window fades, so the lit button shows through it.
      if (!hostRef.current) return;
      if (next) hostRef.current.dataset.snapFloatHoming = "";
      else delete hostRef.current.dataset.snapFloatHoming;
    };
    const unlight = () => {
      if (beacon) delete beacon.dataset.homeBeacon;
      if (hostRef.current) delete hostRef.current.dataset.snapFloatHoming;
      beacon = null;
      home = false;
    };
    // The top zone arms once the pointer has been below its band (snapZoneAt).
    let topArmed = startY > SNAP_EDGE_PX;
    track(
      event,
      (move) => {
        const dx = move.clientX - startX;
        const dy = move.clientY - startY;
        const dt = move.timeStamp - movedAt;
        if (dt > 0) {
          const kept = Math.exp(-dt / FLICK_MEMORY_MS);
          speed = Math.max(Math.hypot(dx - pulled.x, dy - pulled.y) / dt, speed * kept);
          movedAt = move.timeStamp;
        }
        pulled = { x: dx, y: dy };
        if (Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) tugged = true;
        if (!torn) {
          // A rubber band first: the panel gives, less the further it goes; past the pull it tears off and floats
          // under the pointer with a little pop.
          const pull = Math.hypot(dx, dy);
          const flick = from
            ? Math.min(1, Math.max(0, (speed - FLICK_SLOW_PX_MS) / (FLICK_FAST_PX_MS - FLICK_SLOW_PX_MS)))
            : 0;
          if (pull < tearPx * (1 + FLICK_EXTRA * flick)) {
            give = giveAt(dx, dy);
            if (panel) {
              panel.dataset.snapFloatPulling = "";
              panel.style.setProperty("translate", `${give.x}px ${give.y}px`);
            }
            return null;
          }
          torn = true;
          // It comes out of where it showed: the panel it was pulled out of, as far as it gave, or its own window
          // or the sidebar. Showing nowhere, out of a button, it grows out of where the button was stretched to.
          const pulledAt = panel ? panel.getBoundingClientRect() : null;
          if (from && panel) springBack(panel, give);
          else releaseGive();
          endPull();
          tearOff?.onTear(origin);
          const leaves = shownAt ?? (!from && pulledAt ? rectOf(pulledAt) : null);
          popIn(
            hostRef,
            pendingPopRef,
            leaves
              ? { from: leaves }
              : pulledAt
                ? { out: { x: pulledAt.left + pulledAt.width / 2, y: pulledAt.top + pulledAt.height / 2 } }
                : {},
          );
        }
        if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return null;
        if (!moved) {
          if (fromDock) useUIStore.getState().setFloatDock(dockId, null);
          // Out of a dock or full screen by its header, it morphs from there into its free size under the pointer.
          if (at.zone && !tearing) popIn(hostRef, pendingPopRef, { from: { ...start } });
          // Held, it lifts a little (CSS), so the zone outline under it shows at its edges.
          liveRef.current.moving = true;
          if (hostRef.current) hostRef.current.dataset.snapFloatMoving = "";
          beacon = homeBeacon ? document.querySelector<HTMLElement>(homeBeacon.selector) : null;
          if (beacon) {
            beacon.dataset.homeBeacon = "armed";
            // Pressed out of its reach, the pointer has left it already, however fast it then comes back.
            homeArmed = !nearBeacon(startX, startY, beacon.getBoundingClientRect(), beaconReach);
          }
        }
        moved = true;
        if (move.clientY > SNAP_EDGE_PX) topArmed = true;
        // The side zones are at the screen edge, docks or not: a window floats over the docks (#10047).
        target = snapZoneAt(move.clientX, move.clientY, view, topArmed);
        // Measured per move: the top bar reflows when a dock is left or the sidebar closes under the drag.
        const near =
          beacon !== null && nearBeacon(move.clientX, move.clientY, beacon.getBoundingClientRect(), beaconReach);
        if (!near) homeArmed = true;
        if (near && homeArmed) {
          if (!home) goHome(true);
        } else if (home) goHome(false);
        // Home wins over the zones: the full-screen zone shares the top band with it.
        if (home) target = null;
        const claimed = target ? (zoneTarget?.preview(target, { tornOff: tearing }) ?? null) : null;
        // Read now: a tear-off closes the sidebar mid-drag, and the outline must match where it lands.
        const here = readDockContext(dockId, target, limits.minWidth);
        // A side the docks have no room left on stays dark, so the top bar keeps its whole row (#10024). The panel
        // that would leave that side for this one does not count.
        const side = target === "left" || target === "right" ? target : null;
        const docksThen = side ? docksAfterDrop(readDocks(), dockId, side) : {};
        if (side && !claimed && !dockDropFits(docksThen, dockId, side, limits.minWidth, here.spare)) target = null;
        // Prof. Mari keeps the edge: the panels docked there slide in a little, so the drop reads "beside", not "over".
        squeeze(
          target === "left" || target === "right" ? docksSqueezedBy(readDocks(), dockId, target) : [],
          !claimed && (target === "left" || target === "right") ? target : null,
        );
        const next = clampFloatRect({ ...origin, left: origin.left + dx, top: origin.top + dy }, view, limits);
        // Outside a zone the hidden outline rides along with it, so the next zone grows out of its window.
        const zoneRect = !target
          ? next
          : (claimed ??
            (target === "max"
              ? areaMaxRect(view, here.maxRoom)
              : snapZoneRect(
                  target,
                  view,
                  floatDockWidth(
                    at.dockWidth,
                    view,
                    remPx,
                    limits,
                    takenAtStart,
                    middleDockCap(docksThen, dockId, limits.minWidth, here.spare),
                  ),
                  here.outside,
                )));
        writeFloatZonePreview(previewRef.current, zoneRect, target !== null);
        return next;
      },
      (last) => {
        squeeze([], null);
        const homeward = home;
        const homeAt = home && beacon ? beacon.getBoundingClientRect() : null;
        unlight();
        // Torn off by mistake: let go back near where it tore from, in the same press, and it goes home, springing
        // from where it was let go as if it had never torn.
        if (tearing && tearOff?.onReattach && Math.hypot(pulled.x, pulled.y) < tearPx) {
          tearOff.onReattach();
          const from = giveAt(pulled.x, pulled.y);
          // Its place shows again on the next frames, after the store change that sent it home.
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              if (!panel?.isConnected) return;
              const spring = springBack(panel, from);
              if (spring) {
                panel.dataset.snapFloatPulling = "";
                spring.finished.then(endPull, endPull);
              }
            }),
          );
          return;
        }
        // Dropped at home it goes back to the sidebar, its free place left as it was.
        if (homeward && homeBeacon) {
          if (homeAt) {
            liveRef.current.leaving = true;
            homingRef.current = true;
            collapseHome(hostRef, homeAt, () => {
              homingRef.current = false;
              homeBeacon.onDrop();
            });
          } else homeBeacon.onDrop();
          return;
        }
        if (target && zoneTarget?.drop(target, { tornOff: tearing })) return;
        // Dropped in a zone, it keeps the free place it was dragged from for when it leaves it again.
        const free = tearing ? origin : at.zone ? (at.rect ?? origin) : start;
        if (target) setPlace(free, target);
        else setPlace(last, null);
        // Back into a side dock (the same one too, which changes nothing the publishing effect watches): the app
        // makes room again.
        // The screen may have changed size since the press: the dock is sized for the one it lands on.
        if ((target === "left" || target === "right") && activeRef.current) {
          const landed = readDockContext(dockId, target, limits.minWidth);
          useUIStore.getState().setFloatDock(dockId, {
            side: target,
            width: floatDockWidth(
              at.dockWidth,
              readFloatView(),
              floatRemPx(),
              limits,
              landed.taken,
              middleDockCap(docksAfterDrop(readDocks(), dockId, target), dockId, limits.minWidth, landed.spare),
            ),
            min: limits.minWidth,
          });
        }
      },
      () => {
        squeeze([], null);
        unlight();
        // A cancelled drag out of a dock leaves it docked: the app gets its room back.
        const now = readPlace();
        if (moved && fromDock && activeRef.current && (now.zone === "left" || now.zone === "right")) {
          const back = readDockContext(dockId, now.zone, limits.minWidth);
          useUIStore.getState().setFloatDock(dockId, {
            side: now.zone,
            width: floatDockWidth(now.dockWidth, readFloatView(), floatRemPx(), limits, back.taken, back.cap),
            min: limits.minWidth,
          });
        }
      },
      true,
    );
    if (tearing) {
      // Let go before it tore, it springs back; once, whichever of the three ends this pointer's press (another
      // finger or pen lifting off the header does not). Registered after the gesture's own listeners, so the release
      // is decided first: a quick pull that tears on the release settles torn, not sprung back (#10024).
      const ends = new AbortController();
      const pointerId = event.pointerId;
      const settle = (end: Event) => {
        if (end instanceof globalThis.PointerEvent && end.pointerId !== pointerId) return;
        ends.abort();
        // Pulled out of a button: the release is not its click.
        if (from && (torn || tugged)) swallowClick(from.element);
        if (torn || !panel) {
          releaseGive();
          endPull();
          return;
        }
        const spring = springBack(panel, give);
        if (spring) spring.finished.then(endPull, endPull);
        else endPull();
      };
      for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
        event.currentTarget.addEventListener(type, settle, { signal: ends.signal });
    }
    return true;
  };

  const onResizePointerDown = (edge: ResizeEdge) => (event: PointerEvent<HTMLElement>) => {
    if (!active || gestureRef.current || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const view = readFloatView();
    const start = drawnRef.current;
    const startX = event.clientX;
    const startY = event.clientY;
    const side = readPlace().zone;
    // Docked, only its inner edge resizes it, and the app's room for it follows without its slide.
    if (side === "left" || side === "right") {
      const space = floatDockSpace(dockId);
      // A dock further in (Settings beside Mari) sits against this one's width. It is carried along by a translate
      // of its own, not through the store: a store write per move re-rendered the app shell (#10004, ~5 fps).
      const followers = followerHosts(dockId, side);
      const carry = (by: number) => {
        for (const host of followers) host.style.setProperty("translate", `${side === "left" ? by : -by}px 0`);
      };
      const release = () => {
        for (const host of followers) host.style.removeProperty("translate");
      };
      if (space) space.style.transition = "none";
      track(
        event,
        (move) => {
          // Read per move: the registry is what the docks are now, not at the press.
          const docks = readDockContext(dockId, side, limits.minWidth);
          // It stops where the top bar would lose its row; the other docks stay as they are (#10024).
          const width = resizeFloatDock(
            start.width,
            side,
            move.clientX - startX,
            view,
            limits,
            docks.taken,
            middleResizeCap(readDocks(), dockId, limits.minWidth, docks.spare),
          );
          space?.style.setProperty("--mari-dock-space-width", `${width}px`);
          carry(width - start.width);
          return snapZoneRect(side, view, width, docks.outside);
        },
        (last) => {
          // The width stays as drawn: the next render writes the same value. Only the slide comes back. The
          // followers redraw against the new width before the next frame, which is when they let go of the carry.
          setDockWidth(last.width);
          requestAnimationFrame(release);
          window.setTimeout(() => space?.style.removeProperty("transition"), SETTLE_MS);
        },
        () => {
          // Cancelled: the room goes back to the saved width (React would not rewrite an unchanged value).
          release();
          if (!space) return;
          const back = readDockContext(dockId, side, limits.minWidth);
          const saved = floatDockWidth(
            readPlace().dockWidth,
            readFloatView(),
            floatRemPx(),
            limits,
            back.taken,
            back.cap,
          );
          space.style.setProperty("--mari-dock-space-width", `${saved}px`);
          space.style.removeProperty("transition");
        },
      );
      return;
    }
    // Resizing a snapped window unsnaps it at the zone's rectangle. Free, it can reach over the docks (#10047).
    track(
      event,
      (move) => resizeFloatRect(start, edge, move.clientX - startX, move.clientY - startY, view, limits),
      (last) => setPlace(last, null),
    );
  };

  return {
    /** Where it floats (or would), in viewport pixels. */
    drawn,
    dragging,
    previewRef,
    onHeaderPointerDown,
    onResizePointerDown,
  };
}

/**
 * The eight edge and corner handles of a snapping window, the chat windows' ones (FloatingWindow), in a frame laid
 * over its panel so they can sit on its border. Near an edge an accent line shows; near a corner, the shared corner
 * grip. Mouse and pen only.
 */
export function SnapFloatResizeHandles({
  title,
  className,
  onResizePointerDown,
}: {
  title: string;
  className: string;
  onResizePointerDown: (edge: ResizeEdge) => (event: PointerEvent<HTMLElement>) => void;
}) {
  return (
    <div aria-hidden="true" className={className}>
      {EDGES.map((edge) => (
        <div
          key={edge}
          title={title}
          data-edge={edge}
          className="mari-window__resize-handle"
          onPointerDown={onResizePointerDown(edge)}
        >
          {isWindowResizeCorner(edge) ? <WindowResizeGrip corner={edge} /> : null}
        </div>
      ))}
    </div>
  );
}
