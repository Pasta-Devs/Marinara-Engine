import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "../lib/api-client";
import { libraryFolderKeys } from "../lib/library-folder-keys";
import {
  describeImportProblem,
  getNextRegexOrderBase,
  getRegexImportEntries,
  getUnsupportedStRegexPlacements,
  normalizeRegexImportEntry,
  regexImportSkipReason,
} from "../lib/regex-script-transfer";

export const regexKeys = {
  all: ["regex-scripts"] as const,
};

export interface RegexScriptRow {
  id: string;
  name: string;
  enabled: string;
  pausedByFolder?: boolean;
  findRegex: string;
  replaceString: string;
  trimStrings: string;
  trimScope?: string | null;
  placement: string;
  flags: string;
  promptOnly: string;
  applyMode?: string | null;
  targetCharacterIds: string;
  targetPromptPresetIds: string;
  order: number;
  minDepth: number | null;
  maxDepth: number | null;
  createdAt: string;
  updatedAt: string;
}

export function useRegexScripts() {
  return useQuery({
    queryKey: regexKeys.all,
    queryFn: () => api.get<RegexScriptRow[]>("/regex-scripts"),
  });
}

export function useCreateRegexScript() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => api.post<RegexScriptRow>("/regex-scripts", data),
    onSuccess: () => {
      return qc.invalidateQueries({ queryKey: regexKeys.all });
    },
  });
}

/** Imports a whole file in one request. Each script gets a result: its new ID, or what is wrong with it. */
export function useImportRegexScripts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scripts: Record<string, unknown>[]) =>
      api.post<Array<{ id: string } | { details: unknown }>>("/regex-scripts/import", scripts),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: regexKeys.all });
    },
  });
}

/**
 * Imports a regex file for one character or one prompt preset: every script in it runs only there. Answers what came in
 * (`index` is its place in the file), why the others were left out, and what changed on the way in.
 */
export function useImportRegexFile() {
  const { t } = useTranslation();
  const { data: regexScripts } = useRegexScripts();
  const importRegexes = useImportRegexScripts();
  const importFile = async (
    file: File,
    scope: { targetCharacterIds: string[] } | { targetPromptPresetIds: string[] },
  ) => {
    const entries = getRegexImportEntries(JSON.parse(await file.text()));
    if (entries.length === 0) throw new Error(t("ui.characters.characterregexsection.noRegexScriptsFoundInFile"));
    const orderBase = getNextRegexOrderBase(regexScripts);
    const scripts = entries.map((entry, index) => {
      const script = normalizeRegexImportEntry(entry, orderBase + index);
      return script && { ...script, ...scope };
    });
    const results = await importRegexes.mutateAsync(scripts.filter((script) => script !== null));
    const imported: Array<{ index: number; name: string; findRegex: string }> = [];
    const failed: string[] = [];
    const warnings: string[] = [];
    for (const [index, entry] of entries.entries()) {
      const script = scripts[index];
      if (!script) {
        failed.push(
          t("ui.regex.importEntryRejected", {
            number: index + 1,
            reason: regexImportSkipReason(entry) ?? t("ui.regex.importEntryMissingFields"),
          }),
        );
        continue;
      }
      const result = results.shift()!;
      if ("details" in result) {
        failed.push(
          t("ui.characters.characterregexsection.importEntryFailed", {
            number: index + 1,
            name: script.name,
            reason: describeImportProblem(result),
          }),
        );
        continue;
      }
      imported.push({ index, name: script.name, findRegex: script.findRegex });
      const unsupportedPlacements = getUnsupportedStRegexPlacements(entry);
      if (unsupportedPlacements.length > 0) {
        warnings.push(
          t("ui.panels.presetspanel.ignoredUnsupportedRegexPlacements", {
            count: unsupportedPlacements.length,
            value1: index + 1,
            value2: unsupportedPlacements.join(", "),
          }),
        );
      }
    }
    return { imported, failed, warnings };
  };
  return { importFile, isPending: importRegexes.isPending };
}

export function useUpdateRegexScript() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string } & Record<string, unknown>) =>
      api.patch<RegexScriptRow>(`/regex-scripts/${id}`, data),
    onSuccess: () => {
      return qc.invalidateQueries({ queryKey: regexKeys.all });
    },
  });
}

export function useReorderRegexScripts() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (scriptIds: string[]) => api.put<RegexScriptRow[]>("/regex-scripts/reorder", { scriptIds }),
    onSuccess: (scripts) => {
      qc.setQueryData(regexKeys.all, scripts);
      qc.invalidateQueries({ queryKey: regexKeys.all });
    },
  });
}

export function useSetRegexScriptsEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { scriptIds: string[]; enabled: boolean }) => api.put<void>("/regex-scripts/enabled", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: regexKeys.all }),
  });
}

export function useDeleteRegexScript() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/regex-scripts/${id}`),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: regexKeys.all }),
        qc.invalidateQueries({ queryKey: libraryFolderKeys.list("regex") }),
      ]),
  });
}
