/**
 * Numbers for a picture sharp draws from SVG, as seven-segment rectangles instead of SVG text. Text needs a font, and
 * in Docker and the Linux desktop app sharp has none, so text comes out empty there.
 */
export type SegmentDigitStyle = {
  width: number;
  height: number;
  stroke: number;
  /** Space between two digits. */
  gap: number;
  color: string;
};

/** Seven-segment digits: a top, b top right, c bottom right, d bottom, e bottom left, f top left, g middle. */
const DIGIT_SEGMENTS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
};

function digitRects(digit: string, left: number, y: number, style: SegmentDigitStyle): string {
  const { width: w, height: h, stroke: t } = style;
  // A "1" is only its right-hand segments; centre them so "1" doesn't read as sitting off to one side.
  const x = digit === "1" ? left - Math.round((w - t) / 2) : left;
  // The upper and lower sides both end at the middle bar's edges, so none sticks out past it on a small digit.
  const middle = Math.round((h - t) / 2);
  const segments: Record<string, [number, number, number, number]> = {
    a: [x, y, w, t],
    b: [x + w - t, y, t, middle + t],
    c: [x + w - t, y + middle, t, h - middle],
    d: [x, y + h - t, w, t],
    e: [x, y + middle, t, h - middle],
    f: [x, y, t, middle + t],
    g: [x, y + middle, w, t],
  };
  return [...(DIGIT_SEGMENTS[digit] ?? "")]
    .map((segment) => {
      const [rx, ry, rw, rh] = segments[segment]!;
      return `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}"/>`;
    })
    .join("");
}

export function segmentNumberWidth(value: number, style: SegmentDigitStyle): number {
  const digits = String(value).length;
  return digits * style.width + (digits - 1) * style.gap;
}

/** SVG shapes for a whole number whose top left corner is at `left`, `top`. */
export function segmentNumber(value: number, left: number, top: number, style: SegmentDigitStyle): string {
  const rects = [...String(value)].map((digit, i) =>
    digitRects(digit, left + i * (style.width + style.gap), top, style),
  );
  return `<g fill="${style.color}" stroke="none">${rects.join("")}</g>`;
}
