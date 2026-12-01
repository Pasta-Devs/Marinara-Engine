// ──────────────────────────────────────────────
// Floating panels (#10004, #10021, #10024)
//
// Every panel that can float, in the shared floating window (PanelFloatHost). Its body is the panel's one instance
// (PanelSlot), laid out narrow or medium by the window's width (panelLayoutFor); each panel decides what medium means.
// ──────────────────────────────────────────────
import { FLOAT_PANEL_IDS, type FloatPanelId } from "../../stores/ui.store";
import { panelLayoutFor } from "./panel-layout";
import { PanelFloatHost } from "./PanelFloatHost";
import { PanelSlot } from "./PanelHome";
import type { FloatLimits, FloatRect, FloatView } from "../../lib/snap-dock-layout";

/** Smallest window: the sidebar's own minimum width, and enough height for the toolbar and a few rows. */
const LIMITS: FloatLimits = { minWidth: 320, minHeight: 360 };

/** A first float with no sidebar to lift off from: this size in rem, centred under the top bar. */
function centredStart(widthRem: number, heightRem: number) {
  return (view: FloatView, remPx: number): FloatRect => {
    const top = view.top ?? 0;
    const width = Math.min(widthRem * remPx, view.width - 24);
    const height = Math.min(heightRem * remPx, view.height - top - 24);
    return { left: Math.round((view.width - width) / 2), top: Math.round(top + 12), width, height };
  };
}

interface PanelFloatDefinition {
  /** The window's data-component, for themes. Settings keeps "SettingsFloat" from #10007. */
  dataComponent: string;
  startRect: (view: FloatView, remPx: number) => FloatRect;
}

/** Module-level, so each start rectangle stays the same function across renders. */
const DEFINITIONS: Record<FloatPanelId, PanelFloatDefinition> = {
  // The size of the image-settings mock's medium view.
  settings: { dataComponent: "SettingsFloat", startRect: centredStart(54, 44) },
  // Medium, so their lists open in two columns.
  presets: { dataComponent: "PresetsFloat", startRect: centredStart(50, 44) },
  characters: { dataComponent: "CharactersFloat", startRect: centredStart(50, 44) },
  personas: { dataComponent: "PersonasFloat", startRect: centredStart(50, 44) },
  lorebooks: { dataComponent: "LorebooksFloat", startRect: centredStart(50, 44) },
};

function PanelFloatHostFor({ id }: { id: FloatPanelId }) {
  const { dataComponent, startRect } = DEFINITIONS[id];
  return (
    <PanelFloatHost
      id={id}
      dataComponent={dataComponent}
      limits={LIMITS}
      startRect={startRect}
      layoutFor={panelLayoutFor}
      initialLayout="narrow"
    >
      {({ layout, onKeyDown }) => <PanelSlot id={id} layout={layout} onKeyDown={onKeyDown} />}
    </PanelFloatHost>
  );
}

/** One floating window per panel that can float; each renders nothing until its panel floats and is open. */
export function PanelFloatHosts() {
  return (
    <>
      {FLOAT_PANEL_IDS.map((id) => (
        <PanelFloatHostFor key={id} id={id} />
      ))}
    </>
  );
}
