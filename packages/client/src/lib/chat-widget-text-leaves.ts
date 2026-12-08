// ──────────────────────────────────────────────
// Gradient text on text-only leaves, in the page only while it is used
//
// chat-widget-text-leaves.css finds text-only leaves with :not(:has(> *)). While such a rule is in the page, WebKit
// restyles everything under an element whenever any element is added to it, so each menu, tooltip or toast added to
// <body> restyled the whole page (100-120 ms on an iPad). The sheet is added only while something shows a text color:
// the app's own Chat widget style, or its preview in Settings.
// ──────────────────────────────────────────────
import css from "../styles/themes/chat-widget-text-leaves.css?inline";

let holders = 0;
let style: HTMLStyleElement | null = null;

/** Keeps the text-leaves sheet in the page until the returned release is called. */
export function holdChatWidgetTextLeaves(): () => void {
  holders += 1;
  if (!style) {
    style = document.createElement("style");
    style.dataset.chatWidgetTextLeaves = "";
    style.textContent = css;
    // After the main stylesheet, which declares the cascade layers this sheet adds to.
    document.head.appendChild(style);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holders -= 1;
    if (holders === 0) {
      style?.remove();
      style = null;
    }
  };
}
