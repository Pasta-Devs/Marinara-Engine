export type TagMatchMode = "all" | "any";

/**
 * Cycles a tag's filter state: Off -> Include -> Exclude -> Off.
 * Matches case-insensitively so mixed-case tags cannot end up in both lists.
 */
export function cycleTagFilter(
  tag: string,
  included: readonly string[],
  excluded: readonly string[],
): { included: string[]; excluded: string[] } {
  const lower = tag.toLowerCase();
  const isIncluded = included.some((entry) => entry.toLowerCase() === lower);
  const isExcluded = excluded.some((entry) => entry.toLowerCase() === lower);
  const nextIncluded = included.filter((entry) => entry.toLowerCase() !== lower);
  const nextExcluded = excluded.filter((entry) => entry.toLowerCase() !== lower);
  if (!isIncluded && !isExcluded) {
    return { included: [...nextIncluded, tag], excluded: nextExcluded };
  }
  if (isIncluded) {
    return { included: nextIncluded, excluded: [...nextExcluded, tag] };
  }
  return { included: nextIncluded, excluded: nextExcluded };
}

/**
 * Checks whether an item's tags satisfy the active include/exclude filters.
 * Excluded tags always reject; included tags require all (AND) or any (OR) based on `mode`.
 */
export function matchesTagFilter(
  itemTags: readonly string[],
  included: readonly string[],
  excluded: readonly string[],
  mode: TagMatchMode = "all",
): boolean {
  if (included.length === 0 && excluded.length === 0) return true;
  const lowerItemTags = new Set(itemTags.map((tag) => tag.toLowerCase()));
  for (const tag of excluded) {
    if (lowerItemTags.has(tag.toLowerCase())) return false;
  }
  if (included.length === 0) return true;
  if (mode === "all") {
    return included.every((tag) => lowerItemTags.has(tag.toLowerCase()));
  }
  return included.some((tag) => lowerItemTags.has(tag.toLowerCase()));
}
