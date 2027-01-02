import { useQueryClient } from "@tanstack/react-query";
import { getFolderImportEntries, getFolderManifestConfig } from "@marinara-engine/shared";
import { useTranslation as useUiTranslation } from "react-i18next";
import { createDecisionImportTracker } from "../../lib/decision-import-notice";
import { api } from "../../lib/api-client";
import { describePresetImport, type STPresetLeftOut, type STPresetWorldInfo } from "../../lib/st-import-report";
import { formatZipReadError, isZipFile, readFilesFromZip } from "../../lib/read-zip-text";
import { ImportFileModal, type ImportFileResult } from "./ImportFileModal";

interface Props {
  open: boolean;
  onClose: () => void;
}

/** Left out on purpose for every preset: these belong to the connection. */
const CONNECTION_SIZES: STPresetLeftOut[] = ["maxTokens", "maxContext"];

export function ImportPresetModal({ open, onClose }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const qc = useQueryClient();

  const handleImportFiles = async (files: File[]): Promise<ImportFileResult[]> => {
    const nextResults: ImportFileResult[] = [];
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
            message: formatZipReadError(error, localizeUi),
          });
        }
      } else {
        expandedFiles.push(file);
      }
    }

    const decisionImports = createDecisionImportTracker();

    for (const file of expandedFiles) {
      const fileTitle = file.name.replace(/\.json$/i, "");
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
            const data = await api.post<{ success: boolean; error?: string; name?: string }>("/import/marinara", {
              ...envelope,
              timestampOverrides: {
                createdAt: file.lastModified,
                updatedAt: file.lastModified,
              },
            });
            if (data.success) decisionImports.note(file.name, envelope);
            nextResults.push({
              filename: file.name,
              success: data.success,
              message: data.success
                ? localizeUi("ui.modals.importcharactermodal.importedName", { name: data.name || fileTitle })
                : (data.error ?? localizeUi("ui.modals.importcharactermodal.importFailed")),
            });
          }
          continue;
        }

        const data = await api.post<{
          success: boolean;
          error?: string;
          parametersImported?: string[];
          parametersLeftOut?: STPresetLeftOut[];
          regexImported?: number;
          regexSkipped?: number;
          worldInfo?: STPresetWorldInfo;
        }>("/import/st-preset", {
          ...json,
          __filename: fileTitle,
          timestampOverrides: {
            createdAt: file.lastModified,
            updatedAt: file.lastModified,
          },
        });
        if (data.success) decisionImports.note(file.name, json);
        nextResults.push({
          filename: file.name,
          success: data.success,
          message: data.success
            ? localizeUi("ui.modals.importcharactermodal.importedName", {
                name: (typeof json.name === "string" && json.name.trim()) || fileTitle,
              })
            : (data.error ?? localizeUi("ui.modals.importcharactermodal.importFailed")),
          ...(data.success ? { details: describePresetImport(data, localizeUi) } : {}),
          // A setting with no place here, or World Info that is off or merged, changes how the preset works.
          partial:
            (data.parametersLeftOut ?? []).some((setting) => !CONNECTION_SIZES.includes(setting)) ||
            (data.regexSkipped ?? 0) > 0 ||
            (data.worldInfo !== undefined && data.worldInfo !== "split"),
        });
      } catch (error) {
        nextResults.push({
          filename: file.name,
          success: false,
          message: error instanceof Error ? error.message : localizeUi("ui.modals.importcharactermodal.parseFailed"),
        });
      }
    }

    decisionImports.notify(nextResults, localizeUi);
    if (nextResults.some((result) => result.success)) {
      qc.invalidateQueries();
    }
    return nextResults;
  };

  return (
    <ImportFileModal
      open={open}
      onClose={onClose}
      title={localizeUi("ui.modals.importpresetmodal.importPreset")}
      prompt={localizeUi("ui.modals.importpresetmodal.dropOneOrMorePresetFilesHereOrClick")}
      accept=".json,.zip"
      badges={[
        { label: localizeUi("ui.modals.importcharactermodal.json") },
        { label: localizeUi("ui.modals.import.zip") },
      ]}
      onImportFiles={handleImportFiles}
    />
  );
}
