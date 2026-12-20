import { useEffect, useRef, type RefObject } from "react";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import { useDialogFocusScope } from "../../hooks/use-dialog-focus-scope";
import { isBrowserExtensionUi } from "../../lib/chat-floating-ui-events";
import { isModalOverlayOpen } from "../../lib/layer-stack";

/** No dialog is open above it (a Modal; menus and popovers are not counted). */
const notUnderModal = () => !isModalOverlayOpen();

/**
 * Focus, Escape and the back gesture for a floating editor window with no backdrop (the connection editor #10124,
 * the section editors #10447). While `active`, focus moves into `windowRef` and back to what opened it when it stops,
 * unless a dialog (a Modal) is open above it then; with no backdrop it traps nothing. Escape and back call `onClose`
 * only while focus is in the window, and never past a dialog or menu open above it (a confirm, a picker), which takes
 * the key first. A click into the chat beside it closes nothing.
 */
export function useFloatWindowDismiss(
  active: boolean,
  windowRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  closeDisabled = false,
) {
  useDialogFocusScope(active, windowRef, windowRef, undefined, undefined, notUnderModal, false);

  const closeRef = useRef({ onClose, closeDisabled });
  closeRef.current = { onClose, closeDisabled };
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
      if (isBrowserExtensionUi(event.target) || isModalOverlayOpen()) return;
      const root = windowRef.current;
      const inside = event.target instanceof Node && root?.contains(event.target);
      if (!inside && !root?.contains(document.activeElement)) return;
      if (!closeRef.current.closeDisabled) closeRef.current.onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [active, windowRef]);
  useBackDismiss(active, () => {
    if (!closeRef.current.closeDisabled) closeRef.current.onClose();
  });
}
