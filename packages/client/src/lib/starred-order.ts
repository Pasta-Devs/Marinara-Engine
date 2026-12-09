// One Starred order across accounts (#10468). A Connection's `pinnedModels` say which models are starred; this
// order, synced with the UI settings, says where each sits in the Quick Switcher's Starred list and an account's
// Starred section. A star the order doesn't name yet follows the named ones, in the order it had before.

/** One starred model: the account it is starred on and its provider model id. */
export const starOrderKey = (accountId: string, model: string) => `${accountId}\n${model}`;

/** `items` in the saved order; items the order doesn't name come after, keeping their own order. */
export function sortByStarOrder<T>(items: readonly T[], keyOf: (item: T) => string, order: readonly string[]): T[] {
  const rank = new Map<string, number>();
  order.forEach((key, index) => {
    if (!rank.has(key)) rank.set(key, index);
  });
  return items
    .map((item, index) => ({ item, at: rank.get(keyOf(item)) ?? order.length + index }))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);
}

/**
 * The saved order after moving `visible[from]` into gap `to` (0 = before the first, `visible.length` = after the
 * last). `visible` is a list as shown, already sorted by the order. Keys the list doesn't show (another job's
 * models, another account's) keep their places; keys `keep` rejects (no longer starred) are dropped.
 * `starred` is every star in the order Starred shows them before the move. The result names them all, so a move in
 * one account's list can't push another account's unnamed stars below the named ones.
 * Null when nothing moves.
 */
export function moveInStarOrder(
  order: readonly string[],
  visible: readonly string[],
  from: number,
  to: number,
  keep: (key: string) => boolean = () => true,
  starred: readonly string[] = [],
): string[] | null {
  if (from < 0 || from >= visible.length || to < 0 || to > visible.length || to === from || to === from + 1) {
    return null;
  }
  const moved = [...visible];
  const [key] = moved.splice(from, 1);
  moved.splice(to > from ? to - 1 : to, 0, key!);
  const shown = new Set(visible);
  const named = [...new Set(order)];
  const full = [...new Set([...named, ...starred, ...visible])];
  let next = 0;
  return full.map((item) => (shown.has(item) ? moved[next++]! : item)).filter((item) => shown.has(item) || keep(item));
}
