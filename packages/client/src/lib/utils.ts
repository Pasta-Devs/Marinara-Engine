import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { CSSProperties } from "react";
import type { AvatarCrop, LegacyAvatarCrop } from "@marinara-engine/shared";
import { getCssColorFallback } from "./css-colors";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Generate a unique ID, with fallback for insecure contexts (non-HTTPS). */
export function generateClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Copy text to clipboard with fallback for insecure contexts (HTTP / Tailscale). `targetWindow`: the window
 * the user is in, for a surface popped out into a separate browser window (DetachedWindow); the clipboard
 * refuses a write from a window without focus.
 */
export async function copyToClipboard(text: string, targetWindow: Window = window): Promise<boolean> {
  const { navigator, document } = targetWindow;
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy approach
    }
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "-9999px";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/** Discriminator: legacy crops have `zoom`, current crops have `srcWidth`. */
export function isLegacyAvatarCrop(c: AvatarCrop): c is LegacyAvatarCrop {
  return "zoom" in c;
}

/** Returns inline styles for a cropped avatar image. Container must have
 *  `overflow: hidden`; for current-format crops it must also have
 *  `position: relative` (the `<img>` is rendered absolutely-positioned and sized
 *  larger than the container so it can be panned to expose any source region).
 *
 *  Three modes:
 *  - No crop: returns `{}` so the consumer's `<img>` (typically with
 *    `object-cover` Tailwind class) renders exactly as before.
 *  - Legacy crop: returns the historical CSS transform — preserves the old visual
 *    so already-shipped data isn't disturbed by the data-model change.
 *  - Current crop: positions the `<img>` so the crop rectangle maps onto the
 *    container's full area. Works for any source aspect ratio without distorting
 *    the image, because a square-in-source-pixels crop makes the `<img>` element
 *    box take the source's aspect ratio, and `object-fit: fill` then fills that
 *    box undistorted. */
export function getAvatarCropStyle(crop?: AvatarCrop | null): CSSProperties {
  if (!crop) return {};

  if (isLegacyAvatarCrop(crop)) {
    if (crop.fullImage) {
      return {
        objectFit: "contain",
        transform: `scale(${crop.zoom}) translate(${crop.offsetX}%, ${crop.offsetY}%)`,
      };
    }
    if (crop.zoom <= 1) return {};
    return {
      transform: `scale(${crop.zoom}) translate(${crop.offsetX}%, ${crop.offsetY}%)`,
    };
  }

  const { srcX, srcY, srcWidth, srcHeight } = crop;
  if (srcWidth <= 0 || srcHeight <= 0) return {};
  return {
    position: "absolute",
    width: `${100 / srcWidth}%`,
    height: `${100 / srcHeight}%`,
    left: `${(-srcX / srcWidth) * 100}%`,
    top: `${(-srcY / srcHeight) * 100}%`,
    maxWidth: "none",
    maxHeight: "none",
    objectFit: "fill",
  };
}

/** Library card art (grid, list thumbnails, folder peeks, the ultrawide detail): a picture with no crop keeps its top,
 *  where many 2:3 cards carry the name, and loses a little more at the bottom in the 3:4 box. A crop still wins
 *  (panel 4 #35). */
export function getCardArtStyle(crop?: AvatarCrop | null): CSSProperties {
  const style = getAvatarCropStyle(crop);
  return Object.keys(style).length ? style : { objectPosition: "50% 0" };
}

/** Fits a current-format crop to a frame that isn't square. The crop is a square of the source in
 *  pixels, so getAvatarCropStyle stretches it in any other frame. This grows it to the frame's
 *  `aspect` (width / height): a tall frame keeps the crop's width and top and shows more below it, so
 *  a frame cut off at the bottom still starts with the crop; a wide one keeps its height and shows more
 *  on both sides. The result stays inside the source; when the source is too small for that, it is
 *  the largest region of that shape centered on the crop. Legacy crops and no crop are returned as
 *  they are. */
export function fitAvatarCropToAspect(crop: AvatarCrop | null | undefined, aspect: number): AvatarCrop | null {
  if (!crop || isLegacyAvatarCrop(crop) || !(aspect > 0)) return crop ?? null;
  const { srcX, srcY, srcWidth, srcHeight } = crop;
  if (srcWidth <= 0 || srcHeight <= 0) return crop;
  let width = srcWidth * Math.max(aspect, 1);
  let height = srcHeight / Math.min(aspect, 1);
  const shrink = Math.max(width, height, 1);
  width /= shrink;
  height /= shrink;
  const clamp = (start: number, size: number) => Math.min(Math.max(start, 0), 1 - size);
  return {
    srcX: clamp(srcX + (srcWidth - width) / 2, width),
    srcY: clamp(srcY + Math.max(0, (srcHeight - height) / 2), height),
    srcWidth: width,
    srcHeight: height,
  };
}

/** Width / height of Roleplay's message avatar frames, matching their classes in ChatMessage: Small
 *  Circles, Small Rectangles (2.75 × 3.5) and the Glued Side Panel (6 × 11, or 5.5 × 11 on a phone). */
const ROLEPLAY_AVATAR_FRAME_ASPECTS = { circle: 1, rectangle: 2.75 / 3.5, panel: 6 / 11, phonePanel: 5.5 / 11 };
export type RoleplayAvatarFrame = keyof typeof ROLEPLAY_AVATAR_FRAME_ASPECTS;

/** The crop style of a Roleplay message avatar. A current-format crop is fitted to the frame's shape,
 *  except on merged avatars shown side by side: those are flex slices whose shape depends on how many
 *  there are, and the crop's absolute positioning would take them out of the row, so they show the
 *  whole picture. Legacy crops are a transform and apply in every frame. */
export function roleplayAvatarCropStyle(
  crop: AvatarCrop | null | undefined,
  frame: RoleplayAvatarFrame,
  sideBySide = false,
): CSSProperties {
  if (sideBySide && crop && !isLegacyAvatarCrop(crop)) return {};
  const aspect = ROLEPLAY_AVATAR_FRAME_ASPECTS[frame];
  return getAvatarCropStyle(aspect === 1 ? crop : fitAvatarCropToAspect(crop, aspect));
}

/** Inline style for the name-color border over one merged Narrator avatar. The border is its own
 *  overlay because a crop may transform or pan the `<img>`, and it outlines whatever box it is
 *  given, following that box's corner radius. With a `share`, the box is the whole frame and only
 *  that avatar's column of the frame's ring is kept, so avatars side by side in a round frame split
 *  one ring between them. A gradient name color uses its first color. */
export function getMergedAvatarBorderStyle(nameColor: string, share?: { index: number; count: number }): CSSProperties {
  const boxShadow = `inset 0 0 0 0.125rem ${getCssColorFallback(nameColor, "transparent")}`;
  if (!share) return { boxShadow };
  const left = (share.index * 100) / share.count;
  const right = ((share.count - share.index - 1) * 100) / share.count;
  return { boxShadow, clipPath: `inset(0 ${right}% 0 ${left}%)` };
}
