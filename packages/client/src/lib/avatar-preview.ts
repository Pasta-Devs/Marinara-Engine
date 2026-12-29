import { BACKGROUND_THUMBNAIL_WIDTH, CHAT_IMAGE_PREVIEW_WIDTH, type AvatarCrop } from "@marinara-engine/shared";

const AVATAR_FILE_PREFIX = "/api/avatars/file/";

/**
 * A downscaled copy of an uploaded avatar for places that show it small (list rows, pickers,
 * the persona switcher). Character cards are often multi-MB PNGs, and a list full of them kept a
 * phone or tablet busy downloading for seconds, holding up the request that opens the character.
 * Other sources (data URLs, remote links) pass through.
 */
export function avatarPreviewSrc<T extends string | null | undefined>(src: T, crop?: AvatarCrop | null): T {
  // A 40px Conversation portrait needs 160 source pixels at 4x density. The
  // preview fits inside 320px. Legacy zoom offsets don't tell us the source rectangle.
  if (crop && ("zoom" in crop || Math.min(crop.srcWidth, crop.srcHeight) < 0.5)) return src;
  if (!src || !src.startsWith(AVATAR_FILE_PREFIX) || /[?&]w=/.test(src)) return src;
  return copyOf(src, BACKGROUND_THUMBNAIL_WIDTH) as T;
}

const copyOf = (src: string, width: number) => `${src}${src.includes("?") ? "&" : "?"}w=${width}`;

/**
 * The copy of an avatar that is sharp in a square `px` screen pixels wide, or the original when no copy is large
 * enough. A copy fits inside its width in both directions, so an upright card, 2:3 as most are, has two thirds of it
 * across; a crop shows a known share. Without `px`, the small copy.
 */
export function avatarSrcFor<T extends string | null | undefined>(src: T, crop: AvatarCrop | null, px?: number): T {
  const small = avatarPreviewSrc(src);
  if (!px || !src || small === src) return small;
  const share = !crop
    ? 2 / 3
    : "zoom" in crop
      ? 2 / 3 / Math.max(1, crop.zoom)
      : Math.min(crop.srcWidth, crop.srcHeight);
  if (px <= BACKGROUND_THUMBNAIL_WIDTH * share) return small;
  return px <= CHAT_IMAGE_PREVIEW_WIDTH * share ? (copyOf(src, CHAT_IMAGE_PREVIEW_WIDTH) as T) : src;
}
