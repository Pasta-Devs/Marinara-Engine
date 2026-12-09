// A lorebook entry exactly as New entry made it: the default name and no text, keys or description. The editor takes
// such an entry away again when you move on without typing in it (panel 7 p5-15).
import type { LorebookEntry } from "@marinara-engine/shared";

export const NEW_LOREBOOK_ENTRY_NAME = "New Entry";

const blank = (value: unknown) => typeof value !== "string" || value.trim() === "";
const noItems = (value: unknown) => !Array.isArray(value) || value.every(blank);

export function isUntouchedNewLorebookEntry(entry: Partial<LorebookEntry>): boolean {
  return (
    (entry.name ?? "").trim() === NEW_LOREBOOK_ENTRY_NAME &&
    blank(entry.content) &&
    blank((entry as { description?: unknown }).description) &&
    noItems(entry.keys) &&
    noItems((entry as { secondaryKeys?: unknown }).secondaryKeys)
  );
}
