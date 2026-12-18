// Shared collapsible drawer (the Chat Settings section look)
//
// Custom themes style the stable `mari-drawer…` classes, `data-drawer` /
// `data-detached` and the `--mari-drawer-*` variables documented in globals.css.
// Inside a drawer host (drawer-host.ts) a drawer with an id can pop out into its
// own window, with its button or by dragging its header out of the host. On a phone
// it pops out into a bubble the user places anywhere, which opens it as a sheet.
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronRight, ExternalLink, Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import {
  clampWindowGeometry,
  getDrawerWindowId,
  placeDetachedDrawer,
  type FloatingWindowId,
  type WindowBounds,
  type WindowGeometry,
  type WindowLayout,
} from "../../lib/floating-window-layout";
import { isPhoneWindowLayout, useFloatingWindowStore } from "../../stores/floating-window.store";
import { PHONE_LAYOUT_QUERY, useMatchMedia } from "../../hooks/use-match-media";
import {
  FloatingWindow,
  focusWindowOpener,
  PHONE_FULL_SHEET_CLASS,
  PHONE_SHEET_CLASS,
  readFloatingWindowBounds,
} from "./FloatingWindow";
import { HelpTooltip } from "./HelpTooltip";
import { useDrawerHost, type DrawerHost } from "./drawer-host";
import { CHAT_SETTINGS_WINDOW_ID } from "../../stores/floating-window.store";
import { useOverhaulMobile, useOverhaulStore } from "../../stores/overhaul.store";
import { useMobileChatSettingsNav } from "../../features/chat-settings/mobile-nav";
import { tapInlineRowControl } from "./drawer-row-tap";

export interface DrawerProps {
  /** Stable id, exposed as `data-drawer` for themes and tests. Inside a drawer host it also enables pop-out. */
  id?: string;
  title: ReactNode;
  icon?: ReactNode;
  count?: number;
  help?: string;
  /** Shown beside the title while the drawer is closed (a tracker's miniature display). */
  summary?: ReactNode;
  /** New layout on phones: the current value shown on this section's row in Chat settings' list. */
  rowValue?: string;
  /**
   * New layout on phones: in Chat settings' list, show the section's one control on its row instead of a row that
   * opens a page holding only that control (Prompt Preset with no preset chosen).
   */
  mobileInline?: boolean;
  /** Shown on the bubble of its popped-out window, instead of its icon, while that window is minimized. */
  banner?: ReactNode;
  /** Extra controls between the help tip and the arrow, before the pop-out button. */
  actions?: ReactNode;
  /** Controls for the window a popped-out drawer opens in (its title bar), not shown in the drawer header. */
  detachedHeaderControls?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A chat control keeps its existing window id and content owner when leaving its docked section. */
  onPopOut?: (layout: WindowLayout) => void;
  /** Forces the detached look; a drawer inside a host follows its popped-out state by itself. */
  detached?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Top spacing of the body; defaults to "pt-3". */
  bodyClassName?: string;
  /** Popped out, the body is a column filling its window (a phone's whole sheet); `flex-auto` content grows with it. */
  fill?: boolean;
  rootAttributes?: Record<`data-${string}`, string | undefined>;
  children: ReactNode;
}

const DETACHED_LIMITS = { minWidth: 240, minHeight: 160 };
const DRAG_THRESHOLD_PX = 6;
// Roughly the popped-out window's title bar, so the window opens with its title under the pointer.
const WINDOW_HEADER_PX = 40;
const NO_DRAG_SELECTOR = "button, a, input, select, textarea, [contenteditable='true']";

function toGeometry(rect: DOMRect): WindowGeometry {
  return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
}

/** A popped-out window keeps about the drawer's width and, when it was open, its height. */
function readDetachedSize(drawer: DOMRect, open: boolean, bounds: WindowBounds) {
  const remPx = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
  const maxHeight = Math.min(32 * remPx, bounds.bottom - bounds.top);
  const overhaul = useOverhaulStore.getState();
  if (overhaul.enabled && overhaul.desktop) {
    // New layout: one compact 360px window that hugs an open section's content.
    return {
      width: 22.5 * remPx,
      height: open ? Math.min(Math.max(drawer.height, 7 * remPx), maxHeight) : 18 * remPx,
    };
  }
  return {
    width: Math.min(Math.max(drawer.width, 18 * remPx), 28 * remPx),
    height: open ? Math.min(Math.max(drawer.height + WINDOW_HEADER_PX, 14 * remPx), maxHeight) : 22 * remPx,
  };
}

/** New layout: once the popped-out window has rendered, its height grows or shrinks to fit the section. */
function fitDetachedHeight(windowId: FloatingWindowId, layout: WindowLayout) {
  requestAnimationFrame(() => requestAnimationFrame(() => fitDetachedHeightNow(windowId, layout)));
}

function readDetachedScroller(windowId: FloatingWindowId) {
  const root = document.querySelector<HTMLElement>(`.mari-window[data-window="${CSS.escape(windowId)}"]`);
  const scroller = root?.querySelector<HTMLElement>(".mari-window__body > .overflow-y-auto");
  return root && scroller ? { root, scroller } : null;
}

/**
 * New layout on a computer: a popped-out section keeps hugging its content as it changes (a quest finished, edit
 * buttons shown or hidden), so its window never keeps an empty strip below (owner, Dec 8). Resizing the window by
 * hand stops this for that window; docked windows take their column's size instead.
 */
function useFitDetachedHeight(windowId: FloatingWindowId | null, poppedOut: boolean) {
  const follow = useFloatingWindowStore((state) => {
    const layout = windowId ? state.layouts[windowId] : undefined;
    return !!layout && !layout.sizedByHand && !layout.minimized;
  });
  const desktop = useOverhaulStore((state) => state.enabled && state.desktop);
  useEffect(() => {
    if (!windowId || !poppedOut || !follow || !desktop || typeof ResizeObserver === "undefined") return;
    let frame = 0;
    let observer: ResizeObserver | null = null;
    const refit = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const layout = useFloatingWindowStore.getState().layouts[windowId];
        if (layout && !layout.sizedByHand) fitDetachedHeightNow(windowId, layout);
      });
    };
    const attach = () => {
      const content = readDetachedScroller(windowId)?.scroller.firstElementChild;
      if (!content) {
        frame = requestAnimationFrame(attach);
        return;
      }
      observer = new ResizeObserver(refit);
      observer.observe(content);
    };
    attach();
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [windowId, poppedOut, follow, desktop]);
}

function fitDetachedHeightNow(windowId: FloatingWindowId, layout: WindowLayout) {
  const found = readDetachedScroller(windowId);
  if (!found || found.root.hasAttribute("data-docked")) return;
  const { root, scroller } = found;
  const remPx = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
  const bounds = readFloatingWindowBounds();
  const extra = scroller.scrollHeight - scroller.clientHeight;
  const content = scroller.firstElementChild?.getBoundingClientRect().height ?? scroller.clientHeight;
  const delta = extra > 0 ? extra : content - scroller.clientHeight;
  if (Math.abs(delta) < 4) return;
  const maxHeight = Math.min(36 * remPx, bounds.bottom - layout.y - 8);
  const height = Math.round(Math.min(Math.max(root.offsetHeight + delta, 6 * remPx), maxHeight));
  useFloatingWindowStore.getState().saveLayout(windowId, { ...layout, height });
}

function popOutLayout(geometry: WindowGeometry): WindowLayout {
  // Start unpinned; users can pin the detached window to keep it open elsewhere.
  return { ...geometry, pinned: false, locked: false };
}

/** Detached drawers render their body even when their original section is collapsed. */
export function useDrawerContentVisible(id: string, open: boolean): boolean {
  const host = useDrawerHost();
  const windowId = host ? getDrawerWindowId(host.id, id) : null;
  const detached = useDrawerPoppedOut(host?.id ?? null, windowId);
  // New layout on phones and tablets: Chat settings shows a section as its own page, whatever its open state.
  const overhaulMobile = useOverhaulMobile();
  const isCurrentPage = useMobileChatSettingsNav(
    (state) => state.view === "page" && state.page === id && overhaulMobile && host?.id === CHAT_SETTINGS_WINDOW_ID,
  );
  return open || detached || isCurrentPage;
}

/**
 * True while a host's drawer shows in its own window. The new layout on phones and tablets has no
 * windows for Chat settings sections (a sheet, no bubbles or tools menu), so a section popped out on a
 * computer, or before that rule, stays in its place there instead of vanishing. The saved layout is kept,
 * so the computer still shows its window.
 */
export function useDrawerPoppedOut(hostId: FloatingWindowId | null, windowId: FloatingWindowId | null) {
  const overhaulMobile = useOverhaulMobile();
  const detached = useFloatingWindowStore((state) => (windowId ? state.detached[windowId] === true : false));
  return detached && !(overhaulMobile && hostId === CHAT_SETTINGS_WINDOW_ID);
}

export function Drawer({
  id,
  title,
  icon,
  count,
  help,
  summary,
  rowValue,
  mobileInline = false,
  banner,
  actions,
  detachedHeaderControls,
  open,
  onOpenChange,
  onPopOut,
  detached = false,
  className,
  style,
  bodyClassName,
  fill = false,
  rootAttributes,
  children,
}: DrawerProps) {
  const { t } = useTranslation();
  const bodyId = `mari-drawer-body-${useId().replace(/:/gu, "")}`;
  const host = useDrawerHost();
  const windowId = onPopOut ? (id ?? null) : host && id ? getDrawerWindowId(host.id, id) : null;
  const poppedOut = useDrawerPoppedOut(host?.id ?? null, windowId && !onPopOut ? windowId : null);
  useFitDetachedHeight(windowId && !onPopOut ? windowId : null, poppedOut);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; offsetX: number; active: boolean }>(null);
  const suppressClickRef = useRef(false);
  const [ghost, setGhost] = useState<{ x: number; y: number; outside: boolean; container: Element } | null>(null);
  // New layout on phones: Chat settings shows each section as a row, and a row opens it as a page.
  const overhaulMobile = useOverhaulMobile();
  const navView = useMobileChatSettingsNav((state) => state.view);
  const navPage = useMobileChatSettingsNav((state) => state.page);
  const navActionsSlot = useMobileChatSettingsNav((state) => state.actionsSlot);
  // Connection stays its one-line selector everywhere.
  const pagedNav =
    overhaulMobile && !!id && id !== "connection" && host?.id === CHAT_SETTINGS_WINDOW_ID && navView !== "off";
  // There, sections never pop out (see useDrawerPoppedOut), so they offer no pop-out button or drag-out.
  const canPopOut = !!windowId && !(overhaulMobile && host?.id === CHAT_SETTINGS_WINDOW_ID && !onPopOut);

  // The open page's title and help go up into the sheet's own header, so a page shows one header, not two.
  const isCurrentPage = pagedNav && navView === "page" && navPage === id;
  useLayoutEffect(() => {
    if (!isCurrentPage) return;
    useMobileChatSettingsNav.getState().setPageMeta(title, help ?? null);
  }, [isCurrentPage, title, help]);

  if (poppedOut && host && windowId && id) {
    return (
      <DetachedDrawerWindow
        host={host}
        windowId={windowId}
        drawerId={id}
        title={title}
        icon={icon}
        banner={banner}
        help={help}
        headerControls={detachedHeaderControls}
        className={className}
        bodyClassName={bodyClassName}
        fill={fill}
        rootAttributes={rootAttributes}
      >
        {children}
      </DetachedDrawerWindow>
    );
  }

  if (pagedNav && id) {
    const nav = useMobileChatSettingsNav.getState();
    if (navView === "page" && navPage === id) {
      return (
        <div
          ref={rootRef}
          data-drawer={id}
          data-detached="false"
          data-ovm-cs-current="true"
          {...rootAttributes}
          className={cn("mari-drawer ovm-cs-page", className)}
          style={style}
        >
          {/* Its pin goes up into the sheet's header, beside the help (not a row of its own above the first setting). */}
          {actions && navActionsSlot ? createPortal(actions, navActionsSlot) : null}
          <div id={bodyId} className={cn("mari-drawer__body ovm-cs-page__body", bodyClassName ?? "pt-3")}>
            {children}
          </div>
        </div>
      );
    }
    if (mobileInline) {
      return (
        <div
          ref={rootRef}
          data-drawer={id}
          data-detached="false"
          {...rootAttributes}
          className={cn("mari-drawer ovm-cs-row ovm-cs-row--inline", className)}
          style={style}
        >
          {/* The whole row answers a tap, as the rows that open a page do: a tap on its icon or name works its control
              (QC panel 3 p7-14). The control itself stays the one keyboard and screen-reader stop. */}
          <div className="ovm-cs-row__btn" onClick={tapInlineRowControl}>
            {icon && <span className="ovm-cs-row__icon">{icon}</span>}
            <span className="ovm-cs-row__title">{title}</span>
            <div className="ovm-cs-row__control">{children}</div>
          </div>
        </div>
      );
    }
    return (
      <div
        ref={rootRef}
        data-drawer={id}
        data-detached="false"
        {...rootAttributes}
        className={cn("mari-drawer ovm-cs-row", className)}
        style={style}
      >
        <button type="button" className="ovm-cs-row__btn" onClick={() => nav.showPage(id)}>
          {icon && <span className="ovm-cs-row__icon">{icon}</span>}
          <span className="ovm-cs-row__title">{title}</span>
          {rowValue ? <span className="ovm-cs-row__value">{rowValue}</span> : null}
          {count != null && count > 0 ? <span className="ovm-cs-row__count">{count}</span> : null}
          <ChevronRight size={16} className="ovm-cs-row__chev" aria-hidden="true" />
        </button>
      </div>
    );
  }

  // On those pages Connection's selector is always showing, like on desktop.
  const bodyOpen =
    open || (overhaulMobile && id === "connection" && host?.id === CHAT_SETTINGS_WINDOW_ID && navView !== "off");
  const titleText = typeof title === "string" ? title : t("drawer.popOut.section");
  const readHostWindow = () => rootRef.current?.closest<HTMLElement>(".mari-window") ?? null;
  const isOutsideHost = (x: number, y: number) => {
    const rect = readHostWindow()?.getBoundingClientRect();
    return !!rect && (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom);
  };

  const popOut = (
    place: (drawer: DOMRect, size: { width: number; height: number }, bounds: WindowBounds) => WindowGeometry,
  ) => {
    const drawer = rootRef.current?.getBoundingClientRect();
    if (!windowId || !drawer) return;
    const bounds = readFloatingWindowBounds();
    const geometry = place(drawer, readDetachedSize(drawer, open, bounds), bounds);
    if (onPopOut) {
      onPopOut(popOutLayout(geometry));
      return;
    }
    const windows = useFloatingWindowStore.getState();
    const phone = isPhoneWindowLayout();
    const layout = popOutLayout(geometry);
    windows.detachDrawer(windowId, layout, { focus: !phone });
    const overhaul = useOverhaulStore.getState();
    if (!phone && overhaul.enabled && overhaul.desktop) fitDetachedHeight(windowId, layout);
    if (phone) {
      // On a phone it becomes a bubble, and the sheet covering the chat closes so the bubble shows.
      windows.closeWindow(windowId);
      if (host) windows.dismissWindow(host.id, { force: true });
    }
  };

  const handlePopOutClick = () =>
    popOut((drawer, size, bounds) => {
      const hostRect = readHostWindow()?.getBoundingClientRect();
      return placeDetachedDrawer(
        toGeometry(drawer),
        hostRect ? toGeometry(hostRect) : null,
        size,
        bounds,
        DETACHED_LIMITS,
        Array.from(document.querySelectorAll<HTMLElement>('.mari-window[data-detached="true"]'))
          .filter((element) => !element.hidden && element.getClientRects().length > 0)
          .map((element) => toGeometry(element.getBoundingClientRect())),
      );
    });

  // Drag-out: past the host window's edge, the drop point becomes the new window's title bar.
  const handleHeaderPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!canPopOut || event.button !== 0 || event.pointerType === "touch") return;
    if (
      event.target instanceof Element &&
      event.target.closest(NO_DRAG_SELECTOR) &&
      !event.target.closest("[data-drawer-toggle]")
    )
      return;
    const header = event.currentTarget.getBoundingClientRect();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - header.left,
      active: false,
    };
  };

  const handleHeaderPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    // The button came up somewhere this header did not hear about.
    if ((event.buttons & 1) === 0) {
      handleHeaderPointerCancel();
      return;
    }
    if (!drag.active) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < DRAG_THRESHOLD_PX) return;
      drag.active = true;
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    setGhost({
      x: event.clientX - drag.offsetX,
      y: event.clientY,
      outside: isOutsideHost(event.clientX, event.clientY),
      // Beside the host window, so the preview takes the chat's theme as the window will.
      container: readHostWindow()?.parentElement ?? document.body,
    });
  };

  // A drag's first move can already be past the header, before or after the threshold. Capture the pointer there,
  // so the drag's later moves and its release still reach the header.
  const handleHeaderPointerLeave = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId && event.buttons & 1) {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    handleHeaderPointerMove(event);
  };

  const handleHeaderPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.active) return;
    setGhost(null);
    // The click that ends a drag must not also open or close the drawer.
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    if (!isOutsideHost(event.clientX, event.clientY)) return;
    popOut((_drawer, size, bounds) =>
      clampWindowGeometry(
        {
          x: event.clientX - Math.min(drag.offsetX, size.width - WINDOW_HEADER_PX),
          y: event.clientY - WINDOW_HEADER_PX / 2,
          ...size,
        },
        bounds,
        DETACHED_LIMITS,
      ),
    );
  };

  const handleHeaderPointerCancel = () => {
    dragRef.current = null;
    setGhost(null);
  };

  const handleHeaderClick = () => {
    if (suppressClickRef.current) return;
    onOpenChange(!open);
  };

  return (
    <div
      ref={rootRef}
      data-drawer={id}
      data-detached={detached ? "true" : "false"}
      data-dragging={ghost ? "true" : undefined}
      {...rootAttributes}
      className={cn("mari-drawer", className)}
      style={style}
    >
      <div
        onClick={handleHeaderClick}
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerLeave={handleHeaderPointerLeave}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerCancel}
        className={cn(
          "mari-drawer__header flex w-full items-center gap-2 text-left transition-colors",
          windowId && "select-none",
        )}
      >
        {/* A real heading (QC panel 3 AX14), so a screen reader's heading keys move section to section. */}
        <h3 className="mari-drawer__heading m-0 flex min-w-0 flex-1">
          <button
            type="button"
            role="button"
            data-drawer-toggle
            aria-expanded={open}
            aria-controls={open ? bodyId : undefined}
            className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]"
          >
            {icon && <span className="mari-drawer__icon">{icon}</span>}
            <span className="mari-drawer__title min-w-0 flex-1 truncate text-xs font-semibold">{title}</span>
          </button>
        </h3>
        {summary && !open && <span className="mari-drawer__summary flex shrink-0 items-center">{summary}</span>}
        {count != null && count > 0 && (
          <span className="mari-drawer__count rounded-full px-1.5 py-0.5 text-[0.625rem] font-medium">{count}</span>
        )}
        {help && (
          <span className="mari-drawer__help" onClick={(event) => event.stopPropagation()}>
            <HelpTooltip text={help} side="left" topic={typeof title === "string" ? title : undefined} />
          </span>
        )}
        {(actions || canPopOut) && (
          <span
            className="mari-drawer__actions flex shrink-0 items-center"
            data-popout-only={actions ? undefined : ""}
            onClick={(event) => event.stopPropagation()}
          >
            {actions}
            {canPopOut && (
              <button
                type="button"
                data-drawer-control="pop-out"
                data-window-opener={windowId}
                aria-label={t("drawer.popOut.label", { title: titleText })}
                title={t("drawer.popOut.hint")}
                className="mari-drawer__popout inline-flex h-5 w-5 items-center max-md:-my-2 max-md:h-11 max-md:w-11 justify-center rounded-md text-[var(--mari-drawer-icon-color,var(--muted-foreground))] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]"
                onClick={handlePopOutClick}
              >
                <ExternalLink size="0.75rem" />
              </button>
            )}
          </span>
        )}
        <ChevronDown size="0.75rem" className={cn("mari-drawer__arrow transition-transform", open && "rotate-180")} />
      </div>
      {bodyOpen && (
        <div id={bodyId} className={cn("mari-drawer__body", bodyClassName ?? "pt-3")}>
          {children}
        </div>
      )}
      {ghost &&
        createPortal(
          <div
            aria-hidden="true"
            data-outside={ghost.outside ? "true" : "false"}
            className="mari-drawer-ghost pointer-events-none fixed z-(--mari-layer-drag-ghost) flex max-w-72 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold"
            style={{ left: ghost.x, top: ghost.y - WINDOW_HEADER_PX / 2 }}
          >
            {icon && <span className="mari-drawer__icon">{icon}</span>}
            <span className="truncate">{title}</span>
          </div>,
          ghost.container,
        )}
    </div>
  );
}

interface DetachedDrawerWindowProps {
  host: DrawerHost;
  windowId: FloatingWindowId;
  drawerId: string;
  title: ReactNode;
  icon?: ReactNode;
  banner?: ReactNode;
  help?: string;
  /** Buttons for this window's title bar, before minimize, pin, lock and close. */
  headerControls?: ReactNode;
  className?: string;
  bodyClassName?: string;
  fill: boolean;
  rootAttributes?: Record<`data-${string}`, string | undefined>;
  children: ReactNode;
}

function getDetachedFallbackLayout(bounds: WindowBounds): WindowLayout {
  return { ...popOutLayout({ x: bounds.left, y: bounds.top, width: 352, height: 352 }), minimized: true };
}

/** The visible host window, while it can take a drawer back. */
function readDockTarget(hostId: FloatingWindowId) {
  const element = document.querySelector<HTMLElement>(`.mari-window[data-window="${CSS.escape(hostId)}"]`);
  return element && !element.hidden && element.getClientRects().length > 0 ? element : null;
}

/**
 * A popped-out drawer: its body in its own window, rendered from where the drawer was (so it keeps its
 * state and context) into the host window's container (so it keeps the chat's theme). Closing it, Escape
 * or (unpinned) a press elsewhere shrinks it to a bubble showing the drawer's icon (or banner), which reopens it
 * where it was left. Only Put back (beside its X), dropping it on the host window and Reset View return
 * it to its host. On a phone the window is a sheet and the bubble keeps a phone place of its own.
 */
function DetachedDrawerWindow({
  host,
  windowId,
  drawerId,
  title,
  icon,
  banner,
  help,
  headerControls,
  className,
  bodyClassName,
  fill,
  rootAttributes,
  children,
}: DetachedDrawerWindowProps) {
  const { t } = useTranslation();
  const anchorRef = useRef<HTMLSpanElement | null>(null);
  const [container, setContainer] = useState<Element | null>(null);
  const phone = useMatchMedia(PHONE_LAYOUT_QUERY);

  useLayoutEffect(() => {
    setContainer(anchorRef.current?.closest(".mari-window")?.parentElement ?? document.body);
  }, []);

  // A replacement host (including StrictMode's remount) keeps an explicitly opened window alive.
  useEffect(() => useFloatingWindowStore.getState().registerHost(windowId), [windowId]);

  const dock = () => useFloatingWindowStore.getState().dockDrawer(windowId);
  // Put back: the drawer returns to its host, and focus to its pop-out button there.
  const putBack = () => {
    dock();
    requestAnimationFrame(() => focusWindowOpener(windowId));
  };

  const handleDragMove = (point: { x: number; y: number }, phase: "move" | "end" | "cancel") => {
    const target = readDockTarget(host.id);
    const rect = target?.getBoundingClientRect();
    const over =
      !!rect && point.x >= rect.left && point.x <= rect.right && point.y >= rect.top && point.y <= rect.bottom;
    if (phase === "move") {
      if (over) target?.setAttribute("data-drop-target", "true");
      else target?.removeAttribute("data-drop-target");
      return;
    }
    target?.removeAttribute("data-drop-target");
    // A drag that stopped without a release (window closed, pointer lost) only clears the highlight.
    if (phase === "cancel" || !over) return;
    dock();
    return true;
  };

  return (
    <>
      <span
        ref={anchorRef}
        hidden
        data-drawer-anchor={drawerId}
        // Chat settings' Edit list names the section from here while its window has it.
        data-drawer-title={typeof title === "string" ? title : undefined}
      />
      {container &&
        createPortal(
          <FloatingWindow
            id={windowId}
            title={title}
            titleIcon={icon ? <span className="mari-drawer__icon flex shrink-0">{icon}</span> : undefined}
            titleAccessory={
              help ? (
                <HelpTooltip text={help} side="bottom" topic={typeof title === "string" ? title : undefined} />
              ) : undefined
            }
            headerControls={headerControls}
            closeLabel={t("window.controls.close")}
            closeAccessory={
              <button
                type="button"
                data-window-control="put-back"
                aria-label={t("drawer.popOut.close", { host: host.title })}
                title={t("drawer.popOut.close", { host: host.title })}
                className="mari-window__control"
                onClick={putBack}
              >
                <Undo2 size="0.875rem" />
              </button>
            }
            presentation={phone ? "sheet" : "window"}
            sheetClassName={cn(PHONE_SHEET_CLASS, fill && PHONE_FULL_SHEET_CLASS)}
            // The bubble shows the drawer's own icon (or banner) and is named after it.
            minimizable={{
              icon: icon ?? <ExternalLink size="0.875rem" />,
              banner,
              label: typeof title === "string" ? title : t("drawer.popOut.section"),
              phoneMenu: host.id === "chat-settings",
            }}
            getDefaultLayout={getDetachedFallbackLayout}
            minWidth={DETACHED_LIMITS.minWidth}
            minHeight={DETACHED_LIMITS.minHeight}
            autoFocus={false}
            className={host.windowClassName}
            headerClassName={host.headerClassName}
            titleClassName={host.titleClassName}
            rootAttributes={{ ...host.rootAttributes, "data-detached": "true", "data-drawer-host": host.id }}
            ignoreOutsidePointer={host.ignoreOutsidePointer}
            onRequestClose={dock}
            onDragMove={handleDragMove}
          >
            <div
              className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain", host.scrollClassName)}
            >
              <div
                data-drawer={drawerId}
                data-detached="true"
                {...rootAttributes}
                className={cn("mari-drawer", fill && "flex flex-auto flex-col", className)}
              >
                <div className={cn("mari-drawer__body", fill && "flex flex-auto flex-col", bodyClassName ?? "pt-3")}>
                  {children}
                </div>
              </div>
            </div>
          </FloatingWindow>,
          container,
        )}
    </>
  );
}
