import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { ExternalLink, Smartphone, Theater, Trash2 } from "lucide-react";
import { getConversationSentInfluences } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { openChatAtMessage } from "../../lib/chat-insights";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { useChat, useDeleteChatInfluence } from "../../hooks/use-chats";

/** Measures whether clamped text is cut off, again when the width changes (a rotated phone, a resized window). */
function useClamped(text: string, expanded: boolean) {
  const [clamped, setClamped] = useState(false);
  const ref = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || expanded) return;
    const measure = () => setClamped(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [text, expanded]);
  return { ref, clamped };
}

function OpenChatButton({ chatId }: { chatId: string | null }) {
  const { t } = useTranslation();
  const { data: chat } = useChat(chatId);
  if (!chatId || !chat) return null;
  return (
    <button
      type="button"
      className="flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-2 text-sm text-[var(--primary)] hover:bg-[var(--primary)]/10 focus-visible:outline focus-visible:outline-[var(--primary)]"
      onClick={(event) => {
        event.stopPropagation();
        openChatAtMessage(chatId);
      }}
    >
      <ExternalLink size="0.875rem" aria-hidden />
      <span>{t("roleplay.linkedChat.openChat")}</span>
    </button>
  );
}

function ShowAllButton({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-expanded={expanded}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className="mt-1 inline-flex items-center text-xs font-medium text-[var(--primary)] hover:underline pointer-coarse:min-h-11"
    >
      {t(expanded ? "roleplay.linkedChat.showLess" : "roleplay.linkedChat.showAll")}
    </button>
  );
}

/**
 * A DM the narrator sent, inside the Roleplay reply where it was written (#10825): laid out like the whisper card,
 * four lines, then Show all. Open chat goes to the Conversation while it still exists.
 */
export function LinkedChatCard({
  icon,
  title,
  text,
  chatId,
  kind,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  /** The chat Open chat goes to. */
  chatId: string | null;
  kind: "dm";
}) {
  const [expanded, setExpanded] = useState(false);
  const { ref, clamped } = useClamped(text, expanded);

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
        <OpenChatButton chatId={chatId} />
      </span>
      <span
        ref={ref as Ref<HTMLSpanElement>}
        className={cn(
          "mt-2 block whitespace-pre-wrap break-words text-sm leading-relaxed",
          !expanded && "line-clamp-4",
        )}
      >
        {text}
      </span>
      {(clamped || expanded) && <ShowAllButton expanded={expanded} onToggle={() => setExpanded((value) => !value)} />}
    </span>
  );
}

/**
 * The slim card for a note that crossed the link (#10820, #10825): From <roleplay> in the Conversation, Passed to
 * <roleplay> under a Conversation reply, From your texts with Raven and Texts with Raven in the Roleplay. Two lines, then Show all.
 */
export function LinkedChatNote({
  icon,
  title,
  text,
  chatId,
  kind,
  leading,
  trailing,
  onOpenPhone,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  chatId: string | null;
  kind:
    | "from-roleplay"
    | "passed-to"
    | "from-texts"
    | "you-texted"
    | "texted-back"
    | "texted-from-roleplay"
    | "chat-texts"
    | "reply-now";
  /** Before the icon, such as the multi-select checkbox. */
  leading?: ReactNode;
  /** Trailing action placed beside Open chat in the header row (e.g. delete). */
  trailing?: ReactNode;
  onOpenPhone?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { ref, clamped } = useClamped(text, expanded);
  const { t } = useTranslation();
  return (
    <div
      className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/90 px-4 py-3 text-left shadow-sm"
      data-linked-chat-card={kind}
      data-no-message-quick-edit
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {leading}
      {icon}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 break-words pt-0.5 text-sm font-semibold text-[var(--foreground)]">{title}</div>
          <div className="-my-2 -mr-2 flex shrink-0 items-center">
            <OpenChatButton chatId={chatId} />
            {trailing}
          </div>
        </div>
        {onOpenPhone ? (
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={(event) => {
              event.stopPropagation();
              onOpenPhone();
            }}
            className="flex min-h-11 w-full flex-col gap-1 rounded-lg text-start focus-visible:outline focus-visible:outline-[var(--primary)]"
          >
            <span
              ref={ref as Ref<HTMLSpanElement>}
              className={cn(
                "w-full whitespace-pre-wrap text-xs text-[var(--marinara-chat-chrome-panel-muted)] [overflow-wrap:anywhere]",
                !expanded && "line-clamp-2",
              )}
            >
              {text}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--foreground)]">
              <Smartphone size="0.875rem" aria-hidden />
              {t("roleplay.phone.open")}
            </span>
          </button>
        ) : (
          <p
            ref={ref as Ref<HTMLParagraphElement>}
            className={cn(
              "whitespace-pre-wrap break-words text-xs text-[var(--marinara-chat-chrome-panel-muted)]",
              !expanded && "line-clamp-2",
            )}
          >
            {text}
          </p>
        )}
        {(clamped || expanded) && <ShowAllButton expanded={expanded} onToggle={() => setExpanded((value) => !value)} />}
      </div>
    </div>
  );
}

/** Above a text sent from a Roleplay with /dm: a quick way back to the story, however the story was quoted. */
export function TextedFromRoleplayCard({ sourceChatId }: { sourceChatId: string }) {
  const { t } = useTranslation();
  const name = useChat(sourceChatId).data?.name?.trim();
  return (
    <div className="flex justify-center px-4 py-2">
      <div className="w-full max-w-xl">
        <LinkedChatNote
          kind="texted-from-roleplay"
          icon={<Theater size="1.25rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" aria-hidden />}
          title={name ? t("roleplay.linkedChat.textedFrom", { name }) : t("roleplay.linkedChat.textedFromRoleplay")}
          text=""
          chatId={sourceChatId}
        />
      </div>
    </div>
  );
}

/** What a Conversation message passed on to its linked Roleplay with <influence> (#10825, #10870). */
export function ConversationPassedToCards({
  chatId,
  messageId,
  extra,
}: {
  chatId: string;
  messageId: string;
  extra: Record<string, unknown>;
}) {
  const { t } = useTranslation();
  const deleteInfluence = useDeleteChatInfluence(chatId);
  const sent = getConversationSentInfluences(extra);
  if (sent.length === 0) return null;

  const handleDelete = async (influenceId: string) => {
    const ok = await showConfirmDialog({
      title: t("roleplay.linkedChat.deleteInfluenceConfirm"),
      message: t("roleplay.linkedChat.deleteInfluenceDescription"),
      confirmLabel: t("roleplay.linkedChat.deleteInfluence"),
      tone: "destructive",
    });
    if (ok) deleteInfluence.mutate({ influenceId, sourceMessageId: messageId });
  };

  return (
    <div className="flex flex-col items-center gap-2 px-4 py-2">
      {sent.map((influence) => (
        <div key={influence.influenceId} className="w-full max-w-xl">
          <LinkedChatNote
            kind="passed-to"
            icon={<Theater size="1.25rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" aria-hidden />}
            title={
              influence.targetChatName
                ? t("roleplay.linkedChat.passedTo", { name: influence.targetChatName })
                : t("roleplay.linkedChat.passedToRoleplay")
            }
            text={influence.content}
            chatId={influence.targetChatId}
            trailing={
              <button
                type="button"
                disabled={deleteInfluence.isPending}
                onClick={(event) => {
                  event.stopPropagation();
                  void handleDelete(influence.influenceId);
                }}
                className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--marinara-app-accent-static)]/15 hover:text-[var(--marinara-app-accent-static)] focus-visible:outline focus-visible:outline-[var(--primary)] disabled:opacity-40"
                title={t("roleplay.linkedChat.deletePassedTo")}
                aria-label={t("roleplay.linkedChat.deletePassedTo")}
              >
                <Trash2 size="0.875rem" aria-hidden />
              </button>
            }
          />
        </div>
      ))}
    </div>
  );
}
