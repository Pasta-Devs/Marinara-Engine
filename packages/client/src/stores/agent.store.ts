import { create } from "zustand";
import {
  ECHO_CHAMBER_MESSAGE_LIMIT,
  enqueueEchoChamberMessages,
  normalizeEchoChamberMessages,
  type EchoChamberMessage,
} from "../lib/echo-chamber-queue";
import type {
  AgentCallDebugEvent,
  AgentTaskProgress,
  AgentResult,
  AgentWriteApprovalProposal,
  CharacterCardFieldUpdate,
  MariGuidedPlanStep,
  MariSuggestionChip,
  MariTodoItem,
} from "@marinara-engine/shared";
import type { AgentFailure } from "../lib/agent-failures";

/**
 * A character_card_update result awaiting user confirmation.
 *
 * Character cards are sensitive (they define the character's identity) so
 * the Card Evolution Auditor never writes them automatically — each batch
 * of proposed edits sits here until the user approves or rejects it.
 */
export interface PendingCardUpdate {
  /** Client-generated ID, used as key for dismissal. */
  id: string;
  chatId: string;
  agentType: string;
  characterId: string;
  characterName: string;
  updates: CharacterCardFieldUpdate[];
  agentName: string;
  /** ms since epoch — used for stable ordering. */
  timestamp: number;
}

export interface PendingAgentWriteApproval extends AgentWriteApprovalProposal {
  /** Client-generated ID, used as key for dismissal. */
  id: string;
  /** ms since epoch — used for stable ordering. */
  timestamp: number;
}

export interface AgentDebugEntry {
  phase: string;
  agents?: Array<{
    type: string;
    name: string;
    model: string;
    maxTokens: number;
  }>;
  results?: AgentResult[];
  toolCall?: {
    name: string;
    arguments: string;
    allowed: boolean;
  };
  toolResult?: {
    name: string;
    result: string;
    success: boolean;
  };
  agentCall?: AgentCallDebugEvent;
  batchMaxTokens?: number;
  timestamp: number;
}

function logAgentDebugToBrowserConsole(entry: AgentDebugEntry) {
  const call = entry.agentCall;
  if (!call) {
    console.debug("[Marinara Agent Debug]", entry);
    return;
  }

  const usageParts = [
    call.promptTokens != null ? `prompt ${call.promptTokens}` : null,
    call.completionTokens != null ? `completion ${call.completionTokens}` : null,
    call.reasoningTokens != null ? `reasoning ${call.reasoningTokens}` : null,
    call.totalTokens != null ? `total ${call.totalTokens}` : null,
  ].filter(Boolean);
  const round = call.round != null ? ` round ${call.round}` : "";
  const usage = usageParts.length > 0 ? ` | ${usageParts.join(", ")} tokens` : "";
  const duration = call.durationMs != null ? ` | ${call.durationMs}ms` : "";
  const elapsed = call.elapsedMs != null ? ` | ${call.elapsedMs}ms total` : "";
  const label = `[Marinara Agent Debug] ${call.stage}${round}: ${call.agentName} (${call.agentType}) | ${call.model}${usage}${duration}${elapsed}`;

  console.groupCollapsed(label);
  console.debug("Event", call);
  if (call.messages?.length) console.debug("Messages", call.messages);
  if (call.thinking) console.debug("Thinking", call.thinking);
  if (call.response) console.debug("Response", call.response);
  if (call.batchedAgentTypes?.length) console.debug("Batched agents", call.batchedAgentTypes);
  if (call.tools?.length) console.debug("Tools", call.tools);
  console.groupEnd();
}

/**
 * Stable empties for selectors that hide another chat's failures. A selector that returns a
 * fresh `[]` is a new snapshot on every read, and zustand v5 has no built-in equality check —
 * React then re-renders forever ("Maximum update depth exceeded", minified error #185) as soon
 * as anything else updates the store often, e.g. a background chat streaming.
 */
export const EMPTY_AGENT_TYPES: string[] = [];
export const EMPTY_AGENT_FAILURES: AgentFailure[] = [];

export interface AgentProgressEntry extends AgentTaskProgress {
  chatId: string;
  runId: string;
  startedAt: number;
  receivedAt: number;
  stopped?: boolean;
}

/** One agent call's thinking, from the server's agent_debug events, which come only while Debug mode is on. */
export interface AgentThinkingEntry extends Pick<
  AgentCallDebugEvent,
  "agentId" | "agentName" | "batchedAgentTypes" | "lane" | "round"
> {
  chatId: string;
  runId: string;
  retry: boolean;
  /** Empty when the call sent none. */
  thinking: string;
}

/** What a package reports for one chat on the Agent activity icon: it is working, or it needs attention. */
export interface PackageActivitySignal {
  busy: boolean;
  alert: boolean;
}

/** One finished agent run, as Chat settings > Agents activity lists it. */
export interface AgentRunRecord {
  chatId: string;
  agentType: string;
  agentName: string;
  success: boolean;
  error: string | null;
  durationMs: number;
  tokensUsed: number;
  at: number;
}

interface AgentState {
  taskProgress: AgentProgressEntry[];
  updateTaskProgress: (chatId: string, runId: string, progress: AgentTaskProgress) => void;
  agentThinking: AgentThinkingEntry[];
  /** Goes up each time the thoughts are cleared, so a run that began before that can be told from a new one. */
  thinkingClears: number;
  /**
   * Keeps the thinking of an answered agent call, or of one that failed after thinking. `clearsAtStart` is
   * `thinkingClears` when the call's run began: a run from before the last clear adds nothing more.
   */
  addAgentThinking: (chatId: string, runId: string, call: AgentCallDebugEvent, clearsAtStart: number) => void;
  activeAgents: string[];
  lastResults: Map<string, AgentResult>;
  /** The latest finished agent runs, newest last, for Chat settings > Agents activity (QC panel 6 p11-06). */
  recentRuns: AgentRunRecord[];
  isProcessing: boolean;
  /** Chat IDs with agent work currently in flight. Keeps active-chat UI from flashing for background runs. */
  processingChatIds: string[];
  /** Legacy callers that do not identify an individual agent run. */
  legacyProcessingChatIds: string[];
  legacyGlobalProcessing: boolean;
  /** Generation-scoped runs, kept separate so overlapping Roleplay swipes cannot clear each other. */
  processingRunIdsByChat: Record<string, string[]>;
  /** Agent types that failed even after auto-retry — manual retry available */
  failedAgentTypes: string[];
  /** Chat ID the failed-agent list belongs to. Null means legacy/global failures. */
  failedAgentChatId: string | null;
  /** Rich failure details for the retry UI and troubleshooting copy */
  failedAgentFailures: AgentFailure[];
  /** Agent activity was on screen since the last failure, so its icon drops the failure dot (#7322). */
  failedAgentsSeen: boolean;
  thoughtBubbles: Array<{
    agentId: string;
    agentName: string;
    content: string;
    timestamp: number;
  }>;
  echoMessages: EchoChamberMessage[];
  /** How many echo messages are currently revealed (stagger counter) */
  echoVisibleCount: number;
  /** Baseline: messages at or below this count are shown without stagger */
  echoBaseline: number;
  /** Chat ID whose echo messages have been loaded — prevents redundant fetches across remounts */
  echoLoadedChatId: string | null;
  cyoaChoices: Array<{
    label: string;
    text: string;
  }>;
  cyoaChoicesChatId: string | null;
  mariChips: MariSuggestionChip[];
  mariChipsChatId: string | null;
  /** Her to-do list while a run is going; null when no run has sent one, [] when she cleared it. */
  mariTodos: MariTodoItem[] | null;
  mariTodosChatId: string | null;
  /**
   * A guided-creation plan Mari returned in one call: an ordered list of question+chip
   * steps. The client walks these locally (see recordMariPlanAnswer) with zero further
   * LLM calls until the plan is exhausted and a summary message is sent back to her.
   */
  mariPlan: MariGuidedPlanStep[] | null;
  mariPlanChatId: string | null;
  mariPlanCursor: number;
  mariPlanAnswers: Record<string, string>;
  /** Latest Music DJ YouTube "play" intent. nonce bumps each pick so the player reacts. */
  youtubePlay: { searchQuery: string; mood: string; nonce: number } | null;
  /** Latest Music DJ YouTube volume directive (0-100), independent of track changes. */
  youtubeVolume: number | null;
  /** Latest Music DJ Custom "play" intent. nonce bumps each pick so the player reacts. */
  localMusicPlay: { path: string; title: string; mood: string; nonce: number } | null;
  /** Latest Music DJ Custom volume directive (0-100), independent of track changes. */
  localMusicVolume: number | null;
  pendingCardUpdates: PendingCardUpdate[];
  pendingAgentWriteApprovals: PendingAgentWriteApproval[];
  /** Busy/alert signals packages set for a chat, by chat ID then package ID. A package clears its own. */
  packageActivity: Record<string, Record<string, PackageActivitySignal>>;

  // Actions
  setActiveAgents: (agents: string[]) => void;
  setProcessing: (processing: boolean, chatId?: string | null) => void;
  setProcessingRun: (runId: string, processing: boolean, chatId: string) => void;
  addResult: (agentId: string, result: AgentResult, run?: { chatId: string; agentName?: string }) => void;
  addDebugEntry: (entry: Omit<AgentDebugEntry, "timestamp"> & { timestamp?: number }) => void;
  setFailedAgentTypes: (types: string[], chatId?: string | null) => void;
  setFailedAgentFailures: (failures: AgentFailure[], chatId?: string | null) => void;
  clearFailedAgentTypes: (chatId?: string | null) => void;
  markFailedAgentsSeen: (chatId: string) => void;
  addThoughtBubble: (agentId: string, agentName: string, content: string) => void;
  dismissThoughtBubble: (index: number) => void;
  clearThoughtBubbles: () => void;
  addEchoMessage: (characterName: string, reaction: string) => void;
  enqueueEchoMessages: (reactions: unknown) => void;
  setEchoMessages: (messages: unknown) => void;
  clearEchoMessages: () => void;
  setEchoVisibleCount: (count: number) => void;
  revealNextEchoMessage: () => void;
  setEchoBaseline: (count: number) => void;
  setEchoLoadedChatId: (chatId: string | null) => void;
  setCyoaChoices: (choices: Array<{ label: string; text: string }>, chatId?: string | null) => void;
  clearCyoaChoices: () => void;
  setMariChips: (chatId: string | null, chips: MariSuggestionChip[]) => void;
  clearMariChips: () => void;
  setMariTodos: (chatId: string | null, todos: MariTodoItem[] | null) => void;
  setMariPlan: (chatId: string | null, steps: MariGuidedPlanStep[]) => void;
  /** Records the answer for the current step and advances the cursor. Returns "complete" once past the last step. */
  recordMariPlanAnswer: (fieldKey: string, value: string) => "advanced" | "complete";
  clearMariPlan: () => void;
  setYoutubePlay: (play: { searchQuery: string; mood: string }) => void;
  setYoutubeVolume: (volume: number | null) => void;
  clearYoutube: () => void;
  setLocalMusicPlay: (play: { path: string; title: string; mood: string }) => void;
  setLocalMusicVolume: (volume: number | null) => void;
  clearLocalMusic: () => void;
  enqueuePendingCardUpdate: (entry: PendingCardUpdate) => void;
  dismissPendingCardUpdate: (id: string) => void;
  clearPendingCardUpdates: () => void;
  enqueuePendingAgentWriteApproval: (entry: PendingAgentWriteApproval) => void;
  dismissPendingAgentWriteApproval: (id: string) => void;
  clearPendingAgentWriteApprovals: () => void;
  /** Merges a package's busy/alert signal for a chat; an entry with both false is removed. */
  setPackageActivity: (packageId: string, chatId: string, patch: { busy?: boolean; alert?: boolean }) => void;
  /** Clear chat-scoped Agent state, including Professor Mari's suggestions and guided plan, so they cannot leak into another chat. */
  resetForChatChange: () => void;
  reset: () => void;
}

type AgentDataState = Pick<
  AgentState,
  | "activeAgents"
  | "taskProgress"
  | "agentThinking"
  | "lastResults"
  | "recentRuns"
  | "isProcessing"
  | "processingChatIds"
  | "legacyProcessingChatIds"
  | "legacyGlobalProcessing"
  | "processingRunIdsByChat"
  | "failedAgentTypes"
  | "failedAgentChatId"
  | "failedAgentFailures"
  | "failedAgentsSeen"
  | "thoughtBubbles"
  | "echoMessages"
  | "echoVisibleCount"
  | "echoBaseline"
  | "echoLoadedChatId"
  | "cyoaChoices"
  | "cyoaChoicesChatId"
  | "mariChips"
  | "mariChipsChatId"
  | "mariTodos"
  | "mariTodosChatId"
  | "mariPlan"
  | "mariPlanChatId"
  | "mariPlanCursor"
  | "mariPlanAnswers"
  | "youtubePlay"
  | "youtubeVolume"
  | "localMusicPlay"
  | "localMusicVolume"
  | "pendingCardUpdates"
  | "pendingAgentWriteApprovals"
  | "packageActivity"
>;

function createInitialAgentDataState(): AgentDataState {
  return {
    activeAgents: [],
    lastResults: new Map(),
    recentRuns: [],
    taskProgress: [],
    agentThinking: [],
    isProcessing: false,
    processingChatIds: [],
    legacyProcessingChatIds: [],
    legacyGlobalProcessing: false,
    processingRunIdsByChat: {},
    failedAgentTypes: [],
    failedAgentChatId: null,
    failedAgentFailures: [],
    failedAgentsSeen: false,
    thoughtBubbles: [],
    echoMessages: [],
    echoVisibleCount: 0,
    echoBaseline: 0,
    echoLoadedChatId: null,
    cyoaChoices: [],
    cyoaChoicesChatId: null,
    mariChips: [],
    mariChipsChatId: null,
    mariTodos: null,
    mariTodosChatId: null,
    mariPlan: null,
    mariPlanChatId: null,
    mariPlanCursor: 0,
    mariPlanAnswers: {},
    youtubePlay: null,
    youtubeVolume: null,
    localMusicPlay: null,
    localMusicVolume: null,
    pendingCardUpdates: [],
    pendingAgentWriteApprovals: [],
    packageActivity: {},
  };
}

export const useAgentStore = create<AgentState>((set, get) => ({
  ...createInitialAgentDataState(),
  thinkingClears: 0,

  setActiveAgents: (agents) => set({ activeAgents: agents }),
  updateTaskProgress: (chatId, runId, progress) =>
    set((state) => {
      const previous = state.taskProgress.find(
        (entry) => entry.chatId === chatId && entry.callId === progress.callId && entry.runId === runId,
      );
      if (previous?.stopped) return {};
      const receivedAt = Date.now();
      const entry = {
        ...progress,
        chatId,
        runId,
        receivedAt,
        startedAt: previous?.startedAt ?? receivedAt - progress.elapsedMs,
      };
      return {
        taskProgress: previous
          ? state.taskProgress.map((item) => (item === previous ? entry : item))
          : [...state.taskProgress, entry],
      };
    }),
  // ponytail: held in memory only, so it is gone after a reload; a bounded field on the saved run would keep it.
  addAgentThinking: (chatId, runId, call, clearsAtStart) => {
    if (clearsAtStart !== get().thinkingClears) return;
    if (call.stage !== "response" && call.stage !== "retry_response" && !call.thinking) return;
    const { agentId, agentName, batchedAgentTypes, lane, round, thinking = "" } = call;
    const retry = call.stage === "retry_response" || call.retry === true;
    const entry = { agentId, agentName, batchedAgentTypes, lane, round, thinking, retry, chatId, runId };
    set((s) => ({ agentThinking: [...s.agentThinking, entry].slice(-50) }));
  },
  setProcessing: (processing, chatId = null) =>
    set((s) => {
      if (!chatId) {
        const processingChatIds = Array.from(
          new Set([...s.legacyProcessingChatIds, ...Object.keys(s.processingRunIdsByChat)]),
        );
        return {
          legacyGlobalProcessing: processing,
          isProcessing: processing || processingChatIds.length > 0,
          processingChatIds,
        };
      }

      const legacyProcessingChatIds = processing
        ? s.legacyProcessingChatIds.includes(chatId)
          ? s.legacyProcessingChatIds
          : [...s.legacyProcessingChatIds, chatId]
        : s.legacyProcessingChatIds.filter((id) => id !== chatId);
      const processingChatIds = Array.from(
        new Set([...legacyProcessingChatIds, ...Object.keys(s.processingRunIdsByChat)]),
      );

      return {
        legacyProcessingChatIds,
        processingChatIds,
        isProcessing: s.legacyGlobalProcessing || processingChatIds.length > 0,
      };
    }),
  setProcessingRun: (runId, processing, chatId) =>
    set((s) => {
      const processingRunIdsByChat = { ...s.processingRunIdsByChat };
      const runIds = new Set(processingRunIdsByChat[chatId] ?? []);
      const newRun = processing && !runIds.has(runId);
      if (processing) runIds.add(runId);
      else runIds.delete(runId);
      if (runIds.size > 0) processingRunIdsByChat[chatId] = [...runIds];
      else delete processingRunIdsByChat[chatId];

      const processingChatIds = Array.from(
        new Set([...s.legacyProcessingChatIds, ...Object.keys(processingRunIdsByChat)]),
      );
      const isCurrent = (entry: { chatId: string; runId: string }) =>
        entry.chatId !== chatId || entry.runId === runId || runIds.has(entry.runId);
      return {
        ...(newRun ? { agentThinking: s.agentThinking.filter(isCurrent) } : {}),
        taskProgress: newRun
          ? s.taskProgress.filter(isCurrent)
          : !processing
            ? s.taskProgress.map((entry) =>
                entry.chatId === chatId &&
                entry.runId === runId &&
                !entry.stopped &&
                (entry.stage === "waiting" || entry.stage === "streaming")
                  ? {
                      ...entry,
                      stopped: true,
                      elapsedMs: entry.elapsedMs + Date.now() - entry.receivedAt,
                      receivedAt: Date.now(),
                    }
                  : entry,
              )
            : s.taskProgress,
        processingRunIdsByChat,
        processingChatIds,
        isProcessing: s.legacyGlobalProcessing || processingChatIds.length > 0,
      };
    }),

  addResult: (agentId, result, run) =>
    set((s) => {
      const recentRuns = run
        ? [
            ...s.recentRuns,
            {
              chatId: run.chatId,
              agentType: result.agentType,
              agentName: run.agentName || result.agentType,
              success: result.success,
              error: result.error,
              durationMs: result.durationMs,
              tokensUsed: result.tokensUsed,
              at: Date.now(),
            },
          ].slice(-30)
        : s.recentRuns;
      const results = new Map(s.lastResults);
      results.set(agentId, result);
      // Cap at 50 entries — evict oldest
      if (results.size > 50) {
        const first = results.keys().next().value;
        if (first !== undefined) results.delete(first);
      }
      return { lastResults: results, recentRuns };
    }),

  addDebugEntry: (entry) => {
    const stamped = { ...entry, timestamp: entry.timestamp ?? Date.now() };
    logAgentDebugToBrowserConsole(stamped);
  },

  setFailedAgentTypes: (types, chatId = null) =>
    set({
      failedAgentTypes: types,
      failedAgentChatId: chatId,
      failedAgentFailures: types.map((agentType) => ({
        agentType,
        agentName: agentType,
        error: null,
        reasonLabel: null,
        retryTarget: null,
      })),
      failedAgentsSeen: false,
    }),
  setFailedAgentFailures: (failures, chatId = null) =>
    set({
      failedAgentTypes: Array.from(new Set(failures.map((failure) => failure.agentType))),
      failedAgentChatId: chatId,
      failedAgentFailures: failures,
      failedAgentsSeen: false,
    }),
  clearFailedAgentTypes: (chatId = null) =>
    set((s) => {
      if (chatId && s.failedAgentChatId && s.failedAgentChatId !== chatId) return {};
      return { failedAgentTypes: [], failedAgentChatId: null, failedAgentFailures: [] };
    }),
  markFailedAgentsSeen: (chatId) =>
    set((s) =>
      s.failedAgentsSeen || (s.failedAgentChatId && s.failedAgentChatId !== chatId) ? s : { failedAgentsSeen: true },
    ),

  addThoughtBubble: (agentId, agentName, content) =>
    set((s) => ({
      thoughtBubbles: [...s.thoughtBubbles, { agentId, agentName, content, timestamp: Date.now() }].slice(-50),
    })),

  dismissThoughtBubble: (index) =>
    set((s) => ({
      thoughtBubbles: s.thoughtBubbles.filter((_, i) => i !== index),
    })),

  clearThoughtBubbles: () =>
    set((s) => ({ thoughtBubbles: [], agentThinking: [], thinkingClears: s.thinkingClears + 1 })),

  addEchoMessage: (characterName, reaction) =>
    set((s) => {
      const queued = enqueueEchoChamberMessages(
        {
          messages: s.echoMessages,
          visibleCount: s.echoVisibleCount,
          baseline: s.echoBaseline,
        },
        [{ characterName, reaction }],
      );
      return {
        echoMessages: queued.messages,
        echoVisibleCount: queued.visibleCount,
        echoBaseline: queued.baseline,
      };
    }),

  enqueueEchoMessages: (reactions) =>
    set((s) => {
      const queued = enqueueEchoChamberMessages(
        {
          messages: s.echoMessages,
          visibleCount: s.echoVisibleCount,
          baseline: s.echoBaseline,
        },
        reactions,
      );
      return {
        echoMessages: queued.messages,
        echoVisibleCount: queued.visibleCount,
        echoBaseline: queued.baseline,
      };
    }),

  setEchoMessages: (messages) =>
    set((state) => {
      const nextMessages = normalizeEchoChamberMessages(messages, 0).slice(-ECHO_CHAMBER_MESSAGE_LIMIT);
      return {
        echoMessages: nextMessages,
        echoVisibleCount: Math.min(state.echoVisibleCount, nextMessages.length),
        echoBaseline: Math.min(state.echoBaseline, nextMessages.length),
      };
    }),

  clearEchoMessages: () => set({ echoMessages: [], echoVisibleCount: 0, echoBaseline: 0, echoLoadedChatId: null }),

  setEchoVisibleCount: (count) => set({ echoVisibleCount: count }),
  revealNextEchoMessage: () =>
    set((state) => ({
      echoVisibleCount: Math.min(state.echoVisibleCount + 1, state.echoMessages.length),
    })),
  setEchoBaseline: (count) => set({ echoBaseline: count }),
  setEchoLoadedChatId: (chatId) => set({ echoLoadedChatId: chatId }),

  setCyoaChoices: (choices, chatId = null) => set({ cyoaChoices: choices, cyoaChoicesChatId: chatId }),
  clearCyoaChoices: () => set({ cyoaChoices: [], cyoaChoicesChatId: null }),
  setMariChips: (chatId, chips) => set({ mariChips: chips, mariChipsChatId: chatId }),
  clearMariChips: () => set({ mariChips: [], mariChipsChatId: null }),
  setMariTodos: (chatId, todos) => set({ mariTodos: todos, mariTodosChatId: chatId }),
  setMariPlan: (chatId, steps) =>
    set({ mariPlan: steps, mariPlanChatId: chatId, mariPlanCursor: 0, mariPlanAnswers: {} }),
  recordMariPlanAnswer: (fieldKey, value) => {
    const { mariPlan, mariPlanCursor, mariPlanAnswers } = get();
    const nextAnswers = { ...mariPlanAnswers, [fieldKey]: value };
    const nextCursor = mariPlanCursor + 1;
    if (!mariPlan || nextCursor >= mariPlan.length) {
      set({ mariPlanAnswers: nextAnswers });
      return "complete";
    }
    set({ mariPlanAnswers: nextAnswers, mariPlanCursor: nextCursor });
    return "advanced";
  },
  clearMariPlan: () => set({ mariPlan: null, mariPlanChatId: null, mariPlanCursor: 0, mariPlanAnswers: {} }),

  setYoutubePlay: ({ searchQuery, mood }) =>
    set((s) => ({ youtubePlay: { searchQuery, mood, nonce: (s.youtubePlay?.nonce ?? 0) + 1 } })),
  setYoutubeVolume: (volume) => set({ youtubeVolume: volume }),
  clearYoutube: () => set({ youtubePlay: null, youtubeVolume: null }),
  setLocalMusicPlay: ({ path, title, mood }) =>
    set((s) => ({ localMusicPlay: { path, title, mood, nonce: (s.localMusicPlay?.nonce ?? 0) + 1 } })),
  setLocalMusicVolume: (volume) => set({ localMusicVolume: volume }),
  clearLocalMusic: () => set({ localMusicPlay: null, localMusicVolume: null }),

  enqueuePendingCardUpdate: (entry) =>
    set((s) => ({ pendingCardUpdates: [...s.pendingCardUpdates, entry].slice(-20) })),
  dismissPendingCardUpdate: (id) =>
    set((s) => ({ pendingCardUpdates: s.pendingCardUpdates.filter((e) => e.id !== id) })),
  clearPendingCardUpdates: () => set({ pendingCardUpdates: [] }),
  enqueuePendingAgentWriteApproval: (entry) =>
    set((s) => ({ pendingAgentWriteApprovals: [...s.pendingAgentWriteApprovals, entry].slice(-20) })),
  dismissPendingAgentWriteApproval: (id) =>
    set((s) => ({
      pendingAgentWriteApprovals: s.pendingAgentWriteApprovals.filter((entry) => entry.id !== id),
    })),
  clearPendingAgentWriteApprovals: () => set({ pendingAgentWriteApprovals: [] }),
  setPackageActivity: (packageId, chatId, patch) =>
    set((s) => {
      const previous = s.packageActivity[chatId]?.[packageId];
      const busy = patch?.busy === undefined ? (previous?.busy ?? false) : patch.busy === true;
      const alert = patch?.alert === undefined ? (previous?.alert ?? false) : patch.alert === true;
      if (busy === (previous?.busy ?? false) && alert === (previous?.alert ?? false)) return {};
      const { [chatId]: chatEntries = {}, ...otherChats } = s.packageActivity;
      const { [packageId]: _replaced, ...otherPackages } = chatEntries;
      const nextEntries = busy || alert ? { ...otherPackages, [packageId]: { busy, alert } } : otherPackages;
      return {
        packageActivity: Object.keys(nextEntries).length > 0 ? { ...otherChats, [chatId]: nextEntries } : otherChats,
      };
    }),

  // Package signals are keyed by chat and owned by their package, so a chat change leaves them.
  resetForChatChange: () =>
    set((s) => ({
      ...createInitialAgentDataState(),
      packageActivity: s.packageActivity,
      thinkingClears: s.thinkingClears + 1,
    })),
  reset: () => set((s) => ({ ...createInitialAgentDataState(), thinkingClears: s.thinkingClears + 1 })),
}));

/** How many of the chat's failed agents Agent activity has not shown yet: its icon's failure dot (#7322). */
export function selectUnseenAgentFailureCount(state: AgentState, chatId: string): number {
  if (state.failedAgentsSeen || (state.failedAgentChatId && state.failedAgentChatId !== chatId)) return 0;
  return state.failedAgentTypes.length;
}

const packageSignalFor = (state: AgentState, chatId: string, key: keyof PackageActivitySignal): boolean =>
  Object.values(state.packageActivity[chatId] ?? {}).some((signal) => signal[key]);

/** A package is working on this chat: Agent activity's icon spins. */
export const selectPackageBusy = (state: AgentState, chatId: string): boolean =>
  packageSignalFor(state, chatId, "busy");

/** A package needs attention in this chat: Agent activity's icon shows its dot. */
export const selectPackageAlert = (state: AgentState, chatId: string): boolean =>
  packageSignalFor(state, chatId, "alert");
