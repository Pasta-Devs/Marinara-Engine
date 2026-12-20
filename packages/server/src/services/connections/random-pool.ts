import { pickShuffleEntry } from "@marinara-engine/shared";
import { isFeatureEnabled } from "../features/feature-settings.js";

/** Pick a model from the Shuffle pool: by each model's weight when Weighted Shuffle is on, otherwise evenly. */
export function pickFromRandomPool<T extends { randomWeight?: unknown }>(pool: readonly T[]): T | undefined {
  return pickShuffleEntry(pool, isFeatureEnabled("weightedShuffle"));
}
