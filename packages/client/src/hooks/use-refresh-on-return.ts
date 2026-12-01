import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useChatStore } from "../stores/chat.store";
import { chatKeys } from "./use-chats";
import { themeKeys } from "./use-themes";

/** Coming back to the front more often than this asks the server again only once. */
const RETURN_REFRESH_GAP_MS = 3_000;
/**
 * The messages come again only after this long away: a long chat refetches every loaded page, which is heavy and can
 * move the transcript under the reader, so a quick look at another window keeps them.
 */
const MESSAGES_REFRESH_AWAY_MS = 20_000;

/**
 * What another device changed reaches this window without a reload (QC panel 2, p5-20: a background, a reply or a
 * theme set on the iPad only showed on the open desktop after a full reload). There is no push channel, so the open
 * chat (its settings and messages) and the themes are asked for again when the window comes back to the front, and
 * the open chat's settings again when a tab switches to it. The chat list already refreshes on focus (`useChats`).
 * Nothing is asked while this window is writing a reply or saving a change, so a refresh never undoes one.
 */
export function useRefreshOnReturn() {
  const qc = useQueryClient();
  useEffect(() => {
    const busy = (chatId: string) => {
      const state = useChatStore.getState();
      return (
        qc.isMutating() > 0 ||
        state.abortControllers.has(chatId) ||
        (state.isStreaming && state.streamingChatId === chatId)
      );
    };
    const refreshOpenChat = (withMessages: boolean) => {
      const chatId = useChatStore.getState().activeChatId;
      if (!chatId || busy(chatId)) return;
      void qc.invalidateQueries({ queryKey: chatKeys.detail(chatId), exact: true });
      if (withMessages) void qc.invalidateQueries({ queryKey: chatKeys.messages(chatId), exact: true });
    };

    let lastReturn = 0;
    let leftAt = 0;
    const onLeave = () => {
      if (!leftAt) leftAt = Date.now();
    };
    const onReturn = () => {
      if (document.visibilityState !== "visible") {
        onLeave();
        return;
      }
      const now = Date.now();
      const awayLong = leftAt > 0 && now - leftAt >= MESSAGES_REFRESH_AWAY_MS;
      leftAt = 0;
      if (now - lastReturn < RETURN_REFRESH_GAP_MS) return;
      lastReturn = now;
      refreshOpenChat(awayLong);
      void qc.invalidateQueries({ queryKey: themeKeys.list() });
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    window.addEventListener("blur", onLeave);

    // A tab switch shows a chat that may have been changed elsewhere since it was cached (its messages refetch when
    // its view mounts; its settings, such as the background, were kept for a minute).
    const unsubscribe = useChatStore.subscribe((state, prev) => {
      if (state.activeChatId && state.activeChatId !== prev.activeChatId) refreshOpenChat(false);
    });
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("blur", onLeave);
      unsubscribe();
    };
  }, [qc]);
}
