import {
  isMessagePinnedToContext,
  normalizeChatSummaryEntries,
  sortChatSummaryEntries,
  type ChatSummaryEntry,
} from "@marinara-engine/shared";
import { getMessageHiddenFromAICharacterIds, isMessageHiddenFromAI } from "./message-history.js";
import { parseExtra } from "./prompt-attachments.js";
import { resolveSummaryEntryBounds } from "./roleplay-summary-runtime.js";

type ChatRow = { id?: string | null; content?: unknown; extra?: unknown };

/** What a history gap marker reads: the whole chat and its saved summaries. */
type HistoryGapSource = { allMessages: readonly ChatRow[]; summaryEntries: unknown };

/**
 * Why a chat message between two sent ones is missing. "hidden": hidden from the model, or summarized away.
 * "dropped": left out by the message limit. Null: nothing the story misses (a commands-only or empty row), or a
 * message hidden from single characters, which a marker would tell them about.
 */
function missingReason(message: ChatRow, covered: ReadonlySet<string>): "hidden" | "dropped" | null {
  const extra = parseExtra(message.extra);
  if (extra.commandOnly === true) return null;
  const hasText = typeof message.content === "string" && message.content.trim().length > 0;
  if (!hasText && !(Array.isArray(extra.attachments) && extra.attachments.length)) return null;
  if (isMessageHiddenFromAI(message)) return "hidden";
  if (getMessageHiddenFromAICharacterIds(message).length) return null;
  return message.id && covered.has(message.id) ? "hidden" : "dropped";
}

/**
 * The sent positions (one-based) as unbroken pieces. Rows the story doesn't miss don't break a piece, so a hidden
 * commands-only reply never splits the range the model is told.
 */
export function presentMessageRanges(
  allMessages: readonly ChatRow[],
  sentPositions: ReadonlySet<number>,
): Array<{ first: number; last: number }> {
  const ranges: Array<{ first: number; last: number }> = [];
  for (const position of [...sentPositions].sort((left, right) => left - right)) {
    const current = ranges.at(-1);
    const joined =
      current &&
      !allMessages.slice(current.last, position - 1).some((message) => missingReason(message, new Set()) !== null);
    if (joined) current.last = position;
    else ranges.push({ first: position, last: position });
  }
  return ranges;
}

/** The story time of a gap, from the summaries covering its first and last message. Timeframes are free text. */
function gapTimeframe(
  entries: readonly ChatSummaryEntry[],
  first: { id: string; position: number },
  last: { id: string; position: number },
  order: ReadonlyMap<string, number>,
): string {
  const covers = (entry: ChatSummaryEntry, edge: { id: string; position: number }) => {
    if (entry.messageIds?.length) return entry.messageIds.includes(edge.id);
    const bounds = resolveSummaryEntryBounds(entry, order);
    return !!bounds && bounds.start <= edge.position && edge.position <= bounds.end;
  };
  // A summary without a timeframe must not hide one that has it.
  const dated = entries.filter((entry) => entry.timeframe?.trim());
  const from = dated.find((entry) => covers(entry, first))?.timeframe?.trim();
  const until = dated
    .filter((entry) => covers(entry, last))
    .at(-1)
    ?.timeframe?.trim();
  if (from && until) return from === until ? from : `${from} → ${until}`;
  if (from) return `from ${from}`;
  return until ? `until ${until}` : "";
}

/**
 * The prompt's messages with a line wherever hidden or summarized messages are missing between two sent ones, such as
 * `[Messages #30–#142 are left out here · Day 1 → Day 3]`. Without it, the replies on both sides read as one scene, and
 * same-role formatting joins them into one turn.
 *
 * Call it last, on messages that still carry their chat ids: then the lines count toward no message limit, depth or
 * scan. A line is a user turn, because a system one is moved out of the history for some providers, and an injection,
 * so context fitting never takes it for the turn being answered.
 *
 * ponytail: context fitting leaves injections in place, so a line can outlive the messages before it. It stays true and
 * costs one line. Upgrade: drop lines whose earlier side was trimmed away.
 */
export function withHistoryGapMarkers<
  T extends { id?: string | null; role: string; content: string; contextKind?: string },
>(messages: T[], source: HistoryGapSource | null): T[] {
  if (!source) return messages;
  const { allMessages } = source;
  const order = new Map<string, number>();
  allMessages.forEach((message, index) => {
    if (message.id) order.set(message.id, index + 1);
  });
  const entries = sortChatSummaryEntries(normalizeChatSummaryEntries(source.summaryEntries)).filter(
    (entry) => entry.enabled,
  );
  const covered = new Set(entries.flatMap((entry) => entry.messageIds ?? []));

  const result: T[] = [];
  let previous: { position: number; end: number } | null = null;
  for (const message of messages) {
    const position = message.id ? order.get(message.id) : undefined;
    if (position !== undefined && previous && position > previous.position + 1) {
      const start = previous.position;
      const missing = allMessages.slice(start, position - 1).map((row, index) => ({
        id: row.id ?? "",
        position: start + index + 1,
        reason: missingReason(row, covered),
      }));
      const hidden = missing.filter((row) => row.reason === "hidden");
      // A pinned message kept from before the limit already says it is from earlier in the chat.
      const afterPin =
        isMessagePinnedToContext(allMessages[start - 1]!.extra) && missing.some((row) => row.reason === "dropped");
      if (hidden.length && !afterPin) {
        const [first, last] = [hidden[0]!, hidden.at(-1)!];
        const range =
          first === last
            ? `Message #${first.position} is left out here`
            : `Messages #${first.position}–#${last.position} are left out here`;
        const text = [range, gapTimeframe(entries, first, last, order)].filter(Boolean).join(" · ");
        // Right after the last message before the gap, so blocks placed before the next one stay next to it.
        result.splice(previous.end, 0, {
          role: "user",
          content: `[${text}]`,
          contextKind: "injection",
        } as T);
      }
    }
    result.push(message);
    if (position !== undefined) previous = { position, end: result.length };
  }
  return result;
}
