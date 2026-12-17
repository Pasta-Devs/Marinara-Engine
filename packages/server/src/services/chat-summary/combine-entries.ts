// ──────────────────────────────────────────────
// Combine summary entries: one model call condenses several Chat Summary entries into one entry that takes
// their place (keeping their order and the messages they cover). Used by the summary list's Combine button
// and by "Combine older summaries automatically".
// ──────────────────────────────────────────────
import {
  combineChatSummaryEntryHistory,
  compileChatSummaryEntries,
  createChatSummaryEntry,
  estimateChatSummaryTokens,
  normalizeChatSummaryEntries,
  normalizeChatSummaryTimeframe,
  type ChatSummaryEntry,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import type { BaseLLMProvider } from "../llm/base-provider.js";
import { newId } from "../../utils/id-generator.js";
import {
  formatSummaryEntryForPrompt,
  parseChatSummaryResult,
  resolveChatSummaryCombinePrompt,
  resolveChatSummaryPrompt,
  resolveSummaryPromptWithMacros,
  selectCombineSurroundingEntries,
} from "../generation/roleplay-summary-runtime.js";
import {
  buildRoleplaySummaryPromptContext,
  type SummaryContextMessage,
} from "../generation/roleplay-summary-prompt.js";

const SUMMARY_COMBINE_DEFAULT_CONTEXT_TOKENS = 32_768;
const SUMMARY_COMBINE_MESSAGE_OVERHEAD_TOKENS = 64;

export const SUMMARY_AUTO_COMBINE = { MIN: 2, MAX: 100, SUGGESTED: 10 } as const;

/** Chat setting `summaryAutoCombineAbove`: combine when there are more summaries than this; 0 means off. */
export function normalizeSummaryAutoCombineAbove(value: unknown): number {
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed) || parsed < SUMMARY_AUTO_COMBINE.MIN) return 0;
  return Math.min(SUMMARY_AUTO_COMBINE.MAX, parsed);
}

/**
 * The entries automatic combining folds into a new chapter, or none while the counts are within the limit. Once
 * there are more turned-on summaries outside chapters than the limit, all of them except the newest become one
 * chapter. Chapters are left as written, so older events are not summarised again and again; only when chapters
 * themselves pass the limit (a limit's worth of chapters, which takes a long chat) are all but the newest chapter
 * combined. It runs right after a new summary is saved, the moment Past Events changes anyway, so it costs no extra
 * prompt-cache write.
 */
export function selectEntriesToAutoCombine(entries: readonly ChatSummaryEntry[], above: number): string[] {
  if (above < SUMMARY_AUTO_COMBINE.MIN) return [];
  const enabled = entries.filter((entry) => entry.enabled);
  const loose = enabled.filter((entry) => !entry.chapter);
  const chapters = enabled.filter((entry) => entry.chapter);
  const pick = loose.length > above ? loose : chapters.length > above ? chapters : [];
  return pick
    .slice(0, -1)
    .slice(-SUMMARY_AUTO_COMBINE.MAX)
    .map((entry) => entry.id);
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

export type CombineSummaryEntriesResult =
  | { ok: true; entry: ChatSummaryEntry; entries: ChatSummaryEntry[]; summary: string | null }
  | { ok: false; status: 400 | 404 | 500; error: string };

export async function combineSummaryEntries(args: {
  chatId: string;
  chatMeta: Record<string, unknown>;
  /** The chat row and its messages: the prompts' macros, speaker names and message numbers come from them. */
  db: DB;
  chat: Parameters<typeof buildRoleplaySummaryPromptContext>[0]["chat"];
  allMessages: readonly SummaryContextMessage[];
  entryIds: readonly string[];
  provider: BaseLLMProvider;
  model: string;
  temperatureOptions: Record<string, unknown>;
  summaryMaxTokens: number;
  promptTemplateId: string | null;
  globalSummaryPromptSettings: string | null;
  storage: {
    patchMetadata(
      id: string,
      patch: (meta: Record<string, unknown>) => Record<string, unknown>,
      opts: { withSummaryEntries: true },
    ): Promise<unknown | null | undefined>;
  };
  signal?: AbortSignal;
  /** Throws when the caller's request was cancelled. */
  throwIfAborted?: () => void;
  /** Automatic combining: the new entry is a chapter, which later automatic combines leave alone. */
  chapter?: boolean;
  debugMode?: boolean;
  /** Called with the final prompt messages, for the debug log. */
  onPrompt?: (messages: Array<{ role: "system" | "user"; content: string }>) => void;
}): Promise<CombineSummaryEntriesResult> {
  const checkAborted = args.throwIfAborted ?? (() => undefined);
  const requestedIds = new Set(args.entryIds);
  const currentEntries = normalizeChatSummaryEntries(args.chatMeta.summaryEntries, {
    legacySummary: typeof args.chatMeta.summary === "string" ? args.chatMeta.summary : null,
  });
  const selectedEntries = currentEntries.filter((entry) => requestedIds.has(entry.id));
  if (selectedEntries.length !== requestedIds.size) {
    return { ok: false, status: 400, error: "One or more selected summary entries no longer exist" };
  }
  const effectiveSummaryMaxTokens = Math.min(
    args.summaryMaxTokens,
    args.provider.maxTokensOverrideValue ?? args.summaryMaxTokens,
  );
  const rawSummaryPrompt = resolveChatSummaryPrompt({
    requestedTemplateId: args.promptTemplateId,
    chatMetadata: args.chatMeta,
    globalSettingsValue: args.globalSummaryPromptSettings,
  });
  const rawCombinePrompt = resolveChatSummaryCombinePrompt(args.globalSummaryPromptSettings);
  const messageOrder = new Map<string, number>();
  for (let index = 0; index < args.allMessages.length; index += 1) {
    messageOrder.set(args.allMessages[index]!.id, index + 1);
  }
  const selectedRangeEnds: number[] = [];
  for (const entry of selectedEntries) {
    let resolvedFromIds = false;
    for (const id of entry.messageIds ?? []) {
      const pos = messageOrder.get(id);
      if (pos !== undefined) {
        selectedRangeEnds.push(pos);
        resolvedFromIds = true;
      }
    }
    if (!resolvedFromIds) {
      if (entry.rangeEndIndex !== undefined) selectedRangeEnds.push(entry.rangeEndIndex);
      else if (entry.rangeStartIndex !== undefined) selectedRangeEnds.push(entry.rangeStartIndex);
    }
  }
  const summaryContext = await buildRoleplaySummaryPromptContext({
    db: args.db,
    chat: args.chat,
    chatMeta: args.chatMeta,
    allMessages: args.allMessages,
    rangeEndIndex: selectedRangeEnds.length > 0 ? Math.max(...selectedRangeEnds) : undefined,
    macroSources: [rawSummaryPrompt, rawCombinePrompt],
    model: args.model,
  });
  const summaryPrompt = resolveSummaryPromptWithMacros(rawSummaryPrompt, summaryContext.macroContext);
  const combinePrompt = resolveSummaryPromptWithMacros(rawCombinePrompt, summaryContext.macroContext);
  const sourceText = selectedEntries
    .map(
      (entry, index) =>
        `Summary ${index + 1} (${formatSummaryEntryForPrompt(entry, summaryContext.messageNumbers).replace(":\n", "):\n")}`,
    )
    .join("\n\n");
  const inputBudget = Math.max(
    0,
    (args.provider.maxContextValue ?? SUMMARY_COMBINE_DEFAULT_CONTEXT_TOKENS) -
      effectiveSummaryMaxTokens -
      estimateChatSummaryTokens(summaryPrompt) -
      estimateChatSummaryTokens(combinePrompt) -
      SUMMARY_COMBINE_MESSAGE_OVERHEAD_TOKENS,
  );
  if (estimateChatSummaryTokens(sourceText) > inputBudget) {
    return { ok: false, status: 400, error: "Selected summaries are too large to combine at once" };
  }
  // The summaries just before and after the combined ones go along as context, as far as the budget allows.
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
    if (estimateChatSummaryTokens(candidate) <= inputBudget) {
      combineBody = candidate;
      break;
    }
  }
  const combineMessages: Array<{ role: "system" | "user"; content: string }> = [
    { role: "system", content: summaryPrompt },
    { role: "user", content: `${combinePrompt}\n\n${combineBody}` },
  ];
  args.onPrompt?.(combineMessages);
  checkAborted();
  const result = await args.provider.chatComplete(combineMessages, {
    model: args.model,
    ...args.temperatureOptions,
    maxTokens: effectiveSummaryMaxTokens,
    ...(args.debugMode ? { debugMode: true } : {}),
    signal: args.signal,
  });
  checkAborted();
  if (!result.content) return { ok: false, status: 500, error: "No response from AI" };
  const parsedSummary = parseChatSummaryResult(result.content);
  const summaryText = parsedSummary.summary;
  if (!summaryText) return { ok: false, status: 500, error: "No summary returned by AI" };

  let combinedEntry: ChatSummaryEntry | null = null;
  let combinedEntries: ChatSummaryEntry[] = [];
  let combinedSummary: string | null = null;
  const updated = await args.storage.patchMetadata(
    args.chatId,
    (freshMeta) => {
      checkAborted();
      const entries = normalizeChatSummaryEntries(freshMeta.summaryEntries, {
        legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
      });
      const selected = entries.filter((entry) => requestedIds.has(entry.id));
      if (selected.length !== requestedIds.size) {
        throw new Error("One or more selected summary entries changed while they were being combined");
      }
      const messageIds = Array.from(new Set(selected.flatMap((entry) => entry.messageIds ?? [])));
      const hiddenMessageIds = Array.from(new Set(selected.flatMap((entry) => entry.hiddenMessageIds ?? [])));
      const starts = selected.flatMap((entry) => entry.rangeStartIndex ?? []);
      const ends = selected.flatMap((entry) => entry.rangeEndIndex ?? []);
      const now = new Date().toISOString();
      const timeframe = combinedTimeframe(parsedSummary.timeframe, selected);
      combinedEntry = createChatSummaryEntry(
        {
          kind: "rolling",
          origin: "manual",
          title: parsedSummary.title || "Combined summary",
          ...(timeframe ? { timeframe } : {}),
          content: summaryText,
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
          promptTemplateId: args.promptTemplateId,
          ...(args.chapter ? { chapter: true } : {}),
          createdAt: selected[0]?.createdAt ?? now,
          updatedAt: now,
        },
        { createId: newId, now },
      );
      combinedEntries = combineChatSummaryEntryHistory(entries, requestedIds, combinedEntry, now);
      combinedSummary = compileChatSummaryEntries(combinedEntries);
      return { summary: combinedSummary, summaryEntries: combinedEntries };
      // Summary entries live in their own table (#10629): the updater reads and writes them only when asked to.
    },
    { withSummaryEntries: true },
  );
  const entry = combinedEntry as ChatSummaryEntry | null;
  if (!updated || !entry) return { ok: false, status: 404, error: "Chat not found" };
  return { ok: true, entry, entries: combinedEntries, summary: combinedSummary };
}
