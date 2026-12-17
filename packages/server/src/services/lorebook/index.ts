// Lorebook Service: Orchestrator
// Ties together storage, scanning, and injection.
import type { DB } from "../../db/connection.js";
import {
  LIMITS,
  createLorebookEntrySchema,
  estimateTextTokens,
  expandLorebookIncludes,
  usesLorebookIncludes,
} from "@marinara-engine/shared";
import {
  collectCapabilityLorebookContributions,
  hasCapabilityLorebookProviders,
  type CapabilityLorebookContext,
} from "../capability-packages/capability-lorebook-claims.service.js";
import { logger } from "../../lib/logger.js";
import { isFeatureEnabled } from "../features/feature-settings.js";
import type {
  CharacterData,
  LorebookActivationSource,
  Lorebook,
  LorebookEntry,
  LorebookEntryTimingState,
  LorebookIncludeSource,
  LorebookMatchingSource,
} from "@marinara-engine/shared";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import type { SwipeOverride } from "../storage/lorebook-provenance.js";
import { resolveLorebookScopeExclusions } from "./game-lorebook-scope.js";
import { INLINE_PROVIDER_ENTRY_ID_PREFIX } from "./lorebook-scan-compaction.js";
import {
  recursiveScan,
  scanForActivatedEntries,
  lorebookEntryPassesContextFilters,
  passesForcedEntryActivationGates,
  type ScanMessage,
  type ScanOptions,
  type GameStateForScanning,
  type ActivatedEntry,
  type EntryTimingState,
  updateTimingStatesForScan,
} from "./keyword-scanner.js";
import type { LorebookImageEntry } from "../generation/lorebook-image-prompt.js";
import {
  applyTokenBudget,
  estimateLorebookEntryTokens,
  fitLorebookEntryToBudget,
  processActivatedEntries,
} from "./prompt-injector.js";
import { parseJsonOrNull } from "../../utils/large-json.js";
import { chatPlayerCardId, lorebookLinkedToCards, readPersonaFields } from "@marinara-engine/shared";

/** A persona card row read as its fields (null when missing). */
const personaFieldsOrNull = <T extends Parameters<typeof readPersonaFields>[0]>(row: T | null) =>
  row ? readPersonaFields(row) : null;

export interface LorebookScanResult {
  wrapFormat?: "xml" | "markdown" | "none";
  worldInfoBefore: string;
  worldInfoAfter: string;
  depthEntries: Array<{ content: string; role: "system" | "user" | "assistant"; depth: number; order: number }>;
  outlets: Record<string, string>;
  imageEntries?: LorebookImageEntry[];
  totalEntries: number;
  totalTokensEstimate: number;
  /** `totalTokensEstimate` without package-provided entries, which don't count against the token budget. */
  nativeTokensEstimate: number;
  activatedEntryIds: string[];
  activatedEntries: Array<{
    id: string;
    name?: string;
    content: string;
    matchedKeys: string[];
    activationSources: LorebookActivationSource[];
    matchType: LorebookMatchType;
    semanticScore?: number;
    source?: string;
    score?: number;
    groupTag?: string | null;
    /** Resolved provider placement, retained when a conversation scan is narrowed to one responder. */
    providerEntry?: LorebookEntry;
    /** A character or character-tag filter can leave this entry out of some characters' turns. */
    characterFiltered?: true;
    /** The content with its card ID macros as written, when the resolver keeps them (see ActivatedEntry). */
    referenceContent?: string;
  }>;
  budgetSkippedEntries: LorebookBudgetSkippedEntry[];
  /** Entries that matched but lost their probability roll this turn ("skipped by its chance roll"). */
  chanceSkippedEntries?: LorebookChanceSkippedEntry[];
  /**
   * The claimed books a lorebook provider answered for in this scan: placed by it, or handed back to the native scan
   * because it failed or left them unhandled. A claimed-lorebook fallback never scans these again.
   */
  providerCoveredLorebookIds?: string[];
  /** Updated per-chat entry state overrides (ephemeral countdown). Caller should persist to chat metadata. */
  updatedEntryStateOverrides?: Record<string, { ephemeral?: number | null; enabled?: boolean }>;
  /** Updated per-chat timing states for sticky/cooldown/delay. Caller should persist to chat metadata. */
  updatedEntryTimingStates?: Record<string, LorebookEntryTimingState>;
}

function hasCharacterFilter(entry: LorebookEntry): boolean {
  return (
    ((entry.characterFilterMode ?? "any") !== "any" && (entry.characterFilterIds?.length ?? 0) > 0) ||
    ((entry.characterTagFilterMode ?? "any") !== "any" && (entry.characterTagFilters?.length ?? 0) > 0)
  );
}

export function scopeLorebookScanResultToCharacterContext(
  result: LorebookScanResult,
  entries: LorebookEntry[],
  options: {
    characterId: string;
    characterTags?: string[];
    generationTriggers?: string[];
  },
): LorebookScanResult {
  const entriesById = new Map(entries.map((entry) => [entry.id, entry]));
  const activatedById = new Map(result.activatedEntries.map((entry) => [entry.id, entry]));
  const scopedActivatedEntries: ActivatedEntry[] = [];

  for (const entryId of result.activatedEntryIds) {
    const activation = activatedById.get(entryId);
    const storedEntry = activation?.providerEntry ?? entriesById.get(entryId);
    if (!storedEntry || !activation) continue;
    if (
      !lorebookEntryPassesContextFilters(storedEntry, {
        activeCharacterIds: [options.characterId],
        activeCharacterTags: options.characterTags ?? [],
        generationTriggers: options.generationTriggers ?? ["chat"],
      })
    ) {
      continue;
    }

    scopedActivatedEntries.push({
      entry: { ...storedEntry, content: activation.content },
      rawContent: storedEntry.content,
      matchedKeys: activation.matchedKeys,
      activationSources: activation.activationSources,
      injectionOrder: storedEntry.order,
      sticky: activation.matchType === "sticky",
      groupTag: activation.groupTag,
      source: activation.source,
      score: activation.score,
    });
  }

  const processed = processActivatedEntries(scopedActivatedEntries, 0, result.wrapFormat);
  const scopedIds = new Set(scopedActivatedEntries.map((entry) => entry.entry.id));
  // The native part of the scoped total, so a fallback seeded from this copy still leaves provider lore out of the budget.
  const nativeTokensEstimate = processActivatedEntries(
    scopedActivatedEntries.filter((entry) => !activatedById.get(entry.entry.id)?.providerEntry),
    0,
    result.wrapFormat,
  ).totalTokensEstimate;
  const scopedSkippedEntries = result.budgetSkippedEntries.filter((entry) => {
    const storedEntry = entriesById.get(entry.id);
    return (
      !!storedEntry &&
      lorebookEntryPassesContextFilters(storedEntry, {
        activeCharacterIds: [options.characterId],
        activeCharacterTags: options.characterTags ?? [],
        generationTriggers: options.generationTriggers ?? ["chat"],
      })
    );
  });

  return {
    ...result,
    ...processed,
    nativeTokensEstimate,
    ...(result.imageEntries ? { imageEntries: result.imageEntries.filter((entry) => scopedIds.has(entry.id)) } : {}),
    activatedEntryIds: scopedActivatedEntries.map((entry) => entry.entry.id),
    activatedEntries: result.activatedEntries.filter((entry) => scopedIds.has(entry.id)),
    budgetSkippedEntries: scopedSkippedEntries,
  };
}

export async function scopeLorebookScanResultToCharacter(
  db: DB,
  result: LorebookScanResult,
  characterId: string,
  generationTriggers: string[] = ["chat"],
): Promise<LorebookScanResult> {
  const lorebooks = createLorebooksStorage(db);
  const characters = createCharactersStorage(db);
  const entryIds = uniqueStrings([
    ...result.activatedEntryIds,
    ...result.budgetSkippedEntries.map((entry) => entry.id),
  ]);
  const entries = await lorebooks.listEligibleEntriesByIds(entryIds);
  const character = await characters.getById(characterId);
  const data = character ? safeJsonParse<CharacterData | null>((character as { data?: unknown }).data, null) : null;

  return scopeLorebookScanResultToCharacterContext(result, entries, {
    characterId,
    characterTags: data ? readStringArray(data.tags) : [],
    generationTriggers,
  });
}

export type LorebookBudgetSkipReason = "lorebook" | "chat" | "both" | "location";
export type LorebookMatchType = "keyword" | "semantic" | "constant" | "sticky" | "decision";

/** Answers entries' decision statements (#6570); see `resolveDecisions` on `processLorebooks`. */
export interface LorebookDecisionResolver {
  (
    requests: Array<{
      entryId: string;
      statement: string;
      /** Newest chat pictures read with the statement, for a decision model that reads pictures. */
      pictures?: number;
      /** Ask only when a picture or clip is in the newest N messages. */
      mediaWithin?: number;
    }>,
  ): Promise<ReadonlyMap<string, boolean>>;
  /**
   * Asks the `{{#if decision}}` statements in the text of entries about to activate,
   * so they have answers before that text is resolved. Only activating entries are
   * asked about: the rest of a lorebook never reaches the prompt (#6582).
   */
  answerStatements?: (texts: string[]) => Promise<void>;
  /**
   * An entry's text for keyword discovery, with only the branches its decisions have
   * already settled. Nothing is asked or written.
   */
  planText?: (text: string) => string;
}

const DECISION_STATEMENT_RE = /decision(?:_choice)?\s*:/iu;

/** Whether an entry's activation depends on a decision statement (#6570). */
export function hasDecisionActivation(entry: Pick<LorebookEntry, "decisionMode" | "decisionStatement">): boolean {
  return (
    (entry.decisionMode === "require" || entry.decisionMode === "trigger") &&
    (entry.decisionStatement ?? "").trim().length > 0
  );
}

export interface LorebookChanceSkippedEntry {
  id: string;
  name: string;
  lorebookId: string;
  lorebookName: string;
  /** The entry's chance, 0-100. */
  probability: number;
  matchedKeys: string[];
}

export interface LorebookBudgetSkippedEntry {
  id: string;
  name: string;
  lorebookId: string;
  lorebookName: string;
  matchedKeys: string[];
  activationSources: LorebookActivationSource[];
  matchType: LorebookMatchType;
  semanticScore?: number;
  estimatedTokens: number;
  lorebookBudget: number;
  lorebookUsedTokens: number;
  chatBudget: number;
  chatUsedTokens: number;
  blockedBy: LorebookBudgetSkipReason;
}

type LorebookFilters = {
  /** When set, only these lorebooks may take part (still subject to every other gate). */
  onlyLorebookIds?: string[];
  chatId?: string;
  characterIds?: string[];
  personaId?: string | null;
  activeLorebookIds?: string[];
  excludedLorebookIds?: string[];
  excludedSourceAgentIds?: string[];
};

type RelevantLorebook = Pick<
  Lorebook,
  | "id"
  | "name"
  | "enabled"
  | "scanDepth"
  | "tokenBudget"
  | "entryLimit"
  | "recursiveScanning"
  | "maxRecursionDepth"
  | "vectorScoreThreshold"
  | "vectorMaxResults"
  | "isGlobal"
  | "characterId"
  | "characterIds"
  | "personaId"
  | "personaIds"
  | "chatId"
  | "scope"
  | "sourceAgentId"
>;

type LorebookMatchingContext = {
  activeCharacterIds: string[];
  activeCharacterTags: string[];
  additionalMatchingSourceText: Partial<Record<LorebookMatchingSource, string>>;
};

function uniqueStrings(values: Array<string | null | undefined>): string[] {
  return Array.from(
    new Set(
      values
        .map((value) => (typeof value === "string" ? value.trim() : ""))
        .filter((value): value is string => value.length > 0),
    ),
  );
}

function safeJsonParse<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== "string") return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function readStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return uniqueStrings(value.map(String));
  return uniqueStrings(safeJsonParse<string[]>(value, []));
}

function resolveOpeningPinnedScanMessages(messages: ScanMessage[], scanDepth: number): ScanMessage[] {
  if (scanDepth <= 0) return [];

  const indexedMessages = messages
    .map((message) => ({ message, content: message.content.trim() }))
    .filter((item) => item.content.length > 0);
  if (indexedMessages.length <= scanDepth) return [];

  const userMessageCount = indexedMessages.filter((item) => item.message.role === "user").length;
  if (userMessageCount > 1) return [];

  const firstUserIndex = indexedMessages.findIndex((item) => item.message.role === "user");
  const openingEndIndex = firstUserIndex >= 0 ? firstUserIndex : indexedMessages.length;
  if (openingEndIndex <= 0) return [];

  const recentStartIndex = Math.max(0, indexedMessages.length - scanDepth);
  return indexedMessages
    .slice(0, openingEndIndex)
    .filter((_, index) => index < recentStartIndex)
    .map((item) => item.message);
}

function activeLorebookMatchesFilters(book: RelevantLorebook, filters: LorebookFilters): boolean {
  return filters.activeLorebookIds?.includes(book.id) === true;
}

function pushSourceText(
  target: Partial<Record<LorebookMatchingSource, string[]>>,
  source: LorebookMatchingSource,
  value: unknown,
) {
  if (typeof value !== "string") return;
  const trimmed = value.trim();
  if (!trimmed) return;
  target[source] ??= [];
  target[source]!.push(trimmed);
}

async function buildLorebookMatchingContext(
  db: DB,
  characterIds: string[] | undefined,
  personaId: string | null | undefined,
  gameState: GameStateForScanning | null | undefined,
  chatId?: string,
): Promise<LorebookMatchingContext> {
  const characters = createCharactersStorage(db);
  const activeCharacterIds = uniqueStrings([
    ...(characterIds ?? []),
    ...((gameState?.presentCharacters ?? []).map((character) => character.characterId) ?? []),
  ]);
  const sourceParts: Partial<Record<LorebookMatchingSource, string[]>> = {};
  const activeCharacterTags: string[] = [];

  for (const characterId of activeCharacterIds) {
    const row = await characters.getById(characterId, chatId);
    if (!row) continue;
    const data = safeJsonParse<CharacterData | null>((row as { data?: unknown }).data, null);
    if (!data) continue;
    pushSourceText(sourceParts, "character_name", data.name);
    pushSourceText(sourceParts, "character_description", data.description);
    pushSourceText(sourceParts, "character_personality", data.personality);
    pushSourceText(sourceParts, "character_scenario", data.scenario);
    const tags = readStringArray(data.tags);
    activeCharacterTags.push(...tags);
    if (tags.length > 0) pushSourceText(sourceParts, "character_tags", tags.join(", "));
  }

  if (personaId) {
    const persona = await characters.getPersona(personaId, chatId).then(personaFieldsOrNull);
    if (persona) {
      pushSourceText(sourceParts, "persona_description", (persona as { description?: unknown }).description);
      const tags = readStringArray((persona as { tags?: unknown }).tags);
      if (tags.length > 0) pushSourceText(sourceParts, "persona_tags", tags.join(", "));
    }
  }

  const additionalMatchingSourceText: Partial<Record<LorebookMatchingSource, string>> = {};
  for (const [source, parts] of Object.entries(sourceParts) as Array<[LorebookMatchingSource, string[]]>) {
    additionalMatchingSourceText[source] = uniqueStrings(parts).join("\n");
  }

  return {
    activeCharacterIds,
    activeCharacterTags: uniqueStrings(activeCharacterTags),
    additionalMatchingSourceText,
  };
}

export function filterRelevantLorebooks(lorebooks: RelevantLorebook[], filters?: LorebookFilters): RelevantLorebook[] {
  const enabledBooks = lorebooks.filter(
    (book) => book.enabled && isLorebookScopeActiveForChat(book.scope, filters?.chatId),
  );
  if (!filters) return enabledBooks;

  const excludedLorebookIds = new Set(filters.excludedLorebookIds ?? []);
  const onlyLorebookIds = filters.onlyLorebookIds ? new Set(filters.onlyLorebookIds) : null;
  const excludedSourceAgentIds = new Set(filters.excludedSourceAgentIds ?? []);

  return enabledBooks.filter((book) => {
    if (excludedLorebookIds.has(book.id)) return false;
    if (onlyLorebookIds && !onlyLorebookIds.has(book.id)) return false;
    if (book.sourceAgentId && excludedSourceAgentIds.has(book.sourceAgentId)) return false;
    if (book.isGlobal) return true;
    if (activeLorebookMatchesFilters(book, filters)) return true;
    // A book linked to the chat's cast or player, by either link list: a moved card keeps its books (#10015).
    if (lorebookLinkedToCards(book, [...(filters.characterIds ?? []), filters.personaId])) return true;
    if (book.chatId && book.chatId === filters.chatId) return true;
    return false;
  });
}

/**
 * Every lorebook and entry `{{include::...}}` can read (#6912). With a chat, the short
 * form looks for names in the lorebooks that chat uses: its own and the ones added to it,
 * its characters' and persona's, and global ones. Loaded only when some text uses it.
 *
 * With `swipeView`, agent lore an include reaches reads as the active swipes read it (#9999), so an include cannot
 * bring back what a swiped-away reply wrote. `expand` runs the caller's includes once against the stored entries to
 * find what they reach; only reached entries that carry source refs are looked up, so includes that reach no agent
 * lore load no other chat.
 */
export async function loadLorebookIncludes(
  db: DB,
  chatId?: string,
  swipeView?: { expand: (source: LorebookIncludeSource) => unknown; swipeOverride?: SwipeOverride },
): Promise<LorebookIncludeSource> {
  const storage = createLorebooksStorage(db);
  const books = (await storage.list()) as unknown as RelevantLorebook[];
  const entries = (await storage.listEntriesByLorebooks(books.map((book) => book.id))) as unknown as LorebookEntry[];
  const chat = chatId ? await createChatsStorage(db).getById(chatId) : null;
  const metadata = parseJsonOrNull(chat?.metadata);
  const meta = metadata && typeof metadata === "object" ? (metadata as Record<string, unknown>) : {};
  const characterIds = parseJsonOrNull(chat?.characterIds);
  const chatBooks = chat
    ? filterRelevantLorebooks(books, {
        chatId: chat.id,
        characterIds: Array.isArray(characterIds) ? characterIds.map(String) : [],
        personaId: chatPlayerCardId(chat),
        activeLorebookIds: Array.isArray(meta.activeLorebookIds) ? meta.activeLorebookIds.map(String) : [],
        ...resolveLorebookScopeExclusions(chat.mode, meta),
      })
    : [];
  const source = {
    books: books.map(({ id, name }) => ({ id, name })),
    entries: entries.map(({ id, lorebookId, name, content }) => ({ id, lorebookId, name, content })),
    currentBookIds: chatBooks.map((book) => book.id),
  };
  if (!swipeView) return source;

  // Expand with the content each entry reads as, and view the attributed entries an include reaches, until no new one
  // is reached: an entry's earlier version can include one its stored text never names. Entries no include reaches
  // are never looked up, so plain lore costs nothing here.
  const attributed = new Set(entries.filter((entry) => entry.sourceMessageRefs?.length).map((entry) => entry.id));
  const viewed = new Map<string, string | null>();
  let current: LorebookIncludeSource = source;
  for (;;) {
    const reached = new Set<string>();
    swipeView.expand({
      ...current,
      entries: current.entries.map((entry) =>
        attributed.has(entry.id)
          ? {
              ...entry,
              get content() {
                reached.add(entry.id);
                return entry.content;
              },
            }
          : entry,
      ),
    });
    const fresh = [...reached].filter((id) => !viewed.has(id));
    if (fresh.length === 0) return current;
    const contentById = new Map(
      (
        await storage.withActiveSwipes(
          entries.filter((entry) => fresh.includes(entry.id)),
          swipeView.swipeOverride,
        )
      ).map((entry) => [entry.id, entry.content]),
    );
    for (const id of fresh) viewed.set(id, contentById.get(id) ?? null);
    current = {
      ...source,
      entries: source.entries.flatMap((entry) => {
        if (!viewed.has(entry.id)) return [entry];
        const content = viewed.get(entry.id);
        return content === null || content === undefined ? [] : [{ ...entry, content }];
      }),
    };
  }
}

function readLorebookScope(value: unknown): { mode: "all" | "disabled" | "specific"; chatIds: string[] } {
  if (value && typeof value === "object") {
    const raw = value as Record<string, unknown>;
    return {
      mode: raw.mode === "disabled" || raw.mode === "specific" ? raw.mode : "all",
      chatIds: uniqueStrings(Array.isArray(raw.chatIds) ? raw.chatIds.map(String) : []),
    };
  }
  return { mode: "all", chatIds: [] };
}

function isLorebookScopeActiveForChat(value: unknown, chatId?: string | null): boolean {
  const scope = readLorebookScope(value);
  if (scope.mode === "disabled") return false;
  if (scope.mode === "specific") return !!chatId && scope.chatIds.includes(chatId);
  return true;
}

function toTimingStateMap(states?: Record<string, LorebookEntryTimingState>): Map<string, EntryTimingState> {
  if (!states) return new Map();
  const map = new Map<string, EntryTimingState>();
  for (const [entryId, state] of Object.entries(states)) {
    if (!state || typeof state !== "object") continue;
    map.set(entryId, {
      lastActivatedAt: typeof state.lastActivatedAt === "number" ? state.lastActivatedAt : null,
      stickyCount: Math.max(0, Number(state.stickyCount ?? 0)),
      cooldownRemaining: Math.max(0, Number(state.cooldownRemaining ?? 0)),
      delayRemaining: Math.max(0, Number(state.delayRemaining ?? 0)),
    });
  }
  return map;
}

function hasSerializedTimingStates(states?: Record<string, LorebookEntryTimingState>): boolean {
  return states !== undefined && Object.keys(states).length > 0;
}

export function serializeTimingStateMap(
  states: Map<string, EntryTimingState>,
): Record<string, LorebookEntryTimingState> {
  const record: Record<string, LorebookEntryTimingState> = {};
  for (const [entryId, state] of states) {
    record[entryId] = {
      lastActivatedAt: state.lastActivatedAt,
      stickyCount: state.stickyCount,
      cooldownRemaining: state.cooldownRemaining,
      delayRemaining: state.delayRemaining,
    };
  }
  return record;
}

export function enforceMaxActivatedEntries(
  activatedEntries: ActivatedEntry[],
  maxEntries: number = LIMITS.MAX_LOREBOOK_ENTRIES,
): ActivatedEntry[] {
  if (maxEntries <= 0 || activatedEntries.length <= maxEntries) return activatedEntries;
  return [...activatedEntries]
    .sort((a, b) => {
      if (a.entry.constant && !b.entry.constant) return -1;
      if (!a.entry.constant && b.entry.constant) return 1;
      return a.injectionOrder - b.injectionOrder;
    })
    .slice(0, maxEntries)
    .sort((a, b) => a.injectionOrder - b.injectionOrder);
}

export function applyLorebookDefaults(
  entries: LorebookEntry[],
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "scanDepth">>,
): LorebookEntry[] {
  return entries.map((entry) => {
    if (entry.scanDepth !== null && entry.scanDepth !== undefined) return entry;
    const lorebook = lorebooksById.get(entry.lorebookId);
    if (!lorebook) return entry;
    return {
      ...entry,
      scanDepth: lorebook.scanDepth,
    };
  });
}

export function applyPerLorebookTokenBudgets(
  activatedEntries: ActivatedEntry[],
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "tokenBudget">>,
): ActivatedEntry[] {
  if (activatedEntries.length === 0) return [];

  const grouped = new Map<string, ActivatedEntry[]>();
  for (const entry of activatedEntries) {
    const list = grouped.get(entry.entry.lorebookId) ?? [];
    list.push(entry);
    grouped.set(entry.entry.lorebookId, list);
  }

  const budgeted: ActivatedEntry[] = [];
  for (const [lorebookId, group] of grouped) {
    const budget = lorebooksById.get(lorebookId)?.tokenBudget ?? 0;
    budgeted.push(...applyTokenBudget(group, budget));
  }

  return budgeted.sort((a, b) => a.injectionOrder - b.injectionOrder);
}

export interface LorebookContentResolution {
  content: string;
  /** The same resolution with its card ID macros as written, for a prompt that adds the cards it references. */
  referenceContent?: string;
  commit?: () => void;
  rollback?: () => void;
}

export type LorebookFinalContentResolver = (
  value: string,
  lorebookEntryCounts?: Readonly<Record<string, number>>,
) => string | LorebookContentResolution;

export function resolveActivatedLorebookEntryContent(
  activatedEntries: ActivatedEntry[],
  resolveContent?: (value: string) => string,
  options: { useRawContent?: boolean } = {},
): ActivatedEntry[] {
  if (!resolveContent) return activatedEntries;
  return activatedEntries.map((entry) => ({
    ...entry,
    rawContent: entry.rawContent ?? entry.entry.content,
    entry: {
      ...entry.entry,
      content: resolveContent(options.useRawContent ? (entry.rawContent ?? entry.entry.content) : entry.entry.content),
    },
  }));
}

function resolveFinalLorebookContent(
  activatedEntry: ActivatedEntry,
  resolveContent?: LorebookFinalContentResolver,
): LorebookContentResolution {
  const rawContent = activatedEntry.rawContent ?? activatedEntry.entry.content;
  if (!resolveContent) return { content: rawContent };
  const result = resolveContent(rawContent);
  return typeof result === "string" ? { content: result } : result;
}

function lorebookSelectionOrder(a: ActivatedEntry, b: ActivatedEntry): number {
  if (a.entry.constant && !b.entry.constant) return -1;
  if (!a.entry.constant && b.entry.constant) return 1;
  if (a.matchedCurrentContext && !b.matchedCurrentContext) return -1;
  if (!a.matchedCurrentContext && b.matchedCurrentContext) return 1;
  return a.injectionOrder - b.injectionOrder;
}

function lorebookInjectionOrder(a: ActivatedEntry, b: ActivatedEntry): number {
  return a.injectionOrder - b.injectionOrder;
}

type LorebookBudgetSelectionState = {
  selected: ActivatedEntry[];
  selectedIds: Set<string>;
  perLorebookTokens: Map<string, number>;
  perLorebookEntryCounts: Map<string, number>;
  totalTokens: number;
};

type LorebookBudgetSkipCandidate = {
  entry: ActivatedEntry;
  estimatedTokens: number;
  lorebookBudget: number;
  lorebookUsedTokens: number;
  chatBudget: number;
  chatUsedTokens: number;
  blockedBy: LorebookBudgetSkipReason;
};

function createLorebookBudgetSelectionState(): LorebookBudgetSelectionState {
  return {
    selected: [],
    selectedIds: new Set(),
    perLorebookTokens: new Map(),
    perLorebookEntryCounts: new Map(),
    totalTokens: 0,
  };
}

function cloneLorebookBudgetSelectionState(state: LorebookBudgetSelectionState): LorebookBudgetSelectionState {
  return {
    selected: [...state.selected],
    selectedIds: new Set(state.selectedIds),
    perLorebookTokens: new Map(state.perLorebookTokens),
    perLorebookEntryCounts: new Map(state.perLorebookEntryCounts),
    totalTokens: state.totalTokens,
  };
}

type LorebookResolutionPass = {
  entries: ActivatedEntry[];
  resolutions: LorebookContentResolution[];
};

type BudgetedLorebookEntrySelection =
  { selected: true; entry: ActivatedEntry } | { selected: false; skipped?: LorebookBudgetSkipCandidate };

function resolveLorebookResolutionPass(
  candidates: ActivatedEntry[],
  resolveContent?: LorebookFinalContentResolver,
): LorebookResolutionPass {
  const entries: ActivatedEntry[] = [];
  const resolutions: LorebookContentResolution[] = [];

  for (const candidate of [...candidates].sort(lorebookInjectionOrder)) {
    const resolved = resolveFinalLorebookContent(candidate, resolveContent);
    resolutions.push(resolved);
    entries.push({
      ...candidate,
      rawContent: candidate.rawContent ?? candidate.entry.content,
      referenceContent: resolved.referenceContent,
      entry: {
        ...candidate.entry,
        content: resolved.content,
      },
    });
  }

  return { entries, resolutions };
}

function commitLorebookResolutionPass(pass: LorebookResolutionPass): void {
  for (const resolution of pass.resolutions) {
    resolution.commit?.();
  }
}

function rollbackLorebookResolutionPass(pass: LorebookResolutionPass): void {
  for (const resolution of [...pass.resolutions].reverse()) {
    resolution.rollback?.();
  }
}

function sameActivatedEntrySet(a: ActivatedEntry[], b: ActivatedEntry[]): boolean {
  if (a.length !== b.length) return false;
  const bIds = new Set(b.map((entry) => entry.entry.id));
  return a.every((entry) => bIds.has(entry.entry.id));
}

/**
 * The selected entries plus the ones macros turned into nothing. Those add no text, but their
 * macros ({{setvar}}) still apply, so entries that read those variables keep their text (#7325).
 * ponytail: they are not activated, so their sticky/cooldown/ephemeral counters do not tick; return
 * them from the batch to processLorebooks if a {{setvar}}-only entry ever needs a cooldown.
 */
function keptLorebookPassEntries(pass: LorebookResolutionPass, selected: ActivatedEntry[]): ActivatedEntry[] {
  const selectedIds = new Set(selected.map((entry) => entry.entry.id));
  const emptied = pass.entries.filter(
    (entry) => !selectedIds.has(entry.entry.id) && !entry.entry.content.trim() && !entry.entry.images?.length,
  );
  return [...selected, ...emptied];
}

function getBudgetSkipReason(exceedsLorebookBudget: boolean, exceedsGlobalBudget: boolean): LorebookBudgetSkipReason {
  if (exceedsLorebookBudget && exceedsGlobalBudget) return "both";
  if (exceedsLorebookBudget) return "lorebook";
  return "chat";
}

function normalizeLorebookEntryLimit(value: unknown): number {
  // Exact selections supply an unbounded in-memory limit; persisted limits still normalize below.
  if (value === Number.POSITIVE_INFINITY) return value;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return LIMITS.LOREBOOK_ENTRY_LIMIT_DEFAULT;
  return Math.max(LIMITS.LOREBOOK_ENTRY_LIMIT_MIN, Math.min(LIMITS.LOREBOOK_ENTRY_LIMIT_MAX, Math.trunc(parsed)));
}

function normalizeLorebookVectorScoreThreshold(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return LIMITS.LOREBOOK_VECTOR_SCORE_THRESHOLD_DEFAULT;
  return Math.max(0, Math.min(1, parsed));
}

function normalizeLorebookVectorMaxResults(value: unknown): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_DEFAULT;
  return Math.max(
    LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MIN,
    Math.min(LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MAX, Math.trunc(parsed)),
  );
}

function readSemanticScore(matchedKeys: string[]): number | undefined {
  const semanticKey = matchedKeys.find((key) => key.startsWith("[semantic:"));
  if (!semanticKey) return undefined;
  const score = Number(semanticKey.match(/^\[semantic:([0-9.]+)\]$/)?.[1]);
  return Number.isFinite(score) ? score : undefined;
}

function getLorebookMatchType(matchedKeys: string[]): LorebookMatchType {
  if (matchedKeys.some((key) => key.startsWith("[semantic:"))) return "semantic";
  if (matchedKeys.includes("[constant]")) return "constant";
  if (matchedKeys.includes("[sticky]")) return "sticky";
  if (matchedKeys.includes("[decision]")) return "decision";
  return "keyword";
}

const CURRENT_LOCATION_LORE_TOKEN_BUDGET = 2_048;

function mergeActivatedEntries(...groups: ActivatedEntry[][]): ActivatedEntry[] {
  const merged = new Map<string, ActivatedEntry>();
  for (const candidate of groups.flat()) {
    const existing = merged.get(candidate.entry.id);
    if (!existing) {
      merged.set(candidate.entry.id, candidate);
      continue;
    }
    merged.set(candidate.entry.id, {
      ...existing,
      matchedKeys: uniqueStrings([...existing.matchedKeys, ...candidate.matchedKeys]),
      activationSources: uniqueStrings([
        ...existing.activationSources,
        ...candidate.activationSources,
      ]) as LorebookActivationSource[],
      matchedCurrentContext: existing.matchedCurrentContext || candidate.matchedCurrentContext,
      sticky: existing.sticky || candidate.sticky,
    });
  }
  return Array.from(merged.values()).sort(lorebookInjectionOrder);
}

function applyCurrentLocationLoreBudget(
  candidates: ActivatedEntry[],
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "name">>,
  tokenBudget: number = CURRENT_LOCATION_LORE_TOKEN_BUDGET,
): { selected: ActivatedEntry[]; skipped: LorebookBudgetSkippedEntry[] } {
  const selected: ActivatedEntry[] = [];
  const skipped: LorebookBudgetSkippedEntry[] = [];
  let usedTokens = 0;
  for (const candidate of [...candidates].sort(lorebookSelectionOrder)) {
    const fitted = fitLorebookEntryToBudget(
      candidate,
      (tokens) => tokenBudget <= 0 || usedTokens + tokens <= tokenBudget,
    );
    if (!fitted) {
      // An entry with nothing to add was not skipped by the cap (#7325).
      if (!candidate.entry.content.trim() && !candidate.entry.images?.length) continue;
      const estimatedTokens = estimateLorebookEntryTokens(candidate.entry);
      skipped.push({
        id: candidate.entry.id,
        name: candidate.entry.name,
        lorebookId: candidate.entry.lorebookId,
        lorebookName: lorebooksById.get(candidate.entry.lorebookId)?.name ?? "Unknown lorebook",
        matchedKeys: candidate.matchedKeys,
        activationSources: candidate.activationSources,
        matchType: getLorebookMatchType(candidate.matchedKeys),
        estimatedTokens,
        lorebookBudget: 0,
        lorebookUsedTokens: 0,
        chatBudget: tokenBudget,
        chatUsedTokens: usedTokens,
        blockedBy: "location",
      });
      continue;
    }
    selected.push(fitted.candidate);
    usedTokens += fitted.tokens;
  }
  return { selected: selected.sort(lorebookInjectionOrder), skipped };
}

function trySelectBudgetedLorebookEntry(
  candidate: ActivatedEntry,
  state: LorebookBudgetSelectionState,
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "name" | "tokenBudget" | "entryLimit">>,
  tokenBudget: number,
  maxEntries: number,
  includeImages = false,
): BudgetedLorebookEntrySelection {
  if (state.selectedIds.has(candidate.entry.id)) return { selected: false };
  if (maxEntries > 0 && state.selected.length >= maxEntries) return { selected: false };

  const lorebookId = candidate.entry.lorebookId;
  const lorebook = lorebooksById.get(lorebookId);
  const lorebookEntryLimit = normalizeLorebookEntryLimit(lorebook?.entryLimit);
  const lorebookEntryCount = state.perLorebookEntryCounts.get(lorebookId) ?? 0;
  if (lorebookEntryCount >= lorebookEntryLimit) return { selected: false };

  const lorebookBudget = lorebook?.tokenBudget ?? 0;
  const lorebookTokens = state.perLorebookTokens.get(lorebookId) ?? 0;
  const exceedsLorebookBudget = (tokens: number) => lorebookBudget > 0 && lorebookTokens + tokens > lorebookBudget;
  const exceedsGlobalBudget = (tokens: number) => tokenBudget > 0 && state.totalTokens + tokens > tokenBudget;
  const fitted = fitLorebookEntryToBudget(
    candidate,
    (tokens) => !exceedsLorebookBudget(tokens) && !exceedsGlobalBudget(tokens),
    includeImages,
  );

  if (!fitted) {
    // Blank text, or text that macros resolved to nothing, has nothing to add, so no budget
    // skipped it (#7325). An entry with only images is judged by the images pass.
    const hasText = candidate.entry.content.trim().length > 0;
    if (!hasText && (!includeImages || !candidate.entry.images?.length)) return { selected: false };
    const entryTokens = hasText
      ? estimateTextTokens(candidate.entry.content)
      : estimateLorebookEntryTokens(candidate.entry);
    return {
      selected: false,
      skipped: {
        entry: candidate,
        estimatedTokens: entryTokens,
        lorebookBudget,
        lorebookUsedTokens: lorebookTokens,
        chatBudget: tokenBudget,
        chatUsedTokens: state.totalTokens,
        blockedBy: getBudgetSkipReason(exceedsLorebookBudget(entryTokens), exceedsGlobalBudget(entryTokens)),
      },
    };
  }

  const entryTokens = fitted.tokens;
  const selectedEntry = includeImages ? fitted.candidate : candidate;
  state.selected.push(selectedEntry);
  state.selectedIds.add(candidate.entry.id);
  state.perLorebookTokens.set(lorebookId, lorebookTokens + entryTokens);
  state.perLorebookEntryCounts.set(lorebookId, lorebookEntryCount + 1);
  state.totalTokens += entryTokens;

  return { selected: true, entry: selectedEntry };
}

function addImagesToBudgetedEntries(
  selected: ActivatedEntry[],
  state: LorebookBudgetSelectionState,
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "tokenBudget">>,
  tokenBudget: number,
): ActivatedEntry[] {
  return selected.map((candidate) => {
    const current = state.selected.find((entry) => entry.entry.id === candidate.entry.id) ?? candidate;
    const oldTokens = candidate.entry.content.trim()
      ? estimateTextTokens(candidate.entry.content)
      : estimateLorebookEntryTokens(candidate.entry);
    const lorebookId = candidate.entry.lorebookId;
    const lorebook = lorebooksById.get(lorebookId);
    const lorebookTokens = state.perLorebookTokens.get(lorebookId) ?? 0;
    const fitted = fitLorebookEntryToBudget(
      candidate,
      (tokens) => {
        const nextLorebookTokens = lorebookTokens - oldTokens + tokens;
        const nextGlobalTokens = state.totalTokens - oldTokens + tokens;
        return (
          ((lorebook?.tokenBudget ?? 0) <= 0 || nextLorebookTokens <= (lorebook?.tokenBudget ?? 0)) &&
          (tokenBudget <= 0 || nextGlobalTokens <= tokenBudget)
        );
      },
      true,
    );
    if (!fitted) return current;
    const delta = fitted.tokens - oldTokens;
    state.perLorebookTokens.set(lorebookId, lorebookTokens + delta);
    state.totalTokens += delta;
    const index = state.selected.findIndex((entry) => entry.entry.id === candidate.entry.id);
    if (index >= 0) state.selected[index] = fitted.candidate;
    return fitted.candidate;
  });
}

function toBudgetSkippedEntries(
  skipped: LorebookBudgetSkipCandidate[],
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "name">>,
): LorebookBudgetSkippedEntry[] {
  const seen = new Set<string>();
  const diagnostics: LorebookBudgetSkippedEntry[] = [];

  for (const skippedEntry of skipped.sort((a, b) => lorebookInjectionOrder(a.entry, b.entry))) {
    const { entry } = skippedEntry.entry;
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const semanticScore = readSemanticScore(skippedEntry.entry.matchedKeys);
    diagnostics.push({
      id: entry.id,
      name: entry.name,
      lorebookId: entry.lorebookId,
      lorebookName: lorebooksById.get(entry.lorebookId)?.name ?? "Unknown lorebook",
      matchedKeys: skippedEntry.entry.matchedKeys,
      activationSources: skippedEntry.entry.activationSources,
      matchType: getLorebookMatchType(skippedEntry.entry.matchedKeys),
      ...(semanticScore !== undefined ? { semanticScore } : {}),
      estimatedTokens: skippedEntry.estimatedTokens,
      lorebookBudget: skippedEntry.lorebookBudget,
      lorebookUsedTokens: skippedEntry.lorebookUsedTokens,
      chatBudget: skippedEntry.chatBudget,
      chatUsedTokens: skippedEntry.chatUsedTokens,
      blockedBy: skippedEntry.blockedBy,
    });
  }

  return diagnostics;
}

function selectBudgetedLorebookEntryBatch(
  candidates: ActivatedEntry[],
  baseState: LorebookBudgetSelectionState,
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "name" | "tokenBudget" | "entryLimit">>,
  tokenBudget: number,
  maxEntries: number,
  resolveContent?: LorebookFinalContentResolver,
  includeOptionalImages = true,
): {
  selectedFromCandidates: ActivatedEntry[];
  state: LorebookBudgetSelectionState;
  budgetSkippedEntries: LorebookBudgetSkippedEntry[];
} {
  let pool = candidates;
  const maxPasses = Math.max(1, candidates.length + 1);
  let resolutionPasses = 0;
  let resolvedEntryCount = 0;
  let lastSkippedBudgetEntries: LorebookBudgetSkipCandidate[] = [];

  for (let passIndex = 0; passIndex < maxPasses; passIndex++) {
    const pass = resolveLorebookResolutionPass(pool, resolveContent);
    resolutionPasses += 1;
    resolvedEntryCount += pass.resolutions.length;
    const nextState = cloneLorebookBudgetSelectionState(baseState);
    const selectedFromCandidates: ActivatedEntry[] = [];
    const skippedFromCandidates: LorebookBudgetSkipCandidate[] = [];

    for (const candidate of [...pass.entries].sort(lorebookSelectionOrder)) {
      if (maxEntries > 0 && nextState.selected.length >= maxEntries) break;
      const selected = trySelectBudgetedLorebookEntry(candidate, nextState, lorebooksById, tokenBudget, maxEntries);
      if (selected.selected) {
        selectedFromCandidates.push(selected.entry);
      } else if (selected.skipped) {
        skippedFromCandidates.push(selected.skipped);
      }
    }

    for (const candidate of [...pass.entries].sort(lorebookSelectionOrder)) {
      if (candidate.entry.content.trim() || nextState.selectedIds.has(candidate.entry.id)) continue;
      if (maxEntries > 0 && nextState.selected.length >= maxEntries) break;
      const selected = trySelectBudgetedLorebookEntry(
        { ...candidate, entry: { ...candidate.entry, content: "" } },
        nextState,
        lorebooksById,
        tokenBudget,
        maxEntries,
        true,
      );
      if (selected.selected) selectedFromCandidates.push(selected.entry);
      else if (selected.skipped) skippedFromCandidates.push(selected.skipped);
    }

    selectedFromCandidates.sort(lorebookInjectionOrder);
    const kept = keptLorebookPassEntries(pass, selectedFromCandidates);

    if (sameActivatedEntrySet(pool, kept)) {
      commitLorebookResolutionPass(pass);
      return {
        selectedFromCandidates: includeOptionalImages
          ? addImagesToBudgetedEntries(selectedFromCandidates, nextState, lorebooksById, tokenBudget)
          : selectedFromCandidates,
        state: nextState,
        budgetSkippedEntries: toBudgetSkippedEntries(lastSkippedBudgetEntries, lorebooksById),
      };
    }

    rollbackLorebookResolutionPass(pass);
    lastSkippedBudgetEntries = skippedFromCandidates;
    pool = kept;
  }

  const pass = resolveLorebookResolutionPass(pool, resolveContent);
  resolutionPasses += 1;
  resolvedEntryCount += pass.resolutions.length;
  const nextState = cloneLorebookBudgetSelectionState(baseState);
  const selectedFromCandidates: ActivatedEntry[] = [];
  const skippedFromCandidates: LorebookBudgetSkipCandidate[] = [];

  for (const candidate of [...pass.entries].sort(lorebookSelectionOrder)) {
    if (maxEntries > 0 && nextState.selected.length >= maxEntries) break;
    const selected = trySelectBudgetedLorebookEntry(candidate, nextState, lorebooksById, tokenBudget, maxEntries);
    if (selected.selected) {
      selectedFromCandidates.push(selected.entry);
    } else if (selected.skipped) {
      skippedFromCandidates.push(selected.skipped);
    }
  }

  for (const candidate of [...pass.entries].sort(lorebookSelectionOrder)) {
    if (candidate.entry.content.trim() || nextState.selectedIds.has(candidate.entry.id)) continue;
    if (maxEntries > 0 && nextState.selected.length >= maxEntries) break;
    const selected = trySelectBudgetedLorebookEntry(
      { ...candidate, entry: { ...candidate.entry, content: "" } },
      nextState,
      lorebooksById,
      tokenBudget,
      maxEntries,
      true,
    );
    if (selected.selected) selectedFromCandidates.push(selected.entry);
    else if (selected.skipped) skippedFromCandidates.push(selected.skipped);
  }

  selectedFromCandidates.sort(lorebookInjectionOrder);
  if (sameActivatedEntrySet(pool, keptLorebookPassEntries(pass, selectedFromCandidates))) {
    commitLorebookResolutionPass(pass);
    return {
      selectedFromCandidates: includeOptionalImages
        ? addImagesToBudgetedEntries(selectedFromCandidates, nextState, lorebooksById, tokenBudget)
        : selectedFromCandidates,
      state: nextState,
      budgetSkippedEntries: toBudgetSkippedEntries(lastSkippedBudgetEntries, lorebooksById),
    };
  }

  rollbackLorebookResolutionPass(pass);
  logger.warn(
    "[lorebook] Budgeted selection failed to converge after %d passes (maxPasses=%d candidates=%d pool=%d resolved=%d); dropping batch",
    resolutionPasses,
    maxPasses,
    candidates.length,
    pool.length,
    resolvedEntryCount,
  );
  return {
    selectedFromCandidates: [],
    state: cloneLorebookBudgetSelectionState(baseState),
    budgetSkippedEntries: toBudgetSkippedEntries(lastSkippedBudgetEntries, lorebooksById),
  };
}

export function resolveAndBudgetActivatedLorebookEntriesWithDiagnostics(
  activatedEntries: ActivatedEntry[],
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "name" | "tokenBudget" | "entryLimit">>,
  tokenBudget: number,
  maxEntries: number,
  resolveContent?: LorebookFinalContentResolver,
): { selected: ActivatedEntry[]; budgetSkippedEntries: LorebookBudgetSkippedEntry[] } {
  if (activatedEntries.length === 0) return { selected: [], budgetSkippedEntries: [] };

  const { state, budgetSkippedEntries } = selectBudgetedLorebookEntryBatch(
    activatedEntries,
    createLorebookBudgetSelectionState(),
    lorebooksById,
    tokenBudget,
    maxEntries,
    resolveContent,
  );

  return {
    selected: state.selected.sort(lorebookInjectionOrder),
    budgetSkippedEntries,
  };
}

export function resolveAndBudgetActivatedLorebookEntries(
  activatedEntries: ActivatedEntry[],
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "name" | "tokenBudget" | "entryLimit">>,
  tokenBudget: number,
  maxEntries: number,
  resolveContent?: LorebookFinalContentResolver,
): ActivatedEntry[] {
  return resolveAndBudgetActivatedLorebookEntriesWithDiagnostics(
    activatedEntries,
    lorebooksById,
    tokenBudget,
    maxEntries,
    resolveContent,
  ).selected;
}

export function resolveBudgetAndRecursivelyActivateLorebookEntriesWithDiagnostics(
  messages: ScanMessage[],
  entries: LorebookEntry[],
  options: ScanOptions,
  maxDepth: number,
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "name" | "tokenBudget" | "entryLimit">>,
  tokenBudget: number,
  maxEntries: number,
  resolveContent?: LorebookFinalContentResolver,
  recursiveLorebookIds?: ReadonlySet<string>,
  initialActivatedEntries: ActivatedEntry[] = [],
): { selected: ActivatedEntry[]; budgetSkippedEntries: LorebookBudgetSkippedEntry[] } {
  let state = createLorebookBudgetSelectionState();
  const processedIds = new Set<string>();
  const selectedGroups = new Set<string>();
  const probabilityDecisions = options.probabilityDecisions ?? new Map<string, boolean>();
  const scanOptions = { ...options, probabilityDecisions };
  const canRecurseEntry = (entry: LorebookEntry) => !recursiveLorebookIds || recursiveLorebookIds.has(entry.lorebookId);
  let frontier = mergeActivatedEntries(
    scanForActivatedEntries(messages, entries, scanOptions),
    initialActivatedEntries,
  );
  const budgetSkippedEntries: LorebookBudgetSkippedEntry[] = [];

  for (let depth = 0; frontier.length > 0; depth++) {
    const candidates = frontier.filter(
      (candidate) =>
        !processedIds.has(candidate.entry.id) &&
        !state.selectedIds.has(candidate.entry.id) &&
        !(candidate.entry.group && selectedGroups.has(candidate.entry.group)),
    );
    for (const candidate of candidates) {
      processedIds.add(candidate.entry.id);
    }

    const selectedBatch = selectBudgetedLorebookEntryBatch(
      candidates,
      state,
      lorebooksById,
      tokenBudget,
      maxEntries,
      resolveContent,
      false,
    );
    state = selectedBatch.state;
    budgetSkippedEntries.push(...selectedBatch.budgetSkippedEntries);
    for (const selected of selectedBatch.selectedFromCandidates) {
      if (selected.entry.group) selectedGroups.add(selected.entry.group);
    }

    const recursiveContentParts = selectedBatch.selectedFromCandidates
      .filter((selected) => canRecurseEntry(selected.entry) && !selected.entry.preventRecursion)
      .map((selected) => selected.entry.content);

    if (depth >= maxDepth) break;
    if (maxEntries > 0 && state.selected.length >= maxEntries) break;

    const recursiveContent = recursiveContentParts.join("\n");
    if (!recursiveContent) break;

    const remaining = entries.filter(
      (entry) =>
        !processedIds.has(entry.id) &&
        !state.selectedIds.has(entry.id) &&
        canRecurseEntry(entry) &&
        !entry.excludeRecursion &&
        !(entry.group && selectedGroups.has(entry.group)),
    );
    if (remaining.length === 0) break;

    frontier = scanForActivatedEntries([{ role: "system", content: recursiveContent }], remaining, {
      ...scanOptions,
      pinnedScanMessages: [],
      recursionPass: true,
    });
  }

  return {
    selected: addImagesToBudgetedEntries(state.selected, state, lorebooksById, tokenBudget).sort(
      lorebookInjectionOrder,
    ),
    budgetSkippedEntries,
  };
}

export function resolveBudgetAndRecursivelyActivateLorebookEntries(
  messages: ScanMessage[],
  entries: LorebookEntry[],
  options: ScanOptions,
  maxDepth: number,
  lorebooksById: ReadonlyMap<string, Pick<Lorebook, "name" | "tokenBudget" | "entryLimit">>,
  tokenBudget: number,
  maxEntries: number,
  resolveContent?: LorebookFinalContentResolver,
  recursiveLorebookIds?: ReadonlySet<string>,
  initialActivatedEntries: ActivatedEntry[] = [],
): ActivatedEntry[] {
  return resolveBudgetAndRecursivelyActivateLorebookEntriesWithDiagnostics(
    messages,
    entries,
    options,
    maxDepth,
    lorebooksById,
    tokenBudget,
    maxEntries,
    resolveContent,
    recursiveLorebookIds,
    initialActivatedEntries,
  ).selected;
}

type LorebookScanArgs = Parameters<typeof scanLorebooks>;
/** Each scan's own arguments, so a fallback can re-run exactly that scan (`rescanLorebooks`). */
const lorebookScanArgs = new WeakMap<LorebookScanResult, LorebookScanArgs>();

/**
 * Main lorebook processing for a generation request.
 * 1. Fetch all active entries from enabled lorebooks
 * 2. Scan chat messages for keyword matches
 * 3. Process into injectable blocks
 */
export async function processLorebooks(...args: LorebookScanArgs): Promise<LorebookScanResult> {
  const result = await scanLorebooks(...args);
  const [db, messages, gameState, options] = args;
  lorebookScanArgs.set(result, [db, [...messages], gameState, options && { ...options }]);
  return result;
}

/**
 * Re-runs the scan that produced `scan`, on `onlyLorebookIds` alone and with `excludedLorebookIds` in place of its
 * exclusions: the same messages, game state, characters, swipe, triggers and entry state, without the caller copying
 * any of them. Read-only (`previewOnly`), and decision statements read as no. It gets what `usedTokens` leaves of
 * the scan's token budget, so the turn's lore never passes the chat's ceiling. Null for a result no scan produced here
 * (a cached one), or when the budget is spent.
 */
export async function rescanLorebooks(
  scan: LorebookScanResult,
  restrict: { onlyLorebookIds: string[]; excludedLorebookIds: string[]; usedTokens: number },
): Promise<LorebookScanResult | null> {
  const args = lorebookScanArgs.get(scan);
  if (!args) return null;
  const [db, messages, gameState, options] = args;
  const { usedTokens, ...only } = restrict;
  const budget = options?.tokenBudget ?? LIMITS.DEFAULT_LOREBOOK_TOKEN_BUDGET;
  // A budget of 0 means no ceiling, so a spent one must stop here rather than be passed on as 0.
  if (budget > 0 && budget - usedTokens <= 0) return null;
  return scanLorebooks(db, messages, gameState, {
    ...options,
    ...only,
    ...(budget > 0 ? { tokenBudget: budget - usedTokens } : {}),
    previewOnly: true,
    resolveDecisions: undefined,
    capabilityProvider: undefined,
  });
}

/**
 * The turn's scan with the entries a claimed-lorebook fallback put back, so what reads its activated entries later
 * (an Individual turn's per-responder scoping, lorebook images) treats them like the scan's own. Still re-runnable.
 */
export function withRestoredLorebookEntries(
  scan: LorebookScanResult | null,
  restored: readonly LorebookScanResult[],
): LorebookScanResult | null {
  if (!scan || restored.length === 0) return scan;
  const imageEntries = [...(scan.imageEntries ?? []), ...restored.flatMap((result) => result.imageEntries ?? [])];
  return keepLorebookRescan(scan, {
    ...scan,
    ...(imageEntries.length > 0 ? { imageEntries } : {}),
    totalEntries: scan.totalEntries + restored.reduce((sum, result) => sum + result.totalEntries, 0),
    totalTokensEstimate:
      scan.totalTokensEstimate + restored.reduce((sum, result) => sum + result.totalTokensEstimate, 0),
    nativeTokensEstimate:
      scan.nativeTokensEstimate + restored.reduce((sum, result) => sum + result.totalTokensEstimate, 0),
    activatedEntryIds: [...scan.activatedEntryIds, ...restored.flatMap((result) => result.activatedEntryIds)],
    activatedEntries: [...scan.activatedEntries, ...restored.flatMap((result) => result.activatedEntries)],
  });
}

/** A copy of a scan result (`{ ...scan, imageEntries }`) that `rescanLorebooks` can still re-run. */
export function keepLorebookRescan(scan: LorebookScanResult, copy: LorebookScanResult): LorebookScanResult {
  const args = lorebookScanArgs.get(scan);
  if (args) lorebookScanArgs.set(copy, args);
  return copy;
}

async function scanLorebooks(
  db: DB,
  messages: ScanMessage[],
  gameState?: GameStateForScanning | null,
  options?: {
    chatId?: string;
    characterIds?: string[];
    personaId?: string | null;
    activeLorebookIds?: string[];
    excludedLorebookIds?: string[];
    excludedSourceAgentIds?: string[];
    wrapFormat?: "xml" | "markdown" | "none";
    capabilityProvider?: CapabilityLorebookContext & { presetOutletNames?: string[] };
    /** Restrict the scan, forced entries included, to these lorebooks. Used to re-scan the books a capability
     *  package claimed when that package failed to deliver its own context this turn. */
    onlyLorebookIds?: string[];
    /** Entries explicitly attached to the exact current hierarchical location. */
    forcedEntryIds?: string[];
    /** Assemble `forcedEntryIds` and NOTHING else: the ordinary scope-based scan is
     *  not run at all, so no global book, no party/persona/chat-bound book and no
     *  constant entry can join the result. For a caller whose ids are a person's own
     *  selection rather than a turn's context — ambient additions there are content
     *  nobody asked for. Exact player selections bypass automatic token/count
     *  budgets; the caller must check the completed prompt against model context.
     *  Omitted keeps the ordinary scan, so every existing caller is unchanged. */
    forcedEntriesOnly?: boolean;
    /** Token ceiling for the forced entries alone. Omitted keeps the 2,048-token
     *  current-location default, which is sized for a location's own lore rather
     *  than for a caller that hands over a deliberate, player-made selection. */
    currentLocationTokenBudget?: number;
    /** Let forced entries skip the probability roll. A caller that resolves ids
     *  from the world (a location's attached lore) still wants the roll; a caller
     *  passing a selection a person made by hand does not. Omitted keeps the roll. */
    ignoreForcedEntryProbability?: boolean;
    tokenBudget?: number;
    enableRecursive?: boolean;
    /** Pre-computed embedding of the chat context for semantic matching. */
    chatEmbedding?: number[] | null;
    /** Per-lorebook pre-computed embeddings for semantic matching. */
    semanticEmbeddingsByLorebookId?: ReadonlyMap<string, number[] | number[][] | null>;
    /** Provider/model/profile identity used to create semantic query vectors. */
    semanticEmbeddingSpaceId?: string | null;
    /** Cosine similarity threshold for semantic matching (0-1, default 0.3). */
    semanticThreshold?: number;
    /** Unrelated-text cosine floor used to calibrate clustered embedding models. */
    semanticSimilarityBaseline?: number;
    /** Per-chat entry state overrides (from chat metadata). When provided, ephemeral
     *  countdown is tracked here instead of modifying the global entry row. */
    entryStateOverrides?: Record<string, { ephemeral?: number | null; enabled?: boolean }>;
    /** Per-chat timing state for sticky/cooldown/delay. */
    entryTimingStates?: Record<string, LorebookEntryTimingState>;
    /** Preview/debug scan: read timing state but do not return mutable timing updates. */
    previewOnly?: boolean;
    /**
     * Match keywords against every message passed, ignoring scan depths: for a past range read as a whole,
     * such as the messages a Chat Summary covers (#10946). Omitted keeps each entry's and lorebook's depth.
     */
    scanAllMessages?: boolean;
    /** Generation trigger labels used by per-entry include/exclude filters. */
    generationTriggers?: string[];
    /** Resolves prompt macros for final included lorebook entries. May apply macro side effects. */
    resolveContent?: LorebookFinalContentResolver;
    /**
     * Answers entries' decision statements (#6570): the entry id to true or false for
     * each statement it could answer. Generation asks the Decision model; a preview
     * passes answers this turn already has and never asks. Omitted, decision entries
     * read as no.
     */
    resolveDecisions?: LorebookDecisionResolver;
    /** Optional random source for probability and weighted group selection. */
    random?: () => number;
    /** #9999: a regenerate's swipe override, so the reply being replaced steers nothing (see SwipeOverride). */
    swipeOverride?: SwipeOverride;
  },
): Promise<LorebookScanResult> {
  const storage = createLorebooksStorage(db);
  const providerOptions = options?.capabilityProvider;
  const effectiveUserExcludedLorebookIds =
    providerOptions?.userExcludedLorebookIds ?? options?.excludedLorebookIds ?? [];
  const provided =
    providerOptions &&
    !options?.forcedEntriesOnly &&
    // With every claim selected for a provider, the collector also hands back the books of one released since.
    (hasCapabilityLorebookProviders() || providerOptions.claimsAreProviders)
      ? await collectCapabilityLorebookContributions({
          ...providerOptions,
          chatId: options?.chatId,
          chatMeta: providerOptions.capabilityContext,
          characterIds: options?.characterIds ?? [],
          personaId: options?.personaId,
          activeLorebookIds: options?.activeLorebookIds ?? [],
          excludedLorebookIds: effectiveUserExcludedLorebookIds,
          scanMessages: messages.map((message) => ({
            ...message,
            role: message.role === "user" || message.role === "assistant" ? message.role : "system",
          })),
          previewOnly: options?.previewOnly,
          generationTriggers: options?.generationTriggers,
        })
      : { contributions: [], failedLorebookIds: [], unhandledLorebookIds: [], coveredLorebookIds: [] };
  const providerCovered = provided.coveredLorebookIds.length
    ? { providerCoveredLorebookIds: provided.coveredLorebookIds }
    : {};
  const failedLorebookIds = new Set([...provided.failedLorebookIds, ...provided.unhandledLorebookIds]);
  const effectiveExcludedLorebookIds = options?.excludedLorebookIds?.filter(
    (id) => !failedLorebookIds.has(id) || effectiveUserExcludedLorebookIds.includes(id),
  );

  // Build filters for scoped lorebook selection.
  // When the caller provides options (even with empty arrays), scope to matching
  // lorebooks only. This prevents the "load everything" fallback when the caller
  // explicitly has no context (e.g., the prompt reviewer).
  const filters = options
    ? {
        chatId: options.chatId,
        characterIds: options.characterIds,
        personaId: options.personaId,
        activeLorebookIds: options.activeLorebookIds,
        excludedLorebookIds: effectiveExcludedLorebookIds,
        excludedSourceAgentIds: options.excludedSourceAgentIds,
        onlyLorebookIds: options.onlyLorebookIds,
      }
    : undefined;

  // An exact selection admits its own entries by id and nothing by scope, so the
  // scope-based book filter is skipped outright rather than narrowed. Narrowing it
  // would not close the hole: filterRelevantLorebooks admits every global book
  // BEFORE it consults activeLorebookIds, so an empty list is not a refusal.
  const forcedEntriesOnly = options?.forcedEntriesOnly === true;
  const allLorebooks = (await storage.list()) as unknown as Lorebook[];
  const providerEntryIds = uniqueStrings(
    provided.contributions.flatMap((entry) => (entry.entryId ? [entry.entryId] : [])),
  );
  // The lookup caps one call at MAX_LOREBOOK_ENTRIES ids, so a package naming more is read in batches, not cut off.
  const eligibleProviderEntries: LorebookEntry[] = [];
  for (let start = 0; start < providerEntryIds.length; start += LIMITS.MAX_LOREBOOK_ENTRIES) {
    eligibleProviderEntries.push(
      ...(await storage.listEligibleEntriesByIds(providerEntryIds.slice(start, start + LIMITS.MAX_LOREBOOK_ENTRIES), {
        excludedLorebookIds: effectiveUserExcludedLorebookIds,
        excludedSourceAgentIds: options?.excludedSourceAgentIds,
      })),
    );
  }
  const providerEntriesById = new Map(eligibleProviderEntries.map((entry) => [entry.id, entry]));
  const providerActivatedById = new Map<string, ActivatedEntry>();
  /** Stored entries a package named without sending text: they read as the active swipe's version below. */
  const providerStoredTextIds = new Set<string>();
  const positions = { before: 0, after: 1, depth: 2, outlet: 7 } as const;
  for (const [index, contribution] of provided.contributions.entries()) {
    const book = allLorebooks.find((book) => book.id === contribution.lorebookId);
    if (
      !book?.enabled ||
      !isLorebookScopeActiveForChat(book.scope, options?.chatId) ||
      effectiveUserExcludedLorebookIds.includes(book.id) ||
      (options?.onlyLorebookIds && !options.onlyLorebookIds.includes(book.id)) ||
      (book.sourceAgentId && options?.excludedSourceAgentIds?.includes(book.sourceAgentId))
    )
      continue;
    const stored = contribution.entryId ? providerEntriesById.get(contribution.entryId) : undefined;
    if (contribution.entryId && (!stored || stored.lorebookId !== contribution.lorebookId)) {
      logger.warn(
        "[capability] Dropping ineligible or mismatched lorebook entry %s from %s",
        contribution.entryId,
        contribution.packageId,
      );
      continue;
    }
    const position = contribution.position ? positions[contribution.position] : (stored?.position ?? 0);
    let synthetic = stored;
    if (!synthetic) {
      const parsed = createLorebookEntrySchema.safeParse({
        lorebookId: book.id,
        name: contribution.name?.trim() || "Package lore",
      });
      if (!parsed.success) {
        logger.warn("[capability] Dropping invalid inline lorebook contribution from %s", contribution.packageId);
        continue;
      }
      synthetic = {
        ...parsed.data,
        id: `${INLINE_PROVIDER_ENTRY_ID_PREFIX}${contribution.packageId}:${contribution.id !== undefined ? `id:${contribution.id}` : `#${index}`}`,
        embedding: null,
        sourceAgentId: null,
        sourceMessageRefs: [],
        createdAt: "",
        updatedAt: "",
        position,
      };
    }
    if (options?.entryStateOverrides?.[synthetic.id]?.enabled === false) continue;
    const ephemeralOverride = stored ? options?.entryStateOverrides?.[stored.id]?.ephemeral : undefined;
    const entry: LorebookEntry = {
      ...synthetic,
      name: contribution.name?.trim() || synthetic.name,
      content: contribution.content ?? synthetic.content,
      position,
      depth: contribution.depth ?? synthetic.depth,
      role: contribution.role ?? synthetic.role,
      outletName: contribution.outletName ?? synthetic.outletName,
      order: contribution.order ?? synthetic.order,
      ephemeral: stored ? (ephemeralOverride !== undefined ? ephemeralOverride : stored.ephemeral) : null,
    };
    if (stored && contribution.content === undefined) providerStoredTextIds.add(entry.id);
    else providerStoredTextIds.delete(entry.id);
    providerActivatedById.set(entry.id, {
      entry,
      groupTag: contribution.groupTag?.trim() || null,
      matchedKeys: [],
      activationSources: [],
      injectionOrder: entry.order,
      source: contribution.source,
      score: contribution.score,
    });
  }
  let providerActivated = [...providerActivatedById.values()];
  const forcedIds = uniqueStrings(options?.forcedEntryIds ?? []);
  const requestedForcedEntryIds = forcedEntriesOnly ? forcedIds : forcedIds.slice(0, LIMITS.MAX_LOREBOOK_ENTRIES);
  let forcedEntries = (await storage.listEligibleEntriesByIds(requestedForcedEntryIds, {
    unlimited: forcedEntriesOnly,
    excludedLorebookIds: effectiveExcludedLorebookIds,
    excludedSourceAgentIds: options?.excludedSourceAgentIds,
  })) as unknown as LorebookEntry[];
  if (options?.onlyLorebookIds) {
    const onlyIds = new Set(options.onlyLorebookIds);
    forcedEntries = forcedEntries.filter((entry) => onlyIds.has(entry.lorebookId));
  }
  const relevantLorebooks = forcedEntriesOnly ? [] : filterRelevantLorebooks(allLorebooks, filters);
  const forcedLorebookIds = new Set(forcedEntries.map((entry) => entry.lorebookId));
  const effectiveLorebooks = Array.from(
    new Map(
      [...relevantLorebooks, ...allLorebooks.filter((book) => forcedLorebookIds.has(book.id))].map((book) => [
        book.id,
        book,
      ]),
    ).values(),
  );
  const relevantLorebooksById = new Map(
    effectiveLorebooks.map((lorebook) => [
      lorebook.id,
      forcedEntriesOnly ? { ...lorebook, tokenBudget: 0, entryLimit: Number.POSITIVE_INFINITY } : lorebook,
    ]),
  );

  // Forced entries bypass ownership scope while retaining active-entry safeguards.
  // Under an exact selection there is no ordinary set to merge with: allEntries is
  // the forced entries alone, which is what keeps unpicked content out of the
  // keyword scan, out of the recursion pool and out of the budgets below.
  const onlyLorebookIdSet = options?.onlyLorebookIds ? new Set(options.onlyLorebookIds) : null;
  const normallyActiveEntries = (
    forcedEntriesOnly ? [] : ((await storage.listActiveEntries(filters)) as unknown as LorebookEntry[])
  ).filter((entry) => !onlyLorebookIdSet || onlyLorebookIdSet.has(entry.lorebookId));
  let allEntries = applyLorebookDefaults(
    Array.from(new Map([...normallyActiveEntries, ...forcedEntries].map((entry) => [entry.id, entry])).values()),
    relevantLorebooksById,
  );
  if (options?.scanAllMessages) allEntries = allEntries.map((entry) => ({ ...entry, scanDepth: 0 }));

  // Lazy staleness for agent-authored entries (deleted-turn lore must not keep steering generations). The storage
  // cascade handles message DELETION; this covers the regenerate path, where a swipe switch changes the active content
  // without deleting any row. An entry an agent wrote from a swipe that is no longer active reads as its earlier version
  // when that still holds, and is left out when nothing does (#9999); swiping back brings it back. A regenerate reads
  // the reply it replaces as gone before its new swipe exists (swipeOverride). Anchors are looked up by message id, not
  // by chat: agent books can be shared, so an entry injected into chat B may come from chat A's turn.
  const storedEntries = allEntries;
  allEntries = await storage.withActiveSwipes(allEntries, options?.swipeOverride);
  // A regenerate that saves no swipe leaves the reply it replaces shown, so an entry hidden only for this request keeps
  // the timing (sticky, cooldown, delay) it had instead of losing it (#9999).
  const viewedIds = new Set(allEntries.map((entry) => entry.id));
  const hiddenEntryTiming = Object.fromEntries(
    options?.swipeOverride && options.entryTimingStates
      ? storedEntries.flatMap((entry) => {
          const state = options.entryTimingStates![entry.id];
          return state && !viewedIds.has(entry.id) ? [[entry.id, state] as const] : [];
        })
      : [],
  );
  // Books a provider covered stay out of allEntries, so the native timing update below would drop their entries'
  // sticky, cooldown and delay state. Carry it forward unchanged; books handed back to the native scan update normally.
  const heldBookIds = provided.coveredLorebookIds.filter((id) => !failedLorebookIds.has(id));
  const heldEntryTiming: Record<string, LorebookEntryTimingState> = {};
  if (heldBookIds.length > 0 && options?.entryTimingStates && !options.previewOnly) {
    for (const entry of await storage.listEntriesByLorebooks(heldBookIds)) {
      const state = options.entryTimingStates[entry.id];
      if (state) heldEntryTiming[entry.id] = state;
    }
  }
  // A package's entries go by the same rule. Text the package sent is kept: it read the entry through
  // runtime.resources, which already shows the active swipe's version. A bare `entryId` reads as that version here.
  // An entry hidden here drops out.
  if (providerActivated.length > 0) {
    const viewedProvider = new Map(
      (
        await storage.withActiveSwipes(
          providerActivated.map(({ entry }) => entry),
          options?.swipeOverride,
        )
      ).map((entry) => [entry.id, entry]),
    );
    providerActivated = providerActivated.flatMap((activated) => {
      const viewed = viewedProvider.get(activated.entry.id);
      if (!viewed) return [];
      return providerStoredTextIds.has(activated.entry.id)
        ? [{ ...activated, entry: { ...activated.entry, content: viewed.content } }]
        : [activated];
    });
  }

  // Apply per-chat entry state overrides — an entry that was disabled by ephemeral
  // countdown in *this* chat should be excluded, and ephemeral values should
  // reflect the per-chat remaining count rather than the global default.
  const overrides = options?.entryStateOverrides;
  if (overrides) {
    allEntries = allEntries
      .filter((e) => {
        const ov = overrides[e.id];
        // If per-chat override explicitly disabled this entry, skip it
        if (ov && ov.enabled === false) return false;
        return true;
      })
      .map((e) => {
        const ov = overrides[e.id];
        if (ov && ov.ephemeral !== undefined) {
          // Use per-chat ephemeral remaining instead of global value
          return { ...e, ephemeral: ov.ephemeral };
        }
        return e;
      });
  }

  // `{{include::...}}` in an entry (#6912): the short form looks in the entry's own
  // lorebook, and an entry never includes itself. Done before the scan, so recursion,
  // budgets and macros all see the included text.
  if (
    [...allEntries, ...providerActivated.map(({ entry }) => entry)].some((entry) => usesLorebookIncludes(entry.content))
  ) {
    try {
      const expandAll = (includes: LorebookIncludeSource) =>
        allEntries.map((entry) => ({
          ...entry,
          content: expandLorebookIncludes(entry.content, includes, {
            currentBookIds: [entry.lorebookId],
            seen: new Set([entry.id]),
          }),
        }));
      // ponytail: reads every lorebook once per scan, and only when an entry uses include. If chats
      // with includes get slow, load this once per request and pass it in through the scan options.
      const includes = await loadLorebookIncludes(db, undefined, {
        // Provider entries' includes count too when finding the attributed entries an include reaches.
        expand: (source) => {
          for (const { entry } of providerActivated) {
            expandLorebookIncludes(entry.content, source, {
              currentBookIds: [entry.lorebookId],
              seen: new Set([entry.id]),
            });
          }
          return expandAll(source);
        },
        swipeOverride: options?.swipeOverride,
      });
      for (const activated of providerActivated) {
        activated.entry.content = expandLorebookIncludes(activated.entry.content, includes, {
          currentBookIds: [activated.entry.lorebookId],
          seen: new Set([activated.entry.id]),
        });
      }
      allEntries = expandAll(includes);
    } catch (err) {
      logger.warn(err, "Failed to load lorebooks for include macros; leaving them as written");
    }
  }

  const activeEntriesById = new Map(allEntries.map((entry) => [entry.id, entry]));
  forcedEntries = forcedEntries.flatMap((entry) => activeEntriesById.get(entry.id) ?? []);

  const previewOnly = options?.previewOnly === true;

  if (allEntries.length === 0 && providerActivated.length === 0) {
    return {
      worldInfoBefore: "",
      worldInfoAfter: "",
      depthEntries: [],
      outlets: {},
      totalEntries: 0,
      totalTokensEstimate: 0,
      nativeTokensEstimate: 0,
      activatedEntryIds: [],
      activatedEntries: [],
      budgetSkippedEntries: [],
      ...providerCovered,
      ...(!previewOnly && hasSerializedTimingStates(options?.entryTimingStates)
        ? { updatedEntryTimingStates: { ...heldEntryTiming, ...hiddenEntryTiming } }
        : {}),
    };
  }

  let resolveContent = options?.resolveContent;
  if (
    resolveContent &&
    [...allEntries, ...providerActivated.map(({ entry }) => entry)].some((entry) =>
      /\{\{\s*lorebooksize::/iu.test(entry.content),
    )
  ) {
    let lorebookEntryCounts: Record<string, number> = {};
    try {
      lorebookEntryCounts = await storage.countAllEntriesByLorebook();
    } catch (err) {
      logger.warn(err, "Failed to load lorebook entry counts while processing lorebooks; using empty counts");
    }
    const originalResolver = resolveContent;
    resolveContent = (value) => originalResolver(value, lorebookEntryCounts);
  }

  const tokenBudget = forcedEntriesOnly ? 0 : (options?.tokenBudget ?? LIMITS.DEFAULT_LOREBOOK_TOKEN_BUDGET);
  const timingStates = toTimingStateMap(options?.entryTimingStates);
  const currentMessageIndex = messages.length;
  const matchingContext = await buildLorebookMatchingContext(
    db,
    options?.characterIds,
    options?.personaId ?? null,
    gameState ?? null,
    options?.chatId,
  );
  if (providerActivated.length > 0) {
    const contextFilterOpts = {
      activeCharacterIds: matchingContext.activeCharacterIds,
      activeCharacterTags: matchingContext.activeCharacterTags,
      generationTriggers: options?.generationTriggers ?? ["chat"],
    };
    providerActivated = providerActivated.filter(({ entry }) =>
      lorebookEntryPassesContextFilters(entry, contextFilterOpts),
    );
  }

  // Scan for activated entries.
  // Bound the default global scan window so a lorebook/entry that leaves
  // scanDepth unset doesn't re-scan the full chat history every turn. An
  // explicit per-entry/per-lorebook scanDepth 0 ("scan all") is still honored
  // in keyword-scanner.ts.
  // Entries that matched but lost their chance roll, from every pass of this scan (the rolls are shared).
  const chanceSkipped = new Map<string, string[]>();
  const defaultScanDepth = options?.scanAllMessages ? 0 : LIMITS.LOREBOOK_DEFAULT_SCAN_DEPTH;
  const scanOpts: ScanOptions = {
    scanDepth: defaultScanDepth,
    gameState: gameState ?? null,
    chatEmbedding: options?.chatEmbedding ?? null,
    semanticThreshold: options?.semanticThreshold,
    semanticSimilarityBaseline: options?.semanticSimilarityBaseline,
    semanticEmbeddingsByLorebookId: options?.semanticEmbeddingsByLorebookId,
    semanticEmbeddingSpaceId: options?.semanticEmbeddingSpaceId,
    semanticThresholdByLorebookId: new Map(
      effectiveLorebooks.map((book) => [book.id, normalizeLorebookVectorScoreThreshold(book.vectorScoreThreshold)]),
    ),
    semanticMaxMatchesByLorebookId: new Map(
      effectiveLorebooks.map((book) => [book.id, normalizeLorebookVectorMaxResults(book.vectorMaxResults)]),
    ),
    activeCharacterIds: matchingContext.activeCharacterIds,
    activeCharacterTags: matchingContext.activeCharacterTags,
    generationTriggers: options?.generationTriggers ?? ["chat"],
    additionalMatchingSourceText: matchingContext.additionalMatchingSourceText,
    pinnedScanMessages: resolveOpeningPinnedScanMessages(messages, defaultScanDepth),
    timingStates,
    currentMessageIndex,
    ...(options?.random ? { random: options.random } : {}),
    chanceSkipped,
    // Opt-in: same chat and same group candidates give the same group winner every turn (prompt-cache stable).
    ...(options?.chatId && isFeatureEnabled("stableLorebookGroupPicks") ? { groupSeed: options.chatId } : {}),
  };

  // Determine recursion settings from relevant enabled lorebooks only.
  const recursiveLorebooks = effectiveLorebooks.filter((b: { recursiveScanning: boolean }) => b.recursiveScanning);
  const recursiveLorebookIds = new Set(recursiveLorebooks.map((b) => b.id));
  // Exact selections are already activated explicitly. Re-scanning them can
  // reintroduce constant entries that the selection budget has just excluded.
  const anyRecursive = !forcedEntriesOnly && (options?.enableRecursive || recursiveLorebookIds.size > 0);
  const maxRecursionDepth =
    recursiveLorebooks.length > 0
      ? recursiveLorebooks.reduce((max: number, b: { maxRecursionDepth?: number }) => {
          return Math.max(max, b.maxRecursionDepth ?? 3);
        }, 1)
      : 3;

  // Decision activation (#6570). The scan is synchronous and the budget pass below
  // commits macro side effects, so neither can wait for a model. A pure pre-scan
  // (recursion included) collects the entries whose activation waits on a statement,
  // and they are asked in one request; a second pass catches entries that only appear
  // once another decision entry is in. The real scan then runs once with the answers,
  // and anything still unanswered reads as no. The probability rolls are shared, so a
  // pre-scan and the real scan roll the same. An explicit selection (forcedEntriesOnly)
  // is a person's choice and is never gated.
  const usesDecisions = !forcedEntriesOnly && allEntries.some(hasDecisionActivation);
  // Statements inside entries' text (#6582) are asked only for entries about to
  // activate, found by the same pure pre-scan, before the real scan resolves them.
  const resolver = options?.resolveDecisions;
  const contentDecisions =
    !!resolver?.answerStatements && allEntries.some((entry) => DECISION_STATEMENT_RE.test(entry.content));
  const decisionAnswers = new Map<string, boolean>();
  if (usesDecisions) scanOpts.decisionAnswers = decisionAnswers;
  // One set of probability rolls for the pre-scan and the real scan, so an entry the
  // real scan activates is one the pre-scan found and asked about.
  if (usesDecisions || contentDecisions) scanOpts.probabilityDecisions ??= new Map();
  const requiresDecisionAnswer = (entry: LorebookEntry) =>
    entry.decisionMode === "require" && hasDecisionActivation(entry);

  // The one place `ignoreProbability` is ever set. It rides a copy of the scan
  // options so it cannot reach `scanForActivatedEntries` below, and it is off
  // unless the caller asked — every existing caller keeps its rolls.
  const forcedEntryScanOpts: ScanOptions = {
    ...scanOpts,
    ...(options?.ignoreForcedEntryProbability ? { ignoreProbability: true } : {}),
  };

  if ((usesDecisions && resolver) || contentDecisions) {
    const entriesById = new Map(allEntries.map((entry) => [entry.id, entry]));
    // Recursion reads each activated entry's macro-resolved text, so discovery does
    // too. With a planning resolver, only branches already settled are followed, so an
    // entry reached through an undecided branch waits for a later round and is never
    // asked about for a branch that turns out not to be taken. Otherwise a resolution
    // is rolled back at once, so nothing is committed here; a preview's plain resolver
    // commits nothing either.
    const discoveryText = (content: string) => {
      if (!content.includes("{{")) return content;
      if (resolver?.planText) return resolver.planText(content);
      if (!resolveContent) return content;
      const resolved = resolveContent(content);
      if (typeof resolved === "string") return resolved;
      resolved.rollback?.();
      return resolved.content;
    };
    // An entry a location attaches skips the keyword scan, but Require still applies.
    const locationRequireIds = usesDecisions
      ? forcedEntries
          .filter(
            (entry) => requiresDecisionAnswer(entry) && passesForcedEntryActivationGates(entry, forcedEntryScanOpts),
          )
          .map((entry) => entry.id)
      : [];
    const askedForText = new Set<string>();
    // Each round asks what the answers so far have brought in: Require and Trigger
    // statements newly waiting, and the statements in the text of entries newly about to
    // activate. A round with nothing new ends it, so a turn without recursion through a
    // decision asks once; three rounds follow a chain two decisions deep.
    // Only text holding a decision can read differently once more answers are in; the
    // rest is resolved once, so a random macro in it keeps its roll across rounds.
    const fixedDiscoveryEntries = new Map(
      allEntries
        .filter((entry) => !DECISION_STATEMENT_RE.test(entry.content))
        .map((entry) => [entry.id, { ...entry, content: discoveryText(entry.content) }]),
    );
    for (let round = 0; round < 3; round++) {
      const discoveryEntries = allEntries.map(
        (entry) => fixedDiscoveryEntries.get(entry.id) ?? { ...entry, content: discoveryText(entry.content) },
      );
      const pendingDecisions =
        usesDecisions && resolver !== undefined ? new Set<string>(round === 0 ? locationRequireIds : []) : undefined;
      const preScanOpts: ScanOptions = pendingDecisions ? { ...scanOpts, pendingDecisions } : { ...scanOpts };
      // Recursion scoped exactly as the real scan scopes it, so discovery never asks
      // about an entry recursion cannot reach there.
      const activated = forcedEntriesOnly
        ? []
        : anyRecursive
          ? recursiveScan(
              messages,
              discoveryEntries,
              preScanOpts,
              maxRecursionDepth,
              options?.enableRecursive ? undefined : (entry) => recursiveLorebookIds.has(entry.lorebookId),
            )
          : scanForActivatedEntries(messages, discoveryEntries, preScanOpts);
      let asked = false;
      const toAsk = pendingDecisions ? [...pendingDecisions].filter((id) => !decisionAnswers.has(id)) : [];
      if (toAsk.length > 0) {
        asked = true;
        const answers = await resolver!(
          toAsk.map((entryId) => {
            const entry = entriesById.get(entryId);
            return {
              entryId,
              statement: entry?.decisionStatement ?? "",
              ...(entry?.decisionPictures ? { pictures: entry.decisionPictures } : {}),
              ...(entry?.decisionMediaWithin ? { mediaWithin: entry.decisionMediaWithin } : {}),
            };
          }),
        );
        for (const entryId of toAsk) decisionAnswers.set(entryId, answers.get(entryId) === true);
      }
      if (contentDecisions) {
        const activatingIds = new Set(activated.map((entry) => entry.entry.id));
        for (const entry of forcedEntries)
          if (
            passesForcedEntryActivationGates(entry, forcedEntryScanOpts) &&
            (!usesDecisions || !requiresDecisionAnswer(entry) || decisionAnswers.get(entry.id) === true)
          )
            activatingIds.add(entry.id);
        const newlyActivating = allEntries.filter(
          (entry) =>
            activatingIds.has(entry.id) && !askedForText.has(entry.id) && DECISION_STATEMENT_RE.test(entry.content),
        );
        if (newlyActivating.length > 0) {
          asked = true;
          for (const entry of newlyActivating) askedForText.add(entry.id);
          await resolver!.answerStatements!(newlyActivating.map((entry) => entry.content));
        }
      }
      if (!asked) break;
    }
  }

  const forcedActivatedEntries: ActivatedEntry[] = forcedEntries
    .filter((entry) => passesForcedEntryActivationGates(entry, forcedEntryScanOpts))
    .filter((entry) => !usesDecisions || !requiresDecisionAnswer(entry) || decisionAnswers.get(entry.id) === true)
    .map((entry) => ({
      entry,
      matchedKeys: ["[current_location]"],
      activationSources: ["current_location"],
      injectionOrder: entry.order,
    }));
  // Undefined keeps the parameter's own CURRENT_LOCATION_LORE_TOKEN_BUDGET default.
  const locationBudgetResult = applyCurrentLocationLoreBudget(
    forcedActivatedEntries,
    relevantLorebooksById,
    forcedEntriesOnly ? 0 : options?.currentLocationTokenBudget,
  );
  // Declined constants must not bypass the location reserve automatically.
  // Nonconstant entries may still earn an independent ordinary activation.
  const locationBudgetSkippedIds = new Set(locationBudgetResult.skipped.map((entry) => entry.id));
  const scannableEntries = allEntries.filter((entry) => !entry.constant || !locationBudgetSkippedIds.has(entry.id));
  const ordinaryActivatedEntries = forcedEntriesOnly
    ? []
    : scanForActivatedEntries(messages, scannableEntries, scanOpts);
  const initialActivatedEntries = mergeActivatedEntries(ordinaryActivatedEntries, locationBudgetResult.selected);
  const baseBudgetResult = anyRecursive
    ? resolveBudgetAndRecursivelyActivateLorebookEntriesWithDiagnostics(
        messages,
        scannableEntries,
        scanOpts,
        maxRecursionDepth,
        relevantLorebooksById,
        tokenBudget,
        0,
        resolveContent,
        options?.enableRecursive ? undefined : recursiveLorebookIds,
        initialActivatedEntries,
      )
    : resolveAndBudgetActivatedLorebookEntriesWithDiagnostics(
        initialActivatedEntries,
        relevantLorebooksById,
        tokenBudget,
        0,
        resolveContent,
      );
  const budgetResult = {
    ...baseBudgetResult,
    budgetSkippedEntries: [
      ...locationBudgetResult.skipped.filter(
        (entry) => !baseBudgetResult.selected.some((selected) => selected.entry.id === entry.id),
      ),
      ...baseBudgetResult.budgetSkippedEntries,
    ],
  };
  const finalActivated = budgetResult.selected;

  const resolvedProviderActivated = providerActivated.flatMap((activated) => {
    // processActivatedEntries drops an outlet entry with no name, so it must not spend a use or run its macros first.
    if (activated.entry.position === positions.outlet && !activated.entry.outletName?.trim()) return [];
    const resolved = resolveFinalLorebookContent(activated, resolveContent);
    if (!resolved.content.trim() && !activated.entry.images?.length) {
      resolved.rollback?.();
      return [];
    }
    resolved.commit?.();
    return [
      {
        ...activated,
        referenceContent: resolved.referenceContent,
        entry: { ...activated.entry, content: resolved.content },
      },
    ];
  });
  const combinedActivated = [
    ...new Map(
      [...finalActivated, ...resolvedProviderActivated].map((activated) => [activated.entry.id, activated]),
    ).values(),
  ];
  // Decrement ephemeral counters for activated entries.
  // When per-chat overrides are provided, track the countdown in those overrides
  // so each chat has independent ephemeral state. Otherwise fall back to global
  // DB writes (legacy / test-scan behavior, but skip global writes for test scans
  // that don't pass a chatId).
  let updatedOverrides: Record<string, { ephemeral?: number | null; enabled?: boolean }> | undefined;

  if (previewOnly) {
    updatedOverrides = undefined;
  } else if (overrides) {
    // Per-chat tracking: write to overrides, leave global entry untouched
    updatedOverrides = { ...overrides };
    for (const a of combinedActivated) {
      if (!a.sticky && a.entry.ephemeral !== null && a.entry.ephemeral > 0) {
        const remaining = a.entry.ephemeral - 1;
        updatedOverrides[a.entry.id] = {
          ...updatedOverrides[a.entry.id],
          ephemeral: remaining,
          ...(remaining <= 0 ? { enabled: false } : {}),
        };
      }
    }
  } else if (options?.chatId) {
    // Legacy path: first call for this chat (no overrides yet) — initialise per-chat overrides
    updatedOverrides = {};
    for (const a of combinedActivated) {
      if (!a.sticky && a.entry.ephemeral !== null && a.entry.ephemeral > 0) {
        const remaining = a.entry.ephemeral - 1;
        updatedOverrides[a.entry.id] = {
          ephemeral: remaining,
          ...(remaining <= 0 ? { enabled: false } : {}),
        };
      }
    }
  }
  // When neither overrides nor chatId is present (e.g. test scan), do nothing —
  // don't modify global state or return overrides.

  // Process into injectable content
  const updatedTimingMap = previewOnly
    ? undefined
    : updateTimingStatesForScan(allEntries, finalActivated, timingStates, currentMessageIndex);
  const updatedEntryTimingStates =
    updatedTimingMap && (timingStates.size > 0 || updatedTimingMap.size > 0)
      ? { ...heldEntryTiming, ...hiddenEntryTiming, ...serializeTimingStateMap(updatedTimingMap) }
      : undefined;

  const result = processActivatedEntries(combinedActivated, 0, options?.wrapFormat);
  const providerIds = new Set(resolvedProviderActivated.map(({ entry }) => entry.id));
  // Provider entries don't count against the Engine's budget, so a fallback seeds its budget from the native part.
  const nativeTokensEstimate = providerIds.size
    ? processActivatedEntries(
        combinedActivated.filter(({ entry }) => !providerIds.has(entry.id)),
        0,
        options?.wrapFormat,
      ).totalTokensEstimate
    : result.totalTokensEstimate;
  const finalIds = new Set(combinedActivated.map((a) => a.entry.id));
  const entriesById = new Map(allEntries.map((entry) => [entry.id, entry]));
  const chanceSkippedEntries: LorebookChanceSkippedEntry[] = [...chanceSkipped].flatMap(([id, matchedKeys]) => {
    const entry = entriesById.get(id);
    if (!entry || finalIds.has(id)) return [];
    return [
      {
        id,
        name: entry.name,
        lorebookId: entry.lorebookId,
        lorebookName: relevantLorebooksById.get(entry.lorebookId)?.name ?? "",
        probability: Number(entry.probability ?? 100),
        matchedKeys,
      },
    ];
  });

  return {
    ...result,
    ...(options?.wrapFormat ? { wrapFormat: options.wrapFormat } : {}),
    ...providerCovered,
    nativeTokensEstimate,
    activatedEntryIds: combinedActivated.map((a) => a.entry.id),
    activatedEntries: combinedActivated.map((a) => {
      const semanticScore = readSemanticScore(a.matchedKeys);
      return {
        id: a.entry.id,
        name: a.entry.name,
        content: a.entry.content,
        activationSources: a.activationSources,
        matchedKeys: a.matchedKeys,
        matchType: getLorebookMatchType(a.matchedKeys),
        ...(a.source !== undefined ? { source: a.source } : {}),
        ...(a.score !== undefined ? { score: a.score } : {}),
        ...(a.groupTag ? { groupTag: a.groupTag } : {}),
        ...(providerIds.has(a.entry.id) ? { providerEntry: a.entry } : {}),
        ...(semanticScore !== undefined ? { semanticScore } : {}),
        ...(hasCharacterFilter(a.entry) ? { characterFiltered: true as const } : {}),
        ...(a.referenceContent !== undefined ? { referenceContent: a.referenceContent } : {}),
      };
    }),
    budgetSkippedEntries: budgetResult.budgetSkippedEntries.map((entry) => ({
      id: entry.id,
      name: entry.name,
      lorebookId: entry.lorebookId,
      lorebookName: entry.lorebookName,
      activationSources: entry.activationSources,
      matchedKeys: entry.matchedKeys,
      matchType: entry.matchType,
      ...(entry.semanticScore !== undefined ? { semanticScore: entry.semanticScore } : {}),
      estimatedTokens: entry.estimatedTokens,
      lorebookBudget: entry.lorebookBudget,
      lorebookUsedTokens: entry.lorebookUsedTokens,
      chatBudget: entry.chatBudget,
      chatUsedTokens: entry.chatUsedTokens,
      blockedBy: entry.blockedBy,
    })),
    ...(chanceSkippedEntries.length > 0 ? { chanceSkippedEntries } : {}),
    ...(updatedOverrides ? { updatedEntryStateOverrides: updatedOverrides } : {}),
    ...(updatedEntryTimingStates ? { updatedEntryTimingStates } : {}),
  };
}
