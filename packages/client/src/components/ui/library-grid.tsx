// The grid view of the sidebar libraries: the same rows, drawn as tiles.
import type { ComponentProps } from "react";
import type { LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUIStore, type CardLibraryKind } from "../../stores/ui.store";
import { usePanelListColumns } from "../layout/panel-layout";
import { PanelVirtualList } from "../panels/PanelVirtualList";
import { ListGridSwitch } from "./ListGridSwitch";

/** As many tiles as fit at about this width: two in a narrow sidebar, four in a wide one, more in a floating window. */
const GRID_TILE_PX = 110;
const libraryGridColumns = (width: number) => Math.max(2, Math.floor(width / GRID_TILE_PX));
/** A folder's list is this much narrower than the sidebar's. It counts the same columns, so its tiles match. */
const FOLDER_INDENT_PX = 22;
const folderGridColumns = (width: number) => libraryGridColumns(width + FOLDER_INDENT_PX);

/** A sidebar collection, as list rows or as grid tiles. In the grid, style each row with the classes below. */
export function LibraryList({
  grid,
  listKey,
  estimateSize,
  ...props
}: Omit<ComponentProps<typeof PanelVirtualList>, "columns"> & { grid: boolean }) {
  const listColumns = usePanelListColumns();
  return (
    <PanelVirtualList
      {...props}
      columns={grid ? (listKey.includes(":folder:") ? folderGridColumns : libraryGridColumns) : listColumns}
      // Tiles and rows differ in height, so each view remembers its own measurements.
      listKey={grid ? `grid:${listKey}` : listKey}
      estimateSize={grid ? 130 : estimateSize}
      gap={grid ? 8 : props.gap}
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
  "right-[5cqw] top-[5cqw] h-[15cqw] w-[15cqw] rounded-[4cqw] [&_svg]:h-[9cqw] [&_svg]:w-[9cqw]";
/** The row's picture, filling the top of the card. Merge it after the picture's own classes. */
export const GRID_ART_CLASS =
  "aspect-square h-auto w-full rounded-none text-[36cqw] shadow-none [&_img]:rounded-none [&>*:not([data-character-favorite-indicator])]:rounded-none";
/** The selection box, which sits on the picture in a tile. */
export const GRID_CHECKBOX_CLASS = "absolute left-2 top-2 z-10";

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

/** The heading above a sidebar's items: what they are, how many, and the list/grid switch. */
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
      <Icon size="0.6875rem" />
      <span>
        {label} ({count})
      </span>
      {selected !== undefined && (
        <span className="text-[0.625rem] font-normal normal-case">
          · {selected} {t("ui.panels.npcdefaultvoicepool.selected")}
        </span>
      )}
      <span className="ml-auto">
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
