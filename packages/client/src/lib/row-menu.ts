/** Open the row's context menu from a ⋯ button or a still long press. `useContextMenu` lets this through on touch. */
export function openRowMenu(row: Element) {
  const rect = row.getBoundingClientRect();
  const event = new MouseEvent("contextmenu", {
    bubbles: true,
    cancelable: true,
    clientX: rect.right - 8,
    clientY: rect.bottom - 8,
  });
  row.dispatchEvent(Object.assign(event, { mariRowMenu: true }));
}
