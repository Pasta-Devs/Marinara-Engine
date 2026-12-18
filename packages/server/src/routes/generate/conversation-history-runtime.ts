import type { DaySummaryEntry, WeekSummaryEntry, WrapFormat } from "@marinara-engine/shared";
import {
  normalizeSummaryTailMessages,
  normalizeTextForMatch,
  stripLeadingMessageTimestamps,
} from "@marinara-engine/shared";

import { logger } from "../../lib/logger.js";
import {
  calibrateLorebookSimilarity,
  cosineSimilarity,
  lorebookSimilarityBaseline,
} from "../../services/lorebook/embeddings.js";
import { embedMemoryRecallTexts, type MemoryRecallEmbeddingOptions } from "../../services/memory-recall.js";
import { embedSummaryDocuments } from "../../services/generation/summary-document-embeddings.js";
import { normalizeSemanticSummaryRetrievalSettings } from "@marinara-engine/shared";
import {
  formatConversationDateKey,
  generateMissingConversationSummaries,
  normalizeDaySummaries,
  normalizeWeekSummaries,
  parseConversationDateKey,
} from "../../services/conversation/auto-summary.service.js";
import { stripConversationPromptTimestamps } from "../../services/conversation/transcript-sanitize.js";
import {
  formatConversationSendTimePrefix,
  formatZonedConversationDate,
  formatZonedConversationTime,
  isSameZonedLogicalDay,
} from "../../services/conversation/timezone.js";
import { formatConversationPromptTurn } from "../../services/generation/generation-text-utils.js";
import type { GenerationPromptMessage } from "../../services/generation/prompt-message-scope.js";
import {
  withConnectionFallbackProvider,
  type FallbackConnection,
} from "../../services/llm/connection-fallback-provider.js";
import type { BaseLLMProvider } from "../../services/llm/base-provider.js";
import { createLLMProvider } from "../../services/llm/provider-registry.js";
import { wrapContent } from "../../services/prompt/format-engine.js";
import { annotateContentWithReactions, REACTION_ANNOTATION_CONTENT_CAP } from "./conversation-custom-assets.js";
import {
  formatConversationDateHistoryMessages,
  formatConversationSummaryHistoryBlock,
} from "./conversation-prompt-formatting.js";
import { parseExtra, readPersonaSnapshotName } from "./generate-route-utils.js";

type ConversationHistoryMessage = {
  id?: unknown;
  role?: string | null;
  content?: unknown;
  characterId?: unknown;
  createdAt?: unknown;
  extra?: unknown;
};

/** A room message keeps the persona who wrote it, even after they change character or leave. */
function roomPlayerName(message: ConversationHistoryMessage) {
  if (message.role !== "user") return null;
  const extra = parseExtra(message.extra);
  return extra.multiplayer ? readPersonaSnapshotName(extra) : null;
}

type ConversationHistoryCharacterStore = {
  getById(id: string): Promise<{ data?: unknown } | null>;
};

type ConversationHistoryChatsStore = {
  patchMetadata(
    chatId: string,
    updater: (freshMeta: Record<string, unknown>) => Record<string, unknown>,
  ): Promise<unknown>;
};

type ConversationSummaryConnection = {
  provider: string;
  apiKey: string;
  model: string;
  maxContext?: number | null;
  openrouterProvider?: string | null;
  maxTokensOverride?: number | null;
  claudeFastMode?: string | null;
  treatAsLocalEndpoint?: string | null;
  defaultParameters?: unknown;
};

type BucketMsg = { role: string; content: string; author: string; ts: Date };
type Bucket = { date: string; msgs: BucketMsg[] };

const SEMANTIC_SUMMARY_CALIBRATION_TEXTS = [
  "A recipe explains how to bake a loaf of bread.",
  "A spacecraft studies distant galaxies and nebulae.",
  "A city council reviews municipal zoning regulations.",
] as const;

function buildConversationSummaryRetrievalQuery(messages: ConversationHistoryMessage[]): string {
  return messages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .slice(-4)
    .map((message) => (typeof message.content === "string" ? message.content.trim() : ""))
    .filter(Boolean)
    .join("\n");
}

/** Bound old summary context while keeping the newest weeks available without retrieval. */
export async function selectConversationSummariesForPrompt(args: {
  daySummaries: Record<string, DaySummaryEntry>;
  weekSummaries: Record<string, WeekSummaryEntry>;
  query: string;
  enabled: boolean;
  vectorizerAvailable: boolean;
  settings?: unknown;
  embeddingOptions?: MemoryRecallEmbeddingOptions;
}): Promise<{
  daySummaries: Record<string, DaySummaryEntry>;
  weekSummaries: Record<string, WeekSummaryEntry>;
  semanticApplied: boolean;
}> {
  const fallback = { daySummaries: args.daySummaries, weekSummaries: args.weekSummaries, semanticApplied: false };
  const sortedWeekKeys = Object.keys(args.weekSummaries).sort(
    (left, right) => parseConversationDateKey(left).getTime() - parseConversationDateKey(right).getTime(),
  );
  const settings = normalizeSemanticSummaryRetrievalSettings(args.settings);
  if (
    !args.enabled ||
    !args.vectorizerAvailable ||
    !args.query.trim() ||
    sortedWeekKeys.length <= settings.semanticSummaryRecentCount
  ) {
    return fallback;
  }

  const recentKeys = sortedWeekKeys.slice(Math.max(0, sortedWeekKeys.length - settings.semanticSummaryRecentCount));
  const olderKeys = sortedWeekKeys.slice(0, Math.max(0, sortedWeekKeys.length - settings.semanticSummaryRecentCount));
  if (settings.semanticSummaryOlderCount === 0) {
    const selectedKeys = new Set(recentKeys);
    return {
      daySummaries: args.daySummaries,
      weekSummaries: Object.fromEntries(
        sortedWeekKeys.filter((key) => selectedKeys.has(key)).map((key) => [key, args.weekSummaries[key]!]),
      ),
      semanticApplied: true,
    };
  }
  try {
    const [queryEmbeddings, summaryEmbeddings] = await Promise.all([
      embedMemoryRecallTexts([args.query, ...SEMANTIC_SUMMARY_CALIBRATION_TEXTS], {
        ...(args.embeddingOptions ?? {}),
        inputType: "query",
      }),
      embedSummaryDocuments(
        olderKeys.map((key) => {
          const entry = args.weekSummaries[key]!;
          return [`Week of ${key}`, entry.summary, ...entry.keyDetails].filter(Boolean).join("\n");
        }),
        args.embeddingOptions ?? {},
      ),
    ]);
    const queryEmbedding = queryEmbeddings[0];
    if (!queryEmbedding?.length || summaryEmbeddings.length !== olderKeys.length) return fallback;
    if (summaryEmbeddings.some((embedding) => embedding.length !== queryEmbedding.length)) {
      const refreshed = await embedSummaryDocuments(
        olderKeys.map((key) => {
          const entry = args.weekSummaries[key]!;
          return [`Week of ${key}`, entry.summary, ...entry.keyDetails].filter(Boolean).join("\n");
        }),
        args.embeddingOptions ?? {},
        queryEmbedding.length,
      );
      if (refreshed.length !== olderKeys.length) return fallback;
      summaryEmbeddings.splice(0, summaryEmbeddings.length, ...refreshed);
    }
    const baseline = lorebookSimilarityBaseline(queryEmbeddings.slice(1));
    const relevantOlderKeys = olderKeys
      .map((key, index) => {
        const embedding = summaryEmbeddings[index];
        if (!embedding || embedding.length !== queryEmbedding.length) return null;
        return {
          key,
          similarity: calibrateLorebookSimilarity(cosineSimilarity(queryEmbedding, embedding), baseline),
        };
      })
      .filter((match): match is { key: string; similarity: number } => match !== null)
      .filter((match) => match.similarity >= settings.semanticSummaryMinSimilarity)
      .sort((left, right) => right.similarity - left.similarity)
      .slice(0, settings.semanticSummaryOlderCount)
      .map((match) => match.key);
    const selectedKeys = new Set([...recentKeys, ...relevantOlderKeys]);
    return {
      daySummaries: args.daySummaries,
      weekSummaries: Object.fromEntries(
        sortedWeekKeys.filter((key) => selectedKeys.has(key)).map((key) => [key, args.weekSummaries[key]!]),
      ),
      semanticApplied: true,
    };
  } catch (error) {
    logger.warn(error, "[conversation-summary] Semantic retrieval failed; keeping all summaries in context");
    return fallback;
  }
}

export type ConversationMembershipHistoryEvent = "joined" | "left";

export function resolveConversationMembershipHistoryEvent(
  message: ConversationHistoryMessage | null | undefined,
): ConversationMembershipHistoryEvent | null {
  if (!message) return null;
  const taggedEvent = parseExtra(message.extra).conversationMembershipEvent;
  if (taggedEvent === "joined" || taggedEvent === "left") return taggedEvent;
  if (message.role !== "system" && message.role !== "narrator") return null;
  const content = typeof message.content === "string" ? message.content.trim() : "";
  const legacyMatch = content.match(/\bhas (joined|left) the chat\.\s*$/u);
  return legacyMatch?.[1] === "joined" || legacyMatch?.[1] === "left" ? legacyMatch[1] : null;
}

/**
 * The prompt line for a Roleplay DM context row (#10820): the Roleplay message a DM answered, labelled so the model
 * doesn't read it as something the user wrote in this chat. Null for every other message.
 */
export function roleplayDmContextPromptLine(
  message: ConversationHistoryMessage | null | undefined,
  personaName: string,
  /** The row's prompt text after prompt-only regexes; the stored row only identifies the context. */
  preparedContent?: unknown,
): string | null {
  if (message?.role !== "system") return null;
  const context = parseExtra(message.extra).roleplayDmContext as
    { sourceChatName?: unknown; sourceRole?: unknown } | null | undefined;
  if (!context || typeof context !== "object") return null;
  const text = stripConversationPromptTimestamps(
    String(typeof preparedContent === "string" ? preparedContent : (message.content ?? "")),
  ).trim();
  if (!text) return null;
  const roleplay = typeof context.sourceChatName === "string" && context.sourceChatName.trim();
  const source = roleplay ? `the roleplay "${roleplay}"` : "the roleplay";
  // Rows from before sourceRole all came from the narrator's dm, whose source is the player's own message.
  const author = context.sourceRole === "assistant" ? "The story there:" : `${personaName} wrote there:`;
  return `(Context from ${source}, not a message in this chat. ${author} ${text})`;
}

/**
 * The prompt line for a persisted Conversation chat-game result row (#10864): keeps the deterministic outcome
 * (and final board/score summary) in chronological chat history rather than letting it vanish when the board closes.
 */
export function turnGameResultPromptLine(
  message: ConversationHistoryMessage | null | undefined,
  preparedContent?: unknown,
): string | null {
  if (message?.role !== "system") return null;
  const result = parseExtra(message.extra).turnGameResult as
    { gameLabel?: unknown; gameType?: unknown; status?: unknown } | null | undefined;
  if (!result || typeof result !== "object") return null;
  const text = stripConversationPromptTimestamps(
    String(typeof preparedContent === "string" ? preparedContent : (message.content ?? "")),
  ).trim();
  if (!text) return null;
  const label =
    (typeof result.gameLabel === "string" && result.gameLabel.trim()) ||
    (typeof result.gameType === "string" && result.gameType.trim()) ||
    "Chat game";
  const prefix = result.status === "resigned" ? `Chat game ended early — ${label}` : `Chat game result — ${label}`;
  return text.includes("\n") ? `(${prefix})\n${text}` : `(${prefix}: ${text})`;
}

function hasTaggedConversationMembershipEvent(message: ConversationHistoryMessage | null | undefined): boolean {
  const taggedEvent = parseExtra(message?.extra).conversationMembershipEvent;
  return taggedEvent === "joined" || taggedEvent === "left";
}

export async function prepareConversationPromptHistory(args: {
  finalMessages: GenerationPromptMessage[];
  chatMessages: ConversationHistoryMessage[];
  scopedMessages: ConversationHistoryMessage[];
  regenerateMessageId?: string | null;
  chatMeta: Record<string, unknown>;
  chatId: string;
  chats: ConversationHistoryChatsStore;
  chars: ConversationHistoryCharacterStore;
  characterIds: string[];
  allCharacterIds: string[];
  convoCharInfo: Array<{ name: string }>;
  convoCharNames: string[];
  personaName: string;
  nowInstant: Date;
  promptTimeZone?: string;
  wrapFormat: WrapFormat;
  connection: ConversationSummaryConnection;
  connectionId: string;
  baseUrl: string;
  fallbackConnection?: FallbackConnection | null;
  fallbackBaseUrl?: string;
  summaryEmbeddingOptions?: MemoryRecallEmbeddingOptions;
  summaryVectorizerAvailable?: boolean;
  /** Build a separate LTM input without changing the main prompt's provenance. */
  includeRecallHistory?: boolean;
  /**
   * Prompt preview (Inspect): lay the history out exactly as a send does, but with the day and week summaries already
   * saved. It writes summaries nothing, calls no model and saves nothing.
   */
  previewOnly?: boolean;
}): Promise<{
  finalMessages: GenerationPromptMessage[];
  importantMemoryBlock: string | null;
  recallHistoryMessages?: GenerationPromptMessage[];
}> {
  const rolloverHour = Math.max(
    0,
    Math.min(11, Math.floor((args.chatMeta.dayRolloverHour as number | undefined) ?? 4)),
  );
  const isSameDay = (ts: Date) => isSameZonedLogicalDay(ts, args.nowInstant, args.promptTimeZone, rolloverHour);
  const fmtDate = (ts: Date) => formatZonedConversationDate(ts, args.promptTimeZone, rolloverHour);
  const todayDateKey = fmtDate(args.nowInstant);
  const fmtTime = (ts: Date) => formatZonedConversationTime(ts, args.promptTimeZone);

  const charIdToName = new Map<string, string>();
  for (let ci = 0; ci < args.characterIds.length; ci++) {
    if (args.convoCharInfo[ci]) charIdToName.set(args.characterIds[ci]!, args.convoCharInfo[ci]!.name);
  }

  let finalMessages = await annotateConversationPromptReactions({
    finalMessages: args.finalMessages,
    chatMessages: args.chatMessages,
    charIdToName,
    allCharacterIds: args.allCharacterIds,
    chars: args.chars,
    personaName: args.personaName,
  });

  const historyBuckets = bucketConversationHistory({
    finalMessages,
    chatMessages: args.chatMessages,
    charIdToName,
    convoCharNames: args.convoCharNames,
    personaName: args.personaName,
    isSameDay,
    fmtDate,
    fmtTime,
  });
  const buckets = historyBuckets.buckets;

  const parseDateKey = parseConversationDateKey;
  const fmtDateKey = formatConversationDateKey;
  const unfilteredSummarySourceMessages = args.regenerateMessageId
    ? args.scopedMessages.filter((message) => message.id !== args.regenerateMessageId)
    : args.scopedMessages;
  const firstSummaryConversationTurnIndex = unfilteredSummarySourceMessages.findIndex(
    (message) => message.role === "user" || message.role === "assistant",
  );
  const summarySourceMessages = unfilteredSummarySourceMessages.filter(
    (message, index) =>
      !(
        resolveConversationMembershipHistoryEvent(message) !== null &&
        !hasTaggedConversationMembershipEvent(message) &&
        (firstSummaryConversationTurnIndex < 0 || index < firstSummaryConversationTurnIndex)
      ),
  );
  const summaryRun = args.previewOnly
    ? {
        daySummaries: normalizeDaySummaries(args.chatMeta.daySummaries),
        weekSummaries: normalizeWeekSummaries(args.chatMeta.weekSummaries),
      }
    : await generateAndSaveConversationSummaries(args, summarySourceMessages, charIdToName, rolloverHour);

  const allDaySummaries = summaryRun.daySummaries;
  const allWeekSummaries = summaryRun.weekSummaries;
  const selectedSummaries = await selectConversationSummariesForPrompt({
    daySummaries: allDaySummaries,
    weekSummaries: allWeekSummaries,
    query: buildConversationSummaryRetrievalQuery(summarySourceMessages),
    enabled: args.chatMeta.semanticSummaryRetrievalEnabled === true,
    vectorizerAvailable: args.summaryVectorizerAvailable === true,
    settings: args.chatMeta,
    embeddingOptions: args.summaryEmbeddingOptions,
  });
  const daySummaries = selectedSummaries.daySummaries;
  const weekSummaries = selectedSummaries.weekSummaries;
  const dayToWeek = new Map<string, string>();
  for (const weekKey of Object.keys(allWeekSummaries)) {
    const monday = parseDateKey(weekKey);
    for (let i = 0; i < 7; i++) {
      const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      dayToWeek.set(fmtDateKey(day), weekKey);
    }
  }

  const allKeyDetails = collectConversationKeyDetails({
    daySummaries: allDaySummaries,
    weekSummaries: allWeekSummaries,
    dayToWeek,
    parseDateKey,
    fmtDateKey,
  });

  const tailCount = normalizeSummaryTailMessages(args.chatMeta.summaryTailMessages);
  const tailEntries = collectConversationSummaryTail({
    buckets,
    tailCount,
    todayDateKey,
    daySummaries: allDaySummaries,
  });

  const recallHistoryMessages: GenerationPromptMessage[] | undefined = args.includeRecallHistory ? [] : undefined;
  finalMessages = flattenConversationHistoryBuckets({
    buckets,
    tailEntries,
    firstTodayIdx: historyBuckets.firstTodayIdx,
    daySummaries,
    weekSummaries,
    allDaySummaryKeys: new Set(Object.keys(allDaySummaries)),
    allWeekSummaryKeys: new Set(Object.keys(allWeekSummaries)),
    dayToWeek,
    parseDateKey,
    fmtDateKey,
    promptTimeZone: args.promptTimeZone,
    wrapFormat: args.wrapFormat,
    recallHistoryMessages,
  });

  const importantMemoryBlock = formatConversationImportantMemoryBlock(allKeyDetails, args.wrapFormat);
  return { finalMessages, importantMemoryBlock, ...(recallHistoryMessages ? { recallHistoryMessages } : {}) };
}

async function annotateConversationPromptReactions(args: {
  finalMessages: GenerationPromptMessage[];
  chatMessages: ConversationHistoryMessage[];
  charIdToName: Map<string, string>;
  allCharacterIds: string[];
  chars: ConversationHistoryCharacterStore;
  personaName: string;
}): Promise<GenerationPromptMessage[]> {
  const anyReactedMessage = args.chatMessages.some((message) => {
    const reactions = parseExtra(message.extra).reactions;
    return Array.isArray(reactions) && reactions.length > 0;
  });
  if (!anyReactedMessage) return args.finalMessages;

  const reactionNameById = new Map(args.charIdToName);
  const reactionSpeakersByNorm = new Map<string, string>();
  const addReactionSpeaker = (name: unknown) => {
    if (typeof name !== "string") return;
    const norm = normalizeTextForMatch(name);
    const canonical = name.replace(/\s+/g, " ").trim();
    if (norm && canonical && !reactionSpeakersByNorm.has(norm)) reactionSpeakersByNorm.set(norm, canonical);
  };
  for (const name of args.charIdToName.values()) addReactionSpeaker(name);
  const extraSpeakerIds = new Set<string>();
  for (const cid of args.allCharacterIds) if (!args.charIdToName.has(cid)) extraSpeakerIds.add(cid);
  for (const message of args.chatMessages) {
    const cid = message.characterId;
    if (typeof cid === "string" && cid && !args.charIdToName.has(cid)) extraSpeakerIds.add(cid);
  }
  for (const cid of extraSpeakerIds) {
    const row = await args.chars.getById(cid);
    if (!row) continue;
    try {
      const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
      const name = (data as { name?: unknown } | null)?.name;
      if (typeof name === "string" && name.trim()) {
        reactionNameById.set(cid, name);
        addReactionSpeaker(name);
      }
    } catch {
      // Malformed character data — skip; that speaker just won't be attributable.
    }
  }

  const rawMessagesById = new Map<string, ConversationHistoryMessage>();
  for (const message of args.chatMessages) {
    if (typeof message.id === "string") rawMessagesById.set(message.id, message);
  }

  const reactorDisplayName = (reactorId: string): string =>
    reactorId === "user" ? args.personaName : (args.charIdToName.get(reactorId) ?? "a character");
  return args.finalMessages.map((message) => {
    const promptMsgId = (message as { id?: unknown }).id;
    const raw = typeof promptMsgId === "string" ? rawMessagesById.get(promptMsgId) : undefined;
    if (!raw) return message;

    const rawContentStr = typeof raw.content === "string" ? raw.content : String(raw.content ?? "");
    return {
      ...message,
      content: annotateContentWithReactions(
        message.content,
        rawContentStr.length > REACTION_ANNOTATION_CONTENT_CAP
          ? rawContentStr
          : stripLeadingMessageTimestamps(rawContentStr),
        parseExtra(raw.extra).reactions,
        reactionSpeakersByNorm,
        reactorDisplayName,
        typeof raw.characterId === "string" ? (reactionNameById.get(raw.characterId) ?? null) : null,
      ),
    };
  });
}

function bucketConversationHistory(args: {
  finalMessages: GenerationPromptMessage[];
  chatMessages: ConversationHistoryMessage[];
  charIdToName: Map<string, string>;
  convoCharNames: string[];
  personaName: string;
  isSameDay: (date: Date) => boolean;
  fmtDate: (date: Date) => string;
  fmtTime: (date: Date) => string;
}): { buckets: Array<Bucket | GenerationPromptMessage>; firstTodayIdx: number | null } {
  const buckets: Array<Bucket | GenerationPromptMessage> = [];
  let currentBucket: Bucket | null = null;
  let firstTodayIdx: number | null = null;
  const firstConversationTurnIndex = args.chatMessages.findIndex(
    (message) => message.role === "user" || message.role === "assistant",
  );

  for (let i = 0; i < args.finalMessages.length; i++) {
    const raw = args.chatMessages[i];
    const gameResultLine = turnGameResultPromptLine(raw, args.finalMessages[i]!.content);
    const dmContextLine =
      gameResultLine === null
        ? roleplayDmContextPromptLine(raw, args.personaName, args.finalMessages[i]!.content)
        : null;
    const inlineSystemLine = gameResultLine ?? dmContextLine;
    const msg =
      inlineSystemLine === null ? args.finalMessages[i]! : { ...args.finalMessages[i]!, content: inlineSystemLine };
    const membershipEvent = resolveConversationMembershipHistoryEvent(raw);
    const isLegacySetupMembershipEvent =
      membershipEvent !== null &&
      !hasTaggedConversationMembershipEvent(raw) &&
      (firstConversationTurnIndex < 0 || i < firstConversationTurnIndex);
    if (isLegacySetupMembershipEvent) continue;
    // Roleplay DM context and chat-game result rows age out with their day like narrator messages.
    const narratorTimestamp =
      (raw?.role === "narrator" || inlineSystemLine !== null) && raw?.createdAt
        ? new Date(raw.createdAt as string)
        : null;
    const isPastNarratorHistory =
      msg.role === "system" &&
      narratorTimestamp !== null &&
      Number.isFinite(narratorTimestamp.getTime()) &&
      !args.isSameDay(narratorTimestamp);
    // Inline system cards stay in chronological history on their own day (#10825, #10864): pushed out as
    // a bare system row, they ended up folded into the system prompt.
    if (
      !raw?.createdAt ||
      (msg.role === "system" && !isPastNarratorHistory && membershipEvent === null && inlineSystemLine === null)
    ) {
      if (currentBucket) {
        buckets.push(currentBucket);
        currentBucket = null;
      }
      buckets.push(msg);
      continue;
    }

    const ts = new Date(raw.createdAt as string);
    let author: string;
    if (membershipEvent !== null) author = "System";
    else if (raw.role === "narrator") author = "Narrator";
    else if (gameResultLine !== null) author = "Game";
    else if (dmContextLine !== null) author = "Context";
    else if (msg.role === "user") author = roomPlayerName(raw) ?? args.personaName;
    else {
      author =
        (raw.characterId ? args.charIdToName.get(raw.characterId as string) : null) ??
        args.convoCharNames[0] ??
        "Character";
    }

    if (args.isSameDay(ts)) {
      if (currentBucket) {
        buckets.push(currentBucket);
        currentBucket = null;
      }
      if (firstTodayIdx === null) firstTodayIdx = buckets.length;
      const promptContent = formatConversationPromptTurn(
        stripConversationPromptTimestamps(msg.content),
        msg.role,
        author,
        msg.role === "assistant" ? author : null,
      );
      buckets.push({
        ...msg,
        role: membershipEvent !== null || inlineSystemLine !== null ? "user" : msg.role,
        content: `[${args.fmtTime(ts)}] ${promptContent}`,
      });
      continue;
    }

    const dateKey = args.fmtDate(ts);
    const bucketMessage = {
      ...msg,
      role: membershipEvent !== null ? "user" : msg.role,
      content: stripConversationPromptTimestamps(msg.content),
      author,
      ts,
    };
    if (currentBucket && currentBucket.date === dateKey) {
      currentBucket.msgs.push(bucketMessage);
    } else {
      if (currentBucket) buckets.push(currentBucket);
      currentBucket = { date: dateKey, msgs: [bucketMessage] };
    }
  }

  if (currentBucket) buckets.push(currentBucket);
  return { buckets, firstTodayIdx };
}

function collectConversationKeyDetails(args: {
  daySummaries: Record<string, { keyDetails: string[] }>;
  weekSummaries: Record<string, { keyDetails: string[] }>;
  dayToWeek: Map<string, string>;
  parseDateKey: (date: string) => Date;
  fmtDateKey: (date: Date) => string;
}): Array<{ label: string; details: string[] }> {
  const allKeyDetails: { label: string; details: string[] }[] = [];
  const sortedWeekKeys = Object.keys(args.weekSummaries).sort(
    (a, b) => args.parseDateKey(a).getTime() - args.parseDateKey(b).getTime(),
  );
  for (const wk of sortedWeekKeys) {
    const entry = args.weekSummaries[wk]!;
    if (entry.keyDetails.length > 0) {
      const monday = args.parseDateKey(wk);
      const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
      allKeyDetails.push({
        label: `Week of ${wk} – ${args.fmtDateKey(sunday)}`,
        details: entry.keyDetails,
      });
    }
  }
  for (const [date, entry] of Object.entries(args.daySummaries)) {
    if (args.dayToWeek.has(date)) continue;
    if (entry.keyDetails.length > 0) allKeyDetails.push({ label: date, details: entry.keyDetails });
  }
  return allKeyDetails;
}

function collectConversationSummaryTail(args: {
  buckets: Array<Bucket | GenerationPromptMessage>;
  tailCount: number;
  todayDateKey: string;
  daySummaries: Record<string, unknown>;
}): BucketMsg[] {
  const tailEntries: BucketMsg[] = [];
  if (args.tailCount <= 0) return tailEntries;

  outer: for (let bi = args.buckets.length - 1; bi >= 0; bi--) {
    const bucket = args.buckets[bi]!;
    if (!("date" in bucket && "msgs" in bucket)) continue;
    if (bucket.date === args.todayDateKey) continue;
    if (!args.daySummaries[bucket.date]) continue;
    for (let mi = bucket.msgs.length - 1; mi >= 0; mi--) {
      const message = bucket.msgs[mi]!;
      // Timestamped narrator messages (including concluded scene summaries) are represented as
      // system-role history. Once their day is summarized, do not resurrect those generated blocks
      // through the verbatim conversation tail; keep filling the tail with real conversation turns.
      if (message.role === "system") continue;
      tailEntries.unshift(message);
      if (tailEntries.length >= args.tailCount) break outer;
    }
  }
  return tailEntries;
}

function flattenConversationHistoryBuckets(args: {
  buckets: Array<Bucket | GenerationPromptMessage>;
  tailEntries: BucketMsg[];
  firstTodayIdx: number | null;
  daySummaries: Record<string, { summary: string }>;
  weekSummaries: Record<string, { summary: string }>;
  allDaySummaryKeys: Set<string>;
  allWeekSummaryKeys: Set<string>;
  dayToWeek: Map<string, string>;
  parseDateKey: (date: string) => Date;
  fmtDateKey: (date: Date) => string;
  promptTimeZone?: string;
  wrapFormat: WrapFormat;
  recallHistoryMessages?: GenerationPromptMessage[];
}): GenerationPromptMessage[] {
  const weekBlocksEmitted = new Set<string>();
  const buildTailTurns = (): GenerationPromptMessage[] =>
    args.tailEntries.map((message) => {
      const turn = {
        role: message.role as "user" | "assistant" | "system",
        content: `${formatConversationSendTimePrefix(message.ts, args.promptTimeZone)} ${formatConversationPromptTurn(
          message.content,
          message.role,
          message.author,
          message.role === "assistant" ? message.author : null,
        )}`,
      };
      args.recallHistoryMessages?.push({ ...message, ...turn, contextKind: "history" });
      return turn;
    });

  const finalMessages = args.buckets.flatMap((bucket, bucketIndex): GenerationPromptMessage[] => {
    const prefix = bucketIndex === args.firstTodayIdx ? buildTailTurns() : [];

    if ("date" in bucket && "msgs" in bucket) {
      const weekKey = args.dayToWeek.get(bucket.date);
      if (weekKey && args.allWeekSummaryKeys.has(weekKey)) {
        const weekEntry = args.weekSummaries[weekKey];
        if (!weekEntry) return prefix;
        if (weekBlocksEmitted.has(weekKey)) return prefix;
        weekBlocksEmitted.add(weekKey);
        const monday = args.parseDateKey(weekKey);
        const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
        return [
          ...prefix,
          {
            role: "system",
            content: formatConversationSummaryHistoryBlock(
              `week="${weekKey} – ${args.fmtDateKey(sunday)}"`,
              weekEntry.summary,
              args.wrapFormat,
            ),
          },
        ];
      }

      const dayEntry = args.daySummaries[bucket.date];
      if (dayEntry) {
        return [
          ...prefix,
          {
            role: "system",
            content: formatConversationSummaryHistoryBlock(`date="${bucket.date}"`, dayEntry.summary, args.wrapFormat),
          },
        ];
      }

      if (args.allDaySummaryKeys.has(bucket.date)) return prefix;

      const turns = formatConversationDateHistoryMessages(
        bucket.msgs.map((message) => ({
          role: message.role as "user" | "assistant" | "system",
          author: message.author,
          content: message.content,
        })),
        bucket.date,
        args.wrapFormat,
      );
      args.recallHistoryMessages?.push(
        ...turns.map((turn, index) => ({ ...bucket.msgs[index]!, ...turn, contextKind: "history" as const })),
      );
      return [...prefix, ...turns];
    }
    if (bucket.contextKind === "history") args.recallHistoryMessages?.push({ ...bucket });
    return [...prefix, bucket];
  });

  if (args.firstTodayIdx === null && args.tailEntries.length > 0) {
    return [...finalMessages, ...buildTailTurns()];
  }
  return finalMessages;
}

function formatConversationImportantMemoryBlock(
  allKeyDetails: Array<{ label: string; details: string[] }>,
  wrapFormat: WrapFormat,
): string | null {
  if (allKeyDetails.length === 0) return null;
  allKeyDetails.sort((a, b) => {
    const extractDate = (label: string) => {
      const match = label.match(/(\d{2}\.\d{2}\.\d{4})/);
      return match ? parseConversationDateKey(match[1]!).getTime() : 0;
    };
    return extractDate(a.label) - extractDate(b.label);
  });
  const memoryLines = [`Things you must remember from past conversations:`];
  for (const { label, details } of allKeyDetails) {
    memoryLines.push(`[${label}]`);
    for (const detail of details) memoryLines.push(`- ${detail}`);
  }
  return wrapContent(memoryLines.join("\n"), "Important Memories", wrapFormat);
}

async function generateAndSaveConversationSummaries(
  args: Parameters<typeof prepareConversationPromptHistory>[0],
  summarySourceMessages: ConversationHistoryMessage[],
  charIdToName: Map<string, string>,
  rolloverHour: number,
): Promise<{ daySummaries: Record<string, DaySummaryEntry>; weekSummaries: Record<string, WeekSummaryEntry> }> {
  const summaryProvider: BaseLLMProvider = withConnectionFallbackProvider({
    primary: createLLMProvider(
      args.connection.provider,
      args.baseUrl,
      args.connection.apiKey,
      args.connection.maxContext,
      args.connection.openrouterProvider,
      args.connection.maxTokensOverride,
      args.connection.claudeFastMode === "true",
      args.connection.treatAsLocalEndpoint === "true",
      args.connection.defaultParameters,
    ),
    primaryConnectionId: args.connectionId,
    fallbackConnection: args.fallbackConnection,
    fallbackBaseUrl: args.fallbackBaseUrl ?? "",
    category: "agents",
  });
  const summaryRun = await generateMissingConversationSummaries({
    chatId: args.chatId,
    messages: summarySourceMessages.map((message) => ({
      id: typeof message.id === "string" ? message.id : undefined,
      role: String(message.role ?? ""),
      personaSnapshotName: roomPlayerName(message),
      // Roleplay DM context and turn-game result rows are summarized as their labelled prompt lines, not bare System lines.
      content:
        turnGameResultPromptLine(message) ??
        roleplayDmContextPromptLine(message, args.personaName) ??
        (typeof message.content === "string" ? message.content : String(message.content ?? "")),
      characterId: typeof message.characterId === "string" ? message.characterId : null,
      createdAt: typeof message.createdAt === "string" ? message.createdAt : null,
    })),
    metadata: args.chatMeta,
    provider: summaryProvider,
    model: args.connection.model,
    personaName: args.personaName,
    charIdToName,
    now: args.nowInstant,
    rolloverHour,
    timeZone: args.promptTimeZone,
    maxMissingDays: 2,
  });

  for (const failure of summaryRun.failedDays) {
    logger.warn(
      { chatId: args.chatId, date: failure.date, err: failure.error },
      "[conversation-summary] failed to generate day summary",
    );
  }
  for (const failure of summaryRun.failedWeeks) {
    logger.warn(
      { chatId: args.chatId, weekKey: failure.weekKey, err: failure.error },
      "[conversation-summary] failed to consolidate week summary",
    );
  }

  const hasNewSummaries =
    Object.keys(summaryRun.newlyGeneratedDays).length > 0 || Object.keys(summaryRun.newlyConsolidatedWeeks).length > 0;
  if (hasNewSummaries || summaryRun.summaryFailureMetadataChanged) {
    await args.chats.patchMetadata(args.chatId, (freshMeta) => {
      const existingDaySummaries = (freshMeta.daySummaries as Record<string, unknown> | undefined) ?? {};
      const existingWeekSummaries = (freshMeta.weekSummaries as Record<string, unknown> | undefined) ?? {};
      return {
        ...freshMeta,
        daySummaries: { ...existingDaySummaries, ...summaryRun.newlyGeneratedDays },
        weekSummaries: { ...existingWeekSummaries, ...summaryRun.newlyConsolidatedWeeks },
        conversationSummaryFailures: summaryRun.summaryFailures,
      };
    });
    args.chatMeta.daySummaries = {
      ...((args.chatMeta.daySummaries as Record<string, unknown> | undefined) ?? {}),
      ...summaryRun.newlyGeneratedDays,
    };
    args.chatMeta.weekSummaries = {
      ...((args.chatMeta.weekSummaries as Record<string, unknown> | undefined) ?? {}),
      ...summaryRun.newlyConsolidatedWeeks,
    };
    args.chatMeta.conversationSummaryFailures = summaryRun.summaryFailures;
  }
  return summaryRun;
}
