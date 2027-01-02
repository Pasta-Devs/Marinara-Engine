// Popover — a layer anchored to an element, plus shared menu rows
//
// Anchored next to its anchor, it flips when there is no room and stays inside the window. It renders into
// the anchor's own document, so a popover opened in a popped-out window (`DetachedWindow`) shows there. Escape,
// outside presses and back close it through `useDismiss`, topmost layer first.
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Check, ChevronRight } from "lucide-react";
import { cn } from "../../lib/utils";
import { useDismiss, type DismissOptions } from "../../hooks/use-dismiss";
import { placePopover, POPOVER_WINDOW_PADDING, type PopoverPlacementInput } from "../../lib/popover-placement";

/**
 * The pickers' layer (`--mari-layer-picker` in globals.css), shared with PickerWindow: above a modal and a full-screen
 * package surface (World Maps' editor), so a popover opened inside either shows. One opened from another popover or a
 * picker comes later in the page, so it lands on top.
 */
export const POPOVER_Z_INDEX = "var(--mari-layer-picker)";

export interface PopoverProps {
  open: boolean;
  onClose: () => void;
  /** The element the popover sits next to. Also its opener, unless `dismiss.openerRef` names another. */
  anchorRef: RefObject<HTMLElement | null>;
  /**
   * Sits above or below this element instead, still lined up with the anchor's edge: a composer picker opens above
   * the whole input bar, not just above its button.
   */
  verticalAnchorRef?: RefObject<HTMLElement | null>;
  /** Focused once the popover shows, like `autoFocus`, which can't work here: the popover is hidden until placed. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
  /** Preferred side. Left and right fall back to below or above when there is no room. Default "bottom". */
  side?: PopoverPlacementInput["side"];
  /** Picks the side as if the panel were this tall, so a panel that a search shortens stays on its side. */
  sideHeight?: number;
  /** Edge of the anchor the popover lines up with. Default "start". */
  align?: "start" | "center" | "end";
  /** Space between anchor and popover, in px. Default 6. */
  gap?: number;
  /** At least as wide as the anchor. */
  matchAnchorWidth?: boolean;
  /** Size and padding. The surface (background, border, radius, shadow, blur) is `.mari-menu`'s in globals.css. */
  className?: string;
  /**
   * Classes for a box inside the panel that scrolls in its place. With it, the panel stays still and draws only the
   * frame, so a layer laid over the panel's edge (the chat style's outline, a `::before`) stays on that edge. On the
   * scrolling panel itself the layer scrolled away with the rows and left a line across them. Put padding here, not
   * on the panel, so the rows still scroll up to the border.
   */
  scrollClassName?: string;
  style?: CSSProperties;
  role?: "menu" | "dialog" | "listbox";
  "aria-label"?: string;
  /** Data attributes for the panel, such as a test hook. */
  panelAttributes?: Record<`data-${string}`, string | boolean | undefined>;
  /** Overrides for `useDismiss`, such as `{ outsideClick: false }`. */
  dismiss?: DismissOptions;
  /** Stacking level; default `POPOVER_Z_INDEX`. Lower it for a menu whose own items open popups that must cover it. */
  zIndex?: number | string;
}

interface Placement {
  top: number;
  left: number;
  maxHeight: number;
  minWidth?: number;
}

export function Popover({
  open,
  onClose,
  anchorRef,
  verticalAnchorRef,
  initialFocusRef,
  children,
  side = "bottom",
  sideHeight,
  align = "start",
  gap = 6,
  matchAnchorWidth = false,
  className,
  scrollClassName,
  style,
  role,
  "aria-label": ariaLabel,
  panelAttributes,
  dismiss,
  zIndex = POPOVER_Z_INDEX,
}: PopoverProps) {
  // The outer layer is placed and clamped to the room beside the anchor; the panel inside keeps the caller's
  // classes, so a caller's own max-h-* still applies and the panel (or its scroll box) scrolls within whichever limit is
  // smaller.
  const ref = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  // The anchor's document, read after commit: the anchor may attach in the same render that opens the popover.
  const [body, setBody] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setBody(open ? (anchorRef.current?.ownerDocument.body ?? null) : null);
  }, [open, anchorRef]);
  const mounted = open && !!body;
  useDismiss(ref, mounted, onClose, { openerRef: anchorRef, ...dismiss });

  const place = useCallback(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    const view = anchor?.ownerDocument.defaultView;
    if (!anchor || !panel || !view) return;
    const a = anchor.getBoundingClientRect();
    const edge = verticalAnchorRef?.current?.getBoundingClientRect();
    // The visible part of the window: on a phone, pinch zoom and the keyboard shrink it.
    const visual = view.visualViewport;
    const viewTop = visual?.offsetTop ?? 0;
    const viewLeft = visual?.offsetLeft ?? 0;
    const viewBottom = viewTop + (visual?.height ?? view.innerHeight);
    const viewRight = viewLeft + (visual?.width ?? view.innerWidth);

    const minWidth = matchAnchorWidth
      ? Math.min(a.width, viewRight - viewLeft - POPOVER_WINDOW_PADDING * 2)
      : undefined;
    const width = Math.max(panel.offsetWidth, minWidth ?? 0);
    // Its natural height, capped by the caller's own max-height (the panel carries no inline one).
    const ownMax = Number.parseFloat(view.getComputedStyle(panel).maxHeight);
    // With a scroll box inside, the panel fits within its limit, so the box's hidden overflow is added back.
    const scroller = scrollRef.current;
    const hidden = scroller ? scroller.scrollHeight - scroller.clientHeight : 0;
    const height = Math.min(
      panel.scrollHeight + hidden + (panel.offsetHeight - panel.clientHeight),
      Number.isFinite(ownMax) ? ownMax : Infinity,
    );

    const {
      top,
      left,
      maxHeight: room,
    } = placePopover({
      anchor: edge ? { top: edge.top, bottom: edge.bottom, left: a.left, right: a.right, width: a.width } : a,
      width,
      height,
      sideHeight,
      view: { top: viewTop, left: viewLeft, bottom: viewBottom, right: viewRight },
      pageWidth: view.innerWidth,
      side,
      align,
      gap,
    });

    setPlacement((current) =>
      current &&
      current.top === top &&
      current.left === left &&
      current.maxHeight === room &&
      current.minWidth === minWidth
        ? current
        : { top, left, maxHeight: room, minWidth },
    );
  }, [anchorRef, verticalAnchorRef, side, sideHeight, align, gap, matchAnchorWidth]);

  // Measured before paint, then kept in place while the page scrolls, the window resizes or the content changes.
  useLayoutEffect(() => {
    if (!mounted) {
      setPlacement(null);
      return;
    }
    place();
    const view = anchorRef.current?.ownerDocument.defaultView;
    if (!view) return;
    let frame = 0;
    const schedule = () => {
      view.cancelAnimationFrame(frame);
      frame = view.requestAnimationFrame(place);
    };
    view.addEventListener("resize", schedule);
    view.addEventListener("scroll", schedule, true);
    view.visualViewport?.addEventListener("resize", schedule);
    view.visualViewport?.addEventListener("scroll", schedule);
    const observer = typeof view.ResizeObserver === "function" ? new view.ResizeObserver(schedule) : null;
    if (panelRef.current) observer?.observe(panelRef.current);
    if (anchorRef.current) observer?.observe(anchorRef.current);
    if (verticalAnchorRef?.current) observer?.observe(verticalAnchorRef.current);
    return () => {
      view.cancelAnimationFrame(frame);
      view.removeEventListener("resize", schedule);
      view.removeEventListener("scroll", schedule, true);
      view.visualViewport?.removeEventListener("resize", schedule);
      view.visualViewport?.removeEventListener("scroll", schedule);
      observer?.disconnect();
    };
  }, [mounted, place, anchorRef, verticalAnchorRef]);

  // Once per opening. Still inside the gesture that opened it, so a phone keyboard opens for a focused text box as it
  // would for autoFocus. A target that mounts later (a search box shown once a list loads) is focused when it shows,
  // as autoFocus did, unless focus moved since the popover was placed. Checked after every render: the caller's render
  // that mounts the target renders the popover too.
  const placed = placement !== null;
  const initialFocus = useRef({ done: false, late: false, activeWhenPlaced: null as Element | null });
  useLayoutEffect(() => {
    const state = initialFocus.current;
    if (!placed) {
      Object.assign(state, { done: false, late: false, activeWhenPlaced: null });
      return;
    }
    if (!initialFocusRef || state.done) return;
    const doc = anchorRef.current?.ownerDocument ?? document;
    const active = doc.activeElement;
    const target = initialFocusRef.current;
    if (!target) {
      if (!state.late) Object.assign(state, { late: true, activeWhenPlaced: active });
      return;
    }
    state.done = true;
    if (!state.late || active === state.activeWhenPlaced || !active || active === doc.body) target.focus();
  });

  // Closing with focus inside (Escape, or a row that closes it) hands focus back to the anchor. A press elsewhere
  // already moved focus where the user wanted it, so it is left there.
  useEffect(() => {
    if (!mounted) return;
    const layer = ref.current;
    const anchor = anchorRef.current;
    return () => {
      const active = anchor?.ownerDocument.activeElement;
      if (anchor?.isConnected && (!active || active === anchor.ownerDocument.body || layer?.contains(active))) {
        anchor.focus({ preventScroll: true });
      }
    };
  }, [mounted, anchorRef]);

  if (!mounted) return null;
  return createPortal(
    <div
      ref={ref}
      data-component="Popover"
      className="fixed flex flex-col"
      style={{
        zIndex,
        top: placement?.top ?? 0,
        left: placement?.left ?? 0,
        maxHeight: placement?.maxHeight,
        // Hidden until measured, so it never paints at the corner first.
        visibility: placement ? undefined : "hidden",
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-label={ariaLabel}
        {...panelAttributes}
        className={cn(
          "mari-menu min-h-0 max-w-[calc(100vw-1rem)] animate-fade-in-up",
          scrollClassName === undefined ? "overflow-y-auto" : "flex flex-col overflow-hidden",
          className,
        )}
        style={{ ...style, minWidth: placement?.minWidth ?? style?.minWidth }}
      >
        {scrollClassName === undefined ? (
          children
        ) : (
          <div ref={scrollRef} className={cn("min-h-0 overflow-y-auto", scrollClassName)}>
            {children}
          </div>
        )}
      </div>
    </div>,
    body,
  );
}

// Menu rows

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  /** Not possible here: looks and is announced as disabled, but pressing it still runs `onSelect`, which says why. */
  unavailable?: boolean;
  destructive?: boolean;
  /** Muted second line, such as the Connection a Model belongs to. */
  hint?: string;
  /** Marks the current choice when the menu picks one value. */
  checked?: boolean;
  /** An on/off setting: `checked` is its state, not the menu's one choice. */
  toggle?: boolean;
  /** Opens a dialog for the details: says so to screen readers, with no chevron (that marks a submenu). */
  opensDialog?: boolean;
  /** Opens a submenu the caller swaps in: the row draws the chevron and the menu stays open (no auto-close). */
  opensSubmenu?: boolean;
  /** Names the row for the caller (`data-menu-item-id`), such as to put focus back on it. */
  id?: string;
  /** Draws a thin horizontal separator above this row (ignored on the first row). */
  dividerBefore?: boolean;
}

/**
 * Arrow keys, Home and End move between a menu's enabled buttons (wrapping); Enter and Space are the buttons' own.
 * Put it on the element that holds the buttons.
 */
export function handleMenuKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
  moveMenuFocus(event.currentTarget, event);
}

/** `handleMenuKeyDown` for a listener outside the menu, such as a window listener while focus is still on the page. */
export function moveMenuFocus(
  menu: HTMLElement,
  event: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "preventDefault" | "stopPropagation">,
) {
  const move = ({ ArrowDown: 1, ArrowUp: -1, Home: 0, End: 0 } as Record<string, number | undefined>)[event.key];
  if (move === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
  const buttons = Array.from(menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
  if (buttons.length === 0) return;
  const active = menu.ownerDocument.activeElement;
  const at = buttons.findIndex((button) => button === active);
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? buttons.length - 1
        : at < 0
          ? move > 0
            ? 0
            : buttons.length - 1
          : (at + move + buttons.length) % buttons.length;
  event.preventDefault();
  event.stopPropagation();
  const row = buttons[next];
  if (!row) return;
  row.focus({ preventScroll: true });
  // preventScroll keeps the page still (a page scroll closes a ContextMenu); scroll only the menu to the row.
  // A menu's keyboard handler can live on its inner grid while the Popover panel owns scrolling.
  // Stop before body so moving through a menu never scrolls the page underneath it.
  let scrollSurface = menu;
  while (scrollSurface.parentElement && scrollSurface.parentElement !== menu.ownerDocument.body) {
    const overflow = menu.ownerDocument.defaultView?.getComputedStyle(scrollSurface).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && scrollSurface.scrollHeight > scrollSurface.clientHeight)
      break;
    scrollSurface = scrollSurface.parentElement;
  }
  const box = scrollSurface.getBoundingClientRect();
  // Keep the focus ring inside the scroller's border, including fractional-pixel layouts.
  const top = box.top + scrollSurface.clientTop + 2;
  const bottom = box.top + scrollSurface.clientTop + scrollSurface.clientHeight - 2;
  const rowBox = row.getBoundingClientRect();
  if (rowBox.top < top) scrollSurface.scrollTop -= top - rowBox.top;
  else if (rowBox.bottom > bottom) scrollSurface.scrollTop += rowBox.bottom - bottom;
}

/** The rows of a menu: icon, label, optional hint and check. `sheet` gives phone-sized rows. */
export function MenuItems({
  items,
  onClose,
  sheet = false,
  roomy = false,
  inMenu = true,
  destructiveTone = "destructive",
}: {
  items: MenuItem[];
  onClose: () => void;
  sheet?: boolean;
  /** Larger rows on a desktop, for a menu with controls above them. */
  roomy?: boolean;
  /** Off where the rows sit in a dialog: they are then plain buttons. */
  inMenu?: boolean;
  destructiveTone?: "destructive" | "accent";
}) {
  return (
    <>
      {items.map((item, i) => (
        <Fragment key={`${item.label}-${i}`}>
          {item.dividerBefore && i > 0 && (
            <div
              role="separator"
              className={sheet ? "my-1 border-t border-[var(--border)]/60" : "my-1 border-t border-[var(--border)]/70"}
            />
          )}
          <button
            type="button"
            role={
              !inMenu
                ? undefined
                : item.toggle
                  ? "menuitemcheckbox"
                  : item.checked === undefined
                    ? "menuitem"
                    : "menuitemradio"
            }
            aria-checked={item.checked}
            aria-haspopup={item.opensSubmenu ? "menu" : item.opensDialog ? "dialog" : undefined}
            // The parent row is gone while its submenu shows, so a row you can press is always closed.
            aria-expanded={item.opensSubmenu ? false : undefined}
            data-menu-item-id={item.id}
            data-menu-destructive={item.destructive ? "" : undefined}
            data-menu-submenu={item.opensSubmenu ? "" : undefined}
            disabled={item.disabled}
            aria-disabled={item.unavailable || undefined}
            onClick={() => {
              if (item.disabled) return;
              item.onSelect();
              if (!item.opensSubmenu) onClose();
            }}
            className={cn(
              "flex w-full items-center gap-2 text-left transition-colors outline-none focus-visible:bg-[var(--accent)]",
              sheet
                ? "min-h-13 rounded-lg px-3 text-sm"
                : roomy
                  ? "min-h-10 rounded-lg px-2.5 text-sm"
                  : "px-3 py-1.5 text-xs",
              item.disabled || item.unavailable
                ? "cursor-not-allowed text-[var(--muted-foreground)] opacity-50"
                : item.destructive
                  ? destructiveTone === "accent"
                    ? "text-[var(--primary)] hover:bg-[var(--primary)]/10"
                    : "text-[var(--destructive)] hover:bg-[var(--destructive)]/10"
                  : "text-[var(--foreground)] hover:bg-[var(--accent)]",
            )}
          >
            {item.icon && <span className="shrink-0 text-[var(--muted-foreground)]">{item.icon}</span>}
            <span className="min-w-0 flex-1">
              <span className="block truncate">{item.label}</span>
              {item.hint && (
                <span
                  className={`block truncate ${sheet ? "text-[13px]" : "text-[0.625rem]"} text-[var(--muted-foreground)]`}
                >
                  {item.hint}
                </span>
              )}
            </span>
            {item.checked && <Check size="0.75rem" className="shrink-0 text-[var(--primary)]" />}
            {item.opensSubmenu && (
              <ChevronRight size="0.875rem" aria-hidden="true" className="shrink-0 text-[var(--muted-foreground)]" />
            )}
          </button>
        </Fragment>
      ))}
    </>
  );
}
