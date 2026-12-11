interface TrackerPanelDesktopWidthInput {
  preferredWidth: number;
  mainLeft: number;
  mainRight: number;
  chatColumnLeft: number;
  chatColumnRight: number;
  side: "left" | "right";
  gap?: number;
  /** Never narrower than this; AppShell narrows the chat column to leave that room. */
  minWidth?: number;
}

/** Keep the desktop Tracker inside the free gutter beside the centered Roleplay chat column. */
export function resolveTrackerPanelDesktopWidth({
  preferredWidth,
  mainLeft,
  mainRight,
  chatColumnLeft,
  chatColumnRight,
  side,
  gap = 0,
  minWidth = 0,
}: TrackerPanelDesktopWidthInput) {
  const gutterWidth = side === "left" ? chatColumnLeft - mainLeft : mainRight - chatColumnRight;
  return Math.max(minWidth, Math.min(preferredWidth, Math.floor(gutterWidth - gap)));
}

interface TrackerPanelReflowInput {
  /** The chat's width with no room made for the panel (the main area left of docked Chat settings). */
  areaWidth: number;
  /** The free gutter beside the chat column on the panel's side, with no room made for the panel. */
  gutter: number;
  /** The narrowest the panel reads well at. */
  readableWidth: number;
  /** The width the panel takes when the chat makes room for it. */
  panelWidth: number;
  gap?: number;
  /** The chat never gets narrower than this; below it the panel floats over the chat's edge instead. */
  minChatWidth: number;
}

/**
 * Whether the chat narrows to make room for the Tracker panel, as it does for docked Chat settings: when the gutter
 * beside the chat column is too thin for a readable panel and the chat stays wide enough without that room.
 */
export function resolveTrackerPanelReflow({
  areaWidth,
  gutter,
  readableWidth,
  panelWidth,
  gap = 0,
  minChatWidth,
}: TrackerPanelReflowInput) {
  if (Math.floor(gutter - gap) >= readableWidth) return false;
  return areaWidth - panelWidth - gap >= minChatWidth;
}

/** Scale constrained Tracker contents while retaining a readable lower bound and responsive reflow. */
export function resolveTrackerPanelContentScale(preferredWidth: number, resolvedWidth: number, minimumScale = 0.65) {
  if (preferredWidth <= 0 || resolvedWidth <= 0 || resolvedWidth >= preferredWidth) return 1;
  return Math.max(minimumScale, resolvedWidth / preferredWidth);
}

/** Windows at least this wide dock the Tracker panel beside the chat column (owner's call, QC panel 7, call 15). */
export const TRACKER_PANEL_ULTRAWIDE_MIN_VIEWPORT = 2400;

interface TrackerPanelUltrawideDockInput {
  /** The chat's area: its left edge and its width (left of docked Chat settings), with no room made for the panel. */
  areaLeft: number;
  areaWidth: number;
  /** The chat column's width and how far its centre sits from the area's centre, with no room made for the panel. */
  columnWidth: number;
  columnOffset: number;
  panelWidth: number;
  gap: number;
  side: "left" | "right";
}

/**
 * On an ultrawide window the Tracker panel is a column right beside the chat column, the two centred together in the
 * chat's area (the chat makes the panel's room on its side, like docked Chat settings), instead of a card at the
 * area's far edge. Returns the panel's left edge, or null when the column would have to narrow to fit it.
 */
export function resolveTrackerPanelUltrawideDock({
  areaLeft,
  areaWidth,
  columnWidth,
  columnOffset,
  panelWidth,
  gap,
  side,
}: TrackerPanelUltrawideDockInput): number | null {
  // Both sides of the pair keep at least a gap of room, so the column never narrows for the panel.
  const leftover = areaWidth - columnWidth - panelWidth - gap;
  if (columnWidth <= 0 || leftover < gap * 2) return null;
  const pairLeft = areaLeft + leftover / 2 + columnOffset;
  return Math.round(side === "left" ? pairLeft : pairLeft + columnWidth + gap);
}
