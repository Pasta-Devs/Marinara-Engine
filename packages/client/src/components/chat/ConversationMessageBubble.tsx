// ──────────────────────────────────────────────
// Bubble message layout (Messenger-style)
// ──────────────────────────────────────────────
import { avatarInitial } from "../../lib/avatar-initial";
import { normalizeTextForMatch, splitGroupedSegmentDisplayLines } from "@marinara-engine/shared";
import { cn } from "../../lib/utils";
import { nameColorStyle } from "../../lib/inline-name-colors";
import { PendingTypingDots } from "./PendingTypingDots";
import { RateLimitPause } from "./RateLimitPause";
import {
  MESSAGE_SELECTION_CHECKBOX_CLASS,
  MESSAGE_SELECTION_CHECKBOX_SELECTED_CLASS,
} from "./message-selection-styles";
import {
  HiddenFromAIConversationSummary,
  DiceMessageContent,
  MessageContent,
  ConversationMessageEditForm,
  ConversationMessageAttachments,
  ConversationMessageTranslation,
  ConversationMessageName,
  diceRollReplacesMessageContent,
  formatTimestamp,
  type MessageRenderContext,
} from "./ConversationMessageShared";
import { useTranslation as useUiTranslation } from "react-i18next";

export function ConversationMessageBubble({ ctx }: { ctx: MessageRenderContext }) {
  const { t: localizeUi } = useUiTranslation();
  const {
    message,
    extra,
    isUser,
    isGrouped,
    displayName,
    avatarUrl,
    avatarCropStyle,
    avatarCornerClass,
    avatarPaint,
    nameColor,
    mentionNames,
    quoteFormat,
    charByName,
    charIdByName,
    selfCharacterId,
    galleryIndex,
    groupedSegments,
    visibleSegments,
    renderedContent,
    emojiMap,
    stickerMap,
    streamingBubbleDraftContent,
    isStreaming,
    editing,
    editValue,
    editRef,
    onEditValueChange,
    onSaveEdit,
    onCancelEdit,
    isHiddenCollapsed,
    hiddenFromAIHeader,
    onExpandHidden,
    hideTimestamp,
    showActions,
    forceShowActions,
    showMessageNumbers,
    messageIndex,
    onImageOpen,
    onRemoveAttachment,
    translatedText,
    isTranslating,
    multiSelectMode,
    isSelected,
    onToggleSelect,
    messageTextStyle,
    bubbleCornerClass,
    shouldHideUserAvatar,
  } = ctx;
  // A message that is only media (a selfie or video sent without text) shows the media without an empty bubble.
  const mediaOnly =
    !isStreaming && !renderedContent.trim() && !extra.diceRollResult && (extra.attachments?.length ?? 0) > 0;

  return (
    <>
      {/* Inner row: avatar + body — swipes live outside so avatar never drifts */}
      <div className={cn("flex w-full min-w-0 max-w-full items-end gap-2", isUser ? "justify-end" : "justify-start")}>
        {multiSelectMode && (
          <div className="flex items-center flex-shrink-0">
            <button
              type="button"
              role="checkbox"
              aria-checked={isSelected}
              aria-label={
                isSelected
                  ? localizeUi("ui.chat.chatmessage.deselectMessage")
                  : localizeUi("ui.chat.chatmessage.selectMessage")
              }
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                onToggleSelect?.();
              }}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  onToggleSelect?.();
                }
              }}
              className={cn(
                MESSAGE_SELECTION_CHECKBOX_CLASS,
                "flex items-center justify-center",
                isSelected && MESSAGE_SELECTION_CHECKBOX_SELECTED_CLASS,
              )}
            >
              {isSelected && <span className="text-xs font-bold text-[var(--marinara-chat-chrome-panel-bg)]">✓</span>}
            </button>
          </div>
        )}

        {/* Avatar column */}
        <div
          data-mari-part="avatar"
          onContextMenu={!isGrouped ? ctx.onAvatarContextMenu : undefined}
          className={cn("mari-message-avatar w-10 flex-shrink-0", shouldHideUserAvatar && "hidden")}
        >
          {!isGrouped && (
            <>
              {ctx.onOpenAboutMe ? (
                <button
                  type="button"
                  // The name beside it opens the same card; one stop per message is enough (QC Nov 22 AX4).
                  tabIndex={-1}
                  aria-hidden="true"
                  onClick={(e) => ctx.onOpenAboutMe?.(e.currentTarget.getBoundingClientRect())}
                  aria-label={localizeUi("ui.chat.conversationmessagebubble.viewValue1SAboutMe", {
                    value1: displayName,
                  })}
                  title={localizeUi("ui.chat.conversationmessagebubble.viewValue1SAboutMe", { value1: displayName })}
                  className={cn(
                    "relative block h-10 w-10 overflow-hidden bg-[var(--accent)] cursor-pointer transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/50",
                    avatarCornerClass,
                  )}
                >
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      loading="lazy"
                      className="h-full w-full object-cover"
                      style={avatarCropStyle}
                    />
                  ) : (
                    <div
                      className={cn(
                        "flex h-full w-full items-center justify-center text-sm font-bold",
                        avatarPaint ? "text-white" : "text-[var(--muted-foreground)]",
                      )}
                      data-mari-part="avatar-placeholder"
                      data-role={isUser ? "user" : "assistant"}
                      style={avatarPaint ? { background: avatarPaint } : undefined}
                    >
                      {avatarInitial(displayName)}
                    </div>
                  )}
                </button>
              ) : (
                <div className={cn("relative h-10 w-10 overflow-hidden bg-[var(--accent)]", avatarCornerClass)}>
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName}
                      loading="lazy"
                      className="h-full w-full object-cover"
                      style={avatarCropStyle}
                    />
                  ) : (
                    <div
                      className={cn(
                        "flex h-full w-full items-center justify-center text-sm font-bold",
                        avatarPaint ? "text-white" : "text-[var(--muted-foreground)]",
                      )}
                      data-mari-part="avatar-placeholder"
                      data-role={isUser ? "user" : "assistant"}
                      style={avatarPaint ? { background: avatarPaint } : undefined}
                    >
                      {avatarInitial(displayName)}
                    </div>
                  )}
                </div>
              )}
              {(showActions || forceShowActions || showMessageNumbers) && messageIndex != null && (
                <span className="mari-conversation-transcript-chrome-text mt-0.5 block text-center text-[0.5rem] font-medium select-none">
                  #{messageIndex}
                </span>
              )}
            </>
          )}
        </div>

        {/* Body column — header + bubble + attachments (no swipes). Both sides share the grouped reply's cap
            (ConversationMessageGrouped), set by `.mari-conversation-bubble-cap` in globals.css. */}
        <div
          data-context-menu-message-target
          className={cn(
            "mari-message-body mari-conversation-bubble-cap min-w-0 flex flex-initial flex-col",
            isUser ? "items-end" : "items-start",
          )}
        >
          {/* Header — name + timestamp for first in group */}
          {!isGrouped && (!isUser || hiddenFromAIHeader) && (
            <div
              data-mari-part="header"
              className={cn(
                "mari-message-meta mb-0.5 flex items-baseline gap-2",
                isUser ? "justify-end pr-2 text-right" : "pl-2",
              )}
            >
              {hiddenFromAIHeader}
              {!isUser && (
                <ConversationMessageName
                  displayName={displayName}
                  nameColor={nameColor}
                  onOpenAboutMe={ctx.onOpenAboutMe}
                />
              )}
              {!hideTimestamp && !isUser && (
                <span
                  className="mari-message-timestamp mari-conversation-transcript-chrome-text text-[0.6875rem]"
                  data-mari-part="time"
                >
                  {formatTimestamp(message.createdAt)}
                </span>
              )}
              {ctx.thinkingToggle}
            </div>
          )}
          {isGrouped ? ctx.thinkingToggle : null}
          {ctx.thinkingText}

          {/* Bubble */}
          {isHiddenCollapsed ? (
            <HiddenFromAIConversationSummary onExpand={onExpandHidden} />
          ) : editing ? (
            <ConversationMessageEditForm
              editRef={editRef}
              editValue={editValue}
              onValueChange={onEditValueChange}
              onSave={onSaveEdit}
              onCancel={onCancelEdit}
              messageTextStyle={messageTextStyle}
              quoteFormat={quoteFormat}
            />
          ) : groupedSegments && !isUser ? (
            <div className="flex flex-col items-start gap-1.5">
              {groupedSegments.slice(0, visibleSegments).map((grp, i) => {
                const segChar = grp.speaker && charByName ? charByName.get(normalizeTextForMatch(grp.speaker)) : null;
                const segSelfId =
                  (grp.speaker && charIdByName ? charIdByName.get(normalizeTextForMatch(grp.speaker)) : null) ??
                  selfCharacterId;
                const segName = segChar?.convoDisplayName?.trim() || segChar?.name || grp.speaker || "";
                const displayLines = splitGroupedSegmentDisplayLines(grp);

                if (!grp.speaker) {
                  if (displayLines.length === 0) return null;
                  return (
                    <div
                      key={`${grp.start}-${i}`}
                      className="mari-message-content mari-chat-style-text py-0.5 text-[0.875rem] leading-relaxed break-words whitespace-pre-wrap text-[var(--muted-foreground)] italic animate-[fadeSlideIn_0.25s_ease-out]"
                      style={messageTextStyle}
                    >
                      <MessageContent
                        content={displayLines.join("\n")}
                        mentionNames={mentionNames}
                        emojiMap={emojiMap}
                        stickerMap={stickerMap}
                        onImageOpen={(url) => onImageOpen(url)}
                        selfCharacterId={selfCharacterId}
                        galleryIndex={galleryIndex}
                      />
                    </div>
                  );
                }

                return displayLines.map((line, lineIndex) => (
                  <div
                    key={`${grp.start}-${i}-${lineIndex}`}
                    className="mari-message-content mari-chat-style-text mari-message-bubble mari-chat-style-conversation texting-bubble texting-bubble-other relative rounded-2xl rounded-tl-md px-3.5 py-2 text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap shadow-sm animate-[fadeSlideIn_0.25s_ease-out]"
                    style={messageTextStyle}
                  >
                    <div
                      className="mb-0.5 text-[0.75rem] font-semibold leading-tight opacity-90"
                      style={nameColorStyle(segChar?.nameColor)}
                    >
                      {segName}
                    </div>
                    <MessageContent
                      content={line}
                      mentionNames={mentionNames}
                      emojiMap={emojiMap}
                      stickerMap={stickerMap}
                      onImageOpen={(url) => onImageOpen(url)}
                      selfCharacterId={segSelfId}
                      galleryIndex={galleryIndex}
                    />
                  </div>
                ));
              })}
            </div>
          ) : mediaOnly ? null : (
            <div
              data-mari-part="bubble"
              className={cn(
                "mari-message-content mari-chat-style-text text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap",
                "mari-message-bubble mari-chat-style-conversation texting-bubble relative px-3.5 py-2 shadow-sm",
                isUser ? "texting-bubble-user" : "texting-bubble-other",
                bubbleCornerClass,
                isStreaming && !renderedContent && "py-2.5",
              )}
              style={messageTextStyle}
            >
              {isStreaming && !renderedContent ? (
                /* Typing dots + optional stable preview */
                <div className={cn("space-y-2", streamingBubbleDraftContent && "animate-[fadeSlideIn_0.25s_ease-out]")}>
                  {streamingBubbleDraftContent && (
                    <MessageContent
                      content={streamingBubbleDraftContent}
                      mentionNames={mentionNames}
                      emojiMap={emojiMap}
                      stickerMap={stickerMap}
                      onImageOpen={(url) => onImageOpen(url)}
                      selfCharacterId={selfCharacterId}
                      galleryIndex={galleryIndex}
                    />
                  )}
                  <PendingTypingDots
                    dotClassName="bg-[var(--muted-foreground)]/60"
                    still={!!streamingBubbleDraftContent}
                  />
                  <RateLimitPause className="block text-xs text-[var(--muted-foreground)]" />
                </div>
              ) : diceRollReplacesMessageContent(message.role, extra.diceRollResult) ? (
                <DiceMessageContent diceRollResult={extra.diceRollResult} createdAt={message.createdAt} />
              ) : (
                <>
                  {extra.diceRollResult ? (
                    <DiceMessageContent diceRollResult={extra.diceRollResult} createdAt={message.createdAt} />
                  ) : null}
                  <MessageContent
                    content={renderedContent}
                    mentionNames={mentionNames}
                    emojiMap={emojiMap}
                    stickerMap={stickerMap}
                    onImageOpen={(url) => onImageOpen(url)}
                    selfCharacterId={selfCharacterId}
                    galleryIndex={galleryIndex}
                  />
                </>
              )}
            </div>
          )}

          {!isHiddenCollapsed && (
            <>
              <ConversationMessageTranslation
                translatedText={ctx.showTranslationOnly ? null : translatedText}
                isTranslating={isTranslating}
              />
              <ConversationMessageAttachments
                attachments={extra.attachments ?? []}
                renderedContent={renderedContent}
                onImageOpen={onImageOpen}
                onRemove={onRemoveAttachment}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
}
