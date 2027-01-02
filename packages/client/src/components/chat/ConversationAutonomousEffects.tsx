import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { normalizeGroupChatMode, type Message } from "@marinara-engine/shared";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";
import { playConfiguredNotificationPing } from "../../lib/notification-sound";
import { generateClientId } from "../../lib/utils";
import { useAutonomousMessaging } from "../../hooks/use-autonomous-messaging";
import type { CharacterMap } from "./chat-area.types";
import { useTranslation as useUiTranslation } from "react-i18next";
import { translate } from "../../localization/i18n";

type ConversationAutonomousEffectsProps = {
  chatId: string;
  messages: Message[] | undefined;
  characterMap: CharacterMap;
  chatMeta: Record<string, any>;
};

export function ConversationAutonomousEffects({
  chatId,
  messages,
  characterMap,
  chatMeta,
}: ConversationAutonomousEffectsProps) {
  const { t: localizeUi } = useUiTranslation();
  const roomOwnsActivity = !!chatMeta.multiplayerSetup || !!chatMeta.multiplayer;
  const autonomousEnabled = !roomOwnsActivity && !!chatMeta.autonomousMessages;
  const exchangesEnabled = !roomOwnsActivity && !!chatMeta.characterExchanges;
  // In an Individual group the characters may also answer each other after answering you (#10936). A Grouped reply
  // already holds several speakers.
  const exchangesAfterUser = exchangesEnabled && normalizeGroupChatMode(chatMeta.groupChatMode) === "individual";
  const generating = useChatStore((s) => s.abortControllers.has(chatId));
  const [notification, setNotification] = useState<{ name: string; id: string } | null>(null);
  const notificationTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const handleAutonomousMessage = useCallback(
    (characterId: string) => {
      const charInfo = characterMap.get(characterId);
      const name = charInfo?.name ?? translate("chat.notifications.someone");

      const uiState = useUIStore.getState();
      playConfiguredNotificationPing(uiState.convoNotificationSound, uiState.notificationSoundsOnlyWhenUnfocused);

      if (useChatStore.getState().activeChatId !== chatId) {
        useChatStore.getState().incrementUnread(chatId);
      }

      clearTimeout(notificationTimerRef.current);
      setNotification({ name, id: generateClientId() });
      notificationTimerRef.current = setTimeout(() => setNotification(null), 5000);
    },
    [characterMap, chatId],
  );

  const { recordUserActivity, startExchangeAfterUserTurn } = useAutonomousMessaging(
    chatId,
    autonomousEnabled,
    exchangesEnabled,
    handleAutonomousMessage,
  );

  const prevMsgCountRef = useRef<number | undefined>(undefined);
  // Set by a new message of yours; the answers to it are done when the generation that followed it ends.
  const awaitingAnswersRef = useRef(false);
  const answersStartedRef = useRef(false);
  // The generation answering you: Stop on it starts no chain, even after part of a reply was saved.
  const answersControllerRef = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    prevMsgCountRef.current = undefined;
    awaitingAnswersRef.current = false;
    answersStartedRef.current = false;
  }, [chatId]);

  useEffect(() => {
    if (!messages || roomOwnsActivity) return;
    const count = messages.length;

    // The first hydrated history load is not new activity and must not reset timers.
    if (prevMsgCountRef.current === undefined) {
      prevMsgCountRef.current = count;
      return;
    }

    if (count > prevMsgCountRef.current) {
      const newest = messages[count - 1];
      if (newest?.role === "user") {
        awaitingAnswersRef.current = true;
        answersStartedRef.current = false;
        answersControllerRef.current = undefined;
        recordUserActivity();
      }
    }
    prevMsgCountRef.current = count;
  }, [messages, recordUserActivity, roomOwnsActivity]);

  // Once the generation after your message ends, the last character who answered may get a reply. A turn that ended
  // without an answer (an error, Stop before any text) starts nothing.
  useEffect(() => {
    if (!awaitingAnswersRef.current) return;
    if (generating) {
      answersStartedRef.current = true;
      answersControllerRef.current ??= useChatStore.getState().abortControllers.get(chatId);
      return;
    }
    if (!answersStartedRef.current) return;
    const stopped = answersControllerRef.current?.signal.aborted === true;
    awaitingAnswersRef.current = false;
    answersStartedRef.current = false;
    answersControllerRef.current = undefined;
    const newest = messages?.[messages.length - 1];
    if (exchangesAfterUser && !stopped && newest?.role === "assistant" && newest.characterId) {
      startExchangeAfterUserTurn(newest.characterId);
    }
  }, [chatId, generating, messages, exchangesAfterUser, startExchangeAfterUserTurn]);

  useEffect(() => {
    return () => {
      clearTimeout(notificationTimerRef.current);
    };
  }, []);

  if (!autonomousEnabled && !exchangesEnabled && !notification) {
    return null;
  }

  return (
    <>
      {notification && (
        <div
          key={notification.id}
          className="pointer-events-auto absolute right-4 top-14 z-20 flex animate-slide-in-right items-center gap-2 rounded-lg bg-[var(--primary)] px-3 py-2 text-sm font-medium text-white shadow-lg"
        >
          <span>
            {notification.name} {localizeUi("ui.chat.conversationautonomouseffects.messagedYou")}
          </span>
          <button
            aria-label={localizeUi("ui.chat.conversationautonomouseffects.dismiss")}
            onClick={() => setNotification(null)}
            className="ml-1 rounded p-0.5 transition-colors hover:bg-foreground/20"
          >
            <X size="0.75rem" />
          </button>
        </div>
      )}
    </>
  );
}
