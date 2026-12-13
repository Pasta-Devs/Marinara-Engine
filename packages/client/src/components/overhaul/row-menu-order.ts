// ──────────────────────────────────────────────
// UI overhaul: one order for every row ⋯ menu (QC panel 7, p2-08; panel 8, p2-05)
//
// Library rows, cards, chat rows and editor ⋯ menus list the same actions in the same order and with the same
// words: Open, Rename, Tags ›, Duplicate, Move to folder ›, Favorite, the section's own actions, Export ›, Select,
// then Delete last. An action that doesn't apply is left out rather than renamed. The order goes by each action's
// key, so a page can build its list in any order and still match the others.
// ──────────────────────────────────────────────

/** Where each kind of action sits; lower comes first. Keys not listed sit with the section's own actions. */
const ROW_MENU_SLOTS: Record<string, number> = {
  open: 0,
  edit: 0,
  rename: 10,
  tags: 15,
  dup: 20,
  duplicate: 20,
  move: 40,
  "move-folder": 40,
  "new-subfolder": 41,
  "move-account": 45,
  "move-card": 46,
  "copy-card": 47,
  pin: 50,
  fav: 50,
  favorite: 50,
  default: 55,
  "new-chats": 55,
  export: 70,
  "export-st": 71,
  "export-png": 72,
  select: 80,
  restore: 90,
  archive: 95,
  delete: 100,
  remove: 100,
};

/** The section's own actions (Add to Shuffle, Turn on, Ask Professor Mari…) go after Favorite and before Export. */
const OWN_ACTION_SLOT = 60;

export function rowMenuSlot(key: string): number {
  return ROW_MENU_SLOTS[key] ?? OWN_ACTION_SLOT;
}

/** Pure: the actions in the shared order. Actions in the same slot keep the order they came in. */
export function orderRowMenu<T extends { key: string }>(actions: readonly T[]): T[] {
  return actions
    .map((action, index) => ({ action, index, slot: rowMenuSlot(action.key) }))
    .sort((a, b) => a.slot - b.slot || a.index - b.index)
    .map((entry) => entry.action);
}
