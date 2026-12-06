// ──────────────────────────────────────────────
// Tracker Panel visibility
//
// Chat Settings remembers which tracker surface a chat uses. Closing that surface
// only hides it; the Trackers button opens it again without changing the choice.
// ──────────────────────────────────────────────
import { create } from "zustand";
import { TRACKER_PANEL_BUBBLE_ID, useFloatingWindowStore } from "../stores/floating-window.store";

/**
 * A docked panel squeezed to a slim rail widens over the chat while the person edits trackers or opens a
 * tile, then goes back to slim. Kept out of the UI store so it is never saved or synced.
 */
export const useTrackerPanelWidenStore = create<{
  widened: boolean;
  setWidened: (widened: boolean) => void;
}>((set) => ({
  widened: false,
  setWidened: (widened) => set({ widened }),
}));

/** Width the slim rail widens to: the panel's chosen width, at least a readable card's. */
export const TRACKER_PANEL_WIDENED_MIN_WIDTH = 300;

/** Close the panel while preserving the chat's Tracker Panel preference. */
export function closeTrackerPanel() {
  useFloatingWindowStore.getState().closeWindow(TRACKER_PANEL_BUBBLE_ID);
}
