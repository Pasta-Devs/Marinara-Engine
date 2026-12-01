import { useEffect, type RefObject } from "react";

/**
 * Two-column Settings (#10004): each section card goes into the shorter column, like a masonry wall, so a tall card
 * (Image Generation, Danger Zone) no longer leaves a hole beside it. The DOM order stays as it is (search, anchors and
 * Tab order are untouched); only the grid placement changes. A row of 1px tracks lets each card span its own height.
 *
 * Columns are chosen when a page opens and while it is still loading. Once you press or type inside Settings they are
 * kept: a card that grows (an opened section, a loaded list) only pushes the cards below it in its own column, and
 * never jumps to the other side under your pointer. The next tab, sub-page or width change chooses again.
 *
 * Children without `data-settings-section` (a page's intro line, a group heading) span both columns and start below
 * everything placed before them.
 */

const GRID_SELECTOR = '[role="tabpanel"] > div:has(> [data-settings-section])';
const PACKED = "data-settings-packed";

type Column = 0 | 1;

function visibleGrids(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(GRID_SELECTOR)).filter(
    (grid) => grid.offsetParent !== null || grid.getClientRects().length > 0,
  );
}

function clearGrid(grid: HTMLElement) {
  grid.removeAttribute(PACKED);
  for (const child of Array.from(grid.children) as HTMLElement[]) {
    child.style.removeProperty("grid-column");
    child.style.removeProperty("grid-row");
  }
}

/** A page on screen, by its sections' anchors: Appearance's groups reuse one panel, but not their sections. */
function pageKey(grid: HTMLElement): string {
  return Array.from(grid.querySelectorAll(":scope > [data-settings-section]"), (section) => section.id).join(",");
}

export function useSettingsCardPacking(rootRef: RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return;

    const columns = new WeakMap<Element, Column>();
    const packed = new Set<HTMLElement>();
    /** Set by a press or a key inside Settings: from then on the cards keep their columns. */
    let locked = false;
    let frame = 0;
    let lastVisible = "";

    const pack = (grid: HTMLElement) => {
      grid.setAttribute(PACKED, "");
      packed.add(grid);
      const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
      const bottom = [0, 0];
      // Every height first: reading after a write would force a layout per card. The layout height, not the drawn one:
      // a window that grows out of its button or morphs out of a dock is scaled while it does, and its cards measured
      // through that scale reserved a quarter of their rows and overlapped once it was full size (#10065).
      const cards = (Array.from(grid.children) as HTMLElement[]).map((child) => ({
        child,
        height: child.offsetHeight,
      }));
      for (const { child, height } of cards) {
        if (height === 0) continue;
        const span = Math.max(1, Math.ceil(height + gap));
        if (!child.hasAttribute("data-settings-section")) {
          const start = Math.max(bottom[0], bottom[1]);
          child.style.gridColumn = "1 / -1";
          child.style.gridRow = `${start + 1} / span ${span}`;
          bottom[0] = bottom[1] = start + span;
          continue;
        }
        let column = locked ? columns.get(child) : undefined;
        if (column === undefined) column = bottom[0] <= bottom[1] ? 0 : 1;
        columns.set(child, column);
        child.style.gridColumn = String(column + 1);
        child.style.gridRow = `${bottom[column] + 1} / span ${span}`;
        bottom[column] += span;
      }
    };

    const run = () => {
      frame = 0;
      const grids = visibleGrids(root);
      // A different page on screen (tab, sub-page) chooses its columns afresh.
      // So does a new width: the cards' heights all change with it.
      const visible = `${grids.map(pageKey).join("|")}@${grids[0]?.clientWidth ?? 0}`;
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
      for (const grid of root.querySelectorAll<HTMLElement>(`[${PACKED}]`)) clearGrid(grid);
    };
  }, [rootRef, enabled]);
}
