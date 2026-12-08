// ──────────────────────────────────────────────
// UI overhaul: the pure parts of Back / Forward and the tab keys
//
// No DOM and no React, so the regression script can drive them with plain values.
// place-history.ts and use-navigation-keys.ts hold the parts that touch the page.
// ──────────────────────────────────────────────
import { overhaulTabKey, type OverhaulTab } from "../stores/overhaul.store";
import { isAskMariShortcut, isOmnibarShortcut } from "./command-center";

/** A place: the tab on screen, or null for Home. */
export type Place = OverhaulTab | null;

const PLACE_LIMIT = 50;

export function placeKey(place: Place): string {
  return place ? overhaulTabKey(place) : "home";
}

/** The history after the page on screen became `place`: places ahead of the current one are dropped. */
export function recordPlace(entries: Place[], index: number, place: Place): { entries: Place[]; index: number } {
  const key = placeKey(place);
  if (index >= 0 && placeKey(entries[index] ?? null) === key) return { entries, index };
  const kept = entries.slice(0, index + 1);
  kept.push(place);
  const overflow = Math.max(0, kept.length - PLACE_LIMIT);
  return { entries: kept.slice(overflow), index: kept.length - 1 - overflow };
}

/** Alt+← / Alt+→ everywhere; ⌘[ / ⌘] too on a Mac. Not while typing (there Alt+← moves by word). */
export function placeKeyStep(
  event: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">,
  apple: boolean,
): -1 | 1 | 0 {
  if (event.shiftKey) return 0;
  if (event.altKey && !event.ctrlKey && !event.metaKey) {
    if (event.key === "ArrowLeft") return -1;
    if (event.key === "ArrowRight") return 1;
  }
  if (apple && event.metaKey && !event.altKey && !event.ctrlKey) {
    if (event.key === "[") return -1;
    if (event.key === "]") return 1;
  }
  return 0;
}

export type TabKeyAction =
  | { kind: "step"; step: -1 | 1 }
  | { kind: "jump"; position: number | "last" }
  | { kind: "close" }
  | { kind: "move"; step: -1 | 1 }
  | null;

type KeyLike = Pick<KeyboardEvent, "key" | "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">;

/** Which tab command a key press is, or null. */
export function tabKeyAction(event: KeyLike): TabKeyAction {
  if (!event.altKey || event.ctrlKey || event.metaKey) return null;
  if (event.key === "PageUp") return event.shiftKey ? { kind: "move", step: -1 } : { kind: "step", step: -1 };
  if (event.key === "PageDown") return event.shiftKey ? { kind: "move", step: 1 } : { kind: "step", step: 1 };
  if (event.shiftKey && event.key === "ArrowLeft") return { kind: "step", step: -1 };
  if (event.shiftKey && event.key === "ArrowRight") return { kind: "step", step: 1 };
  // Read from the key's position: Shift changes the character (Alt+Shift+1 types "!"), and Option on a Mac types symbols.
  const digit = /^Digit([1-9])$/.exec(event.code ?? "");
  if (event.shiftKey && digit) {
    const position = Number(digit[1]);
    return { kind: "jump", position: position === 9 ? "last" : position };
  }
  if (!event.shiftKey && event.code === "KeyW") return { kind: "close" };
  return null;
}

/**
 * What a key press does in the new layout (use-navigation-keys.ts), from where it was typed:
 * - Back / Forward between places, or on the phone layout (no place history, also an upright iPad, QC panel 3 p6-11)
 *   Back closes what is on top when something is;
 * - a tab key, also from the message box and other text boxes (QC panel 3 p6-02): off a Mac Alt+Shift, Alt+Page Up /
 *   Down and Alt+W type nothing there. On a Mac Option types symbols and Option+arrows move by word, so there both
 *   wait until you leave the box.
 */
export function navigationKeyPlan(
  event: KeyLike,
  where: { apple: boolean; typing: boolean; placeHistory: boolean; backLayers: number },
):
  | { kind: "place"; step: -1 | 1 }
  | { kind: "close-layer" }
  | { kind: "tab"; action: NonNullable<TabKeyAction> }
  | null {
  const waitForBox = where.typing && where.apple;
  const step = placeKeyStep(event, where.apple);
  if (step) {
    if (waitForBox) return null;
    if (where.placeHistory) return { kind: "place", step };
    return step === -1 && where.backLayers > 0 ? { kind: "close-layer" } : null;
  }
  const action = tabKeyAction(event);
  return action && !waitForBox ? { kind: "tab", action } : null;
}

/** Pages whose first job is typing: the keyboard lands in their message box (page-focus.ts). */
export function placeTakesTyping(place: Place): boolean {
  return place?.kind === "chat" || place?.kind === "mari";
}

/** The tab a step or jump lands on, from the strip's order. From Home or a Library page, a step starts at an end. */
export function tabKeyTarget(
  tabs: readonly OverhaulTab[],
  currentKey: string | null,
  action: Extract<TabKeyAction, { kind: "step" | "jump" }>,
): OverhaulTab | null {
  if (!tabs.length) return null;
  if (action.kind === "jump") {
    if (action.position === "last") return tabs[tabs.length - 1]!;
    return tabs[action.position - 1] ?? null;
  }
  const index = currentKey ? tabs.findIndex((tab) => overhaulTabKey(tab) === currentKey) : -1;
  if (index < 0) return action.step === 1 ? tabs[0]! : tabs[tabs.length - 1]!;
  return tabs[(index + action.step + tabs.length) % tabs.length]!;
}

/**
 * Where Move left / Move right (the tab menu, Alt+Shift+Page Up / Page Down) puts a tab, as the index `moveTab` takes;
 * null when it can't move that way (QC panel 5 p6-04). A grouped tab moves inside its group; a tab outside groups steps
 * over a whole group, so a group's tabs stay together.
 */
export function tabMoveIndex(tabs: readonly OverhaulTab[], key: string, step: -1 | 1): number | null {
  const from = tabs.findIndex((tab) => overhaulTabKey(tab) === key);
  if (from < 0) return null;
  const group = tabs[from]!.group ?? null;
  let to = from + step;
  if (to < 0 || to >= tabs.length) return null;
  const neighbourGroup = tabs[to]!.group ?? null;
  if (group) {
    if (neighbourGroup !== group) return null;
  } else if (neighbourGroup) {
    while (to + step >= 0 && to + step < tabs.length && (tabs[to + step]!.group ?? null) === neighbourGroup) to += step;
  }
  return step === 1 ? to + 1 : to;
}

/**
 * Inside a side of a split view (a frame of the app): the keys that belong to the window around it, which the side
 * passes up instead of handling itself (QC panel 5 p6-02: Ctrl+K opened a search squeezed into the side). Search
 * (Ctrl+K), Professor Mari (Ctrl+J), Back and Forward, and the tab keys, by the same typing rules as in the window.
 */
export function splitPaneForwardsKey(
  event: KeyLike & { repeat?: boolean },
  where: { apple: boolean; typing: boolean },
): boolean {
  if (isOmnibarShortcut(event, where.apple) || isAskMariShortcut(event, where.apple)) return true;
  if (event.repeat) return false;
  return navigationKeyPlan(event, { ...where, placeHistory: true, backLayers: 0 }) !== null;
}
