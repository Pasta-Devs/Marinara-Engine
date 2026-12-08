// Where the tour card goes on a phone (QC panel 4 #41). The card used to sit centred, on top of the very rows its text
// names (the Library step covered Lorebooks…Connections while it talked about Connections). Now it takes the tallest
// free band of the screen between the rows it lights up, so every named control stays visible.

export interface TourBox {
  top: number;
  bottom: number;
}

export interface PhoneCardBand {
  top: number;
  /** The most height the card may take; it scrolls inside when its text needs more. */
  maxHeight: number;
}

/**
 * The tallest vertical band between `minTop` and `maxBottom` that no lit box overlaps, with `gap` kept clear around
 * each box. Boxes may overlap or come in any order.
 */
export function phoneTourCardBand(boxes: TourBox[], minTop: number, maxBottom: number, gap = 8): PhoneCardBand {
  const sorted = boxes
    .map((box) => ({ top: box.top - gap, bottom: box.bottom + gap }))
    .filter((box) => box.bottom > minTop && box.top < maxBottom)
    .sort((a, b) => a.top - b.top);
  let best: PhoneCardBand = { top: minTop, maxHeight: 0 };
  let cursor = minTop;
  for (const box of sorted) {
    if (box.top - cursor > best.maxHeight) best = { top: cursor, maxHeight: box.top - cursor };
    cursor = Math.max(cursor, box.bottom);
  }
  if (maxBottom - cursor > best.maxHeight) best = { top: cursor, maxHeight: maxBottom - cursor };
  return { top: Math.round(best.top), maxHeight: Math.max(0, Math.round(best.maxHeight)) };
}

/** A lit target taller than half the screen is a whole page: the phone tour lights only the rows its text names. */
export function isPageSizedTourTarget(height: number, viewportHeight: number): boolean {
  return height > viewportHeight * 0.5;
}

/**
 * The card's place once its text is known (QC panel 6, p1-15): a band too short for the text gives the card room up to
 * `maxShare` of the screen instead of scrolling it in a slit. It grows down first, over the bottom bar when there is
 * one (`screenBottom`, which the tour does not light), and only then reaches up over the rows above. `need` is the
 * card's full height (0 while unmeasured keeps the band).
 */
export function fitPhoneTourCard(
  band: PhoneCardBand,
  need: number,
  minTop: number,
  screenBottom: number,
  viewportHeight: number,
  maxShare = 0.6,
): PhoneCardBand {
  if (need <= band.maxHeight) return band;
  const maxHeight = Math.round(Math.min(need, Math.max(band.maxHeight, viewportHeight * maxShare), screenBottom - minTop));
  const top = Math.max(minTop, Math.min(band.top, screenBottom - maxHeight));
  return { top: Math.round(top), maxHeight };
}
