import type { PreviewWidth } from "./image-previews";

export const GAME_ASSET_FILE_URL_PREFIX = "/api/game-assets/file/";

export function encodeGameAssetPath(path: string): string {
  return path
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/** `width` asks for the server's small copy of a picture. */
export function gameAssetFileUrl(path: string | null | undefined, width?: PreviewWidth): string | null {
  const cleanPath = path?.trim();
  if (!cleanPath) return null;
  const size = width ? `?w=${width}` : "";
  if (cleanPath.startsWith("__user_bg__/")) {
    const filename = cleanPath.replace("__user_bg__/", "");
    return filename ? `/api/backgrounds/file/${encodeURIComponent(filename)}${size}` : null;
  }
  return `${GAME_ASSET_FILE_URL_PREFIX}${encodeGameAssetPath(cleanPath)}${size}`;
}

export async function resolveGameAssetFileUrl(path: string | null | undefined): Promise<string | null> {
  return gameAssetFileUrl(path);
}
