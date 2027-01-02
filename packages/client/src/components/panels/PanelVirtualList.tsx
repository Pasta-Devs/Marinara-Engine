import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
  type RefObject,
} from "react";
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

/** A grid of tiles, for one width of the list. Lengths are in px. */
export interface GridTiles {
  /** Too small for text: a tile is only its picture. */
  pictureOnly?: boolean;
  /** Screen pixels across the picture, when it is larger than usual. */
  sharpPx?: number;
  // A tile's place. The tile itself depends only on the two above.
  perRow: number;
  /** A tile's width; without it the tiles fill the row. */
  width?: number;
  /** A row's height, guessed until the row is measured. */
  height: number;
  columnGap: number;
  rowGap: number;
}

interface PanelVirtualListProps {
  /** Stable id of this list (e.g. "characters:root"); keys the remembered row measurements. */
  listKey: string;
  count: number;
  getItemKey: (index: number) => string;
  renderRow: (index: number, tiles?: GridTiles) => ReactNode;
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
    /** Return the page request, so a page that settles before any render still frees the next one. */
    onNearEnd: () => unknown;
  };
  className?: string;
  /**
   * Grid: items per row for the list's width in px. Rows are windowed; each row is a CSS grid, so an
   * item may add a `col-span-full` cell after itself. Grid rows get no list roles.
   */
  columns?: (width: number) => number;
  /**
   * Grid of tiles, instead of `columns`, for the list's width in px. The room left in a row is shared out evenly. All
   * tiles are in one CSS grid, so at another size they move to other rows and keep their pictures. `listKey` must name
   * the size, because the measured heights are remembered by it.
   */
  tiles?: (width: number) => GridTiles;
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
export function PanelVirtualList({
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
}: PanelVirtualListProps) {
  const [listEl, setListEl] = useState<HTMLDivElement | null>(null);
  const [scroller, setScroller] = useState<HTMLElement | null>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const [scrollPaddingStart, setScrollPaddingStart] = useState(0);
  const [width, setWidth] = useState(0);
  // The row holding focus stays mounted, so keyboard focus is not lost when it scrolls away.
  const [focusedKey, setFocusedKey] = useState<Key>();
  const tiles = useMemo(() => tilesFor?.(width), [tilesFor, width]);
  const perRow = tiles?.perRow ?? (columns ? Math.max(1, Math.floor(columns(width))) : 1);
  const rowCount = Math.ceil(count / perRow);
  const toRow = (index: number | undefined) => (index === undefined || index < 0 ? index : Math.floor(index / perRow));

  const rowKey = (row: number) => {
    const key = perRow === 1 ? getItemKey(row) : `${perRow}:${getItemKey(row * perRow)}`;
    return tiles ? `${listKey}:${key}` : key;
  };
  // By key, not index: a re-sort (a chat with new activity) moves the focused row.
  let focusedRow: number | undefined;
  for (let index = 0; focusedKey !== undefined && index < count; index += tiles ? 1 : perRow) {
    if ((tiles ? getItemKey(index) : rowKey(index / perRow)) === focusedKey) {
      focusedRow = toRow(index);
      break;
    }
  }
  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scroller,
    observeElementOffset: observeCurrentOffset,
    getItemKey: rowKey,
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
    gap: tiles?.rowGap ?? gap,
    overscan: 6,
    scrollMargin,
    scrollPaddingStart,
    initialMeasurementsCache: loadMeasurementSnapshot(listKey),
    rangeExtractor: (range) =>
      withPinnedIndex(withPinnedIndex(defaultRangeExtractor(range), toRow(pinnedIndex)), focusedRow),
  });

  // Remember measured heights so a remount (panel switch) lands on the same row without re-estimating.
  useEffect(() => () => saveMeasurementSnapshot(listKey, virtualizer.takeSnapshot()), [virtualizer, listKey]);

  // At another tile size every row on screen has another height: measure them in this commit, not a frame later.
  useLayoutEffect(() => {
    let measured: string | undefined;
    for (const tile of tiles && listEl ? listEl.querySelectorAll<HTMLElement>("[data-index]") : []) {
      if (tile.dataset.index !== measured) virtualizer.measureElement(tile);
      measured = tile.dataset.index;
    }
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
      const request = paging.onNearEnd();
      if (request instanceof Promise) void request.finally(() => (requestedRef.current = false));
    }
  });

  const leaveFocus = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setFocusedKey(undefined);
  };

  // Drawn again when a tile itself changes, not when it only moves: hundreds of small ones can be on screen.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const drawnTiles = useMemo(() => new Map<number, ReactNode>(), [renderRow, tiles?.pictureOnly, tiles?.sharpPx]);
  const drawTile = (index: number) => {
    if (!drawnTiles.has(index)) drawnTiles.set(index, renderRow(index, tiles));
    return drawnTiles.get(index);
  };
  const drawTiles = ({ width, columnGap, rowGap }: GridTiles) => (
    <>
      {/* Heights change while scrolling. Only empty elements carry them: a new inline style restyles all it contains. */}
      <div style={{ height: virtualizer.getTotalSize() }} />
      <div
        className="absolute inset-x-0 top-0 grid"
        style={{
          gridTemplateColumns: `repeat(${perRow}, ${width === undefined ? "minmax(0, 1fr)" : `${width}px`})`,
          justifyContent: "space-evenly",
          gap: `${rowGap}px ${columnGap}px`,
        }}
      >
        {items.flatMap((row, position) => {
          const first = row.index * perRow;
          const cells = Array.from({ length: Math.min(perRow, count - first) }, (_, offset) => {
            const key = getItemKey(first + offset);
            return (
              // Every tile is as tall as its row, so one a row is measured.
              <div
                key={key}
                ref={offset === 0 ? virtualizer.measureElement : undefined}
                data-index={row.index}
                className="grid min-w-0"
                onFocus={() => setFocusedKey(key)}
                onBlur={leaveFocus}
              >
                {drawTile(first + offset)}
              </div>
            );
          });
          // Rows that are not drawn keep their room: those above the view, and those up to a pinned row away from it.
          const above = items[position - 1];
          const undrawn = above ? row.start - above.end - rowGap : row.start - virtualizer.options.scrollMargin;
          if (undrawn > rowGap)
            cells.unshift(
              <div
                key={above ? `skipped:${row.index}` : "above"}
                className="col-span-full"
                style={{ height: undrawn - rowGap }}
              />,
            );
          return cells;
        })}
      </div>
    </>
  );

  return (
    <div
      ref={setListEl}
      data-virtual-list
      data-count={rowCount}
      role={asList && perRow === 1 && !tiles ? "list" : undefined}
      className={className}
      style={{ position: "relative", height: tiles ? undefined : virtualizer.getTotalSize() }}
    >
      {tiles
        ? drawTiles(tiles)
        : items.map((virtualRow) => {
            const first = virtualRow.index * perRow;
            return (
              <div
                key={virtualRow.key}
                ref={virtualizer.measureElement}
                data-index={virtualRow.index}
                data-last={virtualRow.index === rowCount - 1 || undefined}
                role={asList && perRow === 1 ? "listitem" : undefined}
                aria-posinset={asList && perRow === 1 ? first + 1 : undefined}
                aria-setsize={asList && perRow === 1 ? count : undefined}
                onFocus={() => setFocusedKey(virtualRow.key)}
                onBlur={leaveFocus}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  transform: `translateY(${virtualRow.start - virtualizer.options.scrollMargin}px)`,
                  ...(perRow > 1 && {
                    display: "grid",
                    gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))`,
                    columnGap: gap,
                  }),
                }}
              >
                {perRow === 1
                  ? renderRow(first)
                  : Array.from({ length: Math.min(perRow, count - first) }, (_, offset) => (
                      <Fragment key={getItemKey(first + offset)}>{renderRow(first + offset)}</Fragment>
                    ))}
              </div>
            );
          })}
    </div>
  );
}
