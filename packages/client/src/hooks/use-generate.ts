import { useCallback, useRef } from "react";
import { REDUCED_MOTION_QUERY } from "./use-match-media";
import { noteRegenerationForTips } from "../lib/feature-tips";
import { requestChatPeekPrompt } from "../lib/chat-floating-ui-events";
import { audioManager } from "../lib/game-audio";
import { normalizeEchoChamberMessages } from "../lib/echo-chamber-queue";
import {
  characterDataSchema,
  findChatPlayerCard,
  normalizeAvatarCrop,
  type AvatarCrop,
  trimmedStringOrNull,
} from "@marinara-engine/shared";
import { useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { toast, type ExternalToast } from "sonner";
import { api, ApiError, isPassiveStreamDisconnect, requestTimeoutSignal } from "../lib/api-client";
import { describeError, errorAction, type DescribedError } from "../lib/error-text";
import { recordClientRuntimeEvent } from "../lib/client-runtime-diagnostics";
import {
  formatAgentFailuresToast,
  illustratorRetryTargetsForFailures,
  mergeAgentFailures,
  toAgentFailure,
  type AgentFailure,
  type IllustratorRetryTarget,
} from "../lib/agent-failures";
import { chatBackgroundMetadataToUrl, chatBackgroundUrlToMetadata } from "../lib/backgrounds";
import { hasVisibleUserMessagePayload } from "../lib/chat-message-visibility";
import {
  formatGenerationParameterError,
  isConcurrencyLimitError,
  isPrivilegedAccessError,
} from "../lib/generation-parameter-errors";
import { createLeadingTrailingCoalescer } from "../lib/message-page-cache";
import { reconcilePersistedMessages } from "../lib/message-cache-reconciliation";
import { sanitizeAppCss } from "../lib/theme-css";
import { isBuiltInAgentType, isBuiltInTrackerAgentType } from "../lib/tracker-agents";
import {
  getRoleplayTypewriterRevealCharsPerSecond,
  getStreamingCharsPerSecond,
  getTypewriterFrameBudget,
  getTypewriterPaintIntervalMs,
  isGenerationStartBlocked,
  reconcileTypewriterReplacement,
  shouldKeepStreamLiveThroughPostProcessing,
  shouldTypeOutLiveStream,
  takeTypewriterCharacters,
} from "../lib/generation-stream-policy";
import { modelRunsOnThisDevice } from "../lib/on-device-model";
import { createTextBatch } from "../lib/stream-pacing";
import { requestChatScrollToBottom } from "../lib/chat-scroll-events";
import {
  failRoleplaySound,
  openRoleplaySoundStream,
  receiveRoleplaySound,
  roleplaySoundPath,
} from "../lib/roleplay-tts-sounds";
import {
  notifyTTSUserMessageReady,
  getTTSAutoplayRevision,
  TTS_AUTOPLAY_MESSAGE_READY_EVENT,
  type TTSAutoplayMessage,
  type TTSAutoplayMessageReadyDetail,
} from "../lib/tts-autoplay";
import { i18n, translate } from "../localization/i18n";
import { queueAnnouncement, replyAnnouncementText, type ReplyAnnouncement } from "../lib/reply-announcer";
import { isChatOnScreen, shouldNotifyReply } from "../lib/chat-on-screen";
import { waitForPendingChatMetadataSaves } from "../lib/chat-metadata-save-barrier";
import { agentKeys } from "./use-agents";
import { capabilityPackageKeys, isInstalledCapabilityStarting } from "./use-capability-packages";
import { ADVANCED_MEMORY_SETTINGS_EVENT, notifyAdvancedMemoryFailure } from "./use-advanced-memory";
import { advancedMemoryKeys, invalidateChatMessages, invalidateChatRecords } from "../lib/chat-keys";
import type { AdvancedMemoryJob, AdvancedMemoryReceipt, AdvancedMemoryStatus } from "@marinara-engine/shared";
import { discardPendingGameStatePatch, flushGameStatePatch, trackerEditCount } from "./use-game-state-patcher";
import { spatialContextKeys } from "./use-spatial-context";
import { getCachedTTSConfig } from "./use-tts";
import { formatTrackerAgentBubble } from "../lib/tracker-agent-bubble";
import {
  shouldKeepPendingSpatialTransition,
  spatialOwnerTurnRecoveryPath,
  type RecoveredSpatialOwnerTurnResponse,
} from "./spatial-owner-turn-recovery";
import type { PendingAgentWriteApproval, PendingCardUpdate } from "../stores/agent.store";
import type { DelayedCharacterInfo, RatePause } from "../stores/chat.store";
import {
  appendContinuationMessageContent,
  applyQuestUpdatesToPlayerStats,
  applyTrackerFieldLocksToGameStatePatch,
  createInlineThinkingStreamFilter,
  EDITABLE_CHARACTER_CARD_FIELDS,
  isTrueFlag,
  LOCAL_SIDECAR_CONNECTION_ID,
  normalizeGroupChatMode,
  normalizeThinkingTagPairs,
  type AgentWriteApprovalProposal,
  type AgentCallDebugEvent,
  type AgentTaskProgress,
  type CharacterCardFieldUpdate,
  type EditableCharacterCardField,
  type FeatureModelConnections,
  type GenerationFallbackNotice,
  type InstalledCapabilityPackage,
  type MariGuidedPlanStep,
  type MariSuggestionChip,
  type PendingSpatialTransition,
  type Persona,
  type ResolvedSpatialTravel,
  type ThinkingTagPair,
} from "@marinara-engine/shared";
import { markThingTried } from "../lib/things-to-try-progress";
import { backgroundKeys, spotifyKeys } from "../lib/query-keys";
import { galleryKeys } from "./use-gallery";

type RetryAgentsOptions = {
  lorebookKeeperBackfill?: boolean;
  customLorebookBackfill?: boolean;
  forMessageId?: string;
  secretPlotRerollMode?: "full" | "turn_only";
  agentPromptTemplateIds?: Record<string, string>;
  illustratorPromptReviewOverride?: {
    subjectOnly?: boolean;
    resultData: Record<string, unknown>;
    prompt: string;
    negativePrompt?: string;
  };
  illustratorRetryTargets?: IllustratorRetryTarget[];
  /** Draw the picture only, never a clip: the caller animates it. A run paused for prompt review returns false. */
  illustratorStillOnly?: boolean;
  /** Told when the run paused with its picture's prompt open for review. */
  onPromptReview?: () => void;
  /** Told the Gallery id of each picture the Illustrator draws in this run. */
  onIllustration?: (galleryImageId: string) => void;
  illustratorMessageRange?: [string, string];
  /** Scene guidance from /illustrate template=…, for that Prompt Mode's prompt writer. */
  illustratorRequest?: string;
  /** Who /illustrate characters="…" picked: the prompt writer depicts only these people. */
  illustratorCharacterNames?: string[];
  /** Force image generation for the retried custom image agents' results (snapshot button, #4682). */
  forceImageGeneration?: boolean;
  /** The player's direction for a Guided CYOA re-roll. */
  cyoaGuidance?: string;
  /** Read the chat from old to new in steps and save only the end (#11942). Without `lastMessages`, the whole chat. */
  trackerBackfill?: { lastMessages?: number; stepMessages: number; keepFilled: boolean };
};

type RetryAgentsFn = (chatId: string, agentTypes: string[], options?: RetryAgentsOptions) => Promise<boolean>;

function withIllustratorFailureTargets(
  options: RetryAgentsOptions | undefined,
  failures: AgentFailure[],
): RetryAgentsOptions | undefined {
  const baseOptions: RetryAgentsOptions = { ...options };
  delete baseOptions.illustratorRetryTargets;
  const illustratorRetryTargets = illustratorRetryTargetsForFailures(failures);
  if (illustratorRetryTargets) return { ...baseOptions, illustratorRetryTargets };
  return Object.keys(baseOptions).length > 0 ? baseOptions : undefined;
}

/** Network failures in plain words ("getaddrinfo ENOTFOUND openrouter.ai" means the address couldn't be reached). */
function plainNetworkError(msg: string): string | null {
  const lookup = msg.match(/getaddrinfo\s+(?:ENOTFOUND|EAI_AGAIN)\s+([^\s,'")]+)/i);
  if (lookup) return translate("generation.errors.cantReachHost", { host: lookup[1] });
  const refused = msg.match(/ECONNREFUSED\s+([^\s,'")]+)/i);
  if (refused) return translate("generation.errors.connectionRefused", { host: refused[1] });
  if (/\b(?:ETIMEDOUT|ECONNRESET|UND_ERR_CONNECT_TIMEOUT)\b/.test(msg))
    return translate("generation.errors.connectionDropped");
  return null;
}

/** The browser could not reach Marinara's own server (a dropped network, the server stopped): its raw words were
 *  "Failed to fetch" or "NetworkError when attempting to fetch resource" (QC panel 6, p11-13). */
const BROWSER_FETCH_FAILURE = /^(?:Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed)$/i;

/** Show a persistent, copyable error toast and log to console */
function showError(msg: string, options?: Pick<ExternalToast, "action" | "id" | "duration">) {
  const formatted = plainNetworkError(msg) ?? formatGenerationParameterError(msg);
  console.error("[Generation]", msg);
  toast.error(formatted, { duration: 15000, ...options });
  return formatted;
}

/**
 * A failed reply's toast. A provider's own error (an HTTP status, a request id, a quota in yuan) becomes one plain
 * sentence, like a fight that couldn't start (game panel 6, M7). It carries no Retry of its own: every mode already
 * shows one where the reply would have been (the "Failed · Retry" line, or the game narration's Retry). The raw text
 * stays in the console and in the omnibar's "fix this" row. Returns the message for that row.
 */
function showReplyError(msg: string, mode: string | null | undefined, connectionId?: string | null) {
  // Marinara's own access checks and a provider's concurrency limit already have their own, more specific wording.
  // The reply's own "Failed · Retry" line is the way back; the connection is not at fault, so no Open connection.
  if (BROWSER_FETCH_FAILURE.test(msg.trim())) {
    const plain = translate("generation.errors.serverUnreachable");
    console.error("[Generation]", msg);
    toast.error(plain, mode === "game" ? {} : { duration: 6000 });
    return plain;
  }
  const specific = isPrivilegedAccessError(msg) || isConcurrencyLimitError(msg);
  // A dead server, a refused key or an empty balance is fixed on the connection's page, so the toast leads there.
  // A model ID or address the server doesn't know, or a model that takes no tool calls, is fixed there too.
  const cause = specific ? null : connectionErrorCause(msg);
  // "Not found" alone may be Marinara's own (a deleted card): only the provider's 404 counts.
  const causeSentence =
    (cause === "notFound" && /\b404\b/.test(msg)) || cause === "toolCalls"
      ? translate(CONNECTION_ERROR_CAUSE_KEY[cause])
      : null;
  const connectionTrouble = !specific && (!!plainNetworkError(msg) || !!combatSetupFailureKind(msg) || !!causeSentence);
  const action = connectionTrouble ? openConnectionToastAction(connectionId) : undefined;
  // With Open connection on it, the toast stays until it is closed: it went before anyone could reach the action
  // (QC panel 8 V-69).
  const options = {
    ...(action ? { duration: Infinity } : mode === "game" ? {} : { duration: 6000 }),
    ...(action ? { action } : {}),
  };
  const kind = plainNetworkError(msg) || specific ? null : combatSetupFailureKind(msg);
  if (!kind && causeSentence && !plainNetworkError(msg)) {
    console.error("[Generation]", msg);
    toast.error(causeSentence, { duration: 15000, ...options });
    return `${causeSentence} Provider message: ${msg}`;
  }
  if (!kind) return showError(msg, options);
  const plain = translate(`generation.errors.plain.${kind}`);
  console.error("[Generation]", msg);
  toast.error(plain, { duration: 15000, ...options });
  return `${plain} Provider message: ${msg}`;
}

/**
 * So the omnibar's "fix this" context row can answer for a failed reply too
 * (today it only hears about failed connection tests). Scoped to the two
 * main-generation error sites — tool failures and agent-retry failures route
 * through `showError`/`showAgentFailuresError` too, but aren't "Generate
 * reply" failures and shouldn't overwrite that row with the wrong message.
 */
function chatConnectionIdOf(chatId: string, qc: QueryClient) {
  return qc.getQueryData<Chat>(chatKeys.detail(chatId))?.connectionId ?? null;
}

/** The Character Tracker changed a Wardrobe outfit (#10134); the chat reloads after the reply anyway. */
/** One toast per outfit or Form the Character Tracker changed (#10134, #10153). */
function wardrobeChangeText(change: Record<string, unknown>): string | null {
  const name = change.characterName;
  if (typeof name !== "string") return null;
  const item = typeof change.itemName === "string" ? change.itemName : null;
  const previous = typeof change.previousName === "string" ? change.previousName : null;
  if (change.slot === "form") {
    return item
      ? translate("generation.wardrobe.formChanged", { name, form: item })
      : translate("generation.wardrobe.formCleared", { name });
  }
  if (item) return translate("generation.wardrobe.changed", { name, outfit: item });
  return previous
    ? translate("generation.wardrobe.outfitRemoved", { name, outfit: previous })
    : translate("generation.wardrobe.outfitCleared", { name });
}

function showIllustratorReasonToast(data: unknown) {
  if (!useUIStore.getState().showIllustratorReasonToasts) return;
  const reason = (data as { reason?: unknown } | null)?.reason;
  toast((typeof reason === "string" && reason.trim()) || translate("generation.illustration.started"), { icon: "🎨" });
}

function showWardrobeChanges(data: unknown) {
  const changes = (data as { changes?: unknown } | null)?.changes;
  for (const change of Array.isArray(changes) ? changes : []) {
    const text = change && typeof change === "object" ? wardrobeChangeText(change as Record<string, unknown>) : null;
    if (text) toast.info(text);
  }
}

function setGenerateReplyError(formattedMessage: string, chatId: string, qc: QueryClient) {
  const connectionId = chatConnectionIdOf(chatId, qc);
  useUIStore.getState().setLastAppError({
    message: formattedMessage,
    action: "Generate reply",
    chatId,
    ...(connectionId && connectionId !== "random"
      ? { retry: { kind: "open-connection" as const, id: connectionId } }
      : {}),
  });
}

/**
 * A failed agent run feeds the omnibar's "fix this" row too, pointing at the
 * agent editor instead of a connection. Never steps on a live "Generate reply"
 * error — that failure is the more actionable one to show first.
 */
function setAgentFailureError(failures: AgentFailure[], force = false) {
  if (failures.length === 0) return;
  if (!force && useUIStore.getState().lastAppError?.action === "Generate reply") return;
  const failure = failures[0]!;
  useUIStore.getState().setLastAppError({
    message: formatAgentFailuresToast(failures),
    action: translate("generation.runAgent", { name: failure.agentName }),
    retry: { kind: "open-agent", id: failure.agentType },
  });
}

function showAgentFailuresError(failures: AgentFailure[], onRetry?: () => void, code?: unknown) {
  const hasIllustratorFailure = failures.some((failure) => failure.agentType === "illustrator");
  setAgentFailureError(failures);
  // A missing image Model fails again on retry, so the toast opens the Connections sidebar, whose Jobs box sets Images.
  const action =
    code === "image_connection_missing"
      ? {
          label: translate("connections.defaults.setUp"),
          onClick: () => useUIStore.getState().openRightPanel("connections"),
        }
      : hasIllustratorFailure && onRetry
        ? { label: translate("capabilities.actions.tryAgain"), onClick: () => onRetry() }
        : null;
  showError(formatAgentFailuresToast(failures), action ? { action } : undefined);
}

const shownAgentWarnings = new Set<string>();

type AgentWarningToastData = {
  code?: unknown;
  message?: unknown;
  connectionId?: unknown;
  connectionName?: unknown;
  model?: unknown;
};

function getAgentWarningToastKey(data: AgentWarningToastData | null, chatId: string, message: string): string {
  const code = trimmedStringOrNull(data?.code) ?? "agent_warning";

  if (code === "default_agent_connection_active") {
    const connectionSignature =
      trimmedStringOrNull(data?.connectionId) ?? trimmedStringOrNull(data?.connectionName) ?? "unknown";
    const modelSignature = trimmedStringOrNull(data?.model) ?? "unknown";
    return `${chatId}:${code}:${connectionSignature}:${modelSignature}`;
  }

  return `${code}:${message}`;
}

/** Shows each agent warning once, unless the user disabled the paid default warning. */
function showAgentWarning(raw: unknown, chatId: string) {
  const data = raw && typeof raw === "object" ? (raw as AgentWarningToastData) : null;
  const isPaidWarning = data?.code === "default_agent_connection_active";
  if (isPaidWarning && !useUIStore.getState().showPaidAgentConnectionWarning) return;
  const message = typeof data?.message === "string" ? data.message : translate("generation.agentWarning.fallback");
  const warningKey = getAgentWarningToastKey(data, chatId, message);
  console.warn("[Agent warning]", raw);
  if (shownAgentWarnings.has(warningKey)) return;
  shownAgentWarnings.add(warningKey);
  toast.warning(message, {
    duration: 20000,
    action: isPaidWarning
      ? {
          label: translate("generation.agentWarning.doNotShowAgain"),
          onClick: () => {
            // Let the same chat warn again if the user turns the setting back on.
            shownAgentWarnings.delete(warningKey);
            useUIStore.getState().setShowPaidAgentConnectionWarning(false);
          },
        }
      : undefined,
  });
}

let agentBackgroundChoiceSeq = 0;
function applyAgentBackgroundChoice(chosen: string | null | undefined) {
  const url = chatBackgroundMetadataToUrl(chosen);
  if (!url) return;
  // A later choice wins even if its check answers first (a pinned place corrects the agent's pick).
  const seq = ++agentBackgroundChoiceSeq;

  fetch(url, { method: "HEAD" })
    .then((res) => {
      if (seq !== agentBackgroundChoiceSeq) return;
      if (res.ok) {
        useUIStore.getState().setChatBackground(url);
      } else {
        console.warn(`[Agent] Background "${chosen}" does not exist — skipping`);
      }
    })
    .catch(() => {
      // Unreachable: keep the current background.
    });
}

/** "Background generated." once the new picture has loaded, so the notice doesn't come before the picture shows. */
function notifyGeneratedBackground(chosen: string) {
  const url = chatBackgroundMetadataToUrl(chosen);
  const done = () => toast.success(translate("ui.game.gamesurfacecomponent.backgroundGenerated"));
  if (!url || typeof Image === "undefined") {
    done();
    return;
  }
  const picture = new Image();
  picture.src = url;
  // Some browsers can't decode the format; the picture is saved either way, so the notice still comes.
  void picture.decode().then(done, done);
}

function applyAgentFrontendStyle(chatId: string, raw: unknown) {
  if (typeof document === "undefined") return;
  if (!raw || typeof raw !== "object") return;
  const data = raw as Record<string, unknown>;
  const css = typeof data.css === "string" ? data.css.trim() : "";
  if (!css) return;
  const durationMs =
    typeof data.durationMs === "number" && Number.isFinite(data.durationMs)
      ? Math.max(1_000, Math.min(10 * 60_000, Math.trunc(data.durationMs)))
      : 60_000;
  const id = `marinara-agent-style-${chatId}`;
  let style = document.getElementById(id) as HTMLStyleElement | null;
  if (!style) {
    style = document.createElement("style");
    style.id = id;
    document.head.appendChild(style);
  }
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  style.dataset.agentStyleToken = token;
  style.textContent = sanitizeAppCss(css);
  window.setTimeout(() => {
    const current = document.getElementById(id) as HTMLStyleElement | null;
    if (current?.dataset.agentStyleToken === token) current.remove();
  }, durationMs);
}

function isChatSurfaceVisible(chatId: string) {
  const chatState = useChatStore.getState();
  if (chatState.activeChatId !== chatId) return false;
  return !useUIStore.getState().hasAnyDetailOpen();
}

const editableCharacterCardFieldSet = new Set<string>(EDITABLE_CHARACTER_CARD_FIELDS);

function formatToolDebugPayload(value: unknown, maxLength = 1_200): string {
  const raw =
    typeof value === "string"
      ? value
      : (() => {
          try {
            return JSON.stringify(value);
          } catch {
            return String(value ?? "");
          }
        })();
  return raw.length > maxLength ? `${raw.slice(0, maxLength)}...` : raw;
}

/**
 * Validate one entry in the Card Evolution Auditor's `updates` array and coerce
 * it to a typed CharacterCardFieldUpdate. LLM output can be messy, so we drop
 * anything that doesn't parse cleanly.
 */
function parseCardFieldUpdate(raw: unknown): CharacterCardFieldUpdate | null {
  if (!raw || typeof raw !== "object") return null;
  const u = raw as Record<string, unknown>;
  if (u.action !== "update") return null;
  if (typeof u.characterId !== "string" || u.characterId.trim().length === 0) return null;
  if (typeof u.field !== "string" || !editableCharacterCardFieldSet.has(u.field)) return null;
  if (typeof u.oldText !== "string") return null;
  if (typeof u.newText !== "string") return null;
  if (u.oldText === u.newText) return null;
  return {
    characterId: u.characterId.trim(),
    action: "update",
    field: u.field as EditableCharacterCardField,
    oldText: u.oldText,
    newText: u.newText,
    reason: typeof u.reason === "string" ? u.reason : "",
  };
}

function parseCharacterRowData(raw: unknown): Record<string, unknown> | null {
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  if (raw && typeof raw === "object") return raw as Record<string, unknown>;
  return null;
}

type CachedCharacterRow = {
  id?: string;
  data?: unknown;
  avatarPath?: string | null;
  name?: string;
};

function resolveCachedCharacterIdentity(
  qc: QueryClient,
  characterId: string | null | undefined,
  fallbackName: string | null | undefined = translate("omnibar.categories.character"),
): {
  name: string | null;
  avatarUrl: string | null;
  avatarCrop?: AvatarCrop | null;
} {
  if (!characterId) return { name: fallbackName, avatarUrl: null };

  const detail = qc.getQueryData<CachedCharacterRow>(characterKeys.detail(characterId));
  const list = qc.getQueryData<CachedCharacterRow[]>(characterKeys.list());
  const row = detail ?? list?.find((character) => character.id === characterId);
  const parsed = parseCharacterRowData(row?.data);
  const name =
    (parsed && typeof parsed.name === "string" && parsed.name.trim()) ||
    (typeof row?.name === "string" && row.name.trim()) ||
    fallbackName ||
    translate("omnibar.categories.character");
  const avatarCrop =
    parsed && typeof parsed.extensions === "object" && parsed.extensions && "avatarCrop" in parsed.extensions
      ? normalizeAvatarCrop((parsed.extensions as { avatarCrop?: unknown }).avatarCrop)
      : null;

  return {
    name,
    avatarUrl: row?.avatarPath ?? null,
    avatarCrop,
  };
}

function latestMessage(messages: Iterable<Message>): Message | null {
  let latest: Message | null = null;
  for (const message of messages) {
    if (!latest || new Date(message.createdAt).getTime() >= new Date(latest.createdAt).getTime()) {
      latest = message;
    }
  }
  return latest;
}

function latestAssistantMessage(messages: Iterable<Message>): Message | null {
  return latestMessage([...messages].filter((message) => message.role === "assistant"));
}

function resolveNotifiedCharacterId(
  message: Message | null,
  forCharacterId: string | undefined,
  fallbackCharacterId: string | null,
): string | null {
  return message?.characterId ?? forCharacterId ?? fallbackCharacterId;
}

function getCachedMessages(qc: QueryClient, chatId: string): Message[] {
  return qc.getQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId))?.pages.flat() ?? [];
}

type AgentResultEventPayload = {
  agentType: string;
  agentName: string;
  resultType: string;
  data: unknown;
  tokensUsed?: number;
  success: boolean;
  error: string | null;
  durationMs: number;
  chatId?: string;
  messageId?: string | null;
  swipeIndex?: number | null;
  generationId?: string;
};

function assistantMessageFingerprint(message: Message): string {
  return JSON.stringify([
    message.content,
    message.activeSwipeIndex,
    message.swipeCount ?? null,
    message.extra?.displayText ?? null,
    message.extra?.proseGuardianRewrittenAt ?? null,
  ]);
}

type MessageSnapshot = {
  cacheWasLoaded: boolean;
  fingerprints: ReadonlyMap<string, string>;
};

function snapshotMessagesByRole(qc: QueryClient, chatId: string, role: Message["role"]): MessageSnapshot {
  const cached = qc.getQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId));
  return {
    cacheWasLoaded: cached !== undefined,
    fingerprints: new Map(
      (cached?.pages.flat() ?? [])
        .filter((message) => message.role === role)
        .map((message) => [message.id, assistantMessageFingerprint(message)]),
    ),
  };
}

function latestNewMessageByRole(
  qc: QueryClient,
  chatId: string,
  role: Message["role"],
  snapshot: MessageSnapshot,
): Message | null {
  if (!snapshot.cacheWasLoaded) return null;
  return latestMessage(
    getCachedMessages(qc, chatId).filter((message) => message.role === role && !snapshot.fingerprints.has(message.id)),
  );
}

function latestDurableSubmittedUserMessage(
  messages: Message[],
  submissionId: string,
  submittedContent: string,
): Message | null {
  return latestMessage(
    messages.filter(
      (message) =>
        message.role === "user" &&
        !message.id.startsWith("__optimistic_") &&
        message.content === submittedContent &&
        parseMessageExtraRecord(message.extra).submissionId === submissionId,
    ),
  );
}

function latestChangedAssistantMessage(qc: QueryClient, chatId: string, snapshot: MessageSnapshot): Message | null {
  if (!snapshot.cacheWasLoaded) return null;
  return latestAssistantMessage(
    getCachedMessages(qc, chatId).filter(
      (message) =>
        message.role === "assistant" && snapshot.fingerprints.get(message.id) !== assistantMessageFingerprint(message),
    ),
  );
}

function createCacheOnlyPartialMessage(params: {
  chatId: string;
  role: Message["role"];
  characterId: string | null;
  content: string;
  createdAt: string;
}): Message {
  return {
    id: `__partial_${params.chatId}_${Date.now()}`,
    chatId: params.chatId,
    role: params.role,
    characterId: params.characterId,
    content: params.content,
    activeSwipeIndex: 0,
    extra: {
      displayText: null,
      isGenerated: params.role === "assistant",
      tokenCount: null,
      generationInfo: null,
    },
    createdAt: params.createdAt,
  };
}

function replyNotificationTitle(mode: Chat["mode"] | undefined, characterName: string | null): string | undefined {
  if (mode === "game") return translate("generation.replyNotification.game");
  if (characterName) return undefined;
  if (mode === "roleplay") return translate("generation.replyNotification.roleplay");
  if (mode === "conversation") return translate("generation.replyNotification.conversation");
  return translate("generation.replyNotification.reply");
}

/**
 * Build one or more PendingCardUpdate batches from a character_card_update
 * agent result. Each batch is scoped to a single characterId so the approval
 * modal can review and apply updates without ownership heuristics.
 */
async function buildPendingCardUpdates(
  qc: QueryClient,
  chatId: string,
  agentType: string,
  agentName: string,
  rawData: unknown,
): Promise<PendingCardUpdate[]> {
  const data = rawData && typeof rawData === "object" ? (rawData as Record<string, unknown>) : null;
  const rawUpdates = data && Array.isArray(data.updates) ? (data.updates as unknown[]) : [];
  const updates = rawUpdates.map(parseCardFieldUpdate).filter((u): u is CharacterCardFieldUpdate => u !== null);
  if (updates.length === 0) return [];

  const chat = qc.getQueryData<Chat>(chatKeys.detail(chatId));
  // characterIds is sometimes serialized as a JSON string on the wire —
  // accept either shape to avoid a .map crash on group chats.
  const rawChatCharIds = (chat as { characterIds?: unknown })?.characterIds;
  let chatCharacterIds: string[] = [];
  if (Array.isArray(rawChatCharIds)) {
    chatCharacterIds = rawChatCharIds.filter((v): v is string => typeof v === "string");
  } else if (typeof rawChatCharIds === "string") {
    try {
      const parsed = JSON.parse(rawChatCharIds);
      if (Array.isArray(parsed)) chatCharacterIds = parsed.filter((v): v is string => typeof v === "string");
    } catch {
      /* leave empty */
    }
  }
  if (chatCharacterIds.length === 0) return [];
  const chatCharacterIdSet = new Set(chatCharacterIds);

  // Prime the characters list cache if empty so we can resolve names.
  let characters = qc.getQueryData<Array<{ id: string; data?: unknown; name?: string }>>(characterKeys.list());
  if (!characters) {
    try {
      characters = await qc.fetchQuery({
        queryKey: characterKeys.list(),
        queryFn: () => fetchAllCharacterPages<{ id: string; data?: unknown; name?: string }>(),
      });
    } catch {
      characters = undefined;
    }
  }
  const chatCharacters = new Map(
    chatCharacterIds.map((id) => {
      const row = characters?.find((character) => character.id === id);
      const parsed = parseCharacterRowData(row?.data);
      return [id, { row, parsed }] as const;
    }),
  );

  const groupedUpdates = new Map<string, CharacterCardFieldUpdate[]>();
  for (const update of updates) {
    if (!chatCharacterIdSet.has(update.characterId)) continue;

    const existing = groupedUpdates.get(update.characterId) ?? [];
    existing.push(update);
    groupedUpdates.set(update.characterId, existing);
  }

  if (groupedUpdates.size === 0) return [];

  const timestamp = Date.now();
  return chatCharacterIds.flatMap((characterId, index) => {
    const grouped = groupedUpdates.get(characterId);
    if (!grouped || grouped.length === 0) return [];

    const character = chatCharacters.get(characterId);
    const characterName =
      (character?.parsed && typeof character.parsed.name === "string" && character.parsed.name) ||
      character?.row?.name ||
      translate("omnibar.categories.character");

    return [
      {
        id: `card-update-${characterId}-${timestamp}-${index}`,
        chatId,
        agentType,
        characterId,
        characterName,
        updates: grouped,
        agentName,
        timestamp: timestamp + index,
      },
    ];
  });
}

function readAgentWriteApprovalProposal(
  raw: unknown,
  fallback?: { chatId?: string; agentType?: string | null; agentName?: string },
  resultType?: string,
): AgentWriteApprovalProposal | null {
  if (resultType === "character_card_create") {
    const chatId = typeof fallback?.chatId === "string" ? fallback.chatId : "";
    if (!chatId || !raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const agentType = fallback?.agentType ?? null;
    const agentName = fallback?.agentName ?? agentType ?? translate("omnibar.categories.agent");
    const rawData = (raw as Record<string, unknown>).data;
    const character = characterDataSchema.safeParse(rawData);
    if (!character.success) return null;
    const characterName = character.data.name;
    return {
      kind: "character_card_create",
      chatId,
      agentType,
      agentName,
      title: characterName ? `${agentName}: ${characterName}` : agentName,
      text: JSON.stringify(raw, null, 2),
      canRegenerate: !!agentType,
    };
  }

  const envelope = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
  const source =
    envelope?.requiresApproval === true && envelope.approval && typeof envelope.approval === "object"
      ? (envelope.approval as Record<string, unknown>)
      : envelope;
  if (!source) return null;
  const kind = source.kind === "lorebook_update" || source.kind === "summary_update" ? source.kind : null;
  if (!kind) return null;

  const chatId =
    typeof source.chatId === "string" && source.chatId.trim()
      ? source.chatId.trim()
      : typeof fallback?.chatId === "string"
        ? fallback.chatId
        : "";
  const text = typeof source.text === "string" ? source.text : "";
  if (!chatId || !text.trim()) return null;

  const agentType =
    typeof source.agentType === "string" && source.agentType.trim()
      ? source.agentType.trim()
      : (fallback?.agentType ?? null);
  const agentName =
    typeof source.agentName === "string" && source.agentName.trim()
      ? source.agentName.trim()
      : (fallback?.agentName ?? agentType ?? translate("omnibar.categories.agent"));
  const title =
    typeof source.title === "string" && source.title.trim()
      ? source.title.trim()
      : translate("generation.agentBubble.proposedUpdate", { name: agentName });
  const payload =
    source.payload && typeof source.payload === "object" && !Array.isArray(source.payload)
      ? (source.payload as Record<string, unknown>)
      : undefined;
  const createdAt = typeof source.createdAt === "string" ? source.createdAt : "";

  return {
    kind,
    chatId,
    agentType,
    agentName,
    title,
    text,
    ...(payload ? { payload } : {}),
    canRegenerate: source.canRegenerate === true,
    ...(createdAt ? { createdAt } : {}),
  };
}

function createPendingAgentWriteApproval(proposal: AgentWriteApprovalProposal): PendingAgentWriteApproval {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `agent-write-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return {
    ...proposal,
    id,
    timestamp: Date.now(),
  };
}

function createGenerationSubmissionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `submission-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
import { generationStopId, useChatStore } from "../stores/chat.store";
import { useAgentStore } from "../stores/agent.store";
import { useTrackerBackfillStore, type TrackerBackfillStep } from "../stores/backfill.store";
import { agentResultMatchesVisibleSwipe, shouldQueueAgentWriteApproval } from "../lib/agent-result-ownership";
import { isDiceRollResult } from "../lib/dice-roll-result";
import { getMapId, useGameModeStore } from "../stores/game-mode.store";
import { useGameStateStore } from "../stores/game-state.store";
import { useSidecarStore } from "../stores/sidecar.store";
import { useUIStore } from "../stores/ui.store";
import { deliverMusicDjControl } from "../lib/music-sources";
import {
  applyRecentMessageContentEditsToData,
  chatKeys,
  conversationStatusKeys,
  forgetRecentMessageContentEdit,
  forgetUnchangedMessageContentEdit,
  getHiddenMessageIds,
  getShownCachedMessages,
  preserveRecentMessageContentEdit,
  rememberRecentMessageContentEdit,
  replaceCachedMessage,
} from "./use-chats";
import { characterKeys, fetchAllCharacterPages } from "./use-characters";
import { connectionAccountKeys } from "./use-connection-accounts";
import { connectionKeys } from "./use-connections";
import { lorebookKeys } from "./use-lorebooks";
import { presetKeys } from "./use-presets";
import { personaCacheKeys } from "../lib/persona-cache";
import { playConfiguredNotificationPing } from "../lib/notification-sound";
import { showLocalMessageNotification, showNativeMessageNotification } from "../lib/local-notifications";
import {
  dispatchCapabilityClientEvent,
  dispatchSpatialCapabilityEvent,
  resolveGameExperiencePackageId,
} from "../lib/capability-client-events";
import { messageHasPendingPostProcessing, parseMessageExtraRecord } from "../lib/chat-message-extra";
import { isMergedNarratorReply } from "../components/chat/merged-avatar-roster";
import { applyMessageTextRewrite } from "../lib/message-rewrite-versions";
import type { APIConnection, Chat, GameMap, Message } from "@marinara-engine/shared";
import { combatSetupFailureKind } from "../lib/combat-setup-failures";
import { openConnectionToastAction } from "../lib/reply-error-toast";
import { CONNECTION_ERROR_CAUSE_KEY, connectionErrorCause } from "../lib/connection-error-cause";
import { agentRetryNotice } from "../lib/agent-retry-notice";

function sortMessagesByCreatedAt(messages: Message[]): Message[] {
  return [...messages].sort((a, b) => {
    const createdAtOrder = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (createdAtOrder !== 0) return createdAtOrder;
    return 0;
  });
}

/** Saved copies, minus messages deleted since: a copy saved before its delete must not bring it back. */
function withoutDeletedMessages(qc: QueryClient, chatId: string, messages: Message[]) {
  const hidden = getHiddenMessageIds(qc, chatId);
  return hidden.size ? messages.filter((message) => !hidden.has(message.id)) : messages;
}

/**
 * Put the server's Get reply now mark on a cached message (#10980). True only when that message is the newest one
 * cached, the only message the row shows under; otherwise the toast stays the notice.
 */
function markMessageUnansweredInCache(qc: QueryClient, chatId: string, messageId: string, characterIds: unknown) {
  if (!Array.isArray(characterIds)) return false;
  let found = false;
  let newer = false;
  let markedAt = Number.NaN;
  qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId), (old) => {
    if (!old?.pages) return old;
    return {
      ...old,
      pages: old.pages.map((page) =>
        page.map((message) => {
          if (message.id !== messageId) return message;
          found = true;
          markedAt = Date.parse(message.createdAt);
          const presenceUnanswered = characterIds.filter((id): id is string => typeof id === "string");
          const extra = { ...parseMessageExtraRecord(message.extra), presenceUnanswered };
          // Saved messages carry extra as JSON text; keep the shape the cache has.
          const next = typeof message.extra === "string" ? JSON.stringify(extra) : extra;
          return { ...message, extra: next as Message["extra"] };
        }),
      ),
    };
  });
  if (!found) return false;
  for (const page of qc.getQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId))?.pages ?? [])
    for (const message of page) if (message.id !== messageId && Date.parse(message.createdAt) > markedAt) newer = true;
  return !newer;
}

export function upsertPersistedMessages(qc: QueryClient, chatId: string, saved: Message[]) {
  const incoming = withoutDeletedMessages(qc, chatId, saved);
  if (incoming.length === 0) return;

  const sortedIncoming = sortMessagesByCreatedAt(
    incoming.map((message) => preserveRecentMessageContentEdit(chatId, message)),
  );

  qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId), (old) =>
    reconcilePersistedMessages(old, sortedIncoming),
  );
}

function appendMissingPersistedMessages(qc: QueryClient, chatId: string, saved: Message[]) {
  const incoming = withoutDeletedMessages(qc, chatId, saved);
  if (incoming.length === 0) return;

  const sortedIncoming = sortMessagesByCreatedAt(
    incoming.map((message) => preserveRecentMessageContentEdit(chatId, message)),
  );

  qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId), (old) => {
    if (!old?.pages) {
      return {
        pageParams: [undefined],
        pages: [sortedIncoming],
      };
    }

    const existingIds = new Set(old.pages.flatMap((page) => page.map((msg) => msg.id)));
    const missing = sortedIncoming.filter((msg) => !existingIds.has(msg.id));
    if (missing.length === 0) return old;

    const pages = [...old.pages];
    if (pages.length === 0) {
      pages.push(missing);
    } else {
      pages[0] = sortMessagesByCreatedAt([...pages[0], ...missing]);
    }

    return { ...old, pages };
  });
}

function preserveRecentMessageContentEditsInCache(qc: QueryClient, chatId: string) {
  qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(chatId), (old) =>
    applyRecentMessageContentEditsToData(chatId, old),
  );
}

// #4703: an authoritative refresh re-drains every loaded page of the chat, and
// refetchQueries defaults cancelRefetch:true — so overlapping refreshes for one
// chat (group turns, agent batches finishing together) would each abort a
// partially-completed drain and restart it from page 0. Folding them
// leading+trailing keeps at most two drains per burst while still guaranteeing
// every caller a refetch that started after its own rows were persisted.
const coalesceMessageRefresh = createLeadingTrailingCoalescer<boolean>();

async function refreshMessagesAuthoritatively(
  qc: QueryClient,
  chatId: string,
  persistedMessages: Iterable<Message> = [],
  options: { fetchEvenIfInactive?: boolean } = {},
) {
  const msgKey = chatKeys.messages(chatId);
  const persisted = [...persistedMessages];
  const fetchEvenIfInactive = options.fetchEvenIfInactive === true;

  // Also refresh the total message count used for absolute numbering
  qc.invalidateQueries({ queryKey: chatKeys.messageCount(chatId) });
  qc.invalidateQueries({ queryKey: chatKeys.influences(chatId) });
  qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
  // Peek windows (sidebar hover, secret-plot panel) cache the same rows under
  // their own limit-keyed queries; a mounted panel must not keep serving a
  // pre-generation snapshot (#4721).
  qc.invalidateQueries({ queryKey: chatKeys.messagePeek(chatId) });

  // Forced refreshes run in their own coalescing lane so a rare recovery
  // caller is never folded into a routine run that would skip the fetch.
  const coalesceKey = fetchEvenIfInactive ? `${chatId}:forced` : chatId;
  const refetchSucceeded = await coalesceMessageRefresh(coalesceKey, async () => {
    const query = qc.getQueryCache().find({ queryKey: msgKey, exact: true });
    if (!fetchEvenIfInactive && !query?.isActive()) {
      // #4703: nothing is rendering this chat — spend no bytes re-draining its
      // pages now. The stale-mark set at the end of this function makes the
      // next mount refetch authoritatively instead.
      return false;
    }
    await qc.cancelQueries({ queryKey: msgKey, exact: true });
    const refetchType = fetchEvenIfInactive ? "all" : "active";
    // The chat can unmount across any await above/below: refetchQueries with
    // type 'active' then matches nothing and resolves as a false success,
    // which would skip the stale-mark this function sets for skipped runs.
    // Re-check right before each fetch attempt; a refetch that STARTED against
    // an active query completes into the cache even if the observer leaves
    // mid-fetch, so a post-fetch re-check would misreport real successes.
    const stillFetchable = () =>
      fetchEvenIfInactive || qc.getQueryCache().find({ queryKey: msgKey, exact: true })?.isActive() === true;
    if (!stillFetchable()) return false;
    try {
      await qc.refetchQueries({ queryKey: msgKey, exact: true, type: refetchType }, { throwOnError: true });
      return true;
    } catch {
      try {
        await new Promise((resolve) => setTimeout(resolve, 250));
        if (!stillFetchable()) return false;
        await qc.refetchQueries({ queryKey: msgKey, exact: true, type: refetchType }, { throwOnError: true });
        return true;
      } catch {
        return false; /* best-effort — keep any persisted messages we already have */
      }
    }
  });

  if (persisted.length > 0) {
    if (refetchSucceeded) {
      // After a fresh refetch, only append rows that are still missing.
      // Do not overwrite fetched rows with the earlier message_saved snapshot,
      // because later agent work can add attachments or extra fields.
      appendMissingPersistedMessages(qc, chatId, persisted);
    } else {
      // No fresh server snapshot arrived (refetch failed or the chat is not on
      // screen) — merge the persisted rows so the cache still converges.
      upsertPersistedMessages(qc, chatId, persisted);
    }
  }
  preserveRecentMessageContentEditsInCache(qc, chatId);
  if (!refetchSucceeded) {
    // Set the stale-mark LAST. Every setQueryData above dispatches a 'success'
    // state transition that clears isInvalidated and restamps dataUpdatedAt —
    // a mark set any earlier in this function is silently erased, and the 30s
    // global staleTime would then suppress the next-mount refetch this path
    // depends on to deliver server-side rows and post-save agent extras.
    qc.invalidateQueries({ queryKey: msgKey, exact: true, refetchType: "none" });
  }
  return refetchSucceeded;
}

/**
 * Keeps what a stopped regeneration or continuation had written so far: as a new swipe, or added to the continued
 * message. `before` is the message as it was when the run started. Returns the message as it is now.
 */
async function saveStoppedRewrite(
  before: Message,
  text: string,
  continuation: { addsNewline: boolean } | null,
): Promise<Message> {
  const { chatId } = before;
  const path = `/chats/${chatId}/messages/${before.id}`;
  // The server may have stored the finished text just before the Stop reached it, so let it write first.
  const settled = await waitForServerGenerationToSettle(chatId, AbortSignal.timeout(5_000));
  if (!settled && continuation) throw new Error("the server is still writing this message");
  // The chat shows the stream until this is done, so a request that hangs must not hold it.
  const init = { signal: requestTimeoutSignal(20_000) };
  // Read from the server: the cached row can show a recent edit or continuation over newer saved text.
  const current = await api.get<Message>(path, init);
  if (current.content !== before.content || (current.activeSwipeIndex ?? 0) !== (before.activeSwipeIndex ?? 0)) {
    return current;
  }
  if (continuation) {
    const content = appendContinuationMessageContent(current.content, text, continuation.addsNewline);
    return { ...before, ...(await api.patch<Message>(path, { content }, init)) };
  }
  const swipe = await api.post<{ index: number }>(`${path}/swipes`, { content: text.trim() }, init);
  return { ...before, ...(await api.get<Message>(path, init)), swipeCount: swipe.index + 1 };
}

function parseChatMetadata(metadata: Chat["metadata"] | string | null | undefined): Record<string, unknown> {
  if (!metadata) return {};
  if (typeof metadata === "string") {
    try {
      return JSON.parse(metadata) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return metadata as Record<string, unknown>;
}

function parseStoredParameterRecord(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
}

function readCustomThinkingTags(raw: unknown): ThinkingTagPair[] | undefined {
  const parsed = parseStoredParameterRecord(raw);
  if (!parsed || !Object.prototype.hasOwnProperty.call(parsed, "customThinkingTags")) return undefined;
  return normalizeThinkingTagPairs(parsed.customThinkingTags);
}

function getCachedConnectionForGeneration(qc: QueryClient, connectionId: string | null | undefined) {
  if (!connectionId) return undefined;
  const detail = qc.getQueryData<APIConnection>(connectionKeys.detail(connectionId));
  if (detail) return detail;
  const list = qc.getQueryData<APIConnection[]>(connectionKeys.list());
  return list?.find((connection) => connection.id === connectionId);
}

/** Notes whether the connection that answers a chat's running generation is a model on this device, and says so. */
export function followGenerationModel(qc: QueryClient, chatId: string, connectionId: string | null): boolean {
  const onThisDevice = modelRunsOnThisDevice({
    connectionId,
    baseUrl: getCachedConnectionForGeneration(qc, connectionId)?.baseUrl,
    pageHostname: window.location.hostname,
  });
  useChatStore.getState().setOnDeviceModelWriting(chatId, onThisDevice);
  return onThisDevice;
}

/** The notice that another connection took a reply over, or null. `agents` marks an agent's own call. */
export function readMainFallback(data: unknown): Pick<GenerationFallbackNotice, "connectionId" | "failed"> | null {
  const notice = data as Partial<GenerationFallbackNotice> | null;
  if (notice?.category !== "main" || notice.agents || !notice.connectionId) return null;
  return { connectionId: notice.connectionId, failed: notice.failed };
}

/**
 * The connection a generation asks first, read from the cache in the server's order (run-generation.ts). Null, or an
 * id without a row such as "random", when only the server knows which one it is.
 */
export function getCachedGenerationConnectionId(
  qc: QueryClient,
  params: { chatId: string; connectionId: string | null; impersonate?: boolean; impersonateConnectionId?: string },
): string | null {
  const impersonatePick = params.impersonate
    ? params.impersonateConnectionId ||
      qc.getQueryData<FeatureModelConnections>(connectionAccountKeys.featureModels())?.impersonateConnectionId
    : null;
  if (impersonatePick === undefined) return null;
  const chat = getCachedChatForGeneration(qc, params.chatId);
  const picked = impersonatePick || params.connectionId || chat?.connectionId;
  if (picked || !chat) return picked || null;
  // A chat without a Model of its own runs on Main, which can be the built-in model.
  const sidecar = useSidecarStore.getState();
  if (sidecar.config.useAsMainDefault && sidecar.modelDownloaded) return LOCAL_SIDECAR_CONNECTION_ID;
  const list = qc.getQueryData<APIConnection[]>(connectionKeys.list());
  return list?.find((connection) => isTrueFlag(connection.isDefault))?.id ?? null;
}

function resolveCachedCustomThinkingTags(
  qc: QueryClient,
  chatId: string,
  connectionId: string | null | undefined,
): ThinkingTagPair[] {
  const chat = getCachedChatForGeneration(qc, chatId);
  const chatMeta = parseChatMetadata(chat?.metadata);
  const effectiveConnectionId = connectionId ?? chat?.connectionId ?? null;
  const connectionTags = readCustomThinkingTags(
    getCachedConnectionForGeneration(qc, effectiveConnectionId)?.defaultParameters,
  );
  const chatTags = readCustomThinkingTags(chatMeta.chatParameters);
  return chatTags ?? connectionTags ?? [];
}

function getCachedChatMode(qc: QueryClient, chatId: string): Chat["mode"] | undefined {
  const activeChat = useChatStore.getState().activeChat;
  if (activeChat?.id === chatId) return activeChat.mode;
  const detail = qc.getQueryData<Chat>(chatKeys.detail(chatId));
  if (detail?.mode) return detail.mode;
  const list = qc.getQueryData<Chat[]>(chatKeys.list());
  return list?.find((chat) => chat.id === chatId)?.mode;
}

/** The chat is what the user is looking at: its tab is open with no Library page over it, or it is the other split side. */
const isReplyChatOnScreen = isChatOnScreen;

function getCachedChatForGeneration(qc: QueryClient, chatId: string): Chat | undefined {
  const activeChat = useChatStore.getState().activeChat;
  if (activeChat?.id === chatId) return activeChat;
  const detail = qc.getQueryData<Chat>(chatKeys.detail(chatId));
  if (detail) return detail;
  const list = qc.getQueryData<Chat[]>(chatKeys.list());
  return list?.find((chat) => chat.id === chatId);
}

/** The Experience package owning this chat's game, for spatial event
 *  addressing. Resolved lazily at each dispatch so a cache filled after
 *  generation started still counts; gameExperienceId is stamped at game
 *  creation and never changes. */
function getGameExperiencePackageId(qc: QueryClient, chatId: string): string | null {
  return resolveGameExperiencePackageId(parseChatMetadata(getCachedChatForGeneration(qc, chatId)?.metadata));
}

function getActiveChatBackgroundForGeneration(chatId: string): string | null | undefined {
  if (useChatStore.getState().activeChatId !== chatId) return undefined;
  return chatBackgroundUrlToMetadata(useUIStore.getState().chatBackground);
}

function parseChatCharacterIds(rawIds: unknown): string[] {
  if (Array.isArray(rawIds)) {
    return rawIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
  }
  if (typeof rawIds !== "string") return [];
  try {
    const parsed = JSON.parse(rawIds);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

function getCachedCharacterName(qc: QueryClient, characterId: string): string | null {
  const detail = qc.getQueryData<CachedCharacterRow>(characterKeys.detail(characterId));
  const list = qc.getQueryData<CachedCharacterRow[]>(characterKeys.list());
  const row = detail ?? list?.find((character) => character.id === characterId);
  const parsed = parseCharacterRowData(row?.data);
  return (
    (parsed && typeof parsed.name === "string" && parsed.name.trim()) ||
    (typeof row?.name === "string" && row.name.trim()) ||
    null
  );
}

/** A swipe in an Individual-mode group is the same member's reply again; the server sends no group_turn for it,
 *  so the live reply's speaker comes from the message being swiped. Merged replies are saved under the first
 *  character, so they name no speaker. */
function getIndividualGroupSwipeSpeaker(qc: QueryClient, chatId: string, messageId: string | undefined): string | null {
  if (!messageId) return null;
  const chat = getCachedChatForGeneration(qc, chatId);
  if (parseChatCharacterIds(chat?.characterIds).length < 2) return null;
  if (normalizeGroupChatMode(parseChatMetadata(chat?.metadata).groupChatMode) !== "individual") return null;
  const message = getCachedMessages(qc, chatId).find((candidate) => candidate.id === messageId);
  return message?.role === "assistant" && message.characterId ? message.characterId : null;
}

function getCachedChatSpeakerNames(qc: QueryClient, chatId: string): string[] {
  const chat = getCachedChatForGeneration(qc, chatId);
  const ids = parseChatCharacterIds(chat?.characterIds);
  const names = ids.map((id) => getCachedCharacterName(qc, id)).filter((name): name is string => !!name);
  return [...new Set(names)];
}

function normalizeSpeakerLabel(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function firstSpeakerColonIndex(value: string): number {
  const ascii = value.indexOf(":");
  const fullWidth = value.indexOf("：");
  if (ascii === -1) return fullWidth;
  if (fullWidth === -1) return ascii;
  return Math.min(ascii, fullWidth);
}

function createLeadingSpeakerPrefixFilter(initialLabels: string[]) {
  const labels = new Set<string>();
  let normalizedLabels: string[] = [];
  let pending = "";
  let done = false;

  const addLabels = (nextLabels: string[]) => {
    let changed = false;
    for (const label of nextLabels) {
      const trimmed = label.trim();
      if (!trimmed || labels.has(trimmed)) continue;
      labels.add(trimmed);
      changed = true;
    }
    if (changed) {
      normalizedLabels = [...labels].map(normalizeSpeakerLabel).filter(Boolean);
    }
  };

  const finish = () => {
    done = true;
    const flushed = pending;
    pending = "";
    return flushed;
  };

  addLabels(initialLabels);

  return {
    addLabels,
    reset() {
      pending = "";
      done = false;
    },
    discard() {
      pending = "";
      done = true;
    },
    flush() {
      return pending ? finish() : "";
    },
    push(chunk: string) {
      if (done || normalizedLabels.length === 0) return chunk;

      pending += chunk;
      const candidate = pending.trimStart();
      if (!candidate) return "";

      const colonIndex = firstSpeakerColonIndex(candidate);
      const newlineMatch = candidate.match(/[\r\n]/);
      const newlineIndex = newlineMatch?.index ?? -1;

      if (colonIndex >= 0 && (newlineIndex === -1 || newlineIndex > colonIndex)) {
        const label = normalizeSpeakerLabel(candidate.slice(0, colonIndex));
        if (normalizedLabels.includes(label)) {
          done = true;
          pending = "";
          return candidate.slice(colonIndex + 1).replace(/^\s+/, "");
        }
        return finish();
      }

      if (newlineIndex >= 0 || candidate.length > 96) return finish();

      const normalizedCandidate = normalizeSpeakerLabel(candidate);
      const stillPossibleSpeakerPrefix =
        !normalizedCandidate || normalizedLabels.some((label) => label.startsWith(normalizedCandidate));

      return stillPossibleSpeakerPrefix ? "" : finish();
    },
  };
}

function shouldRefreshGameStateAfterGeneration(qc: QueryClient, chatId: string) {
  const chat = getCachedChatForGeneration(qc, chatId);
  if (chat?.mode === "game") return true;
  if (chat?.mode !== "roleplay") return false;
  const enableAgents = parseChatMetadata(chat.metadata).enableAgents;
  return enableAgents === true || enableAgents === "true";
}

const pendingVisibleGameStateRefreshes = new Map<string, Promise<void>>();
const PASSIVE_STREAM_SETTLE_POLL_MS = 1_500;
const PASSIVE_STREAM_SETTLE_MAX_WAIT_MS = 30 * 60_000;
/** How long a stream may go without an event before the server is asked whether it is still working on the turn. */
const STREAM_STALL_CHECK_MS = 60_000;
const STREAM_STALL_POLL_MS = 10_000;
/** The same, before the stream's first event: a busy server says "not working on it" of a turn it has yet to take. */
const STREAM_START_STALL_CHECK_MS = 5 * 60_000;
const STREAM_TYPEWRITER_PREBUFFER_MS = 320;

function wait(ms: number, signal?: AbortSignal) {
  if (!signal) return new Promise<void>((resolve) => setTimeout(resolve, ms));
  if (signal.aborted) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const timeout = window.setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timeout);
        resolve();
      },
      { once: true },
    );
  });
}

/** What GET /generate/status says; `failure` is why the chat's last generation failed, with that request's `stopId`. */
type GenerationStatus = { active: boolean; failure?: { stopId: string; message: string } };

/** The status once the server no longer works on the chat, or null when the wait ended first. */
async function waitForServerGenerationToSettle(chatId: string, signal: AbortSignal): Promise<GenerationStatus | null> {
  const startedAt = Date.now();
  while (!signal.aborted && Date.now() - startedAt < PASSIVE_STREAM_SETTLE_MAX_WAIT_MS) {
    try {
      const status = await api.get<GenerationStatus>(`/generate/status/${encodeURIComponent(chatId)}`, { signal });
      if (!status.active) return status;
    } catch {
      // The resumed browser may still be restoring network access; keep polling.
    }
    await wait(PASSIVE_STREAM_SETTLE_POLL_MS, signal);
  }
  return null;
}

async function waitForServerTranslationToSettle(qc: QueryClient, chatId: string) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < PASSIVE_STREAM_SETTLE_MAX_WAIT_MS) {
    try {
      const status = await api.get<{ translating?: boolean }>(`/generate/status/${encodeURIComponent(chatId)}`, {
        signal: requestTimeoutSignal(15_000),
      });
      if (!status.translating) break;
    } catch {
      // Keep the independent completion notification pending through a reconnect.
    }
    await wait(PASSIVE_STREAM_SETTLE_POLL_MS);
  }
  // On a phone, the first automatic translation is what brings up the question about its service.
  void qc.invalidateQueries({ queryKey: connectionAccountKeys.providerPermissions() });
  await qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

/** The message and swipe whose tracker is on screen. */
function shownGameStateTarget() {
  const { current } = useGameStateStore.getState();
  return current ? `${current.chatId}:${current.messageId}:${current.swipeIndex}` : null;
}

/** Saves the chat's tracker edits. Ends in an error if they cannot be saved in time; they stay queued either way. */
async function saveTrackerEdits(chatId: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Saving the tracker edits took too long")), 15_000);
  });
  try {
    await Promise.race([flushGameStatePatch(chatId).catch(() => flushGameStatePatch(chatId)), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** `fresh` replaces a read already under way, which may have started before the caller's changes were saved. */
async function refreshVisibleGameStateAfterGeneration(chatId: string, { fresh = false } = {}) {
  const existing = pendingVisibleGameStateRefreshes.get(chatId);
  if (existing && !fresh) return existing;

  const shownBefore = shownGameStateTarget();
  const isLatestRead = () => pendingVisibleGameStateRefreshes.get(chatId) === refreshPromise;
  const refreshPromise: Promise<void> = (async () => {
    try {
      let gs: import("@marinara-engine/shared").GameState | null;
      let editsBefore: number;
      do {
        // An edit the answer does not have yet would be undone on screen, so save it and read again.
        // Counted before the save, which misses an edit made while it runs.
        // A save that fails ends this read, which leaves the edit on screen until it is sent again.
        editsBefore = trackerEditCount();
        await saveTrackerEdits(chatId);
        gs = await api.get<import("@marinara-engine/shared").GameState | null>(`/chats/${chatId}/game-state`, {
          signal: requestTimeoutSignal(15_000),
        });
        if (!isLatestRead()) return;
      } while (trackerEditCount() !== editsBefore);
      // Another swipe opened meanwhile loads its own tracker, which an answer for the swipe before must not replace.
      const shown = shownGameStateTarget();
      const answered = gs ? `${gs.chatId}:${gs.messageId}:${gs.swipeIndex}` : null;
      if (shown !== shownBefore && shown !== answered) return;
      if (useChatStore.getState().activeChatId === chatId) {
        useGameStateStore.getState().setGameState(gs ?? null);
      }
    } catch {
      /* best-effort — SSE patches already populated the store */
    } finally {
      if (isLatestRead()) pendingVisibleGameStateRefreshes.delete(chatId);
    }
  })();
  pendingVisibleGameStateRefreshes.set(chatId, refreshPromise);
  return refreshPromise;
}

function withGameMapCollection(metadata: Record<string, unknown>, map: GameMap): Record<string, unknown> {
  const mapId = getMapId(map);
  const existingMaps = Array.isArray(metadata.gameMaps) ? (metadata.gameMaps as GameMap[]) : [];
  const nextMaps = [...existingMaps];
  const existingIndex = nextMaps.findIndex((entry, index) => getMapId(entry, index) === mapId);

  if (existingIndex >= 0) {
    nextMaps[existingIndex] = map;
  } else {
    nextMaps.push(map);
  }

  return {
    ...metadata,
    gameMap: map,
    gameMaps: nextMaps,
    activeGameMapId: mapId,
  };
}

function applyGameMapUpdate(qc: QueryClient, chatId: string, map: GameMap) {
  qc.setQueryData<Chat | undefined>(chatKeys.detail(chatId), (current) => {
    if (!current) return current;
    const metadata = withGameMapCollection(parseChatMetadata(current.metadata as Chat["metadata"] | string), map);
    return {
      ...current,
      metadata: metadata as Chat["metadata"],
    };
  });

  const chatStore = useChatStore.getState();
  if (chatStore.activeChat?.id === chatId) {
    const metadata = withGameMapCollection(
      parseChatMetadata(chatStore.activeChat.metadata as Chat["metadata"] | string),
      map,
    );
    chatStore.setActiveChat({
      ...chatStore.activeChat,
      metadata: metadata as Chat["metadata"],
    });
    useGameModeStore.getState().upsertMap(map, true);
  }
}

function applyGameStatePatchToStore(
  chatId: string,
  patch: Record<string, unknown>,
  anchor?: { messageId: string; swipeIndex: number } | null,
) {
  const current = useGameStateStore.getState().current;

  if (current?.chatId === chatId) {
    // A handover to a card (#9556) sends the locks under their new keys; merge with those, not the old ones.
    const patchLocks =
      patch.fieldLocks && typeof patch.fieldLocks === "object"
        ? (patch.fieldLocks as Record<string, boolean>)
        : undefined;
    const lockedPatch = applyTrackerFieldLocksToGameStatePatch(patch, current, patchLocks ?? current.fieldLocks);
    const merged = { ...current, ...lockedPatch, chatId, ...(anchor ?? {}) };
    if (lockedPatch.playerStats && typeof lockedPatch.playerStats === "object" && current.playerStats) {
      const mergedPS = { ...current.playerStats, ...(lockedPatch.playerStats as object) };
      const patchPS = lockedPatch.playerStats as Record<string, unknown>;
      if (
        Array.isArray(patchPS.activeQuests) &&
        patchPS.activeQuests.length === 0 &&
        current.playerStats.activeQuests?.length > 0
      ) {
        mergedPS.activeQuests = current.playerStats.activeQuests;
      }
      (merged as any).playerStats = mergedPS;
    }
    useGameStateStore.getState().setGameState(merged as any);
    return;
  }

  // Agent data may arrive before the base game state is loaded. Seed a minimal
  // state with chatId so mounted tracker/HUD views recognise it as current.
  useGameStateStore
    .getState()
    .setGameState({ ...applyTrackerFieldLocksToGameStatePatch(patch, null), chatId, ...(anchor ?? {}) } as any);
}

/**
 * Hook that handles streaming generation.
 * Returns a function to trigger generation which streams tokens
 * into the chat store, dispatches agent results to the agent store,
 * and invalidates messages on completion.
 */
export function useGenerate() {
  const qc = useQueryClient();
  const retryAgentsRef = useRef<RetryAgentsFn | null>(null);
  // Use individual selectors to avoid re-rendering on every store change
  const setStreaming = useChatStore((s) => s.setStreaming);
  const setMariPhase = useChatStore((s) => s.setMariPhase);
  const setStreamBuffer = useChatStore((s) => s.setStreamBuffer);
  const setStreamedMessageId = useChatStore((s) => s.setStreamedMessageId);
  const clearStreamBuffer = useChatStore((s) => s.clearStreamBuffer);
  const appendThinkingBuffer = useChatStore((s) => s.appendThinkingBuffer);
  const clearThinkingBuffer = useChatStore((s) => s.clearThinkingBuffer);
  const setRegenerateMessageId = useChatStore((s) => s.setRegenerateMessageId);
  const setStreamingCharacterId = useChatStore((s) => s.setStreamingCharacterId);
  const setResponseQueue = useChatStore((s) => s.setResponseQueue);
  const completeQueuedResponse = useChatStore((s) => s.completeQueuedResponse);
  const clearResponseQueue = useChatStore((s) => s.clearResponseQueue);
  const setTypingCharacterName = useChatStore((s) => s.setTypingCharacterName);
  const setDelayedCharacterInfo = useChatStore((s) => s.setDelayedCharacterInfo);
  const setProcessingRun = useAgentStore((s) => s.setProcessingRun);
  const addResult = useAgentStore((s) => s.addResult);
  const addDebugEntry = useAgentStore((s) => s.addDebugEntry);
  const addThoughtBubble = useAgentStore((s) => s.addThoughtBubble);
  const clearThoughtBubbles = useAgentStore((s) => s.clearThoughtBubbles);
  const enqueueEchoMessages = useAgentStore((s) => s.enqueueEchoMessages);
  const setCyoaChoices = useAgentStore((s) => s.setCyoaChoices);
  const clearCyoaChoices = useAgentStore((s) => s.clearCyoaChoices);
  const setMariChips = useAgentStore((s) => s.setMariChips);
  const clearMariChips = useAgentStore((s) => s.clearMariChips);
  const setMariPlan = useAgentStore((s) => s.setMariPlan);
  const clearMariPlan = useAgentStore((s) => s.clearMariPlan);
  const setYoutubePlay = useAgentStore((s) => s.setYoutubePlay);
  const setYoutubeVolume = useAgentStore((s) => s.setYoutubeVolume);
  const setLocalMusicPlay = useAgentStore((s) => s.setLocalMusicPlay);
  const setLocalMusicVolume = useAgentStore((s) => s.setLocalMusicVolume);
  const enqueuePendingCardUpdate = useAgentStore((s) => s.enqueuePendingCardUpdate);
  const enqueuePendingAgentWriteApproval = useAgentStore((s) => s.enqueuePendingAgentWriteApproval);
  const setFailedAgentFailures = useAgentStore((s) => s.setFailedAgentFailures);
  const clearFailedAgentTypes = useAgentStore((s) => s.clearFailedAgentTypes);

  const generate = useCallback(
    async (params: {
      chatId: string;
      connectionId: string | null;
      presetId?: string;
      lorebookIds?: string[];
      userMessage?: string;
      replyTo?: Message["extra"]["replyTo"];
      regenerateMessageId?: string;
      continueMessageId?: string;
      impersonate?: boolean;
      autonomous?: boolean;
      autonomousIntentKey?: string;
      attachments?: Array<{ type: string; data: string; filename?: string; name?: string }>;
      mentionedCharacterNames?: string[];
      forCharacterId?: string;
      smartResponse?: boolean;
      skipPresenceDelay?: boolean;
      /** Conversation: answer even when the schedule says Offline (#10980). See `generateRequestSchema`. */
      presenceBypass?: "reply-now" | "story";
      narrativeDirectorMode?: "natural" | "random";
      generationGuide?: string;
      generationGuideSource?: "narrator" | "guide" | "game_start";
      agentInjectionOverrides?: Array<{ agentType: string; agentName?: string; text: string }>;
      impersonatePresetId?: string;
      impersonateConnectionId?: string;
      impersonateBlockAgents?: boolean;
      impersonatePublicFaces?: boolean;
      impersonatePromptTemplate?: string;
      /** When true, this generation drives the active turn-game's bot seats instead of a chat reply. */
      turnGameBots?: boolean;
      /** Structured Roleplay/Game movement committed atomically with this owner turn. */
      pendingSpatialTransition?: PendingSpatialTransition;
    }) => {
      // Prevent concurrent generations for the same chat. Different chats may
      // keep generating in the background while the user navigates elsewhere.
      // Uses the shared abortControllers map as the source of truth so ALL callers
      // of useGenerate() coordinate (a per-instance ref could diverge).
      const generationState = useChatStore.getState();
      const existingGenerationIsIllustrationOnly = generationState.backgroundIllustrationChatIds.has(params.chatId);
      if (
        isGenerationStartBlocked({
          activeController: generationState.abortControllers.has(params.chatId),
          backgroundIllustration: existingGenerationIsIllustrationOnly,
        })
      ) {
        console.warn("[Generate] Skipped — generation already in progress for this chat");
        return false;
      }

      // Create an AbortController so the stop button can cancel this generation. Its stopId exists before the controller
      // is published, so a Stop pressed while the request is still being prepared names it too (#10955).
      const abortController = new AbortController();
      const stopId = generationStopId(abortController);
      const agentProcessingRunId = `generation:${Date.now()}:${Math.random().toString(36).slice(2)}`;
      const pendingAttachments = params.attachments ?? [];
      const submittedUserTurn = hasVisibleUserMessagePayload(params.userMessage, pendingAttachments);
      const submissionId = submittedUserTurn && !params.impersonate ? createGenerationSubmissionId() : null;
      const confirmDurableSubmittedUserTurn = async () => {
        if (!submittedUserTurn || !submissionId || params.impersonate) return false;
        try {
          const messages = await api.get<Message[]>(`/chats/${params.chatId}/messages?limit=20`);
          upsertPersistedMessages(qc, params.chatId, messages);
          qc.invalidateQueries({ queryKey: chatKeys.messageCount(params.chatId) });
          qc.invalidateQueries({ queryKey: lorebookKeys.active(params.chatId) });
          return !!latestDurableSubmittedUserMessage(messages, submissionId, params.userMessage ?? "");
        } catch {
          return false;
        }
      };
      useChatStore
        .getState()
        .setAbortController(params.chatId, abortController, params.continueMessageId ?? params.regenerateMessageId);
      // The window draws less while a model on this device writes (#11698), so note which model answers.
      let modelOnThisDevice = false;
      const followModel = (connectionId: string | null) => {
        if (useChatStore.getState().abortControllers.get(params.chatId) !== abortController) return;
        modelOnThisDevice = followGenerationModel(qc, params.chatId, connectionId);
      };
      let firstConnectionId = getCachedGenerationConnectionId(qc, params);
      followModel(firstConnectionId);
      useChatStore.getState().setPendingVnReply(params.chatId, null);
      useChatStore.getState().clearThinkingBuffer(params.chatId);
      // Kept per chat: a swipe here must not hide another chat's live reply, and returning here restores it.
      setRegenerateMessageId(params.regenerateMessageId ?? null, params.chatId);

      // Helper: returns true when this generation's chat is the one the user is viewing.
      // Used to guard global UI state updates (typing indicator, delayed info, stream
      // buffer, etc.) so that a background chat's events don't corrupt the active view.
      const isActiveChat = () => useChatStore.getState().activeChatId === params.chatId;
      const isGameGeneration = getCachedChatMode(qc, params.chatId) === "game";
      const completionNotifications: Array<() => void> = [];
      const notifyWhenReady = (notify: () => void) => {
        completionNotifications.push(notify);
      };
      const shouldRefreshGameState = shouldRefreshGameStateAfterGeneration(qc, params.chatId);
      // QC Nov 22 AX1: a screen reader hears "Wren replied" once per run, never the reply itself.
      let replyAnnounced = false;
      // A regenerate adds a swipe; the ready row from the server carries its index but not the count.
      const swipeCountBefore = params.regenerateMessageId
        ? Number(
            getCachedMessages(qc, params.chatId).find((message) => message.id === params.regenerateMessageId)
              ?.swipeCount,
          ) || 1
        : 0;
      const announceReplyOnce = (messages: Iterable<Message>) => {
        if (replyAnnounced || params.turnGameBots) return;
        const assistantRows = [...messages].filter((message) => message.role === "assistant");
        if (params.impersonate) {
          replyAnnounced = true;
          if (isReplyChatOnScreen(params.chatId)) queueAnnouncement(translate("chat.announce.impersonated"));
          return;
        }
        if (assistantRows.length === 0) return;
        replyAnnounced = true;
        const chat = getCachedChatForGeneration(qc, params.chatId);
        const chatCharacterIds = parseChatCharacterIds(chat?.characterIds);
        const fallbackCharacterId = chatCharacterIds[0] ?? null;
        const groupChatMode = normalizeGroupChatMode(parseChatMetadata(chat?.metadata).groupChatMode);
        const names = assistantRows.map((message) => {
          // A merged Roleplay reply shows as "Narrator", so it is announced as the Narrator's (QC7 p7-10).
          if (
            chat?.mode === "roleplay" &&
            isMergedNarratorReply({
              groupChatMode,
              isUser: false,
              isGroupGreeting: false,
              characterId: message.characterId,
              extra: parseMessageExtraRecord(message.extra),
              memberCount: chatCharacterIds.length,
            })
          )
            return translate("ui.chat.chatmessage.narrator");
          // A Game Master turn has no character; the party's first member did not write it.
          const id = isGameGeneration
            ? message.characterId
            : resolveNotifiedCharacterId(message, params.forCharacterId, fallbackCharacterId);
          return id ? getCachedCharacterName(qc, id) : null;
        });
        const onScreen = isReplyChatOnScreen(params.chatId);
        const named = names.filter((name): name is string => !!name);
        if (isGameGeneration && named.length === 0) named.push(translate("chat.announce.gameMaster"));
        let event: ReplyAnnouncement;
        if (params.autonomous) {
          if (!onScreen) return;
          event = { kind: "messaged", names: named };
        } else if (params.regenerateMessageId) {
          markThingTried("C5");
          const row = assistantRows.find((message) => message.id === params.regenerateMessageId) ?? assistantRows[0]!;
          const index = Math.max(1, (Number(row.activeSwipeIndex) || 0) + 1);
          const total = Math.max(index, Number(row.swipeCount) || 0, swipeCountBefore + 1);
          event = { kind: "swipe", names: named, index, total, chatName: chat?.name, onScreen };
        } else if (params.continueMessageId) {
          event = { kind: "continued", names: named, chatName: chat?.name, onScreen };
        } else {
          // Things to try: a Conversation or Roleplay counts as started once it has a reply to a message,
          // not when it is made (her call, Nov 30).
          if (chat?.mode === "conversation") markThingTried("C2");
          else if (chat?.mode === "roleplay") markThingTried("C3");
          event = { kind: "replied", names: named, chatName: chat?.name, onScreen };
        }
        queueAnnouncement(replyAnnouncementText(event, i18n.language || "en", translate));
      };
      let spriteChangeReceived = false;

      // Only touch global streaming UI state if the user is viewing this chat.
      // Background generations (e.g. autonomous messaging) run silently,
      // tracked only by abortControllers.
      if (isActiveChat()) {
        // Remove any completed response before exposing the next streaming state.
        // Otherwise the old buffer can render beneath the new user message until
        // the first token of the new response arrives.
        clearStreamBuffer(params.chatId);
        setStreaming(true, params.chatId);
        clearThoughtBubbles();
        clearCyoaChoices();
        // #5753: the Mari chips/plan slots are app-wide - only clear them when they belong to THIS
        // chat, or a regular chat's generation wipes a Mari chat's pending suggestions.
        const agentState = useAgentStore.getState();
        if (agentState.mariChipsChatId === params.chatId) clearMariChips();
        if (agentState.mariPlanChatId === params.chatId) clearMariPlan();
        clearFailedAgentTypes(params.chatId);
        if (params.regenerateMessageId) {
          const tipChatId = params.chatId;
          noteRegenerationForTips(tipChatId, params.regenerateMessageId, () => requestChatPeekPrompt(tipChatId));
        }
        const swipeSpeaker = getIndividualGroupSwipeSpeaker(qc, params.chatId, params.regenerateMessageId);
        if (swipeSpeaker) setStreamingCharacterId(swipeSpeaker);
      }
      // Read after this run's own clear above: thoughts cleared later stay cleared for this run.
      const thinkingClears = useAgentStore.getState().thinkingClears;
      if (useUIStore.getState().debugMode) {
        console.warn("[Generate] Starting generation for chat:", params.chatId);
      }

      // A stale in-flight message refetch can overwrite the saved assistant
      // message after it is upserted into the cache. Cancel early so the
      // post-save refresh owns the query lifecycle for this generation.
      const cancellation = qc.cancelQueries(
        { queryKey: chatKeys.messages(params.chatId), exact: true },
        { silent: true, revert: false },
      );

      // Optimistically show the user message in the chat immediately
      if (hasVisibleUserMessagePayload(params.userMessage, pendingAttachments) && !params.impersonate) {
        // Build persona snapshot for per-message persona tracking
        const cachedPersonas = qc.getQueryData<Persona[]>(characterKeys.personas);
        const activeChat =
          qc.getQueryData<any>(chatKeys.detail(params.chatId)) ??
          (qc.getQueryData<any[]>(chatKeys.list()) ?? []).find((c: any) => c.id === params.chatId);
        const cachedCharacters = qc.getQueryData<
          Array<{ id: string; data: string | Record<string, unknown>; avatarPath?: string | null }>
        >(characterKeys.list());
        // The chat's player card, stamped as the library it lives in now, like the server's snapshot (#10015).
        // No player, no snapshot.
        const player = findChatPlayerCard(activeChat, cachedCharacters, cachedPersonas);
        const snapshotPersona = player?.library === "persona" ? player.card : null;
        const snapshotCharacter = player?.library === "character" ? player.card : null;
        const characterData = snapshotCharacter
          ? (() => {
              try {
                return characterDataSchema.safeParse(
                  typeof snapshotCharacter.data === "string"
                    ? JSON.parse(snapshotCharacter.data)
                    : snapshotCharacter.data,
                );
              } catch {
                return { success: false as const };
              }
            })()
          : null;
        const personaSnapshot = characterData?.success
          ? {
              personaId: snapshotCharacter!.id,
              source: "character" as const,
              name: characterData.data.name,
              description: characterData.data.description || "",
              personality: characterData.data.personality || "",
              scenario: characterData.data.scenario || "",
              backstory: characterData.data.extensions?.backstory || "",
              appearance: characterData.data.extensions?.appearance || "",
              avatarUrl: snapshotCharacter!.avatarPath || null,
              avatarCrop: characterData.data.extensions?.avatarCrop
                ? JSON.stringify(characterData.data.extensions.avatarCrop)
                : null,
              nameColor:
                typeof characterData.data.extensions?.nameColor === "string"
                  ? characterData.data.extensions.nameColor
                  : null,
              dialogueColor:
                typeof characterData.data.extensions?.dialogueColor === "string"
                  ? characterData.data.extensions.dialogueColor
                  : null,
              boxColor:
                typeof characterData.data.extensions?.boxColor === "string"
                  ? characterData.data.extensions.boxColor
                  : null,
            }
          : snapshotPersona
            ? {
                personaId: snapshotPersona.id,
                source: "persona" as const,
                name: snapshotPersona.name,
                description: snapshotPersona.description || "",
                personality: snapshotPersona.personality || "",
                scenario: snapshotPersona.scenario || "",
                backstory: snapshotPersona.backstory || "",
                appearance: snapshotPersona.appearance || "",
                avatarUrl: snapshotPersona.avatarPath || null,
                avatarCrop: snapshotPersona.avatarCrop ? JSON.stringify(snapshotPersona.avatarCrop) : null,
                nameColor: snapshotPersona.nameColor || null,
                dialogueColor: snapshotPersona.dialogueColor || null,
                boxColor: snapshotPersona.boxColor || null,
              }
            : null;

        const optimisticMsg: Message = {
          id: `__optimistic_${Date.now()}`,
          chatId: params.chatId,
          role: "user",
          characterId: null,
          content: params.userMessage ?? "",
          activeSwipeIndex: 0,
          extra: {
            displayText: null,
            isGenerated: false,
            tokenCount: null,
            generationInfo: null,
            personaSnapshot,
            displayRegexAtRender: true,
            ...(submissionId ? { submissionId } : {}),
            ...(pendingAttachments.length ? { attachments: pendingAttachments } : {}),
            ...(params.replyTo ? { replyTo: params.replyTo } : {}),
          },
          createdAt: new Date().toISOString(),
        };
        qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(params.chatId), (old) => {
          if (!old?.pages) return old;
          const pages = [...old.pages];
          // First page holds newest messages; merge and re-sort to guarantee order.
          pages[0] = sortMessagesByCreatedAt([...(pages[0] ?? []), optimisticMsg]);
          return { ...old, pages };
        });
        requestChatScrollToBottom({ chatId: params.chatId, behavior: "auto" });
      }

      await cancellation;
      const assistantMessagesBeforeGeneration = snapshotMessagesByRole(qc, params.chatId, "assistant");
      const expectedPersistedRole: Message["role"] = params.impersonate ? "user" : "assistant";
      const expectedMessagesBeforeGeneration =
        expectedPersistedRole === "assistant"
          ? assistantMessagesBeforeGeneration
          : snapshotMessagesByRole(qc, params.chatId, expectedPersistedRole);
      /** The reply this run left in the refetched chat: a new or changed assistant row, or the impersonated turn. */
      const recoveredReply = () =>
        expectedPersistedRole === "assistant"
          ? latestChangedAssistantMessage(qc, params.chatId, assistantMessagesBeforeGeneration)
          : latestNewMessageByRole(qc, params.chatId, expectedPersistedRole, expectedMessagesBeforeGeneration);
      if (params.regenerateMessageId) {
        forgetRecentMessageContentEdit(params.chatId, params.regenerateMessageId);
      }

      // SillyTavern-style smooth streaming
      // Tokens arrive in bursts from the server. Instead of dumping them
      // immediately, we feed them character-by-character from a queue
      // at a controlled rate so the text "types out" smoothly.
      // Speed is controlled by the user's streamingSpeed setting (1–100).
      const transportStreaming = useUIStore.getState().enableStreaming;
      const streamingEnabled = transportStreaming;
      const chatModeForGeneration = getCachedChatMode(qc, params.chatId);
      const rewrittenMessageId = params.regenerateMessageId ?? params.continueMessageId;
      const rewrittenMessage = rewrittenMessageId
        ? getCachedMessages(qc, params.chatId).find((message) => message.id === rewrittenMessageId)
        : undefined;
      const continuedMessage = params.continueMessageId ? rewrittenMessage : undefined;
      const continueAddsNewline = useUIStore.getState().continueAddsNewline;
      if (chatModeForGeneration === "roleplay" && continuedMessage) {
        useChatStore.getState().setContinuationStream(params.chatId, {
          messageId: continuedMessage.id,
          content: continuedMessage.content,
          addNewline: continueAddsNewline,
        });
      }
      const smoothRoleplayTypewriter = chatModeForGeneration === "roleplay";
      const shouldDisplayRawStream =
        chatModeForGeneration !== "conversation" || !!params.regenerateMessageId || !!params.continueMessageId;
      const keepStreamLiveThroughPostProcessing = shouldKeepStreamLiveThroughPostProcessing({
        streamingEnabled,
        shouldDisplayRawStream,
        isGameGeneration,
        isRegeneration: !!params.regenerateMessageId,
        isContinuation: !!params.continueMessageId,
      });
      const leadingSpeakerPrefixFilter = createLeadingSpeakerPrefixFilter([
        ...getCachedChatSpeakerNames(qc, params.chatId),
        ...(params.mentionedCharacterNames ?? []),
      ]);
      let fullBuffer = ""; // What the user sees (or accumulates silently when streaming is off)
      let pendingText = ""; // Tokens waiting to be typed out
      let receivedContent = false; // Whether any actual message content was received
      let receivedThinking = false; // Whether provider-native thinking chunks were received
      let gameTurnLoadedSoundPlayed = false;
      let sawDoneEvent = false;
      // A reply failure and an agent failure are tracked separately, so a successful reply doesn't
      // get masked by - or mask - an agent error.
      let replyErrorSeen = false;
      let agentFailuresThisRun: AgentFailure[] = [];
      let illustrationQueued = false;
      let illustrationSettled = false;
      // Clips this stream is still waiting for (video_started until video, video_error or video_skipped).
      let videosPending = 0;
      let passiveStreamRecovered = false;
      let spatialTransitionCommitted = false;
      // Until the run's first own event, a Stop can end a message that waited for packages before it is saved.
      // A list that has not loaded yet may hold a starting package.
      let heldForPackages =
        qc
          .getQueryData<InstalledCapabilityPackage[]>(capabilityPackageKeys.installed())
          ?.some(isInstalledCapabilityStarting) ?? true;
      const keepsSubmittedTurn = async () => {
        if (!heldForPackages) return submittedUserTurn;
        await waitForServerGenerationToSettle(params.chatId, AbortSignal.timeout(5_000));
        return confirmDurableSubmittedUserTurn();
      };
      let committedSpatialTravel: ResolvedSpatialTravel | undefined;
      let spatialCapabilityRefreshDispatched = false;
      let agentEventGenerationId: string | null = null;
      let passiveStreamSettled = false;
      let passiveRecoveryDurableMessage: Message | null = null;
      let typingActive = false;
      let typewriterDone: (() => void) | null = null;
      let rafId = 0;
      let typewriterStarted = false;
      let typewriterBufferUntil = 0;
      let roleplayTypewriterCharsPerSecond: number | null = null;
      const persistedMessages = new Map<string, Message>();
      // Earlier parts of a reply split at scene breaks (#7481), by its last part's ID, so autoplay reads every part.
      let pendingSplitPartIds: string[] = [];
      const splitPartIdsBefore = new Map<string, string[]>();
      const splitPartsBefore = (id: string) =>
        (splitPartIdsBefore.get(id) ?? []).flatMap((partId) => persistedMessages.get(partId) ?? []);
      const isSplitPart = (id: string) =>
        pendingSplitPartIds.includes(id) || [...splitPartIdsBefore.values()].some((ids) => ids.includes(id));
      // Roleplay sound cues (#10011). Auto-play holds the sounds of the reply it reads from when that reply is ready,
      // so a sound that comes before this stream's ready reply (an agent still rewriting it) waits for that instead of
      // playing first. Once a reply is ready, a sound for any other reply, such as an earlier group responder's, plays.
      let replyReady = false;
      const soundsBeforeReady: Array<() => void> = [];
      const playRoleplaySound = (path: string) => {
        if (isActiveChat()) audioManager.playSfx(path);
      };
      const receiveSoundsBeforeReady = () => {
        for (const receive of soundsBeforeReady.splice(0)) receive();
      };
      // A reply held for a rewrite is shown by the live stream and joins the message list only after its
      // agent results, so while this stream is live they check the held reply (#7592). Any other reply
      // the list does not show, such as one the user deleted, still turns its results away. Deletes are hidden
      // on read while the cache keeps them, so the check reads the list as shown.
      const heldUnlistedReplies = new Map<string, Message>();
      const agentResultOwnsVisibleSwipe = (result: AgentResultEventPayload) =>
        agentResultMatchesVisibleSwipe(
          getShownCachedMessages(qc, params.chatId),
          result,
          useChatStore.getState().abortControllers.get(params.chatId) === abortController
            ? heldUnlistedReplies
            : undefined,
        );
      let vnReplyPublished = false;
      const publishVnReply = (message: Message | null) => {
        if (
          vnReplyPublished ||
          chatModeForGeneration !== "roleplay" ||
          params.impersonate ||
          params.turnGameBots ||
          abortController.signal.aborted ||
          useChatStore.getState().abortControllers.get(params.chatId) !== abortController ||
          !message ||
          assistantMessagesBeforeGeneration.fingerprints.get(message.id) === assistantMessageFingerprint(message)
        )
          return;
        vnReplyPublished = true;
        const { id, activeSwipeIndex, content } = message;
        useChatStore.getState().setPendingVnReply(params.chatId, { id, activeSwipeIndex, content });
      };
      let sawGroupTurn = false;
      let currentGroupTurnSavedMessage: Message | null = null;
      let heldTextRewriteMessage: Message | null = null;
      let holdingTextRewrite = false;
      let gameStatePatchAnchor: { messageId: string; swipeIndex: number } | null = null;
      const recoverSpatialTransitionByCommand = async (): Promise<RecoveredSpatialOwnerTurnResponse | null> => {
        const transition = params.pendingSpatialTransition;
        if (!transition) return null;
        try {
          const recovered = await api.get<RecoveredSpatialOwnerTurnResponse>(
            spatialOwnerTurnRecoveryPath(params.chatId, transition),
          );
          spatialTransitionCommitted = recovered.applied;
          committedSpatialTravel = recovered.travel;
          spatialCapabilityRefreshDispatched = true;
          dispatchSpatialCapabilityEvent(getGameExperiencePackageId(qc, params.chatId), {
            type: "spatial_transition_committed",
            chatId: params.chatId,
            data: {
              chatId: params.chatId,
              commandId: transition.commandId,
              currentLocationId: recovered.currentLocationId,
              definitionRevision: recovered.definitionRevision,
              ...(recovered.travel ? { travel: recovered.travel } : {}),
            },
          });
          void qc.invalidateQueries({ queryKey: spatialContextKeys.detail(params.chatId) });
          void qc.invalidateQueries({ queryKey: chatKeys.detail(params.chatId) });
          return recovered;
        } catch {
          return null;
        }
      };
      const normalizeLineBreakSpacing = (text: string) =>
        chatModeForGeneration === "roleplay" ? text.replace(/[ \t]+(\r?\n)/g, "$1") : text;
      const rememberContinuedMessageContent = (message: Message) => {
        if (!params.continueMessageId || message.id !== params.continueMessageId) return;
        const swipeIndex =
          typeof message.activeSwipeIndex === "number" && Number.isInteger(message.activeSwipeIndex)
            ? message.activeSwipeIndex
            : null;
        rememberRecentMessageContentEdit(params.chatId, message.id, message.content, swipeIndex);
      };
      // Every write redraws the live message, so reasoning reaches the store ten times a second and always before the
      // text or event that follows it.
      const thoughts = createTextBatch((text) => appendThinkingBuffer(text, params.chatId));
      const appendVisibleGeneratedChunk = (chunk: string) => {
        const normalizedChunk = normalizeLineBreakSpacing(chunk);
        if (/^\r?\n/.test(normalizedChunk)) {
          fullBuffer = fullBuffer.replace(/[ \t]+$/, "");
          pendingText = pendingText.replace(/[ \t]+$/, "");
        }
        if (!normalizedChunk) return;
        thoughts.flush();
        if (streamingEnabled && shouldDisplayRawStream) {
          if (!typewriterStarted && typewriterBufferUntil === 0) {
            typewriterBufferUntil = performance.now() + STREAM_TYPEWRITER_PREBUFFER_MS;
          }
          pendingText += normalizedChunk;
          startTypewriter();
        } else {
          fullBuffer = normalizeLineBreakSpacing(fullBuffer + normalizedChunk);
        }
      };
      const flushLeadingSpeakerPrefix = () => {
        const heldPrefix = leadingSpeakerPrefixFilter.flush();
        if (heldPrefix) appendVisibleGeneratedChunk(heldPrefix);
      };
      const appendGeneratedChunk = (chunk: string) => {
        const visibleChunk = leadingSpeakerPrefixFilter.push(chunk);
        if (visibleChunk) appendVisibleGeneratedChunk(visibleChunk);
      };

      // Streaming think-tag filter
      // Inline reasoning tags are suppressed during streaming so raw markers
      // never flash in the message before the server sends final cleanup.
      const thinkingStreamFilter = createInlineThinkingStreamFilter(
        streamingEnabled ? resolveCachedCustomThinkingTags(qc, params.chatId, params.connectionId) : [],
      );
      const flushThinkingStreamFilter = () => {
        const flushed = thinkingStreamFilter.flush();
        if (flushed.thinking) thoughts.push(flushed.thinking);
        thoughts.flush();
        if (flushed.visible) appendGeneratedChunk(flushed.visible);
      };

      // Read per tick so slider and reduced-motion changes apply immediately.
      // Values 1–99 are literal visible characters per second; 100 is instant.
      const reducedMotionMedia =
        typeof window.matchMedia === "function" ? window.matchMedia(REDUCED_MOTION_QUERY) : null;
      const getCharsPerSecond = () => {
        const speed = useUIStore.getState().streamingSpeed;
        return getStreamingCharsPerSecond(
          speed,
          reducedMotionMedia?.matches === true ||
            useUIStore.getState().reduceAmbientEffects ||
            useUIStore.getState().a11yReduceMotion,
        );
      };

      const TYPEWRITER_MAX_FRAME_MS = 120;
      let lastTypewriterPaintAt = 0;
      let typewriterRemainder = 0;
      const canInspectPageFocus = typeof document !== "undefined";
      let pageWasHiddenDuringStream = canInspectPageFocus && document.visibilityState !== "visible";

      const flushTypewriterBuffer = () => {
        thoughts.flush();
        cancelAnimationFrame(rafId);
        fullBuffer = normalizeLineBreakSpacing(fullBuffer + pendingText);
        pendingText = "";
        typingActive = false;
        typewriterRemainder = 0;
        lastTypewriterPaintAt = 0;
        roleplayTypewriterCharsPerSecond = null;
        if (
          streamingEnabled &&
          shouldDisplayRawStream &&
          fullBuffer &&
          useChatStore.getState().abortControllers.get(params.chatId) === abortController
        ) {
          setStreamBuffer(fullBuffer, params.chatId);
        }
        if (typewriterDone) {
          const done = typewriterDone;
          typewriterDone = null;
          done();
        }
      };

      const replaceGeneratedContentWithTypewriter = (content: string, options: { retype?: boolean } = {}) => {
        const nextContent = normalizeLineBreakSpacing(content);
        cancelAnimationFrame(rafId);
        typingActive = false;
        typewriterRemainder = 0;
        lastTypewriterPaintAt = 0;

        if (!streamingEnabled || !shouldDisplayRawStream) {
          fullBuffer = nextContent;
          pendingText = "";
          return;
        }

        const reconciled = reconcileTypewriterReplacement(fullBuffer, nextContent, options.retype === true);
        fullBuffer = reconciled.visibleText;
        pendingText = reconciled.pendingText;

        if (pendingText) {
          startTypewriter();
        } else {
          setStreamBuffer(fullBuffer, params.chatId);
          if (typewriterDone) {
            const done = typewriterDone;
            typewriterDone = null;
            done();
          }
        }
      };

      const startTypewriter = () => {
        // Nobody watches a Game reply's stream, so its text goes straight through and never holds the reveal.
        if (!shouldTypeOutLiveStream({ isGameGeneration })) {
          flushTypewriterBuffer();
          return;
        }
        if (typingActive) return;
        typingActive = true;
        const tick = (now = performance.now()) => {
          if (
            abortController.signal.aborted ||
            useChatStore.getState().abortControllers.get(params.chatId) !== abortController
          ) {
            flushTypewriterBuffer();
            return;
          }
          if (pendingText.length === 0) {
            typingActive = false;
            lastTypewriterPaintAt = 0;
            if (typewriterDone) {
              typewriterDone();
              typewriterDone = null;
            }
            return;
          }
          const selectedCharsPerSecond = getCharsPerSecond();
          if (
            !typewriterStarted &&
            selectedCharsPerSecond !== Infinity &&
            !sawDoneEvent &&
            now < typewriterBufferUntil
          ) {
            rafId = requestAnimationFrame(tick);
            return;
          }
          typewriterStarted = true;
          // Read per tick: a fallback connection can take over the reply.
          const typewriterPaintIntervalMs = getTypewriterPaintIntervalMs(
            navigator.userAgent,
            navigator.platform,
            navigator.maxTouchPoints,
            modelOnThisDevice,
          );
          if (
            lastTypewriterPaintAt > 0 &&
            typewriterPaintIntervalMs > 0 &&
            now - lastTypewriterPaintAt < typewriterPaintIntervalMs
          ) {
            rafId = requestAnimationFrame(tick);
            return;
          }
          if (!lastTypewriterPaintAt) lastTypewriterPaintAt = now;
          const elapsedMs = Math.min(TYPEWRITER_MAX_FRAME_MS, Math.max(0, now - lastTypewriterPaintAt));
          lastTypewriterPaintAt = now;

          const charsPerSecond = smoothRoleplayTypewriter
            ? getRoleplayTypewriterRevealCharsPerSecond({
                selectedCharsPerSecond,
                pendingCharacters: pendingText.length,
                previousCharsPerSecond: roleplayTypewriterCharsPerSecond,
                elapsedMs,
                streamComplete: sawDoneEvent,
              })
            : selectedCharsPerSecond;
          if (smoothRoleplayTypewriter) roleplayTypewriterCharsPerSecond = charsPerSecond;
          if (charsPerSecond === Infinity) {
            fullBuffer += pendingText;
            pendingText = "";
            setStreamBuffer(fullBuffer, params.chatId);
            rafId = requestAnimationFrame(tick);
            return;
          }

          const frameBudget = getTypewriterFrameBudget(
            charsPerSecond,
            elapsedMs,
            typewriterRemainder,
            typewriterPaintIntervalMs,
          );
          typewriterRemainder = frameBudget.accruedCharacters;
          const n = Math.min(Math.floor(typewriterRemainder), frameBudget.maxCharacters, pendingText.length);
          if (n < 1) {
            rafId = requestAnimationFrame(tick);
            return;
          }
          const reveal = takeTypewriterCharacters(pendingText, n);
          typewriterRemainder -= reveal.characterCount;
          pendingText = reveal.pendingText;
          fullBuffer += reveal.visibleText;
          setStreamBuffer(fullBuffer, params.chatId);
          rafId = requestAnimationFrame(tick);
        };
        rafId = requestAnimationFrame(tick);
      };
      const markPageHidden = () => {
        pageWasHiddenDuringStream = true;
      };
      const recordBackgroundedStream = () => {
        if (document.visibilityState === "visible") return;
        markPageHidden();
        // Browsers pause requestAnimationFrame in background tabs. Finish the
        // queued text immediately so post-processing cannot wait indefinitely.
        if (pendingText.length > 0 || typingActive) flushTypewriterBuffer();
      };
      if (canInspectPageFocus) {
        document.addEventListener("visibilitychange", recordBackgroundedStream);
        window.addEventListener("pagehide", markPageHidden);
      }
      // Stop must also release a local drain after the network stream finishes.
      abortController.signal.addEventListener("abort", flushTypewriterBuffer, { once: true });

      const waitForTypewriterDrain = async () => {
        if (
          abortController.signal.aborted ||
          useChatStore.getState().abortControllers.get(params.chatId) !== abortController
        ) {
          flushTypewriterBuffer();
          return;
        }
        if (!streamingEnabled || !shouldDisplayRawStream || (pendingText.length === 0 && !typingActive)) return;
        if (canInspectPageFocus && document.visibilityState !== "visible") {
          recordBackgroundedStream();
          return;
        }
        await new Promise<void>((resolve) => {
          if (pendingText.length === 0 && !typingActive) {
            resolve();
            return;
          }
          typewriterDone = resolve;
          startTypewriter();
        });
      };
      const canRefreshCurrentMessagesNow = () =>
        !streamingEnabled || !shouldDisplayRawStream || useChatStore.getState().streamingChatId !== params.chatId;
      const invalidateCurrentMessagesIfSafe = () => {
        if (!canRefreshCurrentMessagesNow()) return false;
        qc.invalidateQueries({ queryKey: chatKeys.messages(params.chatId) });
        return true;
      };
      const shownAdvancedMemoryJobs = new Set<string>();
      // A DM's delivery or an influence's "Passed to" record lands on this chat's reply after it was saved (#10825).
      let linkedChatRecordsChanged = false;

      // Safety net: guarantees the Mari work-status pill clears for this
      // chat on every termination path (done, error, abort, unexpected
      // throw). The assistant_commands_end SSE event is still the primary
      // clear; this just keeps state sane when the stream dies mid-window.
      const clearMariPhaseForThisChat = () => {
        setMariPhase(params.chatId, "idle");
        window.dispatchEvent(
          new CustomEvent("marinara:mari-phase", {
            detail: { chatId: params.chatId, phase: "idle" },
          }),
        );
      };

      // The server can finish or fail without this stream hearing about it (a proxy holding the socket open, a failure
      // after the last event). Keepalives hide that from the socket watchdog, so after a quiet spell ask the server
      // whether it is still working on the turn, and stop waiting when it is not. Only the stream is cancelled, through
      // its own controller, so the server-side run is never aborted from here.
      const streamController = new AbortController();
      const forwardStreamAbort = () => streamController.abort(abortController.signal.reason);
      if (abortController.signal.aborted) forwardStreamAbort();
      else abortController.signal.addEventListener("abort", forwardStreamAbort, { once: true });
      let lastStreamEventAt = Date.now();
      let streamStarted = false;
      let streamStalled = false;
      /** Why this turn left no reply, from the server when it failed out of this stream's sight (#11882). */
      let lostFailure: string | null = null;
      const noteLostFailure = ({ failure }: GenerationStatus) => {
        if (failure?.stopId === stopId) lostFailure = failure.message;
      };
      let stallCheckPending = false;
      const stallWatchdog = setInterval(() => {
        if (sawDoneEvent || replyErrorSeen || streamController.signal.aborted || stallCheckPending) return;
        const quietFor = streamStarted ? STREAM_STALL_CHECK_MS : STREAM_START_STALL_CHECK_MS;
        if (Date.now() - lastStreamEventAt < quietFor) return;
        stallCheckPending = true;
        // (an event that comes in while the question is on its way answers it)
        const sent = Date.now();
        api
          .get<GenerationStatus>(`/generate/status/${encodeURIComponent(params.chatId)}`, {
            signal: requestTimeoutSignal(15_000),
          })
          .then((status) => {
            if (sawDoneEvent || streamController.signal.aborted) return;
            if (status.active || lastStreamEventAt > sent) {
              lastStreamEventAt = Date.now();
              return;
            }
            noteLostFailure(status);
            streamStalled = true;
            streamController.abort();
          })
          .catch(() => {
            // Unreachable server: the socket watchdog and the next check decide.
          })
          .finally(() => {
            stallCheckPending = false;
          });
      }, STREAM_STALL_POLL_MS);
      // Sounds still being made for this stream's replies can come until it closes.
      const roleplaySoundStream = openRoleplaySoundStream();

      try {
        const {
          userStatus,
          userActivity,
          debugMode,
          trimIncompleteModelOutput,
          musicPlayerEnabled,
          musicPlayerSource,
        } = useUIStore.getState();
        const userTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";

        // Flush any pending game-state widget edits so the server sees them before committing
        const flushPatch = useGameStateStore.getState().flushPatch;
        if (flushPatch) await flushPatch();

        await waitForPendingChatMetadataSaves(params.chatId);
        const currentBackground = getActiveChatBackgroundForGeneration(params.chatId);

        for await (const event of api.streamEvents(
          "/generate",
          {
            ...params,
            submissionId,
            stopId,
            ...(currentBackground !== undefined ? { currentBackground } : {}),
            userStatus,
            userActivity,
            userTimeZone,
            debugMode,
            trimIncompleteModelOutput,
            continueAddsNewline,
            musicPlayerEnabled,
            musicPlayerSource,
            streaming: transportStreaming,
          },
          streamController.signal,
          // Backgrounded tabs can leave the stream socket half-open; treat a
          // resume as a disconnect so the passive-recovery path refetches the
          // reply the server finished while we were away instead of hanging.
          { disconnectOnResume: true },
        )) {
          lastStreamEventAt = Date.now();
          streamStarted = true;
          if (event.type !== "thinking" && event.type !== "token") thoughts.flush();
          if (event.type !== "packages_starting") heldForPackages = false;
          switch (event.type) {
            case "fallback_used": {
              // Another connection took this reply over (api-client shows the notice).
              const notice = readMainFallback(event.data);
              if (notice) {
                // It answers now, so a pause of the first connection no longer holds the reply back.
                if (isActiveChat()) useChatStore.getState().setGenerationPhase(null);
                // Without `failed` the first connection cannot answer at all, so every later turn asks this one.
                if (!notice.failed) firstConnectionId = notice.connectionId;
                followModel(notice.connectionId);
              }
              break;
            }

            case "advanced_memory_status": {
              const data = event.data as { chatId?: string; job?: AdvancedMemoryJob } | undefined;
              if (data?.chatId !== params.chatId || !data.job) break;
              const job = data.job;
              if (isActiveChat()) notifyAdvancedMemoryFailure(params.chatId, job);
              qc.setQueryData<AdvancedMemoryStatus>(advancedMemoryKeys.status(params.chatId), (current) =>
                current ? { ...current, job } : current,
              );
              void qc.invalidateQueries({ queryKey: advancedMemoryKeys.status(params.chatId) });
              const jobId = job.id ?? params.chatId;
              if (
                job.blocking !== false &&
                ["needs_confirmation", "error"].includes(job.status) &&
                !shownAdvancedMemoryJobs.has(jobId)
              ) {
                shownAdvancedMemoryJobs.add(jobId);
                useUIStore.getState().setChatSettingsSectionExpanded("roleplay-memory-recall", true);
                window.dispatchEvent(
                  new CustomEvent(ADVANCED_MEMORY_SETTINGS_EVENT, { detail: { chatId: params.chatId } }),
                );
              }
              break;
            }
            case "advanced_memory_receipt": {
              const data = event.data as { chatId?: string; receipt?: AdvancedMemoryReceipt } | undefined;
              if (data?.chatId !== params.chatId || !data.receipt) break;
              qc.setQueryData<AdvancedMemoryStatus>(advancedMemoryKeys.status(params.chatId), (current) =>
                current ? { ...current, latestReceipt: data.receipt } : current,
              );
              void qc.invalidateQueries({ queryKey: advancedMemoryKeys.status(params.chatId) });
              void qc.invalidateQueries({ queryKey: chatKeys.detail(params.chatId) });
              break;
            }
            case "spatial_transition_committed": {
              const transitionData = event.data as
                | {
                    chatId?: string;
                    commandId?: string;
                    currentLocationId?: string;
                    definitionRevision?: number;
                    travel?: ResolvedSpatialTravel;
                  }
                | undefined;
              if (transitionData?.chatId === params.chatId && transitionData.commandId) {
                spatialTransitionCommitted = true;
                committedSpatialTravel = transitionData.travel;
                spatialCapabilityRefreshDispatched = true;
                const stepwiseRouteRemainsQueued = shouldKeepPendingSpatialTransition(transitionData.travel);
                if (!stepwiseRouteRemainsQueued) {
                  useChatStore.getState().clearPendingSpatialTransition(params.chatId, transitionData.commandId);
                }
                dispatchSpatialCapabilityEvent(getGameExperiencePackageId(qc, params.chatId), {
                  type: event.type,
                  chatId: params.chatId,
                  data: event.data,
                });
                void qc.invalidateQueries({ queryKey: spatialContextKeys.detail(params.chatId) });
                void qc.invalidateQueries({ queryKey: chatKeys.detail(params.chatId) });
              }
              break;
            }

            case "spatial_transition_rejected": {
              const transitionData = event.data as
                { chatId?: string; commandId?: string; code?: string; message?: string } | undefined;
              if (transitionData?.chatId === params.chatId && transitionData.commandId) {
                spatialCapabilityRefreshDispatched = true;
                const pending = useChatStore.getState().pendingSpatialTransitions.get(params.chatId);
                if (pending?.transition.commandId === transitionData.commandId) {
                  useChatStore.getState().setPendingSpatialTransitionStatus(params.chatId, "needs_review");
                }
                dispatchSpatialCapabilityEvent(getGameExperiencePackageId(qc, params.chatId), {
                  type: event.type,
                  chatId: params.chatId,
                  data: event.data,
                });
                void qc.invalidateQueries({ queryKey: spatialContextKeys.detail(params.chatId) });
              }
              break;
            }

            case "token": {
              const isFirstToken = !receivedContent;
              receivedContent = true;
              // Always clear per-chat indicators so switching back shows nothing
              useChatStore.getState().setPerChatTyping(params.chatId, null);
              useChatStore.getState().setPerChatDelayed(params.chatId, null);
              if (isActiveChat()) {
                setTypingCharacterName(null); // Clear typing indicator once response starts
                setDelayedCharacterInfo(null); // Clear delayed indicator too
                useChatStore.getState().setGenerationPhase(null); // Clear phase indicator
              }
              // Fire the "Mari is thinking…" pill on the first token — that's
              // the same moment "X is typing…" clears, so the two indicators
              // never overlap. Also seed the per-chat phase in the store so
              // the indicator can restore the pill on chat-switch-back.
              if (isFirstToken) {
                setMariPhase(params.chatId, "thinking");
                window.dispatchEvent(
                  new CustomEvent("marinara:mari-phase", {
                    detail: { chatId: params.chatId, phase: "thinking" },
                  }),
                );
              }

              let chunk = event.data as string;

              // Think-tag streaming filter
              if (streamingEnabled) {
                const filtered = thinkingStreamFilter.push(chunk);
                if (filtered.thinking) thoughts.push(filtered.thinking);
                chunk = filtered.visible;
              }

              if (!chunk) break;

              appendGeneratedChunk(chunk);
              break;
            }

            case "agent_start": {
              setProcessingRun(agentProcessingRunId, true, params.chatId);
              break;
            }

            case "agent_progress": {
              useAgentStore
                .getState()
                .updateTaskProgress(params.chatId, agentProcessingRunId, event.data as AgentTaskProgress);
              break;
            }

            case "lorebook_image_notice": {
              const code = (event.data as { code?: string } | null)?.code;
              if (isActiveChat() && (code === "unsupported" || code === "unavailable" || code === "limited")) {
                toast.warning(
                  translate(
                    code === "unsupported"
                      ? "ui.lorebooks.expandeddrawer.imagesUnsupportedModelNotice"
                      : code === "limited"
                        ? "ui.lorebooks.expandeddrawer.imagesLimitNotice"
                        : "ui.lorebooks.expandeddrawer.imagesUnavailableNotice",
                  ),
                );
              }
              break;
            }

            case "agent_warning": {
              showAgentWarning(event.data, params.chatId);
              break;
            }

            case "agent_injection_review": {
              window.dispatchEvent(
                new CustomEvent("marinara:agent-injection-review", {
                  detail: event.data,
                }),
              );
              break;
            }

            case "game_outcome_narration_failed": {
              if (isActiveChat()) toast.warning(translate("ui.game.gamenarration.outcomeNarrationFailed"));
              break;
            }

            // A turn whose state changes were kept with no reply to show them on, and no story told.
            case "game_broken_turn": {
              // Its turn is a hidden anchor whose state changes stand, and Regenerate would reach the reply before it,
              // so the notice only says what went wrong.
              const kind = (event.data as { kind?: string } | undefined)?.kind;
              const key = kind === "refusal" ? "Refusal" : kind === "cut" ? "Cut" : "Wordless";
              if (isActiveChat()) toast.warning(translate(`ui.game.gamenarration.brokenTurn${key}Room`));
              break;
            }

            // One-request dice: the turn notice. A clean turn says nothing. Only a roll the
            // engine had to decline is worth interrupting the player for, and the same notice
            // is saved on the message so the session log keeps it after the toast is gone.
            case "game_dice_turn_notice": {
              const notice = (event.data ?? {}) as {
                unreadablePlaceholders?: number;
                branchFailures?: number;
                passFailed?: boolean;
              };
              const declined =
                (notice.unreadablePlaceholders ?? 0) > 0 ||
                (notice.branchFailures ?? 0) > 0 ||
                notice.passFailed === true;
              if (declined && isActiveChat()) toast.warning(translate("game.dice.turnNotice.failedToast"));
              break;
            }

            case "packages_starting": {
              const { packages } = event.data as { packages: { id: string; name: string }[] };
              heldForPackages = true;
              if (!isActiveChat()) break;
              useChatStore
                .getState()
                .setGenerationPhase(
                  packages.length ? { reason: "packages", names: packages.map(({ name }) => name) } : null,
                );
              break;
            }

            case "progress": {
              if (!isActiveChat()) break;
              const progress = event.data as Partial<RatePause> & { phase?: string; delayMs?: number };
              const phase = progress?.phase;
              if (phase === "rate_limited" || phase === "throttled") {
                useChatStore.getState().setGenerationPhase({
                  reason: phase,
                  attempt: progress.attempt ?? 0,
                  maxAttempts: progress.maxAttempts ?? 0,
                  resumesAt: Date.now() + (progress.delayMs ?? 0),
                });
                break;
              }
              const labels: Record<string, string> = {
                embedding: translate("generation.phase.context"),
                assembling: translate("generation.phase.prompt"),
                lorebooks: translate("generation.phase.lorebooks"),
                memory_recall: translate("generation.phase.memories"),
                agents: translate("generation.phase.agents"),
                knowledge_retrieval: translate("generation.phase.knowledge"),
                generating: translate("generation.phase.generating"),
              };
              const label = phase ? (labels[phase] ?? null) : null;
              if (label) {
                useChatStore.getState().setGenerationPhase(label);
              }
              break;
            }

            case "agent_result": {
              const result = event.data as AgentResultEventPayload;
              if (result.chatId && result.chatId !== params.chatId) break;
              if (result.generationId) {
                if (agentEventGenerationId && agentEventGenerationId !== result.generationId) break;
                agentEventGenerationId ??= result.generationId;
              }
              const ownsVisibleSwipe = agentResultOwnsVisibleSwipe(result);
              if (!ownsVisibleSwipe) {
                console.debug(
                  `[Agent] Skipped ${result.agentName} (${result.agentType}): reply ${result.messageId} swipe ${result.swipeIndex} is not on screen`,
                );
              }

              if (debugMode) {
                if (result.success) {
                  console.warn(
                    `[Agent] ✓ ${result.agentName} (${result.agentType}) — ${(result.durationMs / 1000).toFixed(1)}s`,
                    result.data,
                  );
                } else {
                  console.warn(
                    `[Agent] ✗ ${result.agentName} (${result.agentType}) — ${result.error ?? "unknown error"}`,
                    result.data,
                  );
                }
              }

              if (result.success) {
                qc.invalidateQueries({ queryKey: agentKeys.customRuns(params.chatId) });
                if (result.resultType === "sprite_change") {
                  spriteChangeReceived = true;
                  invalidateCurrentMessagesIfSafe();
                }
                if (result.resultType === "spotify_control") {
                  qc.invalidateQueries({ queryKey: spotifyKeys.player });
                }
              }

              const writeApproval = result.success
                ? readAgentWriteApprovalProposal(
                    result.data,
                    {
                      chatId: params.chatId,
                      agentType: result.agentType,
                      agentName: result.agentName,
                    },
                    result.resultType,
                  )
                : null;
              if (writeApproval && isActiveChat() && ownsVisibleSwipe) {
                enqueuePendingAgentWriteApproval(createPendingAgentWriteApproval(writeApproval));
                useUIStore.getState().openModal("agent-write-approval");
              }

              // Only update agent/game/UI stores for the active chat so a
              // background generation doesn't corrupt what the user sees.
              if (!isActiveChat() || !ownsVisibleSwipe) break;

              // Store the result
              addResult(
                result.agentType,
                {
                  agentId: result.agentType,
                  agentType: result.agentType,
                  type: result.resultType as any,
                  data: result.data,
                  tokensUsed: result.tokensUsed ?? 0,
                  durationMs: result.durationMs,
                  success: result.success,
                  error: result.error,
                  messageId: result.messageId ?? null,
                },
                { chatId: params.chatId, agentName: result.agentName },
              );

              const bubble = result.success ? formatAgentBubble(result.agentType, result.agentName, result.data) : null;
              if (bubble) {
                addThoughtBubble(result.agentType, result.agentName, bubble);
              }

              // Apply successful informational agent data to dedicated stores.
              if (result.success && result.data) {
                // Push echo-chamber reactions to the dedicated echo store
                if (result.agentType === "echo-chamber") {
                  const d = result.data as Record<string, unknown>;
                  enqueueEchoMessages(d.reactions);
                }

                if (result.agentType === "cyoa") {
                  const d = result.data as Record<string, unknown>;
                  const choices = (d.choices as Array<{ label: string; text: string }>) ?? [];
                  if (choices.length > 0) {
                    setCyoaChoices(choices, params.chatId);
                  }
                }

                // Drive the embedded YouTube player from the agent's intent.
                if (result.resultType === "youtube_control") {
                  const d = result.data as Record<string, unknown>;
                  const action = d.action as string;
                  if (typeof d.volume === "number" && Number.isFinite(d.volume)) {
                    setYoutubeVolume(Math.max(0, Math.min(100, d.volume)));
                  }
                  if (action === "play" && typeof d.searchQuery === "string" && d.searchQuery.trim()) {
                    setYoutubePlay({ searchQuery: d.searchQuery.trim(), mood: (d.mood as string) ?? "" });
                  }
                }

                // Drive the player this request went out with: a package's registered source takes the same control
                // payload as the Custom local player. A result for a player the user has left since is dropped.
                if (result.resultType === "local_music_control") {
                  const d = result.data as Record<string, unknown>;
                  deliverMusicDjControl(musicPlayerSource, useUIStore.getState().musicPlayerSource, d, () => {
                    const action = d.action as string;
                    if (typeof d.volume === "number" && Number.isFinite(d.volume)) {
                      setLocalMusicVolume(Math.max(0, Math.min(100, d.volume)));
                    }
                    const path = typeof d.path === "string" ? d.path.trim() : "";
                    if (action === "play" && path) {
                      const trackName = typeof d.trackName === "string" ? d.trackName.trim() : "";
                      const fallbackTitle =
                        path
                          .split("/")
                          .pop()
                          ?.replace(/\.[^.]+$/, "")
                          .replace(/[-_]+/g, " ") || translate("generation.music.localTrack");
                      setLocalMusicPlay({
                        path,
                        title: trackName || fallbackTitle,
                        mood: (d.mood as string) ?? "",
                      });
                    }
                  });
                }
              }

              // Character card updates are never applied automatically — enqueue
              // them for the user-approval modal. (Card Evolution Auditor.)
              if (result.success && result.resultType === "character_card_update") {
                buildPendingCardUpdates(qc, params.chatId, result.agentType, result.agentName, result.data)
                  .then((pendingEntries) => {
                    if (pendingEntries.length > 0) {
                      for (const pending of pendingEntries) {
                        enqueuePendingCardUpdate(pending);
                      }
                      if (isActiveChat() && agentResultOwnsVisibleSwipe(result)) {
                        useUIStore.getState().openModal("character-card-update");
                      }
                    }
                  })
                  .catch((err) => console.warn("[Agent] Failed to build card update entry:", err));
              }

              // Apply background change — validate the resolved background URL before applying
              if (result.success && result.resultType === "background_change" && result.data) {
                const bg = result.data as { chosen?: string | null; generated?: boolean };
                if (bg.chosen) {
                  applyAgentBackgroundChoice(bg.chosen);
                  // A pinned place saves its "why" note without a metadata_patch event.
                  void qc.invalidateQueries({ queryKey: chatKeys.detail(params.chatId) });
                }
                if (bg.generated) {
                  qc.invalidateQueries({ queryKey: backgroundKeys.all });
                }
              }

              if (result.success && result.resultType === "frontend_theme_update" && result.data) {
                applyAgentFrontendStyle(params.chatId, result.data);
              }

              // Apply quest updates directly so the widget updates immediately
              if (result.success && result.agentType === "quest" && result.data) {
                const qd = result.data as Record<string, unknown>;
                const updates = Array.isArray(qd.updates) ? qd.updates : [];
                if (debugMode) {
                  console.warn(`[Agent] Quest data:`, qd);
                  console.warn(`[Agent] Quest updates: ${updates.length} update(s)`, updates);
                }
                if (updates.length > 0) {
                  const cur = useGameStateStore.getState().current;
                  if (debugMode) console.warn(`[Agent] Quest merge — current gameState:`, cur);
                  const existing = cur?.playerStats ?? {
                    stats: [],
                    attributes: null,
                    skills: {},
                    inventory: [],
                    activeQuests: [],
                    status: "",
                  };
                  const questMerge = applyQuestUpdatesToPlayerStats(existing, updates);
                  const quests = questMerge.quests;
                  if (debugMode) console.warn(`[Agent] Quest merge result — activeQuests:`, quests);
                  applyGameStatePatchToStore(params.chatId, { playerStats: questMerge.playerStats });
                } else if (debugMode) {
                  console.warn(`[Agent] Quest agent returned success but 0 updates — data shape:`, Object.keys(qd));
                }
              }
              break;
            }

            case "agent_debug": {
              if (!debugMode) break;
              const agentCall = event.data as AgentCallDebugEvent;
              addDebugEntry({ phase: "agent_call", agentCall });
              useAgentStore.getState().addAgentThinking(params.chatId, agentProcessingRunId, agentCall, thinkingClears);
              break;
            }

            case "tool_call": {
              if (!debugMode) break;
              const data = event.data as { name?: unknown; arguments?: unknown; allowed?: unknown };
              addDebugEntry({
                phase: "tool_call",
                toolCall: {
                  name: typeof data.name === "string" ? data.name : "unknown_tool",
                  arguments: formatToolDebugPayload(data.arguments),
                  allowed: data.allowed !== false,
                },
              });
              break;
            }

            case "tool_result": {
              const data = event.data as {
                name?: unknown;
                result?: unknown;
                success?: unknown;
                diceRollResult?: unknown;
                mode?: string;
              };
              if (data.success === false && isActiveChat()) {
                let reason = "";
                try {
                  const result = typeof data.result === "string" ? JSON.parse(data.result) : data.result;
                  if (result && typeof result.error === "string") reason = result.error.trim().slice(0, 250);
                } catch {
                  /* Keep malformed/raw tool output in debug only. */
                }
                const tool =
                  typeof data.name === "string" ? data.name.slice(0, 80) : translate("generation.tools.unknown");
                showError(
                  translate("generation.tools.failed", {
                    tool,
                    reason: reason || translate("generation.tools.noResult"),
                  }),
                  {
                    id: `tool-failure-${params.chatId}-${tool}`,
                  },
                );
              }
              // A dice roll the GM asked for is something the player is meant to see, so it
              // escapes the debug-only gate and drives the same card /roll shows.
              if (isDiceRollResult(data.diceRollResult) && isActiveChat()) {
                // Roleplay keeps the result inside its collapsed command notice.
                if (data.mode !== "roleplay") useGameModeStore.getState().setDiceRollResult(data.diceRollResult);
              }
              if (!debugMode) break;
              addDebugEntry({
                phase: "tool_result",
                toolResult: {
                  name: typeof data.name === "string" ? data.name : "unknown_tool",
                  result: formatToolDebugPayload(data.result),
                  success: data.success === true,
                },
              });
              break;
            }

            case "thinking": {
              const chunk = event.data as string;
              if (!chunk) break;
              const isFirstThinking = !receivedThinking;
              receivedThinking = true;
              thoughts.push(chunk);
              if (isFirstThinking && isActiveChat()) {
                setTypingCharacterName(null);
                setDelayedCharacterInfo(null);
                useChatStore.getState().setGenerationPhase(null);
                setMariPhase(params.chatId, "thinking");
                window.dispatchEvent(
                  new CustomEvent("marinara:mari-phase", {
                    detail: { chatId: params.chatId, phase: "thinking" },
                  }),
                );
              }
              break;
            }

            case "group_turn": {
              const turn = event.data as { characterId: string; characterName: string; index: number };
              sawGroupTurn = true;
              // Each turn asks the first connection again, also after a fallback answered the last one.
              followModel(firstConnectionId);
              leadingSpeakerPrefixFilter.addLabels([turn.characterName]);
              // Each character in a group turn saves its own message, so the
              // previous `message_saved` must not leave the status reading
              // "preparing" while the next character is still narrating. Guarded
              // by stream ownership for the same reason the set is: a queued
              // event from a superseded stream must not touch its replacement.
              if (isGameGeneration && useChatStore.getState().abortControllers.get(params.chatId) === abortController) {
                useChatStore.getState().setNarrationSaved(params.chatId, false);
              }

              // If this isn't the first character, flush the previous one's content
              if (turn.index > 0) {
                flushLeadingSpeakerPrefix();
                // Drain typewriter for the previous character (only if streaming)
                await waitForTypewriterDrain();
                const previousGroupMessage = currentGroupTurnSavedMessage;

                // Pick up the just-saved message from the previous character
                await refreshMessagesAuthoritatively(qc, params.chatId, persistedMessages.values());
                // Increment unread if user navigated away during group generation
                if (previousGroupMessage && shouldNotifyReply(params.chatId)) {
                  useChatStore.getState().incrementUnread(params.chatId);
                  const identity = resolveCachedCharacterIdentity(
                    qc,
                    previousGroupMessage?.characterId ?? null,
                    (previousGroupMessage as (Message & { characterName?: string | null }) | null)?.characterName ??
                      null,
                  );
                  useChatStore
                    .getState()
                    .addNotification(
                      params.chatId,
                      identity.name ?? translate("omnibar.categories.character"),
                      identity.avatarUrl,
                      identity.avatarCrop,
                    );
                  const chatList = qc.getQueryData<Chat[]>(chatKeys.list());
                  const thisChat = chatList?.find((c) => c.id === params.chatId);
                  const isRpMode = thisChat?.mode === "roleplay";
                  const soundOn = isRpMode
                    ? useUIStore.getState().rpNotificationSound
                    : useUIStore.getState().convoNotificationSound;
                  notifyWhenReady(() =>
                    playConfiguredNotificationPing(
                      soundOn && !messageHasPendingPostProcessing(previousGroupMessage),
                      useUIStore.getState().notificationSoundsOnlyWhenUnfocused,
                    ),
                  );
                }
                // Reset the stream buffer for the new character
                fullBuffer = "";
                pendingText = "";
                typewriterStarted = false;
                typewriterBufferUntil = 0;
                roleplayTypewriterCharsPerSecond = null;
                leadingSpeakerPrefixFilter.reset();
                thinkingStreamFilter.reset();
                setStreamBuffer("", params.chatId);
                clearThinkingBuffer(params.chatId);
                // Reveal the previous member's durable row only after its live
                // presentation buffers are fully cleared.
                setStreamedMessageId(params.chatId, null);
              } else {
                setStreamedMessageId(params.chatId, null);
              }
              currentGroupTurnSavedMessage = null;

              if (isActiveChat()) setStreamingCharacterId(turn.characterId);
              break;
            }

            case "response_queue": {
              const data = event.data as { characterIds?: unknown; characters?: Array<{ id?: unknown }> };
              const rawIds = Array.isArray(data.characterIds)
                ? data.characterIds
                : Array.isArray(data.characters)
                  ? data.characters.map((character) => character.id)
                  : [];
              const characterIds = rawIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
              setResponseQueue(params.chatId, characterIds);
              break;
            }

            case "response_queue_failed": {
              clearResponseQueue(params.chatId);
              if (isActiveChat()) toast.warning(translate("generation.responseQueueFailed"));
              break;
            }

            case "game_state":
            case "game_state_patch": {
              const patch = event.data as Record<string, unknown>;
              if (debugMode) console.warn(`[Generate] ${event.type} received:`, patch);
              if (!isActiveChat()) break;
              discardPendingGameStatePatch(params.chatId);
              applyGameStatePatchToStore(params.chatId, patch, gameStatePatchAnchor);
              break;
            }

            case "turn_game_state_patch": {
              const turnGameType = (event.data as { gameType?: string } | null)?.gameType;
              if (turnGameType) {
                dispatchCapabilityClientEvent({
                  packageId: turnGameType,
                  type: event.type,
                  chatId: params.chatId,
                  data: event.data,
                });
              }
              break;
            }

            case "game_map_update": {
              const map = event.data as GameMap | null;
              if (map) applyGameMapUpdate(qc, params.chatId, map);
              break;
            }

            case "wardrobe_changed": {
              // The chat's Wardrobe pick moved: reload it (also when another chat is open) so the sprites follow.
              void qc.invalidateQueries({ queryKey: chatKeys.detail(params.chatId) });
              if (isActiveChat()) showWardrobeChanges(event.data);
              break;
            }

            case "chat_summary": {
              // Refresh the chat detail so the summary popover picks up the new value
              qc.invalidateQueries({ queryKey: chatKeys.detail(params.chatId) });
              qc.invalidateQueries({ queryKey: lorebookKeys.activeSummaries(params.chatId) });
              // When the server auto-hid summarized messages (opt-in token compression),
              // refresh the message list so their hidden state shows in the UI.
              const summaryData = event.data as { hiddenMessageIds?: unknown };
              if (Array.isArray(summaryData.hiddenMessageIds) && summaryData.hiddenMessageIds.length > 0) {
                invalidateCurrentMessagesIfSafe();
              }
              break;
            }

            case "agent_write_proposal": {
              const proposal = readAgentWriteApprovalProposal(event.data, { chatId: params.chatId });
              if (proposal) {
                enqueuePendingAgentWriteApproval(createPendingAgentWriteApproval(proposal));
                if (isActiveChat()) useUIStore.getState().openModal("agent-write-approval");
              }
              break;
            }

            case "metadata_patch": {
              qc.invalidateQueries({ queryKey: chatKeys.detail(params.chatId) });
              qc.invalidateQueries({ queryKey: lorebookKeys.active(params.chatId) });
              break;
            }

            case "gm_verb": {
              // A package-declared GM event verb (#5798). Addressed by an explicit packageId on the
              // envelope rather than by a convention field inside the payload, so nothing has to
              // agree about where the address lives. Transient by design: one synchronous dispatch,
              // no queue and no replay, so a package not yet mounted simply misses it.
              const verbEvent = event.data as { packageId?: string } | null;
              if (verbEvent?.packageId) {
                dispatchCapabilityClientEvent({
                  packageId: verbEvent.packageId,
                  type: event.type,
                  chatId: params.chatId,
                  data: event.data,
                });
              }
              break;
            }

            case "text_rewrite": {
              // A post-processing editor replaced the message — update displayed text.
              const rw = event.data as {
                messageId?: string;
                editedText?: string;
                changes?: Array<{ description: string }>;
                rewriteApplied?: boolean;
                originalText?: string;
                agentType?: string;
              };
              if (rw.editedText) {
                const rewrittenText = normalizeLineBreakSpacing(rw.editedText);
                const builtInRewriteApplied =
                  rw.rewriteApplied === true &&
                  (rw.agentType === "prose-guardian" || rw.agentType === "continuity" || rw.agentType === "html") &&
                  typeof rw.originalText === "string";
                const rewriteOriginalText = builtInRewriteApplied ? (rw.originalText ?? null) : null;
                // An earlier part of a split reply (#7481) is already in the chat, so its rewrite updates that row.
                const splitPart =
                  rw.messageId && isSplitPart(rw.messageId) ? persistedMessages.get(rw.messageId) : undefined;
                if (splitPart) {
                  const rewrittenPart = applyMessageTextRewrite(splitPart, rewrittenText, rewriteOriginalText);
                  persistedMessages.set(rewrittenPart.id, rewrittenPart);
                  await qc.cancelQueries({ queryKey: chatKeys.messages(params.chatId), exact: true });
                  upsertPersistedMessages(qc, params.chatId, [rewrittenPart]);
                  break;
                }
                // Post-processing rewrites the complete stored message, including its original text.
                const continuation = useChatStore.getState().continuationStreams.get(params.chatId);
                if (continuation) {
                  useChatStore.getState().setContinuationStream(params.chatId, { ...continuation, content: "" });
                }
                leadingSpeakerPrefixFilter.discard();
                // Conversation shows the saved row while editors run. Advance that exact revision before
                // autoplay checks the finished reply, leaving a manual edit, swipe or deletion alone.
                const prior = rw.messageId ? persistedMessages.get(rw.messageId) : undefined;
                if (
                  chatModeForGeneration === "conversation" &&
                  prior?.role === "assistant" &&
                  useChatStore.getState().abortControllers.get(params.chatId) === abortController
                ) {
                  await qc.cancelQueries({ queryKey: chatKeys.messages(params.chatId), exact: true });
                  if (useChatStore.getState().abortControllers.get(params.chatId) !== abortController) break;
                  const rewrite = (row: Message) => applyMessageTextRewrite(row, rewrittenText, rewriteOriginalText);
                  if (params.continueMessageId === prior.id)
                    forgetUnchangedMessageContentEdit(params.chatId, prior, prior.content);
                  persistedMessages.set(prior.id, rewrite(prior));
                  qc.setQueryData<InfiniteData<Message[]>>(chatKeys.messages(params.chatId), (old) =>
                    replaceCachedMessage(old, prior.id, (row) =>
                      row.content === prior.content && (row.activeSwipeIndex ?? 0) === (prior.activeSwipeIndex ?? 0)
                        ? rewrite(row)
                        : row,
                    ),
                  );
                }
                if (holdingTextRewrite && heldTextRewriteMessage) {
                  thinkingStreamFilter.reset();
                  const textRewriteUsesLiveStream = streamingEnabled && shouldDisplayRawStream;
                  if (textRewriteUsesLiveStream) {
                    replaceGeneratedContentWithTypewriter(rewrittenText, { retype: rw.rewriteApplied === true });
                    await waitForTypewriterDrain();
                  } else {
                    fullBuffer = rewrittenText;
                    pendingText = "";
                    setStreamBuffer(fullBuffer, params.chatId);
                  }
                  const updatedMessage = applyMessageTextRewrite(
                    heldTextRewriteMessage,
                    rewrittenText,
                    rewriteOriginalText,
                  );
                  rememberContinuedMessageContent(updatedMessage);
                  persistedMessages.set(updatedMessage.id, updatedMessage);
                  if (currentGroupTurnSavedMessage?.id === updatedMessage.id) {
                    currentGroupTurnSavedMessage = updatedMessage;
                  }
                  // Keep the final rewritten text as the live stream until the
                  // full generation lifecycle finishes. The durable row is
                  // primed during final cleanup so there is no full-text flash.
                  holdingTextRewrite = false;
                  heldTextRewriteMessage = null;
                  break;
                }

                if (streamingEnabled && (pendingText.length > 0 || typingActive)) {
                  cancelAnimationFrame(rafId);
                  pendingText = "";
                  typingActive = false;
                }
                fullBuffer = rewrittenText;
                if (streamingEnabled && shouldDisplayRawStream) setStreamBuffer(fullBuffer, params.chatId);
              }
              break;
            }

            case "content_replace": {
              // Server stripped character commands — replace the displayed content
              leadingSpeakerPrefixFilter.discard();
              thinkingStreamFilter.reset();
              const cleanContent = event.data as string;
              replaceGeneratedContentWithTypewriter(cleanContent);
              break;
            }

            case "reply_trimmed": {
              // "Trim incomplete sentences" shortened the reply; the content_replace that follows shows it (#8643).
              if (!params.autonomous) {
                toast.info(translate("chat.reply.trimmedIncompleteEnding"), { id: "reply-trimmed-incomplete-ending" });
              }
              break;
            }

            case "reply_interrupted": {
              // The provider dropped the stream partway; the server keeps and saves what arrived.
              if (!isActiveChat() || params.autonomous) break;
              const reason = typeof event.data === "string" && event.data ? event.data : "";
              toast.warning(
                translate(reason ? "chat.reply.interruptedWithReason" : "chat.reply.interrupted", { reason }),
                { id: "reply-interrupted", duration: 10000 },
              );
              break;
            }

            case "generation_discarded": {
              const discarded = event.data as { characterId?: unknown } | null;
              const discardedCharacterId =
                discarded && typeof discarded.characterId === "string" ? discarded.characterId : null;
              if (discardedCharacterId) {
                completeQueuedResponse(params.chatId, discardedCharacterId);
              }
              currentGroupTurnSavedMessage = null;
              receivedContent = latestAssistantMessage(persistedMessages.values()) !== null;
              replaceGeneratedContentWithTypewriter("");
              if (!params.autonomous) {
                toast.info(translate("generation.repeatedMessage"));
              }
              break;
            }

            case "roleplay_interrupted_message": {
              const { message, previousContent } = event.data as { message: Message; previousContent: string };
              if (
                message.chatId !== params.chatId ||
                typeof message.id !== "string" ||
                typeof previousContent !== "string"
              )
                break;
              await qc.cancelQueries({ queryKey: chatKeys.messages(params.chatId), exact: true });
              forgetUnchangedMessageContentEdit(params.chatId, message, previousContent);
              if (persistedMessages.has(message.id)) persistedMessages.set(message.id, message);
              upsertPersistedMessages(qc, params.chatId, [message]);
              break;
            }

            case "message_saved": {
              flushLeadingSpeakerPrefix();
              const savedMessage = event.data as Message;
              if (params.userMessage?.trim()) notifyTTSUserMessageReady(params.chatId, savedMessage);
              // An earlier part of a reply split at a scene break (#7481). It joins the chat above the live
              // reply, which goes on with the rest and keeps the stream, so nothing shows twice.
              const remainingContent = typeof event.remainingContent === "string" ? event.remainingContent : null;
              if (remainingContent !== null) {
                await waitForTypewriterDrain();
                pendingSplitPartIds.push(savedMessage.id);
              } else if (savedMessage.role === "assistant") {
                if (pendingSplitPartIds.length) splitPartIdsBefore.set(savedMessage.id, pendingSplitPartIds);
                pendingSplitPartIds = [];
                completeQueuedResponse(params.chatId, savedMessage.characterId);
                currentGroupTurnSavedMessage = savedMessage;
                if (
                  isGameGeneration &&
                  useChatStore.getState().abortControllers.get(params.chatId) === abortController
                ) {
                  // The narration text is durable now. The request stays open for
                  // post-processing, the refresh, and scene analysis, so this is
                  // the point where the Game Master has stopped writing.
                  //
                  // Ownership-checked: a queued event from a superseded stream
                  // would otherwise mark the generation that replaced it as done.
                  useChatStore.getState().setNarrationSaved(params.chatId, true);
                }
              }
              await qc.cancelQueries({ queryKey: chatKeys.messages(params.chatId), exact: true });
              persistedMessages.set(savedMessage.id, savedMessage);
              roleplaySoundStream.saved(savedMessage.id);
              if (remainingContent !== null) {
                // The part keeps the reasoning, so the live reply stops showing it. The cache update below
                // lands in the same tick, so the part and the shortened live reply appear together.
                clearThinkingBuffer(params.chatId);
                leadingSpeakerPrefixFilter.discard();
                thinkingStreamFilter.reset();
                replaceGeneratedContentWithTypewriter(remainingContent);
              } else if (savedMessage.role === "assistant" && keepStreamLiveThroughPostProcessing) {
                setStreamedMessageId(params.chatId, savedMessage.id);
              }
              gameStatePatchAnchor = {
                messageId: savedMessage.id,
                swipeIndex:
                  typeof savedMessage.activeSwipeIndex === "number" && Number.isInteger(savedMessage.activeSwipeIndex)
                    ? savedMessage.activeSwipeIndex
                    : 0,
              };
              const savedExtra = parseMessageExtraRecord(savedMessage.extra);
              const pendingPostProcessing = savedExtra.postProcessingPending;
              const pendingPostProcessingAgentType =
                pendingPostProcessing &&
                typeof pendingPostProcessing === "object" &&
                !Array.isArray(pendingPostProcessing)
                  ? (pendingPostProcessing as { agentType?: unknown }).agentType
                  : null;
              // A held earlier part keeps its own row with the placeholder; only the live reply is held.
              if (
                remainingContent === null &&
                savedMessage.role === "assistant" &&
                pendingPostProcessing &&
                typeof pendingPostProcessing === "object" &&
                !Array.isArray(pendingPostProcessing) &&
                (pendingPostProcessingAgentType === "prose-guardian" ||
                  pendingPostProcessingAgentType === "continuity" ||
                  pendingPostProcessingAgentType === "html" ||
                  pendingPostProcessingAgentType === "text-rewrite")
              ) {
                const heldExtra = { ...savedExtra };
                flushThinkingStreamFilter();
                flushLeadingSpeakerPrefix();
                thinkingStreamFilter.reset();
                const generatedText = normalizeLineBreakSpacing(fullBuffer + pendingText);
                const heldMessage = {
                  ...savedMessage,
                  content: params.continueMessageId ? savedMessage.content : generatedText || savedMessage.content,
                  extra: heldExtra as unknown as Message["extra"],
                };
                holdingTextRewrite = true;
                heldTextRewriteMessage = heldMessage;
                receivedContent = true;
                persistedMessages.set(heldMessage.id, heldMessage);
                if (!isGameGeneration && (!streamingEnabled || !shouldDisplayRawStream)) {
                  upsertPersistedMessages(qc, params.chatId, [heldMessage]);
                } else if (!isGameGeneration) {
                  // A Game reply stays hidden until its reveal, so it does not count as on screen.
                  heldUnlistedReplies.set(heldMessage.id, heldMessage);
                }
                break;
              }
              // Keep the durable row in cache even while the live presentation
              // remains authoritative. The Roleplay surface shadows the row that
              // owns the current stream, then reveals it as soon as another
              // response starts (for example while Illustrator is still working).
              if (!keepStreamLiveThroughPostProcessing) {
                rememberContinuedMessageContent(savedMessage);
              }
              // Game Narration reveals the saved row segment by segment after
              // the whole GM pipeline settles. Publishing it now jumps ahead
              // of that reveal; the final authoritative refresh below owns it.
              if (!isGameGeneration) upsertPersistedMessages(qc, params.chatId, [savedMessage]);
              break;
            }

            case "assistant_message_ready": {
              const message = event.data as TTSAutoplayMessage;
              if (!message?.id || !getTTSAutoplayRevision(message)) break;
              window.dispatchEvent(
                new CustomEvent<TTSAutoplayMessageReadyDetail>(TTS_AUTOPLAY_MESSAGE_READY_EVENT, {
                  detail: { chatId: params.chatId, message, earlierMessages: splitPartsBefore(message.id) },
                }),
              );
              if (
                chatModeForGeneration === "roleplay" &&
                useChatStore.getState().abortControllers.get(params.chatId) === abortController
              ) {
                // The durable assistant row now owns the transcript. Keep
                // consuming this request's anchored agent events in the
                // background, but release Swipe, Continue, and the composer.
                flushThinkingStreamFilter();
                flushLeadingSpeakerPrefix();
                if (pendingText.length > 0 || typingActive) await waitForTypewriterDrain();
                const savedMessage = persistedMessages.get(message.id);
                if (savedMessage) upsertPersistedMessages(qc, params.chatId, [savedMessage]);
                heldUnlistedReplies.delete(message.id);
                publishVnReply(savedMessage ?? null);
                if (savedMessage && !params.autonomous) {
                  // The ready row is read fresh from the server, so a swipe's number and count are current.
                  const fresh = { ...savedMessage, ...(message as unknown as Partial<Message>) } as Message;
                  announceReplyOnce([...persistedMessages.values()].map((row) => (row.id === fresh.id ? fresh : row)));
                }
                if (useChatStore.getState().streamingChatId === params.chatId) {
                  setStreaming(false);
                }
                clearStreamBuffer(params.chatId);
                setStreamedMessageId(params.chatId, null);
                useChatStore.getState().setAbortController(params.chatId, null);
                setRegenerateMessageId(null, params.chatId);
                if (isActiveChat()) {
                  setStreamingCharacterId(null);
                  setTypingCharacterName(null);
                  setDelayedCharacterInfo(null);
                }
              }
              // Auto-play has now taken hold of this reply's sounds if it reads it.
              replyReady = true;
              receiveSoundsBeforeReady();
              break;
            }

            case "schedule_updated": {
              // The server has already refreshed this chat's presence cache.
              void qc.invalidateQueries({ queryKey: chatKeys.detail(params.chatId) });
              void qc.invalidateQueries({ queryKey: conversationStatusKeys.detail(params.chatId) });
              break;
            }

            case "cross_post": {
              const cpData = event.data as {
                targetChatId: string;
                targetChatName: string;
                sourceChatId: string;
                characterId: string;
              };
              toast(translate("generation.messageRedirected", { name: cpData.targetChatName }), { icon: "↗️" });
              // Invalidate both chats: target got a new message, source had it removed
              qc.invalidateQueries({ queryKey: chatKeys.messages(cpData.targetChatId) });
              qc.invalidateQueries({ queryKey: chatKeys.messages(cpData.sourceChatId) });
              break;
            }

            case "selfie": {
              if (isActiveChat()) setTypingCharacterName(null);
              const selfieData = event.data as {
                characterId: string;
                characterName: string;
                messageId: string;
                imageUrl: string;
              };
              toast(translate("generation.selfieSent", { name: selfieData.characterName }));
              // During streaming the real message is deferred — refreshing now
              // would insert it into the cache alongside the StreamingIndicator,
              // causing a duplicate flash. The finally block's authoritative
              // refresh will pick up the selfie attachment from DB.
              if (!streamingEnabled && !isGameGeneration) {
                await refreshMessagesAuthoritatively(qc, params.chatId, persistedMessages.values());
              }
              break;
            }

            case "selfie_error": {
              if (isActiveChat()) setTypingCharacterName(null);
              const errData = event.data as { characterId: string; error: string };
              console.warn("[selfie] Generation failed:", errData.error);
              toast.error(translate("generation.selfieFailed", { reason: errData.error }));
              break;
            }

            case "video_started": {
              videosPending += 1;
              // A clip that starts after the reply is done (one following its picture) frees the next message too.
              if (sawDoneEvent && useChatStore.getState().abortControllers.get(params.chatId) === abortController) {
                useChatStore.getState().setBackgroundIllustration(params.chatId, true);
              }
              break;
            }

            case "video_skipped": {
              videosPending = Math.max(0, videosPending - 1);
              break;
            }

            case "video": {
              videosPending = Math.max(0, videosPending - 1);
              const videoData = event.data as { characterName: string; messageId: string | null };
              // A clip that was saved but couldn't join its message is still made; it waits in the Gallery.
              toast(
                videoData.messageId
                  ? translate("generation.video.sent", { name: videoData.characterName })
                  : translate("ui.chat.chatarea.videoSavedToGalleryOnly"),
              );
              void qc.invalidateQueries({ queryKey: galleryKeys.sceneVideos(params.chatId) });
              // A clip usually lands after "done"; one that beats the streamed reply waits for the final refresh.
              if (sawDoneEvent || (!streamingEnabled && !isGameGeneration)) {
                await refreshMessagesAuthoritatively(qc, params.chatId, persistedMessages.values());
              }
              break;
            }

            case "video_error": {
              videosPending = Math.max(0, videosPending - 1);
              const errData = event.data as { error: string };
              console.warn("[video] Generation failed:", errData.error);
              toast.error(translate("generation.video.failed", { error: errData.error }));
              break;
            }

            case "conversation_call_ringing": {
              const data = event.data as {
                session?: {
                  id?: unknown;
                  chatId?: unknown;
                  initiatorCharacterId?: unknown;
                  metadata?: Record<string, unknown>;
                };
                reason?: unknown;
                characterId?: unknown;
              };
              const session = data.session;
              const callId = typeof session?.id === "string" ? session.id : null;
              const callChatId = typeof session?.chatId === "string" ? session.chatId : params.chatId;
              const characterId =
                typeof data.characterId === "string"
                  ? data.characterId
                  : typeof session?.initiatorCharacterId === "string"
                    ? session.initiatorCharacterId
                    : null;
              const reason =
                typeof data.reason === "string"
                  ? data.reason
                  : typeof session?.metadata?.reason === "string"
                    ? session.metadata.reason
                    : null;

              dispatchCapabilityClientEvent({
                packageId: "conversation-calls",
                type: event.type,
                chatId: callChatId,
                data: event.data,
              });
              if (callChatId === params.chatId) {
                invalidateCurrentMessagesIfSafe();
              } else {
                qc.invalidateQueries({ queryKey: chatKeys.messages(callChatId) });
              }
              qc.invalidateQueries({ queryKey: chatKeys.list() });

              if (callId && !isChatSurfaceVisible(callChatId)) {
                const identity = resolveCachedCharacterIdentity(qc, characterId);
                useChatStore
                  .getState()
                  .addCallNotification(
                    callChatId,
                    callId,
                    identity.name ?? translate("omnibar.categories.character"),
                    identity.avatarUrl,
                    identity.avatarCrop,
                    reason,
                    { showWhenActive: true },
                  );
              }
              break;
            }

            case "roleplay_command_error": {
              const data = event.data as {
                invalid?: boolean;
                rollLimit?: boolean;
                error?: string;
                messageId?: string;
                name?: string;
              };
              // A reading waiting for a sound that failed goes on without it.
              if (data.messageId && typeof data.name === "string") failRoleplaySound(data.messageId, data.name);
              toast.error(
                data.rollLimit
                  ? translate("roleplay.commands.roll.limit")
                  : data.invalid
                    ? translate("roleplay.commands.invalid")
                    : translate("roleplay.commands.failed", { error: data.error ?? "" }),
              );
              break;
            }
            case "roleplay_sound": {
              const data = event.data as { url?: string; messageId?: string; name?: string };
              qc.invalidateQueries({ queryKey: chatKeys.messages(params.chatId) });
              const path = roleplaySoundPath(data.url);
              if (isActiveChat() && path) {
                const messageId = data.messageId ?? "";
                // A reading of the reply plays the sound at its place; otherwise it plays now, as it comes.
                const receive = () => receiveRoleplaySound(messageId, data.name ?? "", path, playRoleplaySound);
                const tts = getCachedTTSConfig(qc);
                if (chatModeForGeneration === "roleplay" && tts?.enabled && tts.autoplayRP && !replyReady)
                  soundsBeforeReady.push(receive);
                else receive();
              }
              break;
            }
            case "roleplay_artifact": {
              qc.invalidateQueries({ queryKey: chatKeys.messages(params.chatId) });
              break;
            }
            case "spotify_command": {
              const spotifyData = event.data as {
                track?: { name?: string; artist?: string };
                title?: string;
                artist?: string;
              };
              const trackName =
                spotifyData.track?.name ?? spotifyData.title ?? translate("generation.music.spotifyTrack");
              const artistName = spotifyData.track?.artist ?? spotifyData.artist ?? "Spotify";
              toast(translate("generation.music.playing", { title: trackName, artist: artistName }), { icon: "🎵" });
              qc.invalidateQueries({ queryKey: spotifyKeys.player });
              break;
            }

            case "spotify_command_error": {
              const spotifyData = event.data as { title?: string; artist?: string; error?: string };
              toast.error(spotifyData.error ?? translate("generation.music.spotifyFailed"));
              break;
            }

            case "youtube_command": {
              const youtubeData = event.data as { searchQuery?: string; mood?: string };
              const searchQuery = youtubeData.searchQuery?.trim();
              if (searchQuery) {
                setYoutubePlay({
                  searchQuery,
                  mood: youtubeData.mood ?? translate("generation.music.conversationCommand"),
                });
                toast(translate("generation.music.playingYoutube", { query: searchQuery }), { icon: "▶" });
              }
              break;
            }

            case "illustration": {
              recordClientRuntimeEvent("image-arrived");
              illustrationSettled = true;
              // Roleplay can already have handed off to the durable row while other
              // agents still own this stream. Show its saved image immediately;
              // only defer when the live message presentation still owns the row.
              if (!isGameGeneration && canRefreshCurrentMessagesNow()) {
                await refreshMessagesAuthoritatively(qc, params.chatId, persistedMessages.values());
              }
              void qc.invalidateQueries({ queryKey: galleryKeys.chat(params.chatId) });
              break;
            }

            case "illustration_queued": {
              if (isActiveChat()) showIllustratorReasonToast(event.data);
              illustrationQueued = true;
              break;
            }

            case "agent_error": {
              const errData = event.data as {
                agentType: string;
                agentName?: string | null;
                error: string;
                retryTarget?: unknown;
                code?: unknown;
              };
              if (errData.agentType === "illustrator" && errData.retryTarget !== "background") {
                illustrationSettled = true;
              }
              const failure = toAgentFailure(errData);
              const failureState = useAgentStore.getState();
              const existingFailures =
                failureState.failedAgentChatId && failureState.failedAgentChatId !== params.chatId
                  ? []
                  : failureState.failedAgentFailures;
              setFailedAgentFailures(mergeAgentFailures(existingFailures, [failure]), params.chatId);
              // An agent failure can still end in a "done" event (the main reply
              // succeeded), so this stream's completion must not wipe the "fix
              // this" error it just set — tracked apart from replyErrorSeen so a
              // successful completion can replace a stale "Generate reply" row with this.
              agentFailuresThisRun = mergeAgentFailures(agentFailuresThisRun, [failure]);
              showAgentFailuresError(
                [failure],
                () => {
                  void retryAgentsRef.current?.(
                    params.chatId,
                    [failure.agentType],
                    withIllustratorFailureTargets(undefined, [failure]),
                  );
                },
                errData.code,
              );
              break;
            }

            case "scene_created": {
              const sceneData = event.data as {
                sceneChatId: string;
                sceneChatName: string;
                description: string;
                background?: string | null;
                initiatorCharId: string;
                initiatorCharName: string;
              };
              toast(
                translate("generation.sceneStarted", {
                  name: sceneData.initiatorCharName,
                  scene: sceneData.sceneChatName,
                }),
                { icon: "🎬" },
              );
              // The new scene chat appears in the list, and this chat now points at it
              invalidateChatRecords(qc, [params.chatId]);
              if (sceneData.background) {
                useUIStore
                  .getState()
                  .setChatBackground(`/api/backgrounds/file/${encodeURIComponent(sceneData.background)}`);
              }
              break;
            }

            case "haptic_command": {
              break;
            }

            case "assistant_commands_start": {
              const commandData = event.data as { professorMariCommandCount?: number } | undefined;
              if ((commandData?.professorMariCommandCount ?? 0) <= 0) break;
              setMariPhase(params.chatId, "updating");
              window.dispatchEvent(
                new CustomEvent("marinara:mari-phase", {
                  detail: { chatId: params.chatId, phase: "updating" },
                }),
              );
              break;
            }

            case "assistant_commands_end": {
              clearMariPhaseForThisChat();
              break;
            }

            case "assistant_action": {
              const actionData = event.data as { action: string; [key: string]: unknown };
              if (actionData.action === "persona_created") {
                toast(translate("generation.created.persona", { name: actionData.name }), { icon: "🎭" });
                qc.invalidateQueries({ queryKey: personaCacheKeys.list });
              } else if (actionData.action === "persona_updated") {
                toast(translate("generation.updated.persona", { name: actionData.name }), { icon: "🎭" });
                qc.invalidateQueries({ queryKey: personaCacheKeys.list });
                if (typeof actionData.id === "string" && actionData.id.length > 0) {
                  qc.invalidateQueries({ queryKey: personaCacheKeys.detail(actionData.id) });
                  qc.invalidateQueries({ queryKey: characterKeys.detail(actionData.id) });
                }
              } else if (actionData.action === "character_created") {
                toast(translate("generation.created.character", { name: actionData.name }), { icon: "✨" });
                qc.invalidateQueries({ queryKey: characterKeys.list() });
              } else if (actionData.action === "character_updated") {
                toast(translate("generation.updated.character", { name: actionData.name }), { icon: "✏️" });
                qc.invalidateQueries({ queryKey: characterKeys.list() });
                if (typeof actionData.id === "string" && actionData.id.length > 0) {
                  qc.invalidateQueries({ queryKey: characterKeys.detail(actionData.id) });
                  qc.invalidateQueries({ queryKey: characterKeys.versions(actionData.id) });
                }
              } else if (actionData.action === "lorebook_created") {
                const entryCount = Number(actionData.entryCount ?? 0);
                toast(
                  entryCount > 0
                    ? translate("generation.created.lorebookWithEntries", { name: actionData.name, count: entryCount })
                    : translate("generation.created.lorebook", { name: actionData.name }),
                  { icon: "📚" },
                );
                qc.invalidateQueries({ queryKey: lorebookKeys.all });
              } else if (actionData.action === "preset_created") {
                const sectionCount = Number(actionData.sectionCount ?? 0);
                toast(
                  sectionCount > 0
                    ? translate("generation.created.presetWithSections", { name: actionData.name, count: sectionCount })
                    : translate("generation.created.preset", { name: actionData.name }),
                  { icon: "🧩" },
                );
                qc.invalidateQueries({ queryKey: presetKeys.all });
              } else if (actionData.action === "chat_created") {
                // A Roleplay DM that opened a new chat also wrote its Text from record onto this reply.
                if (actionData.sourceChatId === params.chatId) linkedChatRecordsChanged = true;
                toast(
                  translate(
                    actionData.mode === "roleplay"
                      ? "generation.created.roleplayChat"
                      : "generation.created.conversationChat",
                    { name: actionData.characterName },
                  ),
                  { icon: "💬" },
                );
                const createdChatId = typeof actionData.chatId === "string" ? actionData.chatId : null;
                invalidateChatRecords(qc, [createdChatId]);
                if (createdChatId) {
                  if (createdChatId === params.chatId) {
                    invalidateCurrentMessagesIfSafe();
                  } else {
                    invalidateChatMessages(qc, createdChatId);
                  }
                }
              } else if (
                actionData.action === "influence_sent" ||
                actionData.action === "influence_removed" ||
                actionData.action === "dm_reply_posted"
              ) {
                // Now if the stream allows it (a video can keep it open), and again when it closes.
                linkedChatRecordsChanged = true;
                invalidateCurrentMessagesIfSafe();
                if (typeof actionData.targetChatId === "string") {
                  qc.invalidateQueries({ queryKey: chatKeys.messages(actionData.targetChatId) });
                  qc.invalidateQueries({ queryKey: chatKeys.messageCount(actionData.targetChatId) });
                  qc.invalidateQueries({ queryKey: chatKeys.influences(actionData.targetChatId) });
                }
              } else if (actionData.action === "dm_failed") {
                if (actionData.sourceChatId === params.chatId) {
                  linkedChatRecordsChanged = true;
                  invalidateCurrentMessagesIfSafe();
                }
              } else if (actionData.action === "dm_posted") {
                if (actionData.sourceChatId === params.chatId) {
                  linkedChatRecordsChanged = true;
                  invalidateCurrentMessagesIfSafe();
                }
                if (typeof actionData.chatId === "string") {
                  invalidateChatRecords(qc, [actionData.chatId]);
                  if (actionData.chatId === params.chatId) {
                    invalidateCurrentMessagesIfSafe();
                  } else {
                    invalidateChatMessages(qc, actionData.chatId);
                  }
                  qc.invalidateQueries({ queryKey: lorebookKeys.active(actionData.chatId) });
                }
              } else if (actionData.action === "data_fetched") {
                toast(translate(`generation.fetched.${actionData.fetchType}`, { name: actionData.name }), {
                  icon: "📋",
                });
              } else if (actionData.action === "suggestions") {
                const suggestions = Array.isArray(actionData.suggestions)
                  ? (actionData.suggestions as MariSuggestionChip[])
                  : [];
                if (useUIStore.getState().professorMariSuggestionsEnabled) setMariChips(params.chatId, suggestions);
              } else if (actionData.action === "plan") {
                const plan = Array.isArray(actionData.plan) ? (actionData.plan as MariGuidedPlanStep[]) : [];
                if (useUIStore.getState().professorMariSuggestionsEnabled && plan.length > 0)
                  setMariPlan(params.chatId, plan);
              } else if (actionData.action === "navigate") {
                const panel = actionData.panel as string;
                const tab = actionData.tab as string | null;
                useUIStore.getState().openRightPanel(panel as any);
                if (panel === "settings" && tab) {
                  useUIStore.getState().setSettingsTab(tab as any);
                }
              }
              break;
            }

            case "done": {
              sawDoneEvent = true;
              // Only media (a picture or a clip that takes minutes) is left: the next message may start meanwhile.
              if (
                ((illustrationQueued && !illustrationSettled) || videosPending > 0) &&
                useChatStore.getState().abortControllers.get(params.chatId) === abortController
              ) {
                useChatStore.getState().setBackgroundIllustration(params.chatId, true);
              }
              if (spriteChangeReceived) {
                qc.invalidateQueries({ queryKey: chatKeys.messages(params.chatId) });
              }
              // Final UI handoff happens after the typewriter drains below.
              // Clearing here makes the completed persisted message flash in
              // while tokens or a held rewrite are still being animated.
              clearMariPhaseForThisChat();
              break;
            }

            case "typing": {
              // Generation is about to start — show "X is typing..."
              const typingNames = (event as any).characters as string[] | undefined;
              leadingSpeakerPrefixFilter.addLabels(typingNames ?? []);
              const typingLabel =
                typingNames?.length === 1
                  ? typingNames[0]
                  : (typingNames?.join(", ") ?? translate("omnibar.categories.character"));
              useChatStore.getState().setPerChatTyping(params.chatId, typingLabel);
              if (isActiveChat()) setTypingCharacterName(typingLabel);
              break;
            }

            case "delayed": {
              // Character is busy (DND/idle) — show waiting indicator
              const delayedNames = (event as any).characters as string[] | undefined;
              const delayedLabel =
                delayedNames?.length === 1
                  ? delayedNames[0]
                  : (delayedNames?.join(", ") ?? translate("omnibar.categories.character"));
              const delayedStatus = ((event as any).status as DelayedCharacterInfo["status"] | undefined) ?? "idle";
              const delayedInfo: DelayedCharacterInfo = {
                name: delayedLabel,
                status: delayedStatus,
                characterIds: Array.isArray((event as any).characterIds)
                  ? ((event as any).characterIds as string[])
                  : undefined,
                characterNames: delayedNames,
                characterStatuses:
                  (event as any).characterStatuses && typeof (event as any).characterStatuses === "object"
                    ? ((event as any).characterStatuses as DelayedCharacterInfo["characterStatuses"])
                    : undefined,
              };
              useChatStore.getState().setPerChatDelayed(params.chatId, delayedInfo);
              if (isActiveChat()) setDelayedCharacterInfo(delayedInfo);
              // Refresh character data so sidebar status dots update immediately
              qc.invalidateQueries({ queryKey: characterKeys.list() });
              break;
            }

            case "offline": {
              const names = (event as any).characters as string[] | undefined;
              const sceneBusy = (event as any).reason === "scene_busy";
              // The server marked the unanswered message: this chat shows Get reply now under it in place of the toast,
              // once the messages are read again (#10980). The toast stays for a chat you are not looking at.
              const unansweredMessageId = sceneBusy ? null : (event as any).unansweredMessageId;
              if (typeof unansweredMessageId === "string") {
                // The server saved the mark: put it on the cached message too, so the Get reply now row shows at
                // once, without waiting on a refetch that may fail. In the active chat the row replaces the toast.
                const marked = markMessageUnansweredInCache(
                  qc,
                  params.chatId,
                  unansweredMessageId,
                  (event as any).characterIds,
                );
                if (marked && isActiveChat()) {
                  setProcessingRun(agentProcessingRunId, false, params.chatId);
                  break;
                }
              }
              toast(
                translate(sceneBusy ? "chat.presence.sceneBusyNotice" : "chat.presence.offlineNotice", {
                  names: names?.length ? names.join(", ") : translate("chat.presence.characters"),
                }),
                { icon: sceneBusy ? "🎭" : "💤" },
              );
              setProcessingRun(agentProcessingRunId, false, params.chatId);
              break;
            }

            case "ooc_posted": {
              // OOC messages were posted to the connected conversation — invalidate its messages
              const oocData = event.data as { chatId: string; count: number };
              if (oocData.chatId) {
                if (oocData.chatId === params.chatId) {
                  invalidateCurrentMessagesIfSafe();
                } else {
                  qc.invalidateQueries({ queryKey: chatKeys.messages(oocData.chatId) });
                }
                qc.invalidateQueries({ queryKey: lorebookKeys.active(oocData.chatId) });
              }
              break;
            }

            case "error": {
              // A move refused after a wait for packages arrives here instead of as an HTTP error.
              if (typeof event.code === "string" && event.code.startsWith("spatial_")) {
                throw new ApiError(Number(event.status), String(event.data), { code: event.code });
              }
              // Flush pending text so the user sees what arrived before the error
              flushLeadingSpeakerPrefix();
              flushTypewriterBuffer();
              setProcessingRun(agentProcessingRunId, false, params.chatId);
              clearMariPhaseForThisChat();
              replyErrorSeen = true;
              setGenerateReplyError(
                // conversation/roleplay now carry the failure as a persistent "Failed · Retry"
                // line under the message, so the toast can be brief there. Game mode has no such
                // line (its own retry UI), so it keeps the long-lived toast.
                showReplyError(
                  (event.data as string) || translate("ui.game.gamenarration.generationFailed"),
                  chatModeForGeneration,
                  chatConnectionIdOf(params.chatId, qc),
                ),
                params.chatId,
                qc,
              );
              window.dispatchEvent(new CustomEvent("marinara:generation-error", { detail: { chatId: params.chatId } }));
              break;
            }

            case "agents_retry_failed": {
              const failedList = event.data as Array<{
                agentType: string;
                agentName?: string | null;
                error: string | null;
              }>;
              const failures = failedList.map(toAgentFailure);
              setFailedAgentFailures(failures, params.chatId);
              agentFailuresThisRun = mergeAgentFailures(agentFailuresThisRun, failures);
              showAgentFailuresError(failures, () => {
                void retryAgentsRef.current?.(
                  params.chatId,
                  failures.map((failure) => failure.agentType),
                );
              });
              break;
            }
          }
        }

        // Wait for typewriter to finish draining pending text (streaming mode only)
        flushThinkingStreamFilter();
        flushLeadingSpeakerPrefix();
        if (streamingEnabled && shouldDisplayRawStream && isActiveChat() && (pendingText.length > 0 || typingActive)) {
          await waitForTypewriterDrain();
        }
        // Final flush — ensure full content is set (only for the viewed chat)
        if (
          streamingEnabled &&
          shouldDisplayRawStream &&
          useChatStore.getState().abortControllers.get(params.chatId) === abortController
        ) {
          setStreamBuffer(normalizeLineBreakSpacing(fullBuffer + pendingText), params.chatId);
        }
      } catch (error) {
        // Flush everything instantly on error so user sees what arrived
        flushLeadingSpeakerPrefix();
        flushTypewriterBuffer();
        // A run the server already left without a word to this stream: read what it saved. A saved reply means only
        // the final events were lost; without one the turn failed and falls through to the error path below, so the
        // generating state ends and Retry shows.
        if (streamStalled && !abortController.signal.aborted) {
          const refreshed = await refreshMessagesAuthoritatively(qc, params.chatId, persistedMessages.values(), {
            fetchEvenIfInactive: true,
          });
          const saved = refreshed ? recoveredReply() : null;
          if (saved) {
            persistedMessages.set(saved.id, saved);
            passiveStreamRecovered = true;
            passiveStreamSettled = true;
            passiveRecoveryDurableMessage = saved;
            return true;
          }
        }
        // Abort is intentional — don't log or toast
        if (isAbortError(error) && !streamStalled) {
          const recovered = await recoverSpatialTransitionByCommand();
          if (recovered) {
            const stepwiseRouteRemainsQueued = shouldKeepPendingSpatialTransition(recovered.travel);
            if (!stepwiseRouteRemainsQueued && params.pendingSpatialTransition) {
              useChatStore
                .getState()
                .clearPendingSpatialTransition(params.chatId, params.pendingSpatialTransition.commandId);
            }
          }
          return receivedContent || spatialTransitionCommitted || (await keepsSubmittedTurn());
        }
        if (isPassiveStreamDisconnect(error, pageWasHiddenDuringStream, abortController.signal)) {
          passiveStreamRecovered = true;
          if (isActiveChat()) useChatStore.getState().setGenerationPhase(translate("generation.phase.background"));
          const settled = await waitForServerGenerationToSettle(params.chatId, abortController.signal);
          passiveStreamSettled = settled !== null;
          if (settled) noteLostFailure(settled);
          if (!abortController.signal.aborted) {
            // Force the fetch even when the chat is off screen: this is the one
            // caller that reads the result as a discovery signal (the durable
            // row feeds the partial-message guard, the unread badge, and the
            // reply notification), and the stream that died is the same one
            // that would have delivered message_saved. Rare, and the inactive
            // trim caps the drain for backgrounded chats.
            const recoveryRefetchSucceeded = await refreshMessagesAuthoritatively(
              qc,
              params.chatId,
              persistedMessages.values(),
              { fetchEvenIfInactive: true },
            );
            if (recoveryRefetchSucceeded) {
              passiveRecoveryDurableMessage = latestNewMessageByRole(
                qc,
                params.chatId,
                expectedPersistedRole,
                expectedMessagesBeforeGeneration,
              );
              if (passiveRecoveryDurableMessage) {
                persistedMessages.set(passiveRecoveryDurableMessage.id, passiveRecoveryDurableMessage);
              }
            }
            if (!settled) {
              toast.info(translate("generation.stillFinishing"));
            } else if (
              expectedMessagesBeforeGeneration.cacheWasLoaded &&
              recoveryRefetchSucceeded &&
              !recoveredReply()
            ) {
              // The server finished without saving this run's reply (an assistant row, or the impersonated user turn),
              // so the run failed: say so and offer Retry rather than leave the user with nothing, and report an
              // unsaved turn so the input hands back what was typed.
              replyErrorSeen = true;
              setGenerateReplyError(
                showError(lostFailure ?? translate("generation.stoppedWithoutReply")),
                params.chatId,
                qc,
              );
              window.dispatchEvent(new CustomEvent("marinara:generation-error", { detail: { chatId: params.chatId } }));
              return await confirmDurableSubmittedUserTurn();
            }
          }
          return abortController.signal.aborted
            ? receivedContent || spatialTransitionCommitted || (await keepsSubmittedTurn())
            : true;
        }
        if (params.pendingSpatialTransition) {
          const payload =
            error instanceof ApiError && error.payload && typeof error.payload === "object"
              ? (error.payload as Record<string, unknown>)
              : null;
          const spatialErrorCode = typeof payload?.code === "string" ? payload.code : null;
          if (spatialErrorCode === "spatial_transition_already_applied") {
            await recoverSpatialTransitionByCommand();
          } else if (!spatialErrorCode?.startsWith("spatial_")) {
            await recoverSpatialTransitionByCommand();
          }
          if (spatialTransitionCommitted) {
            const stepwiseRouteRemainsQueued = shouldKeepPendingSpatialTransition(committedSpatialTravel);
            if (!stepwiseRouteRemainsQueued) {
              useChatStore
                .getState()
                .clearPendingSpatialTransition(params.chatId, params.pendingSpatialTransition.commandId);
            }
            void qc.invalidateQueries({ queryKey: chatKeys.detail(params.chatId) });
            return true;
          }
          if (!params.impersonate || spatialErrorCode?.startsWith("spatial_")) {
            useChatStore.getState().setPendingSpatialTransitionStatus(params.chatId, "needs_review");
            // The game/roleplay owner-turn commit runs BEFORE the SSE stream
            // opens, so a rejection surfaces as this HTTP error and no
            // spatial_transition_rejected event ever reaches the capability
            // listeners — synthesize it here, but ONLY on definitive evidence:
            // a spatial_* code that is not already_applied. A codeless failure
            // (network death after the pre-stream commit succeeded) and an
            // already_applied 409 with a failed recovery GET are cases where
            // the move may well have COMMITTED — announcing a reject there
            // tells both audiences the opposite of the truth. Leaving the flag
            // unset lets the finally-block spatial_context_refresh reconcile
            // everyone from server state instead.
            if (spatialErrorCode?.startsWith("spatial_") && spatialErrorCode !== "spatial_transition_already_applied") {
              spatialCapabilityRefreshDispatched = true;
              dispatchSpatialCapabilityEvent(getGameExperiencePackageId(qc, params.chatId), {
                type: "spatial_transition_rejected",
                chatId: params.chatId,
                data: {
                  chatId: params.chatId,
                  commandId: params.pendingSpatialTransition.commandId,
                  code: spatialErrorCode,
                },
              });
              void qc.invalidateQueries({ queryKey: spatialContextKeys.detail(params.chatId) });
            }
          }
        }
        const failure: DescribedError = streamStalled
          ? { message: lostFailure ?? translate("generation.stoppedWithoutReply") }
          : describeError(error, translate("ui.game.gamenarration.generationFailed"));
        replyErrorSeen = true;
        setGenerateReplyError(
          // A failure Marinara can explain itself (a phone waiting for permission to send, a time limit) offers its fix.
          failure.openSetting
            ? showError(failure.message, {
                ...(chatModeForGeneration === "game" ? {} : { duration: 6000 }),
                ...errorAction(failure),
              })
            : showReplyError(failure.message, chatModeForGeneration, chatConnectionIdOf(params.chatId, qc)),
          params.chatId,
          qc,
        );
        window.dispatchEvent(new CustomEvent("marinara:generation-error", { detail: { chatId: params.chatId } }));
        return await confirmDurableSubmittedUserTurn();
      } finally {
        clearInterval(stallWatchdog);
        receiveSoundsBeforeReady();
        roleplaySoundStream.close();
        abortController.signal.removeEventListener("abort", forwardStreamAbort);
        // Stream has terminated (done, error, abort, or unexpected throw) —
        // guarantee the Mari indicator clears even if the end SSE never arrived.
        clearMariPhaseForThisChat();
        // A provider can close the SSE immediately after its final agent event.
        // If this generation still owns the visible Roleplay stream, drain the
        // queued typewriter before cleanup exposes the already-saved full row.
        // Error and abort paths flush/cancel explicitly and therefore skip this.
        const ownsVisibleTypewriter =
          !abortController.signal.aborted &&
          isActiveChat() &&
          useChatStore.getState().streamingChatId === params.chatId;
        if (ownsVisibleTypewriter && (pendingText.length > 0 || typingActive)) {
          await waitForTypewriterDrain();
        }
        // Cancel any pending animation frame to prevent leaks
        cancelAnimationFrame(rafId);
        abortController.signal.removeEventListener("abort", flushTypewriterBuffer);
        if (canInspectPageFocus) {
          document.removeEventListener("visibilitychange", recordBackgroundedStream);
          window.removeEventListener("pagehide", markPageHidden);
        }
        const stillOwnerAtCleanupStart =
          useChatStore.getState().abortControllers.get(params.chatId) === abortController;
        if (
          (chatModeForGeneration === "roleplay" || chatModeForGeneration === "game") &&
          !spatialCapabilityRefreshDispatched
        ) {
          // Narrated Maps transitions commit near the end of the server stream.
          // Reconcile both client caches when the transition SSE was missed.
          dispatchSpatialCapabilityEvent(getGameExperiencePackageId(qc, params.chatId), {
            type: "spatial_context_refresh",
            chatId: params.chatId,
            data: null,
          });
          void qc.invalidateQueries({
            queryKey: spatialContextKeys.detail(params.chatId),
            exact: true,
            refetchType: "active",
          });
        }
        if (linkedChatRecordsChanged) void qc.invalidateQueries({ queryKey: chatKeys.messages(params.chatId) });
        if (sawDoneEvent && !replyErrorSeen) {
          // The reply itself succeeded. Replace a stale "Generate reply failed" row with this run's
          // real agent error if one happened, otherwise clear it, so a prior run's row does not
          // mask this run's outcome.
          if (agentFailuresThisRun.length > 0) setAgentFailureError(agentFailuresThisRun, true);
          else useUIStore.getState().setLastAppError(null);
        }
        if (stillOwnerAtCleanupStart) {
          if (sawDoneEvent || passiveStreamSettled) publishVnReply(latestAssistantMessage(persistedMessages.values()));
          useChatStore.getState().clearPerChatState(params.chatId);
          useChatStore.getState().setAbortController(params.chatId, null);
          useChatStore.getState().setBackgroundIllustration(params.chatId, false);
        }

        if (shouldRefreshGameState) {
          // Refresh game state from DB so HUD/sidebar trackers settle on the
          // persisted active-swipe row after generation-time SSE patches.
          await refreshVisibleGameStateAfterGeneration(params.chatId);
        }
        if (isGameGeneration && sawDoneEvent && receivedContent) {
          const uiState = useUIStore.getState();
          notifyWhenReady(() =>
            playConfiguredNotificationPing(uiState.gameNotificationSound, uiState.notificationSoundsOnlyWhenUnfocused),
          );
          gameTurnLoadedSoundPlayed = true;
        }
        // Re-sort sidebar so this chat floats to the top
        qc.invalidateQueries({ queryKey: chatKeys.list() });
        // If the user navigated away from this chat during generation,
        // increment unread badge + play notification sound so they know.
        // Only notify if actual content was produced (skip offline/error cases).
        const hasDurableAssistantReply = latestAssistantMessage(persistedMessages.values()) !== null;
        const notificationEligibleContent =
          receivedContent &&
          (!passiveStreamRecovered || hasDurableAssistantReply) &&
          (!sawGroupTurn || currentGroupTurnSavedMessage !== null);
        if (notificationEligibleContent && shouldNotifyReply(params.chatId)) {
          useChatStore.getState().incrementUnread(params.chatId);
          // Show floating avatar notification bubble — look up character from cache
          const chatList = qc.getQueryData<Chat[]>(chatKeys.list());
          const chat = chatList?.find((c) => c.id === params.chatId);
          const rawIds = chat?.characterIds;
          const parsedIds: string[] =
            typeof rawIds === "string"
              ? (() => {
                  try {
                    return JSON.parse(rawIds);
                  } catch {
                    return [];
                  }
                })()
              : Array.isArray(rawIds)
                ? rawIds
                : [];
          const notifiedMessage = latestAssistantMessage(persistedMessages.values());
          const notifiedCharacterId = resolveNotifiedCharacterId(
            notifiedMessage,
            params.forCharacterId,
            parsedIds[0] ?? null,
          );
          if (notifiedCharacterId) {
            const identity = resolveCachedCharacterIdentity(qc, notifiedCharacterId);
            useChatStore
              .getState()
              .addNotification(
                params.chatId,
                identity.name ?? translate("omnibar.categories.character"),
                identity.avatarUrl,
                identity.avatarCrop,
              );
          }
          const isRp = chat?.mode === "roleplay";
          const isGame = chat?.mode === "game" || isGameGeneration;
          const uiState = useUIStore.getState();
          const soundEnabled = isGame
            ? sawDoneEvent && uiState.gameNotificationSound && !gameTurnLoadedSoundPlayed
            : isRp
              ? uiState.rpNotificationSound
              : uiState.convoNotificationSound;
          notifyWhenReady(() =>
            playConfiguredNotificationPing(soundEnabled, uiState.notificationSoundsOnlyWhenUnfocused),
          );
        }
        const partialContent = normalizeLineBreakSpacing(fullBuffer + pendingText).trim();
        let unpersistedPartialMessage: Message | null = null;
        // The sent user turn is already in persistedMessages; only a saved reply means the server kept the text.
        const replySaved = Array.from(persistedMessages.values()).some((m) => m.role === expectedPersistedRole);
        if (
          receivedContent &&
          !replySaved &&
          partialContent &&
          // A user Stop keeps the text; an errored reply only when nothing was stored. Game turns stay out.
          (persistedMessages.size === 0 || (abortController.signal.aborted && !isGameGeneration)) &&
          // A failed game turn has its own retry; saving what streamed before the failure left a half-turn
          // (often the GM's lead-in to a tool call) in the story, and a second reply right after it.
          !(replyErrorSeen && isGameGeneration) &&
          !rewrittenMessageId &&
          !(params.impersonate && params.pendingSpatialTransition)
        ) {
          const createdAt = new Date().toISOString();
          const partialRole = params.impersonate ? "user" : "assistant";
          const partialCharacterId = params.impersonate
            ? null
            : (params.forCharacterId ?? useChatStore.getState().streamingCharacterId ?? null);
          if (passiveStreamRecovered) {
            if (!passiveRecoveryDurableMessage) {
              unpersistedPartialMessage = createCacheOnlyPartialMessage({
                chatId: params.chatId,
                role: partialRole,
                characterId: partialCharacterId,
                content: partialContent,
                createdAt,
              });
            }
          } else {
            try {
              // Stop aborts the stream before the server's message_saved may arrive: reuse a reply it already stored.
              // A normal send keeps running on the server after the stream closes, so let it write first (5 s cap).
              await waitForServerGenerationToSettle(params.chatId, AbortSignal.timeout(5_000));
              if (
                !(await refreshMessagesAuthoritatively(qc, params.chatId, persistedMessages.values(), {
                  fetchEvenIfInactive: true,
                }))
              ) {
                await Promise.reject(new Error("history refetch failed")); // unknown history: use the cache-only fallback below
              }
              const stored = latestNewMessageByRole(
                qc,
                params.chatId,
                expectedPersistedRole,
                expectedMessagesBeforeGeneration,
              );
              const created =
                stored ??
                (await api.post<Message>(`/chats/${params.chatId}/messages`, {
                  role: partialRole,
                  characterId: partialCharacterId,
                  content: partialContent,
                  createdAt,
                  updatedAt: createdAt,
                }));
              // A reply the user stopped is marked, so it does not read as finished (p11-04).
              const stoppedReply =
                abortController.signal.aborted && !replyErrorSeen && partialRole === "assistant"
                  ? await api
                      .patch<Message>(`/chats/${params.chatId}/messages/${created.id}/extra`, { stoppedByUser: true })
                      .catch(() => null)
                  : null;
              const savedReply = stoppedReply ?? created;
              unpersistedPartialMessage = savedReply;
              persistedMessages.set(savedReply.id, savedReply);
            } catch (error) {
              console.warn(
                "[use-generate] Failed to persist stopped partial message; keeping cache-only fallback",
                error,
              );
              unpersistedPartialMessage = createCacheOnlyPartialMessage({
                chatId: params.chatId,
                role: partialRole,
                characterId: partialCharacterId,
                content: partialContent,
                createdAt,
              });
            }
          }
        }
        // A failed regeneration or continuation is the server's to keep or drop, so only a Stop saves one from here.
        if (
          rewrittenMessage &&
          abortController.signal.aborted &&
          receivedContent &&
          !replySaved &&
          partialContent &&
          !isGameGeneration
        ) {
          try {
            const saved = await saveStoppedRewrite(
              rewrittenMessage,
              normalizeLineBreakSpacing(fullBuffer + pendingText),
              params.continueMessageId ? { addsNewline: continueAddsNewline } : null,
            );
            rememberContinuedMessageContent(saved);
            persistedMessages.set(saved.id, saved);
          } catch (error) {
            console.warn("[use-generate] Failed to keep the text of a stopped regeneration or continuation", error);
          }
        }
        const persistedForRefresh = [
          ...persistedMessages.values(),
          ...(unpersistedPartialMessage && !persistedMessages.has(unpersistedPartialMessage.id)
            ? [unpersistedPartialMessage]
            : []),
        ];
        const primeMessagesFromSaved = () => {
          if (persistedForRefresh.length > 0) {
            upsertPersistedMessages(qc, params.chatId, persistedForRefresh);
          }
        };
        const refreshMessagesInBackground = () => {
          void refreshMessagesAuthoritatively(qc, params.chatId, persistedForRefresh);
        };
        if (isGameGeneration || (receivedContent && persistedForRefresh.length === 0)) {
          await refreshMessagesAuthoritatively(qc, params.chatId, persistedForRefresh);
        } else {
          primeMessagesFromSaved();
          if (
            persistedForRefresh.length > 0 ||
            !stillOwnerAtCleanupStart ||
            useChatStore.getState().streamingChatId !== params.chatId
          ) {
            refreshMessagesInBackground();
          }
        }
        // Persistence and history refresh can yield after this request released
        // its controller. Prime the saved row, then recheck ownership before any
        // presentation reset so a newer generation keeps its live state.
        const cleanupController = useChatStore.getState().abortControllers.get(params.chatId);
        if (stillOwnerAtCleanupStart && (!cleanupController || cleanupController === abortController)) {
          if (useChatStore.getState().streamingChatId === params.chatId) setStreaming(false);
          clearStreamBuffer(params.chatId);
          setStreamedMessageId(params.chatId, null);
          setRegenerateMessageId(null, params.chatId);
          if (isActiveChat()) {
            setStreamingCharacterId(null);
            setTypingCharacterName(null);
            setDelayedCharacterInfo(null);
          }
        }
        setProcessingRun(agentProcessingRunId, false, params.chatId);

        const completedReply =
          !abortController.signal.aborted &&
          !params.impersonate &&
          !params.turnGameBots &&
          ((sawDoneEvent && receivedContent) ||
            (passiveStreamSettled && passiveRecoveryDurableMessage?.role === "assistant"));
        if (
          completedReply ||
          (params.impersonate && !abortController.signal.aborted && sawDoneEvent && receivedContent)
        ) {
          const announced = [...persistedForRefresh];
          const changed = latestChangedAssistantMessage(qc, params.chatId, assistantMessagesBeforeGeneration);
          if (!announced.some((message) => message.role === "assistant") && changed) announced.push(changed);
          announceReplyOnce(params.impersonate ? [] : announced);
        }
        if (completedReply) {
          const notifiedMessage =
            latestAssistantMessage(persistedForRefresh) ??
            latestChangedAssistantMessage(qc, params.chatId, assistantMessagesBeforeGeneration);
          if (notifiedMessage) {
            const chat = getCachedChatForGeneration(qc, params.chatId);
            const fallbackCharacterId = parseChatCharacterIds(chat?.characterIds)[0] ?? null;
            const notifiedCharacterId = resolveNotifiedCharacterId(
              notifiedMessage,
              params.forCharacterId,
              fallbackCharacterId,
            );
            const characterName = notifiedCharacterId ? getCachedCharacterName(qc, notifiedCharacterId) : null;
            const notification = {
              characterName,
              title: replyNotificationTitle(chat?.mode ?? chatModeForGeneration, characterName),
              tag: `marinara-chat-${params.chatId}`,
            };
            // A reply in the chain after your own message is a reply to you, not a message sent on its own (#10936).
            const sentOnItsOwn = params.autonomous && params.autonomousIntentKey !== "exchange_after_user";
            notifyWhenReady(() => {
              const uiState = useUIStore.getState();
              void showLocalMessageNotification({
                ...notification,
                allowWhenFocused: uiState.notificationsWhenFocused,
                enabled: sentOnItsOwn
                  ? uiState.conversationBrowserNotifications
                  : uiState.generationBrowserNotifications,
              });
              showNativeMessageNotification({
                ...notification,
                allowWhenFocused: uiState.notificationsWhenFocused,
                enabled: sentOnItsOwn ? uiState.conversationMobileNotifications : uiState.generationMobileNotifications,
              });
            });
          }
        }

        // Always notify game surface that generation completed for this chat.
        // Dispatched unconditionally — GameSurface uses lastProcessedMsgRef
        // to prevent duplicate processing.
        if (useUIStore.getState().debugMode) {
          console.warn("[use-generate] dispatching generation-complete for chat:", params.chatId);
        }
        window.dispatchEvent(new CustomEvent("marinara:generation-complete", { detail: { chatId: params.chatId } }));
        // Discover work started after this reply without polling a ready archive while idle.
        if (qc.getQueryData<AdvancedMemoryStatus>(advancedMemoryKeys.status(params.chatId))?.settings.enabled) {
          void qc.invalidateQueries({ queryKey: advancedMemoryKeys.status(params.chatId) });
        }

        // Translation runs independently on the server. Wait for persistence
        // before notifying, without retaining the browser's generation lock.
        const translation = waitForServerTranslationToSettle(qc, params.chatId);
        void translation
          .finally(() => {
            for (const notify of completionNotifications) {
              try {
                notify();
              } catch (error) {
                console.warn("[Generation] Completion notification failed:", error);
              }
            }
          })
          .catch(() => {
            // The notifications already ran in finally; a failed refresh keeps the old messages until the next one.
          });
      }
      if (receivedContent || passiveStreamRecovered || spatialTransitionCommitted) return true;
      return await confirmDurableSubmittedUserTurn();
    },
    [
      qc,
      setStreaming,
      setMariPhase,
      setStreamBuffer,
      setStreamedMessageId,
      clearStreamBuffer,
      appendThinkingBuffer,
      clearThinkingBuffer,
      setRegenerateMessageId,
      setStreamingCharacterId,
      setResponseQueue,
      completeQueuedResponse,
      clearResponseQueue,
      setTypingCharacterName,
      setDelayedCharacterInfo,
      setProcessingRun,
      addResult,
      addDebugEntry,
      addThoughtBubble,
      clearThoughtBubbles,
      enqueueEchoMessages,
      setCyoaChoices,
      clearCyoaChoices,
      setMariChips,
      clearMariChips,
      setMariPlan,
      clearMariPlan,
      setYoutubePlay,
      setYoutubeVolume,
      setLocalMusicPlay,
      setLocalMusicVolume,
      enqueuePendingCardUpdate,
      enqueuePendingAgentWriteApproval,
      clearFailedAgentTypes,
      setFailedAgentFailures,
    ],
  );

  const retryAgents = useCallback(
    async (chatId: string, agentTypes: string[], options?: RetryAgentsOptions): Promise<boolean> => {
      const isActiveChat = () => useChatStore.getState().activeChatId === chatId;
      const abortController = new AbortController();
      const agentProcessingRunId = `agent-retry:${Date.now()}:${Math.random().toString(36).slice(2)}`;
      if (useChatStore.getState().abortControllers.has(chatId)) {
        console.warn("[RetryAgents] Skipped — generation already in progress for this chat");
        return false;
      }
      useChatStore.getState().setAbortController(chatId, abortController);
      const isIllustratorOnlyRetry =
        agentTypes.length > 0 && agentTypes.every((agentType) => agentType === "illustrator");
      const isTrackerRetry = agentTypes.some(
        (agentType) => isBuiltInTrackerAgentType(agentType) || !isBuiltInAgentType(agentType),
      );
      setProcessingRun(agentProcessingRunId, true, chatId);
      if (options?.trackerBackfill) useTrackerBackfillStore.getState().setRun(chatId, null);
      if (isTrackerRetry) {
        useGameStateStore.getState().setRefreshingChat(chatId);
        // The retry reads the tracker when it ends. The last reply's own read must not end the reload first.
        pendingVisibleGameStateRefreshes.delete(chatId);
      }
      clearFailedAgentTypes(chatId);
      if (isActiveChat()) clearThoughtBubbles();
      // As in generate: read after this run's own clear.
      const thinkingClears = useAgentStore.getState().thinkingClears;
      let hasError = false;
      let imagePromptReviewRequested = false;
      let imagePromptReviewLost = false;
      let customLorebookBackfillEmpty = false;
      let finished = false;
      const reportStoppedBackfill = () => {
        const saving = useTrackerBackfillStore.getState().runs[chatId]?.saving;
        toast.info(translate(saving ? "chat.trackers.backfill.stoppedSaving" : "chat.trackers.backfill.stopped"));
      };

      try {
        const flushPatch = useGameStateStore.getState().flushPatch;
        if (flushPatch) {
          try {
            await flushPatch();
          } catch (error) {
            throw new Error(translate("generation.saveEditsFailed"), { cause: error });
          }
        }

        await waitForPendingChatMetadataSaves(chatId);
        const currentBackground = getActiveChatBackgroundForGeneration(chatId);

        let agentResultCount = 0;
        let trackerPatchCount = 0;
        let wardrobeChangeReceived = false;
        let spriteChangeReceived = false;
        // A painted background (Gallery → Background) ends with "Background generated.", not the agent retry notice.
        let generatedBackground: string | null = null;
        let retryAgentEventGenerationId: string | null = null;
        const failedRetryFailures: Array<ReturnType<typeof toAgentFailure>> = [];
        const retryDebugMode = useUIStore.getState().debugMode;
        const retryMusicPlayerSource = useUIStore.getState().musicPlayerSource;
        for await (const event of api.streamEvents(
          "/generate/retry-agents",
          {
            chatId,
            agentTypes,
            ...(currentBackground !== undefined ? { currentBackground } : {}),
            streaming: useUIStore.getState().enableStreaming,
            debugMode: retryDebugMode,
            queueImageGenerationRequests: useUIStore.getState().queueImageGenerationRequests,
            reviewImagePromptsBeforeSend: useUIStore.getState().reviewImagePromptsBeforeSend,
            ...(options?.agentPromptTemplateIds ? { agentPromptTemplateIds: options.agentPromptTemplateIds } : {}),
            ...(options?.illustratorPromptReviewOverride
              ? { illustratorPromptReviewOverride: options.illustratorPromptReviewOverride }
              : {}),
            ...(options?.illustratorRetryTargets ? { illustratorRetryTargets: options.illustratorRetryTargets } : {}),
            ...(options?.illustratorStillOnly ? { illustratorStillOnly: true } : {}),
            ...(options?.illustratorMessageRange ? { illustratorMessageRange: options.illustratorMessageRange } : {}),
            ...(options?.illustratorRequest ? { illustratorRequest: options.illustratorRequest } : {}),
            ...(options?.illustratorCharacterNames?.length
              ? { illustratorCharacterNames: options.illustratorCharacterNames }
              : {}),
            ...(options?.forceImageGeneration ? { forceImageGeneration: true } : {}),
            ...(options?.cyoaGuidance ? { cyoaGuidance: options.cyoaGuidance } : {}),
            ...(options?.trackerBackfill ? { trackerBackfill: options.trackerBackfill } : {}),
            musicPlayerEnabled: useUIStore.getState().musicPlayerEnabled,
            musicPlayerSource: retryMusicPlayerSource,
            lorebookKeeperBackfill: options?.lorebookKeeperBackfill === true,
            customLorebookBackfill: options?.customLorebookBackfill === true,
            ...(options?.forMessageId ? { forMessageId: options.forMessageId } : {}),
            ...(options?.secretPlotRerollMode ? { secretPlotRerollMode: options.secretPlotRerollMode } : {}),
          },
          abortController.signal,
        )) {
          switch (event.type) {
            case "agent_warning": {
              showAgentWarning(event.data, chatId);
              break;
            }
            case "tracker_backfill_progress": {
              useTrackerBackfillStore.getState().setRun(chatId, event.data as TrackerBackfillStep);
              break;
            }
            case "custom_lorebook_backfill_empty": {
              customLorebookBackfillEmpty = true;
              toast.info(translate("ui.chat.customAgentBackfill.noMessagesRemain"));
              break;
            }

            case "agent_result": {
              const result = event.data as AgentResultEventPayload;
              if (result.chatId && result.chatId !== chatId) break;
              if (result.generationId) {
                if (retryAgentEventGenerationId && retryAgentEventGenerationId !== result.generationId) break;
                retryAgentEventGenerationId ??= result.generationId;
              }
              const ownsVisibleSwipe = agentResultMatchesVisibleSwipe(getShownCachedMessages(qc, chatId), result);
              if (!ownsVisibleSwipe) {
                console.debug(
                  `[Retry Agent] Skipped ${result.agentName} (${result.agentType}): reply ${result.messageId} swipe ${result.swipeIndex} is not on screen`,
                );
              }
              const shouldApplyVisibleResult = isActiveChat() && ownsVisibleSwipe;
              agentResultCount += 1;

              if (retryDebugMode) {
                if (result.success) {
                  console.warn(
                    `[Retry Agent] ✓ ${result.agentName} (${result.agentType}) — ${(result.durationMs / 1000).toFixed(1)}s`,
                    result.data,
                  );
                } else {
                  console.warn(
                    `[Retry Agent] ✗ ${result.agentName} (${result.agentType}) — ${result.error ?? "unknown error"}`,
                    result.data,
                  );
                }
              }

              if (result.success) {
                qc.invalidateQueries({ queryKey: agentKeys.customRuns(chatId) });
                if (result.resultType === "sprite_change") {
                  spriteChangeReceived = true;
                  qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
                }
                if (result.resultType === "spotify_control") {
                  qc.invalidateQueries({ queryKey: spotifyKeys.player });
                }
              }

              if (shouldApplyVisibleResult) {
                addResult(
                  result.agentType,
                  {
                    agentId: result.agentType,
                    agentType: result.agentType,
                    type: result.resultType as any,
                    data: result.data,
                    tokensUsed: result.tokensUsed ?? 0,
                    durationMs: result.durationMs,
                    success: result.success,
                    error: result.error,
                    messageId: result.messageId ?? null,
                  },
                  { chatId, agentName: result.agentName },
                );
              }
              const writeApproval = result.success
                ? readAgentWriteApprovalProposal(
                    result.data,
                    {
                      chatId,
                      agentType: result.agentType,
                      agentName: result.agentName,
                    },
                    result.resultType,
                  )
                : null;
              if (
                writeApproval &&
                shouldQueueAgentWriteApproval({
                  isActiveChat: isActiveChat(),
                  ownsVisibleSwipe,
                  backfill: options?.customLorebookBackfill === true || options?.lorebookKeeperBackfill === true,
                })
              ) {
                enqueuePendingAgentWriteApproval(createPendingAgentWriteApproval(writeApproval));
                useUIStore.getState().openModal("agent-write-approval");
              }
              if (result.success && result.resultType === "character_card_update") {
                buildPendingCardUpdates(qc, chatId, result.agentType, result.agentName, result.data)
                  .then((pendingEntries) => {
                    if (pendingEntries.length > 0) {
                      for (const pending of pendingEntries) {
                        enqueuePendingCardUpdate(pending);
                      }
                      if (
                        isActiveChat() &&
                        agentResultMatchesVisibleSwipe(getShownCachedMessages(qc, chatId), result)
                      ) {
                        useUIStore.getState().openModal("character-card-update");
                      }
                    }
                  })
                  .catch((err) => console.warn("[Agent] Failed to build card update entry:", err));
              }
              const bubble = result.success
                ? (formatAgentBubble(result.agentType, result.agentName, result.data) ??
                  formatRetryAgentActivityBubble(result, isTrackerRetry))
                : null;
              if (shouldApplyVisibleResult && bubble) addThoughtBubble(result.agentType, result.agentName, bubble);

              if (result.success && result.data) {
                if (result.agentType === "echo-chamber") {
                  const d = result.data as Record<string, unknown>;
                  if (shouldApplyVisibleResult) enqueueEchoMessages(d.reactions);
                }
                // CYOA re-roll: push the freshly generated choices into the store
                // so the buttons in CyoaChoices.tsx swap in immediately.
                if (result.agentType === "cyoa") {
                  const d = result.data as Record<string, unknown>;
                  const choices = (d.choices as Array<{ label: string; text: string }>) ?? [];
                  if (shouldApplyVisibleResult) setCyoaChoices(choices, chatId);
                }
                // YouTube re-pick: drive the in-app player with the fresh intent.
                if (result.resultType === "youtube_control" && shouldApplyVisibleResult) {
                  const d = result.data as Record<string, unknown>;
                  const action = d.action as string;
                  if (typeof d.volume === "number" && Number.isFinite(d.volume)) {
                    setYoutubeVolume(Math.max(0, Math.min(100, d.volume)));
                  }
                  if (action === "play" && typeof d.searchQuery === "string" && d.searchQuery.trim()) {
                    setYoutubePlay({ searchQuery: d.searchQuery.trim(), mood: (d.mood as string) ?? "" });
                  }
                }
                if (result.resultType === "local_music_control" && shouldApplyVisibleResult) {
                  const d = result.data as Record<string, unknown>;
                  deliverMusicDjControl(retryMusicPlayerSource, useUIStore.getState().musicPlayerSource, d, () => {
                    const action = d.action as string;
                    if (typeof d.volume === "number" && Number.isFinite(d.volume)) {
                      setLocalMusicVolume(Math.max(0, Math.min(100, d.volume)));
                    }
                    const path = typeof d.path === "string" ? d.path.trim() : "";
                    if (action === "play" && path) {
                      const trackName = typeof d.trackName === "string" ? d.trackName.trim() : "";
                      const fallbackTitle =
                        path
                          .split("/")
                          .pop()
                          ?.replace(/\.[^.]+$/, "")
                          .replace(/[-_]+/g, " ") || translate("generation.music.localTrack");
                      setLocalMusicPlay({
                        path,
                        title: trackName || fallbackTitle,
                        mood: (d.mood as string) ?? "",
                      });
                    }
                  });
                }
                if (result.resultType === "background_change" && shouldApplyVisibleResult) {
                  const bg = result.data as { chosen?: string | null; generated?: boolean };
                  if (bg.chosen) {
                    applyAgentBackgroundChoice(bg.chosen);
                    // A pinned place saves its "why" note without a metadata_patch event.
                    void qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
                  }
                  if (bg.generated) {
                    qc.invalidateQueries({ queryKey: backgroundKeys.all });
                    if (bg.chosen) generatedBackground = bg.chosen;
                  }
                }
                // Apply quest updates directly so the widget updates immediately
                if (result.agentType === "quest" && shouldApplyVisibleResult) {
                  const qd = result.data as Record<string, unknown>;
                  const updates = Array.isArray(qd.updates) ? qd.updates : [];
                  if (updates.length > 0) {
                    const cur = useGameStateStore.getState().current;
                    const existing = cur?.playerStats ?? {
                      stats: [],
                      attributes: null,
                      skills: {},
                      inventory: [],
                      activeQuests: [],
                      status: "",
                    };
                    const questMerge = applyQuestUpdatesToPlayerStats(existing, updates);
                    applyGameStatePatchToStore(chatId, { playerStats: questMerge.playerStats });
                  }
                }
              }
              if (!result.success && result.error) {
                hasError = true;
                const failure = toAgentFailure(result);
                failedRetryFailures.push(failure);
                setFailedAgentFailures(failedRetryFailures, chatId);
                showAgentFailuresError([failure], () => {
                  void retryAgentsRef.current?.(
                    chatId,
                    [failure.agentType],
                    withIllustratorFailureTargets(options, [failure]),
                  );
                });
              }
              break;
            }
            case "agent_debug": {
              if (!useUIStore.getState().debugMode) break;
              const agentCall = event.data as AgentCallDebugEvent;
              addDebugEntry({ phase: "agent_call", agentCall });
              useAgentStore.getState().addAgentThinking(chatId, agentProcessingRunId, agentCall, thinkingClears);
              break;
            }
            case "agent_progress": {
              useAgentStore
                .getState()
                .updateTaskProgress(chatId, agentProcessingRunId, event.data as AgentTaskProgress);
              break;
            }
            case "agents_retry_failed": {
              hasError = true;
              const failedList = event.data as Array<{
                agentType: string;
                agentName?: string | null;
                error: string | null;
              }>;
              const failures = failedList.map(toAgentFailure);
              setFailedAgentFailures(failures, chatId);
              showAgentFailuresError(failures, () => {
                void retryAgentsRef.current?.(
                  chatId,
                  failures.map((failure) => failure.agentType),
                  withIllustratorFailureTargets(options, failures),
                );
              });
              break;
            }
            case "game_state":
            case "game_state_patch": {
              const patch = event.data as Record<string, unknown>;
              if (retryDebugMode) console.warn(`[Retry] ${event.type} received:`, patch);
              if (patch && Object.keys(patch).length > 0) trackerPatchCount += 1;
              if (!isActiveChat()) break;
              discardPendingGameStatePatch(chatId);
              applyGameStatePatchToStore(chatId, patch);
              break;
            }
            case "wardrobe_changed": {
              // The chat's Wardrobe pick moved: reload the chat so the sprites follow the new outfit's folder.
              void qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
              wardrobeChangeReceived = true;
              if (isActiveChat()) showWardrobeChanges(event.data);
              break;
            }
            case "turn_game_state_patch": {
              const turnGameType = (event.data as { gameType?: string } | null)?.gameType;
              if (turnGameType) {
                dispatchCapabilityClientEvent({ packageId: turnGameType, type: event.type, chatId, data: event.data });
              }
              break;
            }
            case "metadata_patch": {
              // The retry route emits this and this switch had no case for it, so a metadata write on
              // a retried turn never reached the package until the chat was reopened. Load-bearing
              // for GM state verbs (#5798): props re-delivery after the refetch IS the delivery
              // mechanism — there is no second event carrying the value.
              qc.invalidateQueries({ queryKey: chatKeys.detail(chatId) });
              qc.invalidateQueries({ queryKey: lorebookKeys.active(chatId) });
              break;
            }
            case "gm_verb": {
              // GM verbs do not run on the agents-retry route today. The case is here anyway so the
              // next wiring does not have to rediscover that this switch is a twin of the main one.
              const verbEvent = event.data as { packageId?: string } | null;
              if (verbEvent?.packageId) {
                dispatchCapabilityClientEvent({
                  packageId: verbEvent.packageId,
                  type: event.type,
                  chatId,
                  data: event.data,
                });
              }
              break;
            }
            case "game_map_update": {
              const map = event.data as GameMap | null;
              if (map) applyGameMapUpdate(qc, chatId, map);
              break;
            }
            case "agent_write_proposal": {
              const proposal = readAgentWriteApprovalProposal(event.data, { chatId });
              if (proposal) {
                enqueuePendingAgentWriteApproval(createPendingAgentWriteApproval(proposal));
                if (isActiveChat()) useUIStore.getState().openModal("agent-write-approval");
              }
              break;
            }
            case "illustration": {
              recordClientRuntimeEvent("image-arrived");
              const illData = event.data as { galleryId?: unknown };
              if (typeof illData.galleryId === "string") options?.onIllustration?.(illData.galleryId);
              // Refresh messages so the illustration attachment appears
              if (isActiveChat()) {
                qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
                qc.invalidateQueries({ queryKey: galleryKeys.chat(chatId) });
              }
              break;
            }
            case "illustration_queued": {
              if (isActiveChat()) showIllustratorReasonToast(event.data);
              if (isIllustratorOnlyRetry) {
                useChatStore.getState().setBackgroundIllustration(chatId, true);
              }
              break;
            }
            // A re-run Illustrator in Pictures and clips or Clips only makes a clip, as a fresh reply does.
            case "video": {
              const videoData = event.data as { characterName: string; messageId: string | null };
              toast(
                videoData.messageId
                  ? translate("generation.video.sent", { name: videoData.characterName })
                  : translate("ui.chat.chatarea.videoSavedToGalleryOnly"),
              );
              void qc.invalidateQueries({ queryKey: galleryKeys.sceneVideos(chatId) });
              // Also when the user moved to another chat meanwhile: an inactive query is only marked stale.
              void qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
              break;
            }
            case "video_error": {
              const errData = event.data as { error: string };
              console.warn("[video] Generation failed:", errData.error);
              // The retry made no clip, so it must not end with a success notice.
              hasError = true;
              toast.error(translate("generation.video.failed", { error: errData.error }));
              break;
            }
            case "image_prompt_review": {
              imagePromptReviewRequested = true;
              // The open chat takes the review. One for a chat that was left goes nowhere, so its picture never comes.
              const taken = !window.dispatchEvent(
                new CustomEvent("marinara:image-prompt-review", {
                  cancelable: true,
                  detail: {
                    ...(event.data as Record<string, unknown>),
                    illustratorMessageRange: options?.illustratorMessageRange,
                    ...(options?.illustratorStillOnly ? { illustratorStillOnly: true } : {}),
                  },
                }),
              );
              if (taken) options?.onPromptReview?.();
              else imagePromptReviewLost = true;
              break;
            }
            case "agent_error": {
              const errData = event.data as {
                agentType: string;
                agentName?: string | null;
                error: string;
                retryTarget?: unknown;
                code?: unknown;
              };
              hasError = true;
              const failure = toAgentFailure(errData);
              const mergedFailures = mergeAgentFailures(failedRetryFailures, [failure]);
              failedRetryFailures.splice(0, failedRetryFailures.length, ...mergedFailures);
              setFailedAgentFailures(failedRetryFailures, chatId);
              showAgentFailuresError(
                [failure],
                () => {
                  void retryAgentsRef.current?.(
                    chatId,
                    [failure.agentType],
                    withIllustratorFailureTargets(options, [failure]),
                  );
                },
                errData.code,
              );
              break;
            }
            case "error": {
              hasError = true;
              const unread = event.trackerBackfill as { from: number; to: number; reason: string } | undefined;
              showError(
                unread
                  ? translate("chat.trackers.backfill.failed", unread)
                  : (event.data as string) || translate("generation.agentRetry.failed"),
              );
              break;
            }
            case "done": {
              finished = true;
              if (spriteChangeReceived) {
                qc.invalidateQueries({ queryKey: chatKeys.messages(chatId) });
              }
              break;
            }
          }
        }
        if (!hasError) {
          // Only clear an "open-agent" error for one of the agent types THIS retry just
          // succeeded on - a live "Generate reply" or connection-test error from somewhere
          // else must survive a successful agent retry.
          const current = useUIStore.getState().lastAppError;
          if (current?.retry?.kind === "open-agent" && agentTypes.includes(current.retry.id)) {
            useUIStore.getState().setLastAppError(null);
          }
        }
        if (!hasError && !imagePromptReviewRequested) {
          const notice =
            options?.trackerBackfill && !finished && !customLorebookBackfillEmpty
              ? null
              : agentRetryNotice({
                  customLorebookBackfillEmpty,
                  lorebookKeeperBackfill: !!options?.lorebookKeeperBackfill,
                  customLorebookBackfill: !!options?.customLorebookBackfill,
                  agentResultCount,
                  trackerBackfill: !!options?.trackerBackfill,
                  isTrackerRetry,
                  trackerPatchCount,
                  wardrobeChangeReceived,
                  generatedBackground,
                });
          if (options?.trackerBackfill && !finished && !customLorebookBackfillEmpty) reportStoppedBackfill();
          else if (notice?.tone === "background") notifyGeneratedBackground(notice.chosen);
          else if (notice) {
            const message = translate(notice.message);
            if (notice.tone === "warning") toast.warning(message);
            else toast.success(message);
          }
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          if (options?.trackerBackfill) reportStoppedBackfill();
          return false;
        }
        hasError = true;
        // The cause goes to the console only: it can be a technical text, such as the one of a failed tracker save.
        console.error("[Agents] Retry failed:", error);
        showError(error instanceof Error ? error.message : translate("generation.agentRetry.failed"));
      } finally {
        // A portrait waiting on the tracker must merge into the retry's final snapshot. Releasing it
        // before this read finishes lets the old picture replace the edit while its PATCH is queued.
        if (shouldRefreshGameStateAfterGeneration(qc, chatId)) {
          const refresh = refreshVisibleGameStateAfterGeneration(chatId, { fresh: isTrackerRetry });
          if (isTrackerRetry) await refresh;
        }
        const stillOwner = useChatStore.getState().abortControllers.get(chatId) === abortController;
        setProcessingRun(agentProcessingRunId, false, chatId);
        if (options?.trackerBackfill) useTrackerBackfillStore.getState().endRun(chatId);
        if (stillOwner) {
          useChatStore.getState().setAbortController(chatId, null);
          useChatStore.getState().setBackgroundIllustration(chatId, false);
          // Coming back to the chat during the run showed it as streaming.
          if (useChatStore.getState().streamingChatId === chatId) useChatStore.getState().setStreaming(false);
        }
        if (isTrackerRetry) useGameStateStore.getState().clearRefreshingChat(chatId);
        if (hasError && isActiveChat()) {
          void refreshMessagesAuthoritatively(qc, chatId);
        }
      }
      // A still-only picture waiting for prompt review isn't drawn yet; the review's Continue animates it.
      return (
        !hasError &&
        !imagePromptReviewLost &&
        !(options?.illustratorStillOnly && imagePromptReviewRequested) &&
        !(options?.trackerBackfill && !finished)
      );
    },
    [
      addResult,
      addDebugEntry,
      addThoughtBubble,
      enqueueEchoMessages,
      enqueuePendingCardUpdate,
      enqueuePendingAgentWriteApproval,
      clearFailedAgentTypes,
      clearThoughtBubbles,
      setCyoaChoices,
      setYoutubePlay,
      setYoutubeVolume,
      setLocalMusicPlay,
      setLocalMusicVolume,
      setFailedAgentFailures,
      setProcessingRun,
      qc,
    ],
  );

  retryAgentsRef.current = retryAgents;

  return { generate, retryAgents };
}

/**
 * Format agent result data into a human-readable thought bubble string.
 * Every branch returns a string describing the outcome (failure, no-op, or completion).
 */
function formatRetryAgentActivityBubble(result: { data?: unknown }, isTrackerRetry: boolean): string | null {
  if (result.data && typeof result.data === "object" && (result.data as { parseError?: unknown }).parseError === true) {
    return translate("generation.agentBubble.invalidJson");
  }
  if (isTrackerRetry) {
    return translate("generation.agentBubble.noTrackerChanges");
  }
  return translate("generation.agentBubble.completed");
}

function selectedLoreText(selected: number, candidates: number | null): string {
  return candidates === null
    ? translate("generation.agentBubble.loreSelected", { count: selected })
    : translate("generation.agentBubble.loreSelectedOf", { selected, count: candidates });
}

function formatAgentBubble(agentType: string, agentName: string, data: unknown): string | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  if (d.parseError === true) {
    return translate("generation.agentBubble.invalidJson");
  }
  if (d.requiresApproval === true) {
    return translate("generation.agentBubble.proposedUpdateForReview", { name: agentName });
  }

  switch (agentType) {
    case "continuity": {
      if (d.editNeeded === false) return `✅ ${translate("generation.agentBubble.noEditsNeeded")}`;
      const changes = (d.changes as any[]) ?? [];
      if (changes.length) return changes.map((c: any) => `🧭 ${c.description}`).join("\n");
      const text = d.text as string;
      if (text) {
        const trimmed = text.trim();
        const preview = trimmed.length > 120 ? trimmed.slice(0, 120) + "…" : trimmed;
        return `🧭 ${preview}`;
      }
      const issues = (d.issues as any[]) ?? [];
      if (!issues.length) return null;
      return issues
        .map((i: any) => {
          const description = typeof i.description === "string" ? i.description.trim() : "";
          const suggestion = typeof i.suggestion === "string" ? i.suggestion.trim() : "";
          const detail = suggestion ? `${description} Fix: ${suggestion}` : description;
          return `${i.severity === "error" ? "🔴" : "🟡"} ${detail}`;
        })
        .join("\n");
    }

    case "director": {
      if (d.overarchingArc) return `🎭 ${translate("generation.agentBubble.secretPlotUpdated")}`;
      const text =
        typeof d.direction === "string" ? d.direction.trim() : typeof d.text === "string" ? d.text.trim() : "";
      if (!text) return null;
      return text;
    }

    case "quest": {
      const updates = (d.updates as any[]) ?? [];
      if (!updates.length) return null;
      return updates.map((u: any) => `${u.action === "complete" ? "✅" : "📜"} ${u.questName}`).join("\n");
    }

    case "expression": {
      const expressions = (d.expressions as any[]) ?? [];
      if (!expressions.length) return null;
      return expressions
        .map((e: any) => {
          const t = e.transition && e.transition !== "crossfade" ? ` (${e.transition})` : "";
          return `🎭 ${e.characterName}: ${e.expression}${t}`;
        })
        .join("\n");
    }

    case "world-state": {
      // Compact summary of what changed
      const parts: string[] = [];
      if (d.location) parts.push(`📍 ${d.location}`);
      if (d.time) parts.push(`🕐 ${d.time}`);
      if (d.weather) parts.push(`🌤 ${d.weather}`);
      if (parts.length === 0) return null;
      return parts.join(" · ");
    }

    case "character-tracker": {
      return formatTrackerAgentBubble("character-tracker", d);
    }

    case "background": {
      const chosen = d.chosen as string | null;
      // No listed picture fits the scene, so the agent keeps the current one: say so instead of staying silent.
      if (!chosen) return `🖼️ ${translate("generation.background.kept")}`;
      return `🖼️ ${chosen}`;
    }

    case "echo-chamber": {
      const reactions = normalizeEchoChamberMessages(d.reactions);
      if (!reactions.length) return null;
      return reactions.map((r) => `💬 ${r.characterName}: ${r.reaction}`).join("\n");
    }

    case "spotify": {
      const error = typeof d.error === "string" ? d.error.trim() : "";
      if (error) return `🎵 ${translate("generation.agentBubble.musicFailed", { reason: error })}`;
      if (d.parseError === true) {
        return `🎵 ${translate("generation.agentBubble.musicNoTrack")}`;
      }
      const action = d.action as string;
      const mood = (d.mood as string) ?? "";
      const display = typeof d.display === "string" ? d.display.trim() : "";
      const moodNote = mood ? ` — ${mood}` : "";
      if (action === "none") return `🎵 ${translate("generation.agentBubble.musicKeeps")}${moodNote}`;
      if (action === "play") {
        const localPath = typeof d.path === "string" ? d.path.trim() : "";
        if (localPath) {
          const trackName = typeof d.trackName === "string" ? d.trackName.trim() : "";
          const fallbackTitle =
            localPath
              .split("/")
              .pop()
              ?.replace(/\.[^.]+$/, "")
              .replace(/[-_]+/g, " ") || localPath;
          return `🎵 ${trackName || fallbackTitle}${mood ? ` — ${mood}` : ""}`;
        }
        // Support both array and singular formats
        const trackNames: string[] = Array.isArray(d.trackNames)
          ? (d.trackNames as string[])
          : d.trackName
            ? [d.trackName as string]
            : [];
        if (trackNames.length === 0) {
          if (display) return display;
          const youtubeQuery = typeof d.searchQuery === "string" ? d.searchQuery.trim() : "";
          if (youtubeQuery) return `🎵 ${youtubeQuery}${mood ? ` — ${mood}` : ""}`;
          const queued = typeof d.queued === "number" && Number.isFinite(d.queued) ? d.queued : 0;
          if (queued > 1) {
            return `🎵 ${translate("generation.agentBubble.musicQueuedSpotify", { count: queued })}${moodNote}`;
          }
          return `🎵 ${translate("generation.agentBubble.musicStarted")}${moodNote}`;
        }
        if (trackNames.length === 1) {
          return `🎵 ${trackNames[0]}${mood ? ` — ${mood}` : ""}`;
        }
        const list = trackNames.map((t, i) => `${i + 1}. ${t}`).join("\n");
        return `🎵 ${translate("generation.agentBubble.musicQueued", { count: trackNames.length })}${moodNote}\n${list}`;
      }
      if (action === "volume") {
        return `🔊 ${translate("generation.agentBubble.volume", { percent: d.volume })}${mood ? ` (${mood})` : ""}`;
      }
      return mood ? `🎵 ${mood}` : null;
    }

    case "prose-guardian": {
      if (d.editNeeded === false) return `✅ ${translate("generation.agentBubble.noEditsNeeded")}`;
      const changes = (d.changes as any[]) ?? [];
      if (changes.length) return changes.map((c: any) => `🛡️ ${c.description}`).join("\n");
      const text = d.text as string;
      if (!text) return null;
      const trimmed = text.trim();
      const preview = trimmed.length > 120 ? trimmed.slice(0, 120) + "…" : trimmed;
      return `✍️ ${preview}`;
    }

    case "persona-stats": {
      return formatTrackerAgentBubble("persona-stats", d);
    }

    case "illustrator": {
      const reason = typeof d.reason === "string" ? d.reason.trim() : "";
      const prompt = typeof d.prompt === "string" ? d.prompt.trim() : "";
      const style = typeof d.style === "string" ? d.style.trim() : "";
      const status =
        d.generated === true && typeof d.chosen === "string" && d.chosen.trim()
          ? translate("agents.illustrator.decision.backgroundGenerated")
          : d.shouldGenerate === false
            ? translate("agents.illustrator.decision.skipped")
            : d.shouldGenerate === true && prompt
              ? translate("agents.illustrator.decision.requested")
              : translate("agents.illustrator.decision.invalid");
      return `🎨 ${status}${reason ? ` — ${reason}` : ""}${style ? ` (${style})` : ""}`;
    }

    case "lorebook-keeper": {
      const updates = (d.updates as any[]) ?? [];
      if (!updates.length) return null;
      return updates
        .map(
          (u: any) =>
            `📖 ${translate(u.action === "create" ? "generation.agentBubble.loreNew" : "generation.agentBubble.loreUpdated", { name: u.entryName })}`,
        )
        .join("\n");
    }

    case "knowledge-router": {
      const selectedEntries = Array.isArray(d.selectedEntries)
        ? (d.selectedEntries as Array<Record<string, unknown>>)
        : [];
      const candidateCount =
        typeof d.candidateCount === "number" && Number.isFinite(d.candidateCount) ? d.candidateCount : null;
      if (selectedEntries.length > 0) {
        const names = selectedEntries
          .map((entry) => (typeof entry.name === "string" ? entry.name.trim() : ""))
          .filter(Boolean);
        const list = names.slice(0, 5).join(", ");
        const suffix = names.length > 5 ? ` ${translate("ui.app.banner.more", { count: names.length - 5 })}` : "";
        return `${selectedLoreText(selectedEntries.length, candidateCount)}${list ? `: ${list}${suffix}` : ""}`;
      }
      return selectedLoreText(0, candidateCount);
    }

    case "html": {
      const text = d.text as string;
      return `🎨 ${text || translate("generation.agentBubble.html")}`;
    }

    default:
      return null;
  }
}
