import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { readTabPlace, tabPlaceKey, writeTabPlace } from "../lib/tab-place";

/** Closer than this to the newest message counts as reading the bottom. */
const AT_BOTTOM_PX = 150;

/** Where you were reading: the first message showing at the top of the list, and how far its top was from the list's top. */
type ReadingSpot = { id: string; offset: number };

function topMessage(element: HTMLElement): ReadingSpot | null {
  const top = element.getBoundingClientRect().top;
  for (const row of element.querySelectorAll<HTMLElement>("[data-message-id]")) {
    const box = row.getBoundingClientRect();
    if (box.height > 0 && box.bottom > top) return { id: row.dataset.messageId!, offset: box.top - top };
  }
  return null;
}

/** How far `spot`'s message is from where it was (0 when it's back in place), or null when it isn't on the page. */
function spotDrift(element: HTMLElement, spot: ReadingSpot): number | null {
  const row = element.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(spot.id)}"]`);
  if (!row) return null;
  return row.getBoundingClientRect().top - element.getBoundingClientRect().top - spot.offset;
}

/** Keep the opening position through late image/font/layout changes until the reader takes over. */
export function useChatOpeningScroll(
  chatId: string | null,
  scrollRef: RefObject<HTMLElement | null>,
  scrollToBottom: (behavior?: ScrollBehavior) => void,
) {
  const cleanupRef = useRef<(() => void) | null>(null);
  useLayoutEffect(() => () => cleanupRef.current?.(), [chatId]);
  // Each chat tab keeps its place: how far above the newest message you were reading. Coming back to the
  // tab (the computer layout opens the chat again after another tab's page) opens there, not at the bottom.
  const restoringRef = useRef(false);
  useEffect(() => {
    const key = tabPlaceKey("chat", chatId);
    if (!key) return;
    // On the document: the message list can mount after this chat is picked. The message at the top is read once
    // a frame at most.
    let frame = 0;
    const onScroll = (event: Event) => {
      const element = scrollRef.current;
      if (event.target !== element || !element || restoringRef.current || element.clientHeight === 0) return;
      const fromBottom = element.scrollHeight - element.scrollTop - element.clientHeight;
      writeTabPlace(key, "fromBottom", fromBottom > AT_BOTTOM_PX ? fromBottom : 0);
      if (fromBottom <= AT_BOTTOM_PX) {
        writeTabPlace(key, "spot", null);
        return;
      }
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!restoringRef.current && scrollRef.current === element) writeTabPlace(key, "spot", topMessage(element));
      });
    };
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [chatId, scrollRef]);

  return useCallback(() => {
    cleanupRef.current?.();
    const element = scrollRef.current;
    if (!chatId || !element) return;

    let following = true;
    // Back in a chat you had scrolled up in: hold that place instead of the bottom (same rules otherwise).
    const fromBottom = readTabPlace<number>(tabPlaceKey("chat", chatId), "fromBottom") ?? 0;
    // The message you were reading, put back at the same spot. The distance from the bottom alone landed on another
    // message (or the very top) when the chat came back with a different number of messages loaded or rows not
    // yet measured (QC Nov 28, panel 7 M2); it is only the fallback for a message that isn't on the page.
    const spot =
      fromBottom > 0 ? (readTabPlace<ReadingSpot | null>(tabPlaceKey("chat", chatId), "spot") ?? null) : null;
    restoringRef.current = fromBottom > 0;
    const atPlace = () => {
      const drift = spot ? spotDrift(element, spot) : null;
      if (drift !== null) return Math.abs(drift) <= 1;
      return Math.abs(element.scrollHeight - element.scrollTop - element.clientHeight - fromBottom) <= 1;
    };
    let lastTop = 0;
    let lastHeight = 0;
    // A move up and away from the bottom with no touch, wheel or key (find in page, a screen
    // reader) is the reader too, and the phone composer folds when they move up; following that
    // resize pulled them back down. Late layout moves scrollTop as well: a shrink clamps it, and
    // the scroll event can arrive after the content grew back. So a move counts only when the
    // content height is the same as at the previous scroll event or alignment.
    // ponytail: a reader's move is missed when a height change has not yet been seen by a scroll
    // event or a resize pass (the same frame, or a row mounted after opening); their next move stops
    // the follow. Check after the next ResizeObserver pass if that ever matters.
    const readerMovedUp = () => {
      const top = element.scrollTop;
      const height = element.scrollHeight;
      return top < lastTop && height === lastHeight && height - top - element.clientHeight > 150;
    };
    // Each alignment and scroll event leaves the baseline the next check compares against. A
    // selectionchange can run before the reader's scroll event, so the alignment checks first
    // instead of scrolling them back down.
    const align = () => {
      if (readerMovedUp()) {
        stop();
        return;
      }
      if (following && element.clientHeight > 0) {
        const drift = spot ? spotDrift(element, spot) : null;
        if (drift !== null) element.scrollTop += drift;
        else if (fromBottom > 0)
          element.scrollTop = Math.max(0, element.scrollHeight - element.clientHeight - fromBottom);
        else scrollToBottom("auto");
      }
      lastTop = element.scrollTop;
      lastHeight = element.scrollHeight;
    };
    const observer = new ResizeObserver(align);
    // Opening mounts the newest rows first and older ones just after (use-staged-transcript.ts):
    // follow the rows added while opening too.
    const rows = new MutationObserver((records) => {
      for (const record of records)
        for (const node of record.addedNodes) if (node instanceof Element) observer.observe(node);
      align();
    });
    const inputEvents = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    // Consistency audit P1/H15: in some themes the browser moves the view on its own once the opening
    // scroll is done (scroll anchoring while the theme's fonts and composer settle), leaving the newest
    // reply under the composer with nothing resized. Until the reader takes over, any scroll that
    // leaves the bottom goes back to it.
    let scrollFrame = 0;
    const onScroll = () => {
      if (readerMovedUp()) {
        stop();
        return;
      }
      lastTop = element.scrollTop;
      lastHeight = element.scrollHeight;
      if (!following || scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        if (fromBottom > 0 ? !atPlace() : element.scrollHeight - element.scrollTop - element.clientHeight > 1) align();
      });
    };
    const stop = () => {
      following = false;
      restoringRef.current = false;
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      element.removeEventListener("scroll", onScroll);
      observer.disconnect();
      rows.disconnect();
      for (const event of inputEvents) window.removeEventListener(event, stop, true);
      document.removeEventListener("selectionchange", align);
      cleanupRef.current = null;
    };
    cleanupRef.current = stop;
    // The scroll viewport has a fixed height; its message rows resize when
    // media and fonts finish loading. Also observe the viewport when hidden.
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    rows.observe(element, { childList: true });
    for (const event of inputEvents) window.addEventListener(event, stop, { capture: true, passive: true });
    document.addEventListener("selectionchange", align);
    element.addEventListener("scroll", onScroll, { passive: true });
    void document.fonts?.ready.then(align);
    align();
  }, [chatId, scrollRef, scrollToBottom]);
}
