// ──────────────────────────────────────────────
// Linear message layout (chat-style rows)
// ──────────────────────────────────────────────
import { avatarInitial } from "../../lib/avatar-initial";
import { MiniAvatar } from "./MiniAvatar";
import { renderBlankLines } from "../../lib/markdown";
import { cn } from "../../lib/utils";
import { PendingTypingDots } from "./PendingTypingDots";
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

export function ConversationMessageLine({ ctx }: { ctx: MessageRenderContext }) {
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
    selfCharacterId,
    galleryIndex,
    quoteFormat,
    renderedContent,
    renderedContentParts,
    emojiMap,
    stickerMap,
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
    shouldHideUserAvatar,
  } = ctx;

  const miniAvatar = shouldHideUserAvatar ? null : (
    <MiniAvatar
      url={avatarUrl}
      name={displayName}
      isUser={isUser}
      cropStyle={avatarCropStyle}
      onOpen={ctx.onOpenAboutMe ? (el) => ctx.onOpenAboutMe?.(el.getBoundingClientRect()) : undefined}
      label={localizeUi("ui.chat.conversationmessagebubble.viewValue1SAboutMe", { value1: displayName })}
    />
  );

  return (
    <>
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
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect?.();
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
        data-layout="line"
        // Centred against the name + first line: the column stretches with the
        // body but stops at about two lines, so a one-line message gets the
        // avatar in the middle and a long one keeps it up by the name.
        className={cn(
          "mari-message-avatar flex max-h-[3.25em] w-10 flex-shrink-0 flex-col justify-center self-stretch",
          shouldHideUserAvatar && "hidden",
        )}
      >
        {!isGrouped && (
          <>
            {ctx.onOpenAboutMe ? (
              // Clickable avatar → about-me viewer (Convo only). A plain <div> is
              // used when there's no target so mobile taps still fall through to
              // the message action-reveal gesture.
              <button
                type="button"
                // The name beside it opens the same card; one stop per message is enough (QC Nov 22 AX4).
                tabIndex={-1}
                aria-hidden="true"
                onClick={(e) => ctx.onOpenAboutMe?.(e.currentTarget.getBoundingClientRect())}
                aria-label={localizeUi("ui.chat.conversationmessagebubble.viewValue1SAboutMe", { value1: displayName })}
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

      {/* Body column */}
      <div data-context-menu-message-target className="mari-message-body mari-message-line-body min-w-0 flex-1">
        {/* Header */}
        {!isGrouped && (
          <div data-mari-part="header" className="mari-message-meta mb-0.5 flex items-baseline gap-2">
            {hiddenFromAIHeader}
            {/* Phones (Mini profile pictures): before the name, yours too. */}
            {miniAvatar}
            <ConversationMessageName
              displayName={displayName}
              nameColor={nameColor}
              onOpenAboutMe={ctx.onOpenAboutMe}
            />
            {!hideTimestamp && (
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

        {/* Body */}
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
        ) : (
          <div
            className={cn(
              "mari-message-content mari-chat-style-text text-[0.9375rem] leading-relaxed break-words whitespace-pre-wrap",
              isStreaming && !renderedContent && "py-1",
            )}
            style={messageTextStyle}
          >
            {isStreaming && !renderedContent ? (
              <PendingTypingDots dotClassName="bg-[var(--muted-foreground)]/60" />
            ) : (
              <>
                {diceRollReplacesMessageContent(message.role, extra.diceRollResult) ? (
                  <DiceMessageContent diceRollResult={extra.diceRollResult} createdAt={message.createdAt} />
                ) : (
                  <>
                    {extra.diceRollResult ? (
                      <DiceMessageContent diceRollResult={extra.diceRollResult} createdAt={message.createdAt} />
                    ) : null}
                    {renderedContentParts ? (
                      <div className="space-y-1.5">
                        {renderedContentParts.map((part, i) => (
                          <div key={i} className="animate-[fadeSlideIn_0.4s_ease-out]">
                            {renderBlankLines(part.blankLinesBefore ?? 0, "compact")}
                            <MessageContent
                              content={part.text}
                              mentionNames={mentionNames}
                              emojiMap={emojiMap}
                              stickerMap={stickerMap}
                              onImageOpen={(url) => onImageOpen(url)}
                              selfCharacterId={selfCharacterId}
                              galleryIndex={galleryIndex}
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <MessageContent
                        content={renderedContent}
                        mentionNames={mentionNames}
                        emojiMap={emojiMap}
                        stickerMap={stickerMap}
                        onImageOpen={(url) => onImageOpen(url)}
                        selfCharacterId={selfCharacterId}
                        galleryIndex={galleryIndex}
                      />
                    )}
                  </>
                )}
                {isStreaming && (
                  <span className="ml-0.5 mari-writing-caret inline-block h-4 w-[0.125rem] rounded-full bg-[var(--foreground)]/50" />
                )}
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
    </>
  );
}
