import { scrollBehavior } from "../../lib/reduced-motion";
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../../lib/utils";

export interface TabItem<T extends string = string> {
  id: T;
  label: ReactNode;
  /** Shown before the label; a pill tab with an icon stacks it above the label. */
  icon?: ReactNode;
  /** A number shown in the shared count badge, e.g. how many images. */
  count?: number;
  /** Other content after the label, e.g. a status dot. */
  badge?: ReactNode;
  title?: string;
  disabled?: boolean;
  /** Extra attributes for the tab button (data-tour, data-testid, …). */
  buttonProps?: ButtonHTMLAttributes<HTMLButtonElement> & Record<`data-${string}`, string | undefined>;
}

interface TabsProps<T extends string> {
  items: readonly TabItem<T>[];
  value: T;
  onChange: (id: T) => void;
  /** `pill`: segmented track for switching views or modes. `underline`: text tabs for sections inside a sheet or dialog. */
  variant?: "pill" | "underline";
  /** Accessible name of the tab list. */
  label: string;
  /** Gives tabs `id="<idPrefix>-tab-<id>"` and `aria-controls="<idPrefix>-panel-<id>"`. */
  idPrefix?: string;
  /** Pill only: cells per row; more items wrap. Defaults to one row. */
  columns?: number;
  /** Pill only: the icon sits before the label on one line, as in the Download | Open Library row, not above it. */
  inlineIcons?: boolean;
  className?: string;
  tabClassName?: string;
}

/** What the highlight last drew: the tab it sits on, where, and whether it slid there. */
interface Indicator {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  slide: boolean;
}

const SEGMENT_RADIUS = "calc(0.75rem - 1px)";
const SEGMENT_DIVIDER = "1px solid var(--marinara-chat-chrome-button-border)";

/**
 * A pill row, or a grid of rows, reads as one button split into cells: only the outer corners are round, a line
 * parts the cells of a row and another the rows, and the first cell of a row has none on the outer edge. The last
 * cell stretches across the empty places of a row it does not fill, so that row also ends at the track's edge. The
 * sides are logical, so a right-to-left language mirrors them with the grid (inline styles skip the build's CSS
 * lowering). Cells must touch the track: a caller that pads its tab row pads a wrapper, not the track.
 */
function segmentCorners(index: number, count: number, columns: number): CSSProperties {
  const column = index % columns;
  const firstRow = index < columns;
  const lastRow = Math.floor(index / columns) === Math.floor((count - 1) / columns);
  const rowEnd = column === columns - 1 || index === count - 1;
  const round = (outer: boolean) => (outer ? SEGMENT_RADIUS : "0");
  return {
    borderStartStartRadius: round(firstRow && column === 0),
    borderStartEndRadius: round(firstRow && rowEnd),
    borderEndEndRadius: round(lastRow && rowEnd),
    borderEndStartRadius: round(lastRow && column === 0),
  };
}

/** Where the selected tab sits in its row and, for an underline row, which way the row can still scroll. */
function readRow(list: HTMLElement | null, pill: boolean) {
  const tab = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
  if (!list || !tab) return null;
  // A right-to-left row starts at its right edge, and its scrollLeft runs from 0 down to negative values toward its
  // end. `back` is the left arrow and `forward` the right one, so in that row `back` shows the tabs past its end.
  // Negating rather than Math.abs keeps an overscroll bounce past the start (iOS) from counting as scrolled.
  const rtl = !pill && getComputedStyle(list).direction === "rtl";
  const scrolled = rtl ? -list.scrollLeft : list.scrollLeft;
  const hiddenAtStart = !pill && scrolled > 1;
  const hiddenAtEnd = !pill && scrolled < list.scrollWidth - list.clientWidth - 1;
  return {
    id: tab.dataset.tabId ?? "",
    x: tab.offsetLeft,
    y: tab.offsetTop,
    width: tab.offsetWidth,
    height: tab.offsetHeight,
    back: rtl ? hiddenAtEnd : hiddenAtStart,
    forward: rtl ? hiddenAtStart : hiddenAtEnd,
  };
}

/**
 * Scrolls the row, and only the row, until the tab is inside it. scrollIntoView, and focus() without preventScroll,
 * also scroll the page and every panel around the row, so a bar below the fold pulled them down to it. Screen edges
 * give the same delta in a right-to-left row, whose scrollLeft runs negative. A scaled ancestor (a desktop Modal enters
 * at scale(0.97)) shrinks screen pixels, so the delta is divided back into the row's own.
 */
function revealInRow(list: HTMLElement, tab: HTMLElement) {
  const row = list.getBoundingClientRect();
  const box = tab.getBoundingClientRect();
  const scale = row.width / list.offsetWidth || 1;
  if (box.left < row.left) list.scrollLeft += (box.left - row.left) / scale;
  else if (box.right > row.right) list.scrollLeft += (box.right - row.right) / scale;
}

/**
 * Moves keyboard focus to a tab. An underline row is focused without the browser's scroll into view, and the row alone
 * scrolls to show it. A pill grid wraps instead of scrolling, so the browser's own focus scroll shows a tab in a row
 * below the edge of the panel around it.
 */
export function focusTabInRow(list: HTMLElement, tab: HTMLElement, pill: boolean) {
  if (pill) {
    tab.focus();
    return;
  }
  tab.focus({ preventScroll: true });
  revealInRow(list, tab);
}

function segmentCellStyle(index: number, count: number, columns: number): CSSProperties {
  const column = index % columns;
  const emptyAfter = index === count - 1 ? columns - 1 - column : 0;
  return {
    ...segmentCorners(index, count, columns),
    borderInlineStart: column === 0 ? "1px solid transparent" : SEGMENT_DIVIDER,
    borderInlineEnd: "0",
    borderTop: index < columns ? undefined : SEGMENT_DIVIDER,
    gridColumn: emptyAfter > 0 ? `span ${emptyAfter + 1}` : undefined,
  };
}

/**
 * The shared tab bar: one `role="tablist"`; arrow keys, Home and End move and select. The highlight
 * (pill) or bar (underline) slides to the selected tab. An underline row that does not fit scrolls,
 * with a fade and an arrow on the hidden side, and keeps the selected tab in view.
 */
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  variant = "pill",
  label,
  idPrefix,
  columns,
  inlineIcons,
  className,
  tabClassName,
}: TabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const pill = variant === "pill";
  const cellsPerRow = columns ?? items.length;
  const [indicator, setIndicator] = useState<Indicator | null>(null);
  const [overflow, setOverflow] = useState({ back: false, forward: false });
  // The row as the last measure read it, so the observer can tell a callback that moved nothing.
  const measuredRef = useRef("");

  const measure = useCallback(() => {
    const row = readRow(listRef.current, pill);
    measuredRef.current = JSON.stringify(row);
    if (!row) return setIndicator(null);
    const { id, back, forward, ...next } = row;
    // Slide only to a newly selected tab. A resize, or the first draw after the row appears, jumps, so the highlight
    // stays on its tab. A measure that finds nothing moved (the observer's first callback, a scroll) keeps the state,
    // so it cannot cut a running slide short.
    setIndicator((drawn) =>
      drawn?.id === id &&
      drawn.x === next.x &&
      drawn.y === next.y &&
      drawn.width === next.width &&
      drawn.height === next.height
        ? drawn
        : { id, ...next, slide: drawn !== null && drawn.id !== id },
    );
    if (!pill) setOverflow({ back, forward });
  }, [pill]);

  useLayoutEffect(() => {
    measure();
    const list = listRef.current;
    if (!list) return;
    // The observer runs after layout and before paint, but a plain state update from it renders after the paint (later
    // still while the app is busy, as when a window animates its width). Committing it here draws the highlight in the
    // same frame as its tab. flushSync also commits every other render the app has waiting, so only a callback that
    // finds the row moved commits. The first callback after each observe() moves nothing; committing the character
    // editor's waiting render there grew the observed editor content inside it, a "ResizeObserver loop" error (#10105).
    const observer = new ResizeObserver(() => {
      if (JSON.stringify(readRow(list, pill)) !== measuredRef.current) flushSync(measure);
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [measure, pill, value, items]);

  useLayoutEffect(() => {
    if (pill) return;
    const list = listRef.current;
    const tab = list?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (list && tab) revealInRow(list, tab);
  }, [pill, value]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const enabled = items.filter((item) => !item.disabled);
    const index = enabled.findIndex((item) => item.id === value);
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    let next: TabItem<T> | undefined;
    if (step) next = enabled[(index + step + enabled.length) % enabled.length];
    else if (event.key === "Home") next = enabled[0];
    else if (event.key === "End") next = enabled[enabled.length - 1];
    if (!next) return;
    event.preventDefault();
    onChange(next.id);
    const list = listRef.current;
    const tab = list?.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(next.id)}"]`);
    if (list && tab) focusTabInRow(list, tab, pill);
  };

  const scrollBy = (direction: 1 | -1) => {
    const list = listRef.current;
    list?.scrollBy({ left: direction * list.clientWidth * 0.7, behavior: scrollBehavior() });
  };

  const slide = "transition-[transform,width,height,border-radius] duration-200 ease-out motion-reduce:transition-none";
  const list = (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      onScroll={pill ? undefined : measure}
      className={cn(
        "relative",
        pill
          ? "mari-chrome-segmented"
          : "flex min-w-0 gap-4 overflow-x-auto border-b border-[var(--border)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        pill && className,
      )}
      style={pill ? { gridTemplateColumns: `repeat(${cellsPerRow}, minmax(0, 1fr))` } : undefined}
    >
      {indicator && (
        <span
          aria-hidden="true"
          // The highlight takes the corners of the cell it is drawn on (round only where that cell meets the outer
          // edge), so they change in the same frame as the move and ease with it.
          style={
            pill
              ? {
                  transform: `translate(${indicator.x}px, ${indicator.y}px)`,
                  width: indicator.width,
                  height: indicator.height,
                  ...segmentCorners(
                    items.findIndex((item) => item.id === indicator.id),
                    items.length,
                    cellsPerRow,
                  ),
                }
              : { transform: `translateX(${indicator.x}px)`, width: indicator.width }
          }
          className={cn(
            "pointer-events-none absolute left-0 top-0",
            indicator.slide && slide,
            pill
              ? "bg-[var(--marinara-chat-chrome-button-bg-active)] shadow-[inset_0_0_0_1px_var(--marinara-chat-chrome-focus-ring)]"
              : "top-auto bottom-0 h-0.5 rounded-full bg-[var(--primary)]",
          )}
        />
      )}
      {items.map((item, index) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            {...item.buttonProps}
            data-tab-id={item.id}
            id={idPrefix ? `${idPrefix}-tab-${item.id}` : undefined}
            aria-controls={idPrefix && active ? `${idPrefix}-panel-${item.id}` : undefined}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            title={item.title}
            disabled={item.disabled}
            onClick={() => onChange(item.id)}
            style={pill ? segmentCellStyle(index, items.length, cellsPerRow) : undefined}
            className={cn(
              "relative",
              pill
                ? cn(
                    "mari-chrome-segmented__button min-w-0 px-1.5 py-2 text-[0.625rem] leading-normal",
                    // The sliding highlight paints the selected cell once it is measured.
                    indicator && "!bg-transparent !shadow-none",
                    item.icon && !inlineIcons && "flex-col gap-0.5",
                  )
                : cn(
                    "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-0.5 py-2 text-xs font-semibold transition-colors",
                    active
                      ? "text-[var(--foreground)]"
                      : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                    !indicator &&
                      active &&
                      "after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-[var(--primary)]",
                  ),
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-1 focus-visible:ring-offset-[var(--card)] disabled:cursor-not-allowed disabled:opacity-50",
              tabClassName,
            )}
          >
            {item.icon && (
              <span className="inline-flex shrink-0" aria-hidden="true">
                {item.icon}
              </span>
            )}
            <span className={cn("min-w-0", pill && !inlineIcons ? "line-clamp-2 break-words" : "truncate")}>
              {item.label}
            </span>
            {item.count !== undefined && (
              <span
                className={cn(
                  "shrink-0 rounded-full px-1.5 text-[0.625rem] font-semibold tabular-nums leading-4",
                  active
                    ? "bg-[color-mix(in_srgb,var(--primary)_25%,transparent)] text-[var(--foreground)]"
                    : "bg-[color-mix(in_srgb,var(--foreground)_10%,transparent)]",
                )}
              >
                {item.count}
              </span>
            )}
            {item.badge}
          </button>
        );
      })}
    </div>
  );

  if (pill) return list;

  // Mouse aid only: keyboard users move with the arrow keys, so the edge buttons stay out of the tab order.
  const edge = (direction: 1 | -1) => (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={() => scrollBy(direction)}
      className={cn(
        "absolute inset-y-0 bottom-px flex w-10 items-center text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
        direction === 1
          ? "right-0 justify-end bg-gradient-to-l from-[var(--card)] from-50% to-transparent"
          : "left-0 justify-start bg-gradient-to-r from-[var(--card)] from-50% to-transparent",
      )}
    >
      {direction === 1 ? <ChevronRight size="1rem" /> : <ChevronLeft size="1rem" />}
    </button>
  );

  return (
    <div className={cn("relative min-w-0", className)}>
      {list}
      {overflow.back && edge(-1)}
      {overflow.forward && edge(1)}
    </div>
  );
}
