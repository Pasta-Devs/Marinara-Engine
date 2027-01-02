import { useEffect, useRef, type RefObject } from "react";

export const FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

/** Whether a control can take focus now: one hidden by CSS (a phone sheet's Close, say) cannot. */
export const isShown = (element: HTMLElement) =>
  !element.hidden && element.getAttribute("aria-hidden") !== "true" && element.getClientRects().length > 0;

function restoreDialogFocus(
  dialog: HTMLElement | null,
  restoreFocusRef: RefObject<HTMLElement | null> | undefined,
  fallback: HTMLElement | null,
) {
  return window.requestAnimationFrame(() => {
    // Focus that reached another control before the frame came (a field in a form that opened in this dialog's place)
    // stays there, as Popover leaves it. The frame can be late: WebKit holds frames back.
    const active = document.activeElement;
    if (active && active !== document.body && !dialog?.contains(active)) return;
    (restoreFocusRef?.current ?? fallback)?.focus();
  });
}

export function useDialogFocusScope(
  open: boolean,
  containerRef: RefObject<HTMLElement | null>,
  initialFocusRef?: RefObject<HTMLElement | null>,
  restoreFocusRef?: RefObject<HTMLElement | null>,
  ownedPortalSelector?: string,
  /** Trap focus only while this scope owns the topmost overlay. */
  isActive?: () => boolean,
  containFocus = true,
) {
  const containFocusRef = useRef(containFocus);
  containFocusRef.current = containFocus;
  const restoreFrameRef = useRef(0);
  // Read while the dialog is being drawn: a field with autoFocus has focus before any effect runs.
  const wasOpenRef = useRef(false);
  const focusedBeforeRef = useRef<Element | null>(null);
  if (open && !wasOpenRef.current) focusedBeforeRef.current = document.activeElement;
  wasOpenRef.current = open;
  useEffect(() => {
    if (!open) return;
    // Open again before focus went back: it stays. React's development double mount gets here on every opening.
    window.cancelAnimationFrame(restoreFrameRef.current);

    const dialog = containerRef.current;
    const focused = dialog?.contains(document.activeElement) ? focusedBeforeRef.current : document.activeElement;
    const opener = focused instanceof HTMLElement ? focused : null;
    const focusInitial = window.requestAnimationFrame(() => {
      const container = containerRef.current;
      // A dialog opened above this one before the frame came (WebKit can hold frames back) owns focus now.
      if (!container || (isActive && !isActive())) return;
      const roots = [
        container,
        ...(ownedPortalSelector ? Array.from(document.querySelectorAll<HTMLElement>(ownedPortalSelector)) : []),
      ];
      if (roots.some((root) => root.contains(document.activeElement))) return;
      initialFocusRef?.current?.focus();
      if (roots.some((root) => root.contains(document.activeElement))) return;
      // The dialog's first control (its Close), unless CSS hides it, as on a phone sheet: then the dialog itself,
      // since the next visible control there is often the main action. Tab and Shift+Tab stay inside from either.
      const first = container.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      const fallback =
        container.querySelector<HTMLElement>("[data-autofocus]") ?? (first && isShown(first) ? first : container);
      fallback.focus();
    });

    const trapFocus = (event: KeyboardEvent) => {
      // A control that used Tab itself (a textarea indenting its lines) keeps focus.
      if (!containFocusRef.current || event.key !== "Tab" || event.defaultPrevented) return;
      if (isActive && !isActive()) return;
      const container = containerRef.current;
      if (!container) return;
      // Focus in another modal (one stacked above this one) belongs to that modal. Compare with this
      // dialog's own overlay: the panel is inside it, so the panel itself never matches.
      const activeModal =
        document.activeElement instanceof Element ? document.activeElement.closest('[aria-modal="true"]') : null;
      const ownModal = container.closest('[aria-modal="true"]');
      if (activeModal && activeModal !== ownModal && !container.contains(activeModal)) return;
      const roots = [
        container,
        ...(ownedPortalSelector ? Array.from(document.querySelectorAll<HTMLElement>(ownedPortalSelector)) : []),
      ];
      const focusable = roots
        .flatMap((root) => Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)))
        .filter(isShown);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) {
        event.preventDefault();
        container.focus();
        return;
      }

      const active = document.activeElement;
      // Focus on the dialog itself counts as outside its controls: Shift+Tab from there would leave the dialog.
      if (active === container || !roots.some((root) => root.contains(active))) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", trapFocus);
    return () => {
      window.cancelAnimationFrame(focusInitial);
      document.removeEventListener("keydown", trapFocus);
      // Closing an underlying dialog must not move focus out of the topmost
      // dialog that was opened above it.
      if (!isActive || isActive()) restoreFrameRef.current = restoreDialogFocus(dialog, restoreFocusRef, opener);
    };
    // isActive is read at event time through a ref-backed callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containerRef, initialFocusRef, open, ownedPortalSelector, restoreFocusRef]);
}
