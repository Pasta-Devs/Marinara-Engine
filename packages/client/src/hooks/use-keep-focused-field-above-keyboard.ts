import { useEffect, type RefObject } from "react";
import {
  CHAT_VISUAL_VIEWPORT_CHANGE_EVENT,
  type ChatVisualViewportChangeDetail,
} from "./use-visual-viewport-chat-bottom";

/** Space kept between the field and the edge of what is visible. */
const REVEAL_MARGIN = 8;

function acceptsText(element: Element | null): element is HTMLElement {
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement) {
    return !["button", "checkbox", "color", "file", "hidden", "radio", "range", "reset", "submit"].includes(
      element.type,
    );
  }
  return element instanceof HTMLElement && element.isContentEditable;
}

/** Styles that decide where a textarea's text wraps and where its lines sit. */
const MIRRORED_STYLES = [
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "font-family",
  "font-size",
  "font-stretch",
  "font-style",
  "font-variant",
  "font-weight",
  "line-height",
  "letter-spacing",
  "word-spacing",
  "text-indent",
  "text-transform",
  "tab-size",
  "white-space",
  "overflow-wrap",
  "word-break",
];

/** Where a textarea's caret line is on screen, measured in an offscreen copy of its text. */
function textareaCaretLine(field: HTMLTextAreaElement): { top: number; bottom: number } {
  const css = getComputedStyle(field);
  const mirror = document.createElement("div");
  for (const name of MIRRORED_STYLES) mirror.style.setProperty(name, css.getPropertyValue(name));
  Object.assign(mirror.style, {
    position: "absolute",
    top: "0",
    left: "-9999px",
    visibility: "hidden",
    boxSizing: "border-box",
    width: `${field.clientWidth}px`, // without the field's border and scrollbar
  });
  const focus = field.selectionDirection === "backward" ? field.selectionStart : field.selectionEnd;
  mirror.textContent = field.value.slice(0, focus);
  // The marker holds the rest of the text, so the copy wraps the caret's line exactly where the field does.
  const marker = mirror.appendChild(document.createElement("span"));
  marker.textContent = field.value.slice(focus) || "\u200b";
  document.body.append(mirror);
  const offset = marker.offsetTop;
  mirror.remove();
  const top = field.getBoundingClientRect().top + field.clientTop + offset - field.scrollTop;
  return { top, bottom: top + (parseFloat(css.lineHeight) || parseFloat(css.fontSize) * 1.2) };
}

/** Where a contenteditable's caret (the selection's focus end) is on screen, or null without one in the field. */
function editableCaretLine(field: HTMLElement): DOMRect | null {
  const selection = window.getSelection();
  let node = selection?.focusNode;
  let offset = selection?.focusOffset ?? 0;
  if (!node || !field.contains(node)) return null;
  // A caret between elements (an empty line, the start of a block, after a <br>) measures 0 x 0 in Chromium
  // and WebKit, so measure it at the start of the node after it, or the end of the last one.
  while (node instanceof Element && node.hasChildNodes()) {
    const next: ChildNode | undefined = node.childNodes[offset];
    node = next ?? node.lastChild!;
    offset = next ? 0 : node instanceof Text ? node.length : node.childNodes.length;
  }
  const caret = document.createRange();
  caret.setStart(node, offset);
  const rects = [caret.getBoundingClientRect(), ...caret.getClientRects()];
  // Chromium measures a caret on an empty pre-wrap line (just after a "\n") as 0 x 0: measure the character after it.
  if (node instanceof Text && offset < node.length) {
    caret.setEnd(node, offset + 1);
    rects.push(caret.getBoundingClientRect());
  }
  const rect = rects.find((candidate) => candidate.height > 0);
  if (rect) return rect;
  // A <br> or an empty element has no text to measure: take its own box, never the whole field.
  const element = node instanceof Element ? node : node.parentElement;
  return element && element !== field ? element.getBoundingClientRect() : null;
}

/** The caret line from the top of a multi-line field, inside the field's own box, or null when it cannot be measured. */
function caretLineInField(field: HTMLElement): { top: number; bottom: number } | null {
  if (field instanceof HTMLInputElement) return null;
  try {
    const line = field instanceof HTMLTextAreaElement ? textareaCaretLine(field) : editableCaretLine(field);
    if (!line || !Number.isFinite(line.top) || !Number.isFinite(line.bottom)) return null;
    const box = field.getBoundingClientRect();
    const inside = (y: number) => Math.min(Math.max(y - box.top, 0), box.height);
    return { top: inside(line.top), bottom: inside(line.bottom) };
  } catch {
    return null;
  }
}

/**
 * Scroll the scroll areas between `field` and `root` (never the page) so the field sits in
 * the part of the screen the keyboard leaves visible, moving each area as little as it can.
 * A field that fits shows whole. A taller one keeps its caret line in view and does not move
 * while that line shows. One whose caret cannot be measured (a contenteditable without the
 * selection in it) shows from its top while the caret is at its start or it reaches past
 * both edges, otherwise from its nearer edge.
 */
function revealFieldAboveKeyboard(field: HTMLElement, root: HTMLElement): void {
  const viewport = window.visualViewport;
  const screenTop = viewport?.offsetTop ?? 0;
  const screenBottom = screenTop + (viewport?.height ?? window.innerHeight);
  const caretAtStart = "selectionStart" in field && field.selectionStart === 0;
  // Measured at most once, for a field that does not fit: the line moves with the field as the areas around it scroll.
  let caret: ReturnType<typeof caretLineInField> | undefined;
  for (let area = field.parentElement; area && root.contains(area); area = area.parentElement) {
    if (area.scrollHeight <= area.clientHeight || !/auto|scroll/.test(getComputedStyle(area).overflowY)) continue;
    const frame = area.getBoundingClientRect();
    const top = Math.max(frame.top + area.clientTop, screenTop) + REVEAL_MARGIN;
    const bottom = Math.min(frame.top + area.clientTop + area.clientHeight, screenBottom) - REVEAL_MARGIN;
    const box = field.getBoundingClientRect();
    const above = box.top < top;
    const below = box.bottom > bottom;
    if (!above && !below) continue; // already in view
    // Like scrollIntoView "nearest": a field that fits shows whole.
    if (box.height <= bottom - top) {
      area.scrollTop += above ? box.top - top : box.bottom - bottom;
      continue;
    }
    if (caret === undefined) caret = caretLineInField(field);
    if (caret) {
      const lineTop = box.top + caret.top;
      const lineBottom = box.top + caret.bottom;
      if (lineTop < top) area.scrollTop += lineTop - top;
      else if (lineBottom > bottom) area.scrollTop += lineBottom - bottom;
    } else {
      area.scrollTop += below || caretAtStart ? box.top - top : box.bottom - bottom;
    }
  }
}

/**
 * Keep the text field being edited inside `rootRef` (a panel, dialog or window) visible when the
 * on-screen keyboard opens or grows and shrinks the space around it. Scrolling the panel
 * yourself afterwards is left alone.
 */
export function useKeepFocusedFieldAboveKeyboard(rootRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    let revealedField: Element | null = null;
    let revealedHeight = Number.POSITIVE_INFINITY;
    let frame = 0;
    let settleFrame = 0;
    const forget = () => {
      revealedField = null;
      revealedHeight = Number.POSITIVE_INFINITY;
    };

    const handleViewportChange = (event: Event) => {
      const detail = (event as CustomEvent<ChatVisualViewportChangeDetail>).detail;
      const field = document.activeElement;
      const panel = rootRef.current;
      if (!detail?.keyboardOpen || !acceptsText(field) || !panel?.contains(field)) {
        forget();
        return;
      }
      if (field === revealedField && detail.height >= revealedHeight) return;
      revealedField = field;
      revealedHeight = detail.height;
      const reveal = () => {
        const root = rootRef.current;
        if (root && document.activeElement === field) revealFieldAboveKeyboard(field, root);
      };
      cancelAnimationFrame(frame);
      cancelAnimationFrame(settleFrame);
      // Let the panel take its keyboard size first, then check again once layout settles.
      frame = requestAnimationFrame(() => {
        reveal();
        settleFrame = requestAnimationFrame(reveal);
      });
    };

    window.addEventListener(CHAT_VISUAL_VIEWPORT_CHANGE_EVENT, handleViewportChange);
    // A turned phone lays everything out anew, with the keyboard still up.
    window.addEventListener("orientationchange", forget);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(settleFrame);
      window.removeEventListener("orientationchange", forget);
      window.removeEventListener(CHAT_VISUAL_VIEWPORT_CHANGE_EVENT, handleViewportChange);
    };
  }, [rootRef]);
}

/** Fields with their own keyboard handling: the chat transcript and composer (useKeepLatestChatMessageVisible)
 *  and Prof Mari's sheet, which rides above the keyboard by CSS. */
const OWN_KEYBOARD_HANDLING = '[data-chat-scroll], [data-chat-composer], [data-component="GlobalOmnibar"]';

function keyboardIsOpen(): boolean {
  return document.documentElement.hasAttribute("data-mari-software-keyboard-open");
}

/** Scroll the areas around a growing field so its last line (where the caret is while typing at the end) stays visible. */
function revealFieldEndAboveKeyboard(field: HTMLElement): void {
  const viewport = window.visualViewport;
  const screenBottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight) - REVEAL_MARGIN;
  for (let area = field.parentElement; area && area !== document.body; area = area.parentElement) {
    if (area.scrollHeight <= area.clientHeight || !/auto|scroll/.test(getComputedStyle(area).overflowY)) continue;
    const frame = area.getBoundingClientRect();
    const bottom =
      Math.min(frame.top + area.clientTop + area.clientHeight, screenBottom + REVEAL_MARGIN) - REVEAL_MARGIN;
    const box = field.getBoundingClientRect();
    if (box.bottom > bottom) area.scrollTop += box.bottom - bottom;
  }
}

/**
 * The same, app-wide: any text field in a scrolling page, panel or dialog (the card, persona and
 * lorebook editors among them) stays visible when the keyboard opens, when the next field is tapped
 * while it is open, and while a long text grows past the keyboard line.
 */
export function useKeepAnyFocusedFieldAboveKeyboard(): void {
  useEffect(() => {
    let frame = 0;
    let settleFrame = 0;
    const eligible = (field: Element | null): field is HTMLElement =>
      acceptsText(field) && !field.closest(OWN_KEYBOARD_HANDLING);
    const schedule = (field: HTMLElement) => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(settleFrame);
      const reveal = () => {
        if (document.activeElement === field && keyboardIsOpen()) revealFieldAboveKeyboard(field, document.body);
      };
      frame = requestAnimationFrame(() => {
        reveal();
        settleFrame = requestAnimationFrame(reveal);
      });
    };
    let lastHeight = Number.POSITIVE_INFINITY;
    let lastField: Element | null = null;
    const handleViewportChange = (event: Event) => {
      const detail = (event as CustomEvent<ChatVisualViewportChangeDetail>).detail;
      const field = document.activeElement;
      if (!detail?.keyboardOpen || !eligible(field)) {
        lastHeight = Number.POSITIVE_INFINITY;
        lastField = null;
        return;
      }
      // Only when the space shrinks (or a new field): growing room never hides the field.
      if (field === lastField && detail.height >= lastHeight) return;
      lastField = field;
      lastHeight = detail.height;
      schedule(field);
    };
    const handleFocusIn = (event: FocusEvent) => {
      const field = event.target as Element | null;
      if (!keyboardIsOpen() || !eligible(field)) return;
      lastField = field;
      schedule(field);
    };
    const handleInput = (event: Event) => {
      const field = event.target as Element | null;
      if (!keyboardIsOpen() || !eligible(field) || !(field instanceof HTMLTextAreaElement)) return;
      if (field.selectionEnd !== field.value.length) return;
      requestAnimationFrame(() => {
        if (document.activeElement === field) revealFieldEndAboveKeyboard(field);
      });
    };
    window.addEventListener(CHAT_VISUAL_VIEWPORT_CHANGE_EVENT, handleViewportChange);
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("input", handleInput);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(settleFrame);
      window.removeEventListener(CHAT_VISUAL_VIEWPORT_CHANGE_EVENT, handleViewportChange);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("input", handleInput);
    };
  }, []);
}
