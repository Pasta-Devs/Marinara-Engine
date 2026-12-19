import { sha256Hex } from "../../utils/sha256.js";
import { z } from "zod";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import {
  normalizeAuthorsNoteDepth,
  normalizeAuthorsNoteInterval,
  normalizeAuthorsNoteRole,
} from "../prompt/authors-note.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createPromptsStorage } from "../storage/prompts.storage.js";
import { createSpatialContextStorage } from "../storage/spatial-context.storage.js";
import { createGameWorldSnapshotsStorage } from "../storage/game-world-snapshots.storage.js";
import { saveGameWorldSnapshot } from "../game/game-world.service.js";
import {
  normalizeTextForMatch,
  normalizeChatSummaryEntries,
  compileChatSummaryEntries,
  SPATIAL_CONTEXT_LIMITS,
  type ChatMode,
  type GroupChatMode,
  type GroupResponseOrder,
  readWorldSnapshot,
  gameWorldFromSnapshot,
  WORLD_GENERATOR_VERSION,
  readWorldLedger,
  worldFold,
  worldLedgerCarry,
  omitChatMetadataLocalDestinations,
  withImportTags,
  type ImportTagOptions,
  CHAT_VARIABLE_STORED_NAME_RE,
  MAX_CHAT_VARIABLES,
  MAX_CHAT_VARIABLE_VALUE_LENGTH,
  normalizeAdvancedMemorySettings,
} from "@marinara-engine/shared";
import { copyAdvancedMemoryRecords, remapAdvancedMemoryMetadata } from "../advanced-memory-transfer.js";
import { createAdvancedMemoryService, withAdvancedMemoryCharacterIds } from "../advanced-memory.js";
import { embedPendingMemoryChunks, restoreMemoryChunks } from "../memory-recall.js";
import { resolveMemoryRecallEmbeddingSource } from "../memory-recall-embedding.js";
import {
  latestTrustedTimestamp,
  normalizeTimestampOverrides,
  parseTrustedTimestamp,
  type TimestampOverrides,
} from "./import-timestamps.js";
import { isRecord } from "../../utils/large-json.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createSTLorebookLinker } from "./st-world-links.js";

interface STChatHeader {
  user_name?: string;
  character_name?: string;
  chat_metadata?: Record<string, unknown>;
}

interface STChatMessageExtra extends Record<string, unknown> {
  display_text?: string;
  type?: string;
  marinara_role?: string;
  marinara_character_id?: string | null;
  marinara_swipes?: unknown[];
}

interface STChatMessage {
  marinara_message_id?: unknown;
  name?: string;
  original_avatar?: unknown;
  is_user?: boolean;
  is_system?: boolean;
  role?: unknown;
  character_id?: unknown;
  send_date?: string;
  mes?: unknown;
  thinking?: unknown;
  reasoning?: unknown;
  reasoning_content?: unknown;
  swipes?: unknown;
  swipe_id?: unknown;
  extra?: STChatMessageExtra;
}

interface ParsedSTChatMessageInput {
  sourceMessageId?: string;
  role: "system" | "user" | "assistant" | "narrator";
  characterId: string | null;
  content: string;
  parsedCreatedAt: string | null;
  extra?: Record<string, unknown>;
  activeSwipeIndex?: number;
  swipes?: Array<{
    index: number;
    content: string;
    extra?: Record<string, unknown>;
    createdAt?: string | null;
  }>;
}

export interface ImportSTChatOptions {
  /** Leave SillyTavern's chat lorebook (`chat_metadata.world_info`) unlinked; a folder import links it after its books are in. */
  skipChatLorebook?: boolean;
  characterId?: string | null;
  /** Multi-character override; takes precedence over characterId when provided */
  characterIds?: string[];
  /** Force the mode (an import into an existing chat keeps that chat's). Beats the file's own mode. */
  mode?: ChatMode;
  /**
   * The mode the person picked for a file that doesn't say its own (a SillyTavern log). A Marinara export
   * keeps its mode, and a game can't come from a plain log, so "game" is ignored. Defaults to roleplay.
   */
  modeFallback?: ChatMode;
  /**
   * SillyTavern group: its activation_strategy (0 natural, 1 list, 2 manual, 3 pooled). Every member answers
   * as its own message there, which is Individual mode here, with the closest speaking order.
   */
  stGroupActivationStrategy?: number | null;
  /** The group mode to keep instead (an import into a chat that already has one). */
  groupChatMode?: GroupChatMode;
  /** Explicitly set the chat name instead of deriving from header */
  chatName?: string;
  /** Optional imported branch/file label for branch UIs */
  branchName?: string;
  /** For group chats: map of speaker name → characterId */
  speakerMap?: Record<string, string>;
  /** Group ID to associate this chat with (for grouping branches) */
  groupId?: string | null;
  /**
   * Persona to attach to the imported chat. Left out (undefined), the persona whose name matches the
   * SillyTavern user name is attached; null attaches none.
   */
  personaId?: string | null;
  /**
   * Personas to match the SillyTavern user against, by personaLookupKey(name) and by "avatar:<file>" for
   * SillyTavern's persona lock. A bulk import builds this once; left out, the personas are read here.
   */
  personaLookup?: Map<string, string>;
  /** Character card to use as the user identity */
  personaCharacterId?: string | null;
  /** Connection to attach to the imported chat */
  connectionId?: string | null;
  /** Prompt preset to attach to the imported chat */
  promptPresetId?: string | null;
  /** Source file timestamps to preserve when trustworthy */
  timestampOverrides?: TimestampOverrides | null;
  /** The "Tag imported" / "Tag source" checkboxes. Left out, the chat gets no import tags. */
  importTags?: ImportTagOptions;
  /** The source tag; SillyTavern by default. */
  source?: string;
  /** Fingerprint of the source file, kept in metadata so importing the same file again can be skipped. */
  sourceFingerprint?: string;
}

const EARLIEST_TRANSCRIPT_MS = Date.parse("2000-01-01T00:00:00.000Z");
const TRANSCRIPT_FUTURE_SLACK_MS = 24 * 60 * 60 * 1000;

function normalizeTranscriptTimestamps(
  inputs: ParsedSTChatMessageInput[],
  fallbackStart?: TimestampOverrides | null,
): Array<ParsedSTChatMessageInput & { createdAt: string }> {
  // ST exports may contain identical or even backward send_date values.
  // Marinara sorts messages by createdAt, so make the imported transcript
  // strictly monotonic while preserving the source file's line order.
  const fallback = normalizeTimestampOverrides(fallbackStart);
  const nowMs = Date.now();
  // A date in the future (or before chat apps existed) is a broken clock or a misread field. One such message would
  // push every later one, and the chat's own date, into the future, so it counts as having no date.
  const plausibleMs = (value: string | null | undefined) => {
    const ms = value ? Date.parse(value) : Number.NaN;
    return ms >= EARLIEST_TRANSCRIPT_MS && ms <= nowMs + TRANSCRIPT_FUTURE_SLACK_MS ? ms : Number.NaN;
  };
  const firstParsedIndex = inputs.findIndex((input) => Number.isFinite(plausibleMs(input.parsedCreatedAt)));
  const firstParsedMs = firstParsedIndex >= 0 ? plausibleMs(inputs[firstParsedIndex]!.parsedCreatedAt) : Number.NaN;
  const fallbackMs = plausibleMs(fallback?.createdAt ?? fallback?.updatedAt);

  let lastMs: number | null = null;

  return inputs.map((input, index) => {
    const parsedMs = plausibleMs(input.parsedCreatedAt);
    let candidateMs: number;

    if (Number.isFinite(parsedMs)) {
      candidateMs = parsedMs;
    } else if (lastMs !== null) {
      candidateMs = lastMs + 1;
    } else if (Number.isFinite(firstParsedMs)) {
      candidateMs = firstParsedMs - (firstParsedIndex - index);
    } else if (Number.isFinite(fallbackMs)) {
      candidateMs = fallbackMs + index;
    } else {
      candidateMs = nowMs + index;
    }

    if (lastMs !== null && candidateMs <= lastMs) {
      candidateMs = lastMs + 1;
    }

    lastMs = candidateMs;

    return {
      ...input,
      createdAt: new Date(candidateMs).toISOString(),
    };
  });
}

function normalizeImportedRole(value: unknown): ParsedSTChatMessageInput["role"] | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  switch (normalized) {
    case "system":
    case "user":
    case "assistant":
    case "narrator":
      return normalized;
    default:
      return null;
  }
}

/**
 * SillyTavern's group activation strategy as a speaking order: natural and pooled pick who fits (smart),
 * list goes in turn, manual waits for you. A conversation has no manual order, so it goes in turn.
 */
function stGroupResponseOrder(strategy: number | null | undefined, mode: ChatMode): GroupResponseOrder {
  if (strategy === 1) return "sequential";
  if (strategy === 2) return mode === "conversation" ? "sequential" : "manual";
  return "smart";
}

function normalizeImportedMode(value: unknown): ChatMode | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  switch (normalized) {
    case "conversation":
    case "roleplay":
    case "game":
      return normalized;
    default:
      return null;
  }
}

function normalizeSpeakerKey(value: unknown): string {
  return typeof value === "string" ? normalizeTextForMatch(value.replace(/\.(png|json)$/i, "")) : "";
}

/**
 * A SillyTavern chat file's own fingerprint, kept in the imported chat's metadata (importFingerprint).
 * Every chat import stores it, so the folder import's "Skip what's already here" knows a file that came in
 * one at a time (Settings, the chat list, a chat's branches) as well as one from an earlier folder run.
 */
export function stChatFileFingerprint(content: string) {
  return sha256Hex(content.replace(/\r\n/g, "\n"));
}

/** The chat name a SillyTavern chat file gives: its file name without .jsonl, underscores as spaces. */
export function stChatNameFromFileName(fileName: string | null | undefined) {
  const name = stChatFileLabel(fileName);
  // SillyTavern names a new chat file "<character> - 2025-04-02@19h12m03s"; that reads "<character> – 2025-04-02 19:12".
  const stamped = name?.match(
    /^(.*\S)\s+-\s+(\d{4})-(\d{1,2})-(\d{1,2})\s*@\s*(\d{1,2})h\s*(\d{1,2})m(?:\s*\d{1,2}s)?(?:\s*\d{1,3}ms)?$/u,
  );
  if (!stamped) return name;
  const [, base, year, month, day, hour, minute] = stamped;
  const two = (value: string) => value.padStart(2, "0");
  return `${base} – ${year}-${two(month!)}-${two(day!)} ${two(hour!)}:${two(minute!)}`;
}

/** A chat file's name as it was: no extension, underscores as spaces. */
export function stChatFileLabel(fileName: string | null | undefined) {
  return (
    (fileName ?? "")
      .replace(/\.jsonl$/i, "")
      .replace(/_/g, " ")
      .trim() || undefined
  );
}

/** How a persona's name is matched: case, spacing and accents ignored. */
export function personaLookupKey(name: unknown): string {
  return typeof name === "string" ? normalizeTextForMatch(name) : "";
}

/** Personas by name (the most recently updated wins a shared name), for matching SillyTavern users. */
export async function buildPersonaLookup(db: DB): Promise<Map<string, string>> {
  const lookup = new Map<string, string>();
  // listPersonas is newest first.
  for (const persona of await createCharactersStorage(db).listPersonas()) {
    const key = personaLookupKey(persona.data.name);
    if (key && !lookup.has(key)) lookup.set(key, persona.id);
  }
  return lookup;
}

/** Something from the SillyTavern file that came in differently or not at all. */
export type STChatImportNote =
  | { kind: "authorsNote" }
  | { kind: "authorsNoteOff" }
  | { kind: "authorsNotePlacement" }
  | { kind: "persona"; name: string }
  | { kind: "personaMissing"; name: string }
  | { kind: "hiddenMessages"; count: number }
  | { kind: "groupIndividual" }
  | { kind: "variables"; count: number }
  | { kind: "chatLorebook"; name: string }
  | { kind: "chatLorebookMissing"; name: string }
  /** The default prompt preset was attached, as a new chat gets it; or there is none, so the chat has no preset. */
  | { kind: "preset"; name: string }
  | { kind: "presetNone" };

/** SillyTavern's `chat_metadata.variables`, as chat variables: text values, names the chat variables accept. */
function readSillyTavernVariables(meta: Record<string, unknown>): Record<string, string> {
  if (!isRecord(meta.variables)) return {};
  const variables: Record<string, string> = {};
  for (const [name, value] of Object.entries(meta.variables)) {
    if (value === null || value === undefined || !CHAT_VARIABLE_STORED_NAME_RE.test(name)) continue;
    variables[name] = (typeof value === "string" ? value : JSON.stringify(value)).slice(
      0,
      MAX_CHAT_VARIABLE_VALUE_LENGTH,
    );
    if (Object.keys(variables).length >= MAX_CHAT_VARIABLES) break;
  }
  return variables;
}

// SillyTavern's extension prompt positions: 0 after the story string, 1 in the chat at a depth, 2 before it.
const ST_NOTE_IN_CHAT = 1;
// SillyTavern's extension prompt roles (note_role).
const ST_NOTE_ROLES = ["system", "user", "assistant"] as const;

/**
 * SillyTavern's Author's Note lives in `chat_metadata.note_*`. Its depth, frequency (note_interval, 0 = off) and role
 * (note_role) come over as they are. Marinara always sends it in the chat at its depth, so a note SillyTavern placed
 * before or after the story string is kept in metadata.sillyTavernAuthorsNote, for the export, and reported.
 */
function readSillyTavernAuthorsNote(meta: Record<string, unknown>) {
  const prompt = typeof meta.note_prompt === "string" ? meta.note_prompt : "";
  if (!prompt.trim()) return null;
  const whole = (value: unknown, fallback: number) => {
    const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
    return Number.isFinite(numeric) ? Math.max(0, Math.floor(numeric)) : fallback;
  };
  const depth = whole(meta.note_depth, 4);
  const interval = whole(meta.note_interval, 1);
  const position = whole(meta.note_position, ST_NOTE_IN_CHAT);
  const role = ST_NOTE_ROLES[whole(meta.note_role, 0)] ?? "system";
  const off = interval === 0;
  const placementDiffers = position !== ST_NOTE_IN_CHAT;
  const metadata: Record<string, unknown> = {
    authorNotes: prompt,
    authorNotesDepth: depth,
    ...(interval !== 1 ? { authorNotesInterval: interval } : {}),
    ...(role !== "system" ? { authorNotesRole: role } : {}),
  };
  if (placementDiffers) metadata.sillyTavernAuthorsNote = { prompt, position };
  const note: STChatImportNote = off
    ? { kind: "authorsNoteOff" }
    : placementDiffers
      ? { kind: "authorsNotePlacement" }
      : { kind: "authorsNote" };
  return { metadata, note };
}

/**
 * The chat's Author's Note in SillyTavern's `chat_metadata.note_*` keys, for a JSONL export, so SillyTavern keeps it:
 * its depth, frequency and role. The position is SillyTavern's "In-chat @ depth", where it is sent here, unless the
 * same note came from SillyTavern with another position.
 */
export function sillyTavernAuthorsNoteKeys(metadata: Record<string, unknown>): Record<string, unknown> {
  const prompt = typeof metadata.authorNotes === "string" ? metadata.authorNotes : "";
  const kept = isRecord(metadata.sillyTavernAuthorsNote) ? metadata.sillyTavernAuthorsNote : null;
  if (!prompt.trim()) {
    // Imported before notes had a frequency here, a note SillyTavern had turned off was only kept aside: still off.
    if (kept && kept.interval === 0 && typeof kept.prompt === "string" && kept.prompt.trim()) {
      return {
        ...sillyTavernAuthorsNoteKeys({ authorNotes: kept.prompt, ...legacyNoteSettings(kept) }),
        note_interval: 0,
      };
    }
    return {};
  }
  const sameNote = kept && kept.prompt === prompt;
  const settings = { ...(sameNote ? legacyNoteSettings(kept) : {}), ...metadata };
  return {
    note_prompt: prompt,
    note_depth: normalizeAuthorsNoteDepth(settings.authorNotesDepth),
    note_interval: normalizeAuthorsNoteInterval(settings.authorNotesInterval),
    note_position: sameNote && typeof kept.position === "number" ? kept.position : ST_NOTE_IN_CHAT,
    note_role: ST_NOTE_ROLES.indexOf(normalizeAuthorsNoteRole(settings.authorNotesRole)),
  };
}

/** The settings an older import kept aside in metadata.sillyTavernAuthorsNote ({ depth, interval, role }). */
function legacyNoteSettings(kept: Record<string, unknown>): Record<string, unknown> {
  return {
    ...(typeof kept.depth === "number" ? { authorNotesDepth: kept.depth } : {}),
    ...(typeof kept.interval === "number" ? { authorNotesInterval: kept.interval } : {}),
    ...(typeof kept.role === "number" ? { authorNotesRole: ST_NOTE_ROLES[kept.role] } : {}),
  };
}

/** The SillyTavern user's name: the header's, else the first user message's. */
function sillyTavernUserName(header: STChatHeader, lines: string[]): string | null {
  // SillyTavern 1.16+ writes "unused" in the header; the user's name then lives on their messages.
  const headerName = typeof header.user_name === "string" ? header.user_name.trim() : "";
  if (headerName && headerName.toLowerCase() !== "unused") return headerName;
  for (let index = 1; index < lines.length; index++) {
    try {
      const message = JSON.parse(lines[index]!) as STChatMessage;
      if (message.is_user && typeof message.name === "string" && message.name.trim()) return message.name.trim();
    } catch {
      // skip malformed lines
    }
  }
  return null;
}

const INTERNAL_EXTRA_KEYS = new Set([
  "advancedMemoryReceipt",
  "cachedPrompt",
  "cachedRequestBody",
  "chatCompletionsReasoning",
  "chatSummaryFingerprint",
  "contextInjections",
  "conversationCommandContent",
  "encryptedReasoning",
  "geminiParts",
  "generationInfo",
  "generationReplay",
  "lorebookGenerationTriggers",
  "lorebookScan",
]);

function normalizeImportedExtra(raw: unknown): Record<string, unknown> {
  if (!isRecord(raw)) return {};

  const extra = { ...raw };
  const displayText = typeof extra.display_text === "string" ? extra.display_text : null;
  delete extra.display_text;
  delete extra.marinara_role;
  delete extra.marinara_character_id;
  delete extra.marinara_swipes;
  for (const key of INTERNAL_EXTRA_KEYS) {
    delete extra[key];
  }

  if (typeof extra.displayText !== "string" && displayText) {
    extra.displayText = displayText;
  }

  return extra;
}

function normalizeImportedThinking(raw: unknown): string | null {
  return typeof raw === "string" && raw.trim().length > 0 ? raw : null;
}

function normalizeSwipeContents(raw: unknown, fallbackContent: string): string[] {
  if (!Array.isArray(raw)) return [fallbackContent];

  const swipes = raw.filter((swipe): swipe is string => typeof swipe === "string");
  return swipes.length > 0 ? swipes : [fallbackContent];
}

function normalizeSwipeIndex(raw: unknown, swipeCount: number): number {
  const numeric = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : Number.NaN;
  if (!Number.isInteger(numeric) || numeric < 0 || numeric >= swipeCount) return 0;
  return numeric;
}

function normalizeMarinaraSwipeMetadata(extra: STChatMessageExtra | undefined) {
  const rawSwipes = Array.isArray(extra?.marinara_swipes) ? extra.marinara_swipes : [];
  const byIndex = new Map<
    number,
    {
      extra: Record<string, unknown>;
      createdAt: string | null;
    }
  >();

  for (const rawSwipe of rawSwipes) {
    if (!isRecord(rawSwipe)) continue;
    const index = typeof rawSwipe.index === "number" && Number.isInteger(rawSwipe.index) ? rawSwipe.index : null;
    if (index === null || index < 0) continue;
    const createdAt = parseTrustedTimestamp(
      typeof rawSwipe.created_at === "string"
        ? rawSwipe.created_at
        : typeof rawSwipe.createdAt === "string"
          ? rawSwipe.createdAt
          : undefined,
    );
    byIndex.set(index, {
      extra: normalizeImportedExtra(rawSwipe.extra),
      createdAt,
    });
  }

  return byIndex;
}

/** A Marinara export's cast (`characters`): each character's id and name in the exported chat. */
const exportedCastSchema = z.array(z.object({ id: z.string().min(1).max(256), name: z.string().max(512) })).max(512);

/**
 * The exported cast's characters here, source id to local id: the character with the same id, else the only other
 * one with the same name (a chat moved to another install, its characters made again). An import into a chat looks
 * only at that chat's characters.
 */
async function linkExportedCast(db: DB, cast: z.infer<typeof exportedCastSchema>, candidateIds?: string[]) {
  const links = new Map<string, string>();
  if (!cast.length) return links;
  const characters = createCharactersStorage(db);
  const rows = candidateIds?.length
    ? await characters.getByIds(candidateIds)
    : await characters.listIncluding(cast.map((entry) => entry.id));
  const byName = new Map<string, string[]>();
  for (const row of rows) {
    let name = "";
    try {
      name = normalizeTextForMatch(JSON.parse(row.data)?.name);
    } catch {
      // an unreadable card links by id only
    }
    if (name) byName.set(name, [...(byName.get(name) ?? []), row.id]);
  }
  const local = new Set(rows.map((row) => row.id));
  const linked = new Set<string>();
  const link = (sourceId: string, localId: string) => {
    links.set(sourceId, localId);
    linked.add(localId);
  };
  for (const entry of cast) if (local.has(entry.id) && !linked.has(entry.id)) link(entry.id, entry.id);
  for (const entry of cast) {
    if (links.has(entry.id)) continue;
    const named = (byName.get(normalizeTextForMatch(entry.name)) ?? []).filter((id) => !linked.has(id));
    if (named.length === 1) link(entry.id, named[0]!);
  }
  // In the exported order, which the cast's memory checkpoints were made with.
  return new Map(cast.flatMap((entry) => (links.has(entry.id) ? [[entry.id, links.get(entry.id)!] as const] : [])));
}

function sanitizeImportedMarinaraMetadata(
  metadata: Record<string, unknown>,
  localGameId: string,
): Record<string, unknown> {
  // Outside addresses (Discord mirror, translator, haptics server) stay on the install that set them.
  const sanitized = omitChatMetadataLocalDestinations(metadata);

  // These are source-chat pointers. Keeping them after import can make the new
  // branch/session operate on the exported campaign or an already-closed scene.
  delete sanitized.activeSceneChatId;
  delete sanitized.sceneOriginChatId;
  delete sanitized.scenePackageOrigin;
  delete sanitized.scenePackageData;
  delete sanitized.sceneStatus;
  delete sanitized.branchParentChatId;
  delete sanitized.branchParentMessageId;
  delete sanitized.branchMessageId;

  if (typeof sanitized.gameId === "string" && sanitized.gameId.trim().length > 0) {
    sanitized.gameId = localGameId;
  }

  return sanitized;
}

/**
 * Import a SillyTavern JSONL chat file.
 *
 * Format: Line 0 = header JSON, lines 1+ = message JSON per line.
 */
export async function importSTChat(jsonlContent: string, db: DB, opts?: ImportSTChatOptions) {
  // The chat is made first and filled in after. If filling it in fails, the half-made chat goes again (with what
  // hangs off it, such as a game world snapshot), so a failed file leaves nothing behind and a re-run makes no
  // duplicate.
  const created: { chatId?: string } = {};
  try {
    return await importSTChatInto(jsonlContent, db, opts, created);
  } catch (err) {
    if (created.chatId) {
      await createChatsStorage(db)
        .remove(created.chatId)
        .catch((cleanupErr) => logger.warn(cleanupErr, "Could not remove the half-imported chat %s", created.chatId));
    }
    throw err;
  }
}

async function importSTChatInto(
  jsonlContent: string,
  db: DB,
  opts: ImportSTChatOptions | undefined,
  created: { chatId?: string },
) {
  const storage = createChatsStorage(db);
  const lines = jsonlContent.split("\n").filter((l) => l.trim());

  if (lines.length < 2) {
    return { error: "Invalid JSONL: too few lines" };
  }

  const header = JSON.parse(lines[0]!) as STChatHeader;
  const characterName = header.character_name ?? "Unknown";
  const userName = header.user_name ?? "User";
  const headerMetadata = isRecord(header.chat_metadata) ? header.chat_metadata : {};
  const marinaraMetadata = isRecord(headerMetadata.marinara_metadata) ? headerMetadata.marinara_metadata : {};
  const importedSpatialHistory = Array.isArray(marinaraMetadata.spatialContextHistory)
    ? marinaraMetadata.spatialContextHistory
    : [];
  const importedBranchName =
    opts?.branchName ??
    (typeof headerMetadata.branchName === "string"
      ? headerMetadata.branchName
      : typeof marinaraMetadata.branchName === "string"
        ? marinaraMetadata.branchName
        : null);
  // The file's own mode wins over the person's pick; a plain SillyTavern log can't hold a game.
  const importedMode =
    opts?.mode ??
    normalizeImportedMode(headerMetadata.mode) ??
    normalizeImportedMode(marinaraMetadata.mode) ??
    (opts?.modeFallback === "game" ? null : opts?.modeFallback) ??
    "roleplay";

  const importNotes: STChatImportNote[] = [];
  // Marinara's own exports carry their note in marinara_metadata, which wins below.
  const authorsNote = readSillyTavernAuthorsNote(headerMetadata);
  if (authorsNote && marinaraMetadata.authorNotes === undefined) importNotes.push(authorsNote.note);
  const sillyTavernMetadata: Record<string, unknown> =
    authorsNote && marinaraMetadata.authorNotes === undefined ? { ...authorsNote.metadata } : {};
  // SillyTavern's chat variables ({{setvar}}/{{getvar}}) become this chat's variables.
  const stVariables = Object.keys(marinaraMetadata).length === 0 ? readSillyTavernVariables(headerMetadata) : {};
  if (Object.keys(stVariables).length > 0) {
    sillyTavernMetadata.macroVariables = stVariables;
    importNotes.push({ kind: "variables", count: Object.keys(stVariables).length });
  }

  // The persona SillyTavern spoke as: its persona lock (an avatar file), else the user's name.
  let personaId = opts?.personaId;
  const stUserName = sillyTavernUserName(header, lines);
  if (personaId === undefined && !opts?.personaCharacterId && Object.keys(marinaraMetadata).length === 0) {
    const lookup = opts?.personaLookup ?? (await buildPersonaLookup(db));
    const lockedAvatar = typeof headerMetadata.persona === "string" ? headerMetadata.persona : null;
    personaId =
      (lockedAvatar ? lookup.get(`avatar:${lockedAvatar}`) : undefined) ??
      (stUserName ? lookup.get(personaLookupKey(stUserName)) : undefined) ??
      null;
    if (stUserName && personaLookupKey(stUserName) !== personaLookupKey("User")) {
      // Name the persona the chat is linked to; the avatar lock can point at another name than the header's.
      const linked = personaId
        ? await createCharactersStorage(db)
            .getPersona(personaId)
            .catch(() => null)
        : null;
      importNotes.push(
        personaId
          ? { kind: "persona", name: linked?.data.name || stUserName }
          : { kind: "personaMissing", name: stUserName },
      );
      // With no persona of that name, a JSONL export still names the user as the file did.
      if (!personaId) sillyTavernMetadata.sillyTavernUserName = stUserName;
    }
  }

  // A Marinara export names its cast, which links to the characters here, also on another install (new ids).
  const parsedCast = exportedCastSchema.safeParse(marinaraMetadata.characters);
  const exportedCast = parsedCast.success ? parsedCast.data : [];
  const characterLinks = await linkExportedCast(db, exportedCast, opts?.characterIds);

  // Build characterIds array. Caller-supplied list wins so an import-into-group
  // can fully inherit the existing chat's roster instead of being limited to a
  // single matched character.
  const characterIds: string[] = [];
  if (opts?.characterIds?.length) {
    for (const cid of opts.characterIds) {
      if (cid && !characterIds.includes(cid)) characterIds.push(cid);
    }
  } else if (characterLinks.size) {
    for (const cid of characterLinks.values()) if (!characterIds.includes(cid)) characterIds.push(cid);
  } else if (opts?.characterId) {
    characterIds.push(opts.characterId);
  }
  // For group chats, collect all unique character IDs from speakerMap
  if (opts?.speakerMap) {
    for (const cid of Object.values(opts.speakerMap)) {
      if (cid && !characterIds.includes(cid)) characterIds.push(cid);
    }
  }

  const messageTimestamps: string[] = [];
  const parsedMsgInputs: ParsedSTChatMessageInput[] = [];
  const normalizedSpeakerMap = new Map<string, string>();
  for (const [speaker, characterId] of Object.entries(opts?.speakerMap ?? {})) {
    const key = normalizeSpeakerKey(speaker);
    if (key && !normalizedSpeakerMap.has(key)) normalizedSpeakerMap.set(key, characterId);
  }

  let hiddenMessages = 0;
  for (let i = 1; i < lines.length; i++) {
    try {
      const stMsg = JSON.parse(lines[i]!) as STChatMessage;

      const exportedRole =
        normalizeImportedRole(stMsg.role) ??
        normalizeImportedRole(stMsg.extra?.marinara_role) ??
        normalizeImportedRole(stMsg.extra?.type);
      // SillyTavern marks a message hidden from the AI with is_system; it is still the user's or the
      // character's message. Marinara's own exports write the role, and is_system there means a system message.
      const hiddenInSillyTavern = !exportedRole && stMsg.is_system === true;
      const role =
        exportedRole ?? (stMsg.is_user ? "user" : stMsg.is_system && !hiddenInSillyTavern ? "system" : "assistant");
      const rawContent = typeof stMsg.mes === "string" ? stMsg.mes : "";
      const messageExtra = normalizeImportedExtra(stMsg.extra);
      if (hiddenInSillyTavern) {
        messageExtra.hiddenFromAI = true;
        hiddenMessages += 1;
      }
      // SillyTavern saves the user's message as typed, so Only Display regex scripts apply as it is drawn. A
      // Marinara export keeps its own flag: older Marinara messages already hold those scripts' rewrite.
      if (role === "user" && typeof stMsg.extra?.marinara_role !== "string") messageExtra.displayRegexAtRender = true;
      const exportedThinking =
        normalizeImportedThinking(stMsg.thinking) ??
        normalizeImportedThinking(stMsg.reasoning) ??
        normalizeImportedThinking(stMsg.reasoning_content) ??
        // SillyTavern keeps a reply's reasoning in its extra.
        normalizeImportedThinking(stMsg.extra?.reasoning);
      if (exportedThinking && typeof messageExtra.thinking !== "string") {
        messageExtra.thinking = exportedThinking;
      }
      const storedMessageExtra = Object.keys(messageExtra).length > 0 ? messageExtra : undefined;
      const swipeContents = normalizeSwipeContents(stMsg.swipes, rawContent);
      const activeSwipeIndex = normalizeSwipeIndex(stMsg.swipe_id, swipeContents.length);
      // Marinara exports store the currently displayed message in `mes`.
      // Older/broken exports could leave `swipes[swipe_id]` stale after a manual
      // edit, so prefer `mes` for the active swipe while preserving alternates.
      swipeContents[activeSwipeIndex] = rawContent;
      const content = swipeContents[activeSwipeIndex] ?? rawContent;
      const swipeMetadata = normalizeMarinaraSwipeMetadata(stMsg.extra);
      const swipes = swipeContents.map((swipeContent, index) => {
        const storedSwipe = swipeMetadata.get(index);
        const swipeExtra =
          index === activeSwipeIndex
            ? { ...(storedSwipe?.extra ?? {}), ...(storedMessageExtra ?? {}) }
            : {
                ...(storedSwipe?.extra ?? {}),
                // Hidden in SillyTavern means the whole message, whichever swipe is showing.
                ...(hiddenInSillyTavern ? { hiddenFromAI: true } : {}),
              };
        return {
          index,
          content: swipeContent,
          extra: swipeExtra,
          createdAt: storedSwipe?.createdAt ?? null,
        };
      });

      // Resolve character ID for this message
      let messageCharacterId: string | null = null;
      if (role === "assistant") {
        const exportedCharacterId =
          typeof stMsg.character_id === "string"
            ? stMsg.character_id
            : typeof stMsg.extra?.marinara_character_id === "string"
              ? stMsg.extra.marinara_character_id
              : null;
        if (opts?.speakerMap) {
          // Group chat: look up speaker
          const importedSpeakerId =
            normalizedSpeakerMap.get(normalizeSpeakerKey(stMsg.original_avatar)) ??
            normalizedSpeakerMap.get(normalizeSpeakerKey(stMsg.name)) ??
            null;
          messageCharacterId = exportedCharacterId ?? importedSpeakerId ?? opts?.characterId ?? null;
        } else {
          messageCharacterId = exportedCharacterId ?? opts?.characterId ?? null;
        }
      }

      const createdAt = parseTrustedTimestamp(stMsg.send_date);

      parsedMsgInputs.push({
        ...(typeof stMsg.marinara_message_id === "string" && stMsg.marinara_message_id.trim()
          ? { sourceMessageId: stMsg.marinara_message_id }
          : {}),
        role,
        characterId: messageCharacterId,
        content,
        parsedCreatedAt: createdAt,
        extra: storedMessageExtra,
        activeSwipeIndex,
        swipes,
      });
    } catch {
      // Skip malformed lines
    }
  }

  if (hiddenMessages > 0) importNotes.push({ kind: "hiddenMessages", count: hiddenMessages });

  // A SillyTavern group: every member answered as its own message, which is Individual mode here.
  const stGroupMode =
    opts?.speakerMap && Object.keys(marinaraMetadata).length === 0
      ? {
          groupChatMode: opts.groupChatMode ?? ("individual" as const),
          ...(opts.groupChatMode
            ? {}
            : { groupResponseOrder: stGroupResponseOrder(opts.stGroupActivationStrategy, importedMode) }),
        }
      : null;
  if (stGroupMode && !opts?.groupChatMode) importNotes.push({ kind: "groupIndividual" });

  // Parsed messages keep the exported character ids, which memory digests were made from; saved ones use this
  // install's.
  const msgInputs = normalizeTranscriptTimestamps(parsedMsgInputs, opts?.timestampOverrides).map(
    ({ parsedCreatedAt, sourceMessageId: _sourceMessageId, ...input }) => {
      messageTimestamps.push(input.createdAt);
      const linked = withAdvancedMemoryCharacterIds(input, characterLinks);
      return {
        ...linked,
        swipes: linked.swipes?.map((swipe) => withAdvancedMemoryCharacterIds(swipe, characterLinks)),
      };
    },
  );

  const latestMessageTimestamp = latestTrustedTimestamp(messageTimestamps);
  const chatTimestamps = normalizeTimestampOverrides({
    createdAt: opts?.timestampOverrides?.createdAt ?? latestMessageTimestamp ?? null,
    updatedAt:
      latestMessageTimestamp ?? opts?.timestampOverrides?.updatedAt ?? opts?.timestampOverrides?.createdAt ?? null,
  });

  // Left out, the chat gets the default prompt preset, as a chat started here does (the setup wizard attaches it):
  // with none it was assembled very differently from a new chat, and nothing said so (QC panel 3 p2-04).
  let promptPresetId = opts?.promptPresetId;
  if (promptPresetId === undefined) {
    const defaultPreset = await createPromptsStorage(db).getDefault();
    promptPresetId = defaultPreset?.id ?? null;
    importNotes.push(defaultPreset ? { kind: "preset", name: defaultPreset.name } : { kind: "presetNone" });
  }

  const chat = await storage.create(
    {
      name: opts?.chatName ?? characterName,
      mode: importedMode,
      characterIds,
      groupId: opts?.groupId ?? null,
      personaId: personaId ?? null,
      personaCharacterId: opts?.personaCharacterId ?? null,
      promptPresetId,
      connectionId: opts?.connectionId ?? null,
    },
    chatTimestamps,
  );

  if (!chat) return { error: "Failed to create chat" };
  created.chatId = chat.id;

  // Preserve an imported branch/file label separately from the main thread/chat name.
  if (
    Object.keys(marinaraMetadata).length > 0 ||
    Object.keys(sillyTavernMetadata).length > 0 ||
    stGroupMode ||
    opts?.groupChatMode ||
    importedBranchName
  ) {
    const existingMetadata = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : (chat.metadata ?? {});
    const importedMetadata = sanitizeImportedMarinaraMetadata(
      marinaraMetadata,
      opts?.groupId ?? chat.groupId ?? chat.id,
    );
    delete importedMetadata.spatialContextHistory;
    delete importedMetadata.characters;
    delete importedMetadata.advancedMemoryTransfer;
    delete importedMetadata.memoryRecallChunks;
    delete importedMetadata.advancedMemoryState;
    delete importedMetadata.gameWorldSnapshot;
    // A game's world: a world this Engine's generator made is made now from its recipe, as
    // its edits are saved later; another generator's comes from the snapshot it came with, checked whole,
    // kept before the metadata that names the world.
    if (importedMetadata.gameWorld != null) {
      const snapshots = createGameWorldSnapshotsStorage(db);
      const sent = readWorldSnapshot(marinaraMetadata.gameWorldSnapshot);
      const read =
        sent.ok && sent.snapshot.generatorVersion === WORLD_GENERATOR_VERSION
          ? ({ ok: false, issues: ["its recipe does not make a world"] } as const)
          : sent;
      if (read.ok) await snapshots.put(chat.id, read.snapshot);
      const game = read.ok
        ? gameWorldFromSnapshot(read.snapshot)
        : await saveGameWorldSnapshot(db, chat.id, importedMetadata);
      if (!game) {
        logger.warn(
          "Imported game chat %s has a world this Engine cannot read: %s",
          chat.id,
          read.ok ? "" : read.issues[0],
        );
      }
      // The living world earlier sessions left, folded again from what they carried.
      const carried = worldLedgerCarry(importedMetadata.gameLedgerCarry);
      if (game && carried?.tags) await snapshots.setFold(chat.id, worldFold(game, readWorldLedger([carried.tags])));
    }
    await storage.patchMetadata(
      chat.id,
      {
        ...existingMetadata,
        ...sillyTavernMetadata,
        ...(stGroupMode ?? {}),
        ...importedMetadata,
        // A mode picked at import time wins over what the file carried.
        ...(opts?.groupChatMode ? { groupChatMode: opts.groupChatMode } : {}),
        ...(importedBranchName ? { branchName: importedBranchName } : {}),
      },
      { touchUpdatedAt: false },
    );
  }

  // "Imported" and where it came from, as chat tags rather than in the name (both optional).
  if (opts?.importTags) {
    const importTags = opts.importTags;
    // A chat Marinara exported carries its own metadata block; anything else came from SillyTavern.
    const source = opts.source ?? (Object.keys(marinaraMetadata).length > 0 ? "marinara" : "st");
    await storage.patchMetadata(
      chat.id,
      (current) => ({
        ...current,
        tags: withImportTags(Array.isArray(current.tags) ? current.tags : [], source, importTags),
      }),
      { touchUpdatedAt: false },
    );
  }

  const importedMessageIds = await storage.createMessagesBatch(chat.id, msgInputs, chatTimestamps);
  // Remember the file only once its messages are saved: a chat left half-made by a failed import must not make
  // "Skip what's already here" pass over the file on the next try.
  if (opts?.sourceFingerprint) {
    await storage.patchMetadata(chat.id, { importFingerprint: opts.sourceFingerprint }, { touchUpdatedAt: false });
  }
  const sourceIdCounts = new Map<string, number>();
  for (const message of parsedMsgInputs)
    if (message.sourceMessageId) {
      sourceIdCounts.set(message.sourceMessageId, (sourceIdCounts.get(message.sourceMessageId) ?? 0) + 1);
    }
  const sourceToImportedMessageId = new Map(
    parsedMsgInputs.flatMap((message, index) =>
      message.sourceMessageId && sourceIdCounts.get(message.sourceMessageId) === 1 && importedMessageIds[index]
        ? [[message.sourceMessageId, importedMessageIds[index]!] as const]
        : [],
    ),
  );
  // Only Marinara exports carry interruption receipts. Skipping the remap for chats without any keeps a big
  // SillyTavern import from re-reading every message and swipe already in memory once per chat.
  if (msgInputs.some(carriesInterruptionReceipt)) {
    await storage.remapRoleplayInterruptionTargets(chat.id, sourceToImportedMessageId);
  }
  const restoredMemoryChunks = await restoreMemoryChunks(db, chat.id, marinaraMetadata.memoryRecallChunks);
  let indexImportedMemory = false;
  if (importedMode === "roleplay" && marinaraMetadata.advancedMemory) {
    const existing = await storage.getById(chat.id);
    // The summary entries written above live in their own table (#10629), not in the row.
    const metadata: Record<string, unknown> = existing?.metadata
      ? {
          ...(JSON.parse(existing.metadata) as Record<string, unknown>),
          summaryEntries: await storage.getSummaryEntries(chat.id, existing.metadata),
        }
      : {};
    const remappedMetadata = remapAdvancedMemoryMetadata(
      metadata,
      sourceToImportedMessageId,
      characterIds,
      true,
      characterLinks,
    );
    Object.assign(
      remappedMetadata,
      remapImportedChatSummary(metadata, sourceToImportedMessageId, importedMessageIds, { advancedMemory: true }),
    );
    await storage.patchMetadata(chat.id, remappedMetadata, { touchUpdatedAt: false });
    const sourceMessages = parsedMsgInputs.flatMap((message) =>
      message.sourceMessageId ? [{ ...message, id: message.sourceMessageId }] : [],
    );
    const recordIds = await copyAdvancedMemoryRecords({
      db,
      chatId: chat.id,
      records: marinaraMetadata.advancedMemoryTransfer,
      sourceMessages,
      messageIds: sourceToImportedMessageId,
      characterIds,
      sourceCharacterIds: characterLinks,
      metadata: remappedMetadata,
    });
    // The exported chat's preparation comes back as a branch keeps it, checked against the exported messages
    // and policy, so recall works from the first reply.
    const ready = await createAdvancedMemoryService(db).restoreTransferredState(
      chat.id,
      {
        individual: marinaraMetadata.groupChatMode === "individual",
        // An export from before the cast was saved is read as this chat's.
        characterIds: exportedCast.length ? exportedCast.map((entry) => entry.id) : characterIds,
        settings: normalizeAdvancedMemorySettings(marinaraMetadata.advancedMemory),
        metadata: { advancedMemoryState: marinaraMetadata.advancedMemoryState },
        messages: sourceMessages,
      },
      sourceToImportedMessageId,
      recordIds,
      characterLinks,
    );
    indexImportedMemory = ready && recordIds.size > 0;
  } else if (importedMode === "roleplay" && namesSummaryMessages(marinaraMetadata)) {
    // Without Advanced Memory the Chat Summary still follows its messages to their new ids (#11135). Read and written
    // in one turn of the chat's metadata queue, so an edit made in the new chat meanwhile isn't overwritten.
    await storage.patchMetadata(
      chat.id,
      (current) => {
        const remapped = remapImportedChatSummary(current, sourceToImportedMessageId, importedMessageIds, {
          advancedMemory: false,
        });
        return {
          summaryEntries: remapped.summaryEntries,
          summary: remapped.summary,
          lastAutomaticSummaryMessageId: remapped.lastAutomaticSummaryMessageId,
        };
      },
      { touchUpdatedAt: false, withSummaryEntries: true },
    );
  }
  const spatialStorage = createSpatialContextStorage();
  for (const candidate of importedSpatialHistory) {
    if (!isRecord(candidate)) continue;
    const messageIndex = candidate.messageIndex;
    const swipeIndex = candidate.swipeIndex;
    const definitionRevision = candidate.definitionRevision;
    const currentLocationId = candidate.currentLocationId;
    if (
      !Number.isSafeInteger(messageIndex) ||
      typeof messageIndex !== "number" ||
      messageIndex < -1 ||
      !Number.isSafeInteger(swipeIndex) ||
      typeof swipeIndex !== "number" ||
      swipeIndex < 0 ||
      !Number.isSafeInteger(definitionRevision) ||
      typeof definitionRevision !== "number" ||
      definitionRevision < 0 ||
      (currentLocationId !== null &&
        (typeof currentLocationId !== "string" ||
          currentLocationId.length === 0 ||
          currentLocationId.length > SPATIAL_CONTEXT_LIMITS.maxIdLength ||
          currentLocationId !== currentLocationId.trim()))
    ) {
      continue;
    }
    if (messageIndex === -1 && swipeIndex !== 0) continue;
    if (messageIndex >= 0 && !msgInputs[messageIndex]?.swipes?.some((swipe) => swipe.index === swipeIndex)) continue;
    const messageId = messageIndex === -1 ? "" : importedMessageIds[messageIndex];
    if (messageId === undefined) continue;
    await spatialStorage.replaceAtAnchor({
      chatId: chat.id,
      messageId,
      swipeIndex,
      currentLocationId,
      definitionRevision,
      source: "branch_copy",
      transitionCommandId: null,
      transitionPayloadHash: null,
    });
  }

  // SillyTavern's chat lorebook: turned on in this chat when a lorebook of that name is here.
  const chatWorld = typeof headerMetadata.world_info === "string" ? headerMetadata.world_info.trim() : "";
  if (chatWorld && !opts?.skipChatLorebook) {
    try {
      const linked = await (await createSTLorebookLinker(db)).linkChat(chatWorld, chat.id);
      importNotes.push(
        linked ? { kind: "chatLorebook", name: linked } : { kind: "chatLorebookMissing", name: chatWorld },
      );
    } catch (err) {
      logger.warn(err, "[import] Could not turn on the chat's SillyTavern lorebook");
    }
  }

  // A file carries no vectors: this install's embedder makes them in the background, as Reindex does.
  if (indexImportedMemory) {
    createAdvancedMemoryService(db)
      .reindex(chat.id, { blocking: false })
      .catch((err) => logger.warn(err, "[import] Could not index the imported memories of chat %s", chat.id));
  }
  // Memory Recall's chunks came as text too: this install's embedder makes their vectors in the background.
  if (restoredMemoryChunks > 0) {
    void (async () => {
      const saved = await storage.getById(chat.id);
      const embeddingSource = await resolveMemoryRecallEmbeddingSource(db, {
        chatMetadata: saved?.metadata,
        connectionId: saved?.connectionId,
      });
      await embedPendingMemoryChunks(db, chat.id, { embeddingSource });
    })().catch((err) => logger.warn(err, "[import] Could not embed the imported memory chunks of chat %s", chat.id));
  }

  return {
    success: true,
    chatId: chat.id,
    mode: importedMode,
    characterName,
    userName,
    messagesImported: msgInputs.length,
    importNotes,
  };
}

/** Whether an export's metadata names messages for its Chat Summary: an entry's, or the automatic summary's last one. */
function namesSummaryMessages(metadata: Record<string, unknown>): boolean {
  return (
    typeof metadata.lastAutomaticSummaryMessageId === "string" ||
    (Array.isArray(metadata.summaryEntries) &&
      metadata.summaryEntries.some(
        (entry) => isRecord(entry) && Array.isArray(entry.messageIds) && entry.messageIds.length > 0,
      ))
  );
}

/**
 * A Marinara export's Chat Summary, moved onto the imported messages: each entry's messages, the ones it hid and its
 * range, and the automatic summary's last message. Only the ids change, so an entry's `sourceFingerprint`, a hash of
 * its messages' text, still matches. When an entry's messages didn't all come along, Advanced Memory, which writes its
 * own summaries again, drops an automatic entry and turns a manual one off. Without it the entry keeps its text and
 * on/off state and covers the messages that came along. When none did (exports from before September 2026 name no
 * message ids), it keeps only its range (#11135).
 */
export function remapImportedChatSummary(
  metadata: Record<string, unknown>,
  sourceToImportedMessageId: ReadonlyMap<string, string>,
  importedMessageIds: readonly string[],
  options: { advancedMemory: boolean },
) {
  const messageIndexes = new Map(importedMessageIds.map((id, index) => [id, index + 1]));
  // Without Advanced Memory the new chat is open while this runs, so an id that already names one of its messages (a
  // summary written there meanwhile) stays as it is.
  const toImported = (id: string) =>
    sourceToImportedMessageId.get(id) ?? (!options.advancedMemory && messageIndexes.has(id) ? id : undefined);
  const entries = normalizeChatSummaryEntries(metadata.summaryEntries, {
    legacySummary: typeof metadata.summary === "string" ? metadata.summary : null,
  }).flatMap((entry) => {
    if (!entry.messageIds?.length) return [entry];
    const ids = entry.messageIds.flatMap((id) => toImported(id) ?? []);
    if (options.advancedMemory && ids.length < entry.messageIds.length) {
      return entry.origin === "automated"
        ? []
        : [
            {
              ...entry,
              enabled: false,
              messageIds: undefined,
              hiddenMessageIds: undefined,
              rangeStartIndex: undefined,
              rangeEndIndex: undefined,
            },
          ];
    }
    // The whole chat came in order, so the saved range still counts the same messages.
    if (ids.length === 0) return [{ ...entry, messageIds: undefined, hiddenMessageIds: undefined }];
    // One pass, not a spread: an entry can cover more messages than a call takes arguments.
    const positions = ids.map((id) => messageIndexes.get(id)!);
    return [
      {
        ...entry,
        messageIds: ids,
        hiddenMessageIds: entry.hiddenMessageIds?.flatMap((id) => toImported(id) ?? []),
        rangeStartIndex: positions.reduce((low, position) => Math.min(low, position)),
        rangeEndIndex: positions.reduce((high, position) => Math.max(high, position)),
      },
    ];
  });
  const anchor = metadata.lastAutomaticSummaryMessageId;
  return {
    summaryEntries: entries,
    summary: compileChatSummaryEntries(entries),
    lastAutomaticSummaryMessageId: typeof anchor === "string" ? (toImported(anchor) ?? null) : null,
  };
}

/** Whether a message's stored extras could hold a roleplay interruption receipt (see readRoleplayInterruption). */
function carriesInterruptionReceipt(input: {
  extra?: unknown;
  swipeExtra?: unknown;
  swipes?: Array<{ extra?: unknown }>;
}) {
  const extras = [input.extra, input.swipeExtra, ...(input.swipes ?? []).map((swipe) => swipe.extra)];
  return extras.some((extra) => {
    if (extra === undefined || extra === null) return false;
    const text = typeof extra === "string" ? extra : JSON.stringify(extra);
    return typeof text === "string" && text.includes("targetMessageId");
  });
}
