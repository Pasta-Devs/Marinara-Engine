// Game: the Lorebook Keeper that writes a game's lorebook after a session ends (#10605).
import type { DB } from "../../db/connection.js";
import {
  type GameSetupConfig,
  type GameNpc,
  type SessionSummary,
  extractLeadingThinkingBlocks,
} from "@marinara-engine/shared";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { isPartyNpcId } from "../generation/game-party-utils.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { GAME_LOREBOOK_KEEPER_SOURCE_ID } from "../lorebook/game-lorebook-scope.js";
import type { ChatMessage } from "../llm/base-provider.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { fitMessagesToModelAccessContext } from "../generation/model-access-policy.js";
import { logger } from "../../lib/logger.js";
import { parseStoredJson } from "./jsonish.js";
import {
  type GameTranscriptMessage,
  applyGameSegmentEditsForPrompt,
  isSessionConclusionMessage,
  formatGameTranscript,
  type StoredChatRecord,
  parseChatCharacterIds,
  parseMeta,
  parseJSON,
} from "./game-chat-records.js";
import { reconcileGamePartyCharacterIds, buildPartyNpcId } from "./game-party-roster.js";
import {
  resolveConnection,
  resolveStoredGameGenerationParameters,
  createGameMainProvider,
  gameGenOptions,
  resolveGameModelAccessPolicy,
  runGameChatComplete,
  assertCompleteGameJson,
} from "./game-generation-runtime.js";

const GAME_LOREBOOK_KEEPER_DEFAULT_OUTPUT_TOKENS = 16_384;

const GAME_LOREBOOK_KEEPER_MAX_ENTRIES = 32;

type GameLorebookKeeperEntry = {
  entryName: string;
  content: string;
  keys: string[];
  tag: string;
  description: string;
};

type GameLorebookKeeperBook = {
  id: string;
  name?: string | null;
  chatId?: string | null;
  sourceAgentId?: string | null;
};

type GameLorebookKeeperRunResult =
  | { status: "success"; lorebookId: string; entryCount: number }
  | { status: "failed"; lorebookId: string | null; error: string; rawJson?: string; cause?: unknown }
  | { status: "skipped"; reason: string };

function normalizeKeeperStringList(value: unknown, limit = 8): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(value.map((item) => (typeof item === "string" ? item.trim() : "")).filter((item) => item.length > 0)),
  ).slice(0, limit);
}

function truncateKeeperName(name: string): string {
  const trimmed = name.replace(/\s+/g, " ").trim();
  return trimmed.length <= 190 ? trimmed : `${trimmed.slice(0, 187).trim()}...`;
}

function inferKeeperKeys(entryName: string, tag: string): string[] {
  const cleaned = entryName
    .replace(/session\s+\d+/gi, " ")
    .replace(/[^a-zA-Z0-9\s'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const words = cleaned
    .split(" ")
    .map((word) => word.trim())
    .filter(
      (word) => word.length >= 3 && !["lore", "world", "party", "player", "locations"].includes(word.toLowerCase()),
    );
  return Array.from(new Set([...words.slice(0, 5), tag].filter(Boolean))).slice(0, 6);
}

export function normalizeGameLorebookKeeperEntries(raw: unknown): GameLorebookKeeperEntry[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const container = raw as { entries?: unknown; updates?: unknown };
  const rawEntries = Array.isArray(container.entries)
    ? container.entries
    : Array.isArray(container.updates)
      ? container.updates
      : [];

  return rawEntries
    .flatMap((entry): GameLorebookKeeperEntry[] => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const source = entry as Record<string, unknown>;
      const nestedEntry =
        source.entry && typeof source.entry === "object" && !Array.isArray(source.entry)
          ? (source.entry as Record<string, unknown>)
          : {};
      const rawName =
        typeof source.entryName === "string"
          ? source.entryName
          : typeof source.name === "string"
            ? source.name
            : typeof nestedEntry.name === "string"
              ? nestedEntry.name
              : "";
      const content =
        typeof source.content === "string"
          ? source.content.trim()
          : typeof nestedEntry.content === "string"
            ? nestedEntry.content.trim()
            : "";
      if (!rawName.trim() || !content) return [];

      const tag =
        typeof source.tag === "string" && source.tag.trim()
          ? source.tag.trim().replace(/\s+/g, "_").toLowerCase()
          : typeof nestedEntry.tag === "string" && nestedEntry.tag.trim()
            ? nestedEntry.tag.trim().replace(/\s+/g, "_").toLowerCase()
            : "game_lore";
      const entryName = truncateKeeperName(rawName);
      const keys = normalizeKeeperStringList(source.keys ?? nestedEntry.keys, 10);
      const description =
        typeof source.description === "string" && source.description.trim()
          ? source.description.trim()
          : typeof nestedEntry.description === "string" && nestedEntry.description.trim()
            ? nestedEntry.description.trim()
            : `Game Lorebook Keeper entry tagged ${tag}.`;

      return [
        {
          entryName,
          content,
          keys: keys.length > 0 ? keys : inferKeeperKeys(entryName, tag),
          tag,
          description,
        },
      ];
    })
    .slice(0, GAME_LOREBOOK_KEEPER_MAX_ENTRIES);
}

export function hasGameLorebookKeeperEntryEnvelope(raw: unknown): raw is { entries?: unknown[]; updates?: unknown[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const container = raw as { entries?: unknown; updates?: unknown };
  return Array.isArray(container.entries) || Array.isArray(container.updates);
}

function uniqueKeeperEntryName(name: string, usedNames: Set<string>): string {
  const base = truncateKeeperName(name);
  const normalizedBase = base.toLowerCase();
  if (!usedNames.has(normalizedBase)) {
    usedNames.add(normalizedBase);
    return base;
  }

  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = truncateKeeperName(`${base} (${suffix})`);
    const normalized = candidate.toLowerCase();
    if (!usedNames.has(normalized)) {
      usedNames.add(normalized);
      return candidate;
    }
  }

  const fallback = truncateKeeperName(`${base} (${crypto.randomUUID().slice(0, 8)})`);
  usedNames.add(fallback.toLowerCase());
  return fallback;
}

function formatGameLorebookKeeperTranscript(messages: GameTranscriptMessage[], meta: Record<string, unknown>): string {
  const promptMessages = applyGameSegmentEditsForPrompt(messages, meta)
    .filter((message) => message.role !== "system")
    .filter((message) => !isSessionConclusionMessage(message.content));
  return formatGameTranscript(promptMessages, { dmNotes: "drop" });
}

function formatGameLorebookKeeperError(error: unknown): string {
  return error instanceof Error ? error.message : String(error || "Lorebook Keeper failed.");
}

async function resolveGameLorebookKeeperPartyNames(
  db: DB,
  chat: NonNullable<StoredChatRecord>,
  meta: Record<string, unknown>,
  setupConfig: GameSetupConfig | null,
): Promise<string[]> {
  const chatCharacterIds = parseChatCharacterIds(chat.characterIds);
  const partyIds = setupConfig
    ? reconcileGamePartyCharacterIds(meta, setupConfig, chatCharacterIds)
    : Array.from(
        new Set(
          (Array.isArray(meta.gamePartyCharacterIds) ? meta.gamePartyCharacterIds : chatCharacterIds).filter(
            (id): id is string => typeof id === "string" && id.trim().length > 0,
          ),
        ),
      );
  if (partyIds.length === 0) return [];

  // By id: a party member moved to the persona library keeps its name here (#10015).
  const characterRows = await createCharactersStorage(db).getByIds(partyIds.filter((id) => !isPartyNpcId(id)));
  const characterNameById = new Map<string, string>();
  for (const row of characterRows as Array<{ id: string; data?: unknown }>) {
    const data = parseStoredJson<Record<string, unknown>>(row.data);
    const name = typeof data?.name === "string" ? data.name.trim() : "";
    if (name) characterNameById.set(row.id, name);
  }

  const npcs = Array.isArray(meta.gameNpcs) ? (meta.gameNpcs as GameNpc[]) : [];
  const cardNames = Array.isArray(meta.gameCharacterCards)
    ? (meta.gameCharacterCards as Array<Record<string, unknown>>)
        .map((card) => (typeof card.name === "string" ? card.name.trim() : ""))
        .filter(Boolean)
    : [];

  return partyIds.flatMap((id, index) => {
    if (!isPartyNpcId(id)) {
      const name = characterNameById.get(id) ?? cardNames[index] ?? "";
      return name ? [name] : [];
    }

    const npc = npcs.find((candidate) => buildPartyNpcId(candidate.name) === id);
    if (npc?.name) return [npc.name];

    const cardName = cardNames.find((name) => buildPartyNpcId(name) === id);
    return cardName ? [cardName] : [];
  });
}

export async function resolveGameLorebookKeeperBook(args: {
  lorebooksStore: ReturnType<typeof createLorebooksStorage>;
  chat: NonNullable<StoredChatRecord>;
  meta: Record<string, unknown>;
}): Promise<GameLorebookKeeperBook | null> {
  const preferredId =
    typeof args.meta.gameLorebookKeeperLorebookId === "string" && args.meta.gameLorebookKeeperLorebookId.trim()
      ? args.meta.gameLorebookKeeperLorebookId.trim()
      : null;

  if (preferredId) {
    const preferred = (await args.lorebooksStore.getById(preferredId)) as GameLorebookKeeperBook | null;
    if (
      preferred?.id &&
      (preferred.chatId === args.chat.id || preferred.sourceAgentId === GAME_LOREBOOK_KEEPER_SOURCE_ID)
    ) {
      return preferred;
    }
  }

  const chatBooks = (await args.lorebooksStore.listByChat(args.chat.id)) as unknown as GameLorebookKeeperBook[];
  const existing = chatBooks.find((book) => book.sourceAgentId === GAME_LOREBOOK_KEEPER_SOURCE_ID);
  if (existing) return existing;

  const rawName = `${args.chat.name?.trim() || "Game"} - Lorebook Keeper`;
  const created = (await args.lorebooksStore.create({
    name: truncateKeeperName(rawName),
    description: "Game-scoped lorebook maintained after session conclusion by Game Lorebook Keeper.",
    category: "world",
    chatId: args.chat.id,
    enabled: true,
    generatedBy: "agent",
    sourceAgentId: GAME_LOREBOOK_KEEPER_SOURCE_ID,
    tags: ["game", "lorebook-keeper"],
    scanDepth: 6,
    tokenBudget: 4096,
  })) as GameLorebookKeeperBook | null;

  return created?.id ? created : null;
}

function buildGameLorebookKeeperMessages(args: {
  chatName: string;
  setupConfig: GameSetupConfig | null;
  sessionNumber: number;
  sessionSummary: SessionSummary;
  partyNames: string[];
  existingEntries: Array<{ name?: string | null; tag?: string | null; keys?: string[] | null }>;
  transcriptText: string;
}): ChatMessage[] {
  const existingEntrySummary = args.existingEntries
    .slice(0, 80)
    .map((entry) => {
      const keys = Array.isArray(entry.keys) && entry.keys.length ? ` keys=${entry.keys.join(", ")}` : "";
      const tag = entry.tag ? ` tag=${entry.tag}` : "";
      return `- ${entry.name ?? "Untitled"}${tag}${keys}`;
    })
    .join("\n");

  const systemPrompt = [
    "You are Marinara's Game Lorebook Keeper.",
    "You run only after a Game Mode session concludes. This is separate from the chat/roleplay Lorebook Keeper agent.",
    "Create game-scoped lorebook entries only for durable continuity that helps future GM sessions: revealed world lore, meaningful locations, party discoveries, player revelations, important NPCs, exact exchanges, powers, factions, items, or consequences.",
    "Do not write a recap, invent future plot, record mundane rooms, transient actions, temporary combat states, or things the player did not learn.",
    "When exact dialogue matters, copy the exact lines. Otherwise keep entries concise and reusable.",
    "Return strict JSON only.",
  ].join("\n");

  const userPrompt = [
    `Game: ${args.chatName}`,
    `Session: ${args.sessionNumber}`,
    args.setupConfig
      ? `Setup: ${JSON.stringify({
          genre: args.setupConfig.genre,
          setting: args.setupConfig.setting,
          tone: args.setupConfig.tone,
          difficulty: args.setupConfig.difficulty,
          playerGoals: args.setupConfig.playerGoals,
          language: args.setupConfig.language,
        })}`
      : "Setup: unknown",
    `Party members at session end: ${args.partyNames.length ? args.partyNames.join(", ") : "none"}`,
    "",
    "Existing entries in the game lorebook:",
    existingEntrySummary || "- none yet",
    "",
    "Session conclusion JSON:",
    JSON.stringify(args.sessionSummary, null, 2),
    "",
    "Session transcript:",
    args.transcriptText || "[No transcript available]",
    "",
    "Write JSON in exactly this shape:",
    `{"entries":[{"entryName":"World Lore - Session ${args.sessionNumber}","tag":"world_lore","keys":["specific keyword"],"description":"short editor-facing note","content":"entry text"}]}`,
    "",
    "Entry rules:",
    "- Omit categories with no durable facts. Return an empty entries array if nothing should be saved.",
    "- World lore: one entry only when important lore was established or revealed.",
    "- Locations: one entry only for meaningful discovered places or reusable location context; do not list every room.",
    "- Party members: one entry per party member only when the player learned important details or had important exchanges. Keep at most 3 items per member.",
    "- Player revelations: one entry total only for history, nature, goals, powers, secrets, or relationships that matter later. Keep at most 3 items.",
    "- Entry names must include the session number so this run adds new notes instead of overwriting older session notes.",
    "- Provide 3-8 useful trigger keys.",
  ].join("\n");

  return [
    { role: "system", content: systemPrompt, contextKind: "prompt" },
    { role: "user", content: userPrompt, contextKind: "history" },
  ];
}

export async function createGameLorebookKeeperEntries(args: {
  lorebooksStore: ReturnType<typeof createLorebooksStorage>;
  lorebookId: string;
  sessionNumber: number;
  entries: GameLorebookKeeperEntry[];
  replaceExistingSessionEntries?: boolean;
}): Promise<number> {
  const existingEntries = (await args.lorebooksStore.listEntries(args.lorebookId)) as unknown as Array<{
    id: string;
    name?: string | null;
    locked?: unknown;
    dynamicState?: Record<string, unknown> | null;
  }>;

  if (args.replaceExistingSessionEntries) {
    for (const entry of existingEntries) {
      const state = entry.dynamicState && typeof entry.dynamicState === "object" ? entry.dynamicState : {};
      const isKeeperEntry = state.source === GAME_LOREBOOK_KEEPER_SOURCE_ID;
      const isSameSession = state.sessionNumber === args.sessionNumber;
      const isLocked = entry.locked === true || entry.locked === "true";
      if (isKeeperEntry && isSameSession && !isLocked) {
        await args.lorebooksStore.removeEntry(entry.id);
      }
    }
  }

  if (args.entries.length === 0) return 0;

  const refreshedEntries = args.replaceExistingSessionEntries
    ? ((await args.lorebooksStore.listEntries(args.lorebookId)) as Array<{ name?: string | null }>)
    : existingEntries;
  const usedNames = new Set(
    refreshedEntries.map((entry) => entry.name?.trim().toLowerCase()).filter((name): name is string => !!name),
  );

  let createdCount = 0;
  for (const entry of args.entries) {
    const name = uniqueKeeperEntryName(entry.entryName, usedNames);
    await args.lorebooksStore.createEntry({
      lorebookId: args.lorebookId,
      name,
      content: entry.content,
      description: entry.description,
      keys: entry.keys,
      enabled: true,
      constant: true,
      tag: entry.tag,
      role: "system",
      position: 0,
      depth: 4,
      order: 100 + refreshedEntries.length + createdCount,
      generationTriggerFilterMode: "include",
      generationTriggerFilters: ["game"],
      preventRecursion: true,
      dynamicState: {
        source: GAME_LOREBOOK_KEEPER_SOURCE_ID,
        sessionNumber: args.sessionNumber,
      },
    });
    createdCount += 1;
  }

  return createdCount;
}

export async function runGameLorebookKeeperAfterConclusion(args: {
  db: DB;
  chatId: string;
  connectionId?: string | null;
  sessionNumber: number;
  sessionSummary: SessionSummary;
  replaceExistingSessionEntries?: boolean;
  streaming?: boolean;
  signal?: AbortSignal;
  onToken?: () => void;
}): Promise<GameLorebookKeeperRunResult> {
  const chats = createChatsStorage(args.db);
  const chat = await chats.getById(args.chatId);
  if (!chat) return { status: "skipped", reason: "Chat not found" };
  const meta = parseMeta(chat.metadata);
  if (meta.gameLorebookKeeperEnabled !== true) return { status: "skipped", reason: "Lorebook Keeper is disabled" };

  let lorebookId: string | null = null;

  try {
    const lorebooksStore = createLorebooksStorage(args.db);
    const setupConfig = (meta.gameSetupConfig as GameSetupConfig | null) ?? null;
    const lorebook = await resolveGameLorebookKeeperBook({ lorebooksStore, chat, meta });
    if (!lorebook?.id) {
      throw new Error("Could not resolve target lorebook.");
    }
    lorebookId = lorebook.id;

    await chats.patchMetadata(args.chatId, (current) => {
      const activeLorebookIds = Array.isArray(current.activeLorebookIds)
        ? current.activeLorebookIds.filter((id): id is string => typeof id === "string")
        : [];
      return {
        gameLorebookKeeperLorebookId: lorebook.id,
        activeLorebookIds: Array.from(new Set([...activeLorebookIds, lorebook.id])),
        gameLorebookKeeperLastRun: {
          sessionNumber: args.sessionNumber,
          status: "running",
          updatedAt: new Date().toISOString(),
          lorebookId: lorebook.id,
        },
      };
    });

    const connections = createConnectionsStorage(args.db);
    const { conn, baseUrl, defaultGenerationParameters } = await resolveConnection(
      connections,
      args.connectionId,
      chat,
    );
    const generationParameters = resolveStoredGameGenerationParameters(meta, defaultGenerationParameters);
    const provider = await createGameMainProvider(connections, conn, baseUrl);
    const streaming = args.streaming ?? true;
    const options = gameGenOptions(
      conn.model,
      {
        maxTokens: GAME_LOREBOOK_KEEPER_DEFAULT_OUTPUT_TOKENS,
        temperature: 0.35,
        stream: streaming,
        signal: args.signal,
        ...(streaming ? { onToken: args.onToken ?? (() => {}), onThinking: args.onToken } : {}),
        onTokenKeepaliveOnly: true,
      },
      generationParameters,
      conn.provider,
    );
    const modelAccessPolicy = resolveGameModelAccessPolicy({
      provider: conn.provider,
      model: conn.model,
      maxContext: conn.maxContext,
      parameters: generationParameters,
    });

    const messages = await chats.listMessages(args.chatId);
    const partyNames = await resolveGameLorebookKeeperPartyNames(args.db, chat, meta, setupConfig);
    const existingEntries = (await lorebooksStore.listEntries(lorebook.id)) as Array<{
      name?: string | null;
      tag?: string | null;
      keys?: string[] | null;
    }>;
    const keeperMessages = buildGameLorebookKeeperMessages({
      chatName: chat.name || args.chatId,
      setupConfig,
      sessionNumber: args.sessionNumber,
      sessionSummary: args.sessionSummary,
      partyNames,
      existingEntries,
      transcriptText: formatGameLorebookKeeperTranscript(messages, meta),
    });
    const fitted = fitMessagesToModelAccessContext({
      messages: keeperMessages,
      policy: modelAccessPolicy,
      maxTokens: options.maxTokens,
    });

    const result = await runGameChatComplete(
      provider,
      fitted.trimmed ? fitted.messages : keeperMessages,
      options,
      "Game lorebook keeper",
    );
    const extraction = extractLeadingThinkingBlocks(result.content ?? "", generationParameters?.customThinkingTags);
    assertCompleteGameJson(extraction.content, result.finishReason);
    let parsed: Record<string, unknown>;
    try {
      parsed = parseJSON(extraction.content) as Record<string, unknown>;
    } catch (err) {
      const error = formatGameLorebookKeeperError(err);
      await chats.patchMetadata(args.chatId, {
        gameLorebookKeeperLastRun: {
          sessionNumber: args.sessionNumber,
          status: "failed",
          updatedAt: new Date().toISOString(),
          lorebookId: lorebook.id,
          error,
        },
      });
      logger.warn(err, "[game/lorebook-keeper] Generated lorebook JSON failed to parse for chat %s", args.chatId);
      return { status: "failed", lorebookId: lorebook.id, error, rawJson: extraction.content };
    }
    if (!hasGameLorebookKeeperEntryEnvelope(parsed)) {
      throw new Error("Lorebook Keeper JSON must include an entries or updates array.");
    }
    const entries = normalizeGameLorebookKeeperEntries(parsed);
    const createdCount = await createGameLorebookKeeperEntries({
      lorebooksStore,
      lorebookId: lorebook.id,
      sessionNumber: args.sessionNumber,
      entries,
      replaceExistingSessionEntries: args.replaceExistingSessionEntries,
    });

    await chats.patchMetadata(args.chatId, {
      gameLorebookKeeperLastRun: {
        sessionNumber: args.sessionNumber,
        status: "success",
        updatedAt: new Date().toISOString(),
        lorebookId: lorebook.id,
        entryCount: createdCount,
      },
    });

    logger.info(
      "[game/lorebook-keeper] Added %d entries to lorebook %s for chat %s session %d",
      createdCount,
      lorebook.id,
      args.chatId,
      args.sessionNumber,
    );
    return { status: "success", lorebookId: lorebook.id, entryCount: createdCount };
  } catch (err) {
    const error = formatGameLorebookKeeperError(err);
    await chats.patchMetadata(args.chatId, {
      gameLorebookKeeperLastRun: {
        sessionNumber: args.sessionNumber,
        status: "failed",
        updatedAt: new Date().toISOString(),
        lorebookId,
        error,
      },
    });
    logger.warn(err, "[game/lorebook-keeper] Failed to update game lorebook for chat %s", args.chatId);
    return { status: "failed", lorebookId, error, cause: err };
  }
}

export function queueGameLorebookKeeperAfterConclusion(
  args: Parameters<typeof runGameLorebookKeeperAfterConclusion>[0],
) {
  return runGameLorebookKeeperAfterConclusion(args).catch((err) => {
    logger.warn(err, "[game/lorebook-keeper] Queued run crashed for chat %s", args.chatId);
  });
}
