import { useQueries, useQueryClient } from "@tanstack/react-query";
import { slugForCss } from "../../lib/message-hooks";
import { isDefaultChatBackground } from "../../lib/chat-background";
import { useReportChatArt } from "../../hooks/use-chat-theme";
import { useStagedTranscriptCap } from "../../hooks/use-staged-transcript";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { normalizeAdvancedMemorySettings, normalizeSemanticSummaryRetrievalSettings } from "@marinara-engine/shared";
import { toastError } from "../../lib/error-text";
import {
  Suspense,
  isValidElement,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { isMessageShadowedByLiveStream } from "../../lib/generation-stream-policy";
import { createLiveTextPacer } from "../../lib/stream-pacing";
import { splitRoleplayParagraphs } from "../../lib/roleplay-vn-paragraphs";
import { ROLEPLAY_TTS_PARAGRAPH_EVENT, type RoleplayTTSParagraphDetail } from "../../lib/roleplay-vn-tts";
import { ttsService } from "../../lib/tts-service";
import { usePendingMessageDeleteIds } from "../../hooks/use-chats";
import { usePageActivity } from "../../hooks/use-page-activity";
import { useChatGlide } from "../../hooks/use-chat-glide";
import {
  appendContinuationMessageContent,
  isLongTermMemoryChatSummaryPromptAllowed,
  mergedReplyRoster,
  STORYBOARD_AGENT_ID,
  type GameTurnStoryboard,
  type ChatSummaryEntry,
  type AdvancedMemoryJob,
  type MarkerConfig,
  type PromptGroup,
  type PromptSection,
  type SceneForkMode,
  type SpritePlacement,
  type SpriteSide,
  type WardrobeSpriteLink,
  type ChatSummaryContextSources,
} from "@marinara-engine/shared";
import {
  BookOpen,
  FileText,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  User,
  Puzzle,
  ScrollText,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { useRenderTimer } from "../../lib/perf-diagnostics";
import { playConfiguredNotificationPing } from "../../lib/notification-sound";
import { rememberBoundedSetValue } from "../../lib/bounded-set";
import { useChatContextMenuActions } from "./ChatContextQuickPickers";
import { messageHasPendingPostProcessing, parseMessageExtraRecord } from "../../lib/chat-message-extra";
import { normalizeSpriteExpressionMap } from "../../lib/sprite-expression-state";
import { isMessageHiddenFromUser } from "../../lib/chat-message-visibility";
import {
  getTranscriptRenderWindow,
  resolveTranscriptRenderWindowSize,
  TRANSCRIPT_RENDER_WINDOW_STEP,
} from "../../lib/transcript-render-window";
import {
  DEFAULT_ROLEPLAY_BACKGROUND_URL,
  ROLEPLAY_AVATAR_STYLES,
  selectRoleplayAvatarStyle,
  useUIStore,
} from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import {
  backgroundFileName,
  backgroundShowsTimeOfDay,
  backgroundShowsWeather,
  readChatBackground,
  useSceneShelter,
} from "../../hooks/use-scene-shelter";
import { useGameStateStore } from "../../stores/game-state.store";
import { useChatComposerFocused, useChatKeyboardOpen } from "../../hooks/use-visual-viewport-chat-bottom";
import { useChatRowsMeasured } from "../../hooks/use-chat-rows-measured";
import {
  activeChatSummaryCount,
  hasActiveChatSummaryContent,
  useActiveChatSummaries,
  useActiveLorebookEntries,
  useLorebooks,
} from "../../hooks/use-lorebooks";
import { requestChatSummaryOpen } from "../../lib/chat-floating-ui-events";
import { usePresetFull, usePresets } from "../../hooks/use-presets";
import { useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { CapabilityElement } from "../capabilities/CapabilityElement";
import { ChatMessage } from "./ChatMessage";
import { PendingTypingDots } from "./PendingTypingDots";
import { RateLimitPause } from "./RateLimitPause";
import { StoryPhoneScope } from "./StoryPhoneScope";
import { ChatInput } from "./ChatInput";
import { CyoaChoices } from "./CyoaChoices";
import { CHAT_CONTROL_WINDOW_IDS, ChatConnectedChatWindow, ChatControlWindow } from "./ChatControlWindow";
import { TrackerPanelBubble } from "./TrackerPanelBubble";
import { useOverhaulLook, useOverhaulMobile } from "../../stores/overhaul.store";
import { PHONE_BUBBLE_SIZE_PX, WINDOW_BUBBLE_SIZE_PX, WINDOW_MARGIN_PX } from "../../lib/floating-window-layout";
import { useMatchMedia } from "../../hooks/use-match-media";
import { CHAT_TOOLBAR_ICON_GAP_CLASS, getChatToolbarButtonClass } from "./ChatToolbarControls";
import { HISTORY_PAGER_BUTTON_CLASS, TranscriptWindowControls } from "./TranscriptWindowControls";
import { EndSceneBar } from "./SceneBanner";
import { ChatCommonOverlays, type ChatSettingsTools } from "./ChatCommonOverlays";
import { useProvideChatGalleryActions } from "../../hooks/use-chat-gallery-actions";
import { PinnedImageOverlay } from "./PinnedImageOverlay";
import { normalizeSpriteDisplayModes, type SpriteDisplayMode } from "./sprite-display-modes";
import { membersWithoutExpressions, splitReplyLastParts } from "./merged-avatar-roster";
import { spriteKeys, type SpriteInfo } from "../../hooks/use-characters";
import { api } from "../../lib/api-client";
import { chatAvatarParticipants } from "../../features/avatars/stage/avatar-stage-logic";
import { useChatAvatarAgentIds } from "../../features/avatars/stage/use-chat-avatar-agents";
import type {
  CharacterMap,
  ExpressionAvatarResolver,
  MessageSelectionToggle,
  MessageWithSwipes,
  PeekPromptData,
  PersonaInfo,
} from "./chat-area.types";
import { galleryKeys, type ChatImage } from "../../hooks/use-gallery";
import {
  gameStoryboardKeys,
  useGameChatStoryboards,
  useGenerateGameTurnStoryboard,
} from "../../hooks/use-game-storyboards";
import { Spinner } from "../ui/Spinner";
import { ReplyWritingStatus } from "./ReplyWritingStatus";
import { getBackgroundBlurStyle } from "../../lib/backgrounds";
import { ChatJumpToLatest } from "./ChatJumpToLatest";
import { useChatStickToBottom } from "../../hooks/use-chat-stick-to-bottom";

/** The VN page each message was left on (message id → paragraph, -1 = last), and the message each
 *  chat was left on (chat id → message id, "" = the newest reply). Kept in localStorage (theming
 *  round 6) so a reload or a chat switch opens where the reader was; the oldest entries drop off. */
// Last measured top/bottom chrome insets per layout. A chat opens with these written at once, so its first frame
// already sits where it will stay; without them Safari painted the messages a frame high (16 px default padding)
// and then dropped them into place when the observer's first report arrived (jitter, Nov 15 recording).
const lastChromeInsets = new Map<string, { top: number; bottom: number }>();

function writeChromeInsets(scrollElement: HTMLElement, top: number, bottom: number) {
  // The sprite column (SpriteOverlay's "column" layout) stands between the same top and bottom chrome.
  const roleplayRoot = scrollElement.closest<HTMLElement>('[data-chat-mode="roleplay"]');
  roleplayRoot?.style.setProperty("--mari-roleplay-chrome-top", `${top}px`);
  roleplayRoot?.style.setProperty("--mari-roleplay-chrome-bottom", `${bottom}px`);
  scrollElement.style.setProperty("--mari-roleplay-content-padding-top", `${Math.max(16, top + 12)}px`);
  scrollElement.style.setProperty("--mari-roleplay-content-padding-bottom", `${Math.max(16, bottom + 12)}px`);
  scrollElement.style.setProperty("--mari-roleplay-scroll-padding-top", `${Math.max(16, top + 8)}px`);
  scrollElement.style.setProperty("--mari-roleplay-scroll-padding-bottom", `${Math.max(16, bottom + 12)}px`);
}

const VN_PLACES_KEY = "marinara-vn-reading-places";
const VN_PLACES_LIMIT = 400;
const vnReadingPlaces = new Map<string, number>();
const vnChatPlaces = new Map<string, string>();
let vnPlacesLoaded = false;
function loadVnPlaces() {
  if (vnPlacesLoaded) return;
  vnPlacesLoaded = true;
  try {
    const stored = JSON.parse(localStorage.getItem(VN_PLACES_KEY) ?? "null") as {
      pages?: Array<[string, number]>;
      chats?: Array<[string, string]>;
    } | null;
    for (const [id, page] of stored?.pages ?? [])
      if (typeof id === "string" && Number.isInteger(page)) vnReadingPlaces.set(id, page);
    for (const [chat, id] of stored?.chats ?? [])
      if (typeof chat === "string" && typeof id === "string") vnChatPlaces.set(chat, id);
  } catch {
    /* storage blocked or corrupt: places last for this session only */
  }
}
function trimToLimit<V>(map: Map<string, V>) {
  while (map.size > VN_PLACES_LIMIT) map.delete(map.keys().next().value as string);
}
let vnPlacesSaveTimer: number | undefined;
function writeVnPlaces() {
  window.clearTimeout(vnPlacesSaveTimer);
  vnPlacesSaveTimer = undefined;
  trimToLimit(vnReadingPlaces);
  trimToLimit(vnChatPlaces);
  try {
    localStorage.setItem(VN_PLACES_KEY, JSON.stringify({ pages: [...vnReadingPlaces], chats: [...vnChatPlaces] }));
  } catch {
    /* storage full or blocked */
  }
}
function saveVnPlaces() {
  window.clearTimeout(vnPlacesSaveTimer);
  vnPlacesSaveTimer = window.setTimeout(writeVnPlaces, 250);
}
// A reload right after a page turn still keeps it.
if (typeof window !== "undefined")
  window.addEventListener("pagehide", () => {
    if (vnPlacesSaveTimer !== undefined) writeVnPlaces();
  });
function rememberVnPlace(map: Map<string, number> | Map<string, string>, key: string, value: number | string) {
  // Re-insert so the most recent places are the last to drop off.
  map.delete(key);
  (map as Map<string, number | string>).set(key, value);
  saveVnPlaces();
}

/** Whether a key press belongs to a text field, so VN paging keys leave it alone. */
function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLInputElement && !["button", "checkbox", "radio", "range"].includes(target.type))
  );
}

type ChatData = ComponentProps<typeof ChatCommonOverlays>["chat"];

/** Each sprite list: null while loading, empty when it failed. Structurally shared by React Query, so an unchanged
 *  list keeps its identity. */
function combineSpriteLists(results: Array<{ data?: SpriteInfo[]; isError: boolean }>): (SpriteInfo[] | null)[] {
  return results.map((result) => result.data ?? (result.isError ? [] : null));
}

const RoleplayTrackerWindow = lazy(async () => {
  const module = await import("./RoleplayTrackerWindow");
  return { default: module.RoleplayTrackerWindow };
});
const RoleplayHUD = lazy(async () => {
  const module = await import("./RoleplayHUD");
  return { default: module.RoleplayHUD };
});

const WeatherEffects = lazy(async () => {
  const module = await import("./WeatherEffects");
  return { default: module.WeatherEffects };
});

const SpriteOverlay = lazy(async () => {
  const module = await import("./SpriteOverlay");
  return { default: module.SpriteOverlay };
});

// 2D and 3D Avatars: loads only in chats where an avatar agent is on.
const AvatarStage = lazy(async () => {
  const module = await import("../../features/avatars/stage/AvatarStage");
  return { default: module.AvatarStage };
});

const EchoChamberPanel = lazy(async () => {
  const module = await import("./EchoChamberPanel");
  return { default: module.EchoChamberPanel };
});

const EncounterModal = lazy(async () => {
  const module = await import("./EncounterModal");
  return { default: module.EncounterModal };
});

const ChatSummaryPanel = lazy(async () => {
  const module = await import("./ChatSummaryPanel");
  return { default: module.ChatSummaryPanel };
});

const AuthorNotesPanel = lazy(async () => {
  const module = await import("./ChatRoleplayPanels");
  return { default: module.AuthorNotesPanel };
});

const ActiveLorebookEntriesContent = lazy(async () => {
  const module = await import("./ChatRoleplayPanels");
  return { default: module.ActiveLorebookEntriesContent };
});
const ActiveChatSummaryContent = lazy(async () => {
  const module = await import("./ActiveChatSummaryContent");
  return { default: module.ActiveChatSummaryContent };
});

/** Warms the parts a roleplay chat shows when it opens, so the first open needs no second round of downloads. */
export function preloadRoleplaySurfaceParts() {
  return Promise.all([
    import("./RoleplayTrackerWindow"),
    import("./RoleplayHUD"),
    import("./WeatherEffects"),
    import("./EchoChamberPanel"),
  ]);
}

const roleplayNotificationSeenKeys = new Set<string>();
const MAX_ROLEPLAY_NOTIFICATION_SEEN_KEYS = 5_000;
const BACKGROUND_CROSSFADE_MS = 700;

function WeatherEffectsConnected({ paused, backgroundBlurPx }: { paused: boolean; backgroundBlurPx: number }) {
  const weather = useGameStateStore((s) => s.current?.weather ?? null);
  const timeOfDay = useGameStateStore((s) => s.current?.time ?? null);
  const location = useGameStateStore((s) => s.current?.location ?? null);
  const chatId = useChatStore((s) => s.activeChat?.id ?? null);
  const chatMetadata = useChatStore((s) => s.activeChat?.metadata);
  const shelter = useSceneShelter(chatId, chatMetadata, location);
  const shownBackground = useUIStore((s) => s.chatBackground);
  const shownFile = backgroundFileName(shownBackground) ?? readChatBackground(chatMetadata);
  const paintedWeather = backgroundShowsWeather(shownFile, weather);
  const paintedTime = backgroundShowsTimeOfDay(shownFile, timeOfDay);
  const blurStyle = getBackgroundBlurStyle(backgroundBlurPx);
  const maskScale = blurStyle.transform ? Math.min(1.08, 1 + backgroundBlurPx * 0.0025) : 1;
  const windowMask = useMemo(
    () =>
      paintedWeather && shownFile
        ? { url: `/api/backgrounds/weather-mask/${encodeURIComponent(shownFile)}`, scale: maskScale }
        : null,
    [paintedWeather, shownFile, maskScale],
  );
  return (
    <Suspense fallback={null}>
      <WeatherEffects
        weather={weather}
        timeOfDay={timeOfDay}
        paused={paused}
        shelter={shelter}
        paintedWeather={paintedWeather}
        paintedTime={paintedTime}
        windowMask={windowMask}
      />
    </Suspense>
  );
}

function CrossfadeBackground({
  url,
  className,
  blurPx = 0,
}: {
  url: string | null;
  className?: string;
  blurPx?: number;
}) {
  const [bgA, setBgA] = useState<string | null>(url);
  const [bgB, setBgB] = useState<string | null>(null);
  const [aActive, setAActive] = useState(true);
  useReportChatArt(aActive ? bgA : bgB);
  const activeSlot = useRef<"a" | "b">("a");
  const cleanupTimerRef = useRef<number | null>(null);
  const backgroundBlurStyle = getBackgroundBlurStyle(blurPx);

  useEffect(() => {
    const currentUrl = activeSlot.current === "a" ? bgA : bgB;
    if (url === currentUrl) return;

    if (!url) {
      applyUrl(null);
      return;
    }

    let cancelled = false;
    const image = document.createElement("img");
    image.onload = () => {
      if (!cancelled) applyUrl(url);
    };
    image.onerror = () => {
      if (cancelled || useUIStore.getState().chatBackground !== url) return;
      console.warn(`[Background] "${url}" could not be loaded — clearing`);
      useUIStore.getState().setChatBackground(null);
    };
    image.src = url;
    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };

    function applyUrl(nextUrl: string | null) {
      if (cleanupTimerRef.current !== null) window.clearTimeout(cleanupTimerRef.current);
      if (activeSlot.current === "a") {
        setBgB(nextUrl);
        setAActive(false);
        activeSlot.current = "b";
        cleanupTimerRef.current = window.setTimeout(() => {
          cleanupTimerRef.current = null;
          setBgA(null);
        }, BACKGROUND_CROSSFADE_MS);
      } else {
        setBgA(nextUrl);
        setAActive(true);
        activeSlot.current = "a";
        cleanupTimerRef.current = window.setTimeout(() => {
          cleanupTimerRef.current = null;
          setBgB(null);
        }, BACKGROUND_CROSSFADE_MS);
      }
    }
  }, [bgA, bgB, url]);

  useEffect(
    () => () => {
      if (cleanupTimerRef.current !== null) window.clearTimeout(cleanupTimerRef.current);
    },
    [],
  );

  return (
    <>
      <img
        src={bgA ?? undefined}
        alt=""
        draggable={false}
        data-mari-part="backdrop"
        data-default-background={isDefaultChatBackground(bgA) ? "true" : undefined}
        className={cn(
          "mari-background pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-center",
          className,
        )}
        style={{
          opacity: aActive && bgA ? 1 : 0,
          transition: `opacity ${BACKGROUND_CROSSFADE_MS}ms ease-in-out, filter 180ms ease-out, transform 180ms ease-out`,
          ...backgroundBlurStyle,
        }}
      />
      <img
        src={bgB ?? undefined}
        alt=""
        draggable={false}
        data-mari-part="backdrop"
        data-default-background={isDefaultChatBackground(bgB) ? "true" : undefined}
        className={cn(
          "mari-background pointer-events-none absolute inset-0 h-full w-full select-none object-cover object-center",
          className,
        )}
        style={{
          opacity: !aActive && bgB ? 1 : 0,
          transition: `opacity ${BACKGROUND_CROSSFADE_MS}ms ease-in-out, filter 180ms ease-out, transform 180ms ease-out`,
          ...backgroundBlurStyle,
        }}
      />
    </>
  );
}

const hasVisibleStreamText = (text: string) => /\S/u.test(text);

/** Whether `renderText` took the reply's HTML path. Its result says so, whether the model or a display script wrote the tag. */
const isHtmlContent = (content: ReactNode) =>
  isValidElement<{ dangerouslySetInnerHTML?: unknown }>(content) && !!content.props.dangerouslySetInnerHTML;

function RoleplayLiveStreamText({
  chatId,
  emptyLabel,
  renderText,
  caret,
  completedParagraphOnly = false,
  paragraphIndex,
  onParagraphCount,
}: {
  chatId: string;
  emptyLabel: string;
  renderText: (text: string) => ReactNode;
  /** Follows the text. Until there is text the waiting dots stand in its place. */
  caret?: ReactNode;
  completedParagraphOnly?: boolean;
  paragraphIndex?: number;
  onParagraphCount?: (count: number) => void;
}) {
  const [text, setText] = useState("");
  const textRef = useRef("");
  const waiting = !hasVisibleStreamText(text);
  const content = waiting ? emptyLabel : renderText(text);
  const showsHtmlRef = useRef(false);
  useLayoutEffect(() => {
    showsHtmlRef.current = isHtmlContent(content);
  }, [content]);

  useLayoutEffect(() => {
    let frame: number | null = null;
    const pacer = createLiveTextPacer(
      (next) => {
        textRef.current = next;
        setText(next);
      },
      () => showsHtmlRef.current,
      textRef.current,
    );
    const readBuffer = (state: ReturnType<typeof useChatStore.getState>) => {
      const buffer = state.streamBuffers.get(chatId) ?? (state.activeChatId === chatId ? state.streamBuffer : "");
      const continuation = state.continuationStreams.get(chatId);
      return continuation
        ? appendContinuationMessageContent(continuation.content, buffer, continuation.addNewline)
        : buffer;
    };
    const apply = () => {
      frame = null;
      const buffer = readBuffer(useChatStore.getState());
      let next = buffer;
      if (completedParagraphOnly) {
        const paragraphs = splitRoleplayParagraphs(buffer, true);
        if (onParagraphCount) {
          onParagraphCount(Math.max(1, paragraphs.length));
        }
        if (paragraphs.length > 0) {
          const idx =
            paragraphIndex != null
              ? Math.max(0, Math.min(paragraphs.length - 1, paragraphIndex))
              : paragraphs.length - 1;
          next = paragraphs[idx] ?? "";
        } else {
          next = "";
        }
      }
      pacer.next(next);
    };
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(apply);
    };

    apply();
    const unsubscribe = useChatStore.subscribe(readBuffer, schedule);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      pacer.stop();
      unsubscribe();
    };
  }, [chatId, completedParagraphOnly, onParagraphCount, paragraphIndex]);

  return (
    <>
      {waiting ? (
        <>
          <RateLimitPause>{content}</RateLimitPause>
          <PendingTypingDots small className="ml-1.5 inline-flex align-middle" dotClassName="bg-current" />
        </>
      ) : (
        <>
          {content}
          {caret}
        </>
      )}
    </>
  );
}

function StreamingIndicator({
  activeChatId,
  chatCharIds,
  mergedGroupCharacterIds,
  characterMap,
  personaInfo,
  chatMode,
  groupChatMode,
  colorInlineNames,
  colorPersonaInlineNames,
  expressionAvatarResolver,
  visualNovel = false,
  visualNovelParagraphIndex,
  onVisualNovelParagraphCount,
  visualNovelMediaTarget,
}: {
  activeChatId: string;
  chatCharIds: string[];
  mergedGroupCharacterIds: string[];
  characterMap: CharacterMap;
  personaInfo?: PersonaInfo;
  chatMode: string;
  groupChatMode?: string;
  colorInlineNames?: boolean;
  colorPersonaInlineNames?: boolean;
  expressionAvatarResolver?: ExpressionAvatarResolver;
  visualNovel?: boolean;
  visualNovelParagraphIndex?: number;
  onVisualNovelParagraphCount?: (count: number) => void;
  visualNovelMediaTarget?: HTMLElement | null;
}) {
  const { t } = useTranslation();
  const thinkingBuffer = useChatStore((s) => s.thinkingBuffer);
  const streamingOutputStarted = useChatStore((s) =>
    hasVisibleStreamText(s.streamBuffers.get(activeChatId) ?? (s.activeChatId === activeChatId ? s.streamBuffer : "")),
  );
  const streamingCharacterId = useChatStore((s) => s.streamingCharacterId);

  return (
    <div className="animate-message-in">
      <ChatMessage
        visualNovel={visualNovel}
        visualNovelParagraphIndex={visualNovelParagraphIndex}
        onVisualNovelParagraphCount={onVisualNovelParagraphCount}
        visualNovelMediaTarget={visualNovelMediaTarget}
        message={{
          id: "__streaming__",
          chatId: activeChatId,
          role: "assistant",
          characterId: streamingCharacterId ?? chatCharIds[0] ?? null,
          content: "",
          activeSwipeIndex: 0,
          extra: {
            displayText: null,
            isGenerated: true,
            tokenCount: 0,
            generationInfo: null,
            thinking: thinkingBuffer || null,
          },
          createdAt: new Date().toISOString(),
        }}
        isStreaming
        streamingOutputStarted={streamingOutputStarted}
        streamingContent={(renderText, caret) => (
          <RoleplayLiveStreamText
            chatId={activeChatId}
            emptyLabel={t("chat.message.thinking")}
            renderText={renderText}
            caret={caret}
            completedParagraphOnly={visualNovel}
            paragraphIndex={visualNovelParagraphIndex}
            onParagraphCount={onVisualNovelParagraphCount}
          />
        )}
        characterMap={characterMap}
        personaInfo={personaInfo}
        chatMode={chatMode}
        groupChatMode={groupChatMode}
        colorInlineNames={colorInlineNames}
        colorPersonaInlineNames={colorPersonaInlineNames}
        chatCharacterIds={chatCharIds}
        mergedGroupCharacterIds={mergedGroupCharacterIds}
        expressionAvatarResolver={expressionAvatarResolver}
      />
    </div>
  );
}

function RegeneratingMessageContent({
  msg,
  visualNovelParagraphIndex,
  onVisualNovelParagraphCount,
  ...rest
}: {
  msg: MessageWithSwipes;
  visualNovelParagraphIndex?: number;
  onVisualNovelParagraphCount?: (count: number) => void;
} & Omit<ComponentProps<typeof ChatMessage>, "message" | "isStreaming">) {
  const { t } = useTranslation();
  const thinkingBuffer = useChatStore((s) => s.thinkingBuffer);
  const isContinuation = useChatStore((s) => s.continuationStreams.get(msg.chatId)?.messageId === msg.id);
  const streamingOutputStarted = useChatStore((s) =>
    hasVisibleStreamText(s.streamBuffers.get(msg.chatId) ?? (s.activeChatId === msg.chatId ? s.streamBuffer : "")),
  );
  // A new swipe replaces the old media, reasoning and narrator roster; a continuation retains them, with the
  // roster an older reply derives from its expression result, which the server keeps too.
  const parsedExtra = typeof msg.extra === "string" ? JSON.parse(msg.extra) : (msg.extra ?? {});
  const cleanExtra = {
    ...parsedExtra,
    ...(!isContinuation
      ? {
          attachments: null,
          roleplayDocuments: null,
          roleplayCommandActivity: null,
          roleplayPrivateCommands: null,
          diceRollResult: null,
          mergedRosterCharacterIds: null,
          speakerOverride: null,
        }
      : { mergedRosterCharacterIds: mergedReplyRoster(parsedExtra, rest.chatCharacterIds ?? []) }),
    thinking: thinkingBuffer || (isContinuation ? parsedExtra.thinking : null),
  };
  return (
    <ChatMessage
      message={{ ...msg, extra: cleanExtra, content: "" }}
      isStreaming
      streamingOutputStarted={isContinuation || streamingOutputStarted}
      visualNovelParagraphIndex={visualNovelParagraphIndex}
      onVisualNovelParagraphCount={onVisualNovelParagraphCount}
      streamingContent={(renderText, caret) => (
        <RoleplayLiveStreamText
          chatId={msg.chatId}
          emptyLabel={t("chat.message.thinking")}
          renderText={renderText}
          caret={caret}
          completedParagraphOnly={rest.visualNovel}
          paragraphIndex={visualNovelParagraphIndex}
          onParagraphCount={onVisualNovelParagraphCount}
        />
      )}
      {...rest}
      storyboard={isContinuation ? rest.storyboard : null}
      storyboardGenerating={isContinuation ? rest.storyboardGenerating : false}
    />
  );
}

function readStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.length > 0)
    : [];
}

function promptEnabled(value: unknown): boolean {
  return value !== false && value !== "false";
}

function readMarkerConfig(value: unknown): MarkerConfig | null {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as MarkerConfig;
    } catch {
      return null;
    }
  }
  return typeof value === "object" ? (value as MarkerConfig) : null;
}

function groupPathEnabled(groupId: string | null, groupsById: Map<string, PromptGroup>): boolean {
  let currentId = groupId;
  const seen = new Set<string>();
  while (currentId) {
    if (seen.has(currentId)) return true;
    seen.add(currentId);
    const group = groupsById.get(currentId);
    if (!group) return true;
    if (!promptEnabled(group.enabled)) return false;
    currentId = group.parentGroupId;
  }
  return true;
}

function resolveChatSummaryInjectionHintKey(
  presetFull: { sections: PromptSection[]; groups: PromptGroup[] } | null | undefined,
): string | null {
  if (!presetFull) return null;

  const groupsById = new Map(presetFull.groups.map((group) => [group.id, group]));
  const summarySections = presetFull.sections.filter((section) => {
    const isMarker = (section.isMarker as unknown) === true || (section.isMarker as unknown) === "true";
    return isMarker && readMarkerConfig(section.markerConfig)?.type === "chat_summary";
  });
  const enabledSummarySections = summarySections.filter((section) => promptEnabled(section.enabled));
  const activeSummarySections = enabledSummarySections.filter((section) =>
    groupPathEnabled(section.groupId, groupsById),
  );

  if (summarySections.length === 0) {
    return "chat.summary.injectionHint.missingMarker";
  }
  if (activeSummarySections.length > 0) {
    return "chat.summary.injectionHint.activeMarker";
  }
  if (enabledSummarySections.length === 0) {
    return "chat.summary.injectionHint.disabledMarker";
  }
  return "chat.summary.injectionHint.disabledGroup";
}

/** Roleplay's Active Context: the cards, lorebooks, Chat Summary entries and preset in use (a Chat Settings drawer). */
function ActiveContextLinksPanel({
  chat,
  chatMeta,
  chatCharIds,
  characterMap,
}: {
  chat: ChatData | null | undefined;
  chatMeta: Record<string, any>;
  chatCharIds: string[];
  characterMap: CharacterMap;
}) {
  const { t } = useTranslation();
  const { data: lorebooks } = useLorebooks();
  const { data: presets } = usePresets();
  const { data: activeLorebookScan, isLoading: activeLorebookScanLoading } = useActiveLorebookEntries(
    chat?.id ?? null,
    !!chat?.id,
  );
  const { data: activeChatSummaries } = useActiveChatSummaries(chat?.id ?? null, !!chat?.id);

  if (!chat) return null;

  const inactiveCharacterIds = readStringArray(chatMeta.inactiveCharacterIds);
  const characterIds = chatCharIds.filter((id) => !inactiveCharacterIds.includes(id));
  const activeLorebookIds = readStringArray(chatMeta.activeLorebookIds);
  const promptPresetId = typeof chat.promptPresetId === "string" ? chat.promptPresetId : null;
  const triggeredEntries = activeLorebookScan?.entries ?? [];
  const skippedLorebookEntries = activeLorebookScan?.budgetSkippedEntries ?? [];
  const visibleLorebookIds = Array.from(
    new Set([
      ...activeLorebookIds,
      ...triggeredEntries.map((entry) => entry.lorebookId),
      ...skippedLorebookEntries.map((entry) => entry.lorebookId),
    ]),
  );
  const triggeredEntriesByLorebook = new Map<string, typeof triggeredEntries>();
  for (const entry of triggeredEntries) {
    const current = triggeredEntriesByLorebook.get(entry.lorebookId) ?? [];
    current.push(entry);
    triggeredEntriesByLorebook.set(entry.lorebookId, current);
  }
  const showChatSummary = hasActiveChatSummaryContent(activeChatSummaries);
  const hasLinks =
    characterIds.length > 0 ||
    visibleLorebookIds.length > 0 ||
    triggeredEntries.length > 0 ||
    skippedLorebookEntries.length > 0 ||
    showChatSummary ||
    !!promptPresetId;

  if (!hasLinks) {
    return <p className="px-2 text-xs text-[var(--muted-foreground)]">{t("chat.settings.activeContextEmpty")}</p>;
  }

  const lorebookNameById = new Map((lorebooks ?? []).map((book) => [book.id, book.name]));
  const presetName = promptPresetId ? presets?.find((preset) => preset.id === promptPresetId)?.name : null;

  const openCharacter = (id: string) => useUIStore.getState().openCharacterDetail(id);
  const openLorebook = (id: string) => useUIStore.getState().openLorebookDetail(id);
  const openPreset = (id: string) => useUIStore.getState().openPresetDetail(id);
  const summaryCharacters = chatCharIds.map((id) => ({ id, name: characterMap.get(id)?.name ?? id }));

  const itemClassName =
    "marinara-chat-popover__item flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-[var(--marinara-chat-chrome-panel-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:text-[var(--marinara-chat-chrome-highlight-text)]";
  const iconClassName = "shrink-0 text-[var(--marinara-chat-chrome-panel-muted)]";
  return (
    <div data-component="RoleplayActiveContextPanel">
      <div className="space-y-1">
        {characterIds.map((id, index) => (
          <button key={id} type="button" className={itemClassName} onClick={() => openCharacter(id)}>
            <User size="0.8125rem" className={iconClassName} />
            <span className="min-w-0 flex-1 truncate">
              {characterMap.get(id)?.name ?? t("chat.toolbar.characterFallback", { number: index + 1 })}
            </span>
            <span className="shrink-0 text-[0.625rem] text-foreground/45">{t("editor.tabs.card")}</span>
          </button>
        ))}
        {visibleLorebookIds.map((id, index) => {
          const entries = triggeredEntriesByLorebook.get(id) ?? [];
          return (
            <button key={id} type="button" className={itemClassName} onClick={() => openLorebook(id)}>
              <BookOpen size="0.8125rem" className={iconClassName} />
              <span className="min-w-0 flex-1 truncate">
                {lorebookNameById.get(id) ?? t("chat.toolbar.lorebookFallback", { number: index + 1 })}
              </span>
              <span className="shrink-0 text-[0.625rem] text-foreground/45">
                {entries.length > 0
                  ? t("chat.toolbar.lorebookHits", { count: entries.length })
                  : t("chat.toolbar.lorebook")}
              </span>
            </button>
          );
        })}
        {showChatSummary && activeChatSummaries && (
          <button type="button" className={itemClassName} onClick={() => requestChatSummaryOpen(chat.id)}>
            <ScrollText size="0.8125rem" className={iconClassName} />
            <span className="min-w-0 flex-1 truncate">{t("chat.settings.summary")}</span>
            {(activeChatSummaries.status !== "estimate" || activeChatSummaries.entries.length > 0) && (
              <span className="shrink-0 text-[0.625rem] text-foreground/45">
                {t("chat.toolbar.summaryInUse", { count: activeChatSummaryCount(activeChatSummaries) })}
              </span>
            )}
          </button>
        )}
        {(activeLorebookScanLoading || visibleLorebookIds.length > 0) && (
          <div className="mt-2 border-t border-[var(--marinara-chat-chrome-panel-divider)] pt-2">
            <Suspense
              fallback={
                <div className="flex items-center gap-2 py-4 text-xs text-[var(--muted-foreground)]">
                  <Spinner size="sm" />
                  {t("chat.toolbar.loadingActiveContext")}
                </div>
              }
            >
              <ActiveLorebookEntriesContent chatId={chat.id} />
            </Suspense>
          </div>
        )}
        {showChatSummary && (
          <div className="mt-2 border-t border-[var(--marinara-chat-chrome-panel-divider)] pt-2">
            <Suspense fallback={null}>
              <ActiveChatSummaryContent chatId={chat.id} characters={summaryCharacters} />
            </Suspense>
          </div>
        )}
        {promptPresetId && (
          <button type="button" className={itemClassName} onClick={() => openPreset(promptPresetId)}>
            <FileText size="0.8125rem" className={iconClassName} />
            <span className="min-w-0 flex-1 truncate">{presetName ?? t("chat.toolbar.promptPreset")}</span>
            <span className="shrink-0 text-[0.625rem] text-foreground/45">{t("chat.toolbar.preset")}</span>
          </button>
        )}
      </div>
    </div>
  );
}

/** Roleplay's Chat Summary drawer, with the hint about where the summary goes in the prompt. */
function RoleplaySummaryPanel({
  promptPresetId,
  ...props
}: Omit<ComponentProps<typeof ChatSummaryPanel>, "summaryInjectionHint"> & { promptPresetId?: string | null }) {
  const { t } = useTranslation();
  const { data: presetFull } = usePresetFull(promptPresetId ?? null);
  const summaryInjectionHintKey = useMemo(() => resolveChatSummaryInjectionHintKey(presetFull), [presetFull]);
  return (
    <Suspense fallback={<RoleplayDrawerLoading label={t("chat.settings.toolLoading")} />}>
      <ChatSummaryPanel {...props} summaryInjectionHint={summaryInjectionHintKey ? t(summaryInjectionHintKey) : null} />
    </Suspense>
  );
}

function RoleplayDrawerLoading({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2 py-3 text-xs text-[var(--muted-foreground)]">
      <Spinner size="sm" />
      {label}
    </div>
  );
}

/** Props for the full roleplay surface, including scene lifecycle and fork controls. */
type RoleplaySurfaceProps = {
  activeChatId: string;
  chat: ChatData | null | undefined;
  /** The linked chat's name, when this chat is linked to another. */
  connectedChatName: string | undefined;
  chatMeta: Record<string, any>;
  chatMode: string;
  isRoleplay: boolean;
  centerCompact: boolean;
  chatBackground: string | null;
  weatherEffects: boolean;
  expressionAgentEnabled: boolean;
  combatAgentEnabled: boolean;
  encounterActive: boolean;
  spritePosition: SpriteSide;
  spriteCharacterIds: string[];
  /** The worn wardrobe item's sprite folder per sprite owner (#10076). */
  spriteWardrobeLinks: Record<string, WardrobeSpriteLink>;
  /** Sprite owners whose card (and so wardrobe) is still loading. */
  spriteWardrobeLoadingIds: string[];
  spriteDisplayModes: SpriteDisplayMode[];
  spriteExpressions: Record<string, string>;
  visibleExpressionSpriteIds?: readonly string[];
  expressionAvatarResolver?: ExpressionAvatarResolver;
  spritePlacements: Record<string, SpritePlacement>;
  spriteScale: number;
  expressionSpriteScale: number;
  fullBodySpriteScale: number;
  spriteOpacity: number;
  expressionSpriteOpacity: number;
  fullBodySpriteOpacity: number;
  spriteArrangeMode: boolean;
  enabledAgentTypes: Set<string>;
  manualTrackersActive: boolean;
  chatCharIds: string[];
  characterMap: CharacterMap;
  characterNames: string[];
  personaInfo?: PersonaInfo;
  messages: MessageWithSwipes[] | undefined;
  msgPayload: Array<{ role: string; characterId: string | null; content: string }>;
  isLoading: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isStreaming: boolean;
  generationVisualsPaused: boolean;
  agentProcessing: boolean;
  regenerateMessageId: string | null;
  summaryContextSize: number;
  totalMessageCount: number;
  lastAssistantMessageId: string | null;
  settingsOpen: boolean;
  settingsAnchor: ComponentProps<typeof ChatCommonOverlays>["settingsAnchor"];
  settingsInitialSection?: ComponentProps<typeof ChatCommonOverlays>["settingsInitialSection"];
  wizardOpen: boolean;
  peekPromptData: PeekPromptData | null;
  deleteDialogMessageId: string | null;
  deleteDialogCanDeleteSwipe: boolean;
  deleteDialogCanDeleteOtherSwipes: boolean;
  deleteDialogActiveSwipeIndex: number;
  deleteDialogSwipeCount: number;
  multiSelectMode: boolean;
  selectedMessageIds: Set<string>;
  groupChatMode?: string;
  scrollRef: RefObject<HTMLDivElement | null>;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  onLoadMore: () => void;
  onDelete: (messageId: string) => void;
  onRegenerate: (messageId: string) => void;
  onEdit: (messageId: string, content: string) => void | Promise<void>;
  /** The user message whose reply failed, if any — drives the "Failed · Retry" line. */
  failedReplyMessageId?: string | null;
  failedReplyReason?: string;
  onRetryFailedReply?: () => void;
  /** The reply that gets the checkup's quiet line, and the line itself. */
  replyCheckupMessageId?: string | null;
  replyCheckup?: ReactNode;
  onSetActiveSwipe: (messageId: string, index: number) => void | Promise<boolean | undefined>;
  onToggleConversationStart: (
    messageId: string,
    sharedStart: boolean,
    conversationStartForCharacterIds: string[],
  ) => void;
  onToggleHiddenFromAI: (messageId: string, hiddenFromAll: boolean, hiddenFromAICharacterIds?: string[]) => void;
  onPeekPrompt: (messageId?: string) => void;
  onBranch?: (messageId: string) => void;
  onCloneSceneFromHere?: (messageId: string) => void;
  isCloneSceneFromHereDisabled?: boolean;
  onToggleSelectMessage: (toggle: MessageSelectionToggle) => void;
  onRerunTrackers: () => void;
  onRerunSingleTracker: (agentType: string) => void;
  onStartEncounter: () => void;
  onConcludeScene: () => void;
  onAbandonScene: () => void;
  onForkScene: (sceneChatId: string, mode: SceneForkMode) => void;
  isForkingScene?: boolean;
  onOpenScheduleEditor?: ComponentProps<typeof ChatCommonOverlays>["onOpenScheduleEditor"];
  onCloseSettings: (options?: { force?: boolean }) => void;
  onIllustrate?: (
    prompt?: string,
    messageRange?: [string, string],
    promptTemplateId?: string,
    characterNames?: string[],
  ) => void | Promise<boolean | void>;
  onHtml?: (prompt?: string) => void | Promise<void>;
  onRoleplayVideo?: (description?: string) => void | Promise<boolean | void>;
  onIllustrateWithAgent?: (agentType: string) => void | Promise<void>;
  onGenerateBackground?: () => void | Promise<void>;
  onGenerateVideo?: () => void | Promise<void>;
  onAnimateImage?: (image: ChatImage) => void | Promise<void>;
  onWizardFinish: (discarded?: boolean, chatId?: string) => void;
  onClosePeekPrompt: () => void;
  onResetSpritePlacements: () => void;
  onResetSpriteCharacterVisualSettings: (characterId: string) => void;
  onSpriteSideChange: (side: SpriteSide, characterId?: string) => void;
  onToggleSpriteArrange: () => void;
  spriteVisualSettings?: ComponentProps<typeof ChatCommonOverlays>["sceneSettings"]["spriteVisualSettings"];
  onSpriteVisualSettingsChange?: ComponentProps<
    typeof ChatCommonOverlays
  >["sceneSettings"]["onSpriteVisualSettingsChange"];
  onExpressionChange: (characterId: string, expression: string, options?: { immediate?: boolean }) => void;
  onSpritePlacementChange: (placementKey: string, placement: SpritePlacement) => void;
  onFinishSpritePlacement: () => void;
  avatarLayout?: ComponentProps<typeof ChatCommonOverlays>["sceneSettings"]["avatarLayout"];
  onAvatarsShown?: ComponentProps<typeof AvatarStage>["onShownChange"];
  onDeleteConfirm: () => void;
  onDeleteSwipe: () => void;
  onDeleteOtherSwipes: () => void;
  onDeleteMore: () => void;
  onCloseDeleteDialog: () => void;
  onBulkDelete?: () => void;
  onExportSelected?: () => void;
  multiSelectHint?: string;
  onCancelMultiSelect: () => void;
  onUnselectAllMessages: () => void;
  onSelectAllAboveSelection: () => void;
  onSelectAllBelowSelection: () => void;
  isGrouped: (index: number) => boolean;
};

export function ChatRoleplaySurface(props: RoleplaySurfaceProps) {
  const surface = <RoleplayContent {...props} />;
  if (!props.isRoleplay) return surface;
  return (
    <StoryPhoneScope
      chatId={props.activeChatId}
      messages={props.messages}
      characterMap={props.characterMap}
      hasNextPage={props.hasNextPage}
      isFetchingNextPage={props.isFetchingNextPage}
      onLoadMore={props.onLoadMore}
    >
      {surface}
    </StoryPhoneScope>
  );
}

function RoleplayContent({
  activeChatId,
  chat,
  connectedChatName,
  chatMeta,
  chatMode,
  isRoleplay,
  centerCompact,
  chatBackground,
  weatherEffects,
  expressionAgentEnabled,
  combatAgentEnabled,
  encounterActive,
  spritePosition,
  spriteCharacterIds,
  spriteWardrobeLinks,
  spriteWardrobeLoadingIds,
  spriteDisplayModes,
  spriteExpressions,
  visibleExpressionSpriteIds,
  expressionAvatarResolver,
  spritePlacements,
  spriteScale,
  expressionSpriteScale,
  fullBodySpriteScale,
  spriteOpacity,
  expressionSpriteOpacity,
  fullBodySpriteOpacity,
  spriteArrangeMode,
  enabledAgentTypes,
  manualTrackersActive,
  chatCharIds,
  characterMap,
  characterNames,
  personaInfo,
  messages,
  msgPayload,
  isLoading,
  hasNextPage,
  isFetchingNextPage,
  isStreaming,
  generationVisualsPaused,
  agentProcessing,
  regenerateMessageId,
  summaryContextSize,
  totalMessageCount,
  lastAssistantMessageId,
  settingsOpen,
  settingsAnchor,
  settingsInitialSection,
  wizardOpen,
  peekPromptData,
  deleteDialogMessageId,
  deleteDialogCanDeleteSwipe,
  deleteDialogCanDeleteOtherSwipes,
  deleteDialogActiveSwipeIndex,
  deleteDialogSwipeCount,
  multiSelectMode,
  selectedMessageIds,
  groupChatMode,
  scrollRef,
  messagesEndRef,
  onLoadMore,
  onDelete,
  onRegenerate,
  onEdit,
  failedReplyMessageId,
  failedReplyReason,
  onRetryFailedReply,
  replyCheckupMessageId,
  replyCheckup,
  onSetActiveSwipe,
  onToggleConversationStart,
  onToggleHiddenFromAI,
  onPeekPrompt,
  onBranch,
  onCloneSceneFromHere,
  isCloneSceneFromHereDisabled,
  onToggleSelectMessage,
  onRerunTrackers,
  onRerunSingleTracker,
  onStartEncounter,
  onConcludeScene,
  onAbandonScene,
  onForkScene,
  isForkingScene,
  onOpenScheduleEditor,
  onCloseSettings,
  onIllustrate,
  onHtml,
  onRoleplayVideo,
  onIllustrateWithAgent,
  onGenerateBackground,
  onGenerateVideo,
  onAnimateImage,
  onWizardFinish,
  onClosePeekPrompt,
  onResetSpritePlacements,
  onResetSpriteCharacterVisualSettings,
  onSpriteSideChange,
  onToggleSpriteArrange,
  spriteVisualSettings,
  onSpriteVisualSettingsChange,
  onExpressionChange,
  onSpritePlacementChange,
  onFinishSpritePlacement,
  avatarLayout,
  onAvatarsShown,
  onDeleteConfirm,
  onDeleteSwipe,
  onDeleteOtherSwipes,
  onDeleteMore,
  onCloseDeleteDialog,
  onBulkDelete,
  onExportSelected,
  multiSelectHint,
  onCancelMultiSelect,
  onUnselectAllMessages,
  onSelectAllAboveSelection,
  onSelectAllBelowSelection,
  isGrouped,
}: RoleplaySurfaceProps) {
  const continuationMessageId = useChatStore((s) => s.continuationStreams.get(activeChatId)?.messageId);
  const inlineStreamingMessageId = regenerateMessageId ?? continuationMessageId ?? null;
  const { t: localizeUi } = useUiTranslation();
  // One Peek handler per message that keeps its identity, so the memoized rows skip re-rendering when
  // this surface re-renders (an inline arrow would re-render every message).
  const peekPromptFor = useMemo(() => {
    const handlers = new Map<string, () => void>();
    return (messageId: string) => {
      let handler = handlers.get(messageId);
      if (!handler) {
        handler = () => onPeekPrompt(messageId);
        handlers.set(messageId, handler);
      }
      return handler;
    };
  }, [onPeekPrompt]);
  const { t } = useTranslation();
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages();
  const memoryContextStarts = useMemo(() => {
    const starts = new Map<string, string[]>();
    if (chatMeta.advancedMemory?.enabled !== true) return starts;
    const entries = (chatMeta.advancedMemoryState as AdvancedMemoryJob | undefined)?.contextStarts;
    if (!Array.isArray(entries)) return starts;
    for (const entry of entries) {
      if (!entry || typeof entry.messageId !== "string" || !Array.isArray(entry.audienceCharacterIds)) continue;
      // Older character-specific automatic windows are no longer active.
      if (entry.audienceCharacterIds.length) continue;
      starts.set(entry.sceneStartMessageId ?? entry.messageId, []);
    }
    return starts;
  }, [chatMeta.advancedMemory?.enabled, chatMeta.advancedMemoryState]);
  const activeAgentIds = chatMeta.activeAgentIds;
  const enabledConversationCapabilities =
    chatMeta.enableAgents === true
      ? installedCapabilities.filter((item) => {
          if (item.status !== "active" || !item.manifest.entrypoints.client) return false;
          if (item.manifest.kind.includes("conversation-calls")) return false;
          const contributedAgentIds = item.manifest.contributions?.agentDetail?.agentIds ?? [];
          return activeAgentIds.includes(item.id) || contributedAgentIds.some((id) => activeAgentIds.includes(id));
        })
      : [];
  const conversationToolbarPackages = enabledConversationCapabilities.filter((item) =>
    item.manifest.contributions?.slots?.includes("conversation-toolbar"),
  );
  const conversationSurfacePackages = enabledConversationCapabilities.filter((item) =>
    item.manifest.contributions?.slots?.includes("conversation-surface"),
  );
  const conversationCapabilityProps = {
    chatId: activeChatId,
    metadata: chatMeta,
    characterMap,
    chatCharIds,
    personaInfo,
  };
  // Panel-enabled chats use the Trackers button to reopen their selected surface.
  const phoneLayout = useMatchMedia("(max-width: 767px)");
  const overhaulMobile = useOverhaulMobile();
  const overhaulLook = useOverhaulLook();
  const trackerPanelEnabled = useUIStore((s) => s.trackerPanelEnabled);
  const trackerPanelOpen = useUIStore((s) => s.trackerPanelOpen);
  const showTrackerPanelBubble =
    trackerPanelEnabled &&
    trackerPanelOpen &&
    (chatMeta.enableAgents === true || chatMeta.advancedMemory?.enabled === true);
  const phoneSlotOffset = phoneLayout && showTrackerPanelBubble && !overhaulMobile ? 1 : 0;
  useRenderTimer("rp-surface"); // [#3104 diagnostic]
  const streamedMessageId = useChatStore((s) => s.streamedMessageIds.get(activeChatId) ?? null);
  const hasMobileDraftInput = useChatStore((s) => phoneLayout && s.hasCurrentInput);
  const hasLiveStream = isStreaming;
  const chatBackgroundBlur = useUIStore((s) => s.chatBackgroundBlur);
  // The stock black backdrop is a dark-mode default; in Light mode the theme's own background shows instead.
  const lightTheme = useUIStore((s) => s.theme === "light");
  const shownChatBackground = lightTheme && chatBackground === DEFAULT_ROLEPLAY_BACKGROUND_URL ? null : chatBackground;
  const roleplayReducedPaintEffects = useUIStore((s) => s.roleplayReducedPaintEffects);
  const defaultDisplayStyle = useUIStore((s) => s.roleplayDisplayStyle);
  const vnSpriteScale = useUIStore((s) => s.roleplayVnSpriteScale);
  const vnAutoPlay = useUIStore((s) => s.roleplayVnAutoPlay);
  const vnAutoPlayDelay = useUIStore((s) => s.roleplayVnAutoPlayDelay);
  const visualNovel = isRoleplay && (chatMeta.roleplayDisplayStyle ?? defaultDisplayStyle) === "visual-novel";
  // Undefined until the chat sets it; ChatMessage then falls back to the retired global switch.
  const colorInlineNames = typeof chatMeta.colorInlineNames === "boolean" ? chatMeta.colorInlineNames : undefined;
  // Undefined until the chat sets it; ChatMessage then follows the character switch above.
  const colorPersonaInlineNames =
    typeof chatMeta.colorPersonaInlineNames === "boolean" ? chatMeta.colorPersonaInlineNames : undefined;
  const chatPosition = useUIStore((s) => s.roleplayChatPosition);
  const roleplayAvatarStyle = useUIStore(selectRoleplayAvatarStyle);
  // This chat's own avatar display (Chat settings > Characters), in effect while it's open.
  const chatAvatarStyle = ROLEPLAY_AVATAR_STYLES.find((style) => style === chatMeta.roleplayAvatarStyle) ?? null;
  useEffect(() => {
    useUIStore.getState().setChatAvatarStyleOverride(chatAvatarStyle);
    return () => useUIStore.getState().setChatAvatarStyleOverride(null);
  }, [chatAvatarStyle]);
  const roleplayAvatarScale = useUIStore((s) => s.roleplayAvatarScale);
  const roleplayChatWidthPercent = useUIStore((s) => s.roleplayChatWidthPercent);
  const trackerPanelSide = useUIStore((s) => s.trackerPanelSide);
  // Left and Right apply on wide screens only (see globals.css); a narrow chat pane keeps the centred column.
  const sideChatPosition = chatPosition === "left" || chatPosition === "right" ? chatPosition : undefined;
  const [vnHistoryOpen, setVnHistoryOpen] = useState(false);
  const [vnHistoryHasDraft, setVnHistoryHasDraft] = useState(false);
  const [vnMediaTarget, setVnMediaTarget] = useState<HTMLDivElement | null>(null);
  const pendingVnHistoryScroll = useRef(false);
  const activeVnSpriteIds = useMemo(
    () =>
      Object.keys(
        normalizeSpriteExpressionMap(
          parseMessageExtraRecord(messages?.find((message) => message.id === lastAssistantMessageId)?.extra)
            .spriteExpressions,
        ),
      ),
    [messages, lastAssistantMessageId],
  );
  const pendingVnEdit = useRef<{ messageId?: string } | null>(null);
  const visibleVnMessages = useMemo(() => {
    return (messages ?? []).filter((message) => message.role !== "system" && !isMessageHiddenFromUser(message));
  }, [messages]);
  const latestVnMessage = visibleVnMessages[visibleVnMessages.length - 1];
  const pendingVnReply = useChatStore((s) => s.pendingVnReplies.get(activeChatId));

  // Visual Novel navigation: track selected message index and paragraph index within that message.
  // By default (or when null), it stays on the latest message.
  const [vnSelectedMessageId, setVnSelectedMessageId] = useState<string | null>(null);
  const [vnParagraphIndex, setVnParagraphIndex] = useState<number | null>(null);
  const [vnParagraphCount, setVnParagraphCount] = useState<number>(1);
  const [vnSpeech, setVnSpeech] = useState<RoleplayTTSParagraphDetail | null>(null);
  const pendingVnPrevious = useRef<string | null>(null);

  // Active message in VN view:
  const activeVnMessage = useMemo(() => {
    if (vnSelectedMessageId) {
      const found = visibleVnMessages.find((m) => m.id === vnSelectedMessageId);
      if (found) return found;
    }
    return latestVnMessage;
  }, [latestVnMessage, visibleVnMessages, vnSelectedMessageId]);

  // Who the VN view is showing, for themes: the same names as message hooks (lib/message-hooks.ts).
  const vnSpeakerHooks = useMemo(() => {
    if (!activeVnMessage) return {};
    const role = activeVnMessage.role;
    const name =
      role === "user"
        ? (personaInfo?.name ?? null)
        : activeVnMessage.characterId
          ? (characterMap.get(activeVnMessage.characterId)?.name ?? null)
          : null;
    return {
      "data-vn-speaker-role": role,
      "data-character-id": role === "user" ? undefined : (activeVnMessage.characterId ?? undefined),
      "data-character": name ? slugForCss(name) : undefined,
      "data-vn-speaker": name ? slugForCss(name) : role,
    };
  }, [activeVnMessage, characterMap, personaInfo?.name]);

  const activeVnMessageIndex = useMemo(() => {
    return activeVnMessage ? visibleVnMessages.indexOf(activeVnMessage) : -1;
  }, [activeVnMessage, visibleVnMessages]);

  // Whether the reader saw the current reply stream in, so its end keeps their place.
  const vnFollowedStream = useRef(false);
  // Remember which message each chat was left on (theming round 6). Declared before the reset below
  // so the commit that switches chats never writes the previous chat's message into the new one.
  const vnStateChatRef = useRef<string | null>(null);
  useEffect(() => {
    if (!visualNovel || vnStateChatRef.current !== activeChatId || hasLiveStream) return;
    const stored = vnChatPlaces.get(activeChatId);
    const next = vnSelectedMessageId ?? "";
    if (stored !== next) rememberVnPlace(vnChatPlaces, activeChatId, next);
  }, [activeChatId, hasLiveStream, visualNovel, vnSelectedMessageId]);
  // Switching chats (or reloading) opens the message and page the reader left that chat on.
  useEffect(() => {
    loadVnPlaces();
    vnStateChatRef.current = activeChatId;
    setVnSelectedMessageId(vnChatPlaces.get(activeChatId) || null);
    setVnParagraphIndex(null);
    setVnSpeech(null);
    pendingVnPrevious.current = null;
    vnFollowedStream.current = false;
  }, [activeChatId]);
  // The Guided re-roll draft lives here because Visual Novel mounts a different CYOA box in and out of History.
  // It belongs to one chat and one reply.
  const [cyoaGuidance, setCyoaGuidance] = useState("");
  useEffect(() => {
    setCyoaGuidance("");
  }, [activeChatId, lastAssistantMessageId]);
  // A live reply, and each group member's turn in it, opens at its first paragraph and moves on only
  // when the reader does (#8635).
  const transcriptHeadingId = useId();
  const streamingCharacterId = useChatStore((s) => s.streamingCharacterId);
  useEffect(() => {
    if (!hasLiveStream) return;
    setVnSelectedMessageId(null);
    setVnParagraphIndex(0);
    setVnSpeech(null);
    pendingVnPrevious.current = null;
    vnFollowedStream.current = true;
  }, [activeChatId, hasLiveStream, streamingCharacterId]);
  // A continuation opens on the paragraph its new text extends, also after a group turn names its speaker.
  useEffect(() => {
    if (!hasLiveStream || !continuationMessageId) return;
    const continued = useChatStore.getState().continuationStreams.get(activeChatId)?.content ?? "";
    setVnParagraphIndex(Math.max(0, splitRoleplayParagraphs(continued).length - 1));
  }, [activeChatId, continuationMessageId, hasLiveStream, streamingCharacterId]);

  useEffect(() => {
    const index = visibleVnMessages.findIndex((message) => message.id === pendingVnPrevious.current);
    if (index > 0) {
      pendingVnPrevious.current = null;
      setVnSelectedMessageId(visibleVnMessages[index - 1]!.id);
      setVnParagraphIndex(-1);
    }
  }, [visibleVnMessages]);

  // Consume only a generated reply, once its durable row replaces the stream.
  // Edits, cached swipes, and history navigation never create this marker.
  useEffect(() => {
    if (
      hasLiveStream ||
      !pendingVnReply ||
      latestVnMessage?.id !== pendingVnReply.id ||
      latestVnMessage.activeSwipeIndex !== pendingVnReply.activeSwipeIndex ||
      latestVnMessage.content !== pendingVnReply.content
    )
      return;
    setVnSelectedMessageId(null);
    // A reply that finished while the reader was elsewhere opens at its start.
    if (!vnFollowedStream.current) setVnParagraphIndex(0);
    vnFollowedStream.current = false;
    pendingVnPrevious.current = null;
    useChatStore.getState().setPendingVnReply(activeChatId, null);
  }, [activeChatId, hasLiveStream, latestVnMessage, pendingVnReply]);

  // A finished reply opens on its first page, or on the page the reader left it at (theming round 5);
  // -1 stands for its last page, where paging back from the next message lands.
  const requestedParagraphIndex =
    vnParagraphIndex ?? (activeVnMessage ? vnReadingPlaces.get(activeVnMessage.id) : undefined) ?? 0;
  // The reply shown can hold fewer paragraphs than the place kept, as when an unsaved stream ends.
  const currentParagraphIndex =
    requestedParagraphIndex < 0
      ? Math.max(0, vnParagraphCount - 1)
      : Math.max(0, Math.min(requestedParagraphIndex, vnParagraphCount - 1));
  // Remember the page the reader turned to, per message, for when they come back to it.
  const activeVnMessageIdRef = useRef<string | undefined>(undefined);
  activeVnMessageIdRef.current = activeVnMessage?.id;
  useEffect(() => {
    const id = activeVnMessageIdRef.current;
    if (id && vnParagraphIndex !== null && !hasLiveStream && vnReadingPlaces.get(id) !== vnParagraphIndex)
      rememberVnPlace(vnReadingPlaces, id, vnParagraphIndex);
  }, [vnParagraphIndex, hasLiveStream]);

  const [ttsState, setTtsState] = useState(ttsService.getState());
  useEffect(() => ttsService.subscribe((state) => setTtsState(state)), []);
  useEffect(() => {
    if (!visualNovel) return;
    const followSpeech = (event: Event) => {
      const detail = (event as CustomEvent<RoleplayTTSParagraphDetail>).detail;
      if (detail?.chatId !== activeChatId || !visibleVnMessages.some((message) => message.id === detail.messageId))
        return;
      setVnSelectedMessageId(detail.messageId);
      setVnSpeech(detail);
    };
    window.addEventListener(ROLEPLAY_TTS_PARAGRAPH_EVENT, followSpeech);
    return () => window.removeEventListener(ROLEPLAY_TTS_PARAGRAPH_EVENT, followSpeech);
  }, [activeChatId, visibleVnMessages, visualNovel]);

  // Navigation handlers
  const canGoPreviousParagraph =
    !isFetchingNextPage && (currentParagraphIndex > 0 || ((activeVnMessageIndex > 0 || hasNextPage) && !hasLiveStream));
  const canGoNextParagraph =
    currentParagraphIndex < vnParagraphCount - 1 ||
    (activeVnMessageIndex >= 0 && activeVnMessageIndex < visibleVnMessages.length - 1 && !hasLiveStream);

  const handlePreviousParagraph = useCallback(() => {
    if (currentParagraphIndex > 0) {
      setVnParagraphIndex(currentParagraphIndex - 1);
    } else if (activeVnMessageIndex > 0 && !hasLiveStream) {
      const prevMsg = visibleVnMessages[activeVnMessageIndex - 1];
      if (prevMsg) {
        setVnSelectedMessageId(prevMsg.id);
        setVnParagraphIndex(-1); // the previous message's last paragraph
      }
    } else if (!hasLiveStream && hasNextPage && !isFetchingNextPage && activeVnMessage) {
      pendingVnPrevious.current = activeVnMessage.id;
      onLoadMore();
    }
  }, [
    activeVnMessage,
    activeVnMessageIndex,
    currentParagraphIndex,
    hasLiveStream,
    hasNextPage,
    isFetchingNextPage,
    onLoadMore,
    visibleVnMessages,
  ]);

  const handleNextParagraph = useCallback(() => {
    pendingVnPrevious.current = null;
    if (currentParagraphIndex < vnParagraphCount - 1) {
      setVnParagraphIndex(currentParagraphIndex + 1);
    } else if (activeVnMessageIndex >= 0 && activeVnMessageIndex < visibleVnMessages.length - 1 && !hasLiveStream) {
      const nextMsg = visibleVnMessages[activeVnMessageIndex + 1];
      if (nextMsg) {
        setVnSelectedMessageId(nextMsg.id === latestVnMessage?.id ? null : nextMsg.id);
        setVnParagraphIndex(0); // first paragraph of next message
      }
    }
  }, [
    activeVnMessageIndex,
    currentParagraphIndex,
    hasLiveStream,
    latestVnMessage?.id,
    visibleVnMessages,
    vnParagraphCount,
  ]);
  // VN paging keys (theming round 6): ←/→ and Page Up/Down turn the page while focus is in the VN
  // box; Page Up/Down also work from anywhere outside a text field. Runs in the capture phase and
  // marks the event handled, so the arrows don't also swipe the reply.
  const vnKeyHandlers = useRef({ previous: handlePreviousParagraph, next: handleNextParagraph });
  vnKeyHandlers.current = { previous: handlePreviousParagraph, next: handleNextParagraph };
  useEffect(() => {
    if (!visualNovel || vnHistoryOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const back = event.key === "ArrowLeft" || event.key === "PageUp";
      const forward = event.key === "ArrowRight" || event.key === "PageDown";
      if (!back && !forward) return;
      if (isTypingTarget(event.target)) return;
      const target = event.target instanceof Element ? event.target : null;
      const inVnBox = !!target?.closest("[data-roleplay-vn]");
      if (!inVnBox) {
        if (event.key.startsWith("Arrow")) return;
        // Leave Page Up/Down to dialogs, drawers and lists that scroll on their own.
        if (target && target !== document.body && target.closest('[role="dialog"], [data-component="Modal"]')) return;
        if (document.querySelector('[data-component="Modal"]')) return;
      }
      event.preventDefault();
      if (back) vnKeyHandlers.current.previous();
      else vnKeyHandlers.current.next();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [visualNovel, vnHistoryOpen]);
  const queryClient = useQueryClient();
  const automaticStoryboardMessageRef = useRef<string | undefined>(undefined);
  const initialLoadSettledRef = useRef(false);
  const prevMessageKeysRef = useRef<Set<string>>(new Set());
  const seenMessageKeysRef = useRef(roleplayNotificationSeenKeys);
  const pendingPostProcessingKeysRef = useRef<Set<string>>(new Set());
  const topChromeRef = useRef<HTMLDivElement>(null);
  const inputChromeRef = useRef<HTMLDivElement>(null);
  const chromeInsetsRef = useRef<{ target: HTMLDivElement | null; top: number; bottom: number }>({
    target: null,
    top: -1,
    bottom: -1,
  });
  const keyboardOpen = useChatKeyboardOpen();
  const composerFocused = useChatComposerFocused();
  const modalOpen = useUIStore((s) => s.modal !== null);
  const pageActive = usePageActivity();
  useEffect(() => {
    if (!visualNovel || !vnAutoPlay || vnHistoryOpen || hasLiveStream || composerFocused || modalOpen || !pageActive)
      return;
    if (ttsState !== "idle" && ttsState !== "error") return;
    if (currentParagraphIndex >= vnParagraphCount - 1) return;
    const timer = window.setInterval(() => {
      if (
        document.hidden ||
        document.querySelector('.mari-modal, [data-component="ExpandedTextarea"], textarea:focus, input:focus')
      )
        return;
      setVnParagraphIndex(currentParagraphIndex + 1);
    }, vnAutoPlayDelay);
    return () => window.clearInterval(timer);
  }, [
    visualNovel,
    vnAutoPlay,
    vnAutoPlayDelay,
    vnHistoryOpen,
    hasLiveStream,
    ttsState,
    currentParagraphIndex,
    vnParagraphCount,
    activeVnMessage?.id,
    composerFocused,
    modalOpen,
    pageActive,
  ]);
  const mobileComposerActive = phoneLayout && composerFocused;
  const ambientVisualsPaused =
    generationVisualsPaused || (phoneLayout && (keyboardOpen || composerFocused || hasMobileDraftInput));
  const weatherEffectsPaused = phoneLayout && (keyboardOpen || composerFocused || hasMobileDraftInput);
  const hideEchoChamberOnMobile = settingsOpen || wizardOpen;
  const showSpriteOverlay = expressionAgentEnabled && spriteCharacterIds.length > 0 && spriteDisplayModes.length > 0;
  // Avatars show independently of the Expression Engine; the user hides the full-body sprite by hand.
  const avatarAgentIds = useChatAvatarAgentIds(chatMeta);
  const avatarParticipants = useMemo(
    () => chatAvatarParticipants(chatCharIds, characterMap, personaInfo),
    [characterMap, chatCharIds, personaInfo],
  );

  useLayoutEffect(() => {
    const measure = () => {
      // The classic Chat Settings button starts in a row at the top of the chat, so text starts below that row.
      // The new layout on phones keeps that button in the top bar, so the first message sits right under it.
      const buttonRow = overhaulMobile
        ? 0
        : WINDOW_MARGIN_PX + (phoneLayout ? PHONE_BUBBLE_SIZE_PX : WINDOW_BUBBLE_SIZE_PX);
      let top = Math.max(buttonRow, Math.ceil(topChromeRef.current?.getBoundingClientRect().height ?? 0));
      let bottom = Math.ceil(inputChromeRef.current?.getBoundingClientRect().height ?? 0);
      if (vnMediaTarget) {
        vnMediaTarget.style.top = `${top + 8}px`;
        vnMediaTarget.style.bottom = `${bottom}px`;
      }
      const scrollElement = scrollRef.current;
      if (!scrollElement) return;
      // Inherited by every row: write it only when it changes, so a re-measure restyles nothing.
      const roleplayRoot = scrollElement.closest<HTMLElement>('[data-chat-mode="roleplay"]');
      const scrollbarWidth = `${scrollElement.offsetWidth - scrollElement.clientWidth}px`;
      if (roleplayRoot && roleplayRoot.style.getPropertyValue("--mari-roleplay-scrollbar-width") !== scrollbarWidth)
        roleplayRoot.style.setProperty("--mari-roleplay-scrollbar-width", scrollbarWidth);
      const historyBox = scrollElement.parentElement;
      if (historyBox) {
        historyBox.style.top = visualNovel && vnHistoryOpen ? `${top + 8}px` : "";
        historyBox.style.bottom = visualNovel && vnHistoryOpen ? `${bottom}px` : "";
      }
      if (visualNovel && vnHistoryOpen) {
        top = 0;
        bottom = 0;
      }
      const current = chromeInsetsRef.current;
      if (current.target === scrollElement && current.top === top && current.bottom === bottom) return;
      chromeInsetsRef.current = { target: scrollElement, top, bottom };
      lastChromeInsets.set(insetsKey, { top, bottom });
      writeChromeInsets(scrollElement, top, bottom);
    };

    // Writes only (no layout read): the observer below still measures and corrects any difference.
    const insetsKey = [overhaulMobile, phoneLayout, centerCompact, visualNovel && vnHistoryOpen].join("|");
    const remembered = lastChromeInsets.get(insetsKey);
    const scrollElementNow = scrollRef.current;
    if (remembered && scrollElementNow && chromeInsetsRef.current.target !== scrollElementNow) {
      chromeInsetsRef.current = { target: scrollElementNow, ...remembered };
      writeChromeInsets(scrollElementNow, remembered.top, remembered.bottom);
    }

    // The observer's first report (after layout, before paint) measures for free. Measuring here as well
    // made Safari lay out the whole page again each time a chat tab opened (Nov 15).
    if (typeof ResizeObserver === "undefined") {
      measure();
      return;
    }
    const observer = new ResizeObserver(measure);
    if (scrollRef.current) observer.observe(scrollRef.current);
    if (topChromeRef.current) observer.observe(topChromeRef.current);
    if (inputChromeRef.current) observer.observe(inputChromeRef.current);
    return () => observer.disconnect();
  }, [
    activeChatId,
    centerCompact,
    overhaulMobile,
    phoneLayout,
    roleplayChatWidthPercent,
    chatMeta.enableAgents,
    chatMeta.sceneStatus,
    combatAgentEnabled,
    scrollRef,
    visualNovel,
    vnHistoryOpen,
    vnMediaTarget,
  ]);
  useChatRowsMeasured(scrollRef);

  useEffect(() => {
    initialLoadSettledRef.current = false;
    prevMessageKeysRef.current = new Set();
    pendingPostProcessingKeysRef.current = new Set();
    setVnHistoryOpen(false);
    setVnHistoryHasDraft(false);
    pendingVnEdit.current = null;
    pendingVnHistoryScroll.current = false;
  }, [activeChatId]);

  // The phone can prepend history without asking the transcript to reveal an older page.
  // Pin a browsed window to its first message. A null anchor still follows the newest messages.
  const [transcriptAnchor, setTranscriptAnchor] = useState<{ id: string; index: number } | null>(null);
  useLayoutEffect(() => {
    // /continue targets the latest reply, even when the reader was browsing an older window.
    if (continuationMessageId) setTranscriptAnchor(null);
  }, [continuationMessageId]);
  const pendingLoadMoreRevealRef = useRef<{
    previousLength: number;
    previousStartIndex: number;
    previousEndIndex: number;
  } | null>(null);

  useLayoutEffect(() => {
    setTranscriptAnchor(null);
    pendingLoadMoreRevealRef.current = null;
  }, [activeChatId]);

  const messagesLength = messages?.length ?? 0;
  const messagesPerPage = useUIStore((s) => s.messagesPerPage);
  const maxMountedMessages = resolveTranscriptRenderWindowSize(messagesPerPage);
  // The window size follows the "Messages per page" setting, which can change while
  // this chat stays mounted. A pinned window is relative to the old size, so
  // re-anchor to the latest messages the same way a chat switch does.
  useLayoutEffect(() => {
    setTranscriptAnchor(null);
    pendingLoadMoreRevealRef.current = null;
  }, [maxMountedMessages]);
  const gotoRequest = useChatStore((state) => state.gotoRequest);
  // Opening a chat mounts its newest rows first, then the older loaded ones (use-staged-transcript.ts).
  const stagedCap = useStagedTranscriptCap(
    activeChatId,
    messagesLength,
    transcriptAnchor !== null || gotoRequest?.chatId === activeChatId || multiSelectMode || visualNovel,
  );
  const staging = stagedCap !== null;
  const transcriptWindow = useMemo(() => {
    let startIndex = transcriptAnchor?.index;
    if (transcriptAnchor && messages && messages[transcriptAnchor.index]?.id !== transcriptAnchor.id) {
      const moved = messages.findIndex((message) => message.id === transcriptAnchor.id);
      // If the anchor was deleted, keep its old position.
      if (moved >= 0) startIndex = moved;
    }
    return getTranscriptRenderWindow(messages, {
      maxMountedMessages:
        stagedCap === null ? maxMountedMessages : Math.min(stagedCap, maxMountedMessages ?? stagedCap),
      startIndex,
    });
  }, [maxMountedMessages, messages, stagedCap, transcriptAnchor]);
  // A pending delete can hide the first row or clamp the window. Keep the pin until
  // the server either restores the row or confirms its successor should take over.
  const pendingDeletes = usePendingMessageDeleteIds(activeChatId);
  const firstInWindow = transcriptWindow.messages?.[0];
  if (
    transcriptAnchor &&
    firstInWindow &&
    pendingDeletes.length === 0 &&
    (transcriptAnchor.index !== transcriptWindow.startIndex || transcriptAnchor.id !== firstInWindow.id)
  ) {
    setTranscriptAnchor({ id: firstInWindow.id, index: transcriptWindow.startIndex });
  }
  const pinTranscriptWindow = useCallback(
    (start: number) => {
      const index = Math.max(0, Math.min(start, transcriptWindow.latestStartIndex));
      const first = messages?.[index];
      if (first) setTranscriptAnchor({ id: first.id, index });
    },
    [messages, transcriptWindow.latestStartIndex],
  );
  useLayoutEffect(() => {
    if (!vnHistoryOpen || !pendingVnHistoryScroll.current) return;
    pendingVnHistoryScroll.current = false;
    const element = scrollRef.current;
    if (!element) return;
    let followOpening = true;
    const scrollToLatest = () => {
      if (followOpening) element.scrollTop = element.scrollHeight;
    };
    const stopFollowing = () => {
      followOpening = false;
    };
    const frame = requestAnimationFrame(scrollToLatest);
    // Images mount with the transcript. Keep the opening anchor while they load,
    // but let the reader take over as soon as they interact with history.
    element.addEventListener("load", scrollToLatest, true);
    for (const event of ["wheel", "touchmove", "pointerdown", "keydown"])
      element.addEventListener(event, stopFollowing, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener("load", scrollToLatest, true);
      for (const event of ["wheel", "touchmove", "pointerdown", "keydown"])
        element.removeEventListener(event, stopFollowing);
    };
  }, [vnHistoryOpen, scrollRef]);
  useEffect(() => {
    if (!visualNovel || vnHistoryOpen) return;
    const revealEditor = (event: Event) => {
      pendingVnEdit.current = (event as CustomEvent<{ messageId?: string }>).detail;
      // Opened like the history button opens it: at the latest messages, where the box's reply is.
      setTranscriptAnchor(null);
      pendingVnHistoryScroll.current = true;
      setVnHistoryOpen(true);
    };
    window.addEventListener("marinara:start-edit-message", revealEditor);
    return () => window.removeEventListener("marinara:start-edit-message", revealEditor);
  }, [visualNovel, vnHistoryOpen]);
  useEffect(() => {
    if (!vnHistoryOpen || !pendingVnEdit.current) return;
    const detail = pendingVnEdit.current;
    pendingVnEdit.current = null;
    // The history opens at its top: first bring the message up to the top of the view (the transcript only),
    // so its editor opens in sight and Cancel returns there.
    const frame = requestAnimationFrame(() => {
      const scroller = scrollRef.current;
      const message = detail?.messageId
        ? scroller?.querySelector<HTMLElement>(`[data-message-id="${CSS.escape(detail.messageId)}"]`)
        : null;
      if (scroller && message) {
        const topInset = Number.parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 8;
        scroller.scrollTop += message.getBoundingClientRect().top - scroller.getBoundingClientRect().top - topInset;
      }
      window.dispatchEvent(new CustomEvent("marinara:start-edit-message", { detail }));
    });
    return () => cancelAnimationFrame(frame);
  }, [scrollRef, vnHistoryOpen]);
  useLayoutEffect(() => {
    if (multiSelectMode || gotoRequest?.chatId === activeChatId) setVnHistoryOpen(true);
  }, [activeChatId, gotoRequest, multiSelectMode]);
  // ChatArea clears the request after scrolling; only reveal its transcript window once.
  const handledTranscriptGotoRef = useRef<typeof gotoRequest>(null);

  useLayoutEffect(() => {
    handledTranscriptGotoRef.current = null;
  }, [activeChatId]);

  useLayoutEffect(() => {
    if (
      !gotoRequest ||
      gotoRequest.chatId !== activeChatId ||
      !messages ||
      handledTranscriptGotoRef.current === gotoRequest
    ) {
      return;
    }
    const loadedMessageOffset = totalMessageCount - messages.length;
    const localIndex = gotoRequest.messageNumber - 1 - loadedMessageOffset;
    if (localIndex >= 0 && localIndex < messages.length) {
      handledTranscriptGotoRef.current = gotoRequest;
      pinTranscriptWindow(localIndex);
    }
  }, [activeChatId, gotoRequest, messages, pinTranscriptWindow, totalMessageCount]);

  const showOlderTranscriptMessages = () =>
    pinTranscriptWindow(transcriptWindow.startIndex - TRANSCRIPT_RENDER_WINDOW_STEP);
  const showNewerTranscriptMessages = () =>
    pinTranscriptWindow(transcriptWindow.startIndex + TRANSCRIPT_RENDER_WINDOW_STEP);

  const jumpToLatestTranscriptMessages = () => {
    setTranscriptAnchor(null);
  };

  // On the newest message through rotations and late size changes, with Jump to latest while away from it.
  const stickToBottom = useChatStickToBottom(scrollRef, {
    chatId: activeChatId,
    enabled: !visualNovel || vnHistoryOpen,
  });
  const jumpToLatest = () => {
    if (transcriptWindow.hiddenAfterCount > 0) jumpToLatestTranscriptMessages();
    stickToBottom.jumpToLatest();
  };

  const handleLoadMoreClick = () => {
    if (transcriptWindow.hiddenBeforeCount > 0) {
      showOlderTranscriptMessages();
      return;
    }
    pendingLoadMoreRevealRef.current = {
      previousLength: messagesLength,
      previousStartIndex: transcriptWindow.startIndex,
      previousEndIndex: transcriptWindow.endIndex,
    };
    onLoadMore();
  };

  useLayoutEffect(() => {
    const pending = pendingLoadMoreRevealRef.current;
    if (!pending || isFetchingNextPage) return;
    if (messagesLength <= pending.previousLength) {
      pendingLoadMoreRevealRef.current = null;
      return;
    }

    const addedCount = messagesLength - pending.previousLength;
    const previousVisibleCount = Math.max(1, pending.previousEndIndex - pending.previousStartIndex);
    const previousVisibleStart = pending.previousStartIndex + addedCount;
    pinTranscriptWindow(previousVisibleStart - previousVisibleCount);
    pendingLoadMoreRevealRef.current = null;
  }, [isFetchingNextPage, messagesLength, pinTranscriptWindow]);

  useEffect(() => {
    if (!messages) return;
    const currentKeys = new Set(messages.map((message) => `${activeChatId}:${message.id}`));
    const pendingPostProcessingKeys = new Set(
      messages
        .filter((message) => messageHasPendingPostProcessing(message))
        .map((message) => `${activeChatId}:${message.id}`),
    );

    if (!initialLoadSettledRef.current) {
      if (currentKeys.size > 0) {
        prevMessageKeysRef.current = currentKeys;
        for (const message of messages) {
          const key = `${activeChatId}:${message.id}`;
          if (!pendingPostProcessingKeys.has(key)) {
            rememberBoundedSetValue(seenMessageKeysRef.current, key, MAX_ROLEPLAY_NOTIFICATION_SEEN_KEYS);
          }
        }
        pendingPostProcessingKeysRef.current = pendingPostProcessingKeys;
        initialLoadSettledRef.current = true;
      }
      return;
    }

    const prevKeys = prevMessageKeysRef.current;
    const seenKeys = seenMessageKeysRef.current;
    const now = Date.now();
    const FRESHNESS_MS = 15_000;
    let hasNewAssistantMessage = false;

    for (const message of messages) {
      const key = `${activeChatId}:${message.id}`;
      const isPendingPostProcessing = pendingPostProcessingKeys.has(key);
      if (isPendingPostProcessing) continue;
      const wasPendingPostProcessing = pendingPostProcessingKeysRef.current.has(key);
      if ((prevKeys.has(key) || seenKeys.has(key)) && !wasPendingPostProcessing) continue;

      const createdAt = new Date(message.createdAt).getTime();
      const isFresh = wasPendingPostProcessing || (Number.isFinite(createdAt) && now - createdAt < FRESHNESS_MS);
      if (isFresh && message.role === "assistant") {
        hasNewAssistantMessage = true;
      }
    }

    for (const message of messages) {
      const key = `${activeChatId}:${message.id}`;
      if (!pendingPostProcessingKeys.has(key)) {
        rememberBoundedSetValue(seenKeys, key, MAX_ROLEPLAY_NOTIFICATION_SEEN_KEYS);
      }
    }
    prevMessageKeysRef.current = currentKeys;
    pendingPostProcessingKeysRef.current = pendingPostProcessingKeys;

    if (hasNewAssistantMessage) {
      const uiState = useUIStore.getState();
      playConfiguredNotificationPing(uiState.rpNotificationSound, uiState.notificationSoundsOnlyWhenUnfocused);
    }
  }, [activeChatId, messages]);

  // Keep an unsaved editor alive if its history is temporarily collapsed.
  const showHistory = !visualNovel || vnHistoryOpen;
  const showTranscript = showHistory || vnHistoryHasDraft;
  const visibleMessages = showTranscript ? transcriptWindow.messages : [];
  const activeChatCharacterIds = useMemo(() => {
    const inactiveIds = new Set(readStringArray(chatMeta.inactiveCharacterIds));
    const activeIds = chatCharIds.filter((id) => !inactiveIds.has(id));
    return activeIds.length > 0 ? activeIds : chatCharIds;
  }, [chatCharIds, chatMeta.inactiveCharacterIds]);
  // A merged reply saved before its roster was keeps the active members its expression result could never name.
  const mergedRoleplayGroup = isRoleplay && groupChatMode === "merged" && chatCharIds.length > 1;
  const mergedSpriteLists = useQueries({
    queries: (mergedRoleplayGroup ? chatCharIds : []).map((characterId) => ({
      queryKey: spriteKeys.list(characterId),
      queryFn: () => api.get<SpriteInfo[]>(`/sprites/${characterId}`),
      enabled: spriteCharacterIds.length === 0 || spriteCharacterIds.includes(characterId),
      staleTime: 5 * 60_000,
    })),
    combine: combineSpriteLists,
  });
  const chatSpriteDisplayModes = chatMeta.spriteDisplayModes;
  const noExpressionCharacterIds = useMemo(
    () =>
      mergedRoleplayGroup
        ? membersWithoutExpressions({
            chatCharacterIds: chatCharIds,
            spriteCharacterIds,
            spriteDisplayModes: normalizeSpriteDisplayModes(chatSpriteDisplayModes),
            spriteLists: mergedSpriteLists,
          })
        : [],
    [chatCharIds, chatSpriteDisplayModes, mergedRoleplayGroup, mergedSpriteLists, spriteCharacterIds],
  );
  // An older reply split at scene breaks saved its expression result only on its last part, grouped under the first.
  const splitReplyLastPartExtras = useMemo(
    () =>
      mergedRoleplayGroup && messages ? splitReplyLastParts(messages) : new Map<string, Record<string, unknown>>(),
    [mergedRoleplayGroup, messages],
  );
  const loadedMessageOffset = totalMessageCount - (messages?.length ?? 0);
  const summaryActiveAgentIds = Array.isArray(chatMeta.activeAgentIds)
    ? chatMeta.activeAgentIds.filter((agentId): agentId is string => typeof agentId === "string")
    : [];
  const longTermMemorySummaryPromptAvailable = isLongTermMemoryChatSummaryPromptAllowed({
    enableAgents: chatMeta.enableAgents,
    activeAgentIds: summaryActiveAgentIds,
  });
  const automaticSummaryEnabled =
    chatMeta.automaticSummaryEnabled === true ||
    (chatMeta.enableAgents === true && summaryActiveAgentIds.includes("chat-summary"));
  const semanticSummaryRetrievalEnabled = chatMeta.semanticSummaryRetrievalEnabled === true;
  const advancedMemoryEnabled = normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled;
  const semanticSummaryRetrievalSettings = normalizeSemanticSummaryRetrievalSettings(chatMeta);
  const summaryRunInterval =
    typeof chatMeta.summaryRunInterval === "number" && Number.isFinite(chatMeta.summaryRunInterval)
      ? chatMeta.summaryRunInterval
      : undefined;
  const summaryReadBehind =
    typeof chatMeta.summaryReadBehind === "number" && Number.isFinite(chatMeta.summaryReadBehind)
      ? chatMeta.summaryReadBehind
      : undefined;
  const summaryMaxTokens =
    typeof chatMeta.summaryMaxTokens === "number" && Number.isFinite(chatMeta.summaryMaxTokens)
      ? chatMeta.summaryMaxTokens
      : undefined;
  const summaryPreviousCount =
    typeof chatMeta.summaryPreviousCount === "number" && Number.isFinite(chatMeta.summaryPreviousCount)
      ? chatMeta.summaryPreviousCount
      : null;
  const hideSummarisedMessages =
    typeof chatMeta.hideSummarisedMessages === "boolean" ? chatMeta.hideSummarisedMessages : undefined;
  const summaryIncludeHeaders =
    typeof chatMeta.summaryIncludeHeaders === "boolean" ? chatMeta.summaryIncludeHeaders : null;
  const summaryPrivateNotes = typeof chatMeta.summaryPrivateNotes === "boolean" ? chatMeta.summaryPrivateNotes : null;
  const summaryContextSources =
    chatMeta.summaryContextSources && typeof chatMeta.summaryContextSources === "object"
      ? (chatMeta.summaryContextSources as ChatSummaryContextSources)
      : null;
  const summaryTailMessages =
    typeof chatMeta.summaryTailMessages === "number" && Number.isFinite(chatMeta.summaryTailMessages)
      ? chatMeta.summaryTailMessages
      : undefined;
  const summaryAutoCombineAbove =
    typeof chatMeta.summaryAutoCombineAbove === "number" && Number.isFinite(chatMeta.summaryAutoCombineAbove)
      ? chatMeta.summaryAutoCombineAbove
      : 0;
  const storyboardAgentActive = chatMeta.enableAgents === true && summaryActiveAgentIds.includes(STORYBOARD_AGENT_ID);
  const roleplayStoryboardAutoMode =
    chatMeta.roleplayStoryboardAutoGenerateMode === "manual" ||
    chatMeta.roleplayStoryboardAutoGenerateMode === "illustration" ||
    chatMeta.roleplayStoryboardAutoGenerateMode === "animation"
      ? chatMeta.roleplayStoryboardAutoGenerateMode
      : null;
  const latestStoryboardMessage = useMemo(
    () => messages?.find((message) => message.id === lastAssistantMessageId) ?? null,
    [lastAssistantMessageId, messages],
  );
  const roleplayStoryboardsQuery = useGameChatStoryboards(activeChatId, storyboardAgentActive);
  const generateRoleplayStoryboard = useGenerateGameTurnStoryboard();
  const roleplayStoryboardByTurn = useMemo(() => {
    const byTurn = new Map<string, GameTurnStoryboard>();
    for (const storyboard of roleplayStoryboardsQuery.data ?? []) {
      const key = `${storyboard.messageId}:${storyboard.swipeIndex}`;
      const existing = byTurn.get(key);
      if (!existing || storyboard.createdAt > existing.createdAt) byTurn.set(key, storyboard);
    }
    return byTurn;
  }, [roleplayStoryboardsQuery.data]);
  const storeGeneratedStoryboard = useCallback(
    (storyboard: GameTurnStoryboard) => {
      queryClient.setQueryData<GameTurnStoryboard[]>(gameStoryboardKeys.list(activeChatId), (current) => [
        storyboard,
        ...(current ?? []).filter((row) => row.id !== storyboard.id),
      ]);
      queryClient.setQueryData<GameTurnStoryboard[]>(
        gameStoryboardKeys.turn(activeChatId, storyboard.messageId, storyboard.swipeIndex),
        (current) => [storyboard, ...(current ?? []).filter((row) => row.id !== storyboard.id)],
      );
      void queryClient.invalidateQueries({ queryKey: galleryKeys.chat(activeChatId) });
      void queryClient.invalidateQueries({ queryKey: galleryKeys.assets(activeChatId) });
    },
    [activeChatId, queryClient],
  );
  const handleGenerateRoleplayStoryboard = useCallback(async () => {
    if (!latestStoryboardMessage) return;
    try {
      const result = await generateRoleplayStoryboard.mutateAsync({
        chatId: activeChatId,
        messageId: latestStoryboardMessage.id,
        swipeIndex: latestStoryboardMessage.activeSwipeIndex ?? 0,
        automatic: false,
        debugMode: useUIStore.getState().debugMode,
      });
      if ("storyboard" in result) storeGeneratedStoryboard(result.storyboard);
    } catch (error) {
      toastError(error, localizeUi("ui.chat.chatgallery.storyboardGenerationFailed"));
    }
  }, [activeChatId, generateRoleplayStoryboard, latestStoryboardMessage, localizeUi, storeGeneratedStoryboard]);

  useEffect(() => {
    automaticStoryboardMessageRef.current = undefined;
  }, [activeChatId]);

  useEffect(() => {
    const messageId = latestStoryboardMessage?.id;
    if (!messageId) return;
    if (automaticStoryboardMessageRef.current === undefined) {
      automaticStoryboardMessageRef.current = messageId;
      return;
    }
    if (automaticStoryboardMessageRef.current === messageId) return;
    if (!storyboardAgentActive || roleplayStoryboardAutoMode === "manual") {
      automaticStoryboardMessageRef.current = messageId;
      return;
    }
    if (
      isStreaming ||
      agentProcessing ||
      messageHasPendingPostProcessing(latestStoryboardMessage) ||
      generateRoleplayStoryboard.isPending
    ) {
      return;
    }

    automaticStoryboardMessageRef.current = messageId;
    void generateRoleplayStoryboard
      .mutateAsync({
        chatId: activeChatId,
        messageId,
        swipeIndex: latestStoryboardMessage.activeSwipeIndex ?? 0,
        automatic: true,
        ...(roleplayStoryboardAutoMode ? { generateVideos: roleplayStoryboardAutoMode === "animation" } : {}),
        debugMode: useUIStore.getState().debugMode,
      })
      .then((result) => {
        if ("storyboard" in result) storeGeneratedStoryboard(result.storyboard);
      })
      .catch(() => undefined);
  }, [
    activeChatId,
    agentProcessing,
    generateRoleplayStoryboard,
    isStreaming,
    latestStoryboardMessage,
    roleplayStoryboardAutoMode,
    storyboardAgentActive,
    storeGeneratedStoryboard,
  ]);

  const canGenerateRoleplayStoryboard =
    storyboardAgentActive && !!latestStoryboardMessage && !generateRoleplayStoryboard.isPending;
  const galleryActions = useMemo(
    () => ({
      onIllustrate,
      onIllustrateWithAgent,
      onGenerateStoryboard: canGenerateRoleplayStoryboard ? handleGenerateRoleplayStoryboard : undefined,
      onGenerateVideo,
      onAnimateImage,
      onGenerateBackground,
    }),
    [
      canGenerateRoleplayStoryboard,
      handleGenerateRoleplayStoryboard,
      onAnimateImage,
      onGenerateBackground,
      onGenerateVideo,
      onIllustrate,
      onIllustrateWithAgent,
    ],
  );
  useProvideChatGalleryActions(activeChatId, galleryActions);
  const chatTools: ChatSettingsTools = chat
    ? {
        summary: (
          <RoleplaySummaryPanel
            chatId={chat.id}
            summary={chatMeta.summary ?? null}
            summaryEntries={
              Array.isArray(chatMeta.summaryEntries) ? (chatMeta.summaryEntries as ChatSummaryEntry[]) : []
            }
            contextSize={summaryContextSize}
            promptTemplates={Array.isArray(chatMeta.summaryPromptTemplates) ? chatMeta.summaryPromptTemplates : []}
            activePromptTemplateId={
              typeof chatMeta.activeSummaryPromptTemplateId === "string" ? chatMeta.activeSummaryPromptTemplateId : null
            }
            longTermMemorySummaryPromptAvailable={longTermMemorySummaryPromptAvailable}
            summaryConnectionId={typeof chatMeta.summaryConnectionId === "string" ? chatMeta.summaryConnectionId : null}
            summaryMaxTokens={summaryMaxTokens}
            summaryPreviousCount={summaryPreviousCount}
            summaryIncludeHeaders={summaryIncludeHeaders}
            summaryContextSources={summaryContextSources}
            summaryPrivateNotes={summaryPrivateNotes}
            summaryCharacters={chatCharIds.map((id) => ({ id, name: characterMap.get(id)?.name ?? id }))}
            automaticSummaryEnabled={automaticSummaryEnabled}
            advancedMemoryEnabled={advancedMemoryEnabled}
            semanticSummaryRetrievalEnabled={semanticSummaryRetrievalEnabled}
            semanticSummaryRecentCount={semanticSummaryRetrievalSettings.semanticSummaryRecentCount}
            semanticSummaryOlderCount={semanticSummaryRetrievalSettings.semanticSummaryOlderCount}
            semanticSummaryMinSimilarity={semanticSummaryRetrievalSettings.semanticSummaryMinSimilarity}
            activeAgentIds={summaryActiveAgentIds}
            summaryRunInterval={summaryRunInterval}
            summaryReadBehind={summaryReadBehind}
            hideSummarisedMessages={hideSummarisedMessages}
            summaryTailMessages={summaryTailMessages}
            summaryAutoCombineAbove={summaryAutoCombineAbove}
            automaticSummariesAvailable={chatMode === "roleplay"}
            totalMessageCount={totalMessageCount}
            promptPresetId={typeof chat.promptPresetId === "string" ? chat.promptPresetId : null}
          />
        ),
        activeContext: (
          <ActiveContextLinksPanel
            chat={chat}
            chatMeta={chatMeta}
            chatCharIds={chatCharIds}
            characterMap={characterMap}
          />
        ),
        authorNotes: (
          <Suspense fallback={<RoleplayDrawerLoading label={t("chat.settings.toolLoading")} />}>
            <AuthorNotesPanel key={chat.id} chatId={chat.id} chatMeta={chatMeta} />
          </Suspense>
        ),
      }
    : {};

  // The chat slides to its new place as panels open and close beside it, instead of jumping (use-chat-glide.ts).
  const chatAreaRef = useRef<HTMLDivElement | null>(null);
  useChatGlide(chatAreaRef);

  const chatContextActions = useChatContextMenuActions();
  return (
    <div
      data-component="ChatArea.Roleplay"
      data-mobile-composer-active={mobileComposerActive || undefined}
      className="flex flex-1 overflow-hidden"
      onContextMenu={chatContextActions?.openChatBackgroundMenu}
    >
      <div
        ref={chatAreaRef}
        className={cn(
          "rpg-chat-area mari-chat-area mari-card-css relative flex flex-1 flex-col overflow-hidden",
          roleplayReducedPaintEffects && "mari-rp-reduced-paint",
          ambientVisualsPaused && "mari-generation-render-paused",
        )}
        data-chat-mode="roleplay"
        data-chat-background={shownChatBackground ? "" : undefined}
        data-roleplay-presentation={visualNovel ? "visual-novel" : "classic"}
        data-chat-position={sideChatPosition}
        data-roleplay-custom-width={roleplayChatWidthPercent !== null || undefined}
        data-roleplay-avatar-style={sideChatPosition ? roleplayAvatarStyle : undefined}
        style={
          {
            isolation: "isolate",
            ...(roleplayChatWidthPercent !== null && {
              "--mari-roleplay-custom-column-width": `${roleplayChatWidthPercent}cqw`,
              "--mari-roleplay-custom-avatar-room":
                roleplayAvatarStyle === "none"
                  ? "0rem"
                  : `calc(${(roleplayAvatarStyle === "rectangles" ? 2.75 : 2.5) * roleplayAvatarScale}rem + 1.5rem)`,
            }),
            // The compact pane keeps the transcript's narrow padding (px-3) at every width.
            ...(centerCompact && { "--mari-roleplay-transcript-gutter": "0.75rem" }),
            ...(sideChatPosition && {
              "--roleplay-avatar-scale": roleplayAvatarScale,
              // A docked Tracker Panel on the same side narrows the chat area the column moves into.
              "--mari-chat-position-clearance":
                trackerPanelSide === sideChatPosition ? "var(--tracker-panel-chat-clearance, 0px)" : "0px",
            }),
          } as CSSProperties
        }
      >
        <CrossfadeBackground url={shownChatBackground} blurPx={chatBackgroundBlur} />
        <div className="rpg-overlay absolute inset-0" />
        <div className="rpg-vignette pointer-events-none absolute inset-0" />
        {weatherEffects && (
          <WeatherEffectsConnected paused={weatherEffectsPaused} backgroundBlurPx={chatBackgroundBlur} />
        )}
        {visualNovel && !vnHistoryOpen && (
          // A theme's sprite slot (theming round 3): behind the dialogue box, reaching the bottom, and
          // named after whoever is speaking, so a theme can stand a picture of them there:
          // [data-mari-part="vn-sprite"][data-character="captain-ilsa-varn"] { background: … }
          <div
            data-mari-part="vn-sprite"
            aria-hidden="true"
            {...vnSpeakerHooks}
            className="pointer-events-none absolute inset-0 z-[3]"
          />
        )}
        {visualNovel && !vnHistoryOpen && (
          <div
            ref={setVnMediaTarget}
            data-roleplay-vn-media
            {...vnSpeakerHooks}
            className="pointer-events-none absolute inset-x-3 top-0 bottom-0 z-[4] flex items-end justify-center gap-2 overflow-hidden pb-2"
          />
        )}
        {showSpriteOverlay && (
          <Suspense fallback={null}>
            <SpriteOverlay
              characterIds={spriteCharacterIds}
              wardrobeSpriteLinks={spriteWardrobeLinks}
              wardrobeLoadingIds={spriteWardrobeLoadingIds}
              visibleCharacterIds={visibleExpressionSpriteIds}
              messages={msgPayload}
              side={visualNovel ? "center" : spritePosition}
              // Outside Visual Novel the sprites get their own column beside the messages, so they never
              // stand over or behind message text (Nov 30 panel p3-08, p3-23, p3-26).
              layout={visualNovel ? "stage" : "column"}
              spriteDisplayModes={spriteDisplayModes}
              spriteExpressions={spriteExpressions}
              spritePlacements={spritePlacements}
              characterVisualSettings={spriteVisualSettings?.characterOverrides}
              editing={spriteArrangeMode}
              spriteScale={spriteScale}
              expressionSpriteScale={expressionSpriteScale}
              fullBodySpriteScale={fullBodySpriteScale}
              spriteScaleMultiplier={visualNovel ? vnSpriteScale : 1}
              activeCharacterIds={
                visualNovel && chatMeta.expressionOnlyActiveSprites !== true ? activeVnSpriteIds : undefined
              }
              spriteOpacity={spriteOpacity}
              expressionSpriteOpacity={expressionSpriteOpacity}
              fullBodySpriteOpacity={fullBodySpriteOpacity}
              onPlacementChange={onSpritePlacementChange}
              onFinishPlacement={onFinishSpritePlacement}
            />
          </Suspense>
        )}
        {avatarAgentIds.length > 0 && avatarParticipants.length > 0 && (
          <Suspense fallback={null}>
            <AvatarStage
              chatId={activeChatId}
              mode="roleplay"
              participants={avatarParticipants}
              enabledAgentIds={avatarAgentIds}
              side={visualNovel ? "center" : spritePosition}
              placements={spritePlacements}
              characterVisualSettings={spriteVisualSettings?.characterOverrides}
              scale={fullBodySpriteScale}
              scaleMultiplier={visualNovel ? vnSpriteScale : 1}
              framings={spriteVisualSettings?.avatarFramings}
              editing={spriteArrangeMode}
              onPlacementChange={onSpritePlacementChange}
              onShownChange={onAvatarsShown}
              wardrobeSpriteLinks={spriteWardrobeLinks}
              wardrobeLoadingIds={spriteWardrobeLoadingIds}
            />
          </Suspense>
        )}

        <div className="relative flex flex-1 overflow-hidden">
          <div className="relative flex flex-1 flex-col overflow-hidden">
            <div ref={topChromeRef} className="pointer-events-none absolute inset-x-0 top-0 z-40">
              {!centerCompact && (
                <div
                  data-tracker-panel-anchor="roleplay-hud"
                  className="pointer-events-none relative z-40 hidden items-center py-2 md:flex"
                  style={{
                    paddingLeft: "calc(1rem + var(--tracker-panel-hud-clear-left, 0px))",
                    paddingRight: "calc(1rem + var(--tracker-panel-hud-clear-right, 0px))",
                  }}
                >
                  {chat && chatMeta.enableAgents && (
                    <div
                      data-chat-help="agents"
                      data-roleplay-agent-window
                      className="pointer-events-auto flex-1 overflow-x-auto"
                    >
                      <Suspense fallback={null}>
                        <RoleplayHUD
                          chatId={chat.id}
                          isStreaming={isStreaming}
                          onRetriggerTrackers={onRerunTrackers}
                          onRerunSingleTracker={onRerunSingleTracker}
                          enabledAgentTypes={enabledAgentTypes}
                          manualTrackers={manualTrackersActive}
                        />
                      </Suspense>
                    </div>
                  )}
                  <div
                    data-roleplay-top-controls="right"
                    className={cn(
                      "pointer-events-auto ml-auto flex shrink-0 items-center",
                      CHAT_TOOLBAR_ICON_GAP_CLASS,
                    )}
                  >
                    {/* Package toolbars and the connected chat are windows that minimize to buttons. */}
                  </div>
                </div>
              )}
              {/* Like the desktop row, the strip lets touches through to the transcript except on its controls. */}
              <div
                data-tracker-panel-anchor={centerCompact ? "roleplay-hud" : undefined}
                className={cn(
                  "pointer-events-none relative z-40 w-full flex-col",
                  centerCompact ? "flex" : "flex md:hidden",
                )}
              >
                {chat && chatMeta.enableAgents && (
                  <div
                    className="flex w-full min-w-0 items-start justify-between gap-1.5 pb-1 pt-2"
                    style={{
                      paddingLeft: "calc(0.5rem + var(--tracker-panel-hud-clear-left, 0px))",
                      paddingRight: "calc(0.5rem + var(--tracker-panel-hud-clear-right, 0px))",
                    }}
                  >
                    <div
                      data-chat-help="agents"
                      data-roleplay-agent-window
                      className="pointer-events-auto min-w-0 flex-1 overflow-x-auto"
                    >
                      <Suspense fallback={null}>
                        <RoleplayHUD
                          chatId={chat.id}
                          isStreaming={isStreaming}
                          onRetriggerTrackers={onRerunTrackers}
                          onRerunSingleTracker={onRerunSingleTracker}
                          enabledAgentTypes={enabledAgentTypes}
                          manualTrackers={manualTrackersActive}
                          mobileCompact
                        />
                      </Suspense>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {encounterActive && (
              <Suspense fallback={null}>
                <EncounterModal />
              </Suspense>
            )}

            <ReplyWritingStatus
              streaming={isStreaming && !staging}
              name={
                (streamingCharacterId ? characterMap.get(streamingCharacterId)?.name : null) ??
                (chatCharIds.length === 1 ? (characterMap.get(chatCharIds[0]!)?.name ?? null) : null)
              }
            />
            <div
              data-chat-resource-drop-surface
              className={cn(
                "absolute z-10 overflow-hidden",
                visualNovel && vnHistoryOpen ? "mari-roleplay-input-column inset-x-0 mx-auto px-3 md:px-0" : "inset-0",
                visualNovel && !vnHistoryOpen && "pointer-events-none",
              )}
            >
              <div
                ref={scrollRef}
                data-chat-scroll
                id="roleplay-chat-history"
                role="region"
                aria-labelledby={transcriptHeadingId}
                aria-hidden={visualNovel && !vnHistoryOpen ? true : undefined}
                inert={visualNovel && !vnHistoryOpen ? true : undefined}
                className={cn(
                  "rpg-chat-messages-mobile mari-messages-scroll relative h-full overflow-y-auto overflow-x-hidden",
                  "px-3 md:px-[var(--mari-roleplay-transcript-gutter)]",
                  visualNovel && !vnHistoryOpen && "invisible pointer-events-none",
                  visualNovel &&
                    vnHistoryOpen &&
                    "rounded-xl border border-[var(--border)] bg-[var(--marinara-chat-chrome-panel-bg)]",
                )}
                style={{
                  paddingTop: "var(--mari-roleplay-content-padding-top, 16px)",
                  paddingBottom:
                    "calc(var(--mari-roleplay-content-padding-bottom, 16px) + var(--mari-message-editor-scroll-space, 0px))",
                  scrollPaddingTop: "var(--mari-roleplay-scroll-padding-top, 16px)",
                  scrollPaddingBottom:
                    "calc(var(--mari-roleplay-scroll-padding-bottom, 16px) + var(--mari-message-editor-scroll-space, 0px))",
                }}
              >
                {/* QC Nov 22 AX4: the transcript is a named region under a heading, not a live log (replies are
                    announced once by the reply announcer, never read in full). */}
                <h1 id={transcriptHeadingId} className="sr-only">
                  {chat?.name?.trim() || localizeUi("chat.transcript.label")}
                </h1>
                {hasNextPage && !staging && (
                  <div className="mari-chat-load-more mb-3 flex justify-center">
                    <button
                      onClick={handleLoadMoreClick}
                      disabled={isFetchingNextPage}
                      className={HISTORY_PAGER_BUTTON_CLASS}
                    >
                      {isFetchingNextPage ? <Spinner size="sm" /> : <ChevronUp size="0.75rem" />}
                      {localizeUi("ui.chat.chatroleplaysurface.loadMore")}
                    </button>
                  </div>
                )}

                <TranscriptWindowControls
                  hiddenBeforeCount={staging ? 0 : transcriptWindow.hiddenBeforeCount}
                  hiddenAfterCount={transcriptWindow.hiddenAfterCount}
                  onShowOlder={
                    !staging && transcriptWindow.hiddenBeforeCount > 0 ? showOlderTranscriptMessages : undefined
                  }
                  className="pt-0"
                />

                {isLoading && (
                  <div className="flex flex-col items-center gap-3 py-12">
                    <Spinner size="lg" className="h-8 w-8 text-white/60" />
                  </div>
                )}

                {/* A roleplay with no messages yet: say what to do instead of a blank page (panel 3, round-1 #16). */}
                {overhaulLook && !isLoading && !hasNextPage && !isStreaming && messages && messages.length === 0 ? (
                  <div className="ov-rp-empty" data-component="RoleplayEmptyState">
                    <strong>
                      {characterNames.length
                        ? localizeUi("ui.chat.chatroleplaysurface.emptyTitleWith", {
                            names: characterNames.join(", "),
                          })
                        : localizeUi("ui.chat.chatroleplaysurface.emptyTitle")}
                    </strong>
                    <span>{localizeUi("ui.chat.chatroleplaysurface.emptyHint")}</span>
                    {chatCharIds.length === 0 ? (
                      // No one picked is allowed: the AI narrates (QC panel 6, p1-06).
                      <span>{localizeUi("chat.setupPage.noCharactersNarrates")}</span>
                    ) : null}
                  </div>
                ) : null}

                {visibleMessages?.map((msg, i) => {
                  if (isMessageHiddenFromUser(msg)) return null;
                  if (
                    isMessageShadowedByLiveStream({
                      hasLiveStream,
                      regenerateMessageId: inlineStreamingMessageId,
                      streamedMessageId,
                      messageId: msg.id,
                    })
                  ) {
                    return null;
                  }
                  const sourceIndex = transcriptWindow.startIndex + i;
                  const messageDepth = (messages?.length ?? 0) - 1 - sourceIndex;
                  const messageOrderIndex = loadedMessageOffset + sourceIndex;
                  const isRegenerating = hasLiveStream && inlineStreamingMessageId === msg.id;
                  const inlineStoryboard =
                    roleplayStoryboardByTurn.get(`${msg.id}:${msg.activeSwipeIndex ?? 0}`) ?? null;
                  const inlineStoryboardGenerating =
                    msg.id === generateRoleplayStoryboard.variables?.messageId &&
                    generateRoleplayStoryboard.isPending &&
                    (generateRoleplayStoryboard.variables?.automatic !== true ||
                      roleplayStoryboardAutoMode === "illustration" ||
                      roleplayStoryboardAutoMode === "animation");
                  return (
                    <div key={msg.id}>
                      {isRegenerating ? (
                        <RegeneratingMessageContent
                          msg={msg}
                          onDelete={onDelete}
                          onRegenerate={onRegenerate}
                          onEdit={onEdit}
                          onSetActiveSwipe={onSetActiveSwipe}
                          onToggleConversationStart={onToggleConversationStart}
                          onToggleHiddenFromAI={onToggleHiddenFromAI}
                          onPeekPrompt={peekPromptFor(msg.id)}
                          onBranch={onBranch}
                          onCloneSceneFromHere={onCloneSceneFromHere}
                          isCloneSceneFromHereDisabled={isCloneSceneFromHereDisabled}
                          isLastAssistantMessage={msg.id === lastAssistantMessageId}
                          characterMap={characterMap}
                          personaInfo={personaInfo}
                          chatMode={chatMode}
                          messageDepth={messageDepth}
                          messageIndex={messageOrderIndex + 1}
                          messageOrderIndex={messageOrderIndex}
                          isGrouped={isGrouped(sourceIndex)}
                          groupChatMode={groupChatMode}
                          colorInlineNames={colorInlineNames}
                          colorPersonaInlineNames={colorPersonaInlineNames}
                          chatCharacterIds={chatCharIds}
                          mergedGroupCharacterIds={activeChatCharacterIds}
                          expressionAvatarResolver={expressionAvatarResolver}
                          multiSelectMode={multiSelectMode}
                          isSelected={selectedMessageIds.has(msg.id)}
                          onToggleSelect={onToggleSelectMessage}
                          storyboard={inlineStoryboard}
                          storyboardGenerating={inlineStoryboardGenerating}
                          memoryStartCharacterIds={memoryContextStarts.get(msg.id)}
                        />
                      ) : (
                        <ChatMessage
                          message={msg}
                          followSpeechParagraphs={visualNovel}
                          isStreaming={false}
                          onDelete={onDelete}
                          onRegenerate={onRegenerate}
                          onEdit={onEdit}
                          failedReply={msg.id === failedReplyMessageId}
                          failedReplyReason={failedReplyReason}
                          onRetryFailedReply={onRetryFailedReply}
                          replyCheckup={msg.id === replyCheckupMessageId ? replyCheckup : undefined}
                          onSetActiveSwipe={onSetActiveSwipe}
                          onToggleConversationStart={onToggleConversationStart}
                          onToggleHiddenFromAI={onToggleHiddenFromAI}
                          onPeekPrompt={peekPromptFor(msg.id)}
                          onBranch={onBranch}
                          onCloneSceneFromHere={onCloneSceneFromHere}
                          isCloneSceneFromHereDisabled={isCloneSceneFromHereDisabled}
                          isLastAssistantMessage={msg.id === lastAssistantMessageId}
                          characterMap={characterMap}
                          personaInfo={personaInfo}
                          chatMode={chatMode}
                          messageDepth={messageDepth}
                          messageIndex={messageOrderIndex + 1}
                          messageOrderIndex={messageOrderIndex}
                          isGrouped={isGrouped(sourceIndex)}
                          groupChatMode={groupChatMode}
                          colorInlineNames={colorInlineNames}
                          colorPersonaInlineNames={colorPersonaInlineNames}
                          chatCharacterIds={chatCharIds}
                          mergedGroupCharacterIds={activeChatCharacterIds}
                          noExpressionCharacterIds={noExpressionCharacterIds}
                          splitReplyLastPartExtra={splitReplyLastPartExtras.get(msg.id)}
                          expressionAvatarResolver={expressionAvatarResolver}
                          multiSelectMode={multiSelectMode}
                          isSelected={selectedMessageIds.has(msg.id)}
                          onToggleSelect={onToggleSelectMessage}
                          storyboard={inlineStoryboard}
                          storyboardGenerating={inlineStoryboardGenerating}
                          memoryStartCharacterIds={memoryContextStarts.get(msg.id)}
                        />
                      )}
                    </div>
                  );
                })}

                <TranscriptWindowControls
                  hiddenBeforeCount={transcriptWindow.hiddenBeforeCount}
                  hiddenAfterCount={transcriptWindow.hiddenAfterCount}
                  onShowNewer={transcriptWindow.hiddenAfterCount > 0 ? showNewerTranscriptMessages : undefined}
                  onJumpToLatest={transcriptWindow.hiddenAfterCount > 0 ? jumpToLatestTranscriptMessages : undefined}
                  buttonClassName="border-[var(--marinara-chat-chrome-button-border-active)] bg-[var(--marinara-chat-chrome-button-bg-active)] text-[var(--marinara-chat-chrome-button-text-active)] hover:border-[var(--marinara-chat-chrome-button-border-hover)] hover:bg-[var(--marinara-chat-chrome-button-bg-hover)] hover:text-[var(--marinara-chat-chrome-button-text-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]"
                />

                {showHistory && !isStreaming && (
                  <CyoaChoices messages={messages} guidance={cyoaGuidance} onGuidanceChange={setCyoaGuidance} />
                )}

                {showHistory && hasLiveStream && !inlineStreamingMessageId && (
                  <StreamingIndicator
                    activeChatId={activeChatId}
                    chatCharIds={chatCharIds}
                    mergedGroupCharacterIds={activeChatCharacterIds}
                    characterMap={characterMap}
                    personaInfo={personaInfo}
                    chatMode={chatMode}
                    groupChatMode={groupChatMode}
                    colorInlineNames={colorInlineNames}
                    colorPersonaInlineNames={colorPersonaInlineNames}
                    expressionAvatarResolver={expressionAvatarResolver}
                  />
                )}

                <div ref={messagesEndRef} />
              </div>
            </div>
            <PinnedImageOverlay activeChatId={activeChatId} />

            <div ref={inputChromeRef} className="pointer-events-none absolute inset-x-0 bottom-0 z-30">
              <div
                data-roleplay-chat-column="true"
                className="mari-roleplay-input-column pointer-events-auto relative mx-auto px-3 md:px-0"
              >
                <ChatJumpToLatest
                  shown={
                    (!visualNovel || vnHistoryOpen) && (stickToBottom.away || transcriptWindow.hiddenAfterCount > 0)
                  }
                  onJump={jumpToLatest}
                />
                {visualNovel && (
                  <div className="relative mb-2" data-roleplay-vn>
                    <div className="flex justify-center">
                      <button
                        type="button"
                        className={cn(
                          "mari-vn-history-control mari-chat-style-control relative flex h-6 w-10 items-center justify-center border border-[var(--border)] bg-[var(--marinara-chat-chrome-panel-bg)] text-[var(--marinara-chat-chrome-button-text)] before:absolute before:-inset-x-1 before:-inset-y-2.5 hover:text-[var(--marinara-chat-chrome-highlight-text)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--primary)]",
                          vnHistoryOpen ? "-mt-px rounded-b-lg border-t-0" : "rounded-t-lg border-b-0",
                        )}
                        aria-expanded={vnHistoryOpen}
                        aria-controls="roleplay-chat-history"
                        aria-label={localizeUi(
                          vnHistoryOpen ? "chat.roleplayVn.hideHistory" : "chat.roleplayVn.showHistory",
                        )}
                        title={localizeUi(
                          vnHistoryOpen ? "chat.roleplayVn.hideHistory" : "chat.roleplayVn.showHistory",
                        )}
                        onClick={() => {
                          if (!vnHistoryOpen) {
                            setTranscriptAnchor(null);
                            pendingVnHistoryScroll.current = true;
                          }
                          setVnHistoryHasDraft(
                            vnHistoryOpen && !!scrollRef.current?.querySelector("[data-chat-message-editor]"),
                          );
                          setVnHistoryOpen((open) => !open);
                        }}
                      >
                        {vnHistoryOpen ? <ChevronDown size="0.875rem" /> : <ChevronUp size="0.875rem" />}
                      </button>
                    </div>
                    {!vnHistoryOpen && (
                      <div className="mari-chat-style-surface rounded-xl border border-[var(--border)] bg-[var(--marinara-chat-chrome-panel-bg)] shadow-lg">
                        {hasLiveStream ? (
                          inlineStreamingMessageId &&
                          messages?.find((message) => message.id === inlineStreamingMessageId) ? (
                            <RegeneratingMessageContent
                              msg={messages.find((message) => message.id === inlineStreamingMessageId)!}
                              visualNovel
                              visualNovelMediaTarget={vnMediaTarget}
                              visualNovelParagraphIndex={vnParagraphIndex ?? undefined}
                              onVisualNovelParagraphCount={setVnParagraphCount}
                              chatMode="roleplay"
                              characterMap={characterMap}
                              personaInfo={personaInfo}
                              groupChatMode={groupChatMode}
                              colorInlineNames={colorInlineNames}
                              colorPersonaInlineNames={colorPersonaInlineNames}
                              chatCharacterIds={chatCharIds}
                              mergedGroupCharacterIds={activeChatCharacterIds}
                              expressionAvatarResolver={expressionAvatarResolver}
                            />
                          ) : (
                            <StreamingIndicator
                              activeChatId={activeChatId}
                              visualNovel
                              visualNovelMediaTarget={vnMediaTarget}
                              visualNovelParagraphIndex={vnParagraphIndex ?? undefined}
                              onVisualNovelParagraphCount={setVnParagraphCount}
                              chatCharIds={chatCharIds}
                              mergedGroupCharacterIds={activeChatCharacterIds}
                              characterMap={characterMap}
                              personaInfo={personaInfo}
                              chatMode="roleplay"
                              groupChatMode={groupChatMode}
                              colorInlineNames={colorInlineNames}
                              colorPersonaInlineNames={colorPersonaInlineNames}
                              expressionAvatarResolver={expressionAvatarResolver}
                            />
                          )
                        ) : activeVnMessage ? (
                          <ChatMessage
                            key={`${activeChatId}:${activeVnMessage.id}:${activeVnMessage.activeSwipeIndex}`}
                            message={activeVnMessage}
                            memoryStartCharacterIds={memoryContextStarts.get(activeVnMessage.id)}
                            failedReply={activeVnMessage.id === failedReplyMessageId}
                            failedReplyReason={failedReplyReason}
                            onRetryFailedReply={onRetryFailedReply}
                            replyCheckup={activeVnMessage.id === replyCheckupMessageId ? replyCheckup : undefined}
                            visualNovel
                            // Phones and tablets hold the box for the same actions as the history (m3 H1).
                            onDelete={onDelete}
                            onRegenerate={onRegenerate}
                            onEdit={onEdit}
                            onSetActiveSwipe={onSetActiveSwipe}
                            onToggleConversationStart={onToggleConversationStart}
                            onToggleHiddenFromAI={onToggleHiddenFromAI}
                            onPeekPrompt={peekPromptFor(activeVnMessage.id)}
                            onBranch={onBranch}
                            onCloneSceneFromHere={onCloneSceneFromHere}
                            isCloneSceneFromHereDisabled={isCloneSceneFromHereDisabled}
                            isLastAssistantMessage={activeVnMessage.id === lastAssistantMessageId}
                            visualNovelSpeech={vnSpeech}
                            onVisualNovelSpeechParagraph={setVnParagraphIndex}
                            visualNovelParagraphIndex={requestedParagraphIndex}
                            onVisualNovelParagraphCount={setVnParagraphCount}
                            visualNovelMediaTarget={vnMediaTarget}
                            chatMode="roleplay"
                            characterMap={characterMap}
                            personaInfo={personaInfo}
                            groupChatMode={groupChatMode}
                            colorInlineNames={colorInlineNames}
                            colorPersonaInlineNames={colorPersonaInlineNames}
                            chatCharacterIds={chatCharIds}
                            mergedGroupCharacterIds={activeChatCharacterIds}
                            noExpressionCharacterIds={noExpressionCharacterIds}
                            splitReplyLastPartExtra={splitReplyLastPartExtras.get(activeVnMessage.id)}
                            expressionAvatarResolver={expressionAvatarResolver}
                            messageDepth={(messages?.length ?? 1) - 1 - (messages?.indexOf(activeVnMessage) ?? 0)}
                          />
                        ) : (
                          <p className="p-4 text-sm text-[var(--marinara-chat-chrome-text)]">
                            {localizeUi("chat.roleplayVn.empty")}
                          </p>
                        )}
                        {(hasLiveStream || activeVnMessage) &&
                          (vnParagraphCount > 1 || visibleVnMessages.length > 1 || hasNextPage) && (
                            // The buttons stay slim; on touch screens their tap areas reach 44 px tall (m3 M3).
                            <div
                              data-roleplay-vn-navigation
                              className="flex items-center justify-between border-t border-[var(--border)]/50 px-3 py-1.5 text-xs text-[var(--marinara-chat-chrome-accent)]"
                            >
                              <button
                                type="button"
                                disabled={!canGoPreviousParagraph}
                                onClick={handlePreviousParagraph}
                                className="ov-hit-y inline-flex items-center gap-1 rounded px-2 py-1 transition-colors hover:bg-[var(--marinara-chat-chrome-button-bg-hover)] disabled:opacity-30 disabled:pointer-events-none"
                                data-mari-part="vn-nav"
                                data-direction="previous"
                                aria-label={localizeUi("chat.roleplayVn.previousParagraph")}
                                title={localizeUi("chat.roleplayVn.previousParagraph")}
                              >
                                <ChevronLeft size="0.875rem" />
                                <span>{localizeUi("chat.roleplayVn.previous")}</span>
                              </button>
                              <span
                                data-mari-part="vn-counter"
                                className="whitespace-nowrap text-xs tabular-nums opacity-75"
                              >
                                {localizeUi(
                                  // More paragraphs may still arrive while the reply is written.
                                  hasLiveStream
                                    ? "chat.roleplayVn.paragraphCounterStreaming"
                                    : "chat.roleplayVn.paragraphCounter",
                                  {
                                    current: currentParagraphIndex + 1,
                                    total: vnParagraphCount,
                                  },
                                )}
                              </span>
                              <button
                                type="button"
                                disabled={!canGoNextParagraph}
                                onClick={handleNextParagraph}
                                className="ov-hit-y inline-flex items-center gap-1 rounded px-2 py-1 transition-colors hover:bg-[var(--marinara-chat-chrome-button-bg-hover)] disabled:opacity-30 disabled:pointer-events-none"
                                data-mari-part="vn-nav"
                                data-direction="next"
                                aria-label={localizeUi("chat.roleplayVn.nextParagraph")}
                                title={localizeUi("chat.roleplayVn.nextParagraph")}
                              >
                                <span>{localizeUi("chat.roleplayVn.next")}</span>
                                <ChevronRight size="0.875rem" />
                              </button>
                            </div>
                          )}
                      </div>
                    )}
                    {!vnHistoryOpen && !isStreaming && (
                      <CyoaChoices messages={messages} guidance={cyoaGuidance} onGuidanceChange={setCyoaGuidance} />
                    )}
                  </div>
                )}
                {chatMeta.sceneStatus === "active" && (
                  <EndSceneBar
                    sceneChatId={activeChatId}
                    originChatId={chatMeta.sceneOriginChatId}
                    packageOrigin={chatMeta.scenePackageOrigin}
                    onConclude={onConcludeScene}
                    onAbandon={onAbandonScene}
                    onFork={onForkScene}
                    isForking={isForkingScene}
                  />
                )}
                <ChatInput
                  key={activeChatId}
                  personaName={personaInfo?.name ?? null}
                  mode={isRoleplay ? "roleplay" : "conversation"}
                  combatAgentEnabled={combatAgentEnabled}
                  onStartEncounter={onStartEncounter}
                  characterNames={characterNames}
                  groupResponseOrder={
                    chatCharIds.length > 1 && groupChatMode === "individual"
                      ? (chatMeta.groupResponseOrder ?? "sequential")
                      : undefined
                  }
                  chatCharacters={chatCharIds
                    .filter((id) => characterMap.has(id))
                    .map((id) => {
                      const info = characterMap.get(id)!;
                      return {
                        id,
                        name: info.name,
                        avatarUrl: info.avatarUrl ?? null,
                        avatarCrop: info.avatarCrop ?? null,
                      };
                    })}
                  onExpressionChange={onExpressionChange}
                  onPeekPrompt={onPeekPrompt}
                  onIllustrate={onIllustrate}
                  onHtml={onHtml}
                  onRoleplayVideo={onRoleplayVideo}
                  interactionsLocked={agentProcessing}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Always mount so stagger timer runs even when panel is hidden */}
        <Suspense fallback={null}>
          <EchoChamberPanel hiddenOnMobile={hideEchoChamberOnMobile} />
        </Suspense>
      </div>

      {/* Package toolbars, Beholder and the connected chat are windows that minimize to bubbles. */}
      {/* New layout on phones: the scene strip under the top bar opens the tracker instead. */}
      {showTrackerPanelBubble && !overhaulMobile && <TrackerPanelBubble chatId={activeChatId} />}
      {conversationToolbarPackages.map((item, index) => (
        <ChatControlWindow
          key={`${item.id}-toolbar-window`}
          id={CHAT_CONTROL_WINDOW_IDS.package(item.id)}
          title={item.manifest.name}
          icon={<Puzzle size={14} />}
          slot={index + 1}
          phoneSlot={phoneSlotOffset + index + 1}
          width={280}
          height={140}
          helpTarget="agent-controls"
        >
          <div className={cn("flex flex-wrap items-center p-2", CHAT_TOOLBAR_ICON_GAP_CLASS)}>
            <CapabilityElement
              packageId={item.id}
              view="toolbar"
              capabilityProps={{ ...conversationCapabilityProps, toolbarButtonClass: getChatToolbarButtonClass() }}
              className="contents"
            />
          </div>
        </ChatControlWindow>
      ))}
      {chat?.connectedChatId && (
        <ChatConnectedChatWindow
          name={connectedChatName}
          onSwitch={() => useChatStore.getState().setActiveChatId(chat.connectedChatId!)}
          phoneSlot={phoneSlotOffset}
        />
      )}

      {/* Outside the isolated chat area, so it stacks with Chat Settings and the other chat windows. */}
      {chat && chatMeta.enableAgents && (
        <Suspense fallback={null}>
          <RoleplayTrackerWindow
            beholderSlot={conversationToolbarPackages.length + 1}
            beholderPhoneSlot={phoneSlotOffset + conversationToolbarPackages.length + 1}
            chatId={chat.id}
            enabledAgentTypes={enabledAgentTypes}
            isStreaming={isStreaming}
            manualTrackers={manualTrackersActive}
            onRerunTrackers={onRerunTrackers}
            onRerunSingleTracker={onRerunSingleTracker}
            messages={messages}
          />
        </Suspense>
      )}

      <ChatCommonOverlays
        chat={chat}
        settingsOpen={settingsOpen}
        settingsAnchor={settingsAnchor}
        settingsInitialSection={settingsInitialSection}
        chatTools={chatTools}
        wizardOpen={wizardOpen}
        peekPromptData={peekPromptData}
        deleteDialogMessageId={deleteDialogMessageId}
        deleteDialogCanDeleteSwipe={deleteDialogCanDeleteSwipe}
        deleteDialogCanDeleteOtherSwipes={deleteDialogCanDeleteOtherSwipes}
        deleteDialogActiveSwipeIndex={deleteDialogActiveSwipeIndex}
        deleteDialogSwipeCount={deleteDialogSwipeCount}
        multiSelectMode={multiSelectMode}
        selectedMessageCount={selectedMessageIds.size}
        sceneSettings={{
          spriteArrangeMode,
          onToggleSpriteArrange,
          onResetSpritePlacements,
          onResetSpriteCharacterVisualSettings,
          onSpriteSideChange,
          spriteVisualSettings,
          onSpriteVisualSettingsChange,
          avatarLayout,
        }}
        onCloseSettings={onCloseSettings}
        onOpenScheduleEditor={onOpenScheduleEditor}
        onWizardFinish={onWizardFinish}
        onClosePeekPrompt={onClosePeekPrompt}
        onDeleteConfirm={onDeleteConfirm}
        onDeleteSwipe={onDeleteSwipe}
        onDeleteOtherSwipes={onDeleteOtherSwipes}
        onDeleteMore={onDeleteMore}
        onCloseDeleteDialog={onCloseDeleteDialog}
        onBulkDelete={onBulkDelete}
        onExportSelected={onExportSelected}
        multiSelectHint={multiSelectHint}
        onCancelMultiSelect={onCancelMultiSelect}
        onUnselectAllMessages={onUnselectAllMessages}
        onSelectAllAboveSelection={onSelectAllAboveSelection}
        onSelectAllBelowSelection={onSelectAllBelowSelection}
      />
      {conversationSurfacePackages.map((item) => (
        <div key={`${item.id}-conversation-surface`} data-roleplay-agent-window className="contents">
          <CapabilityElement
            packageId={item.id}
            view="surface"
            capabilityProps={conversationCapabilityProps}
            className="contents"
          />
        </div>
      ))}
    </div>
  );
}
