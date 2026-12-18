/**
 * Which chat messages a Roleplay summary covers, hides and leaves in the prompt: "Hide summarised messages" and its
 * recent tail, range, rolling and automatic summary selection, and the history budget summaries are chosen against.
 */
import {
  SUMMARY_TAIL_MESSAGES,
  compileChatSummaryEntries,
  normalizeAdvancedMemorySettings,
  normalizeChatSummaryEntries,
  normalizeHistoryDropStep,
  normalizeSummaryReadBehind,
  normalizeSummaryTailMessages,
  type ChatSummaryEntry,
} from "@marinara-engine/shared";
import { isMessageHiddenFromAI } from "./message-history.js";
import {
  mergeModelContextLimit,
  resolveStoredModelContextLimit,
  type ModelAccessPolicy,
} from "./model-access-policy.js";
import { parseExtra } from "./prompt-attachments.js";
import { buildRoleplaySummaryHistoryContext, summaryEntriesAlwaysInPrompt } from "./roleplay-summary-retrieval.js";

export function isRoleplaySummaryMode(chatMode: string): boolean {
  return chatMode === "roleplay";
}

/**
 * The chat's drop step as generation uses it: Advanced Memory Recall sizes the history by scenes and ignores a
 * saved step (its control is hidden then), so summary hiding and Memory Recall storing must ignore it too.
 */
export function chatHistoryDropStep(chatMeta: Record<string, unknown>, chatMode = "roleplay"): number {
  if (
    (chatMode === "roleplay" || chatMode === "game") &&
    normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled
  )
    return 1;
  return normalizeHistoryDropStep(chatMeta.historyDropStep);
}

/**
 * Resolve the roleplay summary tail (how many recent messages stay visible when
 * the auto-summary hides the rest) from the chat's `summaryTailMessages` value.
 * `DEFAULT` only when the value is genuinely unset; an explicit `MIN` (0) means
 * "hide the whole batch". A present-but-invalid value (NaN, negative) fails
 * closed to `MIN` so corrupt metadata hides more rather than silently leaking
 * extra context. There is intentionally no upper cap.
 */
export function resolveRoleplaySummaryTail(value: unknown): number {
  return normalizeSummaryTailMessages(value);
}

/**
 * Compute which summarized message IDs the roleplay rolling summary should hide,
 * protecting the most-recent `tail` *visible* messages so recent context stays
 * in the prompt. Pure: `messages` must be chat-ordered (ascending). Returns the
 * subset of `entryMessageIds` that is not in the protected tail.
 */
export function computeSummaryHideIds(args: {
  messages: Array<{ id: string; extra?: unknown }>;
  entryMessageIds: string[];
  tail: number;
  /** "Drop Old Messages in Steps": the tail ends at the newest message these cover (see `summaryTailIds`). */
  steppedTailCovered?: ReadonlySet<string>;
}): string[] {
  const { messages, entryMessageIds, tail } = args;
  if (entryMessageIds.length === 0) return [];
  const tailIdSet = summaryTailIds(messages, tail, args.steppedTailCovered);
  const entryIdSet = new Set(entryMessageIds);
  return messages
    .filter((message) => entryIdSet.has(message.id) && !tailIdSet.has(message.id))
    .map((message) => message.id);
}

/**
 * The ids of the newest `tail` visible messages, which "Hide summarised messages" keeps word for word. With
 * `steppedCovered` ("Drop Old Messages in Steps" on), the tail counts back from the newest visible message those ids
 * cover and keeps every message after it, as `capSummarizedHistory` does, so a save never hides what the prompt keeps.
 */
function summaryTailIds(
  messages: ReadonlyArray<{ id: string; extra?: unknown }>,
  tail: number,
  steppedCovered?: ReadonlySet<string>,
): Set<string> {
  const { MIN } = SUMMARY_TAIL_MESSAGES;
  const clampedTail = Number.isFinite(tail) ? Math.max(MIN, Math.floor(tail)) : MIN;
  const visible = messages.filter((message) => !isMessageHiddenFromAI(message));
  if (steppedCovered) {
    let newestCovered = -1;
    visible.forEach((message, index) => {
      if (steppedCovered.has(message.id)) newestCovered = index;
    });
    if (newestCovered >= 0) {
      return new Set(visible.slice(Math.max(0, newestCovered + 1 - clampedTail)).map((message) => message.id));
    }
  }
  if (clampedTail <= 0) return new Set();
  return new Set(visible.slice(-clampedTail).map((message) => message.id));
}

/** Every message an enabled summary entry covers, plus `extra` (a summary being saved). */
export function enabledSummaryCoverage(
  entries: readonly ChatSummaryEntry[],
  extra: readonly string[] = [],
): Set<string> {
  return new Set([...entries.filter((entry) => entry.enabled).flatMap((entry) => entry.messageIds ?? []), ...extra]);
}

/**
 * For each summary entry, the chat-ordered ids of its messages that "Hide summarised messages" should hide:
 * an enabled entry's messages outside the recent tail. `skipShown` also leaves out messages that are
 * already hidden or that the user showed again by hand, which a save's catch-up must never hide again.
 */
export function summaryEntryHideCandidates(args: {
  messages: ReadonlyArray<{ id: string; extra?: unknown }>;
  entries: readonly ChatSummaryEntry[];
  tail: number;
  skipShown?: boolean;
  /** "Drop Old Messages in Steps": the tail ends at the newest message these cover (see `summaryTailIds`). */
  steppedTailCovered?: ReadonlySet<string>;
}): string[][] {
  const tailIdSet = summaryTailIds(args.messages, args.tail, args.steppedTailCovered);
  const byId = new Map(args.messages.map((message, index) => [message.id, { message, index }]));
  return args.entries.map((entry) => {
    if (!entry.enabled || !entry.messageIds?.length) return [];
    return Array.from(new Set(entry.messageIds))
      .filter((id) => {
        const found = byId.get(id);
        if (!found || tailIdSet.has(id)) return false;
        if (!args.skipShown) return true;
        return !isMessageHiddenFromAI(found.message) && parseExtra(found.message.extra).visibilityManual !== true;
      })
      .sort((left, right) => byId.get(left)!.index - byId.get(right)!.index);
  });
}

/**
 * Record which entry hid each flipped message: the first entry (in order) whose candidates name it owns
 * it in `hiddenMessageIds`, so deleting or turning off that entry shows it again. Entries that own nothing
 * new are returned unchanged.
 */
/**
 * A by-hand "Hide from AI" makes the hide the user's: the messages leave every summary's `hiddenMessageIds`, so
 * deleting a summary or turning hiding off no longer shows them. Returns null when no summary owned any of them.
 * Only for the global flag; a per-character choice leaves the summary's hide alone.
 */
export function releaseSummaryHideOwnership(
  entries: readonly ChatSummaryEntry[],
  messageIds: Iterable<string>,
  now: string,
): ChatSummaryEntry[] | null {
  const ids = new Set(messageIds);
  let changed = false;
  const next = entries.map((entry) => {
    if (!entry.hiddenMessageIds?.some((id) => ids.has(id))) return entry;
    changed = true;
    return { ...entry, hiddenMessageIds: entry.hiddenMessageIds.filter((id) => !ids.has(id)), updatedAt: now };
  });
  return changed ? next : null;
}

export function claimHiddenSummaryMessages(
  entries: readonly ChatSummaryEntry[],
  candidatesByEntry: readonly string[][],
  flippedIds: readonly string[],
  now: string,
): ChatSummaryEntry[] {
  const unclaimed = new Set(flippedIds);
  return entries.map((entry, index) => {
    const newlyOwned = (candidatesByEntry[index] ?? []).filter((id) => unclaimed.delete(id));
    if (newlyOwned.length === 0) return entry;
    return {
      ...entry,
      hiddenMessageIds: Array.from(new Set([...(entry.hiddenMessageIds ?? []), ...newlyOwned])),
      updatedAt: now,
    };
  });
}

/**
 * What a new summary entry hides when "Hide summarised messages" is on: its own messages outside the recent
 * tail (`entryHideIds`), plus older summarized messages that have since aged out of the tail
 * (`reclaimByEntry`, per existing entry). Without the catch-up, a message that was in the tail when its
 * summary was written stayed visible for good, because hiding only ran when a summary covering it was saved.
 * Messages the user showed again by hand stay shown.
 */
export function planSummaryEntryHiding(args: {
  messages: ReadonlyArray<{ id: string; extra?: unknown }>;
  entries: readonly ChatSummaryEntry[];
  entryMessageIds: readonly string[];
  tail: number;
  /** The chat's `historyDropStep`: with steps on, the tail ends at the newest summarised message. */
  historyDropStep?: unknown;
}): { entryHideIds: string[]; reclaimByEntry: string[][]; allIds: string[] } {
  const steppedTailCovered =
    normalizeHistoryDropStep(args.historyDropStep) > 1
      ? enabledSummaryCoverage(args.entries, args.entryMessageIds)
      : undefined;
  const entryHideIds = computeSummaryHideIds({
    messages: [...args.messages],
    entryMessageIds: [...args.entryMessageIds],
    tail: args.tail,
    steppedTailCovered,
  });
  const taken = new Set(entryHideIds);
  const reclaimByEntry = summaryEntryHideCandidates({
    messages: args.messages,
    entries: args.entries,
    tail: args.tail,
    skipShown: true,
    steppedTailCovered,
  }).map((ids) => ids.filter((id) => !taken.has(id)));
  return { entryHideIds, reclaimByEntry, allIds: Array.from(new Set([...entryHideIds, ...reclaimByEntry.flat()])) };
}

/**
 * After a new entry is saved, let the entries that existed when `plan` was made own the aged-out messages
 * the save hid for them (`flippedIds` is everything the save hid). Matched by entry id, since the saved
 * list may have changed in between.
 */
export function claimReclaimedSummaryHiding(
  entries: readonly ChatSummaryEntry[],
  plannedEntries: readonly ChatSummaryEntry[],
  plan: { entryHideIds: string[]; reclaimByEntry: string[][] },
  flippedIds: readonly string[],
  now: string,
): ChatSummaryEntry[] {
  const reclaimById = new Map(plannedEntries.map((entry, index) => [entry.id, plan.reclaimByEntry[index] ?? []]));
  const entryHideIds = new Set(plan.entryHideIds);
  return claimHiddenSummaryMessages(
    entries,
    entries.map((entry) => reclaimById.get(entry.id) ?? []),
    flippedIds.filter((id) => !entryHideIds.has(id)),
    now,
  );
}

/**
 * Hold a roleplay chat's summarized history to its recent message tail (#8831). With "Hide summarised
 * messages" on, a message an enabled summary entry covers is sent only while it is among the newest `tail`
 * messages; the summary carries the older ones. Hiding runs only when a summary is written, so without this
 * every message sent since then stretched the tail. A covered message the user showed again by hand stays.
 * An older message no entry covers yet stays too, since leaving it out would lose it, and counts as `backlog`;
 * one only a turned-off entry covers is sent on purpose, like Backfill Summary treats it, so it does not count.
 * Only an entry every prompt keeps covers a message here: a swipe leaves out the summary of the reply it
 * replaces (`excludeMessageIds`, the same ids the prompt's summary gets), and semantic retrieval can leave out
 * older entries, so their messages are sent word for word instead of being in neither form.
 * Pure: `messages` must be the chat-ordered history the model may see, without hidden messages.
 */
/**
 * Estimate the conservative token budget available for verbatim chat history when selecting
 * Roleplay summaries before final prompt assembly. Applies preset, connection, and chat overrides
 * in precedence order and subtracts any extra reserved tokens (such as an ephemeral dry-run turn).
 */
export function resolveSummaryHistoryBudgetTokens(args: {
  policy: ModelAccessPolicy;
  baseMaxTokens: number;
  parameterLayers: ReadonlyArray<Record<string, unknown> | null | undefined>;
  extraReserveTokens?: number;
}): number | undefined {
  let effectiveMaxContext = args.policy.effectiveMaxContext;
  let effectiveMaxTokens = args.baseMaxTokens;
  for (const layer of args.parameterLayers) {
    if (!layer) continue;
    if (typeof layer.maxTokens === "number" && Number.isFinite(layer.maxTokens) && layer.maxTokens > 0) {
      effectiveMaxTokens = layer.maxTokens;
    }
    effectiveMaxContext = mergeModelContextLimit(
      args.policy,
      effectiveMaxContext,
      resolveStoredModelContextLimit(args.policy, layer),
    );
  }
  if (typeof effectiveMaxContext !== "number" || !Number.isFinite(effectiveMaxContext)) return undefined;
  const extraReserve =
    typeof args.extraReserveTokens === "number" && Number.isFinite(args.extraReserveTokens)
      ? Math.max(0, args.extraReserveTokens)
      : 0;
  return Math.max(0, Math.floor((effectiveMaxContext - effectiveMaxTokens - extraReserve) * 0.75));
}

export function capSummarizedHistory<T extends { id: string; extra?: unknown }>(
  messages: T[],
  chatMeta: Record<string, unknown>,
  options: { excludeMessageIds?: readonly string[]; allMessages?: ReadonlyArray<{ id: string }> } = {},
): { messages: T[]; backlog: number } {
  if (chatMeta.hideSummarisedMessages !== true) return { messages, backlog: 0 };
  const entries = normalizeChatSummaryEntries(chatMeta.summaryEntries);
  const hasEnabledCoverage = entries.some((entry) => entry.enabled && (entry.messageIds?.length ?? 0) > 0);
  if (!hasEnabledCoverage) return { messages, backlog: 0 };
  const historyContext = buildRoleplaySummaryHistoryContext({
    allMessages: options.allMessages ?? messages,
    visibleMessages: messages,
    chatMetadata: chatMeta,
  });
  const covered = new Set(
    summaryEntriesAlwaysInPrompt(chatMeta, options.excludeMessageIds, historyContext).flatMap(
      (entry) => entry.messageIds ?? [],
    ),
  );
  const summarized = new Set(entries.flatMap((entry) => entry.messageIds ?? []));
  const tail = resolveRoleplaySummaryTail(chatMeta.summaryTailMessages);
  // With "Drop in steps of" on, the tail is counted back from the newest message a summary covers, not from
  // the newest message: summarised messages then leave only on the turn a new summary is saved, the turn the
  // Past Events block changes anyway, and the history start holds still in between.
  const plainCut = messages.length - tail;
  let cut = plainCut;
  if (chatHistoryDropStep(chatMeta) > 1) {
    let newestCovered = -1;
    messages.forEach((message, index) => {
      if (covered.has(message.id)) newestCovered = index;
    });
    cut = newestCovered + 1 - tail;
  }
  let backlog = 0;
  const kept = messages.filter((message, index) => {
    // The backlog (unsummarised messages past the tail) does not depend on where steps put the cut.
    if (index < plainCut && !covered.has(message.id) && !summarized.has(message.id)) backlog++;
    if (index >= cut) return true;
    if (covered.has(message.id)) return parseExtra(message.extra).visibilityManual === true;
    return true;
  });
  return { messages: kept, backlog };
}

/**
 * "Leave stored messages out of Chat History" for Lorebook Keeper and Long-term memory: a message one of them has
 * already stored (`storedThroughIds`, each the newest message that memory covers) leaves the prompt, except the
 * newest `tail` messages; the memory still holds it. With "Drop in steps of" the retired part grows a whole step
 * at a time, so the history start holds still between steps. A message the user showed again by hand stays.
 * Pure: `messages` must be the chat-ordered history the model may see; `allMessages` the whole chat in order.
 */
export function retireStoredHistory<T extends { id: string; extra?: unknown }>(
  messages: T[],
  allMessages: ReadonlyArray<{ id: string }>,
  storedThroughIds: ReadonlyArray<string | null>,
  options: { tail: number; step: number },
): T[] {
  let storedThrough = -1;
  for (const id of storedThroughIds) {
    if (!id) continue;
    storedThrough = Math.max(
      storedThrough,
      allMessages.findIndex((message) => message.id === id),
    );
  }
  if (storedThrough < 0) return messages;
  const stored = new Set(allMessages.slice(0, storedThrough + 1).map((message) => message.id));
  let storedPrefix = 0;
  while (storedPrefix < messages.length && stored.has(messages[storedPrefix]!.id)) storedPrefix++;
  const step = normalizeHistoryDropStep(options.step);
  const limit = Math.min(storedPrefix, Math.max(0, messages.length - Math.max(0, Math.floor(options.tail))));
  const cut = Math.floor(limit / step) * step;
  if (cut <= 0) return messages;
  return messages.filter((message, index) => index >= cut || parseExtra(message.extra).visibilityManual === true);
}

/** Chat settings for "Leave stored messages out of Chat History" (Lorebook Keeper and Long-term memory). */
export const RETIRE_STORED_TAIL = { MIN: 0, DEFAULT: 10 } as const;

/**
 * The newest message each memory the chat turned "Leave stored messages out of Chat History" on for has stored:
 * Lorebook Keeper's last successful run, and Long-term memory's own answer. Empty when none applies.
 */
export async function resolveStoredThroughIds(args: {
  chatId: string;
  chatMeta: Record<string, unknown>;
  agentsStore: {
    getLastSuccessfulRunByType(type: string, chatId: string): Promise<{ messageId?: string | null } | null | undefined>;
  };
  longTermMemoryStoredThrough: (chatId: string) => Promise<string | null>;
}): Promise<string[]> {
  const active = (id: string) =>
    args.chatMeta.enableAgents === true &&
    Array.isArray(args.chatMeta.activeAgentIds) &&
    args.chatMeta.activeAgentIds.includes(id);
  const ids: string[] = [];
  if (args.chatMeta.lorebookKeeperRetireStored === true && active("lorebook-keeper")) {
    const run = await args.agentsStore.getLastSuccessfulRunByType("lorebook-keeper", args.chatId);
    if (run?.messageId) ids.push(run.messageId);
  }
  if (args.chatMeta.longTermMemoryRetireStored === true && active("long-term-memory")) {
    const id = await args.longTermMemoryStoredThrough(args.chatId);
    if (id) ids.push(id);
  }
  return ids;
}

/** The newest messages "Leave stored messages out of Chat History" keeps word for word. */
export function resolveRetireStoredTail(value: unknown): number {
  if (value === undefined || value === null) return RETIRE_STORED_TAIL.DEFAULT;
  const parsed = Math.floor(Number(value));
  return Number.isFinite(parsed) && parsed >= RETIRE_STORED_TAIL.MIN ? parsed : RETIRE_STORED_TAIL.DEFAULT;
}

/**
 * Whether `next` changes which summarised messages are hidden: "Hide summarised messages" turns on or off, or,
 * while it stays on, steps turn on or off (the tail then counts back from a different message).
 */
export function summaryHidingChanges(current: Record<string, unknown>, next: Record<string, unknown>): boolean {
  const hide = next.hideSummarisedMessages === true;
  if ((current.hideSummarisedMessages === true) !== hide) return true;
  return hide && chatHistoryDropStep(current) > 1 !== chatHistoryDropStep(next) > 1;
}

/**
 * Hide or show a chat's summarised messages when `next` turns "Hide summarised messages" on or off
 * compared with `current`, or turns steps on or off while it stays on (the hidden set is then worked out again). Turning it on hides each enabled entry's messages, except the recent tail,
 * and records them in the entry's `hiddenMessageIds`; turning it off shows only those again. Returns
 * the summary keys to save with `next`, or nothing when the setting does not change. The caller holds
 * the chat's metadata queue and saves the result in the same write.
 */
export async function summaryHidingPatch(
  storage: {
    listMessages(chatId: string): Promise<Array<{ id: string; extra?: unknown }>>;
    bulkSetHiddenFromAI(chatId: string, messageIds: string[], hidden: boolean): Promise<string[]>;
  },
  chatId: string,
  current: Record<string, unknown>,
  next: Record<string, unknown>,
): Promise<{ summaryEntries?: ChatSummaryEntry[]; summary?: string | null }> {
  if (!summaryHidingChanges(current, next)) return {};
  const hide = next.hideSummarisedMessages === true;

  let entries = normalizeChatSummaryEntries(next.summaryEntries, {
    legacySummary: typeof next.summary === "string" ? next.summary : null,
  });
  const now = new Date().toISOString();
  let nextEntries: ChatSummaryEntry[];

  // Steps changed while hiding stays on: show what the summaries hid, then hide again with the new tail. Messages the
  // user showed or hid by hand keep their choice.
  const recompute = hide && current.hideSummarisedMessages === true;
  if (recompute) entries = await showSummaryHiddenMessages(storage, chatId, entries, now);
  if (hide) {
    const allMessages = await storage.listMessages(chatId);
    const eligibleByEntry = summaryEntryHideCandidates({
      messages: allMessages,
      entries,
      tail: resolveRoleplaySummaryTail(next.summaryTailMessages),
      steppedTailCovered: chatHistoryDropStep(next) > 1 ? enabledSummaryCoverage(entries) : undefined,
      skipShown: recompute,
    });
    const allEligibleIds = Array.from(new Set(eligibleByEntry.flat()));
    const flippedIds = allEligibleIds.length > 0 ? await storage.bulkSetHiddenFromAI(chatId, allEligibleIds, true) : [];
    nextEntries = claimHiddenSummaryMessages(entries, eligibleByEntry, flippedIds, now);
  } else {
    nextEntries = await showSummaryHiddenMessages(storage, chatId, entries, now);
  }

  return { summaryEntries: nextEntries, summary: compileChatSummaryEntries(nextEntries) };
}

/** Show again only the messages the summaries hid, and forget them on the entries. */
async function showSummaryHiddenMessages(
  storage: { bulkSetHiddenFromAI(chatId: string, messageIds: string[], hidden: boolean): Promise<string[]> },
  chatId: string,
  entries: ChatSummaryEntry[],
  now: string,
): Promise<ChatSummaryEntry[]> {
  const summaryOwnedHiddenIds = Array.from(new Set(entries.flatMap((entry) => entry.hiddenMessageIds ?? [])));
  if (summaryOwnedHiddenIds.length > 0) {
    await storage.bulkSetHiddenFromAI(chatId, summaryOwnedHiddenIds, false);
  }
  return entries.map((entry) => {
    if (!entry.hiddenMessageIds?.length) return entry;
    const { hiddenMessageIds: _hiddenMessageIds, ...rest } = entry;
    return { ...rest, updatedAt: now };
  });
}

/** Return the one-based range covered by selected messages in the full chat order. */
export function computeSummaryMessageRange(
  allMessages: readonly { id: string }[],
  selectedMessages: readonly { id: string }[],
): { startIndex: number; endIndex: number } | null {
  const messageIndexes = new Map(allMessages.map((message, index) => [message.id, index + 1]));
  const selectedIndexes = selectedMessages
    .map((message) => messageIndexes.get(message.id))
    .filter((index): index is number => index !== undefined);
  if (selectedIndexes.length === 0) return null;
  return {
    startIndex: Math.min(...selectedIndexes),
    endIndex: Math.max(...selectedIndexes),
  };
}

/**
 * Resolve a summary range between two zero-based chat positions (either order, -1 when a message was not
 * found) to the messages it covers, skipping hidden-from-AI ones, plus its one-based range for the entry.
 * Returns an error (with a stable code for the client) instead when the range is unusable or every message in it
 * is hidden.
 */
export function selectSummaryRangeMessages<T extends { id: string; extra?: unknown }>(
  allMessages: T[],
  startIndex: number,
  endIndex: number,
):
  | { messages: T[]; rangeStartIndex: number; rangeEndIndex: number }
  | { error: string; code: "notFound" | "outside" | "tooLarge" | "hidden" } {
  if (startIndex === -1 || endIndex === -1) {
    return { error: "Summary range messages were not found in this chat", code: "notFound" };
  }
  if (startIndex < 0 || endIndex < 0 || startIndex >= allMessages.length || endIndex >= allMessages.length) {
    return { error: "Summary range is outside this chat's message history", code: "outside" };
  }
  const from = Math.min(startIndex, endIndex);
  const to = Math.max(startIndex, endIndex);
  if (to - from + 1 > 500) {
    return { error: "Summary ranges cannot include more than 500 messages", code: "tooLarge" };
  }
  const messages = allMessages.slice(from, to + 1).filter((message) => !isMessageHiddenFromAI(message));
  if (messages.length === 0) {
    return { error: "No non-hidden messages available for the requested summary range", code: "hidden" };
  }
  return { messages, rangeStartIndex: from + 1, rangeEndIndex: to + 1 };
}

/**
 * Select the messages a non-range rolling summary should cover. Normally the most
 * recent `contextSize` *visible* messages (the historical `visible.slice(-contextSize)`
 * behavior). When a previous summary has already hidden earlier messages, the window is
 * extended back to that summary's hidden boundary, so a protected tail that has drifted
 * beyond the last `contextSize` visible messages is re-summarized and hidden on this run
 * instead of staying visible forever and accumulating (#2879). Because each entry's hide
 * window is `entryMessageIds` minus the tail, the LLM-facing batch and the hide set share
 * this selection; extending it is what lets a stranded tail be reclaimed.
 *
 * The boundary is identified ONLY by messages a live summary entry actually summarized
 * (its `messageIds` / `hiddenMessageIds`) — NOT by the bare `hiddenFromAI` flag. That
 * flag is ambiguous: the user's manual "Hide from AI" toggle writes the same flag, so
 * keying off it would let a stray manual hide on an early message be misread as a summary
 * boundary and balloon the window to (nearly) the whole chat. With no summary-owned
 * hidden message before the window (e.g. the first summary, or only manual hides), the
 * plain last-`size` window is used. Pure: `messages` must be chat-ordered (ascending).
 */
export function selectRollingSummaryMessages<T extends { id: string; extra?: unknown }>(args: {
  messages: T[];
  contextSize: number;
  summaryEntries?: ReadonlyArray<{ enabled?: boolean; hiddenMessageIds?: string[]; messageIds?: string[] }>;
}): T[] {
  const { messages, contextSize } = args;
  const size = Number.isFinite(contextSize) ? Math.max(0, Math.floor(contextSize)) : 0;
  if (size <= 0) return [];
  const visible = messages.filter((message) => !isMessageHiddenFromAI(message));
  // Fewer visible messages than the window — nothing can have drifted out of it.
  if (visible.length <= size) return visible;
  // Ids owned by a live (enabled) summary entry — what it summarized. A manual "Hide from
  // AI" never appears here, so it can't be mistaken for a boundary. We include both
  // `hiddenMessageIds` and `messageIds` so entries created before `hiddenMessageIds`
  // existed (see ChatSummaryEntry) still anchor a boundary; the hidden check in the scan
  // keeps the protected tail (also in `messageIds`, but visible) from being chosen.
  const summaryOwned = new Set<string>();
  for (const entry of Array.isArray(args.summaryEntries) ? args.summaryEntries : []) {
    if (entry?.enabled === false) continue;
    for (const id of Array.isArray(entry?.hiddenMessageIds) ? entry.hiddenMessageIds : []) summaryOwned.add(id);
    for (const id of Array.isArray(entry?.messageIds) ? entry.messageIds : []) summaryOwned.add(id);
  }
  if (summaryOwned.size === 0) return visible.slice(-size);
  // The previous summary's boundary: the most recent hidden message owned by a summary.
  let lastBoundaryIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (isMessageHiddenFromAI(messages[i]!) && summaryOwned.has(messages[i]!.id)) {
      lastBoundaryIndex = i;
      break;
    }
  }
  // No summary-hidden message precedes the window — keep the plain last-`size` window.
  if (lastBoundaryIndex < 0) return visible.slice(-size);
  // Visible messages accumulated since that boundary. Extend the window to cover all of
  // them when they exceed `size`, pulling a drifted protected tail back into the batch.
  const sinceBoundary = messages
    .slice(lastBoundaryIndex + 1)
    .filter((message) => !isMessageHiddenFromAI(message)).length;
  return visible.slice(-Math.max(size, sinceBoundary));
}

/** Most messages one automatic summary run covers, matching the summary range limit. */
const MAX_AUTOMATIC_SUMMARY_MESSAGES = 500;

/**
 * Decide whether an automatic Roleplay summary is due and which messages it covers.
 *
 * - **Read behind:** the newest `readBehind` assistant replies (and anything after them) wait, like Lorebook
 *   Keeper's Read Behind, so a swipe never replaces a reply a fresh summary covers.
 * - **Anchor:** the later of the last automatic run (`lastAutomaticSummaryMessageId`) and the newest message
 *   any summary entry covers, enabled or not (as Backfill counts them). Backfill, range and manual summaries
 *   therefore move the countdown too, instead of the next turn firing a summary of what they already cover.
 * - **Due** once `interval` user and assistant messages follow the anchor.
 * - **Covers** the visible messages after the anchor (the newest 500 at most), never
 *   what a summary already covers. With no anchor at all (nothing summarized yet), only the newest `interval`
 *   messages, from the start of their user turn; the older history is left to Backfill.
 *
 * `processedMessageId` is the last message this run counted up to, saved as the new
 * `lastAutomaticSummaryMessageId` even when the summary comes back empty or waits for approval.
 * Pure: `messages` must be chat-ordered (ascending).
 */
export function selectAutomaticRoleplaySummary<T extends { id: string; role: string; extra?: unknown }>(args: {
  messages: readonly T[];
  /** Every entry counts as covering its messages, turned off or not. */
  summaryEntries?: ReadonlyArray<{ enabled?: boolean; messageIds?: string[]; hiddenMessageIds?: string[] }>;
  lastAutomaticSummaryMessageId?: string | null;
  interval: number;
  readBehind: unknown;
}): { due: false } | { due: true; messages: T[]; processedMessageId: string } {
  const readBehind = normalizeSummaryReadBehind(args.readBehind);
  let end = args.messages.length;
  if (readBehind > 0) {
    let waiting = 0;
    end = 0;
    for (let index = args.messages.length - 1; index >= 0; index--) {
      if (args.messages[index]!.role === "assistant" && ++waiting === readBehind) {
        end = index;
        break;
      }
    }
  }
  const eligible = args.messages.slice(0, end);
  if (eligible.length === 0) return { due: false };

  const covered = new Set<string>();
  for (const entry of args.summaryEntries ?? []) {
    for (const id of entry?.messageIds ?? []) covered.add(id);
    for (const id of entry?.hiddenMessageIds ?? []) covered.add(id);
  }
  const lastAutomatic = args.lastAutomaticSummaryMessageId?.trim() || null;
  // A last run or a summary past the read-behind cutoff (Read behind was raised, or a manual summary took the
  // newest messages) leaves nothing eligible to summarize after it.
  if (args.messages.slice(end).some((message) => message.id === lastAutomatic || covered.has(message.id))) {
    return { due: false };
  }
  let anchorIndex = -1;
  for (let index = eligible.length - 1; index >= 0; index--) {
    const id = eligible[index]!.id;
    if (covered.has(id) || id === lastAutomatic) {
      anchorIndex = index;
      break;
    }
  }
  const after = eligible.slice(anchorIndex + 1);
  const interval = Math.max(1, Math.floor(args.interval));
  const counted = after.filter((message) => message.role === "user" || message.role === "assistant").length;
  if (counted < interval) return { due: false };

  let selected = after.filter((message) => !isMessageHiddenFromAI(message));
  if (anchorIndex < 0) {
    // Back to the start of that user turn, but no further than one more interval: a long run of replies with
    // no user message must not turn the newest interval into the whole history.
    let start = Math.max(0, selected.length - interval);
    const floor = Math.max(0, start - interval);
    while (start > floor && selected[start]!.role !== "user") start--;
    selected = selected.slice(start).slice(-MAX_AUTOMATIC_SUMMARY_MESSAGES);
  } else if (selected.length > MAX_AUTOMATIC_SUMMARY_MESSAGES) {
    // The oldest pending batch first; the marker stops after it, so the next run picks up the rest.
    selected = selected.slice(0, MAX_AUTOMATIC_SUMMARY_MESSAGES);
    return { due: true, messages: selected, processedMessageId: selected.at(-1)!.id };
  }
  return { due: true, messages: selected, processedMessageId: eligible.at(-1)!.id };
}
