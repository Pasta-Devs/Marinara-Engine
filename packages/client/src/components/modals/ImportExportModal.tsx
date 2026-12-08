// ──────────────────────────────────────────────
// Shared Modal: Unified Import / Export Choice + Item Picker
// ──────────────────────────────────────────────
import { useMemo, useState } from "react";
import { ArrowLeft, Download, Search, Upload, X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Modal } from "../ui/Modal";
import { Checkbox } from "../ui/Checkbox";
import { cn } from "../../lib/utils";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";

export interface ImportExportItem {
  id: string;
  name: string;
  subtitle?: string;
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
  /** Exportable items shown in the Export picker step. */
  items: ImportExportItem[];
  /** Called when the user picks Import (closes this modal and opens the panel's dropzone modal). */
  onImport: () => void;
  /** Called when the user confirms selected item IDs in the Export picker step. */
  onExport: (selectedIds: string[]) => void;
  /** Label for the Export picker step title. */
  exportTitle?: string;
  /** True while an export is already running. */
  exporting?: boolean;
}

export function ImportExportModal({
  open,
  onClose,
  title,
  description,
  importDescription,
  exportDescription,
  importDisabledReason,
  items,
  onImport,
  onExport,
  exportTitle,
  exporting = false,
}: ImportExportModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const [step, setStep] = useState<"choice" | "export">("choice");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [search, setSearch] = useState("");

  const handleClose = () => {
    setStep("choice");
    setSelectedIds(new Set());
    setSearch("");
    onClose();
  };

  const query = search.trim().toLowerCase();
  const visibleItems = useMemo(() => {
    if (!query) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        (item.subtitle ? item.subtitle.toLowerCase().includes(query) : false),
    );
  }, [items, query]);

  const allVisibleSelected = visibleItems.length > 0 && visibleItems.every((item) => selectedIds.has(item.id));
  const selectedArray = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)).map((item) => item.id),
    [items, selectedIds],
  );
  const exportBlocked = items.length === 0 || exporting;

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const item of visibleItems) next.delete(item.id);
      } else {
        for (const item of visibleItems) next.add(item.id);
      }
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
            <button
              type="button"
              onClick={() => {
                setStep("choice");
                setSearch("");
              }}
              className={SHEET_BUTTON_QUIET}
            >
              <ArrowLeft size="0.75rem" />
              {localizeUi("ui.modals.importExport.back")}
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={handleClose} className={SHEET_BUTTON_QUIET}>
                {localizeUi("chat.delete.dialog.cancel")}
              </button>
              <button
                type="button"
                disabled={selectedArray.length === 0 || exporting}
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
              onClick={() => setStep("export")}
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
                  {items.length === 0 ? localizeUi("ui.modals.importExport.nothingToExport") : exportDescription}
                </span>
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {items.length > 5 && (
            <div className="relative">
              <Search
                size="0.8125rem"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
              />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={localizeUi("ui.modals.importExport.searchItems")}
                aria-label={localizeUi("ui.modals.importExport.searchItems")}
                className="mari-chrome-field h-9 w-full py-0 pl-8 pr-3 text-xs"
              />
            </div>
          )}

          <div className="flex items-center justify-between px-1 text-xs">
            <label className="flex cursor-pointer items-center gap-2 font-medium">
              <Checkbox
                checked={allVisibleSelected}
                disabled={visibleItems.length === 0}
                onChange={toggleAllVisible}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              {localizeUi("ui.panels.profilessection.selectAll")}
            </label>
            <span className="text-[0.6875rem] text-[var(--muted-foreground)]">
              {selectedArray.length} {localizeUi("ui.agents.agenteditor.selected")}
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto rounded-xl border border-[var(--border)] divide-y divide-[var(--border)]">
            {visibleItems.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-[var(--muted-foreground)]">
                {localizeUi("search.panels.noMatches")}
              </p>
            ) : (
              visibleItems.map((item) => {
                const checked = selectedIds.has(item.id);
                return (
                  <label
                    key={item.id}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 px-3 py-2.5 text-xs transition-colors hover:bg-[var(--accent)]/60",
                      checked && "bg-[var(--primary)]/8",
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      onChange={() => toggleItem(item.id)}
                      className="h-4 w-4 shrink-0 accent-[var(--primary)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-[var(--foreground)]">{item.name}</span>
                      {item.subtitle && (
                        <span className="block truncate text-[0.6875rem] text-[var(--muted-foreground)]">
                          {item.subtitle}
                        </span>
                      )}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
