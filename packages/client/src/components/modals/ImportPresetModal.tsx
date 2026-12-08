// ──────────────────────────────────────────────
// Modal: Import Preset (JSON)
// ──────────────────────────────────────────────
import { useState, useRef } from "react";
import { createDecisionImportTracker } from "../../lib/decision-import-notice";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_SECONDARY } from "../ui/neutral-surface-styles";
import { Download, FileJson, CheckCircle, XCircle } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api-client";
import { getFolderImportEntries, getFolderManifestConfig } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";
import { describePresetImport, type STPresetLeftOut, type STPresetWorldInfo } from "../../lib/st-import-report";
import { isZipFile, readFilesFromZip } from "../../lib/read-zip-text";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ImportPresetModal({ open, onClose }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const [results, setResults] = useState<
    Array<{ filename: string; success: boolean; message: string; details?: string[] }>
  >([]);
  const [dragOver, setDragOver] = useState(false);
  const qc = useQueryClient();

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setStatus("loading");
    setResults([]);

    const nextResults: Array<{ filename: string; success: boolean; message: string; details?: string[] }> = [];
    const expandedFiles: File[] = [];
    for (const file of files) {
      if (isZipFile(file)) {
        try {
          const unpacked = await readFilesFromZip(file, [".json"]);
          if (unpacked.length === 0) {
            nextResults.push({
              filename: file.name,
              success: false,
              message: localizeUi("ui.modals.import.zipNoMatchingFiles"),
            });
          } else {
            expandedFiles.push(...unpacked);
          }
        } catch (error) {
          nextResults.push({
            filename: file.name,
            success: false,
            message: error instanceof Error ? error.message : "Failed to unpack ZIP archive",
          });
        }
      } else {
        expandedFiles.push(file);
      }
    }

    const decisionImports = createDecisionImportTracker();

    for (const file of expandedFiles) {
      try {
        const text = await file.text();
        const json = JSON.parse(text);
        const manifestEntries = getFolderImportEntries(json, ["presets"]);
        const nativePresetEnvelopes = manifestEntries
          .map((entry) => getFolderManifestConfig(entry))
          .filter(
            (entry): entry is Record<string, unknown> =>
              !!entry &&
              typeof entry === "object" &&
              !Array.isArray(entry) &&
              (entry as Record<string, unknown>).type === "marinara_preset",
          );

        if (nativePresetEnvelopes.length > 0) {
          for (const envelope of nativePresetEnvelopes) {
            const data = await api.post<{ success: boolean; error?: string }>("/import/marinara", {
              ...envelope,
              timestampOverrides: {
                createdAt: file.lastModified,
                updatedAt: file.lastModified,
              },
            });
            // Per envelope: a manifest can hold several presets, and only the ones that
            // imported count toward the notice.
            if (data.success) decisionImports.note(file.name, envelope);
            nextResults.push({
              filename: file.name,
              success: data.success,
              message: data.success ? "Imported preset" : (data.error ?? "Import failed"),
            });
          }
          continue;
        }

        const data = await api.post<{
          success: boolean;
          error?: string;
          parametersImported?: string[];
          parametersLeftOut?: STPresetLeftOut[];
          worldInfo?: STPresetWorldInfo;
        }>("/import/st-preset", {
          ...json,
          __filename: file.name.replace(/\.json$/i, ""),
          timestampOverrides: {
            createdAt: file.lastModified,
            updatedAt: file.lastModified,
          },
        });
        if (data.success) decisionImports.note(file.name, json);
        nextResults.push({
          filename: file.name,
          success: data.success,
          message: data.success ? "Imported preset" : (data.error ?? "Import failed"),
          // Which SillyTavern settings came along, and which stay on the connection or have no field here.
          ...(data.success ? { details: describePresetImport(data, localizeUi) } : {}),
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
      qc.invalidateQueries();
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
  };

  return (
    <Modal
      closeButtonClassName="max-sm:hidden"
      open={open}
      onClose={() => {
        reset();
        onClose();
      }}
      title={localizeUi("ui.modals.importpresetmodal.importPreset")}
      footer={
        <button
          type="button"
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
            {localizeUi("ui.modals.importpresetmodal.dropOneOrMorePresetFilesHereOrClick")}
          </p>
          <div className="flex gap-2">
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.importcharactermodal.json")}
            </span>
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.import.zip")}
            </span>
          </div>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".json,.zip"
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
                  ? "bg-[var(--primary)]/10 text-[var(--primary)]"
                  : "bg-[var(--destructive)]/10 text-[var(--destructive)]"
              }`}
            >
              {results.some((result) => result.success) ? <CheckCircle size="0.875rem" /> : <XCircle size="0.875rem" />}
              {results.filter((result) => result.success).length}{" "}
              {localizeUi("ui.modals.importcharactermodal.succeeded")}{" "}
              {results.filter((result) => !result.success).length} {localizeUi("ui.modals.importcharactermodal.failed")}
            </div>
            <div className="max-h-52 overflow-y-auto rounded-lg border border-[var(--border)]">
              {results.map((result) => (
                <div
                  key={`${result.filename}-${result.message}`}
                  className="flex items-start gap-2 border-b border-[var(--border)] px-3 py-2 text-xs last:border-b-0"
                >
                  {result.success ? (
                    <CheckCircle size="0.8125rem" className="mt-0.5 shrink-0 text-[var(--primary)]" />
                  ) : (
                    <XCircle size="0.8125rem" className="mt-0.5 shrink-0 text-[var(--destructive)]" />
                  )}
                  <div className="min-w-0">
                    <div className="truncate font-medium">{result.filename}</div>
                    <div className="text-[var(--muted-foreground)]">{result.message}</div>
                    {result.details?.map((line) => (
                      <div key={line} className="text-[var(--muted-foreground)]">
                        {line}
                      </div>
                    ))}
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
