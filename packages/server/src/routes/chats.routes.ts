import type { FastifyInstance, FastifyReply } from "fastify";
import { MESSAGE_EDIT_RATE_LIMIT } from "../middleware/rate-limit.js";
import { isDeepStrictEqual } from "../platform/deep-equal.js";
import { z } from "zod";
import {
  getRoleplayStoryInfluence,
  MARI_PRESET_IDS,
  parseLorebookWriterOrder,
  clampEditedPersonaStat,
  findPersonaStatBar,
  partialInput,
  personaStatBarSchema,
  personaStatRow,
  type PersonaStatBar,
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
import { logger } from "../lib/logger.js";
import { sleep } from "../utils/sleep.js";
import { prepareJsonResponse } from "../platform/compress-json.js";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { isEncryptedStoredSecret, resolveChatMetadataSecretPlaceholders } from "../utils/stored-secrets.js";
import { deletePendingForChat } from "../services/professor-mari/workspace-pending-store.js";
import {
  PROFESSOR_MARI_ID,
  CHAT_VARIABLE_STORED_NAME_RE,
  MAX_CHAT_VARIABLES,
  MAX_CHAT_VARIABLE_VALUE_LENGTH,
  validateChatVariableName,
  createChatSchema,
  createMessageSchema,
  mariReplyIdsSchema,
  clampChatSummaryPreviousCount,
  markAutonomousUnreadSchema,
  reassignMessagePersonaSchema,
  changeMessageSpeakerSchema,
  normalizeChatSummaryEntries,
  normalizeSummaryReadBehind,
  normalizeAdvancedMemorySettings,
  normalizeChatSummaryContextSources,
  coerceGameStateTextValue,
  normalizeWorldCustomFields,
  normalizeTrackerFieldLocks,
  normalizeInventoryTrackerPlayerStats,
  normalizeTrackerHiddenFields,
  HOME_FEED_SPRITE_EXPRESSION_MAX_LENGTH,
  parseTrackerFieldLocks,
  parseTrackerHiddenFields,
  normalizeTextForMatch,
  chatPlayerCardId,
  chatPlayerFields,
  rulesetLiveStatesSchema,
  isMessagePinnedToContext,
  normalizeMessageMarkPatch,
  normalizeGroupChatMode,
  normalizeIllustratorRunInterval,
  MESSAGE_MARK_EXTRA_KEYS,
  MAX_PINNED_CONTEXT_MESSAGES,
  semanticSummaryRetrievalSettingsSchema,
  agentLorebookAttachmentPatchesSchema,
  mergeAgentLorebookAttachments,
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
  rulesetAllowsCombatStyle,
  rulesetPlayedCombatStyles,
} from "@marinara-engine/shared";
import type {
  Chat,
  Lorebook,
  LorebookEntry,
  RulesetLiveStates,
  WorldCustomField,
  HomeFeedSnapshot,
} from "@marinara-engine/shared";
import {
  createChatsStorage,
  exclusiveMemoryRecallPatch,
  InvalidMessageCursorError,
  RoleplayInterruptionConflictError,
  parseMessageCursor,
  metadataTextWithSummaryEntries,
  withChatMetadataPatchQueue,
  withChatSwipeSelectionQueue,
} from "../services/storage/chats.storage.js";
import { createMessageTrashStorage, MessageTrashPinnedLimitError } from "../services/storage/message-trash.storage.js";
import { createChatPresetsStorage } from "../services/storage/chat-presets.storage.js";
import { createCharactersStorage } from "../services/storage/characters.storage.js";
import { personaSnapshotFromIdentity, resolveChatUserIdentity } from "../services/chat-user-identity.js";
import { configuredPersonaStatBars } from "../services/agents/persona-stat-bars.js";
import { withAvatarFileLifecycleLock } from "../services/image/avatar-file-lifecycle.js";
import { isFeatureEnabled } from "../services/features/feature-settings.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { createConnectionAccountsStorage, pickLimits } from "../services/storage/connection-accounts.storage.js";
import { readChatModelOverride } from "../services/generation/connection-resolution.js";
import { createLorebooksStorage } from "../services/storage/lorebooks.storage.js";
import { parseStoredRulesetLive, parseStoredRulesetClocks } from "../services/storage/game-state.storage.js";
import {
  formatOwnerSpatialBreadcrumb,
  projectGameSnapshotLocation,
  resolveOwnerSpatialProjection,
} from "../services/spatial-context/projection.js";
import { loadRulesetRegistry, resolveGameRuleset } from "../services/game/ruleset-registry.service.js";
import { addGamePartyCards, syncGamePartyIds } from "../services/game/game-party-cards.js";
import { filterRelevantLorebooks } from "../services/lorebook/index.js";
import { clearChatActivity, recordUserReaction } from "../services/conversation/autonomous.service.js";
import { storyChatIdOf } from "../services/conversation/story-link.js";
import { startStoryTexts } from "../services/conversation/story-texts.js";
import { storyLinkOf } from "../services/conversation/story-link.js";
import {
  LINKED_ROLEPLAY_IN_STORY_KEY,
  LINKED_ROLEPLAY_STATE_SHARED_KEY,
  isRoleplayConversationLink,
} from "../services/conversation/roleplay-dm-thread.js";
import {
  assertRoomRepliesRemovable,
  assertSoloGameSettled,
  assertRoomGameSettled,
  pendingGameWrite,
} from "../services/multiplayer/generation-policy.js";
import { createAdvancedMemoryService } from "../services/advanced-memory.js";
import { forwardPromptPreview } from "./generate/prompt-preview.js";
import { createAgentsStorage } from "../services/storage/agents.storage.js";
import { summarizeChatUsage } from "../services/generation/chat-usage.js";
import { runHtmlArtifactCommand } from "../services/generation/html-artifact.js";
import { readChatBranchGraph } from "../services/chat-branch-graph.js";
import { characters, gameStateSnapshots } from "../db/schema/index.js";
import { and, eq, inArray, isNotNull } from "../db/file-query.js";
import { singleChunk, streamExportZip } from "../utils/export-stream.js";
import { normalizeTimestampOverrides } from "../services/import/import-timestamps.js";
import {
  releaseSummaryHideOwnership,
  isManualTrackerCharacterId,
  parseExtra,
  summaryHidingPatch,
  resolveActiveCharacterIds,
  resolveVisibleGameStateAnchor,
} from "./generate/generate-route-utils.js";
import { resolveLorebookScopeExclusions } from "../services/lorebook/game-lorebook-scope.js";
import { collectCapabilityLorebookClaims } from "../services/capability-packages/capability-lorebook-claims.service.js";
import { mergeTrackerPortraitPicks, storedTrackerPortrait } from "../services/game/tracker-npc-portraits.js";
import { parseLorebookWriteApprovalText } from "./generate/agent-write-approval.js";
import { getLorebookNamingScheme, persistLorebookKeeperUpdates } from "./generate/lorebook-keeper-utils.js";
import { trackerBackfillMessages } from "../services/generation/agent-retry/tracker-backfill.js";
import { clampRoleplaySummaryMaxTokens } from "../services/generation/roleplay-summary-runtime.js";
import {
  PersonaDmError,
  findPersonaDmPartners,
  answersPersonaDmText,
  isPersonaDmPairRow,
  sendPersonaRoleplayDm,
  syncPersonaDmReplyCard,
} from "../services/generation/roleplay-dm-command-runtime.js";
import { parseChatCharacterIdsForDm, readCharacterNameFromRow } from "../services/generation/roleplay-dm-utils.js";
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
import { ChatRequestError } from "../services/chats/chat-request-error.js";
import {
  parseChatMetadata,
  parseSnapshotJson,
  isUsableTimestamp,
  normalizeChatForResponse,
  omitChatListMetadata,
  chatListQueryError,
  type ChatListQuery,
  filterChatModes,
  isChatCountGroup,
  countChats,
  pageChatList,
  resolveChatCharacterIds,
  resolveEntryStateOverrides,
  withoutPromptOnlyExtra,
} from "../services/chats/chat-records.js";
import {
  isValidCharacterIdentity,
  prepareChatIdentityChange,
  playerCardWrite,
  isGamePlayerCard,
  buildPersonaSnapshotForChat,
  buildCharacterDisplaySnapshot,
  seedNewChatCardVariables,
  dropRemovedChatCardVariables,
  seedNewRoleplayChatTrackerDefaults,
} from "../services/chats/chat-card-setup.js";
import { resolveTrackerCardSync } from "../services/chats/sync-tracker-cards.js";
import {
  isHomeProfessorMariChat,
  hasProfessorMariCharacter,
  shouldHideProfessorMariChat,
  type ProfessorMariRestartQuery,
  listProfessorMariChats,
  openProfessorMariChat,
  restartProfessorMariChat,
  activateProfessorMariChat,
  renameProfessorMariChat,
  deleteProfessorMariChat,
} from "../services/professor-mari/home-chats.js";
import {
  memoryRecallEmbeddingSource,
  listChatMemoryChunks,
  exportChatMemoryRecall,
  importChatMemoryRecall,
  refreshChatMemoryRecall,
  catchUpWhenMemoryRecallTurnsOn,
  clearChatMemoryRecall,
  deleteChatMemoryChunk,
} from "../services/chats/chat-memory-recall.js";
import {
  createChatSummaryEntries,
  type SummaryEntriesPatchBody,
  patchConversationSummaries,
  patchChatSummaryEntries,
  commitChatSummaryApproval,
  chatSummaryBacklog,
} from "../services/chat-summary/summary-entries.js";
import { summaryVectorStatus, vectorizeChatSummaries } from "../services/chat-summary/summary-vectors.js";
import { chatSummaryActiveContext } from "../services/chat-summary/summary-active-context.js";
import { backfillConversationSummaries, generateChatSummary } from "../services/chat-summary/summary-generation.js";
import { staleSummaryEntryIds, resummarizeSummaryEntry } from "../services/chat-summary/summary-stale.js";
import { peekChatPrompt, type PeekPromptBody } from "../services/prompt/peek-prompt.js";
import {
  type ChatRow,
  normalizeExportFormat,
  normalizeExportBoolean,
  buildBulkExportFilename,
  serializeChatTranscript,
  exportChatTranscript,
} from "../services/chats/chat-export.js";
import { branchChat, keepBranchNumbers as keepGroupBranchNumbers } from "../services/chats/chat-branch.js";
import {
  type CharacterCardFieldUpdate,
  type ChatUsageSummary,
  EDITABLE_CHARACTER_CARD_FIELDS,
  type HeldCardUpdate,
  chatPreviewText,
  mergeBuiltInAgentSettings,
  readHeldCardUpdates,
} from "@marinara-engine/shared";
import {
  agentRunsWithSummaries,
  applyCardUpdates,
  summaryTurnIsNext,
} from "../services/chat-summary/summary-paced-agents.js";
import { chatNeedsMessageCount, startChatMessageCountBackfill } from "../services/storage/chat-message-counts.js";
import { loadImageGenerationUserSettings } from "../services/image/image-generation-settings.js";
import { localModels } from "../services/sidecar/local-models.js";
import { randomUUID } from "node:crypto";
import { resolveAgentsDefaultConnectionId } from "../services/generation/agent-resolution.js";
import { resolveChatImagePlan } from "../services/image/chat-image-plan.js";
import {
  clientGoneSignal,
  waitForChatBranchPackages,
  waitForChatPackages,
  waitForChatWorldMaps,
  waitForScenePackage,
  waitForWorldMaps,
} from "../services/capability-packages/capability-package-gates.js";

/** Bar and pool rows a manual tracker edit may store (#10479). Color is required: the HUD always sends one, and
 *  `resolvePersonaStatBars` reads a colorless row as malformed and would fall back to the card. */
const manualPersonaStatRowsSchema = z.array(personaStatBarSchema).nullable();

const MEMORY_RECALL_IMPORT_BODY_LIMIT_BYTES = 25 * 1024 * 1024;
const CHAT_ROW_PREVIEW_MAX_LENGTH = 140;
/** The row-preview sweep lets loaded chats go after this many, back down to the resident cap. */
const ROW_PREVIEW_TRIM_EVERY_CHATS = 16;
/** How long a swipe delete waits for the agent runs it cancelled to unwind (as generate waits for a stopped run). */
const CANCELLED_AGENT_RUN_WAIT_MS = 10_000;

function isSetupDraftChat(chat: { mode?: unknown; metadata?: unknown }) {
  const metadata = parseChatMetadata(chat.metadata);
  if (metadata.setupPending !== true) return false;
  if (chat.mode !== "game") return true;
  return !metadata.gameSessionStatus || metadata.gameSessionStatus === "setup";
}

/** A draft kept for later ("Setup not finished"): the sidebar lists it, the home feed's Recent chats doesn't. */
function isKeptSetupDraftChat(chat: { mode?: unknown; metadata?: unknown }) {
  const metadata = parseChatMetadata(chat.metadata);
  if (metadata.setupUnfinished !== true) return false;
  // A game is a draft until its world is built (QC Dec 8 p10-12: kept game setups crowded Recent).
  if (chat.mode !== "game") return true;
  return !metadata.gameSessionStatus || metadata.gameSessionStatus === "setup";
}

/** A chat's last activity for Recent lists: its last message, else when it was made (as the client's chat-recency). */
function homeActivityMs(chat: { lastMessageAt?: string | null; createdAt: string; updatedAt: string }): number {
  for (const value of [chat.lastMessageAt, chat.createdAt, chat.updatedAt]) {
    const time = value ? Date.parse(value) : NaN;
    if (Number.isFinite(time) && time > 0) return time;
  }
  return 0;
}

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

/** Runs a chat service. A ChatRequestError it throws is answered with its status and body; other errors go on. */
async function answerChatRequest<T>(reply: FastifyReply, run: () => Promise<T>) {
  try {
    return await run();
  } catch (err) {
    if (err instanceof ChatRequestError) return reply.status(err.statusCode).send(err.body);
    throw err;
  }
}

export async function chatsRoutes(app: FastifyInstance) {
  const storage = createChatsStorage(app.db);
  const cardUpdateCharacters = createCharactersStorage(app.db);
  const messageTrashStore = createMessageTrashStorage(app.db);
  const { withSummaryEntries } = createChatSummaryEntries(storage);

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
  // No query: the whole list with complete metadata. `?limit=N&before=<updatedAt>` pages it, `?view=list`
  // (what the app loads) leaves out the heavy metadata in CHAT_LIST_OMITTED_METADATA_KEYS, and `?mode=a,b` keeps
  // only chats in those modes.
  app.get<{ Querystring: ChatListQuery }>("/", async (req, reply) => {
    const queryError = chatListQueryError(req.query);
    if (queryError) return reply.status(400).send({ error: queryError });
    await cleanupEmptyRoleplayDmChats();
    const chats = await storage.list();
    // Chats saved before message counts existed (or a branch whose copied history isn't counted yet) are counted in
    // the background; the list shows them once the client asks again.
    startChatMessageCountBackfill(
      app.db,
      chats.filter(chatNeedsMessageCount).map((chat) => chat.id),
      () => app.db._fileStore?.trimResidentChatUnits?.(Number.MAX_SAFE_INTEGER) ?? Promise.resolve(),
    );
    // The full list keeps each chat's summary entries, which live in their own table (#10629); ?view=list omits them.
    const summaryEntryTexts = req.query.view === "list" ? null : await storage.summaryEntryTexts();
    const response = pageChatList(
      filterChatModes(
        chats.filter((chat) => !shouldHideProfessorMariChat(chat)),
        req.query.mode,
      ),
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
        messageCount: typeof normalized.messageCount === "number" ? normalized.messageCount : null,
        branchCopiedCount: typeof normalized.branchCopiedCount === "number" ? normalized.branchCopiedCount : null,
        archivedAt: normalized.archivedAt ?? null,
        createdAt: normalized.createdAt,
        updatedAt: normalized.updatedAt,
        metadata: req.query.view === "list" ? omitChatListMetadata(normalized.metadata) : normalized.metadata,
      } satisfies Omit<Chat, "metadata"> & { metadata: Record<string, unknown> };
    });
    return prepareJsonResponse(req, reply, response);
  });

  // Chat row previews (theme slot --mari-chat-row-preview): the newest visible line of each chat,
  // one short string per chat, so a theme can show "who: what" under the name. The client only asks
  // while the active theme wants the line.
  app.get("/row-previews", async (req, reply) => {
    const chats = await storage.list();
    const previews: Record<string, { role: string; characterId: string | null; text: string }> = {};
    let chatsRead = 0;
    for (const chat of chats) {
      if (shouldHideProfessorMariChat(chat)) continue;
      // Reading one line loads that whole chat. Let the loaded ones go as the sweep moves on, or one
      // request brings the entire library into memory at once (heap out of memory on big profiles).
      if (++chatsRead % ROW_PREVIEW_TRIM_EVERY_CHATS === 0) {
        await app.db._fileStore?.trimResidentChatUnits?.(Number.MAX_SAFE_INTEGER).catch(() => {});
      }
      const [latest] = await storage.listMessagePreviews(chat.id, 1);
      if (!latest) continue;
      const text = chatPreviewText(chat.mode, latest.content)
        .trim()
        .replace(/\s+/gu, " ")
        .slice(0, CHAT_ROW_PREVIEW_MAX_LENGTH);
      if (!text) continue;
      previews[chat.id] = { role: latest.role, characterId: latest.characterId ?? null, text };
    }
    return prepareJsonResponse(req, reply, previews);
  });

  // Counts over the same chats the list shows, for screens that need a number and not every chat.
  // Static path — Fastify prefers it over GET /:id.
  app.get<{ Querystring: { by?: string } }>("/counts", async (req, reply) => {
    if (!isChatCountGroup(req.query.by))
      return reply.status(400).send({ error: "by must be mode, package or character" });
    await cleanupEmptyRoleplayDmChats();
    const chats = await storage.list();
    return countChats(
      chats.filter((chat) => !shouldHideProfessorMariChat(chat)),
      req.query.by,
    );
  });

  // Bounded Home data. This deliberately returns one short visible-message
  // glimpse per chat instead of making the browser load recent transcripts.
  app.get("/home-feed", async (): Promise<HomeFeedSnapshot> => {
    // Up to 12: the new layout's Recent widget shows as many as fit; the classic grid shows 6. Ordered by last
    // activity (the last message, else when the chat was made), as the sidebar's "Recent" sort is (QC7 p5-10).
    // updatedAt is never earlier than that activity, so the scan in updatedAt order can stop once the next page
    // cannot hold a chat newer than the twelfth found.
    const recentLimit = 12;
    const candidates: Awaited<ReturnType<typeof storage.listRecent>> = [];
    const seenRecentChatIds = new Set<string>();
    const pageSize = 24;
    let offset = 0;
    for (;;) {
      const page = await storage.listRecent(pageSize, offset);
      if (page.length === 0) break;
      if (candidates.length >= recentLimit) {
        candidates.sort((a, b) => homeActivityMs(b) - homeActivityMs(a));
        candidates.length = recentLimit;
        if (Date.parse(page[0]!.updatedAt) <= homeActivityMs(candidates[recentLimit - 1]!)) break;
      }
      for (const chat of page) {
        // A new chat still in its setup is a draft, not a recent chat (stray "New Conversation", Nov 15), and so is
        // one kept for later: it read as an identical "New Roleplay" row (QC panel 2, D9).
        if (
          !shouldHideProfessorMariChat(chat) &&
          !isSetupDraftChat(chat) &&
          !isKeptSetupDraftChat(chat) &&
          // Archived chats leave Home's Recent chats, as they leave the sidebar (owner call 18).
          !chat.archivedAt &&
          !seenRecentChatIds.has(chat.id)
        ) {
          seenRecentChatIds.add(chat.id);
          candidates.push(chat);
        }
      }
      offset += page.length;
      if (page.length < pageSize) break;
    }
    const recentChats = candidates.sort((a, b) => homeActivityMs(b) - homeActivityMs(a)).slice(0, recentLimit);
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
          // A Game's GM tags ("[bg: …]") are not part of the line Home shows (QC panel 5, M28).
          const latest = [...messages]
            .reverse()
            .map((message) => ({ ...message, content: chatPreviewText(chat.mode, message.content) }))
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
              // Home shows the same time it orders by, the sidebar's last-activity time.
              activityAt: new Date(homeActivityMs(chat)).toISOString(),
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
    // An archived chat is put away: it gets no messages on its own until it is unarchived (owner call 18).
    const candidates = chats.filter((chat) => !chat.archivedAt && isBackgroundAutonomousCandidate(chat));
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
    return listProfessorMariChats(storage);
  });

  app.get<{ Querystring: { connectionId?: string; personaId?: string } }>("/internal/professor-mari", async (req) => {
    return openProfessorMariChat(storage, req.query);
  });

  app.post<{ Querystring: ProfessorMariRestartQuery }>("/internal/professor-mari/restart", async (req) => {
    return restartProfessorMariChat(storage, req.query);
  });

  app.post<{ Params: { id: string } }>("/internal/professor-mari/chats/:id/activate", async (req, reply) => {
    return answerChatRequest(reply, () => activateProfessorMariChat(storage, req.params.id));
  });

  app.patch<{ Params: { id: string }; Body: { name?: unknown } }>(
    "/internal/professor-mari/chats/:id",
    async (req, reply) => {
      return answerChatRequest(reply, () => renameProfessorMariChat(storage, req.params.id, req.body));
    },
  );

  app.delete<{ Params: { id: string } }>("/internal/professor-mari/chats/:id", async (req, reply) => {
    return answerChatRequest(reply, async () => {
      await deleteProfessorMariChat(app.db, storage, req.params.id);
      return reply.status(204).send();
    });
  });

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
      await seedNewRoleplayChatTrackerDefaults(app.db, chat, input.characterIds);
    } catch (err) {
      logger.warn(err, "Failed to seed Character Tracker defaults for new Roleplay chat");
    }

    let seeded = chat;
    try {
      seeded = (await seedNewChatCardVariables(app.db, chat.id, input.characterIds)) ?? chat;
    } catch (err) {
      logger.warn(err, "Failed to seed onboarding card variables for new chat");
    }

    return normalizeChatForResponse(seeded);
  });

  app.patch<{ Params: { id: string } }>("/:id", chatResourceRequestOptions, async (req, reply) => {
    const { playerCardId, ...parsedData } = partialInput(createChatSchema).parse(req.body);
    const existing = await storage.getById(req.params.id);
    if (!existing || isHomeProfessorMariChat(existing)) {
      return notFound(reply, "Chat not found");
    }
    const player = await playerCardWrite(app.db, req.body, playerCardId);
    if ("error" in player) return reply.status(400).send({ error: player.error });
    const data = { ...parsedData, ...player.fields };
    const assertRoomEditAllowed = (chat: NonNullable<typeof existing>) => {
      if (data.mode === undefined && data.characterIds === undefined) return;
      const metadata = parseChatMetadata(chat.metadata);
      if (data.mode !== undefined && data.mode !== chat.mode) assertRoomGameSettled(metadata);
      if (data.characterIds === undefined) return;
      const before = resolveChatCharacterIds(chat.characterIds);
      const after = data.characterIds;
      if (before.length === after.length && after.every((id, index) => id === before[index])) return;
      assertRoomGameSettled(metadata);
      // A hosted room owns its AI roster. Recheck it under the same queue as Stop.
      const room = metadata.multiplayer as { role?: unknown; status?: unknown } | null;
      if (
        room?.role === "host" &&
        room.status !== "ended" &&
        (new Set(before).size !== new Set(after).size || after.some((id) => !before.includes(id)))
      )
        throw Object.assign(new Error("Add or remove room characters from Players."), { statusCode: 409 });
    };
    assertRoomEditAllowed(existing);
    if (data.characterIds?.includes(PROFESSOR_MARI_ID) && !hasProfessorMariCharacter(existing)) {
      return reply.status(400).send({ error: "Professor Mari is only available from the Home screen." });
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
          const snapshot = await buildCharacterDisplaySnapshot(app.db, id);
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
        ? await prepareChatIdentityChange(app.db, existing, {
            personaId: data.personaCharacterId ? null : (data.personaId ?? null),
            personaCharacterId: data.personaCharacterId || null,
          })
        : null;
    const update = () => storage.update(req.params.id, data);
    let updated =
      data.mode === undefined && data.characterIds === undefined
        ? await update()
        : await withChatMetadataPatchQueue(req.params.id, async () => {
            const current = await storage.getById(req.params.id);
            if (!current) return null;
            assertRoomEditAllowed(current);
            const saved = await update();
            if (!saved || saved.mode !== "game" || !data.characterIds) return saved;
            // Keep the roster and its derived cards and party IDs on the same side of Stop.
            const before = resolveChatCharacterIds(current.characterIds);
            const after = data.characterIds;
            const added = after.filter((id) => !before.includes(id));
            const removed = before.filter((id) => !after.includes(id));
            if (!added.length && !removed.length) return saved;
            const held = { metadataQueueHeld: true };
            try {
              await addGamePartyCards(app.db, req.params.id, added, held);
            } catch (err) {
              logger.warn(err, "Failed to add game cards for characters added to a game");
            }
            try {
              await syncGamePartyIds(app.db, req.params.id, added, removed, held);
            } catch (err) {
              logger.warn(err, "Failed to update the game party for characters added or removed");
            }
            return (await storage.getById(req.params.id)) ?? saved;
          });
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
        await seedNewRoleplayChatTrackerDefaults(app.db, updated, roleplayTrackerCharacterIdsToSeed);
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
        updated = (await seedNewChatCardVariables(app.db, req.params.id, cardVariableCharacterIdsToSeed)) ?? updated;
      } catch (err) {
        logger.warn(err, "Failed to seed onboarding card variables for added chat characters");
      }
    }
    // Same after-the-update placement and the same row-returning contract as the
    // seeding: the client caches this response, so a cleanup it cannot see would
    // leave the removed card's variables on screen until the next fetch.
    if (updated && cardVariableCharacterIdsToDrop.length > 0) {
      try {
        updated =
          (await dropRemovedChatCardVariables(app.db, req.params.id, cardVariableCharacterIdsToDrop)) ?? updated;
      } catch (err) {
        logger.warn(err, "Failed to drop onboarding card variables for removed chat characters");
      }
    }
    if (updated) await announceIdentityChange?.();
    return updated ? normalizeChatForResponse(updated) : updated;
  });

  // The quick switch and Chat settings pick: it applies to this chat only. A catalog model is stored
  // as an override on one of the Connection's Models (its key and endpoint); a model the library already holds
  // points the chat at that saved Model instead. The previous choices are kept for "Recent" and Undo.
  // Archive / Unarchive (owner call 18): the chat and its branches leave the normal lists, or come back.
  app.put<{ Params: { id: string }; Body: { archived?: unknown } }>("/:id/archived", async (req, reply) => {
    const archived = (req.body as { archived?: unknown } | undefined)?.archived;
    if (typeof archived !== "boolean") return reply.status(400).send({ error: "archived must be true or false" });
    const existing = await storage.getById(req.params.id);
    if (!existing || existing.deletedAt || isHomeProfessorMariChat(existing)) return notFound(reply, "Chat not found");
    const updated = await storage.setArchivedForChat(req.params.id, archived);
    if (!updated) return notFound(reply, "Chat not found");
    return normalizeChatForResponse(updated);
  });

  app.put<{ Params: { id: string } }>("/:id/model", async (req, reply) => {
    const pick = chatModelPickSchema.parse(req.body);
    const existing = await storage.getById(req.params.id);
    if (!existing || isHomeProfessorMariChat(existing)) return notFound(reply, "Chat not found");
    // "Use default": no Model of its own, so the chat answers through Main (as an unset chat did).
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

  // Approved Card Evolution Auditor edits in a chat set to "Run with summaries": applied now when the next reply is
  // the summary turn (or summaries don't pace this chat), otherwise held in the chat until its next summary turn.
  app.post<{ Params: { id: string } }>("/:id/card-updates", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const body = (req.body ?? {}) as Record<string, unknown>;
    const characterId = typeof body.characterId === "string" ? body.characterId : "";
    if (!characterId || !resolveChatCharacterIds(chat.characterIds).includes(characterId)) {
      return reply.status(400).send({ error: "That character is not in this chat" });
    }
    const editableFields = new Set<string>(EDITABLE_CHARACTER_CARD_FIELDS);
    const updates = (Array.isArray(body.updates) ? body.updates : []).flatMap((item): CharacterCardFieldUpdate[] => {
      if (!item || typeof item !== "object") return [];
      const { field, oldText, newText, reason } = item as Record<string, unknown>;
      if (typeof field !== "string" || !editableFields.has(field)) return [];
      if (typeof oldText !== "string" || typeof newText !== "string") return [];
      return [
        {
          characterId,
          action: "update",
          field: field as CharacterCardFieldUpdate["field"],
          oldText,
          newText,
          reason: typeof reason === "string" ? reason : "",
        },
      ];
    });
    if (updates.length === 0) return reply.status(400).send({ error: "No card edits to apply" });
    const agentName = typeof body.agentName === "string" && body.agentName.trim() ? body.agentName.trim() : "Agent";
    const characterName = typeof body.characterName === "string" ? body.characterName : "";
    const overrideStale = body.overrideStale === true;
    const metadata = parseExtra(chat.metadata) as Record<string, unknown>;
    const hold =
      agentRunsWithSummaries("card-evolution-auditor", metadata, chat.mode) &&
      !summaryTurnIsNext(metadata, await storage.listMessages(chat.id));
    if (!hold) {
      const found = await applyCardUpdates(cardUpdateCharacters, characterId, agentName, updates, overrideStale);
      if (!found) return notFound(reply, "Character not found");
      return { status: "applied" as const };
    }
    const held: HeldCardUpdate = {
      id: randomUUID(),
      characterId,
      characterName,
      agentName,
      updates,
      overrideStale,
      approvedAt: new Date().toISOString(),
    };
    await storage.patchMetadata(chat.id, (current) => ({
      heldCardUpdates: [...readHeldCardUpdates(current), held],
    }));
    return { status: "held" as const };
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
      // Numbers clamp to 0-100; anything else returns the chat to the agent's Run interval.
      incoming.illustratorRunInterval = normalizeIllustratorRunInterval(incoming.illustratorRunInterval);
    }
    if (Object.prototype.hasOwnProperty.call(incoming, "illustratorVideoRunInterval")) {
      // Same 0-100 range; anything else returns the chat to the agent's Video run interval.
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
    if (
      Object.prototype.hasOwnProperty.call(incoming, LINKED_ROLEPLAY_IN_STORY_KEY) &&
      typeof incoming[LINKED_ROLEPLAY_IN_STORY_KEY] !== "boolean"
    ) {
      return reply.status(400).send({ error: `${LINKED_ROLEPLAY_IN_STORY_KEY} must be a boolean` });
    }
    if (
      Object.prototype.hasOwnProperty.call(incoming, LINKED_ROLEPLAY_STATE_SHARED_KEY) &&
      typeof incoming[LINKED_ROLEPLAY_STATE_SHARED_KEY] !== "boolean"
    ) {
      return reply.status(400).send({ error: `${LINKED_ROLEPLAY_STATE_SHARED_KEY} must be a boolean` });
    }
    // Before this chat's queue: it may write to the linked Roleplay.
    const linked = chat.connectedChatId ? await storage.getById(chat.connectedChatId) : null;
    if (linked) {
      const patched = { ...chat, metadata: JSON.stringify({ ...currentMetadata, ...incoming }) };
      await startStoryTexts({ before: [chat, linked], after: [patched, linked], chats: storage });
    }
    return withChatMetadataPatchQueue(req.params.id, async () => {
      const editsGame = Object.keys(incoming).some((key) => key.startsWith("game") || key.startsWith("multiplayer"));
      const currentGame = editsGame ? await storage.getById(req.params.id) : null;
      if (editsGame) {
        if (!currentGame) return notFound(reply, "Chat not found");
        const currentGameMetadata = parseChatMetadata(currentGame.metadata);
        assertSoloGameSettled(currentGameMetadata);
        if (
          Object.hasOwn(incoming, "multiplayerGamePending") ||
          (Object.hasOwn(incoming, "multiplayer") && pendingGameWrite(currentGameMetadata))
        )
          return reply.status(409).send({ error: "Only the multiplayer room can change a pending Game turn." });
      }
      // Check the fields the host is replacing under the same queue as guest edits. A room
      // revision also counts passes and misses a save from a second host tab.
      const submittedBase = Object.hasOwn(incoming, "multiplayerSheetBase");
      if (submittedBase || (currentGame?.mode === "game" && Object.hasOwn(incoming, "gameCharacterCards"))) {
        const base = incoming.multiplayerSheetBase;
        delete incoming.multiplayerSheetBase;
        const freshChat = currentGame ?? (await storage.getById(req.params.id));
        if (!freshChat) return notFound(reply, "Chat not found");
        const fresh = normalizeChatForResponse(freshChat).metadata;
        const room = fresh.multiplayer;
        // A tab can have opened a solo draft before another tab started hosting this chat.
        const hosted = isRecord(room) && room.role === "host" && room.status !== "ended";
        const expected = isRecord(base) && isRecord(base.expected) ? base.expected : null;
        if (
          (hosted || submittedBase) &&
          (!hosted ||
            !isRecord(base) ||
            room.roomId !== base.roomId ||
            !expected ||
            Object.keys(incoming).some(
              (key) => !Object.hasOwn(expected, key) || !isDeepStrictEqual(fresh[key] ?? null, expected[key]),
            ))
        )
          return reply
            .status(409)
            .send({ code: "stale_room_sheet", error: "The party changed. Reopen the sheet before saving." });
      }
      // Check the pair this patch will actually save, after earlier queued changes have landed.
      // A ruleset-only change must also agree with the saved style (classic when unspecified).
      if (Object.hasOwn(incoming, "gameRuleset") || Object.hasOwn(incoming, "gameCombatStyle")) {
        const freshChat = currentGame ?? (await storage.getById(req.params.id));
        if (!freshChat) return notFound(reply, "Chat not found");
        const next = { ...parseChatMetadata(freshChat.metadata), ...incoming };
        const resolved = resolveGameRuleset(next, await loadRulesetRegistry(app.db));
        if (
          resolved.status === "ok" &&
          !rulesetAllowsCombatStyle(resolved.definition, next.gameCombatStyle as string | null | undefined)
        ) {
          return reply.status(400).send({
            error: `This game's ruleset plays battles only as ${rulesetPlayedCombatStyles(resolved.definition).join(", ")}.`,
            code: "combat_style_not_allowed",
          });
        }
      }
      const followMemoryModeChange = (
        previous: Record<string, unknown>,
        saved: Record<string, unknown>,
        chatMode: string,
      ) => {
        if (
          incoming.enableMemoryRecall === true &&
          !normalizeAdvancedMemorySettings(saved.advancedMemory).enabled &&
          normalizeAdvancedMemorySettings(previous.advancedMemory).enabled
        ) {
          createAdvancedMemoryService(app.db).cancelActiveOperation(req.params.id);
        }
        catchUpWhenMemoryRecallTurnsOn(app.db, storage, { id: req.params.id, mode: chatMode }, previous, saved);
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
            // Hide against the settings as storage saves them: turning on Memory recall turns Advanced Memory off.
            ...(await summaryHidingPatch(storage, req.params.id, freshMeta, {
              ...freshMeta,
              ...exclusiveMemoryRecallPatch(freshMeta, mergeIncoming(freshMeta)),
            })),
          }),
          // Hiding and showing rewrite the entries' hidden ids, so the updater reads them and the reply carries them.
          { metadataQueueHeld: true, afterWrite: followMemoryModeChange, withSummaryEntries: true },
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
        afterWrite: followMemoryModeChange,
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
    return answerChatRequest(reply, () => patchConversationSummaries(storage, req.params.id, req.body));
  });

  // Update rolling summary entries without replacing unrelated chat metadata.
  app.patch<{ Params: { id: string }; Body: SummaryEntriesPatchBody }>("/:id/summary-entries", async (req, reply) => {
    return answerChatRequest(reply, () => patchChatSummaryEntries(storage, req.params.id, req.body));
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
      return answerChatRequest(reply, () => commitChatSummaryApproval(storage, req.params.id, text, payload));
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
    return answerChatRequest(reply, () => backfillConversationSummaries(app.db, storage, req.params.id, req.body));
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
    const conversation = [chat, target].find((row) => row.mode === "conversation");
    const roleplay = [chat, target].find((row) => row.mode === "roleplay");
    // Connecting two chats that are already linked changes nothing, so their choice stays.
    if (conversation && roleplay && !isRoleplayConversationLink(roleplay, conversation)) {
      // A new link starts out of character (#11192). A private chat this Roleplay opened was part of its story before,
      // so linking the two keeps it there.
      const link = storyLinkOf(conversation);
      const inStory = link?.kind === "private" && link.storyChatId === roleplay.id;
      await storage.patchMetadata(conversation.id, { [LINKED_ROLEPLAY_IN_STORY_KEY]: inStory });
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

  // "Next image in this chat": the image model, fallback, prompt writer, style and reference pictures the next
  // Illustrator picture (or Conversation selfie) uses, and where each comes from. Read-only; names, never keys.
  app.get<{ Params: { id: string } }>("/:id/image-plan", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const connections = createConnectionsStorage(app.db);
    const illustratorRow = await createAgentsStorage(app.db).getByType("illustrator");
    const imageSettings = await loadImageGenerationUserSettings(app.db);
    return resolveChatImagePlan({
      chatMode: String(chat.mode ?? ""),
      chatMetadata: parseChatMetadata(chat.metadata),
      chatConnectionId: typeof chat.connectionId === "string" ? chat.connectionId : null,
      agentsDefaultConnectionId: resolveAgentsDefaultConnectionId({
        useLocalSidecarAsAgentsDefault: localModels.chat.getConfig().useAsAgentsDefault,
        localSidecarAvailable: localModels.chat.getConfiguredModelRef() !== null,
        rowDefaultConnectionId: (await connections.getDefaultForAgents())?.id ?? null,
      }),
      illustrator: illustratorRow
        ? {
            connectionId: typeof illustratorRow.connectionId === "string" ? illustratorRow.connectionId : null,
            settings: mergeBuiltInAgentSettings("illustrator", illustratorRow.settings),
          }
        : null,
      connections: {
        getUsable: (id) => connections.getWithKey(id),
        getDefaultForImageGeneration: () => connections.getDefaultForImageGeneration(),
        getFallbackForImageGeneration: () => connections.getFallbackForImageGeneration(),
        getDefault: () => connections.getDefault(),
      },
      styleProfiles: imageSettings.styleProfiles,
    });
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
      // All branches go to Recently deleted together (one deletedAt), so they come back together.
      const deletedAt = new Date().toISOString();
      for (const chat of await storage.listByGroup(req.params.groupId)) {
        if (deletesForGood(chat)) await removeChatCompletely(chat.id);
        else await moveChatToTrash(chat.id, deletedAt);
      }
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
          // Saved setup defaults may already have picked these; matching them is still untouched.
          personaId: z.string().nullable().optional(),
          personaCharacterId: z.string().nullable().optional(),
          characterIds: z
            .union([z.array(z.string()), z.string()])
            .nullable()
            .optional(),
          metadata: z.record(z.string(), z.unknown()),
        }),
      })
      .parse(req.body);
    return { deleted: await storage.removeEmptySetupChat(req.params.id, initialChat) };
  });

  const keepBranchNumbers = (groupId: string, excludeChatId?: string) =>
    keepGroupBranchNumbers(storage, groupId, excludeChatId);

  /** Removes a chat and everything hanging off it: scene pointers, running generations, partner link, Mari queue. */
  const removeChatCompletely = async (chatId: string) => {
    // If this is a scene chat, clean up the origin chat's scene pointer
    const chat = await storage.getById(chatId);
    // A deleted branch must not renumber the others (p5-25): their numbers are stored before it goes.
    if (chat?.groupId) await keepBranchNumbers(chat.groupId);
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
    activeGenerations?.get(chatId)?.abortController?.abort();
    activeGenerations?.delete(chatId);
    clearChatActivity(chatId);
    // Disconnect from partner chat before deleting
    await storage.disconnectChat(chatId);
    await storage.remove(chatId);
    // A Mari chat can be deleted here too (the chat list). Best effort, like her own delete route.
    await deletePendingForChat(chatId).catch((err) =>
      logger.warn(err, "[professor-mari] Could not delete the queued messages for chat %s", chatId),
    );
    if (scenePackageOrigin)
      await releaseScenePackageOrigin(scenePackageOrigin, {
        kind: "deleted",
        sceneChatId: chatId,
        data: scenePackageData,
      });
  };

  /**
   * Moves a chat to Recently deleted (QC panel 4 #1): it leaves every list, its generation and scheduled activity
   * stop, and a scene it hosted lets its origin chat go, but its messages and everything else are kept, so it can be
   * restored within the retention period. A partner chat stops pointing at it; the link comes back on restore.
   */
  const moveChatToTrash = async (chatId: string, deletedAt = new Date().toISOString()) => {
    const chat = await storage.getById(chatId);
    if (!chat || chat.deletedAt) return;
    if (chat.groupId) await keepBranchNumbers(chat.groupId);
    const meta = parseExtra(chat.metadata) as Record<string, unknown>;
    const originId = meta.sceneOriginChatId;
    if (typeof originId === "string" && originId) {
      // Only if the origin still points at this scene; patched through the queue so a concurrent write isn't lost.
      await storage.patchMetadata(originId, (current) => {
        if (current.activeSceneChatId !== chatId) return {};
        return { activeSceneChatId: undefined, sceneBusyCharIds: undefined };
      });
    }
    const activeGenerations = (
      app as unknown as {
        activeGenerations?: Map<string, { abortController?: AbortController }>;
      }
    ).activeGenerations;
    activeGenerations?.get(chatId)?.abortController?.abort();
    activeGenerations?.delete(chatId);
    clearChatActivity(chatId);
    await storage.trash([chatId], deletedAt);
    await deletePendingForChat(chatId).catch((err) =>
      logger.warn(err, "[professor-mari] Could not delete the queued messages for chat %s", chatId),
    );
  };

  /**
   * Deleted for good rather than trashed: Professor Mari's own chats (never in the chat list or its trash) and a
   * scene still in progress (ending it hands the scene back to where it came from, which needs it gone).
   */
  const deletesForGood = (chat: { metadata?: unknown }) =>
    shouldHideProfessorMariChat(chat) ||
    (parseExtra(chat.metadata) as Record<string, unknown>).sceneStatus === "active";

  // Delete chat: it goes to Recently deleted (see moveChatToTrash). Removing it for good is the trash's own route.
  app.delete<{ Params: { id: string }; Querystring: { force?: string } }>(
    "/:id",
    { preHandler: waitForScenePackage },
    async (req, reply) => {
      const force = req.query.force === "true" || req.query.force === "1";
      const guard = await storage.canDeleteChat(req.params.id, { force });
      if (!guard.allowed) {
        return reply.status(409).send({ error: guard.reason });
      }
      const chat = await storage.getById(req.params.id);
      if (chat && deletesForGood(chat)) await removeChatCompletely(req.params.id);
      else await moveChatToTrash(req.params.id);
      return reply.status(204).send();
    },
  );

  // ── Recently deleted chats ──

  app.get("/trash", async () => {
    const rows = await storage.listTrashed();
    return rows
      .filter((chat) => !shouldHideProfessorMariChat(chat))
      .map((chat) => ({ ...normalizeChatForResponse(chat), deletedAt: chat.deletedAt }));
  });

  app.post<{ Params: { id: string } }>("/trash/:id/restore", async (req, reply) => {
    const restored = await storage.restoreTrashed(req.params.id);
    if (restored.length === 0) return reply.status(404).send({ error: "That chat is not in Recently deleted." });
    return { restored };
  });

  app.delete<{ Params: { id: string } }>("/trash/:id", async (req, reply) => {
    const purged = await storage.purgeTrashed(req.params.id);
    if (purged.length === 0) return reply.status(404).send({ error: "That chat is not in Recently deleted." });
    return { purged };
  });

  app.delete("/trash", async () => {
    let purged = 0;
    for (const chat of await storage.listTrashed()) {
      if (shouldHideProfessorMariChat(chat)) continue;
      await storage.remove(chat.id);
      purged += 1;
    }
    return { purged };
  });

  // A New chat whose setup never finished (closed, left, reloaded, or a Create world that failed) is a draft:
  // it is removed, game and all. Anything the player wrote, or a game that was built, keeps it, and the draft
  // mark is dropped so it is never asked again.
  app.post<{ Params: { id: string }; Body: { explicit?: boolean } | undefined }>(
    "/:id/discard-unfinished-setup",
    async (req) => {
      // A draft kept for later ("Setup not finished"), or one its setup marked as having choices, is only ever
      // discarded on purpose, from its own setup, which says so with `explicit`. Leaving a draft (or another
      // window's cleanup) never removes one.
      const explicit = req.body?.explicit === true;
      const outcome = await storage.removeUnfinishedSetupChat(req.params.id, { explicit });
      if (outcome === "kept") {
        // Something worth keeping: it is a real chat now, so it is never asked about or hidden as a draft again.
        await storage.patchMetadata(req.params.id, { setupPending: null, setupUnfinished: null, setupHasInput: null });
        return { deleted: false };
      }
      if (outcome === "none") return { deleted: false };
      const activeGenerations = (
        app as unknown as {
          activeGenerations?: Map<string, { abortController?: AbortController }>;
        }
      ).activeGenerations;
      activeGenerations?.get(req.params.id)?.abortController?.abort();
      activeGenerations?.delete(req.params.id);
      clearChatActivity(req.params.id);
      await deletePendingForChat(req.params.id).catch((err) =>
        logger.warn(err, "[professor-mari] Could not delete the queued messages for chat %s", req.params.id),
      );
      return { deleted: true };
    },
  );

  // ── Messages ──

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

  // A queued reply may no longer be in the client's loaded transcript window.
  app.get<{ Params: { chatId: string; messageId: string } }>("/:chatId/messages/:messageId", async (req, reply) => {
    const row = await storage.getMessage(req.params.messageId);
    if (!row || row.chatId !== req.params.chatId) return notFound(reply, "Message not found");
    return withoutPromptOnlyExtra([row])[0];
  });

  // Total message count for a chat (lightweight, for absolute numbering)
  app.get<{ Params: { id: string } }>("/:id/message-count", async (req) => {
    return { count: await storage.countMessages(req.params.id) };
  });

  // Tokens this chat used (Chat settings > Usage): its saved replies, every swipe, and its agents' runs.
  app.get<{ Params: { id: string } }>("/:id/usage", async (req, reply): Promise<ChatUsageSummary | void> => {
    const chat = await storage.getById(req.params.id);
    if (!chat || isHomeProfessorMariChat(chat)) return notFound(reply, "Chat not found");
    const messages = await storage.listMessages(chat.id);
    const [swipesByMessage, agentRuns] = await Promise.all([
      storage.getSwipesByMessageId(messages.map((message) => message.id)),
      createAgentsStorage(app.db).listRunTokensForChat(chat.id),
    ]);
    return summarizeChatUsage({ messages, swipesByMessage, agentRuns });
  });

  // How many messages a tracker backfill can read (#11942): from the start marker, without the ones hidden from the AI.
  app.get<{ Params: { id: string } }>("/:id/tracker-backfill/message-count", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    return { count: trackerBackfillMessages(await storage.listMessages(chat.id), chat.mode).length };
  });

  // Older Roleplay messages no summary covers yet, which the next prompt still sends past the recent tail (#8831).
  app.get<{ Params: { id: string } }>("/:id/summary-backlog", async (req, reply) => {
    return answerChatRequest(reply, () => chatSummaryBacklog(storage, req.params.id));
  });

  // List memory-recall chunks for this chat only.
  /**
   * Which model embeds this chat's memories. `ownSearch` is Marinara's own small English search model, used when
   * no Embeddings default or chat/connection embedding setting applies; the client then checks the memories'
   * language and suggests the multilingual built-in model.
   */
  app.get<{ Params: { id: string } }>("/:id/memories/embedding-source", async (req, reply) => {
    return answerChatRequest(reply, () => memoryRecallEmbeddingSource(app.db, storage, req.params.id));
  });

  app.get<{ Params: { id: string } }>("/:id/summaries/vector-status", async (req, reply) => {
    return answerChatRequest(reply, () => summaryVectorStatus(app.db, storage, req.params.id));
  });

  // The summaries the latest reply used, for Active context (#11136).
  app.get<{ Params: { id: string } }>("/:id/summaries/active", async (req, reply) => {
    return answerChatRequest(reply, () => chatSummaryActiveContext(storage, req.params.id));
  });

  app.post<{ Params: { id: string }; Body: { onlyMissing?: boolean } }>(
    "/:id/summaries/vectorize",
    async (req, reply) => {
      return answerChatRequest(reply, () => vectorizeChatSummaries(app.db, storage, req.params.id, req.body));
    },
  );

  app.get<{ Params: { id: string } }>("/:id/memories", async (req, reply) => {
    return answerChatRequest(reply, () => listChatMemoryChunks(app.db, storage, req.params.id));
  });

  // Export memory-recall chunks for this chat so they can be imported into another chat.
  app.get<{ Params: { id: string } }>("/:id/memories/export", async (req, reply) => {
    return answerChatRequest(reply, async () => {
      const { envelope, filename } = await exportChatMemoryRecall(app.db, storage, req.params.id);
      return reply
        .header("Content-Type", "application/json")
        .header("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`)
        .send(envelope);
    });
  });

  // Import exported memory-recall chunks into this chat. Imported rows are retargeted to this chat.
  app.post<{ Params: { id: string }; Querystring: { replace?: string } }>(
    "/:id/memories/import",
    { bodyLimit: MEMORY_RECALL_IMPORT_BODY_LIMIT_BYTES },
    async (req, reply) => {
      return answerChatRequest(reply, () =>
        importChatMemoryRecall(app.db, storage, req.params.id, req.body, req.query),
      );
    },
  );

  // Rebuild memory-recall chunks for this chat from the current message log.
  app.post<{ Params: { id: string } }>("/:id/memories/refresh", async (req, reply) => {
    return answerChatRequest(reply, () => refreshChatMemoryRecall(app.db, storage, req.params.id));
  });

  app.delete<{ Params: { id: string } }>("/:id/memories", async (req, reply) => {
    return answerChatRequest(reply, async () => {
      await clearChatMemoryRecall(app.db, storage, req.params.id);
      return reply.status(204).send();
    });
  });

  app.delete<{ Params: { id: string; memoryId: string } }>("/:id/memories/:memoryId", async (req, reply) => {
    return answerChatRequest(reply, async () => {
      await deleteChatMemoryChunk(app.db, storage, req.params.id, req.params.memoryId);
      return reply.status(204).send();
    });
  });

  const hasMariRunFields = (extra: Record<string, unknown>) =>
    ["mariPresetId", "mariEditRevision", "mariFailedReplacement", "mariRunStartedAt"].some((key) =>
      Object.hasOwn(extra, key),
    );

  app.post<{ Params: { id: string } }>("/:id/messages", async (req, reply) => {
    const input = createMessageSchema.parse({ ...(req.body as Record<string, unknown>), chatId: req.params.id });
    if (hasMariRunFields(parseExtra(input.extra))) {
      return reply.status(400).send({ error: "Professor Mari manages her own run metadata." });
    }
    const body = req.body as Record<string, unknown>;
    const created = await withChatMetadataPatchQueue(req.params.id, async () => {
      assertSoloGameSettled(parseChatMetadata((await storage.getById(req.params.id))?.metadata));
      return storage.createMessage(
        input,
        normalizeTimestampOverrides({
          createdAt: body.createdAt,
          updatedAt: body.updatedAt,
        }),
      );
    });
    if (created?.id && input.role === "user") {
      const { chat, saved } = await withAvatarFileLifecycleLock(async () => {
        const chat = await storage.getById(req.params.id);
        const personaSnapshot = await buildPersonaSnapshotForChat(app.db, chat);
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
    assertRoomRepliesRemovable(parseChatMetadata(chat?.metadata), [message.id]);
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
    assertRoomRepliesRemovable(parseChatMetadata(chat?.metadata), ids);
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
    if (chat.mode === "game") return reply.status(409).send({ error: "Messages cannot be restored in Game mode." });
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
  app.patch<{ Params: { chatId: string; messageId: string } }>(
    "/:chatId/messages/:messageId",
    { config: { rateLimit: MESSAGE_EDIT_RATE_LIMIT } },
    async (req, reply) => {
      const { content, mariPresetId, mariReplyIds } = req.body as {
        content: string;
        mariPresetId?: unknown;
        mariReplyIds?: unknown;
      };
      if (typeof content !== "string") return reply.status(400).send({ error: "content is required" });
      const preset = MARI_PRESET_IDS.find((id) => id === mariPresetId);
      if (mariPresetId !== undefined && !preset)
        return reply.status(400).send({ error: "Unknown Professor Mari preset" });
      const replies = mariReplyIdsSchema.optional().safeParse(mariReplyIds);
      if (!replies.success || (replies.data && !preset))
        return reply.status(400).send({ error: "Invalid Professor Mari replies" });
      if (preset) {
        if (!requirePrivilegedAccess(req, reply, { feature: "Professor Mari workspace" })) return;
        const chat = await storage.getById(req.params.chatId);
        const message = await storage.getMessage(req.params.messageId);
        if (!chat || !isHomeProfessorMariChat(chat) || message?.chatId !== chat.id || message.role !== "user") {
          return notFound(reply, "Professor Mari message not found");
        }
      }
      const updated = await storage.updateMessageContent(req.params.messageId, content, {
        authored: true,
        mariPresetId: preset,
        mariReplyIds: replies.data,
      });
      if (!updated && replies.data)
        return reply.status(409).send({ error: "The Professor Mari turn changed before the edit was saved." });
      if (!updated) return notFound(reply, "Message not found");
      // An edited /dm reply edits its "Text from" card in the story too.
      if (updated.role === "assistant") {
        const syncedStoryChatId = await syncReplyCardToShownSwipe(req.params.chatId, req.params.messageId);
        if (syncedStoryChatId) return { ...updated, syncedStoryChatId };
      }
      return updated;
    },
  );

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
        if (hasMariRunFields(partial)) {
          return reply.status(400).send({ error: "Professor Mari manages her own run metadata." });
        }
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
      const targetSnapshot = await buildPersonaSnapshotForChat(app.db, chat);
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

  // Change who said one saved reply of a group chat (#11891). Its text, swipes, reasoning and time stay as they are.
  app.post<{ Params: { chatId: string; messageId: string } }>(
    "/:chatId/messages/:messageId/speaker",
    async (req, reply) => {
      const parsed = changeMessageSpeakerSchema.safeParse(req.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: parsed.error.issues[0]?.message ?? "Invalid request body" });
      }
      const { characterId } = parsed.data;
      return withChatMetadataPatchQueue(req.params.chatId, async () => {
        const chat = await storage.getById(req.params.chatId);
        if (!chat) return notFound(reply, "Chat not found");
        const message = await storage.getMessage(req.params.messageId);
        if (!message || message.chatId !== req.params.chatId) return notFound(reply, "Message not found");
        if (message.role !== "assistant" && message.role !== "narrator") {
          return reply.status(400).send({ error: "Only a character's or the Narrator's message can change speaker." });
        }
        const chatCharacterIds = resolveChatCharacterIds(chat.characterIds);
        if (chat.mode === "game" || chatCharacterIds.length < 2) {
          return reply.status(400).send({ error: "Only a group chat's messages can change speaker." });
        }
        if (characterId === null && chat.mode !== "roleplay") {
          return reply.status(400).send({ error: "Only a Roleplay message can belong to the Narrator." });
        }
        if (characterId !== null && !chatCharacterIds.includes(characterId)) {
          return reply.status(400).send({ error: "This character is not in the chat." });
        }
        // A narrator row (a scene's description, a dice roll) is the Narrator's already.
        if (characterId === null && message.role === "narrator") return message;
        const character = characterId === null ? null : await createCharactersStorage(app.db).getById(characterId);
        if (characterId !== null && !character) return notFound(reply, "Character not found");
        const updated = await storage.setMessageSpeaker(
          req.params.messageId,
          characterId && character
            ? { characterId, characterName: readCharacterNameFromRow(character) || "Character" }
            : null,
        );
        if (!updated) return notFound(reply, "Message not found");
        // The reply to a player's /dm names its writer on the story's "Text from" card.
        const syncedStoryChatId = await syncReplyCardToShownSwipe(req.params.chatId, req.params.messageId);
        return syncedStoryChatId ? { ...updated, syncedStoryChatId } : updated;
      });
    },
  );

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
      const { trackerNpcPortraits } = parseChatMetadata(chat.metadata);
      for (const char of charsNeedingAvatar) {
        const name = char.name as string;
        // 1. Try matching a known character card by name
        const knownAvatar = nameToAvatar.get(normalizeTextForMatch(name));
        if (knownAvatar) {
          char.avatarPath = knownAvatar;
          continue;
        }
        // 2. Try loading a stored NPC avatar from disk
        const portrait = storedTrackerPortrait(req.params.id, name, trackerNpcPortraits);
        if (portrait) char.avatarPath = portrait;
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

  app.patch<{ Params: { id: string } }>("/:id/game-state", { preHandler: waitForChatWorldMaps }, async (req, reply) => {
    return withChatMetadataPatchQueue(req.params.id, () => updateGameState(req, reply));
  });

  // Bring the bars and custom fields of the chat's cards into the trackers it shows (#11941). Saved as a hand edit,
  // like the State editor's, so a regenerated reply keeps it.
  app.post<{ Params: { id: string } }>(
    "/:id/game-state/sync-from-cards",
    { preHandler: waitForChatWorldMaps },
    async (req, reply) => {
      return withChatMetadataPatchQueue(req.params.id, async () => {
        const chat = await storage.getById(req.params.id);
        if (!chat) return notFound(reply, "Chat not found");
        const { createGameStateStorage } = await import("../services/storage/game-state.storage.js");
        const row = await createGameStateStorage(app.db).getForGeneration(req.params.id, {
          preferLatestVisible: true,
          visibleAnchor: resolveVisibleGameStateAnchor(await storage.listMessages(req.params.id)),
        });
        // Without a saved state the chat still starts from the cards by itself.
        if (!row) return { added: [], updated: [] };
        const { fields, added, updated } = await resolveTrackerCardSync(app.db, chat, row);
        if (Object.keys(fields).length > 0) {
          const target = row.messageId ? { messageId: row.messageId, swipeIndex: row.swipeIndex } : {};
          const body = { ...fields, ...target, manual: true };
          await updateGameState({ params: req.params, body }, reply, { keepBarValues: true });
          if (reply.sent) return reply;
        }
        return { added, updated };
      });
    },
  );

  async function updateGameState(
    req: { params: { id: string }; body: unknown },
    reply: FastifyReply,
    // "Sync from card" has bounded the values itself, and left the locked ones as they are.
    { keepBarValues = false } = {},
  ) {
    const { createGameStateStorage } = await import("../services/storage/game-state.storage.js");
    const gameStateStore = createGameStateStorage(app.db);
    const body = req.body as Record<string, unknown>;
    const manual = body.manual === true;
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    assertSoloGameSettled(parseChatMetadata(chat.metadata));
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
        logger.debug("[game-state] Ignored location patch because spatial context is authoritative");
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
    // Agent suite editor could persist rows the agent itself could never produce.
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
    if (fields.personaStats?.length && !keepBarValues) {
      // What the card defines stays on the card; here it only bounds the value.
      const identity = await resolveChatUserIdentity(createCharactersStorage(app.db), chat);
      const bars = configuredPersonaStatBars(identity?.personaStats);
      fields.personaStats = (fields.personaStats as PersonaStatBar[]).map((row) =>
        personaStatRow(clampEditedPersonaStat(row, findPersonaStatBar(bars, row.name))),
      );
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
    const portraitPicks = manual ? body.npcPortraitPicks : null;
    if (Array.isArray(portraitPicks)) {
      await storage.patchMetadata(
        req.params.id,
        (current) => ({
          trackerNpcPortraits: mergeTrackerPortraitPicks(req.params.id, current.trackerNpcPortraits, portraitPicks),
        }),
        { metadataQueueHeld: true, touchUpdatedAt: false },
      );
    }
    // The row stores live sheet state as JSON text; callers get the same object the GET returns.
    return projectGameSnapshotLocation(
      {
        ...updated,
        rulesetLive: parseStoredRulesetLive(updated.rulesetLive),
        rulesetClocks: parseStoredRulesetClocks(updated.rulesetClocks),
      },
      ownerSpatialProjection,
    );
  }

  app.delete<{ Params: { id: string } }>("/:id/game-state", async (req, reply) => {
    const { createGameStateStorage } = await import("../services/storage/game-state.storage.js");
    const gameStateStore = createGameStateStorage(app.db);
    await withChatMetadataPatchQueue(req.params.id, async () => {
      assertRoomGameSettled(parseChatMetadata((await storage.getById(req.params.id))?.metadata));
      await gameStateStore.deleteForChat(req.params.id);
    });
    return reply.status(204).send();
  });

  // Peek prompt — return an exact saved turn prompt when available, otherwise
  // assemble the prompt for this chat as if generating right now. `current`
  // skips the saved prompt: it was sent before that turn's summary ran (#8831).
  app.post<{ Params: { id: string }; Body: PeekPromptBody }>("/:id/peek-prompt", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (chat && (await waitForChatPackages(app.db, chat, clientGoneSignal(reply))) === false) return reply.hijack();
    return answerChatRequest(reply, () =>
      peekChatPrompt(app.db, storage, req.params.id, req.body, (chatId, options) =>
        forwardPromptPreview(app, req, { chatId, ...options }),
      ),
    );
  });

  // Swipes

  app.get<{ Params: { chatId: string; messageId: string } }>("/:chatId/messages/:messageId/swipes", async (req) => {
    return storage.getSwipes(req.params.messageId);
  });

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

  app.post<{
    Body: {
      chatIds?: string[];
      format?: string;
      scope?: "selected" | "all";
      includeReasoning?: boolean | string;
      includePrivateNotes?: boolean | string;
    };
  }>("/export/bulk", { preHandler: waitForWorldMaps }, async (req, reply) => {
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
        const serialized = await serializeChatTranscript(app.db, storage, chat, format, {
          includeReasoning,
          includePrivateNotes,
        });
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
  }>("/:id/export", { preHandler: waitForWorldMaps }, async (req, reply) => {
    return answerChatRequest(reply, async () => {
      const { serialized, filename } = await exportChatTranscript(app.db, storage, req.params.id, req.query);
      return reply
        .header("Content-Type", serialized.contentType)
        .header("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`)
        .send(serialized.content);
    });
  });

  // Branch (duplicate)

  app.post<{ Params: { id: string } }>("/:id/branch", { preHandler: waitForChatBranchPackages }, async (req, reply) => {
    return answerChatRequest(reply, () => branchChat(app.db, storage, req.params.id, req.body));
  });

  app.get<{ Params: { id: string } }>("/:id/summary-entries/stale", async (req, reply) => {
    return answerChatRequest(reply, () => staleSummaryEntryIds(storage, req.params.id));
  });

  app.post<{ Params: { id: string; entryId: string } }>(
    "/:id/summary-entries/:entryId/resummarize",
    async (req, reply) => {
      const signal = createChatSummaryAbortTracker(reply);
      return answerChatRequest(reply, async () => {
        const result = await resummarizeSummaryEntry(
          app.db,
          storage,
          req.params.id,
          req.params.entryId,
          req.body,
          signal,
        );
        return result ?? reply;
      });
    },
  );

  // Generate Summary
  // Calls the LLM to produce a rolling summary from the chat history,
  // saves it into chatMetadata.summary, and returns it.
  // Model resolution: default-for-agents → chat connection.
  app.post<{ Params: { id: string } }>("/:id/generate-summary", async (req, reply) => {
    const chat = await storage.getById(req.params.id);
    if (!chat) return notFound(reply, "Chat not found");
    const signal = createChatSummaryAbortTracker(reply);
    return answerChatRequest(reply, async () => {
      const result = await generateChatSummary(app.db, storage, chat, req.body, signal);
      return result ?? reply;
    });
  });
}
