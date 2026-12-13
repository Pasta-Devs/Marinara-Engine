// Composer menu: which rows sit on the plus menu's top level, and in what order
//
// Every row is pinned unless its id is in `unpinned`, so a row added in a later version shows up at the top level for
// everyone; `order` only ranks the pins the user has arranged. Pinned rows follow `order`, then the rest in their
// default order; the others live under More. Each chat mode keeps its own pins (synced, so every device agrees). The
// ids are what the setting stores, so renaming one resets that row.

/** Moves `id` to index `to` among the shown pins, leaving pins that are not shown where they are. */
function reorderShownPins(pins: readonly string[], visible: readonly string[], id: string, to: number): string[] {
  const from = visible.indexOf(id);
  if (from < 0) return [...pins];
  const order = visible.filter((pinned) => pinned !== id);
  const at = Math.max(0, Math.min(to > from ? to - 1 : to, order.length));
  order.splice(at, 0, id);
  let next = 0;
  return pins.map((pinned) => (visible.includes(pinned) ? order[next++]! : pinned));
}

export type ComposerMenuMode = "roleplay" | "conversation";

export interface ComposerMenuModePins {
  /** Pinned rows the user has arranged, first to last. Rows not listed follow in their default order. */
  order: string[];
  /** Rows kept under More. */
  unpinned: string[];
}

export type ComposerMenuPins = Record<ComposerMenuMode, ComposerMenuModePins>;

export const DEFAULT_COMPOSER_MENU_PINS: ComposerMenuPins = {
  roleplay: { order: [], unpinned: [] },
  conversation: { order: [], unpinned: [] },
};

function uniqueStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id === "string" && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function normalizeModePins(value: unknown): ComposerMenuModePins {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return { order: uniqueStrings(record.order), unpinned: uniqueStrings(record.unpinned) };
}

/** Reads saved pins: repeats and non-strings go, a missing mode starts with everything pinned. */
export function normalizeComposerMenuPins(value: unknown): ComposerMenuPins {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return { roleplay: normalizeModePins(record.roleplay), conversation: normalizeModePins(record.conversation) };
}

/** Splits the rows the chat offers into the top level (saved order, unknown ids dropped) and More (default order). */
export function splitComposerMenuRows<T extends { id: string }>(
  rows: readonly T[],
  pins: ComposerMenuModePins,
): { pinned: T[]; more: T[] } {
  const kept = rows.filter((row) => !pins.unpinned.includes(row.id));
  const arranged = pins.order.flatMap((id) => {
    const row = kept.find((candidate) => candidate.id === id);
    return row ? [row] : [];
  });
  return {
    pinned: [...arranged, ...kept.filter((row) => !arranged.includes(row))],
    more: rows.filter((row) => pins.unpinned.includes(row.id)),
  };
}

/** `order` with every pinned row of `available` spelled out, keeping ids of rows this chat doesn't offer where they were. */
function spellOutOrder(pins: ComposerMenuModePins, available: readonly string[]): string[] {
  const { pinned } = splitComposerMenuRows(
    available.map((id) => ({ id })),
    pins,
  );
  // Rows this chat doesn't offer keep their slots; the slots of offered rows take this chat's pinned order.
  const queue = pinned.map((row) => row.id);
  const spelled: string[] = [];
  for (const id of pins.order) {
    if (!available.includes(id)) spelled.push(id);
    else if (queue.length > 0) spelled.push(queue.shift()!);
  }
  return [...spelled, ...queue];
}

/** Pins a row at the end of the pinned rows, or moves it to More. `available` is every row this chat offers, in default order. */
export function toggleComposerMenuPin(
  pins: ComposerMenuModePins,
  available: readonly string[],
  id: string,
): ComposerMenuModePins {
  if (!available.includes(id)) return pins;
  const order = spellOutOrder(pins, available);
  if (pins.unpinned.includes(id)) {
    return { order: [...order, id], unpinned: pins.unpinned.filter((unpinned) => unpinned !== id) };
  }
  return { order: order.filter((pinned) => pinned !== id), unpinned: [...pins.unpinned, id] };
}

/**
 * Moves pinned row `id` among `visible` (the pinned rows of its section, in order) to insertion point `to` (0 = first,
 * visible.length = last), leaving every other row's slot alone, so reordering Fun never shuffles Chat.
 */
export function reorderComposerMenuPins(
  pins: ComposerMenuModePins,
  available: readonly string[],
  visible: readonly string[],
  id: string,
  to: number,
): ComposerMenuModePins {
  return {
    order: reorderShownPins(spellOutOrder(pins, available), visible, id, to),
    unpinned: pins.unpinned,
  };
}
