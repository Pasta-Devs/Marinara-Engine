import { scrollBehavior } from "../lib/reduced-motion";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { hasActiveTextSelection } from "../lib/text-selection";
import { readTabPlace, tabPlaceKey } from "../lib/tab-place";
import { CHAT_MESSAGE_JUMP_EVENT } from "../lib/chat-scroll-events";

/** Closer than this to the newest message counts as reading the bottom (the chat's other follow rules use it too). */
const NEAR_BOTTOM_PX = 150;
/** At the very bottom, give or take a rounding pixel. */
const AT_BOTTOM_PX = 2;

/**
 * Keeps a chat's message list on its newest message while the reader is there, through anything that changes its
 * size without a scroll: turning an iPad (or resizing the window), the chat showing again after another page, a
 * held reply swapped for its rewrite, a saved edit that makes the last reply longer, a tip or bar that moves the
 * composer. The chat's own rules still handle new messages and streaming; this covers the rest
 * (QC panel 3, #4: the view landed 470-950 px above the newest message after a rotation).
 *
 * Whether the reader is "at the bottom" only changes when the list scrolls with nothing resized: a scroll up leaves
 * the bottom, a scroll down to near the bottom comes back to it. A scroll the browser makes because the list or its
 * rows changed size (a rotation clamps the scroll position) never counts as leaving.
 *
 * Returns whether the reader is away from the newest message (for the Jump to latest button) and the jump itself.
 */
export function useChatStickToBottom(
  scrollRef: RefObject<HTMLElement | null>,
  { chatId, enabled = true }: { chatId: string | null; enabled?: boolean },
) {
  const [away, setAway] = useState(false);
  const pinnedRef = useRef(true);
  // Jump to latest's smooth scroll passes through the middle of the list on its way down: still headed for the bottom.
  const jumpingRef = useRef(false);

  useEffect(() => {
    setAway(false);
    if (!enabled || !chatId) return;
    let attachFrame = 0;
    let detach: (() => void) | null = null;
    const attach = () => {
      const element = scrollRef.current;
      if (!element) {
        attachFrame = requestAnimationFrame(attach);
        return;
      }
      detach = watch(element);
    };
    const watch = (element: HTMLElement) => {
      const distance = () => element.scrollHeight - element.scrollTop - element.clientHeight;
      let lastTop = element.scrollTop;
      let lastHeight = element.scrollHeight;
      let lastClient = element.clientHeight;
      // A chat coming back to a place higher up (use-chat-opening-scroll.ts keeps each tab's place) starts away from
      // the bottom, so the rows mounting while it opens don't pull it down; any other chat starts on the newest message.
      const keptPlace = readTabPlace<number>(tabPlaceKey("chat", chatId), "fromBottom") ?? 0;
      pinnedRef.current = keptPlace <= 0;
      const showAway = () => setAway(element.clientHeight > 0 && distance() > NEAR_BOTTOM_PX);
      const remember = () => {
        lastTop = element.scrollTop;
        lastHeight = element.scrollHeight;
        lastClient = element.clientHeight;
      };
      const onScroll = () => {
        // A hidden list (display: none, another page in front) resets its scroll; that is not the reader leaving.
        if (element.clientHeight === 0) return;
        const left = distance();
        const resized = element.scrollHeight !== lastHeight || element.clientHeight !== lastClient;
        if (left <= AT_BOTTOM_PX) {
          pinnedRef.current = true;
          jumpingRef.current = false;
        } else if (!resized) {
          // Up, even a little, leaves the bottom (so a reader can stop a growing reply from pulling them down);
          // down to near the bottom comes back to it.
          if (element.scrollTop < lastTop - 0.5) {
            pinnedRef.current = false;
            jumpingRef.current = false;
          } else pinnedRef.current = left <= NEAR_BOTTOM_PX || jumpingRef.current;
        }
        remember();
        showAway();
      };
      const onResize = () => {
        if (element.clientHeight === 0) return;
        if (pinnedRef.current && distance() > AT_BOTTOM_PX) {
          // An open message editor lines itself up (use-visual-viewport-chat-bottom.ts), and a selection in
          // progress isn't pulled out from under the pointer.
          const editing = document.activeElement?.matches("[data-chat-message-editor]") === true;
          if (!editing && !hasActiveTextSelection()) element.scrollTop = element.scrollHeight;
        }
        remember();
        showAway();
      };
      // A jump to an older message leaves the bottom before its smooth scroll's first step: rows still mounting
      // then pulled the view straight back down (QC panel 6, p5-05).
      const onJump = (event: Event) => {
        if ((event as CustomEvent<{ chatId?: string }>).detail?.chatId !== chatId) return;
        pinnedRef.current = false;
        jumpingRef.current = false;
      };
      window.addEventListener(CHAT_MESSAGE_JUMP_EVENT, onJump);
      const observer = new ResizeObserver(onResize);
      observer.observe(element);
      for (const child of element.children) observer.observe(child);
      // Rows come and go as messages arrive and the transcript's window moves: watch the new ones too.
      const rows = new MutationObserver((records) => {
        for (const record of records)
          for (const node of record.addedNodes) if (node instanceof Element) observer.observe(node);
      });
      rows.observe(element, { childList: true });
      element.addEventListener("scroll", onScroll, { passive: true });
      showAway();
      return () => {
        observer.disconnect();
        rows.disconnect();
        element.removeEventListener("scroll", onScroll);
        window.removeEventListener(CHAT_MESSAGE_JUMP_EVENT, onJump);
      };
    };
    attach();
    return () => {
      cancelAnimationFrame(attachFrame);
      detach?.();
    };
  }, [chatId, enabled, scrollRef]);

  const jumpToLatest = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    pinnedRef.current = true;
    jumpingRef.current = true;
    element.scrollTo({ top: element.scrollHeight, behavior: scrollBehavior() });
  }, [scrollRef]);

  return { away: enabled && away, jumpToLatest };
}
