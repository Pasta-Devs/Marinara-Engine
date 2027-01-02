import { observeElementOffset, type VirtualItem } from "@tanstack/react-virtual";

/** Last-row distance (in rows) from the end at which a paged panel asks for its next page. */
export const NEAR_END_ROWS = 2;

export interface NearEndInput {
  lastVisibleIndex: number | undefined;
  count: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
}

/** True when a paged virtual list should fetch its next page. A failed page stops the loop (manual retry). */
export function shouldFetchNextPage(input: NearEndInput): boolean {
  const { lastVisibleIndex, count, hasNextPage, isFetchingNextPage, isFetchNextPageError } = input;
  if (!hasNextPage || isFetchingNextPage || isFetchNextPageError) return false;
  // An empty list (e.g. a page of only foldered rows) still needs more pages to show anything.
  if (count === 0) return true;
  return lastVisibleIndex !== undefined && lastVisibleIndex >= count - 1 - NEAR_END_ROWS;
}

/** Keeps one row (a dragged card) in the rendered range so its drag handlers outlive scrolling it away. */
export function withPinnedIndex(indexes: number[], pinnedIndex: number | undefined): number[] {
  if (pinnedIndex === undefined || pinnedIndex < 0 || indexes.includes(pinnedIndex)) return indexes;
  // Sorted, so DOM order stays list order for readers of the rendered rows (drag order, Alt+Arrow reorder).
  return [...indexes, pinnedIndex].sort((a, b) => a - b);
}

// Measured row heights per list, so a remounted panel lands on the same row instead of re-estimating.
const measurementSnapshots = new Map<string, VirtualItem[]>();

export function loadMeasurementSnapshot(listKey: string): VirtualItem[] {
  return measurementSnapshots.get(listKey) ?? [];
}

export function saveMeasurementSnapshot(listKey: string, items: VirtualItem[]): void {
  measurementSnapshots.set(listKey, items);
}

/**
 * The virtualizer's offset observer, reporting first where the container already is. TanStack's own reads the
 * container only on its next scroll event, and a virtualizer scrolls its container to the offset it knows (0) as it
 * attaches, so a list mounted in an already scrolled container pulled it back to the top: on a phone, a character's
 * whole page, when the sprite grid remounts on switching to Full-body.
 */
export const observeCurrentOffset: typeof observeElementOffset = (instance, cb) => {
  const element = instance.scrollElement;
  if (element) cb(element.scrollTop, false);
  return observeElementOffset(instance, cb);
};

/** Nearest scrollable ancestor (the panel's scroll container), or null when the page itself scrolls. */
export function findScrollParent(node: Element): HTMLElement | null {
  let root = node.parentElement;
  while (root && !/(auto|scroll)/.test(getComputedStyle(root).overflowY)) root = root.parentElement;
  return root;
}

/**
 * The vertical scale a transform puts on the scroller: drawn height over layout height. A floating window that morphs
 * or grows in is scaled meanwhile (#10047), and its drawn offsets with it. The layout height is the computed one
 * (fractional, untouched by transforms; border-box everywhere): a whole-pixel offsetHeight would read rounding as a
 * scale, and the scroll position magnifies it. Under a hundredth of a pixel apart, there is no transform.
 */
export function layoutScale(drawnHeight: number, layoutHeight: number): number {
  return drawnHeight > 0 && layoutHeight > 0 && Math.abs(drawnHeight - layoutHeight) > 0.01
    ? drawnHeight / layoutHeight
    : 1;
}

/** The list's offset from the top of its scroller's content, in layout pixels, from drawn rects and the scroll. */
export function layoutOffset(drawnOffset: number, scale: number, scrollTop: number): number {
  return drawnOffset / scale + scrollTop;
}

/** The rows of a mounted list: a row's first item, and where the list draws an item's row, in px from its own top. */
interface ListRows {
  firstItem: (row: number) => number;
  boxOf: (index: number) => { top: number; height: number } | undefined;
}
const listRows = new WeakMap<Element, ListRows>();

export function trackListRows(list: Element, rows: ListRows): void {
  listRows.set(list, rows);
}

/** Where the reader is in a scroller with lists, so that a change of the items' size can leave them there. */
export interface ReadingPlace {
  /** The first item in view, and how much of its row is already scrolled past (0 to 1). */
  item: { list: HTMLElement; index: number; passed: number } | null;
  /** The control being used, and its distance from the scroller's top while it is in view. */
  control: { element: HTMLElement; top: number } | null;
}

export function readingPlace(scroller: HTMLElement, control: HTMLElement): ReadingPlace {
  const view = scroller.getBoundingClientRect();
  const controlBox = control.getBoundingClientRect();
  const place: ReadingPlace = {
    item: null,
    control:
      controlBox.bottom > view.top && controlBox.top < view.bottom
        ? { element: control, top: controlBox.top - view.top }
        : null,
  };
  for (const row of scroller.querySelectorAll<HTMLElement>("[data-virtual-list] [data-index]")) {
    const box = row.getBoundingClientRect();
    // A folder that is closed keeps its rows, clipped to nothing.
    if (box.height === 0 || box.bottom <= view.top + 1 || box.top >= view.bottom || row.closest("[inert]")) continue;
    const list = row.closest<HTMLElement>("[data-virtual-list]")!;
    const index = listRows.get(list)?.firstItem(Number(row.dataset.index));
    if (index === undefined) continue;
    place.item = { list, index, passed: Math.max(0, view.top - box.top) / box.height };
    break;
  }
  return place;
}

/**
 * Scrolls back to a place after the lists were drawn anew. The control stays where it was, under the finger that uses
 * it, unless that would push the first item out of view.
 */
export function returnToPlace(scroller: HTMLElement, { item, control }: ReadingPlace): void {
  const viewTop = scroller.getBoundingClientRect().top;
  let by = control ? control.element.getBoundingClientRect().top - viewTop - control.top : 0;
  const box = item?.list.isConnected ? listRows.get(item.list)?.boxOf(item.index) : undefined;
  if (item && box) {
    const top = item.list.getBoundingClientRect().top - viewTop + box.top + item.passed * box.height;
    if (!control || top < by) by = top;
  }
  if (by) scroller.scrollTop += by;
}
