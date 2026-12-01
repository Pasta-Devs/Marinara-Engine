// ──────────────────────────────────────────────
// Floating Settings (#10004)
//
// Settings in the shared floating panel window (PanelFloatHost, #10021): its body is the one Settings instance
// (SettingsSlot), laid out narrow or medium by the window's width.
// ──────────────────────────────────────────────
import { useTranslation as useUiTranslation } from "react-i18next";
import { useUIStore } from "../../stores/ui.store";
import { settingsLayoutFor } from "../panels/settings/settings-layout";
import { PanelFloatHost } from "./PanelFloatHost";
import { SettingsSlot } from "./SettingsHome";
import type { FloatRect, FloatView } from "../../lib/snap-dock-layout";

/** Smallest window: the sidebar's own minimum width, and enough height for the tabs and a few rows. */
const LIMITS = { minWidth: 320, minHeight: 360 };
/** A first float with no sidebar to lift off from: the size of the image-settings mock's medium view. */
const START_WIDTH_REM = 54;
const START_HEIGHT_REM = 44;

function startRect(view: FloatView, remPx: number): FloatRect {
  const top = view.top ?? 0;
  const width = Math.min(START_WIDTH_REM * remPx, view.width - 24);
  const height = Math.min(START_HEIGHT_REM * remPx, view.height - top - 24);
  return { left: Math.round((view.width - width) / 2), top: Math.round(top + 12), width, height };
}

const setInUse = (inUse: boolean) => useUIStore.getState().setSettingsFloatInUse(inUse);

export function SettingsFloatHost() {
  const { t: localizeUi } = useUiTranslation();
  return (
    <PanelFloatHost
      id="settings"
      dataComponent="SettingsFloat"
      limits={LIMITS}
      startRect={startRect}
      layoutFor={settingsLayoutFor}
      initialLayout="narrow"
      labels={{
        dock: localizeUi("ui.layout.settingsFloat.dock"),
        close: localizeUi("ui.layout.settingsFloat.close"),
        resize: localizeUi("ui.layout.settingsFloat.resize"),
      }}
      onInUseChange={setInUse}
    >
      {({ layout, onKeyDown }) => <SettingsSlot layout={layout} onKeyDown={onKeyDown} />}
    </PanelFloatHost>
  );
}
