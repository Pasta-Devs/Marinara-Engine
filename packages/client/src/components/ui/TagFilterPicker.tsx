// ──────────────────────────────────────────────
// TagFilterPicker: compact toolbar trigger that opens a searchable PickerWindow
// over all library tags with tri-state cycling (Off -> Include -> Exclude -> Off),
// All (AND) / Any (OR) matching, selected filter pills, and an optional delete-tag action.
// ──────────────────────────────────────────────
import { useMemo } from "react";
import { Tag, Trash2, X } from "lucide-react";
import { useEngineTranslation } from "../../localization/use-engine-translation";
import { cn } from "../../lib/utils";
import { cycleTagFilter, type TagMatchMode } from "../../lib/tag-filter";
import { PickerChevron, useFieldWindow } from "./PickerField";
import { PickerFolderList, type PickerFolderItem } from "./PickerFolderList";
import type { PickerSelectedPill } from "./PickerParts";
import { PickerWindow } from "./PickerWindow";

const NO_FOLDERS = [] as const;

export interface TagFilterPickerProps {
  tags: readonly string[];
  includedTags: readonly string[];
  excludedTags: readonly string[];
  matchMode: TagMatchMode;
  onChange: (next: { includedTags: string[]; excludedTags: string[] }) => void;
  onMatchModeChange: (mode: TagMatchMode) => void;
  /** Optional handler to delete a tag from all items in the library. Renders a subtle trailing trash icon on each row. */
  onDeleteTag?: (tag: string) => void;
  /** Trigger button class override; defaults to compact panel chrome control. */
  triggerClassName?: string;
  /** Optional data-* attributes on the trigger button. */
  triggerData?: Record<`data-${string}`, string | undefined>;
  disabled?: boolean;
}

export function TagFilterPicker({
  tags,
  includedTags,
  excludedTags,
  matchMode,
  onChange,
  onMatchModeChange,
  onDeleteTag,
  triggerClassName,
  triggerData,
  disabled,
}: TagFilterPickerProps) {
  const { t } = useEngineTranslation();
  const { open, triggerRef, close, toggle } = useFieldWindow(disabled);
  const activeCount = includedTags.length + excludedTags.length;

  const items = useMemo((): PickerFolderItem[] => tags.map((tag) => ({ id: tag, label: tag })), [tags]);

  // Match row state case-insensitively so variants like "action" and "Action" stay consistent with cycleTagFilter.
  const { rowSelectedIds, rowExcludedIds } = useMemo(() => {
    const lowerIncluded = new Set(includedTags.map((tag) => tag.toLowerCase()));
    const lowerExcluded = new Set(excludedTags.map((tag) => tag.toLowerCase()));
    return {
      rowSelectedIds: tags.filter((tag) => lowerIncluded.has(tag.toLowerCase())),
      rowExcludedIds: tags.filter((tag) => lowerExcluded.has(tag.toLowerCase())),
    };
  }, [tags, includedTags, excludedTags]);

  const selectedPills = useMemo((): PickerSelectedPill[] => {
    const includePills: PickerSelectedPill[] = includedTags.map((tag) => ({
      id: `in:${tag}`,
      label: tag,
      tone: "include",
      removeLabel: t("ui.tagfilter.removeFilter", { tag }),
      onRemove: () =>
        onChange({ includedTags: includedTags.filter((item) => item !== tag), excludedTags: [...excludedTags] }),
    }));
    const excludePills: PickerSelectedPill[] = excludedTags.map((tag) => ({
      id: `ex:${tag}`,
      label: t("ui.tagfilter.excludedTagLabel", { tag }),
      tone: "exclude",
      removeLabel: t("ui.tagfilter.removeFilter", { tag }),
      onRemove: () =>
        onChange({ includedTags: [...includedTags], excludedTags: excludedTags.filter((item) => item !== tag) }),
    }));
    return [...includePills, ...excludePills];
  }, [includedTags, excludedTags, onChange, t]);

  const handleToggleTag = (tag: string) => {
    const next = cycleTagFilter(tag, includedTags, excludedTags);
    onChange({ includedTags: next.included, excludedTags: next.excluded });
  };

  const handleClear = () => onChange({ includedTags: [], excludedTags: [] });

  const windowTitle =
    activeCount > 0 ? t("ui.tagfilter.activeTagsCount", { count: activeCount }) : t("ui.characters.metadatatab.tags");

  const matchModeBar = (
    <div className="mx-2 mt-2 flex items-center gap-1.5">
      <div
        role="group"
        aria-label={t("ui.tagfilter.matchModeLabel")}
        className="flex flex-1 rounded-lg ring-1 ring-[var(--border)]"
      >
        <button
          type="button"
          aria-pressed={matchMode === "all"}
          onClick={() => onMatchModeChange("all")}
          className={cn(
            "flex-1 whitespace-nowrap rounded-l-lg px-2.5 py-1.5 text-[0.6875rem] font-medium transition-colors max-sm:min-h-10 max-sm:text-[13px]",
            matchMode === "all"
              ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
              : "text-[var(--muted-foreground)] hover:bg-foreground/[0.06] hover:text-foreground",
          )}
        >
          {t("ui.tagfilter.matchAll")}
        </button>
        <button
          type="button"
          aria-pressed={matchMode === "any"}
          onClick={() => onMatchModeChange("any")}
          className={cn(
            "flex-1 whitespace-nowrap rounded-r-lg px-2.5 py-1.5 text-[0.6875rem] font-medium transition-colors max-sm:min-h-10 max-sm:text-[13px]",
            matchMode === "any"
              ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
              : "text-[var(--muted-foreground)] hover:bg-foreground/[0.06] hover:text-foreground",
          )}
        >
          {t("ui.tagfilter.matchAny")}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        {...triggerData}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={toggle}
        className={cn(
          triggerClassName ?? "mari-chrome-control mari-chrome-control--compact",
          activeCount > 0 && "mari-chrome-control--selected",
        )}
      >
        <Tag size="0.625rem" className="shrink-0" />
        <span>
          {activeCount > 0
            ? t("ui.tagfilter.activeTagsCount", { count: activeCount })
            : t("ui.panels.backgroundpicker.tagsValue1", { value1: tags.length })}
        </span>
        <PickerChevron open={open} />
      </button>

      {open && (
        <PickerWindow title={windowTitle} anchorRef={triggerRef} onClose={close}>
          <PickerFolderList
            items={items}
            folders={NO_FOLDERS}
            selectedIds={rowSelectedIds}
            excludedIds={rowExcludedIds}
            multiple
            onToggle={handleToggleTag}
            searchLabel={t("ui.botBrowser.botbrowserview.searchTags")}
            emptyLabel={t("ui.lorebooks.linkedresourcepicker.noMatches")}
            noMatchesLabel={t("ui.lorebooks.linkedresourcepicker.noMatches")}
            headerSlot={matchModeBar}
            selectedPills={selectedPills}
            selectedPillsTrailing={
              activeCount > 0 ? (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex h-7 items-center gap-1 rounded-full px-2 text-[0.6875rem] font-medium text-[var(--destructive)] hover:bg-[var(--destructive)]/15 max-sm:h-9 max-sm:text-[13px]"
                >
                  {t("lorebook.editor.batch.clear")}
                </button>
              ) : undefined
            }
            renderRowAction={
              onDeleteTag
                ? (item) => (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        onDeleteTag(item.id);
                      }}
                      title={t("ui.panels.characterspanel.deleteTagValue1", { value1: item.label })}
                      aria-label={t("ui.panels.characterspanel.deleteTagValue1", { value1: item.label })}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--muted-foreground)] opacity-35 transition-opacity hover:bg-[var(--destructive)]/15 hover:text-[var(--destructive)] hover:opacity-100 focus-visible:opacity-100 max-md:h-11 max-md:w-11 max-md:opacity-75"
                    >
                      <Trash2 size="0.75rem" />
                    </button>
                  )
                : undefined
            }
          />
        </PickerWindow>
      )}
    </>
  );
}

/** Compact row of active include/exclude tag filter chips shown in the panel toolbar when filters are active. */
export function TagFilterActiveChips({
  includedTags,
  excludedTags,
  matchMode,
  onChange,
  onClear,
  className,
}: {
  includedTags: readonly string[];
  excludedTags: readonly string[];
  matchMode: TagMatchMode;
  onChange: (next: { includedTags: string[]; excludedTags: string[] }) => void;
  onClear?: () => void;
  className?: string;
}) {
  const { t } = useEngineTranslation();
  const activeCount = includedTags.length + excludedTags.length;
  if (activeCount === 0) return null;

  const handleClear = onClear ?? (() => onChange({ includedTags: [], excludedTags: [] }));

  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      {includedTags.length > 1 && (
        <span className="px-1 text-[0.625rem] font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
          {matchMode === "all" ? t("ui.tagfilter.modeAllShort") : t("ui.tagfilter.modeAnyShort")}
        </span>
      )}
      {includedTags.map((tag) => (
        <button
          key={`in:${tag}`}
          type="button"
          onClick={() =>
            onChange({ includedTags: includedTags.filter((item) => item !== tag), excludedTags: [...excludedTags] })
          }
          aria-label={t("ui.tagfilter.removeFilter", { tag })}
          className="mari-chrome-control mari-chrome-control--compact mari-chrome-control--selected gap-1"
        >
          <span className="max-w-36 truncate">{tag}</span>
          <X size="0.625rem" className="shrink-0 opacity-75" />
        </button>
      ))}
      {excludedTags.map((tag) => (
        <button
          key={`ex:${tag}`}
          type="button"
          onClick={() =>
            onChange({ includedTags: [...includedTags], excludedTags: excludedTags.filter((item) => item !== tag) })
          }
          aria-label={t("ui.tagfilter.removeFilter", { tag })}
          className="mari-chrome-control mari-chrome-control--compact mari-chrome-control--danger gap-1"
        >
          <span className="max-w-36 truncate">{t("ui.tagfilter.excludedTagLabel", { tag })}</span>
          <X size="0.625rem" className="shrink-0 opacity-75" />
        </button>
      ))}
      {activeCount > 1 && (
        <button
          type="button"
          onClick={handleClear}
          className="mari-chrome-control mari-chrome-control--compact mari-chrome-control--danger"
        >
          <X size="0.5rem" /> {t("lorebook.editor.batch.clear")}
        </button>
      )}
    </div>
  );
}
