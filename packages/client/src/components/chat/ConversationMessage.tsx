import { ConversationSceneInvitation } from "./ConversationSceneInvitation";
import { useMessagePresetVariables } from "../../hooks/use-message-preset-variables";
import { useEditFocusReturn } from "../../hooks/use-edit-focus-return";
// ──────────────────────────────────────────────
// Chat: Conversation message shell
// Resolves character/persona identity, builds render context,
// and delegates to the appropriate layout component.
// ──────────────────────────────────────────────
import {
  useState,
  useCallback,
  useRef,
  useEffect,
  useId,
  memo,
  useMemo,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { COARSE_POINTER_QUERY } from "../../hooks/use-match-media";
import { ChatImageLightbox } from "./ChatImageLightbox";
import { AlertTriangle, Eye, Pencil, Phone, PhoneIncoming, PhoneOff, Trash2, Users, VenetianMask } from "lucide-react";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import {
  formatTextQuotes,
  normalizeTextForMatch,
  parseGroupedSpeakerSegments,
  type Message,
  type MessageReaction,
  type TurnGameResultRecord,
} from "@marinara-engine/shared";
import { toast } from "sonner";
import { useUIStore, type ConversationMessageStyle, selectChatFontColor, chatFontSizeCss } from "../../stores/ui.store";
import { personaPaint } from "../../lib/persona-paint";
import { queueAnnouncement } from "../../lib/reply-announcer";
import { showFailedReplyReason } from "../../lib/reply-error-toast";
import { toastError } from "../../lib/error-text";
import { cn, copyToClipboard, getAvatarCropStyle } from "../../lib/utils";
import { RoleplayDmContextCard } from "./RoleplayDmContextCard";
import { TurnGameResultCard } from "./TurnGameResultCard";
import { ConversationPassedToCards, TextedFromRoleplayCard } from "./LinkedChatCard";
import { resolveMessageMacros } from "../../lib/chat-macros";
import { readChatVariables } from "../../lib/state-editor/chat-variables-editor-source";
import { useTranslate } from "../../hooks/use-translate";
import { useMessageSpeech } from "../../hooks/use-message-speech";
import { useTTSConfig } from "../../hooks/use-tts";
import { useApplyRegex } from "../../hooks/use-apply-regex";
import { useContextMenu } from "../../hooks/use-context-menu";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { useChatContextMenuActions } from "./ChatContextQuickPickers";
import { api } from "../../lib/api-client";
import { chatKeys } from "../../hooks/use-chats";
import { useChatGalleryFilenameIndex } from "../../hooks/use-characters";
import type { CharacterMap, MessageSelectionToggle, PersonaInfo } from "./chat-area.types";
import { avatarPreviewSrc } from "../../lib/avatar-preview";
import { userMessageAvatar } from "./user-message-avatar";
import { MESSAGE_SELECTION_SURFACE_CLASS } from "./message-selection-styles";
import { GenerationReplayDetailsModal, hasGenerationReplayDetails } from "./GenerationReplayDetailsModal";
import { GenerationFallbackMarker } from "./GenerationFallbackMarker";
import {
  HiddenFromAIConversationButton,
  ConversationMessageLightbox,
  ConversationMessageEditForm,
  ConversationMessageSwipes,
  type ConversationMessagePart,
  type MessageData,
  type MessageRenderContext,
} from "./ConversationMessageShared";
import { MessageReplyPreview } from "./MessageReplyPreview";
import { ConversationMessageActions } from "./ConversationMessageActions";
import { messageHooks } from "../../lib/message-hooks";
import { useOverhaulActive, useOverhaulTouchMessages } from "../../stores/overhaul.store";
import { useMessageButtons } from "../overhaul/message-buttons";
import { OvThinkingText, OvThinkingToggle, useThinkingToggle } from "./OvThinking";
import { TouchReplyBar } from "../overhaul/SwipeCountChip";
import { OvMobileMessageSheet, useLongPress } from "../overhaul/MobileMessageSheet";
import { buildAIVisibilityCharacters } from "./AIVisibilityAvatars";
import { SystemMessage } from "./SystemMessage";
import { RoleplayMessagePreview } from "./ChatMessage";
import { MessageMarkIndicators } from "./MessageMarks";
import { ConversationMessageGrouped } from "./ConversationMessageGrouped";
import { ConversationMessageBubble } from "./ConversationMessageBubble";
import { ConversationMessageLine } from "./ConversationMessageLine";
import { MessageReactions } from "./MessageReactions";
import { MessageThinkingModal } from "./MessageThinkingModal";
import { useChatStore } from "../../stores/chat.store";
import { hasActiveTextSelection } from "../../lib/text-selection";
import { parseChatMetadata } from "../../lib/chat-display";
import { resolveMessageReasoningDisplay } from "../../lib/message-reasoning";
import { hasPartBySomeoneElse } from "../../lib/message-speaker";
import {
  findRetargetableUserReaction,
  removeCharacterReaction,
  reactionTargetOf,
  splitReactionsBySegment,
  toggleReaction,
  USER_REACTOR,
  type ReactionSegmentTarget,
} from "../../lib/reactions";
import type { TFunction } from "i18next";
import { useTranslation as useUiTranslation } from "react-i18next";
import { MessageTemplateSlot } from "./MessageTemplateSlot";
import { formatClockTime } from "../../lib/format";
import { matchesMediaQuery } from "../../hooks/use-match-media";

const EMPTY_CUSTOM_EMOJI_MAP = new Map<string, string>();
const EMPTY_CUSTOM_STICKER_MAP = new Map<string, string>();
const CONVERSATION_MESSAGE_CHROME_RING_CLASS = "ring-[var(--marinara-chat-chrome-focus-ring)]";

function formatCallDuration(value: unknown, localize: TFunction): string | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const seconds = Math.max(0, Math.round(value / 1000));
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  const parts: string[] = [];
  if (minutes > 0) parts.push(localize("errors.duration.minutes", { count: minutes }));
  if (remaining > 0 || minutes === 0) {
    parts.push(localize("errors.duration.seconds", { count: remaining }));
  }
  return parts.join(" ");
}

interface ConversationMessageProps {
  message: MessageData;
  isStreaming?: boolean;
  isGrouped?: boolean;
  hideActions?: boolean;
  noHoverGroup?: boolean;
  hideTimestamp?: boolean;
  hideUserAvatar?: boolean;
  plainUserMessages?: boolean;
  forceShowActions?: boolean;
  messageStyle?: ConversationMessageStyle;
  contentParts?: ConversationMessagePart[];
  visiblePartCount?: number;
  visibleSegmentCount?: number;
  bubbleGroupPosition?: "single" | "first" | "middle" | "last";
  originalContent?: string;
  onDelete?: (messageId: string) => void;
  onRegenerate?: (messageId: string) => void;
  onEdit?: (messageId: string, content: string) => void;
  /** This message's reply failed — renders the quiet "Failed · Retry" line. */
  failedReply?: boolean;
  failedReplyReason?: string;
  onRetryFailedReply?: () => void;
  /** The reply checkup's quiet line, set only on the reply it describes. */
  replyCheckup?: ReactNode;
  onSetActiveSwipe?: (messageId: string, index: number) => void;
  onToggleHiddenFromAI?: (messageId: string, current: boolean) => void;
  onPeekPrompt?: (messageId: string) => void;
  onBranch?: (messageId: string) => void;
  isLastAssistantMessage?: boolean;
  characterMap?: CharacterMap;
  personaInfo?: PersonaInfo;
  emojiMap?: Map<string, string>;
  stickerMap?: Map<string, string>;
  onEditClick?: () => void;
  chatCharacterIds?: string[];
  messageIndex?: number;
  messageOrderIndex?: number;
  messageDepth?: number;
  multiSelectMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (toggle: MessageSelectionToggle) => void;
  hasDraftInput?: boolean;
  translationDisplayOnly?: boolean;
}

// Shell component

export const ConversationMessage = memo(function ConversationMessage({
  message,
  isStreaming,
  isGrouped,
  hideActions,
  noHoverGroup,
  hideTimestamp,
  hideUserAvatar,
  plainUserMessages,
  forceShowActions,
  messageStyle = "classic",
  contentParts,
  visiblePartCount,
  visibleSegmentCount,
  bubbleGroupPosition = "single",
  originalContent,
  onDelete,
  onRegenerate,
  onEdit,
  failedReply,
  failedReplyReason,
  onRetryFailedReply,
  replyCheckup,
  onSetActiveSwipe,
  onToggleHiddenFromAI,
  onPeekPrompt,
  onBranch,
  isLastAssistantMessage,
  characterMap,
  personaInfo,
  emojiMap,
  stickerMap,
  onEditClick,
  chatCharacterIds,
  messageIndex,
  messageOrderIndex,
  messageDepth,
  multiSelectMode,
  isSelected,
  onToggleSelect,
  hasDraftInput = false,
  translationDisplayOnly = false,
}: ConversationMessageProps) {
  const { t: localizeUi } = useUiTranslation();
  // Local state
  const [editing, setEditing] = useState(false);
  const [editValue, setEditValue] = useState(message.content);
  const [showActions, setShowActions] = useState(false);
  const overhaulMobile = useOverhaulTouchMessages();
  const alwaysDisplaySwipeMenu = useUIStore((state) => state.alwaysDisplayConversationSwipeMenu);
  const overhaulDesktopShell = useOverhaulActive();
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const openMobileSheet = useCallback(() => setMobileSheetOpen(true), []);
  const closeMobileSheet = useCallback(() => setMobileSheetOpen(false), []);
  const [copied, setCopied] = useState(false);
  const [showThinking, setShowThinking] = useState(false);
  const [showGenerationReplay, setShowGenerationReplay] = useState(false);
  const [manuallyExpandedHidden, setManuallyExpandedHidden] = useState(false);
  const [imageLightbox, setImageLightbox] = useState<{
    url: string;
    prompt?: string | null;
    galleryId?: string | null;
  } | null>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const msgRef = useRef<HTMLDivElement>(null);
  // Saving or cancelling an edit puts focus back where the edit started (QC p6-03).
  useEditFocusReturn(editing, msgRef);
  const thinkingButtonRef = useRef<HTMLButtonElement>(null);
  const editSwipeIndexRef = useRef<number | null>(null);

  // Store selectors
  const collapseHiddenMessages = useUIStore((s) => s.summaryPopoverSettings.collapseHiddenMessages);
  const guideGenerations = useUIStore((s) => s.guideGenerations);
  const chatFontSize = useUIStore((s) => s.chatFontSize);
  const chatFontColor = useUIStore(selectChatFontColor);
  const showMessageNumbers = useUIStore((s) => s.showMessageNumbers);
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const conversationAvatarShape = useUIStore((s) => s.conversationAvatarShape);
  const activeChatMetadata = useChatStore((s) => s.activeChat?.metadata);
  const presetVariables = useMessagePresetVariables(`${message.id}:${message.activeSwipeIndex ?? 0}`);
  const scopedRegexMode = useMemo(() => parseChatMetadata(activeChatMetadata).scopedRegexMode, [activeChatMetadata]);
  const chatVariables = useMemo(() => readChatVariables(activeChatMetadata), [activeChatMetadata]);
  const { applyToAIOutput, applyToUserDisplay } = useApplyRegex();

  const { translate, translations, translationSources, translating } = useTranslate();
  const translatedText = translations[message.id];
  const translationSource = translationSources[message.id];
  const isTranslating = !!translating[message.id];

  // Derived flags
  const isUser = message.role === "user";
  const isSystem = message.role === "system";
  const isBubbleStyle = messageStyle === "bubble";
  const isGuided = guideGenerations && hasDraftInput;
  const regenerateButtonTitle = isGuided
    ? localizeUi("ui.chat.chatmessage.regenerateGuided")
    : localizeUi("ui.chat.chatmessage.regenerate");
  const regenerateGuidedClass = isGuided
    ? "text-[var(--primary)] bg-[var(--primary)]/15 ring-1 ring-[var(--primary)]/30 hover:text-[var(--primary)] hover:bg-[var(--primary)]/20"
    : undefined;
  const messageTextStyle = useMemo<CSSProperties>(
    () => ({
      fontSize: chatFontSizeCss(chatFontSize),
      ...(chatFontColor ? { color: `var(--mari-chat-resolved-text, ${chatFontColor})` } : {}),
    }),
    [chatFontSize, chatFontColor],
  );

  const extra = useMemo(() => {
    if (!message.extra) return {} as Record<string, any>;
    return typeof message.extra === "string" ? JSON.parse(message.extra) : message.extra;
  }, [message.extra]);
  const isConversationStart = extra.isConversationStart === true;
  const isHiddenFromAI = extra.hiddenFromAI === true;
  const conversationCallEvent =
    extra.conversationCallEvent &&
    typeof extra.conversationCallEvent === "object" &&
    !Array.isArray(extra.conversationCallEvent)
      ? (extra.conversationCallEvent as Record<string, unknown>)
      : null;
  const roleplayDmContext =
    isSystem && extra.roleplayDmContext && typeof extra.roleplayDmContext === "object"
      ? (extra.roleplayDmContext as { sourceChatName?: unknown; sourceChatId?: unknown })
      : null;
  const turnGameResult = useMemo<TurnGameResultRecord | null>(() => {
    if (
      !isSystem ||
      !extra.turnGameResult ||
      typeof extra.turnGameResult !== "object" ||
      Array.isArray(extra.turnGameResult)
    ) {
      return null;
    }
    const candidate = extra.turnGameResult as Record<string, unknown>;
    if (candidate.status !== "finished" && candidate.status !== "resigned") return null;
    const gameType = typeof candidate.gameType === "string" ? candidate.gameType.trim() : "";
    const gameLabel = typeof candidate.gameLabel === "string" ? candidate.gameLabel.trim() : "";
    if (!gameType && !gameLabel) return null;
    return {
      gameType,
      gameLabel,
      status: candidate.status,
      winnerName: typeof candidate.winnerName === "string" ? candidate.winnerName : null,
      resignedBy: typeof candidate.resignedBy === "string" ? candidate.resignedBy : null,
    };
  }, [isSystem, extra.turnGameResult]);
  const generationReplay = hasGenerationReplayDetails(extra.generationReplay) ? extra.generationReplay : null;
  const canRegenerate = !isUser || generationReplay !== null;
  const {
    summary: thinking,
    summaryUnavailable: reasoningSummaryUnavailable,
    hasReasoning,
  } = resolveMessageReasoningDisplay(extra);

  const chatContextActions = useChatContextMenuActions();
  const messageContextMenu = useContextMenu<void>({
    surface: "chat",
    disabled: editing || multiSelectMode || Boolean(hideActions && !(hasReasoning && !isUser)),
  });
  const avatarContextMenu = useContextMenu<{ anchorElement: HTMLElement | null }>({
    surface: "chat",
    disabled: editing || multiSelectMode,
  });
  const handleAvatarContextMenu = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      avatarContextMenu.open(event, { anchorElement: event.currentTarget });
    },
    [avatarContextMenu],
  );

  useEffect(() => {
    if (!hasReasoning) setShowThinking(false);
  }, [hasReasoning]);

  // New layout: the reasoning opens inline under the name ("Thought for Ns ›" by the time), as in Roleplay, and
  // fills in live while the reply streams. The toggle shows while a reply thinks, when picked in Settings >
  // Chatting > Message buttons, or once opened from ⋯; the old reasoning window stays for the classic layout.
  const ovThinkingOn = (overhaulDesktopShell || overhaulMobile) && hasReasoning && !isUser;
  const thinkingPicked = useMessageButtons("conversation").includes("thinking");
  const reasoningDurationMs =
    typeof extra.generationInfo?.reasoningDurationMs === "number" && extra.generationInfo.reasoningDurationMs > 0
      ? extra.generationInfo.reasoningDurationMs
      : null;
  const outputStarted =
    !!isStreaming && !!message.content?.trim() && message.content !== localizeUi("chat.message.thinking");
  const ovThinkingId = useId();
  const ovThinking = useThinkingToggle(
    !!isStreaming && ovThinkingOn,
    outputStarted,
    false,
    reasoningDurationMs,
    true,
    true,
  );
  const ovThinkingToggle =
    ovThinkingOn && (thinkingPicked || isStreaming || ovThinking.expanded) ? (
      <OvThinkingToggle
        label={ovThinking.durationLabel}
        expanded={ovThinking.expanded}
        pulsing={!!isStreaming && !outputStarted}
        controls={ovThinkingId}
        onToggle={() => ovThinking.setExpanded((value) => !value)}
      />
    ) : null;
  const ovThinkingText =
    ovThinkingOn && ovThinking.expanded ? (
      <OvThinkingText id={ovThinkingId} thinking={thinking} summaryUnavailable={reasoningSummaryUnavailable} />
    ) : null;
  const openThinking = ovThinkingOn ? () => ovThinking.setExpanded(true) : () => setShowThinking(true);

  const reactions = useMemo<MessageReaction[]>(
    () => (Array.isArray(extra.reactions) ? extra.reactions : []),
    [extra.reactions],
  );

  // Character / persona resolution
  const scopedCharacterMap = useMemo(() => {
    if (!characterMap) return null;
    if (!chatCharacterIds) return characterMap;
    const allowedIds = new Set(chatCharacterIds);
    if (message.characterId) allowedIds.add(message.characterId);
    return new Map(Array.from(characterMap).filter(([id]) => allowedIds.has(id)));
  }, [characterMap, chatCharacterIds, message.characterId]);

  const speakerCharacters = useMemo(
    () => buildAIVisibilityCharacters(chatCharacterIds, characterMap),
    [characterMap, chatCharacterIds],
  );

  const charInfo = message.characterId && scopedCharacterMap ? scopedCharacterMap.get(message.characterId) : null;
  const fallbackChatCharacterEntry = useMemo(() => {
    if (!scopedCharacterMap) return null;
    const orderedIds = chatCharacterIds?.length ? chatCharacterIds : Array.from(scopedCharacterMap.keys());
    for (const id of orderedIds) {
      const info = scopedCharacterMap.get(id);
      if (info) return { id, info };
    }
    return null;
  }, [chatCharacterIds, scopedCharacterMap]);
  const resolvedCharacterInfo =
    message.characterId !== null ? (charInfo ?? fallbackChatCharacterEntry?.info ?? null) : null;
  const primaryCharInfo =
    resolvedCharacterInfo ??
    (scopedCharacterMap
      ? (Array.from(scopedCharacterMap.values()).find((c): c is NonNullable<typeof c> => !!c) ?? null)
      : null);
  // Speaking character id for portable card://self/gallery refs. Mirrors
  // resolvedCharacterInfo exactly (same message.characterId gate + fallback),
  // so the resolved image and the shown name/avatar always belong to the same
  // character. Null for user/system messages — self never resolves there.
  const selfCharacterId =
    isUser || isSystem
      ? null
      : message.characterId
        ? charInfo
          ? message.characterId
          : (fallbackChatCharacterEntry?.id ?? message.characterId)
        : null;
  // Chat-wide filename index (group chats only): lets card://self refs fall
  // back to whichever chat character owns the file when the speaker doesn't.
  const galleryIndex = useChatGalleryFilenameIndex(chatCharacterIds);

  const msgPersona = isUser && extra.personaSnapshot ? extra.personaSnapshot : null;
  const userAvatar = isUser && !plainUserMessages ? userMessageAvatar(msgPersona, personaInfo) : null;
  const avatarUrl = isUser ? (userAvatar?.url ?? null) : (resolvedCharacterInfo?.avatarUrl ?? null);
  const personaAvatarCrop = userAvatar?.crop ?? null;
  const avatarCropStyle = isUser
    ? getAvatarCropStyle(personaAvatarCrop)
    : getAvatarCropStyle(resolvedCharacterInfo?.avatarCrop);
  const displayName = isUser
    ? plainUserMessages
      ? localizeUi("chat.settings.branchGraphSpeakerYou")
      : msgPersona
        ? (msgPersona.name ?? localizeUi("chat.settings.branchGraphSpeakerYou"))
        : (personaInfo?.name ?? localizeUi("chat.settings.branchGraphSpeakerYou"))
    : (primaryCharInfo?.name ?? localizeUi("chat.advancedMemory.speaker.assistant"));
  const nameColor = isUser
    ? plainUserMessages
      ? undefined
      : msgPersona
        ? msgPersona.nameColor
        : personaInfo?.nameColor
    : resolvedCharacterInfo?.nameColor;

  // Conversation-only cosmetic display name (convoDisplayName). This component only
  // ever mounts in Conversation mode, so reading it here can't leak into RP/Game.
  // It's read live (character map / chat persona), so renaming reflects on
  // existing messages. Identity and macros keep the base `name`; only the visible
  // label swaps. For personas we only have the *current* persona's live name, so we
  // never stamp it onto a different persona's historical messages.
  const convoDisplayName = isUser
    ? plainUserMessages
      ? undefined
      : !msgPersona || msgPersona.personaId === personaInfo?.id
        ? personaInfo?.convoDisplayName
        : undefined
    : primaryCharInfo?.convoDisplayName;
  const headerDisplayName = convoDisplayName && convoDisplayName.trim() ? convoDisplayName : displayName;
  const macroUserName = plainUserMessages
    ? "User"
    : msgPersona
      ? (msgPersona.name ?? "User")
      : (personaInfo?.name ?? "User");

  const macroContext = useMemo(
    () => ({
      variables: presetVariables,
      chatVariables,
      userName: macroUserName,
      persona: {
        name: macroUserName,
        description: plainUserMessages ? undefined : msgPersona ? msgPersona.description : personaInfo?.description,
        personality: plainUserMessages ? undefined : msgPersona ? msgPersona.personality : personaInfo?.personality,
        backstory: plainUserMessages ? undefined : msgPersona ? msgPersona.backstory : personaInfo?.backstory,
        appearance: plainUserMessages ? undefined : msgPersona ? msgPersona.appearance : personaInfo?.appearance,
        scenario: plainUserMessages ? undefined : msgPersona ? msgPersona.scenario : personaInfo?.scenario,
      },
      primaryCharacter: primaryCharInfo ?? { name: displayName },
      characters: scopedCharacterMap
        ? Array.from(scopedCharacterMap, ([id, character]) => ({ ...character, id }))
        : displayName
          ? [{ name: displayName }]
          : [],
      inactiveCharacterIds: parseChatMetadata(activeChatMetadata).inactiveCharacterIds,
    }),
    [
      activeChatMetadata,
      chatVariables,
      displayName,
      macroUserName,
      presetVariables,
      msgPersona,
      personaInfo?.appearance,
      personaInfo?.backstory,
      personaInfo?.description,
      personaInfo?.personality,
      personaInfo?.scenario,
      plainUserMessages,
      primaryCharInfo,
      scopedCharacterMap,
    ],
  );

  // Speak reads the message with its macros resolved like the display, so {{user}} is spoken as the name.
  const { data: ttsConfig } = useTTSConfig();
  const ttsEnabled = ttsConfig?.enabled ?? false;
  const spokenContent = useMemo(
    () =>
      ttsEnabled
        ? resolveMessageMacros(message.content, macroContext, {
            randomSeed: `${message.id}:${message.activeSwipeIndex ?? 0}`,
          })
        : message.content,
    [macroContext, message.activeSwipeIndex, message.content, message.id, ttsEnabled],
  );
  const speech = useMessageSpeech(message, characterMap, personaInfo, spokenContent);
  const speechAction = speech.enabled
    ? {
        speaking: speech.speaking,
        loading: speech.loading,
        hasContent: speech.hasContent,
        disabled: !speech.hasContent || speech.busyElsewhere,
        onToggle: speech.toggle,
      }
    : undefined;

  // #3164: seed display randomness by message identity. Without a seed every {{random}}/{{roll}}
  // re-rolls on every recompute, even for finished messages.
  const renderedContent = useMemo(() => {
    const randomSeed = `${message.id}:${message.activeSwipeIndex ?? 0}`;
    const resolveDisplayMacros = (value: string) => resolveMessageMacros(value, macroContext, { randomSeed });
    if (!isUser && !isSystem) {
      return resolveDisplayMacros(
        applyToAIOutput(message.content, {
          depth: messageDepth,
          resolveMacros: resolveDisplayMacros,
          scopedMode: scopedRegexMode,
          characterId: message.characterId,
        }),
      );
    }
    const userText = isUser
      ? applyToUserDisplay(message.content, message.extra, {
          depth: messageDepth,
          resolveMacros: resolveDisplayMacros,
          scopedMode: scopedRegexMode,
          characterId: message.characterId,
        })
      : message.content;
    return formatTextQuotes(resolveDisplayMacros(userText), quoteFormat);
  }, [
    applyToAIOutput,
    applyToUserDisplay,
    message.extra,
    isSystem,
    isUser,
    macroContext,
    message.activeSwipeIndex,
    message.characterId,
    message.content,
    message.id,
    messageDepth,
    quoteFormat,
    scopedRegexMode,
  ]);
  const renderedContentParts = useMemo(() => {
    if (!contentParts?.length) return null;
    const count = Math.max(1, Math.min(visiblePartCount ?? contentParts.length, contentParts.length));
    const rendered = contentParts.slice(0, count).map(({ text: part }, partIndex) => {
      const randomSeed = `${message.id}:${message.activeSwipeIndex ?? 0}:${partIndex}`;
      const resolveDisplayMacros = (value: string) => resolveMessageMacros(value, macroContext, { randomSeed });
      if (!isUser && !isSystem) {
        return resolveDisplayMacros(
          applyToAIOutput(part, {
            depth: messageDepth,
            resolveMacros: resolveDisplayMacros,
            scopedMode: scopedRegexMode,
            characterId: message.characterId,
          }),
        );
      }
      const userPart = isUser
        ? applyToUserDisplay(part, message.extra, {
            depth: messageDepth,
            resolveMacros: resolveDisplayMacros,
            scopedMode: scopedRegexMode,
            characterId: message.characterId,
          })
        : part;
      return formatTextQuotes(resolveDisplayMacros(userPart), quoteFormat);
    });
    const paragraphs: ConversationMessagePart[] = [];
    for (const [index, text] of rendered.entries()) {
      const { continuesParagraph, blankLinesBefore = 0 } = contentParts[index]!;
      if (continuesParagraph) {
        paragraphs[paragraphs.length - 1]!.text += "\n" + text;
        continue;
      }
      // The display scripts see each part alone, so they get the line breaks between two parts here. The built-in
      // Collapse Excess Newlines then works as it does in Bubbles. A script that writes text there keeps the count.
      let shownBlankLines = blankLinesBefore;
      if (blankLinesBefore > 1) {
        // One line break ends the part before, and each blank line adds one.
        const breaks = applyToAIOutput("\n".repeat(blankLinesBefore + 1), {
          depth: messageDepth,
          scopedMode: scopedRegexMode,
          characterId: message.characterId,
        });
        if (!breaks.trim()) shownBlankLines = Math.max(0, breaks.split("\n").length - 2);
      }
      paragraphs.push({ text, blankLinesBefore: shownBlankLines });
    }
    return paragraphs;
  }, [
    applyToAIOutput,
    applyToUserDisplay,
    message.extra,
    contentParts,
    isSystem,
    isUser,
    macroContext,
    message.activeSwipeIndex,
    message.characterId,
    message.id,
    messageDepth,
    quoteFormat,
    scopedRegexMode,
    visiblePartCount,
  ]);
  const showTranslationOnly =
    translationDisplayOnly &&
    !!translatedText &&
    !isTranslating &&
    (translationSource === renderedContent || translationSource === message.content);
  const displayedContent = showTranslationOnly ? translatedText : renderedContent;
  const displayedContentParts = showTranslationOnly ? null : renderedContentParts;

  // Attachment removal
  const qc = useQueryClient();
  const handleRemoveAttachment = useCallback(
    async (index: number) => {
      const current = (extra.attachments as any[]) ?? [];
      const updated = current.filter((_: any, i: number) => i !== index);
      const msgKey = chatKeys.messages(message.chatId);
      const previous = qc.getQueryData<InfiniteData<Message[]>>(msgKey);
      qc.setQueryData<InfiniteData<Message[]>>(msgKey, (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) =>
            page.map((m) => {
              if (m.id !== message.id) return m;
              const ex = typeof m.extra === "string" ? JSON.parse(m.extra) : (m.extra ?? {});
              return { ...m, extra: { ...ex, attachments: updated } } as Message;
            }),
          ),
        };
      });
      try {
        await api.patch(`/chats/${message.chatId}/messages/${message.id}/extra`, { attachments: updated });
      } catch (err) {
        qc.setQueryData(msgKey, previous);
        toastError(err, localizeUi("ui.chat.conversationmessage.failedToRemoveAttachment"));
      } finally {
        await qc.invalidateQueries({ queryKey: msgKey });
      }
    },
    [extra.attachments, message.chatId, message.id, qc, localizeUi],
  );

  // Reactions
  // Persist a new reactions array for this message; optimistic, then PATCH extra
  // (mirrors handleRemoveAttachment). Character reactions are applied server-side.
  const applyReactions = useCallback(
    async (next: MessageReaction[]) => {
      const msgKey = chatKeys.messages(message.chatId);
      const previous = qc.getQueryData<InfiniteData<Message[]>>(msgKey);
      qc.setQueryData<InfiniteData<Message[]>>(msgKey, (old) => {
        if (!old) return old;
        return {
          ...old,
          pages: old.pages.map((page) =>
            page.map((m) => {
              if (m.id !== message.id) return m;
              const ex = typeof m.extra === "string" ? JSON.parse(m.extra) : (m.extra ?? {});
              return { ...m, extra: { ...ex, reactions: next } } as Message;
            }),
          ),
        };
      });
      try {
        await api.patch(`/chats/${message.chatId}/messages/${message.id}/extra`, { reactions: next });
      } catch (err) {
        qc.setQueryData(msgKey, previous);
        toastError(err, localizeUi("ui.chat.conversationmessage.failedToUpdateReaction"));
      } finally {
        await qc.invalidateQueries({ queryKey: msgKey });
      }
    },
    [message.chatId, message.id, qc, localizeUi],
  );

  // Toggle the human's reaction. `target` aims it at one grouped speaker segment
  // (issue #3210); omitted, it applies to the whole message.
  const handleToggleReaction = useCallback(
    (emoji: string, imageUrl: string | null, target?: ReactionSegmentTarget) =>
      applyReactions(toggleReaction(reactions, emoji, USER_REACTOR, imageUrl, target)),
    [applyReactions, reactions],
  );

  // Resolve a reactor id to a display name for the chip tooltips.
  const resolveReactorName = useCallback(
    (reactorId: string) =>
      reactorId === USER_REACTOR
        ? localizeUi("chat.settings.branchGraphSpeakerYou")
        : (scopedCharacterMap?.get(reactorId)?.name ?? localizeUi("chat.notifications.someone")),
    [scopedCharacterMap, localizeUi],
  );

  // Toggle the user's membership in an existing reaction entry (chip click) —
  // re-targets the entry's own segment so orphaned entries toggle themselves.
  const handleToggleReactionEntry = useCallback(
    (reaction: MessageReaction) =>
      handleToggleReaction(reaction.emoji, reaction.imageUrl ?? null, reactionTargetOf(reaction)),
    [handleToggleReaction],
  );

  const handleRemoveCharacterReaction = useCallback(
    (reaction: MessageReaction) => applyReactions(removeCharacterReaction(reactions, reaction)),
    [applyReactions, reactions],
  );

  // Speaker-segment parsing (for grouped / group-in-bubble)
  // Built as a pair in one pass: CharInfo carries no id, and grouped segments
  // need the speaker's id to resolve portable card://self gallery refs.
  const { charByName, charIdByName } = useMemo(() => {
    if (!scopedCharacterMap) return { charByName: null, charIdByName: null };
    const byName = new Map<string, NonNullable<ReturnType<CharacterMap["get"]>>>();
    const idByName = new Map<string, string>();
    for (const [id, v] of scopedCharacterMap) {
      if (v) {
        const aliases = [v.name, v.convoDisplayName].filter(
          (name): name is string => typeof name === "string" && name.trim().length > 0,
        );
        for (const alias of aliases) {
          const key = normalizeTextForMatch(alias);
          if (id === message.characterId || !byName.has(key)) {
            byName.set(key, v);
            idByName.set(key, id);
          }
        }
      }
    }
    return { charByName: byName, charIdByName: idByName };
  }, [scopedCharacterMap, message.characterId]);

  const mentionNames = useMemo(() => {
    if (!scopedCharacterMap) return [] as string[];
    const names: string[] = [];
    for (const [, v] of scopedCharacterMap) {
      if (v?.name) names.push(v.name);
      if (v?.convoDisplayName?.trim()) names.push(v.convoDisplayName);
    }
    return names;
  }, [scopedCharacterMap]);

  const groupedSegments = useMemo(() => {
    if (isUser || !displayedContent) return null;
    const knownNames = charByName ? new Set(charByName.keys()) : new Set<string>();
    const leadingCharacter = message.characterId ? scopedCharacterMap?.get(message.characterId) : null;
    const leadingSpeaker = leadingCharacter?.convoDisplayName?.trim() || leadingCharacter?.name || null;
    return parseGroupedSpeakerSegments(displayedContent, knownNames, leadingSpeaker);
  }, [isUser, displayedContent, charByName, message.characterId, scopedCharacterMap]);

  // Segment-targeted reactions render inline under their speaker's segment; the
  // remainder (whole-message entries + orphans from a re-segmentation) keeps the
  // block-bottom row. The grouped layout is the only surface with per-segment
  // rows, so while it isn't rendered (editing, no parseable segments) every
  // reaction belongs to the bottom row — otherwise segment chips would vanish.
  const groupedLayoutActive = !!groupedSegments && !editing && !isUser;
  const { segmentReactions, messageReactions } = useMemo(
    () => splitReactionsBySegment(reactions, groupedLayoutActive ? groupedSegments : null),
    [reactions, groupedLayoutActive, groupedSegments],
  );

  // Add/toggle the user's reaction on one grouped speaker segment (per-segment
  // picker). If the user's same-emoji reaction to this speaker is stranded as an
  // orphan (stale segment target from another swipe's layout or an edit), move it
  // to the picked segment instead of stacking a second entry — unless this pick
  // is a plain toggle-off of a reaction already on the target segment.
  const handlePickSegmentReaction = useCallback(
    (target: ReactionSegmentTarget, emoji: string, imageUrl: string | null) => {
      const targetHasUser = (segmentReactions?.[target.segment] ?? []).some(
        (reaction) => reaction.emoji === emoji && reaction.by.includes(USER_REACTOR),
      );
      const orphan = targetHasUser ? undefined : findRetargetableUserReaction(messageReactions, emoji, target);
      const base = orphan ? toggleReaction(reactions, emoji, USER_REACTOR, null, reactionTargetOf(orphan)) : reactions;
      return applyReactions(toggleReaction(base, emoji, USER_REACTOR, imageUrl, target));
    },
    [applyReactions, messageReactions, reactions, segmentReactions],
  );

  // Staggered reveal for multi-speaker segments
  const segmentCount = groupedSegments?.length ?? 0;
  const prevContentRef = useRef(displayedContent);
  const prevTranslationOnlyRef = useRef(showTranslationOnly);
  const initialRenderRef = useRef(true);
  const [internalVisibleSegments, setInternalVisibleSegments] = useState(segmentCount);

  useEffect(() => {
    if (initialRenderRef.current) {
      initialRenderRef.current = false;
      setInternalVisibleSegments(segmentCount);
      prevContentRef.current = displayedContent;
      prevTranslationOnlyRef.current = showTranslationOnly;
      return;
    }
    if (prevTranslationOnlyRef.current !== showTranslationOnly) {
      prevTranslationOnlyRef.current = showTranslationOnly;
      prevContentRef.current = displayedContent;
      setInternalVisibleSegments(segmentCount);
      return;
    }
    if (displayedContent !== prevContentRef.current && segmentCount > 1) {
      prevContentRef.current = displayedContent;
      setInternalVisibleSegments(1);
      let count = 1;
      const reveal = () => {
        count++;
        setInternalVisibleSegments(count);
      };
      const timers: ReturnType<typeof setTimeout>[] = [];
      for (let i = 1; i < segmentCount; i++) timers.push(setTimeout(reveal, i * 1500));
      return () => timers.forEach(clearTimeout);
    }
    setInternalVisibleSegments(segmentCount);
    prevContentRef.current = displayedContent;
    prevTranslationOnlyRef.current = showTranslationOnly;
  }, [displayedContent, segmentCount, showTranslationOnly]);
  const visibleSegments =
    segmentCount > 0 ? Math.max(1, Math.min(visibleSegmentCount ?? internalVisibleSegments, segmentCount)) : 0;

  // Hidden from AI
  const isHiddenExpanded =
    isHiddenFromAI && (!collapseHiddenMessages || manuallyExpandedHidden || editing || !!isStreaming);
  const isHiddenCollapsed = isHiddenFromAI && collapseHiddenMessages && !isHiddenExpanded;
  const hiddenFromAIHeader = isHiddenFromAI ? (
    <HiddenFromAIConversationButton
      canCollapse={collapseHiddenMessages}
      isHiddenExpanded={isHiddenExpanded}
      onExpand={() => setManuallyExpandedHidden((v) => !v)}
    />
  ) : null;

  // Edit
  const editSourceContent = originalContent ?? message.content;
  const formattedEditSourceContent = useMemo(
    () => formatTextQuotes(editSourceContent, quoteFormat),
    [editSourceContent, quoteFormat],
  );
  const editValueRef = useRef(editValue);
  editValueRef.current = editValue;

  const startEditing = useCallback(() => {
    editSwipeIndexRef.current = message.activeSwipeIndex ?? null;
    setEditing(true);
    setEditValue(formattedEditSourceContent);
    requestAnimationFrame(() => {
      const el = editRef.current;
      if (el) {
        el.style.height = "auto";
        el.style.height = `${Math.min(el.scrollHeight, 300)}px`;
        el.focus();
        // The caret at the end, where you keep typing (QC p6-04).
        el.setSelectionRange(el.value.length, el.value.length);
        el.scrollTop = el.scrollHeight;
      }
    });
  }, [formattedEditSourceContent, message.activeSwipeIndex]);

  const handleSaveEdit = useCallback(() => {
    if (editSwipeIndexRef.current !== null && editSwipeIndexRef.current !== (message.activeSwipeIndex ?? null)) {
      editSwipeIndexRef.current = null;
      setEditing(false);
      return;
    }
    const val = formatTextQuotes(editValueRef.current, quoteFormat);
    if (val.trim().length > 0 && val !== formattedEditSourceContent) onEdit?.(message.id, val);
    editSwipeIndexRef.current = null;
    setEditing(false);
  }, [formattedEditSourceContent, message.activeSwipeIndex, message.id, onEdit, quoteFormat]);

  const handleCancelEdit = useCallback(() => {
    editSwipeIndexRef.current = null;
    setEditing(false);
  }, []);

  const handleSetActiveSwipe = useCallback(
    (messageId: string, index: number) => {
      if (index === message.activeSwipeIndex) return;
      editSwipeIndexRef.current = null;
      setEditing(false);
      onSetActiveSwipe?.(messageId, index);
    },
    [message.activeSwipeIndex, onSetActiveSwipe],
  );

  useEffect(() => {
    if (!editing) return;
    if (editSwipeIndexRef.current === null) return;
    if (editSwipeIndexRef.current !== (message.activeSwipeIndex ?? null)) {
      editSwipeIndexRef.current = null;
      setEditing(false);
    }
  }, [editing, message.activeSwipeIndex]);

  const handleStartEdit = useCallback(() => {
    if (onEditClick) onEditClick();
    else startEditing();
  }, [onEditClick, startEditing]);

  useEffect(() => {
    if (!onEdit) return;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ messageId?: string }>).detail;
      if (detail?.messageId !== message.id) return;
      handleStartEdit();
    };
    window.addEventListener("marinara:start-edit-message", handler);
    return () => window.removeEventListener("marinara:start-edit-message", handler);
  }, [message.id, onEdit, handleStartEdit]);

  // Copy / translate
  const handleCopy = useCallback(async () => {
    // "Copied" only once it really is: the clipboard can refuse (no focus, insecure page).
    if (!(await copyToClipboard(displayedContent))) {
      toast.error(localizeUi("markdown.copyFailed"));
      return;
    }
    setCopied(true);
    // Through the reply queue, so a "[name] replied" said at the same moment is not overwritten.
    queueAnnouncement(localizeUi("markdown.copied"));
    setTimeout(() => setCopied(false), 1500);
  }, [displayedContent, localizeUi]);

  const handleTranslate = useCallback(
    () => translate(message.id, renderedContent, message.chatId, [message.content]),
    [message.content, message.id, message.chatId, renderedContent, translate],
  );

  // Mobile tap (show actions / multi-select)
  const handleMobileTap = useCallback(
    (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("button, a, textarea")) return;
      if (matchesMediaQuery(COARSE_POINTER_QUERY) && hasActiveTextSelection()) return;
      if (multiSelectMode) {
        onToggleSelect?.({
          messageId: message.id,
          orderIndex: messageOrderIndex ?? 0,
          checked: !isSelected,
          shiftKey: e.shiftKey,
        });
        return;
      }
      if (!matchMedia("(pointer: coarse)").matches) return;
      if (!overhaulMobile) setShowActions((v) => !v);
    },
    [isSelected, message.id, messageOrderIndex, multiSelectMode, onToggleSelect, overhaulMobile],
  );
  const longPress = useLongPress(openMobileSheet, overhaulMobile && !multiSelectMode && !editing);

  // Effects
  useEffect(() => {
    setManuallyExpandedHidden(false);
  }, [message.id]);
  useEffect(() => {
    if (!isHiddenFromAI || !collapseHiddenMessages) setManuallyExpandedHidden(false);
  }, [collapseHiddenMessages, isHiddenFromAI]);
  useEffect(() => {
    if (!generationReplay) setShowGenerationReplay(false);
  }, [generationReplay]);
  useEffect(() => {
    if (!showActions) return;
    const handleTouch = (e: TouchEvent) => {
      if (
        e.target instanceof Element &&
        e.target.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [data-chat-floating-panel]')
      )
        return;
      if (msgRef.current && !msgRef.current.contains(e.target as Node)) setShowActions(false);
    };
    document.addEventListener("touchstart", handleTouch);
    return () => document.removeEventListener("touchstart", handleTouch);
  }, [showActions]);

  // Bubble-specific derived values
  const streamingBubbleDraftContent =
    isBubbleStyle && !!isStreaming && displayedContentParts?.length
      ? displayedContentParts.map((part) => part.text).join("\n\n")
      : null;
  const shouldHideUserAvatar = (isUser && !!hideUserAvatar) || (isBubbleStyle && isUser);
  const bubbleCornerClass = isUser
    ? bubbleGroupPosition === "single"
      ? "rounded-2xl"
      : bubbleGroupPosition === "first"
        ? "rounded-2xl rounded-br-md"
        : bubbleGroupPosition === "middle"
          ? "rounded-2xl rounded-r-md"
          : "rounded-2xl rounded-tr-md"
    : bubbleGroupPosition === "single"
      ? "rounded-2xl"
      : bubbleGroupPosition === "first"
        ? "rounded-2xl rounded-bl-md"
        : bubbleGroupPosition === "middle"
          ? "rounded-2xl rounded-l-md"
          : "rounded-2xl rounded-tl-md";

  const avatarMenuItems = useMemo<ContextMenuItem[]>(() => {
    const pos = avatarContextMenu.menu;
    if (!pos) return [];
    const anchor = { x: pos.x, y: pos.y, element: pos.data.anchorElement };
    const ui = useUIStore.getState();
    const items: ContextMenuItem[] = [];
    if (isUser) {
      const player = chatContextActions?.activePlayerCard ?? null;
      if (player) {
        items.push({
          label: localizeUi("ui.contextMenu.editValue1", { value1: player.name }),
          icon: <Pencil size="0.75rem" />,
          onSelect: () => {
            if (player.library === "persona") ui.openPersonaDetail(player.id);
            else ui.openCharacterDetail(player.id);
          },
        });
      }
      if (avatarUrl) {
        items.push({
          label: localizeUi("ui.contextMenu.viewFullAvatar"),
          icon: <Eye size="0.75rem" />,
          dividerBefore: items.length > 0,
          onSelect: () => setImageLightbox({ url: avatarUrl }),
        });
      }
      if (chatContextActions) {
        items.push({
          label: localizeUi("ui.contextMenu.swapPersona"),
          icon: <VenetianMask size="0.75rem" />,
          dividerBefore: items.length > 0,
          onSelect: () => chatContextActions.openSwapPersona(anchor),
        });
      }
    } else {
      const charId =
        message.characterId !== null
          ? charInfo
            ? message.characterId
            : (fallbackChatCharacterEntry?.id ?? null)
          : null;
      if (charId) {
        items.push({
          label: localizeUi("ui.contextMenu.editValue1", { value1: displayName }),
          icon: <Pencil size="0.75rem" />,
          onSelect: () => ui.openCharacterDetail(charId),
        });
      }
      if (avatarUrl) {
        items.push({
          label: localizeUi("ui.contextMenu.viewFullAvatar"),
          icon: <Eye size="0.75rem" />,
          dividerBefore: items.length > 0,
          onSelect: () => setImageLightbox({ url: avatarUrl }),
        });
      }
      if (chatContextActions) {
        items.push({
          label: localizeUi("ui.contextMenu.manageCharacters"),
          icon: <Users size="0.75rem" />,
          dividerBefore: items.length > 0,
          onSelect: () => chatContextActions.openManageCharacters(anchor),
        });
      }
    }
    return items;
  }, [
    avatarContextMenu.menu,
    avatarUrl,
    charInfo,
    chatContextActions,
    displayName,
    fallbackChatCharacterEntry?.id,
    isUser,
    localizeUi,
    message.characterId,
  ]);

  // Build shared render context
  // Convo-only: clicking an avatar opens the about-me viewer for that identity.
  // The component only mounts in conversation mode, so this never applies elsewhere.
  const aboutMeIdentity = msgPersona?.personaId
    ? { id: msgPersona.personaId, source: msgPersona.source ?? ("persona" as const) }
    : personaInfo;
  const aboutMeCharacterInfo = isUser
    ? aboutMeIdentity?.source === "character"
      ? personaInfo?.source === "character" && personaInfo.id === aboutMeIdentity.id
        ? personaInfo
        : (characterMap?.get(aboutMeIdentity.id) ?? null)
      : null
    : message.characterId && charInfo
      ? charInfo
      : null;
  const aboutMeTarget: { kind: "character" | "persona"; id: string } | null = isUser
    ? aboutMeIdentity
      ? {
          kind: aboutMeIdentity.source === "character" ? "character" : "persona",
          id: aboutMeIdentity.id,
        }
      : null
    : message.characterId
      ? { kind: "character", id: message.characterId }
      : null;
  const onOpenAboutMe = aboutMeTarget
    ? (anchor: DOMRect) =>
        useUIStore.getState().openModal("about-me-viewer", {
          ...aboutMeTarget,
          anchorRect: {
            top: anchor.top,
            left: anchor.left,
            right: anchor.right,
            bottom: anchor.bottom,
            width: anchor.width,
            height: anchor.height,
          },
          avatarUrl,
          avatarCrop: isUser ? personaAvatarCrop : (resolvedCharacterInfo?.avatarCrop ?? null),
          displayName: headerDisplayName,
          nameColor: nameColor ?? null,
          status: aboutMeTarget.kind === "character" ? (aboutMeCharacterInfo?.conversationStatus ?? null) : null,
          activity: aboutMeTarget.kind === "character" ? (aboutMeCharacterInfo?.conversationActivity ?? null) : null,
        })
    : undefined;

  const ctx: MessageRenderContext = {
    message,
    extra,
    isUser,
    isGrouped: !!isGrouped,
    displayName: headerDisplayName,
    // Only the small portrait uses the preview. About Me and the full viewer keep the original.
    avatarUrl: isUser ? avatarUrl : avatarPreviewSrc(avatarUrl, "icon", resolvedCharacterInfo?.avatarCrop),
    avatarCropStyle,
    avatarCornerClass: conversationAvatarShape === "square" ? "rounded-lg" : "rounded-full",
    nameColor,
    // One colour per persona: the same as its Chat settings row and its Library card (fix round 3, D).
    avatarPaint:
      isUser && !plainUserMessages
        ? personaPaint({ id: msgPersona?.personaId ?? personaInfo?.id, name: displayName, nameColor })
        : undefined,
    onOpenAboutMe,
    mentionNames,
    charByName,
    charIdByName,
    selfCharacterId,
    galleryIndex,
    quoteFormat,
    renderedContent: displayedContent,
    renderedContentParts: displayedContentParts,
    emojiMap: emojiMap ?? EMPTY_CUSTOM_EMOJI_MAP,
    stickerMap: stickerMap ?? EMPTY_CUSTOM_STICKER_MAP,
    groupedSegments,
    visibleSegments,
    streamingBubbleDraftContent,
    isStreaming,
    editing,
    editValue,
    editRef,
    onEditValueChange: setEditValue,
    onSaveEdit: handleSaveEdit,
    onCancelEdit: handleCancelEdit,
    isHiddenFromAI,
    isHiddenCollapsed,
    hiddenFromAIHeader,
    onExpandHidden: () => setManuallyExpandedHidden(true),
    showActions,
    forceShowActions,
    hideActions,
    noHoverGroup,
    hideTimestamp,
    hideUserAvatar,
    showMessageNumbers,
    messageIndex,
    copied,
    isGuided,
    regenerateButtonTitle,
    regenerateGuidedClass,
    hasReasoning,
    reasoningSummaryUnavailable,
    thinkingButtonRef,
    generationReplay,
    canRegenerate,
    isLastAssistantMessage,
    translatedText,
    isTranslating,
    showTranslationOnly,
    hasSwipes: (message.swipeCount ?? 0) > 1,
    swipeCount: message.swipeCount ?? 0,
    multiSelectMode,
    isSelected,
    onToggleSelect:
      multiSelectMode && onToggleSelect
        ? () =>
            onToggleSelect({
              messageId: message.id,
              orderIndex: messageOrderIndex ?? 0,
              checked: !isSelected,
              shiftKey: false,
            })
        : undefined,
    handleMobileTap,
    onCopy: handleCopy,
    onTranslate: handleTranslate,
    onStartEdit: handleStartEdit,
    onImageOpen: (url, prompt, galleryId) => setImageLightbox({ url, prompt, galleryId }),
    onAvatarContextMenu: handleAvatarContextMenu,
    onRemoveAttachment: handleRemoveAttachment,
    onSetActiveSwipe: handleSetActiveSwipe,
    onRegenerate,
    onToggleHiddenFromAI,
    onPeekPrompt: onPeekPrompt ? () => onPeekPrompt(message.id) : undefined,
    onDelete,
    onShowGenerationReplay: () => setShowGenerationReplay(true),
    onShowThinking: openThinking,
    thinkingToggle: ovThinkingToggle,
    thinkingText: ovThinkingText,
    onPickReaction: handleToggleReaction,
    segmentReactions,
    resolveReactorName,
    onPickSegmentReaction: handlePickSegmentReaction,
    onToggleReactionEntry: handleToggleReactionEntry,
    onRemoveCharacterReaction: handleRemoveCharacterReaction,
    messageTextStyle,
    isBubbleStyle,
    bubbleGroupPosition,
    bubbleCornerClass,
    shouldHideUserAvatar,
  };

  // Reaction chip row
  // Rendered by the shell as a sibling of the message row, OUTSIDE the
  // [data-card-css] container, so a character's bubble theme can't restyle it.
  // Sits before the revealable action row, indented under the message body
  // and right-aligned for user bubbles.
  // Holds the whole-message reactions; segment-targeted ones render inline under
  // their segment inside the grouped layout instead.
  const reactionRow =
    messageReactions.length > 0 && !isHiddenCollapsed ? (
      <div
        className={cn("mari-message-reactions-row pb-1", isBubbleStyle && isUser ? "flex justify-end" : "pl-14")}
        // Phones drop the line layout's picture column; the row then starts where the text does (overhaul-mobile.css).
        data-layout={isBubbleStyle ? "bubble" : "line"}
      >
        <MessageReactions
          reactions={messageReactions}
          resolveReactorName={resolveReactorName}
          onToggle={handleToggleReactionEntry}
          onRemoveCharacter={handleRemoveCharacterReaction}
        />
      </div>
    ) : null;

  // Shared modals (portals, rendered outside the layout)
  const modals = (
    <>
      {showThinking && hasReasoning && (
        <MessageThinkingModal
          thinking={thinking}
          summaryUnavailable={reasoningSummaryUnavailable}
          onClose={() => setShowThinking(false)}
          restoreFocusRef={thinkingButtonRef}
        />
      )}
      {generationReplay && (
        <GenerationReplayDetailsModal
          open={showGenerationReplay}
          replay={generationReplay}
          message={message}
          guideTargets={
            charIdByName && hasPartBySomeoneElse(message.content, message.characterId, charIdByName)
              ? undefined
              : speakerCharacters
          }
          onClose={() => setShowGenerationReplay(false)}
        />
      )}
      {imageLightbox?.galleryId ? (
        // Generated images saved to the chat gallery get the shared lightbox, which can regenerate them (#7767).
        <ChatImageLightbox
          image={{
            id: imageLightbox.galleryId,
            chatId: message.chatId,
            filePath: "",
            prompt: imageLightbox.prompt ?? "",
            provider: "",
            model: "",
            width: null,
            height: null,
            createdAt: message.createdAt,
            url: imageLightbox.url,
          }}
          pinEnabled={false}
          regenerate={{ messageId: message.id }}
          onClose={() => setImageLightbox(null)}
        />
      ) : null}
      {imageLightbox &&
        !imageLightbox.galleryId &&
        createPortal(
          <ConversationMessageLightbox
            url={imageLightbox.url}
            prompt={imageLightbox.prompt}
            onClose={() => setImageLightbox(null)}
          />,
          document.body,
        )}
    </>
  );

  if (isSystem) {
    if (turnGameResult) {
      return (
        <TurnGameResultCard
          result={turnGameResult}
          text={message.content}
          messageId={message.id}
          messageRef={msgRef}
          className={cn(multiSelectMode && isSelected && cn("rounded-lg", MESSAGE_SELECTION_SURFACE_CLASS))}
          showActions={showActions}
          onClick={handleMobileTap}
          onDelete={!multiSelectMode && onDelete ? () => onDelete(message.id) : undefined}
          selection={
            multiSelectMode && onToggleSelect
              ? {
                  selected: !!isSelected,
                  onToggle: () =>
                    onToggleSelect({
                      messageId: message.id,
                      orderIndex: messageOrderIndex ?? 0,
                      checked: !isSelected,
                      shiftKey: false,
                    }),
                }
              : undefined
          }
        />
      );
    }
    if (roleplayDmContext) {
      return (
        <RoleplayDmContextCard
          sourceChatName={
            typeof roleplayDmContext.sourceChatName === "string" ? roleplayDmContext.sourceChatName : null
          }
          openChatId={typeof roleplayDmContext.sourceChatId === "string" ? roleplayDmContext.sourceChatId : null}
          text={message.content}
          messageId={message.id}
          messageRef={msgRef}
          className={cn(multiSelectMode && isSelected && cn("rounded-lg", MESSAGE_SELECTION_SURFACE_CLASS))}
          showActions={showActions}
          onClick={handleMobileTap}
          onDelete={!multiSelectMode && onDelete ? () => onDelete(message.id) : undefined}
          selection={
            multiSelectMode && onToggleSelect
              ? {
                  selected: !!isSelected,
                  onToggle: () =>
                    onToggleSelect({
                      messageId: message.id,
                      orderIndex: messageOrderIndex ?? 0,
                      checked: !isSelected,
                      shiftKey: false,
                    }),
                }
              : undefined
          }
        />
      );
    }
    if (conversationCallEvent) {
      const status = typeof conversationCallEvent.status === "string" ? conversationCallEvent.status : "";
      const duration = formatCallDuration(conversationCallEvent.durationMs, localizeUi);
      const timestamp = formatClockTime(message.createdAt);
      const title =
        status === "ended"
          ? localizeUi("ui.chat.conversationmessage.callEnded")
          : status === "declined"
            ? localizeUi("ui.chat.conversationmessage.callDeclined")
            : status === "missed"
              ? localizeUi("ui.chat.conversationmessage.missedCall")
              : status === "ringing"
                ? localizeUi("ui.chat.conversationmessage.incomingCall")
                : localizeUi("ui.chat.conversationmessage.callStarted");
      const subtitle =
        status === "ended" && duration
          ? `${duration}${timestamp ? ` - ${timestamp}` : ""}`
          : timestamp || message.content;
      const Icon =
        status === "ended" || status === "declined" || status === "missed"
          ? PhoneOff
          : status === "ringing"
            ? PhoneIncoming
            : Phone;
      const iconClass =
        status === "ended" || status === "declined" || status === "missed"
          ? "text-[var(--muted-foreground)]"
          : "text-emerald-400";

      return (
        <div
          ref={msgRef}
          className={cn(
            "group flex justify-center px-4 py-2",
            multiSelectMode && isSelected && cn("rounded-lg", MESSAGE_SELECTION_SURFACE_CLASS),
          )}
          onClick={handleMobileTap}
          // New layout on touch: hold the call card for Delete, like every other message.
          {...longPress}
        >
          <div className="relative w-full max-w-xl">
            {/* Hidden, the corner Delete takes no taps; the new layout on touch uses the hold sheet instead. */}
            {!multiSelectMode && onDelete && !overhaulMobile && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(message.id);
                }}
                className={cn(
                  "absolute -right-1 -top-1 rounded-md p-1 text-[var(--muted-foreground)]/30 opacity-0 transition-all hover:bg-[var(--accent)] hover:text-[var(--foreground)] group-hover:opacity-100",
                  showActions
                    ? "pointer-events-auto opacity-100"
                    : "pointer-events-none [@media(hover:hover)]:group-hover:pointer-events-auto",
                )}
                title={localizeUi("lorebook.editor.batch.delete")}
              >
                <Trash2 size="0.75rem" />
              </button>
            )}
            {overhaulMobile && mobileSheetOpen && (
              <OvMobileMessageSheet
                chatId={message.chatId}
                messageId={message.id}
                swipeIndex={0}
                swipeCount={1}
                copied={copied}
                onCopy={handleCopy}
                more={
                  onDelete ? (
                    <div className="mari-message-actions grid">
                      <button
                        type="button"
                        onClick={() => onDelete(message.id)}
                        aria-label={localizeUi("lorebook.editor.batch.delete")}
                        title={localizeUi("lorebook.editor.batch.delete")}
                        className="flex items-center text-[var(--destructive)]"
                      >
                        <Trash2 size="0.875rem" />
                      </button>
                    </div>
                  ) : null
                }
                onClose={closeMobileSheet}
              />
            )}
            <div className="flex items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/90 px-4 py-3 text-left shadow-sm">
              <Icon size="1.25rem" className={cn("shrink-0", iconClass)} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-[var(--foreground)]">{title}</div>
                <div className="truncate text-xs text-[var(--marinara-chat-chrome-panel-muted)]">{subtitle}</div>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <>
        <SystemMessage
          message={message}
          messageRef={msgRef}
          editing={editing}
          copied={copied}
          showActions={showActions || !!forceShowActions}
          multiSelectMode={multiSelectMode}
          isSelected={isSelected}
          hiddenFromAI={isHiddenFromAI}
          fontSize={chatFontSize}
          onClick={handleMobileTap}
          onCopy={handleCopy}
          onEdit={onEdit ? handleStartEdit : undefined}
          onBranch={onBranch ? () => onBranch(message.id) : undefined}
          onToggleHiddenFromAI={
            onToggleHiddenFromAI ? () => onToggleHiddenFromAI(message.id, isHiddenFromAI) : undefined
          }
          onDelete={onDelete ? () => onDelete(message.id) : undefined}
        >
          {editing ? (
            <ConversationMessageEditForm
              editRef={editRef}
              editValue={editValue}
              onValueChange={setEditValue}
              onSave={handleSaveEdit}
              onCancel={handleCancelEdit}
              messageTextStyle={messageTextStyle}
              quoteFormat={quoteFormat}
            />
          ) : (
            <RoleplayMessagePreview content={displayedContent} />
          )}
        </SystemMessage>
        {modals}
      </>
    );
  }

  const sceneInvitation =
    !isUser && !isStreaming && !editing && !isHiddenCollapsed && extra.sceneRequest ? (
      <ConversationSceneInvitation chatId={message.chatId} request={extra.sceneRequest} />
    ) : null;
  // What this reply passed on to the linked Roleplay (#10825, #10870).
  const passedTo =
    !isUser && !isStreaming && !editing && !isHiddenCollapsed ? (
      <ConversationPassedToCards
        chatId={message.chatId}
        messageId={message.id}
        extra={extra as Record<string, unknown>}
      />
    ) : null;
  // A text sent from the Roleplay with /dm links back to it, whether or not a story card came with it.
  const textedFromRoleplay =
    isUser &&
    extra.roleplayDmOrigin?.fromPersona === true &&
    typeof extra.roleplayDmOrigin.sourceChatId === "string" ? (
      <TextedFromRoleplayCard sourceChatId={extra.roleplayDmOrigin.sourceChatId} />
    ) : null;

  // Conversation replies show no model label, so the marker gets its own line under the reply (#7697).
  const fallback = isUser ? null : extra.generationInfo?.fallback;

  // Theme hooks, the same as roleplay messages carry (see lib/message-hooks.ts).
  const messageHookProps = messageHooks({
    role: message.role,
    characterId: isUser ? null : message.characterId,
    characterName: displayName,
    index: messageIndex,
    generationMs: extra.generationInfo?.durationMs,
    latest: !!isLastAssistantMessage && !isUser,
    streaming: !!isStreaming,
  });

  // ── Grouped multi-speaker layout ──
  if (groupedLayoutActive) {
    return (
      <>
        {textedFromRoleplay}
        <ConversationMessageGrouped
          ctx={ctx}
          msgRef={msgRef}
          reactionRow={reactionRow}
          hooks={messageHookProps}
          speech={speechAction}
        />
        <GenerationFallbackMarker fallback={fallback} className="flex w-fit px-4" />
        {replyCheckup && <div className="px-4">{replyCheckup}</div>}
        {sceneInvitation}
        {passedTo}
        {modals}
      </>
    );
  }

  // Main layout (bubble or line)
  return (
    <>
      {textedFromRoleplay}
      <div
        ref={msgRef}
        className={cn("min-w-0", !noHoverGroup && "group")}
        tabIndex={0}
        data-message-id={message.id}
        {...messageHookProps.attrs}
        style={messageHookProps.style}
        aria-busy={isStreaming || undefined}
        data-message-role={message.role}
        onClick={handleMobileTap}
        {...longPress}
        // Right-clicking the text opens the message's ⋯ menu at the pointer (Settings > Right-click context menus).
        onContextMenu={(event) => {
          longPress.onContextMenu?.(event);
          if (overhaulMobile || event.defaultPrevented) return;
          const target = event.target instanceof Element ? event.target : null;
          if (!target?.closest("[data-context-menu-message-target]")) return;
          messageContextMenu.open(event, undefined);
        }}
        role="article"
        aria-label={localizeUi("chat.message.focusLabel", { name: displayName })}
      >
        {/* QC Nov 22 AX4: one heading per message (screen readers jump message to message with H). Visually
            hidden, so grouped follow-ups and your own bubbles (no name on screen) get one too. */}
        <span role="heading" aria-level={2} className="sr-only">
          {displayName}
        </span>
        <div
          className={cn(
            "mari-message relative w-full min-w-0 max-w-full px-4 transition-colors",
            isBubbleStyle
              ? cn("py-1", isUser ? "mari-message-user" : "mari-message-assistant", !isGrouped && "mt-0.5")
              : cn(
                  "py-0.5 hover:bg-[var(--secondary)]/30",
                  isUser ? "mari-message-user" : "mari-message-assistant",
                  isGrouped ? "mt-0" : "mt-0.5",
                  isStreaming && "bg-[var(--secondary)]/20",
                ),
            isConversationStart && cn("rounded-lg ring-1", CONVERSATION_MESSAGE_CHROME_RING_CLASS),
            isHiddenFromAI && cn("rounded-lg ring-1 saturate-75", CONVERSATION_MESSAGE_CHROME_RING_CLASS),
            multiSelectMode && isSelected && MESSAGE_SELECTION_SURFACE_CLASS,
          )}
          data-card-css={message.characterId ?? undefined}
          data-grouped={isGrouped || undefined}
        >
          {isUser && !isHiddenCollapsed && <MessageReplyPreview reply={extra.replyTo} />}
          <div
            className={cn("min-w-0 max-w-full", !isBubbleStyle && "flex gap-4")}
            data-component="ConversationMessage.Content"
          >
            {isBubbleStyle ? <ConversationMessageBubble ctx={ctx} /> : <ConversationMessageLine ctx={ctx} />}
          </div>

          {sceneInvitation}
          {passedTo}
          <ConversationMessageSwipes ctx={ctx} />
        </div>
        <div className="px-4">
          {/* Touch screens, a tablet held sideways included: the newest reply's touch bar (QC p2-06, p4-09). */}
          {overhaulMobile && isLastAssistantMessage && !isUser && !editing ? (
            <TouchReplyBar
              index={message.activeSwipeIndex ?? 0}
              count={message.swipeCount ?? 1}
              showSwipes={(message.swipeCount ?? 1) > 1 || alwaysDisplaySwipeMenu}
              busy={!!isStreaming}
              onSetSwipe={(index) => handleSetActiveSwipe(message.id, index)}
              onCreateSwipe={canRegenerate && onRegenerate ? () => onRegenerate(message.id) : undefined}
              onRegenerate={canRegenerate && onRegenerate ? () => onRegenerate(message.id) : undefined}
              onMore={openMobileSheet}
              who={displayName}
            />
          ) : null}
          <MessageMarkIndicators message={message} className="px-1" />
          <GenerationFallbackMarker fallback={fallback} className="flex w-fit px-1" />
          {!isUser && replyCheckup && <div className="px-1">{replyCheckup}</div>}
          {isUser && failedReply && (
            <p className="mari-send-failed" role="alert" title={failedReplyReason}>
              <AlertTriangle size="0.8rem" aria-hidden="true" />
              <button
                type="button"
                className="mari-send-failed__text bg-transparent p-0 text-start"
                onClick={() => showFailedReplyReason(failedReplyReason, message.chatId)}
              >
                {localizeUi("ui.chat.conversationmessage.failedReply")}
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" data-tour="failed-reply-retry" onClick={onRetryFailedReply} className="mari-link">
                {localizeUi("ui.chat.conversationmessage.retryFailedReply")}
              </button>
            </p>
          )}
          {reactionRow}
          {(!hideActions || (hasReasoning && !isUser)) && (
            <ConversationMessageActions
              message={message}
              name={displayName}
              isUser={isUser}
              showActions={showActions}
              forceShowActions={hideActions && hasReasoning ? true : forceShowActions}
              thinkingOnly={hideActions && hasReasoning}
              copied={copied}
              translatedText={translatedText}
              isHiddenFromAI={isHiddenFromAI}
              canRegenerate={canRegenerate}
              isLastAssistantMessage={isLastAssistantMessage}
              hasReasoning={hasReasoning}
              reasoningSummaryUnavailable={reasoningSummaryUnavailable}
              thinkingButtonRef={thinkingButtonRef}
              generationReplay={generationReplay}
              isGuided={isGuided}
              regenerateButtonTitle={regenerateButtonTitle}
              regenerateGuidedClass={regenerateGuidedClass}
              onCopy={handleCopy}
              onTranslate={handleTranslate}
              onEdit={handleStartEdit}
              onRegenerate={onRegenerate ? () => onRegenerate(message.id) : undefined}
              onBranch={onBranch ? () => onBranch(message.id) : undefined}
              onToggleHiddenFromAI={
                onToggleHiddenFromAI ? () => onToggleHiddenFromAI(message.id, isHiddenFromAI) : undefined
              }
              onPeekPrompt={onPeekPrompt ? () => onPeekPrompt(message.id) : undefined}
              onDelete={onDelete ? () => onDelete(message.id) : undefined}
              onShowGenerationReplay={() => setShowGenerationReplay(true)}
              onShowThinking={openThinking}
              onPickReaction={handleToggleReaction}
              mobileSheetOpen={mobileSheetOpen}
              onSetSwipe={(index) => handleSetActiveSwipe(message.id, index)}
              swipeIndex={message.activeSwipeIndex ?? 0}
              swipeCount={message.swipeCount ?? 1}
              onCloseMobileSheet={closeMobileSheet}
              speech={speechAction}
              speakerCharacters={groupedSegments || isStreaming ? undefined : speakerCharacters}
              contextMenu={messageContextMenu.menu}
              onCloseContextMenu={messageContextMenu.close}
            />
          )}
        </div>
        <MessageTemplateSlot hook={messageHookProps.input} createdAt={message.createdAt} />
      </div>
      {modals}
      {avatarContextMenu.menu && avatarMenuItems.length > 0 && (
        <ContextMenu
          x={avatarContextMenu.menu.x}
          y={avatarContextMenu.menu.y}
          targetDocument={avatarContextMenu.menu.targetDocument}
          onClose={avatarContextMenu.close}
          items={avatarMenuItems}
          chatStyle
        />
      )}
    </>
  );
});
