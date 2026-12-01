/**
 * Settings' names for the shared floating-panel layout (panel-layout, #10024). Settings turns "medium" into the pages
 * in one row and the section cards in two columns (`data-settings-layout`, globals.css).
 */
export {
  PANEL_MEDIUM_MIN_REM as SETTINGS_MEDIUM_MIN_REM,
  PanelLayoutContext as SettingsLayoutContext,
  panelLayoutFor as settingsLayoutFor,
  type PanelLayout as SettingsLayout,
} from "../../layout/panel-layout";
