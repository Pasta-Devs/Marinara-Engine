import { Check, Trash2, Upload } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { useTranslation as useUiTranslation } from "react-i18next";

interface SelectionActionBarProps {
  selectedCount: number;
  /** Whether every selectable item in the current list is selected (used with `onToggleSelectAll`). */
  allSelected?: boolean;
  /** Toggles selecting or clearing all selectable items in the panel from the sticky header. */
  onToggleSelectAll?: () => void;
  /** Optional extra button rendered inline before Export (for 3-button bars such as Move | Export | Delete). */
  extraAction?: ReactNode;
  /** Optional actions row rendered above Export | Delete (for 4–5 button bars to prevent truncation). */
  secondaryActions?: ReactNode;
  onExport: () => void;
  onDelete: () => void;
  /** Exits Select mode from the sticky action bar without scrolling back to the toolbar. */
  onDone?: () => void;
  deleteTone?: "accent" | "danger";
  exportDisabled?: boolean;
  deleteDisabled?: boolean;
  /** True while a bulk mutation (delete, move, enable/disable) is actively in flight. */
  busy?: boolean;
  exporting?: boolean;
  placement?: "sticky" | "panel";
  className?: string;
}

export function SelectionActionBar({
  selectedCount,
  allSelected = false,
  onToggleSelectAll,
  extraAction,
  secondaryActions,
  onExport,
  onDelete,
  onDone,
  deleteTone = "danger",
  exportDisabled = false,
  deleteDisabled = false,
  busy = false,
  exporting = false,
  placement = "sticky",
  className,
}: SelectionActionBarProps) {
  const { t: localizeUi } = useUiTranslation();
  const isPanelFooter = placement === "panel";
  const actionInFlight = exporting || busy;

  const actionBar = (
    <div
      className={cn(
        isPanelFooter
          ? "mari-selection-action-bar fixed bottom-0 right-0 z-[60] w-[min(var(--mari-right-panel-width,20rem),100vw)] px-3 pb-[calc(0.625rem+var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))] pt-2.5"
          : "mari-selection-action-bar sticky bottom-0 z-20 -mx-3 mt-auto px-3 py-2.5",
        className,
      )}
    >
      <div
        className={cn(
          "mb-2 flex items-center gap-2 text-[0.6875rem] font-medium text-[var(--muted-foreground)]",
          onDone || onToggleSelectAll ? "justify-between" : "justify-center",
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          {onToggleSelectAll && (
            <button
              type="button"
              role="checkbox"
              aria-checked={allSelected}
              disabled={actionInFlight}
              onClick={onToggleSelectAll}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-7"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors",
                  allSelected
                    ? "border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-button-text-active)]"
                    : "border-[var(--muted-foreground)]/40 bg-[var(--secondary)] text-transparent",
                )}
              >
                {allSelected && <Check size="0.75rem" />}
              </span>
              <span>{localizeUi("ui.modals.importExport.selectAll")}</span>
            </button>
          )}
          <span className="truncate">
            {selectedCount} {localizeUi("ui.agents.agenteditor.selected")}
          </span>
        </div>
        {onDone && (
          <button
            type="button"
            onClick={onDone}
            disabled={actionInFlight}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2.5 text-[0.6875rem] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] disabled:opacity-45 sm:min-h-7 sm:py-0.5"
          >
            <Check size="0.75rem" />
            {localizeUi("ui.librarytoolbar.done")}
          </button>
        )}
      </div>
      {secondaryActions && <div className="mb-2 flex gap-2">{secondaryActions}</div>}
      <div className="flex gap-2">
        {extraAction}
        <button
          type="button"
          onClick={onExport}
          disabled={selectedCount === 0 || exportDisabled || exporting}
          className="mari-chrome-control flex-1 px-3 py-2 text-xs"
        >
          <Upload size="0.75rem" />
          {localizeUi("ui.characters.spritestab.export")}
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={selectedCount === 0 || deleteDisabled || exporting}
          className={cn(
            "mari-chrome-control flex-1 px-3 py-2 text-xs",
            deleteTone === "danger" ? "mari-chrome-control--danger" : "mari-chrome-control--primary",
          )}
        >
          <Trash2 size="0.75rem" />
          {localizeUi("lorebook.editor.batch.delete")}
        </button>
      </div>
    </div>
  );

  if (isPanelFooter) {
    return (
      <>
        <div
          aria-hidden="true"
          className={cn(
            "shrink-0",
            secondaryActions
              ? "h-[calc(8.5rem+var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))]"
              : "h-[calc(6rem+var(--mari-safe-area-inset-bottom,env(safe-area-inset-bottom)))]",
          )}
        />
        {actionBar}
      </>
    );
  }

  return actionBar;
}
