import { cn } from "../../lib/utils";
import { TRACKER_TEXT_ROW } from "../../features/tracker-panel/lib/tracker-panel.constants";

/** Chat settings' standard button (SETTINGS_BUTTON_CLASS), kept here so the tracker views don't load the Settings controls. */
export const DRAWER_BUTTON_CLASS = "mari-chrome-control mari-chrome-control--small text-[0.6875rem]";
const TRACKER_ACTIVITY_ACTION_CLASS = cn(TRACKER_TEXT_ROW, "min-h-7 gap-1 px-1 py-1 font-medium");

export interface HudActionLook {
  /** Inside the Tracker Panel: its compact rows. */
  trackerPanel?: boolean;
  /** Inside Chat settings: the drawer's standard buttons. */
  actionButtons?: boolean;
}

/**
 * The Agent activity footer (Stop agents, Clear Trackers, Re-run trackers, Retry): menu rows in the tracker window and
 * Tracker Panel, the drawer's standard buttons in Chat settings (panel 4, owner call: the drawer's buttons match).
 */
export function hudActionClass(rowClass: string, look: HudActionLook): string {
  if (look.actionButtons) return DRAWER_BUTTON_CLASS;
  return cn(rowClass, look.trackerPanel && TRACKER_ACTIVITY_ACTION_CLASS);
}

/** The footer holding those actions: a divided list of rows, or one wrapping line of buttons. */
export function hudActionsFooterClass(look: HudActionLook): string {
  if (look.actionButtons) return "flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] px-3 py-2";
  return cn(
    "divide-y divide-[var(--border)] border-t border-[var(--border)]",
    look.trackerPanel && "mx-1 divide-[var(--border)]/28 border-[var(--border)]/30",
  );
}
