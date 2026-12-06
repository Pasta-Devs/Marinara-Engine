/** Keep the active app first, then pinned favorites, while preserving the catalog's visual order. */
export function fitHomeTabs(
  tabs: readonly { id: string; width: number }[],
  availableWidth: number,
  gap: number,
  activeId: string,
  pinnedIds: readonly string[],
): string[] {
  const pinned = new Set(pinnedIds);
  const priority = (id: string) => (id === activeId ? 0 : pinned.has(id) ? 1 : 2);
  const candidates = [...tabs].sort((a, b) => priority(a.id) - priority(b.id));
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
