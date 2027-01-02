// Peek Prompt: a turn's saved prompt when there is one, otherwise the prompt this chat would send now.
import { readPeekPromptParts, type PeekPromptPart } from "./peek-injected-parts.js";
import { activeWardrobeOutfitText } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { cardPromptText, sendsPersonaPublicFace } from "./card-text.js";
import {
  DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY,
  parseDecisionPromptQuestionLimit,
  CHAT_SUMMARY_PROMPT_SETTINGS_KEY,
  DEFAULT_CONVERSATION_PROMPT,
  DEFAULT_GAME_SYSTEM_PROMPT,
  nameToXmlTag,
  normalizeChatSummaryEntries,
  normalizeAdvancedMemorySettings,
  resolveEffectiveChatSummaryIncludeHeaders,
  type AdvancedMemoryReceipt,
  resolveMacros,
  formatRpgStatsForPrompt,
  applyContextMessageLimitWithPins,
  normalizeGroupChatMode,
  DEFAULT_GENERATION_PARAMS,
  isStockMarinaraUniversalPreset,
} from "@marinara-engine/shared";
import type {
  GameToolPlanningInfo,
  LorebookEntryTimingState,
  RPGStatsConfig,
  CharacterTrackerField,
  ChatMode,
  PersonaStatBar,
  PersonaStatRange,
  PersonaStatsFieldSettings,
} from "@marinara-engine/shared";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { personaPromptFields, resolveChatUserIdentity } from "../chat-user-identity.js";
import type { GenerationPromptMessage } from "../generation/prompt-message-scope.js";
import { injectIdentityFallbackMessages, loadCharacterPromptInfo } from "../generation/character-prompt-context.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { applyChatModelOverride, readChatModelOverride } from "../generation/connection-resolution.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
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
} from "../decision/prompt-decisions.js";
import {
  DECISION_TIMERS_METADATA_KEY,
  decisionTurnFor,
  heldDecision,
  readDecisionTimers,
} from "../decision/decision-timers.js";
import { gameGmPromptDecisionTexts } from "../generation/game-gm-prompt-runtime.js";
import { DECISION_SETTINGS_KEYS } from "../decision/decision-default.js";
import { createGameStateStorage, type GameStateVisibleAnchor } from "../storage/game-state.storage.js";
import {
  injectOwnerSpatialPrompt,
  projectGameSnapshotLocation,
  resolveOwnerSpatialProjection,
} from "../spatial-context/projection.js";
import { createRegexScriptsStorage } from "../storage/regex-scripts.storage.js";
import { processLorebooks } from "../lorebook/index.js";
import {
  deferConversationOutlets,
  fillConversationOutletMessages,
  isOutletConditionOperand,
} from "../generation/conversation-outlets.js";
import { decodeDeferredRelocationConditionals } from "../generation/conversation-context-macros.js";
import { injectAtDepth } from "../lorebook/prompt-injector.js";
import { resolveConversationTimeZone } from "../conversation/timezone.js";
import { buildAwarenessBlock } from "../conversation/awareness.service.js";
import { linkedTextBudget } from "../conversation/prompt-window.js";
import { hostsLiveRoom } from "../multiplayer/generation-policy.js";
import {
  isContextConditionOperand,
  placeConversationPreviewContext,
  resolveConversationPreviewContext,
} from "../../routes/generate/conversation-preview-context.js";
import { createAdvancedMemoryService } from "../advanced-memory.js";
import { forwardPromptPreview } from "../../routes/generate/prompt-preview.js";
import { appendUserMediaNotes } from "../../routes/generate/conversation-prompt-formatting.js";
import { normalizePromptAttachments } from "../generation/image-captioning-runtime.js";
import { wrapContent } from "./format-engine.js";
import { chatSummaryFingerprintMatches, fingerprintChatSummary } from "./chat-summary-fingerprint.js";
import { gameStateSnapshots } from "../../db/schema/index.js";
import {
  appendNonLeadingSystemMessagesToLastUser,
  capSummarizedHistory,
  findTrackerContextInsertIndex,
  parseExtra,
  resolveRoleplayChatSummary,
  buildChatSummaryPromptLayout,
  buildRoleplaySummaryHistoryContext,
  isMessageHiddenFromAI,
  resolveActiveCharacterIds,
  resolveVisibleGameStateAnchor,
  mergedChatSummaryReaders,
  shouldEnableAgentsForGeneration,
  formatConversationInstructionsForWrap,
  groupSpeakerInstruction,
  injectIntoOutputFormatOrLastUser,
  normalizePromptWrapFormat,
  parseGameStateRow,
  readPersonaSnapshotName,
  stripSpeakerTagsExceptLastAssistant,
  chatHistoryDropStep,
  resolveCharacterNameMap,
} from "../../routes/generate/generate-route-utils.js";
import { filterGameInternalAgentIds, resolveLorebookScopeExclusions } from "../lorebook/game-lorebook-scope.js";
import { applyRegexScriptsToPromptMessages } from "../regex/regex-application.js";
import {
  buildCommittedTrackerContextBlock,
  personaStatEffectReader,
  shownPersonaStatEffects,
} from "../generation/committed-tracker-context.js";
import { loadShownTrackers } from "../generation/shown-trackers.js";
import {
  capabilityPromptLocation,
  claimedLorebookFallback,
  injectCapabilityContexts,
} from "../generation/capability-prompt-runtime.js";
import { loadCharacterTrackerFieldsOff, resolveLivePromptPools } from "../agents/agent-tracker-context.js";
import {
  buildOtherPublicFacesBlock,
  contentIncludesWholeText,
  placeOtherPublicFacesBlock,
} from "../generation/character-prompt-context.js";
import { sanitizePromptLeaf } from "./prompt-escaping.js";
import { withHistoryGapMarkers } from "../generation/history-gaps.js";
import { keepsHistoryCacheBoundary, postProcessMessages } from "../generation/prompt-message-assembly.js";
import { normalizeBeholderState } from "../agents/beholder-state.js";
import { configuredPersonaStatBars } from "../agents/persona-stat-bars.js";
import { readCharacterNameFromRow } from "../generation/roleplay-dm-utils.js";
import { resolveLorebookTokenBudget } from "../generation/lorebook-generation-runtime.js";
import { resolveGameGmPromptTemplate } from "../generation/game-gm-prompt-runtime.js";
import { isRecord } from "../../utils/large-json.js";
import { ChatRequestError } from "../chats/chat-request-error.js";
import type { DB } from "../../db/connection.js";
import { createChatSummaryEntries } from "../chat-summary/summary-entries.js";
import { resolveChatCharacterIds, resolveEntryStateOverrides, type ChatsStorage } from "../chats/chat-records.js";

type TrackerWrapFormat = "xml" | "markdown" | "none";

function presetStringField(preset: Record<string, unknown> | null | undefined, field: string): string {
  const value = preset?.[field];
  return typeof value === "string" ? value.trim() : "";
}

async function loadLatestChatGameSnapshot(db: DB, chatId: string, visibleAnchor?: GameStateVisibleAnchor | null) {
  return createGameStateStorage(db).getForGeneration(chatId, {
    preferLatestVisible: true,
    visibleAnchor,
  });
}

function formatPeekTrackerContextBlock(args: {
  wrapFormat: TrackerWrapFormat;
  snap: typeof gameStateSnapshots.$inferSelect | null;
  beholderState?: unknown;
  chatMeta: Record<string, unknown>;
  chatEnableAgents: boolean;
  activeAgentIds: string[];
  characterFieldsOff: readonly CharacterTrackerField[];
  personaFieldSettings: PersonaStatsFieldSettings;
  personaStatBars: readonly PersonaStatBar[];
  readPersonaStatEffect: (range: PersonaStatRange) => string;
  presentRange?: string | null;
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
    personaStatBars: args.personaStatBars,
    readPersonaStatEffect: args.readPersonaStatEffect,
    presentRange: args.presentRange,
  });
}

type PeekMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  contextKind?: "prompt" | "history" | "injection";
};

function insertPeekContextBlock(messages: PeekMessage[], content: string | null): void {
  if (!content) return;
  messages.splice(findTrackerContextInsertIndex(messages), 0, { role: "user", content, contextKind: "injection" });
}

function toPeekPromptMessages(messages: PeekMessage[]): Array<{ role: string; content: string }> {
  return appendNonLeadingSystemMessagesToLastUser(messages).map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

export type PeekPromptBody = { messageId?: unknown; current?: unknown };

const OTHERS_PUBLIC_FACES_PEEK_NOTE =
  "Others' Public summaries shows every active character's public summary here; each character's own turn leaves out its own.";

/**
 * The prompt Peek Prompt shows for a chat. With Advanced Memory on, generation's own dry run assembles it, which
 * `previewAdvancedMemory` reaches for the route.
 */
export async function peekChatPrompt(
  db: DB,
  storage: ChatsStorage,
  chatId: string,
  body: PeekPromptBody | undefined,
  previewAdvancedMemory: (
    chatId: string,
    options?: { wrapLastMessage?: boolean; previewAllPublicFaces?: boolean },
  ) => ReturnType<typeof forwardPromptPreview>,
) {
  const { metaWithSummaryEntries } = createChatSummaryEntries(storage);
  const appSettings = createAppSettingsStorage(db);
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });

  const chatMessages = await storage.listMessages(chatId);
  const current = body?.current === true;
  // A preview asked for on purpose has a saved request beside it; the client's own hint explains it then.
  const livePreviewNote = current
    ? undefined
    : "No saved model request was available, so this is a live best-effort preview assembled without sending.";
  const requestedMessageId = !current && typeof body?.messageId === "string" ? body.messageId.trim() : "";
  const requestedMessage = requestedMessageId
    ? (chatMessages.find((message) => message.id === requestedMessageId) ?? null)
    : null;
  if (requestedMessageId && !requestedMessage) {
    throw new ChatRequestError(404, { error: "Message not found in this chat" });
  }
  const chatMeta = await metaWithSummaryEntries(chat);
  const chatMode = (chat.mode as string) ?? "roleplay";
  const advancedMemoryEnabled =
    chatMode === "roleplay" && normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled;
  const chatSummaryFingerprint = fingerprintChatSummary(chatMeta.summary);
  const visibleGameStateAnchor = resolveVisibleGameStateAnchor(chatMessages);
  let gameSnapshot: ReturnType<typeof loadLatestChatGameSnapshot> | undefined;
  const readGameSnapshot = () => (gameSnapshot ??= loadLatestChatGameSnapshot(db, chatId, visibleGameStateAnchor));
  const supportsHiddenFromAI = chatMode === "conversation" || chatMode === "roleplay";

  const readCachedPrompt = async (
    extra: Record<string, unknown>,
    allowHistoricalCache = false,
  ): Promise<{
    messages: Array<{ role: string; content: string; parts?: PeekPromptPart[] }>;
    generationInfo?: Record<string, unknown>;
    gameToolPlanning?: GameToolPlanningInfo;
    requestBody?: Record<string, unknown>;
  } | null> => {
    const cachedPrompt = Array.isArray(extra.cachedPrompt)
      ? extra.cachedPrompt
          .map((entry) => {
            if (!isRecord(entry) || typeof entry.role !== "string" || typeof entry.content !== "string") {
              return null;
            }
            const parts = readPeekPromptParts(entry.parts, entry.content.length);
            return { role: entry.role, content: entry.content, ...(parts.length > 0 ? { parts } : {}) };
          })
          .filter((entry): entry is { role: string; content: string; parts?: PeekPromptPart[] } => entry !== null)
      : [];
    if (cachedPrompt.length === 0) return null;
    // A selected turn is a historical request, not memory being reused for a
    // new generation. Later images, summaries and policy edits cannot alter it.
    if (advancedMemoryEnabled && !allowHistoricalCache) {
      const receipt = extra.advancedMemoryReceipt;
      if (!isRecord(receipt) || !Object.prototype.hasOwnProperty.call(receipt, "sourceEndMessageId")) return null;
      const end =
        receipt.sourceEndMessageId === null
          ? -1
          : chatMessages.findIndex((message) => message.id === receipt.sourceEndMessageId);
      if (receipt.sourceEndMessageId !== null && end < 0) return null;
      try {
        await createAdvancedMemoryService(db).validatePrepared(
          chat.id,
          chatMessages.slice(0, end + 1),
          receipt as unknown as AdvancedMemoryReceipt,
        );
      } catch {
        return null;
      }
    }

    // Newer prompt caches record the summary fingerprint used at generation time.
    // Older v1.6.1-era caches did not; those are still exact debug-log prompts,
    // so prefer them over the live best-effort fallback.
    if (
      !allowHistoricalCache &&
      Object.prototype.hasOwnProperty.call(extra, "chatSummaryFingerprint") &&
      !chatSummaryFingerprintMatches(extra, chatSummaryFingerprint)
    ) {
      return null;
    }

    const planner = extra.gameToolPlanning;
    const plannerUsage = isRecord(planner) && isRecord(planner.usage) ? planner.usage : null;
    const readPlannerTokens = (key: string) => {
      const value = plannerUsage?.[key];
      return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
    };
    return {
      messages: cachedPrompt,
      generationInfo: isRecord(extra.generationInfo) ? extra.generationInfo : undefined,
      requestBody: isRecord(extra.cachedRequestBody) ? extra.cachedRequestBody : undefined,
      gameToolPlanning:
        isRecord(planner) && typeof planner.model === "string" && typeof planner.provider === "string"
          ? {
              model: planner.model,
              provider: planner.provider,
              usage: plannerUsage
                ? {
                    promptTokens: readPlannerTokens("promptTokens"),
                    completionTokens: readPlannerTokens("completionTokens"),
                  }
                : null,
            }
          : undefined,
    };
  };

  // Primary: return the cached prompt from the last generation
  // This is an exact copy of what was actually sent to the model,
  // including all runtime injections (lorebooks, game state, scene context, etc.).
  const latestVisibleMessage = (() => {
    for (let i = chatMessages.length - 1; i >= 0; i--) {
      const message = chatMessages[i]!;
      if (supportsHiddenFromAI && isMessageHiddenFromAI(message)) continue;
      return message as any;
    }
    return null;
  })();
  const promptSourceMessage = requestedMessage ?? latestVisibleMessage;

  if (promptSourceMessage?.role === "assistant" && !current) {
    const extra = parseExtra(promptSourceMessage.extra) as Record<string, unknown>;
    let cached = await readCachedPrompt(extra, Boolean(requestedMessage));

    // If message-level extra doesn't have it (swipe overwrite), check swipes.
    if (!cached && promptSourceMessage.id) {
      const swipes = await storage.getSwipes(promptSourceMessage.id);
      const activeSwipe = swipes.find((s: any) => s.index === promptSourceMessage.activeSwipeIndex);
      if (activeSwipe) {
        cached = await readCachedPrompt(
          parseExtra(activeSwipe.extra) as Record<string, unknown>,
          Boolean(requestedMessage),
        );
      }
    }

    if (cached) {
      return {
        messages: cached.messages,
        chatMode,
        parameters: null,
        source: "cached",
        exact: true,
        // Whose saved prompt this is, so Decision diagnostics can follow that character (#7264).
        characterId: promptSourceMessage.characterId ?? null,
        generationInfo: cached.generationInfo ?? null,
        gameToolPlanning: cached.gameToolPlanning ?? null,
        // The request body exactly as it went out, with every sampler value (chat completions services).
        requestBody: cached.requestBody ?? null,
        agentNote: requestedMessage
          ? "This is the exact cached text prompt sent for the selected turn."
          : "This is the cached text prompt saved after provider preparation for the active assistant swipe.",
      };
    }
  }

  if (requestedMessage) {
    throw new ChatRequestError(404, { error: "No exact saved prompt is available for this turn" });
  }

  if (advancedMemoryEnabled) {
    const preview = await previewAdvancedMemory(chat.id);
    if (preview.statusCode >= 400) throw new ChatRequestError(preview.statusCode, preview.body);
    return {
      messages: preview.body.prompt?.messages ?? [],
      parameters: preview.body.parameters ?? null,
      advancedMemory: preview.body.prompt?.advancedMemory,
      chatMode,
      source: "assembled",
      exact: false,
      generationInfo: null,
      agentNote: "This is a read-only preview using the current character knowledge and memory settings.",
    };
  }

  const ownerSpatialProjection = await resolveOwnerSpatialProjection(chatId, {}, chatMeta);

  // Fallback: live assembly preview (no generation has happened yet)
  // This is a best-effort approximation; it won't include runtime-only
  // injections like cached game state, scene context, semantic memory, etc.
  const presetId =
    typeof chat.promptPresetId === "string" && chat.promptPresetId
      ? chat.promptPresetId
      : typeof chatMeta.presetId === "string" && chatMeta.presetId
        ? chatMeta.presetId
        : null;
  if (presetId || chatMode === "conversation" || chatMode === "game" || chatMode === "roleplay") {
    try {
      const { createPromptsStorage } = await import("../storage/prompts.storage.js");
      const { createCharactersStorage } = await import("../storage/characters.storage.js");
      const {
        assemblePrompt,
        buildPromptMacroContext,
        resolveCharacterMacroData,
        resolvePromptIdleDuration,
        setLorebookEntryCounts,
        normalizeChatMacroVariables,
      } = await import("./index.js");
      const { parsePresetParameters, appendFallbackChatSummaryToSystemPrompt } = await import("./assembler.js");
      const { resolvePromptWindow, resolveReasoningMacroValue } =
        await import("../generation/provider-generation-runtime.js");
      const presetStore = createPromptsStorage(db);
      const charStore = createCharactersStorage(db);

      const preset = presetId ? await presetStore.getById(presetId) : null;
      const chatMode = (chat.mode as string) ?? "roleplay";
      {
        // Preview through the same read-only assembly a send uses (POST /generate/dryRun) instead of rebuilding it
        // here: the send adds the character cards, persona, Author's Note and summary around the history, and takes
        // the chat's own sampler values over the preset's. A preset's chat is no exception, or "Show current
        // context" leaves out the Author's Note and shows the preset's temperature (QC7 p4-01). Not wrapped as
        // <chat_history>/<last_message>, which a send never does.
        const preview = await previewAdvancedMemory(chat.id, { wrapLastMessage: false, previewAllPublicFaces: true });
        if (preview.statusCode < 400 && Array.isArray(preview.body.prompt?.messages)) {
          return {
            messages: preview.body.prompt.messages,
            chatMode,
            parameters: preview.body.parameters ?? null,
            source: "live_preview",
            exact: false,
            generationInfo: null,
            ...(preview.body.prompt.decisions ? { decisions: preview.body.prompt.decisions } : {}),
            agentNote: preview.body.prompt.allPublicFacesShown
              ? [livePreviewNote, OTHERS_PUBLIC_FACES_PEEK_NOTE].filter(Boolean).join(" ")
              : livePreviewNote,
          };
        }
        // No usable assembly (no connection, say): fall back to the best-effort preview below.
        logger.warn(
          "[peek-prompt] dryRun preview failed (%d): %s",
          preview.statusCode,
          preview.body.error ?? "unknown error",
        );
      }
      if (preset || chatMode === "conversation" || chatMode === "game" || chatMode === "roleplay") {
        // Apply conversation-start filter
        let scopedMessages = chatMessages;
        for (let i = chatMessages.length - 1; i >= 0; i--) {
          const extra =
            typeof chatMessages[i]!.extra === "string"
              ? JSON.parse(chatMessages[i]!.extra as string)
              : (chatMessages[i]!.extra ?? {});
          if (extra.isConversationStart) {
            scopedMessages = chatMessages.slice(i);
            break;
          }
        }
        let filteredMessages = supportsHiddenFromAI
          ? scopedMessages.filter((message: any) => !isMessageHiddenFromAI(message))
          : scopedMessages;
        if (chatMode === "roleplay") filteredMessages = capSummarizedHistory(filteredMessages, chatMeta).messages;
        const promptIdleDuration = resolvePromptIdleDuration(filteredMessages);

        // Peek shows only what is sent: trailing replies stand for a regenerate, which takes them out before the
        // message limit, so the limit counts the same messages a live regenerate does.
        let historyEnd = filteredMessages.length;
        while (historyEnd > 0 && filteredMessages[historyEnd - 1]!.role === "assistant") historyEnd--;
        const trailingReplies = filteredMessages.slice(historyEnd);
        filteredMessages = filteredMessages.slice(0, historyEnd);

        const contextLimit = chatMeta.contextMessageLimit as number | null;
        if (contextLimit && contextLimit > 0 && filteredMessages.length > contextLimit) {
          filteredMessages = applyContextMessageLimitWithPins(
            filteredMessages,
            contextLimit,
            undefined,
            chatHistoryDropStep(chatMeta, chatMode),
          );
        }

        const mappedMessages = filteredMessages.map((m: any) => ({
          id: typeof m.id === "string" ? m.id : null,
          role: m.role === "narrator" ? "system" : m.role,
          // A selfie you posted is a user message with no text: its note says what it shows, as in generation.
          content:
            m.role === "user"
              ? appendUserMediaNotes(
                  (m.content as string) ?? "",
                  normalizePromptAttachments(m.extra),
                  readPersonaSnapshotName(m.extra),
                )
              : (m.content as string),
          characterId: typeof m.characterId === "string" && m.characterId ? m.characterId : null,
        }));

        // Strip trailing assistant messages — peek should show only what we SEND to the model
        while (mappedMessages.length > 0 && mappedMessages[mappedMessages.length - 1]!.role === "assistant") {
          mappedMessages.pop();
        }

        const [sections, groups, choiceBlocks] = preset
          ? await Promise.all([
              presetStore.listSections(preset.id),
              presetStore.listGroups(preset.id),
              presetStore.listChoiceBlocksForPreset(preset.id),
            ])
          : [[], [], []];

        const allCharacterIds = resolveChatCharacterIds(chat.characterIds);
        const assistantCharacterIds = resolveActiveCharacterIds(allCharacterIds, chatMeta, {
          mode: (chat.mode as string) ?? "roleplay",
          allowEmpty: true,
        });
        let lorebookCharacterIds = assistantCharacterIds;

        let personaName = "User";
        let personaId: string | null = null;
        let personaDescription = "";
        let personaFields: Record<string, string> = {};
        const identity = await resolveChatUserIdentity(charStore, chat);
        if (identity) {
          if (identity.source === "character") {
            if (!lorebookCharacterIds.includes(identity.id)) {
              lorebookCharacterIds = [...lorebookCharacterIds, identity.id];
            }
          } else {
            personaId = identity.id;
          }
          personaName = identity.name;
          personaDescription = cardPromptText(identity.description);

          personaFields = personaPromptFields(identity);
        }

        const personaStats = (() => {
          if (!identity?.personaStats) return undefined;
          if (typeof identity.personaStats !== "string") return identity.personaStats;
          try {
            return JSON.parse(identity.personaStats as string);
          } catch {
            return undefined;
          }
        })();

        const chatChoices = (chatMeta.presetChoices ?? {}) as Record<string, string | string[]>;
        const connections = createConnectionsStorage(db);
        const stored = chat.connectionId
          ? await connections.getById(chat.connectionId)
          : await connections.getDefault();
        const connection = stored ? applyChatModelOverride(stored, readChatModelOverride(chat)) : null;
        // Generation counts the preset's level only where the preset assembles the prompt.
        const chatMacroVariables = normalizeChatMacroVariables(chatMeta.macroVariables);
        const promptReasoning = connection
          ? resolveReasoningMacroValue({
              connection,
              chatMode,
              chatParameters: chatMeta.chatParameters,
              baseReasoningEffort:
                preset && !isStockMarinaraUniversalPreset(preset) && chatMode !== "conversation" && chatMode !== "game"
                  ? (parsePresetParameters(preset.parameters).reasoningEffort ?? null)
                  : DEFAULT_GENERATION_PARAMS.reasoningEffort,
            })
          : undefined;
        // The room a reply has for text from other chats and package events. Without a connection it is unknown.
        const promptWindow = connection
          ? resolvePromptWindow({
              connection,
              chatMode,
              chatParameters: chatMeta.chatParameters,
              maxTokens: 4096,
            })
          : {};
        // Peek drops trailing replies, so providers preview a regenerate of the first one dropped.
        const firstDroppedReplyId: unknown = trailingReplies[0]?.id ?? filteredMessages[mappedMessages.length]?.id;
        const peekRegenerateMessageId = typeof firstDroppedReplyId === "string" ? firstDroppedReplyId : null;
        // A regenerate reads the reply it replaces as having no swipe and the location before it, as generation does.
        const peekLoreSwipeOverride = peekRegenerateMessageId
          ? new Map<string, number>([[peekRegenerateMessageId, -1]])
          : undefined;
        const promptActiveAgentIds = Array.isArray(chatMeta.activeAgentIds)
          ? (chatMeta.activeAgentIds as string[])
          : [];
        const activePromptAgentIds = filterGameInternalAgentIds(chatMode, promptActiveAgentIds);
        const shownTrackers = await loadShownTrackers(db, {
          chatMode: chatMode as ChatMode,
          activeAgentIds: activePromptAgentIds,
        });
        const personaStatBars = configuredPersonaStatBars(personaStats);
        const personaStatEffects = shownPersonaStatEffects({
          // Only a preview that a preset assembles shows the trackers.
          chatEnableAgents:
            chatMeta.enableAgents === true && !!preset && chatMode !== "conversation" && chatMode !== "game",
          ...shownTrackers,
          latestGameState: await readGameSnapshot(),
          personaStatBars,
        });
        const promptMacroContext = await buildPromptMacroContext({
          db,
          worldState: await readGameSnapshot(),
          swipeOverride: peekLoreSwipeOverride,
          model: connection?.model,
          reasoning: promptReasoning,
          // Chat variables win over built-in macros of the same name, as in generation.
          localVariables: chatMacroVariables,
          characterIds: assistantCharacterIds,
          groupCharacterIds: assistantCharacterIds,
          personaName,
          personaDescription,
          personaFields,
          variables: {},
          groupScenarioOverrideText:
            typeof chatMeta.groupScenarioText === "string" && (chatMeta.groupScenarioText as string).trim()
              ? (chatMeta.groupScenarioText as string).trim()
              : null,
          lastInput: [...mappedMessages].reverse().find((message) => message.role === "user")?.content,
          chatId,
          lastGenerationType: "preview",
          idleDuration: promptIdleDuration,
          macroSources: [
            ...sections.map((section) => section.content),
            ...mappedMessages.map((message) => message.content),
            // Author's notes, a chat's own system or Game prompt, and the preset's mode prompts.
            JSON.stringify(chatMeta),
            preset ? JSON.stringify(preset) : "",
            ...personaStatEffects,
          ],
          nameCharacterReferences: !(preset && chatMode !== "conversation" && chatMode !== "game"),
        });
        const resolvePromptMacros = (value: string, lorebookEntryCounts?: Readonly<Record<string, number>>) => {
          setLorebookEntryCounts(promptMacroContext, lorebookEntryCounts);
          return resolveMacros(value, promptMacroContext);
        };
        // Apply regex scripts to prompt context (mirrors generate.routes.ts).
        const regexStore = createRegexScriptsStorage(db);
        applyRegexScriptsToPromptMessages(mappedMessages, await regexStore.list(), {
          resolveMacros: (value, randomSeed) =>
            resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
          targetPromptPresetId: presetId,
        });
        promptMacroContext.lastInput = [...mappedMessages]
          .reverse()
          .find((message) => message.role === "user")?.content;
        const peekLocationProjection = peekRegenerateMessageId
          ? await resolveOwnerSpatialProjection(chatId, { beforeMessageId: peekRegenerateMessageId }, chatMeta)
          : ownerSpatialProjection;
        const lorebookScopeExclusions = resolveLorebookScopeExclusions(chatMode, chatMeta, {
          chatId,
          regenerateMessageId: peekRegenerateMessageId,
          currentLocation: capabilityPromptLocation(peekLocationProjection, chatMode),
        });
        const activeLorebookIds = Array.isArray(chatMeta.activeLorebookIds)
          ? (chatMeta.activeLorebookIds as string[])
          : [];
        // Decision statements (#6569): the preview shows what this turn has already
        // answered and never asks the model; anything unanswered reads as no, and the
        // preview says so.
        const decisionUnanswered = new Set<string>();
        // Statements past the per-turn limit, which generation would not ask either.
        const decisionDropped = new Set<string>();
        const decisionLocalSetting = await appSettings.get(DECISION_SETTINGS_KEYS.localDefault);
        const decisionConnectionId = (await connections.getDefaultForDecision())?.id ?? null;
        // The cache key uses the setting as generation does; the report says whether it can serve.
        const decisionModelId = decisionLocalSetting ?? decisionConnectionId;
        const decisionModelSet = decisionModelUsable(decisionLocalSetting, decisionConnectionId);
        // Every live preview below reports the statements it had no answer for.
        const decisionReport = () =>
          decisionUnanswered.size > 0 || decisionDropped.size > 0
            ? {
                decisions: {
                  unanswered: [...decisionUnanswered].filter((statement) => !decisionDropped.has(statement)),
                  ...(decisionDropped.size > 0 ? { dropped: [...decisionDropped] } : {}),
                  decisionModelSet,
                },
              }
            : {};
        const decisionLimit = parseDecisionPromptQuestionLimit(
          await appSettings.get(DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY),
        );
        let decisionPlanKeys: string[] = [];
        let decisionSlotsUsed = 0;
        // Sticky and cooldown (#6582): the timers as they stand this turn, read and never saved.
        const previewDecisionTimers = readDecisionTimers(chatMeta[DECISION_TIMERS_METADATA_KEY]);
        const previewDecisionTurn = decisionTurnFor(previewDecisionTimers, latestTurnDecisionId(filteredMessages));
        const heldDecisions: HeldDecisions = (kind, key, modifiers) =>
          heldDecision(previewDecisionTimers, previewDecisionTurn, kind, key, modifiers?.every, modifiers?.lasts);
        {
          const texts = collectTurnDecisionTexts({
            // The same sources generation plans from: preset sections only outside
            // Conversation and Game, where the conversation prompt takes their place.
            preset:
              preset && chatMode !== "conversation" && chatMode !== "game"
                ? { sections, groups, choiceBlocks, choices: chatChoices }
                : undefined,
            ctx: promptMacroContext,
            extra: [
              personaDescription,
              resolveRoleplayChatSummary(chatMode, chatMeta),
              chatMeta.groupScenarioText,
              ...(chatMode === "conversation"
                ? [
                    typeof chatMeta.customSystemPrompt === "string" && chatMeta.customSystemPrompt.trim()
                      ? chatMeta.customSystemPrompt
                      : presetStringField(preset as Record<string, unknown> | null, "conversationPrompt"),
                  ]
                : []),
              // Resolved in the same macro pass as the prompt.
              chatMeta.authorNotes,
              ...personaStatEffects,
              ...(chatMode === "game"
                ? gameGmPromptDecisionTexts(
                    chatMeta,
                    presetStringField(preset as Record<string, unknown> | null, "gamePrompt"),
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
            ...(plan.decisions.length > 0
              ? cachedPromptDecisionAnswers(
                  plan,
                  promptDecisionCacheKey(chatId, latestTurnDecisionId(filteredMessages), decisionModelId),
                )
              : {}),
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
          answer: async (plan) =>
            cachedPromptDecisionAnswers(
              plan,
              promptDecisionCacheKey(chatId, latestTurnDecisionId(filteredMessages), decisionModelId),
            ),
          onUnanswered: (statement) => decisionUnanswered.add(statement),
          onDropped: (statement) => decisionDropped.add(statement),
          held: heldDecisions,
        });
        const entryStateOverrides = resolveEntryStateOverrides(
          chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides,
        );
        const entryTimingStates =
          (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) &&
          typeof (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) === "object"
            ? ((chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) as Record<
                string,
                LorebookEntryTimingState
              >)
            : undefined;
        const generationTriggers = Array.from(new Set([chatMode, "chat"]));
        const lorebookTokenBudget = resolveLorebookTokenBudget(chatMeta);
        const forcedLorebookEntryIds =
          peekLocationProjection && peekLocationProjection.ownerMode === chatMode
            ? peekLocationProjection.lorebookEntryIds
            : [];
        // Package context (prompt-context packages such as the Lorebook Manager), placed the way a turn places it.
        // Without it a chat whose books a package claims shows no lore here, since the scans above skip them.
        // Read-only: the request says `preview`, so packages record nothing.
        const withPackageContext = async (
          messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
          /** The lorebook scan this preview ran (null: none), re-run for a package that fails. */
          scan: Parameters<typeof claimedLorebookFallback>[0],
          wrapFormat?: "xml" | "markdown" | "none",
        ) => {
          await injectCapabilityContexts(
            messages,
            {
              chatId,
              chatMeta,
              mode: chatMode,
              targetCharacterIds: assistantCharacterIds,
              personaId,
              wrapFormat,
              regenerateMessageId: peekRegenerateMessageId,
              currentLocation: capabilityPromptLocation(peekLocationProjection, chatMode),
              preview: true,
            },
            db,
            new Map(),
            { claimedLorebooks: claimedLorebookFallback(scan, lorebookScopeExclusions), window: promptWindow },
          );
        };
        if (chatMode === "conversation") {
          const customPrompt =
            typeof chatMeta.customSystemPrompt === "string" && chatMeta.customSystemPrompt.trim()
              ? (chatMeta.customSystemPrompt as string).trim()
              : null;
          const selectedConversationPrompt = presetStringField(
            preset as Record<string, unknown> | null,
            "conversationPrompt",
          );
          const conversationPromptTemplate =
            customPrompt ?? (selectedConversationPrompt || DEFAULT_CONVERSATION_PROMPT);
          const charNameList = promptMacroContext.characters.join(", ") || "Character";
          // As in the live route: Outlets fill after the lorebook scan, and unplaced ones join Lore (#10934).
          const conversationOutlets = deferConversationOutlets(conversationPromptTemplate);
          const wrapFormat = normalizePromptWrapFormat((preset as Record<string, unknown> | null)?.wrapFormat);
          const renderedConversationPrompt = resolveMacros(
            conversationPromptTemplate
              .replace(/\{\{charName\}\}/g, charNameList)
              .replace(/\{\{userName\}\}/g, personaName),
            conversationOutlets.macroContext(promptMacroContext),
            {
              deferConditionalOperand: (operand) =>
                isContextConditionOperand(operand) || isOutletConditionOperand(operand),
            },
          );
          const conversationSystemPrompt = formatConversationInstructionsForWrap(
            renderedConversationPrompt,
            wrapFormat,
          );
          // Tagged as history so a depth entry counts chat messages only, as in generation.
          const historyMessages = mappedMessages.map((message) => ({ ...message, contextKind: "history" as const }));
          // The story this chat belongs to and the time its characters go by, as the reply gets them (#10961).
          const previewContext = await resolveConversationPreviewContext({
            chat,
            chatMeta,
            characterIds: assistantCharacterIds,
            messages: chatMessages,
            promptHistory: mappedMessages,
            personaName,
            chats: storage,
            chars: charStore,
            gameStateStore: createGameStateStorage(db),
            agentsStore: createAgentsStorage(db),
            wrapFormat,
            messageBudget: linkedTextBudget(
              [{ role: "system", content: conversationSystemPrompt }, ...historyMessages],
              promptWindow,
            ),
          });
          const lorebookResult = await processLorebooks(db, mappedMessages, null, {
            chatId,
            characterIds: lorebookCharacterIds,
            personaId,
            activeLorebookIds,
            forcedEntryIds: forcedLorebookEntryIds,
            excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
            excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
            // No lorebook provider here, as before: package context below still runs, read-only.
            wrapFormat,
            swipeOverride: peekLoreSwipeOverride,
            tokenBudget: lorebookTokenBudget,
            entryStateOverrides,
            entryTimingStates,
            generationTriggers,
            previewOnly: true,
            resolveContent: resolvePromptMacros,
            resolveDecisions: lorebookDecisions,
          });
          const promptMessages: Parameters<typeof toPeekPromptMessages>[0] = [
            { role: "system" as const, content: conversationSystemPrompt },
            ...historyMessages,
          ];
          const contextPlaced = placeConversationPreviewContext(promptMessages, {
            template: conversationPromptTemplate,
            rendered: renderedConversationPrompt,
            contextBlock: previewContext.contextBlock,
          });
          conversationOutlets.settleVariables(promptMacroContext, lorebookResult.outlets);
          decodeDeferredRelocationConditionals(
            promptMessages,
            { context: previewContext.contextBlock },
            conversationOutlets.scannedContext(promptMacroContext, lorebookResult.outlets),
          );
          let messages = fillConversationOutletMessages(promptMessages, conversationOutlets, lorebookResult.outlets);
          const loreContent = [
            lorebookResult.worldInfoBefore,
            lorebookResult.worldInfoAfter,
            conversationOutlets.unplaced(lorebookResult.outlets),
          ]
            .filter(Boolean)
            .join("\n");
          if (loreContent) {
            const firstHistoryIndex = messages.findIndex(
              (message) => message.role === "user" || message.role === "assistant",
            );
            messages.splice(firstHistoryIndex >= 0 ? firstHistoryIndex : messages.length, 0, {
              role: "system",
              content: wrapContent(loreContent, "Lore", wrapFormat),
            });
          }
          if (lorebookResult.depthEntries.length > 0) {
            messages = injectAtDepth(messages, lorebookResult.depthEntries);
          }
          await withPackageContext(messages, lorebookResult, wrapFormat);
          // What its characters did in other chats (#10961). A hosted room's replies get none, so neither does this.
          const characterNames = new Map<string, string>();
          for (const id of assistantCharacterIds) {
            const row = await charStore.getById(id);
            const name = row ? readCharacterNameFromRow(row) : "";
            if (name) characterNames.set(id, name);
          }
          const lastUserText = [...mappedMessages].reverse().find((message) => message.role === "user")?.content;
          // A regenerate gets no awareness, as in the live route.
          const awarenessBlock =
            chatMeta.crossChatAwareness !== false && !peekRegenerateMessageId && !hostsLiveRoom(chatMeta)
              ? await buildAwarenessBlock(
                  db,
                  chatId,
                  assistantCharacterIds,
                  characterNames,
                  personaName,
                  typeof lastUserText === "string" ? lastUserText : "",
                  linkedTextBudget(
                    [
                      {
                        role: "system",
                        content: `${conversationSystemPrompt}${previewContext.connectedChatBlock ?? ""}`,
                      },
                      ...historyMessages,
                    ],
                    promptWindow,
                  ),
                  resolveConversationTimeZone(chatMeta),
                  wrapFormat,
                )
              : null;
          if (awarenessBlock) {
            const firstTurn = messages.findIndex((message) => message.role === "user" || message.role === "assistant");
            messages.splice(firstTurn >= 0 ? firstTurn : messages.length, 0, {
              role: "system",
              content: awarenessBlock,
            });
          }
          const { connectedChatBlock, contextBlock, storyCommands } = previewContext;
          if (connectedChatBlock) messages.push({ role: "user", content: connectedChatBlock });
          if (!contextPlaced) messages.push({ role: "user", content: contextBlock });
          if (storyCommands) messages.push({ role: "user", content: storyCommands });
          return {
            messages: toPeekPromptMessages(messages),
            chatMode,
            parameters: null,
            source: "live_preview",
            exact: false,
            generationInfo: null,
            ...decisionReport(),
            agentNote: livePreviewNote,
          };
        }
        if (chatMode === "game") {
          const setupConfig =
            chatMeta.gameSetupConfig &&
            typeof chatMeta.gameSetupConfig === "object" &&
            !Array.isArray(chatMeta.gameSetupConfig)
              ? (chatMeta.gameSetupConfig as Record<string, unknown>)
              : null;
          const customPrompt = resolveGameGmPromptTemplate(chatMeta, setupConfig);
          const selectedGamePrompt = presetStringField(preset as Record<string, unknown> | null, "gamePrompt");
          const gamePromptTemplate = customPrompt ?? (selectedGamePrompt || DEFAULT_GAME_SYSTEM_PROMPT);
          const renderedGamePrompt = resolveMacros(gamePromptTemplate, promptMacroContext);
          let messages: Parameters<typeof toPeekPromptMessages>[0] = [
            {
              role: "system" as const,
              content: renderedGamePrompt,
            },
            ...mappedMessages,
          ];
          const latestGameState = projectGameSnapshotLocation(await readGameSnapshot(), ownerSpatialProjection);
          const lorebookResult = await processLorebooks(
            db,
            mappedMessages,
            latestGameState
              ? (parseGameStateRow(latestGameState as Record<string, unknown>) as unknown as Record<string, unknown>)
              : null,
            {
              chatId,
              characterIds: lorebookCharacterIds,
              personaId,
              activeLorebookIds,
              forcedEntryIds: forcedLorebookEntryIds,
              excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
              excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
              capabilityProvider: lorebookScopeExclusions.capabilityProvider,
              wrapFormat: normalizePromptWrapFormat((preset as Record<string, unknown> | null)?.wrapFormat),
              swipeOverride: peekLoreSwipeOverride,
              tokenBudget: lorebookTokenBudget,
              entryStateOverrides,
              entryTimingStates,
              generationTriggers,
              previewOnly: true,
              resolveContent: resolvePromptMacros,
              resolveDecisions: lorebookDecisions,
            },
          );
          const loreContent = [lorebookResult.worldInfoBefore, lorebookResult.worldInfoAfter]
            .filter(Boolean)
            .join("\n");
          if (loreContent) {
            messages[0]!.content += `\n\n<lore>\n${loreContent}\n</lore>`;
          }
          if (lorebookResult.depthEntries.length > 0) {
            messages = injectAtDepth(messages, lorebookResult.depthEntries);
          }
          await withPackageContext(
            messages,
            lorebookResult,
            normalizePromptWrapFormat((preset as Record<string, unknown> | null)?.wrapFormat),
          );
          return {
            messages: toPeekPromptMessages(injectOwnerSpatialPrompt(messages, ownerSpatialProjection)),
            chatMode,
            parameters: null,
            source: "live_preview",
            exact: false,
            generationInfo: null,
            ...decisionReport(),
            agentNote: livePreviewNote,
          };
        }
        const activeChatSummary = resolveRoleplayChatSummary(chatMode, chatMeta);
        const includeSummaryHeaders = resolveEffectiveChatSummaryIncludeHeaders(
          chatMeta,
          await appSettings.get(CHAT_SUMMARY_PROMPT_SETTINGS_KEY),
        );
        // Private notes (#10960) need a layout of their own, headers or not.
        const activeChatSummaryLayout =
          chatMode === "roleplay" && !normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled
            ? buildChatSummaryPromptLayout(normalizeChatSummaryEntries(chatMeta.summaryEntries), {
                includeHeaders: includeSummaryHeaders && !!activeChatSummary,
                characterNames: await resolveCharacterNameMap(allCharacterIds, (id) =>
                  createCharactersStorage(db).getById(id, chat.id),
                ),
                historyContext: buildRoleplaySummaryHistoryContext({
                  allMessages: chatMessages,
                  visibleMessages: mappedMessages.flatMap((message) =>
                    message.id ? [{ id: message.id, role: message.role }] : [],
                  ),
                  chatMetadata: chatMeta,
                }),
              })
            : null;
        // Like a reply: the present message range goes in the context block before the newest message.
        const presentRange = activeChatSummaryLayout?.presentRange ?? null;
        // The lines where hidden messages are missing, as in a reply.
        const historyGapSource =
          chatMode === "roleplay" &&
          includeSummaryHeaders &&
          !normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled
            ? { allMessages: chatMessages, summaryEntries: chatMeta.summaryEntries }
            : null;
        const activeChatSummaryReaders =
          activeChatSummary || activeChatSummaryLayout
            ? mergedChatSummaryReaders({
                characterIds: assistantCharacterIds,
                individual: normalizeGroupChatMode(chatMeta.groupChatMode) === "individual",
                impersonate: false,
                narratorCharacterId: normalizeAdvancedMemorySettings(chatMeta.advancedMemory).narratorCharacterId,
                ...(await resolveCharacterMacroData(db, assistantCharacterIds, chat.id)),
              })
            : undefined;
        if (!preset && chatMode === "roleplay") {
          const lorebookResult = await processLorebooks(db, mappedMessages, null, {
            chatId,
            characterIds: lorebookCharacterIds,
            personaId,
            activeLorebookIds,
            forcedEntryIds: forcedLorebookEntryIds,
            excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
            excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
            capabilityProvider: lorebookScopeExclusions.capabilityProvider,
            wrapFormat: normalizePromptWrapFormat((preset as Record<string, unknown> | null)?.wrapFormat),
            swipeOverride: peekLoreSwipeOverride,
            tokenBudget: lorebookTokenBudget,
            entryStateOverrides,
            entryTimingStates,
            generationTriggers,
            previewOnly: true,
            resolveContent: resolvePromptMacros,
            resolveDecisions: lorebookDecisions,
          });
          let messages: Parameters<typeof toPeekPromptMessages>[0] = mappedMessages.map((message) => ({
            ...message,
            contextKind: "history" as const,
          }));
          // The character cards and persona a send adds when no preset places them, with the send's own helper.
          injectIdentityFallbackMessages({
            messages: messages as GenerationPromptMessage[],
            charInfo: await loadCharacterPromptInfo({
              chars: charStore,
              characterIds: assistantCharacterIds,
              chatMode,
              chatId,
            }),
            promptTargetCharacterId: null,
            promptMacroContext,
            wrapFormat: "xml",
            personaName,
            personaDescription,
            personaFields,
            persona: identity,
            resolvePromptMacros: (value) => resolvePromptMacros(value),
          });
          const loreContent = [lorebookResult.worldInfoBefore, lorebookResult.worldInfoAfter]
            .filter(Boolean)
            .join("\n");
          if (loreContent) {
            const loreBlock = `<lore>\n${loreContent}\n</lore>`;
            const firstHistoryIndex = messages.findIndex(
              (message) => message.role === "user" || message.role === "assistant",
            );
            messages.splice(firstHistoryIndex >= 0 ? firstHistoryIndex : messages.length, 0, {
              role: "system",
              content: loreBlock,
            });
          }
          if (lorebookResult.depthEntries.length > 0) {
            messages = injectAtDepth(messages, lorebookResult.depthEntries);
          }
          // Preset-less generation appends the summary to the system block; the preview shows it the same way.
          messages = appendFallbackChatSummaryToSystemPrompt(
            messages,
            activeChatSummary,
            normalizePromptWrapFormat(null),
            promptMacroContext,
            undefined,
            activeChatSummaryReaders,
            activeChatSummaryLayout,
          );
          insertPeekContextBlock(
            messages,
            buildCommittedTrackerContextBlock({
              chatEnableAgents: false,
              activeAgentIds: [],
              latestGameState: null,
              chatMetadata: chatMeta,
              wrapFormat: normalizePromptWrapFormat(null),
              presentRange,
            }),
          );
          await withPackageContext(messages, lorebookResult);
          messages = withHistoryGapMarkers(messages, historyGapSource);
          return {
            messages: toPeekPromptMessages(injectOwnerSpatialPrompt(messages, ownerSpatialProjection)),
            chatMode,
            parameters: null,
            source: "live_preview",
            exact: false,
            generationInfo: null,
            ...decisionReport(),
            agentNote: livePreviewNote,
          };
        }
        if (!preset) throw new Error(`Prompt preset ${presetId ?? "(none)"} is unavailable`);
        const { personaPoolsLive, liveCharacterPoolKeys } = await resolveLivePromptPools({
          agentsEnabled: chatMeta.enableAgents === true,
          ...shownTrackers,
          characterFieldsOff: await loadCharacterTrackerFieldsOff(createAgentsStorage(db)),
          readSnapshot: readGameSnapshot,
        });
        // #9425: an Individual Roleplay group chat sends each responder the others' Public Faces. This preview
        // holds every card, so it shows every active character's face where the next reply would get them. It
        // counts active characters: a lone active one has nobody else to see, so no reply gets the block.
        const sendOtherPublicFaces =
          chatMode === "roleplay" &&
          assistantCharacterIds.length > 1 &&
          normalizeGroupChatMode(chatMeta.groupChatMode) === "individual" &&
          chatMeta.groupPublicFacesEnabled === true;

        // The assembler joins same-role neighbours and drops their ids. That waits until the lines for hidden messages
        // are in, as it does for a reply: the preset can leave out more messages, so only its result shows every gap.
        const assembled = await assemblePrompt({
          db,
          deferMessagePostProcessing: historyGapSource !== null,
          worldState: promptMacroContext.worldState,
          model: connection?.model,
          reasoning: promptReasoning,
          localVariables: chatMacroVariables,
          preset: preset as any,
          sections: sections as any,
          groups: groups as any,
          choiceBlocks: choiceBlocks as any,
          chatChoices,
          chatId,
          characterIds: assistantCharacterIds,
          lorebookCharacterIds,
          decisions: promptMacroContext.decisions,
          lorebookDecisions,
          sharedReferenceSources: personaStatEffects,
          groupCharacterIds: assistantCharacterIds,
          personaId,
          personaName,
          personaDescription,
          personaFields,
          sendPersonaPublicFace: sendsPersonaPublicFace(chatMode, chatMeta, { impersonate: false }),
          sendOtherPublicFaces,
          otherPublicFacesDefaultSlot: true,
          personaStats,
          personaPoolsLive,
          liveCharacterPoolKeys,
          chatMessages: mappedMessages,
          historyDropStep: chatHistoryDropStep(chatMeta, chatMode),
          chatSummary: activeChatSummary,
          // Read the summary as the next merged reply will, so the preview matches it (#7252).
          chatSummaryReaders: activeChatSummaryReaders,
          chatSummaryLayout: activeChatSummaryLayout,
          enableAgents: chatMeta.enableAgents === true,
          activeAgentIds: activePromptAgentIds,
          activeLorebookIds: Array.isArray(chatMeta.activeLorebookIds) ? (chatMeta.activeLorebookIds as string[]) : [],
          forcedLorebookEntryIds,
          excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
          excludedLorebookSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
          capabilityLorebookContext: lorebookScopeExclusions.capabilityProvider,
          swipeOverride: peekLoreSwipeOverride,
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
          generationTriggers,
          previewOnly: true,
          groupScenarioOverrideText:
            typeof chatMeta.groupScenarioText === "string" && (chatMeta.groupScenarioText as string).trim()
              ? (chatMeta.groupScenarioText as string).trim()
              : null,
          lastGenerationType: "preview",
          idleDuration: promptIdleDuration,
        });
        if (historyGapSource) {
          assembled.messages = postProcessMessages(
            withHistoryGapMarkers(assembled.messages, historyGapSource),
            assembled.parameters,
            false,
            { keepHistoryCacheBoundary: keepsHistoryCacheBoundary(connection, null) },
          ) as typeof assembled.messages;
        }

        // Strip <speaker> tags from chat history to save tokens (game already returned above, so this is Roleplay)
        const isGroupChat = assistantCharacterIds.length > 1;
        if (isGroupChat && chatMode !== "conversation") {
          stripSpeakerTagsExceptLastAssistant(assembled.messages);
        }

        // Inject group chat speaker tag instructions
        const groupChatMode = normalizeGroupChatMode(chatMeta.groupChatMode);
        const groupSpeakerColors = chatMeta.groupSpeakerColors === true || (chatMode === "conversation" && isGroupChat);

        if (isGroupChat && groupChatMode === "merged" && groupSpeakerColors && chatMode !== "conversation") {
          const charNames: string[] = [];
          for (const cid of assistantCharacterIds) {
            const charRow = await charStore.getById(cid);
            if (charRow) {
              const charData = JSON.parse(charRow.data as string);
              charNames.push(charData.name ?? "Unknown");
            }
          }
          const speakerInstruction = groupSpeakerInstruction(charNames);
          const wrapFmt = (preset as any).wrapFormat || "xml";
          const instructionBlock =
            wrapFmt === "markdown" ? `\n## Group Chat\n${speakerInstruction}` : speakerInstruction;

          // Keep prompt preview placement identical to live generation.
          injectIntoOutputFormatOrLastUser(assembled.messages, instructionBlock, { indent: true });
        }

        // Fallback: inject character & persona info if the preset didn't include them
        const wrapFormat = ((preset as any).wrapFormat as "xml" | "markdown" | "none") || "xml";
        const allContent = assembled.messages.map((m) => m.content).join("\n");

        // Character info fallback
        for (const cid of assistantCharacterIds) {
          const charRow = await charStore.getById(cid, chat.id);
          if (!charRow) continue;
          const charData = JSON.parse(charRow.data as string);
          const charName = charData.name ?? "Unknown";
          const charDesc = cardPromptText(charData.description);
          const xmlTag = nameToXmlTag(charName);
          const hasCharInfo =
            (charDesc && allContent.includes(charDesc.split("\n")[0]!.trim().slice(0, 80))) ||
            allContent.includes(`<${xmlTag}>`) ||
            allContent.includes(`<${charName}>`) ||
            new RegExp(`^#{1,6} ${charName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "m").test(allContent);
          if (!hasCharInfo && charDesc) {
            const hasGroupOverride =
              typeof chatMeta.groupScenarioText === "string" && (chatMeta.groupScenarioText as string).trim();
            const characterMacroContext = {
              ...promptMacroContext,
              char: charName,
              characterFields: {
                description: charDesc,
                personality: cardPromptText(charData.personality),
                scenario: cardPromptText(charData.scenario),
                backstory: cardPromptText(charData.extensions?.backstory),
                appearance: cardPromptText(charData.extensions?.appearance),
                publicFace: cardPromptText(charData.extensions?.publicFace),
                example: cardPromptText(charData.mes_example),
                systemPrompt: cardPromptText(charData.system_prompt),
                outfit: activeWardrobeOutfitText(charData),
              },
            };
            const resolveCharacterMacros = (value: string) => resolveMacros(value, characterMacroContext);
            const parts: string[] = [];
            if (charDesc) parts.push(wrapContent(resolveCharacterMacros(charDesc), "description", wrapFormat, 2));
            if (characterMacroContext.characterFields.personality)
              parts.push(
                wrapContent(
                  resolveCharacterMacros(characterMacroContext.characterFields.personality),
                  "personality",
                  wrapFormat,
                  2,
                ),
              );
            if (characterMacroContext.characterFields.backstory)
              parts.push(
                wrapContent(
                  resolveCharacterMacros(characterMacroContext.characterFields.backstory),
                  "backstory",
                  wrapFormat,
                  2,
                ),
              );
            if (characterMacroContext.characterFields.appearance)
              parts.push(
                wrapContent(
                  resolveCharacterMacros(characterMacroContext.characterFields.appearance),
                  "appearance",
                  wrapFormat,
                  2,
                ),
              );
            if (characterMacroContext.characterFields.scenario && !hasGroupOverride)
              parts.push(
                wrapContent(
                  resolveCharacterMacros(characterMacroContext.characterFields.scenario),
                  "scenario",
                  wrapFormat,
                  2,
                ),
              );
            if (characterMacroContext.characterFields.systemPrompt)
              parts.push(
                wrapContent(
                  resolveCharacterMacros(characterMacroContext.characterFields.systemPrompt),
                  "system_prompt",
                  wrapFormat,
                  2,
                ),
              );
            if (characterMacroContext.characterFields.example)
              parts.push(
                wrapContent(
                  resolveCharacterMacros(characterMacroContext.characterFields.example),
                  "example_dialogue",
                  wrapFormat,
                  2,
                ),
              );
            if (parts.length > 0) {
              const block = wrapContent(parts.join("\n"), charName, wrapFormat, 1);
              const firstSysIdx = assembled.messages.findIndex((m) => m.role === "system");
              const insertAt = firstSysIdx >= 0 ? firstSysIdx + 1 : 0;
              assembled.messages.splice(insertAt, 0, { role: "system", content: block });
            }
          }
        }

        // Persona info fallback
        const hasPersonaFallbackData =
          !!personaDescription ||
          Object.values(personaFields).some(Boolean) ||
          personaStats?.rpgStats?.enabled === true;
        if (hasPersonaFallbackData) {
          const personaXmlTag = nameToXmlTag(personaName);
          const hasCompletePersonaWrapper =
            allContent.includes(`<${personaXmlTag}>`) && allContent.includes(`</${personaXmlTag}>`);
          if (!hasCompletePersonaWrapper) {
            const fieldParts: string[] = [];
            // Skip any field the preset already emitted so a partially
            // covered persona is not injected twice. [PR #5583]
            const alreadyInPrompt = (text: string) =>
              !!text.trim() && allContent.includes(text.split("\n")[0]!.trim().slice(0, 80));
            const personaPublicFace = sendsPersonaPublicFace(chatMode, chatMeta, { impersonate: false })
              ? resolveMacros(personaFields.publicFace ?? "", {
                  ...promptMacroContext,
                  variables: assembled.macroVariables,
                  agentData: assembled.macroAgentData,
                }).trim()
              : "";
            if (personaPublicFace) {
              // The Persona marker sends the escaped face; a preset section using {{personaPublicFace}} sends it as written.
              const alreadySent =
                contentIncludesWholeText(allContent, sanitizePromptLeaf(personaPublicFace, wrapFormat)) ||
                contentIncludesWholeText(allContent, personaPublicFace);
              if (!alreadySent) fieldParts.push(wrapContent(personaPublicFace, "public_face", wrapFormat, 2));
            } else {
              if (personaDescription && !alreadyInPrompt(personaDescription))
                fieldParts.push(wrapContent(resolvePromptMacros(personaDescription), "description", wrapFormat, 2));
              if (personaFields.personality && !alreadyInPrompt(personaFields.personality))
                fieldParts.push(
                  wrapContent(resolvePromptMacros(personaFields.personality), "personality", wrapFormat, 2),
                );
              if (personaFields.backstory && !alreadyInPrompt(personaFields.backstory))
                fieldParts.push(wrapContent(resolvePromptMacros(personaFields.backstory), "backstory", wrapFormat, 2));
              if (personaFields.appearance && !alreadyInPrompt(personaFields.appearance))
                fieldParts.push(
                  wrapContent(resolvePromptMacros(personaFields.appearance), "appearance", wrapFormat, 2),
                );
              // Use actual resolved leaves, not raw preset references: disabled or
              // unselected branches must still receive the fallback.
              // ponytail: whitespace/case matching covers wrappers and case macros;
              // other content transforms would need emitted-field provenance.
              const normalizedContent = allContent
                .split("\n")
                .map((line) => line.trim())
                .join("\n")
                .normalize("NFC")
                .toLowerCase()
                .toUpperCase()
                .normalize("NFC");
              const exampleAlreadyInPrompt = (example: string) => {
                const normalizedExample = example
                  .split("\n")
                  .map((line) => line.trim())
                  .join("\n")
                  .trim()
                  .normalize("NFC")
                  .toLowerCase()
                  .toUpperCase()
                  .normalize("NFC");
                return !!normalizedExample && normalizedContent.includes(normalizedExample);
              };
              const hasEmittedPersonaExample = assembled.resolvedPersonaExamples.some(exampleAlreadyInPrompt);
              if (!hasEmittedPersonaExample) {
                const resolvedPersonaExample = resolveMacros(personaFields.example ?? "", {
                  ...promptMacroContext,
                  variables: assembled.macroVariables,
                  agentData: assembled.macroAgentData,
                });
                if (resolvedPersonaExample && !exampleAlreadyInPrompt(resolvedPersonaExample))
                  fieldParts.push(wrapContent(resolvedPersonaExample, "example_dialogue", wrapFormat, 2));
              }
              if (personaFields.scenario && !alreadyInPrompt(personaFields.scenario))
                fieldParts.push(wrapContent(resolvePromptMacros(personaFields.scenario), "scenario", wrapFormat, 2));
            }
            if (personaStats?.rpgStats?.enabled) {
              fieldParts.push(
                wrapContent(
                  formatRpgStatsForPrompt(personaStats.rpgStats as RPGStatsConfig, { pools: !personaPoolsLive }),
                  "rpg_attributes",
                  wrapFormat,
                  2,
                ),
              );
            }
            if (fieldParts.length > 0) {
              const block = wrapContent(fieldParts.join("\n"), personaName, wrapFormat, 1);
              const firstUserIdx = assembled.messages.findIndex((m) => m.role === "user" || m.role === "assistant");
              const insertAt = firstUserIdx >= 0 ? firstUserIdx : assembled.messages.length;
              assembled.messages.splice(insertAt, 0, { role: "system", content: block });
            }
          }
        }

        // Texts added after assembly resolve with the preset's values, as in a real reply.
        const assembledMacroContext = {
          ...promptMacroContext,
          ...assembled.referenceMacros,
          variables: assembled.macroVariables,
          agentData: { ...promptMacroContext.agentData, ...assembled.macroAgentData },
        };
        // #10253: where the preset's Others' Public Faces marker puts them, or after the first system message.
        // No responder is picked, so no face is left out; each real turn leaves out the responder's own.
        let othersPublicFacesNote: string | undefined;
        if (sendOtherPublicFaces) {
          const { profilesById } = await resolveCharacterMacroData(db, allCharacterIds, chat.id);
          const block = buildOtherPublicFacesBlock({
            profilesById,
            activeCharacterIds: assistantCharacterIds,
            targetCharacterId: "",
            promptMacroContext: assembledMacroContext,
            wrapFormat,
          });
          placeOtherPublicFacesBlock(assembled.messages, block);
          if (block) {
            othersPublicFacesNote = OTHERS_PUBLIC_FACES_PEEK_NOTE;
          }
        }

        // Tracker context fallback: mirror the read-only snapshot injection from /api/generate
        const activeAgentIds = Array.isArray(chatMeta.activeAgentIds) ? (chatMeta.activeAgentIds as string[]) : [];
        const chatEnableAgents = shouldEnableAgentsForGeneration({
          chatEnableAgents: chatMeta.enableAgents === true,
          impersonate: false,
          impersonateBlockAgents: false,
        });
        if ((chatEnableAgents && activeAgentIds.length > 0) || presentRange) {
          const [gameSnapshot, beholderRun, characterFieldsOff] = await Promise.all([
            readGameSnapshot(),
            activeAgentIds.includes("beholder")
              ? createAgentsStorage(db).getLastSuccessfulRunByType("beholder", chatId)
              : Promise.resolve(null),
            loadCharacterTrackerFieldsOff(createAgentsStorage(db)),
          ]);
          const snap = projectGameSnapshotLocation(gameSnapshot, ownerSpatialProjection);
          const contextBlock = formatPeekTrackerContextBlock({
            wrapFormat,
            snap,
            beholderState: normalizeBeholderState(beholderRun?.resultData),
            chatMeta,
            chatEnableAgents,
            activeAgentIds: [...activeAgentIds, ...shownTrackers.customAgentTrackers],
            characterFieldsOff,
            personaFieldSettings: shownTrackers.personaFieldSettings,
            personaStatBars,
            readPersonaStatEffect: personaStatEffectReader((effect) => resolveMacros(effect, assembledMacroContext)),
            presentRange,
          });
          insertPeekContextBlock(assembled.messages, contextBlock);
        }

        await withPackageContext(assembled.messages, assembled.lorebookScanResult, wrapFormat);
        return {
          messages: toPeekPromptMessages(injectOwnerSpatialPrompt(assembled.messages, ownerSpatialProjection)),
          chatMode,
          parameters: assembled.parameters,
          source: "live_preview",
          exact: false,
          generationInfo: null,
          ...decisionReport(),
          agentNote: [livePreviewNote, othersPublicFacesNote].filter(Boolean).join(" ") || undefined,
        };
      }
    } catch (e) {
      logger.error(e, "[peek-prompt] Assembler failed, falling through to cached/raw messages");
    }
  }

  // Last resort: return raw chat messages
  const mappedMessages = chatMessages.map((m: any) => ({
    id: typeof m.id === "string" ? m.id : null,
    role: m.role === "narrator" ? "system" : m.role,
    content: m.content as string,
    characterId: typeof m.characterId === "string" && m.characterId ? m.characterId : null,
  }));
  while (mappedMessages.length > 0 && mappedMessages[mappedMessages.length - 1]!.role === "assistant") {
    mappedMessages.pop();
  }

  return {
    messages: injectOwnerSpatialPrompt(mappedMessages, ownerSpatialProjection),
    chatMode,
    parameters: null,
    source: "raw_messages",
    exact: false,
    generationInfo: null,
    agentNote: "Prompt assembly was unavailable, so only visible raw chat messages are shown.",
  };
}
