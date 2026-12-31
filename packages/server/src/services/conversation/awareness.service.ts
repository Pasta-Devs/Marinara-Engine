// Service: Cross-Chat Awareness
// Builds an <awareness> context block for conversation mode.
// Pulls recent messages from OTHER chats that share a character,
// so the character naturally "remembers" what's happening elsewhere.

import {
  estimateTextTokens,
  sliceTextToTokenBudget,
  type DaySummaryEntry,
  type WrapFormat,
} from "@marinara-engine/shared";

import { and, eq, isNull } from "../../db/file-query.js";
import type { DB } from "../../db/connection.js";
import { chats, messages } from "../../db/schema/index.js";
import { wrapContent } from "../prompt/format-engine.js";
import { sanitizePromptLeaf } from "../prompt/prompt-escaping.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import {
  formatZonedConversationDate,
  formatZonedConversationTime,
  getZonedDayBounds,
  isSameZonedLogicalDay,
  resolveConversationTimeZone,
} from "./timezone.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { logger } from "../../lib/logger.js";
import { normalizeDaySummaries } from "./auto-summary.service.js";
import { conversationRowEvents } from "./chat-events.js";

// Temporal keyword patterns
// Maps regex patterns in the user's message to time windows to pull from.
const TEMPORAL_PATTERNS: Array<{
  pattern: RegExp;
  getWindow: (now: Date, timeZone?: string) => { start: Date; end: Date };
}> = [
  {
    pattern: /\byesterday\b|\blast\s+night\b/i,
    getWindow: (now, timeZone) => getZonedDayBounds(now, timeZone, -1),
  },
  {
    pattern: /\bearlier\s+today\b|\bthis\s+morning\b|\bthis\s+afternoon\b|\btoday\b/i,
    getWindow: (now, timeZone) => ({ start: getZonedDayBounds(now, timeZone).start, end: now }),
  },
  {
    pattern: /\blast\s+week\b|\bthis\s+week\b/i,
    getWindow: (now, timeZone) => ({ start: getZonedDayBounds(now, timeZone, -7).start, end: now }),
  },
  {
    pattern: /\bthe\s+other\s+day\b|\brecently\b|\bfew\s+days\s+ago\b/i,
    getWindow: (now, timeZone) => ({ start: getZonedDayBounds(now, timeZone, -3).start, end: now }),
  },
];

/** Default window: last 1 hour */
function defaultWindow(now = new Date()): { start: Date; end: Date } {
  const end = now;
  const start = new Date(end.getTime() - 1 * 60 * 60 * 1000);
  return { start, end };
}

/**
 * Detect temporal keywords in a user message and return
 * all matching time windows (plus the default 1h window).
 */
function detectTimeWindows(
  userMessage: string,
  now = new Date(),
  timeZone?: string,
): Array<{ start: Date; end: Date }> {
  const windows: Array<{ start: Date; end: Date }> = [defaultWindow(now)];
  for (const { pattern, getWindow } of TEMPORAL_PATTERNS) {
    if (pattern.test(userMessage)) {
      windows.push(getWindow(now, timeZone));
    }
  }
  return windows;
}

/**
 * Merge overlapping time windows into a minimal set.
 */
function mergeWindows(windows: Array<{ start: Date; end: Date }>): Array<{ start: Date; end: Date }> {
  if (windows.length <= 1) return windows;
  const sorted = [...windows].sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: Array<{ start: Date; end: Date }> = [sorted[0]!];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1]!;
    const cur = sorted[i]!;
    if (cur.start.getTime() <= prev.end.getTime()) {
      prev.end = new Date(Math.max(prev.end.getTime(), cur.end.getTime()));
    } else {
      merged.push(cur);
    }
  }
  return merged;
}

interface ChatRow {
  id: string;
  name: string;
  characterIds: string;
  mode: string;
  personaId: string | null;
  personaCharacterId: string | null;
  metadata: unknown;
}

interface MessageRow {
  id: string;
  chatId: string;
  role: string;
  characterId: string | null;
  content: string;
  createdAt: string;
  extra?: unknown;
}

/** Hidden from the AI, or with `/hide N Name` from one of the characters reading the awareness block. */
function isHiddenFromReaders(message: { extra?: unknown }, readers: ReadonlySet<string>): boolean {
  const extra = parseJsonRecord(message.extra);
  if (extra.hiddenFromAI === true) return true;
  const hiddenFrom = Array.isArray(extra.hiddenFromAICharacterIds) ? extra.hiddenFromAICharacterIds : [];
  return hiddenFrom.some((id) => typeof id === "string" && readers.has(id));
}

/**
 * Format a timestamp as HH:MM.
 */
function fmtTime(iso: string, timeZone?: string): string {
  return formatZonedConversationTime(new Date(iso), timeZone);
}

/**
 * Format a date as DD.MM.YYYY.
 */
function fmtDate(iso: string, timeZone?: string): string {
  return formatZonedConversationDate(new Date(iso), timeZone);
}

/**
 * Group messages into conversation bursts.
 * A gap of > 30 minutes between messages starts a new burst.
 */
function groupIntoBursts(msgs: MessageRow[]): MessageRow[][] {
  if (msgs.length === 0) return [];
  const BURST_GAP_MS = 30 * 60 * 1000;
  const bursts: MessageRow[][] = [[msgs[0]!]];
  for (let i = 1; i < msgs.length; i++) {
    const prev = msgs[i - 1]!;
    const cur = msgs[i]!;
    const gap = new Date(cur.createdAt).getTime() - new Date(prev.createdAt).getTime();
    if (gap > BURST_GAP_MS) {
      bursts.push([cur]);
    } else {
      bursts[bursts.length - 1]!.push(cur);
    }
  }
  return bursts;
}

/** Summaries take at most this share of the awareness budget, so the newest messages keep most of it. */
const SUMMARY_BUDGET_SHARE = 4;
/** Below this many tokens of text a day summary is too cut down to be worth its place. */
const MIN_SUMMARY_TOKENS = 15;

const AWARENESS_INTRODUCTION =
  "These are your other active conversations. You naturally remember what happens in them — reference or react to them as a real person would.";

export function formatAwarenessConversationBlock(lines: string[], wrapFormat: WrapFormat): string {
  return wrapContent(lines.join("\n"), "Conversation", wrapFormat, 1);
}

export function formatAwarenessContextBlock(conversationBlocks: string[], wrapFormat: WrapFormat): string {
  return wrapContent(
    [AWARENESS_INTRODUCTION, ...conversationBlocks].filter(Boolean).join("\n\n"),
    "Awareness",
    wrapFormat,
  );
}

/**
 * Build the <awareness> context block for a specific chat: `currentChatId` itself is left out,
 * `userMessage` is scanned for temporal keywords, and `maxTokenEstimate` is what the model's window has room for
 * (`linkedTextBudget`). Past it the oldest messages are left out.
 */
export async function buildAwarenessBlock(
  db: DB,
  currentChatId: string,
  characterIds: string[],
  characterNames: Map<string, string>,
  userName: string,
  userMessage: string,
  maxTokenEstimate: number,
  timeZone?: string,
  wrapFormat: WrapFormat = "xml",
): Promise<string | null> {
  if (characterIds.length === 0) return null;

  // 1. Find all OTHER conversation chats that share at least one character
  const siblingChats: ChatRow[] = [];
  const conversationChats = await db
    .select({
      id: chats.id,
      name: chats.name,
      characterIds: chats.characterIds,
      mode: chats.mode,
      personaId: chats.personaId,
      personaCharacterId: chats.personaCharacterId,
      metadata: chats.metadata,
    })
    .from(chats)
    .where(and(eq(chats.mode, "conversation"), isNull(chats.deletedAt)));
  for (const charId of characterIds) {
    for (const r of conversationChats) {
      let chatCharacterIds: string[] = [];
      try {
        chatCharacterIds = JSON.parse(r.characterIds);
      } catch {
        chatCharacterIds = [];
      }
      if (!chatCharacterIds.includes(charId)) continue;
      if (r.id !== currentChatId && !siblingChats.some((s) => s.id === r.id)) {
        siblingChats.push(r);
      }
    }
  }

  if (siblingChats.length === 0) return null;

  // 2. Detect time windows from user message
  const rawWindows = detectTimeWindows(userMessage, new Date(), timeZone);
  const windows = mergeWindows(rawWindows);

  const isWithinRequestedWindow = (createdAt: string) => {
    const timestamp = new Date(createdAt).getTime();
    return windows.some((window) => timestamp >= window.start.getTime() && timestamp <= window.end.getTime());
  };

  // 3. Pull messages from sibling chats within the time windows
  const charStorage = createCharactersStorage(db);
  const resolveChatPersonaName = async (chat: ChatRow): Promise<string> =>
    (await resolveChatUserIdentity(charStorage, chat))?.name || userName;
  // Other chats have characters this one doesn't: their names come from the library, never "Unknown" (#10961).
  const libraryNames = new Map<string, Promise<string | null>>();
  const nameOf = (id: string): Promise<string | null> => {
    const known = characterNames.get(id);
    if (known) return Promise.resolve(known);
    let found = libraryNames.get(id);
    if (!found) {
      found = charStorage
        .getById(id)
        .then((row) => {
          const name = row ? parseJsonRecord(row.data).name : null;
          return typeof name === "string" && name.trim() ? name : null;
        })
        .catch(() => null);
      libraryNames.set(id, found);
    }
    return found;
  };
  const readers = new Set(characterIds);

  const chatMessages = new Map<
    string,
    {
      chatName: string;
      members: string[];
      userName: string;
      messages: MessageRow[];
      /** Each kept message as its prompt line(s), without the time. */
      lines: Map<MessageRow, string>;
      /** Times of every message in the chat, in or out of the requested window, oldest first. */
      allTimes: number[];
      daySummaries: Record<string, DaySummaryEntry>;
      /** Rows hidden from one of the reading characters: their days' summaries would tell it what the hide keeps out. */
      withheldRows: MessageRow[];
      rolloverHour: number;
      summaryTimeZone: string | undefined;
    }
  >();

  for (const chat of siblingChats) {
    const charIds: string[] = JSON.parse(chat.characterIds);
    const characterMemberNames: string[] = [];
    for (const id of charIds) {
      const name = await nameOf(id);
      if (name) characterMemberNames.push(name);
    }
    const chatUserName = await resolveChatPersonaName(chat);
    const memberNames = [...characterMemberNames, chatUserName];

    const rows = (await db
      .select({
        id: messages.id,
        chatId: messages.chatId,
        role: messages.role,
        characterId: messages.characterId,
        content: messages.content,
        createdAt: messages.createdAt,
        extra: messages.extra,
      })
      .from(messages)
      .where(eq(messages.chatId, chat.id))
      .orderBy(messages.createdAt)) as MessageRow[];
    const windowRows = rows.filter(
      (row) => !isHiddenFromReaders(row, readers) && isWithinRequestedWindow(row.createdAt),
    );
    // Each row as what happened: speakers of a Merged group reply on their own lines, story cards and "Passed to" as
    // events. A row with nothing to say is left out.
    const lines = new Map<MessageRow, string>();
    for (const row of windowRows) {
      const events = await conversationRowEvents(row, {
        personaName: chatUserName,
        characterName: nameOf,
        memberNames: characterMemberNames,
      });
      if (events.length === 0) continue;
      lines.set(
        row,
        events
          .map((event) =>
            event.speaker
              ? `${sanitizePromptLeaf(event.speaker, wrapFormat)}: ${sanitizePromptLeaf(event.text, wrapFormat)}`
              : `(${sanitizePromptLeaf(event.text, wrapFormat)})`,
          )
          .join("\n"),
      );
    }
    const filteredRows = windowRows.filter((row) => lines.has(row));

    if (filteredRows.length > 0) {
      const metadata = parseJsonRecord(chat.metadata);
      chatMessages.set(chat.id, {
        chatName: chat.name,
        members: memberNames,
        userName: chatUserName,
        messages: filteredRows,
        lines,
        allTimes: rows.map((row) => new Date(row.createdAt).getTime()),
        daySummaries: normalizeDaySummaries(metadata.daySummaries),
        withheldRows: rows.filter(
          (row) => parseJsonRecord(row.extra).hiddenFromAI !== true && isHiddenFromReaders(row, readers),
        ),
        rolloverHour: Math.max(0, Math.min(11, Math.floor(Number(metadata.dayRolloverHour ?? 4) || 0))),
        // Summaries are keyed by days in the sibling chat's own timezone, which can differ from this chat's.
        summaryTimeZone: resolveConversationTimeZone(metadata) ?? timeZone,
      });
    }
  }

  if (chatMessages.size === 0) return null;

  // 4. Format into the awareness block using the active preset's structure.
  // The budget is filled newest first: the most recently active chat goes first, and inside each chat bursts are
  // taken from the newest backwards, so what gets dropped when the window is too big is the oldest part of it.
  const conversationBlocks: string[] = [];
  const renderAwareness = (blocks: string[]) => formatAwarenessContextBlock(blocks, wrapFormat);
  const lastMessageTime = (data: { messages: MessageRow[] }) =>
    new Date(data.messages[data.messages.length - 1]!.createdAt).getTime();
  const chatsByRecency = [...chatMessages.values()].sort((a, b) => lastMessageTime(b) - lastMessageTime(a));
  const today = new Date();
  // Bursts from an earlier day than today carry a date header, dated by their first line that is kept.
  const dateHeaderFor = (msg: MessageRow) =>
    isSameZonedLogicalDay(new Date(msg.createdAt), today, timeZone) ? [] : [`[${fmtDate(msg.createdAt, timeZone)}]`];
  let keptMessages = 0;
  let windowMessages = 0;
  for (const data of chatsByRecency) windowMessages += data.messages.length;

  for (const data of chatsByRecency) {
    const bursts = groupIntoBursts(data.messages);
    const safeChatName = sanitizePromptLeaf(data.chatName, wrapFormat);
    const safeMembers = data.members.map((member) => sanitizePromptLeaf(member, wrapFormat)).join(", ");
    const chatHeader = `Chat: ${safeChatName} (${safeMembers})`;
    const headerBlock = formatAwarenessConversationBlock([chatHeader], wrapFormat);
    const room = maxTokenEstimate - estimateTextTokens(renderAwareness([...conversationBlocks, headerBlock]));
    if (room < 0) break;

    // A line takes the same room wherever it stands, so each is measured once: a full window can hold thousands.
    const headerTokens = estimateTextTokens(renderAwareness([headerBlock]));
    const lineTokens = (line: string) =>
      estimateTextTokens(renderAwareness([formatAwarenessConversationBlock([chatHeader, line], wrapFormat)])) -
      headerTokens +
      1;
    const measured = new Map<MessageRow, { line: string; tokens: number; dateHeader: string[]; dateTokens: number }>();
    const measure = (msg: MessageRow) => {
      let found = measured.get(msg);
      if (!found) {
        const line = `[${fmtTime(msg.createdAt, timeZone)}] ${data.lines.get(msg)!}`;
        const dateHeader = dateHeaderFor(msg);
        found = {
          line,
          tokens: lineTokens(line),
          dateHeader,
          dateTokens: dateHeader[0] ? lineTokens(dateHeader[0]) : 0,
        };
        measured.set(msg, found);
      }
      return found;
    };

    // Fill newest first, keeping at most `limit` messages.
    const fill = (limit = Infinity) => {
      // Chronological lines under the chat header, built by prepending older bursts in front of newer ones.
      let bodyLines: string[] = [];
      let kept = 0;
      let used = 0;
      let reachedBudget = false;
      for (let burstIndex = bursts.length - 1; burstIndex >= 0; burstIndex--) {
        const burst = bursts[burstIndex]!;

        // Keep as many of this burst's newest messages as fit, all of them when the whole burst does.
        // A burst can cross midnight, so a cut burst takes its header from its oldest kept message.
        const newestFirst: string[] = [];
        let burstTokens = 0;
        let dateHeader: string[] = [];
        let dateTokens = 0;
        for (let messageIndex = burst.length - 1; messageIndex >= 0; messageIndex--) {
          if (kept + newestFirst.length >= limit) break;
          const message = measure(burst[messageIndex]!);
          if (used + burstTokens + message.tokens + message.dateTokens > room) break;
          newestFirst.push(message.line);
          burstTokens += message.tokens;
          ({ dateHeader, dateTokens } = message);
        }

        // A burst that cannot add even its newest message ends this chat, and so does one that only partly fit.
        if (newestFirst.length === 0) {
          reachedBudget = true;
          break;
        }
        bodyLines = [...dateHeader, ...newestFirst.reverse(), ...bodyLines];
        used += burstTokens + dateTokens;
        kept += newestFirst.length;
        if (newestFirst.length < burst.length) {
          reachedBudget = true;
          break;
        }
      }
      return { bodyLines, kept, used, reachedBudget };
    };

    // When older messages are cut, the chat's stored day summaries stand in for the days they came from, above the
    // kept messages. They cost no model call and are written into the room the messages leave, newest cut day first,
    // up to a quarter of the budget. If not even the newest cut day's summary fits, the oldest kept message gives way,
    // one at a time, until it does or until a quarter of the budget is free. Today never has a summary yet.
    const summaryCap = Math.floor(maxTokenEstimate / SUMMARY_BUDGET_SHARE);
    const dayKeyOf = (msg: MessageRow, zone: string | undefined) =>
      formatZonedConversationDate(new Date(msg.createdAt), zone, data.rolloverHour);
    const todayKey = formatZonedConversationDate(today, data.summaryTimeZone, data.rolloverHour);
    // Keyed once per message, and only once a summary is looked for: retries below only move the cut boundary.
    let messageKeys: { chat: string[]; server: string[] } | undefined;
    let withheldKeys: Set<string> | undefined;
    // A server-day key that is also the chat's own key for a day it has messages on (in or out of the requested
    // window) belongs to that day, never a legacy one. Days only move forward with time, so a binary search over the
    // chat's message times finds the first message on or after that day.
    const dayOrder = (dayKey: string) => {
      const [day, month, year] = dayKey.split(".");
      return Number(`${year}${month}${day}`);
    };
    const ownDayCache = new Map<string, boolean>();
    const isOwnChatDay = (dayKey: string) => {
      if (dayKey === todayKey) return true;
      let own = ownDayCache.get(dayKey);
      if (own === undefined) {
        const target = dayOrder(dayKey);
        const keyAt = (index: number) =>
          formatZonedConversationDate(new Date(data.allTimes[index]!), data.summaryTimeZone, data.rolloverHour);
        let low = 0;
        let high = data.allTimes.length;
        while (low < high) {
          const middle = (low + high) >>> 1;
          if (dayOrder(keyAt(middle)) < target) low = middle + 1;
          else high = middle;
        }
        own = low < data.allTimes.length && keyAt(low) === dayKey;
        ownDayCache.set(dayKey, own);
      }
      return own;
    };
    // The stored summaries of the days the `cutCount` oldest messages came from, newest day first.
    const cutDaySummaries = (cutCount: number) => {
      if (!messageKeys) {
        const chat = data.messages.map((msg) => dayKeyOf(msg, data.summaryTimeZone));
        const server = data.messages.map((msg) => dayKeyOf(msg, undefined));
        messageKeys = { chat, server };
      }
      const { chat: chatKeys, server: serverKeys } = messageKeys;
      withheldKeys ??= new Set(
        data.withheldRows.flatMap((row) => [dayKeyOf(row, data.summaryTimeZone), dayKeyOf(row, undefined)]),
      );
      const days = new Map<string, DaySummaryEntry>();
      const legacyKeysUsed = new Set<string>();
      for (let index = cutCount - 1; index >= 0; index--) {
        const key = chatKeys[index]!;
        if (key === todayKey || days.has(key) || withheldKeys.has(key)) continue;
        let entry = data.daySummaries[key];
        if (!entry) {
          // Summaries written before the chat had a timezone are keyed by the server's own day.
          const legacyKey = serverKeys[index]!;
          if (
            data.daySummaries[legacyKey] &&
            !legacyKeysUsed.has(legacyKey) &&
            !isOwnChatDay(legacyKey) &&
            !withheldKeys.has(legacyKey)
          ) {
            entry = data.daySummaries[legacyKey];
            legacyKeysUsed.add(legacyKey);
          }
        }
        if (entry) days.set(key, entry);
      }
      return days;
    };
    const summarizeCutDays = (cutCount: number, bodyTokens: number) => {
      const lines: string[] = [];
      let used = 0;
      for (const [key, entry] of cutDaySummaries(cutCount)) {
        const keyDetails = entry.keyDetails.length > 0 ? ` Key details: ${entry.keyDetails.join("; ")}` : "";
        const text = `${entry.summary.trim()}${keyDetails}`.replace(/\s+/g, " ");
        const prefix = `[${key}] Summary of that day: `;
        // The prefix counts against the summaries' share too.
        const textRoom = Math.min(summaryCap, room - bodyTokens) - used - lineTokens(prefix);
        const textTokens = estimateTextTokens(text);
        // A summary that fits whole is kept however short; one that must be cut keeps at least MIN_SUMMARY_TOKENS.
        if (textRoom < Math.min(MIN_SUMMARY_TOKENS, textTokens)) break;
        const fitted = textTokens <= textRoom ? text : `${sliceTextToTokenBudget(text, textRoom - 1)}…`;
        const line = prefix + sanitizePromptLeaf(fitted, wrapFormat);
        const tokens = lineTokens(line);
        if (bodyTokens + used + tokens > room) break;
        lines.unshift(line);
        used += tokens;
      }
      return lines;
    };

    let summaryLines: string[] = [];
    let result = fill();
    // Only shrink when some day the loop could cut has a summary; checked once over every message it could cut.
    const canSummarize =
      result.kept < data.messages.length &&
      Object.keys(data.daySummaries).length > 0 &&
      cutDaySummaries(data.messages.length).size > 0;
    for (let limit = result.kept; canSummarize && limit > 0 && limit < data.messages.length; limit--) {
      const body = limit === result.kept ? result : fill(limit);
      const lines = summarizeCutDays(data.messages.length - body.kept, body.used);
      if (lines.length > 0) {
        summaryLines = lines;
        result = { ...body, reachedBudget: true };
        break;
      }
      if (room - body.used >= summaryCap) break;
    }

    if (result.bodyLines.length === 0) break;
    keptMessages += result.kept;
    conversationBlocks.push(
      formatAwarenessConversationBlock([chatHeader, ...summaryLines, ...result.bodyLines], wrapFormat),
    );
    if (result.reachedBudget) break;
  }

  if (keptMessages < windowMessages) {
    logger.debug(
      "[awareness] Budget of ~%d tokens kept the newest %d of %d messages from other chats",
      maxTokenEstimate,
      keptMessages,
      windowMessages,
    );
  }

  return conversationBlocks.length > 0 ? renderAwareness(conversationBlocks) : null;
}
