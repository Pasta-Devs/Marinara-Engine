import { useMemo, useRef, type PointerEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { LG_UP_QUERY, useMatchMedia } from "../../../hooks/use-match-media";
import {
  MARI_DOCK_ID,
  MARI_FLOAT_MIN_HEIGHT_PX,
  MARI_FLOAT_MIN_WIDTH_PX,
  startMariFloatRect,
  type MariFloatEdge,
} from "../../../lib/mari-float-layout";
import { useUIStore } from "../../../stores/ui.store";
import { SnapFloatResizeHandles, useSnapFloat, type SnapFloatPlace } from "../../ui/use-snap-float";
import { mariCompanionDockRect } from "./use-mari-companion";

const LIMITS = { minWidth: MARI_FLOAT_MIN_WIDTH_PX, minHeight: MARI_FLOAT_MIN_HEIGHT_PX };

const readPlace = (): SnapFloatPlace => {
  const ui = useUIStore.getState();
  return { rect: ui.mariFloatRect, zone: ui.mariFloatZone, dockWidth: ui.mariFloatDockWidth };
};

/**
 * Prof. Mari's floating window (#9818): on a computer, "Float" turns her centred, blurred window into one with no
 * backdrop that stays open while the app beside her is used. The moving, resizing, snapping and docking are the
 * shared snap float (use-snap-float, #10004). The editor companion (use-mari-companion) wins while it is docked:
 * that is its own place for her. Her header pulls her out of it, and out of her centred pane too (#10021), and the
 * left edge beside an editor docks her back into it.
 */
export function useMariFloat(
  mariSurface: boolean,
  companion: boolean,
  companionAvailable: boolean,
  panelRef: RefObject<HTMLElement | null>,
) {
  const desktop = useMatchMedia(LG_UP_QUERY);
  const floating = useUIStore((s) => s.mariFloating);
  const rect = useUIStore((s) => s.mariFloatRect);
  const zone = useUIStore((s) => s.mariFloatZone);
  const dockWidth = useUIStore((s) => s.mariFloatDockWidth);
  const available = mariSurface && desktop && !companion;
  const active = available && floating;
  // Her centred pane tears off into the window as well, like the companion (#10021).
  const pullable = available && !floating;

  /**
   * Her rectangle goes on the omnibar overlay, not on her panel: the panel and the frame of resize handles beside it
   * (outside the panel, which clips its rounded corners) both read it from there.
   */
  const hostRef = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        return panelRef.current?.parentElement ?? null;
      },
    }),
    [panelRef],
  );

  // Whether her window was on before a tear, so a tear she lets go of in place leaves it as it was.
  const floatingBeforeTearRef = useRef(false);

  const float = useSnapFloat({
    dockId: MARI_DOCK_ID,
    limits: LIMITS,
    active,
    hostRef,
    place: { rect, zone, dockWidth },
    readPlace,
    setPlace: (next, nextZone) => useUIStore.getState().setMariFloatPlace(next, nextZone),
    setDockWidth: (width) => useUIStore.getState().setMariFloatDockWidth(width),
    startRect: startMariFloatRect,
    // On a computer her header pulls her out of the companion panel, or her centred pane, into a floating window.
    tearOff: {
      enabled: (companion && desktop) || pullable,
      panelRef,
      onTear: (origin) => {
        const store = useUIStore.getState();
        floatingBeforeTearRef.current = store.mariFloating;
        store.setMariFloatPlace(origin, null);
        store.setMariFloating(true);
        if (companion) store.setMariCompanionDocked(false);
      },
      // Back where she tore from: beside the editor as the companion, or her centred window.
      onReattach: () => {
        const store = useUIStore.getState();
        store.setMariFloating(floatingBeforeTearRef.current);
        if (companion) store.setMariCompanionDocked(true);
      },
    },
    // Beside an editor the left edge is the companion's place: preview the companion panel, below the editor's
    // header, not a full-height dock, and dock her there as the companion.
    zoneTarget: {
      preview: (target) => (target === "left" && companionAvailable ? mariCompanionDockRect() : null),
      drop: (target) => {
        if (target !== "left" || !companionAvailable) return false;
        useUIStore.getState().setMariCompanionDocked(true);
        return true;
      },
    },
  });

  const toggle = () => {
    const ui = useUIStore.getState();
    ui.setMariFloating(!ui.mariFloating);
  };

  return {
    available,
    active,
    /** Her centred pane's header pulls her out into the window. */
    pullable,
    /** Where she floats (or would), in viewport pixels. */
    drawn: float.drawn,
    zone,
    dragging: float.dragging,
    previewRef: float.previewRef,
    onHeaderPointerDown: float.onHeaderPointerDown,
    onResizePointerDown: float.onResizePointerDown,
    toggle,
  };
}

/**
 * The eight edge and corner handles of her floating window (the shared snap float's), in a frame laid over her
 * panel. Mouse and pen only; Dock back is the keyboard's way out.
 */
export function MariFloatResizeHandles({
  onResizePointerDown,
}: {
  onResizePointerDown: (edge: MariFloatEdge) => (event: PointerEvent<HTMLElement>) => void;
}) {
  const { t } = useTranslation();
  return (
    <SnapFloatResizeHandles
      title={t("omnibar.float.resize", "Drag to resize Prof. Mari")}
      className="mari-float-frame"
      onResizePointerDown={onResizePointerDown}
    />
  );
}
