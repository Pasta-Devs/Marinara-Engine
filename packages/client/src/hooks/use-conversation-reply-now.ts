import { useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { api } from "../lib/api-client";
import { toastError } from "../lib/error-text";
import { cancelDelayedReply, useChatStore, type DelayedCharacterInfo } from "../stores/chat.store";
import { useGenerate } from "./use-generate";

/**
 * Reply now for a character, or Reply all without one (#10413): the running reply stops waiting out the presence delay,
 * and the characters still waiting keep their replies. Shared by the presence card and Get reply now's row (#10980).
 */
export function useConversationReplyNow(chatId: string) {
  const { t: localizeUi } = useTranslation();
  const { generate } = useGenerate();
  const activeAbortController = useChatStore((s) => s.abortControllers.get(chatId) ?? null);
  const delayedInfo = useChatStore((s) => s.perChatDelayed.get(chatId) ?? null);
  // The Reply now (a character) or Reply all (null) running for the wait it was pressed in.
  const [replying, setReplying] = useState<{ characterId: string | null; delayed: DelayedCharacterInfo } | null>(null);
  // It lasts until the wait it ended gives way to the reply, or to the next character's wait.
  const activeReply = replying && replying.delayed === delayedInfo ? replying : null;

  const replyNow = async (characterId: string | null) => {
    if (activeReply || !delayedInfo?.characterIds?.length) return;
    if (characterId && !delayedInfo.characterIds.includes(characterId)) return;
    const delayed = delayedInfo;
    const controller = activeAbortController;
    setReplying({ characterId, delayed });
    try {
      const { skipped } = await api.post<{ skipped: boolean }>("/generate/skip-delay", { chatId, characterId });
      if (skipped) return;
      // The server has no reply running for this chat any more: ask for one now, unless that reply stopped and
      // another one took its place while the request ran.
      const now = useChatStore.getState();
      if ((now.abortControllers.get(chatId) ?? null) === controller && now.perChatDelayed.get(chatId) === delayed) {
        await cancelDelayedReply(chatId);
        const produced = await generate({
          chatId,
          connectionId: null,
          ...(characterId && { forCharacterId: characterId }),
          skipPresenceDelay: true,
        });
        if (!produced) toast.info(localizeUi("ui.chat.conversationpresencecard.noReplyWasGenerated"));
      }
    } catch (error) {
      toastError(error, localizeUi("ui.chat.conversationpresencecard.failedToReplyNow"));
    }
    setReplying(null);
  };

  return { activeAbortController, delayedInfo, activeReply, replyNow };
}
