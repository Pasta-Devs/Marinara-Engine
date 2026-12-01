// ──────────────────────────────────────────────
// Focus goes back where an inline message edit started
// ──────────────────────────────────────────────
// QC p6-03: saving or cancelling an inline edit removed the focused editor, and focus fell to the page's hidden
// heading: typing went nowhere and Tab started over. When the edit ends, focus returns to what opened it (the
// composer for Up Arrow, the Edit button), or to the message itself when that is gone (a closed action sheet).
import { useEffect, useRef, type RefObject } from "react";

function canTakeFocus(element: HTMLElement | null): element is HTMLElement {
  return (
    !!element &&
    element.isConnected &&
    element !== document.body &&
    element.getClientRects().length > 0 &&
    !element.closest("[inert], [aria-hidden='true']") &&
    !(element as HTMLButtonElement).disabled
  );
}

/** Focuses the message root, or its first focusable part (a message row is not always a Tab stop). */
function focusMessage(root: HTMLElement | null) {
  if (!root?.isConnected) return;
  if (root.tabIndex >= 0) {
    root.focus({ preventScroll: true });
    return;
  }
  // Not a Tab stop of its own: it takes focus from here only (tabindex -1), so Tab carries on from this message.
  if (!root.hasAttribute("tabindex")) root.setAttribute("tabindex", "-1");
  root.focus({ preventScroll: true });
}

export function useEditFocusReturn(editing: boolean, messageRef: RefObject<HTMLElement | null>) {
  const openerRef = useRef<HTMLElement | null>(null);
  const wasEditingRef = useRef(false);
  // Read while rendering the first editing frame: by the time an effect runs, the editor has taken focus.
  if (editing && !wasEditingRef.current && typeof document !== "undefined") {
    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
  }
  useEffect(() => {
    const was = wasEditingRef.current;
    wasEditingRef.current = editing;
    if (!was || editing) return;
    const opener = openerRef.current;
    openerRef.current = null;
    const active = document.activeElement;
    // Focus already moved on (a click elsewhere, another window): leave it there.
    if (active && active !== document.body && !messageRef.current?.contains(active)) return;
    if (canTakeFocus(opener)) opener.focus({ preventScroll: true });
    else focusMessage(messageRef.current);
  }, [editing, messageRef]);
}
