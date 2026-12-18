import type { KeyboardEvent } from "react";

/**
 * Enter/Space activation for a `role="button"` row. Keys aimed at a button inside the row stay
 * that button's, modified keys stay free for shortcuts, and a held key activates once (its
 * repeats are still prevented, so a held Space does not scroll the list).
 */
export function activateRowFromKey(event: KeyboardEvent<Element>, activate: () => void) {
  if (event.target !== event.currentTarget) return;
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  if (event.repeat) return;
  activate();
}
