import {
  decodeLorebookImages,
  saveDecodedLorebookImages,
  discardImportedLorebookImages,
} from "../lorebook/lorebook-images.js";
// ──────────────────────────────────────────────
// Importer: SillyTavern World Info / Lorebook
// ──────────────────────────────────────────────
import type { DB } from "../../db/connection.js";
import { inArray } from "../../db/file-query.js";
import { lorebookEntries } from "../../db/schema/index.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import type { CreateLorebookEntryInput, LorebookCategory } from "@marinara-engine/shared";
import {
  lorebookCategorySchema,
  parseLorebookDecisionActivation,
  withImportTags,
  type ImportTagOptions,
} from "@marinara-engine/shared";
import type { TimestampOverrides } from "./import-timestamps.js";
import { resolveLorebookEntryRole } from "./lorebook-role.js";
import { nameFromFileName } from "./st-world-links.js";

interface STWorldInfoEntry {
  uid?: number;
  /** Marinara extension (#6570). */
  decisionStatement?: string;
  decisionMode?: string;
  id?: number;
  // ST World Info format
  key?: string[] | string;
  keysecondary?: string[] | string;
  comment?: string;
  disable?: boolean;
  order?: number;
  // V2 Character Book format (alternative field names)
  keys?: string[] | string;
  secondary_keys?: string[] | string;
  name?: string;
  enabled?: boolean;
  insertion_order?: number;
  case_sensitive?: boolean;
  match_whole_words?: boolean;
  scan_depth?: number | null;
  // Common fields (same in both formats)
  content?: string;
  description?: string;
  constant?: boolean;
  selective?: boolean;
  selectiveLogic?: number | string;
  position?: number | string;
  outletName?: string;
  depth?: number;
  probability?: number | null;
  useProbability?: boolean;
  use_probability?: boolean;
  scanDepth?: number | null;
  matchWholeWords?: boolean | null;
  caseSensitive?: boolean | null;
  role?: number | string;
  group?: string;
  groupWeight?: number | null;
  sticky?: number | null;
  cooldown?: number | null;
  delay?: number | null;
  ephemeral?: number | null;
  vectorized?: boolean;
  excludeFromVectorization?: boolean;
  regex?: boolean;
  useRegex?: boolean;
  preventRecursion?: boolean;
  excludeRecursion?: boolean;
  delayUntilRecursion?: boolean;
  locked?: boolean;
  extensions?: Record<string, unknown>;
}

interface STWorldInfo {
  entries?: Record<string, STWorldInfoEntry> | STWorldInfoEntry[];
  name?: string;
  description?: string;
  scan_depth?: number;
  scanDepth?: number;
  token_budget?: number;
  tokenBudget?: number;
  recursive_scanning?: boolean;
  recursiveScanning?: boolean;
  max_recursion_depth?: number;
  maxRecursionDepth?: number;
  /** Marinara extension: the online browser sends the source's tags. */
  tags?: unknown;
  extensions?: Record<string, unknown>;
}

// ── Category auto-detection ──

const CATEGORY_SIGNALS: Record<LorebookCategory, string[]> = {
  world: [
    "world",
    "realm",
    "kingdom",
    "empire",
    "continent",
    "geography",
    "climate",
    "history",
    "era",
    "age",
    "calendar",
    "religion",
    "magic system",
    "faction",
    "political",
    "economy",
    "trade",
    "war",
    "alliance",
    "treaty",
    "culture",
  ],
  character: [
    "personality",
    "backstory",
    "motivation",
    "goal",
    "fear",
    "trait",
    "relationship",
    "family",
    "appearance",
    "outfit",
    "skill",
    "ability",
    "power",
    "weakness",
    "likes",
    "dislikes",
    "occupation",
    "class",
  ],
  npc: [
    "shopkeeper",
    "innkeeper",
    "guard",
    "merchant",
    "villager",
    "bartender",
    "noble",
    "servant",
    "priest",
    "soldier",
    "bandit",
    "traveler",
    "stranger",
    "quest giver",
    "companion",
    "ally",
    "enemy",
    "rival",
    "mentor",
  ],
  spellbook: [
    "spell",
    "incantation",
    "cantrip",
    "ritual",
    "fireball",
    "heal",
    "magic missile",
    "lightning bolt",
    "summon",
    "enchant",
    "curse",
    "ward",
    "buff",
    "debuff",
    "attack skill",
    "special attack",
    "technique",
    "martial art",
    "combo",
  ],
  uncategorized: [],
};

function asEntryList(entries: STWorldInfo["entries"]): STWorldInfoEntry[] {
  if (Array.isArray(entries)) return entries;
  if (entries && typeof entries === "object") return Object.values(entries);
  return [];
}

function asStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String).filter(Boolean);
  if (typeof raw === "string" && raw.trim()) return [raw];
  return [];
}

function nonEmptyString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value;
  }
  return null;
}

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value : String(value ?? "");
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asNullableNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : null;
  return parsed !== null && Number.isFinite(parsed) ? parsed : null;
}

function asNullablePercentage(value: unknown): number | null {
  const parsed = asNullableNumber(value);
  if (parsed === null) return null;
  return Math.max(0, Math.min(100, parsed));
}

function resolveProbability(entry: STWorldInfoEntry): number | null {
  const useProbability = entry.useProbability ?? entry.use_probability;
  if (useProbability === false) return null;
  return asNullablePercentage(entry.probability);
}

export function resolveSelectiveLogic(value: unknown): "and" | "and_all" | "or" | "not" | "not_all" {
  const logicMap: Record<number, "and" | "and_all" | "not" | "not_all"> = {
    0: "and",
    1: "not_all",
    2: "not",
    3: "and_all",
  };
  if (typeof value === "string" && ["and", "and_all", "or", "not", "not_all"].includes(value)) {
    return value as "and" | "and_all" | "or" | "not" | "not_all";
  }
  return logicMap[typeof value === "number" ? value : 0] ?? "and";
}

export function resolvePosition(value: unknown): number {
  if (typeof value === "string") {
    if (value === "after_char") return 1;
    if (value === "at_depth" || value === "depth") return 2;
    if (value === "outlet") return 7;
    return 0;
  }
  const positionMap: Record<number, number> = {
    0: 0, // ST before_char
    1: 1, // ST after_char
    2: 2, // ST ANTop: at depth 4, where SillyTavern puts the Author's Note (see importSTLorebook)
    3: 2, // ST ANBottom: the same, just after it
    4: 2, // ST @D / at-depth
    5: 1, // ST EMTop: the examples sit after the character definitions in SillyTavern
    6: 1, // ST EMBottom
    7: 7, // ST Outlet
  };
  if (typeof value === "number" && Number.isInteger(value)) return positionMap[value] ?? 0;
  return 0;
}

// SillyTavern's character_book export keeps an entry's settings under `extensions` (snake_case) and
// writes no top-level copy, so fill the fields this importer reads from there.
const ST_ENTRY_EXTENSION_FIELDS = {
  depth: "depth",
  role: "role",
  probability: "probability",
  useProbability: "useProbability",
  selectiveLogic: "selectiveLogic",
  group: "group",
  groupWeight: "group_weight",
  sticky: "sticky",
  cooldown: "cooldown",
  delay: "delay",
  scanDepth: "scan_depth",
  caseSensitive: "case_sensitive",
  matchWholeWords: "match_whole_words",
  preventRecursion: "prevent_recursion",
  excludeRecursion: "exclude_recursion",
  delayUntilRecursion: "delay_until_recursion",
  vectorized: "vectorized",
  outletName: "outlet_name",
} as const;

function withSillyTavernEntryExtensions(entry: STWorldInfoEntry): STWorldInfoEntry {
  const ext = entry.extensions;
  if (!ext || typeof ext !== "object") return entry;
  const filled: Record<string, unknown> = { ...entry };
  for (const [field, stKey] of Object.entries(ST_ENTRY_EXTENSION_FIELDS)) {
    if (filled[field] === undefined && ext[stKey] !== undefined) filled[field] = ext[stKey];
  }
  // The top-level position is only ST's lossy before_char/after_char; extensions.position is the real
  // slot (4 = @D). A top-level value that disagrees with it was set later and wins.
  const stPosition = ext.position;
  if (
    typeof stPosition === "number" &&
    (entry.position === undefined || entry.position === (stPosition === 0 ? "before_char" : "after_char"))
  ) {
    filled.position = stPosition;
  }
  return filled as STWorldInfoEntry;
}

function escapeRegexLiteral(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseSlashDelimitedRegex(value: string): { source: string } | null {
  const match = value.match(/^\/(.+)\/([dgimsuvy]*)$/u);
  const source = match?.[1];
  return source ? { source } : null;
}

function hasSlashDelimitedRegex(keys: string[]): boolean {
  return keys.some((key) => parseSlashDelimitedRegex(key) !== null);
}

function normalizeRegexKeys(
  keys: string[],
  options: { useRegex: boolean; entryUsesRegex: boolean; matchWholeWords: boolean },
): string[] {
  if (!options.useRegex) return keys;
  return keys.map((key) => {
    const parsed = parseSlashDelimitedRegex(key);
    if (parsed) return parsed.source;
    if (options.entryUsesRegex) return key;
    const escaped = escapeRegexLiteral(key);
    return options.matchWholeWords ? `\\b${escaped}\\b` : escaped;
  });
}

function detectCategory(entries: STWorldInfoEntry[], name?: string): LorebookCategory {
  const scores: Record<LorebookCategory, number> = {
    world: 0,
    character: 0,
    npc: 0,
    spellbook: 0,
    uncategorized: 0,
  };

  // Build a single text blob for analysis
  const allText = [
    name ?? "",
    ...entries.map((e) => [e.comment ?? e.name ?? "", e.content ?? "", ...asStringArray(e.key ?? e.keys)].join(" ")),
  ]
    .join(" ")
    .toLowerCase();

  for (const [cat, signals] of Object.entries(CATEGORY_SIGNALS) as [LorebookCategory, string[]][]) {
    for (const signal of signals) {
      if (allText.includes(signal)) {
        scores[cat]++;
      }
    }
  }

  // Find highest-scoring category
  let best: LorebookCategory = "world"; // default
  let bestScore = 0;
  for (const [cat, score] of Object.entries(scores) as [LorebookCategory, number][]) {
    if (cat === "uncategorized") continue;
    if (score > bestScore) {
      bestScore = score;
      best = cat;
    }
  }

  return bestScore > 0 ? best : "world";
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Auto-detect a tag for an individual entry based on its content/keys.
 */
function detectEntryTag(entry: STWorldInfoEntry): string {
  // The name and keys only: the content mentions too much ("lighthouse" is not a house).
  const text = [entry.comment ?? entry.name ?? "", ...asStringArray(entry.key ?? entry.keys)].join(" ").toLowerCase();
  const tagSignals: Record<string, string[]> = {
    location: [
      "city",
      "town",
      "village",
      "forest",
      "mountain",
      "river",
      "cave",
      "dungeon",
      "castle",
      "tower",
      "temple",
      "tavern",
      "inn",
    ],
    character: ["personality", "backstory", "appearance", "motivation", "fear", "goal", "trait"],
    item: ["sword", "potion", "artifact", "weapon", "armor", "ring", "amulet", "scroll", "tome"],
    faction: ["guild", "order", "alliance", "faction", "clan", "tribe", "house", "court"],
    lore: ["history", "legend", "myth", "prophecy", "ancient", "origin", "creation", "divine"],
    magic: ["spell", "enchant*", "ritual", "arcane", "mana", "rune", "conjur*", "summon*"],
    creature: ["dragon", "beast", "monster", "demon", "undead", "spirit", "elemental", "golem"],
    event: ["battle", "war", "festival", "ceremony", "ritual", "tournament", "coronation"],
  };

  let bestTag = "";
  let bestScore = 0;
  for (const [tag, signals] of Object.entries(tagSignals)) {
    let score = 0;
    for (const signal of signals) {
      // Whole words; a trailing * lets a stem continue ("enchant" in "enchantment").
      const stem = signal.endsWith("*");
      const word = escapeRegExp(stem ? signal.slice(0, -1) : signal);
      if (new RegExp(stem ? `\\b${word}\\w*` : `\\b${word}\\b`).test(text)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestTag = tag;
    }
  }
  return bestTag;
}

/**
 * An entry setting with no equal here, moved to the closest place (SillyTavern's Author's Note and examples), or
 * entries given a tag guessed from their names and keys ("location" for a "tavern"), so the guess is not silent.
 */
export type LorebookImportNote =
  | { kind: "positionMoved"; from: "authorsNote" | "exampleMessages"; count: number }
  | { kind: "tagsGuessed"; count: number };

export interface LorebookImportResult {
  success: true;
  lorebookId: string;
  name: string;
  category: LorebookCategory;
  entriesImported: number;
  reimported: boolean;
  /**
   * A book that doesn't carry its own recursion setting (SillyTavern keeps it in its global settings, which this
   * import didn't have): "recursionOn" when it was turned on because the entries use the recursion switches,
   * "defaults" when the book got this Engine's defaults (scan depth 2, recursion off).
   */
  scanSettings?: "recursionOn" | "defaults";
  notes: LorebookImportNote[];
}

/** SillyTavern's global World Info settings, as lorebook settings here (see readSTWorldInfoSettings). */
export interface STWorldInfoSettings {
  scanDepth?: number;
  tokenBudget?: number;
  recursiveScanning?: boolean;
  maxRecursionDepth?: number;
}

/**
 * SillyTavern's World Info settings from its settings.json (`world_info_settings`, or the same keys at the top in
 * older files): scan depth, recursion and its step limit, and the token budget cap. Its main budget is a share of
 * the context, which has no equal here, so only a set cap comes over.
 */
export function readSTWorldInfoSettings(settings: unknown): STWorldInfoSettings | null {
  if (!settings || typeof settings !== "object") return null;
  const root = settings as Record<string, unknown>;
  const nested = root.world_info_settings;
  const source = nested && typeof nested === "object" ? (nested as Record<string, unknown>) : root;
  const whole = (value: unknown) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : undefined;
  const result: STWorldInfoSettings = {};
  const depth = whole(source.world_info_depth);
  if (depth !== undefined) result.scanDepth = depth;
  const cap = whole(source.world_info_budget_cap);
  if (cap) result.tokenBudget = cap;
  if (typeof source.world_info_recursive === "boolean") result.recursiveScanning = source.world_info_recursive;
  const steps = whole(source.world_info_max_recursion_steps);
  // 0 is "no limit" there; 10 is the most here.
  if (steps !== undefined) result.maxRecursionDepth = steps === 0 ? 10 : Math.min(Math.max(steps, 1), 10);
  return Object.keys(result).length > 0 ? result : null;
}

/** SillyTavern's lorebook links from settings.json: books on for every chat, and extra books per character. */
export function readSTWorldInfoLinks(settings: unknown): {
  globalBooks: string[];
  characterBooks: Array<{ character: string; books: string[] }>;
} {
  const root = settings && typeof settings === "object" ? (settings as Record<string, unknown>) : {};
  const nested = root.world_info_settings;
  const source = nested && typeof nested === "object" ? (nested as Record<string, unknown>) : root;
  const worldInfo =
    source.world_info && typeof source.world_info === "object" ? (source.world_info as Record<string, unknown>) : {};
  const names = (value: unknown) =>
    Array.isArray(value)
      ? value.filter((name): name is string => typeof name === "string" && name.trim().length > 0)
      : [];
  const characterBooks = (Array.isArray(worldInfo.charLore) ? worldInfo.charLore : []).flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const record = item as Record<string, unknown>;
    const books = names(record.extraBooks);
    return typeof record.name === "string" && record.name.trim() && books.length > 0
      ? [{ character: record.name, books }]
      : [];
  });
  return { globalBooks: names(worldInfo.globalSelect), characterBooks };
}

/**
 * Import a SillyTavern World Info JSON file.
 */
export async function importSTLorebook(
  raw: Record<string, unknown>,
  db: DB,
  options?: {
    characterId?: string;
    namePrefix?: string;
    fallbackName?: string;
    timestampOverrides?: TimestampOverrides | null;
    existingLorebookId?: string | null;
    /** Hide a newly made lorebook from the Lorebook library (a card's embedded book); a reimport keeps its visibility. */
    hiddenFromLibrary?: boolean;
    allowLocalImagePaths?: boolean;
    /** The "Tag imported" / "Tag source" checkboxes. Left out, the book gets no import tags. */
    importTags?: ImportTagOptions;
    /** The source tag; SillyTavern by default. */
    source?: string;
    /** Runs with the imported rows, before commit and chat-reference cleanup. */
    beforeCommit?: (tx: DB, result: LorebookImportResult) => Promise<void>;
    /**
     * SillyTavern's global World Info settings (settings.json), for what the book itself doesn't say: SillyTavern
     * keeps scan depth, budget and recursion there, not in the book.
     */
    worldInfoSettings?: STWorldInfoSettings | null;
    /**
     * Wraps the import's transaction, inside the chat metadata queues a reimport takes. A caller's own lock goes here,
     * so the lock order stays chat metadata queues, then the caller's lock, then the transaction.
     */
    aroundTransaction?: <R>(run: () => Promise<R>) => Promise<R>;
  },
): Promise<LorebookImportResult> {
  const wi = raw as unknown as STWorldInfo;

  const entryList = asEntryList(wi.entries).map(withSillyTavernEntryExtensions);
  const decodedImages = new Map<(typeof entryList)[number], Awaited<ReturnType<typeof decodeLorebookImages>>>();
  for (const entry of entryList)
    decodedImages.set(
      entry,
      await decodeLorebookImages(entry.extensions?.marinaraImages, options?.allowLocalImagePaths),
    );
  const restoredImages = new Map<(typeof entryList)[number], Awaited<ReturnType<typeof saveDecodedLorebookImages>>>();
  try {
    for (const entry of entryList)
      restoredImages.set(entry, await saveDecodedLorebookImages(decodedImages.get(entry)!));
    const mutate = async (tx: DB) => {
      const storage = createLorebooksStorage(tx);
      let lorebook: Record<string, unknown> | null = null;
      const existingEntryIds: string[] = [];
      let createdLorebook = false;
      // A Marinara export says its category; a card's own book is a Character lorebook unless it says otherwise.
      const exportedCategory = lorebookCategorySchema.safeParse(
        (wi as { extensions?: { marinaraCategory?: unknown } }).extensions?.marinaraCategory,
      );
      const detectedCategory: LorebookCategory = exportedCategory.success
        ? exportedCategory.data
        : options?.characterId
          ? "character"
          : detectCategory(entryList, wi.name);

      const lbName = options?.namePrefix
        ? `${options.namePrefix} — ${wi.name ?? "Lorebook"}`
        : (wi.name ??
          (options?.fallbackName ? nameFromFileName(options.fallbackName) : undefined) ??
          "Imported Lorebook");

      const importTags = Array.isArray(wi.tags)
        ? [...new Set(wi.tags.filter((tag): tag is string => typeof tag === "string").map((tag) => tag.trim()))].filter(
            Boolean,
          )
        : [];
      // Only the settings the book carries; a reimport keeps the linked lorebook's own value for the rest.
      const recursiveScanning = wi.recursive_scanning ?? wi.recursiveScanning;
      const globalSettings = options?.worldInfoSettings ?? null;
      // A book without its own recursion setting whose entries use the recursion switches was written for
      // recursive scanning, which SillyTavern has on by default; without the global settings it is turned on.
      const recursionFromEntries =
        recursiveScanning == null &&
        globalSettings?.recursiveScanning === undefined &&
        entryList.some((entry) => entry.preventRecursion || entry.excludeRecursion || entry.delayUntilRecursion);
      const bookSettings = {
        description: nonEmptyString(wi.description) ?? undefined,
        scanDepth: asNullableNumber(wi.scan_depth ?? wi.scanDepth) ?? globalSettings?.scanDepth,
        tokenBudget: asNullableNumber(wi.token_budget ?? wi.tokenBudget) ?? globalSettings?.tokenBudget,
        recursiveScanning:
          recursiveScanning == null
            ? recursionFromEntries || globalSettings?.recursiveScanning
            : Boolean(recursiveScanning),
        maxRecursionDepth:
          asNullableNumber(wi.max_recursion_depth ?? wi.maxRecursionDepth) ?? globalSettings?.maxRecursionDepth,
      };
      const lorebookInput = {
        name: lbName,
        // Where it came from is a tag now ("Imported", "ST"), not text in the description.
        description: bookSettings.description ?? "",
        category: detectedCategory,
        scanDepth: bookSettings.scanDepth ?? 2,
        tokenBudget: bookSettings.tokenBudget ?? 2048,
        recursiveScanning: bookSettings.recursiveScanning ?? false,
        maxRecursionDepth: bookSettings.maxRecursionDepth ?? 3,
        generatedBy: "import" as const,
        ...(options?.importTags
          ? { tags: withImportTags(importTags, options.source ?? "st", options.importTags) }
          : importTags.length > 0
            ? { tags: importTags }
            : {}),
        ...(options?.characterId ? { characterIds: [options.characterId] } : {}),
        ...(options?.hiddenFromLibrary ? { hiddenFromLibrary: true } : {}),
      };

      const existingLorebookId = options?.existingLorebookId ?? null;
      if (existingLorebookId) {
        const existing = (await storage.getById(existingLorebookId)) as Record<string, unknown> | null;
        if (existing) {
          lorebook = existing;
          const existingEntries = (await storage.listEntries(existingLorebookId)) as unknown as Array<{ id: string }>;
          existingEntryIds.push(...existingEntries.map((entry) => entry.id));
        }
      }

      if (!lorebook) {
        lorebook = (await storage.create(lorebookInput, options?.timestampOverrides)) as Record<string, unknown> | null;
        createdLorebook = Boolean(lorebook);
      }

      if (!lorebook) {
        throw new Error("Failed to create lorebook");
      }

      const lorebookId = lorebook.id as string;
      const lorebookName = typeof lorebook.name === "string" ? lorebook.name : lbName;
      let imported = 0;
      let movedFromAuthorsNote = 0;
      let movedFromExamples = 0;
      let tagsGuessed = 0;

      for (const entry of entryList) {
        // Resolve fields that differ between ST World Info format and V2 Character Book format
        const rawKeys = entry.key ?? entry.keys;
        const rawResolvedKeys = asStringArray(rawKeys);
        const rawSecondary = entry.keysecondary ?? entry.secondary_keys;
        const rawResolvedSecondaryKeys = asStringArray(rawSecondary);
        const resolvedName = nonEmptyString(entry.comment, entry.name) ?? `Entry ${imported + 1}`;
        // ST uses `disable` (inverted), V2 uses `enabled`
        const resolvedEnabled = entry.disable != null ? !entry.disable : (entry.enabled ?? true);
        const resolvedOrder = asNumber(entry.order ?? entry.insertion_order, 100);
        // V2 position can be string ("before_char"/"after_char") — map to number
        const resolvedPosition = resolvePosition(entry.position);
        // Role can be a number (ST) or string (V2)
        let resolvedRole = resolveLorebookEntryRole(entry.role);
        let resolvedDepth = asNumber(entry.depth, 4);
        let positionOrder = resolvedOrder;
        // SillyTavern's Before/After Author's Note: at depth 4 as system, where SillyTavern (and Marinara) put
        // the note itself; After lands just behind Before. Around the examples: after the character definitions.
        if (entry.position === 2 || entry.position === 3) {
          resolvedRole = "system";
          resolvedDepth = 4;
          if (entry.position === 3) positionOrder += 1;
          movedFromAuthorsNote++;
        } else if (entry.position === 5 || entry.position === 6) {
          movedFromExamples++;
        }
        const resolvedCaseSensitive = entry.caseSensitive ?? entry.case_sensitive ?? false;
        const resolvedMatchWholeWords = entry.matchWholeWords ?? entry.match_whole_words ?? false;
        const entryUsesRegex = Boolean(entry.useRegex ?? entry.regex ?? false);
        const resolvedUseRegex =
          entryUsesRegex || hasSlashDelimitedRegex(rawResolvedKeys) || hasSlashDelimitedRegex(rawResolvedSecondaryKeys);
        const resolvedKeys = normalizeRegexKeys(rawResolvedKeys, {
          useRegex: resolvedUseRegex,
          entryUsesRegex,
          matchWholeWords: resolvedMatchWholeWords,
        });
        const resolvedSecondaryKeys = normalizeRegexKeys(rawResolvedSecondaryKeys, {
          useRegex: resolvedUseRegex,
          entryUsesRegex,
          matchWholeWords: resolvedMatchWholeWords,
        });
        const sanitizedContent = normalizeString(entry.content);
        const sanitizedDescription = normalizeString(entry.description);
        // SillyTavern entries have no tag: one is guessed from the name and keys, and the import says how many.
        const entryTag = detectEntryTag(entry);
        if (entryTag) tagsGuessed++;

        const input: CreateLorebookEntryInput = {
          lorebookId: lorebookId,
          name: resolvedName,
          content: sanitizedContent,
          images: restoredImages.get(entry) ?? [],
          description: sanitizedDescription,
          keys: resolvedKeys,
          secondaryKeys: resolvedSecondaryKeys,
          enabled: resolvedEnabled,
          constant: entry.constant ?? false,
          selective: entry.selective ?? false,
          selectiveLogic: resolveSelectiveLogic(entry.selectiveLogic),
          probability: resolveProbability(entry),
          scanDepth: asNullableNumber(entry.scanDepth ?? entry.scan_depth),
          matchWholeWords: resolvedMatchWholeWords,
          caseSensitive: resolvedCaseSensitive,
          useRegex: resolvedUseRegex,
          position: resolvedPosition,
          outletName: normalizeString(entry.outletName),
          depth: resolvedDepth,
          order: positionOrder,
          role: resolvedRole,
          sticky: asNullableNumber(entry.sticky),
          cooldown: asNullableNumber(entry.cooldown),
          delay: asNullableNumber(entry.delay),
          ephemeral: asNullableNumber(entry.ephemeral),
          group: entry.group ?? "",
          groupWeight: asNullableNumber(entry.groupWeight),
          tag: entryTag,
          relationships: {},
          dynamicState: {},
          activationConditions: [],
          schedule: null,
          // Off when the file doesn't say, as in SillyTavern and the V2 card spec.
          preventRecursion: Boolean(entry.preventRecursion ?? false),
          excludeRecursion: Boolean(entry.excludeRecursion ?? false),
          delayUntilRecursion: Boolean(entry.delayUntilRecursion ?? false),
          excludeFromVectorization: entry.vectorized === false ? true : entry.excludeFromVectorization === true,
          locked: Boolean(entry.locked ?? false),
          // Marinara's own exports carry decision activation (#6570); SillyTavern files do not.
          ...parseLorebookDecisionActivation(entry),
        };

        const created = (await storage.createEntry(input)) as Record<string, unknown> | null;
        if (typeof created?.id !== "string") throw new Error("Failed to create lorebook entry");
        imported++;
      }

      if (existingLorebookId && !createdLorebook) {
        const current = await storage.getById(existingLorebookId);
        if (!current) throw new Error("Failed to update lorebook");
        // Keep the user's name and category: a reimport replaces the entries, not the lorebook.
        const updated = await storage.update(existingLorebookId, {
          ...bookSettings,
          generatedBy: lorebookInput.generatedBy,
          characterIds: lorebookInput.characterIds
            ? [...current.characterIds, ...lorebookInput.characterIds]
            : undefined,
        });
        if (!updated) throw new Error("Failed to update lorebook");
        if (existingEntryIds.length > 0) {
          await tx.delete(lorebookEntries).where(inArray(lorebookEntries.id, existingEntryIds));
        }
      }
      const result: LorebookImportResult = {
        success: true,
        lorebookId,
        name: lorebookName,
        category: detectedCategory,
        entriesImported: imported,
        reimported: !!existingLorebookId,
        ...(recursionFromEntries
          ? { scanSettings: "recursionOn" as const }
          : recursiveScanning == null && !globalSettings
            ? { scanSettings: "defaults" as const }
            : {}),
        notes: [
          ...(movedFromAuthorsNote > 0
            ? [{ kind: "positionMoved" as const, from: "authorsNote" as const, count: movedFromAuthorsNote }]
            : []),
          ...(movedFromExamples > 0
            ? [{ kind: "positionMoved" as const, from: "exampleMessages" as const, count: movedFromExamples }]
            : []),
          ...(tagsGuessed > 0 ? [{ kind: "tagsGuessed" as const, count: tagsGuessed }] : []),
        ],
      };
      await options?.beforeCommit?.(tx, result);
      return { result, removedEntryIds: existingEntryIds };
    };
    if (options?.existingLorebookId) {
      let result: LorebookImportResult | undefined;
      // Metadata queues precede the transaction; nested queue acquisition would deadlock.
      await createChatsStorage(db).pruneLorebookChatMetadata(
        async (tx) => {
          const imported = await mutate(tx);
          result = imported.result;
          return imported.removedEntryIds;
        },
        undefined,
        { aroundTransaction: options.aroundTransaction },
      );
      return result!;
    }
    const aroundTransaction = options?.aroundTransaction ?? (<R>(run: () => Promise<R>) => run());
    return (await aroundTransaction(() => db.transaction(mutate))).result;
  } catch (error) {
    // The transaction restored all rows/references. Files are outside the store:
    // remove only newly written images, never reused paths owned by existing entries.
    await discardImportedLorebookImages(restoredImages.values(), decodedImages.values());
    throw error;
  }
}
