// A lorebook entry exactly as New entry made it: the default name and no text, keys or description. The editor takes
// such an entry away again when you move on without typing in it (panel 7 p5-15).
import { trimmedStringOrNull } from "@marinara-engine/shared";
import type { LorebookEntry } from "@marinara-engine/shared";

export const NEW_LOREBOOK_ENTRY_NAME = "New Entry";

const blank = (value: unknown) => trimmedStringOrNull(value) === null;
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

export interface UntouchedNewEntryTracker {
  /** New entry made this entry. */
  made(id: string): void;
  /**
   * Take the entry New entry made away again if it is still untouched: when another entry opens (`keepId` is the
   * open one; opening the new entry itself keeps it), when another New entry starts and when the editor closes.
   * Only the most recent New entry is tracked, and only once.
   */
  discard(keepId?: string | null): void;
}

export function createUntouchedNewEntryTracker(editor: {
  /** Whether the entry has unsaved typing in the editor. */
  hasDraft(id: string): boolean;
  findEntry(id: string): Partial<LorebookEntry> | undefined;
  remove(id: string): void;
}): UntouchedNewEntryTracker {
  let tracked: string | null = null;
  return {
    made(id) {
      tracked = id;
    },
    discard(keepId) {
      const id = tracked;
      if (!id || id === keepId) return;
      tracked = null;
      if (editor.hasDraft(id)) return;
      const entry = editor.findEntry(id);
      if (entry && isUntouchedNewLorebookEntry(entry)) editor.remove(id);
    },
  };
}
