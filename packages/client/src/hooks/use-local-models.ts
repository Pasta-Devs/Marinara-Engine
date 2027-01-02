// React Query: settings and status shared by every built-in model
// (unload when unused, memory warnings, how many replies at once)
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LocalModelSettings, LocalModelsStatus, SmallModelsUnsupported } from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { HAS_LOCAL_MODELS, IS_LITE_BUILD, RUNS_ON_PHONE } from "../lib/build-flags";

export const localModelsKey = ["local-models", "status"] as const;

export function useLocalModels(enabled = true) {
  return useQuery({
    queryKey: localModelsKey,
    queryFn: () => api.get<LocalModelsStatus>("/local-models"),
    enabled: enabled && HAS_LOCAL_MODELS,
    staleTime: 5_000,
    // Loaded, unloaded and memory warnings change on the server on their own.
    refetchInterval: 20_000,
  });
}

/**
 * Why the small models inside Marinara can't run here (its own search, the built-in voices, Local Whisper and the
 * avatars' mood reader), or null when they can. Null until the server says otherwise, so a computer that runs them never
 * shows the message. It can't change while the server runs, so nothing asks twice.
 */
export function useSmallModelsUnsupported(): SmallModelsUnsupported | null {
  const { data } = useQuery({
    queryKey: localModelsKey,
    queryFn: () => api.get<LocalModelsStatus>("/local-models"),
    enabled: !RUNS_ON_PHONE,
    staleTime: Infinity,
  });
  if (RUNS_ON_PHONE) return "device";
  return data?.smallModelsUnsupported ?? (IS_LITE_BUILD ? "lite" : null);
}

export const useSmallModelsRun = () => useSmallModelsUnsupported() === null;

export function useUpdateLocalModelSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: LocalModelSettings) => api.patch<LocalModelsStatus>("/local-models/settings", patch),
    onSuccess: (status) => qc.setQueryData(localModelsKey, status),
  });
}
