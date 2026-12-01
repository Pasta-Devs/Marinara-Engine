import { createContext } from "react";

/**
 * How much room a floating panel has (#10004, #10024). The sidebar is always "narrow"; a floating panel's window turns
 * "medium" once it is wide enough, and each panel decides what that means (Settings: the pages in one row and the
 * section cards in two columns; the lists: their rows in columns). Measured from the window, never from the screen,
 * so the sidebar on a wide tablet (a sheet as wide as the screen) stays narrow.
 */
export type PanelLayout = "narrow" | "medium";

export const PanelLayoutContext = createContext<PanelLayout>("narrow");

/** Where "medium" starts, in rem: two cards or rows of about the sidebar's minimum width each, plus the gaps. */
export const PANEL_MEDIUM_MIN_REM = 45;
/** A window dragged across the line must not flip back and forth on every pixel. */
const HYSTERESIS_PX = 8;

export function panelLayoutFor(width: number, remPx: number, current: PanelLayout): PanelLayout {
  const line = PANEL_MEDIUM_MIN_REM * remPx;
  if (current === "medium") return width < line - HYSTERESIS_PX ? "narrow" : "medium";
  return width >= line + HYSTERESIS_PX ? "medium" : "narrow";
}
