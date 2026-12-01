/** The game map panel's zoom steps: zoom out shows the whole map at half size, zoom in scrolls it. */
export const MAP_ZOOM_MIN = 0.5;
export const MAP_ZOOM_MAX = 1.8;
export const MAP_ZOOM_STEP = 0.25;

export function nextMapZoom(current: number, delta: number): number {
  const next = Math.round((current + delta) * 100) / 100;
  return Math.min(MAP_ZOOM_MAX, Math.max(MAP_ZOOM_MIN, next));
}
