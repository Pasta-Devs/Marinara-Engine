// ──────────────────────────────────────────────
// Chat: composer textarea height (shared by ChatInput and ConversationInput)
// ──────────────────────────────────────────────

import { PHONE_LAYOUT_QUERY } from "../../../hooks/use-match-media";

/** 200px on desktop; on phones a share of the visible height (56-128px), so the keyboard leaves room for the chat. */
export function getChatInputTextareaMaxHeightPx() {
  if (typeof window === "undefined") return 200;
  const isMobile = window.matchMedia(PHONE_LAYOUT_QUERY).matches;
  if (!isMobile) return 200;
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  return Math.max(56, Math.min(128, Math.floor(viewportHeight * 0.24)));
}

/** Grow the box with its text up to the cap, then scroll inside it. */
export function resizeChatInputTextarea(el: HTMLTextAreaElement) {
  const maxHeight = getChatInputTextareaMaxHeightPx();

  // Measure without a vertical scrollbar. If the scrollbar is allowed to
  // appear during measurement it narrows the textarea, creates an extra wrap,
  // and can make Firefox alternate between two heights on successive inputs.
  el.style.overflowY = "hidden";
  el.style.height = "auto";
  const contentHeight = el.scrollHeight;
  el.style.height = `${Math.min(contentHeight, maxHeight)}px`;
  el.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden";
}
