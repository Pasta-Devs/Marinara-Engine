// React Query: Connection (account) hooks, the quick-switch pick and the global feature Models
import { useEffect } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toastError } from "../lib/error-text";
import {
  FEATURE_MODEL_CONNECTIONS_SETTINGS_KEY,
  LOCAL_SIDECAR_CONNECTION_ID,
  type ConnectionAccountListItem,
  type ConnectionBalanceResponse,
  type CreateConnectionAccountInput,
  type FeatureModelConnections,
  type GenerativeAudioSource,
  type UpdateConnectionAccountInput,
} from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { translate } from "../localization/i18n";
import { noteMadeInIntroduction } from "../lib/ai-introduction";
import { clearStagedFeatureModels, readStagedFeatureModels } from "../lib/legacy-feature-models";
import { CONNECTION_SAVE_MUTATION_KEY, connectionKeys, useOutsideReads } from "./use-connections";

export const connectionAccountKeys = {
  all: ["connection-accounts"] as const,
  list: () => [...connectionAccountKeys.all, "list"] as const,
  catalog: (query: string, limit: number) => [...connectionAccountKeys.all, "catalog", query, limit] as const,
  featureModels: () => [...connectionKeys.all, "feature-models"] as const,
  balance: (id: string, upstream = "") => [...connectionAccountKeys.all, "balance", id, upstream] as const,
  providerPermissions: () => [...connectionAccountKeys.all, "provider-permissions"] as const,
};

export const FEATURE_MODELS_PATH = `/app-settings/${FEATURE_MODEL_CONNECTIONS_SETTINGS_KEY}`;

export type CatalogSearchHit = { accountId: string; provider: string; model: string; name: string };

export function useConnectionAccounts(enabled = true) {
  return useQuery({
    queryKey: connectionAccountKeys.list(),
    queryFn: () => api.get<ConnectionAccountListItem[]>("/connection-accounts"),
    enabled,
    staleTime: 5 * 60_000,
  });
}

/**
 * What is left on a Connection's account (`upstream` empty), or on one of its "via X" upstreams through a linked
 * Connection or a usage-only key. `balance: null` where there is none. Nothing is read until the user allowed
 * outside reads. The server keeps a read 5 minutes; `refresh` asks the service again.
 */
export function useConnectionBalance(id: string | null | undefined, enabled = true, upstream = "") {
  const qc = useQueryClient();
  const allowed = useOutsideReads().value === "on";
  const path = `/connection-accounts/${encodeURIComponent(id ?? "")}${
    upstream ? `/usage-keys/${encodeURIComponent(upstream)}` : ""
  }/balance`;
  const queryKey = connectionAccountKeys.balance(id ?? "", upstream);
  const query = useQuery({
    queryKey,
    queryFn: () => api.get<ConnectionBalanceResponse>(path),
    enabled: enabled && allowed && !!id,
    staleTime: 5 * 60_000,
    retry: false,
  });
  const refresh = useMutation({
    mutationFn: () => api.get<ConnectionBalanceResponse>(`${path}?refresh=true`),
    onSuccess: (data) => qc.setQueryData(queryKey, data),
  });
  return { ...query, refresh };
}

/** Link a Connection of the upstream, or save a usage-only key (`null` removes it). The key never comes back. */
export function useSetUsageKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      upstream,
      value,
    }: {
      id: string;
      upstream: string;
      value: { accountId: string } | { key: string } | null;
    }) => {
      const path = `/connection-accounts/${encodeURIComponent(id)}/usage-keys/${encodeURIComponent(upstream)}`;
      return value ? api.put<ConnectionAccountListItem>(path, value) : api.delete<ConnectionAccountListItem>(path);
    },
    onSuccess: (_data, { id, upstream }) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: connectionAccountKeys.list() }),
        qc.invalidateQueries({ queryKey: connectionAccountKeys.balance(id, upstream) }),
      ]),
  });
}

/** Account edits write through to Model rows, so both key families reload. Callers never wait for the refetch: it re-reads every open model catalog, which can take many seconds. */
function useInvalidateConnections() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: connectionAccountKeys.all }),
      qc.invalidateQueries({ queryKey: connectionKeys.all }),
    ]);
}

export function useCreateConnectionAccount() {
  const invalidate = useInvalidateConnections();
  return useMutation({
    mutationFn: (
      input: Partial<CreateConnectionAccountInput> &
        Pick<CreateConnectionAccountInput, "provider"> & {
          model?: string;
          audioGenerationSource?: GenerativeAudioSource;
        },
    ) => api.post<{ account: ConnectionAccountListItem; connectionId: string }>("/connection-accounts", input),
    onSuccess: (created) => {
      noteMadeInIntroduction("connection", created.connectionId);
      // Not awaited: the refetch re-reads every open model catalog, which can take many seconds.
      void invalidate();
    },
  });
}

export function useUpdateConnectionAccount() {
  const invalidate = useInvalidateConnections();
  return useMutation({
    mutationFn: ({ id, ...input }: UpdateConnectionAccountInput & { id: string }) =>
      // After a new key: the other Connections that still hold the old one.
      api.patch<ConnectionAccountListItem & { sameKeyAccounts?: Array<{ id: string; name: string }> }>(
        `/connection-accounts/${id}`,
        input,
      ),
    onSuccess: () => void invalidate(),
  });
}

export function useDeleteConnectionAccount() {
  const invalidate = useInvalidateConnections();
  return useMutation({
    mutationFn: (id: string) => api.delete(`/connection-accounts/${id}`),
    onSuccess: () => void invalidate(),
  });
}

/** "Duplicate": a copy of the Connection with a copy of each of its Models. */
export function useDuplicateConnectionAccount() {
  const invalidate = useInvalidateConnections();
  return useMutation({
    mutationFn: (id: string) =>
      api.post<{ account: ConnectionAccountListItem }>(`/connection-accounts/${id}/duplicate`),
    onSuccess: () => void invalidate(),
  });
}

/** "Move to a new connection": a copy of the Connection (same key, address and limits) takes the Model. */
export function useSplitModel() {
  const invalidate = useInvalidateConnections();
  return useMutation({
    mutationFn: ({ accountId, ...body }: { accountId: string; connectionId: string; name: string }) =>
      api.post<{ account: ConnectionAccountListItem }>(`/connection-accounts/${accountId}/split`, body),
    onSuccess: () => void invalidate(),
  });
}

/** Finds or creates the Model for `model` under a Connection and returns its id. */
export function usePickModel() {
  const invalidate = useInvalidateConnections();
  return useMutation({
    // Add models adds every pick after the first through here, so its Close and Done wait for it too.
    mutationKey: [...CONNECTION_SAVE_MUTATION_KEY, "pick"],
    mutationFn: ({
      accountId,
      ...body
    }: {
      accountId: string;
      model: string;
      name?: string;
      maxContext?: number;
      maxTokensOverride?: number;
    }) => api.post<{ connectionId: string }>(`/connection-accounts/${accountId}/for-model`, body),
    onSuccess: () => void invalidate(),
  });
}

/** Saved model lists of every enabled Connection; no provider calls. */
export function useCatalogSearch(query: string, limit = 30) {
  const q = query.trim();
  return useQuery({
    queryKey: connectionAccountKeys.catalog(q, limit),
    queryFn: () =>
      api.get<CatalogSearchHit[]>(`/connection-accounts/catalog-search?q=${encodeURIComponent(q)}&limit=${limit}`),
    enabled: q.length > 0,
    staleTime: 30_000,
  });
}

/**
 * The saved feature Models, for `useFeatureModels` and for callers that must wait until they have loaded.
 * A function: `connectionKeys` is not there yet while this module loads (the two hook modules import each other).
 */
export const featureModelsQuery = () =>
  queryOptions({
    queryKey: connectionAccountKeys.featureModels(),
    queryFn: () => api.get<FeatureModelConnections>(FEATURE_MODELS_PATH),
    staleTime: 5 * 60_000,
  });

/** `enabled`: false while nothing on screen reads it (a collapsed Chat settings section). */
export function useFeatureModels(enabled = true) {
  return useQuery({ ...featureModelsQuery(), enabled });
}

/** Sends only the changed fields; the server merges them, so concurrent edits of different fields both stay. */
export function useSetFeatureModels() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: [...CONNECTION_SAVE_MUTATION_KEY, "features"],
    mutationFn: (input: Partial<FeatureModelConnections>) =>
      api.put<FeatureModelConnections>(FEATURE_MODELS_PATH, input),
    onSuccess: (saved) => qc.setQueryData(connectionAccountKeys.featureModels(), saved),
    onError: (error) => toastError(error, translate("connections.defaults.saveFailed")),
  });
}

/**
 * One-shot: copies the browser's old feature picks (staged by the ui.store migration) to the server, but only
 * where the server still holds its default. The server stores unknown ids as null. Mount once near the app root.
 */
export function useMigrateFeatureModels() {
  const { data: server } = useFeatureModels();
  const setFeatureModels = useSetFeatureModels();
  useEffect(() => {
    if (!server) return;
    const staged = readStagedFeatureModels();
    if (!staged) return;
    const changes: Partial<FeatureModelConnections> = {};
    if (!server.mariConnectionId && staged.mariConnectionId) changes.mariConnectionId = staged.mariConnectionId;
    if (server.omnibarAsideConnectionId === LOCAL_SIDECAR_CONNECTION_ID && staged.omnibarAsideConnectionId) {
      changes.omnibarAsideConnectionId = staged.omnibarAsideConnectionId;
    }
    if (!server.impersonateConnectionId && staged.impersonateConnectionId) {
      changes.impersonateConnectionId = staged.impersonateConnectionId;
    }
    if (!Object.keys(changes).length) {
      clearStagedFeatureModels();
      return;
    }
    // Keep the staged picks until the server has them, so a failed request retries on the next load.
    setFeatureModels.mutate(changes, { onSuccess: clearStagedFeatureModels });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per loaded server value
  }, [server]);
}

/** Removes a saved Model's star; `removable` says nothing else keeps the Model. */
export function useUnstarModel() {
  const invalidate = useInvalidateConnections();
  return useMutation({
    mutationFn: ({ accountId, connectionId }: { accountId: string; connectionId: string }) =>
      api.post<{ removable: boolean; reason: ModelKeepReason | null }>(
        `/connection-accounts/${accountId}/models/${connectionId}/unstar`,
        {},
      ),
    onSuccess: () => void invalidate(),
  });
}

export type ModelKeepReason = "starred" | "role" | "settings" | "in_use" | "last" | "not_chat";

/** Removes an unstarred saved Model; the server keeps it when something still needs it. */
export function useRemoveUnstarredModel() {
  const invalidate = useInvalidateConnections();
  return useMutation({
    mutationFn: ({ accountId, connectionId }: { accountId: string; connectionId: string }) =>
      api.delete(`/connection-accounts/${accountId}/models/${connectionId}`),
    onSettled: () => void invalidate(),
  });
}
