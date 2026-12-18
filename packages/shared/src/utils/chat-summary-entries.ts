import type {
  ChatSummaryEntry,
  ChatSummaryEntryKind,
  ChatSummaryEntryOrigin,
  ChatSummaryEntrySource,
  ChatSummaryPrivateNote,
} from "../types/chat.js";
import { estimateTextTokens } from "./token-estimator.js";
import { trimmedStringOrEmpty } from "./trimmed-string.js";

const VALID_KINDS = new Set<ChatSummaryEntryKind>(["rolling"]);
const VALID_ORIGINS = new Set<ChatSummaryEntryOrigin>(["manual", "automated", "legacy"]);
const VALID_SOURCES = new Set<ChatSummaryEntrySource>(["last", "range", "agent"]);

export const MAX_AUTOMATED_CHAT_SUMMARY_ENTRIES = 200;

export type ChatSummaryEntryInput = Partial<ChatSummaryEntry> & {
  content: string;
};

export interface ChatSummaryEntryNormalizeOptions {
  legacySummary?: string | null;
  createId?: () => string;
  now?: string;
}

function defaultNow() {
  return new Date().toISOString();
}

function fallbackId(prefix: string, seed: string) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `${prefix}-${(hash >>> 0).toString(36)}`;
}

/** Longest story timeframe a summary entry keeps. */
export const CHAT_SUMMARY_TIMEFRAME_MAX_LENGTH = 120;

/** A summary's story timeframe on one line, at most 120 characters; empty when there is none. */
export function normalizeChatSummaryTimeframe(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/gu, " ").trim().slice(0, CHAT_SUMMARY_TIMEFRAME_MAX_LENGTH).trim();
}

/** Longest private note an entry keeps, and the most notes it keeps. */
export const CHAT_SUMMARY_PRIVATE_NOTE_MAX_LENGTH = 2_000;
export const CHAT_SUMMARY_PRIVATE_NOTES_MAX = 50;
const CHAT_SUMMARY_PRIVATE_NOTE_SOURCE_MAX_LENGTH = 300;

/**
 * An entry's private notes (#10960): trimmed text, unique character ids, a one-line source label. Notes without
 * text or characters are dropped, and so are exact repeats.
 */
export function normalizeChatSummaryPrivateNotes(value: unknown): ChatSummaryPrivateNote[] {
  if (!Array.isArray(value)) return [];
  const notes: ChatSummaryPrivateNote[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const record = raw as Record<string, unknown>;
    const text = trimmedStringOrEmpty(record.text).slice(0, CHAT_SUMMARY_PRIVATE_NOTE_MAX_LENGTH).trim();
    const characterIds = Array.isArray(record.characterIds)
      ? Array.from(new Set(record.characterIds.map((id) => trimmedStringOrEmpty(id)).filter(Boolean)))
      : [];
    if (!text || characterIds.length === 0) continue;
    const source = trimmedStringOrEmpty(record.source)
      .replace(/\s+/gu, " ")
      .slice(0, CHAT_SUMMARY_PRIVATE_NOTE_SOURCE_MAX_LENGTH)
      .trim();
    const key = JSON.stringify([[...characterIds].sort(), text]);
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push({ characterIds, text, ...(source ? { source } : {}) });
    if (notes.length >= CHAT_SUMMARY_PRIVATE_NOTES_MAX) break;
  }
  return notes;
}

/** Longest source fingerprint an entry keeps (#10996); the server writes `v1:` plus 64 hex characters. */
const CHAT_SUMMARY_SOURCE_FINGERPRINT_MAX_LENGTH = 128;

function normalizeIsoTimestamp(value: unknown, fallback: string) {
  const text = trimmedStringOrEmpty(value);
  return text && !Number.isNaN(Date.parse(text)) ? text : fallback;
}

function normalizePositiveInteger(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
}

function normalizeMessageIds(value: unknown) {
  if (!Array.isArray(value)) return undefined;
  const ids = Array.from(new Set(value.filter((id): id is string => typeof id === "string" && id.trim().length > 0)));
  return ids.length > 0 ? ids : undefined;
}

function sourceFromOrigin(origin: ChatSummaryEntryOrigin): ChatSummaryEntrySource {
  return origin === "automated" ? "agent" : "last";
}

/** Cheap token approximation for UI and metadata. */
export function estimateChatSummaryTokens(content: string): number {
  const normalized = content.trim();
  if (!normalized) return 0;
  return estimateTextTokens(normalized);
}

/** Generate a concise default title from an entry's origin and source metadata. */
export function generateChatSummaryEntryTitle(entry: Pick<ChatSummaryEntry, "origin">): string {
  if (entry.origin === "legacy") return "Legacy summary";
  if (entry.origin === "automated") return "Automated summary";
  return "Manual summary";
}

export function createLegacyChatSummaryEntry(
  summary: string | null | undefined,
  options: ChatSummaryEntryNormalizeOptions = {},
): ChatSummaryEntry | null {
  const content = trimmedStringOrEmpty(summary);
  if (!content) return null;
  const now = options.now ?? defaultNow();
  const id = options.createId?.() ?? fallbackId("summary-legacy", content);
  return {
    id,
    kind: "rolling",
    origin: "legacy",
    title: "Legacy summary",
    content,
    enabled: true,
    sourceMode: "last",
    tokenEstimate: estimateChatSummaryTokens(content),
    createdAt: now,
    updatedAt: now,
  };
}

export function normalizeChatSummaryEntry(
  raw: unknown,
  options: ChatSummaryEntryNormalizeOptions = {},
): ChatSummaryEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Record<string, unknown>;
  const content = trimmedStringOrEmpty(value.content);
  const privateNotes = normalizeChatSummaryPrivateNotes(value.privateNotes);
  // An entry may be private notes alone: a scene no one but its witnesses knows about.
  if (!content && privateNotes.length === 0) return null;

  const now = options.now ?? defaultNow();
  const origin = VALID_ORIGINS.has(value.origin as ChatSummaryEntryOrigin)
    ? (value.origin as ChatSummaryEntryOrigin)
    : "legacy";
  const sourceMode = VALID_SOURCES.has(value.sourceMode as ChatSummaryEntrySource)
    ? (value.sourceMode as ChatSummaryEntrySource)
    : sourceFromOrigin(origin);
  const base: ChatSummaryEntry = {
    id: trimmedStringOrEmpty(value.id) || options.createId?.() || fallbackId("summary", `${origin}:${content}:${now}`),
    kind: VALID_KINDS.has(value.kind as ChatSummaryEntryKind) ? (value.kind as ChatSummaryEntryKind) : "rolling",
    origin,
    title: trimmedStringOrEmpty(value.title),
    content,
    enabled: typeof value.enabled === "boolean" ? value.enabled : true,
    sourceMode,
    tokenEstimate:
      typeof value.tokenEstimate === "number" && Number.isFinite(value.tokenEstimate) && value.tokenEstimate >= 0
        ? Math.round(value.tokenEstimate)
        : estimateChatSummaryTokens(content),
    createdAt: normalizeIsoTimestamp(value.createdAt, now),
    updatedAt: normalizeIsoTimestamp(value.updatedAt, now),
  };

  const timeframe = normalizeChatSummaryTimeframe(value.timeframe);
  if (timeframe) base.timeframe = timeframe;
  if (privateNotes.length > 0) base.privateNotes = privateNotes;
  const messageCount = normalizePositiveInteger(value.messageCount);
  if (messageCount !== undefined) base.messageCount = messageCount;
  const rangeStartIndex = normalizePositiveInteger(value.rangeStartIndex);
  if (rangeStartIndex !== undefined) base.rangeStartIndex = rangeStartIndex;
  const rangeEndIndex = normalizePositiveInteger(value.rangeEndIndex);
  if (rangeEndIndex !== undefined) base.rangeEndIndex = rangeEndIndex;
  const messageIds = normalizeMessageIds(value.messageIds);
  if (messageIds) base.messageIds = messageIds;
  const hiddenMessageIds = normalizeMessageIds(value.hiddenMessageIds);
  if (hiddenMessageIds) base.hiddenMessageIds = hiddenMessageIds;
  const sourceFingerprint = trimmedStringOrEmpty(value.sourceFingerprint).slice(
    0,
    CHAT_SUMMARY_SOURCE_FINGERPRINT_MAX_LENGTH,
  );
  if (sourceFingerprint) base.sourceFingerprint = sourceFingerprint;
  if (value.editedByHand === true) base.editedByHand = true;
  if (typeof value.promptTemplateId === "string") {
    base.promptTemplateId = value.promptTemplateId.trim() || null;
  } else if (value.promptTemplateId === null) {
    base.promptTemplateId = null;
  }
  if (value.chapter === true) base.chapter = true;

  if (!base.title) base.title = generateChatSummaryEntryTitle(base);
  return base;
}

export function createChatSummaryEntry(
  input: ChatSummaryEntryInput,
  options: ChatSummaryEntryNormalizeOptions = {},
): ChatSummaryEntry {
  const entry = normalizeChatSummaryEntry(
    {
      ...input,
      id: input.id || options.createId?.(),
      createdAt: input.createdAt ?? options.now,
      updatedAt: input.updatedAt ?? options.now,
    },
    options,
  );
  if (!entry) {
    throw new Error("Chat summary entry content is required");
  }
  return entry;
}

export function sortChatSummaryEntries(entries: ChatSummaryEntry[]): ChatSummaryEntry[] {
  // Array order is persisted user intent. New summaries append to this order,
  // while combine/reorder operations deliberately place entries within it.
  return [...entries];
}

/**
 * Return entry IDs ordered ascending by saved message range (start, then end),
 * leaving entries without a range at the end in their existing relative order.
 * Returns null when the entries are already in that order.
 */
export function sortChatSummaryEntryIdsByRange(entries: readonly ChatSummaryEntry[]): string[] | null {
  if (entries.length < 2) return null;
  const indexed = entries.map((entry, index) => {
    const hasRange = entry.rangeStartIndex !== undefined || entry.rangeEndIndex !== undefined;
    const rawStart = entry.rangeStartIndex ?? entry.rangeEndIndex;
    const rawEnd = entry.rangeEndIndex ?? entry.rangeStartIndex;
    return {
      id: entry.id,
      index,
      hasRange,
      start: hasRange ? Math.min(rawStart!, rawEnd!) : Infinity,
      end: hasRange ? Math.max(rawStart!, rawEnd!) : Infinity,
    };
  });
  indexed.sort((left, right) => {
    if (left.hasRange !== right.hasRange) return left.hasRange ? -1 : 1;
    if (left.start !== right.start) return left.start - right.start;
    if (left.end !== right.end) return left.end - right.end;
    return left.index - right.index;
  });
  const nextIds = indexed.map((item) => item.id);
  const unchanged = nextIds.every((id, index) => id === entries[index]?.id);
  return unchanged ? null : nextIds;
}

function pruneAutomatedChatSummaryEntries(entries: ChatSummaryEntry[]): ChatSummaryEntry[] {
  const prunable = entries
    .filter(
      (entry) =>
        entry.origin === "automated" && entry.enabled && !(entry.hiddenMessageIds && entry.hiddenMessageIds.length > 0),
    )
    .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt));
  const removeCount = prunable.length - MAX_AUTOMATED_CHAT_SUMMARY_ENTRIES;
  if (removeCount <= 0) return entries;
  const removedIds = new Set(prunable.slice(0, removeCount).map((entry) => entry.id));
  return entries.filter((entry) => !removedIds.has(entry.id));
}

export function normalizeChatSummaryEntries(
  rawEntries: unknown,
  options: ChatSummaryEntryNormalizeOptions = {},
): ChatSummaryEntry[] {
  const seen = new Set<string>();
  const entries = (Array.isArray(rawEntries) ? rawEntries : [])
    .map((entry) => normalizeChatSummaryEntry(entry, options))
    .filter((entry): entry is ChatSummaryEntry => !!entry)
    .map((entry) => {
      if (!seen.has(entry.id)) {
        seen.add(entry.id);
        return entry;
      }
      const replacementId = options.createId?.() ?? fallbackId("summary", `${entry.id}:${entry.content}:${seen.size}`);
      seen.add(replacementId);
      return { ...entry, id: replacementId };
    });

  if (entries.length === 0) {
    const legacy = createLegacyChatSummaryEntry(options.legacySummary, options);
    if (legacy) entries.push(legacy);
  }

  return sortChatSummaryEntries(entries);
}

export function compileChatSummaryEntries(entries: ChatSummaryEntry[]): string | null {
  const compiled = sortChatSummaryEntries(entries)
    .filter((entry) => entry.enabled)
    .map((entry) => entry.content.trim())
    .filter(Boolean)
    .join("\n\n")
    .trim();
  if (!compiled) return null;
  return compiled;
}

/** Message IDs that are no longer covered by an enabled summary after deleting entries. */
export function getChatSummaryMessageIdsToUnhideAfterDelete(
  entries: ChatSummaryEntry[],
  deletedEntryIds: ReadonlySet<string>,
): string[] {
  const deletedCoverage = new Set<string>();
  const retainedCoverage = new Set<string>();

  for (const entry of entries) {
    const deleted = deletedEntryIds.has(entry.id);
    // A deleted entry shows only what it hid itself: an entry that hid nothing has no
    // hiddenMessageIds, and its covered messages may have been hidden by hand since.
    // Retained entries keep their full coverage hidden, so legacy entries that predate
    // hiddenMessageIds still protect what they may have hidden.
    const coverage = deleted ? (entry.hiddenMessageIds ?? []) : (entry.hiddenMessageIds ?? entry.messageIds ?? []);
    const target = deleted ? deletedCoverage : entry.enabled ? retainedCoverage : null;
    if (!target) continue;
    for (const messageId of coverage) target.add(messageId);
  }

  return [...deletedCoverage].filter((messageId) => !retainedCoverage.has(messageId));
}

/**
 * The entries a copy of a chat's first `count` messages keeps, as Branch from here copies them: an entry stays only
 * while it covers messages and every message it covers or hid is `kept`, and its range ends within the copy.
 */
export function chatSummaryEntriesWithin(
  entries: ChatSummaryEntry[],
  kept: Pick<ReadonlySet<string>, "has">,
  count: number,
): ChatSummaryEntry[] {
  return entries.filter((entry) => {
    if (!entry.messageIds?.length || !entry.messageIds.every((id) => kept.has(id))) return false;
    if (entry.rangeEndIndex && entry.rangeEndIndex > count) return false;
    if (entry.hiddenMessageIds && !entry.hiddenMessageIds.every((id) => entry.messageIds!.includes(id))) return false;
    return entry.hiddenMessageIds?.every((id) => kept.has(id)) ?? true;
  });
}

/**
 * The entries a chat keeps once some of its messages are deleted (#10270). `messageIds` is the chat before the delete,
 * in order, and `kept` the messages that remain. An entry whose messages were all deleted goes. A delete that cuts off
 * the end of the chat also drops each entry that covers or hides a cut-off message, though an entry written with no
 * messages stays. Every other entry stays as it is.
 */
export function chatSummaryEntriesAfterDelete(
  entries: ChatSummaryEntry[],
  messageIds: readonly string[],
  kept: ReadonlySet<string>,
): ChatSummaryEntry[] {
  let end = messageIds.length;
  while (end > 0 && !kept.has(messageIds[end - 1]!)) end--;
  const deleted = new Set(messageIds.filter((id) => !kept.has(id)));
  const cut = new Set(messageIds.slice(end));
  return entries.filter((entry) => {
    const covered = entry.messageIds ?? [];
    if (covered.some((id) => deleted.has(id)) && !covered.some((id) => kept.has(id))) return false;
    return !covered.length || !cut.size || ![...covered, ...(entry.hiddenMessageIds ?? [])].some((id) => cut.has(id));
  });
}

export function combineChatSummaryEntryHistory(
  entries: ChatSummaryEntry[],
  sourceEntryIds: ReadonlySet<string>,
  combinedEntry: ChatSummaryEntry,
  now: string,
): ChatSummaryEntry[] {
  const firstIndex = entries.findIndex((entry) => sourceEntryIds.has(entry.id));
  const nextEntries = entries.map((entry) =>
    sourceEntryIds.has(entry.id) ? { ...entry, enabled: false, updatedAt: now } : entry,
  );
  nextEntries.splice(Math.max(0, firstIndex), 0, combinedEntry);
  return normalizeChatSummaryEntries(nextEntries);
}

export function appendChatSummaryEntryToMetadata(
  metadata: Record<string, unknown>,
  input: ChatSummaryEntryInput,
  options: ChatSummaryEntryNormalizeOptions = {},
): { entry: ChatSummaryEntry; entries: ChatSummaryEntry[]; summary: string | null } {
  const entries = normalizeChatSummaryEntries(metadata.summaryEntries, {
    ...options,
    legacySummary: typeof metadata.summary === "string" ? metadata.summary : null,
  });
  const entry = createChatSummaryEntry(input, options);
  const nextEntries = pruneAutomatedChatSummaryEntries(sortChatSummaryEntries([...entries, entry]));
  return {
    entry,
    entries: nextEntries,
    summary: compileChatSummaryEntries(nextEntries),
  };
}
