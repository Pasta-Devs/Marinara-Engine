import { useQueryClient } from "@tanstack/react-query";
import { useTranslation as useUiTranslation } from "react-i18next";
import { createDecisionImportTracker } from "../../lib/decision-import-notice";
import { lorebookKeys } from "../../hooks/use-lorebooks";
import { api } from "../../lib/api-client";
import { describeLorebookImport, type LorebookImportNote } from "../../lib/st-import-report";
import { formatZipReadError, isZipFile, readFilesFromZip } from "../../lib/read-zip-text";
import { ImportFileModal, type ImportFileResult } from "./ImportFileModal";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ImportLorebookModal({ open, onClose }: Props) {
  const { t: localizeUi } = useUiTranslation();
  const qc = useQueryClient();

  const handleImportFiles = async (files: File[]): Promise<ImportFileResult[]> => {
    const nextResults: ImportFileResult[] = [];
    const expandedFiles: File[] = [];
    for (const file of files) {
      if (isZipFile(file)) {
        try {
          const unpacked = await readFilesFromZip(file, [".json", ".md", ".csv"]);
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
      try {
        const text = await file.text();
        const lower = file.name.toLowerCase();
        if (lower.endsWith(".md") || lower.endsWith(".csv")) {
          const format = lower.endsWith(".csv") ? "csv" : "markdown";
          const name = file.name.replace(/\.(md|csv)$/i, "").trim() || file.name;
          await api.post("/lorebooks/import-text", {
            name,
            format,
            text,
            duplicateMode: "skip",
          });
          nextResults.push({
            filename: file.name,
            success: true,
            message: localizeUi("ui.modals.importcharactermodal.importedName", { name }),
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
          name?: string;
          entriesImported?: number;
          notes?: LorebookImportNote[];
        }>(endpoint, payload);
        nextResults.push({
          filename: file.name,
          success: data.success,
          message: data.success
            ? localizeUi("ui.modals.importcharactermodal.importedName", {
                name: data.name || file.name.replace(/\.json$/i, ""),
              })
            : (data.error ?? localizeUi("ui.modals.importcharactermodal.importFailed")),
          ...(data.success ? { details: describeLorebookImport(data, localizeUi) } : {}),
          // Entries moved to the closest place are worth reading before the sheet goes.
          partial: Boolean(data.notes?.length),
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
      qc.invalidateQueries({ queryKey: lorebookKeys.all });
    }
    return nextResults;
  };

  return (
    <ImportFileModal
      open={open}
      onClose={onClose}
      title={localizeUi("ui.modals.importcharactermodal.importLorebook")}
      prompt={localizeUi("ui.modals.importlorebookmodal.dropOneOrMoreLorebookFilesHereOrClick")}
      accept=".json,.md,.csv,.zip"
      badges={[
        { label: localizeUi("ui.modals.importcharactermodal.json") },
        { label: localizeUi("ui.modals.import.markdown") },
        { label: localizeUi("ui.modals.import.csv") },
        { label: localizeUi("ui.modals.import.zip") },
      ]}
      onImportFiles={handleImportFiles}
    />
  );
}
