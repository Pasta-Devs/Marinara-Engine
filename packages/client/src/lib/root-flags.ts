// ──────────────────────────────────────────────
// Root flags: page-wide states as attributes on <html>, in place of `:root:has(…)` / `body:has(…)` rules
//
// A `:has()` rule anchored on <html> or <body> makes the browser check the whole page again whenever an element
// that could match its argument is added or changed, and restyle the whole page if the answer may have changed.
// `body:has([data-chat-mode] [role="dialog"][aria-modal="true"])` did that for every element with a role (every
// switch, button and list in Chat settings): opening Chat settings restyled the whole page on each commit for
// seconds (panel #24). The component that knows the state sets an attribute here instead, and the rule reads it.
// ──────────────────────────────────────────────

/**
 * Flags that describe this document only. A popped-out window mirrors the page's <html> attributes
 * (DetachedWindow), and these must not follow: the old `:has()` rules looked at the popped-out document's own page.
 */
export const MAIN_DOCUMENT_ROOT_FLAGS = new Set([
  "data-mari-chat-modal-open",
  "data-mari-sheet-open",
  "data-ov-cs-docked",
  "data-ov-topbar-reveal",
  "data-ov-topbar-row-held",
]);

const holders = new Map<string, number>();

/** Sets `attribute` on <html> while at least one holder holds it. Returns the release. */
export function holdRootFlag(attribute: string): () => void {
  const count = (holders.get(attribute) ?? 0) + 1;
  holders.set(attribute, count);
  if (count === 1) document.documentElement.setAttribute(attribute, "");
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const left = (holders.get(attribute) ?? 1) - 1;
    if (left > 0) holders.set(attribute, left);
    else {
      holders.delete(attribute);
      document.documentElement.removeAttribute(attribute);
    }
  };
}

/** True while some holder holds `attribute` (for tests and checks). */
export function rootFlagHeld(attribute: string): boolean {
  return (holders.get(attribute) ?? 0) > 0;
}

const MODAL_DIALOG = '[role="dialog"][aria-modal="true"]';
const CHAT_MODAL_DIALOG = `[data-chat-mode] ${MODAL_DIALOG}`;
/** On a `.mari-window` that holds a modal dialog inside it (not the window itself). */
export const HOLDS_MODAL_ATTRIBUTE = "data-mari-holds-modal";

/**
 * Keeps `data-mari-chat-modal-open` on <html> while a modal dialog shows inside a chat (`[data-chat-mode]`), and
 * marks each `.mari-window` that holds a modal dialog with `data-mari-holds-modal`. globals.css hides the chat's
 * other windows and bubbles then, so the dialog's controls stay above them. The check runs once per batch of DOM
 * changes, before the page is painted, so the windows hide in the same frame the dialog shows.
 */
export function installChatModalFlag(root: Document = document): () => void {
  const html = root.documentElement;
  const held = new Set<Element>();
  const update = () => {
    if (root.querySelector(CHAT_MODAL_DIALOG)) html.setAttribute("data-mari-chat-modal-open", "");
    else html.removeAttribute("data-mari-chat-modal-open");
    const holding = new Set<Element>();
    for (const dialog of root.querySelectorAll(MODAL_DIALOG)) {
      let window = dialog.parentElement?.closest(".mari-window") ?? null;
      while (window) {
        holding.add(window);
        window = window.parentElement?.closest(".mari-window") ?? null;
      }
    }
    for (const window of held) if (!holding.has(window)) window.removeAttribute(HOLDS_MODAL_ATTRIBUTE);
    for (const window of holding) if (!held.has(window)) window.setAttribute(HOLDS_MODAL_ATTRIBUTE, "");
    held.clear();
    for (const window of holding) held.add(window);
  };
  const observer = new MutationObserver(update);
  observer.observe(html, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["role", "aria-modal", "data-chat-mode"],
  });
  update();
  return () => observer.disconnect();
}

const TOP_BAR_ROW_HELD = ".ov-tabrow2:hover, .ov-tabrow2 :focus-visible";
const TOP_BAR_REVEAL = [
  ".ov-topbar-hotzone:hover",
  ".ov-topbar.is-autohide:hover",
  ".ov-topbar.is-autohide :focus-visible",
  '.ov-topbar.is-autohide [aria-expanded="true"]:not([data-window-opener])',
  TOP_BAR_ROW_HELD,
].join(", ");

/**
 * Fullscreen top bar (overhaul.css, `data-ov-topbar-autohide`): keeps `data-ov-topbar-reveal` on <html> while the
 * pointer or keyboard focus is on the bar, its edge or a group's tab row, or one of the bar's menus is open, and
 * `data-ov-topbar-row-held` while the pointer or focus is on the tab row. These were `:root:has(…:hover, …)` rules,
 * which re-checked the whole page on every change to it. Checked once a frame after a pointer, focus or key event,
 * or a change to the bar.
 */
export function trackTopBarReveal(bar: Element | null): () => void {
  const html = document.documentElement;
  let frame = 0;
  const update = () => {
    frame = 0;
    html.toggleAttribute("data-ov-topbar-reveal", document.querySelector(TOP_BAR_REVEAL) !== null);
    html.toggleAttribute("data-ov-topbar-row-held", document.querySelector(TOP_BAR_ROW_HELD) !== null);
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  const events = ["pointerover", "pointerout", "focusin", "focusout", "keydown"] as const;
  for (const type of events) document.addEventListener(type, schedule, true);
  const observer = new MutationObserver(schedule);
  if (bar)
    observer.observe(bar, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-expanded", "class"],
    });
  update();
  return () => {
    for (const type of events) document.removeEventListener(type, schedule, true);
    observer.disconnect();
    if (frame) cancelAnimationFrame(frame);
    html.removeAttribute("data-ov-topbar-reveal");
    html.removeAttribute("data-ov-topbar-row-held");
  };
}
