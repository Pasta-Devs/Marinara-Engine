// The grid view of the sidebar libraries: the same rows, drawn as tiles.

/** Three tiles in a sidebar, more once a floating panel window is wide. */
export const libraryGridColumns = (width: number) => Math.max(3, Math.floor(width / 130));

/** Turns a list row into a tile. Merge it after the row's own classes. */
export const GRID_ROW_CLASS = "h-full min-h-0 flex-col items-stretch justify-start gap-1 p-1";
/** The row's picture, filling the tile. Merge it after the picture's own classes. */
export const GRID_ART_CLASS = "aspect-square h-auto w-full";
/** The selection box, which sits on the picture in a tile. */
export const GRID_CHECKBOX_CLASS = "absolute left-2 top-2 z-10";

/** The two lines under a tile's picture. */
export function GridCaption({ name, detail }: { name: string; detail?: string | null }) {
  return (
    <span className="block w-full min-w-0">
      <span data-grid-name className="block truncate text-[0.75rem] font-medium" title={name}>
        {name}
      </span>
      {detail && <span className="block truncate text-[0.625rem] text-[var(--muted-foreground)]">{detail}</span>}
    </span>
  );
}
