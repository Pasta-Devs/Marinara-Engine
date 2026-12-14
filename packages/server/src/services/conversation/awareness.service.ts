// Service: Cross-Chat Awareness
// Builds an <awareness> context block for conversation mode.
// Pulls recent messages from OTHER chats that share a character,
// so the character naturally "remembers" what's happening elsewhere.

import type { WrapFormat } from "@marinara-engine/shared";

import { eq } from "../../db/file-query.js";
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
} from "./timezone.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { logger } from "../../lib/logger.js";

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

function isMessageHiddenFromAI(message: { extra?: unknown }): boolean {
  return parseJsonRecord(message.extra).hiddenFromAI === true;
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
 * Build the <awareness> context block for a specific chat.
 *
 * @param db - Database connection
 * @param currentChatId - The chat we're currently generating for (excluded)
 * @param characterIds - Character IDs in the current chat
 * @param characterNames - Map of characterId → display name
 * @param userName - The user/persona name
 * @param userMessage - The user's latest message (for temporal keyword scanning)
 * @param maxTokenEstimate - Rough token budget (chars / 4). Default ~1500 tokens.
 * @param wrapFormat - Structural format selected by the active prompt preset.
 */
export async function buildAwarenessBlock(
  db: DB,
  currentChatId: string,
  characterIds: string[],
  characterNames: Map<string, string>,
  userName: string,
  userMessage: string,
  maxTokenEstimate = 1500,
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
    })
    .from(chats)
    .where(eq(chats.mode, "conversation"));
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

  const chatMessages = new Map<
    string,
    { chatName: string; members: string[]; userName: string; messages: MessageRow[] }
  >();

  for (const chat of siblingChats) {
    const charIds: string[] = JSON.parse(chat.characterIds);
    const memberNames = charIds.map((id) => characterNames.get(id) ?? "Unknown");
    const chatUserName = await resolveChatPersonaName(chat);
    memberNames.push(chatUserName);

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
    const filteredRows = rows.filter((row) => !isMessageHiddenFromAI(row) && isWithinRequestedWindow(row.createdAt));

    if (filteredRows.length > 0) {
      chatMessages.set(chat.id, {
        chatName: chat.name,
        members: memberNames,
        userName: chatUserName,
        messages: filteredRows,
      });
    }
  }

  if (chatMessages.size === 0) return null;

  // 4. Format into the awareness block using the active preset's structure.
  // The budget is filled newest first: the most recently active chat goes first, and inside each chat bursts are
  // taken from the newest backwards, so what gets dropped when the window is too big is the oldest part of it.
  const maxChars = maxTokenEstimate * 4; // rough token → char estimate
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
    // Chronological lines under the chat header, built by prepending older bursts in front of newer ones.
    let bodyLines: string[] = [];
    const fits = (lines: string[]) =>
      renderAwareness([...conversationBlocks, formatAwarenessConversationBlock([chatHeader, ...lines], wrapFormat)])
        .length <= maxChars;

    if (!fits([])) break;

    let reachedBudget = false;
    for (let burstIndex = bursts.length - 1; burstIndex >= 0; burstIndex--) {
      const burst = bursts[burstIndex]!;
      const messageLines = burst.map((msg) => {
        const senderName =
          msg.role === "user"
            ? data.userName
            : msg.characterId
              ? (characterNames.get(msg.characterId) ?? "Unknown")
              : "Unknown";
        return `[${fmtTime(msg.createdAt, timeZone)}] ${sanitizePromptLeaf(senderName, wrapFormat)}: ${sanitizePromptLeaf(msg.content, wrapFormat)}`;
      });

      // Keep as many of this burst's newest messages as fit, all of them when the whole burst does.
      // A burst can cross midnight, so a cut burst takes its header from its oldest kept message.
      let kept: string[] = [];
      let dateHeader: string[] = [];
      for (let messageIndex = messageLines.length - 1; messageIndex >= 0; messageIndex--) {
        const candidate = [messageLines[messageIndex]!, ...kept];
        const candidateHeader = dateHeaderFor(burst[messageIndex]!);
        if (!fits([...candidateHeader, ...candidate, ...bodyLines])) break;
        kept = candidate;
        dateHeader = candidateHeader;
      }

      // A burst that cannot add even its newest message ends this chat, and so does one that only partly fit.
      if (kept.length === 0) {
        reachedBudget = true;
        break;
      }
      bodyLines = [...dateHeader, ...kept, ...bodyLines];
      keptMessages += kept.length;
      if (kept.length < messageLines.length) {
        reachedBudget = true;
        break;
      }
    }

    if (bodyLines.length === 0) break;
    conversationBlocks.push(formatAwarenessConversationBlock([chatHeader, ...bodyLines], wrapFormat));
    if (reachedBudget) break;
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
