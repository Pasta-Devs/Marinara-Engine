/**
 * Where Prof. Mari's floating window sits (#9818). Pure, so the regression can drive it without a DOM.
 *
 * The zones, docks and resizing are the shared snap-dock layout (#10004); this file adds her sizes: her minimum,
 * and the centred window a first float starts from.
 */

import {
  clampFloatRect,
  DOCK_DEFAULT_REM,
  floatDockWidth,
  isSnapZone,
  normalizeFloatRect,
  resizeFloatDock,
  resizeFloatRect,
  SNAP_EDGE_PX,
  SNAP_GAP_PX,
  snapZoneAt,
  snapZoneRect,
  unsnapFloatRect,
  type FloatDock,
  type FloatLimits,
  type FloatRect,
  type FloatView,
  type SnapZone,
} from "./snap-dock-layout";
import type { ResizeEdge } from "./floating-window-layout";

export type MariFloatZone = SnapZone;
export type MariFloatDock = FloatDock;
export type MariFloatRect = FloatRect;
export type MariFloatView = FloatView;
export type MariFloatEdge = ResizeEdge;

/** Her id in the dock registry (`ui.store` `floatDocks`). */
export const MARI_DOCK_ID = "mari";

export const MARI_FLOAT_GAP_PX = SNAP_GAP_PX;
export const MARI_FLOAT_EDGE_PX = SNAP_EDGE_PX;
/** Smallest window: her header, tabs and composer still fit. */
export const MARI_FLOAT_MIN_WIDTH_PX = 352;
export const MARI_FLOAT_MIN_HEIGHT_PX = 320;
export const MARI_FLOAT_DOCK_DEFAULT_REM = DOCK_DEFAULT_REM;
/** Today's centred window, which a first float starts from: 44rem wide, 48rem tall, 10vh from the top. */
const START_WIDTH_REM = 44;
const START_HEIGHT_REM = 48;

const LIMITS: FloatLimits = { minWidth: MARI_FLOAT_MIN_WIDTH_PX, minHeight: MARI_FLOAT_MIN_HEIGHT_PX };

export const isMariFloatZone = isSnapZone;
export const normalizeMariFloatRect = normalizeFloatRect;
export const mariFloatZoneAt = snapZoneAt;
export const mariFloatZoneRect = snapZoneRect;
export const unsnapMariFloatRect = unsnapFloatRect;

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

/** A side dock's width: the saved one (or the default), at least her minimum and at most half the screen. */
export function mariFloatDockWidth(saved: number | null, view: MariFloatView, remPx: number): number {
  return floatDockWidth(saved, view, remPx, LIMITS);
}

/** Dragging a side dock's inner edge by dx: the left dock grows to the right, the right one to the left. */
export function resizeMariFloatDock(start: number, side: "left" | "right", dx: number, view: MariFloatView): number {
  return resizeFloatDock(start, side, dx, view, LIMITS);
}

/** The rectangle she is drawn at. She is the outermost dock, so her side zones start at the screen edge. */
export function drawnMariFloatRect(
  rect: MariFloatRect | null,
  zone: MariFloatZone | null,
  view: MariFloatView,
  remPx: number,
  dockWidth: number | null = null,
): MariFloatRect {
  if (zone) return snapZoneRect(zone, view, mariFloatDockWidth(dockWidth, view, remPx));
  return rect ? clampMariFloatRect(rect, view) : startMariFloatRect(view, remPx);
}

/** A resize from `edge` by (dx, dy), never smaller than her minimum and never past the screen. */
export function resizeMariFloatRect(
  start: MariFloatRect,
  edge: MariFloatEdge,
  dx: number,
  dy: number,
  view: MariFloatView,
): MariFloatRect {
  return resizeFloatRect(start, edge, dx, dy, view, LIMITS);
}
