/** The first message drawn when an older page was asked for, and how far below the start of the transcript it was. */
export type TranscriptPlace = { row: Element; offset: number };

const offsetOf = (scroller: HTMLElement, row: Element) =>
  row.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;

export function markTranscriptPlace(scroller: HTMLElement): TranscriptPlace | null {
  const row = scroller.querySelector("[data-message-id]");
  return row && { row, offset: offsetOf(scroller, row) };
}

/**
 * Keeps the reader on their message after older ones landed above it. It follows a message instead of the page height:
 * the messages below it can change height while the page loads.
 */
export function keepTranscriptPlace(scroller: HTMLElement, place: TranscriptPlace | null): void {
  if (place?.row.isConnected) scroller.scrollTop += offsetOf(scroller, place.row) - place.offset;
}
