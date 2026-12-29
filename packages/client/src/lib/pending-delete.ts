import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { i18n } from "../localization/i18n";

// Rows leave the list at once; the server hears about it when the Undo toast goes. A closed tab keeps the item.
let hidden: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
function setHidden(id: string, on: boolean) {
  const next = new Set(hidden);
  if (on) next.add(id);
  else next.delete(id);
  hidden = next;
  listeners.forEach((listener) => listener());
}

export function usePendingDeletes(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, () => hidden);
}

export function deleteWithUndo(id: string, name: string, commit: () => Promise<unknown>) {
  setHidden(id, true);
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    void commit().catch(() => {
      // The row comes back, and says why.
      setHidden(id, false);
      toast.error(i18n.t("ui.pendingDelete.failed", { name }));
    });
  };
  toast(i18n.t("ui.pendingDelete.deleted", { name }), {
    duration: 6000,
    action: {
      label: i18n.t("ui.chat.chatresourcedropoverlay.undo"),
      onClick: () => {
        settled = true;
        setHidden(id, false);
      },
    },
    onAutoClose: finish,
    onDismiss: finish,
  });
}
