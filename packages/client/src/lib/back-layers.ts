// ──────────────────────────────────────────────
// Derives the back-dismissable layer stack from store state.
//
// Read-only over `ui.store` / `dialog.store`; no overlay component has to know
// this file exists. Ordered outermost → innermost — `back-navigation.ts` closes
// the last entry.
// ──────────────────────────────────────────────
import { isMobileShellViewport, selectSidebarShown, useUIStore } from "../stores/ui.store";
import { TRACKER_PANEL_BUBBLE_ID, useFloatingWindowStore } from "../stores/floating-window.store";
import { closeTrackerPanel } from "./tracker-panel-surface";
import { useDialogStore } from "../stores/dialog.store";
import { dismissActiveDialog, showConfirmDialog } from "./app-dialogs";
import { translate } from "../localization/i18n";
import type { BackLayer } from "./back-navigation";
import { afterHeldEditorLeave, hasEditorLeaveHandler, heldEditorLeaves } from "./editor-leave";

/**
 * The shell docks the sidebar / right panel / tracker panel on a desktop-sized
 * viewport and floats them over the content below it (`AppShell.tsx`'s
 * `shellOverlayMode`). Only the floating form is something back should dismiss:
 * a docked panel is layout, not an overlay, and treating it as one would leave
 * a desktop browser permanently unable to navigate away.
 */
function isShellOverlayMode() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return isMobileShellViewport();
}

let detailCloseInFlight = false;

/**
 * Runs `close` for the open full-page surfaces behind the unsaved-changes confirm, so neither hardware back nor the
 * on-screen buttons can discard an edit silently. An editor with a leave handler saves itself on the way out
 * (the store's `set` routes the leave through it), so only an editor without one is asked.
 */
async function requestSurfaceClose(close: () => void): Promise<boolean> {
  if (detailCloseInFlight) return false;
  const ui = useUIStore.getState();
  if (!ui.hasAnyDetailOpen()) return true;

  if (ui.editorDirty && !hasEditorLeaveHandler(ui)) {
    detailCloseInFlight = true;
    try {
      const discard = await showConfirmDialog({
        title: translate("ui.layout.chatsidebar.unsavedChanges"),
        message: translate("ui.layout.chatsidebar.youHaveUnsavedChangesDiscardAndContinue"),
        confirmLabel: translate("ui.agents.agenteditor.discard"),
        tone: "destructive",
      });
      if (!discard) return false;
    } finally {
      detailCloseInFlight = false;
    }
  }

  const held = heldEditorLeaves();
  close();
  const closed = () => !useUIStore.getState().hasAnyDetailOpen();
  // An editor that saves itself holds the close until its save lands: report it then, and never if the save fails
  // (the editor stays, so what the caller does after a close mustn't run).
  if (heldEditorLeaves() !== held) return new Promise((resolve) => afterHeldEditorLeave(() => resolve(closed())));
  return closed();
}

/** Closes the front-most surface the way the on-screen Back button does: one step back through the surfaces opened before it. */
export function requestCloseTopSurface() {
  return requestSurfaceClose(() => useUIStore.getState().closeTopMainSurface());
}

/**
 * Closes every open full-page surface at once, straight to the chat (or Home), through the same unsaved-changes guard.
 * Resolves true once none is open (also when none was).
 */
export function requestCloseAllSurfaces() {
  return requestSurfaceClose(() => useUIStore.getState().closeAllDetails());
}

export function getStoreBackLayers(): BackLayer[] {
  const ui = useUIStore.getState();
  const dialog = useDialogStore.getState();
  const layers: BackLayer[] = [];

  if (isShellOverlayMode()) {
    if (selectSidebarShown(ui))
      layers.push({ id: "sidebar", close: () => useUIStore.getState().setSidebarOpen(false) });
    if (ui.rightPanelOpen) layers.push({ id: "right-panel", close: () => useUIStore.getState().closeRightPanel() });
    // The chat's panel preference leaves a button on screen; only the open panel is a layer.
    const trackerPanelShowing =
      ui.trackerPanelEnabled &&
      ui.trackerPanelOpen &&
      useFloatingWindowStore.getState().open[TRACKER_PANEL_BUBBLE_ID] === true;
    if (trackerPanelShowing) layers.push({ id: "tracker-panel", close: () => closeTrackerPanel() });
  }

  if (ui.hasAnyDetailOpen())
    layers.push({
      id: "detail",
      close: () => {
        void requestCloseTopSurface();
      },
    });

  // Store-driven modals also register themselves through `Modal`; the two
  // handful that render their own shell are only reachable via this entry.
  if (ui.modal) layers.push({ id: "modal", close: () => useUIStore.getState().closeModal() });

  // Dismissing must go through `app-dialogs`, not `closeDialog()` — the store
  // holds no resolver, so closing it directly would hang the awaiting caller.
  if (dialog.dialog) layers.push({ id: "dialog", close: dismissActiveDialog });

  return layers;
}
