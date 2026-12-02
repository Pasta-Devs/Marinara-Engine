import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";

/** Keep the opening position through late image/font/layout changes until the reader takes over. */
export function useChatOpeningScroll(
  chatId: string | null,
  scrollRef: RefObject<HTMLElement | null>,
  scrollToBottom: (behavior?: ScrollBehavior) => void,
) {
  const cleanupRef = useRef<(() => void) | null>(null);
  useLayoutEffect(() => () => cleanupRef.current?.(), [chatId]);

  return useCallback(() => {
    cleanupRef.current?.();
    const element = scrollRef.current;
    if (!chatId || !element) return;

    let following = true;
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
      if (following && element.clientHeight > 0) scrollToBottom("auto");
      lastTop = element.scrollTop;
      lastHeight = element.scrollHeight;
    };
    const onScroll = () => {
      if (readerMovedUp()) {
        stop();
        return;
      }
      lastTop = element.scrollTop;
      lastHeight = element.scrollHeight;
    };
    const observer = new ResizeObserver(align);
    const inputEvents = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    const stop = () => {
      following = false;
      observer.disconnect();
      for (const event of inputEvents) window.removeEventListener(event, stop, true);
      element.removeEventListener("scroll", onScroll);
      document.removeEventListener("selectionchange", align);
      cleanupRef.current = null;
    };
    cleanupRef.current = stop;
    // The scroll viewport has a fixed height; its message rows resize when
    // media and fonts finish loading. Also observe the viewport when hidden.
    // ponytail: opening rows are already mounted; later insertions use normal
    // message scrolling. Observe new rows here only if opening becomes incremental.
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    for (const event of inputEvents) window.addEventListener(event, stop, { capture: true, passive: true });
    element.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("selectionchange", align);
    align();
  }, [chatId, scrollRef, scrollToBottom]);
}
