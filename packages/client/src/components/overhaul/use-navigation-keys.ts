// ──────────────────────────────────────────────
// UI overhaul (desktop shell): keys and mouse buttons for moving around
//
// Back / Forward between places (place-history.ts): Alt+← / Alt+→, ⌘[ / ⌘] on a
// Mac, and the mouse's back and forward buttons. Tabs: Alt+Shift+← / Alt+Shift+→
// (or Alt+Page Up / Alt+Page Down) for the previous or next tab, Alt+Shift+1…8
// for a tab by its place, Alt+Shift+9 for the last one, Alt+W to close the tab
// on screen. Alt+Shift+digit instead of Alt+digit: Chrome and Firefox on Linux
// keep Alt+1…9 for their own tabs and never hand them to the page.
//
// None of them fire while a dialog, Search or another window is open. The tab keys
// also work from the message box and other text boxes (QC panel 3 p6-02): on Windows
// and Linux, Alt+Shift and Alt+Page Up / Page Down type nothing there, and Alt+W
// types nothing either. On a Mac Option types symbols and Option+Shift+arrows
// select by word, so there they wait until you leave the box.
//
// The phone layout (also an iPad held upright, QC panel 3 p6-11) has no place
// history: its tab keys work the same, and Alt+← closes what is on top, like
// the left-edge swipe (back-navigation.ts).
// ──────────────────────────────────────────────
import { useEffect, useRef } from "react";
import { isApplePlatform } from "../../lib/command-center";
import { isTypingTarget } from "../../lib/keyboard-shortcuts";
import { isModalOverlayOpen } from "../../lib/layer-stack";
import { useDialogStore } from "../../stores/dialog.store";
import { overhaulTabKey, useOverhaulStore } from "../../stores/overhaul.store";
import { navigationKeyPlan, tabKeyTarget, tabMoveIndex } from "../../lib/navigation-keys";
import { useUIStore } from "../../stores/ui.store";
import { activateTab, closeTabAndMove, currentTabNow } from "./OverhaulTopBar";
import { goBackPlace, goForwardPlace, placeHistoryActive, usePlaceHistory } from "./place-history";
import { browserBackStepsPlaces } from "../../lib/back-layers";
import { getBackLayerStack } from "../../lib/back-navigation";
import { SPLIT_PANE } from "../../lib/split-view-env";

/** Something else has the keyboard: a dialog, a window over the page, or Search. */
function somethingOver(): boolean {
  const ui = useUIStore.getState();
  return ui.omnibarOpen || !!ui.modal || !!useDialogStore.getState().dialog || isModalOverlayOpen();
}

function eventTypes(event: Event): boolean {
  const path = typeof event.composedPath === "function" ? event.composedPath() : [event.target];
  return path.some((node) => isTypingTarget(node));
}

/** Mouse buttons 3 and 4 (counted from 0): the side buttons most mice have for Back and Forward. */
const MOUSE_BACK = 3;
const MOUSE_FORWARD = 4;

/** `beforeTabChange`: the phone layout closes its Chats and Library pages first, as its title swipe does. */
export function useNavigationKeys(beforeTabChange?: () => void) {
  const beforeTabChangeRef = useRef(beforeTabChange);
  beforeTabChangeRef.current = beforeTabChange;
  useEffect(() => {
    const apple = isApplePlatform();
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.repeat) return;
      if (!useOverhaulStore.getState().enabled || SPLIT_PANE || somethingOver()) return;
      const plan = navigationKeyPlan(event, {
        apple,
        typing: eventTypes(event),
        placeHistory: placeHistoryActive(),
        backLayers: getBackLayerStack().length,
      });
      if (!plan) return;
      if (plan.kind === "close-layer") {
        // The phone layout: Back closes what is on top, the same as the edge swipe and the browser's Back.
        event.preventDefault();
        window.history.back();
        return;
      }
      if (plan.kind === "place") {
        const moved = plan.step === -1 ? goBackPlace() : goForwardPlace();
        if (moved) event.preventDefault();
        return;
      }
      const { action } = plan;
      const overhaul = useOverhaulStore.getState();
      const current = currentTabNow();
      const currentKey = current ? overhaulTabKey(current) : null;
      if (action.kind === "close") {
        if (!current || !overhaul.tabs.some((tab) => overhaulTabKey(tab) === currentKey)) return;
        event.preventDefault();
        beforeTabChangeRef.current?.();
        closeTabAndMove(current, overhaul.tabs, currentKey);
        return;
      }
      if (action.kind === "move") {
        // Alt+Shift+Page Up / Page Down move the tab on screen, like the tab menu's Move left / Move right.
        if (!currentKey) return;
        const index = tabMoveIndex(overhaul.tabs, currentKey, action.step);
        if (!overhaul.tabs.some((tab) => overhaulTabKey(tab) === currentKey)) return;
        event.preventDefault();
        if (index !== null) overhaul.moveTab(currentKey, index);
        return;
      }
      const target = tabKeyTarget(overhaul.tabs, currentKey, action);
      if (!target) return;
      event.preventDefault();
      if (overhaulTabKey(target) === currentKey) return;
      beforeTabChangeRef.current?.();
      activateTab(target);
    };

    // The browser goes back on the button's release; taking both halves keeps it from doing so as well.
    let pressed: number | null = null;
    let handled = false;
    const onMouseDown = (event: MouseEvent) => {
      pressed = null;
      if (event.button !== MOUSE_BACK && event.button !== MOUSE_FORWARD) return;
      // With a mouse, the browser's own Back and Forward already step through places (back-layers.ts): the buttons
      // are left to it, so a browser that goes back anyway can't make it two steps.
      if (!placeHistoryActive() || browserBackStepsPlaces() || somethingOver()) return;
      const places = usePlaceHistory.getState();
      if (event.button === MOUSE_BACK ? !places.canBack : !places.canForward) return;
      pressed = event.button;
      event.preventDefault();
    };
    const onMouseUp = (event: MouseEvent) => {
      if (pressed === null || event.button !== pressed) return;
      pressed = null;
      handled = true;
      event.preventDefault();
      if (event.button === MOUSE_BACK) goBackPlace();
      else goForwardPlace();
    };
    const onAuxClick = (event: MouseEvent) => {
      if (handled && (event.button === MOUSE_BACK || event.button === MOUSE_FORWARD)) event.preventDefault();
      handled = false;
    };

    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onMouseDown, true);
    window.addEventListener("mouseup", onMouseUp, true);
    window.addEventListener("auxclick", onAuxClick, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onMouseDown, true);
      window.removeEventListener("mouseup", onMouseUp, true);
      window.removeEventListener("auxclick", onAuxClick, true);
    };
  }, []);
}
