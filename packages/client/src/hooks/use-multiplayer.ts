import { useEffect } from "react";
import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  multiplayerErrorCodeSchema,
  type MultiplayerErrorCode,
  type MultiplayerStatus,
  type MultiplayerHostState,
  type MultiplayerGuestSession,
  type MultiplayerAction,
} from "@marinara-engine/shared";
import { api, ApiError } from "../lib/api-client";
import { RUNS_ON_PHONE } from "../lib/build-flags";
import { writeStoredText } from "../lib/stored-settings";
import { invalidateChatMessages, invalidateChatRecords } from "../lib/chat-keys";

export const multiplayerKeys = {
  all: ["multiplayer"] as const,
  status: ["multiplayer", "status"] as const,
  host: ["multiplayer", "host"] as const,
  guest: ["multiplayer", "guest"] as const,
};
const DISABLED_STORAGE_KEY = "marinara-multiplayer-disabled";
const multiplayerStatusQuery = queryOptions({
  queryKey: multiplayerKeys.status,
  queryFn: ({ signal }) => api.get<MultiplayerStatus>("/multiplayer/status", { signal }),
  // Unrelated app invalidations must not wake an optional feature. Only explicit controls refresh it.
  staleTime: "static",
  gcTime: Infinity,
  refetchOnMount: false,
  refetchOnWindowFocus: false,
  refetchOnReconnect: false,
  retryOnMount: false,
  retry: false,
  // A phone neither hosts nor joins a room; without a status every way in stays hidden (#11270).
  enabled: !RUNS_ON_PHONE,
});

async function stopMultiplayerQueries(queryClient: QueryClient, notifyOtherTabs = false) {
  await queryClient.cancelQueries({ queryKey: multiplayerKeys.all });
  queryClient.setQueryData<MultiplayerStatus>(multiplayerKeys.status, (status) =>
    status && (status.enabled || status.hosting || status.joined)
      ? { ...status, enabled: false, hosting: false, joined: false }
      : status,
  );
  // Where storage is unavailable, an active tab also stops on its next disabled response.
  if (notifyOtherTabs) writeStoredText(DISABLED_STORAGE_KEY, String(Date.now()));
  queryClient.setQueryData(multiplayerKeys.host, null);
  queryClient.setQueryData(multiplayerKeys.guest, null);
}

/** The chats whose messages multiplayer writes: the room this tab hosts and the guest's own copy. */
function multiplayerSessionChatIds(queryClient: QueryClient) {
  return [
    queryClient.getQueryData<MultiplayerHostState | null>(multiplayerKeys.host)?.chatId,
    queryClient.getQueryData<MultiplayerGuestSession | null>(multiplayerKeys.guest)?.localChatId,
  ];
}

/**
 * After a multiplayer call: every chat's record, since a call can change a room's metadata, make a chat or clear saved
 * rooms in any chat, and the messages of the session chats and of a chat the answer names.
 */
export function invalidateMultiplayerChats(queryClient: QueryClient, result: unknown, sessionChatIds: unknown[]) {
  const named = result && typeof result === "object" ? result : {};
  const chatIds = new Set(
    [...sessionChatIds, "chatId" in named && named.chatId, "localChatId" in named && named.localChatId].filter(
      (id): id is string => typeof id === "string" && id.length > 0,
    ),
  );
  return Promise.all([
    invalidateChatRecords(queryClient),
    ...[...chatIds].map((chatId) => invalidateChatMessages(queryClient, chatId)),
  ]);
}

/** Only fixed protocol codes may cross into the guest presentation. */
export function multiplayerActionError(error: unknown): MultiplayerErrorCode | null {
  const payload = error instanceof ApiError ? error.payload : null;
  if (!payload || typeof payload !== "object" || !("error" in payload)) return null;
  const result = multiplayerErrorCodeSchema.safeParse(payload.error);
  return result.success ? result.data : null;
}

export function useMultiplayerStatus() {
  const queryClient = useQueryClient();
  const query = useQuery(multiplayerStatusQuery);
  const available = query.data?.available;
  const enabled = query.data?.enabled;
  useEffect(() => {
    if (available === undefined || enabled === undefined) return;
    if (!available || !enabled) {
      void stopMultiplayerQueries(queryClient);
      return;
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === DISABLED_STORAGE_KEY && event.newValue) void stopMultiplayerQueries(queryClient);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [available, enabled, queryClient]);
  return query;
}

function useMultiplayerSession<T>(role: "host" | "guest", enabled: boolean) {
  const queryClient = useQueryClient();
  const status = useMultiplayerStatus();
  const activeKey = role === "host" ? "hosting" : "joined";
  const active = enabled && status.data?.available === true && status.data.enabled && status.data[activeKey];
  return useQuery({
    queryKey: multiplayerKeys[role],
    queryFn: async ({ signal }) => {
      const current = queryClient.getQueryData<MultiplayerStatus>(multiplayerKeys.status);
      if (!current?.available || !current.enabled || !current[activeKey]) return null;
      try {
        const session = await api.get<T | null>(`/multiplayer/${role}`, { signal });
        if (!session) {
          queryClient.setQueryData<MultiplayerStatus>(multiplayerKeys.status, (value) =>
            value ? { ...value, [activeKey]: false } : value,
          );
        }
        return session;
      } catch (error) {
        if ((error instanceof ApiError && error.status === 404) || multiplayerActionError(error) === "disabled") {
          await stopMultiplayerQueries(queryClient, true);
          return null;
        }
        throw error;
      }
    },
    enabled: active,
    refetchInterval: (query) =>
      active && (role !== "guest" || (query.state.data as MultiplayerGuestSession | null)?.state.phase !== "ended")
        ? 2_000
        : false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: false,
  });
}

export function useMultiplayerHost(enabled = true) {
  return useMultiplayerSession<MultiplayerHostState>("host", enabled);
}

export function useMultiplayerGuest(enabled = true) {
  return useMultiplayerSession<MultiplayerGuestSession>("guest", enabled);
}

/** Local authenticated controls only; peer actions never choose an API path. */
export function useMultiplayerMutation<TData, TVariables>(path: string, method: "post" | "put" | "delete" = "post") {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: TVariables) => (method === "delete" ? api.delete<TData>(path) : api[method]<TData>(path, data)),
    // Read before the request: a stop clears the sessions, and a poll during it can cache that before onSuccess.
    onMutate: () => multiplayerSessionChatIds(queryClient),
    onSuccess: async (result, data, chatIdsBefore) => {
      const sessionChatIds = [...chatIdsBefore, ...multiplayerSessionChatIds(queryClient)];
      if (path === "/multiplayer/settings" && data && typeof data === "object" && "enabled" in data && !data.enabled) {
        await stopMultiplayerQueries(queryClient, true);
        await invalidateMultiplayerChats(queryClient, result, sessionChatIds);
        return;
      }
      if (path === "/multiplayer/host" || path === "/multiplayer/join") {
        const current = queryClient.getQueryData<MultiplayerStatus>(multiplayerKeys.status);
        if (!current?.available || !current.enabled) {
          await invalidateMultiplayerChats(queryClient, result, sessionChatIds);
          return;
        }
        if (result) {
          const host = path === "/multiplayer/host";
          queryClient.setQueryData(host ? multiplayerKeys.host : multiplayerKeys.guest, result);
          queryClient.setQueryData(multiplayerKeys.status, { ...current, [host ? "hosting" : "joined"]: true });
        }
      }
      await Promise.all([
        // Preserve the successful write if its follow-up status read fails, as invalidation does.
        queryClient.fetchQuery({ ...multiplayerStatusQuery, staleTime: 0 }).catch(() => undefined),
        queryClient.invalidateQueries({ queryKey: multiplayerKeys.all }),
        invalidateMultiplayerChats(queryClient, result, sessionChatIds),
      ]);
    },
    onError: async (error) => {
      if ((error instanceof ApiError && error.status === 404) || multiplayerActionError(error) === "disabled") {
        await stopMultiplayerQueries(queryClient, true);
      } else if (multiplayerActionError(error) === "stale-action") {
        await queryClient.invalidateQueries({ queryKey: multiplayerKeys.all });
      }
    },
  });
}

export function useMultiplayerParticipantAction(host: boolean) {
  return useMultiplayerMutation<unknown, MultiplayerAction>(`/multiplayer/${host ? "host/action" : "guest/action"}`);
}
