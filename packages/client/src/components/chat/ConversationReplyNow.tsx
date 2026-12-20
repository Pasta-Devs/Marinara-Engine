import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Clock, Moon, Reply } from "lucide-react";
import { toast } from "sonner";
import {
  getActiveStatusOverride,
  getCurrentStatus,
  getScheduledOfflineEnd,
  toConversationScheduleWallClockDate,
  type Message,
} from "@marinara-engine/shared";
import { useConversationStatuses, type ConversationStatusEntry } from "../../hooks/use-chats";
import { useGenerate } from "../../hooks/use-generate";
import { parseMessageExtraRecord } from "../../lib/chat-message-extra";
import { conversationScheduleTimeZone, formatScheduleClock } from "../../lib/conversation-presence-status";
import type { CharacterMap } from "./chat-area.types";
import { LinkedChatNote } from "./LinkedChatCard";

/**
 * What holds a reply back, as a card under the transcript, with Get reply now where the linked-chat cards have
 * Open chat (#10980). Same card as "Texted from <roleplay>" (`LinkedChatNote`).
 */
export function ConversationReplyNowRow({
  title,
  detail = "",
  waiting,
  pending,
  onReplyNow,
}: {
  title: string;
  detail?: string;
  /** Busy or away (the reply is waiting), rather than offline. */
  waiting?: boolean;
  pending: boolean;
  onReplyNow: () => void;
}) {
  const { t: localizeUi } = useTranslation();
  const icon: ReactNode = waiting ? (
    <Clock size="1.25rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" aria-hidden />
  ) : (
    <Moon size="1.25rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" aria-hidden />
  );
  return (
    <div className="flex justify-center px-4 py-2" data-conversation-reply-now>
      <div className="w-full max-w-xl">
        <LinkedChatNote
          kind="reply-now"
          icon={icon}
          title={title}
          text={detail}
          chatId={null}
          trailing={
            <button
              type="button"
              disabled={pending}
              onClick={onReplyNow}
              className="flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2 text-sm text-[var(--primary)] hover:bg-[var(--primary)]/10 focus-visible:outline focus-visible:outline-[var(--primary)] disabled:cursor-wait disabled:opacity-60"
            >
              <Reply size="0.875rem" aria-hidden />
              <span>
                {pending
                  ? localizeUi("ui.chat.conversationreplynow.gettingReply")
                  : localizeUi("ui.chat.conversationreplynow.getReplyNow")}
              </span>
            </button>
          }
        />
      </div>
    </div>
  );
}

/**
 * Under your last message when the characters it was sent to were offline and left it unanswered: who, why, when
 * they're back, and Get reply now, which asks for a reply despite the schedule (#10980). The server marks the message,
 * so the row stays after a reload until a reply comes.
 */
export function ConversationOfflineReplyRow({
  chatId,
  chatMeta,
  characterMap,
  message,
}: {
  chatId: string;
  chatMeta: Record<string, any>;
  characterMap: CharacterMap;
  message: Message;
}) {
  const { t: localizeUi, i18n } = useTranslation();
  const { generate } = useGenerate();
  const [pending, setPending] = useState(false);
  const marked = parseMessageExtraRecord(message.extra).presenceUnanswered;
  const characterIds = (Array.isArray(marked) ? marked : []).filter(
    (id): id is string => typeof id === "string" && characterMap.has(id),
  );
  const statuses = useConversationStatuses(chatId, characterIds.length > 0).data?.statuses;
  if (characterIds.length === 0) return null;

  const nameOf = (id: string) => {
    const character = characterMap.get(id);
    return (
      character?.convoDisplayName?.trim() ||
      character?.name ||
      localizeUi("ui.chat.conversationreplynow.unnamedCharacter")
    );
  };
  // The mark says who was offline then; the live status says what to show now.
  const stillOffline = characterIds.filter((id) => (statuses?.[id]?.status ?? "offline") === "offline");
  const autonomous = chatMeta.autonomousMessages === true;
  let title: string;
  const parts: string[] = [];
  if (characterIds.length === 1) {
    const id = characterIds[0]!;
    const entry = statuses?.[id];
    if (stillOffline.length) {
      title = localizeUi("ui.chat.conversationreplynow.isOffline", { name: nameOf(id) });
      if (entry?.activity) parts.push(entry.activity);
      const backAround = offlineEnd(entry, chatMeta, i18n.resolvedLanguage ?? i18n.language);
      if (backAround) parts.push(localizeUi("ui.chat.conversationreplynow.backAround", { time: backAround }));
    } else {
      title = localizeUi("ui.chat.conversationreplynow.hasNotReplied", { name: nameOf(id) });
    }
  } else if (stillOffline.length) {
    title = localizeUi("ui.chat.conversationreplynow.areOffline", { names: stillOffline.map(nameOf).join(", ") });
  } else {
    title = localizeUi("ui.chat.conversationreplynow.haveNotReplied", { names: characterIds.map(nameOf).join(", ") });
  }
  // Only autonomous messages answer an offline character later on their own; without them, promise nothing.
  if (autonomous && stillOffline.length) parts.push(localizeUi("ui.chat.conversationreplynow.replyWhenBack"));

  const replyNow = async () => {
    setPending(true);
    try {
      // One marked character is targeted alone; several are named, so the reply goes to the ones the turn asked.
      const produced = await generate({
        chatId,
        connectionId: null,
        presenceBypass: "reply-now",
        ...(characterIds.length === 1
          ? { forCharacterId: characterIds[0] }
          : { mentionedCharacterNames: characterIds.map((id) => characterMap.get(id)?.name ?? "").filter(Boolean) }),
      });
      if (!produced) toast.info(localizeUi("ui.chat.conversationpresencecard.noReplyWasGenerated"));
    } finally {
      setPending(false);
    }
  };

  return (
    <ConversationReplyNowRow
      title={title}
      detail={parts.join(" · ")}
      pending={pending}
      onReplyNow={() => void replyNow()}
    />
  );
}

/**
 * When a character's current Offline ends: a status set by hand when it expires, unless the schedule is Offline then
 * too; a schedule at its stretch's end.
 */
function offlineEnd(
  entry: ConversationStatusEntry | undefined,
  chatMeta: Record<string, any>,
  locale: string,
): string | null {
  if (!entry) return null;
  const timeZone = conversationScheduleTimeZone(chatMeta);
  const scheduleEnd = (at: Date) => {
    if (!entry.schedule) return null;
    const end = getScheduledOfflineEnd(entry.schedule, toConversationScheduleWallClockDate(at, timeZone));
    return end ? formatScheduleClock(end, locale) : null;
  };
  const now = new Date();
  const override = getActiveStatusOverride(entry.override, now);
  if (!override) return scheduleEnd(now);
  const expiresAt = override.expiresAt ? new Date(override.expiresAt) : null;
  if (!expiresAt || !Number.isFinite(expiresAt.getTime())) return null;
  // The override hands back to the schedule; if that is Offline too, they're back when it ends.
  if (
    entry.schedule &&
    getCurrentStatus(entry.schedule, toConversationScheduleWallClockDate(expiresAt, timeZone)).status === "offline"
  )
    return scheduleEnd(expiresAt);
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(expiresAt);
}
