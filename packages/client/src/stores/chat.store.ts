// ──────────────────────────────────────────────
// Zustand Store: Chat Slice
// ──────────────────────────────────────────────
import { clearChatAnnouncements, queueAnnouncement } from "../lib/reply-announcer";
import { translate } from "../localization/i18n";
import { deferChatSwitch } from "../lib/chat-switch-gate";
import { create } from "zustand";
import type { AvatarCrop } from "@marinara-engine/shared";
import { subscribeWithSelector } from "zustand/middleware";
import type {
  Chat,
  ChatMode,
  Message,
  MessageReply,
  ConversationCallSession,
  ConversationPresenceStatus,
  PendingSpatialTransition,
  SpatialDestinationRelation,
} from "@marinara-engine/shared";
import type { CharacterMap, PersonaInfo } from "../components/chat/chat-area.types";
import { api } from "../lib/api-client";
import { readStoredJson, readStoredText, removeStoredValue, writeStoredText } from "../lib/stored-settings";
import { generateClientId } from "../lib/utils";
import { useAgentStore } from "./agent.store";
import { useConversationRevealStore } from "./conversation-reveal.store";
import { useGameStateStore } from "./game-state.store";

const STORAGE_KEY = "marinara-active-chat-id";
const DRAFTS_KEY = "marinara-input-drafts";
const SPATIAL_TRANSITIONS_KEY = "marinara-pending-spatial-transitions";
const NOTIFICATION_AUTODISMISS_MS = 8000;
const CURRENT_INPUT_PRESENCE_IDLE_MS = 150;

let currentInputSnapshot = "";
let currentInputPresenceTimer: ReturnType<typeof setTimeout> | null = null;

/** Read the exact active composer value without subscribing the UI to every keystroke. */
export function getCurrentInputSnapshot(): string {
  return currentInputSnapshot;
}

/** Update the exact active composer value without notifying Zustand subscribers. */
export function updateCurrentInputSnapshot(text: string): void {
  currentInputSnapshot = text;
}

function clearCurrentInputPresenceTimer(): void {
  if (currentInputPresenceTimer === null) return;
  clearTimeout(currentInputPresenceTimer);
  currentInputPresenceTimer = null;
}

type NotificationAvatarCrop = AvatarCrop | null;
type ChatNotificationKind = "message" | "call";
type ChatNotification = {
  chatId: string;
  characterName: string;
  avatarUrl: string | null;
  avatarCrop?: NotificationAvatarCrop;
  kind?: ChatNotificationKind;
  callId?: string | null;
  reason?: string | null;
  count: number;
};

type DelayedCharacterStatus = ConversationPresenceStatus;

export type PendingSpatialTransitionDraft = {
  transition: PendingSpatialTransition;
  destinationName: string;
  relation: SpatialDestinationRelation;
  label?: string;
  status: "ready" | "needs_review";
};

export type DelayedCharacterInfo = {
  name: string;
  status: DelayedCharacterStatus;
  characterIds?: string[];
  characterNames?: string[];
  characterStatuses?: Record<string, DelayedCharacterStatus>;
};

export type ActiveConversationCallSnapshot = {
  session: ConversationCallSession;
  chatName?: string;
  characterMap: CharacterMap;
  chatCharIds: string[];
  personaInfo?: PersonaInfo;
};

/** Read drafts from localStorage so typed input survives reloads, tab closes, and app restarts. */
function loadDrafts(): Map<string, string> {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    if (raw) return new Map(JSON.parse(raw));
    const legacyRaw = sessionStorage.getItem(DRAFTS_KEY);
    if (legacyRaw) {
      localStorage.setItem(DRAFTS_KEY, legacyRaw);
      sessionStorage.removeItem(DRAFTS_KEY);
      return new Map(JSON.parse(legacyRaw));
    }
  } catch {
    // Blocked storage or a damaged entry: start with no drafts.
  }
  return new Map();
}

/**
 * Save one chat's entry in a saved per-chat map, over what is saved now. Another window of the app (the split
 * view's second side, another browser tab) saves its own chats' entries to the same key, so writing this
 * window's whole map would drop the entries it saved since this window loaded.
 */
function saveChatEntry<V>(key: string, chatId: string, value: V | undefined) {
  let saved: Array<[string, V]> = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown;
    if (Array.isArray(parsed)) saved = parsed as Array<[string, V]>;
  } catch {
    /* unreadable: start over */
  }
  const m = new Map(saved);
  if (value === undefined) m.delete(chatId);
  else m.set(chatId, value);
  if (m.size === 0) localStorage.removeItem(key);
  else localStorage.setItem(key, JSON.stringify([...m]));
}

export type InputDraftSaveOptions = { edited?: boolean };

/** Save one chat's draft to localStorage. */
function saveDraft(chatId: string, text: string | undefined) {
  try {
    saveChatEntry(DRAFTS_KEY, chatId, text);
    sessionStorage.removeItem(DRAFTS_KEY);
  } catch {
    // Blocked or full storage: drafts last for this visit only.
  }
}

function loadPendingSpatialTransitions(): Map<string, PendingSpatialTransitionDraft> {
  const parsed = readStoredJson(SPATIAL_TRANSITIONS_KEY);
  if (!Array.isArray(parsed)) return new Map();
  return new Map(
    parsed.filter(
      (entry): entry is [string, PendingSpatialTransitionDraft] =>
        Array.isArray(entry) &&
        typeof entry[0] === "string" &&
        !!entry[1] &&
        typeof entry[1] === "object" &&
        typeof (entry[1] as PendingSpatialTransitionDraft).transition?.commandId === "string" &&
        typeof (entry[1] as PendingSpatialTransitionDraft).transition?.destinationId === "string" &&
        typeof (entry[1] as PendingSpatialTransitionDraft).destinationName === "string",
    ),
  );
}

function savePendingSpatialTransition(chatId: string, draft: PendingSpatialTransitionDraft | undefined) {
  try {
    saveChatEntry(SPATIAL_TRANSITIONS_KEY, chatId, draft);
  } catch {
    /* ignore */
  }
}

/** #10955: each generation request's `stopId`, by the controller that stops it in this tab. */
const generationStopIds = new WeakMap<AbortController, string>();

// A continuation replaces a take even in Conversation, which has no Roleplay continuation stream.
const generationTargets = new WeakMap<AbortController, string>();

export function generationTargetMessageId(controller: AbortController): string | undefined {
  return generationTargets.get(controller);
}

/** The `stopId` for a generation request that `controller` stops; its Stop sends the same id. */
export function generationStopId(controller: AbortController): string {
  let stopId = generationStopIds.get(controller);
  if (!stopId) generationStopIds.set(controller, (stopId = generateClientId()));
  return stopId;
}

/**
 * Stops the chat's generation. With the controller of a request that sent a `stopId`, the Stop names that generation,
 * so one that reaches the server after it ended leaves the chat's next generation running.
 */
export async function abortGenerationForChat(chatId: string, controller?: AbortController): Promise<void> {
  controller?.abort();
  await api.post("/generate/abort", { chatId, stopId: controller && generationStopIds.get(controller) });
}

/** Drops a Conversation reply still waiting out its presence delay, so a reply asked for now can start. */
export async function cancelDelayedReply(chatId: string): Promise<void> {
  const state = useChatStore.getState();
  const controller = state.abortControllers.get(chatId);
  controller?.abort();
  state.setAbortController(chatId, null);
  state.setPerChatDelayed(chatId, null);
  state.setDelayedCharacterInfo(null);
  await abortGenerationForChat(chatId, controller).catch(() => undefined);
}

const notificationAutoDismissTimers = new Map<string, ReturnType<typeof setTimeout>>();

type UnreadCountSources = { server: number; client: number };
type ChatNotificationSources = { server?: ChatNotification; client?: ChatNotification };

const unreadCountSources = new Map<string, UnreadCountSources>();
const chatNotificationSources = new Map<string, ChatNotificationSources>();

function mergedUnreadCount(chatId: string): number {
  const sources = unreadCountSources.get(chatId);
  return sources ? sources.server + sources.client : 0;
}

function mergedChatNotification(chatId: string): ChatNotification | undefined {
  const sources = chatNotificationSources.get(chatId);
  return sources?.client ?? sources?.server;
}

function clearNotificationTimer(chatId: string) {
  const timer = notificationAutoDismissTimers.get(chatId);
  if (!timer) return;
  clearTimeout(timer);
  notificationAutoDismissTimers.delete(chatId);
}

function clearAllNotificationTimers() {
  for (const timer of notificationAutoDismissTimers.values()) {
    clearTimeout(timer);
  }
  notificationAutoDismissTimers.clear();
}

function scheduleNotificationAutoDismiss(chatId: string, getState: () => ChatState) {
  clearNotificationTimer(chatId);
  notificationAutoDismissTimers.set(
    chatId,
    setTimeout(() => {
      clearNotificationTimer(chatId);
      getState().autoDismissNotification(chatId);
    }, NOTIFICATION_AUTODISMISS_MS),
  );
}

type ContinuationStream = { messageId: string; content: string; addNewline: boolean };

interface ChatState {
  activeChatId: string | null;
  activeChat: Chat | null;
  /** Only a newly created untouched chat may be discarded by its setup wizard. */
  pendingNewChatSetups: Record<string, Chat>;
  setPendingNewChatSetup: (chat: Chat) => void;
  clearPendingNewChatSetup: (chatId: string) => void;
  isStreaming: boolean;
  /** The chatId that the current streaming generation belongs to. */
  streamingChatId: string | null;
  /**
   * Per-chat Mari work phase, used to restore the work-status pill when the
   * user switches chats mid-stream. The CustomEvent transport handles the
   * live transitions inside the active chat; this map is the source of truth
   * so the indicator can read the current phase on chat switch.
   *
   * - "thinking" — Mari's reply is streaming (set on first token).
   * - "updating" — Mari's embedded commands are executing (set on
   *   assistant_commands_start).
   * - absent — no Mari work in progress for that chat.
   */
  mariPhaseByChatId: Map<string, "thinking" | "updating">;
  /** Professor Mari's provisional words for the round she is writing; never saved, cleared when it ends. */
  mariDraftByChatId: Map<string, string>;
  streamBuffer: string;
  /** Per-chat stream text for active generations, so switching chats does not lose in-flight UI state. */
  streamBuffers: Map<string, string>;
  /** Original text and target for in-place Roleplay continuations, retained across chat switches. */
  continuationStreams: Map<string, ContinuationStream>;
  /** Persisted assistant row currently represented by each chat's live streaming row. */
  streamedMessageIds: Map<string, string>;
  /** Completed generated replies awaiting their first VN display, including inactive chats. */
  pendingVnReplies: Map<string, Pick<Message, "id" | "activeSwipeIndex" | "content">>;
  thinkingBuffer: string;
  /** Per-chat live thinking text for active generations. */
  thinkingBuffers: Map<string, string>;
  /** Per-chat AbortControllers for active generations — keyed by chatId. */
  abortControllers: Map<string, AbortController>;
  /** Chats whose running generation is answered by a model on this device. Read it with `isOnDeviceModelWriting`. */
  onDeviceModelChatIds: Set<string>;
  /** Chats whose reply is complete while an Illustrator image finishes on the existing SSE tail. */
  backgroundIllustrationChatIds: Set<string>;
  /**
   * Game chats whose narration text is already saved while the rest of the turn
   * finishes. The game stream deliberately stays open past the last narration
   * token — post-processing agents, the message refresh, and scene analysis all
   * run on the same request — so `isStreaming` alone cannot tell "the model is
   * writing" apart from "the model is done and the turn is being assembled".
   */
  narrationSavedChatIds: Set<string>;
  /** When the open chat is regenerating, the ID of the message being regenerated (so streaming shows in-place). */
  regenerateMessageId: string | null;
  /**
   * Per-chat message being regenerated, so a swipe in one chat does not hide another chat's live reply
   * (a chat without a regenerate target shows its stream as a new row) and switching back restores it.
   */
  regenerateMessageIds: Map<string, string>;
  /** During group chat individual mode, the character currently streaming. */
  streamingCharacterId: string | null;
  /** Smart response queues keyed by chatId. */
  responseQueues: Map<string, string[]>;
  /** Character name(s) shown in typing indicator when generation is active. */
  typingCharacterName: string | null;
  /** Human-readable label for the current server-side generation phase (e.g. "Running agents..."). */
  generationPhase: string | null;
  /** Character name + status shown during DND/idle delay (before generation starts). */
  delayedCharacterInfo: DelayedCharacterInfo | null;
  /** Per-chat typing state so switching chats restores the correct indicator. */
  perChatTyping: Map<string, string>;
  /** Per-chat delayed state so switching chats restores the correct indicator. */
  perChatDelayed: Map<string, DelayedCharacterInfo>;
  /** When true, ChatArea should open the settings drawer on next render. */
  shouldOpenSettings: boolean;
  /** When true, ChatArea should show the setup wizard for the newly created chat. */
  shouldOpenWizard: boolean;
  /** When true (and the wizard opens), it should land directly on the Quick Setup shortcut view. */
  shouldOpenWizardInShortcutMode: boolean;
  /** Chat whose setup wizard is open; kept here so the wizard survives ChatArea unmounting behind an editor. */
  setupWizardChatId: string | null;
  /** Pending new-chat mode for first-run connection setup gating. */
  pendingNewChatMode: ChatMode | null;
  /** Where the pending first-run chat was launched, for post-create navigation. */
  pendingNewChatOrigin: "home" | "sidebar" | null;
  /** Per-chat draft input text so typing isn't lost when navigating away. */
  inputDrafts: Map<string, string>;
  replyDrafts: Map<string, MessageReply>;
  /** Per-chat structured movement staged for the next accepted owner turn. */
  pendingSpatialTransitions: Map<string, PendingSpatialTransitionDraft>;
  /** Whether the active composer contains non-whitespace input. */
  hasCurrentInput: boolean;
  /** Per-chat unread message count (from autonomous messages). */
  unreadCounts: Map<string, number>;
  /** Floating notification bubbles — tracks character info for each unread chat. */
  chatNotifications: Map<string, ChatNotification>;
  /** Manually dismissed notification chatIds (won't re-appear until next message). */
  dismissedNotifications: Set<string>;
  /** Pending /goto request — ChatArea fulfils by paginating + scrolling to the target message. Token forces re-fire on identical N. */
  gotoRequest: { chatId: string; messageNumber: number; token: number } | null;
  /** Mounted Conversation call snapshot. Runtime-only so the call can minimize while navigating. */
  activeConversationCall: ActiveConversationCallSnapshot | null;
  /** When true, show the active Conversation call as the full call surface instead of the micro panel. */
  conversationCallExpanded: boolean;
  /** A Mari run failed before the server ever saw it (404/network error), so the server's
   * in-memory workspace status has nothing to show — the top-bar edge needs its own signal. */
  mariClientRunFailed: boolean;

  // Actions
  setMariClientRunFailed: (failed: boolean) => void;
  setActiveChat: (chat: Chat | null) => void;
  setActiveChatId: (id: string | null) => void;
  setStreaming: (streaming: boolean, chatId?: string) => void;
  setStreamedMessageId: (chatId: string, messageId: string | null) => void;
  setContinuationStream: (chatId: string, continuation: ContinuationStream) => void;
  setPendingVnReply: (chatId: string, reply: Pick<Message, "id" | "activeSwipeIndex" | "content"> | null) => void;
  setMariPhase: (chatId: string, phase: "thinking" | "updating" | "idle") => void;
  setMariDraft: (chatId: string, draft: string | null) => void;
  setAbortController: (chatId: string, controller: AbortController | null, targetMessageId?: string) => void;
  /** Whether a model on this device answers the chat's running generation; the generation's end forgets it. */
  setOnDeviceModelWriting: (chatId: string, writing: boolean) => void;
  setBackgroundIllustration: (chatId: string, pending: boolean) => void;
  setNarrationSaved: (chatId: string, saved: boolean) => void;
  stopGeneration: (chatId?: string) => void;
  appendStreamBuffer: (text: string, chatId?: string) => void;
  setStreamBuffer: (text: string, chatId?: string) => void;
  clearStreamBuffer: (chatId?: string) => void;
  appendThinkingBuffer: (text: string, chatId?: string) => void;
  setThinkingBuffer: (text: string, chatId?: string) => void;
  clearThinkingBuffer: (chatId?: string) => void;
  setRegenerateMessageId: (id: string | null, chatId: string) => void;
  setStreamingCharacterId: (id: string | null) => void;
  setResponseQueue: (chatId: string, characterIds: string[]) => void;
  removeFromResponseQueue: (chatId: string, characterId: string) => void;
  completeQueuedResponse: (chatId: string, characterId: string | null | undefined) => void;
  clearResponseQueue: (chatId: string) => void;
  setTypingCharacterName: (name: string | null) => void;
  setGenerationPhase: (phase: string | null) => void;
  setDelayedCharacterInfo: (info: DelayedCharacterInfo | null) => void;
  setPerChatTyping: (chatId: string, name: string | null) => void;
  setPerChatDelayed: (chatId: string, info: DelayedCharacterInfo | null) => void;
  clearPerChatState: (chatId: string) => void;
  setShouldOpenSettings: (v: boolean) => void;
  setShouldOpenWizard: (v: boolean) => void;
  setSetupWizardChatId: (chatId: string | null) => void;
  setShouldOpenWizardInShortcutMode: (v: boolean) => void;
  setPendingNewChatMode: (mode: ChatMode | null, origin?: "home" | "sidebar" | null) => void;
  /** `edited`: the text comes from typing in this window, not from leaving or closing the chat with it shown. */
  setInputDraft: (chatId: string, text: string, options?: InputDraftSaveOptions) => void;
  setReplyDraft: (chatId: string, reply: MessageReply | null) => void;
  clearInputDraft: (chatId: string, options?: InputDraftSaveOptions) => void;
  setPendingSpatialTransition: (chatId: string, draft: PendingSpatialTransitionDraft) => void;
  clearPendingSpatialTransition: (chatId: string, commandId?: string) => void;
  setPendingSpatialTransitionStatus: (chatId: string, status: PendingSpatialTransitionDraft["status"]) => void;
  setCurrentInput: (text: string) => void;
  setCurrentInputPresence: (hasInput: boolean) => void;
  incrementUnread: (chatId: string) => void;
  hydrateUnread: (
    unread: Array<{
      chatId: string;
      count: number;
      characterName: string;
      avatarUrl: string | null;
      avatarCrop?: NotificationAvatarCrop;
    }>,
    knownChatIds?: string[],
  ) => void;
  clearUnread: (chatId: string) => void;
  addNotification: (
    chatId: string,
    characterName: string,
    avatarUrl: string | null,
    avatarCrop?: NotificationAvatarCrop,
  ) => void;
  addCallNotification: (
    chatId: string,
    callId: string,
    characterName: string,
    avatarUrl: string | null,
    avatarCrop?: NotificationAvatarCrop,
    reason?: string | null,
    options?: { showWhenActive?: boolean },
  ) => void;
  autoDismissNotification: (chatId: string) => void;
  dismissNotification: (chatId: string) => void;
  dismissNotifications: (chatIds: string[]) => void;
  requestGotoMessage: (chatId: string, messageNumber: number) => void;
  clearGotoRequest: () => void;
  setActiveConversationCall: (snapshot: ActiveConversationCallSnapshot | null) => void;
  updateActiveConversationCallSession: (session: ConversationCallSession) => void;
  setConversationCallExpanded: (expanded: boolean) => void;
  reset: () => void;
}

/**
 * Whether a model on this device (lib/on-device-model.ts) is writing a reply now, in any chat: from the start of the
 * generation, the wait for its first word included, to its end. The window then draws less, because the model needs
 * the same processor and graphics chip. A reply still waiting out its presence delay has not reached the model yet,
 * and one with only a picture or a clip left is done with it.
 */
export function isOnDeviceModelWriting(
  state: Pick<ChatState, "onDeviceModelChatIds" | "perChatDelayed" | "backgroundIllustrationChatIds">,
): boolean {
  return [...state.onDeviceModelChatIds].some(
    (chatId) => !state.perChatDelayed.has(chatId) && !state.backgroundIllustrationChatIds.has(chatId),
  );
}

export const useChatStore = create<ChatState>()(
  subscribeWithSelector((set, get) => ({
    activeChatId: readStoredText(STORAGE_KEY) || null,
    activeChat: null,
    pendingNewChatSetups: {},
    setPendingNewChatSetup: (chat) =>
      set((state) => ({ pendingNewChatSetups: { ...state.pendingNewChatSetups, [chat.id]: chat } })),
    clearPendingNewChatSetup: (chatId) =>
      set((state) => {
        const drafts = { ...state.pendingNewChatSetups };
        delete drafts[chatId];
        return { pendingNewChatSetups: drafts };
      }),
    isStreaming: false,
    streamingChatId: null,
    mariPhaseByChatId: new Map(),
    mariDraftByChatId: new Map(),
    streamBuffer: "",
    streamBuffers: new Map(),
    continuationStreams: new Map(),
    streamedMessageIds: new Map(),
    pendingVnReplies: new Map(),
    thinkingBuffer: "",
    thinkingBuffers: new Map(),
    abortControllers: new Map(),
    onDeviceModelChatIds: new Set(),
    backgroundIllustrationChatIds: new Set(),
    narrationSavedChatIds: new Set(),
    regenerateMessageId: null,
    regenerateMessageIds: new Map(),
    streamingCharacterId: null,
    responseQueues: new Map(),
    typingCharacterName: null,
    generationPhase: null,
    delayedCharacterInfo: null,
    perChatTyping: new Map(),
    perChatDelayed: new Map(),
    shouldOpenSettings: false,
    shouldOpenWizard: false,
    shouldOpenWizardInShortcutMode: false,
    setupWizardChatId: null,
    pendingNewChatMode: null,
    pendingNewChatOrigin: null,
    inputDrafts: loadDrafts(),
    replyDrafts: new Map(),
    pendingSpatialTransitions: loadPendingSpatialTransitions(),
    hasCurrentInput: false,
    unreadCounts: new Map(),
    chatNotifications: new Map(),
    dismissedNotifications: new Set(),
    gotoRequest: null,
    activeConversationCall: null,
    conversationCallExpanded: false,
    mariClientRunFailed: false,

    setMariClientRunFailed: (failed) => set({ mariClientRunFailed: failed }),
    setActiveChat: (chat) => set({ activeChat: chat }),
    setActiveChatId: (id) => {
      const prev = get().activeChatId;
      // An editor page with unsaved edits (Chat settings' State editor…) asks before the chat changes under it.
      if (id !== prev && deferChatSwitch(() => get().setActiveChatId(id))) return;
      if (id !== prev) {
        // A message jump meant for another chat is dropped, so it never yanks that chat's view later (p5-05).
        if (get().gotoRequest && get().gotoRequest?.chatId !== id) set({ gotoRequest: null });
        currentInputSnapshot = "";
        clearCurrentInputPresenceTimer();
        clearChatAnnouncements();
      }
      // Clear unread for the chat being opened
      if (id) {
        set((state) => {
          const hasUnread = state.unreadCounts.has(id);
          const hasNotif = state.chatNotifications.has(id);
          const hasDismissed = state.dismissedNotifications.has(id);
          if (!hasUnread && !hasNotif && !hasDismissed) return {};
          const m = hasUnread ? new Map(state.unreadCounts) : state.unreadCounts;
          if (hasUnread) {
            unreadCountSources.delete(id);
            m.delete(id);
          }
          const n = hasNotif ? new Map(state.chatNotifications) : state.chatNotifications;
          if (hasNotif) {
            clearNotificationTimer(id);
            chatNotificationSources.delete(id);
            n.delete(id);
          }
          const d = hasDismissed ? new Set(state.dismissedNotifications) : state.dismissedNotifications;
          if (hasDismissed) d.delete(id);
          return { unreadCounts: m, chatNotifications: n, dismissedNotifications: d };
        });
      }
      const activeCall = get().activeConversationCall;
      set({
        activeChatId: id,
        ...(id !== prev && { generationPhase: null, hasCurrentInput: false }),
        ...(!id && { activeChat: null }),
        ...(activeCall ? { conversationCallExpanded: id === activeCall.session.chatId } : {}),
      });
      // Only reset agent + game state when actually switching chats — re-selecting the
      // same chat should not blow away loaded tracker data.
      if (id !== prev) {
        // Clear chat-scoped agent state so suggestions and guided plans cannot leak into another chat.
        useAgentStore.getState().resetForChatChange();
        useGameStateStore.getState().setGameState(null);
        if (id) {
          // Opening a chat is meaningful recency even when the user only reads it.
          // The lightweight touch keeps Home's Continue Chatting shelf in visit order.
          void api.post(`/chats/${encodeURIComponent(id)}/touch`, undefined, { sync: false }).catch(() => undefined);
        }
        // Background is NOT cleared here — it's managed by ChatArea's restore effect.
        // Clearing it would cause a black flash and wipe the background for new chats.
        // Restore per-chat typing/delayed indicators for the newly active chat
        if (id) {
          const {
            perChatTyping,
            perChatDelayed,
            abortControllers,
            streamBuffers,
            thinkingBuffers,
            regenerateMessageIds,
          } = get();
          const typing = perChatTyping.get(id) ?? null;
          const delayed = perChatDelayed.get(id) ?? null;
          // If this chat has an active generation, restore streaming state so the
          // UI shows the typing indicator, stream buffer, and stop button.
          const hasActiveGeneration = abortControllers.has(id);
          set({
            typingCharacterName: typing,
            delayedCharacterInfo: delayed,
            isStreaming: hasActiveGeneration,
            streamingChatId: hasActiveGeneration ? id : null,
            streamBuffer: hasActiveGeneration ? (streamBuffers.get(id) ?? "") : "",
            thinkingBuffer: hasActiveGeneration ? (thinkingBuffers.get(id) ?? "") : "",
            regenerateMessageId: hasActiveGeneration ? (regenerateMessageIds.get(id) ?? null) : null,
          });
        } else {
          set({
            typingCharacterName: null,
            delayedCharacterInfo: null,
            isStreaming: false,
            streamingChatId: null,
            streamBuffer: "",
            thinkingBuffer: "",
            regenerateMessageId: null,
          });
        }
      }
      if (id) writeStoredText(STORAGE_KEY, id);
      else removeStoredValue(STORAGE_KEY);
    },
    setStreaming: (streaming, chatId) =>
      set((state) => {
        const streamedMessageIds = new Map(state.streamedMessageIds);
        const targetChatId = chatId ?? state.streamingChatId;
        if (targetChatId) streamedMessageIds.delete(targetChatId);
        return {
          isStreaming: streaming,
          streamingChatId: streaming ? (chatId ?? null) : null,
          streamedMessageIds,
          ...(!streaming ? { generationPhase: null } : {}),
        };
      }),
    setStreamedMessageId: (chatId, messageId) =>
      set((state) => {
        const next = new Map(state.streamedMessageIds);
        if (messageId) next.set(chatId, messageId);
        else next.delete(chatId);
        return { streamedMessageIds: next };
      }),
    setContinuationStream: (chatId, continuation) =>
      set((state) => ({ continuationStreams: new Map(state.continuationStreams).set(chatId, continuation) })),
    setMariPhase: (chatId, phase) =>
      set((state) => {
        const current = state.mariPhaseByChatId.get(chatId) ?? null;
        if (phase === "idle") {
          if (current === null) return state;
          const next = new Map(state.mariPhaseByChatId);
          next.delete(chatId);
          return { mariPhaseByChatId: next };
        }
        if (current === phase) return state;
        const next = new Map(state.mariPhaseByChatId);
        next.set(chatId, phase);
        return { mariPhaseByChatId: next };
      }),
    setMariDraft: (chatId, draft) =>
      set((state) => {
        if ((state.mariDraftByChatId.get(chatId) ?? null) === (draft || null)) return state;
        const next = new Map(state.mariDraftByChatId);
        if (draft) next.set(chatId, draft);
        else next.delete(chatId);
        return { mariDraftByChatId: next };
      }),
    setPendingVnReply: (chatId, reply) =>
      set((state) => {
        const pendingVnReplies = new Map(state.pendingVnReplies);
        if (reply) pendingVnReplies.set(chatId, reply);
        else pendingVnReplies.delete(chatId);
        return { pendingVnReplies };
      }),
    setAbortController: (chatId, controller, targetMessageId) =>
      set((state) => {
        const abortControllers = new Map(state.abortControllers);
        // Whichever generation ends or starts here, the last one's answer to "is it a model on this device?" is over.
        const onDeviceModelChatIds = new Set(state.onDeviceModelChatIds);
        onDeviceModelChatIds.delete(chatId);
        if (!controller) {
          abortControllers.delete(chatId);
          return { abortControllers, onDeviceModelChatIds };
        }

        if (targetMessageId) generationTargets.set(controller, targetMessageId);
        abortControllers.set(chatId, controller);
        const backgroundIllustrationChatIds = new Set(state.backgroundIllustrationChatIds);
        backgroundIllustrationChatIds.delete(chatId);
        const narrationSavedChatIds = new Set(state.narrationSavedChatIds);
        narrationSavedChatIds.delete(chatId);
        // A new run owns the chat from here: an earlier swipe's target must not outlive it. A swipe sets its own next.
        const regenerateMessageIds = new Map(state.regenerateMessageIds);
        regenerateMessageIds.delete(chatId);
        return {
          abortControllers,
          onDeviceModelChatIds,
          backgroundIllustrationChatIds,
          narrationSavedChatIds,
          regenerateMessageIds,
          ...(state.activeChatId === chatId ? { regenerateMessageId: null } : {}),
        };
      }),
    setOnDeviceModelWriting: (chatId, writing) =>
      set((state) => {
        if (state.onDeviceModelChatIds.has(chatId) === writing) return state;
        const next = new Set(state.onDeviceModelChatIds);
        if (writing) next.add(chatId);
        else next.delete(chatId);
        return { onDeviceModelChatIds: next };
      }),
    setBackgroundIllustration: (chatId, pending) =>
      set((state) => {
        const next = new Set(state.backgroundIllustrationChatIds);
        if (pending) next.add(chatId);
        else next.delete(chatId);
        return { backgroundIllustrationChatIds: next };
      }),
    setNarrationSaved: (chatId, saved) =>
      set((state) => {
        const next = new Set(state.narrationSavedChatIds);
        if (saved) next.add(chatId);
        else next.delete(chatId);
        return { narrationSavedChatIds: next };
      }),
    stopGeneration: (chatId) => {
      const { activeChatId, streamingChatId, abortControllers } = useChatStore.getState();
      const targetIds = chatId
        ? [chatId]
        : activeChatId && abortControllers.has(activeChatId)
          ? [activeChatId]
          : streamingChatId
            ? [streamingChatId]
            : [...abortControllers.keys()];
      for (const targetChatId of new Set(targetIds)) {
        void abortGenerationForChat(targetChatId, abortControllers.get(targetChatId)).catch(() => {
          // The local stream is already cut; telling the server is best-effort.
        });
      }
      // Stop also ends a Conversation reply's lines still showing one by one: the rest shows at once (p11-04).
      for (const targetChatId of new Set([...targetIds, ...(chatId ? [] : activeChatId ? [activeChatId] : [])]))
        useConversationRevealStore.getState().flush(targetChatId);
      // QC Nov 22 AX1: the user pressed Stop; a screen reader hears that the reply stopped.
      if (targetIds.some((id) => abortControllers.has(id))) queueAnnouncement(translate("chat.announce.stopped"));
    },
    appendStreamBuffer: (text, chatId) =>
      set((state) => {
        const targetChatId = chatId ?? state.streamingChatId ?? state.activeChatId ?? "";
        if (!targetChatId) return { streamBuffer: state.streamBuffer + text };
        const nextText = (state.streamBuffers.get(targetChatId) ?? "") + text;
        const buffers = new Map(state.streamBuffers);
        buffers.set(targetChatId, nextText);
        return {
          streamBuffers: buffers,
          ...(state.activeChatId === targetChatId ? { streamBuffer: nextText } : {}),
        };
      }),
    setStreamBuffer: (text, chatId) =>
      set((state) => {
        const targetChatId = chatId ?? state.streamingChatId ?? state.activeChatId ?? "";
        if (!targetChatId) return { streamBuffer: text };
        const buffers = new Map(state.streamBuffers);
        if (text) buffers.set(targetChatId, text);
        else buffers.delete(targetChatId);
        return {
          streamBuffers: buffers,
          ...(state.activeChatId === targetChatId ? { streamBuffer: text } : {}),
        };
      }),
    clearStreamBuffer: (chatId) =>
      set((state) => {
        const targetChatId = chatId ?? state.streamingChatId ?? state.activeChatId ?? "";
        if (!targetChatId) return { streamBuffer: "", streamBuffers: new Map(), continuationStreams: new Map() };
        const buffers = new Map(state.streamBuffers);
        buffers.delete(targetChatId);
        const continuations = new Map(state.continuationStreams);
        continuations.delete(targetChatId);
        return {
          streamBuffers: buffers,
          continuationStreams: continuations,
          ...(state.activeChatId === targetChatId ? { streamBuffer: "" } : {}),
        };
      }),
    appendThinkingBuffer: (text, chatId) =>
      set((state) => {
        const targetChatId = chatId ?? state.streamingChatId ?? state.activeChatId ?? "";
        if (!targetChatId) return { thinkingBuffer: state.thinkingBuffer + text };
        const nextText = (state.thinkingBuffers.get(targetChatId) ?? "") + text;
        const buffers = new Map(state.thinkingBuffers);
        buffers.set(targetChatId, nextText);
        return {
          thinkingBuffers: buffers,
          ...(state.activeChatId === targetChatId ? { thinkingBuffer: nextText } : {}),
        };
      }),
    setThinkingBuffer: (text, chatId) =>
      set((state) => {
        const targetChatId = chatId ?? state.streamingChatId ?? state.activeChatId ?? "";
        if (!targetChatId) return { thinkingBuffer: text };
        const buffers = new Map(state.thinkingBuffers);
        if (text) buffers.set(targetChatId, text);
        else buffers.delete(targetChatId);
        return {
          thinkingBuffers: buffers,
          ...(state.activeChatId === targetChatId ? { thinkingBuffer: text } : {}),
        };
      }),
    clearThinkingBuffer: (chatId) =>
      set((state) => {
        const targetChatId = chatId ?? state.streamingChatId ?? state.activeChatId ?? "";
        if (!targetChatId) return { thinkingBuffer: "", thinkingBuffers: new Map() };
        const buffers = new Map(state.thinkingBuffers);
        buffers.delete(targetChatId);
        return {
          thinkingBuffers: buffers,
          ...(state.activeChatId === targetChatId ? { thinkingBuffer: "" } : {}),
        };
      }),

    setRegenerateMessageId: (id, chatId) =>
      set((state) => {
        const regenerateMessageIds = new Map(state.regenerateMessageIds);
        if (id) regenerateMessageIds.set(chatId, id);
        else regenerateMessageIds.delete(chatId);
        return {
          regenerateMessageIds,
          ...(state.activeChatId === chatId ? { regenerateMessageId: id } : {}),
        };
      }),

    setStreamingCharacterId: (id) => set({ streamingCharacterId: id }),

    setResponseQueue: (chatId, characterIds) =>
      set((state) => {
        const unique = characterIds.filter((id, index) => id && characterIds.indexOf(id) === index);
        const queues = new Map(state.responseQueues);
        if (unique.length > 0) queues.set(chatId, unique);
        else queues.delete(chatId);
        return { responseQueues: queues };
      }),

    removeFromResponseQueue: (chatId, characterId) =>
      set((state) => {
        const current = state.responseQueues.get(chatId) ?? [];
        if (!current.includes(characterId)) return state;
        const nextQueue = current.filter((id) => id !== characterId);
        const queues = new Map(state.responseQueues);
        if (nextQueue.length > 0) queues.set(chatId, nextQueue);
        else queues.delete(chatId);
        return { responseQueues: queues };
      }),

    completeQueuedResponse: (chatId, characterId) =>
      set((state) => {
        if (!characterId) return state;
        const current = state.responseQueues.get(chatId) ?? [];
        if (current[0] !== characterId) return state;
        const queues = new Map(state.responseQueues);
        const nextQueue = current.slice(1);
        if (nextQueue.length > 0) queues.set(chatId, nextQueue);
        else queues.delete(chatId);
        return { responseQueues: queues };
      }),

    clearResponseQueue: (chatId) =>
      set((state) => {
        if (!state.responseQueues.has(chatId)) return state;
        const queues = new Map(state.responseQueues);
        queues.delete(chatId);
        return { responseQueues: queues };
      }),

    setTypingCharacterName: (name) =>
      set((state) => {
        if (state.typingCharacterName === name && state.delayedCharacterInfo === null) return state;
        return { typingCharacterName: name, delayedCharacterInfo: null };
      }),

    setGenerationPhase: (phase) =>
      set((state) => {
        if (state.generationPhase === phase) return state;
        return { generationPhase: phase };
      }),

    setDelayedCharacterInfo: (info) =>
      set((state) => {
        if (state.delayedCharacterInfo === info && state.typingCharacterName === null) return state;
        return { delayedCharacterInfo: info, typingCharacterName: null };
      }),

    setPerChatTyping: (chatId: string, name: string | null) =>
      set((state) => {
        const currentTyping = state.perChatTyping.get(chatId) ?? null;
        if (name === null && currentTyping === null) return state;
        if (name !== null && currentTyping === name && !state.perChatDelayed.has(chatId)) return state;
        const m = new Map(state.perChatTyping);
        if (name) m.set(chatId, name);
        else m.delete(chatId);
        const d = new Map(state.perChatDelayed);
        if (name) d.delete(chatId); // typing clears delayed
        return { perChatTyping: m, perChatDelayed: d };
      }),

    setPerChatDelayed: (chatId: string, info: DelayedCharacterInfo | null) =>
      set((state) => {
        const currentDelayed = state.perChatDelayed.get(chatId) ?? null;
        if (info === null && currentDelayed === null) return state;
        if (info !== null && currentDelayed === info && !state.perChatTyping.has(chatId)) return state;
        const d = new Map(state.perChatDelayed);
        if (info) d.set(chatId, info);
        else d.delete(chatId);
        const t = new Map(state.perChatTyping);
        if (info) t.delete(chatId);
        return { perChatDelayed: d, perChatTyping: t };
      }),

    clearPerChatState: (chatId: string) =>
      set((state) => {
        const t = new Map(state.perChatTyping);
        const d = new Map(state.perChatDelayed);
        const thoughts = new Map(state.thinkingBuffers);
        const narrationSaved = new Set(state.narrationSavedChatIds);
        t.delete(chatId);
        d.delete(chatId);
        thoughts.delete(chatId);
        narrationSaved.delete(chatId);
        return {
          perChatTyping: t,
          perChatDelayed: d,
          thinkingBuffers: thoughts,
          narrationSavedChatIds: narrationSaved,
          ...(state.activeChatId === chatId ? { thinkingBuffer: "" } : {}),
        };
      }),

    setShouldOpenSettings: (v) => set({ shouldOpenSettings: v }),

    setShouldOpenWizard: (v) => set({ shouldOpenWizard: v }),

    setSetupWizardChatId: (chatId) => set({ setupWizardChatId: chatId }),

    setShouldOpenWizardInShortcutMode: (v) => set({ shouldOpenWizardInShortcutMode: v }),

    setPendingNewChatMode: (mode, origin = null) =>
      set({
        pendingNewChatMode: mode,
        pendingNewChatOrigin: mode ? origin : null,
      }),

    setReplyDraft: (chatId, reply) =>
      set((state) => {
        const replyDrafts = new Map(state.replyDrafts);
        if (reply) replyDrafts.set(chatId, reply);
        else replyDrafts.delete(chatId);
        return { replyDrafts };
      }),
    setInputDraft: (chatId, text, options) =>
      set((state) => {
        // Unchanged (a chat switch saves the draft it leaves): keep the map, so the chat list doesn't draw again.
        // Another window on this chat (the split view's other side, another tab) may have saved its own draft
        // since this one last did. Typing here is then the last word, even when it ends where this window last
        // saved (typed and taken back between saves), so it is still written; leaving the chat leaves theirs.
        if ((state.inputDrafts.get(chatId) ?? "") === text) {
          if (options?.edited) saveDraft(chatId, text || undefined);
          return state;
        }
        const m = new Map(state.inputDrafts);
        if (text) m.set(chatId, text);
        else m.delete(chatId);
        saveDraft(chatId, text || undefined);
        return { inputDrafts: m };
      }),
    clearInputDraft: (chatId, options) =>
      set((state) => {
        if (!state.inputDrafts.has(chatId)) {
          // As above: emptying the box here clears another window's newer draft too.
          if (options?.edited) saveDraft(chatId, undefined);
          return state;
        }
        const m = new Map(state.inputDrafts);
        m.delete(chatId);
        saveDraft(chatId, undefined);
        return { inputDrafts: m };
      }),

    setPendingSpatialTransition: (chatId, draft) =>
      set((state) => {
        const m = new Map(state.pendingSpatialTransitions);
        m.set(chatId, draft);
        savePendingSpatialTransition(chatId, draft);
        return { pendingSpatialTransitions: m };
      }),
    clearPendingSpatialTransition: (chatId, commandId) =>
      set((state) => {
        const existing = state.pendingSpatialTransitions.get(chatId);
        if (!existing || (commandId && existing.transition.commandId !== commandId)) return state;
        const m = new Map(state.pendingSpatialTransitions);
        m.delete(chatId);
        savePendingSpatialTransition(chatId, undefined);
        return { pendingSpatialTransitions: m };
      }),
    setPendingSpatialTransitionStatus: (chatId, status) =>
      set((state) => {
        const existing = state.pendingSpatialTransitions.get(chatId);
        if (!existing || existing.status === status) return state;
        const m = new Map(state.pendingSpatialTransitions);
        m.set(chatId, { ...existing, status });
        savePendingSpatialTransition(chatId, { ...existing, status });
        return { pendingSpatialTransitions: m };
      }),

    setCurrentInput: (text) => {
      updateCurrentInputSnapshot(text);
      const hasCurrentInput = text.trim().length > 0;
      clearCurrentInputPresenceTimer();
      if (!hasCurrentInput) {
        set((state) => (state.hasCurrentInput ? { hasCurrentInput: false } : state));
        return;
      }
      if (get().hasCurrentInput) return;
      currentInputPresenceTimer = setTimeout(() => {
        currentInputPresenceTimer = null;
        if (currentInputSnapshot.trim().length > 0) set({ hasCurrentInput: true });
      }, CURRENT_INPUT_PRESENCE_IDLE_MS);
    },
    setCurrentInputPresence: (hasInput) => {
      clearCurrentInputPresenceTimer();
      set((state) => (state.hasCurrentInput === hasInput ? state : { hasCurrentInput: hasInput }));
    },

    incrementUnread: (chatId: string) =>
      set((state) => {
        const sources = unreadCountSources.get(chatId) ?? { server: 0, client: 0 };
        unreadCountSources.set(chatId, { ...sources, client: sources.client + 1 });
        const m = new Map(state.unreadCounts);
        m.set(chatId, mergedUnreadCount(chatId));
        return { unreadCounts: m };
      }),
    hydrateUnread: (unread, knownChatIds) =>
      set((state) => {
        const unreadCounts = new Map(state.unreadCounts);
        const chatNotifications = new Map(state.chatNotifications);
        const serverChatIds = new Set<string>();
        const known = knownChatIds ? new Set(knownChatIds) : null;

        for (const item of unread) {
          if (item.count <= 0 || state.activeChatId === item.chatId) continue;
          serverChatIds.add(item.chatId);
          const previous = unreadCountSources.get(item.chatId) ?? { server: 0, client: 0 };
          const acknowledgedClientCount = Math.max(0, item.count - previous.server);
          unreadCountSources.set(item.chatId, {
            server: item.count,
            client: Math.max(0, previous.client - acknowledgedClientCount),
          });
          unreadCounts.set(item.chatId, mergedUnreadCount(item.chatId));
          if (!state.dismissedNotifications.has(item.chatId)) {
            const sources = chatNotificationSources.get(item.chatId) ?? {};
            sources.server = {
              chatId: item.chatId,
              characterName: item.characterName,
              avatarUrl: item.avatarUrl,
              avatarCrop: item.avatarCrop ?? null,
              kind: "message",
              count: item.count,
            };
            chatNotificationSources.set(item.chatId, sources);
            chatNotifications.set(item.chatId, mergedChatNotification(item.chatId)!);
          }
        }

        if (known) {
          for (const [chatId, sources] of unreadCountSources) {
            if (!known.has(chatId)) {
              unreadCountSources.delete(chatId);
              unreadCounts.delete(chatId);
              continue;
            }
            if (!serverChatIds.has(chatId)) sources.server = 0;
            const count = mergedUnreadCount(chatId);
            if (count > 0) unreadCounts.set(chatId, count);
            else {
              unreadCountSources.delete(chatId);
              unreadCounts.delete(chatId);
            }
          }

          for (const [chatId, sources] of chatNotificationSources) {
            if (!known.has(chatId)) {
              clearNotificationTimer(chatId);
              chatNotificationSources.delete(chatId);
              chatNotifications.delete(chatId);
              continue;
            }
            if (!serverChatIds.has(chatId)) delete sources.server;
            const notification = mergedChatNotification(chatId);
            if (notification) chatNotifications.set(chatId, notification);
            else {
              chatNotificationSources.delete(chatId);
              chatNotifications.delete(chatId);
            }
          }
        }

        return { unreadCounts, chatNotifications };
      }),
    clearUnread: (chatId: string) =>
      set((state) => {
        if (!state.unreadCounts.has(chatId)) return state;
        unreadCountSources.delete(chatId);
        const m = new Map(state.unreadCounts);
        m.delete(chatId);
        return { unreadCounts: m };
      }),
    addNotification: (chatId, characterName, avatarUrl, avatarCrop) =>
      set((state) => {
        // Don't add if this chat is currently active or was dismissed
        if (state.activeChatId === chatId) {
          clearNotificationTimer(chatId);
          return state;
        }
        if (state.dismissedNotifications.has(chatId)) {
          clearNotificationTimer(chatId);
          return state;
        }
        const m = new Map(state.chatNotifications);
        const sources = chatNotificationSources.get(chatId) ?? {};
        const existing = sources.client;
        sources.client = {
          chatId,
          characterName,
          avatarUrl,
          avatarCrop: avatarCrop ?? existing?.avatarCrop ?? null,
          kind: "message",
          count: (existing?.count ?? 0) + 1,
        };
        chatNotificationSources.set(chatId, sources);
        m.set(chatId, sources.client);
        scheduleNotificationAutoDismiss(chatId, get);
        return { chatNotifications: m };
      }),
    addCallNotification: (chatId, callId, characterName, avatarUrl, avatarCrop, reason, options) =>
      set((state) => {
        if (state.activeChatId === chatId && !options?.showWhenActive) {
          clearNotificationTimer(chatId);
          return state;
        }
        clearNotificationTimer(chatId);
        const m = new Map(state.chatNotifications);
        const sources = chatNotificationSources.get(chatId) ?? {};
        sources.client = {
          chatId,
          characterName,
          avatarUrl,
          avatarCrop: avatarCrop ?? null,
          kind: "call",
          callId,
          reason: reason ?? null,
          count: 1,
        };
        chatNotificationSources.set(chatId, sources);
        m.set(chatId, sources.client);
        return { chatNotifications: m };
      }),
    autoDismissNotification: (chatId) =>
      set((state) => {
        clearNotificationTimer(chatId);
        const sources = chatNotificationSources.get(chatId);
        if (!sources?.client) return state;
        delete sources.client;
        const m = new Map(state.chatNotifications);
        const notification = mergedChatNotification(chatId);
        if (notification) m.set(chatId, notification);
        else {
          chatNotificationSources.delete(chatId);
          m.delete(chatId);
        }
        return { chatNotifications: m };
      }),
    dismissNotification: (chatId) =>
      set((state) => {
        clearNotificationTimer(chatId);
        chatNotificationSources.delete(chatId);
        const m = new Map(state.chatNotifications);
        m.delete(chatId);
        const d = new Set(state.dismissedNotifications);
        d.add(chatId);
        return { chatNotifications: m, dismissedNotifications: d };
      }),
    dismissNotifications: (chatIds) =>
      set((state) => {
        if (chatIds.length === 0) return state;
        const m = new Map(state.chatNotifications);
        const d = new Set(state.dismissedNotifications);
        for (const chatId of chatIds) {
          clearNotificationTimer(chatId);
          chatNotificationSources.delete(chatId);
          m.delete(chatId);
          d.add(chatId);
        }
        return { chatNotifications: m, dismissedNotifications: d };
      }),

    requestGotoMessage: (chatId, messageNumber) =>
      set((state) => ({
        gotoRequest: {
          chatId,
          messageNumber,
          token: (state.gotoRequest?.token ?? 0) + 1,
        },
      })),
    clearGotoRequest: () => set({ gotoRequest: null }),

    setActiveConversationCall: (snapshot) =>
      set((state) => {
        if (!snapshot) return { activeConversationCall: null, conversationCallExpanded: false };
        const isNewCall = state.activeConversationCall?.session.id !== snapshot.session.id;
        return {
          activeConversationCall: snapshot,
          ...(isNewCall ? { conversationCallExpanded: state.activeChatId === snapshot.session.chatId } : {}),
        };
      }),

    updateActiveConversationCallSession: (session) =>
      set((state) => {
        if (!state.activeConversationCall || state.activeConversationCall.session.id !== session.id) return state;
        if (state.activeConversationCall.session === session) return state;
        return { activeConversationCall: { ...state.activeConversationCall, session } };
      }),

    setConversationCallExpanded: (expanded) => set({ conversationCallExpanded: expanded }),

    reset: () => {
      unreadCountSources.clear();
      chatNotificationSources.clear();
      const { abortControllers } = useChatStore.getState();
      for (const [chatId, controller] of abortControllers) {
        void abortGenerationForChat(chatId, controller).catch(() => {
          // The local stream is already cut; telling the server is best-effort.
        });
      }
      clearAllNotificationTimers();
      currentInputSnapshot = "";
      clearCurrentInputPresenceTimer();
      set({
        mariDraftByChatId: new Map(),
        activeChatId: null,
        setupWizardChatId: null,
        activeChat: null,
        pendingNewChatSetups: {},
        isStreaming: false,
        streamingChatId: null,
        mariPhaseByChatId: new Map(),
        streamBuffer: "",
        streamBuffers: new Map(),
        continuationStreams: new Map(),
        streamedMessageIds: new Map(),
        pendingVnReplies: new Map(),
        thinkingBuffer: "",
        thinkingBuffers: new Map(),
        abortControllers: new Map(),
        onDeviceModelChatIds: new Set(),
        backgroundIllustrationChatIds: new Set(),
        narrationSavedChatIds: new Set(),
        regenerateMessageId: null,
        regenerateMessageIds: new Map(),
        streamingCharacterId: null,
        responseQueues: new Map(),
        typingCharacterName: null,
        generationPhase: null,
        delayedCharacterInfo: null,
        perChatTyping: new Map(),
        perChatDelayed: new Map(),
        pendingNewChatMode: null,
        pendingNewChatOrigin: null,
        inputDrafts: new Map(),
        replyDrafts: new Map(),
        pendingSpatialTransitions: new Map(),
        hasCurrentInput: false,
        unreadCounts: new Map(),
        chatNotifications: new Map(),
        dismissedNotifications: new Set(),
        gotoRequest: null,
        activeConversationCall: null,
        conversationCallExpanded: false,
        mariClientRunFailed: false,
      });
      try {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(SPATIAL_TRANSITIONS_KEY);
        localStorage.removeItem(DRAFTS_KEY);
        sessionStorage.removeItem(DRAFTS_KEY);
      } catch {
        // Blocked storage: there is nothing to remove.
      }
    },
  })),
);
