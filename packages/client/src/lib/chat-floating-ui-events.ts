import { PHONE_LAYOUT_QUERY } from "../stores/floating-window.store";

export const CHAT_FLOATING_UI_DISMISS_EVENT = "marinara:chat-floating-ui-dismiss";
export const CHAT_SUMMARY_OPEN_REQUEST_EVENT = "marinara:chat-summary-open-request";
export const CHAT_LOREBOOK_ENTRIES_OPEN_REQUEST_EVENT = "marinara:chat-lorebook-entries-open-request";
export const CHAT_SEARCH_OPEN_REQUEST_EVENT = "marinara:chat-search-open-request";
export const CHAT_PEEK_PROMPT_REQUEST_EVENT = "marinara:chat-peek-prompt-request";
export const CHAT_REGENERATE_REQUEST_EVENT = "marinara:chat-regenerate-request";
export const CHAT_REPLY_CHECKUP_REQUEST_EVENT = "marinara:chat-reply-checkup-request";
export const CHAT_DELETE_MESSAGES_REQUEST_EVENT = "marinara:chat-delete-messages-request";
export const CHAT_RETRY_WITH_CONNECTION_REQUEST_EVENT = "marinara:chat-retry-with-connection-request";
export const CHAT_SETTINGS_SECTION_OPEN_REQUEST_EVENT = "marinara:chat-settings-section-open-request";
export const CHAT_MESSAGE_RANGE_EXPORT_REQUEST_EVENT = "marinara:chat-message-range-export-request";

export function announceChatFloatingUiDismiss() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(CHAT_FLOATING_UI_DISMISS_EVENT));
}

/** Opens Chat Settings at one section, for omnibar rows that name a setting inside it (UX-13). */
export function requestChatSettingsSectionOpen(
  chatId: string,
  section: "advanced-parameters" | "memory-recall" | `agent:${string}`,
) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_SETTINGS_SECTION_OPEN_REQUEST_EVENT, { detail: { chatId, section } }));
}

export function requestChatSummaryOpen(chatId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_SUMMARY_OPEN_REQUEST_EVENT, { detail: { chatId } }));
}

export function requestChatLorebookEntriesOpen(chatId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_LOREBOOK_ENTRIES_OPEN_REQUEST_EVENT, { detail: { chatId } }));
}

export function requestChatSearchOpen(chatId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_SEARCH_OPEN_REQUEST_EVENT, { detail: { chatId } }));
}

/** Puts the chat in message selection to export a range of it (#8547). */
export function requestChatMessageRangeExport(chatId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_MESSAGE_RANGE_EXPORT_REQUEST_EVENT, { detail: { chatId } }));
}

export function requestChatPeekPrompt(chatId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_PEEK_PROMPT_REQUEST_EVENT, { detail: { chatId } }));
}

/** R2: opens the reply checkup under the chat's newest reply (the omnibar Fix row). */
export function requestChatReplyCheckup(chatId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_REPLY_CHECKUP_REQUEST_EVENT, { detail: { chatId } }));
}

/** Regenerates the chat's latest reply as a new swipe. `unguided` ignores text in the message box (/swipe). */
export function requestChatRegenerate(chatId: string, options?: { unguided?: boolean }) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(CHAT_REGENERATE_REQUEST_EVENT, { detail: { chatId, unguided: options?.unguided === true } }),
  );
}

/**
 * Asks to delete these messages with the chat's usual confirmation (/del): one message opens the delete
 * dialog, more open the delete selection with them picked.
 */
export function requestChatDeleteMessages(chatId: string, messageIds: string[]) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_DELETE_MESSAGES_REQUEST_EVENT, { detail: { chatId, messageIds } }));
}

/** Retries the chat's last failed reply with a specific connection, one-off (O4 item 3). */
export function requestChatRetryWithConnection(chatId: string, connectionId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CHAT_RETRY_WITH_CONNECTION_REQUEST_EVENT, { detail: { chatId, connectionId } }));
}

/**
 * Blurs a focused control in a chat panel that is closing, so a field being edited saves first.
 * `keepWindowFocus` leaves focus alone inside a window that stays open, such as Chat Settings.
 */
export function blurActiveChatFloatingUiControl(options?: { keepWindowFocus?: boolean }) {
  if (typeof document === "undefined") return;
  const activeElement = document.activeElement;
  if (!(activeElement instanceof HTMLElement)) return;
  if (!activeElement.closest("[data-chat-floating-panel]")) return;
  if (options?.keepWindowFocus && activeElement.closest(".mari-window")) return;
  activeElement.blur();
}

/**
 * True for UI a browser extension adds to the page outside the app, such as Grammarly's suggestion cards.
 * Extensions put it in their own custom element (usually with a shadow root) under <body> or <html>; the
 * app's root and its portals are plain elements under <body>. A press, focus or key there is not the user
 * leaving one of our windows or editors, so handlers that dismiss on those ignore it.
 * ponytail: an extension that hosts its UI in a plain element under <body> still counts as outside;
 * telling those apart from our portals would need a marker on every portal the app renders.
 */
export function isBrowserExtensionUi(target: EventTarget | null) {
  if (typeof document === "undefined" || !(target instanceof Node)) return false;
  let node = target;
  // Step out of shadow roots to the element on the page that hosts them.
  for (let root = node.getRootNode(); root instanceof ShadowRoot; root = node.getRootNode()) node = root.host;
  // Climb to the element added directly to <body> or <html>.
  let element = node instanceof Element ? node : node.parentElement;
  while (element && element.parentElement !== document.body && element.parentElement !== document.documentElement) {
    element = element.parentElement;
  }
  if (!element) return false;
  if (element.parentElement === document.documentElement) return element !== document.body && element !== document.head;
  return element.localName.includes("-");
}

export function isDesktopShellNavigationTarget(target: EventTarget | null) {
  if (typeof window === "undefined" || window.matchMedia(PHONE_LAYOUT_QUERY).matches) return false;
  const element = target instanceof Element ? target : target instanceof Node ? target.parentElement : null;
  // A window toggle in the topbar, such as Chat Settings, is a chat control: pressing it closes chat popovers.
  if (element?.closest("[data-window-opener]")) return false;
  return Boolean(element?.closest('[data-component="TopBar"]'));
}
