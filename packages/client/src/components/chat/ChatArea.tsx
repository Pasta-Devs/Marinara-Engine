import { scrollBehavior } from "../../lib/reduced-motion";
import { useMobileChatSettingsNav } from "../../features/chat-settings/mobile-nav";
import { requestCloseChatSettings } from "../../lib/chat-settings-close";
import { useCardsByIds } from "../../hooks/use-chat-cards";
import { useWrittenGreetings } from "../../hooks/use-greetings";
import { useGreetingFilterStore } from "../../stores/greeting-filter.store";
import { ChatContextQuickPickersProvider } from "./ChatContextQuickPickers";
import { gameCardIds, mergeCardsById } from "../../lib/chat-cards";
import { notifyRoleplayTTSParagraph, withRoleplayTTSParagraphs } from "../../lib/roleplay-vn-tts";
import {
  holdRoleplaySounds,
  placeRoleplaySoundCues,
  roleplaySoundCuePlaces,
  roleplayTTSSoundCues,
} from "../../lib/roleplay-tts-sounds";
import { roleplayPersonaWhispers } from "../../lib/roleplay-tts-whispers";
import {
  Suspense,
  lazy,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { useQueries, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { finishSetupDraft, isSetupKeptForLater, isUnfinishedSetup } from "../../hooks/use-setup-drafts";
import {
  getHiddenMessageIds,
  fetchUncachedMessages,
  useChatMessages,
  useChatMessageCount,
  useChat,
  useDeleteMessage,
  useDeleteMessages,
  useDeleteSwipe,
  useDeleteOtherSwipes,
  useUpdateMessage,
  useUpdateMessageExtra,
  usePeekPrompt,
  useSetActiveSwipe,
  useUpdateChatMetadata,
  useBranchChat,
  useExportChat,
  chatKeys,
  loadOlderMessagesTo,
  type ChatExportFormat,
} from "../../hooks/use-chats";
import { highlightJumpTarget, scrollingAncestorOf } from "../../lib/jump-highlight";
import { useSavedMessageRegex } from "../../hooks/use-saved-message-regex";

import { getCurrentInputSnapshot, useChatStore } from "../../stores/chat.store";
import { useContinueMessageStore } from "../../stores/continue-message.store";
import { isMessageControl, scrollsSidewaysInMessage } from "../../lib/message-controls";
import { hasActiveTextSelection } from "../../lib/text-selection";
import {
  keepTranscriptPlace,
  markTranscriptPlace,
  passTranscriptPlaceholders,
  type TranscriptPlace,
} from "../../lib/transcript-place";
import { readChatMetadata } from "../../lib/chat-wizard-defaults";
import { useChatWindowLayout } from "../../hooks/use-chat-window-layout";
import { connectionListQuery } from "../../hooks/use-connections";
import { ChatSettingsBubble } from "./ChatSettingsBubble";
import {
  isOverhaulMobile,
  useOverhaulActive,
  useOverhaulMobile,
  useOverhaulTouchMessages,
} from "../../stores/overhaul.store";
import {
  prefersReducedMotion,
  SWIPE_AXIS_RATIO,
  SWIPE_COMMIT_PX,
  SWIPE_EDGE_PX,
  SWIPE_START_PX,
} from "../overhaul/use-horizontal-swipe";
import { ChatWindowWelcomeModal } from "../modals/ChatWindowWelcomeModal";
import { useGameModeStore } from "../../stores/game-mode.store";
import { useGenerate } from "../../hooks/use-generate";
import { useGenerateGallerySelfie, type ChatImage, galleryKeys } from "../../hooks/use-gallery";
import { ChatPictureSizeControl } from "./ChatPictureSizeControl";
import { reviewedSelfieCaption, type ConversationSelfieRequest } from "../../lib/selfie-command-args";
import {
  characterKeys,
  spriteKeys,
  useCharacterListRows,
  usePersona,
  useUpdateCharacter,
  type SpriteInfo,
} from "../../hooks/use-characters";
import { usePageActivity } from "../../hooks/use-page-activity";
import { useRenderTimer, useWhyRender } from "../../lib/perf-diagnostics";
import { usePresenceClock } from "../../hooks/use-presence-clock";
import { useKeepLatestChatMessageVisible } from "../../hooks/use-visual-viewport-chat-bottom";
import { useChatOpeningScroll } from "../../hooks/use-chat-opening-scroll";
import { api, ApiError, isRequestTimeoutError } from "../../lib/api-client";
import { getChatDisplayName, getConnectedChatDisplayName, parseChatMetadata } from "../../lib/chat-display";
import { getChatCharacterIds, resolveSpokenMessageMacros } from "../../lib/chat-macros";
import { readChatVariables } from "../../lib/state-editor/chat-variables-editor-source";
import { usePresetVariablesResolver } from "../../hooks/use-message-preset-variables";
import { resolveSpriteExpression } from "../../lib/sprite-expression-match";
import { parseCharacterDisplayData } from "../../lib/character-display";
import { isModalOverlayOpen } from "../../lib/layer-stack";
import { showChoiceDialog, showPromptDialog } from "../../lib/app-dialogs";
import { branchNameSnippet } from "../../lib/chat-branch-name";
import { confirmTouchRegenerate } from "./touch-regenerate-confirm";
import { parseMessageExtraRecord } from "../../lib/chat-message-extra";
import { FAILED_REPLY_EXTRA_KEY, resolveFailedReply } from "../../lib/failed-reply";
import { trimInactiveMessagePageCaches } from "../../lib/message-page-cache";
import {
  normalizeSpriteExpressionMap,
  resolveLatestSpriteExpressionTurn,
  resolveSpriteExpressionState,
} from "../../lib/sprite-expression-state";
import { chatBackgroundMetadataToUrl, chatBackgroundUrlToMetadata } from "../../lib/backgrounds";
import { useLocationBackgroundPinFollower } from "../../hooks/use-location-background-pins";
import { useChatGalleryBackgroundPins } from "../../hooks/use-chat-gallery-owners";
import { useGameStateStore } from "../../stores/game-state.store";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { Check, X } from "lucide-react";
import {
  PROFESSOR_MARI_ID,
  buildGuidedGenerationInstructionMessage,
  getDrawerWindowId,
  normalizeAvatarCrop,
  normalizeAdvancedMemorySettings,
  normalizeGroupChatMode,
  normalizeManualTrackerAgentTypes,
  type Chat,
  type GeneratedSceneVideo,
  type SpritePlacement,
  type SpriteCharacterVisualSettings,
  type ConversationScheduleLink,
  type SpriteSide,
  type WeekSchedule,
  isNarratorMessage,
  messageSpeakerId,
  NARRATOR_SPEAKER_NAME,
} from "@marinara-engine/shared";
import type { ConnectionModelRow } from "../../lib/connection-groups";
import { hasVideoModel } from "../../lib/connection-jobs";
import { resolveLiveConversationStatus } from "../../lib/conversation-presence-status";
import { showsAsNarrator } from "../../lib/message-speaker";
import { useUIStore } from "../../stores/ui.store";
import { useAgentStore, EMPTY_AGENT_TYPES } from "../../stores/agent.store";
import { isBuiltInTrackerAgentType, resolveTrackerRerunTypes } from "../../lib/tracker-agents";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";
import { useEncounter } from "../../hooks/use-encounter";
import { useRoleplayHtmlArtifact } from "../../hooks/use-roleplay-commands";
import { useScene } from "../../hooks/use-scene";
import { useEncounterStore } from "../../stores/encounter.store";
import { useTranslationStore } from "../../stores/translation.store";
import {
  cardWardrobe,
  chatWardrobeAvatar,
  chatWardrobeSpriteLink,
  getChatTranslationConfig,
  isGamePartyNpcId,
  parseCombatIconChoice,
  type ChatMode,
  type WardrobeAvatar,
  type WardrobeSpriteLink,
  type ReplyCheckupLink,
} from "@marinara-engine/shared";
import { ttsService } from "../../lib/tts-service";
import { audioManager } from "../../lib/game-audio";
import { useTTSConfig } from "../../hooks/use-tts";
import {
  findTTSCharacterIdBySpeakerName,
  isTTSSpeakerAmbiguous,
  getTTSPersonaVoice,
  resolveTTSMessagePersona,
  withTTSVoiceRequestCacheKeys,
} from "../../lib/tts-dialogue";
import { applyActiveTTSTakes } from "../../lib/tts-audio-takes";
import { buildMessageTTSVoiceRequests } from "../../lib/tts-roleplay-speaker-extractor";
import {
  findLatestTTSAutoplayMessage,
  findSplitReplyEarlierParts,
  getTTSAutoplayRevision,
  isCurrentGroupTTSReply,
  isTTSUserMessageReady,
  nextTTSAutoplayReadingId,
  shouldAutoplayGeneratedTTS,
  TTS_AUTOPLAY_MESSAGE_READY_EVENT,
  TTS_AUTOPLAY_VOICE_EVENT,
  type TTSAutoplayMessage,
  type TTSAutoplayMessageReadyDetail,
  type TTSAutoplayVoiceDetail,
} from "../../lib/tts-autoplay";
import {
  announceChatMessageJump,
  CHAT_SCROLL_TO_BOTTOM_EVENT,
  type ChatScrollToBottomDetail,
} from "../../lib/chat-scroll-events";
import { CHAT_RESOURCE_AGENT_SETUP_EVENT, hasPendingChatAgentSetup } from "../../lib/chat-resource-drag";
import {
  blurActiveChatFloatingUiControl,
  CHAT_DELETE_MESSAGES_REQUEST_EVENT,
  CHAT_FLOATING_UI_DISMISS_EVENT,
  CHAT_LOREBOOK_ENTRIES_OPEN_REQUEST_EVENT,
  CHAT_MESSAGE_RANGE_EXPORT_REQUEST_EVENT,
  CHAT_PEEK_PROMPT_REQUEST_EVENT,
  CHAT_REGENERATE_REQUEST_EVENT,
  CHAT_REPLY_CHECKUP_REQUEST_EVENT,
  CHAT_RETRY_WITH_CONNECTION_REQUEST_EVENT,
  CHAT_SEARCH_OPEN_REQUEST_EVENT,
  CHAT_SETTINGS_SECTION_OPEN_REQUEST_EVENT,
  CHAT_SUMMARY_OPEN_REQUEST_EVENT,
  requestChatRegenerate,
} from "../../lib/chat-floating-ui-events";
import {
  firstMessageScroller,
  focusFirstMessage,
  homeLoadsEarlier,
  isRegenerateKey,
  messageKeyStep,
  moveMessageFocus,
} from "../../lib/message-keys";
import { isApplePlatform } from "../../lib/command-center";
import { shortcutKeyTypesText } from "../../lib/keyboard-shortcuts";
import {
  CHAT_TOOLBAR_ACTION_EVENT,
  readAnnouncedChatToolbarPanelAction,
  readChatToolbarFloatingPanelAnchor,
} from "./ChatToolbarControls";
import { SelectionLorebookButton } from "./SelectionLorebookButton";
import { mirrorCharacterSpritePlacements, mirrorSpritePlacements, normalizeSpritePlacements } from "./sprite-placement";
import {
  chatSpriteVisualMetadataPatch,
  deviceSpriteVisualPatch,
  loadLocalSpriteVisualSettings,
  normalizeSpriteCharacterVisualSettingsMap,
  saveLocalSpriteVisualSettings,
  migrateLegacyChatSpriteVisualSettings,
  type LocalSpriteVisualSettings,
} from "./local-sprite-visual-settings";
import type { AvatarLayoutControls } from "./AvatarLayoutSettings";
import type { AvatarFraming } from "../../features/avatars/contract";
import { sameStageAvatars, type StageAvatarSummary } from "../../features/avatars/stage/avatar-stage-logic";
import {
  SPRITE_DISPLAY_OPACITY_MAX,
  SPRITE_DISPLAY_OPACITY_MIN,
  SPRITE_DISPLAY_SCALE_MAX,
  SPRITE_DISPLAY_SCALE_MIN,
  normalizeSpriteDisplayModes,
  normalizeSpriteDisplayValue,
} from "./sprite-display-modes";
import type {
  CharacterMap,
  ExpressionAvatarResolver,
  MessageSelectionToggle,
  MessageWithSwipes,
  PeekPromptData,
  PersonaInfo,
} from "./chat-area.types";
import { HomeCreditsModal } from "./HomeCreditsModal";
import { ReplyCheckup } from "./ReplyCheckup";
import { checkReply, replyLineFindings } from "../../lib/reply-checkup";
import { HomeBrowserHub } from "./HomeBrowserHub";
import { NewChatConnectionGate } from "./NewChatConnectionGate";
import { ChatCommonOverlays, preloadChatSettingsDrawer, type ChatSettingsInitialSection } from "./ChatCommonOverlays";
import { ADVANCED_MEMORY_SETTINGS_EVENT } from "../../hooks/use-advanced-memory";
import { CreatorNotesCssInjector, type CardCssMode, type PersonaCssRow } from "./CreatorNotesCssInjector";
import type { ChatModeFilter } from "../../lib/card-css";
import {
  ImagePromptReviewModal,
  type ImagePromptOverride,
  type ImagePromptReviewItem,
} from "../ui/ImagePromptReviewModal";
import { useTranslation as useUiTranslation } from "react-i18next";
import { ChatResourceDropOverlay } from "./ChatResourceDropOverlay";
import { ChatHelpOverlay } from "./ChatHelpOverlay";
import { CHAT_SETTINGS_WINDOW_ID, useFloatingWindowStore } from "../../stores/floating-window.store";
import { useChatCovered, useFirstRunSlotTaken } from "../../lib/first-run-queue";
import { HoldMessageTip } from "../overhaul/HoldMessageTip";
import { useCombatScreenStore } from "../../stores/combat-screen.store";
import { readChatHelpMode } from "../../lib/chat-help-events";
import { isMessageHiddenFromUser } from "../../lib/chat-message-visibility";
import { findGroupGreetingIds, GroupGreetingIdsContext } from "../../lib/group-greetings";
import { useStableCallback } from "../../hooks/use-stable-callback";
import { Spinner } from "../ui/Spinner";
import { generationTargetMessageId } from "../../stores/chat.store";
import { Textarea } from "../ui/Input";

function compareMessagesByCursor(left: MessageWithSwipes, right: MessageWithSwipes): number {
  const createdAtCompare = left.createdAt.localeCompare(right.createdAt);
  if (createdAtCompare !== 0) return createdAtCompare;
  const leftRowid = typeof left.rowid === "number" ? left.rowid : 0;
  const rightRowid = typeof right.rowid === "number" ? right.rowid : 0;
  if (leftRowid !== rightRowid) return leftRowid - rightRowid;
  return left.id.localeCompare(right.id);
}

function getPageNewestMessage(page: MessageWithSwipes[]): MessageWithSwipes | null {
  return page[page.length - 1] ?? null;
}

function getNewestLoadedMessagePageIndex(pages: MessageWithSwipes[][] | undefined): number {
  if (!pages?.length) return -1;
  let newestIndex = 0;
  for (let index = 1; index < pages.length; index += 1) {
    const newest = getPageNewestMessage(pages[newestIndex] ?? []);
    const candidate = getPageNewestMessage(pages[index] ?? []);
    if (!newest || (candidate && compareMessagesByCursor(candidate, newest) > 0)) {
      newestIndex = index;
    }
  }
  return newestIndex;
}

type GenerateRoleplaySceneVideoPayload = {
  chatId: string;
  galleryImageId?: string;
  queueMediaGenerationRequests: boolean;
  debugMode: boolean;
  promptOverride?: string;
};

type RoleplaySceneVideoPromptPreview = {
  prompt: string;
  galleryImageId: string;
  durationSeconds: number;
  aspectRatio: "16:9" | "9:16";
  resolution: string | null;
  maxPromptLength: number | null;
};

type ConversationVideoPromptPreview = Omit<RoleplaySceneVideoPromptPreview, "galleryImageId"> & {
  /** The selfie the clip starts from, when First frame makes one. */
  selfie?: { prompt: string; negativePrompt: string; width: number; height: number } | null;
};

type GenerateConversationSelfiePayload = {
  /** A chat character's selfie; `persona` asks for the user's own instead. */
  characterId?: string;
  persona?: boolean;
  /** What the picture should show, for the prompt writer. */
  context?: string;
  /** The other people in a group selfie; the sender takes it. */
  withCharacterIds?: string[];
  withPersona?: boolean;
  promptOverride?: string;
  negativePromptOverride?: string;
  /** The writer's caption from the preview: a reviewed prompt skips the writer. */
  captionOverride?: string;
  previewOnly?: boolean;
  queueImageGenerationRequests: boolean;
  debugMode: boolean;
};

function sortLoadedMessagePagesChronologically(pages: MessageWithSwipes[][]): MessageWithSwipes[][] {
  return [...pages].sort((left, right) => {
    const leftNewest = getPageNewestMessage(left);
    const rightNewest = getPageNewestMessage(right);
    if (!leftNewest && !rightNewest) return 0;
    if (!leftNewest) return -1;
    if (!rightNewest) return 1;
    return compareMessagesByCursor(leftNewest, rightNewest);
  });
}

function flattenLoadedMessagePages(
  pages: MessageWithSwipes[][] | undefined,
  pageSize: number,
): MessageWithSwipes[] | undefined {
  if (!pages) return undefined;
  const newestPageIndex = getNewestLoadedMessagePageIndex(pages);
  const newestPage = newestPageIndex >= 0 ? pages[newestPageIndex] : undefined;
  if (pageSize > 0 && pages.length === 1 && newestPage && newestPage.length > pageSize) {
    return newestPage.slice(-pageSize);
  }
  return sortLoadedMessagePagesChronologically(pages).flat();
}

function getNewestLoadedMessagePageLength(pages: MessageWithSwipes[][] | undefined): number {
  const newestPageIndex = getNewestLoadedMessagePageIndex(pages);
  return newestPageIndex >= 0 ? (pages?.[newestPageIndex]?.length ?? 0) : 0;
}

function trimNewestLoadedMessagePage(
  data: InfiniteData<MessageWithSwipes[]> | undefined,
  pageSize: number,
): InfiniteData<MessageWithSwipes[]> | undefined {
  const newestPageIndex = getNewestLoadedMessagePageIndex(data?.pages);
  const newestPage = newestPageIndex >= 0 ? data?.pages[newestPageIndex] : undefined;
  if (!data || !newestPage || newestPage.length <= pageSize) return data;
  const pages = [...data.pages];
  pages[newestPageIndex] = newestPage.slice(-pageSize);
  return { ...data, pages };
}

function startsNewAssistantBubble(message: { extra?: unknown } | null | undefined): boolean {
  return parseMessageExtraRecord(message?.extra).startsNewAssistantBubble === true;
}

function getPersonaSnapshotName(extra: Record<string, unknown>): string | null {
  const snapshot = extra.personaSnapshot;
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return null;
  const name = (snapshot as Record<string, unknown>).name;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

function resolveExpressionAvatarSpriteUrl(sprites: SpriteInfo[] | undefined, expression: string): string | null {
  const expressionSprites = (sprites ?? []).filter((sprite) => !sprite.expression.toLowerCase().startsWith("full_"));
  return resolveSpriteExpression(expressionSprites, expression)?.url ?? null;
}

function suppressBuiltInProfessorMariForMode(mode: string | undefined): boolean {
  return mode === "game" || mode === "roleplay";
}

const INTUITIVE_SWIPE_MIN_DISTANCE = 56;
const INTUITIVE_SWIPE_MAX_VERTICAL_DRIFT = 44;
const MEDIA_PROMPT_PREVIEW_TIMEOUT_MS = 180_000;
const SCENE_VIDEO_GENERATION_TIMEOUT_MS = 1_800_000;

function isMediaPromptPreviewTimeout(error: unknown): boolean {
  return error instanceof DOMException && error.name === "TimeoutError";
}

const shouldIgnoreIntuitiveSwipeTarget = (
  target: EventTarget | null,
  { allowEmptyMainComposer = false }: { allowEmptyMainComposer?: boolean } = {},
): boolean => {
  if (hasActiveTextSelection() || isMessageControl(target)) return true;
  if (!(target instanceof Element)) return false;
  if (
    allowEmptyMainComposer &&
    target instanceof HTMLTextAreaElement &&
    target.dataset.chatComposer === "true" &&
    target.value.length === 0
  ) {
    return false;
  }
  return Boolean(
    target.closest(
      [
        "input",
        "textarea",
        "select",
        "button",
        "a",
        '[contenteditable="true"]',
        '[role="button"]',
        "[data-radix-popper-content-wrapper]",
        "[data-no-intuitive-swipe]",
      ].join(", "),
    ),
  );
};

function closestChatScrollSurface(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Node)) return null;
  const element = target instanceof Element ? target : target.parentElement;
  return element?.closest<HTMLElement>("[data-chat-scroll]") ?? null;
}

type AgentInjectionReviewItem = {
  agentType: string;
  agentName: string;
  text: string;
};

type AgentInjectionReviewRequest = {
  chatId: string;
  injections: AgentInjectionReviewItem[];
};

type IllustratorPromptReviewRequest = {
  chatId: string;
  illustratorMessageRange?: [string, string];
  subjectOnly?: boolean;
  /** Roleplay /video's first frame: drawn without a clip, then animated once. */
  illustratorStillOnly?: boolean;
  item: ImagePromptReviewItem;
  resultData: Record<string, unknown>;
};

type CharacterRow = {
  library?: "character" | "persona";
  id: string;
  data: unknown;
  avatarPath: string | null;
  comment?: string | null;
};
type CharacterMapValue = NonNullable<ReturnType<CharacterMap["get"]>>;

function isCharacterRow(value: unknown): value is CharacterRow {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof (value as { id?: unknown }).id === "string" &&
    typeof (value as { data?: unknown }).data !== "undefined"
  );
}

function toCharacterMapValue(char: CharacterRow): CharacterMapValue {
  try {
    const parsed = typeof char.data === "string" ? JSON.parse(char.data) : char.data;
    const data = parsed && typeof parsed === "object" ? (parsed as Record<string, any>) : {};
    const extensions = data.extensions && typeof data.extensions === "object" ? data.extensions : {};
    return {
      library: char.library,
      name: data.name ?? "Unknown",
      convoDisplayName: extensions.convoDisplayName || undefined,
      phoneticName: extensions.phoneticName || undefined,
      description: data.description ?? "",
      personality: data.personality ?? "",
      backstory: extensions.backstory ?? "",
      appearance: extensions.appearance ?? "",
      scenario: data.scenario ?? "",
      example: data.mes_example ?? "",
      avatarUrl: char.avatarPath ?? null,
      nameColor: extensions.nameColor || undefined,
      dialogueColor: extensions.dialogueColor || undefined,
      boxColor: extensions.boxColor || undefined,
      avatarCrop: normalizeAvatarCrop(extensions.avatarCrop),
      conversationStatus: extensions.conversationStatus || undefined,
      conversationActivity: extensions.conversationActivity || undefined,
      nameAliases: extensions.nameAliases || undefined,
    };
  } catch {
    return {
      library: char.library,
      name: "Unknown",
      avatarUrl: char.avatarPath ?? null,
    };
  }
}

/**
 * The worn item's picture in place of the avatar (#10274), display only: the card keeps its avatar, so other chats
 * and the library don't change. Expression sprites still win where they replace avatars.
 */
function withWardrobeAvatar<T extends { avatarUrl?: string | null; avatarCrop?: CharacterMapValue["avatarCrop"] }>(
  value: T,
  avatar: WardrobeAvatar | null,
): T {
  return avatar ? { ...value, avatarUrl: avatar.path, avatarCrop: avatar.crop } : value;
}

/** The persona's worn picture, marked so user messages show it over their frozen snapshot (#10274). */
function personaWithWardrobeAvatar<T extends PersonaInfo>(info: T, avatar: WardrobeAvatar | null): T {
  return avatar ? { ...withWardrobeAvatar(info, avatar), wardrobeAvatar: true } : info;
}

// [#3164] Value comparators so the characterMap memo can keep its previous
// identity when a rebuild produced equal contents. A new map identity re-runs
// the regex+macro display pipeline for every mounted message, so renders
// triggered by the presence clock or unrelated metadata writes must not renew
// it. The field list must cover every field of the CharacterMap value type —
// a missed field would make a real change invisible to consumers.
function areCharacterMapValuesEqual(a: CharacterMapValue, b: CharacterMapValue): boolean {
  return (
    a.library === b.library &&
    a.name === b.name &&
    a.convoDisplayName === b.convoDisplayName &&
    a.phoneticName === b.phoneticName &&
    a.description === b.description &&
    a.personality === b.personality &&
    a.backstory === b.backstory &&
    a.appearance === b.appearance &&
    a.scenario === b.scenario &&
    a.example === b.example &&
    a.avatarUrl === b.avatarUrl &&
    a.nameColor === b.nameColor &&
    a.dialogueColor === b.dialogueColor &&
    a.boxColor === b.boxColor &&
    a.conversationStatus === b.conversationStatus &&
    a.conversationActivity === b.conversationActivity &&
    (a.nameAliases === b.nameAliases ||
      (Array.isArray(a.nameAliases) &&
        Array.isArray(b.nameAliases) &&
        a.nameAliases.length === b.nameAliases.length &&
        a.nameAliases.every((alias, index) => alias === b.nameAliases![index]))) &&
    // avatarCrop is a small plain object — compare by value, not reference.
    (a.avatarCrop === b.avatarCrop || JSON.stringify(a.avatarCrop ?? null) === JSON.stringify(b.avatarCrop ?? null))
  );
}

function areCharacterMapsEqual(a: CharacterMap, b: CharacterMap): boolean {
  if (a.size !== b.size) return false;
  for (const [id, value] of b) {
    const previous = a.get(id);
    if (!previous || !areCharacterMapValuesEqual(previous, value)) return false;
  }
  return true;
}

const ChatConversationSurface = lazy(async () => {
  const module = await import("./ChatConversationSurface");
  return { default: module.ChatConversationSurface };
});

const ChatRoleplaySurface = lazy(async () => {
  const module = await import("./ChatRoleplaySurface");
  return { default: module.ChatRoleplaySurface };
});

const GameSurface = lazy(async () => {
  const module = await import("../game/GameSurface");
  return { default: module.GameSurface };
});

const loadCharacterScheduleEditorModal = async () => {
  const module = await import("./CharacterScheduleEditorModal");
  return { default: module.CharacterScheduleEditorModal };
};

let characterScheduleEditorModalLoadPromise: ReturnType<typeof loadCharacterScheduleEditorModal> | null = null;

function preloadCharacterScheduleEditorModal() {
  characterScheduleEditorModalLoadPromise ??= loadCharacterScheduleEditorModal();
  return characterScheduleEditorModalLoadPromise;
}

const CharacterScheduleEditorModal = lazy(preloadCharacterScheduleEditorModal);

type FloatingPanelAnchor = ReturnType<typeof readChatToolbarFloatingPanelAnchor>;
type OpenSettingsOptions = { initialSection?: ChatSettingsInitialSection };
type TTSGenerationSnapshot = {
  chatId: string;
  beforeRevision: string | null;
  failed: boolean;
};

/** "Server unreachable" hint: the general advice everywhere, plus the Termux step on Android only. */
function serverUnreachableHint(localizeUi: (key: string) => string, userAgent: string): string {
  const base = localizeUi("ui.chat.chatarea.serverUnreachableHint");
  return /Android/i.test(userAgent) ? `${base} ${localizeUi("ui.chat.chatarea.serverUnreachableTermux")}` : base;
}

function ChatOpeningState({
  error: chatError,
  onRetry,
  onBack,
}: {
  error: unknown;
  onRetry: () => unknown;
  onBack: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const chatOpenTimedOut = isRequestTimeoutError(chatError);
  // Termux only exists on Android: elsewhere the hint just says to check the server.
  const errorMessage = chatOpenTimedOut
    ? serverUnreachableHint(localizeUi, typeof navigator !== "undefined" ? navigator.userAgent : "")
    : chatError instanceof ApiError
      ? chatError.message
      : chatError instanceof Error
        ? chatError.message
        : localizeUi("ui.chat.chatarea.openingChat");
  const hasOpenError = !!chatError;
  // When the error appears, keyboard users land on the way out: Try again, or Back to chats.
  const recoveryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (hasOpenError) recoveryRef.current?.focus({ preventScroll: true });
  }, [hasOpenError, chatOpenTimedOut]);

  return (
    <div
      data-component="ChatArea.RestoringChat"
      className="mari-app-background-paint flex flex-1 items-center justify-center overflow-hidden p-6"
    >
      <div className="flex flex-col items-center gap-3 text-center">
        {!hasOpenError && <Spinner size="lg" className="h-7 w-7 text-[var(--primary)]" />}
        {/* Announced as soon as it appears (never "Opening chat…", which is not an alert). */}
        <div className="space-y-1" role={hasOpenError ? "alert" : undefined}>
          <p className="text-sm font-medium text-[var(--foreground)]">
            {hasOpenError
              ? chatOpenTimedOut
                ? localizeUi("ui.chat.chatarea.serverUnreachable")
                : localizeUi("ui.chat.chatarea.couldNotOpenThisChat")
              : localizeUi("ui.chat.chatarea.openingChat")}
          </p>
          {hasOpenError && (
            <p className="mari-chrome-accent-text-muted mari-accent-animated max-w-sm text-xs">{errorMessage}</p>
          )}
        </div>
        {hasOpenError && (
          <div className="flex items-center gap-2">
            {/* The unreachable hint tells the user to try again after
                  foregrounding Termux; with focus-refetch globally off and
                  timeout retries disabled, this button is the recovery path. */}
            {chatOpenTimedOut && (
              <button
                ref={recoveryRef}
                type="button"
                onClick={() => void onRetry()}
                className="mari-chrome-control mari-chrome-control--small text-xs"
              >
                {localizeUi("ui.chat.chatarea.tryAgain")}
              </button>
            )}
            <button
              ref={chatOpenTimedOut ? undefined : recoveryRef}
              type="button"
              onClick={() => onBack()}
              className="mari-chrome-control mari-chrome-control--small text-xs"
            >
              {localizeUi("ui.chat.chatarea.backToChats")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const MultiplayerChat = lazy(() =>
  import("../../features/multiplayer/MultiplayerChat").then((module) => ({ default: module.MultiplayerChat })),
);

interface ChatWindowIntroProps {
  chatWindowIntroAllowed?: boolean;
  onChatWindowIntroOpenChange?: (open: boolean) => void;
}

/**
 * Regenerate replaces the message's element while the new reply streams, which took the focused Regenerate button
 * with it and dropped focus on the page's hidden heading (QC p6-03). When the press came from inside that message,
 * focus follows it: to the message while the reply streams, then back to its Regenerate button, so a keyboard user
 * can press it again or arrow through the swipes.
 */
function followRegeneratedMessageFocus(messageId: string, regenerateLabel: string) {
  const selector = `[data-message-id="${CSS.escape(messageId)}"]`;
  if (!document.activeElement?.closest(selector)) return { settle: () => {}, stop: () => {} };
  const lost = () => {
    const active = document.activeElement;
    return !active || active === document.body || (active as HTMLElement).matches("h1.sr-only, #mari-main");
  };
  const regenerateButton = (root: HTMLElement) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>("button")).find(
      (candidate) => candidate.getAttribute("aria-label") === regenerateLabel && !candidate.disabled,
    );
  let frame = 0;
  let stopTimer = 0;
  const observer = new MutationObserver(() => schedule());
  const stop = () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    window.clearTimeout(stopTimer);
  };
  const tick = () => {
    const root = document.querySelector<HTMLElement>(selector);
    const active = document.activeElement;
    // Focus moved on to something else: stop following.
    // (An old copy of the message may still hold focus for a moment while the new one mounts.)
    if (!lost() && !active?.closest(selector)) return stop();
    if (!root || (active && !lost() && active !== root && root.contains(active))) return;
    const button = regenerateButton(root);
    if (button) {
      button.focus({ preventScroll: true });
      return;
    }
    if (active === root) return;
    if (!root.hasAttribute("tabindex")) root.setAttribute("tabindex", "-1");
    root.focus({ preventScroll: true });
  };
  // After the page's own focus rescue (two frames), so the message takes focus rather than the heading.
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(tick)));
  };
  observer.observe(document.body, { childList: true, subtree: true });
  // A reply streams for a while; nothing is followed past two minutes.
  stopTimer = window.setTimeout(stop, 120_000);
  return {
    // The generation call returned: check once more (the saved reply re-renders the message), then stop
    // following so later page changes never pull focus back to this message.
    settle: () => {
      schedule();
      window.clearTimeout(stopTimer);
      stopTimer = window.setTimeout(stop, 1_500);
    },
    // Nothing was generated (confirm cancelled, chat changed): stop now.
    stop,
  };
}
/** Consecutive messages from the same speaker this far apart start a new group, with its own header and time. */
const GROUP_BREAK_GAP_MS = 60 * 60_000;

export const ChatArea = memo(function ChatArea({
  chatWindowIntroAllowed,
  onChatWindowIntroOpenChange,
}: ChatWindowIntroProps) {
  const activeChatId = useChatStore((state) => state.activeChatId);
  const { data: chat, error, refetch, isPlaceholderData, failureCount, errorUpdateCount } = useChat(activeChatId);
  const metadata = chat ? readChatMetadata(chat) : {};
  // Keep the local host registered while the next chat loads. Multiplayer registers its own host
  // once the room is ready; its setup screen must not offer Chat Settings.
  const hostsChatSettings = Boolean(activeChatId && !(metadata.multiplayerSetup === true || metadata.multiplayer));
  useEffect(() => {
    if (!hostsChatSettings) return;
    return useFloatingWindowStore.getState().registerHost(CHAT_SETTINGS_WINDOW_ID);
  }, [hostsChatSettings]);
  // The Chat Settings button shows while a chat that hosts Chat Settings is open.
  const chatSettingsHosted = useFloatingWindowStore((state) => (state.hosts[CHAT_SETTINGS_WINDOW_ID] ?? 0) > 0);
  // The overhaul opens Chat settings from the top bar (desktop and mobile), so the floating bubble goes.
  const overhaulDesktop = useOverhaulActive();
  const overhaulMobile = useOverhaulMobile();
  const overhaulActive = overhaulDesktop || overhaulMobile;
  // A fight on a board takes the whole chat area, so the settings bubble steps aside while the combat
  // pane holds the corner it sits in, and comes back when the pane is put away. The fight's top-bar
  // controls open Chat Settings either way.
  const combatPaneOnScreen = useCombatScreenStore((state) => state.round !== null && state.paneOpen);
  // Windows and popped-out drawers follow the open chat's saved layout.
  useChatWindowLayout(activeChatId ? (chat?.id === activeChatId ? chat : undefined) : null);
  useEffect(() => {
    if (activeChatId && error instanceof ApiError && error.status === 404) {
      useChatStore.getState().setActiveChatId(null);
    }
  }, [activeChatId, error]);
  // A failing detail keeps the list placeholder through its retries; show the opening state meanwhile.
  if (activeChatId && (!chat || (isPlaceholderData && (failureCount > 0 || errorUpdateCount > 0))))
    return (
      <ChatOpeningState error={error} onRetry={refetch} onBack={() => useChatStore.getState().setActiveChatId(null)} />
    );
  const chatSettingsButton =
    chat && chatSettingsHosted && !overhaulActive && !combatPaneOnScreen ? (
      <ChatSettingsBubble
        chatId={chat.id}
        mode={readChatMode(chat)}
        advancedMemory={normalizeAdvancedMemorySettings(metadata.advancedMemory).enabled}
      />
    ) : null;
  if (chat && (metadata.multiplayerSetup === true || metadata.multiplayer)) {
    return (
      <Suspense fallback={null}>
        <MultiplayerChat
          key={chat.id}
          chat={chat}
          renderGame={() => (
            <LocalChatArea
              chatWindowIntroAllowed={chatWindowIntroAllowed}
              onChatWindowIntroOpenChange={onChatWindowIntroOpenChange}
            />
          )}
        />
        {chatSettingsButton}
      </Suspense>
    );
  }
  return (
    <>
      <LocalChatArea
        chatWindowIntroAllowed={chatWindowIntroAllowed}
        onChatWindowIntroOpenChange={onChatWindowIntroOpenChange}
      />
      <SelectionLorebookButton />
      {chatSettingsButton}
    </>
  );
});

// Kept outside LocalChatArea, which unmounts while ChatArea opens a chat it has not loaded yet.
// ponytail: one small entry per chat opened this session; drop entries on chat delete if that ever matters.
const retainedExpressionTurns = new Map<string, ReturnType<typeof resolveLatestSpriteExpressionTurn>>();

function readChatMode(chat: { mode?: unknown }): ChatMode {
  return chat.mode === "conversation" || chat.mode === "game" ? chat.mode : "roleplay";
}

const LocalChatArea = memo(function LocalChatArea({
  chatWindowIntroAllowed = false,
  onChatWindowIntroOpenChange,
}: ChatWindowIntroProps) {
  const { t: localizeUi } = useUiTranslation();
  useRenderTimer("chat-area"); // [#3104 diagnostic]
  const activeChatId = useChatStore((s) => s.activeChatId);
  const streamingChatId = useChatStore((s) => s.streamingChatId);
  const isStreamingGlobal = useChatStore((s) => s.isStreaming);
  const isStreaming = isStreamingGlobal && streamingChatId === activeChatId;
  const isBackgroundIllustration = useChatStore((s) =>
    activeChatId ? s.backgroundIllustrationChatIds.has(activeChatId) : false,
  );
  const isTextStreaming = isStreaming && !isBackgroundIllustration;
  // Touch: the first reply that lands arms the one-time "Hold a message for more" tip (MOB3).
  const [replyLandedChatId, setReplyLandedChatId] = useState<string | null>(null);
  const wasTextStreamingRef = useRef(false);
  useEffect(() => {
    if (wasTextStreamingRef.current && !isTextStreaming && activeChatId) setReplyLandedChatId(activeChatId);
    wasTextStreamingRef.current = isTextStreaming;
  }, [activeChatId, isTextStreaming]);
  const isPageActive = usePageActivity();
  const regenerateMessageId = useChatStore((s) => s.regenerateMessageId);
  const chatBackground = useUIStore((s) => s.chatBackground);
  const pendingNewChatSetupId = useChatStore((s) => s.pendingNewChatSetups[activeChatId ?? ""]?.id ?? null);
  const overhaulLayoutMobile = useOverhaulMobile();
  const overhaulLayoutDesktop = useOverhaulActive();
  const overhaulLayoutActive = overhaulLayoutDesktop || overhaulLayoutMobile;
  // One first-run surface at a time, and never over a sheet, page or window (MOB12, ONB-2).
  const chatCovered = useChatCovered();
  const introSlotTaken = useFirstRunSlotTaken("chat-settings-tip");
  const gameSetupActive = useGameModeStore((state) => state.isSetupActive);
  const weatherEffects = useUIStore((s) => s.weatherEffects);
  const messagesPerPage = useUIStore((s) => s.messagesPerPage);
  const centerCompact = useUIStore((s) => s.centerCompact);
  const guideGenerations = useUIStore((s) => s.guideGenerations);
  const keepGuidanceAfterRegenerate = useUIStore((s) => s.keepGuidanceAfterRegenerate);
  const showHistoryTrimNotice = useUIStore((s) => s.showHistoryTrimNotice);
  const intuitiveSwipeNavigation = useUIStore((s) => s.intuitiveSwipeNavigation);
  const intuitiveSwipeRerollLatest = useUIStore((s) => s.intuitiveSwipeRerollLatest);
  // Touch screens in the new layout (phones, and tablets held sideways) share the swipe gestures (panel 3, PT6).
  const overhaulTouch = useOverhaulTouchMessages();
  const phoneSwipeGestures = useUIStore((s) => s.swipeGestures);
  const touchSwipesOn = overhaulTouch ? phoneSwipeGestures : intuitiveSwipeNavigation;
  const editLastMessageOnArrowUp = useUIStore((s) => s.editLastMessageOnArrowUp);
  const ttsLineVolume = useUIStore((s) => s.ttsLineVolume);
  const lastAppError = useUIStore((s) => s.lastAppError);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const loadMorePlaceRef = useRef<TranscriptPlace | null>(null);
  const isLoadingMoreRef = useRef(false);
  const intuitiveTouchStartRef = useRef<{ x: number; y: number; target: EventTarget | null } | null>(null);
  const swipeActionSeq = useRef(0);
  const pendingSwipeMutationsRef = useRef(new Map<string, Promise<void>>());
  const settingsOpen = useFloatingWindowStore((s) => s.open[CHAT_SETTINGS_WINDOW_ID] === true);
  const settingsPinned = useFloatingWindowStore((s) => s.layouts[CHAT_SETTINGS_WINDOW_ID]?.pinned === true);
  const [settingsInitialSection, setSettingsInitialSection] = useState<ChatSettingsInitialSection>(null);
  const advancedMemoryRequest = useUIStore((state) => state.advancedMemoryRequest);
  const chatSettingsRequest = useUIStore((state) => state.chatSettingsRequest);
  const [settingsAnchor, setSettingsAnchor] = useState<FloatingPanelAnchor>(null);
  // Held in the store: desktop editors (model settings, characters, agents) unmount ChatArea mid-setup.
  const wizardOpen = useChatStore((s) => s.setupWizardChatId !== null && s.setupWizardChatId === activeChatId);
  const setWizardOpen = useCallback((open: boolean) => {
    const store = useChatStore.getState();
    store.setSetupWizardChatId(open ? store.activeChatId : null);
  }, []);
  const [spriteArrangeMode, setSpriteArrangeMode] = useState(false);
  const [agentInjectionReview, setAgentInjectionReview] = useState<AgentInjectionReviewRequest | null>(null);
  const [agentInjectionDrafts, setAgentInjectionDrafts] = useState<Record<string, string>>({});
  const [illustratorPromptReview, setIllustratorPromptReview] = useState<IllustratorPromptReviewRequest | null>(null);
  const [illustratorPromptReviewSubmitting, setIllustratorPromptReviewSubmitting] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const queryClient = useQueryClient();
  // #5889: when Safari's autoplay policy blocks playback, the service parks in
  // "blocked" and waits for a user gesture instead of retrying - tell the user
  // the one tap that resumes it. Deduped by toast id across repeat blocks.
  useEffect(() => {
    let lastTtsState: ReturnType<typeof ttsService.getState> | null = null;
    return ttsService.subscribe((state) => {
      if (state === "blocked" && lastTtsState !== "blocked") {
        toast.info(localizeUi("ui.chat.chatarea.audioBlockedTapToPlay"), { id: "tts-playback-blocked" });
      } else if (state !== "blocked" && lastTtsState === "blocked") {
        // The tap that resumed playback also fulfilled the toast - a lingering
        // "tap to play" over audio that is already playing reads as broken.
        toast.dismiss("tts-playback-blocked");
      }
      lastTtsState = state;
    });
  }, [localizeUi]);
  const [deleteDialogMessageId, setDeleteDialogMessageId] = useState<string | null>(null);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedMessageIds, setSelectedMessageIdsState] = useState<Set<string>>(new Set());
  const [selectionAnchorIndex, setSelectionAnchorIndex] = useState<number | null>(null);
  // A selection started from "Export a range" (#8547): it offers export only, never delete.
  const [exportSelection, setExportSelection] = useState(false);
  // The selection an export was submitted for, so its result clears only that one and not a newer selection.
  const submittedSelectionRef = useRef<Set<string> | null>(null);
  // Every change to the selection, whatever sets it, ends the run an in-flight export was submitted for.
  const setSelectedMessageIds = useCallback<typeof setSelectedMessageIdsState>((update) => {
    submittedSelectionRef.current = null;
    setSelectedMessageIdsState(update);
  }, []);

  const {
    data: chatDetail,
    error: chatError,
    isFetched: chatDetailFetched,
    refetch: refetchChatDetail,
  } = useChat(activeChatId);
  const readFloatingPanelAnchor = useCallback((event?: ReactMouseEvent<HTMLElement>): FloatingPanelAnchor => {
    return readChatToolbarFloatingPanelAnchor(event?.currentTarget ?? null);
  }, []);
  // The drawer scrolls to its section when the section changes. A repeat request while it is open must still
  // scroll there, wherever the list was left, so reset the section and set it again on the next frame (#10222).
  // A newer request cancels a frame still pending, so an older section never lands after it.
  const settingsSectionFrameRef = useRef<number | null>(null);
  const cancelSettingsSectionFrame = useCallback(() => {
    if (settingsSectionFrameRef.current === null) return;
    window.cancelAnimationFrame(settingsSectionFrameRef.current);
    settingsSectionFrameRef.current = null;
  }, []);
  useEffect(() => cancelSettingsSectionFrame, [cancelSettingsSectionFrame]);
  const requestSettingsSectionAgain = useCallback(
    (section: ChatSettingsInitialSection) => {
      cancelSettingsSectionFrame();
      setSettingsInitialSection(null);
      settingsSectionFrameRef.current = window.requestAnimationFrame(() => {
        settingsSectionFrameRef.current = null;
        setSettingsInitialSection(section);
      });
    },
    [cancelSettingsSectionFrame],
  );
  const handleOpenSettingsPanel = useCallback(
    (event?: ReactMouseEvent<HTMLElement>, options?: OpenSettingsOptions) => {
      cancelSettingsSectionFrame();
      void preloadChatSettingsDrawer();
      const windows = useFloatingWindowStore.getState();
      const wasOpen = !!windows.open[CHAT_SETTINGS_WINDOW_ID];
      const nextOpen = event ? !wasOpen : true;
      const section = nextOpen ? (options?.initialSection ?? null) : null;
      setSettingsAnchor(nextOpen ? readFloatingPanelAnchor(event) : null);
      if (wasOpen && section) requestSettingsSectionAgain(section);
      else setSettingsInitialSection(section);
      if (nextOpen) windows.openWindow(CHAT_SETTINGS_WINDOW_ID, event?.currentTarget ?? null);
      else void requestCloseChatSettings();
    },
    [cancelSettingsSectionFrame, readFloatingPanelAnchor, requestSettingsSectionAgain],
  );
  // Other chat panels and toolbar actions dismiss Chat Settings unless it is pinned; `force` (its own
  // close button) always closes it.
  const handleCloseSettingsPanel = useCallback((options?: { force?: boolean }) => {
    // React unmounts the window after this handler returns, so a field being edited still saves on blur.
    if (useFloatingWindowStore.getState().dismissWindow(CHAT_SETTINGS_WINDOW_ID, options)) {
      blurActiveChatFloatingUiControl();
    }
  }, []);
  useEffect(() => {
    if (settingsOpen) return;
    setSettingsAnchor(null);
    setSettingsInitialSection(null);
  }, [settingsOpen]);
  useEffect(() => {
    if (!activeChatId) return;
  }, [activeChatId]);
  const closeFloatingChatDrawers = useCallback(
    (event?: Event) => {
      const preservedPanel = event ? readAnnouncedChatToolbarPanelAction(event) : null;
      if (preservedPanel !== "settings") handleCloseSettingsPanel();
      blurActiveChatFloatingUiControl({ keepWindowFocus: true });
      setPeekPromptData(null);
      setDeleteDialogMessageId(null);
    },
    [handleCloseSettingsPanel],
  );
  // A dropped agent parks a setup request; open chat settings so its modal can run.
  useEffect(() => {
    const openAgentSetup = (event: Event) => {
      const chatId = (event as CustomEvent<{ chatId?: string }>).detail?.chatId;
      if (chatId && chatId !== useChatStore.getState().activeChatId) return;
      handleOpenSettingsPanel();
    };
    window.addEventListener(CHAT_RESOURCE_AGENT_SETUP_EVENT, openAgentSetup);
    return () => window.removeEventListener(CHAT_RESOURCE_AGENT_SETUP_EVENT, openAgentSetup);
  }, [handleOpenSettingsPanel]);
  // A setup asked for before this chat was on screen (the character editor's "Show in this chat") opens on arrival.
  useEffect(() => {
    if (activeChatId && hasPendingChatAgentSetup(activeChatId)) handleOpenSettingsPanel();
  }, [activeChatId, handleOpenSettingsPanel]);

  useEffect(() => {
    const openMemorySettings = (event: Event) => {
      const chatId = (event as CustomEvent<{ chatId?: string }>).detail?.chatId;
      if (!chatId || chatId !== useChatStore.getState().activeChatId) return;
      const ui = useUIStore.getState();
      const request = ui.advancedMemoryRequest;
      ui.setAdvancedMemoryRequest(request?.chatId === chatId ? { ...request } : { chatId });
    };
    window.addEventListener(ADVANCED_MEMORY_SETTINGS_EVENT, openMemorySettings);
    return () => window.removeEventListener(ADVANCED_MEMORY_SETTINGS_EVENT, openMemorySettings);
  }, []);
  useEffect(() => {
    // A notice can return to another chat. Its layout must hydrate before choosing the window owner.
    if (!advancedMemoryRequest || advancedMemoryRequest.chatId !== chatDetail?.id || chatDetail.id !== activeChatId)
      return;
    const ui = useUIStore.getState();
    ui.setChatSettingsSectionExpanded("roleplay-memory-recall", true);
    const windows = useFloatingWindowStore.getState();
    const memoryWindowId = getDrawerWindowId(CHAT_SETTINGS_WINDOW_ID, "roleplay-memory-recall");
    // The new layout on phones and tablets shows popped-out sections in place (useDrawerPoppedOut).
    if (windows.detached[memoryWindowId] && !isOverhaulMobile()) {
      void preloadChatSettingsDrawer();
      windows.openWindow(memoryWindowId);
    } else handleOpenSettingsPanel(undefined, { initialSection: "memory-recall" });
    // Fix and scene requests belong to their existing consumers; plain navigation is complete here.
    if (
      !advancedMemoryRequest.fix &&
      !advancedMemoryRequest.sceneId &&
      ui.advancedMemoryRequest === advancedMemoryRequest
    )
      ui.setAdvancedMemoryRequest(null);
  }, [activeChatId, advancedMemoryRequest, chatDetail?.id, handleOpenSettingsPanel]);

  // Back from a surface opened in Chat Settings reopens the drawer; a pinned one that never closed stays as it is.
  useEffect(() => {
    if (!chatSettingsRequest || chatSettingsRequest.chatId !== chatDetail?.id || chatDetail.id !== activeChatId) return;
    const settingsOpen = !!useFloatingWindowStore.getState().open[CHAT_SETTINGS_WINDOW_ID];
    if (!settingsOpen || (chatSettingsRequest.focus && chatSettingsRequest.section)) {
      useMobileChatSettingsNav.getState().setPendingPlace(chatSettingsRequest.mobileNav ?? null);
      handleOpenSettingsPanel(undefined, {
        initialSection: chatSettingsRequest.section as ChatSettingsInitialSection,
      });
    }
    useUIStore.getState().consumeChatSettingsRequest();
  }, [activeChatId, chatDetail?.id, chatSettingsRequest, handleOpenSettingsPanel]);

  // The Chat Summary agent's "open summaries" link and the omnibar's chat tool rows land on their Chat Settings drawer.
  useEffect(() => {
    const requests = [
      [CHAT_SUMMARY_OPEN_REQUEST_EVENT, "summary"],
      [CHAT_LOREBOOK_ENTRIES_OPEN_REQUEST_EVENT, "active-context"],
      [CHAT_SEARCH_OPEN_REQUEST_EVENT, "message-search"],
    ] as const;
    const listeners = requests.map(([eventName, initialSection]) => {
      const listener = (event: Event) => {
        const chatId = (event as CustomEvent<{ chatId?: string }>).detail?.chatId;
        if (chatId !== useChatStore.getState().activeChatId) return;
        // Chat Summary is Roleplay's; popped out into its own window, that window opens instead (#11136).
        if (initialSection === "summary") {
          const windows = useFloatingWindowStore.getState();
          const summaryWindowId = getDrawerWindowId(CHAT_SETTINGS_WINDOW_ID, "roleplay-chat-summary");
          if (windows.detached[summaryWindowId]) {
            void preloadChatSettingsDrawer();
            // Shrunk to its button, it opens from there as a click would: a window never opened has no saved place
            // for openWindow to restore (Chat Settings' Find does the same).
            const bubble = document.querySelector<HTMLElement>(
              `.mari-window-bubble[data-window="${CSS.escape(summaryWindowId)}"]`,
            );
            if (bubble) bubble.click();
            else windows.openWindow(summaryWindowId);
            return;
          }
        }
        handleOpenSettingsPanel(undefined, { initialSection });
      };
      window.addEventListener(eventName, listener);
      return [eventName, listener] as const;
    });
    return () => listeners.forEach(([eventName, listener]) => window.removeEventListener(eventName, listener));
  }, [handleOpenSettingsPanel]);

  // An omnibar row that names a setting inside Chat Settings opens the drawer at that section.
  useEffect(() => {
    const openSection = (event: Event) => {
      const detail = (
        event as CustomEvent<{ chatId?: string; section?: "advanced-parameters" | "memory-recall" | `agent:${string}` }>
      ).detail;
      if (detail?.chatId !== useChatStore.getState().activeChatId || !detail.section) return;
      // Drawer already open: scroll to the section again.
      if (useFloatingWindowStore.getState().open[CHAT_SETTINGS_WINDOW_ID]) {
        requestSettingsSectionAgain(detail.section);
        return;
      }
      handleOpenSettingsPanel(undefined, { initialSection: detail.section });
    };
    window.addEventListener(CHAT_SETTINGS_SECTION_OPEN_REQUEST_EVENT, openSection);
    return () => window.removeEventListener(CHAT_SETTINGS_SECTION_OPEN_REQUEST_EVENT, openSection);
  }, [handleOpenSettingsPanel, requestSettingsSectionAgain]);

  // "Export a range" in Chat Branches: close Chat Settings (unless pinned) so the messages can be picked.
  useEffect(() => {
    const startRangeExport = (event: Event) => {
      const chatId = (event as CustomEvent<{ chatId?: string }>).detail?.chatId;
      if (!chatId || chatId !== useChatStore.getState().activeChatId) return;
      handleCloseSettingsPanel();
      setDeleteDialogMessageId(null);
      setSelectedMessageIds(new Set());
      setSelectionAnchorIndex(null);
      setExportSelection(true);
      setMultiSelectMode(true);
    };
    window.addEventListener(CHAT_MESSAGE_RANGE_EXPORT_REQUEST_EVENT, startRangeExport);
    return () => window.removeEventListener(CHAT_MESSAGE_RANGE_EXPORT_REQUEST_EVENT, startRangeExport);
  }, [handleCloseSettingsPanel]);

  useEffect(() => {
    window.addEventListener(CHAT_TOOLBAR_ACTION_EVENT, closeFloatingChatDrawers);
    window.addEventListener(CHAT_FLOATING_UI_DISMISS_EVENT, closeFloatingChatDrawers);
    return () => {
      window.removeEventListener(CHAT_TOOLBAR_ACTION_EVENT, closeFloatingChatDrawers);
      window.removeEventListener(CHAT_FLOATING_UI_DISMISS_EVENT, closeFloatingChatDrawers);
    };
  }, [closeFloatingChatDrawers]);
  const chat = chatDetail ?? null;
  const rawMode = (chat as unknown as { mode?: string })?.mode;
  // Remember the last known chat mode so that a transient `undefined` from
  // React Query (cache invalidation, Suspense remount, concurrent batching)
  // doesn't reset the layout from roleplay to conversation mid-session.
  const lastModeRef = useRef<string>("conversation");
  if (rawMode) lastModeRef.current = rawMode;
  const chatMode = rawMode ?? lastModeRef.current;
  const isRoleplay = chatMode === "roleplay";
  const suppressBuiltInProfessorMari = suppressBuiltInProfessorMariForMode(chatMode);
  const isGameChat = chatMode === "game";
  const messagePageSize = messagesPerPage;
  const {
    data: msgData,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useChatMessages(activeChatId, messagePageSize, !!chat);
  const messages = useMemo<MessageWithSwipes[] | undefined>(
    () => flattenLoadedMessagePages(msgData?.pages, messagePageSize),
    [messagePageSize, msgData?.pages],
  );
  const handleChatWindowIntroOpenChange = useCallback(
    (open: boolean) => onChatWindowIntroOpenChange?.(open),
    [onChatWindowIntroOpenChange],
  );
  const newestMessagePageLength = getNewestLoadedMessagePageLength(msgData?.pages);
  useEffect(() => {
    if (!activeChatId || messagePageSize <= 0 || newestMessagePageLength <= messagePageSize) return;
    queryClient.setQueryData<InfiniteData<MessageWithSwipes[]>>(chatKeys.messages(activeChatId), (old) => {
      return trimNewestLoadedMessagePage(old, messagePageSize);
    });
  }, [activeChatId, messagePageSize, newestMessagePageLength, queryClient]);
  // #4703: bound the page depth of chats the user has navigated away from.
  // Their old pages re-fetch on demand via Load More; keeping them would let
  // any later refetch of that chat re-drain its full loaded history.
  useEffect(() => {
    trimInactiveMessagePageCaches(queryClient, activeChatId);
  }, [activeChatId, queryClient]);
  const { data: messageCountData } = useChatMessageCount(activeChatId);
  const totalMessageCount = messageCountData?.count ?? messages?.length ?? 0;
  const loadedMessageCount = messages?.length ?? 0;
  const messageOffset = messages ? totalMessageCount - messages.length : 0;
  const messageIdByOrderIndex = useMemo(() => {
    const map = new Map<number, string>();
    if (!messages) return map;
    messages.forEach((message, index) => {
      map.set(messageOffset + index, message.id);
    });
    return map;
  }, [messageOffset, messages]);
  const { data: gameLibraryCharacters } = useCharacterListRows({
    enabled: !!chat?.id && chat.id === activeChatId && isGameChat,
    includeBuiltIn: true,
  });
  // Only the selected identity card is needed here, so fetch that one row
  // instead of the whole character library. (#5583)
  const identityCharacterId = isGameChat ? null : (chat?.personaCharacterId ?? null);
  const identityCharacterQueries = useQueries({
    queries: (identityCharacterId ? [identityCharacterId] : []).map((id) => ({
      queryKey: characterKeys.detail(id),
      queryFn: () => api.get<CharacterRow>(`/characters/${id}`),
      enabled: !!chat?.id && chat.id === activeChatId,
      retry: false,
      staleTime: 5 * 60_000,
    })),
  });
  const identityCharacterRow = identityCharacterQueries[0]?.data ?? null;
  const deleteMessage = useDeleteMessage(activeChatId);
  const deleteMessages = useDeleteMessages(activeChatId);
  const { mutate: exportChat } = useExportChat();
  const deleteSwipe = useDeleteSwipe(activeChatId);
  const deleteOtherSwipes = useDeleteOtherSwipes(activeChatId);
  const { mutate: updateMessage, mutateAsync: updateMessageAsync } = useUpdateMessage(activeChatId);
  const { mutate: updateMessageExtra } = useUpdateMessageExtra(activeChatId);
  const peekPrompt = usePeekPrompt();
  const branchChat = useBranchChat();
  const branchPendingRef = useRef(false);
  const { generate, retryAgents } = useGenerate();
  // A failed reply leaves a quiet "Failed · Retry" line under the user message that
  // triggered it — conversation/roleplay only, derived from lastAppError (no new storage).
  // Dismissed on edit (see handleEdit/handleRoleplayEdit below) and on delete
  // (see handleDeleteConfirm below); also clears on the next successful reply
  // since lastAppError itself clears or moves on to a different action, and
  // hides while a reply to a newer message is still streaming.
  const [dismissedFailedReplyId, setDismissedFailedReplyId] = useState<string | null>(null);
  useEffect(() => {
    setDismissedFailedReplyId(null);
  }, [lastAppError]);
  // The failure is also saved on the message, so the line survives a reload and shows on other devices (QC panel 5,
  // M15); lib/failed-reply.ts.
  const failedReply = useMemo(
    () =>
      resolveFailedReply(messages, {
        liveReason:
          lastAppError?.action === "Generate reply" && lastAppError.chatId === activeChatId
            ? lastAppError.message || "failed"
            : null,
        streaming: isStreaming,
        dismissedId: dismissedFailedReplyId,
      }),
    [isStreaming, lastAppError, activeChatId, messages, dismissedFailedReplyId],
  );
  const failedReplyMessageId = failedReply.messageId;
  const failedReplyPersistId = failedReply.persist?.messageId ?? null;
  const failedReplyPersistReason = failedReply.persist?.reason ?? null;
  const failedReplyClearKey = failedReply.clear.join(",");
  useEffect(() => {
    if (!failedReplyPersistId || !failedReplyPersistReason) return;
    updateMessageExtra({
      messageId: failedReplyPersistId,
      extra: { [FAILED_REPLY_EXTRA_KEY]: failedReplyPersistReason },
    });
  }, [failedReplyPersistId, failedReplyPersistReason, updateMessageExtra]);
  useEffect(() => {
    if (!failedReplyClearKey) return;
    for (const messageId of failedReplyClearKey.split(",")) {
      updateMessageExtra({ messageId, extra: { [FAILED_REPLY_EXTRA_KEY]: null } });
    }
  }, [failedReplyClearKey, updateMessageExtra]);
  const handleRetryFailedReply = useCallback(() => {
    if (!activeChatId || isStreaming) return;
    void generate({ chatId: activeChatId, connectionId: null });
  }, [activeChatId, isStreaming, generate]);
  // The omnibar's Fix row lists the chat's other connections; picking one
  // retries with it just for this message, without changing the chat's own
  // connection.
  const handleRetryWithConnection = useCallback(
    (connectionId: string) => {
      if (!activeChatId || isStreaming) return;
      void generate({ chatId: activeChatId, connectionId });
    },
    [activeChatId, isStreaming, generate],
  );
  const generateGallerySelfie = useGenerateGallerySelfie(activeChatId ?? "");
  const { mutateAsync: setActiveSwipe } = useSetActiveSwipe(activeChatId);
  const setActiveChatId = useChatStore((s) => s.setActiveChatId);
  const pendingNewChatMode = useChatStore((s) => s.pendingNewChatMode);
  const failedAgentTypes = useAgentStore((s) =>
    activeChatId && s.failedAgentChatId && s.failedAgentChatId !== activeChatId
      ? EMPTY_AGENT_TYPES
      : s.failedAgentTypes,
  );
  const agentProcessing = useAgentStore((s) =>
    activeChatId ? s.processingChatIds.includes(activeChatId) : s.isProcessing,
  );

  useEffect(() => {
    if (!activeChatId) return;
    if (chatDetail || !chatDetailFetched) return;
    if (chatError) return;
    setActiveChatId(null);
  }, [activeChatId, chatDetail, chatDetailFetched, chatError, setActiveChatId]);

  useEffect(() => {
    const handleReviewRequest = (event: Event) => {
      const detail = (event as CustomEvent<AgentInjectionReviewRequest>).detail;
      if (!detail?.chatId || !Array.isArray(detail.injections)) return;
      if (detail.chatId !== useChatStore.getState().activeChatId) return;
      setAgentInjectionReview(detail);
      setAgentInjectionDrafts(
        Object.fromEntries(detail.injections.map((injection) => [injection.agentType, injection.text])),
      );
    };
    window.addEventListener("marinara:agent-injection-review", handleReviewRequest);
    return () => window.removeEventListener("marinara:agent-injection-review", handleReviewRequest);
  }, []);

  useEffect(() => {
    const handleIllustratorPromptReview = (event: Event) => {
      const detail = (event as CustomEvent<IllustratorPromptReviewRequest>).detail;
      if (!detail?.chatId || !detail.item || !detail.resultData) return;
      if (detail.chatId !== useChatStore.getState().activeChatId) return;
      event.preventDefault(); // Tells the run that its review is taken.
      setIllustratorPromptReviewSubmitting(false);
      setIllustratorPromptReview(detail);
    };
    window.addEventListener("marinara:image-prompt-review", handleIllustratorPromptReview);
    return () => window.removeEventListener("marinara:image-prompt-review", handleIllustratorPromptReview);
  }, []);

  const handleContinueAgentInjectionReview = useCallback(() => {
    if (!agentInjectionReview) return;
    const overrides = agentInjectionReview.injections.map((injection) => ({
      agentType: injection.agentType,
      agentName: injection.agentName,
      text: agentInjectionDrafts[injection.agentType] ?? injection.text,
    }));
    const chatId = agentInjectionReview.chatId;
    setAgentInjectionReview(null);
    setAgentInjectionDrafts({});
    void generate({ chatId, connectionId: null, agentInjectionOverrides: overrides });
  }, [agentInjectionDrafts, agentInjectionReview, generate]);

  const handleCloseAgentInjectionReview = useCallback(() => {
    setAgentInjectionReview(null);
    setAgentInjectionDrafts({});
  }, []);

  const handleContinueIllustratorPromptReview = useCallback(
    async (overrides: ImagePromptOverride[]) => {
      if (!illustratorPromptReview || illustratorPromptReviewSubmitting) return;
      const override = overrides.find((entry) => entry.id === illustratorPromptReview.item.id);
      if (!override?.prompt.trim()) return;
      setIllustratorPromptReviewSubmitting(true);
      let drawnGalleryImageId: string | null = null;
      const success = await retryAgents(illustratorPromptReview.chatId, ["illustrator"], {
        illustratorMessageRange: illustratorPromptReview.illustratorMessageRange,
        illustratorPromptReviewOverride: {
          resultData: illustratorPromptReview.resultData,
          ...(illustratorPromptReview.subjectOnly ? { subjectOnly: true } : {}),
          prompt: override.prompt,
          ...(override.negativePrompt ? { negativePrompt: override.negativePrompt } : {}),
        },
        illustratorRetryTargets: [illustratorPromptReview.item.kind === "background" ? "background" : "illustration"],
        ...(illustratorPromptReview.illustratorStillOnly
          ? {
              illustratorStillOnly: true,
              onIllustration: (galleryImageId: string) => {
                drawnGalleryImageId ??= galleryImageId;
              },
            }
          : {}),
      });
      setIllustratorPromptReviewSubmitting(false);
      if (success) setIllustratorPromptReview(null);
      // The animate call works on the open chat, so a picture drawn after the user moved to another chat stays a
      // picture.
      if (
        success &&
        illustratorPromptReview.illustratorStillOnly &&
        useChatStore.getState().activeChatId === illustratorPromptReview.chatId
      ) {
        await animateDrawnPictureRef.current?.(drawnGalleryImageId);
      }
    },
    [illustratorPromptReview, illustratorPromptReviewSubmitting, retryAgents],
  );

  const handleCloseIllustratorPromptReview = useCallback(() => {
    if (illustratorPromptReviewSubmitting) return;
    setIllustratorPromptReview(null);
  }, [illustratorPromptReviewSubmitting]);

  const makeHtmlArtifact = useRoleplayHtmlArtifact().mutateAsync;
  const handleHtml = useCallback(
    async (prompt?: string) => {
      if (!activeChatId || !prompt) return;
      const toastId = toast.loading(localizeUi("ui.chat.chatarea.makingHtmlArtifact"));
      try {
        await makeHtmlArtifact({ chatId: activeChatId, prompt });
      } finally {
        toast.dismiss(toastId);
      }
    },
    [activeChatId, makeHtmlArtifact, localizeUi],
  );

  const handleIllustrateWithAgent = useCallback(
    async (agentType: string) => {
      if (activeChatId) await retryAgents(activeChatId, [agentType], { forceImageGeneration: true });
    },
    [activeChatId, retryAgents],
  );
  const handleIllustrate = useCallback(
    (prompt?: string, messageRange?: [string, string], promptTemplateId?: string, characterNames?: string[]) => {
      if (!activeChatId) return;
      const castOptions = characterNames?.length ? { illustratorCharacterNames: characterNames } : {};
      // /illustrate template=…: that Prompt Mode writes the prompt this once, with the typed text as its guidance.
      // References follow the chat's switches, and a prompt review comes from the server after the writer runs.
      // characters="…" also needs the writer: it narrows who the writer draws, which typed text alone would skip.
      if (promptTemplateId || (prompt && characterNames?.length)) {
        return retryAgents(activeChatId, ["illustrator"], {
          illustratorRetryTargets: ["illustration"],
          illustratorMessageRange: messageRange,
          ...(promptTemplateId ? { agentPromptTemplateIds: { illustrator: promptTemplateId } } : {}),
          ...(prompt ? { illustratorRequest: prompt } : {}),
          ...castOptions,
        });
      }
      const resultData = { prompt, characters: [] };
      if (prompt && useUIStore.getState().reviewImagePromptsBeforeSend) {
        setIllustratorPromptReview({
          chatId: activeChatId,
          subjectOnly: true,
          illustratorMessageRange: messageRange,
          resultData,
          item: {
            id: "roleplay-scene-illustration",
            kind: "illustration",
            title: localizeUi("ui.chat.chatgallery.illustrate"),
            prompt,
          },
        });
        return;
      }
      return retryAgents(activeChatId, ["illustrator"], {
        illustratorRetryTargets: ["illustration"],
        illustratorMessageRange: messageRange,
        ...(prompt ? { illustratorPromptReviewOverride: { prompt, subjectOnly: true, resultData } } : {}),
        ...castOptions,
      });
    },
    [activeChatId, localizeUi, retryAgents],
  );

  const illustratorPromptReviewModal = (
    <ImagePromptReviewModal
      open={!!illustratorPromptReview}
      items={illustratorPromptReview ? [illustratorPromptReview.item] : []}
      isSubmitting={illustratorPromptReviewSubmitting}
      onCancel={handleCloseIllustratorPromptReview}
      onConfirm={(overrides) => void handleContinueIllustratorPromptReview(overrides)}
    />
  );

  // Character IDs in the active chat. Keyed on the raw characterIds field
  // (all getChatCharacterIds reads) so chat-detail refetches that only bump
  // other fields don't renew the array identity. [#3164]
  const chatCharacterIdsRaw = chat?.characterIds;
  const chatCharIds = useMemo(() => getChatCharacterIds({ characterIds: chatCharacterIdsRaw }), [chatCharacterIdsRaw]);
  // A merged group's greetings each show their own character (QC panel 2, D5). Only once the chat's start is loaded.
  const groupGreetingIds = useMemo(
    () =>
      hasNextPage
        ? null
        : findGroupGreetingIds(
            messages,
            chatCharIds,
            (message) => message.role === "user" && !isMessageHiddenFromUser(message as MessageWithSwipes),
          ),
    [chatCharIds, hasNextPage, messages],
  );
  const chatPersonaId = chat?.personaId ?? null;
  const { data: chatPersona, isLoading: chatPersonaLoading } = usePersona(chatPersonaId, { inChat: true });

  const activeCharacterQueries = useQueries({
    queries: chatCharIds.map((id) => ({
      queryKey: characterKeys.detail(id),
      queryFn: () => api.get<CharacterRow>(`/characters/${id}`),
      enabled: !!chat?.id && !isGamePartyNpcId(id),
      retry: false,
      staleTime: 5 * 60_000,
    })),
  });
  // [#3164] useQueries returns a fresh result array every render while the
  // underlying row objects are cache-stable — reuse the previous array when
  // every element is unchanged so the characterMap memo below (and everything
  // downstream of it) keeps its identity across unrelated re-renders.
  const chatCharacterRowsRef = useRef<CharacterRow[]>([]);
  const chatCharacterRows = useMemo(() => {
    const next = activeCharacterQueries.map((query) => query.data).filter(isCharacterRow);
    const previous = chatCharacterRowsRef.current;
    if (previous.length === next.length && next.every((row, index) => row === previous[index])) {
      return previous;
    }
    chatCharacterRowsRef.current = next;
    return next;
  }, [activeCharacterQueries]);

  // A 60s-cadence clock so schedule/override-derived presence refreshes when time
  // alone changes the effective status (mirrors the presence pill's refetch).
  const presenceNow = usePresenceClock();

  // Build character lookup map from the active chat's characters only. Library
  // panels can load the whole catalog; the chat surface should not.
  const characterMapRef = useRef<CharacterMap>(new Map());
  // The active chat already reads its own cards. Only extra party members and the GM need another query.
  const extraGameIds = useMemo(
    () => (isGameChat ? gameCardIds(parseChatMetadata(chat?.metadata)).filter((id) => !chatCharIds.includes(id)) : []),
    [chat?.metadata, chatCharIds, isGameChat],
  );
  const gameChatCards = useCardsByIds(extraGameIds, !!chat?.id && chat.id === activeChatId && isGameChat);
  const gameCards = useMemo(
    () =>
      isGameChat
        ? mergeCardsById<CharacterRow>(chatCharacterRows, [...gameChatCards, ...(gameLibraryCharacters ?? [])])
        : [],
    [isGameChat, chatCharacterRows, gameLibraryCharacters, gameChatCards],
  );
  const personaCards = useCardsByIds(chatPersonaId ? [chatPersonaId] : []);
  const personaCard = personaCards[0];

  const characterMap: CharacterMap = useMemo(() => {
    const map: CharacterMap = new Map();
    for (const char of chatCharacterRows) {
      const avatar = chatWardrobeAvatar(chat?.metadata, "character", char.id, cardWardrobe(char.data));
      map.set(char.id, withWardrobeAvatar(toCharacterMapValue(char), avatar));
    }
    const convoMeta = parseChatMetadata(chat?.metadata);
    const archivedSnapshots = convoMeta.archivedCharacterSnapshots as Record<string, unknown> | undefined;
    if (archivedSnapshots && typeof archivedSnapshots === "object" && !Array.isArray(archivedSnapshots)) {
      for (const [id, value] of Object.entries(archivedSnapshots)) {
        if (!value || typeof value !== "object" || Array.isArray(value)) continue;
        if (map.has(id)) continue;
        const snapshot = value as CharacterMapValue;
        if (typeof snapshot.name !== "string") continue;
        map.set(id, {
          name: snapshot.name,
          convoDisplayName: snapshot.convoDisplayName,
          description: snapshot.description ?? "",
          personality: snapshot.personality ?? "",
          backstory: snapshot.backstory ?? "",
          appearance: snapshot.appearance ?? "",
          scenario: snapshot.scenario ?? "",
          example: snapshot.example ?? "",
          avatarUrl: snapshot.avatarUrl ?? null,
          avatarCrop: normalizeAvatarCrop(snapshot.avatarCrop),
          nameColor: snapshot.nameColor,
          dialogueColor: snapshot.dialogueColor,
          boxColor: snapshot.boxColor,
        });
      }
    }
    // Overlay per-chat presence status so status dots reflect this chat, not the last chat to
    // generate. Prefer the live override/schedule-derived status (matching the presence pill, via
    // the shared resolver) over the generation-time snapshot, which only refreshes on generation.
    const chatStatuses = convoMeta.conversationCharacterStatuses as
      Record<string, { status?: string; activity?: string }> | undefined;
    const presenceIds = new Set<string>([
      ...Object.keys(chatStatuses ?? {}),
      ...Object.keys((convoMeta.conversationStatusOverrides as Record<string, unknown> | undefined) ?? {}),
      ...Object.keys((convoMeta.characterSchedules as Record<string, unknown> | undefined) ?? {}),
      // A chat with schedules off has no cached schedules to key off, but its
      // characters still need the always-online answer instead of the card's
      // global status.
      ...(convoMeta.conversationSchedulesEnabled === false ? chatCharIds : []),
    ]);
    for (const id of presenceIds) {
      const existing = map.get(id);
      if (!existing) continue;
      const live = resolveLiveConversationStatus(convoMeta, id, presenceNow);
      if (live) {
        map.set(id, { ...existing, conversationStatus: live.status, conversationActivity: live.activity });
        continue;
      }
      const info = chatStatuses?.[id];
      if (info?.status) {
        map.set(id, {
          ...existing,
          conversationStatus: info.status as any,
          conversationActivity: info.activity ?? existing.conversationActivity,
        });
      }
    }
    // [#3164] Presence-clock ticks and metadata writes that didn't change any
    // displayed character field must not renew the map identity — a new
    // identity re-runs the regex+macro display pipeline for every mounted
    // message across all three chat surfaces.
    if (areCharacterMapsEqual(characterMapRef.current, map)) return characterMapRef.current;
    characterMapRef.current = map;
    return map;
  }, [chatCharacterRows, chat?.metadata, presenceNow, chatCharIds]);

  const characterNames = useMemo(
    () => chatCharIds.map((id) => characterMap.get(id)?.name).filter((n): n is string => !!n),
    [characterMap, chatCharIds],
  );

  // [#3104 diagnostic] Re-render driver probe: names which source input changed
  // on each ChatArea render (and flags IDLE re-renders = a loop). Inert unless
  // localStorage.mariPerfVerbose = "1".
  useWhyRender("chat-area", () => ({
    activeChatId,
    chatMode,
    isStreaming,
    isLoading,
    chatDetail,
    msgPages: msgData?.pages,
    messages,
    messageCountData,
    characterMap,
    presenceNow,
    agentProcessing,
    failedAgentTypes,
    chatBackground,
    weatherEffects,
    messagesPerPage,
    regenerateMessageId,
    streamingChatId,
    isPageActive,
    pendingNewChatMode,
  }));

  const gameCharacters = useMemo(() => {
    if (!isGameChat || !gameCards) return [];
    return (
      gameCards as Array<{ id: string; data: string; comment?: string | null; avatarPath: string | null }>
    ).flatMap((c) => {
      if (c.id === PROFESSOR_MARI_ID) return [];
      try {
        const parsed = typeof c.data === "string" ? JSON.parse(c.data) : c.data;
        const display = parseCharacterDisplayData({ data: parsed, comment: c.comment });
        return [
          {
            id: c.id,
            name: display.name,
            comment: display.comment,
            avatarUrl: c.avatarPath ?? undefined,
            avatarCrop: display.avatarCrop ?? null,
            combatIcon: parseCombatIconChoice(parsed.extensions?.combatIcon),
            nameColor: parsed.extensions?.nameColor || undefined,
            dialogueColor: parsed.extensions?.dialogueColor || undefined,
            description: parsed.description ?? "",
            personality: parsed.personality ?? "",
            backstory: parsed.extensions?.backstory ?? "",
            appearance: parsed.extensions?.appearance ?? "",
            tags: parsed.tags ?? [],
            // The card's own Game Mode sheet, shown in the party pane until the game tracks stats itself.
            rpgStats: parsed.extensions?.rpgStats?.enabled ? parsed.extensions.rpgStats : undefined,
          },
        ];
      } catch {
        return [{ id: c.id, name: "Unknown" }];
      }
    });
  }, [gameCards, isGameChat]);

  // Chat persona info (for user message styling: name, avatar, colors)
  const personaInfo = useMemo(() => {
    if (chat?.personaCharacterId) {
      const row = identityCharacterRow;
      if (row && row.id === chat.personaCharacterId) {
        try {
          const rawData = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
          const data = rawData && typeof rawData === "object" && !Array.isArray(rawData) ? rawData : {};
          const extensions = data?.extensions ?? {};
          const conversationStatus =
            extensions.conversationStatus === "online" ||
            extensions.conversationStatus === "idle" ||
            extensions.conversationStatus === "dnd" ||
            extensions.conversationStatus === "offline"
              ? extensions.conversationStatus
              : undefined;
          const info = {
            id: row.id,
            source: "character" as const,
            library: row.library,
            name: typeof data?.name === "string" && data.name.trim() ? data.name : "Unknown",
            convoDisplayName: typeof extensions.convoDisplayName === "string" ? extensions.convoDisplayName : undefined,
            phoneticName: typeof extensions.phoneticName === "string" ? extensions.phoneticName : undefined,
            description: typeof data?.description === "string" ? data.description : undefined,
            personality: typeof data?.personality === "string" ? data.personality : undefined,
            scenario: typeof data?.scenario === "string" ? data.scenario : undefined,
            backstory: typeof extensions.backstory === "string" ? extensions.backstory : undefined,
            appearance: typeof extensions.appearance === "string" ? extensions.appearance : undefined,
            avatarUrl: row.avatarPath || undefined,
            avatarCrop: normalizeAvatarCrop(extensions.avatarCrop),
            combatIcon: parseCombatIconChoice(extensions.combatIcon),
            nameAliases: Array.isArray(extensions.nameAliases)
              ? extensions.nameAliases.filter((alias: unknown): alias is string => typeof alias === "string")
              : undefined,
            nameColor: typeof extensions.nameColor === "string" ? extensions.nameColor : undefined,
            dialogueColor: typeof extensions.dialogueColor === "string" ? extensions.dialogueColor : undefined,
            boxColor: typeof extensions.boxColor === "string" ? extensions.boxColor : undefined,
            conversationStatus,
            conversationActivity:
              typeof extensions.conversationActivity === "string" ? extensions.conversationActivity : undefined,
          };
          return personaWithWardrobeAvatar(
            info,
            chatWardrobeAvatar(chat.metadata, "character", row.id, extensions.wardrobe),
          );
        } catch {
          return undefined;
        }
      }
      return undefined;
    }
    const persona = chatPersona;
    if (!persona) return undefined;
    return personaWithWardrobeAvatar(
      {
        id: persona.id,
        source: "persona" as const,
        library: personaCard?.library,
        name: persona.name,
        convoDisplayName: persona.convoDisplayName || undefined,
        phoneticName: persona.phoneticName || undefined,
        description: persona.description,
        personality: persona.personality || undefined,
        scenario: persona.scenario || undefined,
        backstory: persona.backstory || undefined,
        appearance: persona.appearance || undefined,
        avatarUrl: persona.avatarPath || undefined,
        avatarCrop: persona.avatarCrop ?? null,
        combatIcon: parseCombatIconChoice(persona.personaStats?.combatIcon),
        nameAliases: persona.nameAliases?.length ? persona.nameAliases : undefined,
        nameColor: persona.nameColor || undefined,
        dialogueColor: persona.dialogueColor || undefined,
        boxColor: persona.boxColor || undefined,
      },
      chatWardrobeAvatar(chat?.metadata, "persona", persona.id, persona.wardrobe),
    );
  }, [chat, chatPersona, identityCharacterRow, personaCard?.library]);

  // What each sprite owner wears in this chat (#10076), so the overlay shows that folder's sprites even before
  // the Expression Engine runs (and while a reply loads). Same rule as the server's Expression Engine list.
  const spriteWardrobeLinks = useMemo(() => {
    const links: Record<string, WardrobeSpriteLink> = {};
    const metadata = chat?.metadata;
    for (const row of [...chatCharacterRows, ...(identityCharacterRow ? [identityCharacterRow] : [])]) {
      const link = chatWardrobeSpriteLink(metadata, "character", row.id, cardWardrobe(row.data));
      if (link) links[row.id] = link;
    }
    if (chatPersona) {
      const link = chatWardrobeSpriteLink(metadata, "persona", chatPersona.id, chatPersona.wardrobe);
      if (link) links[chatPersona.id] = link;
    }
    return links;
  }, [chat?.metadata, chatCharacterRows, chatPersona, identityCharacterRow]);
  // Sprite owners whose card is still loading: their wardrobe isn't known yet, so the overlay holds their sprite
  // back instead of showing the plain one first. A failed load ends it like a finished one.
  const spriteWardrobeLoadingKey = [
    ...chatCharIds.filter((_, index) => activeCharacterQueries[index]?.isLoading),
    ...(chat?.personaCharacterId && identityCharacterQueries[0]?.isLoading ? [chat.personaCharacterId] : []),
    ...(chatPersonaId && chatPersonaLoading ? [chatPersonaId] : []),
  ].join("\n");
  const spriteWardrobeLoadingIds = useMemo(
    () => (spriteWardrobeLoadingKey ? spriteWardrobeLoadingKey.split("\n") : []),
    [spriteWardrobeLoadingKey],
  );

  const { startEncounter } = useEncounter();
  const { concludeScene, abandonScene, forkScene, isForking } = useScene();
  const encounterActive = useEncounterStore((s) => s.active || s.showConfigModal);
  const roleplaySpriteScale = useUIStore((s) => s.roleplaySpriteScale);
  const [localSpriteVisualSettings, setLocalSpriteVisualSettings] = useState<LocalSpriteVisualSettings>(() =>
    loadLocalSpriteVisualSettings(chat?.id),
  );

  // Sprite sidebar settings from chat metadata
  const chatMeta = useMemo(() => {
    if (!chat) return {};
    const raw = (chat as unknown as { metadata?: string | Record<string, unknown> }).metadata;
    return parseChatMetadata(raw);
  }, [chat]);
  const { data: connectedChat } = useChat(chat?.connectedChatId ?? null);
  const { data: activeSceneChat } = useChat(chatMeta.activeSceneChatId || null);
  // The overhaul's chat help opens from its button and the first-run tutorial, so no chat count is asked for.
  const chatHelpMode = readChatHelpMode(chatMode);

  const updateSpriteLayoutMeta = useUpdateChatMetadata({ serialize: true });
  /** The chat's per-character layout with every edit not yet shown, so edits made before React commits (two
   *  avatars resized at once) each build on the one before. Follows the chat's saved value when that changes. */
  const chatCharacterOverridesRef = useRef<{
    chatId?: string;
    overrides: Record<string, SpriteCharacterVisualSettings>;
  }>({ chatId: chat?.id, overrides: {} });
  // The latest saved device layout, so edits queued before React commits each build on the one before.
  const localSpriteVisualSettingsRef = useRef({ chatId: chat?.id, settings: localSpriteVisualSettings });
  useEffect(() => {
    const chatId = chat?.id;
    const settings = loadLocalSpriteVisualSettings(chatId);
    localSpriteVisualSettingsRef.current = { chatId, settings };
    setLocalSpriteVisualSettings(settings);
    if (!chatId) return;
    // Side, sizes, opacity and Expression Avatars were once kept per browser. The first device to open the chat
    // brings its old choices along; once the chat holds a layout, a device's older one is dropped. The server is
    // asked whether the chat holds one, as the cached chat may predate another device's save, and the old values
    // leave this browser only once the chat holds a layout.
    void migrateLegacyChatSpriteVisualSettings(chatId, {
      readSynced: async () =>
        parseChatMetadata((await api.get<Chat>(`/chats/${chatId}`)).metadata).spriteLayoutSynced === true,
      save: (metadata) => updateSpriteLayoutMeta.mutateAsync({ id: chatId, ...metadata }),
    }).then((result) => {
      if (result === "none" || result === "failed") return;
      // Later device edits must not write the removed values back from the remembered layout.
      if (localSpriteVisualSettingsRef.current.chatId !== chatId) return;
      const cleared = loadLocalSpriteVisualSettings(chatId);
      localSpriteVisualSettingsRef.current = { chatId, settings: cleared };
      setLocalSpriteVisualSettings(cleared);
    });
    // Once per chat opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat?.id]);

  /** Saves a change to this chat's sprite layout at the time of the edit (never in a state updater). Side, sizes,
   *  opacity and Expression Avatars are saved with the chat; dragged places and 3D framing on this device. A
   *  function patch reads the latest device layout. An edit from a chat that is no longer open is dropped. */
  const patchLocalSpriteVisualSettings = useCallback(
    (
      patch:
        | Partial<LocalSpriteVisualSettings>
        | ((previous: LocalSpriteVisualSettings) => Partial<LocalSpriteVisualSettings>),
    ) => {
      const chatId = chat?.id;
      if (!chatId || useChatStore.getState().activeChatId !== chatId) return;
      const latest = localSpriteVisualSettingsRef.current;
      const previous = latest.chatId === chatId ? latest.settings : loadLocalSpriteVisualSettings(chatId);
      const overrides = chatCharacterOverridesRef.current;
      const resolved =
        typeof patch === "function"
          ? patch({ ...previous, characterOverrides: overrides.chatId === chatId ? overrides.overrides : {} })
          : patch;
      if (resolved.characterOverrides) {
        chatCharacterOverridesRef.current = { chatId, overrides: resolved.characterOverrides };
      }
      const metadata = chatSpriteVisualMetadataPatch(resolved);
      if (Object.keys(metadata).length > 0) updateSpriteLayoutMeta.mutate({ id: chatId, ...metadata });
      const devicePatch = deviceSpriteVisualPatch(resolved);
      if (Object.keys(devicePatch).length === 0) return;
      const next = saveLocalSpriteVisualSettings(chatId, devicePatch, previous);
      localSpriteVisualSettingsRef.current = { chatId, settings: next };
      setLocalSpriteVisualSettings(next);
    },
    [chat?.id, updateSpriteLayoutMeta],
  );
  const spriteCharacterIds = useMemo<string[]>(
    () =>
      Array.isArray(chatMeta.spriteCharacterIds)
        ? chatMeta.spriteCharacterIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        : [],
    [chatMeta.spriteCharacterIds],
  );
  const spriteDisplayModes = useMemo(
    () => normalizeSpriteDisplayModes(chatMeta.spriteDisplayModes),
    [chatMeta.spriteDisplayModes],
  );
  const metadataSpritePosition: SpriteSide = chatMeta.spritePosition === "right" ? "right" : "left";
  const spritePosition: SpriteSide = metadataSpritePosition;
  const spriteScale = normalizeSpriteDisplayValue(
    chatMeta.spriteScale,
    roleplaySpriteScale,
    SPRITE_DISPLAY_SCALE_MIN,
    SPRITE_DISPLAY_SCALE_MAX,
  );
  const expressionSpriteScale = normalizeSpriteDisplayValue(
    chatMeta.expressionSpriteScale,
    spriteScale,
    SPRITE_DISPLAY_SCALE_MIN,
    SPRITE_DISPLAY_SCALE_MAX,
  );
  const fullBodySpriteScale = normalizeSpriteDisplayValue(
    chatMeta.fullBodySpriteScale,
    spriteScale,
    SPRITE_DISPLAY_SCALE_MIN,
    SPRITE_DISPLAY_SCALE_MAX,
  );
  const spriteOpacity = normalizeSpriteDisplayValue(
    chatMeta.spriteOpacity,
    1,
    SPRITE_DISPLAY_OPACITY_MIN,
    SPRITE_DISPLAY_OPACITY_MAX,
  );
  const expressionSpriteOpacity = normalizeSpriteDisplayValue(
    chatMeta.expressionSpriteOpacity,
    spriteOpacity,
    SPRITE_DISPLAY_OPACITY_MIN,
    SPRITE_DISPLAY_OPACITY_MAX,
  );
  const fullBodySpriteOpacity = normalizeSpriteDisplayValue(
    chatMeta.fullBodySpriteOpacity,
    spriteOpacity,
    SPRITE_DISPLAY_OPACITY_MIN,
    SPRITE_DISPLAY_OPACITY_MAX,
  );
  const hasLocalSpritePlacements = Object.prototype.hasOwnProperty.call(localSpriteVisualSettings, "spritePlacements");
  const spritePlacementsSource = hasLocalSpritePlacements
    ? localSpriteVisualSettings.spritePlacements
    : chatMeta.spritePlacements;
  const spritePlacements = useMemo(() => normalizeSpritePlacements(spritePlacementsSource), [spritePlacementsSource]);
  const hasCustomSpritePlacements = Object.keys(spritePlacements).length > 0;
  const spriteCharacterVisualSettingsSource = chatMeta.spriteCharacterVisualSettings;
  const spriteCharacterVisualSettings = useMemo(
    () => normalizeSpriteCharacterVisualSettingsMap(spriteCharacterVisualSettingsSource),
    [spriteCharacterVisualSettingsSource],
  );
  useEffect(() => {
    chatCharacterOverridesRef.current = { chatId: chat?.id, overrides: spriteCharacterVisualSettings };
  }, [chat?.id, spriteCharacterVisualSettings]);
  // Expression Engine results are sparse updates. Fold every loaded per-swipe update so
  // a round that omits a character preserves that character's previous expression.
  const spriteExpressions = useMemo(
    () => resolveSpriteExpressionState(messages, chatMeta.spriteExpressions),
    [messages, chatMeta.spriteExpressions],
  );
  // Keep each scene across chat switches and temporary Roleplay surface unmounts while a chat loads.
  const completedExpressionTurn = useMemo(() => resolveLatestSpriteExpressionTurn(messages), [messages]);
  const retainedExpressionTurn = activeChatId ? retainedExpressionTurns.get(activeChatId) : undefined;
  const retainedExpressionIndex =
    messages?.findIndex((message) => message.id === retainedExpressionTurn?.messageId) ?? -1;
  // Regeneration can replace the current swipe before its expressions finish. Don't rewind to an older scene.
  const visibleExpressionTurn =
    retainedExpressionTurn && (!messages || retainedExpressionIndex > (completedExpressionTurn?.messageIndex ?? -1))
      ? retainedExpressionTurn
      : completedExpressionTurn;
  useEffect(() => {
    if (!activeChatId || !messages) return;
    // An empty refetch must not erase the retained scene; a chat with no turns has nothing to keep anyway.
    if (visibleExpressionTurn) retainedExpressionTurns.set(activeChatId, visibleExpressionTurn);
  }, [activeChatId, messages, visibleExpressionTurn]);
  const groupChatMode: string | undefined =
    chatCharIds.length > 1 ? normalizeGroupChatMode(chatMeta.groupChatMode) : undefined;

  const updateMeta = useUpdateChatMetadata();
  const [scheduleModalCharacterId, setScheduleModalCharacterId] = useState<string | null>(null);
  const [scheduleModalInitialDay, setScheduleModalInitialDay] = useState<string | null>(null);
  const handleOpenScheduleEditor = useCallback((characterId: string, options?: { initialDay?: string | null }) => {
    void preloadCharacterScheduleEditorModal();
    setScheduleModalInitialDay(options?.initialDay ?? null);
    setScheduleModalCharacterId(characterId);
  }, []);
  const handleCloseScheduleEditor = useCallback(() => {
    setScheduleModalCharacterId(null);
    setScheduleModalInitialDay(null);
  }, []);
  const updateCharacter = useUpdateCharacter();
  // The character owns its schedule; the chat's `characterSchedules` map is only
  // a cache, so write the card and let the server re-resolve the chat copy.
  const handleSaveCharacterSchedule = useCallback(
    (savedCharacterId: string, updated: WeekSchedule, links?: ConversationScheduleLink[]) =>
      // The editor waits for this and shows a failure itself.
      updateCharacter.mutateAsync(
        {
          id: savedCharacterId,
          data: {
            extensions: { conversationSchedule: updated, ...(links ? { conversationScheduleLinks: links } : {}) },
          },
          skipVersionSnapshot: true,
        },
        {
          onSuccess: () => {
            // Refetching the chat re-resolves its cached copy from the card, so
            // the new routine shows up here without a second metadata write.
            void queryClient.invalidateQueries({ queryKey: characterKeys.detail(savedCharacterId) });
            if (chat?.id) void queryClient.invalidateQueries({ queryKey: chatKeys.detail(chat.id) });
          },
        },
      ),
    [chat?.id, queryClient, updateCharacter],
  );
  const summaryContextSize: number = (chatMeta.summaryContextSize as number) ?? 50;
  const [roleplayVideoReviewItems, setRoleplayVideoReviewItems] = useState<ImagePromptReviewItem[]>([]);
  const [roleplayVideoReviewSubmitting, setRoleplayVideoReviewSubmitting] = useState(false);
  const [conversationSelfieReviewItems, setConversationSelfieReviewItems] = useState<ImagePromptReviewItem[]>([]);
  const [conversationSelfieReviewSubmitting, setConversationSelfieReviewSubmitting] = useState(false);
  const roleplaySceneVideoGeneratingRef = useRef(false);
  const conversationVideoGeneratingRef = useRef(false);
  const roleplayVideoGeneratingRef = useRef(false);
  // Roleplay /video animates the first frame it drew (after its review, too); the handler is declared further down.
  const animateDrawnPictureRef = useRef<((galleryImageId: string | null) => Promise<void>) | null>(null);
  const roleplayVideoReviewResolveRef = useRef<((overrides: ImagePromptOverride[] | null) => void) | null>(null);
  const conversationSelfieReviewResolveRef = useRef<((overrides: ImagePromptOverride[] | null) => void) | null>(null);

  const openRoleplayVideoPromptReview = useCallback(
    (items: ImagePromptReviewItem[]) => {
      if (roleplayVideoReviewResolveRef.current) {
        toast.error(localizeUi("ui.chat.chatarea.finishOrCancelTheCurrentVideoPromptReviewFirst"));
        return Promise.resolve(null);
      }
      return new Promise<ImagePromptOverride[] | null>((resolve) => {
        roleplayVideoReviewResolveRef.current = resolve;
        setRoleplayVideoReviewSubmitting(false);
        setRoleplayVideoReviewItems(items);
      });
    },
    [localizeUi],
  );

  const closeRoleplayVideoPromptReview = useCallback((overrides: ImagePromptOverride[] | null) => {
    const resolve = roleplayVideoReviewResolveRef.current;
    roleplayVideoReviewResolveRef.current = null;
    setRoleplayVideoReviewSubmitting(false);
    setRoleplayVideoReviewItems([]);
    resolve?.(overrides);
  }, []);

  const confirmRoleplayVideoPromptReview = useCallback((overrides: ImagePromptOverride[]) => {
    const resolve = roleplayVideoReviewResolveRef.current;
    if (!resolve) return;
    roleplayVideoReviewResolveRef.current = null;
    setRoleplayVideoReviewSubmitting(true);
    resolve(overrides);
  }, []);

  const openConversationSelfiePromptReview = useCallback(
    (items: ImagePromptReviewItem[]) => {
      if (conversationSelfieReviewResolveRef.current) {
        toast.error(localizeUi("ui.chat.chatarea.finishOrCancelTheCurrentSelfiePromptReviewFirst"));
        return Promise.resolve(null);
      }
      return new Promise<ImagePromptOverride[] | null>((resolve) => {
        conversationSelfieReviewResolveRef.current = resolve;
        setConversationSelfieReviewSubmitting(false);
        setConversationSelfieReviewItems(items);
      });
    },
    [localizeUi],
  );

  const closeConversationSelfiePromptReview = useCallback((overrides: ImagePromptOverride[] | null) => {
    const resolve = conversationSelfieReviewResolveRef.current;
    conversationSelfieReviewResolveRef.current = null;
    setConversationSelfieReviewSubmitting(false);
    setConversationSelfieReviewItems([]);
    resolve?.(overrides);
  }, []);

  const confirmConversationSelfiePromptReview = useCallback((overrides: ImagePromptOverride[]) => {
    const resolve = conversationSelfieReviewResolveRef.current;
    if (!resolve) return;
    conversationSelfieReviewResolveRef.current = null;
    setConversationSelfieReviewSubmitting(true);
    resolve(overrides);
  }, []);

  useEffect(() => {
    return () => {
      const resolveVideo = roleplayVideoReviewResolveRef.current;
      roleplayVideoReviewResolveRef.current = null;
      resolveVideo?.(null);
      const resolveSelfie = conversationSelfieReviewResolveRef.current;
      conversationSelfieReviewResolveRef.current = null;
      resolveSelfie?.(null);
    };
  }, []);

  const handleGenerateRoleplayBackground = useCallback(async () => {
    if (!activeChatId) return;
    await retryAgents(activeChatId, ["illustrator"], {
      agentPromptTemplateIds: { illustrator: "background" },
      illustratorRetryTargets: ["background"],
    });
  }, [activeChatId, retryAgents]);

  const handleGenerateRoleplaySceneVideo = useCallback(
    async (source?: { galleryImageId?: string }) => {
      if (!activeChatId || !chat || chatMode !== "roleplay") return;
      // A list that does not load leaves the answer to the server.
      const connections = await queryClient.fetchQuery(connectionListQuery).catch(() => null);
      if (connections && !hasVideoModel(chatMeta.sceneVideoConnectionId, connections as ConnectionModelRow[])) {
        toast.error(localizeUi("ui.chat.chatarea.chooseASceneVideoConnectionInChatSettingsFirst"));
        return;
      }
      if (roleplaySceneVideoGeneratingRef.current) return;

      const galleryImageId = source?.galleryImageId?.trim();
      const payload: GenerateRoleplaySceneVideoPayload = {
        chatId: activeChatId,
        ...(galleryImageId ? { galleryImageId } : {}),
        queueMediaGenerationRequests: useUIStore.getState().queueImageGenerationRequests,
        debugMode: useUIStore.getState().debugMode,
      };
      roleplaySceneVideoGeneratingRef.current = true;
      try {
        if (useUIStore.getState().reviewImagePromptsBeforeSend) {
          let preview: RoleplaySceneVideoPromptPreview | undefined;
          try {
            preview = await api.post<RoleplaySceneVideoPromptPreview>(
              "/gallery/generate-scene-video/preview",
              payload,
              { signal: AbortSignal.timeout(MEDIA_PROMPT_PREVIEW_TIMEOUT_MS) },
            );
          } catch (error) {
            if (!isMediaPromptPreviewTimeout(error)) throw error;
            toast.error(localizeUi("ui.chat.chatarea.videoPromptPreviewTimedOutContinuingWithTheDefault"));
          }
          if (preview) {
            const details = [`${preview.durationSeconds}s`, preview.aspectRatio, preview.resolution].filter(
              (value): value is string => Boolean(value),
            );
            const overrides = await openRoleplayVideoPromptReview([
              {
                id: "gallery-scene-video",
                kind: "video",
                title: galleryImageId
                  ? localizeUi("ui.chat.chatarea.animateSelectedIllustration")
                  : localizeUi("ui.chat.chatarea.animateLatestIllustration"),
                prompt: preview.prompt,
                details: details.join(" | "),
                maxLength: preview.maxPromptLength ?? undefined,
              },
            ]);
            if (!overrides) return;
            const reviewedPrompt = overrides[0]?.prompt.trim();
            if (!reviewedPrompt) return;
            payload.promptOverride = reviewedPrompt;
          }
        }

        // The video shows inline under its message; Pin video in the gallery still floats it.
        await api.post<{ video: GeneratedSceneVideo }>("/gallery/generate-scene-video", payload, {
          signal: AbortSignal.timeout(SCENE_VIDEO_GENERATION_TIMEOUT_MS),
        });
        void queryClient.invalidateQueries({ queryKey: chatKeys.messages(activeChatId) });
        void queryClient.invalidateQueries({ queryKey: galleryKeys.sceneVideos(activeChatId) });
        toast.success(localizeUi("ui.chat.chatarea.sceneVideoGenerated"), { duration: 1800 });
      } catch (error) {
        toastError(error, localizeUi("ui.game.gamesurfacecomponent.sceneVideoGenerationFailed"));
      } finally {
        closeRoleplayVideoPromptReview(null);
        roleplaySceneVideoGeneratingRef.current = false;
      }
    },
    [
      activeChatId,
      chat,
      chatMeta.sceneVideoConnectionId,
      chatMode,
      closeRoleplayVideoPromptReview,
      openRoleplayVideoPromptReview,
      queryClient,
      localizeUi,
    ],
  );

  // The picture the retry drew, by its Gallery id: "the latest" could be another reply's picture.
  const animateDrawnPicture = useCallback(
    async (galleryImageId: string | null) => {
      if (galleryImageId) await handleGenerateRoleplaySceneVideo({ galleryImageId });
      else toast.error(localizeUi("ui.chat.chatarea.roleplayVideoNoFirstFrame"));
    },
    [handleGenerateRoleplaySceneVideo, localizeUi],
  );
  useEffect(() => {
    animateDrawnPictureRef.current = animateDrawnPicture;
  }, [animateDrawnPicture]);

  // Roleplay /video: the server makes a clip of the latest reply (or the description) from the avatar or no
  // picture. With a picture first frame, /illustrate draws it first and the Gallery animates the newest picture.
  const handleRoleplayVideo = useCallback(
    async (description?: string) => {
      if (!activeChatId || chatMode !== "roleplay") return;
      // One at a time, through drawing a picture first: a second request would pay for a second clip.
      if (roleplayVideoGeneratingRef.current) throw new Error(localizeUi("ui.chat.slash.video.alreadyRunning"));
      try {
        roleplayVideoGeneratingRef.current = true;
        const payload: Record<string, unknown> = {
          ...(description ? { description } : {}),
          debugMode: useUIStore.getState().debugMode,
        };
        const url = `/gallery/${activeChatId}/roleplay-video`;
        type RoleplayVideoReply = { needsPicture?: boolean } & Partial<RoleplaySceneVideoPromptPreview>;
        let needsPicture = false;
        if (useUIStore.getState().reviewImagePromptsBeforeSend) {
          let preview: RoleplayVideoReply | undefined;
          try {
            preview = await api.post<RoleplayVideoReply>(
              url,
              { ...payload, previewOnly: true },
              { signal: AbortSignal.timeout(MEDIA_PROMPT_PREVIEW_TIMEOUT_MS) },
            );
          } catch (error) {
            if (!isMediaPromptPreviewTimeout(error)) throw error;
            toast.error(localizeUi("ui.chat.chatarea.videoPromptPreviewTimedOutContinuingWithTheDefault"));
          }
          needsPicture = preview?.needsPicture === true;
          if (preview?.prompt && !needsPicture) {
            const details = [`${preview.durationSeconds}s`, preview.aspectRatio, preview.resolution].filter(
              (value): value is string => Boolean(value),
            );
            // Close only the review this call opened (another chat's request may hold the window), and close it as
            // soon as its prompt is read, not after the minutes-long clip, when a newer review may be showing.
            const reviewOpened = !roleplayVideoReviewResolveRef.current;
            const overrides = await openRoleplayVideoPromptReview([
              {
                id: "roleplay-video",
                kind: "video",
                title: localizeUi("ui.chat.chatarea.roleplayVideo"),
                prompt: preview.prompt,
                details: details.join(" | "),
                maxLength: preview.maxPromptLength ?? undefined,
              },
            ]);
            if (reviewOpened) closeRoleplayVideoPromptReview(null);
            const reviewedPrompt = overrides?.[0]?.prompt.trim();
            if (!reviewedPrompt) return false;
            payload.promptOverride = reviewedPrompt;
          }
        }
        if (!needsPicture) {
          const result = await api.post<RoleplayVideoReply>(url, payload, {
            signal: AbortSignal.timeout(SCENE_VIDEO_GENERATION_TIMEOUT_MS),
          });
          needsPicture = result?.needsPicture === true;
        }
        if (needsPicture) {
          // Still only: the retry must not make a clip of its own (Clips only, or Pictures and clips choosing one),
          // or this one action would pay for two.
          let drawnGalleryImageId: string | null = null;
          let reviewing = false;
          const drawn = await retryAgents(activeChatId, ["illustrator"], {
            illustratorRetryTargets: ["illustration"],
            illustratorStillOnly: true,
            onPromptReview: () => {
              reviewing = true;
            },
            onIllustration: (galleryImageId) => {
              drawnGalleryImageId ??= galleryImageId;
            },
            ...(description
              ? {
                  illustratorPromptReviewOverride: {
                    prompt: description,
                    subjectOnly: true,
                    resultData: { prompt: description, characters: [] },
                  },
                }
              : {}),
          });
          if (drawn) await animateDrawnPicture(drawnGalleryImageId);
          return drawn || reviewing;
        }
        void queryClient.invalidateQueries({ queryKey: chatKeys.messages(activeChatId) });
        void queryClient.invalidateQueries({ queryKey: galleryKeys.sceneVideos(activeChatId) });
        toast.success(localizeUi("ui.chat.chatarea.sceneVideoGenerated"), { duration: 1800 });
      } finally {
        roleplayVideoGeneratingRef.current = false;
      }
    },
    [
      activeChatId,
      chatMode,
      closeRoleplayVideoPromptReview,
      animateDrawnPicture,
      localizeUi,
      openRoleplayVideoPromptReview,
      queryClient,
      retryAgents,
    ],
  );

  /** A Conversation character sends a video message, or animates a gallery picture under the newest reply. */
  const handleGenerateConversationVideo = useCallback(
    async (characterId?: string, galleryImageId?: string) => {
      if (!activeChatId || chatMode !== "conversation") return;
      const targetCharacterId =
        characterId && chatCharIds.includes(characterId)
          ? characterId
          : (chatCharIds.find((id) => characterMap.has(id)) ?? chatCharIds[0]);
      if (!targetCharacterId) throw new Error(localizeUi("ui.chat.chatarea.addACharacterBeforeSendingAVideo"));
      // One at a time: a second action would find the review window taken, and its cleanup would cancel the first.
      if (conversationVideoGeneratingRef.current) throw new Error(localizeUi("ui.chat.slash.video.alreadyRunning"));
      const payload: Record<string, unknown> = {
        characterId: targetCharacterId,
        ...(galleryImageId ? { galleryImageId } : {}),
        queueMediaGenerationRequests: useUIStore.getState().queueImageGenerationRequests,
        debugMode: useUIStore.getState().debugMode,
      };
      try {
        conversationVideoGeneratingRef.current = true;
        if (useUIStore.getState().reviewImagePromptsBeforeSend) {
          let preview: ConversationVideoPromptPreview | undefined;
          try {
            preview = await api.post<ConversationVideoPromptPreview>(
              `/gallery/${activeChatId}/video`,
              { ...payload, previewOnly: true },
              { signal: AbortSignal.timeout(MEDIA_PROMPT_PREVIEW_TIMEOUT_MS) },
            );
          } catch (error) {
            if (!isMediaPromptPreviewTimeout(error)) throw error;
            toast.error(localizeUi("ui.chat.chatarea.videoPromptPreviewTimedOutContinuingWithTheDefault"));
          }
          if (preview) {
            const details = [`${preview.durationSeconds}s`, preview.aspectRatio, preview.resolution].filter(
              (value): value is string => Boolean(value),
            );
            const items: ImagePromptReviewItem[] = [
              {
                id: "conversation-video",
                kind: "video",
                title: localizeUi(
                  galleryImageId ? "ui.chat.chatarea.animateSelectedPicture" : "ui.chat.chatarea.videoMessage",
                ),
                prompt: preview.prompt,
                details: details.join(" | "),
                maxLength: preview.maxPromptLength ?? undefined,
              },
            ];
            // A selfie first frame is reviewed with the clip, as /selfie is reviewed on its own.
            if (preview.selfie) {
              items.push({
                id: "conversation-video-selfie",
                kind: "portrait",
                title: localizeUi("ui.chat.chatarea.videoFirstFrameSelfie"),
                prompt: preview.selfie.prompt,
                negativePrompt: preview.selfie.negativePrompt || undefined,
                width: preview.selfie.width,
                height: preview.selfie.height,
              });
            }
            // Close only the review this call opened (another chat's request may hold the window), and close it as
            // soon as its prompts are read, not after the minutes-long clip, when a newer review may be showing.
            const reviewOpened = !roleplayVideoReviewResolveRef.current;
            const overrides = await openRoleplayVideoPromptReview(items);
            if (reviewOpened) closeRoleplayVideoPromptReview(null);
            if (!overrides) return;
            const reviewedPrompt = overrides.find((item) => item.id === "conversation-video")?.prompt.trim();
            if (!reviewedPrompt) return;
            payload.promptOverride = reviewedPrompt;
            const reviewedSelfie = overrides.find((item) => item.id === "conversation-video-selfie");
            if (reviewedSelfie?.prompt.trim()) {
              payload.selfiePromptOverride = reviewedSelfie.prompt.trim();
              if (reviewedSelfie.negativePrompt !== undefined) {
                payload.selfieNegativePromptOverride = reviewedSelfie.negativePrompt;
              }
            }
          }
        }
        const result = await api.post<{ messageId?: string | null }>(`/gallery/${activeChatId}/video`, payload, {
          signal: AbortSignal.timeout(SCENE_VIDEO_GENERATION_TIMEOUT_MS),
        });
        // Saved but not added to the chat: say where it is, since the Videos tab may not be the one open.
        if (!result?.messageId) toast(localizeUi("ui.chat.chatarea.videoSavedToGalleryOnly"));
        void queryClient.invalidateQueries({ queryKey: chatKeys.messages(activeChatId) });
      } finally {
        conversationVideoGeneratingRef.current = false;
        // A selfie or clip can be saved even when the request then failed, so the Gallery always refreshes.
        void queryClient.invalidateQueries({ queryKey: galleryKeys.sceneVideos(activeChatId) });
        void queryClient.invalidateQueries({ queryKey: galleryKeys.chat(activeChatId) });
      }
    },
    [
      activeChatId,
      characterMap,
      chatCharIds,
      chatMode,
      closeRoleplayVideoPromptReview,
      openRoleplayVideoPromptReview,
      queryClient,
      localizeUi,
    ],
  );

  // Stable, so the Gallery's memoized actions don't change on every render (while a reply streams, too).
  const handleConversationGalleryVideo = useCallback(
    (characterId?: string) => handleGenerateConversationVideo(characterId),
    [handleGenerateConversationVideo],
  );
  // Animate sends as the character picked in the Gallery, the same one its Video button uses.
  const handleConversationAnimateImage = useCallback(
    (image: ChatImage, characterId?: string) => handleGenerateConversationVideo(characterId, image.id),
    [handleGenerateConversationVideo],
  );

  const handleGenerateConversationSelfie = useCallback(
    async (request: ConversationSelfieRequest = {}) => {
      if (!activeChatId || chatMode !== "conversation") return;
      // The user's own selfie, or a character's: the one asked for, else the conversation's first.
      const targetCharacterId =
        request.characterId && chatCharIds.includes(request.characterId)
          ? request.characterId
          : (chatCharIds.find((id) => characterMap.has(id)) ?? chatCharIds[0]);
      if (!request.persona && !targetCharacterId) {
        throw new Error(localizeUi("ui.chat.slash.selfie.noCharacters"));
      }
      // A group selfie: the others in it. A character sending is never one of them (your own selfie has no character
      // sender, so the fallback target stays a companion), and only characters of this chat count.
      const withCharacterIds = (request.withCharacterIds ?? []).filter(
        (id) => (request.persona || id !== targetCharacterId) && chatCharIds.includes(id),
      );
      const withPersona = !request.persona && request.withPersona === true;
      const payload: GenerateConversationSelfiePayload = {
        ...(request.persona ? { persona: true } : { characterId: targetCharacterId }),
        ...(request.context?.trim() ? { context: request.context.trim() } : {}),
        ...(withCharacterIds.length > 0 ? { withCharacterIds } : {}),
        ...(withPersona ? { withPersona: true } : {}),
        queueImageGenerationRequests: useUIStore.getState().queueImageGenerationRequests,
        debugMode: useUIStore.getState().debugMode,
      };
      try {
        if (useUIStore.getState().reviewImagePromptsBeforeSend) {
          let preview: { items: ImagePromptReviewItem[] } | undefined;
          try {
            preview = await api.post<{ items: ImagePromptReviewItem[] }>(
              `/gallery/${activeChatId}/selfie`,
              {
                ...payload,
                previewOnly: true,
              },
              { signal: AbortSignal.timeout(MEDIA_PROMPT_PREVIEW_TIMEOUT_MS) },
            );
          } catch (error) {
            if (!isMediaPromptPreviewTimeout(error)) throw error;
            toast.error(localizeUi("ui.chat.chatarea.selfiePromptPreviewTimedOutContinuingWithTheDefault"));
          }
          if (preview?.items.length) {
            const overrides = await openConversationSelfiePromptReview(preview.items);
            if (!overrides) return;
            const override = overrides[0];
            if (!override?.prompt.trim()) return;
            payload.promptOverride = override.prompt;
            if (override.negativePrompt !== undefined) payload.negativePromptOverride = override.negativePrompt;
            const caption = reviewedSelfieCaption(preview.items[0], override.prompt);
            if (caption) payload.captionOverride = caption;
          }
        }
        const result = await generateGallerySelfie.mutateAsync(payload);
        // The picture is kept even when it can't be posted in the chat.
        if (!result?.messageId) toast(localizeUi("ui.chat.chatarea.selfieSavedToGalleryOnly"));
      } finally {
        closeConversationSelfiePromptReview(null);
      }
    },
    [
      activeChatId,
      characterMap,
      chatCharIds,
      chatMode,
      closeConversationSelfiePromptReview,
      generateGallerySelfie,
      openConversationSelfiePromptReview,
      localizeUi,
    ],
  );

  // Creator-notes card CSS: resolve the per-chat mode (default "chat") and map
  // it onto the @chat-mode filter surface. One injector element is reused
  // across every render path.
  const cardCssMode: CardCssMode =
    chatMeta.cardCssMode === "exclusive" || chatMeta.cardCssMode === "chat" ? chatMeta.cardCssMode : "disabled";
  const cardCssChatMode: ChatModeFilter =
    chatMode === "conversation" ? "conversation" : chatMode === "game" ? "game" : "roleplay";
  // Persona creator-notes CSS only reaches the Conversation about-me popout
  // (personas have no other data-card-css hook), so only feed it in Convo mode.
  const cardCssPersonas = useMemo<PersonaCssRow[] | undefined>(() => {
    if (chatMode !== "conversation") return undefined;
    const persona = chatPersona;
    return persona?.id ? [{ id: persona.id, creatorNotes: persona.creatorNotes }] : undefined;
  }, [chatMode, chatPersona]);
  const cardCssInjector = (
    <CreatorNotesCssInjector
      characterIds={chatCharIds}
      allCharacters={chatCharacterRows}
      personas={cardCssPersonas}
      mode={cardCssMode}
      chatMode={cardCssChatMode}
    />
  );

  // Sync translation config from chat metadata to the translation store
  useEffect(() => {
    if (!chat?.id) return;
    useTranslationStore.getState().setConfig(getChatTranslationConfig(chat.id, chatMeta));
  }, [chat?.id, chatMeta]);

  // On chat switch, clear in-memory translations and seed from persisted extras.
  // Also re-seed when message extras arrive after a chat switch or pagination.
  // This view remounts while an uncached chat loads, so start from the chat the store last held.
  const prevChatIdRef = useRef(useTranslationStore.getState().config.chatId);
  useEffect(() => {
    if (!messages) return;
    // Clear on actual chat switch
    if (prevChatIdRef.current !== chat?.id) {
      useTranslationStore.getState().clearAll();
      prevChatIdRef.current = chat?.id;
    }
    useTranslationStore.getState().seedFromMessages(
      messages as unknown as Array<{
        id: string;
        content?: string;
        extra?: string | Record<string, unknown> | null;
      }>,
    );
  }, [chat?.id, messages]);

  // Sync chat background from metadata when switching chats. Set the UI store
  // to whatever the chat's metadata says — including null. The previous version
  // only set on truthy values, leaving the global chatBackground stale when
  // switching to a chat whose metadata has been cleared, which made a removed
  // background re-appear after a chat switch round-trip.
  const restoredChatBackgroundRef = useRef<{
    chatId: string | null;
    url: string | null;
    isSyncing: boolean;
    changed: boolean;
  }>({
    chatId: null,
    url: null,
    isSyncing: false,
    changed: false,
  });
  useEffect(() => {
    if (!chat?.id) return;
    const savedUrl = chatBackgroundMetadataToUrl(chatMeta.background);
    const restoredUrl = savedUrl ?? (chat.mode === "roleplay" ? useUIStore.getState().defaultRoleplayBackground : null);
    restoredChatBackgroundRef.current = { chatId: chat.id, url: restoredUrl, isSyncing: true, changed: false };
    useUIStore.getState().setChatBackground(restoredUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat?.id]);

  // The open chat's saved background changed under it (set on another device, then a refetch brought it in): show
  // it, as a reload would (QC panel 2, p5-20). A change made here already shows, so it finds nothing to do.
  const savedChatBackgroundUrl = chatBackgroundMetadataToUrl(chatMeta.background);
  const followedSavedBackgroundRef = useRef<{ chatId: string | null; url: string | null }>({ chatId: null, url: null });
  useEffect(() => {
    if (!chat?.id) return;
    const previous = followedSavedBackgroundRef.current;
    followedSavedBackgroundRef.current = { chatId: chat.id, url: savedChatBackgroundUrl };
    // A chat switch is the restore effect's.
    if (previous.chatId !== chat.id || previous.url === savedChatBackgroundUrl) return;
    const nextUrl =
      savedChatBackgroundUrl ?? (chat.mode === "roleplay" ? useUIStore.getState().defaultRoleplayBackground : null);
    if (useUIStore.getState().chatBackground === nextUrl) return;
    restoredChatBackgroundRef.current = { ...restoredChatBackgroundRef.current, url: nextUrl, isSyncing: true };
    useUIStore.getState().setChatBackground(nextUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat?.id, savedChatBackgroundUrl]);

  // Persist background choice to chat metadata so it survives page refresh.
  // Catches all sources: manual picker, background agent, scene commands, slash commands.
  // When the user clears the background, we must persist null so the removal
  // sticks across chat switches; otherwise the restore effect re-applies the
  // stale saved background. We only write null when metadata already had a
  // background — that way a global UI background carried over from a previous
  // chat doesn't pollute a fresh chat's metadata on switch.
  useEffect(() => {
    if (!chat?.id) return;
    const savedBackground = chatBackgroundUrlToMetadata(chatBackgroundMetadataToUrl(chatMeta.background));
    const restoredBackground = restoredChatBackgroundRef.current;

    if (
      restoredBackground.isSyncing &&
      (restoredBackground.chatId !== chat.id || chatBackground !== restoredBackground.url)
    ) {
      return;
    }
    if (restoredBackground.isSyncing) {
      restoredBackground.isSyncing = false;
    }

    const nextBackground = chatBackgroundUrlToMetadata(chatBackground);
    // Merely showing the default backdrop is not a user edit to an untouched new draft.
    // Once changed, returning to the entry background is a real reset and must also persist.
    if (chatBackground !== restoredBackground.url) restoredBackground.changed = true;
    if (pendingNewChatSetupId === chat.id && !restoredBackground.changed) return;
    if (nextBackground === savedBackground) return;
    // A selection is a discrete action, not typing: save immediately so leaving
    // the chat cannot cancel a pending background change.
    // Chat settings' version block asks the server about the saved background, so it asks again once this is saved.
    const savedChatId = chat.id;
    updateMeta.mutate(
      { id: savedChatId, background: nextBackground },
      {
        onSettled: () =>
          queryClient.invalidateQueries({ queryKey: ["backgrounds", "weather-art-status", savedChatId] }),
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatBackground, chat?.id, pendingNewChatSetupId]);

  // Pinned places (Chat settings > Background): arriving at one shows its picture.
  const pinCharacterNames = useMemo(
    () => chatCharIds.map((id) => characterMap.get(id)?.name).filter((name): name is string => !!name),
    [chatCharIds, characterMap],
  );
  // Who wrote the message the World State belongs to: "my bedroom" in John's reply is John's.
  const trackedMessageId = useGameStateStore((state) =>
    state.current?.chatId === chat?.id ? (state.current?.messageId ?? null) : null,
  );
  const trackedMessage = trackedMessageId ? messages?.find((message) => message.id === trackedMessageId) : undefined;
  const pinSpeakerName = !trackedMessage
    ? null
    : trackedMessage.role === "user"
      ? (personaInfo?.name ?? null)
      : trackedMessage.characterId
        ? (characterMap.get(trackedMessage.characterId)?.name ?? null)
        : null;
  const galleryBackgroundPins = useChatGalleryBackgroundPins(chat?.mode === "roleplay" ? chat : null);
  useLocationBackgroundPinFollower({
    chatId: chat?.id ?? null,
    chatMode: chat?.mode,
    chatMetadata: chat?.metadata,
    userName: personaInfo?.name ?? null,
    characterNames: pinCharacterNames,
    speakerName: pinSpeakerName,
    galleryPins: galleryBackgroundPins,
  });

  const expressionSaveTimer = useRef<ReturnType<typeof setTimeout>>(null);
  const pendingExpressions = useRef<Record<string, string>>(spriteExpressions);
  const pendingSpritePlacements = useRef<Record<string, SpritePlacement>>(spritePlacements);

  useEffect(() => {
    pendingExpressions.current = spriteExpressions;
  }, [spriteExpressions]);

  useEffect(() => {
    pendingSpritePlacements.current = spritePlacements;
  }, [spritePlacements]);

  useEffect(() => {
    setSpriteArrangeMode(false);
  }, [chat?.id]);

  // Clean up expression save timer on unmount
  useEffect(() => {
    return () => {
      if (expressionSaveTimer.current) clearTimeout(expressionSaveTimer.current);
    };
  }, []);

  const persistSpriteExpressions = useCallback(
    (expressions: Record<string, string>) => {
      if (!chat?.id) return;
      updateMeta.mutate({ id: chat.id, spriteExpressions: expressions });
      // Also persist to the last assistant message's extra so it's per-swipe
      if (messages?.length) {
        for (let i = messages.length - 1; i >= 0; i--) {
          const m = messages[i]!;
          if (m.role === "assistant") {
            updateMessageExtra({
              messageId: m.id,
              extra: { spriteExpressions: expressions },
            });
            break;
          }
        }
      }
    },
    [chat?.id, updateMeta, messages, updateMessageExtra],
  );

  const handleExpressionChange = useCallback(
    (characterId: string, expression: string, options?: { immediate?: boolean }) => {
      if (!chat?.id) return;
      pendingExpressions.current = { ...pendingExpressions.current, [characterId]: expression };
      if (expressionSaveTimer.current) clearTimeout(expressionSaveTimer.current);
      if (options?.immediate) {
        persistSpriteExpressions(pendingExpressions.current);
        return;
      }
      expressionSaveTimer.current = setTimeout(() => {
        persistSpriteExpressions(pendingExpressions.current);
      }, 1000);
    },
    [chat?.id, persistSpriteExpressions],
  );

  const handleSpritePlacementChange = useCallback(
    (placementKey: string, placement: SpritePlacement) => {
      if (!chat?.id) return;
      pendingSpritePlacements.current = { ...pendingSpritePlacements.current, [placementKey]: placement };
      patchLocalSpriteVisualSettings({ spritePlacements: pendingSpritePlacements.current });
    },
    [chat?.id, patchLocalSpriteVisualSettings],
  );

  const handleResetSpritePlacements = useCallback(() => {
    if (!chat?.id) return;
    pendingSpritePlacements.current = {};
    patchLocalSpriteVisualSettings({ spritePlacements: {} });
  }, [chat?.id, patchLocalSpriteVisualSettings]);

  const handleSetSpritePosition = useCallback(
    (nextSide: SpriteSide, characterId?: string) => {
      if (!chat?.id) return;

      if (characterId) {
        const currentSettings = spriteCharacterVisualSettings[characterId] ?? {};
        const currentSide = currentSettings.spritePosition ?? spritePosition;
        if (nextSide === currentSettings.spritePosition) return;
        const nextPlacements =
          nextSide === currentSide ? spritePlacements : mirrorCharacterSpritePlacements(spritePlacements, characterId);
        pendingSpritePlacements.current = nextPlacements;
        patchLocalSpriteVisualSettings({
          characterOverrides: {
            ...spriteCharacterVisualSettings,
            [characterId]: { ...currentSettings, spritePosition: nextSide },
          },
          spritePlacements: nextPlacements,
        });
        return;
      }

      if (nextSide === spritePosition) return;
      const explicitSideCharacterIds = Object.entries(spriteCharacterVisualSettings)
        .filter(([, settings]) => settings.spritePosition)
        .map(([id]) => id);
      const nextPlacements = hasCustomSpritePlacements
        ? mirrorSpritePlacements(spritePlacements, explicitSideCharacterIds)
        : spritePlacements;
      pendingSpritePlacements.current = nextPlacements;
      patchLocalSpriteVisualSettings({
        spritePosition: nextSide,
        spritePlacements: nextPlacements,
      });
    },
    [
      chat?.id,
      hasCustomSpritePlacements,
      patchLocalSpriteVisualSettings,
      spriteCharacterVisualSettings,
      spritePlacements,
      spritePosition,
    ],
  );

  const handleResetSpriteCharacterVisualSettings = useCallback(
    (characterId: string) => {
      if (!chat?.id || !spriteCharacterVisualSettings[characterId]) return;
      const currentSettings = spriteCharacterVisualSettings[characterId];
      const nextPlacements =
        currentSettings.spritePosition && currentSettings.spritePosition !== spritePosition
          ? mirrorCharacterSpritePlacements(spritePlacements, characterId)
          : spritePlacements;
      const nextCharacterVisualSettings = { ...spriteCharacterVisualSettings };
      delete nextCharacterVisualSettings[characterId];
      pendingSpritePlacements.current = nextPlacements;
      patchLocalSpriteVisualSettings({
        characterOverrides: nextCharacterVisualSettings,
        spritePlacements: nextPlacements,
      });
    },
    [chat?.id, patchLocalSpriteVisualSettings, spriteCharacterVisualSettings, spritePlacements, spritePosition],
  );

  // Avatars: arranged, sized and framed from Chat Settings → Agents → Avatars
  const handleAvatarScaleChange = useCallback(
    (ownerId: string, scale: number) =>
      patchLocalSpriteVisualSettings(({ characterOverrides: overrides = {} }) => ({
        characterOverrides: { ...overrides, [ownerId]: { ...overrides[ownerId], fullBodySpriteScale: scale } },
      })),
    [patchLocalSpriteVisualSettings],
  );
  const handleAvatarFramingChange = useCallback(
    (ownerId: string, framing: AvatarFraming) =>
      patchLocalSpriteVisualSettings((previous) => ({
        avatarFramings: { ...previous.avatarFramings, [ownerId]: framing },
      })),
    [patchLocalSpriteVisualSettings],
  );
  const handleResetAvatarPlacements = useCallback(() => {
    if (!chat?.id) return;
    pendingSpritePlacements.current = Object.fromEntries(
      Object.entries(pendingSpritePlacements.current).filter(([key]) => !key.endsWith(":avatar")),
    );
    patchLocalSpriteVisualSettings({ spritePlacements: pendingSpritePlacements.current });
  }, [chat?.id, patchLocalSpriteVisualSettings]);
  const toggleSpriteArrange = useCallback(() => setSpriteArrangeMode((previous) => !previous), []);
  const [stageAvatars, setStageAvatars] = useState<StageAvatarSummary[]>([]);
  const handleStageAvatarsChange = useCallback(
    (avatars: StageAvatarSummary[]) =>
      setStageAvatars((previous) => (sameStageAvatars(previous, avatars) ? previous : avatars)),
    [],
  );
  const gameFullBodySpriteScale = useUIStore((s) => s.gameFullBodySpriteScale);
  // Game avatars default to Game's full-body sprite size; Roleplay and Visual Novel ones to the chat's.
  const avatarScale =
    chatMode === "game" ? (chatMeta.fullBodySpriteScale ?? gameFullBodySpriteScale) : fullBodySpriteScale;
  const avatarFramings = localSpriteVisualSettings.avatarFramings;
  const avatarLayout = useMemo<AvatarLayoutControls>(
    () => ({
      avatars: stageAvatars,
      scales: Object.fromEntries(
        stageAvatars.map(({ ownerId }) => [
          ownerId,
          spriteCharacterVisualSettings[ownerId]?.fullBodySpriteScale ?? avatarScale,
        ]),
      ),
      framings: avatarFramings ?? {},
      hasPlacements: Object.keys(spritePlacements).some((key) => key.endsWith(":avatar")),
      arranging: spriteArrangeMode,
      onToggleArrange: toggleSpriteArrange,
      onScaleChange: handleAvatarScaleChange,
      onFramingChange: handleAvatarFramingChange,
      onResetPlacements: handleResetAvatarPlacements,
    }),
    [
      avatarFramings,
      avatarScale,
      handleAvatarFramingChange,
      handleAvatarScaleChange,
      handleResetAvatarPlacements,
      spriteArrangeMode,
      spriteCharacterVisualSettings,
      spritePlacements,
      stageAvatars,
      toggleSpriteArrange,
    ],
  );
  const gameAvatarStage = useMemo(
    () => ({
      placements: spritePlacements,
      characterVisualSettings: spriteCharacterVisualSettings,
      scale: avatarScale,
      framings: avatarFramings,
      editing: spriteArrangeMode,
      onPlacementChange: handleSpritePlacementChange,
      onShownChange: handleStageAvatarsChange,
    }),
    [
      avatarFramings,
      avatarScale,
      handleSpritePlacementChange,
      handleStageAvatarsChange,
      spriteArrangeMode,
      spriteCharacterVisualSettings,
      spritePlacements,
    ],
  );

  // Set of active agent type IDs for this chat.
  const enabledAgentTypes = useMemo(() => {
    const set = new Set<string>();
    if (!chatMeta.enableAgents) return set;
    const activeAgentIds: string[] = Array.isArray(chatMeta.activeAgentIds) ? chatMeta.activeAgentIds : [];
    // Only show widgets for agents explicitly added to this chat
    for (const id of activeAgentIds) set.add(id);
    return set;
  }, [chatMeta.enableAgents, chatMeta.activeAgentIds]);
  const manualTrackerAgentTypes = useMemo(
    () => normalizeManualTrackerAgentTypes(chatMeta.manualTrackerAgentTypes),
    [chatMeta.manualTrackerAgentTypes],
  );
  const manualTrackerTypes = useMemo(() => {
    const set = new Set<string>();
    for (const type of enabledAgentTypes) {
      if (!isBuiltInTrackerAgentType(type)) continue;
      if (chatMeta.manualTrackers === true || manualTrackerAgentTypes[type] === true) set.add(type);
    }
    return set;
  }, [chatMeta.manualTrackers, enabledAgentTypes, manualTrackerAgentTypes]);
  const hasManualTrackerAgents = manualTrackerTypes.size > 0;

  const combatAgentEnabled = enabledAgentTypes.has("combat");
  const expressionAgentEnabled = enabledAgentTypes.has("expression");
  const expressionAvatarsPreferenceEnabled = chatMeta.expressionAvatarsEnabled === true;
  const expressionAvatarsEnabled =
    isRoleplay &&
    expressionAvatarsPreferenceEnabled &&
    expressionAgentEnabled &&
    (chatCharIds.length > 0 || !!personaInfo?.id);
  const effectiveSpriteVisualSettings = useMemo<LocalSpriteVisualSettings>(
    () => ({
      spritePosition,
      spritePlacements,
      expressionSpriteScale,
      fullBodySpriteScale,
      expressionSpriteOpacity,
      fullBodySpriteOpacity,
      expressionAvatarsEnabled: expressionAvatarsPreferenceEnabled,
      characterOverrides: spriteCharacterVisualSettings,
      avatarFramings,
    }),
    [
      avatarFramings,
      expressionAvatarsPreferenceEnabled,
      expressionSpriteOpacity,
      expressionSpriteScale,
      fullBodySpriteOpacity,
      fullBodySpriteScale,
      spriteCharacterVisualSettings,
      spritePlacements,
      spritePosition,
    ],
  );
  // Expression Avatars reuse expression sprites as message portraits, so suppress the duplicate overlay layer.
  const visibleSpriteDisplayModes = useMemo(
    () => (expressionAvatarsEnabled ? spriteDisplayModes.filter((mode) => mode !== "expressions") : spriteDisplayModes),
    [expressionAvatarsEnabled, spriteDisplayModes],
  );
  const expressionAvatarCharacterIds = useMemo(() => {
    const allowedIds = new Set(chatCharIds.filter((id) => !(suppressBuiltInProfessorMari && id === PROFESSOR_MARI_ID)));
    if (personaInfo?.id) allowedIds.add(personaInfo.id);
    const configuredIds =
      spriteCharacterIds.length > 0 ? spriteCharacterIds.filter((id) => allowedIds.has(id)) : Array.from(allowedIds);
    if (personaInfo?.id) configuredIds.push(personaInfo.id);
    return Array.from(new Set(configuredIds.filter((id) => typeof id === "string" && id.trim())));
  }, [chatCharIds, personaInfo?.id, spriteCharacterIds, suppressBuiltInProfessorMari]);
  const expressionAvatarSpriteQueries = useQueries({
    queries: expressionAvatarCharacterIds.map((characterId) => ({
      queryKey: spriteKeys.list(characterId),
      queryFn: () => api.get<SpriteInfo[]>(`/sprites/${characterId}`),
      enabled: expressionAvatarsEnabled,
      staleTime: 5 * 60_000,
    })),
  });
  const expressionAvatarSpriteMap = useMemo(() => {
    const map = new Map<string, SpriteInfo[]>();
    expressionAvatarCharacterIds.forEach((characterId, index) => {
      const sprites = expressionAvatarSpriteQueries[index]?.data;
      if (Array.isArray(sprites) && sprites.length > 0) map.set(characterId, sprites);
    });
    return map;
  }, [expressionAvatarCharacterIds, expressionAvatarSpriteQueries]);
  const expressionAvatarResolver = useMemo<ExpressionAvatarResolver | undefined>(() => {
    if (!expressionAvatarsEnabled) return undefined;
    return (message, characterId) => {
      const extra = parseMessageExtraRecord(message.extra);
      const expressions = normalizeSpriteExpressionMap(extra.spriteExpressions);
      const characterName = characterMap.get(characterId)?.name;
      const personaName =
        characterId === personaInfo?.id ? (getPersonaSnapshotName(extra) ?? personaInfo.name) : undefined;
      const expression =
        expressions[characterId] ??
        (characterName ? expressions[characterName] : undefined) ??
        (personaName ? expressions[personaName] : undefined);
      if (!expression) return null;
      return resolveExpressionAvatarSpriteUrl(expressionAvatarSpriteMap.get(characterId), expression);
    };
  }, [characterMap, expressionAvatarSpriteMap, expressionAvatarsEnabled, personaInfo?.id, personaInfo?.name]);
  const shouldRefreshGameStateOnSwipe = isGameChat || Boolean(chatMeta.enableAgents);

  const refreshVisibleGameState = useCallback(async () => {
    if (!shouldRefreshGameStateOnSwipe || !activeChatId) return;
    try {
      const gs = await api.get<import("@marinara-engine/shared").GameState | null>(`/chats/${activeChatId}/game-state`);
      if (useChatStore.getState().activeChatId !== activeChatId) return;
      useGameStateStore.getState().setGameState(gs ?? null);
    } catch {
      // Non-critical refresh failure; the next tracker load will fetch again.
    }
  }, [activeChatId, shouldRefreshGameStateOnSwipe]);

  const handleDelete = useCallback((messageId: string) => {
    setDeleteDialogMessageId(messageId);
  }, []);

  const deleteDialogMessage = useMemo(
    () => messages?.find((message) => message.id === deleteDialogMessageId) ?? null,
    [deleteDialogMessageId, messages],
  );
  const deleteDialogCanDeleteSwipe = (deleteDialogMessage?.swipeCount ?? 0) > 1;
  const deleteDialogCanDeleteOtherSwipes = deleteDialogCanDeleteSwipe && !isGameChat;
  const deleteDialogActiveSwipeIndex = deleteDialogMessage?.activeSwipeIndex ?? 0;
  const deleteDialogSwipeCount = deleteDialogMessage?.swipeCount ?? 0;

  const handleDeleteConfirm = useCallback(() => {
    if (deleteDialogMessageId) {
      deleteMessage.mutate(deleteDialogMessageId);
      if (deleteDialogMessageId === failedReplyMessageId) setDismissedFailedReplyId(deleteDialogMessageId);
    }
    setDeleteDialogMessageId(null);
  }, [deleteDialogMessageId, deleteMessage, failedReplyMessageId]);

  const handleDeleteSwipe = useCallback(() => {
    const messageId = deleteDialogMessageId;
    const index = deleteDialogActiveSwipeIndex;
    setDeleteDialogMessageId(null);
    if (!messageId || !deleteDialogCanDeleteSwipe) return;
    const actionId = ++swipeActionSeq.current;
    const refreshChatId = activeChatId;
    void (async () => {
      const gameStateStore = useGameStateStore.getState();
      if (shouldRefreshGameStateOnSwipe && refreshChatId) gameStateStore.setRefreshingChat(refreshChatId);
      try {
        const flushPatch = useGameStateStore.getState().flushPatch;
        if (flushPatch) {
          try {
            await flushPatch();
          } catch {
            if (swipeActionSeq.current === actionId) {
              toast.error(localizeUi("ui.chat.chatarea.couldNotSaveTrackerChangesBeforeDeletingTheSwipe"));
            }
            return;
          }
        }
        if (swipeActionSeq.current !== actionId) return;
        await deleteSwipe.mutateAsync({ messageId, index });
        if (swipeActionSeq.current !== actionId) return;
        await refreshVisibleGameState();
      } catch {
        if (swipeActionSeq.current !== actionId) return;
        toast.error(localizeUi("ui.chat.chatarea.couldNotDeleteTheSwipe"));
      } finally {
        if (swipeActionSeq.current === actionId) {
          useGameStateStore.getState().clearRefreshingChat(refreshChatId);
        }
      }
    })();
  }, [
    activeChatId,
    deleteDialogActiveSwipeIndex,
    deleteDialogCanDeleteSwipe,
    deleteDialogMessageId,
    deleteSwipe,
    refreshVisibleGameState,
    shouldRefreshGameStateOnSwipe,
    localizeUi,
  ]);

  const handleDeleteOtherSwipes = useCallback(() => {
    const messageId = deleteDialogMessageId;
    const index = deleteDialogActiveSwipeIndex;
    setDeleteDialogMessageId(null);
    if (!messageId || !deleteDialogCanDeleteOtherSwipes) return;
    void deleteOtherSwipes.mutateAsync({ messageId, index }).catch(() => {
      toast.error(localizeUi("ui.chat.chatarea.couldNotDeleteTheSwipe"));
    });
  }, [
    deleteDialogActiveSwipeIndex,
    deleteDialogCanDeleteOtherSwipes,
    deleteDialogMessageId,
    deleteOtherSwipes,
    localizeUi,
  ]);

  const handleDeleteMore = useCallback(() => {
    if (deleteDialogMessageId) {
      const startIdx = messages?.findIndex((m) => m.id === deleteDialogMessageId) ?? -1;
      if (messages && startIdx >= 0) {
        const ids = new Set<string>();
        for (let i = startIdx; i < messages.length; i++) ids.add(messages[i]!.id);
        setSelectedMessageIds(ids);
      } else {
        setSelectedMessageIds(new Set([deleteDialogMessageId]));
      }
    }
    setDeleteDialogMessageId(null);
    setExportSelection(false);
    setMultiSelectMode(true);
  }, [deleteDialogMessageId, messages]);

  const handleToggleSelectMessage = useCallback(
    (toggle: MessageSelectionToggle) => {
      const { messageId, orderIndex, checked, shiftKey } = toggle;
      setSelectedMessageIds((prev) => {
        const next = new Set(prev);
        if (shiftKey && selectionAnchorIndex != null) {
          const start = Math.min(selectionAnchorIndex, orderIndex);
          const end = Math.max(selectionAnchorIndex, orderIndex);
          for (let current = start; current <= end; current++) {
            const rangeMessageId = messageIdByOrderIndex.get(current);
            if (!rangeMessageId) continue;
            if (checked) next.add(rangeMessageId);
            else next.delete(rangeMessageId);
          }
        } else {
          if (checked) next.add(messageId);
          else next.delete(messageId);
        }
        return next;
      });
      if (!shiftKey || selectionAnchorIndex == null) {
        setSelectionAnchorIndex(orderIndex);
      }
    },
    [messageIdByOrderIndex, selectionAnchorIndex],
  );

  const handleBulkDelete = useCallback(() => {
    if (selectedMessageIds.size > 0) {
      deleteMessages.mutate([...selectedMessageIds]);
    }
    setMultiSelectMode(false);
    setExportSelection(false);
    setSelectedMessageIds(new Set());
    setSelectionAnchorIndex(null);
  }, [selectedMessageIds, deleteMessages]);

  const handleCancelMultiSelect = useCallback(() => {
    setMultiSelectMode(false);
    setExportSelection(false);
    setSelectedMessageIds(new Set());
    setSelectionAnchorIndex(null);
  }, []);

  // Exports every message from the first to the last selected one, after a summary of the range and a format pick.
  // The count is the span between the picked boundaries, which is what the server exports.
  const handleExportSelection = useCallback(async () => {
    if (!activeChatId || !messages) return;
    const first = messages.findIndex((message) => selectedMessageIds.has(message.id));
    const last = messages.findLastIndex((message) => selectedMessageIds.has(message.id));
    if (first < 0 || last < 0) return;
    const speaker = (message: MessageWithSwipes) => {
      if (message.role === "user") {
        const snapshotName = getPersonaSnapshotName(parseMessageExtraRecord(message.extra));
        return snapshotName || personaInfo?.name || localizeUi("ui.chat.messagemarks.you");
      }
      if (isNarratorMessage(message)) return localizeUi("ui.chat.chatmessage.narrator");
      if (message.role === "system") return localizeUi("ui.chat.messagemarks.system");
      return (
        (message.characterId && characterMap.get(message.characterId)?.name) ||
        chat?.name ||
        localizeUi("ui.chat.messagemarks.character")
      );
    };
    const snippet = (content: string) => {
      const text = content.replace(/\s+/gu, " ").trim();
      return text.length <= 60 ? text : `${text.slice(0, 60).trim()}…`;
    };
    const start = messages[first]!;
    const end = messages[last]!;
    const summary = localizeUi("chat.rangeExport.summary", {
      count: last - first + 1,
      startName: speaker(start),
      startText: snippet(start.content),
      endName: speaker(end),
      endText: snippet(end.content),
    });
    const submitted = selectedMessageIds;
    const format = await showChoiceDialog({
      title: localizeUi("chat.rangeExport.title"),
      message: `${summary}\n\n${localizeUi("chat.rangeExport.storyFilterNote")}`,
      choices: [
        { key: "text", label: localizeUi("ui.chat.chatbranchselector.text") },
        { key: "markdown", label: localizeUi("chatInsights.export.markdown") },
        { key: "jsonl", label: localizeUi("ui.chat.chatbranchselector.jsonl") },
        { key: "html", label: localizeUi("chatInsights.export.html") },
      ],
      cancelLabel: localizeUi("chat.delete.selection.cancel"),
    });
    if (!format) return;
    submittedSelectionRef.current = submitted;
    exportChat(
      {
        chatId: activeChatId,
        format: format as ChatExportFormat,
        range: { startMessageId: start.id, endMessageId: end.id },
      },
      // A slow export must not clear a selection the user started since submitting it, in this chat or another.
      {
        onSuccess: () => {
          if (useChatStore.getState().activeChatId === activeChatId && submittedSelectionRef.current === submitted) {
            handleCancelMultiSelect();
          }
        },
      },
    );
  }, [
    activeChatId,
    characterMap,
    chat?.name,
    exportChat,
    handleCancelMultiSelect,
    localizeUi,
    messages,
    personaInfo?.name,
    selectedMessageIds,
  ]);

  useEffect(() => {
    setMultiSelectMode(false);
    setExportSelection(false);
    setSelectedMessageIds(new Set());
    setSelectionAnchorIndex(null);
    setScheduleModalCharacterId(null);
    setScheduleModalInitialDay(null);
  }, [activeChatId]);

  const handleUnselectAllMessages = useCallback(() => {
    setSelectedMessageIds(new Set());
  }, []);

  const handleSelectAllAboveSelection = useCallback(() => {
    if (!messages || messages.length === 0) return;
    setSelectedMessageIds((prev) => {
      if (prev.size === 0) return prev;
      let firstIdx = -1;
      for (let i = 0; i < messages.length; i++) {
        if (prev.has(messages[i]!.id)) {
          firstIdx = i;
          break;
        }
      }
      if (firstIdx <= 0) return prev;
      const next = new Set(prev);
      for (let i = 0; i < firstIdx; i++) next.add(messages[i]!.id);
      return next;
    });
  }, [messages]);

  const handleSelectAllBelowSelection = useCallback(() => {
    if (!messages || messages.length === 0) return;
    setSelectedMessageIds((prev) => {
      if (prev.size === 0) return prev;
      let lastIdx = -1;
      for (let i = messages.length - 1; i >= 0; i--) {
        if (prev.has(messages[i]!.id)) {
          lastIdx = i;
          break;
        }
      }
      if (lastIdx < 0 || lastIdx >= messages.length - 1) return prev;
      const next = new Set(prev);
      for (let i = lastIdx + 1; i < messages.length; i++) next.add(messages[i]!.id);
      return next;
    });
  }, [messages]);

  const handleRegenerate = useCallback(
    async (messageId: string, options?: { fromSwipeGesture?: boolean; unguided?: boolean }) => {
      if (!activeChatId || isStreaming) return;
      const focus = followRegeneratedMessageFocus(messageId, localizeUi("ui.agents.secretplotpanel.regenerate"));
      // Only a swipe gesture past the newest reply asks first (the first time, on touch), so a stray swipe never spends
      // anything. A labelled button such as "Generate another swipe" or Regenerate is deliberate and generates at once,
      // the same on every device. Settings > Chatting turns the question back on.
      const source = options?.fromSwipeGesture ? "swipe-gesture" : "button";
      if (!(await confirmTouchRegenerate(localizeUi, source))) return focus.stop();
      // The confirmation can outlive this chat. Never use another chat's draft as guidance.
      if (useChatStore.getState().activeChatId !== activeChatId) return focus.stop();
      const composer = document.querySelector<HTMLTextAreaElement>("textarea[data-chat-composer]");
      const currentInput = composer?.dataset.chatId === activeChatId ? composer.value : getCurrentInputSnapshot();
      const isGuided = !options?.unguided && guideGenerations && currentInput.trim().length > 0;
      // By default guidance stays in the composer so it can be adjusted for another regeneration (#7060).
      // With the setting off it is consumed so it cannot go out later as a chat message (#6815).
      const clearsGuidance = isGuided && !keepGuidanceAfterRegenerate;
      const replaceGuidanceDraft = (expected: string, text: string) => {
        const state = useChatStore.getState();
        const input = document.querySelector<HTMLTextAreaElement>("textarea[data-chat-composer]");
        if (state.activeChatId === activeChatId && input?.dataset.chatId === activeChatId) {
          if (input.value !== expected) return;
          input.value = text;
          // Reuse each uncontrolled composer's draft debounce, sizing and input-state handling.
          input.dispatchEvent(new Event("input", { bubbles: true }));
        } else if ((state.inputDrafts.get(activeChatId) ?? "") !== expected) {
          return;
        }
        state.setInputDraft(activeChatId, text);
      };
      if (clearsGuidance) replaceGuidanceDraft(currentInput, "");
      try {
        // Regenerate as a new swipe on the existing message
        const consumed = await generate(
          isGuided
            ? {
                chatId: activeChatId,
                connectionId: null,
                regenerateMessageId: messageId,
                generationGuide: buildGuidedGenerationInstructionMessage(currentInput.toString()),
                generationGuideSource: "guide",
              }
            : { chatId: activeChatId, connectionId: null, regenerateMessageId: messageId },
        );
        if (clearsGuidance && !consumed) replaceGuidanceDraft("", currentInput);
      } catch {
        if (clearsGuidance) replaceGuidanceDraft("", currentInput);
        // Error toast is shown by the generate hook
      } finally {
        focus.settle();
      }
    },
    [activeChatId, isStreaming, generate, guideGenerations, keepGuidanceAfterRegenerate, localizeUi],
  );

  const handleRerunTrackers = useCallback(async () => {
    if (!activeChatId || isStreaming || agentProcessing) return;
    const types = resolveTrackerRerunTypes(enabledAgentTypes, manualTrackerTypes);
    if (types.length === 0) return;
    await retryAgents(activeChatId, types);
  }, [activeChatId, isStreaming, agentProcessing, enabledAgentTypes, manualTrackerTypes, retryAgents]);

  const handleRerunSingleTracker = useCallback(
    async (agentType: string) => {
      if (!activeChatId || isStreaming || agentProcessing) return;
      if (!isBuiltInTrackerAgentType(agentType) || !enabledAgentTypes.has(agentType)) return;
      await retryAgents(activeChatId, [agentType]);
    },
    [activeChatId, isStreaming, agentProcessing, enabledAgentTypes, retryAgents],
  );

  const handleSetActiveSwipe = useCallback(
    (messageId: string, index: number) => {
      const actionId = ++swipeActionSeq.current;
      const refreshChatId = activeChatId;
      return (async (): Promise<boolean | undefined> => {
        const gameStateStore = useGameStateStore.getState();
        if (shouldRefreshGameStateOnSwipe && refreshChatId) gameStateStore.setRefreshingChat(refreshChatId);
        try {
          const flushPatch = useGameStateStore.getState().flushPatch;
          if (flushPatch) {
            try {
              await flushPatch();
            } catch {
              if (swipeActionSeq.current === actionId) {
                toast.error(localizeUi("ui.chat.chatarea.couldNotSaveTrackerChangesBeforeSwitchingSwipes"));
              }
              return;
            }
          }
          if (swipeActionSeq.current !== actionId) return;
          const previousMutation = pendingSwipeMutationsRef.current.get(messageId);
          if (previousMutation) {
            try {
              await previousMutation;
            } catch {
              // The active action below will report its own failure if needed.
            }
          }
          if (swipeActionSeq.current !== actionId) return;
          const mutation = setActiveSwipe({ messageId, index });
          const trackedMutation = mutation.then(
            () => undefined,
            () => undefined,
          );
          pendingSwipeMutationsRef.current.set(messageId, trackedMutation);
          try {
            await mutation;
          } finally {
            if (pendingSwipeMutationsRef.current.get(messageId) === trackedMutation) {
              pendingSwipeMutationsRef.current.delete(messageId);
            }
          }
          if (swipeActionSeq.current !== actionId) return;
          await refreshVisibleGameState();
          return true;
        } catch {
          if (swipeActionSeq.current !== actionId) return;
          toast.error(localizeUi("ui.chat.chatarea.couldNotSwitchSwipes"));
          return false;
        } finally {
          if (swipeActionSeq.current === actionId) {
            useGameStateStore.getState().clearRefreshingChat(refreshChatId);
          }
        }
      })();
    },
    [activeChatId, setActiveSwipe, refreshVisibleGameState, shouldRefreshGameStateOnSwipe, localizeUi],
  );

  const applySavedMessageRegex = useSavedMessageRegex(activeChatId);
  const handleEdit = useCallback(
    (messageId: string, content: string) => {
      const message = messages?.find((entry) => entry.id === messageId);
      updateMessage({ messageId, content: applySavedMessageRegex(message, content) });
      if (messageId === failedReplyMessageId) setDismissedFailedReplyId(messageId);
    },
    [applySavedMessageRegex, messages, updateMessage, failedReplyMessageId],
  );

  const handleRoleplayEdit = useCallback(
    async (messageId: string, content: string) => {
      const message = messages?.find((entry) => entry.id === messageId);
      await updateMessageAsync({ messageId, content: applySavedMessageRegex(message, content) });
      if (messageId === failedReplyMessageId) setDismissedFailedReplyId(messageId);
    },
    [applySavedMessageRegex, messages, updateMessageAsync, failedReplyMessageId],
  );

  const handleToggleConversationStart = useCallback(
    (messageId: string, sharedStart: boolean, conversationStartForCharacterIds: string[]) => {
      updateMessageExtra({ messageId, extra: { isConversationStart: sharedStart, conversationStartForCharacterIds } });
    },
    [updateMessageExtra],
  );

  const handleToggleHiddenFromAI = useCallback(
    (messageId: string, hiddenFromAll: boolean, hiddenFromAICharacterIds?: string[]) => {
      updateMessageExtra({
        messageId,
        extra:
          hiddenFromAICharacterIds === undefined
            ? { hiddenFromAI: !hiddenFromAll, hiddenFromAICharacterIds: [] }
            : { hiddenFromAI: false, hiddenFromAICharacterIds },
      });
    },
    [updateMessageExtra],
  );

  const handleBranchLatest = useCallback(
    async (messageId: string) => {
      const chatId = activeChatId;
      if (!chatId || branchChat.isPending || branchPendingRef.current) return;
      branchPendingRef.current = true;
      // Suggest a name from the message the branch forks at, in the branch graph's wording.
      const forkIndex = messages?.findIndex((message) => message.id === messageId) ?? -1;
      // A system message is left out of story exports, so its text is not put in a name they show.
      const forkMessage = forkIndex >= 0 && messages![forkIndex]!.role !== "system" ? messages![forkIndex]! : null;
      const speaker = !forkMessage
        ? ""
        : forkMessage.role === "user"
          ? localizeUi("chat.settings.branchGraphSpeakerYou")
          : isNarratorMessage(forkMessage)
            ? localizeUi("chat.settings.branchGraphSpeakerNarrator")
            : (forkMessage.characterId && characterMap.get(forkMessage.characterId)?.name) ||
              localizeUi("chat.settings.branchGraphSpeakerReply");
      const suggestedName = forkMessage
        ? localizeUi("chat.settings.branchGraphPoint", {
            number: messageOffset + forkIndex + 1,
            speaker,
            snippet: branchNameSnippet(forkMessage.content),
          })
        : "";
      const enteredName = await showPromptDialog({
        title: localizeUi("ui.chat.chatarea.createANewBranch"),
        message: localizeUi("ui.chat.chatarea.thisWillCopyTheChatThroughThisMessageAnd"),
        defaultValue: suggestedName,
        placeholder: localizeUi("chat.branches.namePlaceholder"),
        confirmLabel: localizeUi("ui.chat.chatarea.createBranch"),
        chatStyle: true,
      });
      if (enteredName === null || useChatStore.getState().activeChatId !== chatId) {
        branchPendingRef.current = false;
        return;
      }
      const branchToastId = toast.loading(localizeUi("ui.chat.chatarea.creatingBranch"));
      branchChat.mutate(
        { chatId, upToMessageId: messageId, branchName: enteredName.trim() || suggestedName },
        {
          onSuccess: (newChat) => {
            if (newChat) useChatStore.getState().setActiveChatId(newChat.id);
            toast.success(localizeUi("ui.chat.chatarea.branchCreated"));
          },
          onError: (error) => {
            toast.error(
              error instanceof Error
                ? localizeUi("ui.chat.chatarea.branchFailedValue1", { value1: error.message })
                : localizeUi("ui.chat.chatarea.branchFailed"),
            );
          },
          onSettled: () => {
            branchPendingRef.current = false;
            toast.dismiss(branchToastId);
          },
        },
      );
    },
    [activeChatId, branchChat, characterMap, localizeUi, messageOffset, messages],
  );
  // Stable for the memoized message rows: branchChat is a new object every render.
  const handleBranch = useStableCallback(handleBranchLatest);

  const handleCloneSceneFromHere = useCallback(
    (messageId: string) => {
      if (!activeChatId || isForking || isStreaming) return;
      forkScene(activeChatId, "clone", { upToMessageId: messageId });
    },
    [activeChatId, forkScene, isForking, isStreaming],
  );

  // The reply checkup reads facts already saved on a reply (no model call).
  const checkMessage = useCallback(
    (message: { content: string; extra?: unknown; characterId?: string | null }) =>
      checkReply(message, {
        connectionId: chat?.connectionId ?? null,
        character: chatCharacterRows.find((row) => row.id === message.characterId) ?? null,
      }),
    [chat?.connectionId, chatCharacterRows],
  );

  const handleReplyCheckupLink = useCallback(
    (link: ReplyCheckupLink) => {
      if (link.kind === "chat-settings") {
        handleOpenSettingsPanel(undefined, { initialSection: link.section });
        return;
      }
      const ui = useUIStore.getState();
      if (link.resource === "connection") ui.openConnectionDetail(link.id);
      // Land on the exact setting the finding names, not the editor's default tab.
      else if (link.resource === "lorebook")
        ui.openLorebookDetail(link.id, { initialTab: "overview", field: "token-budget" });
      else ui.openCharacterDetail(link.id, { initialTab: "card" });
    },
    [handleOpenSettingsPanel],
  );

  const [peekPromptData, setPeekPromptData] = useState<PeekPromptData | null>(null);

  const handlePeekPromptLatest: (messageId?: string) => void = useCallback(
    (messageId?: string) => {
      if (!activeChatId) return;
      peekPrompt.mutate(messageId ? { chatId: activeChatId, messageId } : activeChatId, {
        // Characters who reply one by one each have their own prompt, so diagnostics follow
        // the character whose saved prompt is shown, also when {{prompt}} opens the latest one.
        // Like the server, use the saved mode, which still applies after the group shrinks to one character.
        onSuccess: ({ characterId, ...data }) => {
          // A cached prompt belongs to the newest reply; its checkup leads the Peek header.
          const reply = messageId
            ? messages?.find((message) => message.id === messageId)
            : data.source === "cached"
              ? messages?.findLast((message) => message.role === "assistant" || message.role === "narrator")
              : undefined;
          setPeekPromptData({
            ...data,
            chatId: activeChatId,
            ...(normalizeGroupChatMode(chatMeta.groupChatMode) === "individual" && characterId ? { characterId } : {}),
            checkup: reply
              ? {
                  findings: checkMessage(reply),
                  onLink: (link) => {
                    setPeekPromptData(null);
                    handleReplyCheckupLink(link);
                  },
                }
              : undefined,
          });
        },
        onError: (error) => {
          // H3: an older reply (or one made before prompts were saved) has no saved prompt. Instead of a dead
          // end, show the prompt as it would be built now, and say that it is not the exact one.
          if (messageId && error instanceof ApiError && error.status === 404) {
            toast.info(
              localizeUi("ui.chat.chatarea.peekPromptNoSavedFallback", {
                defaultValue: "No saved prompt for that reply, so this is the prompt as it would be built now.",
              }),
            );
            handlePeekPrompt();
            return;
          }
          const message =
            error instanceof ApiError
              ? error.message
              : error instanceof Error
                ? error.message
                : localizeUi("ui.chat.chatarea.couldNotAssembleThePromptPreview");
          toast.error(message);
        },
      });
    },
    [activeChatId, chatMeta.groupChatMode, checkMessage, handleReplyCheckupLink, messages, peekPrompt, localizeUi],
  );
  // Stable for the memoized message rows: peekPrompt is a new object every render.
  const handlePeekPrompt = useStableCallback(handlePeekPromptLatest);

  // Only the newest reply gets the quiet line, and only for facts about the reply itself.
  const replyCheckup = useMemo(() => {
    const last = messages?.[messages.length - 1];
    if (!last || isStreaming || (last.role !== "assistant" && last.role !== "narrator")) return null;
    const findings = checkMessage(last);
    // Kept even when the trim note is hidden, so the omnibar's Check row still has a checkup to open.
    return replyLineFindings(findings).length > 0 ? { messageId: last.id, findings } : null;
  }, [checkMessage, isStreaming, messages]);
  const [openReplyCheckupId, setOpenReplyCheckupId] = useState<string | null>(null);
  const replyCheckupNode = useMemo(
    () =>
      replyCheckup ? (
        <ReplyCheckup
          messageId={replyCheckup.messageId}
          findings={replyCheckup.findings}
          open={openReplyCheckupId === replyCheckup.messageId}
          onOpenChange={(open) => setOpenReplyCheckupId(open ? replyCheckup.messageId : null)}
          onLink={handleReplyCheckupLink}
          onPeek={() => handlePeekPrompt(replyCheckup.messageId)}
          showHistoryTrimNotice={showHistoryTrimNotice}
        />
      ) : null,
    [handlePeekPrompt, handleReplyCheckupLink, openReplyCheckupId, replyCheckup, showHistoryTrimNotice],
  );
  // The omnibar's "Check the last reply" row opens the line's checkup in place.
  useEffect(() => {
    if (!activeChatId || !replyCheckup) return;
    const handleReplyCheckupRequest = (event: Event) => {
      if ((event as CustomEvent<{ chatId?: string }>).detail?.chatId !== activeChatId) return;
      setOpenReplyCheckupId(replyCheckup.messageId);
      requestAnimationFrame(() =>
        document
          .querySelector(`[data-reply-checkup="${replyCheckup.messageId}"]`)
          ?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() }),
      );
    };
    window.addEventListener(CHAT_REPLY_CHECKUP_REQUEST_EVENT, handleReplyCheckupRequest);
    return () => window.removeEventListener(CHAT_REPLY_CHECKUP_REQUEST_EVENT, handleReplyCheckupRequest);
  }, [activeChatId, replyCheckup]);

  // Find the last assistant message for peek-prompt eligibility
  const lastAssistantMessageId = useMemo(() => {
    if (!messages) return null;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]!.role === "assistant") return messages[i]!.id;
    }
    return null;
  }, [messages]);

  // Continue (⋯, the hold menu, or its button under the message): the same request /continue sends. Only the
  // chat's last message, when it is an AI reply, so the new text never lands above a later message.
  const continuableMessageId =
    !isStreaming && chatMode !== "game" && messages?.length && messages[messages.length - 1]!.role === "assistant"
      ? messages[messages.length - 1]!.id
      : null;
  const handleContinue = useCallback(
    (messageId: string) => {
      if (!activeChatId || useChatStore.getState().isStreaming) return;
      // Error toasts come from the generate hook.
      void generate({ chatId: activeChatId, connectionId: null, continueMessageId: messageId }).catch(() => {});
    },
    [activeChatId, generate],
  );
  useEffect(() => {
    if (!activeChatId || !continuableMessageId) return;
    const store = useContinueMessageStore.getState();
    store.set(activeChatId, { messageId: continuableMessageId, onContinue: handleContinue });
    return () => store.set(activeChatId, null);
  }, [activeChatId, continuableMessageId, handleContinue]);

  const latestAssistantMessageForSwipes = useMemo(() => {
    if (!messages) return null;
    for (let i = messages.length - 1; i >= 0; i--) {
      const candidate = messages[i]!;
      if (candidate.role === "assistant") return candidate;
    }
    return null;
  }, [messages]);

  // A finger swipe only changes a reply nobody has answered yet: once the user has written after it,
  // swapping it would leave their message answering a reply that no longer shows (panel 3, PP5).
  const latestReplyIsLastMessage = useMemo(() => {
    if (!messages || !latestAssistantMessageForSwipes) return false;
    for (let i = messages.length - 1; i >= 0; i--) {
      const candidate = messages[i]!;
      if (candidate.role !== "user" && candidate.role !== "assistant") continue;
      const extra = candidate.extra as { hiddenFromUser?: boolean } | string | null | undefined;
      if (typeof extra === "object" && extra?.hiddenFromUser === true) continue;
      return candidate.id === latestAssistantMessageForSwipes.id;
    }
    return false;
  }, [messages, latestAssistantMessageForSwipes]);

  useEffect(() => {
    if (!activeChatId) return;
    const handlePeekPromptRequest = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      if ((event.detail as { chatId?: unknown } | null)?.chatId !== activeChatId) return;
      handlePeekPrompt();
    };
    const handleRegenerateRequest = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      if ((event.detail as { chatId?: unknown } | null)?.chatId !== activeChatId) return;
      if (!latestAssistantMessageForSwipes) return;
      const unguided = (event.detail as { unguided?: unknown }).unguided === true;
      void handleRegenerate(latestAssistantMessageForSwipes.id, unguided ? { unguided } : undefined);
    };
    // /del: one message opens the delete dialog, more open the delete selection with them picked ("Delete more").
    const handleDeleteMessagesRequest = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as { chatId?: unknown; messageIds?: unknown } | null;
      if (detail?.chatId !== activeChatId || !Array.isArray(detail.messageIds)) return;
      const ids = detail.messageIds.filter((id): id is string => typeof id === "string");
      if (ids.length === 0) return;
      if (ids.length === 1) {
        setDeleteDialogMessageId(ids[0]!);
        return;
      }
      setSelectedMessageIds(new Set(ids));
      setSelectionAnchorIndex(null);
      setExportSelection(false);
      setMultiSelectMode(true);
    };
    const handleRetryWithConnectionRequest = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as { chatId?: unknown; connectionId?: unknown } | null;
      if (detail?.chatId !== activeChatId || typeof detail.connectionId !== "string") return;
      handleRetryWithConnection(detail.connectionId);
    };
    window.addEventListener(CHAT_PEEK_PROMPT_REQUEST_EVENT, handlePeekPromptRequest);
    window.addEventListener(CHAT_REGENERATE_REQUEST_EVENT, handleRegenerateRequest);
    window.addEventListener(CHAT_DELETE_MESSAGES_REQUEST_EVENT, handleDeleteMessagesRequest);
    window.addEventListener(CHAT_RETRY_WITH_CONNECTION_REQUEST_EVENT, handleRetryWithConnectionRequest);
    return () => {
      window.removeEventListener(CHAT_PEEK_PROMPT_REQUEST_EVENT, handlePeekPromptRequest);
      window.removeEventListener(CHAT_REGENERATE_REQUEST_EVENT, handleRegenerateRequest);
      window.removeEventListener(CHAT_DELETE_MESSAGES_REQUEST_EVENT, handleDeleteMessagesRequest);
      window.removeEventListener(CHAT_RETRY_WITH_CONNECTION_REQUEST_EVENT, handleRetryWithConnectionRequest);
    };
  }, [
    activeChatId,
    handlePeekPrompt,
    handleRegenerate,
    latestAssistantMessageForSwipes,
    handleRetryWithConnection,
    setSelectedMessageIds,
  ]);

  // Up Arrow edits the latest message, yours or the AI's; Ctrl+Up edits your own latest one (as in SillyTavern).
  const latestMessagesForEdit = useMemo(() => {
    if (!messages) return { any: null, user: null };
    let any: (typeof messages)[number] | null = null;
    for (let i = messages.length - 1; i >= 0; i--) {
      const candidate = messages[i]!;
      if (candidate.role !== "user" && candidate.role !== "assistant") continue;
      const extra =
        typeof candidate.extra === "string"
          ? (() => {
              try {
                return JSON.parse(candidate.extra as unknown as string);
              } catch {
                return {};
              }
            })()
          : (candidate.extra ?? {});
      if (extra?.hiddenFromUser === true) continue;
      any ??= candidate;
      if (candidate.role === "user") return { any, user: candidate };
    }
    return { any, user: null };
  }, [messages]);

  const intuitiveSwipeBlocked =
    (settingsOpen && !settingsPinned) ||
    wizardOpen ||
    spriteArrangeMode ||
    multiSelectMode ||
    Boolean(deleteDialogMessageId) ||
    Boolean(peekPromptData) ||
    encounterActive;

  // While a new Roleplay's greeting is still being chosen, arrows and finger swipes page through it
  // even with intuitive swipe navigation off. They never generate a reply from here.
  const openingOnly =
    isRoleplay &&
    messages?.filter((entry) => entry.role !== "system").length === 1 &&
    latestAssistantMessageForSwipes?.role === "assistant" &&
    (latestAssistantMessageForSwipes.swipeCount ?? 1) > 1;
  const openingGreetings = useWrittenGreetings(
    activeChatId ?? "",
    latestAssistantMessageForSwipes?.id ?? "",
    openingOnly,
  );
  const choosingGreeting = openingOnly && openingGreetings.several;
  const swipeKeysOn = intuitiveSwipeNavigation || choosingGreeting;

  const navigateLatestSwipe = useCallback(
    (direction: -1 | 1, fromTouch = false) => {
      const supportsMode = chatMode === "conversation" || isRoleplay;
      if (!supportsMode || !(fromTouch ? touchSwipesOn || choosingGreeting : swipeKeysOn) || intuitiveSwipeBlocked)
        return false;
      if (!activeChatId || isStreaming || !latestAssistantMessageForSwipes) return false;

      const swipeCount = latestAssistantMessageForSwipes.swipeCount ?? 1;
      const activeIndex = latestAssistantMessageForSwipes.activeSwipeIndex ?? 0;

      // A tag filter on the greeting narrows what the arrows step through.
      const only = choosingGreeting
        ? useGreetingFilterStore.getState().filters[latestAssistantMessageForSwipes.id]?.indices
        : undefined;
      if (only?.includes(activeIndex)) {
        const next = only[only.indexOf(activeIndex) + direction];
        if (next === undefined) return false;
        handleSetActiveSwipe(latestAssistantMessageForSwipes.id, next);
        return true;
      }

      if (direction < 0) {
        if (activeIndex <= 0) return false;
        handleSetActiveSwipe(latestAssistantMessageForSwipes.id, activeIndex - 1);
        return true;
      }

      if (activeIndex < swipeCount - 1) {
        handleSetActiveSwipe(latestAssistantMessageForSwipes.id, activeIndex + 1);
        return true;
      }

      if (choosingGreeting) return false;
      // Touch screens in the new layout: swiping past the last reply makes a new one, but a new reply
      // costs money, so it asks first; an accidental swipe never spends anything.
      if (fromTouch && overhaulTouch) {
        void handleRegenerate(latestAssistantMessageForSwipes.id, { fromSwipeGesture: true });
        return true;
      }
      if (!intuitiveSwipeRerollLatest) return false;
      void handleRegenerate(latestAssistantMessageForSwipes.id);
      return true;
    },
    [
      overhaulTouch,
      touchSwipesOn,
      activeChatId,
      chatMode,
      choosingGreeting,
      swipeKeysOn,
      handleRegenerate,
      handleSetActiveSwipe,
      intuitiveSwipeBlocked,
      intuitiveSwipeNavigation,
      intuitiveSwipeRerollLatest,
      isRoleplay,
      isStreaming,
      latestAssistantMessageForSwipes,
    ],
  );

  useEffect(() => {
    if (!swipeKeysOn || intuitiveSwipeBlocked) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;

      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (shouldIgnoreIntuitiveSwipeTarget(event.target, { allowEmptyMainComposer: true })) return;

      if (event.repeat && event.key === "ArrowRight" && latestAssistantMessageForSwipes) {
        const swipeCount = latestAssistantMessageForSwipes.swipeCount ?? 1;
        const activeIndex = latestAssistantMessageForSwipes.activeSwipeIndex ?? 0;
        if (activeIndex >= swipeCount - 1) return;
      }

      const handled = navigateLatestSwipe(event.key === "ArrowLeft" ? -1 : 1);
      if (handled) event.preventDefault();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [intuitiveSwipeBlocked, swipeKeysOn, latestAssistantMessageForSwipes, navigateLatestSwipe]);

  // Up-Arrow recall of the most recent message (user OR assistant) — runs
  // independently of swipe nav so the shortcut works with that toggle off.
  useEffect(() => {
    if (!editLastMessageOnArrowUp || intuitiveSwipeBlocked) return;
    const supportsMode = chatMode === "conversation" || isRoleplay;
    if (!supportsMode) return;

    const handleArrowUp = (event: KeyboardEvent) => {
      if (event.defaultPrevented || (isModalOverlayOpen() && document.querySelector('.mari-modal[aria-modal="true"]')))
        return;
      if (event.key !== "ArrowUp") return;
      if (event.repeat || event.altKey || event.metaKey || event.shiftKey) return;
      const latestMessageForEdit = event.ctrlKey ? latestMessagesForEdit.user : latestMessagesForEdit.any;
      if (!latestMessageForEdit) return;
      // Don't try to edit a message that's currently streaming/regenerating.
      if (isTextStreaming || (agentProcessing && !isBackgroundIllustration)) return;

      const target = event.target;
      // On a message, ↑ moves to the message above (lib/message-keys.ts).
      if (target instanceof Element && target.closest("[data-message-id]")) return;
      if (isMessageControl(target)) return;
      if (target instanceof Element) {
        // Allow recall when the chat input textarea is focused but empty
        // (shell-style). Otherwise leave typing/editing alone.
        if (target.tagName === "TEXTAREA") {
          const ta = target as HTMLTextAreaElement;
          if (ta.value.length > 0) return;
        } else if (
          target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.getAttribute("role") === "combobox" ||
          target.getAttribute("contenteditable") === "true"
        ) {
          return;
        }
      }

      event.preventDefault();
      window.dispatchEvent(
        new CustomEvent("marinara:start-edit-message", {
          detail: { messageId: latestMessageForEdit.id },
        }),
      );
    };

    window.addEventListener("keydown", handleArrowUp);
    return () => window.removeEventListener("keydown", handleArrowUp);
  }, [
    agentProcessing,
    chatMode,
    editLastMessageOnArrowUp,
    isBackgroundIllustration,
    intuitiveSwipeBlocked,
    isRoleplay,
    isTextStreaming,
    latestMessagesForEdit,
  ]);

  // Set further down, once the older-page loader exists: Home on the first loaded message calls it.
  const loadEarlierRef = useRef<((scroller: HTMLElement) => void) | null>(null);
  // QC panel 3 p6-06: ↑ ↓ Home End move between messages while one has focus, and Alt+R regenerates the last reply
  // (lib/message-keys.ts; listed in Settings › Shortcuts). Game Mode retries a turn its own way.
  useEffect(() => {
    if (!activeChatId) return;
    const apple = isApplePlatform();
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (isModalOverlayOpen() && document.querySelector('.mari-modal[aria-modal="true"]')) return;
      if (isRegenerateKey(event)) {
        if (event.repeat || chatMode === "game" || useUIStore.getState().omnibarOpen) return;
        // From the message box too, but not from another box, and on a Mac (where ⌥R types "®") from no box at all.
        const target = event.target instanceof Element ? event.target : null;
        if (shortcutKeyTypesText(event) && (apple || !target?.closest('[data-mari-part="composer"]'))) return;
        event.preventDefault();
        requestChatRegenerate(activeChatId);
        return;
      }
      const step = messageKeyStep(event);
      if (!step) return;
      // Home on the first loaded message loads the earlier ones, then focuses the new first one.
      const firstScroller = step === "first" ? firstMessageScroller(event.target) : null;
      if (firstScroller && homeLoadsEarlier(0, step, !!loadEarlierRef.current)) {
        event.preventDefault();
        loadEarlierRef.current?.(firstScroller);
        return;
      }
      if (moveMessageFocus(event.target, step)) event.preventDefault();
    };
    // Capture: ahead of the ↑ edit-last-message key, which would otherwise take ↑ on a message.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [activeChatId, chatMode]);

  useEffect(() => {
    if (!(touchSwipesOn || choosingGreeting) || intuitiveSwipeBlocked) return;
    // Phones in the new layout: only the latest reply reacts, and it follows the finger, so scrolling
    // back through history can never change a reply by accident.
    const latestOnly = overhaulTouch;
    let followed: HTMLElement | null = null;
    let axisLocked = false;
    const release = (snap: boolean) => {
      if (!followed) return;
      const element = followed;
      followed = null;
      element.style.transition = snap && !prefersReducedMotion() ? "transform 180ms ease" : "none";
      element.style.transform = "";
    };

    const handleTouchStart = (event: TouchEvent) => {
      const target = event.target;
      const surface = closestChatScrollSurface(target);
      axisLocked = false;
      if (
        event.touches.length !== 1 ||
        !surface ||
        shouldIgnoreIntuitiveSwipeTarget(target) ||
        scrollsSidewaysInMessage(target)
      ) {
        intuitiveTouchStartRef.current = null;
        return;
      }
      const touch = event.touches.item(0);
      if (!touch) return;
      if (latestOnly) {
        const latestId = latestReplyIsLastMessage ? latestAssistantMessageForSwipes?.id : undefined;
        const message = target instanceof Element ? target.closest<HTMLElement>("[data-message-id]") : null;
        const nearEdge = touch.clientX < SWIPE_EDGE_PX || touch.clientX > window.innerWidth - SWIPE_EDGE_PX;
        if (!latestId || message?.dataset.messageId !== latestId || nearEdge) {
          intuitiveTouchStartRef.current = null;
          return;
        }
        followed = message;
      }
      intuitiveTouchStartRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        target: event.target,
      };
    };

    const handleTouchMove = (event: TouchEvent) => {
      const start = intuitiveTouchStartRef.current;
      const touch = event.touches.item(0);
      if (!latestOnly || !start || !touch || !followed) return;
      const deltaX = touch.clientX - start.x;
      const deltaY = touch.clientY - start.y;
      if (!axisLocked) {
        if (Math.abs(deltaX) > SWIPE_START_PX && Math.abs(deltaX) > SWIPE_AXIS_RATIO * Math.abs(deltaY)) {
          axisLocked = true;
        } else if (Math.abs(deltaY) > SWIPE_START_PX) {
          intuitiveTouchStartRef.current = null;
          release(false);
          return;
        } else return;
      }
      if (prefersReducedMotion()) return;
      const shown = Math.max(-96, Math.min(96, deltaX * 0.6));
      followed.style.transition = "none";
      followed.style.transform = `translateX(${shown}px)`;
    };

    const handleTouchEnd = (event: TouchEvent) => {
      const start = intuitiveTouchStartRef.current;
      intuitiveTouchStartRef.current = null;
      release(true);
      const touch = event.changedTouches.item(0);
      if (!start || !touch || shouldIgnoreIntuitiveSwipeTarget(start.target)) return;

      const deltaX = touch.clientX - start.x;
      const deltaY = touch.clientY - start.y;
      const absX = Math.abs(deltaX);
      const absY = Math.abs(deltaY);
      if (latestOnly) {
        if (!axisLocked || absX < SWIPE_COMMIT_PX) return;
      } else if (
        absX < INTUITIVE_SWIPE_MIN_DISTANCE ||
        absY > INTUITIVE_SWIPE_MAX_VERTICAL_DRIFT ||
        absX < absY * 1.35
      ) {
        return;
      }

      const handled = navigateLatestSwipe(deltaX < 0 ? 1 : -1, true);
      if (handled) {
        event.preventDefault();
        if (latestOnly) navigator.vibrate?.(10);
      }
    };
    const handleTouchCancel = () => {
      intuitiveTouchStartRef.current = null;
      release(true);
    };

    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: false });
    window.addEventListener("touchcancel", handleTouchCancel);
    return () => {
      release(false);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("touchcancel", handleTouchCancel);
    };
  }, [
    choosingGreeting,
    intuitiveSwipeBlocked,
    latestAssistantMessageForSwipes,
    latestReplyIsLastMessage,
    navigateLatestSwipe,
    overhaulTouch,
    touchSwipesOn,
  ]);

  useEffect(() => {
    // A remount on the same chat keeps its open wizard; switching chats closes it.
    if (useChatStore.getState().setupWizardChatId !== activeChatId) setWizardOpen(false);
  }, [activeChatId, setWizardOpen]);

  // Finishing setup (or Skip after making choices) turns the draft into a real chat.
  const handleWizardFinish = useCallback(
    (discarded?: boolean, finishedChatId?: string) => {
      // A setup that finishes after its chat was left (Conversation's schedule step) only marks its own chat done:
      // it never closes the setup of the chat open now.
      if (finishedChatId && finishedChatId !== useChatStore.getState().activeChatId) {
        if (!discarded) void finishSetupDraft(queryClient, finishedChatId);
        return;
      }
      const chatId = finishedChatId ?? useChatStore.getState().setupWizardChatId ?? activeChatId;
      setWizardOpen(false);
      if (discarded) return;
      if (chatId) void finishSetupDraft(queryClient, chatId);
      // The new layout lands on the greeting with the composer ready; Chat settings stays one click away in the
      // top bar (QC panel 2, D1: Start opened it over the new chat, then the help on close). Classic keeps upstream.
      if (!overhaulLayoutActive) {
        handleOpenSettingsPanel();
        return;
      }
      // Desktop only: on touch, focusing would pop the keyboard up over the greeting.
      if (overhaulTouch) return;
      let tries = 0;
      const focusComposer = () => {
        const composer = Array.from(
          document.querySelectorAll<HTMLTextAreaElement>("[data-chat-mode] textarea.mari-chat-input-textarea"),
        ).find((el) => el.getClientRects().length > 0 && !el.disabled);
        if (composer) composer.focus({ preventScroll: true });
        else if (++tries < 10) window.setTimeout(focusComposer, 120);
      };
      window.setTimeout(focusComposer, 60);
    },
    [activeChatId, handleOpenSettingsPanel, overhaulLayoutActive, overhaulTouch, queryClient, setWizardOpen],
  );
  // A draft opened again (after a reload, or from its tab) goes straight back to its setup, once per visit.
  const chatIsDraft = chat?.mode !== "game" && (isUnfinishedSetup(chat) || isSetupKeptForLater(chat));
  const draftWizardShownFor = useRef<string | null>(null);
  useEffect(() => {
    // Leaving the draft ends its visit, so coming back from its tab, its row or the toast's Open shows the setup
    // again (QC panel 3, S2).
    if (draftWizardShownFor.current && draftWizardShownFor.current !== activeChatId) draftWizardShownFor.current = null;
    if (!chat?.id || !chatIsDraft || chat.id !== activeChatId) return;
    if (draftWizardShownFor.current === chat.id) return;
    draftWizardShownFor.current = chat.id;
    if (!wizardOpen) setWizardOpen(true);
  }, [activeChatId, chat?.id, chatIsDraft, setWizardOpen, wizardOpen]);

  // Auto-open settings drawer for newly created chats
  const shouldOpenSettings = useChatStore((s) => s.shouldOpenSettings);
  const shouldOpenWizard = useChatStore((s) => s.shouldOpenWizard);
  useEffect(() => {
    if (shouldOpenSettings && activeChatId) {
      if (shouldOpenWizard) {
        setWizardOpen(true);
        useChatStore.getState().setShouldOpenWizard(false);
      } else {
        handleOpenSettingsPanel();
      }
      useChatStore.getState().setShouldOpenSettings(false);
    }
  }, [shouldOpenSettings, shouldOpenWizard, activeChatId, handleOpenSettingsPanel, setWizardOpen]);

  // Auto-scroll on new messages / streaming (but not on "load more")
  // Only scroll if user is already near the bottom (within 150px).
  // During streaming, if the user scrolls (wheel, touch, or upward scroll),
  // stop auto-scrolling until they manually scroll back to the bottom.
  const isNearBottomRef = useRef(true);
  const userScrolledAwayRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const userScrolledAtRef = useRef(0);
  const forcedBottomScrollRef = useRef<{ requestedAt: number; behavior: ScrollBehavior } | null>(null);
  const openedAtBottomChatIdRef = useRef<string | null>(null);
  const gotoRequest = useChatStore((s) => s.gotoRequest);
  const streamScrollFrameRef = useRef(0);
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
      // Streaming already animates the text every frame. Starting a new smooth
      // scroll for every character queues competing animations and makes both
      // the typewriter and bottom-follow motion stutter.
      scrollToMessagesBottom("auto");
    });
  }, [scrollToMessagesBottom]);
  useEffect(
    () => () => {
      if (streamScrollFrameRef.current) cancelAnimationFrame(streamScrollFrameRef.current);
    },
    [],
  );
  const scheduleScrollToMessagesBottom = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      scrollToMessagesBottom(behavior);
      requestAnimationFrame(() => {
        scrollToMessagesBottom(behavior);
        requestAnimationFrame(() => scrollToMessagesBottom(behavior));
      });
    },
    [scrollToMessagesBottom],
  );
  useKeepLatestChatMessageVisible(scrollRef, scrollToMessagesBottom);
  const followOpeningScroll = useChatOpeningScroll(
    isRoleplay && gotoRequest?.chatId !== activeChatId ? activeChatId : null,
    scrollRef,
    scrollToMessagesBottom,
  );
  useEffect(() => {
    openedAtBottomChatIdRef.current = null;
  }, [activeChatId]);
  useEffect(() => {
    const handleScrollRequest = (event: Event) => {
      const detail = (event as CustomEvent<ChatScrollToBottomDetail>).detail;
      if (!detail?.chatId || detail.chatId !== activeChatId) return;

      const behavior = detail.behavior ?? "auto";
      forcedBottomScrollRef.current = { requestedAt: Date.now(), behavior };
      userScrolledAwayRef.current = false;
      isNearBottomRef.current = true;
      scheduleScrollToMessagesBottom(behavior);
    };

    window.addEventListener(CHAT_SCROLL_TO_BOTTOM_EVENT, handleScrollRequest);
    return () => window.removeEventListener(CHAT_SCROLL_TO_BOTTOM_EVENT, handleScrollRequest);
  }, [activeChatId, scheduleScrollToMessagesBottom]);

  useEffect(() => {
    if (!activeChatId || !isRoleplay || isFetchingNextPage || isLoadingMoreRef.current) return;
    if (openedAtBottomChatIdRef.current === activeChatId) return;
    if (!messages || (isLoading && loadedMessageCount === 0) || gotoRequest?.chatId === activeChatId) return;

    let frame = 0;
    const scrollWhenSurfaceIsReady = () => {
      if (frame) cancelAnimationFrame(frame);
      if (hasActiveTextSelection()) return;
      if (!scrollRef.current && !messagesEndRef.current) {
        frame = requestAnimationFrame(scrollWhenSurfaceIsReady);
        return;
      }

      document.removeEventListener("selectionchange", scrollWhenSurfaceIsReady);
      openedAtBottomChatIdRef.current = activeChatId;
      userScrolledAwayRef.current = false;
      isNearBottomRef.current = true;
      followOpeningScroll();
    };

    document.addEventListener("selectionchange", scrollWhenSurfaceIsReady);
    scrollWhenSurfaceIsReady();
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("selectionchange", scrollWhenSurfaceIsReady);
    };
  }, [
    activeChatId,
    isRoleplay,
    isFetchingNextPage,
    isLoading,
    loadedMessageCount,
    messages,
    gotoRequest,
    followOpeningScroll,
  ]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
      const nearBottom = distFromBottom < 150;

      // Detect intentional upward scroll during streaming
      if (isStreaming && el.scrollTop < lastScrollTopRef.current - 10) {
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

    // Wheel / touch: immediately disengage auto-scroll during streaming
    // so the user can read without being dragged to the bottom.
    const onUserScroll = () => {
      if (isStreaming) {
        userScrolledAwayRef.current = true;
        userScrolledAtRef.current = Date.now();
      }
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("wheel", onUserScroll, { passive: true });
    el.addEventListener("touchmove", onUserScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("wheel", onUserScroll);
      el.removeEventListener("touchmove", onUserScroll);
    };
  }, [isStreaming]);

  // Reset scroll-away flag when streaming ends
  useEffect(() => {
    if (!isStreaming) userScrolledAwayRef.current = false;
  }, [isStreaming]);

  // TTS autoplay — start on finalized assistant text, with stream-end recovery for older/missed events.
  const { data: ttsConfig } = useTTSConfig();
  const ttsConfigRef = useRef(ttsConfig);
  ttsConfigRef.current = ttsConfig;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const chatModeRef = useRef(chatMode);
  chatModeRef.current = chatMode;
  const prevIsStreamingRef = useRef(false);
  const ttsGenerationRef = useRef<TTSGenerationSnapshot | null>(null);
  const startedTTSAutoplayRevisionsRef = useRef(new Set<string>());
  const ttsAutoplayTailRef = useRef<Promise<void>>(Promise.resolve());
  const ttsAutoplayEpochRef = useRef(0);
  const personaTTSControllersRef = useRef(new Set<AbortController>());
  useEffect(() => {
    const controllers = personaTTSControllersRef.current;
    return () => {
      ttsAutoplayEpochRef.current += 1;
      for (const controller of controllers) controller.abort();
      controllers.clear();
      ttsAutoplayTailRef.current = Promise.resolve();
    };
  }, [activeChatId, chatMode, ttsConfig]);
  useEffect(() => {
    const handleGenerationError = (event: Event) => {
      const chatId = (event as CustomEvent<{ chatId?: string }>).detail?.chatId;
      const generation = ttsGenerationRef.current;
      if (chatId && generation?.chatId === chatId) generation.failed = true;
    };
    window.addEventListener("marinara:generation-error", handleGenerationError);
    return () => window.removeEventListener("marinara:generation-error", handleGenerationError);
  }, []);
  const resolvePresetVariables = usePresetVariablesResolver();
  const runTTSAutoplayMessage = useCallback(
    async (
      lastMsg: TTSAutoplayMessage,
      targetChatId: string,
      generationAtStart: TTSGenerationSnapshot | null,
      queuedController: AbortController | undefined,
      earlierMessages: readonly TTSAutoplayMessage[] = [],
      signal?: AbortSignal,
    ) => {
      if (signal?.aborted || useChatStore.getState().activeChatId !== targetChatId) return;

      const cfg = ttsConfigRef.current;
      if (!cfg?.enabled) return;

      const userMessage = lastMsg.role === "user";
      const mode = chatModeRef.current;
      const shouldAutoplay =
        mode === "roleplay" ? cfg.autoplayRP : mode === "game" ? userMessage && cfg.autoplayGame : cfg.autoplayConvo;
      if (!shouldAutoplay) return;
      if (userMessage && !getTTSPersonaVoice(cfg, resolveTTSMessagePersona(lastMsg, personaInfo))) return;

      const targetRevision = getTTSAutoplayRevision(lastMsg);
      if (!targetRevision) return;
      const revisionKey = `${targetChatId}\n${targetRevision}`;
      if (startedTTSAutoplayRevisionsRef.current.has(revisionKey)) return;
      startedTTSAutoplayRevisionsRef.current.add(revisionKey);
      while (startedTTSAutoplayRevisionsRef.current.size > 50) {
        const oldest = startedTTSAutoplayRevisionsRef.current.values().next().value;
        if (typeof oldest !== "string") break;
        startedTTSAutoplayRevisionsRef.current.delete(oldest);
      }

      // Avatars hold their talking and moods for the voice until this reading ends, however it ends.
      const readingId = nextTTSAutoplayReadingId();
      const announceVoice = (pending: boolean) =>
        !userMessage &&
        window.dispatchEvent(
          new CustomEvent<TTSAutoplayVoiceDetail>(TTS_AUTOPLAY_VOICE_EVENT, {
            detail: { chatId: targetChatId, messageId: lastMsg.id, readingId, pending },
          }),
        );
      announceVoice(true);
      try {
        const visualNovel =
          mode === "roleplay" &&
          (chatMeta.roleplayDisplayStyle ?? useUIStore.getState().roleplayDisplayStyle) === "visual-novel";
        const chatMetadata = (chat as unknown as { metadata?: unknown } | null)?.metadata;
        const chatVariables = readChatVariables(chatMetadata);
        const requestsFor = async (message: TTSAutoplayMessage) => {
          // Read the message as the chat shows it: {{user}}, {{char}} and the other macros resolved.
          const text = resolveSpokenMessageMacros(message, {
            mode,
            characters: characterMap,
            chatCharacterIds: chatCharIds,
            persona: personaInfo,
            chatMetadata,
            chatVariables,
            presetVariables: resolvePresetVariables(`${message.id}:${message.activeSwipeIndex ?? 0}`),
          });
          const persona = resolveTTSMessagePersona(message, personaInfo);
          const ownUserMessage = message.role === "user";
          const authorId = messageSpeakerId(message);
          const messageAuthor = authorId ? characterMap.get(authorId)?.name : undefined;
          const fallbackSpeaker = ownUserMessage
            ? persona?.name || "User"
            : isNarratorMessage(message)
              ? NARRATOR_SPEAKER_NAME
              : messageAuthor;
          const fallbackId = ownUserMessage ? persona?.id : authorId;
          // The Speak button (ChatMessage) builds them the same way, so it replays these clips from the cache.
          const { requests } = await buildMessageTTSVoiceRequests({
            text,
            config: cfg,
            fallbackSpeaker,
            fallbackCharacterId: fallbackId,
            resolveCharacterIdForSpeaker: (speaker) => findTTSCharacterIdBySpeakerName(speaker, characterMap, persona),
            persona,
            isAmbiguousSpeaker: (speaker) => isTTSSpeakerAmbiguous(speaker, characterMap, persona),
            whispers: mode === "roleplay" ? roleplayPersonaWhispers(text, message, personaInfo?.id) : [],
            speakers:
              mode === "roleplay" && !ownUserMessage
                ? {
                    chatName: getChatDisplayName(chat),
                    characters: characterNames,
                    user: personaInfo?.name,
                    messageAuthor,
                    debugMode: useUIStore.getState().debugMode,
                  }
                : null,
          });
          // A line a sound cue falls inside is cut there, so the sound plays at its place (#10011).
          const lines = placeRoleplaySoundCues(
            visualNovel ? withRoleplayTTSParagraphs(requests, text, cfg) : requests,
            text,
            roleplaySoundCuePlaces(text, message.extra),
          ).lines;
          return { requests: lines, text };
        };
        const readingCancelled = async (queued: TTSAutoplayMessage[]) => {
          const groupReply = !userMessage && mode === "conversation" && chatCharIds.length > 1;
          // A page-size reset or a trim can evict a queued reply. Confirm only missing parts,
          // then check live edits, pending deletes and replacement state again before playback.
          const confirmed = groupReply ? await fetchUncachedMessages(queryClient, targetChatId, queued, signal) : [];
          if (!confirmed) return true;
          const state = useChatStore.getState();
          if (signal?.aborted || cfg !== ttsConfigRef.current || state.activeChatId !== targetChatId) return true;
          if (groupReply) {
            // Each group member starts a new generation. Only a swipe or continuation of this very
            // reply supersedes it. The query cache can already contain a delete or edit before React renders it.
            const controller = state.abortControllers.get(targetChatId);
            const replacing =
              controller && controller !== queuedController ? generationTargetMessageId(controller) : undefined;
            const cached = queryClient.getQueryData<InfiniteData<MessageWithSwipes[]>>(chatKeys.messages(targetChatId));
            return !isCurrentGroupTTSReply(
              queued,
              [...(cached?.pages ?? []), confirmed],
              replacing,
              getHiddenMessageIds(queryClient, targetChatId),
            );
          }
          const currentGeneration = ttsGenerationRef.current;
          const currentMessage = findLatestTTSAutoplayMessage(messagesRef.current ?? []);
          return (
            (!userMessage && currentGeneration !== null && currentGeneration !== generationAtStart) ||
            (currentMessage?.id === lastMsg.id && getTTSAutoplayRevision(currentMessage) !== targetRevision)
          );
        };
        // A reply split at scene breaks (#7481) is read part by part, in order, as one sequence. Its parts are
        // prepared at once so playback doesn't wait one round trip per part.
        const parts = await Promise.all(
          [...earlierMessages, lastMsg].map(async (message) => ({ message, ...(await requestsFor(message)) })),
        );

        if (await readingCancelled(parts.map(({ message }) => message))) return;
        const chunks = parts.flatMap(({ message, requests }) =>
          requests.map((_request, index) => ({ messageId: message.id, requests, index })),
        );
        if (chunks.length === 0) return;

        await ttsService.speakSequence(
          parts.flatMap(({ message, requests }) =>
            applyActiveTTSTakes(withTTSVoiceRequestCacheKeys(requests, cfg, message.id)),
          ),
          lastMsg.id,
          {
            chatId: targetChatId,
            signal,
            progressive: cfg.progressivePlayback,
            volume: ttsLineVolume / 100,
            onChunkStart: (_request, index) => {
              const chunk = chunks[index];
              if (chunk) notifyRoleplayTTSParagraph(targetChatId, chunk.messageId, chunk.requests, chunk.index);
            },
            soundCues: () => {
              let firstIndex = 0;
              return parts.flatMap(({ message, requests, text }) => {
                const cues = roleplayTTSSoundCues({
                  message,
                  text,
                  requests,
                  firstIndex,
                  play: (path) => audioManager.playSfx(path),
                });
                firstIndex += requests.length;
                return cues;
              });
            },
          },
        );
      } finally {
        announceVoice(false);
      }
    },
    [
      characterMap,
      characterNames,
      chat,
      chatCharIds,
      chatMeta.roleplayDisplayStyle,
      personaInfo,
      queryClient,
      resolvePresetVariables,
      ttsLineVolume,
    ],
  );
  const speakTTSAutoplayMessage = useCallback(
    (
      message: TTSAutoplayMessage,
      chatId: string,
      generation: TTSGenerationSnapshot | null,
      earlierMessages: readonly TTSAutoplayMessage[] = [],
    ) => {
      const epoch = ttsAutoplayEpochRef.current;
      const queuedController = useChatStore.getState().abortControllers.get(chatId);
      const cfg = ttsConfigRef.current;
      const userMessage = message.role === "user";
      const mode = chatModeRef.current;
      if (
        useChatStore.getState().activeChatId !== chatId ||
        (userMessage &&
          (!isTTSUserMessageReady(message, mode) ||
            !cfg?.enabled ||
            !(mode === "game" ? cfg.autoplayGame : mode === "roleplay" ? cfg.autoplayRP : cfg.autoplayConvo) ||
            !getTTSPersonaVoice(cfg, resolveTTSMessagePersona(message, personaInfo))))
      )
        return Promise.resolve();
      const controller = userMessage ? new AbortController() : null;
      // Auto-play reads this reply, so it holds the reply's sound cues to play each at its place (#10011).
      const releaseSounds =
        !userMessage && mode === "roleplay" && cfg?.enabled && cfg.autoplayRP
          ? holdRoleplaySounds([...earlierMessages, message].map(({ id }) => id))
          : null;
      const readingId = controller ? nextTTSAutoplayReadingId() : "";
      let finished = false;
      const finish = () => {
        if (!controller || finished) return;
        finished = true;
        personaTTSControllersRef.current.delete(controller);
        window.dispatchEvent(
          new CustomEvent<TTSAutoplayVoiceDetail>(TTS_AUTOPLAY_VOICE_EVENT, {
            detail: { chatId, messageId: message.id, readingId, pending: false },
          }),
        );
      };
      if (controller) {
        personaTTSControllersRef.current.add(controller);
        controller.signal.addEventListener("abort", finish, { once: true });
        window.dispatchEvent(
          new CustomEvent<TTSAutoplayVoiceDetail>(TTS_AUTOPLAY_VOICE_EVENT, {
            detail: { chatId, messageId: message.id, readingId, pending: true },
          }),
        );
      }
      const queued = ttsAutoplayTailRef.current.then(async () => {
        try {
          if (epoch !== ttsAutoplayEpochRef.current || controller?.signal.aborted) return;
          await runTTSAutoplayMessage(
            message,
            chatId,
            generation,
            queuedController,
            earlierMessages,
            controller?.signal,
          );
        } finally {
          finish();
          releaseSounds?.();
        }
      });
      ttsAutoplayTailRef.current = queued.catch((error) => console.warn("[TTS] Autoplay failed.", error));
      return ttsAutoplayTailRef.current;
    },
    [personaInfo, runTTSAutoplayMessage],
  );
  useEffect(() => {
    const handleMessageReady = (event: Event) => {
      const detail = (event as CustomEvent<TTSAutoplayMessageReadyDetail>).detail;
      if (!detail || detail.chatId !== activeChatId) return;
      void speakTTSAutoplayMessage(detail.message, detail.chatId, ttsGenerationRef.current, detail.earlierMessages);
    };
    window.addEventListener(TTS_AUTOPLAY_MESSAGE_READY_EVENT, handleMessageReady);
    return () => window.removeEventListener(TTS_AUTOPLAY_MESSAGE_READY_EVENT, handleMessageReady);
  }, [activeChatId, speakTTSAutoplayMessage]);
  useEffect(() => {
    const wasStreaming = prevIsStreamingRef.current;
    prevIsStreamingRef.current = isStreaming;
    if (!wasStreaming && isStreaming) {
      const msgs = messagesRef.current ?? [];
      ttsGenerationRef.current = activeChatId
        ? {
            chatId: activeChatId,
            beforeRevision: getTTSAutoplayRevision(findLatestTTSAutoplayMessage(msgs)),
            failed: false,
          }
        : null;
      return;
    }
    if (!wasStreaming || isStreaming) return; // only fire on true → false transition

    const generation = ttsGenerationRef.current;
    ttsGenerationRef.current = null;
    if (!activeChatId || generation?.chatId !== activeChatId) return;

    const msgs = messagesRef.current ?? [];
    const lastMsg = findLatestTTSAutoplayMessage(msgs);
    if (
      !lastMsg ||
      !shouldAutoplayGeneratedTTS({
        beforeRevision: generation.beforeRevision,
        message: lastMsg,
        generationFailed: generation.failed,
      })
    )
      return;
    void speakTTSAutoplayMessage(lastMsg, activeChatId, generation, findSplitReplyEarlierParts(msgs, lastMsg));
  }, [activeChatId, isStreaming, speakTTSAutoplayMessage]);

  const newestMsgId = msgData?.pages[0]?.[msgData.pages[0].length - 1]?.id;
  const newestMsgSwipeIndex = msgData?.pages[0]?.[msgData.pages[0].length - 1]?.activeSwipeIndex;
  const isOptimistic = newestMsgId?.startsWith("__optimistic_");
  useEffect(() => {
    if (isLoadingMoreRef.current) return;
    const forcedBottomScroll = forcedBottomScrollRef.current;
    const hasFreshForcedBottomScroll = !!forcedBottomScroll && Date.now() - forcedBottomScroll.requestedAt < 5000;
    if (forcedBottomScroll && !hasFreshForcedBottomScroll) {
      forcedBottomScrollRef.current = null;
    }

    // Always scroll when the user just sent a message (optimistic msg)
    if (isOptimistic || hasFreshForcedBottomScroll) {
      const behavior = forcedBottomScroll?.behavior ?? "auto";
      forcedBottomScrollRef.current = null;
      userScrolledAwayRef.current = false;
      isNearBottomRef.current = true;
      scheduleScrollToMessagesBottom(behavior);
      return;
    }
    if (isNearBottomRef.current && !userScrolledAwayRef.current) {
      scheduleScrollToMessagesBottom("smooth");
    }
  }, [isOptimistic, isStreaming, newestMsgId, newestMsgSwipeIndex, scheduleScrollToMessagesBottom]);

  // Auto-scroll on streamBuffer changes without causing ChatArea re-render.
  // Uses a store subscription so the hot per-token updates bypass React.
  useEffect(() => {
    let prev = useChatStore.getState().streamBuffer;
    const unsub = useChatStore.subscribe((state) => {
      if (state.streamBuffer !== prev) {
        prev = state.streamBuffer;
        scheduleStreamScrollToBottom();
      }
    });
    return unsub;
  }, [scheduleStreamScrollToBottom]);

  // The stream-buffer subscription runs before React necessarily commits the
  // corresponding text. Observe the rendered transcript as well so long
  // typewriter rewrites follow the actual growing DOM instead of scrolling to
  // the previous frame's height. The normal near-bottom/user-scroll guards in
  // scheduleStreamScrollToBottom still let readers disengage auto-follow.
  useEffect(() => {
    const el = scrollRef.current;
    if (!isStreaming || !el || typeof MutationObserver === "undefined") return;

    const observer = new MutationObserver(() => scheduleStreamScrollToBottom());
    observer.observe(el, { childList: true, characterData: true, subtree: true });
    return () => observer.disconnect();
  }, [isStreaming, scheduleStreamScrollToBottom]);

  // Preserve scroll position when older messages are prepended
  const pageCount = msgData?.pages.length ?? 0;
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
    if (!hasNextPage || isFetchingNextPage) return;
    if (scrollRef.current) {
      loadMorePlaceRef.current = markTranscriptPlace(scrollRef.current);
      isLoadingMoreRef.current = true;
    }
    fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  // Home on the first loaded message (the key handler above): load one older page, then focus its first message.
  const focusFirstAfterLoadRef = useRef<HTMLElement | null>(null);
  loadEarlierRef.current =
    hasNextPage && !isFetchingNextPage
      ? (scroller: HTMLElement) => {
          focusFirstAfterLoadRef.current = scroller;
          handleLoadMore();
        }
      : null;
  useEffect(() => {
    const scroller = focusFirstAfterLoadRef.current;
    if (!scroller || isFetchingNextPage) return;
    focusFirstAfterLoadRef.current = null;
    const frame = requestAnimationFrame(() => focusFirstMessage(scroller));
    return () => cancelAnimationFrame(frame);
  }, [pageCount, isFetchingNextPage]);

  // ── /goto command: paginate older pages until target message is loaded, then scroll to it
  useEffect(() => {
    if (!gotoRequest || gotoRequest.chatId !== activeChatId) return;
    // A run that still sees an already handled (cleared) request must not repeat it. React's development
    // double-run of a fresh mount does this: the chat area remounts after a chat switch with the request pending.
    if (useChatStore.getState().gotoRequest?.token !== gotoRequest.token) return;
    // A message jump may switch chats while this surface still has the prior
    // chat detail cached. Wait until the selected chat's own detail is loaded
    // before choosing the game-specific behavior.
    if (!chatDetailFetched || !chat || chat.id !== activeChatId) return;
    if (chat.mode === "game") {
      // The Game surface shows one narration beat at a time and has no
      // per-message anchors, so paging the whole history in would only end in
      // a silent no-op. Open the game and say where earlier turns live.
      toast.info(localizeUi("chatInsights.gotoUnavailableInGame"));
      useChatStore.getState().clearGotoRequest();
      return;
    }
    if (!messages) return;

    const targetNumber = gotoRequest.messageNumber;
    if (totalMessageCount > 0 && targetNumber > totalMessageCount) {
      toast.error(
        localizeUi("ui.chat.chatarea.messageDoesNotExist", {
          number: targetNumber,
          count: totalMessageCount,
        }),
      );
      useChatStore.getState().clearGotoRequest();
      return;
    }

    const targetIndex = targetNumber - 1; // 0-based global index
    if (targetIndex >= messageOffset) {
      const targetId = messageIdByOrderIndex.get(targetIndex);
      if (!targetId) {
        useChatStore.getState().clearGotoRequest();
        return;
      }
      // The target message is in the loaded page, but the transcript only mounts a render window of
      // it, and the surface's own effect still needs a commit to widen that window to the target.
      // Right after switching chats the node can take most of a second to mount, so retry on a
      // wall-clock budget rather than a number of frames. Both this door and the Search All Chats
      // modal use it: they share `gotoRequest`.
      let cancelled = false;
      let rafId = 0;
      const deadline = Date.now() + 3000;
      const tryScroll = () => {
        if (cancelled) return;
        const el = document.querySelector(`[data-message-id="${CSS.escape(targetId)}"]`);
        if (el instanceof HTMLElement) {
          openedAtBottomChatIdRef.current = activeChatId;
          announceChatMessageJump(activeChatId);
          el.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
          // Marks where the jump landed, once (QC panel 6, p5-05: nothing showed which message was meant).
          highlightJumpTarget(el, scrollingAncestorOf(el));
          userScrolledAwayRef.current = true; // suppress auto-scroll-to-bottom hijacking the jump
          useChatStore.getState().clearGotoRequest();
          return;
        }
        if (Date.now() >= deadline) {
          useChatStore.getState().clearGotoRequest();
          return;
        }
        rafId = requestAnimationFrame(tryScroll);
      };
      rafId = requestAnimationFrame(tryScroll);
      return () => {
        cancelled = true;
        cancelAnimationFrame(rafId);
      };
    }

    // Target is older than the loaded window — fetch the next (older) page.
    if (hasNextPage && !isFetchingNextPage) {
      // Only engage the roleplay-surface scroll-preservation handshake when that
      // surface is actually mounted; otherwise the flag would be set forever.
      if (scrollRef.current) {
        loadMorePlaceRef.current = markTranscriptPlace(scrollRef.current);
        isLoadingMoreRef.current = true;
      }
      // Everything back to the target (and a few above it) in one request, not a page at a time: 20 per page took
      // about 14 s to reach message 4 of 260, and the chat sat at its newest message meanwhile (QC panel 6, p5-05).
      loadOlderMessagesTo(activeChatId, messageOffset - targetIndex + 5);
      fetchNextPage();
    } else if (!hasNextPage) {
      // Nothing more to load but we still didn't reach the target — give up.
      useChatStore.getState().clearGotoRequest();
    }
  }, [
    gotoRequest,
    activeChatId,
    messages,
    messageOffset,
    messageIdByOrderIndex,
    totalMessageCount,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    localizeUi,
    chat,
    chatDetailFetched,
  ]);

  // Restoring persisted active chat
  if (activeChatId && !chat) {
    return <ChatOpeningState error={chatError} onRetry={refetchChatDetail} onBack={() => setActiveChatId(null)} />;
  }

  if (!activeChatId) {
    return (
      <>
        <HomeCreditsModal open={creditsOpen} onClose={() => setCreditsOpen(false)} />
        <HomeBrowserHub pageActive={isPageActive} onOpenCredits={() => setCreditsOpen(true)} />
        {pendingNewChatMode && (
          <NewChatConnectionGate
            mode={pendingNewChatMode}
            onClose={() => useChatStore.getState().setPendingNewChatMode(null)}
          />
        )}
      </>
    );
  }

  // Helper: is this message grouped with the previous one?
  const isGrouped = (i: number) => {
    if (i === 0 || !messages) return false;
    const prev = messages[i - 1];
    const curr = messages[i];
    if (startsNewAssistantBubble(curr)) return false;
    if (prev.role !== curr.role || prev.characterId !== curr.characterId) return false;
    // A message written long after the one before it gets its own name and time: grouped with a turn from last week
    // it showed no header at all, so there was no telling when it was written (QC panel 2, p5-02).
    const gap = Date.parse(curr.createdAt) - Date.parse(prev.createdAt);
    if (Number.isFinite(gap) && gap > GROUP_BREAK_GAP_MS) return false;
    // A Merged reply is saved under the first character, whose own next message starts a new group.
    if (
      showsAsNarrator(prev, groupChatMode, chatCharIds.length) !==
      showsAsNarrator(curr, groupChatMode, chatCharIds.length)
    )
      return false;
    // Break grouping when persona changes between consecutive user messages
    if (prev.role === "user" && curr.role === "user") {
      const prevExtra = typeof prev.extra === "string" ? JSON.parse(prev.extra) : (prev.extra ?? {});
      const currExtra = typeof curr.extra === "string" ? JSON.parse(curr.extra) : (curr.extra ?? {});
      const prevId = prevExtra.personaSnapshot?.personaId;
      const currId = currExtra.personaSnapshot?.personaId;
      if (prevId && currId && prevId !== currId) return false;
    }
    return true;
  };

  // Unified layout — mode-aware rendering
  const msgPayload = (messages ?? []).map((m) => ({ role: m.role, characterId: m.characterId, content: m.content }));
  const connectedChatName = chat?.connectedChatId ? getConnectedChatDisplayName(connectedChat) : undefined;
  const activeSceneMeta = parseChatMetadata(activeSceneChat?.metadata);
  const hasActiveLinkedScene = activeSceneChat && activeSceneMeta.sceneStatus === "active";
  const isSceneChat =
    chatMeta.sceneStatus === "active" || Boolean(chatMeta.sceneOriginChatId) || Boolean(chatMeta.scenePackageOrigin);
  const conversationSceneInfo =
    chatMeta.activeSceneChatId && hasActiveLinkedScene
      ? {
          variant: "origin" as const,
          sceneChatId: chatMeta.activeSceneChatId,
          sceneChatName: getChatDisplayName(activeSceneChat),
          repliesAllowed: activeSceneMeta.sceneOriginRepliesAllowed === true,
        }
      : chatMeta.sceneStatus === "active"
        ? {
            variant: "scene" as const,
            sceneChatId: activeChatId,
            originChatId: chatMeta.sceneOriginChatId,
            packageOrigin: chatMeta.scenePackageOrigin,
            description: chatMeta.sceneDescription,
          }
        : undefined;
  const surfaceFallback = <div className="flex flex-1 overflow-hidden" />;
  const scheduleModal = scheduleModalCharacterId ? (
    <Suspense fallback={null}>
      <CharacterScheduleEditorModal
        open
        chatId={activeChatId}
        characterId={scheduleModalCharacterId}
        characterName={
          characterMap.get(scheduleModalCharacterId)?.name ?? localizeUi("ui.chat.chatarea.characterFallback")
        }
        characterAvatarUrl={characterMap.get(scheduleModalCharacterId)?.avatarUrl ?? null}
        characterAvatarCrop={characterMap.get(scheduleModalCharacterId)?.avatarCrop ?? null}
        schedule={(chatMeta.characterSchedules as Record<string, WeekSchedule> | undefined)?.[scheduleModalCharacterId]}
        initialDay={scheduleModalInitialDay}
        onClose={handleCloseScheduleEditor}
        canOpenCharacter={(id) => chatCharIds.includes(id)}
        onOpenCharacter={(id) => {
          setScheduleModalInitialDay(null);
          setScheduleModalCharacterId(id);
        }}
        onSave={handleSaveCharacterSchedule}
      />
    </Suspense>
  ) : null;
  const resourceDropOverlay = chat ? <ChatResourceDropOverlay chat={chat} /> : null;
  const chatWindowIntro = (
    <ChatWindowWelcomeModal
      presentationAllowed={
        chatWindowIntroAllowed &&
        // One help item at a time: the mode's help first, this tip only after a reply has landed here, so it
        // never opens over the greeting or while the first message is being typed (NB-11, PH-7, AU-20).
        replyLandedChatId === activeChatId &&
        !isTextStreaming &&
        !chatCovered &&
        !introSlotTaken &&
        chat?.id === activeChatId &&
        !isLoading &&
        !wizardOpen &&
        !shouldOpenWizard &&
        !pendingNewChatMode &&
        !peekPromptData &&
        !deleteDialogMessageId &&
        !scheduleModalCharacterId &&
        !agentInjectionReview &&
        !illustratorPromptReview &&
        conversationSelfieReviewItems.length === 0 &&
        roleplayVideoReviewItems.length === 0 &&
        (chatMode !== "game" ||
          (!gameSetupActive && Boolean(chatMeta.gameId) && chatMeta.gameSessionStatus !== "setup"))
      }
      onOpenChange={handleChatWindowIntroOpenChange}
    />
  );
  const chatHelpOverlay = chat && chatHelpMode ? <ChatHelpOverlay mode={chatHelpMode} activeChatId={chat.id} /> : null;
  const holdTip =
    chat && overhaulTouch && chatMode !== "game" ? (
      <HoldMessageTip armed={replyLandedChatId === chat.id} mode={chatMode} />
    ) : null;

  // Game mode — RPG surface with GM narration, map, party chat
  if (chatMode === "game") {
    if (!chat) return surfaceFallback;

    return (
      <Suspense fallback={surfaceFallback}>
        <>
          {cardCssInjector}
          {scheduleModal}
          {resourceDropOverlay}
          <GameSurface
            activeChatId={activeChatId}
            chat={chat!}
            chatMeta={chatMeta}
            messages={messages ?? []}
            isStreaming={isStreaming}
            isMessagesLoading={isLoading}
            characterMap={characterMap}
            characters={gameCharacters}
            personaInfo={personaInfo}
            chatBackground={chatBackground}
            connectedChatName={connectedChatName}
            onCloseSettings={handleCloseSettingsPanel}
            onSwitchChat={chat.connectedChatId ? () => setActiveChatId(chat.connectedChatId!) : undefined}
            onDeleteMessage={handleDelete}
            onPeekPrompt={handlePeekPrompt}
            multiSelectMode={multiSelectMode}
            selectedMessageIds={selectedMessageIds}
            avatarStage={gameAvatarStage}
          />

          <ChatCommonOverlays
            chat={chat}
            settingsOpen={settingsOpen}
            settingsAnchor={settingsAnchor}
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
              onToggleSpriteArrange: () => setSpriteArrangeMode((prev) => !prev),
              onResetSpritePlacements: handleResetSpritePlacements,
              onSpriteSideChange: handleSetSpritePosition,
              spriteVisualSettings: effectiveSpriteVisualSettings,
              onSpriteVisualSettingsChange: patchLocalSpriteVisualSettings,
              avatarLayout,
            }}
            onCloseSettings={handleCloseSettingsPanel}
            onOpenScheduleEditor={handleOpenScheduleEditor}
            onWizardFinish={handleWizardFinish}
            onClosePeekPrompt={() => setPeekPromptData(null)}
            onDeleteConfirm={handleDeleteConfirm}
            onDeleteSwipe={handleDeleteSwipe}
            onDeleteOtherSwipes={handleDeleteOtherSwipes}
            onDeleteMore={handleDeleteMore}
            onCloseDeleteDialog={() => setDeleteDialogMessageId(null)}
            onBulkDelete={exportSelection ? undefined : handleBulkDelete}
            onExportSelected={exportSelection ? () => void handleExportSelection() : undefined}
            multiSelectHint={exportSelection ? localizeUi("chat.rangeExport.hint") : undefined}
            onCancelMultiSelect={handleCancelMultiSelect}
            onUnselectAllMessages={handleUnselectAllMessages}
            onSelectAllAboveSelection={handleSelectAllAboveSelection}
            onSelectAllBelowSelection={handleSelectAllBelowSelection}
          />
          {chatHelpOverlay}
          {holdTip}
          {chatWindowIntro}
        </>
      </Suspense>
    );
  }

  // Conversation mode — Discord-style layout
  if (chatMode === "conversation") {
    return (
      <>
        {cardCssInjector}
        {scheduleModal}
        {resourceDropOverlay}
        <Suspense fallback={surfaceFallback}>
          <ChatContextQuickPickersProvider chat={chat} chatMode={chatMode} chatCharIds={chatCharIds}>
            <ChatPictureSizeControl
              chatId={activeChatId}
              chatSize={chatMeta.pictureSize}
              messages={messages}
              selecting={multiSelectMode}
            >
              <ChatConversationSurface
                activeChatId={activeChatId}
                chat={chat}
                messages={messages}
                isLoading={isLoading}
                hasNextPage={!!hasNextPage}
                isFetchingNextPage={isFetchingNextPage}
                isFetchNextPageError={isFetchNextPageError}
                fetchNextPage={fetchNextPage}
                pageCount={pageCount}
                totalMessageCount={totalMessageCount}
                characterMap={characterMap}
                characterNames={characterNames}
                personaInfo={personaInfo}
                chatMeta={chatMeta}
                chatCharIds={chatCharIds}
                connectedChatName={connectedChatName}
                sceneInfo={conversationSceneInfo}
                settingsOpen={settingsOpen}
                settingsAnchor={settingsAnchor}
                settingsInitialSection={settingsInitialSection}
                wizardOpen={wizardOpen}
                peekPromptData={peekPromptData}
                deleteDialogMessageId={deleteDialogMessageId}
                deleteDialogCanDeleteSwipe={deleteDialogCanDeleteSwipe}
                deleteDialogCanDeleteOtherSwipes={deleteDialogCanDeleteOtherSwipes}
                deleteDialogActiveSwipeIndex={deleteDialogActiveSwipeIndex}
                deleteDialogSwipeCount={deleteDialogSwipeCount}
                multiSelectMode={multiSelectMode}
                selectedMessageIds={selectedMessageIds}
                spriteArrangeMode={spriteArrangeMode}
                onDelete={handleDelete}
                onRegenerate={handleRegenerate}
                onEdit={handleEdit}
                failedReplyMessageId={failedReplyMessageId}
                failedReplyReason={failedReply.reason}
                onRetryFailedReply={handleRetryFailedReply}
                replyCheckupMessageId={replyCheckup?.messageId ?? null}
                replyCheckup={replyCheckupNode}
                onSetActiveSwipe={handleSetActiveSwipe}
                onToggleHiddenFromAI={handleToggleHiddenFromAI}
                onPeekPrompt={handlePeekPrompt}
                onBranch={isSceneChat ? undefined : handleBranch}
                onToggleSelectMessage={handleToggleSelectMessage}
                onSwitchChat={chat?.connectedChatId ? () => setActiveChatId(chat.connectedChatId!) : undefined}
                onConcludeScene={chatMeta.sceneStatus === "active" ? () => concludeScene(activeChatId) : undefined}
                onAbandonScene={chatMeta.sceneStatus === "active" ? () => abandonScene(activeChatId) : undefined}
                onOpenSettings={handleOpenSettingsPanel}
                onOpenScheduleEditor={handleOpenScheduleEditor}
                onCloseSettings={handleCloseSettingsPanel}
                onIllustrate={handleIllustrate}
                onIllustrateWithAgent={handleIllustrateWithAgent}
                onGenerateSelfie={handleGenerateConversationSelfie}
                onGenerateVideo={handleConversationGalleryVideo}
                onAnimateImage={handleConversationAnimateImage}
                onWizardFinish={handleWizardFinish}
                onClosePeekPrompt={() => setPeekPromptData(null)}
                onResetSpritePlacements={handleResetSpritePlacements}
                onSpriteSideChange={handleSetSpritePosition}
                onToggleSpriteArrange={() => setSpriteArrangeMode((prev) => !prev)}
                onDeleteConfirm={handleDeleteConfirm}
                onDeleteSwipe={handleDeleteSwipe}
                onDeleteOtherSwipes={handleDeleteOtherSwipes}
                onDeleteMore={handleDeleteMore}
                onCloseDeleteDialog={() => setDeleteDialogMessageId(null)}
                onBulkDelete={exportSelection ? undefined : handleBulkDelete}
                onExportSelected={exportSelection ? () => void handleExportSelection() : undefined}
                multiSelectHint={exportSelection ? localizeUi("chat.rangeExport.hint") : undefined}
                onCancelMultiSelect={handleCancelMultiSelect}
                onUnselectAllMessages={handleUnselectAllMessages}
                onSelectAllAboveSelection={handleSelectAllAboveSelection}
                onSelectAllBelowSelection={handleSelectAllBelowSelection}
                lastAssistantMessageId={lastAssistantMessageId}
              />
            </ChatPictureSizeControl>
          </ChatContextQuickPickersProvider>
          {chatWindowIntro}
        </Suspense>
        {illustratorPromptReviewModal}
        <ImagePromptReviewModal
          open={conversationSelfieReviewItems.length > 0}
          items={conversationSelfieReviewItems}
          isSubmitting={conversationSelfieReviewSubmitting}
          onCancel={() => closeConversationSelfiePromptReview(null)}
          onConfirm={confirmConversationSelfiePromptReview}
        />
        <ImagePromptReviewModal
          open={roleplayVideoReviewItems.length > 0}
          items={roleplayVideoReviewItems}
          isSubmitting={roleplayVideoReviewSubmitting}
          mediaType="video"
          onCancel={() => closeRoleplayVideoPromptReview(null)}
          onConfirm={confirmRoleplayVideoPromptReview}
        />
        {chatHelpOverlay}
        {holdTip}
        {pendingNewChatMode && (
          <NewChatConnectionGate
            mode={pendingNewChatMode}
            onClose={() => useChatStore.getState().setPendingNewChatMode(null)}
          />
        )}
      </>
    );
  }

  // Roleplay mode — existing layout
  return (
    <>
      {cardCssInjector}
      {scheduleModal}
      {resourceDropOverlay}
      <Suspense fallback={surfaceFallback}>
        <ChatContextQuickPickersProvider chat={chat} chatMode={chatMode} chatCharIds={chatCharIds}>
          <GroupGreetingIdsContext.Provider value={groupGreetingIds}>
            <ChatPictureSizeControl
              chatId={activeChatId}
              chatSize={chatMeta.pictureSize}
              messages={messages}
              selecting={multiSelectMode}
            >
              <ChatRoleplaySurface
                activeChatId={activeChatId}
                chat={chat}
                connectedChatName={connectedChatName}
                chatMeta={chatMeta}
                chatMode={chatMode}
                isRoleplay={isRoleplay}
                centerCompact={centerCompact}
                chatBackground={chatBackground}
                weatherEffects={weatherEffects}
                expressionAgentEnabled={expressionAgentEnabled}
                combatAgentEnabled={combatAgentEnabled}
                encounterActive={encounterActive}
                spritePosition={spritePosition}
                spriteCharacterIds={spriteCharacterIds}
                spriteWardrobeLinks={spriteWardrobeLinks}
                spriteWardrobeLoadingIds={spriteWardrobeLoadingIds}
                spriteDisplayModes={visibleSpriteDisplayModes}
                spriteExpressions={spriteExpressions}
                visibleExpressionSpriteIds={
                  chatMeta.expressionOnlyActiveSprites === true ? visibleExpressionTurn?.characterIds : undefined
                }
                expressionAvatarResolver={expressionAvatarResolver}
                spritePlacements={spritePlacements}
                spriteScale={spriteScale}
                expressionSpriteScale={expressionSpriteScale}
                fullBodySpriteScale={fullBodySpriteScale}
                spriteOpacity={spriteOpacity}
                expressionSpriteOpacity={expressionSpriteOpacity}
                fullBodySpriteOpacity={fullBodySpriteOpacity}
                spriteArrangeMode={spriteArrangeMode}
                enabledAgentTypes={enabledAgentTypes}
                manualTrackersActive={hasManualTrackerAgents}
                chatCharIds={chatCharIds}
                characterMap={characterMap}
                characterNames={characterNames}
                personaInfo={personaInfo}
                messages={messages}
                msgPayload={msgPayload}
                isLoading={isLoading}
                hasNextPage={!!hasNextPage}
                isFetchingNextPage={isFetchingNextPage}
                isFetchNextPageError={isFetchNextPageError}
                pageCount={pageCount}
                isStreaming={isTextStreaming}
                generationVisualsPaused={isStreaming || agentProcessing}
                agentProcessing={agentProcessing}
                regenerateMessageId={regenerateMessageId}
                summaryContextSize={summaryContextSize}
                totalMessageCount={totalMessageCount}
                lastAssistantMessageId={lastAssistantMessageId}
                settingsOpen={settingsOpen}
                settingsAnchor={settingsAnchor}
                settingsInitialSection={settingsInitialSection}
                wizardOpen={wizardOpen}
                peekPromptData={peekPromptData}
                deleteDialogMessageId={deleteDialogMessageId}
                deleteDialogCanDeleteSwipe={deleteDialogCanDeleteSwipe}
                deleteDialogCanDeleteOtherSwipes={deleteDialogCanDeleteOtherSwipes}
                deleteDialogActiveSwipeIndex={deleteDialogActiveSwipeIndex}
                deleteDialogSwipeCount={deleteDialogSwipeCount}
                multiSelectMode={multiSelectMode}
                selectedMessageIds={selectedMessageIds}
                groupChatMode={groupChatMode}
                scrollRef={scrollRef}
                messagesEndRef={messagesEndRef}
                onLoadMore={handleLoadMore}
                onDelete={handleDelete}
                onRegenerate={handleRegenerate}
                onEdit={handleRoleplayEdit}
                failedReplyMessageId={failedReplyMessageId}
                failedReplyReason={failedReply.reason}
                onRetryFailedReply={handleRetryFailedReply}
                replyCheckupMessageId={replyCheckup?.messageId ?? null}
                replyCheckup={replyCheckupNode}
                onSetActiveSwipe={handleSetActiveSwipe}
                onToggleConversationStart={handleToggleConversationStart}
                onToggleHiddenFromAI={handleToggleHiddenFromAI}
                onPeekPrompt={handlePeekPrompt}
                onBranch={isSceneChat ? undefined : handleBranch}
                onCloneSceneFromHere={isSceneChat ? handleCloneSceneFromHere : undefined}
                isCloneSceneFromHereDisabled={isForking || isStreaming}
                onToggleSelectMessage={handleToggleSelectMessage}
                onRerunTrackers={handleRerunTrackers}
                onRerunSingleTracker={handleRerunSingleTracker}
                onStartEncounter={() => startEncounter()}
                onConcludeScene={() => concludeScene(activeChatId)}
                onAbandonScene={() => abandonScene(activeChatId)}
                onForkScene={forkScene}
                isForkingScene={isForking || isStreaming}
                onCloseSettings={handleCloseSettingsPanel}
                onOpenScheduleEditor={handleOpenScheduleEditor}
                onIllustrate={handleIllustrate}
                onIllustrateWithAgent={handleIllustrateWithAgent}
                onHtml={handleHtml}
                onGenerateBackground={handleGenerateRoleplayBackground}
                // The Gallery's Video button makes a clip of the latest reply, like /video. The Gallery waits for it (its
                // busy state blocks a second click) and shows any error.
                onGenerateVideo={async () => void (await handleRoleplayVideo())}
                onRoleplayVideo={handleRoleplayVideo}
                onAnimateImage={(image) => handleGenerateRoleplaySceneVideo({ galleryImageId: image.id })}
                onWizardFinish={handleWizardFinish}
                onClosePeekPrompt={() => setPeekPromptData(null)}
                onResetSpritePlacements={handleResetSpritePlacements}
                onResetSpriteCharacterVisualSettings={handleResetSpriteCharacterVisualSettings}
                onSpriteSideChange={handleSetSpritePosition}
                onToggleSpriteArrange={() => setSpriteArrangeMode((prev) => !prev)}
                spriteVisualSettings={effectiveSpriteVisualSettings}
                onSpriteVisualSettingsChange={patchLocalSpriteVisualSettings}
                onExpressionChange={handleExpressionChange}
                onSpritePlacementChange={handleSpritePlacementChange}
                onFinishSpritePlacement={() => setSpriteArrangeMode(false)}
                avatarLayout={avatarLayout}
                onAvatarsShown={handleStageAvatarsChange}
                onDeleteConfirm={handleDeleteConfirm}
                onDeleteSwipe={handleDeleteSwipe}
                onDeleteOtherSwipes={handleDeleteOtherSwipes}
                onDeleteMore={handleDeleteMore}
                onCloseDeleteDialog={() => setDeleteDialogMessageId(null)}
                onBulkDelete={exportSelection ? undefined : handleBulkDelete}
                onExportSelected={exportSelection ? () => void handleExportSelection() : undefined}
                multiSelectHint={exportSelection ? localizeUi("chat.rangeExport.hint") : undefined}
                onCancelMultiSelect={handleCancelMultiSelect}
                onUnselectAllMessages={handleUnselectAllMessages}
                onSelectAllAboveSelection={handleSelectAllAboveSelection}
                onSelectAllBelowSelection={handleSelectAllBelowSelection}
                isGrouped={isGrouped}
              />
            </ChatPictureSizeControl>
          </GroupGreetingIdsContext.Provider>
        </ChatContextQuickPickersProvider>
        {chatWindowIntro}
      </Suspense>
      {agentInjectionReview && (
        <AgentInjectionReviewModal
          request={agentInjectionReview}
          drafts={agentInjectionDrafts}
          onDraftChange={(agentType, text) => setAgentInjectionDrafts((current) => ({ ...current, [agentType]: text }))}
          onContinue={handleContinueAgentInjectionReview}
          onClose={handleCloseAgentInjectionReview}
        />
      )}
      {illustratorPromptReviewModal}
      <ImagePromptReviewModal
        open={roleplayVideoReviewItems.length > 0}
        items={roleplayVideoReviewItems}
        isSubmitting={roleplayVideoReviewSubmitting}
        mediaType="video"
        onCancel={() => closeRoleplayVideoPromptReview(null)}
        onConfirm={confirmRoleplayVideoPromptReview}
      />
      {chatHelpOverlay}
      {holdTip}
      {pendingNewChatMode && (
        <NewChatConnectionGate
          mode={pendingNewChatMode}
          onClose={() => useChatStore.getState().setPendingNewChatMode(null)}
        />
      )}
    </>
  );
});

function AgentInjectionReviewModal({
  request,
  drafts,
  onDraftChange,
  onContinue,
  onClose,
}: {
  request: AgentInjectionReviewRequest;
  drafts: Record<string, string>;
  onDraftChange: (agentType: string, text: string) => void;
  onContinue: () => void;
  onClose: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <Modal
      open
      onClose={onClose}
      title={localizeUi("ui.chat.agentinjectionreviewmodal.writerAgentReview")}
      width="max-w-3xl"
      pullToClose={false}
      closeButtonClassName="max-sm:hidden"
      footer={
        <>
          <button type="button" onClick={onContinue} className={SHEET_BUTTON_PRIMARY}>
            <Check size="0.875rem" />
            {localizeUi("ui.noodle.wizardfooter.continue")}
          </button>
          <button type="button" onClick={onClose} className={SHEET_BUTTON_QUIET}>
            <X size="0.875rem" />
            {localizeUi("capabilities.actions.close")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.agentinjectionreviewmodal.editTheWriterGuidanceBeforeTheMainReplyStarts")}
        </p>
        <div className="flex max-h-[55dvh] flex-col gap-2 overflow-y-auto pr-1">
          {request.injections.map((injection) => (
            <div key={injection.agentType}>
              <div className="truncate text-xs font-semibold text-[var(--foreground)]">{injection.agentName}</div>
              <div className="truncate text-[0.625rem] text-[var(--muted-foreground)]">{injection.agentType}</div>
              <Textarea
                value={drafts[injection.agentType] ?? injection.text}
                onChange={(event) => onDraftChange(injection.agentType, event.target.value)}
                rows={6}
                className="mt-1.5 min-h-32 w-full resize-y"
                spellCheck={false}
              />
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}
