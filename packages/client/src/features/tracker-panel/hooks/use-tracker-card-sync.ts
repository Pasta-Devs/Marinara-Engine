import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { GameState } from "@marinara-engine/shared";
import { agentKeys } from "../../../hooks/use-agents";
import { flushGameStatePatch } from "../../../hooks/use-game-state-patcher";
import { api } from "../../../lib/api-client";
import { useAgentStore } from "../../../stores/agent.store";
import { useChatStore } from "../../../stores/chat.store";
import { useGameStateStore } from "../../../stores/game-state.store";
import { useShownTrackers } from "./use-shown-trackers";

/** Names the message lists before it cuts the rest off. */
const LISTED_NAMES = 8;

const listNames = (names: string[]) =>
  `${names.slice(0, LISTED_NAMES).join(", ")}${names.length > LISTED_NAMES ? ", …" : ""}`;

/**
 * "Sync from card" (#11941): brings the bars and custom fields of the chat's cards into its trackers. `null` for a chat
 * without a tracker that reads them. The server does the work; this shows its result. `run` says whether it worked.
 */
export function useTrackerCardSync(chatId: string | null) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const { shownTrackerTypes } = useShownTrackers(chatId);
  const refreshing = useGameStateStore((s) => s.isRefreshing);
  const processing = useAgentStore((s) => !!chatId && s.processingChatIds.includes(chatId));
  const streaming = useChatStore((s) => s.isStreaming && s.streamingChatId === chatId);

  const run = useCallback(async () => {
    if (!chatId) return false;
    const { setRefreshingChat, clearRefreshingChat } = useGameStateStore.getState();
    try {
      // An edit made meanwhile would save the lists from before the sync, so the trackers wait like during a rerun.
      setRefreshingChat(chatId);
      await flushGameStatePatch(chatId);
      const { added, updated } = await api.post<{ added: string[]; updated: string[] }>(
        `/chats/${chatId}/game-state/sync-from-cards`,
      );
      // Also when nothing changed: an earlier try may have saved the sync and failed to load it.
      const saved = await api.get<GameState | null>(`/chats/${chatId}/game-state`);
      if (useChatStore.getState().activeChatId === chatId) useGameStateStore.getState().setGameState(saved);
      void qc.invalidateQueries({ queryKey: agentKeys.suiteGameState(chatId) });
      const parts = [
        ...(added.length > 0 ? [t("ui.trackerPanel.cardSync.added", { names: listNames(added) })] : []),
        ...(updated.length > 0 ? [t("ui.trackerPanel.cardSync.updated", { names: listNames(updated) })] : []),
      ];
      toast.success(parts.join(" ") || t("ui.trackerPanel.cardSync.upToDate"));
      return true;
    } catch {
      toast.error(t("ui.trackerPanel.cardSync.failed"));
      return false;
    } finally {
      clearRefreshingChat(chatId);
    }
  }, [chatId, qc, t]);

  if (!shownTrackerTypes.has("persona-stats") && !shownTrackerTypes.has("character-tracker")) return null;
  return { run, busy: refreshing || processing || streaming };
}
