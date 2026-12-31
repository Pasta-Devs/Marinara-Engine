/** The first message drawn while an older page loads, and how far below the start of the transcript it is. */
export type TranscriptPlace = { row: Element; offset: number };

const offsetOf = (scroller: HTMLElement, row: Element) =>
  row.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;

/** Call it when the older page is asked for. */
export function markTranscriptPlace(scroller: HTMLElement): TranscriptPlace | null {
  // The browser's own scroll anchoring would move a reader below the top a second time.
  scroller.style.overflowAnchor = "none";
  const row = scroller.querySelector("[data-message-id]");
  return row && { row, offset: offsetOf(scroller, row) };
}

/**
 * Call it once the loading placeholders are drawn above the messages. A reader at the top sees them there and their
 * message moves down once: the older ones then take the placeholders' room. Further down, nothing moves.
 */
export function passTranscriptPlaceholders(
  scroller: HTMLElement,
  place: TranscriptPlace | null,
): TranscriptPlace | null {
  if (scroller.scrollTop > 0) keepTranscriptPlace(scroller, place);
  return markTranscriptPlace(scroller);
}

/**
 * Keeps the reader on their message after older ones landed above it. It follows a message instead of the page height:
 * the messages below it can change height while the page loads.
 */
export function keepTranscriptPlace(scroller: HTMLElement, place: TranscriptPlace | null): void {
  if (place?.row.isConnected) scroller.scrollTop += offsetOf(scroller, place.row) - place.offset;
  scroller.style.overflowAnchor = "";
}
