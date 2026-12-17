import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

/**
 * Two columns of cards in a grid of 1px rows, each card spanning its own height (#10004). The DOM order stays as it
 * is (search, anchors and Tab order are untouched); only the grid placement changes.
 *
 * - `masonry` (Settings): each card goes into the shorter column, like a masonry wall, so a tall card (Image
 *   Generation, Danger Zone) no longer leaves a hole beside it.
 * - `flow` (the connection editor, #10124): a form that reads top to bottom. The cards fill the first column in order
 *   up to about half their height, and the rest go into the second, so the columns are as even as the order allows.
 *
 * Columns are chosen when a page opens and while it is still loading. Once you press or type inside the root they are
 * kept: a card that grows (an opened section, a loaded list) only pushes the cards below it in its own column, and
 * never jumps to the other side under your pointer. The next tab, sub-page, `resetKey` or width change chooses again.
 *
 * Children that are not cards (a page's intro line, a group heading, a warning) span both columns and start below
 * everything placed before them.
 */

export interface CardPackingOptions {
  /** The grids inside the root to pack. */
  gridSelector?: string;
  /** Which children are cards; the others span both columns. */
  isCard?: (child: HTMLElement) => boolean;
  order?: "masonry" | "flow";
  /** Set on a grid while it is packed, for its CSS (1px rows). */
  packedAttribute?: string;
  /** A change (another connection in the same window) chooses the columns again. */
  resetKey?: unknown;
}

/** The root font size in pixels: rem-based widths compare against it. */
const floatRemPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

const SETTINGS_GRID_SELECTOR = '[role="tabpanel"] > div:has(> [data-settings-section])';
const isSettingsSection = (child: HTMLElement) => child.hasAttribute("data-settings-section");

type Column = 0 | 1;

function visibleGrids(root: HTMLElement, selector: string): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(selector)).filter(
    (grid) => grid.offsetParent !== null || grid.getClientRects().length > 0,
  );
}

function clearGrid(grid: HTMLElement, packedAttribute: string) {
  grid.removeAttribute(packedAttribute);
  for (const child of Array.from(grid.children) as HTMLElement[]) {
    child.style.removeProperty("grid-column");
    child.style.removeProperty("grid-row");
  }
}

/** A page on screen, by its children's anchors: Appearance's groups reuse one panel, but not their sections. */
function pageKey(grid: HTMLElement, isCard: (child: HTMLElement) => boolean): string {
  return (Array.from(grid.children) as HTMLElement[])
    .filter(isCard)
    .map((card) => card.id)
    .join(",");
}

/**
 * Flow order: the first column takes the cards up to the split that leaves the two columns most even. It never stays
 * empty: a lone card goes in the first column, not the second (#10904).
 */
export function flowColumns(spans: number[]): Column[] {
  const total = spans.reduce((sum, span) => sum + span, 0);
  let split = 0;
  let best = Infinity;
  let above = spans[0] ?? 0;
  for (let index = 1; index <= spans.length; index++) {
    const taller = Math.max(above, total - above);
    if (taller < best) {
      best = taller;
      split = index;
    }
    above += spans[index] ?? 0;
  }
  return spans.map((_, index) => (index < split ? 0 : 1));
}

/** Two columns of cards from this much room: two of about the sidebar's width each (#10124). */
export const CARD_COLUMNS_MIN_REM = 44;

/**
 * Whether `rootRef` is wide enough for two columns of cards, followed as it is resized or docked. `active` says when
 * the root is on screen (a dialog's content mounts when it opens). Inactive, it keeps its last answer, so a dialog
 * fading out keeps its columns.
 */
export function useCardColumns(rootRef: RefObject<HTMLElement | null>, active = true): boolean {
  const [columns, setColumns] = useState(false);
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!active || !root) return;
    const measure = () => setColumns(root.clientWidth >= CARD_COLUMNS_MIN_REM * floatRemPx());
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [rootRef, active]);
  return columns;
}

export function useCardPacking(
  rootRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  {
    gridSelector = SETTINGS_GRID_SELECTOR,
    isCard = isSettingsSection,
    order = "masonry",
    packedAttribute = "data-settings-packed",
    resetKey,
  }: CardPackingOptions = {},
) {
  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return;

    const columns = new WeakMap<Element, Column>();
    const packed = new Set<HTMLElement>();
    /** Set by a press or a key inside the root: from then on the cards keep their columns. */
    let locked = false;
    let frame = 0;
    let lastVisible = "";

    const pack = (grid: HTMLElement) => {
      grid.setAttribute(packedAttribute, "");
      packed.add(grid);
      const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
      const bottom = [0, 0];
      // Every height first: reading after a write would force a layout per card. The layout height, not the drawn one:
      // a window that grows out of its button or morphs out of a dock is scaled while it does, and its cards measured
      // through that scale reserved a quarter of their rows and overlapped once it was full size (#10065).
      const cards = (Array.from(grid.children) as HTMLElement[]).map((child) => {
        const height = child.offsetHeight;
        return { child, card: isCard(child), span: Math.max(1, Math.ceil(height + gap)), shown: height > 0 };
      });
      const planned =
        order === "flow" ? flowColumns(cards.filter((entry) => entry.card && entry.shown).map((e) => e.span)) : [];
      let cardIndex = 0;
      let previous: Column = 0;
      for (const { child, card, span, shown } of cards) {
        if (!shown) continue;
        if (!card) {
          const start = Math.max(bottom[0], bottom[1]);
          child.style.gridColumn = "1 / -1";
          child.style.gridRow = `${start + 1} / span ${span}`;
          bottom[0] = bottom[1] = start + span;
          continue;
        }
        let column = locked ? columns.get(child) : undefined;
        // Kept columns: a card that appears since goes with the card before it, so the flow keeps its order.
        if (column === undefined)
          column =
            order === "flow" ? (locked ? previous : (planned[cardIndex] ?? previous)) : bottom[0] <= bottom[1] ? 0 : 1;
        columns.set(child, column);
        previous = column;
        cardIndex++;
        child.style.gridColumn = String(column + 1);
        child.style.gridRow = `${bottom[column] + 1} / span ${span}`;
        bottom[column] += span;
      }
    };

    const run = () => {
      frame = 0;
      const grids = visibleGrids(root, gridSelector);
      // A different page on screen (tab, sub-page) chooses its columns afresh.
      // So does a new width: the cards' heights all change with it.
      const visible = `${grids.map((grid) => pageKey(grid, isCard)).join("|")}@${grids[0]?.clientWidth ?? 0}`;
      if (visible !== lastVisible) {
        lastVisible = visible;
        locked = false;
      }
      for (const grid of packed) if (!grids.includes(grid)) packed.delete(grid);
      for (const grid of grids) {
        pack(grid);
        for (const child of Array.from(grid.children)) resizes.observe(child);
      }
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(run);
    };

    const resizes = new ResizeObserver(schedule);
    resizes.observe(root);
    const mutations = new MutationObserver(schedule);
    mutations.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["hidden"] });
    const lock = () => {
      locked = true;
    };
    root.addEventListener("pointerdown", lock, true);
    root.addEventListener("keydown", lock, true);
    schedule();

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      resizes.disconnect();
      mutations.disconnect();
      root.removeEventListener("pointerdown", lock, true);
      root.removeEventListener("keydown", lock, true);
      for (const grid of root.querySelectorAll<HTMLElement>(`[${packedAttribute}]`)) clearGrid(grid, packedAttribute);
    };
    // isCard is a module-level function at each call site; resetKey repacks from scratch.
  }, [rootRef, enabled, gridSelector, isCard, order, packedAttribute, resetKey]);
}
