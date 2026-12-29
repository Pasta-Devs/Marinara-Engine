// ──────────────────────────────────────────────
// Modal: Import Lorebook (JSON / Markdown / CSV / ZIP)
// ──────────────────────────────────────────────
import { useState, useRef } from "react";
import { createDecisionImportTracker } from "../../lib/decision-import-notice";
import { Modal } from "../ui/Modal";
import { lorebookKeys } from "../../hooks/use-lorebooks";
import { SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { Download, FileJson, CheckCircle, XCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api-client";
import { useTranslation as useUiTranslation } from "react-i18next";
import { useOverhaulLook } from "../../stores/overhaul.store";
import {
  ImportTagChecks,
  importTagsBody,
  OvImportDrop,
  useImportTagChoice,
  type ImportTagChoice,
} from "./ImportTagChecks";
import { Spinner } from "../ui/Spinner";
import { describeLorebookImport, type LorebookImportNote } from "../../lib/st-import-report";
import { formatZipReadError, isZipFile, readFilesFromZip } from "../../lib/read-zip-text";

interface Props {
  open: boolean;
  onClose: () => void;
  /** The opener's Tag imported / Tag source choice (Settings › Data); both on when left out. */
  importTags?: ImportTagChoice;
}

export function ImportLorebookModal({ open, onClose, importTags: initialImportTags }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const [results, setResults] = useState<Array<{ filename: string; success: boolean; message: string }>>([]);
  const [dragOver, setDragOver] = useState(false);
  const qc = useQueryClient();
  const importTags = useImportTagChoice(initialImportTags);
  const overhaulActive = useOverhaulLook();

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setStatus("loading");
    setResults([]);

    const nextResults: Array<{ filename: string; success: boolean; message: string }> = [];
    // A ZIP brings its lorebook files (JSON, Markdown, CSV) in one go.
    const expandedFiles: File[] = [];
    for (const file of files) {
      if (!isZipFile(file)) {
        expandedFiles.push(file);
        continue;
      }
      try {
        const unpacked = await readFilesFromZip(file, [".json", ".md", ".csv"]);
        if (unpacked.length > 0) expandedFiles.push(...unpacked);
        else
          nextResults.push({
            filename: file.name,
            success: false,
            message: localizeUi("ui.modals.import.zipNoMatchingFiles"),
          });
      } catch (error) {
        nextResults.push({ filename: file.name, success: false, message: formatZipReadError(error, localizeUi) });
      }
    }

    const decisionImports = createDecisionImportTracker();
    for (const file of expandedFiles) {
      try {
        const text = await file.text();
        const lower = file.name.toLowerCase();
        if (lower.endsWith(".md") || lower.endsWith(".csv")) {
          await api.post("/lorebooks/import-text", {
            name: file.name.replace(/\.(md|csv)$/i, "").trim() || file.name,
            format: lower.endsWith(".csv") ? "csv" : "markdown",
            text,
            duplicateMode: "skip",
          });
          nextResults.push({
            filename: file.name,
            success: true,
            message: localizeUi("ui.modals.importlorebook.imported"),
          });
          continue;
        }
        const json = JSON.parse(text) as Record<string, unknown>;
        decisionImports.note(file.name, json);

        const isMarinaraLorebook = json.type === "marinara_lorebook" && json.version === 1;
        const endpoint = isMarinaraLorebook ? "/import/marinara" : "/import/st-lorebook";
        const payload = isMarinaraLorebook
          ? {
              ...json,
              timestampOverrides: {
                createdAt: file.lastModified,
                updatedAt: file.lastModified,
              },
            }
          : {
              ...json,
              __filename: file.name.replace(/\.json$/i, ""),
              timestampOverrides: {
                createdAt: file.lastModified,
                updatedAt: file.lastModified,
              },
            };

        const data = await api.post<{
          success: boolean;
          error?: string;
          entriesImported?: number;
          notes?: LorebookImportNote[];
          scanSettings?: "recursionOn" | "defaults";
          linkedCharacters?: string[];
        }>(endpoint, {
          ...payload,
          ...importTagsBody(importTags.choice),
        });
        // How many entries came in, and any SillyTavern placement moved to the closest one here.
        const lines = data.success ? describeLorebookImport(data, localizeUi) : [];
        nextResults.push({
          filename: file.name,
          success: data.success,
          message: data.success
            ? lines.join(" ") || localizeUi("ui.modals.importlorebook.imported")
            : (data.error ?? "Import failed"),
        });
      } catch (error) {
        nextResults.push({
          filename: file.name,
          success: false,
          message: error instanceof Error ? error.message : "Failed to parse file",
        });
      }
    }

    setResults(nextResults);
    decisionImports.notify(nextResults, localizeUi);
    setStatus("done");
    if (nextResults.some((result) => result.success)) {
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleFiles(Array.from(e.dataTransfer.files));
  };

  const reset = () => {
    setStatus("idle");
    setResults([]);
    importTags.reset();
  };

  return (
    <Modal
      closeButtonClassName="max-sm:hidden"
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title={localizeUi("ui.modals.importcharactermodal.importLorebook")}
      footer={
        <button
          onClick={() => {
            reset();
            onClose();
          }}
          className={SHEET_BUTTON_SECONDARY}
        >
          {localizeUi("capabilities.actions.close")}
        </button>
      }
    >
      <div className="flex flex-col gap-4">
        {overhaulActive ? (
          <OvImportDrop
            types={localizeUi("ui.modals.importtags.typesLorebook")}
            dragOver={dragOver}
            setDragOver={setDragOver}
            onFiles={(files) => void handleFiles(files)}
            onBrowse={() => fileRef.current?.click()}
          />
        ) : (
          <div
            onDrop={handleDrop}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onClick={() => fileRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed p-8 transition-all ${
              dragOver
                ? "border-[var(--primary)] bg-[var(--primary)]/10"
                : "border-[var(--border)] hover:border-[var(--muted-foreground)] hover:bg-[var(--secondary)]/50"
            }`}
          >
            <Download size="2rem" className={dragOver ? "text-[var(--primary)]" : "text-[var(--muted-foreground)]"} />
            <p className="text-sm font-medium">
              {localizeUi("ui.modals.importlorebookmodal.dropOneOrMoreLorebookFilesHereOrClick")}
            </p>
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.importcharactermodal.json")}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.import.markdown")}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.import.csv")}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.import.zip")}
            </span>
          </div>
        )}
        <ImportTagChecks value={importTags.choice} onChange={importTags.setChoice} sources={["ST", "Marinara"]} />

        <input
          ref={fileRef}
          type="file"
          accept=".json,.md,.csv,.zip"
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />

        {status === "loading" && (
          <div className="flex items-center gap-2 rounded-lg bg-[var(--secondary)] p-3 text-xs">
            <Spinner size="sm" className="text-[var(--primary)]" />{" "}
            {localizeUi("ui.modals.importconnectionmodal.importing")}
          </div>
        )}
        {status === "done" && results.length > 0 && (
          <div className="flex flex-col gap-2">
            <div
              className={`flex items-center gap-2 rounded-lg p-3 text-xs ${
                results.some((result) => result.success)
                  ? "bg-emerald-500/10 text-emerald-400"
                  : "bg-[var(--destructive)]/10 text-[var(--destructive)]"
              }`}
            >
              {results.some((result) => result.success) ? <CheckCircle size="0.875rem" /> : <XCircle size="0.875rem" />}
              {localizeUi("ui.modals.importcharactermodal.succeededCount", {
                count: results.filter((result) => result.success).length,
              })}
              {", "}
              {localizeUi("ui.modals.importcharactermodal.failedCount", {
                count: results.filter((result) => !result.success).length,
              })}
            </div>
            <div className="max-h-52 overflow-y-auto rounded-lg border border-[var(--border)]">
              {results.map((result) => (
                <div
                  key={`${result.filename}-${result.message}`}
                  className="flex items-start gap-2 border-b border-[var(--border)] px-3 py-2 text-xs last:border-b-0"
                >
                  {result.success ? (
                    <CheckCircle size="0.8125rem" className="mt-0.5 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle size="0.8125rem" className="mt-0.5 shrink-0 text-[var(--destructive)]" />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-medium">{result.filename}</div>
                    <div className="text-[var(--muted-foreground)]">{result.message}</div>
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
