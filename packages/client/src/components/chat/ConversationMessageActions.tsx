import {
  Brain,
  Copy,
  Eye,
  EyeOff,
  GitBranch,
  Languages,
  Pencil,
  RefreshCw,
  ScrollText,
  Search,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ReplyToMessageButton } from "./MessageReplyPreview";
import type { Message, MessageExtra } from "@marinara-engine/shared";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import { MsgAction } from "./ConversationMessageShared";
import { MESSAGE_ACTION_ICON_SIZE } from "./MessageActionButton";
import { ReactionAddButton } from "./ReactionAddButton";
import { MessageMarksAction } from "./MessageMarks";
import { ChangeSpeakerAction } from "./ChangeSpeakerAction";
import type { AIVisibilityCharacter } from "./AIVisibilityAvatars";
import { Spinner } from "../ui/Spinner";
import { MessageActionBar, MessageActionsContextMenu, type MessageActionItem } from "./MessageActionBar";

export interface ConversationMessageActionsProps {
  message: Pick<Message, "id" | "chatId" | "content" | "role" | "characterId"> & { extra?: unknown };
  name: string;
  isUser: boolean;
  // Visibility
  showActions: boolean;
  forceShowActions?: boolean;
  thinkingOnly?: boolean;
  // State
  copied: boolean;
  translatedText?: string | null;
  isHiddenFromAI: boolean;
  canRegenerate: boolean;
  isLastAssistantMessage?: boolean;
  hasReasoning: boolean;
  reasoningSummaryUnavailable: boolean;
  thinkingButtonRef: RefObject<HTMLButtonElement | null>;
  generationReplay: MessageExtra["generationReplay"] | null;
  isGuided: boolean;
  regenerateButtonTitle: string;
  regenerateGuidedClass?: string;
  // Handlers
  onCopy: () => void;
  onTranslate: () => void;
  onEdit: () => void;
  onRegenerate?: () => void;
  onBranch?: () => void;
  onToggleHiddenFromAI?: () => void;
  onPeekPrompt?: () => void;
  onDelete?: () => void;
  onShowGenerationReplay: () => void;
  onShowThinking: () => void;
  /** Toggle the user's reaction with the picked emoji; omit to hide the add-reaction button. */
  onPickReaction?: (emoji: string, imageUrl: string | null) => void;
  /** Speak or stop this message aloud; omit to hide the button (text to speech is off). */
  speech?: { speaking: boolean; loading: boolean; disabled: boolean; hasContent: boolean; onToggle: () => void };
  /** The chat's characters, for Change speaker; omit to hide it (one character, or a text that names its speakers). */
  speakerCharacters?: AIVisibilityCharacter[];
  /** Optional point-anchored right-click menu state for the message row. */
  contextMenu?: { x: number; y: number; targetDocument: Document } | null;
  onCloseContextMenu?: () => void;
}

export function ConversationMessageActions({
  message,
  name,
  isUser,
  showActions,
  forceShowActions,
  thinkingOnly,
  copied,
  translatedText,
  isHiddenFromAI,
  canRegenerate,
  isLastAssistantMessage,
  hasReasoning,
  reasoningSummaryUnavailable,
  thinkingButtonRef,
  generationReplay,
  regenerateButtonTitle,
  regenerateGuidedClass,
  onCopy,
  onTranslate,
  onEdit,
  onRegenerate,
  onBranch,
  onToggleHiddenFromAI,
  onPeekPrompt,
  onDelete,
  onShowGenerationReplay,
  onShowThinking,
  onPickReaction,
  speech,
  speakerCharacters,
  contextMenu,
  onCloseContextMenu,
}: ConversationMessageActionsProps) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const barRef = useRef<HTMLDivElement>(null);
  // Keep the bar shown while focus moves from its message into it. WebKit blurs the message first and
  // then rechecks the target, which :focus-within alone has already hidden, so the click or Tab is lost.
  const [messageFocused, setMessageFocused] = useState(false);
  useEffect(() => {
    const row = barRef.current?.closest<HTMLElement>(".group");
    if (!row) return;
    const sync = (event: FocusEvent) =>
      setMessageFocused(
        event.type === "focusin" || (event.relatedTarget instanceof Node && row.contains(event.relatedTarget)),
      );
    // WebKit and Firefox send no focusout when the focused element is removed (closing an edit), so focus
    // arriving anywhere outside the message also clears it.
    const leave = (event: FocusEvent) => {
      if (!(event.target instanceof Node) || !row.contains(event.target)) setMessageFocused(false);
    };
    row.addEventListener("focusin", sync);
    row.addEventListener("focusout", sync);
    document.addEventListener("focusin", leave);
    return () => {
      row.removeEventListener("focusin", sync);
      row.removeEventListener("focusout", sync);
      document.removeEventListener("focusin", leave);
    };
  }, []);
  // Re-check after each render, which follows an edit closing, in case focus vanished without an event.
  // It runs every render on purpose and can only turn the state off, so it cannot loop.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (messageFocused && !barRef.current?.closest(".group")?.matches(":focus-within")) setMessageFocused(false);
  });
  const visible = showActions || forceShowActions || messageFocused;
  // Every action that applies to this message, under its id (lib/message-action-pins.ts); the bar shows the pinned
  // ones and lists the rest under More.
  const items: MessageActionItem[] = [
    {
      id: "copy",
      node: (
        <MsgAction
          icon={copied ? "✓" : <Copy size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onCopy}
          title={localizeUi("lorebook.editor.batch.copy")}
        />
      ),
    },
    {
      id: "translate",
      node: (
        <MsgAction
          icon={<Languages size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onTranslate}
          title={
            translatedText
              ? localizeUi("ui.chat.chatmessage.hideTranslation")
              : localizeUi("ui.chat.chatmessage.translate")
          }
        />
      ),
    },
    {
      id: "edit",
      node: (
        <MsgAction
          icon={<Pencil size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onEdit}
          title={localizeUi("ui.noodle.noodlepostcard.edit")}
        />
      ),
    },
  ];
  if (!thinkingOnly) {
    items.push({ id: "reply", node: <ReplyToMessageButton message={message} name={name} /> });
    items.push({
      id: "marks",
      node: <MessageMarksAction message={message} align={isUser ? "right" : "left"} stopPropagation />,
    });
  }
  if (onPickReaction) items.push({ id: "react", node: <ReactionAddButton onPick={onPickReaction} /> });
  if (speech) {
    items.push({
      id: "speak",
      node: (
        <MsgAction
          icon={
            speech.loading ? (
              <Spinner size="md" />
            ) : speech.speaking ? (
              <VolumeX size={MESSAGE_ACTION_ICON_SIZE} />
            ) : (
              <Volume2 size={MESSAGE_ACTION_ICON_SIZE} />
            )
          }
          onClick={speech.onToggle}
          disabled={speech.disabled}
          title={
            !speech.hasContent
              ? localizeUi("ui.chat.chatmessage.noDialogueToSpeak")
              : speech.loading
                ? localizeUi("ui.panels.ttsconfigcard.loading")
                : speech.speaking
                  ? localizeUi("ui.chat.chatmessage.stopSpeaking")
                  : localizeUi("ui.chat.chatmessage.speak")
          }
        />
      ),
    });
  }
  if (canRegenerate && onRegenerate) {
    items.push({
      id: "regenerate",
      node: (
        <MsgAction
          icon={<RefreshCw size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onRegenerate}
          title={regenerateButtonTitle}
          className={regenerateGuidedClass}
        />
      ),
    });
  }
  if (!thinkingOnly && message.role === "assistant" && speakerCharacters && speakerCharacters.length > 1) {
    items.push({
      id: "changeSpeaker",
      node: <ChangeSpeakerAction message={message} characters={speakerCharacters} stopPropagation />,
    });
  }
  if (onToggleHiddenFromAI) {
    items.push({
      id: "hideFromAi",
      node: (
        <MsgAction
          icon={isHiddenFromAI ? <Eye size={MESSAGE_ACTION_ICON_SIZE} /> : <EyeOff size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onToggleHiddenFromAI}
          title={
            isHiddenFromAI
              ? localizeUi("ui.chat.conversationmessageactions.unhideFromAi")
              : localizeUi("ui.chat.conversationmessageactions.hideFromAi")
          }
          className={
            isHiddenFromAI
              ? "text-[var(--marinara-chat-chrome-button-text-active)] hover:text-[var(--marinara-chat-chrome-button-text-hover)]"
              : undefined
          }
        />
      ),
    });
  }
  if (isLastAssistantMessage && !isUser && onPeekPrompt) {
    items.push({
      id: "peekPrompt",
      node: (
        <MsgAction
          icon={<Search size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onPeekPrompt}
          title={localizeUi("ui.chat.chatmessage.peekPrompt")}
        />
      ),
    });
  }
  if (onBranch) {
    items.push({
      id: "branch",
      node: (
        <MsgAction
          icon={<GitBranch size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onBranch}
          title={localizeUi("ui.chat.chatmessage.branchFromHere")}
        />
      ),
    });
  }
  if (generationReplay) {
    items.push({
      id: "storedGuidance",
      node: (
        <MsgAction
          icon={<ScrollText size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onShowGenerationReplay}
          title={localizeUi("ui.chat.chatmessage.storedGuidance")}
        />
      ),
    });
  }
  if (hasReasoning && !isUser) {
    items.push({
      id: "reasoning",
      node: (
        <MsgAction
          icon={<Brain size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onShowThinking}
          title={t(
            reasoningSummaryUnavailable ? "chat.message.thoughts.unavailable.view" : "chat.message.thoughts.view",
          )}
          className="mari-message-thinking-action"
          buttonRef={thinkingButtonRef}
        />
      ),
    });
  }
  if (onDelete) {
    items.push({
      id: "delete",
      node: (
        <MsgAction
          icon={<Trash2 size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onDelete}
          title={localizeUi("lorebook.editor.batch.delete")}
        />
      ),
    });
  }
  return (
    <div
      ref={barRef}
      className={cn(
        "mari-message-actions flex w-full min-w-0 flex-wrap items-center justify-between gap-1 px-1 transition-all md:justify-start md:gap-x-2",
        visible
          ? "visible pointer-events-auto opacity-100"
          : "invisible pointer-events-none opacity-0 max-md:hidden max-md:group-hover:flex max-md:group-focus-within:flex group-hover:visible group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:visible group-focus-within:pointer-events-auto group-focus-within:opacity-100",
        thinkingOnly && "max-sm:[&>*:not(.mari-message-thinking-action)]:hidden",
      )}
      data-component="ConversationMessage.Actions"
    >
      <MessageActionBar
        mode="conversation"
        items={items}
        align={isUser ? "right" : "left"}
        alwaysOnBar={thinkingOnly ? "reasoning" : null}
        stopPropagation
      />
      {contextMenu && onCloseContextMenu && (
        <MessageActionsContextMenu
          mode="conversation"
          x={contextMenu.x}
          y={contextMenu.y}
          targetDocument={contextMenu.targetDocument}
          items={items}
          onClose={onCloseContextMenu}
        />
      )}
    </div>
  );
}
