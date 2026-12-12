// ──────────────────────────────────────────────
// Tracker Panel visibility
//
// Chat Settings remembers which tracker surface a chat uses. Closing that surface
// only hides it; the Trackers button opens it again without changing the choice.
// ──────────────────────────────────────────────
import { create } from "zustand";
import { TRACKER_PANEL_BUBBLE_ID, useFloatingWindowStore } from "../stores/floating-window.store";
import { useUIStore } from "../stores/ui.store";

/**
 * A docked panel squeezed to a slim rail widens over the chat while the person edits trackers or opens a
 * tile, then goes back to slim. Kept out of the UI store so it is never saved or synced.
 */
export const useTrackerPanelWidenStore = create<{
  widened: boolean;
  setWidened: (widened: boolean) => void;
  /** The panel is in Edit mode: only then does its docked edge show the resize grip. */
  editing: boolean;
  setEditing: (editing: boolean) => void;
}>((set) => ({
  widened: false,
  setWidened: (widened) => set({ widened }),
  editing: false,
  setEditing: (editing) => set({ editing }),
}));

/** Width the slim rail widens to: the panel's chosen width, at least a readable card's. */
export const TRACKER_PANEL_WIDENED_MIN_WIDTH = 300;

/** Close the panel while preserving the chat's Tracker Panel preference. */
export function closeTrackerPanel() {
  useFloatingWindowStore.getState().closeWindow(TRACKER_PANEL_BUBBLE_ID);
}

/**
 * Chat settings' Tracker panel switch (the dice in its header, the Quick switch, the row under Trackers control): one
 * press turns the panel on for this chat and shows it, the next turns it off (the Trackers window comes back).
 */
export function setChatTrackerPanelShown(chatId: string, shown: boolean) {
  const ui = useUIStore.getState();
  if (!shown) {
    ui.setTrackerPanelOpen(false, chatId);
    return;
  }
  // Open needs the panel enabled first.
  ui.setTrackerPanelEnabled(true);
  ui.setTrackerPanelOpen(true, chatId);
  // Closed with its own X, a docked panel's surface stays closed: the switch shows it again (it read "on" with no
  // panel, and the next press turned it off, QC panel 5). Touch layouts open theirs from the strip.
  if (!touchLayout()) useFloatingWindowStore.getState().openWindow(TRACKER_PANEL_BUBBLE_ID, null, { focus: false });
}

function touchLayout() {
  return typeof document !== "undefined" && document.documentElement.dataset.overhaul === "mobile";
}

/**
 * Whether Chat settings' Tracker panel switch is on: the panel is enabled and this chat shows it (and, outside the
 * touch layouts, it isn't closed with its X).
 */
export function useChatTrackerPanelShown() {
  const surfaceOpen = useFloatingWindowStore((s) => s.open[TRACKER_PANEL_BUBBLE_ID] === true);
  const shown = useUIStore((s) => s.trackerPanelEnabled && s.trackerPanelOpen);
  return shown && (surfaceOpen || touchLayout());
}
