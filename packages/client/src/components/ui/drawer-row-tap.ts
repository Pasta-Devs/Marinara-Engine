import type { MouseEvent as ReactMouseEvent } from "react";

/** A tap on an inline row's icon or name works the row's control (its picker opens, its switch flips). */
export function tapInlineRowControl(event: ReactMouseEvent<HTMLDivElement>) {
  const target = event.target as Element;
  if (target.closest(".ovm-cs-row__control")) return;
  const control = event.currentTarget.querySelector<HTMLElement>(
    ".ovm-cs-row__control :is(button, select, input, [role='combobox'], [role='switch']):not(:disabled)",
  );
  if (!control) return;
  control.focus({ preventScroll: true });
  if (control instanceof HTMLSelectElement) {
    try {
      control.showPicker();
    } catch {
      // Older browsers: focus is as far as a select goes.
    }
    return;
  }
  control.click();
}
