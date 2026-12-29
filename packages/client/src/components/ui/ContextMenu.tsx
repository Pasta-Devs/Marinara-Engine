// ContextMenu — small portal-rendered right-click menu
//
// Anchored at a point rather than an element (see `Popover` for that). Rows, keys and dismissal are shared with
// `Popover`: `MenuItems`, `moveMenuFocus` and `useDismiss`.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useDragControls } from "framer-motion";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { useDismiss } from "../../hooks/use-dismiss";
import { BOTTOM_SHEET_CLASS } from "./neutral-surface-styles";
import { MenuItems, moveMenuFocus, POPOVER_Z_INDEX, type MenuItem } from "./Popover";
import { NARROW_TOUCH_PHONE_QUERY, REDUCED_MOTION_QUERY, useMatchMedia } from "../../hooks/use-match-media";

export type ContextMenuItem = MenuItem;

export interface ContextMenuProps {
  /** Page-relative coordinates (e.clientX / e.clientY) where the menu should anchor. */
  x: number;
  y: number;
  items: ContextMenuItem[];
  /** Names what the menu acts on. Shown on the phone sheet, where the row is no longer beside it. */
  title?: string;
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
  title,
  onClose,
  destructiveTone = "destructive",
  autoFocus = false,
  align = "start",
  side = "below",
  zIndex = POPOVER_Z_INDEX,
  catchOutside = false,
  targetDocument,
  chatStyle = false,
}: ContextMenuProps) {
  const doc = targetDocument ?? document;
  const win = doc.defaultView ?? window;
  const ref = useRef<HTMLDivElement | null>(null);
  const opener = useRef(lastPressedButton);
  const [pos, setPos] = useState({ left: x, top: y });
  // On a touch phone the menu is an action sheet: rows a thumb can hit, no hunting near the finger.
  const [sheet] = useState(() => win.matchMedia(NARROW_TOUCH_PHONE_QUERY).matches);

  const { t } = useTranslation();
  const drag = useDragControls();
  const still = useMatchMedia(REDUCED_MOTION_QUERY);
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

  // Keyboard users land inside the menu, and return to where they were when it closes.
  useEffect(() => {
    if (!autoFocus) return;
    const previous = doc.activeElement instanceof win.HTMLElement ? doc.activeElement : null;
    const menu = ref.current;
    (
      menu?.querySelector<HTMLButtonElement>('button[aria-checked="true"]:not(:disabled)') ??
      menu?.querySelector<HTMLButtonElement>("button:not(:disabled)")
    )?.focus({ preventScroll: true });
    return () => previous?.focus({ preventScroll: true });
  }, [autoFocus, doc, win]);

  // Arrow keys reach the menu even while focus is still on the page, except from a text field. A point-anchored
  // menu can't follow the page, so scrolling the page behind it or resizing the window closes it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const menu = ref.current;
      const active = doc.activeElement;
      if (!menu) return;
      const typing =
        active instanceof win.HTMLElement &&
        !menu.contains(active) &&
        active.matches("input, textarea, select, [contenteditable]");
      if (!typing) moveMenuFocus(menu, e);
    };
    const onScroll = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    win.addEventListener("keydown", onKey, true);
    const raf = win.requestAnimationFrame(() => {
      win.addEventListener("scroll", onScroll, true);
      win.addEventListener("resize", onClose);
    });
    return () => {
      win.cancelAnimationFrame(raf);
      win.removeEventListener("keydown", onKey, true);
      win.removeEventListener("scroll", onScroll, true);
      win.removeEventListener("resize", onClose);
    };
  }, [onClose, doc, win]);

  return createPortal(
    <>
      {/* Catches the outside tap: the outside-press handler closes the menu and the tap lands here, not on the page. */}
      {sheet && <div aria-hidden="true" data-layer-backdrop className="fixed inset-0 bg-black/55" style={{ zIndex }} />}
      {sheet ? (
        <motion.div
          ref={ref}
          role="menu"
          style={{ position: "fixed", left: 0, right: 0, bottom: 0, zIndex }}
          className={cn("mari-menu mari-context-menu flex max-h-[85dvh] flex-col px-2", BOTTOM_SHEET_CLASS)}
          initial={still ? false : { y: "100%" }}
          animate={{ y: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 38 }}
          drag="y"
          dragListener={false}
          dragControls={drag}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.7 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > 80 || info.velocity.y > 500) onClose();
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {/* Only the grab handle and title drag the sheet, so a long list still scrolls. */}
          <div className="shrink-0 touch-none pt-2" onPointerDown={(e) => drag.start(e)}>
            <div aria-hidden="true" className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-[var(--muted-foreground)]/40" />
            {title && <div className="mari-sheet-title">{title}</div>}
          </div>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            <MenuItems items={items} onClose={onClose} sheet destructiveTone={destructiveTone} />
          </div>
          <button
            type="button"
            onClick={onClose}
            className="my-1.5 h-12 shrink-0 rounded-2xl bg-[color-mix(in_srgb,var(--foreground)_10%,transparent)] text-base font-bold text-[var(--foreground)] active:scale-[0.98]"
          >
            {t("ui.menu.cancel")}
          </button>
        </motion.div>
      ) : (
        <div
          ref={ref}
          role="menu"
          style={{ position: "fixed", left: pos.left, top: pos.top, zIndex }}
          className={cn(
            "mari-menu mari-context-menu max-h-[calc(var(--mari-visual-viewport-height,100dvh)-0.5rem)] min-w-[12rem] max-w-[min(20rem,calc(100vw-0.5rem))] overflow-y-auto py-1 animate-fade-in-up",
            chatStyle && "mari-chat-style-surface",
          )}
          onContextMenu={(e) => e.preventDefault()}
        >
          <MenuItems items={items} onClose={onClose} sheet={false} destructiveTone={destructiveTone} />
        </div>
      )}
    </>,
    doc.body,
  );
}
