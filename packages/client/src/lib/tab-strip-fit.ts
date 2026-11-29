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
