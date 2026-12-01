// ──────────────────────────────────────────────
// Chat keys: move between messages, regenerate the last reply (QC panel 3 p6-06)
//
// With focus on a message or one of its buttons (not while typing), ↑ and ↓ move to the previous or next message,
// and Home and End to the first and the latest one loaded. Alt+R (⌥R on a Mac) regenerates the last reply; on a Mac it
// waits until you leave a text box, since ⌥R types "®" there.
// Listed in Settings › Shortcuts (keyboard-shortcuts.ts).
// ──────────────────────────────────────────────
import { isTypingTarget } from "./keyboard-shortcuts";
import { scrollBehavior } from "./reduced-motion";

type KeyLike = Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey"> & { code?: string };

export type MessageStep = -1 | 1 | "first" | "last";

/** ↑ ↓ Home End with no modifier: which way the focus moves between messages. */
export function messageKeyStep(event: KeyLike): MessageStep | null {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  if (event.key === "ArrowUp") return -1;
  if (event.key === "ArrowDown") return 1;
  if (event.key === "Home") return "first";
  if (event.key === "End") return "last";
  return null;
}

/** Alt+R, read from the key's position (Option+R types "®" on a Mac). */
export function isRegenerateKey(event: KeyLike): boolean {
  return event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.code === "KeyR";
}

/** The index a step lands on in a list of `count` messages, or null when it would leave the list. */
export function messageStepTarget(count: number, index: number, step: MessageStep): number | null {
  if (count === 0) return null;
  if (step === "first") return 0;
  if (step === "last") return count - 1;
  const next = index + step;
  return next >= 0 && next < count ? next : null;
}

/** Controls that use the arrow keys themselves: their own keys win. */
const OWN_ARROWS =
  '[role="menu"], [role="menuitem"], [role="listbox"], [role="slider"], [role="radiogroup"], [role="tablist"], [role="tree"], select, input, details[open]';

/** A message's own element: the outermost one carrying its id. */
function messageRoots(scroller: Element): HTMLElement[] {
  return Array.from(scroller.querySelectorAll<HTMLElement>("[data-message-id]")).filter(
    (element) => !element.parentElement?.closest("[data-message-id]") && element.getClientRects().length > 0,
  );
}

/**
 * Moves focus from the message holding `target` to another one. Returns true when it moved, so the caller can
 * stop the key from scrolling the page as well.
 */
export function moveMessageFocus(target: EventTarget | null, step: MessageStep): boolean {
  if (!(target instanceof HTMLElement) || isTypingTarget(target) || target.closest(OWN_ARROWS)) return false;
  const current = target.closest<HTMLElement>("[data-message-id]");
  const scroller = target.closest("[data-chat-scroll]");
  if (!current || !scroller) return false;
  const roots = messageRoots(scroller);
  const index = roots.findIndex((root) => root === current || root.contains(current));
  const next = messageStepTarget(roots.length, index, step);
  if (next === null || next === index) return next === index;
  const root = roots[next]!;
  if (!root.hasAttribute("tabindex")) root.setAttribute("tabindex", "-1");
  root.focus({ preventScroll: true });
  root.scrollIntoView({ block: "nearest", behavior: scrollBehavior() });
  return true;
}
