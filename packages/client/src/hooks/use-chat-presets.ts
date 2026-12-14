// React Query: chat settings profiles (legacy hook/route names retain "ChatPreset")
import { useIsMutating, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { LIBRARY_LIST_QUERY_OPTIONS } from "../lib/query-client";
import { advanceStarredProfileDraft } from "../lib/chat-setup-draft";
import { useChatStore } from "../stores/chat.store";
import { api } from "../lib/api-client";
import { CHAT_PRESET_APPLY_MUTATION_KEY, chatPresetApplyFilters } from "../lib/chat-preset-apply";
import { chatPresetKeys } from "../lib/chat-keys";
import { captureChatMetadataVersion, chatKeys, guardServerChatSnapshot, syncCachedChat } from "./use-chats";
import type { Chat, ChatMode, ChatPreset, ChatPresetSettings } from "@marinara-engine/shared";

export function useChatPresets(mode?: ChatMode | null, options?: { enabled?: boolean }) {
  return useQuery({
    enabled: options?.enabled ?? true,
    queryKey: chatPresetKeys.list(mode ?? null),
    queryFn: () => api.get<ChatPreset[]>(mode ? `/chat-presets?mode=${encodeURIComponent(mode)}` : "/chat-presets"),
    ...LIBRARY_LIST_QUERY_OPTIONS,
  });
}

/** Saved secrets come back masked; naming the source chat lets the server keep that chat's values. */
function fromChatQuery(fromChatId: string | null | undefined) {
  return fromChatId ? `?fromChatId=${encodeURIComponent(fromChatId)}` : "";
}

export function useCreateChatPreset() {
  const qc = useQueryClient();
  return useMutation({
    // fromChatId: the chat the settings were copied from, whose saved DeepL key and webhook (sent as masks) to keep.
    mutationFn: ({
      fromChatId,
      ...data
    }: {
      name: string;
      mode: ChatMode;
      settings: ChatPresetSettings;
      fromChatId?: string | null;
    }) => api.post<ChatPreset>(`/chat-presets${fromChatQuery(fromChatId)}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: chatPresetKeys.all }),
  });
}

export function useUpdateChatPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: { id: string; name?: string; settings?: ChatPresetSettings }) =>
      api.patch<ChatPreset>(`/chat-presets/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: chatPresetKeys.all }),
  });
}

export function useSaveChatPresetSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      settings,
      fromChatId,
    }: {
      id: string;
      settings: ChatPresetSettings;
      fromChatId?: string | null;
    }) => api.put<ChatPreset>(`/chat-presets/${id}/settings${fromChatQuery(fromChatId)}`, settings),
    onSuccess: () => qc.invalidateQueries({ queryKey: chatPresetKeys.all }),
  });
}

export function useDuplicateChatPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name?: string }) =>
      api.post<ChatPreset>(`/chat-presets/${id}/duplicate`, { name }),
    onSuccess: () => qc.invalidateQueries({ queryKey: chatPresetKeys.all }),
  });
}

export function useSetActiveChatPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<ChatPreset>(`/chat-presets/${id}/set-active`),
    onSuccess: () => qc.invalidateQueries({ queryKey: chatPresetKeys.all }),
  });
}

export function useDeleteChatPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<void>(`/chat-presets/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: chatPresetKeys.all }),
  });
}

export function useImportChatPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (envelope: unknown) => api.post<ChatPreset>("/chat-presets/import", envelope),
    onSuccess: () => qc.invalidateQueries({ queryKey: chatPresetKeys.all }),
  });
}

/** Apply a settings profile to an existing chat. */
export function useApplyChatPreset() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: CHAT_PRESET_APPLY_MUTATION_KEY,
    mutationFn: ({
      presetId,
      chatId,
      connectionId,
      keepPersona,
      keepModel,
      keepPromptPreset,
    }: {
      presetId: string;
      chatId: string;
      connectionId?: string | null;
      /** The user picked a persona for this chat, so it stays instead of the profile's. */
      keepPersona?: boolean;
      /** The chat keeps its own Model and prompt preset (bulk apply from the chats list). */
      keepModel?: boolean;
      keepPromptPreset?: boolean;
      initialSetupProfile?: ChatPreset;
    }) =>
      api.post<Chat>(`/chat-presets/${presetId}/apply/${chatId}`, {
        ...(connectionId !== undefined && { connectionId }),
        ...(keepPersona && { keepPersona }),
        ...(keepModel && { keepModel }),
        ...(keepPromptPreset && { keepPromptPreset }),
      }),
    onMutate: ({ chatId }) => ({ metadataVersion: captureChatMetadataVersion(chatId) }),
    onSuccess: (data, variables, context) => {
      const draft = useChatStore.getState().pendingNewChatSetups[variables.chatId];
      if (data && variables.initialSetupProfile && draft?.id === variables.chatId) {
        useChatStore
          .getState()
          .setPendingNewChatSetup(
            advanceStarredProfileDraft(draft, data, variables.initialSetupProfile, variables.connectionId),
          );
      }
      if (data) syncCachedChat(qc, guardServerChatSnapshot(qc, data, context?.metadataVersion ?? 0));
      qc.invalidateQueries({ queryKey: chatKeys.detail(variables.chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      qc.invalidateQueries({ queryKey: [...chatKeys.all, "group"] });
      // A profile persona keeps earlier messages under their persona and can add a "now playing as" turn.
      qc.invalidateQueries({ queryKey: chatKeys.messages(variables.chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.messageCount(variables.chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.messagePeek(variables.chatId) });
    },
  });
}

/** True while a profile is being applied to this chat, as when a new chat starts from the starred profile. */
export function useIsApplyingChatPreset(chatId: string) {
  return useIsMutating(chatPresetApplyFilters(chatId)) > 0;
}

/** After saving a profile, update the chat settings of the other chats that use it. */
export function useApplyChatPresetToFollowers() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ presetId, exceptChatId }: { presetId: string; exceptChatId: string }) =>
      api.post<{ updated: number; chatIds: string[]; failed: number }>(`/chat-presets/${presetId}/apply-to-followers`, {
        exceptChatId,
      }),
    onSuccess: ({ chatIds }) => {
      for (const chatId of chatIds) qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
      qc.invalidateQueries({ queryKey: chatKeys.list() });
      qc.invalidateQueries({ queryKey: [...chatKeys.all, "group"] });
    },
  });
}
