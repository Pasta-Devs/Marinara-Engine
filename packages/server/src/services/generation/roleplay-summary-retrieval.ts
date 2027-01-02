import {
  compileChatSummaryEntries,
  estimateTextTokens,
  createLegacyChatSummaryEntry,
  normalizeChatSummaryEntries,
  normalizeSemanticSummaryRetrievalSettings,
  normalizeSummaryTailMessages,
  sortChatSummaryEntries,
  type ChatSummaryEntry,
  type ChatSummaryPick,
  type ChatSummaryPickReason,
} from "@marinara-engine/shared";

import { logger } from "../../lib/logger.js";
import { calibrateLorebookSimilarity, cosineSimilarity, lorebookSimilarityBaseline } from "../lorebook/embeddings.js";
import { embedMemoryRecallTexts, type MemoryRecallEmbeddingOptions } from "../memory-recall.js";
import { embedSummaryDocuments, type SummaryEmbeddingStore } from "./summary-document-embeddings.js";
import type { ChatSummaryPromptLayout, RecalledSummaryLayouts } from "../prompt/chat-summary-layout.js";
import { formatPresentMessageRangeSentence } from "../prompt/present-message-range.js";
import { presentMessageRanges } from "./history-gaps.js";
import { formatSummaryEntryHeader } from "./roleplay-summary-runtime.js";
import { privateNotesPromptText, summaryEmbeddingText } from "./summary-private-notes.js";
const SEMANTIC_SUMMARY_CALIBRATION_TEXTS = [
  "A recipe explains how to bake a loaf of bread.",
  "A spacecraft studies distant galaxies and nebulae.",
  "A city council reviews municipal zoning regulations.",
] as const;

type RoleplaySummaryQueryMessage = {
  role?: string | null;
  content?: unknown;
};

export type RoleplaySummaryHistoryContext = {
  /** 1-based position of each message ID in full chat order. */
  messageOrder?: ReadonlyMap<string, number>;
  /** Message IDs in the verbatim trailing window that the prompt still sends. */
  sentMessageIds?: ReadonlySet<string>;
  /** 1-based chat positions of messages actually in `sentMessageIds` (handles non-contiguous visible history). */
  sentPositions?: ReadonlySet<number>;
  /**
   * 1-based positions of every message the prompt keeps word for word (the history passed in, after the
   * summarized-history cap), for the present-range sentence. `sentPositions` stays the tail retrieval checks.
   */
  presentPositions?: ReadonlySet<number>;
  /** The whole chat, so the present-range sentence can leave out what is missing between two sent messages. */
  allMessages?: ReadonlyArray<{ id: string; content?: unknown; extra?: unknown }>;
  /** 1-based chat position of the newest user message among `presentPositions`, when there is one. */
  lastUserPosition?: number;
};

const MESSAGE_OVERHEAD_TOKENS = 4;

/**
 * Compute the full-chat message order and the trailing verbatim message window still sent to the model.
 * When "Hide summarised messages" is on, the window is bounded by the configured recent tail (matching
 * `capSummarizedHistory` so both paths always select the same summaries); otherwise it is bounded by
 * `contextBudgetTokens` (when finite, with <= 0 meaning no history is guaranteed to fit).
 *
 * ponytail: estimates the sent window before prompt assembly using a 75% pre-assembly context budget
 * (or the configured tail when hiding is on). Ceiling: on very tight contexts where fixed prompt content
 * trims away messages that looked in-budget (or trims inside the configured tail), those messages' recaps
 * will not be re-added after fitting; upgrade path is an iterative post-assembly pass like memory-recall-context.ts.
 */
export function buildRoleplaySummaryHistoryContext(args: {
  allMessages: ReadonlyArray<{ id: string; content?: unknown; extra?: unknown }>;
  visibleMessages: ReadonlyArray<{ id: string; content?: unknown; role?: unknown }>;
  chatMetadata: Record<string, unknown>;
  contextBudgetTokens?: number;
}): RoleplaySummaryHistoryContext {
  const messageOrder = new Map<string, number>();
  for (let index = 0; index < args.allMessages.length; index += 1) {
    const id = args.allMessages[index]?.id;
    if (id) messageOrder.set(id, index + 1);
  }

  let trailing: ReadonlyArray<{ id: string; content?: unknown; role?: unknown }> = args.visibleMessages;
  if (args.chatMetadata.hideSummarisedMessages === true) {
    const tail = normalizeSummaryTailMessages(args.chatMetadata.summaryTailMessages);
    trailing = tail > 0 ? trailing.slice(-tail) : [];
  } else {
    const budget = args.contextBudgetTokens;
    if (typeof budget === "number" && Number.isFinite(budget)) {
      if (budget <= 0) {
        trailing = [];
      } else if (trailing.length > 0) {
        let usedTokens = 0;
        let keepFrom = trailing.length;
        for (let index = trailing.length - 1; index >= 0; index -= 1) {
          const rawContent = trailing[index]?.content;
          const content = typeof rawContent === "string" ? rawContent : "";
          const cost = estimateTextTokens(content) + MESSAGE_OVERHEAD_TOKENS;
          if (keepFrom < trailing.length && usedTokens + cost > budget) break;
          usedTokens += cost;
          keepFrom = index;
        }
        trailing = trailing.slice(keepFrom);
      }
    }
  }

  const sentMessageIds = new Set<string>();
  const sentPositions = new Set<number>();
  for (const message of trailing) {
    if (!message.id) continue;
    sentMessageIds.add(message.id);
    const pos = messageOrder.get(message.id);
    if (pos !== undefined) sentPositions.add(pos);
  }
  // With hiding on, the history passed in is already capped to what the prompt sends; otherwise the budget
  // estimate above is the best guess.
  const present = args.chatMetadata.hideSummarisedMessages === true ? args.visibleMessages : trailing;
  const presentPositions = new Set<number>();
  for (const message of present) {
    const pos = message.id ? messageOrder.get(message.id) : undefined;
    if (pos !== undefined) presentPositions.add(pos);
  }
  const lastUser = [...present].reverse().find((message) => message.role === "user" && message.id);
  const lastUserPosition = lastUser ? messageOrder.get(lastUser.id) : undefined;
  return {
    messageOrder,
    sentMessageIds,
    sentPositions,
    presentPositions,
    allMessages: args.allMessages,
    ...(lastUserPosition ? { lastUserPosition } : {}),
  };
}

/** Resolve an entry's 1-based [start, end] story position from its messageIds or saved range indices. */
function resolveSummaryEntryPosition(
  entry: ChatSummaryEntry,
  messageOrder?: ReadonlyMap<string, number>,
): { start: number; end: number; startMessageId?: string; hasUnorderedIds: boolean } | null {
  const ids = entry.messageIds?.length ? entry.messageIds : entry.hiddenMessageIds;
  if (ids?.length && messageOrder && messageOrder.size > 0) {
    let minPos = Infinity;
    let maxPos = -Infinity;
    let startMessageId: string | undefined;
    let hasUnorderedIds = false;
    for (const id of ids) {
      const pos = messageOrder.get(id);
      if (pos === undefined) {
        hasUnorderedIds = true;
        continue;
      }
      if (pos < minPos) {
        minPos = pos;
        startMessageId = id;
      }
      if (pos > maxPos) maxPos = pos;
    }
    if (startMessageId !== undefined) {
      return { start: minPos, end: maxPos, startMessageId, hasUnorderedIds };
    }
  }
  if (entry.rangeStartIndex !== undefined || entry.rangeEndIndex !== undefined) {
    const start = entry.rangeStartIndex ?? entry.rangeEndIndex!;
    const end = entry.rangeEndIndex ?? entry.rangeStartIndex!;
    return { start: Math.min(start, end), end: Math.max(start, end), hasUnorderedIds: false };
  }
  return null;
}

/**
 * True when an entry's covered range starts inside the verbatim messages still being sent.
 * A summary that starts before the sent window (even if its end overlaps the window) stays eligible;
 * one starting inside the sent window would only repeat messages the model already sees word for word.
 */
function startsInsideSentHistory(entry: ChatSummaryEntry, historyContext?: RoleplaySummaryHistoryContext): boolean {
  if (!historyContext) return false;
  const { messageOrder, sentMessageIds, sentPositions } = historyContext;
  if (!sentMessageIds?.size && !sentPositions?.size) return false;

  const ids = entry.messageIds?.length ? entry.messageIds : undefined;
  const pos = resolveSummaryEntryPosition(entry, messageOrder);

  if (ids && sentMessageIds) {
    if (pos?.startMessageId) {
      // If an earlier covered message is not in `messageOrder` (for example already hidden from a
      // visible-only list), treat it as outside the sent window so we never drop an earlier summary.
      if (pos.hasUnorderedIds && ids.some((id) => !messageOrder?.has(id) && !sentMessageIds.has(id))) {
        return false;
      }
      return sentMessageIds.has(pos.startMessageId);
    }
    return sentMessageIds.has(ids[0]!);
  }

  if (pos && sentPositions?.size) {
    return sentPositions.has(pos.start);
  }
  return false;
}

/** The agent context toggle does not change main generation or dedicated summary requests. */
export function shouldAttachSummariesToAgents(chatMode: string, chatMetadata: Record<string, unknown>): boolean {
  return chatMode !== "roleplay" || chatMetadata.attachSummariesToAgents === true;
}

function filterExcludedSummaryEntries(entries: ChatSummaryEntry[], excludeMessageIds: readonly string[]) {
  const excludedMessageIds = new Set(excludeMessageIds.filter(Boolean));
  if (excludedMessageIds.size === 0) return entries;
  return entries.filter((entry) => {
    const coveredMessageIds = [...(entry.messageIds ?? []), ...(entry.hiddenMessageIds ?? [])];
    return !coveredMessageIds.some((messageId) => excludedMessageIds.has(messageId));
  });
}

/**
 * Ids of the newest `count` entries by story position (falling back to creation time for rangeless entries),
 * which semantic retrieval always keeps. Positioned entries sort after rangeless ones so undated notes are
 * recalled by relevance rather than pinning a recent slot ahead of the latest chronological summaries.
 */
function newestSummaryEntryIds(
  entries: readonly ChatSummaryEntry[],
  count: number,
  messageOrder?: ReadonlyMap<string, number>,
): Set<string> {
  if (count <= 0 || entries.length === 0) return new Set();
  const positioned = entries.map((entry, index) => ({
    entry,
    index,
    pos: resolveSummaryEntryPosition(entry, messageOrder),
    createdAtMs: Date.parse(entry.createdAt),
  }));
  positioned.sort((left, right) => {
    if (left.pos && right.pos) {
      if (left.pos.end !== right.pos.end) return left.pos.end - right.pos.end;
      if (left.pos.start !== right.pos.start) return left.pos.start - right.pos.start;
    } else if (left.pos !== right.pos) {
      return left.pos ? 1 : -1;
    }
    if (left.createdAtMs !== right.createdAtMs) return left.createdAtMs - right.createdAtMs;
    return left.index - right.index;
  });
  return new Set(positioned.slice(Math.max(0, positioned.length - count)).map((item) => item.entry.id));
}

/**
 * The enabled entries every Roleplay prompt keeps. An excluded message, such as the reply a swipe replaces,
 * leaves out each entry that covers it, and semantic retrieval leaves out entries starting inside the sent
 * verbatim history and keeps only its newest eligible ones.
 */
export function summaryEntriesAlwaysInPrompt(
  chatMetadata: Record<string, unknown>,
  excludeMessageIds: readonly string[] = [],
  historyContext?: RoleplaySummaryHistoryContext,
): ChatSummaryEntry[] {
  const enabled = filterExcludedSummaryEntries(
    normalizeChatSummaryEntries(chatMetadata.summaryEntries),
    excludeMessageIds,
  ).filter((entry) => entry.enabled);
  if (chatMetadata.semanticSummaryRetrievalEnabled !== true) return enabled;
  const eligible = enabled.filter((entry) => !startsInsideSentHistory(entry, historyContext));
  const { semanticSummaryRecentCount } = normalizeSemanticSummaryRetrievalSettings(chatMetadata);
  const newest = newestSummaryEntryIds(eligible, semanticSummaryRecentCount, historyContext?.messageOrder);
  return eligible.filter((entry) => newest.has(entry.id));
}

function buildRoleplaySummaryRetrievalQuery(messages: readonly RoleplaySummaryQueryMessage[]): string {
  return messages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .slice(-4)
    .map((message) => (typeof message.content === "string" ? message.content.trim() : ""))
    .filter(Boolean)
    .join("\n");
}

export function resolveRoleplayChatSummary(
  chatMode: string,
  chatMetadata: Record<string, unknown>,
  options: { excludeMessageIds?: readonly string[] } = {},
): string | null {
  if (chatMode !== "roleplay") return null;
  const summary = ((chatMetadata.summary as string) ?? "").trim() || null;
  const excludedMessageIds = options.excludeMessageIds ?? [];
  if (excludedMessageIds.length === 0) return summary;

  const entries = normalizeChatSummaryEntries(chatMetadata.summaryEntries);
  // Legacy summaries have no per-message provenance, so they cannot be
  // safely retained while regenerating a historical message.
  if (entries.length === 0) return null;
  const retainedEntries = filterExcludedSummaryEntries(entries, excludedMessageIds);
  return retainedEntries.length === entries.length ? summary : compileChatSummaryEntries(retainedEntries);
}

type RoleplaySummaryPromptArgs = {
  chatMode: string;
  chatMetadata: Record<string, unknown>;
  messages: readonly RoleplaySummaryQueryMessage[];
  excludeMessageIds?: readonly string[];
  historyContext?: RoleplaySummaryHistoryContext;
  vectorizerAvailable: boolean;
  embeddingOptions?: MemoryRecallEmbeddingOptions;
  /** Where the chat's summary vectors are saved; without it only the in-memory cache is used (#10957). */
  embeddingStore?: SummaryEmbeddingStore;
};

/**
 * The summary text, the entries it was compiled from (null for a legacy summary), the recalled older ones, and why
 * each entry went in, for Active Context (#11136).
 */
type RoleplaySummarySelection = {
  text: string | null;
  entries: ChatSummaryEntry[] | null;
  recalledOlderIds?: ReadonlySet<string>;
  picks: ChatSummaryPick[];
};

function picksOf(entries: readonly ChatSummaryEntry[] | null, reason: ChatSummaryPickReason): ChatSummaryPick[] {
  return (entries ?? []).map((entry) => ({ id: entry.id, reason }));
}

/** Keep recent Roleplay summaries before sent history active while recalling only relevant older entries. */
export async function resolveRoleplayChatSummaryForPrompt(args: RoleplaySummaryPromptArgs): Promise<string | null> {
  return (await selectRoleplayChatSummary(args)).text;
}

/**
 * The reply prompt's Chat Summary: its compiled text, and a layout when entries get headers (`includeHeaders`)
 * or semantic retrieval recalled older summaries next to recent ones. A null layout keeps the text as it is.
 * `recalledSummaries` is the same summary in two parts, which only a preset's Older Summaries marker uses (#11149).
 */
export async function resolveRoleplayChatSummaryPromptSource(
  args: RoleplaySummaryPromptArgs & {
    includeHeaders: boolean;
    /**
     * Every chat character's id → name, for private notes (#10960). Without it notes are left out: they never
     * reach the compiled text, which agents and other readers get unscoped.
     */
    characterNames?: ReadonlyMap<string, string>;
  },
): Promise<{
  text: string | null;
  layout: ChatSummaryPromptLayout | null;
  recalledSummaries: RecalledSummaryLayouts | null;
  picks: ChatSummaryPick[];
}> {
  const selection = await selectRoleplayChatSummary(args);
  if (!selection.entries) {
    return { text: selection.text, layout: null, recalledSummaries: null, picks: selection.picks };
  }
  const options = {
    includeHeaders: args.includeHeaders,
    historyContext: args.historyContext,
    characterNames: args.characterNames,
  };
  // An entry of private notes alone adds nothing to the text, so a layout may exist without one.
  return {
    text: selection.text,
    picks: selection.picks,
    layout: buildChatSummaryPromptLayout(selection.entries, {
      ...options,
      recalledOlderIds: selection.recalledOlderIds,
    }),
    recalledSummaries: splitRecalledSummaries(selection.entries, selection.recalledOlderIds, options),
  };
}

/** The recalled older entries and the rest, each as a layout of its own; null when nothing was recalled. */
export function splitRecalledSummaries(
  entries: readonly ChatSummaryEntry[],
  recalledOlderIds: ReadonlySet<string> | undefined,
  options: Omit<Parameters<typeof buildChatSummaryPromptLayout>[1], "recalledOlderIds" | "always">,
): RecalledSummaryLayouts | null {
  if (!recalledOlderIds?.size) return null;
  const part = (recalled: boolean) =>
    buildChatSummaryPromptLayout(
      entries.filter((entry) => recalledOlderIds.has(entry.id) === recalled),
      { ...options, always: true },
    );
  const older = part(true);
  return older && { older, recent: part(false) };
}

/**
 * Entries as a prompt layout, or null when no header, older/recent split or private note asks for one. Headers
 * name each entry's live message range; the range sentence needs the sent history's positions. Private notes
 * (#10960) follow their entry's shared text as `{{#if char == …}}` blocks, so only the layout path shows them.
 */
export function buildChatSummaryPromptLayout(
  entries: readonly ChatSummaryEntry[],
  options: {
    includeHeaders: boolean;
    recalledOlderIds?: ReadonlySet<string>;
    historyContext?: RoleplaySummaryHistoryContext;
    characterNames?: ReadonlyMap<string, string>;
    /** Build a layout even when nothing but the entries' own text goes in. */
    always?: boolean;
  },
): ChatSummaryPromptLayout | null {
  const names = options.characterNames;
  const enabled = sortChatSummaryEntries([...entries])
    .filter((entry) => entry.enabled)
    .map((entry) => {
      const notes = names ? privateNotesPromptText(entry.privateNotes, names) : "";
      return { entry, notes, content: entry.content.trim() };
    })
    .filter((item) => item.content || item.notes);
  const older = options.recalledOlderIds;
  const split =
    !!older?.size && enabled.some((item) => older.has(item.entry.id)) && enabled.some((i) => !older.has(i.entry.id));
  const hasNotes = enabled.some((item) => item.notes);
  if (enabled.length === 0 || (!options.always && !options.includeHeaders && !split && !hasNotes)) return null;
  const order = options.historyContext?.messageOrder;
  const sent = options.historyContext?.presentPositions ?? options.historyContext?.sentPositions;
  return {
    entries: enabled.map(({ entry, content, notes }) => ({
      header: options.includeHeaders ? formatSummaryEntryHeader(entry, order) : "",
      content,
      notes,
      bucket: split ? (older!.has(entry.id) ? "older" : "recent") : null,
    })),
    presentRange:
      options.includeHeaders && sent?.size
        ? formatPresentMessageRangeSentence({
            // Not Math.min(...sent): a long chat's history can pass the engine's argument limit.
            first: [...sent].reduce((low, position) => Math.min(low, position)),
            last: [...sent].reduce((high, position) => Math.max(high, position)),
            lastUser: options.historyContext?.lastUserPosition ?? null,
            ...(options.historyContext?.allMessages
              ? { ranges: presentMessageRanges(options.historyContext.allMessages, sent) }
              : {}),
          })
        : null,
  };
}

async function selectRoleplayChatSummary(args: RoleplaySummaryPromptArgs): Promise<RoleplaySummarySelection> {
  const fallbackSummary = resolveRoleplayChatSummary(args.chatMode, args.chatMetadata, {
    excludeMessageIds: args.excludeMessageIds,
  });
  const entries = filterExcludedSummaryEntries(
    normalizeChatSummaryEntries(args.chatMetadata.summaryEntries),
    args.excludeMessageIds ?? [],
  );
  const enabledEntries = entries.filter((entry) => entry.enabled);
  const fallbackEntries = args.chatMode === "roleplay" && enabledEntries.length > 0 ? enabledEntries : null;
  // A chat with only the old single-string summary sends that text; it is listed as the entry the panel shows for it.
  const legacyEntry =
    !fallbackEntries && fallbackSummary && normalizeChatSummaryEntries(args.chatMetadata.summaryEntries).length === 0
      ? createLegacyChatSummaryEntry(fallbackSummary)
      : null;
  const fallback: RoleplaySummarySelection = {
    text: fallbackSummary,
    entries: fallbackEntries,
    picks: legacyEntry ? picksOf([legacyEntry], "always") : picksOf(fallbackEntries, "always"),
  };
  // Entries of private notes alone add no text but still go through the selection (#10960).
  if (!fallback.entries || args.chatMetadata.semanticSummaryRetrievalEnabled !== true) return fallback;
  if (enabledEntries.length === 0) return fallback;
  const eligibleEntries = enabledEntries.filter((entry) => !startsInsideSentHistory(entry, args.historyContext));
  if (eligibleEntries.length === 0) return { text: null, entries: null, picks: [] };

  // Retrieval couldn't choose (no vectorizer, no query, an embedding failure), so every eligible entry went in.
  const eligibleFallback: RoleplaySummarySelection = {
    text:
      eligibleEntries.length === enabledEntries.length ? fallbackSummary : compileChatSummaryEntries(eligibleEntries),
    entries: eligibleEntries,
    picks: picksOf(eligibleEntries, "always"),
  };
  if (!args.vectorizerAvailable) return eligibleFallback;

  const query = buildRoleplaySummaryRetrievalQuery(args.messages);
  if (!query) return eligibleFallback;

  const settings = normalizeSemanticSummaryRetrievalSettings(args.chatMetadata);
  // Every eligible entry is one of the newest it keeps.
  if (eligibleEntries.length <= settings.semanticSummaryRecentCount) {
    return { ...eligibleFallback, picks: picksOf(eligibleEntries, "recent") };
  }

  const newestEntryIds = newestSummaryEntryIds(
    eligibleEntries,
    settings.semanticSummaryRecentCount,
    args.historyContext?.messageOrder,
  );
  if (settings.semanticSummaryOlderCount === 0) {
    const newest = eligibleEntries.filter((entry) => newestEntryIds.has(entry.id));
    return { text: compileChatSummaryEntries(newest), entries: newest, picks: picksOf(newest, "recent") };
  }
  // Vectors come from shared text only (#10960); an older entry without any can't be recalled by similarity.
  const olderEntries = eligibleEntries.filter((entry) => !newestEntryIds.has(entry.id) && summaryEmbeddingText(entry));

  try {
    const [queryEmbeddings, summaryEmbeddings] = await Promise.all([
      embedMemoryRecallTexts([query, ...SEMANTIC_SUMMARY_CALIBRATION_TEXTS], {
        ...(args.embeddingOptions ?? {}),
        inputType: "query",
      }),
      embedSummaryDocuments(
        olderEntries.map(summaryEmbeddingText),
        args.embeddingOptions ?? {},
        undefined,
        args.embeddingStore,
      ),
    ]);
    const queryEmbedding = queryEmbeddings[0];
    if (!queryEmbedding?.length || summaryEmbeddings.length !== olderEntries.length) return eligibleFallback;
    if (summaryEmbeddings.some((embedding) => embedding.length !== queryEmbedding.length)) {
      const refreshed = await embedSummaryDocuments(
        olderEntries.map(summaryEmbeddingText),
        args.embeddingOptions ?? {},
        queryEmbedding.length,
        args.embeddingStore,
      );
      if (refreshed.length !== olderEntries.length) return eligibleFallback;
      summaryEmbeddings.splice(0, summaryEmbeddings.length, ...refreshed);
    }

    const baseline = lorebookSimilarityBaseline(queryEmbeddings.slice(1));
    const recalledScores = new Map(
      olderEntries
        .map((entry, index) => {
          const embedding = summaryEmbeddings[index];
          if (!embedding || embedding.length !== queryEmbedding.length) return null;
          return {
            id: entry.id,
            similarity: calibrateLorebookSimilarity(cosineSimilarity(queryEmbedding, embedding), baseline),
          };
        })
        .filter((match): match is { id: string; similarity: number } => match !== null)
        .filter((match) => match.similarity >= settings.semanticSummaryMinSimilarity)
        .sort((left, right) => right.similarity - left.similarity)
        .slice(0, settings.semanticSummaryOlderCount)
        .map((match) => [match.id, match.similarity] as const),
    );
    const relevantOlderIds = new Set(recalledScores.keys());

    const kept = eligibleEntries.filter((entry) => newestEntryIds.has(entry.id) || relevantOlderIds.has(entry.id));
    return {
      text: compileChatSummaryEntries(kept),
      entries: kept,
      recalledOlderIds: relevantOlderIds,
      picks: kept.map((entry) => {
        const score = recalledScores.get(entry.id);
        return score === undefined ? { id: entry.id, reason: "recent" } : { id: entry.id, reason: "recalled", score };
      }),
    };
  } catch (error) {
    logger.warn(error, "[roleplay-summary] Semantic retrieval failed; keeping all eligible summaries in context");
    return eligibleFallback;
  }
}
