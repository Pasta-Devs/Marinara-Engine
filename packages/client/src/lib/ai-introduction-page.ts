// Finds what a card of the introduction (#11696) points at on the page
import type { IntroductionCard, IntroductionSnapshot, IntroductionTarget } from "./ai-introduction-cards";
import type { Box } from "./ai-introduction-placement";
import type { IntroductionState } from "./ai-introduction-state";

/** A window or menu that a control can be in, which the card leaves free where there is room. */
const WINDOWS = '.mari-modal-panel, [role="dialog"], [role="menu"], [data-component="ChatSetupWizard"]';

export interface FoundTarget {
  target: IntroductionTarget;
  element: HTMLElement;
  /** Scrolled out of view: it is there, but nothing is highlighted. */
  outOfView: boolean;
}

function toBox(rect: DOMRect): Box {
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

function intersect(a: Box, b: Box): Box | null {
  const left = Math.max(a.left, b.left);
  const top = Math.max(a.top, b.top);
  const width = Math.min(a.left + a.width, b.left + b.width) - left;
  const height = Math.min(a.top + a.height, b.top + b.height) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}

/** The areas an element scrolls in, from the nearest one out. */
function scrollAreas(element: Element): HTMLElement[] {
  const areas: HTMLElement[] = [];
  for (let area = element.parentElement; area && area !== document.body; area = area.parentElement) {
    if (area.scrollHeight > area.clientHeight && /auto|scroll/.test(getComputedStyle(area).overflowY)) areas.push(area);
  }
  return areas;
}

/** The part of an element its scroll areas leave visible. */
export function visibleBox(element: HTMLElement): Box | null {
  let box: Box | null = toBox(element.getBoundingClientRect());
  for (const area of scrollAreas(element)) box = box && intersect(box, toBox(area.getBoundingClientRect()));
  return box && intersect(box, { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight });
}

/**
 * Whether a press on the visible part reaches the element, so nothing but the card itself lies over it. A disabled
 * button can let presses through to what it stands on.
 */
function isReachable(element: HTMLElement, box: Box, card: HTMLElement | null): boolean {
  return [0.5, 0.15, 0.85].some((share) => {
    const hit = document
      .elementsFromPoint(box.left + box.width / 2, box.top + box.height * share)
      .find((candidate) => !card?.contains(candidate));
    return (
      !!hit && (element.contains(hit) || (hit.contains(element) && getComputedStyle(element).pointerEvents === "none"))
    );
  });
}

/** Scrolls an element's own areas, never the page, so that it starts `from` the top of the screen, or shows whole. */
export function bringIntoView(element: HTMLElement, from: number) {
  for (const area of scrollAreas(element)) {
    // An editor stays at the section it opened on until the person scrolls (use-editor-sections.ts).
    area.dispatchEvent(new Event("wheel"));
    const box = element.getBoundingClientRect();
    const frame = area.getBoundingClientRect();
    const top = Math.max(frame.top, from);
    const spare = frame.bottom - top - box.height;
    area.scrollTop += box.top - top - Math.max(0, spare / 2);
  }
}

/** The first of the card's targets that can be pressed now. Its own control counts also while it is scrolled away. */
export function findTarget(
  card: IntroductionCard,
  state: IntroductionState,
  snapshot: IntroductionSnapshot,
  cardElement: HTMLElement | null,
): FoundTarget | null {
  for (const target of card.targets ?? []) {
    if (target.when && !target.when(snapshot, state)) continue;
    const selector = typeof target.at === "string" ? target.at : target.at(state);
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const box = visibleBox(element);
      if (box && isReachable(element, box, cardElement)) return { target, element, outOfView: false };
      if (!box && !target.first && scrollAreas(element).length > 0) return { target, element, outOfView: true };
    }
  }
  return null;
}

/** The window or menu a control is in. */
export function windowAround(element: HTMLElement): Box | null {
  const around = element.closest<HTMLElement>(WINDOWS);
  return around ? toBox(around.getBoundingClientRect()) : null;
}

/** A dialog that keeps the rest of the app out of reach. */
export function isBehindDialog(): boolean {
  return [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].some(
    (dialog) => dialog.getClientRects().length > 0,
  );
}

export function hasText(selector: string | undefined): boolean {
  const field = selector ? document.querySelector(selector) : null;
  return (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) && field.value.trim() !== "";
}

export function isOnPage(selector: string | undefined): boolean {
  return !!selector && [...document.querySelectorAll(selector)].some((element) => element.getClientRects().length > 0);
}
