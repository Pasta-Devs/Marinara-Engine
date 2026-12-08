// Which toasts a page change leaves behind (components/overhaul/place-toasts.ts watches the page changes).
import type { ToastT, ToastToDismiss } from "sonner";

/** A toast this new when the page changes belongs to the new page. */
export const PAGE_TOAST_GRACE_MS = 1200;

type ToastEntry = ToastT | ToastToDismiss;

function isLive(entry: ToastEntry): entry is ToastT {
  return !("dismiss" in entry && entry.dismiss);
}

/** Which of `toasts` a page change dismisses, given when each was first seen. Pure, for the regression. */
export function toastsLeftBehind(toasts: ToastEntry[], firstSeen: Map<string | number, number>, now: number) {
  return toasts.filter(
    (entry): entry is ToastT =>
      isLive(entry) &&
      entry.type !== "loading" &&
      entry.duration !== Infinity &&
      entry.dismissible !== false &&
      now - (firstSeen.get(entry.id) ?? now) >= PAGE_TOAST_GRACE_MS,
  );
}
