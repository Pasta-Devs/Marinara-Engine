export const CHAT_SCROLL_TO_BOTTOM_EVENT = "marinara:chat-scroll-to-bottom";

export type ChatScrollToBottomDetail = {
  chatId: string;
  behavior?: ScrollBehavior;
};

/** A message jump (/goto, Search all chats) is about to move this chat's view: it stops following the bottom. */
export const CHAT_MESSAGE_JUMP_EVENT = "marinara:chat-message-jump";

export function announceChatMessageJump(chatId: string): void {
  window.dispatchEvent(new CustomEvent<{ chatId: string }>(CHAT_MESSAGE_JUMP_EVENT, { detail: { chatId } }));
}

export function requestChatScrollToBottom(detail: ChatScrollToBottomDetail): void {
  window.dispatchEvent(
    new CustomEvent<ChatScrollToBottomDetail>(CHAT_SCROLL_TO_BOTTOM_EVENT, {
      detail,
    }),
  );
}

/** Whether the open chat's transcript is at (or near) its bottom, read from the page itself. */
export function isChatScrolledToBottom(chatId: string): boolean {
  if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return false;
  const composer = Array.from(document.querySelectorAll<HTMLElement>("[data-chat-composer][data-chat-id]")).find(
    (el) => el.dataset.chatId === chatId,
  );
  const scroller = composer?.closest("[data-chat-mode]")?.querySelector<HTMLElement>("[data-chat-scroll]");
  if (!scroller) return false;
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 150;
}
