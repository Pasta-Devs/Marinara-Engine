// Encode a game-asset relative path for use in URLs.
// Splits on "/" and encodeURIComponent()s each segment so
// characters like #, ?, +, and spaces don't break the URL.

/**
 * Encodes each segment of a game-asset path, so `#`, `?`, `+` and spaces cannot corrupt
 * `/api/game-assets/file/{path}` URLs.
 *
 * @param path - Relative path inside `data/game-assets/` (e.g. "sprites/hero.png")
 */
export function encodeAssetPath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}
