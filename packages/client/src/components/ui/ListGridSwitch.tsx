import { LayoutGrid, List } from "lucide-react";
import { useTranslation } from "react-i18next";

/** A joined pair of buttons that switches a collection between a list and a grid. */
export function ListGridSwitch({ grid, onChange }: { grid: boolean; onChange: (grid: boolean) => void }) {
  const { t } = useTranslation();
  return (
    // `!`: the unlayered .mari-chrome-segmented heights (sized for full-width action rows) beat plain utilities.
    <div
      className="mari-chrome-segmented mari-chrome-segmented--two !min-h-0 w-14"
      role="group"
      data-list-grid-switch=""
    >
      {[false, true].map((isGrid) => {
        const Icon = isGrid ? LayoutGrid : List;
        const label = t(isGrid ? "ui.gameAssets.toolbar.gridView" : "ui.gameAssets.toolbar.listView");
        return (
          <button
            key={String(isGrid)}
            type="button"
            className="mari-chrome-segmented__button !min-h-6 [@media(pointer:coarse)]:!min-h-8"
            aria-pressed={grid === isGrid}
            aria-label={label}
            title={label}
            data-library-view={isGrid ? "grid" : "list"}
            onClick={() => onChange(isGrid)}
          >
            <Icon size="0.75rem" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
