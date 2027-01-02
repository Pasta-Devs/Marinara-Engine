// ContextMenu — small portal-rendered right-click menu
//
// Anchored at a point rather than an element (see `Popover` for that). Rows, keys and dismissal are shared with
// `Popover`: `MenuItems`, `moveMenuFocus` and `useDismiss`.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/utils";
import { useDismiss } from "../../hooks/use-dismiss";
import { BOTTOM_SHEET_CLASS } from "./neutral-surface-styles";
import { MenuItems, moveMenuFocus, POPOVER_Z_INDEX, type MenuItem } from "./Popover";
import { NARROW_TOUCH_PHONE_QUERY } from "../../hooks/use-match-media";

export type ContextMenuItem = MenuItem;

export interface ContextMenuProps {
  /** Page-relative coordinates (e.clientX / e.clientY) where the menu should anchor. */
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
  /** Visual treatment for destructive items. Defaults to the semantic destructive color. */
  destructiveTone?: "destructive" | "accent";
  /** Opened from the keyboard: focus the first item, and return focus when the menu closes. */
  autoFocus?: boolean;
  /** "end" puts the menu's right edge at x, so a button near the right edge opens it leftward. */
  align?: "start" | "end";
  /** "above" puts the menu's bottom edge at y, for an opener near the bottom such as a footer button. */
  side?: "below" | "above";
  /** Its stacking layer. Defaults to the popover layer; a menu opened inside Prof. Mari's omnibar passes one above it. */
  zIndex?: number | string;
  /** The press outside that closes it goes no further, so it never also opens the row under it. A layer over the page
   *  can't do this alone: a touch closes the menu on lift, and its click then lands on whatever is under the finger. */
  catchOutside?: boolean;
  /** Document to portal into (for popped-out DetachedWindow surfaces). Defaults to the main document. */
  targetDocument?: Document;
  /** Opened on a chat message: takes the chat style too, like the message menu beside it. */
  chatStyle?: boolean;
  /**
   * Controls above the rows. The menu is then a dialog with roomier rows. It stays open while the page scrolls, because
   * a control may resize the page, and on a phone it leaves the page behind it easier to see.
   */
  header?: ReactNode;
  /** Names the menu for screen readers. */
  label?: string;
}

// The button under the last left press, so a menu knows which button opened it.
let lastPressedButton: Element | null = null;
if (typeof document !== "undefined") {
  document.addEventListener(
    "pointerdown",
    (e) => {
      lastPressedButton = e.button === 0 && e.target instanceof Element ? e.target.closest("button") : null;
    },
    true,
  );
  // A keyboard click (detail 0) has no pointerdown, so its own button is the opener.
  document.addEventListener(
    "click",
    (e) => {
      if (e.detail === 0 && e.target instanceof Element) lastPressedButton = e.target.closest("button");
    },
    true,
  );
}

/** Right-click menu anchored at (x, y). Auto-flips when it would clip the viewport. */
export function ContextMenu({
  x,
  y,
  items,
  onClose,
  destructiveTone = "destructive",
  autoFocus = false,
  align = "start",
  side = "below",
  zIndex = POPOVER_Z_INDEX,
  catchOutside = false,
  targetDocument,
  chatStyle = false,
  header,
  label,
}: ContextMenuProps) {
  const doc = targetDocument ?? document;
  const win = doc.defaultView ?? window;
  const ref = useRef<HTMLDivElement | null>(null);
  const opener = useRef(lastPressedButton);
  const [pos, setPos] = useState({ left: x, top: y });
  // On a touch phone the menu is an action sheet: rows a thumb can hit, no hunting near the finger.
  const [sheet] = useState(() => win.matchMedia(NARROW_TOUCH_PHONE_QUERY).matches);

  // Escape, a press outside, back, and a press on the opener (which only closes).
  useDismiss(ref, true, onClose, { openerRef: opener, swallowOutsideClick: catchOutside });

  // Flip / clamp the menu so it always stays inside the viewport. A layout effect, so it never paints at the
  // unadjusted spot first.
  // It places again when its size changes (items that load late), so a menu above its opener never grows over it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => {
      const rect = el.getBoundingClientRect();
      let left = align === "end" ? x - rect.width : x;
      let top = side === "above" ? y - rect.height : y;
      if (left + rect.width > win.innerWidth - 4) left = win.innerWidth - rect.width - 4;
      if (top + rect.height > win.innerHeight - 4) top = win.innerHeight - rect.height - 4;
      if (left < 4) left = 4;
      if (top < 4) top = 4;
      setPos((old) => (old.left === left && old.top === top ? old : { left, top }));
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    return () => observer.disconnect();
  }, [x, y, align, side, win]);

  const hasHeader = header !== undefined;

  // Keyboard users land inside the menu, and return to where they were when it closes.
  useEffect(() => {
    if (!autoFocus) return;
    const previous = doc.activeElement instanceof win.HTMLElement ? doc.activeElement : null;
    const menu = ref.current;
    (
      (hasHeader ? menu?.querySelector<HTMLInputElement>("input") : null) ??
      menu?.querySelector<HTMLButtonElement>('button[aria-checked="true"]:not(:disabled)') ??
      menu?.querySelector<HTMLButtonElement>("button:not(:disabled)")
    )?.focus({ preventScroll: true });
    return () => previous?.focus({ preventScroll: true });
  }, [autoFocus, doc, hasHeader, win]);

  // Arrow keys reach the menu even while focus is still on the page, except from a text field. A point-anchored
  // menu can't follow the page, so scrolling the page behind it or resizing the window closes it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const menu = ref.current;
      const active = doc.activeElement;
      if (!menu) return;
      const typing = active instanceof win.HTMLElement && active.matches("input, textarea, select, [contenteditable]");
      if (!typing) moveMenuFocus(menu, e);
    };
    const onScroll = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    win.addEventListener("keydown", onKey, true);
    const raf = win.requestAnimationFrame(() => {
      win.addEventListener(hasHeader ? "wheel" : "scroll", onScroll, true);
      // A sheet hangs on no point, and an Android keyboard that closes as it opens resizes the window.
      if (!sheet) win.addEventListener("resize", onClose);
    });
    return () => {
      win.cancelAnimationFrame(raf);
      win.removeEventListener("keydown", onKey, true);
      win.removeEventListener(hasHeader ? "wheel" : "scroll", onScroll, true);
      win.removeEventListener("resize", onClose);
    };
  }, [onClose, doc, hasHeader, sheet, win]);

  return createPortal(
    <>
      {/* Catches the outside tap: the outside-press handler closes the menu and the tap lands here, not on the page. */}
      {sheet && (
        <div
          aria-hidden="true"
          data-layer-backdrop
          className={cn("fixed inset-0", hasHeader ? "bg-black/25" : "bg-black/55")}
          style={{ zIndex }}
        />
      )}
      <div
        ref={ref}
        role={hasHeader ? "dialog" : "menu"}
        aria-label={label}
        style={
          sheet
            ? { position: "fixed", left: 0, right: 0, bottom: 0, zIndex }
            : { position: "fixed", left: pos.left, top: pos.top, zIndex }
        }
        className={
          sheet
            ? cn(
                "mari-menu mari-context-menu max-h-[80dvh] overflow-y-auto px-2 animate-fade-in-up",
                BOTTOM_SHEET_CLASS,
              )
            : cn(
                "mari-menu mari-context-menu max-h-[calc(var(--mari-visual-viewport-height,100dvh)-0.5rem)] min-w-[12rem] max-w-[min(20rem,calc(100vw-0.5rem))] overflow-y-auto py-1 animate-fade-in-up",
                hasHeader && "w-[19rem] p-1.5",
                chatStyle && "mari-chat-style-surface",
              )
        }
        onContextMenu={(e) => e.preventDefault()}
      >
        {header}
        {hasHeader && <div aria-hidden="true" className="mb-1 border-t border-[var(--border)]/70" />}
        <MenuItems
          items={items}
          onClose={onClose}
          sheet={sheet}
          roomy={hasHeader}
          inMenu={!hasHeader}
          destructiveTone={destructiveTone}
        />
      </div>
    </>,
    doc.body,
  );
}
