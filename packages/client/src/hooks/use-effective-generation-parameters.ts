import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api-client";
import { useChatStore } from "../stores/chat.store";
import { useConnection } from "./use-connections";
import { usePresetFull } from "./use-presets";

export type EffectiveGenerationParameters = Record<string, { value: unknown; source: string; enabled: boolean }>;

/**
 * `applyChatModel`: read the settings for the model the open chat runs, so a model it only tries on this Connection
 * shows the plain settings it is sent with (Chat settings). Off on the model page, which shows the saved Model.
 * `scope`: "connection" (the model page) reads the Model's own settings, never the open chat's (QC panel 4, #4).
 */
export function useEffectiveGenerationParameters(
  connectionId: string | null,
  enabled = true,
  applyChatModel = false,
  scope: "chat" | "connection" = "chat",
) {
  const canPreview = enabled && !!connectionId && connectionId !== "random" && connectionId !== "__local_sidecar__";
  const activeChat = useChatStore((state) => state.activeChat);
  const chat = scope === "chat" ? activeChat : null;
  const { data: connection } = useConnection(canPreview ? connectionId : null);
  const presetId = (chat?.mode === "roleplay" ? connection?.promptPresetId : null) || chat?.promptPresetId || null;
  const { data: preset } = usePresetFull(canPreview && typeof presetId === "string" ? presetId : null);
  const query = useQuery({
    queryKey: [
      "effective-generation-parameters",
      connectionId,
      presetId,
      chat?.id,
      chat?.metadata,
      chat?.mode,
      applyChatModel,
      scope,
      connection?.updatedAt,
      preset?.preset.updatedAt,
    ],
    enabled: canPreview,
    queryFn: () =>
      api.post<{
        chatName: string | null;
        inheritedParameters: Record<string, unknown>;
        parameters: EffectiveGenerationParameters;
      }>("/generate/parameters", {
        connectionId,
        ...(chat?.id ? { chatId: chat.id } : {}),
        ...(applyChatModel ? { applyChatModel: true } : {}),
      }),
    staleTime: 0,
    // A change to the chat's own settings asks again: the fields keep showing (and stay usable) meanwhile, so Tab
    // from a value just typed reaches the next field (QC panel 4, p4-15: the whole set went disabled and dropped the
    // focus). Another connection or chat waits for its own.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[1] === connectionId && previousQuery?.queryKey[3] === chat?.id ? previous : undefined,
  });
  return { ...query, canPreview };
}
