// ──────────────────────────────────────────────
// Recently deleted for Library items (QC panel 7 p2-01, owner's call)
//
// Deleting a character, persona, lorebook or preset moves it to Recently deleted, like a chat: the toast says so and
// offers Undo, and Restore on the Recently deleted page puts it back with everything it was linked to. Keys and calls
// live here, away from the hooks, so every delete hook can refresh the page without loading the others.
// ──────────────────────────────────────────────
import { toast } from "sonner";
import { api } from "./api-client";
import { chatKeys } from "./chat-keys";
import { queryClient } from "./query-client";
import { translate } from "../localization/i18n";

export const LIBRARY_TRASH_KINDS = ["character", "persona", "lorebook", "preset"] as const;
export type LibraryTrashKind = (typeof LIBRARY_TRASH_KINDS)[number];

/** One Library item in Recently deleted. */
export type LibraryTrashItem = {
  kind: LibraryTrashKind;
  id: string;
  name: string;
  imagePath: string | null;
  deletedAt: string;
};

export const libraryTrashKeys = {
  all: ["library-trash"] as const,
};

/** The lists an item comes back to (and the chats that show it), refreshed after a restore or a delete for good. */
export function refreshAfterLibraryTrashChange() {
  for (const queryKey of [
    libraryTrashKeys.all,
    ["characters"],
    ["personas"],
    ["lorebooks"],
    ["presets"],
    ["library-folders"],
    chatKeys.all,
  ])
    void queryClient.invalidateQueries({ queryKey });
}

export function fetchLibraryTrash() {
  return api.get<LibraryTrashItem[]>("/library-trash");
}

export async function restoreLibraryItem(kind: LibraryTrashKind, id: string) {
  return api.post(`/library-trash/${kind}/${encodeURIComponent(id)}/restore`);
}

export async function purgeLibraryItem(kind: LibraryTrashKind, id: string) {
  return api.delete(`/library-trash/${kind}/${encodeURIComponent(id)}`);
}

export async function emptyLibraryTrash() {
  return api.delete<{ purged: number }>("/library-trash");
}

const UNDO_MS = 10_000;

/** The item's name as toasts show it ("Wren"), or "1 item" when it has none. */
export function quotedName(name: string | null | undefined) {
  const shown = name?.trim();
  return shown ? `"${shown}"` : translate("libraryTrash.oneItem");
}

/**
 * The "Moved … to Recently deleted · Undo" toast, as a deleted chat shows. `name` is the item's quoted name, or a
 * count such as "3 characters". Undo restores every item named.
 */
export function toastMovedToRecentlyDeleted(kind: LibraryTrashKind, ids: readonly string[], name: string) {
  if (!ids.length) return;
  void queryClient.invalidateQueries({ queryKey: libraryTrashKeys.all });
  toast(translate("libraryTrash.moved", { name }), {
    duration: UNDO_MS,
    description: translate("chat.delete.restoreHint"),
    action: {
      label: translate("ui.chat.messagetrash.undo"),
      onClick: () => {
        void Promise.allSettled(ids.map((id) => restoreLibraryItem(kind, id))).then((results) => {
          refreshAfterLibraryTrashChange();
          if (results.some((result) => result.status === "rejected"))
            toast.error(translate("libraryTrash.restoreFailed"));
          else toast.success(translate("chat.trash.restored", { name }));
        });
      },
    },
  });
}
