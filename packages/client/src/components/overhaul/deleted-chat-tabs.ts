/**
 * The chat tabs to drop because their chat was deleted. Not the chat on screen: one just made or imported opens before
 * the refreshed list has it, and closing its new tab left the strip on the previous chat's tab while the new chat
 * showed (QC panel 3, p2-12). Deleting the open chat moves off it first, and the next sweep then drops it. Nothing
 * is dropped while the list is empty (still loading).
 */
export function deletedChatTabs<T extends { kind: string; id: string }>(
  tabs: readonly T[],
  chats: readonly { id: string }[],
  activeChatId: string | null,
): T[] {
  if (!chats.length) return [];
  return tabs.filter(
    (tab) => tab.kind === "chat" && tab.id !== activeChatId && !chats.some((chat) => chat.id === tab.id),
  );
}
