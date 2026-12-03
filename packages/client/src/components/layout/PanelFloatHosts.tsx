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

/** How far each panel's first window sits from the previous one's: a cascade, so none opens exactly over another. */
const CASCADE_REM = 2;

/**
 * Where Float opens a panel until it is first moved (#10224): this size in rem, centred under the top bar, then moved
 * down and right by the panel's place in FLOAT_PANEL_IDS (#10024). By panel, not by the windows open now: until a
 * window is moved its start is redrawn, and it must not jump when another one opens or closes.
 */
function centredStart(id: FloatPanelId, widthRem: number, heightRem: number) {
  const step = FLOAT_PANEL_IDS.indexOf(id);
  return (view: FloatView, remPx: number): FloatRect => {
    const top = view.top ?? 0;
    const offset = step * CASCADE_REM * remPx;
    const width = Math.min(widthRem * remPx, view.width - 24 - offset);
    const height = Math.min(heightRem * remPx, view.height - top - 24 - offset);
    return {
      left: Math.round((view.width - width) / 2 + offset),
      top: Math.round(top + 12 + offset),
      width: Math.max(width, LIMITS.minWidth),
      height: Math.max(height, LIMITS.minHeight),
    };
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
  settings: { dataComponent: "SettingsFloat", startRect: centredStart("settings", 54, 44) },
  // Medium, so their lists open in two columns.
  presets: { dataComponent: "PresetsFloat", startRect: centredStart("presets", 50, 44) },
  characters: { dataComponent: "CharactersFloat", startRect: centredStart("characters", 50, 44) },
  personas: { dataComponent: "PersonasFloat", startRect: centredStart("personas", 50, 44) },
  lorebooks: { dataComponent: "LorebooksFloat", startRect: centredStart("lorebooks", 50, 44) },
  // Wide enough for its second column (a Connection's Jobs, a device, the other Models: WIDE_PANEL_PX).
  connections: { dataComponent: "ConnectionsFloat", startRect: centredStart("connections", 54, 44) },
  agents: { dataComponent: "AgentsFloat", startRect: centredStart("agents", 50, 44) },
  // One column, as in the sidebar: a window about its width.
  chats: { dataComponent: "ChatsFloat", startRect: centredStart("chats", 24, 44) },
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
      {({ layout, onKeyDown }) => <PanelSlot id={id} layout={layout} inWindow onKeyDown={onKeyDown} />}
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
