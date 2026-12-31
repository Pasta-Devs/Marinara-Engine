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
import { useOverhaulLook } from "../../stores/overhaul.store";
import {
  ImportTagChecks,
  importTagsBody,
  OvImportDrop,
  useImportTagChoice,
  type ImportTagChoice,
} from "./ImportTagChecks";
import { Spinner } from "../ui/Spinner";
import {
  describePresetImport,
  presetSizesPatch,
  presetSizesUndoPatch,
  type ConnectionSizesPatch,
  type STPresetImportResult,
} from "../../lib/st-import-report";
import { formatZipReadError, isZipFile, readFilesFromZip } from "../../lib/read-zip-text";
import { useConnections, useUpdateConnection } from "../../hooks/use-connections";
import {
  filterLanguageGenerationConnections,
  isConnectionFlagTrue,
  type ConnectionProviderLike,
} from "../../lib/connection-filters";
import { Select } from "../ui/Select";

interface Props {
  open: boolean;
  onClose: () => void;
  /** The opener's Tag imported / Tag source choice (Settings › Data); both on when left out. */
  importTags?: ImportTagChoice;
}

export function ImportPresetModal({ open, onClose, importTags: initialImportTags }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "done">("idle");
  const [results, setResults] = useState<
    Array<{ filename: string; success: boolean; message: string; details?: string[]; sizes?: ConnectionSizesPatch }>
  >([]);
  const [dragOver, setDragOver] = useState(false);
  const qc = useQueryClient();
  const importTags = useImportTagChoice(initialImportTags);
  const overhaulActive = useOverhaulLook();

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setStatus("loading");
    setResults([]);

    const nextResults: Array<{
      filename: string;
      success: boolean;
      message: string;
      details?: string[];
      sizes?: ConnectionSizesPatch;
    }> = [];

    // A ZIP brings its preset JSON files in one go.
    const expandedFiles: File[] = [];
    for (const file of files) {
      if (!isZipFile(file)) {
        expandedFiles.push(file);
        continue;
      }
      try {
        const unpacked = await readFilesFromZip(file, [".json"]);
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
              ...importTagsBody(importTags.choice),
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

        const data = await api.post<STPresetImportResult & { success: boolean; error?: string }>("/import/st-preset", {
          ...json,
          ...importTagsBody(importTags.choice),
          __filename: file.name.replace(/\.json$/i, ""),
          timestampOverrides: {
            createdAt: file.lastModified,
            updatedAt: file.lastModified,
          },
        });
        if (data.success) decisionImports.note(file.name, json);
        const sizes = data.success ? presetSizesPatch(data.leftOutValues) : null;
        nextResults.push({
          ...(sizes ? { sizes } : {}),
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
        {overhaulActive ? (
          <OvImportDrop
            types={localizeUi("ui.modals.importtags.typesJsonZip")}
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
              {localizeUi("ui.modals.importpresetmodal.dropOneOrMorePresetFilesHereOrClick")}
            </p>
            <span className="flex items-center gap-1 rounded-full bg-[var(--secondary)] px-2.5 py-1 text-xs text-[var(--muted-foreground)]">
              <FileJson size="0.75rem" /> {localizeUi("ui.modals.importcharactermodal.json")}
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
                    {result.details?.map((line) => (
                      <div key={line} className="text-[var(--muted-foreground)]">
                        {line}
                      </div>
                    ))}
                    {result.sizes ? <PresetSizesApply patch={result.sizes} /> : null}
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

type SizesConnection = ConnectionProviderLike & {
  id?: unknown;
  name?: unknown;
  model?: unknown;
  maxTokensOverride?: unknown;
  maxContext?: unknown;
};

/**
 * Presets hold no token limits, so the file's response and context sizes are offered for a Model here, inline: pick
 * one (the Main model first) and Apply. Nothing is applied on its own, and Undo puts the Model's values back
 * (QC panel 4, #6).
 */
export function PresetSizesApply({ patch }: { patch: ConnectionSizesPatch }) {
  const { t: localizeUi } = useUiTranslation();
  const { data: connections } = useConnections();
  const updateConnection = useUpdateConnection();
  const models = filterLanguageGenerationConnections((connections ?? []) as SizesConnection[]).filter(
    (connection): connection is SizesConnection & { id: string } => typeof connection.id === "string",
  );
  const main = models.find((connection) => isConnectionFlagTrue(connection.isDefault)) ?? models[0];
  const [picked, setPicked] = useState<string | null>(null);
  const [applied, setApplied] = useState<{ id: string; name: string; undo: ConnectionSizesPatch } | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (models.length === 0) return null;
  const targetId = picked ?? main?.id ?? null;
  const nameOf = (connection: SizesConnection) =>
    (typeof connection.name === "string" && connection.name.trim()) ||
    (typeof connection.model === "string" && connection.model) ||
    localizeUi("ui.import.streport.applySizes.unnamed");
  const run = (id: string, fields: ConnectionSizesPatch, onDone: () => void) => {
    setError(null);
    updateConnection.mutate(
      { id, ...fields },
      {
        onSuccess: onDone,
        onError: (cause) => setError(cause instanceof Error ? cause.message : String(cause)),
      },
    );
  };

  if (applied) {
    return (
      <div className="mt-1.5 flex flex-wrap items-center gap-2" data-preset-sizes-applied="">
        <span className="text-[var(--foreground)]">
          {localizeUi("ui.import.streport.applySizes.done", { model: applied.name })}
        </span>
        <button
          type="button"
          className="font-medium text-[var(--primary)] underline-offset-2 hover:underline disabled:opacity-50"
          disabled={updateConnection.isPending}
          onClick={() => run(applied.id, applied.undo, () => setApplied(null))}
        >
          {localizeUi("ui.import.streport.applySizes.undo")}
        </button>
        {error ? <span className="w-full text-[var(--destructive)]">{error}</span> : null}
      </div>
    );
  }
  return (
    <div className="mt-1.5 flex flex-col gap-1.5 sm:flex-row sm:items-center" data-preset-sizes-apply="">
      <span className="shrink-0">{localizeUi("ui.import.streport.applySizes.label")}</span>
      <Select
        label={localizeUi("ui.import.streport.applySizes.model")}
        className="mari-chrome-field h-11 min-w-0 flex-1 rounded-md px-2.5 text-xs md:h-8"
        value={targetId}
        onChange={(next) => setPicked(next)}
        options={models.map((connection) => ({ value: connection.id, label: nameOf(connection) }))}
      />
      <button
        type="button"
        className={`${SHEET_BUTTON_SECONDARY} shrink-0`}
        disabled={!targetId || updateConnection.isPending}
        onClick={() => {
          const target = models.find((connection) => connection.id === targetId);
          if (!target) return;
          const undo = presetSizesUndoPatch(patch, target);
          run(target.id, patch, () => setApplied({ id: target.id, name: nameOf(target), undo }));
        }}
      >
        {localizeUi("ui.import.streport.applySizes.apply")}
      </button>
      {error ? <span className="text-[var(--destructive)]">{error}</span> : null}
    </div>
  );
}
