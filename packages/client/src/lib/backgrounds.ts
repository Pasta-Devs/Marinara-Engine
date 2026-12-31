import type { CSSProperties } from "react";
import { GAME_ASSET_FILE_URL_PREFIX, gameAssetFileUrl } from "./game-asset-urls";
import type { PreviewWidth } from "./image-previews";

const USER_BACKGROUND_URL_PREFIX = "/api/backgrounds/file/";
const GAME_ASSET_BACKGROUND_META_PREFIX = "gameAsset:";

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * `width` requests a downscaled copy for previews (sidebar rows, pickers). Honoured for uploaded
 * backgrounds and game assets. The server answers with the original where it makes no preview
 * (animated sources), so callers never need a fallback. Omit it wherever the image is shown large.
 */
export function chatBackgroundMetadataToUrl(value: unknown, width?: PreviewWidth): string | null {
  if (typeof value !== "string") return null;
  const background = value.trim();
  if (!background) return null;

  const sized = (url: string) => (width ? `${url}?w=${width}` : url);

  if (background.startsWith(USER_BACKGROUND_URL_PREFIX)) return sized(background);
  if (background.startsWith(GAME_ASSET_FILE_URL_PREFIX)) return sized(background);
  if (/^(https?:|data:|blob:)/i.test(background) || background.startsWith("/")) {
    return background;
  }

  if (background.startsWith(GAME_ASSET_BACKGROUND_META_PREFIX)) {
    const assetPath = background.slice(GAME_ASSET_BACKGROUND_META_PREFIX.length).replace(/^\/+/, "");
    return gameAssetFileUrl(assetPath, width);
  }

  return sized(`${USER_BACKGROUND_URL_PREFIX}${encodeURIComponent(background)}`);
}

export function chatBackgroundUrlToMetadata(url: string | null): string | null {
  if (!url) return null;

  if (url.startsWith(USER_BACKGROUND_URL_PREFIX)) {
    // Drop any `?w=` preview sizing so a round-tripped URL stores the plain filename.
    return safeDecode(url.slice(USER_BACKGROUND_URL_PREFIX.length).split("?")[0] ?? "");
  }

  if (url.startsWith(GAME_ASSET_FILE_URL_PREFIX)) {
    const assetPath = safeDecode(url.slice(GAME_ASSET_FILE_URL_PREFIX.length).split("?")[0] ?? "").replace(/^\/+/, "");
    return assetPath ? `${GAME_ASSET_BACKGROUND_META_PREFIX}${assetPath}` : null;
  }

  return url;
}

/** Blurs a chat or game background by `blurPx`, scaled up a little so the blurred edges stay off screen. */
export function getBackgroundBlurStyle(blurPx: number): CSSProperties {
  if (blurPx <= 0) return {};
  return {
    filter: `blur(${blurPx}px)`,
    // Theme overlays Off clears a theme's filter on the picture but keeps this blur
    // (styles/chat-background-overlays.css).
    "--mari-backdrop-blur": `blur(${blurPx}px)`,
    transform: `scale(${Math.min(1.08, 1 + blurPx * 0.0025)})`,
  } as CSSProperties;
}
