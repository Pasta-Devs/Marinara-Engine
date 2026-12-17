import {
  CHAT_SUMMARY_OUTPUT_TOKENS,
  DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT,
  DEFAULT_CHAT_SUMMARY_PROMPT,
  DEFAULT_LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT,
  LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID,
  isLongTermMemoryChatSummaryPromptAllowed,
  normalizeChatSummaryPromptSettings,
  normalizeChatSummaryTimeframe,
  resolveMacros,
  type ChatSummaryEntry,
  type MacroContext,
} from "@marinara-engine/shared";
import { tryParseJsonRecord } from "../../lib/json-repair.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { parseRoleplayUserCommands } from "./roleplay-commands.js";
import { privateNotesForSummaryModel, readRawPrivateNotes, type RawPrivateNote } from "./summary-private-notes.js";

const RETIRED_CHAT_SUMMARY_AGENT_ID = "chat-summary";
const DEFAULT_AUTOMATIC_SUMMARY_INTERVAL = 5;
const MIN_AUTOMATIC_SUMMARY_INTERVAL = 1;
const MAX_AUTOMATIC_SUMMARY_INTERVAL = 200;
const MIN_SUMMARY_CONTEXT_SIZE = 5;
const MAX_SUMMARY_CONTEXT_SIZE = 500;

const ESCAPED_OPEN_MACRO_SENTINEL = "\x1fMARINARA_SUMMARY_ESC_OPEN\x1f";
const ESCAPED_CLOSE_MACRO_SENTINEL = "\x1fMARINARA_SUMMARY_ESC_CLOSE\x1f";

const GENERIC_SUMMARY_TITLES = new Set(["manual summary", "automated summary", "legacy summary"]);

export const CONTINUE_ASSISTANT_MESSAGE_PROMPT = "Your last message got cut off! Please, continue!";
export const CONTINUE_ASSISTANT_MESSAGE_DIRECT_PROMPT =
  "Your last message got cut off. Continue it exactly from where it stopped. Your output will be appended directly to the final character of that message with no newline or separator. Do not restart, repeat, or add leading whitespace.";

export interface RoleplaySummaryChatLogMessage {
  id?: string;
  role: string;
  content: string;
  characterId?: string | null;
  extra?: unknown;
}

export interface RoleplaySummaryChatLogOptions {
  /** 1-based message numbers keyed by message ID; falls back to 1-based position within the passed array. */
  messageNumbers?: ReadonlyMap<string, number>;
  /** Character names keyed by character ID. */
  characterNames?: ReadonlyMap<string, string>;
  /** Fallback name for assistant messages without characterId in single-character chats. */
  defaultCharacterName?: string | null;
  /** Active chat persona name used when a user message carries no personaSnapshot.name. */
  personaName?: string | null;
  /** Chat character roster IDs (in order) used to detect visibility-restricted messages. */
  rosterCharacterIds?: readonly string[];
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function resolveLogSpeakerName(
  message: RoleplaySummaryChatLogMessage,
  extra: Record<string, unknown>,
  options?: RoleplaySummaryChatLogOptions,
): string {
  if (message.role === "user") {
    const snapshot =
      extra.personaSnapshot && typeof extra.personaSnapshot === "object" && !Array.isArray(extra.personaSnapshot)
        ? (extra.personaSnapshot as Record<string, unknown>)
        : null;
    const snapshotName = typeof snapshot?.name === "string" ? snapshot.name.trim() : "";
    if (snapshotName) return snapshotName;
    const activePersona = options?.personaName?.trim();
    if (activePersona) return activePersona;
    return "User";
  }

  const charName = message.characterId ? options?.characterNames?.get(message.characterId)?.trim() : "";
  if (charName) return charName;

  if (message.role === "narrator") return "Narrator";
  if (message.role === "assistant") {
    const fallbackChar = options?.defaultCharacterName?.trim();
    return fallbackChar || "Assistant";
  }
  if (message.role === "system") return "System";
  return message.role || "Message";
}

function formatMessageVisibilityPrefix(
  extra: Record<string, unknown>,
  options?: RoleplaySummaryChatLogOptions,
): string {
  const rosterIds = options?.rosterCharacterIds;
  if (!rosterIds || rosterIds.length === 0) return "";
  const hiddenIds = new Set(readStringArray(extra.hiddenFromAICharacterIds));
  if (hiddenIds.size === 0) return "";
  const visibleIds = rosterIds.filter((id) => !hiddenIds.has(id));
  if (visibleIds.length >= rosterIds.length) return "";
  const visibleNames = visibleIds.map((id) => options?.characterNames?.get(id)?.trim() || id);
  return `[Message visibility: only ${JSON.stringify(visibleNames)} can know this message.]\n`;
}

export function formatRoleplaySummaryChatLog(
  messages: readonly RoleplaySummaryChatLogMessage[],
  mode = "roleplay",
  options?: RoleplaySummaryChatLogOptions,
): string {
  return messages
    .map((message, index) => {
      const content =
        mode === "roleplay" && message.role === "user"
          ? parseRoleplayUserCommands(message.content).content
          : message.content;
      const extra = parseJsonRecord(message.extra);
      const messageNumber =
        message.id && options?.messageNumbers?.has(message.id) ? options.messageNumbers.get(message.id)! : index + 1;
      const speaker = resolveLogSpeakerName(message, extra, options);
      const visibilityPrefix = formatMessageVisibilityPrefix(extra, options);
      return `${visibilityPrefix}#${messageNumber} ${speaker}: ${content}`;
    })
    .join("\n\n");
}

/**
 * Unescape template-escaped double braces (`\{\{` / `\}\}`) into literal `{{` / `}}`.
 * Used exclusively by summary and combine prompts so authors can include literal
 * macro examples (such as `\{\{#if char == "Name"\}\}`) for the summary model to emit.
 */
export function unescapeSummaryMacroBraces(text: string): string {
  return text.replace(/\\\{\\\{/gu, "{{").replace(/\\\}\\\}/gu, "}}");
}

/**
 * Resolve macros in a summary or combine prompt without mutating the caller's variables.
 * Backslash-escaped braces (`\{\{` / `\}\}`) written in the template are protected before
 * macro evaluation and restored as literal `{{` / `}}` afterward, while resolved macro
 * values themselves are never altered.
 */
export function resolveSummaryPromptWithMacros(template: string, macroCtx: MacroContext): string {
  const protectedTemplate = template
    .replace(/\\\{\\\{/gu, ESCAPED_OPEN_MACRO_SENTINEL)
    .replace(/\\\}\\\}/gu, ESCAPED_CLOSE_MACRO_SENTINEL);
  const previewCtx: MacroContext = {
    ...macroCtx,
    variables: { ...macroCtx.variables },
    localVariables: macroCtx.localVariables ? { ...macroCtx.localVariables } : undefined,
  };
  const resolved = resolveMacros(protectedTemplate, previewCtx, { trimResult: false });
  return resolved.replaceAll(ESCAPED_OPEN_MACRO_SENTINEL, "{{").replaceAll(ESCAPED_CLOSE_MACRO_SENTINEL, "}}");
}

interface PositionedSummaryEntry {
  entry: ChatSummaryEntry;
  index: number;
  hasRange: boolean;
  start: number;
  end: number;
}

function resolveSummaryEntryBounds(
  entry: ChatSummaryEntry,
  messageOrder?: ReadonlyMap<string, number>,
): { start: number; end: number } | null {
  if (messageOrder && entry.messageIds?.length) {
    let minPos = Infinity;
    let maxPos = -Infinity;
    for (const id of entry.messageIds) {
      const pos = messageOrder.get(id);
      if (pos !== undefined) {
        if (pos < minPos) minPos = pos;
        if (pos > maxPos) maxPos = pos;
      }
    }
    if (Number.isFinite(minPos) && Number.isFinite(maxPos)) {
      return { start: minPos, end: maxPos };
    }
  }
  const start = entry.rangeStartIndex ?? entry.rangeEndIndex;
  const end = entry.rangeEndIndex ?? entry.rangeStartIndex;
  if (start === undefined || end === undefined) return null;
  return { start: Math.min(start, end), end: Math.max(start, end) };
}

function positionSummaryEntries(
  entries: readonly ChatSummaryEntry[],
  messageOrder?: ReadonlyMap<string, number>,
): PositionedSummaryEntry[] {
  return entries.map((entry, index) => {
    const bounds = resolveSummaryEntryBounds(entry, messageOrder);
    return {
      entry,
      index,
      hasRange: bounds !== null,
      start: bounds ? bounds.start : -1,
      end: bounds ? bounds.end : -1,
    };
  });
}

function isRangeLabelTitle(title: string, start: number, end: number): boolean {
  const normalized = title.trim().toLowerCase();
  if (!normalized) return true;
  if (GENERIC_SUMMARY_TITLES.has(normalized)) return true;
  // A range title from before messages were deleted no longer matches the live range, but is still a range.
  if (/^messages?\s+#?\d+(?:\s*[–-]\s*#?\d+)?$/u.test(normalized)) return true;
  const variants = new Set([
    `messages #${start}–#${end}`,
    `messages #${start}-#${end}`,
    `messages ${start}–${end}`,
    `messages ${start}-${end}`,
    ...(start === end ? [`message #${start}`, `messages #${start}`, `messages ${start}`] : []),
  ]);
  return variants.has(normalized);
}

/**
 * Format a summary entry with its current message range and non-generic title for summary/combine prompts.
 * With `characterNames` (id → name), its private notes follow, saying who knows each (#10960); Combine passes
 * none, as it shortens only the shared text.
 */
export function formatSummaryEntryForPrompt(
  entry: ChatSummaryEntry,
  messageOrder?: ReadonlyMap<string, number>,
  characterNames?: ReadonlyMap<string, string>,
): string {
  // The summary model has always seen an unranged entry under its own title, generic or not.
  const header = formatSummaryEntryHeader(entry, messageOrder, { keepUnrangedTitle: true }) || "Summary";
  const notes = characterNames ? privateNotesForSummaryModel(entry.privateNotes, characterNames) : "";
  return `${header}:\n${[entry.content.trim(), notes].filter(Boolean).join("\n\n")}`;
}

/**
 * An entry's prompt header, `Messages #X–#Y · <timeframe> — <title>`, leaving out parts it lacks: a generic or
 * range-repeating title, a missing timeframe or range. Empty when the entry has none of them.
 */
export function formatSummaryEntryHeader(
  entry: ChatSummaryEntry,
  messageOrder?: ReadonlyMap<string, number>,
  options: { keepUnrangedTitle?: boolean } = {},
): string {
  const bounds = resolveSummaryEntryBounds(entry, messageOrder);
  const trimmedTitle = entry.title.trim();
  const timeframe = entry.timeframe?.trim() ?? "";
  const rangeLabel = bounds
    ? bounds.start === bounds.end
      ? `Messages #${bounds.start}`
      : `Messages #${bounds.start}–#${bounds.end}`
    : "";
  const title = bounds
    ? isRangeLabelTitle(trimmedTitle, bounds.start, bounds.end)
      ? ""
      : trimmedTitle
    : options.keepUnrangedTitle || !GENERIC_SUMMARY_TITLES.has(trimmedTitle.toLowerCase())
      ? trimmedTitle
      : "";
  const lead = [rangeLabel, timeframe].filter(Boolean).join(" · ");
  return [lead, title].filter(Boolean).join(" — ");
}

/**
 * Select up to `count` enabled summaries immediately preceding `targetRangeStartIndex`
 * in chronological story order. Entries whose range reaches or overlaps `targetRangeStartIndex`
 * are excluded so later events never leak into earlier summaries. Unranged entries sort before
 * ranged entries so ranged summaries win when slicing the most recent `count`, while legacy
 * unranged chats still retain their prior summary context.
 */
export function selectPreviousSummaryEntries(args: {
  entries: readonly ChatSummaryEntry[];
  count: number;
  targetRangeStartIndex?: number;
  messageOrder?: ReadonlyMap<string, number>;
}): ChatSummaryEntry[] {
  const limit = Math.max(0, Math.trunc(args.count));
  if (limit === 0 || args.entries.length === 0) return [];

  const positioned = positionSummaryEntries(args.entries, args.messageOrder).filter((item) => {
    if (!item.entry.enabled || (!item.entry.content.trim() && !item.entry.privateNotes?.length)) return false;
    if (args.targetRangeStartIndex !== undefined && item.hasRange && item.end >= args.targetRangeStartIndex) {
      return false;
    }
    return true;
  });

  positioned.sort((left, right) => {
    if (left.hasRange !== right.hasRange) return left.hasRange ? 1 : -1;
    if (left.hasRange && right.hasRange) {
      if (left.start !== right.start) return left.start - right.start;
      if (left.end !== right.end) return left.end - right.end;
    }
    return left.index - right.index;
  });

  return positioned.slice(-limit).map((item) => item.entry);
}

/**
 * Select up to 1 enabled summary strictly before and 1 strictly after the
 * selected Combine block to provide read-only continuity context.
 */
export function selectCombineSurroundingEntries(args: {
  entries: readonly ChatSummaryEntry[];
  selectedIds: ReadonlySet<string>;
  messageOrder?: ReadonlyMap<string, number>;
}): { before: ChatSummaryEntry | null; after: ChatSummaryEntry | null } {
  if (args.entries.length === 0 || args.selectedIds.size === 0) {
    return { before: null, after: null };
  }

  const positioned = positionSummaryEntries(args.entries, args.messageOrder);
  const selected = positioned.filter((item) => args.selectedIds.has(item.entry.id));
  if (selected.length === 0) return { before: null, after: null };

  const rangedSelected = selected.filter((item) => item.hasRange);
  if (rangedSelected.length > 0) {
    const blockStart = Math.min(...rangedSelected.map((item) => item.start));
    const blockEnd = Math.max(...rangedSelected.map((item) => item.end));

    const candidates = positioned.filter(
      (item) =>
        !args.selectedIds.has(item.entry.id) &&
        item.entry.enabled &&
        item.entry.content.trim().length > 0 &&
        item.hasRange,
    );

    const beforeCandidates = candidates
      .filter((item) => item.end < blockStart)
      .sort((a, b) => a.end - b.end || a.start - b.start || a.index - b.index);
    const afterCandidates = candidates
      .filter((item) => item.start > blockEnd)
      .sort((a, b) => a.start - b.start || a.end - b.end || a.index - b.index);

    return {
      before: beforeCandidates.at(-1)?.entry ?? null,
      after: afterCandidates[0]?.entry ?? null,
    };
  }

  const firstIndex = Math.min(...selected.map((item) => item.index));
  const lastIndex = Math.max(...selected.map((item) => item.index));

  let before: ChatSummaryEntry | null = null;
  for (let i = firstIndex - 1; i >= 0; i -= 1) {
    const candidate = positioned[i]!.entry;
    if (!args.selectedIds.has(candidate.id) && candidate.enabled && candidate.content.trim()) {
      before = candidate;
      break;
    }
  }

  let after: ChatSummaryEntry | null = null;
  for (let i = lastIndex + 1; i < positioned.length; i += 1) {
    const candidate = positioned[i]!.entry;
    if (!args.selectedIds.has(candidate.id) && candidate.enabled && candidate.content.trim()) {
      after = candidate;
      break;
    }
  }

  return { before, after };
}

export function clampRoleplaySummaryInterval(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_AUTOMATIC_SUMMARY_INTERVAL;
  return Math.max(MIN_AUTOMATIC_SUMMARY_INTERVAL, Math.min(MAX_AUTOMATIC_SUMMARY_INTERVAL, Math.trunc(parsed)));
}

export function clampRoleplaySummaryContextSize(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return 50;
  return Math.max(MIN_SUMMARY_CONTEXT_SIZE, Math.min(MAX_SUMMARY_CONTEXT_SIZE, Math.trunc(parsed)));
}

export function clampRoleplaySummaryMaxTokens(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return CHAT_SUMMARY_OUTPUT_TOKENS.DEFAULT;
  return Math.max(CHAT_SUMMARY_OUTPUT_TOKENS.MIN, Math.min(CHAT_SUMMARY_OUTPUT_TOKENS.MAX, Math.trunc(parsed)));
}

export { appendContinuationMessageContent } from "@marinara-engine/shared";

export function isAutomaticRoleplaySummaryEnabled(chatMetadata: Record<string, unknown>): boolean {
  if (chatMetadata.automaticSummaryEnabled === false) return false;
  if (chatMetadata.automaticSummaryEnabled === true) return true;
  const activeAgentIds = Array.isArray(chatMetadata.activeAgentIds) ? chatMetadata.activeAgentIds : [];
  return chatMetadata.enableAgents === true && activeAgentIds.includes(RETIRED_CHAT_SUMMARY_AGENT_ID);
}

export function withoutRetiredChatSummaryAgentIds(chatMetadata: Record<string, unknown>): string[] | undefined {
  if (!Array.isArray(chatMetadata.activeAgentIds)) return undefined;
  return chatMetadata.activeAgentIds.filter((agentId): agentId is string => {
    return typeof agentId === "string" && agentId !== RETIRED_CHAT_SUMMARY_AGENT_ID;
  });
}

export function resolveChatSummaryPromptFromMetadata(chatMetadata: Record<string, unknown>): string {
  return resolveChatSummaryPrompt({
    requestedTemplateId: null,
    chatMetadata,
    globalSettingsValue: null,
  });
}

export function resolveChatSummaryPrompt(args: {
  requestedTemplateId?: string | null;
  chatMetadata: Record<string, unknown>;
  globalSettingsValue?: string | null;
}): string {
  const hasGlobalSettingsValue =
    typeof args.globalSettingsValue === "string" && args.globalSettingsValue.trim().length > 0;
  const globalSettings = normalizeChatSummaryPromptSettings(args.globalSettingsValue);
  const requestedId = typeof args.requestedTemplateId === "string" ? args.requestedTemplateId.trim() : "";
  const selectedId =
    requestedId ||
    globalSettings.activeTemplateId ||
    (!hasGlobalSettingsValue && typeof args.chatMetadata.activeSummaryPromptTemplateId === "string"
      ? args.chatMetadata.activeSummaryPromptTemplateId.trim()
      : "");

  const globalPrompt = resolvePromptFromTemplates(globalSettings.templates, selectedId);
  if (globalPrompt) return globalPrompt;
  if (
    selectedId === LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID &&
    isLongTermMemoryChatSummaryPromptAllowed(args.chatMetadata)
  ) {
    return DEFAULT_LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT;
  }
  // A saved global settings row is authoritative across roleplay chats.
  // Legacy chat-local templates remain a fallback only until the user has saved
  // global summary prompt settings, so old per-chat choices do not silently
  // override the selected global built-in/default behavior.
  if (hasGlobalSettingsValue) return DEFAULT_CHAT_SUMMARY_PROMPT;

  const chatTemplates = Array.isArray(args.chatMetadata.summaryPromptTemplates)
    ? (args.chatMetadata.summaryPromptTemplates as unknown[])
    : [];
  const chatPrompt = resolvePromptFromTemplates(chatTemplates, selectedId);
  if (chatPrompt) return chatPrompt;

  return DEFAULT_CHAT_SUMMARY_PROMPT;
}

export function resolveChatSummaryCombinePrompt(globalSettingsValue?: string | null): string {
  return normalizeChatSummaryPromptSettings(globalSettingsValue).combinePrompt || DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT;
}

export interface ParsedChatSummaryResult {
  summary: string;
  title: string;
  /** The story timeframe the model gave (`timeframe` or `storyTimeframe`), or empty. */
  timeframe: string;
  /** The private notes the model gave (`private` or `privateNotes`), names unchecked (#10960). */
  privateNotes: RawPrivateNote[];
}

export function normalizeChatSummaryTitle(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.replace(/\s+/gu, " ").trim().slice(0, 120);
}

export function parseChatSummaryResult(rawContent: string): ParsedChatSummaryResult {
  const cleaned = rawContent
    .trim()
    .replace(/```(?:json)?\s*/giu, "")
    .replace(/```/gu, "");
  const first = cleaned.indexOf("{");
  const last = cleaned.lastIndexOf("}");
  if (first >= 0) {
    const candidate = cleaned.slice(first, last > first ? last + 1 : undefined);
    const parsed = tryParseJsonRecord(candidate);
    if (typeof parsed?.summary === "string") {
      return {
        summary: parsed.summary.trim(),
        title: normalizeChatSummaryTitle(parsed.name ?? parsed.title),
        timeframe: normalizeChatSummaryTimeframe(parsed.timeframe ?? parsed.storyTimeframe),
        privateNotes: readRawPrivateNotes(parsed.private ?? parsed.privateNotes),
      };
    }
  }
  return { summary: cleaned.trim(), title: "", timeframe: "", privateNotes: [] };
}

function resolvePromptFromTemplates(templates: unknown[], selectedId: string): string | null {
  if (!selectedId) return null;
  for (const template of templates) {
    if (!template || typeof template !== "object" || Array.isArray(template)) continue;
    const record = template as Record<string, unknown>;
    if (typeof record.id === "string" && record.id.trim() === LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID) continue;
    if (record.id !== selectedId) continue;
    const prompt = typeof record.prompt === "string" ? record.prompt.trim() : "";
    if (prompt) return prompt;
  }
  return null;
}

export function parseChatSummaryText(rawContent: string): string {
  return parseChatSummaryResult(rawContent).summary;
}
