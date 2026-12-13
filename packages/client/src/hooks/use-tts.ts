import { useCallback, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import type {
  TTSConfig,
  TTSConfigResponse,
  TTSModelsResponse,
  TTSVoiceAssignmentInput,
  TTSVoiceModeInput,
  TTSVoicesResponse,
  TTSSource,
} from "@marinara-engine/shared";
import { TTS_API_KEY_MASK } from "@marinara-engine/shared";
import type { ConnectionModelRow } from "../lib/connection-groups";
import { voiceJobMigration, voiceRowOf } from "../lib/connection-jobs";
import { useConnections, useUpdateConnection } from "./use-connections";

const KEYS = {
  config: ["tts", "config"] as const,
  // The Audio connection ID keeps two connections on the same adapter and address apart.
  voices: (source: TTSSource, baseUrl: string, connectionId: string) =>
    ["tts", "voices", source, baseUrl, connectionId] as const,
  models: (source: TTSSource, baseUrl: string, connectionId: string) =>
    ["tts", "models", source, baseUrl, connectionId] as const,
};

// Config

export function useTTSConfig() {
  return useQuery({
    queryKey: KEYS.config,
    // A character with a voice of its own always speaks with it; everyone else uses the default voice or pool.
    queryFn: ({ signal }) =>
      api
        .get<TTSConfigResponse>("/tts/config", { signal })
        .then((config): TTSConfigResponse => ({ ...config, voiceMode: "per-character" })),
    staleTime: 60_000,
  });
}

/** The text to speech settings already loaded, without asking the server. */
export function getCachedTTSConfig(qc: QueryClient): TTSConfigResponse | undefined {
  return qc.getQueryData<TTSConfigResponse>(KEYS.config);
}

function invalidateTTSSettings(qc: QueryClient) {
  const catalogKeys = [
    ["tts", "voices"],
    ["tts", "models"],
  ] as const;
  for (const queryKey of catalogKeys) void qc.invalidateQueries({ queryKey, refetchType: "none" });
  // Catalogs with no Audio connection use the source from the saved config.
  void qc.invalidateQueries({ queryKey: KEYS.config, exact: true }, { throwOnError: true }).then(
    () => {
      if (qc.isMutating({ mutationKey: KEYS.config, exact: true })) return;
      for (const queryKey of catalogKeys) void qc.refetchQueries({ queryKey, type: "active" });
    },
    () => undefined,
  );
}

export function useUpdateTTSConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: KEYS.config,
    scope: { id: "tts-config" },
    mutationFn: (config: TTSConfig) => api.put<void>("/tts/config", config),
    // A new draft can show its Voice choice as soon as older reads are cancelled.
    onMutate: async ({ enabled, source, connectionId }) => {
      await qc.cancelQueries({ queryKey: KEYS.config, exact: true });
      qc.setQueryData<TTSConfigResponse>(KEYS.config, (old) => old && { ...old, enabled, source, connectionId });
    },
    onSettled: () => {
      // The settling write still counts as pending here. A queued write refreshes when it settles.
      if (qc.isMutating({ mutationKey: KEYS.config, exact: true }) === 1) invalidateTTSSettings(qc);
    },
  });
}

/** Whether the Voice job turned voice on or off or moved its source or row after `draft` was made. */
export function useVoiceJobMoved() {
  const qc = useQueryClient();
  return useCallback(
    (draft: Pick<TTSConfig, "enabled" | "source" | "connectionId">) => {
      const live = qc.getQueryData<TTSConfigResponse>(KEYS.config);
      return (
        !!live &&
        (live.enabled !== draft.enabled || live.source !== draft.source || live.connectionId !== draft.connectionId)
      );
    },
    [qc],
  );
}

/**
 * The Voice job is the switch: a Model turns text to speech on with that Audio connection, a built-in `source`
 * (no connection) turns it on with that source, and `null` turns it off. The connection's own saved voices come
 * along. Returns an undo, or null when nothing changed.
 */
export function useFollowVoiceJob() {
  const qc = useQueryClient();
  const update = useUpdateTTSConfig();
  return async (connectionId: string | null, source?: TTSSource) => {
    // Read the config fresh: an Undo can run after the render that made this function.
    const config = qc.getQueryData<TTSConfigResponse>(KEYS.config);
    if (!config) return null;
    const enabled = connectionId !== null || source !== undefined;
    const nextSource = source ?? config.source;
    if (config.enabled === enabled && config.connectionId === (connectionId ?? "") && config.source === nextSource) {
      return null;
    }
    // While a row is chosen the top-level voice fields are the row's, so leaving it loads the source's own.
    const leavesRow = !connectionId && Boolean(config.connectionId.trim());
    const profile = connectionId
      ? (config.connectionProfiles?.[connectionId] ?? { voice: "" })
      : nextSource !== config.source || leavesRow
        ? (config.sourceProfiles?.[nextSource] ?? { baseUrl: "", apiKey: "", model: "", voice: "" })
        : {};
    await update.mutateAsync({ ...config, ...profile, source: nextSource, connectionId: connectionId ?? "", enabled });
    return () => void update.mutateAsync(config).catch(() => {});
  };
}

/** Saves settings from before the Voice job once (`voiceJobMigration`), after they and the rows have loaded. */
export function useMigrateVoiceJob() {
  const { data: config } = useTTSConfig();
  const { data: rows } = useConnections();
  const update = useUpdateTTSConfig();
  const updateConnection = useUpdateConnection();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !config || !rows) return;
    const next = voiceJobMigration(config, rows as ConnectionModelRow[]);
    if (!next) return;
    done.current = true;
    // The row takes the old address or model first, so the job never runs without them.
    void (async () => {
      if (next.row) await updateConnection.mutateAsync(next.row);
      await update.mutateAsync(next.config);
    })().catch(() => {});
  }, [config, rows, update, updateConnection]);
}

/** The id of the audio row Text to speech really uses (`voiceRowOf`), for the Voice badge. */
export function useVoiceRowId() {
  const { data: tts } = useTTSConfig();
  const { data: rows } = useConnections();
  // With speech off no row speaks, so nothing shows as the Voice model.
  if (!tts?.enabled) return null;
  return voiceRowOf((rows ?? []) as ConnectionModelRow[], tts.connectionId).row?.id ?? null;
}

/** Sets or clears one character's voice on the server, leaving every other TTS setting as stored. */
export function useUpdateTTSVoiceAssignment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TTSVoiceAssignmentInput) => api.put<void>("/tts/config/voice-assignment", input),
    onSuccess: () => invalidateTTSSettings(qc),
  });
}

/** Switches between one shared voice and a voice per character on the server, leaving every other TTS setting as stored. */
export function useUpdateTTSVoiceMode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: TTSVoiceModeInput) => api.put<void>("/tts/config/voice-mode", input),
    onSuccess: () => invalidateTTSSettings(qc),
  });
}

/**
 * Whether the voice server the user hosts answers (PocketTTS, a Kokoro on this computer): `null` for built-in and
 * cloud voices. Keyed by the config's address, so a new address asks again (QC panel 8 V-54).
 */
export function useLocalVoiceReachable(source: TTSSource | undefined, baseUrl: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["tts", "reachable", source ?? "", baseUrl ?? ""] as const,
    queryFn: ({ signal }) => api.get<{ reachable: boolean | null; error?: string }>("/tts/reachable", { signal }),
    enabled,
    staleTime: 30_000,
    retry: false,
  });
}

// Voices

function ttsCatalogPath(catalog: "voices" | "models", connectionId: string) {
  return `/tts/${catalog}${connectionId ? `?connectionId=${encodeURIComponent(connectionId)}` : ""}`;
}

/** The voices of the card's saved choice: its source settings, or its Audio connection when `connectionId` is set. */
export function useTTSVoices(source: TTSSource, baseUrl: string, enabled: boolean, connectionId = "") {
  return useQuery({
    queryKey: KEYS.voices(source, baseUrl, connectionId),
    queryFn: ({ signal }) => api.get<TTSVoicesResponse>(ttsCatalogPath("voices", connectionId), { signal }),
    enabled: enabled && Boolean(baseUrl),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

/** The voices of one Audio connection or the built-in model by its ID, such as the narrator's own source (#9970). */
export function useTTSSourceVoices(connectionId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["tts", "voices", "by-connection", connectionId] as const,
    queryFn: () => api.get<TTSVoicesResponse>(`/tts/voices?connectionId=${encodeURIComponent(connectionId)}`),
    enabled: enabled && Boolean(connectionId),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export function useTTSModels(source: TTSSource, baseUrl: string, enabled: boolean, connectionId = "") {
  return useQuery({
    queryKey: KEYS.models(source, baseUrl, connectionId),
    queryFn: ({ signal }) => api.get<TTSModelsResponse>(ttsCatalogPath("models", connectionId), { signal }),
    enabled: enabled && source === "elevenlabs" && Boolean(baseUrl),
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

// Speak (fire-and-forget mutation used by tts-service)

export { TTS_API_KEY_MASK };
