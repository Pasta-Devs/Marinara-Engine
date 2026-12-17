import { withLorebookImageCompatibility } from "../../services/llm/lorebook-image-provider.js";
import { connectionAccountNameFor } from "../../services/connections/connection-account-name.js";
import { longTermMemoryStoredThroughMessageId } from "../../services/generation/long-term-memory-runtime.js";
import {
  characterDepthPeekBlocks,
  labelInjectedParts,
  worldInfoPeekBlocks,
  type PeekInjectedBlock,
} from "../../services/prompt/peek-injected-parts.js";
import {
  appendLorebookImageMessages,
  type LorebookImageEntry,
} from "../../services/generation/lorebook-image-prompt.js";
import {
  buildLorebookScanMessagesWithGenerationGuide,
  resolveLorebookGenerationTriggers,
} from "../../services/generation/lorebook-generation-runtime.js";
import { withLatestMessageReply } from "../../services/generation/message-reply.js";
import {
  buildOtherPublicFacesBlock,
  injectIdentityFallbackMessages,
  loadCharacterPromptInfo,
  placeOtherPublicFacesBlock,
} from "../../services/generation/character-prompt-context.js";
import type { FastifyInstance } from "fastify";
import { prepareConversationPromptHistory } from "./conversation-history-runtime.js";
import { resolveConversationPromptCharactersForPreview } from "./conversation-presence-runtime.js";
import { buildConversationCurrentContextBlock } from "./conversation-context-block.js";
import { buildConversationCommandsReminder } from "../../services/generation/conversation-command-runtime.js";
import { automaticVideoAllowed, loadVideoRunInterval } from "../../services/generation/agent-cadence.js";
import { hasChatVideoConnection } from "../../services/video/chat-video-generation.js";
import { normalizePromptTimeZone, toZonedWallClockDate } from "../../services/conversation/timezone.js";
import type { GenerationPromptMessage } from "../../services/generation/prompt-message-scope.js";
import {
  DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY,
  activeWardrobeOutfitText,
  estimateTextTokens,
  parseDecisionPromptQuestionLimit,
  LOCAL_SIDECAR_CONNECTION_ID,
  isClaudeNoSamplingModel,
  isStockMarinaraUniversalPreset,
  resolveProviderReasoningEffort,
  resolveMacros,
  CHAT_SUMMARY_PROMPT_SETTINGS_KEY,
  DEFAULT_CONVERSATION_PROMPT,
  resolveEffectiveChatSummaryIncludeHeaders,
  DEFAULT_GAME_SYSTEM_PROMPT,
  normalizeGameStoryboardKeyframeCount,
  type GenerationParameterSendKey,
  type GenerationParameterSendMap,
  type LorebookEntryTimingState,
  BUILT_IN_AGENTS,
  isAgentConfigDeleted,
  isBuiltInAgentRuntimeDisabled,
  normalizeAdvancedMemorySettings,
  applyContextMessageLimitWithPins,
  normalizeHistoryDropStep,
  advancedMemoryDecisionDiagnosticsSchema,
  type DecisionDebugReport,
  type AdvancedMemoryDecisionDiagnostics,
  CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY,
  definitionsForConnection,
  parseManagedGenerationParameterDefinitions,
  resolveManagedGenerationParameters,
  takesSelfHostedParameters,
  relevantGenerationParameters,
  type CharacterTrackerField,
  DEFAULT_GENERATION_PARAMS,
  capabilityModelId,
  type ChatMode,
} from "@marinara-engine/shared";
import {
  appendRoleplayMessageNotes,
  appendRoleplayPromptTail,
  appendRoleplayWhispers,
  buildRoleplayCommandsReminder,
  buildRoleplayPersonalContext,
  parseRoleplayUserCommands,
  prepareUserRoleplayCommands,
  roleplayHiddenWhisperMessageIds,
  latestRoleplayUserInput,
} from "../../services/generation/roleplay-commands.js";
import { createChatsStorage } from "../../services/storage/chats.storage.js";
import {
  createAdvancedMemoryService,
  selectAdvancedMemoryMessages,
  selectAdvancedMemoryWhisperOnlyIds,
} from "../../services/advanced-memory.js";
import { prepareAdvancedMemoryContext } from "../../services/generation/advanced-memory-context.js";
import {
  ADVANCED_MEMORY_MARKER_TYPES,
  createAdvancedMemoryPlacement,
  resolveAdvancedMemoryPrompt,
  type AdvancedMemoryPlacement,
} from "../../services/prompt/advanced-memory-prompt.js";
import { createConnectionsStorage } from "../../services/storage/connections.storage.js";
import { createAppSettingsStorage } from "../../services/storage/app-settings.storage.js";
import {
  cachedPromptDecisionAnswers,
  collectTurnDecisionTexts,
  reachableDecisionStatements,
  type HeldDecisions,
  createLorebookDecisionResolver,
  decisionModelUsable,
  latestTurnDecisionId,
  planPromptDecisions,
  promptDecisionCacheKey,
  answerPromptDecisions,
  PromptDecisionTurnCache,
  type PromptDecisionPlan,
} from "../../services/decision/prompt-decisions.js";
import {
  DECISION_TIMERS_METADATA_KEY,
  decisionTurnFor,
  heldDecision,
  readDecisionTimers,
} from "../../services/decision/decision-timers.js";
import { gameGmPromptDecisionTexts } from "../../services/generation/game-gm-prompt-runtime.js";
import {
  DECISION_SETTINGS_KEYS,
  resolveDecisionBackend,
  type DecisionBackend,
} from "../../services/decision/decision-default.js";
import { createPromptsStorage } from "../../services/storage/prompts.storage.js";
import { createCharactersStorage } from "../../services/storage/characters.storage.js";
import { createAgentsStorage } from "../../services/storage/agents.storage.js";
import {
  loadCharacterTrackerFieldsOff,
  loadPersonaStatsFieldSettings,
  resolveLivePromptPools,
} from "../../services/agents/agent-tracker-context.js";
import { createRegexScriptsStorage } from "../../services/storage/regex-scripts.storage.js";
import {
  injectOwnerSpatialPrompt,
  projectGameSnapshotLocation,
  resolveOwnerSpatialProjection,
} from "../../services/spatial-context/projection.js";
import { buildImpersonateInstruction } from "../../services/conversation/impersonate-prompt.js";
import { processLorebooks } from "../../services/lorebook/index.js";
import {
  deferConversationOutlets,
  fillConversationOutletMessages,
  isOutletConditionOperand,
  markConversationOutletImagesUsed,
} from "../../services/generation/conversation-outlets.js";
import { decodeDeferredRelocationConditionals } from "../../services/generation/conversation-context-macros.js";
import { resolveLorebookScopeExclusions } from "../../services/lorebook/game-lorebook-scope.js";
import { injectAtDepth } from "../../services/lorebook/prompt-injector.js";
import { injectAuthorsNote, isAuthorsNoteDue, readAuthorsNoteSettings } from "../../services/prompt/authors-note.js";
import { createLLMProvider } from "../../services/llm/provider-registry.js";
import {
  isMemoryRecallVectorizerAvailable,
  resolveMemoryRecallEmbeddingSource,
} from "../../services/memory-recall-embedding.js";
import { withConnectionAdmissionProvider } from "../../services/generation/connection-admission.js";
import { getLocalSidecarProvider } from "../../services/llm/local-sidecar.js";
import {
  assemblePrompt,
  buildPromptMacroContext,
  normalizeChatMacroVariables,
  collectCharacterAdvancedPromptEntries,
  resolveCharacterAdvancedPromptIds,
  resolveCharacterMacroData,
  resolveMacrosWithVariableSnapshot,
  resolvePromptIdleDuration,
  resolvePromptLastGenerationType,
  decodeDeferredPresetConditionals,
  parsePresetVariableNames,
  resolvePromptMessageMacros,
  setLorebookEntryCounts,
  type AssemblerInput,
} from "../../services/prompt/index.js";
import {
  appendFallbackChatSummaryToSystemPrompt,
  getPresetGenerationParameters,
  parsePresetParameters,
} from "../../services/prompt/assembler.js";
import {
  chatValueSendSwitches,
  resolveReasoningMacroValue,
} from "../../services/generation/provider-generation-runtime.js";
import {
  cardPromptText,
  createPromptCardTexts,
  impersonatePublicFaceText,
  recordCardText,
  sendsPersonaPublicFace,
} from "../../services/prompt/card-text.js";
import { personaPromptFields, resolveChatUserIdentity } from "../../services/chat-user-identity.js";
import { wrapContent } from "../../services/prompt/format-engine.js";
import {
  yieldToEventLoop,
  type BaseLLMProvider,
  type ChatMessage,
  type ChatOptions,
} from "../../services/llm/base-provider.js";
import {
  fitMessagesForModelAccess,
  mergeModelContextLimit,
  resolveModelAccessPolicy,
  resolveStoredModelContextLimit,
} from "../../services/generation/model-access-policy.js";
import {
  collectPastReasoningMetadata,
  keepsCodexDefaultEffort,
  limitPastReasoningMetadata,
  normalizeChatTopP,
  rejectsFinalAssistantMessage,
} from "../../services/generation/generation-parameters.js";
import {
  filterPromptMessagesForCharacterAudience,
  keptWindowStart,
  scopeIndividualGroupMessagesForTarget,
} from "../../services/generation/prompt-message-scope.js";
import { applyAllSegmentEdits } from "../../services/game/segment-edits.js";
import { applyRegexScriptsToPromptMessages } from "../../services/regex/regex-application.js";
import { sendSseEvent, startSseReply } from "./sse.js";
import { injectConnectedConversationPromptBlocks } from "./connected-conversation-injections.js";
import { characterNameLookup } from "../../services/conversation/roleplay-dm-thread.js";
import {
  keepsHistoryCacheBoundary,
  postProcessMessages,
  buildGenerationGuideInstruction,
  capSummarizedHistory,
  resolveRetireStoredTail,
  resolveStoredThroughIds,
  retireStoredHistory,
  createLocalSidecarGenerationConnection,
  dedupeLastMessageWrappers,
  endPromptOnAssistantPrefill,
  extractImageAttachmentDataUrls,
  findTrackerContextInsertIndex,
  formatConversationInstructionsForWrap,
  getMessageConversationStartCharacterIds,
  getMessageHiddenFromAICharacterIds,
  isMessageHiddenFromAI,
  mergeCustomParameters,
  normalizePromptWrapFormat,
  parseExtra,
  parseStoredGenerationParameters,
  prefixGroupIndividualHistorySpeakers,
  readPersonaSnapshotName,
  resolveActiveCharacterIds,
  resolvePromptCharacterIdsForTarget,
  mergedChatSummaryReaders,
  resolveCharacterNameMap,
  resolveChatSpeakerNames,
  resolveGroupGenerationMode,
  resolveRegenerationGameStateAnchor,
  resolveProviderTopK,
  buildRoleplaySummaryHistoryContext,
  resolveRoleplayChatSummaryPromptSource,
  resolveSummaryHistoryBudgetTokens,
  normalizeServiceTier,
  resolveVisibleGameStateAnchor,
  resolveBaseUrl,
  shouldInjectIdentityFallback,
  shouldEnableAgentsForGeneration,
  type PromptAttachment,
  chatHistoryDropStep,
} from "../generate/generate-route-utils.js";
import {
  buildGenerationPromptPresetCandidates,
  resolveGenerationPromptPresetChoices,
  type PromptPresetCandidateSource,
} from "./prompt-preset-selection.js";
import {
  appendSentMediaNotes,
  appendUserMediaNotes,
  isSentVideoAttachment,
  CONVERSATION_NO_REPEAT_INSTRUCTION,
  conversationPromptHistoryContent,
} from "./conversation-prompt-formatting.js";
import { createGameStateStorage, type GameStateVisibleAnchor } from "../../services/storage/game-state.storage.js";
import {
  buildCommittedTrackerContextBlock,
  injectCommittedTrackerContext,
  COMMITTED_TRACKER_AGENT_TYPES,
} from "../../services/generation/committed-tracker-context.js";
import {
  buildRuntimeAgentSectionEligibleTypes,
  makeRuntimeAgentSectionTokens,
  replaceRuntimeAgentSection,
  clearUnusedRuntimeAgentSections,
  type RuntimeAgentSectionTokens,
} from "../../services/generation/runtime-agent-sections.js";
import { loadPriorBeholderState } from "../../services/agents/beholder-state.js";
import { logger } from "../../lib/logger.js";
import {
  applyChatModelOverride,
  readChatDeletedModel,
  readChatFollowsMain,
  readChatModelOverride,
  resolveChatConnectionOrFallback,
} from "../../services/generation/connection-resolution.js";
import { readJobFallback, visionCaptionSettings } from "../../services/generation/job-fallback.js";
import { readFeatureModelConnections } from "../../services/storage/feature-model-connections.js";
import {
  DISABLED_IMAGE_CAPTIONING,
  resolveImageCaptioningRuntime,
  resolvePromptAttachmentInputs,
  resolveVisionCaptioningRuntime,
  withImageCaptionFallback,
} from "../../services/generation/image-captioning-runtime.js";
import { createReplyFallbackNotifier } from "./fallback-notification.js";
import { resolveGameGmPromptTemplate } from "../../services/generation/game-gm-prompt-runtime.js";

import {
  capabilityPromptLocation,
  claimedLorebookFallback,
  injectCapabilityContexts,
} from "../../services/generation/capability-prompt-runtime.js";
import { getCapabilityPromptContextPackageIds } from "../../services/capability-packages/capability-prompt-context.service.js";
import { notFound } from "../../utils/not-found.js";
import { isRecord } from "../../utils/large-json.js";
import { pickFromRandomPool } from "../../services/connections/random-pool.js";

type WrapFormat = "xml" | "markdown" | "none";
type DryRunPromptMessage = {
  id?: string | null;
  role: "system" | "user" | "assistant";
  content: string;
  images?: string[];
  files?: Array<{ type: string; data: string; filename?: string }>;
  contextKind?: "prompt" | "history" | "injection";
  characterId?: string | null;
  personaSnapshotName?: string | null;
  hiddenFromAICharacterIds?: string[];
  conversationStartForCharacterIds?: string[];
  whisperSourceId?: string;
  providerMetadata?: Record<string, unknown>;
};

// The {{context}} and {{memories}} placement macros a Conversation prompt may hold (aliases as in generate.routes.ts).
const CONVERSATION_CONTEXT_MACRO = /\{\{\s*(?:context|status)\s*\}\}/i;
const CONVERSATION_CONTEXT_MACRO_GLOBAL = /\{\{\s*(?:context|status)\s*\}\}/gi;
const CONVERSATION_COMMANDS_MACRO = /\{\{\s*(?:commands|commandList)\s*\}\}/i;
const CONVERSATION_COMMANDS_MACRO_GLOBAL = /\{\{\s*(?:commands|commandList)\s*\}\}/gi;
const CONVERSATION_MEMORIES_MACRO = /\{\{\s*(?:memories|memoryRecall)\s*\}\}/i;

function presetStringField(preset: Record<string, unknown> | null | undefined, field: string): string {
  const value = preset?.[field];
  return typeof value === "string" ? value.trim() : "";
}

function resolveDryRunLorebookTokenBudget(chatMeta: Record<string, unknown>): number | undefined {
  const raw = chatMeta.lorebookTokenBudget ?? chatMeta.generationLorebookTokenBudget;
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : undefined;
}

async function loadLatestGameSnapshot(
  app: FastifyInstance,
  chatId: string,
  visibleAnchor?: GameStateVisibleAnchor | null,
  excludeMessageId?: string | null,
): Promise<any | null> {
  return createGameStateStorage(app.db).getForGeneration(chatId, {
    preferLatestVisible: true,
    visibleAnchor,
    excludeMessageId,
  });
}

function formatTrackersContextBlock(args: {
  wrapFormat: WrapFormat;
  snap: any;
  beholderState?: unknown;
  chatMeta: Record<string, unknown>;
  chatEnableAgents: boolean;
  activeAgentIds: string[];
  characterFieldsOff: readonly CharacterTrackerField[];
  personaFieldSettings: Awaited<ReturnType<typeof loadPersonaStatsFieldSettings>>;
}): string | null {
  return buildCommittedTrackerContextBlock({
    chatEnableAgents: args.chatEnableAgents,
    activeAgentIds: args.activeAgentIds,
    latestGameState: args.snap,
    beholderState: args.beholderState,
    chatMetadata: args.chatMeta,
    wrapFormat: args.wrapFormat,
    characterFieldsOff: args.characterFieldsOff,
    personaFieldSettings: args.personaFieldSettings,
  });
}

function wrapConversationHistoryAndLastMessageInPlace(
  messages: DryRunPromptMessage[],
  wrapFormat: WrapFormat,
  opts?: { excludeTrailingImpersonationInstruction?: boolean },
): DryRunPromptMessage[] {
  if (wrapFormat === "none") return messages;

  // NOTE: This function is a dry-run-only compatibility shim for extensions.
  // - In preset mode, the real prompt pipeline may already apply <chat_history>/<last_message>.
  // - Extensions sometimes need the final assistant message wrapped too.
  // So we:
  //   1) Only apply <chat_history>/<last_message> if they are not already present.
  //   2) Additionally wrap the final assistant message (if present) as <last_assistant_message>.
  const hasPresetWrapping = (() => {
    for (const m of messages) {
      const c = m.content ?? "";
      if (wrapFormat === "xml") {
        if (
          c.includes("<last_message>") ||
          c.includes("</last_message>") ||
          c.includes("<chat_history>") ||
          c.includes("</chat_history>") ||
          c.includes("<recent_history>")
        ) {
          return true;
        }
      } else {
        if (c.includes("## Last Message") || c.includes("## Chat History") || c.includes("## Recent History"))
          return true;
      }
    }
    return false;
  })();

  const lastNonInstructionIdx = (() => {
    // Exclude the impersonation instruction (if present) from "conversation" selection.
    // This should be driven by explicit route state, not content sniffing.
    if (opts?.excludeTrailingImpersonationInstruction && messages.length > 0) {
      return messages.length - 2;
    }
    // No special exclusion requested: treat full array as the conversation candidate.
    return messages.length - 1;
  })();

  const historyIndexes = messages
    .map((message, index) => (message.contextKind === "history" ? index : -1))
    .filter((index) => index >= 0);
  const convoStart = historyIndexes[0] ?? messages.findIndex((m) => m.role === "user" || m.role === "assistant");
  if (convoStart < 0 || lastNonInstructionIdx < convoStart) return messages;

  const convoEnd = (() => {
    if (historyIndexes.length > 0) return historyIndexes[historyIndexes.length - 1]!;
    for (let i = lastNonInstructionIdx; i >= convoStart; i--) {
      const r = messages[i]!.role;
      if (r === "user" || r === "assistant") return i;
    }
    return -1;
  })();
  if (convoEnd < 0) return messages;

  // Copy so we can modify message contents in-place (aligns with marker-expander behavior).
  const out = messages.map((m) => ({ ...m }));

  const convoLen = convoEnd - convoStart + 1;
  if (convoLen <= 0) return messages;

  // Replicate the preset marker-expander behavior:
  // - Find the final message in the conversation slice
  // - Wrap everything before that as chat_history
  // - Wrap that final message as last_message
  const lastMessageIdx = convoEnd;
  const historyStartIdx = convoStart;
  const historyEndIdx = lastMessageIdx - 1;

  // 1) Only apply the normal preset-style wrapping if it's not already present.
  if (!hasPresetWrapping) {
    if (wrapFormat === "xml") {
      if (historyEndIdx >= historyStartIdx) {
        out[historyStartIdx] = {
          ...out[historyStartIdx]!,
          content: `<chat_history>\n${out[historyStartIdx]!.content}`,
        };
        out[historyEndIdx] = { ...out[historyEndIdx]!, content: `${out[historyEndIdx]!.content}\n</chat_history>` };
      }
      out[lastMessageIdx] = {
        ...out[lastMessageIdx]!,
        content: `<last_message>\n${out[lastMessageIdx]!.content}\n</last_message>`,
      };
    } else if (wrapFormat === "markdown") {
      if (historyEndIdx >= historyStartIdx) {
        out[historyStartIdx] = {
          ...out[historyStartIdx]!,
          content: `## Chat History\n${out[historyStartIdx]!.content}`,
        };
      }
      out[lastMessageIdx] = { ...out[lastMessageIdx]!, content: `## Last Message\n${out[lastMessageIdx]!.content}` };
    }
  }

  // 2) Additionally wrap the final assistant turn (if the conversation ends with assistant).
  // This is extension-oriented and intentionally NOT part of the standard preset pipeline.
  const lastMessageMarkerIdx = (() => {
    for (let i = convoStart; i <= convoEnd; i++) {
      const c = out[i]!.content ?? "";
      if (wrapFormat === "xml") {
        if (c.includes("<last_message>") || c.includes("</last_message>")) return i;
      } else {
        if (c.includes("## Last Message")) return i;
      }
    }
    return -1;
  })();

  const assistantToWrapIdx = (() => {
    // Older preset mode wrapped the last user message, leaving assistant replies unwrapped.
    // Prefer wrapping any assistant after an existing last_message marker for compatibility.
    if (lastMessageMarkerIdx >= 0) {
      for (let i = convoEnd; i > lastMessageMarkerIdx; i--) {
        if (out[i]!.role === "assistant") return i;
      }
      return -1;
    }

    // Fallback: if there is no last_message marker, just wrap the final assistant turn.
    if (out[convoEnd]!.role === "assistant") return convoEnd;
    return -1;
  })();

  if (assistantToWrapIdx >= 0) {
    // Pin the assistant message we intend to wrap, because we may reorder messages.
    const assistantMessageRef = out[assistantToWrapIdx]!;

    // If tracker context ended up *after* the assistant we want to tag, move it
    // before the assistant so the final assistant tag remains the tail of convo.
    //
    // This is a dry-run-only shim for extension previews. Tracker context is an
    // injection outside chat history, not part of the conversation slice.
    const isTrackerContextMessage = (m: DryRunPromptMessage): boolean => {
      if (m.contextKind !== "injection" && m.role !== "system") return false;
      const c = (m.content ?? "").trimStart();
      if (wrapFormat === "xml") return c.startsWith("<context>") || c.includes("\n</context>");
      return c.startsWith("# Context\n*(Established state as of the last message.");
    };

    const trackerIndicesAfter: number[] = [];
    for (let i = assistantToWrapIdx + 1; i < out.length; i++) {
      if (isTrackerContextMessage(out[i]!)) trackerIndicesAfter.push(i);
    }
    if (trackerIndicesAfter.length > 0) {
      const trackerMessages = trackerIndicesAfter.map((i) => out[i]!);
      for (let i = trackerIndicesAfter.length - 1; i >= 0; i--) {
        out.splice(trackerIndicesAfter[i]!, 1);
      }
      out.splice(assistantToWrapIdx, 0, ...trackerMessages);
    }

    const effectiveAssistantIdx = out.indexOf(assistantMessageRef);
    if (effectiveAssistantIdx < 0) return out;

    const c = out[effectiveAssistantIdx]!.content ?? "";
    const alreadyHasLastAssistant =
      wrapFormat === "xml"
        ? c.includes("<last_assistant_message>") || c.includes("</last_assistant_message>")
        : c.includes("## Last Assistant Message");
    if (!alreadyHasLastAssistant) {
      out[effectiveAssistantIdx] =
        wrapFormat === "xml"
          ? { ...out[effectiveAssistantIdx]!, content: `<last_assistant_message>\n${c}\n</last_assistant_message>` }
          : { ...out[effectiveAssistantIdx]!, content: `## Last Assistant Message\n${c}` };
    }
  }

  return out;
}

function parseJsonArray(value: unknown): unknown[] | null {
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function asNonEmptyString(value: unknown): string | null {
  if (typeof value === "string") {
    const t = value.trim();
    return t ? t : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const anyRec = value as Record<string, unknown>;
    if (typeof anyRec.id === "string") {
      const t = anyRec.id.trim();
      return t ? t : null;
    }
  }
  return null;
}

function parsePresetChoices(value: unknown): Record<string, string | string[]> | null {
  if (!value) return null;
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const out: Record<string, string | string[]> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v;
      else if (Array.isArray(v) && v.every((x) => typeof x === "string")) out[k] = v as string[];
    }
    return out;
  } catch {
    return null;
  }
}

export async function registerDryRunRoute(app: FastifyInstance) {
  const chats = createChatsStorage(app.db);
  const connections = createConnectionsStorage(app.db);
  const presets = createPromptsStorage(app.db);
  const decisionSettings = createAppSettingsStorage(app.db);
  const chars = createCharactersStorage(app.db);
  const regexScriptsStore = createRegexScriptsStorage(app.db);

  // Track active dry-runs so extensions can abort in-flight requests.
  // Keyed by runId to avoid colliding with normal /generate's chatId-keyed map.
  const activeDryRuns = new Map<string, { abortController: AbortController; chatId: string }>();

  /**
   * POST /api/generate/dryRun/abort
   * Abort an in-progress dry run by runId.
   */
  app.post("/dryRun/abort", async (req, reply) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const runId = typeof body.runId === "string" ? body.runId : "";
    if (!runId) return reply.status(400).send({ error: "runId is required" });

    const entry = activeDryRuns.get(runId);
    if (!entry) return reply.send({ aborted: false, reason: "No active dry run for this runId" });

    // Optional safety: if chatId is provided, require it match.
    const chatId = typeof body.chatId === "string" ? body.chatId : "";
    if (chatId && chatId !== entry.chatId) {
      return reply.status(400).send({ error: "chatId does not match the active dry run" });
    }

    logger.info("[dryRun/abort] Explicit abort requested: runId=%s chatId=%s", runId, entry.chatId);
    entry.abortController.abort();
    activeDryRuns.delete(runId);
    return reply.send({ aborted: true });
  });

  /**
   * POST /api/generate/dryRun
   * Runs the generation pipeline without side effects.
   *
   * Key differences from POST /api/generate:
   * - Does NOT persist messages, swipes, generation info, or prompt caches
   * - Does NOT run agents or tools (no agent resolution, no tool calls)
   * - Does NOT post to Discord webhooks
   * - Optional prompt injections are explicit opt-ins (lorebook/trackers/summary)
   *
   * Response:
   * - If streaming=false (default): JSON { content: string }
   * - If streaming=true: SSE stream of {type:"token"} then {type:"result"} then {type:"done"}
   *
   * Impersonate (same semantics as POST /api/generate with impersonate: true):
   * - Set impersonate: true to generate the user's next in-character line without persisting anything.
   * - userMessage is optional *direction* only (not added as a chat history turn); matches the main route.
   */
  app.post("/dryRun", async (req, reply) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const chatId = typeof body.chatId === "string" ? body.chatId : "";
    if (!chatId) return reply.status(400).send({ error: "chatId is required" });

    const chat = await chats.getById(chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const impersonate = body.impersonate === true;
    const streaming = body.streaming === true;
    const returnPrompt = body.returnPrompt === true;
    if (
      body.decisionDebug !== undefined &&
      ((body.decisionDebug !== "inspect" && body.decisionDebug !== "run") || !returnPrompt || streaming)
    ) {
      return reply
        .status(400)
        .send({ error: "Decision debugging requires inspect or run with returnPrompt and without streaming." });
    }
    const decisionDebugMode = body.decisionDebug as "inspect" | "run" | undefined;
    const wrapLastMessage = body.wrapLastMessage === true;
    // Normalize injection flags (support extension legacy-ish aliases).
    const resolvedInjectLorebook = body.injectLorebook === true || body.injectLorebookInjection === true;
    const resolvedInjectTrackers = body.injectTrackers === true || body.injectTrackerMetadata === true;
    const resolvedInjectChatSummary = body.injectChatSummary === true || body.injectChatSummaryInjection === true;

    const skipPreset = body.skipPreset === true;
    const presetText = typeof body.presetText === "string" ? body.presetText : "";

    // Resolve connection (allow override; otherwise use chat connection)
    // Extensions may send connectionId like presetId (number or `{id}`); accept it.
    const impersonateConnectionOverride = impersonate
      ? asNonEmptyString(body.impersonateConnectionId) ||
        (await readFeatureModelConnections(app.db)).impersonateConnectionId
      : null;
    const fallbackConnectionId = asNonEmptyString(body.connectionId) || ((chat.connectionId as string | null) ?? null);
    let connId = impersonateConnectionOverride || fallbackConnectionId;
    // Only a selection of the chat's own Model runs its catalog pick (decision 25): not a Random or impersonate pick.
    let runsChatModel = !impersonateConnectionOverride && fallbackConnectionId === chat.connectionId;

    if (connId === "random") {
      const pool = await connections.listRandomPool();
      if (!pool.length) return reply.status(400).send({ error: "No connections are marked for the random pool" });
      const picked = pickFromRandomPool(pool);
      connId = picked.id;
    }

    const resolveDryRunConnection = async (connectionId: string) =>
      connectionId === LOCAL_SIDECAR_CONNECTION_ID
        ? createLocalSidecarGenerationConnection()
        : await connections.getWithKey(connectionId);

    let conn = connId ? await resolveDryRunConnection(connId) : null;
    if (!conn && impersonateConnectionOverride && connId === impersonateConnectionOverride && fallbackConnectionId) {
      logger.warn(
        "[dryRun] Impersonate connection override %s was not found; falling back to chat/request connection",
        impersonateConnectionOverride,
      );
      connId = fallbackConnectionId;
      runsChatModel = fallbackConnectionId === chat.connectionId;
      if (connId === "random") {
        const pool = await connections.listRandomPool();
        if (!pool.length) return reply.status(400).send({ error: "No connections are marked for the random pool" });
        const picked = pickFromRandomPool(pool);
        connId = picked.id;
      }
      conn = connId ? await resolveDryRunConnection(connId) : null;
    }
    if (!conn) {
      conn = await resolveChatConnectionOrFallback(
        connections,
        connId || null,
        createReplyFallbackNotifier(reply),
        null,
        !connId && readChatFollowsMain(chat),
        readChatDeletedModel(chat),
      );
      if (conn) connId = conn.id;
    }
    if (!conn) {
      return reply
        .status(400)
        .send({ error: connId ? "API connection not found" : "No API connection configured for this chat" });
    }
    if (runsChatModel && connId === chat.connectionId) {
      conn = applyChatModelOverride(conn, readChatModelOverride(chat));
    }

    const baseUrl = resolveBaseUrl(conn);
    if (!baseUrl) return reply.status(400).send({ error: "No base URL configured for this connection" });

    // Summary entries live in their own table (#10629).
    const chatMeta: Record<string, unknown> = {
      ...(parseExtra(chat.metadata) as Record<string, unknown>),
      summaryEntries: await chats.getSummaryEntries(chat.id, chat.metadata),
    };
    const modelAccessPolicy = resolveModelAccessPolicy({
      provider: conn.provider,
      model: conn.model,
      maxContext: conn.maxContext,
    });
    const { suppressModelParameters, connectionMaxContext } = modelAccessPolicy;

    // Minimal, safe parameter defaults (still allow chat-level overrides)
    let temperature: number | undefined = 1;
    let maxTokens = 4096;
    let topP: number | undefined = 1;
    let topK = 0;
    let minP = 0;
    let frequencyPenalty = 0;
    let presencePenalty = 0;
    let showThoughts = true;
    // The send's starting level (generate.routes.ts), so a chat that sets none previews the level it sends (QC7 p11-03).
    let reasoningEffort: "low" | "medium" | "high" | "xhigh" | "maximum" | null =
      DEFAULT_GENERATION_PARAMS.reasoningEffort;
    let verbosity: "low" | "medium" | "high" | null = null;
    let serviceTier: "flex" | "priority" | null = null;
    let assistantPrefill = "";
    let customParameters: Record<string, unknown> = {};
    let enabledParameters: GenerationParameterSendMap | undefined;
    let stopSequences: string[] = [];
    let effectiveMaxContext = modelAccessPolicy.effectiveMaxContext;

    const connectionParams = parseStoredGenerationParameters(conn.defaultParameters);
    const chatParams = parseStoredGenerationParameters(chatMeta.chatParameters);
    const applyParameterOverrides = (params: typeof connectionParams) => {
      if (!params) return;
      if (typeof params.temperature === "number") temperature = params.temperature;
      if (typeof params.maxTokens === "number") maxTokens = params.maxTokens;
      topP = normalizeChatTopP(params.topP) ?? topP;
      if (typeof params.topK === "number") topK = params.topK;
      if (typeof params.minP === "number") minP = params.minP;
      if (typeof params.frequencyPenalty === "number") frequencyPenalty = params.frequencyPenalty;
      if (typeof params.presencePenalty === "number") presencePenalty = params.presencePenalty;
      if (typeof params.showThoughts === "boolean") showThoughts = params.showThoughts;
      if (params.reasoningEffort !== undefined) reasoningEffort = params.reasoningEffort;
      if (params.verbosity !== undefined) verbosity = params.verbosity;
      if (params.serviceTier !== undefined) serviceTier = normalizeServiceTier(params.serviceTier);
      if (typeof params.assistantPrefill === "string") assistantPrefill = params.assistantPrefill;
      customParameters = mergeCustomParameters(customParameters, params.customParameters);
      if (params.enabledParameters) enabledParameters = { ...(enabledParameters ?? {}), ...params.enabledParameters };
      // Kept as written: a leading newline ("\nUser:") is part of a stop string (as in resolveGenerationParameters).
      if (Array.isArray(params.stopSequences)) {
        stopSequences = params.stopSequences.filter((value) => value.trim().length > 0);
      }
      if (params === chatParams) {
        const implied = chatValueSendSwitches(params);
        if (implied) enabledParameters = { ...(enabledParameters ?? {}), ...implied };
      }

      effectiveMaxContext = mergeModelContextLimit(
        modelAccessPolicy,
        effectiveMaxContext,
        resolveStoredModelContextLimit(modelAccessPolicy, params),
      );
    };

    // Pull existing messages, apply the same conversation-start + context limit filtering
    const chatMode = (chat.mode as string) ?? "roleplay";
    // #9427: as in POST /api/generate, Roleplay only and only while impersonating.
    const impersonatePublicFaces = chatMode === "roleplay" && impersonate && body.impersonatePublicFaces === true;
    const sendPersonaPublicFace = sendsPersonaPublicFace(chatMode, chatMeta, { impersonate });
    const allCharacterIds: string[] = (() => {
      try {
        return JSON.parse((chat as any).characterIds as string);
      } catch {
        return [];
      }
    })();
    const allChatMessages = (await chats.listMessages(chatId)).map((message) =>
      chatMode === "roleplay" && message.role === "user"
        ? { ...message, content: parseRoleplayUserCommands(message.content).content }
        : message,
    );
    const advancedMemorySettings = normalizeAdvancedMemorySettings(chatMeta.advancedMemory);
    const advancedMemoryEnabled = chatMode === "roleplay" && advancedMemorySettings.enabled;
    // Prompt inspection previews the main reply; auxiliary dry-run generations
    // (including extension/agent calls) never perform or receive Advanced Recall.
    const advancedMemoryService = advancedMemoryEnabled && returnPrompt ? createAdvancedMemoryService(app.db) : null;
    let advancedMemoryPlacements: AdvancedMemoryPlacement[] = [];
    const dryRunActiveAgentIds = Array.isArray(chatMeta.activeAgentIds) ? (chatMeta.activeAgentIds as string[]) : [];
    const dryRunChatEnableAgents = shouldEnableAgentsForGeneration({
      chatEnableAgents: chatMeta.enableAgents === true,
      impersonate,
      impersonateBlockAgents: false,
    });
    const personaFieldSettings = await loadPersonaStatsFieldSettings(createAgentsStorage(app.db));
    const supportsHiddenFromAI = chatMode === "conversation" || chatMode === "roleplay";
    let startIdx = 0;
    for (let i = allChatMessages.length - 1; i >= 0; i--) {
      const extra = parseExtra(allChatMessages[i]!.extra);
      if (extra.isConversationStart) {
        startIdx = i;
        break;
      }
    }
    const scopedMessages = !advancedMemoryEnabled && startIdx > 0 ? allChatMessages.slice(startIdx) : allChatMessages;
    let chatMessages = supportsHiddenFromAI
      ? scopedMessages.filter((message: any) => !isMessageHiddenFromAI(message))
      : scopedMessages;
    const regenerateMessageId =
      typeof body.regenerateMessageId === "string" && body.regenerateMessageId.trim()
        ? body.regenerateMessageId.trim()
        : null;
    // #9999: a regenerate reads the reply it replaces as having no swipe, as the real request does.
    const loreSwipeOverride = regenerateMessageId ? new Map([[regenerateMessageId, -1]]) : undefined;
    const advancedRegenerationIndex = regenerateMessageId
      ? allChatMessages.findIndex((message) => message.id === regenerateMessageId)
      : -1;
    if (advancedMemoryEnabled && regenerateMessageId && advancedRegenerationIndex < 0) {
      return notFound(reply, "Regenerated message not found");
    }
    const advancedMemorySourceMessages =
      advancedRegenerationIndex >= 0 ? allChatMessages.slice(0, advancedRegenerationIndex) : allChatMessages;
    if (advancedMemoryEnabled) chatMessages = advancedMemorySourceMessages;
    if (chatMode === "roleplay" && regenerateMessageId) {
      const index = scopedMessages.findIndex((message) => message.id === regenerateMessageId);
      if (index >= 0) {
        const timelineIds = new Set(scopedMessages.slice(0, index).map((message) => message.id));
        chatMessages = chatMessages.filter((message) => timelineIds.has(message.id));
      }
    }
    if (chatMode === "roleplay" && !advancedMemoryEnabled) {
      chatMessages = capSummarizedHistory(chatMessages, chatMeta, {
        excludeMessageIds: regenerateMessageId ? [regenerateMessageId] : undefined,
        allMessages: allChatMessages,
      }).messages;
      chatMessages = retireStoredHistory(
        chatMessages,
        allChatMessages,
        await resolveStoredThroughIds({
          chatId,
          chatMeta,
          agentsStore: createAgentsStorage(app.db),
          longTermMemoryStoredThrough: longTermMemoryStoredThroughMessageId,
        }),
        {
          tail: resolveRetireStoredTail(chatMeta.retireStoredTailMessages),
          step: normalizeHistoryDropStep(chatMeta.historyDropStep),
        },
      );
    }
    const dryRunBeholderState = await loadPriorBeholderState({
      agentsStore: createAgentsStorage(app.db),
      chatId,
      chatMode,
      activeAgentIds: dryRunActiveAgentIds,
      chatEnableAgents: dryRunChatEnableAgents,
      excludeMessageId: regenerateMessageId,
    });
    const ownerSpatialProjection = await resolveOwnerSpatialProjection(
      chatId,
      regenerateMessageId ? { beforeMessageId: regenerateMessageId } : {},
      chatMeta,
    );
    const promptSpatialProjection =
      (ownerSpatialProjection?.ownerMode === "game" && chatMode === "game") ||
      (ownerSpatialProjection?.ownerMode === "roleplay" && chatMode === "roleplay")
        ? ownerSpatialProjection
        : null;
    const ownerSpatialLorebookEntryIds = promptSpatialProjection?.lorebookEntryIds ?? [];
    const visibleGameStateAnchor = regenerateMessageId
      ? resolveRegenerationGameStateAnchor(scopedMessages, regenerateMessageId)
      : resolveVisibleGameStateAnchor(allChatMessages);
    // A dry run without tracker injection sends no live values, so the cards keep theirs.
    const { personaPoolsLive, liveCharacterPoolKeys } = await resolveLivePromptPools({
      agentsEnabled: dryRunChatEnableAgents && resolvedInjectTrackers,
      activeAgentIds: dryRunActiveAgentIds,
      personaFieldSettings,
      characterFieldsOff: await loadCharacterTrackerFieldsOff(createAgentsStorage(app.db)),
      readSnapshot: () => loadLatestGameSnapshot(app, chatId, visibleGameStateAnchor, regenerateMessageId),
    });
    const contextMessageLimit = chatMeta.contextMessageLimit as number | null;
    // Advanced Memory sizes the history itself and hides the step control, so a saved step must not cut its Max messages.
    // Game chats run Advanced Memory too, so the step follows generation there even though this preview's other
    // Advanced Memory handling is roleplay-only.
    const historyDropStep = advancedMemoryEnabled ? 1 : chatHistoryDropStep(chatMeta, chatMode);

    // Ephemeral user line (normal dry run only): mirrors an unsaved "what if I said this" turn.
    // Impersonate mode does NOT add userMessage to history — same as POST /generate; direction is injected later.
    const rawUserMessage = typeof body.userMessage === "string" ? body.userMessage : "";
    const ephemeralUser =
      chatMode === "roleplay" && !impersonate && rawUserMessage
        ? prepareUserRoleplayCommands({
            content: rawUserMessage,
            extra: body.replyTo ? { replyTo: body.replyTo } : {},
            metadata: chatMeta,
            characters: [...(await resolveCharacterNameMap(allCharacterIds, (id) => chars.getById(id, chatId)))].map(
              ([id, name]) => ({ id, name }),
            ),
          })
        : { content: rawUserMessage, extra: body.replyTo ? { replyTo: body.replyTo } : {} };
    const userMessage = ephemeralUser.content;
    // Live generation's triggers, plus prompt_preview, so a preview selects the same lore a real turn would.
    const lorebookGenerationTriggers = [
      "prompt_preview",
      ...resolveLorebookGenerationTriggers(
        {
          impersonate,
          regenerateMessageId:
            typeof body.regenerateMessageId === "string" && body.regenerateMessageId.trim()
              ? body.regenerateMessageId
              : null,
          userMessage,
          generationGuide: typeof body.generationGuide === "string" ? body.generationGuide : null,
          generationGuideSource:
            body.generationGuideSource === "narrator" || body.generationGuideSource === "guide"
              ? body.generationGuideSource
              : null,
        },
        chatMode,
      ),
    ];
    const promptLastGenerationType = resolvePromptLastGenerationType({
      autonomous: body.autonomous,
      impersonate,
      generationGuide: body.generationGuide,
      generationGuideSource: body.generationGuideSource,
      regenerateMessageId,
      turnGameBots: body.turnGameBots,
      userMessage,
      attachments: body.attachments,
    });
    const lorebookScopeExclusions = resolveLorebookScopeExclusions(chatMode, chatMeta, {
      chatId,
      regenerateMessageId,
      currentLocation: capabilityPromptLocation(ownerSpatialProjection, chatMode),
    });
    const lorebookTokenBudget = resolveDryRunLorebookTokenBudget(chatMeta);
    if (!impersonate && rawUserMessage.trim()) {
      chatMessages = [
        ...chatMessages,
        {
          id: "__dryrun_user__",
          chatId,
          role: "user",
          characterId: null,
          content: userMessage,
          extra: JSON.stringify(ephemeralUser.extra),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          activeSwipeIndex: 0,
        } as any,
      ];
    }
    // After the unsaved user line, as a real send saves the user message before its limit: with steps, applying the
    // limit first could keep a whole step more than the send will.
    if (
      !advancedMemoryEnabled &&
      contextMessageLimit &&
      contextMessageLimit > 0 &&
      chatMessages.length > contextMessageLimit
    ) {
      chatMessages = applyContextMessageLimitWithPins(chatMessages, contextMessageLimit, undefined, historyDropStep);
    }
    const promptIdleDuration = resolvePromptIdleDuration(chatMessages, { excludeMessageId: "__dryrun_user__" });

    const excludePastReasoning = chatMeta.excludePastReasoning !== false;
    const pastReasoning = collectPastReasoningMetadata(
      regenerateMessageId ? chatMessages.filter((message: any) => message.id !== regenerateMessageId) : chatMessages,
      { ...chatMeta, pastReasoningLimit: 0 },
      conn.provider,
      conn.model,
    );
    const latestReplyUserMessageId = [...chatMessages].reverse().find((message) => message.role === "user")?.id;
    // Images are captioned as in a real turn; captions are not saved (a dry run has no side effects).
    const imageCaptioningArgs = {
      chatMeta,
      fallbackConnectionId: connId ?? null,
      connections,
      ...visionCaptionSettings(await readFeatureModelConnections(app.db)),
    };
    const imageCaptioning = chatMessages.some(
      (m: any) => extractImageAttachmentDataUrls(parseExtra(m.extra).attachments as PromptAttachment[]).length,
    )
      ? await resolveImageCaptioningRuntime(imageCaptioningArgs)
      : DISABLED_IMAGE_CAPTIONING;
    // ponytail: captions are not tied to the dry-run abort; link them if long caption runs need cancelling.
    const captionSignal = new AbortController().signal;
    const chatSpeakerNames =
      chatMode === "conversation" &&
      chatMessages.some((m: any) =>
        (parseExtra(m.extra).attachments as PromptAttachment[] | undefined)?.some(isSentVideoAttachment),
      )
        ? await resolveChatSpeakerNames(chars, chat)
        : [];
    let mappedMessages: DryRunPromptMessage[] = [];
    for (const m of chatMessages as any[]) {
      const extra = parseExtra(m.extra);
      const personaSnapshotName = m.role === "user" ? readPersonaSnapshotName(extra) : null;
      const attachments = extra.attachments as PromptAttachment[] | undefined;
      const { content, images, files } = await resolvePromptAttachmentInputs({
        content:
          chatMode === "roleplay" ? conversationPromptHistoryContent(m, chatMode) : ((m.content as string) ?? ""),
        attachments,
        imageCaptioning,
        signal: captionSignal,
      });
      const hiddenFromAICharacterIds = getMessageHiddenFromAICharacterIds(m);
      const conversationStartForCharacterIds = getMessageConversationStartCharacterIds(m);
      const providerMetadata = pastReasoning.get(m.id);
      mappedMessages.push({
        id: typeof m.id === "string" ? m.id : null,
        role: m.role === "narrator" ? ("system" as const) : (m.role as "user" | "assistant" | "system"),
        content: withLatestMessageReply(
          m.role === "assistant"
            ? appendSentMediaNotes(content, attachments, attachments, chatSpeakerNames)
            : m.role === "user"
              ? appendUserMediaNotes(content, attachments, personaSnapshotName)
              : content,
          extra.replyTo,
          m.role === "user" && m.id === latestReplyUserMessageId,
        ),
        contextKind: "history" as const,
        characterId: typeof m.characterId === "string" && m.characterId ? m.characterId : null,
        ...(personaSnapshotName ? { personaSnapshotName } : {}),
        ...(hiddenFromAICharacterIds.length ? { hiddenFromAICharacterIds } : {}),
        ...(conversationStartForCharacterIds.length ? { conversationStartForCharacterIds } : {}),
        ...(images.length ? { images } : {}),
        ...(files.length ? { files } : {}),
        ...(providerMetadata ? { providerMetadata } : {}),
      });
    }

    // Game mode prompt preview must mirror real generation: segment edits/deletes
    // made in the VN log are model-visible overlays, even though raw DB messages
    // still contain the original GM output.
    if (chatMode === "game") {
      applyAllSegmentEdits(mappedMessages, chatMeta, chatMessages);
    }

    // Build prompt messages
    let finalMessages: DryRunPromptMessage[] = [];
    // Blocks injected at a depth (World Info @depth, the Author's Note). Post-processing can merge them into a
    // nearby user message; Peek prompt uses these to name them inside it. Never sent to the provider.
    const injectedBlocks: PeekInjectedBlock[] = [];
    const noteDepthEntries = (entries: Array<{ content: string; depth: number }>) =>
      injectedBlocks.push(...worldInfoPeekBlocks(entries));
    let lorebookImageEntries: LorebookImageEntry[] = [];
    const trackerSectionTokens = new Map<string, RuntimeAgentSectionTokens>();
    const runtimeAgentSectionTypes = new Set<string>();
    let wrapFormat: WrapFormat = "xml";

    // Optional: fine-grained prompt assembly (server-side) for extensions.
    // If provided, we skip preset assembly and build from selected components.
    const promptParts = isRecord(body.promptParts) ? (body.promptParts as Record<string, unknown>) : null;

    const characterIds = resolveActiveCharacterIds(allCharacterIds, chatMeta, {
      mode: chatMode,
      allowEmpty: true,
    });
    const dryRunGroupChatMode = resolveGroupGenerationMode(chatMode, chatMeta.groupChatMode);
    const promptTargetCharacterId =
      typeof body.forCharacterId === "string" && characterIds.includes(body.forCharacterId)
        ? body.forCharacterId
        : advancedMemoryEnabled && dryRunGroupChatMode === "individual" && !impersonate
          ? (characterIds[0] ?? null)
          : null;
    const promptCharacterIds = resolvePromptCharacterIdsForTarget(characterIds, promptTargetCharacterId);
    const deferGroupPromptRegex =
      chatMode === "roleplay" &&
      allCharacterIds.length > 1 &&
      dryRunGroupChatMode === "individual" &&
      Boolean(promptTargetCharacterId) &&
      !impersonate;
    // #9425: the responder's prompt also gets the others' Public Faces, after scoping like a generation.
    const sendOtherPublicFaces = deferGroupPromptRegex && chatMeta.groupPublicFacesEnabled === true;
    // Peek's current context picks no responder in an Individual Roleplay group, so it shows every active character's
    // Public Face where the next reply gets the others'; each real turn leaves out the responder's own.
    const previewAllPublicFaces =
      body.previewAllPublicFaces === true &&
      !promptTargetCharacterId &&
      !impersonate &&
      chatMode === "roleplay" &&
      characterIds.length > 1 &&
      dryRunGroupChatMode === "individual" &&
      chatMeta.groupPublicFacesEnabled === true;
    // What each character's card adds to this preview, so scoping drops exactly the others' (#9904).
    const promptCardTexts = createPromptCardTexts();
    const promptGroupResponseOrder = (chatMeta.groupResponseOrder as string) ?? "sequential";
    const deferCharacterMacros =
      characterIds.length > 1 &&
      dryRunGroupChatMode === "individual" &&
      (promptGroupResponseOrder !== "manual" || chatMode === "conversation") &&
      !impersonate;
    const audienceCharacterIds = impersonate ? [] : promptTargetCharacterId ? [promptTargetCharacterId] : characterIds;
    // The character who receives whispers in this preview, matching the live route.
    const whisperTargetId = promptTargetCharacterId ?? (allCharacterIds.length === 1 ? allCharacterIds[0]! : null);
    const whisperViewerId =
      chatMode === "roleplay" &&
      !impersonate &&
      whisperTargetId &&
      (allCharacterIds.length === 1 || dryRunGroupChatMode === "individual")
        ? whisperTargetId
        : null;
    // Like the live route, only messages from the latest conversation start on can keep a whisper.
    const conversationStart = chatMessages
      .map((message) => parseExtra(message.extra).isConversationStart === true)
      .lastIndexOf(true);
    const hiddenWhisperIds =
      whisperViewerId && audienceCharacterIds.length === 1 && audienceCharacterIds[0] === whisperViewerId
        ? roleplayHiddenWhisperMessageIds(chatMessages.slice(Math.max(0, conversationStart)), whisperViewerId)
        : new Set<string>();
    if (advancedMemoryEnabled) {
      // Impersonation reads memory as its owner, without one character's knowledge range, as the live route does.
      const individualMemoryReader = dryRunGroupChatMode === "individual" && audienceCharacterIds.length > 0;
      // Memory's own preparation below narrows whisper-only messages to its window, as in the live route.
      const allowedIds = new Set([
        ...selectAdvancedMemoryMessages(
          advancedMemorySourceMessages,
          advancedMemorySettings,
          audienceCharacterIds.length ? audienceCharacterIds : characterIds,
          individualMemoryReader,
        ).map((message) => message.id),
        ...selectAdvancedMemoryWhisperOnlyIds(
          advancedMemorySourceMessages,
          advancedMemorySettings,
          audienceCharacterIds.length ? audienceCharacterIds : characterIds,
          individualMemoryReader,
        ),
      ]);
      // A hidden message keeps its whisper inside the same window as in the live prompt,
      // where only messages shown before memory selection can end it.
      const globallyHidden = new Set(chatMessages.filter(isMessageHiddenFromAI).map((message) => message.id));
      const windowStart = keptWindowStart(
        mappedMessages,
        (message) => !!message.id && allowedIds.has(message.id),
        (message) =>
          !!message.id &&
          message.id !== "__dryrun_user__" &&
          !allowedIds.has(message.id) &&
          !globallyHidden.has(message.id) &&
          !message.hiddenFromAICharacterIds?.some((id) => audienceCharacterIds.includes(id)),
      );
      mappedMessages = mappedMessages.filter(
        (message, index) =>
          message.id === "__dryrun_user__" ||
          (message.id &&
            (allowedIds.has(message.id) ||
              (hiddenWhisperIds.has(message.id) && windowStart >= 0 && index >= windowStart))),
      );
    }
    if (audienceCharacterIds.length > 0) {
      mappedMessages = filterPromptMessagesForCharacterAudience(mappedMessages, audienceCharacterIds, hiddenWhisperIds);
    }

    let summaryEmbeddingSource: Awaited<ReturnType<typeof resolveMemoryRecallEmbeddingSource>> | null = null;
    let summaryVectorizerAvailable = false;
    if (!advancedMemoryEnabled && chatMode === "roleplay" && chatMeta.semanticSummaryRetrievalEnabled === true) {
      try {
        summaryEmbeddingSource = await resolveMemoryRecallEmbeddingSource(app.db, {
          chatMetadata: chatMeta,
          connectionId: connId,
          activeConnection: conn,
          activeBaseUrl: baseUrl,
        });
        summaryVectorizerAvailable =
          summaryEmbeddingSource !== null ||
          (await isMemoryRecallVectorizerAvailable(app.db, {
            chatMetadata: chatMeta,
            connectionId: connId,
            activeConnection: conn,
            activeBaseUrl: baseUrl,
          }));
      } catch (error) {
        logger.warn(error, "[dryRun] Roleplay summary embedding setup failed; keeping all summaries in context");
      }
    }
    const ephemeralDryRunUserMessage = mappedMessages.find((message) => message.id === "__dryrun_user__");
    const ephemeralDryRunTokens =
      ephemeralDryRunUserMessage && typeof ephemeralDryRunUserMessage.content === "string"
        ? estimateTextTokens(ephemeralDryRunUserMessage.content) + 4
        : 0;
    const summaryHistoryBudgetTokens = resolveSummaryHistoryBudgetTokens({
      policy: { ...modelAccessPolicy, effectiveMaxContext },
      baseMaxTokens: maxTokens,
      parameterLayers: [connectionParams, chatParams],
      extraReserveTokens: ephemeralDryRunTokens,
    });
    const summaryVisibleMessages =
      promptParts?.includeHistory === false
        ? []
        : mappedMessages.filter(
            (message): message is (typeof mappedMessages)[number] & { id: string } =>
              typeof message.id === "string" && message.id.length > 0 && message.id !== "__dryrun_user__",
          );
    const activeChatSummarySource = advancedMemoryEnabled
      ? { text: null, layout: null }
      : await resolveRoleplayChatSummaryPromptSource({
          includeHeaders: resolveEffectiveChatSummaryIncludeHeaders(
            chatMeta,
            await decisionSettings.get(CHAT_SUMMARY_PROMPT_SETTINGS_KEY),
          ),
          chatMode,
          chatMetadata: chatMeta,
          messages: mappedMessages,
          excludeMessageIds: regenerateMessageId ? [regenerateMessageId] : undefined,
          historyContext: buildRoleplaySummaryHistoryContext({
            allMessages: allChatMessages,
            visibleMessages: summaryVisibleMessages,
            chatMetadata: chatMeta,
            contextBudgetTokens: summaryHistoryBudgetTokens,
          }),
          vectorizerAvailable: summaryVectorizerAvailable,
          embeddingOptions: { embeddingSource: summaryEmbeddingSource },
        });
    const activeChatSummary = activeChatSummarySource.text;

    // Persona resolution (same strategy as generation; read-only)
    let personaId: string | null = null;
    let personaName = "User";
    let personaDescription = "";
    let personaFields: Record<string, string> = {};
    let persona: any = null;
    let lorebookIdentityCharacterId: string | null = null;
    try {
      const identity = await resolveChatUserIdentity(chars, {
        id: chatId,
        personaId: chat.personaId,
        personaCharacterId: chat.personaCharacterId,
        mode: chatMode,
      });
      if (identity) {
        persona = identity;
        personaId = identity.source === "persona" ? identity.id : null;
        lorebookIdentityCharacterId = identity.source === "character" ? identity.id : null;
        personaName = identity.name;
        personaDescription = cardPromptText(identity.description);
        // Extension prompt parts that leave the persona out leave its worn items out too.
        personaFields = personaPromptFields(identity, { includeWardrobe: promptParts?.includePersona !== false });
      }
    } catch {
      /* non-critical */
    }
    const withIdentityLorebookScope = (ids: string[]) =>
      lorebookIdentityCharacterId && !ids.includes(lorebookIdentityCharacterId)
        ? [...ids, lorebookIdentityCharacterId]
        : ids;

    const promptPresetCandidates = skipPreset
      ? []
      : buildGenerationPromptPresetCandidates({
          chatMode,
          chatPromptPresetId: chat.promptPresetId,
          connectionPromptPresetId: conn.promptPresetId,
          impersonate,
          impersonatePromptPresetId: body.impersonatePresetId,
          requestPromptPresetId: body.presetId,
        });
    let effectivePresetId: string | null = null;
    let effectivePresetSource: PromptPresetCandidateSource | null = null;
    let effectivePreset: Awaited<ReturnType<typeof presets.getById>> | null = null;
    for (const candidate of promptPresetCandidates) {
      const candidatePreset = await presets.getById(candidate.id);
      if (candidatePreset) {
        effectivePresetId = candidate.id;
        effectivePresetSource = candidate.source;
        effectivePreset = candidatePreset;
        break;
      }
      if (candidate.source !== "chat") {
        logger.warn(
          "[dryRun] %s prompt preset override %s was not found; falling back to the next preset candidate",
          candidate.source,
          candidate.id,
        );
      }
    }

    // Choice selections are stored per-chat (chat metadata), not per prompt preset.
    // If a request or connection overrides the prompt preset, reusing the chat's stored selections can make it
    // *look* like the wrong preset is being used (because variables like {{role}} resolve to values
    // picked under a different preset).
    //
    // Dry-run-only behavior:
    // - If the request explicitly provides presetChoices, use those.
    // - Else if the effective preset differs from the chat's promptPresetId,
    //   start with empty choices so the assembler falls back to the preset's default/first options.
    // - Else fall back to the chat's stored selections.
    const requestChoices = parsePresetChoices((body as any).presetChoices);

    const chatChoicesFromMeta = (chatMeta.presetChoices ?? {}) as Record<string, string | string[]>;
    const isDifferentPresetOverride =
      !!effectivePresetId &&
      effectivePresetSource !== "chat" &&
      effectivePresetId !== ((chat.promptPresetId as string | null) ?? null);
    const presetDefaultChoices = effectivePreset ? (parsePresetChoices(effectivePreset.defaultChoices) ?? {}) : {};

    // The same merge as a real send: the preset's default choices, overlaid by the chat's own picks. Reading only
    // the chat's picks made a chat with none (an imported SillyTavern preset) preview the first options while the
    // send used the defaults.
    const chatChoices: Record<string, string | string[]> =
      requestChoices ??
      resolveGenerationPromptPresetChoices({
        presetSource: effectivePresetSource,
        selectedPresetDiffersFromChat: isDifferentPresetOverride,
        presetDefaultChoices,
        chatPresetChoices: chatChoicesFromMeta,
      });

    // This preset's sections, groups and choice blocks are wanted in three
    // places: decision texts, the deferred-variable claim, and assembly. Read
    // them once, the way the live route reuses `decisionPresetParts`.
    const readPresetParts = async (presetId: string) => {
      const [sections, groups, choiceBlocks] = await Promise.all([
        presets.listSections(presetId),
        presets.listGroups(presetId),
        presets.listChoiceBlocksForPreset(presetId),
      ]);
      return { sections, groups, choiceBlocks };
    };
    const presetPartsCache = new Map<string, ReturnType<typeof readPresetParts>>();
    const loadPresetParts = (presetId: string) => {
      const cached = presetPartsCache.get(presetId);
      if (cached) return cached;
      const pending = readPresetParts(presetId);
      presetPartsCache.set(presetId, pending);
      return pending;
    };
    const chatMacroVariables = normalizeChatMacroVariables(chatMeta.macroVariables);
    // Same base level as the parameters this preview reports below: the preset's when it assembles the prompt (not
    // with promptParts) or, in Conversation and Game, always; otherwise none.
    const presetUsesModeParameters = chatMode === "conversation" || chatMode === "game";
    const promptReasoning = resolveReasoningMacroValue({
      connection: conn,
      chatMode,
      chatParameters: chatMeta.chatParameters,
      baseReasoningEffort:
        !effectivePresetId || !effectivePreset || isStockMarinaraUniversalPreset(effectivePreset)
          ? reasoningEffort
          : presetUsesModeParameters
            ? (parseStoredGenerationParameters(effectivePreset.parameters)?.reasoningEffort ?? reasoningEffort)
            : promptParts
              ? reasoningEffort
              : (parsePresetParameters(effectivePreset.parameters).reasoningEffort ?? null),
    });
    const promptMacroContext = await buildPromptMacroContext({
      db: app.db,
      worldState: await loadLatestGameSnapshot(app, chatId, visibleGameStateAnchor, regenerateMessageId),
      characterIds: promptCharacterIds,
      groupCharacterIds: promptTargetCharacterId ? characterIds : undefined,
      personaName,
      personaDescription,
      personaFields,
      variables: {
        gameStoryboardKeyframeCount: String(normalizeGameStoryboardKeyframeCount(chatMeta.gameStoryboardKeyframeCount)),
      },
      localVariables: chatMacroVariables,
      groupScenarioOverrideText:
        typeof chatMeta.groupScenarioText === "string" && (chatMeta.groupScenarioText as string).trim()
          ? (chatMeta.groupScenarioText as string).trim()
          : null,
      lastInput:
        chatMode === "roleplay"
          ? latestRoleplayUserInput(mappedMessages, chatMessages)
          : [...mappedMessages].reverse().find((message) => message.role === "user")?.content,
      chatId,
      model: conn.model,
      reasoning: promptReasoning,
      lastGenerationType: promptLastGenerationType,
      idleDuration: promptIdleDuration,
      macroSources: [
        ...mappedMessages.map((message) => message.content),
        promptParts ? JSON.stringify(promptParts) : "",
        // Author's notes, a chat's own system or Game prompt, and the preset's mode prompts.
        JSON.stringify(chatMeta),
        effectivePreset ? JSON.stringify(effectivePreset) : "",
      ],
      nameCharacterReferences: !(
        !promptParts &&
        effectivePresetId &&
        effectivePreset &&
        chatMode !== "conversation" &&
        chatMode !== "game"
      ),
      swipeOverride: loreSwipeOverride,
    });
    const { profilesById: historyMacroProfilesById, unreadableIds } = await resolveCharacterMacroData(
      app.db,
      allCharacterIds,
      chatId,
    );
    const chatSummaryReaders = mergedChatSummaryReaders({
      characterIds,
      individual: dryRunGroupChatMode === "individual",
      impersonate,
      narratorCharacterId: advancedMemorySettings.narratorCharacterId,
      profilesById: historyMacroProfilesById,
      unreadableIds,
    });

    // Normal previews only read live answers. An explicit diagnostic request uses its
    // own cache; only run mode sends Decision requests, never the main generation.
    const decisionUnanswered = new Set<string>();
    // Statements past the per-turn limit, which generation would not ask either.
    const decisionDropped = new Set<string>();
    const decisionLimit = parseDecisionPromptQuestionLimit(
      await decisionSettings.get(DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY),
    );
    let decisionPlanKeys: string[] = [];
    let decisionSlotsUsed = 0;
    // Sticky and cooldown (#6582): the timers as they stand this turn, read and never saved.
    const previewDecisionTimers = readDecisionTimers(chatMeta[DECISION_TIMERS_METADATA_KEY]);
    const previewDecisionTurn = decisionTurnFor(previewDecisionTimers, latestTurnDecisionId(chatMessages));
    const heldDecisions: HeldDecisions = (kind, key, modifiers) =>
      heldDecision(previewDecisionTimers, previewDecisionTurn, kind, key, modifiers?.every, modifiers?.lasts);
    const decisionLocalSetting = await decisionSettings.get(DECISION_SETTINGS_KEYS.localDefault);
    const decisionConnection = await connections.getDefaultForDecision();
    const decisionConnectionId = decisionConnection?.id ?? null;
    // The cache key uses the setting as generation does; the report says whether it can serve.
    const decisionModelId = decisionLocalSetting ?? decisionConnectionId;
    const decisionModelSet = decisionModelUsable(decisionLocalSetting, decisionConnectionId);
    const decisionCacheKey = promptDecisionCacheKey(chatId, latestTurnDecisionId(chatMessages), decisionModelId);
    const decisionDebug: DecisionDebugReport | undefined = decisionDebugMode
      ? {
          mode: decisionDebugMode,
          createdAt: new Date().toISOString(),
          turnId: latestTurnDecisionId(chatMessages),
          model: decisionLocalSetting ?? decisionConnection?.model ?? null,
          results: [],
          requests: [],
        }
      : undefined;
    const testCache = decisionDebug ? new PromptDecisionTurnCache(1) : undefined;
    let testBackend: DecisionBackend | null | undefined;
    // Includes cold local startup, but cannot leave an abandoned test running forever.
    const testAbort = decisionDebug ? new AbortController() : undefined;
    if (testAbort)
      reply.raw.once("close", () => {
        if (!reply.raw.writableEnded) testAbort.abort();
      });
    const testSignal = testAbort ? AbortSignal.any([testAbort.signal, AbortSignal.timeout(180_000)]) : undefined;
    const answerPreviewDecisions = async (plan: PromptDecisionPlan) => {
      if (!decisionDebug) return cachedPromptDecisionAnswers(plan, decisionCacheKey);
      if (testBackend === undefined && plan.decisions.some((decision) => !decision.held)) {
        try {
          testBackend = await resolveDecisionBackend(
            {
              getLocalDefault: async () => decisionLocalSetting,
              getThinkingPreGeneration: async () =>
                (await decisionSettings.get(DECISION_SETTINGS_KEYS.thinkingPreGeneration)) === "true",
              getDefaultConnection: async () => decisionConnection,
              getConnectionWithKey: (id) => connections.getWithKey(id),
              inspection: decisionDebug,
            },
            testSignal,
          );
        } catch (error) {
          logger.warn(error, "[decision] Could not prepare the selected model for inspection");
          testBackend = null;
        }
      }
      return answerPromptDecisions({
        plan,
        backend: testBackend ?? null,
        inspection: decisionDebug,
        cache: testCache,
        cacheKey: decisionCacheKey,
        chatId,
        // An explicit test can wait for reasoning without changing the live pre-reply policy.
        afterReply: decisionDebugMode === "run",
        messages: chatMessages.map((message: any) => ({
          role: message.role,
          name:
            message.role === "user"
              ? personaName
              : (historyMacroProfilesById.get(message.characterId)?.name ?? "Narrator"),
          content: typeof message.content === "string" ? message.content : "",
        })),
        // Timers are read above, but test results never advance or save them.
      });
    };
    {
      const texts = collectTurnDecisionTexts({
        // The same sources generation plans from: preset sections only outside
        // Conversation and Game, where the conversation prompt takes their place.
        preset:
          // Custom prompt parts replace the preset's sections with their own text (below).
          !promptParts && effectivePresetId && effectivePreset && chatMode !== "conversation" && chatMode !== "game"
            ? { ...(await loadPresetParts(effectivePresetId)), choices: chatChoices }
            : undefined,
        ctx: promptMacroContext,
        extra: [
          // Prompt parts assemble this text and their extension blocks in place of the
          // preset's sections, so those are what they plan from.
          ...(promptParts && typeof promptParts.presetText === "string" ? [promptParts.presetText] : []),
          ...(promptParts
            ? (
                parseJsonArray(promptParts.extensionBlocks) ??
                (Array.isArray(promptParts.extensionBlocks) ? promptParts.extensionBlocks : [])
              ).flatMap((block) =>
                // Only system blocks are assembled (below), so only they are planned.
                isRecord(block) && block.role === "system" && typeof block.content === "string" ? [block.content] : [],
              )
            : []),
          personaDescription,
          activeChatSummary,
          chatMeta.groupScenarioText,
          ...(chatMode === "conversation"
            ? [
                typeof chatMeta.customSystemPrompt === "string" && chatMeta.customSystemPrompt.trim()
                  ? chatMeta.customSystemPrompt
                  : presetStringField(effectivePreset as Record<string, unknown> | null, "conversationPrompt"),
              ]
            : []),
          // Resolved in the same macro pass as the prompt.
          chatMeta.authorNotes,
          ...(chatMode === "game"
            ? gameGmPromptDecisionTexts(
                chatMeta,
                presetStringField(effectivePreset as Record<string, unknown> | null, "gamePrompt"),
              )
            : []),
        ],
      });
      const plan = planPromptDecisions(
        [{ texts, ctx: promptMacroContext, reachable: reachableDecisionStatements(texts, promptMacroContext) }],
        decisionLimit,
        { held: heldDecisions },
      );
      for (const statement of plan.dropped) decisionDropped.add(statement);
      decisionPlanKeys = plan.decisions.map((decision) => decision.key);
      decisionSlotsUsed = plan.decisions.filter((decision) => !decision.held).length;
      // Always an object, so answers for activating lorebook entries merge into it.
      promptMacroContext.decisions = {
        ...(plan.decisions.length > 0 ? await answerPreviewDecisions(plan) : {}),
        unanswered: decisionUnanswered,
      };
    }
    // Lorebook entries activated by a decision (#6570) read the answers this turn
    // already has. The preview never asks, and reports the statements it had none for.
    const lorebookDecisions = createLorebookDecisionResolver({
      macroContext: promptMacroContext,
      // Spent as generation spends it, so the preview drops what generation would.
      limit: Math.max(0, decisionLimit - decisionSlotsUsed),
      freeKeys: new Set(decisionPlanKeys),
      answer: answerPreviewDecisions,
      onUnanswered: (statement) => decisionUnanswered.add(statement),
      onDropped: (statement) => decisionDropped.add(statement),
      held: heldDecisions,
    });
    // Same claim as the live route: preset variables outrank chat variables but
    // their values arrive with the assembler, after history is resolved.
    // `!promptParts`: custom prompt parts replace the preset's sections and never
    // reach the assembler, so nothing would release a claimed name there.
    if (!promptParts && effectivePresetId && effectivePreset && chatMode !== "conversation" && chatMode !== "game") {
      const presetVariableNames = new Set<string>(parsePresetVariableNames(effectivePreset.variableValues));
      for (const choiceBlock of (await loadPresetParts(effectivePresetId)).choiceBlocks) {
        presetVariableNames.add(choiceBlock.variableName);
      }
      if (presetVariableNames.size > 0) promptMacroContext.deferredPresetVariableNames = presetVariableNames;
    }
    const resolveHistoryMessageMacros = <T extends { content: string; characterId?: string | null }>(
      messages: T[],
    ): T[] => resolvePromptMessageMacros(messages, promptMacroContext, historyMacroProfilesById);
    const resolvePromptMacros = (value: string) => resolveMacros(value, promptMacroContext);
    // The Conversation prompt and its {{outlet::…}} placeholders, filled after a lorebook step below (#10934).
    const conversationPromptTemplate =
      chatMode === "conversation"
        ? ((typeof chatMeta.customSystemPrompt === "string" && chatMeta.customSystemPrompt.trim()
            ? (chatMeta.customSystemPrompt as string)
            : null) ??
          (presetStringField(effectivePreset as Record<string, unknown> | null, "conversationPrompt") ||
            DEFAULT_CONVERSATION_PROMPT))
        : "";
    const conversationOutlets =
      chatMode === "conversation" ? deferConversationOutlets(conversationPromptTemplate) : null;
    let previewOutlets: Record<string, string> | undefined;
    // What the live route's lorebook and wardrobe keyword scans read (#10176): the history, a regenerated user
    // message (kept out of the history), and the narrator / guide direction.
    const regeneratedUserMessage = regenerateMessageId
      ? allChatMessages.find((message: any) => message.id === regenerateMessageId && message.role === "user")
      : undefined;
    const previewScanMessages = () =>
      buildLorebookScanMessagesWithGenerationGuide(
        [
          ...mappedMessages.map((message) => ({
            role: message.role as "user" | "assistant" | "system",
            content: message.content,
          })),
          ...(regeneratedUserMessage
            ? [{ role: "user" as const, content: resolvePromptMacros(String(regeneratedUserMessage.content ?? "")) }]
            : []),
        ],
        {
          generationGuide: typeof body.generationGuide === "string" ? body.generationGuide : null,
          generationGuideSource:
            body.generationGuideSource === "narrator" || body.generationGuideSource === "guide"
              ? body.generationGuideSource
              : null,
        },
        resolvePromptMacros,
      );
    const resolvePromptMacrosForLorebook = (value: string, lorebookEntryCounts?: Readonly<Record<string, number>>) => {
      setLorebookEntryCounts(promptMacroContext, lorebookEntryCounts);
      return resolveMacrosWithVariableSnapshot(value, promptMacroContext);
    };

    // Apply regex scripts to prompt messages (mirrors main /generate, but stays read-only).
    if (!deferGroupPromptRegex) {
      applyRegexScriptsToPromptMessages(mappedMessages, await regexScriptsStore.list(), {
        resolveMacros: (value, randomSeed) =>
          resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
        targetCharacterId: promptTargetCharacterId,
        targetPromptPresetId: effectivePresetId,
      });
    }

    for (const msg of mappedMessages) {
      msg.content = msg.content.replace(/\n([ \t]*\n){2,}/g, "\n\n");
    }
    mappedMessages = resolveHistoryMessageMacros(mappedMessages);
    const shouldPrefixGroupHistorySpeakers =
      characterIds.length > 1 &&
      chatMode !== "game" &&
      dryRunGroupChatMode === "individual" &&
      (chatMode === "conversation" || chatMeta.groupSpeakerNamesInHistory === true);
    if (shouldPrefixGroupHistorySpeakers && !deferGroupPromptRegex) {
      const characterNamesById = await resolveCharacterNameMap(allCharacterIds, (id) => chars.getById(id, chatId));
      mappedMessages = prefixGroupIndividualHistorySpeakers(mappedMessages, {
        personaName,
        characterNamesById,
      });
    }
    promptMacroContext.lastInput =
      chatMode === "roleplay"
        ? latestRoleplayUserInput(mappedMessages, chatMessages)
        : [...mappedMessages].reverse().find((message) => message.role === "user")?.content;

    const usePromptParts = !!promptParts;
    /** Game and Conversation presets skip assembly, so their lorebooks still need the optional scan below. */
    const presetAssemblesPrompt =
      !!effectivePresetId && !!effectivePreset && chatMode !== "conversation" && chatMode !== "game";
    /** The preset assembler already injected the cards' depth prompts, post-history and wardrobe note. */
    let assemblerInjectedAdvancedPrompts = false;
    if (!usePromptParts && chatMode === "conversation" && effectivePreset) {
      wrapFormat = normalizePromptWrapFormat(effectivePreset.wrapFormat);
    }
    // The lorebook scan this preview ran, if any: a failed package's fallback re-runs it (claimedLorebookFallback).
    let previewLorebookScan = null as Parameters<typeof claimedLorebookFallback>[0];
    if (usePromptParts) {
      // Pick wrap format (default xml). If not specified, fall back to the selected preset's wrapFormat (if any).
      if (
        promptParts.wrapFormat === "markdown" ||
        promptParts.wrapFormat === "none" ||
        promptParts.wrapFormat === "xml"
      ) {
        wrapFormat = normalizePromptWrapFormat(promptParts.wrapFormat);
      } else if (effectivePreset) {
        wrapFormat = normalizePromptWrapFormat(effectivePreset.wrapFormat);
      }

      type PromptPartKey =
        | "extensionBlocks"
        | "presetText"
        | "persona"
        | "characters"
        | "chatSummary"
        | "currentSceneSummary"
        | "recalledScenes"
        | "recalledMessages"
        | "lorebook"
        | "trackers"
        | "history"
        | "lastMessage";

      const includePersona = promptParts.includePersona !== false;
      const includeCharacters = promptParts.includeCharacters !== false;
      const includeHistory = promptParts.includeHistory !== false;
      const includeChatSummary = promptParts.includeChatSummary === true;
      const includeLorebook = promptParts.includeLorebook === true;
      const includeTrackers = promptParts.includeTrackers === true;

      const defaultOrder: PromptPartKey[] = [
        "extensionBlocks",
        "presetText",
        "persona",
        "characters",
        "chatSummary",
        "currentSceneSummary",
        "recalledScenes",
        "recalledMessages",
        "lorebook",
        "trackers",
        "history",
        "lastMessage",
      ];

      const requestedOrderRaw = Array.isArray(promptParts.order) ? (promptParts.order as unknown[]) : null;
      const requestedOrder = requestedOrderRaw
        ? requestedOrderRaw.map((k) => String(k)) // normalize
        : null;

      const order: PromptPartKey[] = (() => {
        if (!requestedOrder) return defaultOrder;
        const allowed = new Set<string>(defaultOrder);
        const seen = new Set<string>();
        const resolved: PromptPartKey[] = [];
        for (const k of requestedOrder) {
          if (!allowed.has(k) || seen.has(k)) continue;
          seen.add(k);
          resolved.push(k as PromptPartKey);
        }
        for (const k of defaultOrder) {
          if (seen.has(k)) continue;
          resolved.push(k);
        }
        return resolved;
      })();

      // Precompute parts (strings/messages) so order is deterministic.
      const extensionBlocksRaw =
        parseJsonArray(promptParts.extensionBlocks) ??
        (Array.isArray(promptParts.extensionBlocks) ? promptParts.extensionBlocks : null);
      const extensionBlocks: Array<{ role: "system"; content: string }> = [];
      if (extensionBlocksRaw?.length) {
        for (const block of extensionBlocksRaw) {
          if (!isRecord(block)) continue;
          const role = block.role === "system" ? "system" : null;
          const content = typeof block.content === "string" ? resolvePromptMacros(block.content) : "";
          if (role && content.trim()) extensionBlocks.push({ role: "system", content });
        }
      }

      const partsPresetText =
        typeof promptParts.presetText === "string" ? resolvePromptMacros(promptParts.presetText) : "";
      const presetTextBlock = partsPresetText.trim()
        ? wrapFormat === "xml"
          ? `<extension_preset>\n${partsPresetText.trim()}\n</extension_preset>`
          : wrapFormat === "markdown"
            ? `## Extension Preset\n${partsPresetText.trim()}`
            : partsPresetText.trim()
        : "";

      const personaBlock = (() => {
        if (!includePersona) return "";
        const personaLines: string[] = [];
        personaLines.push(`Name: ${personaName}`);
        const publicFace = sendPersonaPublicFace ? resolvePromptMacros(personaFields.publicFace ?? "").trim() : "";
        if (publicFace) {
          personaLines.push(`Public Face: ${publicFace}`);
          return wrapContent(personaLines.join("\n"), "Persona", wrapFormat).trim();
        }
        const resolvedPersonaDescription = resolvePromptMacros(personaDescription);
        const resolvedPersonaPersonality = resolvePromptMacros(personaFields.personality ?? "");
        const resolvedPersonaBackstory = resolvePromptMacros(personaFields.backstory ?? "");
        const resolvedPersonaAppearance = resolvePromptMacros(personaFields.appearance ?? "");
        const resolvedPersonaScenario = resolvePromptMacros(personaFields.scenario ?? "");
        if (resolvedPersonaDescription.trim()) personaLines.push(`Description: ${resolvedPersonaDescription.trim()}`);
        if (resolvedPersonaPersonality.trim()) personaLines.push(`Personality: ${resolvedPersonaPersonality.trim()}`);
        if (resolvedPersonaBackstory.trim()) personaLines.push(`Backstory: ${resolvedPersonaBackstory.trim()}`);
        if (resolvedPersonaAppearance.trim()) personaLines.push(`Appearance: ${resolvedPersonaAppearance.trim()}`);
        if (resolvedPersonaScenario.trim()) personaLines.push(`Scenario: ${resolvedPersonaScenario.trim()}`);
        const example = resolvePromptMacros(personaFields.example ?? "").trim();
        if (example) personaLines.push(`Example dialogue:\n${example}`);
        return wrapContent(personaLines.join("\n"), "Persona", wrapFormat).trim();
      })();

      const characterBlocks: string[] = [];
      if (includeCharacters && promptCharacterIds.length > 0) {
        const charRows = await Promise.all(promptCharacterIds.map((id) => chars.getById(id, chatId)));
        for (const [index, row] of charRows.entries()) {
          const characterId = promptCharacterIds[index]!;
          if (!row?.data) continue;
          try {
            const data = JSON.parse(row.data) as Record<string, unknown>;
            const name = typeof data.name === "string" ? data.name : "Character";
            const personality = cardPromptText(data.personality);
            const scenario = cardPromptText(data.scenario);
            const mesExample = cardPromptText(data.mes_example);
            const systemPrompt = cardPromptText(data.system_prompt);
            const postHistoryInstructions = cardPromptText(data.post_history_instructions);
            const extensions =
              data.extensions && typeof data.extensions === "object"
                ? (data.extensions as Record<string, unknown>)
                : {};
            const desc = cardPromptText(data.description);
            const characterMacroContext = {
              ...promptMacroContext,
              char: name,
              characterFields: {
                description: desc,
                personality,
                backstory: cardPromptText(extensions.backstory),
                appearance: cardPromptText(extensions.appearance),
                outfit: activeWardrobeOutfitText(data),
                publicFace: cardPromptText(extensions.publicFace),
                scenario,
                example: mesExample,
                systemPrompt,
                postHistoryInstructions,
              },
            };
            const resolveCharacterMacros = (value: string) => resolveMacros(value, characterMacroContext);

            const publicFace = impersonatePublicFaceText({ extensions }, impersonatePublicFaces);
            if (publicFace) {
              const face = resolveCharacterMacros(publicFace).trim();
              // "none" drops the name wrapper, so name the face in its own line.
              const faceBlock = wrapContent(
                `${wrapFormat === "none" ? name : "Public Face"}: ${face}`,
                name,
                wrapFormat,
              ).trim();
              if (faceBlock) characterBlocks.push(faceBlock);
              recordCardText(promptCardTexts.cards, characterId, faceBlock);
              continue;
            }

            const lines: string[] = [];
            const resolvedDesc = resolveCharacterMacros(desc);
            const resolvedPersonality = resolveCharacterMacros(personality);
            const resolvedBackstory = resolveCharacterMacros(cardPromptText(extensions.backstory));
            const resolvedAppearance = resolveCharacterMacros(cardPromptText(extensions.appearance));
            const resolvedScenario = resolveCharacterMacros(scenario);
            const resolvedMesExample = resolveCharacterMacros(mesExample);
            if (resolvedDesc.trim()) lines.push(resolvedDesc.trim());
            if (resolvedPersonality.trim()) lines.push(`Personality: ${resolvedPersonality.trim()}`);
            if (resolvedBackstory.trim()) lines.push(`Backstory: ${resolvedBackstory.trim()}`);
            if (resolvedAppearance.trim()) lines.push(`Appearance: ${resolvedAppearance.trim()}`);
            if (resolvedScenario.trim()) lines.push(`Scenario: ${resolvedScenario.trim()}`);
            if (resolvedMesExample.trim()) lines.push(`Example messages:\n${resolvedMesExample.trim()}`);

            const block = wrapContent(lines.join("\n\n"), name, wrapFormat).trim();
            if (block) characterBlocks.push(block);
            recordCardText(promptCardTexts.cards, characterId, block);
          } catch {
            // ignore malformed character JSON
          }
        }
      }

      const chatSummaryBlock = (() => {
        if (!includeChatSummary) return "";
        const summary = activeChatSummary ?? "";
        if (!summary) return "";
        return wrapContent(summary, "Chat Summary", wrapFormat);
      })();

      const lorebookPayload = includeLorebook
        ? await (async () => {
            if (conversationOutlets) {
              // This Lore block is placed before the Conversation prompt renders, so read the prompt once first, on
              // copies of its variables, to learn the Outlets a macro such as {{persona}} pulls in.
              const variables = { ...promptMacroContext.variables };
              resolveMacros(
                conversationPromptTemplate,
                conversationOutlets.macroContext({
                  ...promptMacroContext,
                  variables,
                  localVariables: { ...(promptMacroContext.localVariables ?? variables) },
                }),
                { deferConditionalOperand: isOutletConditionOperand },
              );
            }
            const activeLorebookIds: string[] = Array.isArray(chatMeta.activeLorebookIds)
              ? (chatMeta.activeLorebookIds as string[])
              : [];
            const lorebookResult = await processLorebooks(app.db, previewScanMessages(), null, {
              chatId,
              characterIds: withIdentityLorebookScope(promptCharacterIds),
              personaId,
              activeLorebookIds,
              forcedEntryIds: ownerSpatialLorebookEntryIds,
              excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
              excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
              capabilityProvider: lorebookScopeExclusions.capabilityProvider,
              wrapFormat,
              swipeOverride: loreSwipeOverride,
              tokenBudget: lorebookTokenBudget,
              chatEmbedding: null,
              entryStateOverrides:
                (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) &&
                typeof (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) === "object"
                  ? ((chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) as Record<
                      string,
                      { ephemeral?: number | null; enabled?: boolean }
                    >)
                  : undefined,
              entryTimingStates:
                (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) &&
                typeof (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) === "object"
                  ? ((chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) as Record<
                      string,
                      LorebookEntryTimingState
                    >)
                  : undefined,
              generationTriggers: lorebookGenerationTriggers,
              previewOnly: true,
              resolveContent: resolvePromptMacrosForLorebook,
              resolveDecisions: lorebookDecisions,
            });
            if (conversationOutlets) {
              lorebookResult.imageEntries = markConversationOutletImagesUsed(lorebookResult.imageEntries);
              previewOutlets = lorebookResult.outlets;
            }
            lorebookImageEntries = lorebookResult.imageEntries ?? [];
            const loreContent = [
              lorebookResult.worldInfoBefore,
              lorebookResult.worldInfoAfter,
              conversationOutlets?.unplaced(lorebookResult.outlets),
            ]
              .filter((content): content is string => typeof content === "string" && content.length > 0)
              .join("\n");
            const loreBlock = wrapContent(loreContent, "Lore", wrapFormat);
            previewLorebookScan = lorebookResult;
            return { loreBlock, depthEntries: lorebookResult.depthEntries };
          })()
        : { loreBlock: "", depthEntries: [] as any[] };

      const historyMessages = includeHistory
        ? (mappedMessages.map((m: any) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            contextKind: "history" as const,
            characterId: m.characterId ?? null,
            ...(m.whisperSourceId ? { whisperSourceId: m.whisperSourceId } : {}),
            ...(m.images ? { images: m.images } : {}),
            ...(m.files ? { files: m.files } : {}),
            ...(m.providerMetadata ? { providerMetadata: m.providerMetadata } : {}),
          })) as DryRunPromptMessage[])
        : [];

      const lastConvIdx = (() => {
        for (let i = historyMessages.length - 1; i >= 0; i--) {
          const r = historyMessages[i]?.role;
          if (r === "user" || r === "assistant") return i;
        }
        return -1;
      })();
      const historyWithoutLast = lastConvIdx >= 0 ? historyMessages.slice(0, lastConvIdx) : historyMessages;
      const lastMessage = lastConvIdx >= 0 ? historyMessages[lastConvIdx] : null;

      const trackersBlock = includeTrackers
        ? await (async () => {
            const snap = await loadLatestGameSnapshot(app, chatId, visibleGameStateAnchor, regenerateMessageId);
            return formatTrackersContextBlock({
              wrapFormat,
              snap,
              beholderState: dryRunBeholderState,
              chatMeta,
              chatEnableAgents: dryRunChatEnableAgents,
              activeAgentIds: dryRunActiveAgentIds,
              characterFieldsOff: await loadCharacterTrackerFieldsOff(createAgentsStorage(app.db)),
              personaFieldSettings,
            });
          })()
        : null;

      // Assemble finalMessages in the requested order.
      for (const key of order) {
        const memoryType = {
          chatSummary: "chat_summary",
          currentSceneSummary: "current_scene_summary",
          recalledScenes: "recalled_scenes",
          recalledMessages: "recalled_messages",
        } as const;
        if (advancedMemoryEnabled && key in memoryType) {
          const placement = createAdvancedMemoryPlacement(memoryType[key as keyof typeof memoryType], wrapFormat);
          advancedMemoryPlacements.push(placement);
          finalMessages.push({ role: placement.role, content: placement.token, contextKind: "prompt" });
          continue;
        }
        if (key === "extensionBlocks") {
          finalMessages.push(...extensionBlocks);
          continue;
        }
        if (key === "presetText") {
          if (presetTextBlock.trim()) finalMessages.push({ role: "system", content: presetTextBlock });
          continue;
        }
        if (key === "persona") {
          // `wrapContent(..., "Persona", "xml")` already yields a `<persona>` block.
          if (personaBlock) finalMessages.push({ role: "system", content: personaBlock });
          continue;
        }
        if (key === "characters") {
          if (characterBlocks.length > 0) {
            // In-place wrapping: attach characters markers onto the character blocks
            // instead of inserting extra system messages.
            const blocks = characterBlocks.map((block) => ({ role: "system" as const, content: block }));
            if (wrapFormat === "xml") {
              blocks[0] = { ...blocks[0]!, content: `<characters>\n${blocks[0]!.content}` };
              blocks[blocks.length - 1] = {
                ...blocks[blocks.length - 1]!,
                content: `${blocks[blocks.length - 1]!.content}\n</characters>`,
              };
            } else if (wrapFormat === "markdown") {
              blocks[0] = { ...blocks[0]!, content: `## characters\n${blocks[0]!.content}` };
            }
            finalMessages.push(...blocks);
          }
          continue;
        }
        if (key === "history") {
          if (historyWithoutLast.length > 0) {
            // In-place wrapping: attach chat_history markers onto the wrapped messages
            // instead of inserting extra system messages.
            const slice = historyWithoutLast.map((m) => ({ ...m }));
            if (wrapFormat === "xml") {
              slice[0] = { ...slice[0]!, content: `<chat_history>\n${slice[0]!.content}` };
              slice[slice.length - 1] = {
                ...slice[slice.length - 1]!,
                content: `${slice[slice.length - 1]!.content}\n</chat_history>`,
              };
            } else if (wrapFormat === "markdown") {
              slice[0] = { ...slice[0]!, content: `## Chat History\n${slice[0]!.content}` };
            }
            finalMessages.push(...slice);
          }
          continue;
        }
        if (key === "lastMessage") {
          if (lastMessage) {
            // In-place wrapping: attach last_message markers onto the message itself.
            const lm = { ...lastMessage };
            if (wrapFormat === "xml") {
              lm.content = `<last_message>\n${lm.content}\n</last_message>`;
            } else if (wrapFormat === "markdown") {
              lm.content = `## Last Message\n${lm.content}`;
            }
            finalMessages.push(lm);
          }
          continue;
        }
        if (key === "chatSummary") {
          if (!chatSummaryBlock) continue;
          const firstUserIdx = finalMessages.findIndex((m) => m.role === "user" || m.role === "assistant");
          const insertAt = firstUserIdx >= 0 ? firstUserIdx : finalMessages.length;
          finalMessages.splice(insertAt, 0, { role: "system", content: chatSummaryBlock });
          continue;
        }
        if (key === "lorebook") {
          if (!lorebookPayload.loreBlock) continue;
          const insertChunks: Array<{ role: "system"; content: string }> = [
            { role: "system", content: lorebookPayload.loreBlock },
          ];

          const firstUserIdx = finalMessages.findIndex((m) => m.role === "user" || m.role === "assistant");
          const insertAt = firstUserIdx >= 0 ? firstUserIdx : finalMessages.length;
          finalMessages.splice(insertAt, 0, ...insertChunks);
          continue;
        }
        if (key === "trackers") {
          if (!trackersBlock) continue;
          // Trackers already come out wrapped as `<context> ... </context>` when using XML.
          // In promptParts mode, honor `promptParts.order` strictly.
          finalMessages.push({ role: "user", content: trackersBlock, contextKind: "injection" });
          continue;
        }
      }
      // Depth entries go in once history is assembled, whatever the order and whether or not the lore block is empty
      // (a provider can return depth entries alone). They only make sense if chat messages are present.
      if (
        lorebookPayload.depthEntries.length > 0 &&
        finalMessages.some((m) => m.role === "user" || m.role === "assistant")
      ) {
        finalMessages = injectAtDepth(finalMessages as any, lorebookPayload.depthEntries) as any;
        noteDepthEntries(lorebookPayload.depthEntries);
      }
    } else if (effectivePresetId && effectivePreset && chatMode !== "conversation" && chatMode !== "game") {
      assemblerInjectedAdvancedPrompts = true;
      const preset = effectivePreset;
      wrapFormat = normalizePromptWrapFormat(preset.wrapFormat);
      const { sections, groups, choiceBlocks } = await loadPresetParts(effectivePresetId);

      const eligibleTypes = buildRuntimeAgentSectionEligibleTypes({
        enableAgents: dryRunChatEnableAgents,
        activeAgentIds: dryRunActiveAgentIds,
        chatMode: chatMode as "roleplay" | "conversation" | "game",
        configuredAgents: (await createAgentsStorage(app.db).list()).filter(
          (agent) => !isAgentConfigDeleted(agent.settings),
        ),
      });
      const packageIds = new Set(getCapabilityPromptContextPackageIds());
      for (const section of sections) {
        if (section.enabled !== "true" || section.isMarker !== "true" || !section.markerConfig) continue;
        try {
          const marker = JSON.parse(section.markerConfig) as { type?: string; agentType?: string };
          const id = marker.agentType;
          if (marker.type !== "agent_data" || !id || !eligibleTypes.has(id)) continue;
          runtimeAgentSectionTypes.add(id);
          if (!packageIds.has(id) && !(resolvedInjectTrackers && COMMITTED_TRACKER_AGENT_TYPES.has(id))) continue;
          trackerSectionTokens.set(id, makeRuntimeAgentSectionTokens(id, `preview_${crypto.randomUUID()}`));
        } catch {
          /* Ignore malformed marker config, as generation does. */
        }
      }
      const runtimeAgentData = Object.fromEntries(
        [...trackerSectionTokens].map(([id, tokens]) => [
          id,
          { text: tokens.placeholder, startToken: tokens.start, endToken: tokens.end },
        ]),
      );

      const assemblerInput: AssemblerInput = {
        sendOtherPublicFaces: sendOtherPublicFaces || previewAllPublicFaces,
        worldState: promptMacroContext.worldState,
        model: conn.model,
        reasoning: promptReasoning,
        deferMessagePostProcessing: true,
        db: app.db,
        preset: preset as any,
        sections: sections as any,
        groups: groups as any,
        choiceBlocks: choiceBlocks as any,
        chatChoices,
        localVariables: chatMacroVariables,
        chatId,
        characterIds: promptCharacterIds,
        lorebookCharacterIds: withIdentityLorebookScope(promptCharacterIds),
        groupCharacterIds: characterIds,
        // This preview is scoped to its responder below, as an Individual turn is.
        individualGroupTurns: deferGroupPromptRegex,
        cardTexts: promptCardTexts,
        // Injected below, after assembly.
        sharedReferenceSources: typeof chatMeta.authorNotes === "string" ? [chatMeta.authorNotes] : [],
        personaId,
        personaName,
        personaDescription,
        personaFields,
        sendPersonaPublicFace,
        personaPoolsLive,
        liveCharacterPoolKeys,
        personaStats: (() => {
          if (!persona?.personaStats) return undefined;
          if (typeof persona.personaStats !== "string") return persona.personaStats;
          try {
            return JSON.parse(persona.personaStats);
          } catch {
            return undefined;
          }
        })(),
        chatMessages: mappedMessages,
        historyDropStep,
        separateSummaryForCache: conn.enableCaching === "true",
        lorebookScanMessages: previewScanMessages(),
        chatSummary: resolvedInjectChatSummary ? activeChatSummary : null,
        chatSummaryReaders,
        chatSummaryLayout: activeChatSummarySource.layout,
        ...(advancedMemoryEnabled ? { advancedMemory: {}, deferAdvancedMemory: true } : {}),
        runtimeAgentData,
        enableAgents: false,
        activeAgentIds: [],
        activeLorebookIds: resolvedInjectLorebook
          ? Array.isArray(chatMeta.activeLorebookIds)
            ? (chatMeta.activeLorebookIds as string[])
            : []
          : [],
        forcedLorebookEntryIds: ownerSpatialLorebookEntryIds,
        excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
        excludedLorebookSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
        // Provider lore follows the same opt-in as the native lorebooks.
        capabilityLorebookContext: resolvedInjectLorebook ? lorebookScopeExclusions.capabilityProvider : undefined,
        swipeOverride: loreSwipeOverride,
        chatEmbedding: null,
        entryStateOverrides:
          (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) &&
          typeof (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) === "object"
            ? ((chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) as Record<
                string,
                { ephemeral?: number | null; enabled?: boolean }
              >)
            : undefined,
        entryTimingStates:
          (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) &&
          typeof (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) === "object"
            ? ((chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) as Record<
                string,
                LorebookEntryTimingState
              >)
            : undefined,
        lorebookTokenBudget,
        generationTriggers: lorebookGenerationTriggers,
        previewOnly: true,
        groupScenarioOverrideText:
          typeof chatMeta.groupScenarioText === "string" && (chatMeta.groupScenarioText as string).trim()
            ? (chatMeta.groupScenarioText as string).trim()
            : null,
        lastGenerationType: promptLastGenerationType,
        idleDuration: promptIdleDuration,
        impersonate,
        preserveImpersonatePresetSections: impersonate && effectivePresetSource === "impersonate",
        impersonatePublicFaces,
        deferCharacterMacros,
        decisions: promptMacroContext.decisions,
        lorebookDecisions,
      };

      const assembled = await assemblePrompt(assemblerInput);
      previewLorebookScan = assembled.lorebookScanResult ?? null;
      Object.assign(promptMacroContext.variables, assembled.macroVariables);
      // The Author's Note is resolved after assembly, so its `{{<ID>}}` macros need the preset's references.
      Object.assign(promptMacroContext, assembled.referenceMacros);
      // Values are in hand; deferred names resolve preset-first from here on,
      // and conditionals encoded during history resolution are settled now.
      delete promptMacroContext.deferredPresetVariableNames;
      decodeDeferredPresetConditionals(mappedMessages, promptMacroContext);
      promptMacroContext.agentData = {
        ...promptMacroContext.agentData,
        ...assembled.macroAgentData,
      };
      finalMessages = assembled.messages;
      lorebookImageEntries = assembled.lorebookScanResult?.imageEntries ?? [];
      // The assembler injects the preset's World Info @depth entries itself.
      noteDepthEntries(assembled.lorebookScanResult?.depthEntries ?? []);
      advancedMemoryPlacements = assembled.advancedMemoryPlacements ?? [];
      if (!isStockMarinaraUniversalPreset(effectivePreset)) {
        temperature = assembled.parameters.temperature;
        topP = assembled.parameters.topP ?? 1;
        topK = assembled.parameters.topK ?? 0;
        minP = assembled.parameters.minP ?? 0;
        frequencyPenalty = assembled.parameters.frequencyPenalty ?? 0;
        presencePenalty = assembled.parameters.presencePenalty ?? 0;
        showThoughts = assembled.parameters.showThoughts ?? true;
        reasoningEffort = assembled.parameters.reasoningEffort ?? null;
        verbosity = assembled.parameters.verbosity ?? null;
        serviceTier = assembled.parameters.serviceTier ?? null;
        assistantPrefill = assembled.parameters.assistantPrefill ?? "";
        customParameters = mergeCustomParameters(customParameters, assembled.parameters.customParameters);
        if (assembled.parameters.enabledParameters) {
          enabledParameters = { ...(enabledParameters ?? {}), ...assembled.parameters.enabledParameters };
        }
        stopSequences = (assembled.parameters.stopSequences ?? []).filter((value) => value.trim().length > 0);
      }
    }

    const modePresetParameters =
      effectivePresetId && effectivePreset && (chatMode === "conversation" || chatMode === "game")
        ? getPresetGenerationParameters(effectivePreset)
        : null;
    if (modePresetParameters) applyParameterOverrides(modePresetParameters);
    applyParameterOverrides(connectionParams);
    applyParameterOverrides(chatParams);
    // The samplers set on the Model and in Chat settings (DRY, XTC, repetition penalty…), merged as the real request
    // merges them (resolveGenerationParameters), so Inspect lists what is sent (QC panel 4, #5).
    customParameters = mergeCustomParameters(
      customParameters,
      resolveManagedGenerationParameters(
        definitionsForConnection(
          parseManagedGenerationParameterDefinitions(
            await createAppSettingsStorage(app.db).get(CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY),
          ),
          takesSelfHostedParameters(conn),
        ),
        connectionParams?.managedCustomParameters,
        chatParams?.managedCustomParameters,
      ),
    );

    if (!finalMessages.length) {
      // No (or skipped) preset: fall back to raw mapped messages without any agent/tool behavior.
      finalMessages = mappedMessages.map((m: any) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        characterId: m.characterId,
        ...(m.contextKind ? { contextKind: m.contextKind } : {}),
        ...(m.whisperSourceId ? { whisperSourceId: m.whisperSourceId } : {}),
        ...(m.providerMetadata ? { providerMetadata: m.providerMetadata } : {}),
        ...(m.images ? { images: m.images } : {}),
        ...(m.files ? { files: m.files } : {}),
      }));
    }

    // A Conversation turn is laid out as a send lays it out (generate.routes.ts): timestamped history grouped by day
    // with the saved day/week summaries, the key-details memory, the character cards and the current-context block.
    const identityFallbackPromptTemplateSources: string[] = [];
    // Added as the last user message, after the context block and lore, unless the prompt places {{commands}}.
    let conversationCommandsReminder: string | null = null;
    if (conversationOutlets) {
      const promptTimeZone =
        normalizePromptTimeZone(chatMeta.conversationTimeZone) ??
        normalizePromptTimeZone(body.userTimeZone) ??
        normalizePromptTimeZone(chatMeta.promptTimeZone);
      const nowInstant = new Date();
      const convoCharInfo = await resolveConversationPromptCharactersForPreview({
        chatId,
        characterIds,
        chars: { getById: (id) => chars.getById(id, chatId) },
        chats,
        promptNow: toZonedWallClockDate(nowInstant, promptTimeZone),
      });
      const convoCharNames = convoCharInfo.map((character) => character.displayName);
      const preparedHistory = await prepareConversationPromptHistory({
        finalMessages: finalMessages as GenerationPromptMessage[],
        chatMessages,
        scopedMessages,
        regenerateMessageId,
        chatMeta,
        chatId,
        chats,
        chars,
        characterIds,
        allCharacterIds,
        convoCharInfo,
        convoCharNames,
        personaName,
        nowInstant,
        promptTimeZone,
        wrapFormat,
        connection: {
          provider: conn.provider,
          apiKey: conn.apiKey,
          model: conn.model,
          maxContext: conn.maxContext,
          openrouterProvider: conn.openrouterProvider,
          maxTokensOverride: conn.maxTokensOverride,
        },
        connectionId: conn.id,
        baseUrl,
        previewOnly: true,
      });
      finalMessages = preparedHistory.finalMessages as DryRunPromptMessage[];
      const charNameList = convoCharNames.join(", ") || "the character";
      identityFallbackPromptTemplateSources.push(conversationPromptTemplate);
      const renderedConversationPrompt = resolveMacros(
        conversationPromptTemplate.replace(/\{\{charName\}\}/g, charNameList).replace(/\{\{userName\}\}/g, personaName),
        conversationOutlets.macroContext(promptMacroContext),
        // A block that tests an Outlet waits for the lorebook step, as in the live route.
        { deferConditionalOperand: isOutletConditionOperand },
      );
      let conversationSystemPrompt = formatConversationInstructionsForWrap(
        `${renderedConversationPrompt}\n${CONVERSATION_NO_REPEAT_INSTRUCTION}`,
        wrapFormat,
      );
      if (preparedHistory.importantMemoryBlock && !CONVERSATION_MEMORIES_MACRO.test(conversationPromptTemplate)) {
        conversationSystemPrompt += "\n\n" + preparedHistory.importantMemoryBlock;
      }
      finalMessages = [{ role: "system", content: conversationSystemPrompt }, ...finalMessages];
      const conversationContextBlock = buildConversationCurrentContextBlock({
        nowInstant,
        promptTimeZone,
        convoCharInfo,
        finalMessages,
        personaName,
        userMessage: rawUserMessage,
        userStatus: typeof body.userStatus === "string" ? body.userStatus : null,
        userActivity: typeof body.userActivity === "string" ? body.userActivity : null,
        wrapFormat,
      });
      if (CONVERSATION_CONTEXT_MACRO.test(conversationPromptTemplate)) {
        finalMessages = finalMessages.map((message) => ({
          ...message,
          content: message.content.replace(CONVERSATION_CONTEXT_MACRO_GLOBAL, conversationContextBlock).trim(),
        }));
      } else if (conversationContextBlock) {
        finalMessages.push({ role: "user", content: conversationContextBlock });
      }
      const agentsStore = createAgentsStorage(app.db);
      const commandsReminder = impersonate
        ? null
        : await buildConversationCommandsReminder({
            enabled: chatMeta.characterCommands !== false,
            chatMode: "conversation",
            chatMeta,
            characterIds,
            personaName,
            chatId,
            chats,
            chars,
            agentsStore,
            db: app.db,
            wrapFormat,
            resolvePromptMacros,
            videoCommandAllowed:
              automaticVideoAllowed(
                allChatMessages.filter((message) => message.id !== regenerateMessageId),
                chatMeta,
                await loadVideoRunInterval(agentsStore, chatMeta),
                true,
                regenerateMessageId,
              ) && (await hasChatVideoConnection(app.db, chatMeta)),
          });
      if (CONVERSATION_COMMANDS_MACRO.test(conversationPromptTemplate)) {
        finalMessages = finalMessages.map((message) => ({
          ...message,
          content: message.content.replace(CONVERSATION_COMMANDS_MACRO_GLOBAL, commandsReminder ?? "").trim(),
        }));
      } else {
        conversationCommandsReminder = commandsReminder;
      }
    }
    if (chatMode === "game") {
      const setupConfig =
        chatMeta.gameSetupConfig &&
        typeof chatMeta.gameSetupConfig === "object" &&
        !Array.isArray(chatMeta.gameSetupConfig)
          ? (chatMeta.gameSetupConfig as Record<string, unknown>)
          : null;
      const customPrompt = resolveGameGmPromptTemplate(chatMeta, setupConfig);
      const selectedGamePrompt = presetStringField(effectivePreset as Record<string, unknown> | null, "gamePrompt");
      const gamePromptTemplate = customPrompt ?? (selectedGamePrompt || DEFAULT_GAME_SYSTEM_PROMPT);
      const renderedGamePrompt = resolvePromptMacros(gamePromptTemplate);
      finalMessages = [{ role: "system", content: renderedGamePrompt }, ...finalMessages];
    }

    // Optional injection: extension-provided preset text (read-only, explicit opt-in via presetText)
    if (presetText.trim()) {
      const block =
        wrapFormat === "xml"
          ? `<extension_preset>\n${presetText.trim()}\n</extension_preset>`
          : wrapFormat === "markdown"
            ? `## Extension Preset\n${presetText.trim()}`
            : presetText.trim();
      finalMessages = [{ role: "system", content: block }, ...finalMessages];
    }

    // Optional injection: chat summary (when not handled by preset assembler)
    if (
      !advancedMemoryEnabled &&
      !usePromptParts &&
      !effectivePresetId &&
      resolvedInjectChatSummary &&
      chatMode !== "roleplay" &&
      chatMode !== "conversation"
    ) {
      const summary = activeChatSummary ?? "";
      if (summary) {
        const block = wrapContent(summary, "Chat Summary", wrapFormat);
        const firstUserIdx = finalMessages.findIndex((m) => m.role === "user" || m.role === "assistant");
        const insertAt = firstUserIdx >= 0 ? firstUserIdx : finalMessages.length;
        finalMessages.splice(insertAt, 0, { role: "system", content: block });
      }
    }

    if (advancedMemoryEnabled && advancedMemoryPlacements.length === 0) {
      advancedMemoryPlacements = ADVANCED_MEMORY_MARKER_TYPES.map((type) =>
        createAdvancedMemoryPlacement(type, wrapFormat),
      );
      const firstHistoryIndex = finalMessages.findIndex((message) => message.contextKind === "history");
      finalMessages.splice(
        firstHistoryIndex >= 0 ? firstHistoryIndex : finalMessages.length,
        0,
        ...advancedMemoryPlacements.map((placement) => ({
          role: placement.role,
          content: placement.token,
          contextKind: "prompt" as const,
        })),
      );
    }

    // Optional injection: lorebooks (presets that assemble the prompt handle lorebooks in the assembler)
    if (!usePromptParts && !presetAssemblesPrompt && resolvedInjectLorebook) {
      const activeLorebookIds: string[] = Array.isArray(chatMeta.activeLorebookIds)
        ? (chatMeta.activeLorebookIds as string[])
        : [];
      const lorebookResult = await processLorebooks(app.db, previewScanMessages(), null, {
        chatId,
        characterIds: withIdentityLorebookScope(promptCharacterIds),
        personaId,
        forcedEntryIds: ownerSpatialLorebookEntryIds,
        activeLorebookIds,
        excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
        excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
        capabilityProvider: lorebookScopeExclusions.capabilityProvider,
        wrapFormat,
        swipeOverride: loreSwipeOverride,
        tokenBudget: lorebookTokenBudget,
        chatEmbedding: null,
        entryStateOverrides:
          (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) &&
          typeof (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) === "object"
            ? ((chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) as Record<
                string,
                { ephemeral?: number | null; enabled?: boolean }
              >)
            : undefined,
        entryTimingStates:
          (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) &&
          typeof (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) === "object"
            ? ((chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) as Record<
                string,
                LorebookEntryTimingState
              >)
            : undefined,
        generationTriggers: lorebookGenerationTriggers,
        previewOnly: true,
        resolveContent: resolvePromptMacrosForLorebook,
        resolveDecisions: lorebookDecisions,
      });
      if (conversationOutlets) {
        lorebookResult.imageEntries = markConversationOutletImagesUsed(lorebookResult.imageEntries);
        previewOutlets = lorebookResult.outlets;
      }
      lorebookImageEntries = lorebookResult.imageEntries ?? [];
      previewLorebookScan = lorebookResult;
      // A Conversation prompt's unplaced Outlet entries join the Lore block, as in the live route.
      const loreContent = [
        lorebookResult.worldInfoBefore,
        lorebookResult.worldInfoAfter,
        conversationOutlets?.unplaced(lorebookResult.outlets),
      ]
        .filter((content): content is string => typeof content === "string" && content.length > 0)
        .join("\n");
      if (loreContent) {
        const loreBlock = wrapContent(loreContent, "Lore", wrapFormat);
        const firstUserIdx = finalMessages.findIndex((m) => m.role === "user" || m.role === "assistant");
        const insertAt = firstUserIdx >= 0 ? firstUserIdx : finalMessages.length;
        finalMessages.splice(insertAt, 0, { role: "system", content: loreBlock });
      }
      if (lorebookResult.depthEntries.length > 0) {
        finalMessages = injectAtDepth(finalMessages as any, lorebookResult.depthEntries) as any;
        noteDepthEntries(lorebookResult.depthEntries);
      }
    }
    // Without the lorebook step the Outlets stay empty, as they would with no active entry.
    if (conversationOutlets) {
      conversationOutlets.settleVariables(promptMacroContext, previewOutlets);
      decodeDeferredRelocationConditionals(
        finalMessages,
        {},
        conversationOutlets.scannedContext(promptMacroContext, previewOutlets),
      );
    }
    finalMessages = fillConversationOutletMessages(finalMessages, conversationOutlets, previewOutlets);

    // Like the live route: whenever the preset assembler didn't run (Conversation and Game skip it), inject here.
    if (!assemblerInjectedAdvancedPrompts) {
      const characterAdvancedPromptIds = resolveCharacterAdvancedPromptIds(promptCharacterIds, chatMode, chatMeta);
      const characterAdvancedPromptEntries = await collectCharacterAdvancedPromptEntries(
        app.db,
        characterAdvancedPromptIds,
        promptMacroContext,
        wrapFormat,
        undefined,
        impersonatePublicFaces,
        promptCardTexts,
        promptParts?.includeCharacters === false
          ? []
          : resolveCharacterAdvancedPromptIds(characterIds, chatMode, chatMeta),
        previewScanMessages(),
      );
      if (characterAdvancedPromptEntries.length > 0) {
        finalMessages = injectAtDepth(finalMessages as any, characterAdvancedPromptEntries) as any;
      }
    }

    // As the send does: every N of the person's messages (with the one being typed), merged into a message of its role.
    const authorsNoteSettings = readAuthorsNoteSettings(chatMeta);
    const authorNotes =
      authorsNoteSettings &&
      isAuthorsNoteDue(
        authorsNoteSettings.interval,
        allChatMessages.filter((message) => message.role === "user").length +
          (chatMessages.some((message) => message.id === "__dryrun_user__") ? 1 : 0),
      )
        ? resolveMacros(
            authorsNoteSettings.text,
            promptMacroContext,
            deferCharacterMacros ? { deferCharacterMacros: "all" } : undefined,
          ).trim()
        : "";
    if (authorsNoteSettings && authorNotes) {
      const placed = injectAuthorsNote(finalMessages, { ...authorsNoteSettings, content: authorNotes });
      finalMessages = placed.messages;
      injectedBlocks.push({ label: "authorsNote", depth: placed.depth, content: authorNotes });
    }

    // The character cards and persona a send adds when no preset places them (Roleplay without a preset, and every
    // Conversation turn), with the same helper and in the same order as generate.routes.ts.
    if (!usePromptParts && shouldInjectIdentityFallback({ chatMode, presetId: effectivePresetId })) {
      const charInfo = await loadCharacterPromptInfo({ chars, characterIds, chatMode, chatId });
      injectIdentityFallbackMessages({
        messages: finalMessages as GenerationPromptMessage[],
        charInfo,
        promptTargetCharacterId,
        promptMacroContext,
        wrapFormat,
        personaName,
        personaDescription,
        personaFields,
        persona,
        promptTemplateSources: identityFallbackPromptTemplateSources,
        resolvePromptMacros,
        isConversation: chatMode === "conversation",
        impersonatePublicFaces,
        cardTexts: promptCardTexts,
      });
      // Same condition as the real send, which appends the summary here whether or not the request asks to inject it.
      if (chatMode === "roleplay" && !effectivePreset && !advancedMemoryEnabled) {
        finalMessages = appendFallbackChatSummaryToSystemPrompt(
          finalMessages as GenerationPromptMessage[],
          activeChatSummary ?? null,
          wrapFormat,
          promptMacroContext,
          deferCharacterMacros ? { deferCharacterMacros: "all" } : undefined,
          chatSummaryReaders,
          activeChatSummarySource.layout,
          conn.enableCaching === "true",
        ) as DryRunPromptMessage[];
      }
    }

    // The linked chat's influences and notes, as the next reply would get them. Peek uses up none (#10825).
    await injectConnectedConversationPromptBlocks({
      chatMode: chatMode as ChatMode,
      connectedChatId: chat.connectedChatId,
      isSceneChat: chatMeta.sceneStatus === "active",
      chatId,
      chats,
      finalMessages: finalMessages as any,
      influenceMode: impersonate ? "none" : regenerateMessageId ? "replay" : "preview",
      readOnly: true,
      replayExtra: regenerateMessageId
        ? parseExtra(allChatMessages.find((message) => message.id === regenerateMessageId)?.extra)
        : null,
      personaName,
      characterName: characterNameLookup(chars),
    });

    // Optional injection: tracker context (read-only snapshot)
    const resolvedInjectTrackersForRun = usePromptParts ? false : resolvedInjectTrackers;
    if (resolvedInjectTrackersForRun) {
      const snap = projectGameSnapshotLocation(
        await loadLatestGameSnapshot(app, chatId, visibleGameStateAnchor, regenerateMessageId),
        ownerSpatialProjection,
      );
      injectCommittedTrackerContext({
        messages: finalMessages,
        wrapFormat,
        latestGameState: snap,
        beholderState: dryRunBeholderState,
        chatMetadata: chatMeta,
        chatEnableAgents: dryRunChatEnableAgents,
        activeAgentIds: dryRunActiveAgentIds,
        characterFieldsOff: await loadCharacterTrackerFieldsOff(createAgentsStorage(app.db)),
        personaFieldSettings,
        placeSection: (agentType, content) => {
          const tokens = trackerSectionTokens.get(agentType);
          return !!tokens && replaceRuntimeAgentSection(finalMessages, tokens, content);
        },
        dedupeLastMessageWrappers,
        findTrackerContextInsertIndex,
      });
    }

    const capabilityPromptContext = await injectCapabilityContexts(
      finalMessages,
      {
        chatId,
        chatMeta,
        mode: chatMode,
        targetCharacterIds: promptTargetCharacterId ? [promptTargetCharacterId] : characterIds,
        personaId,
        placedAgentTypes: [...runtimeAgentSectionTypes],
        wrapFormat,
        regenerateMessageId: regenerateMessageId ?? null,
        currentLocation: capabilityPromptLocation(ownerSpatialProjection, chatMode),
        preview: true,
      },
      app.db,
      trackerSectionTokens,
      { claimedLorebooks: claimedLorebookFallback(previewLorebookScan, lorebookScopeExclusions) },
    );
    lorebookImageEntries = [
      ...lorebookImageEntries,
      ...capabilityPromptContext.restoredLorebookScans.flatMap((scan) => scan.imageEntries ?? []),
    ];
    clearUnusedRuntimeAgentSections(finalMessages, trackerSectionTokens);
    if (conversationCommandsReminder) finalMessages.push({ role: "user", content: conversationCommandsReminder });

    if (deferGroupPromptRegex) {
      const regexScripts = await regexScriptsStore.list();
      const regexSpeakerNames = shouldPrefixGroupHistorySpeakers
        ? await resolveCharacterNameMap(allCharacterIds, (id) => chars.getById(id, chatId))
        : null;
      finalMessages = scopeIndividualGroupMessagesForTarget(
        finalMessages,
        promptTargetCharacterId,
        [...historyMacroProfilesById].map(([id, profile]) => ({ ...profile, id, mesExample: profile.example })),
        (history) => {
          applyRegexScriptsToPromptMessages(history, regexScripts, {
            resolveMacros: (value, randomSeed) =>
              resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
            targetCharacterId: promptTargetCharacterId,
            targetPromptPresetId: effectivePresetId,
          });
          if (regexSpeakerNames) {
            const prefixed = prefixGroupIndividualHistorySpeakers(history, {
              personaName,
              characterNamesById: regexSpeakerNames,
              recipientScoped: true,
            });
            history.forEach((message, index) => {
              message.content = prefixed[index]!.content;
            });
          }
        },
        promptCardTexts,
      );
      // #9425: the same block a generation adds for this responder, after scoping like there. #10253: in the
      // preset's Others' Public Faces slot when it has one.
      if (sendOtherPublicFaces && promptTargetCharacterId) {
        placeOtherPublicFacesBlock(
          finalMessages,
          buildOtherPublicFacesBlock({
            profilesById: historyMacroProfilesById,
            activeCharacterIds: characterIds,
            targetCharacterId: promptTargetCharacterId,
            promptMacroContext,
            wrapFormat,
          }),
        );
      }
    }

    // #9425 / #10253: Peek's every-face block, in the preset's Others' Public Faces slot when it has one.
    let allPublicFacesShown = false;
    if (previewAllPublicFaces) {
      const block = buildOtherPublicFacesBlock({
        profilesById: historyMacroProfilesById,
        activeCharacterIds: characterIds,
        targetCharacterId: "",
        promptMacroContext,
        wrapFormat,
      });
      placeOtherPublicFacesBlock(finalMessages, block);
      allPublicFacesShown = Boolean(block);
    }

    // ── Impersonate: same instruction block as POST /api/generate (no DB writes) ──
    if (impersonate) {
      const impersonateInstruction = buildImpersonateInstruction({
        customPrompt: body.impersonatePromptTemplate ?? chatMeta.impersonatePrompt,
        direction: userMessage,
        personaName,
        personaDescription,
      });
      finalMessages.push({ role: "user", content: impersonateInstruction });
    }

    // Optional post-processing: in preset mode, re-wrap conversation as <chat_history> + <last_message>.
    // This is a stopgap for extension debugging; promptParts mode already controls this via order.
    if (wrapLastMessage && !usePromptParts) {
      finalMessages = wrapConversationHistoryAndLastMessageInPlace(finalMessages, wrapFormat, {
        excludeTrailingImpersonationInstruction: impersonate,
      });
    }

    const generationGuideInstruction = buildGenerationGuideInstruction(body.generationGuide, promptMacroContext);
    if (generationGuideInstruction) {
      finalMessages.push({
        role: "system",
        content: generationGuideInstruction,
      });
    }

    if (typeof chatParams?.assistantPrefill === "string") assistantPrefill = chatParams.assistantPrefill;
    finalMessages = injectOwnerSpatialPrompt(finalMessages, promptSpatialProjection);
    dedupeLastMessageWrappers(finalMessages);
    // Mirror the live route's provider-boundary macro guard so Peek Prompt is
    // both accurate and incapable of exposing late raw identity macros (#3704).
    finalMessages = resolveHistoryMessageMacros(finalMessages);
    // Blocks deferred for a pending preset variable are settled here as well:
    // the history array decoded above is a copy taken before the assembler
    // merge. Gated to the modes that can claim a name, so a Conversation
    // relocation token its own decode deliberately preserved is never consumed.
    if (chatMode !== "conversation" && chatMode !== "game") {
      decodeDeferredPresetConditionals(finalMessages, promptMacroContext);
    }

    if (chatMode === "roleplay") {
      appendRoleplayWhispers(
        finalMessages,
        chatMessages,
        impersonate
          ? { id: persona?.id ?? "user", kind: "persona" }
          : whisperViewerId
            ? { id: whisperViewerId, kind: "character" }
            : null,
        characterIds.includes(chatMeta.roleplayCommandNarratorId as string)
          ? (chatMeta.roleplayCommandNarratorId as string)
          : null,
      );
      if (!impersonate) {
        appendRoleplayMessageNotes(
          finalMessages,
          chatMessages,
          whisperViewerId ? { id: whisperViewerId, kind: "character" } : null,
        );
      }
    }

    if (chatMode === "roleplay" && !impersonate) {
      const personalCharacters = [
        ...(await resolveCharacterNameMap(allCharacterIds, (id) => chars.getById(id, chatId))),
      ].map(([id, name]) => ({ id, name }));
      const target = promptTargetCharacterId ?? (allCharacterIds.length === 1 ? allCharacterIds[0]! : null);
      const individual = dryRunGroupChatMode === "individual";
      const endIndex = regenerateMessageId
        ? scopedMessages.findIndex((message) => message.id === regenerateMessageId)
        : -1;
      const agentConfigs = await createAgentsStorage(app.db).list();
      const availableAgentIds = new Set(
        BUILT_IN_AGENTS.filter(
          (agent) =>
            !isBuiltInAgentRuntimeDisabled(agent.id) &&
            !agentConfigs.some((config) => config.type === agent.id && isAgentConfigDeleted(config.settings)),
        ).map((agent) => agent.id),
      );
      appendRoleplayPromptTail(
        finalMessages,
        buildRoleplayPersonalContext({
          messages:
            endIndex >= 0
              ? scopedMessages.slice(0, endIndex)
              : [...scopedMessages, ...chatMessages.filter((message) => message.id === "__dryrun_user__")],
          metadata: chatMeta,
          characters: personalCharacters,
          characterId: target,
          individual,
          format: wrapFormat,
        }),
        buildRoleplayCommandsReminder({
          metadata: chatMeta,
          characterId: allCharacterIds.length === 1 || individual ? target : null,
          privateAvailable: Boolean(target) && (allCharacterIds.length === 1 || individual),
          availableAgentIds,
          format: wrapFormat,
          characterNames: personalCharacters.map((character) => character.name),
        }),
        wrapFormat,
      );
    }

    // ── Parameter normalization (mirror /api/generate) ──
    // The model as the send reads it for capabilities (resolveGenerationParameters): tag prefixes and modifier suffixes
    // off, so a reasoning level resolves the same way.
    const modelLower = capabilityModelId(conn.model ?? "");
    const providerLower = (conn.provider ?? "").toLowerCase();
    if (keepsCodexDefaultEffort(providerLower, connectionParams, chatParams)) reasoningEffort = null;

    const resolvedEffort = resolveProviderReasoningEffort({
      provider: providerLower,
      model: modelLower,
      reasoningEffort,
    });

    // When reasoning effort is set, force showThoughts on (matches /generate's display behavior).
    if (resolvedEffort && !showThoughts) {
      showThoughts = true;
    }

    // enableThinking activates provider reasoning mode (separate from showing thoughts).
    const enableThinking = !!resolvedEffort;
    const providerReasoningEffort: ChatOptions["reasoningEffort"] =
      enabledParameters?.reasoningEffort === false
        ? undefined
        : reasoningEffort === null && !resolvedEffort
          ? providerLower === "openai_chatgpt"
            ? undefined
            : "none"
          : (resolvedEffort ?? undefined);

    // Claude 4.5+ sampling parameter restrictions
    const modelLc = (conn.model ?? "").toLowerCase();

    // Claude adaptive-only models: ALL sampling params removed except max_tokens (provider returns 400 otherwise).
    const isClaudeNoSampling = isClaudeNoSamplingModel(modelLc);
    if (isClaudeNoSampling) {
      temperature = undefined;
      topP = undefined;
      topK = 0;
      frequencyPenalty = 0;
      presencePenalty = 0;
    }

    // Claude 4.5/4.6: only temperature supported — strip other sampling params.
    const isClaudeTemperatureOnly =
      !isClaudeNoSampling &&
      (/claude-(opus|sonnet)-4-[56]/.test(modelLc) || /claude-(opus|sonnet)-4\.[56]/.test(modelLc));
    // Claude Opus/Sonnet 4.5 and 4.6 reject temperature and top_p together, so top_p goes; top_k is still accepted.
    if (isClaudeTemperatureOnly) {
      topP = undefined;
      frequencyPenalty = 0;
      presencePenalty = 0;
    }
    const providerTopK = resolveProviderTopK(topK);

    const rawProvider: BaseLLMProvider =
      connId === LOCAL_SIDECAR_CONNECTION_ID
        ? withConnectionAdmissionProvider(getLocalSidecarProvider() as any, LOCAL_SIDECAR_CONNECTION_ID)
        : createLLMProvider(
            conn.provider,
            baseUrl,
            conn.apiKey,
            conn.maxContext,
            conn.openrouterProvider,
            conn.maxTokensOverride,
            conn.claudeFastMode === "true",
            conn.treatAsLocalEndpoint === "true",
            conn.defaultParameters,
            connId ?? undefined,
          );

    const referenceImages = new Set<string>();
    const chatImages = new Set(finalMessages.flatMap((message) => message.images ?? []));
    await appendLorebookImageMessages(finalMessages, lorebookImageEntries, {
      rememberImage: (dataUrl) => referenceImages.add(dataUrl),
    });
    // Mirror the real send path: the prompt ends on the Assistant Prefill, after everything above.
    const prefillTurn = endPromptOnAssistantPrefill(
      finalMessages,
      !impersonate && assistantPrefill.trim()
        ? resolveHistoryMessageMacros([{ role: "assistant" as const, content: assistantPrefill }])[0]!
        : null,
      !rejectsFinalAssistantMessage(conn.provider ?? "", conn.model ?? ""),
      (message) => {
        const source = message.id ? allChatMessages.find((saved) => saved.id === message.id) : undefined;
        return source ? conversationPromptHistoryContent(source, chatMode) : undefined;
      },
    );
    const provider = withImageCaptionFallback(
      withLorebookImageCompatibility(
        rawProvider,
        referenceImages,
        () => logger.warn("Dry-run model rejected lorebook reference images; retrying with text"),
        chatImages,
      ),
      () => resolveVisionCaptioningRuntime(imageCaptioningArgs),
    );

    // Mirror /api/generate: normalize + fit prompt to context

    // Collapse 3+ consecutive blank lines to save tokens
    for (const m of finalMessages) {
      m.content = m.content.replace(/\n([ \t]*\n){2,}/g, "\n\n");
    }

    const toProviderMessages = (
      promptMessages: Array<{
        role: "system" | "user" | "assistant";
        content: string;
        contextKind?: "prompt" | "history" | "injection";
        scopedToUserRole?: boolean;
        historyCacheBreakpoint?: boolean;
        summaryCacheSegment?: boolean;
        historyPart?: "past" | "recent";
        images?: string[];
        files?: Array<{ type: string; data: string; filename?: string }>;
        providerMetadata?: Record<string, unknown>;
      }>,
    ): ChatMessage[] =>
      promptMessages.map((message) => ({
        role: message.role,
        content: message.content,
        ...(message.contextKind ? { contextKind: message.contextKind } : {}),
        ...(message.scopedToUserRole ? { scopedToUserRole: true } : {}),
        ...(message.historyCacheBreakpoint ? { historyCacheBreakpoint: true } : {}),
        ...(message.summaryCacheSegment ? { summaryCacheSegment: true } : {}),
        ...(message.historyPart ? { historyPart: message.historyPart } : {}),
        ...(message.images?.length ? { images: message.images } : {}),
        ...(message.files?.length ? { files: message.files } : {}),
        ...(message.providerMetadata ? { providerMetadata: message.providerMetadata } : {}),
      }));

    // The fallback the send path would use (Impersonate's own first, else the Main fallback), so Peek keeps the older
    // history part's end apart exactly when the request does. A failed read only loses that, not the preview.
    const impersonateFallbackConnection = impersonateConnectionOverride
      ? await readFeatureModelConnections(app.db)
          .then((features) =>
            readJobFallback(connections, features, "impersonateFallbackConnectionId", impersonateConnectionOverride),
          )
          .catch(() => null)
      : null;
    const mainFallbackConnection =
      impersonateFallbackConnection ?? (await connections.getFallbackForMain().catch(() => null));
    const keepHistoryCacheBoundary = keepsHistoryCacheBoundary(conn, mainFallbackConnection);
    const prepareProviderMessages = (messages: ChatMessage[]): ChatMessage[] => {
      return postProcessMessages(
        messages,
        {
          ...(effectivePreset && !isStockMarinaraUniversalPreset(effectivePreset)
            ? parseStoredGenerationParameters(effectivePreset.parameters)
            : {}),
          ...connectionParams,
          ...chatParams,
        },
        prefillTurn.endsOnPrefill,
        { keepHistoryCacheBoundary },
      );
    };

    let advancedContext: Awaited<ReturnType<typeof prepareAdvancedMemoryContext>> | null = null;
    if (!advancedMemoryService)
      finalMessages = resolveAdvancedMemoryPrompt(finalMessages, advancedMemoryPlacements, {});
    try {
      if (advancedMemoryService) {
        advancedContext = await prepareAdvancedMemoryContext({
          service: advancedMemoryService,
          chatId,
          settings: advancedMemorySettings,
          sourceMessages: advancedMemorySourceMessages,
          messages: finalMessages,
          placements: advancedMemoryPlacements,
          audienceCharacterIds,
          audienceMode: impersonate ? "owner" : undefined,
          maxContext: Math.min(effectiveMaxContext ?? Infinity, connectionMaxContext ?? Infinity),
          maxTokens,
          query:
            userMessage ||
            [...advancedMemorySourceMessages].reverse().find((message) => message.role === "user")?.content,
          readOnly: true,
          toProviderMessages: (messages) =>
            prepareProviderMessages(limitPastReasoningMetadata(toProviderMessages(messages), chatMeta)),
        });
      }
    } catch (err) {
      logger.error(err, "[dryRun] Advanced Memory preparation failed");
      const message = err instanceof Error ? err.message : "Dry run memory preparation failed";
      if (streaming && !returnPrompt) {
        startSseReply(reply, { "X-Accel-Buffering": "no" });
        sendSseEvent(reply, { type: "error", data: message });
        sendSseEvent(reply, { type: "done", data: "" });
        reply.raw.end();
        return;
      }
      return reply.status(500).send({ error: message });
    }
    const fitPreview = () =>
      advancedContext
        ? {
            messages: advancedContext.providerMessages,
            maxTokensForSend: advancedContext.maxTokens,
            contextFit: undefined,
          }
        : // The main-reply preview keeps the newest message whole like a real send, and shows the same error when it
          // cannot fit. Auxiliary dry-run generations (extension and agent calls) still shorten it.
          fitMessagesForModelAccess({
            messages: limitPastReasoningMetadata(toProviderMessages(finalMessages as any), chatMeta),
            policy: { ...modelAccessPolicy, effectiveMaxContext },
            maxTokens,
            keepLatestUserTurn: returnPrompt,
            historyDropStep,
          });
    let fit: ReturnType<typeof fitPreview>;
    try {
      fit = fitPreview();
    } catch (err) {
      if (!returnPrompt) throw err;
      return reply.status(400).send({ error: err instanceof Error ? err.message : "The prompt does not fit" });
    }
    if (advancedContext) effectiveMaxContext = advancedContext.maxContext;
    const providerMessages = advancedContext ? fit.messages : prepareProviderMessages(fit.messages);
    const maxTokensForSend = fit.maxTokensForSend;

    // Prompt preview mode: return the exact prompt shape that would be sent.
    if (returnPrompt) {
      // A setting this provider and model never put in the request (min_p and top_k beyond a self-hosted server,
      // verbosity beyond GPT-5) is left out too, so Inspect lists what the request body would carry, as Peek does.
      const reachesRequest = relevantGenerationParameters({
        provider: conn.provider,
        model: conn.model,
        baseUrl: resolveBaseUrl(conn),
        reasoningEffort,
      });
      const sentParameter = <T>(key: GenerationParameterSendKey, value: T): T | undefined =>
        suppressModelParameters ||
        enabledParameters?.[key] === false ||
        (key !== "reasoningEffort" && !reachesRequest.has(key))
          ? undefined
          : value;
      if (decisionDebug && advancedMemoryService && advancedMemorySettings.decisionEnabled) {
        // These are historical observations, not proof that a saved prompt can be reused today.
        let recall: AdvancedMemoryDecisionDiagnostics | undefined;
        // Characters who reply one by one each recall alone, so show only the inspected character's own (#7264),
        // also for an inactive character, whose prompt preview falls back to an active one.
        const inspectedCharacterId =
          typeof body.forCharacterId === "string" && body.forCharacterId
            ? body.forCharacterId
            : promptTargetCharacterId;
        const recallOwner = dryRunGroupChatMode === "individual" ? inspectedCharacterId : null;
        for (const message of [...allChatMessages].reverse()) {
          if (recallOwner && message.characterId !== recallOwner) continue;
          const saved = advancedMemoryDecisionDiagnosticsSchema.safeParse(
            parseExtra(parseExtra(message.extra).advancedMemoryReceipt).decisionRecall,
          );
          if (saved.success) {
            recall = saved.data;
            break;
          }
        }
        const sceneCheck = advancedMemoryDecisionDiagnosticsSchema.safeParse(
          parseExtra(chatMeta.advancedMemoryState).decisionSceneCheck,
        );
        decisionDebug.advancedMemory = {
          ...(recall ? { recall } : {}),
          ...(sceneCheck.success ? { sceneCheck: sceneCheck.data } : {}),
        };
      }
      if (decisionDebug)
        for (const statement of decisionDropped) {
          if (!decisionDebug.results.some((row) => row.statement === statement))
            decisionDebug.results.push({ statement, kind: "noul", status: "dropped" });
        }
      return reply.send({
        prompt: {
          ...(decisionDebug ? { decisionDebug } : {}),
          messages: labelInjectedParts(providerMessages, [
            ...injectedBlocks,
            ...characterDepthPeekBlocks(
              promptCardTexts.depthPrompts,
              deferGroupPromptRegex ? promptTargetCharacterId : null,
            ),
          ]).map(({ message, parts }) => ({
            role: message.role,
            content: message.content,
            ...(parts.length > 0 ? { parts } : {}),
            ...(message.images?.length ? { images: message.images } : {}),
            ...(message.files?.length ? { files: message.files } : {}),
            ...(message.providerMetadata ? { providerMetadata: message.providerMetadata } : {}),
          })),
          wrapFormat,
          contextFit: fit.contextFit ?? null,
          ...(allPublicFacesShown ? { allPublicFacesShown: true } : {}),
          ...(decisionUnanswered.size > 0 || decisionDropped.size > 0
            ? {
                decisions: {
                  unanswered: [...decisionUnanswered].filter((statement) => !decisionDropped.has(statement)),
                  ...(decisionDropped.size > 0 ? { dropped: [...decisionDropped] } : {}),
                  decisionModelSet,
                },
              }
            : {}),
          ...(advancedContext
            ? {
                advancedMemory: {
                  ...advancedContext.receipt,
                  placements: advancedContext.placements,
                },
              }
            : {}),
        },
        // What the request would carry: a setting whose Send switch is off is left out, as the provider leaves it
        // out, so this preview agrees with Peek prompt's record of a real reply.
        parameters: {
          provider: conn.provider,
          accountName: await connectionAccountNameFor(app.db, conn),
          model: conn.model,
          temperature: sentParameter("temperature", temperature),
          maxTokens: enabledParameters?.maxTokens === false ? undefined : maxTokensForSend,
          maxContext: suppressModelParameters ? undefined : (effectiveMaxContext ?? connectionMaxContext),
          topP: sentParameter("topP", topP),
          topK: sentParameter("topK", providerTopK),
          minP: sentParameter("minP", minP || undefined),
          frequencyPenalty: sentParameter("frequencyPenalty", frequencyPenalty || undefined),
          presencePenalty: sentParameter("presencePenalty", presencePenalty || undefined),
          // Thinking is on only when a level is sent: its switch off (or no level) sends none.
          enableThinking:
            suppressModelParameters || providerReasoningEffort === undefined || providerReasoningEffort === "none"
              ? undefined
              : enableThinking || undefined,
          reasoningEffort: sentParameter("reasoningEffort", providerReasoningEffort),
          verbosity: sentParameter("verbosity", verbosity || undefined),
          serviceTier: serviceTier || undefined,
          showThoughts: showThoughts || undefined,
          assistantPrefill: assistantPrefill || undefined,
          customParameters: Object.keys(customParameters).length > 0 ? customParameters : undefined,
          stop: stopSequences.length > 0 ? stopSequences : undefined,
          suppressModelParameters: suppressModelParameters || undefined,
        },
      });
    }

    // SSE streaming mode
    if (streaming) {
      const abortController = new AbortController();
      const runId = crypto.randomUUID();
      activeDryRuns.set(runId, { abortController, chatId });

      const onClose = () => {
        abortController.abort();
        activeDryRuns.delete(runId);
      };
      req.raw.on("close", onClose);

      startSseReply(reply, { "X-Accel-Buffering": "no" });
      sendSseEvent(reply, { type: "dryrun_started", data: { runId } });

      // SSE keepalive: prevent proxy timeouts while waiting for first token.
      const keepaliveTimer = setInterval(() => {
        try {
          if (!reply.raw.destroyed) reply.raw.write(": keepalive\n\n");
        } catch {
          // Connection already closed — ignore
        }
      }, 15_000);

      const STREAM_CHUNK = 6;
      const STREAM_CHUNK_YIELD_EVERY = 64;
      let chunksSinceYield = 0;
      let full = "";
      const sendTokenTextChunked = async (text: string) => {
        for (let i = 0; i < text.length; i += STREAM_CHUNK) {
          sendSseEvent(reply, { type: "token", data: text.slice(i, i + STREAM_CHUNK) });
          chunksSinceYield += 1;
          if (chunksSinceYield % STREAM_CHUNK_YIELD_EVERY === 0) {
            await yieldToEventLoop();
          }
        }
      };
      const onToken = async (chunk: string) => {
        full += chunk;
        await sendTokenTextChunked(chunk);
      };

      try {
        if (advancedContext)
          await advancedMemoryService!.validatePrepared(chatId, advancedMemorySourceMessages, advancedContext.receipt);
        const result = await provider.chatComplete(providerMessages as any, {
          preserveContext: Boolean(advancedContext),
          historyDropStep,
          model: conn.model,
          temperature,
          maxTokens: maxTokensForSend,
          maxContext: suppressModelParameters ? undefined : (effectiveMaxContext ?? connectionMaxContext),
          topP,
          topK: providerTopK,
          frequencyPenalty: frequencyPenalty || undefined,
          presencePenalty: presencePenalty || undefined,
          minP: minP || undefined,
          enableThinking,
          reasoningEffort: providerReasoningEffort,
          excludePastReasoning,
          verbosity: verbosity ?? undefined,
          serviceTier,
          customParameters,
          enabledParameters,
          suppressModelParameters,
          onToken,
          signal: abortController.signal,
        });

        if (result.content && !full.endsWith(result.content)) {
          await onToken(result.content);
        }

        sendSseEvent(reply, { type: "result", data: { content: full || result.content || "" } });
        sendSseEvent(reply, { type: "done", data: "" });
      } catch (err) {
        if (abortController.signal.aborted || (err && typeof err === "object" && (err as any).name === "AbortError")) {
          sendSseEvent(reply, { type: "aborted", data: "" });
          sendSseEvent(reply, { type: "done", data: "" });
          return;
        }
        logger.error(err, "[dryRun] Streaming generation failed");
        const message = err instanceof Error ? err.message : "Dry run generation failed";
        sendSseEvent(reply, { type: "error", data: message });
        sendSseEvent(reply, { type: "done", data: "" });
      } finally {
        req.raw.off("close", onClose);
        activeDryRuns.delete(runId);
        clearInterval(keepaliveTimer);
        reply.raw.end();
      }
      return;
    }

    // Non-streaming mode (default): allow aborts via runId, just like streaming.
    // Extensions can either:
    // - Provide `runId` in the request body, or
    // - Read it from the `x-dryrun-runid` response header and then call /dryRun/abort.
    const abortController = new AbortController();
    const providedRunId = typeof (body as any).runId === "string" ? ((body as any).runId as string).trim() : "";
    const runId = providedRunId || crypto.randomUUID();
    activeDryRuns.set(runId, { abortController, chatId });

    const onClose = () => {
      abortController.abort();
      activeDryRuns.delete(runId);
    };
    req.raw.on("close", onClose);

    reply.header("x-dryrun-runid", runId);

    try {
      if (advancedContext)
        await advancedMemoryService!.validatePrepared(chatId, advancedMemorySourceMessages, advancedContext.receipt);
      const result = await provider.chatComplete(providerMessages as any, {
        preserveContext: Boolean(advancedContext),
        historyDropStep,
        model: conn.model,
        temperature,
        maxTokens: maxTokensForSend,
        maxContext: suppressModelParameters ? undefined : (effectiveMaxContext ?? connectionMaxContext),
        topP,
        topK: providerTopK,
        frequencyPenalty: frequencyPenalty || undefined,
        presencePenalty: presencePenalty || undefined,
        minP: minP || undefined,
        enableThinking,
        reasoningEffort: providerReasoningEffort,
        excludePastReasoning,
        verbosity: verbosity ?? undefined,
        serviceTier,
        customParameters,
        enabledParameters,
        suppressModelParameters,
        signal: abortController.signal,
      });

      return reply.send({
        content: (result.content ?? "").trimEnd(),
        runId,
      });
    } catch (err) {
      if (abortController.signal.aborted || (err && typeof err === "object" && (err as any).name === "AbortError")) {
        return reply.send({ aborted: true, runId });
      }
      logger.error(err, "[dryRun] Generation failed");
      const message = err instanceof Error ? err.message : "Dry run generation failed";
      return reply.status(500).send({ error: message, runId });
    } finally {
      req.raw.off("close", onClose);
      activeDryRuns.delete(runId);
    }
  });
}
