/** Hidden apps stay in the menu, except while open. Keep the active app first when room runs out. */
export function fitHomeTabs(
  tabs: readonly { id: string; width: number }[],
  availableWidth: number,
  gap: number,
  activeId: string,
  hiddenIds: readonly string[],
): string[] {
  const hidden = new Set(hiddenIds);
  const candidates = tabs
    .filter((tab) => tab.id === activeId || !hidden.has(tab.id))
    .sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId));
  const visible = new Set<string>();
  let room = Math.max(0, availableWidth);
  for (const tab of candidates) {
    const needed = tab.width + (visible.size ? gap : 0);
    if (tab.id !== activeId && needed > room) continue;
    visible.add(tab.id);
    room -= needed;
  }
  return tabs.filter((tab) => visible.has(tab.id)).map((tab) => tab.id);
}
