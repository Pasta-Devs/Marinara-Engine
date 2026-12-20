import type { FloatPanelId } from "../stores/ui.store";

/**
 * A panel's top-bar button: its way home while held. Chats' is the sidebar toggle, the first of them (#10065). Kept
 * here, not in PanelFloatHost, so a hook that only needs the button (use-panel-aside) does not load the panel host.
 */
export function panelButtonSelector(id: FloatPanelId): string {
  return id === "chats"
    ? '[data-component="TopBar"] [data-tour="sidebar-toggle"]'
    : `[data-component="TopBar"] [data-tour="panel-${id}"]`;
}
