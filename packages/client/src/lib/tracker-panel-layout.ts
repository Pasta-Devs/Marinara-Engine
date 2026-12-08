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
