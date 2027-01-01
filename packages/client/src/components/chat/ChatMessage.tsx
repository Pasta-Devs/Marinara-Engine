import { WindowTitle } from "../../lib/theme-slots";
import { formatMessageTime, formatMessageTimeTitle } from "../../lib/message-time";
import { showFailedReplyReason } from "../../lib/reply-error-toast";
import { GroupGreetingIdsContext } from "../../lib/group-greetings";
import { dropMessageEditDraft, keepMessageEditDraft, readMessageEditDraft } from "../../lib/message-edit-drafts";
import { useMessagePresetVariables } from "../../hooks/use-message-preset-variables";
import { useEditFocusReturn } from "../../hooks/use-edit-focus-return";
import { avatarInitial } from "../../lib/avatar-initial";
import { personaPaint } from "../../lib/persona-paint";
import { MiniAvatar } from "./MiniAvatar";
import { messageHooks } from "../../lib/message-hooks";
// ──────────────────────────────────────────────
// Chat: Message — mode-aware rendering
// ──────────────────────────────────────────────
import { markChatPictures } from "../../lib/chat-picture-size";
import { createPortal } from "react-dom";
import {
  cn,
  copyToClipboard,
  getAvatarCropStyle,
  getMergedAvatarBorderStyle,
  roleplayAvatarCropStyle,
  type RoleplayAvatarFrame,
} from "../../lib/utils";
import { isApplePlatform } from "../../lib/command-center";
import { queueAnnouncement } from "../../lib/reply-announcer";
import {
  normalizeAvatarCrop,
  getRoleplayWhispers,
  getRoleplayDirectMessages,
  getRoleplayDmReply,
  getRoleplayPersonaDm,
  getRoleplayChatTexts,
  getRoleplayStoryInfluence,
  readRoleplayChatTexts,
  readRoleplayPersonaDmText,
  getRoleplayCommandActivity,
  getRoleplayCommandNoticeDisplay,
  getRoleplayArtifacts,
  getRoleplayCommandContentOffset,
  getRoleplayMaskDisplay,
  isRoleplayCommandEnabled,
  placeRoleplayMasks,
  type AvatarCrop,
  trimmedStringOrNull,
  escapeXmlAttribute,
  isNarratorMessage,
  messageSpeakerId,
  NARRATOR_SPEAKER_NAME,
} from "@marinara-engine/shared";
import {
  applyInlineMarkdown,
  applyInlineMarkdownHTML,
  mapRenderedText,
  renderMarkdownBlocks,
} from "../../lib/markdown";
import { textFromTitle } from "../../lib/linked-chat-title";
import { SystemMessage } from "./SystemMessage";
import { createSpeakerPartSplitter, protectMarkdownCode } from "../../lib/markdown-code";
import { MessageReplyPreview, ReplyToMessageButton } from "./MessageReplyPreview";
import {
  RoleplayCommandResults,
  RoleplayDiceRoll,
  RoleplayArtifact,
  RoleplayWhisper,
  RoleplayDirectMessage,
  replaceRoleplayCommandMarkers,
} from "./RoleplayCommandResults";
import { RoleplayMaskPhrase, RoleplayMasksDialog } from "./RoleplayMasks";
import { splitRoleplayParagraphs } from "../../lib/roleplay-vn-paragraphs";
import {
  buildInlineNameColorMap,
  buildSpeakerColorMap,
  resolvePersonaInlineNames,
  speakerTagColor,
} from "../../lib/inline-name-colors";
import { withCssPaintAlpha } from "../../lib/css-colors";
import {
  notifyRoleplayTTSParagraph,
  withRoleplayTTSParagraphs,
  type RoleplayTTSParagraphDetail,
} from "../../lib/roleplay-vn-tts";
import {
  normalizeCardAssetImageSyntax,
  resolveCardAssetImageSources,
  resolveCardAssetUrl,
  resolveSelfCardAssets,
  type ChatGalleryIndex,
} from "../../lib/card-asset-links";
import { useCharacterSummaries, useChatGalleryFilenameIndex } from "../../hooks/use-characters";
import { useReducedAmbientEffects } from "../../hooks/use-reduced-ambient-effects";
import {
  COARSE_POINTER_QUERY,
  PHONE_LAYOUT_QUERY,
  useMatchMedia,
  matchesMediaQuery,
} from "../../hooks/use-match-media";
import { PendingTypingDots } from "./PendingTypingDots";
import { ChatImagePreview } from "./ChatImagePreview";
import {
  isMergedNarratorReply,
  mergedReplyCharacters,
  mergedReplyPictures,
  resolveMergedAvatarRoster,
} from "./merged-avatar-roster";
import { ChatVideoAttachment, isAttachmentHiddenByImageText, isVideoAttachment } from "./ChatVideoAttachment";
import { recordClientRuntimeEvent } from "../../lib/client-runtime-diagnostics";
import { isDiceRollResult, readRoleplayDiceRolls } from "../../lib/dice-roll-result";
import { normalizeRollOutcomeToneMode } from "../dice/dice-tone";
import { DiceMessageContent, diceRollReplacesMessageContent } from "./ConversationMessageShared";
import {
  User,
  Copy,
  RefreshCw,
  Trash2,
  GitBranch,
  Pencil,
  Check,
  X,
  Flag,
  Headphones,
  Eye,
  Search,
  ScrollText,
  AlertTriangle,
  Brain,
  Languages,
  Volume2,
  VolumeX,
  RotateCcw,
  Eraser,
  Pause,
  Play,
  ChevronRight,
  EyeOff,
  Shield,
  Loader2,
  FastForward,
  Users,
  VenetianMask,
} from "lucide-react";
import {
  decodeEncodedSpeakerTags,
  splitRoleplaySpeakerParts,
  type RoleplaySpeakerPart,
  formatTextQuotes,
  type Message,
  type QuoteFormat,
} from "@marinara-engine/shared";
import type { GameTurnStoryboard, GameTurnStoryboardKeyframe } from "@marinara-engine/shared";
import {
  Fragment,
  memo,
  useState,
  useMemo,
  useRef,
  useEffect,
  useId,
  useContext,
  useLayoutEffect,
  useCallback,
  cloneElement,
  isValidElement,
  type ComponentProps,
  type ReactNode,
} from "react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { chatKeys, rememberRecentMessageContentEdit, useChat } from "../../hooks/use-chats";
import { useShallow } from "zustand/react/shallow";
import { createMessageMacroResolver, MACRO_USER_FALLBACK_NAME, resolveMessageMacros } from "../../lib/chat-macros";
import { readChatVariables } from "../../lib/state-editor/chat-variables-editor-source";
import { HIGHLIGHT_CLASS, highlightAnswerValues } from "../../lib/onboarding-preview-highlight";
import { useApplyRegex } from "../../hooks/use-apply-regex";
import {
  getDefaultChatTextColor,
  selectRoleplayAvatarStyle,
  useUIStore,
  selectChatFontColor,
  selectDefaultDialogueColor,
  selectTextStrokeColor,
  selectTextStrokeWidth,
  chatFontSizeCss,
} from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { useAtRest, useOnScreen } from "../../hooks/use-scene-pause";
import { hasActiveTextSelection } from "../../lib/text-selection";
import { getChatDisplayName, parseChatMetadata } from "../../lib/chat-display";
import { useTranslate } from "../../hooks/use-translate";
import { api } from "../../lib/api-client";
import { applyTextareaQuoteFormat } from "../../lib/textarea-quotes";
import { ttsService } from "../../lib/tts-service";
import { audioManager } from "../../lib/game-audio";
import {
  holdRoleplaySounds,
  placeRoleplaySoundCues,
  roleplaySoundCuePlaces,
  roleplayTTSSoundCues,
} from "../../lib/roleplay-tts-sounds";
import { isRoleplayWhisperToPersona, roleplayPersonaWhispers } from "../../lib/roleplay-tts-whispers";
import { useTTSConfig } from "../../hooks/use-tts";
import {
  buildTTSVoiceRequests,
  findTTSCharacterIdBySpeakerName,
  isTTSSpeakerAmbiguous,
  getTTSPersonaVoice,
  resolveTTSMessagePersona,
  withTTSVoiceRequestCacheKeys,
  type TTSVoiceRequest,
} from "../../lib/tts-dialogue";
import { buildMessageTTSVoiceRequests } from "../../lib/tts-roleplay-speaker-extractor";
import { DIALOGUE_QUOTE_PATTERN_SOURCE, HTML_SAFE_DIALOGUE_QUOTE_PATTERN_SOURCE } from "../../lib/dialogue-quotes";
import { resolveMessageRewriteVersions } from "../../lib/message-rewrite-versions";
import { convertChatHtmlNewlines } from "../../lib/chat-html-newlines";
import { isMessageControl } from "../../lib/message-controls";
import { messageStyleSheet } from "../../lib/message-style-sheets";
import { MessageHtml } from "./MessageHtml";
import { currentRemoteImagePolicy, useRemoteImagePolicy } from "../../lib/remote-image-policy";
import type { RemoteImagePolicy } from "../../lib/remote-images";
import {
  HTML_TAG_RE,
  containsChatHtml,
  decodeEncodedChatHtmlTags,
  extractChatStyleBlocks,
  sanitizeChatHtml,
} from "../../lib/chat-html";
import { resolveMessageReasoningDisplay } from "../../lib/message-reasoning";
import { CHARACTER_COLOR_CLASS, FALLBACK_DIALOGUE_CLASS } from "../../lib/chat-widget-colors";
import type { CharacterMap, ExpressionAvatarResolver, MessageSelectionToggle, PersonaInfo } from "./chat-area.types";
import { userMessageAvatar } from "./user-message-avatar";
import {
  MESSAGE_SELECTION_CHECKBOX_CLASS,
  MESSAGE_SELECTION_CHECKBOX_SELECTED_CLASS,
  MESSAGE_SELECTION_SURFACE_CLASS,
} from "./message-selection-styles";
import { GenerationReplayDetailsModal, hasGenerationReplayDetails } from "./GenerationReplayDetailsModal";
import { GenerationFallbackMarker } from "./GenerationFallbackMarker";
import type { ChatImage } from "../../hooks/use-gallery";
import { ChatImageLightbox } from "./ChatImageLightbox";
import { VIEWER_BUTTON_CLASS } from "../ui/ImageViewer";
import { useOverhaulActive, useOverhaulMobile, useOverhaulTouchMessages } from "../../stores/overhaul.store";
import { OvMenuChooserContext } from "../overhaul/menu-chooser-context";
import { OvMobileMessageSheet, useLongPress } from "../overhaul/MobileMessageSheet";
import { OvRpMessageFooter } from "../overhaul/RpMessageFooter";
import { OvThinkingText, OvThinkingToggle, useThinkingToggle } from "./OvThinking";
import { useMessageButtons, type MessageButtonId } from "../overhaul/message-buttons";
import { useContinueMessage } from "../../stores/continue-message.store";
import { TouchReplyBar } from "../overhaul/SwipeCountChip";
import { SwipeJumpControl } from "./SwipeJumpControl";
import { GreetingPicker } from "./GreetingPicker";
import { useWrittenGreetings } from "../../hooks/use-greetings";
import { useGreetingFilterStore } from "../../stores/greeting-filter.store";
import { greetingBody, greetingTitleOf, splitGreetingHeader } from "../../lib/character-greetings";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { MessageThinkingModal } from "./MessageThinkingModal";
import { MESSAGE_ACTION_ICON_SIZE, MessageActionButton } from "./MessageActionButton";
import { ChangeSpeakerAction, ChangeSpeakerChooser } from "./ChangeSpeakerAction";
import {
  AIVisibilityAvatar,
  AIVisibilityGroupAvatar,
  buildAIVisibilityCharacters,
  useMessageActionPopover,
  type AIVisibilityCharacter,
} from "./AIVisibilityAvatars";
import { useContextMenu } from "../../hooks/use-context-menu";
import {
  MessageMarkIndicators,
  MessageMarksAction,
  OvMessageMarksPanel,
  type MessageNoteSharing,
} from "./MessageMarks";
import { RoleplayStoryboardMessageMedia } from "./RoleplayStoryboardMessageMedia";
import { MessageTemplateSlot } from "./MessageTemplateSlot";
import { RoleplayRulesetCheckCard } from "./RoleplayRulesetCheckCard";
import { extractRoleplayRulesetRecords } from "../../lib/roleplay-ruleset-records";
import { Spinner } from "../ui/Spinner";
import { Avatar } from "../ui/Avatar";
import { RoleplayDmContextCard } from "./RoleplayDmContextCard";
import { Popover } from "../ui/Popover";
import { buttonShortcut } from "../../lib/keyboard-shortcuts";
import { REGENERATE_KEYS } from "../../lib/message-keys";
import { ContextMenu, type ContextMenuItem } from "../ui/ContextMenu";
import { useChatContextMenuActions } from "./ChatContextQuickPickers";
import { formatNumber } from "../../lib/format";
import { Slider } from "../ui/Slider";

/** The full ⋯ menu: no action is showing as its own button (the classic layout's always-on row). */
const NOTHING_ON_MESSAGE: ReadonlySet<MessageButtonId> = new Set();
/** The buttons whose flag is on. */
function buttonsWhere(flags: Partial<Record<MessageButtonId, boolean>>): ReadonlySet<MessageButtonId> {
  return new Set((Object.keys(flags) as MessageButtonId[]).filter((id) => flags[id]));
}
// A merged reply whose members have no pictures: initials tiles in their name colours, or one neutral narrator
// tile (an open book). Inline SVG, so every avatar slot that takes a picture takes these too (QC panel 3, F4).
const TILE_FALLBACK_COLORS = ["#a78bfa", "#fb923c", "#4ade80", "#60a5fa", "#facc15", "#f472b6"];
const svgTile = (body: string, background: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${background}"/>${body}</svg>`,
  )}`;
function initialsTileUrl(name: string, nameColor: string, index: number): string {
  const plainColor = /^(#[0-9a-f]{3,8}|rgba?\([^()]*\)|hsla?\([^()]*\))$/i.test(nameColor.trim());
  const background = plainColor ? nameColor.trim() : TILE_FALLBACK_COLORS[index % TILE_FALLBACK_COLORS.length]!;
  const letter = (Array.from(name.trim())[0] ?? "?").toUpperCase().replace(/[<>&"']/g, "?");
  return svgTile(
    `<text x="32" y="33" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif" font-size="30" font-weight="600" fill="#fff" stroke="rgba(0,0,0,0.35)" stroke-width="1">${letter}</text>`,
    background,
  );
}
const NARRATOR_TILE_URL = svgTile(
  '<path d="M14 20c6-3 12-3 18 1v25c-6-4-12-4-18-1zM50 20c-6-3-12-3-18 1v25c6-4 12-4 18-1z" fill="none" stroke="#e5e7eb" stroke-width="2.5" stroke-linejoin="round"/>',
  "#4b5563",
);

/** The tall avatar panel fades a persona's colour out toward its foot, as the old grey placeholder did. */
function personaRailPaint(paint: string): React.CSSProperties {
  const fade = "linear-gradient(to bottom, #000 0%, rgb(0 0 0 / 0.7) 50%, transparent 100%)";
  return { background: paint, WebkitMaskImage: fade, maskImage: fade };
}
const MESSAGE_DOUBLE_TAP_MS = 320;
const MESSAGE_DOUBLE_TAP_DISTANCE_PX = 26;
const MESSAGE_CHROME_ACTIVE_ICON_CLASS =
  "text-[var(--marinara-chat-chrome-button-text-active)] hover:text-[var(--marinara-chat-chrome-button-text-hover)]";
const MESSAGE_CHROME_MARKER_LINE_CLASS = "bg-[var(--marinara-chat-chrome-button-border-active)]";
const MESSAGE_CHROME_MARKER_TEXT_CLASS = "text-[var(--marinara-chat-chrome-highlight-text)]";
const MESSAGE_CHROME_RING_CLASS = "ring-[var(--marinara-chat-chrome-focus-ring)]";
const ROLEPLAY_USER_BUBBLE_PANEL_STRENGTH = 100;
const ROLEPLAY_ASSISTANT_BUBBLE_PANEL_STRENGTH = 96;

type MessageImageAttachmentLike = {
  data?: unknown;
  filename?: unknown;
  filePath?: unknown;
  galleryId?: unknown;
  height?: unknown;
  model?: unknown;
  name?: unknown;
  prompt?: unknown;
  provider?: unknown;
  url?: unknown;
  width?: unknown;
};

interface ChatMessageImageLightboxState {
  image: ChatImage;
  alt: string;
  pinEnabled: boolean;
  downloadEnabled: boolean;
  regenerate?: { messageId?: string };
  /** An avatar: the character it belongs to, so the viewer can open their card (QC p3-20). */
  characterId?: string | null;
}

function readPositiveNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function filenameFromUrl(url: string): string | null {
  if (url.startsWith("data:")) return null;
  const filename = url.split("?")[0]?.split("/").filter(Boolean).pop();
  if (!filename) return null;
  try {
    return decodeURIComponent(filename);
  } catch {
    return filename;
  }
}

function buildChatMessageImage({
  id,
  chatId,
  url,
  prompt,
  filePath,
  provider,
  model,
  width,
  height,
  createdAt,
}: {
  id: string;
  chatId: string;
  url: string;
  prompt?: string | null;
  filePath?: string | null;
  provider?: string | null;
  model?: string | null;
  width?: number | null;
  height?: number | null;
  createdAt: string;
}): ChatImage {
  return {
    id,
    chatId,
    filePath: filePath || filenameFromUrl(url) || `${id}.png`,
    prompt: prompt ?? "",
    provider: provider ?? "",
    model: model ?? "",
    width: width ?? null,
    height: height ?? null,
    createdAt,
    url,
  };
}

function buildAttachmentChatImage(
  attachment: MessageImageAttachmentLike,
  index: number,
  message: Pick<Message, "chatId" | "createdAt" | "id">,
): ChatImage | null {
  const url = trimmedStringOrNull(attachment.url) ?? trimmedStringOrNull(attachment.data);
  if (!url) return null;

  const id = trimmedStringOrNull(attachment.galleryId) ?? `${message.id}:attachment:${index}`;
  const filename = trimmedStringOrNull(attachment.filename) ?? trimmedStringOrNull(attachment.name);
  return buildChatMessageImage({
    id,
    chatId: message.chatId,
    url,
    prompt: trimmedStringOrNull(attachment.prompt),
    filePath: trimmedStringOrNull(attachment.filePath) ?? filename,
    provider: trimmedStringOrNull(attachment.provider),
    model: trimmedStringOrNull(attachment.model),
    width: readPositiveNumber(attachment.width),
    height: readPositiveNumber(attachment.height),
    createdAt: message.createdAt,
  });
}

function getRoleplayPanelBubbleBackground(opacity: number, maxPanelStrength: number) {
  const panelStrength = Math.max(0, Math.min(100, opacity * maxPanelStrength));
  if (panelStrength <= 0) return "transparent";
  return `color-mix(in srgb, var(--marinara-chat-chrome-panel-bg) ${panelStrength.toFixed(2)}%, transparent)`;
}

function isMessageQuickEditIgnoredTarget(target: EventTarget | null): boolean {
  if (isMessageControl(target)) return true;
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'button, a, input, textarea, select, option, [contenteditable="true"], [role="button"], [data-no-message-quick-edit]',
    ),
  );
}

type ToggleConversationStart = (
  messageId: string,
  sharedStart: boolean,
  conversationStartForCharacterIds: string[],
) => void;
type ToggleHiddenFromAI = (messageId: string, hiddenFromAll: boolean, hiddenFromAICharacterIds?: string[]) => void;

function AIVisibilityRecipientAvatars({
  characters,
  hiddenFromAll,
  hiddenCharacterIds,
}: {
  characters: AIVisibilityCharacter[];
  hiddenFromAll: boolean;
  hiddenCharacterIds: string[];
}) {
  const { t: localizeUi } = useUiTranslation();
  if (hiddenFromAll) {
    return (
      <span
        className="ml-0.5 inline-flex"
        title={localizeUi("ui.chat.aivisibilityrecipientavatars.hiddenFromAllCharacters")}
      >
        <AIVisibilityGroupAvatar characters={characters} className="h-4 w-4" />
      </span>
    );
  }

  const recipients = hiddenCharacterIds
    .map((id) => characters.find((character) => character.id === id))
    .filter((character): character is AIVisibilityCharacter => Boolean(character));
  if (recipients.length === 0) return null;

  return (
    <span
      className="ml-0.5 inline-flex -space-x-1"
      title={localizeUi("ui.chat.aivisibilityrecipientavatars.hiddenFromValue1", {
        value1: recipients.map((item) => item.name).join(", "),
      })}
    >
      {recipients.map((character) => (
        <span key={character.id} className="rounded-full ring-1 ring-[var(--marinara-chat-chrome-panel-bg)]">
          <AIVisibilityAvatar character={character} className="h-4 w-4 text-[0.45rem]" />
        </span>
      ))}
    </span>
  );
}

/** The avatars of a group Roleplay's "Choose who to hide this from" chooser. */
function HideFromAIChooser({
  messageId,
  hiddenFromAll,
  hiddenCharacterIds,
  characters,
  onToggle,
}: {
  messageId: string;
  hiddenFromAll: boolean;
  hiddenCharacterIds: string[];
  characters: AIVisibilityCharacter[];
  onToggle: ToggleHiddenFromAI;
}) {
  const { t: localizeUi } = useUiTranslation();
  const toggleCharacter = (characterId: string) => {
    const next = hiddenFromAll
      ? [characterId]
      : hiddenCharacterIds.includes(characterId)
        ? hiddenCharacterIds.filter((id) => id !== characterId)
        : [...hiddenCharacterIds, characterId];
    onToggle(messageId, false, next);
  };
  return (
    <div className="flex max-w-[min(22rem,calc(100vw-1rem))] flex-wrap items-center gap-1.5 p-2">
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={hiddenFromAll}
        aria-label={localizeUi("ui.chat.hidefromaiaction.hideFromAllCharacters")}
        title={localizeUi("ui.chat.hidefromaiaction.allCharacters")}
        onClick={() => onToggle(messageId, hiddenFromAll)}
        className={cn(
          "flex aspect-square w-[clamp(1.5rem,8vw,2.25rem)] shrink-0 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
          hiddenFromAll
            ? "bg-[var(--marinara-chat-chrome-highlight-bg)] opacity-100 ring-2 ring-[var(--marinara-chat-chrome-button-border-active)]"
            : "opacity-55 hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:opacity-100",
        )}
      >
        <AIVisibilityGroupAvatar characters={characters} className="h-[72%] w-[72%]" />
      </button>

      <span aria-hidden="true" className="h-7 w-px bg-[var(--marinara-chat-chrome-panel-divider)]" />

      {characters.map((character) => {
        const selected = !hiddenFromAll && hiddenCharacterIds.includes(character.id);
        return (
          <button
            key={character.id}
            type="button"
            role="menuitemcheckbox"
            aria-checked={selected}
            aria-label={localizeUi("ui.chat.hidefromaiaction.hideFromValue1", { value1: character.name })}
            title={character.name}
            onClick={() => toggleCharacter(character.id)}
            className={cn(
              "flex aspect-square w-[clamp(1.5rem,8vw,2.25rem)] shrink-0 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
              selected
                ? "bg-[var(--marinara-chat-chrome-highlight-bg)] opacity-100 ring-2 ring-[var(--marinara-chat-chrome-button-border-active)] brightness-110"
                : hiddenFromAll
                  ? "opacity-35 hover:opacity-80"
                  : "opacity-55 hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:opacity-100",
            )}
          >
            <AIVisibilityAvatar character={character} className="h-[72%] w-[72%] text-[0.625rem]" />
          </button>
        );
      })}
    </div>
  );
}

function HideFromAIAction({
  messageId,
  hiddenFromAll,
  hiddenCharacterIds,
  characters,
  onToggle,
  align = "left",
  className,
}: {
  messageId: string;
  hiddenFromAll: boolean;
  hiddenCharacterIds: string[];
  characters: AIVisibilityCharacter[];
  onToggle: ToggleHiddenFromAI;
  align?: "left" | "right";
  /** On the message's top bar: "ov-rpf__btn", so themes style it like the bar's other buttons. */
  className?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { open, setOpen, buttonRef, close } = useMessageActionPopover();
  const isGroupChat = characters.length > 1;
  const hasRestriction = hiddenFromAll || hiddenCharacterIds.length > 0;
  // In a More menu: the menu closes, so the chooser opens in its place, on the ⋯ button (QC panel 8, V-04).
  const openInMenu = useContext(OvMenuChooserContext);

  return (
    <>
      <ActionBtn
        buttonRef={buttonRef}
        icon={hasRestriction ? <Eye size={MESSAGE_ACTION_ICON_SIZE} /> : <EyeOff size={MESSAGE_ACTION_ICON_SIZE} />}
        keepMenuOpen={isGroupChat && !!openInMenu}
        onClick={() => {
          if (isGroupChat && openInMenu) {
            openInMenu("hide");
          } else if (isGroupChat) {
            setOpen((value) => !value);
          } else if (hiddenCharacterIds.length > 0 && !hiddenFromAll) {
            onToggle(messageId, false, []);
          } else {
            onToggle(messageId, hiddenFromAll);
          }
        }}
        title={
          isGroupChat
            ? hasRestriction
              ? localizeUi("ui.chat.hidefromaiaction.changeWhoThisIsHiddenFrom")
              : localizeUi("ui.chat.hidefromaiaction.chooseWhoToHideThisFrom")
            : hasRestriction
              ? localizeUi("ui.chat.conversationmessageactions.unhideFromAi")
              : localizeUi("ui.chat.conversationmessageactions.hideFromAi")
        }
        className={cn(
          "[-webkit-tap-highlight-color:transparent]",
          className,
          hasRestriction && MESSAGE_CHROME_ACTIVE_ICON_CLASS,
          hasRestriction && "mari-accent-animated",
        )}
        ariaPressed={hasRestriction}
      />

      <Popover
        open={open && isGroupChat}
        onClose={close}
        anchorRef={buttonRef}
        side="top"
        align={align === "right" ? "end" : "start"}
        gap={7}
        role="menu"
        aria-label={localizeUi("ui.chat.hidefromaiaction.chooseWhichCharactersCannotSeeThisMessage")}
        className="marinara-chat-popover mari-chat-style-surface mari-chat-action-panel max-h-36 w-max"
        scrollClassName="overflow-x-hidden"
      >
        <HideFromAIChooser
          messageId={messageId}
          hiddenFromAll={hiddenFromAll}
          hiddenCharacterIds={hiddenCharacterIds}
          characters={characters}
          onToggle={onToggle}
        />
      </Popover>
    </>
  );
}

/** The avatars of a group Roleplay's "Mark as new start" chooser. */
function ConversationStartChooser({
  messageId,
  sharedStart,
  characterIds,
  characters,
  onToggle,
}: {
  messageId: string;
  sharedStart: boolean;
  characterIds: string[];
  characters: AIVisibilityCharacter[];
  onToggle: ToggleConversationStart;
}) {
  const { t: localizeUi } = useUiTranslation();
  const toggleCharacter = (characterId: string) => {
    const next = characterIds.includes(characterId)
      ? characterIds.filter((id) => id !== characterId)
      : [...characterIds, characterId];
    onToggle(messageId, sharedStart, next);
  };
  return (
    <div className="flex max-w-[min(22rem,calc(100vw-1rem))] flex-wrap items-center gap-1.5 p-2">
      <button
        type="button"
        role="menuitemcheckbox"
        aria-checked={sharedStart}
        aria-label={localizeUi("ui.chat.conversationstartaction.newStartForAllCharacters")}
        title={localizeUi("ui.chat.hidefromaiaction.allCharacters")}
        onClick={() => onToggle(messageId, !sharedStart, characterIds)}
        className={cn(
          "flex aspect-square w-[clamp(1.5rem,8vw,2.25rem)] shrink-0 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
          sharedStart
            ? "bg-[var(--marinara-chat-chrome-highlight-bg)] opacity-100 ring-2 ring-[var(--marinara-chat-chrome-button-border-active)]"
            : "opacity-55 hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:opacity-100",
        )}
      >
        <AIVisibilityGroupAvatar characters={characters} className="h-[72%] w-[72%]" />
      </button>

      <span aria-hidden="true" className="h-7 w-px bg-[var(--marinara-chat-chrome-panel-divider)]" />

      {characters.map((character) => {
        const selected = characterIds.includes(character.id);
        return (
          <button
            key={character.id}
            type="button"
            role="menuitemcheckbox"
            aria-checked={selected}
            aria-label={localizeUi("ui.chat.conversationstartaction.newStartForValue1", {
              value1: character.name,
            })}
            title={character.name}
            onClick={() => toggleCharacter(character.id)}
            className={cn(
              "flex aspect-square w-[clamp(1.5rem,8vw,2.25rem)] shrink-0 items-center justify-center rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
              selected
                ? "bg-[var(--marinara-chat-chrome-highlight-bg)] opacity-100 ring-2 ring-[var(--marinara-chat-chrome-button-border-active)] brightness-110"
                : "opacity-55 hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:opacity-100",
            )}
          >
            <AIVisibilityAvatar character={character} className="h-[72%] w-[72%] text-[0.625rem]" />
          </button>
        );
      })}
    </div>
  );
}

function ConversationStartAction({
  messageId,
  sharedStart,
  characterIds,
  characters,
  onToggle,
  align = "left",
}: {
  messageId: string;
  sharedStart: boolean;
  characterIds: string[];
  characters: AIVisibilityCharacter[];
  onToggle: ToggleConversationStart;
  align?: "left" | "right";
}) {
  const { t: localizeUi } = useUiTranslation();
  const { open, setOpen, buttonRef, close } = useMessageActionPopover();
  const isGroupChat = characters.length > 1;
  const hasStart = sharedStart || characterIds.length > 0;
  const openInMenu = useContext(OvMenuChooserContext);

  return (
    <>
      <ActionBtn
        buttonRef={buttonRef}
        icon={<Flag size={MESSAGE_ACTION_ICON_SIZE} />}
        keepMenuOpen={isGroupChat && !!openInMenu}
        onClick={() => {
          if (isGroupChat && openInMenu) openInMenu("start");
          else if (isGroupChat) setOpen((value) => !value);
          else onToggle(messageId, !sharedStart, characterIds);
        }}
        title={
          isGroupChat
            ? hasStart
              ? localizeUi("ui.chat.conversationstartaction.changeWhoStartsHere")
              : localizeUi("ui.chat.chatmessage.markAsNewStart")
            : sharedStart
              ? localizeUi("ui.chat.chatmessage.removeConversationStart")
              : localizeUi("ui.chat.chatmessage.markAsNewStart")
        }
        className={cn(
          "[-webkit-tap-highlight-color:transparent]",
          hasStart && MESSAGE_CHROME_ACTIVE_ICON_CLASS,
          hasStart && "mari-accent-animated",
        )}
        ariaPressed={hasStart}
      />

      <Popover
        open={open && isGroupChat}
        onClose={close}
        anchorRef={buttonRef}
        side="top"
        align={align === "right" ? "end" : "start"}
        gap={7}
        role="menu"
        aria-label={localizeUi("ui.chat.conversationstartaction.chooseWhoStartsHere")}
        className="marinara-chat-popover mari-chat-style-surface mari-chat-action-panel max-h-36 w-max"
        scrollClassName="overflow-x-hidden"
      >
        <ConversationStartChooser
          messageId={messageId}
          sharedStart={sharedStart}
          characterIds={characterIds}
          characters={characters}
          onToggle={onToggle}
        />
      </Popover>
    </>
  );
}

function ConversationStartMarkers({
  sharedStart,
  characterIds,
  characters,
  panel,
  memoryStartCharacterIds,
}: {
  sharedStart: boolean;
  characterIds: string[];
  characters: AIVisibilityCharacter[];
  panel?: boolean;
  memoryStartCharacterIds?: string[];
}) {
  const { t: localizeUi } = useUiTranslation();
  sharedStart ||= memoryStartCharacterIds?.length === 0;
  const targetedCharacters = [...new Set([...characterIds, ...(memoryStartCharacterIds ?? [])])]
    .map((id) => characters.find((character) => character.id === id))
    .filter((character): character is AIVisibilityCharacter => Boolean(character));
  if (!sharedStart && targetedCharacters.length === 0) return null;

  const markers: Array<{ key: string; label: string; color?: string }> = [
    ...(sharedStart
      ? [
          {
            key: "all",
            label: localizeUi("ui.chat.conversationstartaction.newStartForAll"),
          },
        ]
      : []),
    ...targetedCharacters.map((character) => ({
      key: character.id,
      label: localizeUi("ui.chat.conversationstartaction.newStartForValue1", { value1: character.name }),
      color: character.nameColor,
    })),
  ];

  return (
    <div
      className={cn("w-full", panel ? "mb-1 px-1" : "mb-0.5 px-2")}
      data-advanced-memory-start={memoryStartCharacterIds ? "true" : undefined}
      title={memoryStartCharacterIds ? localizeUi("chat.advancedMemory.contextStartHelp") : undefined}
    >
      {sharedStart && panel && (
        <div
          aria-hidden="true"
          className="mari-chrome-accent-progress mari-accent-animated mb-1.5 h-0.5 w-full rounded-full"
        />
      )}
      <div className="flex flex-col gap-0.5">
        {markers.map((marker) => {
          const markerStyle = marker.color ? solidNameColorStyle(marker.color) : undefined;
          const markerColor = typeof markerStyle?.color === "string" ? markerStyle.color : undefined;
          return (
            <div key={marker.key} className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={cn("h-px flex-1", !markerColor && MESSAGE_CHROME_MARKER_LINE_CLASS)}
                style={markerColor ? { backgroundColor: markerColor } : undefined}
              />
              <span
                className={cn(
                  "text-[0.5625rem] font-semibold uppercase tracking-widest",
                  !markerColor && MESSAGE_CHROME_MARKER_TEXT_CLASS,
                )}
                style={markerStyle}
              >
                {marker.label}
              </span>
              <span
                aria-hidden="true"
                className={cn("h-px flex-1", !markerColor && MESSAGE_CHROME_MARKER_LINE_CLASS)}
                style={markerColor ? { backgroundColor: markerColor } : undefined}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function HiddenFromAIMessageButton({
  roleplay,
  canCollapse,
  onExpand,
  isHiddenExpanded,
  recipientAvatars,
  statusLabel,
}: {
  roleplay?: boolean;
  canCollapse: boolean;
  onExpand: () => void;
  isHiddenExpanded: boolean;
  recipientAvatars?: ReactNode;
  statusLabel: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  const statusClassName = cn(
    "inline-flex items-center gap-1 rounded px-1 py-0.5 text-[0.625rem] font-medium text-[var(--marinara-chat-chrome-highlight-text)]",
    roleplay && "opacity-80",
  );

  if (!canCollapse) {
    return (
      <span className={cn(statusClassName, "align-middle")} title={statusLabel}>
        <EyeOff size="0.7rem" className="shrink-0" />
        {recipientAvatars}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 align-middle">
      <button
        type="button"
        onClick={onExpand}
        className={cn(
          "inline-flex items-center gap-1 rounded px-1 py-0.5 text-[0.625rem] font-medium text-[var(--marinara-chat-chrome-highlight-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:text-[var(--marinara-chat-chrome-button-text-hover)]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
          roleplay && "opacity-80 hover:opacity-100",
        )}
        aria-label={localizeUi("ui.chat.hiddenfromaimessagebutton.value1MessageValue2", {
          value1: isHiddenExpanded
            ? localizeUi("ui.panels.ttsconfigcard.collapse")
            : localizeUi("ui.panels.ttsconfigcard.expand"),
          value2: statusLabel,
        })}
        title={localizeUi("ui.chat.hiddenfromaimessagebutton.value1Value2", {
          value1: statusLabel,
          value2: isHiddenExpanded
            ? localizeUi("ui.chat.hiddenfromaimessagebutton.collapseMessage")
            : localizeUi("ui.chat.hiddenfromaimessagebutton.expandMessage"),
        })}
      >
        <ChevronRight size="0.7rem" className={cn("shrink-0 transition-transform", isHiddenExpanded && "rotate-90")} />
        <EyeOff size="0.7rem" className="shrink-0" />
        {recipientAvatars}
      </button>
    </span>
  );
}

function HiddenFromAIMessageSummary({
  roleplay,
  onExpand,
  recipientAvatars,
  statusLabel,
}: {
  roleplay?: boolean;
  onExpand: () => void;
  recipientAvatars?: ReactNode;
  statusLabel: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onExpand();
      }}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg border border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-highlight-bg)] px-3 py-2 text-left text-[0.75rem] text-[var(--marinara-chat-chrome-highlight-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)]",
        roleplay && "opacity-85 hover:opacity-100",
      )}
      title={localizeUi("ui.chat.hiddenfromaimessagesummary.expandHiddenFromAiMessage")}
      aria-label={localizeUi("ui.chat.hiddenfromaimessagesummary.expandHiddenFromAiMessage")}
    >
      <EyeOff size="0.8rem" className="shrink-0" />
      {recipientAvatars}
      <span className="min-w-0 flex-1 truncate">{statusLabel}</span>
      <span className="shrink-0 text-[0.625rem] opacity-70">
        {localizeUi("ui.chat.hiddenfromaimessagesummary.show")}
      </span>
    </button>
  );
}

/** Isolated edit textarea — uncontrolled to avoid React re-renders on every keystroke. */
const EditTextarea = memo(function EditTextarea({
  messageId,
  initialContent,
  fontSize,
  quoteFormat,
  saving,
  onSave,
  onCancel,
  speakerName,
}: {
  messageId: string;
  /** Whose message this is: the box is named "Edit message from <name>". */
  speakerName: string;
  initialContent: string;
  fontSize: string | number | undefined;
  quoteFormat: QuoteFormat;
  saving: boolean;
  onSave: (content: string) => void | Promise<void>;
  onCancel: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const ref = useRef<HTMLTextAreaElement>(null);
  // An edit left half-done (another chat, another tab, a reload) opens again where it was (IR2-2).
  const [keptText] = useState(() => readMessageEditDraft(messageId, initialContent));
  const keepTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (keepTimer.current === null) return;
      window.clearTimeout(keepTimer.current);
      keepTimer.current = null;
      if (ref.current) keepMessageEditDraft(messageId, initialContent, ref.current.value);
    },
    [initialContent, messageId],
  );

  const autoResize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    // Find the nearest scrollable ancestor so we can freeze its scroll
    // position while we re-measure the textarea height.
    const scroller = el.closest("[data-chat-scroll]") as HTMLElement | null;
    const scrollTop = scroller?.scrollTop ?? 0;
    el.style.height = "0";
    el.style.height = el.scrollHeight + "px";
    if (scroller) scroller.scrollTop = scrollTop;
  }, []);

  useLayoutEffect(() => {
    if (ref.current) {
      autoResize();
      // A kept edit reopens quietly: no keyboard popping up just for coming back to the chat.
      if (keptText !== null) return;
      // Phones start at the top (the editor scrolls there); elsewhere the caret goes to the end, where you keep
      // typing, as Up Arrow edits do in chat apps (QC p6-04: it sat at 0 of a 255-character reply).
      const end = window.matchMedia("(max-width: 767px)").matches ? 0 : ref.current.value.length;
      ref.current.setSelectionRange(end, end);
      ref.current.focus({ preventScroll: true });
      if (end > 0) ref.current.scrollTop = ref.current.scrollHeight;
    }
  }, [autoResize, keptText]);

  // Save and Cancel stay in view: editing the last message put them under the composer (QC panel 2, D13).
  const actionsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const actions = actionsRef.current;
      const scroller = actions?.closest<HTMLElement>("[data-chat-scroll]");
      if (!actions || !scroller) return;
      // This chat's own composer box, not its textarea (which sits inside it) and not the other split pane's
      // (QC panel 3, F1).
      const root = actions.closest<HTMLElement>("[data-chat-mode]");
      const composer =
        root?.querySelector<HTMLElement>(".mari-chat-input-box") ??
        root?.querySelector<HTMLElement>("[data-chat-composer]");
      const scrollerBox = scroller.getBoundingClientRect();
      const composerTop = composer?.getBoundingClientRect().top ?? scrollerBox.bottom;
      const limit = Math.min(scrollerBox.bottom, composerTop) - 10;
      const overflow = actions.getBoundingClientRect().bottom - limit;
      if (overflow > 0) scroller.scrollBy({ top: overflow });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  // An iPhone keyboard shrinks the transcript but not 60dvh. Keep the editor
  // and its Save row within the part between the top controls and the
  // composer, so scrolling inside it can always bring its last line into view.
  useLayoutEffect(() => {
    const el = ref.current;
    const transcript = el?.closest<HTMLElement>("[data-chat-scroll]");
    if (!el || !transcript) return;
    const fit = () => {
      const style = getComputedStyle(transcript);
      const covered =
        (Number.parseFloat(style.scrollPaddingTop) || 0) +
        (Number.parseFloat(style.getPropertyValue("--mari-roleplay-content-padding-bottom")) || 0) +
        (el.nextElementSibling?.getBoundingClientRect().height ?? 0);
      el.style.setProperty("--mari-message-editor-fit-height", `${Math.max(96, transcript.clientHeight - covered)}px`);
    };
    fit();
    // ponytail: re-measures only when the transcript resizes, so a composer that
    // grows mid-edit keeps the older limit until then. Observe the composer too if that matters.
    const observer = new ResizeObserver(fit);
    observer.observe(transcript);
    return () => observer.disconnect();
  }, []);

  const handleSave = useCallback(() => {
    if (ref.current) void onSave(formatTextQuotes(ref.current.value, quoteFormat));
  }, [onSave, quoteFormat]);

  return (
    <div className="relative isolate z-20 flex flex-col gap-2 max-md:gap-0">
      <textarea
        ref={ref}
        data-chat-message-editor="true"
        aria-label={localizeUi("chat.message.editLabel", { name: speakerName })}
        defaultValue={keptText ?? formatTextQuotes(initialContent, quoteFormat)}
        readOnly={saving}
        aria-busy={saving}
        aria-keyshortcuts="Control+Enter Meta+Enter"
        rows={1}
        onInput={(event) => {
          applyTextareaQuoteFormat(event.currentTarget, quoteFormat, event.nativeEvent as InputEvent);
          autoResize();
          if (keepTimer.current !== null) window.clearTimeout(keepTimer.current);
          keepTimer.current = window.setTimeout(() => {
            keepTimer.current = null;
            if (ref.current) keepMessageEditDraft(messageId, initialContent, ref.current.value);
          }, 400);
        }}
        onKeyDown={(e) => {
          if (saving) return;
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleSave();
          if (e.key === "Escape") onCancel();
        }}
        className="relative z-0 w-full resize-none overflow-y-auto overscroll-contain rounded-lg bg-[var(--card)] px-3 py-2 text-[var(--card-foreground)] outline-none ring-1 ring-[var(--border)] focus:ring-[var(--primary)]/60 max-md:max-h-[min(60dvh,32rem,var(--mari-message-editor-fit-height,100dvh))]"
        // The messages' own size (which follows Display size), not the bare px number: at Larger text the box read
        // 16 px under 21 px messages (QC panel 5, p7-04). iPhone and iPad Safari zoom into a box under 16 px.
        style={{
          fontSize:
            typeof fontSize === "number"
              ? document.documentElement.hasAttribute("data-mari-ios-webkit")
                ? `max(16px, ${chatFontSizeCss(fontSize)})`
                : chatFontSizeCss(fontSize)
              : fontSize,
          lineHeight: 1.5,
        }}
      />
      <div
        ref={actionsRef}
        className="ov-edit-actions pointer-events-auto relative z-30 flex items-center justify-end gap-1.5"
      >
        {/* The keys, said once where a keyboard is likely (new-user panel CA-7); the buttons keep them as tooltips. */}
        <span className="mr-auto text-[0.6875rem] text-[var(--muted-foreground)] max-md:hidden" aria-hidden="true">
          {localizeUi("ui.chat.edittextarea.keysHint", { mod: isApplePlatform() ? "⌘" : "Ctrl" })}
        </span>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          aria-label={localizeUi("ui.chat.edittextarea.cancelEdit")}
          className="pointer-events-auto relative z-30 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-white/40 hover:bg-white/10 hover:text-white/70 disabled:pointer-events-none disabled:opacity-50"
          title={localizeUi("ui.chat.edittextarea.cancelEsc")}
        >
          <X size="0.8125rem" />
          <span className="ov-edit-actions__label">{localizeUi("ui.chat.edittextarea.cancel")}</span>
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          aria-label={localizeUi("ui.chat.edittextarea.saveEdit")}
          className="pointer-events-auto relative z-30 flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-emerald-400/70 hover:bg-emerald-400/10 hover:text-emerald-400 disabled:pointer-events-none disabled:opacity-50"
          title={localizeUi("ui.chat.edittextarea.saveCmdEnter")}
        >
          <Check size="0.8125rem" />
          <span className="ov-edit-actions__label">{localizeUi("ui.chat.edittextarea.save")}</span>
        </button>
      </div>
    </div>
  );
});

/** Props for a single rendered chat message, including optional scene fork actions. */
interface ChatMessageProps {
  message: Message & { swipes?: Array<{ id: string; content: string }> };
  isStreaming?: boolean;
  /** Compact paragraph presentation; full message actions stay in the history. */
  visualNovel?: boolean;
  followSpeechParagraphs?: boolean;
  visualNovelSpeech?: RoleplayTTSParagraphDetail | null;
  onVisualNovelSpeechParagraph?: (index: number) => void;
  /** Explicit VN paragraph index to render instead of automatically picking the latest paragraph. */
  visualNovelParagraphIndex?: number;
  /** Callback notifying the total number of paragraphs available in this message for VN rendering. */
  onVisualNovelParagraphCount?: (count: number) => void;
  visualNovelMediaTarget?: HTMLElement | null;
  /** Whether the live Roleplay response has begun emitting visible output. */
  streamingOutputStarted?: boolean;
  /** Frame-throttled live content that receives the same formatter as committed messages, and the caret its text ends with. */
  streamingContent?: (renderText: (text: string) => ReactNode, caret?: ReactNode) => ReactNode;
  onDelete?: (messageId: string) => void;
  onRegenerate?: (messageId: string) => void;
  onEdit?: (messageId: string, content: string) => void | Promise<void>;
  /** This message's reply failed — renders the quiet "Failed · Retry" line. */
  failedReply?: boolean;
  failedReplyReason?: string;
  onRetryFailedReply?: () => void;
  /** The reply checkup's quiet line, set only on the reply it describes. */
  replyCheckup?: ReactNode;
  onSetActiveSwipe?: (messageId: string, index: number) => void | Promise<boolean | undefined>;
  onToggleConversationStart?: ToggleConversationStart;
  memoryStartCharacterIds?: string[];
  onToggleHiddenFromAI?: ToggleHiddenFromAI;
  onPeekPrompt?: () => void;
  onBranch?: (messageId: string) => void;
  onCloneSceneFromHere?: (messageId: string) => void;
  isCloneSceneFromHereDisabled?: boolean;
  isLastAssistantMessage?: boolean;
  characterMap?: CharacterMap;
  chatMode?: string;
  isGrouped?: boolean;
  personaInfo?: PersonaInfo;
  groupChatMode?: string;
  /** This chat's Card Theming switch; undefined falls back to the retired global setting. */
  colorInlineNames?: boolean;
  /** Per-chat persona switch; unset follows colorInlineNames. */
  colorPersonaInlineNames?: boolean;
  chatCharacterIds?: string[];
  /** The chat's live active characters: a streaming merged Narrator reply shows them; a saved one keeps its own. */
  mergedGroupCharacterIds?: string[];
  /** Chat members an expression result cannot name, kept on a merged reply saved before its roster was. */
  noExpressionCharacterIds?: string[];
  /** For an earlier part of a reply split at scene breaks: its last part's extra, whose saved data its avatars use. */
  splitReplyLastPartExtra?: Record<string, unknown>;
  expressionAvatarResolver?: ExpressionAvatarResolver;
  /** Distance from the latest message (0 = newest). Used for depth-range regex filtering. */
  messageDepth?: number;
  /** 1-based ordinal position in the message list. Shown under avatar when actions visible. */
  messageIndex?: number;
  messageOrderIndex?: number;
  multiSelectMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (toggle: MessageSelectionToggle) => void;
  storyboard?: GameTurnStoryboard | null;
  storyboardGenerating?: boolean;
}

/** Regex to match a plain image URL as the entire content. */
const IMAGE_URL_RE = /^https?:\/\/\S+\.(?:gif|png|jpe?g|webp)(?:\?[^\s]*)?$/i;

const INLINE_MARKDOWN_CONTAINER_RE =
  /\*\*\*[\s\S]+?\*\*\*|\*\*[\s\S]+?\*\*|__[\s\S]+?__|(?<!\*)\*(?!\*)[\s\S]+?(?<!\*)\*(?!\*)|==[\s\S]+?==|~~[\s\S]+?~~|(?<![_\w])_[^_]+?_(?![_\w])/g;

function RoleplayThinkingDisclosure({
  thinking,
  summaryUnavailable,
  isStreaming,
  outputStarted,
  keepExpanded,
  durationMs,
}: {
  thinking: string | null;
  summaryUnavailable: boolean;
  isStreaming: boolean;
  outputStarted: boolean;
  keepExpanded: boolean;
  durationMs: number | null;
}) {
  const { t } = useTranslation();
  const contentId = useId();
  const [copied, setCopied] = useState(false);
  const { expanded, setExpanded, durationLabel } = useThinkingToggle(
    isStreaming,
    outputStarted,
    keepExpanded,
    durationMs,
  );

  return (
    <div
      data-message-thinking-inline
      data-mari-part="reasoning"
      className="mb-2 overflow-hidden rounded-md border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-panel-text)]"
    >
      <div className="flex items-center">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={expanded ? contentId : undefined}
          title={t(expanded ? "chat.message.thoughts.collapse" : "chat.message.thoughts.expand")}
          onClick={() => setExpanded((value) => !value)}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-2.5 py-2 text-left text-[0.75rem] font-medium text-[var(--marinara-chat-chrome-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-button-bg-hover)]"
        >
          <Brain
            size="0.875rem"
            aria-hidden="true"
            className={cn("shrink-0", isStreaming && !outputStarted && "animate-pulse")}
          />
          <span className="min-w-0 flex-1">{durationLabel}</span>
          <ChevronRight
            size="0.875rem"
            aria-hidden="true"
            className={cn("shrink-0 transition-transform", expanded && "rotate-90")}
          />
        </button>
        {!summaryUnavailable && thinking && (
          <button
            type="button"
            onClick={async () => {
              if (!(await copyToClipboard(thinking))) {
                toast.error(t("chat.message.thoughts.copyFailed"));
                return;
              }
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            aria-label={t(copied ? "chat.message.thoughts.copied" : "chat.message.thoughts.copy")}
            title={t(copied ? "chat.message.thoughts.copied" : "chat.message.thoughts.copy")}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-[var(--marinara-chat-chrome-text)] hover:bg-[var(--marinara-chat-chrome-button-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]"
          >
            {copied ? <Check size="0.875rem" aria-hidden="true" /> : <Copy size="0.875rem" aria-hidden="true" />}
          </button>
        )}
      </div>
      {expanded && (
        <div
          id={contentId}
          className="max-h-64 overflow-y-auto border-t border-[var(--marinara-chat-chrome-panel-border)] px-2.5 py-2 text-[0.75rem] leading-relaxed"
        >
          {summaryUnavailable ? (
            <div>
              <p className="font-medium text-[var(--marinara-chat-chrome-panel-title)]">
                {t("chat.message.thoughts.unavailable.title")}
              </p>
              <p className="mt-1 text-[var(--marinara-chat-chrome-panel-muted)]">
                {t("chat.message.thoughts.unavailable.description")}
              </p>
            </div>
          ) : (
            <pre className="whitespace-pre-wrap break-words font-[inherit]">{thinking}</pre>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Process speaker tags into ReactNodes with per-character dialogue coloring.
 * Non-speaker text gets the default dialogueColor. `splitParts` comes from createSpeakerPartSplitter, one per reply.
 */
function renderWithSpeakerTags(
  text: string,
  splitParts: (text: string) => RoleplaySpeakerPart[],
  defaultDialogueColor: string | undefined,
  speakerColorMap: Map<string, string> | undefined,
  boldDialogue = true,
  ownDialogueColor = false,
): ReactNode[] {
  const renderLine = (line: string, color = defaultDialogueColor, own = ownDialogueColor) =>
    highlightDialogue(line, color, boldDialogue, own);

  // #10593: a tag the reply left open runs on into later blocks, and a tag inside code stays text.
  const parts = splitParts(text);
  if (!parts.some((part) => part.speaker !== null)) return renderLine(parts[0]?.text ?? "", defaultDialogueColor);

  // Keep each narration chunk's Markdown keys local to that chunk.
  return parts.map((part, index) => {
    if (part.speaker === null) {
      return <Fragment key={`n${index}`}>{renderLine(part.text, defaultDialogueColor)}</Fragment>;
    }
    const speakerColor = speakerTagColor(speakerColorMap, part.speaker);
    return (
      <span key={`s${index}`}>{speakerColor ? renderLine(part.text, speakerColor, true) : renderLine(part.text)}</span>
    );
  });
}

function collectInlineMarkdownRanges(text: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const regex = new RegExp(INLINE_MARKDOWN_CONTAINER_RE.source, INLINE_MARKDOWN_CONTAINER_RE.flags);
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    ranges.push([match.index, match.index + match[0].length]);
  }
  return ranges;
}

/**
 * Highlight quoted dialogue — text in supported dialogue quote pairs
 * like "", «», 「」, and 『』 gets bold + colored.
 *
 * Single quotes ('') are intentionally excluded because after curly-quote
 * normalization (' → ') they are indistinguishable from apostrophes,
 * causing false positives like "it's nice, isn't it" being partially bolded.
 *
 * Detects quote pairs on the RAW text first, then applies inline markdown
 * within each segment. This ensures that markdown syntax inside dialogue
 * (e.g. "A *long* day") doesn't split the quote across multiple nodes
 * and prevent dialogue bolding.
 *
 * Code spans (`…`), images (![…](…)), and links ([…](…)) are treated as
 * protected zones — quotes inside them are not matched as dialogue.
 *
 * `ownDialogueColor` marks a character's or persona's own color, which keeps
 * winning over Apply preset colors (see chat-widget-surfaces.css).
 */
function highlightDialogue(
  text: string,
  dialogueColor?: string,
  boldDialogue = true,
  ownDialogueColor = false,
): ReactNode[] {
  // Step 1: Find protected zones where quotes should NOT trigger dialogue detection.
  // Code spans, images, and links may legitimately contain quotation marks.
  const protectedRanges: Array<[number, number]> = [];
  const protectedRe = /`[^`\n]+`|!?\[[^\]]*\]\([^)]+\)/g;
  let pm: RegExpExecArray | null;
  while ((pm = protectedRe.exec(text)) !== null) {
    protectedRanges.push([pm.index, pm.index + pm[0].length]);
  }
  const isProtected = (pos: number) => protectedRanges.some(([s, e]) => pos >= s && pos < e);
  const markdownRanges = collectInlineMarkdownRanges(text);
  const isInsideInlineMarkdown = (start: number, end: number) => markdownRanges.some(([s, e]) => start > s && end < e);

  // Step 2: Find quote pairs, skipping protected zones and quotes already enclosed by inline markdown.
  const quoteRe = new RegExp(`(?:${DIALOGUE_QUOTE_PATTERN_SOURCE})`, "g");
  const quotePairs: Array<{ start: number; end: number }> = [];
  let qm: RegExpExecArray | null;
  while ((qm = quoteRe.exec(text)) !== null) {
    const start = qm.index;
    const end = qm.index + qm[0].length;
    if (!isProtected(start) && !isInsideInlineMarkdown(start, end)) {
      quotePairs.push({ start, end });
    }
  }

  if (quotePairs.length === 0) {
    return applyInlineMarkdown(text, "m");
  }

  // Step 3: Split text into quoted / non-quoted segments and render.
  const result: ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;

  for (const q of quotePairs) {
    // Non-quoted text before this pair — apply markdown only
    if (q.start > lastIndex) {
      result.push(...applyInlineMarkdown(text.slice(lastIndex, q.start), `m${key}`));
    }

    const raw = text.slice(q.start, q.end);
    const openQuote = raw[0];
    const closeQuote = raw[raw.length - 1];
    const inner = raw.slice(1, -1);
    const DialogueTag = boldDialogue ? "strong" : "span";

    // Apply markdown inside the quoted text, then wrap in a dialogue span/strong.
    const innerNodes = applyInlineMarkdown(inner, `mq${key}`);
    result.push(
      <DialogueTag
        key={`d${key++}`}
        // Themes style speech through this part (--mari-dialogue-weight, theme-tokens.css).
        data-mari-part="dialogue"
        // A character's or persona's own colour is kept; the default one follows --mari-dialogue-color.
        style={
          dialogueColor
            ? { color: ownDialogueColor ? dialogueColor : `var(--mari-dialogue-color, ${dialogueColor})` }
            : undefined
        }
        className={!dialogueColor ? "text-black dark:text-white" : ownDialogueColor ? CHARACTER_COLOR_CLASS : undefined}
      >
        {openQuote}
        {innerNodes}
        {closeQuote}
      </DialogueTag>,
    );

    lastIndex = q.end;
  }

  // Remaining text after the last quote pair
  if (lastIndex < text.length) {
    result.push(...applyInlineMarkdown(text.slice(lastIndex), `mt${key}`));
  }

  return result;
}

const MD_IMAGE_HTML_RE = /!\[([^\]]*)\]\(((?:https?:\/\/[^)\s]+|card:\/\/[^)\s]+|\/api\/[^)\s]+))\)/g;

/**
 * Extract the brightest solid color from a gradient string.
 * Handles formats like: gradient(linear-gradient(90deg, #ff6b6b, #4ecdc4))
 * Parses all color stops, converts to RGB, and picks the one with highest
 * perceived luminance (0.299*R + 0.587*G + 0.114*B).
 * Falls back to a sensible default if extraction fails.
 */
function extractSolidColorFromGradient(gradientStr: string): string {
  const inner = gradientStr.replace(/^gradient\(\s*/i, "").replace(/\s*\)$/i, "");

  const colors: string[] = [];

  // Hex colors (#rgb, #rrggbb, #rrggbbaa)
  const hexMatches = inner.match(/#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g);
  if (hexMatches) colors.push(...hexMatches);

  // rgb/rgba colors
  const rgbMatches = inner.match(/rgba?\([^)]+\)/gi);
  if (rgbMatches) colors.push(...rgbMatches);

  // hsl/hsla colors
  const hslMatches = inner.match(/hsla?\([^)]+\)/gi);
  if (hslMatches) colors.push(...hslMatches);

  // Named CSS colors (extended list)
  const namedMatches = inner.match(
    /\b(red|blue|green|yellow|purple|orange|pink|cyan|magenta|white|black|gray|grey|brown|navy|teal|lime|gold|crimson|salmon|coral|turquoise|indigo|violet|silver|maroon|olive|aqua|fuchsia|azure|beige|chocolate|lavender|plum|orchid|tan|wheat|ivory|seashell|snow|linen|khaki|goldenrod|darkred|darkblue|darkgreen|lightblue|lightgreen|lightcoral|lightpink|lightsalmon|lightseagreen|skyblue|steelblue|royalblue|midnightblue|dodgerblue|deepskyblue|cornflowerblue|mediumslateblue|slateblue|darkslateblue|mediumpurple|rebeccapurple|darkorchid|darkviolet|mediumorchid|thistle|orchid|violet|indigo|darkmagenta|mediumvioletred|palevioletred|hotpink|deeppink|lightpink|pink|palegoldenrod|lemonchiffon|lightyellow|lightgoldenrodyellow)\b/gi,
  );
  if (namedMatches) colors.push(...namedMatches);

  // No parseable stop (for example `var(--x)` or `color-mix()`): keep the original value.
  if (colors.length === 0) return gradientStr;

  const toRgb = (color: string): { r: number; g: number; b: number } | null => {
    // Hex
    if (color.startsWith("#")) {
      let hex = color.slice(1);
      if (hex.length === 3)
        hex = hex
          .split("")
          .map((c) => c + c)
          .join("");
      if (hex.length === 4)
        hex = hex
          .slice(0, 3)
          .split("")
          .map((c) => c + c)
          .join("");
      if (hex.length >= 6) {
        return {
          r: parseInt(hex.slice(0, 2), 16),
          g: parseInt(hex.slice(2, 4), 16),
          b: parseInt(hex.slice(4, 6), 16),
        };
      }
      return null;
    }

    const rgbMatch = color.match(/rgba?\(([^)]+)\)/i);
    if (rgbMatch) {
      const parts = rgbMatch[1].split(",").map((p) => parseFloat(p.trim()));
      if (parts.length >= 3) {
        return { r: parts[0], g: parts[1], b: parts[2] };
      }
      return null;
    }

    const hslMatch = color.match(/hsla?\(([^)]+)\)/i);
    if (hslMatch) {
      const parts = hslMatch[1].split(",").map((p) => parseFloat(p.trim().replace("%", "")));
      if (parts.length >= 3) {
        const h = parts[0] / 360;
        const s = parts[1] / 100;
        const l = parts[2] / 100;
        const hue2rgb = (p: number, q: number, t: number) => {
          if (t < 0) t += 1;
          if (t > 1) t -= 1;
          if (t < 1 / 6) return p + (q - p) * 6 * t;
          if (t < 1 / 2) return q;
          if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
          return p;
        };
        const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const p = 2 * l - q;
        return {
          r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
          g: Math.round(hue2rgb(p, q, h) * 255),
          b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
        };
      }
      return null;
    }

    // Named colors go through the canvas's color parser.
    if (typeof document !== "undefined") {
      const ctx = document.createElement("canvas").getContext("2d");
      if (ctx) {
        ctx.fillStyle = color;
        const computed = ctx.fillStyle;
        if (computed.startsWith("#")) {
          return toRgb(computed);
        }
        if (computed.startsWith("rgb")) {
          return toRgb(computed);
        }
      }
    }

    return null;
  };

  const luminance = (rgb: { r: number; g: number; b: number }) => 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;

  let bestColor = colors[0];
  let bestLuminance = -1;

  for (const color of colors) {
    const rgb = toRgb(color);
    if (!rgb) continue;
    const lum = luminance(rgb);
    if (lum > bestLuminance) {
      bestLuminance = lum;
      bestColor = color;
    }
  }

  const bestRgb = toRgb(bestColor);
  if (bestRgb) {
    return `#${bestRgb.r.toString(16).padStart(2, "0")}${bestRgb.g.toString(16).padStart(2, "0")}${bestRgb.b.toString(16).padStart(2, "0")}`;
  }

  return bestColor;
}
/**
 * Color character names in text, skipping any name that appears inside
 * quotation marks (dialogue). Works on raw text before dialogue highlighting.
 * Supports gradient colors via background-clip and bold weight.
 */
function colorNamesSkippingQuotes(text: string, nameColorMap: Map<string, string>, textShadow?: string): string {
  if (!text || nameColorMap.size === 0) return text;
  const names = Array.from(nameColorMap.keys());
  if (names.length === 0) return text;
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  const nameRegex = new RegExp(`\\b(${escaped.join("|")})\\b`, "gi");

  // Quote pairs to track: straight, curly, guillemet, Japanese corner brackets
  const openQuotes = ['"', "\u201C", "\u00AB", "\u300C", "\u300E"];
  const closeQuotes = ['"', "\u201D", "\u00BB", "\u300D", "\u300F"];

  const result: string[] = [];
  let lastIndex = 0;
  let inQuotes = false;
  let activeQuoteIdx = -1;
  let quoteStartPos = -1;
  let i = 0;
  // Cache the next match so the regex is not re-run for every character.
  nameRegex.lastIndex = 0;
  let nextMatch: RegExpExecArray | null = nameRegex.exec(text);

  while (i < text.length) {
    const char = text[i];
    if (!inQuotes) {
      const openIdx = openQuotes.indexOf(char);
      if (openIdx >= 0) {
        inQuotes = true;
        activeQuoteIdx = openIdx;
        quoteStartPos = i;
        i++;
        continue;
      }
    } else {
      // Check for the matching close quote (or any close quote for straight quotes)
      const closeIdx =
        activeQuoteIdx === 0
          ? closeQuotes.indexOf(char, 0) // straight quotes — either direction matches
          : closeQuotes.indexOf(char, activeQuoteIdx);
      if (closeIdx >= 0 && (activeQuoteIdx === 0 || closeIdx === activeQuoteIdx)) {
        inQuotes = false;
        activeQuoteIdx = -1;
        quoteStartPos = -1;
        i++;
        continue;
      }
    }
    // Safety valve: unmatched quote — reset after 500 chars of "dialogue"
    if (inQuotes && quoteStartPos >= 0 && i - quoteStartPos > 500) {
      inQuotes = false;
      activeQuoteIdx = -1;
      quoteStartPos = -1;
    }
    // If not in quotes, try to match a name at this position
    if (!inQuotes) {
      while (nextMatch && nextMatch.index < i) {
        nameRegex.lastIndex = i;
        nextMatch = nameRegex.exec(text);
      }
      const match = nextMatch;
      if (match && match.index === i && match[0].length > 0) {
        if (i > lastIndex) {
          result.push(text.slice(lastIndex, i));
        }
        const matchedName = match[0];
        const color = nameColorMap.get(matchedName.toLowerCase());
        if (color) {
          if (isGradientNameColor(color)) {
            const style = gradientNameColorStyle(color);
            const styleStr = Object.entries(style)
              .map(([k, v]) => `${k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase())}:${v}`)
              .join(";");
            const dropShadow = textShadow ? `;text-shadow:none;filter:drop-shadow(${textShadow})` : ";text-shadow:none";
            result.push(
              `<span style="${styleStr};font-weight:700;-webkit-text-stroke:0px;paint-order:fill${dropShadow}">${matchedName}</span>`,
            );
          } else {
            result.push(
              `<span style="color:${color};-webkit-text-fill-color:${color};font-weight:700">${matchedName}</span>`,
            );
          }
        } else {
          result.push(matchedName);
        }
        i += matchedName.length;
        lastIndex = i;
        continue;
      }
    }

    i++;
  }

  if (lastIndex < text.length) {
    result.push(text.slice(lastIndex));
  }

  return result.length > 0 ? result.join("") : text;
}

/**
 * Color character names in React nodes, skipping any name inside a
 * dialogue-colored span (which represents quoted text in the markdown path).
 * Creates proper React <span> elements with style objects.
 */
function colorNamesInNodes(
  nodes: ReactNode | ReactNode[],
  nameColorMap: Map<string, string>,
  textShadow?: string,
): ReactNode | ReactNode[] {
  if (!nodes || nameColorMap.size === 0) return nodes;
  const names = Array.from(nameColorMap.keys());
  if (names.length === 0) return nodes;
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  const nameRegex = new RegExp(`\\b(${escaped.join("|")})\\b`, "gi");

  // Names inside code and inside dialogue with a color of its own stay as they are.
  const keepsItsText = (element: React.ReactElement): boolean => {
    if (element.type === "code" || element.type === "pre") return true;
    const props = element.props as Record<string, unknown>;
    if ("data-spk" in props) return true;
    if (props.style && typeof props.style === "object") {
      const style = props.style as Record<string, unknown>;
      if ("color" in style || "WebkitTextFillColor" in style) return true;
    }
    if (element.type === "font") return true;
    return false;
  };

  const processString = (str: string, nodeIdx: number): ReactNode => {
    if (!str || str.length === 0) return str;
    const parts: ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let k = 0;
    nameRegex.lastIndex = 0;
    while ((match = nameRegex.exec(str)) !== null) {
      if (match[0].length === 0) {
        nameRegex.lastIndex += 1;
        continue;
      }
      if (match.index > lastIndex) parts.push(str.slice(lastIndex, match.index));
      const matchedName = match[0];
      const color = nameColorMap.get(matchedName.toLowerCase());
      if (color) {
        if (isGradientNameColor(color)) {
          const style: React.CSSProperties = {
            ...gradientNameColorStyle(color),
            display: "inline",
            fontWeight: 700,
            WebkitTextStroke: "0px",
            paintOrder: "fill",
            textShadow: "none",
            ...(textShadow ? { filter: `drop-shadow(${textShadow})` } : {}),
          };
          parts.push(
            <span key={`name-color-${nodeIdx}-${k++}`} style={style}>
              {matchedName}
            </span>,
          );
        } else {
          const style: React.CSSProperties = {
            color,
            WebkitTextFillColor: color,
            fontWeight: 700,
          };
          parts.push(
            <span key={`name-color-${nodeIdx}-${k++}`} style={style}>
              {matchedName}
            </span>,
          );
        }
      } else {
        parts.push(matchedName);
      }
      lastIndex = match.index + matchedName.length;
    }
    if (parts.length === 0) return str;
    if (lastIndex < str.length) parts.push(str.slice(lastIndex));
    return parts;
  };

  return mapRenderedText(nodes, processString, keepsItsText);
}

/**
 * Render message content, handling both plain text with dialogue highlighting
 * and HTML blocks that should be rendered as actual HTML.
 */
function renderContent(
  text: string,
  dialogueColor?: string,
  speakerColorMap?: Map<string, string>,
  boldDialogue = true,
  /** Goes in front of the names in the HTML of a message, so no two texts on screen may share it. */
  htmlId = "mari-html-message-content",
  quoteFormat: QuoteFormat = "straight",
  selfCharacterId?: string | null,
  galleryIndex?: ChatGalleryIndex | null,
  nameColorMap?: Map<string, string> | null,
  textShadow?: string,
  ownDialogueColor = false,
  remoteImages: RemoteImagePolicy = currentRemoteImagePolicy(),
  controls = true,
): ReactNode {
  // Portable card://self/gallery refs resolve to the speaking character before
  // any rendering, covering both the markdown branch and the embedded-HTML
  // branch (whose resolveCardAssetUrl then sees an absolute card URL). The
  // chat-wide index lets merged group replies fall back to whichever chat
  // character owns the file when the speaker does not.
  const selfResolved = resolveSelfCardAssets(text, selfCharacterId, galleryIndex);
  const code = protectMarkdownCode(selfResolved);
  // The CSS comes out first: the steps below change quotes and color names, which would break it.
  const { html: withoutCss, css: rawStyleBlocks } = extractChatStyleBlocks(decodeEncodedChatHtmlTags(code.text));
  const normalized = decodeEncodedSpeakerTags(formatTextQuotes(withoutCss, quoteFormat));

  // Strip speaker tags before HTML detection (they aren't real HTML)
  const withoutSpeakerTags = normalized.replace(/<\/?speaker(?:="[^"]*")?>/g, "");

  const isHtmlPath = HTML_TAG_RE.test(withoutSpeakerTags);

  // Markdown path — renderMarkdownBlocks handles headings, *** and --- horizontal rules,
  // and delegates the rest to speaker-tag / dialogue rendering.
  // Name coloring runs AFTER on the React tree so injected spans don't
  // interfere with paragraph splitting or trigger the HTML path.
  if (!isHtmlPath) {
    const splitSpeakerParts = createSpeakerPartSplitter();
    const markdownResult = renderMarkdownBlocks(code.restoreSource(normalized), (seg, _kp) =>
      renderWithSpeakerTags(seg, splitSpeakerParts, dialogueColor, speakerColorMap, boldDialogue, ownDialogueColor),
    );
    if (nameColorMap && nameColorMap.size > 0) {
      return colorNamesInNodes(markdownResult, nameColorMap, textShadow);
    }
    return markdownResult;
  }

  const withNameColors =
    nameColorMap && nameColorMap.size > 0 ? colorNamesSkippingQuotes(normalized, nameColorMap, textShadow) : normalized;

  // For HTML content, replace speaker tags with color-annotated spans (preserves per-character colors).
  // Code is still protected here, so a tag inside it stays text (#10593).
  const stripped = splitRoleplaySpeakerParts(withNameColors)
    .parts.map(({ speaker, text: part }) => {
      const color = speaker === null ? undefined : speakerTagColor(speakerColorMap, speaker);
      return color ? `<span data-spk="${color}">${part}</span>` : part;
    })
    .join("");

  const withBreaks = convertChatHtmlNewlines(stripped);

  // Convert markdown images to <img> before sanitization so DOMPurify validates them.
  // Keep tags minimal (no class, only loading/decoding attrs) — styling is via .mari-message-content img in CSS
  // to avoid the dialogue-bolding regex mangling attribute quotes.
  const withImages = resolveCardAssetImageSources(
    normalizeCardAssetImageSyntax(withBreaks).replace(MD_IMAGE_HTML_RE, (_m, alt: string, url: string) => {
      const src = escapeXmlAttribute(resolveCardAssetUrl(url));
      const safeAlt = escapeXmlAttribute(alt || "image");
      return `<img src="${src}" alt="${safeAlt}" loading="lazy" decoding="async">`;
    }),
  );

  // Pictures the chat may size; an <img> the author styled or classed is left alone.
  const sizable = markChatPictures(withImages);

  // Images from other sites are held in the final pass below, after the dialogue and Markdown steps.
  const controlIdPrefix = controls ? `${htmlId}-` : undefined;
  const clean = sanitizeChatHtml(sizable, { allowStyle: true, remoteImages: "keep", controlIdPrefix });

  // Apply dialogue bolding inside sanitised HTML with per-speaker color support.
  const withDialogue = (() => {
    // Sanitize a CSS color value — only allow safe color formats
    const safeColor = (c: string) =>
      /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]+|rgba?\([\d,.\s%]+\)|hsla?\([\d,.\s%]+\))$/.test(c) ? c : "inherit";
    const insideTag = (text: string, offset: number) => {
      const before = text.slice(0, offset);
      return before.lastIndexOf("<") > before.lastIndexOf(">");
    };
    const dialogueTag = boldDialogue ? "strong" : "span";
    // Pass 1: color quotes inside speaker-annotated spans with their specific colors
    const afterSpeaker = clean.replace(
      /<span[^>]*\bdata-spk="([^"]*)"[^>]*>([\s\S]*?)<\/span>/g,
      (_m: string, color: string, content: string) => {
        const validColor = safeColor(color);
        const speakerQuoteRe = new RegExp(`(?<![=\\w])(?:${HTML_SAFE_DIALOGUE_QUOTE_PATTERN_SOURCE})`, "g");
        return content.replace(speakerQuoteRe, (match: string, offset: number) => {
          if (insideTag(content, offset)) return match;
          return `<${dialogueTag} class="${CHARACTER_COLOR_CLASS}" style="color:${validColor}">${match}</${dialogueTag}>`;
        });
      },
    );
    // Pass 2: color remaining quotes with default dialogue color, skipping already-wrapped text
    const remainingQuoteRe = new RegExp(`(?<![=\\w])(?:${HTML_SAFE_DIALOGUE_QUOTE_PATTERN_SOURCE})`, "g");
    return afterSpeaker.replace(remainingQuoteRe, (match, offset) => {
      if (insideTag(afterSpeaker, offset)) return match;
      const before = afterSpeaker.slice(0, offset);
      if (/<(?:strong|span)[^>]*>\s*$/.test(before.slice(Math.max(0, before.length - 300)))) return match;
      // Skip if inside a <font> tag (author-specified colors take priority)
      const lastFontOpen = before.lastIndexOf("<font ");
      if (lastFontOpen !== -1) {
        const lastFontClose = before.lastIndexOf("</font>");
        if (lastFontClose < lastFontOpen) return match;
      }
      const highlightColor = safeColor(dialogueColor ?? "white");
      const colorClass = ownDialogueColor ? CHARACTER_COLOR_CLASS : FALLBACK_DIALOGUE_CLASS;
      return `<${dialogueTag} class="${colorClass}" style="color:${highlightColor}">${match}</${dialogueTag}>`;
    });
  })();

  const withMarkdown = applyInlineMarkdownHTML(withDialogue);
  const html = sanitizeChatHtml(code.restoreHtml(withMarkdown), { allowStyle: true, remoteImages, controlIdPrefix });
  const sheet = messageStyleSheet(rawStyleBlocks, { remoteUrls: remoteImages.loadAll, controls });

  return <MessageHtml html={html} sheet={sheet} id={htmlId} text={text} />;
}

/**
 * Mark the runs of already-resolved text that the player's answers filled in.
 * Walks the rendered React tree like `colorNamesInNodes`, so no markup is put
 * into the text itself (a `<mark>` string would flip HTML detection).
 */
function highlightAnswersInNodes(nodes: ReactNode, values: readonly string[], template: string): ReactNode {
  const processString = (str: string, nodeIdx: number): ReactNode => {
    const segments = highlightAnswerValues(str, values, template);
    if (!segments.some((segment) => segment.yours)) return str;
    return segments.map((segment, i) =>
      segment.yours ? (
        <mark key={`answer-${nodeIdx}-${i}`} className={HIGHLIGHT_CLASS}>
          {segment.text}
        </mark>
      ) : (
        segment.text
      ),
    );
  };

  return mapRenderedText(nodes, processString);
}

export function RoleplayMessagePreview({
  content,
  dialogueColor,
  className,
  selfCharacterId,
  answerValues,
  answerTemplate = "",
  controls = true,
}: {
  content: string;
  dialogueColor?: string;
  className?: string;
  /** Character the previewed greeting belongs to — resolves card://self refs. */
  selfCharacterId?: string | null;
  /** The player's answers inside `content`, to mark. Keep the array stable between renders. */
  answerValues?: readonly string[];
  /** The raw text `content` was resolved from, so the card author's own words are never marked. */
  answerTemplate?: string;
  /** Off where the preview is part of a button, which leaves nothing to tick or open in it. */
  controls?: boolean;
}) {
  const previewId = useId();
  const { chatFontColor, defaultDialogueColor, theme, textStrokeWidth, textStrokeColor, boldDialogue, quoteFormat } =
    useUIStore(
      useShallow((state) => ({
        chatFontColor: selectChatFontColor(state),
        defaultDialogueColor: selectDefaultDialogueColor(state),
        theme: state.theme,
        textStrokeWidth: selectTextStrokeWidth(state),
        textStrokeColor: selectTextStrokeColor(state),
        boldDialogue: state.boldDialogue ?? true,
        quoteFormat: state.quoteFormat,
      })),
    );
  const remoteImages = useRemoteImagePolicy();
  const resolvedDialogueColor = dialogueColor || defaultDialogueColor || getDefaultChatTextColor(theme);
  const htmlId = `mari-html-greeting-${previewId.replace(/[^a-zA-Z0-9_-]/g, "") || "preview"}`;
  const isHtmlContent = containsChatHtml(content);
  const previewStyle = useMemo<React.CSSProperties>(
    () => ({
      ...(chatFontColor ? { color: chatFontColor } : {}),
      WebkitTextStroke: `var(--mari-text-outline, ${textStrokeWidth > 0 ? `${textStrokeWidth}px ${textStrokeColor}` : "0px transparent"})`,
      paintOrder: "stroke fill",
    }),
    [chatFontColor, textStrokeColor, textStrokeWidth],
  );
  const renderedContent = useMemo(() => {
    const rendered = renderContent(
      content,
      resolvedDialogueColor,
      undefined,
      boldDialogue,
      htmlId,
      quoteFormat,
      selfCharacterId,
      undefined, // galleryIndex
      undefined, // nameColorMap
      undefined, // textShadowStr
      !!dialogueColor,
      remoteImages,
      controls,
    );
    // An HTML-path greeting is one sanitized HTML string with no React text nodes, so it shows the resolved
    // text without highlights.
    return answerValues && answerValues.length > 0
      ? highlightAnswersInNodes(rendered, answerValues, answerTemplate)
      : rendered;
  }, [
    answerTemplate,
    answerValues,
    boldDialogue,
    content,
    controls,
    dialogueColor,
    htmlId,
    quoteFormat,
    remoteImages,
    resolvedDialogueColor,
    selfCharacterId,
  ]);

  return (
    <div
      className={cn("mari-message-content block break-words", !isHtmlContent && "whitespace-pre-wrap", className)}
      style={previewStyle}
    >
      {renderedContent}
    </div>
  );
}

function isGradientNameColor(color?: string): color is string {
  return typeof color === "string" && /gradient\(/i.test(color.trim());
}

function solidNameColorStyle(color?: string): React.CSSProperties | undefined {
  const value = color?.trim();
  if (!value || isGradientNameColor(value)) return undefined;
  return { color: value, WebkitTextFillColor: value };
}

function gradientNameColorStyle(color: string): React.CSSProperties {
  return {
    backgroundImage: color.trim(),
    backgroundRepeat: "no-repeat",
    backgroundSize: "100% 100%",
    WebkitBackgroundClip: "text",
    WebkitTextFillColor: "transparent",
    backgroundClip: "text",
    color: "transparent",
    display: "inline-block",
  };
}

function NameColorText({ color, children }: { color?: string; children: ReactNode }) {
  return isGradientNameColor(color) ? <span style={gradientNameColorStyle(color)}>{children}</span> : <>{children}</>;
}

// Keep visibility and streaming subscriptions off the rows that never cycle.
// A pause leaves the visible avatar and its click target on the same character.
function NarratorCycle({ row, onTick }: { row: React.RefObject<Element | null>; onTick: () => void }) {
  const paused = useAtRest();
  const onScreen = useOnScreen(row, true);
  const streaming = useChatStore((state) => state.isStreaming);
  useEffect(() => {
    if (paused || !onScreen || streaming) return;
    const timer = window.setInterval(onTick, 2000);
    return () => window.clearInterval(timer);
  }, [paused, onScreen, streaming, onTick]);
  return null;
}

export const ChatMessage = memo(function ChatMessage({
  message,
  isStreaming,
  visualNovel = false,
  followSpeechParagraphs = false,
  visualNovelSpeech,
  onVisualNovelSpeechParagraph,
  visualNovelParagraphIndex,
  onVisualNovelParagraphCount,
  visualNovelMediaTarget,
  streamingOutputStarted = false,
  streamingContent,
  onDelete,
  onRegenerate,
  onEdit,
  failedReply,
  failedReplyReason,
  onRetryFailedReply,
  replyCheckup,
  onSetActiveSwipe,
  onToggleConversationStart,
  memoryStartCharacterIds,
  onToggleHiddenFromAI,
  onPeekPrompt,
  onBranch,
  onCloneSceneFromHere,
  isCloneSceneFromHereDisabled,
  isLastAssistantMessage,
  characterMap,
  chatMode,
  isGrouped,
  personaInfo,
  groupChatMode,
  colorInlineNames: chatColorInlineNames,
  colorPersonaInlineNames: chatColorPersonaInlineNames,
  chatCharacterIds,
  mergedGroupCharacterIds,
  noExpressionCharacterIds,
  splitReplyLastPartExtra,
  expressionAvatarResolver,
  messageDepth,
  messageIndex,
  messageOrderIndex,
  multiSelectMode,
  isSelected,
  onToggleSelect,
  storyboard,
  storyboardGenerating,
}: ChatMessageProps) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const isUser = message.role === "user";
  const isSystem = message.role === "system";
  const isNarrator = message.role === "narrator";
  const isRoleplay = chatMode === "roleplay";
  const vnPortraitScale = useUIStore((state) => (visualNovel ? state.roleplayVnPortraitScale : 1));
  // Settings › Chatting › Show the date on every message: the date on every message, not only on another day's.
  const showTimestampDates = useUIStore((state) => state.showTimestamps);
  const overhaulActive = useOverhaulActive();
  // Phones and tablets with the overhaul: no action row on messages; long-press opens the action sheet.
  const overhaulMobile = useOverhaulTouchMessages();
  // Settings > Chatting > Message buttons: which buttons sit on the message (the rest wait in ⋯).
  const rpShownButtons = useMessageButtons("roleplay");
  // Continue: only the chat's last message, when it is an AI reply and nothing is generating.
  const onContinueMessage = useContinueMessage(message.chatId, message.id);
  const alwaysDisplaySwipeMenu = useUIStore((state) =>
    isRoleplay
      ? state.alwaysDisplayRoleplaySwipeMenu
      : chatMode === "conversation" && state.alwaysDisplayConversationSwipeMenu,
  );
  const {
    chatFontSize,
    chatFontColor,
    defaultDialogueColor,
    theme,
    chatFontOpacity,
    roleplayAvatarStyle,
    roleplayAvatarScale,
    roleplayAvatarsScrollable,
    roleplayStretchMessages,
    roleplayNarratorAvatarCycling,
    roleplayNarratorAvatarBorders,
    showRoleplayThinkingInMessages,
    keepRoleplayThinkingExpanded,
    textStrokeWidth,
    textStrokeColor,
    showModelName,
    showTokenUsage,
    showMessageNumbers,
    boldDialogue,
    legacyColorInlineNames,
    disableInlineNameGradients,
    editMessageOnDoubleClick,
    quoteFormat,
    ttsLineVolume,
    setTTSLineVolume,
  } = useUIStore(
    useShallow((s) => ({
      chatFontSize: s.chatFontSize,
      chatFontColor: selectChatFontColor(s),
      defaultDialogueColor: selectDefaultDialogueColor(s),
      theme: s.theme,
      chatFontOpacity: s.chatFontOpacity,
      roleplayAvatarStyle: selectRoleplayAvatarStyle(s),
      roleplayAvatarScale: s.roleplayAvatarScale,
      roleplayAvatarsScrollable: s.roleplayAvatarsScrollable,
      roleplayStretchMessages: s.roleplayStretchMessages,
      roleplayNarratorAvatarCycling: s.roleplayNarratorAvatarCycling,
      roleplayNarratorAvatarBorders: s.roleplayNarratorAvatarBorders,
      showRoleplayThinkingInMessages: s.showRoleplayThinkingInMessages,
      keepRoleplayThinkingExpanded: s.keepRoleplayThinkingExpanded,
      textStrokeWidth: selectTextStrokeWidth(s),
      textStrokeColor: selectTextStrokeColor(s),
      showModelName: s.showModelName,
      showTokenUsage: s.showTokenUsage,
      showMessageNumbers: s.showMessageNumbers,
      boldDialogue: s.boldDialogue ?? true,
      legacyColorInlineNames: s.colorInlineNames,
      disableInlineNameGradients: s.disableInlineNameGradients,
      editMessageOnDoubleClick: s.editMessageOnDoubleClick,
      quoteFormat: s.quoteFormat,
      ttsLineVolume: s.ttsLineVolume,
      setTTSLineVolume: s.setTTSLineVolume,
    })),
  );
  const colorInlineNames = chatColorInlineNames ?? legacyColorInlineNames;
  const colorPersonaInlineNames = resolvePersonaInlineNames(chatColorPersonaInlineNames, !!colorInlineNames);
  const remoteImages = useRemoteImagePolicy();
  // Build reusable text style objects (memoized to avoid unnecessary DOM updates)
  // The outline is the user's Text Outline setting unless a theme sets --mari-text-outline (for
  // example `0` to turn it off, or `1px #3b2a1a`), so themes don't need !important against it.
  const textStrokeStyle = useMemo<React.CSSProperties>(
    () => ({
      WebkitTextStroke: `var(--mari-text-outline, ${textStrokeWidth > 0 ? `${textStrokeWidth}px ${textStrokeColor}` : "0px transparent"})`,
      paintOrder: "stroke fill",
    }),
    [textStrokeWidth, textStrokeColor],
  );
  const textShadowStr = textStrokeWidth > 0 ? `0px 0px ${textStrokeWidth}px ${textStrokeColor}` : "";
  const messageTextStyle = useMemo<React.CSSProperties>(
    () => ({
      fontSize: chatFontSizeCss(chatFontSize),
      // Themes set reading line height with --mari-chat-line-height; Accessibility > Line spacing still wins.
      lineHeight: "var(--mari-chat-line-height, 1.5)",
      ...(chatFontColor ? { color: `var(--mari-chat-resolved-text, ${chatFontColor})` } : {}),
      ...textStrokeStyle,
    }),
    [chatFontSize, chatFontColor, textStrokeStyle],
  );
  // The bubble around the text keeps the stock line height, so --mari-chat-line-height spaces the
  // reply's lines without stretching its name row.
  const bubbleTextStyle = useMemo<React.CSSProperties>(
    () => ({ ...messageTextStyle, lineHeight: "1.5" }),
    [messageTextStyle],
  );
  const roleplayAvatarScaleStyle = useMemo<React.CSSProperties>(
    () => ({ "--roleplay-avatar-scale": roleplayAvatarScale }) as React.CSSProperties,
    [roleplayAvatarScale],
  );
  // The Glued Side Panel's rail is narrower on phones, which changes the shape a crop is fitted to.
  const phoneAvatarPanel = useMatchMedia(PHONE_LAYOUT_QUERY);

  // Keep the top of the slider near the Chat Settings popover surface:
  // solid enough to read, but still faintly translucent through the panel token.
  const { userBubbleBg, assistantBubbleBg } = useMemo(() => {
    const o = chatFontOpacity / 100;
    return {
      userBubbleBg: getRoleplayPanelBubbleBackground(o, ROLEPLAY_USER_BUBBLE_PANEL_STRENGTH),
      assistantBubbleBg: getRoleplayPanelBubbleBackground(o, ROLEPLAY_ASSISTANT_BUBBLE_PANEL_STRENGTH),
    };
  }, [chatFontOpacity]);

  const [copied, setCopied] = useState(false);
  // A message edit left half-done reopens in its editor (IR2-2).
  const [editing, setEditing] = useState(() => readMessageEditDraft(message.id, message.content) !== null);
  const [editSavePending, setEditSavePending] = useState(false);
  // Saved, cancelled or switched swipe: the edit is done, so its kept copy goes (leaving the chat keeps it).
  const wasEditing = useRef(editing);
  useEffect(() => {
    if (wasEditing.current && !editing) dropMessageEditDraft(message.id);
    wasEditing.current = editing;
  }, [editing, message.id]);
  const [showThinking, setShowThinking] = useState(false);
  const [showGenerationReplay, setShowGenerationReplay] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const closeMobileSheet = useCallback(() => setMobileSheetOpen(false), []);
  const [manuallyExpandedHidden, setManuallyExpandedHidden] = useState(false);
  const [switchingRewriteVersion, setSwitchingRewriteVersion] = useState(false);
  const collapseHiddenMessages = useUIStore((s) => s.summaryPopoverSettings.collapseHiddenMessages);
  const [imageLightbox, setImageLightbox] = useState<ChatMessageImageLightboxState | null>(null);
  const scrollRestoreRef = useRef<{ el: HTMLElement; top: number } | null>(null);
  // Where the transcript was before Edit, so closing the editor reads on from there (m2 M6).
  const preEditScrollRef = useRef<{ el: HTMLElement; top: number } | null>(null);
  const msgRef = useRef<HTMLDivElement>(null);
  // Saving or cancelling an edit puts focus back where the edit started (QC p6-03).
  useEditFocusReturn(editing, msgRef);
  const thinkingButtonRef = useRef<HTMLButtonElement>(null);
  const editSwipeIndexRef = useRef<number | null>(null);
  const editSavePendingRef = useRef(false);
  const lastQuickTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const openImageLightbox = useCallback(
    (url: string, prompt?: unknown, characterId?: string | null) => {
      if (!url) return;
      setImageLightbox({
        characterId: characterId ?? null,
        image: buildChatMessageImage({
          id: `${message.id}:image:${url}`,
          chatId: message.chatId,
          url,
          prompt: trimmedStringOrNull(prompt),
          createdAt: message.createdAt,
        }),
        alt: t("connections.add.type.image"),
        pinEnabled: false,
        downloadEnabled: false,
      });
    },
    [message.chatId, message.createdAt, message.id, t],
  );
  const openAttachmentImageLightbox = useCallback(
    (attachment: MessageImageAttachmentLike, index: number) => {
      const image = buildAttachmentChatImage(attachment, index, message);
      if (!image) return;
      const alt =
        (trimmedStringOrNull(attachment.filename) ?? trimmedStringOrNull(attachment.name) ?? image.prompt) ||
        t("ui.chat.chatgallery.galleryImage");
      setImageLightbox({
        image,
        alt,
        pinEnabled: true,
        downloadEnabled: true,
        // Only generated images saved to the chat gallery can be regenerated (#7767).
        ...(trimmedStringOrNull(attachment.galleryId) ? { regenerate: { messageId: message.id } } : {}),
      });
    },
    [message, t],
  );
  const openStoryboardImageLightbox = useCallback(
    (frame: GameTurnStoryboardKeyframe) => {
      if (!frame.image) return;
      setImageLightbox({
        image: buildChatMessageImage({
          id: frame.image.id,
          chatId: message.chatId,
          url: frame.image.url,
          prompt: frame.image.prompt,
          provider: frame.image.provider,
          model: frame.image.model,
          createdAt: frame.image.createdAt,
        }),
        alt:
          frame.title ||
          localizeUi("game.storyboard.keyframeAlt", {
            index: frame.index + 1,
          }),
        pinEnabled: true,
        downloadEnabled: true,
        regenerate: {},
      });
    },
    [localizeUi, message.chatId],
  );
  const closeImageLightbox = useCallback(() => {
    setImageLightbox(null);
  }, []);

  const { translate, translations, translationSources, translating } = useTranslate();
  const translationSource = translationSources[message.id];
  // Translations are keyed by message, not swipe. Show one only for the text it
  // was made from, so a new swipe or a live stream never inherits the old one.
  const translatedText =
    !isStreaming && (translationSource === undefined || translationSource === message.content)
      ? translations[message.id]
      : undefined;
  const isTranslating = !!translating[message.id];

  const startEditing = useCallback(() => {
    if (!onEdit || isStreaming) return;
    const sp = msgRef.current?.closest("[class*='overflow-y']") as HTMLElement | null;
    if (sp) scrollRestoreRef.current = { el: sp, top: sp.scrollTop };
    preEditScrollRef.current = scrollRestoreRef.current;
    editSwipeIndexRef.current = message.activeSwipeIndex;
    setEditing(true);
  }, [isStreaming, message.activeSwipeIndex, onEdit]);

  const startQuickEdit = useCallback(
    (target: EventTarget | null) => {
      if (!editMessageOnDoubleClick || !isRoleplay || !onEdit || editing || isStreaming || multiSelectMode) {
        return false;
      }
      if (isMessageQuickEditIgnoredTarget(target)) return false;
      if (matchesMediaQuery(COARSE_POINTER_QUERY) && hasActiveTextSelection()) return false;
      window.getSelection()?.removeAllRanges();
      setShowActions(false);
      startEditing();
      return true;
    },
    [editMessageOnDoubleClick, editing, isRoleplay, isStreaming, multiSelectMode, onEdit, startEditing],
  );

  const handleRoleplayDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      if (!startQuickEdit(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
    },
    [startQuickEdit],
  );

  // Dismiss actions when tapping outside on mobile
  useEffect(() => {
    if (!showActions) return;
    const handleTouch = (e: TouchEvent) => {
      if (
        e.target instanceof Element &&
        e.target.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [data-chat-floating-panel]')
      )
        return;
      if (msgRef.current && !msgRef.current.contains(e.target as Node)) {
        setShowActions(false);
      }
    };
    document.addEventListener("touchstart", handleTouch);
    return () => document.removeEventListener("touchstart", handleTouch);
  }, [showActions]);

  const handleMobileTap = useCallback(
    (e: React.MouseEvent) => {
      if (isMessageControl(e.target) || (matchesMediaQuery(COARSE_POINTER_QUERY) && hasActiveTextSelection())) {
        lastQuickTapRef.current = null;
        return;
      }
      // In multi-select mode, clicking toggles selection on any device
      if (multiSelectMode) {
        onToggleSelect?.({
          messageId: message.id,
          orderIndex: messageOrderIndex ?? 0,
          checked: !isSelected,
          shiftKey: e.shiftKey,
        });
        return;
      }
      // Only toggle on touch devices
      if (!matchesMediaQuery(COARSE_POINTER_QUERY)) return;
      // Don't toggle when tapping buttons, links, or the edit textarea
      const target = e.target as HTMLElement;
      if (
        target.closest(
          'button, a, textarea, [role="dialog"], [role="alertdialog"], [role="menu"], [data-chat-floating-panel]',
        )
      )
        return;
      if (isRoleplay) {
        const now = Date.now();
        const lastTap = lastQuickTapRef.current;
        const dx = lastTap ? Math.abs(e.clientX - lastTap.x) : Number.POSITIVE_INFINITY;
        const dy = lastTap ? Math.abs(e.clientY - lastTap.y) : Number.POSITIVE_INFINITY;
        const isDoubleTap =
          !!lastTap &&
          now - lastTap.time <= MESSAGE_DOUBLE_TAP_MS &&
          dx <= MESSAGE_DOUBLE_TAP_DISTANCE_PX &&
          dy <= MESSAGE_DOUBLE_TAP_DISTANCE_PX;
        lastQuickTapRef.current = isDoubleTap ? null : { time: now, x: e.clientX, y: e.clientY };
        if (isDoubleTap && startQuickEdit(e.target)) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
      if (!overhaulMobile) setShowActions((v) => !v);
    },
    [
      isRoleplay,
      isSelected,
      message.id,
      messageOrderIndex,
      multiSelectMode,
      onToggleSelect,
      overhaulMobile,
      startQuickEdit,
    ],
  );
  const openMobileSheet = useCallback(() => setMobileSheetOpen(true), []);
  const longPress = useLongPress(openMobileSheet, overhaulMobile && isRoleplay && !multiSelectMode && !editing);

  // The sender's avatar on a linked-chat card (#10825); the card keeps its icon when the character is unknown here.
  const linkedChatAvatar = useCallback(
    (characterId: string | null | undefined, name: string, className: string) => {
      const character = characterId ? characterMap?.get(characterId) : undefined;
      if (!character) return undefined;
      return (
        <Avatar
          src={character.avatarUrl}
          crop={character.avatarCrop}
          className={cn("shrink-0", className)}
          fallbackFrameClassName="bg-[var(--marinara-chat-chrome-highlight-bg)]"
          fallbackClassName="text-[0.625rem] font-semibold text-[var(--marinara-chat-chrome-highlight-text)]"
          fallback={(character.name || name).trim().charAt(0).toUpperCase() || "?"}
        />
      );
    },
    [characterMap],
  );
  const extra = useMemo(() => {
    if (!message.extra) return {};
    return typeof message.extra === "string" ? JSON.parse(message.extra) : message.extra;
  }, [message.extra]);
  // A text you sent from the story with /dm (#10937), or the reply to it (#10961), names the chat it went to.
  const dmReply = isSystem && isRoleplay ? getRoleplayDmReply(extra) : null;
  const personaDm = isSystem && isRoleplay ? (dmReply ?? getRoleplayPersonaDm(extra)) : null;
  const { data: dmTargetChat } = useChat(personaDm?.chatId ?? null);
  const isConversationStart = !!extra.isConversationStart || memoryStartCharacterIds?.length === 0;
  const conversationStartForCharacterIds: string[] = extra.conversationStartForCharacterIds ?? [];
  const isHiddenFromAllAI = extra.hiddenFromAI === true;
  const hiddenFromAICharacterIds: string[] = Array.isArray(extra.hiddenFromAICharacterIds)
    ? Array.from(
        new Set<string>(
          (extra.hiddenFromAICharacterIds as unknown[])
            .filter((characterId): characterId is string => typeof characterId === "string" && !!characterId.trim())
            .map((characterId) => characterId.trim()),
        ),
      )
    : [];
  const isHiddenFromAI = isHiddenFromAllAI || hiddenFromAICharacterIds.length > 0;
  const {
    summary: thinking,
    summaryUnavailable: reasoningSummaryUnavailable,
    hasReasoning,
  } = resolveMessageReasoningDisplay(extra);
  // A user turn has reasoning only when a model wrote it (impersonation or a rewrite), so it shows it like a reply (#8682).
  const showInlineThinking = isRoleplay && showRoleplayThinkingInMessages && hasReasoning;
  const showThinkingAction = hasReasoning && !showInlineThinking;
  // The Thinking button picked to show on Roleplay messages: the same "Thought for Ns" toggle in the header, closed
  // until clicked, and it fills in live while the reply streams.
  const thinkingButtonPicked = isRoleplay && hasReasoning && rpShownButtons.includes("thinking");
  const ovThinkingPickedOnly = overhaulActive && !showInlineThinking && thinkingButtonPicked;
  const ovThinkingInHeader = overhaulActive && (showInlineThinking || thinkingButtonPicked);
  const ovThinkingId = useId();
  const ovThinking = useThinkingToggle(
    !!isStreaming && ovThinkingInHeader,
    streamingOutputStarted,
    keepRoleplayThinkingExpanded && !ovThinkingPickedOnly,
    readPositiveNumber(extra.generationInfo?.reasoningDurationMs),
    true,
    ovThinkingPickedOnly,
  );
  // "View model thoughts" (⋯ menu, or the hold menu on phones and tablets) opens the same toggle inline instead of
  // a popup, wherever the new layout draws the message.
  const ovThinkingCanInline = hasReasoning && (overhaulActive || (overhaulMobile && isRoleplay && !showInlineThinking));
  const ovThinkingShown = ovThinkingInHeader || (ovThinkingCanInline && ovThinking.expanded);
  const openThinking = ovThinkingCanInline ? () => ovThinking.setExpanded(true) : () => setShowThinking(true);
  const ovThinkingButton = ovThinkingShown ? (
    <OvThinkingToggle
      label={ovThinking.durationLabel}
      expanded={ovThinking.expanded}
      pulsing={!!isStreaming && !streamingOutputStarted}
      controls={ovThinkingId}
      onToggle={() => ovThinking.setExpanded((value) => !value)}
    />
  ) : null;
  const showStreamingThinkingAction = !!isStreaming && showThinkingAction;

  // A tap on the hidden action bar only reveals it; the button under the finger waits for the next tap.
  const revealActionsOnTap = useCallback(
    (e: React.MouseEvent) => {
      if (!matchesMediaQuery(COARSE_POINTER_QUERY)) return;
      // e.detail is 0 for a keyboard or assistive-tech click, which has no finger to wait for.
      // React bubbles a portaled menu's click through the bar, so only cancel taps on the bar's own DOM.
      if (
        e.detail &&
        !showActions &&
        !editing &&
        !showStreamingThinkingAction &&
        e.currentTarget.contains(e.target as Node)
      ) {
        e.preventDefault();
        e.stopPropagation();
      }
      setShowActions(true);
    },
    [showActions, editing, showStreamingThinkingAction],
  );
  const reasoningDurationMs = readPositiveNumber(extra.generationInfo?.reasoningDurationMs);
  const generationReplay = hasGenerationReplayDetails(extra.generationReplay) ? extra.generationReplay : null;
  const diceRollResult = isDiceRollResult(extra.diceRollResult) ? extra.diceRollResult : null;
  const diceReplacesContent = diceRollReplacesMessageContent(message.role, diceRollResult);
  const canCreateNextSwipe = Boolean(onRegenerate && !isUser);
  const rewriteVersions = resolveMessageRewriteVersions(message.content, extra, isUser);
  const proseGuardianOriginalText = rewriteVersions.originalText;
  const proseGuardianRewrittenText = rewriteVersions.rewrittenText;
  const hasRewriteVersions = rewriteVersions.hasVersions;
  const showingProseGuardianOriginal = rewriteVersions.showingOriginal;

  useEffect(() => {
    setManuallyExpandedHidden(false);
  }, [message.id]);

  useEffect(() => {
    if (!isHiddenFromAI || !collapseHiddenMessages) setManuallyExpandedHidden(false);
  }, [collapseHiddenMessages, isHiddenFromAI]);

  useEffect(() => {
    if (!generationReplay) setShowGenerationReplay(false);
  }, [generationReplay]);

  const qc = useQueryClient();
  const handleToggleProseGuardianVersion = useCallback(async () => {
    if (!hasRewriteVersions || !proseGuardianOriginalText || !proseGuardianRewrittenText || switchingRewriteVersion)
      return;
    setSwitchingRewriteVersion(true);

    const msgKey = chatKeys.messages(message.chatId);
    const targetContent = rewriteVersions.alternateText;
    if (!targetContent) {
      setSwitchingRewriteVersion(false);
      return;
    }
    const rewriteVersionExtra = {
      proseGuardianOriginalText,
      proseGuardianRewrittenText,
    };

    qc.setQueryData<InfiniteData<Message[]>>(msgKey, (old) => {
      if (!old) return old;
      return {
        ...old,
        pages: old.pages.map((page) =>
          page.map((m) => {
            if (m.id !== message.id) return m;
            const ex = typeof m.extra === "string" ? JSON.parse(m.extra) : (m.extra ?? {});
            return {
              ...m,
              content: targetContent,
              extra: { ...ex, ...rewriteVersionExtra },
            } as Message;
          }),
        ),
      };
    });

    try {
      // Save the alternate version before changing content. This also upgrades
      // older one-way restore metadata without risking loss of the rewrite.
      await api.patch(`/chats/${message.chatId}/messages/${message.id}/extra`, rewriteVersionExtra);
      const updated = await api.patch<Message>(`/chats/${message.chatId}/messages/${message.id}`, {
        content: targetContent,
      });
      rememberRecentMessageContentEdit(
        message.chatId,
        message.id,
        updated?.content ?? targetContent,
        updated?.activeSwipeIndex ?? message.activeSwipeIndex ?? null,
      );
    } catch (error) {
      toastError(error, localizeUi("ui.chat.chatmessage.couldNotSwitchMessageVersions"));
    } finally {
      setSwitchingRewriteVersion(false);
      qc.invalidateQueries({ queryKey: msgKey });
    }
  }, [
    hasRewriteVersions,
    message.activeSwipeIndex,
    message.chatId,
    message.id,
    proseGuardianOriginalText,
    proseGuardianRewrittenText,
    qc,
    rewriteVersions.alternateText,
    switchingRewriteVersion,
    localizeUi,
  ]);

  // Removes the attachment from this message; the gallery keeps it.
  const handleRemoveAttachment = useCallback(
    async (index: number) => {
      const current = (extra.attachments as any[]) ?? [];
      const updated = current.filter((_: any, i: number) => i !== index);
      // Optimistic: update the infinite query cache immediately so the image disappears
      const msgKey = chatKeys.messages(message.chatId);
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
      await api.patch(`/chats/${message.chatId}/messages/${message.id}/extra`, { attachments: updated });
      qc.invalidateQueries({ queryKey: msgKey });
    },
    [extra.attachments, message.chatId, message.id, qc],
  );

  const genInfo = !isUser && (showModelName || showTokenUsage) ? extra.generationInfo : null;
  const genLabel = useMemo(() => {
    if (!genInfo) return null;
    const parts: string[] = [];
    if (showModelName && genInfo.model) parts.push(genInfo.model);
    if (showTokenUsage) {
      if (genInfo.tokensPrompt != null || genInfo.tokensCompletion != null) {
        const p = genInfo.tokensPrompt != null ? genInfo.tokensPrompt : null;
        const c = genInfo.tokensCompletion ?? "?";
        const tokenUsage = p != null ? `${p}→${c} tok` : `${c} tok`;
        parts.push(
          (genInfo.requestCount ?? 0) > 1
            ? localizeUi("ui.chat.chatmessage.usageAcrossRequests", {
                count: genInfo.requestCount,
                usage: tokenUsage,
              })
            : tokenUsage,
        );
      }
      if ((genInfo.tokensCachedPrompt ?? 0) > 0) {
        parts.push(t("ui.chat.chatmessage.cacheHit", { tokens: formatNumber(genInfo.tokensCachedPrompt!) }));
      }
      if ((genInfo.tokensCacheWritePrompt ?? 0) > 0) {
        parts.push(t("ui.chat.chatmessage.cacheWrite", { tokens: formatNumber(genInfo.tokensCacheWritePrompt!) }));
      }
      if (genInfo.durationMs != null) parts.push(`${(genInfo.durationMs / 1000).toFixed(1)}s`);
    }
    return parts.length > 0 ? parts.join(" · ") : null;
  }, [genInfo, showModelName, showTokenUsage, localizeUi, t]);
  // Shown with the model name and token usage settings off too (#7697).
  const fallbackMarker = isUser ? null : <GenerationFallbackMarker fallback={extra.generationInfo?.fallback} />;
  // useLayoutEffect runs after DOM mutation but before browser paint — prevents visible scroll jump
  useLayoutEffect(() => {
    // Restore scroll position saved before the state change
    if (scrollRestoreRef.current) {
      const { el, top } = scrollRestoreRef.current;
      el.scrollTop = top;
      if (editing && matchesMediaQuery(PHONE_LAYOUT_QUERY)) {
        const editor = msgRef.current?.querySelector<HTMLTextAreaElement>("[data-chat-message-editor]");
        if (editor) {
          editor.scrollTop = 0;
          // The action row can be far below a long message's first line.
          // Align only the transcript, never scroll the mobile app shell, and
          // start below the floating top controls (its scroll padding) so the
          // first line is not under them.
          const topInset = Number.parseFloat(getComputedStyle(el).scrollPaddingTop) || 8;
          el.scrollTop += editor.getBoundingClientRect().top - el.getBoundingClientRect().top - topInset;
        }
      }
      scrollRestoreRef.current = null;
    }
  }, [editing]);

  useEffect(() => {
    // The visual novel box has no editor: its surface opens the history, whose copy of the message edits.
    if (!onEdit || visualNovel) return;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ messageId?: string }>).detail;
      if (detail?.messageId === message.id) startEditing();
    };
    window.addEventListener("marinara:start-edit-message", handler);
    return () => window.removeEventListener("marinara:start-edit-message", handler);
  }, [message.id, onEdit, startEditing, visualNovel]);

  const handleSaveEdit = useCallback(
    async (content: string) => {
      if (editSavePendingRef.current) return;
      if (!isUser && editSwipeIndexRef.current !== null && editSwipeIndexRef.current !== message.activeSwipeIndex) {
        editSwipeIndexRef.current = null;
        setEditing(false);
        return;
      }
      const formattedSource = formatTextQuotes(message.content, quoteFormat);
      if (content.trim().length > 0 && content !== formattedSource) {
        editSavePendingRef.current = true;
        setEditSavePending(true);
        try {
          await onEdit?.(message.id, content);
          recordClientRuntimeEvent("message-edited");
        } catch {
          toast.error(localizeUi("ui.chat.chatmessage.couldNotSaveThatEdit"));
          return;
        } finally {
          editSavePendingRef.current = false;
          setEditSavePending(false);
        }
      }
      editSwipeIndexRef.current = null;
      scrollRestoreRef.current = preEditScrollRef.current;
      setEditing(false);
    },
    [isUser, localizeUi, message.activeSwipeIndex, message.content, message.id, onEdit, quoteFormat],
  );

  const handleCancelEdit = useCallback(() => {
    if (editSavePendingRef.current) return;
    editSwipeIndexRef.current = null;
    scrollRestoreRef.current = preEditScrollRef.current;
    setEditing(false);
  }, []);

  const handleSetActiveSwipe = useCallback(
    (index: number) => {
      if (editSavePendingRef.current) return;
      if (index === message.activeSwipeIndex) return;
      editSwipeIndexRef.current = null;
      setEditing(false);
      return onSetActiveSwipe?.(message.id, index);
    },
    [message.activeSwipeIndex, message.id, onSetActiveSwipe],
  );

  useEffect(() => {
    if (!editing) return;
    if (editSavePending) return;
    if (isUser || editSwipeIndexRef.current === null) return;
    if (editSwipeIndexRef.current !== message.activeSwipeIndex) {
      editSwipeIndexRef.current = null;
      setEditing(false);
    }
  }, [editSavePending, editing, isUser, message.activeSwipeIndex]);

  // Apply regex scripts to AI output (assistant/narrator roles)
  const { applyToAIOutput, applyToUserDisplay } = useApplyRegex();
  // Per-chat scoped-regex mode — gates character-scoped scripts at display time.
  // Select the raw metadata (stable while tokens stream) and parse it in a memo so
  // we don't JSON-parse the whole chat metadata on every store tick during streaming.
  const activeChatMetadata = useChatStore((s) => s.activeChat?.metadata);
  const presetVariables = useMessagePresetVariables(`${message.id}:${message.activeSwipeIndex ?? 0}`);
  const rollToneMode = useMemo(
    () => normalizeRollOutcomeToneMode(parseChatMetadata(activeChatMetadata).roleplayRollOutcomeTone),
    [activeChatMetadata],
  );
  const roleplayCommandNoticeDisplay = useMemo(
    () => getRoleplayCommandNoticeDisplay(parseChatMetadata(activeChatMetadata)),
    [activeChatMetadata],
  );
  /** Null without the mask command: its phrases are plain text then, and no menu entry lists them. */
  const maskDisplay = useMemo(() => {
    const metadata = parseChatMetadata(activeChatMetadata);
    return isRoleplay && isRoleplayCommandEnabled(metadata, "mask") ? getRoleplayMaskDisplay(metadata) : null;
  }, [activeChatMetadata, isRoleplay]);
  const [masksDialog, setMasksDialog] = useState<{ focusIndex: number | null } | null>(null);
  const scopedRegexMode = useMemo(() => parseChatMetadata(activeChatMetadata).scopedRegexMode, [activeChatMetadata]);
  // The chat's variables, so {{name}} in a message shows what the model reads. Memoized on the raw
  // metadata: a new object every render would rebuild every message's display text.
  const chatVariables = useMemo(() => readChatVariables(activeChatMetadata), [activeChatMetadata]);
  // Roleplay can show a private note to one character; it stays private only when each character replies alone.
  const noteSharing = useMemo<MessageNoteSharing | undefined>(() => {
    if (!isRoleplay || !chatCharacterIds?.length) return undefined;
    const narratorId = parseChatMetadata(activeChatMetadata).roleplayCommandNarratorId;
    return {
      characters: chatCharacterIds.map((id) => ({ id, name: characterMap?.get(id)?.name ?? id })),
      narratorId: typeof narratorId === "string" && chatCharacterIds.includes(narratorId) ? narratorId : null,
      available: chatCharacterIds.length === 1 || groupChatMode === "individual",
    };
  }, [activeChatMetadata, characterMap, chatCharacterIds, groupChatMode, isRoleplay]);

  const scopedCharacterMap = useMemo(() => {
    if (!characterMap) return null;
    if (!chatCharacterIds) return characterMap;
    const allowedIds = new Set(chatCharacterIds);
    if (message.characterId) allowedIds.add(message.characterId);
    return new Map(Array.from(characterMap).filter(([id]) => allowedIds.has(id)));
  }, [characterMap, chatCharacterIds, message.characterId]);
  const aiVisibilityCharacters = useMemo(
    () => buildAIVisibilityCharacters(chatCharacterIds, characterMap),
    [characterMap, chatCharacterIds],
  );

  // Resolve character info from characters that actually belong to this chat.
  const charInfo = message.characterId && scopedCharacterMap ? scopedCharacterMap.get(message.characterId) : null;
  // A reply written while the chat had no character saved no character and an empty roster: it stays the
  // narrator's ("Assistant") instead of taking the first character added later (QC panel 6, p1-06). Older replies
  // without a roster still fall back to the chat's character, as before.
  const writtenWithoutCharacter =
    !isUser &&
    !message.characterId &&
    Array.isArray(extra.mergedRosterCharacterIds) &&
    extra.mergedRosterCharacterIds.length === 0;
  const fallbackChatCharacterEntry = useMemo(() => {
    if (!scopedCharacterMap || writtenWithoutCharacter) return null;
    const orderedIds = chatCharacterIds?.length ? chatCharacterIds : Array.from(scopedCharacterMap.keys());
    for (const id of orderedIds) {
      const info = scopedCharacterMap.get(id);
      if (info) return { id, info };
    }
    return null;
  }, [chatCharacterIds, scopedCharacterMap, writtenWithoutCharacter]);
  const resolvedCharacterInfo = charInfo ?? fallbackChatCharacterEntry?.info ?? null;
  const resolvedCharacterId = charInfo ? message.characterId : (fallbackChatCharacterEntry?.id ?? message.characterId);
  // Speaker for portable card://self/gallery refs. The isUser/isSystem gate is
  // load-bearing: resolvedCharacterId is non-null even on user messages in a
  // single-character chat, and self must never resolve in a user message.
  const selfCharacterId = isUser || isSystem ? null : (resolvedCharacterId ?? null);
  // Chat-wide filename index (group chats only) for card://self fallback in
  // merged group replies where the speaker's gallery lacks the file.
  const galleryIndex = useChatGalleryFilenameIndex(chatCharacterIds);
  const primaryCharInfo =
    resolvedCharacterInfo ??
    (scopedCharacterMap && !writtenWithoutCharacter
      ? (Array.from(scopedCharacterMap.values()).find(
          (candidate): candidate is NonNullable<typeof candidate> => !!candidate,
        ) ?? null)
      : null);

  // For user messages, prefer per-message persona snapshot (stored when message was sent)
  // to preserve the correct persona name/avatar even after switching personas.
  // Fall back to the current personaInfo prop for older messages without snapshots.
  const msgPersona = isUser && extra.personaSnapshot ? extra.personaSnapshot : null;
  const userName =
    (msgPersona ? msgPersona.name : personaInfo?.name) ?? localizeUi("chat.settings.branchGraphSpeakerYou");
  // {{user}} with no persona name shows what the prompt sends ("User"); the message header still says "You".
  const macroUserName = (msgPersona ? msgPersona.name : personaInfo?.name) || MACRO_USER_FALLBACK_NAME;
  const charName = primaryCharInfo?.name ?? t("chat.advancedMemory.speaker.assistant");
  const personaDescription = msgPersona ? msgPersona.description : personaInfo?.description;
  const personaPersonality = msgPersona ? msgPersona.personality : personaInfo?.personality;
  const personaBackstory = msgPersona ? msgPersona.backstory : personaInfo?.backstory;
  const personaAppearance = msgPersona ? msgPersona.appearance : personaInfo?.appearance;
  const personaScenario = msgPersona ? msgPersona.scenario : personaInfo?.scenario;
  const macroCharacters = useMemo(() => {
    if (scopedCharacterMap?.size) {
      const candidates = Array.from(scopedCharacterMap, ([id, character]) => ({ ...character, id }));
      if (candidates.length > 0) return candidates;
    }
    return charName ? [{ name: charName }] : [];
  }, [charName, scopedCharacterMap]);

  const displayMacroContext = useMemo(
    () => ({
      variables: presetVariables,
      chatVariables,
      userName: macroUserName,
      persona: {
        name: macroUserName,
        description: personaDescription,
        personality: personaPersonality,
        backstory: personaBackstory,
        appearance: personaAppearance,
        scenario: personaScenario,
      },
      primaryCharacter: primaryCharInfo ?? { name: charName },
      characters: macroCharacters,
      inactiveCharacterIds: isRoleplay ? parseChatMetadata(activeChatMetadata).inactiveCharacterIds : undefined,
    }),
    [
      activeChatMetadata,
      charName,
      chatVariables,
      isRoleplay,
      macroCharacters,
      personaAppearance,
      personaBackstory,
      personaDescription,
      personaPersonality,
      personaScenario,
      presetVariables,
      primaryCharInfo,
      macroUserName,
    ],
  );

  const formatDisplayContent = useCallback(
    (content: string) => {
      // #3164: seed display randomness by message identity, not content — a
      // content-based seed re-rolls every {{random}}/{{roll}} on each streamed
      // chunk (visible churn) and on every edit. Swipes keep distinct picks.
      const macroRandomSeed = `${message.id}:${message.activeSwipeIndex ?? 0}`;
      const resolveDisplayMacros = createMessageMacroResolver(displayMacroContext, { randomSeed: macroRandomSeed });
      const regexOptions = {
        depth: messageDepth,
        resolveMacros: resolveDisplayMacros,
        scopedMode: scopedRegexMode,
        characterId: message.characterId,
      };
      const text = isSystem
        ? content
        : isUser
          ? applyToUserDisplay(content, message.extra, regexOptions)
          : applyToAIOutput(content, regexOptions);
      return resolveDisplayMacros(text);
    },
    [
      applyToAIOutput,
      applyToUserDisplay,
      message.extra,
      displayMacroContext,
      isSystem,
      isUser,
      message.activeSwipeIndex,
      message.characterId,
      message.id,
      messageDepth,
      scopedRegexMode,
    ],
  );
  const firstRoleplayReply =
    chatMode === "roleplay" && !isUser && messageOrderIndex === 0 && (message.swipeCount ?? 0) > 1;
  const greetings = useWrittenGreetings(message.chatId, message.id, firstRoleplayReply);
  // A new Roleplay's opening message, while nothing has been said yet: the greeting is still being chosen.
  const choosingGreeting =
    chatMode === "roleplay" &&
    !isUser &&
    !isStreaming &&
    !multiSelectMode &&
    messageOrderIndex === 0 &&
    messageDepth === 0 &&
    greetings.several;
  const greetingMatches = useGreetingFilterStore((s) => s.filters[message.id]?.indices);
  // A greeting's header line(s) show as one title; the tags belong to the filter, not the text.
  // A generated reply is not a written greeting, so its text is shown as it is.
  const writtenGreeting = greetings.several && !extra.generationInfo;
  const greetingHeader = writtenGreeting ? splitGreetingHeader(message.content, greetings.tagged) : null;
  const writtenTitle = writtenGreeting ? greetingTitleOf(message.content, greetings.tagged) : "";
  // Where most greetings are named, an unnamed one still gets a heading like the rest.
  const greetingTitle =
    writtenTitle ||
    (writtenGreeting && greetings.mostlyTitled
      ? localizeUi("ui.chat.greetingpicker.untitled", { number: (message.activeSwipeIndex ?? 0) + 1 })
      : "");
  const shownContent = writtenTitle
    ? greetingBody(message.content, greetings.tagged)
    : greetingHeader?.tagText
      ? message.content.slice(greetingHeader.tagText.length)
      : message.content;
  // Seeded like the body, so a {{random}} title does not change on every render.
  const shownTitle = greetingTitle
    ? resolveMessageMacros(greetingTitle, displayMacroContext, {
        randomSeed: `${message.id}:${message.activeSwipeIndex ?? 0}`,
      })
    : "";
  const greetingHeading = shownTitle ? (
    <h3 className="mb-2 text-[1.3em] font-bold leading-snug text-balance" data-mari-part="greeting-title">
      {shownTitle}
    </h3>
  ) : null;
  const displayContent = useMemo(() => formatDisplayContent(shownContent), [formatDisplayContent, shownContent]);

  // TTS
  const { data: ttsConfig } = useTTSConfig();
  const ttsEnabled = ttsConfig?.enabled ?? false;
  // Text to speech reads what the message shows: {{user}}, {{char}} and the other macros resolved with the
  // same context and seed as the display, so "Hello {{user}}" is read as "Hello You", not "Hello user".
  // Only while text to speech is on: otherwise nothing reads it.
  const spokenContent = useMemo(
    () =>
      ttsEnabled
        ? resolveMessageMacros(message.content, displayMacroContext, {
            randomSeed: `${message.id}:${message.activeSwipeIndex ?? 0}`,
          })
        : message.content,
    [displayMacroContext, message.activeSwipeIndex, message.content, message.id, ttsEnabled],
  );
  const ttsPersona = useMemo(() => resolveTTSMessagePersona(message, personaInfo), [message, personaInfo]);
  const mappedUserPersona = message.role === "user" && ttsConfig && getTTSPersonaVoice(ttsConfig, ttsPersona);
  const speakerId = messageSpeakerId(message);
  const ttsFallbackId = message.role === "user" ? (mappedUserPersona ? ttsPersona?.id : undefined) : speakerId;
  const ttsSpeakerName = mappedUserPersona
    ? ttsPersona?.name
    : isNarratorMessage(message)
      ? NARRATOR_SPEAKER_NAME
      : speakerId
        ? characterMap?.get(speakerId)?.name
        : undefined;
  // Same lookup as autoplay in ChatArea, so replaying a message uses the voice it autoplayed with.
  const resolveTTSCharacterId = useCallback(
    (speaker?: string | null) => findTTSCharacterIdBySpeakerName(speaker, characterMap ?? [], ttsPersona),
    [characterMap, ttsPersona],
  );
  const ambiguousTTSSpeaker = useCallback(
    (speaker?: string | null) => isTTSSpeakerAmbiguous(speaker, characterMap ?? [], ttsPersona),
    [characterMap, ttsPersona],
  );
  const personaWhispers = useMemo(
    () => (isRoleplay ? roleplayPersonaWhispers(spokenContent, { role: message.role, extra }, personaInfo?.id) : []),
    [extra, isRoleplay, message.role, personaInfo?.id, spokenContent],
  );
  const soundCuePlaces = useMemo(() => roleplaySoundCuePlaces(spokenContent, extra), [extra, spokenContent]);
  // The visual novel's paragraphs, the cuts at sound cues, then the cache keys Auto-play gives the same lines.
  const keyTTSVoiceRequests = useCallback(
    (requests: TTSVoiceRequest[]) =>
      ttsConfig
        ? withTTSVoiceRequestCacheKeys(
            placeRoleplaySoundCues(
              visualNovel || followSpeechParagraphs
                ? withRoleplayTTSParagraphs(requests, spokenContent, ttsConfig)
                : requests,
              spokenContent,
              soundCuePlaces,
            ).lines,
            ttsConfig,
            message.id,
          )
        : [],
    [followSpeechParagraphs, message.id, soundCuePlaces, spokenContent, ttsConfig, visualNovel],
  );
  const ttsVoiceRequests = useMemo(() => {
    if (!ttsConfig) return [];
    return keyTTSVoiceRequests(
      buildTTSVoiceRequests(
        spokenContent,
        ttsConfig,
        ttsSpeakerName,
        ttsFallbackId,
        resolveTTSCharacterId,
        message.role === "user" && !mappedUserPersona ? undefined : ttsPersona,
        ambiguousTTSSpeaker,
        personaWhispers,
      ),
    );
  }, [
    spokenContent,
    ambiguousTTSSpeaker,
    keyTTSVoiceRequests,
    resolveTTSCharacterId,
    ttsConfig,
    ttsSpeakerName,
    ttsFallbackId,
    ttsPersona,
    mappedUserPersona,
    message.role,
    personaWhispers,
  ]);
  // With the Roleplay speaker extractor on, a reply is read the way Auto-play read it: split by the extractor, whose
  // kept answer brings back the clips Auto-play cached. Asking the extractor is a model call, so it waits for a tap.
  const usesTTSSpeakerExtractor =
    isRoleplay && message.role !== "user" && Boolean(ttsConfig?.roleplaySpeakerExtractorEnabled);
  const buildExtractedTTSVoiceRequests = useCallback(
    async (cachedOnly = false) => {
      if (!ttsConfig) return { requests: [] };
      const { requests, speakersCacheKey } = await buildMessageTTSVoiceRequests({
        text: spokenContent,
        config: ttsConfig,
        fallbackSpeaker: ttsSpeakerName,
        fallbackCharacterId: ttsFallbackId,
        resolveCharacterIdForSpeaker: resolveTTSCharacterId,
        persona: ttsPersona,
        isAmbiguousSpeaker: ambiguousTTSSpeaker,
        whispers: personaWhispers,
        speakers: {
          chatName: getChatDisplayName(useChatStore.getState().activeChat),
          characters: (chatCharacterIds ?? []).flatMap((id) => characterMap?.get(id)?.name || []),
          user: personaInfo?.name,
          messageAuthor: speakerId ? characterMap?.get(speakerId)?.name : undefined,
          debugMode: useUIStore.getState().debugMode,
        },
        cachedOnly,
      });
      return { requests: keyTTSVoiceRequests(requests), speakersCacheKey };
    },
    [
      ambiguousTTSSpeaker,
      characterMap,
      chatCharacterIds,
      keyTTSVoiceRequests,
      personaInfo?.name,
      personaWhispers,
      resolveTTSCharacterId,
      speakerId,
      spokenContent,
      ttsConfig,
      ttsFallbackId,
      ttsPersona,
      ttsSpeakerName,
    ],
  );
  // The extractor can give a line to a voiced character that the plain split leaves unvoiced, so a reply it reads
  // keeps Speak and Clear cached voice; a reply with nothing to voice goes back to idle.
  const hasTTSContent = ttsVoiceRequests.length > 0 || (usesTTSSpeakerExtractor && spokenContent.trim().length > 0);
  const [ttsState, setTTSState] = useState(ttsService.getState());
  const [ttsActiveId, setTTSActiveId] = useState<string | null>(ttsService.getActiveId());
  const [clearingTTS, setClearingTTS] = useState(false);
  useEffect(
    () =>
      ttsService.subscribe((state, id) => {
        setTTSState(state);
        setTTSActiveId(id);
      }),
    [],
  );
  const ttsBusy = ttsState === "loading" || ttsState === "playing" || ttsState === "paused" || ttsState === "blocked";
  const isSpeakingThis = ttsActiveId === message.id;
  const isLoadingThis = isSpeakingThis && ttsState === "loading";
  const isPausedThis = isSpeakingThis && ttsState === "paused";
  const ttsLinePlaybackVolume = ttsLineVolume / 100;

  useEffect(() => {
    if (ttsActiveId !== message.id) return;
    ttsService.setCurrentPlaybackVolume(ttsLinePlaybackVolume);
  }, [message.id, ttsActiveId, ttsLinePlaybackVolume, ttsState]);

  const handleTTSLineVolumeChange = useCallback(
    (volume: number) => {
      setTTSLineVolume(volume);
      ttsService.setCurrentPlaybackVolume(volume / 100);
    },
    [setTTSLineVolume],
  );

  const handleSpeak = useCallback(() => {
    // Read directly from the singleton so we never act on stale React state
    const liveState = ttsService.getState();
    const liveActiveId = ttsService.getActiveId();
    const liveBusy =
      liveState === "loading" || liveState === "playing" || liveState === "paused" || liveState === "blocked";
    const liveIsThis = liveActiveId === message.id;
    if (liveBusy && !liveIsThis) return;
    if (liveIsThis) {
      ttsService.stop();
    } else {
      if (!hasTTSContent) return;
      let spoken = ttsVoiceRequests;
      // The reading plays the reply's sound cues at their places, so it holds any still coming (#10011).
      const releaseSounds = holdRoleplaySounds([message.id]);
      void ttsService
        .speakSequence(
          usesTTSSpeakerExtractor
            ? buildExtractedTTSVoiceRequests().then(({ requests }) => (spoken = requests))
            : ttsVoiceRequests,
          message.id,
          {
            chatId: message.chatId,
            progressive: ttsConfig?.progressivePlayback,
            volume: ttsLinePlaybackVolume,
            onChunkStart: (_request, index) => notifyRoleplayTTSParagraph(message.chatId, message.id, spoken, index),
            soundCues: (requests) =>
              roleplayTTSSoundCues({
                message: { id: message.id, extra },
                text: spokenContent,
                requests,
                play: (path) => audioManager.playSfx(path),
              }),
          },
        )
        .finally(releaseSounds);
    }
  }, [
    buildExtractedTTSVoiceRequests,
    extra,
    hasTTSContent,
    message.chatId,
    message.id,
    spokenContent,
    ttsConfig?.progressivePlayback,
    ttsLinePlaybackVolume,
    ttsVoiceRequests,
    usesTTSSpeakerExtractor,
  ]);

  const handlePauseResumeTTS = useCallback(() => {
    if (ttsService.getActiveId() !== message.id) return;
    if (ttsService.getState() === "paused") {
      ttsService.resume();
    } else {
      ttsService.pause();
    }
  }, [message.id]);

  const handleRestartTTS = useCallback(() => {
    if (ttsService.getActiveId() === message.id) {
      ttsService.restart();
    }
  }, [message.id]);

  // Drop this message's cached clips (primary keys and text aliases) so the
  // next Speak regenerates them instead of replaying audio synthesized by an
  // older provider or configuration. The speaker extractor's kept answer goes
  // too, so that Speak asks it again. Deliberately does NOT re-speak: awaiting
  // a full speakSequence would park the spinner until the reply finished playing,
  // and auto-play audio the user never asked for.
  const handleClearCachedVoice = useCallback(() => {
    if (!hasTTSContent || clearingTTS) return;
    const liveState = ttsService.getState();
    const liveActiveId = ttsService.getActiveId();
    const liveBusy =
      liveState === "loading" || liveState === "playing" || liveState === "paused" || liveState === "blocked";
    if (liveBusy && liveActiveId !== message.id) return;

    ttsService.stop();
    setClearingTTS(true);
    void (async () => {
      try {
        const extracted = usesTTSSpeakerExtractor ? await buildExtractedTTSVoiceRequests(true) : null;
        await ttsService.clearCachedAudio([
          ...ttsVoiceRequests,
          ...(extracted?.requests ?? []),
          ...(extracted?.speakersCacheKey ? [{ cacheKey: extracted.speakersCacheKey }] : []),
        ]);
      } catch (err) {
        console.warn("[TTS] Clearing the cached voice failed:", err);
        toast.error(localizeUi("ui.chat.chatmessage.clearCachedVoiceFailed"));
      } finally {
        setClearingTTS(false);
      }
    })();
  }, [
    buildExtractedTTSVoiceRequests,
    clearingTTS,
    hasTTSContent,
    localizeUi,
    message.id,
    ttsVoiceRequests,
    usesTTSSpeakerExtractor,
  ]);

  useEffect(() => {
    if (
      !visualNovel ||
      !ttsConfig ||
      visualNovelSpeech?.messageId !== message.id ||
      !onVisualNovelSpeechParagraph ||
      document.querySelector('[data-component="ExpandedTextarea"]')
    )
      return;
    // Display regexes/macros can remove or merge source paragraphs. Match the
    // speech against the very same text that the VN renderer splits below.
    const mapped = withRoleplayTTSParagraphs(visualNovelSpeech.requests, displayContent, ttsConfig, false);
    const request = mapped[visualNovelSpeech.chunkIndex];
    // A whisper to the persona is read with the paragraph its card is in.
    const whisper = request?.whisper && getRoleplayCommandActivity(extra)[request.whisper.index];
    const index = whisper
      ? splitRoleplayParagraphs(displayContent.slice(0, getRoleplayCommandContentOffset(displayContent, whisper) + 1))
          .length - 1
      : request?.paragraphIndex;
    if (index !== undefined) onVisualNovelSpeechParagraph(Math.max(0, index));
  }, [displayContent, extra, message.id, onVisualNovelSpeechParagraph, ttsConfig, visualNovel, visualNovelSpeech]);

  const displayName = isUser ? userName : charName;
  // An avatar's viewer offers the character's card (QC p3-20: a message's picture only zoomed, and editing the card
  // took 4-5 taps through Chat settings).
  const avatarCharacterId =
    imageLightbox?.characterId && imageLightbox.characterId !== "narrator" ? imageLightbox.characterId : null;
  const imageLightboxActions = avatarCharacterId
    ? () => {
        const label = localizeUi("ui.chat.chatmessage.openValue1Card", {
          value1: characterMap?.get(avatarCharacterId)?.name ?? displayName,
        });
        return (
          <button
            type="button"
            className={VIEWER_BUTTON_CLASS}
            aria-label={label}
            title={label}
            onClick={() => {
              closeImageLightbox();
              useUIStore.getState().openCharacterDetail(avatarCharacterId);
            }}
          >
            <User size="0.875rem" />
          </button>
        );
      }
    : undefined;
  // Theme hooks: who wrote it, its number and how long it took, as attributes and CSS variables.
  const messageHookProps = messageHooks({
    role: message.role,
    characterId: isUser ? null : message.characterId,
    characterName: displayName,
    index: messageIndex,
    generationMs: extra.generationInfo?.durationMs,
    latest: isLastAssistantMessage && !isUser,
    streaming: isStreaming,
  });
  // A message's persona snapshot can predate the persona's picture: the same persona's current
  // picture fills in, so the stock placeholder only shows when the persona really has none.
  const snapshotIsCurrentPersona = !!msgPersona && (!msgPersona.personaId || msgPersona.personaId === personaInfo?.id);
  const personaFallsBack = !!msgPersona && !msgPersona.avatarUrl && snapshotIsCurrentPersona;
  // The snapshot's picture, or the current persona's when the snapshot predates it or a worn wardrobe picture shows.
  const userAvatar = isUser
    ? personaFallsBack
      ? { url: personaInfo?.avatarUrl ?? null, crop: personaInfo?.avatarCrop ?? null }
      : userMessageAvatar(msgPersona, personaInfo)
    : null;
  const avatarUrl = userAvatar ? userAvatar.url : (resolvedCharacterInfo?.avatarUrl ?? null);
  const personaExpressionId =
    isUser && typeof msgPersona?.personaId === "string" ? msgPersona.personaId : personaInfo?.id;
  const expressionAvatarUrl =
    isUser && personaExpressionId
      ? (expressionAvatarResolver?.(message, personaExpressionId) ?? null)
      : !isUser && resolvedCharacterId
        ? (expressionAvatarResolver?.(message, resolvedCharacterId) ?? null)
        : null;
  const displayAvatarUrl = expressionAvatarUrl ?? avatarUrl;
  // A persona with no picture: its own colour (its name colour, else its id's), the same as its Chat settings row
  // and its Library card (lib/persona-paint.ts). It was a grey shared by every persona (fix round 3, D1).
  const personaAvatarPaint = isUser
    ? personaPaint({
        id: personaExpressionId,
        name: displayName,
        nameColor: msgPersona
          ? msgPersona.nameColor || (snapshotIsCurrentPersona ? personaInfo?.nameColor : null)
          : personaInfo?.nameColor,
      })
    : undefined;
  const personaAvatarCrop = userAvatar?.crop ?? null;
  const avatarCropStyle = expressionAvatarUrl
    ? {}
    : isUser
      ? getAvatarCropStyle(personaAvatarCrop)
      : getAvatarCropStyle(resolvedCharacterInfo?.avatarCrop);
  // A greeting before your first message is one character's own, so it keeps that character's name and look
  // (QC panel 2, D5); merged replies after it stay "Narrator".
  const groupGreetingIds = useContext(GroupGreetingIdsContext);
  const isGroupGreeting = groupGreetingIds?.has(message.id) ?? false;
  const isMergedGroup = isMergedNarratorReply({
    groupChatMode,
    isUser,
    isGroupGreeting,
    characterId: message.characterId,
    extra,
    memberCount: chatCharacterIds?.length ?? 0,
  });
  // The speaker a screen reader hears is the one on screen: a merged reply shows "Narrator", so its labels say so too,
  // never the character whose id the reply carries (QC7 p7-10, p8-17).
  const shownSpeakerName = isMergedGroup ? localizeUi("ui.chat.chatmessage.narrator") : displayName;

  // Resolve colors: character colors for assistant, persona colors for user
  // Prefer per-message persona snapshot colors over current persona
  const msgColors = isUser
    ? msgPersona
      ? {
          nameColor: msgPersona.nameColor,
          dialogueColor: msgPersona.dialogueColor,
          boxColor: msgPersona.boxColor,
        }
      : personaInfo
    : resolvedCharacterInfo;
  const fallbackDialogueColor = defaultDialogueColor || getDefaultChatTextColor(theme);
  const dialogueColor = isMergedGroup ? fallbackDialogueColor : msgColors?.dialogueColor || fallbackDialogueColor;
  // Only a character's or persona's own color outranks Apply preset colors; the fallback follows the preset.
  const ownDialogueColor = !isMergedGroup && !!msgColors?.dialogueColor;
  const boxBgColor = msgColors?.boxColor;
  const msgNameColor = msgColors?.nameColor;
  // The Roleplay slider scales the authored alpha instead of replacing it, so `rgba(255, 255, 255, 0.25)`
  // and `#FFFFFF40` both follow the control (#9063).
  const roleplayBubbleBg =
    chatFontOpacity <= 0
      ? "transparent"
      : boxBgColor
        ? withCssPaintAlpha(boxBgColor, String(chatFontOpacity / 100))
        : isUser
          ? userBubbleBg
          : assistantBubbleBg;
  const nameColorMap = useMemo(() => {
    if (!colorInlineNames && !colorPersonaInlineNames) return null;
    return buildInlineNameColorMap({
      characters: scopedCharacterMap?.values() ?? [],
      persona: personaInfo,
      colorCharacters: !!colorInlineNames,
      colorPersona: !!colorPersonaInlineNames,
      toColor: (color) =>
        disableInlineNameGradients && isGradientNameColor(color) ? extractSolidColorFromGradient(color) : color,
    });
  }, [colorInlineNames, colorPersonaInlineNames, scopedCharacterMap, personaInfo, disableInlineNameGradients]);

  // Speaker name → dialogueColor for group chat speaker tags: any name a card goes by, in any case (#10593).
  const speakerColorMap = useMemo(() => {
    if (!scopedCharacterMap || scopedCharacterMap.size <= 1) return undefined;
    return buildSpeakerColorMap(scopedCharacterMap.values(), {
      name: personaInfo?.name,
      convoDisplayName: personaInfo?.convoDisplayName,
      nameAliases: personaInfo?.nameAliases,
      dialogueColor: personaInfo?.dialogueColor,
    });
  }, [
    personaInfo?.convoDisplayName,
    personaInfo?.dialogueColor,
    personaInfo?.name,
    personaInfo?.nameAliases,
    scopedCharacterMap,
  ]);

  // Merged group chat: cycling avatars + cycling name color
  // References affect only this reply's avatars, never the group roster or speakers.
  const referencedAvatarIds = useMemo(() => {
    if (!isRoleplay || !isMergedGroup || !Array.isArray(extra.referencedCharacterIds)) return [];
    return Array.from(
      new Set<string>(
        (extra.referencedCharacterIds as unknown[]).filter(
          (id): id is string => typeof id === "string" && /^[A-Za-z0-9_-]{21}$/.test(id),
        ),
      ),
    ).filter((id) => !chatCharacterIds?.includes(id));
  }, [isRoleplay, isMergedGroup, extra.referencedCharacterIds, chatCharacterIds]);
  const { data: referencedAvatarCharacters } = useCharacterSummaries(referencedAvatarIds);
  const mergedRosterIds = useMemo(
    () =>
      resolveMergedAvatarRoster({
        extra,
        chatCharacterIds: chatCharacterIds ?? [],
        liveRoster: mergedGroupCharacterIds,
        isLive: !!isStreaming,
        noExpressionCharacterIds,
        splitReplyLastPartExtra,
      }),
    [chatCharacterIds, extra, isStreaming, mergedGroupCharacterIds, noExpressionCharacterIds, splitReplyLastPartExtra],
  );
  // Only the members who do something in this reply (named in its text) show their picture, not the whole roster
  // (owner call on #8762, QC Dec 6 p2-11). Nobody named: the neutral narrator picture below.
  const { ids: mergedCharacterIds, nobodyActs: mergedNobodyActs } = useMemo(
    () =>
      mergedReplyCharacters({
        isMergedGroup: !!isMergedGroup,
        content: message.content,
        rosterIds: mergedRosterIds,
        referencedIds: referencedAvatarIds,
        nameOf: (id) => characterMap?.get(id)?.name,
      }),
    [characterMap, isMergedGroup, mergedRosterIds, message.content, referencedAvatarIds],
  );
  const mergedCycleKey = JSON.stringify(mergedCharacterIds);
  const reduceAmbientEffects = useReducedAmbientEffects();
  const cycleMergedNarratorAvatars = (!isRoleplay || roleplayNarratorAvatarCycling) && !reduceAmbientEffects;
  const mergedAvatars = useMemo(() => {
    if (!isMergedGroup || !characterMap) return [];
    const fallbackPalette = [
      "var(--marinara-chat-chrome-text)",
      "var(--marinara-chat-chrome-accent)",
      "#fb923c",
      "#4ade80",
      "#60a5fa",
      "#facc15",
    ];
    type MergedAvatar = {
      id: string;
      /** Whose picture it is, for its alt text (it read "Group" over one character's face, QC Dec 6, p2-11). */
      name: string;
      url: string;
      crop?: AvatarCrop | null;
      nameColor: string;
    };
    return mergedReplyPictures<MergedAvatar>({
      ids: mergedCharacterIds,
      nobodyActs: mergedNobodyActs,
      cycle: cycleMergedNarratorAvatars,
      pictureOf: (id, index) => {
        const info = characterMap.get(id);
        // Query placeholder data may belong to the previous swipe; only the
        // current mergedCharacterIds may contribute an avatar.
        const reference = referencedAvatarCharacters?.find((character) => character.id === id);
        const expressionUrl = expressionAvatarResolver?.(message, id) ?? null;
        const url = expressionUrl ?? info?.avatarUrl ?? reference?.avatarUrl;
        if (!url) return null;
        // The crop comes with its picture: a worn wardrobe picture (#10274) without a crop must not take the
        // reference avatar's.
        const crop = expressionUrl
          ? null
          : info?.avatarUrl
            ? (info.avatarCrop ?? null)
            : normalizeAvatarCrop(reference?.avatarCrop);
        return {
          id,
          name: info?.name ?? reference?.name ?? "",
          url,
          crop,
          nameColor: info?.nameColor || fallbackPalette[index % fallbackPalette.length]!,
        };
      },
      initialsOf: (id, index) => {
        const info = characterMap.get(id);
        const reference = referencedAvatarCharacters?.find((character) => character.id === id);
        const nameColor = info?.nameColor || fallbackPalette[index % fallbackPalette.length]!;
        return {
          id,
          name: info?.name ?? reference?.name ?? "",
          url: initialsTileUrl(info?.name ?? reference?.name ?? "?", nameColor, index),
          crop: null,
          nameColor,
        };
      },
      narrator: () => ({
        id: "narrator",
        name: "",
        url: NARRATOR_TILE_URL,
        crop: null,
        nameColor: fallbackPalette[0]!,
      }),
    });
  }, [
    isMergedGroup,
    characterMap,
    cycleMergedNarratorAvatars,
    mergedCharacterIds,
    mergedNobodyActs,
    expressionAvatarResolver,
    message,
    referencedAvatarCharacters,
  ]);
  const mergedNameColors = useMemo(() => mergedAvatars.map((avatar) => avatar.nameColor), [mergedAvatars]);
  // Cycle index for merged group avatars/names, in a ref so that NarratorCycle's 2 s timer re-renders nothing.
  const cycleIndexRef = useRef(0);
  const chatContextActions = useChatContextMenuActions();
  // Right-click on the text opens the message's ⋯ menu at the pointer; only the desktop layout has that ⋯.
  const messageContextMenu = useContextMenu<void>({
    surface: "chat",
    disabled: editing || multiSelectMode || !overhaulActive || overhaulMobile,
  });
  const handleMessageContextMenu = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target?.closest("[data-context-menu-message-target]")) return;
      messageContextMenu.open(event, undefined);
    },
    [messageContextMenu],
  );
  const avatarContextMenu = useContextMenu<{
    isUser: boolean;
    characters: Array<{ id: string; name: string }>;
    avatarUrl: string | null;
    anchorElement: HTMLElement | null;
  }>({
    surface: "chat",
    disabled: editing || multiSelectMode,
  });
  const handleAvatarContextMenu = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      if (isUser) {
        avatarContextMenu.open(event, {
          isUser: true,
          characters: [],
          avatarUrl: displayAvatarUrl ?? null,
          anchorElement: event.currentTarget,
        });
        return;
      }
      if (isMergedGroup && mergedAvatars.length > 0) {
        if (visualNovel) {
          const primaryId = message.characterId && characterMap?.has(message.characterId) ? message.characterId : null;
          const orderedIds = primaryId
            ? [primaryId, ...mergedAvatars.map((a) => a.id).filter((id) => id !== primaryId)]
            : mergedAvatars.map((a) => a.id);
          avatarContextMenu.open(event, {
            isUser: false,
            characters: orderedIds.map((id) => ({
              id,
              name: characterMap?.get(id)?.name ?? id,
            })),
            avatarUrl: displayAvatarUrl ?? null,
            anchorElement: event.currentTarget,
          });
          return;
        }
        const visible = mergedAvatars[cycleIndexRef.current] ?? mergedAvatars[0]!;
        const ordered = [visible, ...mergedAvatars.filter((a) => a.id !== visible.id)].map((a) => ({
          id: a.id,
          name: characterMap?.get(a.id)?.name ?? a.id,
        }));
        avatarContextMenu.open(event, {
          isUser: false,
          characters: ordered,
          avatarUrl: visible.url,
          anchorElement: event.currentTarget,
        });
        return;
      }
      const charId = message.characterId;
      const canEditChar = Boolean(charId && (!characterMap || characterMap.has(charId)));
      const characters =
        canEditChar && charId ? [{ id: charId, name: characterMap?.get(charId)?.name ?? displayName }] : [];
      avatarContextMenu.open(event, {
        isUser: false,
        characters,
        avatarUrl: displayAvatarUrl ?? null,
        anchorElement: event.currentTarget,
      });
    },
    [
      avatarContextMenu,
      characterMap,
      displayAvatarUrl,
      displayName,
      isMergedGroup,
      isUser,
      mergedAvatars,
      message.characterId,
      visualNovel,
    ],
  );
  const avatarContextMenuItems = useMemo<ContextMenuItem[]>(() => {
    const pos = avatarContextMenu.menu;
    if (!pos) return [];
    const { isUser: targetIsUser, characters, avatarUrl, anchorElement } = pos.data;
    const anchor = { x: pos.x, y: pos.y, element: anchorElement };
    const ui = useUIStore.getState();
    const items: ContextMenuItem[] = [];
    if (targetIsUser) {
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
          onSelect: () => openImageLightbox(avatarUrl),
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
      for (const ch of characters) {
        items.push({
          label: localizeUi("ui.contextMenu.editValue1", { value1: ch.name }),
          icon: <Pencil size="0.75rem" />,
          onSelect: () => ui.openCharacterDetail(ch.id),
        });
      }
      if (avatarUrl) {
        items.push({
          label: localizeUi("ui.contextMenu.viewFullAvatar"),
          icon: <Eye size="0.75rem" />,
          dividerBefore: items.length > 0,
          onSelect: () => openImageLightbox(avatarUrl),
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
  }, [avatarContextMenu.menu, chatContextActions, localizeUi, openImageLightbox]);
  const avatarContextMenuNode =
    avatarContextMenu.menu && avatarContextMenuItems.length > 0 ? (
      <ContextMenu
        x={avatarContextMenu.menu.x}
        y={avatarContextMenu.menu.y}
        targetDocument={avatarContextMenu.menu.targetDocument}
        onClose={avatarContextMenu.close}
        items={avatarContextMenuItems}
        chatStyle
      />
    ) : null;
  const mergedNameRef = useRef<HTMLSpanElement>(null);
  type MergedLayer = "portrait" | "tail" | "border" | "name";
  const mergedLayers = useRef<Partial<Record<MergedLayer, (HTMLElement | null)[]>>>({});
  // A new frame or picture can mount while the timer is paused. Start it on the click target's character.
  const mergedLayerRef = (layer: MergedLayer, index: number) => (element: HTMLElement | null) => {
    (mergedLayers.current[layer] ??= [])[index] = element;
    if (!element) return;
    // Static Roleplay portraits sit side by side. The compact chat stack shows only the first.
    const visible = cycleMergedNarratorAvatars ? index === cycleIndexRef.current : isRoleplay || index === 0;
    element.style.opacity = visible ? "1" : "0";
  };

  const applyMergedCycleIndex = useCallback((index: number, transition: "none" | "opacity") => {
    cycleIndexRef.current = index;
    for (const layer of Object.values(mergedLayers.current)) {
      layer.forEach((element, i) => {
        if (!element) return;
        // Only timer ticks crossfade. A roster change may reuse the previous character's layers.
        element.style.transitionProperty = transition;
        element.style.opacity = i === index ? "1" : "0";
      });
    }
  }, []);
  useLayoutEffect(() => {
    cycleIndexRef.current = 0;
    if (isMergedGroup && cycleMergedNarratorAvatars) applyMergedCycleIndex(0, "none");
  }, [cycleMergedNarratorAvatars, isMergedGroup, mergedCycleKey, mergedAvatars.length, applyMergedCycleIndex]);
  const advanceMergedAvatar = useCallback(() => {
    applyMergedCycleIndex((cycleIndexRef.current + 1) % mergedAvatars.length, "opacity");
  }, [applyMergedCycleIndex, mergedAvatars.length]);

  /** Render a stack of absolutely-positioned "Narrator" labels that crossfade via opacity. */
  const mergedNameElement = !isMergedGroup ? null : mergedNameColors.length === 0 ? (
    <NameColorText color={msgNameColor}>{localizeUi("ui.chat.chatmessage.narrator")}</NameColorText>
  ) : cycleMergedNarratorAvatars ? (
    <span ref={mergedNameRef} className="relative inline-block">
      {mergedAvatars.length > 1 && (
        <NarratorCycle row={visualNovel ? mergedNameRef : msgRef} onTick={advanceMergedAvatar} />
      )}
      {/* Invisible sizer so the parent reserves the right width */}
      <span className="invisible">{localizeUi("ui.chat.chatmessage.narrator")}</span>
      {mergedNameColors.map((c, i) => (
        <span
          key={i}
          ref={mergedLayerRef("name", i)}
          data-cycle-name
          className="absolute inset-0"
          style={{
            ...solidNameColorStyle(c),
            transition: "opacity 1s ease",
          }}
        >
          <NameColorText color={c}>{localizeUi("ui.chat.chatmessage.narrator")}</NameColorText>
        </span>
      ))}
    </span>
  ) : (
    <NameColorText color={mergedNameColors[0]}>{localizeUi("ui.chat.chatmessage.narrator")}</NameColorText>
  );

  // A Roleplay chat that plays by a ruleset saves the Engine's check records and sheet commands in the
  // reply: the checks become dice cards where they happened, and the commands are not shown.
  const rulesetRecords = useMemo(
    () =>
      isRoleplay && !isUser && typeof displayContent === "string" && displayContent.includes("[")
        ? extractRoleplayRulesetRecords(displayContent)
        : null,
    [displayContent, isRoleplay, isUser],
  );
  const fullText = rulesetRecords?.text ?? (typeof displayContent === "string" ? displayContent : message.content);
  const vnParagraphs = useMemo(
    () => (visualNovel ? splitRoleplayParagraphs(fullText, isStreaming) : []),
    [fullText, isStreaming, visualNovel],
  );

  // A live row's own content is empty; the live stream text it renders counts the paragraphs instead.
  const rendersLiveStream = !!isStreaming && !!streamingContent;
  useEffect(() => {
    if (visualNovel && onVisualNovelParagraphCount && !rendersLiveStream) {
      onVisualNovelParagraphCount(Math.max(1, vnParagraphs.length));
    }
  }, [onVisualNovelParagraphCount, rendersLiveStream, visualNovel, vnParagraphs.length]);

  // No index (or -1) shows the last paragraph.
  const activeVnParagraphIndex =
    visualNovelParagraphIndex != null && visualNovelParagraphIndex >= 0
      ? Math.max(0, Math.min(vnParagraphs.length - 1, visualNovelParagraphIndex))
      : vnParagraphs.length - 1;

  const text = visualNovel ? (vnParagraphs.length > 0 ? (vnParagraphs[activeVnParagraphIndex] ?? "") : "") : fullText;
  // QC Nov 22 AX1: the VN box is never live while text streams in (the reply announcer says "Wren replied").
  // Paging to the next paragraph is the one read that is wanted, so the box is polite for 2 s after a page turn.
  const [vnReadNewPage, setVnReadNewPage] = useState(false);
  const vnLastPageRef = useRef(activeVnParagraphIndex);
  useEffect(() => {
    if (!visualNovel || vnLastPageRef.current === activeVnParagraphIndex) return;
    vnLastPageRef.current = activeVnParagraphIndex;
    if (isStreaming) return;
    setVnReadNewPage(true);
    const timer = window.setTimeout(() => setVnReadNewPage(false), 2000);
    return () => window.clearTimeout(timer);
  }, [activeVnParagraphIndex, isStreaming, visualNovel]);
  // VN text box: a fade at its foot while more of the paragraph is below (theme-tokens.css).
  const vnTextRef = useRef<HTMLDivElement>(null);
  const [vnMoreBelow, setVnMoreBelow] = useState(false);
  const updateVnMoreBelow = useCallback(() => {
    const box = vnTextRef.current;
    setVnMoreBelow(!!box && box.scrollHeight - box.scrollTop - box.clientHeight > 2);
  }, []);
  // A new page starts at its top (theming round 6): the box is reused, so without this a page turned
  // after scrolling a long paragraph opened scrolled down, hiding its first lines.
  const vnPageKey = visualNovel ? `${message.id}:${activeVnParagraphIndex}` : "";
  useLayoutEffect(() => {
    const box = vnTextRef.current;
    if (box && vnPageKey) box.scrollTop = 0;
  }, [vnPageKey]);
  useEffect(() => {
    const box = vnTextRef.current;
    if (!visualNovel || !box) return;
    updateVnMoreBelow();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateVnMoreBelow);
    observer.observe(box);
    // The text, and on phones the portrait floated beside it.
    for (const child of Array.from(box.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [visualNovel, text, updateVnMoreBelow]);
  // Phones: the narration wraps under the portrait (floated inside the text box) instead of keeping a
  // column of its own beside it, since a phone has little width to spare.
  const vnWrapPortrait = useOverhaulMobile();
  const vnDialogueRef = useRef<HTMLDivElement | null>(null);
  const htmlId = useMemo(() => {
    const suffix = message.id.replace(/[^a-zA-Z0-9_-]/g, "");
    return `mari-html-message-${suffix || "content"}`;
  }, [message.id]);

  // Images an illustrate command made, by the command's place in this message's activity.
  const illustrationsByCommand = useMemo(() => {
    const byCommand = new Map<number, Array<{ attachment: MessageImageAttachmentLike; index: number }>>();
    // Visual Novel keeps its own media stage, so its illustrations stay there.
    if (!isRoleplay || isUser || visualNovel || !Array.isArray(extra.attachments)) return byCommand;
    extra.attachments.forEach((attachment: any, index: number) => {
      if (
        typeof attachment?.roleplayCommandIndex !== "number" ||
        !(attachment.type === "image" || attachment.type?.startsWith?.("image/")) ||
        !(attachment.url || attachment.data)
      )
        return;
      const images = byCommand.get(attachment.roleplayCommandIndex) ?? [];
      images.push({ attachment, index });
      byCommand.set(attachment.roleplayCommandIndex, images);
    });
    return byCommand;
  }, [isRoleplay, isUser, visualNovel, extra.attachments]);

  const inlineRoleplayCommands = useMemo(() => {
    const masks =
      maskDisplay === "spoiler"
        ? placeRoleplayMasks(
            fullText,
            // The text has its macros and display scripts applied, so a phrase with one is looked up the same way.
            getRoleplayCommandActivity(extra).map((activity) =>
              activity.command.type === "mask" && !fullText.includes(activity.command.show)
                ? {
                    ...activity,
                    command: {
                      ...activity.command,
                      show: formatDisplayContent(activity.command.show) || activity.command.show,
                    },
                  }
                : activity,
            ),
          ).filter(
            // Not inside an HTML tag, where a phrase is part of an attribute.
            ({ start }) => {
              const before = fullText.slice(0, start);
              return before.lastIndexOf("<") <= before.lastIndexOf(">");
            },
          )
        : [];
    const commands = isRoleplay
      ? [
          ...(isUser ? [] : readRoleplayDiceRolls(fullText, extra).map((roll) => ({ ...roll, kind: "roll" as const }))),
          ...(rulesetRecords?.checks ?? []).map((check, index) => ({
            kind: "check" as const,
            index,
            offset: check.offset,
            result: check.result,
          })),
          ...getRoleplayWhispers(extra).map((whisper) => ({
            ...whisper,
            kind: "whisper" as const,
            offset: getRoleplayCommandContentOffset(fullText, whisper.activity),
          })),
          // A DM the narrator sent shows where it was written.
          // Between paragraphs it opens the next one, as an illustration does, so no empty line is left below it.
          ...getRoleplayDirectMessages(extra).map((direct) => {
            let offset = getRoleplayCommandContentOffset(fullText, direct.activity);
            while (fullText[offset] === "\n" || fullText[offset] === "\r") offset++;
            return { ...direct, kind: "dm" as const, offset };
          }),
          // Only commands saved with a place (Render in-line was on) show their images in the text.
          ...getRoleplayCommandActivity(extra).flatMap((activity, index) => {
            const images = illustrationsByCommand.get(index);
            if (
              activity.command.type !== "illustrate" ||
              activity.deleted ||
              typeof activity.contentOffset !== "number" ||
              !images?.length
            )
              return [];
            // An image between paragraphs opens the next one, so the break above it stays and none is left below.
            let offset = getRoleplayCommandContentOffset(fullText, activity);
            while (fullText[offset] === "\n" || fullText[offset] === "\r") offset++;
            return [{ kind: "illustration" as const, index, images, offset }];
          }),
          // Visual Novel keeps only the marker for now: its paragraphs have no room for a free-form block.
          ...(visualNovel || isUser
            ? []
            : getRoleplayArtifacts(extra).map(({ activity, index, artifact }) => {
                let offset = getRoleplayCommandContentOffset(fullText, activity);
                while (fullText[offset] === "\n" || fullText[offset] === "\r") offset++;
                return { kind: "artifact" as const, index, html: artifact.html, offset };
              })),
          ...masks.map((mask) => ({ ...mask, kind: "mask" as const, offset: mask.start })),
        ]
          .map((command) => {
            // A mask takes its phrase's place, so a card inside the phrase follows it.
            const mask =
              command.kind === "mask" ? null : masks.find((m) => command.offset > m.start && command.offset < m.end);
            return mask ? { ...command, offset: mask.end } : command;
          })
          .sort(
            (a, b) => a.offset - b.offset || Number(a.kind === "mask") - Number(b.kind === "mask") || a.index - b.index,
          )
      : [];
    let paragraphStart = 0;
    let nextParagraphStart = Number.POSITIVE_INFINITY;
    if (visualNovel) {
      for (let index = 0; index <= activeVnParagraphIndex; index++) {
        const paragraph = vnParagraphs[index] ?? "";
        paragraphStart = fullText.indexOf(paragraph, paragraphStart);
        if (paragraphStart < 0) break;
        if (index < activeVnParagraphIndex) paragraphStart += paragraph.length;
      }
      const next = vnParagraphs[activeVnParagraphIndex + 1];
      if (paragraphStart >= 0 && next !== undefined) {
        const found = fullText.indexOf(next, paragraphStart + text.length);
        if (found >= 0) nextParagraphStart = found;
      }
    }
    // A masked phrase is marked line by line, and in Visual Novel only where the shown paragraph holds it.
    const lines = commands.flatMap((command) =>
      command.kind !== "mask" || paragraphStart < 0
        ? [command]
        : [...fullText.slice(command.start, command.end).matchAll(/[^\r\n]+/gu)].flatMap(({ 0: line, index }) => {
            const start = Math.max(command.start + index, paragraphStart);
            const end = Math.min(command.start + index + line.length, paragraphStart + text.length);
            return start < end ? [{ ...command, start, end, offset: start }] : [];
          }),
    );
    return lines
      .filter(
        // The first paragraph also takes what sits before its trimmed text, such as a card at the top of the reply.
        (command) =>
          paragraphStart >= 0 &&
          (command.offset >= paragraphStart || activeVnParagraphIndex === 0) &&
          command.offset < nextParagraphStart,
      )
      .map((command) => ({ ...command, offset: Math.max(0, Math.min(command.offset - paragraphStart, text.length)) }));
  }, [
    isRoleplay,
    isUser,
    fullText,
    extra,
    formatDisplayContent,
    maskDisplay,
    rulesetRecords,
    illustrationsByCommand,
    visualNovel,
    activeVnParagraphIndex,
    vnParagraphs,
    text.length,
  ]);

  const inlineIllustrationIndexes = useMemo(
    () =>
      new Set(
        inlineRoleplayCommands.flatMap((command) =>
          command.kind === "illustration" ? command.images.map(({ index }) => index) : [],
        ),
      ),
    [inlineRoleplayCommands],
  );

  const renderRoleplayImageAttachment = useCallback(
    (att: any, i: number, vnTarget: boolean) => (
      <div
        key={i}
        className={cn(
          "group/att relative",
          vnTarget
            ? "pointer-events-auto flex h-full min-h-0 min-w-0 max-w-3xl flex-1 items-end justify-center"
            : "inline-block",
        )}
      >
        <button
          type="button"
          onClick={() => openAttachmentImageLightbox(att, i)}
          className={vnTarget ? "flex h-full min-h-0 w-full items-end justify-center" : "block"}
          title={localizeUi("ui.noodle.noodlepostcard.openImage")}
          aria-label={localizeUi("ui.chat.chatmessage.openValue1", {
            value1: att.filename || att.name || localizeUi("ui.ui.spritegenerationmodal.image"),
          })}
        >
          <ChatImagePreview
            data-chat-picture={vnTarget ? undefined : true}
            src={att.url || att.data}
            alt={att.filename || att.name || t("ui.ui.spritegenerationmodal.image")}
            className={cn(
              "max-w-full rounded-lg object-contain",
              vnTarget ? "max-h-full" : "max-h-[70vh] sm:max-h-[32rem]",
            )}
            loading="lazy"
            decoding="async"
          />
        </button>
        {!vnTarget && (
          <button
            type="button"
            onClick={() => handleRemoveAttachment(i)}
            aria-label={localizeUi("ui.chat.chatmessage.removeImageFromMessage")}
            title={localizeUi("ui.chat.chatmessage.removeFromMessage")}
            // Touch screens have no hover, so the remove button stays shown there with a larger target.
            className="absolute top-1.5 right-1.5 rounded-full bg-black/60 p-1 text-white/80 transition-opacity hover:bg-black/80 hover:text-white/100 pointer-coarse:p-2 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/att:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100"
          >
            <X size="0.875rem" />
          </button>
        )}
      </div>
    ),
    [openAttachmentImageLightbox, handleRemoveAttachment, localizeUi, t],
  );

  const renderInlineRoleplayCommand = useCallback(
    (command: (typeof inlineRoleplayCommands)[number], maskChildren?: ReactNode) =>
      command.kind === "illustration" ? (
        <div
          key={`illustration-${message.id}-${message.activeSwipeIndex}-${command.index}`}
          className="mb-4 flex flex-col items-center gap-2 whitespace-normal"
          data-roleplay-inline-illustration
        >
          {command.images.map(({ attachment, index }) => renderRoleplayImageAttachment(attachment, index, false))}
        </div>
      ) : command.kind === "artifact" ? (
        <RoleplayArtifact
          key={`artifact-${message.id}-${message.activeSwipeIndex}-${command.index}`}
          html={command.html}
          scopeClass={`${htmlId}-artifact-${message.activeSwipeIndex}-${command.index}`}
        />
      ) : command.kind === "check" ? (
        <RoleplayRulesetCheckCard
          key={`check-${message.id}-${message.activeSwipeIndex}-${command.index}`}
          result={command.result}
        />
      ) : command.kind === "dm" ? (
        <RoleplayDirectMessage
          key={`dm-${message.id}-${message.activeSwipeIndex}-${command.index}`}
          characterName={command.dm.characterName}
          text={command.command.message}
          chatId={command.dm.chatId}
          avatar={linkedChatAvatar(command.dm.characterId, command.dm.characterName, "h-5 w-5")}
        />
      ) : command.kind === "whisper" ? (
        <RoleplayWhisper
          // The original command text identifies the whisper, so an open editor never saves over a replacement.
          key={`whisper-${message.id}-${message.activeSwipeIndex}-${command.index}-${personaInfo?.id}-${command.activity.raw}`}
          chatId={message.chatId}
          messageId={message.id}
          swipeIndex={message.activeSwipeIndex}
          activityIndex={command.index}
          extra={extra}
          isStreaming={!!isStreaming}
          character={command.command.character}
          text={command.command.text}
          knownToUser={isUser || isRoleplayWhisperToPersona(command.recipient, personaInfo?.id)}
        />
      ) : command.kind === "mask" ? (
        <RoleplayMaskPhrase
          key={`mask-${message.id}-${message.activeSwipeIndex}-${command.index}-${command.start}`}
          mask={command}
          onEdit={() => setMasksDialog({ focusIndex: command.index })}
        >
          {maskChildren}
        </RoleplayMaskPhrase>
      ) : (
        <RoleplayDiceRoll
          key={`roll-${message.id}-${message.activeSwipeIndex}-${command.index}`}
          result={command.result}
          createdAt={message.createdAt}
          toneMode={rollToneMode}
        />
      ),
    [
      rollToneMode,
      htmlId,
      message.chatId,
      message.id,
      message.activeSwipeIndex,
      message.createdAt,
      personaInfo?.id,
      extra,
      isStreaming,
      isUser,
      renderRoleplayImageAttachment,
      linkedChatAvatar,
    ],
  );

  const renderedContent = useMemo(() => {
    const renderPart = (part: string) =>
      renderContent(
        part,
        dialogueColor,
        speakerColorMap,
        boldDialogue,
        htmlId,
        quoteFormat,
        selfCharacterId,
        galleryIndex,
        nameColorMap,
        textShadowStr,
        ownDialogueColor,
        remoteImages,
      );
    // A masked phrase reads as it does unmarked: its HTML goes the same way as the message's.
    const renderPhrase = ({ index, start, end }: { index: number; start: number; end: number }) => {
      const phrase = fullText.slice(start, end);
      const node = HTML_TAG_RE.test(phrase) && renderPart(phrase);
      return isValidElement<ComponentProps<typeof MessageHtml>>(node) && node.type === MessageHtml
        ? // Two phrases with the same text are told apart by their place, or what is ticked in one would come back in both.
          cloneElement(node, { inline: true, text: `${index} ${start} ${node.props.text}` })
        : applyInlineMarkdown(phrase, `mask-${index}-${start}`);
    };
    let markerPrefix = "\uE000";
    while (text.includes(markerPrefix)) markerPrefix = "\uE000" + markerPrefix;
    const slots = new Map<string, ReactNode>();
    let markedText = text;
    for (const command of inlineRoleplayCommands) {
      const marker = `${markerPrefix}${command.kind}-${command.index}-${command.offset}\uE001`;
      slots.set(marker, renderInlineRoleplayCommand(command, command.kind === "mask" && renderPhrase(command)));
    }
    for (const roll of [...inlineRoleplayCommands].reverse()) {
      const marker = `${markerPrefix}${roll.kind}-${roll.index}-${roll.offset}\uE001`;
      const end = roll.offset + (roll.kind === "mask" ? roll.end - roll.start : 0);
      markedText = markedText.slice(0, roll.offset) + marker + markedText.slice(end);
    }
    const prose = replaceRoleplayCommandMarkers(renderPart(markedText), slots);
    return (
      <>
        {isUser && <MessageReplyPreview reply={extra.replyTo} />}
        {prose}
      </>
    );
  }, [
    inlineRoleplayCommands,
    renderInlineRoleplayCommand,
    extra.replyTo,
    isUser,
    text,
    fullText,
    dialogueColor,
    speakerColorMap,
    boldDialogue,
    htmlId,
    quoteFormat,
    selfCharacterId,
    galleryIndex,
    nameColorMap,
    textShadowStr,
    ownDialogueColor,
    remoteImages,
  ]);
  const renderStreamingText = useCallback(
    (streamText: string) =>
      renderContent(
        formatDisplayContent(streamText),
        dialogueColor,
        speakerColorMap,
        boldDialogue,
        htmlId,
        quoteFormat,
        selfCharacterId,
        galleryIndex,
        nameColorMap,
        textShadowStr,
        ownDialogueColor,
        remoteImages,
      ),
    [
      formatDisplayContent,
      boldDialogue,
      dialogueColor,
      galleryIndex,
      htmlId,
      quoteFormat,
      selfCharacterId,
      speakerColorMap,
      nameColorMap,
      textShadowStr,
      ownDialogueColor,
      remoteImages,
    ],
  );

  // A display script can change paragraph boundaries. Format the whole translation
  // before matching VN paragraphs, just as we do for the original.
  const displayTranslation = useMemo(
    () => (translatedText ? formatDisplayContent(translatedText) : undefined),
    [formatDisplayContent, translatedText],
  );
  const vnTranslatedParagraphs = useMemo(
    () => (visualNovel && displayTranslation ? splitRoleplayParagraphs(displayTranslation) : []),
    [displayTranslation, visualNovel],
  );
  // In VN mode, ensure translated paragraphs map one-to-one with source paragraphs.
  // If paragraph counts diverge, disable paragraph-level translation to avoid mismatched content.
  const hasMatchingVnTranslation =
    visualNovel && vnTranslatedParagraphs.length > 0 && vnTranslatedParagraphs.length === vnParagraphs.length;

  const translatedVnText = hasMatchingVnTranslation ? (vnTranslatedParagraphs[activeVnParagraphIndex] ?? "") : "";

  const effectiveTranslationText = visualNovel
    ? hasMatchingVnTranslation
      ? translatedVnText
      : null
    : displayTranslation;

  const renderedTranslation = useMemo(
    () =>
      effectiveTranslationText
        ? renderContent(
            effectiveTranslationText,
            dialogueColor,
            speakerColorMap,
            boldDialogue,
            `${htmlId}-translation`,
            quoteFormat,
            selfCharacterId,
            galleryIndex,
            nameColorMap,
            textShadowStr,
            ownDialogueColor,
            remoteImages,
          )
        : null,
    [
      effectiveTranslationText,
      dialogueColor,
      speakerColorMap,
      boldDialogue,
      htmlId,
      quoteFormat,
      selfCharacterId,
      galleryIndex,
      nameColorMap,
      textShadowStr,
      ownDialogueColor,
      remoteImages,
    ],
  );
  const translationDisplayOnly = useMemo(
    () => parseChatMetadata(activeChatMetadata).translationDisplayOnly === true,
    [activeChatMetadata],
  );
  // When enabled, the translation replaces the original in place instead of
  // appearing below it — but only while it matches the currently visible
  // content, so switching swipes or editing never shows a stale translation
  // in place of the real text.
  const showTranslationOnly =
    translationDisplayOnly && !!effectiveTranslationText && !isTranslating && translationSource === message.content;
  // HTML already has explicit line breaks. Each visible text needs its own whitespace rule.
  const translationIsHtml = !!effectiveTranslationText && containsChatHtml(effectiveTranslationText);
  const isHtmlContent = showTranslationOnly ? translationIsHtml : containsChatHtml(text);
  const translationClassName = cn("translation-text", translationIsHtml ? "whitespace-normal" : "whitespace-pre-wrap");
  // A translation has no reliable source-text offsets. Keep its visible
  // paragraph's command results after the translated prose.
  const renderedTranslationOnly = (
    <>
      {renderedTranslation}
      {inlineRoleplayCommands
        .filter(({ kind }) => kind !== "mask")
        .map((command) => renderInlineRoleplayCommand(command))}
    </>
  );

  const handleCopy = async () => {
    // "Copied" only once it really is: the clipboard can refuse (no focus, insecure page).
    if (!(await copyToClipboard(message.content))) {
      toast.error(localizeUi("markdown.copyFailed"));
      return;
    }
    setCopied(true);
    // Through the reply queue, so a "[name] replied" said at the same moment is not overwritten.
    queueAnnouncement(localizeUi("markdown.copied"));
    setTimeout(() => setCopied(false), 1500);
  };

  // Swipe navigation
  const swipeCount = message.swipeCount ?? 0;
  // Alternate greetings are swipes on the chat's first message.
  const swipePicker = {
    chatId: message.chatId,
    content: message.content,
    greeting: messageOrderIndex === 0 && !isUser,
  };
  const hasSwipes = swipeCount > 1;
  // A reply still being written shows its stream on every swipe, and a held rewrite would then save
  // into the swipe picked meanwhile (#8636). Switch once it is done.
  const showSwipeControls = !isStreaming && (hasSwipes || canCreateNextSwipe);

  const hideRoleplayAvatars = isRoleplay && roleplayAvatarStyle === "none";
  const useCompactRectangleAvatar = isRoleplay && roleplayAvatarStyle === "rectangles";
  const compactAvatarFrameClass = useCompactRectangleAvatar
    ? "h-[calc(3.5rem*var(--roleplay-avatar-scale))] w-[calc(2.75rem*var(--roleplay-avatar-scale))] rounded-xl"
    : "h-[calc(2.5rem*var(--roleplay-avatar-scale))] w-[calc(2.5rem*var(--roleplay-avatar-scale))] rounded-full";
  // roleplayAvatarCropStyle fits a crop to the frame's shape; its frame sizes match the classes here.
  const compactAvatarFrame: RoleplayAvatarFrame = useCompactRectangleAvatar ? "rectangle" : "circle";
  const panelAvatarFrame: RoleplayAvatarFrame = phoneAvatarPanel ? "phonePanel" : "panel";
  const compactAvatarCrop: AvatarCrop | null = expressionAvatarUrl
    ? null
    : isUser
      ? (personaAvatarCrop ?? null)
      : (resolvedCharacterInfo?.avatarCrop ?? null);
  const compactAvatarCropStyle: React.CSSProperties = useCompactRectangleAvatar
    ? roleplayAvatarCropStyle(compactAvatarCrop, "rectangle")
    : avatarCropStyle;
  const compactMergedAvatarCropStyle = (avatar: { crop?: AvatarCrop | null }): React.CSSProperties =>
    roleplayAvatarCropStyle(avatar.crop, compactAvatarFrame, !cycleMergedNarratorAvatars);
  const panelAvatarCropStyle: React.CSSProperties = roleplayAvatarCropStyle(compactAvatarCrop, panelAvatarFrame);
  const panelMergedAvatarCropStyle = (avatar: { crop?: AvatarCrop | null }): React.CSSProperties =>
    roleplayAvatarCropStyle(avatar.crop, panelAvatarFrame, !cycleMergedNarratorAvatars);
  const compactAvatarSpacerClass = useCompactRectangleAvatar
    ? "w-[calc(2.75rem*var(--roleplay-avatar-scale))]"
    : "w-[calc(2.5rem*var(--roleplay-avatar-scale))]";
  const compactAvatarIconSize = useCompactRectangleAvatar
    ? `${Math.max(1, Math.min(1.75, 1.125 * roleplayAvatarScale))}rem`
    : `${Math.max(0.875, Math.min(1.5, roleplayAvatarScale))}rem`;
  const showRoleplayAvatarPanel =
    isRoleplay && (roleplayAvatarStyle === "panel" || roleplayAvatarStyle === "faded") && !isGrouped;
  /** Faded Side Panel: the glued panel's layout with a wider portrait that fades into the bubble. */
  const fadedRoleplayAvatarPanel = showRoleplayAvatarPanel && roleplayAvatarStyle === "faded";
  const showCompactRoleplayAvatar = isRoleplay && !isGrouped && !hideRoleplayAvatars && !showRoleplayAvatarPanel;
  // Name-color borders sit over the merged avatars without changing their size, place or cycle.
  // Side by side in the Glued Side Panel's square frame, each avatar gets a full outline of its own
  // share, laid out like the images. The compact frame clips round instead (`.rpg-avatar-glow`'s 50%
  // radius makes a circle, or an oval for rectangles), so there the avatars split the frame's own
  // ring and each keeps the arc over its column.
  const mergedAvatarsSideBySide = !cycleMergedNarratorAvatars && mergedAvatars.length > 1;
  const outlineEachMergedAvatar = mergedAvatarsSideBySide && showRoleplayAvatarPanel;
  const mergedAvatarBorders = !roleplayNarratorAvatarBorders ? null : outlineEachMergedAvatar ? (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex">
      {mergedAvatars.map((avatar) => (
        <span
          key={`border-${avatar.id}`}
          className="w-0 min-w-0 flex-1"
          style={getMergedAvatarBorderStyle(avatar.nameColor)}
        />
      ))}
    </span>
  ) : (
    mergedAvatars.map((avatar, i) => (
      <span
        key={`border-${avatar.id}`}
        ref={mergedLayerRef("border", i)}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-700"
        style={getMergedAvatarBorderStyle(
          avatar.nameColor,
          mergedAvatarsSideBySide ? { index: i, count: mergedAvatars.length } : undefined,
        )}
      />
    ))
  );
  const roleplayAvatarPanelTail = showRoleplayAvatarPanel ? (
    isMergedGroup && mergedAvatars.length > 0 ? (
      <div
        className={cn(
          "rpg-avatar-panel-tail absolute inset-0 pointer-events-none overflow-hidden",
          !cycleMergedNarratorAvatars && "flex",
        )}
      >
        {mergedAvatars.map((avatar, i) => (
          <img
            key={`tail-${avatar.id}`}
            ref={mergedLayerRef("tail", i)}
            src={avatar.url}
            alt=""
            aria-hidden="true"
            loading="lazy"
            decoding="async"
            className={cn(
              "rpg-avatar-panel-tail-image h-full object-cover object-top transition-opacity duration-700",
              cycleMergedNarratorAvatars ? "absolute inset-0 w-full" : "relative w-0 min-w-0 flex-1",
            )}
            style={panelMergedAvatarCropStyle(avatar)}
          />
        ))}
      </div>
    ) : displayAvatarUrl ? (
      <div className="rpg-avatar-panel-tail absolute inset-0 pointer-events-none overflow-hidden">
        <img
          src={displayAvatarUrl}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          className="rpg-avatar-panel-tail-image absolute inset-0 h-full w-full object-cover object-top"
          style={panelAvatarCropStyle}
        />
      </div>
    ) : null
  ) : null;
  const isHiddenExpanded =
    isHiddenFromAI && (!collapseHiddenMessages || manuallyExpandedHidden || editing || !!isStreaming);
  const isHiddenCollapsed = isHiddenFromAI && collapseHiddenMessages && !isHiddenExpanded;
  const hiddenFromAIRecipientNames = aiVisibilityCharacters
    .filter((character) => hiddenFromAICharacterIds.includes(character.id))
    .map((character) => character.name);
  const hiddenFromAIStatusLabel = isHiddenFromAllAI
    ? t("ui.chat.aivisibilityrecipientavatars.hiddenFromAllCharacters")
    : hiddenFromAIRecipientNames.length > 0
      ? t("ui.chat.chatmessage.hiddenFrom", { names: hiddenFromAIRecipientNames.join(", ") })
      : t("ui.chat.chatmessage.hiddenFromSelectedCharacters");
  const hiddenFromAIRecipientAvatars = (
    <AIVisibilityRecipientAvatars
      characters={aiVisibilityCharacters}
      hiddenFromAll={isHiddenFromAllAI}
      hiddenCharacterIds={hiddenFromAICharacterIds}
    />
  );
  const hiddenFromAIHeader = isHiddenFromAI ? (
    <HiddenFromAIMessageButton
      roleplay={isRoleplay}
      canCollapse={collapseHiddenMessages}
      isHiddenExpanded={isHiddenExpanded}
      onExpand={() => setManuallyExpandedHidden((value) => !value)}
      recipientAvatars={hiddenFromAIRecipientAvatars}
      statusLabel={hiddenFromAIStatusLabel}
    />
  ) : null;
  const roleplayCommandResults = (
    <RoleplayCommandResults
      chatId={message.chatId}
      messageId={message.id}
      swipeIndex={message.activeSwipeIndex}
      characterName={displayName}
      extra={extra}
      isStreaming={!!isStreaming}
      noticeDisplay={roleplayCommandNoticeDisplay}
    />
  );
  // A reply the user stopped part way says so, with Continue when it is the chat's last message (p11-04).
  const stoppedNotice =
    !isUser && !isStreaming && extra.stoppedByUser === true ? (
      <div className="mari-msg-stopped">
        <span className="mari-msg-stopped__tag">{localizeUi("ui.chat.chatmessage.stoppedTag")}</span>
        {onContinueMessage ? (
          <button type="button" className="mari-msg-stopped__continue" onClick={onContinueMessage}>
            <FastForward size={12} aria-hidden="true" />
            {localizeUi("ui.chat.chatmessage.continue")}
          </button>
        ) : null}
      </div>
    ) : null;
  const roleplayBubbleContent = isHiddenCollapsed ? (
    <HiddenFromAIMessageSummary
      roleplay={isRoleplay}
      onExpand={() => setManuallyExpandedHidden(true)}
      recipientAvatars={hiddenFromAIRecipientAvatars}
      statusLabel={hiddenFromAIStatusLabel}
    />
  ) : editing ? (
    <EditTextarea
      messageId={message.id}
      speakerName={shownSpeakerName}
      initialContent={message.content}
      fontSize={chatFontSize}
      quoteFormat={quoteFormat}
      saving={editSavePending}
      onSave={handleSaveEdit}
      onCancel={handleCancelEdit}
    />
  ) : (
    <>
      {ovThinkingShown && isGrouped ? ovThinkingButton : null}
      {ovThinkingShown && ovThinking.expanded ? (
        <OvThinkingText id={ovThinkingId} thinking={thinking} summaryUnavailable={reasoningSummaryUnavailable} />
      ) : null}
      {showInlineThinking && !ovThinkingInHeader && (
        <RoleplayThinkingDisclosure
          thinking={thinking}
          summaryUnavailable={reasoningSummaryUnavailable}
          isStreaming={!!isStreaming}
          outputStarted={streamingOutputStarted}
          keepExpanded={keepRoleplayThinkingExpanded}
          durationMs={reasoningDurationMs}
        />
      )}
      <div
        className={cn("mari-message-content break-words", !isHtmlContent && "whitespace-pre-wrap")}
        style={messageTextStyle}
      >
        {isStreaming && streamingContent && showInlineThinking && !streamingOutputStarted ? null : isStreaming &&
          streamingContent ? (
          streamingContent(
            renderStreamingText,
            <span className="ml-0.5 mari-writing-caret inline-block h-4 w-[0.125rem] rounded-full bg-blue-400" />,
          )
        ) : isStreaming && !message.content ? (
          <PendingTypingDots className="mari-message-typing py-0.5" dotClassName="bg-blue-400/60" />
        ) : (
          <>
            {diceRollResult ? (
              <DiceMessageContent diceRollResult={diceRollResult} createdAt={message.createdAt} />
            ) : null}
            {diceReplacesContent ? null : showTranslationOnly ? renderedTranslationOnly : renderedContent}
            {isStreaming && (
              <span className="ml-0.5 mari-writing-caret inline-block h-4 w-[0.125rem] rounded-full bg-blue-400" />
            )}
          </>
        )}
      </div>
      {stoppedNotice}
      {roleplayCommandResults}
      {(effectiveTranslationText || isTranslating) && !showTranslationOnly && (
        <div className="mt-2 border-t border-white/10 pt-2">
          {isTranslating ? (
            <span className="text-[0.75rem] italic text-white/40">{localizeUi("ui.chat.chatmessage.translating")}</span>
          ) : (
            <div className={translationClassName}>{renderedTranslation}</div>
          )}
        </div>
      )}
    </>
  );

  const hasVnMediaTarget = visualNovel && !!visualNovelMediaTarget;
  const renderRoleplayImage = (image: ReactNode, key: number) =>
    hasVnMediaTarget ? createPortal(image, visualNovelMediaTarget!, `${message.id}:${key}`) : image;
  // Text that is an image link already shows that picture; only videos still show below it.
  const textIsImageUrl = IMAGE_URL_RE.test(message.content.trim());
  const skipAttachment = (att: any) => att.roleplaySound === true || isAttachmentHiddenByImageText(att, textIsImageUrl);
  // Illustrations already shown inside the message text are not repeated below it.
  const skipRoleplayAttachment = (att: any, i: number) => skipAttachment(att) || inlineIllustrationIndexes.has(i);
  const roleplayAttachments = isRoleplay &&
    !editing &&
    extra.attachments?.length > 0 &&
    extra.attachments.some((att: any, i: number) => !skipRoleplayAttachment(att, i)) && (
      <div className={hasVnMediaTarget ? "contents" : "mt-1.5 flex flex-col items-center gap-2 px-3 pb-2"}>
        {extra.attachments.map((att: any, i: number) =>
          skipRoleplayAttachment(att, i) ? null : isVideoAttachment(att) && att.url ? (
            renderRoleplayImage(
              <ChatVideoAttachment
                key={att.videoId ?? att.url}
                src={att.url}
                prompt={att.prompt}
                onRemove={hasVnMediaTarget ? undefined : () => handleRemoveAttachment(i)}
                className={hasVnMediaTarget ? "pointer-events-auto" : undefined}
              />,
              i,
            )
          ) : att.type === "image" || att.type?.startsWith("image/") ? (
            renderRoleplayImage(renderRoleplayImageAttachment(att, i, hasVnMediaTarget), i)
          ) : (
            <div
              key={i}
              className="group/att flex max-w-full items-center gap-2 rounded-lg bg-foreground/10 px-2.5 py-1.5 text-xs text-foreground/70 ring-1 ring-foreground/10"
            >
              <ScrollText size="0.875rem" className="shrink-0 text-[var(--primary)]" />
              <span className="min-w-0 max-w-[16rem] truncate">{att.filename || att.name || "attachment"}</span>
              <button
                type="button"
                onClick={() => handleRemoveAttachment(i)}
                aria-label={localizeUi("ui.chat.chatmessage.removeFileFromMessage")}
                title={localizeUi("ui.chat.chatmessage.removeFromMessage")}
                className="rounded-full p-0.5 text-foreground/45 transition-colors hover:bg-foreground/10 hover:text-[var(--destructive)] sm:opacity-0 sm:group-hover/att:opacity-100"
              >
                <X size="0.75rem" />
              </button>
            </div>
          ),
        )}
      </div>
    );

  // One tap to hear the message, left of Regenerate; the voice menu keeps pause, restart, cache and volume.
  const speakAction = ttsEnabled ? (
    <ActionBtn
      icon={
        isLoadingThis ? (
          <Spinner size="md" />
        ) : isSpeakingThis ? (
          <VolumeX size={MESSAGE_ACTION_ICON_SIZE} />
        ) : (
          <Volume2 size={MESSAGE_ACTION_ICON_SIZE} />
        )
      }
      onClick={handleSpeak}
      title={
        !hasTTSContent
          ? localizeUi("ui.chat.chatmessage.noDialogueToSpeak")
          : isLoadingThis
            ? localizeUi("ui.panels.ttsconfigcard.loading")
            : isSpeakingThis
              ? localizeUi("ui.chat.chatmessage.stopSpeaking")
              : localizeUi("ui.chat.chatmessage.speak")
      }
      disabled={!hasTTSContent || clearingTTS || (ttsBusy && !isSpeakingThis)}
    />
  ) : null;

  // Pause, restart, clear and volume: in the voice menu beside Speak, and as rows of their own in the hold sheet,
  // which already lists Speak (m2 M8: the menu opened over the sheet, and the sheet named Speak twice).
  const roleplayVoiceItems = ttsEnabled ? (
    <>
      {isSpeakingThis && (ttsState === "playing" || ttsState === "paused") && (
        <>
          <ActionBtn
            icon={isPausedThis ? <Play size={MESSAGE_ACTION_ICON_SIZE} /> : <Pause size={MESSAGE_ACTION_ICON_SIZE} />}
            onClick={handlePauseResumeTTS}
            title={
              isPausedThis
                ? localizeUi("ui.chat.chatmessage.resumeSpeaking")
                : localizeUi("ui.chat.chatmessage.pauseSpeaking")
            }
          />
          <ActionBtn
            icon={<RotateCcw size={MESSAGE_ACTION_ICON_SIZE} />}
            onClick={handleRestartTTS}
            title={localizeUi("ui.chat.chatmessage.restartSpeaking")}
          />
        </>
      )}
      <ActionBtn
        icon={clearingTTS ? <Spinner size="md" /> : <Eraser size={MESSAGE_ACTION_ICON_SIZE} />}
        onClick={handleClearCachedVoice}
        title={localizeUi("ui.chat.chatmessage.clearCachedVoice")}
        disabled={!hasTTSContent || clearingTTS || (ttsBusy && !isSpeakingThis)}
      />
      <TTSLineVolumeSlider volume={ttsLineVolume} onVolumeChange={handleTTSLineVolumeChange} dark />
    </>
  ) : null;
  // Visual novel: the menu opens above the text box, not over the portrait and the first lines (m2 M7).
  const renderRoleplayTtsControls = (anchorRef?: React.RefObject<HTMLElement | null>) =>
    ttsEnabled && (
      <MessageAudioMenu align="right" dark anchorRef={anchorRef}>
        {speakAction}
        {roleplayVoiceItems}
      </MessageAudioMenu>
    );
  const roleplayTtsControls = renderRoleplayTtsControls();

  const canChangeSpeaker =
    !isStreaming && (message.role === "assistant" || isNarrator) && aiVisibilityCharacters.length > 1;
  const masksDialogNode = masksDialog && (
    <RoleplayMasksDialog
      key={masksDialog.focusIndex ?? "all"}
      message={message}
      extra={extra}
      isStreaming={!!isStreaming}
      cast={noteSharing}
      focusIndex={masksDialog.focusIndex}
      inline={!visualNovel && (overhaulActive || overhaulMobile)}
      onClose={() => setMasksDialog(null)}
    />
  );
  // The ⋯ menu (and the hold menu) lists every action that is not already its own button on the message:
  // `onMessage` names the ones showing there right now, so they are not repeated (2026-11-20).
  const rpActionsRowWithout = (onMessage: ReadonlySet<MessageButtonId>, inSheet = false) => (
    <div
      data-mari-part="actions"
      onClickCapture={() => {
        if (matchMedia("(pointer: coarse)").matches) setShowActions(true);
      }}
      className={cn(
        "mari-message-actions flex w-full min-w-0 flex-wrap items-center justify-between gap-1 px-1 opacity-0 transition-all [@media(pointer:fine)]:focus-within:opacity-100 group-hover:opacity-100 md:justify-start md:gap-x-2",
        (showActions || editing) && "opacity-100",
        showStreamingThinkingAction &&
          "opacity-100 [&>button:not([data-message-thinking-action])]:invisible [&>div]:invisible",
      )}
    >
      {onMessage.has("copy") ? null : (
        <ActionBtn
          icon={copied ? <Check size={MESSAGE_ACTION_ICON_SIZE} /> : <Copy size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={handleCopy}
          title={localizeUi("lorebook.editor.batch.copy")}
        />
      )}
      {/* Phones and tablets list it above Translate in the long-press menu. */}
      {onMessage.has("speak") ? null : speakAction}
      {inSheet ? roleplayVoiceItems : null}
      {onMessage.has("translate") ? null : (
        <ActionBtn
          icon={<Languages size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={() => translate(message.id, message.content, message.chatId)}
          title={
            translatedText
              ? localizeUi("ui.chat.chatmessage.hideTranslation")
              : localizeUi("ui.chat.chatmessage.translate")
          }
        />
      )}
      {onMessage.has("edit") ? null : (
        <ActionBtn
          icon={<Pencil size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={startEditing}
          title={localizeUi("ui.noodle.noodlepostcard.edit")}
        />
      )}
      {hasRewriteVersions && (
        <ActionBtn
          icon={switchingRewriteVersion ? <Spinner size="md" /> : <Shield size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={handleToggleProseGuardianVersion}
          title={
            showingProseGuardianOriginal
              ? localizeUi("ui.chat.chatmessage.showRewrittenVersion")
              : localizeUi("ui.chat.chatmessage.showOriginalBeforeRewrite")
          }
          className={showingProseGuardianOriginal ? MESSAGE_CHROME_ACTIVE_ICON_CLASS : undefined}
          disabled={switchingRewriteVersion}
        />
      )}
      {onMessage.has("regenerate") ? null : (
        <GuidedRegenerateActionBtn
          onClick={() => onRegenerate?.(message.id)}
          latest={!!isLastAssistantMessage && !isUser}
        />
      )}
      {onContinueMessage && !onMessage.has("continue") ? (
        <ActionBtn
          icon={<FastForward size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={onContinueMessage}
          title={localizeUi("ui.chat.chatmessage.continue")}
        />
      ) : null}
      {onMessage.has("marks") ? null : (
        <MessageMarksAction message={message} align={isUser ? "right" : "left"} noteSharing={noteSharing} />
      )}
      {onToggleConversationStart && (
        <ConversationStartAction
          messageId={message.id}
          sharedStart={isConversationStart}
          characterIds={conversationStartForCharacterIds}
          characters={aiVisibilityCharacters}
          onToggle={onToggleConversationStart}
          align={isUser ? "right" : "left"}
        />
      )}
      {canChangeSpeaker && (
        <ChangeSpeakerAction
          message={message}
          characters={aiVisibilityCharacters}
          narrator={{ shown: isMergedGroup || isNarrator }}
          align={isUser ? "right" : "left"}
        />
      )}
      {/* In every message, so the entry doesn't tell which ones hold a mask. */}
      {maskDisplay && (
        <ActionBtn
          icon={<VenetianMask size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={() => setMasksDialog({ focusIndex: null })}
          title={t("roleplay.commands.mask.label")}
        />
      )}
      {onToggleHiddenFromAI && !onMessage.has("hide") && (
        <HideFromAIAction
          messageId={message.id}
          hiddenFromAll={isHiddenFromAllAI}
          hiddenCharacterIds={hiddenFromAICharacterIds}
          characters={isRoleplay ? aiVisibilityCharacters : []}
          onToggle={onToggleHiddenFromAI}
          align={isUser ? "right" : "left"}
        />
      )}
      {isLastAssistantMessage && !isUser && (
        <ActionBtn
          icon={<Search size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={() => onPeekPrompt?.()}
          title={localizeUi("ui.chat.chatmessage.peekPrompt")}
        />
      )}
      {generationReplay && (
        <ActionBtn
          icon={<ScrollText size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={() => setShowGenerationReplay(true)}
          title={localizeUi("ui.chat.chatmessage.storedGuidance")}
        />
      )}
      {showThinkingAction && !onMessage.has("thinking") && (
        <ActionBtn
          icon={<Brain size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={openThinking}
          title={t(
            reasoningSummaryUnavailable ? "chat.message.thoughts.unavailable.view" : "chat.message.thoughts.view",
          )}
          thinkingAction
          buttonRef={thinkingButtonRef}
        />
      )}
      {onBranch && !onMessage.has("branch") && (
        <ActionBtn
          icon={<GitBranch size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={() => onBranch(message.id)}
          title={localizeUi("ui.chat.chatmessage.branchFromHere")}
        />
      )}
      {onCloneSceneFromHere && (
        <ActionBtn
          icon={<GitBranch size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={() => onCloneSceneFromHere(message.id)}
          title={localizeUi("ui.chat.chatmessage.cloneFromHere")}
          disabled={isCloneSceneFromHereDisabled}
        />
      )}
      {onMessage.has("delete") ? null : (
        <ActionBtn
          icon={<Trash2 size={MESSAGE_ACTION_ICON_SIZE} />}
          onClick={() => onDelete?.(message.id)}
          title={localizeUi("lorebook.editor.batch.delete")}
        />
      )}
      {inSheet ? null : roleplayTtsControls}
    </div>
  );
  // The hold menu's big buttons (Regenerate, Edit, Copy, Branch) are not repeated in its list either.
  const rpOnSheet = buttonsWhere({
    regenerate: !isUser && !!onRegenerate,
    edit: !!onEdit && !isStreaming,
    copy: true,
    branch: !!onBranch,
  });
  const vnAvatarCropStyle = expressionAvatarUrl ? {} : avatarCropStyle;

  if (visualNovel) {
    const vnPortrait = (
      <>
        {/* The voice button sits under the portrait, in the space the column leaves there, so it adds no row
              of its own under the text. */}
        <div className="flex shrink-0 flex-col items-center gap-1 self-start">
          <div
            data-mari-part="avatar"
            className="relative shrink-0 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--secondary)]"
            style={{ width: `min(${5 * vnPortraitScale}rem, 26vw)`, height: `min(${5 * vnPortraitScale}rem, 26vw)` }}
            onContextMenu={handleAvatarContextMenu}
          >
            {displayAvatarUrl ? (
              <button
                type="button"
                className="block h-full w-full cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]"
                onClick={() => openImageLightbox(displayAvatarUrl, undefined, message.characterId)}
                aria-label={localizeUi("ui.chat.chatmessage.openValue1Avatar", { value1: shownSpeakerName })}
              >
                <img
                  src={displayAvatarUrl}
                  alt={displayName}
                  className="h-full w-full object-cover"
                  style={vnAvatarCropStyle}
                />
              </button>
            ) : (
              <div
                className={cn(
                  "flex h-full items-center justify-center",
                  isUser ? "text-white" : "text-[var(--muted-foreground)]",
                )}
                aria-hidden="true"
                data-mari-part="avatar-placeholder"
                data-role={isUser ? "user" : "assistant"}
                style={personaAvatarPaint ? { background: personaAvatarPaint } : undefined}
              >
                {/* One avatar rule everywhere (audit C2): the name's initial, like the Chats list and Home. */}
                <span className="text-xl font-bold">{avatarInitial(displayName)}</span>
              </div>
            )}
          </div>
          {renderRoleplayTtsControls(vnDialogueRef)}
        </div>
      </>
    );
    const vnHeader = (
      <div
        className="mb-2 truncate text-sm font-semibold text-[var(--marinara-chat-chrome-highlight-text)]"
        data-mari-part="header"
      >
        {isMergedGroup ? (
          mergedNameElement
        ) : isNarrator ? (
          localizeUi("ui.chat.chatmessage.narrator")
        ) : (
          <span style={solidNameColorStyle(msgNameColor)}>
            <NameColorText color={msgNameColor}>{displayName}</NameColorText>
          </span>
        )}
      </div>
    );
    return (
      <>
        <div
          ref={vnDialogueRef}
          className={cn(
            "mari-roleplay-vn-dialogue min-w-0 p-3 sm:p-4",
            vnWrapPortrait ? "block" : "flex gap-3 sm:gap-4",
          )}
          data-vn-message-id={message.id}
          {...messageHookProps.attrs}
          data-vn="true"
          data-vn-wrap={vnWrapPortrait ? "" : undefined}
          style={messageHookProps.style}
          // Phones and tablets: hold the reply being read for its actions, as in the history (m3 H1).
          {...longPress}
          aria-label={
            "role" in longPress ? localizeUi("chat.message.focusLabel", { name: shownSpeakerName }) : undefined
          }
        >
          {vnWrapPortrait ? null : vnPortrait}
          <div className={vnWrapPortrait ? "min-w-0" : "min-w-0 flex-1"}>
            {vnWrapPortrait ? null : vnHeader}
            <div
              ref={vnTextRef}
              className={cn(
                "mari-message-content max-h-[min(30dvh,18rem)] data-[vn-wrap]:max-h-[min(42dvh,24rem)] overflow-y-auto overscroll-contain break-words pr-1",
                !isHtmlContent && "whitespace-pre-wrap",
              )}
              style={messageTextStyle}
              data-mari-part="vn-text"
              data-vn-wrap={vnWrapPortrait ? "" : undefined}
              data-more-below={vnMoreBelow || undefined}
              onScroll={updateVnMoreBelow}
              tabIndex={0}
              role="region"
              aria-label={localizeUi("chat.roleplayVn.currentParagraph")}
              aria-live={vnReadNewPage && !isStreaming ? "polite" : "off"}
            >
              {vnWrapPortrait && (
                <>
                  {/* Floated: the narration runs beside the portrait and then under it. */}
                  <div className="float-left mb-1 mr-3">{vnPortrait}</div>
                  {vnHeader}
                </>
              )}
              {isStreaming && streamingContent ? (
                streamingContent(renderStreamingText)
              ) : (
                <>
                  {diceRollResult && (
                    <DiceMessageContent diceRollResult={diceRollResult} createdAt={message.createdAt} />
                  )}
                  {diceReplacesContent ? null : showTranslationOnly ? renderedTranslationOnly : renderedContent}
                  {roleplayAttachments}
                  {roleplayCommandResults}
                  {renderedTranslation && !showTranslationOnly && (
                    <div className={cn(translationClassName, "mt-2 border-t border-[var(--border)] pt-2")}>
                      {renderedTranslation}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
        {overhaulMobile && mobileSheetOpen && (
          <OvMobileMessageSheet
            chatId={message.chatId}
            messageId={message.id}
            swipeIndex={message.activeSwipeIndex ?? 0}
            swipeCount={swipeCount}
            onSetSwipe={onSetActiveSwipe ? handleSetActiveSwipe : undefined}
            onCreateSwipe={canCreateNextSwipe ? () => onRegenerate?.(message.id) : undefined}
            copied={copied}
            onRegenerate={!isUser && onRegenerate ? () => onRegenerate(message.id) : undefined}
            // The box has no editor: the history opens on this message's editor.
            onEdit={
              onEdit && !isStreaming
                ? () =>
                    window.dispatchEvent(
                      new CustomEvent("marinara:start-edit-message", { detail: { messageId: message.id } }),
                    )
                : undefined
            }
            onCopy={handleCopy}
            onBranch={onBranch ? () => onBranch(message.id) : undefined}
            // The box has no room for thoughts opened inline; the history shows them.
            more={rpActionsRowWithout(new Set<MessageButtonId>([...rpOnSheet, "thinking"]), true)}
            onClose={closeMobileSheet}
          />
        )}
        {avatarContextMenuNode}
        {imageLightbox && (
          <ChatImageLightbox
            image={imageLightbox.image}
            alt={imageLightbox.alt}
            pinEnabled={imageLightbox.pinEnabled}
            downloadEnabled={imageLightbox.downloadEnabled}
            regenerate={imageLightbox.regenerate}
            onClose={closeImageLightbox}
            actions={imageLightboxActions}
          />
        )}
      </>
    );
  }

  if (personaDm) {
    const targetChatName = dmTargetChat?.name?.trim();
    const personaDmTitle = dmReply
      ? // A reply from the whole group already goes by the chat's name.
        textFromTitle(localizeUi, dmReply.characterName, dmReply.characterId === null ? null : dmTargetChat)
      : personaDm.private
        ? localizeUi("roleplay.linkedChat.youTextedPrivate", { name: personaDm.characterName })
        : personaDm.characterId === null
          ? localizeUi("roleplay.linkedChat.youTexted", { name: targetChatName || personaDm.characterName })
          : targetChatName
            ? localizeUi("roleplay.linkedChat.youTextedIn", { name: personaDm.characterName, chat: targetChatName })
            : localizeUi("roleplay.linkedChat.youTextedInLinked", { name: personaDm.characterName });
    return (
      <RoleplayDmContextCard
        kind={dmReply ? "texted-back" : "you-texted"}
        sourceChatName={null}
        title={personaDmTitle}
        icon={linkedChatAvatar(personaDm.characterId, personaDm.characterName, "mt-0.5 h-6 w-6")}
        openChatId={personaDm.chatId}
        text={readRoleplayPersonaDmText(message.content)}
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
  // What the linked Conversation passed on, in the Roleplay story where it happened (#10825), and the texts written in
  // a DM chat since the last turn (#11157).
  const chatTexts = isSystem && isRoleplay ? getRoleplayChatTexts(extra) : null;
  const storyInfluence = isSystem && isRoleplay ? getRoleplayStoryInfluence(extra) : null;
  const storyNote = chatTexts
    ? {
        kind: "chat-texts" as const,
        chatId: chatTexts.chatId,
        chatName: chatTexts.chatName,
        characterId: chatTexts.characterId,
        characterName: chatTexts.characterName,
        title: chatTexts.characterName
          ? localizeUi(chatTexts.private ? "roleplay.linkedChat.textsWithPrivate" : "roleplay.linkedChat.textsWith", {
              name: chatTexts.characterName,
            })
          : chatTexts.chatName
            ? localizeUi("roleplay.linkedChat.textsIn", { name: chatTexts.chatName })
            : localizeUi("roleplay.linkedChat.textsInLinkedChat"),
        text: readRoleplayChatTexts(message.content),
      }
    : storyInfluence
      ? {
          kind: "from-texts" as const,
          chatId: storyInfluence.sourceChatId,
          chatName: storyInfluence.sourceChatName,
          characterId: storyInfluence.characterId,
          characterName: storyInfluence.characterName,
          title: storyInfluence.characterName
            ? localizeUi("roleplay.linkedChat.fromTextsWith", { name: storyInfluence.characterName })
            : storyInfluence.sourceChatName
              ? localizeUi("roleplay.linkedChat.fromChat", { name: storyInfluence.sourceChatName })
              : localizeUi("roleplay.linkedChat.fromLinkedChat"),
          text: message.content,
        }
      : null;
  if (storyNote) {
    return (
      <RoleplayDmContextCard
        kind={storyNote.kind}
        sourceChatName={storyNote.chatName}
        title={storyNote.title}
        icon={linkedChatAvatar(storyNote.characterId, storyNote.characterName ?? "", "mt-0.5 h-6 w-6")}
        openChatId={storyNote.chatId}
        text={storyNote.text}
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

  // System messages (shared across modes)
  if (isSystem) {
    return (
      <SystemMessage
        message={message}
        messageRef={msgRef}
        editing={editing}
        copied={copied}
        showActions={showActions}
        multiSelectMode={multiSelectMode}
        isSelected={isSelected}
        hiddenFromAI={isHiddenFromAI}
        fontSize={chatFontSize}
        onClick={handleMobileTap}
        onCopy={handleCopy}
        onEdit={onEdit ? startEditing : undefined}
        onBranch={onBranch ? () => onBranch(message.id) : undefined}
        onToggleHiddenFromAI={onToggleHiddenFromAI ? () => onToggleHiddenFromAI(message.id, isHiddenFromAI) : undefined}
        onDelete={onDelete ? () => onDelete(message.id) : undefined}
      >
        {editing ? (
          <EditTextarea
            messageId={message.id}
            speakerName={shownSpeakerName}
            initialContent={message.content}
            fontSize={chatFontSize}
            quoteFormat={quoteFormat}
            saving={editSavePending}
            onSave={handleSaveEdit}
            onCancel={handleCancelEdit}
          />
        ) : (
          <RoleplayMessagePreview content={displayContent} />
        )}
      </SystemMessage>
    );
  }

  // Roleplay Mode — immersive narrative
  if (isRoleplay) {
    if (isNarrator) {
      return (
        <>
          <div
            ref={msgRef}
            className={cn(
              "mari-message mari-message-narrator rpg-narrator-msg group mb-4 px-2",
              multiSelectMode && isSelected && cn("rounded-lg", MESSAGE_SELECTION_SURFACE_CLASS),
            )}
            data-message-id={message.id}
            {...messageHookProps.attrs}
            style={messageHookProps.style}
            aria-busy={isStreaming || undefined}
            data-card-css={message.characterId ?? undefined}
            onClick={handleMobileTap}
            onDoubleClick={handleRoleplayDoubleClick}
            onContextMenu={handleMessageContextMenu}
            // New layout on touch: hold the narration for its actions, like every other message.
            {...longPress}
            role="article"
            aria-label={localizeUi("chat.message.focusLabel", { name: localizeUi("ui.chat.chatmessage.narrator") })}
          >
            <span role="heading" aria-level={2} className="sr-only">
              {localizeUi("ui.chat.chatmessage.narrator")}
            </span>
            <div className="flex gap-3">
              {multiSelectMode && (
                <div className="flex flex-shrink-0 items-start pt-2">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    aria-label={
                      isSelected
                        ? localizeUi("ui.chat.chatmessage.deselectMessage")
                        : localizeUi("ui.chat.chatmessage.selectMessage")
                    }
                    className={cn(
                      MESSAGE_SELECTION_CHECKBOX_CLASS,
                      "flex items-center justify-center",
                      isSelected && MESSAGE_SELECTION_CHECKBOX_SELECTED_CLASS,
                    )}
                  >
                    {isSelected && (
                      <span className="text-xs font-bold text-[var(--marinara-chat-chrome-panel-bg)]">✓</span>
                    )}
                  </button>
                </div>
              )}
              <div
                data-context-menu-message-target
                className="mari-message-bubble mari-chat-style-surface relative flex-1 rounded-xl border border-amber-500/10 bg-black/40 px-5 py-4"
              >
                {/* Delete button. Hidden, it takes no taps (it sat invisible in the corner on touch). The new layout
                    on touch has no corner button: Delete is in the hold sheet. */}
                {!multiSelectMode && onDelete && !overhaulMobile && (
                  <button
                    type="button"
                    onClick={() => onDelete(message.id)}
                    aria-label={localizeUi("chat.delete.dialog.title")}
                    className={cn(
                      "absolute right-2 top-2 rounded-md p-1 text-white/20 opacity-0 transition-all hover:bg-foreground/10 hover:text-foreground/70 group-hover:opacity-100",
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
                            aria-label={localizeUi("chat.delete.dialog.title")}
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
                <div className="mb-1 flex items-center gap-2 text-[0.625rem] font-semibold uppercase tracking-widest text-amber-400/70">
                  <span className="h-px flex-1 bg-amber-400/20" />
                  {hiddenFromAIHeader}
                  {localizeUi("ui.chat.chatmessage.narrator")}
                  <span className="h-px flex-1 bg-amber-400/20" />
                </div>
                {isHiddenCollapsed ? (
                  <HiddenFromAIMessageSummary
                    roleplay
                    onExpand={() => setManuallyExpandedHidden(true)}
                    recipientAvatars={hiddenFromAIRecipientAvatars}
                    statusLabel={hiddenFromAIStatusLabel}
                  />
                ) : (
                  <div
                    className={cn("mari-message-content break-words italic", !isHtmlContent && "whitespace-pre-wrap")}
                    style={messageTextStyle}
                  >
                    {diceRollResult ? (
                      <DiceMessageContent diceRollResult={diceRollResult} createdAt={message.createdAt} />
                    ) : null}
                    {diceReplacesContent ? null : showTranslationOnly ? renderedTranslationOnly : renderedContent}
                  </div>
                )}
              </div>
            </div>
            {!editing && (storyboard || storyboardGenerating) ? (
              <div data-context-menu-message-target className="mx-auto mt-2 w-full max-w-3xl">
                <RoleplayStoryboardMessageMedia
                  storyboard={storyboard ?? null}
                  generating={storyboardGenerating}
                  onOpenImage={openStoryboardImageLightbox}
                />
              </div>
            ) : null}
            <MessageTemplateSlot hook={messageHookProps.input} createdAt={message.createdAt} />
          </div>
          {masksDialogNode}
          {imageLightbox && (
            <ChatImageLightbox
              image={imageLightbox.image}
              alt={imageLightbox.alt}
              pinEnabled={imageLightbox.pinEnabled}
              downloadEnabled={imageLightbox.downloadEnabled}
              regenerate={imageLightbox.regenerate}
              onClose={closeImageLightbox}
              actions={imageLightboxActions}
            />
          )}
        </>
      );
    }

    const rpActionsRow = rpActionsRowWithout(NOTHING_ON_MESSAGE);

    // Window-title themes (e.g. Petal OS) name the speaker in the title bar, so the phone mini
    // picture rides there too: before a character's name, after yours.
    const titleMiniAvatar =
      isMergedGroup || overhaulActive ? undefined : (
        <MiniAvatar url={displayAvatarUrl} name={displayName} isUser={isUser} cropStyle={compactAvatarCropStyle} />
      );
    const rpNameMeta = (
      <>
        {hiddenFromAIHeader}
        <span
          // QC Nov 22 AX4: the speaker's name is a heading, so screen readers jump message to message (H).
          role="heading"
          aria-level={2}
          className={cn(
            "mari-message-name text-[0.75rem] font-bold tracking-tight",
            !msgNameColor && !isMergedGroup && (isUser ? "text-neutral-300" : "rpg-char-name"),
          )}
          style={!isMergedGroup ? solidNameColorStyle(msgNameColor) : undefined}
        >
          {isMergedGroup ? mergedNameElement : <NameColorText color={msgNameColor}>{displayName}</NameColorText>}
        </span>
        <span
          className="text-[0.625rem] text-[var(--muted-foreground)]"
          data-mari-part="time"
          title={formatMessageTimeTitle(message.createdAt)}
        >
          {formatMessageTime(message.createdAt, { withDate: showTimestampDates })}
        </span>
        {isGrouped ? null : ovThinkingButton}
        {genLabel && (
          <span
            className="text-[0.5625rem] text-[var(--muted-foreground)]/80 italic truncate max-w-[15.625rem]"
            title={genLabel}
          >
            {genLabel}
          </span>
        )}
        {fallbackMarker}
        {(showRoleplayAvatarPanel || hideRoleplayAvatars) &&
          (showActions || showMessageNumbers) &&
          messageIndex != null && (
            <span className="text-[0.5625rem] font-medium text-[var(--marinara-chat-chrome-text)] select-none">
              #{messageIndex}
            </span>
          )}
      </>
    );
    // The new layout's Speak: the footer's own button style, left of Regenerate.
    const ovSpeakButton = (
      <button
        type="button"
        className={cn("ov-rpf__btn", isSpeakingThis && "is-on")}
        title={
          !hasTTSContent
            ? localizeUi("ui.chat.chatmessage.noDialogueToSpeak")
            : isLoadingThis
              ? localizeUi("ui.panels.ttsconfigcard.loading")
              : isSpeakingThis
                ? localizeUi("ui.chat.chatmessage.stopSpeaking")
                : localizeUi("ui.chat.chatmessage.speak")
        }
        aria-label={
          isSpeakingThis ? localizeUi("ui.chat.chatmessage.stopSpeaking") : localizeUi("ui.chat.chatmessage.speak")
        }
        aria-pressed={isSpeakingThis}
        disabled={!hasTTSContent || clearingTTS || (ttsBusy && !isSpeakingThis)}
        onClick={handleSpeak}
      >
        {isLoadingThis ? (
          <Loader2 size={14} className="animate-spin" />
        ) : isSpeakingThis ? (
          <VolumeX size={14} />
        ) : (
          <Volume2 size={14} />
        )}
      </button>
    );
    // Picked extra buttons for the bars (the same buttons the ⋯ menu lists).
    const rpShows = (id: (typeof rpShownButtons)[number]) => rpShownButtons.includes(id);
    const rpToolsExtra =
      rpShows("marks") || (rpShows("hide") && onToggleHiddenFromAI) || (rpShows("delete") && onDelete) ? (
        <>
          {rpShows("marks") ? (
            <MessageMarksAction
              message={message}
              align="right"
              noteSharing={noteSharing}
              stopPropagation
              className="ov-rpf__btn"
            />
          ) : null}
          {rpShows("hide") && onToggleHiddenFromAI ? (
            <HideFromAIAction
              messageId={message.id}
              hiddenFromAll={isHiddenFromAllAI}
              hiddenCharacterIds={hiddenFromAICharacterIds}
              characters={isRoleplay ? aiVisibilityCharacters : []}
              onToggle={onToggleHiddenFromAI}
              align="right"
              className="ov-rpf__btn"
            />
          ) : null}
          {rpShows("delete") && onDelete ? (
            <ActionBtn
              className="ov-rpf__btn"
              icon={<Trash2 size={MESSAGE_ACTION_ICON_SIZE} />}
              onClick={() => onDelete(message.id)}
              title={localizeUi("lorebook.editor.batch.delete")}
            />
          ) : null}
        </>
      ) : null;
    const rpContinueOnBar = !!onContinueMessage && rpShows("continue");
    const rpGenerateExtra =
      rpShows("translate") || rpContinueOnBar ? (
        <>
          {rpShows("translate") ? (
            <ActionBtn
              className="ov-rpf__btn"
              icon={<Languages size={MESSAGE_ACTION_ICON_SIZE} />}
              onClick={() => translate(message.id, message.content, message.chatId)}
              title={
                translatedText
                  ? localizeUi("ui.chat.chatmessage.hideTranslation")
                  : localizeUi("ui.chat.chatmessage.translate")
              }
            />
          ) : null}
          {/* Beside Regenerate: both ask the AI for more of this reply. */}
          {rpContinueOnBar ? (
            <ActionBtn
              className="ov-rpf__btn"
              icon={<FastForward size={MESSAGE_ACTION_ICON_SIZE} />}
              onClick={onContinueMessage}
              title={localizeUi("ui.chat.chatmessage.continue")}
            />
          ) : null}
        </>
      ) : null;
    // What the bars on this message show, so ⋯ leaves it out (the bottom bar stays up while ⋯ is open).
    const rpOnBars = buttonsWhere({
      edit: rpShows("edit"),
      copy: rpShows("copy"),
      branch: !!onBranch && rpShows("branch"),
      marks: rpShows("marks"),
      hide: !!onToggleHiddenFromAI && rpShows("hide"),
      delete: !!onDelete && rpShows("delete"),
      speak: !isUser && ttsEnabled && rpShows("speak"),
      translate: rpShows("translate"),
      regenerate: !isUser && !!onRegenerate && rpShows("regenerate"),
      continue: rpContinueOnBar,
      // The "Thought for Ns" toggle by the name (picked, or opened once from ⋯).
      thinking: ovThinkingShown && !isGrouped,
    });
    // Every button picked: ⋯ would open an empty menu, so it goes too.
    const rpToolsId = `mari-rp-tools-${message.id}`;
    // A follow-up from the same speaker shows no name; screen readers still get one heading per message.
    const rpGroupedHeading = isGrouped ? (
      <span role="heading" aria-level={2} className="sr-only">
        {shownSpeakerName}
      </span>
    ) : null;
    const rpMenuEmpty =
      !onToggleConversationStart &&
      !canChangeSpeaker &&
      !maskDisplay &&
      !(isLastAssistantMessage && !isUser) &&
      !generationReplay &&
      !hasRewriteVersions &&
      !onCloneSceneFromHere &&
      !ttsEnabled &&
      (["copy", "translate", "edit", "regenerate", "marks", "delete"] as const).every((id) => rpOnBars.has(id)) &&
      (!onToggleHiddenFromAI || rpOnBars.has("hide")) &&
      (!showThinkingAction || rpOnBars.has("thinking")) &&
      (!onBranch || rpOnBars.has("branch")) &&
      (!onContinueMessage || rpOnBars.has("continue"));
    // Touch screens get no hover bars in either layout (a tablet held sideways included): the newest reply has the
    // touch bar with Regenerate, swipes and ⋯, and a hold opens the same sheet on any message (QC p2-06, p4-09).
    const rpActions = (part: "tools" | "generate") =>
      overhaulActive && !editing && !overhaulMobile ? (
        <OvRpMessageFooter
          id={part === "tools" ? rpToolsId : undefined}
          contextMenu={part === "generate" ? null : messageContextMenu.menu}
          onCloseContextMenu={messageContextMenu.close}
          part={part}
          placement={part === "generate" ? "below" : "footer"}
          shown={rpShownButtons}
          toolsExtra={rpToolsExtra}
          generateExtra={rpGenerateExtra}
          chatId={message.chatId}
          messageId={message.id}
          who={`${shownSpeakerName}, ${formatMessageTime(message.createdAt, { withDate: showTimestampDates })}`}
          pinned={Boolean(isLastAssistantMessage && !isUser)}
          swipeIndex={message.activeSwipeIndex ?? 0}
          // While the greeting is being chosen, the greeting row under it holds the arrows.
          swipeCount={choosingGreeting ? 1 : swipeCount}
          onSetSwipe={handleSetActiveSwipe}
          onCreateSwipe={canCreateNextSwipe && !choosingGreeting ? () => onRegenerate?.(message.id) : undefined}
          copied={copied}
          onRegenerate={!isUser && onRegenerate ? () => onRegenerate(message.id) : undefined}
          onEdit={startEditing}
          onCopy={handleCopy}
          onBranch={onBranch ? () => onBranch(message.id) : undefined}
          more={rpMenuEmpty ? null : rpActionsRowWithout(rpOnBars)}
          speak={!isUser && ttsEnabled && rpShows("speak") ? ovSpeakButton : undefined}
          marksPanel={({ back, done }) => (
            <OvMessageMarksPanel message={message} noteSharing={noteSharing} onBack={back} onDone={done} />
          )}
          chooserPanel={(kind, done) =>
            kind === "hide" && onToggleHiddenFromAI ? (
              <HideFromAIChooser
                messageId={message.id}
                hiddenFromAll={isHiddenFromAllAI}
                hiddenCharacterIds={hiddenFromAICharacterIds}
                characters={aiVisibilityCharacters}
                onToggle={onToggleHiddenFromAI}
              />
            ) : kind === "start" && onToggleConversationStart ? (
              <ConversationStartChooser
                messageId={message.id}
                sharedStart={isConversationStart}
                characterIds={conversationStartForCharacterIds}
                characters={aiVisibilityCharacters}
                onToggle={onToggleConversationStart}
              />
            ) : kind === "speaker" && canChangeSpeaker ? (
              <ChangeSpeakerChooser
                message={message}
                characters={aiVisibilityCharacters}
                narrator={{ shown: isMergedGroup || isNarrator }}
                onDone={done}
              />
            ) : null
          }
        />
      ) : null;
    const rpGenerateActions = rpActions("generate");
    const roleplayStoryboardMedia =
      !editing && !isUser && (storyboard || storyboardGenerating) ? (
        <RoleplayStoryboardMessageMedia
          storyboard={storyboard ?? null}
          generating={storyboardGenerating}
          onOpenImage={openStoryboardImageLightbox}
        />
      ) : null;
    const rpMediaAfterText =
      (overhaulActive || overhaulMobile) && Boolean(roleplayAttachments || roleplayStoryboardMedia);
    const touchReplyBar =
      overhaulMobile && isLastAssistantMessage && !isUser && !editing ? (
        <TouchReplyBar
          index={message.activeSwipeIndex ?? 0}
          count={swipeCount}
          showSwipes={!choosingGreeting && (swipeCount > 1 || alwaysDisplaySwipeMenu)}
          busy={isStreaming}
          onSetSwipe={handleSetActiveSwipe}
          onCreateSwipe={canCreateNextSwipe ? () => onRegenerate?.(message.id) : undefined}
          onRegenerate={onRegenerate ? () => onRegenerate(message.id) : undefined}
          onMore={openMobileSheet}
          who={`${shownSpeakerName}, ${formatMessageTime(message.createdAt, { withDate: showTimestampDates })}`}
        />
      ) : null;
    // QC Nov 22 AX4: the header tools sit beside the name on screen, but a screen reader reads them after the
    // text (name, time, text, then Edit/Copy/…), through aria-owns on a marker after the content. Tab order and
    // the look are unchanged.
    const rpToolsAfterText =
      overhaulActive && !editing && !overhaulMobile ? (
        <div aria-owns={rpToolsId} data-mari-a11y-tools-after="" />
      ) : null;
    /** New layout: name, time and the message tools inside the bubble, above a divider line. */
    const ovRpHead = overhaulActive ? (
      isGrouped ? (
        overhaulMobile ? null : (
          // How many buttons the floating bar holds: the text's first line keeps that much room on the right, so
          // the bar never covers the end of a one-line message (QC p5-06).
          <div
            className="ov-rpmsg__tools-float"
            data-buttons={
              editing
                ? undefined
                : [
                    rpShows("edit"),
                    rpShows("copy"),
                    !!onBranch && rpShows("branch"),
                    rpShows("marks"),
                    !!onToggleHiddenFromAI && rpShows("hide"),
                    !!onDelete && rpShows("delete"),
                    !rpMenuEmpty,
                  ].filter(Boolean).length
            }
          >
            {rpActions("tools")}
          </div>
        )
      ) : (
        <div className="ov-rpmsg__head" data-mari-part="header" data-placement="inside">
          {rpNameMeta}
          <span className="ov-rpmsg__grow" />
          {/* Touch screens: the tools live in the long-press menu. */}
          {overhaulMobile ? null : rpActions("tools")}
        </div>
      )
    ) : null;
    return (
      <>
        <div
          ref={msgRef}
          className={cn(
            "mari-message mari-roleplay-message-row group mb-4 flex justify-center gap-3 px-2",
            isUser ? "mari-message-user flex-row-reverse" : "mari-message-assistant",
            useCompactRectangleAvatar && "mari-roleplay-message-row--rect-avatar",
            (hideRoleplayAvatars || showRoleplayAvatarPanel) && "mari-roleplay-message-row--wide",
            isRoleplay && roleplayStretchMessages && "mari-roleplay-message-row--stretch",
            multiSelectMode && isSelected && cn("rounded-lg", MESSAGE_SELECTION_SURFACE_CLASS),
          )}
          data-message-id={message.id}
          {...messageHookProps.attrs}
          aria-busy={isStreaming || undefined}
          data-card-css={message.characterId ?? undefined}
          onClick={handleMobileTap}
          onDoubleClick={handleRoleplayDoubleClick}
          onContextMenu={handleMessageContextMenu}
          style={{ ...roleplayAvatarScaleStyle, ...messageHookProps.style }}
          {...longPress}
          role="article"
          aria-label={localizeUi("chat.message.focusLabel", { name: shownSpeakerName })}
        >
          {multiSelectMode && (
            <div className="mari-roleplay-selection-toggle flex items-start pt-2 flex-shrink-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={isSelected}
                aria-label={
                  isSelected
                    ? localizeUi("ui.chat.chatmessage.deselectMessage")
                    : localizeUi("ui.chat.chatmessage.selectMessage")
                }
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
          {/* Avatar Column */}
          {showCompactRoleplayAvatar && (
            <div
              data-mari-part="avatar"
              className={cn(
                "mari-message-avatar flex flex-col items-center flex-shrink-0 pt-1",
                roleplayAvatarsScrollable && "mari-scrollable-roleplay-avatar",
              )}
              onContextMenu={handleAvatarContextMenu}
            >
              {isMergedGroup && mergedAvatars.length > 0 ? (
                <button
                  type="button"
                  className={cn(
                    "rpg-avatar-glow relative cursor-pointer overflow-hidden ring-2 ring-white/10",
                    compactAvatarFrameClass,
                    !cycleMergedNarratorAvatars && "flex",
                  )}
                  onClick={() => {
                    const visible = mergedAvatars[cycleIndexRef.current];
                    if (visible) openImageLightbox(visible.url, undefined, visible.id);
                  }}
                  aria-label={localizeUi("ui.chat.chatmessage.openValue1Avatar", { value1: shownSpeakerName })}
                >
                  {mergedAvatars.map((avatar, i) => (
                    <img
                      key={avatar.url}
                      ref={mergedLayerRef("portrait", i)}
                      src={avatar.url}
                      alt={avatar.name || localizeUi("ui.chat.chatmessage.narrator")}
                      loading="lazy"
                      decoding="async"
                      className={cn(
                        "h-full object-cover transition-opacity duration-700",
                        cycleMergedNarratorAvatars ? "absolute inset-0 w-full" : "relative w-0 min-w-0 flex-1",
                      )}
                      style={compactMergedAvatarCropStyle(avatar)}
                    />
                  ))}
                  {mergedAvatarBorders}
                </button>
              ) : displayAvatarUrl ? (
                <div className={cn(!isUser && "rpg-avatar-glow")}>
                  <button
                    type="button"
                    className={cn(
                      "relative cursor-pointer overflow-hidden ring-2 ring-white/10",
                      compactAvatarFrameClass,
                    )}
                    onClick={() => openImageLightbox(displayAvatarUrl, undefined, message.characterId)}
                    aria-label={localizeUi("ui.chat.chatmessage.openValue1Avatar", { value1: shownSpeakerName })}
                  >
                    <img
                      src={displayAvatarUrl}
                      alt={displayName}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                      style={compactAvatarCropStyle}
                    />
                  </button>
                </div>
              ) : (
                <div
                  data-mari-part="avatar-placeholder"
                  data-role={isUser ? "user" : "assistant"}
                  className={cn(
                    "flex items-center justify-center ring-2 shadow-lg",
                    compactAvatarFrameClass,
                    isUser
                      ? "ring-white/15"
                      : "mari-chrome-accent-tile mari-accent-animated ring-[var(--marinara-chat-chrome-button-border-active)]",
                  )}
                  style={personaAvatarPaint ? { background: personaAvatarPaint } : undefined}
                >
                  <span
                    aria-hidden="true"
                    className={cn("font-bold leading-none", isUser ? "text-white" : "text-current")}
                    style={{ fontSize: `calc(${compactAvatarIconSize} * 0.8)` }}
                  >
                    {avatarInitial(displayName)}
                  </span>
                </div>
              )}
              {(showActions || showMessageNumbers) && messageIndex != null && (
                <span className="mt-1 text-[0.5625rem] font-medium text-[var(--marinara-chat-chrome-text)] select-none">
                  #{messageIndex}
                </span>
              )}
            </div>
          )}

          {/* Spacer if grouped (no avatar) */}
          {isGrouped && !hideRoleplayAvatars && (
            <div className={cn("mari-roleplay-avatar-spacer flex-shrink-0", compactAvatarSpacerClass)} />
          )}

          <div
            className={cn(
              "mari-message-body mari-roleplay-message-body flex min-w-0 flex-col gap-0.5",
              overhaulActive && "ov-rpmsg relative",
              overhaulActive && isGrouped && "is-grouped",
              choosingGreeting && "w-full max-sm:!max-w-full",
              isUser && "items-end",
              editing && "mari-roleplay-message-body--editing",
            )}
          >
            {/* Name + time (only if not grouped). The new layout puts them inside the bubble instead. */}
            {!isGrouped && !overhaulActive && (
              <div
                className={cn("flex items-baseline gap-2 px-1", isUser && "flex-row-reverse")}
                data-mari-part="header"
                data-placement="outside"
              >
                {/* Phones (Mini profile pictures): first in the DOM, so it leads a character's
                    name and, through flex-row-reverse, trails yours. */}
                {isMergedGroup ? (
                  // One narrator speaks for the whole group: a steady picture rather than none at all (a member's
                  // face here would change from message to message; Nov 30 panel p5-22). The same open book as
                  // the large narrator avatar, not an "N" (QC p7-15).
                  <MiniAvatar
                    url={NARRATOR_TILE_URL}
                    name={localizeUi("ui.chat.chatmessage.narrator")}
                    isUser={false}
                  />
                ) : (
                  <MiniAvatar
                    url={displayAvatarUrl}
                    name={displayName}
                    isUser={isUser}
                    cropStyle={compactAvatarCropStyle}
                    onOpen={
                      displayAvatarUrl
                        ? () => openImageLightbox(displayAvatarUrl, undefined, message.characterId)
                        : undefined
                    }
                    label={localizeUi("ui.chat.chatmessage.openValue1Avatar", { value1: shownSpeakerName })}
                  />
                )}
                {rpNameMeta}
              </div>
            )}

            <ConversationStartMarkers
              memoryStartCharacterIds={memoryStartCharacterIds}
              sharedStart={isConversationStart}
              characterIds={conversationStartForCharacterIds}
              characters={aiVisibilityCharacters}
              panel
            />

            <div
              data-mari-part="bubble"
              data-context-menu-message-target
              data-roleplay-bubble-transparent={roleplayBubbleBg === "transparent" ? "true" : undefined}
              className={cn(
                "mari-message-bubble mari-rp-bubble mari-chat-style-surface relative overflow-hidden rounded-2xl shadow-lg shadow-black/20",
                roleplayAvatarsScrollable && showRoleplayAvatarPanel && "mari-rp-bubble--scrollable-avatar-panel",
                fadedRoleplayAvatarPanel && "mari-rp-bubble--faded",
                isUser && "mari-rp-bubble--user",
                isUser
                  ? "rounded-tr-sm text-neutral-100 ring-1 ring-white/10"
                  : "rounded-tl-sm text-white/90 ring-1 ring-white/8",
                isGrouped && (isUser ? "rounded-tr-2xl" : "rounded-tl-2xl"),
                isStreaming && "rpg-streaming",
                (isConversationStart || conversationStartForCharacterIds.length > 0) && MESSAGE_CHROME_RING_CLASS,
                isHiddenFromAI && cn(MESSAGE_CHROME_RING_CLASS, "saturate-75"),
                editing && "w-full",
              )}
              style={
                {
                  ...bubbleTextStyle,
                  // Pass the per-character/default color as a var rather than
                  // an inline `background` so card CSS can override the bubble
                  // (inline styles beat every selector). Applied by `.mari-rp-bubble`.
                  "--mari-rp-bubble-bg": roleplayBubbleBg,
                  "--mari-rp-bubble-opacity": chatFontOpacity / 100,
                } as React.CSSProperties
              }
            >
              {showRoleplayAvatarPanel ? (
                <div className={cn("flex min-h-full items-stretch", isUser && "flex-row-reverse")}>
                  <div
                    className={cn(
                      "mari-roleplay-avatar-panel-rail relative flex w-[calc(5.5rem*var(--roleplay-avatar-scale))] shrink-0 items-start self-stretch overflow-hidden md:w-[calc(6rem*var(--roleplay-avatar-scale))]",
                      isUser ? "border-l border-white/8" : "border-r border-white/8",
                      isUser
                        ? "bg-gradient-to-b from-neutral-500/18 via-neutral-600/10 to-transparent"
                        : "mari-chrome-accent-rail mari-accent-animated",
                    )}
                    onContextMenu={handleAvatarContextMenu}
                  >
                    <div
                      className={cn(
                        "rpg-avatar-panel-stack h-[calc(11rem*var(--roleplay-avatar-scale))] w-full overflow-hidden",
                        roleplayAvatarsScrollable ? "mari-scrollable-roleplay-avatar" : "absolute left-0 top-0",
                      )}
                    >
                      {isMergedGroup && mergedAvatars.length > 0 ? (
                        <button
                          type="button"
                          className={cn(
                            "rpg-avatar-panel-media rpg-avatar-panel absolute inset-0 h-full w-full cursor-zoom-in overflow-hidden",
                            cycleMergedNarratorAvatars ? "block" : "flex",
                          )}
                          onClick={() => {
                            const visible = mergedAvatars[cycleIndexRef.current];
                            if (visible) openImageLightbox(visible.url, undefined, visible.id);
                          }}
                          aria-label={localizeUi("ui.chat.chatmessage.openValue1Avatar", { value1: shownSpeakerName })}
                        >
                          {mergedAvatars.map((avatar, i) => (
                            <img
                              key={avatar.id}
                              ref={mergedLayerRef("portrait", i)}
                              src={avatar.url}
                              alt={avatar.name || localizeUi("ui.chat.chatmessage.narrator")}
                              loading="lazy"
                              decoding="async"
                              className={cn(
                                "h-full object-cover object-top transition-opacity duration-700",
                                cycleMergedNarratorAvatars ? "absolute inset-0 w-full" : "relative w-0 min-w-0 flex-1",
                              )}
                              style={panelMergedAvatarCropStyle(avatar)}
                            />
                          ))}
                          {mergedAvatarBorders}
                        </button>
                      ) : displayAvatarUrl ? (
                        <button
                          type="button"
                          className={cn(
                            "rpg-avatar-panel-media absolute inset-0 block h-full w-full cursor-zoom-in overflow-hidden",
                            !isUser && "rpg-avatar-panel",
                          )}
                          onClick={() => openImageLightbox(displayAvatarUrl, undefined, message.characterId)}
                          aria-label={localizeUi("ui.chat.chatmessage.openValue1Avatar", { value1: shownSpeakerName })}
                        >
                          <img
                            src={displayAvatarUrl}
                            alt={displayName}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover object-top"
                            style={panelAvatarCropStyle}
                          />
                        </button>
                      ) : (
                        <div
                          data-mari-part="avatar-placeholder"
                          data-role={isUser ? "user" : "assistant"}
                          className={cn(
                            "flex h-full w-full items-start justify-center pt-4",
                            !isUser && "mari-chrome-accent-rail-strong mari-accent-animated",
                          )}
                          style={personaAvatarPaint ? personaRailPaint(personaAvatarPaint) : undefined}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              "text-lg font-bold leading-none",
                              isUser ? "text-white" : "text-[var(--primary-foreground)]",
                            )}
                          >
                            {avatarInitial(displayName)}
                          </span>
                        </div>
                      )}
                      {roleplayAvatarPanelTail}
                      <div
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%]"
                        style={{
                          background: `linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, ${roleplayBubbleBg} 100%)`,
                          opacity: 0.92,
                          maskImage:
                            "linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.12) 22%, rgba(0, 0, 0, 0.66) 72%, rgba(0, 0, 0, 1) 100%)",
                          WebkitMaskImage:
                            "linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0.12) 22%, rgba(0, 0, 0, 0.66) 72%, rgba(0, 0, 0, 1) 100%)",
                        }}
                      />
                      <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                          background: `linear-gradient(to bottom, rgba(0, 0, 0, 0) 0%, rgba(0, 0, 0, 0) 74%, ${roleplayBubbleBg} 90%, ${roleplayBubbleBg} 100%)`,
                        }}
                      />
                    </div>
                  </div>
                  {roleplayBubbleContent && (
                    <div className="min-w-0 flex-1 px-3 py-3">
                      <WindowTitle
                        title={displayName}
                        where="message"
                        before={isUser ? undefined : titleMiniAvatar}
                        after={isUser ? titleMiniAvatar : undefined}
                      />
                      {ovRpHead}
                      {rpGroupedHeading}
                      {greetingHeading}
                      {roleplayBubbleContent}
                      {rpToolsAfterText}
                    </div>
                  )}
                </div>
              ) : roleplayBubbleContent ? (
                <div className="px-4 py-3">
                  <WindowTitle
                    title={displayName}
                    where="message"
                    before={isUser ? undefined : titleMiniAvatar}
                    after={isUser ? titleMiniAvatar : undefined}
                  />
                  {ovRpHead}
                  {rpGroupedHeading}
                  {greetingHeading}
                  {roleplayBubbleContent}
                  {rpToolsAfterText}
                </div>
              ) : null}
              {overhaulMobile && mobileSheetOpen && !editing && (
                <OvMobileMessageSheet
                  chatId={message.chatId}
                  messageId={message.id}
                  swipeIndex={message.activeSwipeIndex ?? 0}
                  swipeCount={swipeCount}
                  onSetSwipe={handleSetActiveSwipe}
                  onCreateSwipe={canCreateNextSwipe ? () => onRegenerate?.(message.id) : undefined}
                  copied={copied}
                  onRegenerate={!isUser && onRegenerate ? () => onRegenerate(message.id) : undefined}
                  onEdit={onEdit && !isStreaming ? startEditing : undefined}
                  onCopy={handleCopy}
                  onBranch={onBranch ? () => onBranch(message.id) : undefined}
                  more={rpActionsRowWithout(rpOnSheet, true)}
                  onClose={closeMobileSheet}
                />
              )}
            </div>

            {/* New layout: Regenerate and swipes (anything that costs an API call) hang under the message's
                bottom-right without taking space, so hovering moves nothing. After the bubble in the DOM, so
                Tab reaches the header tools first (audit H11). */}
            {rpGenerateActions}
            {/* Pictures after the text come after the reply's bar: Regenerate and the swipes stay with the text
                instead of hanging under the picture like its controls (QC panel 7, p11-08). */}
            {rpMediaAfterText && !hasVnMediaTarget ? (
              <>
                {touchReplyBar}
                <div
                  data-mari-part="media-after-text"
                  className={cn("flex min-w-0 flex-col", rpGenerateActions && "ov-rpmsg__media-after-bar")}
                >
                  {roleplayAttachments}
                  {roleplayStoryboardMedia}
                </div>
              </>
            ) : (
              <>
                {roleplayAttachments}
                {roleplayStoryboardMedia}
              </>
            )}

            {/* Swipes (the overhaul shows them in the footer line instead) */}
            {/* Reserve the pager row while streaming so the saved reply does not push the view. */}
            {!overhaulActive && !overhaulMobile && isStreaming && (hasSwipes || canCreateNextSwipe) && (
              <SwipeJumpControl
                alwaysShow={alwaysDisplaySwipeMenu && !isUser}
                messageId={message.id}
                activeSwipeIndex={message.activeSwipeIndex}
                swipeCount={swipeCount}
                onSetActiveSwipe={handleSetActiveSwipe}
                onCreateNextSwipe={canCreateNextSwipe ? () => {} : undefined}
                className="invisible"
              />
            )}
            {(choosingGreeting || (!overhaulActive && !overhaulMobile)) &&
              showSwipeControls &&
              (() => {
                const pager = (
                  <SwipeJumpControl
                    alwaysShow={alwaysDisplaySwipeMenu && !isUser}
                    messageId={message.id}
                    activeSwipeIndex={message.activeSwipeIndex}
                    swipeCount={swipeCount}
                    onSetActiveSwipe={handleSetActiveSwipe}
                    onCreateNextSwipe={canCreateNextSwipe ? () => onRegenerate?.(message.id) : undefined}
                    only={choosingGreeting ? greetingMatches : undefined}
                    picker={swipePicker}
                  />
                );
                return choosingGreeting ? (
                  <GreetingPicker
                    chatId={message.chatId}
                    messageId={message.id}
                    activeSwipeIndex={message.activeSwipeIndex}
                    onSetActiveSwipe={handleSetActiveSwipe}
                    fillRoom={!overhaulActive && !overhaulMobile}
                  >
                    {pager}
                  </GreetingPicker>
                ) : (
                  pager
                );
              })()}

            {rpMediaAfterText && !hasVnMediaTarget ? null : touchReplyBar}

            <MessageMarkIndicators message={message} className="px-1" />
            {masksDialogNode}
            <MessageTemplateSlot hook={messageHookProps.input} createdAt={message.createdAt} />

            {!isUser && replyCheckup && <div className="px-1">{replyCheckup}</div>}

            {isUser && failedReply && (
              <p className="mari-send-failed" role="alert" title={failedReplyReason}>
                <AlertTriangle size="0.8rem" aria-hidden="true" />
                <button
                  type="button"
                  className="mari-send-failed__text bg-transparent p-0 text-start"
                  onClick={() => showFailedReplyReason(failedReplyReason, message.chatId)}
                >
                  {localizeUi("ui.chat.chatmessage.failedReply")}
                </button>
                <span aria-hidden="true">·</span>
                <button type="button" onClick={onRetryFailedReply} className="mari-link">
                  {localizeUi("ui.chat.chatmessage.retryFailedReply")}
                </button>
              </p>
            )}

            {/* Hover actions (tap to toggle on mobile); the overhaul puts them in the footer's More menu */}
            {!overhaulActive && !overhaulMobile && rpActionsRow}
          </div>
        </div>

        {showThinking && showThinkingAction && (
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
            guideTargets={aiVisibilityCharacters}
            onClose={() => setShowGenerationReplay(false)}
          />
        )}
        {avatarContextMenuNode}

        {imageLightbox && (
          <ChatImageLightbox
            image={imageLightbox.image}
            alt={imageLightbox.alt}
            pinEnabled={imageLightbox.pinEnabled}
            downloadEnabled={imageLightbox.downloadEnabled}
            regenerate={imageLightbox.regenerate}
            onClose={closeImageLightbox}
            actions={imageLightboxActions}
          />
        )}
      </>
    );
  }

  // Conversation Mode — iMessage / texting style
  return (
    <div
      ref={msgRef}
      className={cn(
        "mari-message group flex",
        isUser ? "mari-message-user justify-end" : "mari-message-assistant justify-start",
        isGrouped ? "mb-0.5" : "mb-3",
        multiSelectMode && isSelected && MESSAGE_SELECTION_SURFACE_CLASS,
      )}
      data-message-id={message.id}
      {...messageHookProps.attrs}
      style={messageHookProps.style}
      aria-busy={isStreaming || undefined}
      onClick={handleMobileTap}
      onContextMenu={handleMessageContextMenu}
    >
      <div
        className={cn("flex min-w-0 max-w-[72%] gap-2", isUser && "flex-row-reverse", editing && "w-[85%] max-w-[85%]")}
      >
        {/* Avatar — only show for first in group */}
        {(!isUser || displayAvatarUrl) && (
          <div
            data-mari-part="avatar"
            className={cn(
              "mari-message-avatar flex flex-col items-center flex-shrink-0 self-end",
              isGrouped && "invisible",
            )}
            onContextMenu={!isGrouped ? handleAvatarContextMenu : undefined}
          >
            {isMergedGroup && mergedAvatars.length > 0 ? (
              <button
                type="button"
                className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full"
                onClick={() => {
                  const visible = mergedAvatars[cycleIndexRef.current];
                  if (visible) openImageLightbox(visible.url, undefined, visible.id);
                }}
                aria-label={localizeUi("ui.chat.chatmessage.openValue1Avatar", { value1: shownSpeakerName })}
              >
                {mergedAvatars.map((avatar, i) => (
                  <img
                    key={avatar.id}
                    ref={mergedLayerRef("portrait", i)}
                    src={avatar.url}
                    alt={avatar.name || localizeUi("ui.chat.chatmessage.narrator")}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-8 w-8 object-cover transition-opacity duration-700"
                    style={getAvatarCropStyle(avatar.crop)}
                  />
                ))}
              </button>
            ) : displayAvatarUrl ? (
              <button
                type="button"
                className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full"
                onClick={() => openImageLightbox(displayAvatarUrl, undefined, message.characterId)}
                aria-label={localizeUi("ui.chat.chatmessage.openValue1Avatar", { value1: shownSpeakerName })}
              >
                <img
                  src={displayAvatarUrl}
                  alt={displayName}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                  style={avatarCropStyle}
                />
              </button>
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-[0.6875rem] font-bold text-[var(--muted-foreground)]">
                {displayName[0]}
              </div>
            )}
            {(showActions || showMessageNumbers) && messageIndex != null && (
              <span className="mt-0.5 text-[0.5rem] font-medium text-[var(--marinara-chat-chrome-text)] select-none">
                #{messageIndex}
              </span>
            )}
          </div>
        )}

        <div
          className={cn(
            "mari-message-body flex min-w-0 max-w-full flex-col gap-0.5",
            isUser ? "items-end" : "items-start",
            editing && "w-full",
          )}
        >
          {/* Name — only for first in group */}
          {!isGrouped && !isUser && (
            <div className="flex items-center gap-2 px-3" data-mari-part="header">
              {hiddenFromAIHeader}
              <span
                className={cn(
                  "mari-message-name text-[0.6875rem] font-semibold",
                  !msgNameColor && !isMergedGroup && "text-[var(--muted-foreground)]",
                )}
                style={!isMergedGroup ? solidNameColorStyle(msgNameColor) : undefined}
              >
                {isMergedGroup ? mergedNameElement : <NameColorText color={msgNameColor}>{displayName}</NameColorText>}
              </span>
            </div>
          )}

          <ConversationStartMarkers
            memoryStartCharacterIds={memoryStartCharacterIds}
            sharedStart={isConversationStart}
            characterIds={conversationStartForCharacterIds}
            characters={aiVisibilityCharacters}
          />

          <div
            data-context-menu-message-target
            className={cn(
              "mari-message-bubble texting-bubble relative px-3.5 py-2",
              isUser
                ? "texting-bubble-user rounded-2xl rounded-br-md"
                : "texting-bubble-other rounded-2xl rounded-bl-md",
              isGrouped && isUser && "rounded-br-2xl rounded-tr-md",
              isGrouped && !isUser && "rounded-bl-2xl rounded-tl-md",
              isStreaming && "ring-2 ring-[var(--primary)]/20",
              (isConversationStart || conversationStartForCharacterIds.length > 0) &&
                cn("ring-1", MESSAGE_CHROME_RING_CLASS),
              isHiddenFromAI && cn("ring-1 saturate-75", MESSAGE_CHROME_RING_CLASS),
              editing && "w-full",
            )}
            style={{ ...bubbleTextStyle, ...(boxBgColor ? { backgroundColor: boxBgColor } : {}) }}
          >
            {isHiddenCollapsed ? (
              <HiddenFromAIMessageSummary
                onExpand={() => setManuallyExpandedHidden(true)}
                recipientAvatars={hiddenFromAIRecipientAvatars}
                statusLabel={hiddenFromAIStatusLabel}
              />
            ) : editing ? (
              <EditTextarea
                messageId={message.id}
                speakerName={shownSpeakerName}
                initialContent={message.content}
                fontSize={chatFontSize}
                quoteFormat={quoteFormat}
                saving={editSavePending}
                onSave={handleSaveEdit}
                onCancel={handleCancelEdit}
              />
            ) : (
              <>
                <div
                  className={cn("mari-message-content break-words", !isHtmlContent && "whitespace-pre-wrap")}
                  style={messageTextStyle}
                >
                  {isStreaming && streamingContent ? (
                    streamingContent(
                      renderStreamingText,
                      <span className="ml-0.5 mari-writing-caret inline-block h-4 w-[0.125rem] rounded-full bg-white/70" />,
                    )
                  ) : isStreaming && !message.content ? (
                    <PendingTypingDots
                      className="mari-message-typing py-0.5"
                      dotClassName="bg-[var(--muted-foreground)]/60"
                    />
                  ) : (
                    <>
                      {diceRollResult ? (
                        <DiceMessageContent diceRollResult={diceRollResult} createdAt={message.createdAt} />
                      ) : null}
                      {diceReplacesContent ? null : showTranslationOnly ? renderedTranslationOnly : renderedContent}
                      {isStreaming && (
                        <span className="ml-0.5 mari-writing-caret inline-block h-4 w-[0.125rem] rounded-full bg-white/70" />
                      )}
                    </>
                  )}
                </div>
                {stoppedNotice}
                {/* Translation */}
                {(effectiveTranslationText || isTranslating) && !showTranslationOnly && (
                  <div className="mt-2 border-t border-[var(--border)] pt-2">
                    {isTranslating ? (
                      <span className="text-[0.75rem] italic text-[var(--muted-foreground)]">
                        {localizeUi("ui.chat.chatmessage.translating")}
                      </span>
                    ) : (
                      <div className={translationClassName}>{renderedTranslation}</div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Attachments (illustrations, selfies, uploaded files) */}
          {!editing && extra.attachments?.some((att: any) => !skipAttachment(att)) && (
            <div className="mt-1.5 flex flex-col items-center gap-2 px-3 pb-2">
              {extra.attachments.map((att: any, i: number) =>
                skipAttachment(att) ? null : isVideoAttachment(att) && att.url ? (
                  <ChatVideoAttachment
                    key={att.videoId ?? att.url}
                    src={att.url}
                    prompt={att.prompt}
                    onRemove={() => handleRemoveAttachment(i)}
                  />
                ) : att.type === "image" || att.type?.startsWith("image/") ? (
                  <div key={i} className="group/att relative inline-block">
                    <button
                      type="button"
                      onClick={() => openAttachmentImageLightbox(att, i)}
                      className="block"
                      title={localizeUi("ui.noodle.noodlepostcard.openImage")}
                      aria-label={localizeUi("ui.chat.chatmessage.openValue1", {
                        value1: att.filename || att.name || localizeUi("ui.ui.spritegenerationmodal.image"),
                      })}
                    >
                      <ChatImagePreview
                        data-chat-picture
                        src={att.url || att.data}
                        alt={att.filename || att.name || t("ui.ui.spritegenerationmodal.image")}
                        className="max-h-[70vh] max-w-full rounded-lg object-contain sm:max-h-[32rem]"
                        loading="lazy"
                        decoding="async"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveAttachment(i)}
                      aria-label={localizeUi("ui.chat.chatmessage.removeImageFromMessage")}
                      title={localizeUi("ui.chat.chatmessage.removeFromMessage")}
                      className="absolute top-1.5 right-1.5 rounded-full bg-black/60 p-1 text-white/80 transition-opacity hover:bg-black/80 hover:text-white sm:opacity-0 sm:group-hover/att:opacity-100"
                    >
                      <X size="0.875rem" />
                    </button>
                  </div>
                ) : (
                  <div
                    key={i}
                    className="group/att flex max-w-full items-center gap-2 rounded-lg bg-foreground/10 px-2.5 py-1.5 text-xs text-foreground/70 ring-1 ring-foreground/10"
                  >
                    <ScrollText size="0.875rem" className="shrink-0 text-[var(--primary)]" />
                    <span className="min-w-0 max-w-[16rem] truncate">{att.filename || att.name || "attachment"}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveAttachment(i)}
                      aria-label={localizeUi("ui.chat.chatmessage.removeFileFromMessage")}
                      title={localizeUi("ui.chat.chatmessage.removeFromMessage")}
                      className="rounded-full p-0.5 text-foreground/45 transition-colors hover:bg-foreground/10 hover:text-[var(--destructive)] sm:opacity-0 sm:group-hover/att:opacity-100"
                    >
                      <X size="0.75rem" />
                    </button>
                  </div>
                ),
              )}
            </div>
          )}

          {/* Timestamp + model — only for last in a group or standalone */}
          {!isGrouped && (
            <div className={cn("mari-message-meta flex items-center gap-2 px-3", isUser && "flex-row-reverse")}>
              <span
                className="mari-message-timestamp text-[0.625rem] text-[var(--muted-foreground)]/50"
                data-mari-part="time"
                title={formatMessageTimeTitle(message.createdAt)}
              >
                {formatMessageTime(message.createdAt, { withDate: showTimestampDates })}
              </span>
              {genLabel && (
                <span
                  className="text-[0.5625rem] text-[var(--muted-foreground)]/40 italic truncate max-w-[15.625rem]"
                  title={genLabel}
                >
                  {genLabel}
                </span>
              )}
              {fallbackMarker}
            </div>
          )}

          {/* Reserve the pager row while streaming so the saved reply does not push the view. */}
          {isStreaming && (hasSwipes || canCreateNextSwipe) && (
            <SwipeJumpControl
              alwaysShow={alwaysDisplaySwipeMenu && !isUser}
              messageId={message.id}
              activeSwipeIndex={message.activeSwipeIndex}
              swipeCount={swipeCount}
              onSetActiveSwipe={handleSetActiveSwipe}
              onCreateNextSwipe={canCreateNextSwipe ? () => {} : undefined}
              className="invisible"
            />
          )}
          {showSwipeControls && (
            <SwipeJumpControl
              alwaysShow={alwaysDisplaySwipeMenu && !isUser}
              messageId={message.id}
              activeSwipeIndex={message.activeSwipeIndex}
              swipeCount={swipeCount}
              onSetActiveSwipe={handleSetActiveSwipe}
              onCreateNextSwipe={canCreateNextSwipe ? () => onRegenerate?.(message.id) : undefined}
              picker={swipePicker}
            />
          )}

          <MessageMarkIndicators message={message} className="px-3" />

          {!isUser && replyCheckup && <div className="px-3">{replyCheckup}</div>}

          {isUser && failedReply && (
            <p className="mari-send-failed" role="alert" title={failedReplyReason}>
              <AlertTriangle size="0.8rem" aria-hidden="true" />
              <button
                type="button"
                className="mari-send-failed__text bg-transparent p-0 text-start"
                onClick={() => showFailedReplyReason(failedReplyReason, message.chatId)}
              >
                {localizeUi("ui.chat.chatmessage.failedReply")}
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={onRetryFailedReply} className="mari-link">
                {localizeUi("ui.chat.chatmessage.retryFailedReply")}
              </button>
            </p>
          )}

          {/* Hover actions (tap to toggle on mobile) */}
          <div
            data-mari-part="actions"
            onClickCapture={revealActionsOnTap}
            className={cn(
              "mari-message-actions flex w-full min-w-0 flex-wrap items-center justify-between gap-1 px-1 opacity-0 transition-all [@media(pointer:fine)]:focus-within:opacity-100 group-hover:opacity-100 md:justify-start md:gap-x-2",
              (showActions || editing) && "opacity-100",
              showStreamingThinkingAction &&
                "opacity-100 [&>button:not([data-message-thinking-action])]:invisible [&>div]:invisible",
            )}
          >
            <ActionBtn
              icon={copied ? <Check size={MESSAGE_ACTION_ICON_SIZE} /> : <Copy size={MESSAGE_ACTION_ICON_SIZE} />}
              onClick={handleCopy}
              title={localizeUi("lorebook.editor.batch.copy")}
            />
            {chatMode === "conversation" && !isStreaming && (
              <ReplyToMessageButton message={message} name={displayName} />
            )}
            <ActionBtn
              icon={<Languages size={MESSAGE_ACTION_ICON_SIZE} />}
              onClick={() => translate(message.id, message.content, message.chatId)}
              title={
                translatedText
                  ? localizeUi("ui.chat.chatmessage.hideTranslation")
                  : localizeUi("ui.chat.chatmessage.translate")
              }
            />
            <ActionBtn
              icon={<Pencil size={MESSAGE_ACTION_ICON_SIZE} />}
              onClick={startEditing}
              title={localizeUi("ui.noodle.noodlepostcard.edit")}
            />
            {hasRewriteVersions && (
              <ActionBtn
                icon={switchingRewriteVersion ? <Spinner size="md" /> : <Shield size={MESSAGE_ACTION_ICON_SIZE} />}
                onClick={handleToggleProseGuardianVersion}
                title={
                  showingProseGuardianOriginal
                    ? localizeUi("ui.chat.chatmessage.showRewrittenVersion")
                    : localizeUi("ui.chat.chatmessage.showOriginalBeforeRewrite")
                }
                className={showingProseGuardianOriginal ? MESSAGE_CHROME_ACTIVE_ICON_CLASS : undefined}
                disabled={switchingRewriteVersion}
              />
            )}
            {speakAction}
            <GuidedRegenerateActionBtn
              onClick={() => onRegenerate?.(message.id)}
              latest={!!isLastAssistantMessage && !isUser}
            />
            <MessageMarksAction message={message} align={isUser ? "right" : "left"} noteSharing={noteSharing} />
            {canChangeSpeaker && (
              <ChangeSpeakerAction
                message={message}
                characters={aiVisibilityCharacters}
                align={isUser ? "right" : "left"}
              />
            )}
            {onToggleConversationStart && (
              <ConversationStartAction
                messageId={message.id}
                sharedStart={isConversationStart}
                characterIds={conversationStartForCharacterIds}
                characters={aiVisibilityCharacters}
                onToggle={onToggleConversationStart}
                align={isUser ? "right" : "left"}
              />
            )}
            {isLastAssistantMessage && !isUser && (
              <ActionBtn
                icon={<Search size={MESSAGE_ACTION_ICON_SIZE} />}
                onClick={() => onPeekPrompt?.()}
                title={localizeUi("ui.chat.chatmessage.peekPrompt")}
              />
            )}
            {generationReplay && (
              <ActionBtn
                icon={<ScrollText size={MESSAGE_ACTION_ICON_SIZE} />}
                onClick={() => setShowGenerationReplay(true)}
                title={localizeUi("ui.chat.chatmessage.storedGuidance")}
              />
            )}
            {showThinkingAction && (
              <ActionBtn
                icon={<Brain size={MESSAGE_ACTION_ICON_SIZE} />}
                onClick={openThinking}
                title={t(
                  reasoningSummaryUnavailable ? "chat.message.thoughts.unavailable.view" : "chat.message.thoughts.view",
                )}
                thinkingAction
                buttonRef={thinkingButtonRef}
              />
            )}
            {onBranch && (
              <ActionBtn
                icon={<GitBranch size={MESSAGE_ACTION_ICON_SIZE} />}
                onClick={() => onBranch(message.id)}
                title={localizeUi("ui.chat.chatmessage.branchFromHere")}
              />
            )}
            {onCloneSceneFromHere && (
              <ActionBtn
                icon={<GitBranch size={MESSAGE_ACTION_ICON_SIZE} />}
                onClick={() => onCloneSceneFromHere(message.id)}
                title={localizeUi("ui.chat.chatmessage.cloneFromHere")}
                disabled={isCloneSceneFromHereDisabled}
              />
            )}
            {onToggleHiddenFromAI && (
              <HideFromAIAction
                messageId={message.id}
                hiddenFromAll={isHiddenFromAllAI}
                hiddenCharacterIds={hiddenFromAICharacterIds}
                characters={isRoleplay ? aiVisibilityCharacters : []}
                onToggle={onToggleHiddenFromAI}
                align={isUser ? "right" : "left"}
              />
            )}
            <ActionBtn
              icon={<Trash2 size={MESSAGE_ACTION_ICON_SIZE} />}
              onClick={() => onDelete?.(message.id)}
              title={localizeUi("lorebook.editor.batch.delete")}
            />
            {ttsEnabled && (
              <MessageAudioMenu align={isUser ? "right" : "left"}>
                {isSpeakingThis && !isLoadingThis && (
                  <>
                    <ActionBtn
                      icon={
                        isPausedThis ? (
                          <Play size={MESSAGE_ACTION_ICON_SIZE} />
                        ) : (
                          <Pause size={MESSAGE_ACTION_ICON_SIZE} />
                        )
                      }
                      onClick={handlePauseResumeTTS}
                      title={
                        isPausedThis
                          ? localizeUi("ui.chat.chatmessage.resumeSpeaking")
                          : localizeUi("ui.chat.chatmessage.pauseSpeaking")
                      }
                    />
                    <ActionBtn
                      icon={<RefreshCw size={MESSAGE_ACTION_ICON_SIZE} />}
                      onClick={handleRestartTTS}
                      title={localizeUi("ui.chat.chatmessage.restartSpeaking")}
                    />
                  </>
                )}
                <ActionBtn
                  icon={
                    isLoadingThis ? (
                      <Spinner size="md" />
                    ) : isSpeakingThis ? (
                      <VolumeX size={MESSAGE_ACTION_ICON_SIZE} />
                    ) : (
                      <Volume2 size={MESSAGE_ACTION_ICON_SIZE} />
                    )
                  }
                  onClick={handleSpeak}
                  title={
                    !hasTTSContent
                      ? localizeUi("ui.chat.chatmessage.noDialogueToSpeak")
                      : isLoadingThis
                        ? localizeUi("ui.panels.ttsconfigcard.loading")
                        : isSpeakingThis
                          ? localizeUi("ui.chat.chatmessage.stopSpeaking")
                          : localizeUi("ui.chat.chatmessage.speak")
                  }
                  disabled={!hasTTSContent || clearingTTS || (ttsBusy && !isSpeakingThis)}
                />
                <ActionBtn
                  icon={clearingTTS ? <Spinner size="md" /> : <Eraser size={MESSAGE_ACTION_ICON_SIZE} />}
                  onClick={handleClearCachedVoice}
                  title={localizeUi("ui.chat.chatmessage.clearCachedVoice")}
                  disabled={!hasTTSContent || clearingTTS || (ttsBusy && !isSpeakingThis)}
                />
                <TTSLineVolumeSlider volume={ttsLineVolume} onVolumeChange={handleTTSLineVolumeChange} />
              </MessageAudioMenu>
            )}
          </div>
        </div>
      </div>

      {showThinking && showThinkingAction && (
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
          guideTargets={aiVisibilityCharacters}
          onClose={() => setShowGenerationReplay(false)}
        />
      )}
      {masksDialogNode}

      {imageLightbox && (
        <ChatImageLightbox
          image={imageLightbox.image}
          alt={imageLightbox.alt}
          pinEnabled={imageLightbox.pinEnabled}
          downloadEnabled={imageLightbox.downloadEnabled}
          regenerate={imageLightbox.regenerate}
          onClose={closeImageLightbox}
          actions={imageLightboxActions}
        />
      )}
      <MessageTemplateSlot hook={messageHookProps.input} createdAt={message.createdAt} />
      {avatarContextMenuNode}
    </div>
  );
});

function MessageAudioMenu({
  children,
  align = "left",
  dark,
  anchorRef,
}: {
  children: React.ReactNode;
  align?: "left" | "right";
  dark?: boolean;
  /** Places the menu by this element instead of its button (the visual novel's text box). */
  anchorRef?: React.RefObject<HTMLElement | null>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { open, setOpen, buttonRef, close } = useMessageActionPopover();
  const contentRef = useRef<HTMLDivElement>(null);
  const label = localizeUi("ui.chat.chatmessage.voiceControls");

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      contentRef.current?.querySelector("button")?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);

  return (
    <>
      <ActionBtn
        buttonRef={buttonRef}
        icon={<Headphones size={MESSAGE_ACTION_ICON_SIZE} />}
        onClick={() => setOpen((value) => !value)}
        title={label}
        ariaPressed={open}
        className={
          open ? (dark ? MESSAGE_CHROME_ACTIVE_ICON_CLASS : "bg-[var(--accent)] text-[var(--foreground)]") : undefined
        }
      />
      <Popover
        open={open}
        onClose={close}
        anchorRef={anchorRef ?? buttonRef}
        side="top"
        align={anchorRef ? "start" : align === "right" ? "end" : "start"}
        gap={7}
        dismiss={anchorRef ? { openerRef: buttonRef } : undefined}
        role="dialog"
        aria-label={label}
        // Labelled rows like the ⋯ menu: a touch screen shows no tooltips (m2 M7).
        className="marinara-chat-popover mari-chat-style-surface mari-chat-action-panel ov-rpf-menu p-1.5"
      >
        <div ref={contentRef} className="mari-message-actions flex flex-col items-stretch gap-1">
          {children}
        </div>
      </Popover>
    </>
  );
}

function TTSLineVolumeSlider({
  volume,
  onVolumeChange,
  dark,
  autoFocus,
}: {
  volume: number;
  onVolumeChange: (volume: number) => void;
  dark?: boolean;
  autoFocus?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!autoFocus) return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [autoFocus]);

  return (
    <div className="flex items-center gap-2">
      <span
        aria-hidden="true"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md p-0 text-base leading-none text-[var(--marinara-chat-message-action-text)] max-md:h-8 max-md:w-7 max-md:text-sm"
      >
        <Volume2 size={MESSAGE_ACTION_ICON_SIZE} className="shrink-0" />
      </span>
      <Slider
        ref={inputRef}
        accent={false}
        min={0}
        max={100}
        step={1}
        value={volume}
        onChange={(nextVolume) => onVolumeChange(nextVolume)}
        className="mari-tts-line-volume-slider w-28"
        aria-label={localizeUi("ui.chat.ttslinevolumecontrol.lineVolume")}
        title={localizeUi("ui.chat.ttslinevolumecontrol.lineVolume")}
        style={{ "--range-progress": `${volume}%` } as React.CSSProperties}
      />
      <span
        className={cn(
          "tabular-nums text-[0.6875rem]",
          dark ? "text-[var(--marinara-chat-chrome-panel-muted)]" : "text-[var(--muted-foreground)]",
        )}
      >
        {volume}%
      </span>
    </div>
  );
}

// ── Action button ──
// On the newest reply it names Alt+R, the key that regenerates that reply (lib/message-keys.ts, QC panel 7 p7-12).
const GuidedRegenerateActionBtn = memo(function GuidedRegenerateActionBtn({
  onClick,
  latest,
}: {
  onClick: () => void;
  latest?: boolean;
}) {
  const { t: localizeUi } = useUiTranslation();
  const guideGenerations = useUIStore((state) => state.guideGenerations);
  const isGuided = useChatStore((state) => guideGenerations && state.hasCurrentInput);
  return (
    <ActionBtn
      icon={<RefreshCw size={MESSAGE_ACTION_ICON_SIZE} />}
      onClick={onClick}
      shortcut={latest ? buttonShortcut(REGENERATE_KEYS) : undefined}
      title={
        isGuided ? localizeUi("ui.chat.chatmessage.regenerateGuided") : localizeUi("ui.chat.chatmessage.regenerate")
      }
      className={
        isGuided
          ? "bg-[var(--primary)]/15 text-[var(--primary)] ring-1 ring-[var(--primary)]/30 hover:text-[var(--primary)]"
          : undefined
      }
    />
  );
});

function ActionBtn({
  icon,
  onClick,
  title,
  className,
  disabled,
  ariaPressed,
  thinkingAction,
  buttonRef,
  shortcut,
  keepMenuOpen,
}: {
  icon: React.ReactNode;
  onClick: () => void;
  title: string;
  className?: string;
  disabled?: boolean;
  ariaPressed?: boolean;
  thinkingAction?: boolean;
  buttonRef?: React.Ref<HTMLButtonElement>;
  shortcut?: { label: string; aria: string };
  keepMenuOpen?: boolean;
}) {
  return (
    <MessageActionButton
      keepMenuOpen={keepMenuOpen}
      shortcut={shortcut}
      buttonRef={buttonRef}
      icon={icon}
      onClick={onClick}
      title={title}
      className={className}
      disabled={disabled}
      ariaPressed={ariaPressed}
      thinkingAction={thinkingAction}
    />
  );
}
