// ──────────────────────────────────────────────
// Chat insights: modal openers and chat navigation
// ──────────────────────────────────────────────
// The openers are plain functions so a command palette, slash command or any
// other surface can open the same modals without importing their components.
import { api } from "./api-client";
import { useChatStore } from "../stores/chat.store";
import { isMobileShellViewport, useUIStore } from "../stores/ui.store";
import { isOverhaulLook, useOverhaulStore } from "../stores/overhaul.store";

export const GLOBAL_SEARCH_MODAL = "global-chat-search";
export const CHAT_STATS_MODAL = "chat-stats";
export const ACTIVITY_OVERVIEW_MODAL = "activity-overview";

/** Open the Search All Chats modal, optionally pre-filled. */
export function openGlobalSearch(initialQuery?: string) {
  useUIStore.getState().openModal(GLOBAL_SEARCH_MODAL, initialQuery ? { initialQuery } : undefined);
}

/**
 * The chat list's search matches names only. With no matching chat, its empty state offers to search inside every
 * chat for the same words (QC panel 3, p5-08): those words, or null when nothing was typed.
 */
export function searchAllChatsOffer(listSearch: string): string | null {
  return listSearch.trim() || null;
}

export function openChatStats(chatId: string) {
  useUIStore.getState().openModal(CHAT_STATS_MODAL, { chatId });
}

export function openActivityOverview() {
  useUIStore.getState().openModal(ACTIVITY_OVERVIEW_MODAL);
}

/** Switch to a chat and scroll to a 1-based message number once it loads. */
export function openChatAtMessage(chatId: string, messageNumber?: number) {
  const ui = useUIStore.getState();
  if (ui.hasAnyDetailOpen()) ui.revealChat();
  const chat = useChatStore.getState();
  if (messageNumber && messageNumber > 0) chat.requestGotoMessage(chatId, messageNumber);
  chat.setActiveChatId(chatId);
  if (isMobileShellViewport()) ui.setSidebarOpen(false);
  // New layout: a Library page (Settings on a phone), Docs or the Library / Chats page covered the chat it opened,
  // so a `?chat=` link or a notification showed Settings over an inert composer (QC panel 7, p11-16). The chat shows,
  // as picking it in the chat list does. Also when it was already the open chat behind that page.
  if (isOverhaulLook()) {
    const overhaul = useOverhaulStore.getState();
    overhaul.leaveDocs();
    if (overhaul.libraryPage) overhaul.setLibraryPage(null);
    if (overhaul.mobileSidePageOpen) overhaul.setMobileSidePageOpen(false);
  }
}

/** The query parameter that names the open chat: `/?chat=<id>`, also a push notification's tap target (#9752). */
export const CHAT_LAUNCH_PARAM = "chat";

/** Show the open chat in the address bar (#10436). It replaces the current entry, so Back is unchanged. */
function showChatInAddress(chatId: string | null) {
  const url = new URL(window.location.href);
  if (chatId) url.searchParams.set(CHAT_LAUNCH_PARAM, chatId);
  else url.searchParams.delete(CHAT_LAUNCH_PARAM);
  if (url.href === window.location.href) return;
  try {
    window.history.replaceState(window.history.state, "", url);
  } catch {
    // Safari refuses more than 100 replaceState calls in 30 seconds; the next switch writes it again.
  }
}

/**
 * Open the chat the address names, when it exists, then keep the address on the open chat, so a reload,
 * bookmark or shared link opens that chat. After every Back the address is written again: Back can land on an
 * entry written before a chat switch, such as the one under an overlay's back entry. Returns the stop function.
 */
export function syncChatAddress(): () => void {
  const named = new URL(window.location.href).searchParams.get(CHAT_LAUNCH_PARAM)?.trim();
  const launchChatId = named && /^[\w-]{1,128}$/.test(named) ? named : null;
  const showActiveChat = () => showChatInAddress(useChatStore.getState().activeChatId);
  let stopped = false;
  // A reload names the chat that is already open: opening it again would close the user's panels.
  const launched =
    launchChatId && launchChatId !== useChatStore.getState().activeChatId ? openLaunchedChat(launchChatId) : null;
  void Promise.resolve(launched).then(() => {
    if (!stopped) showActiveChat();
  });
  const unsubscribe = useChatStore.subscribe((state) => state.activeChatId, showChatInAddress);
  window.addEventListener("popstate", showActiveChat);
  return () => {
    stopped = true;
    unsubscribe();
    window.removeEventListener("popstate", showActiveChat);
  };
}

/** Open a launched chat once it is known to exist, unless the user picked another chat meanwhile. */
export async function openLaunchedChat(chatId: string): Promise<void> {
  const activeBefore = useChatStore.getState().activeChatId;
  try {
    await api.get(`/chats/${encodeURIComponent(chatId)}`);
  } catch {
    return;
  }
  if (useChatStore.getState().activeChatId !== activeBefore) return;
  openChatAtMessage(chatId);
}
