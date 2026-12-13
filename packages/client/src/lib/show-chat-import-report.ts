// After a SillyTavern chat import: a chat with something to report (Author's Note, persona, hidden messages, what
// didn't come along) gets the import report dialog, which stays until closed (QC panel 8, V-60). A plain import gets a
// short toast.
import { toast } from "sonner";
import { useUIStore } from "../stores/ui.store";
import { translate } from "../localization/i18n";
import { describeChatImportNotes, type STChatImportNote } from "./st-import-report";

export function showChatImportReport(data: {
  chatId?: string;
  messagesImported?: number;
  importNotes?: STChatImportNote[];
}): "dialog" | "toast" {
  const messagesImported = data.messagesImported ?? 0;
  if (describeChatImportNotes(data.importNotes, translate).length > 0) {
    useUIStore.getState().openModal("chat-import-report", {
      messagesImported,
      importNotes: data.importNotes,
      chatId: data.chatId,
    });
    return "dialog";
  }
  toast.success(translate("ui.layout.chatsidebar.importedValue1Messages", { value1: messagesImported }));
  return "toast";
}
