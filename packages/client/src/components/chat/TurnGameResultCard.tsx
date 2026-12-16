import { useLayoutEffect, useRef, useState, type MouseEvent, type Ref } from "react";
import { Flag, Gamepad2, Trash2, Trophy } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { TurnGameResultRecord } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import {
  MESSAGE_SELECTION_CHECKBOX_CLASS,
  MESSAGE_SELECTION_CHECKBOX_SELECTED_CLASS,
} from "./message-selection-styles";

/** Measures whether clamped text is cut off, again when width changes (rotated phone, resized window). */
function useClamped(text: string, expanded: boolean) {
  const [clamped, setClamped] = useState(false);
  const ref = useRef<HTMLParagraphElement | null>(null);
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

/**
 * Slim centered timeline card for a finished or mid-game-resigned Conversation chat game (#10864).
 * Precedent: `RoleplayDmContextCard` + `LinkedChatNote` (`LinkedChatCard.tsx`) — two-line clamped summary
 * with Show all / Show less, hover/tap Delete (which removes the underlying system message from chat history),
 * and multi-select checkbox support.
 */
export function TurnGameResultCard({
  result,
  text,
  messageId,
  messageRef,
  className,
  showActions,
  onClick,
  onDelete,
  selection,
}: {
  result: TurnGameResultRecord;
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
  const { ref, clamped } = useClamped(text, expanded);

  const gameLabel =
    (typeof result.gameLabel === "string" && result.gameLabel.trim()) ||
    (typeof result.gameType === "string" && result.gameType.trim()) ||
    localizeUi("ui.chat.turngameresult.fallbackGame");
  const winnerName =
    typeof result.winnerName === "string" && result.winnerName.trim() ? result.winnerName.trim() : null;
  const resignedBy =
    typeof result.resignedBy === "string" && result.resignedBy.trim() ? result.resignedBy.trim() : null;

  const title =
    result.status === "resigned"
      ? resignedBy
        ? localizeUi("ui.chat.turngameresult.resignedBy", { game: gameLabel, name: resignedBy })
        : localizeUi("ui.chat.turngameresult.resigned", { game: gameLabel })
      : winnerName
        ? localizeUi("ui.chat.turngameresult.won", { game: gameLabel, winner: winnerName })
        : localizeUi("ui.chat.turngameresult.finished", { game: gameLabel });

  const Icon = result.status === "resigned" ? Flag : winnerName ? Trophy : Gamepad2;
  const iconClass =
    result.status === "resigned"
      ? "text-[var(--muted-foreground)]"
      : winnerName
        ? "text-[var(--primary)]"
        : "text-[var(--muted-foreground)]";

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
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onDelete();
            }}
            className={cn(
              "absolute -right-1 -top-1 z-10 rounded-md p-1 text-[var(--muted-foreground)]/30 opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:flex pointer-coarse:items-center pointer-coarse:justify-center",
              showActions && "opacity-100",
            )}
            title={localizeUi("lorebook.editor.batch.delete")}
            aria-label={localizeUi("lorebook.editor.batch.delete")}
          >
            <Trash2 size="0.75rem" />
          </button>
        )}
        <div
          className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/90 px-4 py-3 text-left shadow-sm"
          data-turn-game-result-card={result.status}
          data-no-message-quick-edit
          onDoubleClick={(event) => event.stopPropagation()}
        >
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
          <Icon size="1.25rem" className={cn("mt-0.5 shrink-0", iconClass)} aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="min-w-0 break-words pt-0.5 text-sm font-semibold text-[var(--foreground)]">{title}</div>
            <p
              ref={ref}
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
                {localizeUi(expanded ? "ui.chat.turngameresult.showLess" : "ui.chat.turngameresult.showAll")}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
