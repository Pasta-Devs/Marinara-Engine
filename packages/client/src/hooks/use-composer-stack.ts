// ──────────────────────────────────────────────
// The message box gets its own row when the buttons beside it leave it too little room
//
// Every composer (Conversation, Roleplay, Game) is one flex row: buttons, the message box, more buttons. In a narrow
// column (a phone, a split chat, the game's narration box next to its pane, large text) the buttons kept their size
// and the box shrank to 12–132 px, cutting the placeholder to one letter and wrapping typed words one letter per line
// (QC panel 6: p7-12, p8-01, p8-02, p11-17). This measures the room the buttons leave and, below
// COMPOSER_MIN_TEXT_ROOM_REM, marks the shell `data-composer-stacked`: the CSS then puts the box on a full-width row
// above the buttons, the way the typed phone composer already did. The room is worked out from the shell and the
// buttons only, so it is the same stacked or not and the layout can't flip back and forth.
// ──────────────────────────────────────────────
import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

/** The least room the message box keeps beside its buttons, in rem: 160 px at 16 px text, more at large text. */
export const COMPOSER_MIN_TEXT_ROOM_REM = 10;

/** The width the message box gets beside the composer's other items, and whether that is too narrow. */
export function composerTextRoom(input: {
  /** The shell's content width (clientWidth less its horizontal padding). */
  innerWidth: number;
  /** The rendered widths of the shell's other items (hidden and out-of-flow ones left out). */
  itemWidths: number[];
  /** The shell's column gap. */
  gap: number;
  /** The root font size in px. */
  rootFontSize: number;
}): { room: number; stacked: boolean } {
  const items = input.itemWidths.reduce((sum, width) => sum + width, 0);
  const room = input.innerWidth - items - input.gap * input.itemWidths.length;
  return { room, stacked: room < COMPOSER_MIN_TEXT_ROOM_REM * input.rootFontSize };
}

function measure(shell: HTMLElement, textarea: HTMLElement, force: boolean) {
  if (shell.clientWidth === 0) return;
  const style = getComputedStyle(shell);
  const itemWidths: number[] = [];
  for (const child of Array.from(shell.children)) {
    if (child === textarea || !(child instanceof HTMLElement)) continue;
    const childStyle = getComputedStyle(child);
    if (childStyle.display === "none" || childStyle.position === "absolute" || childStyle.position === "fixed")
      continue;
    // Margins are left out: the stacked layout gives one item an auto margin, which would change the answer.
    itemWidths.push(child.getBoundingClientRect().width);
  }
  const { stacked } = composerTextRoom({
    innerWidth: shell.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0),
    itemWidths,
    gap: parseFloat(style.columnGap) || 0,
    rootFontSize: parseFloat(getComputedStyle(document.documentElement).fontSize) || 16,
  });
  shell.toggleAttribute("data-composer-stacked", force || stacked);
}

/** Keeps `data-composer-stacked` on the shell while the message box would be narrower than the minimum. */
export function useComposerStack(
  shellRef: RefObject<HTMLElement | null>,
  textareaRef: RefObject<HTMLElement | null>,
  /** Stack whatever the room (the game composer on a phone always gives its box a row of its own). */
  force = false,
) {
  useLayoutEffect(() => {
    const shell = shellRef.current;
    const textarea = textareaRef.current;
    if (!shell || !textarea) return;
    const update = () => measure(shell, textarea, force);
    update();
    if (typeof ResizeObserver === "undefined") return;
    // The shell's width and each item's width (a button that shows up once something is typed, a hidden group).
    const resize = new ResizeObserver(update);
    const observeAll = () => {
      resize.disconnect();
      resize.observe(shell);
      for (const child of Array.from(shell.children)) resize.observe(child);
    };
    observeAll();
    const mutations = new MutationObserver(() => {
      observeAll();
      update();
    });
    mutations.observe(shell, { childList: true });
    return () => {
      resize.disconnect();
      mutations.disconnect();
      shell.removeAttribute("data-composer-stacked");
    };
  }, [force, shellRef, textareaRef]);
}

/**
 * How much of the placeholder the message box has room for: "wide" for all of it, "narrow" drops "/ for commands"
 * (QC panel 3, p6-01), "tight" keeps only the first words ("Write your response"), as the send keys were cut to
 * "Ctrl+Enter to ser" in a 1440 px window with two side panels (QC panel 6, p11-17).
 */
export type ComposerPlaceholderFit = "wide" | "narrow" | "tight";

export function composerPlaceholderFit(textareaWidth: number, rootFontSize: number): ComposerPlaceholderFit {
  if (textareaWidth < 18 * rootFontSize) return "tight";
  if (textareaWidth < 26.25 * rootFontSize) return "narrow";
  return "wide";
}

export function useComposerPlaceholderFit(textareaRef: RefObject<HTMLElement | null>): ComposerPlaceholderFit {
  const [fit, setFit] = useState<ComposerPlaceholderFit>("wide");
  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      const width = textarea.clientWidth;
      if (width <= 0) return;
      const rootFontSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      setFit(composerPlaceholderFit(width, rootFontSize));
    });
    observer.observe(textarea);
    return () => observer.disconnect();
  }, [textareaRef]);
  return fit;
}
