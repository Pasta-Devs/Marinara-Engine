// The extension dry run (#10605): the generation pipeline without side effects. It builds the prompt a real reply would
// send, with the opt-ins (lorebook, trackers, summary) an extension asks for, and either returns it (Peek Prompt) or
// sends it once and keeps nothing. routes/generate/dry-run-route.ts checks the request and owns the reply.
//
// Key differences from POST /api/generate:
// - Does NOT persist messages, swipes, generation info, or prompt caches
// - Does NOT run agents or tools (no agent resolution, no tool calls)
// - Does NOT post to Discord webhooks
// - Optional prompt injections are explicit opt-ins (lorebook/trackers/summary)
//
// Impersonate (same semantics as POST /api/generate with impersonate: true) generates the user's next in-character
// line; userMessage is then direction only, not a chat history turn.
import {
  advancedMemoryDecisionDiagnosticsSchema,
  applyContextMessageLimitWithPins,
  BUILT_IN_AGENTS,
  CHAT_SUMMARY_PROMPT_SETTINGS_KEY,
  DEFAULT_CONVERSATION_PROMPT,
  DEFAULT_GAME_SYSTEM_PROMPT,
  estimateTextTokens,
  isAgentConfigDeleted,
  isBuiltInAgentRuntimeDisabled,
  isRoleplayCommandAllowed,
  isStockMarinaraUniversalPreset,
  LOCAL_SIDECAR_CONNECTION_ID,
  normalizeAdvancedMemorySettings,
  normalizeGameStoryboardKeyframeCount,
  resolveDeferredCharacterMacros,
  resolveEffectiveChatSummaryIncludeHeaders,
  resolveMacros,
  trimmedStringOrEmpty,
  type AdvancedMemoryDecisionDiagnostics,
  type ChatMode,
  type DecisionDebugReport,
  type LorebookEntryTimingState,
  type WrapFormat,
} from "@marinara-engine/shared";
import type { DB } from "../../../db/connection.js";
import { logger } from "../../../lib/logger.js";
import { injectConnectedConversationPromptBlocks } from "../../../routes/generate/connected-conversation-injections.js";
import {
  isContextConditionOperand,
  placeConversationPreviewContext,
  resolveConversationPreviewContext,
} from "../../../routes/generate/conversation-preview-context.js";
import {
  appendSentMediaNotes,
  appendUserMediaNotes,
  CONVERSATION_NO_REPEAT_INSTRUCTION,
  conversationPromptHistoryContent,
  isSentVideoAttachment,
} from "../../../routes/generate/conversation-prompt-formatting.js";
import {
  mergedChatSummaryReaders,
  prefixGroupIndividualHistorySpeakers,
  promptHistorySpeaker,
  readPersonaSnapshotName,
  resolveActiveCharacterIds,
  resolveCharacterNameMap,
  resolveChatSpeakerNames,
  resolveGroupGenerationMode,
  resolvePromptCharacterIdsForTarget,
  resolveRegenerationGameStateAnchor,
  resolveVisibleGameStateAnchor,
  shouldEnableAgentsForGeneration,
} from "../../../routes/generate/generate-route-utils.js";
import { isRecord } from "../../../utils/large-json.js";
import {
  createAdvancedMemoryService,
  selectAdvancedMemoryMessages,
  selectAdvancedMemoryWhisperOnlyIds,
} from "../../advanced-memory.js";
import { loadCharacterTrackerFieldsOff, resolveLivePromptPools } from "../../agents/agent-tracker-context.js";
import { loadPriorBeholderState } from "../../agents/beholder-state.js";
import { configuredPersonaStatBars } from "../../agents/persona-stat-bars.js";
import { getCapabilityPromptContextPackageIds } from "../../capability-packages/capability-prompt-context.service.js";
import { personaPromptFields, resolveChatUserIdentity } from "../../chat-user-identity.js";
import { buildAwarenessBlock } from "../../conversation/awareness.service.js";
import { linkedTextBudget } from "../../conversation/prompt-window.js";
import { buildImpersonateInstruction } from "../../conversation/impersonate-prompt.js";
import { characterNameLookup } from "../../conversation/roleplay-dm-thread.js";
import { collectStoryTexts } from "../../conversation/story-texts.js";
import { linkedChatForDmPrompt } from "../roleplay-dm-command-runtime.js";
import { resolveConversationTimeZone } from "../../conversation/timezone.js";
import { applyAllSegmentEdits } from "../../game/segment-edits.js";
import type { BaseLLMProvider, ChatCompletionResult, ChatMessage } from "../../llm/base-provider.js";
import { getLocalSidecarProvider } from "../../llm/local-sidecar.js";
import { withLorebookImageCompatibility } from "../../llm/lorebook-image-provider.js";
import { createLLMProvider } from "../../llm/provider-registry.js";
import { resolveLorebookScopeExclusions } from "../../lorebook/game-lorebook-scope.js";
import { processLorebooks } from "../../lorebook/index.js";
import { injectAtDepth } from "../../lorebook/prompt-injector.js";
import {
  isMemoryRecallVectorizerAvailable,
  resolveMemoryRecallEmbeddingSource,
} from "../../memory-recall-embedding.js";
import { hostsLiveRoom } from "../../multiplayer/generation-policy.js";
import {
  ADVANCED_MEMORY_MARKER_TYPES,
  createAdvancedMemoryPlacement,
  resolveAdvancedMemoryPrompt,
  type AdvancedMemoryPlacement,
} from "../../prompt/advanced-memory-prompt.js";
import { getPresetGenerationParameters, parsePresetParameters } from "../../prompt/assembler.js";
import { cardPromptText, createPromptCardTexts, sendsPersonaPublicFace } from "../../prompt/card-text.js";
import { renderChatSummaryLayout } from "../../prompt/chat-summary-layout.js";
import { wrapContent } from "../../prompt/format-engine.js";
import {
  assemblePrompt,
  buildPromptMacroContext,
  collectCharacterAdvancedPromptEntries,
  decodeDeferredPresetConditionals,
  normalizeChatMacroVariables,
  parsePresetVariableNames,
  resolveCharacterAdvancedPromptIds,
  resolveCharacterMacroData,
  resolveMacrosWithVariableSnapshot,
  resolvePromptIdleDuration,
  resolvePromptLastGenerationType,
  resolvePromptMessageMacros,
  setLorebookEntryCounts,
  type AssemblerInput,
} from "../../prompt/index.js";
import {
  characterDepthPeekBlocks,
  labelInjectedParts,
  worldInfoPeekBlocks,
  type PeekInjectedBlock,
  type PeekPromptPart,
} from "../../prompt/peek-injected-parts.js";
import { applyRegexScriptsToPromptMessages } from "../../regex/regex-application.js";
import {
  injectOwnerSpatialPrompt,
  projectGameSnapshotLocation,
  resolveOwnerSpatialProjection,
} from "../../spatial-context/projection.js";
import { createAgentsStorage } from "../../storage/agents.storage.js";
import { createAppSettingsStorage } from "../../storage/app-settings.storage.js";
import { createCharacterGalleryStorage } from "../../storage/character-gallery.storage.js";
import { createCharactersStorage } from "../../storage/characters.storage.js";
import { createChatsStorage } from "../../storage/chats.storage.js";
import { createConnectionsStorage } from "../../storage/connections.storage.js";
import { readFeatureModelConnections } from "../../storage/feature-model-connections.js";
import { createGameStateStorage } from "../../storage/game-state.storage.js";
import { createPromptsStorage } from "../../storage/prompts.storage.js";
import { createRegexScriptsStorage } from "../../storage/regex-scripts.storage.js";
import { prepareAdvancedMemoryContext } from "../advanced-memory-context.js";
import {
  capabilityPromptLocation,
  claimedLorebookFallback,
  injectCapabilityContexts,
} from "../capability-prompt-runtime.js";
import { buildOtherPublicFacesBlock, placeOtherPublicFacesBlock } from "../character-prompt-context.js";
import {
  buildCommittedTrackerContextBlock,
  COMMITTED_TRACKER_AGENT_TYPES,
  injectCommittedTrackerContext,
  personaStatEffectReader,
  shownPersonaStatEffects,
} from "../committed-tracker-context.js";
import { loadShownTrackers } from "../shown-trackers.js";
import { withConnectionAdmissionProvider } from "../connection-admission.js";
import { decodeDeferredRelocationConditionals } from "../conversation-context-macros.js";
import {
  deferConversationOutlets,
  fillConversationOutletMessages,
  isOutletConditionOperand,
  markConversationOutletImagesUsed,
} from "../conversation-outlets.js";
import type { GenerationFallbackNotifier } from "../fallback-notification.js";
import { loadGalleryPictureOffers } from "../gallery-picture-command.js";
import { resolveGameGmPromptTemplate } from "../game-gm-prompt-runtime.js";
import {
  collectPastReasoningMetadata,
  limitPastReasoningMetadata,
  parseStoredGenerationParameters,
  rejectsFinalAssistantMessage,
} from "../generation-parameters.js";
import {
  DISABLED_IMAGE_CAPTIONING,
  resolveImageCaptioningRuntime,
  resolvePromptAttachmentInputs,
  resolveVisionCaptioningRuntime,
  withImageCaptionFallback,
} from "../image-captioning-runtime.js";
import { readJobFallback, visionCaptionSettings } from "../job-fallback.js";
import {
  buildLorebookScanMessagesWithGenerationGuide,
  resolveLorebookGenerationTriggers,
} from "../lorebook-generation-runtime.js";
import { appendLorebookImageMessages, type LorebookImageEntry } from "../lorebook-image-prompt.js";
import {
  createPromptHistoryReader,
  getMessageConversationStartCharacterIds,
  getMessageHiddenFromAICharacterIds,
  isMessageHiddenFromAI,
} from "../message-history.js";
import { withLatestMessageReply } from "../message-reply.js";
import { fitMessagesForModelAccess, resolveModelAccessPolicy } from "../model-access-policy.js";
import { findGenerationPromptPreset } from "../parameter-preview.js";
import { extractImageAttachmentDataUrls, parseExtra, type PromptAttachment } from "../prompt-attachments.js";
import {
  buildGenerationGuideInstruction,
  dedupeLastMessageWrappers,
  endPromptOnAssistantPrefill,
  findTrackerContextInsertIndex,
  formatConversationInstructionsForWrap,
  keepsHistoryCacheBoundary,
  normalizePromptWrapFormat,
  postProcessMessages,
} from "../prompt-message-assembly.js";
import {
  filterPromptMessagesForCharacterAudience,
  insertBeforeFirstTurn,
  keptWindowStart,
  scopeIndividualGroupMessagesForTarget,
  toProviderMessages,
} from "../prompt-message-scope.js";
import { resolveReasoningMacroValue } from "../provider-generation-runtime.js";
import {
  appendRoleplayMessageNotes,
  appendRoleplayPromptTail,
  appendRoleplayWhispers,
  buildRoleplayCommandsReminder,
  buildRoleplayPersonalContext,
  latestRoleplayUserInput,
  parseRoleplayUserCommands,
  prepareUserRoleplayCommands,
  roleplayHiddenWhisperMessageIds,
} from "../roleplay-commands.js";
import {
  buildRoleplaySummaryHistoryContext,
  resolveRoleplayChatSummaryPromptSource,
} from "../roleplay-summary-retrieval.js";
import { withHistoryGapMarkers } from "../history-gaps.js";
import {
  capSummarizedHistory,
  chatHistoryDropStep,
  resolveSummaryHistoryBudgetTokens,
} from "../roleplay-summary-messages.js";
import {
  buildRuntimeAgentSectionEligibleTypes,
  clearUnusedRuntimeAgentSections,
  makeRuntimeAgentSectionTokens,
  replaceRuntimeAgentSection,
  type RuntimeAgentSectionTokens,
} from "../runtime-agent-sections.js";
import { resolveDryRunConnection, type DryRunFailure } from "./dry-run-connection.js";
import { prepareDryRunDecisions } from "./dry-run-decisions.js";
import {
  applyAssembledDryRunParameters,
  applyDryRunParameterOverrides,
  createDryRunParameters,
  dryRunChatOptions,
  dryRunParameterReport,
  resolveDryRunSendParameters,
} from "./dry-run-parameters.js";
import { assembleDryRunPromptParts } from "./dry-run-prompt-parts.js";
import {
  extensionPresetBlock,
  parsePresetChoices,
  wrapConversationHistoryAndLastMessageInPlace,
  type DryRunPromptMessage,
} from "./dry-run-prompt-wrapping.js";
import {
  CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY,
  definitionsForConnection,
  normalizeHistoryDropStep,
  parseManagedGenerationParameterDefinitions,
  resolveManagedGenerationParameters,
  takesSelfHostedParameters,
} from "@marinara-engine/shared";
import { type GenerationPromptMessage } from "../prompt-message-scope.js";
import { appendFallbackChatSummaryToSystemPrompt } from "../../prompt/assembler.js";
import { automaticVideoAllowed, loadVideoRunInterval } from "../agent-cadence.js";
import { buildConversationCommandsReminder } from "../conversation-command-runtime.js";
import { connectionAccountNameFor } from "../../connections/connection-account-name.js";
import { hasChatVideoConnection } from "../../video/chat-video-generation.js";
import { injectAuthorsNote, isAuthorsNoteDue, readAuthorsNoteSettings } from "../../prompt/authors-note.js";
import { injectIdentityFallbackMessages, loadCharacterPromptInfo } from "../character-prompt-context.js";
import { longTermMemoryStoredThroughMessageId } from "../long-term-memory-runtime.js";
import {
  mergeCustomParameters,
  resolveRetireStoredTail,
  resolveStoredThroughIds,
  retireStoredHistory,
  shouldInjectIdentityFallback,
} from "../../../routes/generate/generate-route-utils.js";
import { normalizePromptTimeZone, toZonedWallClockDate } from "../../conversation/timezone.js";
import { prepareConversationPromptHistory } from "../../../routes/generate/conversation-history-runtime.js";
import { resolveConversationPromptCharactersForPreview } from "../../../routes/generate/conversation-presence-runtime.js";
import { resolveGenerationPromptPresetChoices } from "../../../routes/generate/prompt-preset-selection.js";

export type { DryRunFailure } from "./dry-run-connection.js";

// The {{commands}} and {{memories}} placement macros a Conversation prompt may hold (aliases as in generate.routes.ts).
const CONVERSATION_COMMANDS_MACRO = /\{\{\s*(?:commands|commandList)\s*\}\}/i;
const CONVERSATION_COMMANDS_MACRO_GLOBAL = /\{\{\s*(?:commands|commandList)\s*\}\}/gi;
const CONVERSATION_MEMORIES_MACRO = /\{\{\s*(?:memories|memoryRecall)\s*\}\}/i;

type DryRunChat = NonNullable<Awaited<ReturnType<ReturnType<typeof createChatsStorage>["getById"]>>>;

export type DryRunRequest = {
  chat: DryRunChat;
  body: Record<string, unknown>;
  /** Return the prompt and parameters instead of sending them. */
  returnPrompt: boolean;
  decisionDebugMode: "inspect" | "run" | undefined;
};

export type DryRunHooks = {
  /** Where a connection fallback is announced: the reply's header, or the stream once it started. */
  onFallback: GenerationFallbackNotifier;
  /** Runs the listener when the client goes away before the reply ends. */
  onClientClose: (listener: () => void) => void;
};

/** A built dry run: the prompt to return (with returnPrompt), and the one model call that sends it. */
export type PreparedDryRun = {
  preview: ReturnType<typeof dryRunPromptPreview> | null;
  complete: (signal: AbortSignal, onToken?: (chunk: string) => Promise<void>) => Promise<ChatCompletionResult>;
};

function resolveDryRunLorebookTokenBudget(chatMeta: Record<string, unknown>): number | undefined {
  const raw = chatMeta.lorebookTokenBudget ?? chatMeta.generationLorebookTokenBudget;
  return typeof raw === "number" && Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : undefined;
}

/** The chat's lorebook entry on/off overrides and timers, under their current or legacy names. */
function readLorebookEntryStates(chatMeta: Record<string, unknown>) {
  const overrides = chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides;
  const timing = chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates;
  return {
    entryStateOverrides:
      overrides && typeof overrides === "object"
        ? (overrides as Record<string, { ephemeral?: number | null; enabled?: boolean }>)
        : undefined,
    entryTimingStates:
      timing && typeof timing === "object" ? (timing as Record<string, LorebookEntryTimingState>) : undefined,
  };
}

/** Ids of the DM texts a preview shows without saving them. */
const DRY_RUN_STORY_TEXTS_ID = "__dryrun_story_texts_";

/** Runs the generation pipeline without side effects, up to the prompt the model call would send. */
export async function prepareDryRun(
  db: DB,
  request: DryRunRequest,
  hooks: DryRunHooks,
): Promise<DryRunFailure | PreparedDryRun> {
  const { chat, body, returnPrompt, decisionDebugMode } = request;
  const chatId = chat.id;
  const chats = createChatsStorage(db);
  const connections = createConnectionsStorage(db);
  const presets = createPromptsStorage(db);
  const appSettings = createAppSettingsStorage(db);
  const chars = createCharactersStorage(db);
  const agentsStore = createAgentsStorage(db);
  const regexScriptsStore = createRegexScriptsStorage(db);

  const impersonate = body.impersonate === true;
  const wrapLastMessage = body.wrapLastMessage === true;
  // Normalize injection flags (support extension legacy-ish aliases).
  const resolvedInjectLorebook = body.injectLorebook === true || body.injectLorebookInjection === true;
  const resolvedInjectTrackers = body.injectTrackers === true || body.injectTrackerMetadata === true;
  const resolvedInjectChatSummary = body.injectChatSummary === true || body.injectChatSummaryInjection === true;

  const skipPreset = body.skipPreset === true;
  const presetText = typeof body.presetText === "string" ? body.presetText : "";

  const resolvedConnection = await resolveDryRunConnection(db, {
    chat,
    body,
    impersonate,
    onFallback: hooks.onFallback,
  });
  if ("error" in resolvedConnection) return resolvedConnection;
  const { conn, connId, baseUrl, impersonateConnectionOverride } = resolvedConnection;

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
  const { connectionMaxContext } = modelAccessPolicy;
  const parameters = createDryRunParameters(modelAccessPolicy);
  const connectionParams = parseStoredGenerationParameters(conn.defaultParameters);
  const chatParams = parseStoredGenerationParameters(chatMeta.chatParameters);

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
  // (including extension/agent calls) never perform or receive Advanced recall.
  const advancedMemoryService = advancedMemoryEnabled && returnPrompt ? createAdvancedMemoryService(db) : null;
  let advancedMemoryPlacements: AdvancedMemoryPlacement[] = [];
  const dryRunActiveAgentIds = Array.isArray(chatMeta.activeAgentIds) ? (chatMeta.activeAgentIds as string[]) : [];
  const dryRunChatEnableAgents = shouldEnableAgentsForGeneration({
    chatEnableAgents: chatMeta.enableAgents === true,
    impersonate,
    impersonateBlockAgents: false,
  });
  const shownTrackers = await loadShownTrackers(db, {
    chatMode: chatMode as ChatMode,
    activeAgentIds: dryRunActiveAgentIds,
  });
  const supportsHiddenFromAI = chatMode === "conversation" || chatMode === "roleplay";
  const { historyExtra, promptRow } = createPromptHistoryReader();
  let startIdx = 0;
  for (let i = allChatMessages.length - 1; i >= 0; i--) {
    const extra = historyExtra(allChatMessages[i]!);
    if (extra.isConversationStart) {
      startIdx = i;
      break;
    }
  }
  const scopedMessages = !advancedMemoryEnabled && startIdx > 0 ? allChatMessages.slice(startIdx) : allChatMessages;
  let chatMessages = supportsHiddenFromAI
    ? scopedMessages.filter((message: any) => !isMessageHiddenFromAI({ extra: historyExtra(message) }))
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
    return { status: 404, error: "Regenerated message not found" };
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
        agentsStore,
        longTermMemoryStoredThrough: longTermMemoryStoredThroughMessageId,
      }),
      {
        tail: resolveRetireStoredTail(chatMeta.retireStoredTailMessages),
        step: normalizeHistoryDropStep(chatMeta.historyDropStep),
      },
    );
  }
  const dryRunBeholderState = await loadPriorBeholderState({
    agentsStore,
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
  const readGameSnapshot = (): Promise<any | null> =>
    createGameStateStorage(db).getForGeneration(chatId, {
      preferLatestVisible: true,
      visibleAnchor: visibleGameStateAnchor,
      excludeMessageId: regenerateMessageId,
    });
  // A dry run without tracker injection sends no live values, so the cards keep theirs.
  const { personaPoolsLive, liveCharacterPoolKeys } = await resolveLivePromptPools({
    agentsEnabled: dryRunChatEnableAgents && resolvedInjectTrackers,
    ...shownTrackers,
    characterFieldsOff: await loadCharacterTrackerFieldsOff(agentsStore),
    readSnapshot: readGameSnapshot,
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
  const generationGuide = typeof body.generationGuide === "string" ? body.generationGuide : null;
  const generationGuideSource =
    body.generationGuideSource === "narrator" || body.generationGuideSource === "guide"
      ? body.generationGuideSource
      : null;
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
        generationGuide,
        generationGuideSource,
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
  // The DM texts a real turn would add to the story first (#11157), shown without saving them.
  if (
    chatMode === "roleplay" &&
    !impersonate &&
    !regenerateMessageId &&
    !hostsLiveRoom(chatMeta) &&
    chatMeta.sceneStatus !== "active" &&
    (rawUserMessage.trim() || allChatMessages.at(-1)?.role !== "user")
  ) {
    const { rows } = await collectStoryTexts({
      roleplay: chat,
      chats,
      characterName: characterNameLookup(chars),
      personaName: async () =>
        (
          await resolveChatUserIdentity(chars, {
            id: chatId,
            personaId: chat.personaId,
            personaCharacterId: chat.personaCharacterId,
            mode: chatMode,
          })
        )?.name ?? "User",
    });
    chatMessages = [
      ...chatMessages,
      ...rows.map(
        (row, index) =>
          ({
            id: `${DRY_RUN_STORY_TEXTS_ID}${index}`,
            chatId,
            role: "system",
            characterId: null,
            content: row.content,
            extra: JSON.stringify(row.extra),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            activeSwipeIndex: 0,
          }) as any,
      ),
    ];
  }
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
    ...visionCaptionSettings(await readFeatureModelConnections(db)),
  };
  const imageCaptioning = chatMessages.some(
    (m: any) => extractImageAttachmentDataUrls(historyExtra(m).attachments as PromptAttachment[]).length,
  )
    ? await resolveImageCaptioningRuntime(imageCaptioningArgs)
    : DISABLED_IMAGE_CAPTIONING;
  // ponytail: captions are not tied to the dry-run abort; link them if long caption runs need cancelling.
  const captionSignal = new AbortController().signal;
  const chatSpeakerNames =
    chatMode === "conversation" &&
    chatMessages.some((m: any) =>
      (historyExtra(m).attachments as PromptAttachment[] | undefined)?.some(isSentVideoAttachment),
    )
      ? await resolveChatSpeakerNames(chars, chat)
      : [];
  let mappedMessages: DryRunPromptMessage[] = [];
  for (const m of chatMessages as any[]) {
    const row = promptRow(m);
    const { extra } = row;
    const personaSnapshotName = m.role === "user" ? readPersonaSnapshotName(extra) : null;
    const attachments = extra.attachments as PromptAttachment[] | undefined;
    const { content, images, files } = await resolvePromptAttachmentInputs({
      content:
        chatMode === "roleplay" ? conversationPromptHistoryContent(row, chatMode) : ((m.content as string) ?? ""),
      attachments,
      imageCaptioning,
      signal: captionSignal,
    });
    const hiddenFromAICharacterIds = getMessageHiddenFromAICharacterIds(row);
    const conversationStartForCharacterIds = getMessageConversationStartCharacterIds(row);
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
      ...promptHistorySpeaker({ role: m.role, characterId: m.characterId, extra }),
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
  // #9425: the responder's prompt also gets the others' Public faces, after scoping like a generation.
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
  const promptHistory = chatMode === "roleplay" ? chatMessages.map(promptRow) : chatMessages;
  const conversationStart = chatMessages
    .map((message) => historyExtra(message).isConversationStart === true)
    .lastIndexOf(true);
  const hiddenWhisperIds =
    whisperViewerId && audienceCharacterIds.length === 1 && audienceCharacterIds[0] === whisperViewerId
      ? roleplayHiddenWhisperMessageIds(promptHistory.slice(Math.max(0, conversationStart)), whisperViewerId)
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
    const globallyHidden = new Set(
      chatMessages
        .filter((message) => isMessageHiddenFromAI({ extra: historyExtra(message) }))
        .map((message) => message.id),
    );
    const windowStart = keptWindowStart(
      mappedMessages,
      (message) => !!message.id && allowedIds.has(message.id),
      (message) =>
        !!message.id &&
        message.id !== "__dryrun_user__" &&
        !message.id.startsWith(DRY_RUN_STORY_TEXTS_ID) &&
        !allowedIds.has(message.id) &&
        !globallyHidden.has(message.id) &&
        !message.hiddenFromAICharacterIds?.some((id) => audienceCharacterIds.includes(id)),
    );
    mappedMessages = mappedMessages.filter(
      (message, index) =>
        message.id === "__dryrun_user__" ||
        // Not in the saved history that memory picks from; a real turn would have saved them and kept them.
        message.id?.startsWith(DRY_RUN_STORY_TEXTS_ID) ||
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
      summaryEmbeddingSource = await resolveMemoryRecallEmbeddingSource(db, {
        chatMetadata: chatMeta,
        connectionId: connId,
        activeConnection: conn,
        activeBaseUrl: baseUrl,
      });
      summaryVectorizerAvailable =
        summaryEmbeddingSource !== null ||
        (await isMemoryRecallVectorizerAvailable(db, {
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
    policy: { ...modelAccessPolicy, effectiveMaxContext: parameters.effectiveMaxContext },
    baseMaxTokens: parameters.maxTokens,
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
  const includeSummaryHeaders = resolveEffectiveChatSummaryIncludeHeaders(
    chatMeta,
    await appSettings.get(CHAT_SUMMARY_PROMPT_SETTINGS_KEY),
  );
  const activeChatSummarySource = advancedMemoryEnabled
    ? { text: null, layout: null, recalledSummaries: null }
    : await resolveRoleplayChatSummaryPromptSource({
        includeHeaders: includeSummaryHeaders,
        characterNames: await resolveCharacterNameMap(allCharacterIds, (id) => chars.getById(id, chatId)),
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

  const foundPreset = skipPreset
    ? null
    : await findGenerationPromptPreset(
        presets,
        {
          chatMode,
          chatPromptPresetId: chat.promptPresetId,
          connectionPromptPresetId: conn.promptPresetId,
          impersonate,
          impersonatePromptPresetId: body.impersonatePresetId,
          requestPromptPresetId: body.presetId,
        },
        (candidate) => {
          if (candidate.source !== "chat") {
            logger.warn(
              "[dryRun] %s prompt preset override %s was not found; falling back to the next preset candidate",
              candidate.source,
              candidate.id,
            );
          }
        },
      );
  const effectivePreset = foundPreset?.preset ?? null;
  const effectivePresetId = effectivePreset?.id ?? null;
  const effectivePresetSource = foundPreset?.source ?? null;
  const effectivePresetRecord = effectivePreset as Record<string, unknown> | null;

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
  const requestChoices = parsePresetChoices(body.presetChoices);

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
        ? parameters.reasoningEffort
        : presetUsesModeParameters
          ? (parseStoredGenerationParameters(effectivePreset.parameters)?.reasoningEffort ?? parameters.reasoningEffort)
          : promptParts
            ? parameters.reasoningEffort
            : (parsePresetParameters(effectivePreset.parameters).reasoningEffort ?? null),
  });
  const personaStatBars = configuredPersonaStatBars(persona?.personaStats);
  const personaStatEffects = shownPersonaStatEffects({
    chatEnableAgents:
      dryRunChatEnableAgents && (promptParts ? promptParts.includeTrackers === true : resolvedInjectTrackers),
    ...shownTrackers,
    latestGameState: await readGameSnapshot(),
    personaStatBars,
  });
  const promptMacroContext = await buildPromptMacroContext({
    db,
    worldState: await readGameSnapshot(),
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
      ...personaStatEffects,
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
    db,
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
  // The summary a preview without a preset adds itself: the layout with headers and private notes, as a real
  // reply shows it. In a one-by-one group reply, character conditions resolve for the character it is for.
  const deferredSummaryReader =
    deferCharacterMacros && promptTargetCharacterId ? historyMacroProfilesById.get(promptTargetCharacterId) : undefined;
  const renderPreviewChatSummary = (summaryWrapFormat: WrapFormat): string => {
    if (!activeChatSummarySource.layout) return activeChatSummary ?? "";
    const rendered = renderChatSummaryLayout(
      activeChatSummarySource.layout,
      promptMacroContext,
      deferCharacterMacros ? { deferCharacterMacros: "all" } : undefined,
      chatSummaryReaders,
      summaryWrapFormat,
    );
    return deferredSummaryReader
      ? resolveDeferredCharacterMacros(rendered, deferredSummaryReader, promptMacroContext).trim()
      : rendered;
  };

  /** Game and Conversation presets skip assembly, so their lorebooks still need the optional scan below. */
  const presetAssemblesPrompt =
    !!effectivePresetId && !!effectivePreset && chatMode !== "conversation" && chatMode !== "game";
  const { decisionDebug, decisionUnanswered, decisionDropped, decisionModelSet, lorebookDecisions } =
    await prepareDryRunDecisions(db, {
      chatId,
      chatMode,
      chatMeta,
      chatMessages,
      debugMode: decisionDebugMode,
      onClientClose: hooks.onClientClose,
      macroContext: promptMacroContext,
      personaName,
      personaDescription,
      profilesById: historyMacroProfilesById,
      // Custom prompt parts replace the preset's sections with their own text.
      preset:
        !promptParts && effectivePresetId && effectivePreset && chatMode !== "conversation" && chatMode !== "game"
          ? { ...(await loadPresetParts(effectivePresetId)), choices: chatChoices }
          : undefined,
      presetRecord: effectivePresetRecord,
      promptParts,
      activeChatSummary,
      personaStatEffects,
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
  const readPersonaStatEffect = personaStatEffectReader(resolvePromptMacros);
  // The Conversation prompt and its {{outlet::…}} placeholders, filled after a lorebook step below (#10934).
  const conversationPromptTemplate =
    chatMode === "conversation"
      ? ((typeof chatMeta.customSystemPrompt === "string" && chatMeta.customSystemPrompt.trim()
          ? (chatMeta.customSystemPrompt as string)
          : null) ??
        (trimmedStringOrEmpty(effectivePresetRecord?.conversationPrompt) || DEFAULT_CONVERSATION_PROMPT))
      : "";
  const conversationOutlets = chatMode === "conversation" ? deferConversationOutlets(conversationPromptTemplate) : null;
  let previewOutlets: Record<string, string> | undefined;
  let previewContextBlock = "";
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
      { generationGuide, generationGuideSource },
      resolvePromptMacros,
    );
  const resolvePromptMacrosForLorebook = (value: string, lorebookEntryCounts?: Readonly<Record<string, number>>) => {
    setLorebookEntryCounts(promptMacroContext, lorebookEntryCounts);
    return resolveMacrosWithVariableSnapshot(value, promptMacroContext);
  };
  const lorebookEntryStates = readLorebookEntryStates(chatMeta);
  const activeLorebookIds: string[] = Array.isArray(chatMeta.activeLorebookIds)
    ? (chatMeta.activeLorebookIds as string[])
    : [];
  // The lorebook scan this preview ran, if any: a failed package's fallback re-runs it (claimedLorebookFallback).
  let previewLorebookScan = null as Parameters<typeof claimedLorebookFallback>[0];
  /** The optional lorebook step: scans, keeps what later steps read, and returns the Lore block's text. */
  const scanLorebooks = async (scanWrapFormat: WrapFormat) => {
    const lorebookResult = await processLorebooks(db, previewScanMessages(), null, {
      chatId,
      characterIds: withIdentityLorebookScope(promptCharacterIds),
      personaId,
      activeLorebookIds,
      forcedEntryIds: ownerSpatialLorebookEntryIds,
      excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
      excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
      capabilityProvider: lorebookScopeExclusions.capabilityProvider,
      wrapFormat: scanWrapFormat,
      swipeOverride: loreSwipeOverride,
      tokenBudget: lorebookTokenBudget,
      chatEmbedding: null,
      ...lorebookEntryStates,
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
    return { loreContent, depthEntries: lorebookResult.depthEntries };
  };

  // Apply regex scripts to prompt messages (mirrors main /generate, but stays read-only).
  if (!deferGroupPromptRegex) {
    applyRegexScriptsToPromptMessages(mappedMessages, await regexScriptsStore.list(), {
      resolveMacros: (value, randomSeed) => resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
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
  /** The preset assembler already injected the cards' depth prompts, post-history and wardrobe note. */
  let assemblerInjectedAdvancedPrompts = false;
  if (!usePromptParts && chatMode === "conversation" && effectivePreset) {
    wrapFormat = normalizePromptWrapFormat(effectivePreset.wrapFormat);
  }
  if (promptParts) {
    const assembledParts = await assembleDryRunPromptParts(db, {
      promptParts,
      preset: effectivePreset,
      chatId,
      macroContext: promptMacroContext,
      resolvePromptMacros,
      personaName,
      personaDescription,
      personaFields,
      sendPersonaPublicFace,
      promptCharacterIds,
      impersonatePublicFaces,
      promptCardTexts,
      renderChatSummary: renderPreviewChatSummary,
      conversationOutlets,
      conversationPromptTemplate,
      scanLorebooks,
      historyMessages: mappedMessages,
      presentRange: activeChatSummarySource.layout?.presentRange ?? null,
      contextBlock: async (trackerWrapFormat, { includeTrackers, presentRange }) => {
        const snap = includeTrackers ? await readGameSnapshot() : null;
        return buildCommittedTrackerContextBlock({
          presentRange,
          chatEnableAgents: includeTrackers && dryRunChatEnableAgents,
          ...shownTrackers,
          latestGameState: snap,
          beholderState: dryRunBeholderState,
          chatMetadata: chatMeta,
          wrapFormat: trackerWrapFormat,
          characterFieldsOff: await loadCharacterTrackerFieldsOff(agentsStore),
          personaStatBars,
          readPersonaStatEffect,
        });
      },
      advancedMemoryEnabled,
      noteDepthEntries,
    });
    finalMessages = assembledParts.finalMessages;
    wrapFormat = assembledParts.wrapFormat;
    advancedMemoryPlacements = assembledParts.advancedMemoryPlacements;
  } else if (effectivePresetId && effectivePreset && chatMode !== "conversation" && chatMode !== "game") {
    assemblerInjectedAdvancedPrompts = true;
    const preset = effectivePreset;
    wrapFormat = normalizePromptWrapFormat(preset.wrapFormat);
    const { sections, groups, choiceBlocks } = await loadPresetParts(effectivePresetId);

    const eligibleTypes = buildRuntimeAgentSectionEligibleTypes({
      enableAgents: dryRunChatEnableAgents,
      activeAgentIds: dryRunActiveAgentIds,
      customAgentTrackers: shownTrackers.customAgentTrackers,
      chatMode: chatMode as "roleplay" | "conversation" | "game",
      configuredAgents: (await agentsStore.list()).filter((agent) => !isAgentConfigDeleted(agent.settings)),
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
      db,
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
      sharedReferenceSources: [
        ...(typeof chatMeta.authorNotes === "string" ? [chatMeta.authorNotes] : []),
        ...personaStatEffects,
      ],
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
      chatSummaryLayout: resolvedInjectChatSummary ? activeChatSummarySource.layout : null,
      recalledSummaries: resolvedInjectChatSummary ? activeChatSummarySource.recalledSummaries : null,
      ...(advancedMemoryEnabled ? { advancedMemory: {}, deferAdvancedMemory: true } : {}),
      runtimeAgentData,
      enableAgents: false,
      activeAgentIds: [],
      activeLorebookIds: resolvedInjectLorebook ? activeLorebookIds : [],
      forcedLorebookEntryIds: ownerSpatialLorebookEntryIds,
      excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
      excludedLorebookSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
      // Provider lore follows the same opt-in as the native lorebooks.
      capabilityLorebookContext: resolvedInjectLorebook ? lorebookScopeExclusions.capabilityProvider : undefined,
      swipeOverride: loreSwipeOverride,
      chatEmbedding: null,
      ...lorebookEntryStates,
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
      applyAssembledDryRunParameters(parameters, assembled.parameters);
    }
  }

  const modePresetParameters =
    effectivePresetId && effectivePreset && (chatMode === "conversation" || chatMode === "game")
      ? getPresetGenerationParameters(effectivePreset)
      : null;
  if (modePresetParameters) applyDryRunParameterOverrides(parameters, modelAccessPolicy, modePresetParameters);
  applyDryRunParameterOverrides(parameters, modelAccessPolicy, connectionParams);
  applyDryRunParameterOverrides(parameters, modelAccessPolicy, chatParams, { chatLayer: true });
  // The samplers set on the Model and in Chat settings (DRY, XTC, repetition penalty…), merged as the real request
  // merges them (resolveGenerationParameters), so Inspect lists what is sent (QC panel 4, #5).
  parameters.customParameters = mergeCustomParameters(
    parameters.customParameters,
    resolveManagedGenerationParameters(
      definitionsForConnection(
        parseManagedGenerationParameterDefinitions(
          await createAppSettingsStorage(db).get(CUSTOM_GENERATION_PARAMETERS_SETTINGS_KEY),
        ),
        takesSelfHostedParameters(conn),
      ),
      connectionParams?.managedCustomParameters,
      chatParams?.managedCustomParameters,
    ),
  );
  const promptWindow = { maxContext: parameters.effectiveMaxContext, maxTokens: parameters.maxTokens };

  if (!finalMessages.length) {
    // No (or skipped) preset: fall back to raw mapped messages without any agent/tool behavior.
    finalMessages = mappedMessages.map((m: any) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      characterId: m.characterId,
      ...(m.name ? { name: m.name } : {}),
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
    const characterNamesById = await resolveCharacterNameMap(promptCharacterIds, (id) => chars.getById(id, chatId));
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
      // A block that tests an Outlet or the context waits for it, as in the live route.
      {
        deferConditionalOperand: (operand) => isContextConditionOperand(operand) || isOutletConditionOperand(operand),
      },
    );
    let conversationSystemPrompt = formatConversationInstructionsForWrap(
      `${renderedConversationPrompt}\n${CONVERSATION_NO_REPEAT_INSTRUCTION}`,
      wrapFormat,
    );
    // The story this chat belongs to, the time its characters go by and the other chats they are in, as the live route
    // reads them (#10961), within the room it has for them. The unsaved message counts as sent.
    const { connectedChatBlock, contextBlock, commandStory, roleplayDmThread } =
      await resolveConversationPreviewContext({
        chat,
        chatMeta,
        characterIds,
        primaryCharacterId: dryRunGroupChatMode === "individual" ? promptTargetCharacterId : null,
        messages: [...allChatMessages, ...chatMessages.filter((message: any) => message.id === "__dryrun_user__")],
        promptHistory: finalMessages,
        personaName,
        userMessage,
        chats,
        chars,
        gameStateStore: createGameStateStorage(db),
        agentsStore,
        // A regenerated user message is written as the user too, as in the live route.
        impersonate:
          impersonate || allChatMessages.find((message) => message.id === regenerateMessageId)?.role === "user",
        userStatus: typeof body.userStatus === "string" ? body.userStatus : null,
        userActivity: typeof body.userActivity === "string" ? body.userActivity : null,
        wrapFormat,
        messageBudget: linkedTextBudget(
          [{ role: "system", content: conversationSystemPrompt }, ...finalMessages],
          promptWindow,
        ),
      });
    previewContextBlock = contextBlock;
    const awarenessBlock =
      chatMeta.crossChatAwareness !== false && !regenerateMessageId && !hostsLiveRoom(chatMeta)
        ? await buildAwarenessBlock(
            db,
            chatId,
            promptCharacterIds,
            new Map(
              promptCharacterIds.flatMap((id) => {
                const name = characterNamesById.get(id);
                return name ? [[id, name] as const] : [];
              }),
            ),
            personaName,
            userMessage,
            linkedTextBudget(
              [{ role: "system", content: `${conversationSystemPrompt}${connectedChatBlock ?? ""}` }, ...finalMessages],
              promptWindow,
            ),
            resolveConversationTimeZone(chatMeta),
            wrapFormat,
          )
        : null;
    if (awarenessBlock) insertBeforeFirstTurn(finalMessages, { role: "system" as const, content: awarenessBlock });
    if (preparedHistory.importantMemoryBlock && !CONVERSATION_MEMORIES_MACRO.test(conversationPromptTemplate)) {
      conversationSystemPrompt += "\n\n" + preparedHistory.importantMemoryBlock;
    }
    finalMessages = [
      { role: "system" as const, content: conversationSystemPrompt },
      ...finalMessages,
      ...(connectedChatBlock ? [{ role: "user" as const, content: connectedChatBlock }] : []),
    ];
    const contextPlaced = placeConversationPreviewContext(finalMessages, {
      template: conversationPromptTemplate,
      rendered: renderedConversationPrompt,
      contextBlock,
    });
    if (!contextPlaced && contextBlock) finalMessages.push({ role: "user" as const, content: contextBlock });
    // The whole commands list a send adds, with [influence] and [note] for the story this chat belongs to.
    const conversationCommandsEnabled = chatMeta.characterCommands !== false;
    const commandsReminder = impersonate
      ? null
      : await buildConversationCommandsReminder({
          roleplayDmThread,
          story: commandStory,
          enabled: conversationCommandsEnabled,
          chatMode: "conversation",
          chatMeta,
          characterIds,
          personaName,
          chatId,
          chats,
          chars,
          agentsStore,
          db,
          wrapFormat,
          resolvePromptMacros,
          videoCommandAllowed:
            automaticVideoAllowed(
              allChatMessages.filter((message) => message.id !== regenerateMessageId),
              chatMeta,
              await loadVideoRunInterval(agentsStore, chatMeta),
              true,
              regenerateMessageId,
            ) && (await hasChatVideoConnection(db, chatMeta)),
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
    const selectedGamePrompt = trimmedStringOrEmpty(effectivePresetRecord?.gamePrompt);
    const gamePromptTemplate = customPrompt ?? (selectedGamePrompt || DEFAULT_GAME_SYSTEM_PROMPT);
    const renderedGamePrompt = resolvePromptMacros(gamePromptTemplate);
    finalMessages = [{ role: "system", content: renderedGamePrompt }, ...finalMessages];
  }

  // Optional injection: extension-provided preset text (read-only, explicit opt-in via presetText)
  const presetTextBlock = extensionPresetBlock(presetText, wrapFormat);
  if (presetTextBlock) finalMessages = [{ role: "system", content: presetTextBlock }, ...finalMessages];

  // Optional injection: chat summary (when not handled by preset assembler)
  if (
    !advancedMemoryEnabled &&
    !usePromptParts &&
    !effectivePresetId &&
    resolvedInjectChatSummary &&
    chatMode !== "roleplay" &&
    chatMode !== "conversation"
  ) {
    const summary = renderPreviewChatSummary(wrapFormat);
    if (summary) {
      insertBeforeFirstTurn(finalMessages, {
        role: "system",
        content: wrapContent(summary, "Chat Summary", wrapFormat),
      });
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
    const { loreContent, depthEntries } = await scanLorebooks(wrapFormat);
    if (loreContent) {
      insertBeforeFirstTurn(finalMessages, { role: "system", content: wrapContent(loreContent, "Lore", wrapFormat) });
    }
    if (depthEntries.length > 0) {
      finalMessages = injectAtDepth(finalMessages as any, depthEntries) as any;
      noteDepthEntries(depthEntries);
    }
  }
  // Without the lorebook step the Outlets stay empty, as they would with no active entry.
  if (conversationOutlets) {
    conversationOutlets.settleVariables(promptMacroContext, previewOutlets);
    decodeDeferredRelocationConditionals(
      finalMessages,
      { context: previewContextBlock },
      conversationOutlets.scannedContext(promptMacroContext, previewOutlets),
    );
  }
  finalMessages = fillConversationOutletMessages(finalMessages, conversationOutlets, previewOutlets);

  // Like the live route: whenever the preset assembler didn't run (Conversation and Game skip it), inject here.
  if (!assemblerInjectedAdvancedPrompts) {
    const characterAdvancedPromptIds = resolveCharacterAdvancedPromptIds(promptCharacterIds, chatMode, chatMeta);
    const characterAdvancedPromptEntries = await collectCharacterAdvancedPromptEntries(
      db,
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
      // A one-by-one group preview for a character shows the summary as that character's reply gets it, with the
      // conditions resolved for them, as the preview without a preset below does.
      finalMessages = (
        deferredSummaryReader
          ? appendFallbackChatSummaryToSystemPrompt(
              finalMessages as GenerationPromptMessage[],
              renderPreviewChatSummary(wrapFormat),
              wrapFormat,
              promptMacroContext,
              undefined,
              undefined,
              null,
              conn.enableCaching === "true",
            )
          : appendFallbackChatSummaryToSystemPrompt(
              finalMessages as GenerationPromptMessage[],
              activeChatSummary ?? null,
              wrapFormat,
              promptMacroContext,
              deferCharacterMacros ? { deferCharacterMacros: "all" } : undefined,
              chatSummaryReaders,
              activeChatSummarySource.layout,
              conn.enableCaching === "true",
            )
      ) as DryRunPromptMessage[];
    }
  }

  // The linked chat's influences and notes, as the next reply would get them. Peek uses up none (#10825).
  await injectConnectedConversationPromptBlocks({
    chatMode: chatMode as ChatMode,
    connectedChatId: hostsLiveRoom(chatMeta) ? null : chat.connectedChatId,
    inRoom: hostsLiveRoom(chatMeta),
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
    regenerateMessageId: regenerateMessageId ?? null,
    window: promptWindow,
  });

  // Optional injection: tracker context (read-only snapshot)
  const resolvedInjectTrackersForRun = usePromptParts ? false : resolvedInjectTrackers;
  // Custom prompt parts place their own context block.
  const presentRange =
    !usePromptParts && resolvedInjectChatSummary ? activeChatSummarySource.layout?.presentRange : undefined;
  if (resolvedInjectTrackersForRun || presentRange) {
    const snap = resolvedInjectTrackersForRun
      ? projectGameSnapshotLocation(await readGameSnapshot(), ownerSpatialProjection)
      : null;
    injectCommittedTrackerContext({
      messages: finalMessages,
      wrapFormat,
      latestGameState: snap,
      beholderState: dryRunBeholderState,
      chatMetadata: chatMeta,
      chatEnableAgents: resolvedInjectTrackersForRun && dryRunChatEnableAgents,
      ...shownTrackers,
      characterFieldsOff: await loadCharacterTrackerFieldsOff(agentsStore),
      personaStatBars,
      readPersonaStatEffect,
      presentRange,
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
    db,
    trackerSectionTokens,
    {
      claimedLorebooks: claimedLorebookFallback(previewLorebookScan, lorebookScopeExclusions),
      window: promptWindow,
    },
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
    // preset's Others' public faces slot when it has one.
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
      promptHistory,
      impersonate
        ? { id: persona?.id ?? "user", kind: "persona" }
        : whisperViewerId
          ? { id: whisperViewerId, kind: "character" }
          : null,
      characterIds.includes(chatMeta.roleplayCommandNarratorId as string)
        ? (chatMeta.roleplayCommandNarratorId as string)
        : null,
      !impersonate && (allCharacterIds.length <= 1 || dryRunGroupChatMode !== "individual"),
    );
    if (!impersonate) {
      appendRoleplayMessageNotes(
        finalMessages,
        promptHistory,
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
    const agentConfigs = await agentsStore.list();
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
        merged: allCharacterIds.length > 1 && !individual,
        format: wrapFormat,
      }),
      buildRoleplayCommandsReminder({
        metadata: chatMeta,
        characterId: allCharacterIds.length === 1 || individual ? target : null,
        privateAvailable: Boolean(target) && (allCharacterIds.length === 1 || individual),
        mergedNarrator: allCharacterIds.length > 1 && !individual,
        availableAgentIds,
        format: wrapFormat,
        characterNames: personalCharacters.map((character) => character.name),
        noteCharacters: personalCharacters,
        // As in generation: who is in the linked chat, since anyone else's text arrives privately.
        linkedChat: isRoleplayCommandAllowed(chatMeta, "dm", allCharacterIds.length === 1 || individual ? target : null)
          ? await linkedChatForDmPrompt(chats, chars, chatId)
          : null,
        // As in generation: the characters the reply speaks as offer their Gallery pictures.
        gallery: isRoleplayCommandAllowed(chatMeta, "gallery", null)
          ? await loadGalleryPictureOffers(
              createCharacterGalleryStorage(db),
              personalCharacters.filter(
                (character) =>
                  characterIds.includes(character.id) &&
                  (!(allCharacterIds.length === 1 || individual) || character.id === target),
              ),
            )
          : [],
      }),
      wrapFormat,
    );
  }

  const send = resolveDryRunSendParameters(parameters, conn, connectionParams, chatParams);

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
  // Mirror the real send path: the prompt ends on the Assistant prefill, after everything above.
  const prefillTurn = endPromptOnAssistantPrefill(
    finalMessages,
    !impersonate && parameters.assistantPrefill.trim()
      ? resolveHistoryMessageMacros([{ role: "assistant" as const, content: parameters.assistantPrefill }])[0]!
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

  // The fallback the send path would use (Impersonate's own first, else the Main fallback), so Peek keeps the older
  // history part's end apart exactly when the request does. A failed read only loses that, not the preview.
  const impersonateFallbackConnection = impersonateConnectionOverride
    ? await readFeatureModelConnections(db)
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
  if (!advancedMemoryService) finalMessages = resolveAdvancedMemoryPrompt(finalMessages, advancedMemoryPlacements, {});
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
        maxContext: Math.min(parameters.effectiveMaxContext ?? Infinity, connectionMaxContext ?? Infinity),
        maxTokens: parameters.maxTokens,
        query:
          userMessage ||
          [...advancedMemorySourceMessages].reverse().find((message) => message.role === "user")?.content,
        readOnly: true,
        toProviderMessages: (messages) =>
          prepareProviderMessages(limitPastReasoningMetadata(toProviderMessages(messages), chatMeta)),
      });
    }
  } catch (err) {
    logger.error(err, "[dryRun] Advanced memory preparation failed");
    return { status: 500, error: err instanceof Error ? err.message : "Dry run memory preparation failed" };
  }
  // As in a real send: the lines for hidden messages go in last (Advanced Memory prepares its own history).
  const messagesWithGaps = withHistoryGapMarkers(
    finalMessages,
    chatMode === "roleplay" && includeSummaryHeaders && !advancedMemoryEnabled
      ? {
          // The unsaved DM texts and message are the chat's next ones.
          allMessages: [
            ...allChatMessages,
            ...chatMessages.filter(
              (message: any) => message.id === "__dryrun_user__" || message.id?.startsWith(DRY_RUN_STORY_TEXTS_ID),
            ),
          ],
          summaryEntries: chatMeta.summaryEntries,
        }
      : null,
  );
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
          messages: limitPastReasoningMetadata(toProviderMessages(messagesWithGaps as any), chatMeta),
          policy: { ...modelAccessPolicy, effectiveMaxContext: parameters.effectiveMaxContext },
          maxTokens: parameters.maxTokens,
          keepLatestUserTurn: returnPrompt,
          historyDropStep,
        });
  let fit: ReturnType<typeof fitPreview>;
  try {
    fit = fitPreview();
  } catch (err) {
    if (!returnPrompt) throw err;
    return { status: 400, error: err instanceof Error ? err.message : "The prompt does not fit" };
  }
  if (advancedContext) parameters.effectiveMaxContext = advancedContext.maxContext;
  const providerMessages = advancedContext ? fit.messages : prepareProviderMessages(fit.messages);
  const maxTokensForSend = fit.maxTokensForSend;

  return {
    preview: returnPrompt
      ? dryRunPromptPreview({
          decisionDebug:
            decisionDebug &&
            withAdvancedMemoryDiagnostics(decisionDebug, {
              include: Boolean(advancedMemoryService && advancedMemorySettings.decisionEnabled),
              // Characters who reply one by one each recall alone, so show only the inspected character's own
              // (#7264), also for an inactive character, whose prompt preview falls back to an active one.
              recallOwner:
                dryRunGroupChatMode === "individual"
                  ? typeof body.forCharacterId === "string" && body.forCharacterId
                    ? body.forCharacterId
                    : promptTargetCharacterId
                  : null,
              allChatMessages,
              chatMeta,
              dropped: decisionDropped,
            }),
          messages: labelInjectedParts(providerMessages, [
            ...injectedBlocks,
            ...characterDepthPeekBlocks(
              promptCardTexts.depthPrompts,
              deferGroupPromptRegex ? promptTargetCharacterId : null,
            ),
          ]),
          wrapFormat,
          contextFit: fit.contextFit ?? null,
          allPublicFacesShown,
          decisionUnanswered,
          decisionDropped,
          decisionModelSet,
          advancedContext,
          parameters: dryRunParameterReport({
            connection: conn,
            accountName: await connectionAccountNameFor(db, conn),
            baseUrl,
            parameters,
            send,
            maxTokens: maxTokensForSend,
            policy: modelAccessPolicy,
          }),
        })
      : null,
    complete: async (signal, onToken) => {
      if (advancedContext)
        await advancedMemoryService!.validatePrepared(chatId, advancedMemorySourceMessages, advancedContext.receipt);
      // The client may have left while the run was prepared; then the provider is not asked at all.
      signal.throwIfAborted();
      return provider.chatComplete(
        providerMessages as any,
        dryRunChatOptions({
          model: conn.model,
          parameters,
          send,
          maxTokens: maxTokensForSend,
          policy: modelAccessPolicy,
          preserveContext: Boolean(advancedContext),
          historyDropStep,
          excludePastReasoning,
          signal,
          onToken,
        }),
      );
    },
  };
}

/** A decision test's report, with the Advanced Memory checks saved earlier and the statements past the limit. */
function withAdvancedMemoryDiagnostics(
  decisionDebug: DecisionDebugReport,
  args: {
    include: boolean;
    recallOwner: string | null;
    allChatMessages: ReadonlyArray<{ characterId?: string | null; extra?: unknown }>;
    chatMeta: Record<string, unknown>;
    dropped: ReadonlySet<string>;
  },
) {
  if (args.include) {
    // These are historical observations, not proof that a saved prompt can be reused today.
    let recall: AdvancedMemoryDecisionDiagnostics | undefined;
    for (const message of [...args.allChatMessages].reverse()) {
      if (args.recallOwner && message.characterId !== args.recallOwner) continue;
      const saved = advancedMemoryDecisionDiagnosticsSchema.safeParse(
        parseExtra(parseExtra(message.extra).advancedMemoryReceipt).decisionRecall,
      );
      if (saved.success) {
        recall = saved.data;
        break;
      }
    }
    const sceneCheck = advancedMemoryDecisionDiagnosticsSchema.safeParse(
      parseExtra(args.chatMeta.advancedMemoryState).decisionSceneCheck,
    );
    decisionDebug.advancedMemory = {
      ...(recall ? { recall } : {}),
      ...(sceneCheck.success ? { sceneCheck: sceneCheck.data } : {}),
    };
  }
  for (const statement of args.dropped) {
    if (!decisionDebug.results.some((row) => row.statement === statement))
      decisionDebug.results.push({ statement, kind: "noul", status: "dropped" });
  }
  return decisionDebug;
}

/** The prompt a returned dry run shows: its messages with the injected parts named, and the parameters it sends. */
function dryRunPromptPreview(args: {
  decisionDebug: DecisionDebugReport | undefined;
  messages: Array<{ message: ChatMessage; parts: PeekPromptPart[] }>;
  wrapFormat: WrapFormat;
  contextFit: unknown;
  allPublicFacesShown: boolean;
  decisionUnanswered: ReadonlySet<string>;
  decisionDropped: ReadonlySet<string>;
  decisionModelSet: boolean;
  advancedContext: Awaited<ReturnType<typeof prepareAdvancedMemoryContext>> | null;
  parameters: ReturnType<typeof dryRunParameterReport>;
}) {
  const { decisionDebug, decisionUnanswered, decisionDropped, advancedContext } = args;
  return {
    prompt: {
      ...(decisionDebug ? { decisionDebug } : {}),
      messages: args.messages.map(({ message, parts }) => ({
        role: message.role,
        content: message.content,
        ...(parts.length > 0 ? { parts } : {}),
        ...(message.images?.length ? { images: message.images } : {}),
        ...(message.files?.length ? { files: message.files } : {}),
        ...(message.providerMetadata ? { providerMetadata: message.providerMetadata } : {}),
      })),
      wrapFormat: args.wrapFormat,
      contextFit: args.contextFit,
      ...(args.allPublicFacesShown ? { allPublicFacesShown: true } : {}),
      ...(decisionUnanswered.size > 0 || decisionDropped.size > 0
        ? {
            decisions: {
              unanswered: [...decisionUnanswered].filter((statement) => !decisionDropped.has(statement)),
              ...(decisionDropped.size > 0 ? { dropped: [...decisionDropped] } : {}),
              decisionModelSet: args.decisionModelSet,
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
    parameters: args.parameters,
  };
}
