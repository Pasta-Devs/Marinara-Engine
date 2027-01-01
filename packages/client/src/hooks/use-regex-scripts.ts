import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LIBRARY_LIST_QUERY_OPTIONS } from "../lib/query-client";
import { api } from "../lib/api-client";
import { forgetDeletedEditorItem } from "./use-editor-leave-save";
import { libraryFolderKeys } from "../lib/library-folder-keys";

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
    ...LIBRARY_LIST_QUERY_OPTIONS,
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
    onSuccess: (_data, id) => {
      forgetDeletedEditorItem("regex", id);
      return Promise.all([
        qc.invalidateQueries({ queryKey: regexKeys.all }),
        qc.invalidateQueries({ queryKey: libraryFolderKeys.list("regex") }),
      ]);
    },
  });
}

/** Turn many scripts on or off at once (a folder's switch): one refresh at the end, not one per script. */
export function useSetRegexEnabledMany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, enabled }: { ids: string[]; enabled: boolean }) => {
      await Promise.all(ids.map((id) => api.patch<RegexScriptRow>(`/regex-scripts/${id}`, { enabled })));
    },
    onMutate: async ({ ids, enabled }) => {
      // Flip the switches straight away; the refresh below confirms them.
      await qc.cancelQueries({ queryKey: regexKeys.all });
      const moving = new Set(ids);
      qc.setQueryData<RegexScriptRow[]>(regexKeys.all, (rows) =>
        rows?.map((row) => (moving.has(row.id) ? { ...row, enabled: String(enabled) } : row)),
      );
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: regexKeys.all });
    },
  });
}
