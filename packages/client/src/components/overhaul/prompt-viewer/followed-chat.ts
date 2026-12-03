// ──────────────────────────────────────────────
// AIO: which chat "follow the open chat" reads
//
// Going Home clears the open chat, so with chats still open in tabs the AIO said "none open" (QC panel 4 #34). With
// no chat on screen it reads the chat tab you were on last instead: the latest one in Back's history whose tab is
// still open, else the last chat tab in the strip.
// ──────────────────────────────────────────────

/** The chat to follow, and whether it is a tab's (not on screen) rather than the open chat. */
export function followedOpenChat(
  openChatId: string | null,
  chatTabIds: readonly string[],
  visitedChatIds: readonly string[],
): { id: string | null; viaTab: boolean } {
  if (openChatId) return { id: openChatId, viaTab: false };
  const open = new Set(chatTabIds);
  for (let index = visitedChatIds.length - 1; index >= 0; index -= 1) {
    const id = visitedChatIds[index]!;
    if (open.has(id)) return { id, viaTab: true };
  }
  const last = chatTabIds[chatTabIds.length - 1];
  return last ? { id: last, viaTab: true } : { id: null, viaTab: false };
}

// Peek prompt's "Open in AIO" (QC panel 4 #34): the AIO opens on that chat. Kept here, not in the console, so the chat
// screens don't load the console to ask for it.
let requestedChatId: string | null = null;

/** The AIO reads this chat the next time it opens. */
export function requestPromptViewerChat(chatId: string) {
  requestedChatId = chatId;
}

/** The chat asked for since the AIO last opened, once. */
export function takeRequestedPromptViewerChat(): string | null {
  const chatId = requestedChatId;
  requestedChatId = null;
  return chatId;
}
