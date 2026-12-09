// ──────────────────────────────────────────────
// Shared Modal: Unified Import / Export Choice + Folder-Aware Export Picker
// ──────────────────────────────────────────────
import { useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Download, Upload, X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Modal } from "../ui/Modal";
import { Checkbox } from "../ui/Checkbox";
import { Spinner } from "../ui/Spinner";
import { PickerFolderList, type PickerFolderItem } from "../ui/PickerFolderList";
import { CharacterPickerList, type CharacterSelectKind } from "../characters/CharacterPickerList";
import type { LibraryFolder } from "../../hooks/use-library-folders";
import { cn } from "../../lib/utils";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET, SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";

export interface ImportExportItem {
  id: string;
  name: string;
  subtitle?: string;
  icon?: ReactNode;
}

export interface ExportPickerRenderProps {
  selectedIds: string[];
  toggleId: (id: string) => void;
  pickGroup: (ids: string[]) => void;
  setSelectedIds: (ids: string[]) => void;
  clearSelection: () => void;
}

interface ImportExportModalProps {
  open: boolean;
  onClose: () => void;
  /** Modal title for the choice step (e.g. "Import / Export Characters"). */
  title: string;
  /** Subtitle above the two choice cards. */
  description?: string;
  /** Description inside the Import choice card. */
  importDescription: string;
  /** Description inside the Export choice card. */
  exportDescription: string;
  /** Optional reason Import is disabled (e.g. Agents when imports are disabled in Settings). */
  importDisabledReason?: string;
  /** Exportable items shown in the default PickerFolderList step. */
  items?: ImportExportItem[];
  /** Optional library folders for grouping items in the default PickerFolderList step. */
  folders?: readonly LibraryFolder[];
  /**
   * Custom picker body for the Export step (e.g. CharacterExportPicker for Characters and Personas,
   * which loads its own lightweight catalog on demand only when the user picks Export).
   */
  renderExportPicker?: (props: ExportPickerRenderProps) => ReactNode;
  /** When using renderExportPicker, marks whether there is nothing to export. */
  exportEmpty?: boolean;
  /** True while an async unfiltered export catalog is loading (blocks selection until ready). */
  exportLoading?: boolean;
  /** Optional error message if loading the export catalog failed. */
  exportError?: string | null;
  /** Retry handler shown when exportError is set. */
  onRetryExportLoad?: () => void;
  /** Called when the user enters the Export step (useful for lazy-loading an unfiltered catalog). */
  onEnterExport?: () => void;
  /** Called when the user picks Import (closes this modal and opens the panel's dropzone modal). */
  onImport: () => void;
  /** Called when the user confirms selected item IDs in the Export picker step. */
  onExport: (selectedIds: string[]) => void;
  /** Label for the Export picker step title. */
  exportTitle?: string;
  /** True while an export is already running. */
  exporting?: boolean;
}

const EMPTY_FOLDERS: readonly LibraryFolder[] = [];

/**
 * Shared Character / Persona export picker combining `CharacterPickerList` (lightweight catalog,
 * avatars, folders, selected pills, virtualization) with a top-level `Select all` toggle.
 */
export function CharacterExportPicker({
  kind,
  selectedIds,
  toggleId,
  pickGroup,
  setSelectedIds,
}: {
  kind: CharacterSelectKind;
  selectedIds: string[];
  toggleId: (id: string) => void;
  pickGroup: (ids: string[]) => void;
  setSelectedIds: (ids: string[]) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <CharacterPickerList
        kind={kind}
        withCharacters={kind === "persona" ? false : undefined}
        multiple
        characterIds={kind === "character" ? selectedIds : undefined}
        personaIds={kind === "persona" ? selectedIds : undefined}
        onPickCharacter={kind === "character" ? toggleId : undefined}
        onPickPersona={
          kind === "persona"
            ? (id) => {
                if (id) toggleId(id);
              }
            : undefined
        }
        onPickGroup={pickGroup}
        autoFocusSearch
        renderHeader={(visibleIds) => {
          if (visibleIds.length === 0) return null;
          const allVisibleSelected = visibleIds.every((id) => selectedSet.has(id));
          return (
            <div className="flex items-center justify-between px-1 py-1 text-xs">
              <label className="flex cursor-pointer items-center gap-2 font-medium">
                <Checkbox
                  checked={allVisibleSelected}
                  onChange={() => {
                    const next = new Set(selectedIds);
                    if (allVisibleSelected) {
                      for (const id of visibleIds) next.delete(id);
                    } else {
                      for (const id of visibleIds) next.add(id);
                    }
                    setSelectedIds(Array.from(next));
                  }}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                {localizeUi("ui.modals.importExport.selectAll")}
              </label>
              <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                {selectedIds.length} {localizeUi("ui.agents.agenteditor.selected")}
              </span>
            </div>
          );
        }}
      />
    </div>
  );
}

export function ImportExportModal({
  open,
  onClose,
  title,
  description,
  importDescription,
  exportDescription,
  importDisabledReason,
  items = [],
  folders = EMPTY_FOLDERS,
  renderExportPicker,
  exportEmpty,
  exportLoading = false,
  exportError = null,
  onRetryExportLoad,
  onEnterExport,
  onImport,
  onExport,
  exportTitle,
  exporting = false,
}: ImportExportModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const [step, setStep] = useState<"choice" | "export">("choice");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const handleClose = () => {
    setStep("choice");
    setSelectedIds(new Set());
    onClose();
  };

  const pickerItems: PickerFolderItem[] = useMemo(
    () =>
      items.map((item) => ({
        id: item.id,
        label: item.name,
        subtitle: item.subtitle,
        searchText: item.subtitle,
        icon: item.icon,
      })),
    [items],
  );

  const selectedArray = useMemo(() => {
    if (renderExportPicker) return Array.from(selectedIds);
    return items.filter((item) => selectedIds.has(item.id)).map((item) => item.id);
  }, [items, renderExportPicker, selectedIds]);

  const isEmpty = exportEmpty ?? items.length === 0;
  const exportBlocked = isEmpty || exporting;

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const pickGroup = (ids: string[]) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
  };

  const modalTitle = step === "export" ? (exportTitle ?? localizeUi("ui.modals.importExport.selectToExport")) : title;

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={modalTitle}
      width="max-w-lg"
      closeButtonClassName="max-sm:hidden"
      footer={
        step === "choice" ? (
          <button type="button" onClick={handleClose} className={SHEET_BUTTON_QUIET}>
            <X size="0.75rem" />
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
        ) : (
          <div className="flex w-full items-center justify-between gap-2">
            <button type="button" onClick={() => setStep("choice")} className={SHEET_BUTTON_QUIET}>
              <ArrowLeft size="0.75rem" />
              {localizeUi("ui.modals.importExport.back")}
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={handleClose} className={SHEET_BUTTON_QUIET}>
                {localizeUi("chat.delete.dialog.cancel")}
              </button>
              <button
                type="button"
                disabled={selectedArray.length === 0 || exporting || exportLoading || Boolean(exportError)}
                onClick={() => {
                  const chosen = selectedArray;
                  handleClose();
                  onExport(chosen);
                }}
                className={SHEET_BUTTON_PRIMARY}
              >
                <Upload size="0.75rem" />
                {localizeUi("ui.modals.importExport.exportCount", { count: selectedArray.length })}
              </button>
            </div>
          </div>
        )
      }
    >
      {step === "choice" ? (
        <div className="space-y-4">
          {description && <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">{description}</p>}
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              aria-disabled={Boolean(importDisabledReason) || undefined}
              title={importDisabledReason}
              onClick={() => {
                handleClose();
                onImport();
              }}
              className={cn(
                "group flex min-h-[8.5rem] flex-col items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/55 p-4 text-left transition-all",
                "hover:border-[var(--primary)]/45 hover:bg-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/35",
                importDisabledReason && "cursor-not-allowed opacity-55",
              )}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--card)] text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors group-hover:text-[var(--primary)]">
                <Download size="1.05rem" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-[var(--foreground)]">
                  {localizeUi("ui.librarytoolbar.import")}
                </span>
                <span className="mt-1 block text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
                  {importDisabledReason ?? importDescription}
                </span>
              </span>
            </button>

            <button
              type="button"
              disabled={exportBlocked}
              onClick={() => {
                onEnterExport?.();
                setStep("export");
              }}
              className={cn(
                "group flex min-h-[8.5rem] flex-col items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)]/55 p-4 text-left transition-all",
                "hover:border-[var(--primary)]/45 hover:bg-[var(--accent)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/35",
                exportBlocked &&
                  "cursor-not-allowed opacity-45 hover:border-[var(--border)] hover:bg-[var(--secondary)]/55",
              )}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--card)] text-[var(--foreground)] ring-1 ring-[var(--border)] transition-colors group-hover:text-[var(--primary)]">
                <Upload size="1.05rem" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-[var(--foreground)]">
                  {localizeUi("ui.characters.spritestab.export")}
                </span>
                <span className="mt-1 block text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
                  {isEmpty ? localizeUi("ui.modals.importExport.nothingToExport") : exportDescription}
                </span>
              </span>
            </button>
          </div>
        </div>
      ) : exportLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--muted-foreground)]">
          <Spinner size="sm" className="text-[var(--primary)]" />
          {localizeUi("ui.modals.importExport.loadingItems")}
        </div>
      ) : exportError ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center text-xs text-[var(--muted-foreground)]">
          <p>{exportError}</p>
          {onRetryExportLoad && (
            <button type="button" onClick={onRetryExportLoad} className={SHEET_BUTTON_SECONDARY}>
              {localizeUi("ui.modals.importExport.retry")}
            </button>
          )}
        </div>
      ) : renderExportPicker ? (
        <div className="flex max-h-[26rem] flex-col overflow-hidden">
          {renderExportPicker({
            selectedIds: selectedArray,
            toggleId: toggleItem,
            pickGroup,
            setSelectedIds: (ids) => setSelectedIds(new Set(ids)),
            clearSelection: () => setSelectedIds(new Set()),
          })}
        </div>
      ) : (
        <div className="flex max-h-[26rem] flex-col overflow-hidden">
          <PickerFolderList
            items={pickerItems}
            folders={folders}
            selectedIds={selectedArray}
            multiple
            showSelectedPills
            onToggle={toggleItem}
            onPickGroup={pickGroup}
            searchLabel={localizeUi("ui.modals.importExport.searchItems")}
            emptyLabel={localizeUi("ui.modals.importExport.nothingToExport")}
            noMatchesLabel={localizeUi("search.panels.noMatches")}
            renderHeader={(visibleIds) => {
              if (visibleIds.length === 0) return null;
              const allVisibleSelected = visibleIds.every((id) => selectedIds.has(id));
              return (
                <div className="flex items-center justify-between px-1 py-1 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 font-medium">
                    <Checkbox
                      checked={allVisibleSelected}
                      onChange={() =>
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          if (allVisibleSelected) {
                            for (const id of visibleIds) next.delete(id);
                          } else {
                            for (const id of visibleIds) next.add(id);
                          }
                          return next;
                        })
                      }
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                    {localizeUi("ui.modals.importExport.selectAll")}
                  </label>
                  <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
                    {selectedArray.length} {localizeUi("ui.agents.agenteditor.selected")}
                  </span>
                </div>
              );
            }}
          />
        </div>
      )}
    </Modal>
  );
}
