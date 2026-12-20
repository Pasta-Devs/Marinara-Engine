/** Map HD and UHD canvases to the corresponding provider resolution tiers. */
export function requestedImageTier(width = 0, height = 0): "1K" | "2K" | "4K" {
  const edge = Math.max(width, height);
  return edge >= 3840 ? "4K" : edge >= 1920 ? "2K" : "1K";
}
