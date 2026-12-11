// ──────────────────────────────────────────────
// Shared Modal: Drag-and-drop File Import
// ──────────────────────────────────────────────
import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { CheckCircle, Download, FileJson, XCircle, type LucideIcon } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { Spinner } from "../ui/Spinner";

export interface ImportFileResult {
  filename: string;
  success: boolean;
  message: string;
  details?: string[];
}

export interface ImportFileBadge {
  label: string;
  icon?: LucideIcon;
}

interface ImportFileModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  prompt: string;
  subtitle?: string;
  accept: string;
  multiple?: boolean;
  badges: ImportFileBadge[];
  /**
   * Processes dropped or browsed files. Return result rows to display in the summary list,
   * or `void` / `undefined` when handing off to a downstream review dialog (e.g. Agents).
   */
  onImportFiles: (files: File[]) => Promise<ImportFileResult[] | void>;
  /** Optional extra controls rendered below the dropzone (e.g. Agents' folder / ruleset pickers). */
  extraContent?: ReactNode;
  opaque?: boolean;
}

export function ImportFileModal({
  open,
  onClose,
  title,
  prompt,
  subtitle,
  accept,
  multiple = true,
  badges,
  onImportFiles,
  extraContent,
  opaque,
}: ImportFileModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const inFlightRef = useRef(false);
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const [results, setResults] = useState<ImportFileResult[]>([]);
  const [dragOver, setDragOver] = useState(false);

  const isLoading = status === "loading";

  const reset = () => {
    setStatus("idle");
    setResults([]);
    setDragOver(false);
  };

  const handleClose = () => {
    if (inFlightRef.current) return;
    reset();
    onClose();
  };

  const handleFiles = async (files: File[]) => {
    if (inFlightRef.current || files.length === 0) return;
    inFlightRef.current = true;
    setStatus("loading");
    setResults([]);
    try {
      const nextResults = await onImportFiles(files);
      if (nextResults && nextResults.length > 0) {
        setResults(nextResults);
        setStatus("done");
      } else {
        setStatus("idle");
      }
    } catch (error) {
      setResults([
        {
          filename: files.length === 1 ? files[0]!.name : localizeUi("ui.librarytoolbar.import"),
          success: false,
          message: error instanceof Error ? error.message : localizeUi("ui.modals.importcharactermodal.importFailed"),
        },
      ]);
      setStatus("done");
    } finally {
      inFlightRef.current = false;
    }
  };

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragOver(false);
    if (inFlightRef.current) return;
    void handleFiles(Array.from(event.dataTransfer.files));
  };

  const anySuccess = results.some((result) => result.success);

  return (
    <Modal
      closeButtonClassName="max-sm:hidden"
      open={open}
      onClose={handleClose}
      closeDisabled={isLoading}
      title={title}
      opaque={opaque}
      footer={
        <button type="button" onClick={handleClose} disabled={isLoading} className={SHEET_BUTTON_SECONDARY}>
          {localizeUi("capabilities.actions.close")}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        <button
          type="button"
          disabled={isLoading}
          aria-label={prompt}
          data-import-browse=""
          onDrop={handleDrop}
          onDragOver={(event) => {
            event.preventDefault();
            if (!isLoading) setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onClick={() => fileRef.current?.click()}
          className={`flex w-full cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-all disabled:cursor-not-allowed disabled:opacity-55 ${
            dragOver
              ? "border-[var(--primary)] bg-[var(--primary)]/10"
              : "border-[var(--border)] hover:border-[var(--muted-foreground)] hover:bg-[var(--secondary)]/50"
          }`}
        >
          <Download size="2rem" className={dragOver ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"} />
          <span className="text-sm font-medium">{prompt}</span>
          {subtitle && <span className="text-xs text-[var(--muted-foreground)]">{subtitle}</span>}
          {badges.length > 0 && (
            <span className="flex flex-wrap justify-center gap-2">
              {badges.map((badge) => {
                const Icon = badge.icon ?? FileJson;
                return (
                  <span
                    key={badge.label}
                    className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]"
                  >
                    <Icon size="0.75rem" /> {badge.label}
                  </span>
                );
              })}
            </span>
          )}
        </button>

        <input
          ref={fileRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={isLoading}
          className="hidden"
          onChange={(event) => {
            void handleFiles(Array.from(event.target.files ?? []));
            event.target.value = "";
          }}
        />

        {extraContent}

        {isLoading && (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--secondary)] p-3 text-xs">
            <Spinner size="sm" className="text-[var(--primary)]" />{" "}
            {localizeUi("ui.modals.importconnectionmodal.importing")}
          </div>
        )}

        {status === "done" && results.length > 0 && (
          <div className="flex flex-col gap-2">
            <div
              className={`flex items-center gap-2 rounded-lg border p-3 text-xs ${
                anySuccess
                  ? "border-[var(--border)] bg-[var(--secondary)]/70 text-[var(--foreground)]"
                  : "border-[var(--warning)]/35 bg-[var(--warning)]/10 text-[var(--warning)]"
              }`}
            >
              {anySuccess ? (
                <CheckCircle
                  size="0.875rem"
                  className="shrink-0 text-[var(--marinara-chat-chrome-accent,var(--primary))]"
                />
              ) : (
                <XCircle size="0.875rem" className="shrink-0 text-[var(--warning)]" />
              )}
              {results.filter((result) => result.success).length}{" "}
              {localizeUi("ui.modals.importcharactermodal.succeeded")}{" "}
              {results.filter((result) => !result.success).length} {localizeUi("ui.modals.importcharactermodal.failed")}
            </div>
            <div className="max-h-52 overflow-y-auto rounded-lg border border-[var(--border)]">
              {results.map((result, index) => (
                <div
                  key={`${result.filename}-${index}`}
                  className="flex items-start gap-2 border-b border-[var(--border)] px-3 py-2 text-xs last:border-b-0"
                >
                  {result.success ? (
                    <CheckCircle
                      size="0.8125rem"
                      className="mt-0.5 shrink-0 text-[var(--marinara-chat-chrome-accent,var(--primary))]"
                    />
                  ) : (
                    <XCircle size="0.8125rem" className="mt-0.5 shrink-0 text-[var(--warning)]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="font-medium">{result.filename}</span> —{" "}
                    <span className="text-[var(--muted-foreground)]">{result.message}</span>
                    {result.details && result.details.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-[0.6875rem] text-[var(--muted-foreground)]">
                        {result.details.map((line) => (
                          <li key={line}>• {line}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
