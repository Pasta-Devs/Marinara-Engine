// The grid view of the sidebar libraries: the same rows, drawn as tiles.
import { useCallback, useRef, type ComponentProps } from "react";
import { Maximize2, type LucideIcon } from "lucide-react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { findScrollParent, readingPlace, returnToPlace, type ReadingPlace } from "../../lib/panel-virtual-list";
import { LIBRARY_GRID_SIZE, useUIStore, type CardLibraryKind } from "../../stores/ui.store";
import { usePanelListColumns } from "../layout/panel-layout";
import { PanelVirtualList, type GridTiles } from "../panels/PanelVirtualList";
import { cn } from "../../lib/utils";
import { ListGridSwitch } from "./ListGridSwitch";
import { Slider } from "./Slider";
import { IconButton } from "./Button";

/** As many tiles as fit at about this width: two in a narrow sidebar, four in a wide one, more in a floating window. */
const GRID_TILE_PX = 110;
const GRID_GAP_PX = 8;
/** A folder's list is this much narrower than the sidebar's. It counts the same columns, so its tiles match. */
const FOLDER_INDENT_PX = 22;
/** Under this width a name and its details no longer fit below the picture. */
const CAPTION_MIN_REM = 5.5;

/** A library's tiles for its list's width. Sized 50%, a tile is half as wide as at 100%; none is wider than the list. */
function libraryTiles(width: number, size: number, indent: number, rem: number): GridTiles {
  const room = width + indent;
  const columns = Math.max(2, Math.floor(room / GRID_TILE_PX));
  if (size === 100) return { perRow: columns, height: 130, columnGap: GRID_GAP_PX, rowGap: GRID_GAP_PX };
  const standard = (room - GRID_GAP_PX * (columns - 1)) / columns;
  const wanted = Math.max(1, Math.min(room, (standard * size) / 100));
  const columnGap = Math.min(GRID_GAP_PX, Math.max(2, (GRID_GAP_PX * size) / 100));
  // The hundredth of a pixel is for rounding, where the tiles fill the row exactly.
  const perRow = Math.max(1, Math.floor((room + columnGap + 0.01) / (wanted + columnGap)));
  // A folder keeps the sidebar's columns, and its tiles shrink only where they would not fit.
  const tile = Math.max(1, Math.min(wanted, (width - columnGap * (perRow - 1)) / perRow));
  const spare = (width - perRow * tile - (perRow - 1) * columnGap) / (perRow + 1);
  const pictureOnly = wanted < CAPTION_MIN_REM * rem;
  return {
    perRow,
    width: tile,
    // The caption is its padding and a line each for the name and the details.
    height: pictureOnly ? tile : tile * 1.1 + 2 * rem,
    columnGap,
    rowGap: Math.min(GRID_GAP_PX, columnGap + Math.max(0, spare)),
    pictureOnly,
    sharpPx: size > 100 ? tile * window.devicePixelRatio : undefined,
  };
}

/**
 * A sidebar collection, as list rows or as grid tiles. In the grid, style each row with the classes below. `renderRow`
 * gets the grid's tiles.
 */
export function LibraryList({
  grid,
  listKey,
  ...props
}: Omit<ComponentProps<typeof PanelVirtualList>, "columns" | "tiles"> & { grid: boolean }) {
  const listColumns = usePanelListColumns();
  const kind = listKey.split(":")[0] as CardLibraryKind;
  const size = useUIStore((s) => s.libraryGridSize[kind] ?? 100);
  // Full screen is for the grid. Its list rows stay one per line, as in the sidebar.
  const full = useUIStore((s) => s.libraryFullscreen === kind);
  const rem = useUIStore((s) => s.fontSize);
  const indent = listKey.includes(":folder:") ? FOLDER_INDENT_PX : 0;
  const tiles = useCallback((width: number) => libraryTiles(width, size, indent, rem), [size, indent, rem]);
  return (
    <PanelVirtualList
      {...props}
      columns={full ? undefined : listColumns}
      tiles={grid ? tiles : undefined}
      // Tiles and rows differ in height, and so do tiles of another size: each remembers its own measurements.
      listKey={grid ? `grid${size}:${listKey}` : listKey}
    />
  );
}

/**
 * Turns a list row into a card. The picture and spacing are sized in `cqw`, a share of the card's width. Text follows
 * it only between rem limits, so it stays readable and obeys the reader's text size. Merge it after the row's own classes.
 */
export const GRID_ROW_CLASS =
  "h-full min-h-0 min-w-0 flex-col items-stretch justify-start gap-0 overflow-hidden rounded-xl border border-[var(--border)] p-0 [container-type:inline-size]";
/** A corner badge on the picture. */
export const GRID_BADGE_CLASS =
  "right-[min(5cqw,10px)] top-[min(5cqw,10px)] h-[min(15cqw,30px)] w-[min(15cqw,30px)] rounded-[min(4cqw,8px)] [&_svg]:h-3/5 [&_svg]:w-3/5";
/** The row's picture, filling the top of the card. Merge it after the picture's own classes. */
export const GRID_ART_CLASS =
  "aspect-square h-auto w-full rounded-none text-[36cqw] shadow-none [&_img]:rounded-none [&>*:not([data-character-favorite-indicator])]:rounded-none";
/** The selection box, which sits on the picture in a tile. */
export const GRID_CHECKBOX_CLASS = "absolute left-2 top-2 z-10";

/**
 * What a card needs once its tile is only the picture, or null while it has room for text. The name is its tooltip and
 * its accessible name. A favorite wears a ring in the star's color. In selection mode the selected cards wear one and
 * the others fade, so nothing covers the picture. `note` is what the card would otherwise mark in another way.
 */
export function pictureOnlyCard(
  tiles: GridTiles | undefined,
  card: { name: string; note?: string | false; favorite?: boolean; selected?: boolean },
) {
  if (!tiles?.pictureOnly) return null;
  const { name, note, favorite, selected } = card;
  const label = note ? `${name} · ${note}` : name;
  return {
    props: { title: label, "aria-label": label, "aria-pressed": selected },
    className: cn(
      "h-auto self-start max-md:min-h-0 rounded-[10%] border-0 [container-type:normal] [&_.mari-avatar-placeholder]:shadow-none! [&_svg]:h-1/2 [&_svg]:w-1/2",
      selected === false && "opacity-40",
      (selected || (favorite && selected === undefined)) && "ring-2 ring-[var(--marinara-chat-chrome-accent)]",
    ),
  };
}

/** The text under a card's picture. A long name takes a second line. */
export function GridCaption({ name, detail }: { name: string; detail?: string | null }) {
  return (
    <span className="block w-full min-w-0 px-[6cqw] py-[5cqw] leading-tight">
      <span
        data-grid-name
        className="line-clamp-2 break-words text-[clamp(0.75rem,9cqw,0.875rem)] font-medium"
        title={name}
      >
        {name}
      </span>
      {detail && (
        <span className="block truncate text-[clamp(0.6875rem,7.5cqw,0.75rem)] text-[var(--muted-foreground)]">
          {detail}
        </span>
      )}
    </span>
  );
}

/** The panel header's full screen button for a card library in grid view. The phone layout already fills the screen. */
export function LibraryFullscreenButton({ panel }: { panel: string }) {
  const { t } = useTranslation();
  const kind = panel === "characters" || panel === "personas" || panel === "lorebooks" ? panel : null;
  const grid = useUIStore((s) => kind !== null && !!s.libraryGridView[kind]);
  const open = useUIStore((s) => s.setLibraryFullscreen);
  if (!kind || !grid) return null;
  return (
    <IconButton
      onClick={() => open(kind)}
      label={t("ui.libraryGrid.fullScreen")}
      size="small"
      data-library-fullscreen={kind}
      // `!`: the unlayered small-button height beats plain utilities.
      className="mari-accent-animated shrink-0 p-1.5 active:scale-90 [@media(pointer:coarse)]:h-11! [@media(pointer:coarse)]:w-11! max-md:hidden!"
    >
      <Maximize2 size="0.875rem" />
    </IconButton>
  );
}

/** Steps of the size slider closer together than this are one move. */
const SLIDER_MOVE_MS = 1000;

/** The grid's picture size. Moving it leaves the reader where they are in the lists. */
function GridSizeSlider({ kind }: { kind: CardLibraryKind }) {
  const { t } = useTranslation();
  const size = useUIStore((s) => s.libraryGridSize[kind] ?? 100);
  const setSize = useUIStore((s) => s.setLibraryGridSize);
  // The percentage needs room that a sidebar's heading does not have; a screen reader and the tooltip still say it.
  const full = useUIStore((s) => s.libraryFullscreen === kind);
  const ref = useRef<HTMLInputElement>(null);
  // The steps of one move go back to the same place, so that they do not add up to a drift.
  const lastStep = useRef<{ place: ReadingPlace; at: number; scrollTop: number } | null>(null);
  return (
    <Slider
      ref={ref}
      value={size}
      min={LIBRARY_GRID_SIZE.min}
      max={LIBRARY_GRID_SIZE.max}
      step={LIBRARY_GRID_SIZE.step}
      onChange={(next) => {
        const slider = ref.current;
        const scroller = slider && findScrollParent(slider);
        if (!scroller) return setSize(kind, next);
        const last = lastStep.current;
        const sameMove =
          last && performance.now() - last.at < SLIDER_MOVE_MS && Math.abs(last.scrollTop - scroller.scrollTop) < 50;
        const place = sameMove ? last.place : readingPlace(scroller, slider);
        // At once, so that the lists are drawn at the new size before the scroll position is set for it.
        flushSync(() => setSize(kind, next));
        returnToPlace(scroller, place);
        lastStep.current = { place, at: performance.now(), scrollTop: scroller.scrollTop };
      }}
      aria-label={t("ui.libraryGrid.pictureSize")}
      aria-valuetext={`${size}%`}
      title={`${t("ui.libraryGrid.pictureSize")}: ${size}%`}
      readout={full ? `${size}%` : undefined}
      rowClassName="min-w-0 normal-case"
      // The thumb shows at rest too: without it the track reads as a progress bar.
      className={cn(
        "min-w-0 shrink [&::-moz-range-thumb]:!opacity-100 [&::-webkit-slider-thumb]:!opacity-100 [@media(pointer:coarse)]:h-11!",
        full ? "w-40" : "w-16",
      )}
    />
  );
}

/** The heading above a sidebar's items: what they are, how many, the grid's picture size and the list/grid switch. */
export function LibrarySectionHeader({
  kind,
  icon: Icon,
  label,
  count,
  selected,
}: {
  kind: CardLibraryKind;
  icon: LucideIcon;
  label: string;
  /** Items shown below, with a "+" while more pages are waiting. */
  count: number | string;
  /** How many are selected, in selection mode. */
  selected?: number;
}) {
  const { t } = useTranslation();
  const grid = useUIStore((s) => !!s.libraryGridView[kind]);
  const toggle = useUIStore((s) => s.toggleLibraryGridView);
  return (
    <div className="flex items-center gap-1.5 px-1 pt-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
      <Icon size="0.6875rem" className="shrink-0" />
      <span className="truncate">
        {label} ({count})
      </span>
      {selected !== undefined && (
        <span className="text-[0.625rem] font-normal normal-case">
          · {t("ui.selection.selectedCount", { count: selected })}
        </span>
      )}
      <span className="ml-auto flex min-w-0 items-center gap-2">
        {grid && <GridSizeSlider kind={kind} />}
        <ListGridSwitch
          grid={grid}
          onChange={(next) => {
            if (next !== grid) toggle(kind);
          }}
        />
      </span>
    </div>
  );
}
