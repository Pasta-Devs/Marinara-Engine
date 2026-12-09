// ──────────────────────────────────────────────
// UI overhaul: where focus goes when a new page opens
//
// Opening a chat from Search or with the tab keys left focus on <main> or on a button of the tab strip, and opening
// Settings or an editor left it on the button that opened it (QC panel 3 p6-05, p7-08, p6-12). Once the new page is
// on screen, focus moves into it when it was left outside the page or on nothing:
// - a chat or Professor Mari, opened from the keyboard: the message box. A key press means a keyboard is attached,
//   so on a tablet this raises no on-screen keyboard. Opened with a tap or a click, focus stays where it was.
// - any other page: its heading, so a screen reader announces the page and Tab goes on from its top.
// Focus a page put somewhere itself (a setup page's first field) is left alone.
// ──────────────────────────────────────────────
import { placeKey, placeTakesTyping, type Place } from "../../lib/navigation-keys";
import { useChatStore } from "../../stores/chat.store";
import { useOverhaulStore } from "../../stores/overhaul.store";
import { useUIStore } from "../../stores/ui.store";
import { historyPlaceNow } from "./place-history";

/** The last thing the user did: a key press, or a tap or click. */
let lastInput: "keyboard" | "pointer" = "pointer";

/** The page's own bars (the phone and tablet top bar sits inside <main>) are not the page. */
const PAGE_CHROME = '[data-mari-part="top-bar"], .ov-tabrow2-slot';

function visible(element: Element): boolean {
  return element.getClientRects().length > 0 && !element.closest("[inert], [aria-hidden='true']");
}

/** True when focus is on nothing, on <main> itself, or outside the page: a sidebar, the tab strip, the top bar. */
export function focusLeftBehind(active: Element | null, main: HTMLElement | null): boolean {
  if (!active || active === document.body || !active.isConnected || !main) return true;
  if (active === main) return true;
  if (!main.contains(active)) return true;
  // A heading holds focus only because the old page's button or message box went away with it (the rescue in
  // use-keep-focus-on-page.ts): switching to a chat tab by keyboard still lands in its message box (QC panel 4 #51).
  if (active.matches("h1, h2, [role='heading']")) return true;
  return !!active.closest(PAGE_CHROME);
}

function messageBox(main: HTMLElement): HTMLTextAreaElement | null {
  const setup = main.querySelector<HTMLElement>(".ov-setup:not([inert])");
  if (setup) return null;
  const candidates = [
    ...main.querySelectorAll<HTMLTextAreaElement>('[data-mari-part="composer"] textarea'),
    ...main.querySelectorAll<HTMLTextAreaElement>("textarea"),
  ];
  return candidates.find((box) => !box.disabled && !box.readOnly && !box.closest(PAGE_CHROME) && visible(box)) ?? null;
}

function pageHeading(main: HTMLElement): HTMLElement | null {
  return (
    Array.from(main.querySelectorAll<HTMLElement>("h1")).find(
      (heading) => !heading.closest(PAGE_CHROME) && (heading.classList.contains("sr-only") || visible(heading)),
    ) ?? null
  );
}

function land(place: Place, viaKeyboard: boolean): boolean {
  const main = document.getElementById("mari-main");
  if (!main || !focusLeftBehind(document.activeElement, main)) return true;
  if (placeTakesTyping(place)) {
    if (!viaKeyboard) return true;
    const box = messageBox(main);
    if (!box) return false;
    box.focus({ preventScroll: true });
    return true;
  }
  const heading = pageHeading(main);
  if (!heading) return false;
  if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
  heading.focus({ preventScroll: true });
  return true;
}

/** Starts moving focus into each page that opens. Returns the cleanup. */
export function watchPageFocus(): () => void {
  const onKey = (event: KeyboardEvent) => {
    // A modifier pressed alone (Shift before a click) says nothing about how the page was opened.
    if (!["Shift", "Control", "Alt", "Meta"].includes(event.key)) lastInput = "keyboard";
  };
  const onPointer = () => {
    lastInput = "pointer";
  };
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("pointerdown", onPointer, true);

  // The places Back steps through, Browse online among them: "Find characters" on Home opened it with focus left on
  // <body>, as the page under it (Home) was still the tab on screen (QC panel 7, p7-05).
  let shownKey = useOverhaulStore.getState().enabled ? placeKey(historyPlaceNow()) : null;
  let timer = 0;
  let queued = false;
  const check = () => {
    if (queued) return;
    queued = true;
    // One press can change several stores (close the editor, then open the chat): act where it settles.
    queueMicrotask(() => {
      queued = false;
      if (!useOverhaulStore.getState().enabled) return;
      const place = historyPlaceNow();
      const key = placeKey(place);
      if (key === shownKey) return;
      shownKey = key;
      const viaKeyboard = lastInput === "keyboard";
      window.clearTimeout(timer);
      let tries = 0;
      // Search hands focus back as it closes, and the page may still be loading: try for about a second.
      const attempt = () => {
        if (shownKey !== key) return;
        if (!land(place, viaKeyboard) && ++tries < 12) timer = window.setTimeout(attempt, 100);
      };
      timer = window.setTimeout(attempt, 80);
    });
  };
  const unsubscribers = [useUIStore.subscribe(check), useOverhaulStore.subscribe(check), useChatStore.subscribe(check)];
  return () => {
    window.clearTimeout(timer);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("pointerdown", onPointer, true);
    unsubscribers.forEach((unsubscribe) => unsubscribe());
  };
}
