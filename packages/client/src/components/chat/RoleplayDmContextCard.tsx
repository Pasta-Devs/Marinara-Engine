import type { MouseEvent, ReactNode, Ref } from "react";
import { Theater, Trash2 } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { useOpenStoryPhone } from "./StoryPhoneScope";
import { LinkedChatNote } from "./LinkedChatCard";
import {
  MESSAGE_SELECTION_CHECKBOX_CLASS,
  MESSAGE_SELECTION_CHECKBOX_SELECTED_CLASS,
} from "./message-selection-styles";

/**
 * A row that shows what crossed a Roleplay ↔ Conversation link where it happened: in the DM Conversation, the
 * Roleplay message a character's DM answered (#10820); in the Roleplay, what the Conversation passed on (#10825).
 * Laid out like the call-event card in ConversationMessage, with Open chat to the other chat.
 */
export function RoleplayDmContextCard({
  sourceChatName,
  title,
  icon,
  openChatId,
  kind = "from-roleplay",
  text,
  messageId,
  messageRef,
  className,
  showActions,
  onClick,
  onDelete,
  selection,
}: {
  sourceChatName: string | null;
  /** Overrides the "From <roleplay>" title. */
  title?: string;
  icon?: ReactNode;
  /** The other chat, for Open chat; the card stays without the button once that chat is gone. */
  openChatId?: string | null;
  kind?: "from-roleplay" | "from-texts" | "you-texted" | "texted-back" | "chat-texts";
  text: string;
  messageId: string;
  messageRef?: Ref<HTMLDivElement>;
  className?: string;
  showActions: boolean;
  onClick?: (event: MouseEvent<HTMLDivElement>) => void;
  onDelete?: () => void;
  /** Multi-select: the same keyboard checkbox as a message bubble. */
  selection?: { selected: boolean; onToggle: () => void };
}) {
  const { t: localizeUi } = useUiTranslation();

  const openPhone = useOpenStoryPhone();
  const fallbackTitle = sourceChatName?.trim()
    ? localizeUi("ui.chat.conversationmessage.roleplayDmContextFrom", { name: sourceChatName.trim() })
    : localizeUi("ui.chat.conversationmessage.roleplayDmContextFromRoleplay");

  return (
    <div
      ref={messageRef}
      data-message-id={messageId}
      className={cn("group flex justify-center px-4 py-2", className)}
      onClick={onClick}
    >
      <div className="relative w-full max-w-xl">
        {onDelete && (
          <button
            onClick={(event) => {
              event.stopPropagation();
              onDelete();
            }}
            className={cn(
              "absolute -right-1 -top-1 z-10 rounded-md p-1 text-[var(--muted-foreground)]/30 opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] group-hover:opacity-100",
              showActions && "opacity-100",
            )}
            title={localizeUi("lorebook.editor.batch.delete")}
          >
            <Trash2 size="0.75rem" />
          </button>
        )}
        <LinkedChatNote
          kind={kind}
          onOpenPhone={
            !selection && openPhone && (kind === "you-texted" || kind === "texted-back")
              ? () => openPhone(messageId)
              : undefined
          }
          icon={icon ?? <Theater size="1.25rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" />}
          title={title ?? fallbackTitle}
          text={text}
          chatId={openChatId ?? null}
          leading={
            selection && (
              <button
                type="button"
                role="checkbox"
                aria-checked={selection.selected}
                aria-label={
                  selection.selected
                    ? localizeUi("ui.chat.chatmessage.deselectMessage")
                    : localizeUi("ui.chat.chatmessage.selectMessage")
                }
                onClick={(event) => {
                  event.stopPropagation();
                  selection.onToggle();
                }}
                onKeyDown={(event) => {
                  if (event.key === " " || event.key === "Enter") {
                    event.preventDefault();
                    selection.onToggle();
                  }
                }}
                className={cn(
                  MESSAGE_SELECTION_CHECKBOX_CLASS,
                  "flex shrink-0 items-center justify-center",
                  selection.selected && MESSAGE_SELECTION_CHECKBOX_SELECTED_CLASS,
                )}
              >
                {selection.selected && (
                  <span className="text-xs font-bold text-[var(--marinara-chat-chrome-panel-bg)]">✓</span>
                )}
              </button>
            )
          }
        />
      </div>
    </div>
  );
}
