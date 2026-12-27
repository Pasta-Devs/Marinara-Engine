/** 1, 10, 100, … 1e22: the powers of ten that a JavaScript number holds exactly. */
const POWERS_OF_TEN = Array.from({ length: 23 }, (_, exponent) => Number(`1e${exponent}`));

/**
 * The number with the fewest digits that rounds to the 32-bit float `value`: 0.05 for 0.05000000074505806. It starts
 * at six digits, since a 32-bit float keeps any number of up to six. Nine are always enough; eight are not.
 */
export function shortestFloat32(value: number): number {
  const size = Math.abs(value);
  // Outside this range the scaling below is not exact. No embedding model gives such numbers.
  if (!(size >= 1e-13 && size < 1e5)) return Number(value.toPrecision(9));
  let decimals = size < 1 ? 6 : 0;
  while (size * POWERS_OF_TEN[decimals]! < 1e5) decimals += 1;
  // Number(value.toPrecision(digits)) would do as well, but takes three times as long.
  for (; ; decimals += 1) {
    const rounded = Math.round(value * POWERS_OF_TEN[decimals]!) / POWERS_OF_TEN[decimals]!;
    if (Math.fround(rounded) === value) return rounded;
  }
}

/**
 * An embedding vector as it is saved. Local models give 32-bit floats, which JSON.stringify writes with about 17
 * digits; these numbers take half as many and round to the same 32-bit floats. A vector holding any other number is
 * returned as it is.
 */
export function shortVector(vector: number[]): number[] {
  return vector.every((value) => Math.fround(value) === value) ? vector.map(shortestFloat32) : vector;
}
