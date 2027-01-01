// The style sheets of the chat messages on screen. A preset can put the same large sheet into each reply, so the scope
// class comes from the text of the sheet and not from the message: equal sheets are cleaned once and are in the page once.
import { scopeChatMessageCss } from "./chat-message-css";

export type MessageStyleSheet = {
  /** The class of the elements that the sheet styles. */
  scopeClass: string;
  css: string;
};

/** Cleaned sheets to keep, in characters of author CSS. A sheet that streams in is a new one with every piece. */
const MAX_KEPT_TEXT = 2_000_000;
/** One map for each kind of cleaning. The oldest entry comes first. */
const kept = new Map<string, Map<string, MessageStyleSheet>>();
let keptText = 0;
let sheetCount = 0;

/** Clean the text of a message's `<style>` blocks. The same text gives the same sheet. */
export function messageStyleSheet(
  css: string,
  options: { remoteUrls: boolean; controls: boolean },
): MessageStyleSheet | null {
  if (!css) return null;
  const kind = `${options.remoteUrls} ${options.controls}`;
  let sheets = kept.get(kind);
  if (!sheets) kept.set(kind, (sheets = new Map()));
  let sheet = sheets.get(css);
  if (sheet) {
    sheets.delete(css);
  } else {
    // A number and not a hash of the text: a message could be written to have the hash of another one's sheet.
    sheetCount += 1;
    const scopeClass = `mari-message-css-${sheetCount}`;
    sheet = { scopeClass, css: scopeChatMessageCss(css, `.${scopeClass}`, options) };
    keptText += css.length;
  }
  sheets.set(css, sheet);
  for (const map of kept.values()) {
    for (const oldest of map.keys()) {
      if (keptText <= MAX_KEPT_TEXT || oldest === css) break;
      map.delete(oldest);
      keptText -= oldest.length;
    }
  }
  return sheet;
}

const shown = new WeakMap<Document, Map<MessageStyleSheet, { element: HTMLStyleElement; messages: number }>>();

/** Put a sheet into the page for one message. Returns what takes it out again, once no other message needs it. */
export function showMessageStyleSheet(doc: Document, sheet: MessageStyleSheet): () => void {
  let sheets = shown.get(doc);
  if (!sheets) shown.set(doc, (sheets = new Map()));
  let entry = sheets.get(sheet);
  if (!entry) {
    const element = doc.createElement("style");
    element.dataset.messageCss = sheet.scopeClass;
    element.textContent = sheet.css;
    // Behind the app's own sheets, also those that load later, so a rule of the author wins over an equally strong one.
    doc.body.append(element);
    sheets.set(sheet, (entry = { element, messages: 0 }));
  }
  entry.messages += 1;
  return () => {
    entry.messages -= 1;
    // A message that is written again leaves and comes back in one go. Without the wait, the page would read the sheet anew.
    queueMicrotask(() => {
      if (entry.messages > 0 || sheets.get(sheet) !== entry) return;
      entry.element.remove();
      sheets.delete(sheet);
    });
  };
}
