// Summaries a model writes on request: a Roleplay chat's rolling summary or a combined one, and the day and week
// summaries a Conversation is missing.
import { debugJson, logger, logDebugOverride } from "../../lib/logger.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import {
  CHAT_SUMMARY_PROMPT_SETTINGS_KEY,
  CHAT_SUMMARY_PRIVATE_NOTES_MAX,
  combineChatSummaryEntryHistory,
  compileChatSummaryEntries,
  createChatSummaryEntry,
  estimateChatSummaryTokens,
  normalizeChatSummaryEntries,
  normalizeChatSummaryTimeframe,
  resolveEffectiveChatSummaryPrivateNotes,
  resolveChatSummaryPrivateNotesPrompt,
  resolveEffectiveChatSummaryContextSources,
  resolveEffectiveChatSummaryPreviousCount,
  type ChatSummaryEntry,
} from "@marinara-engine/shared";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { resolveChatSummaryConnection, resolveChatSummaryTemperatureOptions } from "./connection-resolution.js";
import { generateMissingConversationSummaries } from "../conversation/auto-summary.service.js";
import { resolveConversationTimeZone } from "../conversation/timezone.js";
import { newId } from "../../utils/id-generator.js";
import {
  computeSummaryMessageRange,
  selectSummaryRangeMessages,
  selectRollingSummaryMessages,
  parseExtra,
  resolveBaseUrl,
} from "../../routes/generate/generate-route-utils.js";
import {
  clampRoleplaySummaryMaxTokens,
  formatRoleplaySummaryChatLog,
  formatSummaryEntryForPrompt,
  parseChatSummaryResult,
  formatSummaryEntryHeader,
  resolveChatSummaryPrompt,
  resolveChatSummaryCombinePrompt,
  resolveSummaryPromptWithMacros,
  selectCombineSurroundingEntries,
  selectPreviousSummaryEntries,
} from "../generation/roleplay-summary-runtime.js";
import { buildRoleplaySummaryPromptContext } from "../generation/roleplay-summary-prompt.js";
import { formatRoleplaySummaryRequestContent } from "../generation/summary-context-sources.js";
import {
  carryPrivateNotes,
  mapPrivateNotesToCharacters,
  privateNotesAsked,
  withPrivateNotesInstruction,
} from "../generation/summary-private-notes.js";
import { ChatRequestError } from "../chats/chat-request-error.js";
import type { DB } from "../../db/connection.js";
import type { ChatsStorage } from "../chats/chat-records.js";
import { createChatSummaryEntries, throwIfChatSummaryAborted } from "./summary-entries.js";

import {
  fingerprintSummaryMessages,
  isSummaryEntryStale,
  STALE_SUMMARY_SOURCE_FINGERPRINT,
  summarySourceFingerprint,
  summarySourceTexts,
} from "../generation/summary-source-fingerprint.js";

type SummaryRouteChat = NonNullable<Awaited<ReturnType<ChatsStorage["getById"]>>>;
type SummaryRouteMessages = Awaited<ReturnType<ChatsStorage["listMessages"]>>;

/** The model a chat's summaries use, as Generate resolves it, or why there is none. */
export async function resolveRouteSummaryConnection(db: DB, chat: SummaryRouteChat, chatMeta: Record<string, unknown>) {
  const resolved = await resolveChatSummaryConnection({
    chatConnectionId: chat.connectionId,
    chatMetadata: chatMeta,
    connections: createConnectionsStorage(db),
    resolveBaseUrl,
  });
  if (!resolved.ok) {
    if (resolved.warnings.length > 0) {
      logger.warn(
        { chatId: chat.id, warnings: resolved.warnings },
        "[chat-summary] Could not resolve summary connection",
      );
    }
    return { error: resolved.error };
  }
  if (resolved.warnings.length > 0) {
    logger.warn(
      {
        chatId: chat.id,
        connectionId: resolved.connectionId,
        source: resolved.source,
        warnings: resolved.warnings,
      },
      "[chat-summary] Resolved summary connection after fallback",
    );
  }
  return {
    provider: resolved.provider,
    model: resolved.model,
    temperatureOptions: resolveChatSummaryTemperatureOptions(resolved),
  };
}
type RouteSummaryConnection = Exclude<Awaited<ReturnType<typeof resolveRouteSummaryConnection>>, { error: string }>;

/**
 * Summarize some of a chat's messages the way Generate does: the chat's summary prompt and context sources, the
 * earlier summaries, the private-notes instruction when it is on, then the model's reply parsed. Re-summarize uses it
 * too (#10996), leaving out the entry it rewrites. Null when the request was stopped.
 */
export async function summarizeRoleplayMessages(
  db: DB,
  args: {
    chat: SummaryRouteChat;
    chatMeta: Record<string, unknown>;
    allMessages: SummaryRouteMessages;
    selectedMessages: SummaryRouteMessages;
    rangeStartIndex?: number;
    rangeEndIndex?: number;
    promptTemplateId: string | null;
    connection: RouteSummaryConnection;
    debugMode: boolean;
    debugLabel: string;
    signal: AbortSignal;
    /** Left out of the earlier summaries the model reads: the entry being written again. */
    excludeEntryId?: string;
  },
) {
  const { chat, chatMeta, allMessages, selectedMessages, connection, signal } = args;
  const { provider, model } = connection;
  const globalSummaryPromptSettings = await createAppSettingsStorage(db).get(CHAT_SUMMARY_PROMPT_SETTINGS_KEY);
  const rawSummaryPrompt = resolveChatSummaryPrompt({
    requestedTemplateId: args.promptTemplateId,
    chatMetadata: chatMeta,
    globalSettingsValue: globalSummaryPromptSettings,
  });
  // Off, or the Long-term memory prompt: no instruction, so no earlier notes either.
  const privateNotesOn = privateNotesAsked(
    rawSummaryPrompt,
    resolveEffectiveChatSummaryPrivateNotes(chatMeta, globalSummaryPromptSettings),
  );
  const rawPrivateNotesPrompt = privateNotesOn ? resolveChatSummaryPrivateNotesPrompt(globalSummaryPromptSettings) : "";
  const summaryContext = await buildRoleplaySummaryPromptContext({
    db,
    chat,
    chatMeta,
    allMessages,
    selectedMessages,
    rangeEndIndex: args.rangeEndIndex,
    // Lorebook macros load only for these texts, so the private-notes prompt is among them when it is sent.
    macroSources: rawPrivateNotesPrompt ? [rawSummaryPrompt, rawPrivateNotesPrompt] : [rawSummaryPrompt],
    model,
    contextSources: resolveEffectiveChatSummaryContextSources(chatMeta, globalSummaryPromptSettings),
  });
  const chatLog = formatRoleplaySummaryChatLog(
    summaryContext.resolveHistoryMessages(selectedMessages),
    chat.mode,
    summaryContext.chatLogOptions,
  );
  const characterNames = summaryContext.chatLogOptions.characterNames ?? new Map<string, string>();
  const summaryPrompt = withPrivateNotesInstruction(
    resolveSummaryPromptWithMacros(rawSummaryPrompt, summaryContext.macroContext),
    rawSummaryPrompt,
    privateNotesOn,
    resolveSummaryPromptWithMacros(rawPrivateNotesPrompt, summaryContext.macroContext),
  );

  const existingEntries = normalizeChatSummaryEntries(chatMeta.summaryEntries, {
    legacySummary: typeof chatMeta.summary === "string" ? chatMeta.summary : null,
  });
  const previousSummaryCount = resolveEffectiveChatSummaryPreviousCount(chatMeta, globalSummaryPromptSettings);
  // Earlier notes go to the summary model only with the setting on, next to the instruction keeping them apart;
  // with it off, entries of notes alone are left out before the count picks the latest.
  const previousEntries = selectPreviousSummaryEntries({
    entries: existingEntries.filter(
      (entry) => entry.id !== args.excludeEntryId && (privateNotesOn || entry.content.trim()),
    ),
    count: previousSummaryCount,
    targetRangeStartIndex: args.rangeStartIndex,
    messageOrder: summaryContext.messageNumbers,
  });
  const previousSummaryText = previousEntries
    .map((entry) =>
      formatSummaryEntryForPrompt(entry, summaryContext.messageNumbers, privateNotesOn ? characterNames : undefined),
    )
    .join("\n\n");

  const messages: Array<{ role: "system" | "user"; content: string }> = [
    { role: "system", content: summaryPrompt },
    {
      role: "user",
      content: formatRoleplaySummaryRequestContent({
        contextBlock: summaryContext.contextBlock,
        previousSummaryText,
        previousSummaryCount: previousEntries.length,
        chatLog,
      }),
    },
  ];
  logDebugOverride(
    args.debugMode,
    `[debug/chat-summary/${args.debugLabel}] Final prompt messages:\n%s`,
    debugJson(messages),
  );

  throwIfChatSummaryAborted(signal);
  let result;
  try {
    result = await provider.chatComplete(messages, {
      model,
      ...connection.temperatureOptions,
      maxTokens: clampRoleplaySummaryMaxTokens(chatMeta.summaryMaxTokens),
      debugMode: args.debugMode,
      signal,
    });
  } catch (error) {
    if (signal.aborted) return null;
    throw error;
  }
  throwIfChatSummaryAborted(signal);

  if (!result.content) return { error: "No response from AI" };
  const parsedSummary = parseChatSummaryResult(result.content);
  const summaryText = parsedSummary.summary;
  const privateNotes = privateNotesOn ? mapPrivateNotesToCharacters(parsedSummary.privateNotes, characterNames) : [];
  if (!summaryText && privateNotes.length === 0) return { error: "No summary returned by AI" };
  return { parsedSummary, summaryText, privateNotes, privateNotesOn };
}

const SUMMARY_COMBINE_DEFAULT_CONTEXT_TOKENS = 32_768;
const SUMMARY_COMBINE_MESSAGE_OVERHEAD_TOKENS = 64;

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

export async function backfillConversationSummaries(
  db: DB,
  storage: ChatsStorage,
  chatId: string,
  requestBody: unknown,
) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });
  if (chat.mode !== "conversation") throw new ChatRequestError(400, { error: "Not a conversation chat" });

  const body = (requestBody ?? {}) as Record<string, unknown>;
  const maxMissingDays = Math.max(1, Math.min(60, Math.floor(Number(body.maxMissingDays) || 14)));
  const chatMeta = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});

  const connections = createConnectionsStorage(db);
  const resolvedSummaryConnection = await resolveChatSummaryConnection({
    chatConnectionId: chat.connectionId,
    chatMetadata: chatMeta,
    connections,
    resolveBaseUrl,
  });
  if (!resolvedSummaryConnection.ok) {
    throw new ChatRequestError(400, {
      error: resolvedSummaryConnection.error,
      warnings: resolvedSummaryConnection.warnings,
    });
  }
  if (resolvedSummaryConnection.warnings.length > 0) {
    logger.warn(
      {
        chatId,
        connectionId: resolvedSummaryConnection.connectionId,
        source: resolvedSummaryConnection.source,
        warnings: resolvedSummaryConnection.warnings,
      },
      "[conversation-summary] Resolved backfill summary connection after fallback",
    );
  }

  const characterIds: string[] = Array.isArray(chat.characterIds)
    ? chat.characterIds
    : typeof chat.characterIds === "string"
      ? JSON.parse(chat.characterIds)
      : [];
  const charactersStore = createCharactersStorage(db);
  const charIdToName = new Map<string, string>();
  for (const characterId of characterIds) {
    const row = await charactersStore.getById(characterId);
    if (!row) continue;
    try {
      const data = JSON.parse(row.data as string);
      charIdToName.set(characterId, typeof data.name === "string" && data.name.trim() ? data.name : "Character");
    } catch {
      charIdToName.set(characterId, "Character");
    }
  }

  const identity = await resolveChatUserIdentity(charactersStore, chat);
  const personaName = identity?.name ?? "User";

  const allMessages = await storage.listMessages(chatId);
  let startIdx = 0;
  for (let i = allMessages.length - 1; i >= 0; i--) {
    const extra = parseExtra(allMessages[i]!.extra);
    if (extra.isConversationStart) {
      startIdx = i;
      break;
    }
  }
  const scopedMessages = startIdx > 0 ? allMessages.slice(startIdx) : allMessages;

  const result = await generateMissingConversationSummaries({
    messages: scopedMessages,
    metadata: chatMeta,
    provider: resolvedSummaryConnection.provider,
    model: resolvedSummaryConnection.model,
    personaName,
    charIdToName,
    rolloverHour: Math.max(0, Math.min(11, Math.floor((chatMeta.dayRolloverHour as number | undefined) ?? 4))),
    // Key days the way generation does, by the chat's own timezone, so other chats can find them.
    timeZone: resolveConversationTimeZone(chatMeta),
    maxTokens: clampRoleplaySummaryMaxTokens(chatMeta.summaryMaxTokens),
    maxMissingDays,
  });

  for (const failure of result.failedDays) {
    logger.warn(
      { chatId: chatId, date: failure.date, err: failure.error },
      "[conversation-summary] manual backfill failed day summary",
    );
  }
  for (const failure of result.failedWeeks) {
    logger.warn(
      { chatId: chatId, weekKey: failure.weekKey, err: failure.error },
      "[conversation-summary] manual backfill failed week summary",
    );
  }

  const hasNewSummaries =
    Object.keys(result.newlyGeneratedDays).length > 0 || Object.keys(result.newlyConsolidatedWeeks).length > 0;
  if (hasNewSummaries) {
    await storage.patchMetadata(chatId, (freshMeta) => {
      const existingDaySummaries = (freshMeta.daySummaries as Record<string, unknown> | undefined) ?? {};
      const existingWeekSummaries = (freshMeta.weekSummaries as Record<string, unknown> | undefined) ?? {};
      return {
        ...freshMeta,
        daySummaries: { ...existingDaySummaries, ...result.newlyGeneratedDays },
        weekSummaries: { ...existingWeekSummaries, ...result.newlyConsolidatedWeeks },
      };
    });
  }

  return {
    generatedDays: Object.keys(result.newlyGeneratedDays),
    consolidatedWeeks: Object.keys(result.newlyConsolidatedWeeks),
    failedDays: result.failedDays,
    failedWeeks: result.failedWeeks,
    missingDayCount: result.missingDayCount,
    processedDayCount: result.processedDayCount,
    remainingMissingDayCount: result.remainingMissingDayCount,
  };
}

/**
 * Writes a rolling summary of the chat's messages, or combines two or more of its summary entries into one. Answers
 * null when `signal` aborted the model call because the client went away, so the route sends nothing.
 */
export async function generateChatSummary(
  db: DB,
  storage: ChatsStorage,
  chat: NonNullable<Awaited<ReturnType<ChatsStorage["getById"]>>>,
  requestBody: unknown,
  signal: AbortSignal,
) {
  const { metaWithSummaryEntries, appendSummaryEntryHidingMessages } = createChatSummaryEntries(storage);
  const appSettings = createAppSettingsStorage(db);
  const chatMeta = await metaWithSummaryEntries(chat);

  // Accept context size from request body, fall back to chat meta, then default 50.
  // Manual UI generation may also pass inclusive message ID anchors.
  const body = (requestBody ?? {}) as Record<string, unknown>;
  const contextSize = Math.max(
    5,
    Math.min(500, Number(body.contextSize) || (chatMeta.summaryContextSize as number) || 50),
  );
  const requestedRangeStartMessageId = typeof body.rangeStartMessageId === "string" ? body.rangeStartMessageId : null;
  const requestedRangeEndMessageId = typeof body.rangeEndMessageId === "string" ? body.rangeEndMessageId : null;
  const requestedRangeStartIndex =
    typeof body.rangeStartIndex === "number" && Number.isInteger(body.rangeStartIndex) ? body.rangeStartIndex : null;
  const requestedRangeEndIndex =
    typeof body.rangeEndIndex === "number" && Number.isInteger(body.rangeEndIndex) ? body.rangeEndIndex : null;
  const hasRangeByMessageId = !!requestedRangeStartMessageId && !!requestedRangeEndMessageId;
  const hasRangeByIndex = requestedRangeStartIndex !== null && requestedRangeEndIndex !== null;
  const hasRange = hasRangeByMessageId || hasRangeByIndex;
  const requestedSummaryEntryIds = Array.isArray(body.summaryEntryIds)
    ? Array.from(
        new Set(
          body.summaryEntryIds
            .filter((id): id is string => typeof id === "string")
            .map((id) => id.trim())
            .filter(Boolean),
        ),
      )
    : [];
  if (requestedSummaryEntryIds.length === 1) {
    throw new ChatRequestError(400, { error: "Select at least two summary entries to combine" });
  }
  if (requestedSummaryEntryIds.length > 100) {
    throw new ChatRequestError(400, { error: "No more than 100 summary entries can be combined at once" });
  }
  const summaryMaxTokens = clampRoleplaySummaryMaxTokens(chatMeta.summaryMaxTokens);

  const summaryConnection = await resolveRouteSummaryConnection(db, chat, chatMeta);
  if ("error" in summaryConnection) throw new ChatRequestError(400, { error: summaryConnection.error });
  const { provider, model, temperatureOptions: summaryTemperatureOptions } = summaryConnection;

  const requestDebugMode = body.debugMode === true || isDebugAgentsEnabled();

  if (requestedSummaryEntryIds.length >= 2) {
    const currentEntries = normalizeChatSummaryEntries(chatMeta.summaryEntries, {
      legacySummary: typeof chatMeta.summary === "string" ? chatMeta.summary : null,
    });
    const requestedIds = new Set(requestedSummaryEntryIds);
    const selectedEntries = currentEntries.filter((entry) => requestedIds.has(entry.id));
    if (selectedEntries.length !== requestedIds.size) {
      throw new ChatRequestError(400, { error: "One or more selected summary entries no longer exist" });
    }
    // The combined entry carries every note over; refuse before anything changes rather than drop notes at the cap.
    if (
      selectedEntries.reduce((count, entry) => count + (entry.privateNotes?.length ?? 0), 0) >
      CHAT_SUMMARY_PRIVATE_NOTES_MAX
    ) {
      throw new ChatRequestError(400, {
        error: `These summaries hold more than ${CHAT_SUMMARY_PRIVATE_NOTES_MAX} private notes together. Delete some before combining.`,
      });
    }
    const effectiveSummaryMaxTokens = Math.min(summaryMaxTokens, provider.maxTokensOverrideValue ?? summaryMaxTokens);
    const requestedPromptTemplateId =
      typeof body.promptTemplateId === "string" && body.promptTemplateId.trim()
        ? body.promptTemplateId.trim()
        : typeof chatMeta.activeSummaryPromptTemplateId === "string" && chatMeta.activeSummaryPromptTemplateId.trim()
          ? chatMeta.activeSummaryPromptTemplateId.trim()
          : null;
    const [globalSummaryPromptSettings, allMessages] = await Promise.all([
      appSettings.get(CHAT_SUMMARY_PROMPT_SETTINGS_KEY),
      storage.listMessages(chat.id),
    ]);
    const rawSummaryPrompt = resolveChatSummaryPrompt({
      requestedTemplateId: requestedPromptTemplateId,
      chatMetadata: chatMeta,
      globalSettingsValue: globalSummaryPromptSettings,
    });
    const rawCombinePrompt = resolveChatSummaryCombinePrompt(globalSummaryPromptSettings);
    const messageOrder = new Map<string, number>();
    for (let index = 0; index < allMessages.length; index += 1) {
      messageOrder.set(allMessages[index]!.id, index + 1);
    }
    const selectedRangeEnds: number[] = [];
    for (const entry of selectedEntries) {
      let resolvedFromIds = false;
      if (entry.messageIds?.length) {
        for (const id of entry.messageIds) {
          const pos = messageOrder.get(id);
          if (pos !== undefined) {
            selectedRangeEnds.push(pos);
            resolvedFromIds = true;
          }
        }
      }
      if (!resolvedFromIds) {
        if (entry.rangeEndIndex !== undefined) {
          selectedRangeEnds.push(entry.rangeEndIndex);
        } else if (entry.rangeStartIndex !== undefined) {
          selectedRangeEnds.push(entry.rangeStartIndex);
        }
      }
    }
    const selectedRangeEndIndex = selectedRangeEnds.length > 0 ? Math.max(...selectedRangeEnds) : undefined;
    const summaryContext = await buildRoleplaySummaryPromptContext({
      db,
      chat,
      chatMeta,
      allMessages,
      rangeEndIndex: selectedRangeEndIndex,
      macroSources: [rawSummaryPrompt, rawCombinePrompt],
      model,
    });
    const summaryPrompt = resolveSummaryPromptWithMacros(rawSummaryPrompt, summaryContext.macroContext);
    const combinePrompt = resolveSummaryPromptWithMacros(rawCombinePrompt, summaryContext.macroContext);
    const sourceText = selectedEntries
      .map(
        (entry, index) =>
          `Summary ${index + 1} (${formatSummaryEntryForPrompt(entry, summaryContext.messageNumbers).replace(":\n", "):\n")}`,
      )
      .join("\n\n");
    const combinedSummaryInputBudget = Math.max(
      0,
      (provider.maxContextValue ?? SUMMARY_COMBINE_DEFAULT_CONTEXT_TOKENS) -
        effectiveSummaryMaxTokens -
        estimateChatSummaryTokens(summaryPrompt) -
        estimateChatSummaryTokens(combinePrompt) -
        SUMMARY_COMBINE_MESSAGE_OVERHEAD_TOKENS,
    );
    if (estimateChatSummaryTokens(sourceText) > combinedSummaryInputBudget) {
      throw new ChatRequestError(400, { error: "Selected summaries are too large to combine at once" });
    }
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
      if (estimateChatSummaryTokens(candidate) <= combinedSummaryInputBudget) {
        combineBody = candidate;
        break;
      }
    }
    const combineMessages: Array<{ role: "system" | "user"; content: string }> = [
      { role: "system", content: summaryPrompt },
      {
        role: "user",
        content: `${combinePrompt}\n\n${combineBody}`,
      },
    ];
    logDebugOverride(
      requestDebugMode,
      "[debug/chat-summary/combine] Final prompt messages:\n%s",
      debugJson(combineMessages),
    );
    throwIfChatSummaryAborted(signal);
    let result;
    try {
      result = await provider.chatComplete(combineMessages, {
        model,
        ...summaryTemperatureOptions,
        maxTokens: effectiveSummaryMaxTokens,
        debugMode: requestDebugMode,
        signal,
      });
    } catch (error) {
      if (signal.aborted) return null;
      throw error;
    }
    throwIfChatSummaryAborted(signal);
    if (!result.content) {
      throw new ChatRequestError(500, { error: "No response from AI" });
    }
    // Combine shortens the shared text only; any `private` it returns is ignored, the notes are carried over.
    const parsedSummary = parseChatSummaryResult(result.content);
    const summaryText = parsedSummary.summary;
    // An empty reply may only stand in for selected summaries that had no shared text either (notes alone).
    if (!summaryText && selectedEntries.some((entry) => entry.content.trim())) {
      throw new ChatRequestError(500, { error: "No summary returned by AI" });
    }

    let combinedEntry: ChatSummaryEntry | null = null;
    let combinedEntries: ChatSummaryEntry[] = [];
    let combinedSummary: string | null = null;
    throwIfChatSummaryAborted(signal);
    const updatedChat = await storage.patchMetadata(
      chat.id,
      (freshMeta) => {
        throwIfChatSummaryAborted(signal);
        const entries = normalizeChatSummaryEntries(freshMeta.summaryEntries, {
          legacySummary: typeof freshMeta.summary === "string" ? freshMeta.summary : null,
        });
        const selected = entries.filter((entry) => requestedIds.has(entry.id));
        // The model shortened the shared text it was sent. Text edited since, say a fact moved into a private note,
        // would come back as shared, so a changed entry stops the combine.
        // An entry edited or switched off while the model ran stops the combine: its notes would otherwise move
        // into an enabled successor.
        const sent = new Map(selectedEntries.map((entry) => [entry.id, entry]));
        if (
          selected.length !== requestedIds.size ||
          selected.some(
            (entry) => entry.content !== sent.get(entry.id)?.content || entry.enabled !== sent.get(entry.id)?.enabled,
          )
        ) {
          throw new Error("One or more selected summary entries changed while they were being combined");
        }
        // Checked again on the entries this replaces: notes added while the model ran could pass the cap.
        if (
          selected.reduce((count, entry) => count + (entry.privateNotes?.length ?? 0), 0) >
          CHAT_SUMMARY_PRIVATE_NOTES_MAX
        ) {
          throw new Error(`These summaries hold more than ${CHAT_SUMMARY_PRIVATE_NOTES_MAX} private notes together`);
        }

        const messageIds = Array.from(new Set(selected.flatMap((entry) => entry.messageIds ?? [])));
        const hiddenMessageIds = Array.from(new Set(selected.flatMap((entry) => entry.hiddenMessageIds ?? [])));
        const starts = selected.flatMap((entry) => entry.rangeStartIndex ?? []);
        const ends = selected.flatMap((entry) => entry.rangeEndIndex ?? []);
        const now = new Date().toISOString();
        const timeframe = combinedTimeframe(parsedSummary.timeframe, selected);
        // Each note keeps a label of the summary it was written for, so it still reads on its own.
        const privateNotes = carryPrivateNotes(selected, (entry) =>
          formatSummaryEntryHeader(entry, summaryContext.messageNumbers),
        );
        // The combined entry is as current as what it was made from: a summary that was already out of date
        // keeps the combined one marked (#10996). Messages as they were when the combine started.
        const textById = summarySourceTexts(allMessages);
        const sourceFingerprint = selected.some((entry) => isSummaryEntryStale(entry, textById))
          ? STALE_SUMMARY_SOURCE_FINGERPRINT
          : messageIds.length > 0
            ? summarySourceFingerprint(messageIds, textById)
            : undefined;
        combinedEntry = createChatSummaryEntry(
          {
            kind: "rolling",
            origin: "manual",
            title: parsedSummary.title || "Combined summary",
            ...(timeframe ? { timeframe } : {}),
            content: summaryText,
            ...(privateNotes.length > 0 ? { privateNotes } : {}),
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
            sourceFingerprint,
            ...(selected.some((entry) => entry.editedByHand) ? { editedByHand: true } : {}),
            promptTemplateId: requestedPromptTemplateId,
            createdAt: selected[0]?.createdAt ?? now,
            updatedAt: now,
          },
          { createId: newId, now },
        );
        combinedEntries = combineChatSummaryEntryHistory(entries, requestedIds, combinedEntry, now);
        combinedSummary = compileChatSummaryEntries(combinedEntries);
        return {
          summary: combinedSummary,
          summaryEntries: combinedEntries,
        };
      },
      { withSummaryEntries: true },
    );
    const persistedCombinedEntry = combinedEntry as ChatSummaryEntry | null;
    if (!updatedChat || !persistedCombinedEntry) {
      throw new ChatRequestError(404, { error: "Chat not found" });
    }
    return {
      summary: combinedSummary,
      entry: persistedCombinedEntry,
      entries: combinedEntries,
      messageIds: persistedCombinedEntry.messageIds ?? [],
      hideMessageIds: [],
    };
  }

  // Build conversation context (use contextSize from popover, or a custom range).
  // Hidden-from-AI messages are excluded from summary generation even when
  // they fall inside the selected range.
  const allMessages = await storage.listMessages(chat.id);
  const rangeSelection = hasRange
    ? selectSummaryRangeMessages(
        allMessages,
        hasRangeByIndex
          ? requestedRangeStartIndex! - 1
          : allMessages.findIndex((message) => message.id === requestedRangeStartMessageId),
        hasRangeByIndex
          ? requestedRangeEndIndex! - 1
          : allMessages.findIndex((message) => message.id === requestedRangeEndMessageId),
      )
    : null;
  if (rangeSelection && "error" in rangeSelection) {
    throw new ChatRequestError(400, { error: rangeSelection.error });
  }
  let selectedRangeStartIndex = rangeSelection?.rangeStartIndex;
  let selectedRangeEndIndex = rangeSelection?.rangeEndIndex;
  const selectedMessages =
    rangeSelection?.messages ??
    selectRollingSummaryMessages({
      messages: allMessages,
      contextSize,
      summaryEntries: chatMeta.summaryEntries as ChatSummaryEntry[] | undefined,
    });
  if (selectedMessages.length === 0) {
    throw new ChatRequestError(400, { error: "No non-hidden messages available for the requested summary range" });
  }
  if (selectedRangeStartIndex === undefined || selectedRangeEndIndex === undefined) {
    const selectedRange = computeSummaryMessageRange(allMessages, selectedMessages);
    if (selectedRange) {
      selectedRangeStartIndex = selectedRange.startIndex;
      selectedRangeEndIndex = selectedRange.endIndex;
    }
  }
  const requestedPromptTemplateId =
    typeof body.promptTemplateId === "string" && body.promptTemplateId.trim()
      ? body.promptTemplateId.trim()
      : typeof chatMeta.activeSummaryPromptTemplateId === "string" && chatMeta.activeSummaryPromptTemplateId.trim()
        ? chatMeta.activeSummaryPromptTemplateId.trim()
        : null;
  const summarized = await summarizeRoleplayMessages(db, {
    chat,
    chatMeta,
    allMessages,
    selectedMessages,
    rangeStartIndex: selectedRangeStartIndex,
    rangeEndIndex: selectedRangeEndIndex,
    promptTemplateId: requestedPromptTemplateId,
    connection: summaryConnection,
    debugMode: requestDebugMode,
    debugLabel: "generate",
    signal,
  });
  if (!summarized) return null;
  if ("error" in summarized) throw new ChatRequestError(500, { error: summarized.error });
  const { parsedSummary, summaryText, privateNotes } = summarized;

  const messageIds = selectedMessages.map((message) => message.id);
  const { updatedChat, hideMessageIds, appended } = await appendSummaryEntryHidingMessages(
    chat.id,
    {
      kind: "rolling",
      origin: "manual",
      sourceMode: hasRange ? "range" : "last",
      ...(parsedSummary.title ? { title: parsedSummary.title } : {}),
      ...(parsedSummary.timeframe ? { timeframe: parsedSummary.timeframe } : {}),
      content: summaryText,
      ...(privateNotes.length > 0 ? { privateNotes } : {}),
      enabled: true,
      messageCount: selectedMessages.length,
      rangeStartIndex: selectedRangeStartIndex,
      rangeEndIndex: selectedRangeEndIndex,
      messageIds,
      sourceFingerprint: fingerprintSummaryMessages(selectedMessages),
      promptTemplateId: requestedPromptTemplateId,
    },
    {
      signal,
      metadata: !hasRange && typeof body.contextSize !== "undefined" ? { summaryContextSize: contextSize } : {},
    },
  );
  if (!updatedChat || !appended) throw new ChatRequestError(404, { error: "Chat not found" });

  return {
    summary: appended.summary,
    entry: appended.entry,
    entries: appended.entries,
    messageIds,
    hideMessageIds,
  };
}
