import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  TRANSLATOR_DEFAULTS_SETTINGS_KEY,
  normalizeTranslatorSettings,
  type AppSettingsResponse,
  type Chat,
} from "@marinara-engine/shared";
import { api } from "../lib/api-client";
import { LIBRARY_LIST_QUERY_OPTIONS } from "../lib/query-client";
import { waitForPendingChatMetadataSaves } from "../lib/chat-metadata-save-barrier";

const queryKey = ["app-settings", TRANSLATOR_DEFAULTS_SETTINGS_KEY] as const;
const path = `/app-settings/${TRANSLATOR_DEFAULTS_SETTINGS_KEY}`;

/** `enabled`: false while nothing on screen shows it (Chat settings' Translation section not rendered yet). */
export function useTranslatorDefaults(enabled = true) {
  return useQuery({
    queryKey,
    queryFn: async () => Boolean((await api.get<AppSettingsResponse>(path)).value),
    // Saving sets it here, so it only needs a refetch for a save made on another device.
    ...LIBRARY_LIST_QUERY_OPTIONS,
    enabled,
  });
}

/** Save the latest persisted translator choices; null forgets only the new-chat defaults. */
export function useSaveTranslatorDefaults() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (chatId: string | null) => {
      let value = "";
      if (chatId) {
        await waitForPendingChatMetadataSaves(chatId);
        const chat = await api.get<Chat>(`/chats/${chatId}`);
        value = JSON.stringify(normalizeTranslatorSettings(chat.metadata));
      }
      // A saved DeepL key reads back as a mask; the server takes the real one from this chat.
      await api.put(chatId ? `${path}?fromChatId=${encodeURIComponent(chatId)}` : path, { value });
      return Boolean(value);
    },
    onSuccess: (saved) => qc.setQueryData(queryKey, saved),
  });
}
