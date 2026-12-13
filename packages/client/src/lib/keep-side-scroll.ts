/**
 * The chat's frames clip their overflow but can still be scrolled by script: focusing or scrolling something into
 * view in the closed dock pane left the chat 30 px to the left, cut off until a reload (QC panel 8, V-56). They never
 * scroll sideways on purpose, so a sideways scroll of the frame itself is undone at once. For an onScroll handler.
 */
export function keepSideScrollAtZero(event: {
  currentTarget: { scrollLeft: number };
  target: unknown;
}): void {
  if (event.currentTarget !== event.target) return;
  if (event.currentTarget.scrollLeft !== 0) event.currentTarget.scrollLeft = 0;
}
