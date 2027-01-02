/**
 * The sentence telling the model which chat messages its prompt sends word for word, so dated recaps
 * ("Messages #40–#55") can be placed against them. Advanced Memory's recall block and the Chat Summary
 * share it. Positions are one-based chat positions; a missing range or last user message reads "none". `ranges` names
 * each unbroken piece instead, for a history with messages missing in the middle.
 */
export function formatPresentMessageRangeSentence(range: {
  first?: number | null;
  last?: number | null;
  lastUser?: number | null;
  ranges?: ReadonlyArray<{ first: number; last: number }>;
}): string {
  const pieces = range.ranges?.length
    ? range.ranges
    : range.first && range.last
      ? [{ first: range.first, last: range.last }]
      : [];
  // One piece always reads as a range; of several, a lone message reads as itself.
  const span =
    pieces
      .map(({ first, last }) => (first === last && pieces.length > 1 ? `#${first}` : `#${first}–#${last}`))
      .join(", ") || "none";
  const lastUser = range.lastUser ? `#${range.lastUser}` : "none";
  return `Present message range in the context is: ${span}, with the last user message being ${lastUser}.`;
}
