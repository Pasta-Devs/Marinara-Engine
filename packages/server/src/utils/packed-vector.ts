import { shortVector } from "./short-vector.js";

/** An embedding vector as the store keeps it in memory. The arrays are the store's own: copy, never write. */
export type PackedVector = Float32Array | Float64Array;

/**
 * 32-bit floats whose saved text has every digit of the 64-bit numbers, as vectors were saved before shortVector.
 * The getter tells them apart, not the class: a package that bundles this file has a class of its own.
 */
class FullDigitVector extends Float32Array {
  get fullDigits() {
    return true;
  }
}

export function isPackedVector(value: unknown): value is PackedVector {
  return value instanceof Float32Array || value instanceof Float64Array;
}

/** `numbers` at 4 bytes each when vectorNumbers can give them back from 32-bit floats, and at 8 bytes otherwise. */
export function packVector(numbers: number[]): PackedVector {
  if (numbers.every((value) => Math.fround(value) === value)) return new FullDigitVector(numbers);
  const short = shortVector(numbers.map(Math.fround));
  return short.every((value, index) => value === numbers[index])
    ? new Float32Array(numbers)
    : new Float64Array(numbers);
}

/** The numbers that were packed, exactly, as a plain array. */
export function vectorNumbers(vector: PackedVector): number[] {
  const numbers = Array.from(vector);
  return vector instanceof Float32Array && !("fullDigits" in vector) ? shortVector(numbers) : numbers;
}
