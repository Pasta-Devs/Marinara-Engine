// ──────────────────────────────────────────────
// Docked Chat settings: the sidebar steps aside only when the chat would get too narrow (QC panel 8, V-83)
//
// On a computer, docked Chat settings is a column beside the chat, and the Chats | Library sidebar keeps its place
// (1440: sidebar 380 + Chat settings 380 leave the chat about 680 px). Only when that would leave the chat under the
// app's 560 px chat minimum (1280 with the sidebar at 380) does the sidebar step aside while Chat settings is docked.
// It comes back when Chat settings closes or floats, or when the window grows enough to fit it again. The Library
// button is not lit while it is away, and one press brings it back: then it stays until Chat settings closes.
// (When there is no room for a column at all, Chat settings opens in the sidebar's own place instead: OverhaulTopBar.)
// ──────────────────────────────────────────────
import { useEffect, useRef } from "react";
import { findDockPlacement, sidebarStepAside, visibleDockLayout } from "../../../lib/window-dock-layout";
import { OV_CHAT_MIN_WIDTH } from "../../../hooks/use-chat-settings-reflow";
import { CHAT_SETTINGS_WINDOW_ID } from "../../../stores/floating-window.store";
import { useUIStore } from "../../../stores/ui.store";
import { useWindowDockStore } from "../../../stores/window-dock.store";

/** Applies the rule while the dock is on (a computer layout of the new UI with a chat showing). */
export function useSidebarStepsAsideForChatSettings(enabled: boolean, sidebarWidth: number) {
  const widthRef = useRef(sidebarWidth);
  widthRef.current = sidebarWidth;
  const stateRef = useRef({ steppedAside: false, kept: false });
  useEffect(() => {
    if (!enabled) return;
    const check = () => {
      const dock = useWindowDockStore.getState();
      const ui = useUIStore.getState();
      const own = stateRef.current;
      const open = !!dock.windows[CHAT_SETTINGS_WINDOW_ID];
      // The columns as wanted, before the fit folds any together for want of room: folded, the chat looks roomy.
      const visible = visibleDockLayout(dock.layout, new Set(Object.keys(dock.windows)));
      const docked = dock.available && open && findDockPlacement(visible, CHAT_SETTINGS_WINDOW_ID) !== null;
      const chatWidth = dock.mainWidth - visible.columns.reduce((sum, column) => sum + column.width, 0);
      if (!open) own.kept = false;
      if (own.steppedAside && ui.rightPanelOpen) {
        // The person pressed Library: the sidebar stays while Chat settings stays docked.
        own.steppedAside = false;
        own.kept = docked;
        return;
      }
      const action = sidebarStepAside({
        chatSettingsDocked: docked,
        sidebarOpen: ui.rightPanelOpen,
        chatWidth,
        sidebarWidth: widthRef.current,
        steppedAside: own.steppedAside,
        kept: own.kept,
        chatMinWidth: OV_CHAT_MIN_WIDTH,
      });
      if (action === "hide") {
        own.steppedAside = true;
        ui.closeRightPanel();
      } else if (action === "restore") {
        own.steppedAside = false;
        useUIStore.setState({ rightPanelOpen: true });
      }
    };
    check();
    const offDock = useWindowDockStore.subscribe(check);
    const offUi = useUIStore.subscribe((state, previous) => {
      if (state.rightPanelOpen !== previous.rightPanelOpen) check();
    });
    return () => {
      offDock();
      offUi();
    };
  }, [enabled]);
  // Leaving the chat (the dock turns off) puts back a sidebar this rule moved.
  useEffect(() => {
    if (enabled) return;
    const own = stateRef.current;
    own.kept = false;
    if (!own.steppedAside) return;
    own.steppedAside = false;
    if (!useUIStore.getState().rightPanelOpen) useUIStore.setState({ rightPanelOpen: true });
  }, [enabled]);
}
