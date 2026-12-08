// ──────────────────────────────────────────────
// Keep a flex list's DOM order the same as its CSS `order` (QC Nov 22 AX6)
// ──────────────────────────────────────────────
// Chat settings places its sections with `order` (the built-in order per layout, then the saved Edit
// arrangement as a generated style sheet). Tab and screen readers follow the DOM, so they walked the classic
// order while the eye saw another. This moves the children into their visual order whenever React adds one or
// an order changes. React keeps working on moved siblings (it inserts and removes by node, not by position), and
// any later insert is sorted again. A display:contents slot (portaled sections) sorts its own children.
import { useEffect } from "react";
import { afterNextPaint } from "./after-paint";

function orderOf(element: Element): number {
  const value = Number.parseFloat(getComputedStyle(element).order);
  return Number.isFinite(value) ? value : 0;
}

function isContentsSlot(element: Element): element is HTMLElement {
  return element instanceof HTMLElement && element.dataset.ovContents !== undefined;
}

/**
 * The target positions (`targets[i]` is where the i-th child belongs) that are already in increasing order along the
 * longest possible run: those children can stay where they are.
 */
function longestOrderedRun(targets: number[]): Set<number> {
  // tails[k]: index into `targets` of the smallest tail of an increasing run of length k + 1.
  const tails: number[] = [];
  const previous = new Array<number>(targets.length).fill(-1);
  targets.forEach((target, index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (targets[tails[middle]!]! < target) low = middle + 1;
      else high = middle;
    }
    if (low > 0) previous[index] = tails[low - 1]!;
    tails[low] = index;
  });
  const run = new Set<number>();
  for (let index = tails.length ? tails[tails.length - 1]! : -1; index >= 0; index = previous[index]!) {
    run.add(targets[index]!);
  }
  return run;
}

/** Sorts `container`'s children by computed `order` (ties keep their DOM order). Returns whether anything moved. */
export function sortChildrenByCssOrder(container: Element): boolean {
  const children = Array.from(container.children);
  if (children.length < 2) return false;
  let moved = false;
  const keyed = children.map((element, index) => {
    if (isContentsSlot(element)) {
      moved = sortChildrenByCssOrder(element) || moved;
      const inner = Array.from(element.children).map(orderOf);
      return { element, index, order: inner.length ? Math.min(...inner) : 0 };
    }
    return { element, index, order: orderOf(element) };
  });
  const sorted = [...keyed].sort((a, b) => a.order - b.order || a.index - b.index);
  if (sorted.every((entry, index) => entry.element === children[index])) return moved;
  const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  // Move as few children as possible: the longest run already in order stays, and each other child goes in front of
  // the one that follows it. A moved section is styled again from scratch, and moving one at a time from the top
  // moved nearly every section of Chat settings each time a few more mounted (900+ nodes on an iPad, QC panel 5).
  const stays = longestOrderedRun(keyed.map((entry) => sorted.indexOf(entry)));
  let next: Element | null = null;
  for (let index = sorted.length - 1; index >= 0; index--) {
    const element = sorted[index]!.element;
    if (!stays.has(index)) container.insertBefore(element, next);
    next = element;
  }
  // Moving a node blurs what is focused inside it; put focus back where it was.
  if (focused && focused.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
  return true;
}

/**
 * While `container` is mounted, keep its children in CSS order. `revision` re-sorts when something outside the
 * list changes the order (a saved arrangement's style sheet).
 */
export function useDomOrderFollowsCss(container: HTMLElement | null, revision?: unknown) {
  useEffect(() => {
    if (!container || typeof MutationObserver === "undefined") return;
    // Moving nodes changes nothing on screen (CSS order already placed them there), so the sort waits until the
    // frame is out: reading `order` while the page has changes pending made WebKit work out the whole page's style
    // on the spot, 80-100 ms each time on an iPad sideways as Chat settings opened.
    let cancel: (() => void) | null = null;
    const schedule = () => {
      cancel ??= afterNextPaint(() => {
        cancel = null;
        sortChildrenByCssOrder(container);
      });
    };
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(container, { childList: true });
    for (const slot of Array.from(container.children).filter(isContentsSlot)) {
      observer.observe(slot, { childList: true });
    }
    return () => {
      cancel?.();
      observer.disconnect();
    };
  }, [container, revision]);
}
