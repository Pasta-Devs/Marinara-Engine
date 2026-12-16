import type { ResizeEdge } from "./floating-window-layout";
import type { ModalSize } from "../stores/ui.store";

/** The smallest a resizable dialog gets: its header, some content and its footer still fit. */
export const MODAL_RESIZE_MIN: ModalSize = { width: 360, height: 280 };

/**
 * A centred dialog resized from one of its edges or corners (Modal `resizeKey`, #10903). It stays centred, so it grows
 * on both sides at once: twice the pointer's travel keeps the grabbed edge under the pointer. Each side it changes is
 * held between the minimum and the room it has (`max`); a side it doesn't change keeps its size.
 */
export function resizeCenteredModal(
  start: ModalSize,
  edge: ResizeEdge,
  dx: number,
  dy: number,
  max: ModalSize,
): ModalSize {
  const grow = (size: number, travel: number, min: number, room: number) =>
    Math.round(Math.min(Math.max(size + 2 * travel, min), Math.max(min, room)));
  return {
    width: edge.includes("e")
      ? grow(start.width, dx, MODAL_RESIZE_MIN.width, max.width)
      : edge.includes("w")
        ? grow(start.width, -dx, MODAL_RESIZE_MIN.width, max.width)
        : start.width,
    height: edge.includes("s")
      ? grow(start.height, dy, MODAL_RESIZE_MIN.height, max.height)
      : edge.includes("n")
        ? grow(start.height, -dy, MODAL_RESIZE_MIN.height, max.height)
        : start.height,
  };
}
