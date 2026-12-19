export type ProfessorMariTranscriptScrollContainer = {
  clientHeight: number;
  scrollHeight: number;
  scrollTop: number;
};

/** Keep streaming output pinned only while the reader remains near the newest message. */
export function isProfessorMariTranscriptNearBottom(container: ProfessorMariTranscriptScrollContainer, threshold = 72) {
  return container.scrollHeight - container.clientHeight - container.scrollTop <= threshold;
}

/** Align a mounted Professor Mari transcript with its newest message. */
export function scrollProfessorMariTranscriptToBottom(container: ProfessorMariTranscriptScrollContainer) {
  container.scrollTop = container.scrollHeight;
}

/** Where a transcript block's content ends: a turn that reserves the view's height (M4) ends where its last line does. */
function contentBottom(element: Element): number | null {
  const box = element.getBoundingClientRect();
  if (box.height === 0) return null;
  if (!(element as HTMLElement).style?.minHeight) return box.bottom;
  let bottom: number | null = null;
  for (const child of Array.from(element.children)) {
    const childBottom = contentBottom(child);
    if (childBottom !== null) bottom = Math.max(bottom ?? childBottom, childBottom);
  }
  return bottom ?? box.top;
}

/**
 * Whether the newest line sits below the visible part of the transcript, so "Jump to the latest message" has
 * somewhere to go (QC panel 3 #5: the arrow showed with her whole reply on screen and nothing to scroll). The empty
 * height a send reserves under her reply is not content, and the transcript's own bottom padding is not view.
 */
export function isNewestContentBelowFold(scroller: HTMLElement, stack: HTMLElement, tolerance = 4): boolean {
  if (scroller.clientHeight === 0) return false;
  if (scroller.scrollHeight - scroller.clientHeight <= 1) return false;
  let bottom: number | null = null;
  for (let child = stack.lastElementChild; child && bottom === null; child = child.previousElementSibling) {
    bottom = contentBottom(child);
  }
  // Nothing laid out to measure: the scroll position alone says whether the bottom is out of view.
  if (bottom === null || typeof scroller.getBoundingClientRect !== "function") {
    return !isProfessorMariTranscriptNearBottom(scroller);
  }
  const view = scroller.getBoundingClientRect();
  const padding =
    typeof getComputedStyle === "function" ? Number.parseFloat(getComputedStyle(scroller).paddingBottom) || 0 : 0;
  return bottom > view.bottom - padding + tolerance;
}

/**
 * #9115: pin a newly opened transcript to its newest line until its height holds still. Older turns off
 * screen have only an estimated height (content-visibility), and the ones the bottom brings into view take
 * their real height a frame or more later, pushing the newest line down again, and her window animates its
 * height for a few hundred milliseconds as it opens - so both the content height and the viewport height
 * move after the first pin, and only a geometry that holds still ends the loop. It stops as soon as the
 * transcript moves without it (the reader scrolling), so it never pulls a reader back. #9991: it also stops
 * when the reader opens a disclosure in her reply (her steps, her reasoning, "Why", "Show all"): that grows
 * the transcript without moving it, so only the click shows it was the reader, and the opened panel stays
 * where they opened it, as followTranscriptGrowth keeps it after the landing. A hidden transcript (no height
 * yet) waits for one. Returns the cancel.
 */
export function landProfessorMariTranscript(
  node: HTMLElement,
  schedule: (frame: () => void) => number,
  cancel: (handle: number) => void,
  onPinned?: () => void,
  frames = 120,
  stableFrames = 6,
): () => void {
  let handle: number | null = null;
  let geometry = "";
  let stable = 0;
  // The card's opening position is not a scroll the reader made: the bottom test applies only after a pin.
  let pinned = false;
  let pinnedTop = node.scrollTop;
  let moved = false;
  let used = 0;
  const noteReaderClick = (event: Event) => {
    if (node.contains((event.target as Element).closest("summary, [aria-expanded]"))) moved = true;
  };
  node.addEventListener("click", noteReaderClick, true);
  const end = () => node.removeEventListener("click", noteReaderClick, true);
  const land = () => {
    handle = null;
    if (moved || used++ > frames) return end();
    if (node.clientHeight > 0) {
      // A transcript the reader has scrolled up from leaves its newest line below the fold. Growth below
      // that line leaves the position alone (the pin moves it back itself), and a viewport that grows lets
      // the browser clamp the position down to the new bottom - neither is the reader, so the test is
      // "is the newest line still on screen", not "is the position where I left it" (#9115, Dottore MEDIUM).
      // Where the last pin left the transcript, or the bottom it clamped to when the viewport grew - any
      // other position is the reader.
      if (pinned) moved = node.scrollTop !== pinnedTop && node.scrollTop !== node.scrollHeight - node.clientHeight;
      if (moved) return end();
      const next = `${node.scrollHeight}:${node.clientHeight}`;
      if (next === geometry && ++stable >= stableFrames) return end();
      if (next !== geometry) stable = 0;
      geometry = next;
      scrollProfessorMariTranscriptToBottom(node);
      pinned = true;
      pinnedTop = node.scrollTop;
      onPinned?.();
    }
    handle = schedule(land);
  };
  handle = schedule(land);
  return () => {
    if (handle !== null) cancel(handle);
    handle = null;
    moved = true;
    end();
  };
}

/**
 * While the reader follows the newest output, keep the transcript pinned to the bottom on every size
 * change of its content, not only when state changes. Content that grows smoothly (Mari's live reply
 * animates its height) then pushes the older lines up smoothly too, instead of sliding out of view.
 * `onGrown` reports whether newer output now sits below the fold of a reader who is not following.
 * Returns `stop`, the cleanup, and `unpin`, which a send calls when it stops following.
 */
export function followTranscriptGrowth(
  scroller: HTMLElement,
  stack: HTMLElement,
  isFollowing: () => boolean,
  onGrown?: (newerBelow: boolean) => void,
): { stop: () => void; unpin: () => void } {
  // A hidden window has no height and loses its scroll position, so the first layout after she is shown
  // pins to the newest line for a reader who was following, whatever position the hidden scroll left.
  let shown = scroller.clientHeight > 0;
  let height = scroller.scrollHeight;
  // The reasoning and steps mount their bodies on toggle, sometimes several frames after the click.
  // Wait for that panel to grow so a picture loading elsewhere in the meantime still follows.
  let disclosure: { control: Element; panel: HTMLElement; height: number } | null = null;
  const clearDisclosure = () => {
    if (disclosure) observer.unobserve(disclosure.panel);
    disclosure = null;
  };
  const noteReaderClick = (event: Event) => {
    const control = (event.target as Element).closest("summary, [aria-expanded]");
    const panel = control?.parentElement;
    if (!control || !panel || panel === stack || !stack.contains(control)) return;
    clearDisclosure();
    disclosure = { control, panel, height: panel.offsetHeight };
    observer.observe(panel);
  };
  stack.addEventListener("click", noteReaderClick, true);
  // The scroll event of a pin arrives a frame later. When a second picture grew in between, the scroll handler
  // finds the reader far from the new bottom and clears "following". A transcript still where the last pin left
  // it has not been moved by the reader, as in landProfessorMariTranscript. Any scroll to another position (the
  // reader, her landing, a send) ends that, whenever its event comes. A send stops following on purpose and calls
  // `unpin`: in an empty chat its question stays at the top, where the pin on Enter left it, so nothing scrolls.
  // #9842: nor has one whose newest turn is still where the pin left it in the view, within a few pixels. When older
  // turns above the view take their real height, the browser's scroll anchoring moves the position with them to keep
  // the view still, rounding each move to a whole pixel. A reader's scroll moves both the position and the turn.
  let pin: { top: number; newest: number } | null = null;
  const newestInView = () => {
    const newest = stack.lastElementChild;
    return newest ? newest.getBoundingClientRect().top - scroller.getBoundingClientRect().top : -scroller.scrollTop;
  };
  const atPin = () => pin !== null && (scroller.scrollTop === pin.top || Math.abs(newestInView() - pin.newest) <= 4);
  const notePinLeft = () => {
    if (!atPin()) pin = null;
  };
  scroller.addEventListener("scroll", notePinLeft, { passive: true });
  const observer = new ResizeObserver((entries) => {
    let readerOpened = false;
    if (disclosure) {
      const { control, panel, height: before } = disclosure;
      if (!stack.contains(control) || !control.matches('details[open] > summary, [aria-expanded="true"]')) {
        clearDisclosure();
      } else if (panel.offsetHeight > before) {
        readerOpened = true;
        clearDisclosure();
      }
      // The newest turn can absorb the expansion in its reserved height. Consume the click now
      // but leave the pin alone until the stack itself changes size.
      if (!entries.some((entry) => entry.target === stack)) return;
    }
    const revealed = !shown && scroller.clientHeight > 0;
    shown = scroller.clientHeight > 0;
    const stillPinned = atPin();
    const following = isFollowing() || stillPinned;
    // #9821: a picture in one of her replies loads after she landed and grows the transcript by its whole
    // height at once, so the reader is never "near the bottom" of the new height. Where they were is measured
    // against the height before this growth, at the live scroll position, so a reader who scrolled away still
    // stays where they are. A reader still at the last pin was at the bottom, wherever anchoring moved the position.
    const wasNearBottom =
      stillPinned ||
      isProfessorMariTranscriptNearBottom({
        clientHeight: scroller.clientHeight,
        scrollHeight: height,
        scrollTop: scroller.scrollTop,
      });
    height = scroller.scrollHeight;
    const { scrollTo } = transcriptScrollAction({
      event: "grow",
      nearBottom: revealed || (wasNearBottom && !readerOpened) || isProfessorMariTranscriptNearBottom(scroller),
      following,
    });
    if (scrollTo === "bottom") {
      scrollProfessorMariTranscriptToBottom(scroller);
      pin = { top: scroller.scrollTop, newest: newestInView() };
    } else if (readerOpened && wasNearBottom) {
      // The growth below fires no scroll event, so the pin would still match the position and the next picture
      // would scroll the disclosure they opened away. They read it from here: the pin no longer marks the bottom.
      pin = null;
    }
    // Output that grew past the fold while the reader is not following gets the jump arrow,
    // not only after they scroll by hand - otherwise her answer can end hidden under the composer.
    // It reports both ways, so an arrow raised while her reply grew past the fold goes away once nothing is below it
    // (the reply ended inside the view, the reserved height went), not only when the reader scrolls (QC panel 3 #5).
    onGrown?.(!following && isNewestContentBelowFold(scroller, stack));
  });
  observer.observe(stack);
  return {
    stop: () => {
      observer.disconnect();
      stack.removeEventListener("click", noteReaderClick, true);
      scroller.removeEventListener("scroll", notePinLeft);
    },
    unpin: () => {
      pin = null;
    },
  };
}

export type ProfessorMariTranscriptScrollEvent = "send" | "grow" | "complete" | "user-scroll";

export interface ProfessorMariTranscriptScrollInput {
  event: ProfessorMariTranscriptScrollEvent;
  /** Is the reader currently within the near-bottom threshold? */
  nearBottom: boolean;
  /** Was the reader following the newest output before this event? */
  following: boolean;
  /** "user-scroll": did the position move down since the previous scroll event? */
  movedDown?: boolean;
}

export interface ProfessorMariTranscriptScrollDecision {
  /** Where to move the scroll position, or `null` to leave it alone. */
  scrollTo: "top" | "bottom" | null;
  /** The follow state to carry forward after this event. */
  following: boolean;
}

/**
 * On send, the question goes to the top once; afterwards the transcript follows new output only
 * while the reader is at the bottom; completion never moves the scroll position on its own (the
 * reload that lands the reply must apply in the same frame the live timeline clears, see
 * `HomeProfessorMariChat`'s `refreshAfterWorkspaceRun`, so there is nothing left for "complete" to fix).
 */
export function transcriptScrollAction({
  event,
  nearBottom,
  following,
  movedDown = false,
}: ProfessorMariTranscriptScrollInput): ProfessorMariTranscriptScrollDecision {
  switch (event) {
    case "send":
      return { scrollTo: "top", following: false };
    case "grow":
      // nearBottom is measured fresh off the live DOM, not the (event-driven, so possibly one frame
      // stale) following flag: a reader who has just scrolled away must never get pulled back because
      // growth raced ahead of the browser's own "scroll" event.
      return { scrollTo: following && nearBottom ? "bottom" : null, following };
    case "complete":
      return { scrollTo: null, following };
    case "user-scroll":
      // #9842: a reader leaves the newest line by scrolling up. When a picture above the view and one below it load
      // in the same frame, the browser's scroll anchoring moves the position down by the first and the second
      // leaves the reader short of the new bottom until the follow pins them, which runs after this event.
      return { scrollTo: null, following: nearBottom || (following && movedDown) };
  }
}
