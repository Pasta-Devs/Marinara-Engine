/**
 * The accent flash a jump lands on (Settings search, chips, and a button that opens a connection at one field).
 * Styles: `.ov-flash` in overhaul.css.
 */

/** How long the jumped-to block stays lit before it fades, and how long the fade takes (matches overhaul.css). */
const JUMP_HIGHLIGHT_HOLD_MS = 1600;
const JUMP_HIGHLIGHT_FADE_MS = 600;
const jumpHighlightTimers = new WeakMap<HTMLElement, number[]>();

/**
 * Lights the block a jump landed on in the accent colour, holds it, then fades it out. It only lights up once
 * the smooth scroll has settled, so the whole hold is spent where you can see it (before, most of the flash
 * played while the list was still moving). The lit state is a plain style, not an animation, so it also
 * shows with reduced motion, where every animation is cut to nothing; there it just switches off at the end.
 */
export function highlightJumpTarget(target: HTMLElement, scroller: HTMLElement) {
  for (const id of jumpHighlightTimers.get(target) ?? []) window.clearTimeout(id);
  target.classList.remove("ov-flash", "ov-flash--out");
  const timers: number[] = [];
  jumpHighlightTimers.set(target, timers);
  const light = () => {
    if (jumpHighlightTimers.get(target) !== timers) return;
    target.classList.remove("ov-flash--out");
    target.classList.add("ov-flash");
    timers.push(
      window.setTimeout(() => target.classList.add("ov-flash--out"), JUMP_HIGHLIGHT_HOLD_MS),
      window.setTimeout(
        () => target.classList.remove("ov-flash", "ov-flash--out"),
        JUMP_HIGHLIGHT_HOLD_MS + JUMP_HIGHLIGHT_FADE_MS + 50,
      ),
    );
  };
  // Wait for the scroll to stop: same position for a few frames, or 900ms at most.
  let last = scroller.scrollTop;
  let still = 0;
  const started = performance.now();
  const watch = () => {
    if (jumpHighlightTimers.get(target) !== timers) return;
    const now = scroller.scrollTop;
    still = Math.abs(now - last) < 0.5 ? still + 1 : 0;
    last = now;
    if (still >= 3 || performance.now() - started > 900) light();
    else window.requestAnimationFrame(watch);
  };
  window.requestAnimationFrame(watch);
}

/** The nearest ancestor that really scrolls, else the page. */
export function scrollingAncestorOf(target: HTMLElement): HTMLElement {
  for (let el = target.parentElement; el; el = el.parentElement) {
    const overflow = getComputedStyle(el).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && el.scrollHeight > el.clientHeight + 1) return el;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

const FOCUSABLE =
  'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [role="switch"], [tabindex]:not([tabindex="-1"])';

/** A setting's value control, as opposed to the buttons around it. */
const CONTROL =
  'input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [role="switch"], [role="combobox"], [role="slider"], [role="radio"][aria-checked="true"]';
/** The "?" beside a setting's label (components/ui/HelpTooltip.tsx). */
const HELP_BUTTON = "[data-help-button]";

/**
 * Puts the keyboard on what a jump landed on: its own control, else the first control inside it, else the block
 * itself (QC panel 3 p6-08: Settings search left focus on the page title). Not when the user already moved on to
 * something else inside the page.
 */
export function focusJumpTarget(target: HTMLElement) {
  // The setting's own control first: a row's "?" help button comes before it in the DOM, and focusing it opened the
  // help instead, so Enter never reached the dropdown (QC panel 6, p7-14).
  const control = target.matches(FOCUSABLE)
    ? target
    : (target.querySelector<HTMLElement>(CONTROL) ??
      Array.from(target.querySelectorAll<HTMLElement>(FOCUSABLE)).find((el) => !el.matches(HELP_BUTTON)) ??
      null);
  if (control) {
    control.focus({ preventScroll: true });
    return;
  }
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}
