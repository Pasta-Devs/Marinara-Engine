import { createContext, useContext } from "react";

/**
 * How much room a floating panel has (#10004, #10024). The sidebar is always "narrow"; a floating panel's window turns
 * "medium" once it is wide enough, and each panel decides what that means (Settings: the pages in one row and the
 * section cards in two columns; the lists: their rows in columns). Measured from the window, never from the screen,
 * so the sidebar on a wide tablet (a sheet as wide as the screen) stays narrow.
 */
export type PanelLayout = "narrow" | "medium";

export const PanelLayoutContext = createContext<PanelLayout>("narrow");

/**
 * Whether the panel shows in its floating window rather than the sidebar (#10065). The window draws its own header
 * (title, Dock back, Close), so a panel that draws a header of its own (Chats) leaves it out there.
 */
export const PanelInWindowContext = createContext(false);

/** Where "medium" starts, in rem: two cards or rows of about the sidebar's minimum width each, plus the gaps. */
export const PANEL_MEDIUM_MIN_REM = 45;
/** A window dragged across the line must not flip back and forth on every pixel. */
const HYSTERESIS_PX = 8;

/** Rows per line in a medium list, by the list's own width: three once there is room for three readable rows. */
const LIST_THREE_COLUMNS_REM = 64;

function listColumns(width: number): number {
  const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return width >= LIST_THREE_COLUMNS_REM * remPx ? 3 : 2;
}

/**
 * The `columns` a panel's virtual lists take (#10024): none in the narrow layout (one row per line, as in the
 * sidebar), two or three once the floating window turns medium.
 */
export function usePanelListColumns(): ((width: number) => number) | undefined {
  return useContext(PanelLayoutContext) === "medium" ? listColumns : undefined;
}

export function panelLayoutFor(width: number, remPx: number, current: PanelLayout): PanelLayout {
  const line = PANEL_MEDIUM_MIN_REM * remPx;
  if (current === "medium") return width < line - HYSTERESIS_PX ? "narrow" : "medium";
  return width >= line + HYSTERESIS_PX ? "medium" : "narrow";
}
