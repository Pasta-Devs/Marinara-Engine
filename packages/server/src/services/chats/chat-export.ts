// A chat as a file: JSONL that imports back, plain text, Markdown or a standalone HTML story.
import { logger } from "../../lib/logger.js";
import { cardPromptText } from "../prompt/card-text.js";
import {
  normalizeTextForMatch,
  readMessagePrivateNote,
  stripPrivateMessageNote,
  omitChatMetadataLocalDestinations,
  isNarratorMessage,
  NARRATOR_SPEAKER_NAME,
} from "@marinara-engine/shared";
import { createGameWorldSnapshotsStorage } from "../storage/game-world-snapshots.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { personaPromptFields, personaSnapshotFromIdentity, resolveChatUserIdentity } from "../chat-user-identity.js";
import { createSpatialContextStorage } from "../storage/spatial-context.storage.js";
import { applyAllSegmentEdits, applyMessageSegmentEdits } from "../game/segment-edits.js";
import { createAdvancedMemoryService } from "../advanced-memory.js";
import {
  isStoryTranscriptMessage,
  renderTranscriptHtml,
  renderTranscriptMarkdown,
  type TranscriptDocumentEntry,
} from "../chat-insights/transcript-document.js";
import { readSmallAvatarDataUri } from "../chat-insights/transcript-avatars.js";
import { characters } from "../../db/schema/index.js";
import { inArray } from "../../db/file-query.js";
import { resolveActiveCharacterIds } from "../../routes/generate/generate-route-utils.js";
import { ChatRequestError } from "./chat-request-error.js";
import { sillyTavernAuthorsNoteKeys } from "../import/st-chat.importer.js";
import type { DB } from "../../db/connection.js";
import type { ChatsStorage } from "./chat-records.js";
import { listMemoryRecallChunks, type ChatTranscriptMemoryChunk } from "./chat-memory-recall.js";
import { isRecord, trimmedStringOrNull } from "../../utils/large-json.js";

export type ExportFormat = "jsonl" | "text" | "markdown" | "html";

export type ChatRow = NonNullable<Awaited<ReturnType<ChatsStorage["getById"]>>>;

export const normalizeExportFormat = (value: unknown): ExportFormat => {
  const normalized = typeof value === "string" ? value.toLowerCase() : "";
  if (normalized === "text") return "text";
  if (normalized === "markdown" || normalized === "md") return "markdown";
  if (normalized === "html") return "html";
  return "jsonl";
};

export const normalizeExportBoolean = (value: unknown): boolean =>
  value === true || value === "true" || value === "1" || value === 1;

const parseExportCharacterIds = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.filter((id): id is string => typeof id === "string");
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
};

export const parseExportMetadata = (raw: unknown): Record<string, unknown> => {
  if (!raw) return {};
  if (typeof raw === "object") return raw as Record<string, unknown>;
  if (typeof raw !== "string") return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

const getExportThinking = (extra: Record<string, unknown>): string | null => {
  const value = extra.thinking ?? extra.reasoning ?? extra.reasoning_content;
  if (typeof value === "string" && value.trim().length > 0) return value;

  if (Array.isArray(extra.reasoning_details)) {
    const details = extra.reasoning_details
      .map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) return null;
        const detailRecord = item as Record<string, unknown>;
        const detail = detailRecord.text ?? detailRecord.summary ?? detailRecord.thinking ?? detailRecord.content;
        return typeof detail === "string" && detail.trim().length > 0 ? detail.trim() : null;
      })
      .filter((detail): detail is string => detail !== null)
      .join("\n\n");
    return details || null;
  }

  return null;
};

const EXPORT_REASONING_EXTRA_KEYS = new Set(["thinking", "reasoning", "reasoning_content", "reasoning_details"]);

const INTERNAL_EXPORT_EXTRA_KEYS = new Set([
  "advancedMemoryReceipt",
  "cachedPrompt",
  "cachedRequestBody",
  "chatCompletionsReasoning",
  "chatSummaryFingerprint",
  "chatSummaryScan",
  "contextInjections",
  "conversationCommandContent",
  "encryptedReasoning",
  "geminiParts",
  "generationInfo",
  "generationReplay",
  "lorebookGenerationTriggers",
  "lorebookScan",
]);

const sanitizeExportExtra = (extra: Record<string, unknown>): Record<string, unknown> => {
  const sanitized = { ...extra };
  for (const key of INTERNAL_EXPORT_EXTRA_KEYS) {
    delete sanitized[key];
  }
  return sanitized;
};

const sanitizeJsonlMessageExtra = (extra: Record<string, unknown>): Record<string, unknown> => {
  const sanitized = sanitizeExportExtra(extra);
  for (const key of EXPORT_REASONING_EXTRA_KEYS) {
    delete sanitized[key];
  }
  delete sanitized.marinara_swipes;
  return sanitized;
};

export const sanitizeBranchedMessageExtra = (extra: Record<string, unknown>): Record<string, unknown> => {
  const sanitized = sanitizeExportExtra(extra);
  delete sanitized.summaryCandidate;
  delete sanitized.summaryDebug;
  return sanitized;
};

const addExportName = (names: Set<string>, value: unknown): void => {
  const name = trimmedStringOrNull(value);
  if (!name) return;
  const normalized = normalizeTextForMatch(name);
  if (normalized) names.add(normalized);
};

const stripJournalNpcTitlePrefix = (value: string): string => {
  const trimmed = value.trim();
  let offset = 0;
  for (const char of trimmed) {
    const isNumber = /[0-9]/.test(char);
    const isLetter = char.toLocaleLowerCase() !== char.toLocaleUpperCase();
    if (isNumber || isLetter) break;
    offset += char.length;
  }
  return trimmed
    .slice(offset)
    .replace(/^npc\s*[:\-]\s*/i, "")
    .trim();
};

const collectExportJournalNpcNames = (
  metadata: Record<string, unknown>,
  charNameMap: Map<string, string>,
): Set<string> => {
  const names = new Set<string>();
  for (const name of charNameMap.values()) addExportName(names, name);
  for (const npc of Array.isArray(metadata.gameNpcs) ? metadata.gameNpcs : []) {
    if (isRecord(npc)) addExportName(names, npc.name);
  }
  for (const card of Array.isArray(metadata.gameCharacterCards) ? metadata.gameCharacterCards : []) {
    if (isRecord(card)) addExportName(names, card.name);
  }
  return names;
};

const sanitizeGameJournalForExport = (journal: unknown, knownNpcNames: Set<string>): unknown => {
  if (!isRecord(journal) || knownNpcNames.size === 0) return journal;

  const isKnownNpcName = (value: unknown): boolean => {
    const direct = normalizeTextForMatch(value);
    if (direct && knownNpcNames.has(direct)) return true;
    if (typeof value !== "string") return false;
    const stripped = normalizeTextForMatch(stripJournalNpcTitlePrefix(value));
    return !!stripped && knownNpcNames.has(stripped);
  };

  const entries = Array.isArray(journal.entries)
    ? journal.entries.filter((entry) => {
        if (!isRecord(entry) || entry.type !== "npc") return true;
        return isKnownNpcName(entry.title);
      })
    : journal.entries;
  const npcLog = Array.isArray(journal.npcLog)
    ? journal.npcLog.filter((entry) => isRecord(entry) && isKnownNpcName(entry.npcName))
    : journal.npcLog;

  return {
    ...journal,
    entries,
    npcLog,
  };
};

const sanitizeChatMetadataForJsonlExport = (
  metadata: Record<string, unknown>,
  knownNpcNames: Set<string>,
): Record<string, unknown> => {
  // Outside addresses and keys (Discord mirror, translator, haptics server) stay on this install.
  const sanitized = omitChatMetadataLocalDestinations(metadata);
  // Only the host may recover a pending Game reply.
  delete sanitized.multiplayerGamePending;
  delete sanitized.branchParentChatId;
  delete sanitized.branchParentMessageId;
  delete sanitized.branchMessageId;
  for (const key of Object.keys(sanitized)) {
    if (key.startsWith("segmentEdit:") || key.startsWith("segmentDelete:")) delete sanitized[key];
  }
  if ("gameJournal" in sanitized) {
    sanitized.gameJournal = sanitizeGameJournalForExport(sanitized.gameJournal, knownNpcNames);
  }
  return sanitized;
};

const safeExportNamePart = (value: unknown, fallback: string): string => {
  const source = typeof value === "string" && value.trim() ? value.trim() : fallback;
  return (
    source
      .normalize("NFKD")
      .replace(/[^\w .-]+/g, "_")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || fallback
  );
};

export async function serializeChatTranscript(
  db: DB,
  storage: ChatsStorage,
  chat: ChatRow,
  format: ExportFormat,
  options: {
    includeReasoning?: boolean;
    includeAvatars?: boolean;
    includePrivateNotes?: boolean;
    /** Export only the messages from one boundary to the other, inclusive, in chat order (#8547). */
    range?: { startMessageId: string; endMessageId: string };
  } = {},
) {
  const includeReasoning = options.includeReasoning === true;
  const includePrivateNotes = options.includePrivateNotes === true;
  const { range } = options;
  const exportNoteExtra = (extra: Record<string, unknown>) =>
    includePrivateNotes ? extra : stripPrivateMessageNote(extra);
  // ponytail: a range still reads the whole chat once, like a full export; a ranged storage read is the
  // upgrade path if excerpts of very long chats get slow.
  const rawMessages = await storage.listMessages(chat.id);
  const charIds = parseExportCharacterIds(chat.characterIds);
  const metadata = { ...parseExportMetadata(chat.metadata) };
  // Summary entries live in their own table (#10629); the export carries them in the metadata as before.
  const exportedSummaryEntries = await storage.getSummaryEntries(chat.id, chat.metadata);
  if (exportedSummaryEntries.length) metadata.summaryEntries = exportedSummaryEntries;
  const allMsgs = rawMessages.map((message) => ({ ...message }));
  if (chat.mode === "game") applyAllSegmentEdits(allMsgs, metadata, rawMessages);
  // Boundaries are found in the stored order, since segment edits can drop messages from the copy.
  const rangeIds = new Set<string>();
  if (range) {
    const start = rawMessages.findIndex((message) => message.id === range.startMessageId);
    const end = rawMessages.findIndex((message) => message.id === range.endMessageId);
    if (start >= 0 && end >= 0) {
      for (const message of rawMessages.slice(Math.min(start, end), Math.max(start, end) + 1)) {
        rangeIds.add(message.id);
      }
    }
  }
  const msgs = range ? allMsgs.filter((message) => rangeIds.has(message.id)) : allMsgs;
  const messageIndexById = new Map(msgs.map((message, index) => [message.id, index]));
  const spatialContextHistory = (await createSpatialContextStorage().listForChat(chat.id))
    .map((snapshot) => ({
      messageIndex: snapshot.messageId === "" ? -1 : messageIndexById.get(snapshot.messageId),
      swipeIndex: snapshot.swipeIndex,
      currentLocationId: snapshot.currentLocationId,
      definitionRevision: snapshot.definitionRevision,
    }))
    .filter(
      (
        snapshot,
      ): snapshot is {
        messageIndex: number;
        swipeIndex: number;
        currentLocationId: string | null;
        definitionRevision: number;
      } => snapshot.messageIndex !== undefined,
    )
    .sort((left, right) => left.messageIndex - right.messageIndex || left.swipeIndex - right.swipeIndex);

  // An excerpt leaves the branch name out of its title and header: a name suggested from the fork
  // message would carry text from outside the range.
  const branchName = !range && typeof metadata.branchName === "string" ? metadata.branchName : "";

  // Build a characterId → name map for all characters in this chat
  const charNameMap = new Map<string, string>();
  const charAvatarPathMap = new Map<string, string>();
  if (charIds.length > 0) {
    try {
      const rows = await db.select().from(characters).where(inArray(characters.id, charIds));
      for (const row of rows) {
        if (row.avatarPath) charAvatarPathMap.set(row.id, row.avatarPath);
        const data = JSON.parse(row.data);
        if (data?.name) charNameMap.set(row.id, data.name);
      }
    } catch {
      // fall through — use chat name as fallback
    }
  }
  const primaryCharName = (charIds[0] && charNameMap.get(charIds[0])) ?? chat.name;
  const jsonlMetadata = sanitizeChatMetadataForJsonlExport(
    metadata,
    collectExportJournalNpcNames(metadata, charNameMap),
  );
  // One read of the player for the snapshot and the prompt fields, so {{personaOutfit}} reads like generation's.
  const exportIdentity = await resolveChatUserIdentity(createCharactersStorage(db), chat);
  const persona = exportIdentity ? personaSnapshotFromIdentity(exportIdentity) : null;
  // A game's world travels as its snapshot, so the imported game plays in the same world.
  const worldSnapshotText = chat.mode === "game" ? await createGameWorldSnapshotsStorage(db).raw(chat.id) : null;
  // A stored snapshot that does not read is left out, so the rest of the chat still exports.
  let worldSnapshot: unknown;
  if (worldSnapshotText) {
    try {
      worldSnapshot = JSON.parse(worldSnapshotText);
    } catch {
      logger.warn("World snapshot of chat %s does not read; it is left out of the export", chat.id);
    }
  }
  const { buildPromptMacroContext, resolvePromptMessageMacros, normalizeChatMacroVariables } =
    await import("../prompt/index.js");
  const exportCharacterIds = resolveActiveCharacterIds(charIds, metadata, {
    mode: (chat.mode as string | undefined) ?? "roleplay",
    allowEmpty: true,
  });
  const promptMacroContext = await buildPromptMacroContext({
    db,
    characterIds: exportCharacterIds,
    personaName: persona?.name ?? "User",
    personaDescription: cardPromptText(persona?.description),
    personaFields: exportIdentity ? personaPromptFields(exportIdentity) : undefined,
    groupScenarioOverrideText:
      typeof metadata.groupScenarioText === "string" && metadata.groupScenarioText.trim()
        ? metadata.groupScenarioText.trim()
        : null,
    // From the exported messages, so a message with {{input}} in an excerpt never resolves to an
    // unexported one. A whole-chat export passes every message, so its result is unchanged.
    lastInput: [...msgs].reverse().find((msg) => msg.role === "user")?.content,
    chatId: chat.id,
    // Without the chat's own variables an exported transcript would print a
    // raw {{char1}} where the model was sent "Mary".
    localVariables: normalizeChatMacroVariables(metadata.macroVariables),
    lastGenerationType: "export",
    macroSources: msgs.map((message) => message.content),
  });

  const getDisplayName = (msg: { role: string; characterId?: string | null; extra?: unknown }) => {
    if (msg.role === "user") return "User";
    if (msg.role === "system") return "System";
    if (isNarratorMessage(msg)) return NARRATOR_SPEAKER_NAME;
    if (msg.characterId && charNameMap.has(msg.characterId)) return charNameMap.get(msg.characterId)!;
    return primaryCharName;
  };
  const resolveExportMessageContent = (msg: { content: string; characterId?: string | null }) =>
    resolvePromptMessageMacros([{ content: msg.content, characterId: msg.characterId }], promptMacroContext)[0]!
      .content;

  if (format === "markdown" || format === "html") {
    const userName = persona?.name?.trim() || "User";
    const entries: TranscriptDocumentEntry[] = [];
    for (const msg of msgs) {
      const extra = parseExportMetadata(msg.extra);
      const content = resolveExportMessageContent(msg);
      if (!isStoryTranscriptMessage({ role: msg.role, content, extra })) continue;
      const displayName = getDisplayName(msg);
      const snapshotName =
        msg.role === "user" && isRecord(extra.personaSnapshot) ? trimmedStringOrNull(extra.personaSnapshot.name) : null;
      const isCharacterTurn = msg.role === "assistant" && chat.mode !== "game" && displayName !== NARRATOR_SPEAKER_NAME;
      entries.push({
        speakerKey:
          msg.role === "user" ? "user" : isCharacterTurn ? `character:${msg.characterId ?? "primary"}` : "narrator",
        speaker: msg.role === "user" ? (snapshotName ?? userName) : isCharacterTurn ? displayName : "Narrator",
        role: isCharacterTurn || msg.role === "user" ? msg.role : "narrator",
        content,
        createdAt: msg.createdAt,
        thinking: includeReasoning ? getExportThinking(extra) : null,
      });
    }
    const title = branchName ? `${chat.name} (${branchName})` : chat.name;
    if (format === "markdown") {
      return {
        content: renderTranscriptMarkdown({ title, entries }),
        extension: "md",
        contentType: "text/markdown; charset=utf-8",
        messageCount: entries.length,
        branchName,
      };
    }
    const avatars = new Map<string, string>();
    if (options.includeAvatars !== false) {
      const personaAvatar = await readSmallAvatarDataUri(persona?.avatarUrl);
      if (personaAvatar) avatars.set("user", personaAvatar);
      for (const key of new Set(entries.map((entry) => entry.speakerKey))) {
        if (!key.startsWith("character:")) continue;
        const characterId = key.slice("character:".length);
        const avatarPath = charAvatarPathMap.get(characterId === "primary" ? (charIds[0] ?? "") : characterId);
        const dataUri = await readSmallAvatarDataUri(avatarPath);
        if (dataUri) avatars.set(key, dataUri);
      }
    }
    return {
      content: renderTranscriptHtml({ title, entries, avatars, generatedAt: new Date().toISOString() }),
      extension: "html",
      contentType: "text/html; charset=utf-8",
      messageCount: entries.length,
      branchName,
    };
  }

  if (format === "text") {
    const header = `Chat: ${chat.name}\nDate: ${chat.createdAt}\n${"─".repeat(50)}\n`;
    const body = msgs
      .map((msg) => {
        const name = getDisplayName(msg);
        const ts = msg.createdAt ? new Date(msg.createdAt).toLocaleString() : "";
        const thinking = includeReasoning ? getExportThinking(parseExportMetadata(msg.extra)) : null;
        const parts = [`[${name}]${ts ? ` (${ts})` : ""}`, resolveExportMessageContent(msg)];
        if (thinking) parts.push(`[Thinking]\n${thinking}`);
        const note = includePrivateNotes ? readMessagePrivateNote(msg.extra) : null;
        if (note) parts.push(`[Private note]\n${note}`);
        return parts.join("\n");
      })
      .join("\n\n");

    return {
      content: header + body,
      extension: "txt",
      contentType: "text/plain; charset=utf-8",
      messageCount: msgs.length,
      branchName,
    };
  }

  const exportedMessages = msgs.map((message) => ({ ...message, content: resolveExportMessageContent(message) }));
  // A range is an excerpt: its header leaves out the chat's summaries, memory, locations and world, which
  // cover the rest of the story, and each message carries only its selected swipe.
  const advancedMemoryTransfer =
    chat.mode === "roleplay" && !range
      ? await createAdvancedMemoryService(db).exportTransferRecords(chat.id, exportedMessages)
      : [];
  // Memory Recall's chunks go as text, and the importing install makes their vectors. An excerpt leaves them out.
  const memoryRecallChunks = range
    ? []
    : (await listMemoryRecallChunks(db, chat.id)).map(
        ({ content, messageCount, sourceChatId, firstMessageAt, lastMessageAt, createdAt }) =>
          ({
            content,
            messageCount,
            firstMessageAt,
            lastMessageAt,
            createdAt,
            ...(sourceChatId ? { sourceChatId } : {}),
          }) satisfies ChatTranscriptMemoryChunk,
      );
  // With no persona, the name the user had in the imported SillyTavern chat, not "User".
  const jsonlUserName =
    persona?.name ||
    (typeof metadata.sillyTavernUserName === "string" && metadata.sillyTavernUserName.trim()
      ? metadata.sillyTavernUserName.trim()
      : "User");
  const lines: string[] = [
    JSON.stringify({
      user_name: jsonlUserName,
      character_name: primaryCharName,
      create_date: chat.createdAt,
      chat_metadata: range
        ? { mode: chat.mode, branchName, marinara_metadata: { mode: chat.mode } }
        : {
            mode: chat.mode,
            ...jsonlMetadata,
            // SillyTavern reads the Author's Note from its own keys.
            ...sillyTavernAuthorsNoteKeys(metadata),
            branchName,
            marinara_metadata: {
              ...jsonlMetadata,
              mode: chat.mode,
              spatialContextHistory,
              // The cast by id and name, so an import, here or on another install, links the same characters.
              ...(chat.mode === "roleplay"
                ? { characters: charIds.map((id) => ({ id, name: charNameMap.get(id) ?? "" })) }
                : {}),
              ...(advancedMemoryTransfer.length ? { advancedMemoryTransfer } : {}),
              ...(memoryRecallChunks.length ? { memoryRecallChunks } : {}),
              ...(worldSnapshot !== undefined ? { gameWorldSnapshot: worldSnapshot } : {}),
            },
          },
    }),
  ];

  const swipesByMessageId = range ? null : await storage.getSwipesByMessageId(exportedMessages.map((msg) => msg.id));
  for (const msg of exportedMessages) {
    const rawMessageExtra = parseExportMetadata(msg.extra);
    const normalizeInterruptionExtra = (extra: Record<string, unknown>) =>
      storage.prepareRoleplayInterruptionExtraForCopy(extra, (content, target) =>
        resolveExportMessageContent({ content, characterId: target.characterId }),
      );
    const messageExtra = await normalizeInterruptionExtra(exportNoteExtra(sanitizeJsonlMessageExtra(rawMessageExtra)));
    const thinking = includeReasoning ? getExportThinking(rawMessageExtra) : null;
    const swipes = swipesByMessageId?.get(msg.id) ?? [];
    const activeContent = msg.content;
    const exportSwipes =
      swipes.length > 0
        ? await Promise.all(
            swipes.map(async (swipe: { index: number; content: string; extra?: unknown; createdAt?: string }) => ({
              index: swipe.index,
              content:
                swipe.index === msg.activeSwipeIndex
                  ? activeContent
                  : resolveExportMessageContent({
                      content:
                        chat.mode === "game" && (msg.role === "assistant" || msg.role === "narrator")
                          ? applyMessageSegmentEdits(swipe.content, metadata, msg.id)
                          : swipe.content,
                      characterId: msg.characterId,
                    }),
              extra:
                swipe.index === msg.activeSwipeIndex
                  ? messageExtra
                  : await normalizeInterruptionExtra(
                      exportNoteExtra(sanitizeJsonlMessageExtra(parseExportMetadata(swipe.extra))),
                    ),
              createdAt: swipe.createdAt,
            })),
          )
        : [
            {
              index: 0,
              content: activeContent,
              extra: messageExtra,
              createdAt: msg.createdAt,
            },
          ];
    lines.push(
      JSON.stringify({
        name: msg.role === "user" ? jsonlUserName : getDisplayName(msg),
        is_user: msg.role === "user",
        is_system: msg.role === "system",
        role: msg.role,
        character_id: msg.characterId,
        marinara_message_id: msg.id,
        mes: activeContent,
        ...(thinking
          ? {
              reasoning_content: thinking,
            }
          : {}),
        swipes: exportSwipes.map((swipe) => swipe.content),
        swipe_id: range ? 0 : msg.activeSwipeIndex,
        send_date: msg.createdAt,
        extra: {
          ...messageExtra,
          marinara_role: msg.role,
          marinara_character_id: msg.characterId,
          marinara_swipes: exportSwipes.map((swipe) => ({
            index: swipe.index,
            extra: swipe.extra,
            created_at: swipe.createdAt,
          })),
        },
      }),
    );
  }

  return {
    content: lines.join("\n"),
    extension: "jsonl",
    contentType: "application/jsonl",
    messageCount: msgs.length,
    branchName,
  };
}

export const buildBulkExportFilename = (
  chat: ChatRow,
  index: number,
  total: number,
  branchName: string,
  extension: string,
) => {
  const padWidth = Math.max(2, String(total).length);
  const ordinal = String(index + 1).padStart(padWidth, "0");
  const name = safeExportNamePart(chat.name, "chat");
  const branch = branchName ? `__${safeExportNamePart(branchName, "branch")}` : "";
  const group = chat.groupId ? `__group-${String(chat.groupId).slice(0, 8)}` : "";
  return `${ordinal}__${name}${branch}${group}__${chat.id.slice(0, 8)}.${extension}`;
};

/** One chat's transcript, or the range of it the query names (#8547), and the name its file is saved under. */
export async function exportChatTranscript(
  db: DB,
  storage: ChatsStorage,
  chatId: string,
  query: {
    format?: string;
    includeReasoning?: string;
    includeAvatars?: string;
    includePrivateNotes?: string;
    startMessageId?: string;
    endMessageId?: string;
  },
) {
  const chat = await storage.getById(chatId);
  if (!chat) throw new ChatRequestError(404, { error: "Chat not found" });

  const { startMessageId, endMessageId } = query;
  let range: { startMessageId: string; endMessageId: string } | undefined;
  if (startMessageId !== undefined || endMessageId !== undefined) {
    if (typeof startMessageId !== "string" || typeof endMessageId !== "string") {
      throw new ChatRequestError(400, { error: "A range needs both startMessageId and endMessageId" });
    }
    const boundaries = await Promise.all([storage.getMessage(startMessageId), storage.getMessage(endMessageId)]);
    if (boundaries.some((message) => message?.chatId !== chat.id)) {
      throw new ChatRequestError(404, { error: "Range message not found in this chat" });
    }
    range = { startMessageId, endMessageId };
  }

  const format = normalizeExportFormat(query.format);
  const includeReasoning = normalizeExportBoolean(query.includeReasoning);
  const includePrivateNotes = normalizeExportBoolean(query.includePrivateNotes);
  const serialized = await serializeChatTranscript(db, storage, chat as ChatRow, format, {
    includeReasoning,
    includeAvatars: query.includeAvatars !== "false",
    includePrivateNotes,
    range,
  });
  const filename = `${chat.name}${range ? " excerpt" : ""}.${serialized.extension}`;

  return { serialized, filename };
}
