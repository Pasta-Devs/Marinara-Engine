// ──────────────────────────────────────────────
// UI overhaul (desktop): which tabs fit in the tab strip
//
// Worked out from each item's narrowest size, in the tab order, so the strip never depends on where a cut-off tab
// happens to end. The tab on screen always shows: when it doesn't fit in its own place it takes the last place in
// the row, and the tabs before it give way as needed. The tab order itself never changes for this.
// ──────────────────────────────────────────────

/** How many of `sizes` fit one after another in `room`, `gap` apart. */
export function countFitting(sizes: readonly number[], gap: number, room: number): number {
  let used = 0;
  let fitting = 0;
  for (const size of sizes) {
    used += size + (fitting ? gap : 0);
    if (used > room + 0.5) break;
    fitting += 1;
  }
  return fitting;
}

/**
 * `shown`: how many items from the start of the order stay in the row. `promoted`: the item on screen (index
 * `current`) shows after them, out of its place. Everything else goes to the overflow menu.
 */
export function fitTabStrip(
  sizes: readonly number[],
  gap: number,
  room: number,
  current: number,
): { shown: number; promoted: boolean } {
  let shown = countFitting(sizes, gap, room);
  // Not even one fits (huge Display Size on a narrow screen): the tab on screen stays in the overflow menu.
  if (current < shown || current >= sizes.length || shown === 0) return { shown, promoted: false };
  const width = (count: number) => sizes.slice(0, count).reduce((sum, size) => sum + size + gap, 0) + sizes[current]!;
  while (shown > 0 && width(shown) > room + 0.5) shown -= 1;
  return { shown, promoted: true };
}

/**
 * Like {@link fitTabStrip}, from each item's own width (`sizes`), but the next item in line (index `shown`) may take
 * the room left at the end of the row, narrowed down to `narrowest`, so the row doesn't stop short of the overflow
 * menu. `fill`: that item shows, narrowed. Every other item keeps its own width.
 */
export function fitTabStripWithFill(
  sizes: readonly number[],
  narrowest: readonly number[],
  gap: number,
  room: number,
  current: number,
): { shown: number; promoted: boolean; fill: boolean } {
  const fit = fitTabStrip(sizes, gap, room, current);
  const next = fit.shown;
  if (next >= sizes.length || (fit.promoted && next === current)) return { ...fit, fill: false };
  let used = narrowest[next]!;
  for (let index = 0; index < next; index++) used += sizes[index]! + gap;
  if (fit.promoted) used += gap + sizes[current]!;
  if (used > room + 0.5) return { ...fit, fill: false };
  return { shown: next + 1, promoted: fit.promoted, fill: true };
}
