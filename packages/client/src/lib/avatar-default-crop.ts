import type { SourceRectAvatarCrop } from "@marinara-engine/shared";
import { scrollBehavior } from "./reduced-motion";

/** A crop square in displayed pixels (the crop widget's own units). */
export type CropPx = { x: number; y: number; size: number };

/** The smallest square the crop widget allows, in displayed pixels. */
export const MIN_CROP_SIZE_PX = 24;

function clampNumber(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value));
}

/** How far down a tall picture's leftover height the default square starts: near the top, where the face usually is. */
const TALL_TOP_BIAS = 0.1;

/**
 * The square a new avatar starts with: the largest one, centred across a wide picture and near the top of a tall one,
 * so a portrait keeps its head instead of being cut at the middle (QC panel 5, p3-14). Null for a square picture,
 * which needs no crop.
 */
export function defaultAvatarCrop(width: number, height: number): SourceRectAvatarCrop | null {
  if (!(width > 0) || !(height > 0)) return null;
  const size = Math.min(width, height);
  if (Math.abs(width - height) < 1) return null;
  const x = (width - size) / 2;
  const y = height > width ? (height - size) * TALL_TOP_BIAS : (height - size) / 2;
  return { srcX: x / width, srcY: y / height, srcWidth: size / width, srcHeight: size / height };
}

/** The picture's natural size, or null when it can't be read. */
export function readImageSize(src: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    if (typeof Image === "undefined") return resolve(null);
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** The default crop for a picture given by URL or data URL, or null (square, or unreadable). */
export async function defaultAvatarCropFor(src: string): Promise<SourceRectAvatarCrop | null> {
  const size = await readImageSize(src);
  return size ? defaultAvatarCrop(size.width, size.height) : null;
}

/** The default square in displayed pixels (see lib/avatar-default-crop): centred, near the top of a tall picture. */
export function defaultCropPx(w: number, h: number): CropPx {
  const crop = defaultAvatarCrop(w, h);
  if (!crop) return { x: 0, y: 0, size: Math.min(w, h) };
  return { x: crop.srcX * w, y: crop.srcY * h, size: crop.srcWidth * w };
}

/**
 * One key press on the focused crop square: arrows move it, Shift+arrows resize it from its top-left corner (Right /
 * Down larger, Left / Up smaller). A step is 2% of the picture's shorter side. Null for other keys.
 */
export function keyboardCropStep(
  crop: CropPx,
  w: number,
  h: number,
  key: string,
  resize: boolean,
): CropPx | null {
  const step = Math.max(1, Math.min(w, h) * 0.02);
  const dx = key === "ArrowRight" ? step : key === "ArrowLeft" ? -step : 0;
  const dy = key === "ArrowDown" ? step : key === "ArrowUp" ? -step : 0;
  if (!dx && !dy) return null;
  if (resize) {
    const size = clampNumber(crop.size + (dx || dy), MIN_CROP_SIZE_PX, Math.min(w - crop.x, h - crop.y));
    return { ...crop, size };
  }
  return { size: crop.size, x: clampNumber(crop.x + dx, 0, w - crop.size), y: clampNumber(crop.y + dy, 0, h - crop.size) };
}

/**
 * The editors' Crop buttons: brings the crop square into view and puts the keyboard on it, so arrows move it at once.
 */
export function focusAvatarCrop(containerId = "ov-avatar-crop") {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
  container.querySelector<HTMLElement>("[data-avatar-crop-frame]")?.focus({ preventScroll: true });
  // Sections above it may still be mounting and growing (the first Crop after opening the editor landed
  // ~2,500 px short, QC panel 5): follow the crop area as it moves, for a little over a second.
  // Its place in the scrolled content (not on screen, which a smooth scroll changes every frame).
  let scroller: HTMLElement | null = container.parentElement;
  while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
  const place = () =>
    container.getBoundingClientRect().top -
    (scroller ? scroller.getBoundingClientRect().top - scroller.scrollTop : -window.scrollY);
  let lastPlace = place();
  const started = performance.now();
  const follow = () => {
    if (!container.isConnected || performance.now() - started > 1200) return;
    const now = place();
    if (Math.abs(now - lastPlace) > 1) {
      lastPlace = now;
      container.scrollIntoView({ behavior: "auto", block: "center" });
    }
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
}
