// Game Mode rulesets: which modifiers of one kind count (Capability API 1.860)

/**
 * The entries that count toward one number: of each kind only the best bonus and the worst penalty, the
 * first of equal ones, and every entry with no kind, in the order given.
 *
 * Call it once for each number, on everything that could change that number and after whatever narrows
 * the list: a change the roll never reaches would otherwise hide one that does.
 */
export function rulesetKindsCounted<T>(
  entries: readonly T[],
  modifierOf: (entry: T) => { kind?: string; flat?: number },
): T[] {
  const counted = new Map<string, { at: number; size: number }>();
  entries.forEach((entry, at) => {
    const { kind, flat } = modifierOf(entry);
    if (kind === undefined || !flat) return;
    // A bonus and a penalty of one kind never compete: both count.
    const key = `${flat > 0 ? "+" : "-"}${kind}`;
    const size = Math.abs(flat);
    if (size > (counted.get(key)?.size ?? 0)) counted.set(key, { at, size });
  });
  const kept = new Set([...counted.values()].map(({ at }) => at));
  return entries.filter((entry, at) => modifierOf(entry).kind === undefined || kept.has(at));
}
