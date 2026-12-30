import { useCallback, useEffect, useRef, useState } from "react";
import { create } from "zustand";
import {
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  useQuery,
  useInfiniteQuery,
  useMutation,
  useMutationState,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { api, ApiError, isRequestTimeoutError, requestTimeoutSignal } from "../lib/api-client";
import { EXPORT_FAILED_TOAST_ID } from "../lib/file-download";
import { translate } from "../localization/i18n";
import { useChatStore } from "../stores/chat.store";
import { chatKeys, advancedMemoryKeys, chatMessageSearchKeys, invalidateChatMessages } from "../lib/chat-keys";
import { toastError } from "../lib/error-text";
import { readChatMetadata, remapChatWizardDefaultsChoices } from "../lib/chat-wizard-defaults";
import { useAgentStore } from "../stores/agent.store";
import { useGameStateStore } from "../stores/game-state.store";
import { useEncounterStore } from "../stores/encounter.store";
import { useUIStore } from "../stores/ui.store";
import { clearBrowserRuntimeCaches } from "../lib/browser-runtime";
import {
  deletesAfterFetch,
  onTranscriptFetched,
  removeMessagesFromPages,
  shouldRefetchMessagesOnReconnect,
  type ConfirmedDelete,
} from "../lib/message-page-cache";
import { normalizeHydratedMessage } from "../lib/message-hydration";
import { notifyTTSUserMessageReady } from "../lib/tts-autoplay";
import { trackChatMetadataSave, waitForPendingChatMetadataSaves } from "../lib/chat-metadata-save-barrier";
import { isMessageHidden } from "../lib/message-visibility";
import { copyLocalSpriteVisualSettings } from "../components/chat/local-sprite-visual-settings";
import { lorebookKeys } from "./use-lorebooks";
import { characterKeys } from "./use-characters";
import { personaCacheKeys } from "../lib/persona-cache";
import { achievementKeys, trackAchievementEvent } from "./use-achievements";
import { useSmallModelsRun } from "./use-local-models";
import {
  agentLorebookAttachmentPatchesSchema,
  mergeAgentLorebookAttachments,
  normalizeAdvancedMemorySettings,
  normalizeChatSummaryEntries,
  type ChatMode,
  type ChatModelPick,
  type ConversationStoryTime,
} from "@marinara-engine/shared";
import type {
  AdvancedMemoryStatus,
  Chat,
  ChatBranchGraphEntry,
  ChatMemoryChunk,
  ChatMemoryRecallExportPayload,
  ChatMemoryRecallImportResult,
  ConversationPresenceStatus,
  ConversationStatusOverride,
  WeekSchedule,
  ChatSummaryEntry,
  GameToolPlanningInfo,
  ConversationNote,
  PendingInfluence,
  ExportEnvelope,
  GameState,
  Message,
  MessageSwipe,
  MessageTrashEntry,
  DaySummaryEntry,
  WeekSummaryEntry,
  HomeFeedSnapshot,
  ChatPersonaAttributionsSummary,
  ReassignMessagePersonaInput,
  PeekPromptMessage,
  RestoredStockPreset,
} from "@marinara-engine/shared";

import { useRollingBackfillStore } from "../stores/backfill.store";
import { homeFeedKeys } from "./use-home-feed";
import { generationStatusKeys } from "../lib/query-keys";

export { chatKeys } from "../lib/chat-keys";

export const conversationStatusKeys = {
  all: ["conversation-status"] as const,
  detail: (chatId: string) => [...conversationStatusKeys.all, chatId] as const,
};

export type ConversationStatusEntry = {
  status: ConversationPresenceStatus;
  activity: string;
  schedule?: WeekSchedule;
  override?: ConversationStatusOverride;
  lastContact?: string;
};

/** Each character's live presence in a Conversation, as the presence card and Get reply now's row show it. */
export function useConversationStatuses(chatId: string, enabled: boolean) {
  return useQuery({
    queryKey: conversationStatusKeys.detail(chatId),
    queryFn: async ({ signal }) =>
      api.get<{
        statuses: Record<string, ConversationStatusEntry>;
        needsRefresh?: boolean;
        storyTime?: ConversationStoryTime | null;
      }>(`/conversation/status/${chatId}`, { signal }),
    enabled: !!chatId && enabled,
    refetchInterval: () => (document.hidden ? false : 60_000),
  });
}

const RECENT_MESSAGE_CONTENT_EDIT_TTL_MS = 5 * 60 * 1000;
const MESSAGE_CONTENT_UPDATE_RETRY_DELAY_MS = 300;
const chatMetadataMutationVersions = new Map<string, number>();
const chatMetadataFieldVersions = new Map<string, Map<string, number>>();
/**
 * Metadata keys changed by queued saves (chat-metadata-save-barrier) that have no answer yet, counted per chat. A
 * queued save takes its version when it joins the queue, but a save ahead of it can take a later one when it is sent
 * (the Game NPC saves take theirs inside the queue). That save's answer does not have the waiting change yet, so only
 * the waiting save's own answer sets these keys (#10944).
 */
const queuedChatMetadataKeys = new Map<string, Map<string, number>>();

interface RecentMessageContentEdit {
  chatId: string;
  content: string;
  activeSwipeIndex: number | null;
  updatedAt: number;
  revision: number;
}

const recentMessageContentEdits = new Map<string, RecentMessageContentEdit>();
let recentMessageContentEditRevision = 0;
const messageContentUpdateQueues = new Map<string, Promise<void>>();

function shouldRetryMessageContentUpdate(error: unknown) {
  if (error instanceof ApiError) {
    return error.status === 408 || error.status === 425 || error.status === 429 || error.status >= 500;
  }
  return error instanceof TypeError;
}

async function patchMessageContent(chatId: string | null, messageId: string, content: string) {
  try {
    return await api.patch<SwipeChangeResult>(`/chats/${chatId}/messages/${messageId}`, { content });
  } catch (error) {
    if (!shouldRetryMessageContentUpdate(error)) throw error;
    // Keep the retry inside the queued operation so a newer edit cannot be
    // persisted first and then overwritten by this older content.
    await new Promise((resolve) => setTimeout(resolve, MESSAGE_CONTENT_UPDATE_RETRY_DELAY_MS));
    return api.patch<SwipeChangeResult>(`/chats/${chatId}/messages/${messageId}`, { content });
  }
}

function enqueueMessageContentUpdate(chatId: string | null, messageId: string, content: string) {
  const queueKey = `${chatId ?? ""}:${messageId}`;
  const previous = messageContentUpdateQueues.get(queueKey) ?? Promise.resolve();
  const request = previous.catch(() => undefined).then(() => patchMessageContent(chatId, messageId, content));
  const settled = request.then(
    () => undefined,
    () => undefined,
  );
  messageContentUpdateQueues.set(queueKey, settled);
  void settled.finally(() => {
    if (messageContentUpdateQueues.get(queueKey) === settled) {
      messageContentUpdateQueues.delete(queueKey);
    }
  });
  return request;
}

function pruneRecentMessageContentEdits(now = Date.now()) {
  for (const [messageId, edit] of recentMessageContentEdits) {
    if (now - edit.updatedAt > RECENT_MESSAGE_CONTENT_EDIT_TTL_MS) {
      recentMessageContentEdits.delete(messageId);
    }
  }
}

function findCachedMessage(data: InfiniteData<Message[]> | undefined, messageId: string): Message | null {
  if (!data?.pages) return null;
  for (const page of data.pages) {
    const found = page.find((message) => message.id === messageId);
    if (found) return found;
  }
  return null;
}

/** Mutation key shared by single and bulk message deletes, so the transcript can hide pending deletes. */
const chatMessageDeleteKey = (chatId: string | null) => ["chat-message-delete", chatId ?? ""] as const;

function deletedMessageIds(variables: unknown): string[] {
  if (Array.isArray(variables)) return variables as string[];
  if (typeof variables === "string") return [variables];
  const messageId = (variables as { messageId?: unknown } | undefined)?.messageId;
  return typeof messageId === "string" ? [messageId] : [];
}

/** Messages the server deleted, per chat, with the time the delete was confirmed. */
const useDeletedMessages = create<{ byChat: Record<string, ConfirmedDelete[]> }>(() => ({ byChat: {} }));

/** Per chat, when the newest transcript fetch started, and when the newest Load more did. */
const transcriptFetchStarts = new Map<string, number>();
const loadMoreStarts = new Map<string, number>();
const watchedQueryClients = new WeakSet<QueryClient>();

/**
 * Ends the deletes a landed transcript fetch shows were restored. Only what the fetch brought from the server
 * counts: a hand-made cache write (a saved stream part, an edit) says nothing about what the server still has.
 */
function watchTranscriptFetches(qc: QueryClient) {
  if (watchedQueryClients.has(qc)) return;
  watchedQueryClients.add(qc);
  onTranscriptFetched(qc, (chatId, fetchedIds, loadMore) => {
    const deletes = useDeletedMessages.getState().byChat[chatId];
    if (!deletes?.length) return;
    const startedAt = (loadMore ? loadMoreStarts : transcriptFetchStarts).get(chatId) ?? 0;
    const kept = deletesAfterFetch(deletes, startedAt, fetchedIds);
    if (kept.length === deletes.length) return;
    useDeletedMessages.setState((state) => ({ byChat: { ...state.byChat, [chatId]: kept } }));
  });
}

/**
 * The server deleted them: hide them on read, and keep local copies saved earlier from writing them back,
 * until a transcript fetch that started after the delete shows them again (a trash restore). Refetches in the
 * background. The cached pages are never shortened, so Load more keeps the real oldest page.
 */
function settleDeletedMessages(qc: QueryClient, chatId: string, messageIds: string[]) {
  watchTranscriptFetches(qc);
  const at = Date.now();
  useDeletedMessages.setState((state) => ({
    byChat: { ...state.byChat, [chatId]: [...(state.byChat[chatId] ?? []), ...messageIds.map((id) => ({ id, at }))] },
  }));
  void qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
}

/** Per chat, the newest delete reload: an older one that finishes later is ignored. */
const gameStateReloads = new Map<string, number>();

/** Goes up when a delete can bring an earlier reply's tracker back on screen. */
export function trackerDeleteReloads(chatId: string) {
  return gameStateReloads.get(chatId) ?? 0;
}

/**
 * The server drops deleted turns' tracker snapshots, but the HUD and Tracker panel keep the loaded state for the
 * open chat and do not fetch again. Reload it so they fall back to the latest remaining turn (#10384). Like a swipe
 * delete, tracker edits wait and pending ones are sent first, so the reload cannot revert an edit.
 */
async function reloadShownGameState(chatId: string) {
  if (useGameStateStore.getState().current?.chatId !== chatId) return;
  const reload = (gameStateReloads.get(chatId) ?? 0) + 1;
  gameStateReloads.set(chatId, reload);
  const isLatest = () => gameStateReloads.get(chatId) === reload;
  useGameStateStore.getState().setRefreshingChat(chatId);
  try {
    await useGameStateStore.getState().flushPatch?.();
  } catch {
    // The edit reports its own save failure; the reload still runs.
  }
  const shown = useGameStateStore.getState().current;
  // A newer reload, a chat switch or a generation update since this one started wins.
  const stillShown = () =>
    isLatest() && useGameStateStore.getState().current === shown && useChatStore.getState().activeChatId === chatId;
  try {
    const gameState = await api.get<GameState | null>(`/chats/${chatId}/game-state`);
    if (stillShown()) useGameStateStore.getState().setGameState(gameState ?? null);
  } catch {
    // Show nothing rather than the deleted turn: the HUD and Tracker panel load the chat again when reopened.
    if (stillShown()) useGameStateStore.getState().setGameState(null);
  } finally {
    if (isLatest()) useGameStateStore.getState().clearRefreshingChat(chatId);
  }
}

/** Ids the transcript hides on read: deletes still pending, and confirmed ones. */
export function getHiddenMessageIds(qc: QueryClient, chatId: string): Set<string> {
  const pending = qc
    .getMutationCache()
    .findAll({ mutationKey: chatMessageDeleteKey(chatId), status: "pending" })
    .flatMap((mutation) => deletedMessageIds(mutation.state.variables));
  const confirmed = (useDeletedMessages.getState().byChat[chatId] ?? []).map((entry) => entry.id);
  return new Set([...pending, ...confirmed]);
}

/** The cached transcript as the chat shows it, without the messages it hides on read. */
export function getShownCachedMessages(qc: QueryClient, chatId: string): Message[] {
  const hidden = getHiddenMessageIds(qc, chatId);
  const messages = qc.getQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId))?.pages.flat() ?? [];
  return hidden.size ? messages.filter((message) => !hidden.has(message.id)) : messages;
}

/** Look up only rows outside the transcript window. Do not write them into the paginated cache. */
export async function fetchUncachedMessages(
  qc: QueryClient,
  chatId: string,
  messages: readonly { id: string }[],
  signal?: AbortSignal,
): Promise<Message[] | null> {
  const hidden = getHiddenMessageIds(qc, chatId);
  if (messages.some(({ id }) => hidden.has(id))) return null;
  const cached = qc.getQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId));
  const missing = messages.filter(({ id }) => !findCachedMessage(cached, id));
  if (!missing.length) return [];
  const deadline = requestTimeoutSignal(10000, signal);
  try {
    const rows = await Promise.all(
      missing.map(async ({ id }) => {
        const row = await api.get<Message>(`/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(id)}`, {
          signal: deadline,
        });
        return normalizeHydratedMessage(row);
      }),
    );
    // The transcript keeps a recent edit visible. Autoplay needs both copies to agree on the same take.
    return rows.some((row) => recentMessageContentOverride(chatId, row)) ? null : rows;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function rememberRecentMessageContentEdit(
  chatId: string,
  messageId: string,
  content: string,
  activeSwipeIndex?: number | null,
) {
  pruneRecentMessageContentEdits();
  const revision = ++recentMessageContentEditRevision;
  recentMessageContentEdits.set(messageId, {
    chatId,
    content,
    activeSwipeIndex: activeSwipeIndex ?? null,
    updatedAt: Date.now(),
    revision,
  });
  return revision;
}

function confirmRecentMessageContentEdit(
  chatId: string,
  messageId: string,
  revision: number,
  content: string,
  activeSwipeIndex?: number | null,
) {
  const edit = recentMessageContentEdits.get(messageId);
  if (!edit || edit.chatId !== chatId || edit.revision !== revision) return false;
  recentMessageContentEdits.set(messageId, {
    ...edit,
    content,
    activeSwipeIndex: activeSwipeIndex ?? edit.activeSwipeIndex,
    updatedAt: Date.now(),
  });
  return true;
}

export function forgetRecentMessageContentEdit(chatId: string, messageId: string, revision?: number) {
  const edit = recentMessageContentEdits.get(messageId);
  if (edit?.chatId !== chatId || (revision !== undefined && edit.revision !== revision)) return false;
  recentMessageContentEdits.delete(messageId);
  return true;
}

export function forgetUnchangedMessageContentEdit(
  chatId: string,
  message: Pick<Message, "id" | "activeSwipeIndex">,
  previousContent: string,
) {
  const edit = recentMessageContentEdits.get(message.id);
  if (
    edit?.chatId === chatId &&
    edit.content === previousContent &&
    (edit.activeSwipeIndex === null || edit.activeSwipeIndex === message.activeSwipeIndex)
  ) {
    recentMessageContentEdits.delete(message.id);
  }
}

function recentMessageContentOverride(chatId: string, message: Message) {
  pruneRecentMessageContentEdits();
  const edit = recentMessageContentEdits.get(message.id);
  if (!edit || edit.chatId !== chatId || edit.content === message.content) return;
  if (edit.activeSwipeIndex !== null && edit.activeSwipeIndex !== message.activeSwipeIndex) return;
  return edit;
}

export function preserveRecentMessageContentEdit(chatId: string, message: Message): Message {
  const normalized = normalizeHydratedMessage(message);
  const edit = recentMessageContentOverride(chatId, normalized);
  return edit ? { ...normalized, content: edit.content } : normalized;
}

export function applyRecentMessageContentEditsToData(
  chatId: string,
  data: InfiniteData<Message[]> | undefined,
): InfiniteData<Message[]> | undefined {
  if (!data?.pages || recentMessageContentEdits.size === 0) return data;
  let changed = false;
  const pages = data.pages.map((page) =>
    page.map((message) => {
      const next = preserveRecentMessageContentEdit(chatId, message);
      if (next !== message) changed = true;
      return next;
    }),
  );
  return changed ? { ...data, pages } : data;
}

export type ExpungeScope =
  "chats" | "characters" | "personas" | "lorebooks" | "presets" | "connections" | "automation" | "media";

export interface ConversationSummaryBackfillResult {
  generatedDays: string[];
  consolidatedWeeks: string[];
  failedDays: Array<{ date: string; error: string }>;
  failedWeeks: Array<{ weekKey: string; error: string }>;
  missingDayCount: number;
  processedDayCount: number;
  remainingMissingDayCount: number;
}

async function resetClientAfterExpunge(qc: ReturnType<typeof useQueryClient>) {
  await clearBrowserRuntimeCaches();
  useChatStore.getState().reset();
  useAgentStore.getState().reset();
  useGameStateStore.getState().reset();
  useEncounterStore.getState().reset();
  const ui = useUIStore.getState();
  ui.closeModal();
  ui.closeAllDetails();
  ui.closeRightPanel();
  ui.closeBotBrowser();
  ui.setChatBackground(null);
  qc.clear();
}

const chatUpdateKey = ["chat-update"] as const;

/** Names of chats with a rename still in flight, so every chat query shows the new name at once. */
function usePendingChatNames(): Map<string, string> {
  const renames = useMutationState({
    filters: { mutationKey: chatUpdateKey, status: "pending" },
    select: (mutation) => mutation.state.variables as { id: string; name?: string } | undefined,
  });
  const names = new Map<string, string>();
  for (const rename of renames) if (rename?.name !== undefined) names.set(rename.id, rename.name);
  return names;
}

function withPendingName(chat: Chat, names: Map<string, string>): Chat {
  const name = names.get(chat.id);
  return name === undefined || name === chat.name ? chat : { ...chat, name };
}

// The list view leaves out heavy metadata such as summaries (#10579); open chats load it from GET /chats/:id.
export const fetchChatList = () => api.get<Chat[]>("/chats?view=list");

/** The chat list, for `useChats` and for callers that read it once. */
export const chatListQuery = queryOptions({
  queryKey: chatKeys.list(),
  queryFn: fetchChatList,
  staleTime: 10_000,
});

/** `mode` loads only that mode's chats (`GET /chats?view=list&mode=`), in the list's order. */
export function useChats(options: { enabled?: boolean; refetchOnMount?: boolean | "always"; mode?: ChatMode } = {}) {
  const pendingNames = usePendingChatNames();
  const { mode } = options;
  return useQuery({
    queryKey: mode ? chatKeys.listInMode(mode) : chatListQuery.queryKey,
    queryFn: mode ? () => api.get<Chat[]>(`/chats?view=list&mode=${mode}`) : fetchChatList,
    staleTime: 10_000,
    select: (chats) => (pendingNames.size ? chats.map((chat) => withPendingName(chat, pendingNames)) : chats),
    enabled: options.enabled ?? true,
    // Another mode's chats are never shown in place of these.
    placeholderData: mode ? undefined : (previousData) => previousData,
    refetchOnMount: options.refetchOnMount ?? "always",
    refetchOnReconnect: true,
    retry: (failureCount, error) => {
      const status = error instanceof ApiError ? error.status : 0;
      if (status >= 400 && status < 500 && status !== 408 && status !== 429) return false;
      return failureCount < 10;
    },
    retryDelay: (attempt) => Math.min(750 * 2 ** attempt, 5_000),
  });
}

/** Counts over the chats the list shows (`GET /chats/counts`), for screens that need a number and not every chat. */
export function useChatCounts(by: "mode" | "package" | "character", enabled = true) {
  return useQuery({
    queryKey: chatKeys.counts(by),
    queryFn: ({ signal }) => api.get<Record<string, number>>(`/chats/counts?by=${by}`, { signal }),
    enabled,
    staleTime: 10_000,
  });
}

// A frozen host accepts the TCP connection but never answers, so without a
// deadline the chat-open fetch pends forever and the "Opening chat..." spinner
// never resolves to an error state (#5657).
const CHAT_OPEN_TIMEOUT_MS = 15_000;

export function useChat(id: string | null) {
  const queryClient = useQueryClient();
  const pendingNames = usePendingChatNames();
  return useQuery<Chat>({
    queryKey: chatKeys.detail(id ?? ""),
    select: (chat) => (pendingNames.size ? withPendingName(chat, pendingNames) : chat),
    // The list row already holds this chat, so the view can mount while the detail loads.
    // Game and multiplayer chats restore and save scene state on mount, so they wait for the detail.
    placeholderData: () => {
      const listed = id ? queryClient.getQueryData<Chat[]>(chatKeys.list())?.find((chat) => chat.id === id) : undefined;
      if (!listed || listed.mode === "game") return undefined;
      const metadata = readChatMetadata(listed);
      return metadata.multiplayer || metadata.multiplayerSetup ? undefined : listed;
    },
    queryFn: ({ signal }) =>
      api.get<Chat>(`/chats/${id}`, { signal: requestTimeoutSignal(CHAT_OPEN_TIMEOUT_MS, signal) }),
    enabled: !!id,
    staleTime: 60_000,
    retry: (failureCount, error) => {
      // A timeout means the server is unreachable/frozen; retrying just multiplies
      // the wait before the explicit unreachable state can render.
      if (isRequestTimeoutError(error)) return false;
      const status = error instanceof ApiError ? error.status : 0;
      if (status >= 400 && status < 500 && status !== 408 && status !== 429) return false;
      return failureCount < 3;
    },
  });
}

export function useGenerationStatus(chatId: string | null, enabled = true) {
  return useQuery({
    queryKey: generationStatusKeys.chat(chatId ?? ""),
    queryFn: ({ signal }) =>
      api.get<{ active: boolean; translating?: boolean }>(`/generate/status/${encodeURIComponent(chatId ?? "")}`, {
        signal,
      }),
    enabled: !!chatId && enabled,
    staleTime: 0,
    refetchInterval: (query) => (query.state.data?.active || query.state.data?.translating ? 1_000 : false),
  });
}

function hasLocalGeneration(state: ReturnType<typeof useChatStore.getState>, chatId: string) {
  return (
    state.abortControllers.has(chatId) ||
    (state.isStreaming && state.streamingChatId === chatId) ||
    state.backgroundIllustrationChatIds.has(chatId)
  );
}

/** One definition for the transcript query, so a row can prefetch exactly what the chat view reads. */
function chatMessagesQueryOptions(chatId: string, pageSize: number) {
  return infiniteQueryOptions({
    queryKey: chatKeys.messages(chatId),
    queryFn: ({ pageParam, signal }) => {
      // A fetch (or refetch) starts from the newest page; Load more only adds older ones.
      (pageParam ? loadMoreStarts : transcriptFetchStarts).set(chatId, Date.now());
      const params = new URLSearchParams();
      if (pageSize > 0) params.set("limit", String(pageSize));
      if (pageParam) params.set("before", pageParam);
      const qs = params.toString();
      return api
        .get<Message[]>(`/chats/${chatId}/messages${qs ? `?${qs}` : ""}`, { signal })
        .then((messages) => messages.map((message) => preserveRecentMessageContentEdit(chatId, message)));
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => {
      if (pageSize <= 0 || lastPage.length < pageSize) return undefined;
      const oldestLoaded = lastPage[0];
      if (!oldestLoaded) return undefined;
      return `${oldestLoaded.createdAt}|${encodeURIComponent(oldestLoaded.id)}`;
    },
  });
}

/** Starts loading a chat's newest messages on pointer down, before the click opens it. */
export function usePrefetchChatMessages() {
  const queryClient = useQueryClient();
  const pageSize = useUIStore((state) => state.messagesPerPage);
  return useCallback(
    (chatId: string) => {
      // A cached transcript refreshes on open; prefetching it would re-download every loaded page.
      if (queryClient.getQueryData(chatKeys.messages(chatId))) return;
      void queryClient.prefetchInfiniteQuery(chatMessagesQueryOptions(chatId, pageSize));
    },
    [queryClient, pageSize],
  );
}

export function usePendingMessageDeleteIds(chatId: string | null): string[] {
  return useMutationState({
    filters: { mutationKey: chatMessageDeleteKey(chatId), status: "pending" },
    select: (mutation) => deletedMessageIds(mutation.state.variables),
  }).flat();
}

export function useChatMessages(chatId: string | null, pageSize: number = 0, enabled = true) {
  const queryClient = useQueryClient();
  const previousWindow = useRef({ chatId, pageSize });
  const orphanedGeneration = useRef<string | null>(null);
  const localAgentsProcessing = useAgentStore((state) => !!chatId && state.processingChatIds.includes(chatId));
  const canRecover = useChatStore(
    (state) => !!chatId && state.activeChatId === chatId && !hasLocalGeneration(state, chatId),
  );
  const { data: generationStatus, isFetching: checkingGeneration } = useGenerationStatus(
    chatId,
    enabled && canRecover && !localAgentsProcessing,
  );
  useEffect(() => {
    const state = useChatStore.getState();
    if (
      !chatId ||
      !enabled ||
      state.activeChatId !== chatId ||
      hasLocalGeneration(state, chatId) ||
      useAgentStore.getState().processingChatIds.includes(chatId)
    ) {
      orphanedGeneration.current = null;
      return;
    }
    if (orphanedGeneration.current !== chatId) orphanedGeneration.current = null;
    // Re-enabling the query must not adopt a cached active status from before
    // a local stream took ownership. Wait for the fresh server response.
    if (checkingGeneration) return;
    if (generationStatus?.active || generationStatus?.translating) {
      orphanedGeneration.current = chatId;
    } else if (generationStatus?.active === false && orphanedGeneration.current === chatId) {
      orphanedGeneration.current = null;
      // A fresh browser has no surviving SSE callback. Refresh saved rows once
      // that server work finishes, but leave live local streams/typewriters alone.
      for (const queryKey of [
        chatKeys.messages(chatId),
        chatKeys.messageCount(chatId),
        chatKeys.messagePeek(chatId),
        chatKeys.detail(chatId),
        ["gallery", chatId],
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    }
  }, [
    chatId,
    enabled,
    canRecover,
    localAgentsProcessing,
    checkingGeneration,
    generationStatus?.active,
    generationStatus?.translating,
    queryClient,
  ]);
  const pendingDeleteIds = usePendingMessageDeleteIds(chatId);
  const confirmedDeletes = useDeletedMessages((state) => (chatId ? state.byChat[chatId] : undefined));
  const pendingDeleteKey = pendingDeleteIds.join(",");
  const hidePendingDeletes = useCallback(
    (data: InfiniteData<Message[]>) => {
      const pending = pendingDeleteKey ? pendingDeleteKey.split(",") : [];
      const hidden = [...pending, ...(confirmedDeletes ?? []).map((entry) => entry.id)];
      return hidden.length ? (removeMessagesFromPages(data, hidden) ?? data) : data;
    },
    [pendingDeleteKey, confirmedDeletes],
  );
  const query = useInfiniteQuery({
    ...chatMessagesQueryOptions(chatId ?? "", pageSize),
    // Pending and server-confirmed deletes are hidden on read; the cache is never shortened, so paging stays correct.
    select: hidePendingDeletes,
    enabled: !!chatId && enabled,
    // #4703: a reconnect refetch re-drains every loaded page back-to-back, so
    // a scrolled-back chat on a flaky mobile connection re-downloads its whole
    // loaded history per network flap. Allow it only while the cache is
    // shallow; deep caches still resync via the stale-gated refetchOnMount,
    // the post-generation refresh, and explicit invalidations.
    refetchOnReconnect: (query) => shouldRefetchMessagesOnReconnect(query.state.data?.pages.length ?? 0),
  });
  useEffect(() => {
    const previous = previousWindow.current;
    if (!chatId || previous.chatId !== chatId) {
      previousWindow.current = { chatId, pageSize };
      return;
    }
    if (!enabled) return;
    previousWindow.current = { chatId, pageSize };
    if (previous.pageSize === pageSize) return;
    // Run after the query observer adopts the new size. The shared key excludes
    // it, so restart from the newest cursor instead of retaining a truncated page.
    void queryClient.resetQueries({ queryKey: chatKeys.messages(chatId), exact: true });
  }, [chatId, enabled, pageSize, queryClient]);
  return query;
}

/**
 * Newest messages of a chat as one flat window, for read-only consumers (sidebar hover peek, the
 * Director secret-plot panel), keyed by their limit.
 *
 * Does NOT share `chatKeys.messages`. That key ignores page size, so a short slice written into it
 * would leave ChatArea's paginated view starting from a truncated cache. Merely OBSERVING it with a
 * different pageSize also breaks the transcript (#4721): React Query keeps one options set per key
 * and the last observer wins (queryFn limit, getNextPageParam).
 */
export function useChatMessagePeek(chatId: string | null, limit = 4, enabled = false) {
  return useQuery({
    queryKey: [...chatKeys.messagePeek(chatId ?? ""), limit],
    queryFn: ({ signal }) =>
      api
        .get<Message[]>(`/chats/${chatId}/messages?limit=${limit}`, { signal })
        .then((messages) => messages.map(normalizeHydratedMessage)),
    enabled: !!chatId && enabled,
    staleTime: 15_000,
  });
}

/**
 * Every message of one chat, for searching inside it. The key is shared with the
 * in-chat search panel, so opening either one warms the other.
 */
export function useChatMessageSearchSource(chatId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: chatKeys.messageSearch(chatId ?? ""),
    queryFn: ({ signal }) =>
      api
        .get<Message[]>(`/chats/${chatId}/messages`, { signal })
        .then((messages) => messages.map(normalizeHydratedMessage)),
    enabled: !!chatId && enabled,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });
}

/**
 * Professor Mari's own conversations. They are ordinary chats behind an internal
 * marker, so they are absent from the normal chat list and need their own read.
 */
/** Shared with the omnibar host, which fetches it while idle so Search's Continue row is complete on open. */
export const professorMariChatsQuery = {
  queryKey: chatKeys.professorMari(),
  queryFn: ({ signal }: { signal: AbortSignal }) => api.get<Chat[]>("/chats/internal/professor-mari/chats", { signal }),
  staleTime: 30_000,
};

export function useProfessorMariChats() {
  return useQuery(professorMariChatsQuery);
}

/** Older Roleplay messages no summary covers yet, which the next prompt still sends past the recent tail. */
export function useSummaryBacklog(chatId: string, enabled: boolean, coverageKey: string) {
  return useQuery({
    queryKey: chatKeys.summaryBacklog(chatId, coverageKey),
    queryFn: ({ signal }) => api.get<{ backlog: number }>(`/chats/${chatId}/summary-backlog`, { signal }),
    enabled: enabled && !!chatId,
    staleTime: 0,
  });
}

/** The summary entries whose messages changed since they were written (#10996). */
export function useSummaryStale(chatId: string, enabled: boolean, entriesKey: string) {
  return useQuery({
    queryKey: chatKeys.summaryStale(chatId, entriesKey),
    queryFn: ({ signal }) => api.get<{ staleEntryIds: string[] }>(`/chats/${chatId}/summary-entries/stale`, { signal }),
    enabled: enabled && !!chatId,
    staleTime: 0,
    // The key changes with every entry change; the badges stay put until the new answer lands instead of blinking.
    placeholderData: keepPreviousData,
  });
}

export function useChatMessageCount(chatId: string | null) {
  return useQuery({
    queryKey: chatKeys.messageCount(chatId ?? ""),
    queryFn: () => api.get<{ count: number }>(`/chats/${chatId}/message-count`),
    enabled: !!chatId,
    staleTime: 30_000,
  });
}

/** How many messages a tracker backfill can read (#11942): from the chat's start marker, without the hidden ones. */
export function useTrackerBackfillMessageCount(chatId: string) {
  return useQuery({
    queryKey: chatKeys.trackerBackfillCount(chatId),
    queryFn: () => api.get<{ count: number }>(`/chats/${chatId}/tracker-backfill/message-count`),
    select: (data) => data.count,
    enabled: !!chatId,
    staleTime: 0,
  });
}

export function useChatMemories(chatId: string | null, enabled = true) {
  return useQuery({
    queryKey: chatKeys.memories(chatId ?? ""),
    queryFn: () => api.get<ChatMemoryChunk[]>(`/chats/${chatId}/memories`),
    enabled: !!chatId && enabled,
    // The server adds memories in the background after a reply and when Memory recall is turned on.
    staleTime: 0,
  });
}

export function useDeleteChatMemory(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (memoryId: string) => api.delete(`/chats/${chatId}/memories/${memoryId}`),
    onSuccess: () => {
      if (chatId) qc.invalidateQueries({ queryKey: chatKeys.memories(chatId) });
    },
  });
}

export function useClearChatMemories(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete(`/chats/${chatId}/memories`),
    onSuccess: () => {
      if (chatId) qc.invalidateQueries({ queryKey: chatKeys.memories(chatId) });
    },
  });
}

/** Whether this chat's memories are embedded by Marinara's own (English-only) search model. */
export function useChatMemoryEmbeddingSource(chatId: string | null, enabled = true) {
  return useQuery({
    queryKey: chatKeys.memoryEmbeddingSource(chatId ?? ""),
    queryFn: () => api.get<{ ownSearch: boolean; model: string | null }>(`/chats/${chatId}/memories/embedding-source`),
    enabled: !!chatId && enabled,
    staleTime: 30_000,
  });
}

/**
 * True when nothing can embed this chat's memories because this device can't run Marinara's own search and no
 * embedding model is chosen: Memory recall then saves and finds nothing.
 */
export function useMemoryRecallCannotRun(chatId: string | null, enabled = true): boolean {
  const smallModelsRun = useSmallModelsRun();
  const { data } = useChatMemoryEmbeddingSource(chatId, enabled && !smallModelsRun);
  return !smallModelsRun && !!data && !data.ownSearch && !data.model;
}

export function useRefreshChatMemories(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<{ rebuilt: number }>(`/chats/${chatId}/memories/refresh`),
    onSuccess: () => {
      if (chatId) qc.invalidateQueries({ queryKey: chatKeys.memories(chatId) });
    },
  });
}

export function useExportChatMemories(chatId: string | null) {
  return useMutation({
    mutationFn: () => {
      if (!chatId) throw new Error("Chat ID is required");
      return api.download(`/chats/${chatId}/memories/export`, "memory-recall.marinara.json");
    },
  });
}

export function useImportChatMemories(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      envelope,
      replace = false,
    }: {
      envelope: ExportEnvelope<ChatMemoryRecallExportPayload>;
      replace?: boolean;
    }) => {
      if (!chatId) throw new Error("Chat ID is required");
      const query = replace ? "?replace=true" : "";
      return api.post<ChatMemoryRecallImportResult>(`/chats/${chatId}/memories/import${query}`, envelope);
    },
    onSuccess: () => {
      if (chatId) qc.invalidateQueries({ queryKey: chatKeys.memories(chatId) });
    },
  });
}

export function useChatNotes(chatId: string | null) {
  return useQuery({
    queryKey: chatKeys.notes(chatId ?? ""),
    queryFn: () => api.get<ConversationNote[]>(`/chats/${chatId}/notes`),
    enabled: !!chatId,
    staleTime: 10_000,
  });
}

export function useDeleteChatNote(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (noteId: string) => api.delete(`/chats/${chatId}/notes/${noteId}`),
    onSuccess: () => {
      if (chatId) qc.invalidateQueries({ queryKey: chatKeys.notes(chatId) });
    },
  });
}

export function useClearChatNotes(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.delete(`/chats/${chatId}/notes`),
    onSuccess: () => {
      if (chatId) qc.invalidateQueries({ queryKey: chatKeys.notes(chatId) });
    },
  });
}

function invalidateInfluenceAffectedChats(qc: QueryClient, currentChatId: string | null, affectedChatIds?: string[]) {
  const ids = new Set<string>(affectedChatIds ?? []);
  if (currentChatId) ids.add(currentChatId);
  for (const id of ids) {
    qc.invalidateQueries({ queryKey: chatKeys.influences(id) });
    qc.invalidateQueries({ queryKey: chatKeys.messages(id) });
    qc.invalidateQueries({ queryKey: chatKeys.messageCount(id) });
    qc.invalidateQueries({ queryKey: chatKeys.messagePeek(id) });
  }
  if (ids.size > 0) qc.invalidateQueries({ queryKey: chatKeys.list() });
}

export function useChatPendingInfluences(chatId: string | null, enabled = true) {
  return useQuery({
    queryKey: chatKeys.influences(chatId ?? ""),
    queryFn: () => api.get<PendingInfluence[]>(`/chats/${chatId}/influences`),
    enabled: !!chatId && enabled,
    staleTime: 10_000,
  });
}

export function useDeleteChatInfluence(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: string | { influenceId: string; sourceMessageId?: string | null; pendingOnly?: boolean }) => {
      if (!chatId) throw new Error("Chat ID is required");
      const { influenceId, sourceMessageId, pendingOnly } =
        typeof input === "string" ? { influenceId: input, sourceMessageId: null, pendingOnly: false } : input;
      const params = new URLSearchParams();
      if (sourceMessageId) params.set("sourceMessageId", sourceMessageId);
      if (pendingOnly) params.set("pendingOnly", "true");
      const query = params.size > 0 ? `?${params.toString()}` : "";
      return api.delete<{ deleted: boolean; affectedChatIds?: string[] }>(
        `/chats/${chatId}/influences/${encodeURIComponent(influenceId)}${query}`,
      );
    },
    onSuccess: (result) => {
      invalidateInfluenceAffectedChats(qc, chatId, result?.affectedChatIds);
    },
    onError: (error) => {
      toast.error(chatMutationErrorMessage(error, translate("roleplay.linkedChat.removeInfluenceFailed")));
    },
  });
}

export function useClearChatInfluences(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => {
      if (!chatId) throw new Error("Chat ID is required");
      return api.delete<{ deletedCount: number; affectedChatIds?: string[] }>(`/chats/${chatId}/influences`);
    },
    onSuccess: (result) => {
      invalidateInfluenceAffectedChats(qc, chatId, result?.affectedChatIds);
    },
    onError: (error) => {
      toast.error(chatMutationErrorMessage(error, translate("roleplay.linkedChat.clearPendingInfluencesFailed")));
    },
  });
}

export function useChatGroup(groupId: string | null) {
  const pendingNames = usePendingChatNames();
  return useQuery({
    queryKey: chatKeys.group(groupId ?? ""),
    queryFn: () => api.get<Chat[]>(`/chats/group/${groupId}`),
    select: (chats) => (pendingNames.size ? chats.map((chat) => withPendingName(chat, pendingNames)) : chats),
    enabled: !!groupId,
  });
}

/** Fork points, lengths and role codes for every chat in a group, for the branch graph window. */
export function useChatBranchGraph(groupId: string | null) {
  return useQuery({
    queryKey: chatKeys.branchGraph(groupId ?? ""),
    queryFn: () => api.get<ChatBranchGraphEntry[]>(`/chats/group/${groupId}/branch-graph`),
    enabled: !!groupId,
    // Only mounted while the window is open, so opening it always shows the current shape.
    staleTime: 0,
  });
}

type DeleteChatInput = string | { id: string; groupId?: string | null; force?: boolean };

function getDeleteChatId(input: DeleteChatInput) {
  return typeof input === "string" ? input : input.id;
}

function getDeleteChatGroupId(input: DeleteChatInput) {
  return typeof input === "string" ? null : (input.groupId ?? null);
}

function getDeleteChatForce(input: DeleteChatInput) {
  return typeof input === "string" ? false : input.force === true;
}

function chatMutationErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError && error.message) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function upsertCachedChat(rows: Chat[] | undefined, chat: Chat): Chat[] | undefined {
  if (!rows) return rows;
  const existingIndex = rows.findIndex((row) => row.id === chat.id);
  if (existingIndex === -1) return [chat, ...rows];
  return rows.map((row) => (row.id === chat.id ? chat : row));
}

function removeChatsFromHomeFeed(snapshot: HomeFeedSnapshot | undefined, ids: ReadonlySet<string>) {
  if (!snapshot) return snapshot;
  const recentChats = snapshot.recentChats.filter(({ chat }) => !ids.has(chat.id));
  return recentChats.length === snapshot.recentChats.length ? snapshot : { ...snapshot, recentChats };
}

function normalizeChatMetadataValue(raw: unknown): Chat["metadata"] {
  if (!raw) return {} as Chat["metadata"];
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Chat["metadata"])
        : ({} as Chat["metadata"]);
    } catch {
      return {} as Chat["metadata"];
    }
  }
  return typeof raw === "object" && !Array.isArray(raw) ? (raw as Chat["metadata"]) : ({} as Chat["metadata"]);
}

function normalizeChatForCache(chat: Chat): Chat {
  return { ...chat, metadata: normalizeChatMetadataValue((chat as { metadata?: unknown }).metadata) };
}

function nextChatMetadataMutationVersion(chatId: string, keys: string[]) {
  const version = (chatMetadataMutationVersions.get(chatId) ?? 0) + 1;
  chatMetadataMutationVersions.set(chatId, version);
  let fieldVersions = chatMetadataFieldVersions.get(chatId);
  if (!fieldVersions) {
    fieldVersions = new Map();
    chatMetadataFieldVersions.set(chatId, fieldVersions);
  }
  for (const key of keys) fieldVersions.set(key, version);
  return version;
}

function countQueuedChatMetadataKeys(chatId: string, keys: string[], change: 1 | -1) {
  const counts = queuedChatMetadataKeys.get(chatId) ?? new Map<string, number>();
  for (const key of keys) {
    const count = (counts.get(key) ?? 0) + change;
    if (count > 0) counts.set(key, count);
    else counts.delete(key);
  }
  if (counts.size > 0) queuedChatMetadataKeys.set(chatId, counts);
  else queuedChatMetadataKeys.delete(chatId);
}

function shouldAcceptMetadataField(chatId: string, key: string, version: number) {
  return (
    (chatMetadataFieldVersions.get(chatId)?.get(key) ?? 0) <= version && !queuedChatMetadataKeys.get(chatId)?.has(key)
  );
}

function mergeMetadataForVersion(
  chatId: string,
  base: unknown,
  incoming: unknown,
  version: number,
  keys?: string[],
): Chat["metadata"] {
  const baseRecord = normalizeChatMetadataValue(base) as Record<string, unknown>;
  const incomingRecord = normalizeChatMetadataValue(incoming) as Record<string, unknown>;
  const next: Record<string, unknown> = { ...baseRecord };
  const incomingKeys = keys ?? Object.keys(incomingRecord);
  for (const key of incomingKeys) {
    if (!shouldAcceptMetadataField(chatId, key, version)) continue;
    if (Object.prototype.hasOwnProperty.call(incomingRecord, key)) {
      next[key] = incomingRecord[key];
    } else {
      delete next[key];
    }
  }
  return next as Chat["metadata"];
}

/**
 * Mark metadata fields as written by the client now, for a write that saves them through its own
 * route rather than {@link useUpdateChatMetadata} (the Game inventory route). A metadata response
 * produced before this moment then keeps its hands off those fields, exactly as it would after a
 * metadata PATCH of them (#5641).
 */
export function claimChatMetadataFields(chatId: string, keys: string[]): number {
  return nextChatMetadataMutationVersion(chatId, keys);
}

/**
 * Version snapshot to take BEFORE issuing a request whose response will be
 * written back through {@link guardServerChatSnapshot}: any metadata field
 * the user edits after this moment outranks that response.
 */
export function captureChatMetadataVersion(chatId: string) {
  return chatMetadataMutationVersions.get(chatId) ?? 0;
}

/**
 * Prepare a SERVER SNAPSHOT for a cache write without letting it revert newer local metadata edits
 * (#5641). A response produced before a metadata PATCH but consumed after it would otherwise
 * replace the whole chat, flip recently edited fields back and unmount the settings sections they
 * gate. Non-metadata fields stay server-authoritative. A field the server response OMITS keeps its
 * cached value until the next refetch; callers that need deletion semantics invalidate the detail
 * query alongside their write.
 */
export function guardServerChatSnapshot(qc: QueryClient, chat: Chat, versionAtRequest: number): Chat {
  const cached = qc.getQueryData<Chat>(chatKeys.detail(chat.id));
  const chatStore = useChatStore.getState();
  const fallback = chatStore.activeChat?.id === chat.id ? chatStore.activeChat : null;
  const base = cached ?? fallback;
  if (!base) return chat;
  return {
    ...chat,
    metadata: mergeMetadataForVersion(chat.id, base.metadata, chat.metadata, versionAtRequest),
  };
}

export function syncCachedChat(qc: QueryClient, chat: Chat) {
  const normalized = normalizeChatForCache(chat);
  qc.setQueryData<Chat>(chatKeys.detail(normalized.id), normalized);
  qc.setQueryData<Chat[]>(chatKeys.list(), (existing) => upsertCachedChat(existing, normalized));
  if (normalized.groupId) {
    qc.setQueryData<Chat[]>(chatKeys.group(normalized.groupId), (existing) => upsertCachedChat(existing, normalized));
  }
  const chatStore = useChatStore.getState();
  if (chatStore.activeChatId === normalized.id || chatStore.activeChat?.id === normalized.id) {
    // The cached copy, which kept the summary entries a reply may leave out (#10629).
    chatStore.setActiveChat(qc.getQueryData<Chat>(chatKeys.detail(normalized.id)) ?? normalized);
  }
}

function syncCachedBranch(rows: Chat[] | undefined, sourceChatId: string, newChat: Chat): Chat[] | undefined {
  if (!rows) return rows;
  const groupedRows = newChat.groupId
    ? rows.map((row) =>
        row.id === sourceChatId && row.groupId !== newChat.groupId ? { ...row, groupId: newChat.groupId } : row,
      )
    : rows;
  return upsertCachedChat(groupedRows, newChat);
}

export function useCreateChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      name: string;
      mode: string;
      characterIds?: string[];
      groupId?: string | null;
      connectionId?: string | null;
      personaId?: string | null;
      personaCharacterId?: string | null;
      /** The player card from either library; the server files it by the card's library (#10015). */
      playerCardId?: string | null;
      promptPresetId?: string | null;
    }) => api.post<Chat>("/chats", data),
    onSuccess: (chat) => {
      if (chat) {
        if (chat.characterIds.length === 0 && !chat.personaId && !chat.personaCharacterId) {
          useChatStore.getState().setPendingNewChatSetup(chat);
        }
        qc.setQueryData(chatKeys.detail(chat.id), chat);
        qc.setQueryData<Chat[]>(chatKeys.list(), (existing) => upsertCachedChat(existing, chat));
      }
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      qc.invalidateQueries({ queryKey: homeFeedKeys.all });
      void trackAchievementEvent("chat_created")
        .finally(() => qc.invalidateQueries({ queryKey: achievementKeys.all }))
        .catch(() => undefined);
    },
    onError: (error) => {
      toast.error(chatMutationErrorMessage(error, translate("chat.actions.createFailed")));
    },
  });
}

export function useDeleteChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DeleteChatInput) => {
      const force = getDeleteChatForce(input) ? "?force=true" : "";
      return api.delete(`/chats/${getDeleteChatId(input)}${force}`);
    },
    onMutate: async (input) => {
      const id = getDeleteChatId(input);
      const providedGroupId = getDeleteChatGroupId(input);
      const cachedList = qc.getQueryData<Chat[]>(chatKeys.list());
      const cachedProvidedGroup = providedGroupId
        ? qc.getQueryData<Chat[]>(chatKeys.group(providedGroupId))
        : undefined;
      const cachedDetail = qc.getQueryData<Chat>(chatKeys.detail(id));
      const cachedHomeFeed = qc.getQueryData<HomeFeedSnapshot>(homeFeedKeys.snapshot());
      const deletedChat =
        cachedList?.find((chat) => chat.id === id) ??
        cachedProvidedGroup?.find((chat) => chat.id === id) ??
        cachedDetail ??
        cachedHomeFeed?.recentChats.find(({ chat }) => chat.id === id)?.chat ??
        null;
      const groupId = deletedChat?.groupId ?? providedGroupId;
      await qc.cancelQueries({ queryKey: chatKeys.list() });
      await qc.cancelQueries({ queryKey: homeFeedKeys.all });
      await qc.cancelQueries({ queryKey: chatKeys.detail(id), exact: true });
      const affectedGroupIds = Array.from(
        new Set([providedGroupId, groupId].filter((value): value is string => Boolean(value))),
      );
      for (const affectedGroupId of affectedGroupIds) {
        await qc.cancelQueries({ queryKey: chatKeys.group(affectedGroupId) });
      }
      const previous = qc.getQueryData<Chat[]>(chatKeys.list());
      const previousHomeFeed = qc.getQueryData<HomeFeedSnapshot>(homeFeedKeys.snapshot());
      const previousGroups = affectedGroupIds.map((affectedGroupId) => ({
        groupId: affectedGroupId,
        chats: qc.getQueryData<Chat[]>(chatKeys.group(affectedGroupId)),
      }));

      qc.setQueryData<Chat[]>(chatKeys.list(), (old) => old?.filter((c) => c.id !== id));
      qc.setQueryData<HomeFeedSnapshot>(homeFeedKeys.snapshot(), (old) => removeChatsFromHomeFeed(old, new Set([id])));
      qc.removeQueries({ queryKey: chatKeys.detail(id), exact: true });

      for (const affectedGroupId of affectedGroupIds) {
        qc.setQueryData<Chat[]>(chatKeys.group(affectedGroupId), (old) => old?.filter((c) => c.id !== id));
      }

      return { previous, previousDetail: cachedDetail, previousHomeFeed, previousGroups, affectedGroupIds };
    },
    onError: (_err, input, context) => {
      const id = getDeleteChatId(input);
      if (context?.previous) {
        qc.setQueryData(chatKeys.list(), context.previous);
      } else {
        qc.invalidateQueries({ queryKey: chatKeys.list() });
      }
      if (context?.previousDetail !== undefined) {
        qc.setQueryData(chatKeys.detail(id), context.previousDetail);
      }
      if (context?.previousHomeFeed) qc.setQueryData(homeFeedKeys.snapshot(), context.previousHomeFeed);
      for (const previousGroup of context?.previousGroups ?? []) {
        if (previousGroup.chats !== undefined) {
          qc.setQueryData(chatKeys.group(previousGroup.groupId), previousGroup.chats);
        } else {
          qc.removeQueries({ queryKey: chatKeys.group(previousGroup.groupId), exact: true });
        }
      }
      toast.error(translate("chat.actions.deleteFailed"));
    },
    onSettled: (_data, error, input, context) => {
      const id = getDeleteChatId(input);
      const affectedGroupIds =
        context?.affectedGroupIds ?? [getDeleteChatGroupId(input)].filter((value): value is string => Boolean(value));
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      qc.invalidateQueries({ queryKey: homeFeedKeys.all });
      if (!error) {
        qc.removeQueries({ queryKey: chatKeys.detail(id), exact: true });
      }
      for (const affectedGroupId of affectedGroupIds) {
        qc.invalidateQueries({ queryKey: chatKeys.group(affectedGroupId) });
      }
    },
  });
}

export function useDeleteChatGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: string | { groupId: string; force?: boolean }) => {
      const groupId = typeof input === "string" ? input : input.groupId;
      const force = typeof input === "string" ? "" : input.force === true ? "?force=true" : "";
      return api.delete(`/chats/group/${groupId}${force}`);
    },
    onMutate: async (input) => {
      const groupId = typeof input === "string" ? input : input.groupId;
      await qc.cancelQueries({ queryKey: chatKeys.list() });
      await qc.cancelQueries({ queryKey: homeFeedKeys.all });
      await qc.cancelQueries({ queryKey: chatKeys.group(groupId) });
      const previous = qc.getQueryData<Chat[]>(chatKeys.list());
      const previousGroup = qc.getQueryData<Chat[]>(chatKeys.group(groupId));
      const previousHomeFeed = qc.getQueryData<HomeFeedSnapshot>(homeFeedKeys.snapshot());
      const removedIds = new Set([
        ...(previous?.filter((chat) => chat.groupId === groupId).map((chat) => chat.id) ?? []),
        ...(previousGroup?.map((chat) => chat.id) ?? []),
        ...(previousHomeFeed?.recentChats.filter(({ chat }) => chat.groupId === groupId).map(({ chat }) => chat.id) ??
          []),
      ]);

      qc.setQueryData<Chat[]>(chatKeys.list(), (old) => old?.filter((c) => c.groupId !== groupId));
      qc.setQueryData<Chat[]>(chatKeys.group(groupId), []);
      qc.setQueryData<HomeFeedSnapshot>(homeFeedKeys.snapshot(), (old) => removeChatsFromHomeFeed(old, removedIds));

      return { previous, previousGroup, previousHomeFeed, groupId, removedIds };
    },
    onError: (_err, _input, context) => {
      if (context?.previous) qc.setQueryData(chatKeys.list(), context.previous);
      if (context?.previousHomeFeed) qc.setQueryData(homeFeedKeys.snapshot(), context.previousHomeFeed);
      if (context?.groupId && context.previousGroup) {
        qc.setQueryData(chatKeys.group(context.groupId), context.previousGroup);
      } else if (context?.groupId) {
        qc.invalidateQueries({ queryKey: chatKeys.group(context.groupId) });
      }
    },
    onSettled: (_data, error, _input, context) => {
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      qc.invalidateQueries({ queryKey: homeFeedKeys.all });
      if (context?.groupId) {
        qc.invalidateQueries({ queryKey: chatKeys.group(context.groupId) });
      }
      // As for one deleted chat: a linked chat's row reads the detail, which must not keep naming a deleted chat.
      if (!error) {
        for (const id of context?.removedIds ?? []) qc.removeQueries({ queryKey: chatKeys.detail(id), exact: true });
      }
    },
  });
}

/**
 * Point a chat at a saved Model, or (with `model`) run a catalog model on that Model's Connection for this chat
 * only. The server keeps the chat's last two choices for "Recent" and Undo.
 */
export function useSetChatModel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ chatId, ...choice }: ChatModelPick & { chatId: string }) =>
      api.put<Chat>(`/chats/${chatId}/model`, choice),
    onMutate: ({ chatId }) => ({ metadataVersion: captureChatMetadataVersion(chatId) }),
    onSuccess: (updatedChat, vars, context) => {
      const guardedChat = updatedChat ? guardServerChatSnapshot(qc, updatedChat, context?.metadataVersion ?? 0) : null;
      if (guardedChat) syncCachedChat(qc, guardedChat);
      qc.invalidateQueries({ queryKey: chatKeys.detail(vars.chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      qc.invalidateQueries({ queryKey: chatKeys.memoryEmbeddingSource(vars.chatId) });
    },
  });
}

export function useUpdateChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...data
    }: {
      id: string;
      name?: string;
      mode?: string;
      connectionId?: string | null;
      promptPresetId?: string | null;
      personaId?: string | null;
      personaCharacterId?: string | null;
      /** The player card from either library; the server files it by the card's library (#10015). */
      playerCardId?: string | null;
      characterIds?: string[];
    }) => api.patch<Chat>(`/chats/${id}`, data),
    // While pending, a new name shows at once through usePendingChatNames; a failed rename just stops showing.
    mutationKey: chatUpdateKey,
    onMutate: ({ id }) => ({ metadataVersion: captureChatMetadataVersion(id) }),
    onSuccess: (updatedChat, vars, context) => {
      const guardedChat = updatedChat ? guardServerChatSnapshot(qc, updatedChat, context?.metadataVersion ?? 0) : null;
      if (guardedChat) {
        syncCachedChat(qc, guardedChat);
      }
      qc.invalidateQueries({ queryKey: chatKeys.detail(vars.id) });
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      if (vars.connectionId !== undefined) qc.invalidateQueries({ queryKey: chatKeys.memoryEmbeddingSource(vars.id) });
      if (vars.characterIds !== undefined) {
        qc.invalidateQueries({ queryKey: chatKeys.messages(vars.id) });
        qc.invalidateQueries({ queryKey: chatKeys.messageCount(vars.id) });
      }
      if (vars.personaId !== undefined || vars.personaCharacterId !== undefined || vars.playerCardId !== undefined) {
        qc.invalidateQueries({ queryKey: chatKeys.messages(vars.id) });
        qc.invalidateQueries({ queryKey: chatKeys.messageCount(vars.id) });
        qc.invalidateQueries({ queryKey: chatKeys.messagePeek(vars.id) });
      }

      // Patch the group cache so the branch selector dropdown reflects renames
      // (and any other field changes) without waiting for a chat switch. Use
      // the guarded chat — the raw snapshot would regress this cache to the
      // stale metadata the guard just filtered out (#5641).
      if (guardedChat?.groupId) {
        qc.setQueryData<Chat[]>(chatKeys.group(guardedChat.groupId), (existing) =>
          existing?.map((chat) => (chat.id === vars.id ? guardedChat : chat)),
        );
      }
      qc.invalidateQueries({ queryKey: chatKeys.groups() });
    },
  });
}

export function useUpdateChatMetadata(options?: { serialize?: boolean }) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...metadata }: { id: string; [key: string]: unknown }) => {
      const save = () => api.patch<Chat>(`/chats/${id}/metadata`, metadata);
      // Settings and ChatArea share this queue, including clears. Cache version
      // guards alone cannot stop a delayed older request overwriting the server.
      return options?.serialize || Object.hasOwn(metadata, "background") ? trackChatMetadataSave(id, save) : save();
    },
    onMutate: async ({ id, ...metadata }) => {
      await qc.cancelQueries({ queryKey: chatKeys.detail(id) });
      await qc.cancelQueries({ queryKey: chatKeys.list() });
      const enablesBasicRecall =
        metadata.enableMemoryRecall === true && !normalizeAdvancedMemorySettings(metadata.advancedMemory).enabled;
      if (enablesBasicRecall) await qc.cancelQueries({ queryKey: advancedMemoryKeys.status(id) });
      const previous = qc.getQueryData<Chat>(chatKeys.detail(id));
      const fallback = useChatStore.getState().activeChat?.id === id ? useChatStore.getState().activeChat : null;
      const base = previous ?? fallback;
      const attachmentPatch = agentLorebookAttachmentPatchesSchema.safeParse(metadata.agentLorebookAttachments);
      if (attachmentPatch.success) {
        metadata.agentLorebookAttachments = mergeAgentLorebookAttachments(
          normalizeChatMetadataValue(base?.metadata).agentLorebookAttachments,
          attachmentPatch.data,
        );
      }
      const previousAdvancedStatus = enablesBasicRecall
        ? qc.getQueryData<AdvancedMemoryStatus>(advancedMemoryKeys.status(id))
        : undefined;
      let optimisticAdvancedStatus: AdvancedMemoryStatus | undefined;
      if (enablesBasicRecall) {
        metadata.advancedMemory = {
          ...normalizeAdvancedMemorySettings(
            metadata.advancedMemory ?? normalizeChatMetadataValue(base?.metadata).advancedMemory,
          ),
          enabled: false,
        };
        optimisticAdvancedStatus = qc.setQueryData<AdvancedMemoryStatus>(advancedMemoryKeys.status(id), (status) =>
          status ? { ...status, settings: { ...status.settings, enabled: false } } : status,
        );
      }
      const changedKeys = Object.keys(metadata);
      const viewOnly =
        changedKeys.length > 0 &&
        changedKeys.every((key) => key === "windowLayout" || key === "chatSettingsHintDismissed");
      const version = nextChatMetadataMutationVersion(id, changedKeys);
      if (base) {
        syncCachedChat(qc, {
          ...base,
          metadata: {
            ...(normalizeChatMetadataValue(base.metadata) as Record<string, unknown>),
            ...metadata,
          } as Chat["metadata"],
          updatedAt: viewOnly ? base.updatedAt : new Date().toISOString(),
        });
      }
      // mutationFn queues the save on the same test.
      const queued = options?.serialize === true || Object.hasOwn(metadata, "background");
      if (queued) countQueuedChatMetadataKeys(id, changedKeys, 1);
      return {
        previous,
        version,
        changedKeys,
        viewOnly,
        queued,
        enablesBasicRecall,
        previousAdvancedStatus,
        optimisticAdvancedStatus,
      };
    },
    onError: (_error, variables, context) => {
      if (context?.queued) countQueuedChatMetadataKeys(variables.id, context.changedKeys, -1);
      if (context?.previous) {
        const current = qc.getQueryData<Chat>(chatKeys.detail(variables.id)) ?? context.previous;
        syncCachedChat(qc, {
          ...current,
          metadata: mergeMetadataForVersion(
            variables.id,
            current.metadata,
            context.previous.metadata,
            context.version,
            context.changedKeys,
          ),
          updatedAt: context.viewOnly ? current.updatedAt : context.previous.updatedAt,
        });
      }
      // Before the full chat loads, the optimistic copy, and even the "previous" one restored above, can be the chat
      // list's copy, which leaves summaries and other heavy metadata out (#10579). Load the full chat again.
      qc.invalidateQueries({ queryKey: chatKeys.detail(variables.id) });
      if (context?.enablesBasicRecall) {
        if (
          context.optimisticAdvancedStatus &&
          qc.getQueryData(advancedMemoryKeys.status(variables.id)) === context.optimisticAdvancedStatus &&
          shouldAcceptMetadataField(variables.id, "enableMemoryRecall", context.version)
        ) {
          qc.setQueryData(advancedMemoryKeys.status(variables.id), context.previousAdvancedStatus);
        }
        qc.invalidateQueries({ queryKey: advancedMemoryKeys.status(variables.id) });
        qc.invalidateQueries({ queryKey: chatKeys.detail(variables.id) });
      }
      if (options?.serialize || Object.hasOwn(variables, "background")) {
        // A later failed save may have captured an earlier optimistic value.
        // Reconcile with storage after all queued choices have settled.
        void waitForPendingChatMetadataSaves(variables.id).then(() =>
          qc.invalidateQueries({ queryKey: chatKeys.detail(variables.id) }),
        );
      }
    },
    onSuccess: (data, vars, context) => {
      if (context?.queued) countQueuedChatMetadataKeys(vars.id, context.changedKeys, -1);
      if (data) {
        const existing = qc.getQueryData<Chat>(chatKeys.detail(vars.id));
        const base = existing ?? data;
        syncCachedChat(qc, {
          ...base,
          metadata: mergeMetadataForVersion(
            vars.id,
            base.metadata,
            data.metadata,
            context?.version ?? chatMetadataMutationVersions.get(vars.id) ?? 0,
          ),
          updatedAt: context?.viewOnly ? base.updatedAt : data.updatedAt,
        });
      } else {
        qc.invalidateQueries({ queryKey: chatKeys.detail(vars.id) });
      }
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      qc.invalidateQueries({ queryKey: chatKeys.groups() });
      qc.invalidateQueries({ queryKey: lorebookKeys.active(vars.id) });
      if (Object.hasOwn(vars, "enableMemoryRecall") || Object.hasOwn(vars, "advancedMemory")) {
        qc.invalidateQueries({ queryKey: advancedMemoryKeys.status(vars.id) });
      }
      // The presence card says whether the chat is on the Roleplay's time.
      if (Object.hasOwn(vars, "linkedRoleplayInStory")) {
        qc.invalidateQueries({ queryKey: conversationStatusKeys.detail(vars.id) });
      }
      // The optimistic value asks for the backlog before this save hides anything, so count again now (#8831).
      if (["hideSummarisedMessages", "summaryTailMessages", "summaryEntries"].some((key) => Object.hasOwn(vars, key))) {
        qc.invalidateQueries({ queryKey: [...chatKeys.messages(vars.id), "summaryBacklog"] });
      }
      // With summarised messages hidden, changing the step or the memory mode hides and shows messages again.
      if (["historyDropStep", "enableMemoryRecall", "advancedMemory"].some((key) => Object.hasOwn(vars, key))) {
        qc.invalidateQueries({ queryKey: chatKeys.messages(vars.id) });
      }
    },
  });
}

export function useUpdateChatLorebookEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ chatId, entryId, enabled }: { chatId: string; entryId: string; enabled: boolean }) =>
      api.patch<Chat>(`/chats/${chatId}/lorebook-entries/${entryId}`, { enabled }),
    onMutate: ({ chatId }) => ({ version: nextChatMetadataMutationVersion(chatId, ["entryStateOverrides"]) }),
    onSuccess: (chat, _variables, context) => {
      syncCachedChat(qc, guardServerChatSnapshot(qc, chat, context.version));
    },
    onSettled: (_chat, _error, { chatId }) => {
      qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
    },
  });
}

export function useClearAutonomousUnread() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (chatId: string) => api.delete<Chat>(`/chats/${chatId}/autonomous-unread`),
    onMutate: (chatId) => ({ metadataVersion: captureChatMetadataVersion(chatId) }),
    onSuccess: (data, chatId, context) => {
      if (data) {
        const guarded = guardServerChatSnapshot(qc, data, context?.metadataVersion ?? 0);
        // The server clears unread state by DELETING these keys, so the
        // response omits them and the merge keeps the cached residue. Nothing
        // client-side ever PATCHes them, so no field version can legitimately
        // outrank their deletion — drop them explicitly.
        const metadata = { ...(normalizeChatMetadataValue(guarded.metadata) as Record<string, unknown>) };
        delete metadata.autonomousUnreadCount;
        delete metadata.autonomousUnreadCharacterIds;
        delete metadata.autonomousUnreadAt;
        delete metadata.autonomousExchangeRunsUnseen;
        qc.setQueryData(chatKeys.detail(chatId), { ...guarded, metadata: metadata as Chat["metadata"] });
      }
      qc.invalidateQueries({ queryKey: chatKeys.list() });
    },
  });
}

/** Patch day/week summaries via entry-level merge (concurrent-edit safe). */
export function useUpdateChatSummaries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      daySummaries?: Record<string, DaySummaryEntry>;
      weekSummaries?: Record<string, WeekSummaryEntry>;
    }) => api.patch<Chat>(`/chats/${id}/summaries`, body),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: chatKeys.detail(vars.id) });
    },
  });
}

export type SummaryEntryOperation =
  | { operation: "replace"; entry: Partial<ChatSummaryEntry> & { id: string; content: string } }
  | { operation: "delete"; entryId?: string; entryIds?: string[] }
  | { operation: "toggle"; entryId?: string; entryIds?: string[]; enabled: boolean }
  | { operation: "reorder"; entryIds: string[] }
  | { operation: "keep"; entryId: string };

function useSummaryEntryMutation() {
  const qc = useQueryClient();
  return useMutation({
    // Keep returned summary snapshots ordered while allowing other rows to stay usable.
    scope: { id: "summary-entry-edits" },
    mutationFn: ({ chatId, ...body }: { chatId: string } & SummaryEntryOperation) =>
      api.patch<Chat>(`/chats/${chatId}/summary-entries`, body),
    onMutate: ({ chatId }) => ({ metadataVersion: captureChatMetadataVersion(chatId) }),
    onSuccess: (data, vars, context) => {
      if (data) {
        syncCachedChat(qc, guardServerChatSnapshot(qc, data, context?.metadataVersion ?? 0));
      } else {
        qc.invalidateQueries({ queryKey: chatKeys.detail(vars.chatId) });
      }
      // The PATCH returns the updated chat; syncCachedChat already refreshes its list entry.
      qc.invalidateQueries({ queryKey: lorebookKeys.active(vars.chatId) });
      // Only delete (unhides) and a new range entry (may hide) change message visibility
      // server-side, so scope the message-list refetch to those rather than every summary edit.
      if (vars.operation === "delete" || (vars.operation === "replace" && vars.entry.sourceMode === "range")) {
        qc.invalidateQueries({ queryKey: chatKeys.messages(vars.chatId) });
      }
    },
  });
}

export function useUpdateSummaryEntry() {
  const mutation = useSummaryEntryMutation();
  return {
    ...mutation,
    mutate: (input: { chatId: string; entry: Partial<ChatSummaryEntry> & { id: string; content: string } }) =>
      mutation.mutate({ ...input, operation: "replace" }),
    mutateAsync: (input: { chatId: string; entry: Partial<ChatSummaryEntry> & { id: string; content: string } }) =>
      mutation.mutateAsync({ ...input, operation: "replace" }),
  };
}

export function useDeleteSummaryEntry() {
  const mutation = useSummaryEntryMutation();
  return {
    ...mutation,
    mutate: (input: { chatId: string; entryId?: string; entryIds?: string[] }) =>
      mutation.mutate({ ...input, operation: "delete" }),
    mutateAsync: (input: { chatId: string; entryId?: string; entryIds?: string[] }) =>
      mutation.mutateAsync({ ...input, operation: "delete" }),
  };
}

export function useToggleSummaryEntry() {
  const mutation = useSummaryEntryMutation();
  return {
    ...mutation,
    mutate: (input: { chatId: string; entryId?: string; entryIds?: string[]; enabled: boolean }) =>
      mutation.mutate({ ...input, operation: "toggle" }),
    mutateAsync: (input: { chatId: string; entryId?: string; entryIds?: string[]; enabled: boolean }) =>
      mutation.mutateAsync({ ...input, operation: "toggle" }),
  };
}

export function useReorderSummaryEntries() {
  const mutation = useSummaryEntryMutation();
  return {
    ...mutation,
    mutate: (input: { chatId: string; entryIds: string[] }) => mutation.mutate({ ...input, operation: "reorder" }),
    mutateAsync: (input: { chatId: string; entryIds: string[] }) =>
      mutation.mutateAsync({ ...input, operation: "reorder" }),
  };
}

/** Keep as is: the entry takes its messages as they read now and stops showing "Messages changed" (#10996). */
export function useKeepSummaryEntry() {
  const mutation = useSummaryEntryMutation();
  return {
    ...mutation,
    mutateAsync: (input: { chatId: string; entryId: string }) => mutation.mutateAsync({ ...input, operation: "keep" }),
  };
}

/** Write one summary entry again from its own messages, in its place (#10996). */
export function useResummarizeSummaryEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      chatId,
      entryId,
      promptTemplateId,
      handEditConfirmed,
    }: {
      chatId: string;
      entryId: string;
      promptTemplateId?: string | null;
      /** The user said yes to replacing hand edits. Without it the server refuses an entry that may hold some. */
      handEditConfirmed?: boolean;
    }) =>
      api.post<Chat>(`/chats/${chatId}/summary-entries/${entryId}/resummarize`, {
        promptTemplateId,
        handEditConfirmed: handEditConfirmed === true,
        debugMode: useUIStore.getState().debugMode,
      }),
    onMutate: ({ chatId }) => ({ metadataVersion: captureChatMetadataVersion(chatId) }),
    onSuccess: (data, vars, context) => {
      if (data) {
        syncCachedChat(qc, guardServerChatSnapshot(qc, data, context?.metadataVersion ?? 0));
      } else {
        qc.invalidateQueries({ queryKey: chatKeys.detail(vars.chatId) });
      }
      qc.invalidateQueries({ queryKey: lorebookKeys.active(vars.chatId) });
      // The reply can land after a quicker summary edit made while the model wrote; a refetch settles on the newest.
      qc.invalidateQueries({ queryKey: chatKeys.detail(vars.chatId) });
    },
    // A refusal (edited meanwhile, or hand edits this copy didn't know of) means the cached entry is behind.
    onError: (_error, vars) => {
      qc.invalidateQueries({ queryKey: chatKeys.detail(vars.chatId) });
    },
  });
}

/** Backfill missing conversation day/week summaries via the LLM. */
export function useBackfillConversationSummaries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ chatId, maxMissingDays }: { chatId: string; maxMissingDays?: number }) =>
      api.post<ConversationSummaryBackfillResult>(`/chats/${chatId}/backfill-summaries`, { maxMissingDays }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: chatKeys.detail(vars.chatId) });
    },
  });
}

export interface RollingSummaryBackfillInput {
  chatId: string;
  summaryEntries: ChatSummaryEntry[];
  batchSize: number;
  maxMessagesPerBatch: number;
  promptTemplateId?: string | null;
}

export function useRollingSummaryBackfill() {
  const qc = useQueryClient();

  const startBackfill = useCallback(
    async (input: RollingSummaryBackfillInput) => {
      const { chatId, batchSize, maxMessagesPerBatch, promptTemplateId } = input;

      const store = useRollingBackfillStore.getState();
      if (store.status === "running") return;

      // Flip to "running" synchronously before any await
      store.startBackfill(chatId);
      // A stop, and even a new start, can land while this run still loads, before any abort controller exists.
      // Only the current run may go on or clean up.
      const runId = useRollingBackfillStore.getState().runId;
      const isCurrentRun = () => {
        const state = useRollingBackfillStore.getState();
        return state.status === "running" && state.runId === runId;
      };

      let allMessages: Array<{ id: string; role: string; extra?: unknown }>;
      let summaryEntries: ChatSummaryEntry[];
      try {
        allMessages = await api.get(`/chats/${chatId}/messages`);
        // Until the full chat loads, the panel and even the detail cache can hold the chat list's copy, which leaves
        // summaries out (#10579), so count from the server's full chat too. Only message ids are read below, so more
        // entries only skip more.
        const chat = await api.get<Chat>(`/chats/${chatId}`);
        const stored = normalizeChatSummaryEntries(normalizeChatMetadataValue(chat.metadata).summaryEntries);
        summaryEntries = [...input.summaryEntries, ...stored];
      } catch {
        if (!isCurrentRun()) return;
        useRollingBackfillStore.getState().stopBackfill();
        toast.error(translate("chat.actions.backfillLoadFailed"));
        return;
      }
      if (!isCurrentRun()) return;
      if (!Array.isArray(allMessages) || allMessages.length === 0) {
        useRollingBackfillStore.getState().stopBackfill();
        return;
      }

      const messageIds = allMessages.map((m) => m.id);
      const totalMessageCount = messageIds.length;

      const summarizedIds = new Set<string>();
      for (const entry of summaryEntries) {
        if (Array.isArray(entry.messageIds)) {
          for (const id of entry.messageIds) summarizedIds.add(id);
        }
      }

      const safeBatchSize = Math.max(1, Math.min(totalMessageCount, batchSize));
      const batches: Array<{ rangeStart: number; rangeEnd: number }> = [];
      let cursor = 0;
      while (cursor < totalMessageCount) {
        while (cursor < totalMessageCount) {
          const msg = allMessages[cursor]!;
          if (summarizedIds.has(msg.id) || isMessageHidden(msg)) {
            cursor++;
          } else {
            break;
          }
        }
        if (cursor >= totalMessageCount) break;

        let userCount = 0;
        let msgCount = 0;
        let endCursor = cursor;
        while (endCursor < totalMessageCount && userCount < safeBatchSize && msgCount < maxMessagesPerBatch) {
          const msg = allMessages[endCursor]!;
          if (!isMessageHidden(msg)) {
            if (msg.role === "user") {
              userCount++;
            }
            msgCount++;
          }
          endCursor++;
        }

        batches.push({ rangeStart: cursor + 1, rangeEnd: endCursor });
        cursor = endCursor;
      }

      if (batches.length === 0) {
        useRollingBackfillStore.getState().stopBackfill();
        toast.info(translate("chat.actions.backfillNothingLeft"));
        return;
      }

      const abortController = new AbortController();
      useRollingBackfillStore.setState({ abortController });

      const currentStore = useRollingBackfillStore.getState();
      currentStore.setTotalBatches(batches.length);

      const debugMode = useUIStore.getState().debugMode;

      console.warn(
        `[Backfill] Starting — ${batches.length} batch(es) covering ${totalMessageCount} messages` +
          (debugMode ? "" : " (enable Advanced > Debug mode for per-batch logs)"),
      );

      let failedBatches = 0;

      for (let i = 0; i < batches.length; i++) {
        if (abortController.signal.aborted) break;

        const batch = batches[i]!;
        currentStore.updateProgress(i + 1, batch.rangeStart, batch.rangeEnd);

        if (debugMode) {
          console.warn(`[Backfill] Batch ${i + 1}/${batches.length}: messages ${batch.rangeStart}-${batch.rangeEnd}`);
        }

        try {
          const result = await api.post<{
            summary: string | null;
            entry: ChatSummaryEntry | null;
            entries: ChatSummaryEntry[];
            messageIds: string[];
            hideMessageIds: string[];
          }>(
            `/chats/${chatId}/generate-summary`,
            { rangeStartIndex: batch.rangeStart, rangeEndIndex: batch.rangeEnd, promptTemplateId, debugMode },
            { signal: abortController.signal },
          );

          const existing = qc.getQueryData<Chat>(chatKeys.detail(chatId));
          if (existing) {
            syncCachedChat(qc, {
              ...existing,
              metadata: {
                ...(normalizeChatMetadataValue(existing.metadata) as Record<string, unknown>),
                summary: result.summary,
                summaryEntries: result.entries,
              } as Chat["metadata"],
            });
          }
          qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
          qc.invalidateQueries({ queryKey: lorebookKeys.activeSummaries(chatId) });

          if (debugMode) {
            console.warn(`[Backfill] Batch ${i + 1} complete`);
          }
        } catch (err) {
          if (abortController.signal.aborted) break;
          failedBatches++;
          if (debugMode) {
            console.warn(`[Backfill] Batch ${i + 1} failed:`, err);
          }
        }
      }

      if (abortController.signal.aborted) {
        useRollingBackfillStore.setState({ status: "idle", abortController: null });
        console.warn(`[Backfill] Stopped`);
      } else {
        currentStore.stopBackfill();
        if (failedBatches > 0) {
          console.warn(
            `[Backfill] Done — ${batches.length - failedBatches}/${batches.length} batch(es) succeeded, ${failedBatches} failed`,
          );
          toast.error(translate("chat.actions.backfillFinishedWithFailures", { count: failedBatches }));
        } else {
          console.warn(`[Backfill] Done — ${batches.length} batch(es) completed`);
        }
      }
    },
    [qc],
  );

  const stopBackfill = useCallback(() => {
    useRollingBackfillStore.getState().stopBackfill();
  }, []);

  return { startBackfill, stopBackfill };
}

export function useCreateMessage(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      role: string;
      content: string;
      characterId?: string | null;
      extra?: Record<string, unknown>;
    }) => api.post<Message>(`/chats/${chatId}/messages`, data),
    onSuccess: (message) => {
      if (chatId) {
        qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
        // Peek windows (sidebar hover, secret-plot panel) cache the same rows
        // under their own limit-keyed queries — keep them live too (#4721).
        qc.invalidateQueries({ queryKey: chatKeys.messagePeek(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.messageCount(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.list() });
        qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
        notifyTTSUserMessageReady(chatId, message);
      }
    },
  });
}

export function useDeleteMessage(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (target: string | { messageId: string; skipTrash?: boolean }) => {
      const { messageId, skipTrash } = typeof target === "string" ? { messageId: target, skipTrash: false } : target;
      return api.delete<{ trashed: boolean; trashedCount: number; affectedChatIds?: string[] }>(
        `/chats/${chatId}/messages/${messageId}${skipTrash ? "?trash=false" : ""}`,
      );
    },
    // While pending, useChatMessages hides the message; a failed delete simply shows it again.
    mutationKey: chatMessageDeleteKey(chatId),
    // A refused delete (for example already removed in another tab) refetches; the cache is never rewritten.
    onError: () => {
      if (!chatId) return;
      void qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
      void qc.invalidateQueries({ queryKey: chatKeys.messageCount(chatId) });
    },
    onSuccess: (result, target) => {
      if (chatId) {
        settleDeletedMessages(qc, chatId, deletedMessageIds(target));
        void reloadShownGameState(chatId);
        if (result.trashed) {
          qc.invalidateQueries({ queryKey: chatKeys.trash(chatId) });
          toast.success(translate("ui.chat.messagetrash.movedToTrash", { count: 1 }), {
            description: translate("ui.chat.messagetrash.movedToTrashHint"),
          });
        }
        qc.invalidateQueries({ queryKey: chatMessageSearchKeys.chat(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.messagePeek(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.messageCount(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.list() });
        qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
        qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
        // The server prunes the chat's Advanced Memory with the messages (#10270).
        qc.invalidateQueries({ queryKey: advancedMemoryKeys.status(chatId) });
        qc.invalidateQueries({ queryKey: advancedMemoryKeys.sourcesRoot(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.influences(chatId) });
        for (const affectedId of result.affectedChatIds ?? []) {
          qc.invalidateQueries({ queryKey: chatKeys.influences(affectedId) });
          if (affectedId !== chatId) {
            qc.invalidateQueries({ queryKey: chatKeys.messages(affectedId) });
            qc.invalidateQueries({ queryKey: chatKeys.messageCount(affectedId) });
            qc.invalidateQueries({ queryKey: chatKeys.messagePeek(affectedId) });
          }
        }
      }
    },
  });
}

export function useDeleteMessages(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (messageIds: string[]) =>
      api.post<{ trashed: boolean; trashedCount: number; affectedChatIds?: string[] }>(
        `/chats/${chatId}/messages/bulk-delete`,
        { messageIds },
      ),
    mutationKey: chatMessageDeleteKey(chatId),
    // A refused delete (for example already removed in another tab) refetches; the cache is never rewritten.
    onError: () => {
      if (!chatId) return;
      void qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
      void qc.invalidateQueries({ queryKey: chatKeys.messageCount(chatId) });
    },
    onSuccess: (result, messageIds) => {
      if (chatId) {
        settleDeletedMessages(qc, chatId, messageIds);
        void reloadShownGameState(chatId);
        if (result.trashed) {
          qc.invalidateQueries({ queryKey: chatKeys.trash(chatId) });
          toast.success(translate("ui.chat.messagetrash.movedToTrash", { count: result.trashedCount }), {
            description: translate("ui.chat.messagetrash.movedToTrashHint"),
          });
        }
        qc.invalidateQueries({ queryKey: chatMessageSearchKeys.chat(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.messagePeek(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.messageCount(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.list() });
        qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
        qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
        // The server prunes the chat's Advanced Memory with the messages (#10270).
        qc.invalidateQueries({ queryKey: advancedMemoryKeys.status(chatId) });
        qc.invalidateQueries({ queryKey: advancedMemoryKeys.sourcesRoot(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.influences(chatId) });
        for (const affectedId of result.affectedChatIds ?? []) {
          qc.invalidateQueries({ queryKey: chatKeys.influences(affectedId) });
          if (affectedId !== chatId) {
            qc.invalidateQueries({ queryKey: chatKeys.messages(affectedId) });
            qc.invalidateQueries({ queryKey: chatKeys.messageCount(affectedId) });
            qc.invalidateQueries({ queryKey: chatKeys.messagePeek(affectedId) });
          }
        }
      }
    },
  });
}

export function useMessageTrash(chatId: string | null, enabled = true) {
  return useQuery({
    queryKey: chatKeys.trash(chatId ?? ""),
    queryFn: ({ signal }) => api.get<MessageTrashEntry[]>(`/chats/${chatId}/trash`, { signal }),
    enabled: !!chatId && enabled,
    staleTime: 10_000,
  });
}

function invalidateAfterTrashChange(qc: QueryClient, chatId: string) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: chatKeys.trash(chatId) }),
    qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) }),
    qc.invalidateQueries({ queryKey: chatKeys.messagePeek(chatId) }),
    qc.invalidateQueries({ queryKey: chatKeys.messageCount(chatId) }),
    qc.invalidateQueries({ queryKey: chatKeys.list() }),
    qc.invalidateQueries({ queryKey: chatMessageSearchKeys.chat(chatId) }),
  ]);
}

export function useRestoreTrashedMessages(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (entryIds: string[]) => {
      const result: { restoredMessageIds: string[]; conflictEntryIds: string[]; error: string | null } = {
        restoredMessageIds: [],
        conflictEntryIds: [],
        error: null,
      };
      // The route accepts at most 5,000 IDs; keep every batch under one pending mutation.
      for (let offset = 0; offset < entryIds.length; offset += 5000) {
        try {
          const batch = await api.post<{ restoredMessageIds: string[]; conflictEntryIds: string[] }>(
            `/chats/${chatId}/trash/restore`,
            { entryIds: entryIds.slice(offset, offset + 5000) },
          );
          result.restoredMessageIds.push(...batch.restoredMessageIds);
          result.conflictEntryIds.push(...batch.conflictEntryIds);
        } catch (error) {
          if (offset === 0) throw error;
          result.error = error instanceof Error ? error.message : translate("ui.chat.messagetrash.restoreFailed");
          break;
        }
      }
      return result;
    },
    onSettled: () => {
      if (chatId) return invalidateAfterTrashChange(qc, chatId);
    },
  });
}

export function useDeleteTrashedMessages(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (entryIds?: string[]) =>
      api.post<{ deleted: number }>(`/chats/${chatId}/trash/delete`, entryIds ? { entryIds } : { all: true }),
    onSuccess: () => {
      if (chatId) qc.invalidateQueries({ queryKey: chatKeys.trash(chatId) });
    },
  });
}

/** Edit a message's content */
export function useUpdateMessage(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, content }: { messageId: string; content: string }) =>
      enqueueMessageContentUpdate(chatId, messageId, content),
    onMutate: async ({ messageId, content }) => {
      if (!chatId) return;
      // Cancel in-flight refetches (e.g. from generation events) so they
      // don't overwrite the optimistic value with stale server data. Do not
      // await cancellation before painting the edit: leaving edit mode must
      // never reveal the old message while the cancellation promise settles.
      const cancellation = qc.cancelQueries({ queryKey: chatKeys.messages(chatId) }, { revert: false });
      const previous = qc.getQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId));
      const previousMessage = findCachedMessage(previous, messageId);
      const revision = rememberRecentMessageContentEdit(chatId, messageId, content, previousMessage?.activeSwipeIndex);
      qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId), (old) => {
        if (!old?.pages) return old;
        return {
          ...old,
          pages: old.pages.map((page) => page.map((msg) => (msg.id === messageId ? { ...msg, content } : msg))),
        };
      });
      await cancellation;
      return { previous, revision };
    },
    onSuccess: (updated, { messageId, content }, context) => {
      // An edited /dm reply edits its card in the story, so that chat is read again.
      refreshSyncedStory(qc, updated);
      if (chatId && context) {
        confirmRecentMessageContentEdit(
          chatId,
          messageId,
          context.revision,
          updated?.content ?? content,
          updated?.activeSwipeIndex,
        );
      }
    },
    onError: (_err, _vars, context) => {
      const shouldRollback =
        !!chatId && !!context && forgetRecentMessageContentEdit(chatId, _vars.messageId, context.revision);
      if (chatId && shouldRollback && context?.previous) {
        qc.setQueryData(chatKeys.messages(chatId), context.previous);
        const revertedMessage = findCachedMessage(context.previous, _vars.messageId);
        if (revertedMessage) {
          rememberRecentMessageContentEdit(
            chatId,
            _vars.messageId,
            revertedMessage.content,
            revertedMessage.activeSwipeIndex,
          );
        }
      }
    },
    onSettled: () => {
      if (chatId) {
        // Skip invalidation while this chat is actively streaming — a refetch
        // could pick up the just-saved assistant message while the streaming
        // overlay is still visible, causing the response to appear doubled.
        // The generation's finally block will invalidate after streaming ends.
        const { streamingChatId, isStreaming } = useChatStore.getState();
        if (isStreaming && streamingChatId === chatId) return;
        qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
        qc.invalidateQueries({ queryKey: chatKeys.messagePeek(chatId) });
        qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
      }
    },
  });
}

/** Update a message's extra metadata (partial merge) */
export function useUpdateMessageExtra(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      messageId,
      extra,
      swipeIndex,
    }: {
      messageId: string;
      extra: Record<string, unknown>;
      swipeIndex?: number;
    }) =>
      api.patch<SwipeChangeResult>(
        `/chats/${chatId}/messages/${messageId}/extra${swipeIndex === undefined ? "" : `?swipeIndex=${swipeIndex}`}`,
        extra,
      ),
    onMutate: async ({ messageId, extra, swipeIndex }) => {
      if (!chatId) return;
      await qc.cancelQueries({ queryKey: chatKeys.messages(chatId) });
      const previous = qc.getQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId));
      qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId), (old) => {
        if (!old?.pages) return old;
        return {
          ...old,
          pages: old.pages.map((page) =>
            page.map((msg) => {
              if (msg.id !== messageId || (swipeIndex !== undefined && msg.activeSwipeIndex !== swipeIndex)) return msg;
              let currentExtra: Record<string, unknown>;
              try {
                currentExtra =
                  typeof msg.extra === "string"
                    ? JSON.parse(msg.extra)
                    : ((msg.extra ?? {}) as unknown as Record<string, unknown>);
              } catch {
                currentExtra = {};
              }
              return { ...msg, extra: { ...currentExtra, ...extra } as unknown as Message["extra"] };
            }),
          ),
        };
      });
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (chatId && context?.previous) {
        qc.setQueryData(chatKeys.messages(chatId), context.previous);
      }
    },
    onSuccess: (data, { messageId, extra, swipeIndex }) => {
      // Hiding a /dm reply from the AI takes its card out of the story, so that chat is read again.
      refreshSyncedStory(qc, data);
      if (swipeIndex === undefined) return;
      // A swipe switch reads this cache before it refetches, so an old copy would show the edit undone.
      qc.setQueryData<MessageSwipe[]>(chatKeys.swipes(messageId), (old) =>
        old?.map((swipe) =>
          swipe.index === swipeIndex
            ? { ...swipe, extra: { ...parseMessageExtraForCache(swipe.extra), ...extra } as MessageSwipe["extra"] }
            : swipe,
        ),
      );
    },
    onSettled: (_data, _error, { extra }) => {
      if (chatId) {
        qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
        qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
        if (Object.hasOwn(extra, "isConversationStart")) {
          qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
        }
      }
    },
  });
}

/** Get aggregated historical persona attribution statistics for a chat */
export function useChatPersonaAttributions(chatId: string | null, enabled = true) {
  return useQuery({
    queryKey: chatKeys.personaAttributions(chatId ?? ""),
    queryFn: () => api.get<ChatPersonaAttributionsSummary>(`/chats/${chatId}/messages/persona-attributions`),
    enabled: !!chatId && enabled,
    staleTime: 30 * 1000,
  });
}

/** Reassign or clear historical persona snapshots on user messages across scopes */
export function useReassignMessagePersonas(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ReassignMessagePersonaInput) =>
      api.post<{ success: boolean; updatedCount: number }>(`/chats/${chatId}/messages/reassign-persona`, payload),
    onSuccess: () => {
      if (!chatId) return;
      qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.messagePeek(chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.messageCount(chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.personaAttributions(chatId) });
      qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
    },
  });
}

/** Change who said one saved reply of a group chat (#11891); a null character is the Narrator. */
export function useChangeMessageSpeaker(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, characterId }: { messageId: string; characterId: string | null }) =>
      api.post<SwipeChangeResult>(`/chats/${chatId}/messages/${messageId}/speaker`, { characterId }),
    onSuccess: (updated, { messageId }) => {
      refreshSyncedStory(qc, updated);
      const { syncedStoryChatId: _synced, ...message } = updated;
      qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId), (old) =>
        replaceCachedMessage(old, messageId, (msg) => ({ ...msg, ...normalizeHydratedMessage(message) })),
      );
      // A swipe switch shows its cached copy first, and a closed picker's copy never refetches: that one goes.
      qc.removeQueries({ queryKey: chatKeys.swipes(messageId), type: "inactive" });
      qc.invalidateQueries({ queryKey: chatKeys.swipes(messageId) });
      qc.invalidateQueries({ queryKey: chatMessageSearchKeys.chat(chatId) });
      qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
      void invalidateChatMessages(qc, chatId);
    },
    onError: (error) => toastError(error, translate("chat.message.changeSpeaker.failed")),
  });
}

export function replaceCachedMessage(
  old: InfiniteData<Message[]> | undefined,
  messageId: string,
  updater: (message: Message) => Message,
): InfiniteData<Message[]> | undefined {
  if (!old?.pages) return old;
  let changed = false;
  const pages = old.pages.map((page) =>
    page.map((msg) => {
      if (msg.id !== messageId) return msg;
      changed = true;
      return updater(msg);
    }),
  );
  return changed ? { ...old, pages } : old;
}

function parseMessageExtraForCache(raw: unknown): Message["extra"] | undefined {
  if (!raw) return undefined;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as Message["extra"];
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : undefined;
    } catch {
      return undefined;
    }
  }
  return typeof raw === "object" && !Array.isArray(raw) ? (raw as Message["extra"]) : undefined;
}

function applyCachedSwipeToMessage(message: Message, swipe: MessageSwipe): Message {
  const parsedExtra = parseMessageExtraForCache(swipe.extra);
  return {
    ...message,
    activeSwipeIndex: swipe.index,
    content: swipe.content,
    ...(parsedExtra ? { extra: parsedExtra } : {}),
    swipeCount: Math.max(message.swipeCount ?? 0, swipe.index + 1),
  };
}

/** Peek at the assembled prompt for a chat */
export function usePeekPrompt() {
  return useMutation({
    // `current` builds the context now instead of returning the request saved for the last reply.
    mutationFn: (request: string | { chatId: string; messageId?: string; current?: boolean }) => {
      const chatId = typeof request === "string" ? request : request.chatId;
      const messageId = typeof request === "string" ? undefined : request.messageId;
      const current = typeof request !== "string" && request.current === true;
      return api.post<{
        messages: PeekPromptMessage[];
        chatMode?: string;
        parameters: unknown;
        source?: "cached" | "live_preview" | "raw_messages";
        exact?: boolean;
        /** The character whose saved prompt this is. */
        characterId?: string | null;
        generationInfo: {
          model?: string;
          provider?: string;
          temperature?: number | null;
          maxTokens?: number | null;
          showThoughts?: boolean | null;
          reasoningEffort?: string | null;
          verbosity?: string | null;
          serviceTier?: string | null;
          assistantPrefill?: string | null;
          tokensPrompt?: number | null;
          tokensCompletion?: number | null;
          tokensLastRequestInput?: number | null;
          requestCount?: number;
          tokensCachedPrompt?: number | null;
          tokensCacheWritePrompt?: number | null;
          durationMs?: number | null;
          finishReason?: string | null;
        } | null;
        gameToolPlanning?: GameToolPlanningInfo | null;
        agentNote?: string;
        decisions?: { unanswered: string[]; dropped?: string[]; decisionModelSet: boolean };
      }>(`/chats/${chatId}/peek-prompt`, messageId ? { messageId } : current ? { current } : {});
    },
  });
}

export type ChatExportFormat = "jsonl" | "text" | "markdown" | "html";

const CHAT_EXPORT_EXTENSIONS: Record<ChatExportFormat, string> = {
  jsonl: ".jsonl",
  text: ".txt",
  markdown: ".md",
  html: ".html",
};

/** Export a chat as JSONL, plain text, Markdown or a standalone HTML story */
export function useExportChat() {
  return useMutation({
    mutationFn: async ({
      chatId,
      format = "jsonl",
      range,
    }: {
      chatId: string;
      format?: ChatExportFormat;
      /** Export only the messages from one boundary to the other, inclusive (#8547). */
      range?: { startMessageId: string; endMessageId: string };
    }) => {
      const ext = CHAT_EXPORT_EXTENSIONS[format];
      const includeReasoning = useUIStore.getState().includeReasoningInExports;
      const reasoningParam = `${includeReasoning ? "&includeReasoning=true" : ""}${
        useUIStore.getState().includePrivateNotesInExports ? "&includePrivateNotes=true" : ""
      }`;
      const rangeParam = range
        ? `&startMessageId=${encodeURIComponent(range.startMessageId)}&endMessageId=${encodeURIComponent(range.endMessageId)}`
        : "";
      await api.download(
        `/chats/${encodeURIComponent(chatId)}/export?format=${encodeURIComponent(format)}${reasoningParam}${rangeParam}`,
        `chat-${chatId}${ext}`,
      );
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? translate("chat.actions.exportFailedReason", { reason: error.message })
          : translate("chat.actions.exportFailed"),
        {
          id: EXPORT_FAILED_TOAST_ID,
        },
      );
    },
  });
}

/** Export selected or all chats as a zip of JSONL/text transcripts */
export function useBulkExportChats() {
  return useMutation({
    mutationFn: ({
      chatIds,
      format = "jsonl",
      scope = "selected",
    }: {
      chatIds?: string[];
      format?: "jsonl" | "text";
      scope?: "selected" | "all";
    }) =>
      api.downloadPost(
        "/chats/export/bulk",
        {
          chatIds,
          format,
          scope,
          includeReasoning: useUIStore.getState().includeReasoningInExports,
          includePrivateNotes: useUIStore.getState().includePrivateNotesInExports,
        },
        `chat-transcripts-${format}.zip`,
      ),
  });
}

/** Create a branch (copy) of an existing chat */
export function useBranchChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      chatId,
      upToMessageId,
      branchName,
    }: {
      chatId: string;
      upToMessageId?: string;
      branchName?: string;
    }) => api.post<Chat>(`/chats/${chatId}/branch`, { upToMessageId, branchName }),
    onSuccess: (newChat, { chatId }) => {
      if (newChat) {
        copyLocalSpriteVisualSettings(chatId, newChat.id);
        qc.setQueryData(chatKeys.detail(newChat.id), newChat);
        qc.setQueryData<Chat[]>(chatKeys.list(), (existing) => syncCachedBranch(existing, chatId, newChat));

        if (newChat.groupId) {
          qc.setQueryData<Chat>(chatKeys.detail(chatId), (existing) =>
            existing && existing.groupId !== newChat.groupId ? { ...existing, groupId: newChat.groupId } : existing,
          );
          qc.setQueryData<Chat[]>(chatKeys.group(newChat.groupId), (existing) =>
            syncCachedBranch(existing, chatId, newChat),
          );
        }
      }

      qc.invalidateQueries({ queryKey: chatKeys.list() });
      qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });

      if (newChat?.groupId) {
        qc.invalidateQueries({ queryKey: chatKeys.group(newChat.groupId) });
      }
      // The branch adds itself to the cards' Card Field Alternative picks. A pick saves the card's whole
      // list from this cache, so a stale copy would erase the branch's picks.
      qc.invalidateQueries({ queryKey: characterKeys.all });
      qc.invalidateQueries({ queryKey: personaCacheKeys.list });
    },
  });
}

/** Generate a rolling summary for a chat via the LLM */
export type GenerateSummaryInput = {
  chatId: string;
  contextSize?: number;
  rangeStartMessageId?: string;
  rangeEndMessageId?: string;
  rangeStartIndex?: number;
  rangeEndIndex?: number;
  summaryEntryIds?: string[];
  promptTemplateId?: string | null;
  signal?: AbortSignal;
};

export function useGenerateSummary() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      chatId,
      contextSize,
      rangeStartMessageId,
      rangeEndMessageId,
      rangeStartIndex,
      rangeEndIndex,
      summaryEntryIds,
      promptTemplateId,
      signal,
    }: GenerateSummaryInput) =>
      api.post<{
        summary: string | null;
        entry: ChatSummaryEntry | null;
        entries: ChatSummaryEntry[];
        messageIds: string[];
        /** Subset of messageIds eligible to hide (summarized set minus the protected tail). */
        hideMessageIds: string[];
      }>(
        `/chats/${chatId}/generate-summary`,
        {
          contextSize,
          rangeStartMessageId,
          rangeEndMessageId,
          rangeStartIndex,
          rangeEndIndex,
          summaryEntryIds,
          promptTemplateId,
          debugMode: useUIStore.getState().debugMode,
        },
        { signal },
      ),
    onSuccess: (data, vars) => {
      const existing = qc.getQueryData<Chat>(chatKeys.detail(vars.chatId));
      if (existing) {
        syncCachedChat(qc, {
          ...existing,
          metadata: {
            ...(normalizeChatMetadataValue(existing.metadata) as Record<string, unknown>),
            summary: data.summary,
            summaryEntries: data.entries,
          } as Chat["metadata"],
        });
      }
      qc.invalidateQueries({ queryKey: chatKeys.detail(vars.chatId) });
      qc.invalidateQueries({ queryKey: lorebookKeys.activeSummaries(vars.chatId) });
      // The server may have hidden the tail-excluded subset; refresh the message
      // list so the hidden state shows without a manual reload.
      if (data.hideMessageIds.length > 0) {
        qc.invalidateQueries({ queryKey: chatKeys.messages(vars.chatId) });
      }
    },
  });
}

export type ExpungeJobStatus = {
  id: string;
  scopes: ExpungeScope[];
  state: "running" | "done" | "failed";
  step: ExpungeScope | "finishing";
  done: number;
  total: number;
  stepIndex: number;
  stepCount: number;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
  result?: { restoredStockPreset?: Pick<RestoredStockPreset, "id" | "choiceRemaps"> } | null;
};

export type ExpungeStatus = {
  job: ExpungeJobStatus | null;
  /** A clear that started but never finished because the server stopped. */
  interrupted: { scopes: ExpungeScope[]; startedAt: string } | null;
};

const expungeStatusKey = ["admin", "expunge-status"] as const;

/**
 * Where the background data clear is. Polls while one runs, so the progress survives closing and
 * reopening Settings, and the client resets once it finishes.
 */
export function useExpungeStatus() {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: expungeStatusKey,
    queryFn: () => api.get<ExpungeStatus>("/admin/expunge/status"),
    refetchInterval: (current) => (current.state.data?.job?.state === "running" ? 750 : false),
    staleTime: 0,
  });
  const job = query.data?.job ?? null;
  const settledJobRef = useRef<string | null>(null);
  const [finished, setFinished] = useState<ExpungeJobStatus | null>(null);
  useEffect(() => {
    if (!job || job.state === "running" || settledJobRef.current === job.id) return;
    // Only react to a clear this page watched run; an old finished job just sits in the status.
    const watched = runningJobIdsSeen.has(job.id);
    settledJobRef.current = job.id;
    if (!watched) return;
    runningJobIdsSeen.delete(job.id);
    setFinished(job);
    if (job.state === "done") {
      void resetClientAfterExpunge(qc).then(() => {
        qc.setQueryData(expungeStatusKey, { job, interrupted: null });
        // Clearing presets restored the built-in one, which moved the selections stored for it to new option text.
        const restored = job.result?.restoredStockPreset;
        const remapped =
          restored &&
          remapChatWizardDefaultsChoices(useUIStore.getState().chatWizardDefaults, restored.id, restored.choiceRemaps);
        if (remapped) useUIStore.setState({ chatWizardDefaults: remapped });
      });
    }
  }, [job, qc]);
  if (job?.state === "running") runningJobIdsSeen.add(job.id);
  return { status: query.data ?? null, job, finished, clearFinished: () => setFinished(null) };
}

/** Clears this page started or saw running, across remounts of the Settings panel. */
const runningJobIdsSeen = new Set<string>();

function useStartExpunge<TVariables>(start: (variables: TVariables) => Promise<{ job: ExpungeJobStatus }>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: start,
    onSuccess: ({ job }) => {
      runningJobIdsSeen.add(job.id);
      qc.setQueryData<ExpungeStatus>(expungeStatusKey, { job, interrupted: null });
    },
  });
}

/** Start clearing the selected kinds of data. Progress comes from useExpungeStatus. */
export function useExpungeData() {
  return useStartExpunge((scopes: ExpungeScope[]) =>
    api.post<{ job: ExpungeJobStatus }>("/admin/expunge", { confirm: true, scopes, background: true }),
  );
}

/** Start clearing all user data. Progress comes from useExpungeStatus. */
export function useClearAllData() {
  return useStartExpunge((_: void) =>
    api.post<{ job: ExpungeJobStatus }>("/admin/clear-all", { confirm: true, background: true }),
  );
}

/** All swipes of one message, for the greeting switcher. Shares the cache key the swipe mutations update. */
export function useMessageSwipes(chatId: string, messageId: string, enabled: boolean) {
  return useQuery({
    queryKey: chatKeys.swipes(messageId),
    queryFn: () => api.get<MessageSwipe[]>(`/chats/${chatId}/messages/${messageId}/swipes`),
    enabled,
  });
}

/** A swipe change that rewrote the reply's "Text from" card in its Roleplay names that chat, so it is read again. */
type SwipeChangeResult = Message & { syncedStoryChatId?: string };

function refreshSyncedStory(qc: ReturnType<typeof useQueryClient>, result: SwipeChangeResult | null | undefined) {
  const storyId = result?.syncedStoryChatId;
  if (!storyId) return;
  qc.invalidateQueries({ queryKey: chatKeys.messages(storyId) });
  qc.invalidateQueries({ queryKey: chatKeys.messageCount(storyId) });
  qc.invalidateQueries({ queryKey: chatKeys.messagePeek(storyId) });
}

export function useSetActiveSwipe(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, index }: { messageId: string; index: number }) =>
      api.put<SwipeChangeResult | null>(`/chats/${chatId}/messages/${messageId}/active-swipe`, { index }),
    onMutate: async ({ messageId, index }) => {
      if (!chatId) return;
      await qc.cancelQueries({ queryKey: chatKeys.messages(chatId), exact: true });
      const previous = qc.getQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId));
      const cachedSwipes = qc.getQueryData<MessageSwipe[]>(chatKeys.swipes(messageId));
      const targetSwipe = cachedSwipes?.find((swipe) => swipe.index === index);
      qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId), (old) =>
        replaceCachedMessage(old, messageId, (msg) =>
          targetSwipe ? applyCachedSwipeToMessage(msg, targetSwipe) : { ...msg, activeSwipeIndex: index },
        ),
      );
      return { previous };
    },
    onSuccess: (updated, { messageId }) => {
      if (!chatId) return;
      if (!updated) {
        qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
        qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
        return;
      }
      refreshSyncedStory(qc, updated);
      const { syncedStoryChatId: _synced, ...message } = updated;
      const normalizedUpdated = normalizeHydratedMessage(message);
      qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId), (old) =>
        replaceCachedMessage(old, messageId, (msg) => ({ ...msg, ...normalizedUpdated })),
      );
      // Switching an interruption's owner can also restore or cut its predecessor.
      qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
      qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
      // A game's inventory follows the telling that is shown, so the chat is read again.
      qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
    },
    onError: (_err, _vars, context) => {
      if (chatId && context?.previous) {
        qc.setQueryData(chatKeys.messages(chatId), context.previous);
      }
    },
  });
}

/** Delete a single swipe while keeping the parent message */
export function useDeleteSwipe(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, index }: { messageId: string; index: number }) =>
      api.delete<SwipeChangeResult>(`/chats/${chatId}/messages/${messageId}/swipes/${index}`),
    onSuccess: (data, { messageId }) => {
      if (!chatId) return;
      refreshSyncedStory(qc, data);
      qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
      qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.swipes(messageId) });
      // Deleting the telling that is shown shows another, and a game's inventory follows it.
      qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
    },
  });
}

/** Keep the selected swipe and delete every alternate from the parent message. */
export function useDeleteOtherSwipes(chatId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ messageId, index }: { messageId: string; index: number }) =>
      api.delete<SwipeChangeResult>(`/chats/${chatId}/messages/${messageId}/swipes/others/${index}`),
    onSuccess: (data, { messageId }) => {
      if (!chatId) return;
      refreshSyncedStory(qc, data);
      qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
      qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.swipes(messageId) });
    },
  });
}

/** Connect two chats bidirectionally (conversation ↔ roleplay) */
export function useConnectChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ chatId, targetChatId }: { chatId: string; targetChatId: string }) =>
      api.post<{ connected: boolean }>(`/chats/${chatId}/connect`, { targetChatId }),
    onSuccess: (_data, { chatId, targetChatId }) => {
      qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.detail(targetChatId) });
      qc.invalidateQueries({ queryKey: chatKeys.list() });
    },
  });
}

/** Disconnect a chat from its linked partner */
export function useDisconnectChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (chatId: string) => api.post<{ disconnected: boolean }>(`/chats/${chatId}/disconnect`, {}),
    onSuccess: (_data, chatId) => {
      qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.list() });
    },
  });
}

/** A capability package that injects some of this chat's lorebooks itself (the Engine's own scan skips them). */
export interface ChatLorebookClaim {
  packageId: string;
  packageName: string;
  lorebookIds: string[];
}

export function useChatLorebookClaims(chatId: string | null | undefined) {
  return useQuery({
    queryKey: chatKeys.lorebookClaims(chatId ?? ""),
    queryFn: async () => (await api.get<{ claims: ChatLorebookClaim[] }>(`/chats/${chatId}/lorebook-claims`)).claims,
    enabled: Boolean(chatId),
    staleTime: 30_000,
  });
}
