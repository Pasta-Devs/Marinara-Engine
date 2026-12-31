/** The first message drawn while an older page loads, and how far below the start of the transcript it is. */
export type TranscriptPlace = { row: Element; offset: number };

const offsetOf = (scroller: HTMLElement, row: Element) =>
  row.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;

/** Call it when the older page is asked for, and again once the loading placeholders are drawn. */
export function markTranscriptPlace(scroller: HTMLElement): TranscriptPlace | null {
  // The browser's own scroll anchoring would move a reader below the top a second time.
  scroller.style.overflowAnchor = "none";
  const row = scroller.querySelector("[data-message-id]");
  return row && { row, offset: offsetOf(scroller, row) };
}

/**
 * Keeps the reader on their message after older ones landed above it. It follows a message instead of the page height:
 * the messages below it can change height while the page loads.
 */
export function keepTranscriptPlace(scroller: HTMLElement, place: TranscriptPlace | null): void {
  if (place?.row.isConnected) scroller.scrollTop += offsetOf(scroller, place.row) - place.offset;
  scroller.style.overflowAnchor = "";
}
