import { createContext } from "react";

/**
 * How much room Settings has (#10004). The sidebar is always "narrow"; the floating Settings window turns "medium"
 * once it is wide enough: the pages in one row and the section cards in two columns (`data-settings-layout`,
 * globals.css). Measured from the window, never from the screen, so the sidebar on a wide tablet stays narrow.
 */
export type SettingsLayout = "narrow" | "medium";

export const SettingsLayoutContext = createContext<SettingsLayout>("narrow");

/** Where "medium" starts, in rem: two cards of about the sidebar's minimum width each, plus the gaps. */
export const SETTINGS_MEDIUM_MIN_REM = 45;
/** A window dragged across the line must not flip back and forth on every pixel. */
const HYSTERESIS_PX = 8;

export function settingsLayoutFor(width: number, remPx: number, current: SettingsLayout): SettingsLayout {
  const line = SETTINGS_MEDIUM_MIN_REM * remPx;
  if (current === "medium") return width < line - HYSTERESIS_PX ? "narrow" : "medium";
  return width >= line + HYSTERESIS_PX ? "medium" : "narrow";
}
