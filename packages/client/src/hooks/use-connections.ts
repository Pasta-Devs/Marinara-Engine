import { useTranslation } from "react-i18next";
import { showConfirmDialog } from "../lib/app-dialogs";
import {
  DEFAULT_EMBEDDING_CONNECTION_SETTINGS_KEY,
  OUTSIDE_READS_SETTINGS_KEY,
  connectionSavesModelList,
  isChatProvider,
  modelReadsImages,
  modelIdReadsImages,
  MAX_PINNED_MODELS,
  parsePinnedModels,
  REASONING_LIST_PROVIDERS,
  type ClaudeCodeStatus,
  type ConnectionBilling,
  type GenerationParameterKey,
  type ModelParameterCapabilities,
  type PlanUsage,
} from "@marinara-engine/shared";
import type { RemoteConnectionModel } from "../lib/connection-model-selection";
import {
  notifyManager,
  queryOptions,
  useQueries,
  useQuery,
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { LIBRARY_LIST_QUERY_OPTIONS } from "../lib/query-client";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { ApiError, api, isRequestTimeoutError, requestTimeoutSignal } from "../lib/api-client";
import { askAfterPermissionRefusal } from "../lib/error-text";
import { knowledgePageStatusKey } from "./use-knowledge-sources";
import { useUIStore } from "../stores/ui.store";
import type { LocalServer } from "../lib/local-servers";
import { translate } from "../localization/i18n";
import { useDebouncedValue } from "./use-debounced-value";
import { chatKeys } from "./use-chats";
import { connectionAccountKeys } from "./use-connection-accounts";
import type {
  APIProvider,
  ConnectionTestResult,
  DecisionSource,
  GenerativeAudioSource,
  ImageGenerationQuality,
} from "@marinara-engine/shared";
import { ttsKeys } from "../lib/query-keys";

export const connectionKeys = {
  all: ["connections"] as const,
  list: () => [...connectionKeys.all, "list"] as const,
  detail: (id: string) => [...connectionKeys.all, "detail", id] as const,
  /** Invalidated with every connection save, so a new key or address reloads the list. */
  models: (id: string) => [...connectionKeys.all, "models", id] as const,
  defaultEmbedding: () => [...connectionKeys.all, "default-embedding"] as const,
  subscriptionUsage: (id: string) => [...connectionKeys.detail(id), "subscription-usage"] as const,
  moveCandidates: (id: string, accountId: string) => [...connectionKeys.all, "move-candidates", id, accountId] as const,
  accessChecks: () => ["connection-access-check"] as const,
  accessCheck: (provider: string | null, baseUrl: string, apiKey: string, accountId: string | null) =>
    [...connectionKeys.accessChecks(), provider, baseUrl, apiKey, accountId] as const,
  localServers: () => ["local-servers"] as const,
  claudeCode: () => [...connectionKeys.all, "claude-code"] as const,
};

const DEFAULT_EMBEDDING_PATH = `/app-settings/${DEFAULT_EMBEDDING_CONNECTION_SETTINGS_KEY}`;

/** The queries of every chat that name its embedding model: Chat Summary vector counts and Memory Recall's source. */
const dependsOnEmbeddingModel = ({ queryKey }: { queryKey: readonly unknown[] }) =>
  queryKey.includes("summaryVectors") || queryKey.includes("embedding-source");

/**
 * The Embeddings model may have changed: its default, the file page readiness that depends on it, and each chat's
 * Chat Summary vector count, which names the model and counts vectors in its space.
 */
export function invalidateEmbeddingDefault(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: connectionKeys.defaultEmbedding() }),
    qc.invalidateQueries({ queryKey: knowledgePageStatusKey }),
    qc.invalidateQueries({ predicate: dependsOnEmbeddingModel }),
  ]);
}

/** Connection defaults > Embeddings: a connection id, the local sidecar id, or null. */
export function useDefaultEmbeddingConnection() {
  return useQuery({
    queryKey: connectionKeys.defaultEmbedding(),
    queryFn: () => api.get<{ connectionId: string | null }>(DEFAULT_EMBEDDING_PATH),
    staleTime: 5 * 60_000,
  });
}

export function useSetDefaultEmbeddingConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (connectionId: string | null) =>
      api.put<{ connectionId: string | null }>(DEFAULT_EMBEDDING_PATH, { connectionId }),
    onSuccess: () => invalidateEmbeddingDefault(qc),
  });
}

/** Refresh once per page load, keeping startup and the saved connection usable if a backend is offline. */
export function useRefreshLocalContext() {
  const qc = useQueryClient();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void api
      .post<{ updated: string[] }>("/connections/refresh-local-context", {})
      .then(({ updated }) => {
        if (!updated.length) return;
        void qc.invalidateQueries({ queryKey: connectionKeys.list() });
        for (const id of updated) void qc.invalidateQueries({ queryKey: connectionKeys.detail(id) });
      })
      .catch((error) => console.warn("[connections] Local context refresh failed", error));
  }, [qc]);
}

/** The connection list, for `useConnections` and for callers that must wait until it has loaded. */
export const connectionListQuery = queryOptions({
  queryKey: connectionKeys.list(),
  // Deadline so a frozen host cannot leave isLoading true forever — this
  // query gates the Support Diagnostics copy button alongside health (#5657).
  queryFn: ({ signal }) => api.get<unknown[]>("/connections", { signal: requestTimeoutSignal(10_000, signal) }),
  ...LIBRARY_LIST_QUERY_OPTIONS,
  retry: (failureCount, error) => !isRequestTimeoutError(error) && failureCount < 1,
});

export function useConnections() {
  return useQuery(connectionListQuery);
}

export function useConnection(id: string | null) {
  return useQuery({
    queryKey: connectionKeys.detail(id ?? ""),
    queryFn: () => api.get<Record<string, unknown>>(`/connections/${id}`),
    enabled: !!id,
    staleTime: 5 * 60_000,
  });
}

export type CreateConnectionPayload = {
  name: string;
  provider: APIProvider;
  apiKey: string;
  baseUrl?: string;
  model?: string;
  pinnedModels?: string[];
  maxContext?: number;
  maxContextSource?: "user" | "server" | "catalog" | "";
  isDefault?: boolean;
  fallbackForMain?: boolean;
  useForRandom?: boolean;
  randomWeight?: number;
  defaultForAgents?: boolean;
  fallbackForAgents?: boolean;
  enableCaching?: boolean;
  anthropicExtendedCacheTtl?: boolean;
  cachingAtDepth?: number;
  embeddingModel?: string;
  embeddingBaseUrl?: string;
  embeddingConnectionId?: string | null;
  openrouterProvider?: string | null;
  imageGenerationSource?: string | null;
  comfyuiWorkflow?: string | null;
  imageService?: string | null;
  imageEndpointId?: string | null;
  imagePromptInstructions?: string | null;
  imageReferenceConnectionId?: string | null;
  imageGenerationQuality?: ImageGenerationQuality;
  videoGenerationSource?: string | null;
  videoService?: string | null;
  videoPromptInstructions?: string | null;
  audioSource?: string | null;
  audioGenerationSource?: GenerativeAudioSource | null;
  audioGenerationCallbackUrl?: string | null;
  audioSoundEffectsModel?: string | null;
  decisionSource?: DecisionSource | null;
  credentialsFromConnectionId?: string | null;
  maxStateTokens?: number | null;
  decisionTimeoutMs?: number | null;
  audioVoice?: string | null;
  audioTimeoutMs?: number | null;
  audioSoundEffects?: boolean;
  audioMusic?: boolean;
  audioMusicEndpoint?: string | null;
  audioSoundEffectsEndpoint?: string | null;
  audioGenerationFormat?: "binary" | "chat_completions";
  promptPresetId?: string | null;
  maxTokensOverride?: number | null;
  imageInput?: "reads" | "text" | null;
  imageTransparency?: "supported" | "unsupported" | null;
  maxParallelJobs?: number;
  maxRequestsPerMinute?: number | null;
  treatAsLocalEndpoint?: boolean;
  claudeFastMode?: boolean;
  /** Join this Connection: the Model takes its credentials (server-side). */
  accountId?: string | null;
};

export function useCreateConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: CreateConnectionPayload) => api.post("/connections", data),
    // The server links a new Model to its Connection, so the account list changes too.
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: connectionKeys.list() }),
        qc.invalidateQueries({ queryKey: connectionAccountKeys.all }),
      ]),
  });
}

/** Model saves, pins, Add models picks and job Model picks share this prefix, so a window can tell that a pick is still being saved. */
export const CONNECTION_SAVE_MUTATION_KEY = [...connectionKeys.all, "save"] as const;

/** True while a Model save, pin or job Model pick, including its refetches, is still running anywhere in the app. */
export function useIsConnectionSaving() {
  const qc = useQueryClient();
  // The mutation cache tells its own subscribers at once; useIsMutating hears a zero-delay timer later, which a busy
  // page runs late. Until then a window's Done and Close stayed on after the tap that started a pick: Done there ran
  // before the pick was recorded and threw its new Model away, or the buttons switched off under the click (#10105).
  // It turns off on React Query's notify tick, though, which is when the data a save refetched reaches components.
  // Turning off at once let the Jobs page re-sort before a moved job's new place arrived, and the job lost focus.
  const store = useMemo(() => {
    const isSaving = () => qc.isMutating({ mutationKey: CONNECTION_SAVE_MUTATION_KEY }) > 0;
    let saving = isSaving();
    return {
      get: () => saving,
      subscribe: (onChange: () => void) => {
        const show = () => {
          saving = isSaving();
          onChange();
        };
        // Only the newest event publishes: an older scheduled "done" would otherwise run after a later save started
        // and ended, before that save's refetched list reached the page (#10110).
        let latest = 0;
        const update = () => {
          const turn = ++latest;
          if (isSaving()) return show();
          notifyManager.schedule(() => {
            if (turn === latest) show();
          });
        };
        // A save that started or ended between the render and this subscription.
        update();
        const unsubscribe = qc.getMutationCache().subscribe(update);
        return () => {
          // A callback still queued when the subscription ends never publishes: it could clear the flag during the
          // next subscription's save, before that save's list arrives (#10110).
          latest += 1;
          unsubscribe();
        };
      },
    };
  }, [qc]);
  return useSyncExternalStore(store.subscribe, store.get);
}

export function useUpdateConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: [...CONNECTION_SAVE_MUTATION_KEY, "update"],
    mutationFn: ({ id, ...data }: { id: string } & Record<string, unknown>) => api.patch(`/connections/${id}`, data),
    // Auto-save before testing must finish refreshing the editor before a fast
    // test response arrives, otherwise hydration clears the new result.
    onSuccess: (_data, variables) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: connectionKeys.list() }),
        qc.invalidateQueries({ queryKey: connectionKeys.detail(variables.id) }),
        qc.invalidateQueries({ queryKey: connectionKeys.models(variables.id) }),
        qc.invalidateQueries({ queryKey: connectionAccountKeys.all }),
        // A new embedding model on the Embeddings connection changes which file pages are ready.
        qc.invalidateQueries({ queryKey: knowledgePageStatusKey }),
        // Chat Summary vector counts name the embedding model and count vectors in its space, and Memory Recall says
        // when a chat's connection has none.
        qc.invalidateQueries({ predicate: dependsOnEmbeddingModel }),
      ]),
  });
}

export function useUploadConnectionImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, image }: { id: string; image: string }) =>
      api.post<Record<string, unknown>>(`/connections/${id}/image`, { image }),
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: connectionKeys.list() });
      qc.invalidateQueries({ queryKey: connectionKeys.detail(variables.id) });
    },
  });
}

export function useDuplicateConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post(`/connections/${id}/duplicate`),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: connectionKeys.list() }),
        qc.invalidateQueries({ queryKey: connectionAccountKeys.all }),
      ]),
  });
}

/** "Move to connection…": the Model keeps its id and takes the target Connection's key and catalog. */
export function useMoveConnection() {
  const qc = useQueryClient();
  return useMutation({
    // `model` is the target catalog's id on a move to another service.
    mutationFn: ({ id, accountId, model }: { id: string; accountId: string; model?: string }) =>
      api.post(`/connections/${id}/move`, { accountId, ...(model ? { model } : {}) }),
    onSuccess: (_data, variables) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: connectionKeys.list() }),
        qc.invalidateQueries({ queryKey: connectionKeys.detail(variables.id) }),
        qc.invalidateQueries({ queryKey: connectionKeys.models(variables.id) }),
        qc.invalidateQueries({ queryKey: connectionAccountKeys.all }),
        // A move to another service changes the model id that chats show for this Model.
        qc.invalidateQueries({ queryKey: chatKeys.list() }),
        qc.invalidateQueries({ queryKey: chatKeys.details() }),
      ]),
  });
}

export function useDeleteConnection() {
  const qc = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async (id: string) => {
      const rows = await api.get<Array<{ name: string; credentialsFromConnectionId?: string | null }>>("/connections");
      const dependants = rows.filter((row) => row.credentialsFromConnectionId === id);
      if (
        dependants.length &&
        !(await showConfirmDialog({
          title: t("connections.decision.deleteTitle"),
          message: t("connections.decision.deleteWarning", { names: dependants.map((row) => row.name).join(", ") }),
          confirmLabel: t("connections.decision.deleteConfirm"),
          tone: "destructive",
        }))
      )
        throw new Error(t("connections.decision.deleteCancelled"));
      return api.delete(`/connections/${id}`);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: connectionKeys.list() });
      qc.invalidateQueries({ queryKey: connectionAccountKeys.all });
      // Deleting the default embedding connection clears that default on the server.
      void invalidateEmbeddingDefault(qc);
      // The delete already cleared the chats' Model, or moved a catalog pick onto another Model of the
      // Connection: refetch rather than clear the cached Model, which would drop that pick.
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      qc.invalidateQueries({ queryKey: chatKeys.details() });
      // The TTS settings say whether the narrator's own source can still read (#9970), and it can be this Model.
      qc.invalidateQueries({ queryKey: ttsKeys.config });
    },
  });
}

/** Record a failed connection check so the omnibar can answer "fix this". */
function recordConnectionFailure(id: string, action: string, error: unknown) {
  useUIStore.getState().setLastAppError({
    message: error instanceof Error ? error.message : String(error),
    action,
    retry: { kind: "open-connection", id },
  });
}

/** A Model id, or one with a key or address typed in an editor but not saved yet. */
type TestInput = string | { id: string; apiKey?: string; baseUrl?: string };
const testId = (input: TestInput) => (typeof input === "string" ? input : input.id);

export type AccessCheck =
  | { supported: false }
  | {
      supported: true;
      reachable: boolean;
      /** The server's own policy refused the address. */
      blocked?: boolean;
      /** The server env flag that allows this private/local address, when applicable. */
      blockedFlag?: string;
      /** The provider answered 429 or 5xx: busy, not a wrong address. */
      transient?: boolean;
      keyOk: boolean | null;
      modelCount: number | null;
      status: number | null;
      error: string | null;
    };

/** Live address and key check for the account forms: runs 0.6 s after the user stops typing. */
export function useAccessCheck(input: {
  provider: string | null;
  baseUrl: string;
  apiKey: string;
  accountId?: string;
}) {
  const typedUrl = input.baseUrl.trim();
  const typedKey = input.apiKey.trim();
  const baseUrl = useDebouncedValue(typedUrl, 600);
  const apiKey = useDebouncedValue(typedKey, 600);
  const query = useQuery({
    queryKey: connectionKeys.accessCheck(input.provider, baseUrl, apiKey, input.accountId ?? null),
    queryFn: ({ signal }) =>
      api.post<AccessCheck>(
        "/connections/check",
        {
          provider: input.provider,
          baseUrl: baseUrl || undefined,
          apiKey: apiKey || undefined,
          accountId: input.accountId,
        },
        { signal },
      ),
    // Only send what the form still holds: after Back and a new service, the debounced values are stale.
    enabled: !!input.provider && typedUrl === baseUrl && typedKey === apiKey,
    staleTime: 30_000,
    gcTime: 60_000,
    retry: false,
    placeholderData: (previous) => previous,
  });
  // Typing, or waiting for the answer: the last answer is for other input.
  const checking = typedUrl !== baseUrl || typedKey !== apiKey || query.isFetching;
  return {
    result: checking ? undefined : query.data,
    // A provider without live checks shows no spinner.
    checking: !!input.provider && checking && query.data?.supported !== false,
    supported: query.isError ? false : query.data?.supported,
    recheck: query.refetch,
  };
}

export function useTestConnection(accountId?: string) {
  const qc = useQueryClient();
  const recordTest = (input: TestInput, message: string | null, errorCode: "AUTH_REJECTED" | null = null) => {
    if (typeof input !== "string" && (input.apiKey !== undefined || input.baseUrl !== undefined)) return;
    const id = testId(input);
    const row = qc
      .getQueryData<Array<{ id: string; accountId?: string | null }>>(connectionKeys.list())
      ?.find((row) => row.id === id);
    const target = row?.accountId ?? accountId;
    if (target) {
      const ui = useUIStore.getState();
      ui.setConnectionTestFailure(
        target,
        message === null ? null : message.trim() || translate("connections.accounts.testFailed"),
      );
      ui.setConnectionTestErrorCode(target, errorCode);
    }
  };
  return useMutation({
    mutationFn: (input: TestInput) => {
      const { id, ...draft } = typeof input === "string" ? { id: input } : input;
      return api.post<ConnectionTestResult>(`/connections/${id}/test`, {
        debugMode: useUIStore.getState().debugMode,
        ...draft,
      });
    },
    onError: (error, input) => {
      if (askAfterPermissionRefusal(error)) return;
      recordTest(input, error instanceof Error ? error.message : String(error));
      recordConnectionFailure(testId(input), translate("connections.actions.test"), error);
    },
    // A failed check still answers 200 with `success: false`.
    onSuccess: (result, input) => {
      recordTest(
        input,
        result.success ? null : result.message,
        !result.success && result.errorCode === "AUTH_REJECTED" ? result.errorCode : null,
      );
      if (result.success) useUIStore.getState().setLastAppError(null);
      else recordConnectionFailure(testId(input), translate("connections.actions.test"), result.message);
    },
  });
}

/** Send test message. `signal` is the editor's Cancel: it stops the wait here and the request on the server. */
export function useTestMessage() {
  return useMutation({
    mutationFn: ({ id, signal }: { id: string; signal?: AbortSignal }) =>
      api.post<{
        success: boolean;
        response: string;
        latencyMs: number;
        error?: string;
        /** "TIMEOUT": no answer within `timeoutMs`. */
        errorCode?: string;
        timeoutMs?: number;
        outputTokens?: number | null;
        finishReason?: string | null;
      }>(`/connections/${id}/test-message`, { debugMode: useUIStore.getState().debugMode }, { signal }),
    onError: (error, { id, signal }) => {
      if (signal?.aborted || askAfterPermissionRefusal(error)) return;
      recordConnectionFailure(id, translate("ui.connections.connectioneditor.sendTestMessage"), error);
    },
    onSuccess: (result, { id }) =>
      result.success
        ? useUIStore.getState().setLastAppError(null)
        : recordConnectionFailure(
            id,
            translate("ui.connections.connectioneditor.sendTestMessage"),
            // The timeout is said in the app's language, as the editor says it.
            result.errorCode === "TIMEOUT"
              ? translate("ui.connections.connectioneditor.testMessageTimedOut", {
                  count: Math.round((result.timeoutMs ?? 0) / 1000),
                  seconds: Math.round((result.timeoutMs ?? 0) / 1000),
                })
              : (result.error ?? translate("connections.actions.unknownError")),
          ),
  });
}

export interface ClaudeSubscriptionDiagnosis {
  success: boolean;
  requestedModel: string;
  modelsBilled: string[];
  modelUsageDetail: Array<{ model: string; inputTokens: number; outputTokens: number }>;
  billedDifferent: boolean;
  fastModeState: "off" | "cooldown" | "on" | null;
  response: string;
  errors: string[];
  latencyMs: number;
}

export function useDiagnoseClaudeSubscription() {
  return useMutation({
    mutationFn: (id: string) =>
      api.post<ClaudeSubscriptionDiagnosis>(`/connections/${id}/diagnose-claude-subscription`),
  });
}

export function useTestImageGeneration() {
  return useMutation({
    mutationFn: (id: string) =>
      api.post<{
        success: boolean;
        base64: string | null;
        mimeType: string | null;
        latencyMs: number;
        prompt: string;
        error?: string;
      }>(`/connections/${id}/test-image`),
  });
}

/** One short text through the source semantic search uses; `dimensions` is the vector size it returned. */
export function useTestEmbedding() {
  return useMutation({
    mutationFn: (id: string) =>
      api.post<{
        success: boolean;
        message: string;
        latencyMs: number;
        dimensions?: number;
        model?: string;
        endpoint?: string;
      }>(`/connections/${id}/test-embedding`, {}),
  });
}

export function useTestVideoGeneration() {
  return useMutation({
    mutationFn: (id: string) =>
      api.post<{
        success: boolean;
        base64: string | null;
        mimeType: string | null;
        latencyMs: number;
        prompt: string;
        error?: string;
      }>(`/connections/${id}/test-video`),
  });
}

export type { RemoteConnectionModel };

/** A connection's model list; `fetchedAt` is set when the list is the one saved on the connection. */
export type ConnectionModelList = {
  models: RemoteConnectionModel[];
  loras?: RemoteConnectionModel[];
  fetchedAt?: string;
  /** What changed between the last two saved lists that differed (a proxy adding or dropping models). */
  changes?: { since: string; at: string; added: string[]; removed: string[] };
  /** "plan" or "free" when one word says how the whole Connection is paid for. */
  billing?: ConnectionBilling;
};

/** What the cached catalogs say about one model: its cost badge and price, whether it is retiring, what it reads. */
export type CachedModelFacts = Pick<
  RemoteConnectionModel,
  "cost" | "pricing" | "deprecated" | "retiresAt" | "inputModalities" | "outputModalities" | "capabilities"
>;

export type CachedCatalogFacts = {
  of: (modelId: string | null | undefined) => CachedModelFacts | undefined;
  /** The catalog mixes models in the plan with paid ones (NanoGPT), so "Paid" says something. */
  showPaid: boolean;
  /** Models in the cached catalogs; undefined while none is cached. */
  count?: number;
  /** The cached catalogs' model ids, one set per catalog (the Add window's model search reads them). */
  idSets: ReadonlyArray<ReadonlySet<string>>;
  /** The provider's own name for a model, when it differs from the id. */
  nameOf: (modelId: string | null | undefined) => string | undefined;
  /** The cached catalogs' facts, one map per catalog. */
  factSets: ReadonlyArray<ReadonlyMap<string, CachedModelFacts>>;
};

type CatalogIndex = {
  byId: Map<string, CachedModelFacts>;
  ids: Set<string>;
  names: Map<string, string>;
  showPaid: boolean;
};
const catalogIndexes = new WeakMap<ConnectionModelList, CatalogIndex>();

/** One catalog's facts, indexed once per fetched list. */
function indexCatalog(list: ConnectionModelList): CatalogIndex {
  let index = catalogIndexes.get(list);
  if (index) return index;
  index = { byId: new Map(), ids: new Set(), names: new Map(), showPaid: false };
  for (const model of list.models ?? []) {
    index.ids.add(model.id);
    if (model.name && model.name !== model.id) index.names.set(model.id, model.name);
    if (model.cost === "included" || model.cost?.startsWith("multiplier:")) index.showPaid = true;
    if (
      model.cost ||
      model.deprecated ||
      model.retiresAt ||
      model.inputModalities?.length ||
      model.outputModalities?.length ||
      model.capabilities?.logprobs
    ) {
      index.byId.set(model.id, {
        cost: model.cost,
        pricing: model.pricing,
        deprecated: model.deprecated,
        retiresAt: model.retiresAt,
        inputModalities: model.inputModalities,
        outputModalities: model.outputModalities,
        capabilities: model.capabilities,
      });
    }
  }
  catalogIndexes.set(list, index);
  return index;
}

/**
 * Cost and retirement facts from the model catalogs, one result per group of Connection ids (a card's Models).
 * It shares the pickers' query keys. Each group loads one saved list (its first Model whose provider keeps one;
 * a Connection's Models share it), which the server answers without asking the provider; the rest read the cache.
 */
export function useCachedCatalogFacts(groups: ReadonlyArray<readonly string[]>): CachedCatalogFacts[] {
  const ids = [...new Set(groups.flat())];
  const { data: connections } = useConnections();
  const providerOf = new Map(
    ((connections ?? []) as Array<{ id: string; provider: string }>).map((row) => [row.id, row.provider]),
  );
  const loaded = new Set(
    groups.flatMap((group) => {
      const id = group.find((entry) => connectionSavesModelList(providerOf.get(entry) ?? "image_generation"));
      return id ? [id] : [];
    }),
  );
  const results = useQueries({
    queries: ids.map((id) =>
      loaded.has(id)
        ? {
            queryKey: connectionKeys.models(id),
            queryFn: () => api.get<ConnectionModelList>(connectionModelsPath(id)),
            staleTime: MODEL_LIST_TTL,
            gcTime: MODEL_LIST_TTL,
            retry: false,
            retryOnMount: false,
          }
        : // Disabled, not skipToken: a refetch of this shared key (Refresh, invalidate) may read this observer's queryFn.
          {
            queryKey: connectionKeys.models(id),
            queryFn: () => api.get<ConnectionModelList>(connectionModelsPath(id)),
            enabled: false,
          },
    ),
  });
  const indexById = new Map(
    ids.flatMap((id, i) => {
      const data = results[i]?.data as ConnectionModelList | undefined;
      return data ? [[id, indexCatalog(data)] as const] : [];
    }),
  );
  return groups.map((group) => {
    const indexes = group.flatMap((id) => indexById.get(id) ?? []);
    return {
      of: (modelId) => {
        if (!modelId) return undefined;
        for (const index of indexes) {
          const facts = index.byId.get(modelId);
          if (facts) return facts;
        }
        return undefined;
      },
      showPaid: indexes.some((index) => index.showPaid),
      count: indexes.length ? new Set(indexes.flatMap((index) => [...index.ids])).size : undefined,
      idSets: indexes.map((index) => index.ids),
      nameOf: (modelId) => {
        if (!modelId) return undefined;
        for (const index of indexes) {
          const name = index.names.get(modelId);
          if (name) return name;
        }
        return undefined;
      },
      factSets: indexes.map((index) => index.byId),
    };
  });
}

/** The rule for a Model that reads images or may (its catalog does not say it cannot). */
export function useMayReadImages() {
  const rows = (useConnections().data ?? []) as Array<{
    id: string;
    provider?: string | null;
    accountId?: string | null;
    imageInput?: string | null;
  }>;
  const chatRows = rows.filter((row) => isChatProvider(row.provider ?? ""));
  const catalogs = useCachedCatalogFacts(
    chatRows.map((row) =>
      row.accountId ? chatRows.filter((peer) => peer.accountId === row.accountId).map((peer) => peer.id) : [row.id],
    ),
  );
  return (row: { id: string; model?: string | null }) => {
    const index = chatRows.findIndex((entry) => entry.id === row.id);
    const chatRow = chatRows[index];
    if (!chatRow) return true;
    // The user's own setting and the provider's list come first; the model id is the last guess.
    return (modelReadsImages(chatRow, catalogs[index]?.of(row.model)) ?? modelIdReadsImages(row.model ?? "")) !== false;
  };
}

/**
 * The one yes for outside reads on Connections: NanoGPT plan badges, public price lists and balance reads.
 * "on", "off", or null while the user has not chosen (null reads as off). Asking names every site the server
 * reads; a choice reloads the model lists and the balances.
 */
export function useOutsideReads() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const path = `/app-settings/${OUTSIDE_READS_SETTINGS_KEY}`;
  const queryKey = [...connectionKeys.all, "setting", OUTSIDE_READS_SETTINGS_KEY];
  const query = useQuery({
    queryKey,
    queryFn: async () => (await api.get<{ value: string | null }>(path)).value,
    staleTime: Infinity,
  });
  const save = useMutation({
    mutationFn: (value: "on" | "off") => api.put(path, { value }),
    onSuccess: (_data, value) => {
      qc.setQueryData(queryKey, value);
      void qc.invalidateQueries({ queryKey: [...connectionKeys.all, "models"] });
      void qc.invalidateQueries({ queryKey: connectionAccountKeys.all });
    },
  });
  const ask = async () => {
    const allowed = await showConfirmDialog({
      title: t("connections.outsideReads.title"),
      message: t("connections.outsideReads.message"),
      confirmLabel: t("connections.outsideReads.allow"),
      cancelLabel: t("connections.outsideReads.notNow"),
    });
    save.mutate(allowed ? "on" : "off");
  };
  return { value: query.isSuccess ? (query.data ?? null) : undefined, ask, turnOff: () => save.mutate("off") };
}

/** A model list stays fresh for six hours; Refresh asks sooner. */
const MODEL_LIST_TTL = 6 * 60 * 60_000;

const connectionModelsPath = (id: string, refresh = false, address?: string) => {
  const query = new URLSearchParams();
  if (refresh) query.set("refresh", "true");
  // An Own address still being typed: the server lists that path live, without saving it.
  if (address !== undefined) query.set("address", address);
  const search = query.toString();
  return `/connections/${encodeURIComponent(id)}/models${search ? `?${search}` : ""}`;
};

/** The server got no answer from the provider (address gone, refused, timed out). */
const isUnreachable = (error: unknown) =>
  error instanceof ApiError && !!(error.payload as { unreachable?: unknown } | undefined)?.unreachable;

/** A list load that found the server unreachable, or reached it again, changes what the Connections page shows. */
function loadModelList(qc: ReturnType<typeof useQueryClient>, id: string, refresh = false, address?: string) {
  return api.get<ConnectionModelList>(connectionModelsPath(id, refresh, address)).then(
    (list) => {
      if (refresh) void qc.invalidateQueries({ queryKey: connectionAccountKeys.list() });
      return list;
    },
    (error: unknown) => {
      if (isUnreachable(error)) void qc.invalidateQueries({ queryKey: connectionAccountKeys.list() });
      throw error;
    },
  );
}

/** 409: the connection's provider, address or key changed while its list loaded, so that list is not kept. */
const isStaleModelList = (error: unknown) => error instanceof ApiError && error.status === 409;

/**
 * A connection's model list. The server answers from the list saved on the connection and asks the provider
 * only when nothing is saved yet, so opening a picker again costs no provider call. A failed load is not
 * retried each time a picker opens; Refresh asks again.
 */
export function useConnectionModels(id: string | null | undefined, enabled = true, address?: string) {
  const qc = useQueryClient();
  return useQuery({
    // A typed Own address has a list of its own, beside the saved one.
    queryKey:
      address !== undefined ? [...connectionKeys.models(id ?? ""), "at", address] : connectionKeys.models(id ?? ""),
    queryFn: () => loadModelList(qc, id ?? "", false, address),
    enabled: enabled && !!id && id !== "random",
    staleTime: MODEL_LIST_TTL,
    gcTime: MODEL_LIST_TTL,
    // A list that went stale while loading is asked for again once; other failures wait for Refresh.
    retry: (failureCount, error) => isStaleModelList(error) && failureCount < 1,
    retryOnMount: false,
  });
}

/** The saved model lists of these catalog rows, for counts; the server asks the provider only when none is saved. */
export function useModelLists(ids: readonly string[]) {
  const qc = useQueryClient();
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: connectionKeys.models(id),
      queryFn: () => loadModelList(qc, id),
      staleTime: MODEL_LIST_TTL,
      gcTime: MODEL_LIST_TTL,
      retry: false,
      retryOnMount: false,
    })),
  });
}

/** How many models a provider offers, read once right after it is added. */
export function useCountConnectionModels() {
  const qc = useQueryClient();
  // One function for the client's life: the model pickers read every catalog in an effect that depends on it, and a
  // new function each render re-ran that effect (and its fetches) on every render while a picker was open (V-80).
  return useCallback(
    (id: string) =>
      qc
        .fetchQuery({
          queryKey: connectionKeys.models(id),
          queryFn: () => api.get<ConnectionModelList>(connectionModelsPath(id)),
          staleTime: MODEL_LIST_TTL,
        })
        .then((list) => list.models.length)
        .catch(() => null),
    [qc],
  );
}

/** Fetch the provider's list again and replace the saved one. */
export function useRefreshConnectionModels() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => loadModelList(qc, id, true),
    onSuccess: (data, id) => qc.setQueryData(connectionKeys.models(id), data),
    // A refresh made with settings that have since changed is not cached; load the list for the new ones.
    onError: (error, id) => {
      if (isStaleModelList(error)) void qc.invalidateQueries({ queryKey: connectionKeys.models(id) });
    },
  });
}

/** Pin or unpin a model on a connection. The pin shows at once and is undone if saving fails. */
export function useSetConnectionModelPinned() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: [...CONNECTION_SAVE_MUTATION_KEY, "pin"],
    mutationFn: ({ id, model, pinned }: { id: string; model: string; pinned: boolean }) =>
      api.post<{ pinnedModels: string[] }>(`/connections/${encodeURIComponent(id)}/pinned-models`, { model, pinned }),
    onMutate: async ({ id, model, pinned }) => {
      await qc.cancelQueries({ queryKey: connectionKeys.list() });
      const previous = qc.getQueryData<unknown[]>(connectionKeys.list());
      qc.setQueryData<unknown[]>(connectionKeys.list(), (rows) =>
        rows?.map((row) => {
          const record = row as Record<string, unknown>;
          if (record.id !== id) return row;
          const current = parsePinnedModels(record.pinnedModels);
          const next = pinned
            ? current.includes(model)
              ? current
              : [...current, model].slice(0, MAX_PINNED_MODELS)
            : current.filter((entry) => entry !== model);
          return { ...record, pinnedModels: JSON.stringify(next) };
        }),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) qc.setQueryData(connectionKeys.list(), context.previous);
    },
    onSettled: (_data, _error, variables) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: connectionKeys.list() }),
        qc.invalidateQueries({ queryKey: connectionKeys.detail(variables.id) }),
      ]),
  });
}

/**
 * The selected model's live capabilities, for the parameter panel. Reads the connection's model list (the one saved
 * on the connection, fetched once when there is none), and only for providers whose list reports what each model accepts:
 * other providers get no background fetch. Returns null while loading, on failure, or when the provider reports nothing,
 * and the panel then falls back to its built-in rules.
 */
export function useModelParameterCapabilities(
  connection: { id?: string | null; provider?: string | null; model?: string | null } | null | undefined,
): ModelParameterCapabilities | null {
  const id = connection?.id ?? "";
  const provider = connection?.provider ?? "";
  const enabled = !!id && id !== "random" && REASONING_LIST_PROVIDERS.has(provider);
  const { data } = useConnectionModels(id, enabled);
  const refused = useRefusedParameters(connection);
  const listed =
    enabled && connection?.model
      ? (data?.models?.find((model) => model.id === connection.model)?.capabilities ?? null)
      : null;
  if (!refused?.length) return listed;
  return { ...(listed ?? {}), refusedParameters: refused };
}

/** Providers whose requests can learn refused settings (the OpenAI-compatible request path). */
const NO_REFUSAL_MEMORY_PROVIDERS = new Set([
  "anthropic",
  "claude_subscription",
  "google",
  "google_vertex",
  "grok_subscription",
  "openai_chatgpt",
  "local_sidecar",
]);

/**
 * Settings this Model's service refused for the model: the Engine resent the request without them and now leaves them
 * out, so the panel hides them too. Rechecked whenever the panel opens, since a refusal can happen in any chat.
 */
function useRefusedParameters(
  connection: { id?: string | null; provider?: string | null; model?: string | null } | null | undefined,
): GenerationParameterKey[] | null {
  const id = connection?.id ?? "";
  const model = connection?.model ?? "";
  const enabled = !!id && id !== "random" && !!model && !NO_REFUSAL_MEMORY_PROVIDERS.has(connection?.provider ?? "");
  const { data } = useQuery({
    queryKey: [...connectionKeys.all, "refused-parameters", id, model] as const,
    queryFn: () =>
      api.get<{ parameters?: GenerationParameterKey[] }>(
        `/connections/${encodeURIComponent(id)}/refused-parameters?model=${encodeURIComponent(model)}`,
      ),
    enabled,
    staleTime: 30_000,
    retry: false,
  });
  return enabled ? (data?.parameters ?? null) : null;
}

/** One NanoGPT quota window; counters are null when the lookup was unavailable. */
export type NanoGptQuotaWindow = {
  used: number | null;
  remaining: number | null;
  /** A fraction, not a percentage; may exceed 1. */
  percentUsed: number | null;
  /** UNIX epoch milliseconds. */
  resetAt: number | null;
  degraded: boolean;
};

export type NanoGptSubscriptionUsage = {
  active: boolean;
  state: string;
  limits: {
    dailyInputTokens: number | null;
    weeklyInputTokens: number | null;
    dailyImages: number | null;
  };
  dailyInputTokens: NanoGptQuotaWindow | null;
  weeklyInputTokens: NanoGptQuotaWindow | null;
  dailyImages: NanoGptQuotaWindow | null;
  currentPeriodEnd: string | null;
  credential: "management_token" | "api_key";
  /** Provider id the reading belongs to, so the meter is labelled from data. */
  provider: string;
};

export type SubscriptionUsage = NanoGptSubscriptionUsage | PlanUsage;

/** Whether a plan window is used up. On NanoGPT only the models in the plan stop; paid ones still run. */
export function usageAtLimit(usage: SubscriptionUsage | undefined): boolean {
  if (!usage) return false;
  const windows = "windows" in usage ? usage.windows : [usage.dailyInputTokens, usage.weeklyInputTokens];
  return windows.some((window) => (window?.percentUsed ?? 0) >= 1);
}

/** Read a connection's subscription usage for the usage widget. */
export function useSubscriptionUsage(connectionId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: connectionKeys.subscriptionUsage(connectionId ?? ""),
    queryFn: () => api.get<SubscriptionUsage>(`/connections/${connectionId}/subscription-usage`),
    enabled: enabled && !!connectionId,
    // Quotas move slowly, NanoGPT and ChatGPT may rate limit reads, and a Claude
    // reading starts a Claude Code process on the host; keep it calm.
    staleTime: 60_000,
    retry: false,
  });
}

/** A sign-in from the connection window is running: Claude Code is downloading or checked, or the browser is open. */
export function isSigningInToClaude(status: ClaudeCodeStatus | undefined): boolean {
  return status?.signIn?.state === "starting" || status?.signIn?.state === "waiting";
}

/**
 * Whether Claude (Subscription) has a Claude Code to run on the server's computer, and in the desktop app whether it
 * is signed in. Read again every second while it downloads, while a sign-in runs, and while `active` (a test that may
 * start the download is running).
 */
export function useClaudeCodeStatus(enabled: boolean, active = false) {
  const query = useQuery({
    queryKey: connectionKeys.claudeCode(),
    queryFn: () => api.get<ClaudeCodeStatus>("/connections/claude-code"),
    enabled,
    refetchInterval: (query) =>
      active || query.state.data?.state === "downloading" || isSigningInToClaude(query.state.data) ? 1_000 : false,
  });
  // A download can fail between two reads; read once more when the test ends so a failure shows.
  const { refetch } = query;
  const wasActive = useRef(active);
  useEffect(() => {
    if (wasActive.current && !active && enabled) void refetch();
    wasActive.current = active;
  }, [active, enabled, refetch]);
  return query;
}

/** Try again after a failed Claude Code download. */
export function useRetryClaudeCodeDownload() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<ClaudeCodeStatus>("/connections/claude-code/download"),
    onSuccess: (status) => qc.setQueryData(connectionKeys.claudeCode(), status),
  });
}

/** The last login the connection window saw, kept while it is closed, so a sign-in that ends meanwhile is noticed. */
let lastClaudeAccount: NonNullable<ClaudeCodeStatus["signIn"]>["account"] | undefined;

/**
 * Sign in to Claude from the connection window (desktop app): Claude Code opens the browser on this computer. `status`
 * is the window's useClaudeCodeStatus answer: once it turns signed in, what the window read from the login (the model
 * lists and the plan usage) is read again.
 */
export function useClaudeSignIn(status: ClaudeCodeStatus | undefined) {
  const qc = useQueryClient();
  const account = status?.signIn?.account;
  useEffect(() => {
    if (!account) return;
    if (account === "signed_in" && lastClaudeAccount !== undefined && lastClaudeAccount !== "signed_in") {
      void qc.invalidateQueries({ queryKey: connectionKeys.all });
    }
    lastClaudeAccount = account;
  }, [account, qc]);
  const press = (path: string) => ({
    // A status read already on its way must not land after this answer and undo it, and one that started during the
    // press may hold an older answer: read again once the press is done.
    onMutate: () => qc.cancelQueries({ queryKey: connectionKeys.claudeCode() }),
    mutationFn: () => api.post<ClaudeCodeStatus>(path),
    onSuccess: (status: ClaudeCodeStatus) => qc.setQueryData(connectionKeys.claudeCode(), status),
    onSettled: () => qc.invalidateQueries({ queryKey: connectionKeys.claudeCode() }),
  });
  const start = useMutation(press("/connections/claude-code/sign-in"));
  const cancel = useMutation(press("/connections/claude-code/sign-in/cancel"));
  return { start, cancel };
}

export function useSaveConnectionDefaults() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, params }: { id: string; params: Record<string, unknown> | null }) =>
      api.put(`/connections/${id}/default-parameters`, params),
    // Returning the promise makes mutateAsync wait for the refetches, so the
    // follow-up connection save cannot race in an older defaults snapshot.
    onSuccess: (_data, variables) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: connectionKeys.list() }),
        qc.invalidateQueries({ queryKey: connectionKeys.detail(variables.id) }),
      ]),
  });
}

/** Upload a Connection's (account's) picture. Its icon and reset go through `useUpdateConnectionAccount` (`icon`). */
export function useUploadConnectionAccountImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, image }: { id: string; image: string }) =>
      api.post<Record<string, unknown>>(`/connection-accounts/${id}/image`, { image }),
    onSuccess: () => qc.invalidateQueries({ queryKey: connectionAccountKeys.all }),
  });
}

/** Model servers on the Marinara server's machine: asked once each time the panel opens, never polled. */
export function useLocalServers(enabled = true) {
  return useQuery({
    queryKey: connectionKeys.localServers(),
    enabled,
    queryFn: () => api.get<{ servers: LocalServer[] }>("/connections/local-servers"),
    select: (data) => data.servers,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

/**
 * How many reference pictures an image connection sends to its model (0: it draws from the prompt alone),
 * or null while unknown. Pictures past it are shown as "Not sent".
 */
export function useImageReferencePictureLimit(connectionId: string | null | undefined): number | null {
  const id = connectionId ?? "";
  const { data } = useQuery({
    queryKey: [...connectionKeys.all, "reference-pictures", id] as const,
    queryFn: () => api.get<{ limit?: number }>(`/connections/${encodeURIComponent(id)}/reference-pictures`),
    enabled: !!id,
    staleTime: 30_000,
    retry: false,
  });
  return id && typeof data?.limit === "number" ? data.limit : null;
}
