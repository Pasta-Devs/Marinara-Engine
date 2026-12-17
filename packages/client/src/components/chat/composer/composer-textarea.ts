// Chat: composer textarea height (shared by ChatInput, ConversationInput and GameInput)

import { PHONE_LAYOUT_QUERY, matchesMediaQuery } from "../../../hooks/use-match-media";

/**
 * `desktopMaxHeight` on a computer. On a phone, the cap globals.css gives `textarea[data-chat-composer]`: half the
 * height visible above the keyboard. It is read back so the box and its scrollbar agree with that cap.
 */
export function getChatInputTextareaMaxHeightPx(el: HTMLTextAreaElement, desktopMaxHeight = 200) {
  if (typeof window === "undefined") return desktopMaxHeight;
  const isMobile = matchesMediaQuery(PHONE_LAYOUT_QUERY);
  if (!isMobile) return desktopMaxHeight;
  return Math.floor(Number.parseFloat(getComputedStyle(el).maxHeight)) || desktopMaxHeight;
}

/** Grow the box with its text up to the cap, then scroll inside it. */
export function resizeChatInputTextarea(el: HTMLTextAreaElement, desktopMaxHeight = 200) {
  const maxHeight = getChatInputTextareaMaxHeightPx(el, desktopMaxHeight);

  // Measure without a vertical scrollbar. If the scrollbar is allowed to
  // appear during measurement it narrows the textarea, creates an extra wrap,
  // and can make Firefox alternate between two heights on successive inputs.
  el.style.overflowY = "hidden";
  el.style.height = "auto";
  const contentHeight = el.scrollHeight;
  el.style.height = `${Math.min(contentHeight, maxHeight)}px`;
  el.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden";
}
