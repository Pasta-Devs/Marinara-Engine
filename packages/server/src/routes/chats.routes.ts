import { readPeekPromptParts, type PeekPromptPart } from "../services/prompt/peek-injected-parts.js";
import type { FastifyInstance, FastifyReply } from "fastify";
import { z } from "zod";
import {
  activeWardrobeOutfitText,
  getRoleplayStoryInfluence,
  parseLorebookWriterOrder,
  partialInput,
  personaStatBarSchema,
} from "@marinara-engine/shared";
import {
  cleanupDeletedMessagesInfluences,
  cleanupDeletedSwipePendingInfluences,
  clearPendingInfluencesForChat,
  collectMessagesSentInfluenceTargets,
  deleteInfluenceForChat,
} from "../services/conversation/influence-lifecycle.js";
import { parseJsonRecord } from "../utils/large-json.js";
import { chatResourceRequestOptions } from "./chat-request-validation.js";
import { debugJson, logger, logDebugOverride } from "../lib/logger.js";
import { isDebugAgentsEnabled } from "../config/runtime-config.js";
import { sleep } from "../utils/sleep.js";
import { prepareJsonResponse } from "../middleware/compress-json.js";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { getMariDbService } from "../services/mari-db/mari-db.service.js";
import {
  isEncryptedStoredSecret,
  maskChatMetadataSecrets,
  maskChatRowSecrets,
  resolveChatMetadataSecretPlaceholders,
} from "../utils/stored-secrets.js";
import { deletePendingForChat } from "../services/professor-mari/workspace-pending-store.js";
import { cardPromptText, sendsPersonaPublicFace } from "../services/prompt/card-text.js";
import {
  DECISION_PROMPT_QUESTION_LIMIT_SETTINGS_KEY,
  parseDecisionPromptQuestionLimit,
  PROFESSOR_MARI_ID,
  CHAT_VARIABLE_STORED_NAME_RE,
  MAX_CHAT_VARIABLES,
  MAX_CHAT_VARIABLE_VALUE_LENGTH,
  validateChatVariableName,
  createChatSchema,
  createMessageSchema,
  appendChatSummaryEntryToMetadata,
  CHAT_SUMMARY_PROMPT_SETTINGS_KEY,
  CHAT_SUMMARY_PRIVATE_NOTES_MAX,
  clampChatSummaryPreviousCount,
  combineChatSummaryEntryHistory,
  compileChatSummaryEntries,
  normalizeChatSummaryPrivateNotes,
  createChatSummaryEntry,
  DEFAULT_CONVERSATION_PROMPT,
  DEFAULT_GAME_SYSTEM_PROMPT,
  estimateChatSummaryTokens,
  getChatSummaryMessageIdsToUnhideAfterDelete,
  chatSummaryEntriesWithin,
  markAutonomousUnreadSchema,
  reassignMessagePersonaSchema,
  nameToXmlTag,
  normalizeChatSummaryEntries,
  normalizeSummaryReadBehind,
  normalizeChatSummaryTimeframe,
  normalizeAdvancedMemorySettings,
  resolveEffectiveChatSummaryIncludeHeaders,
  resolveEffectiveChatSummaryPrivateNotes,
  resolveChatSummaryPrivateNotesPrompt,
  normalizeChatSummaryContextSources,
  resolveEffectiveChatSummaryContextSources,
  resolveEffectiveChatSummaryPreviousCount,
  type AdvancedMemoryReceipt,
  resolveMacros,
  summariesPatchSchema,
  coerceGameStateTextValue,
  normalizeWorldCustomFields,
  normalizeTrackerFieldLocks,
  normalizeInventoryTrackerPlayerStats,
  normalizeTrackerHiddenFields,
  HOME_FEED_SPRITE_EXPRESSION_MAX_LENGTH,
  parseTrackerFieldLocks,
  parseTrackerHiddenFields,
  characterTrackerCustomFieldDefaultsToRecord,
  normalizeTextForMatch,
  formatRpgStatsForPrompt,
  normalizeRpgStatPools,
  characterDataSchema,
  chatPlayerCardId,
  chatPlayerFields,
  withoutUnreadableOnboarding,
  readCardOnboarding,
  seedCardVariables,
  cardVariableNamesToDrop,
  readGameInventoryTurn,
  rulesetLiveStatesSchema,
  applyContextMessageLimitWithPins,
  steppedLimitFloor,
  isMessagePinnedToContext,
  normalizeMessageMarkPatch,
  normalizeGroupChatMode,
  normalizeIllustratorRunInterval,
  readMessagePrivateNote,
  stripPrivateMessageNote,
  MESSAGE_MARK_EXTRA_KEYS,
  MAX_PINNED_CONTEXT_MESSAGES,
  semanticSummaryRetrievalSettingsSchema,
  agentLorebookAttachmentPatchesSchema,
  mergeAgentLorebookAttachments,
  DEFAULT_GENERATION_PARAMS,
  CHAT_MODEL_OVERRIDE_KEY,
  CHAT_RECENT_MODELS_KEY,
  CHAT_RECENT_MODELS_LIMIT,
  CHAT_FOLLOWS_MAIN_KEY,
  CHAT_MODEL_DELETED_KEY,
  LOCAL_SIDECAR_CONNECTION_ID,
  chatModelChoiceSchema,
  chatModelPickSchema,
  isChatProvider,
  type ChatModelChoice,
  isStockMarinaraUniversalPreset,
  omitChatMetadataLocalDestinations,
  rulesetAllowsCombatStyle,
  rulesetCombatStyles,
  undoChatVariableChanges,
} from "@marinara-engine/shared";
import type {
  Chat,
  CharacterData,
  CharacterOnboarding,
  ChatMemoryChunk,
  ChatMemoryRecallExportChunk,
  ChatMemoryRecallExportPayload,
  ChatMemoryRecallImportResult,
  ChatSummaryEntry,
  GameToolPlanningInfo,
  ExportEnvelope,
  GameNpc,
  Lorebook,
  LorebookEntry,
  LorebookEntryTimingState,
  PresentCharacter,
  RPGStatsConfig,
  RulesetLiveStates,
  WorldCustomField,
  HomeFeedSnapshot,
  CharacterTrackerField,
} from "@marinara-engine/shared";
import {
  createChatsStorage,
  exclusiveMemoryRecallPatch,
  InvalidMessageCursorError,
  RoleplayInterruptionConflictError,
  readRoleplayInterruption,
  parseMessageCursor,
  metadataTextWithSummaryEntries,
  withChatMetadataPatchQueue,
  withChatSwipeSelectionQueue,
} from "../services/storage/chats.storage.js";
import { createGameWorldSnapshotsStorage } from "../services/storage/game-world-snapshots.storage.js";
import { createMessageTrashStorage, MessageTrashPinnedLimitError } from "../services/storage/message-trash.storage.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { createChatPresetsStorage } from "../services/storage/chat-presets.storage.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import {
  personaPromptFields,
  personaSnapshotFromIdentity,
  resolveChatUserIdentity,
} from "../services/chat-user-identity.js";
import { withAvatarFileLifecycleLock } from "../services/image/avatar-file-lifecycle.js";
import { isFeatureEnabled } from "../services/features/feature-settings.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createConnectionAccountsStorage, pickLimits } from "../services/storage/connection-accounts.storage.js";
import { applyChatModelOverride, readChatModelOverride } from "../services/generation/connection-resolution.js";
import { copyChatImageVersionsForBranch } from "../services/image/chat-image-variants.js";
import { notifyLongTermMemoryChatBranched } from "../services/generation/long-term-memory-runtime.js";
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import { createLorebooksStorage } from "../services/storage/lorebooks.storage.js";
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
} from "../services/decision/prompt-decisions.js";
import {
  DECISION_TIMERS_METADATA_KEY,
  decisionTurnFor,
  heldDecision,
  readDecisionTimers,
} from "../services/decision/decision-timers.js";
import { gameGmPromptDecisionTexts } from "../services/generation/game-gm-prompt-runtime.js";
import { DECISION_SETTINGS_KEYS } from "../services/decision/decision-default.js";
import {
  createGameStateStorage,
  parseStoredRulesetLive,
  parseStoredRulesetClocks,
  type GameStateVisibleAnchor,
} from "../services/storage/game-state.storage.js";
import {
  formatOwnerSpatialBreadcrumb,
  injectOwnerSpatialPrompt,
  projectGameSnapshotLocation,
  resolveOwnerSpatialProjection,
} from "../services/spatial-context/projection.js";
import { createSpatialContextStorage } from "../services/storage/spatial-context.storage.js";
import { restoreBranchHudLists, trimJournalForBranch } from "../services/game/branch-state.js";
import { applyAllSegmentEdits, applyMessageSegmentEdits } from "../services/game/segment-edits.js";
import { loadRulesetRegistry, resolveGameRuleset } from "../services/game/ruleset-registry.service.js";
import { addGamePartyCards, syncGamePartyIds } from "../services/game/game-party-cards.js";
import type { Journal } from "../services/game/journal.service.js";
import { createRegexScriptsStorage } from "../services/storage/regex-scripts.storage.js";
import { filterRelevantLorebooks, processLorebooks } from "../services/lorebook/index.js";
import {
  deferConversationOutlets,
  fillConversationOutletMessages,
  isOutletConditionOperand,
} from "../services/generation/conversation-outlets.js";
import { decodeDeferredRelocationConditionals } from "../services/generation/conversation-context-macros.js";
import { injectAtDepth } from "../services/lorebook/prompt-injector.js";
import {
  resolveChatSummaryConnection,
  resolveChatSummaryTemperatureOptions,
} from "../services/chat-summary/connection-resolution.js";
import { generateMissingConversationSummaries } from "../services/conversation/auto-summary.service.js";
import { clearChatActivity, recordUserReaction } from "../services/conversation/autonomous.service.js";
import { resolveConversationTimeZone } from "../services/conversation/timezone.js";
import { buildAwarenessBlock } from "../services/conversation/awareness.service.js";
import { storyChatIdOf, storyLinkOf } from "../services/conversation/story-link.js";
import { hostsLiveRoom } from "../services/multiplayer/generation-policy.js";
import { resolveConversationConnectedChatContext } from "./generate/conversation-connected-context.js";
import { embedMemoryRecallTexts, insertMemoryChunks, rebuildMemoryChunks } from "../services/memory-recall.js";
import {
  embedSummaryDocuments,
  rememberSummaryDocumentEmbeddings,
  summaryEmbeddingTextHash,
} from "../services/generation/summary-document-embeddings.js";
import {
  isSummaryVectorAutosavePending,
  summaryVectorContext,
  summaryVectorsEligible,
} from "../services/generation/summary-vector-autosave.js";
import {
  loadSummaryEmbeddings,
  pruneSummaryEmbeddings,
  saveSummaryEmbeddings,
} from "../services/storage/summary-embeddings.storage.js";
import { createAdvancedMemoryService } from "../services/advanced-memory.js";
import { copyAdvancedMemoryRecords, remapAdvancedMemoryMetadata } from "../services/advanced-memory-transfer.js";
import { forwardPromptPreview } from "./generate/prompt-preview.js";
import { appendUserMediaNotes } from "./generate/conversation-prompt-formatting.js";
import { normalizePromptAttachments } from "../services/generation/image-captioning-runtime.js";
import { wrapContent } from "../services/prompt/format-engine.js";
import { chatSummaryFingerprintMatches, fingerprintChatSummary } from "../services/prompt/chat-summary-fingerprint.js";
import { newId } from "../utils/id-generator.js";
import { runHtmlArtifactCommand } from "../services/generation/html-artifact.js";
import { readChatBranchGraph } from "../services/chat-branch-graph.js";
import { resolveBranchName } from "../services/chat-branch-name.js";
import {
  isStoryTranscriptMessage,
  renderTranscriptHtml,
  renderTranscriptMarkdown,
  type TranscriptDocumentEntry,
} from "../services/chat-insights/transcript-document.js";
import { readSmallAvatarDataUri } from "../services/chat-insights/transcript-avatars.js";
import { characters, gameStateSnapshots, memoryChunks } from "../db/schema/index.js";
import { and, desc, eq, inArray, isNotNull } from "../db/file-query.js";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { DATA_DIR } from "../utils/data-dir.js";
import { dataPath } from "../platform/data-layout.js";
import { singleChunk, streamExportZip } from "../utils/export-stream.js";
import { normalizeTimestampOverrides } from "../services/import/import-timestamps.js";
import {
  appendNonLeadingSystemMessagesToLastUser,
  capSummarizedHistory,
  claimReclaimedSummaryHiding,
  computeSummaryMessageRange,
  planSummaryEntryHiding,
  releaseSummaryHideOwnership,
  selectSummaryRangeMessages,
  selectRollingSummaryMessages,
  findTrackerContextInsertIndex,
  isManualTrackerCharacterId,
  parseExtra,
  resolveRoleplayChatSummary,
  buildChatSummaryPromptLayout,
  buildRoleplaySummaryHistoryContext,
  resolveRoleplaySummaryTail,
  summaryHidingPatch,
  isMessageHiddenFromAI,
  resolveBaseUrl,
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
} from "./generate/generate-route-utils.js";
import {
  filterGameInternalAgentIds,
  resolveLorebookScopeExclusions,
} from "../services/lorebook/game-lorebook-scope.js";
import { collectCapabilityLorebookClaims } from "../services/capability-packages/capability-lorebook-claims.service.js";
import {
  isMemoryRecallVectorizerAvailable,
  resetMemoryRecallVectorizerCache,
  resolveMemoryRecallEmbeddingSource,
} from "../services/memory-recall-embedding.js";
import { isLocalEmbedderAvailable } from "../services/local-embedder.js";
import { applyRegexScriptsToPromptMessages } from "../services/regex/regex-application.js";
import { npcAvatarSlug, sanitizeGameNpcAvatarUrls } from "../services/game/npc-avatar-utils.js";
import { buildCommittedTrackerContextBlock } from "../services/generation/committed-tracker-context.js";
import {
  capabilityPromptLocation,
  claimedLorebookFallback,
  injectCapabilityContexts,
} from "../services/generation/capability-prompt-runtime.js";
import {
  loadCharacterTrackerFieldsOff,
  loadPersonaStatsFieldSettings,
  resolveLivePromptPools,
} from "../services/agents/agent-tracker-context.js";
import {
  buildOtherPublicFacesBlock,
  contentIncludesWholeText,
  placeOtherPublicFacesBlock,
} from "../services/generation/character-prompt-context.js";
import { sanitizePromptLeaf } from "../services/prompt/prompt-escaping.js";
import { normalizeBeholderState } from "../services/agents/beholder-state.js";
import { parseLorebookWriteApprovalText } from "./generate/agent-write-approval.js";
import { getLorebookNamingScheme, persistLorebookKeeperUpdates } from "./generate/lorebook-keeper-utils.js";
import {
  clampRoleplaySummaryMaxTokens,
  formatRoleplaySummaryChatLog,
  formatSummaryEntryForPrompt,
  normalizeChatSummaryTitle,
  parseChatSummaryResult,
  formatSummaryEntryHeader,
  resolveChatSummaryPrompt,
  resolveChatSummaryCombinePrompt,
  resolveSummaryPromptWithMacros,
  selectCombineSurroundingEntries,
  selectPreviousSummaryEntries,
} from "../services/generation/roleplay-summary-runtime.js";
import { buildRoleplaySummaryPromptContext } from "../services/generation/roleplay-summary-prompt.js";
import {
  PersonaDmError,
  findPersonaDmPartners,
  PERSONA_DM_MAX_LENGTH,
  answersPersonaDmText,
  isPersonaDmPairRow,
  sendPersonaRoleplayDm,
  syncPersonaDmReplyCard,
} from "../services/generation/roleplay-dm-command-runtime.js";
import { parseChatCharacterIdsForDm, readCharacterNameFromRow } from "../services/generation/roleplay-dm-utils.js";
import { formatRoleplaySummaryRequestContent } from "../services/generation/summary-context-sources.js";
import {
  carryPrivateNotes,
  mapPrivateNotesToCharacters,
  privateNotesAsked,
  withPrivateNotesInstruction,
} from "../services/generation/summary-private-notes.js";
import {
  fingerprintSummaryMessages,
  isSummaryEntryStale,
  STALE_SUMMARY_SOURCE_FINGERPRINT,
  summaryEntryTextChanged,
  summaryStalenessTracked,
  isSummarySourceFingerprint,
  summarySourceFingerprint,
  summarySourceTexts,
} from "../services/generation/summary-source-fingerprint.js";
import { resolveLorebookTokenBudget } from "../services/generation/lorebook-generation-runtime.js";
import { resolveGameGmPromptTemplate } from "../services/generation/game-gm-prompt-runtime.js";
import {
  parseScenePackageOrigin,
  parseStoredScenePackageData,
  releaseScenePackageOrigin,
} from "../services/capability-packages/capability-scene-origin.service.js";
import {
  isBackgroundAutonomousCandidate,
  hasRoleplayDmThreadMarkers,
} from "../services/conversation/autonomous-candidates.js";
import { notFound } from "../utils/not-found.js";
import { isRecord } from "../utils/large-json.js";

/** Bar and pool rows a manual tracker edit may store (#10479). Color is required: the HUD always sends one, and
 *  `resolvePersonaStatBars` reads a colorless row as malformed and would fall back to the card. */
const manualPersonaStatRowsSchema = z.array(personaStatBarSchema).nullable();

type TrackerWrapFormat = "xml" | "markdown" | "none";
type EntryStateOverrides = Record<string, { ephemeral?: number | null; enabled?: boolean }>;
const MEMORY_RECALL_IMPORT_BODY_LIMIT_BYTES = 25 * 1024 * 1024;
const MEMORY_RECALL_IMPORT_BATCH_SIZE = 500;
const PROFESSOR_MARI_INTERNAL_CHAT_MARKER = "professor-mari";
const SUMMARY_COMBINE_DEFAULT_CONTEXT_TOKENS = 32_768;
const SUMMARY_COMBINE_MESSAGE_OVERHEAD_TOKENS = 64;
/** How long a swipe delete waits for the agent runs it cancelled to unwind (as generate waits for a stopped run). */
const CANCELLED_AGENT_RUN_WAIT_MS = 10_000;

function createChatSummaryAbortTracker(reply: FastifyReply) {
  const controller = new AbortController();
  let finished = false;
  const cleanup = () => {
    reply.raw.off("finish", onFinish);
    reply.raw.off("close", onClose);
  };
  const onFinish = () => {
    finished = true;
    cleanup();
  };
  const onClose = () => {
    if (!finished && !controller.signal.aborted) {
      controller.abort(new Error("Chat summary cancelled because the client disconnected"));
    }
    cleanup();
  };
  reply.raw.once("finish", onFinish);
  reply.raw.once("close", onClose);
  return controller.signal;
}

function throwIfChatSummaryAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw signal.reason instanceof Error ? signal.reason : new Error("Chat summary cancelled");
  }
}

function presetStringField(preset: Record<string, unknown> | null | undefined, field: string): string {
  const value = preset?.[field];
  return typeof value === "string" ? value.trim() : "";
}

function parseSnapshotJson<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value !== "string") return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function normalizeMessageCharacterIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

function toSafeExportName(name: string, fallback: string) {
  const safe = name
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "")
    .replace(/\s+/g, "-")
    .slice(0, 80);
  return safe || fallback;
}

// Shared by chat create and update: a stored character identity must exist and
// parse as a valid character card. [PR #5583]
async function isValidCharacterIdentity(db: Parameters<typeof createCharactersStorage>[0], characterId: string) {
  const character = await createCharactersStorage(db).getById(characterId);
  if (!character) return false;
  try {
    const rawData = typeof character.data === "string" ? JSON.parse(character.data) : character.data;
    return characterDataSchema.safeParse(withoutUnreadableOnboarding(rawData)).success;
  } catch {
    return false;
  }
}

/**
 * One player write (#10015). `playerCardId` names the player's card from either library and is filed in the
 * field for its library; `personaId` / `personaCharacterId` still work on their own. Answers the fields to write
 * (none when the request leaves the player alone), or the error to send.
 */
async function playerCardWrite(
  db: Parameters<typeof createCharactersStorage>[0],
  body: unknown,
  playerCardId: string | null | undefined,
): Promise<{ fields: { personaId?: string | null; personaCharacterId?: string | null } } | { error: string }> {
  const sent = (key: string) => !!body && typeof body === "object" && Object.hasOwn(body, key);
  if (!sent("playerCardId")) return { fields: {} };
  if (sent("personaId") || sent("personaCharacterId")) {
    return { error: "Send the player as playerCardId or as personaId / personaCharacterId, not both." };
  }
  if (!playerCardId) return { fields: chatPlayerFields(null) };
  const card = await createCharactersStorage(db).getById(playerCardId);
  if (!card) return { error: "Selected player card is invalid or unavailable." };
  return { fields: chatPlayerFields(card) };
}

/** Only a card from Personas plays a Game (a missing card is no player, so it passes). */
async function isGamePlayerCard(db: Parameters<typeof createCharactersStorage>[0], playerId: string | null) {
  if (!playerId) return true;
  const card = await createCharactersStorage(db).getById(playerId);
  return !card || card.library === "persona";
}

function parseChatMetadata(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return isRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return isRecord(raw) ? raw : {};
}

function isHomeProfessorMariChat(chat: { metadata?: unknown }) {
  return parseChatMetadata(chat.metadata).internalAssistant === PROFESSOR_MARI_INTERNAL_CHAT_MARKER;
}

function isActiveHomeProfessorMariChat(chat: { metadata?: unknown }) {
  const metadata = parseChatMetadata(chat.metadata);
  return (
    metadata.internalAssistant === PROFESSOR_MARI_INTERNAL_CHAT_MARKER &&
    metadata.professorMariArchived !== true &&
    metadata.professorMariActive !== false
  );
}

function sortProfessorMariChats<T extends { updatedAt?: string | null; createdAt?: string | null }>(items: T[]) {
  return [...items].sort((a, b) => {
    const left = Date.parse(a.updatedAt ?? a.createdAt ?? "") || 0;
    const right = Date.parse(b.updatedAt ?? b.createdAt ?? "") || 0;
    return right - left;
  });
}

function formatProfessorMariStashName(date = new Date()) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `Chat from ${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function hasProfessorMariCharacter(chat: { characterIds?: unknown }) {
  return resolveChatCharacterIds(chat.characterIds).includes(PROFESSOR_MARI_ID);
}

function shouldHideProfessorMariChat(chat: { metadata?: unknown }) {
  return isHomeProfessorMariChat(chat);
}

function isUsableTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && !Number.isNaN(new Date(value).getTime());
}

function normalizeMemoryEmbedding(value: unknown): number[] | null {
  if (!Array.isArray(value)) return null;
  if (value.length === 0) return null;
  const vector: number[] = [];
  for (const item of value) {
    if (typeof item !== "number" || !Number.isFinite(item)) return null;
    vector.push(item);
  }
  return vector;
}

function parseMemoryEmbedding(raw: string | Float64Array | null): number[] | null {
  if (!raw) return null;
  // Projected selects hand back the store's packed vector (#5592); the
  // export payload keeps its plain-array JSON shape either way.
  if (raw instanceof Float64Array) return normalizeMemoryEmbedding(Array.from(raw));
  try {
    return normalizeMemoryEmbedding(JSON.parse(raw));
  } catch {
    return null;
  }
}

function normalizeMemoryRecallImportChunk(value: unknown, importedAt: string): ChatMemoryRecallExportChunk | null {
  if (!isRecord(value) || typeof value.content !== "string" || value.content.trim().length === 0) return null;
  const messageCount =
    Number.isInteger(value.messageCount) && Number(value.messageCount) > 0 ? Number(value.messageCount) : 1;
  const firstMessageAt = isUsableTimestamp(value.firstMessageAt) ? value.firstMessageAt : importedAt;
  const lastMessageAt = isUsableTimestamp(value.lastMessageAt) ? value.lastMessageAt : firstMessageAt;
  const createdAt = isUsableTimestamp(value.createdAt) ? value.createdAt : importedAt;

  return {
    content: value.content,
    embedding: normalizeMemoryEmbedding(value.embedding),
    embeddingSpaceId:
      typeof value.embeddingSpaceId === "string" && value.embeddingSpaceId.trim()
        ? value.embeddingSpaceId.trim()
        : null,
    messageCount,
    firstMessageAt,
    lastMessageAt,
    createdAt,
  };
}

/** A Memory Recall chunk in a chat's native JSONL export: text only, since the importing install makes the vectors. */
type ChatTranscriptMemoryChunk = Omit<ChatMemoryRecallExportChunk, "embedding" | "embeddingSpaceId"> & {
  /** Set on a chunk the chat imported from another chat. */
  sourceChatId?: string;
};

function getMemoryRecallChunkImportKey(
  chunk: Pick<ChatMemoryRecallExportChunk, "content" | "firstMessageAt" | "lastMessageAt">,
): string {
  return JSON.stringify([chunk.firstMessageAt, chunk.lastMessageAt, chunk.content]);
}

function readMemoryRecallImportPayload(
  body: unknown,
): { chunks: ChatMemoryRecallExportChunk[]; skipped: number; sourceChatId: string | null } | null {
  if (!isRecord(body) || body.type !== "marinara_memory_recall" || body.version !== 1) return null;
  const data = body.data;
  if (!isRecord(data) || !Array.isArray(data.chunks)) return null;
  const sourceChat = data.sourceChat;
  if (!isRecord(sourceChat) || typeof sourceChat.id !== "string" || sourceChat.id.trim().length === 0) {
    return null;
  }
  const sourceChatId = sourceChat.id.trim();

  const importedAt = new Date().toISOString();
  const chunks: ChatMemoryRecallExportChunk[] = [];
  for (const chunk of data.chunks) {
    const normalized = normalizeMemoryRecallImportChunk(chunk, importedAt);
    if (normalized) chunks.push(normalized);
  }
  return { chunks, skipped: data.chunks.length - chunks.length, sourceChatId };
}

function sanitizeChatGameNpcAvatars<T extends { metadata?: unknown }>(chat: T): T {
  const metadata = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
  if (!metadata || typeof metadata !== "object") return chat;
  const gameNpcs = Array.isArray((metadata as Record<string, unknown>).gameNpcs)
    ? ((metadata as Record<string, unknown>).gameNpcs as GameNpc[])
    : null;
  if (!gameNpcs) return chat;
  const sanitizedNpcs = sanitizeGameNpcAvatarUrls(gameNpcs);
  if (sanitizedNpcs === gameNpcs) return chat;
  const sanitizedMetadata = { ...(metadata as Record<string, unknown>), gameNpcs: sanitizedNpcs };
  return {
    ...chat,
    metadata: typeof chat.metadata === "string" ? JSON.stringify(sanitizedMetadata) : sanitizedMetadata,
  };
}

/** Convert storage-encoded chat JSON columns to the shared public Chat shape. */
export function normalizeChatForResponse<T extends { metadata?: unknown; characterIds?: unknown }>(chat: T) {
  return sanitizeChatGameNpcAvatars({
    ...chat,
    characterIds: resolveChatCharacterIds(chat.characterIds),
    personaCharacterId: (chat as T & { personaCharacterId?: string | null }).personaCharacterId ?? null,
    // Saved keys and the Discord webhook stay on the server: responses say only that one is saved.
    metadata: maskChatMetadataSecrets(parseChatMetadata(chat.metadata)),
  });
}

/**
 * Metadata keys the app's chat list (`GET /chats?view=list`) leaves out (#10579). Each can run to hundreds of KB on
 * a long chat (one chat's summaries were 609 KB of a 755 KB list), and the app refetches its list after ordinary
 * actions. Plain `GET /chats` keeps complete metadata (#8486), and `GET /chats/:id` returns them too.
 */
export const CHAT_LIST_OMITTED_METADATA_KEYS = [
  "summaryEntries",
  "summary",
  "archivedCharacterSnapshots",
  "spatialSharedWorldLink",
] as const;

export function omitChatListMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
  const listed = { ...metadata };
  for (const key of CHAT_LIST_OMITTED_METADATA_KEYS) delete listed[key];
  return listed;
}
/** `before` must match the stored `updatedAt` form (ISO, UTC), since pages compare the strings. */
export function chatListQueryError(query: { limit?: string; before?: string; view?: string }): string | null {
  if (query.limit !== undefined && !/^[1-9]\d{0,5}$/.test(query.limit)) return "limit must be a whole number from 1";
  if (query.view !== undefined && query.view !== "list") return "view must be list";
  const { before } = query;
  if (before !== undefined && (Number.isNaN(Date.parse(before)) || new Date(before).toISOString() !== before)) {
    return "before must be an ISO timestamp";
  }
  return null;
}

/**
 * One page of the chat list, newest activity first. `before` is the `updatedAt` of the last chat
 * on the previous page. A page never splits chats that share one `updatedAt` (bulk imports do), so
 * the next page cannot skip them; such a page can run past `limit`.
 */
export function pageChatList<T extends { updatedAt: string }>(
  chats: T[],
  query: { limit?: string; before?: string },
): T[] {
  const limit = Number.parseInt(query.limit ?? "", 10);
  const before = query.before;
  const older = before ? chats.filter((chat) => chat.updatedAt < before) : chats;
  if (!(limit > 0) || older.length <= limit) return older;
  let end = limit;
  while (end < older.length && older[end]!.updatedAt === older[end - 1]!.updatedAt) end++;
  return older.slice(0, end);
}

/**
 * A combined summary's timeframe: the model's, else the first and last combined entries' ("Day 1 – Day 3"),
 * in the order they were combined.
 */
function combinedTimeframe(parsed: string, entries: readonly ChatSummaryEntry[]): string {
  if (parsed) return parsed;
  const known = entries.map((entry) => entry.timeframe?.trim() ?? "").filter(Boolean);
  if (known.length === 0) return "";
  const first = known[0]!;
  const last = known.at(-1)!;
  return normalizeChatSummaryTimeframe(first === last ? first : `${first} – ${last}`);
}

type SummaryEntriesPatchBody =
  | { operation: "replace"; entry: Partial<ChatSummaryEntry> & { id: string; content: string } }
  | { operation: "delete"; entryId?: string; entryIds?: string[] }
  | { operation: "toggle"; entryId?: string; entryIds?: string[]; enabled: boolean }
  | { operation: "reorder"; entryIds: string[] }
  | { operation: "keep"; entryId: string };

async function loadLatestChatGameSnapshot(
  app: FastifyInstance,
  chatId: string,
  visibleAnchor?: GameStateVisibleAnchor | null,
) {
  return createGameStateStorage(app.db).getForGeneration(chatId, {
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

function resolveChatCharacterIds(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === "string" && id.trim().length > 0);
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

function toPeekPromptMessages(
  messages: Array<{
    role: "system" | "user" | "assistant";
    content: string;
    contextKind?: "prompt" | "history" | "injection";
  }>,
): Array<{ role: string; content: string }> {
  return appendNonLeadingSystemMessagesToLastUser(messages).map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

async function buildPersonaSnapshotForChat(
  app: FastifyInstance,
  chat: { id?: string; personaId?: string | null; personaCharacterId?: string | null; mode?: string | null } | null,
) {
  const charactersStore = createCharactersStorage(app.db);
  if (!chat) return null;
  const identity = await resolveChatUserIdentity(charactersStore, chat);
  return identity ? personaSnapshotFromIdentity(identity) : null;
}

type ChatIdentityFields = { personaId?: string | null; personaCharacterId?: string | null; mode?: string | null };

/**
 * Before a chat's persona is saved as `target` (Chat Settings or a settings profile): user messages sent so far keep
 * the identity they were sent as. Runs before the write, so a request that fails part way leaves the previous persona
 * saved and its retry back-fills the rest. Returns null when the identity stays, otherwise the call to make once the
 * write is saved: a started chat gets a "You are now playing as" turn so the model knows.
 */
export async function prepareChatIdentityChange(
  app: FastifyInstance,
  before: ChatIdentityFields & { id: string },
  target: ChatIdentityFields,
) {
  const charactersStore = createCharactersStorage(app.db);
  const identityBefore = await resolveChatUserIdentity(charactersStore, before);
  const identityAfter = await resolveChatUserIdentity(charactersStore, { ...before, ...target });
  if (identityBefore?.id === identityAfter?.id && identityBefore?.source === identityAfter?.source) return null;
  const storage = createChatsStorage(app.db);
  // Keep the file protected until every backfilled reference is saved, not just until
  // the avatar URL is read: cleanup may otherwise delete it during an awaited write.
  await withAvatarFileLifecycleLock(async () => {
    const previousSnapshot =
      (await buildPersonaSnapshotForChat(app, before)) ??
      ({ personaId: "default-user", source: "persona", name: "You" } as const);
    for (const message of await storage.listMessages(before.id)) {
      if (message.role !== "user" || parseExtra(message.extra).personaSnapshot) continue;
      await storage.updateMessageExtra(message.id, { personaSnapshot: previousSnapshot });
    }
  });
  return async () => {
    const messages = await storage.listMessages(before.id);
    const hasStartedChat = messages.some((message) => message.role === "user" || message.role === "assistant");
    if (!hasStartedChat || !identityAfter) return;
    await storage.createMessage({
      chatId: before.id,
      role: "system",
      characterId: null,
      content: `You are now playing as ${identityAfter.name}.`,
      extra: {
        identityTransitionEvent: {
          from: identityBefore?.name ?? null,
          to: identityAfter.name,
          source: identityAfter.source,
        },
      },
    });
  };
}

async function buildCharacterDisplaySnapshot(app: FastifyInstance, characterId: string) {
  const charactersStore = createCharactersStorage(app.db);
  const row = await charactersStore.getById(characterId);
  if (!row) return null;

  let data: CharacterData;
  try {
    data = JSON.parse(row.data as string) as CharacterData;
  } catch {
    return null;
  }
  const extensions = (data.extensions ?? {}) as Record<string, unknown>;
  return {
    name: data.name ?? "Character",
    description: data.description ?? "",
    personality: data.personality ?? "",
    scenario: data.scenario ?? "",
    backstory: typeof extensions.backstory === "string" ? extensions.backstory : "",
    appearance: typeof extensions.appearance === "string" ? extensions.appearance : "",
    example: data.mes_example ?? "",
    avatarUrl: row.avatarPath || null,
    avatarCrop: extensions.avatarCrop ?? null,
    nameColor: typeof extensions.nameColor === "string" ? extensions.nameColor : undefined,
    dialogueColor: typeof extensions.dialogueColor === "string" ? extensions.dialogueColor : undefined,
    boxColor: typeof extensions.boxColor === "string" ? extensions.boxColor : undefined,
  };
}

function isPlainStringRecord(value: unknown): value is Record<string, string> {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value).every((entry) => typeof entry === "string")
  );
}

async function buildRoleplayTrackerDefaultCharacters(
  app: FastifyInstance,
  characterIds: string[],
): Promise<PresentCharacter[]> {
  const charactersStore = createCharactersStorage(app.db);
  const seeds: PresentCharacter[] = [];

  for (const characterId of characterIds) {
    const row = await charactersStore.getById(characterId);
    if (!row) continue;

    let data: CharacterData;
    try {
      data = (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as CharacterData;
    } catch {
      continue;
    }

    const extensions = (data.extensions ?? {}) as Record<string, unknown>;
    const customFields = characterTrackerCustomFieldDefaultsToRecord(extensions.trackerCustomFieldDefaults);
    const rpgStats = extensions.rpgStats as RPGStatsConfig | undefined;
    const stats = rpgStats?.enabled
      ? normalizeRpgStatPools(rpgStats).map((pool) => ({
          name: pool.name,
          value: pool.value,
          max: pool.max,
          color: pool.color,
        }))
      : [];
    if (Object.keys(customFields).length === 0 && stats.length === 0) continue;

    seeds.push({
      characterId,
      name: data.name || "Character",
      emoji: "👤",
      mood: "",
      appearance: typeof extensions.appearance === "string" ? extensions.appearance : null,
      outfit: null,
      avatarPath: row.avatarPath ?? null,
      avatarCrop: extensions.avatarCrop ?? null,
      customFields,
      stats,
      thoughts: null,
    });
  }

  return seeds;
}

function mergeRoleplayTrackerDefaultCharacters(currentCharacters: PresentCharacter[], seeds: PresentCharacter[]) {
  const merged = currentCharacters.map((character) => ({ ...character }));
  const currentById = new Map<string, number>();
  for (let index = 0; index < merged.length; index++) {
    const id = merged[index]?.characterId;
    if (typeof id === "string" && id.trim()) currentById.set(id, index);
  }

  for (const seed of seeds) {
    const characterId = seed.characterId;
    const existingIndex = characterId ? currentById.get(characterId) : undefined;
    if (existingIndex === undefined) {
      currentById.set(characterId, merged.length);
      merged.push(seed);
      continue;
    }

    const existing = merged[existingIndex]!;
    const seedFields = isPlainStringRecord(seed.customFields) ? seed.customFields : {};
    const existingFields = isPlainStringRecord(existing.customFields) ? existing.customFields : {};
    merged[existingIndex] = {
      ...seed,
      ...existing,
      customFields: { ...seedFields, ...existingFields },
      stats: Array.isArray(existing.stats) && existing.stats.length > 0 ? existing.stats : seed.stats,
    };
  }

  return merged;
}

/**
 * The card-variable defaults every character in this chat declares, first
 * character winning on a shared name (the two lists are separate, so two cards
 * may legitimately use the same name).
 */
async function buildNewChatCardVariableDefaults(
  app: FastifyInstance,
  characterIds: string[],
): Promise<Record<string, string>> {
  const charactersStore = createCharactersStorage(app.db);
  const defaults: Record<string, string> = {};
  for (const characterId of characterIds) {
    const row = await charactersStore.getById(characterId);
    if (!row) continue;
    // The same parse the wizard and the drawer use, so a card is read once here
    // and once there, never in two slightly different ways.
    const entry = readCardOnboarding(row.data);
    if (!entry?.onboarding.enabled) continue;
    for (const [name, value] of Object.entries(seedCardVariables(entry.onboarding))) {
      if (!Object.prototype.hasOwnProperty.call(defaults, name)) defaults[name] = value;
    }
  }
  return defaults;
}

/**
 * Give a new chat the starting values for the character questions its chosen
 * card declares (#7434).
 *
 * Card fields can hold `{{relationshipToUser}}`, which only resolves when that
 * name exists as a chat variable. The Roleplay and Conversation setup wizards ask
 * the questions and write the real answers, but a chat can also be created
 * without them (Quick Start, start-from-card). Seeding the defaults here
 * means such a chat shows something sensible instead of the literal tag.
 *
 * Seeding is skipped for any name the chat already has, and a free-text
 * question seeds nothing at all — an absent variable is exactly what a card
 * that never declared the question would see.
 *
 * A failure here must not fail chat creation: an unseeded chat is the behaviour
 * that existed before, so it is logged and swallowed.
 *
 * Returns the updated row when it wrote something, so the caller can answer with
 * what is actually stored — `storage.create`'s row predates this patch, and the
 * client caches whatever the response carries.
 */
async function seedNewChatCardVariables(app: FastifyInstance, chatId: string, characterIds: string[]) {
  if (characterIds.length === 0) return null;
  const defaults = await buildNewChatCardVariableDefaults(app, characterIds);
  if (Object.keys(defaults).length === 0) return null;

  // Imported here rather than at the top like the routes below: the prompt
  // module reads this one's types, so a static import is a load-order cycle.
  const { normalizeChatMacroVariables } = await import("../services/prompt/index.js");
  let wrote = false;
  const updated = await createChatsStorage(app.db).patchMetadata(chatId, (current) => {
    const saved = normalizeChatMacroVariables(current.macroVariables);
    const missing: Record<string, string> = {};
    for (const [name, value] of Object.entries(defaults)) {
      if (!Object.prototype.hasOwnProperty.call(saved, name)) missing[name] = value;
    }
    if (Object.keys(missing).length === 0) return {};
    wrote = true;
    return { macroVariables: { ...saved, ...missing } };
  });
  return wrote ? updated : null;
}

/**
 * Drop the chat variables the character questions of the cards that just LEFT a
 * chat still own (#7795).
 *
 * Selecting a card seeds its question defaults the moment it joins (see above),
 * but a removal used to leave those names in `metadata.macroVariables` forever,
 * with no card left to read them. Only names that no remaining card declares are
 * dropped; the ownership rule lives in `cardVariableNamesToDrop`, pinned by a
 * regression, so this helper only reads cards and applies the result.
 *
 * Swallowed like seeding: a stranded variable is the behaviour that existed
 * before, so it must never fail a roster change. Returns the updated row when it
 * wrote something, so the client caches the cleanup instead of the stale map.
 */
async function dropRemovedChatCardVariables(app: FastifyInstance, chatId: string, removedIds: string[]) {
  if (removedIds.length === 0) return null;
  const chatsStore = createChatsStorage(app.db);
  const charactersStore = createCharactersStorage(app.db);
  const readOnboarding = async (characterId: string): Promise<CharacterOnboarding | null> => {
    const row = await charactersStore.getById(characterId);
    return row ? (readCardOnboarding(row.data)?.onboarding ?? null) : null;
  };
  const removed: Array<CharacterOnboarding | null> = [];
  for (const characterId of removedIds) removed.push(await readOnboarding(characterId));
  // A card whose onboarding is switched off owns nothing: seeding never wrote for
  // it. Skip the remaining cards' reads in that case.
  if (!removed.some((onboarding) => onboarding?.enabled)) return null;

  // Same dynamic import as the seeding above, and for the same load-order reason.
  const { normalizeChatMacroVariables } = await import("../services/prompt/index.js");
  let wrote = false;
  const updated = await chatsStore.patchMetadata(chatId, async (current) => {
    // The roster is re-read HERE, inside this chat's metadata queue (#7799
    // review). A concurrent PATCH can add a card between the route's roster write
    // and this cleanup, and the names the route computed are stale by then; a name
    // any card in the chat declares now has to be kept. A card added after this
    // read is safe too, because its own seeding patch is queued behind this one:
    // it writes the default instead of finding a value this cleanup removed.
    //
    // The live roster IS the remaining set: it must not be filtered against the
    // ids this PATCH removed, because a concurrent PATCH may have re-added one of
    // them, and that card's answers are live again.
    const live = await chatsStore.getById(chatId);
    const remaining: Array<CharacterOnboarding | null> = [];
    for (const characterId of resolveChatCharacterIds(live?.characterIds)) {
      remaining.push(await readOnboarding(characterId));
    }
    const drop = cardVariableNamesToDrop(removed, remaining);
    if (drop.length === 0) return {};
    const saved = normalizeChatMacroVariables(current.macroVariables);
    const present = drop.filter((name) => Object.prototype.hasOwnProperty.call(saved, name));
    if (present.length === 0) return {};
    const next: Record<string, string> = { ...saved };
    for (const name of present) delete next[name];
    wrote = true;
    return { macroVariables: next };
  });
  return wrote ? updated : null;
}

async function seedNewRoleplayChatTrackerDefaults(
  app: FastifyInstance,
  chat: { id: string; mode?: string | null },
  characterIds: string[],
) {
  if (chat.mode !== "roleplay" || characterIds.length === 0) return;

  const seeds = await buildRoleplayTrackerDefaultCharacters(app, characterIds);
  if (seeds.length === 0) return;

  const gameStateStore = createGameStateStorage(app.db);
  const latest = await gameStateStore.getLatest(chat.id);
  const currentCharacters = latest ? parseSnapshotJson<PresentCharacter[]>(latest.presentCharacters, []) : [];
  const presentCharacters = mergeRoleplayTrackerDefaultCharacters(currentCharacters, seeds);

  if (latest) {
    await gameStateStore.updateLatest(chat.id, { presentCharacters });
    return;
  }

  await gameStateStore.create({
    chatId: chat.id,
    messageId: "",
    swipeIndex: 0,
    date: null,
    time: null,
    location: null,
    weather: null,
    temperature: null,
    worldCustomFields: [],
    presentCharacters,
    recentEvents: [],
    playerStats: null,
    personaStats: null,
    personaPools: null,
    fieldLocks: null,
    hiddenTrackerFields: null,
    committed: false,
  });
}

function resolveEntryStateOverrides(value: unknown): EntryStateOverrides | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;

  const overrides: EntryStateOverrides = {};
  for (const [entryId, override] of Object.entries(value)) {
    if (typeof override !== "object" || override === null || Array.isArray(override)) return undefined;
    const { ephemeral, enabled } = override as Record<string, unknown>;
    if (ephemeral !== undefined && ephemeral !== null && typeof ephemeral !== "number") return undefined;
    if (enabled !== undefined && typeof enabled !== "boolean") return undefined;
    overrides[entryId] = {
      ...(ephemeral !== undefined ? { ephemeral } : {}),
      ...(enabled !== undefined ? { enabled } : {}),
    };
  }

  return overrides;
}

/** Mari's continuity snapshot is prompt-only (her run reads it from storage; the client never does). It was
 *  ~30 % of a long Mari thread's bytes on every load, so the message list leaves it out. Storage is unchanged. */
export function withoutPromptOnlyExtra<T extends { extra?: unknown }>(rows: T[]): T[] {
  return rows.map((row) => {
    const raw = row.extra;
    if (typeof raw === "string" && !raw.includes('"mariWorkspaceContinuity"')) return row;
    let extra: unknown = raw;
    if (typeof raw === "string") {
      try {
        extra = JSON.parse(raw);
      } catch {
        return row;
      }
    }
    if (!extra || typeof extra !== "object" || !("mariWorkspaceContinuity" in extra)) return row;
    const { mariWorkspaceContinuity: _promptOnly, ...rest } = extra as Record<string, unknown>;
    return { ...row, extra: typeof raw === "string" ? JSON.stringify(rest) : rest };
  });
}

type ProfessorMariRestartQuery = {
  connectionId?: string;
  personaId?: string;
  contextKey?: string;
  contextLabel?: string;
  name?: string;
};

type PeekPromptBody = { messageId?: unknown; current?: unknown };

export async function chatsRoutes(app: FastifyInstance) {
  const storage = createChatsStorage(app.db);
  const messageTrashStore = createMessageTrashStorage(app.db);
  const appSettings = createAppSettingsStorage(app.db);

  /**
   * A chat's metadata with its summary entries, which live in their own table (#10629). Only replies that show or
   * change a chat's summaries carry them; the rest leave the key out, which the client reads as "unchanged".
   */
  const metaWithSummaryEntries = async (chat: { id: string; metadata: unknown }) => {
    const meta = parseExtra(chat.metadata) as Record<string, unknown>;
    meta.summaryEntries = await storage.getSummaryEntries(chat.id, chat.metadata);
    return meta;
  };
  /** A chat row whose metadata carries its summary entries again, for the responses the Summaries panel reads. */
  const withSummaryEntries = async <T extends { id: string; metadata: string } | null | undefined>(chat: T) => {
    if (!chat) return chat;
    return { ...chat, metadata: JSON.stringify(await metaWithSummaryEntries(chat)) };
  };

  /**
   * Append a summary entry and recompile the prompt-facing summary without replacing concurrent metadata
   * changes. When the chat hides summarized messages, the entry's messages (minus the protected tail) are
   * hidden first, along with older summarized messages that have aged out of the tail since (their entries
   * own those). Hiding and the entry write share the per-chat queue with deletion, so neither can
   * interleave between them, and a failed write unhides again. `req` is the summarizing route's request, whose
   * chat id keys that queue.
   */
  const appendSummaryEntryHidingMessages = async (
    req: { params: { id: string } },
    entry: Partial<ChatSummaryEntry> & { content: string; messageIds: string[] },
    options: { signal?: AbortSignal; metadata?: Record<string, unknown> } = {},
  ) => {
    const checkAborted = () => {
      if (options.signal) throwIfChatSummaryAborted(options.signal);
    };
    let hideMessageIds: string[] = [];
    let appended = null as ReturnType<typeof appendChatSummaryEntryToMetadata> | null;
    const updatedChat = await withChatMetadataPatchQueue(req.params.id, async () => {
      checkAborted();
      const [latestChat, latestMessages] = await Promise.all([
        storage.getById(req.params.id),
        storage.listMessages(req.params.id),
      ]);
      if (!latestChat) return null;
      checkAborted();
      const latestMeta = await metaWithSummaryEntries(latestChat);
      // A repeated save of the same new entry (say, a retried request) finds it already written.
      const alreadySaved =
        !!entry.id &&
        normalizeChatSummaryEntries(latestMeta.summaryEntries, {
          legacySummary: typeof latestMeta.summary === "string" ? latestMeta.summary : null,
        }).some((existing) => existing.id === entry.id);
      if (alreadySaved) return withSummaryEntries(latestChat);
      const plannedEntries = normalizeChatSummaryEntries(latestMeta.summaryEntries, {
        legacySummary: typeof latestMeta.summary === "string" ? latestMeta.summary : null,
      });
      const hidePlan =
        latestMeta.hideSummarisedMessages === true
          ? planSummaryEntryHiding({
              messages: latestMessages,
              entries: plannedEntries,
              entryMessageIds: entry.messageIds,
              tail: resolveRoleplaySummaryTail(latestMeta.summaryTailMessages),
              historyDropStep: chatHistoryDropStep(latestMeta),
            })
          : null;
      checkAborted();
      hideMessageIds =
        hidePlan && hidePlan.allIds.length > 0
          ? await storage.bulkSetHiddenFromAI(
              req.params.id,
              hidePlan.allIds,
              true,
              {},
              { respectManualIds: new Set(hidePlan.reclaimByEntry.flat()) },
            )
          : [];
      const flipped = new Set(hideMessageIds);
      const entryHiddenMessageIds = (hidePlan?.entryHideIds ?? []).filter((id) => flipped.has(id));

      try {
        const updated = await storage.patchMetadata(
          req.params.id,
          (freshMeta) => {
            checkAborted();
            const now = new Date().toISOString();
            // Older entries take the messages hidden for them before the append prunes old automated entries,
            // so an entry that now owns a hidden message is kept.
            const claimedMeta = hidePlan
              ? {
                  ...freshMeta,
                  summaryEntries: claimReclaimedSummaryHiding(
                    normalizeChatSummaryEntries(freshMeta.summaryEntries, {
                      legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
                    }),
                    plannedEntries,
                    hidePlan,
                    hideMessageIds,
                    now,
                  ),
                }
              : freshMeta;
            appended = appendChatSummaryEntryToMetadata(
              claimedMeta,
              {
                ...entry,
                ...(entryHiddenMessageIds.length > 0 ? { hiddenMessageIds: entryHiddenMessageIds } : {}),
                createdAt: entry.createdAt ?? now,
                updatedAt: now,
              },
              { createId: newId, now },
            );
            return { summary: appended.summary, summaryEntries: appended.entries, ...options.metadata };
          },
          { metadataQueueHeld: true, withSummaryEntries: true },
        );
        if (!updated && hideMessageIds.length > 0) {
          await storage.bulkSetHiddenFromAI(req.params.id, hideMessageIds, false);
        }
        return maskChatRowSecrets(await withSummaryEntries(updated));
      } catch (err) {
        if (hideMessageIds.length > 0) {
          await storage.bulkSetHiddenFromAI(req.params.id, hideMessageIds, false);
        }
        throw err;
      }
    });
    return { updatedChat, hideMessageIds, appended };
  };

  const cleanupEmptyRoleplayDmChats = async () => {
    const allChats = await storage.list();
    let removed = 0;
    for (const chat of allChats) {
      const metadata = parseChatMetadata(chat.metadata);
      const isRoleplayDmThread = metadata.roleplayDmThread === true || typeof metadata.dmOriginChatId === "string";
      if (!isRoleplayDmThread) continue;
      if (await storage.removeEmptyRoleplayDmChat(chat.id)) removed += 1;
    }
    if (removed > 0) {
      logger.warn("[chats] Removed %d empty orphaned Roleplay DM chat(s)", removed);
    }
  };

  // List all chats
  // No query: the whole list with complete metadata. `?limit=N&before=<updatedAt>` pages it, and `?view=list`
  // (what the app loads) leaves out the heavy metadata in CHAT_LIST_OMITTED_METADATA_KEYS.
  app.get<{ Querystring: { limit?: string; before?: string; view?: string } }>("/", async (req, reply) => {
    const queryError = chatListQueryError(req.query);
    if (queryError) return reply.status(400).send({ error: queryError });
    await cleanupEmptyRoleplayDmChats();
    const chats = await storage.list();
    // The full list keeps each chat's summary entries, which live in their own table (#10629); ?view=list omits them.
    const summaryEntryTexts = req.query.view === "list" ? null : await storage.summaryEntryTexts();
    const response = pageChatList(
      chats.filter((chat) => !shouldHideProfessorMariChat(chat)),
      req.query,
    ).map((chat) => {
      // List only public fields; stored embeddings and write counters belong to the database/export.
      const normalized = normalizeChatForResponse(
        summaryEntryTexts
          ? { ...chat, metadata: metadataTextWithSummaryEntries(chat.metadata, summaryEntryTexts.get(chat.id)) }
          : chat,
      );
      return {
        id: normalized.id,
        name: normalized.name,
        mode: normalized.mode,
        characterIds: normalized.characterIds,
        groupId: normalized.groupId,
        personaId: normalized.personaId,
        personaCharacterId: normalized.personaCharacterId,
        promptPresetId: normalized.promptPresetId,
        connectionId: normalized.connectionId,
        connectedChatId: normalized.connectedChatId,
        folderId: normalized.folderId,
        sortOrder: normalized.sortOrder,
        lastMessageAt: normalized.lastMessageAt,
        createdAt: normalized.createdAt,
        updatedAt: normalized.updatedAt,
        metadata: req.query.view === "list" ? omitChatListMetadata(normalized.metadata) : normalized.metadata,
      } satisfies Omit<Chat, "metadata"> & { metadata: Record<string, unknown> };
    });
    return prepareJsonResponse(req, reply, response);
  });

  // Bounded Home data. This deliberately returns one short visible-message
  // glimpse per chat instead of making the browser load recent transcripts.
  app.get("/home-feed", async (): Promise<HomeFeedSnapshot> => {
    const recentChats = [];
    const seenRecentChatIds = new Set<string>();
    const pageSize = 24;
    let offset = 0;
    while (recentChats.length < 6) {
      const page = await storage.listRecent(pageSize, offset);
      if (page.length === 0) break;
      for (const chat of page) {
        if (!shouldHideProfessorMariChat(chat) && !seenRecentChatIds.has(chat.id)) {
          seenRecentChatIds.add(chat.id);
          recentChats.push(chat);
        }
        if (recentChats.length === 6) break;
      }
      offset += page.length;
      if (page.length < pageSize) break;
    }
    return {
      generatedAt: new Date().toISOString(),
      recentChats: await Promise.all(
        recentChats.map(async (chat) => {
          const messages = await storage.listMessagePreviews(chat.id, 12);
          const metadata = parseChatMetadata(chat.metadata);
          const background = typeof metadata.background === "string" ? metadata.background.trim() : "";
          const gameBackgroundTag =
            chat.mode === "game" && typeof metadata.gameSceneBackground === "string"
              ? metadata.gameSceneBackground.trim()
              : "";
          const chatCharacterIds = resolveChatCharacterIds(chat.characterIds).slice(0, 12);
          const spriteCharacterIds = Array.isArray(metadata.spriteCharacterIds)
            ? metadata.spriteCharacterIds
                .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
                .slice(0, 12)
            : [];
          const spriteDisplayModes = Array.isArray(metadata.spriteDisplayModes)
            ? metadata.spriteDisplayModes
                .filter((mode): mode is "expressions" | "full-body" => mode === "expressions" || mode === "full-body")
                .slice(0, 12)
            : [];
          const spriteExpressionCharacterIds = new Set([...spriteCharacterIds, ...chatCharacterIds].slice(0, 12));
          const spriteExpressions: Record<string, string> = {};
          if (isRecord(metadata.spriteExpressions)) {
            for (const [characterId, expression] of Object.entries(metadata.spriteExpressions)) {
              if (
                spriteExpressionCharacterIds.has(characterId) &&
                typeof expression === "string" &&
                expression.trim()
              ) {
                spriteExpressions[characterId] = expression.trim().slice(0, HOME_FEED_SPRITE_EXPRESSION_MAX_LENGTH);
              }
            }
          }
          for (const message of messages) {
            const extra = parseSnapshotJson<Record<string, unknown>>(message.extra, {});
            if (!isRecord(extra.spriteExpressions)) continue;
            for (const [characterId, expression] of Object.entries(extra.spriteExpressions)) {
              if (
                spriteExpressionCharacterIds.has(characterId) &&
                typeof expression === "string" &&
                expression.trim()
              ) {
                spriteExpressions[characterId] = expression.trim().slice(0, HOME_FEED_SPRITE_EXPRESSION_MAX_LENGTH);
              }
            }
          }
          const latest = [...messages]
            .reverse()
            .find((message) => message.role !== "system" && message.content.trim().length > 0);
          return {
            chat: {
              id: chat.id,
              name: chat.name.slice(0, 160),
              mode: chat.mode,
              groupId: chat.groupId ?? null,
              characterIds: chatCharacterIds,
              background: background.length > 0 && background.length <= 2_048 ? background : null,
              gameBackgroundTag:
                gameBackgroundTag.length > 0 && gameBackgroundTag.length <= 2_048 ? gameBackgroundTag : null,
              spriteCharacterIds,
              spriteDisplayModes,
              spriteExpressions,
            },
            latestMessage: latest
              ? {
                  id: latest.id,
                  role: latest.role,
                  characterId: latest.characterId,
                  content: latest.content.trim().replace(/\s+/gu, " ").slice(0, 280),
                  createdAt: latest.createdAt,
                }
              : null,
          };
        }),
      ),
    };
  });

  // Lightweight candidate ids for the background-autonomous poller (#4704):
  // the poller only needs ids, so skip the full-list materialization,
  // metadata serialization, and DM-cleanup scans the / route performs.
  // Static path — Fastify prefers it over GET /:id.
  app.get("/autonomous-candidates", async () => {
    const chats = await storage.list();
    const candidates = chats.filter(isBackgroundAutonomousCandidate);
    // Exclude EMPTIED Roleplay DM threads: the legacy poll's GET /chats ran
    // cleanupEmptyRoleplayDmChats as a side effect, and an emptied thread with
    // stale in-memory activity state could otherwise receive an autonomous
    // message, permanently exempting it from cleanup. countMessages runs only
    // for DM-marker candidates, so the scan cost this route avoids stays avoided.
    const eligible = [];
    for (const chat of candidates) {
      if (hasRoleplayDmThreadMarkers(parseChatMetadata(chat.metadata))) {
        // chats.lastMessageAt is authoritative for emptiness: createMessage
        // sets it, removeMessage(s) nulls it when the last row goes, and the
        // list() above backfills legacy rows. Counting messages here would
        // load the chat's whole storage unit on every 30s poll (#5592).
        if (!isUsableTimestamp(chat.lastMessageAt)) continue;
      }
      eligible.push({ id: chat.id });
    }
    return eligible;
  });

  app.get("/internal/professor-mari/chats", async () => {
    const allChats = sortProfessorMariChats((await storage.list()).filter(isHomeProfessorMariChat));
    return Promise.all(
      allChats.map(async (chat) => {
        const metadata = parseChatMetadata(chat.metadata);
        return normalizeChatForResponse({
          ...chat,
          metadata,
          messageCount: await storage.countMessages(chat.id),
        });
      }),
    );
  });

  app.get<{ Querystring: { connectionId?: string; personaId?: string } }>("/internal/professor-mari", async (req) => {
    const professorChats = sortProfessorMariChats((await storage.list()).filter(isHomeProfessorMariChat));
    const existing = professorChats.find(isActiveHomeProfessorMariChat) ?? professorChats[0] ?? null;
    const hasConnectionOverride = "connectionId" in req.query;
    const hasPersonaOverride = "personaId" in req.query;
    const connectionId =
      typeof req.query.connectionId === "string" && req.query.connectionId ? req.query.connectionId : null;
    const personaId = typeof req.query.personaId === "string" && req.query.personaId ? req.query.personaId : null;

    if (existing) {
      const nextConnectionId = hasConnectionOverride ? connectionId : (existing.connectionId ?? null);
      const nextPersonaId = hasPersonaOverride ? personaId : (existing.personaId ?? null);
      await storage.update(existing.id, {
        characterIds: [PROFESSOR_MARI_ID],
        connectionId: nextConnectionId,
        personaId: nextPersonaId,
        promptPresetId: null,
      });
      const updated = await storage.patchMetadata(existing.id, {
        internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
        professorMariActive: true,
        professorMariArchived: false,
        enableAgents: false,
        autonomousMessages: false,
        characterExchanges: false,
        tags: ["internal"],
      });
      return normalizeChatForResponse(updated ?? existing);
    }

    const created = await storage.create({
      name: "Professor Mari",
      mode: "conversation",
      characterIds: [PROFESSOR_MARI_ID],
      groupId: null,
      personaId,
      promptPresetId: null,
      connectionId,
    });
    if (!created) return created;
    const updated = await storage.patchMetadata(created.id, {
      internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
      professorMariActive: true,
      professorMariArchived: false,
      enableAgents: false,
      autonomousMessages: false,
      characterExchanges: false,
      tags: ["internal"],
    });
    return normalizeChatForResponse(updated ?? created);
  });

  app.post<{ Querystring: ProfessorMariRestartQuery }>("/internal/professor-mari/restart", async (req) => {
    // The screen the new thread is about, so the next door from there continues it.
    const contextKey = typeof req.query.contextKey === "string" ? req.query.contextKey.trim().slice(0, 300) : "";
    // Quick answer hand-off: the new thread is named after the question it starts with.
    const name = typeof req.query.name === "string" ? req.query.name.trim().slice(0, 120) : "";
    const contextLabel = typeof req.query.contextLabel === "string" ? req.query.contextLabel.trim().slice(0, 120) : "";
    const professorChats = sortProfessorMariChats((await storage.list()).filter(isHomeProfessorMariChat));
    const active = professorChats.find(isActiveHomeProfessorMariChat) ?? professorChats[0] ?? null;
    const connectionId =
      typeof req.query.connectionId === "string" && req.query.connectionId
        ? req.query.connectionId
        : (active?.connectionId ?? null);
    const personaId =
      typeof req.query.personaId === "string" && req.query.personaId
        ? req.query.personaId
        : (active?.personaId ?? null);

    const activeMessageCount = active ? await storage.countMessages(active.id) : 0;
    // An empty thread about nothing yet (the one opening her made) becomes the new one,
    // instead of leaving an empty "general" thread behind in her Chats list.
    if (active && activeMessageCount === 0 && !parseChatMetadata(active.metadata).mariContextKey) {
      await storage.update(active.id, { connectionId, personaId, ...(name ? { name } : {}) });
      const reused = await storage.patchMetadata(active.id, {
        internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
        professorMariActive: true,
        professorMariArchived: false,
        mariContextKey: contextKey || null,
        mariContextLabel: contextKey ? contextLabel || null : null,
      });
      return normalizeChatForResponse(reused ?? active);
    }
    if (active && activeMessageCount > 0) {
      const metadata = parseChatMetadata(active.metadata);
      const currentName = typeof active.name === "string" && active.name.trim() ? active.name.trim() : "";
      const shouldRename = currentName === "Professor Mari";
      await storage.update(active.id, {
        name: shouldRename ? formatProfessorMariStashName() : active.name,
        characterIds: [PROFESSOR_MARI_ID],
        connectionId: active.connectionId ?? null,
        personaId: active.personaId ?? null,
        promptPresetId: null,
      });
      await storage.patchMetadata(active.id, {
        ...metadata,
        internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
        professorMariActive: false,
        professorMariArchived: true,
        enableAgents: false,
        autonomousMessages: false,
        characterExchanges: false,
        tags: ["internal"],
      });
    } else if (active) {
      await storage.patchMetadata(active.id, {
        internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
        professorMariActive: false,
        professorMariArchived: true,
      });
    }

    const created = await storage.create({
      name: name || "Professor Mari",
      mode: "conversation",
      characterIds: [PROFESSOR_MARI_ID],
      groupId: null,
      personaId,
      promptPresetId: null,
      connectionId,
    });
    if (!created) return created;
    const updated = await storage.patchMetadata(created.id, {
      internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
      professorMariActive: true,
      professorMariArchived: false,
      enableAgents: false,
      autonomousMessages: false,
      characterExchanges: false,
      tags: ["internal"],
      mariContextKey: contextKey || null,
      mariContextLabel: contextKey ? contextLabel || null : null,
    });
    return normalizeChatForResponse(updated ?? created);
  });

  app.post<{ Params: { id: string } }>("/internal/professor-mari/chats/:id/activate", async (req, reply) => {
    const professorChats = (await storage.list()).filter(isHomeProfessorMariChat);
    const target = professorChats.find((chat) => chat.id === req.params.id);
    if (!target) return notFound(reply, "Professor Mari chat not found");

    for (const chat of professorChats) {
      await storage.patchMetadata(chat.id, {
        internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
        professorMariActive: chat.id === target.id,
        professorMariArchived: chat.id === target.id ? false : true,
        enableAgents: false,
        autonomousMessages: false,
        characterExchanges: false,
        tags: ["internal"],
      });
    }
    const updated = await storage.update(target.id, {
      characterIds: [PROFESSOR_MARI_ID],
      promptPresetId: null,
    });
    return normalizeChatForResponse(updated ?? target);
  });

  app.patch<{ Params: { id: string }; Body: { name?: unknown } }>(
    "/internal/professor-mari/chats/:id",
    async (req, reply) => {
      const target = (await storage.list()).find((chat) => chat.id === req.params.id && isHomeProfessorMariChat(chat));
      if (!target) return notFound(reply, "Professor Mari chat not found");
      const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
      if (!name) return reply.status(400).send({ error: "Name is required" });
      const updated = await storage.update(target.id, { name });
      return normalizeChatForResponse(updated ?? target);
    },
  );

  app.delete<{ Params: { id: string } }>("/internal/professor-mari/chats/:id", async (req, reply) => {
    const professorChats = (await storage.list()).filter(isHomeProfessorMariChat);
    const target = professorChats.find((chat) => chat.id === req.params.id);
    if (!target) return notFound(reply, "Professor Mari chat not found");
    const wasActive = isActiveHomeProfessorMariChat(target);
    await storage.remove(target.id);
    // #6842: the chat's Keep/Restore cards go with it. Its changes stay applied.
    await getMariDbService(app.db).keepReviewsForChat(target.id);
    // Messages queued for her in this chat go too. Best effort: a leftover file never fails the delete.
    await deletePendingForChat(target.id).catch((err) =>
      logger.warn(err, "[professor-mari] Could not delete the queued messages for chat %s", target.id),
    );
    if (wasActive) {
      const remaining = sortProfessorMariChats((await storage.list()).filter(isHomeProfessorMariChat));
      const next = remaining[0];
      if (next) {
        await storage.patchMetadata(next.id, {
          internalAssistant: PROFESSOR_MARI_INTERNAL_CHAT_MARKER,
          professorMariActive: true,
          professorMariArchived: false,
        });
      }
    }
    return reply.status(204).send();
  });

  // List chats by group
  app.get<{ Params: { groupId: string } }>("/group/:groupId", async (req) => {
    const chats = await storage.listByGroup(req.params.groupId);
    return chats.filter((chat) => !shouldHideProfessorMariChat(chat)).map(normalizeChatForResponse);
  });

  // The branch graph (#8157): where each chat in the group forked and the roles of its own messages.
  app.get<{ Params: { groupId: string } }>("/group/:groupId/branch-graph", async (req) => {
    const chats = await storage.listByGroup(req.params.groupId);
    return readChatBranchGraph(
      storage,
      chats
        .filter((chat) => !shouldHideProfessorMariChat(chat))
        .map((chat) => ({ id: chat.id, metadata: parseChatMetadata(chat.metadata) })),
    );
  });

  // Get single chat
  // Lorebooks an active capability package injects itself in this chat, so the Lorebooks panel can say why the
  // Engine's own scan skips them (capability-lorebook-claims.service.ts).
  app.get<{ Params: { id: string } }>("/:id/lorebook-claims", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat || isHomeProfessorMariChat(chat)) return notFound(reply, "Chat not found");
    const claims = collectCapabilityLorebookClaims({
      chatId: chat.id,
      chatMode: chat.mode,
      chatMeta: parseChatMetadata(chat.metadata),
    });
    return { claims: claims.byPackage };
  });

  app.get<{ Params: { id: string } }>("/:id", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat || isHomeProfessorMariChat(chat)) {
      return notFound(reply, "Chat not found");
    }
    // Schedules and presence overrides live on the character cards; this chat
    // only caches them. Resolve on read so a card edited elsewhere shows up as
    // soon as the chat is refetched, instead of waiting for the next poll.
    if (chat.mode === "conversation") {
      try {
        await storage.resolveConversationPresenceState(chat.id);
        const resolved = await storage.getById(chat.id);
        if (resolved) return normalizeChatForResponse(await withSummaryEntries(resolved));
      } catch (err) {
        logger.warn(err, "Failed to resolve Conversation presence for chat %s", chat.id);
      }
    }
    return normalizeChatForResponse(await withSummaryEntries(chat));
  });

  // Create chat
  app.post("/", chatResourceRequestOptions, async (req, reply) => {
    const { playerCardId, ...parsedInput } = createChatSchema.parse(req.body);
    const player = await playerCardWrite(app.db, req.body, playerCardId);
    if ("error" in player) return reply.status(400).send({ error: player.error });
    const input = { ...parsedInput, ...player.fields };
    if (input.characterIds.includes(PROFESSOR_MARI_ID)) {
      return reply.status(400).send({ error: "Professor Mari is only available from the Home screen." });
    }
    if (input.mode === "game" && input.personaCharacterId) {
      return reply.status(400).send({ error: "Character identities are not available in Game chats." });
    }
    if (input.personaCharacterId && !(await isValidCharacterIdentity(app.db, input.personaCharacterId))) {
      return reply.status(400).send({ error: "Selected character identity is invalid or unavailable." });
    }
    if (input.mode === "game" && !(await isGamePlayerCard(app.db, chatPlayerCardId(input)))) {
      return reply.status(400).send({ error: "Only a card from Personas can be the Game player." });
    }
    const body = req.body as Record<string, unknown>;
    let chat = await storage.create(
      input,
      normalizeTimestampOverrides({
        createdAt: body.createdAt,
        updatedAt: body.updatedAt,
      }),
    );
    if (!chat) return chat;
    // No Model picked: the chat follows Main. Without this flag generation treats the empty id as a deleted Model.
    if (!input.connectionId) {
      await storage.patchMetadata(chat.id, { [CHAT_FOLLOWS_MAIN_KEY]: true });
      chat = (await storage.getById(chat.id)) ?? chat;
    }

    try {
      await seedNewRoleplayChatTrackerDefaults(app, chat, input.characterIds);
    } catch (err) {
      logger.warn(err, "Failed to seed Character Tracker defaults for new Roleplay chat");
    }

    let seeded = chat;
    try {
      seeded = (await seedNewChatCardVariables(app, chat.id, input.characterIds)) ?? chat;
    } catch (err) {
      logger.warn(err, "Failed to seed onboarding card variables for new chat");
    }

    return normalizeChatForResponse(seeded);
  });

  // Update chat
  app.patch<{ Params: { id: string } }>("/:id", chatResourceRequestOptions, async (req, reply) => {
    const { playerCardId, ...parsedData } = partialInput(createChatSchema).parse(req.body);
    const existing = await storage.getById(req.params.id);
    if (!existing || isHomeProfessorMariChat(existing)) {
      return notFound(reply, "Chat not found");
    }
    const player = await playerCardWrite(app.db, req.body, playerCardId);
    if ("error" in player) return reply.status(400).send({ error: player.error });
    const data = { ...parsedData, ...player.fields };
    if (data.characterIds?.includes(PROFESSOR_MARI_ID) && !hasProfessorMariCharacter(existing)) {
      return reply.status(400).send({ error: "Professor Mari is only available from the Home screen." });
    }
    if (data.characterIds !== undefined) {
      // A hosted room's AI roster lives in the room. Changing it here would leave the room's
      // own list behind and every later room reply would be refused.
      const room = parseChatMetadata(existing.metadata).multiplayer as { role?: unknown; status?: unknown } | null;
      const before = new Set(resolveChatCharacterIds(existing.characterIds));
      const after = new Set(data.characterIds);
      if (
        room?.role === "host" &&
        room.status !== "ended" &&
        (before.size !== after.size || [...after].some((id) => !before.has(id)))
      ) {
        return reply.status(409).send({ error: "Add or remove room characters from Players." });
      }
    }
    // A Game reads its player from `personaId`. A chat turning into one whose played character has moved to
    // Personas since is refiled there, so that card can play it (#10015).
    if (
      data.mode === "game" &&
      existing.mode !== "game" &&
      data.personaId === undefined &&
      data.personaCharacterId === undefined &&
      existing.personaCharacterId
    ) {
      const card = await createCharactersStorage(app.db).getById(existing.personaCharacterId);
      if (card?.library === "persona") Object.assign(data, chatPlayerFields(card));
    }
    const nextPersonaCharacterId =
      data.personaCharacterId === undefined ? existing.personaCharacterId : data.personaCharacterId;
    if ((data.mode ?? existing.mode) === "game" && nextPersonaCharacterId) {
      return reply.status(400).send({ error: "Character identities are not available in Game chats." });
    }
    if (data.personaCharacterId) {
      if (!(await isValidCharacterIdentity(app.db, data.personaCharacterId))) {
        return reply.status(400).send({ error: "Selected character identity is invalid or unavailable." });
      }
    }
    // A new player pick, or a chat turning into a Game, must name a card from Personas. A Game whose player was
    // moved to Characters since keeps playing until either changes.
    const touchesPlayer = data.personaId !== undefined || data.personaCharacterId !== undefined;
    const nextPlayer = touchesPlayer
      ? chatPlayerCardId({ personaId: data.personaId, personaCharacterId: data.personaCharacterId })
      : chatPlayerCardId(existing);
    if (
      (data.mode ?? existing.mode) === "game" &&
      (touchesPlayer || (data.mode !== undefined && data.mode !== existing.mode)) &&
      !(await isGamePlayerCard(app.db, nextPlayer))
    ) {
      return reply.status(400).send({ error: "Only a card from Personas can be the Game player." });
    }
    let roleplayTrackerCharacterIdsToSeed: string[] = [];
    // Characters added to an existing chat need the same card-variable defaults
    // as at creation, or a card that just joined carries a literal
    // `{{relationshipToUser}}` into the prompt. Compared before/after like the
    // tracker below so re-sending an unchanged roster writes nothing.
    let cardVariableCharacterIdsToSeed: string[] = [];
    // The other half (#7795): a card that leaves owns the chat variables its
    // questions wrote, so they are dropped unless a card that stays declares the
    // same name. Kept as before/after too, so an unchanged roster writes nothing.
    let cardVariableCharacterIdsToDrop: string[] = [];
    if (data.characterIds !== undefined) {
      const previousIds = resolveChatCharacterIds(existing.characterIds);
      const nextIds = data.characterIds;
      const nextSet = new Set(nextIds);
      const previousSet = new Set(previousIds);
      const removedIds = previousIds.filter((id) => !nextSet.has(id));
      const addedIds = nextIds.filter((id) => !previousSet.has(id));

      cardVariableCharacterIdsToSeed = addedIds;
      cardVariableCharacterIdsToDrop = removedIds;

      if (removedIds.length > 0 || addedIds.length > 0) {
        const existingMessages = await storage.listMessages(req.params.id);
        const existingMetadata = parseChatMetadata(existing.metadata);
        const hasStartedChat =
          existingMetadata.conversationSetupComplete === true ||
          existingMessages.some((message) => message.role === "user" || message.role === "assistant");
        if (existing.mode === "roleplay") {
          await storage.patchMetadata(req.params.id, (current) => {
            const settings = normalizeAdvancedMemorySettings(current.advancedMemory);
            const knowledgeStarts = { ...settings.knowledgeStarts };
            // A roster change is an administrative anchor, not permission to know earlier scenes.
            for (const id of addedIds) delete knowledgeStarts[id];
            const afterMessageId = existingMessages.at(-1)?.id ?? null;
            const previousEvents = Array.isArray(current.advancedMemoryRosterChanges)
              ? current.advancedMemoryRosterChanges
              : [];
            return {
              advancedMemoryRosterChanges: [
                ...previousEvents,
                ...addedIds.map((characterId) => ({ characterId, action: "joined", afterMessageId })),
                ...removedIds.map((characterId) => ({ characterId, action: "left", afterMessageId })),
              ],
              ...(current.advancedMemory
                ? { advancedMemory: { ...settings, knowledgeStarts, knowledgeConfirmed: false } }
                : {}),
            };
          });
        }
        if (existing.mode === "roleplay" && !hasStartedChat && addedIds.length > 0) {
          roleplayTrackerCharacterIdsToSeed = addedIds;
        }
        const snapshots: Record<string, unknown> = {};
        const eventNames = new Map<string, string>();
        for (const id of [...removedIds, ...addedIds]) {
          const snapshot = await buildCharacterDisplaySnapshot(app, id);
          if (!snapshot) continue;
          snapshots[id] = snapshot;
          eventNames.set(id, snapshot.name);
        }
        if (Object.keys(snapshots).length > 0) {
          await storage.patchMetadata(req.params.id, (current) => ({
            archivedCharacterSnapshots: {
              ...(isRecord(current.archivedCharacterSnapshots) ? current.archivedCharacterSnapshots : {}),
              ...snapshots,
            },
          }));
        }
        // Conversation character selection can be patched more than once while
        // the setup wizard is still configuring a new chat. Membership events
        // begin only after setup completes or a real turn starts the timeline.
        if (existing.mode === "conversation" && hasStartedChat) {
          for (const id of addedIds) {
            await storage.createMessage({
              chatId: req.params.id,
              role: "system",
              characterId: null,
              content: `${eventNames.get(id) ?? "A character"} has joined the chat.`,
              extra: { conversationMembershipEvent: "joined", characterId: id },
            });
          }
          for (const id of removedIds) {
            await storage.createMessage({
              chatId: req.params.id,
              role: "system",
              characterId: null,
              content: `${eventNames.get(id) ?? "A character"} has left the chat.`,
              extra: { conversationMembershipEvent: "left", characterId: id },
            });
          }
        }
      }
    }
    const announceIdentityChange =
      data.personaId !== undefined || data.personaCharacterId !== undefined
        ? await prepareChatIdentityChange(app, existing, {
            personaId: data.personaCharacterId ? null : (data.personaId ?? null),
            personaCharacterId: data.personaCharacterId || null,
          })
        : null;
    let updated = await storage.update(req.params.id, data);
    // Setting the Model this way picks the saved Model itself, so a per-chat catalog pick on it ends.
    if (updated && data.connectionId !== undefined && readChatModelOverride(existing)) {
      updated = (await storage.patchMetadata(req.params.id, { [CHAT_MODEL_OVERRIDE_KEY]: null })) ?? updated;
    }
    // Changing the Model to none ("Use default", Random off) follows Main by choice, so generation reports no deleted
    // Model; a PATCH that keeps the id (a stale form after the delete already cleared it) leaves the flag as it is.
    // #9126: choosing Main (or setting a Model) also clears a Model deletion the sweep recorded, so the notice is
    // not reported again for a Model the player has since replaced.
    if (updated && data.connectionId !== undefined && (data.connectionId ?? null) !== (existing.connectionId ?? null)) {
      updated =
        (await storage.patchMetadata(req.params.id, (current) => ({
          [CHAT_FOLLOWS_MAIN_KEY]: !data.connectionId,
          // Only a recorded deletion is cleared. Writing the key on a fresh chat made the setup wizard's Cancel see a
          // change it never made, so the empty chat stayed.
          ...(current[CHAT_MODEL_DELETED_KEY] != null ? { [CHAT_MODEL_DELETED_KEY]: null } : {}),
        }))) ?? updated;
    }
    if (updated && roleplayTrackerCharacterIdsToSeed.length > 0) {
      try {
        await seedNewRoleplayChatTrackerDefaults(app, updated, roleplayTrackerCharacterIdsToSeed);
      } catch (err) {
        logger.warn(err, "Failed to seed Character Tracker defaults while setting up Roleplay chat");
      }
    }
    // Seeded after the update, and its row returned: the client caches whatever
    // this response carries, so answering with the pre-seed row would leave the
    // added character's variables missing until the next fetch. Swallowed like
    // the tracker above — an unseeded chat is the pre-existing behaviour.
    if (updated && cardVariableCharacterIdsToSeed.length > 0) {
      try {
        updated = (await seedNewChatCardVariables(app, req.params.id, cardVariableCharacterIdsToSeed)) ?? updated;
      } catch (err) {
        logger.warn(err, "Failed to seed onboarding card variables for added chat characters");
      }
    }
    // Same after-the-update placement and the same row-returning contract as the
    // seeding: the client caches this response, so a cleanup it cannot see would
    // leave the removed card's variables on screen until the next fetch.
    if (updated && cardVariableCharacterIdsToDrop.length > 0) {
      try {
        updated = (await dropRemovedChatCardVariables(app, req.params.id, cardVariableCharacterIdsToDrop)) ?? updated;
      } catch (err) {
        logger.warn(err, "Failed to drop onboarding card variables for removed chat characters");
      }
    }
    // A character joining a game on a ruleset from here joins with their card's sheet, as one the
    // Game Master recruits does.
    if (updated && existing.mode === "game" && cardVariableCharacterIdsToSeed.length > 0) {
      try {
        if (await addGamePartyCards(app.db, req.params.id, cardVariableCharacterIdsToSeed))
          updated = (await storage.getById(req.params.id)) ?? updated;
      } catch (err) {
        logger.warn(err, "Failed to add game cards for characters added to a game");
      }
    }
    if (
      updated &&
      existing.mode === "game" &&
      (cardVariableCharacterIdsToSeed.length > 0 || cardVariableCharacterIdsToDrop.length > 0)
    ) {
      try {
        if (
          await syncGamePartyIds(app.db, req.params.id, cardVariableCharacterIdsToSeed, cardVariableCharacterIdsToDrop)
        )
          updated = (await storage.getById(req.params.id)) ?? updated;
      } catch (err) {
        logger.warn(err, "Failed to update the game party for characters added or removed");
      }
    }
    if (updated) await announceIdentityChange?.();
    return updated ? normalizeChatForResponse(updated) : updated;
  });

  // The quick switch and Chat Settings pick (decision 26): it applies to this chat only. A catalog model is stored
  // as an override on one of the Connection's Models (its key and endpoint); a model the library already holds
  // points the chat at that saved Model instead. The previous choices are kept for "Recent" and Undo.
  app.put<{ Params: { id: string } }>("/:id/model", async (req, reply) => {
    const pick = chatModelPickSchema.parse(req.body);
    const existing = await storage.getById(req.params.id);
    if (!existing || isHomeProfessorMariChat(existing)) return notFound(reply, "Chat not found");
    // "Use default" (decision 27): no Model of its own, so the chat answers through Main (as an unset chat did).
    let choice: ChatModelChoice | null = pick.connectionId === null ? null : (pick as ChatModelChoice);
    const special =
      !!choice && (choice.connectionId === "random" || choice.connectionId === LOCAL_SIDECAR_CONNECTION_ID);
    const row = special || !choice ? null : await createConnectionsStorage(app.db).getById(choice.connectionId);
    if (choice && !special && !row) return notFound(reply, "Model not found");
    if (row ? !isChatProvider(row.provider) : choice?.model) {
      return reply.status(400).send({ error: "A chat needs a chat Model to run on." });
    }
    if (choice?.model && row) {
      if (row.model === choice.model) choice = { connectionId: row.id };
      else if (row.accountId) {
        const found = await createConnectionAccountsStorage(app.db).findChatModel(row.accountId, choice.model);
        if (typeof found === "object") {
          choice = found.existing
            ? { connectionId: found.existing.id }
            : {
                connectionId: row.id,
                model: choice.model,
                ...((choice.name ?? found.catalog.name) ? { name: choice.name ?? found.catalog.name } : {}),
                ...pickLimits(choice, found.catalog),
              };
        }
      }
    }

    const sameChoice = (a: ChatModelChoice, b: ChatModelChoice) =>
      a.connectionId === b.connectionId && (a.model ?? "") === (b.model ?? "");
    // One queue per chat holds the Model and the override together, so two quick picks cannot mix.
    const updated = await withChatMetadataPatchQueue(req.params.id, async () => {
      const latest = await storage.getById(req.params.id);
      if (!latest) return null;
      const previous: ChatModelChoice | null =
        latest.connectionId && latest.connectionId !== "random"
          ? (readChatModelOverride(latest) ?? { connectionId: latest.connectionId })
          : null;
      await storage.update(req.params.id, { connectionId: choice?.connectionId ?? null });
      return storage.patchMetadata(
        req.params.id,
        (current) => {
          const stored = Array.isArray(current[CHAT_RECENT_MODELS_KEY]) ? current[CHAT_RECENT_MODELS_KEY] : [];
          const recent: ChatModelChoice[] = [];
          for (const candidate of [previous, ...stored]) {
            const parsed = chatModelChoiceSchema.safeParse(candidate);
            if (
              !parsed.success ||
              (choice && sameChoice(parsed.data, choice)) ||
              recent.some((r) => sameChoice(r, parsed.data))
            ) {
              continue;
            }
            recent.push(parsed.data);
          }
          return {
            [CHAT_MODEL_OVERRIDE_KEY]: choice?.model ? choice : null,
            [CHAT_RECENT_MODELS_KEY]: recent.slice(0, CHAT_RECENT_MODELS_LIMIT),
            [CHAT_FOLLOWS_MAIN_KEY]: !choice,
            // #9126: a pick, Main included, is the player's answer to a Model the sweep recorded as deleted.
            [CHAT_MODEL_DELETED_KEY]: null,
          };
        },
        { metadataQueueHeld: true },
      );
    });
    return updated ? normalizeChatForResponse(updated) : notFound(reply, "Chat not found");
  });

  app.post<{ Params: { id: string } }>("/:id/touch", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat || isHomeProfessorMariChat(chat)) {
      return notFound(reply, "Chat not found");
    }
    const updated = await storage.touch(req.params.id);
    return updated ? normalizeChatForResponse(updated) : updated;
  });

  // Update chat metadata (partial merge)
  app.patch<{ Params: { id: string } }>("/:id/metadata", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const incoming = req.body as Record<string, unknown>;
    // The mask (or nothing) keeps a saved DeepL key or webhook, "" clears it, a new value replaces it; the
    // chat storage encrypts it on write.
    // A settings profile named in the patch (Chat Setup, applying a profile) sends its own masked key or webhook.
    // A newly applied profile's saved value wins; otherwise the chat's own value wins and the profile only fills
    // a value the chat lacks.
    const appliedPresetId = typeof incoming.appliedChatPresetId === "string" ? incoming.appliedChatPresetId : "";
    const currentMetadata = parseChatMetadata(chat.metadata);
    const profileMetadata = appliedPresetId
      ? ((await createChatPresetsStorage(app.db).getById(appliedPresetId))?.settings?.metadata as
          Record<string, unknown> | undefined)
      : undefined;
    const newlyApplied = appliedPresetId !== "" && appliedPresetId !== currentMetadata.appliedChatPresetId;
    resolveChatMetadataSecretPlaceholders(
      incoming,
      ...(newlyApplied ? [profileMetadata, currentMetadata] : [currentMetadata, profileMetadata]),
    );
    if (Object.prototype.hasOwnProperty.call(incoming, "customMusicExternalFolder")) {
      // This chat's Music DJ folder (#8901). A typed path needs the folder picker's access; clearing it does not.
      const value = incoming.customMusicExternalFolder;
      const folder = typeof value === "string" ? value.trim() : "";
      const saved = parseChatMetadata(chat.metadata).customMusicExternalFolder;
      incoming.customMusicExternalFolder = folder || null;
      if (folder && folder !== (typeof saved === "string" ? saved.trim() : "")) {
        if (!requirePrivilegedAccess(req, reply, { feature: "Custom music folder" })) return;
      }
    }
    let attachmentPatch: Parameters<typeof mergeAgentLorebookAttachments>[1] | undefined;
    if (Object.prototype.hasOwnProperty.call(incoming, "agentLorebookAttachments")) {
      const parsed = agentLorebookAttachmentPatchesSchema.safeParse(incoming.agentLorebookAttachments);
      if (!parsed.success) return reply.status(400).send({ error: "Invalid agent lorebook attachments" });
      incoming.agentLorebookAttachments = parsed.data;
      attachmentPatch = parsed.data;
    }
    const summaryRetrievalFieldSchemas = {
      semanticSummaryRecentCount: semanticSummaryRetrievalSettingsSchema.shape.semanticSummaryRecentCount,
      semanticSummaryOlderCount: semanticSummaryRetrievalSettingsSchema.shape.semanticSummaryOlderCount,
      semanticSummaryMinSimilarity: semanticSummaryRetrievalSettingsSchema.shape.semanticSummaryMinSimilarity,
    } as const;
    for (const [key, schema] of Object.entries(summaryRetrievalFieldSchemas)) {
      if (!Object.prototype.hasOwnProperty.call(incoming, key)) continue;
      const parsed = schema.safeParse(incoming[key]);
      if (!parsed.success) return reply.status(400).send({ error: "Invalid semantic summary retrieval settings" });
      incoming[key] = parsed.data;
    }
    // Validate Discord webhook URL if provided
    // A saved (encrypted) webhook carried over above was checked when it was first entered.
    const webhookIsSaved = isEncryptedStoredSecret(incoming.discordWebhookUrl);
    if (typeof incoming.discordWebhookUrl === "string" && incoming.discordWebhookUrl.trim() && !webhookIsSaved) {
      const url = incoming.discordWebhookUrl.trim();
      if (!/^https:\/\/discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(url)) {
        return reply.status(400).send({ error: "Invalid Discord webhook URL" });
      }
      incoming.discordWebhookUrl = url;
    }
    if (incoming.inactiveCharacterIds !== undefined) {
      if (
        !Array.isArray(incoming.inactiveCharacterIds) ||
        !incoming.inactiveCharacterIds.every((id) => typeof id === "string")
      ) {
        return reply.status(400).send({ error: "inactiveCharacterIds must be an array of strings" });
      }
      const characterIds: string[] =
        typeof chat.characterIds === "string"
          ? JSON.parse(chat.characterIds)
          : Array.isArray(chat.characterIds)
            ? chat.characterIds
            : [];
      const validIds = new Set(characterIds);
      incoming.inactiveCharacterIds = Array.from(
        new Set((incoming.inactiveCharacterIds as string[]).filter((id) => validIds.has(id))),
      );
    }
    if (incoming.excludedLorebookIds !== undefined) {
      if (
        !Array.isArray(incoming.excludedLorebookIds) ||
        !incoming.excludedLorebookIds.every((id) => typeof id === "string")
      ) {
        return reply.status(400).send({ error: "excludedLorebookIds must be an array of strings" });
      }
      incoming.excludedLorebookIds = Array.from(new Set(incoming.excludedLorebookIds as string[]));
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "macroVariables")) {
      // Chat variables are merged, never replaced: a generation running right
      // now persists its own {{setvar}} writes into this same map, and metadata
      // patches replace top-level keys, so sending the whole map would drop
      // whatever that generation just saved. A null value means "remove this
      // name" — an absent name is simply untouched.
      const rawVariables = incoming.macroVariables;
      if (!rawVariables || typeof rawVariables !== "object" || Array.isArray(rawVariables)) {
        return reply.status(400).send({ error: "macroVariables must be an object" });
      }
      // This branch answers on its own, so it must not swallow the handling the
      // keys below would have received.
      if (Object.keys(incoming).length > 1) {
        return reply.status(400).send({ error: "macroVariables must be patched on its own" });
      }
      const removedNames = new Set<string>();
      // Null-prototype: assigning a string to a plain object's "__proto__" key
      // hits the prototype setter and is silently dropped, so an existing
      // variable of that name (only {{setvar}} can create one) would never
      // update. Spreading this later copies the key as an own property.
      const changedValues: Record<string, string> = Object.create(null) as Record<string, string>;
      for (const [name, value] of Object.entries(rawVariables as Record<string, unknown>)) {
        if (!CHAT_VARIABLE_STORED_NAME_RE.test(name)) {
          return reply.status(400).send({ error: `Invalid chat variable name: ${name}` });
        }
        if (value === null) {
          removedNames.add(name);
          continue;
        }
        if (typeof value !== "string") {
          return reply.status(400).send({ error: `Chat variable ${name} must be a string or null` });
        }
        if (value.length > MAX_CHAT_VARIABLE_VALUE_LENGTH) {
          return reply.status(400).send({ error: `Chat variable ${name} is too long` });
        }
        changedValues[name] = value;
      }
      const { normalizeChatMacroVariables } = await import("../services/prompt/index.js");
      let overflowed = false;
      let invalidName: string | undefined;
      const updated = await storage.patchMetadata(req.params.id, (freshMeta) => {
        const saved = normalizeChatMacroVariables(freshMeta.macroVariables);
        // Only names that still exist may use legacy setvar spelling.
        invalidName = Object.keys(changedValues).find(
          (name) => !Object.hasOwn(saved, name) && validateChatVariableName(name) !== null,
        );
        if (invalidName !== undefined) return {};
        const merged = { ...saved, ...changedValues };
        for (const name of removedNames) delete merged[name];
        // normalizeChatMacroVariables keeps only the first MAX_CHAT_VARIABLES
        // entries, so without this a name past the cap would be dropped while
        // the request reported success.
        if (Object.keys(merged).length > MAX_CHAT_VARIABLES) {
          overflowed = true;
          return {}; // change nothing; `incoming` still holds the unvalidated map
        }
        return { macroVariables: normalizeChatMacroVariables(merged) };
      });
      if (invalidName !== undefined) {
        return reply.status(400).send({ error: `Invalid chat variable name: ${invalidName}` });
      }
      if (overflowed) {
        return reply.status(400).send({ error: `A chat cannot hold more than ${MAX_CHAT_VARIABLES} variables` });
      }
      return updated ? normalizeChatForResponse(updated) : updated;
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "groupChatMode")) {
      // Store only a mode generation understands, so the drawer and the prompt never read it differently.
      incoming.groupChatMode = normalizeGroupChatMode(incoming.groupChatMode);
    }
    if (incoming.conversationSchedulesEnabled === false) {
      // Chat-scoped only: drop this chat's cached copy, but leave the character
      // card alone. The schedule belongs to the character and other chats may
      // still be using it, so resetting the card's presence here would reach
      // outside this chat.
      incoming.characterSchedules = undefined;
      incoming.scheduleWeekStart = undefined;
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "summaryMaxTokens")) {
      incoming.summaryMaxTokens = clampRoleplaySummaryMaxTokens(incoming.summaryMaxTokens);
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "summaryIncludeHeaders")) {
      incoming.summaryIncludeHeaders =
        typeof incoming.summaryIncludeHeaders === "boolean" ? incoming.summaryIncludeHeaders : null;
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "summaryPrivateNotes")) {
      incoming.summaryPrivateNotes =
        typeof incoming.summaryPrivateNotes === "boolean" ? incoming.summaryPrivateNotes : null;
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "summaryContextSources")) {
      const sources = incoming.summaryContextSources;
      incoming.summaryContextSources =
        sources && typeof sources === "object" && !Array.isArray(sources)
          ? normalizeChatSummaryContextSources(sources)
          : null;
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "summaryReadBehind")) {
      incoming.summaryReadBehind = normalizeSummaryReadBehind(incoming.summaryReadBehind);
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "summaryPreviousCount")) {
      incoming.summaryPreviousCount =
        incoming.summaryPreviousCount === null ||
        incoming.summaryPreviousCount === undefined ||
        incoming.summaryPreviousCount === ""
          ? null
          : clampChatSummaryPreviousCount(incoming.summaryPreviousCount);
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "illustratorRunInterval")) {
      // Numbers clamp to 0-100; anything else returns the chat to the agent's Run Interval.
      incoming.illustratorRunInterval = normalizeIllustratorRunInterval(incoming.illustratorRunInterval);
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "illustratorVideoRunInterval")) {
      // Same 0-100 range; anything else returns the chat to the agent's Video Run Interval.
      incoming.illustratorVideoRunInterval = normalizeIllustratorRunInterval(incoming.illustratorVideoRunInterval);
    }
    if (
      Object.prototype.hasOwnProperty.call(incoming, "noodleTimelineContextEnabled") &&
      typeof incoming.noodleTimelineContextEnabled !== "boolean"
    ) {
      return reply.status(400).send({ error: "noodleTimelineContextEnabled must be a boolean" });
    }
    if (
      Object.prototype.hasOwnProperty.call(incoming, "slurp2ActivityContextEnabled") &&
      typeof incoming.slurp2ActivityContextEnabled !== "boolean"
    ) {
      return reply.status(400).send({ error: "slurp2ActivityContextEnabled must be a boolean" });
    }
    if (
      Object.prototype.hasOwnProperty.call(incoming, "conversationFollowRoleplayTime") &&
      typeof incoming.conversationFollowRoleplayTime !== "boolean"
    ) {
      return reply.status(400).send({ error: "conversationFollowRoleplayTime must be a boolean" });
    }
    return withChatMetadataPatchQueue(req.params.id, async () => {
      // Check the pair this patch will actually save, after earlier queued changes have landed.
      // A ruleset-only change must also agree with the saved style (classic when unspecified).
      if (Object.hasOwn(incoming, "gameRuleset") || Object.hasOwn(incoming, "gameCombatStyle")) {
        const freshChat = await storage.getById(req.params.id);
        if (!freshChat) return notFound(reply, "Chat not found");
        const next = { ...parseChatMetadata(freshChat.metadata), ...incoming };
        const resolved = resolveGameRuleset(next, await loadRulesetRegistry(app.db));
        if (
          resolved.status === "ok" &&
          !rulesetAllowsCombatStyle(resolved.definition, next.gameCombatStyle as string | null | undefined)
        ) {
          return reply.status(400).send({
            error: `This game's ruleset plays battles only as ${rulesetCombatStyles(resolved.definition)!.join(", ")}.`,
            code: "combat_style_not_allowed",
          });
        }
      }
      const cancelReplacedAdvancedMemory = (previous: Record<string, unknown>, saved: Record<string, unknown>) => {
        if (
          incoming.enableMemoryRecall === true &&
          !normalizeAdvancedMemorySettings(saved.advancedMemory).enabled &&
          normalizeAdvancedMemorySettings(previous.advancedMemory).enabled
        ) {
          createAdvancedMemoryService(app.db).cancelActiveOperation(req.params.id);
        }
      };
      const mergeIncoming = (freshMeta: Record<string, unknown>) => ({
        ...incoming,
        ...(attachmentPatch
          ? {
              agentLorebookAttachments: mergeAgentLorebookAttachments(
                freshMeta.agentLorebookAttachments,
                attachmentPatch,
              ),
            }
          : {}),
      });
      if (
        (Object.prototype.hasOwnProperty.call(incoming, "hideSummarisedMessages") &&
          typeof incoming.hideSummarisedMessages === "boolean") ||
        Object.prototype.hasOwnProperty.call(incoming, "historyDropStep") ||
        Object.prototype.hasOwnProperty.call(incoming, "advancedMemory") ||
        Object.prototype.hasOwnProperty.call(incoming, "enableMemoryRecall")
      ) {
        const updated = await storage.patchMetadata(
          req.params.id,
          async (freshMeta) => ({
            ...mergeIncoming(freshMeta),
            // Hide against the settings as storage saves them: turning on Memory Recall turns Advanced Memory off.
            ...(await summaryHidingPatch(storage, req.params.id, freshMeta, {
              ...freshMeta,
              ...exclusiveMemoryRecallPatch(freshMeta, mergeIncoming(freshMeta)),
            })),
          }),
          // Hiding and showing rewrite the entries' hidden ids, so the updater reads them and the reply carries them.
          { metadataQueueHeld: true, afterWrite: cancelReplacedAdvancedMemory, withSummaryEntries: true },
        );
        return updated ? normalizeChatForResponse(await withSummaryEntries(updated)) : updated;
      }
      // Rearranging windows or dismissing their hint is a view preference, not new chat activity.
      const changedKeys = Object.keys(incoming);
      const viewOnly =
        changedKeys.length > 0 &&
        changedKeys.every((key) => key === "windowLayout" || key === "chatSettingsHintDismissed");
      // A save that carries summary entries replaces the chat's rows (#10629), and its reply carries them back.
      const savesSummaryEntries = Object.hasOwn(incoming, "summaryEntries");
      const updated = await storage.patchMetadata(req.params.id, mergeIncoming, {
        metadataQueueHeld: true,
        touchUpdatedAt: !viewOnly,
        afterWrite: cancelReplacedAdvancedMemory,
        withSummaryEntries: savesSummaryEntries,
      });
      if (!updated) return updated;
      return normalizeChatForResponse(savesSummaryEntries ? await withSummaryEntries(updated) : updated);
    });
  });

  // Mark a chat as having autonomous messages the user has not viewed yet.
  app.post<{ Params: { id: string } }>("/:id/autonomous-unread", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const input = markAutonomousUnreadSchema.parse(req.body ?? {});
    const updated = await storage.markAutonomousUnread(req.params.id, input);
    return updated ? normalizeChatForResponse(updated) : updated;
  });

  app.patch<{ Params: { id: string; entryId: string } }>("/:id/lorebook-entries/:entryId", async (req, reply) => {
    const parsed = z.object({ enabled: z.boolean() }).strict().safeParse(req.body);
    if (!parsed.success) return reply.status(400).send({ error: "enabled must be a boolean" });
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const lorebooks = createLorebooksStorage(app.db);
    const entry = (await lorebooks.getEntry(req.params.entryId)) as unknown as LorebookEntry | null;
    if (!entry) return notFound(reply, "Lorebook entry not found");
    const book = await lorebooks.getById(String(entry.lorebookId));
    const metadata = parseChatMetadata(chat.metadata);
    const characterIds = resolveActiveCharacterIds(resolveChatCharacterIds(chat.characterIds), metadata, {
      mode: chat.mode,
      allowEmpty: true,
    });
    const identity = await resolveChatUserIdentity(createCharactersStorage(app.db), chat);
    if (identity?.source === "character" && !characterIds.includes(identity.id)) characterIds.push(identity.id);
    if (
      !book ||
      !filterRelevantLorebooks([book as unknown as Lorebook], {
        chatId: chat.id,
        characterIds,
        personaId: identity?.source === "persona" ? identity.id : null,
        activeLorebookIds: Array.isArray(metadata.activeLorebookIds) ? (metadata.activeLorebookIds as string[]) : [],
        ...resolveLorebookScopeExclusions(chat.mode, metadata),
      }).length
    )
      return notFound(reply, "Lorebook entry not available in this chat");
    if (parsed.data.enabled && !entry.enabled) {
      return reply.status(409).send({ error: "Enable this entry in its lorebook first" });
    }
    // Preserve a running countdown; re-enabling an exhausted entry starts its authored budget again.
    const updated = await storage.patchMetadata(req.params.id, (current) => {
      const overrides = {
        ...(resolveEntryStateOverrides(current.entryStateOverrides ?? current.lorebookEntryStateOverrides) ?? {}),
      };
      const override = { ...overrides[req.params.entryId] };
      if (parsed.data.enabled) {
        delete override.enabled;
        if (typeof override.ephemeral === "number" && override.ephemeral <= 0) delete override.ephemeral;
      } else override.enabled = false;
      if (Object.keys(override).length) overrides[req.params.entryId] = override;
      else delete overrides[req.params.entryId];
      return { entryStateOverrides: overrides };
    });
    if (!updated) return notFound(reply, "Chat not found");
    return normalizeChatForResponse(updated);
  });

  // Clear autonomous unread state when the user views the relevant chat.
  app.delete<{ Params: { id: string } }>("/:id/autonomous-unread", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const updated = await storage.clearAutonomousUnread(req.params.id);
    return updated ? normalizeChatForResponse(updated) : updated;
  });

  // Update chat summaries (entry-level merge for day/week summaries).
  // Dedicated from generic metadata PATCH so concurrent user edits don't overwrite
  // the entire daySummaries/weekSummaries maps — patchMetadata serializes the
  // read-modify-write per chat and merges per-entry onto fresh metadata, so a
  // queued in-flight generation write can't interleave between the read and write
  // and clobber user edits on other keys.
  app.patch<{ Params: { id: string } }>("/:id/summaries", async (req, reply) => {
    const parsed = summariesPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid summaries payload", issues: parsed.error.issues });
    }
    const updated = await storage.patchMetadata(req.params.id, (current) => ({
      daySummaries: {
        ...((current.daySummaries as Record<string, unknown>) ?? {}),
        ...(parsed.data.daySummaries ?? {}),
      },
      weekSummaries: {
        ...((current.weekSummaries as Record<string, unknown>) ?? {}),
        ...(parsed.data.weekSummaries ?? {}),
      },
    }));
    if (!updated) return notFound(reply, "Chat not found");
    return normalizeChatForResponse(updated);
  });

  // Update rolling summary entries without replacing unrelated chat metadata.
  app.patch<{ Params: { id: string }; Body: SummaryEntriesPatchBody }>("/:id/summary-entries", async (req, reply) => {
    const body = req.body;
    let deleteEntryIds: string[] = [];
    if (!body || typeof body !== "object" || !("operation" in body)) {
      return reply.status(400).send({ error: "Invalid summary entry operation" });
    }
    if (body.operation === "replace") {
      if (
        !body.entry ||
        typeof body.entry.id !== "string" ||
        !body.entry.id.trim() ||
        typeof body.entry.content !== "string" ||
        (!body.entry.content.trim() && normalizeChatSummaryPrivateNotes(body.entry.privateNotes).length === 0)
      ) {
        return reply.status(400).send({ error: "replace requires entry.id and entry.content or private notes" });
      }
    } else if (body.operation === "delete") {
      const requestedIds = Array.isArray(body.entryIds) ? body.entryIds : [body.entryId];
      if (
        requestedIds.length === 0 ||
        !requestedIds.every((id) => typeof id === "string" && id.trim()) ||
        new Set(requestedIds).size !== requestedIds.length
      ) {
        return reply.status(400).send({ error: "delete requires entryId or unique entryIds" });
      }
      deleteEntryIds = requestedIds as string[];
    } else if (body.operation === "toggle") {
      const ids = body.entryIds ?? [body.entryId];
      if (
        !Array.isArray(ids) ||
        !ids.length ||
        !ids.every((id) => typeof id === "string" && id.trim()) ||
        new Set(ids).size !== ids.length ||
        typeof body.enabled !== "boolean"
      ) {
        return reply.status(400).send({ error: "toggle requires entryId or unique entryIds and enabled" });
      }
    } else if (body.operation === "keep") {
      if (typeof body.entryId !== "string" || !body.entryId.trim()) {
        return reply.status(400).send({ error: "keep requires entryId" });
      }
    } else if (body.operation === "reorder") {
      if (
        !Array.isArray(body.entryIds) ||
        body.entryIds.length === 0 ||
        !body.entryIds.every((id) => typeof id === "string" && id.trim()) ||
        new Set(body.entryIds).size !== body.entryIds.length
      ) {
        return reply.status(400).send({ error: "reorder requires unique entryIds" });
      }
    } else {
      return reply.status(400).send({ error: "Unsupported summary entry operation" });
    }

    // A new entry written for a message range covers and hides that range exactly as Generate does.
    const rangeEntry = body.operation === "replace" && body.entry.sourceMode === "range" ? body.entry : null;
    if (rangeEntry) {
      const chat = await storage.getById(req.params.id);
      if (!chat) return notFound(reply, "Chat not found");
      const meta = await metaWithSummaryEntries(chat);
      const existingEntries = normalizeChatSummaryEntries(meta.summaryEntries, {
        legacySummary: typeof meta.summary === "string" ? meta.summary : null,
      });
      if (!existingEntries.some((entry) => entry.id === rangeEntry.id)) {
        const { rangeStartIndex, rangeEndIndex } = rangeEntry;
        if (
          !Number.isInteger(rangeStartIndex) ||
          !Number.isInteger(rangeEndIndex) ||
          rangeStartIndex! < 1 ||
          rangeEndIndex! < 1
        ) {
          return reply
            .status(400)
            .send({ error: "Summary ranges need positive whole message numbers", code: "invalid" });
        }
        const selection = selectSummaryRangeMessages(
          await storage.listMessages(req.params.id),
          rangeStartIndex! - 1,
          rangeEndIndex! - 1,
        );
        if ("error" in selection) return reply.status(400).send({ error: selection.error, code: selection.code });
        const {
          hiddenMessageIds: _hiddenMessageIds,
          sourceFingerprint: _sourceFingerprint,
          editedByHand: _editedByHand,
          ...entry
        } = rangeEntry;
        const { updatedChat } = await appendSummaryEntryHidingMessages(req, {
          ...entry,
          // Written by hand for these messages as they read now (#10996).
          editedByHand: true,
          sourceFingerprint: fingerprintSummaryMessages(selection.messages),
          messageCount: selection.messages.length,
          rangeStartIndex: selection.rangeStartIndex,
          rangeEndIndex: selection.rangeEndIndex,
          messageIds: selection.messages.map((message) => message.id),
        });
        if (!updatedChat) return notFound(reply, "Chat not found");
        return normalizeChatForResponse(updatedChat);
      }
    }

    // Keep as is: the entry takes a fingerprint of its messages as they read now (#10996).
    let keepTexts: Map<string, string> | null = null;
    let keepChatMode: string | null = null;
    if (body.operation === "keep") {
      const chat = await storage.getById(req.params.id);
      if (!chat) return notFound(reply, "Chat not found");
      keepChatMode = chat.mode;
      // Advanced Memory owns its summaries: nothing is marked there, so Keep must not write to them either.
      if (!summaryStalenessTracked(chat.mode, parseExtra(chat.metadata) as Record<string, unknown>)) {
        return reply
          .status(409)
          .send({ error: "Only Roleplay chats without Advanced Memory track changed messages", code: "unsupported" });
      }
      keepTexts = summarySourceTexts(await storage.listMessages(req.params.id));
    }
    let reorderConflict = false;
    let keepRefused = false;
    const updated = await storage.patchMetadata(
      req.params.id,
      async (freshMeta) => {
        // Advanced Memory turned on since the check above: its entries stay as they are.
        if (body.operation === "keep" && !summaryStalenessTracked(keepChatMode, freshMeta)) {
          keepRefused = true;
          return {};
        }
        const entries = normalizeChatSummaryEntries(freshMeta.summaryEntries, {
          legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
        });
        let nextEntries: ChatSummaryEntry[];

        if (body.operation === "replace") {
          const now = new Date().toISOString();
          const existing = entries.find((entry) => entry.id === body.entry.id);
          // The fingerprint and the hand-edit mark are the server's: a client copy never sets them (#10996).
          const { sourceFingerprint: _sourceFingerprint, editedByHand: _editedByHand, ...edit } = body.entry;
          const replacement = createChatSummaryEntry(
            {
              ...existing,
              ...edit,
              id: body.entry.id,
              content: body.entry.content,
              sourceFingerprint: existing?.sourceFingerprint,
              editedByHand: existing?.editedByHand,
              updatedAt: now,
              createdAt: existing?.createdAt ?? body.entry.createdAt ?? now,
            },
            { createId: newId, now },
          );
          if (!existing || summaryEntryTextChanged(existing, replacement)) replacement.editedByHand = true;
          nextEntries = entries.some((entry) => entry.id === replacement.id)
            ? entries.map((entry) => (entry.id === replacement.id ? replacement : entry))
            : [...entries, replacement];
        } else if (body.operation === "delete") {
          const deletedIds = new Set(deleteEntryIds);
          // Restore visibility from the same serialized metadata snapshot we
          // remove from. Unhiding first leaves a benign visible+summarised state
          // if the later metadata write fails, never hidden messages with no
          // retained summary to justify them.
          const toUnhide = getChatSummaryMessageIdsToUnhideAfterDelete(entries, deletedIds);
          if (toUnhide.length > 0) {
            await storage.bulkSetHiddenFromAI(req.params.id, toUnhide, false);
          }
          nextEntries = entries.filter((entry) => !deletedIds.has(entry.id));
        } else if (body.operation === "toggle") {
          const now = new Date().toISOString();
          const toggledIds = new Set(body.entryIds ?? [body.entryId]);
          nextEntries = entries.map((entry) =>
            toggledIds.has(entry.id) ? { ...entry, enabled: body.enabled, updatedAt: now } : entry,
          );
        } else if (body.operation === "reorder") {
          const entriesById = new Map(entries.map((entry) => [entry.id, entry]));
          if (body.entryIds.length !== entries.length || body.entryIds.some((id) => !entriesById.has(id))) {
            reorderConflict = true;
            nextEntries = entries;
          } else {
            nextEntries = body.entryIds.map((id) => entriesById.get(id)!);
          }
        } else if (body.operation === "keep" && keepTexts) {
          // Only the fingerprint changes: the text, and so its vector, stay as they are.
          nextEntries = entries.map((entry) =>
            entry.id === body.entryId && entry.messageIds?.length
              ? { ...entry, sourceFingerprint: summarySourceFingerprint(entry.messageIds, keepTexts) }
              : entry,
          );
        } else {
          nextEntries = entries;
        }

        return {
          summaryEntries: nextEntries,
          summary: compileChatSummaryEntries(nextEntries),
        };
      },
      { withSummaryEntries: true },
    );

    if (reorderConflict) {
      return reply.status(409).send({ error: "Summary entries changed before they could be reordered" });
    }
    if (keepRefused) {
      return reply
        .status(409)
        .send({ error: "Only Roleplay chats without Advanced Memory track changed messages", code: "unsupported" });
    }
    if (!updated) return notFound(reply, "Chat not found");
    return normalizeChatForResponse(await withSummaryEntries(updated));
  });

  app.post<{
    Params: { id: string };
    Body: {
      kind?: unknown;
      text?: unknown;
      payload?: unknown;
      agentName?: unknown;
      agentType?: unknown;
    };
  }>("/:id/agent-write-approval/commit", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");

    const body = req.body ?? {};
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) return reply.status(400).send({ error: "Approval text is required" });

    if (body.kind === "summary_update") {
      const payload = isRecord(body.payload) ? body.payload : {};
      // Mapped to character ids when the proposal was made (#10960).
      const summaryPrivateNotes = normalizeChatSummaryPrivateNotes(payload.privateNotes);
      const messageIds = Array.isArray(payload.messageIds)
        ? payload.messageIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        : [];
      const messageCount =
        typeof payload.messageCount === "number" && Number.isFinite(payload.messageCount)
          ? Math.max(1, Math.trunc(payload.messageCount))
          : messageIds.length || undefined;
      const promptTemplateId =
        typeof payload.promptTemplateId === "string" && payload.promptTemplateId.trim()
          ? payload.promptTemplateId.trim()
          : null;
      const summaryTitle = normalizeChatSummaryTitle(payload.summaryTitle);
      const summaryTimeframe = normalizeChatSummaryTimeframe(payload.summaryTimeframe);
      // Taken when the proposal was written, so an edit made before Accept still shows (#10996).
      const sourceFingerprint =
        messageIds.length > 0 && isSummarySourceFingerprint(payload.sourceFingerprint) ? payload.sourceFingerprint : "";
      const rangeStartIndex =
        typeof payload.rangeStartIndex === "number" &&
        Number.isInteger(payload.rangeStartIndex) &&
        payload.rangeStartIndex > 0
          ? payload.rangeStartIndex
          : undefined;
      const rangeEndIndex =
        typeof payload.rangeEndIndex === "number" &&
        Number.isInteger(payload.rangeEndIndex) &&
        payload.rangeEndIndex > 0
          ? payload.rangeEndIndex
          : undefined;
      let combined: string | null = text;
      let createdEntry: ChatSummaryEntry | null = null;
      let summaryEntries: ChatSummaryEntry[] = [];
      const updated = await storage.patchMetadata(
        req.params.id,
        (freshMeta) => {
          const now = new Date().toISOString();
          const result = appendChatSummaryEntryToMetadata(
            freshMeta,
            {
              kind: "rolling",
              origin: "automated",
              sourceMode: "agent",
              ...(summaryTitle ? { title: summaryTitle } : {}),
              ...(summaryTimeframe ? { timeframe: summaryTimeframe } : {}),
              content: text,
              ...(summaryPrivateNotes.length > 0 ? { privateNotes: summaryPrivateNotes } : {}),
              enabled: true,
              ...(messageCount ? { messageCount } : {}),
              ...(rangeStartIndex ? { rangeStartIndex } : {}),
              ...(rangeEndIndex ? { rangeEndIndex } : {}),
              ...(messageIds.length > 0 ? { messageIds } : {}),
              ...(sourceFingerprint ? { sourceFingerprint } : {}),
              ...(typeof payload.proposedText === "string" && payload.proposedText.trim() !== text
                ? { editedByHand: true }
                : {}),
              promptTemplateId,
              createdAt: now,
              updatedAt: now,
            },
            { createId: newId, now },
          );
          combined = result.summary;
          createdEntry = result.entry;
          summaryEntries = result.entries;
          return {
            summary: result.summary,
            summaryEntries: result.entries,
          };
        },
        { withSummaryEntries: true },
      );
      if (!updated) return notFound(reply, "Chat not found");
      // Auto-hide is intentionally NOT applied on the approval-gated commit path:
      // the proposal's messageIds/ordering are captured at proposal time but the
      // entry commits later, so hiding here could target a drifted snapshot.
      // Approval-gated chats hide via the manual popover toggle; only the inline
      // auto-summary path (no approval delay) auto-hides.
      return { ok: true, summary: combined, entry: createdEntry, entries: summaryEntries };
    }

    if (body.kind === "lorebook_update") {
      const payload = isRecord(body.payload) ? body.payload : {};
      const updates = parseLorebookWriteApprovalText(text);
      if (updates.length === 0) {
        return reply.status(400).send({ error: "No lorebook entries found in approval text" });
      }
      const preferredTargetLorebookId =
        typeof payload.preferredTargetLorebookId === "string" && payload.preferredTargetLorebookId.trim()
          ? payload.preferredTargetLorebookId.trim()
          : null;
      const writableLorebookIds = Array.isArray(payload.writableLorebookIds)
        ? payload.writableLorebookIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
        : null;
      const writableLorebooks = Array.isArray(payload.writableLorebooks)
        ? payload.writableLorebooks.flatMap((book) => {
            if (!isRecord(book) || typeof book.id !== "string" || typeof book.name !== "string") return [];
            return [{ id: book.id, name: book.name }];
          })
        : undefined;
      const lorebooksStore = createLorebooksStorage(app.db);
      // The proposal payload round-trips the turn provenance captured at
      // proposal time; entries applied here are anchored to the same turn so
      // message deletion can cascade them. Older clients that dropped the
      // unknown payload keys degrade to unstamped (cascade-ineligible) writes.
      const approvalRefs = Array.isArray(payload.sourceMessageRefs)
        ? payload.sourceMessageRefs.flatMap((ref) => {
            if (!isRecord(ref) || typeof ref.id !== "string" || !ref.id.trim()) return [];
            const swipeIndex = (ref as { swipeIndex?: unknown }).swipeIndex;
            return [{ id: ref.id, swipeIndex: typeof swipeIndex === "number" ? swipeIndex : null }];
          })
        : undefined;
      const targetLorebookId = await persistLorebookKeeperUpdates({
        lorebooksStore,
        chatId: req.params.id,
        chatName: (chat as { name?: string | null }).name,
        preferredTargetLorebookId,
        writableLorebookIds,
        allowTargetRouting: payload.allowTargetRouting !== false,
        namesAreVerbatim: true,
        writerOrder: parseLorebookWriterOrder(payload.writerOrder),
        writableLorebooks,
        lorebookNamingScheme: getLorebookNamingScheme({ lorebookNamingScheme: payload.lorebookNamingScheme }),
        worldName:
          typeof payload.worldName === "string" && payload.worldName.trim()
            ? payload.worldName.trim()
            : (chat as { name?: string | null }).name,
        sourceAgentId:
          typeof payload.sourceAgentId === "string" && payload.sourceAgentId.trim()
            ? payload.sourceAgentId
            : "lorebook-keeper",
        sourceMessageRefs: approvalRefs,
        updates,
      });
      return { ok: true, targetLorebookId };
    }

    return reply.status(400).send({ error: "Unsupported agent write approval kind" });
  });

  // Generate any missing conversation day/week summaries on demand. This uses
  // the same summary pipeline as conversation generation, but scans the full
  // scoped chat history so old failed days remain recoverable.
  app.post<{ Params: { id: string } }>("/:id/backfill-summaries", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    if (chat.mode !== "conversation") return reply.status(400).send({ error: "Not a conversation chat" });

    const body = (req.body ?? {}) as Record<string, unknown>;
    const maxMissingDays = Math.max(1, Math.min(60, Math.floor(Number(body.maxMissingDays) || 14)));
    const chatMeta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});

    const connections = createConnectionsStorage(app.db);
    const resolvedSummaryConnection = await resolveChatSummaryConnection({
      chatConnectionId: chat.connectionId,
      chatMetadata: chatMeta,
      connections,
      resolveBaseUrl,
    });
    if (!resolvedSummaryConnection.ok) {
      return reply.status(400).send({
        error: resolvedSummaryConnection.error,
        warnings: resolvedSummaryConnection.warnings,
      });
    }
    if (resolvedSummaryConnection.warnings.length > 0) {
      logger.warn(
        {
          chatId: req.params.id,
          connectionId: resolvedSummaryConnection.connectionId,
          source: resolvedSummaryConnection.source,
          warnings: resolvedSummaryConnection.warnings,
        },
        "[conversation-summary] Resolved backfill summary connection after fallback",
      );
    }

    const characterIds: string[] = Array.isArray(chat.characterIds)
      ? chat.characterIds
      : typeof chat.characterIds === "string"
        ? JSON.parse(chat.characterIds)
        : [];
    const charactersStore = createCharactersStorage(app.db);
    const charIdToName = new Map<string, string>();
    for (const characterId of characterIds) {
      const row = await charactersStore.getById(characterId);
      if (!row) continue;
      try {
        const data = JSON.parse(row.data as string);
        charIdToName.set(characterId, typeof data.name === "string" && data.name.trim() ? data.name : "Character");
      } catch {
        charIdToName.set(characterId, "Character");
      }
    }

    const identity = await resolveChatUserIdentity(charactersStore, chat);
    const personaName = identity?.name ?? "User";

    const allMessages = await storage.listMessages(req.params.id);
    let startIdx = 0;
    for (let i = allMessages.length - 1; i >= 0; i--) {
      const extra = parseExtra(allMessages[i]!.extra);
      if (extra.isConversationStart) {
        startIdx = i;
        break;
      }
    }
    const scopedMessages = startIdx > 0 ? allMessages.slice(startIdx) : allMessages;

    const result = await generateMissingConversationSummaries({
      messages: scopedMessages,
      metadata: chatMeta,
      provider: resolvedSummaryConnection.provider,
      model: resolvedSummaryConnection.model,
      personaName,
      charIdToName,
      rolloverHour: Math.max(0, Math.min(11, Math.floor((chatMeta.dayRolloverHour as number | undefined) ?? 4))),
      // Key days the way generation does, by the chat's own timezone, so other chats can find them.
      timeZone: resolveConversationTimeZone(chatMeta),
      maxTokens: clampRoleplaySummaryMaxTokens(chatMeta.summaryMaxTokens),
      maxMissingDays,
    });

    for (const failure of result.failedDays) {
      logger.warn(
        { chatId: req.params.id, date: failure.date, err: failure.error },
        "[conversation-summary] manual backfill failed day summary",
      );
    }
    for (const failure of result.failedWeeks) {
      logger.warn(
        { chatId: req.params.id, weekKey: failure.weekKey, err: failure.error },
        "[conversation-summary] manual backfill failed week summary",
      );
    }

    const hasNewSummaries =
      Object.keys(result.newlyGeneratedDays).length > 0 || Object.keys(result.newlyConsolidatedWeeks).length > 0;
    if (hasNewSummaries) {
      await storage.patchMetadata(req.params.id, (freshMeta) => {
        const existingDaySummaries = (freshMeta.daySummaries as Record<string, unknown> | undefined) ?? {};
        const existingWeekSummaries = (freshMeta.weekSummaries as Record<string, unknown> | undefined) ?? {};
        return {
          ...freshMeta,
          daySummaries: { ...existingDaySummaries, ...result.newlyGeneratedDays },
          weekSummaries: { ...existingWeekSummaries, ...result.newlyConsolidatedWeeks },
        };
      });
    }

    return {
      generatedDays: Object.keys(result.newlyGeneratedDays),
      consolidatedWeeks: Object.keys(result.newlyConsolidatedWeeks),
      failedDays: result.failedDays,
      failedWeeks: result.failedWeeks,
      missingDayCount: result.missingDayCount,
      processedDayCount: result.processedDayCount,
      remainingMissingDayCount: result.remainingMissingDayCount,
    };
  });

  // Chat Connections (OOC ↔ Roleplay)

  // Connect two chats bidirectionally
  app.post<{ Params: { id: string } }>("/:id/connect", async (req, reply) => {
    const { targetChatId } = req.body as { targetChatId: string };
    if (!targetChatId || typeof targetChatId !== "string") {
      return reply.status(400).send({ error: "targetChatId is required" });
    }
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const target = await storage.getById(targetChatId);
    if (!target) return notFound(reply, "Target chat not found");
    // Don't allow self-connection
    if (req.params.id === targetChatId) {
      return reply.status(400).send({ error: "Cannot connect a chat to itself" });
    }
    await storage.connectChats(req.params.id, targetChatId);
    return { connected: true, chatId: req.params.id, targetChatId };
  });

  // The other half of a deleted persona DM goes through its own chat's delete path, so a Roleplay's summaries and
  // memory are trimmed with it. After the first delete: a failure here leaves that one partner row behind (the
  // user can delete it) and never undoes the delete that was asked for. Returns the chats that changed.
  type PersonaDmPartner = { chatId: string; messageId: string };
  const deletePersonaDmPartners = async (partners: PersonaDmPartner[]): Promise<string[]> => {
    const changed: string[] = [];
    for (const partner of partners) {
      try {
        await createAdvancedMemoryService(app.db).deleteMessages(partner.chatId, () =>
          storage.removeMessage(partner.messageId),
        );
        changed.push(partner.chatId);
      } catch (error) {
        logger.warn(error, "[chats] Could not delete persona DM partner message %s", partner.messageId);
      }
    }
    return changed;
  };

  // The player texts a character from a Roleplay (/dm, #10937). The client asks for the reply afterwards.
  app.post<{ Params: { id: string } }>("/:id/persona-dm", async (req, reply) => {
    const body = (req.body ?? {}) as { characterId?: unknown; message?: unknown; private?: unknown };
    // No character texts everyone in the linked chat, which has no private form.
    const characterId = typeof body.characterId === "string" && body.characterId ? body.characterId : null;
    if (body.characterId != null && characterId === null) {
      return reply.status(400).send({ error: "characterId must be a character id" });
    }
    if (characterId === null && body.private === true) {
      return reply.status(400).send({ error: "A private text needs a character" });
    }
    if (typeof body.message !== "string" || !body.message.trim()) {
      return reply.status(400).send({ error: "message is required" });
    }
    if (body.message.length > PERSONA_DM_MAX_LENGTH) {
      return reply.status(400).send({ error: `message is longer than ${PERSONA_DM_MAX_LENGTH} characters` });
    }
    const chat = await storage.getById(req.params.id);
    if (!chat || chat.mode !== "roleplay") return notFound(reply, "Roleplay chat not found");
    // Anyone in the story or in its linked Conversation.
    const linked = chat.connectedChatId ? await storage.getById(chat.connectedChatId) : null;
    const reachable = new Set([
      ...parseChatCharacterIdsForDm(chat.characterIds),
      ...(linked?.mode === "conversation" ? parseChatCharacterIdsForDm(linked.characterIds) : []),
    ]);
    if (characterId !== null && !reachable.has(characterId)) {
      return reply.status(400).send({ error: "That character is not in this Roleplay or its linked chat" });
    }
    const charactersStore = createCharactersStorage(app.db);
    const character = characterId !== null ? await charactersStore.getById(characterId) : null;
    // Everyone: the linked chat is the one named on the card.
    const characterName =
      characterId === null
        ? linked?.mode === "conversation"
          ? (linked.name?.trim() ?? "")
          : ""
        : character
          ? readCharacterNameFromRow(character)
          : "";
    if (!characterName) {
      return characterId === null
        ? reply.status(400).send({ error: "This Roleplay has no linked chat" })
        : notFound(reply, "Character not found");
    }
    const persona = await resolveChatUserIdentity(charactersStore, chat);
    try {
      return await sendPersonaRoleplayDm({
        chats: storage,
        roleplayChatId: chat.id,
        characterId,
        characterName,
        personaName: persona?.name?.trim() || "User",
        personaSnapshot: persona ? personaSnapshotFromIdentity(persona) : null,
        message: body.message,
        private: body.private === true,
      });
    } catch (error) {
      if (error instanceof PersonaDmError) return reply.status(400).send({ error: error.message });
      throw error;
    }
  });

  // Disconnect a chat from its partner
  app.post<{ Params: { id: string } }>("/:id/disconnect", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    await storage.disconnectChat(req.params.id);
    await storage.deleteInfluencesForChat(req.params.id);
    await storage.deleteNotesForChat(req.params.id);
    return { disconnected: true };
  });

  // List pending OOC influences for a chat
  app.get<{ Params: { id: string } }>("/:id/influences", async (req) => {
    return storage.listPendingInfluences(req.params.id);
  });

  // Delete a single influence (scoped to either the receiving Roleplay/Game chat or the sending Conversation)
  app.delete<{
    Params: { id: string; influenceId: string };
    Querystring: { sourceMessageId?: string; pendingOnly?: string };
  }>("/:id/influences/:influenceId", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const pendingOnly = req.query.pendingOnly === "true" || req.query.pendingOnly === "1";
    const active = (app as unknown as { activeGenerations?: Map<string, unknown> }).activeGenerations;
    if (pendingOnly && active?.has(req.params.id)) {
      return reply
        .status(409)
        .send({ error: "Wait for the current generation to finish before removing pending influences." });
    }
    const result = await deleteInfluenceForChat(
      storage,
      req.params.id,
      req.params.influenceId,
      typeof req.query.sourceMessageId === "string" && req.query.sourceMessageId.trim()
        ? req.query.sourceMessageId.trim()
        : null,
      { pendingOnly },
    );
    if (!result.found) return notFound(reply, "Influence not found");
    return { deleted: result.removed, affectedChatIds: result.affectedChatIds };
  });

  // Clear every pending influence targeting a chat and remove their sister cards
  app.delete<{ Params: { id: string } }>("/:id/influences", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const active = (app as unknown as { activeGenerations?: Map<string, unknown> }).activeGenerations;
    if (active?.has(req.params.id)) {
      return reply
        .status(409)
        .send({ error: "Wait for the current generation to finish before clearing pending influences." });
    }
    const result = await clearPendingInfluencesForChat(storage, req.params.id);
    return { deletedCount: result.deletedCount, affectedChatIds: result.affectedChatIds };
  });

  // List durable conversation notes targeting a chat
  app.get<{ Params: { id: string } }>("/:id/notes", async (req) => {
    return storage.listNotes(req.params.id);
  });

  // Delete a single conversation note (scoped to the target chat to prevent cross-chat deletion)
  app.delete<{ Params: { id: string; noteId: string } }>("/:id/notes/:noteId", async (req, reply) => {
    await storage.deleteNoteForChat(req.params.id, req.params.noteId);
    return reply.status(204).send();
  });

  // Clear every conversation note targeting a chat
  app.delete<{ Params: { id: string } }>("/:id/notes", async (req, reply) => {
    await storage.clearNotes(req.params.id);
    return reply.status(204).send();
  });

  // Delete all chats in a group (all branches)
  app.delete<{ Params: { groupId: string }; Querystring: { force?: string } }>(
    "/group/:groupId",
    async (req, reply) => {
      const force = req.query.force === "true" || req.query.force === "1";
      const guard = await storage.canDeleteGroup(req.params.groupId, { force });
      if (!guard.allowed) {
        return reply.status(409).send({ error: guard.reason });
      }
      await storage.removeGroup(req.params.groupId);
      return reply.status(204).send();
    },
  );

  // Setup cancellation is deliberately separate from the unconditional user-confirmed delete route.
  app.post<{ Params: { id: string } }>("/:id/discard-empty-setup", async (req) => {
    const { initialChat } = z
      .object({
        initialChat: z.object({
          id: z.string(),
          createdAt: z.string(),
          name: z.string(),
          mode: z.enum(["conversation", "roleplay", "game"]),
          connectionId: z.string().nullable(),
          promptPresetId: z.string().nullable(),
          metadata: z.record(z.string(), z.unknown()),
        }),
      })
      .parse(req.body);
    return { deleted: await storage.removeEmptySetupChat(req.params.id, initialChat) };
  });

  // Delete chat
  app.delete<{ Params: { id: string }; Querystring: { force?: string } }>("/:id", async (req, reply) => {
    const force = req.query.force === "true" || req.query.force === "1";
    const guard = await storage.canDeleteChat(req.params.id, { force });
    if (!guard.allowed) {
      return reply.status(409).send({ error: guard.reason });
    }
    // If this is a scene chat, clean up the origin chat's scene pointer
    const chat = await storage.getById(req.params.id);
    let scenePackageOrigin: ReturnType<typeof parseScenePackageOrigin> = null;
    let scenePackageData: ReturnType<typeof parseStoredScenePackageData> = null;
    if (chat) {
      const meta = parseExtra(chat.metadata) as Record<string, unknown>;
      // A package origin is told after the chat is gone, so its thread never unlocks while the scene still exists.
      if (meta.sceneStatus === "active") {
        scenePackageOrigin = parseScenePackageOrigin(meta.scenePackageOrigin);
        scenePackageData = parseStoredScenePackageData(meta);
      }
      const originId = meta.sceneOriginChatId;
      if (typeof originId === "string" && originId) {
        const origin = await storage.getById(originId);
        if (origin) {
          const originMeta = parseExtra(origin.metadata) as Record<string, unknown>;
          delete originMeta.activeSceneChatId;
          delete originMeta.sceneBusyCharIds;
          await storage.updateMetadata(originId, originMeta);
        }
      }
    }
    const activeGenerations = (
      app as unknown as {
        activeGenerations?: Map<string, { abortController?: AbortController }>;
      }
    ).activeGenerations;
    activeGenerations?.get(req.params.id)?.abortController?.abort();
    activeGenerations?.delete(req.params.id);
    clearChatActivity(req.params.id);
    // Disconnect from partner chat before deleting
    await storage.disconnectChat(req.params.id);
    await storage.remove(req.params.id);
    // A Mari chat can be deleted here too (the chat list). Best effort, like her own delete route.
    await deletePendingForChat(req.params.id).catch((err) =>
      logger.warn(err, "[professor-mari] Could not delete the queued messages for chat %s", req.params.id),
    );
    if (scenePackageOrigin)
      await releaseScenePackageOrigin(scenePackageOrigin, {
        kind: "deleted",
        sceneChatId: req.params.id,
        data: scenePackageData,
      });
    return reply.status(204).send();
  });

  // Messages

  // List messages for a chat (supports pagination via ?limit=N&before=CURSOR)
  app.get<{ Params: { id: string }; Querystring: { limit?: string; before?: string } }>(
    "/:id/messages",
    async (req, reply) => {
      const limit = req.query.limit ? parseInt(req.query.limit, 10) : 0;
      if (limit > 0) {
        if (req.query.before && !parseMessageCursor(req.query.before)) {
          return reply.status(400).send({ error: "Invalid message cursor" });
        }
        try {
          return withoutPromptOnlyExtra(
            await storage.listMessagesPaginated(req.params.id, limit, req.query.before || undefined),
          );
        } catch (error) {
          if (error instanceof InvalidMessageCursorError) {
            return reply.status(400).send({ error: error.message });
          }
          throw error;
        }
      }
      return withoutPromptOnlyExtra(await storage.listMessages(req.params.id));
    },
  );

  // Total message count for a chat (lightweight, for absolute numbering)
  app.get<{ Params: { id: string } }>("/:id/message-count", async (req) => {
    return { count: await storage.countMessages(req.params.id) };
  });

  // Older Roleplay messages no summary covers yet, which the next prompt still sends past the recent tail (#8831).
  app.get<{ Params: { id: string } }>("/:id/summary-backlog", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const chatMeta = parseExtra(chat.metadata) as Record<string, unknown>;
    if (chat.mode !== "roleplay" || normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled) {
      return { backlog: 0 };
    }
    const messages = await storage.listMessages(req.params.id);
    let start = messages.length - 1;
    while (start > 0 && parseExtra(messages[start]!.extra).isConversationStart !== true) start--;
    const history = messages.slice(Math.max(0, start)).filter((message) => !isMessageHiddenFromAI(message));
    chatMeta.summaryEntries = await storage.getSummaryEntries(chat.id, chat.metadata);
    return { backlog: capSummarizedHistory(history, chatMeta).backlog };
  });

  // List memory-recall chunks for this chat only.
  /**
   * Which model embeds this chat's memories. `ownSearch` is Marinara's own small English search model, used when
   * no Embeddings default or chat/connection embedding setting applies; the client then checks the memories'
   * language and suggests the multilingual built-in model.
   */
  app.get<{ Params: { id: string } }>("/:id/memories/embedding-source", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const source = await resolveMemoryRecallEmbeddingSource(app.db, {
      chatMetadata: chat.metadata,
      connectionId: chat.connectionId,
    });
    return { ownSearch: !source && isLocalEmbedderAvailable(), model: source?.model ?? null };
  });

  app.get<{ Params: { id: string } }>("/:id/summaries/vector-status", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const { texts, source, spaceId } = await summaryVectorContext(app.db, chat);
    const saved = spaceId ? await loadSummaryEmbeddings(app.db, chat.id, spaceId) : new Map();
    return {
      total: texts.length,
      vectorized: texts.filter((text) => saved.has(summaryEmbeddingTextHash(text))).length,
      available: spaceId !== null,
      model: source?.model ?? null,
      ownSearch: spaceId !== null && !source,
      pending: isSummaryVectorAutosavePending(chat.id),
    };
  });

  app.post<{ Params: { id: string }; Body: { onlyMissing?: boolean } }>(
    "/:id/summaries/vectorize",
    async (req, reply) => {
      const chat = await storage.getById(req.params.id);
      if (!chat) return notFound(reply, "Chat not found");
      // Only what a reply would embed: a Roleplay chat with Semantic retrieval on and Advanced Memory off.
      if (!summaryVectorsEligible(chat)) {
        return reply.status(409).send({ error: "Semantic retrieval is off for this chat" });
      }
      const { texts, options, spaceId } = await summaryVectorContext(app.db, chat);
      if (!spaceId) return reply.status(409).send({ error: "No embedding model is set up for this chat" });
      const store = { db: app.db, chatId: chat.id };
      try {
        if (req.body?.onlyMissing === false) {
          // Re-vectorize all: embed every text afresh, past both the saved vectors and the in-memory cache.
          const fresh =
            texts.length > 0 ? await embedMemoryRecallTexts(texts, { ...options, inputType: "document" }) : [];
          const dimension = fresh[0]?.length ?? 0;
          if (
            fresh.length !== texts.length ||
            (texts.length > 0 && dimension === 0) ||
            fresh.some((vector) => vector.length !== dimension || vector.some((value) => !Number.isFinite(value)))
          ) {
            return reply.status(502).send({ error: "The embedding model returned no usable vectors" });
          }
          await saveSummaryEmbeddings(
            app.db,
            chat.id,
            spaceId,
            new Map(texts.map((text, index) => [summaryEmbeddingTextHash(text), fresh[index]!])),
          );
          rememberSummaryDocumentEmbeddings(texts, options, fresh);
        } else {
          if ((await embedSummaryDocuments(texts, options, undefined, store)).length !== texts.length) {
            return reply.status(502).send({ error: "The embedding model returned no usable vectors" });
          }
          // Replies keep going on vectors they couldn't save; a click asked for saved ones, so check.
          const saved = await loadSummaryEmbeddings(app.db, chat.id, spaceId, texts.map(summaryEmbeddingTextHash));
          if (saved.size < texts.length) {
            return reply.status(500).send({ error: "The vectors were made but could not be saved" });
          }
        }
      } catch (err) {
        logger.warn(err, "[chat-summary] Vectorizing summaries failed for chat %s", chat.id);
        return reply.status(502).send({ error: err instanceof Error ? err.message : "Vectorizing summaries failed" });
      }
      // Vectors of edited-away texts or another embedding model would never be read again.
      await pruneSummaryEmbeddings(app.db, chat.id, spaceId, texts.map(summaryEmbeddingTextHash));
      return { vectorized: texts.length, total: texts.length };
    },
  );

  app.get<{ Params: { id: string } }>("/:id/memories", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const vectorizerAvailable = await isMemoryRecallVectorizerAvailable(app.db, {
      chatMetadata: chat.metadata,
      connectionId: chat.connectionId,
    });

    const chunks = await app.db
      .select({
        id: memoryChunks.id,
        chatId: memoryChunks.chatId,
        content: memoryChunks.content,
        embedding: memoryChunks.embedding,
        messageCount: memoryChunks.messageCount,
        firstMessageAt: memoryChunks.firstMessageAt,
        lastMessageAt: memoryChunks.lastMessageAt,
        createdAt: memoryChunks.createdAt,
      })
      .from(memoryChunks)
      .where(eq(memoryChunks.chatId, req.params.id))
      .orderBy(desc(memoryChunks.lastMessageAt));

    return chunks.map(
      ({ embedding, ...chunk }) =>
        ({
          ...chunk,
          hasEmbedding: !!embedding,
          embeddingStatus: embedding ? "vectorized" : vectorizerAvailable ? "pending" : "unavailable",
        }) satisfies ChatMemoryChunk,
    );
  });

  /** A chat's Memory Recall chunks in story order, for its Memory Recall export and its native chat file. */
  const listMemoryRecallChunks = (chatId: string) =>
    app.db
      .select({
        content: memoryChunks.content,
        embedding: memoryChunks.embedding,
        embeddingSpaceId: memoryChunks.embeddingSpaceId,
        messageCount: memoryChunks.messageCount,
        sourceChatId: memoryChunks.sourceChatId,
        firstMessageAt: memoryChunks.firstMessageAt,
        lastMessageAt: memoryChunks.lastMessageAt,
        createdAt: memoryChunks.createdAt,
      })
      .from(memoryChunks)
      .where(eq(memoryChunks.chatId, chatId))
      .orderBy(memoryChunks.firstMessageAt);

  // Export memory-recall chunks for this chat so they can be imported into another chat.
  app.get<{ Params: { id: string } }>("/:id/memories/export", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");

    const chunks = await listMemoryRecallChunks(req.params.id);

    const payload: ChatMemoryRecallExportPayload = {
      sourceChat: {
        id: chat.id,
        name: chat.name,
        mode: chat.mode,
        memoryCount: chunks.length,
      },
      chunks: chunks.map((chunk) => ({
        content: chunk.content,
        embedding: parseMemoryEmbedding(chunk.embedding),
        embeddingSpaceId: chunk.embeddingSpaceId,
        messageCount: chunk.messageCount,
        firstMessageAt: chunk.firstMessageAt,
        lastMessageAt: chunk.lastMessageAt,
        createdAt: chunk.createdAt,
      })),
    };
    const envelope: ExportEnvelope<ChatMemoryRecallExportPayload> = {
      type: "marinara_memory_recall",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: payload,
    };

    return reply
      .header("Content-Type", "application/json")
      .header(
        "Content-Disposition",
        `attachment; filename="${encodeURIComponent(
          `${toSafeExportName(chat.name || "chat", "chat")}-memory-recall.marinara.json`,
        )}"`,
      )
      .send(envelope);
  });

  // Import exported memory-recall chunks into this chat. Imported rows are retargeted to this chat.
  app.post<{ Params: { id: string }; Querystring: { replace?: string } }>(
    "/:id/memories/import",
    { bodyLimit: MEMORY_RECALL_IMPORT_BODY_LIMIT_BYTES },
    async (req, reply) => {
      const chat = await storage.getById(req.params.id);
      if (!chat) return notFound(reply, "Chat not found");

      const parsed = readMemoryRecallImportPayload(req.body);
      if (!parsed) {
        logger.warn("[memory-recall] Rejected invalid import payload for chat %s", req.params.id);
        return reply.status(400).send({ error: "Invalid Memory Recall export file" });
      }
      if (parsed.chunks.length === 0) {
        logger.warn("[memory-recall] Rejected import with no usable chunks for chat %s", req.params.id);
        return reply.status(400).send({ error: "No usable memory chunks found in this export file" });
      }

      const replace = req.query.replace === "true";
      const importedSourceChatId =
        parsed.sourceChatId && parsed.sourceChatId !== req.params.id ? parsed.sourceChatId : null;
      const existingChunkIds = replace
        ? await app.db.select({ id: memoryChunks.id }).from(memoryChunks).where(eq(memoryChunks.chatId, req.params.id))
        : [];

      const existing = replace
        ? []
        : await app.db
            .select({
              content: memoryChunks.content,
              firstMessageAt: memoryChunks.firstMessageAt,
              lastMessageAt: memoryChunks.lastMessageAt,
            })
            .from(memoryChunks)
            .where(eq(memoryChunks.chatId, req.params.id));
      const existingKeys = new Set(existing.map(getMemoryRecallChunkImportKey));

      let skipped = parsed.skipped;
      const rowsToInsert: Array<typeof memoryChunks.$inferInsert> = [];
      for (const chunk of parsed.chunks) {
        const key = getMemoryRecallChunkImportKey(chunk);
        if (existingKeys.has(key)) {
          skipped++;
          continue;
        }

        rowsToInsert.push({
          id: newId(),
          chatId: req.params.id,
          content: chunk.content,
          embedding: chunk.embedding ? JSON.stringify(chunk.embedding) : null,
          embeddingSpaceId: chunk.embedding ? (chunk.embeddingSpaceId ?? null) : null,
          messageCount: chunk.messageCount,
          sourceChatId: importedSourceChatId,
          firstMessageAt: chunk.firstMessageAt,
          lastMessageAt: chunk.lastMessageAt,
          createdAt: chunk.createdAt,
        });
        existingKeys.add(key);
      }

      await insertMemoryChunks(app.db, rowsToInsert);

      if (replace && existingChunkIds.length > 0) {
        for (let i = 0; i < existingChunkIds.length; i += MEMORY_RECALL_IMPORT_BATCH_SIZE) {
          const ids = existingChunkIds.slice(i, i + MEMORY_RECALL_IMPORT_BATCH_SIZE).map((chunk) => chunk.id);
          await app.db
            .delete(memoryChunks)
            .where(and(eq(memoryChunks.chatId, req.params.id), inArray(memoryChunks.id, ids)));
        }
      }

      const imported = rowsToInsert.length;
      logger.info(
        "[memory-recall] Imported %d memory chunks into chat %s (skipped %d, replaced=%s)",
        imported,
        req.params.id,
        skipped,
        replace,
      );

      return {
        imported,
        skipped,
        replaced: replace,
      } satisfies ChatMemoryRecallImportResult;
    },
  );

  // Rebuild memory-recall chunks for this chat from the current message log.
  app.post<{ Params: { id: string } }>("/:id/memories/refresh", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    resetMemoryRecallVectorizerCache();

    const characterIds: string[] = Array.isArray(chat.characterIds)
      ? chat.characterIds
      : typeof chat.characterIds === "string"
        ? JSON.parse(chat.characterIds)
        : [];
    const charactersStore = createCharactersStorage(app.db);
    const characterNames: Record<string, string> = {};
    for (const characterId of characterIds) {
      const row = await charactersStore.getById(characterId);
      if (!row) continue;
      try {
        const data = JSON.parse(row.data as string) as { name?: unknown };
        characterNames[characterId] = typeof data.name === "string" && data.name.trim() ? data.name : "Character";
      } catch {
        characterNames[characterId] = "Character";
      }
    }

    const identity = await resolveChatUserIdentity(charactersStore, chat);
    const userName = identity?.name ?? "User";

    const embeddingSource = await resolveMemoryRecallEmbeddingSource(app.db, {
      chatMetadata: chat.metadata,
      connectionId: chat.connectionId,
    });
    const chatMeta = parseExtra(chat.metadata) as Record<string, unknown>;
    const contextMessageLimit = chatMeta.contextMessageLimit;
    const rebuilt = await rebuildMemoryChunks(
      app.db,
      req.params.id,
      { userName, characterNames },
      {
        embeddingSource,
        readBehindMessageCount: steppedLimitFloor(contextMessageLimit, chatHistoryDropStep(chatMeta, chat.mode)),
      },
    );
    return { rebuilt };
  });

  // Clear all memory-recall chunks for this chat.
  app.delete<{ Params: { id: string } }>("/:id/memories", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    await app.db.delete(memoryChunks).where(eq(memoryChunks.chatId, req.params.id));
    return reply.status(204).send();
  });

  // Delete one memory-recall chunk from this chat.
  app.delete<{ Params: { id: string; memoryId: string } }>("/:id/memories/:memoryId", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    await app.db
      .delete(memoryChunks)
      .where(and(eq(memoryChunks.chatId, req.params.id), eq(memoryChunks.id, req.params.memoryId)));
    return reply.status(204).send();
  });

  // Create message
  app.post<{ Params: { id: string } }>("/:id/messages", async (req) => {
    const input = createMessageSchema.parse({ ...(req.body as Record<string, unknown>), chatId: req.params.id });
    const body = req.body as Record<string, unknown>;
    const created = await storage.createMessage(
      input,
      normalizeTimestampOverrides({
        createdAt: body.createdAt,
        updatedAt: body.updatedAt,
      }),
    );
    if (created?.id && input.role === "user") {
      const { chat, saved } = await withAvatarFileLifecycleLock(async () => {
        const chat = await storage.getById(req.params.id);
        const personaSnapshot = await buildPersonaSnapshotForChat(app, chat);
        const saved = personaSnapshot
          ? ((await storage.updateMessageExtra(created.id, { personaSnapshot })) ?? created)
          : created;
        return { chat, saved };
      });
      const memory = normalizeAdvancedMemorySettings(parseExtra(chat?.metadata).advancedMemory);
      if (chat?.mode !== "roleplay" || !memory.enabled || !memory.autoMessageVisibility) return saved;
      // Your message is decided once, when you post it, even if no reply follows (#7349).
      try {
        await createAdvancedMemoryService(app.db).settleMessageVisibility(chat.id);
      } catch (error) {
        logger.warn(error, "[advanced-memory] Message visibility failed for chat %s; hiding nothing", chat.id);
      }
      return (await storage.getMessage(created.id)) ?? saved;
    }
    return created;
  });

  // Game state is not restorable through the message-only trash, so retain permanent Game deletes.
  const chatUsesMessageTrash = async (chatId: string) =>
    isFeatureEnabled("messageTrash") && (await storage.getById(chatId))?.mode !== "game";

  app.delete<{
    Params: { chatId: string; messageId: string };
    Querystring: { trash?: string };
  }>("/:chatId/messages/:messageId", async (req, reply) => {
    const message = await storage.getMessage(req.params.messageId);
    if (!message || message.chatId !== req.params.chatId) return notFound(reply, "Message not found");
    const chat = await storage.getById(req.params.chatId);
    // Story-influence cards represent cross-chat queue state that cannot be half-restored from Message Trash (#10870).
    // Persona DM halves go with their partner, so a restored one would be orphaned.
    const isStoryInfluence =
      getRoleplayStoryInfluence(parseJsonRecord(message.extra)) !== null || isPersonaDmPairRow(message.extra);
    const sentTargetsByMessage = await collectMessagesSentInfluenceTargets(storage, chat?.mode, [message]);
    // Advanced Memory is pruned with the messages, whether they go to the trash or not (#10270).
    // Run influence cleanup inside the delete callback (after AM's pre-delete read succeeds, before row removal)
    // so an AM failure never mutates the linked chat and a cleanup failure leaves the message retryable.
    let affectedChatIds: string[] = [];
    let personaDmPartners: PersonaDmPartner[] = [];
    const trashed = await createAdvancedMemoryService(app.db).deleteMessages(req.params.chatId, async () => {
      affectedChatIds = await cleanupDeletedMessagesInfluences(storage, req.params.chatId, [
        {
          id: message.id,
          role: message.role,
          extra: message.extra,
          sentTargetChatIds: sentTargetsByMessage.get(message.id) ?? [],
        },
      ]);
      personaDmPartners = await findPersonaDmPartners(storage, req.params.chatId, [
        { id: message.id, extra: message.extra },
      ]);
      const trashed =
        req.query.trash === "false" || isStoryInfluence || !(await chatUsesMessageTrash(req.params.chatId))
          ? []
          : await messageTrashStore.trashMessages(req.params.chatId, [req.params.messageId]);
      if (trashed.length === 0) await storage.removeMessage(req.params.messageId);
      return trashed;
    });
    affectedChatIds = [...new Set([...affectedChatIds, ...(await deletePersonaDmPartners(personaDmPartners))])];
    return reply.send({
      trashed: trashed.length > 0,
      trashedCount: trashed.length,
      ...(affectedChatIds.length > 0 ? { affectedChatIds } : {}),
    });
  });

  app.post<{ Params: { chatId: string } }>("/:chatId/messages/bulk-delete", async (req, reply) => {
    const { messageIds } = req.body as { messageIds: string[] };
    if (!Array.isArray(messageIds) || messageIds.length === 0) {
      return reply.status(400).send({ error: "messageIds array is required" });
    }
    const chat = await storage.getById(req.params.chatId);
    const ids = [...new Set(messageIds.filter((id): id is string => typeof id === "string"))];
    const idSet = new Set(ids);
    const existingRows =
      ids.length <= 32
        ? (await Promise.all(ids.map((id) => storage.getMessage(id)))).filter(
            (row): row is NonNullable<typeof row> => row !== null && row.chatId === req.params.chatId,
          )
        : (await storage.listMessages(req.params.chatId)).filter((row) => idSet.has(row.id));
    const sentTargetsByMessage = await collectMessagesSentInfluenceTargets(storage, chat?.mode, existingRows);
    const deletedSnapshots = existingRows.map((row) => ({
      id: row.id,
      role: row.role,
      extra: row.extra,
      sentTargetChatIds: sentTargetsByMessage.get(row.id) ?? [],
    }));
    const storyInfluenceIds = existingRows
      .filter((row) => getRoleplayStoryInfluence(parseJsonRecord(row.extra)) !== null || isPersonaDmPairRow(row.extra))
      .map((row) => row.id);
    const storyInfluenceIdSet = new Set(storyInfluenceIds);
    const normalIds = ids.filter((id) => !storyInfluenceIdSet.has(id));

    let affectedChatIds: string[] = [];
    let personaDmPartners: PersonaDmPartner[] = [];
    const trashed = await createAdvancedMemoryService(app.db).deleteMessages(req.params.chatId, async () => {
      affectedChatIds = await cleanupDeletedMessagesInfluences(storage, req.params.chatId, deletedSnapshots);
      personaDmPartners = await findPersonaDmPartners(storage, req.params.chatId, deletedSnapshots);
      if (storyInfluenceIds.length > 0) {
        await storage.removeMessages(storyInfluenceIds, req.params.chatId);
      }
      if (normalIds.length === 0) return [];
      const trashed = (await chatUsesMessageTrash(req.params.chatId))
        ? await messageTrashStore.trashMessages(req.params.chatId, normalIds)
        : [];
      if (trashed.length === 0) await storage.removeMessages(normalIds, req.params.chatId);
      return trashed;
    });
    affectedChatIds = [...new Set([...affectedChatIds, ...(await deletePersonaDmPartners(personaDmPartners))])];
    return reply.send({
      trashed: trashed.length > 0,
      trashedCount: trashed.length,
      ...(affectedChatIds.length > 0 ? { affectedChatIds } : {}),
    });
  });

  app.get<{ Params: { chatId: string } }>("/:chatId/trash", async (req, reply) => {
    if (!(await storage.getById(req.params.chatId))) return notFound(reply, "Chat not found");
    return messageTrashStore.list(req.params.chatId);
  });

  app.post<{ Params: { chatId: string } }>("/:chatId/trash/restore", async (req, reply) => {
    const body = z.object({ entryIds: z.array(z.string().min(1)).min(1).max(5000) }).safeParse(req.body);
    if (!body.success) return reply.status(400).send({ error: "entryIds array is required" });
    const chat = await storage.getById(req.params.chatId);
    if (!chat) return notFound(reply, "Chat not found");
    // Disabling retention leaves existing recovery entries usable, but message-only restore cannot restore Game state.
    if (chat.mode === "game") return reply.status(409).send({ error: "Messages cannot be restored in Game Mode." });
    const active = (app as unknown as { activeGenerations?: Map<string, unknown> }).activeGenerations;
    if (active?.has(req.params.chatId))
      return reply.status(409).send({ error: "Wait for the current generation to finish before restoring messages." });
    return withChatMetadataPatchQueue(req.params.chatId, async () => {
      try {
        return await messageTrashStore.restore(req.params.chatId, body.data.entryIds);
      } catch (error) {
        if (error instanceof MessageTrashPinnedLimitError) return reply.status(409).send({ error: error.message });
        throw error;
      }
    });
  });

  app.post<{ Params: { chatId: string } }>("/:chatId/trash/delete", async (req, reply) => {
    const body = z
      .object({ entryIds: z.array(z.string().min(1)).min(1).max(5000).optional(), all: z.boolean().optional() })
      .safeParse(req.body);
    if (!body.success || (!body.data.all && !body.data.entryIds))
      return reply.status(400).send({ error: "entryIds array or all: true is required" });
    if (!(await storage.getById(req.params.chatId))) return notFound(reply, "Chat not found");
    const deleted = await messageTrashStore.deleteForever(
      req.params.chatId,
      body.data.all ? undefined : body.data.entryIds,
    );
    return { deleted };
  });

  // Edit message content
  app.patch<{ Params: { chatId: string; messageId: string } }>("/:chatId/messages/:messageId", async (req, reply) => {
    const { content } = req.body as { content: string };
    if (typeof content !== "string") return reply.status(400).send({ error: "content is required" });
    const updated = await storage.updateMessageContent(req.params.messageId, content, { authored: true });
    if (!updated) return notFound(reply, "Message not found");
    // An edited /dm reply edits its "Text from" card in the story too.
    if (updated.role === "assistant") {
      const syncedStoryChatId = await syncReplyCardToShownSwipe(req.params.chatId, req.params.messageId);
      if (syncedStoryChatId) return { ...updated, syncedStoryChatId };
    }
    return updated;
  });

  // Restore a command-owned cut only while both response and target still match its receipt.
  app.post<{ Params: { chatId: string; messageId: string } }>(
    "/:chatId/messages/:messageId/interrupt/restore",
    async (req, reply) => {
      const body = z
        .object({ swipeIndex: z.number().int().nonnegative(), activityIndex: z.number().int().nonnegative() })
        .safeParse(req.body);
      if (!body.success) return reply.status(400).send({ error: "Valid swipeIndex and activityIndex are required." });
      const message = await storage.getMessage(req.params.messageId);
      if (!message || message.chatId !== req.params.chatId) return notFound(reply, "Message not found");
      const active = (app as unknown as { activeGenerations?: Map<string, unknown> }).activeGenerations;
      if (active?.has(req.params.chatId))
        return reply
          .status(409)
          .send({ error: "Wait for the current generation to finish before restoring this message." });
      try {
        return await storage.restoreRoleplayInterruption(message.id, { ...body.data, permanent: true });
      } catch (error) {
        if (error instanceof RoleplayInterruptionConflictError) return reply.status(409).send({ error: error.message });
        throw error;
      }
    },
  );

  // /html: make one artifact on the latest reply, through the same path as the narrator's [html] command.
  app.post<{ Params: { chatId: string } }>("/:chatId/roleplay-html", async (req, reply) => {
    const body = z.object({ prompt: z.string().trim().min(1).max(2_000) }).safeParse(req.body);
    if (!body.success) return reply.status(400).send({ error: "Say what the artifact should be." });
    const chat = await storage.getById(req.params.chatId);
    if (!chat) return notFound(reply, "Chat not found");
    if (chat.mode !== "roleplay") return reply.status(400).send({ error: "This command is for Roleplay chats." });
    const active = (app as unknown as { activeGenerations?: Map<string, unknown> }).activeGenerations;
    if (active?.has(chat.id))
      return reply.status(409).send({ error: "Wait for the current generation to finish before making an artifact." });
    const target = (await storage.listMessages(chat.id)).filter((message) => message.role === "assistant").at(-1);
    if (!target) return reply.status(400).send({ error: "Send a message before making an artifact." });
    const { prompt } = body.data;
    const swipeIndex = target.activeSwipeIndex ?? 0;
    const controller = new AbortController();
    reply.raw.once("close", () => {
      if (!reply.raw.writableEnded) controller.abort();
    });
    let activityIndex = -1;
    const saved = await storage.patchRoleplayCommandActivity(target.id, swipeIndex, (activity) => {
      activityIndex = activity.length;
      return [
        ...activity,
        {
          command: { type: "html", prompt },
          raw: `[html: prompt="${prompt}"]`,
          contentOffset: target.content.length,
          contentAnchor: target.content.slice(-80),
        },
      ];
    });
    if (!saved) return notFound(reply, "Message not found");
    const summary = parseExtra(chat.metadata).summary;
    const error = await runHtmlArtifactCommand({
      db: app.db,
      messageId: target.id,
      swipeIndex,
      activityIndex,
      request: prompt,
      chatConnectionId: typeof chat.connectionId === "string" ? chat.connectionId : null,
      referenceContext:
        typeof summary === "string" && summary.trim() ? `<chat_summary>\n${summary}\n</chat_summary>` : "",
      signal: controller.signal,
    });
    if (error) return reply.status(502).send({ error });
    return { messageId: target.id };
  });

  // Update message extra (partial merge) — also syncs to the active swipe
  app.patch<{ Params: { chatId: string; messageId: string }; Querystring: { swipeIndex?: string } }>(
    "/:chatId/messages/:messageId/extra",
    async (req, reply) =>
      withChatMetadataPatchQueue(req.params.chatId, async () => {
        const message = await storage.getMessage(req.params.messageId);
        if (!message || message.chatId !== req.params.chatId) return notFound(reply, "Message not found");
        const swipeIndex = req.query.swipeIndex === undefined ? undefined : Number(req.query.swipeIndex);
        if (swipeIndex !== undefined && (!Number.isSafeInteger(swipeIndex) || swipeIndex < 0))
          return reply.status(400).send({ error: "Invalid swipe index" });
        const markPatch = normalizeMessageMarkPatch({ ...(req.body as Record<string, unknown>) });
        if ("error" in markPatch) return reply.status(400).send({ error: markPatch.error });
        const partial = markPatch.patch;
        if (partial.pinnedToContext === true && !isMessagePinnedToContext(message.extra)) {
          const chatRows = await storage.listMessages(req.params.chatId);
          if (chatRows.filter((row) => isMessagePinnedToContext(row.extra)).length >= MAX_PINNED_CONTEXT_MESSAGES) {
            return reply.status(409).send({
              error: `A chat can pin at most ${MAX_PINNED_CONTEXT_MESSAGES} messages. Unpin one first.`,
            });
          }
        }
        if (
          Object.prototype.hasOwnProperty.call(partial, "isConversationStart") &&
          typeof partial.isConversationStart !== "boolean"
        )
          return reply.status(400).send({ error: "isConversationStart must be a boolean" });
        for (const key of ["hiddenFromAICharacterIds", "conversationStartForCharacterIds"] as const) {
          if (Object.prototype.hasOwnProperty.call(partial, key)) {
            partial[key] = normalizeMessageCharacterIds(partial[key]);
          }
        }
        // A whisper edited to nothing is removed from the message rather than kept as a blank secret.
        if (Array.isArray(partial.roleplayCommandActivity)) {
          partial.roleplayCommandActivity = partial.roleplayCommandActivity.filter(
            (item: { command?: { type?: unknown; text?: unknown }; error?: unknown } | null) =>
              !(
                item?.command?.type === "whisper" &&
                !item.error &&
                typeof item.command.text === "string" &&
                !item.command.text.trim()
              ),
          );
        }
        const syncAllSwipeExtra: Record<string, unknown> = {};
        if (Object.prototype.hasOwnProperty.call(partial, "hiddenFromAI")) {
          syncAllSwipeExtra.hiddenFromAI = partial.hiddenFromAI;
        }
        if (Object.prototype.hasOwnProperty.call(partial, "hiddenFromAICharacterIds")) {
          syncAllSwipeExtra.hiddenFromAICharacterIds = partial.hiddenFromAICharacterIds;
        }
        // A user's visibility choice, for everyone or per character, always wins over Advanced Memory's automatic one (#7192).
        if (
          Object.prototype.hasOwnProperty.call(partial, "hiddenFromAI") ||
          Object.prototype.hasOwnProperty.call(partial, "hiddenFromAICharacterIds")
        ) {
          partial.visibilityManual = syncAllSwipeExtra.visibilityManual = true;
        }
        if (Object.prototype.hasOwnProperty.call(partial, "isConversationStart")) {
          syncAllSwipeExtra.isConversationStart = partial.isConversationStart;
        }
        if (Object.prototype.hasOwnProperty.call(partial, "conversationStartForCharacterIds")) {
          syncAllSwipeExtra.conversationStartForCharacterIds = partial.conversationStartForCharacterIds;
        }
        if (Object.prototype.hasOwnProperty.call(partial, "reactions")) {
          syncAllSwipeExtra.reactions = partial.reactions;
        }
        for (const key of MESSAGE_MARK_EXTRA_KEYS) {
          if (Object.prototype.hasOwnProperty.call(partial, key)) syncAllSwipeExtra[key] = partial[key];
        }

        const contextFlagChanged =
          Object.prototype.hasOwnProperty.call(partial, "isConversationStart") ||
          Object.prototype.hasOwnProperty.call(partial, "conversationStartForCharacterIds");
        const syncSharedExtraAtomically =
          contextFlagChanged ||
          MESSAGE_MARK_EXTRA_KEYS.some((key) => Object.prototype.hasOwnProperty.call(partial, key));
        // Release the summary's claim first: if the flag write then fails, the message keeps its hide, which is
        // what the user asked for, and no summary can show it again later.
        if (partial.hiddenFromAI === true) {
          // A swipe that is gone is refused below, so it must not take the hide from the summary first.
          if (
            swipeIndex !== undefined &&
            !(await storage.getSwipes(req.params.messageId)).some((swipe) => swipe.index === swipeIndex)
          )
            return notFound(reply, "Message not found");
          await releaseManualHides(req.params.chatId, [req.params.messageId]);
        }
        const updated = syncSharedExtraAtomically
          ? await storage.updateMessageExtraWithContextStart(
              req.params.messageId,
              partial,
              syncAllSwipeExtra,
              swipeIndex,
              { metadataQueueHeld: true },
            )
          : swipeIndex === undefined
            ? await storage.updateMessageExtra(req.params.messageId, partial)
            : await storage.updateMessageExtraForSwipe(req.params.messageId, swipeIndex, partial);
        if (!updated) return notFound(reply, "Message not found");
        // A lone user reaction (no text after it) is a valid turn: feed it to the
        // autonomous-messaging cadence so a character may notice and respond,
        // time-gated. Only when this update leaves the user with a reaction here
        // (so removing one's last reaction doesn't count as fresh activity).
        if (Object.prototype.hasOwnProperty.call(partial, "reactions")) {
          const next = partial.reactions;
          const userReacted =
            Array.isArray(next) &&
            next.some(
              (r) =>
                !!r &&
                typeof r === "object" &&
                Array.isArray((r as { by?: unknown }).by) &&
                (r as { by: unknown[] }).by.includes("user"),
            );
          if (userReacted) recordUserReaction(req.params.chatId);
        }

        if (!syncSharedExtraAtomically && Object.keys(syncAllSwipeExtra).length > 0) {
          // Message-level fields stay stable across swipe changes.
          const swipes = await storage.getSwipes(req.params.messageId);
          for (const swipe of swipes) {
            await storage.updateSwipeExtra(req.params.messageId, swipe.index, syncAllSwipeExtra);
          }
        }
        // A reply hidden from the AI takes its "Text from" card out of the story; shown again, it puts it back. A hide from
        // some characters goes onto the card, so they don't read it in their other chats either.
        if (
          Object.prototype.hasOwnProperty.call(partial, "hiddenFromAI") ||
          Object.prototype.hasOwnProperty.call(partial, "hiddenFromAICharacterIds")
        ) {
          const syncedStoryChatId = await syncReplyCardToShownSwipe(req.params.chatId, req.params.messageId);
          if (syncedStoryChatId) return { ...updated, syncedStoryChatId };
        }

        return updated;
      }),
  );

  /**
   * A by-hand "Hide from AI" (the global flag, not a per-character choice) makes the hide the user's, so no
   * summary gives it back on delete or when hiding is turned off. The caller holds the chat's metadata queue.
   */
  const releaseManualHides = async (chatId: string, messageIds: readonly string[]) => {
    await storage.patchMetadata(
      chatId,
      (freshMeta) => {
        const released = releaseSummaryHideOwnership(
          normalizeChatSummaryEntries(freshMeta.summaryEntries, {
            legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
          }),
          messageIds,
          new Date().toISOString(),
        );
        return released ? { summaryEntries: released } : {};
      },
      { metadataQueueHeld: true, withSummaryEntries: true },
    );
  };

  // Bulk-set hiddenFromAI on many messages (iterates per message through the storage layer)
  app.patch<{ Params: { chatId: string }; Body: { messageIds: string[]; hidden: boolean } }>(
    "/:chatId/messages/bulk-hidden",
    async (req, reply) => {
      const { messageIds, hidden } = req.body;
      if (!Array.isArray(messageIds) || messageIds.length === 0) {
        return reply.status(400).send({ error: "messageIds must be a non-empty array" });
      }
      if (typeof hidden !== "boolean") {
        return reply.status(400).send({ error: "hidden must be a boolean" });
      }
      // /hide and /unhide are the user's choice too, so Advanced Memory never overrides them (#7192).
      // Release the summary's claim before the flag write, as the single-message hide does.
      const updated = await withChatMetadataPatchQueue(req.params.chatId, async () => {
        if (hidden) await releaseManualHides(req.params.chatId, messageIds);
        return (await storage.bulkSetHiddenFromAI(req.params.chatId, messageIds, hidden, { visibilityManual: true }))
          .length;
      });
      // A /dm reply among them takes its "Text from" card out of the story, or puts it back, as a single hide does.
      // Only the first answer right after a player's /dm text can hold such a card; found in one pass, so a reply whose
      // card link was never written is covered too, and each text syncs at most its own answer.
      const chosen = new Set(messageIds);
      const replies: Array<{ id: string }> = [];
      let textId: string | null = null;
      for (const row of await storage.listMessages(req.params.chatId)) {
        if (row.role === "user")
          textId = parseExtra(parseExtra(row.extra).roleplayDmOrigin).fromPersona === true ? row.id : null;
        // Only the first answer after the text holds its card. Rows holding only commands or nothing come before it and
        // hold none (picking such a swipe already took its card back), and so does a reply saved as the answer to
        // another (deleted) text, so they are skipped.
        else if (textId && answersPersonaDmText(row, textId)) {
          if (chosen.has(row.id)) replies.push(row);
          textId = null;
        }
      }
      const syncedStoryChatIds = new Set<string>();
      for (const row of replies) {
        const storyChatId = await syncReplyCardToShownSwipe(req.params.chatId, row.id);
        if (storyChatId) syncedStoryChatIds.add(storyChatId);
      }
      return { updated, ...(syncedStoryChatIds.size ? { syncedStoryChatIds: [...syncedStoryChatIds] } : {}) };
    },
  );

  // Get historical persona attribution summaries across all user messages in a chat
  app.get<{ Params: { chatId: string } }>("/:chatId/messages/persona-attributions", async (req, reply) => {
    const chat = await storage.getById(req.params.chatId);
    if (!chat) return notFound(reply, "Chat not found");
    const summary = await storage.getPersonaAttributionsSummary(req.params.chatId);
    return summary;
  });

  // Reassign historical persona snapshots on user messages
  app.post<{ Params: { chatId: string } }>("/:chatId/messages/reassign-persona", async (req, reply) => {
    const chat = await storage.getById(req.params.chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const parsed = reassignMessagePersonaSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? "Invalid request body" });
    }

    const { scope, sourcePersonaId, sourcePersonaSource } = parsed.data;
    // The chat's player card, from either library (#10015): a persona moved to Characters still counts.
    const playerId = chatPlayerCardId(chat);
    if (!playerId) {
      return reply.status(400).send({ error: "Select a persona before updating historical messages." });
    }
    if (!(await createCharactersStorage(app.db).getById(playerId))) {
      return reply.status(400).send({ error: "Selected persona is invalid or unavailable." });
    }
    return withAvatarFileLifecycleLock(async () => {
      const targetSnapshot = await buildPersonaSnapshotForChat(app, chat);
      if (!targetSnapshot) {
        return reply.status(400).send({ error: "Select a persona before updating historical messages." });
      }

      const result = await storage.reassignMessagePersonaSnapshots(
        req.params.chatId,
        {
          scope,
          sourcePersonaId,
          sourcePersonaSource,
        },
        targetSnapshot,
      );

      return { success: true, updatedCount: result.updatedCount };
    });
  });

  // Get game state for a specific message + swipe (does not fall back to latest)
  app.get<{
    Params: { chatId: string; messageId: string };
    Querystring: { swipeIndex?: string | number };
  }>("/:chatId/messages/:messageId/game-state", async (req, reply) => {
    const message = await storage.getMessage(req.params.messageId);
    if (!message || message.chatId !== req.params.chatId) {
      return notFound(reply, "Message not found");
    }
    const chat = await storage.getById(req.params.chatId);
    if (!chat) return notFound(reply, "Chat not found");

    const rawSwipeIndex = req.query.swipeIndex;
    if (typeof rawSwipeIndex === "string" && rawSwipeIndex.trim().length === 0) {
      return reply.status(400).send({ error: "swipeIndex must be a non-negative integer" });
    }
    const swipeIndex =
      rawSwipeIndex === undefined
        ? typeof message.activeSwipeIndex === "number"
          ? message.activeSwipeIndex
          : 0
        : typeof rawSwipeIndex === "number"
          ? rawSwipeIndex
          : Number(rawSwipeIndex);
    if (!Number.isInteger(swipeIndex) || swipeIndex < 0) {
      return reply.status(400).send({ error: "swipeIndex must be a non-negative integer" });
    }

    const gameStateStore = createGameStateStorage(app.db);
    const rawRow = await gameStateStore.getByChatAndMessage(req.params.chatId, req.params.messageId, swipeIndex);
    if (!rawRow) return reply.send(null);
    const ownerSpatialProjection = await resolveOwnerSpatialProjection(
      req.params.chatId,
      {
        exactAnchor: { messageId: req.params.messageId, swipeIndex },
      },
      chat.metadata,
    );
    const row = projectGameSnapshotLocation(rawRow, ownerSpatialProjection)!;
    const manualOverrides = parseSnapshotJson<Record<string, string> | null>(row.manualOverrides, null);
    if (manualOverrides && ownerSpatialProjection?.ownerMode === "game") {
      delete manualOverrides.location;
    }

    return {
      id: row.id,
      chatId: row.chatId,
      messageId: row.messageId,
      swipeIndex: row.swipeIndex,
      date: row.date,
      time: row.time,
      location: row.location,
      weather: row.weather,
      temperature: row.temperature,
      worldCustomFields: normalizeWorldCustomFields(parseSnapshotJson(row.worldCustomFields, [])),
      presentCharacters: parseSnapshotJson(row.presentCharacters, []),
      recentEvents: parseSnapshotJson(row.recentEvents, []),
      playerStats: parseSnapshotJson(row.playerStats, null),
      personaStats: parseSnapshotJson(row.personaStats, null),
      personaPools: parseSnapshotJson(row.personaPools, null),
      manualOverrides,
      fieldLocks: parseTrackerFieldLocks(row.fieldLocks),
      hiddenTrackerFields: parseTrackerHiddenFields(row.hiddenTrackerFields),
      rulesetLive: parseStoredRulesetLive(row.rulesetLive),
      rulesetClocks: parseStoredRulesetClocks(row.rulesetClocks),
      committed: (row.committed as any) === 1,
      createdAt: row.createdAt,
    };
  });

  // Get latest game state for a chat (respects the active swipe of the last assistant message)
  app.get<{ Params: { id: string } }>("/:id/game-state", async (req, reply) => {
    const { createGameStateStorage } = await import("../services/storage/game-state.storage.js");
    const gameStateStore = createGameStateStorage(app.db);
    const msgs = await storage.listMessages(req.params.id);
    const visibleAnchor = resolveVisibleGameStateAnchor(msgs);
    const rawRow = await gameStateStore.getForGeneration(req.params.id, {
      preferLatestVisible: true,
      visibleAnchor,
    });
    if (!rawRow) return reply.send(null);
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const ownerSpatialProjection = await resolveOwnerSpatialProjection(
      req.params.id,
      rawRow.messageId ? { exactAnchor: { messageId: rawRow.messageId, swipeIndex: rawRow.swipeIndex } } : {},
      chat.metadata,
    );
    const row = projectGameSnapshotLocation(rawRow, ownerSpatialProjection)!;
    const presentCharacters = JSON.parse((row.presentCharacters as string) ?? "[]") as Array<Record<string, unknown>>;
    const playerStats = row.playerStats ? JSON.parse(row.playerStats as string) : null;
    const personaStats = row.personaStats ? JSON.parse(row.personaStats as string) : null;
    const personaPools = row.personaPools ? JSON.parse(row.personaPools as string) : null;
    const storedManualOverrides = row.manualOverrides
      ? (JSON.parse(row.manualOverrides as string) as Record<string, string>)
      : null;
    if (storedManualOverrides && ownerSpatialProjection?.ownerMode === "game") {
      delete storedManualOverrides.location;
    }
    const fieldLocks = parseTrackerFieldLocks(row.fieldLocks);
    const hiddenTrackerFields = parseTrackerHiddenFields(row.hiddenTrackerFields);
    const worldCustomFields = normalizeWorldCustomFields(parseSnapshotJson(row.worldCustomFields, []));

    // Enrich present characters with avatar paths
    // Match NPC names against the chat's known character cards, then fall back to stored NPC avatars on disk.
    const charsNeedingAvatar = presentCharacters.filter(
      (c) => !c.avatarPath && c.name && !isManualTrackerCharacterId(c.characterId),
    );
    if (charsNeedingAvatar.length > 0) {
      const chatCharIds: string[] = (() => {
        try {
          const parsed = JSON.parse((chat?.characterIds as string) ?? "[]");
          return Array.isArray(parsed) ? parsed.filter((id) => id !== PROFESSOR_MARI_ID) : [];
        } catch {
          return [];
        }
      })();
      // Build a name → avatarPath map from the chat's character records
      const nameToAvatar = new Map<string, string>();
      if (chatCharIds.length > 0) {
        const charRows = await app.db
          .select({ id: characters.id, data: characters.data, avatarPath: characters.avatarPath })
          .from(characters)
          .where(inArray(characters.id, chatCharIds));
        for (const cr of charRows) {
          try {
            const d = typeof cr.data === "string" ? JSON.parse(cr.data) : cr.data;
            if (d?.name && cr.avatarPath) {
              nameToAvatar.set(normalizeTextForMatch(d.name), cr.avatarPath as string);
            }
          } catch {
            /* skip */
          }
        }
      }
      const NPC_AVATAR_DIR = dataPath(DATA_DIR, "npcAvatars");
      for (const char of charsNeedingAvatar) {
        const name = char.name as string;
        // 1. Try matching a known character card by name
        const knownAvatar = nameToAvatar.get(normalizeTextForMatch(name));
        if (knownAvatar) {
          char.avatarPath = knownAvatar;
          continue;
        }
        // 2. Try loading a stored NPC avatar from disk
        const safeName = npcAvatarSlug(name);
        if (safeName) {
          const npcPath = join(NPC_AVATAR_DIR, req.params.id, `${safeName}.png`);
          if (existsSync(npcPath)) char.avatarPath = `/api/avatars/npc/${req.params.id}/${safeName}.png`;
        }
      }
    }

    return {
      id: row.id,
      chatId: row.chatId,
      messageId: row.messageId,
      swipeIndex: row.swipeIndex,
      date: row.date,
      time: row.time,
      location: row.location,
      weather: row.weather,
      temperature: row.temperature,
      worldCustomFields,
      presentCharacters,
      recentEvents: JSON.parse((row.recentEvents as string) ?? "[]"),
      playerStats,
      personaStats,
      personaPools,
      manualOverrides: storedManualOverrides,
      fieldLocks,
      hiddenTrackerFields,
      rulesetLive: parseStoredRulesetLive(row.rulesetLive),
      rulesetClocks: parseStoredRulesetClocks(row.rulesetClocks),
      createdAt: row.createdAt,
    };
  });

  // Update game state fields for a chat
  app.patch<{ Params: { id: string } }>("/:id/game-state", async (req, reply) => {
    const { createGameStateStorage } = await import("../services/storage/game-state.storage.js");
    const gameStateStore = createGameStateStorage(app.db);
    const body = req.body as Record<string, unknown>;
    const manual = body.manual === true;
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const ownerSpatialProjection = await resolveOwnerSpatialProjection(req.params.id, {}, chat.metadata);
    if (manual && body.location !== undefined && ownerSpatialProjection?.ownerMode === "game") {
      return reply.status(409).send({
        error: "Story location is controlled by the world map.",
        code: "spatial_location_authoritative",
        field: "location",
        location: formatOwnerSpatialBreadcrumb(ownerSpatialProjection),
      });
    }
    const gameStateUpdateOptions =
      ownerSpatialProjection?.ownerMode === "game"
        ? { compatibilityLocation: formatOwnerSpatialBreadcrumb(ownerSpatialProjection) }
        : undefined;
    // Explicit flag to wipe all manual overrides (e.g. from the Clear button)
    const clearOverrides = body.clearOverrides === true;
    const targetMessageId = typeof body.messageId === "string" && body.messageId ? body.messageId : null;
    const targetSwipeIndex =
      typeof body.swipeIndex === "number" && Number.isInteger(body.swipeIndex) && body.swipeIndex >= 0
        ? body.swipeIndex
        : null;
    const hasExplicitTarget = targetMessageId !== null && targetSwipeIndex !== null;
    const fields: Partial<{
      date: string | null;
      time: string | null;
      location: string | null;
      weather: string | null;
      temperature: string | null;
      worldCustomFields: WorldCustomField[];
      presentCharacters: any[];
      playerStats: any;
      personaStats: any[];
      personaPools: any[];
      fieldLocks: Record<string, boolean> | null;
      hiddenTrackerFields: Record<string, boolean> | null;
      rulesetLive: RulesetLiveStates | null;
    }> = {};
    if (body.date !== undefined) fields.date = coerceGameStateTextValue(body.date);
    if (body.time !== undefined) fields.time = coerceGameStateTextValue(body.time);
    if (body.location !== undefined) {
      if (ownerSpatialProjection?.ownerMode === "game") {
        logger.debug("[game-state] Ignored location patch because Spatial Context is authoritative");
      } else {
        fields.location = coerceGameStateTextValue(body.location);
      }
    }
    if (body.weather !== undefined) fields.weather = coerceGameStateTextValue(body.weather);
    if (body.temperature !== undefined) fields.temperature = coerceGameStateTextValue(body.temperature);
    if (body.worldCustomFields !== undefined)
      fields.worldCustomFields = normalizeWorldCustomFields(body.worldCustomFields);
    if (body.presentCharacters !== undefined) fields.presentCharacters = body.presentCharacters as any[];
    // Repair the Inventory Tracker arrays on the way in. Without this the agent
    // apply path is the only writer that enforces row shape, quantity bounds, and
    // the equipped/carried split — an older client, a direct API call, or the
    // Agent Suite editor could persist rows the agent itself could never produce.
    //
    // The normalizer only repairs the three tracker arrays and hands anything that is
    // not an object straight back, so the shape of `playerStats` itself is checked here.
    // `null` stays allowed: that is how a caller clears the stats.
    if (body.playerStats !== undefined) {
      if (body.playerStats !== null && !isRecord(body.playerStats)) {
        return reply.status(400).send({ error: "playerStats must be an object or null" });
      }
      fields.playerStats = normalizeInventoryTrackerPlayerStats(body.playerStats);
    }
    // The HUD reads every bar and pool row's name and numbers, so a malformed row would break it on each load.
    for (const key of ["personaStats", "personaPools"] as const) {
      if (body[key] === undefined) continue;
      const rows = manualPersonaStatRowsSchema.safeParse(body[key]);
      if (!rows.success) return reply.status(400).send({ error: `${key} must be a list of stat rows or null` });
      fields[key] = rows.data as any[];
    }
    if (body.fieldLocks !== undefined) fields.fieldLocks = normalizeTrackerFieldLocks(body.fieldLocks);
    if (body.hiddenTrackerFields !== undefined)
      fields.hiddenTrackerFields = normalizeTrackerHiddenFields(body.hiddenTrackerFields);
    // Live ruleset sheet state edited on the in-game sheet (a rest, a spent hit die, a corrected
    // pool). Bounded here like every other write of it; what the numbers mean is the ruleset's
    // business and the player's own game, so legality is not judged.
    if (body.rulesetLive !== undefined) {
      const live = body.rulesetLive === null ? null : rulesetLiveStatesSchema.safeParse(body.rulesetLive);
      if (live && !live.success) return reply.status(400).send({ error: "rulesetLive is not valid live sheet state" });
      fields.rulesetLive = live ? live.data : null;
    }
    // Target the same snapshot the GET endpoint returns — the one for the last
    // assistant message's active swipe — so edits persist to the row the user
    // actually sees. Falls back to updateLatest when no messages exist yet.
    let updated: Awaited<ReturnType<typeof gameStateStore.updateLatest>> = null;
    // Live sheet state is the game's, not one telling's, so it goes to the row GET reads, whatever
    // row the screen last loaded. A screen holding an older row wrote its long rest there while the
    // newer row kept the spent slot, which came back on the next reload.
    let liveRow: Awaited<ReturnType<typeof gameStateStore.updateLatest>> = null;
    if (hasExplicitTarget && fields.rulesetLive !== undefined) {
      const visible = resolveVisibleGameStateAnchor(await storage.listMessages(req.params.id));
      if (visible && (visible.messageId !== targetMessageId || visible.swipeIndex !== targetSwipeIndex)) {
        liveRow = await gameStateStore.updateByMessage(
          visible.messageId,
          visible.swipeIndex,
          req.params.id,
          { rulesetLive: fields.rulesetLive },
          false,
          gameStateUpdateOptions,
        );
        delete fields.rulesetLive;
      }
    }
    if (hasExplicitTarget && (!liveRow || Object.keys(fields).length > 0)) {
      const targetMessage = await storage.getMessage(targetMessageId);
      const targetSnapshot = await gameStateStore.getByChatAndMessage(req.params.id, targetMessageId, targetSwipeIndex);
      if (targetMessage?.chatId === req.params.id || targetSnapshot !== null) {
        updated = await gameStateStore.updateByMessage(
          targetMessageId,
          targetSwipeIndex,
          req.params.id,
          fields,
          manual,
          gameStateUpdateOptions,
        );
      }
    }
    if (!updated && !hasExplicitTarget) {
      const msgs = await storage.listMessages(req.params.id);
      for (let i = msgs.length - 1; i >= 0; i--) {
        if (msgs[i]!.role === "assistant") {
          const msg = msgs[i]!;
          updated = await gameStateStore.updateByMessage(
            msg.id,
            msg.activeSwipeIndex,
            req.params.id,
            fields,
            manual,
            gameStateUpdateOptions,
          );
          break;
        }
      }
    }
    if (!updated && !hasExplicitTarget) {
      updated = await gameStateStore.updateLatest(req.params.id, fields, manual);
    }
    // Whatever row answers, its live state is the one the sheet now reads.
    if (liveRow) updated = updated ? { ...updated, rulesetLive: liveRow.rulesetLive } : liveRow;
    // Wipe all manual overrides when explicitly requested. Every row's, because a regeneration
    // starts from the edits on any swipe of the reply it replaces.
    if (clearOverrides && updated) {
      await app.db
        .update(gameStateSnapshots)
        .set({ manualOverrides: null })
        .where(and(eq(gameStateSnapshots.chatId, req.params.id), isNotNull(gameStateSnapshots.manualOverrides)));
      updated = { ...updated, manualOverrides: null };
    }
    // If no snapshot exists yet, create one so manual edits aren't lost
    if (!updated && manual && !hasExplicitTarget) {
      const manualOverrides: Record<string, string> = {};
      const TRACKABLE = ["date", "time", "location", "weather", "temperature"] as const;
      for (const key of TRACKABLE) {
        const text = coerceGameStateTextValue(fields[key]);
        if (text) manualOverrides[key] = text;
      }
      await gameStateStore.create(
        {
          chatId: req.params.id,
          messageId: "",
          swipeIndex: 0,
          date: (fields.date as string) ?? null,
          time: (fields.time as string) ?? null,
          location:
            ownerSpatialProjection?.ownerMode === "game"
              ? formatOwnerSpatialBreadcrumb(ownerSpatialProjection)
              : ((fields.location as string) ?? null),
          weather: (fields.weather as string) ?? null,
          temperature: (fields.temperature as string) ?? null,
          worldCustomFields: normalizeWorldCustomFields(fields.worldCustomFields),
          presentCharacters: (fields.presentCharacters as any[]) ?? [],
          recentEvents: [],
          playerStats: (fields.playerStats as any) ?? null,
          personaStats: (fields.personaStats as any) ?? null,
          personaPools: (fields.personaPools as any) ?? null,
          fieldLocks: normalizeTrackerFieldLocks(fields.fieldLocks),
          hiddenTrackerFields: normalizeTrackerHiddenFields(fields.hiddenTrackerFields),
          ...(fields.rulesetLive !== undefined ? { rulesetLive: fields.rulesetLive } : {}),
        },
        Object.keys(manualOverrides).length > 0 ? manualOverrides : null,
      );
      updated = await gameStateStore.getLatest(req.params.id);
    }
    if (!updated) return notFound(reply, "No game state found");
    // The row stores live sheet state as JSON text; callers get the same object the GET returns.
    return projectGameSnapshotLocation(
      {
        ...updated,
        rulesetLive: parseStoredRulesetLive(updated.rulesetLive),
        rulesetClocks: parseStoredRulesetClocks(updated.rulesetClocks),
      },
      ownerSpatialProjection,
    );
  });

  // Delete all game state for a chat
  app.delete<{ Params: { id: string } }>("/:id/game-state", async (req, reply) => {
    const { createGameStateStorage } = await import("../services/storage/game-state.storage.js");
    const gameStateStore = createGameStateStorage(app.db);
    await gameStateStore.deleteForChat(req.params.id);
    return reply.status(204).send();
  });

  // Peek prompt — return an exact saved turn prompt when available, otherwise
  // assemble the prompt for this chat as if generating right now. `current`
  // skips the saved prompt: it was sent before that turn's summary ran (#8831).
  app.post<{ Params: { id: string }; Body: PeekPromptBody }>("/:id/peek-prompt", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");

    const chatMessages = await storage.listMessages(req.params.id);
    const current = req.body?.current === true;
    // A preview asked for on purpose has a saved request beside it; the client's own hint explains it then.
    const livePreviewNote = current
      ? undefined
      : "No saved model request was available, so this is a live best-effort preview assembled without sending.";
    const requestedMessageId = !current && typeof req.body?.messageId === "string" ? req.body.messageId.trim() : "";
    const requestedMessage = requestedMessageId
      ? (chatMessages.find((message) => message.id === requestedMessageId) ?? null)
      : null;
    if (requestedMessageId && !requestedMessage) {
      return notFound(reply, "Message not found in this chat");
    }
    const chatMeta = await metaWithSummaryEntries(chat);
    const chatMode = (chat.mode as string) ?? "roleplay";
    const advancedMemoryEnabled =
      chatMode === "roleplay" && normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled;
    const chatSummaryFingerprint = fingerprintChatSummary(chatMeta.summary);
    const visibleGameStateAnchor = resolveVisibleGameStateAnchor(chatMessages);
    let gameSnapshot: ReturnType<typeof loadLatestChatGameSnapshot> | undefined;
    const readGameSnapshot = () =>
      (gameSnapshot ??= loadLatestChatGameSnapshot(app, req.params.id, visibleGameStateAnchor));
    const supportsHiddenFromAI = chatMode === "conversation" || chatMode === "roleplay";

    const readCachedPrompt = async (
      extra: Record<string, unknown>,
      allowHistoricalCache = false,
    ): Promise<{
      messages: Array<{ role: string; content: string; parts?: PeekPromptPart[] }>;
      generationInfo?: Record<string, unknown>;
      gameToolPlanning?: GameToolPlanningInfo;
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
          await createAdvancedMemoryService(app.db).validatePrepared(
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
          agentNote: requestedMessage
            ? "This is the exact cached text prompt sent for the selected turn."
            : "This is the cached text prompt saved after provider preparation for the active assistant swipe.",
        };
      }
    }

    if (requestedMessage) {
      return notFound(reply, "No exact saved prompt is available for this turn");
    }

    if (advancedMemoryEnabled) {
      const preview = await forwardPromptPreview(app, req, { chatId: chat.id });
      if (preview.statusCode >= 400) return reply.status(preview.statusCode).send(preview.body);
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

    const ownerSpatialProjection = await resolveOwnerSpatialProjection(req.params.id, {}, chatMeta);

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
        const { createPromptsStorage } = await import("../services/storage/prompts.storage.js");
        const { createCharactersStorage } = await import("../services/storage/characters.storage.js");
        const {
          assemblePrompt,
          buildPromptMacroContext,
          resolveCharacterMacroData,
          resolvePromptIdleDuration,
          setLorebookEntryCounts,
          normalizeChatMacroVariables,
        } = await import("../services/prompt/index.js");
        const { parsePresetParameters, appendFallbackChatSummaryToSystemPrompt } =
          await import("../services/prompt/assembler.js");
        const { resolveReasoningMacroValue } = await import("../services/generation/provider-generation-runtime.js");
        const presetStore = createPromptsStorage(app.db);
        const charStore = createCharactersStorage(app.db);

        const preset = presetId ? await presetStore.getById(presetId) : null;
        const chatMode = (chat.mode as string) ?? "roleplay";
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

          // Apply context message limit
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
          const connections = createConnectionsStorage(app.db);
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
                  preset &&
                  !isStockMarinaraUniversalPreset(preset) &&
                  chatMode !== "conversation" &&
                  chatMode !== "game"
                    ? (parsePresetParameters(preset.parameters).reasoningEffort ?? null)
                    : DEFAULT_GENERATION_PARAMS.reasoningEffort,
              })
            : undefined;
          // Peek drops trailing replies, so providers preview a regenerate of the first one dropped.
          const firstDroppedReplyId: unknown = trailingReplies[0]?.id ?? filteredMessages[mappedMessages.length]?.id;
          const peekRegenerateMessageId = typeof firstDroppedReplyId === "string" ? firstDroppedReplyId : null;
          // A regenerate reads the reply it replaces as having no swipe and the location before it, as generation does.
          const peekLoreSwipeOverride = peekRegenerateMessageId
            ? new Map<string, number>([[peekRegenerateMessageId, -1]])
            : undefined;
          const promptMacroContext = await buildPromptMacroContext({
            db: app.db,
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
            chatId: req.params.id,
            lastGenerationType: "preview",
            idleDuration: promptIdleDuration,
            macroSources: [
              ...sections.map((section) => section.content),
              ...mappedMessages.map((message) => message.content),
              // Author's notes, a chat's own system or Game prompt, and the preset's mode prompts.
              JSON.stringify(chatMeta),
              preset ? JSON.stringify(preset) : "",
            ],
            nameCharacterReferences: !(preset && chatMode !== "conversation" && chatMode !== "game"),
          });
          const resolvePromptMacros = (value: string, lorebookEntryCounts?: Readonly<Record<string, number>>) => {
            setLorebookEntryCounts(promptMacroContext, lorebookEntryCounts);
            return resolveMacros(value, promptMacroContext);
          };
          // Apply regex scripts to prompt context (mirrors generate.routes.ts).
          const regexStore = createRegexScriptsStorage(app.db);
          applyRegexScriptsToPromptMessages(mappedMessages, await regexStore.list(), {
            resolveMacros: (value, randomSeed) =>
              resolveMacros(value, promptMacroContext, { trimResult: false, randomSeed }),
            targetPromptPresetId: presetId,
          });
          promptMacroContext.lastInput = [...mappedMessages]
            .reverse()
            .find((message) => message.role === "user")?.content;
          const peekLocationProjection = peekRegenerateMessageId
            ? await resolveOwnerSpatialProjection(req.params.id, { beforeMessageId: peekRegenerateMessageId }, chatMeta)
            : ownerSpatialProjection;
          const lorebookScopeExclusions = resolveLorebookScopeExclusions(chatMode, chatMeta, {
            chatId: req.params.id,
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
                    promptDecisionCacheKey(req.params.id, latestTurnDecisionId(filteredMessages), decisionModelId),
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
                promptDecisionCacheKey(req.params.id, latestTurnDecisionId(filteredMessages), decisionModelId),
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
                chatId: req.params.id,
                chatMeta,
                mode: chatMode,
                targetCharacterIds: assistantCharacterIds,
                personaId,
                wrapFormat,
                regenerateMessageId: peekRegenerateMessageId,
                currentLocation: capabilityPromptLocation(peekLocationProjection, chatMode),
                preview: true,
              },
              app.db,
              new Map(),
              { claimedLorebooks: claimedLorebookFallback(scan, lorebookScopeExclusions) },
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
            const renderedConversationPrompt = resolveMacros(
              conversationPromptTemplate
                .replace(/\{\{charName\}\}/g, charNameList)
                .replace(/\{\{userName\}\}/g, personaName),
              conversationOutlets.macroContext(promptMacroContext),
              { deferConditionalOperand: isOutletConditionOperand },
            );
            const wrapFormat = normalizePromptWrapFormat((preset as Record<string, unknown> | null)?.wrapFormat);
            const lorebookResult = await processLorebooks(app.db, mappedMessages, null, {
              chatId: req.params.id,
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
              {
                role: "system" as const,
                content: formatConversationInstructionsForWrap(renderedConversationPrompt, wrapFormat),
              },
              // Tagged as history so a depth entry counts chat messages only, as in generation.
              ...mappedMessages.map((message) => ({ ...message, contextKind: "history" as const })),
            ];
            conversationOutlets.settleVariables(promptMacroContext, lorebookResult.outlets);
            decodeDeferredRelocationConditionals(
              promptMessages,
              {},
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
            // The story this chat belongs to and what its characters did in other chats, as the reply gets them (#10961).
            // A hosted room's replies get none of this, so neither does their preview.
            const storyLink = hostsLiveRoom(chatMeta)
              ? null
              : storyLinkOf({ ...chat, mode: "conversation", metadata: chatMeta });
            const { connectedChatBlock, systemPromptAppend } = await resolveConversationConnectedChatContext({
              chatId: req.params.id,
              connectedChatId: storyLink?.storyChatId ?? null,
              storyKind: storyLink?.kind,
              conversationCommandsEnabled: chatMeta.characterCommands !== false,
              chatMeta,
              personaName,
              chats: storage,
              chars: charStore,
              gameStateStore: createGameStateStorage(app.db),
              wrapFormat,
            });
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
                    app.db,
                    req.params.id,
                    assistantCharacterIds,
                    characterNames,
                    personaName,
                    typeof lastUserText === "string" ? lastUserText : "",
                    1500,
                    resolveConversationTimeZone(chatMeta),
                    wrapFormat,
                  )
                : null;
            if (awarenessBlock) {
              const firstTurn = messages.findIndex(
                (message) => message.role === "user" || message.role === "assistant",
              );
              messages.splice(firstTurn >= 0 ? firstTurn : messages.length, 0, {
                role: "system",
                content: awarenessBlock,
              });
            }
            if (systemPromptAppend && messages[0]?.role === "system") {
              messages[0] = { ...messages[0], content: `${messages[0].content}\n\n${systemPromptAppend}` };
            }
            if (connectedChatBlock) messages.push({ role: "user", content: connectedChatBlock });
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
              app.db,
              mappedMessages,
              latestGameState
                ? (parseGameStateRow(latestGameState as Record<string, unknown>) as unknown as Record<string, unknown>)
                : null,
              {
                chatId: req.params.id,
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
                    createCharactersStorage(app.db).getById(id, chat.id),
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
          const activeChatSummaryReaders =
            activeChatSummary || activeChatSummaryLayout
              ? mergedChatSummaryReaders({
                  characterIds: assistantCharacterIds,
                  individual: normalizeGroupChatMode(chatMeta.groupChatMode) === "individual",
                  impersonate: false,
                  narratorCharacterId: normalizeAdvancedMemorySettings(chatMeta.advancedMemory).narratorCharacterId,
                  ...(await resolveCharacterMacroData(app.db, assistantCharacterIds, chat.id)),
                })
              : undefined;
          if (!preset && chatMode === "roleplay") {
            const lorebookResult = await processLorebooks(app.db, mappedMessages, null, {
              chatId: req.params.id,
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
            let messages: Parameters<typeof toPeekPromptMessages>[0] = [...mappedMessages];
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
            await withPackageContext(messages, lorebookResult);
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
          const promptActiveAgentIds = Array.isArray(chatMeta.activeAgentIds)
            ? (chatMeta.activeAgentIds as string[])
            : [];
          const activePromptAgentIds = filterGameInternalAgentIds(chatMode, promptActiveAgentIds);
          const personaFieldSettings = await loadPersonaStatsFieldSettings(createAgentsStorage(app.db));
          const { personaPoolsLive, liveCharacterPoolKeys } = await resolveLivePromptPools({
            agentsEnabled: chatMeta.enableAgents === true,
            activeAgentIds: activePromptAgentIds,
            personaFieldSettings,
            characterFieldsOff: await loadCharacterTrackerFieldsOff(createAgentsStorage(app.db)),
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

          const assembled = await assemblePrompt({
            db: app.db,
            worldState: promptMacroContext.worldState,
            model: connection?.model,
            reasoning: promptReasoning,
            localVariables: chatMacroVariables,
            preset: preset as any,
            sections: sections as any,
            groups: groups as any,
            choiceBlocks: choiceBlocks as any,
            chatChoices,
            chatId: req.params.id,
            characterIds: assistantCharacterIds,
            lorebookCharacterIds,
            decisions: promptMacroContext.decisions,
            lorebookDecisions,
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
            activeLorebookIds: Array.isArray(chatMeta.activeLorebookIds)
              ? (chatMeta.activeLorebookIds as string[])
              : [],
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

          // Strip <speaker> tags from chat history to save tokens (game already returned above, so this is Roleplay)
          const isGroupChat = assistantCharacterIds.length > 1;
          if (isGroupChat && chatMode !== "conversation") {
            stripSpeakerTagsExceptLastAssistant(assembled.messages);
          }

          // Inject group chat speaker tag instructions
          const groupChatMode = normalizeGroupChatMode(chatMeta.groupChatMode);
          const groupSpeakerColors =
            chatMeta.groupSpeakerColors === true || (chatMode === "conversation" && isGroupChat);

          if (isGroupChat && groupChatMode === "merged" && groupSpeakerColors && chatMode !== "conversation") {
            // Fetch character names for the example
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
                  fieldParts.push(
                    wrapContent(resolvePromptMacros(personaFields.backstory), "backstory", wrapFormat, 2),
                  );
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
              // Include enabled RPG attributes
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

          // #10253: where the preset's Others' Public Faces marker puts them, or after the first system message.
          // No responder is picked, so no face is left out; each real turn leaves out the responder's own.
          let othersPublicFacesNote: string | undefined;
          if (sendOtherPublicFaces) {
            const { profilesById } = await resolveCharacterMacroData(app.db, allCharacterIds, chat.id);
            const block = buildOtherPublicFacesBlock({
              profilesById,
              activeCharacterIds: assistantCharacterIds,
              targetCharacterId: "",
              // Resolve faces with the preset's values, as a real reply does.
              promptMacroContext: {
                ...promptMacroContext,
                ...assembled.referenceMacros,
                variables: assembled.macroVariables,
                agentData: { ...promptMacroContext.agentData, ...assembled.macroAgentData },
              },
              wrapFormat,
            });
            placeOtherPublicFacesBlock(assembled.messages, block);
            if (block) {
              othersPublicFacesNote =
                "Others' Public Faces shows every active character's Public Face here; each character's own turn leaves out its own.";
            }
          }

          // Tracker context fallback: mirror the read-only snapshot injection from /api/generate
          const activeAgentIds = Array.isArray(chatMeta.activeAgentIds) ? (chatMeta.activeAgentIds as string[]) : [];
          const chatEnableAgents = shouldEnableAgentsForGeneration({
            chatEnableAgents: chatMeta.enableAgents === true,
            impersonate: false,
            impersonateBlockAgents: false,
          });
          if (chatEnableAgents && activeAgentIds.length > 0) {
            const [gameSnapshot, beholderRun, characterFieldsOff] = await Promise.all([
              readGameSnapshot(),
              activeAgentIds.includes("beholder")
                ? createAgentsStorage(app.db).getLastSuccessfulRunByType("beholder", req.params.id)
                : Promise.resolve(null),
              loadCharacterTrackerFieldsOff(createAgentsStorage(app.db)),
            ]);
            const snap = projectGameSnapshotLocation(gameSnapshot, ownerSpatialProjection);
            const contextBlock = formatPeekTrackerContextBlock({
              wrapFormat,
              snap,
              beholderState: normalizeBeholderState(beholderRun?.resultData),
              chatMeta,
              chatEnableAgents,
              activeAgentIds,
              characterFieldsOff,
              personaFieldSettings,
            });

            if (contextBlock) {
              assembled.messages.splice(findTrackerContextInsertIndex(assembled.messages), 0, {
                role: "user",
                content: contextBlock,
                contextKind: "injection",
              });
            }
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
  });

  // Swipes

  // List swipes for a message
  app.get<{ Params: { chatId: string; messageId: string } }>("/:chatId/messages/:messageId/swipes", async (req) => {
    return storage.getSwipes(req.params.messageId);
  });

  // Add a swipe
  app.post<{ Params: { chatId: string; messageId: string } }>("/:chatId/messages/:messageId/swipes", async (req) => {
    const { content, silent } = req.body as { content: string; silent?: boolean };
    return storage.addSwipe(req.params.messageId, content, silent);
  });

  // Add multiple swipes in one round trip. Used for alternate greetings during chat setup.
  app.post<{ Params: { chatId: string; messageId: string } }>(
    "/:chatId/messages/:messageId/swipes/bulk",
    async (req, reply) => {
      const { contents, silent } = req.body as { contents?: unknown; silent?: boolean };
      if (!Array.isArray(contents)) {
        return reply.status(400).send({ error: "contents must be a non-empty array of strings" });
      }
      const normalized = contents
        .map((content) => (typeof content === "string" ? content.trim() : ""))
        .filter((content) => content.length > 0);
      if (normalized.length === 0) {
        return reply.status(400).send({ error: "contents must include at least one non-empty string" });
      }
      const message = await storage.getMessage(req.params.messageId);
      if (!message || message.chatId !== req.params.chatId) {
        return notFound(reply, "Message not found");
      }
      const created: Array<{ id: string; index: number }> = [];
      for (const content of normalized) {
        created.push(await storage.addSwipe(req.params.messageId, content, silent ?? true));
      }
      return { swipes: created };
    },
  );

  /**
   * #9999: deleting swipe `from` of a message renumbers the swipes after it, so agents still working for that swipe or
   * a later one would write their lore under a number that is gone or now names another swipe. They are cancelled,
   * and the delete waits (a bounded while) for them to unwind, so a write already on its way lands before the refs are
   * renumbered and moves with them. A request still in activeGenerations is not one of them: a reply not saved yet has
   * no swipe, and Conversation and Game requests run their agents there until they end. The delete is refused then
   * (false), as generate refuses a second request, after the same wait for one already stopped. It is refused too
   * while an agent retry has read the chat but not yet named its swipe (its numbers would be the ones before the
   * delete), and when a cancelled run is still registered after the wait (its write could still land after the
   * renumbering).
   */
  const cancelAgentRunsFromSwipe = async (chatId: string, messageId: string, from: number) => {
    const { activeGenerations, activeAgentRuns } = app as unknown as {
      activeGenerations?: Map<string, { abortController: AbortController }>;
      activeAgentRuns?: Map<
        string,
        Set<{
          abortController: AbortController;
          messageId: string | null;
          swipeIndex: number | null;
          targetPending?: boolean;
        }>
      >;
    };
    const stopped = activeGenerations?.get(chatId);
    let deadline = performance.now() + CANCELLED_AGENT_RUN_WAIT_MS;
    while (
      stopped?.abortController.signal.aborted &&
      activeGenerations?.get(chatId) === stopped &&
      performance.now() < deadline
    ) {
      await sleep(100);
    }
    if (activeGenerations?.has(chatId)) return false;
    if ([...(activeAgentRuns?.get(chatId) ?? [])].some((run) => run.targetPending)) return false;
    const cancelled = [...(activeAgentRuns?.get(chatId) ?? [])].filter(
      (run) => run.messageId === messageId && (run.swipeIndex ?? 0) >= from,
    );
    for (const run of cancelled) {
      logger.info("[agents] Cancelling work for %s:%d before deleting swipe %d", messageId, run.swipeIndex ?? 0, from);
      run.abortController.abort();
    }
    deadline = performance.now() + CANCELLED_AGENT_RUN_WAIT_MS;
    while (cancelled.some((run) => activeAgentRuns?.get(chatId)?.has(run)) && performance.now() < deadline) {
      await sleep(100);
    }
    return !cancelled.some((run) => activeAgentRuns?.get(chatId)?.has(run));
  };
  const generationRunning = (reply: FastifyReply) =>
    reply.status(409).send({ error: "Wait for the current generation or agents to finish before deleting a swipe." });

  /**
   * The reply to a player's /dm is in its story as a "Text from" card, which shows the swipe shown here (#10961). Returns
   * the story's id when the card changed, so the client can read that chat again; the card keeps its saved audience.
   */
  const syncReplyCardToShownSwipe = async (chatId: string, messageId: string): Promise<string | null> => {
    try {
      const synced = await syncPersonaDmReplyCard(storage, {
        chatId,
        replyMessageId: messageId,
        keepAudience: true,
        characterName: async (characterId) => {
          const row = await createCharactersStorage(app.db).getById(characterId);
          return row ? readCharacterNameFromRow(row) || null : null;
        },
      });
      return synced?.roleplayChatId ?? null;
    } catch (error) {
      logger.warn(error, "[chats] Could not update the story's reply card for message %s", messageId);
      // A write may have landed before the one that failed: the story is read again either way.
      return storyChatIdOf(await storage.getById(chatId).catch(() => null));
    }
  };

  // Delete a swipe without deleting the parent message
  app.delete<{ Params: { chatId: string; messageId: string; index: string } }>(
    "/:chatId/messages/:messageId/swipes/:index",
    async (req, reply) => {
      const index = Number.parseInt(req.params.index, 10);
      if (!Number.isInteger(index) || index < 0) {
        return reply.status(400).send({ error: "Valid swipe index is required" });
      }

      // One at a time with swipe switches, since both move which telling a game's inventory follows.
      return withChatSwipeSelectionQueue(req.params.chatId, async () => {
        // The chat's queue, generation check and agent runs only cover the message when it is this chat's.
        const previous = await storage.getMessage(req.params.messageId);
        if (!previous || previous.chatId !== req.params.chatId) {
          return notFound(reply, "Message not found");
        }
        const swipes = await storage.getSwipes(req.params.messageId);
        if (swipes.length <= 1) {
          return reply.status(400).send({ error: "Cannot delete the last remaining swipe" });
        }

        const target = swipes.find((swipe: any) => swipe.index === index);
        if (!target) {
          return notFound(reply, "Swipe not found");
        }

        if (!(await cancelAgentRunsFromSwipe(req.params.chatId, req.params.messageId, index))) {
          return generationRunning(reply);
        }
        // Clean up pending influences from this swipe before removing it so a failed cleanup stays retryable.
        await cleanupDeletedSwipePendingInfluences(storage, req.params.chatId, req.params.messageId, [target]);
        // Storage moves every per-swipe record with the swipes, the game's inventory tellings included.
        const updated = await storage.removeSwipe(req.params.messageId, index);
        if (!updated) {
          return notFound(reply, "Message not found");
        }
        const syncedStoryChatId =
          previous.role === "assistant"
            ? await syncReplyCardToShownSwipe(req.params.chatId, req.params.messageId)
            : null;
        return syncedStoryChatId ? { ...updated, syncedStoryChatId } : updated;
      });
    },
  );

  // Delete every alternate while preserving the selected swipe.
  app.delete<{ Params: { chatId: string; messageId: string; index: string } }>(
    "/:chatId/messages/:messageId/swipes/others/:index",
    async (req, reply) => {
      const keepIndex = Number(req.params.index);
      if (!/^\d+$/u.test(req.params.index) || !Number.isSafeInteger(keepIndex)) {
        return reply.status(400).send({ error: "Valid swipe index is required" });
      }

      return withChatSwipeSelectionQueue(req.params.chatId, async () => {
        const message = await storage.getMessage(req.params.messageId);
        if (!message || message.chatId !== req.params.chatId) {
          return notFound(reply, "Message not found");
        }
        const swipes = await storage.getSwipes(req.params.messageId);
        if (!swipes.some((swipe: any) => swipe.index === keepIndex)) {
          return notFound(reply, "Swipe not found");
        }

        // Descending indexes keep the selected swipe stable until lower rows are
        // removed, after which the existing removal path shifts it safely to 0.
        if (!(await cancelAgentRunsFromSwipe(req.params.chatId, req.params.messageId, keepIndex === 0 ? 1 : 0))) {
          return generationRunning(reply);
        }
        const removedSwipes = [...swipes].filter((swipe: any) => swipe.index !== keepIndex);
        // Clean up pending influences from removed swipes before deleting them so a failed cleanup stays retryable.
        await cleanupDeletedSwipePendingInfluences(storage, req.params.chatId, req.params.messageId, removedSwipes);
        for (const swipe of [...removedSwipes].sort((a: any, b: any) => b.index - a.index)) {
          await storage.removeSwipe(req.params.messageId, swipe.index);
        }
        const kept = await storage.getMessage(req.params.messageId);
        // Once, after every removal: the kept swipe is the one shown now.
        const syncedStoryChatId =
          kept && message.role === "assistant"
            ? await syncReplyCardToShownSwipe(req.params.chatId, req.params.messageId)
            : null;
        return syncedStoryChatId && kept ? { ...kept, syncedStoryChatId } : kept;
      });
    },
  );

  // Set active swipe
  app.put<{ Params: { chatId: string; messageId: string } }>(
    "/:chatId/messages/:messageId/active-swipe",
    async (req, reply) => {
      const { index } = req.body as { index: number };
      return withChatSwipeSelectionQueue(req.params.chatId, async () => {
        // The chat's queue only covers the message when it is this chat's.
        const message = await storage.getMessage(req.params.messageId);
        if (!message || message.chatId !== req.params.chatId) {
          return notFound(reply, "Message not found");
        }
        // Storage switches what follows the shown swipe, the game's inventory included (#6774).
        const updated = await storage.setActiveSwipe(req.params.messageId, index);
        if (!updated || message.role !== "assistant") return updated;
        const syncedStoryChatId = await syncReplyCardToShownSwipe(req.params.chatId, req.params.messageId);
        return syncedStoryChatId ? { ...updated, syncedStoryChatId } : updated;
      });
    },
  );

  // Export

  type ExportFormat = "jsonl" | "text" | "markdown" | "html";
  type ChatRow = NonNullable<Awaited<ReturnType<typeof storage.getById>>>;

  const normalizeExportFormat = (value: unknown): ExportFormat => {
    const normalized = typeof value === "string" ? value.toLowerCase() : "";
    if (normalized === "text") return "text";
    if (normalized === "markdown" || normalized === "md") return "markdown";
    if (normalized === "html") return "html";
    return "jsonl";
  };

  const normalizeExportBoolean = (value: unknown): boolean =>
    value === true || value === "true" || value === "1" || value === 1;

  const parseExportCharacterIds = (raw: unknown): string[] => {
    if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === "string");
    if (typeof raw !== "string") return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
    } catch {
      return [];
    }
  };

  const parseExportMetadata = (raw: unknown): Record<string, unknown> => {
    if (!raw) return {};
    if (typeof raw === "object") return raw as Record<string, unknown>;
    if (typeof raw !== "string") return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  };

  const getExportThinking = (extra: Record<string, unknown>): string | null => {
    const value = extra.thinking ?? extra.reasoning ?? extra.reasoning_content;
    if (typeof value === "string" && value.trim().length > 0) return value;

    if (Array.isArray(extra.reasoning_details)) {
      const details = extra.reasoning_details
        .map((item) => {
          if (!item || typeof item !== "object" || Array.isArray(item)) return null;
          const detailRecord = item as Record<string, unknown>;
          const detail = detailRecord.text ?? detailRecord.summary ?? detailRecord.thinking ?? detailRecord.content;
          return typeof detail === "string" && detail.trim().length > 0 ? detail.trim() : null;
        })
        .filter((detail): detail is string => detail !== null)
        .join("\n\n");
      return details || null;
    }

    return null;
  };

  const EXPORT_REASONING_EXTRA_KEYS = new Set(["thinking", "reasoning", "reasoning_content", "reasoning_details"]);

  const INTERNAL_EXPORT_EXTRA_KEYS = new Set([
    "advancedMemoryReceipt",
    "cachedPrompt",
    "chatCompletionsReasoning",
    "chatSummaryFingerprint",
    "contextInjections",
    "conversationCommandContent",
    "encryptedReasoning",
    "geminiParts",
    "generationInfo",
    "generationReplay",
    "lorebookGenerationTriggers",
    "lorebookScan",
  ]);

  const sanitizeExportExtra = (extra: Record<string, unknown>): Record<string, unknown> => {
    const sanitized = { ...extra };
    for (const key of INTERNAL_EXPORT_EXTRA_KEYS) {
      delete sanitized[key];
    }
    return sanitized;
  };

  const sanitizeJsonlMessageExtra = (extra: Record<string, unknown>): Record<string, unknown> => {
    const sanitized = sanitizeExportExtra(extra);
    for (const key of EXPORT_REASONING_EXTRA_KEYS) {
      delete sanitized[key];
    }
    delete sanitized.marinara_swipes;
    return sanitized;
  };

  const sanitizeBranchedMessageExtra = (extra: Record<string, unknown>): Record<string, unknown> => {
    const sanitized = sanitizeExportExtra(extra);
    delete sanitized.summaryCandidate;
    delete sanitized.summaryDebug;
    return sanitized;
  };

  const isExportRecord = (value: unknown): value is Record<string, unknown> =>
    !!value && typeof value === "object" && !Array.isArray(value);

  const readExportName = (value: unknown): string | null =>
    typeof value === "string" && value.trim().length > 0 ? value.trim() : null;

  const addExportName = (names: Set<string>, value: unknown): void => {
    const name = readExportName(value);
    if (!name) return;
    const normalized = normalizeTextForMatch(name);
    if (normalized) names.add(normalized);
  };

  const stripJournalNpcTitlePrefix = (value: string): string => {
    const trimmed = value.trim();
    let offset = 0;
    for (const char of trimmed) {
      const isNumber = /[0-9]/.test(char);
      const isLetter = char.toLocaleLowerCase() !== char.toLocaleUpperCase();
      if (isNumber || isLetter) break;
      offset += char.length;
    }
    return trimmed
      .slice(offset)
      .replace(/^npc\s*[:\-]\s*/i, "")
      .trim();
  };

  const collectExportJournalNpcNames = (
    metadata: Record<string, unknown>,
    charNameMap: Map<string, string>,
  ): Set<string> => {
    const names = new Set<string>();
    for (const name of charNameMap.values()) addExportName(names, name);
    for (const npc of Array.isArray(metadata.gameNpcs) ? metadata.gameNpcs : []) {
      if (isExportRecord(npc)) addExportName(names, npc.name);
    }
    for (const card of Array.isArray(metadata.gameCharacterCards) ? metadata.gameCharacterCards : []) {
      if (isExportRecord(card)) addExportName(names, card.name);
    }
    return names;
  };

  const sanitizeGameJournalForExport = (journal: unknown, knownNpcNames: Set<string>): unknown => {
    if (!isExportRecord(journal) || knownNpcNames.size === 0) return journal;

    const isKnownNpcName = (value: unknown): boolean => {
      const direct = normalizeTextForMatch(value);
      if (direct && knownNpcNames.has(direct)) return true;
      if (typeof value !== "string") return false;
      const stripped = normalizeTextForMatch(stripJournalNpcTitlePrefix(value));
      return !!stripped && knownNpcNames.has(stripped);
    };

    const entries = Array.isArray(journal.entries)
      ? journal.entries.filter((entry) => {
          if (!isExportRecord(entry) || entry.type !== "npc") return true;
          return isKnownNpcName(entry.title);
        })
      : journal.entries;
    const npcLog = Array.isArray(journal.npcLog)
      ? journal.npcLog.filter((entry) => isExportRecord(entry) && isKnownNpcName(entry.npcName))
      : journal.npcLog;

    return {
      ...journal,
      entries,
      npcLog,
    };
  };

  const sanitizeChatMetadataForJsonlExport = (
    metadata: Record<string, unknown>,
    knownNpcNames: Set<string>,
  ): Record<string, unknown> => {
    // Outside addresses and keys (Discord mirror, translator, haptics server) stay on this install.
    const sanitized = omitChatMetadataLocalDestinations(metadata);
    delete sanitized.branchParentChatId;
    delete sanitized.branchParentMessageId;
    delete sanitized.branchMessageId;
    for (const key of Object.keys(sanitized)) {
      if (key.startsWith("segmentEdit:") || key.startsWith("segmentDelete:")) delete sanitized[key];
    }
    if ("gameJournal" in sanitized) {
      sanitized.gameJournal = sanitizeGameJournalForExport(sanitized.gameJournal, knownNpcNames);
    }
    return sanitized;
  };

  const safeExportNamePart = (value: unknown, fallback: string): string => {
    const source = typeof value === "string" && value.trim() ? value.trim() : fallback;
    return (
      source
        .normalize("NFKD")
        .replace(/[^\w .-]+/g, "_")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80) || fallback
    );
  };

  const serializeChatTranscript = async (
    chat: ChatRow,
    format: ExportFormat,
    options: {
      includeReasoning?: boolean;
      includeAvatars?: boolean;
      includePrivateNotes?: boolean;
      /** Export only the messages from one boundary to the other, inclusive, in chat order (#8547). */
      range?: { startMessageId: string; endMessageId: string };
    } = {},
  ) => {
    const includeReasoning = options.includeReasoning === true;
    const includePrivateNotes = options.includePrivateNotes === true;
    const { range } = options;
    const exportNoteExtra = (extra: Record<string, unknown>) =>
      includePrivateNotes ? extra : stripPrivateMessageNote(extra);
    // ponytail: a range still reads the whole chat once, like a full export; a ranged storage read is the
    // upgrade path if excerpts of very long chats get slow.
    const rawMessages = await storage.listMessages(chat.id);
    const charIds = parseExportCharacterIds(chat.characterIds);
    const metadata = { ...parseExportMetadata(chat.metadata) };
    // Summary entries live in their own table (#10629); the export carries them in the metadata as before.
    const exportedSummaryEntries = await storage.getSummaryEntries(chat.id, chat.metadata);
    if (exportedSummaryEntries.length) metadata.summaryEntries = exportedSummaryEntries;
    const allMsgs = rawMessages.map((message) => ({ ...message }));
    if (chat.mode === "game") applyAllSegmentEdits(allMsgs, metadata, rawMessages);
    // Boundaries are found in the stored order, since segment edits can drop messages from the copy.
    const rangeIds = new Set<string>();
    if (range) {
      const start = rawMessages.findIndex((message) => message.id === range.startMessageId);
      const end = rawMessages.findIndex((message) => message.id === range.endMessageId);
      if (start >= 0 && end >= 0) {
        for (const message of rawMessages.slice(Math.min(start, end), Math.max(start, end) + 1)) {
          rangeIds.add(message.id);
        }
      }
    }
    const msgs = range ? allMsgs.filter((message) => rangeIds.has(message.id)) : allMsgs;
    const messageIndexById = new Map(msgs.map((message, index) => [message.id, index]));
    const spatialContextHistory = (await createSpatialContextStorage().listForChat(chat.id))
      .map((snapshot) => ({
        messageIndex: snapshot.messageId === "" ? -1 : messageIndexById.get(snapshot.messageId),
        swipeIndex: snapshot.swipeIndex,
        currentLocationId: snapshot.currentLocationId,
        definitionRevision: snapshot.definitionRevision,
      }))
      .filter(
        (
          snapshot,
        ): snapshot is {
          messageIndex: number;
          swipeIndex: number;
          currentLocationId: string | null;
          definitionRevision: number;
        } => snapshot.messageIndex !== undefined,
      )
      .sort((left, right) => left.messageIndex - right.messageIndex || left.swipeIndex - right.swipeIndex);

    // An excerpt leaves the branch name out of its title and header: a name suggested from the fork
    // message would carry text from outside the range.
    const branchName = !range && typeof metadata.branchName === "string" ? metadata.branchName : "";

    // Build a characterId → name map for all characters in this chat
    const charNameMap = new Map<string, string>();
    const charAvatarPathMap = new Map<string, string>();
    if (charIds.length > 0) {
      try {
        const rows = await app.db.select().from(characters).where(inArray(characters.id, charIds));
        for (const row of rows) {
          if (row.avatarPath) charAvatarPathMap.set(row.id, row.avatarPath);
          const data = JSON.parse(row.data);
          if (data?.name) charNameMap.set(row.id, data.name);
        }
      } catch {
        // fall through — use chat name as fallback
      }
    }
    const primaryCharName = (charIds[0] && charNameMap.get(charIds[0])) ?? chat.name;
    const jsonlMetadata = sanitizeChatMetadataForJsonlExport(
      metadata,
      collectExportJournalNpcNames(metadata, charNameMap),
    );
    // One read of the player for the snapshot and the prompt fields, so {{personaOutfit}} reads like generation's.
    const exportIdentity = await resolveChatUserIdentity(createCharactersStorage(app.db), chat);
    const persona = exportIdentity ? personaSnapshotFromIdentity(exportIdentity) : null;
    // A game's world travels as its snapshot, so the imported game plays in the same world.
    const worldSnapshotText = chat.mode === "game" ? await createGameWorldSnapshotsStorage(app.db).raw(chat.id) : null;
    // A stored snapshot that does not read is left out, so the rest of the chat still exports.
    let worldSnapshot: unknown;
    if (worldSnapshotText) {
      try {
        worldSnapshot = JSON.parse(worldSnapshotText);
      } catch {
        logger.warn("World snapshot of chat %s does not read; it is left out of the export", chat.id);
      }
    }
    const { buildPromptMacroContext, resolvePromptMessageMacros, normalizeChatMacroVariables } =
      await import("../services/prompt/index.js");
    const exportCharacterIds = resolveActiveCharacterIds(charIds, metadata, {
      mode: (chat.mode as string | undefined) ?? "roleplay",
      allowEmpty: true,
    });
    const promptMacroContext = await buildPromptMacroContext({
      db: app.db,
      characterIds: exportCharacterIds,
      personaName: persona?.name ?? "User",
      personaDescription: cardPromptText(persona?.description),
      personaFields: exportIdentity ? personaPromptFields(exportIdentity) : undefined,
      groupScenarioOverrideText:
        typeof metadata.groupScenarioText === "string" && metadata.groupScenarioText.trim()
          ? metadata.groupScenarioText.trim()
          : null,
      // From the exported messages, so a message with {{input}} in an excerpt never resolves to an
      // unexported one. A whole-chat export passes every message, so its result is unchanged.
      lastInput: [...msgs].reverse().find((msg) => msg.role === "user")?.content,
      chatId: chat.id,
      // Without the chat's own variables an exported transcript would print a
      // raw {{char1}} where the model was sent "Mary".
      localVariables: normalizeChatMacroVariables(metadata.macroVariables),
      lastGenerationType: "export",
      macroSources: msgs.map((message) => message.content),
    });

    const getDisplayName = (msg: { role: string; characterId?: string | null }) => {
      if (msg.role === "user") return "User";
      if (msg.role === "system") return "System";
      if (msg.role === "narrator") return "Narrator";
      if (msg.characterId && charNameMap.has(msg.characterId)) return charNameMap.get(msg.characterId)!;
      return primaryCharName;
    };
    const resolveExportMessageContent = (msg: { content: string; characterId?: string | null }) =>
      resolvePromptMessageMacros([{ content: msg.content, characterId: msg.characterId }], promptMacroContext)[0]!
        .content;

    if (format === "markdown" || format === "html") {
      const userName = persona?.name?.trim() || "User";
      const entries: TranscriptDocumentEntry[] = [];
      for (const msg of msgs) {
        const extra = parseExportMetadata(msg.extra);
        const content = resolveExportMessageContent(msg);
        if (!isStoryTranscriptMessage({ role: msg.role, content, extra })) continue;
        const displayName = getDisplayName(msg);
        const snapshotName =
          msg.role === "user" && isExportRecord(extra.personaSnapshot)
            ? readExportName(extra.personaSnapshot.name)
            : null;
        const isCharacterTurn = msg.role === "assistant" && chat.mode !== "game" && displayName !== "Narrator";
        entries.push({
          speakerKey:
            msg.role === "user" ? "user" : isCharacterTurn ? `character:${msg.characterId ?? "primary"}` : "narrator",
          speaker: msg.role === "user" ? (snapshotName ?? userName) : isCharacterTurn ? displayName : "Narrator",
          role: isCharacterTurn || msg.role === "user" ? msg.role : "narrator",
          content,
          createdAt: msg.createdAt,
          thinking: includeReasoning ? getExportThinking(extra) : null,
        });
      }
      const title = branchName ? `${chat.name} (${branchName})` : chat.name;
      if (format === "markdown") {
        return {
          content: renderTranscriptMarkdown({ title, entries }),
          extension: "md",
          contentType: "text/markdown; charset=utf-8",
          messageCount: entries.length,
          branchName,
        };
      }
      const avatars = new Map<string, string>();
      if (options.includeAvatars !== false) {
        const personaAvatar = await readSmallAvatarDataUri(persona?.avatarUrl);
        if (personaAvatar) avatars.set("user", personaAvatar);
        for (const key of new Set(entries.map((entry) => entry.speakerKey))) {
          if (!key.startsWith("character:")) continue;
          const characterId = key.slice("character:".length);
          const avatarPath = charAvatarPathMap.get(characterId === "primary" ? (charIds[0] ?? "") : characterId);
          const dataUri = await readSmallAvatarDataUri(avatarPath);
          if (dataUri) avatars.set(key, dataUri);
        }
      }
      return {
        content: renderTranscriptHtml({ title, entries, avatars, generatedAt: new Date().toISOString() }),
        extension: "html",
        contentType: "text/html; charset=utf-8",
        messageCount: entries.length,
        branchName,
      };
    }

    if (format === "text") {
      const header = `Chat: ${chat.name}\nDate: ${chat.createdAt}\n${"─".repeat(50)}\n`;
      const body = msgs
        .map((msg) => {
          const name = getDisplayName(msg);
          const ts = msg.createdAt ? new Date(msg.createdAt).toLocaleString() : "";
          const thinking = includeReasoning ? getExportThinking(parseExportMetadata(msg.extra)) : null;
          const parts = [`[${name}]${ts ? ` (${ts})` : ""}`, resolveExportMessageContent(msg)];
          if (thinking) parts.push(`[Thinking]\n${thinking}`);
          const note = includePrivateNotes ? readMessagePrivateNote(msg.extra) : null;
          if (note) parts.push(`[Private note]\n${note}`);
          return parts.join("\n");
        })
        .join("\n\n");

      return {
        content: header + body,
        extension: "txt",
        contentType: "text/plain; charset=utf-8",
        messageCount: msgs.length,
        branchName,
      };
    }

    const exportedMessages = msgs.map((message) => ({ ...message, content: resolveExportMessageContent(message) }));
    // A range is an excerpt: its header leaves out the chat's summaries, memory, locations and world, which
    // cover the rest of the story, and each message carries only its selected swipe.
    const advancedMemoryTransfer =
      chat.mode === "roleplay" && !range
        ? await createAdvancedMemoryService(app.db).exportTransferRecords(chat.id, exportedMessages)
        : [];
    // Memory Recall's chunks go as text, and the importing install makes their vectors. An excerpt leaves them out.
    const memoryRecallChunks = range
      ? []
      : (await listMemoryRecallChunks(chat.id)).map(
          ({ content, messageCount, sourceChatId, firstMessageAt, lastMessageAt, createdAt }) =>
            ({
              content,
              messageCount,
              firstMessageAt,
              lastMessageAt,
              createdAt,
              ...(sourceChatId ? { sourceChatId } : {}),
            }) satisfies ChatTranscriptMemoryChunk,
        );
    const lines: string[] = [
      JSON.stringify({
        user_name: persona?.name ?? "User",
        character_name: primaryCharName,
        create_date: chat.createdAt,
        chat_metadata: range
          ? { mode: chat.mode, branchName, marinara_metadata: { mode: chat.mode } }
          : {
              mode: chat.mode,
              ...jsonlMetadata,
              branchName,
              marinara_metadata: {
                ...jsonlMetadata,
                mode: chat.mode,
                spatialContextHistory,
                // The cast by id and name, so an import, here or on another install, links the same characters.
                ...(chat.mode === "roleplay"
                  ? { characters: charIds.map((id) => ({ id, name: charNameMap.get(id) ?? "" })) }
                  : {}),
                ...(advancedMemoryTransfer.length ? { advancedMemoryTransfer } : {}),
                ...(memoryRecallChunks.length ? { memoryRecallChunks } : {}),
                ...(worldSnapshot !== undefined ? { gameWorldSnapshot: worldSnapshot } : {}),
              },
            },
      }),
    ];

    const swipesByMessageId = range ? null : await storage.getSwipesByMessageId(exportedMessages.map((msg) => msg.id));
    for (const msg of exportedMessages) {
      const rawMessageExtra = parseExportMetadata(msg.extra);
      const normalizeInterruptionExtra = (extra: Record<string, unknown>) =>
        storage.prepareRoleplayInterruptionExtraForCopy(extra, (content, target) =>
          resolveExportMessageContent({ content, characterId: target.characterId }),
        );
      const messageExtra = await normalizeInterruptionExtra(
        exportNoteExtra(sanitizeJsonlMessageExtra(rawMessageExtra)),
      );
      const thinking = includeReasoning ? getExportThinking(rawMessageExtra) : null;
      const swipes = swipesByMessageId?.get(msg.id) ?? [];
      const activeContent = msg.content;
      const exportSwipes =
        swipes.length > 0
          ? await Promise.all(
              swipes.map(async (swipe: { index: number; content: string; extra?: unknown; createdAt?: string }) => ({
                index: swipe.index,
                content:
                  swipe.index === msg.activeSwipeIndex
                    ? activeContent
                    : resolveExportMessageContent({
                        content:
                          chat.mode === "game" && (msg.role === "assistant" || msg.role === "narrator")
                            ? applyMessageSegmentEdits(swipe.content, metadata, msg.id)
                            : swipe.content,
                        characterId: msg.characterId,
                      }),
                extra:
                  swipe.index === msg.activeSwipeIndex
                    ? messageExtra
                    : await normalizeInterruptionExtra(
                        exportNoteExtra(sanitizeJsonlMessageExtra(parseExportMetadata(swipe.extra))),
                      ),
                createdAt: swipe.createdAt,
              })),
            )
          : [
              {
                index: 0,
                content: activeContent,
                extra: messageExtra,
                createdAt: msg.createdAt,
              },
            ];
      lines.push(
        JSON.stringify({
          name: getDisplayName(msg),
          is_user: msg.role === "user",
          is_system: msg.role === "system",
          role: msg.role,
          character_id: msg.characterId,
          marinara_message_id: msg.id,
          mes: activeContent,
          ...(thinking
            ? {
                reasoning_content: thinking,
              }
            : {}),
          swipes: exportSwipes.map((swipe) => swipe.content),
          swipe_id: range ? 0 : msg.activeSwipeIndex,
          send_date: msg.createdAt,
          extra: {
            ...messageExtra,
            marinara_role: msg.role,
            marinara_character_id: msg.characterId,
            marinara_swipes: exportSwipes.map((swipe) => ({
              index: swipe.index,
              extra: swipe.extra,
              created_at: swipe.createdAt,
            })),
          },
        }),
      );
    }

    return {
      content: lines.join("\n"),
      extension: "jsonl",
      contentType: "application/jsonl",
      messageCount: msgs.length,
      branchName,
    };
  };

  const buildBulkExportFilename = (
    chat: ChatRow,
    index: number,
    total: number,
    branchName: string,
    extension: string,
  ) => {
    const padWidth = Math.max(2, String(total).length);
    const ordinal = String(index + 1).padStart(padWidth, "0");
    const name = safeExportNamePart(chat.name, "chat");
    const branch = branchName ? `__${safeExportNamePart(branchName, "branch")}` : "";
    const group = chat.groupId ? `__group-${String(chat.groupId).slice(0, 8)}` : "";
    return `${ordinal}__${name}${branch}${group}__${chat.id.slice(0, 8)}.${extension}`;
  };

  app.post<{
    Body: {
      chatIds?: string[];
      format?: string;
      scope?: "selected" | "all";
      includeReasoning?: boolean | string;
      includePrivateNotes?: boolean | string;
    };
  }>("/export/bulk", async (req, reply) => {
    const format = normalizeExportFormat(req.body?.format);
    const includeReasoning = normalizeExportBoolean(req.body?.includeReasoning);
    const includePrivateNotes = normalizeExportBoolean(req.body?.includePrivateNotes);
    const scope = req.body?.scope === "all" ? "all" : "selected";
    const uniqueIds = [...new Set((req.body?.chatIds ?? []).filter((id): id is string => typeof id === "string"))];

    let chatsToExport: ChatRow[];
    if (scope === "all") {
      chatsToExport = ((await storage.list()) as ChatRow[]).filter((chat) => !shouldHideProfessorMariChat(chat));
    } else {
      if (uniqueIds.length === 0) return reply.status(400).send({ error: "No chats selected for export" });
      const rows = await Promise.all(uniqueIds.map((id) => storage.getById(id)));
      chatsToExport = rows.filter((chat): chat is ChatRow => chat !== null && !shouldHideProfessorMariChat(chat));
    }

    if (chatsToExport.length === 0) return notFound(reply, "No chats found to export");

    // One transcript is read and compressed at a time while the ZIP is sent (#7115); the manifest goes last.
    const files = (async function* () {
      const manifest: Array<Record<string, unknown>> = [];
      for (let index = 0; index < chatsToExport.length; index++) {
        const chat = chatsToExport[index]!;
        const serialized = await serializeChatTranscript(chat, format, { includeReasoning, includePrivateNotes });
        const file = buildBulkExportFilename(
          chat,
          index,
          chatsToExport.length,
          serialized.branchName,
          serialized.extension,
        );
        manifest.push({
          file,
          id: chat.id,
          name: chat.name,
          mode: chat.mode,
          groupId: chat.groupId,
          folderId: chat.folderId,
          branchName: serialized.branchName || null,
          createdAt: chat.createdAt,
          updatedAt: chat.updatedAt,
          messageCount: serialized.messageCount,
        });
        yield {
          stem: file.slice(0, -(serialized.extension.length + 1)),
          extension: serialized.extension,
          content: singleChunk(serialized.content),
        };
      }
      yield {
        stem: "manifest",
        extension: "json",
        content: singleChunk(
          JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              format,
              includeReasoning,
              includePrivateNotes,
              scope,
              count: chatsToExport.length,
              chats: manifest,
            },
            null,
            2,
          ),
        ),
      };
    })();

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    return reply
      .header("Content-Type", "application/zip")
      .header("Content-Disposition", `attachment; filename="chat-transcripts-${format}-${stamp}.zip"`)
      .send(streamExportZip(files));
  });

  // Export chat — supports JSONL (default, SillyTavern-compatible), plain text, Markdown and a standalone HTML story.
  // `startMessageId` and `endMessageId` together export only that range of messages (#8547).
  app.get<{
    Params: { id: string };
    Querystring: {
      format?: string;
      includeReasoning?: string;
      includeAvatars?: string;
      includePrivateNotes?: string;
      startMessageId?: string;
      endMessageId?: string;
    };
  }>("/:id/export", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");

    const { startMessageId, endMessageId } = req.query;
    let range: { startMessageId: string; endMessageId: string } | undefined;
    if (startMessageId !== undefined || endMessageId !== undefined) {
      if (typeof startMessageId !== "string" || typeof endMessageId !== "string") {
        return reply.status(400).send({ error: "A range needs both startMessageId and endMessageId" });
      }
      const boundaries = await Promise.all([storage.getMessage(startMessageId), storage.getMessage(endMessageId)]);
      if (boundaries.some((message) => message?.chatId !== chat.id)) {
        return notFound(reply, "Range message not found in this chat");
      }
      range = { startMessageId, endMessageId };
    }

    const format = normalizeExportFormat(req.query.format);
    const includeReasoning = normalizeExportBoolean(req.query.includeReasoning);
    const includePrivateNotes = normalizeExportBoolean(req.query.includePrivateNotes);
    const serialized = await serializeChatTranscript(chat as ChatRow, format, {
      includeReasoning,
      includeAvatars: req.query.includeAvatars !== "false",
      includePrivateNotes,
      range,
    });
    const filename = `${chat.name}${range ? " excerpt" : ""}.${serialized.extension}`;

    return reply
      .header("Content-Type", serialized.contentType)
      .header("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`)
      .send(serialized.content);
  });

  // Branch (duplicate)

  // Create a branch (copy) of an existing chat
  app.post<{ Params: { id: string } }>("/:id/branch", async (req, reply) => {
    const sourceChat = await storage.getById(req.params.id);
    if (!sourceChat) return notFound(reply, "Chat not found");

    const sourceMeta =
      typeof sourceChat.metadata === "string" ? JSON.parse(sourceChat.metadata) : (sourceChat.metadata ?? {});
    const advancedMemoryTransfer =
      sourceChat.mode === "roleplay"
        ? await createAdvancedMemoryService(app.db).exportTransferRecords(sourceChat.id)
        : [];
    const isSceneChat =
      sourceMeta.sceneStatus === "active" || !!sourceMeta.sceneOriginChatId || !!sourceMeta.scenePackageOrigin;
    if (isSceneChat) {
      return reply.status(400).send({ error: "Scene chats cannot be branched" });
    }

    const { upToMessageId, branchName: requestedBranchName } = (req.body ?? {}) as {
      upToMessageId?: string;
      branchName?: unknown;
    };

    // Summary ownership, messages and swipes are read together under the queue the manual hides hold, so a hide
    // that lands in between can't be undone in the copy by a stale ownership snapshot.
    const { sourceSummaryEntries, msgs, swipesByMessageId } = await withChatMetadataPatchQueue(
      sourceChat.id,
      async () => {
        const fresh = (await storage.getById(sourceChat.id)) ?? sourceChat;
        const entries = normalizeChatSummaryEntries(await storage.getSummaryEntries(sourceChat.id, fresh.metadata), {
          legacySummary: typeof sourceMeta.summary === "string" ? sourceMeta.summary : null,
        });
        const messages = await storage.listMessages(req.params.id);
        const swipes = await storage.getSwipesByMessageId(messages.map((msg) => msg.id));
        return { sourceSummaryEntries: entries, msgs: messages, swipesByMessageId: swipes };
      },
    );
    if (upToMessageId && !msgs.some((msg) => msg.id === upToMessageId)) {
      return notFound(reply, "Cutoff message not found in source chat");
    }

    // Create group membership under the same source queue used by failed-copy cleanup.
    const branch = await withChatMetadataPatchQueue(sourceChat.id, async () => {
      const current = await storage.getById(sourceChat.id);
      if (!current) return null;
      const createdGroup = !current.groupId;
      const groupId = current.groupId || newId();
      if (createdGroup) await storage.update(sourceChat.id, { groupId });

      // Create a new chat as a branch. Keep the main thread/chat name stable and
      // store the per-branch display label in metadata instead.
      const newChat = await storage.create({
        name: sourceChat.name,
        mode: sourceChat.mode as "conversation" | "roleplay" | "game",
        characterIds: (() => {
          try {
            return JSON.parse(sourceChat.characterIds as string);
          } catch {
            return [];
          }
        })(),
        groupId,
        personaId: sourceChat.personaId,
        personaCharacterId: sourceChat.personaCharacterId ?? null,
        promptPresetId: sourceChat.promptPresetId,
        connectionId: sourceChat.connectionId,
      });
      return { groupId, createdGroup, newChat };
    });
    if (!branch?.newChat) return reply.status(500).send({ error: "Failed to create branch" });
    const { groupId, createdGroup, newChat } = branch;
    const cleanupIncompleteBranch = async () => {
      try {
        await storage.remove(newChat.id);
      } catch (cleanupErr) {
        logger.error(cleanupErr, "Failed to remove incomplete chat branch after copy failed");
      }
      if (createdGroup) {
        try {
          await withChatMetadataPatchQueue(sourceChat.id, async () => {
            const current = await storage.getById(sourceChat.id);
            const remainingGroupChats = await storage.listByGroup(groupId);
            if (current?.groupId === groupId && remainingGroupChats.every((chat) => chat.id === sourceChat.id)) {
              await storage.update(sourceChat.id, { groupId: null });
            }
          });
        } catch (restoreErr) {
          logger.error(restoreErr, "Failed to restore source chat grouping after branch copy failed");
        }
      }
    };
    // A branched game plays in the same world: its snapshot comes with it. A branch that
    // cannot take it is not left behind without its world.
    try {
      await createGameWorldSnapshotsStorage(app.db).copy(sourceChat.id, newChat.id);
    } catch (err) {
      await cleanupIncompleteBranch();
      throw err;
    }

    // Copy metadata (preset, lorebooks, agents, persona settings, etc.) from source chat
    // but keep branch labels separate from the stable thread name.
    let settingsToKeep = { ...sourceMeta };
    for (const key of ["summary", "summaryEntries", "lastAutomaticSummaryMessageId", "daySummaries", "weekSummaries"]) {
      delete settingsToKeep[key];
    }
    delete settingsToKeep.gameNarrationIndex;
    delete settingsToKeep.gameNarrationMessageId;
    const sourceCutoffIndex = upToMessageId ? msgs.findIndex((msg) => msg.id === upToMessageId) : msgs.length - 1;
    const sourceMessagesToCopy = msgs.slice(0, sourceCutoffIndex + 1);
    const copiedSourceMessageIds = new Set(sourceMessagesToCopy.map((msg) => msg.id));
    const firstOmittedMessage = msgs[sourceCutoffIndex + 1];
    // The branch starts from the chat variables at its cutoff (#8990): undo what the omitted
    // replies' shown swipes changed, newest first, as deleting them would.
    const omittedMessages = msgs.slice(sourceCutoffIndex + 1);
    const omittedVariableChanges = omittedMessages
      .map((msg) => {
        const shown = swipesByMessageId.get(msg.id)?.find((swipe) => swipe.index === msg.activeSwipeIndex);
        return parseExportMetadata(shown?.extra).macroVariableChanges;
      })
      .reverse();
    if (omittedVariableChanges.some(Boolean)) {
      settingsToKeep.macroVariables = undoChatVariableChanges(sourceMeta.macroVariables, omittedVariableChanges);
    }
    if (sourceChat.mode === "game" && firstOmittedMessage) {
      if (settingsToKeep.gameJournal) {
        settingsToKeep.gameJournal = trimJournalForBranch(
          settingsToKeep.gameJournal as Journal,
          copiedSourceMessageIds,
          firstOmittedMessage.createdAt as string,
        );
      }
      settingsToKeep.gameWidgetState = restoreBranchHudLists(sourceMeta, sourceMessagesToCopy);
    }
    const inheritedSourceEntries = chatSummaryEntriesWithin(
      sourceSummaryEntries,
      copiedSourceMessageIds,
      sourceMessagesToCopy.length,
    );
    const inheritedHiddenIds = new Set(
      inheritedSourceEntries.flatMap((entry) => entry.hiddenMessageIds ?? entry.messageIds ?? []),
    );
    // Like deleting an entry, a dropped entry shows only what it hid itself, so a covered
    // message hidden by hand stays hidden in the branch.
    const droppedHiddenIds = new Set(
      sourceSummaryEntries
        .filter((entry) => !inheritedSourceEntries.some((inherited) => inherited.id === entry.id))
        .flatMap((entry) => entry.hiddenMessageIds ?? []),
    );

    // Copy messages from source chat, preserving every swipe and the active index.
    // Preserve each message's original createdAt timestamp so ordering and
    // display times remain identical to the source chat.
    const sourceToBranchedMessageId = new Map<string, string>();
    const sourceToCopiedSwipeIndexes = new Map<string, Map<number, number>>();
    const copiedSourceMessages: typeof msgs = [];
    const copiedMessageInputs: Parameters<typeof storage.createMessagesBatch>[1] = [];

    for (const msg of sourceMessagesToCopy) {
      const swipes = swipesByMessageId.get(msg.id) ?? [];
      const messageExtra = await storage.prepareRoleplayInterruptionExtraForCopy(
        sanitizeBranchedMessageExtra(parseExportMetadata(msg.extra)),
      );
      const clearSummaryHidden = droppedHiddenIds.has(msg.id) && !inheritedHiddenIds.has(msg.id);
      if (clearSummaryHidden && messageExtra.hiddenFromAI === true) {
        delete messageExtra.hiddenFromAI;
      }
      const activeSwipeIndex =
        Number.isInteger(msg.activeSwipeIndex) && msg.activeSwipeIndex >= 0 ? msg.activeSwipeIndex : 0;
      const copiedSwipes =
        swipes.length > 0
          ? await Promise.all(
              swipes.map(
                async (swipe: { index: number; content: string; extra?: unknown; createdAt?: string | null }) => {
                  const swipeExtra = await storage.prepareRoleplayInterruptionExtraForCopy(
                    sanitizeBranchedMessageExtra(parseExportMetadata(swipe.extra)),
                  );
                  if (clearSummaryHidden && swipeExtra.hiddenFromAI === true) delete swipeExtra.hiddenFromAI;
                  const extra = swipe.index === activeSwipeIndex ? { ...swipeExtra, ...messageExtra } : swipeExtra;
                  return {
                    index: swipe.index,
                    content: swipe.index === activeSwipeIndex ? msg.content : swipe.content,
                    extra,
                    createdAt: swipe.createdAt ?? null,
                  };
                },
              ),
            )
          : [];
      // The selected message row is authoritative even if its older swipe history is incomplete.
      if (!copiedSwipes.some((swipe) => swipe.index === activeSwipeIndex))
        copiedSwipes.push({
          index: activeSwipeIndex,
          content: msg.content,
          extra: messageExtra,
          createdAt: msg.createdAt as string,
        });
      const activeSwipe = copiedSwipes.find((swipe) => swipe.index === activeSwipeIndex)!;
      const copiedActiveSwipeIndex = activeSwipe?.index ?? 0;

      copiedMessageInputs.push({
        role: msg.role as "user" | "assistant" | "system" | "narrator",
        characterId: msg.characterId,
        content: activeSwipe?.content ?? msg.content,
        extra: activeSwipe?.extra ?? messageExtra,
        activeSwipeIndex: copiedActiveSwipeIndex,
        swipes: copiedSwipes,
        createdAt: msg.createdAt as string,
      });
      copiedSourceMessages.push(msg);
    }

    // A branch ending before the interrupting response keeps the full preceding message.
    // Copy only; never restore or otherwise mutate the source chat while branching.
    for (const omittedMessage of omittedMessages) {
      const omittedActivity = (
        await storage.prepareRoleplayInterruptionExtraForCopy(parseExportMetadata(omittedMessage.extra))
      ).roleplayCommandActivity;
      if (Array.isArray(omittedActivity))
        for (const item of omittedActivity) {
          const receipt = readRoleplayInterruption(item?.interruption);
          if (!receipt || receipt.restored || item.deleted || item.error) continue;
          const copiedIndex = copiedSourceMessages.findIndex((message) => message.id === receipt.targetMessageId);
          const copied = copiedMessageInputs[copiedIndex];
          if (!copied) continue;
          const swipe = copied.swipes?.find((candidate) => candidate.index === receipt.targetSwipeIndex);
          if (swipe?.content === receipt.interruptedContent) {
            swipe.content = receipt.originalContent;
            if (copied.activeSwipeIndex === swipe.index && copied.content === receipt.interruptedContent)
              copied.content = receipt.originalContent;
          }
        }
    }
    // Swipe navigation and later additions use dense indexes. Keep source indexes for snapshots and receipts.
    copiedMessageInputs.forEach((copied, index) => {
      const swipeIndexes = new Map<number, number>();
      copied.swipes
        ?.sort((left, right) => left.index - right.index)
        .forEach((swipe, copiedIndex) => {
          swipeIndexes.set(swipe.index, copiedIndex);
          swipe.index = copiedIndex;
        });
      copied.activeSwipeIndex = swipeIndexes.get(copied.activeSwipeIndex ?? 0) ?? 0;
      sourceToCopiedSwipeIndexes.set(copiedSourceMessages[index]!.id, swipeIndexes);
    });
    try {
      await copyChatImageVersionsForBranch(
        app.db,
        sourceChat.id,
        newChat.id,
        copiedMessageInputs
          .flatMap((message) => [message.extra, ...(message.swipes ?? []).map((swipe) => swipe.extra)])
          .filter((extra): extra is Record<string, unknown> => !!extra && typeof extra === "object"),
      );
    } catch (error) {
      await cleanupIncompleteBranch();
      throw error;
    }
    const branchedMessageIds = await storage.createMessagesBatch(newChat.id, copiedMessageInputs);
    copiedSourceMessages.forEach((msg, index) => {
      const branchedId = branchedMessageIds[index];
      if (branchedId) sourceToBranchedMessageId.set(msg.id, branchedId);
    });
    await storage.remapRoleplayInterruptionTargets(newChat.id, sourceToBranchedMessageId, sourceToCopiedSwipeIndexes);
    const forkSourceMessage = copiedSourceMessages.at(-1);

    if (sourceChat.mode === "game" && settingsToKeep.gameJournal) {
      const journal = settingsToKeep.gameJournal as Journal;
      settingsToKeep.gameJournal = {
        ...journal,
        entries: journal.entries.map((entry) => ({
          ...entry,
          ...(entry.sourceMessageId && sourceToBranchedMessageId.has(entry.sourceMessageId)
            ? { sourceMessageId: sourceToBranchedMessageId.get(entry.sourceMessageId) }
            : {}),
        })),
      };
    }

    const inheritedEntries = inheritedSourceEntries.map((entry) => ({
      ...entry,
      messageIds: entry.messageIds!.map((id) => sourceToBranchedMessageId.get(id)!).filter(Boolean),
      ...(entry.hiddenMessageIds
        ? {
            hiddenMessageIds: entry.hiddenMessageIds.map((id) => sourceToBranchedMessageId.get(id)!).filter(Boolean),
          }
        : {}),
    }));
    const inheritedAutomaticEntry = inheritedEntries.some((entry) => entry.origin === "automated");
    const inheritedLastAutomaticSummaryMessageId =
      inheritedAutomaticEntry && typeof sourceMeta.lastAutomaticSummaryMessageId === "string"
        ? sourceToBranchedMessageId.get(sourceMeta.lastAutomaticSummaryMessageId)
        : undefined;
    const branchCharacterIds = resolveChatCharacterIds(newChat.characterIds);
    settingsToKeep = remapAdvancedMemoryMetadata(settingsToKeep, sourceToBranchedMessageId, branchCharacterIds, true);
    // A game's record of one turn's tellings (#6774) follows the copied turn and its swipe indexes.
    const inventoryTurn = readGameInventoryTurn(settingsToKeep.gameInventoryTurn);
    const branchedInventoryTurnId = inventoryTurn && sourceToBranchedMessageId.get(inventoryTurn.messageId);
    if (branchedInventoryTurnId) {
      const swipeIndexes = sourceToCopiedSwipeIndexes.get(inventoryTurn.messageId)!;
      settingsToKeep.gameInventoryTurn = {
        ...inventoryTurn,
        messageId: branchedInventoryTurnId,
        swipes: Object.fromEntries(
          Object.entries(inventoryTurn.swipes).flatMap(([index, stacks]) => {
            const copiedIndex = swipeIndexes.get(Number(index));
            return copiedIndex === undefined ? [] : [[String(copiedIndex), stacks]];
          }),
        ),
      };
    } else delete settingsToKeep.gameInventoryTurn;
    // #5406: `settingsToKeep` is the source metadata verbatim, which carries its
    // `metadataWriteOrdinals` mirror. Inherit the source's write-ordinal counter too, or the
    // branch's first allocation would come in BELOW the stamps it just copied and invert the
    // "which store is newer" comparison for the life of the branch. Raised before the metadata
    // write so no interleaved allocation can slip in under the floor. This snapshot can already
    // be stale by the time the engine rows are copied further down, so the copy loop raises the
    // floor a second time against what it actually copied.
    await storage.raiseWriteOrdinalFloor(newChat.id, sourceChat.writeOrdinalCounter);
    // One branch at a time per group reads the taken names and saves its own, so two branches
    // made at once cannot both keep the same name. A rename at the same moment is not covered:
    // names may repeat, and the number is a convenience. The key is not a chat id, so this never
    // waits on a chat's own metadata writes.
    await withChatMetadataPatchQueue(`branch-name:${groupId}`, async () => {
      let takenNames: string[] = [];
      try {
        takenNames = (await storage.listByGroup(groupId))
          .filter((chat) => chat.id !== newChat.id)
          .map((chat) => {
            const siblingName = parseChatMetadata(chat.metadata).branchName;
            return typeof siblingName === "string" && siblingName.trim() ? siblingName : chat.name;
          });
      } catch (err) {
        // The name is a label: a failed lookup must not fail the branch, it only skips the suffix.
        logger.warn(err, "Failed to read sibling branch names while branching chat");
      }
      await storage.updateMetadata(newChat.id, {
        ...settingsToKeep,
        branchName: resolveBranchName(requestedBranchName, takenNames),
        branchParentChatId: sourceChat.id,
        branchParentMessageId: forkSourceMessage?.id ?? null,
        branchMessageId: forkSourceMessage ? (sourceToBranchedMessageId.get(forkSourceMessage.id) ?? null) : null,
        summary: compileChatSummaryEntries(inheritedEntries),
        summaryEntries: inheritedEntries,
        ...(inheritedLastAutomaticSummaryMessageId
          ? { lastAutomaticSummaryMessageId: inheritedLastAutomaticSummaryMessageId }
          : {}),
      });
    });
    try {
      await createCharactersStorage(app.db).copyCardFieldAlternativePicks(sourceChat.id, newChat.id);
    } catch (err) {
      // The branch itself is whole; only its alternative picks fall back to the original fields.
      logger.error(err, "Failed to copy Card Field Alternative picks while branching chat");
    }
    // Fix updatedAt: createMessage sets the chat's updatedAt to each message's
    // (preserved) timestamp, so after the loop the branched chat's updatedAt is
    // the last source message's original time. Reset it to now so the branch
    // appears at the top of the chat list as a freshly created chat.
    // Also inherit the source chat's folder so the branch stays inside the
    // same categorization tree (the new branch becomes the most-recently-
    // updated row in its group, so the sidebar reads its folderId).
    await storage.update(newChat.id, { folderId: sourceChat.folderId ?? null });

    // Copy tracker snapshots from the source chat for every copied message.
    // Each snapshot is keyed by (chatId, messageId, swipeIndex), so we must re-associate
    // them to the new branch's message IDs. Copying all snapshots (not just the latest)
    // ensures that branching a branch at an earlier point finds the correct tracker state
    // for that specific message, not just the latest snapshot in the source chat.
    try {
      if (sourceChat.mode === "roleplay") {
        const copiedMemoryRecordIds = await copyAdvancedMemoryRecords({
          db: app.db,
          chatId: newChat.id,
          records: advancedMemoryTransfer,
          // A prefix branch may have recovered an interrupted source. Its older derived
          // memories must fail the existing digest check instead of being revalidated.
          sourceMessages: msgs.map((message, index) => ({
            ...message,
            content: copiedMessageInputs[index]?.content ?? message.content,
          })),
          messageIds: sourceToBranchedMessageId,
          characterIds: branchCharacterIds,
          metadata: { ...settingsToKeep, summaryEntries: inheritedEntries },
          reopenSceneAtMessageId: firstOmittedMessage ? forkSourceMessage?.id : undefined,
        });
        await createAdvancedMemoryService(app.db).restoreBranchState(
          newChat.id,
          sourceChat.id,
          sourceToBranchedMessageId,
          copiedMemoryRecordIds,
        );
      }
      const spatialStore = createSpatialContextStorage();
      const spatialBootstrap = await spatialStore.getBootstrap(req.params.id);
      if (spatialBootstrap) {
        await spatialStore.replaceBootstrap({
          chatId: newChat.id,
          currentLocationId: spatialBootstrap.currentLocationId,
          definitionRevision: spatialBootstrap.definitionRevision,
          source: "branch_copy",
          transitionCommandId: null,
          transitionPayloadHash: null,
        });
      }

      const { createGameStateStorage } = await import("../services/storage/game-state.storage.js");
      const gameStateStore = createGameStateStorage(app.db);
      const gameEngineStore =
        sourceChat.mode === "game" || sourceChat.mode === "conversation"
          ? (await import("../services/storage/game-engine-state.storage.js")).createGameEngineStateStorage(app.db)
          : null;

      // Helpers to create snapshots re-keyed for the new branch.
      const copySnapshot = async (
        snapshot: NonNullable<Awaited<ReturnType<typeof gameStateStore.getByChatAndMessage>>>,
        targetMessageId: string,
        targetSwipeIndex: number,
      ) => {
        try {
          const overrides = parseSnapshotJson<Record<string, string> | null>(snapshot.manualOverrides, null);
          const ownerSpatialProjection = await resolveOwnerSpatialProjection(
            newChat.id,
            {
              exactAnchor: { messageId: targetMessageId, swipeIndex: targetSwipeIndex },
            },
            sourceMeta,
          );
          if (overrides && ownerSpatialProjection?.ownerMode === "game") {
            delete overrides.location;
          }
          await gameStateStore.create(
            {
              chatId: newChat.id,
              messageId: targetMessageId,
              swipeIndex: targetSwipeIndex,
              date: (snapshot.date as string) ?? null,
              time: (snapshot.time as string) ?? null,
              location:
                ownerSpatialProjection?.ownerMode === "game"
                  ? formatOwnerSpatialBreadcrumb(ownerSpatialProjection)
                  : ((snapshot.location as string) ?? null),
              weather: (snapshot.weather as string) ?? null,
              temperature: (snapshot.temperature as string) ?? null,
              worldCustomFields: normalizeWorldCustomFields(parseSnapshotJson(snapshot.worldCustomFields, [])),
              presentCharacters: parseSnapshotJson(snapshot.presentCharacters, []),
              recentEvents: parseSnapshotJson(snapshot.recentEvents, []),
              playerStats: parseSnapshotJson(snapshot.playerStats, null),
              personaStats: parseSnapshotJson(snapshot.personaStats, null),
              personaPools: parseSnapshotJson(snapshot.personaPools, null),
              fieldLocks: parseTrackerFieldLocks(snapshot.fieldLocks),
              hiddenTrackerFields: parseTrackerHiddenFields(snapshot.hiddenTrackerFields),
              // A branch is a new chat, so there is no row to inherit from: without this a branched
              // game would start with every pool full again.
              rulesetLive: parseStoredRulesetLive(snapshot.rulesetLive),
              rulesetClocks: parseStoredRulesetClocks(snapshot.rulesetClocks),
              committed: (snapshot.committed as any) === 1,
            } as any,
            overrides,
          );
        } catch (err) {
          logger.error(err, "Failed to copy tracker snapshot while branching chat");
          throw err;
        }
      };
      // #5406: highest ordinal this branch actually copied onto its own engine rows. The
      // pre-metadata floor above was read from a counter snapshot taken before any of the copy
      // work, so a source-chat experience save landing mid-branch produces a copied row whose
      // ordinal is ABOVE that floor — and the branch's first allocation would then duplicate it.
      // Tracked live here and applied once after the copy loop.
      let maxCopiedWriteOrdinal = 0;
      const copyEngineSnapshot = async (
        snapshot: NonNullable<Awaited<ReturnType<NonNullable<typeof gameEngineStore>["getByChatAndMessage"]>>>,
        targetMessageId: string,
        targetSwipeIndex: number,
      ) => {
        if (!gameEngineStore) return;
        if (typeof snapshot.writeOrdinal === "number" && snapshot.writeOrdinal > maxCopiedWriteOrdinal) {
          maxCopiedWriteOrdinal = snapshot.writeOrdinal;
        }
        await gameEngineStore.create({
          chatId: newChat.id,
          messageId: targetMessageId,
          swipeIndex: targetSwipeIndex,
          gameType: snapshot.gameType,
          schemaVersion: snapshot.schemaVersion,
          state: snapshot.state,
          committed: (snapshot.committed as any) === 1,
          // #5406: keep the source ordinal verbatim. The branch inherits the source's whole
          // metadata blob (mirror included) AND, via the raiseWriteOrdinalFloor calls, a counter
          // above everything it copied — so this is the same counter space, and the copied rows
          // and the copied mirror stay in exactly the order they had in the source. Re-allocating
          // here instead would reorder the copies against a mirror that was NOT re-stamped.
          writeOrdinal: snapshot.writeOrdinal,
        });
      };

      if (sourceToBranchedMessageId.size > 0) {
        for (const srcMsg of copiedSourceMessages) {
          const branchedMsgId = sourceToBranchedMessageId.get(srcMsg.id);
          if (!branchedMsgId) continue;
          const swipeIndexes =
            sourceToCopiedSwipeIndexes.get(srcMsg.id) ?? new Map([[srcMsg.activeSwipeIndex ?? 0, 0]]);
          for (const [sourceSwipeIndex, swipeIndex] of swipeIndexes) {
            const spatialSnapshot = await spatialStore.getByAnchor(req.params.id, srcMsg.id, sourceSwipeIndex);
            if (spatialSnapshot) {
              await spatialStore.create({
                chatId: newChat.id,
                messageId: branchedMsgId,
                swipeIndex,
                currentLocationId: spatialSnapshot.currentLocationId,
                definitionRevision: spatialSnapshot.definitionRevision,
                source: "branch_copy",
                transitionCommandId: null,
                transitionPayloadHash: null,
              });
            }
            const snapshot = await gameStateStore.getByChatAndMessage(req.params.id, srcMsg.id, sourceSwipeIndex);
            if (snapshot) {
              await copySnapshot(snapshot, branchedMsgId, swipeIndex);
            }
            if (gameEngineStore) {
              // One anchor can hold a row per gameType writer (a turn-game AND an
              // Experience, #5102) — branching must copy every one, not limit(1).
              const engineSnapshots = await gameEngineStore.listByChatAndMessage(
                req.params.id,
                srcMsg.id,
                sourceSwipeIndex,
              );
              // Reads are newest-first; replay oldest-first so the source-effective row wins dedupe.
              for (const engineSnapshot of engineSnapshots.reverse()) {
                await copyEngineSnapshot(engineSnapshot, branchedMsgId, swipeIndex);
              }
            }
          }
        }
      }

      // Also copy the bootstrap snapshot (messageId: "") if one exists.
      // This is created when state is set manually before any generation and
      // must be handled even when the source chat contains no messages.
      const bootstrap = await gameStateStore.getByChatAndMessage(req.params.id, "", 0);
      if (bootstrap) {
        await copySnapshot(bootstrap, "", 0);
      }
      if (gameEngineStore) {
        const engineBootstraps = await gameEngineStore.listByChatAndMessage(req.params.id, "", 0);
        // Preserve the same effective row when a legacy anchor contains history.
        for (const engineBootstrap of engineBootstraps.reverse()) {
          await copyEngineSnapshot(engineBootstrap, "", 0);
        }
      }
      // #5406: re-floor against what was really copied, now that every row is in. Without this
      // the branch's first allocation can collide with a row copied after the earlier snapshot
      // was taken, handing the same ordinal to two rows in one counter space.
      await storage.raiseWriteOrdinalFloor(newChat.id, maxCopiedWriteOrdinal);
    } catch (err) {
      await cleanupIncompleteBranch();
      throw err;
    }

    await notifyLongTermMemoryChatBranched({ chatId: newChat.id, parentChatId: sourceChat.id });

    // Return the fully-updated chat (including copied metadata)
    const branchedChat = await storage.getById(newChat.id);
    return branchedChat ? normalizeChatForResponse(branchedChat) : branchedChat;
  });

  type SummaryRouteChat = NonNullable<Awaited<ReturnType<typeof storage.getById>>>;
  type SummaryRouteMessages = Awaited<ReturnType<typeof storage.listMessages>>;

  /** The model a chat's summaries use, as Generate resolves it, or why there is none. */
  const resolveRouteSummaryConnection = async (chat: SummaryRouteChat, chatMeta: Record<string, unknown>) => {
    const resolved = await resolveChatSummaryConnection({
      chatConnectionId: chat.connectionId,
      chatMetadata: chatMeta,
      connections: createConnectionsStorage(app.db),
      resolveBaseUrl,
    });
    if (!resolved.ok) {
      if (resolved.warnings.length > 0) {
        logger.warn(
          { chatId: chat.id, warnings: resolved.warnings },
          "[chat-summary] Could not resolve summary connection",
        );
      }
      return { error: resolved.error };
    }
    if (resolved.warnings.length > 0) {
      logger.warn(
        {
          chatId: chat.id,
          connectionId: resolved.connectionId,
          source: resolved.source,
          warnings: resolved.warnings,
        },
        "[chat-summary] Resolved summary connection after fallback",
      );
    }
    return {
      provider: resolved.provider,
      model: resolved.model,
      temperatureOptions: resolveChatSummaryTemperatureOptions(resolved),
    };
  };
  type RouteSummaryConnection = Exclude<Awaited<ReturnType<typeof resolveRouteSummaryConnection>>, { error: string }>;

  /**
   * Summarize some of a chat's messages the way Generate does: the chat's summary prompt and context sources, the
   * earlier summaries, the private-notes instruction when it is on, then the model's reply parsed. Re-summarize uses it
   * too (#10996), leaving out the entry it rewrites. Null when the request was stopped.
   */
  const summarizeRoleplayMessages = async (args: {
    chat: SummaryRouteChat;
    chatMeta: Record<string, unknown>;
    allMessages: SummaryRouteMessages;
    selectedMessages: SummaryRouteMessages;
    rangeStartIndex?: number;
    rangeEndIndex?: number;
    promptTemplateId: string | null;
    connection: RouteSummaryConnection;
    debugMode: boolean;
    debugLabel: string;
    signal: AbortSignal;
    /** Left out of the earlier summaries the model reads: the entry being written again. */
    excludeEntryId?: string;
  }) => {
    const { chat, chatMeta, allMessages, selectedMessages, connection, signal } = args;
    const { provider, model } = connection;
    const globalSummaryPromptSettings = await appSettings.get(CHAT_SUMMARY_PROMPT_SETTINGS_KEY);
    const rawSummaryPrompt = resolveChatSummaryPrompt({
      requestedTemplateId: args.promptTemplateId,
      chatMetadata: chatMeta,
      globalSettingsValue: globalSummaryPromptSettings,
    });
    // Off, or the Long-term memory prompt: no instruction, so no earlier notes either.
    const privateNotesOn = privateNotesAsked(
      rawSummaryPrompt,
      resolveEffectiveChatSummaryPrivateNotes(chatMeta, globalSummaryPromptSettings),
    );
    const rawPrivateNotesPrompt = privateNotesOn
      ? resolveChatSummaryPrivateNotesPrompt(globalSummaryPromptSettings)
      : "";
    const summaryContext = await buildRoleplaySummaryPromptContext({
      db: app.db,
      chat,
      chatMeta,
      allMessages,
      selectedMessages,
      rangeEndIndex: args.rangeEndIndex,
      // Lorebook macros load only for these texts, so the private-notes prompt is among them when it is sent.
      macroSources: rawPrivateNotesPrompt ? [rawSummaryPrompt, rawPrivateNotesPrompt] : [rawSummaryPrompt],
      model,
      contextSources: resolveEffectiveChatSummaryContextSources(chatMeta, globalSummaryPromptSettings),
    });
    const chatLog = formatRoleplaySummaryChatLog(
      summaryContext.resolveHistoryMessages(selectedMessages),
      chat.mode,
      summaryContext.chatLogOptions,
    );
    const characterNames = summaryContext.chatLogOptions.characterNames ?? new Map<string, string>();
    const summaryPrompt = withPrivateNotesInstruction(
      resolveSummaryPromptWithMacros(rawSummaryPrompt, summaryContext.macroContext),
      rawSummaryPrompt,
      privateNotesOn,
      resolveSummaryPromptWithMacros(rawPrivateNotesPrompt, summaryContext.macroContext),
    );

    const existingEntries = normalizeChatSummaryEntries(chatMeta.summaryEntries, {
      legacySummary: typeof chatMeta.summary === "string" ? chatMeta.summary : null,
    });
    const previousSummaryCount = resolveEffectiveChatSummaryPreviousCount(chatMeta, globalSummaryPromptSettings);
    // Earlier notes go to the summary model only with the setting on, next to the instruction keeping them apart;
    // with it off, entries of notes alone are left out before the count picks the latest.
    const previousEntries = selectPreviousSummaryEntries({
      entries: existingEntries.filter(
        (entry) => entry.id !== args.excludeEntryId && (privateNotesOn || entry.content.trim()),
      ),
      count: previousSummaryCount,
      targetRangeStartIndex: args.rangeStartIndex,
      messageOrder: summaryContext.messageNumbers,
    });
    const previousSummaryText = previousEntries
      .map((entry) =>
        formatSummaryEntryForPrompt(entry, summaryContext.messageNumbers, privateNotesOn ? characterNames : undefined),
      )
      .join("\n\n");

    const messages: Array<{ role: "system" | "user"; content: string }> = [
      { role: "system", content: summaryPrompt },
      {
        role: "user",
        content: formatRoleplaySummaryRequestContent({
          contextBlock: summaryContext.contextBlock,
          previousSummaryText,
          previousSummaryCount: previousEntries.length,
          chatLog,
        }),
      },
    ];
    logDebugOverride(
      args.debugMode,
      `[debug/chat-summary/${args.debugLabel}] Final prompt messages:\n%s`,
      debugJson(messages),
    );

    throwIfChatSummaryAborted(signal);
    let result;
    try {
      result = await provider.chatComplete(messages, {
        model,
        ...connection.temperatureOptions,
        maxTokens: clampRoleplaySummaryMaxTokens(chatMeta.summaryMaxTokens),
        debugMode: args.debugMode,
        signal,
      });
    } catch (error) {
      if (signal.aborted) return null;
      throw error;
    }
    throwIfChatSummaryAborted(signal);

    if (!result.content) return { error: "No response from AI" };
    const parsedSummary = parseChatSummaryResult(result.content);
    const summaryText = parsedSummary.summary;
    const privateNotes = privateNotesOn ? mapPrivateNotesToCharacters(parsedSummary.privateNotes, characterNames) : [];
    if (!summaryText && privateNotes.length === 0) return { error: "No summary returned by AI" };
    return { parsedSummary, summaryText, privateNotes, privateNotesOn };
  };

  // Generate Summary
  // Calls the LLM to produce a rolling summary from the chat history,
  // saves it into chatMetadata.summary, and returns it.
  // Model resolution: default-for-agents → chat connection.
  app.post<{ Params: { id: string } }>("/:id/generate-summary", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const signal = createChatSummaryAbortTracker(reply);

    const chatMeta = await metaWithSummaryEntries(chat);

    // Accept context size from request body, fall back to chat meta, then default 50.
    // Manual UI generation may also pass inclusive message ID anchors.
    const body = (req.body ?? {}) as Record<string, unknown>;
    const contextSize = Math.max(
      5,
      Math.min(500, Number(body.contextSize) || (chatMeta.summaryContextSize as number) || 50),
    );
    const requestedRangeStartMessageId = typeof body.rangeStartMessageId === "string" ? body.rangeStartMessageId : null;
    const requestedRangeEndMessageId = typeof body.rangeEndMessageId === "string" ? body.rangeEndMessageId : null;
    const requestedRangeStartIndex =
      typeof body.rangeStartIndex === "number" && Number.isInteger(body.rangeStartIndex) ? body.rangeStartIndex : null;
    const requestedRangeEndIndex =
      typeof body.rangeEndIndex === "number" && Number.isInteger(body.rangeEndIndex) ? body.rangeEndIndex : null;
    const hasRangeByMessageId = !!requestedRangeStartMessageId && !!requestedRangeEndMessageId;
    const hasRangeByIndex = requestedRangeStartIndex !== null && requestedRangeEndIndex !== null;
    const hasRange = hasRangeByMessageId || hasRangeByIndex;
    const requestedSummaryEntryIds = Array.isArray(body.summaryEntryIds)
      ? Array.from(
          new Set(
            body.summaryEntryIds
              .filter((id): id is string => typeof id === "string")
              .map((id) => id.trim())
              .filter(Boolean),
          ),
        )
      : [];
    if (requestedSummaryEntryIds.length === 1) {
      return reply.status(400).send({ error: "Select at least two summary entries to combine" });
    }
    if (requestedSummaryEntryIds.length > 100) {
      return reply.status(400).send({ error: "No more than 100 summary entries can be combined at once" });
    }
    const summaryMaxTokens = clampRoleplaySummaryMaxTokens(chatMeta.summaryMaxTokens);

    const summaryConnection = await resolveRouteSummaryConnection(chat, chatMeta);
    if ("error" in summaryConnection) return reply.status(400).send({ error: summaryConnection.error });
    const { provider, model, temperatureOptions: summaryTemperatureOptions } = summaryConnection;

    const requestDebugMode = body.debugMode === true || isDebugAgentsEnabled();

    if (requestedSummaryEntryIds.length >= 2) {
      const currentEntries = normalizeChatSummaryEntries(chatMeta.summaryEntries, {
        legacySummary: typeof chatMeta.summary === "string" ? chatMeta.summary : null,
      });
      const requestedIds = new Set(requestedSummaryEntryIds);
      const selectedEntries = currentEntries.filter((entry) => requestedIds.has(entry.id));
      if (selectedEntries.length !== requestedIds.size) {
        return reply.status(400).send({ error: "One or more selected summary entries no longer exist" });
      }
      // The combined entry carries every note over; refuse before anything changes rather than drop notes at the cap.
      if (
        selectedEntries.reduce((count, entry) => count + (entry.privateNotes?.length ?? 0), 0) >
        CHAT_SUMMARY_PRIVATE_NOTES_MAX
      ) {
        return reply.status(400).send({
          error: `These summaries hold more than ${CHAT_SUMMARY_PRIVATE_NOTES_MAX} private notes together. Delete some before combining.`,
        });
      }
      const effectiveSummaryMaxTokens = Math.min(summaryMaxTokens, provider.maxTokensOverrideValue ?? summaryMaxTokens);
      const requestedPromptTemplateId =
        typeof body.promptTemplateId === "string" && body.promptTemplateId.trim()
          ? body.promptTemplateId.trim()
          : typeof chatMeta.activeSummaryPromptTemplateId === "string" && chatMeta.activeSummaryPromptTemplateId.trim()
            ? chatMeta.activeSummaryPromptTemplateId.trim()
            : null;
      const [globalSummaryPromptSettings, allMessages] = await Promise.all([
        appSettings.get(CHAT_SUMMARY_PROMPT_SETTINGS_KEY),
        storage.listMessages(req.params.id),
      ]);
      const rawSummaryPrompt = resolveChatSummaryPrompt({
        requestedTemplateId: requestedPromptTemplateId,
        chatMetadata: chatMeta,
        globalSettingsValue: globalSummaryPromptSettings,
      });
      const rawCombinePrompt = resolveChatSummaryCombinePrompt(globalSummaryPromptSettings);
      const messageOrder = new Map<string, number>();
      for (let index = 0; index < allMessages.length; index += 1) {
        messageOrder.set(allMessages[index]!.id, index + 1);
      }
      const selectedRangeEnds: number[] = [];
      for (const entry of selectedEntries) {
        let resolvedFromIds = false;
        if (entry.messageIds?.length) {
          for (const id of entry.messageIds) {
            const pos = messageOrder.get(id);
            if (pos !== undefined) {
              selectedRangeEnds.push(pos);
              resolvedFromIds = true;
            }
          }
        }
        if (!resolvedFromIds) {
          if (entry.rangeEndIndex !== undefined) {
            selectedRangeEnds.push(entry.rangeEndIndex);
          } else if (entry.rangeStartIndex !== undefined) {
            selectedRangeEnds.push(entry.rangeStartIndex);
          }
        }
      }
      const selectedRangeEndIndex = selectedRangeEnds.length > 0 ? Math.max(...selectedRangeEnds) : undefined;
      const summaryContext = await buildRoleplaySummaryPromptContext({
        db: app.db,
        chat,
        chatMeta,
        allMessages,
        rangeEndIndex: selectedRangeEndIndex,
        macroSources: [rawSummaryPrompt, rawCombinePrompt],
        model,
      });
      const summaryPrompt = resolveSummaryPromptWithMacros(rawSummaryPrompt, summaryContext.macroContext);
      const combinePrompt = resolveSummaryPromptWithMacros(rawCombinePrompt, summaryContext.macroContext);
      const sourceText = selectedEntries
        .map(
          (entry, index) =>
            `Summary ${index + 1} (${formatSummaryEntryForPrompt(entry, summaryContext.messageNumbers).replace(":\n", "):\n")}`,
        )
        .join("\n\n");
      const combinedSummaryInputBudget = Math.max(
        0,
        (provider.maxContextValue ?? SUMMARY_COMBINE_DEFAULT_CONTEXT_TOKENS) -
          effectiveSummaryMaxTokens -
          estimateChatSummaryTokens(summaryPrompt) -
          estimateChatSummaryTokens(combinePrompt) -
          SUMMARY_COMBINE_MESSAGE_OVERHEAD_TOKENS,
      );
      if (estimateChatSummaryTokens(sourceText) > combinedSummaryInputBudget) {
        return reply.status(400).send({ error: "Selected summaries are too large to combine at once" });
      }
      const surrounding = selectCombineSurroundingEntries({
        entries: currentEntries,
        selectedIds: requestedIds,
        messageOrder: summaryContext.messageNumbers,
      });
      const beforeBlock = surrounding.before
        ? `Preceding summary (context only — do not include in the combined output):\n${formatSummaryEntryForPrompt(surrounding.before, summaryContext.messageNumbers)}`
        : "";
      const afterBlock = surrounding.after
        ? `Following summary (context only — do not include in the combined output):\n${formatSummaryEntryForPrompt(surrounding.after, summaryContext.messageNumbers)}`
        : "";
      const formatCombineBody = (before: string, after: string) =>
        [before, `Summaries to combine:\n${sourceText}`, after].filter(Boolean).join("\n\n");
      let combineBody = sourceText;
      for (const [before, after] of [
        [beforeBlock, afterBlock],
        [beforeBlock, ""],
        ["", afterBlock],
      ] as const) {
        if (!before && !after) continue;
        const candidate = formatCombineBody(before, after);
        if (estimateChatSummaryTokens(candidate) <= combinedSummaryInputBudget) {
          combineBody = candidate;
          break;
        }
      }
      const combineMessages: Array<{ role: "system" | "user"; content: string }> = [
        { role: "system", content: summaryPrompt },
        {
          role: "user",
          content: `${combinePrompt}\n\n${combineBody}`,
        },
      ];
      logDebugOverride(
        requestDebugMode,
        "[debug/chat-summary/combine] Final prompt messages:\n%s",
        debugJson(combineMessages),
      );
      throwIfChatSummaryAborted(signal);
      let result;
      try {
        result = await provider.chatComplete(combineMessages, {
          model,
          ...summaryTemperatureOptions,
          maxTokens: effectiveSummaryMaxTokens,
          debugMode: requestDebugMode,
          signal,
        });
      } catch (error) {
        if (signal.aborted) return reply;
        throw error;
      }
      throwIfChatSummaryAborted(signal);
      if (!result.content) {
        return reply.status(500).send({ error: "No response from AI" });
      }
      // Combine shortens the shared text only; any `private` it returns is ignored, the notes are carried over.
      const parsedSummary = parseChatSummaryResult(result.content);
      const summaryText = parsedSummary.summary;
      // An empty reply may only stand in for selected summaries that had no shared text either (notes alone).
      if (!summaryText && selectedEntries.some((entry) => entry.content.trim())) {
        return reply.status(500).send({ error: "No summary returned by AI" });
      }

      let combinedEntry: ChatSummaryEntry | null = null;
      let combinedEntries: ChatSummaryEntry[] = [];
      let combinedSummary: string | null = null;
      throwIfChatSummaryAborted(signal);
      const updatedChat = await storage.patchMetadata(
        req.params.id,
        (freshMeta) => {
          throwIfChatSummaryAborted(signal);
          const entries = normalizeChatSummaryEntries(freshMeta.summaryEntries, {
            legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
          });
          const selected = entries.filter((entry) => requestedIds.has(entry.id));
          // The model shortened the shared text it was sent. Text edited since, say a fact moved into a private note,
          // would come back as shared, so a changed entry stops the combine.
          // An entry edited or switched off while the model ran stops the combine: its notes would otherwise move
          // into an enabled successor.
          const sent = new Map(selectedEntries.map((entry) => [entry.id, entry]));
          if (
            selected.length !== requestedIds.size ||
            selected.some(
              (entry) => entry.content !== sent.get(entry.id)?.content || entry.enabled !== sent.get(entry.id)?.enabled,
            )
          ) {
            throw new Error("One or more selected summary entries changed while they were being combined");
          }
          // Checked again on the entries this replaces: notes added while the model ran could pass the cap.
          if (
            selected.reduce((count, entry) => count + (entry.privateNotes?.length ?? 0), 0) >
            CHAT_SUMMARY_PRIVATE_NOTES_MAX
          ) {
            throw new Error(`These summaries hold more than ${CHAT_SUMMARY_PRIVATE_NOTES_MAX} private notes together`);
          }

          const messageIds = Array.from(new Set(selected.flatMap((entry) => entry.messageIds ?? [])));
          const hiddenMessageIds = Array.from(new Set(selected.flatMap((entry) => entry.hiddenMessageIds ?? [])));
          const starts = selected.flatMap((entry) => entry.rangeStartIndex ?? []);
          const ends = selected.flatMap((entry) => entry.rangeEndIndex ?? []);
          const now = new Date().toISOString();
          const timeframe = combinedTimeframe(parsedSummary.timeframe, selected);
          // Each note keeps a label of the summary it was written for, so it still reads on its own.
          const privateNotes = carryPrivateNotes(selected, (entry) =>
            formatSummaryEntryHeader(entry, summaryContext.messageNumbers),
          );
          // The combined entry is as current as what it was made from: a summary that was already out of date
          // keeps the combined one marked (#10996). Messages as they were when the combine started.
          const textById = summarySourceTexts(allMessages);
          const sourceFingerprint = selected.some((entry) => isSummaryEntryStale(entry, textById))
            ? STALE_SUMMARY_SOURCE_FINGERPRINT
            : messageIds.length > 0
              ? summarySourceFingerprint(messageIds, textById)
              : undefined;
          combinedEntry = createChatSummaryEntry(
            {
              kind: "rolling",
              origin: "manual",
              title: parsedSummary.title || "Combined summary",
              ...(timeframe ? { timeframe } : {}),
              content: summaryText,
              ...(privateNotes.length > 0 ? { privateNotes } : {}),
              enabled: selected.some((entry) => entry.enabled),
              sourceMode: starts.length > 0 || ends.length > 0 ? "range" : "last",
              messageCount:
                messageIds.length > 0
                  ? messageIds.length
                  : selected.reduce((total, entry) => total + (entry.messageCount ?? 0), 0) || undefined,
              rangeStartIndex: starts.length > 0 ? Math.min(...starts) : undefined,
              rangeEndIndex: ends.length > 0 ? Math.max(...ends) : undefined,
              messageIds,
              hiddenMessageIds,
              sourceFingerprint,
              ...(selected.some((entry) => entry.editedByHand) ? { editedByHand: true } : {}),
              promptTemplateId: requestedPromptTemplateId,
              createdAt: selected[0]?.createdAt ?? now,
              updatedAt: now,
            },
            { createId: newId, now },
          );
          combinedEntries = combineChatSummaryEntryHistory(entries, requestedIds, combinedEntry, now);
          combinedSummary = compileChatSummaryEntries(combinedEntries);
          return {
            summary: combinedSummary,
            summaryEntries: combinedEntries,
          };
        },
        { withSummaryEntries: true },
      );
      const persistedCombinedEntry = combinedEntry as ChatSummaryEntry | null;
      if (!updatedChat || !persistedCombinedEntry) {
        return notFound(reply, "Chat not found");
      }
      return {
        summary: combinedSummary,
        entry: persistedCombinedEntry,
        entries: combinedEntries,
        messageIds: persistedCombinedEntry.messageIds ?? [],
        hideMessageIds: [],
      };
    }

    // Build conversation context (use contextSize from popover, or a custom range).
    // Hidden-from-AI messages are excluded from summary generation even when
    // they fall inside the selected range.
    const allMessages = await storage.listMessages(req.params.id);
    const rangeSelection = hasRange
      ? selectSummaryRangeMessages(
          allMessages,
          hasRangeByIndex
            ? requestedRangeStartIndex! - 1
            : allMessages.findIndex((message) => message.id === requestedRangeStartMessageId),
          hasRangeByIndex
            ? requestedRangeEndIndex! - 1
            : allMessages.findIndex((message) => message.id === requestedRangeEndMessageId),
        )
      : null;
    if (rangeSelection && "error" in rangeSelection) {
      return reply.status(400).send({ error: rangeSelection.error });
    }
    let selectedRangeStartIndex = rangeSelection?.rangeStartIndex;
    let selectedRangeEndIndex = rangeSelection?.rangeEndIndex;
    const selectedMessages =
      rangeSelection?.messages ??
      selectRollingSummaryMessages({
        messages: allMessages,
        contextSize,
        summaryEntries: chatMeta.summaryEntries as ChatSummaryEntry[] | undefined,
      });
    if (selectedMessages.length === 0) {
      return reply.status(400).send({ error: "No non-hidden messages available for the requested summary range" });
    }
    if (selectedRangeStartIndex === undefined || selectedRangeEndIndex === undefined) {
      const selectedRange = computeSummaryMessageRange(allMessages, selectedMessages);
      if (selectedRange) {
        selectedRangeStartIndex = selectedRange.startIndex;
        selectedRangeEndIndex = selectedRange.endIndex;
      }
    }
    const requestedPromptTemplateId =
      typeof body.promptTemplateId === "string" && body.promptTemplateId.trim()
        ? body.promptTemplateId.trim()
        : typeof chatMeta.activeSummaryPromptTemplateId === "string" && chatMeta.activeSummaryPromptTemplateId.trim()
          ? chatMeta.activeSummaryPromptTemplateId.trim()
          : null;
    const summarized = await summarizeRoleplayMessages({
      chat,
      chatMeta,
      allMessages,
      selectedMessages,
      rangeStartIndex: selectedRangeStartIndex,
      rangeEndIndex: selectedRangeEndIndex,
      promptTemplateId: requestedPromptTemplateId,
      connection: summaryConnection,
      debugMode: requestDebugMode,
      debugLabel: "generate",
      signal,
    });
    if (!summarized) return reply;
    if ("error" in summarized) return reply.status(500).send({ error: summarized.error });
    const { parsedSummary, summaryText, privateNotes } = summarized;

    const messageIds = selectedMessages.map((message) => message.id);
    const { updatedChat, hideMessageIds, appended } = await appendSummaryEntryHidingMessages(
      req,
      {
        kind: "rolling",
        origin: "manual",
        sourceMode: hasRange ? "range" : "last",
        ...(parsedSummary.title ? { title: parsedSummary.title } : {}),
        ...(parsedSummary.timeframe ? { timeframe: parsedSummary.timeframe } : {}),
        content: summaryText,
        ...(privateNotes.length > 0 ? { privateNotes } : {}),
        enabled: true,
        messageCount: selectedMessages.length,
        rangeStartIndex: selectedRangeStartIndex,
        rangeEndIndex: selectedRangeEndIndex,
        messageIds,
        sourceFingerprint: fingerprintSummaryMessages(selectedMessages),
        promptTemplateId: requestedPromptTemplateId,
      },
      {
        signal,
        metadata: !hasRange && typeof body.contextSize !== "undefined" ? { summaryContextSize: contextSize } : {},
      },
    );
    if (!updatedChat || !appended) return notFound(reply, "Chat not found");

    return {
      summary: appended.summary,
      entry: appended.entry,
      entries: appended.entries,
      messageIds,
      hideMessageIds,
    };
  });

  /**
   * The summary entries whose messages changed since they were written (#10996), for the panel's "Messages changed"
   * badge. Entries written before fingerprints get one on this first check and count as current from then on; nobody
   * can tell whether they were edited by hand, so they count as that, and Re-summarize asks before it replaces them. Only
   * Roleplay chats with Advanced Memory off: Advanced Memory owns its summaries.
   */
  app.get<{ Params: { id: string } }>("/:id/summary-entries/stale", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const chatMeta = await metaWithSummaryEntries(chat);
    if (!summaryStalenessTracked(chat.mode, chatMeta)) return { staleEntryIds: [] };
    const textById = summarySourceTexts(await storage.listMessages(req.params.id));
    const legacySummary = typeof chatMeta.summary === "string" ? chatMeta.summary : null;
    let entries = normalizeChatSummaryEntries(chatMeta.summaryEntries, { legacySummary });
    if (entries.some((entry) => !entry.sourceFingerprint && entry.messageIds?.length)) {
      const updated = await storage.patchMetadata(
        req.params.id,
        (freshMeta) => {
          if (!summaryStalenessTracked(chat.mode, freshMeta)) return {};
          let stamped = false;
          const next = normalizeChatSummaryEntries(freshMeta.summaryEntries, {
            legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
          }).map((entry) => {
            if (entry.sourceFingerprint || !entry.messageIds?.length) return entry;
            stamped = true;
            return {
              ...entry,
              sourceFingerprint: summarySourceFingerprint(entry.messageIds, textById),
              editedByHand: true,
            };
          });
          entries = next;
          return stamped ? { summaryEntries: next } : {};
        },
        { touchUpdatedAt: false, withSummaryEntries: true },
      );
      if (!updated) return notFound(reply, "Chat not found");
    }
    return { staleEntryIds: entries.filter((entry) => isSummaryEntryStale(entry, textById)).map((entry) => entry.id) };
  });

  /**
   * Write one summary entry again from its own messages (#10996), with the chat's current summary prompt and context
   * sources. The entry keeps its id, place, on/off state and the messages it hid; nothing new is hidden. With private
   * notes on, the reply's notes replace the old ones; with them off, the stored notes stay. An entry that may hold hand
   * edits is replaced only with `handEditConfirmed`, so the user is asked even when the panel's copy is older.
   */
  app.post<{ Params: { id: string; entryId: string } }>(
    "/:id/summary-entries/:entryId/resummarize",
    async (req, reply) => {
      const chat = await storage.getById(req.params.id);
      if (!chat) return notFound(reply, "Chat not found");
      const chatMeta = await metaWithSummaryEntries(chat);
      if (!summaryStalenessTracked(chat.mode, chatMeta)) {
        return reply.status(409).send({
          error: "Only Roleplay chats without Advanced Memory can re-summarize an entry",
          code: "unsupported",
        });
      }
      const storedEntries = normalizeChatSummaryEntries(chatMeta.summaryEntries, {
        legacySummary: typeof chatMeta.summary === "string" ? chatMeta.summary : null,
      });
      const entry = storedEntries.find((candidate) => candidate.id === req.params.entryId);
      if (!entry) return notFound(reply, "Summary entry not found");
      const allMessages = await storage.listMessages(req.params.id);
      // The entry's own messages, the ones summaries hid included: it hid most of them itself. A message hidden by
      // hand, which no summary claims, stays out, as Generate leaves it out. An entry without `hiddenMessageIds` may
      // predate them and have hidden its messages unrecorded, so its whole coverage counts as its own, as retained
      // entries do in `getChatSummaryMessageIdsToUnhideAfterDelete`.
      const covered = new Set(entry.messageIds ?? []);
      const summaryHidden = new Set(
        storedEntries.flatMap((candidate) => candidate.hiddenMessageIds ?? candidate.messageIds ?? []),
      );
      const selectedMessages = allMessages.filter(
        (message) => covered.has(message.id) && (!isMessageHiddenFromAI(message) || summaryHidden.has(message.id)),
      );
      if (selectedMessages.length === 0) {
        return reply.status(400).send({
          error: "None of this summary's messages are left, or all are hidden from the AI",
          code: "noMessages",
        });
      }
      if (selectedMessages.length > 500) {
        return reply
          .status(400)
          .send({ error: "Summaries of more than 500 messages can't be written again at once", code: "tooLarge" });
      }
      const body = (req.body ?? {}) as Record<string, unknown>;
      // A hand edit is replaced only once the user said yes. The panel asks first, but its copy can be older than this
      // one (another tab, or a summary from before tracking): then this answer makes it ask.
      if (entry.editedByHand && body.handEditConfirmed !== true) {
        return reply.status(409).send({ error: "This summary may hold edits made by hand", code: "confirm" });
      }
      const signal = createChatSummaryAbortTracker(reply);
      const promptTemplateId =
        typeof body.promptTemplateId === "string" && body.promptTemplateId.trim()
          ? body.promptTemplateId.trim()
          : typeof chatMeta.activeSummaryPromptTemplateId === "string" && chatMeta.activeSummaryPromptTemplateId.trim()
            ? chatMeta.activeSummaryPromptTemplateId.trim()
            : null;
      const connection = await resolveRouteSummaryConnection(chat, chatMeta);
      if ("error" in connection) return reply.status(400).send({ error: connection.error });
      const range = computeSummaryMessageRange(allMessages, selectedMessages);
      const summarized = await summarizeRoleplayMessages({
        chat,
        chatMeta,
        allMessages,
        selectedMessages,
        rangeStartIndex: range?.startIndex,
        rangeEndIndex: range?.endIndex,
        promptTemplateId,
        connection,
        debugMode: body.debugMode === true || isDebugAgentsEnabled(),
        debugLabel: "resummarize",
        signal,
        excludeEntryId: entry.id,
      });
      if (!summarized) return reply;
      if ("error" in summarized) return reply.status(500).send({ error: summarized.error });
      const { parsedSummary, summaryText, privateNotes, privateNotesOn } = summarized;

      let outcome = "saved" as "saved" | "missing" | "changed" | "unsupported";
      const updated = await storage.patchMetadata(
        req.params.id,
        (freshMeta) => {
          throwIfChatSummaryAborted(signal);
          // Advanced Memory turned on while the model wrote: its entries stay as they are.
          if (!summaryStalenessTracked(chat.mode, freshMeta)) {
            outcome = "unsupported";
            return {};
          }
          const entries = normalizeChatSummaryEntries(freshMeta.summaryEntries, {
            legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
          });
          const current = entries.find((candidate) => candidate.id === entry.id);
          if (!current) {
            outcome = "missing";
            return {};
          }
          // Edited or re-covered while the model wrote: the new text would overwrite that change.
          if (
            summaryEntryTextChanged(entry, current) ||
            JSON.stringify(current.messageIds ?? []) !== JSON.stringify(entry.messageIds ?? [])
          ) {
            outcome = "changed";
            return {};
          }
          const now = new Date().toISOString();
          const surviving = new Set(selectedMessages.map((message) => message.id));
          const replacement = createChatSummaryEntry(
            {
              ...current,
              title: parsedSummary.title || current.title,
              timeframe: parsedSummary.timeframe || current.timeframe,
              content: summaryText,
              privateNotes: privateNotesOn ? privateNotes : current.privateNotes,
              messageIds: selectedMessages.map((message) => message.id),
              messageCount: selectedMessages.length,
              rangeStartIndex: range?.startIndex ?? current.rangeStartIndex,
              rangeEndIndex: range?.endIndex ?? current.rangeEndIndex,
              hiddenMessageIds: current.hiddenMessageIds?.filter((id) => surviving.has(id)),
              sourceFingerprint: fingerprintSummaryMessages(selectedMessages),
              // Anything kept from before (notes with Private notes off, a title or timeframe the reply left out)
              // may hold a hand edit, so the mark stays with it.
              editedByHand:
                current.editedByHand &&
                ((!privateNotesOn && current.privateNotes?.length) ||
                  (!parsedSummary.title && current.title) ||
                  (!parsedSummary.timeframe && current.timeframe))
                  ? true
                  : undefined,
              promptTemplateId,
              tokenEstimate: estimateChatSummaryTokens(summaryText),
              updatedAt: now,
            },
            { createId: newId, now },
          );
          const nextEntries = entries.map((candidate) => (candidate.id === entry.id ? replacement : candidate));
          return { summaryEntries: nextEntries, summary: compileChatSummaryEntries(nextEntries) };
        },
        { withSummaryEntries: true },
      );
      if (!updated) return notFound(reply, "Chat not found");
      if (outcome === "missing") return notFound(reply, "Summary entry not found");
      if (outcome === "unsupported") {
        return reply.status(409).send({
          error: "Only Roleplay chats without Advanced Memory can re-summarize an entry",
          code: "unsupported",
        });
      }
      if (outcome === "changed") {
        return reply
          .status(409)
          .send({ error: "This summary changed while it was being written again", code: "changed" });
      }
      return normalizeChatForResponse(await withSummaryEntries(updated));
    },
  );
}
