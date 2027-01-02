/**
 * Where Prof. Mari's floating window sits (#9818). Pure, so the regression can drive it without a DOM.
 *
 * The zones, docks and resizing are the shared snap-dock layout (#10004); this file adds her sizes: her minimum,
 * and the centred window a first float starts from.
 */

import {
  clampFloatRect,
  isSnapZone,
  normalizeFloatRect,
  SNAP_GAP_PX,
  type FloatLimits,
  type FloatRect,
  type FloatView,
  type SnapZone,
} from "./snap-dock-layout";
import type { ResizeEdge } from "./floating-window-layout";

export type MariFloatZone = SnapZone;
export type MariFloatRect = FloatRect;
export type MariFloatView = FloatView;
export type MariFloatEdge = ResizeEdge;

/** Her id in the dock registry (`ui.store` `floatDocks`). */
export const MARI_DOCK_ID = "mari";

export const MARI_FLOAT_GAP_PX = SNAP_GAP_PX;
/** Smallest window: her header, tabs and composer still fit. */
export const MARI_FLOAT_MIN_WIDTH_PX = 352;
export const MARI_FLOAT_MIN_HEIGHT_PX = 320;
/** Today's centred window, which a first float starts from: 44rem wide, 48rem tall, 10vh from the top. */
const START_WIDTH_REM = 44;
const START_HEIGHT_REM = 48;

const LIMITS: FloatLimits = { minWidth: MARI_FLOAT_MIN_WIDTH_PX, minHeight: MARI_FLOAT_MIN_HEIGHT_PX };

export const isMariFloatZone = isSnapZone;
export const normalizeMariFloatRect = normalizeFloatRect;

/** The first float opens where the centred window was. */
export function startMariFloatRect(view: MariFloatView, remPx: number): MariFloatRect {
  const width = Math.min(START_WIDTH_REM * remPx, view.width - 2 * MARI_FLOAT_GAP_PX);
  const height = Math.min(START_HEIGHT_REM * remPx, view.height * 0.87);
  return clampMariFloatRect(
    { left: (view.width - width) / 2, top: Math.round(view.height * 0.1), width, height },
    view,
  );
}

/** Keeps a free window on screen and at least her minimum size, shrinking it when the screen got smaller. */
export function clampMariFloatRect(rect: MariFloatRect, view: MariFloatView): MariFloatRect {
  return clampFloatRect(rect, view, LIMITS);
}
