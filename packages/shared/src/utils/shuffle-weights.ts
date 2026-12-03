// ──────────────────────────────────────────────
// Weighted Shuffle (Settings > Advanced > Features)
// ──────────────────────────────────────────────

/** The smallest and largest weight a model in the Shuffle pool can have. */
export const SHUFFLE_WEIGHT_MIN = 0.001;
export const SHUFFLE_WEIGHT_MAX = 1000;

/**
 * A pool model's weight: a stored positive number, kept between SHUFFLE_WEIGHT_MIN and SHUFFLE_WEIGHT_MAX;
 * otherwise 1 (missing, blank, zero, negative or not a number).
 */
export function shuffleWeightOf(value: unknown): number {
  const weight = typeof value === "string" && value.trim() ? Number(value) : value;
  if (typeof weight !== "number" || !Number.isFinite(weight) || weight <= 0) return 1;
  return Math.min(Math.max(weight, SHUFFLE_WEIGHT_MIN), SHUFFLE_WEIGHT_MAX);
}

/**
 * Pick one model from the Shuffle pool. With `weighted` on, each model's chance is its weight divided by the
 * pool's total weight, so weights 1, 4 and 2 give 1/7, 4/7 and 2/7. Off, every model has the same chance.
 */
export function pickShuffleEntry<T extends { randomWeight?: unknown }>(
  pool: readonly T[],
  weighted: boolean,
  random: () => number = Math.random,
): T | undefined {
  if (!weighted) return pool[Math.floor(random() * pool.length)];
  let roll = random() * pool.reduce((total, entry) => total + shuffleWeightOf(entry.randomWeight), 0);
  for (const entry of pool) {
    roll -= shuffleWeightOf(entry.randomWeight);
    if (roll < 0) return entry;
  }
  return pool[pool.length - 1];
}
