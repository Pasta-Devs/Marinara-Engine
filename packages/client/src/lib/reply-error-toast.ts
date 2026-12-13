import { toast, type ExternalToast } from "sonner";
import { translate } from "../localization/i18n";
import { useUIStore } from "../stores/ui.store";

/**
 * The "Open connection" action for a failed reply's toast, when the failure is the chat's own connection: a dead
 * server or a refused key is fixed there, and the toast was the only place that said so (QC panel 2, p9-27).
 */
export function openConnectionToastAction(connectionId: string | null | undefined): ExternalToast["action"] {
  if (!connectionId || connectionId === "random") return undefined;
  return {
    label: translate("generation.errors.openConnection"),
    onClick: () => useUIStore.getState().openConnectionDetail(connectionId),
  };
}

/** The "Failed" line under a message: its reason as an error toast, with the way to the connection when it has one. */
export function showFailedReplyReason(reason: string | null | undefined, chatId?: string) {
  if (!reason) return;
  // The last error's connection only when it is this chat's failure; another chat's would open the wrong one.
  const lastError = useUIStore.getState().lastAppError;
  const retry =
    lastError && (!lastError.chatId || lastError.chatId === chatId) && lastError.message === reason
      ? lastError.retry
      : undefined;
  const action = retry?.kind === "open-connection" ? openConnectionToastAction(retry.id) : undefined;
  // With Open connection on it, it stays until it is closed (QC panel 8 V-69).
  toast.error(reason, { duration: action ? Infinity : 10000, action });
}
