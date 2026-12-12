// ──────────────────────────────────────────────
// A tracker's own buttons (re-run, lock, add...) in the Trackers window
//
// Inside the Trackers window each tracker sits in a drawer that already shows its name, and a popped-out tracker
// gets a window title bar (or, docked, a tab row). The tracker's buttons go there instead of a row of their own,
// so no strip is spent on two or three icons. Outside a tracker drawer (the Tracker panel) they stay in place.
// ──────────────────────────────────────────────
import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** undefined: not in a tracker drawer. null: in one, its header not mounted yet. */
export const TrackerDrawerToolsHost = createContext<HTMLElement | null | undefined>(undefined);

/** True inside a phone tracker sheet, whose title bar holds the one lock mode button: the trackers in it show none. */
export const TrackerLockInWindowHeader = createContext(false);

export function useInTrackerDrawer() {
  return useContext(TrackerDrawerToolsHost) !== undefined;
}

export function TrackerHeadTools({ children, className }: { children: ReactNode; className?: string }) {
  const host = useContext(TrackerDrawerToolsHost);
  if (host === undefined) return <span className={className}>{children}</span>;
  if (!host) return null;
  return createPortal(
    <span className="mari-hud-head-tools mari-tracker-drawer-tools flex items-center gap-1">{children}</span>,
    host,
  );
}
