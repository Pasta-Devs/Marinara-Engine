import type { LorebookScanResult } from "../../services/lorebook/index.js";

export type LorebookScanSnapshot = {
  activatedEntries: LorebookScanResult["activatedEntries"];
  budgetSkippedEntries: LorebookScanResult["budgetSkippedEntries"];
  /** Matched but lost the chance roll this turn; left out when there are none. */
  chanceSkippedEntries?: LorebookScanResult["chanceSkippedEntries"];
  totalTokensEstimate: number;
  totalEntries: number;
};

export function emptyLorebookScanSnapshot(): LorebookScanSnapshot {
  return {
    activatedEntries: [],
    budgetSkippedEntries: [],
    totalTokensEstimate: 0,
    totalEntries: 0,
  };
}

/** The snapshot plus what a claimed-lorebook fallback restored this turn, so agents and the saved scan see it. */
export function withRestoredLorebookSnapshot(
  snapshot: LorebookScanSnapshot,
  restored: readonly LorebookScanResult[],
): LorebookScanSnapshot {
  if (restored.length === 0) return snapshot;
  return {
    activatedEntries: [...snapshot.activatedEntries, ...restored.flatMap((result) => result.activatedEntries)],
    budgetSkippedEntries: [
      ...snapshot.budgetSkippedEntries,
      ...restored.flatMap((result) => result.budgetSkippedEntries),
    ],
    totalTokensEstimate:
      snapshot.totalTokensEstimate + restored.reduce((sum, result) => sum + result.totalTokensEstimate, 0),
    totalEntries: snapshot.totalEntries + restored.reduce((sum, result) => sum + result.totalEntries, 0),
  };
}

export function toLorebookScanSnapshot(result: LorebookScanResult | null | undefined): LorebookScanSnapshot {
  if (!result) return emptyLorebookScanSnapshot();
  return {
    activatedEntries: result.activatedEntries,
    budgetSkippedEntries: result.budgetSkippedEntries,
    ...(result.chanceSkippedEntries?.length ? { chanceSkippedEntries: result.chanceSkippedEntries } : {}),
    totalTokensEstimate: result.totalTokensEstimate,
    totalEntries: result.totalEntries,
  };
}
