import { useLayoutEffect, useRef, useState, type MouseEvent, type Ref } from "react";
import { Theater, Trash2 } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import {
  MESSAGE_SELECTION_CHECKBOX_CLASS,
  MESSAGE_SELECTION_CHECKBOX_SELECTED_CLASS,
} from "./message-selection-styles";

/**
 * The Roleplay message a character's DM answered, shown in the DM Conversation as context rather than as a message
 * the user sent there (#10820). Laid out like the call-event card in ConversationMessage.
 */
export function RoleplayDmContextCard({
  sourceChatName,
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
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);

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

  const title = sourceChatName?.trim()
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
              "absolute -right-1 -top-1 rounded-md p-1 text-[var(--muted-foreground)]/30 opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] group-hover:opacity-100",
              showActions && "opacity-100",
            )}
            title={localizeUi("lorebook.editor.batch.delete")}
          >
            <Trash2 size="0.75rem" />
          </button>
        )}
        <div className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/90 px-4 py-3 text-left shadow-sm">
          {selection && (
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
          )}
          <Theater size="1.25rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-[var(--foreground)]">{title}</div>
            <p
              ref={textRef}
              className={cn(
                "whitespace-pre-wrap break-words text-xs text-[var(--marinara-chat-chrome-panel-muted)]",
                !expanded && "line-clamp-2",
              )}
            >
              {text}
            </p>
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
                {expanded
                  ? localizeUi("ui.chat.conversationmessage.roleplayDmContextShowLess")
                  : localizeUi("ui.chat.conversationmessage.roleplayDmContextShowAll")}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
