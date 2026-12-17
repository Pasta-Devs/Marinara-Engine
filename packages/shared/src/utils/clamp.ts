/** `value` raised to `min` and then lowered to `max`, so `max` wins when `min` is larger. NaN stays NaN. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
