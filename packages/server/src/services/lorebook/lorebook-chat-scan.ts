import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { DECISION_SETTINGS_KEYS } from "../decision/decision-default.js";
import {
  cachedPromptDecisionAnswers,
  createLorebookDecisionResolver,
  latestTurnDecisionId,
  promptDecisionCacheKey,
} from "../decision/prompt-decisions.js";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import {
  estimateTextTokens,
  type LorebookEntryTimingState,
  type Lorebook,
  type LorebookEntry,
  type LorebookFolder,
} from "@marinara-engine/shared";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { personaPromptFields, resolveChatUserIdentity } from "../chat-user-identity.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { filterRelevantLorebooks, processLorebooks } from "./index.js";
import { runLorebookTestScan, type LorebookTestScanResult } from "./test-scan.js";
import { buildLorebookSemanticEmbeddingsById } from "./embeddings.js";
import { resolveOwnerSpatialProjection } from "../spatial-context/projection.js";
import { resolveLorebookScopeExclusions } from "./game-lorebook-scope.js";
import { capabilityPromptLocation } from "../generation/capability-prompt-runtime.js";
import {
  buildPromptMacroContext,
  resolveMacrosWithVariableSnapshot,
  resolvePromptIdleDuration,
  setLorebookEntryCounts,
} from "../prompt/index.js";
import { parseGameStateRow, resolveVisibleGameStateAnchor } from "../../routes/generate/generate-route-utils.js";
import { cardPromptText } from "../prompt/card-text.js";
import { resolveMemoryRecallEmbeddingSource } from "../memory-recall-embedding.js";
import { createSeededRandom } from "./seeded-random.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { asStringArray } from "./lorebook-export.js";

export function resolveScanGenerationTriggers(mode: unknown): string[] {
  const modeTrigger = mode === "game" ? "game" : typeof mode === "string" && mode.trim() ? mode.trim() : "roleplay";
  return Array.from(new Set(["test_scan", modeTrigger, "chat"]));
}

type CachedLorebookScanEntry = {
  id: string;
  /** Absent on scans compacted by the opt-in LOREBOOK_COMPACT_STORED_SCANS; the stored entry text is shown instead. */
  content?: string;
  matchedKeys: string[];
  activationSources: string[];
  matchType?: "keyword" | "semantic" | "constant" | "sticky";
  semanticScore?: number;
  /** A compacted scan drops `content` here when the entry has a stored row; that row supplies the text. */
  providerEntry?: Pick<LorebookEntry, "id" | "lorebookId" | "name" | "order" | "keys" | "constant" | "selective"> & {
    content?: string;
  };
};

type CachedLorebookScan = {
  activatedEntries: CachedLorebookScanEntry[];
  budgetSkippedEntries: Array<Record<string, unknown>>;
  chanceSkippedEntries: Array<Record<string, unknown>>;
  totalTokensEstimate: number;
  totalEntries: number;
};

function normalizeCachedLorebookScan(raw: unknown): CachedLorebookScan | null {
  const value = parseJsonRecord(raw);
  if (
    !Object.prototype.hasOwnProperty.call(value, "activatedEntries") &&
    !Object.prototype.hasOwnProperty.call(value, "budgetSkippedEntries")
  ) {
    return null;
  }

  const activatedEntries = Array.isArray(value.activatedEntries)
    ? value.activatedEntries.flatMap((entry): CachedLorebookScanEntry[] => {
        const candidate = parseJsonRecord(entry);
        if (typeof candidate.id !== "string") return [];
        const provider = parseJsonRecord(candidate.providerEntry);
        const providerEntry: CachedLorebookScanEntry["providerEntry"] =
          provider.id === candidate.id &&
          typeof provider.lorebookId === "string" &&
          typeof provider.name === "string" &&
          (provider.content === undefined || typeof provider.content === "string") &&
          typeof provider.order === "number" &&
          Number.isFinite(provider.order) &&
          Array.isArray(provider.keys) &&
          provider.keys.every((key) => typeof key === "string") &&
          typeof provider.constant === "boolean" &&
          typeof provider.selective === "boolean"
            ? {
                id: candidate.id,
                lorebookId: provider.lorebookId,
                name: provider.name,
                ...(typeof provider.content === "string" ? { content: provider.content } : {}),
                order: provider.order,
                keys: provider.keys,
                constant: provider.constant,
                selective: provider.selective,
              }
            : undefined;
        return [
          {
            id: candidate.id,
            ...(providerEntry ? { providerEntry } : {}),
            ...(typeof candidate.content === "string" ? { content: candidate.content } : {}),
            matchedKeys: Array.isArray(candidate.matchedKeys)
              ? candidate.matchedKeys.filter((key): key is string => typeof key === "string")
              : [],
            activationSources: Array.isArray(candidate.activationSources)
              ? candidate.activationSources.filter((source): source is string => typeof source === "string")
              : [],
            ...(candidate.matchType === "keyword" ||
            candidate.matchType === "semantic" ||
            candidate.matchType === "constant" ||
            candidate.matchType === "sticky"
              ? { matchType: candidate.matchType }
              : {}),
            ...(typeof candidate.semanticScore === "number" && Number.isFinite(candidate.semanticScore)
              ? { semanticScore: candidate.semanticScore }
              : {}),
          },
        ];
      })
    : [];

  const budgetSkippedEntries = Array.isArray(value.budgetSkippedEntries)
    ? value.budgetSkippedEntries.flatMap((entry): Array<Record<string, unknown>> => {
        const candidate = parseJsonRecord(entry);
        return typeof candidate.id === "string" ? [candidate] : [];
      })
    : [];

  const chanceSkippedEntries = Array.isArray(value.chanceSkippedEntries)
    ? value.chanceSkippedEntries.flatMap((entry): Array<Record<string, unknown>> => {
        const candidate = parseJsonRecord(entry);
        return typeof candidate.id === "string" ? [candidate] : [];
      })
    : [];

  const totalTokensEstimate =
    typeof value.totalTokensEstimate === "number" && Number.isFinite(value.totalTokensEstimate)
      ? value.totalTokensEstimate
      : estimateTextTokens(activatedEntries.map((entry) => entry.content).join(""));
  const totalEntries =
    typeof value.totalEntries === "number" && Number.isFinite(value.totalEntries)
      ? value.totalEntries
      : activatedEntries.length;

  return {
    activatedEntries,
    budgetSkippedEntries,
    chanceSkippedEntries,
    totalTokensEstimate,
    totalEntries,
  };
}

function selectMessagesForLastGenerationScan<T extends { role: string }>(messages: T[]): T[] {
  let lastGeneratedIndex = -1;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]!;
    if (message.role === "assistant" || message.role === "narrator") {
      lastGeneratedIndex = index;
      break;
    }
  }
  if (lastGeneratedIndex < 0) return messages;
  return messages.slice(0, lastGeneratedIndex);
}

function stringifyForSeed(value: unknown): string {
  try {
    const replacer = (_key: string, item: unknown): unknown => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return item;
      const record = item as Record<string, unknown>;
      return Object.keys(record)
        .sort()
        .reduce<Record<string, unknown>>((sorted, key) => {
          sorted[key] = record[key];
          return sorted;
        }, {});
    };
    return JSON.stringify(value ?? null, replacer) ?? "null";
  } catch {
    return "null";
  }
}

/** The lorebook entries a chat activated: the latest reply's stored scan when it has one, else a scan run now. */
export async function scanChatLorebooks(db: DB, chatId: string) {
  const storage = createLorebooksStorage(db);
  const chatsStorage = createChatsStorage(db);
  const chatMessages = await chatsStorage.listMessages(chatId);
  // CONST entries activate regardless of message content, so the scan
  // must run even when the chat has no messages.

  // Load chat to get characterIds and activeLorebookIds from metadata
  const chat = await chatsStorage.getById(chatId);
  let characterIds: string[] = [];
  let personaId: string | null = null;
  let identityForScan: Awaited<ReturnType<typeof resolveChatUserIdentity>> = null;
  let activeLorebookIds: string[] = [];
  let chatMeta: Record<string, unknown> = {};
  if (chat) {
    try {
      identityForScan = await resolveChatUserIdentity(createCharactersStorage(db), chat);
      personaId = identityForScan?.source === "persona" ? identityForScan.id : null;
      if (identityForScan?.source === "character") characterIds.push(identityForScan.id);
    } catch {
      /* ignore */
    }
    try {
      const chatCharacterIds =
        typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : ((chat.characterIds as string[]) ?? []);
      characterIds = [...characterIds, ...chatCharacterIds];
    } catch {
      /* ignore */
    }
    try {
      chatMeta =
        typeof chat.metadata === "string"
          ? JSON.parse(chat.metadata)
          : ((chat.metadata as Record<string, unknown>) ?? {});
      activeLorebookIds = Array.isArray(chatMeta.activeLorebookIds) ? chatMeta.activeLorebookIds : [];
    } catch {
      /* ignore */
    }
  }

  const lorebookNameById = new Map(
    ((await storage.list()) as unknown as Array<{ id: string; name: string }>).map((book) => [book.id, book.name]),
  );

  const latestGeneratedMessage = (() => {
    for (let index = chatMessages.length - 1; index >= 0; index--) {
      const message = chatMessages[index]!;
      if (message.role === "assistant" || message.role === "narrator") return message;
    }
    return null;
  })();
  if (latestGeneratedMessage) {
    let cachedScan: CachedLorebookScan | null = null;
    try {
      const swipes = await chatsStorage.getSwipes(latestGeneratedMessage.id);
      const activeSwipe = swipes.find((swipe: any) => swipe.index === latestGeneratedMessage.activeSwipeIndex);
      cachedScan = normalizeCachedLorebookScan(parseJsonRecord(activeSwipe?.extra).lorebookScan);
    } catch {
      cachedScan = null;
    }
    cachedScan ??= normalizeCachedLorebookScan(parseJsonRecord(latestGeneratedMessage.extra).lorebookScan);

    if (cachedScan) {
      // Entries stored without text (opt-in LOREBOOK_COMPACT_STORED_SCANS) fall back to the entry's stored text.
      const resolvedContentById = new Map<string, string>();
      for (const entry of cachedScan.activatedEntries)
        if (entry.content !== undefined) resolvedContentById.set(entry.id, entry.content);
      const matchedKeysById = new Map(cachedScan.activatedEntries.map((entry) => [entry.id, entry.matchedKeys]));
      const matchTypeById = new Map(cachedScan.activatedEntries.map((entry) => [entry.id, entry.matchType]));
      const semanticScoreById = new Map(cachedScan.activatedEntries.map((entry) => [entry.id, entry.semanticScore]));
      const activationSourcesById = new Map(
        cachedScan.activatedEntries.map((entry) => [entry.id, entry.activationSources]),
      );
      const providerEntryById = new Map(
        cachedScan.activatedEntries.flatMap((entry) =>
          entry.providerEntry ? [[entry.id, entry.providerEntry] as const] : [],
        ),
      );
      const activeEntries =
        cachedScan.activatedEntries.length > 0
          ? await Promise.all(
              cachedScan.activatedEntries.map(async (entry) => {
                const provider = providerEntryById.get(entry.id);
                if (provider?.content !== undefined) return provider;
                // A compacted provider entry keeps the provider's name and order; the stored row has its text.
                // With no stored row there is no text left, so the entry stays out.
                const stored = await storage.getEntry(entry.id);
                return stored && provider ? { ...stored, name: provider.name, order: provider.order } : stored;
              }),
            ).then((entries) => entries.filter(Boolean))
          : [];

      return {
        entries: activeEntries.map((e) => ({
          id: (e as Record<string, unknown>).id,
          name: (e as Record<string, unknown>).name,
          content:
            resolvedContentById.get(String((e as Record<string, unknown>).id)) ??
            (e as Record<string, unknown>).content,
          keys: (e as Record<string, unknown>).keys,
          lorebookId: (e as Record<string, unknown>).lorebookId,
          order: (e as Record<string, unknown>).order,
          constant: (e as Record<string, unknown>).constant,
          lorebookName: lorebookNameById.get(String((e as Record<string, unknown>).lorebookId)) ?? "Unknown lorebook",
          selective: (e as Record<string, unknown>).selective === true,
          matchedKeys: matchedKeysById.get(String((e as Record<string, unknown>).id)) ?? [],
          matchType: matchTypeById.get(String((e as Record<string, unknown>).id)),
          semanticScore: semanticScoreById.get(String((e as Record<string, unknown>).id)),
          activationSources: activationSourcesById.get(String((e as Record<string, unknown>).id)) ?? [],
        })),
        totalTokens: cachedScan.totalTokensEstimate,
        totalEntries: cachedScan.totalEntries,
        budgetSkippedEntries: cachedScan.budgetSkippedEntries,
        chanceSkippedEntries: cachedScan.chanceSkippedEntries,
      };
    }
  }

  const ownerSpatialProjection = await resolveOwnerSpatialProjection(chatId, {}, chatMeta);
  const lorebookScopeExclusions = resolveLorebookScopeExclusions(chat?.mode, chatMeta, {
    chatId: chat?.id,
    currentLocation: capabilityPromptLocation(ownerSpatialProjection, chat?.mode ?? ""),
  });
  const scanSourceMessages = selectMessagesForLastGenerationScan(chatMessages);
  const scanMessages = scanSourceMessages.map((m) => ({
    role: (m.role === "narrator" ? "system" : m.role) as string,
    content: typeof m.content === "string" ? m.content : "",
  }));
  const lastInput = [...scanMessages].reverse().find((message) => message.role === "user")?.content;
  const gameStateForScan =
    chat?.mode === "game"
      ? await (async () => {
          try {
            const visibleAnchor = resolveVisibleGameStateAnchor(chatMessages);
            const row = await createGameStateStorage(db).getForGeneration(chatId, {
              preferLatestVisible: true,
              visibleAnchor,
            });
            return row
              ? (parseGameStateRow(row as Record<string, unknown>) as unknown as Record<string, unknown>)
              : null;
          } catch {
            return null;
          }
        })()
      : null;

  const lorebookMacroResolvers = await (async () => {
    try {
      let personaName = "User";
      let personaDescription = "";
      let personaFields: {
        example?: string;
        phoneticName?: string;
        personality?: string;
        scenario?: string;
        backstory?: string;
        appearance?: string;
        publicFace?: string;
        outfit?: string;
        currentWardrobe?: string;
        wardrobeTriggers?: string;
      } = {};
      if (identityForScan) {
        personaName = identityForScan.name || personaName;
        personaDescription = cardPromptText(identityForScan.description);
        personaFields = personaPromptFields(identityForScan);
      }
      const macroContext = await buildPromptMacroContext({
        db: db,
        characterIds,
        personaName,
        personaDescription,
        personaFields,
        variables: {},
        lastInput,
        chatId,
        lastGenerationType: "lorebook_scan",
        idleDuration: resolvePromptIdleDuration(scanSourceMessages),
      });
      // Decision-activated entries (#6570) read the answers the scanned turn already
      // has; this preview never asks the Decision model.
      const decisionModelId =
        (await createAppSettingsStorage(db).get(DECISION_SETTINGS_KEYS.localDefault)) ??
        (await createConnectionsStorage(db).getDefaultForDecision())?.id ??
        null;
      return {
        resolveContent: (value: string, lorebookEntryCounts?: Readonly<Record<string, number>>) => {
          setLorebookEntryCounts(macroContext, lorebookEntryCounts);
          return resolveMacrosWithVariableSnapshot(value, macroContext);
        },
        resolveDecisions: createLorebookDecisionResolver({
          macroContext,
          limit: Number.POSITIVE_INFINITY,
          answer: async (plan) =>
            cachedPromptDecisionAnswers(
              plan,
              promptDecisionCacheKey(chatId, latestTurnDecisionId(scanSourceMessages), decisionModelId),
            ),
        }),
      };
    } catch {
      return undefined;
    }
  })();

  const entryStateOverrides =
    (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) &&
    typeof (chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) === "object"
      ? ((chatMeta.entryStateOverrides ?? chatMeta.lorebookEntryStateOverrides) as Record<
          string,
          { ephemeral?: number | null; enabled?: boolean }
        >)
      : undefined;
  const entryTimingStates =
    (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) &&
    typeof (chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) === "object"
      ? ((chatMeta.entryTimingStates ?? chatMeta.lorebookEntryTimingStates) as Record<string, LorebookEntryTimingState>)
      : undefined;
  const scanGenerationTriggers = resolveScanGenerationTriggers(chat?.mode);
  const previewRandom = createSeededRandom(
    [
      chatId,
      personaId ?? "",
      characterIds.join(","),
      activeLorebookIds.join(","),
      scanGenerationTriggers.join(","),
      stringifyForSeed(entryStateOverrides),
      stringifyForSeed(entryTimingStates),
      scanMessages.map((message) => `${message.role}\u001e${message.content}`).join("\u001f"),
    ].join("\u001d"),
  );
  const lorebookScopeFilters = {
    chatId,
    characterIds,
    personaId,
    activeLorebookIds,
    excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
    excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
  };
  let chatEmbedding: number[] | null = null;
  let semanticEmbeddingsByLorebookId: Map<string, number[] | number[][] | null> | undefined;
  let semanticSimilarityBaseline = 0;
  let semanticEmbeddingSpaceId: string | null = null;
  try {
    const activeEntries = (await storage.listActiveEntries(lorebookScopeFilters)) as unknown as LorebookEntry[];
    if (activeEntries.some((entry) => Array.isArray(entry.embedding) && entry.embedding.length > 0)) {
      const allLorebooks = (await storage.list()) as unknown as Lorebook[];
      const relevantLorebooks = filterRelevantLorebooks(allLorebooks, lorebookScopeFilters) as Lorebook[];
      const embeddingSource = await resolveMemoryRecallEmbeddingSource(db, {
        chatMetadata: chatMeta,
        connectionId: typeof chat?.connectionId === "string" ? chat.connectionId : null,
      });
      const semanticEmbeddings = await buildLorebookSemanticEmbeddingsById({
        lorebooks: relevantLorebooks,
        entries: activeEntries,
        scanMessages,
        embeddingSource,
      });
      chatEmbedding = semanticEmbeddings.defaultEmbedding;
      semanticEmbeddingsByLorebookId = semanticEmbeddings.embeddingsByLorebookId;
      semanticSimilarityBaseline = semanticEmbeddings.similarityBaseline;
      semanticEmbeddingSpaceId = semanticEmbeddings.embeddingSpaceId;
    }
  } catch (err) {
    logger.debug(err, "[lorebooks] Semantic scan preview failed; falling back to keyword-only preview");
  }

  const result = await processLorebooks(db, scanMessages, gameStateForScan, {
    chatId,
    characterIds,
    personaId,
    activeLorebookIds,
    excludedLorebookIds: lorebookScopeExclusions.excludedLorebookIds,
    excludedSourceAgentIds: lorebookScopeExclusions.excludedSourceAgentIds,
    capabilityProvider: lorebookScopeExclusions.capabilityProvider,
    chatEmbedding,
    semanticEmbeddingsByLorebookId,
    semanticEmbeddingSpaceId,
    semanticSimilarityBaseline,
    forcedEntryIds: chat?.mode === "conversation" ? [] : (ownerSpatialProjection?.lorebookEntryIds ?? []),
    tokenBudget: typeof chatMeta.lorebookTokenBudget === "number" ? chatMeta.lorebookTokenBudget : undefined,
    entryStateOverrides,
    entryTimingStates,
    previewOnly: true,
    generationTriggers: scanGenerationTriggers,
    resolveContent: lorebookMacroResolvers?.resolveContent,
    resolveDecisions: lorebookMacroResolvers?.resolveDecisions,
    random: previewRandom,
  });

  const resolvedContentById = new Map(result.activatedEntries.map((entry) => [entry.id, entry.content]));
  const matchedKeysById = new Map(result.activatedEntries.map((entry) => [entry.id, entry.matchedKeys]));
  const matchTypeById = new Map(result.activatedEntries.map((entry) => [entry.id, entry.matchType]));
  const semanticScoreById = new Map(result.activatedEntries.map((entry) => [entry.id, entry.semanticScore]));

  // Fetch full entry data for the activated IDs
  const activationSourcesById = new Map(result.activatedEntries.map((entry) => [entry.id, entry.activationSources]));
  const providerEntryById = new Map(
    result.activatedEntries.flatMap((entry) => (entry.providerEntry ? [[entry.id, entry.providerEntry]] : [])),
  );
  const activeEntries =
    result.activatedEntryIds.length > 0
      ? await Promise.all(
          result.activatedEntryIds.map(async (id) => providerEntryById.get(id) ?? (await storage.getEntry(id))),
        ).then((entries) => entries.filter(Boolean))
      : [];

  return {
    entries: activeEntries.map((e) => ({
      id: (e as Record<string, unknown>).id,
      name: (e as Record<string, unknown>).name,
      content:
        resolvedContentById.get(String((e as Record<string, unknown>).id)) ?? (e as Record<string, unknown>).content,
      keys: (e as Record<string, unknown>).keys,
      lorebookId: (e as Record<string, unknown>).lorebookId,
      order: (e as Record<string, unknown>).order,
      constant: (e as Record<string, unknown>).constant,
      selective: (e as Record<string, unknown>).selective === true,
      matchedKeys: matchedKeysById.get(String((e as Record<string, unknown>).id)) ?? [],
      lorebookName: lorebookNameById.get(String((e as Record<string, unknown>).lorebookId)) ?? "Unknown lorebook",
      matchType: matchTypeById.get(String((e as Record<string, unknown>).id)),
      semanticScore: semanticScoreById.get(String((e as Record<string, unknown>).id)),
      activationSources: activationSourcesById.get(String((e as Record<string, unknown>).id)) ?? [],
    })),
    totalTokens: result.totalTokensEstimate,
    totalEntries: result.totalEntries,
    budgetSkippedEntries: result.budgetSkippedEntries,
  };
}

export type LorebookTestOutcome =
  { ok: true; result: LorebookTestScanResult } | { ok: false; status: 404; error: string };

/** Which entries of one lorebook would fire on some text or on a chat, and why. */
export async function testLorebook(
  db: DB,
  lorebookId: string,
  chatId: string | null,
  text: string,
): Promise<LorebookTestOutcome> {
  const storage = createLorebooksStorage(db);
  const lorebook = (await storage.getById(lorebookId)) as unknown as Lorebook | null;
  if (!lorebook) return { ok: false, status: 404, error: "Lorebook not found" };

  let messages: Array<{ role: string; content: string }> = [];
  let activeCharacterIds: string[] = [];
  let activeCharacterTags: string[] = [];
  let generationTriggers = ["chat"];
  if (chatId) {
    const chatsStorage = createChatsStorage(db);
    const chat = await chatsStorage.getById(chatId);
    if (!chat) return { ok: false, status: 404, error: "Chat not found" };
    messages = (await chatsStorage.listMessages(chatId)).map((message) => ({
      role: message.role === "narrator" ? "system" : String(message.role),
      content: typeof message.content === "string" ? message.content : "",
    }));
    activeCharacterIds = asStringArray(chat.characterIds);
    const characterRows = await createCharactersStorage(db).getByIds(activeCharacterIds);
    activeCharacterTags = characterRows.flatMap((row) => {
      const data = parseJsonRecord(row.data);
      return Array.isArray(data.tags) ? data.tags.filter((tag): tag is string => typeof tag === "string") : [];
    });
    generationTriggers = resolveScanGenerationTriggers(chat.mode).filter((trigger) => trigger !== "test_scan");
  } else if (text.trim()) {
    messages = [{ role: "user", content: text }];
  }

  const [storedEntries, folders] = await Promise.all([
    storage.listEntries(lorebook.id),
    storage.listFolders(lorebook.id),
  ]);
  // #9999: against a chat, agent lore reads as that chat's swipes read it, as in generation.
  const entries = chatId ? await storage.withActiveSwipes(storedEntries) : storedEntries;
  const result = runLorebookTestScan({
    lorebook,
    entries: entries as unknown as LorebookEntry[],
    folders: folders as unknown as LorebookFolder[],
    messages,
    activeCharacterIds,
    activeCharacterTags,
    generationTriggers,
  });
  return { ok: true, result };
}
