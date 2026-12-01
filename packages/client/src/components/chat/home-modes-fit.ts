type ModesRow = Pick<HTMLElement, "scrollWidth" | "clientWidth" | "children" | "setAttribute" | "removeAttribute">;

/**
 * Phone Home keeps Conversation / Roleplay / Game on one row. When a theme's font or the phone is too narrow for
 * icon + label, data-compact drops the icons; when even the labels alone are cut (Extra large text), data-wrap puts
 * the icons back and lets the pills wrap onto more rows, each name whole (QC panel 3 p7-04). Styles in
 * overhaul-mobile.css.
 */
export function fitHomeModesRow(row: ModesRow) {
  const clipped = () =>
    row.scrollWidth > row.clientWidth ||
    Array.from(row.children).some((pill) => {
      const label = pill.lastElementChild as HTMLElement | null;
      return !!label && label.scrollWidth > label.clientWidth;
    });
  row.removeAttribute("data-compact");
  row.removeAttribute("data-wrap");
  if (!clipped()) return;
  row.setAttribute("data-compact", "");
  if (!clipped()) return;
  row.removeAttribute("data-compact");
  row.setAttribute("data-wrap", "");
}
