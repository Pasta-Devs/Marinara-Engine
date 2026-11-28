import { useEffect, type RefObject } from "react";

/**
 * Off-screen chat rows skip rendering at their last rendered height (content-visibility, globals.css). A row
 * that never rendered has only an estimate, and taking its own height later moved the rows below it. Linux
 * WebKit renders a row a frame after it scrolls into view, so taps and message jumps landed on the wrong row
 * (#9842). Each row renders in full until this marks it, once the browser has measured it.
 */
export function useChatRowsMeasured(scrollRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || typeof ResizeObserver === "undefined") return;
    const measured = new ResizeObserver((entries) => {
      for (const { target } of entries) {
        target.setAttribute("data-row-measured", "");
        measured.unobserve(target);
      }
    });
    const observeNewRows = () => {
      for (const row of scroller.querySelectorAll("[data-message-id]:not([data-row-measured])")) measured.observe(row);
    };
    // ponytail: every insertion in the transcript (a streamed token too) rescans it for unmeasured rows, a
    // selector over the mounted window. Watch only the row containers if that ever shows in a profile.
    const added = new MutationObserver(observeNewRows);
    added.observe(scroller, { childList: true, subtree: true });
    observeNewRows();
    return () => {
      added.disconnect();
      measured.disconnect();
    };
  }, [scrollRef]);
}
