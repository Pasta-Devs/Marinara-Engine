import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { defaultRangeExtractor, useVirtualizer, type VirtualItem } from "@tanstack/react-virtual";
import {
  findScrollParent,
  layoutOffset,
  layoutScale,
  loadMeasurementSnapshot,
  observeCurrentOffset,
  saveMeasurementSnapshot,
  shouldFetchNextPage,
  trackListRows,
  withPinnedIndex,
} from "../../lib/panel-virtual-list";

type Key = VirtualItem["key"];

/** A grid whose items have a width of their own, for one width of the list, in px. */
export interface GridTiles {
  perRow: number;
  /** One item's width. */
  width: number;
  /** One item's height, guessed until its row is measured. */
  height: number;
}

interface PanelVirtualListProps<Tiles extends GridTiles> {
  /** Stable id of this list (e.g. "characters:root"); keys the remembered row measurements. */
  listKey: string;
  count: number;
  getItemKey: (index: number) => string;
  renderRow: (index: number, tiles?: Tiles) => ReactNode;
  /** Row height guess in px until the row is measured. */
  estimateSize: number;
  /** Space between rows in px. */
  gap?: number;
  /** Row index that stays mounted while it is dragged, so drag handlers survive scrolling it away. */
  pinnedIndex?: number;
  /** Scrolls this row into view when the value changes (keyboard highlight on rows that may be unmounted). */
  scrollToIndex?: number;
  /**
   * "start" puts that row at the top, for an opened target (a library card, a lorebook entry): "auto" aligns a row
   * below the view by its end, which hides the top of a row taller than the view.
   */
  scrollAlign?: "auto" | "start";
  /** A sticky header in the list's scroller (a page header on phones): a row scrolled to the top lands below it. */
  stickyHeaderRef?: RefObject<HTMLElement | null>;
  /** Paged lists: asks for the next page when the last rendered row is near the end. */
  paging?: {
    hasNextPage: boolean;
    isFetchingNextPage: boolean;
    isFetchNextPageError: boolean;
    onNearEnd: () => void;
  };
  className?: string;
  /**
   * Grid: items per row for the list's width in px. Rows are windowed; each row is a CSS grid, so an
   * item may add a `col-span-full` cell after itself. Grid rows get no list roles.
   */
  columns?: (width: number) => number;
  /**
   * Grid at a chosen size, instead of `columns`: what is left over in a row is shared out evenly, and a short last row
   * keeps the columns. `listKey` must name the size, because the measured heights are kept by it.
   */
  tiles?: (width: number) => Tiles;
  /** Off for lists whose rows carry their own roles (a picker's `option` rows). */
  asList?: boolean;
}

/** False inside a `display: none` ancestor. */
const isRendered = (el: Element) => el.getClientRects().length > 0;

/**
 * One windowed list for the side panels. It scrolls inside the nearest scrollable ancestor (the panel's own
 * container), so several lists can share one container: each measures its own offset (`scrollMargin`) from the
 * container's top and re-measures when anything above it (its ancestors or their earlier siblings) changes size.
 * Rows are wrapped, so `data-virtual-list` marks the row scope for sibling lookups (see use-library-order).
 */
export function PanelVirtualList<Tiles extends GridTiles = GridTiles>({
  listKey,
  count,
  getItemKey,
  renderRow,
  estimateSize,
  gap = 0,
  pinnedIndex,
  scrollToIndex,
  scrollAlign = "auto",
  stickyHeaderRef,
  paging,
  className,
  columns,
  tiles: tilesFor,
  asList = true,
}: PanelVirtualListProps<Tiles>) {
  const [listEl, setListEl] = useState<HTMLDivElement | null>(null);
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const [scrollPaddingStart, setScrollPaddingStart] = useState(0);
  const [width, setWidth] = useState(0);
  // The row holding focus stays mounted, so keyboard focus is not lost when it scrolls away.
  const [focusedKey, setFocusedKey] = useState<Key>();
  const tiles = tilesFor?.(width);
  const perRow = tiles?.perRow ?? (columns ? Math.max(1, Math.floor(columns(width))) : 1);
  const rowCount = Math.ceil(count / perRow);
  const toRow = (index: number | undefined) => (index === undefined || index < 0 ? index : Math.floor(index / perRow));

  const rowKey = (row: number) => (perRow === 1 ? getItemKey(row) : `${perRow}:${getItemKey(row * perRow)}`);
  // By key, not index: a re-sort (a chat with new activity) moves the focused row.
  let focusedRow: number | undefined;
  for (let row = 0; focusedKey !== undefined && row < rowCount; row++) {
    if (rowKey(row) === focusedKey) {
      focusedRow = row;
      break;
    }
  }
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scroller,
    observeElementOffset: observeCurrentOffset,
    // A row's height belongs to its grid size too. The row itself (rowKey) stays, so its pictures do not load again.
    getItemKey: tiles ? (row) => `${listKey}:${rowKey(row)}` : rowKey,
    estimateSize: () => tiles?.height ?? estimateSize,
    // The default rounds to whole pixels, which drifts rows that have fractional heights. The layout height, not the
    // drawn one: a floating panel window morphs and grows in with a transform (#10047), and a row measured mid-way
    // would be cached at that scale (a transform never fires the resize observer). The observer's border box ignores
    // transforms; on the first measure, a drawn height off the layout one means a transform is on. A hidden list (an
    // editor section that is not open) measures 0: keep the last known height instead, or showing it again would
    // "correct" the scroll by every row's height.
    measureElement: (el, entry, instance) => {
      if (!isRendered(el)) {
        const index = instance.indexFromElement(el);
        return instance.itemSizeCache.get(instance.options.getItemKey(index)) ?? instance.options.estimateSize(index);
      }
      const observed = entry?.borderBoxSize?.[0]?.blockSize;
      if (observed !== undefined) return observed;
      const drawn = el.getBoundingClientRect().height;
      const laidOut = (el as HTMLElement).offsetHeight;
      return Math.abs(drawn - laidOut) > 1 ? laidOut : drawn;
    },
    gap,
    overscan: 6,
    scrollMargin,
    scrollPaddingStart,
    initialMeasurementsCache: loadMeasurementSnapshot(listKey),
    rangeExtractor: (range) =>
      withPinnedIndex(withPinnedIndex(defaultRangeExtractor(range), toRow(pinnedIndex)), focusedRow),
  });

  // Remember measured heights so a remount (panel switch) lands on the same row without re-estimating.
  useEffect(() => () => saveMeasurementSnapshot(listKey, virtualizer.takeSnapshot()), [virtualizer, listKey]);

  // At another grid size every row on screen has another height: measure them in this commit, not one frame later.
  useLayoutEffect(() => {
    if (!tiles || !listEl) return;
    for (const row of listEl.children) virtualizer.measureElement(row as HTMLElement);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey]);
  useLayoutEffect(() => {
    if (!listEl) return;
    trackListRows(listEl, {
      firstItem: (row) => row * perRow,
      boxOf: (index) => {
        const row = virtualizer.measurementsCache[Math.floor(index / perRow)];
        return row && { top: row.start - virtualizer.options.scrollMargin, height: row.size };
      },
    });
  });

  // The content above this list (other folders, headers, filters) changes height, so scrollMargin is re-measured.
  useLayoutEffect(() => {
    if (!listEl) return;
    const container = findScrollParent(listEl);
    if (!container) return;
    setScroller(container);
    const measure = () => {
      if (!isRendered(listEl)) return;
      // A breakpoint can move the scrolling to another ancestor (a page that scrolls on phones, a pane on desktop).
      const current = findScrollParent(listEl) ?? container;
      setScroller(current);
      setWidth(listEl.clientWidth);
      // In layout pixels (layoutScale): a transform never fires the observer, so a value measured mid-morph would stay.
      const computed = parseFloat(getComputedStyle(current).height);
      const scale = layoutScale(
        current.getBoundingClientRect().height,
        Number.isFinite(computed) && computed > 0 ? computed : current.offsetHeight,
      );
      setScrollMargin(
        layoutOffset(
          listEl.getBoundingClientRect().top - current.getBoundingClientRect().top,
          scale,
          current.scrollTop,
        ),
      );
      // A header outside the scroller (a pane that scrolls on its own) covers nothing.
      const header = stickyHeaderRef?.current;
      setScrollPaddingStart(header && current.contains(header) ? header.getBoundingClientRect().height / scale : 0);
    };
    const resize = new ResizeObserver(measure);
    // Anything above the list that changes size moves it: watch every ancestor up to the container and all of their
    // earlier siblings (an open folder closing while another opens keeps the total height, but not the offsets).
    const mutation = new MutationObserver(() => observeAbove());
    const observeAbove = () => {
      resize.disconnect();
      mutation.disconnect();
      for (let el: HTMLElement | null = listEl; el && el !== container; el = el.parentElement) {
        resize.observe(el);
        for (let sib = el.previousElementSibling; sib; sib = sib.previousElementSibling) resize.observe(sib);
        if (el.parentElement) mutation.observe(el.parentElement, { childList: true });
      }
      measure();
    };
    observeAbove();
    return () => {
      resize.disconnect();
      mutation.disconnect();
    };
  }, [listEl, stickyHeaderRef]);

  // Only a new target item scrolls: rows streaming in (count) or the same item moving (a chat that
  // re-sorts to the top) must not pull the list back.
  const scrollToKey =
    scrollToIndex !== undefined && scrollToIndex >= 0 && scrollToIndex < count ? getItemKey(scrollToIndex) : undefined;
  // Waits for the scroll container (found after the first render); a cleared target re-arms it.
  const scrolledKeyRef = useRef<Key | undefined>(undefined);
  useEffect(() => {
    if (scrollToKey === undefined) scrolledKeyRef.current = undefined;
    if (scrollToKey === undefined || !scroller || scrolledKeyRef.current === scrollToKey) return;
    scrolledKeyRef.current = scrollToKey;
    virtualizer.scrollToIndex(toRow(scrollToIndex)!, { align: scrollAlign });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollToKey, scroller, virtualizer]);

  const items = virtualizer.getVirtualItems();
  const lastVisibleIndex = items.length > 0 ? items[items.length - 1]!.index : undefined;
  const requestedRef = useRef(false);
  const isFetchingNextPage = paging?.isFetchingNextPage ?? false;
  useEffect(() => {
    if (!isFetchingNextPage) requestedRef.current = false;
  }, [isFetchingNextPage]);
  useEffect(() => {
    if (!paging || requestedRef.current) return;
    if (shouldFetchNextPage({ lastVisibleIndex, count: rowCount, ...paging })) {
      // Hold off until the fetch shows up as in flight, so a scroll re-render cannot fire it twice.
      requestedRef.current = true;
      paging.onNearEnd();
    }
  });

  return (
    <div
      ref={setListEl}
      data-virtual-list
      data-count={rowCount}
      role={asList && perRow === 1 ? "list" : undefined}
      className={className}
      style={{ position: "relative", height: virtualizer.getTotalSize() }}
    >
      {items.map((virtualRow) => {
        const first = virtualRow.index * perRow;
        const key = rowKey(virtualRow.index);
        return (
          <div
            key={key}
            ref={virtualizer.measureElement}
            data-index={virtualRow.index}
            role={asList && perRow === 1 ? "listitem" : undefined}
            aria-posinset={asList && perRow === 1 ? first + 1 : undefined}
            aria-setsize={asList && perRow === 1 ? count : undefined}
            onFocus={() => setFocusedKey(key)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setFocusedKey(undefined);
            }}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              transform: `translateY(${virtualRow.start - virtualizer.options.scrollMargin}px)`,
              ...((perRow > 1 || tiles) && {
                display: "grid",
                gridTemplateColumns: `repeat(${perRow}, ${tiles ? `${tiles.width}px` : "minmax(0, 1fr)"})`,
                justifyContent: tiles && "space-evenly",
                columnGap: gap,
              }),
            }}
          >
            {perRow === 1
              ? renderRow(first, tiles)
              : Array.from({ length: Math.min(perRow, count - first) }, (_, offset) => (
                  <Fragment key={getItemKey(first + offset)}>{renderRow(first + offset, tiles)}</Fragment>
                ))}
          </div>
        );
      })}
    </div>
  );
}
