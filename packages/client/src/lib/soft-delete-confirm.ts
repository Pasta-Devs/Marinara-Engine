// ──────────────────────────────────────────────
// Deletes that can be undone ask only when the person wants them to
// ──────────────────────────────────────────────
// Kept apart from app-dialogs, which ui.store's own imports reach: reading the setting here keeps that free of a cycle.
import { translate } from "../localization/i18n";
import { softDeleteConfirmEnabled, useUIStore } from "../stores/ui.store";
import { showConfirmDialog } from "./app-dialogs";

/**
 * Before a delete that can be undone: the item goes to Recently deleted (a chat's branches too), and the toast offers
 * Undo. It asks only while "Confirm deletes you can undo" is on (off by default, QC panel 8 O-02); deleting for good
 * (Delete now, Empty trash) keeps its own confirm. One wording everywhere: 'Delete "Wren"?' or 'Delete 3 chats?',
 * then where it goes.
 */
export function confirmSoftDelete({
  name,
  count = 1,
  confirmLabel,
}: {
  /** The item's quoted name ('"Wren"', see quotedName), or a count ("3 chats"). */
  name: string;
  count?: number;
  confirmLabel?: string;
}): Promise<boolean> {
  if (!softDeleteConfirmEnabled(useUIStore.getState())) return Promise.resolve(true);
  return showConfirmDialog({
    title: translate("ui.overhaul.text.deleteNameQuestion", { name }),
    message: translate("libraryTrash.confirm", { count }),
    confirmLabel: confirmLabel ?? translate("lorebook.editor.batch.delete"),
    tone: "destructive",
  });
}
