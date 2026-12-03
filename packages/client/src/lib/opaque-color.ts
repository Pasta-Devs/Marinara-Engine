/** Whether a computed background colour lets nothing through: `rgb()`, or an alpha of 1 in `rgba()` / `color()`. */
export function isOpaqueColor(value: string): boolean {
  const color = value.trim();
  if (!color || color === "transparent") return false;
  const slash = /\/\s*([\d.]+)(%?)\s*\)$/u.exec(color);
  if (slash) return Number(slash[1]) >= (slash[2] ? 100 : 1);
  const rgba = /^rgba\(\s*[^,]+,[^,]+,[^,]+,\s*([\d.]+)(%?)\s*\)$/u.exec(color);
  if (rgba) return Number(rgba[1]) >= (rgba[2] ? 100 : 1);
  return /^(rgb|color|hsl|oklch|oklab|lab|lch)\(/u.test(color);
}
