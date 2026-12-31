import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LIBRARY_LIST_QUERY_OPTIONS } from "../lib/query-client";
import type { CustomToolStats } from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { agentKeys } from "./use-agents";
import { useFeatureEnabled } from "./use-feature-settings";
import { libraryFolderKeys } from "../lib/library-folder-keys";

export interface CustomToolRow {
  id: string;
  name: string;
  description: string;
  parametersSchema: string;
  executionType: string;
  /** STORED_SECRET_MASK when a URL is saved: the server never sends it back, and sending the mask keeps it. */
  webhookUrl: string | null;
  staticResult: string | null;
  scriptBody: string | null;
  includeHiddenContext: string;
  enabled: string;
  sortOrder: number;
  /** True when the function sits in a paused library folder. */
  pausedByFolder?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomToolCapabilities {
  scriptExecutionEnabled: boolean;
}

export function isCustomToolSelectable(tool: CustomToolRow, capabilities?: CustomToolCapabilities | null): boolean {
  const enabled = tool.enabled === "true" || tool.enabled === "1";
  if (!enabled || tool.pausedByFolder === true) return false;
  return tool.executionType !== "script" || capabilities?.scriptExecutionEnabled === true;
}

export const toolKeys = {
  all: ["custom-tools"] as const,
  capabilities: ["custom-tools", "capabilities"] as const,
  stats: ["custom-tools", "stats"] as const,
};

/** `enabled`: false while nothing on screen lists them (Chat settings' Function Calling body not shown yet). */
export function useCustomTools(enabled = true) {
  return useQuery({
    queryKey: toolKeys.all,
    queryFn: () => api.get<CustomToolRow[]>("/custom-tools"),
    enabled,
    ...LIBRARY_LIST_QUERY_OPTIONS,
  });
}

export function useCustomToolCapabilities({ enabled = true, fresh = false } = {}) {
  return useQuery({
    queryKey: toolKeys.capabilities,
    queryFn: () => api.get<CustomToolCapabilities>("/custom-tools/capabilities"),
    ...LIBRARY_LIST_QUERY_OPTIONS,
    enabled,
    // The server follows its .env at once, so a tool opened again must not show the answer from before.
    ...(fresh ? { staleTime: 0, refetchOnMount: "always" as const } : {}),
  });
}

/** The statistics of every tool that was called, or undefined while "Lorebook and tool stats" is off in Settings. */
export function useCustomToolStats(active = true) {
  const enabled = useFeatureEnabled("usageAndActivationStats") && active;
  const { data } = useQuery({
    queryKey: toolKeys.stats,
    queryFn: () => api.get<CustomToolStats[]>("/custom-tools/stats"),
    enabled,
    // Calls come from chats, which refresh nothing here.
    refetchOnMount: "always",
  });
  return enabled ? data : undefined;
}

export function useClearCustomToolStats() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/custom-tools/${id}/stats`),
    onSuccess: () => qc.invalidateQueries({ queryKey: toolKeys.stats }),
  });
}

export function useCreateCustomTool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Record<string, unknown>) => api.post("/custom-tools", data),
    onSuccess: () => {
      return qc.invalidateQueries({ queryKey: toolKeys.all });
    },
  });
}

export function useUpdateCustomTool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string } & Record<string, unknown>) => api.patch(`/custom-tools/${id}`, data),
    onSuccess: () => {
      return qc.invalidateQueries({ queryKey: toolKeys.all });
    },
  });
}

export function useReorderCustomTools() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (toolIds: string[]) => api.put<CustomToolRow[]>("/custom-tools/reorder", { toolIds }),
    onSuccess: (tools) => {
      qc.setQueryData(toolKeys.all, tools);
      qc.invalidateQueries({ queryKey: toolKeys.all });
    },
  });
}

export function useSetCustomToolsEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { toolIds: string[]; enabled: boolean }) => api.put<void>("/custom-tools/enabled", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: toolKeys.all }),
  });
}

export function useDeleteCustomTool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/custom-tools/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: toolKeys.all });
      qc.invalidateQueries({ queryKey: agentKeys.all });
      qc.invalidateQueries({ queryKey: libraryFolderKeys.list("functions") });
    },
  });
}
