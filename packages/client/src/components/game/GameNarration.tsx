// ──────────────────────────────────────────────
// Game: Narration Area (VN-style segmented box)
// ──────────────────────────────────────────────
import { createPortal } from "react-dom";
import { slugForCss } from "../../lib/message-hooks";
import { artPortraitFor } from "@marinara-engine/shared";
import { ArtIcon } from "./ArtIcon";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useCallback,
  useRef,
  useSyncExternalStore,
  lazy,
  Suspense,
  type ReactNode,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  AlertTriangle,
  MessageCircle,
  RefreshCw,
  ScrollText,
  X,
  Backpack,
  Sword,
  Copy,
  Pencil,
  Check,
  Play,
  Pause,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wand2,
  RotateCcw,
  GitBranch,
  Languages,
  ChevronDown,
  ChevronUp,
  BookOpen,
  Map as MapIcon,
  Users,
} from "lucide-react";
import { combatSetupFailureKey } from "../../lib/combat-setup-failures";
import { isModalOverlayOpen } from "../../lib/layer-stack";
import { cn, copyToClipboard } from "../../lib/utils";
import { useRenderTimer } from "../../lib/perf-diagnostics";
import { createTypewriterPosition, type TypewriterPosition } from "../../lib/typewriter-position";
import { beginIntentionalAnimation } from "../../lib/intentional-animation";
import { findNamedMapValue } from "../../lib/game-character-name-match";
import type { GameSegmentEdit } from "../../lib/game-segment-edits";
import { hasVisibleGameNarrationText, parseGmTags, stripGmTagsKeepReadables } from "../../lib/game-tag-parser";
import { truncateMessageContentAtSegment } from "../../lib/narration-truncation";
import { audioManager } from "../../lib/game-audio";
import { normalizeSpriteExpressionKey, resolveSpriteExpression } from "../../lib/sprite-expression-match";
import { findSpeakerSprites } from "../../lib/game-full-body-pose";
import { normalizeGameTtsEmotion } from "../../lib/game-tts-emotion";
import type { SpriteInfo } from "../../hooks/use-characters";
import { useTranslate } from "../../hooks/use-translate";
import { useGenerationStatus } from "../../hooks/use-chats";
import { useTranslationStore } from "../../stores/translation.store";
import { useTTSConfig } from "../../hooks/use-tts";
import { useApplyRegex } from "../../hooks/use-apply-regex";
import { useBackdropDismiss } from "../../hooks/use-backdrop-dismiss";
import { useReducedAmbientEffects } from "../../hooks/use-reduced-ambient-effects";
import {
  CHAT_VISUAL_VIEWPORT_CHANGE_EVENT,
  type ChatVisualViewportChangeDetail,
} from "../../hooks/use-visual-viewport-chat-bottom";
import { useGameAssetManifest } from "../../hooks/use-game-assets";
import { useGameModeStore } from "../../stores/game-mode.store";
import {
  getDefaultChatTextColor,
  useUIStore,
  selectChatFontColor,
  selectDefaultDialogueColor,
} from "../../stores/ui.store";
import { useChatStore } from "../../stores/chat.store";
import { parseChatMetadata } from "../../lib/chat-display";
import { CHARACTER_COLOR_CLASS, GAME_SECTION_CLASS } from "../../lib/chat-widget-colors";
import { parseMessageExtraRecord } from "../../lib/chat-message-extra";
import { isVisibleGameMessage } from "../../lib/chat-message-visibility";
import { readDiceRollResults } from "../../lib/dice-roll-result";
import { estimateGameSessionHistoryTokens } from "../../lib/game-session-history";
import { createMessageMacroResolver, findCharacterByName, MACRO_USER_FALLBACK_NAME } from "../../lib/chat-macros";
import { animateTextHtml } from "./AnimatedText";
import { ttsService } from "../../lib/tts-service";
import { TTS_AUTOPLAY_VOICE_EVENT, type TTSAutoplayVoiceDetail } from "../../lib/tts-autoplay";
import { getOrCreateCachedTTSAudioBlob } from "../../lib/tts-audio-cache";
import {
  findTTSCharacterIdBySpeakerName,
  isTTSSpeakerAmbiguous,
  getTTSNarratorSource,
  withGameGmVoice,
  getTTSNarratorSourceCacheKeyParts,
  getTTSPersonaVoice,
  isTTSNarratorSpeaker,
  resolveTTSNarratorVoice,
  resolveTTSVoiceForSpeaker,
  splitTTSChunks,
  type TTSVoicePersona,
} from "../../lib/tts-dialogue";
import {
  buildGameTranslationSource,
  formatGameTranslationSegment,
  formatTextQuotes,
  normalizeTextForMatch,
  parseGameNarrationSegments,
  type PartyDialogueLine,
  type Message,
  type TTSConfig,
  type GameTtsEmotion,
  type GameNpc,
  type SkillCheckResult,
  type GameDicePlaceholderRecord,
  type GameDiceTurnNotice,
  formatSkillCheckResultSummary,
} from "@marinara-engine/shared";
import { applyGameDiceMarkers, formatGameDiceModifier, formatGameDiceRolls } from "../../lib/game-dice-markers";
import type { CharacterMap, PersonaInfo } from "../chat/chat-area.types";
import { MESSAGE_SELECTION_SURFACE_CLASS } from "../chat/message-selection-styles";
import { PendingTypingDots } from "../chat/PendingTypingDots";
import { RateLimitPause } from "../chat/RateLimitPause";
import { HISTORY_PAGER_BUTTON_CLASS } from "../chat/TranscriptWindowControls";
import { useTranslation as useUiTranslation } from "react-i18next";
import { fightRoundText, readGameFightRound } from "./fight-round-lines";
import { formatNarration } from "./game-narration-format";
import { createNarrationHtmlCache } from "./narration-html-cache";
import { MessageMemo } from "./message-memo";
import { publishAvatarGameLine } from "../../features/avatars/director/game-line-feed";
import { prepareAvatarAudioBlob, setGameVoicePlayback } from "../../features/avatars/audio/avatar-audio";
import { CroppedAvatar, ExpressionReaction, PartyOverlayBox, type SpeakerAvatarInfo } from "./GameNarrationVisuals";
import { nameColorStyle } from "../../lib/inline-name-colors";
import { isPhoneWindowLayout } from "../../stores/floating-window.store";
import { useOverhaulMobile } from "../../stores/overhaul.store";
import { OvMobileMessageSheet, useLongPress } from "../overhaul/MobileMessageSheet";
import { WindowTitle } from "../../lib/theme-slots";
import { Spinner } from "../ui/Spinner";
import { useMatchMedia } from "../../hooks/use-match-media";
import { GameActionsButton, type GameActionHandlers } from "./GameActionsSheet";
import {
  GAME_ACTIONS_PHONE_QUERY,
  GAME_OPEN_DICE_EVENT,
  GAME_OPEN_LOGS_EVENT,
  GAME_PANE_ACTIONS,
  gameActionRows,
  type GamePaneActionId,
} from "./game-actions";
import { formatNumber } from "../../lib/format";

const GamePeekPromptButton = lazy(() => import("./GamePeekPromptButton"));

const SIDE_VOICE_AUTOPLAY_MAX_FAILURES = 3;
const SIDE_VOICE_AUTOPLAY_RETRY_DELAY_MS = 350;

function resolveGameSegmentTtsEmotion(segment: NarrationSegment): GameTtsEmotion {
  return normalizeGameTtsEmotion(segment.sprite) ?? (segment.partyType === "thought" ? "thinking" : "neutral");
}

const PARTY_TYPE_ICONS: Record<string, string> = {
  side: "💬",
  extra: "💬",
  thought: "💭",
  whisper: "🤫",
};

const GAME_DIALOGUE_AVATAR_CLASS =
  "h-[calc(4rem*var(--game-avatar-scale))] w-[calc(4rem*var(--game-avatar-scale))] max-h-[min(8.5rem,32vw)] max-w-[min(8.5rem,32vw)] rounded-xl border-2 border-white/15 shadow-xl sm:h-[calc(5rem*var(--game-avatar-scale))] sm:w-[calc(5rem*var(--game-avatar-scale))] sm:max-h-[min(9.5rem,26vw)] sm:max-w-[min(9.5rem,26vw)]";

/**
 * The active segment's text, re-rendered on each typewriter tick on its own (the narration around it renders only
 * when typing starts or ends). `renderHtml` turns a reveal position into the shown HTML.
 */
function TypewriterHtml({
  position,
  renderHtml,
  className,
  style,
}: {
  position: TypewriterPosition;
  renderHtml: (position: number) => string;
  className?: string;
  style?: CSSProperties;
}) {
  const shown = useSyncExternalStore(position.subscribe, position.get, position.get);
  const html = useMemo(() => renderHtml(shown), [renderHtml, shown]);
  return <div className={className} style={style} dangerouslySetInnerHTML={{ __html: html }} />;
}

type NarrationMessage = Pick<
  Message,
  "id" | "chatId" | "role" | "content" | "characterId" | "extra" | "activeSwipeIndex"
> & {
  characterName?: string;
  /** What the editor starts from when it isn't the shown text (a DM turn: only the action, never the DM's notes). */
  editContent?: string;
};

type LogEntry = { messageId: string; segments: NarrationSegment[] };

function formatTokenEstimate(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(tokens >= 10_000_000 ? 0 : 1).replace(/\.0$/, "")}m`;
  if (tokens >= 10_000) return `${Math.round(tokens / 1_000)}k`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return formatNumber(tokens);
}

export interface NarrationSegment {
  id: string;
  type: "narration" | "dialogue" | "readable" | "system";
  speaker?: string;
  sprite?: string;
  content: string;
  color?: string;
  sourceMessageId?: string | null;
  sourceSegmentIndex?: number | null;
  /** Its line in the party chat, side lines counted. The story box leaves them out of sourceSegmentIndex. */
  partyLineIndex?: number;
  sourceRole?: Message["role"] | null;
  /** Party dialogue delivery subtype for visual styling */
  partyType?: "main" | "side" | "extra" | "action" | "thought" | "whisper";
  /** Whisper target character */
  whisperTarget?: string;
  /** Readable subtype (note or book) — only set when type === "readable" */
  readableType?: "note" | "book";
  /** Full readable content for overlay display — only set when type === "readable" */
  readableContent?: string;
}

/** Names one segment's text, and seeds its macros. */
const segmentTextKey = (sourceMessageId: string | null | undefined, segment: string | number) =>
  `${sourceMessageId ?? "game-segment"}:${segment}`;

/**
 * Where the slow regexes of this segment are drawn (lib/slow-regex.ts). Two texts share a place only when they are the
 * same line with the same macro seed.
 */
function segmentDrawingPlace(segment: NarrationSegment, part = "") {
  const index = segment.sourceSegmentIndex ?? 0;
  const line = segment.partyLineIndex ?? index;
  return segmentTextKey(segment.sourceMessageId, `${index}${line === index ? "" : `/${line}`}${part}`);
}

function narrationSegmentAnchorKey(segment: NarrationSegment): string {
  if (segment.sourceMessageId && segment.sourceSegmentIndex != null) {
    return `${segment.sourceMessageId}:${segment.sourceSegmentIndex}`;
  }
  if (segment.sourceMessageId) return `${segment.sourceMessageId}:${segment.id}`;
  return segment.id;
}

type GameSegmentVoiceEntry =
  // Text to speech is on but Game autoplay is off: the line can be voiced, and is generated only when asked for.
  | { status: "idle"; speaker?: string; tone?: string; voice?: string; chunks: string[] }
  | { status: "loading"; speaker?: string; tone?: string; voice?: string; chunks: string[] }
  | {
      status: "ready";
      speaker?: string;
      tone?: string;
      voice?: string;
      chunks: string[];
      urls: string[];
      blobs: Blob[];
    }
  | { status: "error"; speaker?: string; tone?: string; voice?: string; chunks: string[] };

const GAME_VOICE_CACHE_MAX_ENTRIES = 80;
/** A line that can be voiced on demand (autoplay off) but has no audio yet; kept out of the bounded audio cache. */
const GAME_VOICE_IDLE_ENTRY: GameSegmentVoiceEntry = { status: "idle", chunks: [] };

function revokeGameVoiceEntry(entry: GameSegmentVoiceEntry | undefined): void {
  if (entry?.status !== "ready") return;
  for (const url of entry.urls) URL.revokeObjectURL(url);
}

interface GameSegmentVoiceRequest {
  speaker?: string;
  tone?: string;
  voice?: string;
  /** Read by the narrator voice on the narrator's own source (getTTSNarratorSource). */
  narrator?: boolean;
  chunks: string[];
}

type GameSideLine = PartyDialogueLine & {
  voiceSourceMessageId?: string | null;
  voiceSourceSegmentIndex?: number | null;
  voiceSourceRole?: Message["role"] | null;
};

const EMPTY_GAME_SIDE_LINES: GameSideLine[] = [];
const MAX_SIDE_LINES_PER_SEGMENT = 4;

function distributeSideLinesAcrossSegments(map: Map<number, GameSideLine[]>, segmentCount: number) {
  if (segmentCount <= 0 || map.size === 0) return map;

  const distributed = new Map<number, GameSideLine[]>();
  let carry: GameSideLine[] = [];

  for (let segmentIndex = 0; segmentIndex < segmentCount; segmentIndex++) {
    const current = map.get(segmentIndex) ?? EMPTY_GAME_SIDE_LINES;
    const combined = carry.length > 0 ? [...carry, ...current] : current;
    if (combined.length === 0) {
      carry = [];
      continue;
    }

    distributed.set(segmentIndex, combined.slice(0, MAX_SIDE_LINES_PER_SEGMENT));
    carry = combined.slice(MAX_SIDE_LINES_PER_SEGMENT);
  }

  if (carry.length > 0) {
    const lastSegmentIndex = segmentCount - 1;
    distributed.set(lastSegmentIndex, [...(distributed.get(lastSegmentIndex) ?? []), ...carry]);
  }

  return distributed;
}

function isCombatResultMessage(message: NarrationMessage): boolean {
  return message.role === "user" && /\[combat_result\]/i.test(message.content || "");
}

const SYNTHETIC_GAME_START_MESSAGE_RE = /^\s*\[start(?:\s+the)?\s+game\]\s*$/i;

function isSyntheticGameStartMessage(message: Pick<NarrationMessage, "role" | "content">): boolean {
  return message.role === "user" && SYNTHETIC_GAME_START_MESSAGE_RE.test(message.content || "");
}

function hasExactCachedPrompt(message: Pick<Message, "extra"> | null): boolean {
  const cachedPrompt = parseMessageExtraRecord(message?.extra).cachedPrompt;
  return Array.isArray(cachedPrompt) && cachedPrompt.length > 0;
}

type GameVoiceConfig = TTSConfig & { campaignNarratorSource?: string };

interface GameVoiceAudioJob {
  cacheKey: string;
  textCacheKey: string;
  chunk: string;
  speaker?: string;
  tone?: string;
  voice?: string;
  narrator?: boolean;
  campaignNarratorSource?: string;
}

interface GameVoiceEntryPlan {
  key: string;
  audioJobs: GameVoiceAudioJob[];
  controller: AbortController;
}

const GAME_TTS_CHUNK_ATTEMPTS = 2;

/**
 * Status line under the narration box.
 *
 * The game stream stays open past the last narration token while post-processing
 * agents, the message refresh, and scene analysis run, so a single "writing"
 * label claimed the Game Master was still writing during that whole gap. The
 * server's `message_saved` event marks the exact moment the narration text is
 * durable; past it, report the scene-preparation phase instead.
 */
function GameGenerationStatus() {
  const { t: localizeUi } = useUiTranslation();
  const narrationSaved = useChatStore((s) => (s.activeChatId ? s.narrationSavedChatIds.has(s.activeChatId) : false));
  // How long the turn has been waiting, so a slow or stalled provider is not five silent minutes. Shown once the wait is long enough to wonder about.
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  useEffect(() => {
    const startedAt = Date.now();
    const timer = window.setInterval(() => setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const elapsed = `${Math.floor(elapsedSeconds / 60)}:${String(elapsedSeconds % 60).padStart(2, "0")}`;

  return (
    <div className="mt-2 flex items-center gap-1.5 text-xs text-[var(--foreground)]/50">
      <PendingTypingDots small dotClassName="bg-[var(--foreground)]" />
      <span>
        <RateLimitPause>
          {narrationSaved
            ? localizeUi("ui.game.gamenarration.preparingScene")
            : elapsedSeconds >= 60
              ? localizeUi("ui.game.gamenarration.stillWaitingOnTheModel")
              : localizeUi("ui.game.gamenarration.theGameMasterIsWritingTheNextSegment")}
        </RateLimitPause>
      </span>
      {elapsedSeconds >= 15 && <span className="tabular-nums">· {elapsed}</span>}
    </div>
  );
}

interface GameNarrationProps {
  /** Clicks on its empty space reach what is drawn beneath it (the overworld). */
  passThrough?: boolean;
  messages: NarrationMessage[];
  isStreaming: boolean;
  characterMap: CharacterMap;
  activeCharacterIds?: string[];
  personaInfo?: PersonaInfo;
  /** Map of lowercase character name → sprite images for expression resolution */
  spriteMap?: Map<string, SpriteInfo[]>;
  /** Sprites of the cards tracked NPCs are linked to, for their exact name only (see findSpeakerSprites). */
  linkedSpriteMap?: Map<string, SpriteInfo[]>;
  /** Additional lowercase speaker name → avatar entries, e.g. matched library cards outside the party. */
  speakerAvatarMap?: Map<string, SpeakerAvatarInfo>;
  onActiveSpeakerChange?: (speaker: { name: string; avatarUrl: string; expression?: string } | null) => void;
  /** Called when the user enters a new narration segment (for segment-tied effects). Index is 0-based. */
  onSegmentEnter?: (segmentIndex: number) => void;
  /** Render prop: shown inside the narration box once the player has read all segments */
  inputSlot?: ReactNode;
  /** When true, the latest user message is shown as an animated narration/dialogue segment before the AI turn */
  showUserMessages?: boolean;
  /** Party dialogue lines rendered as overlay boxes above the narration */
  partyDialogue?: PartyDialogueLine[];
  /** The player's message that prompted the current party chat (shown in logs) */
  partyChatInput?: string | null;
  /** Real database message ID for the current party-chat response (for edit persistence) */
  partyChatMessageId?: string | null;
  /** Whether a party turn is currently being generated */
  partyTurnPending?: boolean;
  /** Whether scene effects are still being prepared (gate narration display) */
  scenePreparing?: boolean;
  /** Whether scene analysis failed (show retry/skip UI) */
  sceneAnalysisFailed?: boolean;
  /** Retry scene analysis */
  onRetryScene?: () => void;
  /** Skip scene analysis and fall back to inline tags */
  onSkipScene?: () => void;
  /** Whether the GM generation call failed */
  generationFailed?: boolean;
  /** Retry the GM generation */
  onRetryGeneration?: () => void;
  /** Regenerate the saved turn when its separate outcome narration failed. */
  onRetryTurn?: () => void;
  /** Whether direction effects (cinematic overlays) are currently playing */
  directionsActive?: boolean;
  /** Whether a validated saved narration position exists for the current assistant message. */
  hasStoredNarrationPosition?: boolean;
  /** The saved narration segment index to restore to */
  restoredSegmentIndex?: number;
  /** Called when the active segment index changes (for persistence) */
  onSegmentChange?: (index: number) => void;
  /**
   * Called when narration is fully complete (all segments read, not streaming).
   * `turnKey` identifies which assistant message and swipe the completion refers to so the
   * caller can guard against stale narrationDone leaking from the previous turn.
   */
  onNarrationComplete?: (complete: boolean, turnKey: string | null) => void;
  /** Slot rendered above the narration box (used for mobile widget icons) */
  widgetSlot?: ReactNode;
  /** Slot rendered above the narration box for GM choice cards */
  choicesSlot?: ReactNode;
  /** Slot rendered above the narration box for dice roll results */
  diceResultSlot?: ReactNode;
  /** Slot rendered above the narration box for skill check results */
  skillCheckSlot?: ReactNode;
  /** Open the inventory panel */
  onOpenInventory?: () => void;
  /** Number of items in inventory (for badge) */
  inventoryCount?: number;
  /** Show the game pane on its Map or Party tab (the new layout); a phone's Actions sheet lists both. */
  onOpenGamePaneTab?: (tab: GamePaneActionId) => void;
  /** Ask the parent to manually start/generate combat for the current turn. */
  onRequestCombatStart?: () => void;
  /** Whether combat state is being prepared and the player has reached the combat beat. */
  combatStarting?: boolean;
  /** Whether combat state generation failed for the current combat beat. */
  combatGenerationFailed?: boolean;
  /** The failed setup was cut off before it finished, rather than refused or malformed. */
  combatGenerationCutOff?: boolean;
  /** What the failed setup said went wrong, shown beside the failure. */
  combatGenerationReason?: string | null;
  /** Retry combat state generation. */
  onRetryCombatGeneration?: () => void;
  /** Open the standard delete-message flow for a backing chat message. */
  onDeleteMessage?: (messageId: string) => void;
  /** Show the exact provider prompt cached for a generated Game Mode turn. */
  onPeekPrompt?: (messageId: string) => void;
  /** Create a chat branch ending at a game log message or the current decision beat. */
  onBranchMessage?: (messageId: string) => void;
  /** Whether the global multi-delete bar is active. */
  multiSelectMode?: boolean;
  /** Chat message ids selected for global multi-delete. */
  selectedMessageIds?: Set<string>;
  /** Hide a single non-user segment from logs/history and future game generations. */
  onDeleteSegment?: (messageId: string, segmentIndex: number) => void;
  /** Edit the backing content of a user-authored message. */
  onEditMessage?: (messageId: string, newContent: string) => void;
  /** Called when user edits a narration/dialogue segment. */
  onEditSegment?: (messageId: string, segmentIndex: number, edit: GameSegmentEdit) => void;
  /** Map of "messageId:segmentIndex" → segment overlay edits */
  segmentEdits?: Map<string, GameSegmentEdit>;
  /** Set of deleted non-user segment keys in the form "messageId:segmentIndex" */
  segmentDeletes?: Set<string>;
  /** Whether asset generation (sprites/backgrounds) is in progress */
  assetsGenerating?: boolean;
  /** Called when the player reaches a readable segment (Note/Book). Content is passed for overlay display. */
  onReadable?: (readable: {
    type: "note" | "book";
    content: string;
    sourceMessageId?: string | null;
    sourceSegmentIndex?: number | null;
  }) => void;
  /** Upload or replace a tracked NPC portrait. */
  onNpcPortraitClick?: (npcName: string) => void;
  /** Generate or replace a tracked NPC portrait through the image provider. */
  onNpcPortraitGenerate?: (npcName: string) => void;
  /** Notify the parent that a tracked NPC portrait URL failed to load. */
  onNpcPortraitLoadError?: (npcName: string) => void;
  npcPortraitGenerationEnabled?: boolean;
  generatingNpcPortraitNames?: Set<string>;
  /** Pause auto-play while a blocking game overlay is open. */
  autoPlayBlocked?: boolean;
  /** Pause voice-over while a blocking game overlay is open. Defaults to autoPlayBlocked. */
  voicePlaybackBlocked?: boolean;
  /** Effective game-mode TTS playback volume, 0–1. */
  gameVoiceVolume?: number;
  /** Reuse cached voice if present, but never generate new TTS audio. Used by read-only replay. */
  disableVoiceGeneration?: boolean;
  /**
   * Player hit the "Interrupt!" button. Soft-pauses narration: the parent
   * stops generation, records the interrupt anchor, and only truncates the
   * GM message when the player actually sends their next turn. `messageId`
   * + `truncatedContent` describe what truncation *would* be applied; the
   * parent stashes them until commit (send) or cancel (Resume).
   */
  onInterruptRequest?: (info: { messageId: string | null; truncatedContent: string | null }) => void;
  /** Player hit "Resume" — discard the pending interrupt and continue narration. */
  onInterruptCancel?: () => void;
  /**
   * True while the narration is paused for an interrupt — covers both the pre-confirm
   * modal phase and the post-confirm waiting-to-send phase. Drives auto-play snapshot
   * and hides Play/Next.
   */
  interruptPending?: boolean;
  /**
   * True only after the player has confirmed (Yes or Force Interrupt). Drives the
   * Resume button and the early reveal of the chat input. While the confirmation
   * modal is open this stays false so the input bar doesn't appear behind the modal.
   */
  interruptCommitted?: boolean;
  /**
   * Wheel-nav offset: 0 means show the latest assistant turn (default). >0 picks an
   * older assistant message for review (1 = previous turn, 2 = the one before, …).
   * While >0, narration is rendered instantly (no typewriter), auto-play is suppressed,
   * and the Next button label switches to "Return".
   */
  messageOffset?: number;
  /** Step ONE log entry forward (toward the present). Bound to Next / bg-click during review. */
  onStepForward?: () => void;
  /** Jump straight back to the present in one shot. Bound to the Return button during review. */
  onJumpToLatest?: () => void;
  /** Set the review offset directly when an action needs to land on a specific log beat. */
  onSetReviewOffset?: (offset: number) => void;
  /**
   * Token bumped from the parent (background-click handler) when wheel-nav is enabled
   * and the player clicks the bare scene background. GameNarration interprets it as
   * a Next press at offset 0, or as a Return press at offset > 0.
   */
  nextActionToken?: number;
  /**
   * Reports the wheel-nav clamp to the parent — equal to the number of past log
   * entries available to step into. When 0, wheel-up has no past to walk into.
   */
  onMaxNavOffsetChange?: (max: number) => void;
  /**
   * A running Experience is asking for the narration box to be collapsed right now — a
   * TRANSIENT REQUEST (a cutscene, a full-screen menu beat), never a stored preference.
   * The player's own `gameNarrationCollapsed` setting is untouched and returns the moment
   * the request drops, and every engine safety rule below still wins over the request.
   */
  requestsCollapsedNarration?: boolean;
}

/** Regex matching explicit {effect:text} tags used by AnimatedText. */
const EFFECT_TAG_RE = /\{(shake|shout|whisper|glow|pulse|wave|flicker|drip|bounce|tremble|glitch|expand):([^}]+)\}/gi;

/** Count visible characters (effect tag syntax excluded). */
function effectDisplayLength(content: string): number {
  return content.replace(EFFECT_TAG_RE, "$2").length;
}

/**
 * Slice content by visible character count while keeping {effect:text} tags
 * intact around their visible portion. This prevents the typewriter from
 * splitting a tag mid-syntax (e.g. "{shak" appearing as raw text).
 */
function slicePreservingEffects(content: string, maxVisible: number): string {
  const re = new RegExp(EFFECT_TAG_RE.source, "gi");
  let result = "";
  let visible = 0;
  let lastIdx = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(content)) !== null) {
    const plain = content.slice(lastIdx, m.index);
    const room = maxVisible - visible;
    if (room <= 0) break;

    if (plain.length <= room) {
      result += plain;
      visible += plain.length;
    } else {
      result += plain.slice(0, room);
      return result;
    }

    const inner = m[2];
    const room2 = maxVisible - visible;
    if (room2 <= 0) break;

    if (inner.length <= room2) {
      result += m[0]; // full tag
      visible += inner.length;
    } else {
      result += `{${m[1]}:${inner.slice(0, room2)}}`;
      return result;
    }

    lastIdx = m.index + m[0].length;
  }

  const tail = content.slice(lastIdx);
  const room = maxVisible - visible;
  if (room > 0) {
    result += tail.slice(0, room);
  }

  return result;
}

const DEFAULT_LOG_PAGE_SIZE = 20;

// A Session Log row, a settled segment and a translation show the same text on every render of
// this component. Formatting and sanitizing it again each time made opening, closing and jumping
// through a long log slow on phones, so the finished HTML is kept. It depends on the text, the
// text-effects setting and the loaded translations (the item-used badge); the cache clears itself
// when translations change.
const formattedNarrationHtml = createNarrationHtmlCache((content, textEffectsEnabled) =>
  animateTextHtml(formatNarration(content, false), textEffectsEnabled),
);

function getGameTranslationHtml(
  message: NarrationMessage,
  translatedText: string,
  textEffectsEnabled: boolean,
): string {
  return formattedNarrationHtml(getGameTranslationSource({ ...message, content: translatedText }), textEffectsEnabled);
}

function hasGameSegmentOverrides(
  messageId: string,
  segmentEdits?: Map<string, GameSegmentEdit>,
  segmentDeletes?: Set<string>,
): boolean {
  const prefix = `${messageId}:`;
  for (const key of segmentEdits?.keys() ?? []) {
    if (key.startsWith(prefix)) return true;
  }
  for (const key of segmentDeletes ?? []) {
    if (key.startsWith(prefix)) return true;
  }
  return false;
}

/** Older sources a saved translation of an unedited turn may still carry: the raw reply, and the
 *  tag-stripped reply the server saved before #7010. */
function getGameTranslationSourceAliases(
  message: NarrationMessage,
  segmentEdits?: Map<string, GameSegmentEdit>,
  segmentDeletes?: Set<string>,
): string[] {
  return hasGameSegmentOverrides(message.id, segmentEdits, segmentDeletes)
    ? []
    : [message.content, stripGmTagsKeepReadables(message.content)];
}

function getGameTranslationSource(
  message: NarrationMessage,
  segmentEdits?: Map<string, GameSegmentEdit>,
  segmentDeletes?: Set<string>,
  speakerColors?: Map<string, string>,
): string {
  // The server's automatic translation saves buildGameTranslationSource() as the source, so an
  // unedited turn must build exactly the same text or its saved translation stays hidden.
  if (!hasGameSegmentOverrides(message.id, segmentEdits, segmentDeletes)) return buildGameTranslationSource(message);
  const colors = speakerColors ?? new Map<string, string>();
  return buildGameTranslationSource(message, (segments) =>
    segments.map((seg, index) => {
      // Deleted segments stay as a bare placeholder so parsed indexes keep matching the
      // renderer, which skips them separately via isDeletedSegment().
      if (isDeletedSegment(segmentDeletes, message.id, index)) return "...";
      const edit = segmentEdits?.get(`${message.id}:${index}`);
      return formatGameTranslationSegment(edit ? applySegmentEditOverlay(seg, edit, colors) : seg);
    }),
  );
}

function getGameTranslatedSegmentText(
  message: NarrationMessage,
  translatedText: string | undefined,
  speakerColors: Map<string, string>,
  sourceSegmentIndex: number,
  preserveInlineNarration: boolean,
): string | undefined {
  if (!translatedText?.trim()) return undefined;
  if (message.role === "user") {
    return getGameTranslationSource({ ...message, content: translatedText });
  }

  // Edits replace an existing segment's body without splitting it into new beats.
  const translatedSegments = parseNarrationSegments(
    { ...message, content: translatedText },
    speakerColors,
    !preserveInlineNarration,
  );
  const translatedSegment = translatedSegments[sourceSegmentIndex];
  if (!translatedSegment) {
    return sourceSegmentIndex === 0 ? getGameTranslationSource({ ...message, content: translatedText }) : undefined;
  }
  return (
    translatedSegment.type === "readable"
      ? (translatedSegment.readableContent ?? translatedSegment.content)
      : translatedSegment.content
  ).trim();
}

function hashVoiceKey(value: string): string {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function buildVoiceConfigSignature(config?: GameVoiceConfig | null): string {
  if (!config) return "tts:none";
  return [
    config.connectionId,
    config.source,
    config.baseUrl,
    config.model,
    config.voice,
    config.skipTagContent ? "skip-tags" : "read-tags",
    config.skipCodeBlocks !== false ? "skip-code" : "read-code",
    config.skipBracketedText ? "skip-brackets" : "read-brackets",
    config.roleplaySpeakerExtractorEmotionsEnabled ? "emotions" : "no-emotions",
    config.narratorVoiceEnabled ? "narrator-voice" : "narrator-global",
    config.narratorVoice,
    config.voiceMode,
    JSON.stringify(config.voiceAssignments ?? []),
    config.npcDefaultVoicesEnabled ? "npc-defaults" : "npc-global",
    JSON.stringify(config.npcDefaultMaleVoices ?? []),
    JSON.stringify(config.npcDefaultFemaleVoices ?? []),
    config.speed,
    config.elevenLabsStability,
    config.elevenLabsLanguageCode,
    config.dialogueOnly ? "dialogue" : "all-text",
    // Fixed placeholders for the removed dialogueScope/dialogueCharacterName
    // fields ("all"/"") so existing voice-line cache keys stay valid.
    "all",
    "",
    // A campaign pick can route differently even if it has the same voice name as the global narrator.
    ...(config.campaignNarratorSource !== undefined ? ["gm", config.campaignNarratorSource] : []),
    ...getTTSNarratorSourceCacheKeyParts(config),
  ].join("|");
}

function buildVoiceLineTextCacheKey(
  config: TTSConfig,
  job: Omit<GameVoiceAudioJob, "cacheKey" | "textCacheKey">,
): string {
  const rawKey = [
    config.connectionId,
    config.source,
    config.baseUrl,
    config.model,
    config.speed,
    config.elevenLabsStability,
    config.elevenLabsLanguageCode,
    job.voice ?? "",
    job.speaker ?? "",
    job.tone ?? "",
    job.chunk,
    ...(job.campaignNarratorSource !== undefined ? ["gm", job.campaignNarratorSource] : []),
    ...(job.narrator ? getTTSNarratorSourceCacheKeyParts(config) : []),
  ].join("\n");
  return `game-voice-line-v2:${rawKey.length}:${hashVoiceKey(rawKey)}`;
}

function buildVoiceLineSegmentCacheKey(segmentVoiceKey: string, jobIndex: number, textCacheKey: string): string {
  return `game-voice-line-v3:${segmentVoiceKey}:${jobIndex}:${hashVoiceKey(textCacheKey)}`;
}

function buildGameVoiceAudioJobs(
  key: string,
  requests: GameSegmentVoiceRequest[],
  config: GameVoiceConfig,
): GameVoiceAudioJob[] {
  let voiceJobIndex = 0;
  return requests.flatMap((request) =>
    request.chunks.map((chunk) => {
      const jobIndex = voiceJobIndex;
      voiceJobIndex += 1;
      const job = {
        chunk,
        speaker: request.speaker,
        tone: request.tone,
        voice: request.voice,
        narrator: request.narrator,
        campaignNarratorSource: request.narrator ? config.campaignNarratorSource : undefined,
      };
      const textCacheKey = buildVoiceLineTextCacheKey(config, job);
      return {
        ...job,
        cacheKey: buildVoiceLineSegmentCacheKey(key, jobIndex, textCacheKey),
        textCacheKey,
      };
    }),
  );
}

function waitForGameTTSRetry(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("TTS request aborted", "AbortError"));
      return;
    }
    const timeout = window.setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timeout);
        reject(new DOMException("TTS request aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

function waitForGameTTSBlob(promise: Promise<Blob>, signal: AbortSignal): Promise<Blob> {
  if (signal.aborted) return Promise.reject(new DOMException("TTS request aborted", "AbortError"));
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      signal.removeEventListener("abort", onAbort);
      reject(new DOMException("TTS request aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (blob) => {
        signal.removeEventListener("abort", onAbort);
        resolve(blob);
      },
      (error) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

async function generateGameVoiceJobBlob(job: GameVoiceAudioJob, controller: AbortController): Promise<Blob> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= GAME_TTS_CHUNK_ATTEMPTS; attempt += 1) {
    if (controller.signal.aborted) throw new DOMException("TTS request aborted", "AbortError");
    try {
      const sharedPromise = getOrCreateCachedTTSAudioBlob(
        job.cacheKey,
        () =>
          ttsService.generateAudio(job.chunk, {
            speaker: job.speaker,
            tone: job.tone,
            voice: job.voice,
            narrator: job.narrator,
            campaignNarratorSource: job.campaignNarratorSource,
          }),
        [job.textCacheKey],
      );
      return await waitForGameTTSBlob(sharedPromise, controller.signal);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) throw err;
      lastError = err;
      if (attempt < GAME_TTS_CHUNK_ATTEMPTS) {
        await waitForGameTTSRetry(350 * attempt, controller.signal);
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("TTS request failed");
}

function findNpcVoiceHint(speaker: string | null | undefined, gameNpcs: GameNpc[]) {
  const speakerName = speaker?.trim();
  if (!speakerName) return null;
  const normalizedSpeaker = normalizeTextForMatch(speakerName);
  const npc = gameNpcs.find((candidate) => normalizeTextForMatch(candidate.name) === normalizedSpeaker);
  if (!npc) return { name: speakerName };
  return {
    name: npc.name,
    description: npc.description,
    gender: npc.gender,
    pronouns: npc.pronouns,
    notes: npc.notes,
    ttsVoice: npc.ttsVoice,
  };
}

type GameSegmentVoiceOptions = {
  playerSpeakerNames?: ReadonlySet<string>;
  persona?: TTSVoicePersona | null;
  /** The speaker fits several active cards, so no card outside the game may voice them (#8638). */
  isAmbiguousSpeaker?: (speaker?: string | null) => boolean;
};

function normalizeGameVoiceSpeakerName(value: string | null | undefined): string {
  return normalizeTextForMatch(value);
}

function getGameVoicePlayerSpeakerNames(personaName: string | undefined): Set<string> {
  const names = new Set(["you", "player", "player character", "playername", "player name", "protagonist", "pc"]);
  const normalizedPersonaName = normalizeGameVoiceSpeakerName(personaName);
  if (normalizedPersonaName) names.add(normalizedPersonaName);
  return names;
}

function isGameVoicePlayerSpeaker(
  speaker: string | null | undefined,
  playerSpeakerNames: ReadonlySet<string> | undefined,
): boolean {
  const normalizedSpeaker = normalizeGameVoiceSpeakerName(speaker);
  return Boolean(normalizedSpeaker && playerSpeakerNames?.has(normalizedSpeaker));
}

function isGameVoicePlayerTaggedNarration(
  content: string,
  playerSpeakerNames: ReadonlySet<string> | undefined,
): boolean {
  if (!playerSpeakerNames?.size) return false;
  const speakerMatch = content.match(/^\s*\[([^\]]+)\](?:\s*\[[^\]]+\])?/);
  if (!speakerMatch) return false;
  return isGameVoicePlayerSpeaker(speakerMatch[1], playerSpeakerNames);
}

function shouldSkipGameVoiceSegment(
  segment: NarrationSegment,
  options: GameSegmentVoiceOptions,
  config: TTSConfig,
): boolean {
  if (segment.sourceRole === "user" || segment.sourceRole === "system") return true;
  if (segment.partyType === "thought") return true;
  const playerSpeaker =
    isGameVoicePlayerSpeaker(segment.speaker, options.playerSpeakerNames) ||
    (segment.type === "narration" && isGameVoicePlayerTaggedNarration(segment.content, options.playerSpeakerNames));
  return playerSpeaker && !getTTSPersonaVoice(config, options.persona);
}

function getGameSegmentVoiceRequest(
  segment: NarrationSegment,
  config: GameVoiceConfig,
  gameNpcs: GameNpc[] = [],
  options: GameSegmentVoiceOptions = {},
): GameSegmentVoiceRequest | null {
  if (shouldSkipGameVoiceSegment(segment, options, config)) return null;
  if (segment.type !== "dialogue" && segment.type !== "narration") return null;

  const playerSpeaker =
    isGameVoicePlayerSpeaker(segment.speaker, options.playerSpeakerNames) ||
    (segment.type === "narration" && isGameVoicePlayerTaggedNarration(segment.content, options.playerSpeakerNames));
  const narratorSource = config.campaignNarratorSource !== undefined || Boolean(getTTSNarratorSource(config));
  if (segment.type === "dialogue" || playerSpeaker) {
    const chunks = splitTTSChunks(segment.content, config);
    if (chunks.length === 0) return null;
    const tone = resolveGameSegmentTtsEmotion(segment);
    const voice = playerSpeaker
      ? getTTSPersonaVoice(config, options.persona)
      : resolveTTSVoiceForSpeaker(
          config,
          segment.speaker,
          undefined,
          findNpcVoiceHint(segment.speaker, gameNpcs),
          Boolean(options.isAmbiguousSpeaker?.(segment.speaker)),
        );
    const narrator = !playerSpeaker && narratorSource && isTTSNarratorSpeaker(segment.speaker);
    if (config.source === "elevenlabs" && !voice && !narrator) return null;
    return {
      chunks,
      speaker: playerSpeaker ? options.persona?.name || segment.speaker : segment.speaker,
      tone,
      voice,
      ...(narrator ? { narrator } : {}),
    };
  }

  if (config.dialogueOnly) return null;
  const chunks = splitTTSChunks(segment.content, config);
  if (chunks.length === 0) return null;
  const voice = resolveTTSNarratorVoice(config);
  // Narration with no named speaker is the narrator's, so it goes to the narrator's own source when one is set.
  const narrator = narratorSource;
  if (config.source === "elevenlabs" && !voice && !narrator) return null;
  return { chunks, voice, ...(narrator ? { narrator } : {}) };
}

function getGameSegmentVoiceKeyForRequests(
  segment: NarrationSegment,
  configSignature: string,
  requests: GameSegmentVoiceRequest[],
): string | null {
  if (!segment.sourceMessageId || segment.sourceSegmentIndex == null || requests.length === 0) return null;
  // The voices the line resolved are part of its key, so a voice picked for an NPC (#10907) reads it again.
  const voiceSignature = [configSignature, ...requests.map((request) => request.voice ?? "")].join("\n");
  return `${segment.sourceMessageId}:${segment.sourceSegmentIndex}:${hashVoiceKey(voiceSignature)}`;
}

function getGameSideLineVoiceKeyForRequests(
  segment: NarrationSegment,
  line: GameSideLine,
  sideIndex: number,
  configSignature: string,
  requests: GameSegmentVoiceRequest[],
): string | null {
  if (requests.length === 0) return null;
  const sourceMessageId = line.voiceSourceMessageId ?? segment.sourceMessageId;
  const sourceSegmentIndex = line.voiceSourceSegmentIndex ?? segment.sourceSegmentIndex;
  if (!sourceMessageId || sourceSegmentIndex == null) return null;

  const suffix = line.voiceSourceSegmentIndex == null ? `:side:${sideIndex}` : "";
  const voiceSignature = [configSignature, ...requests.map((request) => request.voice ?? "")].join("\n");
  return `${sourceMessageId}:${sourceSegmentIndex}${suffix}:${hashVoiceKey(voiceSignature)}`;
}

function withSegmentSource(
  segment: NarrationSegment,
  sourceMessageId: string | null,
  sourceSegmentIndex: number | null,
  sourceRole: Message["role"] | null,
): NarrationSegment {
  return { ...segment, sourceMessageId, sourceSegmentIndex, sourceRole };
}

function isDeletedSegment(
  segmentDeletes: Set<string> | undefined,
  messageId: string | null | undefined,
  segmentIndex: number | null | undefined,
): boolean {
  return !!segmentDeletes && !!messageId && segmentIndex != null && segmentDeletes.has(`${messageId}:${segmentIndex}`);
}

function applySegmentEditOverlay(
  segment: NarrationSegment,
  edit: GameSegmentEdit | undefined,
  speakerColors: Map<string, string>,
): NarrationSegment {
  if (!edit) return segment;

  let next = segment;
  if (segment.type === "readable") {
    const nextReadableContent = edit.readableContent ?? edit.content;
    if (nextReadableContent !== undefined) {
      next = { ...next, content: nextReadableContent, readableContent: nextReadableContent };
    }
  } else if (edit.content !== undefined) {
    next = { ...next, content: edit.content };
  }

  if (edit.speaker && next.type === "dialogue") {
    next = {
      ...next,
      speaker: edit.speaker,
      color: findNamedMapValue(speakerColors, edit.speaker) ?? next.color,
    };
  }

  return next;
}

function getLogActionSegmentIndex(segments: NarrationSegment[]): number {
  return Math.max(
    0,
    segments.findIndex((segment) => segment.sourceSegmentIndex != null),
  );
}

/**
 * What the one-request dice pass did on this turn, or null.
 *
 * It lives on the message extra rather than in the content because the content has to
 * stay what the player reads: a substituted number is a bare number, so the prompt leaf
 * and an already-saved transcript both read it as prose, and a marker or a notice baked
 * into the text would change how an older turn reads.
 */
function readGameDiceTurnNotice(
  message: Pick<NarrationMessage, "extra"> | null | undefined,
): GameDiceTurnNotice | null {
  if (!message) return null;
  const notice = parseMessageExtraRecord(message.extra).gameDiceTurn;
  if (!notice || typeof notice !== "object" || Array.isArray(notice)) return null;
  return notice as GameDiceTurnNotice;
}

function readGameDicePlaceholderRecords(
  message: Pick<NarrationMessage, "extra"> | null | undefined,
): GameDicePlaceholderRecord[] | null {
  const records = readGameDiceTurnNotice(message)?.placeholders;
  return Array.isArray(records) ? (records as GameDicePlaceholderRecord[]) : null;
}

const fightRoundId = (messageId: string) => `${messageId}-fight-round`;

/** The rolls of a told fight's round, as one entry after the story of it. */
function fightRoundSegments(
  message: NarrationMessage,
  localizeUi: (key: string, options?: Record<string, unknown>) => string,
): NarrationSegment[] {
  const round = readGameFightRound(parseMessageExtraRecord(message.extra));
  return round
    ? [
        {
          id: fightRoundId(message.id),
          type: "system",
          content: fightRoundText(round, localizeUi),
          sourceMessageId: message.id,
          sourceSegmentIndex: null,
          sourceRole: message.role,
        },
      ]
    : [];
}

/**
 * The one-request dice turn notice, as plain session-log lines.
 *
 * A clean turn records nothing, so this renders nothing. When something could not be
 * rolled the player is told in words rather than left to wonder why a sentence reads the
 * way it does: one line per event, in the register the rest of the log uses. Nothing here
 * invents a number, and none of these lines claims a roll happened.
 */
function formatGameDiceTurnNoticeSegments(
  message: NarrationMessage,
  localizeUi: (key: string) => string,
): NarrationSegment[] {
  const notice = readGameDiceTurnNotice(message);
  if (!notice) return [];
  const segments: NarrationSegment[] = [];
  const countOf = (value: unknown): number =>
    typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  for (let index = 0; index < countOf(notice.unreadablePlaceholders); index += 1) {
    segments.push({
      id: `${message.id}-dice-turn-placeholder-${index}`,
      type: "system",
      content: localizeUi("game.dice.turnNotice.placeholderUnreadable"),
    });
  }
  for (let index = 0; index < countOf(notice.branchFailures); index += 1) {
    segments.push({
      id: `${message.id}-dice-turn-branch-${index}`,
      type: "system",
      content: localizeUi("game.dice.turnNotice.branchFailed"),
    });
  }
  if (notice.passFailed === true) {
    segments.push({
      id: `${message.id}-dice-turn-failed`,
      type: "system",
      content: localizeUi("game.dice.turnNotice.passFailed"),
    });
  }
  // The sighted pool's own two lines. A pool that had no value left rolled nothing, so
  // the line says the check was left unrolled rather than implying a number exists; a
  // mismatch says the engine's record stands, because it does.
  for (let index = 0; index < countOf(notice.poolOverflow); index += 1) {
    segments.push({
      id: `${message.id}-dice-turn-pool-overflow-${index}`,
      type: "system",
      content: localizeUi("game.dice.turnNotice.poolOverflow"),
    });
  }
  if (Array.isArray(notice.poolMismatches) && notice.poolMismatches.length > 0) {
    segments.push({
      id: `${message.id}-dice-turn-pool-mismatch`,
      type: "system",
      content: localizeUi("game.dice.turnNotice.poolMismatch"),
    });
  }
  return segments;
}

function formatSkillCheckLogContent(
  message: NarrationMessage,
  localizeUi: (key: string, options?: Record<string, unknown>) => string,
): NarrationSegment[] {
  const skillChecks = parseGmTags(message.content || "").skillChecks;
  const extra = parseMessageExtraRecord(message.extra);
  const diceRolls = readDiceRollResults(extra.diceRollResults ?? extra.diceRollResult);

  const formatResult = (result: SkillCheckResult): string => formatSkillCheckResultSummary(result);

  const checkSegments: NarrationSegment[] = skillChecks.map((skillCheck, index) => {
    const result = skillCheck.resolvedResult;
    // Not rolled because the character could not attempt it: said as that, never as a check still owed.
    if (!result && skillCheck.reason) {
      return {
        id: `${message.id}-skill-check-log-${index}`,
        type: "system",
        content: localizeUi(
          skillCheck.reason === "untrained"
            ? "game.narration.skillCheckUntrained"
            : skillCheck.reason === "not-pushable"
              ? "game.narration.skillCheckNotPushable"
              : "game.narration.skillCheckUnknownRoller",
          { skill: skillCheck.skill },
        ),
      };
    }
    if (!result) {
      return {
        id: `${message.id}-skill-check-log-${index}`,
        type: "system",
        content: localizeUi("game.narration.skillCheckPending", { skill: skillCheck.skill, dc: skillCheck.dc }),
      };
    }

    return {
      id: `${message.id}-skill-check-log-${index}`,
      type: "system",
      content: formatResult(result),
    };
  });
  return [
    ...diceRolls.map((roll, index): NarrationSegment => ({
      id: `${message.id}-dice-roll-log-${index}`,
      type: "system",
      content: `🎲 ${roll.notation}: ${roll.rolls.join(" + ")}${roll.modifier ? ` ${roll.modifier > 0 ? "+" : "−"} ${Math.abs(roll.modifier)}` : ""} = ${roll.total}`,
    })),
    ...checkSegments,
    ...formatGameDiceTurnNoticeSegments(message, localizeUi),
  ];
}

export function GameNarration({
  passThrough = false,
  messages,
  isStreaming,
  characterMap,
  activeCharacterIds,
  personaInfo,
  spriteMap,
  linkedSpriteMap,
  speakerAvatarMap,
  onActiveSpeakerChange,
  onSegmentEnter,
  inputSlot,
  showUserMessages,
  partyDialogue,
  partyChatInput,
  partyChatMessageId,
  partyTurnPending,
  scenePreparing: sceneIsPreparing,
  sceneAnalysisFailed,
  onRetryScene,
  onSkipScene,
  generationFailed,
  onRetryGeneration,
  onRetryTurn,
  directionsActive,
  hasStoredNarrationPosition,
  restoredSegmentIndex,
  onSegmentChange,
  onNarrationComplete,
  widgetSlot,
  choicesSlot,
  diceResultSlot,
  skillCheckSlot,
  onOpenInventory,
  inventoryCount,
  onOpenGamePaneTab,
  onRequestCombatStart,
  combatStarting,
  combatGenerationFailed,
  combatGenerationCutOff,
  combatGenerationReason,
  onRetryCombatGeneration,
  onDeleteMessage,
  onPeekPrompt,
  onBranchMessage,
  multiSelectMode = false,
  selectedMessageIds,
  onDeleteSegment,
  onEditMessage,
  onEditSegment,
  segmentEdits,
  segmentDeletes,
  assetsGenerating,
  onReadable,
  onNpcPortraitClick,
  onNpcPortraitGenerate,
  onNpcPortraitLoadError,
  npcPortraitGenerationEnabled = false,
  generatingNpcPortraitNames,
  autoPlayBlocked,
  voicePlaybackBlocked,
  gameVoiceVolume = 1,
  disableVoiceGeneration = false,
  onInterruptRequest,
  onInterruptCancel,
  interruptPending,
  interruptCommitted,
  messageOffset = 0,
  onStepForward,
  onJumpToLatest,
  onSetReviewOffset,
  nextActionToken,
  onMaxNavOffsetChange,
  requestsCollapsedNarration = false,
}: GameNarrationProps) {
  const { t: localizeUi } = useUiTranslation();
  // The player's own lines are stored as "You" without a persona, and the voices match on that name.
  const speakerLabel = (speaker: string | null | undefined) =>
    speaker === "You" ? localizeUi("home.recentChats.you") : speaker || localizeUi("game.narration.badge.dialogue");
  useRenderTimer("game-narration"); // [#3104 diagnostic]
  const { translate, translations, translationSources, translating, config: translationConfig } = useTranslate();
  const { applyToAIOutput, usesDepthRange, isWaitingForRegex, isHeldForRegex } = useApplyRegex();
  // Parse the chat metadata in a memo (not the store selector) so streaming ticks
  // don't re-parse the whole metadata object on every update.
  const activeChatMetadata = useChatStore((s) => s.activeChat?.metadata);
  const parsedActiveChatMetadata = useMemo(() => parseChatMetadata(activeChatMetadata), [activeChatMetadata]);
  const scopedRegexMode = parsedActiveChatMetadata.scopedRegexMode;
  const translationDisplayOnly = parsedActiveChatMetadata.translationDisplayOnly === true;
  const [activeIndex, setActiveIndex] = useState(0);
  // The committed reveal position: set when a segment starts, is skipped or restored, and when typing finishes. The
  // typewriter's ticks in between move `typewriterPosition` only, which the shown text subscribes to (see
  // lib/typewriter-position), so a tick doesn't re-render the whole narration.
  const [visibleChars, setVisibleCharsState] = useState(0);
  const [typewriterPosition] = useState(() => createTypewriterPosition());
  const [logsOpen, setLogsOpen] = useState(false);
  const messagesPerPage = useUIStore((s) => s.messagesPerPage);
  const gameDialogueDisplayMode = useUIStore((s) => s.gameDialogueDisplayMode);
  const gameNarrationCollapsed = useUIStore((s) => s.gameNarrationCollapsed);
  const setGameNarrationCollapsed = useUIStore((s) => s.setGameNarrationCollapsed);
  const gameTextEffectsEnabled = useUIStore((s) => s.gameTextEffectsEnabled);
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const defaultDialogueColor = useUIStore(selectDefaultDialogueColor);
  const theme = useUIStore((s) => s.theme);
  const fallbackDialogueColor = defaultDialogueColor || getDefaultChatTextColor(theme);
  const personaDialogueColor =
    personaInfo?.dialogueColor || fallbackDialogueColor || personaInfo?.nameColor || "#a5b4fc";
  // Speaker colors are a card's own dialogue color or the fallback. Only an own color outranks
  // Apply preset colors (chat-widget-surfaces.css); the fallback follows the preset text.
  // ponytail: an own color identical to the fallback follows the preset too; track own colors per speaker if that matters.
  const dialogueColorClass = (color?: string) =>
    color && color !== fallbackDialogueColor ? CHARACTER_COLOR_CLASS : undefined;
  const useStackedLogDisplay = gameDialogueDisplayMode === "stacked";
  const showLogsButton = !useStackedLogDisplay;
  const [editingContent, setEditingContent] = useState<string | null>(null);
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [editingLogSeg, setEditingLogSeg] = useState<{
    messageId: string;
    segIndex: number;
    content: string;
    speaker?: string;
    segmentType?: NarrationSegment["type"];
    readableType?: "note" | "book";
  } | null>(null);
  const logEditTextareaRef = useRef<HTMLTextAreaElement>(null);
  const logEditDraftRef = useRef<{ content: string; speaker?: string }>({ content: "", speaker: undefined });
  const logScrolledRef = useRef(false);
  const logScrollContainerRef = useRef<HTMLDivElement | null>(null);
  const activePanelRef = useRef<HTMLDivElement | null>(null);
  const pendingLogScrollAnchorRef = useRef<{ key: string; offsetTop: number; scrollTop: number } | null>(null);
  useEffect(() => {
    const handleViewportChange = (event: Event) => {
      const detail = (event as CustomEvent<ChatVisualViewportChangeDetail>).detail;
      const activeElement = document.activeElement;
      if (
        !detail?.keyboardOpen ||
        (!(activeElement instanceof HTMLTextAreaElement) && !(activeElement instanceof HTMLInputElement)) ||
        !activePanelRef.current?.contains(activeElement)
      ) {
        return;
      }
      requestAnimationFrame(() => {
        activePanelRef.current?.scrollIntoView({ block: "end", behavior: "auto" });
      });
    };
    window.addEventListener(CHAT_VISUAL_VIEWPORT_CHANGE_EVENT, handleViewportChange);
    return () => window.removeEventListener(CHAT_VISUAL_VIEWPORT_CHANGE_EVENT, handleViewportChange);
  }, []);
  const pendingLogScrollTopRef = useRef<number | null>(null);
  const closeLogs = useCallback(() => {
    setLogsOpen(false);
    setEditingLogSeg(null);
    logScrolledRef.current = false;
  }, []);
  const logsBackdropDismiss = useBackdropDismiss(closeLogs);
  // Escape closes Session Logs, as its × does (game panel 6, L5). A field being edited (a log segment)
  // keeps Escape for itself, and a picker over the logs closes first.
  useEffect(() => {
    if (!logsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing || event.defaultPrevented || isModalOverlayOpen()) return;
      if (event.target instanceof Element && event.target.closest("textarea, input, select, [contenteditable='true']"))
        return;
      event.preventDefault();
      closeLogs();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [logsOpen, closeLogs]);
  const stackedLogShellRef = useRef<HTMLDivElement | null>(null);
  const stackedLogRef = useRef<HTMLDivElement | null>(null);
  const activeSegmentScrollRef = useRef<HTMLDivElement | null>(null);
  const [stackedLogPinned, setStackedLogPinned] = useState(true);
  const [stackedLogHeldHeight, setStackedLogHeldHeight] = useState<number | null>(null);
  const stackedLogHeightHoldTimerRef = useRef<number | null>(null);
  const [copiedMessageKey, setCopiedMessageKey] = useState<string | null>(null);
  const copyResetTimerRef = useRef<number | null>(null);
  const [mobilePortraitActionsSpeaker, setMobilePortraitActionsSpeaker] = useState<string | null>(null);
  const mobileSegmentPointerStartRef = useRef<{ segmentId: string; x: number; y: number } | null>(null);
  const lastMobileSegmentTapRef = useRef<{ segmentId: string; time: number } | null>(null);
  const segmentSourceMessageIdsRef = useRef<Array<string | null>>([]);
  const { data: globalTtsConfig } = useTTSConfig();
  const ttsConfig = useMemo(
    () => withGameGmVoice(globalTtsConfig, parsedActiveChatMetadata.gameGmVoice),
    [globalTtsConfig, parsedActiveChatMetadata.gameGmVoice],
  );
  const [gameVoiceVersion, setGameVoiceVersion] = useState(0);
  const [gameVoicePlayingKey, setGameVoicePlayingKey] = useState<string | null>(null);
  const [gameVoicePausedKey, setGameVoicePausedKey] = useState<string | null>(null);
  const gameVoiceCacheRef = useRef<Map<string, GameSegmentVoiceEntry>>(new Map());
  /** Lines that can be voiced on demand. Separate from the audio cache so its eviction never drops a play button. */
  const gameVoiceIdleKeysRef = useRef(new Set<string>());
  const getGameVoiceEntry = (key: string) =>
    gameVoiceCacheRef.current.get(key) ?? (gameVoiceIdleKeysRef.current.has(key) ? GAME_VOICE_IDLE_ENTRY : undefined);
  const gameVoicePendingRef = useRef<Map<string, AbortController>>(new Map());
  const gameVoiceAudioRef = useRef<HTMLAudioElement | null>(null);
  // Every voice <audio> currently created/playing. gameVoiceAudioRef only tracks
  // the single most-recent element, so when two playback attempts interleave the
  // earlier element is dropped from the ref and never paused — it plays to the end
  // while new clips stack on top (issue #2647 overlap). This set lets
  // stopGameVoicePlayback tear down ALL live elements, guaranteeing at most one
  // voice clip is ever audible.
  const gameVoiceActiveAudiosRef = useRef<Set<HTMLAudioElement>>(new Set());
  const gameVoiceSequenceRef = useRef(0);
  const gameVoiceGenerationTailRef = useRef<Promise<void>>(Promise.resolve());
  const lastAutoPlayedVoiceKeyRef = useRef<string | null>(null);
  // Keys for which an auto-play attempt has been launched but not yet confirmed
  // started. The committed dedup refs (lastAutoPlayedVoiceKeyRef /
  // autoPlayedSideVoiceKeysRef) are only written in the async onStarted callback,
  // so without these synchronous in-flight markers a gameVoiceVersion bump (fired
  // as each clip finishes generating) re-runs the auto-play effects before the
  // current clip reports playing and relaunches it — restarting the same line on
  // a loop. onStarted clears in-flight after committing dedup; onBlocked clears it
  // so the autoplay-blocked retry path still works. See issue #2647.
  const autoPlayInFlightVoiceKeyRef = useRef<string | null>(null);
  const autoPlayInFlightSideVoiceKeysRef = useRef<Set<string>>(new Set());
  const autoPlayedSideVoiceKeysRef = useRef<Set<string>>(new Set());
  const sideVoiceAutoPlayFailuresRef = useRef<Map<string, number>>(new Map());
  const sideVoiceAutoPlayRetryPendingRef = useRef<Set<string>>(new Set());
  const sideVoiceAutoPlayRetryTimerRef = useRef<number | null>(null);

  // Clear edit state when the active segment changes
  useEffect(() => {
    setEditingContent(null);
  }, [activeIndex]);

  useEffect(
    () => () => {
      if (copyResetTimerRef.current != null) {
        window.clearTimeout(copyResetTimerRef.current);
        copyResetTimerRef.current = null;
      }
    },
    [],
  );

  /** Internal ref tracking the typewriter position so the RAF loop can run without
   *  visibleChars in the effect deps (avoids effect restart per character). */
  const twRef = useRef({ pos: 0 });
  const setVisibleChars = useCallback(
    (position: number) => {
      twRef.current.pos = position;
      typewriterPosition.set(position);
      setVisibleCharsState(position);
    },
    [typewriterPosition],
  );

  // Track previous active segment so we can detect in-place edits
  const prevActiveRef = useRef<{ index: number; content?: string; waitedForRegex?: boolean }>({ index: 0 });

  const activeCharacterEntries = useMemo(() => {
    if (!activeCharacterIds) return Array.from(characterMap);
    const allowedIds = new Set(activeCharacterIds);
    return Array.from(characterMap).filter(([id]) => allowedIds.has(id));
  }, [activeCharacterIds, characterMap]);

  const speakerColors = useMemo(() => {
    const byName = new Map<string, string>();
    for (const [, c] of activeCharacterEntries) {
      const color = c.dialogueColor || fallbackDialogueColor || c.nameColor;
      if (color) byName.set(normalizeTextForMatch(c.name), color);
    }
    if (speakerAvatarMap) {
      for (const [name, info] of speakerAvatarMap) {
        const color = info.dialogueColor || fallbackDialogueColor || info.nameColor;
        if (color) byName.set(normalizeTextForMatch(name), color);
      }
    }
    if (personaInfo?.name) {
      byName.set(normalizeTextForMatch(personaInfo.name), personaDialogueColor);
    }
    return byName;
  }, [activeCharacterEntries, fallbackDialogueColor, personaDialogueColor, personaInfo?.name, speakerAvatarMap]);

  /** Name-display colors (prefers nameColor which may be a gradient). */
  const speakerNameColors = useMemo(() => {
    const byName = new Map<string, string>();
    for (const [, c] of activeCharacterEntries) {
      const color = c.nameColor || c.dialogueColor;
      if (color) byName.set(normalizeTextForMatch(c.name), color);
    }
    if (speakerAvatarMap) {
      for (const [name, info] of speakerAvatarMap) {
        const color = info.nameColor || info.dialogueColor;
        if (color) byName.set(normalizeTextForMatch(name), color);
      }
    }
    if (personaInfo?.name && (personaInfo.nameColor || personaInfo.dialogueColor)) {
      byName.set(normalizeTextForMatch(personaInfo.name), personaInfo.nameColor || personaInfo.dialogueColor || "");
    }
    return byName;
  }, [activeCharacterEntries, personaInfo, speakerAvatarMap]);
  // Name colors fall back to the line's dialogue color; only a speaker's own color outranks Apply preset colors.
  const nameColorClass = (speaker?: string | null) =>
    speaker && findNamedMapValue(speakerNameColors, speaker) ? CHARACTER_COLOR_CLASS : undefined;

  const gameNpcs = useGameModeStore((s) => s.npcs);
  const sourceMessagesById = useMemo(() => new Map(messages.map((message) => [message.id, message])), [messages]);
  const messageDepthById = useMemo(() => {
    const byId = new Map<string, number>();
    for (let index = messages.length - 1, depth = 0; index >= 0; index--, depth++) {
      byId.set(messages[index]!.id, depth);
    }
    return byId;
  }, [messages]);

  // Per-message speaker, so scoped regex can match a segment's character in exclusive mode.
  const messageCharacterById = useMemo(() => {
    const byId = new Map<string, string | null>();
    for (const m of messages) byId.set(m.id, m.characterId ?? null);
    return byId;
  }, [messages]);

  const speakerAvatarInfos = useMemo(() => {
    const byName = new Map<string, SpeakerAvatarInfo>();
    const setAvatarInfo = (name: string, avatarInfo: SpeakerAvatarInfo) => {
      const key = normalizeTextForMatch(name);
      const existing = byName.get(key) ?? findNamedMapValue(byName, name);
      byName.set(key, {
        url: avatarInfo.url || existing?.url || "",
        crop: avatarInfo.crop ?? existing?.crop ?? null,
      });
    };
    for (const [, c] of activeCharacterEntries) {
      if (c.avatarUrl) setAvatarInfo(c.name, { url: c.avatarUrl, crop: c.avatarCrop });
    }
    if (personaInfo?.name && personaInfo.avatarUrl) {
      setAvatarInfo(personaInfo.name, { url: personaInfo.avatarUrl, crop: personaInfo.avatarCrop });
    }
    if (speakerAvatarMap) {
      for (const [name, avatarInfo] of speakerAvatarMap) {
        if (avatarInfo.url) setAvatarInfo(name, avatarInfo);
      }
    }
    // Include tracked game NPC avatars so dialogue boxes show their portrait
    for (const npc of gameNpcs) {
      if (npc.avatarUrl) {
        setAvatarInfo(npc.name, { url: npc.avatarUrl });
      }
    }
    return byName;
  }, [activeCharacterEntries, personaInfo, speakerAvatarMap, gameNpcs]);

  const uploadableNpcNames = useMemo(
    () => new Set(gameNpcs.map((npc) => normalizeTextForMatch(npc.name)).filter(Boolean)),
    [gameNpcs],
  );

  const nonNpcSpeakerNames = useMemo(() => {
    const names = new Set(["you", "player", "narrator", "gm", "game master", "system", "assistant", "story"]);
    for (const [, character] of activeCharacterEntries) {
      if (character.name.trim()) names.add(normalizeTextForMatch(character.name));
    }
    if (personaInfo?.name?.trim()) names.add(normalizeTextForMatch(personaInfo.name));
    return names;
  }, [activeCharacterEntries, personaInfo]);

  const playerVoiceSpeakerNames = useMemo(() => getGameVoicePlayerSpeakerNames(personaInfo?.name), [personaInfo?.name]);

  const canUploadNpcPortrait = useCallback(
    (speaker?: string | null) => {
      const speakerName = speaker?.trim();
      const normalizedSpeaker = normalizeTextForMatch(speakerName);
      if (!speakerName || !normalizedSpeaker || !onNpcPortraitClick) return false;
      if (uploadableNpcNames.has(normalizedSpeaker)) return true;
      if (nonNpcSpeakerNames.has(normalizedSpeaker)) return false;
      return (
        speakerName.length <= 48 &&
        /^\p{Lu}/u.test(speakerName) &&
        !/[<>{}"“”]/u.test(speakerName) &&
        !speakerName.includes("[") &&
        !speakerName.includes("]")
      );
    },
    [nonNpcSpeakerNames, onNpcPortraitClick, uploadableNpcNames],
  );

  const triggerNpcPortraitUpload = useCallback(
    (speaker?: string | null) => {
      if (!speaker || !onNpcPortraitClick) return;
      const speakerName = speaker.trim();
      const normalizedSpeaker = normalizeTextForMatch(speakerName);
      if (!uploadableNpcNames.has(normalizedSpeaker) && !/^\p{Lu}/u.test(speakerName)) return;
      onNpcPortraitClick(speaker);
    },
    [onNpcPortraitClick, uploadableNpcNames],
  );

  const canGenerateNpcPortrait = useCallback(
    (speaker?: string | null) => {
      return npcPortraitGenerationEnabled && !!onNpcPortraitGenerate && canUploadNpcPortrait(speaker);
    },
    [canUploadNpcPortrait, npcPortraitGenerationEnabled, onNpcPortraitGenerate],
  );

  const triggerNpcPortraitGenerate = useCallback(
    (speaker?: string | null) => {
      if (!speaker || !canGenerateNpcPortrait(speaker)) return;
      onNpcPortraitGenerate?.(speaker);
    },
    [canGenerateNpcPortrait, onNpcPortraitGenerate],
  );

  const handleNpcPortraitAvatarClick = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>, speaker?: string | null) => {
      event.stopPropagation();
      if (!speaker) return;

      if (isPhoneWindowLayout() && canGenerateNpcPortrait(speaker)) {
        const normalizedSpeaker = normalizeTextForMatch(speaker);
        setMobilePortraitActionsSpeaker((current) => (current === normalizedSpeaker ? null : normalizedSpeaker));
        return;
      }

      triggerNpcPortraitUpload(speaker);
    },
    [canGenerateNpcPortrait, triggerNpcPortraitUpload],
  );

  const isMobilePortraitActionsVisible = useCallback(
    (speaker?: string | null) => {
      const normalizedSpeaker = normalizeTextForMatch(speaker);
      return !!normalizedSpeaker && mobilePortraitActionsSpeaker === normalizedSpeaker;
    },
    [mobilePortraitActionsSpeaker],
  );

  const isNpcPortraitGenerating = useCallback(
    (speaker?: string | null) => {
      const normalized = normalizeTextForMatch(speaker);
      return !!normalized && !!generatingNpcPortraitNames?.has(normalized);
    },
    [generatingNpcPortraitNames],
  );

  const latestAssistant = useMemo(() => {
    // Newest assistant/narrator turn (independent of wheel-nav offset). Used by the
    // present-mode renderer (offset 0) and by everything keyed off "the GM's most
    // recent turn" — segment edits, voice resolution, log builders, etc.
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i]!;
      if (msg.role !== "assistant" && msg.role !== "narrator") continue;
      if (!isVisibleGameMessage(msg)) continue;
      return msg;
    }
    return null;
  }, [messages]);

  const [gameTranslationSourceMemo] = useState(() => new MessageMemo<NarrationMessage, string>());
  const gameTranslationSources = useMemo(() => {
    gameTranslationSourceMemo.begin([segmentEdits, segmentDeletes, speakerColors]);
    const sources = new Map(
      messages.map((message) => [
        message.id,
        gameTranslationSourceMemo.get(message, [], () =>
          getGameTranslationSource(message, segmentEdits, segmentDeletes, speakerColors),
        ),
      ]),
    );
    gameTranslationSourceMemo.end();
    return sources;
  }, [gameTranslationSourceMemo, messages, segmentEdits, segmentDeletes, speakerColors]);
  const gameTranslationMatchesMessage = useCallback(
    (message: NarrationMessage, source: string | undefined) =>
      source !== undefined &&
      (source === gameTranslationSources.get(message.id) ||
        getGameTranslationSourceAliases(message, segmentEdits, segmentDeletes).includes(source)),
    [gameTranslationSources, segmentEdits, segmentDeletes],
  );

  const outcomeNarrationFailed =
    !!latestAssistant && parseMessageExtraRecord(latestAssistant.extra).gameOutcomeNarrationFailed === true;
  // A newer turn saved without visible text (a command anchor) is the turn now in play: an older reply's notice, and
  // its Regenerate, would point at a turn whose effects are already behind the newer one.
  const newerHiddenTurn = useMemo(() => {
    // With no visible reply yet (an opening turn that told nothing), any hidden turn is the newest one.
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i]!;
      if (msg.id === latestAssistant?.id) return null;
      if ((msg.role === "assistant" || msg.role === "narrator") && !isVisibleGameMessage(msg)) return msg;
    }
    return null;
  }, [latestAssistant, messages]);
  // That hidden turn keeps its own notice when it stopped while still thinking, so a reload still says it told nothing.
  // Regenerate works on the newest visible reply, so this notice comes without it.
  const hiddenWordlessTurn =
    !!newerHiddenTurn && parseMessageExtraRecord(newerHiddenTurn.extra).gameBrokenTurn === "wordless";
  const brokenTurn = hiddenWordlessTurn
    ? "wordless"
    : (latestAssistant &&
        !outcomeNarrationFailed &&
        !newerHiddenTurn &&
        parseMessageExtraRecord(latestAssistant.extra).gameBrokenTurn) ||
      null;
  const retryBrokenTurn = hiddenWordlessTurn ? undefined : onRetryTurn;
  const lastAutoTranslation = useRef<{ id: string; source: string } | null>(null);
  const serverTranslation = useGenerationStatus(
    latestAssistant?.chatId ?? null,
    !!parsedActiveChatMetadata.autoTranslate && !isStreaming,
  );
  useEffect(() => {
    if (!parsedActiveChatMetadata.autoTranslate || isStreaming || !latestAssistant || generationFailed) return;
    if (useChatStore.getState().abortControllers.has(latestAssistant.chatId)) return;
    if (
      translationConfig.chatId !== latestAssistant.chatId ||
      translationConfig.outputTargetLanguage !==
        (parsedActiveChatMetadata.translationOutputTargetLang?.trim() ||
          parsedActiveChatMetadata.translationTargetLang?.trim() ||
          "en") ||
      translationConfig.provider !== (parsedActiveChatMetadata.translationProvider || "google")
    )
      return;
    if (useTranslationStore.getState().hiddenTranslationIds[latestAssistant.id]) return;
    const source = gameTranslationSources.get(latestAssistant.id) ?? "";
    if (!source || translating[latestAssistant.id]) return;
    if (serverTranslation.data?.active || serverTranslation.data?.translating) return;
    if (serverTranslation.isPending || serverTranslation.isFetching) return;
    const extra = parseMessageExtraRecord(latestAssistant.extra);
    if (
      typeof extra.automaticTranslationSource === "string" &&
      gameTranslationMatchesMessage(latestAssistant, extra.automaticTranslationSource)
    )
      return; // The server owns this attempt; a failed translation stays manually retryable.
    if (
      typeof extra.translation === "string" &&
      gameTranslationMatchesMessage(
        latestAssistant,
        typeof extra.translationSource === "string" ? extra.translationSource : latestAssistant.content,
      )
    )
      return; // The parent seeds saved translations (including hidden ones); do not request them again.
    if (lastAutoTranslation.current?.id === latestAssistant.id && lastAutoTranslation.current.source === source) return;
    // Try each completed source once; failures stay manually retryable, not an API retry loop.
    lastAutoTranslation.current = { id: latestAssistant.id, source };
    if (
      translations[latestAssistant.id] &&
      gameTranslationMatchesMessage(latestAssistant, translationSources[latestAssistant.id])
    )
      return;
    void translate(
      latestAssistant.id,
      source,
      latestAssistant.chatId,
      getGameTranslationSourceAliases(latestAssistant, segmentEdits, segmentDeletes),
      { automatic: true },
    );
  }, [
    parsedActiveChatMetadata.autoTranslate,
    parsedActiveChatMetadata.translationOutputTargetLang,
    parsedActiveChatMetadata.translationProvider,
    parsedActiveChatMetadata.translationTargetLang,
    gameTranslationSources,
    gameTranslationMatchesMessage,
    isStreaming,
    generationFailed,
    latestAssistant,
    translate,
    translating,
    translations,
    translationSources,
    segmentEdits,
    segmentDeletes,
    speakerColors,
    translationConfig,
    serverTranslation.data?.active,
    serverTranslation.data?.translating,
    serverTranslation.isPending,
    serverTranslation.isFetching,
  ]);

  // Wheel-nav builds a flat chronological list of log entries — one per visible
  // segment (parsed narration segments for assistant turns + a single player-dialogue
  // line per user turn). Wheel-up steps backward through this list, matching the
  // order the player sees in the Logs panel.
  type FlatLogEntry =
    | { kind: "assistant"; messageId: string; segmentIndex: number; segment: NarrationSegment; role: Message["role"] }
    | { kind: "user"; messageId: string; segment: NarrationSegment };

  const getFlatLogEntryKey = useCallback((entry: FlatLogEntry) => {
    if (entry.kind === "assistant") return `${entry.messageId}:${entry.segmentIndex}`;
    return `${entry.messageId}:0`;
  }, []);

  const [flatLogEntryMemo] = useState(() => new MessageMemo<NarrationMessage, FlatLogEntry[]>());
  const flatLogEntries = useMemo<FlatLogEntry[]>(() => {
    const out: FlatLogEntry[] = [];
    flatLogEntryMemo.begin([speakerColors, segmentDeletes]);
    for (const msg of messages) {
      if (msg.role === "system") continue;
      if (msg.role === "user") {
        if (!msg.content?.trim()) continue;
        if (isSyntheticGameStartMessage(msg)) continue;
        const playerName = personaInfo?.name || "You";
        const color = personaDialogueColor;
        out.push({
          kind: "user",
          messageId: msg.id,
          segment: {
            id: `${msg.id}-player`,
            type: "dialogue",
            speaker: playerName,
            content: msg.content,
            color,
            sourceMessageId: msg.id,
            sourceSegmentIndex: 0,
            sourceRole: "user",
          },
        });
        continue;
      }
      if (msg.role !== "assistant" && msg.role !== "narrator") continue;
      if (!isVisibleGameMessage(msg)) continue;
      const messageEntries = flatLogEntryMemo.get(msg, [], () => {
        const entries: FlatLogEntry[] = [];
        const segs = parseNarrationSegments(msg, speakerColors);
        for (let si = 0; si < segs.length; si++) {
          const seg = segs[si]!;
          if (isDeletedSegment(segmentDeletes, msg.id, si)) continue;
          if (seg.partyType === "side" || seg.partyType === "extra") continue;
          entries.push({ kind: "assistant", messageId: msg.id, segmentIndex: si, segment: seg, role: msg.role });
        }
        return entries;
      });
      out.push(...messageEntries);
    }
    flatLogEntryMemo.end();
    return out;
  }, [flatLogEntryMemo, messages, personaDialogueColor, personaInfo, speakerColors, segmentDeletes]);

  // Past-review entry the player is currently looking at. Each wheel-up bumps
  // `messageOffset`; we step back that many entries from the most recent log entry.
  const pastReviewEntry = useMemo<FlatLogEntry | null>(() => {
    if (messageOffset <= 0) return null;
    const idx = flatLogEntries.length - 1 - messageOffset;
    if (idx < 0) return null;
    return flatLogEntries[idx] ?? null;
  }, [flatLogEntries, messageOffset]);

  // Notify parent of the clamp it should enforce on wheel-up. Length-1 because the
  // newest entry is "present" (offset 0) so it isn't reachable via wheel-up.
  useEffect(() => {
    onMaxNavOffsetChange?.(Math.max(0, flatLogEntries.length - 1));
  }, [flatLogEntries.length, onMaxNavOffsetChange]);

  const partyChatInputMessageId = useMemo(() => {
    if (!partyChatMessageId || !partyChatInput) return null;
    const partyMessageIndex = messages.findIndex((message) => message.id === partyChatMessageId);
    if (partyMessageIndex <= 0) return null;
    for (let index = partyMessageIndex - 1; index >= 0; index--) {
      const candidate = messages[index]!;
      if (candidate.role === "user") return candidate.id;
      if (candidate.role === "assistant" || candidate.role === "narrator") break;
    }
    return null;
  }, [messages, partyChatInput, partyChatMessageId]);

  // Find the most recent user message (for animated display)
  // Find the user message that prompted the current assistant response
  // (the last user message BEFORE the latest assistant message, not after it).
  const latestUserMessage = useMemo(() => {
    if (!showUserMessages || !latestAssistant) return null;
    // Find the latest assistant message index
    let assistantIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]!.id === latestAssistant.id) {
        assistantIdx = i;
        break;
      }
    }
    if (assistantIdx < 0) return null;
    // While a hidden combat-result handoff is waiting for the GM continuation,
    // keep showing the last GM narration rather than resurrecting the pre-combat
    // player action as the active VN segment.
    if (messages.slice(assistantIdx + 1).some(isCombatResultMessage)) return null;
    // Scan backwards from the assistant to find the preceding user message
    for (let i = assistantIdx - 1; i >= 0; i--) {
      const msg = messages[i]!;
      if (isCombatResultMessage(msg)) continue;
      if (isSyntheticGameStartMessage(msg)) continue;
      if (msg.role === "user") return msg;
      if (msg.role === "assistant" || msg.role === "narrator") break;
    }
    return null;
  }, [messages, showUserMessages, latestAssistant]);
  const macroCharacters = useMemo(() => Array.from(characterMap.values()), [characterMap]);
  const fallbackMacroCharacter = macroCharacters[0];
  const resolveMacroCharacter = useCallback(
    (speaker: string | null | undefined) => {
      const matched = findCharacterByName(macroCharacters, speaker);
      if (matched) return matched;
      if (speaker?.trim()) return { name: speaker.trim() };
      return fallbackMacroCharacter;
    },
    [fallbackMacroCharacter, macroCharacters],
  );

  // The text steps take a message's depth and character as values rather than reading them from
  // per-message maps, so the Session Log can keep finished text for messages that did not change.
  const applyOutputRegexAt = useCallback(
    (
      text: string,
      sourceRole: Message["role"] | null | undefined,
      depth: number | undefined,
      characterId: string | null | undefined,
      resolveMacrosForText: (value: string) => string,
      place: string,
    ) => {
      if (sourceRole !== "assistant" && sourceRole !== "narrator") return text;
      return applyToAIOutput(text, {
        depth,
        resolveMacros: resolveMacrosForText,
        scopedMode: scopedRegexMode,
        characterId,
        place,
        // An empty segment leaves the list, so the panel holds the text back instead (heldForRegex).
        raw: true,
      });
    },
    [applyToAIOutput, scopedRegexMode],
  );

  const prepareSegmentTextAt = useCallback(
    (
      text: string,
      speaker: string | null | undefined,
      sourceMessageId: string | null | undefined,
      sourceRole: Message["role"] | null | undefined,
      seedKey: string | number,
      depth: number | undefined,
      characterId: string | null | undefined,
      place = segmentTextKey(sourceMessageId, seedKey),
    ) => {
      const macroContext = {
        userName: personaInfo?.name || MACRO_USER_FALLBACK_NAME,
        persona: personaInfo,
        primaryCharacter: resolveMacroCharacter(speaker),
        characters: macroCharacters,
      };
      // #3164: seed display randomness by source identity, not text — a
      // content-based seed re-rolls every {{random}}/{{roll}} on each streamed
      // chunk (visible churn) and on every edit.
      const macroRandomSeed = segmentTextKey(sourceMessageId, seedKey);
      const resolveMacrosForText = createMessageMacroResolver(macroContext, { randomSeed: macroRandomSeed });
      const regexApplied = applyOutputRegexAt(text, sourceRole, depth, characterId, resolveMacrosForText, place);
      return formatTextQuotes(resolveMacrosForText(regexApplied), quoteFormat);
    },
    [applyOutputRegexAt, macroCharacters, personaInfo, quoteFormat, resolveMacroCharacter],
  );

  const prepareSegmentText = useCallback(
    (
      text: string,
      speaker: string | null | undefined,
      sourceMessageId: string | null | undefined,
      sourceRole: Message["role"] | null | undefined,
      seedKey: string | number,
    ) =>
      prepareSegmentTextAt(
        text,
        speaker,
        sourceMessageId,
        sourceRole,
        seedKey,
        sourceMessageId ? messageDepthById.get(sourceMessageId) : undefined,
        sourceMessageId ? messageCharacterById.get(sourceMessageId) : undefined,
      ),
    [messageCharacterById, messageDepthById, prepareSegmentTextAt],
  );

  const prepareDisplaySegmentAt = useCallback(
    (
      segment: NarrationSegment,
      depth: number | undefined,
      characterId: string | null | undefined,
    ): NarrationSegment => {
      const regexSourceRole = segment.type === "system" ? "system" : segment.sourceRole;
      const content = prepareSegmentTextAt(
        segment.content,
        segment.speaker,
        segment.sourceMessageId,
        regexSourceRole,
        segment.sourceSegmentIndex ?? 0,
        depth,
        characterId,
        segmentDrawingPlace(segment),
      );
      const readableContent =
        segment.readableContent == null
          ? segment.readableContent
          : prepareSegmentTextAt(
              segment.readableContent,
              segment.speaker,
              segment.sourceMessageId,
              regexSourceRole,
              `${segment.sourceSegmentIndex ?? 0}:readable`,
              depth,
              characterId,
              segmentDrawingPlace(segment, ":readable"),
            );

      if (content === segment.content && readableContent === segment.readableContent) return segment;
      return { ...segment, content, readableContent };
    },
    [prepareSegmentTextAt],
  );

  const prepareDisplaySegment = useCallback(
    (segment: NarrationSegment): NarrationSegment =>
      prepareDisplaySegmentAt(
        segment,
        segment.sourceMessageId ? messageDepthById.get(segment.sourceMessageId) : undefined,
        segment.sourceMessageId ? messageCharacterById.get(segment.sourceMessageId) : undefined,
      ),
    [messageCharacterById, messageDepthById, prepareDisplaySegmentAt],
  );

  // segmentOriginalIndices[i] = the unfiltered parseNarrationSegments index for segments[i],
  // or -1 for non-editable entries (player messages).
  const segmentOriginalIndices = useRef<number[]>([]);
  // Edit info for each segment: messageId + index to store edits, or null if not editable.
  const segmentEditInfoRef = useRef<Array<{ messageId: string; segmentIndex: number } | null>>([]);
  /** Index in segments[] where party-chat entries begin (-1 = none). */
  const partySegStartRef = useRef<number>(-1);
  /** Maps each filtered party segment position to the raw partyDialogue cutoff before trailing side/extra lines. */
  const partyLogBaseCutoffRef = useRef<number[]>([]);
  /** Maps each filtered party segment position (0-based from pStart) to
   *  the number of unfiltered partyDialogue entries to show in logs.
   *  Accounts for side/extra lines that are skipped in the VN display. */
  const partyLogCutoffRef = useRef<number[]>([]);

  const segments = useMemo(() => {
    const result: NarrationSegment[] = [];
    const origIndices: number[] = [];
    const editInfos: Array<{ messageId: string; segmentIndex: number } | null> = [];
    const sourceMessageIds: Array<string | null> = [];

    // Wheel-nav review mode: render exactly the ONE log entry the player is at.
    // Each wheel-up steps back through the flat log (one per visible segment),
    // matching the order shown in the Logs panel. Read-only — no edit overlays.
    if (pastReviewEntry) {
      if (pastReviewEntry.kind === "user") {
        result.push(pastReviewEntry.segment);
        origIndices.push(-1);
        editInfos.push(null);
        sourceMessageIds.push(pastReviewEntry.messageId);
      } else {
        result.push(
          withSegmentSource(
            pastReviewEntry.segment,
            pastReviewEntry.messageId,
            pastReviewEntry.segmentIndex,
            pastReviewEntry.role,
          ),
        );
        origIndices.push(pastReviewEntry.segmentIndex);
        editInfos.push({ messageId: pastReviewEntry.messageId, segmentIndex: pastReviewEntry.segmentIndex });
        sourceMessageIds.push(pastReviewEntry.messageId);
      }
      segmentOriginalIndices.current = origIndices;
      segmentEditInfoRef.current = editInfos;
      segmentSourceMessageIdsRef.current = sourceMessageIds;
      partySegStartRef.current = -1;
      partyLogBaseCutoffRef.current = [];
      partyLogCutoffRef.current = [];
      return result.map(prepareDisplaySegment);
    }

    // Prepend the user's action as a player dialogue segment when we're streaming or just got a response
    if (latestUserMessage?.content && latestAssistant) {
      const playerName = personaInfo?.name || "You";
      const color = personaDialogueColor;
      result.push({
        id: `${latestUserMessage.id}-player`,
        type: "dialogue",
        speaker: playerName,
        content: latestUserMessage.content,
        color,
        sourceMessageId: latestUserMessage.id,
        sourceSegmentIndex: 0,
        sourceRole: latestUserMessage.role,
      });
      origIndices.push(-1); // user message — not editable
      editInfos.push(null);
      sourceMessageIds.push(latestUserMessage.id);
    }

    if (latestAssistant) {
      // parseNarrationSegments now returns ALL segments including inline party lines.
      // Filter out side/extra — they become overlay boxes via sideLineMap.
      const allSegs = parseNarrationSegments(latestAssistant, speakerColors);
      for (let si = 0; si < allSegs.length; si++) {
        const seg = allSegs[si]!;
        if (isDeletedSegment(segmentDeletes, latestAssistant.id, si)) continue;
        if (seg.partyType === "side" || seg.partyType === "extra") continue;
        result.push(withSegmentSource(seg, latestAssistant.id, si, latestAssistant.role));
        origIndices.push(si);
        editInfos.push({ messageId: latestAssistant.id, segmentIndex: si });
        sourceMessageIds.push(latestAssistant.id);
      }
      for (const seg of fightRoundSegments(latestAssistant, localizeUi)) {
        // (the story box shows only narration and speech)
        result.push({ ...seg, type: "narration" });
        origIndices.push(-1);
        editInfos.push(null); // the Engine's own list
        sourceMessageIds.push(latestAssistant.id);
      }
    }

    // Append party dialogue lines from party-chat (separate call, still uses partyDialogue prop)
    let partyStart = -1;
    const logBaseCutoff: number[] = [];
    const logCutoff: number[] = [];
    if (partyDialogue?.length || partyChatInput) {
      partyStart = result.length;
      // Prepend the player's party-chat input as a dialogue segment
      if (partyChatInput) {
        const playerName = personaInfo?.name || "You";
        const color = personaDialogueColor;
        result.push({
          id: `party-chat-input-${result.length}`,
          type: "dialogue",
          speaker: playerName,
          content: partyChatInput,
          color,
          sourceMessageId: partyChatInputMessageId,
          sourceSegmentIndex: partyChatInputMessageId ? 0 : null,
          sourceRole: partyChatInputMessageId ? "user" : null,
        });
        origIndices.push(-1);
        editInfos.push(null); // player's own input — not editable
        sourceMessageIds.push(partyChatInputMessageId);
        // Player input maps to showing 0 partyDialogue entries in logs
        // (the log section builds its own player-input entry)
        logBaseCutoff.push(0);
        logCutoff.push(0);
      }
      // Track the party-relative edit index (0-based, excluding player input)
      let partyEditIdx = 0;
      let lastPartyCutoffIndex = -1;
      if (partyDialogue?.length) {
        for (let pdIdx = 0; pdIdx < partyDialogue.length; pdIdx++) {
          const line = partyDialogue[pdIdx]!;
          if (line.type === "side" || line.type === "extra") {
            if (lastPartyCutoffIndex >= 0) {
              logCutoff[lastPartyCutoffIndex] = pdIdx + 1;
            }
            continue;
          }
          const pcMsgId = partyChatMessageId ?? null;
          const currentPartySegmentIndex = partyEditIdx;
          const partySourceRole = pcMsgId ? (sourceMessagesById.get(pcMsgId)?.role ?? "assistant") : "assistant";
          // Remap action → plain narration
          if (line.type === "action") {
            partyEditIdx++;
            if (isDeletedSegment(segmentDeletes, pcMsgId, currentPartySegmentIndex)) continue;
            result.push({
              id: `party-action-${line.character}-${result.length}`,
              type: "narration",
              content: line.content,
              sourceMessageId: pcMsgId,
              sourceSegmentIndex: currentPartySegmentIndex,
              partyLineIndex: pdIdx,
              sourceRole: partySourceRole,
            });
            origIndices.push(-1);
            editInfos.push(pcMsgId ? { messageId: pcMsgId, segmentIndex: currentPartySegmentIndex } : null);
            sourceMessageIds.push(pcMsgId);
            logBaseCutoff.push(pdIdx + 1);
            logCutoff.push(pdIdx + 1);
            lastPartyCutoffIndex = logCutoff.length - 1;
            continue;
          }
          const color = findNamedMapValue(speakerColors, line.character);
          const isSpokenDialogue =
            line.type === "main" ||
            line.type === "whisper" ||
            line.type === "thought" ||
            line.type === "side" ||
            line.type === "extra";
          partyEditIdx++;
          if (isDeletedSegment(segmentDeletes, pcMsgId, currentPartySegmentIndex)) continue;
          result.push({
            id: `party-${line.type}-${line.character}-${result.length}`,
            type: isSpokenDialogue ? "dialogue" : "narration",
            speaker: line.character,
            sprite: line.expression,
            content: line.content,
            color,
            partyType: line.type,
            whisperTarget: line.target,
            sourceMessageId: pcMsgId,
            sourceSegmentIndex: currentPartySegmentIndex,
            partyLineIndex: pdIdx,
            sourceRole: partySourceRole,
          });
          origIndices.push(-1);
          editInfos.push(pcMsgId ? { messageId: pcMsgId, segmentIndex: currentPartySegmentIndex } : null);
          sourceMessageIds.push(pcMsgId);
          // After seeing this filtered segment, show partyDialogue entries 0..pdIdx in logs
          logBaseCutoff.push(pdIdx + 1);
          logCutoff.push(pdIdx + 1);
          lastPartyCutoffIndex = logCutoff.length - 1;
        }
      }
    }

    // Apply segment edit overlays from metadata using original unfiltered indices
    if (segmentEdits && latestAssistant) {
      for (let i = 0; i < result.length; i++) {
        const oi = origIndices[i];
        if (oi == null || oi < 0) continue;
        const edited = segmentEdits.get(`${latestAssistant.id}:${oi}`);
        if (edited) result[i] = applySegmentEditOverlay(result[i]!, edited, speakerColors);
      }
    }

    // Apply party segment edit overlays
    if (segmentEdits && partyChatMessageId) {
      for (let i = 0; i < result.length; i++) {
        const ei = editInfos[i];
        if (!ei || ei.messageId !== partyChatMessageId) continue;
        const edited = segmentEdits.get(`${partyChatMessageId}:${ei.segmentIndex}`);
        if (edited) result[i] = applySegmentEditOverlay(result[i]!, edited, speakerColors);
      }
    }

    // Apply display regex scripts and resolve macros on every segment's content
    // so downstream renderers (formatNarration / animateTextHtml) receive final text.
    for (let i = 0; i < result.length; i++) {
      result[i] = prepareDisplaySegment(result[i]!);
    }

    // Regexes and macros run after parsing and may erase an entire segment.
    // Remove that final empty step while keeping source and party indices aligned.
    for (let i = result.length - 1; i >= 0; i--) {
      const segment = result[i]!;
      if (hasVisibleGameNarrationText(segment.content) || segment.readableContent?.trim()) continue;
      // A slow regex may still give it a text.
      if (isHeldForRegex(segmentDrawingPlace(segment))) continue;
      result.splice(i, 1);
      origIndices.splice(i, 1);
      editInfos.splice(i, 1);
      sourceMessageIds.splice(i, 1);
      if (partyStart < 0) continue;
      if (i < partyStart) {
        partyStart--;
        continue;
      }
      const partyOffset = i - partyStart;
      logBaseCutoff.splice(partyOffset, 1);
      logCutoff.splice(partyOffset, 1);
    }

    segmentOriginalIndices.current = origIndices;
    segmentEditInfoRef.current = editInfos;
    segmentSourceMessageIdsRef.current = sourceMessageIds;
    partySegStartRef.current = partyStart;
    partyLogBaseCutoffRef.current = logBaseCutoff;
    partyLogCutoffRef.current = logCutoff;
    return result;
  }, [
    latestAssistant,
    pastReviewEntry,
    speakerColors,
    latestUserMessage,
    personaInfo,
    personaDialogueColor,
    partyDialogue,
    partyChatInput,
    partyChatInputMessageId,
    partyChatMessageId,
    prepareDisplaySegment,
    isHeldForRegex,
    segmentEdits,
    segmentDeletes,
    sourceMessagesById,
    localizeUi,
  ]);

  // Fast O(1) segment-id → index lookup, rebuilt only when `segments` changes.
  // The per-segment log renderers below previously each called
  // `segments.findIndex(...)`, making stacked-log rendering O(n²) in segment
  // count — the root of the #3104 game-mode freeze on long chats.
  const segmentIndexById = useMemo(() => {
    const map = new Map<string, number>();
    segments.forEach((segment, index) => map.set(segment.id, index));
    return map;
  }, [segments]);

  // Clamp activeIndex when segments shrink (e.g. new party chat clears old dialogue)
  useEffect(() => {
    if (segments.length > 0 && activeIndex >= segments.length) {
      const clamped = segments.length - 1;
      setActiveIndex(clamped);
      setVisibleChars(effectDisplayLength(segments[clamped]!.content));
    }
  }, [segments, activeIndex, setVisibleChars]);

  // Map segment index → side/extra lines that should appear with it as overlay boxes.
  // Sources: inline GM party lines (from parseNarrationSegments) + party-chat side lines.
  const sideLineMap = useMemo(() => {
    const map = new Map<number, GameSideLine[]>();

    // 1. Collect inline side/extra from GM narration
    if (latestAssistant) {
      const allSegs = parseNarrationSegments(latestAssistant, speakerColors);
      let lastMainIdx = 0;
      let mainCursor = 0;

      for (let rawIndex = 0; rawIndex < allSegs.length; rawIndex++) {
        if (isDeletedSegment(segmentDeletes, latestAssistant.id, rawIndex)) continue;
        const edited = segmentEdits?.get(`${latestAssistant.id}:${rawIndex}`);
        const seg = applySegmentEditOverlay(allSegs[rawIndex]!, edited, speakerColors);
        if (seg.partyType === "side" || seg.partyType === "extra") {
          // Attach to the last non-side segment we've seen
          const arr = map.get(lastMainIdx) ?? [];
          arr.push({
            character: seg.speaker ?? "",
            type: seg.partyType,
            content: prepareSegmentText(
              seg.content,
              seg.speaker ?? null,
              latestAssistant.id,
              latestAssistant.role,
              rawIndex,
            ),
            expression: seg.sprite,
            target: seg.whisperTarget,
            voiceSourceMessageId: latestAssistant.id,
            voiceSourceSegmentIndex: rawIndex,
            voiceSourceRole: latestAssistant.role,
          });
          map.set(lastMainIdx, arr);
        } else {
          // Find this segment in the filtered `segments` array
          for (let i = mainCursor; i < segments.length; i++) {
            if (segments[i]!.id === seg.id) {
              lastMainIdx = i;
              mainCursor = i + 1;
              break;
            }
          }
        }
      }
    }

    // 2. Collect side/extra from party-chat (partyDialogue prop)
    if (partyDialogue?.length) {
      let lastPartySegIdx = segments.length - 1;
      let partySegCursor = 0;
      let partySegmentIndex = 0;

      for (const line of partyDialogue) {
        const edit = partyChatMessageId ? segmentEdits?.get(`${partyChatMessageId}:${partySegmentIndex}`) : undefined;
        const editedCharacter = edit?.speaker?.trim() || line.character;
        const editedContent = edit?.content ?? line.content;
        if (isDeletedSegment(segmentDeletes, partyChatMessageId, partySegmentIndex)) {
          partySegmentIndex += 1;
          continue;
        }
        if (line.type === "side" || line.type === "extra") {
          const sourceRole = partyChatMessageId
            ? (sourceMessagesById.get(partyChatMessageId)?.role ?? "assistant")
            : "assistant";
          const arr = map.get(lastPartySegIdx) ?? [];
          arr.push({
            ...line,
            character: editedCharacter,
            content: prepareSegmentText(
              editedContent,
              editedCharacter,
              partyChatMessageId,
              sourceRole,
              partySegmentIndex,
            ),
            voiceSourceMessageId: partyChatMessageId,
            voiceSourceSegmentIndex: partySegmentIndex,
            voiceSourceRole: sourceRole,
          });
          map.set(lastPartySegIdx, arr);
          partySegmentIndex += 1;
        } else {
          for (let i = partySegCursor; i < segments.length; i++) {
            if (segments[i]!.id.startsWith(`party-${line.type}-${line.character}-`)) {
              lastPartySegIdx = i;
              partySegCursor = i + 1;
              break;
            }
          }
          partySegmentIndex += 1;
        }
      }
    }

    return distributeSideLinesAcrossSegments(map, segments.length);
  }, [
    latestAssistant,
    partyDialogue,
    partyChatMessageId,
    prepareSegmentText,
    segmentDeletes,
    segmentEdits,
    segments,
    speakerColors,
    sourceMessagesById,
  ]);

  // The turn starts once its slow regexes have run, as it does once its scene is prepared: typing, voices, a note's
  // text and the next step would otherwise begin on text that is about to change.
  const heldForRegex =
    segments.some(
      (segment) =>
        isHeldForRegex(segmentDrawingPlace(segment)) ||
        (segment.readableContent != null && isHeldForRegex(segmentDrawingPlace(segment, ":readable"))),
    ) ||
    [...sideLineMap.values()].some((lines) =>
      lines.some((line) =>
        isHeldForRegex(segmentTextKey(line.voiceSourceMessageId, line.voiceSourceSegmentIndex ?? 0)),
      ),
    );
  const scenePreparing = sceneIsPreparing || heldForRegex;

  // One-request dice: the inline marker (#6215)
  // The substituted number is saved bare, so the breakdown is reattached here at render
  // time and nowhere else. A record that cannot be matched to exactly one number in this
  // text is skipped: the plain number is still true, the session log still carries the
  // roll, and marking the wrong word would be worse than marking nothing.
  const describeGameDiceRoll = useCallback(
    (record: GameDicePlaceholderRecord): string => {
      const breakdown = formatGameDiceRolls(record);
      const modifier = formatGameDiceModifier(record);
      if (!modifier) {
        return localizeUi("game.dice.marker.rolled", {
          notation: record.raw,
          breakdown,
          total: record.total,
        });
      }
      const source = localizeUi(
        record.modifierSource === "skill"
          ? "game.dice.marker.sourceSkill"
          : record.modifierSource === "attribute"
            ? "game.dice.marker.sourceAttribute"
            : "game.dice.marker.sourceFlat",
      );
      return localizeUi("game.dice.marker.rolledWithModifier", {
        notation: record.raw,
        modifier,
        source,
        breakdown,
        total: record.total,
      });
    },
    [localizeUi],
  );
  const markGameDiceNumbers = useCallback(
    (content: string, message: Pick<NarrationMessage, "extra"> | null | undefined, leaveAlone: boolean): string => {
      // Left alone in two cases. A translated segment is not the text the offsets were
      // taken in, and its numbers may have been rewritten by the translator. A segment
      // still being revealed by the typewriter is cut mid-word, so a half-revealed "43"
      // reads as a standalone "4" and would take a record that rolled 4; the markers wait
      // for the reveal to finish, and the plain number is still true in the meantime.
      if (leaveAlone) return content;
      return applyGameDiceMarkers(content, readGameDicePlaceholderRecords(message), describeGameDiceRoll);
    },
    [describeGameDiceRoll],
  );

  const active = segments[activeIndex] ?? null;
  const activeDisplayLen = active ? effectDisplayLength(active.content) : 0;
  const doneTyping = !!active && visibleChars >= activeDisplayLen;
  const activeSourceMessageId = active ? segmentSourceMessageIdsRef.current[activeIndex] : null;
  const activeSourceMessage = activeSourceMessageId ? (sourceMessagesById.get(activeSourceMessageId) ?? null) : null;
  const activeTranslatedText = activeSourceMessageId ? translations[activeSourceMessageId] : undefined;
  const activeTranslationSource = activeSourceMessageId ? translationSources[activeSourceMessageId] : undefined;
  const activeIsTranslating = activeSourceMessageId ? !!translating[activeSourceMessageId] : false;
  const activeSourceSegmentIndex = active?.sourceSegmentIndex ?? 0;
  // (the list of a round's rolls is no part of the translated story)
  const activeIsStory = !!activeSourceMessage && active?.id !== fightRoundId(activeSourceMessage.id);
  const activeTranslatedSegmentText = activeIsStory
    ? getGameTranslatedSegmentText(
        activeSourceMessage,
        activeTranslatedText,
        speakerColors,
        activeSourceSegmentIndex,
        hasGameSegmentOverrides(activeSourceMessage.id, segmentEdits, segmentDeletes),
      )
    : undefined;
  const showActiveTranslationOnly =
    translationDisplayOnly &&
    !!activeSourceMessage &&
    !!activeTranslatedSegmentText &&
    !activeIsTranslating &&
    doneTyping &&
    gameTranslationMatchesMessage(activeSourceMessage, activeTranslationSource);
  const activeContent = active?.content ?? "";
  // The shown text at a reveal position; the text element calls it on each typewriter tick.
  const renderActiveHtml = useCallback(
    (position: number) =>
      animateTextHtml(
        formatNarration(
          markGameDiceNumbers(
            showActiveTranslationOnly ? activeTranslatedSegmentText! : slicePreservingEffects(activeContent, position),
            activeSourceMessage,
            showActiveTranslationOnly || !doneTyping,
          ),
          false,
        ),
        gameTextEffectsEnabled,
      ),
    [
      activeContent,
      activeSourceMessage,
      activeTranslatedSegmentText,
      doneTyping,
      gameTextEffectsEnabled,
      markGameDiceNumbers,
      showActiveTranslationOnly,
    ],
  );
  const activeCopyKey = active ? `active:${active.id}` : null;
  const activeCopyText = active ? (active.readableContent ?? stripGmTagsKeepReadables(active.content)) : "";
  const gameVoiceEnabled = Boolean(ttsConfig?.enabled && ttsConfig.autoplayGame);
  /** Lines can be voiced on demand (a play button) whenever text to speech is on, with or without autoplay. */
  const gameVoiceAvailable = Boolean(ttsConfig?.enabled);
  /** Voice keys the user asked to hear while autoplay is off; only these are generated. */
  const requestedGameVoiceKeysRef = useRef(new Set<string>());
  const playWhenReadyGameVoiceKeyRef = useRef<string | null>(null);
  const [gameVoiceRequestTick, setGameVoiceRequestTick] = useState(0);
  const gameVoiceConfigSignature = useMemo(() => buildVoiceConfigSignature(ttsConfig), [ttsConfig]);
  const normalizedGameVoiceVolume = Math.max(0, Math.min(1, gameVoiceVolume));
  const [pendingPersonaReadings, setPendingPersonaReadings] = useState<Set<string>>(() => new Set());
  const voiceChatId = latestAssistant?.chatId ?? messages[0]?.chatId;
  useEffect(() => {
    setPendingPersonaReadings(new Set());
    const onReading = (event: Event) => {
      const detail = (event as CustomEvent<TTSAutoplayVoiceDetail>).detail;
      if (!detail || detail.chatId !== voiceChatId) return;
      setPendingPersonaReadings((current) => {
        const next = new Set(current);
        if (detail.pending) next.add(detail.readingId);
        else next.delete(detail.readingId);
        return next;
      });
    };
    window.addEventListener(TTS_AUTOPLAY_VOICE_EVENT, onReading);
    return () => {
      window.removeEventListener(TTS_AUTOPLAY_VOICE_EVENT, onReading);
    };
  }, [voiceChatId]);
  const gameVoiceExternallyBlocked = voicePlaybackBlocked ?? autoPlayBlocked;
  const gameVoicePlaybackBlocked = gameVoiceExternallyBlocked || pendingPersonaReadings.size > 0;

  const cacheGameVoiceEntry = useCallback(
    (key: string, entry: GameSegmentVoiceEntry) => {
      const cache = gameVoiceCacheRef.current;
      revokeGameVoiceEntry(cache.get(key));
      cache.delete(key);
      cache.set(key, entry);

      const protectedKeys = new Set(
        [gameVoicePlayingKey, gameVoicePausedKey].filter((value): value is string => !!value),
      );
      let guard = 0;
      while (cache.size > GAME_VOICE_CACHE_MAX_ENTRIES && guard < cache.size) {
        const oldestKey = cache.keys().next().value;
        if (!oldestKey) break;
        const oldestEntry = cache.get(oldestKey);
        if (protectedKeys.has(oldestKey) && oldestEntry) {
          cache.delete(oldestKey);
          cache.set(oldestKey, oldestEntry);
          guard += 1;
          continue;
        }
        cache.delete(oldestKey);
        revokeGameVoiceEntry(oldestEntry);
      }
    },
    [gameVoicePausedKey, gameVoicePlayingKey],
  );

  const queueLogScrollTopRestore = useCallback(() => {
    const scrollTop = logScrollContainerRef.current?.scrollTop;
    if (scrollTop != null) {
      pendingLogScrollTopRef.current = scrollTop;
    }
  }, []);

  const stopGameVoicePlayback = useCallback(() => {
    gameVoiceSequenceRef.current += 1;
    queueLogScrollTopRestore();
    // Tear down every live voice element, not just the current ref — interleaved
    // playback attempts can orphan earlier elements off the single ref (#2647).
    for (const audio of gameVoiceActiveAudiosRef.current) {
      setGameVoicePlayback(null, audio);
      audio.pause();
      audio.onended = null;
      audio.onerror = null;
      audio.onplaying = null;
    }
    gameVoiceActiveAudiosRef.current.clear();
    gameVoiceAudioRef.current = null;
    setGameVoicePlayingKey(null);
    setGameVoicePausedKey(null);
  }, [queueLogScrollTopRestore]);

  const playGameVoiceKeys = useCallback(
    (keys: string[], options?: { onStarted?: (key: string) => void; onBlocked?: (key: string) => void }) => {
      const playableKeys = keys.filter((key) => {
        const entry = gameVoiceCacheRef.current.get(key);
        return entry?.status === "ready" && entry.urls.length > 0;
      });
      if (playableKeys.length === 0) return;

      audioManager.unlock();
      stopGameVoicePlayback();
      const sequence = ++gameVoiceSequenceRef.current;
      let keyIndex = 0;
      let urlIndex = 0;

      const playNext = () => {
        if (gameVoiceSequenceRef.current !== sequence) return;
        const key = playableKeys[keyIndex];
        if (!key) {
          queueLogScrollTopRestore();
          setGameVoicePlayingKey(null);
          setGameVoicePausedKey(null);
          if (gameVoiceAudioRef.current) setGameVoicePlayback(null, gameVoiceAudioRef.current);
          gameVoiceAudioRef.current = null;
          return;
        }

        const entry = gameVoiceCacheRef.current.get(key);
        if (!entry || entry.status !== "ready" || entry.urls.length === 0) {
          keyIndex += 1;
          urlIndex = 0;
          playNext();
          return;
        }

        const url = entry.urls[urlIndex];
        if (!url) {
          keyIndex += 1;
          urlIndex = 0;
          playNext();
          return;
        }

        queueLogScrollTopRestore();
        setGameVoicePlayingKey(key);
        setGameVoicePausedKey(null);
        const audio = new Audio(url);
        audio.preload = "auto";
        audioManager.setMediaElementVolume(audio, normalizedGameVoiceVolume);
        audio.muted = normalizedGameVoiceVolume <= 0;
        gameVoiceActiveAudiosRef.current.add(audio);
        gameVoiceAudioRef.current = audio;
        const blob = entry.blobs[urlIndex];
        if (blob)
          setGameVoicePlayback({
            element: audio,
            blob,
            chatId: latestAssistant?.chatId ?? null,
            characterId: findTTSCharacterIdBySpeakerName(entry.speaker, activeCharacterEntries, personaInfo),
            text: entry.chunks[urlIndex] ?? "",
          });

        let started = false;
        const markStarted = () => {
          if (started || gameVoiceSequenceRef.current !== sequence || gameVoiceAudioRef.current !== audio) return;
          started = true;
          options?.onStarted?.(key);
        };
        const markFailed = () => {
          setGameVoicePlayback(null, audio);
          gameVoiceActiveAudiosRef.current.delete(audio);
          if (gameVoiceSequenceRef.current !== sequence || gameVoiceAudioRef.current !== audio) return;
          queueLogScrollTopRestore();
          setGameVoicePlayingKey(null);
          setGameVoicePausedKey(null);
          gameVoiceAudioRef.current = null;
          options?.onBlocked?.(key);
        };

        audio.onplaying = markStarted;
        audio.onended = () => {
          setGameVoicePlayback(null, audio);
          gameVoiceActiveAudiosRef.current.delete(audio);
          if (gameVoiceSequenceRef.current !== sequence || gameVoiceAudioRef.current !== audio) return;
          urlIndex += 1;
          playNext();
        };
        audio.onerror = markFailed;
        void audio
          .play()
          .then(markStarted)
          .catch(() => {
            // Browsers can reject the play() promise (typically AbortError) when a
            // rapid re-trigger "interrupts" it, even though playback actually
            // started and continues. Dropping such a still-playing clip from the
            // tracking set would orphan it so stopGameVoicePlayback() can never
            // pause it — the clips stack and overlap (#2647). Only treat the
            // rejection as a real failure when the element is genuinely not
            // playing; otherwise treat it as a normal start.
            if (!audio.paused && !audio.ended) {
              markStarted();
              return;
            }
            markFailed();
          });
      };

      playNext();
    },
    [
      activeCharacterEntries,
      latestAssistant?.chatId,
      normalizedGameVoiceVolume,
      personaInfo,
      queueLogScrollTopRestore,
      stopGameVoicePlayback,
    ],
  );

  const playGameVoiceKey = useCallback(
    (key: string, options?: { onStarted?: (key: string) => void; onBlocked?: (key: string) => void }) =>
      playGameVoiceKeys([key], options),
    [playGameVoiceKeys],
  );

  const clearSideVoiceAutoPlayRetry = useCallback(() => {
    if (sideVoiceAutoPlayRetryTimerRef.current != null) {
      window.clearTimeout(sideVoiceAutoPlayRetryTimerRef.current);
      sideVoiceAutoPlayRetryTimerRef.current = null;
    }
    sideVoiceAutoPlayRetryPendingRef.current.clear();
  }, []);

  const scheduleSideVoiceAutoPlayRetry = useCallback((key: string) => {
    sideVoiceAutoPlayRetryPendingRef.current.add(key);
    if (sideVoiceAutoPlayRetryTimerRef.current != null) return;

    sideVoiceAutoPlayRetryTimerRef.current = window.setTimeout(() => {
      sideVoiceAutoPlayRetryTimerRef.current = null;
      sideVoiceAutoPlayRetryPendingRef.current.clear();
      setGameVoiceVersion((version) => version + 1);
    }, SIDE_VOICE_AUTOPLAY_RETRY_DELAY_MS);
  }, []);

  const pauseGameVoicePlayback = useCallback(() => {
    if (!gameVoiceAudioRef.current || !gameVoicePlayingKey || gameVoicePausedKey === gameVoicePlayingKey) return;
    gameVoiceAudioRef.current.pause();
    setGameVoicePausedKey(gameVoicePlayingKey);
  }, [gameVoicePausedKey, gameVoicePlayingKey]);

  const resumeGameVoicePlayback = useCallback(() => {
    const audio = gameVoiceAudioRef.current;
    if (!audio || !gameVoicePlayingKey || gameVoicePausedKey !== gameVoicePlayingKey) return;
    setGameVoicePausedKey(null);
    void audio.play().catch(() => {
      if (gameVoiceAudioRef.current !== audio) return;
      // An interrupted play() promise can reject while the resumed clip is genuinely playing (#2647).
      if (!audio.paused && !audio.ended) return;
      setGameVoicePlayback(null, audio);
      setGameVoicePlayingKey(null);
      setGameVoicePausedKey(null);
      gameVoiceAudioRef.current = null;
    });
  }, [gameVoicePausedKey, gameVoicePlayingKey]);

  useEffect(() => {
    const audio = gameVoiceAudioRef.current;
    if (!audio) return;
    audioManager.setMediaElementVolume(audio, normalizedGameVoiceVolume);
    audio.muted = normalizedGameVoiceVolume <= 0;
  }, [normalizedGameVoiceVolume]);

  const toggleGameVoiceKey = useCallback(
    (key: string) => {
      if (gameVoicePlayingKey === key) {
        if (gameVoicePausedKey === key) {
          resumeGameVoicePlayback();
        } else {
          pauseGameVoicePlayback();
        }
        return;
      }
      playGameVoiceKey(key);
    },
    [gameVoicePausedKey, gameVoicePlayingKey, pauseGameVoicePlayback, playGameVoiceKey, resumeGameVoicePlayback],
  );

  const restartGameVoiceKey = useCallback((key: string) => playGameVoiceKey(key), [playGameVoiceKey]);

  // A new voice or a later playback command supersedes the queued click.
  // Let any in-flight clip finish caching so the user can still replay it.
  const cancelPendingManualPlayback = useCallback(() => {
    requestedGameVoiceKeysRef.current.clear();
    playWhenReadyGameVoiceKeyRef.current = null;
  }, []);

  useLayoutEffect(() => {
    cancelPendingManualPlayback();
  }, [cancelPendingManualPlayback, gameVoiceConfigSignature]);

  const handleGameVoiceButtonClick = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>, key: string) => {
      event.preventDefault();
      event.stopPropagation();
      cancelPendingManualPlayback();
      queueLogScrollTopRestore();
      audioManager.unlock();
      if (!gameVoiceCacheRef.current.has(key) && gameVoiceIdleKeysRef.current.has(key)) {
        // Generate this line now and play it once it is ready.
        requestedGameVoiceKeysRef.current.add(key);
        playWhenReadyGameVoiceKeyRef.current = key;
        setGameVoiceRequestTick((tick) => tick + 1);
        return;
      }
      toggleGameVoiceKey(key);
    },
    [cancelPendingManualPlayback, queueLogScrollTopRestore, toggleGameVoiceKey],
  );

  const handleRestartGameVoiceButtonClick = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>, key: string) => {
      event.preventDefault();
      event.stopPropagation();
      cancelPendingManualPlayback();
      queueLogScrollTopRestore();
      audioManager.unlock();
      restartGameVoiceKey(key);
    },
    [cancelPendingManualPlayback, queueLogScrollTopRestore, restartGameVoiceKey],
  );

  const handleStopGameVoiceButtonClick = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      cancelPendingManualPlayback();
      queueLogScrollTopRestore();
      stopGameVoicePlayback();
    },
    [cancelPendingManualPlayback, queueLogScrollTopRestore, stopGameVoicePlayback],
  );

  const isAmbiguousGameSpeaker = useCallback(
    (speaker?: string | null) => isTTSSpeakerAmbiguous(speaker, activeCharacterEntries, personaInfo),
    [activeCharacterEntries, personaInfo],
  );

  const getVoiceRequestsForSegment = useCallback(
    (segment: NarrationSegment): GameSegmentVoiceRequest[] => {
      if (!ttsConfig) return [];

      const requests: GameSegmentVoiceRequest[] = [];
      const baseRequest = getGameSegmentVoiceRequest(segment, ttsConfig, gameNpcs, {
        playerSpeakerNames: playerVoiceSpeakerNames,
        persona: personaInfo,
        isAmbiguousSpeaker: isAmbiguousGameSpeaker,
      });
      if (baseRequest) requests.push(baseRequest);

      return requests;
    },
    [gameNpcs, isAmbiguousGameSpeaker, personaInfo, playerVoiceSpeakerNames, ttsConfig],
  );

  const getVoiceRequestForSideLine = useCallback(
    (segment: NarrationSegment, line: GameSideLine, index: number): GameSegmentVoiceRequest[] => {
      if (!ttsConfig) return [];
      const sideSegment: NarrationSegment = {
        id: `${segment.id}-side-voice-${index}`,
        type: "dialogue",
        speaker: line.character,
        sprite: line.expression,
        content: line.content,
        partyType: line.type,
        whisperTarget: line.target,
        sourceMessageId: line.voiceSourceMessageId ?? segment.sourceMessageId,
        sourceSegmentIndex: line.voiceSourceSegmentIndex ?? segment.sourceSegmentIndex,
        sourceRole: line.voiceSourceRole ?? "assistant",
      };
      const request = getGameSegmentVoiceRequest(sideSegment, ttsConfig, gameNpcs, {
        playerSpeakerNames: playerVoiceSpeakerNames,
        persona: personaInfo,
        isAmbiguousSpeaker: isAmbiguousGameSpeaker,
      });
      return request ? [request] : [];
    },
    [gameNpcs, isAmbiguousGameSpeaker, personaInfo, playerVoiceSpeakerNames, ttsConfig],
  );

  const getVoiceKeyForSegment = useCallback(
    (segment: NarrationSegment) => {
      if (!ttsConfig) return null;
      return getGameSegmentVoiceKeyForRequests(segment, gameVoiceConfigSignature, getVoiceRequestsForSegment(segment));
    },
    [gameVoiceConfigSignature, getVoiceRequestsForSegment, ttsConfig],
  );

  const getVoiceKeyForSideLine = useCallback(
    (segment: NarrationSegment, line: GameSideLine, index: number) => {
      if (!ttsConfig) return null;
      const requests = getVoiceRequestForSideLine(segment, line, index);
      return getGameSideLineVoiceKeyForRequests(segment, line, index, gameVoiceConfigSignature, requests);
    },
    [gameVoiceConfigSignature, getVoiceRequestForSideLine, ttsConfig],
  );

  // When a segment's content changes in-place (user edited it), snap visibleChars
  // to the full display length so the typewriter doesn't re-type the edited text.
  useEffect(() => {
    if (!active) return;
    const prev = prevActiveRef.current;
    const edited = prev.content !== undefined && prev.content !== active.content;
    // A turn whose slow regexes have run now goes on typing, unless it was all there already.
    const goesOn = prev.waitedForRegex && twRef.current.pos < effectDisplayLength(prev.content ?? "");
    if (prev.index === activeIndex && edited && !goesOn) {
      const dispLen = effectDisplayLength(active.content);
      setVisibleChars(dispLen);
      twRef.current.pos = dispLen;
    }
    prevActiveRef.current = {
      index: activeIndex,
      content: active.content,
      waitedForRegex: isWaitingForRegex(segmentDrawingPlace(active)),
    };
  }, [active, activeIndex, isWaitingForRegex, setVisibleChars]);

  useLayoutEffect(() => {
    if (!active || editingContent !== null || messageOffset > 0 || !isPhoneWindowLayout()) return;
    const scrollEl = activeSegmentScrollRef.current;
    if (!scrollEl) return;

    let frame = 0;
    const follow = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        scrollEl.scrollTop = scrollEl.scrollHeight;
      });
    };
    follow();
    // The text grows on typewriter ticks without a render here: keep its end in view.
    const unsubscribe = typewriterPosition.subscribe(follow);
    return () => {
      unsubscribe();
      window.cancelAnimationFrame(frame);
    };
  }, [active, activeIndex, editingContent, messageOffset, visibleChars, typewriterPosition]);

  const activeCanEditSegment = !!(
    doneTyping &&
    onEditSegment &&
    editingContent === null &&
    segmentEditInfoRef.current[activeIndex] != null
  );
  // New layout on phones: holding the text box opens the message sheet, with Edit, Copy, Branch and Translate, as a
  // held chat message does. The row under the box keeps Edit to wider screens (QC panel 8, V-58).
  const overhaulMobile = useOverhaulMobile();
  const [holdSheetOpen, setHoldSheetOpen] = useState(false);
  const openHoldSheet = useCallback(() => setHoldSheetOpen(true), []);
  const holdProps = useLongPress(openHoldSheet, overhaulMobile && editingContent === null && !!active);
  const handleMobileSegmentPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLElement>, segment: NarrationSegment) => {
      if (!activeCanEditSegment || editingContent !== null || !isPhoneWindowLayout() || event.pointerType === "mouse") {
        mobileSegmentPointerStartRef.current = null;
        return;
      }
      mobileSegmentPointerStartRef.current = { segmentId: segment.id, x: event.clientX, y: event.clientY };
    },
    [activeCanEditSegment, editingContent],
  );

  const handleMobileSegmentTapToEdit = useCallback(
    (event: ReactPointerEvent<HTMLElement>, segment: NarrationSegment) => {
      if (!activeCanEditSegment || editingContent !== null || !isPhoneWindowLayout()) return;
      if (event.pointerType === "mouse") return;

      const pointerStart = mobileSegmentPointerStartRef.current;
      mobileSegmentPointerStartRef.current = null;
      if (
        !pointerStart ||
        pointerStart.segmentId !== segment.id ||
        Math.abs(event.clientX - pointerStart.x) > 10 ||
        Math.abs(event.clientY - pointerStart.y) > 10
      ) {
        return;
      }

      const now = window.performance.now();
      const previousTap = lastMobileSegmentTapRef.current;
      lastMobileSegmentTapRef.current = { segmentId: segment.id, time: now };
      if (previousTap?.segmentId === segment.id && now - previousTap.time < 420) {
        event.preventDefault();
        setEditingContent(segment.content);
        lastMobileSegmentTapRef.current = null;
      }
    },
    [activeCanEditSegment, editingContent],
  );
  const narrationComplete =
    !isStreaming && !scenePreparing && segments.length > 0 && activeIndex === segments.length - 1 && doneTyping;
  const activeSegmentAnchor = active ? narrationSegmentAnchorKey(active) : null;
  const segmentAnchorSignature = useMemo(() => segments.map(narrationSegmentAnchorKey).join("|"), [segments]);
  const activeSegmentAnchorRef = useRef<{ key: string; index: number; sourceMessageId: string | null } | null>(null);

  useLayoutEffect(() => {
    const previous = activeSegmentAnchorRef.current;
    if (!previous || segments.length === 0) return;

    const matchingIndex = segments.findIndex((segment) => narrationSegmentAnchorKey(segment) === previous.key);
    if (matchingIndex >= 0 && matchingIndex !== activeIndex) {
      setActiveIndex(matchingIndex);
      return;
    }

    const sameSourceStillVisible =
      !!previous.sourceMessageId && segments.some((segment) => segment.sourceMessageId === previous.sourceMessageId);
    if (matchingIndex < 0 && sameSourceStillVisible) {
      const fallbackIndex = Math.min(previous.index, segments.length - 1);
      if (fallbackIndex !== activeIndex) setActiveIndex(fallbackIndex);
    }
    // This should only react to segment-list mutations. Active-index changes from
    // normal reading/navigation update the anchor in the next effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [segmentAnchorSignature]);

  useLayoutEffect(() => {
    activeSegmentAnchorRef.current = activeSegmentAnchor
      ? {
          key: activeSegmentAnchor,
          index: activeIndex,
          sourceMessageId: active?.sourceMessageId ?? null,
        }
      : null;
  }, [active?.sourceMessageId, activeIndex, activeSegmentAnchor]);

  const revealSegmentFully = useCallback(
    (index: number) => {
      if (segments.length === 0) return false;
      const targetIndex = Math.max(0, Math.min(index, segments.length - 1));
      const segment = segments[targetIndex];
      if (!segment) return false;
      const displayLength = effectDisplayLength(segment.content);
      setActiveIndex(targetIndex);
      setVisibleChars(displayLength);
      twRef.current.pos = displayLength;
      activeSegmentAnchorRef.current = {
        key: narrationSegmentAnchorKey(segment),
        index: targetIndex,
        sourceMessageId: segment.sourceMessageId ?? null,
      };
      return true;
    },
    [segments, setVisibleChars],
  );

  const prepareLogDeleteNavigation = useCallback(
    (deletedLogKey: string, liveSegmentIndex: number) => {
      const deletedLogIndex = flatLogEntries.findIndex((entry) => getFlatLogEntryKey(entry) === deletedLogKey);

      if (messageOffset > 0 && pastReviewEntry) {
        const currentKey = getFlatLogEntryKey(pastReviewEntry);
        const currentLogIndex = flatLogEntries.findIndex((entry) => getFlatLogEntryKey(entry) === currentKey);
        // Deleting a newer entry shifts offsets. Step forward only for that case
        // so the currently viewed beat stays selected. Deleting the selected beat
        // itself keeps the offset, which naturally lands on the previous beat.
        if (deletedLogIndex > currentLogIndex && currentLogIndex >= 0) {
          onStepForward?.();
        }
        return;
      }

      if (messageOffset !== 0 || liveSegmentIndex < 0 || liveSegmentIndex !== activeIndex) return;
      if (liveSegmentIndex > 0 && revealSegmentFully(liveSegmentIndex - 1)) return;
      if (deletedLogIndex <= 0) return;

      // Deleting the first visible beat of the current turn should still land on
      // the previous chronological log beat, even when that beat is in the prior turn.
      onSetReviewOffset?.(Math.max(0, flatLogEntries.length - deletedLogIndex - 1));
    },
    [
      activeIndex,
      flatLogEntries,
      getFlatLogEntryKey,
      messageOffset,
      onSetReviewOffset,
      onStepForward,
      pastReviewEntry,
      revealSegmentFully,
    ],
  );

  // Notify parent about narration completion state. While reviewing the past via
  // wheel-nav, the past message will look "complete" — but it's not the present, so
  // suppress the notification to keep the parent's narrationDone state honest.
  // Pass the active assistant turn key so the parent can reject completion from
  // another message or swipe.
  const narrationKey = latestAssistant ? `${latestAssistant.id}:${latestAssistant.activeSwipeIndex ?? 0}` : null;
  useEffect(() => {
    if (messageOffset > 0) return;
    onNarrationComplete?.(narrationComplete, narrationKey);
  }, [messageOffset, narrationComplete, narrationKey, onNarrationComplete]);

  // Build log entries from the LAST scene — includes party chat & player action.
  // Entries are stored chronologically (oldest first, newest last).
  // The modal auto-scrolls to the bottom so the user sees the most recent content.
  // Past messages do not depend on the reading position, so their finished entries are kept per message
  // and only a changed message is parsed, edited and run through macros and regex scripts again. Only
  // the current scene and the party chat are rebuilt as the player steps through it.
  const [logEntryMemo] = useState(() => new MessageMemo<NarrationMessage, LogEntry | null>());
  const logEntries = useMemo(() => {
    const entries: LogEntry[] = [];
    const prepareEntry = (msg: NarrationMessage, segments: NarrationSegment[]): LogEntry | null => {
      if (segments.length === 0) return null;
      const depth = messageDepthById.get(msg.id);
      return {
        messageId: msg.id,
        segments: segments.map((segment) => prepareDisplaySegmentAt(segment, depth, msg.characterId ?? null)),
      };
    };
    const buildPastEntry = (msg: NarrationMessage): LogEntry | null => {
      // Include user messages as player dialogue in logs
      if (msg.role === "user") {
        const playerName = personaInfo?.name || "You";
        const color = personaDialogueColor;
        return prepareEntry(msg, [
          {
            id: `${msg.id}-player-log`,
            type: "dialogue",
            speaker: playerName,
            content: msg.content,
            color,
            sourceMessageId: msg.id,
            sourceSegmentIndex: 0,
            sourceRole: msg.role,
          },
        ]);
      }

      if (msg.role === "system") {
        return prepareEntry(msg, [
          {
            id: `${msg.id}-system-log`,
            type: "system",
            content: msg.content,
            sourceMessageId: msg.id,
            sourceSegmentIndex: 0,
            sourceRole: msg.role,
          },
        ]);
      }

      // Past scenes: include ALL segments (narration, dialogue, party chat)
      const segs = parseNarrationSegments(msg, speakerColors);
      const skillCheckSegs = formatSkillCheckLogContent(msg, localizeUi);
      // Apply segment edit overlays
      if (segmentEdits) {
        for (let si = 0; si < segs.length; si++) {
          const edited = segmentEdits.get(`${msg.id}:${si}`);
          if (edited) segs[si] = applySegmentEditOverlay(segs[si]!, edited, speakerColors);
        }
      }
      const visibleSegs: NarrationSegment[] = [];
      for (const seg of skillCheckSegs) {
        visibleSegs.push({ ...seg, sourceMessageId: msg.id, sourceRole: msg.role });
      }
      for (let si = 0; si < segs.length; si++) {
        if (isDeletedSegment(segmentDeletes, msg.id, si)) continue;
        visibleSegs.push(withSegmentSource(segs[si]!, msg.id, si, msg.role));
      }
      visibleSegs.push(...fightRoundSegments(msg, localizeUi));
      return prepareEntry(msg, visibleSegs);
    };

    logEntryMemo.begin([
      prepareDisplaySegmentAt,
      speakerColors,
      segmentEdits,
      segmentDeletes,
      personaInfo,
      personaDialogueColor,
      localizeUi,
      usesDepthRange,
    ]);
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i]!;
      if (!isVisibleGameMessage(msg)) continue;

      // Skip the party-chat message that's already rendered by the partyDialogue section
      // to avoid doubling it in the logs (the DB message + live partyDialogue state).
      // Also skip the user message immediately before it (the player's party-chat input).
      if (partyChatMessageId && msg.id === partyChatMessageId) continue;
      if (
        partyChatMessageId &&
        partyChatInput &&
        msg.role === "user" &&
        i + 1 < messages.length &&
        messages[i + 1]!.id === partyChatMessageId
      )
        continue;

      if (msg.role === "user") {
        if (!showUserMessages || !msg.content.trim()) continue;
        if (isSyntheticGameStartMessage(msg)) continue;
      } else if (msg.role === "system") {
        if (!msg.content.trim()) continue;
      } else if (msg.role !== "assistant" && msg.role !== "narrator") {
        continue;
      }

      if (latestAssistant && msg.id === latestAssistant.id) {
        // Current scene: include already-read segments + current active segment
        const allSegs = parseNarrationSegments(msg, speakerColors);
        const skillCheckSegs = formatSkillCheckLogContent(msg, localizeUi);
        // Apply segment edit overlays
        if (segmentEdits) {
          for (let si = 0; si < allSegs.length; si++) {
            const edited = segmentEdits.get(`${msg.id}:${si}`);
            if (edited) allSegs[si] = applySegmentEditOverlay(allSegs[si]!, edited, speakerColors);
          }
        }
        // Find the active segment by ID in the unfiltered list so side/extra offsets don't skew the slice
        const activeSeg = segments[activeIndex];
        const activeSegId = activeSeg?.id;
        let readUpTo = activeSeg?.sourceRole === "user" ? 0 : allSegs.length; // fallback: show all unless active is player action
        if (activeSegId) {
          const idx = allSegs.findIndex((s) => s.id === activeSegId);
          if (idx >= 0) {
            readUpTo = idx + 1;
            if (doneTyping) {
              while (readUpTo < allSegs.length && allSegs[readUpTo]!.partyType === "side") {
                readUpTo += 1;
              }
            }
          }
        }
        const currentSegs: NarrationSegment[] = [];
        for (const seg of skillCheckSegs) {
          currentSegs.push({ ...seg, sourceMessageId: msg.id, sourceRole: msg.role });
        }
        for (let si = 0; si < Math.min(readUpTo, allSegs.length); si++) {
          if (isDeletedSegment(segmentDeletes, msg.id, si)) continue;
          currentSegs.push(withSegmentSource(allSegs[si]!, msg.id, si, msg.role));
        }
        // (once the story of it is read)
        const roundAt = segments.findIndex(({ id }) => id === fightRoundId(msg.id));
        if (roundAt >= 0 && roundAt <= activeIndex) currentSegs.push(...fightRoundSegments(msg, localizeUi));
        const entry = prepareEntry(msg, currentSegs);
        if (entry) entries.push(entry);
        continue;
      }

      const entry = logEntryMemo.get(msg, usesDepthRange ? [messageDepthById.get(msg.id)] : [], () =>
        buildPastEntry(msg),
      );
      if (entry) entries.push(entry);
    }
    logEntryMemo.end();

    // Append party dialogue lines (separate party-chat call) as their own entry at the end (newest)
    if (partyDialogue?.length || partyChatInput) {
      const partySegs: NarrationSegment[] = [];
      const partySourceRole = partyChatMessageId
        ? (sourceMessagesById.get(partyChatMessageId)?.role ?? "assistant")
        : "assistant";

      // Prepend the player's party-chat input
      if (partyChatInput) {
        const playerName = personaInfo?.name || "You";
        const color = personaDialogueColor;
        partySegs.push({
          id: "party-log-player-input",
          type: "dialogue" as const,
          speaker: playerName,
          content: partyChatInput,
          color,
          sourceMessageId: partyChatInputMessageId,
          sourceSegmentIndex: partyChatInputMessageId ? 0 : null,
          sourceRole: partyChatInputMessageId ? "user" : null,
        });
      }

      if (partyDialogue?.length) {
        let partySegmentIndex = 0;
        for (const [idx, line] of partyDialogue.entries()) {
          // Remap action → plain narration
          if (line.type === "action") {
            partySegs.push({
              id: `party-log-action-${line.character}-${idx}`,
              type: "narration" as const,
              content: line.content,
              sourceMessageId: partyChatMessageId,
              sourceSegmentIndex: partyChatMessageId ? partySegmentIndex : null,
              partyLineIndex: idx,
              sourceRole: partySourceRole,
            });
            partySegmentIndex += 1;
            continue;
          }
          const color = findNamedMapValue(speakerColors, line.character);
          const isSpoken =
            line.type === "main" ||
            line.type === "whisper" ||
            line.type === "thought" ||
            line.type === "side" ||
            line.type === "extra";
          partySegs.push({
            id: `party-log-${line.type}-${line.character}-${idx}`,
            type: isSpoken ? ("dialogue" as const) : ("narration" as const),
            speaker: line.character,
            sprite: line.expression,
            content: line.content,
            color,
            partyType: line.type,
            whisperTarget: line.target,
            sourceMessageId: partyChatMessageId,
            sourceSegmentIndex: partyChatMessageId ? partySegmentIndex : null,
            partyLineIndex: idx,
            sourceRole: partySourceRole,
          });
          partySegmentIndex += 1;
        }
      }

      if (segmentEdits && partyChatMessageId) {
        for (let si = 0; si < partySegs.length; si++) {
          const seg = partySegs[si]!;
          if (seg.sourceMessageId !== partyChatMessageId || seg.sourceSegmentIndex == null) continue;
          const edited = segmentEdits.get(`${partyChatMessageId}:${seg.sourceSegmentIndex}`);
          if (edited) partySegs[si] = applySegmentEditOverlay(seg, edited, speakerColors);
        }
      }

      // Only show party segments up to the currently viewed segment.
      // Uses a cutoff map computed in the segments memo to correctly handle
      // side/extra lines that are filtered from VN display but kept in logs.
      const pStart = partySegStartRef.current;
      const cutoffs = partyLogCutoffRef.current;
      let partyReadUpTo = partySegs.length;
      if (pStart >= 0) {
        if (activeIndex < pStart) {
          partyReadUpTo = 0; // haven't reached party segments yet
        } else {
          const offset = activeIndex - pStart; // 0-based position within party segments
          const baseCutoffs = partyLogBaseCutoffRef.current;
          // cutoffs[offset] = number of raw partyDialogue entries to include
          const cutoffSource = doneTyping ? cutoffs : baseCutoffs;
          const dialogueCutoff = offset < cutoffSource.length ? cutoffSource[offset]! : (partyDialogue?.length ?? 0);
          // partySegs = [playerInput?] + partyDialogue entries
          const inputOffset = partyChatInput ? 1 : 0;
          partyReadUpTo = Math.min(partySegs.length, inputOffset + dialogueCutoff);
        }
      }
      const visiblePartySegs = partySegs
        .slice(0, partyReadUpTo)
        .filter((seg) => !isDeletedSegment(segmentDeletes, seg.sourceMessageId, seg.sourceSegmentIndex));

      if (visiblePartySegs.length > 0) {
        const pcMsgId = partyChatMessageId ?? "party-chat";
        entries.push({ messageId: pcMsgId, segments: visiblePartySegs.map(prepareDisplaySegment) });
      }
    }

    return entries;
  }, [
    messages,
    latestAssistant,
    speakerColors,
    activeIndex,
    segments,
    showUserMessages,
    personaInfo,
    personaDialogueColor,
    partyChatInput,
    partyChatInputMessageId,
    partyChatMessageId,
    partyDialogue,
    prepareDisplaySegment,
    prepareDisplaySegmentAt,
    messageDepthById,
    usesDepthRange,
    logEntryMemo,
    segmentEdits,
    segmentDeletes,
    sourceMessagesById,
    doneTyping,
    localizeUi,
  ]);
  // Messages per page 0 loads a chat's whole history, but a Session Log built on every entry at once
  // took seconds on a long game. It opens on the newest page; Older, All and scrolling up reach the rest.
  const logPageSize = Math.max(1, messagesPerPage > 0 ? messagesPerPage : DEFAULT_LOG_PAGE_SIZE);
  const [visibleLogCount, setVisibleLogCount] = useState(logPageSize);
  useEffect(() => {
    if (!logsOpen) return;
    setVisibleLogCount(logPageSize);
    logScrolledRef.current = false;
  }, [logPageSize, logsOpen]);
  const visibleLogEntries = useMemo(
    () => logEntries.slice(Math.max(0, logEntries.length - visibleLogCount)),
    [logEntries, visibleLogCount],
  );
  const hiddenLogCount = Math.max(0, logEntries.length - visibleLogEntries.length);
  const captureLogScrollAnchor = useCallback(() => {
    const container = logScrollContainerRef.current;
    if (!container) return;
    const containerTop = container.getBoundingClientRect().top;
    const rows = Array.from(container.querySelectorAll<HTMLElement>("[data-log-anchor-key]"));
    const anchorRow = rows.find((row) => row.getBoundingClientRect().bottom >= containerTop + 8) ?? rows[0] ?? null;
    const key = anchorRow?.dataset.logAnchorKey;
    pendingLogScrollAnchorRef.current =
      anchorRow && key
        ? {
            key,
            offsetTop: anchorRow.getBoundingClientRect().top - containerTop,
            scrollTop: container.scrollTop,
          }
        : { key: "", offsetTop: 0, scrollTop: container.scrollTop };
  }, []);
  const sessionHistoryTokens = useMemo(() => estimateGameSessionHistoryTokens(messages), [messages]);
  const loadOlderLogs = useCallback(() => {
    setVisibleLogCount((current) => Math.min(logEntries.length, current + logPageSize));
  }, [logEntries.length, logPageSize]);
  const showAllLogs = useCallback(() => {
    setVisibleLogCount(logEntries.length);
  }, [logEntries.length]);

  useLayoutEffect(() => {
    if (!logsOpen) return;
    const anchor = pendingLogScrollAnchorRef.current;
    if (!anchor) return;
    pendingLogScrollAnchorRef.current = null;
    const container = logScrollContainerRef.current;
    if (!container) return;

    requestAnimationFrame(() => {
      const currentContainer = logScrollContainerRef.current;
      if (!currentContainer) return;
      const containerTop = currentContainer.getBoundingClientRect().top;
      const rows = Array.from(currentContainer.querySelectorAll<HTMLElement>("[data-log-anchor-key]"));
      const row = anchor.key ? rows.find((candidate) => candidate.dataset.logAnchorKey === anchor.key) : null;
      if (!row) {
        currentContainer.scrollTop = Math.min(anchor.scrollTop, currentContainer.scrollHeight);
        return;
      }
      currentContainer.scrollTop += row.getBoundingClientRect().top - containerTop - anchor.offsetTop;
    });
  }, [logsOpen, visibleLogEntries]);

  useLayoutEffect(() => {
    if (!logsOpen) return;
    const scrollTop = pendingLogScrollTopRef.current;
    if (scrollTop == null) return;
    pendingLogScrollTopRef.current = null;
    const container = logScrollContainerRef.current;
    if (!container) return;
    container.scrollTop = Math.min(scrollTop, container.scrollHeight);
  }, [gameVoicePlayingKey, logsOpen]);

  const stackedLogEntries = useMemo(() => {
    if (!useStackedLogDisplay) return [];

    const activeCompanionSideLines = active ? (sideLineMap.get(activeIndex) ?? EMPTY_GAME_SIDE_LINES) : [];
    const activeCompanionSignatures = new Set(
      activeCompanionSideLines.map((line) => `${line.type}|${line.character}|${line.target ?? ""}|${line.content}`),
    );
    const activeSourceMessageId = active?.sourceMessageId ?? null;

    return logEntries
      .map((entry) => ({
        ...entry,
        segments: entry.segments.filter((seg) => {
          if (seg.id === active?.id) return false;
          const sameSource =
            !activeSourceMessageId || !seg.sourceMessageId || seg.sourceMessageId === activeSourceMessageId;
          if (
            sameSource &&
            seg.partyType &&
            activeCompanionSignatures.has(
              `${seg.partyType}|${seg.speaker ?? ""}|${seg.whisperTarget ?? ""}|${seg.content}`,
            )
          ) {
            return false;
          }
          return true;
        }),
      }))
      .filter((entry) => entry.segments.length > 0);
  }, [active, activeIndex, logEntries, sideLineMap, useStackedLogDisplay]);
  const stackedLogFingerprint = useMemo(
    () =>
      stackedLogEntries.map((entry) => `${entry.messageId}:${entry.segments.map((seg) => seg.id).join(",")}`).join("|"),
    [stackedLogEntries],
  );

  useEffect(() => {
    if (!useStackedLogDisplay || !logsOpen) return;
    setLogsOpen(false);
    setEditingLogSeg(null);
    logScrolledRef.current = false;
  }, [logsOpen, useStackedLogDisplay]);

  useEffect(() => {
    if (useStackedLogDisplay) setStackedLogPinned(true);
  }, [useStackedLogDisplay]);

  const holdStackedLogHeightForDelete = useCallback(() => {
    const shell = stackedLogShellRef.current;
    if (!shell) return;

    const measuredHeight = Math.ceil(shell.getBoundingClientRect().height);
    if (measuredHeight <= 0) return;

    setStackedLogHeldHeight(measuredHeight);
    if (stackedLogHeightHoldTimerRef.current !== null) {
      window.clearTimeout(stackedLogHeightHoldTimerRef.current);
    }

    const scrollEl = stackedLogRef.current;
    const scrollTop = scrollEl?.scrollTop ?? null;
    window.requestAnimationFrame(() => {
      if (scrollTop == null || !scrollEl) return;
      scrollEl.scrollTop = Math.min(scrollTop, scrollEl.scrollHeight);
    });

    stackedLogHeightHoldTimerRef.current = window.setTimeout(() => {
      stackedLogHeightHoldTimerRef.current = null;
      setStackedLogHeldHeight(null);
    }, 320);
  }, []);

  useEffect(() => {
    return () => {
      if (stackedLogHeightHoldTimerRef.current !== null) {
        window.clearTimeout(stackedLogHeightHoldTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!useStackedLogDisplay || !stackedLogPinned) return;
    const el = stackedLogRef.current;
    if (!el) return;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
  }, [stackedLogFingerprint, stackedLogPinned, useStackedLogDisplay]);

  // Report active speaker to parent for sprite viewport
  // Guard against infinite re-render: skip callback if the resolved speaker hasn't changed,
  // even when dependency refs churn (e.g. unstable speakerAvatarInfos from store).
  const lastReportedSpeakerRef = useRef<string | null>(null);
  useEffect(() => {
    if (!onActiveSpeakerChange) return;

    const next =
      !active || active.type !== "dialogue" || !active.speaker
        ? null
        : (() => {
            const avatar = findNamedMapValue(speakerAvatarInfos, active.speaker);
            if (avatar) return { name: active.speaker, avatarUrl: avatar.url, expression: active.sprite };
            const sprites = findSpeakerSprites(spriteMap, linkedSpriteMap, active.speaker);
            const expressionSprites = sprites?.filter((sprite) => !sprite.expression.toLowerCase().startsWith("full_"));
            const sprite = expressionSprites?.length
              ? resolveSpriteExpression(expressionSprites, active.sprite ?? "neutral")
              : null;
            if (sprite) return { name: active.speaker, avatarUrl: sprite.url, expression: active.sprite };
            // A speaker with full-body sprites only, such as an NPC without a portrait, still gets their sprite.
            return sprites?.some((each) => each.expression.toLowerCase().startsWith("full_"))
              ? { name: active.speaker, avatarUrl: "", expression: active.sprite }
              : null;
          })();

    // Composite key catches legitimate expression/avatar changes, not just name
    const nextKey = next ? `${next.name}|${next.expression ?? ""}|${next.avatarUrl ?? ""}` : null;
    if (nextKey === lastReportedSpeakerRef.current) return;
    lastReportedSpeakerRef.current = nextKey;
    onActiveSpeakerChange(next);
  }, [active, speakerAvatarInfos, spriteMap, linkedSpriteMap, onActiveSpeakerChange]);

  // Avatars show the line on screen with the Game Master's expression for it (not while reviewing past turns).
  useEffect(() => {
    if (messageOffset !== 0) return;
    const key = active ? getVoiceKeyForSegment(active) : null;
    const entry = key ? gameVoiceCacheRef.current.get(key) : null;
    publishAvatarGameLine(latestAssistant?.chatId ?? null, active, {
      expected:
        gameVoiceEnabled &&
        !!key &&
        (entry?.status === "ready" || (!disableVoiceGeneration && entry?.status !== "error")),
      pending: gameVoiceEnabled && !!key && (!entry || entry.status === "loading") && !disableVoiceGeneration,
    });
  }, [
    active,
    disableVoiceGeneration,
    gameVoiceEnabled,
    gameVoiceVersion,
    getVoiceKeyForSegment,
    latestAssistant?.chatId,
    messageOffset,
  ]);

  // How many segments are prepended before the actual GM narration segments
  const playerSegmentOffset = latestUserMessage?.content && latestAssistant ? 1 : 0;

  const restoredRef = useRef(false);
  const restoredChatIdRef = useRef<string | null>(null);
  // Reopening a game lands on the end of the latest turn with the input ready, not on its first
  // segment; replaying the turn is offered instead. While set, segments that arrive late (party
  // dialogue restored asynchronously) keep the box on the newest one.
  const resumeAtEndRef = useRef(false);
  const [replayOffered, setReplayOffered] = useState(false);
  const lastNarrationKeyRef = useRef<string | undefined>(undefined);
  const segmentChangeReady = useRef(false);
  const segmentEnterReady = useRef(false);
  const narrationMessageChanged = Boolean(narrationKey && narrationKey !== lastNarrationKeyRef.current);
  const gameInstantTextReveal = useUIStore((s) => s.gameInstantTextReveal);
  const reduceAmbientEffects = useReducedAmbientEffects();
  const revealTextInstantly = gameInstantTextReveal || reduceAmbientEffects;
  const gameTextSpeed = useUIStore((s) => s.gameTextSpeed);
  const gameAutoPlayDelay = useUIStore((s) => s.gameAutoPlayDelay);
  const chatFontColor = useUIStore(selectChatFontColor);
  const chatFontSize = useUIStore((s) => s.chatFontSize);
  const gameAvatarScale = useUIStore((s) => s.gameAvatarScale);
  const narrationFontStyle = useMemo<CSSProperties>(() => ({ fontSize: `${chatFontSize}px` }), [chatFontSize]);
  const narrationStyle = useMemo<CSSProperties>(
    () =>
      chatFontColor
        ? { ...narrationFontStyle, color: `var(--mari-chat-resolved-text, ${chatFontColor})` }
        : narrationFontStyle,
    [chatFontColor, narrationFontStyle],
  );
  const gameAvatarScaleStyle = useMemo<CSSProperties>(
    () => ({ "--game-avatar-scale": gameAvatarScale }) as CSSProperties,
    [gameAvatarScale],
  );
  const [autoPlay, setAutoPlay] = useState(false);

  const getSegmentStartVisibleChars = useCallback(
    (index: number) => {
      const segment = segments[index];
      if (!segment || !revealTextInstantly || directionsActive || scenePreparing) return 0;
      return effectDisplayLength(segment.content);
    },
    [segments, revealTextInstantly, directionsActive, scenePreparing],
  );

  useEffect(() => {
    // React to a new message or saved swipe (not content changes during streaming).
    // Ignore transient null states (e.g. during React Query refetch) — keep existing ref.
    if (!latestAssistant?.id || !narrationKey) return;
    if (narrationKey === lastNarrationKeyRef.current) return;

    // Don't reset narration while streaming — wait until the full message arrives.
    // This prevents the snap-back to segment 0 mid-stream.
    if (isStreaming) return;

    lastNarrationKeyRef.current = narrationKey;

    const currentChatId = latestAssistant.chatId ?? null;
    const firstNarrationForChat = restoredChatIdRef.current !== currentChatId;
    const shouldRestorePosition = hasStoredNarrationPosition && firstNarrationForChat && segments.length > 0;
    if (shouldRestorePosition) {
      // Jump to the saved segment index. A stale out-of-range cursor must restart
      // rather than silently completing a shorter swipe.
      restoredRef.current = true;
      restoredChatIdRef.current = currentChatId;
      resumeAtEndRef.current = true;
      const targetIdx = segments.length - 1;
      setReplayOffered(targetIdx > playerSegmentOffset);
      setActiveIndex(targetIdx);
      setVisibleChars(effectDisplayLength(segments[targetIdx]!.content));
      // Allow persistence and segment-enter AFTER the restore state settles
      requestAnimationFrame(() => {
        segmentChangeReady.current = true;
        segmentEnterReady.current = true;
      });
      return;
    }
    restoredChatIdRef.current = currentChatId;
    resumeAtEndRef.current = false;
    setReplayOffered(false);
    setActiveIndex(playerSegmentOffset);
    setVisibleChars(getSegmentStartVisibleChars(playerSegmentOffset));
    // Clear the restore flag once we've advanced to a new message so the
    // "segments grow after restore" effect below no longer snaps back to the
    // stale saved index when segments rebuild for the new scene.
    restoredRef.current = false;
    // For non-restore (new message), enable persistence and enter immediately
    segmentChangeReady.current = true;
    segmentEnterReady.current = true;
  }, [
    setVisibleChars,
    narrationKey,
    latestAssistant?.id,
    latestAssistant?.chatId,
    isStreaming,
    hasStoredNarrationPosition,
    restoredSegmentIndex,
    segments,
    playerSegmentOffset,
    getSegmentStartVisibleChars,
  ]);

  // When segments grow after restore (e.g. party dialogue restored asynchronously),
  // jump to the exact saved segment index if it's now in bounds.
  useEffect(() => {
    if (!restoredRef.current || !latestAssistant?.id) return;
    if (resumeAtEndRef.current) {
      const lastIdx = segments.length - 1;
      if (lastIdx < 0 || activeIndex === lastIdx) return;
      setActiveIndex(lastIdx);
      setVisibleChars(effectDisplayLength(segments[lastIdx]!.content));
      return;
    }
    if (restoredSegmentIndex == null || restoredSegmentIndex < 0) return;
    if (restoredSegmentIndex >= segments.length) return; // still not enough segments
    if (activeIndex === restoredSegmentIndex) return; // already there
    setActiveIndex(restoredSegmentIndex);
    setVisibleChars(effectDisplayLength(segments[restoredSegmentIndex]!.content));
  }, [segments.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Persist segment index changes (skip until restore has settled or first message processed).
  // Suppress while reviewing the past via wheel-nav so the saved present-position isn't
  // clobbered by the activeIndex jumps we make on offset transitions.
  useEffect(() => {
    if (!segmentChangeReady.current) return;
    if (messageOffset > 0) return;
    onSegmentChange?.(activeIndex);
  }, [activeIndex, messageOffset, onSegmentChange]);

  // Notify parent before paint when the active segment changes so segment-tied
  // directions can pause the typewriter before its first visible character.
  useLayoutEffect(() => {
    if (!segmentEnterReady.current) return;
    if (!onSegmentEnter) return;
    const activeSegment = segments[activeIndex];
    if (!activeSegment) return;
    // Scene analysis keys segmentEffects to the assistant message's original
    // segment indices. Use the source segment index rather than the flattened
    // viewer position so later effects still line up after filtering or
    // injecting display-only segments.
    if (activeSegment.sourceMessageId !== latestAssistant?.id) return;
    if (activeSegment.sourceSegmentIndex == null || activeSegment.sourceSegmentIndex < 0) return;
    onSegmentEnter(activeSegment.sourceSegmentIndex);
  }, [activeIndex, latestAssistant?.id, onSegmentEnter, segments]);

  // Trigger readable overlay when the typewriter finishes a readable segment
  const readableFiredRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (narrationMessageChanged) return;
    if (scenePreparing) return;
    if (!active || active.type !== "readable" || !active.readableContent || !onReadable) return;
    if (readableFiredRef.current.has(active.id)) return;
    const dispLen = effectDisplayLength(active.content);
    if (visibleChars < dispLen) return;
    readableFiredRef.current.add(active.id);
    onReadable({
      type: active.readableType ?? "note",
      content: active.readableContent,
      sourceMessageId: active.sourceMessageId,
      sourceSegmentIndex: active.sourceSegmentIndex,
    });
  }, [active, narrationMessageChanged, scenePreparing, visibleChars, onReadable]);

  useEffect(() => {
    if (!ttsConfig || !gameVoiceAvailable || isStreaming || generationFailed || disableVoiceGeneration) {
      // A line asked for now can't be generated; drop the request so it never starts playing later on its own.
      // A line already generating keeps its request and still plays once ready.
      for (const key of requestedGameVoiceKeysRef.current) {
        if (!gameVoicePendingRef.current.has(key)) requestedGameVoiceKeysRef.current.delete(key);
      }
      // Voice switched off drops it even then.
      const voiceOff = !ttsConfig || !gameVoiceAvailable;
      const playWhenReadyKey = playWhenReadyGameVoiceKeyRef.current;
      if (playWhenReadyKey && (voiceOff || !gameVoicePendingRef.current.has(playWhenReadyKey))) {
        playWhenReadyGameVoiceKeyRef.current = null;
      }
      if (voiceOff) {
        // Stop the clips still generating too, and forget their unfinished entries so the lines show play again.
        for (const [key, controller] of gameVoicePendingRef.current) {
          controller.abort();
          if (gameVoiceCacheRef.current.get(key)?.status === "loading") gameVoiceCacheRef.current.delete(key);
        }
        gameVoicePendingRef.current.clear();
        requestedGameVoiceKeysRef.current.clear();
      }
      return;
    }
    if (heldForRegex) return;

    const plans: GameVoiceEntryPlan[] = [];
    let idleAdded = false;
    const queuePlan = (key: string | null, requests: GameSegmentVoiceRequest[]) => {
      if (!key || gameVoicePendingRef.current.has(key)) return;
      const wanted = gameVoiceEnabled || requestedGameVoiceKeysRef.current.has(key);
      if (gameVoiceCacheRef.current.has(key)) return;
      const audioJobs = buildGameVoiceAudioJobs(key, requests, ttsConfig);
      if (audioJobs.length === 0) return;
      if (!wanted) {
        // Autoplay is off: show a play button for the line without spending a request on it yet.
        if (!gameVoiceIdleKeysRef.current.has(key)) {
          gameVoiceIdleKeysRef.current.add(key);
          idleAdded = true;
        }
        return;
      }
      requestedGameVoiceKeysRef.current.delete(key);

      const controller = new AbortController();
      gameVoicePendingRef.current.set(key, controller);
      cacheGameVoiceEntry(key, {
        status: "loading",
        chunks: audioJobs.map((job) => job.chunk),
        speaker: audioJobs[0]?.speaker,
        tone: audioJobs[0]?.tone,
        voice: audioJobs[0]?.voice,
      });
      plans.push({ key, audioJobs, controller });
    };

    for (const [segmentIndex, segment] of segments.entries()) {
      const requests = getVoiceRequestsForSegment(segment);
      queuePlan(getGameSegmentVoiceKeyForRequests(segment, gameVoiceConfigSignature, requests), requests);

      const sideLines = sideLineMap.get(segmentIndex) ?? [];
      for (const [sideIndex, line] of sideLines.entries()) {
        const sideRequests = getVoiceRequestForSideLine(segment, line, sideIndex);
        queuePlan(
          getGameSideLineVoiceKeyForRequests(segment, line, sideIndex, gameVoiceConfigSignature, sideRequests),
          sideRequests,
        );
      }
    }

    if (plans.length === 0) {
      if (idleAdded) setGameVoiceVersion((version) => version + 1);
      return;
    }
    setGameVoiceVersion((version) => version + 1);

    const runPlans = async () => {
      for (const plan of plans) {
        const { key, audioJobs, controller } = plan;
        if (controller.signal.aborted) continue;

        const blobs: Blob[] = [];
        let failed = false;
        for (const [jobIndex, job] of audioJobs.entries()) {
          if (controller.signal.aborted) break;
          try {
            const blob = await generateGameVoiceJobBlob(job, controller);
            prepareAvatarAudioBlob(blob);
            blobs.push(blob);
          } catch (err) {
            if (controller.signal.aborted || (err instanceof Error && err.name === "AbortError")) break;
            failed = true;
            console.warn(`[game-tts] Failed to generate voice line chunk ${jobIndex + 1}/${audioJobs.length}`, err);
            break;
          }
        }

        try {
          if (controller.signal.aborted) return;
          const urls = blobs.map((blob) => URL.createObjectURL(blob));
          if (!failed && urls.length === audioJobs.length) {
            cacheGameVoiceEntry(key, {
              status: "ready",
              chunks: audioJobs.map((job) => job.chunk),
              speaker: audioJobs[0]?.speaker,
              tone: audioJobs[0]?.tone,
              voice: audioJobs[0]?.voice,
              urls,
              blobs,
            });
          } else {
            for (const url of urls) URL.revokeObjectURL(url);
            cacheGameVoiceEntry(key, {
              status: "error",
              chunks: audioJobs.map((job) => job.chunk),
              speaker: audioJobs[0]?.speaker,
              tone: audioJobs[0]?.tone,
              voice: audioJobs[0]?.voice,
            });
          }
        } finally {
          gameVoicePendingRef.current.delete(key);
          if (!controller.signal.aborted) {
            setGameVoiceVersion((version) => version + 1);
          }
        }
      }
    };

    gameVoiceGenerationTailRef.current = gameVoiceGenerationTailRef.current.catch(() => undefined).then(runPlans);
    void gameVoiceGenerationTailRef.current;
  }, [
    cacheGameVoiceEntry,
    disableVoiceGeneration,
    heldForRegex,
    gameNpcs,
    gameVoiceAvailable,
    gameVoiceConfigSignature,
    gameVoiceEnabled,
    gameVoiceRequestTick,
    generationFailed,
    getVoiceRequestForSideLine,
    getVoiceRequestsForSegment,
    isStreaming,
    sideLineMap,
    segments,
    ttsConfig,
  ]);

  // A line asked for while autoplay is off plays as soon as its voice is ready.
  useEffect(() => {
    const key = playWhenReadyGameVoiceKeyRef.current;
    if (!key) return;
    const entry = gameVoiceCacheRef.current.get(key);
    if (!entry || entry.status === "loading" || entry.status === "idle") return;
    playWhenReadyGameVoiceKeyRef.current = null;
    if (entry.status === "ready" && gameVoiceAvailable) playGameVoiceKey(key);
  }, [gameVoiceAvailable, gameVoiceVersion, playGameVoiceKey]);

  const activeVoiceKey = active ? getVoiceKeyForSegment(active) : null;
  const activeSideLines = useMemo(
    () => (active ? (sideLineMap.get(activeIndex) ?? EMPTY_GAME_SIDE_LINES) : EMPTY_GAME_SIDE_LINES),
    [active, activeIndex, sideLineMap],
  );
  const activeSideVoiceKeys = useMemo(() => {
    if (!active) return [];
    return activeSideLines
      .map((line, index) => getVoiceKeyForSideLine(active, line, index))
      .filter((key): key is string => Boolean(key));
  }, [active, activeSideLines, getVoiceKeyForSideLine]);
  const autoPlayVoiceBlocked = (() => {
    if (!gameVoiceEnabled || generationFailed) return false;

    if (activeVoiceKey) {
      const entry = gameVoiceCacheRef.current.get(activeVoiceKey);
      if (!entry || entry.status === "loading") return true;
      if (entry.status === "ready") {
        if (gameVoicePlayingKey === activeVoiceKey) return true;
        if (lastAutoPlayedVoiceKeyRef.current !== activeVoiceKey) return true;
      }
    }

    if (activeSideVoiceKeys.length > 0) {
      const entries = activeSideVoiceKeys.map((key) => gameVoiceCacheRef.current.get(key));
      if (entries.some((entry) => !entry || entry.status === "loading")) return true;
      if (activeSideVoiceKeys.includes(gameVoicePlayingKey ?? "")) return true;
      const hasUnplayedSideVoice = activeSideVoiceKeys.some(
        (key, index) => entries[index]?.status === "ready" && !autoPlayedSideVoiceKeysRef.current.has(key),
      );
      if (hasUnplayedSideVoice) return true;
    }

    return false;
  })();

  useEffect(() => {
    lastAutoPlayedVoiceKeyRef.current = null;
    autoPlayInFlightVoiceKeyRef.current = null;
    autoPlayInFlightSideVoiceKeysRef.current.clear();
    autoPlayedSideVoiceKeysRef.current.clear();
    sideVoiceAutoPlayFailuresRef.current.clear();
    clearSideVoiceAutoPlayRetry();
    stopGameVoicePlayback();
  }, [activeIndex, activeVoiceKey, clearSideVoiceAutoPlayRetry, stopGameVoicePlayback]);

  useEffect(() => {
    if (gameVoiceAvailable && !isStreaming && !scenePreparing && !directionsActive && !gameVoicePlaybackBlocked) return;
    if (isStreaming || scenePreparing || directionsActive || gameVoicePlaybackBlocked) {
      if (isStreaming || scenePreparing || directionsActive || gameVoiceExternallyBlocked) {
        lastAutoPlayedVoiceKeyRef.current = null;
        autoPlayedSideVoiceKeysRef.current.clear();
      } else if (gameVoiceAudioRef.current && !gameVoiceAudioRef.current.ended) {
        // Persona speech only restarts the Game line it actually interrupted.
        if (lastAutoPlayedVoiceKeyRef.current === gameVoicePlayingKey) lastAutoPlayedVoiceKeyRef.current = null;
        if (gameVoicePlayingKey) autoPlayedSideVoiceKeysRef.current.delete(gameVoicePlayingKey);
      }
      autoPlayInFlightVoiceKeyRef.current = null;
      autoPlayInFlightSideVoiceKeysRef.current.clear();
      sideVoiceAutoPlayFailuresRef.current.clear();
      clearSideVoiceAutoPlayRetry();
    }
    stopGameVoicePlayback();
  }, [
    clearSideVoiceAutoPlayRetry,
    directionsActive,
    gameVoiceAvailable,
    gameVoiceExternallyBlocked,
    gameVoicePlaybackBlocked,
    gameVoicePlayingKey,
    isStreaming,
    scenePreparing,
    stopGameVoicePlayback,
  ]);

  useEffect(() => {
    if (!gameVoiceEnabled || !activeVoiceKey) return;
    if (isStreaming || scenePreparing || directionsActive || gameVoicePlaybackBlocked) return;
    if (lastAutoPlayedVoiceKeyRef.current === activeVoiceKey) return;
    // A launch is already pending for this key; don't relaunch on version churn.
    if (autoPlayInFlightVoiceKeyRef.current === activeVoiceKey) return;
    const entry = gameVoiceCacheRef.current.get(activeVoiceKey);
    if (!entry || entry.status !== "ready") return;
    autoPlayInFlightVoiceKeyRef.current = activeVoiceKey;
    playGameVoiceKey(activeVoiceKey, {
      onStarted: (startedKey) => {
        if (startedKey === activeVoiceKey) {
          lastAutoPlayedVoiceKeyRef.current = activeVoiceKey;
        }
        if (autoPlayInFlightVoiceKeyRef.current === startedKey) {
          autoPlayInFlightVoiceKeyRef.current = null;
        }
      },
      onBlocked: (blockedKey) => {
        if (autoPlayInFlightVoiceKeyRef.current === blockedKey) {
          autoPlayInFlightVoiceKeyRef.current = null;
        }
      },
    });
  }, [
    activeVoiceKey,
    directionsActive,
    gameVoiceEnabled,
    gameVoicePlaybackBlocked,
    gameVoiceVersion,
    isStreaming,
    playGameVoiceKey,
    scenePreparing,
  ]);

  useEffect(() => {
    if (!gameVoiceEnabled || activeSideVoiceKeys.length === 0) return;
    if (!doneTyping || isStreaming || scenePreparing || directionsActive || gameVoicePlaybackBlocked) return;
    if (activeSideVoiceKeys.includes(gameVoicePlayingKey ?? "")) return;

    if (activeVoiceKey) {
      const parentEntry = gameVoiceCacheRef.current.get(activeVoiceKey);
      if (!parentEntry || parentEntry.status === "loading") return;
      if (parentEntry.status === "ready") {
        if (lastAutoPlayedVoiceKeyRef.current !== activeVoiceKey) return;
        if (gameVoicePlayingKey === activeVoiceKey) return;
      }
    }

    const entries = activeSideVoiceKeys.map((key) => gameVoiceCacheRef.current.get(key));
    const playableKeys = activeSideVoiceKeys.filter(
      (key, index) =>
        entries[index]?.status === "ready" &&
        !autoPlayedSideVoiceKeysRef.current.has(key) &&
        !autoPlayInFlightSideVoiceKeysRef.current.has(key) &&
        !sideVoiceAutoPlayRetryPendingRef.current.has(key) &&
        (sideVoiceAutoPlayFailuresRef.current.get(key) ?? 0) < SIDE_VOICE_AUTOPLAY_MAX_FAILURES,
    );
    if (playableKeys.length > 0) {
      for (const key of playableKeys) autoPlayInFlightSideVoiceKeysRef.current.add(key);
      playGameVoiceKeys(playableKeys, {
        onStarted: (startedKey) => {
          autoPlayInFlightSideVoiceKeysRef.current.delete(startedKey);
          autoPlayedSideVoiceKeysRef.current.add(startedKey);
          sideVoiceAutoPlayFailuresRef.current.delete(startedKey);
          sideVoiceAutoPlayRetryPendingRef.current.delete(startedKey);
          setGameVoiceVersion((version) => version + 1);
        },
        onBlocked: (blockedKey) => {
          autoPlayInFlightSideVoiceKeysRef.current.delete(blockedKey);
          const failures = (sideVoiceAutoPlayFailuresRef.current.get(blockedKey) ?? 0) + 1;
          sideVoiceAutoPlayFailuresRef.current.set(blockedKey, failures);
          if (failures < SIDE_VOICE_AUTOPLAY_MAX_FAILURES) {
            scheduleSideVoiceAutoPlayRetry(blockedKey);
            return;
          }
          sideVoiceAutoPlayRetryPendingRef.current.delete(blockedKey);
          autoPlayedSideVoiceKeysRef.current.add(blockedKey);
          setGameVoiceVersion((version) => version + 1);
        },
      });
    }
  }, [
    activeVoiceKey,
    activeSideVoiceKeys,
    directionsActive,
    doneTyping,
    gameVoiceEnabled,
    gameVoicePlaybackBlocked,
    gameVoicePlayingKey,
    gameVoiceVersion,
    isStreaming,
    playGameVoiceKeys,
    scenePreparing,
    scheduleSideVoiceAutoPlayRetry,
  ]);

  useEffect(() => {
    const pendingRequests = gameVoicePendingRef.current;
    const cachedVoices = gameVoiceCacheRef.current;
    return () => {
      clearSideVoiceAutoPlayRetry();
      stopGameVoicePlayback();
      for (const controller of pendingRequests.values()) {
        controller.abort();
      }
      pendingRequests.clear();
      for (const entry of cachedVoices.values()) {
        revokeGameVoiceEntry(entry);
      }
      cachedVoices.clear();
    };
  }, [clearSideVoiceAutoPlayRetry, stopGameVoicePlayback]);

  useEffect(() => {
    if (!active) return;
    // Pause typewriter while overlays/effects cover the narration so the background does not repaint behind them.
    if (directionsActive || scenePreparing || logsOpen) return;
    const dispLen = effectDisplayLength(active.content);

    // Pick up where the shown text is (a restore, skip or segment change sets it; a pause keeps it).
    const tw = twRef.current;
    tw.pos = typewriterPosition.get();

    if (tw.pos >= dispLen) return;
    if (revealTextInstantly || gameTextSpeed >= 100) {
      // Instant
      tw.pos = dispLen;
      setVisibleChars(dispLen);
      return;
    }
    // Speed 1 → ~18 cps, speed 50 → ~32 cps, speed 99 → ~333 cps (same curve as before).
    const msPerChar = Math.max(3, 60 - gameTextSpeed * 0.58);
    const cps = 1000 / msPerChar;

    // Fixed 30fps tick for a smooth cadence. A tick moves only the shown text (typewriterPosition); the
    // narration itself renders again once, when the segment is fully typed.
    const TICK_MS = 33; // ~30 fps
    const charsPerTick = Math.max(1, Math.round((cps * TICK_MS) / 1000));

    // Read off the clock as well as counted per tick: a browser slows the timers of a tab it hides
    // to one a second, and counted alone a turn then took minutes to type out (a playtest's fight that waited 6.5 minutes on the narration).
    const startedAt = performance.now();
    const from = tw.pos;
    // The typing is the effect itself: Show tap timings doesn't count its frames as the tap's work.
    const endAnimation = beginIntentionalAnimation();
    const interval = setInterval(() => {
      const byClock = from + Math.floor((performance.now() - startedAt) / msPerChar);
      tw.pos = Math.min(dispLen, Math.max(tw.pos + charsPerTick, byClock));
      if (tw.pos >= dispLen) {
        clearInterval(interval);
        endAnimation();
        setVisibleChars(dispLen);
      } else typewriterPosition.set(tw.pos);
    }, TICK_MS);
    return () => {
      clearInterval(interval);
      endAnimation();
    };
    // visibleChars: a restore can bring back a half-typed line without changing the segment (scrolling back to the
    // latest turn). Ticks don't change it, so typing never restarts itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, visibleChars, revealTextInstantly, gameTextSpeed, directionsActive, scenePreparing, logsOpen]);

  const { data: assetManifest } = useGameAssetManifest();

  const renderTranslationPanel = useCallback(
    (message: NarrationMessage | null, translatedText?: string, isTranslating = false, className?: string) => {
      if (message && !gameTranslationMatchesMessage(message, translationSources[message.id]))
        translatedText = undefined;
      if (!message || (!translatedText && !isTranslating)) return null;
      return (
        <div className={cn("rounded-xl border border-sky-400/15 bg-sky-500/8 px-3 py-2.5", className)}>
          <div className="mb-1 text-[0.625rem] font-semibold uppercase tracking-wide text-sky-200/70">
            {localizeUi("ui.game.gamenarration.translation")}
          </div>
          {translatedText ? (
            <div
              className="game-narration-prose text-sm leading-relaxed text-sky-50/85"
              dangerouslySetInnerHTML={{
                __html: getGameTranslationHtml(message, translatedText, gameTextEffectsEnabled),
              }}
            />
          ) : (
            <div className="text-xs text-sky-200/60">{localizeUi("ui.game.gamenarration.translating")}</div>
          )}
        </div>
      );
    },
    [gameTextEffectsEnabled, localizeUi, translationSources, gameTranslationMatchesMessage],
  );

  const playClickSfx = useCallback(() => {
    audioManager.playSfx("sfx:ui:click", assetManifest?.assets ?? null);
  }, [assetManifest]);

  const commitLogEdit = useCallback(
    (options: {
      sourceMessageId: string | null;
      sourceSegmentIndex: number;
      canEditMessage: boolean;
      canEditSegment: boolean;
      fallbackSpeaker?: string | null;
    }) => {
      if (!editingLogSeg || !options.sourceMessageId) return;

      const content = logEditDraftRef.current.content.trim();
      // A DM turn's action may be emptied: its scene and notes stay.
      const keepsOtherParts = sourceMessagesById.get(options.sourceMessageId)?.editContent !== undefined;
      if (!content && !(options.canEditMessage && keepsOtherParts)) {
        setEditingLogSeg(null);
        return;
      }

      if (options.canEditMessage) {
        onEditMessage?.(options.sourceMessageId, content);
      } else if (options.canEditSegment) {
        if (editingLogSeg.segmentType === "readable") {
          onEditSegment?.(options.sourceMessageId, options.sourceSegmentIndex, {
            readableContent: content,
            readableType: editingLogSeg.readableType ?? "note",
          });
          setEditingLogSeg(null);
          return;
        }

        const speaker = logEditDraftRef.current.speaker?.trim() || options.fallbackSpeaker?.trim() || undefined;
        onEditSegment?.(
          options.sourceMessageId,
          options.sourceSegmentIndex,
          speaker ? { content, speaker } : { content },
        );
      }

      setEditingLogSeg(null);
    },
    [editingLogSeg, onEditMessage, onEditSegment, sourceMessagesById],
  );

  const nextSegment = useCallback(() => {
    // While reviewing the past, Next / bg-click steps ONE log entry forward —
    // symmetric with wheel-down. The player walks back to the present a step
    // at a time instead of jumping all the way home.
    if (messageOffset > 0) {
      onStepForward?.();
      return;
    }
    if (!active) return;
    if (!doneTyping) {
      twRef.current.pos = activeDisplayLen; // sync so interval stops
      setVisibleChars(activeDisplayLen);
      playClickSfx();
      return;
    }
    if (activeIndex < segments.length - 1) {
      const nextIndex = activeIndex + 1;
      setActiveIndex(nextIndex);
      setVisibleChars(getSegmentStartVisibleChars(nextIndex));
      playClickSfx();
    }
  }, [
    setVisibleChars,
    active,
    activeDisplayLen,
    activeIndex,
    doneTyping,
    getSegmentStartVisibleChars,
    messageOffset,
    onStepForward,
    playClickSfx,
    segments.length,
  ]);

  // Background-click forwarding: parent bumps `nextActionToken` whenever the
  // player clicks the bare scene background (with wheel-nav enabled). We treat
  // it as a programmatic press of the Next button.
  const lastNextActionTokenRef = useRef(0);
  useEffect(() => {
    if (!nextActionToken) return;
    if (lastNextActionTokenRef.current === nextActionToken) return;
    lastNextActionTokenRef.current = nextActionToken;
    nextSegment();
  }, [nextActionToken, nextSegment]);

  // Wheel-nav offset transitions:
  //   • 0 → >0: save where the player was reading so Return can land them back there.
  //              Snap auto-play off and jump activeIndex to the last segment of the
  //              past turn (the "ending" of that turn) with visibleChars filled in.
  //   • >0 → >0 (different): re-snap to last segment of the newly-shown past turn.
  //   • >0 → 0: restore the saved activeIndex/visibleChars in the latest turn.
  const prevMessageOffsetRef = useRef(0);
  const savedPresentSegmentRef = useRef<{ index: number; visibleChars: number } | null>(null);
  useEffect(() => {
    const prev = prevMessageOffsetRef.current;
    const next = messageOffset;
    prevMessageOffsetRef.current = next;
    if (prev === next) return;

    if (prev === 0 && next > 0) {
      savedPresentSegmentRef.current = { index: activeIndex, visibleChars: typewriterPosition.get() };
      setAutoPlay(false);
    }

    if (next > 0) {
      const lastIdx = Math.max(0, segments.length - 1);
      setActiveIndex(lastIdx);
      const seg = segments[lastIdx];
      const dispLen = seg ? effectDisplayLength(seg.content) : 0;
      setVisibleChars(dispLen);
      twRef.current.pos = dispLen;
      return;
    }

    if (prev > 0 && next === 0) {
      const saved = savedPresentSegmentRef.current;
      savedPresentSegmentRef.current = null;
      if (saved && saved.index < segments.length) {
        setActiveIndex(saved.index);
        setVisibleChars(saved.visibleChars);
        twRef.current.pos = saved.visibleChars;
      }
    }
    // Intentionally only react to messageOffset changes — segments/activeIndex
    // are read at transition time and we don't want to re-fire on each segment tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageOffset]);

  // Auto-advance to the next segment after a delay when auto-play is on
  useEffect(() => {
    if (!autoPlay) return;
    if (!active || !doneTyping) return;
    if (isStreaming || partyTurnPending || scenePreparing || directionsActive) return;
    if (autoPlayBlocked) return;
    if (autoPlayVoiceBlocked) return;
    if (editingContent !== null) return;
    if (activeIndex >= segments.length - 1) return; // reached input; stop
    const id = window.setTimeout(() => {
      const nextIndex = Math.min(activeIndex + 1, segments.length - 1);
      setActiveIndex(nextIndex);
      setVisibleChars(getSegmentStartVisibleChars(nextIndex));
      playClickSfx();
    }, gameAutoPlayDelay);
    return () => window.clearTimeout(id);
  }, [
    setVisibleChars,
    autoPlay,
    activeIndex,
    doneTyping,
    active,
    segments.length,
    gameAutoPlayDelay,
    isStreaming,
    partyTurnPending,
    scenePreparing,
    directionsActive,
    autoPlayBlocked,
    autoPlayVoiceBlocked,
    editingContent,
    getSegmentStartVisibleChars,
    playClickSfx,
  ]);

  const resolveExpressionAvatar = useCallback(
    (speaker?: string, expression?: string): SpeakerAvatarInfo | null => {
      if (!speaker || !expression) return null;

      const sprites = findSpeakerSprites(spriteMap, linkedSpriteMap, speaker);
      if (!sprites?.length) return null;

      const exprKey = normalizeSpriteExpressionKey(expression);
      const expressionSprites = sprites.filter((s) => !s.expression.toLowerCase().startsWith("full_"));
      if (!expressionSprites.length) return null;

      const match = resolveSpriteExpression(expressionSprites, exprKey);
      return match ? { url: match.url } : null;
    },
    [spriteMap, linkedSpriteMap],
  );

  const activeAvatar = useMemo<SpeakerAvatarInfo | null>(() => {
    if (!active || active.type !== "dialogue" || !active.speaker) return null;
    const expressionAvatar = resolveExpressionAvatar(active.speaker, active.sprite);
    if (expressionAvatar) return expressionAvatar;

    // Fall back to base avatar
    return findNamedMapValue(speakerAvatarInfos, active.speaker) ?? null;
  }, [active, resolveExpressionAvatar, speakerAvatarInfos]);

  // Collapsible narration box (#5209)
  // Three inputs decide whether the box is folded down to its handle:
  //   1. `gameNarrationCollapsed` — the player's stored preference (ui.store).
  //   2. `requestsCollapsedNarration` — a running Experience asking for it RIGHT NOW
  //      (a cutscene beat). Transient: it is read off `activeExperienceChrome`, so it
  //      clears itself the moment the experience stops being the active surface.
  //   3. `manualExpandDuringRequest` — the player overruling (2) by hand. It resets when
  //      the request drops, so the stored preference takes back over afterwards.
  // The force-expand rules in §`effectiveCollapsed` below then win over all three, and
  // the force-expand is NEVER written back to the store — the preference must survive.
  const [manualExpandDuringRequest, setManualExpandDuringRequest] = useState(false);
  const collapsedHandleRef = useRef<HTMLButtonElement | null>(null);
  const collapseToggleRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!requestsCollapsedNarration) setManualExpandDuringRequest(false);
  }, [requestsCollapsedNarration]);
  const collapsePreferred = requestsCollapsedNarration ? !manualExpandDuringRequest : gameNarrationCollapsed;
  // Whichever side of the toggle just unmounted took the focused element with it,
  // leaving focus on <body>. Only adopt it in that case — never steal focus the
  // player has since put somewhere else, and never on the first render.
  const collapseRenderedRef = useRef<boolean | null>(null);
  const handleToggleNarrationCollapsed = useCallback(() => {
    if (requestsCollapsedNarration) {
      // Under an experience request the player's click is scoped to the request, so it
      // flips the local override instead of rewriting their standing preference.
      setManualExpandDuringRequest((v) => !v);
      return;
    }
    setGameNarrationCollapsed(!gameNarrationCollapsed);
  }, [gameNarrationCollapsed, requestsCollapsedNarration, setGameNarrationCollapsed]);

  const NARRATION_ACTION_BTN =
    "mari-chat-style-control mari-game-action flex items-center gap-1.5 rounded-lg bg-[var(--muted)]/30 px-3 py-1.5 text-xs text-[var(--foreground)]/70 transition-colors hover:bg-[var(--muted)]/50 hover:text-[var(--foreground)] dark:bg-white/10 dark:text-white/70 dark:hover:bg-white/20 dark:hover:text-white";
  const NARRATION_META_BTN =
    "mari-chat-style-control mari-game-meta ov-hit-y flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--muted)]/20 px-2.5 py-1 text-xs text-[var(--foreground)]/75 transition-colors hover:bg-[var(--muted)]/40 dark:border-white/10 dark:bg-white/5 dark:text-white/75 dark:hover:bg-white/10";
  const NARRATION_COUNT_BADGE =
    "absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--foreground)] px-0.5 text-[0.55rem] font-bold text-[var(--background)] ring-1 ring-[var(--background)]/20 [-webkit-text-fill-color:currentColor] dark:bg-white/90 dark:text-black dark:ring-black/20";
  const ACTIVE_SEGMENT_ACTION_BTN =
    "mari-chat-style-control mari-game-active-action relative inline-flex items-center justify-center rounded p-1 touch:p-2 touch:min-h-11 touch:min-w-11 touch:after:absolute touch:after:inset-x-0 touch:after:-inset-y-1.5 touch:after:content-[''] text-[var(--muted-foreground)]/40 transition-colors hover:bg-[var(--muted)]/30 hover:text-[var(--muted-foreground)] dark:text-white/20 dark:hover:bg-white/10 dark:hover:text-white/60 touch:text-[var(--muted-foreground)] dark:touch:text-white/60";
  /**
   * The active segment's Branch / Copy / Translate row. A mouse gets the small corner row, with the text kept clear of
   * it. On touch or a phone the row sits under the box instead: 44 px buttons would not fit the 64 px kept clear, and
   * keeping it clear down the whole box made phone narration wrap at about 240 of 320 px (panel 4, #14).
   */
  const ACTIVE_SEGMENT_ACTIONS_ROW =
    "absolute right-1.5 top-1.5 z-10 flex items-center gap-0.5 max-sm:static max-sm:mt-1 max-sm:justify-end max-sm:gap-2 touch:static touch:mt-1 touch:justify-end touch:gap-2";
  // The text keeps clear of the corner row by as many buttons as it has: a fixed 4rem let a four-button row (Branch,
  // Copy, Translate, Edit) sit on the first line's last words (QC panel 6, p8-12).
  const ACTIVE_SEGMENT_ACTIONS_CLEARANCE = "pr-[var(--mari-segment-actions-clear,4rem)] max-sm:pr-3 touch:pr-3";
  // A touch screen: 36 px buttons with 44 px hit areas, a little apart (QC panel 6, p8-03: 20 px).
  const LOG_SEGMENT_ACTION_BTN =
    "mari-chat-style-control mari-game-log-action mari-touch-hit relative touch:flex touch:h-9 touch:w-9 touch:items-center touch:justify-center rounded p-1 text-[var(--foreground)]/45 opacity-100 transition-all hover:bg-[var(--muted)]/35 hover:text-[var(--foreground)]/70 md:opacity-0 md:group-hover/logseg:opacity-100 dark:text-white/45 dark:hover:bg-white/10 dark:hover:text-white/70";
  const LOG_DELETE_ACTION_BTN =
    "text-[var(--marinara-chat-message-action-text)] hover:bg-[var(--marinara-chat-message-action-bg-hover)] hover:text-[var(--marinara-chat-message-action-text-hover)] dark:text-[var(--marinara-chat-message-action-text)] dark:hover:bg-[var(--marinara-chat-message-action-bg-hover)] dark:hover:text-[var(--marinara-chat-message-action-text-hover)]";
  const combatMetaButton = onRequestCombatStart ? (
    <button
      type="button"
      onClick={combatGenerationFailed && onRetryCombatGeneration ? onRetryCombatGeneration : onRequestCombatStart}
      disabled={combatStarting}
      className={cn(
        NARRATION_META_BTN,
        "relative",
        // A failed setup has its one Retry in the notice under the row; this stays the Combat button.
        "border-[color:var(--mari-game-combat-border,color-mix(in_srgb,var(--mari-game-combat)_25%,transparent))] [background:var(--mari-game-combat-bg,color-mix(in_srgb,var(--mari-game-combat)_12%,transparent))] text-[var(--mari-game-combat-text)] hover:[background:var(--mari-game-combat-bg-hover,color-mix(in_srgb,var(--mari-game-combat)_22%,transparent))] dark:border-[color:var(--mari-game-combat-border,color-mix(in_srgb,var(--mari-game-combat)_25%,transparent))] dark:[background:var(--mari-game-combat-bg,color-mix(in_srgb,var(--mari-game-combat)_12%,transparent))] dark:text-[var(--mari-game-combat-text)]",
        combatStarting && "cursor-wait opacity-80",
      )}
      title={localizeUi("ui.game.gamenarration.startCombat")}
      // The word shows only from small tablets up; a title alone is not a name for VoiceOver (QC panel 3 p8-06).
      aria-label={localizeUi("ui.game.gamenarration.startCombat")}
    >
      {combatStarting ? <Spinner size="sm" /> : <Sword size={12} aria-hidden="true" />}
      <span className="hidden sm:inline">{localizeUi("ui.game.gamenarration.combat")}</span>
    </button>
  ) : null;
  const plainCombatFailureKey = combatGenerationFailed ? combatSetupFailureKey(combatGenerationReason) : null;
  const combatStatusNotice =
    combatStarting || combatGenerationFailed ? (
      <div
        className={cn(
          "mt-2 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs",
          combatGenerationFailed
            ? "border-[var(--destructive)]/25 bg-[var(--destructive)]/10 text-[var(--destructive)]"
            : "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:border-amber-300/20 dark:text-amber-100",
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {combatStarting ? <Spinner size="sm" className="shrink-0" /> : <AlertTriangle size={13} />}
          <span className="min-w-0">
            {combatStarting ? (
              localizeUi("ui.game.gamenarration.combatStartingPleaseWait")
            ) : combatGenerationCutOff ? (
              localizeUi("ui.game.gamenarration.combatGenerationCutOff")
            ) : plainCombatFailureKey ? (
              <>
                {/* The provider's own words (a status, a request id) stay one tap away (game panel 6, M7). */}
                {localizeUi(plainCombatFailureKey)}{" "}
                <details className="inline">
                  <summary className="mari-touch-hit relative inline cursor-pointer underline">
                    {localizeUi("game.combat.setupFailed.details")}
                  </summary>
                  <span className="mt-1 block break-words opacity-80">{combatGenerationReason?.trim()}</span>
                </details>
              </>
            ) : combatGenerationReason?.trim() ? (
              localizeUi("ui.game.gamenarration.combatGenerationFailedWithReason", {
                value1: combatGenerationReason.trim(),
              })
            ) : (
              localizeUi("ui.game.gamenarration.combatGenerationFailed")
            )}
          </span>
        </span>
        {combatGenerationFailed && onRetryCombatGeneration && (
          <button
            type="button"
            onClick={onRetryCombatGeneration}
            className="shrink-0 rounded-md border border-[var(--destructive)]/30 bg-[var(--destructive)]/10 px-2 py-1 font-semibold text-[var(--destructive)] transition-colors hover:bg-[var(--destructive)]/20 touch:min-h-11 touch:px-3"
          >
            {localizeUi("ui.game.gamesurfacecomponent.retry")}
          </button>
        )}
      </div>
    ) : null;

  const handleCopyMessage = useCallback(async (key: string, text: string) => {
    const didCopy = await copyToClipboard(text);
    if (!didCopy) return;
    setCopiedMessageKey(key);
    if (copyResetTimerRef.current != null) {
      window.clearTimeout(copyResetTimerRef.current);
    }
    copyResetTimerRef.current = window.setTimeout(() => {
      setCopiedMessageKey((current) => (current === key ? null : current));
      copyResetTimerRef.current = null;
    }, 1500);
  }, []);

  const restoreLogScrollTop = useCallback((scrollTop: number | null) => {
    if (scrollTop == null) return;
    requestAnimationFrame(() => {
      if (logScrollContainerRef.current) {
        logScrollContainerRef.current.scrollTop = scrollTop;
      }
    });
  }, []);

  const handleLogCopyButtonClick = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>, key: string, text: string) => {
      event.preventDefault();
      event.stopPropagation();
      const scrollTop = logScrollContainerRef.current?.scrollTop ?? null;
      void handleCopyMessage(key, text).finally(() => restoreLogScrollTop(scrollTop));
    },
    [handleCopyMessage, restoreLogScrollTop],
  );

  const stopLogActionPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    event.stopPropagation();
  }, []);

  const handleInterrupt = useCallback(() => {
    // Request only — the parent opens the confirmation modal. We don't pause
    // here; the parent flips `interruptPending` once the player has confirmed
    // (Yes or Force Interrupt), and the effect below handles the pause then.
    let truncatedContent: string | null = null;
    let truncatedMessageId: string | null = null;
    if (latestAssistant) {
      const editInfo = segmentEditInfoRef.current[activeIndex];
      if (editInfo && editInfo.messageId === latestAssistant.id) {
        const allSegs = parseNarrationSegments(latestAssistant, speakerColors);
        if (editInfo.segmentIndex < allSegs.length - 1) {
          let cutIndex = editInfo.segmentIndex;
          while (cutIndex + 1 < allSegs.length) {
            const nextSegment = allSegs[cutIndex + 1];
            if (nextSegment?.partyType !== "side" && nextSegment?.partyType !== "extra") break;
            cutIndex += 1;
          }
          const next = truncateMessageContentAtSegment(latestAssistant.content || "", cutIndex);
          if (next && next !== latestAssistant.content) {
            truncatedContent = next;
            truncatedMessageId = latestAssistant.id;
          }
        }
      }
    }
    onInterruptRequest?.({ messageId: truncatedMessageId, truncatedContent });
  }, [activeIndex, latestAssistant, onInterruptRequest, speakerColors]);

  const handleResume = useCallback(() => {
    onInterruptCancel?.();
  }, [onInterruptCancel]);

  // Plays the latest turn again from its first narration segment, after a reopen landed on its end.
  const replayLatestTurn = useCallback(() => {
    resumeAtEndRef.current = false;
    setReplayOffered(false);
    setActiveIndex(playerSegmentOffset);
    setVisibleChars(getSegmentStartVisibleChars(playerSegmentOffset));
    playClickSfx();
  }, [getSegmentStartVisibleChars, playClickSfx, playerSegmentOffset, setVisibleChars]);

  // Auto-play snapshot/restore: when `interruptPending` flips on we save the
  // current auto-play state and pause; when it flips off (Resume, send, modal
  // dismissed, new GM turn arrived, chat switched) we restore exactly what it
  // was. Also snaps the typewriter so the pause anchor lands at a clean
  // segment boundary.
  const autoPlayBeforeInterruptRef = useRef(false);
  const prevInterruptPendingRef = useRef(false);
  useEffect(() => {
    const wasPending = prevInterruptPendingRef.current;
    const isPending = !!interruptPending;
    prevInterruptPendingRef.current = isPending;
    if (!wasPending && isPending) {
      autoPlayBeforeInterruptRef.current = autoPlay;
      setAutoPlay(false);
      if (active) {
        const dispLen = effectDisplayLength(active.content);
        setVisibleChars(dispLen);
        twRef.current.pos = dispLen;
      }
    } else if (wasPending && !isPending) {
      if (autoPlayBeforeInterruptRef.current) {
        setAutoPlay(true);
      }
      autoPlayBeforeInterruptRef.current = false;
    }
  }, [active, autoPlay, interruptPending, setVisibleChars]);

  // Shared Next + auto-play control group used by dialogue, narration, and readable boxes.
  // The Interrupt button swaps to a yellow Resume button only AFTER the player
  // confirms in the modal (interruptCommitted). While the modal is still open we keep
  // the red button visible so it doesn't look like the interrupt already happened.
  // While reviewing the past (messageOffset > 0), interrupt controls are hidden and
  // the Next button is forced visible so the player can see and press "Return".
  const reviewingPast = messageOffset > 0;
  const playerInputAvailable =
    !scenePreparing &&
    !reviewingPast &&
    (narrationComplete || interruptCommitted) &&
    !isStreaming &&
    !partyTurnPending &&
    !!inputSlot;
  // The input has TWO render sites and `playerInputAvailable` only covers the first. At the
  // start of a scene there are no segments at all, so `narrationComplete` is false and
  // `playerInputAvailable` is false — yet the fallback below the panel still puts the input
  // on screen. Collapsing on that state would hide the only way to begin the game, so this
  // mirrors the fallback's own render condition exactly.
  const emptySceneInputVisible = !scenePreparing && !active && !isStreaming && !sceneAnalysisFailed && !!inputSlot;
  const narrationInputVisible = playerInputAvailable || emptySceneInputVisible;
  const activeSourceRole = activeSourceMessage?.role ?? active?.sourceRole ?? null;
  const activeCanBranchAtInput = !!(
    playerInputAvailable &&
    onBranchMessage &&
    editingContent === null &&
    activeSourceMessageId &&
    (activeSourceRole === "assistant" || activeSourceRole === "narrator")
  );
  const showInterruptControls = !reviewingPast && !narrationComplete && !partyTurnPending && !!onInterruptRequest;
  const showNav = reviewingPast || (!narrationComplete && !isStreaming && !interruptPending);
  // The handle's attention dot — what the collapsed box is holding that the player
  // may want. The three failure clauses each mirror the render condition of the banner
  // they stand for, so the dot can never claim something is waiting when the expanded
  // box would show nothing. `showNav` is the softer fourth case: not an error, just
  // narration still to read. It is load-bearing rather than decorative — collapsing is
  // allowed over the advance controls, so this is the only thing telling the player the
  // turn is not finished.
  const narrationFailed =
    ((outcomeNarrationFailed || !!brokenTurn) && !isStreaming && !scenePreparing) ||
    (!!sceneAnalysisFailed && !active) ||
    (!!generationFailed && !isStreaming && !scenePreparing && !sceneAnalysisFailed && !!onRetryGeneration) ||
    !!combatGenerationFailed;
  // The box NEVER collapses over the player's input — that is the one thing that
  // would leave them with no way to take their turn, and it is why the input has
  // two render sites checked above rather than one.
  //
  // It MAY collapse over the segment-advance controls, because the handle is always
  // on screen and raises its indicator while there is more to read (`showNav` shows
  // a dot), so nothing is ever lost — one click brings it back.
  // An earlier revision force-expanded on `showNav` too, which was strictly safer but
  // made the feature inert: the advance controls are live for most of a turn, so both
  // the toggle and an experience's request silently did nothing.
  const effectiveCollapsed = collapsePreferred && !narrationInputVisible;
  useEffect(() => {
    const previous = collapseRenderedRef.current;
    collapseRenderedRef.current = effectiveCollapsed;
    if (previous === null || previous === effectiveCollapsed) return;
    const doc = collapsedHandleRef.current?.ownerDocument ?? collapseToggleRef.current?.ownerDocument ?? null;
    if (!doc) return;
    const active = doc.activeElement;
    // Focus only moved to <body> if the element holding it was just unmounted.
    if (active && active !== doc.body) return;
    const target = effectiveCollapsed ? collapsedHandleRef.current : collapseToggleRef.current;
    target?.focus();
  }, [effectiveCollapsed]);
  // Icon-only toggle, repeated in every meta row. The CLICK writes the player's
  // preference; `aria-expanded` reports the region that is actually rendered, which
  // differ whenever the input forces the box open. Declared after `effectiveCollapsed`
  // because it reads it.
  const collapseMetaButton = (
    <button
      type="button"
      ref={collapseToggleRef}
      onClick={handleToggleNarrationCollapsed}
      className={NARRATION_META_BTN}
      aria-expanded={!effectiveCollapsed}
      title={
        collapsePreferred
          ? localizeUi("ui.game.gamenarration.expandNarration")
          : localizeUi("ui.game.gamenarration.collapseNarration")
      }
      aria-label={
        collapsePreferred
          ? localizeUi("ui.game.gamenarration.expandNarration")
          : localizeUi("ui.game.gamenarration.collapseNarration")
      }
    >
      {collapsePreferred ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
    </button>
  );
  // Phones: one labelled Actions button opens a bottom sheet with every game tool, each with a word and a line (fix
  // round 3, A5/A6), instead of four icons with no words. Collapse narration moved into the sheet too. Tablets held
  // upright use it as well (QC panel 6, p8-05: their row hid the words of Map, Party and Journal); tablets held
  // sideways and computers keep the labelled row.
  const phoneGameActions = useMatchMedia(GAME_ACTIONS_PHONE_QUERY);
  // The game pane's Logs button opens this box's log, where the narration lives.
  useEffect(() => {
    const open = () => setLogsOpen(true);
    window.addEventListener(GAME_OPEN_LOGS_EVENT, open);
    return () => window.removeEventListener(GAME_OPEN_LOGS_EVENT, open);
  }, []);
  const gameActionHandlers: GameActionHandlers = {
    logs: () => setLogsOpen(true),
    inventory: onOpenInventory,
    combat: onRequestCombatStart
      ? combatGenerationFailed && onRetryCombatGeneration
        ? onRetryCombatGeneration
        : onRequestCombatStart
      : undefined,
    map: onOpenGamePaneTab ? () => onOpenGamePaneTab("map") : undefined,
    party: onOpenGamePaneTab ? () => onOpenGamePaneTab("party") : undefined,
    journal: onOpenGamePaneTab ? () => onOpenGamePaneTab("journal") : undefined,
    dice: () => window.dispatchEvent(new Event(GAME_OPEN_DICE_EVENT)),
    collapse: handleToggleNarrationCollapsed,
  };
  /** The tool row under the narration. On a note or book (`readable`) it has Logs and Collapse only, as before. */
  const renderGameTools = (readable: boolean) => (
    <div className="flex items-center gap-1.5" data-mari-part="game-tools">
      {phoneGameActions ? (
        <GameActionsButton
          // The collapse toggle's focus target: after Expand, focus comes back here (the sheet holds the toggle).
          ref={collapseToggleRef}
          className={cn(NARRATION_META_BTN, "relative h-10 px-3 text-[0.8125rem] font-medium")}
          collapsed={collapsePreferred}
          handlers={gameActionHandlers}
          rows={gameActionRows({
            logs: showLogsButton,
            logsEmpty: logEntries.length === 0,
            inventory: !readable && Boolean(onOpenInventory),
            inventoryCount: inventoryCount ?? 0,
            combat: !readable && Boolean(onRequestCombatStart),
            combatStarting: Boolean(combatStarting),
            pane: Boolean(onOpenGamePaneTab),
            diceReady: Boolean(playerInputAvailable && inputSlot),
            collapse: true,
          })}
        />
      ) : (
        <>
          {showLogsButton && (
            <button
              onClick={() => setLogsOpen(true)}
              aria-label={localizeUi("ui.game.gamesurfacecomponent.logs")}
              disabled={logEntries.length === 0}
              className={cn(NARRATION_META_BTN, "disabled:opacity-40")}
            >
              <ScrollText size={12} />
              <span className="hidden sm:inline">{localizeUi("ui.game.gamesurfacecomponent.logs")}</span>
            </button>
          )}
          {!readable && onOpenInventory && (
            <button
              onClick={onOpenInventory}
              aria-label={localizeUi("ui.game.gamecharactersheet.inventory")}
              title={localizeUi("ui.game.gamecharactersheet.inventory")}
              className={cn("relative", NARRATION_META_BTN)}
            >
              <Backpack size={12} />
              <span className="hidden sm:inline">{localizeUi("ui.game.gamecharactersheet.inventory")}</span>
              {(inventoryCount ?? 0) > 0 && <span className={NARRATION_COUNT_BADGE}>{inventoryCount}</span>}
            </button>
          )}
          {!readable && combatMetaButton}
          {/* The game pane's Map, Party and Journal, as the phone's Actions sheet lists them, so every device
              reaches the same places from here (phone panel p8-08). Words from a wide box, icons below it. */}
          {onOpenGamePaneTab &&
            GAME_PANE_ACTIONS.map((id) => {
              const Icon = id === "map" ? MapIcon : id === "party" ? Users : BookOpen;
              const name =
                id === "map"
                  ? localizeUi("ui.game.gameactions.map")
                  : id === "party"
                    ? localizeUi("ui.game.gameactions.party")
                    : localizeUi("ui.game.gameactions.journal");
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onOpenGamePaneTab(id)}
                  aria-label={name}
                  title={name}
                  data-game-action={id}
                  className={NARRATION_META_BTN}
                >
                  <Icon size={12} aria-hidden="true" />
                  <span className="hidden lg:inline">{name}</span>
                </button>
              );
            })}
          {collapseMetaButton}
        </>
      )}
    </div>
  );
  const showReplay = replayOffered && narrationComplete && !reviewingPast && !interruptPending;
  const navControls =
    !showInterruptControls && !showNav && !showReplay ? null : (
      // 44 px on a touch screen (QC panel 6, p8-03: 34 px).
      <div className="flex h-8 items-stretch gap-1 touch:h-11">
        {showReplay && (
          <button
            type="button"
            onClick={replayLatestTurn}
            className="mari-chat-style-control mari-game-nav flex items-center justify-center gap-1 self-stretch rounded-lg border border-[var(--border)] bg-[var(--muted)]/20 px-2 text-xs text-[var(--foreground)]/75 transition-colors hover:bg-[var(--muted)]/40 dark:border-white/10 dark:bg-white/5 dark:text-white/75 dark:hover:bg-white/10"
            title={localizeUi("game.narration.replayTurn")}
            aria-label={localizeUi("game.narration.replayTurn")}
          >
            <RotateCcw size={11} />
            <span className="hidden sm:inline">{localizeUi("game.narration.replayTurn")}</span>
          </button>
        )}
        {showInterruptControls && !interruptCommitted && (
          <button
            onClick={handleInterrupt}
            className="mari-chat-style-control mari-game-nav flex h-full w-8 items-center justify-center rounded-lg touch:w-11 border border-[var(--border)] bg-[var(--muted)]/20 text-[var(--foreground)]/75 transition-colors hover:bg-[var(--muted)]/40 hover:text-[var(--foreground)] dark:border-white/10 dark:bg-white/5 dark:text-white/75 dark:hover:bg-white/10 dark:hover:text-white"
            title={localizeUi("ui.game.gamenarration.pauseTheGmSoYouCanWriteBackNothing")}
            aria-label={localizeUi("ui.game.gamenarration.interrupt")}
          >
            <Square size={11} fill="currentColor" />
          </button>
        )}
        {showInterruptControls && interruptCommitted && (
          <button
            onClick={handleResume}
            className="mari-chat-style-control mari-game-amber-control flex items-center gap-1 self-stretch rounded-lg border border-amber-400/40 bg-amber-400/15 px-2 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-400/25 hover:text-amber-50 sm:px-2.5 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-100 dark:hover:bg-amber-400/25"
            title={localizeUi("ui.game.gamenarration.resumeNarrationYourInterruptHasNotBeenCommitted")}
            aria-label={localizeUi("ui.game.gamenarration.resume")}
          >
            <Play size={11} fill="currentColor" />
            <span className="hidden sm:inline">{localizeUi("ui.game.gamenarration.resume")}</span>
          </button>
        )}
        {showNav && (
          <>
            {!reviewingPast && (
              <button
                onClick={() => setAutoPlay((v) => !v)}
                aria-pressed={autoPlay}
                className={cn(
                  "mari-chat-style-control mari-game-nav mari-game-autoplay-control flex w-8 items-center touch:w-11 justify-center self-stretch rounded-lg border text-xs transition-colors",
                  autoPlay
                    ? "border-[var(--primary)]/40 bg-[var(--primary)]/20 text-[var(--primary)]"
                    : "border-[var(--border)] bg-[var(--muted)]/20 text-[var(--foreground)]/70 hover:bg-[var(--muted)]/40 dark:border-white/10 dark:bg-white/5 dark:text-white/70 dark:hover:bg-white/10",
                )}
                title={
                  autoPlay
                    ? localizeUi("ui.game.gamenarration.pauseAutoPlay")
                    : localizeUi("ui.game.gamenarration.autoPlaySegments")
                }
              >
                {autoPlay ? <Pause size={12} /> : <Play size={12} />}
              </button>
            )}
            {reviewingPast && onJumpToLatest && (
              <button
                onClick={onJumpToLatest}
                className="mari-chat-style-control mari-game-amber-control flex items-center gap-1 self-stretch rounded-lg border border-amber-400/40 bg-amber-400/15 px-2 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-400/25 hover:text-amber-50 sm:px-2.5 dark:border-amber-400/40 dark:bg-amber-400/15 dark:text-amber-100 dark:hover:bg-amber-400/25"
                title={localizeUi("ui.game.gamenarration.jumpBackToThePresent")}
                aria-label={localizeUi("ui.game.gamenarration.returnToPresent")}
              >
                <span className="hidden sm:inline">{localizeUi("ui.game.gamenarration.return")}</span>
                <span className="sm:hidden">⤴</span>
              </button>
            )}
            <button
              onClick={nextSegment}
              className="mari-chat-style-control mari-game-nav flex items-center justify-center self-stretch rounded-lg border border-[var(--border)] bg-[var(--muted)]/20 px-3 text-xs font-semibold text-[var(--foreground)]/75 transition-colors hover:bg-[var(--muted)]/40 dark:border-white/10 dark:bg-white/5 dark:text-white/75 dark:hover:bg-white/10"
            >
              {!doneTyping ? localizeUi("ui.game.gamenarration.reveal") : localizeUi("onboarding.actions.next")}
            </button>
          </>
        )}
      </div>
    );

  // Slim stand-in rendered where the panel was. `data-game-skip-bg-nav` is load-bearing:
  // without it GameSurface's background-nav handler reads a click on the handle as a click
  // on the bare scene and advances the narration behind it.
  const collapsedNarrationHandle = (
    <button
      ref={collapsedHandleRef}
      type="button"
      onClick={handleToggleNarrationCollapsed}
      data-game-skip-bg-nav="true"
      data-component="GameNarration.CollapsedHandle"
      aria-expanded={false}
      className="mari-chat-style-control mari-game-collapsed-handle flex w-full shrink-0 items-center justify-center gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)]/70 px-3 py-1.5 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--foreground)]/70 shadow-[0_10px_24px_rgba(0,0,0,0.35)] backdrop-blur-md transition-colors hover:bg-[var(--card)]/90 hover:text-[var(--foreground)] dark:border-white/15 dark:bg-black/40 dark:text-white/70 dark:hover:bg-black/60 dark:hover:text-white"
      title={localizeUi("ui.game.gamenarration.expandNarration")}
      aria-label={
        narrationFailed
          ? localizeUi("ui.game.gamenarration.expandNarrationNeedsYourAttention")
          : localizeUi("ui.game.gamenarration.expandNarration")
      }
    >
      <ChevronUp size={12} />
      <span>{localizeUi("ui.game.gamenarration.narration")}</span>
      {/* Red with a warning only for a failure; narration still to read is a quiet accent dot (game panel 6, L6). */}
      {narrationFailed ? (
        <span
          className="flex items-center gap-1 rounded-full bg-[var(--destructive)]/15 px-1.5 py-0.5 text-[var(--destructive)]"
          title={localizeUi("ui.game.gamenarration.narrationNeedsYourAttention")}
        >
          <AlertTriangle size={12} />
          <span className="sr-only">{localizeUi("ui.game.gamenarration.narrationNeedsYourAttention")}</span>
        </span>
      ) : showNav ? (
        <span className="h-2 w-2 rounded-full bg-[var(--primary)]" title={localizeUi("game.narration.moreToRead")}>
          <span className="sr-only">{localizeUi("game.narration.moreToRead")}</span>
        </span>
      ) : null}
    </button>
  );

  const handleBranchActiveBeat = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>) => {
      event.preventDefault();
      event.stopPropagation();
      if (!activeCanBranchAtInput || !activeSourceMessageId) return;
      onBranchMessage?.(activeSourceMessageId);
    },
    [activeCanBranchAtInput, activeSourceMessageId, onBranchMessage],
  );

  const handleSaveActiveSegmentEdit = useCallback(() => {
    if (editingContent?.trim() && onEditSegment) {
      const editInfo = segmentEditInfoRef.current[activeIndex];
      if (editInfo) {
        onEditSegment(editInfo.messageId, editInfo.segmentIndex, { content: editingContent.trim() });
      }
    }
    setEditingContent(null);
  }, [activeIndex, editingContent, onEditSegment]);

  const activeBranchButton = activeCanBranchAtInput ? (
    <button
      type="button"
      onClick={handleBranchActiveBeat}
      className={cn(ACTIVE_SEGMENT_ACTION_BTN, "text-[var(--primary)]/80 hover:text-[var(--primary)]")}
      title={localizeUi("ui.game.gamenarration.branchBeforeThisDecision")}
      aria-label={localizeUi("ui.game.gamenarration.branchBeforeThisDecision")}
    >
      <GitBranch size={11} />
    </button>
  ) : null;
  const activeCopyButton =
    editingContent === null && activeCopyKey ? (
      <button
        type="button"
        onClick={() => {
          void handleCopyMessage(activeCopyKey, activeCopyText);
        }}
        className={ACTIVE_SEGMENT_ACTION_BTN}
        title={localizeUi("lorebook.editor.batch.copy")}
        aria-label={localizeUi("lorebook.editor.batch.copy")}
      >
        {copiedMessageKey === activeCopyKey ? <Check size={11} /> : <Copy size={11} />}
      </button>
    ) : null;
  const activeTranslateButton =
    editingContent === null && activeSourceMessage && activeSourceMessage.role !== "system" && !isStreaming ? (
      <button
        type="button"
        onClick={() =>
          void translate(
            activeSourceMessage.id,
            gameTranslationSources.get(activeSourceMessage.id) ?? "",
            activeSourceMessage.chatId,
            getGameTranslationSourceAliases(activeSourceMessage, segmentEdits, segmentDeletes),
          )
        }
        disabled={activeIsTranslating}
        className={ACTIVE_SEGMENT_ACTION_BTN}
        title={localizeUi(
          activeTranslatedText && gameTranslationMatchesMessage(activeSourceMessage, activeTranslationSource)
            ? "ui.chat.chatmessage.hideTranslation"
            : "ui.chat.chatmessage.translate",
        )}
        aria-label={localizeUi(
          activeTranslatedText && gameTranslationMatchesMessage(activeSourceMessage, activeTranslationSource)
            ? "ui.chat.chatmessage.hideTranslation"
            : "ui.chat.chatmessage.translate",
        )}
      >
        {activeIsTranslating ? <Spinner size="sm" /> : <Languages size={11} />}
      </button>
    ) : null;
  const activeEditButton =
    activeCanEditSegment && editingContent === null ? (
      <button
        type="button"
        onClick={() => setEditingContent(active?.content ?? "")}
        className={cn(ACTIVE_SEGMENT_ACTION_BTN, "hidden md:inline-flex")}
        title={localizeUi("ui.noodle.noodlepostcard.edit")}
      >
        <Pencil size={11} />
      </button>
    ) : null;
  const activeSaveButton =
    editingContent !== null ? (
      <button
        type="button"
        onClick={handleSaveActiveSegmentEdit}
        className="inline-flex items-center justify-center rounded bg-emerald-500/20 p-1 text-emerald-300 transition-colors hover:bg-emerald-500/30"
        title={localizeUi("ui.noodle.noodlehome.save")}
      >
        <Check size={11} />
      </button>
    ) : null;
  const activeSegmentActionCount = activeSaveButton
    ? 1
    : [activeBranchButton, activeCopyButton, activeTranslateButton, activeEditButton].filter(Boolean).length;
  const segmentActionsClear = (count: number) =>
    ({ "--mari-segment-actions-clear": `${0.5 + count * 1.3125}rem` }) as CSSProperties;
  const activeSegmentActionButtons =
    activeSaveButton || activeBranchButton || activeCopyButton || activeTranslateButton || activeEditButton ? (
      <div
        onPointerDown={(event) => event.stopPropagation()}
        onPointerUp={(event) => event.stopPropagation()}
        // Touch: 44 px buttons in a row under the box, far enough apart that no two hit areas meet (p8-06).
        className={ACTIVE_SEGMENT_ACTIONS_ROW}
      >
        {activeSaveButton ?? (
          <>
            {activeBranchButton}
            {activeCopyButton}
            {activeTranslateButton}
            {activeEditButton}
          </>
        )}
      </div>
    ) : null;

  const holdSheet =
    holdSheetOpen && active ? (
      <OvMobileMessageSheet
        chatId={activeSourceMessage?.chatId ?? ""}
        messageId={activeSourceMessageId ?? active.id}
        swipeIndex={0}
        swipeCount={1}
        copied={!!activeCopyKey && copiedMessageKey === activeCopyKey}
        onCopy={() => {
          if (activeCopyKey) void handleCopyMessage(activeCopyKey, activeCopyText);
        }}
        onEdit={activeCanEditSegment ? () => setEditingContent(active.content ?? "") : undefined}
        onBranch={
          activeCanBranchAtInput && activeSourceMessageId ? () => onBranchMessage?.(activeSourceMessageId) : undefined
        }
        more={activeTranslateButton ? <div className="mari-message-actions grid">{activeTranslateButton}</div> : null}
        onClose={() => setHoldSheetOpen(false)}
      />
    ) : null;

  const renderPeekPromptButton = (messageId: string, className: string) => (
    <Suspense fallback={null}>
      <GamePeekPromptButton messageId={messageId} className={className} onPeekPrompt={onPeekPrompt!} />
    </Suspense>
  );

  const renderStackedLogSegment = (seg: NarrationSegment, entryMessageId: string, showMessageActions: boolean) => {
    const sourceMessageId = seg.sourceMessageId ?? entryMessageId;
    const hasSourceSegmentIndex = seg.sourceSegmentIndex != null;
    const sourceSegmentIndex = seg.sourceSegmentIndex ?? 0;
    const sourceMessageRole = sourceMessageId ? (sourceMessagesById.get(sourceMessageId)?.role ?? null) : null;
    const sourceRole = seg.sourceRole ?? sourceMessageRole;
    const isUserAuthoredSource = sourceRole === "user" || sourceMessageRole === "user";
    const liveSegmentIndex = segmentIndexById.get(seg.id) ?? -1;
    // A DM turn with no action holds only the DM's scene and notes: nothing public to edit.
    const canEditMessage =
      !!onEditMessage &&
      !!sourceMessageId &&
      isUserAuthoredSource &&
      sourceMessagesById.get(sourceMessageId)?.editContent !== "";
    const canEditSegment =
      !!onEditSegment &&
      !!sourceMessageId &&
      hasSourceSegmentIndex &&
      sourceRole !== "user" &&
      sourceRole !== "system" &&
      sourceMessageId !== "party-chat";
    const canEdit = canEditMessage || canEditSegment;
    const canDeleteMessage =
      !!onDeleteMessage && !!sourceMessageId && (isUserAuthoredSource || sourceRole === "system");
    const canBranchMessage = !!onBranchMessage && !!sourceMessageId && isUserAuthoredSource;
    const sourceMessage = sourceMessageId ? (sourceMessagesById.get(sourceMessageId) ?? null) : null;
    const translatedText = sourceMessageId ? translations[sourceMessageId] : undefined;
    const translationSource = sourceMessageId ? translationSources[sourceMessageId] : undefined;
    const isTranslating = sourceMessageId ? !!translating[sourceMessageId] : false;
    const translatedSegmentText =
      sourceMessage && hasSourceSegmentIndex
        ? getGameTranslatedSegmentText(
            sourceMessage,
            translatedText,
            speakerColors,
            sourceSegmentIndex,
            hasGameSegmentOverrides(sourceMessage.id, segmentEdits, segmentDeletes),
          )
        : undefined;
    const showTranslationOnly =
      translationDisplayOnly &&
      !!sourceMessage &&
      !!translatedSegmentText &&
      !isTranslating &&
      gameTranslationMatchesMessage(sourceMessage, translationSource);
    const segmentDisplayContent = markGameDiceNumbers(
      showTranslationOnly
        ? translatedSegmentText!
        : seg.type === "readable"
          ? (seg.readableContent ?? seg.content)
          : seg.content,
      sourceMessage,
      showTranslationOnly,
    );
    const canPeekPrompt =
      showMessageActions &&
      !!onPeekPrompt &&
      !!sourceMessageId &&
      (sourceMessageRole === "assistant" || sourceMessageRole === "narrator") &&
      hasExactCachedPrompt(sourceMessage);
    const canDeleteThisSegment =
      !!onDeleteSegment &&
      !!sourceMessageId &&
      hasSourceSegmentIndex &&
      sourceRole !== "user" &&
      sourceRole !== "system" &&
      sourceMessageId !== "party-chat";
    const isEditingThis =
      editingLogSeg?.messageId === sourceMessageId && editingLogSeg?.segIndex === sourceSegmentIndex;
    const showDeleteButton = canDeleteMessage || canDeleteThisSegment;
    const copyKey =
      sourceMessageId && hasSourceSegmentIndex
        ? `log:${sourceMessageId}:${sourceSegmentIndex}`
        : sourceMessageId
          ? `log:${sourceMessageId}`
          : null;
    const copyText = seg.readableContent ?? stripGmTagsKeepReadables(seg.content);
    const stackedActionButtonClass = LOG_SEGMENT_ACTION_BTN;
    const copyButton = copyKey ? (
      <button
        type="button"
        onPointerDown={stopLogActionPointerDown}
        onClick={(event) => handleLogCopyButtonClick(event, copyKey, copyText)}
        className={stackedActionButtonClass}
        title={localizeUi("lorebook.editor.batch.copy")}
      >
        {copiedMessageKey === copyKey ? <Check size={11} /> : <Copy size={11} />}
      </button>
    ) : null;
    const branchButton = canBranchMessage ? (
      <button
        type="button"
        onPointerDown={stopLogActionPointerDown}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onBranchMessage?.(sourceMessageId);
        }}
        className={stackedActionButtonClass}
        title={localizeUi("ui.game.gamenarration.branchFromHere")}
        aria-label={localizeUi("ui.game.gamenarration.branchFromHere")}
      >
        <GitBranch size={11} />
      </button>
    ) : null;
    const peekPromptButton = canPeekPrompt ? renderPeekPromptButton(sourceMessageId, stackedActionButtonClass) : null;
    const translateButton =
      showMessageActions && hasSourceSegmentIndex && sourceMessage && sourceRole !== "system" ? (
        <button
          type="button"
          onPointerDown={stopLogActionPointerDown}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void translate(
              sourceMessageId,
              gameTranslationSources.get(sourceMessage.id) ?? "",
              sourceMessage.chatId,
              getGameTranslationSourceAliases(sourceMessage, segmentEdits, segmentDeletes),
            );
          }}
          disabled={isTranslating}
          className={stackedActionButtonClass}
          title={
            translatedText
              ? localizeUi("ui.chat.chatmessage.hideTranslation")
              : localizeUi("ui.chat.chatmessage.translate")
          }
          aria-label={
            translatedText
              ? localizeUi("ui.chat.chatmessage.hideTranslation")
              : localizeUi("ui.chat.chatmessage.translate")
          }
        >
          {isTranslating ? <Spinner size="sm" /> : <Languages size={11} />}
        </button>
      ) : null;
    const deleteButton = showDeleteButton ? (
      <button
        type="button"
        onPointerDown={stopLogActionPointerDown}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          holdStackedLogHeightForDelete();
          prepareLogDeleteNavigation(`${sourceMessageId}:${sourceSegmentIndex}`, liveSegmentIndex);
          if (canDeleteMessage && sourceMessageId) {
            onDeleteMessage?.(sourceMessageId);
          } else if (canDeleteThisSegment && sourceMessageId) {
            onDeleteSegment?.(sourceMessageId, sourceSegmentIndex);
          }
        }}
        className={cn(stackedActionButtonClass, LOG_DELETE_ACTION_BTN)}
        title={
          canDeleteThisSegment
            ? localizeUi("ui.game.gamenarration.deleteSegment")
            : localizeUi("chat.delete.dialog.title")
        }
      >
        <Trash2 size={11} />
      </button>
    ) : null;
    const editButtons = canEdit ? (
      <>
        {!isEditingThis && (
          <button
            type="button"
            onPointerDown={stopLogActionPointerDown}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              if (!sourceMessageId) return;
              const initialContent =
                (canEditMessage ? sourceMessagesById.get(sourceMessageId)?.editContent : undefined) ??
                (seg.type === "readable" ? (seg.readableContent ?? seg.content) : seg.content);
              const initialSpeaker = canEditSegment && seg.type === "dialogue" ? (seg.speaker ?? "") : undefined;
              logEditDraftRef.current = {
                content: initialContent,
                speaker: initialSpeaker,
              };
              setEditingLogSeg({
                messageId: sourceMessageId,
                segIndex: sourceSegmentIndex,
                content: initialContent,
                speaker: initialSpeaker,
                segmentType: seg.type,
                readableType: seg.readableType,
              });
            }}
            className={stackedActionButtonClass}
            title={localizeUi("ui.noodle.noodlepostcard.edit")}
          >
            <Pencil size={11} />
          </button>
        )}
        {isEditingThis && (
          <button
            type="button"
            onPointerDown={stopLogActionPointerDown}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              commitLogEdit({
                sourceMessageId,
                sourceSegmentIndex,
                canEditMessage,
                canEditSegment,
                fallbackSpeaker: seg.speaker,
              });
            }}
            className="rounded bg-emerald-500/20 p-1 text-emerald-300 transition-colors hover:bg-emerald-500/30"
            title={localizeUi("ui.noodle.noodlehome.save")}
          >
            <Check size={11} />
          </button>
        )}
      </>
    ) : null;
    const actionButtons =
      deleteButton || branchButton || peekPromptButton || translateButton || copyButton || editButtons ? (
        <div
          onPointerDown={stopLogActionPointerDown}
          onClick={(event) => event.stopPropagation()}
          className="absolute right-1.5 top-1.5 z-10 flex items-center gap-0.5 touch:gap-1"
        >
          {branchButton}
          {peekPromptButton}
          {translateButton}
          {deleteButton}
          {copyButton}
          {editButtons}
        </div>
      ) : null;
    const editSpeakerInput =
      isEditingThis && seg.type === "dialogue" && canEditSegment ? (
        <input
          key={`${sourceMessageId}:${sourceSegmentIndex}:speaker`}
          className="mb-1 w-full rounded border border-[var(--border)] bg-[var(--background)]/55 px-2 py-1 text-[0.7rem] font-semibold text-[var(--foreground)] outline-none focus:border-[var(--primary)]/45 dark:border-white/10 dark:bg-black/40 dark:text-white/90 dark:focus:border-white/30"
          defaultValue={editingLogSeg?.speaker ?? ""}
          placeholder={localizeUi("ui.game.gamenarration.speakerName")}
          onChange={(e) => {
            logEditDraftRef.current = {
              ...logEditDraftRef.current,
              speaker: e.target.value,
            };
          }}
        />
      ) : null;
    const editTextarea = isEditingThis ? (
      <textarea
        key={`${sourceMessageId}:${sourceSegmentIndex}:content`}
        ref={logEditTextareaRef}
        className="mt-1 w-full rounded border border-[var(--border)] bg-[var(--background)]/55 px-2 py-1 text-xs text-[var(--foreground)] outline-none focus:border-[var(--primary)]/45 dark:border-white/10 dark:bg-black/40 dark:text-white/90 dark:focus:border-white/30"
        style={narrationFontStyle}
        defaultValue={editingLogSeg.content}
        rows={3}
        autoFocus
        onChange={(e) => {
          logEditDraftRef.current = {
            ...logEditDraftRef.current,
            content: e.target.value,
          };
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setEditingLogSeg(null);
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            commitLogEdit({
              sourceMessageId,
              sourceSegmentIndex,
              canEditMessage,
              canEditSegment,
              fallbackSpeaker: seg.speaker,
            });
          }
        }}
      />
    ) : null;
    const partyBadge =
      seg.partyType && seg.partyType !== "main" ? (
        <span
          className={cn(
            "ml-1.5 rounded-full px-1.5 py-0.5 text-[0.45rem] font-semibold uppercase tracking-wide",
            seg.partyType === "side" && "bg-sky-500/15 text-sky-200/70",
            seg.partyType === "extra" && "bg-sky-500/15 text-sky-200/70",
            seg.partyType === "thought" && "bg-purple-500/15 text-purple-200/70",
            seg.partyType === "whisper" &&
              "bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-panel-text)]",
          )}
        >
          {PARTY_TYPE_ICONS[seg.partyType] ?? ""} {seg.partyType}
          {seg.partyType === "whisper" && seg.whisperTarget && ` -> ${seg.whisperTarget}`}
        </span>
      ) : null;

    const voiceKey = getVoiceKeyForSegment(seg);
    const voiceEntry = voiceKey ? getGameVoiceEntry(voiceKey) : undefined;
    const voicePaused = gameVoicePausedKey === voiceKey;
    const voiceActive = gameVoicePlayingKey === voiceKey;
    const voiceButton =
      voiceKey && voiceEntry && voiceEntry.status !== "error" ? (
        <span
          className="ml-1 inline-flex items-center gap-0.5"
          onPointerDown={(event) => event.stopPropagation()}
          onPointerUp={(event) => event.stopPropagation()}
          onPointerCancel={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={(event) => handleGameVoiceButtonClick(event, voiceKey)}
            disabled={voiceEntry.status === "loading"}
            className={cn(
              "inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--foreground)]/45 transition-colors hover:bg-[var(--muted)]/40 hover:text-sky-200 disabled:cursor-wait disabled:opacity-60 dark:text-white/45 dark:hover:bg-white/10",
              voiceActive && "bg-sky-400/15 text-sky-200 dark:text-sky-200",
            )}
            title={
              voiceEntry.status === "loading"
                ? localizeUi("ui.game.gamenarration.generatingVoiceOver")
                : voiceActive
                  ? voicePaused
                    ? localizeUi("ui.game.gamenarration.resumeVoiceOver")
                    : localizeUi("ui.game.gamenarration.pauseVoiceOver")
                  : localizeUi("ui.game.gamenarration.playVoiceOver")
            }
          >
            {voiceEntry.status === "loading" ? (
              <Spinner size="sm" />
            ) : voiceActive ? (
              voicePaused ? (
                <Play size={11} />
              ) : (
                <Pause size={11} />
              )
            ) : (
              <Volume2 size={11} />
            )}
          </button>
          {voiceActive && voiceEntry.status === "ready" && (
            <>
              <button
                type="button"
                onClick={(event) => handleRestartGameVoiceButtonClick(event, voiceKey)}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-sky-200 transition-colors hover:bg-[var(--muted)]/40 dark:hover:bg-white/10"
                title={localizeUi("ui.game.gamenarration.restartVoiceOver")}
              >
                <RotateCcw size={11} />
              </button>
              <button
                type="button"
                onClick={handleStopGameVoiceButtonClick}
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-sky-200 transition-colors hover:bg-[var(--muted)]/40 dark:hover:bg-white/10"
                title={localizeUi("ui.game.gamenarration.stopVoiceOver")}
              >
                <VolumeX size={11} />
              </button>
            </>
          )}
        </span>
      ) : null;

    if (seg.type === "dialogue") {
      const logAvatar = seg.speaker ? findNamedMapValue(speakerAvatarInfos, seg.speaker) : null;
      const canUploadLogPortrait = canUploadNpcPortrait(seg.speaker);
      const canGenerateLogPortrait = canGenerateNpcPortrait(seg.speaker);
      const logPortraitGenerating = isNpcPortraitGenerating(seg.speaker);
      return (
        <div
          key={seg.id}
          className={cn(
            "group/logseg relative flex gap-2 rounded-lg border px-2.5 py-2 pr-20",
            seg.partyType === "thought"
              ? "border-purple-400/10 bg-purple-950/15"
              : seg.partyType === "whisper"
                ? "border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)]"
                : seg.partyType === "side" || seg.partyType === "extra"
                  ? "border-sky-400/10 bg-sky-950/15"
                  : "border-[var(--border)] bg-[var(--muted)]/20 dark:border-white/5 dark:bg-black/20",
          )}
        >
          {actionButtons}
          {canUploadLogPortrait ? (
            <div className="group/log-avatar relative shrink-0">
              <button
                type="button"
                onClick={(event) => handleNpcPortraitAvatarClick(event, seg.speaker)}
                className="rounded-lg transition-transform hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25 dark:focus:ring-white/20"
                title={localizeUi("ui.game.npcsview.uploadOrReplaceNpcPortrait")}
              >
                {logAvatar ? (
                  <CroppedAvatar
                    src={logAvatar.url}
                    alt={seg.speaker || ""}
                    crop={logAvatar.crop}
                    className="h-7 w-7 rounded-lg border border-[var(--border)] transition-colors hover:border-[var(--primary)]/35 dark:border-white/10 dark:hover:border-white/25"
                    onLoadError={
                      canGenerateLogPortrait && seg.speaker
                        ? () => onNpcPortraitLoadError?.(seg.speaker as string)
                        : undefined
                    }
                  />
                ) : (
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--accent)] text-[0.5rem] font-bold transition-colors hover:border-[var(--primary)]/35 dark:border-white/10 dark:hover:border-white/25">
                    {(seg.speaker || "?")[0]}
                  </div>
                )}
              </button>
              {canGenerateLogPortrait && (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    triggerNpcPortraitGenerate(seg.speaker);
                  }}
                  disabled={logPortraitGenerating}
                  className={cn(
                    "absolute -right-1 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-[var(--primary)] opacity-0 ring-1 ring-white/15 transition-opacity disabled:cursor-wait md:group-hover/log-avatar:opacity-100",
                    (logPortraitGenerating || isMobilePortraitActionsVisible(seg.speaker)) && "max-md:opacity-100",
                  )}
                  title={localizeUi("ui.game.npcsview.generateNpcPortrait")}
                >
                  {logPortraitGenerating ? <Spinner size="sm" /> : <Wand2 size="0.6rem" />}
                </button>
              )}
            </div>
          ) : logAvatar ? (
            <CroppedAvatar
              src={logAvatar.url}
              alt={seg.speaker || ""}
              crop={logAvatar.crop}
              className="h-7 w-7 shrink-0 rounded-lg border border-[var(--border)] dark:border-white/10"
              onLoadError={
                canGenerateLogPortrait && seg.speaker
                  ? () => onNpcPortraitLoadError?.(seg.speaker as string)
                  : undefined
              }
            />
          ) : (
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--accent)] text-[0.5rem] font-bold dark:border-white/10">
              {(seg.speaker || "?")[0]}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center">
              <span
                className={cn("min-w-0 truncate text-[0.6875rem] font-bold", nameColorClass(seg.speaker))}
                style={
                  nameColorStyle(findNamedMapValue(speakerNameColors, seg.speaker ?? "") ?? seg.color) ?? {
                    color: "rgb(186 230 253)",
                  }
                }
              >
                {speakerLabel(seg.speaker)}
              </span>
              {partyBadge}
              {voiceButton}
            </div>
            {isEditingThis ? (
              <>
                {editSpeakerInput}
                {editTextarea}
              </>
            ) : (
              <div
                className={cn(
                  "mt-0.5 text-xs leading-relaxed text-[var(--foreground)]/80 dark:text-white/80",
                  seg.partyType === "thought" ? "italic opacity-80" : "font-semibold",
                  dialogueColorClass(seg.color),
                )}
                style={seg.color ? { ...narrationFontStyle, color: seg.color } : narrationFontStyle}
                dangerouslySetInnerHTML={{
                  __html: formattedNarrationHtml(segmentDisplayContent, gameTextEffectsEnabled),
                }}
              />
            )}
            {!showTranslationOnly &&
              renderTranslationPanel(sourceMessage, translatedSegmentText, showMessageActions && isTranslating, "mt-1")}
          </div>
        </div>
      );
    }

    if (seg.type === "system") {
      return (
        <div
          key={seg.id}
          className="group/logseg relative rounded-lg border border-cyan-400/15 bg-cyan-950/15 px-2.5 py-2 pr-20 text-[var(--foreground)]/80 dark:text-cyan-50/80"
        >
          {actionButtons}
          <div className="mb-1 text-[0.6rem] font-semibold uppercase tracking-wide text-cyan-800 dark:text-cyan-200/80">
            {localizeUi("ui.characters.advancedtab.system")}
          </div>
          {isEditingThis ? (
            editTextarea
          ) : (
            <div
              className="whitespace-pre-wrap break-words text-xs leading-relaxed"
              style={narrationFontStyle}
              dangerouslySetInnerHTML={{
                __html: formattedNarrationHtml(segmentDisplayContent, gameTextEffectsEnabled),
              }}
            />
          )}
        </div>
      );
    }

    if (seg.type === "readable") {
      return (
        <div
          key={seg.id}
          className="group/logseg relative rounded-lg border border-amber-400/15 bg-amber-950/15 px-2.5 py-2 pr-20"
        >
          {actionButtons}
          <div className="mb-1 text-[0.6rem] font-semibold uppercase tracking-wide text-amber-300/80">
            {seg.readableType === "book"
              ? localizeUi("ui.game.libraryview.book")
              : localizeUi("ui.game.libraryview.note")}
          </div>
          {isEditingThis ? (
            editTextarea
          ) : (
            <div
              className="text-xs italic leading-relaxed text-amber-200/70"
              style={narrationFontStyle}
              dangerouslySetInnerHTML={{
                __html: formattedNarrationHtml(segmentDisplayContent, gameTextEffectsEnabled),
              }}
            />
          )}
          {!showTranslationOnly &&
            renderTranslationPanel(sourceMessage, translatedSegmentText, showMessageActions && isTranslating, "mt-1")}
        </div>
      );
    }

    return (
      <div
        key={seg.id}
        className="group/logseg relative rounded-lg border border-[var(--border)] bg-[var(--muted)]/20 px-2.5 py-2 pr-20 dark:border-white/5 dark:bg-black/20"
      >
        {actionButtons}
        <div className="mb-1 flex items-center">
          <span className="text-[0.6rem] font-semibold uppercase tracking-wide text-[var(--foreground)]/75 dark:text-white/80">
            {localizeUi("ui.game.gamenarration.narration")}
          </span>
          {voiceButton}
        </div>
        {isEditingThis ? (
          editTextarea
        ) : (
          <div
            className="text-xs leading-relaxed text-[var(--foreground)]/80 dark:text-white/80"
            style={narrationStyle}
            dangerouslySetInnerHTML={{
              __html: formattedNarrationHtml(segmentDisplayContent, gameTextEffectsEnabled),
            }}
          />
        )}
        {!showTranslationOnly &&
          renderTranslationPanel(sourceMessage, translatedSegmentText, showMessageActions && isTranslating, "mt-1")}
      </div>
    );
  };

  return (
    <div
      className={cn(
        "relative flex min-h-0 flex-1 items-end px-3 pb-[max(0.75rem,var(--mari-bottom-clearance))] pt-[max(5rem,var(--game-top-float-reserve,0px))] md:pt-[max(6rem,var(--game-top-float-reserve,0px))] sm:px-6 md:pb-4",
        passThrough && "pointer-events-none",
      )}
    >
      {/* Readability scrim. It darkens the whole scene, not just the panel, so it has to fade
          out with the panel — otherwise collapsing hides the text but keeps the art dimmed. */}
      <div
        className={cn(
          "pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-black/15 to-transparent transition-opacity duration-300",
          effectiveCollapsed && "opacity-0",
        )}
      />

      <div
        data-tour="game-dialogue"
        className={cn(
          "relative z-10 mx-auto flex h-full max-h-[calc(100svh-7rem)] min-h-0 w-full max-w-4xl flex-col justify-end md:max-h-[calc(100svh-8rem)]",
          passThrough && "pointer-events-none",
        )}
      >
        <div
          className={cn(
            "min-h-0 flex flex-1 flex-col justify-end overflow-hidden",
            passThrough && "pointer-events-none [&>*]:pointer-events-auto",
          )}
        >
          {/* Stacked mode parks a second log card above the panel, so it collapses with it —
              otherwise "collapse" leaves stacked users looking at most of the same wall of text. */}
          {!effectiveCollapsed &&
            useStackedLogDisplay &&
            (stackedLogEntries.length > 0 || stackedLogHeldHeight !== null) && (
              <div
                ref={stackedLogShellRef}
                className="mari-chat-style-surface mari-game-narration-surface mari-game-stacked-log mb-2 rounded-2xl border border-[var(--border)] bg-[var(--card)]/70 p-2 shadow-[0_16px_38px_rgba(0,0,0,0.35)] backdrop-blur-md [overflow-anchor:none] dark:border-white/10 dark:bg-black/40"
                style={stackedLogHeldHeight !== null ? { minHeight: `${stackedLogHeldHeight}px` } : undefined}
                data-game-skip-bg-nav="true"
              >
                <div
                  ref={stackedLogRef}
                  className="flex max-h-[22svh] min-h-0 flex-col gap-1.5 overflow-y-auto pr-1 [overflow-anchor:none] [overflow-wrap:anywhere] sm:max-h-[26svh] md:max-h-[32svh]"
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    setStackedLogPinned(el.scrollHeight - el.scrollTop - el.clientHeight < 32);
                  }}
                >
                  {stackedLogEntries.map((entry) => {
                    const messageActionSegmentIndex = getLogActionSegmentIndex(entry.segments);
                    return (
                      <div key={entry.messageId} className="space-y-1.5">
                        {entry.segments.map((seg, index) =>
                          renderStackedLogSegment(seg, entry.messageId, index === messageActionSegmentIndex),
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* Side remarks — small floating box shown with the dialogue they follow */}
          {activeSideLines.length > 0 && doneTyping && (
            <div
              data-game-skip-bg-nav="true"
              className="relative z-20 mb-2 flex max-h-[min(16rem,38vh)] w-full flex-col space-y-1.5 overflow-x-hidden overflow-y-auto pr-1"
            >
              {activeSideLines.map((line, i) => {
                const expressionAvatar =
                  line.type === "side" || line.type === "extra"
                    ? resolveExpressionAvatar(line.character, line.expression)
                    : null;
                const charAvatar = expressionAvatar ?? findNamedMapValue(speakerAvatarInfos, line.character) ?? null;
                const charColor = findNamedMapValue(speakerColors, line.character);
                const charNameColor = findNamedMapValue(speakerNameColors, line.character);
                const sideVoiceKey = active ? getVoiceKeyForSideLine(active, line, i) : null;
                const voiceEntry = sideVoiceKey ? getGameVoiceEntry(sideVoiceKey) : undefined;
                const voicePaused = gameVoicePausedKey === sideVoiceKey;
                const voiceActive = gameVoicePlayingKey === sideVoiceKey;
                const sourceMessageId = line.voiceSourceMessageId ?? active?.sourceMessageId ?? null;
                const sourceSegmentIndex = line.voiceSourceSegmentIndex ?? active?.sourceSegmentIndex ?? null;
                const sourceMessage = sourceMessageId ? (sourceMessagesById.get(sourceMessageId) ?? null) : null;
                const translatedText = sourceMessageId ? translations[sourceMessageId] : undefined;
                const translationSource = sourceMessageId ? translationSources[sourceMessageId] : undefined;
                const isTranslating = sourceMessageId ? !!translating[sourceMessageId] : false;
                const translatedSegmentText =
                  sourceMessage && sourceSegmentIndex != null
                    ? getGameTranslatedSegmentText(
                        sourceMessage,
                        translatedText,
                        speakerColors,
                        sourceSegmentIndex,
                        hasGameSegmentOverrides(sourceMessage.id, segmentEdits, segmentDeletes),
                      )
                    : undefined;
                const showTranslationOnly =
                  translationDisplayOnly &&
                  !!sourceMessage &&
                  !!translatedSegmentText &&
                  !isTranslating &&
                  gameTranslationMatchesMessage(sourceMessage, translationSource);
                const displayedLine = showTranslationOnly ? { ...line, content: translatedSegmentText! } : line;
                const translationPanel =
                  !showTranslationOnly && sourceMessage
                    ? renderTranslationPanel(sourceMessage, translatedSegmentText, isTranslating, "mt-1.5")
                    : null;
                const voiceControl =
                  sideVoiceKey && voiceEntry && voiceEntry.status !== "error" ? (
                    <span
                      className="ml-auto inline-flex items-center gap-0.5"
                      onPointerDown={(event) => event.stopPropagation()}
                      onPointerUp={(event) => event.stopPropagation()}
                      onPointerCancel={(event) => event.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={(event) => handleGameVoiceButtonClick(event, sideVoiceKey)}
                        disabled={voiceEntry.status === "loading"}
                        className={cn(
                          "inline-flex h-5 w-5 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/10 hover:text-sky-200 disabled:cursor-wait disabled:opacity-60",
                          voiceActive && "bg-sky-400/15 text-sky-200",
                        )}
                        title={
                          voiceEntry.status === "loading"
                            ? localizeUi("ui.game.gamenarration.generatingVoiceOver")
                            : voiceActive
                              ? voicePaused
                                ? localizeUi("ui.game.gamenarration.resumeVoiceOver")
                                : localizeUi("ui.game.gamenarration.pauseVoiceOver")
                              : localizeUi("ui.game.gamenarration.playVoiceOver")
                        }
                        aria-label={
                          voiceEntry.status === "loading"
                            ? localizeUi("ui.game.gamenarration.generatingVoiceOver")
                            : voiceActive
                              ? voicePaused
                                ? localizeUi("ui.game.gamenarration.resumeVoiceOver")
                                : localizeUi("ui.game.gamenarration.pauseVoiceOver")
                              : localizeUi("ui.game.gamenarration.playVoiceOver")
                        }
                      >
                        {voiceEntry.status === "loading" ? (
                          <Spinner size="sm" />
                        ) : voiceActive ? (
                          voicePaused ? (
                            <Play size={11} />
                          ) : (
                            <Pause size={11} />
                          )
                        ) : (
                          <Volume2 size={11} />
                        )}
                      </button>
                    </span>
                  ) : null;
                return (
                  <div
                    key={`${line.character}-side-${i}`}
                    className="flex w-full justify-end animate-party-slide-in"
                    style={{ animationDelay: `${i * 80}ms` }}
                  >
                    <PartyOverlayBox
                      line={displayedLine}
                      avatar={charAvatar}
                      color={charColor}
                      colorClassName={dialogueColorClass(charColor)}
                      nameColor={charNameColor}
                      voiceControl={voiceControl}
                      translation={translationPanel}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* Party turn loading indicator — only show as banner when player input isn't the active VN segment */}
          {partyTurnPending && !scenePreparing && !active?.id?.startsWith("party-chat-input-") && (
            <div className="mb-2 flex shrink-0 items-center gap-1.5 rounded-xl border border-sky-500/15 bg-sky-500/5 px-3 py-1.5 backdrop-blur-md">
              <MessageCircle size={12} className="animate-pulse text-sky-300/70" />
              <span className="text-[0.6875rem] text-sky-200/60">
                {localizeUi("ui.game.gamenarration.thePartyIsReacting")}
              </span>
            </div>
          )}

          {/* Choice cards from GM — rendered above narration so they don't overlap */}
          {choicesSlot}

          {/* Widget slot — mobile widget icons sit above the narration box */}
          {widgetSlot}

          {/* Skill check result — shown above the narration box until dismissed */}
          {skillCheckSlot}

          {/* Dice roll result — shown closest to the narration box until dismissed */}
          {diceResultSlot}
        </div>

        {/* Collapsed: the panel unmounts and the handle takes its place. The
            `data-tour="game-dialogue"` wrapper around both must NEVER unmount or render
            nothing — GameSurface measures its bounding rect and ResizeObserves it to decide
            the HUD widget layout, and a null rect flips that layout to compact. */}
        {effectiveCollapsed ? (
          passThrough ? (
            <div className="pointer-events-auto contents">{collapsedNarrationHandle}</div>
          ) : (
            collapsedNarrationHandle
          )
        ) : (
          <div
            ref={activePanelRef}
            data-game-skip-bg-nav="true"
            data-component="GameNarration.ActivePanel"
            // Theme hooks, like a chat message's (lib/message-hooks.ts): the narration box is a message
            // from the narrator, or from whoever speaks in the current line of dialogue.
            data-mari-part="message"
            data-game-narration="true"
            data-message-role={active?.type === "dialogue" && active.speaker ? "assistant" : "narrator"}
            data-character-name={active?.type === "dialogue" && active.speaker ? active.speaker : undefined}
            data-character={active?.type === "dialogue" && active.speaker ? slugForCss(active.speaker) : undefined}
            data-segment-type={active?.type ?? undefined}
            data-expression={active?.type === "dialogue" && active.sprite ? active.sprite : undefined}
            className="pointer-events-auto mari-chat-style-surface mari-game-narration-surface shrink-0 rounded-2xl border border-[var(--border)] bg-[var(--card)]/90 p-3 shadow-[0_16px_38px_rgba(0,0,0,0.45)] backdrop-blur-md dark:border-white/15 dark:bg-black/50"
          >
            <WindowTitle
              title={
                active?.type === "dialogue" && active.speaker
                  ? active.speaker
                  : localizeUi("ui.chat.chatmessage.narrator")
              }
              where="narration"
            />
            {/* Scene preparation gate: wait for effects before showing narration */}
            {sceneIsPreparing && (
              <div className="flex items-center gap-2 py-3">
                <Spinner size="md" className="text-[var(--foreground)]/70 dark:text-white/70" />
                <span className="text-sm text-[var(--muted-foreground)] dark:text-white/70">
                  {assetsGenerating
                    ? localizeUi("ui.game.gamenarration.generatingSprites")
                    : localizeUi("ui.game.gamenarration.preparingScene")}
                </span>
              </div>
            )}

            {/* Scene analysis failed: show retry / skip inline only when no narration content available */}
            {sceneAnalysisFailed && !active && (
              <div className="flex flex-col items-center gap-2 py-3">
                <span className="text-sm text-red-300/80">
                  {localizeUi("ui.game.gamesurfacecomponent.sceneAnalysisFailed")}
                </span>
                <div className="flex gap-2">
                  {onRetryScene && (
                    <button onClick={onRetryScene} className={NARRATION_ACTION_BTN}>
                      <RefreshCw size={12} />
                      {localizeUi("ui.game.gamesurfacecomponent.retry")}
                    </button>
                  )}
                  {onSkipScene && (
                    <button onClick={onSkipScene} className={NARRATION_ACTION_BTN}>
                      {localizeUi("onboarding.actions.skip")}
                    </button>
                  )}
                </div>
              </div>
            )}

            {(outcomeNarrationFailed || !!brokenTurn) && !isStreaming && !scenePreparing && (
              <div
                role="status"
                className="flex flex-wrap items-center gap-2 py-3 text-sm text-[var(--muted-foreground)]"
              >
                <span>
                  {/* A shared room's reply can't be regenerated, so its notice only says what went wrong. */}
                  {localizeUi(
                    brokenTurn === "wordless"
                      ? retryBrokenTurn
                        ? "ui.game.gamenarration.brokenTurnWordless"
                        : "ui.game.gamenarration.brokenTurnWordlessRoom"
                      : brokenTurn === "refusal"
                        ? retryBrokenTurn
                          ? "ui.game.gamenarration.brokenTurnRefusal"
                          : "ui.game.gamenarration.brokenTurnRefusalRoom"
                        : brokenTurn
                          ? retryBrokenTurn
                            ? "ui.game.gamenarration.brokenTurnCut"
                            : "ui.game.gamenarration.brokenTurnCutRoom"
                          : "ui.game.gamenarration.outcomeNarrationFailed",
                  )}
                </span>
                {retryBrokenTurn && (
                  <button type="button" onClick={retryBrokenTurn} className={NARRATION_ACTION_BTN}>
                    <RefreshCw size={12} />
                    {localizeUi("ui.game.gamenarration.retryOutcomeNarration")}
                  </button>
                )}
              </div>
            )}

            {/* GM generation failed — show inline retry */}
            {generationFailed && !isStreaming && !scenePreparing && !sceneAnalysisFailed && onRetryGeneration && (
              <div className="flex items-center gap-2 py-3">
                <span className="text-sm text-red-300/80">{localizeUi("ui.game.gamenarration.generationFailed")}</span>
                <button
                  onClick={onRetryGeneration}
                  className="mari-chat-style-control mari-game-action flex items-center gap-1.5 rounded-lg bg-[var(--muted)]/30 px-3 py-1.5 text-xs text-[var(--foreground)]/70 transition-colors hover:bg-[var(--muted)]/50 hover:text-[var(--foreground)] dark:bg-white/10 dark:text-white/70 dark:hover:bg-white/20 dark:hover:text-white"
                >
                  <RefreshCw size={12} />
                  {localizeUi("ui.game.gamesurfacecomponent.retry")}
                </button>
              </div>
            )}

            {!scenePreparing &&
              !active &&
              !isStreaming &&
              !sceneAnalysisFailed &&
              !outcomeNarrationFailed &&
              !brokenTurn && (
                <p className="text-sm text-[var(--muted-foreground)]">
                  {localizeUi("ui.game.gamenarration.sendAnActionToBeginTheScene")}
                </p>
              )}

            {!scenePreparing && active && active.type === "dialogue" && (
              <>
                {/* VN-style dialogue: avatar left, text right, name top-left */}
                {(() => {
                  const activeCanUploadPortrait = canUploadNpcPortrait(active.speaker);
                  const activeCanGeneratePortrait = canGenerateNpcPortrait(active.speaker);
                  const activePortraitGenerating = isNpcPortraitGenerating(active.speaker);
                  return (
                    <div className="flex min-w-0 gap-3 max-[420px]:gap-2" style={gameAvatarScaleStyle}>
                      {/* Left: Speaker avatar with reaction indicator */}
                      {/* Inert theming hook — see experience-dialogue-wrap below. */}
                      <div className="experience-dialogue-avatar relative flex shrink-0 flex-col items-center gap-1">
                        {activeCanUploadPortrait ? (
                          <div className="group/avatar relative">
                            <button
                              type="button"
                              onClick={(event) => handleNpcPortraitAvatarClick(event, active.speaker)}
                              className="rounded-xl transition-transform hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-white/30"
                              title={localizeUi("ui.game.npcsview.uploadOrReplaceNpcPortrait")}
                            >
                              {activeAvatar ? (
                                <CroppedAvatar
                                  src={activeAvatar.url}
                                  alt={active.speaker || ""}
                                  crop={activeAvatar.crop}
                                  className={cn(GAME_DIALOGUE_AVATAR_CLASS, "transition-colors hover:border-white/30")}
                                  onLoadError={
                                    activeCanGeneratePortrait && active.speaker
                                      ? () => onNpcPortraitLoadError?.(active.speaker as string)
                                      : undefined
                                  }
                                />
                              ) : (
                                <ArtIcon
                                  kind="portraits"
                                  ids={[artPortraitFor(active.speaker ?? "", active.sprite)]}
                                  label={active.speaker || undefined}
                                  className={GAME_DIALOGUE_AVATAR_CLASS}
                                  fallback={
                                    <img
                                      src="/npc-silhouette.svg"
                                      alt={active.speaker || "?"}
                                      className={cn(
                                        GAME_DIALOGUE_AVATAR_CLASS,
                                        "object-cover transition-colors hover:border-white/30",
                                      )}
                                    />
                                  }
                                />
                              )}
                            </button>
                            {activeCanGeneratePortrait && (
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  triggerNpcPortraitGenerate(active.speaker);
                                }}
                                disabled={activePortraitGenerating}
                                className={cn(
                                  "absolute right-0.5 top-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-[var(--primary)] opacity-0 shadow-lg ring-1 ring-white/15 transition-opacity hover:bg-black/85 disabled:cursor-wait md:group-hover/avatar:opacity-100",
                                  (activePortraitGenerating || isMobilePortraitActionsVisible(active.speaker)) &&
                                    "max-md:opacity-100",
                                )}
                                title={localizeUi("ui.game.npcsview.generateNpcPortrait")}
                              >
                                {activePortraitGenerating ? <Spinner size="sm" /> : <Wand2 size="0.75rem" />}
                              </button>
                            )}
                          </div>
                        ) : activeAvatar ? (
                          <CroppedAvatar
                            src={activeAvatar.url}
                            alt={active.speaker || ""}
                            crop={activeAvatar.crop}
                            className={GAME_DIALOGUE_AVATAR_CLASS}
                            onLoadError={
                              activeCanGeneratePortrait && active.speaker
                                ? () => onNpcPortraitLoadError?.(active.speaker as string)
                                : undefined
                            }
                          />
                        ) : (
                          <ArtIcon
                            kind="portraits"
                            ids={[artPortraitFor(active.speaker ?? "", active.sprite)]}
                            label={active.speaker || undefined}
                            className={GAME_DIALOGUE_AVATAR_CLASS}
                            fallback={
                              <img
                                src="/npc-silhouette.svg"
                                alt={active.speaker || "?"}
                                className={cn(GAME_DIALOGUE_AVATAR_CLASS, "object-cover")}
                              />
                            }
                          />
                        )}
                        <ExpressionReaction expression={active.sprite} />
                      </div>

                      {/* Right: Name + Dialogue text */}
                      <div className="flex min-w-0 flex-1 flex-col">
                        <div className="mb-1.5 flex items-center justify-between">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {/* Inert theming hook. The inner span lets a skewed name plate counter-skew its
                              text; unstyled it collapses to plain inline text. */}
                            <span
                              className={cn(
                                "experience-dialogue-speaker text-sm font-bold [overflow-wrap:anywhere]",
                                nameColorClass(active.speaker),
                              )}
                              style={
                                nameColorStyle(
                                  findNamedMapValue(speakerNameColors, active.speaker ?? "") ?? active.color,
                                ) ?? { color: "rgb(186 230 253)" }
                              }
                            >
                              <span>{speakerLabel(active.speaker)}</span>
                            </span>
                            {active.partyType && active.partyType !== "main" && (
                              <span
                                className={cn(
                                  "rounded-full px-1.5 py-0.5 text-[0.5rem] font-semibold uppercase tracking-wide",
                                  active.partyType === "thought" && "bg-purple-500/15 text-purple-200/70",
                                  active.partyType === "whisper" &&
                                    "bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-panel-text)]",
                                )}
                              >
                                {PARTY_TYPE_ICONS[active.partyType] ?? ""} {active.partyType}
                                {active.partyType === "whisper" && active.whisperTarget && ` → ${active.whisperTarget}`}
                              </span>
                            )}
                          </div>
                        </div>

                        <div
                          className={cn(
                            "relative",
                            // Inert theming hook: an experience reshapes the dialogue box from under its
                            // surface class. Nothing in the base engine styles it, so Classic is unchanged.
                            (!active.partyType || active.partyType === "main") && "experience-dialogue-wrap",
                          )}
                        >
                          <div
                            ref={activeSegmentScrollRef}
                            {...holdProps}
                            aria-label={holdProps.role ? localizeUi("ui.game.gamenarration.narration") : undefined}
                            // The finger's release after a hold is not a tap that steps the narration on.
                            data-game-skip-bg-nav={holdSheetOpen ? "true" : undefined}
                            onPointerDown={(event) => {
                              holdProps.onPointerDown?.(event);
                              handleMobileSegmentPointerDown(event, active);
                            }}
                            onPointerUp={(event) => {
                              holdProps.onPointerUp?.();
                              handleMobileSegmentTapToEdit(event, active);
                            }}
                            className={cn(
                              "game-narration-prose max-h-[45svh] overflow-y-auto rounded-xl border px-3 py-2.5 md:max-h-48",
                              active.partyType === "thought"
                                ? "border-purple-400/10 bg-purple-950/20"
                                : active.partyType === "whisper"
                                  ? "border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)]"
                                  : "experience-dialogue-bubble border-[var(--border)] bg-[var(--muted)]/20 dark:border-white/10 dark:bg-black/35",
                              activeSegmentActionButtons && ACTIVE_SEGMENT_ACTIONS_CLEARANCE,
                            )}
                            style={segmentActionsClear(activeSegmentActionCount)}
                          >
                            {editingContent !== null ? (
                              <textarea
                                ref={editTextareaRef}
                                value={editingContent}
                                onChange={(e) => setEditingContent(e.target.value)}
                                className="w-full resize-none rounded bg-transparent text-sm leading-relaxed text-[var(--foreground)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--primary)]/40"
                                style={narrationFontStyle}
                                rows={3}
                                autoFocus
                              />
                            ) : (
                              <TypewriterHtml
                                className={cn(
                                  "text-sm leading-relaxed",
                                  active.partyType === "thought" ? "italic opacity-80" : "font-semibold",
                                  dialogueColorClass(active.color),
                                  doneTyping
                                    ? ""
                                    : "after:ml-0.5 after:inline-block after:h-4 after:w-[1px] after:animate-pulse after:bg-[var(--foreground)]/60 after:align-middle dark:after:bg-white/60",
                                )}
                                style={
                                  active.color
                                    ? ({
                                        ...narrationFontStyle,
                                        color: active.color,
                                        "--speaker-color": active.color,
                                      } as CSSProperties)
                                    : narrationStyle
                                }
                                position={typewriterPosition}
                                renderHtml={renderActiveHtml}
                              />
                            )}
                          </div>
                          {activeSegmentActionButtons}
                          {holdSheet}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Inline party loading indicator — shown beneath the player's input dialogue */}
                {partyTurnPending && active.id?.startsWith("party-chat-input-") && (
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <MessageCircle size={12} className="animate-pulse text-sky-300/70" />
                    <span className="text-xs text-sky-200/60">
                      {localizeUi("ui.game.gamenarration.thePartyIsReacting")}
                    </span>
                  </div>
                )}

                {doneTyping &&
                  !showActiveTranslationOnly &&
                  renderTranslationPanel(activeSourceMessage, activeTranslatedSegmentText, activeIsTranslating, "mt-2")}

                <div className="mt-2 flex items-center justify-between" data-mari-part="game-tools-row">
                  {renderGameTools(false)}
                  {navControls}
                </div>
              </>
            )}

            {!scenePreparing && active && active.type === "narration" && (
              <>
                {/* Narration: centered, no avatar */}
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[var(--muted)]/30 px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--foreground)]/90 dark:bg-white/10 dark:text-white/90">
                    {localizeUi("ui.game.gamenarration.narration")}
                  </span>
                </div>

                <div className="relative">
                  <div
                    ref={activeSegmentScrollRef}
                    {...holdProps}
                    aria-label={holdProps.role ? localizeUi("ui.game.gamenarration.narration") : undefined}
                    data-game-skip-bg-nav={holdSheetOpen ? "true" : undefined}
                    onPointerDown={(event) => {
                      holdProps.onPointerDown?.(event);
                      handleMobileSegmentPointerDown(event, active);
                    }}
                    onPointerUp={(event) => {
                      holdProps.onPointerUp?.();
                      handleMobileSegmentTapToEdit(event, active);
                    }}
                    className={cn(
                      "relative game-narration-prose max-h-[45svh] overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--muted)]/20 px-3 py-2.5 md:max-h-48 dark:border-white/10 dark:bg-black/35",
                      activeSegmentActionButtons && ACTIVE_SEGMENT_ACTIONS_CLEARANCE,
                    )}
                    style={segmentActionsClear(activeSegmentActionCount)}
                  >
                    {editingContent !== null ? (
                      <textarea
                        ref={editTextareaRef}
                        value={editingContent}
                        onChange={(e) => setEditingContent(e.target.value)}
                        className="w-full resize-none bg-transparent text-sm leading-relaxed text-[var(--foreground)] outline-none"
                        style={narrationFontStyle}
                        rows={3}
                        autoFocus
                      />
                    ) : (
                      <TypewriterHtml
                        className={cn(
                          "text-sm leading-relaxed",
                          doneTyping
                            ? ""
                            : "after:ml-0.5 after:inline-block after:h-4 after:w-[1px] after:animate-pulse after:bg-[var(--foreground)]/60 after:align-middle dark:after:bg-white/60",
                        )}
                        style={narrationStyle}
                        position={typewriterPosition}
                        renderHtml={renderActiveHtml}
                      />
                    )}
                  </div>
                  {activeSegmentActionButtons}
                  {holdSheet}
                </div>

                {doneTyping &&
                  !showActiveTranslationOnly &&
                  renderTranslationPanel(activeSourceMessage, activeTranslatedSegmentText, activeIsTranslating, "mt-2")}

                <div className="mt-2 flex items-center justify-between" data-mari-part="game-tools-row">
                  {renderGameTools(false)}
                  {navControls}
                </div>
              </>
            )}

            {/* Readable segment: note or book found in the narrative */}
            {!scenePreparing && active && active.type === "readable" && (
              <>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[var(--muted)]/30 px-2 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--foreground)]/70 dark:bg-white/10 dark:text-white/70">
                    {active.readableType === "book"
                      ? localizeUi("ui.game.libraryview.book")
                      : localizeUi("ui.game.libraryview.note")}
                  </span>
                </div>

                <div className="relative">
                  <div
                    ref={activeSegmentScrollRef}
                    className={cn(
                      "relative game-narration-prose max-h-[45svh] overflow-y-auto rounded-xl border border-amber-400/20 bg-amber-950/20 px-3 py-2.5 md:max-h-48",
                      (activeCopyButton || activeTranslateButton) && ACTIVE_SEGMENT_ACTIONS_CLEARANCE,
                    )}
                    style={segmentActionsClear([activeCopyButton, activeTranslateButton].filter(Boolean).length)}
                  >
                    <TypewriterHtml
                      className={cn(
                        "text-sm italic leading-relaxed text-amber-200/80",
                        doneTyping
                          ? ""
                          : "after:ml-0.5 after:inline-block after:h-4 after:w-[1px] after:animate-pulse after:bg-amber-200/60 after:align-middle",
                      )}
                      style={narrationFontStyle}
                      position={typewriterPosition}
                      renderHtml={renderActiveHtml}
                    />
                  </div>
                  {(activeCopyButton || activeTranslateButton) && (
                    <div
                      onPointerDown={(event) => event.stopPropagation()}
                      onPointerUp={(event) => event.stopPropagation()}
                      onClick={(event) => event.stopPropagation()}
                      className={ACTIVE_SEGMENT_ACTIONS_ROW}
                    >
                      {activeCopyButton}
                      {activeTranslateButton}
                    </div>
                  )}
                </div>

                {doneTyping &&
                  !showActiveTranslationOnly &&
                  renderTranslationPanel(activeSourceMessage, activeTranslatedSegmentText, activeIsTranslating, "mt-2")}

                <div className="mt-2 flex items-center justify-between" data-mari-part="game-tools-row">
                  {renderGameTools(true)}
                  {navControls}
                </div>
              </>
            )}

            {!scenePreparing && combatStatusNotice}

            {/* Inline input — appears inside the narration box once all segments are read,
              or after the player has CONFIRMED an interrupt (not just opened the modal).
              Gating on `interruptCommitted` (not `interruptPending`) keeps the input bar
              from showing in the background while the confirmation modal is still open.
              While reviewing the past via wheel-nav, the input is hidden — the player is
              looking at history, not typing. */}
            {playerInputAvailable && <div className="mt-2">{inputSlot}</div>}

            {/* Also show input when no narration at all (start of scene) */}
            {!scenePreparing && !active && !isStreaming && !sceneAnalysisFailed && inputSlot && (
              <div className="mt-2">
                {showLogsButton && logEntries.length > 0 && (
                  <div className="mb-2">
                    <button
                      onClick={() => setLogsOpen(true)}
                      aria-label={localizeUi("ui.game.gamesurfacecomponent.logs")}
                      className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-white/75 transition-colors hover:bg-white/10"
                    >
                      <ScrollText size={12} />
                      <span className="hidden sm:inline">{localizeUi("ui.game.gamesurfacecomponent.logs")}</span>
                    </button>
                  </div>
                )}
                {inputSlot}
              </div>
            )}

            {isStreaming && <GameGenerationStatus />}
          </div>
        )}
      </div>

      {/* Logs: drawn on the page's own layer, so it centres in the window above the sidebar. Inside the game
          surface it was placed against the main area, which holds its size, and came out clipped (panel 4, #14). */}
      {logsOpen &&
        showLogsButton &&
        createPortal(
          <div
            className="pointer-events-auto fixed inset-0 z-[10000] flex items-center justify-center bg-black/80"
            data-game-skip-bg-nav="true"
            role="dialog"
            aria-modal="true"
            {...logsBackdropDismiss}
          >
            <div
              data-game-section="logs"
              className={cn(
                GAME_SECTION_CLASS,
                "relative mx-4 flex max-h-[80vh] w-full max-w-2xl flex-col rounded-2xl border border-white/15 bg-[var(--card)] shadow-2xl",
              )}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">
                    {localizeUi("ui.game.gamenarration.sessionLogs")}
                  </h3>
                  {logEntries.length > 0 && (
                    <p className="text-[0.65rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.selection.showingOfTotal", {
                        shown: visibleLogEntries.length,
                        total: logEntries.length,
                      })}
                      {sessionHistoryTokens > 0 && (
                        <span
                          title={localizeUi("ui.game.gamenarration.approximateTokensInTheCurrentSessionSLoadedChat")}
                        >
                          {" | "}
                          {localizeUi("ui.tokens.estimate", {
                            count: sessionHistoryTokens,
                            tokens: formatTokenEstimate(sessionHistoryTokens),
                          })}
                        </span>
                      )}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {hiddenLogCount > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={loadOlderLogs}
                        className={HISTORY_PAGER_BUTTON_CLASS}
                        title={localizeUi("ui.game.gamenarration.loadOlderLogs")}
                      >
                        {localizeUi("ui.game.gamenarration.older")}
                        {hiddenLogCount})
                      </button>
                      <button
                        type="button"
                        onClick={showAllLogs}
                        className={HISTORY_PAGER_BUTTON_CLASS}
                        title={localizeUi("ui.game.gamenarration.loadTheEntireSessionLog")}
                      >
                        {localizeUi("ui.noodle.stageprofilesourcepicker.all")}
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => {
                      setLogsOpen(false);
                      setEditingLogSeg(null);
                      logScrolledRef.current = false;
                    }}
                    aria-label={localizeUi("ui.game.gamesurfacecomponent.closeLogs")}
                    className="flex items-center justify-center rounded-lg p-1 touch:h-11 touch:w-11 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div
                className="flex-1 overflow-y-auto px-4 py-3 space-y-4 [overflow-wrap:anywhere]"
                onScroll={(e) => {
                  if (hiddenLogCount <= 0) return;
                  if (e.currentTarget.scrollTop <= 8) loadOlderLogs();
                }}
                ref={(el) => {
                  logScrollContainerRef.current = el;
                  // Auto-scroll to bottom once so the user sees the most recent logs
                  if (el && !logScrolledRef.current) {
                    logScrolledRef.current = true;
                    requestAnimationFrame(() => {
                      el.scrollTop = el.scrollHeight;
                    });
                  }
                }}
              >
                {logEntries.length === 0 && (
                  <p className="text-sm text-[var(--muted-foreground)]">
                    {localizeUi("ui.game.gamenarration.noPreviousLogsYet")}
                  </p>
                )}
                {hiddenLogCount > 0 && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      onClick={() => {
                        logScrolledRef.current = true;
                        loadOlderLogs();
                      }}
                      className={HISTORY_PAGER_BUTTON_CLASS}
                    >
                      {localizeUi("ui.game.gamesurfacecomponent.showMoreOlderLogs")}
                      {hiddenLogCount})
                    </button>
                  </div>
                )}
                {visibleLogEntries.map((entry) => {
                  const messageActionSegmentIndex = getLogActionSegmentIndex(entry.segments);
                  return (
                    <div key={entry.messageId} className="space-y-1.5">
                      {entry.segments.map((seg, entrySegmentIndex) => {
                        const sourceMessageId = seg.sourceMessageId ?? entry.messageId;
                        const hasSourceSegmentIndex = seg.sourceSegmentIndex != null;
                        const sourceSegmentIndex = seg.sourceSegmentIndex ?? 0;
                        const sourceMessageRole = sourceMessageId
                          ? (sourceMessagesById.get(sourceMessageId)?.role ?? null)
                          : null;
                        const segmentSourceMessage = sourceMessageId
                          ? (sourceMessagesById.get(sourceMessageId) ?? null)
                          : null;
                        const translatedText = sourceMessageId ? translations[sourceMessageId] : undefined;
                        const translationSource = sourceMessageId ? translationSources[sourceMessageId] : undefined;
                        const isTranslating = sourceMessageId ? !!translating[sourceMessageId] : false;
                        const translatedSegmentText =
                          segmentSourceMessage && hasSourceSegmentIndex
                            ? getGameTranslatedSegmentText(
                                segmentSourceMessage,
                                translatedText,
                                speakerColors,
                                sourceSegmentIndex,
                                hasGameSegmentOverrides(segmentSourceMessage.id, segmentEdits, segmentDeletes),
                              )
                            : undefined;
                        const showTranslationOnly =
                          translationDisplayOnly &&
                          !!segmentSourceMessage &&
                          !!translatedSegmentText &&
                          !isTranslating &&
                          gameTranslationMatchesMessage(segmentSourceMessage, translationSource);
                        const segmentDisplayContent = markGameDiceNumbers(
                          showTranslationOnly
                            ? translatedSegmentText!
                            : seg.type === "readable"
                              ? (seg.readableContent ?? seg.content)
                              : seg.content,
                          segmentSourceMessage,
                          showTranslationOnly,
                        );
                        const sourceRole = seg.sourceRole ?? sourceMessageRole;
                        const isUserAuthoredSource = sourceRole === "user" || sourceMessageRole === "user";
                        const isActiveSeg = active?.id === seg.id;
                        const liveSegmentIndex = segmentIndexById.get(seg.id) ?? -1;
                        const canJumpToSeg =
                          !!latestAssistant &&
                          sourceMessageId === latestAssistant.id &&
                          liveSegmentIndex >= 0 &&
                          liveSegmentIndex !== activeIndex;
                        const performJump = () => {
                          setActiveIndex(liveSegmentIndex);
                          setVisibleChars(getSegmentStartVisibleChars(liveSegmentIndex));
                          setLogsOpen(false);
                          setEditingLogSeg(null);
                          logScrolledRef.current = false;
                          playClickSfx();
                        };
                        const isInteractiveTarget = (target: EventTarget | null) =>
                          target instanceof Element && !!target.closest("button, input, textarea, a");
                        const jumpRowProps = canJumpToSeg
                          ? {
                              role: "button" as const,
                              tabIndex: 0,
                              title: localizeUi("game.narration.jumpToSegment"),
                              onClick: (e: ReactMouseEvent<HTMLDivElement>) => {
                                if (isInteractiveTarget(e.target)) return;
                                performJump();
                              },
                              onKeyDown: (e: ReactKeyboardEvent<HTMLDivElement>) => {
                                if (e.key !== "Enter" && e.key !== " ") return;
                                if (isInteractiveTarget(e.target)) return;
                                e.preventDefault();
                                performJump();
                              },
                            }
                          : null;
                        const jumpRowClasses = canJumpToSeg
                          ? "cursor-pointer hover:ring-1 hover:ring-white/15 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
                          : "";
                        // A DM turn with no action holds only the DM's scene and notes: nothing public to edit.
                        const canEditMessage =
                          !!onEditMessage &&
                          !!sourceMessageId &&
                          isUserAuthoredSource &&
                          sourceMessagesById.get(sourceMessageId)?.editContent !== "";
                        const canEditSegment =
                          !!onEditSegment &&
                          !!sourceMessageId &&
                          hasSourceSegmentIndex &&
                          sourceRole !== "user" &&
                          sourceRole !== "system" &&
                          sourceMessageId !== "party-chat";
                        const canEdit = canEditMessage || canEditSegment;
                        const canDeleteMessage =
                          !!onDeleteMessage && !!sourceMessageId && (isUserAuthoredSource || sourceRole === "system");
                        const canBranchMessage = !!onBranchMessage && !!sourceMessageId && isUserAuthoredSource;
                        const promptSourceMessage = sourceMessageId
                          ? (sourceMessagesById.get(sourceMessageId) ?? null)
                          : null;
                        const canPeekPrompt =
                          entrySegmentIndex === messageActionSegmentIndex &&
                          !!onPeekPrompt &&
                          !!sourceMessageId &&
                          (sourceMessageRole === "assistant" || sourceMessageRole === "narrator") &&
                          hasExactCachedPrompt(promptSourceMessage);
                        const canDeleteThisSegment =
                          !!onDeleteSegment &&
                          !!sourceMessageId &&
                          hasSourceSegmentIndex &&
                          sourceRole !== "user" &&
                          sourceRole !== "system" &&
                          sourceMessageId !== "party-chat";
                        const isEditingThis =
                          editingLogSeg?.messageId === sourceMessageId &&
                          editingLogSeg?.segIndex === sourceSegmentIndex;
                        const isSelectedForDeletion =
                          multiSelectMode && !!sourceMessageId && selectedMessageIds?.has(sourceMessageId) === true;
                        const showDeleteButton = canDeleteMessage || canDeleteThisSegment;
                        const copyKey =
                          sourceMessageId && hasSourceSegmentIndex
                            ? `log:${sourceMessageId}:${sourceSegmentIndex}`
                            : sourceMessageId
                              ? `log:${sourceMessageId}`
                              : null;
                        const logAnchorKey =
                          sourceMessageId && hasSourceSegmentIndex
                            ? `${sourceMessageId}:${sourceSegmentIndex}`
                            : `${entry.messageId}:${seg.id}`;
                        const copyText = seg.readableContent ?? stripGmTagsKeepReadables(seg.content);
                        const copyButton = copyKey ? (
                          <button
                            type="button"
                            onPointerDown={stopLogActionPointerDown}
                            onClick={(event) => handleLogCopyButtonClick(event, copyKey, copyText)}
                            className={LOG_SEGMENT_ACTION_BTN}
                            title={localizeUi("lorebook.editor.batch.copy")}
                          >
                            {copiedMessageKey === copyKey ? <Check size={11} /> : <Copy size={11} />}
                          </button>
                        ) : null;
                        const branchButton = canBranchMessage ? (
                          <button
                            type="button"
                            onPointerDown={stopLogActionPointerDown}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              onBranchMessage?.(sourceMessageId);
                              setLogsOpen(false);
                            }}
                            className={LOG_SEGMENT_ACTION_BTN}
                            title={localizeUi("ui.game.gamenarration.branchFromHere")}
                            aria-label={localizeUi("ui.game.gamenarration.branchFromHere")}
                          >
                            <GitBranch size={11} />
                          </button>
                        ) : null;
                        const peekPromptButton = canPeekPrompt
                          ? renderPeekPromptButton(sourceMessageId, LOG_SEGMENT_ACTION_BTN)
                          : null;
                        const translateButton =
                          entrySegmentIndex === messageActionSegmentIndex &&
                          hasSourceSegmentIndex &&
                          segmentSourceMessage &&
                          sourceMessageRole !== "system" ? (
                            <button
                              type="button"
                              onPointerDown={stopLogActionPointerDown}
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                void translate(
                                  sourceMessageId,
                                  gameTranslationSources.get(segmentSourceMessage.id) ?? "",
                                  segmentSourceMessage.chatId,
                                  getGameTranslationSourceAliases(segmentSourceMessage, segmentEdits, segmentDeletes),
                                );
                              }}
                              disabled={isTranslating}
                              className={LOG_SEGMENT_ACTION_BTN}
                              title={
                                translatedText
                                  ? localizeUi("ui.chat.chatmessage.hideTranslation")
                                  : localizeUi("ui.chat.chatmessage.translate")
                              }
                              aria-label={
                                translatedText
                                  ? localizeUi("ui.chat.chatmessage.hideTranslation")
                                  : localizeUi("ui.chat.chatmessage.translate")
                              }
                            >
                              {isTranslating ? <Spinner size="sm" /> : <Languages size={11} />}
                            </button>
                          ) : null;
                        const deleteButton = showDeleteButton ? (
                          <button
                            type="button"
                            onPointerDown={stopLogActionPointerDown}
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              captureLogScrollAnchor();
                              prepareLogDeleteNavigation(`${sourceMessageId}:${sourceSegmentIndex}`, liveSegmentIndex);
                              if (canDeleteMessage && sourceMessageId) {
                                onDeleteMessage?.(sourceMessageId);
                              } else if (canDeleteThisSegment && sourceMessageId) {
                                onDeleteSegment?.(sourceMessageId, sourceSegmentIndex);
                              }
                            }}
                            className={cn(LOG_SEGMENT_ACTION_BTN, LOG_DELETE_ACTION_BTN)}
                            title={
                              canDeleteThisSegment
                                ? localizeUi("ui.game.gamenarration.deleteSegment")
                                : localizeUi("chat.delete.dialog.title")
                            }
                          >
                            <Trash2 size={11} />
                          </button>
                        ) : null;
                        // Party-type badge for side/extra/thought/whisper
                        const partyBadge =
                          seg.partyType && seg.partyType !== "main" ? (
                            <span
                              className={cn(
                                "ml-1.5 rounded-full px-1.5 py-0.5 text-[0.45rem] font-semibold uppercase tracking-wide",
                                seg.partyType === "side" && "bg-sky-500/15 text-sky-200/70",
                                seg.partyType === "extra" && "bg-sky-500/15 text-sky-200/70",
                                seg.partyType === "thought" && "bg-purple-500/15 text-purple-200/70",
                                seg.partyType === "whisper" &&
                                  "bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-panel-text)]",
                              )}
                            >
                              {PARTY_TYPE_ICONS[seg.partyType] ?? ""} {seg.partyType}
                              {seg.partyType === "whisper" && seg.whisperTarget && ` → ${seg.whisperTarget}`}
                            </span>
                          ) : null;

                        const voiceKey = getVoiceKeyForSegment(seg);
                        const voiceEntry = voiceKey ? getGameVoiceEntry(voiceKey) : undefined;
                        const voicePaused = gameVoicePausedKey === voiceKey;
                        const voiceActive = gameVoicePlayingKey === voiceKey;
                        const voiceButton =
                          voiceKey && voiceEntry && voiceEntry.status !== "error" ? (
                            <span
                              className="ml-1 inline-flex items-center gap-0.5"
                              onPointerDown={(event) => event.stopPropagation()}
                              onPointerUp={(event) => event.stopPropagation()}
                              onPointerCancel={(event) => event.stopPropagation()}
                            >
                              <button
                                type="button"
                                onClick={(event) => handleGameVoiceButtonClick(event, voiceKey)}
                                disabled={voiceEntry.status === "loading"}
                                className={cn(
                                  "inline-flex h-5 w-5 items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-sky-200 disabled:cursor-wait disabled:opacity-60",
                                  voiceActive && "bg-sky-400/15 text-sky-200",
                                )}
                                title={
                                  voiceEntry.status === "loading"
                                    ? localizeUi("ui.game.gamenarration.generatingVoiceOver")
                                    : voiceActive
                                      ? voicePaused
                                        ? localizeUi("ui.game.gamenarration.resumeVoiceOver")
                                        : localizeUi("ui.game.gamenarration.pauseVoiceOver")
                                      : localizeUi("ui.game.gamenarration.playVoiceOver")
                                }
                              >
                                {voiceEntry.status === "loading" ? (
                                  <Spinner size="sm" />
                                ) : voiceActive ? (
                                  voicePaused ? (
                                    <Play size={11} />
                                  ) : (
                                    <Pause size={11} />
                                  )
                                ) : (
                                  <Volume2 size={11} />
                                )}
                              </button>
                              {voiceActive && voiceEntry.status === "ready" && (
                                <>
                                  <button
                                    type="button"
                                    onClick={(event) => handleRestartGameVoiceButtonClick(event, voiceKey)}
                                    className="inline-flex h-5 w-5 items-center justify-center rounded-full text-sky-200 transition-colors hover:bg-white/10"
                                    title={localizeUi("ui.game.gamenarration.restartVoiceOver")}
                                  >
                                    <RotateCcw size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={handleStopGameVoiceButtonClick}
                                    className="inline-flex h-5 w-5 items-center justify-center rounded-full text-sky-200 transition-colors hover:bg-white/10"
                                    title={localizeUi("ui.game.gamenarration.stopVoiceOver")}
                                  >
                                    <VolumeX size={11} />
                                  </button>
                                </>
                              )}
                            </span>
                          ) : null;

                        const editButtons = canEdit && (
                          <>
                            {!isEditingThis && (
                              <button
                                type="button"
                                onPointerDown={stopLogActionPointerDown}
                                onClick={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  if (!sourceMessageId) return;
                                  const scrollTop = logScrollContainerRef.current?.scrollTop ?? null;
                                  const initialContent =
                                    (canEditMessage
                                      ? sourceMessagesById.get(sourceMessageId)?.editContent
                                      : undefined) ??
                                    (seg.type === "readable" ? (seg.readableContent ?? seg.content) : seg.content);
                                  const initialSpeaker =
                                    canEditSegment && seg.type === "dialogue" ? (seg.speaker ?? "") : undefined;
                                  logEditDraftRef.current = {
                                    content: initialContent,
                                    speaker: initialSpeaker,
                                  };
                                  setEditingLogSeg({
                                    messageId: sourceMessageId,
                                    segIndex: sourceSegmentIndex,
                                    content: initialContent,
                                    speaker: initialSpeaker,
                                    segmentType: seg.type,
                                    readableType: seg.readableType,
                                  });
                                  restoreLogScrollTop(scrollTop);
                                }}
                                className={LOG_SEGMENT_ACTION_BTN}
                                title={localizeUi("ui.noodle.noodlepostcard.edit")}
                              >
                                <Pencil size={11} />
                              </button>
                            )}
                            {isEditingThis && (
                              <button
                                type="button"
                                onPointerDown={stopLogActionPointerDown}
                                onClick={(event) => {
                                  event.preventDefault();
                                  event.stopPropagation();
                                  const scrollTop = logScrollContainerRef.current?.scrollTop ?? null;
                                  commitLogEdit({
                                    sourceMessageId,
                                    sourceSegmentIndex,
                                    canEditMessage,
                                    canEditSegment,
                                    fallbackSpeaker: seg.speaker,
                                  });
                                  restoreLogScrollTop(scrollTop);
                                }}
                                className="rounded bg-emerald-500/20 p-1 text-emerald-300 transition-colors hover:bg-emerald-500/30"
                                title={localizeUi("ui.noodle.noodlehome.save")}
                              >
                                <Check size={11} />
                              </button>
                            )}
                          </>
                        );

                        const actionButtons =
                          deleteButton ||
                          branchButton ||
                          peekPromptButton ||
                          translateButton ||
                          copyButton ||
                          editButtons ? (
                            <div
                              onPointerDown={stopLogActionPointerDown}
                              onClick={(event) => event.stopPropagation()}
                              className="absolute right-1.5 top-1.5 z-10 flex items-center gap-0.5 touch:gap-1"
                            >
                              {branchButton}
                              {peekPromptButton}
                              {translateButton}
                              {deleteButton}
                              {copyButton}
                              {editButtons}
                            </div>
                          ) : null;

                        const editSpeakerInput =
                          isEditingThis && seg.type === "dialogue" && canEditSegment ? (
                            <input
                              key={`${sourceMessageId}:${sourceSegmentIndex}:speaker`}
                              className="mb-1 w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-[0.7rem] font-semibold text-white/90 outline-none focus:border-white/30"
                              defaultValue={editingLogSeg?.speaker ?? ""}
                              placeholder={localizeUi("ui.game.gamenarration.speakerName")}
                              onChange={(e) => {
                                logEditDraftRef.current = {
                                  ...logEditDraftRef.current,
                                  speaker: e.target.value,
                                };
                              }}
                            />
                          ) : null;

                        const editTextarea = isEditingThis && (
                          <textarea
                            key={`${sourceMessageId}:${sourceSegmentIndex}:content`}
                            ref={logEditTextareaRef}
                            className="mt-1 w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-xs text-white/90 outline-none focus:border-white/30"
                            style={narrationFontStyle}
                            defaultValue={editingLogSeg.content}
                            rows={3}
                            autoFocus
                            onChange={(e) => {
                              logEditDraftRef.current = {
                                ...logEditDraftRef.current,
                                content: e.target.value,
                              };
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") setEditingLogSeg(null);
                              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                                e.preventDefault();
                                commitLogEdit({
                                  sourceMessageId,
                                  sourceSegmentIndex,
                                  canEditMessage,
                                  canEditSegment,
                                  fallbackSpeaker: seg.speaker,
                                });
                              }
                            }}
                          />
                        );

                        if (seg.type === "dialogue") {
                          const logAvatar = seg.speaker ? findNamedMapValue(speakerAvatarInfos, seg.speaker) : null;
                          const canUploadLogPortrait = canUploadNpcPortrait(seg.speaker);
                          const canGenerateLogPortrait = canGenerateNpcPortrait(seg.speaker);
                          const logPortraitGenerating = isNpcPortraitGenerating(seg.speaker);
                          return (
                            <div
                              key={seg.id}
                              {...(jumpRowProps ?? {})}
                              data-log-anchor-key={logAnchorKey}
                              className={cn(
                                "group/logseg relative flex gap-2 rounded-lg border px-3 py-2",
                                seg.partyType === "thought"
                                  ? "border-purple-400/10 bg-purple-950/15"
                                  : seg.partyType === "whisper"
                                    ? "border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-highlight-bg)]"
                                    : seg.partyType === "side" || seg.partyType === "extra"
                                      ? "border-sky-400/10 bg-sky-950/15"
                                      : "border-[var(--border)] bg-[var(--muted)]/20 dark:border-white/5 dark:bg-black/20",
                                isActiveSeg && "ring-1 ring-[var(--primary)]/40",
                                isSelectedForDeletion && MESSAGE_SELECTION_SURFACE_CLASS,
                                jumpRowClasses,
                              )}
                            >
                              {actionButtons}
                              {canUploadLogPortrait ? (
                                <div className="group/log-avatar relative shrink-0">
                                  <button
                                    type="button"
                                    onClick={(event) => handleNpcPortraitAvatarClick(event, seg.speaker)}
                                    className="rounded-lg transition-transform hover:scale-[1.02] focus:outline-none focus:ring-2 focus:ring-white/20"
                                    title={localizeUi("ui.game.npcsview.uploadOrReplaceNpcPortrait")}
                                  >
                                    {logAvatar ? (
                                      <CroppedAvatar
                                        src={logAvatar.url}
                                        alt={seg.speaker || ""}
                                        crop={logAvatar.crop}
                                        className="h-8 w-8 rounded-lg border border-white/10 transition-colors hover:border-white/25"
                                        onLoadError={
                                          canGenerateLogPortrait && seg.speaker
                                            ? () => onNpcPortraitLoadError?.(seg.speaker as string)
                                            : undefined
                                        }
                                      />
                                    ) : (
                                      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[var(--accent)] text-[0.5rem] font-bold transition-colors hover:border-white/25">
                                        {(seg.speaker || "?")[0]}
                                      </div>
                                    )}
                                  </button>
                                  {canGenerateLogPortrait && (
                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.stopPropagation();
                                        triggerNpcPortraitGenerate(seg.speaker);
                                      }}
                                      disabled={logPortraitGenerating}
                                      className={cn(
                                        "absolute -right-1 -top-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-black/75 text-[var(--primary)] opacity-0 ring-1 ring-white/15 transition-opacity disabled:cursor-wait md:group-hover/log-avatar:opacity-100",
                                        (logPortraitGenerating || isMobilePortraitActionsVisible(seg.speaker)) &&
                                          "max-md:opacity-100",
                                      )}
                                      title={localizeUi("ui.game.npcsview.generateNpcPortrait")}
                                    >
                                      {logPortraitGenerating ? <Spinner size="sm" /> : <Wand2 size="0.6rem" />}
                                    </button>
                                  )}
                                </div>
                              ) : logAvatar ? (
                                <CroppedAvatar
                                  src={logAvatar.url}
                                  alt={seg.speaker || ""}
                                  crop={logAvatar.crop}
                                  className="h-8 w-8 shrink-0 rounded-lg border border-white/10"
                                  onLoadError={
                                    canGenerateLogPortrait && seg.speaker
                                      ? () => onNpcPortraitLoadError?.(seg.speaker as string)
                                      : undefined
                                  }
                                />
                              ) : (
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[var(--accent)] text-[0.5rem] font-bold">
                                  {(seg.speaker || "?")[0]}
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center">
                                  <span
                                    className={cn("text-[0.6875rem] font-bold", nameColorClass(seg.speaker))}
                                    style={
                                      nameColorStyle(
                                        findNamedMapValue(speakerNameColors, seg.speaker ?? "") ?? seg.color,
                                      ) ?? { color: "rgb(186 230 253)" }
                                    }
                                  >
                                    {speakerLabel(seg.speaker)}
                                  </span>
                                  {partyBadge}
                                  {voiceButton}
                                </div>
                                {isEditingThis ? (
                                  <>
                                    {editSpeakerInput}
                                    {editTextarea}
                                  </>
                                ) : (
                                  <div
                                    className={cn(
                                      "mt-0.5 text-xs leading-relaxed text-[var(--foreground)]/80 dark:text-white/80",
                                      seg.partyType === "thought" ? "italic opacity-80" : "font-semibold",
                                      dialogueColorClass(seg.color),
                                    )}
                                    style={seg.color ? { ...narrationFontStyle, color: seg.color } : narrationFontStyle}
                                    dangerouslySetInnerHTML={{
                                      __html: formattedNarrationHtml(segmentDisplayContent, gameTextEffectsEnabled),
                                    }}
                                  />
                                )}
                                {!showTranslationOnly &&
                                  renderTranslationPanel(
                                    segmentSourceMessage,
                                    translatedSegmentText,
                                    entrySegmentIndex === messageActionSegmentIndex && isTranslating,
                                    "mt-1",
                                  )}
                              </div>
                            </div>
                          );
                        }
                        if (seg.type === "system") {
                          return (
                            <div
                              key={seg.id}
                              {...(jumpRowProps ?? {})}
                              data-log-anchor-key={logAnchorKey}
                              className={cn(
                                "group/logseg relative rounded-lg border border-cyan-400/15 bg-cyan-950/15 px-3 py-2",
                                isActiveSeg && "ring-1 ring-[var(--primary)]/40",
                                isSelectedForDeletion && MESSAGE_SELECTION_SURFACE_CLASS,
                                jumpRowClasses,
                              )}
                            >
                              {actionButtons}
                              <div className="mb-1 flex items-center">
                                <span className="text-[0.6rem] font-semibold uppercase tracking-wide text-cyan-800 dark:text-cyan-200/80">
                                  {localizeUi("ui.characters.advancedtab.system")}
                                </span>
                              </div>
                              <div
                                className="whitespace-pre-wrap break-words pr-6 text-xs leading-relaxed text-[var(--foreground)]/80 dark:text-cyan-50/80"
                                style={narrationFontStyle}
                                dangerouslySetInnerHTML={{
                                  __html: formattedNarrationHtml(segmentDisplayContent, gameTextEffectsEnabled),
                                }}
                              />
                            </div>
                          );
                        }
                        if (seg.type === "readable") {
                          return (
                            <div
                              key={seg.id}
                              {...(jumpRowProps ?? {})}
                              data-log-anchor-key={logAnchorKey}
                              className={cn(
                                "group/logseg relative rounded-lg border border-amber-400/15 bg-amber-950/15 px-3 py-2",
                                isActiveSeg && "ring-1 ring-[var(--primary)]/40",
                                isSelectedForDeletion && MESSAGE_SELECTION_SURFACE_CLASS,
                                jumpRowClasses,
                              )}
                            >
                              {actionButtons}
                              <div className="mb-1 flex items-center">
                                <span className="text-[0.6rem] font-semibold uppercase tracking-wide text-amber-300/80">
                                  {seg.readableType === "book"
                                    ? localizeUi("ui.game.libraryview.book")
                                    : localizeUi("ui.game.libraryview.note")}
                                </span>
                              </div>
                              {isEditingThis ? (
                                editTextarea
                              ) : (
                                <div
                                  className="text-xs italic leading-relaxed text-amber-200/70"
                                  style={narrationFontStyle}
                                  dangerouslySetInnerHTML={{
                                    __html: formattedNarrationHtml(segmentDisplayContent, gameTextEffectsEnabled),
                                  }}
                                />
                              )}
                              {!showTranslationOnly &&
                                renderTranslationPanel(
                                  segmentSourceMessage,
                                  translatedSegmentText,
                                  entrySegmentIndex === messageActionSegmentIndex && isTranslating,
                                  "mt-1",
                                )}
                            </div>
                          );
                        }
                        return (
                          <div
                            key={seg.id}
                            {...(jumpRowProps ?? {})}
                            data-log-anchor-key={logAnchorKey}
                            className={cn(
                              "group/logseg relative rounded-lg border border-[var(--border)] bg-[var(--muted)]/20 dark:border-white/5 dark:bg-black/20 px-3 py-2",
                              isActiveSeg && "ring-1 ring-[var(--primary)]/40",
                              isSelectedForDeletion && MESSAGE_SELECTION_SURFACE_CLASS,
                              jumpRowClasses,
                            )}
                          >
                            {actionButtons}
                            <div className="mb-1 flex items-center">
                              <span className="text-[0.6rem] font-semibold uppercase tracking-wide text-[var(--foreground)]/80 dark:text-white/80">
                                {localizeUi("ui.game.gamenarration.narration")}
                              </span>
                              {voiceButton}
                            </div>
                            {isEditingThis ? (
                              editTextarea
                            ) : (
                              <div
                                className="text-xs leading-relaxed text-[var(--foreground)]/80 dark:text-white/80"
                                style={narrationStyle}
                                dangerouslySetInnerHTML={{
                                  __html: formattedNarrationHtml(segmentDisplayContent, gameTextEffectsEnabled),
                                }}
                              />
                            )}
                            {!showTranslationOnly &&
                              renderTranslationPanel(
                                segmentSourceMessage,
                                translatedSegmentText,
                                entrySegmentIndex === messageActionSegmentIndex && isTranslating,
                                "mt-1",
                              )}
                          </div>
                        );
                      })}
                      <div className="border-b border-white/5" />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

export function parseNarrationSegments(
  message: NarrationMessage,
  speakerColors: Map<string, string>,
  extractInlineDialogue = true,
): NarrationSegment[] {
  return parseGameNarrationSegments(message, extractInlineDialogue).map((segment) =>
    segment.speaker ? { ...segment, color: findNamedMapValue(speakerColors, segment.speaker) } : segment,
  );
}
