import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink, Theater } from "lucide-react";
import { getConversationSentInfluences } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { openChatAtMessage } from "../../lib/chat-insights";
import { useChats } from "../../hooks/use-chats";

/**
 * Something that crossed a Roleplay ↔ Conversation link, shown where it belongs (#10825): a DM the narrator sent
 * (Text from Raven), what a Conversation reply passed on (Passed to <roleplay>), and what a Roleplay reply used
 * (From your texts with Raven). Laid out like the whisper card, clamped like #10821's From <roleplay> card. Open chat
 * goes to the other chat while it still exists; the card stays as a record when it doesn't.
 */
export function LinkedChatCard({
  icon,
  title,
  text,
  lines,
  chatId,
  kind,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  /** How many lines show before Show all. */
  lines: 2 | 4;
  /** The chat Open chat goes to. */
  chatId: string | null;
  kind: "dm" | "passed-to" | "from-texts";
}) {
  const { t } = useTranslation();
  const { data: chats } = useChats();
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);
  const textRef = useRef<HTMLSpanElement>(null);
  const canOpen = !!chatId && !!chats?.some((chat) => chat.id === chatId);

  useLayoutEffect(() => {
    const element = textRef.current;
    if (!element || expanded) return;
    const measure = () => setClamped(element.scrollHeight > element.clientHeight + 1);
    measure();
    // A rotated phone or a resized window can clamp text that fit before, or the reverse.
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, expanded]);

  return (
    <span
      className="my-3 block min-w-0 max-w-full rounded-lg border border-[var(--primary)]/25 bg-[var(--card)] px-4 py-3 text-[var(--foreground)] whitespace-normal [text-shadow:none] [-webkit-text-stroke:0px]"
      data-linked-chat-card={kind}
      data-no-message-quick-edit
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex min-w-0 items-center gap-2 text-xs font-medium text-[var(--muted-foreground)]">
          {icon}
          <span className="break-words">{title}</span>
        </span>
        {canOpen && (
          <button
            type="button"
            className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-[var(--primary)] hover:bg-[var(--primary)]/10 focus-visible:outline focus-visible:outline-[var(--primary)]"
            onClick={(event) => {
              event.stopPropagation();
              if (chatId) openChatAtMessage(chatId);
            }}
          >
            <ExternalLink size="0.875rem" aria-hidden />
            <span>{t("roleplay.linkedChat.openChat")}</span>
          </button>
        )}
      </span>
      <span
        ref={textRef}
        className={cn(
          "mt-2 block whitespace-pre-wrap break-words text-sm leading-relaxed",
          !expanded && (lines === 2 ? "line-clamp-2" : "line-clamp-4"),
        )}
      >
        {text}
      </span>
      {(clamped || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={(event) => {
            event.stopPropagation();
            setExpanded((value) => !value);
          }}
          className="mt-1 inline-flex items-center text-xs font-medium text-[var(--primary)] hover:underline pointer-coarse:min-h-11"
        >
          {t(expanded ? "roleplay.linkedChat.showLess" : "roleplay.linkedChat.showAll")}
        </button>
      )}
    </span>
  );
}

/** What a Conversation message passed on to its linked Roleplay with <influence> (#10825). */
export function ConversationPassedToCards({ extra }: { extra: Record<string, unknown> }) {
  const { t } = useTranslation();
  const sent = getConversationSentInfluences(extra);
  if (sent.length === 0) return null;
  return (
    <span className="block px-3">
      {sent.map((influence) => (
        <LinkedChatCard
          key={influence.influenceId}
          kind="passed-to"
          icon={<Theater size="0.875rem" className="shrink-0" aria-hidden />}
          title={
            influence.targetChatName
              ? t("roleplay.linkedChat.passedTo", { name: influence.targetChatName })
              : t("roleplay.linkedChat.passedToRoleplay")
          }
          text={influence.content}
          lines={2}
          chatId={influence.targetChatId}
        />
      ))}
    </span>
  );
}
