// ──────────────────────────────────────────────
// Floating panels (#10004, #10021)
//
// On a computer, a sidebar panel can leave the one sidebar and float like Prof. Mari's window: dragged by its
// header, resized from its edges, snapped to full screen, or docked at a side where the app makes room for it (the
// shared snap float, use-snap-float). The Float button in the sidebar's header lifts it out, and so does pulling the
// header (#10021: a rubber band, then it tears off under the pointer); Dock back returns it.
// A panel renders in one place at a time, so the sidebar leaves it out while it floats (RightPanel). Each floating
// panel's host comes from one table (PanelFloatHosts) with its body and layout.
// ──────────────────────────────────────────────
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { PictureInPicture2, X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import {
  isFloatPanel,
  isPanelFloatAvailable,
  MOBILE_SHELL_MEDIA_QUERY,
  PANEL_FLOAT_MEDIA,
  selectFloatZIndex,
  selectPanelFloat,
  selectPanelInSidebar,
  type PanelFloat,
  selectPanelFloatOpen,
  useUIStore,
  type FloatPanelId,
} from "../../stores/ui.store";
import { FLOATING_WINDOW_Z_BASE } from "../../stores/floating-window.store";
import { PersonalExtensionContributionSlot } from "../extensions/PersonalExtensionContributionSlot";
import { FloatZonePreview } from "../ui/FloatZonePreview";
import { floatRemPx, SnapFloatResizeHandles, useSnapFloat, type SnapFloatPlace } from "../ui/use-snap-float";
import { FALLBACK_PANEL_CONFIG, PANEL_CONFIG, PANEL_CONTRIBUTION_SURFACES, PanelHeaderIdentity } from "./panel-config";
import { usePanelKeyboardFocus } from "./use-panel-keyboard-focus";
import type { FloatLimits, FloatRect, FloatView } from "../../lib/snap-dock-layout";
import { panelButtonSelector } from "../../lib/panel-button-selector";
import { shownElement } from "../../lib/zap-home";

type PanelKeyHandler = ReturnType<typeof usePanelKeyboardFocus>["onKeyDown"];
type HeaderPress = (event: ReactPointerEvent<HTMLElement>) => void;

/** Each floating panel's pull from the sidebar header (#10021), registered by its host, which owns the gesture. */
const sidebarPulls = new Map<FloatPanelId, HeaderPress>();

/** The press handler that pulls this panel out of the sidebar's header, if it can float. Read at press time. */
export function sidebarPullFor(panel: string): HeaderPress | undefined {
  return isFloatPanel(panel) ? sidebarPulls.get(panel) : undefined;
}

/** Each floating panel's pull out of its top-bar button (#10047), registered by its host like the sidebar pull. */
const iconPulls = new Map<FloatPanelId, HeaderPress>();

/** The press handler that pulls this panel out of its top-bar button, if it can float. Read at press time. */
export function iconPullFor(panel: string): HeaderPress | undefined {
  return isFloatPanel(panel) ? iconPulls.get(panel) : undefined;
}

/** Panels just floated by their Float button, whose window says it can be dragged once it opens (#10224). */
const floatedByButton = new Set<FloatPanelId>();
/** How long that hint shows if the window is not dragged first. */
const DRAG_HINT_MS = 8000;

/** The Float button in the sidebar's header: the panel pops out into its own free window, with that hint. */
export function floatFromSidebar(id: FloatPanelId) {
  floatedByButton.add(id);
  useUIStore.getState().setPanelPresentation(id, "float");
}

/**
 * Pulled out of its top-bar button, the button resists more than the sidebar does (Ylli: a stronger tug, so a click
 * never pulls it out by accident): a longer pull and a stiffer give.
 */
const ICON_TEAR_REM = 6;
const ICON_GIVE_REM = 2.5;

/** Where a panel was before a pull out of its top-bar button: let go back home, it goes back there. */
interface PullBefore {
  float: PanelFloat;
  open: boolean;
  inSidebar: boolean;
}

export interface PanelFloatHostProps<L extends string> {
  /** The panel, also its id in the dock registry (not in FLOAT_DOCK_ORDER: Prof. Mari keeps the screen edge). */
  id: FloatPanelId;
  /** The window's data-component, kept per panel for themes (Settings: "SettingsFloat"). */
  dataComponent: string;
  /** Smallest window. */
  limits: FloatLimits;
  /** Where Float opens it until it is first moved (#10224). Module-level, so it stays the same. */
  startRect: (view: FloatView, remPx: number) => FloatRect;
  /** The body's layout for its width, given the current one (for hysteresis). Module-level, so it stays the same. */
  layoutFor: (width: number, remPx: number, current: L) => L;
  initialLayout: L;
  children: (body: { layout: L; onKeyDown: PanelKeyHandler }) => ReactNode;
}

/** Takes the panel out of the one sidebar: Chats' list closes there, any other panel leaves it. */
function leaveSidebar(id: FloatPanelId) {
  const ui = useUIStore.getState();
  if (id === "chats") ui.setSidebarOpen(false);
  else ui.closeRightPanel();
}

/** Shows the panel in the one sidebar (a screen too narrow to float). */
function showInSidebar(id: FloatPanelId) {
  const ui = useUIStore.getState();
  if (id === "chats") ui.setSidebarOpen(true);
  else ui.openRightPanel(id);
}

/**
 * Whether panels can float on this screen, as the store decides it (isPanelFloatAvailable): a computer-wide screen
 * that is not in the phone shell. Follows the same changes AppShell's shell switch does.
 */
export function usePanelFloatAvailable(): boolean {
  const panelWidth = useUIStore((s) => s.rightPanelWidth || s.sidebarWidth);
  const [available, setAvailable] = useState(isPanelFloatAvailable);
  useEffect(() => {
    const queries = [PANEL_FLOAT_MEDIA, MOBILE_SHELL_MEDIA_QUERY].map((query) => window.matchMedia(query));
    const update = () => setAvailable(isPanelFloatAvailable());
    update();
    for (const query of queries) query.addEventListener("change", update);
    window.addEventListener("resize", update);
    return () => {
      for (const query of queries) query.removeEventListener("change", update);
      window.removeEventListener("resize", update);
    };
  }, [panelWidth]);
  return available;
}

export function PanelFloatHost<L extends string>({
  id,
  dataComponent,
  limits,
  startRect,
  layoutFor,
  initialLayout,
  children,
}: PanelFloatHostProps<L>) {
  const localize = useLocalizedUiText();
  const { t: localizeUi } = useUiTranslation();
  const desktop = usePanelFloatAvailable();
  const { presentation, rect, zone, dockWidth } = useUIStore((s) => selectPanelFloat(s, id));
  const open = useUIStore((s) => selectPanelFloatOpen(s, id));
  const inSidebar = useUIStore((s) => selectPanelInSidebar(s, id));
  const floats = desktop && presentation === "float";
  const active = floats && open;
  // #10080: closed while it floats (its button, its X, Escape), it stays drawn while it zaps into its button (#10240),
  // or slides or fades out with no button on screen (useSnapFloat presence). Put back in the sidebar or onto its button, or on a screen too narrow to float, it goes
  // at once: the sidebar or the home collapse shows where it went. Set while rendering, so it never misses a frame.
  const [shown, setShown] = useState(active);
  const [exiting, setExiting] = useState(false);
  if (shown !== active) {
    setShown(active);
    setExiting(!active && floats);
  }
  // #10024: pressed or opened, it comes to the front of the other floating panels.
  const zIndex = useUIStore((s) => selectFloatZIndex(s, id, FLOATING_WINDOW_Z_BASE));

  // #10224: popped out by its Float button, the window says it can be dragged until it is first dragged or about 8 s
  // pass. Not on a restore or a pull. Set after the window has painted, so the header's live region announces it.
  const [dragHint, setDragHint] = useState(false);
  useEffect(() => {
    if (!active || !floatedByButton.delete(id)) return;
    setDragHint(true);
    const timer = window.setTimeout(() => setDragHint(false), DRAG_HINT_MS);
    return () => window.clearTimeout(timer);
  }, [active, id]);

  // One panel per snap zone (#10024): showing in one, by a drop or by opening where it was left, it takes the zone
  // and a panel already there glides out to its free place.
  useEffect(() => {
    if (active && zone) useUIStore.getState().vacatePanelFloatZone(id, zone);
  }, [active, id, zone]);
  const hostRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);

  // Prof. Mari follows where you work (selectFloatInFront): opened, the window is in use; a press or focus anywhere
  // else in the app hands that back. Her own window and anything outside the app shell (menus and pickers on <body>,
  // opened from the panel) change nothing.
  useEffect(() => {
    if (!active) return;
    const setInUse = (inUse: boolean) => useUIStore.getState().setFloatInUse(id, inUse);
    setInUse(true);
    const onPress = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const inWindow = hostRef.current?.contains(target) ?? false;
      if (
        !inWindow &&
        (!target.closest('[data-component="AppShell"]') || target.closest('[data-component="GlobalOmnibar"]'))
      )
        return;
      setInUse(inWindow);
    };
    document.addEventListener("pointerdown", onPress, true);
    document.addEventListener("focusin", onPress, true);
    return () => {
      document.removeEventListener("pointerdown", onPress, true);
      document.removeEventListener("focusin", onPress, true);
      setInUse(false);
    };
  }, [active, id]);

  // How much room the body has: measured on the window's body, so it follows a drag or a resize as it happens.
  const [layout, setLayout] = useState<L>(initialLayout);
  const bodyRef = useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      const measure = (width: number) => setLayout((current) => layoutFor(width, floatRemPx(), current));
      measure(node.getBoundingClientRect().width);
      const observer = new ResizeObserver(([entry]) => {
        if (entry) measure(entry.contentRect.width);
      });
      observer.observe(node);
      return () => observer.disconnect();
    },
    [layoutFor],
  );

  // A panel shows in one place. Anything that put it in the sidebar while it floats (a restored session, an older
  // path that sets the panel directly) moves it into its window; a screen too narrow to float moves it back.
  useLayoutEffect(() => {
    const ui = useUIStore.getState();
    if (floats && inSidebar) {
      leaveSidebar(id);
      ui.setPanelFloatOpen(id, true);
    } else if (!desktop && open) {
      ui.setPanelFloatOpen(id, false);
      showInSidebar(id);
    }
  }, [desktop, floats, id, inSidebar, open]);

  const close = () => useUIStore.getState().setPanelFloatOpen(id, false);
  const { onKeyDown } = usePanelKeyboardFocus({
    open: active,
    panelKey: id,
    containerRef: sectionRef,
    toggleSelector: panelButtonSelector(id),
    onClose: close,
  });

  // In the sidebar its header pulls it out (#10021). The slot's panel is what gives and springs back, lifted out of
  // its place like a card (CSS). Torn off, it floats free under the pointer; dropped back on the sidebar's side
  // before the press ends, it goes back into the sidebar (a pull made by mistake).
  const sidebarRef = useRef<HTMLElement | null>(null);
  const sidebarPlaceRef = useRef<FloatRect | null>(null);
  // Set by a pull out of its top-bar button (#10047). It lasts while the window it opened stays open, so moving that
  // window again by its header and then sending it home still puts it back (Ylli: "going back to previous state").
  // Cleared by a pull out of the sidebar, by going home, and when the window closes.
  const pullBeforeRef = useRef<PullBefore | null>(null);
  // What the press on its button saw; it becomes the memory only once the window tears off, so a click (or a tug that
  // springs back) leaves the memory as it was.
  const pullCandidateRef = useRef<PullBefore | null>(null);
  // Let go on its top-bar button, or back on it in the pull that brought it out: it is put away there, closed, whatever
  // it was before (Ylli, #10065: the sidebar coming back open from a state you no longer remember felt random). Torn
  // out of the sidebar and let go where the pull started, it goes back into the sidebar.
  const goHome = (onButton: boolean) => {
    pullBeforeRef.current = null;
    const ui = useUIStore.getState();
    if (onButton) ui.putPanelAway(id);
    else ui.setPanelPresentation(id, "sidebar");
  };
  useEffect(() => {
    if (!active) pullBeforeRef.current = null;
  }, [active]);
  const readPlace = useCallback((): SnapFloatPlace => {
    const place = selectPanelFloat(useUIStore.getState(), id);
    return { rect: place.rect, zone: place.zone, dockWidth: place.dockWidth };
  }, [id]);
  const float = useSnapFloat({
    dockId: id,
    limits,
    active,
    hostRef,
    place: { rect, zone, dockWidth },
    readPlace,
    setPlace: (next, nextZone) => useUIStore.getState().setPanelFloatPlace(id, next, nextZone),
    setDockWidth: (width) => useUIStore.getState().setPanelFloatDockWidth(id, width),
    startRect,
    // #10240: closed by hand (its X, its button, Escape), it zaps into its top-bar button.
    presence: { exiting, onExited: () => setExiting(false), home: () => shownElement(panelButtonSelector(id)) },
    tearOff: {
      enabled: desktop && !floats && inSidebar,
      panelRef: sidebarRef,
      onTear: (origin) => {
        if (pullCandidateRef.current) pullBeforeRef.current = pullCandidateRef.current;
        pullCandidateRef.current = null;
        const place = sidebarRef.current?.getBoundingClientRect();
        sidebarPlaceRef.current = place
          ? { left: place.left, top: place.top, width: place.width, height: place.height }
          : null;
        const ui = useUIStore.getState();
        ui.setPanelFloatPlace(id, origin, null);
        ui.setPanelPresentation(id, "float");
      },
      // A pull out of its button leaves a memory; one out of the sidebar does not.
      onReattach: () => goHome(pullBeforeRef.current !== null),
    },
    zoneTarget: {
      preview: (zone, { tornOff }) =>
        tornOff && zone === useUIStore.getState().sidebarSide ? sidebarPlaceRef.current : null,
      // Only a panel torn out of the sidebar goes back there from its edge, as its outline shows; pulled out of its
      // top-bar button while closed, that edge docks it (#10047).
      drop: (zone, { tornOff }) => {
        if (!tornOff || zone !== useUIStore.getState().sidebarSide || !sidebarPlaceRef.current) return false;
        useUIStore.getState().setPanelPresentation(id, "sidebar");
        return true;
      },
    },
    // Held, its own top-bar button is its way home: dropped near it, the panel is put away there, closed (#10047, #10065).
    homeBeacon: {
      selector: panelButtonSelector(id),
      onDrop: () => goHome(true),
    },
  });
  const pullRef = useRef(float.onHeaderPointerDown);
  const desktopRef = useRef(desktop);
  useLayoutEffect(() => {
    pullRef.current = float.onHeaderPointerDown;
    desktopRef.current = desktop;
  });
  useEffect(() => {
    // Only a press the gesture takes changes what home means: a second finger mid-pull is turned away first.
    const pull: HeaderPress = (event) => {
      const sidebar = document.querySelector<HTMLElement>('[data-component="SidebarSlotPanel"]');
      const previous = sidebarRef.current;
      sidebarRef.current = sidebar;
      if (pullRef.current(event)) {
        pullBeforeRef.current = null;
        pullCandidateRef.current = null;
      } else sidebarRef.current = previous;
    };
    // Out of its top-bar button (#10047): it remembers where it was, so a change of mind puts it back there.
    const pullIcon: HeaderPress = (event) => {
      if (!desktopRef.current) return;
      const ui = useUIStore.getState();
      const inSidebarNow = selectPanelInSidebar(ui, id);
      const before: PullBefore = {
        float: selectPanelFloat(ui, id),
        open: selectPanelFloatOpen(ui, id),
        inSidebar: inSidebarNow,
      };
      const previous = sidebarRef.current;
      sidebarRef.current = inSidebarNow
        ? document.querySelector<HTMLElement>('[data-component="SidebarSlotPanel"]')
        : null;
      const from = {
        element: event.currentTarget,
        tearRem: ICON_TEAR_REM,
        giveRem: ICON_GIVE_REM,
        source: sidebarRef.current,
      };
      if (!pullRef.current(event, from)) {
        sidebarRef.current = previous;
        return;
      }
      pullCandidateRef.current = before;
      // The press is on its button, not in its window, so nothing else raised it: grabbed, it comes to the front.
      ui.setFloatInUse(id, true);
    };
    sidebarPulls.set(id, pull);
    iconPulls.set(id, pullIcon);
    return () => {
      if (sidebarPulls.get(id) === pull) sidebarPulls.delete(id);
      if (iconPulls.get(id) === pullIcon) iconPulls.delete(id);
    };
  }, [id]);

  // The hint goes once the window is dragged, docked, put back or closed.
  if (dragHint && (float.dragging || zone || !active)) setDragHint(false);

  if (!active && !exiting) return null;
  const config = PANEL_CONFIG[id] ?? FALLBACK_PANEL_CONFIG;
  const contributionSurface = PANEL_CONTRIBUTION_SURFACES[id];
  // Chats draws its before/after slots in its own list; only its header slot moves up into the window's header.
  const headerSurface = id === "chats" ? "chats" : contributionSurface;
  const title = localize(config.title);
  const labels = {
    dock: localizeUi("ui.layout.panelFloat.dock", { panel: title }),
    close: localizeUi("ui.layout.panelFloat.close", { panel: title }),
    resize: localizeUi("ui.layout.panelFloat.resize", { panel: title }),
    dragHint: localizeUi("ui.layout.panelFloat.dragHint"),
  };

  return (
    <div
      ref={hostRef}
      data-component={dataComponent}
      data-panel-float={id}
      data-snap-float={zone ?? "free"}
      data-snap-float-dragging={float.dragging ? "true" : undefined}
      // Leaving (#10080): still drawn for its exit, out of reach of the pointer, the keyboard and screen readers.
      data-snap-float-exiting={exiting ? "true" : undefined}
      inert={exiting}
      aria-hidden={exiting || undefined}
      className="mari-snap-float"
      // Held, it is in front: a press raises it to the top of the free stack (setFloatInUse), and held it takes that
      // top step, the base, also while docked, so a panel dragged out of a dock does not pass under the free windows
      // until it is dropped. FloatingWindow's own windows (Chat Settings) start one step above, so they stay on top.
      style={{ zIndex: float.dragging ? FLOATING_WINDOW_Z_BASE : zIndex }}
    >
      <FloatZonePreview ref={float.previewRef} className="mari-snap-float__zone-preview" />
      <section
        ref={sectionRef}
        aria-label={title}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        data-presentation="float"
        className="mari-snap-float__panel mari-right-panel-content mari-chrome-token-scope flex min-h-0 flex-col outline-none"
      >
        <header
          className="mari-snap-float__header mari-right-panel-header relative flex h-12 flex-shrink-0 items-center justify-between px-4"
          onPointerDown={(event) => float.onHeaderPointerDown(event)}
        >
          <div className="absolute inset-x-0 bottom-0 h-px bg-[var(--border)]/30" />
          <PanelHeaderIdentity panel={id} config={config} />
          {/* The drag hint (#10224) takes only the room the title and buttons leave: cut short, or gone, when narrow. */}
          <span
            data-float-drag-hint
            aria-live="polite"
            className="mari-chrome-text-muted min-w-0 flex-1 basis-0 truncate text-right text-xs"
          >
            {dragHint && (
              <span className="px-2 motion-safe:animate-[fade-in-up_0.25s_ease-out]">{labels.dragHint}</span>
            )}
          </span>
          <div className="flex min-w-0 shrink-0 items-center gap-1">
            {headerSurface && (
              <PersonalExtensionContributionSlot surface={headerSurface} position="header" className="max-w-28" />
            )}
            <button
              type="button"
              onClick={() => useUIStore.getState().setPanelPresentation(id, "sidebar")}
              aria-pressed="true"
              aria-label={labels.dock}
              title={labels.dock}
              className="mari-chrome-control mari-chrome-control--small mari-accent-animated shrink-0 p-1.5 active:scale-90"
            >
              <PictureInPicture2 size="0.875rem" />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label={labels.close}
              title={labels.close}
              className="mari-chrome-control mari-chrome-control--small mari-accent-animated shrink-0 p-1.5 active:scale-90"
            >
              <X size="0.875rem" />
            </button>
          </div>
        </header>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <div
            ref={bodyRef}
            data-panel-key={id}
            className="mari-snap-float__body absolute inset-0 overflow-y-auto [scrollbar-gutter:stable]"
          >
            {contributionSurface && (
              <PersonalExtensionContributionSlot
                surface={contributionSurface}
                position="before-content"
                className="shrink-0 border-b border-[var(--border)]/40"
              />
            )}
            {children({ layout, onKeyDown })}
            {contributionSurface && (
              <PersonalExtensionContributionSlot
                surface={contributionSurface}
                position="after-content"
                className="shrink-0 border-t border-[var(--border)]/40"
              />
            )}
          </div>
        </div>
      </section>
      <SnapFloatResizeHandles
        title={labels.resize}
        className="mari-snap-float__frame"
        onResizePointerDown={float.onResizePointerDown}
      />
    </div>
  );
}
