import { useChatStore } from "../stores/chat.store";
import { useOverhaulStore } from "../stores/overhaul.store";

/** Whether a chat is on screen: the open chat (not under a Library page), or the chat in the split pane. */
export function isChatOnScreen(chatId: string): boolean {
  const overhaul = useOverhaulStore.getState();
  const split = overhaul.split;
  if (overhaul.splitShown && split?.page.kind === "chat" && split.page.id === chatId) return true;
  return useChatStore.getState().activeChatId === chatId && !overhaul.libraryPage;
}

/**
 * Whether a finished reply in this chat should notify (unread badge, bubble, sound): never for a chat you are
 * looking at, the open one or the one in the split pane (QC7 p11-17).
 */
export function shouldNotifyReply(chatId: string): boolean {
  return useChatStore.getState().activeChatId !== chatId && !isChatOnScreen(chatId);
}
