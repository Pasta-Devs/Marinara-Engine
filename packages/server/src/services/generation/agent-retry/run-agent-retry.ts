// Retry Agents (#10605): one retry from the chat read to the last result. routes/generate/retry-agents-route.ts checks
// the request and owns the stream.
import type { DB } from "../../../db/connection.js";
import type { ConversationPresenceSkips } from "../../../routes/generate/conversation-presence-runtime.js";
import { logger } from "../../../lib/logger.js";
import {
  DEFAULT_AGENT_TOOLS,
  customAgentHasCapability,
  type AgentCallDebugEvent,
  type AgentContext,
  type AgentResult,
  type ChatMode,
  CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY,
  parseManagedGenerationParameterDefinitions,
  normalizeMusicPlayerSource,
  undoChatVariableChanges,
  type MusicPlayerSource,
  messageSpeakerId,
  NARRATOR_SPEAKER_NAME,
} from "@marinara-engine/shared";
import type { ResolvedAgent } from "../../agents/agent-pipeline.js";
import {
  agentTrackingNotes,
  buildAgentPromptMacroContext,
  effectiveAgentPromptTemplate,
} from "../../agents/agent-executor.js";
import { normalizeChatMacroVariables } from "../../prompt/macro-context.js";
import { DECISION_SETTINGS_KEYS, resolveDecisionBackend } from "../../decision/decision-default.js";
import {
  answerAgentTemplateDecisions,
  latestTurnDecisionId,
  replyDecisionTurnId,
} from "../../decision/prompt-decisions.js";
import type { DecisionMessage } from "../agent-activation-questions.js";
import { createAppSettingsStorage } from "../../storage/app-settings.storage.js";
import { createAgentConcurrencyLimiter } from "../../agents/agent-concurrency.js";
import {
  DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY,
  parseDecisionPromptQuestionLimit,
  readImageAppearanceOverride,
  readImageNegativeTags,
} from "@marinara-engine/shared";
import { createAgentsStorage } from "../../storage/agents.storage.js";
import { getCustomAgentImportPolicy } from "../../agents/custom-agent-import-policy.service.js";
import { createCharactersStorage } from "../../storage/characters.storage.js";
import { createChatsStorage } from "../../storage/chats.storage.js";
import { createConnectionsStorage } from "../../storage/connections.storage.js";
import {
  backgroundAgentStoredValues,
  resolveBackgroundAgentChoice,
  type BackgroundAgentCandidate,
} from "../background-agent-candidates.js";
import { createPromptsStorage } from "../../storage/prompts.storage.js";
import { storyScenesOf } from "../text-rewrite-safety.js";
import { buildDirectorSecretPlotAgent, buildSecretPlotStateFromMemory } from "../director-secret-plot-runtime.js";
import type { GenerationFallbackNotifier } from "../fallback-notification.js";
import {
  IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY,
  IMAGE_NEGATIVE_TAGS_MEMORY_KEY,
  personaEntityId,
} from "../../image/character-prompts.js";
import type { IllustratorPromptReviewOverride } from "../../image/illustrator-prompt-review.js";
import { createGameStateStorage } from "../../storage/game-state.storage.js";
import { createLorebooksStorage } from "../../storage/lorebooks.storage.js";
import { createCustomToolsStorage } from "../../storage/custom-tools.storage.js";
import {
  isMessageHiddenFromAI,
  parseExtra,
  resolveVisibleGameStateAnchor,
} from "../../../routes/generate/generate-route-utils.js";
import { roleplayAgentText } from "../roleplay-commands.js";
import {
  buildHistoricalLorebookKeeperContext,
  CUSTOM_LOREBOOK_BACKFILL_CURSOR_KEY,
  customAgentUsesLorebookBackfill,
  customAgentUsesLorebookReadBehind,
  customLorebookReadBehindRunKey,
  getCustomLorebookBackfillChunk,
  getCustomLorebookBackfillSettings,
  getCustomLorebookReadBehindMessages,
  getLorebookKeeperBackfillTargets,
  getLorebookKeeperSettings,
  tryClaimCustomLorebookReadBehindRun,
} from "../../../routes/generate/lorebook-keeper-utils.js";
import { agentWriteApprovalRequired } from "../../../routes/generate/agent-write-approval.js";
import { resolveLorebookScopeExclusions } from "../../lorebook/game-lorebook-scope.js";
import { LOREBOOK_BACKFILL_MAX_TOOL_ROUNDS } from "../../../config/runtime-config.js";
import { finalizeCapabilityAgentResults } from "../../capability-packages/capability-agent-runtime.service.js";
import { sendSseEvent, type GenerationOutput } from "../../../routes/generate/sse.js";
import {
  completeRequiredSpriteExpressionEntries,
  normalizeRequiredSpriteExpressionIds,
  validateSpriteExpressionEntries,
} from "../../../routes/generate/expression-agent-utils.js";
import { forceImageGenerationScopeError } from "../custom-agent-image-settings.js";
import {
  illustratorAttachesCardAppearance,
  illustratorCaptionMemory,
  resolveIllustratorCharacterPromptInstruction,
  resolveIllustratorPromptStyle,
} from "../illustrator-background-generation.js";
import {
  withManualIllustratorCast,
  withManualIllustratorCastRequest,
} from "../illustrator-manual-prompt-generation.js";
import type { IllustratorRetryTarget } from "../illustrator-retry-targets.js";
import { resolveAgentGenerationTools } from "../tool-resolution-runtime.js";
import { resolveIdentityCharacterScopes } from "../identity-context-runtime.js";
import { parseJsonRecord } from "../../../utils/large-json.js";
import {
  type ResolvedRetryAgent,
  type RetryLorebookEffectStatus,
  isBuiltInAgentType,
  createRetryLorebookReembedder,
  customAgentCanEmitRetryResult,
  markInvalidJsonAgentResult,
  markRetryLorebookResultForApproval,
  resolveRetryAgentWrapFormat,
  resolveRetryAgents,
} from "./retry-agent-resolution.js";
import {
  resolvePersonaContext,
  resolveLorebookKeeperRetryAnchor,
  resolveRetryLorebookGenerationTriggers,
  type RetryAgentPhaseToolInputs,
  resolveRetryAgentPhaseToolInputs,
  buildRetryAgentContext,
  persistRetryMacroVariables,
} from "./retry-agent-context.js";
import {
  executeManualIllustratorPromptRequest,
  retryIllustratorPictureMemory,
  executeRetryBatches,
  persistRetryResults,
  executeLorebookKeeperRetries,
} from "./retry-agent-execution.js";
import { applyRetryResultEffects } from "./retry-agent-effects.js";

export type ActiveAgentRun = {
  abortController: AbortController;
  /** Cancels only agent work when the main response shares this run. */
  agentAbortController?: AbortController;
  backendUrl: string | null;
  messageId: string | null;
  swipeIndex: number | null;
  /** #9999: a retry that has read the chat but not yet named its message and swipe; a swipe delete waits for it. */
  targetPending?: boolean;
  /** #10413: a Conversation reply's presence waits, which Reply now and Reply all end early. */
  presenceSkips?: ConversationPresenceSkips;
  /** #10955: the id the client gave this run; a Stop that sends another id leaves it running. */
  stopId?: string;
  /** #11942: a tracker backfill's save, which no Stop ends; a new reply waits for it. */
  saving?: Promise<unknown>;
};

export async function runRetrySetupPhase<T>(signal: AbortSignal, operation: () => Promise<T>): Promise<T> {
  signal.throwIfAborted();
  const result = await operation();
  signal.throwIfAborted();
  return result;
}

/** What one Retry Agents request asked for, as its route read and checked it. */
export type AgentRetryOptions = {
  chatId: string;
  agentTypes: string[];
  streaming: boolean;
  debugMode: boolean;
  /** Background shown on the chat surface; undefined reads the chat's own. */
  requestedCurrentBackground: string | null | undefined;
  queueImageGenerationRequests: boolean;
  reviewImagePromptsBeforeSend: boolean;
  agentPromptTemplateIds: unknown;
  illustratorPromptReviewOverride: IllustratorPromptReviewOverride | null;
  illustratorRetryTargets: IllustratorRetryTarget[] | undefined;
  illustratorStillOnly: boolean;
  illustratorMessageRange: unknown;
  illustratorRequest: string | undefined;
  illustratorCharacterNames: string[] | undefined;
  forceImageGeneration: boolean;
  lorebookKeeperBackfill: boolean;
  customLorebookBackfill: boolean;
  forMessageId: string | undefined;
  /** Trimmed and bounded by the route. */
  beholderDirective: string | undefined;
  musicPlayerSource: MusicPlayerSource;
  musicPlayerEnabled: boolean;
  secretPlotRerollMode: "full" | "turn_only" | undefined;
  cyoaGuidance: string | undefined;
  isManualIllustratorBackgroundRequest: boolean;
  isManualIllustratorImageRequest: boolean;
  /**
   * One step of a tracker backfill (#11942): the agents read only these messages, and their results change the
   * tracker state of `target`, in a database whose chat and tracker tables are scratch copies.
   */
  backfillStep?: {
    messages: any[];
    target: { messageId: string; swipeIndex: number };
    onResults: (results: readonly AgentResult[]) => void;
  };
  /** The end of a tracker backfill: these results are saved as if the agents had just returned them. */
  backfillResults?: { results: AgentResult[]; replaceQuests: boolean };
};

/** One retry's live parts, which its route owns: the SSE reply, the abort, and the run a Stop or swipe delete finds. */
export type AgentRetryRun = {
  reply: GenerationOutput;
  /** The request body as sent, for the agent tools that read its fields. */
  requestBody: Record<string, unknown>;
  abortController: AbortController;
  activeAgentRun: ActiveAgentRun;
  onFallback: GenerationFallbackNotifier;
  generationId: string;
  /** Read-behind runs this retry claimed; the route releases them when it ends. */
  customLorebookReadBehindRunKeys: Set<string>;
};

/**
 * Runs Retry Agents for one request: reads the chat, resolves and runs the agents, sends their results as SSE events
 * and applies their effects. Its route checks the request, opens the stream, answers a thrown error and cleans up.
 */
export function createAgentRetryRunner(db: DB, activeCustomLorebookReadBehindRuns: Set<string>) {
  const chats = createChatsStorage(db);
  const conns = createConnectionsStorage(db);
  const chars = createCharactersStorage(db);
  const agentsStore = createAgentsStorage(db);
  const gameStateStore = createGameStateStorage(db);
  const lorebooksStore = createLorebooksStorage(db);
  const customToolsStore = createCustomToolsStorage(db);
  const presets = createPromptsStorage(db);

  return async function runAgentRetry(options: AgentRetryOptions, run: AgentRetryRun): Promise<void> {
    const {
      chatId,
      agentTypes,
      streaming,
      debugMode,
      requestedCurrentBackground,
      queueImageGenerationRequests,
      reviewImagePromptsBeforeSend,
      agentPromptTemplateIds,
      illustratorPromptReviewOverride,
      illustratorRetryTargets,
      illustratorStillOnly,
      illustratorMessageRange,
      illustratorRequest,
      illustratorCharacterNames,
      forceImageGeneration,
      lorebookKeeperBackfill,
      customLorebookBackfill,
      forMessageId,
      beholderDirective: sanitisedDirective,
      musicPlayerSource,
      musicPlayerEnabled,
      secretPlotRerollMode,
      cyoaGuidance,
      isManualIllustratorBackgroundRequest,
      isManualIllustratorImageRequest,
      backfillStep,
      backfillResults,
    } = options;
    const {
      reply,
      requestBody,
      abortController,
      activeAgentRun,
      onFallback,
      generationId,
      customLorebookReadBehindRunKeys,
    } = run;
    const assertRetrySetupActive = () => abortController.signal.throwIfAborted();

    const chat = await runRetrySetupPhase(abortController.signal, () => chats.getById(chatId));
    if (!chat) {
      throw new Error("Chat not found");
    }

    const chatMeta = parseExtra(chat.metadata);
    const currentBackgroundSource =
      requestedCurrentBackground !== undefined ? requestedCurrentBackground : chatMeta.background;
    const currentBackground =
      typeof currentBackgroundSource === "string" && currentBackgroundSource.trim()
        ? currentBackgroundSource.trim()
        : null;
    const requireAgentWriteApproval = agentWriteApprovalRequired(chatMeta);
    const allMessages = await runRetrySetupPhase(abortController.signal, () => chats.listMessages(chatId));
    let startIdx = 0;
    for (let index = allMessages.length - 1; index >= 0; index--) {
      const extra = parseExtra(allMessages[index]!.extra);
      if (extra.isConversationStart) {
        startIdx = index;
        break;
      }
    }
    let recentMessages = startIdx > 0 ? allMessages.slice(startIdx) : allMessages;
    let lastAssistant = [...recentMessages].reverse().find((message: any) => message.role === "assistant");
    let historicalGameStateAnchor: { messageId: string; swipeIndex: number } | null = null;
    let preGenerationRecentMessages: any[] | null = null;

    if (forMessageId) {
      const anchor = allMessages.find((m) => m.id === forMessageId);
      if (!anchor || anchor.role !== "assistant") {
        throw new Error("forMessageId must refer to an assistant message in this chat");
      }
      const anchorIdx = allMessages.findIndex((m) => m.id === forMessageId);
      if (anchorIdx < startIdx) {
        throw new Error("Anchor message is before the conversation start marker");
      }
      preGenerationRecentMessages = allMessages.slice(startIdx, anchorIdx);
      recentMessages = allMessages.slice(startIdx, anchorIdx + 1);
      lastAssistant = anchor;
      historicalGameStateAnchor = {
        messageId: anchor.id,
        swipeIndex: anchor.activeSwipeIndex ?? 0,
      };
    }

    if (Array.isArray(illustratorMessageRange)) {
      if (chat.mode !== "roleplay") throw new Error("Illustrator message ranges require Roleplay mode");
      const first = allMessages.findIndex((message) => message.id === illustratorMessageRange[0]);
      const last = allMessages.findIndex((message) => message.id === illustratorMessageRange[1]);
      if (first < 0 || last < first || last - first >= 200) {
        throw new Error("Choose an existing message or a range of up to 200 messages in this chat");
      }
      // An explicit historical range may precede the current conversation/Advanced Memory boundary.
      recentMessages = allMessages.slice(first, last + 1);
    }

    const unfilteredRecentMessages = recentMessages;

    const supportsHiddenFromAI = chat.mode === "conversation" || chat.mode === "roleplay";
    if (supportsHiddenFromAI) {
      recentMessages = recentMessages.filter((message: any) => !isMessageHiddenFromAI(message));
      if (preGenerationRecentMessages) {
        preGenerationRecentMessages = preGenerationRecentMessages.filter(
          (message: any) => !isMessageHiddenFromAI(message),
        );
      }
      if (!forMessageId) {
        lastAssistant = [...recentMessages].reverse().find((message: any) => message.role === "assistant");
      }
    }
    const rangeTarget = illustratorMessageRange ? recentMessages.at(-1) : undefined;
    if (illustratorMessageRange) {
      if (!rangeTarget) throw new Error("The selected range has no messages visible to the AI");
      historicalGameStateAnchor = lastAssistant ? resolveVisibleGameStateAnchor([lastAssistant]) : null;
    }
    if (backfillStep) {
      recentMessages = backfillStep.messages;
      lastAssistant = [...recentMessages].reverse().find((message: any) => message.role === "assistant");
      historicalGameStateAnchor = backfillStep.target;
    }
    let retryMessageId = backfillStep?.target.messageId ?? rangeTarget?.id ?? lastAssistant?.id ?? "";
    let retrySwipeIndex = backfillStep?.target.swipeIndex ?? (rangeTarget ?? lastAssistant)?.activeSwipeIndex ?? 0;
    activeAgentRun.messageId = retryMessageId || null;
    activeAgentRun.swipeIndex = retryMessageId ? retrySwipeIndex : null;
    // A backfill names its own, earlier target from this same read below; until then a swipe delete waits.
    if (!customLorebookBackfill) activeAgentRun.targetPending = false;

    const activeMusicPlayerSource = musicPlayerEnabled === false ? null : normalizeMusicPlayerSource(musicPlayerSource);
    const customAgentImportPolicy = await runRetrySetupPhase(abortController.signal, () =>
      getCustomAgentImportPolicy(db),
    );
    const managedParameterDefinitions = await runRetrySetupPhase(abortController.signal, async () =>
      parseManagedGenerationParameterDefinitions(
        await createAppSettingsStorage(db).get(CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY),
      ),
    );
    const { conn, enabledConfigs, resolvedAgents, warnings } = await runRetrySetupPhase(abortController.signal, () =>
      resolveRetryAgents({
        agentTypes,
        // Gallery Illustrate and Background are one-off runs, so neither needs Illustrator added to the chat.
        manualIllustration:
          (isManualIllustratorImageRequest || isManualIllustratorBackgroundRequest) &&
          agentTypes.length === 1 &&
          agentTypes[0] === "illustrator",
        chat,
        conns,
        agentsStore,
        agentPromptTemplateIds,
        activeMusicPlayerSource,
        allowExternalAgentImports: customAgentImportPolicy.enabled,
        managedParameterDefinitions,
        onFallback,
      }),
    );
    if (illustratorMessageRange || backfillStep) {
      for (const entry of resolvedAgents) {
        entry.resolved.settings = { ...entry.resolved.settings, contextSize: recentMessages.length };
      }
    }
    let customLorebookBackfillTarget: { agentConfigId: string; messageId: string; swipeIndex: number } | null = null;
    if (customLorebookBackfill) {
      const entry = resolvedAgents[0];
      if (!entry || resolvedAgents.length !== 1 || !customAgentUsesLorebookBackfill(entry.resolved)) {
        throw new Error("This custom agent is not configured for lorebook history backfill");
      }
      const settings = getCustomLorebookBackfillSettings(entry.resolved.settings);
      const memory = await runRetrySetupPhase(abortController.signal, () =>
        agentsStore.getMemory(entry.resolved.id, chatId),
      );
      const cursor =
        typeof memory[CUSTOM_LOREBOOK_BACKFILL_CURSOR_KEY] === "string"
          ? (memory[CUSTOM_LOREBOOK_BACKFILL_CURSOR_KEY] as string)
          : null;
      const chunk = getCustomLorebookBackfillChunk(
        recentMessages,
        getCustomLorebookReadBehindMessages(entry.resolved.settings),
        cursor,
        settings.chunkSize,
        unfilteredRecentMessages,
      );
      if (!chunk) {
        sendSseEvent(reply, {
          type: "custom_lorebook_backfill_empty",
          data: { agentType: entry.resolved.type },
        });
        sendSseEvent(reply, { type: "done", data: "" });
        return;
      }
      const runKey = customLorebookReadBehindRunKey(chatId, entry.resolved.id, chunk.target.id);
      if (!tryClaimCustomLorebookReadBehindRun(activeCustomLorebookReadBehindRuns, runKey)) {
        throw new Error("This custom agent backfill chunk is already running");
      }
      customLorebookReadBehindRunKeys.add(runKey);
      recentMessages = chunk.messages;
      lastAssistant = chunk.target;
      retryMessageId = chunk.target.id;
      retrySwipeIndex = chunk.target.activeSwipeIndex ?? 0;
      activeAgentRun.messageId = retryMessageId;
      activeAgentRun.swipeIndex = retrySwipeIndex;
      activeAgentRun.targetPending = false;
      historicalGameStateAnchor = resolveLorebookKeeperRetryAnchor(chunk.target);
      entry.resolved.settings = {
        ...entry.resolved.settings,
        contextSize: Math.max(1, chunk.messages.length),
      };
      customLorebookBackfillTarget = {
        agentConfigId: entry.resolved.id,
        ...resolveLorebookKeeperRetryAnchor(chunk.target),
      };
    }
    const lorebookGenerationTriggers = resolveRetryLorebookGenerationTriggers(
      recentMessages,
      rangeTarget ?? lastAssistant,
      chat.mode,
    );
    const chatMode = ((chat as { mode?: ChatMode }).mode ?? "conversation") as ChatMode;
    const retryWrapFormat = await runRetrySetupPhase(abortController.signal, () =>
      resolveRetryAgentWrapFormat({
        chat,
        chatMode,
        conn,
        presets,
      }),
    );
    const secretPlotDirectorRetry =
      secretPlotRerollMode && resolvedAgents.find((entry) => entry.resolved.type === "director");
    if (secretPlotDirectorRetry) {
      secretPlotDirectorRetry.resolved = buildDirectorSecretPlotAgent(secretPlotDirectorRetry.resolved);
    }
    const cyoaAgentWillRun = resolvedAgents.some((e) => e.resolved.type === "cyoa");
    const retryPersonaContext = await runRetrySetupPhase(abortController.signal, () =>
      resolvePersonaContext(chars, chat),
    );
    const retryContextArgs: Parameters<typeof buildRetryAgentContext>[0] = {
      selectedTargetMessage: rangeTarget ?? lastAssistant,
      signal: abortController.signal,
      lorebookGenerationTriggers,
      cyoaAgentWillRun,
      cyoaGuidance,
      chatId,
      beholderDirective: sanitisedDirective,
      historicalAnchorId: rangeTarget?.id ?? forMessageId ?? null,
      db,
      chat,
      chatMeta:
        illustratorMessageRange || backfillStep
          ? { ...chatMeta, attachSummariesToAgents: false, semanticSummaryRetrievalEnabled: false }
          : chatMeta,
      currentBackground,
      recentMessages,
      // Their prompts take the reply from the history.
      keepReplyInHistory: !!backfillStep || isManualIllustratorImageRequest,
      resolvedAgents: resolvedAgents.map((entry) => entry.resolved),
      lastAssistant,
      chars,
      personaContext: retryPersonaContext,
      gameStateStore,
      lorebooksStore,
      streaming,
      wrapFormat: retryWrapFormat,
      forceIllustratorBackgroundGeneration: isManualIllustratorBackgroundRequest,
      forceCustomImageGeneration: forceImageGeneration === true,
      illustratorStillOnly,
      historicalGameStateAnchor,
      useLatestGameStateFallback: !illustratorMessageRange,
      spatialThroughMessageId: backfillStep?.messages.at(-1)?.id,
    };
    const buildContext = (overrides: Partial<typeof retryContextArgs> = {}) =>
      runRetrySetupPhase(abortController.signal, () => buildRetryAgentContext({ ...retryContextArgs, ...overrides }));
    const agentContextResult = await buildContext();
    const agentContext = agentContextResult.agentContext;
    // History macros may already have written to the retry's working copy. Undo against the saved
    // snapshot so those writes cannot mask recorded changes or persist a rewind to the live chat.
    const variablesAt = (targetId: string, beforeReply = false) => {
      const variables = agentContextResult.initialMacroVariables;
      const index = allMessages.findIndex((message) => message.id === targetId);
      if (index < 0) return variables;
      const changes = allMessages
        .slice(beforeReply ? index : index + 1)
        .reverse()
        .map((message) => parseExtra(message.extra).macroVariableChanges);
      return normalizeChatMacroVariables(undoChatVariableChanges(variables, changes));
    };
    agentContext.chatMacroVariables = variablesAt(backfillStep?.messages.at(-1)?.id ?? retryMessageId);
    agentContext.signal = abortController.signal;
    if (backfillStep) {
      agentContext.isStoryStretch = true;
      // The whole stretch is history: no reply of it is shown again as the one the agents run for, and the state is
      // the one the steps before made, not one of a message in it.
      agentContext.mainResponse = "";
      agentContext.recentMessages = agentContext.recentMessages.map(({ gameState: _state, ...message }) => message);
    }
    // Lorebook Keeper and read-behind runs read whispers too (#7430).
    const agentWhisperNames = agentContextResult.agentWhisperNames;
    const agentHistory = agentWhisperNames
      ? recentMessages.map((message: any) => ({
          ...message,
          content: roleplayAgentText(message.content, message, agentWhisperNames),
        }))
      : recentMessages;
    const buildHistoricalContext = async (
      baseContext: AgentContext,
      messages: any[],
      targetId: string,
      entries: ResolvedRetryAgent[],
    ): Promise<AgentContext | null> => {
      const context = buildHistoricalLorebookKeeperContext(baseContext, messages, targetId);
      if (context && targetId !== retryMessageId) context.chatMacroVariables = variablesAt(targetId);
      const referenceAgents = entries.filter(
        (entry) =>
          entry.resolved.settings.chatLorebookAttachmentEnabled === true ||
          (!isBuiltInAgentType(entry.resolved.type) && entry.resolved.settings.triggerLorebooksForAgentCalls === true),
      );
      if (!context || referenceAgents.length === 0 || targetId === (rangeTarget ?? lastAssistant)?.id) return context;
      const targetIndex = recentMessages.findIndex((message: any) => message.id === targetId);
      if (targetIndex < 0) throw new Error("Historical reference target is outside the retry history");
      const target = recentMessages[targetIndex]!;
      // Reuse historical identity/macros/state and scanning; keep the established tools/effects/memory context.
      // The returned local macro variables are intentionally not persisted a second time.
      const prepared = await buildContext({
        selectedTargetMessage: target,
        lorebookGenerationTriggers: resolveRetryLorebookGenerationTriggers(recentMessages, target, chat.mode),
        recentMessages: recentMessages.slice(0, targetIndex + 1),
        resolvedAgents: referenceAgents.map((entry) => entry.resolved),
        lastAssistant: target,
        historicalAnchorId: target.id,
        historicalGameStateAnchor: resolveLorebookKeeperRetryAnchor(target),
        useLatestGameStateFallback: false,
        cyoaAgentWillRun: false,
      });
      context.triggeredLorebookEntriesByAgentId = prepared.agentContext.triggeredLorebookEntriesByAgentId;
      return context;
    };
    const hasPreGenerationRetries = resolvedAgents.some((entry) => entry.resolved.phase === "pre_generation");
    // An implicit retry needs the same pre-reply history as one targeting the last visible assistant by ID.
    if (hasPreGenerationRetries && !forMessageId && lastAssistant && !rangeTarget && !customLorebookBackfill) {
      const targetIndex = recentMessages.findIndex((message) => message.id === retryMessageId);
      if (targetIndex >= 0) preGenerationRecentMessages = recentMessages.slice(0, targetIndex);
    }
    const preGenerationLastAssistant = preGenerationRecentMessages
      ? [...preGenerationRecentMessages].reverse().find((message: any) => message.role === "assistant")
      : null;
    const preGenerationGameStateAnchor = preGenerationLastAssistant
      ? { messageId: preGenerationLastAssistant.id, swipeIndex: preGenerationLastAssistant.activeSwipeIndex ?? 0 }
      : null;
    const preGenerationAgentContextResult =
      hasPreGenerationRetries && preGenerationRecentMessages
        ? await runRetrySetupPhase(abortController.signal, () =>
            buildRetryAgentContext({
              selectedTargetMessage: rangeTarget ?? lastAssistant,
              signal: abortController.signal,
              lorebookGenerationTriggers,
              cyoaAgentWillRun: false,
              beholderDirective: sanitisedDirective,
              chatId,
              db,
              chat,
              chatMeta,
              currentBackground,
              recentMessages: preGenerationRecentMessages,
              resolvedAgents: resolvedAgents.map((entry) => entry.resolved),
              lastAssistant: null,
              chars,
              personaContext: retryPersonaContext,
              gameStateStore,
              lorebooksStore,
              streaming,
              wrapFormat: retryWrapFormat,
              forceIllustratorBackgroundGeneration: isManualIllustratorBackgroundRequest,
              forceCustomImageGeneration: forceImageGeneration === true,
              illustratorStillOnly,
              historicalGameStateAnchor: preGenerationGameStateAnchor,
              useLatestGameStateFallback: false,
            }),
          )
        : null;
    const preGenerationAgentContext = preGenerationAgentContextResult?.agentContext ?? null;
    if (preGenerationAgentContext) {
      preGenerationAgentContext.chatMacroVariables = variablesAt(retryMessageId, true);
      preGenerationAgentContext.signal = abortController.signal;
    }
    // Commit setup writes once. The shorter pre-reply view exists only to render the agent's input.
    await runRetrySetupPhase(abortController.signal, () =>
      persistRetryMacroVariables(
        chats,
        chatId,
        agentContextResult.initialMacroVariables,
        agentContextResult.macroVariables,
        abortController.signal,
      ),
    );

    // Decision statements in the retried agents' templates (#6569), asked the way the
    // live turn asked them: pre-generation agents read the chat before the reply, the
    // others read it with the reply, and a turn already asked keeps its answers.
    await runRetrySetupPhase(abortController.signal, async () => {
      if (backfillResults) return;
      try {
        const decisionSettings = createAppSettingsStorage(db);
        const decisionModelId =
          (await decisionSettings.get(DECISION_SETTINGS_KEYS.localDefault)) ??
          (await conns.getDefaultForDecision())?.id ??
          null;
        const limit = parseDecisionPromptQuestionLimit(
          await decisionSettings.get(DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY),
        );
        let backend: Awaited<ReturnType<typeof resolveDecisionBackend>> | undefined;
        const getBackend = async () =>
          (backend ??= await resolveDecisionBackend(
            {
              getLocalDefault: () => decisionSettings.get(DECISION_SETTINGS_KEYS.localDefault),
              getThinkingPreGeneration: async () =>
                (await decisionSettings.get(DECISION_SETTINGS_KEYS.thinkingPreGeneration)) === "true",
              getDefaultConnection: () => conns.getDefaultForDecision(),
              getConnectionWithKey: (id) => conns.getWithKey(id),
              debugMode,
            },
            abortController.signal,
          ));
        const toDecisionMessages = (messages: any[], context: AgentContext): DecisionMessage[] =>
          messages.map((message) => ({
            role: message.role,
            name:
              message.role === "user"
                ? retryPersonaContext.personaName
                : (context.characters.find((character) => character.id === messageSpeakerId(message))?.name ??
                  NARRATOR_SPEAKER_NAME),
            content: typeof message.content === "string" ? message.content : "",
          }));
        const retried = resolvedAgents.map((entry) => entry.resolved);
        const answer = (
          agents: ResolvedAgent[],
          context: AgentContext,
          messages: any[],
          turnId: string | null,
          afterReply: boolean,
        ) =>
          answerAgentTemplateDecisions({
            agents: agents.map((agent) => ({
              template: effectiveAgentPromptTemplate(agent),
              settings: [agent.settings, agentTrackingNotes(agent.type, context)],
            })),
            macroContext: buildAgentPromptMacroContext(context),
            messages: toDecisionMessages(messages, context),
            turnId,
            chatId,
            decisionModelId,
            limit,
            getBackend,
            afterReply,
          });
        if (preGenerationAgentContext && preGenerationRecentMessages) {
          // Asked like the live turn asked them, before the reply: the same key, and a
          // reasoning model holds off unless the user opted into waiting for it.
          preGenerationAgentContext.decisions = await answer(
            retried.filter((agent) => agent.phase === "pre_generation"),
            preGenerationAgentContext,
            preGenerationRecentMessages,
            latestTurnDecisionId(preGenerationRecentMessages),
            false,
          );
        }
        agentContext.decisions = await answer(
          preGenerationAgentContext ? retried.filter((agent) => agent.phase !== "pre_generation") : retried,
          agentContext,
          recentMessages,
          lastAssistant
            ? replyDecisionTurnId(
                lastAssistant.id,
                typeof lastAssistant.content === "string" ? lastAssistant.content : "",
              )
            : latestTurnDecisionId(recentMessages),
          true,
        );
      } catch (error) {
        // A Decision model that cannot start or answer never fails the retry: its
        // statements read as no, as they do on a live turn.
        if (abortController.signal.aborted) throw error;
        logger.warn(error, "[retry-agents] Decision answers unavailable for chat %s; they read as no", chatId);
      }
    });

    const activeLorebookIds = Array.isArray(chatMeta.activeLorebookIds)
      ? chatMeta.activeLorebookIds.filter(
          (value): value is string => typeof value === "string" && value.trim().length > 0,
        )
      : [];
    const lorebookScopeExclusions = resolveLorebookScopeExclusions(chatMode, chatMeta, { chatId });
    const phaseToolInputs = resolveRetryAgentPhaseToolInputs({
      requestBody,
      agentContext,
      preGenerationAgentContext,
      selectedTargetMessage: rangeTarget ?? lastAssistant,
    });
    const attachAgentTools = async (entries: ResolvedRetryAgent[], toolInputs: RetryAgentPhaseToolInputs) => {
      assertRetrySetupActive();
      if (entries.length === 0 || backfillResults) return;
      const context = toolInputs.agentContext;
      const toolAgents = entries.map((entry) => entry.resolved);
      if (customLorebookBackfill) {
        for (const agent of toolAgents) {
          const enabledTools = Array.isArray(agent.settings.enabledTools) ? agent.settings.enabledTools : [];
          agent.settings = {
            ...agent.settings,
            enabledTools: enabledTools.filter((toolName) => toolName === "save_lorebook_entry"),
            // Every round saves an entry, so a chunk with many to save gets the rounds for them.
            toolRounds: LOREBOOK_BACKFILL_MAX_TOOL_ROUNDS,
          };
        }
      }
      if (activeMusicPlayerSource === null) {
        const spotifyToolNames = new Set(DEFAULT_AGENT_TOOLS.spotify ?? []);
        for (const agent of toolAgents) {
          const enabledTools = Array.isArray(agent.settings.enabledTools) ? agent.settings.enabledTools : [];
          agent.settings = {
            ...agent.settings,
            enabledTools: enabledTools.filter(
              (toolName): toolName is string => typeof toolName === "string" && !spotifyToolNames.has(toolName),
            ),
          };
        }
      }
      const characterScopes = resolveIdentityCharacterScopes(toolInputs.promptCharacterIds, {
        id: typeof context.memory._userIdentityId === "string" ? context.memory._userIdentityId : null,
        source: context.memory._userIdentitySource === "character" ? "character" : null,
      });
      await resolveAgentGenerationTools({
        requestBody: toolInputs.requestBody,
        chatId,
        chatMetadata: chatMeta,
        chats,
        agentsStore,
        customToolsStore,
        lorebooksStore,
        resolvedAgents: toolAgents,
        enabledConfigs,
        promptCharacterIds: characterScopes.promptCharacterIds,
        lorebookCharacterIds: characterScopes.lorebookCharacterIds,
        personaId:
          typeof context.memory._personaId === "string" && context.memory._personaId.trim()
            ? context.memory._personaId
            : null,
        activeLorebookIds,
        excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
        excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
        gameSpotifyMusicEnabled: activeMusicPlayerSource !== null,
        agentContext: context,
        getLorebookSourceMessageRefs: (agent) => {
          const historical = customLorebookReadBehindTargets.get(agent.id);
          return historical
            ? [{ id: historical.messageId, swipeIndex: historical.swipeIndex }]
            : retryMessageId
              ? [{ id: retryMessageId, swipeIndex: retrySwipeIndex }]
              : [];
        },
        emitMetadataPatch: (patch) => {
          assertRetrySetupActive();
          sendSseEvent(reply, { type: "metadata_patch", data: patch });
        },
        observeSpotifyPlaybackBeforePlay: true,
      });
      assertRetrySetupActive();
    };
    const preGenerationToolAgents = preGenerationAgentContext
      ? resolvedAgents.filter((entry) => entry.resolved.phase === "pre_generation")
      : [];
    if (phaseToolInputs.preGeneration) {
      await runRetrySetupPhase(abortController.signal, () =>
        attachAgentTools(preGenerationToolAgents, phaseToolInputs.preGeneration!),
      );
    }
    await runRetrySetupPhase(abortController.signal, () =>
      attachAgentTools(
        resolvedAgents.filter((entry) => !preGenerationToolAgents.includes(entry)),
        phaseToolInputs.default,
      ),
    );

    // #7053: per-character image-prompt appearance overrides, read from each
    // card's extensions. Built BEFORE the illustrator-only branch below: a retry
    // targeting only a custom `trigger_image_generation` agent resolves no
    // Illustrator prompt writer at all, yet its image prompt still needs the
    // overrides. Also outside the `characterPromptInstruction` branch, because
    // an empty instruction must not silently drop them.
    let imageAppearanceOverrides: Record<string, string> | null = null;
    // #10009: negative image tags ride along in the same reads; only the prompt writer uses them.
    let imageNegativeTags: Record<string, string> | null = null;
    try {
      const retryImageAppearanceOverrides: Record<string, string> = {};
      const retryImageNegativeTags: Record<string, string> = {};
      // Fetch concurrently: this runs inside the request path and each lookup
      // touches storage, so a sequential await per character adds up on a large
      // cast. A miss or failure is a no-op (no override). Read chat-scoped, so a
      // chat's Appearance alternative brings its own image tags (#9605), as on the
      // first run (character-prompt-context.ts).
      const retryCharRows = await Promise.all(
        agentContext.characters.map((character) => chars.getById(character.id, chatId).catch(() => null)),
      );
      agentContext.characters.forEach((character, index) => {
        const charRow = retryCharRows[index];
        if (!charRow) return;
        // `parseJsonRecord` is the tolerant record parse: a malformed
        // card row degrades to "no override" instead of throwing out of
        // override-building, which is a no-op for this feature.
        const charData = parseJsonRecord(charRow.data) as Record<string, unknown>;
        const charExtensions =
          charData.extensions && typeof charData.extensions === "object"
            ? (charData.extensions as Record<string, unknown>)
            : {};
        const override = readImageAppearanceOverride(charExtensions, null);
        if (override) retryImageAppearanceOverrides[character.id] = override;
        const negativeTags = readImageNegativeTags(charExtensions);
        if (negativeTags) retryImageNegativeTags[character.id] = negativeTags;
      });
      // Personas are keyed by their own id so both halves stay symmetric.
      const retryPersonaIdForOverride = personaEntityId(agentContext.memory);
      const retryPersonaOverride = agentContext.memory._personaImageAppearanceOverride;
      if (
        retryPersonaIdForOverride &&
        agentContext.persona &&
        typeof retryPersonaOverride === "string" &&
        retryPersonaOverride
      ) {
        retryImageAppearanceOverrides[retryPersonaIdForOverride] = retryPersonaOverride;
      }
      const retryPersonaNegativeTags = agentContext.memory._personaImageNegativeTags;
      if (
        retryPersonaIdForOverride &&
        agentContext.persona &&
        typeof retryPersonaNegativeTags === "string" &&
        retryPersonaNegativeTags
      ) {
        retryImageNegativeTags[retryPersonaIdForOverride] = retryPersonaNegativeTags;
      }
      // #7053: a character-backed user identity keys its override by
      // `_userIdentityId`, not `_personaId`. The loop above only covers ids
      // present in `agentContext.characters`; load the row when the identity is
      // not among them so the user's own card keeps its override.
      const retryIdentityIdForOverride =
        typeof agentContext.memory._userIdentityId === "string" ? agentContext.memory._userIdentityId : null;
      if (
        retryIdentityIdForOverride &&
        (!retryImageAppearanceOverrides[retryIdentityIdForOverride] ||
          !retryImageNegativeTags[retryIdentityIdForOverride]) &&
        agentContext.memory._userIdentitySource === "character"
      ) {
        const identityRow = await chars.getById(retryIdentityIdForOverride, chatId).catch(() => null);
        const identityData = identityRow ? (parseJsonRecord(identityRow.data) as Record<string, unknown>) : {};
        const identityExtensions =
          identityData.extensions && typeof identityData.extensions === "object"
            ? (identityData.extensions as Record<string, unknown>)
            : {};
        const identityOverride = readImageAppearanceOverride(identityExtensions, null);
        if (identityOverride) retryImageAppearanceOverrides[retryIdentityIdForOverride] ??= identityOverride;
        const identityNegativeTags = readImageNegativeTags(identityExtensions);
        if (identityNegativeTags) retryImageNegativeTags[retryIdentityIdForOverride] ??= identityNegativeTags;
      }
      imageAppearanceOverrides =
        Object.keys(retryImageAppearanceOverrides).length > 0 ? retryImageAppearanceOverrides : null;
      imageNegativeTags = Object.keys(retryImageNegativeTags).length > 0 ? retryImageNegativeTags : null;
    } catch (error) {
      if (abortController.signal.aborted) throw error;
      logger.warn(error, "[retry-agents] Failed to resolve image appearance overrides");
    }
    if (imageAppearanceOverrides) {
      agentContext.memory[IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY] = imageAppearanceOverrides;
      if (preGenerationAgentContext) {
        preGenerationAgentContext.memory[IMAGE_APPEARANCE_OVERRIDES_MEMORY_KEY] = imageAppearanceOverrides;
      }
    }
    if (imageNegativeTags) {
      agentContext.memory[IMAGE_NEGATIVE_TAGS_MEMORY_KEY] = imageNegativeTags;
      if (preGenerationAgentContext) {
        preGenerationAgentContext.memory[IMAGE_NEGATIVE_TAGS_MEMORY_KEY] = imageNegativeTags;
      }
    }

    const retryIllustratorPromptAgent = resolvedAgents.find((entry) => entry.resolved.type === "illustrator");
    if (retryIllustratorPromptAgent) {
      try {
        const { styleInstruction } = await runRetrySetupPhase(abortController.signal, () =>
          resolveIllustratorPromptStyle({
            db,
            connections: conns,
            illustratorAgent: retryIllustratorPromptAgent.resolved,
            chatMode,
            chatMetadata: chatMeta,
          }),
        );
        agentContext.memory._illustratorImageStyleInstruction = styleInstruction;
        if (preGenerationAgentContext) {
          preGenerationAgentContext.memory._illustratorImageStyleInstruction = styleInstruction;
        }
      } catch (error) {
        if (abortController.signal.aborted) throw error;
        logger.warn(error, "[retry-agents] Failed to resolve image style instruction for the prompt writer");
      }
      // #7053: the appearance override map is built above, before this
      // Illustrator-only branch, so custom image agents and cards without a
      // caption instruction both keep their overrides.
      try {
        const { instruction: characterPromptInstruction } = await runRetrySetupPhase(abortController.signal, () =>
          resolveIllustratorCharacterPromptInstruction({
            connections: conns,
            illustratorAgent: retryIllustratorPromptAgent.resolved,
            chatMode,
            chatMetadata: chatMeta,
          }),
        );
        // The same entries as the generate route; the Illustration button's manual writer reads them too.
        const captionMemory = illustratorCaptionMemory({
          characterPromptInstruction,
          attachCardAppearance: illustratorAttachesCardAppearance(
            chatMeta,
            retryIllustratorPromptAgent.resolved.settings,
          ),
          hasNegativeTags: !!imageNegativeTags,
        });
        Object.assign(agentContext.memory, captionMemory);
        if (preGenerationAgentContext) Object.assign(preGenerationAgentContext.memory, captionMemory);
      } catch (error) {
        if (abortController.signal.aborted) throw error;
        logger.warn(error, "[retry-agents] Failed to resolve character prompt instruction for the prompt writer");
      }
    }
    agentContext.agentProgress = (event) => {
      if (!abortController.signal.aborted) sendSseEvent(reply, { type: "agent_progress", data: event });
    };
    if (preGenerationAgentContext) preGenerationAgentContext.agentProgress = agentContext.agentProgress;
    if (debugMode) {
      const emitRetryAgentDebug = (event: AgentCallDebugEvent) => {
        if (abortController.signal.aborted) return;
        sendSseEvent(reply, { type: "agent_debug", data: event });
      };
      agentContext.agentDebug = emitRetryAgentDebug;
      if (preGenerationAgentContext) preGenerationAgentContext.agentDebug = emitRetryAgentDebug;
    }
    if (secretPlotDirectorRetry && secretPlotRerollMode === "turn_only") {
      try {
        const memory = await runRetrySetupPhase(abortController.signal, () =>
          agentsStore.getMemory(secretPlotDirectorRetry.resolved.id, chatId),
        );
        const state = buildSecretPlotStateFromMemory(memory);
        if (Object.keys(state).length > 0) {
          agentContext.memory._secretPlotState = state;
          if (preGenerationAgentContext) preGenerationAgentContext.memory._secretPlotState = state;
        }
      } catch (err) {
        if (abortController.signal.aborted) throw err;
        logger.warn(err, "[retry-agents] Failed to load Narrative Director secret plot memory");
      }
    }

    assertRetrySetupActive();
    sendSseEvent(reply, { type: "agent_start", data: { phase: "retry" } });
    for (const warning of warnings) {
      assertRetrySetupActive();
      sendSseEvent(reply, { type: "agent_warning", data: warning });
    }
    if (resolvedAgents.length === 0) {
      logger.warn("[retry-agents] No runnable agents resolved for chatId=%s agentTypes=%j", chatId, agentTypes);
      throw new Error(
        "No runnable agents were found for this retry. Add tracker agents to this chat or check their connection settings.",
      );
    }
    // Snapshot force (#4682) is a single-custom-image-agent contract: the flag
    // applies to every image_prompt result in the batch and its directive only
    // makes sense for agents that can emit one, so reject ineligible forced
    // requests up front instead of guarding each downstream effect site.
    const forceScopeError = forceImageGenerationScopeError(
      forceImageGeneration === true,
      resolvedAgents.map((entry) => ({
        isCustomAgent: entry.resolved.isCustomAgent,
        canEmitImagePrompt: customAgentHasCapability(entry.resolved.settings, "trigger_image_generation"),
      })),
    );
    if (forceScopeError) {
      logger.warn(
        "[retry-agents] Rejected forceImageGeneration: %d agents resolved for chatId=%s agentTypes=%j",
        resolvedAgents.length,
        chatId,
        agentTypes,
      );
      throw new Error(forceScopeError);
    }
    const lorebookKeeperAgent = resolvedAgents.find((entry) => entry.resolved.type === "lorebook-keeper") ?? null;
    const customLorebookReadBehindTargets = new Map<
      string,
      { context: AgentContext; messageId: string; swipeIndex: number }
    >();
    const nonLorebookAgents: ResolvedRetryAgent[] = [];
    for (const entry of resolvedAgents) {
      if (entry.resolved.type === "lorebook-keeper") continue;
      if (customLorebookBackfillTarget) {
        if (entry.resolved.id !== customLorebookBackfillTarget.agentConfigId) continue;
        const context = await buildHistoricalContext(
          agentContext,
          agentHistory,
          customLorebookBackfillTarget.messageId,
          [entry],
        );
        if (!context) continue;
        customLorebookReadBehindTargets.set(entry.resolved.id, {
          context,
          messageId: customLorebookBackfillTarget.messageId,
          swipeIndex: customLorebookBackfillTarget.swipeIndex,
        });
        nonLorebookAgents.push(entry);
        continue;
      }
      const readBehindMessages = getCustomLorebookReadBehindMessages(entry.resolved.settings);
      if (!customAgentUsesLorebookReadBehind(entry.resolved)) {
        nonLorebookAgents.push(entry);
        continue;
      }
      const target = getLorebookKeeperBackfillTargets(recentMessages, readBehindMessages, null).at(-1);
      if (!target) continue;
      const runKey = customLorebookReadBehindRunKey(chatId, entry.resolved.id, target.id);
      if (!tryClaimCustomLorebookReadBehindRun(activeCustomLorebookReadBehindRuns, runKey)) continue;
      customLorebookReadBehindRunKeys.add(runKey);
      const context = await buildHistoricalContext(agentContext, agentHistory, target.id, [entry]);
      if (!context) continue;
      entry.resolved.batchContextKey = `message:${target.id}`;
      customLorebookReadBehindTargets.set(entry.resolved.id, {
        context,
        ...resolveLorebookKeeperRetryAnchor(target),
      });
      nonLorebookAgents.push(entry);
    }
    if (
      (illustratorPromptReviewOverride || isManualIllustratorBackgroundRequest || isManualIllustratorImageRequest) &&
      (nonLorebookAgents.length !== 1 || nonLorebookAgents[0]?.resolved.type !== "illustrator")
    ) {
      throw new Error("Manual Illustrator requests require exactly one resolved Illustrator agent");
    }
    if (cyoaAgentWillRun) {
      logger.info(
        "[retry-agents] CYOA re-roll chatId=%s assistantMessageId=%s guided=%s",
        chatId,
        lastAssistant?.id ?? "none",
        cyoaGuidance ? "yes" : "no",
      );
    }
    const preparedCapabilityContexts = new Map<string, AgentContext>();
    // /illustrate characters="…": the writer's cast, references and captions follow the picked names.
    const manualIllustratorContext = withManualIllustratorCast(agentContext, illustratorCharacterNames);
    const rawResults = illustratorPromptReviewOverride
      ? [
          {
            agentId: nonLorebookAgents[0]!.resolved.id,
            agentType: "illustrator",
            type: "image_prompt",
            data: { ...illustratorPromptReviewOverride.resultData, shouldGenerate: true },
            tokensUsed: 0,
            durationMs: 0,
            success: true,
            error: null,
          } satisfies AgentResult,
        ]
      : isManualIllustratorBackgroundRequest
        ? [
            {
              agentId: nonLorebookAgents[0]!.resolved.id,
              agentType: "illustrator",
              type: "image_prompt",
              data: {
                generateBackground: true,
                reason: "Manual Gallery background request",
              },
              tokensUsed: 0,
              durationMs: 0,
              success: true,
              error: null,
            } satisfies AgentResult,
          ]
        : isManualIllustratorImageRequest
          ? [
              await executeManualIllustratorPromptRequest({
                db,
                chat,
                chatMeta,
                conns,
                illustratorEntry: nonLorebookAgents[0]!,
                agentContext: manualIllustratorContext,
                debugMode,
                request: withManualIllustratorCastRequest(illustratorRequest, illustratorCharacterNames),
                characterNames: illustratorCharacterNames,
                pictureMemory: retryIllustratorPictureMemory({
                  db,
                  chat,
                  chatId,
                  chatMeta,
                  conns,
                  chars,
                  agentContext: manualIllustratorContext,
                }),
              }),
            ]
          : nonLorebookAgents.length > 0 && !backfillResults
            ? await executeRetryBatches(
                agentContext,
                nonLorebookAgents,
                preGenerationAgentContext,
                conns,
                chatMode,
                chatMeta,
                new Map([...customLorebookReadBehindTargets].map(([agentId, target]) => [agentId, target.context])),
                preparedCapabilityContexts,
                agentWhisperNames && !backfillStep
                  ? roleplayAgentText(agentContext.mainResponse ?? "", lastAssistant, agentWhisperNames)
                  : undefined,
                // The rewrite chain keeps a game reply's Engine text as the apply step does.
                chatMode === "game"
                  ? storyScenesOf(retryMessageId ? (await chats.getMessage(retryMessageId))?.extra : null)
                  : null,
                retryIllustratorPictureMemory({ db, chat, chatId, chatMeta, conns, chars, agentContext }),
              )
            : (backfillResults?.results ?? []);
    if (abortController.signal.aborted) return;
    let results = rawResults.map(markInvalidJsonAgentResult).map((result) =>
      requireAgentWriteApproval
        ? markRetryLorebookResultForApproval({
            result,
            chatId,
            chatName: (chat as any).name,
            agentContext,
            resolvedAgents: nonLorebookAgents,
            sourceMessageRefs: customLorebookReadBehindTargets.has(result.agentId)
              ? [
                  {
                    id: customLorebookReadBehindTargets.get(result.agentId)!.messageId,
                    swipeIndex: customLorebookReadBehindTargets.get(result.agentId)!.swipeIndex,
                  },
                ]
              : retryMessageId
                ? [{ id: retryMessageId, swipeIndex: retrySwipeIndex }]
                : [],
          })
        : result,
    );
    const runFinalizer = agentContext.sequentialExecution
      ? createAgentConcurrencyLimiter(1)
      : <T>(task: () => Promise<T>) => task();
    results = await Promise.all(
      results.map((result) =>
        runFinalizer(async () => {
          const entry = nonLorebookAgents.find((agent) => agent.resolved.id === result.agentId);
          const preparedContext = preparedCapabilityContexts.get(result.agentId);
          if (!entry || !preparedContext) return result;
          return (await finalizeCapabilityAgentResults([result], [entry.resolved], preparedContext))[0] ?? result;
        }),
      ),
    );
    let rawLorebookKeeperRunEntries: Array<{ messageId: string; swipeIndex: number; result: AgentResult }> = [];
    if (lorebookKeeperAgent) {
      try {
        rawLorebookKeeperRunEntries = await executeLorebookKeeperRetries({
          lorebookKeeperAgent,
          baseContext: agentContext,
          messages: agentHistory,
          readBehindMessages: getLorebookKeeperSettings(chatMeta).readBehindMessages,
          lastProcessedMessageId:
            (await agentsStore.getLastSuccessfulRunByType("lorebook-keeper", chatId))?.messageId ?? null,
          backfillUnprocessed: lorebookKeeperBackfill,
          buildHistoricalContext,
          lorebooksStore,
          chatId,
          chatName: (chat as any).name,
          requireApproval: requireAgentWriteApproval,
          revectorizeEntry: createRetryLorebookReembedder(db, chat, chatMeta, abortController.signal),
        });
      } catch (err) {
        if (abortController.signal.aborted) return;
        logger.error(err, "[retry-agents] Lorebook Keeper retry failed; applying other agent results");
        sendSseEvent(reply, {
          type: "agent_error",
          data: {
            agentType: "lorebook-keeper",
            agentName: lorebookKeeperAgent.cfg?.name ?? "Lorebook Keeper",
            error: err instanceof Error ? err.message : "Lorebook Keeper failed",
          },
        });
      }
    }
    const lorebookKeeperRunEntries = rawLorebookKeeperRunEntries.map((entry) => ({
      ...entry,
      result: markInvalidJsonAgentResult(entry.result),
    }));
    if (abortController.signal.aborted) return;

    // ── Pre-validate expression results before sending SSE events ──
    // Validation must happen before the SSE send, otherwise the client receives
    // unvalidated expressions that may not have matching sprite files.
    for (const result of results) {
      if (result.success && result.type === "sprite_change" && result.data && typeof result.data === "object") {
        const spriteData = result.data as {
          expressions?: Array<{
            characterId: string;
            characterName?: string;
            expression: string;
            transition?: string;
          }>;
        };
        const availableSprites = agentContext.memory._availableSprites as
          Array<{ characterId: string; characterName: string; expressions: string[] }> | undefined;
        if (Array.isArray(availableSprites)) {
          const rawExpressions = Array.isArray(spriteData.expressions) ? spriteData.expressions : [];
          const validation = validateSpriteExpressionEntries(rawExpressions, availableSprites);
          let validatedExpressions = validation.expressions;
          if (!Array.isArray(spriteData.expressions) && rawExpressions.length === 0) {
            logger.warn("[retry-agents] Expression agent returned no expression entries — filling required targets");
          }
          for (const warning of validation.warnings) {
            logger.warn("[retry-agents] %s", warning.message);
          }
          const requiredExpressionTargetIds = normalizeRequiredSpriteExpressionIds(
            agentContext.memory._expressionTargetIds,
          );
          if (requiredExpressionTargetIds.length > 0) {
            // A short agent context can leave out the player's message, so fall back to the full history.
            const latestUserExpressionSource =
              [...agentContext.recentMessages]
                .reverse()
                .find((message) => message.role === "user" && message.content.trim())?.content ??
              [...recentMessages]
                .reverse()
                .find(
                  (message: any) =>
                    message.role === "user" && typeof message.content === "string" && message.content.trim(),
                )?.content ??
              "";
            const userIdentityId =
              typeof agentContext.memory._userIdentityId === "string" ? agentContext.memory._userIdentityId : "";
            const sourceTextByCharacterId = new Map<string, string>();
            if (userIdentityId && latestUserExpressionSource.trim()) {
              sourceTextByCharacterId.set(userIdentityId, latestUserExpressionSource);
            }
            const completion = completeRequiredSpriteExpressionEntries(
              validatedExpressions,
              availableSprites,
              requiredExpressionTargetIds,
              {
                defaultSourceText: agentContext.mainResponse ?? "",
                sourceTextByCharacterId,
              },
            );
            validatedExpressions = completion.expressions;
            for (const warning of completion.warnings) {
              logger.warn("[retry-agents] %s", warning.message);
            }
          }
          spriteData.expressions = validatedExpressions;
        } else if (!Array.isArray(availableSprites)) {
          // No sprite catalog loaded — drop expressions entirely so unvalidated data is never forwarded
          spriteData.expressions = [];
        }
      }
    }

    // The Background agent answers with a handle: send what the chat stores (file name or gallery URL), or nothing.
    // The shared effect shows and saves it after the results go out, like generate (#9508).
    for (const result of results) {
      if (!result.success || result.type !== "background_change") continue;
      // A custom agent without the background permission never changes the background.
      if (!customAgentCanEmitRetryResult(result, resolvedAgents)) continue;
      if (!result.data || typeof result.data !== "object") continue;
      const bgData = result.data as { chosen?: unknown; reason?: unknown };
      const candidates = agentContext.memory._availableBackgrounds as BackgroundAgentCandidate[] | undefined;
      if (typeof bgData.chosen !== "string") continue;
      if (!candidates) {
        // No list to check the answer against: keep the current background.
        logger.warn(
          '[retry-agents] Background choice "%s" dropped: the background list could not be loaded',
          bgData.chosen,
        );
        bgData.chosen = null;
        continue;
      }
      const handle = bgData.chosen;
      bgData.chosen = backgroundAgentStoredValues(candidates).has(handle)
        ? handle
        : resolveBackgroundAgentChoice(handle, candidates);
      if (!bgData.chosen) {
        logger.warn('[retry-agents] Background agent chose "%s", which is not listed; ignored', handle);
        continue;
      }
    }

    for (const result of results) {
      if (abortController.signal.aborted) return;
      if (!customAgentCanEmitRetryResult(result, resolvedAgents)) continue;
      const cfg = resolvedAgents.find((entry) => entry.resolved.type === result.agentType)?.cfg;
      const historicalTarget = customLorebookReadBehindTargets.get(result.agentId);
      sendSseEvent(reply, {
        type: "agent_result",
        data: {
          agentType: result.agentType,
          agentName: cfg?.name ?? result.agentType,
          resultType: result.type,
          data: result.data,
          tokensUsed: result.tokensUsed,
          success: result.success,
          error: result.error,
          durationMs: result.durationMs,
          chatId,
          messageId: historicalTarget?.messageId ?? (retryMessageId || null),
          swipeIndex: historicalTarget?.swipeIndex ?? (retryMessageId ? retrySwipeIndex : null),
          generationId,
        },
      });
    }

    if (cyoaAgentWillRun) {
      const cyoaRetry = results.find((r) => r.agentType === "cyoa");
      if (cyoaRetry && !cyoaRetry.success) {
        logger.warn("[retry-agents] CYOA re-roll failed chatId=%s: %s", chatId, cyoaRetry.error ?? "unknown");
      }
    }

    for (const entry of lorebookKeeperRunEntries) {
      if (abortController.signal.aborted) return;
      if (!customAgentCanEmitRetryResult(entry.result, resolvedAgents)) continue;
      const cfg = lorebookKeeperAgent?.cfg;
      sendSseEvent(reply, {
        type: "agent_result",
        data: {
          agentType: entry.result.agentType,
          agentName: cfg?.name ?? entry.result.agentType,
          resultType: entry.result.type,
          data: entry.result.data,
          tokensUsed: entry.result.tokensUsed,
          success: entry.result.success,
          error: entry.result.error,
          durationMs: entry.result.durationMs,
          chatId,
          messageId: entry.messageId,
          swipeIndex: entry.swipeIndex,
          generationId,
        },
      });
    }

    const permittedResults = results.filter((result) => customAgentCanEmitRetryResult(result, resolvedAgents));
    if (abortController.signal.aborted) return;
    await persistRetryResults(
      agentsStore,
      chatId,
      retryMessageId,
      backfillStep || backfillResults ? [] : permittedResults,
      new Map([...customLorebookReadBehindTargets].map(([agentId, target]) => [agentId, target.messageId])),
      abortController.signal,
    );
    backfillStep?.onResults(permittedResults);
    for (const entry of lorebookKeeperRunEntries) {
      if (abortController.signal.aborted) return;
      try {
        await agentsStore.saveRun({
          agentConfigId: entry.result.agentId,
          chatId,
          messageId: entry.messageId,
          result: entry.result,
        });
      } catch {
        // Non-critical write; keep processing remaining results.
      }
    }
    if (abortController.signal.aborted) return;
    let customLorebookBackfillEffectStatus: RetryLorebookEffectStatus | null = null;
    await applyRetryResultEffects({
      db,
      origin: backfillStep ? "backfill" : "retry",
      strict: !!(backfillStep || backfillResults),
      replaceQuests: backfillResults?.replaceQuests,
      reply,
      chatId,
      chat,
      retryMessageId,
      retrySwipeIndex,
      generationId,
      results: customLorebookBackfillTarget
        ? permittedResults.filter((result) => result.type === "lorebook_update")
        : permittedResults,
      agentContext,
      characterTrackerHistory: agentContextResult.characterTrackerHistory,
      mainResponseRaw: ((rangeTarget ?? lastAssistant)?.content as string) ?? "",
      lorebooksStore,
      gameStateStore,
      conns,
      chars,
      resolvedAgents: nonLorebookAgents,
      lorebookSourceMessageRefsByAgent: new Map(
        [...customLorebookReadBehindTargets].map(([agentId, target]) => [
          agentId,
          [{ id: target.messageId, swipeIndex: target.swipeIndex }],
        ]),
      ),
      queueImageGenerationRequests,
      reviewImagePromptsBeforeSend,
      illustratorPromptReviewOverride,
      illustratorRetryTargets,
      illustratorStillOnly,
      forceImageGeneration: forceImageGeneration === true,
      debugMode,
      onFallback,
      secretPlotRerollMode,
      signal: abortController.signal,
      onLorebookEffectStatus: customLorebookBackfillTarget
        ? (agentId, status) => {
            if (agentId === customLorebookBackfillTarget.agentConfigId) {
              customLorebookBackfillEffectStatus = status;
            }
          }
        : undefined,
    });
    // After the trackers: a backfill that could not save them records nothing.
    if (backfillResults) await persistRetryResults(agentsStore, chatId, retryMessageId, permittedResults);

    if (customLorebookBackfillTarget && customLorebookBackfillEffectStatus === "applied") {
      // Backfill exposes only idempotent lorebook writes, so a cursor write
      // failure can safely retry this chunk without duplicating effects.
      await agentsStore.setMemory(
        customLorebookBackfillTarget.agentConfigId,
        chatId,
        CUSTOM_LOREBOOK_BACKFILL_CURSOR_KEY,
        customLorebookBackfillTarget.messageId,
      );
    }

    if (abortController.signal.aborted) return;
    sendSseEvent(reply, { type: "done", data: "" });
  };
}
