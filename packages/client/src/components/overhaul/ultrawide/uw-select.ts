// ──────────────────────────────────────────────
// Ultrawide: what a click or Enter on a Library item does
//
// With the side panel showing, one click (or Enter, or an arrow key) picks the item and the panel shows it; a
// double-click, or Enter on the item already picked, opens it as a full page. Without the panel (below wide, or the
// person hid it) every click opens the item, as it always has.
// ──────────────────────────────────────────────

export type UwActivation = "open" | "pick";

/**
 * `clicks` is the click's `detail`: 1 for a single click, 2 for the second click of a double-click, 0 when the
 * keyboard pressed it (Enter or Space on a button).
 */
export function uwActivation(options: {
  panelOn: boolean;
  picked: string | null;
  id: string;
  clicks: number;
}): UwActivation {
  const { panelOn, picked, id, clicks } = options;
  if (!panelOn) return "open";
  if (clicks >= 2) return "open";
  if (clicks === 0 && picked === id) return "open";
  return "pick";
}

/** The next item for an arrow key in a one-column list (rows), or null to leave the key alone. */
export function uwStep<T>(items: readonly T[], current: T | null, key: string): T | null {
  if (!items.length) return null;
  const at = current === null ? -1 : items.indexOf(current);
  if (key === "ArrowDown") return items[Math.min(items.length - 1, at + 1)] ?? null;
  if (key === "ArrowUp") return at <= 0 ? (items[0] ?? null) : (items[at - 1] ?? null);
  if (key === "Home") return items[0] ?? null;
  if (key === "End") return items[items.length - 1] ?? null;
  return null;
}
