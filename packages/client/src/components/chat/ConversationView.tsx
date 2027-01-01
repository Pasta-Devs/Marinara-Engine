// ──────────────────────────────────────────────
// Chat: Conversation View — Discord-style composite
// ──────────────────────────────────────────────
import { scrollBehavior } from "../../lib/reduced-motion";
import { isDefaultChatBackground } from "../../lib/chat-background";
import { useReportChatArt } from "../../hooks/use-chat-theme";
import { useStagedTranscriptCap } from "../../hooks/use-staged-transcript";
import { useOverhaulActive } from "../../stores/overhaul.store";
import {
  Fragment,
  Suspense,
  lazy,
  memo,
  useSyncExternalStore,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  useId,
  useMemo,
  useState,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { Trans, useTranslation as useUiTranslation } from "react-i18next";
import { Puzzle } from "lucide-react";
import { ConversationMessage } from "./ConversationMessage";
import { IMAGE_URL_RE, type ConversationMessagePart } from "./ConversationMessageShared";
import { ConversationInput } from "./ConversationInput";
import { ChatJumpToLatest } from "./ChatJumpToLatest";
import { useChatStickToBottom } from "../../hooks/use-chat-stick-to-bottom";
import { ConversationGamesPicker } from "./ConversationGamesPicker";
import { SceneBanner, EndSceneBar } from "./SceneBanner";
import { CHAT_TOOLBAR_OVERFLOW_BUTTON_SIZE_CLASS, getChatToolbarButtonClass } from "./ChatToolbarControls";
import { CHAT_CONTROL_WINDOW_IDS, ChatControlWindow } from "./ChatControlWindow";
import { ConversationPresenceCard } from "./ConversationPresenceCard";
import { ConversationOfflineReplyRow, ConversationReplyNowRow } from "./ConversationReplyNow";
import { useConversationReplyNow } from "../../hooks/use-conversation-reply-now";
import { PendingTypingDots } from "./PendingTypingDots";
import { RateLimitPause } from "./RateLimitPause";
import { HistoryPullLoader } from "./HistoryPullLoader";
import { TranscriptWindowControls } from "./TranscriptWindowControls";
import { PinnedImageOverlay } from "./PinnedImageOverlay";
import { useChatStore } from "../../stores/chat.store";
import { useConversationRevealStore } from "../../stores/conversation-reveal.store";
import { hasActiveTextSelection } from "../../lib/text-selection";
import {
  keepTranscriptPlace,
  markTranscriptPlace,
  passTranscriptPlaceholders,
  type TranscriptPlace,
} from "../../lib/transcript-place";
import { useConversationGamesStore } from "../../stores/conversation-games.store";
import { DEFAULT_CONVO_GRADIENT, useUIStore } from "../../stores/ui.store";
import { playConfiguredNotificationPing } from "../../lib/notification-sound";
import { getBackgroundBlurStyle } from "../../lib/backgrounds";
import { rememberBoundedSetValue } from "../../lib/bounded-set";
import { useRenderTimer } from "../../lib/perf-diagnostics";
import type { ConversationSelfieRequest } from "../../lib/selfie-command-args";
import { messageHasPendingPostProcessing } from "../../lib/chat-message-extra";
import {
  getTranscriptRenderWindow,
  resolveTranscriptRenderWindowSize,
  TRANSCRIPT_RENDER_WINDOW_STEP,
} from "../../lib/transcript-render-window";
import { useThrottledStreamBuffer } from "../../hooks/use-throttled-stream-buffer";
import { useConversationCustomEmojis } from "../../hooks/use-conversation-custom-emojis";
import { useConversationCustomStickers } from "../../hooks/use-conversation-custom-stickers";
import { useReducedAmbientEffects } from "../../hooks/use-reduced-ambient-effects";
import type { CharacterMap, MessageSelectionToggle, PersonaInfo } from "./chat-area.types";
import {
  normalizeTextForMatch,
  parseGroupedSpeakerSegments,
  stripLeadingMessageTimestamps,
  type Message,
  type ScenePackageOrigin,
} from "@marinara-engine/shared";
import {
  selectConversationSurfacePackages,
  selectConversationTurnGamePackages,
  selectEnabledConversationPackages,
  useInstalledCapabilityPackages,
} from "../../hooks/use-capability-packages";
import { CapabilityElement } from "../capabilities/CapabilityElement";
import { TURN_GAME_BOT_REQUEST_EVENT } from "../../lib/capability-turn-game-events";
import { useGenerate } from "../../hooks/use-generate";
import { useChatOpeningScroll } from "../../hooks/use-chat-opening-scroll";
import { useChatRowsMeasured } from "../../hooks/use-chat-rows-measured";
import {
  useChatComposerFocused,
  useChatKeyboardOpen,
  useKeepLatestChatMessageVisible,
} from "../../hooks/use-visual-viewport-chat-bottom";
import { Spinner } from "../ui/Spinner";
import { PHONE_LAYOUT_QUERY, matchesMediaQuery } from "../../hooks/use-match-media";
import { uiLocale } from "../../lib/format";
import { translate } from "../../localization/i18n";

const ConversationAutonomousEffects = lazy(async () => {
  const module = await import("./ConversationAutonomousEffects");
  return { default: module.ConversationAutonomousEffects };
});

interface ConversationViewProps {
  chatId: string;
  messages: Message[] | undefined;
  isLoading: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => void;
  pageCount: number;
  totalMessageCount: number;
  characterMap: CharacterMap;
  characterNames: string[];
  personaInfo?: PersonaInfo;
  chatMeta: Record<string, any>;
  chatCharIds: string[];
  onDelete: (messageId: string) => void;
  onRegenerate: (messageId: string) => void;
  onEdit: (messageId: string, content: string) => void;
  failedReplyMessageId?: string | null;
  failedReplyReason?: string;
  onRetryFailedReply?: () => void;
  /** The reply that gets the checkup's quiet line, and the line itself. */
  replyCheckupMessageId?: string | null;
  replyCheckup?: ReactNode;
  onSetActiveSwipe: (messageId: string, index: number) => void;
  onToggleHiddenFromAI: (messageId: string, current: boolean) => void;
  onPeekPrompt: (messageId?: string) => void;
  onIllustrate?: (prompt?: string, messageRange?: [string, string]) => void | Promise<void>;
  onGenerateSelfie?: (request?: ConversationSelfieRequest) => void | Promise<void>;
  onGenerateVideo?: (characterId?: string) => void | Promise<void>;
  lastAssistantMessageId: string | null;
  onOpenSettings: (event?: ReactMouseEvent<HTMLElement>, options?: { initialSection?: "autonomous" | null }) => void;
  onOpenScheduleEditor?: (characterId: string, options?: { initialDay?: string | null }) => void;
  onBranch?: (messageId: string) => void;
  multiSelectMode?: boolean;
  selectedMessageIds?: Set<string>;
  onToggleSelectMessage?: (toggle: MessageSelectionToggle) => void;
  sceneInfo?: {
    variant: "origin" | "scene";
    sceneChatId?: string;
    sceneChatName?: string;
    repliesAllowed?: boolean;
    originChatId?: string;
    packageOrigin?: ScenePackageOrigin | null;
    description?: string;
  };
  onConcludeScene?: (sceneChatId: string) => void;
  onAbandonScene?: (sceneChatId: string) => void;
}

/** Return a display label for a day separator */
function formatDaySeparator(dateStr: string, locale: string | undefined): string {
  const date = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.floor((today.getTime() - msgDay.getTime()) / 86400000);

  if (diffDays === 0) return translate("chat.presence.schedule.today");
  if (diffDays === 1) return translate("ui.chat.conversationview.yesterday");
  return date.toLocaleDateString(locale, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

/** Group messages by day for day separators */
function getDayKey(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Check if a message's content uses "Name: text" format with known chat-member character names */
function getKnownChatMemberNames(characterMap: CharacterMap, chatCharacterIds: string[]): Set<string> {
  const names = new Set<string>();
  for (const id of chatCharacterIds) {
    const character = characterMap.get(id);
    for (const candidate of [character?.name, character?.convoDisplayName]) {
      if (candidate?.trim()) names.add(normalizeTextForMatch(candidate));
    }
  }
  return names;
}

function hasNamePrefixFormat(content: string, knownNames: Set<string>): boolean {
  if (!content) return false;
  if (!knownNames.size) return false;
  const lines = content.split("\n");
  for (const line of lines) {
    const colonIdx = line.indexOf(": ");
    if (colonIdx > 0) {
      const name = line.slice(0, colonIdx).trim();
      if (knownNames.has(normalizeTextForMatch(name))) return true;
    }
  }
  return false;
}

function getGroupedSegmentCount(content: string, knownNames: Set<string>): number {
  return parseGroupedSpeakerSegments(content, knownNames)?.length ?? 0;
}

function isHiddenFromUser(message: Message) {
  const extra = getMessageExtraRecord(message);
  return extra.hiddenFromUser === true;
}

function getMessageExtraRecord(message: Message): Record<string, unknown> {
  try {
    const extra = typeof message.extra === "string" ? JSON.parse(message.extra) : (message.extra ?? {});
    return extra && typeof extra === "object" && !Array.isArray(extra) ? (extra as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const LIST_LINE_RE = /^\s*(?:[-*+]|\d+\.)\s/;
const TASK_LIST_LINE_RE = /^\s*[-*+] \[[ xX]\]\s/;
const LIST_CONTINUATION_LINE_RE = /^\s{2,}\S/;
const TABLE_ROW_RE = /^\s*\|.+\|\s*$/;
const BLOCKQUOTE_LINE_RE = /^\s*>/;
const CODE_FENCE_LINE_RE = /^\s*`{3,}/;

function isListLine(line: string) {
  return LIST_LINE_RE.test(line) || TASK_LIST_LINE_RE.test(line);
}

function isListBlockLine(line: string) {
  return isListLine(line) || LIST_CONTINUATION_LINE_RE.test(line);
}

function chunkAssistantMarkdownBlocks(lines: string[]): ConversationMessagePart[] {
  const blocks: ConversationMessagePart[] = [];
  let lastProseLine: number | undefined;
  let blankLinesBefore = 0;
  let index = 0;
  const pushBlock = (block: ConversationMessagePart) => {
    blocks.push({ ...block, blankLinesBefore: blocks.length > 0 ? blankLinesBefore : 0 });
    blankLinesBefore = 0;
  };

  while (index < lines.length) {
    const line = lines[index]!;

    if (!line.trim()) {
      blankLinesBefore++;
      index++;
      continue;
    }

    if (CODE_FENCE_LINE_RE.test(line)) {
      const block = [line];
      index++;
      while (index < lines.length) {
        const nextLine = lines[index]!;
        block.push(nextLine);
        index++;
        if (CODE_FENCE_LINE_RE.test(nextLine)) break;
      }
      pushBlock({ text: block.join("\n") });
      continue;
    }

    if (TABLE_ROW_RE.test(line.trim())) {
      const block = [line];
      index++;
      while (index < lines.length && TABLE_ROW_RE.test(lines[index]!.trim())) {
        block.push(lines[index]!);
        index++;
      }
      pushBlock({ text: block.join("\n") });
      continue;
    }

    if (isListLine(line)) {
      const block = [line];
      index++;
      while (index < lines.length && isListBlockLine(lines[index]!)) {
        block.push(lines[index]!);
        index++;
      }
      pushBlock({ text: block.join("\n") });
      continue;
    }

    if (BLOCKQUOTE_LINE_RE.test(line)) {
      const block = [line];
      index++;
      while (index < lines.length && BLOCKQUOTE_LINE_RE.test(lines[index]!)) {
        block.push(lines[index]!);
        index++;
      }
      pushBlock({ text: block.join("\n") });
      continue;
    }

    // Each line still gets its own reveal and display macros. Join adjacent prose only for layout.
    const prose = !IMAGE_URL_RE.test(line.trim());
    pushBlock({ text: line, continuesParagraph: prose && lastProseLine === index - 1 });
    if (prose) lastProseLine = index;
    index++;
  }

  return blocks;
}

function splitAssistantContentLines(content: string, charName?: string | null): string[] {
  const lines: string[] = [];
  let inCodeBlock = false;

  for (const line of content.split("\n")) {
    const t = line.trim();
    const isCodeFence = CODE_FENCE_LINE_RE.test(line);

    if (!inCodeBlock && charName && (t === charName || t === `${charName}:`)) continue;

    lines.push(line);

    if (isCodeFence) {
      inCodeBlock = !inCodeBlock;
    }
  }

  return lines;
}

function buildStreamingBubblePreview(content: string, charName?: string) {
  if (!content.trim()) return "";
  const cleaned = content
    .replace(/^(\s*\[\d{1,2}[:.]\d{2}\]\s*)+/gm, "")
    .replace(/^(\s*\[\d{1,2}\.\d{1,2}\.\d{4}\]\s*)+/gm, "")
    .trimStart();
  const cutoffs: number[] = [];

  const blankLineMatches = cleaned.matchAll(/\n\s*\n/g);
  for (const match of blankLineMatches) {
    if (typeof match.index === "number") cutoffs.push(match.index + match[0].length);
  }

  const lastNewlineIndex = cleaned.lastIndexOf("\n");
  if (lastNewlineIndex >= 0) cutoffs.push(lastNewlineIndex + 1);

  const sentenceMatches = cleaned.matchAll(/[.!?…]["')\]]?(?=\s|$)/g);
  for (const match of sentenceMatches) {
    if (typeof match.index === "number") cutoffs.push(match.index + match[0].length);
  }

  const cutoff = Math.max(0, ...cutoffs);
  if (cutoff <= 0) return "";
  const lines = splitAssistantContentLines(cleaned.slice(0, cutoff).trim(), charName);
  return lines.join("\n").trim();
}

const noSubscription = () => () => {};

// Keep the saved message mounted during regeneration. Only the live row subscribes to the buffers.
const ConversationRow = memo(function ConversationRow({
  message,
  onStreamUpdate,
  speakerName,
  draft = false,
  thinkingLabel,
  ...props
}: ComponentProps<typeof ConversationMessage> & {
  onStreamUpdate?: () => void;
  speakerName?: string;
  draft?: boolean;
  thinkingLabel?: string;
}) {
  const live = !!onStreamUpdate;
  const streamBuffer = useThrottledStreamBuffer(live);
  const thinkingBuffer = useSyncExternalStore(live ? useChatStore.subscribe : noSubscription, () =>
    live ? useChatStore.getState().thinkingBuffer : "",
  );
  const bubble = live && props.messageStyle === "bubble";
  const [preview, setPreview] = useState<ConversationMessagePart[]>();
  useEffect(() => {
    if (!bubble) return;
    const next = buildStreamingBubblePreview(streamBuffer, speakerName);
    // Keep a finished sentence visible while the next one is incomplete.
    setPreview((current) => (next.length > (current?.[0]?.text.length ?? 0) ? [{ text: next }] : current));
  }, [bubble, speakerName, streamBuffer]);
  useEffect(() => onStreamUpdate?.(), [onStreamUpdate, streamBuffer, thinkingBuffer, preview]);

  const content = bubble ? "" : streamBuffer || (thinkingBuffer && thinkingLabel ? thinkingLabel : message.content);
  // In bubble mode the text between complete sentences does not reach the row.
  const liveMessage = useMemo(() => {
    if (!live) return message;
    const extra = typeof message.extra === "string" ? JSON.parse(message.extra) : message.extra;
    return {
      ...message,
      content,
      // A new swipe has neither the previous illustration nor its thoughts.
      extra: { ...extra, attachments: null, thinking: thinkingBuffer || null },
    };
  }, [live, message, content, thinkingBuffer]);
  if (!live) return <ConversationMessage {...props} message={message} />;
  return (
    <ConversationMessage
      {...props}
      message={liveMessage}
      isStreaming={draft || !!(streamBuffer || thinkingBuffer)}
      originalContent={props.originalContent ?? (!draft && content !== message.content ? message.content : undefined)}
      contentParts={preview}
      visiblePartCount={preview?.length}
    />
  );
});

// Module-level set that remembers which message keys have been "seen" across
// component remounts. This prevents stagger animations and notification sounds
// from replaying when the user navigates away from a chat and comes back.
const globalSeenKeys = new Set<string>();
const MAX_GLOBAL_SEEN_KEYS = 5_000;

function ConversationBackground({
  url,
  blurPx,
  opacity,
  reduceMotion,
}: {
  url: string | null;
  blurPx: number;
  opacity: number;
  reduceMotion: boolean;
}) {
  const backgroundBlurStyle = getBackgroundBlurStyle(blurPx);
  useReportChatArt(url);
  return url ? (
    <img
      src={url}
      alt=""
      draggable={false}
      data-mari-part="backdrop"
      data-default-background={isDefaultChatBackground(url) ? "true" : undefined}
      className="mari-background pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-center"
      style={{
        opacity,
        transition: reduceMotion ? "none" : "opacity 180ms ease-out, filter 180ms ease-out, transform 180ms ease-out",
        ...backgroundBlurStyle,
      }}
    />
  ) : null;
}

/** Package toolbars (the conversation-toolbar slot) as control windows that minimize to bubbles. */
export function ConversationPackageWindows({
  chatId,
  chatMeta,
  characterMap,
  chatCharIds,
  personaInfo,
}: {
  chatId: string;
  chatMeta: Record<string, any>;
  characterMap: CharacterMap;
  chatCharIds: string[];
  personaInfo?: PersonaInfo;
}) {
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages();
  const packages = selectEnabledConversationPackages(installedCapabilities, chatMeta).filter((item) =>
    item.manifest.contributions?.slots?.includes("conversation-toolbar"),
  );
  const capabilityProps = {
    chatId,
    metadata: chatMeta,
    characterMap,
    chatCharIds,
    personaInfo,
    toolbarButtonClass: getChatToolbarButtonClass(),
  };
  return packages.map((item, index) => (
    <ChatControlWindow
      key={item.id}
      id={CHAT_CONTROL_WINDOW_IDS.package(item.id)}
      title={item.manifest.name}
      icon={<Puzzle size={14} />}
      // The connected chat takes slot 0.
      slot={index + 1}
      width={280}
      height={140}
      helpTarget="agent-controls"
    >
      <div className="flex flex-wrap items-center gap-0.5 p-2">
        <CapabilityElement packageId={item.id} view="toolbar" capabilityProps={capabilityProps} className="contents" />
      </div>
    </ChatControlWindow>
  ));
}

export function ConversationView({
  chatId,
  messages,
  isLoading,
  hasNextPage,
  isFetchingNextPage,
  isFetchNextPageError,
  fetchNextPage,
  pageCount,
  totalMessageCount,
  characterMap,
  characterNames,
  personaInfo,
  chatMeta,
  chatCharIds,
  onDelete,
  onRegenerate,
  onEdit,
  failedReplyMessageId,
  failedReplyReason,
  onRetryFailedReply,
  replyCheckupMessageId,
  replyCheckup,
  onSetActiveSwipe,
  onToggleHiddenFromAI,
  onPeekPrompt,
  onIllustrate,
  onGenerateSelfie,
  onGenerateVideo,
  lastAssistantMessageId,
  onOpenSettings,
  onOpenScheduleEditor,
  onBranch,
  multiSelectMode,
  selectedMessageIds,
  onToggleSelectMessage,
  sceneInfo,
  onConcludeScene,
  onAbandonScene,
}: ConversationViewProps) {
  const { t: localizeUi } = useUiTranslation();
  // Day separators are stored in renderedItems, so the memo below re-runs when the UI language changes.
  const locale = uiLocale();
  useRenderTimer("convo-messages"); // [#3104 diagnostic]
  const streamingChatId = useChatStore((s) => s.streamingChatId);
  const isStreaming = useChatStore((s) => s.isStreaming) && streamingChatId === chatId;
  const { generate: generateTurnGameBots } = useGenerate();
  useEffect(() => {
    const handleBotRequest = (event: Event) => {
      const requestedChatId = (event as CustomEvent<{ chatId?: string }>).detail?.chatId;
      if (requestedChatId !== chatId) return;
      const activeChat = useChatStore.getState().activeChat;
      generateTurnGameBots({
        chatId,
        connectionId: activeChat?.id === chatId ? (activeChat.connectionId ?? null) : null,
        turnGameBots: true,
      });
    };
    window.addEventListener(TURN_GAME_BOT_REQUEST_EVENT, handleBotRequest);
    return () => window.removeEventListener(TURN_GAME_BOT_REQUEST_EVENT, handleBotRequest);
  }, [chatId, generateTurnGameBots]);
  const gamesPickerOpen = useConversationGamesStore((s) => s.pickerChatId === chatId);
  const closeGamesPicker = useConversationGamesStore((s) => s.closePicker);
  const gameSetup = useConversationGamesStore((s) => (s.setup?.chatId === chatId ? s.setup : null));
  const closeGameSetup = useConversationGamesStore((s) => s.closeSetup);
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages();
  const turnGamePackages = selectConversationTurnGamePackages(installedCapabilities);
  const hasLiveStream = isStreaming;
  const hasStreamContent = useChatStore((s) => !!(s.streamBuffer || s.thinkingBuffer));
  const regenerateMessageId = useChatStore((s) => s.regenerateMessageId);
  const streamingCharacterId = useChatStore((s) => s.streamingCharacterId);
  const typingCharacterName = useChatStore((s) => s.typingCharacterName);
  const delayedCharacterInfo = useChatStore((s) => s.delayedCharacterInfo);
  const delayedReplyNow = useConversationReplyNow(chatId);
  const lastTranscriptMessage = messages?.[messages.length - 1];
  const conversationMessageStyle = useUIStore((s) => s.conversationMessageStyle);
  const hasDraftInput = useChatStore((s) => s.hasCurrentInput);
  const isGroupConversation = chatCharIds.length > 1;
  // The count comes from the people themselves: a name can hold a comma, and languages have more than two plural forms.
  const { name: liveTypingName, count: liveTypingCount } = useMemo(() => {
    const fallback = localizeUi("ui.chat.chatarea.characterFallback");
    if (isGroupConversation)
      return { name: localizeUi("ui.chat.conversationview.multiplePeople"), count: chatCharIds.length };
    if (typingCharacterName) return { name: typingCharacterName, count: 1 };
    if (streamingCharacterId) return { name: characterMap.get(streamingCharacterId)?.name ?? fallback, count: 1 };
    if (chatCharIds.length === 1) return { name: characterMap.get(chatCharIds[0]!)?.name ?? fallback, count: 1 };
    if (characterNames.length > 0) return { name: characterNames.join(", "), count: characterNames.length };
    return { name: fallback, count: 1 };
  }, [
    characterMap,
    characterNames,
    chatCharIds,
    isGroupConversation,
    streamingCharacterId,
    typingCharacterName,
    localizeUi,
  ]);
  const liveTypingText = localizeUi("ui.chat.conversationview.typing", {
    count: liveTypingCount,
    name: liveTypingName,
  });
  const { name: delayedDisplayName, count: delayedCount } = useMemo(() => {
    if (!delayedCharacterInfo) return { name: "", count: 1 };
    const ids = delayedCharacterInfo.characterIds ?? [];
    const namesFromIds = ids
      .map((id) => characterMap.get(id)?.name)
      .filter((name): name is string => typeof name === "string" && name.trim().length > 0);
    const joined = (names: string[]) => ({ name: names.join(", "), count: names.length });
    if (namesFromIds.length > 0 && namesFromIds.length === ids.length) return joined(namesFromIds);

    const namesFromEvent = (delayedCharacterInfo.characterNames ?? []).filter(
      (name): name is string => typeof name === "string" && name.trim().length > 0,
    );
    const usefulEventNames = namesFromEvent.filter((name) => {
      const normalized = normalizeTextForMatch(name);
      return normalized !== "character" && normalized !== "characters";
    });
    if (usefulEventNames.length > 0) return joined(usefulEventNames);
    if (namesFromIds.length > 0) return joined(namesFromIds);
    const fallbackName = delayedCharacterInfo.name?.trim() ?? "";
    const normalizedFallbackName = normalizeTextForMatch(fallbackName);
    if (fallbackName && normalizedFallbackName !== "character" && normalizedFallbackName !== "characters") {
      // use-generate joins the event's own names into this one, so they are the people it shows.
      return { name: fallbackName, count: Math.max(1, namesFromEvent.length) };
    }
    return { name: localizeUi("ui.chat.chatarea.characterFallback"), count: 1 };
  }, [characterMap, delayedCharacterInfo, localizeUi]);
  // Single typer → tag the typing row so exclusive-mode card CSS can target it via
  // `[data-card-css="<id>"] .mari-typing-*`. Multiple/unknown typers stay untagged.
  const typingCardCssId = isGroupConversation
    ? undefined
    : (streamingCharacterId ?? (chatCharIds.length === 1 ? chatCharIds[0] : undefined));

  // Track whether the current generation has produced any content. When the stream
  // buffer clears (stream finished) but isStreaming hasn't cleared yet, this ref lets
  // us hide draft rows immediately so the real updated message shows without a flash.
  const streamHadContentRef = useRef(false);
  useEffect(() => {
    if (!hasLiveStream) {
      streamHadContentRef.current = false;
      return;
    }
    if (hasStreamContent) streamHadContentRef.current = true;
  }, [hasLiveStream, hasStreamContent]);
  const isStreamWindingDown =
    hasLiveStream && conversationMessageStyle === "bubble" && !hasStreamContent && streamHadContentRef.current;

  const shouldRenderLiveStreamMessage =
    hasLiveStream &&
    !delayedCharacterInfo &&
    !regenerateMessageId &&
    !isStreamWindingDown &&
    (conversationMessageStyle === "bubble" || hasStreamContent);
  const overhaulActive = useOverhaulActive();
  const showTypingIndicator =
    hasLiveStream && !delayedCharacterInfo && !hasStreamContent && conversationMessageStyle !== "bubble";

  // Per-scheme conversation gradient from settings. When a scheme's values are
  // still the defaults, use CSS variables so visual themes can override the
  // default stops without collapsing Marinara's two-color background.
  const convoGradient = useUIStore((s) => s.convoGradient);
  const theme = useUIStore((s) => s.theme);
  const chatBackground = useUIStore((s) => s.chatBackground);
  const chatBackgroundBlur = useUIStore((s) => s.chatBackgroundBlur);
  const conversationBackgroundImageOpacity = useUIStore((s) => s.conversationBackgroundImageOpacity);
  const conversationBubbleWidthPercent = useUIStore((s) => s.conversationBubbleWidthPercent);
  const conversationMessageBoxWidthPercent = useUIStore((s) => s.conversationMessageBoxWidthPercent);
  const reduceAmbientEffects = useReducedAmbientEffects();
  const gradientStyle = useMemo(() => {
    const g = convoGradient[theme];
    const defaults = DEFAULT_CONVO_GRADIENT[theme];
    if (g.from === defaults.from && g.to === defaults.to) {
      return {
        background: `linear-gradient(135deg, var(--marinara-conversation-gradient-from, ${g.from}), var(--marinara-conversation-gradient-to, ${g.to}))`,
      };
    }
    return { background: `linear-gradient(135deg, ${g.from}, ${g.to})` };
  }, [convoGradient, theme]);
  const transcriptHeadingId = useId();
  const transcriptName = useChatStore((s) => (s.activeChat?.id === chatId ? s.activeChat.name : null));
  const hasAutonomousMessaging = !!chatMeta.autonomousMessages || !!chatMeta.characterExchanges;
  const callsPackage = installedCapabilities.find(
    (item) =>
      item.status === "active" && item.manifest.kind.includes("conversation-calls") && item.manifest.entrypoints.client,
  );
  const callCapabilityProps = {
    chatId,
    metadata: chatMeta,
    characterMap,
    chatCharIds,
    personaInfo,
    toolbarButtonClass: getChatToolbarButtonClass({ sizeClassName: CHAT_TOOLBAR_OVERFLOW_BUTTON_SIZE_CLASS }),
  };
  const conversationSurfacePackages = selectConversationSurfacePackages(installedCapabilities, chatMeta);
  const conversationCapabilityProps = { chatId, metadata: chatMeta, characterMap, chatCharIds, personaInfo };
  // Like the Roleplay strip, the see-through header lets touches through to the transcript except on its controls.
  const renderHeader = () => (
    <div
      className="pointer-events-none sticky top-0 z-30 flex items-center justify-between px-4 py-2"
      data-mari-part="chat-header"
      data-chat-mode="conversation"
    >
      <div data-conversation-header-identity className="pointer-events-auto flex min-w-0 items-center gap-1.5">
        <ConversationPresenceCard
          chatId={chatId}
          chatMeta={chatMeta}
          chatCharIds={chatCharIds}
          characterMap={characterMap}
          messages={messages}
          onOpenSettings={onOpenSettings}
          onOpenScheduleEditor={onOpenScheduleEditor}
        />
        {callsPackage && (
          <span data-chat-help="call" className="contents">
            <CapabilityElement
              packageId={callsPackage.id}
              view="toolbar"
              capabilityProps={callCapabilityProps}
              // ponytail: This direct-child size bridge supports Calls <=1.0.11; remove it once 1.0.12 is the minimum.
              className="contents [&>button]:h-8! [&>button]:w-8! max-md:[&>button]:h-9! max-md:[&>button]:w-9!"
            />
          </span>
        )}
      </div>
      {/* Chat Settings, the connected chat and package toolbars sit in the topbar and in bubbles. */}
    </div>
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [mobileHistoryComposerCollapsed, setMobileHistoryComposerCollapsed] = useState(false);
  const { map: conversationEmojiMap } = useConversationCustomEmojis();
  const { map: conversationStickerMap } = useConversationCustomStickers();
  const loadMorePlaceRef = useRef<TranscriptPlace | null>(null);
  const isLoadingMoreRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const userScrolledAwayRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const composerScrollTopRef = useRef(0);
  const userScrolledAtRef = useRef(0);
  const openedAtBottomChatIdRef = useRef<string | null>(null);
  const gotoRequest = useChatStore((state) => state.gotoRequest);
  const streamScrollFrameRef = useRef(0);
  const keyboardOpen = useChatKeyboardOpen();
  const composerFocused = useChatComposerFocused();
  const shouldKeepMobileComposerOpen =
    keyboardOpen || composerFocused || hasLiveStream || hasDraftInput || isFetchingNextPage;

  const scrollToMessagesBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    if (hasActiveTextSelection()) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: scrollBehavior(behavior) });
      return;
    }
    messagesEndRef.current?.scrollIntoView({ behavior: scrollBehavior(behavior) });
  }, []);
  const scheduleStreamScrollToBottom = useCallback(() => {
    if (streamScrollFrameRef.current) return;
    streamScrollFrameRef.current = requestAnimationFrame(() => {
      streamScrollFrameRef.current = 0;
      if (isLoadingMoreRef.current || !isNearBottomRef.current || userScrolledAwayRef.current) return;
      scrollToMessagesBottom("auto");
    });
  }, [scrollToMessagesBottom]);
  useEffect(
    () => () => {
      if (streamScrollFrameRef.current) cancelAnimationFrame(streamScrollFrameRef.current);
    },
    [],
  );

  useKeepLatestChatMessageVisible(scrollRef, scrollToMessagesBottom);
  useChatRowsMeasured(scrollRef);
  const followOpeningScroll = useChatOpeningScroll(
    gotoRequest?.chatId === chatId ? null : chatId,
    scrollRef,
    scrollToMessagesBottom,
  );

  // On the newest message through rotations and late size changes, with Jump to latest while away from it.
  const stickToBottom = useChatStickToBottom(scrollRef, { chatId });

  useEffect(() => {
    if (shouldKeepMobileComposerOpen) setMobileHistoryComposerCollapsed(false);
  }, [shouldKeepMobileComposerOpen]);

  // Scroll tracking
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const nearBottom = distFromBottom < 150;
      const currentTop = el.scrollTop;
      const previousComposerTop = composerScrollTopRef.current;
      const isMobile = matchesMediaQuery(PHONE_LAYOUT_QUERY);
      const composerHasFocus = document.activeElement?.matches("[data-chat-composer]") === true;
      if (!isMobile || shouldKeepMobileComposerOpen || composerHasFocus || nearBottom) {
        setMobileHistoryComposerCollapsed(false);
      } else if (currentTop > previousComposerTop + 18) {
        setMobileHistoryComposerCollapsed(false);
      } else if (currentTop < previousComposerTop - 12 && distFromBottom > 180) {
        setMobileHistoryComposerCollapsed(true);
      }
      composerScrollTopRef.current = currentTop;
      if (hasLiveStream && el.scrollTop < lastScrollTopRef.current - 10) {
        userScrolledAwayRef.current = true;
      }
      // Re-engage auto-scroll when the user returns to the bottom,
      // but only if enough time has passed since their last wheel/touch
      // input. Without this cooldown, in-flight smooth-scroll animations
      // fire scroll events that immediately re-engage auto-scroll.
      if (nearBottom && Date.now() - userScrolledAtRef.current > 300) {
        userScrolledAwayRef.current = false;
      }
      lastScrollTopRef.current = el.scrollTop;
      isNearBottomRef.current = nearBottom;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    const onUserScroll = () => {
      if (hasLiveStream) {
        userScrolledAwayRef.current = true;
        userScrolledAtRef.current = Date.now();
      }
    };
    el.addEventListener("wheel", onUserScroll, { passive: true });
    el.addEventListener("touchmove", onUserScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onUserScroll);
      el.removeEventListener("touchmove", onUserScroll);
    };
  }, [hasLiveStream, shouldKeepMobileComposerOpen]);

  useEffect(() => {
    if (!hasLiveStream) userScrolledAwayRef.current = false;
  }, [hasLiveStream]);

  // Auto-scroll on new messages / streaming / staggered reveals
  const newestMsgId = messages?.[messages.length - 1]?.id;
  const isOptimistic = newestMsgId?.startsWith("__optimistic_");
  useEffect(() => {
    if (isLoadingMoreRef.current) return;
    // Always scroll when the user just sent a message (optimistic msg)
    if (isOptimistic) {
      scrollToMessagesBottom("smooth");
    } else if (isNearBottomRef.current && !userScrolledAwayRef.current) {
      if (hasLiveStream) scheduleStreamScrollToBottom();
      else scrollToMessagesBottom("smooth");
    }
  }, [
    newestMsgId,
    hasStreamContent,
    hasLiveStream,
    delayedCharacterInfo,
    typingCharacterName,
    isOptimistic,
    scheduleStreamScrollToBottom,
    scrollToMessagesBottom,
  ]);

  // Preserve scroll on load-more
  useLayoutEffect(() => {
    if (!isLoadingMoreRef.current || !scrollRef.current) return;
    if (isFetchingNextPage) {
      loadMorePlaceRef.current = passTranscriptPlaceholders(scrollRef.current, loadMorePlaceRef.current);
      return;
    }
    keepTranscriptPlace(scrollRef.current, loadMorePlaceRef.current);
    isLoadingMoreRef.current = false;
  }, [pageCount, isFetchingNextPage]);

  const handleLoadMore = useCallback(() => {
    if (!scrollRef.current || !hasNextPage || isFetchingNextPage) return;
    loadMorePlaceRef.current = markTranscriptPlace(scrollRef.current);
    isLoadingMoreRef.current = true;
    fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const [transcriptWindowStart, setTranscriptWindowStart] = useState<number | null>(null);

  useLayoutEffect(() => {
    setTranscriptWindowStart(null);
    openedAtBottomChatIdRef.current = null;
  }, [chatId]);

  const messagesPerPage = useUIStore((s) => s.messagesPerPage);
  const maxMountedMessages = resolveTranscriptRenderWindowSize(messagesPerPage);
  // The window size follows the "Messages per page" setting, which can change while
  // this chat stays mounted. A pinned start index is relative to the old size, so
  // re-anchor to the latest messages the same way a chat switch does.
  useLayoutEffect(() => {
    setTranscriptWindowStart(null);
  }, [maxMountedMessages]);
  // Opening a chat mounts its newest rows first, then the older loaded ones (use-staged-transcript.ts).
  const stagedCap = useStagedTranscriptCap(
    chatId,
    messages?.length ?? 0,
    transcriptWindowStart !== null || gotoRequest?.chatId === chatId || Boolean(multiSelectMode),
  );
  const staging = stagedCap !== null;
  // A pinned window is an index, so move it with an older page that lands before it: the reader keeps their place.
  const oldestMessageId = messages?.[0]?.id;
  const [knownOldestId, setKnownOldestId] = useState(oldestMessageId);
  if (oldestMessageId !== knownOldestId) {
    setKnownOldestId(oldestMessageId);
    const added = messages?.findIndex((message) => message.id === knownOldestId) ?? -1;
    if (added > 0) setTranscriptWindowStart((start) => (start === null ? null : start + added));
  }
  const transcriptWindow = useMemo(
    () =>
      getTranscriptRenderWindow(messages, {
        maxMountedMessages:
          stagedCap === null ? maxMountedMessages : Math.min(stagedCap, maxMountedMessages ?? stagedCap),
        startIndex: transcriptWindowStart,
      }),
    [maxMountedMessages, messages, stagedCap, transcriptWindowStart],
  );
  // ChatArea clears the request after scrolling; only reveal its transcript window once.
  const handledTranscriptGotoRef = useRef<typeof gotoRequest>(null);

  useLayoutEffect(() => {
    handledTranscriptGotoRef.current = null;
  }, [chatId]);

  useLayoutEffect(() => {
    if (
      !gotoRequest ||
      gotoRequest.chatId !== chatId ||
      !messages ||
      handledTranscriptGotoRef.current === gotoRequest
    ) {
      return;
    }
    const loadedMessageOffset = totalMessageCount - messages.length;
    const localIndex = gotoRequest.messageNumber - 1 - loadedMessageOffset;
    if (localIndex >= 0 && localIndex < messages.length) {
      handledTranscriptGotoRef.current = gotoRequest;
      setTranscriptWindowStart(localIndex);
    }
  }, [chatId, gotoRequest, messages, totalMessageCount]);

  const showOlderTranscriptMessages = useCallback(
    (step = TRANSCRIPT_RENDER_WINDOW_STEP) => {
      setTranscriptWindowStart((current) => {
        const start = current ?? transcriptWindow.startIndex;
        return Math.max(0, start - step);
      });
    },
    [transcriptWindow.startIndex],
  );

  const showNewerTranscriptMessages = useCallback(() => {
    setTranscriptWindowStart((current) => {
      const start = current ?? transcriptWindow.startIndex;
      return Math.min(transcriptWindow.latestStartIndex, start + TRANSCRIPT_RENDER_WINDOW_STEP);
    });
  }, [transcriptWindow.latestStartIndex, transcriptWindow.startIndex]);

  const jumpToLatestTranscriptMessages = useCallback(() => {
    setTranscriptWindowStart(null);
  }, []);

  useLayoutEffect(() => {
    if (!chatId || isFetchingNextPage || isLoadingMoreRef.current) return;
    if (openedAtBottomChatIdRef.current === chatId) return;
    if (!messages || (isLoading && messages.length === 0)) return;
    if (transcriptWindow.hiddenAfterCount > 0) return;
    // A pending jump-to-message owns the initial scroll position. With an
    // unbounded render window nothing is ever hidden after the target, so the
    // hidden-after guard alone no longer defers to the jump. Only treat the chat
    // as opened once the target is loaded (ChatArea scrolls to it in that same
    // commit); a target that is still being paged in, out of range, or
    // unreachable leaves this effect retryable so the chat still opens at the
    // bottom once the request clears.
    if (gotoRequest && gotoRequest.chatId === chatId) {
      const loadedMessageOffset = totalMessageCount - (messages?.length ?? 0);
      const localIndex = gotoRequest.messageNumber - 1 - loadedMessageOffset;
      if (messages && localIndex >= 0 && localIndex < messages.length) {
        openedAtBottomChatIdRef.current = chatId;
      }
      return;
    }

    const openAtBottom = () => {
      if (hasActiveTextSelection()) return;
      document.removeEventListener("selectionchange", openAtBottom);
      openedAtBottomChatIdRef.current = chatId;
      userScrolledAwayRef.current = false;
      isNearBottomRef.current = true;
      followOpeningScroll();
    };
    document.addEventListener("selectionchange", openAtBottom);
    openAtBottom();
    return () => document.removeEventListener("selectionchange", openAtBottom);
  }, [
    chatId,
    gotoRequest,
    isFetchingNextPage,
    isLoading,
    messages,
    followOpeningScroll,
    totalMessageCount,
    transcriptWindow.hiddenAfterCount,
  ]);

  // Build message list with day separators
  // Assistant multi-line reveal is presentation-only: a real message can carry
  // display parts, but actions/edit/delete/regenerate still target one message.
  // Strip leaked timestamps like [16:08] or [18.03.2026] from assistant content.
  // Shared with the server (reaction segment-index resolution segments the same
  // stripped shape) — don't reintroduce a local variant.
  const stripTimestamps = stripLeadingMessageTimestamps;

  const renderedItems = useMemo(() => {
    const visibleMessages = transcriptWindow.messages;
    if (!messages || !visibleMessages) return [];
    // Offset so message numbers reflect absolute position in the full chat history,
    // not just the position within the paginated and mounted render windows.
    const messageOffset = totalMessageCount - messages.length + transcriptWindow.startIndex;
    const items: Array<
      | { type: "separator"; key: string; label: string }
      | {
          type: "message";
          key: string;
          msg: Message;
          isGrouped: boolean;
          index: number;
          contentParts?: ConversationMessagePart[];
          groupSegmentCount?: number;
          rawContent?: string;
          bubbleGroupPosition: "single" | "first" | "middle" | "last";
        }
    > = [];
    let lastDay = "";
    for (let i = 0; i < visibleMessages.length; i++) {
      const msg = visibleMessages[i]!;
      if (isHiddenFromUser(msg)) continue;
      const day = getDayKey(msg.createdAt);
      if (day !== lastDay) {
        items.push({ type: "separator", key: `sep-${day}`, label: formatDaySeparator(msg.createdAt, locale) });
        lastDay = day;
      }
      const prev = i > 0 ? visibleMessages[i - 1]! : null;
      const next = i < visibleMessages.length - 1 ? visibleMessages[i + 1]! : null;
      // Break grouping if >5 minutes apart (like Discord)
      const TIME_GAP_MS = 5 * 60 * 1000;
      const isGroupedWith = (current: Message, other: Message | null, currentIsAfterOther: boolean) => {
        if (!other || isHiddenFromUser(other)) return false;
        const currentTime = new Date(current.createdAt).getTime();
        const otherTime = new Date(other.createdAt).getTime();
        const timeGap = currentIsAfterOther ? currentTime - otherTime : otherTime - currentTime;
        if (timeGap > TIME_GAP_MS) return false;
        if (
          current.role !== other.role ||
          current.characterId !== other.characterId ||
          getDayKey(other.createdAt) !== day
        ) {
          return false;
        }
        const currentHiddenFromAI = getMessageExtraRecord(current).hiddenFromAI === true;
        const otherHiddenFromAI = getMessageExtraRecord(other).hiddenFromAI === true;
        if (currentHiddenFromAI !== otherHiddenFromAI) return false;
        if (current.role === "user" && other.role === "user") {
          const currentExtra = getMessageExtraRecord(current);
          const otherExtra = getMessageExtraRecord(other);
          const currentId = (currentExtra.personaSnapshot as { personaId?: unknown } | undefined)?.personaId;
          const otherId = (otherExtra.personaSnapshot as { personaId?: unknown } | undefined)?.personaId;
          if (currentId && otherId && currentId !== otherId) return false;
        }
        return true;
      };
      const grouped = isGroupedWith(msg, prev, true);
      const nextGrouped = isGroupedWith(msg, next, false);
      const bubbleGroupPosition = grouped ? (nextGrouped ? "middle" : "last") : nextGrouped ? "first" : "single";

      const knownNames = getKnownChatMemberNames(characterMap, chatCharIds);
      const groupingContent = msg.role === "assistant" && msg.content ? stripTimestamps(msg.content) : msg.content;
      const groupSegmentCount =
        msg.role === "assistant" && groupingContent ? getGroupedSegmentCount(groupingContent, knownNames) : 0;
      const hasGroupFormat =
        groupingContent.includes("<speaker=") ||
        groupSegmentCount > 0 ||
        hasNamePrefixFormat(groupingContent, knownNames);
      let contentParts: ConversationMessagePart[] | undefined;
      if (conversationMessageStyle === "classic" && msg.role === "assistant" && msg.content && !hasGroupFormat) {
        const cleaned = stripTimestamps(msg.content);
        // Strip lines that are just the character's name (LLM prefixing in group individual mode)
        const charName = msg.characterId ? characterMap.get(msg.characterId)?.name : null;
        const lines = splitAssistantContentLines(cleaned, charName);
        if (lines.length > 1) {
          contentParts = chunkAssistantMarkdownBlocks(lines);
        }
      }

      // For assistant messages, also strip timestamps and character name prefix
      let displayContent = msg.role === "assistant" && msg.content ? stripTimestamps(msg.content) : msg.content;
      if (msg.role === "assistant" && msg.characterId) {
        const cName = characterMap.get(msg.characterId)?.name;
        if (cName) {
          // Strip leading "CharacterName\n" or "CharacterName:\n" prefix
          const nameRe = new RegExp(`^\\s*${cName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:?\\s*\\n`, "i");
          displayContent = displayContent.replace(nameRe, "");
        }
      }
      const displayMsg = displayContent !== msg.content ? { ...msg, content: displayContent } : msg;
      items.push({
        type: "message",
        key: msg.id,
        msg: displayMsg,
        isGrouped: grouped,
        index: messageOffset + i,
        contentParts,
        groupSegmentCount,
        rawContent: displayContent !== msg.content ? msg.content : undefined,
        bubbleGroupPosition,
      });
    }
    return items;
  }, [
    messages,
    transcriptWindow.messages,
    transcriptWindow.startIndex,
    characterMap,
    chatCharIds,
    totalMessageCount,
    conversationMessageStyle,
    stripTimestamps,
    locale,
  ]);

  const liveStreamCharacterId = streamingCharacterId ?? (chatCharIds.length === 1 ? chatCharIds[0]! : null);
  const liveStreamMessage = useMemo<Message | null>(() => {
    if (!shouldRenderLiveStreamMessage) return null;
    return {
      id: "__conversation_live_stream__",
      chatId,
      role: "assistant",
      characterId: liveStreamCharacterId,
      content: "",
      activeSwipeIndex: 0,
      swipeCount: 0,
      createdAt: new Date().toISOString(),
      extra: {
        displayText: null,
        isGenerated: true,
        tokenCount: null,
        generationInfo: null,
      },
    };
  }, [chatId, liveStreamCharacterId, shouldRenderLiveStreamMessage]);

  // Key the preview by speaker as well as message. A group turn clears the buffer
  // and switches speakers together, and each speaker starts a new bubble.
  const renderDraft = (message: Message, depth: number) => (
    <ConversationRow
      key={`${chatId}:${message.id}:${liveStreamCharacterId}:${conversationMessageStyle}`}
      message={message as any}
      onStreamUpdate={scheduleStreamScrollToBottom}
      speakerName={liveStreamCharacterId ? characterMap.get(liveStreamCharacterId)?.name : undefined}
      draft
      isGrouped={false}
      hideActions
      onDelete={onDelete}
      onRegenerate={onRegenerate}
      onEdit={onEdit}
      onSetActiveSwipe={onSetActiveSwipe}
      onToggleHiddenFromAI={onToggleHiddenFromAI}
      onPeekPrompt={onPeekPrompt}
      isLastAssistantMessage={false}
      characterMap={characterMap}
      personaInfo={personaInfo as any}
      emojiMap={conversationEmojiMap}
      stickerMap={conversationStickerMap}
      chatCharacterIds={chatCharIds}
      messageDepth={depth}
      hasDraftInput={hasDraftInput}
      messageStyle={conversationMessageStyle}
      bubbleGroupPosition="single"
      translationDisplayOnly={chatMeta.translationDisplayOnly === true}
    />
  );

  // Staggered reveal for assistant display parts
  // Reveal chunks inside one real message so Classic gets cadence without fake rows.
  const [visiblePartCounts, setVisiblePartCounts] = useState<Record<string, number>>({});
  const [visibleSegmentCounts, setVisibleSegmentCounts] = useState<Record<string, number>>({});
  const renderedMessageKeysRef = useRef<Set<string>>(new Set());
  const prevRenderedKeysRef = useRef<Set<string>>(new Set());
  // Track whether the initial data load has settled. Until it has, we treat
  // all arriving keys as "already seen" so re-mounting the component (or the
  // first async page of messages landing) never replays stagger/sounds.
  const initialLoadSettledRef = useRef(false);
  // Keep a persistent set of message keys we've already processed across
  // component remounts. This prevents sounds/stagger replaying when the user
  // navigates away and comes back to the same chat.
  const globalSeenKeysRef = useRef(globalSeenKeys);
  const pendingPostProcessingKeysRef = useRef<Set<string>>(new Set());
  // Persist stagger timers in a ref so they survive effect re-runs caused by
  // query refetches arriving shortly after the initial message_saved upsert.
  const staggerTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>[]>>({});
  // Each staggered message's full count, so Stop can show the rest at once.
  const staggerTargetsRef = useRef<Record<string, { kind: "part" | "segment"; count: number }>>({});
  // The message box keeps Stop while lines still wait to show (p11-04).
  const syncRevealing = useCallback(() => {
    useConversationRevealStore.getState().setRevealing(chatId, Object.keys(staggerTimersRef.current).length > 0);
  }, [chatId]);

  // Reset stagger state when the active chat changes so no cross-chat leakage
  const prevChatIdRef = useRef(chatId);
  if (prevChatIdRef.current !== chatId) {
    prevChatIdRef.current = chatId;
    initialLoadSettledRef.current = false;
    prevRenderedKeysRef.current = new Set();
    renderedMessageKeysRef.current = new Set();
    pendingPostProcessingKeysRef.current = new Set();
    Object.values(staggerTimersRef.current).forEach((timers) => timers.forEach(clearTimeout));
    staggerTimersRef.current = {};
    staggerTargetsRef.current = {};
    setVisiblePartCounts({});
    setVisibleSegmentCounts({});
  }

  useLayoutEffect(() => {
    const messageItems = renderedItems.filter((item) => item.type === "message");
    const currentKeys = new Set(messageItems.map((item) => item.key));
    const pendingPostProcessingKeys = new Set(
      messageItems.filter((item) => messageHasPendingPostProcessing(item.msg)).map((item) => item.key),
    );
    renderedMessageKeysRef.current = currentKeys;
    for (const key of Object.keys(staggerTimersRef.current)) {
      if (!currentKeys.has(key)) {
        staggerTimersRef.current[key]?.forEach(clearTimeout);
        delete staggerTimersRef.current[key];
        delete staggerTargetsRef.current[key];
      }
    }
    syncRevealing();
    setVisiblePartCounts((prev) => {
      let changed = false;
      const next: Record<string, number> = {};
      for (const [key, count] of Object.entries(prev)) {
        if (currentKeys.has(key)) next[key] = count;
        else changed = true;
      }
      return changed ? next : prev;
    });
    setVisibleSegmentCounts((prev) => {
      let changed = false;
      const next: Record<string, number> = {};
      for (const [key, count] of Object.entries(prev)) {
        if (currentKeys.has(key)) next[key] = count;
        else changed = true;
      }
      return changed ? next : prev;
    });

    // On the very first render that has messages, just snapshot the keys and
    // mark the initial load as settled — don't stagger or play sounds.
    if (!initialLoadSettledRef.current) {
      if (currentKeys.size > 0) {
        prevRenderedKeysRef.current = currentKeys;
        // Mark all current keys as globally seen so remount won't replay them
        for (const item of messageItems) {
          if (!pendingPostProcessingKeys.has(item.key)) {
            rememberBoundedSetValue(globalSeenKeysRef.current, item.key, MAX_GLOBAL_SEEN_KEYS);
          }
        }
        pendingPostProcessingKeysRef.current = pendingPostProcessingKeys;
        initialLoadSettledRef.current = true;
      }
      return;
    }

    const prevKeys = prevRenderedKeysRef.current;
    const seenGlobal = globalSeenKeysRef.current;
    const now = Date.now();

    // Build a key → createdAt map for freshness checks.
    // Only messages created within the last 15 seconds are considered "live" —
    // older ones arrived via a cache refetch and should not trigger animation/sound.
    const FRESHNESS_MS = 15_000;
    const keyTimestampMap = new Map<string, number>();
    for (const item of renderedItems) {
      if (item.type === "message") {
        keyTimestampMap.set(item.key, new Date(item.msg.createdAt).getTime());
      }
    }

    const newPartMessages: Array<{ key: string; count: number }> = [];
    const newSegmentMessages: Array<{ key: string; count: number }> = [];
    let hasNewAssistantMessage = false;

    for (const item of messageItems) {
      const key = item.key;
      const isPendingPostProcessing = pendingPostProcessingKeys.has(key);
      if (isPendingPostProcessing) continue;
      const wasPendingPostProcessing = pendingPostProcessingKeysRef.current.has(key);
      if ((prevKeys.has(key) || seenGlobal.has(key)) && !wasPendingPostProcessing) continue;

      // Check if this message is fresh (created recently, meaning it was
      // generated while the user is actively in this chat)
      const ts = keyTimestampMap.get(key) ?? 0;
      const isFresh = wasPendingPostProcessing || now - ts < FRESHNESS_MS;

      if (!isFresh) {
        // Stale message from cache refetch — silently mark as seen, skip animation
        continue;
      }

      if (item.msg.role === "assistant") {
        hasNewAssistantMessage = true;
        const partCount = item.contentParts?.length ?? 0;
        if (partCount > 1) newPartMessages.push({ key, count: partCount });
        if (partCount <= 1 && item.groupSegmentCount && item.groupSegmentCount > 1) {
          newSegmentMessages.push({ key, count: item.groupSegmentCount });
        }
      }
    }

    // Mark all current keys as globally seen
    for (const item of messageItems) {
      if (!pendingPostProcessingKeys.has(item.key)) {
        rememberBoundedSetValue(seenGlobal, item.key, MAX_GLOBAL_SEEN_KEYS);
      }
    }
    prevRenderedKeysRef.current = currentKeys;
    pendingPostProcessingKeysRef.current = pendingPostProcessingKeys;

    // Play notification for the first new message appearance
    if (hasNewAssistantMessage) {
      const uiState = useUIStore.getState();
      playConfiguredNotificationPing(uiState.convoNotificationSound, uiState.notificationSoundsOnlyWhenUnfocused);
    }

    if (newPartMessages.length === 0 && newSegmentMessages.length === 0) return;

    for (const { key } of [...newPartMessages, ...newSegmentMessages]) {
      staggerTimersRef.current[key]?.forEach(clearTimeout);
      delete staggerTimersRef.current[key];
    }

    setVisiblePartCounts((prev) => {
      const next = { ...prev };
      for (const item of newPartMessages) next[item.key] = 1;
      return next;
    });
    setVisibleSegmentCounts((prev) => {
      const next = { ...prev };
      for (const item of newSegmentMessages) next[item.key] = 1;
      return next;
    });

    for (const { key, count } of newPartMessages) staggerTargetsRef.current[key] = { kind: "part", count };
    for (const { key, count } of newSegmentMessages) staggerTargetsRef.current[key] = { kind: "segment", count };
    newPartMessages.forEach(({ key, count }) => {
      for (let partIndex = 2; partIndex <= count; partIndex++) {
        const delay = (partIndex - 1) * 1500;
        const timer = setTimeout(() => {
          if (!renderedMessageKeysRef.current.has(key)) {
            staggerTimersRef.current[key]?.forEach(clearTimeout);
            delete staggerTimersRef.current[key];
            delete staggerTargetsRef.current[key];
            syncRevealing();
            // Reveal fully so an interrupted stagger never leaves the message
            // permanently truncated at a part boundary (#4039).
            setVisiblePartCounts((prev) => ({ ...prev, [key]: count }));
            return;
          }
          setVisiblePartCounts((prev) => ({ ...prev, [key]: partIndex }));
          const uiState = useUIStore.getState();
          playConfiguredNotificationPing(uiState.convoNotificationSound, uiState.notificationSoundsOnlyWhenUnfocused);
          staggerTimersRef.current[key] = (staggerTimersRef.current[key] ?? []).filter(
            (activeTimer) => activeTimer !== timer,
          );
          if (partIndex === count) {
            staggerTimersRef.current[key]?.forEach(clearTimeout);
            delete staggerTimersRef.current[key];
            delete staggerTargetsRef.current[key];
            syncRevealing();
          }
        }, delay);
        (staggerTimersRef.current[key] ??= []).push(timer);
      }
    });
    newSegmentMessages.forEach(({ key, count }) => {
      for (let segmentIndex = 2; segmentIndex <= count; segmentIndex++) {
        const delay = (segmentIndex - 1) * 1500;
        const timer = setTimeout(() => {
          if (!renderedMessageKeysRef.current.has(key)) {
            staggerTimersRef.current[key]?.forEach(clearTimeout);
            delete staggerTimersRef.current[key];
            delete staggerTargetsRef.current[key];
            syncRevealing();
            // Reveal fully so an interrupted stagger never leaves the message
            // permanently truncated at a speaker-segment boundary (#4039).
            setVisibleSegmentCounts((prev) => ({ ...prev, [key]: count }));
            return;
          }
          setVisibleSegmentCounts((prev) => ({ ...prev, [key]: segmentIndex }));
          const uiState = useUIStore.getState();
          playConfiguredNotificationPing(uiState.convoNotificationSound, uiState.notificationSoundsOnlyWhenUnfocused);
          staggerTimersRef.current[key] = (staggerTimersRef.current[key] ?? []).filter(
            (activeTimer) => activeTimer !== timer,
          );
          if (segmentIndex === count) {
            staggerTimersRef.current[key]?.forEach(clearTimeout);
            delete staggerTimersRef.current[key];
            delete staggerTargetsRef.current[key];
            syncRevealing();
          }
        }, delay);
        (staggerTimersRef.current[key] ??= []).push(timer);
      }
    });
    syncRevealing();
    // No cleanup return here — timers are managed via staggerTimersRef and
    // must survive effect re-runs caused by query refetches. Cleanup on
    // unmount is handled by a separate effect below.
  }, [renderedItems, syncRevealing]);

  // Leaving the chat (or closing it) ends its lines' wait: the next visit shows the message whole.
  useEffect(() => () => useConversationRevealStore.getState().setRevealing(chatId, false), [chatId]);

  // Stop: every line still waiting shows now, and no more appear one by one.
  const revealFlushRequest = useConversationRevealStore((state) => state.flushRequests[chatId] ?? 0);
  useEffect(() => {
    if (!revealFlushRequest) return;
    const targets = staggerTargetsRef.current;
    Object.values(staggerTimersRef.current).forEach((timers) => timers.forEach(clearTimeout));
    staggerTimersRef.current = {};
    staggerTargetsRef.current = {};
    const parts = Object.entries(targets).filter(([, target]) => target.kind === "part");
    const segments = Object.entries(targets).filter(([, target]) => target.kind === "segment");
    if (parts.length) {
      setVisiblePartCounts((prev) => ({ ...prev, ...Object.fromEntries(parts.map(([key, t]) => [key, t.count])) }));
    }
    if (segments.length) {
      setVisibleSegmentCounts((prev) => ({
        ...prev,
        ...Object.fromEntries(segments.map(([key, t]) => [key, t.count])),
      }));
    }
    syncRevealing();
  }, [revealFlushRequest, syncRevealing]);

  // Clean up stagger timers on unmount only (empty deps = unmount cleanup)
  useEffect(() => {
    return () => {
      Object.values(staggerTimersRef.current).forEach((timers) => timers.forEach(clearTimeout));
      staggerTimersRef.current = {};
      staggerTargetsRef.current = {};
    };
  }, []);

  // Auto-scroll when staggered parts are revealed
  useEffect(() => {
    if (!isLoadingMoreRef.current && isNearBottomRef.current && !userScrolledAwayRef.current) {
      scrollToMessagesBottom("smooth");
    }
  }, [scrollToMessagesBottom, visiblePartCounts, visibleSegmentCounts]);

  return (
    <div
      className="mari-chat-area mari-card-css relative flex flex-1 flex-col overflow-hidden"
      data-chat-mode="conversation"
      data-conversation-custom-bubble-width={conversationBubbleWidthPercent !== null || undefined}
      data-conversation-custom-message-box-width={conversationMessageBoxWidthPercent !== null || undefined}
      style={
        {
          ...gradientStyle,
          isolation: "isolate",
          // globals.css applies them on wide screens only. 100cqw is the chat pane (AppShell's mari-main container).
          ...(conversationBubbleWidthPercent !== null && {
            "--mari-conversation-custom-bubble-width": `${conversationBubbleWidthPercent}cqw`,
          }),
          ...(conversationMessageBoxWidthPercent !== null && {
            "--mari-conversation-custom-message-box-width": `${conversationMessageBoxWidthPercent}%`,
          }),
        } as CSSProperties
      }
    >
      {chatBackground ? (
        <div
          data-conversation-backdrop
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
          aria-hidden="true"
        >
          <ConversationBackground
            url={chatBackground}
            blurPx={chatBackgroundBlur}
            opacity={conversationBackgroundImageOpacity / 100}
            reduceMotion={reduceAmbientEffects}
          />
          <div
            data-conversation-background-gradient-veil
            className="pointer-events-none absolute inset-0"
            style={{ ...gradientStyle, opacity: 0.35 }}
          />
        </div>
      ) : null}
      {/* Messages scroll area */}
      {/* The scroll padding clears the see-through header, so messages scrolled or revealed to the top land below it. */}
      {/* ponytail: 4rem fits the one-row header (about 3.5rem on phones); measure it like Roleplay if it ever wraps. */}
      <div
        ref={scrollRef}
        data-chat-scroll
        data-chat-resource-drop-surface
        role="region"
        aria-labelledby={transcriptHeadingId}
        className="mari-messages-scroll flex-1 scroll-pt-16 overflow-y-auto overflow-x-hidden"
      >
        {/* QC Nov 22 AX4: a named region under a heading, not a live log (replies are announced once, by name). */}
        <h1 id={transcriptHeadingId} className="sr-only">
          {transcriptName?.trim() || localizeUi("chat.transcript.label")}
        </h1>
        {/* Floating header — character info + action buttons */}
        {renderHeader()}

        <HistoryPullLoader
          key={chatId}
          scrollRef={scrollRef}
          hiddenCount={staging ? 0 : transcriptWindow.hiddenBeforeCount}
          hasNextPage={!!hasNextPage && !staging}
          isFetching={!!isFetchingNextPage}
          isError={isFetchNextPageError}
          pageCount={pageCount}
          onLoad={transcriptWindow.hiddenBeforeCount > 0 ? showOlderTranscriptMessages : handleLoadMore}
        />

        {isLoading && (
          <div className="flex flex-col items-center gap-3 py-12">
            <Spinner size="lg" className="h-8 w-8 text-[var(--muted-foreground)]/60" />
          </div>
        )}

        {/* Welcome message at the start of a conversation */}
        {!isLoading && !hasNextPage && messages && messages.length === 0 && (
          <div className="px-4 pt-2">
            {(() => {
              const names = chatCharIds.map((id) => characterMap.get(id)?.name).filter(Boolean) as string[];
              // Nobody picked yet: say so, instead of "your conversation with this group" (QC panel 7 p11-17).
              if (names.length === 0)
                return (
                  <p className="text-xs text-[var(--marinara-chat-chrome-panel-muted)]">
                    {localizeUi("ui.chat.conversationview.noCharactersYet")}
                  </p>
                );
              return (
                <p className="text-xs text-[var(--marinara-chat-chrome-panel-muted)]">
                  {localizeUi("ui.chat.conversationview.thisIsTheStartOfYourConversationWith")}{" "}
                  <span className="font-medium text-[var(--marinara-chat-chrome-panel-title)]">
                    {names.length === 1 ? names[0] : names.slice(0, -1).join(", ") + " & " + names[names.length - 1]}
                  </span>
                  {localizeUi("ui.chat.conversationview.sayHi")}
                </p>
              );
            })()}
          </div>
        )}

        {/* Messages with day separators */}
        {renderedItems.map((item) => {
          if (item.type === "separator") {
            return (
              <div key={item.key} className="relative my-4 flex items-center px-4">
                <div className="flex-1 border-t border-[var(--border)]/40" />
                <span className="mari-conversation-transcript-chrome-text mx-4 text-[0.6875rem] font-semibold">
                  {item.label}
                </span>
                <div className="flex-1 border-t border-[var(--border)]/40" />
              </div>
            );
          }

          const { msg, isGrouped } = item;
          const isRegenerating = hasLiveStream && regenerateMessageId === msg.id;
          const isBubbleRegenerating = isRegenerating && conversationMessageStyle === "bubble";
          // Classic streams the new swipe in place. Bubble keeps the saved swipe
          // visible alongside a separate draft until the replacement arrives.
          const streamInPlace = isRegenerating && !isBubbleRegenerating;
          const contentParts = isRegenerating ? undefined : item.contentParts;
          const visiblePartCount = contentParts ? (visiblePartCounts[item.key] ?? contentParts.length) : undefined;
          const visibleSegmentCount =
            !contentParts && item.groupSegmentCount && item.groupSegmentCount > 1
              ? (visibleSegmentCounts[item.key] ?? item.groupSegmentCount)
              : undefined;
          const messageDepth = Math.max(0, totalMessageCount - 1 - item.index);
          const regenerationDraftMessage =
            isBubbleRegenerating && !isStreamWindingDown
              ? ({
                  ...msg,
                  id: `__conversation_regeneration_stream__${msg.id}`,
                  content: "",
                  activeSwipeIndex: 0,
                  swipeCount: 0,
                  extra: {
                    ...(typeof msg.extra === "string" ? JSON.parse(msg.extra) : (msg.extra ?? {})),
                    displayText: null,
                  },
                } as Message)
              : null;

          return (
            <Fragment key={item.key}>
              <ConversationRow
                key={msg.id}
                message={msg as any}
                onStreamUpdate={streamInPlace ? scheduleStreamScrollToBottom : undefined}
                thinkingLabel={streamInPlace ? localizeUi("chat.message.thinking") : undefined}
                isGrouped={isGrouped}
                onDelete={onDelete}
                onRegenerate={onRegenerate}
                onEdit={onEdit}
                failedReply={msg.id === failedReplyMessageId}
                failedReplyReason={failedReplyReason}
                onRetryFailedReply={onRetryFailedReply}
                replyCheckup={msg.id === replyCheckupMessageId ? replyCheckup : undefined}
                onSetActiveSwipe={onSetActiveSwipe}
                onToggleHiddenFromAI={onToggleHiddenFromAI}
                onPeekPrompt={onPeekPrompt}
                isLastAssistantMessage={msg.id === lastAssistantMessageId}
                characterMap={characterMap}
                personaInfo={personaInfo as any}
                emojiMap={conversationEmojiMap}
                stickerMap={conversationStickerMap}
                chatCharacterIds={chatCharIds}
                messageIndex={item.index + 1}
                messageOrderIndex={item.index}
                messageDepth={messageDepth}
                multiSelectMode={multiSelectMode}
                isSelected={selectedMessageIds?.has(msg.id)}
                onToggleSelect={onToggleSelectMessage}
                hasDraftInput={hasDraftInput}
                onBranch={onBranch}
                messageStyle={conversationMessageStyle}
                contentParts={contentParts}
                visiblePartCount={visiblePartCount}
                visibleSegmentCount={visibleSegmentCount}
                bubbleGroupPosition={item.bubbleGroupPosition}
                originalContent={item.rawContent}
                translationDisplayOnly={chatMeta.translationDisplayOnly === true}
              />
              {regenerationDraftMessage && renderDraft(regenerationDraftMessage, messageDepth)}
            </Fragment>
          );
        })}

        {liveStreamMessage && renderDraft(liveStreamMessage, 0)}

        <TranscriptWindowControls
          hiddenAfterCount={transcriptWindow.hiddenAfterCount}
          onShowNewer={transcriptWindow.hiddenAfterCount > 0 ? showNewerTranscriptMessages : undefined}
          onJumpToLatest={transcriptWindow.hiddenAfterCount > 0 ? jumpToLatestTranscriptMessages : undefined}
        />

        {/* Delayed indicator (DND/idle — waiting for character to become available), with Get reply now (#10980) */}
        {delayedCharacterInfo && hasLiveStream && !hasStreamContent && (
          <ConversationReplyNowRow
            waiting
            title={
              delayedCharacterInfo.status === "dnd"
                ? localizeUi("ui.chat.conversationview.busyRepliesLater", {
                    count: delayedCount,
                    name: delayedDisplayName,
                  })
                : localizeUi("ui.chat.conversationview.awayRepliesSoon", {
                    count: delayedCount,
                    name: delayedDisplayName,
                  })
            }
            pending={!!delayedReplyNow.activeReply}
            onReplyNow={() => {
              const ids = delayedReplyNow.delayedInfo?.characterIds ?? [];
              void delayedReplyNow.replyNow(ids.length === 1 ? ids[0]! : null);
            }}
          />
        )}

        {/* Your last message, left unanswered by offline characters: Get reply now (#10980) */}
        {!hasLiveStream && lastTranscriptMessage?.role === "user" && (
          <ConversationOfflineReplyRow
            chatId={chatId}
            chatMeta={chatMeta}
            characterMap={characterMap}
            message={lastTranscriptMessage}
          />
        )}

        {/* Typing indicator — classic mode only; bubble regen uses the draft row instead */}
        {showTypingIndicator && !overhaulActive && (
          <div
            className="mari-typing-indicator flex items-center gap-2 px-4 py-1.5 text-[0.8125rem] text-[var(--text-secondary)]"
            data-typing-name={liveTypingName}
            data-card-css={typingCardCssId}
          >
            <PendingTypingDots
              className="mari-typing-dots gap-0.5"
              dotClassName="bg-[var(--text-secondary,currentColor)]"
              small
            />
            <span className="mari-typing-text italic">
              <RateLimitPause>{liveTypingText}</RateLimitPause>
            </span>
          </div>
        )}

        {/* Scene banner — inline at bottom of messages (origin variant only); hidden during a turn-game */}
        {sceneInfo?.variant === "origin" && (
          <SceneBanner
            variant="origin"
            sceneChatId={sceneInfo.sceneChatId}
            sceneChatName={sceneInfo.sceneChatName}
            repliesAllowed={sceneInfo.repliesAllowed}
          />
        )}

        <div ref={messagesEndRef} className="h-1" />
      </div>
      <PinnedImageOverlay activeChatId={chatId} />

      {/* Autonomous message toast notification */}
      {hasAutonomousMessaging && (
        <Suspense fallback={null}>
          <ConversationAutonomousEffects
            key={chatId}
            chatId={chatId}
            messages={messages}
            characterMap={characterMap}
            chatMeta={chatMeta}
          />
        </Suspense>
      )}

      {/* End Scene bar (above input) */}
      {sceneInfo?.variant === "scene" && sceneInfo.sceneChatId && onConcludeScene && (
        <EndSceneBar
          sceneChatId={sceneInfo.sceneChatId}
          originChatId={sceneInfo.originChatId}
          packageOrigin={sceneInfo.packageOrigin}
          onConclude={onConcludeScene}
          onAbandon={onAbandonScene}
        />
      )}

      {/* Downloaded games own their board and setup UI. The base client only provides stable slots. */}
      {turnGamePackages.map((game) => (
        <CapabilityElement key={`${game.id}-surface`} packageId={game.id} view="surface" capabilityProps={{ chatId }} />
      ))}
      {callsPackage && (
        <CapabilityElement
          packageId={callsPackage.id}
          view="surface"
          capabilityProps={callCapabilityProps}
          className="contents"
        />
      )}
      {conversationSurfacePackages.map((item) => (
        <CapabilityElement
          key={`${item.id}-conversation-surface`}
          packageId={item.id}
          view="surface"
          capabilityProps={conversationCapabilityProps}
          className="contents"
        />
      ))}
      {/* Setup modals mounted once here (stable position) so they never double-render.
          Keyed by chatId so their internal selection state resets on a chat switch
          (matches ConversationInput below) — otherwise stale selected ids would
          carry over into the next chat's setup. */}
      {/* Keys must be unique across this whole children list — ConversationInput
          below is also keyed by chatId, and duplicate sibling keys make React
          duplicate/orphan the setup modals (stuck un-closable "Start UNO"). */}
      <ConversationGamesPicker
        key={`games-${chatId}`}
        chatId={chatId}
        open={gamesPickerOpen}
        onClose={closeGamesPicker}
      />
      {gameSetup && turnGamePackages.some((game) => game.id === gameSetup.packageId) && (
        <CapabilityElement
          key={`${gameSetup.packageId}-setup-${chatId}`}
          packageId={gameSetup.packageId}
          view="setup"
          capabilityProps={{ chatId, open: true, onClose: closeGameSetup }}
        />
      )}

      {/* Jump to latest: just above the composer (and the typing line), centred over the messages. */}
      <div className="relative h-0">
        <ChatJumpToLatest shown={stickToBottom.away} onJump={stickToBottom.jumpToLatest} />
      </div>

      {/* UI overhaul: the typing line sits right above the input, like Discord, and keeps its space so nothing jumps. */}
      {overhaulActive && (
        <div className="ov-typing" aria-live="polite" aria-atomic="true">
          {hasLiveStream && !delayedCharacterInfo && !hasStreamContent ? (
            <>
              <PendingTypingDots className="mari-typing-dots gap-0.5" dotClassName="bg-[var(--text-secondary)]" small />
              <span>
                <Trans
                  i18nKey="ui.chat.conversationview.typingNamed"
                  count={liveTypingCount}
                  values={{ name: liveTypingName }}
                  components={{ b: <b /> }}
                />
              </span>
            </>
          ) : null}
        </div>
      )}

      {/* ── Input area ── */}
      <ConversationInput
        key={chatId}
        mobileHistoryCollapsed={mobileHistoryComposerCollapsed}
        onMobileHistoryCollapsedChange={setMobileHistoryComposerCollapsed}
        characterNames={characterNames}
        chatCharacters={chatCharIds
          .filter((id) => characterMap.has(id))
          .map((id) => {
            const info = characterMap.get(id)!;
            return {
              id,
              name: info.name,
              avatarUrl: info.avatarUrl ?? null,
              avatarCrop: info.avatarCrop ?? null,
              conversationStatus: info.conversationStatus,
              conversationActivity: info.conversationActivity,
            };
          })}
        onPeekPrompt={onPeekPrompt}
        onIllustrate={onIllustrate}
        onGenerateSelfie={onGenerateSelfie}
        onGenerateVideo={onGenerateVideo}
        personaName={personaInfo?.name ?? null}
      />
    </div>
  );
}
