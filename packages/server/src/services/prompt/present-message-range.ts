/**
 * The sentence telling the model which chat messages its prompt sends word for word, so dated recaps
 * ("Messages #40–#55") can be placed against them. Advanced Memory's recall block and the Chat Summary
 * share it. Positions are one-based chat positions; a missing range or last user message reads "none".
 */
export function formatPresentMessageRangeSentence(range: {
  first?: number | null;
  last?: number | null;
  lastUser?: number | null;
}): string {
  const span = range.first && range.last ? `#${range.first}–#${range.last}` : "none";
  const lastUser = range.lastUser ? `#${range.lastUser}` : "none";
  return `Present message range in the context is: ${span}, with the last user message being ${lastUser}.`;
}
