import { partialInput } from "@marinara-engine/shared";
import { isDeepStrictEqual } from "node:util";
import type { ChatMessage } from "../../services/llm/base-provider.js";
import {
  GENERATION_PARAMETER_SEND_KEYS,
  SUMMARY_TAIL_MESSAGES,
  normalizeSummaryReadBehind,
  compileChatSummaryEntries,
  normalizeChatSummaryEntries,
  type ChatSummaryEntry,
  applyTrackerFieldLocksToGameStatePatch,
  characterCustomFieldTrackerLockKey,
  characterStatTrackerLockKey,
  characterTrackerLockPrefix,
  customTrackerFieldLockPrefix,
  generationParametersSchema,
  normalizeInventoryTrackerRows,
  normalizeGroupChatMode,
  normalizeTrackerFieldLocks,
  normalizeTrackerFieldLocksForState,
  normalizeTrackerHiddenFields,
  renameTrackerFieldLockPrefix,
  renameTrackerFieldLockPrefixes,
  trackerIdentitySlug,
  isTrackerFieldLocked,
  personaStatComparableName,
  personaStatTrackerLockKey,
  personaPoolTrackerLockKey,
  personaPoolTrackerLockPrefix,
  personaStatTrackerLockPrefix,
  type TrackerFieldLocks,
  type TrackerHiddenFields,
  extractCharacterCardCastMembers,
  findTrackerCharacterRowByDriftedId,
  isGamePartyNpcId,
  normalizeTextForMatch,
  TRACKER_NPC_ID_PREFIX,
  withTrackerIdAlias,
  type CharacterCardCastSource,
  type CharacterMacroProfile,
  normalizeAdvancedMemorySettings,
  normalizeHistoryDropStep,
  normalizeSummaryTailMessages,
  normalizeWorldCustomFields,
  isTrackerRowsUpdate,
  isNamedTrackerRow,
  normalizeThinkingTagPairs,
  parseTrackerFieldLocks,
  parseTrackerHiddenFields,
  resolveMacros,
  resolveTrackerRowsUpdate,
  roleplayInventoryTrackerRowLockPrefix,
  resolveChatPersonaCandidate,
  unwrapConversationInstructions,
  wrapConversationInstructions,
  type CharacterStat,
  type GameState,
  type GenerationParameterSendMap,
  type GenerationParameters,
  type InventoryTrackerRow,
  type InventoryTrackerGroup,
  type MacroContext,
  type PlayerStats,
  type WrapFormat,
} from "@marinara-engine/shared";
import { wrapContent } from "../../services/prompt/format-engine.js";
import { endBeforeSummaryCacheSegment, startsSummaryCacheSegment } from "../../services/prompt/merger.js";
import { resolvePersonaStatBars } from "../../services/agents/persona-stat-bars.js";
import { resolveChatUserIdentity } from "../../services/chat-user-identity.js";
import type { createCharactersStorage } from "../../services/storage/characters.storage.js";
import {
  parseSceneManualOverrides,
  parseStoredRulesetClocks,
  parseStoredRulesetLive,
} from "../../services/storage/game-state.storage.js";
import {
  appendReadableAttachmentsToContent,
  parseExtra,
  type PromptAttachment,
} from "../../services/generation/prompt-attachments.js";
import {
  buildRoleplaySummaryHistoryContext,
  summaryEntriesAlwaysInPrompt,
} from "../../services/generation/roleplay-summary-retrieval.js";
import { newId } from "../../utils/id-generator.js";

export { resolveBaseUrl } from "../../services/generation/connection-base-url.js";
export {
  createLocalSidecarGenerationConnection,
  type LocalSidecarGenerationConnection,
} from "../../services/generation/local-sidecar-generation-connection.js";
export {
  buildRoleplaySummaryHistoryContext,
  resolveRoleplayChatSummary,
  buildChatSummaryPromptLayout,
  resolveRoleplayChatSummaryForPrompt,
  resolveRoleplayChatSummaryPromptSource,
} from "../../services/generation/roleplay-summary-retrieval.js";
import {
  mergeModelContextLimit,
  resolveStoredModelContextLimit,
  type ModelAccessPolicy,
} from "../../services/generation/model-access-policy.js";
export {
  appendReadableAttachmentsToContent,
  buildReadableAttachmentBlocks,
  escapeXmlAttribute,
  extractFileAttachmentInputs,
  extractImageAttachmentDataUrls,
  getAttachmentFilename,
  parseExtra,
  type PromptAttachment,
} from "../../services/generation/prompt-attachments.js";

export type SimpleMessage = {
  role: "system" | "user" | "assistant";
  content: string;
  images?: string[];
  files?: Array<{ type: string; data: string; filename?: string }>;
  contextKind?: "prompt" | "history" | "injection";
  providerMetadata?: Record<string, unknown>;
};
export type SpeakerPrefixMessage = SimpleMessage & {
  characterId?: string | null;
  name?: string | null;
  personaSnapshotName?: string | null;
  providerMetadata?: Record<string, unknown>;
};
export type StoredGenerationParameters = Partial<GenerationParameters>;

export function hasProviderMessagePayload(message: {
  content: string;
  images?: unknown[];
  files?: unknown[];
  providerMetadata?: Record<string, unknown>;
  tool_calls?: unknown[];
  tool_call_id?: string;
}): boolean {
  return (
    !!message.content.trim() ||
    !!message.images?.length ||
    !!message.files?.length ||
    Object.keys(message.providerMetadata ?? {}).length > 0 ||
    !!message.tool_calls?.length ||
    !!message.tool_call_id
  );
}

/**
 * Preserve the route-layer export while sharing the same Persona policy with
 * the client: every mode requires an explicit chat Persona selection.
 */
export function resolveActivePersonaCandidate<T extends { id: string }>(
  personas: readonly T[],
  chatPersonaId: string | null | undefined,
  chatMode: string | null | undefined,
): T | null {
  return resolveChatPersonaCandidate(personas, chatPersonaId, chatMode);
}

const PROMPT_WRAP_FORMATS = new Set<WrapFormat>(["xml", "markdown", "none"]);

export function normalizePromptWrapFormat(value: unknown): WrapFormat {
  return typeof value === "string" && PROMPT_WRAP_FORMATS.has(value as WrapFormat) ? (value as WrapFormat) : "xml";
}

export function formatConversationInstructionsForWrap(prompt: string, wrapFormat: WrapFormat): string {
  const body = unwrapConversationInstructions(prompt);
  if (wrapFormat === "xml") return wrapConversationInstructions(body);
  if (!body.trim()) return "";
  if (wrapFormat === "markdown") return `## Instructions\n${body}`;
  return body;
}
export function buildGenerationGuideInstruction(
  generationGuide: unknown,
  promptMacroContext: MacroContext,
): string | null {
  const rawGenerationGuide = typeof generationGuide === "string" ? generationGuide.trim() : "";
  if (!rawGenerationGuide) return null;

  const normalizedGenerationGuide = resolveMacros(
    rawGenerationGuide,
    {
      ...promptMacroContext,
      variables: { ...promptMacroContext.variables },
      localVariables: { ...promptMacroContext.localVariables },
    },
    { trimResult: false },
  ).trim();

  return normalizedGenerationGuide
    ? `Take the following into special consideration for your next message: ${normalizedGenerationGuide}`
    : null;
}

function createEmptyPlayerStats(): PlayerStats {
  return { stats: [], attributes: null, skills: {}, inventory: [], activeQuests: [], status: "" };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function extractPatchRecord(patch: Record<string, unknown>, field: string): Record<string, unknown> | null {
  const value = patch[field];
  return isPlainRecord(value) ? value : null;
}

function extractPatchArray<T>(patch: Record<string, unknown>, field: string, fallback: T[]): T[] {
  const value = patch[field];
  return Array.isArray(value) ? (value as T[]) : fallback;
}

function extractPlayerStatsPatch(patch: Record<string, unknown>): Record<string, unknown> {
  return extractPatchRecord(patch, "playerStats") ?? {};
}

function extractPlayerStatsPatchArray<T>(patch: Record<string, unknown>, field: keyof PlayerStats, fallback: T[]): T[] {
  const value = extractPlayerStatsPatch(patch)[field];
  return Array.isArray(value) ? (value as T[]) : fallback;
}

type PlayerStatsArrayField = {
  [K in keyof PlayerStats]-?: NonNullable<PlayerStats[K]> extends unknown[] ? K : never;
}[keyof PlayerStats];

/** Resolve explicit item updates before the existing lock/persistence path. */
export function resolveTrackerGroupUpdate(
  value: unknown,
  previous: readonly unknown[],
  lockState: GameState | null | undefined,
  group: InventoryTrackerGroup | "customTrackerFields" | "presentCharacters" | "personaStats" | "personaPools",
) {
  const locks = normalizeTrackerFieldLocksForState(lockState?.fieldLocks, lockState);
  return resolveTrackerRowsUpdate(
    value,
    previous,
    group === "presentCharacters" ? "characterId" : "name",
    (row, index) => {
      if (group === "personaStats" || group === "personaPools") return false;
      if (group === "customTrackerFields" && row.locked === true) return false;
      const identity = {
        name: typeof row.name === "string" ? row.name : "",
        characterId: typeof row.characterId === "string" ? row.characterId : "",
      };
      const prefix =
        group === "presentCharacters"
          ? characterTrackerLockPrefix(identity, index)
          : group === "customTrackerFields"
            ? customTrackerFieldLockPrefix(identity, index)
            : roleplayInventoryTrackerRowLockPrefix(group, identity, index);
      return !Object.entries(locks).some(([key, locked]) => locked && key.startsWith(`${prefix}.`));
    },
    group === "personaStats" || group === "personaPools" ? personaStatComparableName : undefined,
  );
}

/** Keep explicit world removals through the client lock merge, without re-sending rejected removals. */
export function buildWorldCustomFieldsStreamValue(source: unknown, previous: unknown, next: unknown) {
  const fields = normalizeWorldCustomFields(next);
  if (!isTrackerRowsUpdate(source)) return fields;
  const names = new Set(fields.map((field) => field.name));
  return {
    updates: fields,
    removed: normalizeWorldCustomFields(previous)
      .filter((field) => !names.has(field.name))
      .map((field) => field.name),
  };
}

export function buildLockedPlayerStatsArrayPatch<T>({
  field,
  values,
  snapshot,
  lockState,
  basePlayerStats,
}: {
  field: PlayerStatsArrayField;
  values: T[];
  snapshot: { playerStats?: unknown } | null | undefined;
  lockState: GameState | null | undefined;
  basePlayerStats?: PlayerStats;
}) {
  const existingPlayerStats = parseSnapshotPlayerStats(snapshot);
  // Keep row positions until locks are merged, then discard nameless Custom Tracker rows.
  const rawValues =
    field === "customTrackerFields" ? values.map((row) => (isNamedTrackerRow(row) ? row : ({} as T))) : values;
  const lockedPatch = applyTrackerFieldLocksToGameStatePatch({ playerStats: { [field]: rawValues } }, lockState);
  const mergedValues = extractPlayerStatsPatchArray<T>(lockedPatch, field, rawValues);
  const lockedValues = field === "customTrackerFields" ? mergedValues.filter(isNamedTrackerRow) : mergedValues;
  const playerStats = { ...(basePlayerStats ?? existingPlayerStats), [field]: lockedValues };
  const existingValues = existingPlayerStats[field];
  const changed = !isDeepStrictEqual(lockedValues, Array.isArray(existingValues) ? existingValues : []);
  const patch = {
    playerStats: { [field]: lockedValues },
  } as { playerStats: Partial<Record<PlayerStatsArrayField, T[]>> };
  return { changed, patch, playerStats, values: lockedValues };
}

const INVENTORY_TRACKER_PLAYER_STATS_FIELDS = [
  "inventoryTrackerCurrencies",
  "inventoryTrackerEquipped",
  "inventoryTrackerInventory",
] as const;

type InventoryTrackerPlayerStatsField = (typeof INVENTORY_TRACKER_PLAYER_STATS_FIELDS)[number];
type InventoryTrackerPlayerStats = Pick<PlayerStats, InventoryTrackerPlayerStatsField>;

function inventoryTrackerQuantityMap(
  playerStats: InventoryTrackerPlayerStats,
): Map<string, { name: string; quantity: number }> {
  const quantities = new Map<string, { name: string; quantity: number }>();
  for (const field of INVENTORY_TRACKER_PLAYER_STATS_FIELDS) {
    for (const row of normalizeInventoryTrackerRows(playerStats[field])) {
      const key = normalizeTextForMatch(row.name);
      if (!key) continue;
      const existing = quantities.get(key);
      quantities.set(key, {
        name: row.name,
        quantity: (existing?.quantity ?? 0) + (row.qty ?? 1),
      });
    }
  }
  return quantities;
}

/** New owned quantities only; moving an item between tracker groups is not an acquisition. */
export function findInventoryTrackerAcquisitions(
  previousPlayerStats: InventoryTrackerPlayerStats,
  nextPlayerStats: InventoryTrackerPlayerStats,
): Array<{ name: string; quantity: number }> {
  const previous = inventoryTrackerQuantityMap(previousPlayerStats);
  const next = inventoryTrackerQuantityMap(nextPlayerStats);
  const acquisitions: Array<{ name: string; quantity: number }> = [];
  for (const [key, item] of next) {
    const quantity = item.quantity - (previous.get(key)?.quantity ?? 0);
    if (quantity > 0) acquisitions.push({ name: item.name, quantity });
  }
  return acquisitions;
}

// `clampInventoryTrackerQty` and `normalizeInventoryTrackerRows` now live in
// `@marinara-engine/shared` so the hand-edit paths (tracker panel, HUD popover,
// Agent Suite editor, chat game-state route) apply the same rules this route
// already applied to agent output.

export function buildLockedInventoryTrackerPatch({
  data,
  snapshot,
  lockState,
}: {
  data: Record<string, unknown>;
  snapshot: { playerStats?: unknown } | null | undefined;
  lockState: GameState | null | undefined;
}) {
  const existingPlayerStats = parseSnapshotPlayerStats(snapshot);
  const existingRows = (field: InventoryTrackerPlayerStatsField): InventoryTrackerRow[] => {
    const rows = existingPlayerStats[field];
    return Array.isArray(rows) ? (rows as InventoryTrackerRow[]) : [];
  };

  // Only a group the agent actually emitted may rewrite that group. Treating an
  // absent key as an empty array wipes state the model simply did not mention
  // this turn — the destructive absent-vs-empty failure mode from #2370/#2724.
  const currencyUpdate = resolveTrackerGroupUpdate(
    data.currencies,
    existingRows("inventoryTrackerCurrencies"),
    lockState,
    "currencies",
  );
  const equippedUpdate = resolveTrackerGroupUpdate(
    data.equipped,
    existingRows("inventoryTrackerEquipped"),
    lockState,
    "equipped",
  );
  const inventoryUpdate = resolveTrackerGroupUpdate(
    data.inventory,
    existingRows("inventoryTrackerInventory"),
    lockState,
    "inventory",
  );
  const emittedCurrencies = currencyUpdate !== undefined;
  const emittedEquipped = equippedUpdate !== undefined;
  const emittedInventory = inventoryUpdate !== undefined;

  const currencies = emittedCurrencies
    ? normalizeInventoryTrackerRows(currencyUpdate)
    : existingRows("inventoryTrackerCurrencies");
  const equipped = emittedEquipped
    ? normalizeInventoryTrackerRows(equippedUpdate)
    : existingRows("inventoryTrackerEquipped");
  const carried = emittedInventory
    ? normalizeInventoryTrackerRows(inventoryUpdate)
    : existingRows("inventoryTrackerInventory");

  const excludedNames = new Set([...currencies, ...equipped].map((row) => normalizeTextForMatch(row.name)));
  const inventory = carried.filter((row) => !excludedNames.has(normalizeTextForMatch(row.name)));

  const rawPlayerStatsPatch: Partial<Record<InventoryTrackerPlayerStatsField, InventoryTrackerRow[]>> = {};
  if (emittedCurrencies) rawPlayerStatsPatch.inventoryTrackerCurrencies = currencies;
  if (emittedEquipped) rawPlayerStatsPatch.inventoryTrackerEquipped = equipped;
  // Equipping an item has to drop it from a carried list the agent did not
  // resend, so write the carried group when exclusivity actually changed it too.
  if (emittedInventory || !isDeepStrictEqual(inventory, carried)) {
    rawPlayerStatsPatch.inventoryTrackerInventory = inventory;
  }

  if (Object.keys(rawPlayerStatsPatch).length === 0) {
    return { changed: false, patch: { playerStats: {} }, playerStats: existingPlayerStats, values: {} };
  }

  const lockedPatch = applyTrackerFieldLocksToGameStatePatch({ playerStats: rawPlayerStatsPatch }, lockState);
  const lockedPlayerStatsPatch = extractPlayerStatsPatch(lockedPatch);
  const values: Partial<Record<InventoryTrackerPlayerStatsField, InventoryTrackerRow[]>> = {};
  for (const field of INVENTORY_TRACKER_PLAYER_STATS_FIELDS) {
    const locked = lockedPlayerStatsPatch[field];
    if (Array.isArray(locked)) values[field] = locked as InventoryTrackerRow[];
    else if (rawPlayerStatsPatch[field]) values[field] = rawPlayerStatsPatch[field];
  }

  const changed = Object.entries(values).some(([field, rows]) => {
    const existing = existingPlayerStats[field as keyof PlayerStats];
    return !isDeepStrictEqual(rows, Array.isArray(existing) ? existing : []);
  });
  return {
    changed,
    patch: { playerStats: values },
    playerStats: { ...existingPlayerStats, ...values },
    values,
  };
}

type PersonaTrackerKey = "personaStats" | "personaPools";

function parseSnapshotPersonaRows(raw: unknown): CharacterStat[] {
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? (parsed as CharacterStat[]) : [];
  } catch {
    return [];
  }
}

/** Model rows can change known totals only; bars and RPG pools keep separate definitions. */
function buildPersonaTotalsUpdate(
  input: unknown,
  saved: unknown,
  configured: readonly CharacterStat[],
  enabled: boolean | undefined,
  key: PersonaTrackerKey,
  lockState: GameState | null | undefined,
): unknown[] | undefined {
  // Definitions belong to the card/snapshot. Ignore model additions, removals and definition edits.
  const baseline = resolvePersonaStatBars(saved, configured);
  const rows = Array.isArray(input) ? input : isTrackerRowsUpdate(input) ? (input.updates ?? []) : [];
  const seen = new Set<string>();
  const changes: Array<{ name: string; value: number }> = [];
  for (const row of rows) {
    if (!isNamedTrackerRow(row)) continue;
    const key = personaStatComparableName(row.name);
    if (seen.has(key)) continue;
    seen.add(key);
    const matches = baseline.flatMap((bar, index) => (personaStatComparableName(bar.name) === key ? [index] : []));
    // Duplicate configured names are ambiguous; preserve both rows rather than guessing or deleting one.
    if (matches.length !== 1) continue;
    const index = matches[0]!;
    const bar = baseline[index]!;
    if (!bar || !Number.isFinite(bar.max) || bar.max < 0) continue;
    const value =
      typeof row.value === "number" || (typeof row.value === "string" && row.value.trim()) ? Number(row.value) : NaN;
    if (Number.isFinite(value)) {
      changes.push({ name: bar.name, value: Math.max(0, Math.min(value, bar.max)) });
    }
  }
  if (!(enabled ?? rows.length > 0) || changes.length === 0) return undefined;
  return resolveTrackerGroupUpdate({ updates: changes }, baseline, lockState, key);
}

/** Persona custom rows belong to the chat; replies can only change existing values. */
function buildPersonaCustomFieldsUpdate(
  input: unknown,
  saved: PlayerStats["personaCustomFields"],
  configuredNames: readonly string[],
) {
  const rows = saved ?? (configuredNames.length > 0 ? configuredNames.map((name) => ({ name, value: "" })) : undefined);
  if (!Array.isArray(rows)) return undefined;
  const updates = new Map<string, string>();
  const seen = new Set<string>();
  // An envelope is told apart by its array members, so a field named "updates" or "removed" still updates.
  const entries = !isPlainRecord(input)
    ? []
    : Array.isArray(input.updates) || Array.isArray(input.removed)
      ? Array.isArray(input.updates)
        ? input.updates
        : []
      : Object.entries(input).map(([name, value]) => ({ name, value }));
  const names = new Set(rows.map((row) => normalizeTextForMatch(row.name)));
  for (const entry of entries) {
    if (!isNamedTrackerRow(entry)) continue;
    const name = normalizeTextForMatch(entry.name);
    if (!names.has(name) || seen.has(name)) continue;
    seen.add(name);
    if (typeof entry.value !== "string" && typeof entry.value !== "number" && typeof entry.value !== "boolean")
      continue;
    updates.set(name, String(entry.value));
  }
  return rows.map((row) => {
    const value = updates.get(normalizeTextForMatch(row.name));
    return value === undefined ? row : { ...row, value };
  });
}

export function buildLockedPersonaTrackerPatch({
  stats,
  configuredBars,
  pools,
  configuredPools = [],
  hasPools = false,
  status,
  hasStats,
  hasStatus,
  outfit,
  hasOutfit = false,
  customFields,
  hasCustomFields = false,
  configuredCustomFields = [],
  snapshot,
  lockState,
}: {
  stats: unknown;
  configuredBars: readonly CharacterStat[];
  pools?: unknown;
  configuredPools?: readonly CharacterStat[];
  hasPools?: boolean;
  status: string;
  hasStats?: boolean;
  hasStatus?: boolean;
  outfit?: unknown;
  hasOutfit?: boolean;
  customFields?: unknown;
  hasCustomFields?: boolean;
  configuredCustomFields?: readonly string[];
  snapshot: { personaStats?: unknown; personaPools?: unknown; playerStats?: unknown } | null | undefined;
  lockState: GameState | null | undefined;
}) {
  const rawPatch: Record<string, unknown> = {};
  for (const [key, input, configured, enabled] of [
    ["personaStats", stats, configuredBars, hasStats],
    ["personaPools", pools, configuredPools, hasPools],
  ] as const) {
    const value = buildPersonaTotalsUpdate(input, snapshot?.[key], configured, enabled, key, lockState);
    if (value) rawPatch[key] = value;
  }

  const rawPlayerStatsPatch: Record<string, unknown> = {};
  const existingPlayerStats = parseSnapshotPlayerStats(snapshot);
  if (hasStatus ?? !!status) rawPlayerStatsPatch.status = status;
  if (hasOutfit && typeof outfit === "string") rawPlayerStatsPatch.personaOutfit = outfit.trim();
  if (hasCustomFields) {
    const rows = buildPersonaCustomFieldsUpdate(
      customFields,
      existingPlayerStats.personaCustomFields,
      configuredCustomFields,
    );
    if (rows) rawPlayerStatsPatch.personaCustomFields = rows;
  }
  if (Object.keys(rawPlayerStatsPatch).length > 0) rawPatch.playerStats = rawPlayerStatsPatch;

  const patch = applyTrackerFieldLocksToGameStatePatch(rawPatch, lockState);
  const updates: Record<string, string> = {};

  let totalsChanged = false;
  for (const key of ["personaStats", "personaPools"] as const) {
    const rows = extractPatchArray<CharacterStat>(patch, key, []);
    if (Array.isArray(patch[key]) && !isDeepStrictEqual(rows, parseSnapshotPersonaRows(snapshot?.[key]))) {
      updates[key] = JSON.stringify(rows);
      totalsChanged = true;
    } else {
      delete patch[key];
    }
  }

  const lockedPlayerStatsPatch = extractPlayerStatsPatch(patch);
  for (const key of Object.keys(lockedPlayerStatsPatch)) {
    if (isDeepStrictEqual(lockedPlayerStatsPatch[key], existingPlayerStats[key as keyof PlayerStats])) {
      delete lockedPlayerStatsPatch[key];
    }
  }
  const playerStatsChanged = Object.keys(lockedPlayerStatsPatch).length > 0;
  if (playerStatsChanged) updates.playerStats = JSON.stringify({ ...existingPlayerStats, ...lockedPlayerStatsPatch });
  else delete patch.playerStats;

  return {
    changed: totalsChanged || playerStatsChanged,
    patch,
    updates,
  };
}

export function parseSnapshotPlayerStats(snapshot: { playerStats?: unknown } | null | undefined): PlayerStats {
  const raw = snapshot?.playerStats;
  if (!raw) return createEmptyPlayerStats();
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return isPlainRecord(parsed) ? (parsed as unknown as PlayerStats) : createEmptyPlayerStats();
  } catch {
    return createEmptyPlayerStats();
  }
}

export function resolveProviderTopK(topK: number): number | undefined {
  const normalized = Number.isFinite(topK) ? Math.max(0, Math.trunc(topK)) : 0;
  return normalized > 0 ? normalized : undefined;
}

export function normalizeServiceTier(value: unknown): "flex" | "priority" | null {
  return value === "flex" || value === "priority" ? value : null;
}

export function mergeCustomParameters(
  base: Record<string, unknown> | null | undefined,
  next: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(base ?? {})) {
    if (!isUnsafeCustomParameterKey(key)) merged[key] = value;
  }
  if (!next) return merged;
  for (const [key, value] of Object.entries(next)) {
    if (isUnsafeCustomParameterKey(key)) continue;
    if (value === undefined) continue;
    const current = merged[key];
    if (isPlainRecord(current) && isPlainRecord(value)) {
      merged[key] = mergeCustomParameters(current, value);
    } else {
      merged[key] = value;
    }
  }
  return merged;
}

function isUnsafeCustomParameterKey(key: string): boolean {
  return key === "__proto__" || key === "constructor" || key === "prototype";
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    normalized.push(trimmed);
  }
  return normalized;
}

export function resolveKnowledgeSourceLorebookIds(args: {
  settings: Record<string, unknown> | null | undefined;
  chatActiveLorebookIds: unknown;
}): { sourceLorebookIds: string[]; source: "manual" | "chat_active" | "none" } {
  const manualIds = normalizeStringArray(args.settings?.sourceLorebookIds);
  if (manualIds.length > 0) {
    return { sourceLorebookIds: manualIds, source: "manual" };
  }

  if (args.settings?.useChatActiveLorebooks === false) {
    return { sourceLorebookIds: [], source: "none" };
  }

  const chatActiveIds = normalizeStringArray(args.chatActiveLorebookIds);
  return {
    sourceLorebookIds: chatActiveIds,
    source: chatActiveIds.length > 0 ? "chat_active" : "none",
  };
}

/** Find last message index matching a role (or predicate). Returns -1 if not found. */
export function findLastIndex(messages: SimpleMessage[], role: string): number {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role === role) return i;
  }
  return -1;
}

function isLastMessagePromptBlock(content: unknown): boolean {
  if (typeof content !== "string") return false;
  const trimmed = content.trim();
  const lowerContent = trimmed.toLowerCase();
  if (lowerContent.startsWith("<last_message>") || lowerContent.endsWith("</last_message>")) return true;
  const firstNewline = trimmed.indexOf("\n");
  return isLastMessageHeadingLine(firstNewline >= 0 ? trimmed.slice(0, firstNewline) : trimmed);
}

function isLastMessageHeadingLine(line: string): boolean {
  const heading = line.trim();
  if (!heading.startsWith("##") || !/\s/u.test(heading[2] ?? "")) return false;
  return heading.slice(2).trim().toLowerCase() === "last message";
}

function stripBoundaryLastMessageWrapper(content: string): string {
  let stripped = content.trim();
  if (stripped.toLowerCase().startsWith("<last_message>")) {
    stripped = stripped.slice("<last_message>".length).trimStart();
  }
  if (stripped.toLowerCase().endsWith("</last_message>")) {
    stripped = stripped.slice(0, -"</last_message>".length).trimEnd();
  }
  const firstNewline = stripped.indexOf("\n");
  const firstLine = firstNewline >= 0 ? stripped.slice(0, firstNewline) : stripped;
  if (isLastMessageHeadingLine(firstLine)) {
    stripped = firstNewline >= 0 ? stripped.slice(firstNewline + 1) : "";
  }
  return stripped.trim();
}

/** The history wrapper (Chat History, or Recent History in a split history) whose closing tag ends `content`. */
function boundaryHistoryCloseTag(content: string): string | null {
  const trimmed = content.trimEnd().toLowerCase();
  return ["</chat_history>", "</recent_history>"].find((closingTag) => trimmed.endsWith(closingTag)) ?? null;
}

function stripBoundaryHistoryClose(content: string, closingTag: string): string {
  return content.trimEnd().slice(0, -closingTag.length).trimEnd();
}

function appendBoundaryHistoryClose(content: string, closingTag: string): string {
  return `${content.trimEnd()}\n${closingTag}`;
}

export function dedupeLastMessageWrappers<T extends { content: string }>(messages: T[]): void {
  const lastMessageIndexes: number[] = [];
  for (let i = 0; i < messages.length; i++) {
    if (isLastMessagePromptBlock(messages[i]!.content)) {
      lastMessageIndexes.push(i);
    }
  }
  if (lastMessageIndexes.length <= 1) return;

  const keepIndex = lastMessageIndexes[lastMessageIndexes.length - 1]!;
  for (const index of lastMessageIndexes) {
    if (index === keepIndex) continue;
    let content = stripBoundaryLastMessageWrapper(messages[index]!.content);
    const previousMessage = messages[index - 1];
    const closingTag = previousMessage ? boundaryHistoryCloseTag(previousMessage.content) : null;
    if (previousMessage && closingTag) {
      messages[index - 1] = {
        ...previousMessage,
        content: stripBoundaryHistoryClose(previousMessage.content, closingTag),
      };
      content = appendBoundaryHistoryClose(content, closingTag);
    }
    messages[index] = {
      ...messages[index]!,
      content,
    };
  }
}

/** Tracker context is injected outside chat history, directly before the latest history/last-message block. */
export function findTrackerContextInsertIndex(
  messages: Array<{ role: "system" | "user" | "assistant"; content?: string; contextKind?: string }>,
): number {
  let latestHistoryIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.contextKind === "history") {
      latestHistoryIndex = i;
      break;
    }
  }

  let latestLastMessageBlockIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (isLastMessagePromptBlock(messages[i]!.content)) {
      latestLastMessageBlockIndex = i;
      break;
    }
  }

  if (latestLastMessageBlockIndex >= 0 && latestLastMessageBlockIndex > latestHistoryIndex) {
    return latestLastMessageBlockIndex;
  }
  if (latestHistoryIndex >= 0) {
    return latestHistoryIndex;
  }
  if (latestLastMessageBlockIndex >= 0) {
    return latestLastMessageBlockIndex;
  }

  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.role === "user") return i;
  }

  return messages.length;
}

type PromptRoleMessage = ChatMessage & {
  characterId?: string | null;
};

function clonePromptRoleMessage<T extends PromptRoleMessage>(message: T): T {
  return {
    ...message,
    ...(message.images ? { images: [...message.images] } : {}),
    ...(message.files ? { files: message.files.map((file) => ({ ...file })) } : {}),
    ...(message.media ? { media: message.media.map((media) => ({ ...media })) } : {}),
    ...(message.providerMetadata ? { providerMetadata: { ...message.providerMetadata } } : {}),
  };
}

const isPersonTurn = (message: PromptRoleMessage) =>
  message.role === "user" &&
  !message.scopedToUserRole &&
  (message.contextKind === "history" || !!message.holdsPersonTurn);

function appendPromptMessageContent(target: PromptRoleMessage, source: PromptRoleMessage) {
  // Individual group scoping sends other characters' replies with the user role, so strict formatting can merge one
  // with the person's turn, and a post-history section can be appended to it. The merged message stays the person's
  // turn and remembers where the other replies are: context fitting may shorten those, never the person's own words.
  const sourceStart = target.content.length + 2;
  const scopedParts = [
    ...(target.scopedToUserRole ? [{ start: 0, text: target.content }] : (target.scopedParts ?? [])),
    ...(source.scopedToUserRole
      ? [{ start: sourceStart, text: source.content }]
      : (source.scopedParts ?? []).map((part) => ({ ...part, start: part.start + sourceStart }))),
  ];
  const holdsPersonTurn = isPersonTurn(target) || isPersonTurn(source);
  // Another speaker's reply with only a post-history section appended stays that speaker's reply.
  if (holdsPersonTurn) {
    delete target.scopedToUserRole;
    target.holdsPersonTurn = true;
    if (scopedParts.length) target.scopedParts = scopedParts;
  }
  target.content = `${target.content}\n\n${source.content}`;
  if (target.contextKind !== source.contextKind) {
    delete target.contextKind;
  }
  if (source.images?.length) {
    target.images = [...(target.images ?? []), ...source.images];
  }
  if (source.files?.length) {
    target.files = [...(target.files ?? []), ...source.files.map((file) => ({ ...file }))];
  }
  if (source.media?.length) target.media = [...(target.media ?? []), ...source.media];
  if (source.providerMetadata) {
    target.providerMetadata = {
      ...(target.providerMetadata ?? {}),
      ...source.providerMetadata,
    };
  }
}

/**
 * Provider-safe role normalization for strict prompt presets ("Apply").
 *
 * System blocks before chat history stay as provider system messages. Once conversation turns have started, a later
 * system block (Post-History, a depth injection, a preset section placed inside the history) joins the message it
 * landed after, whether that is the user's or the AI's (owner's call, Dec 1: before, it always became or joined a
 * user message, so a depth prompt 4 deep was glued into the previous user turn). The request then stays
 * system/user/assistant/... without making post-history preset sections removable during context fitting.
 * A block gets its own user turn in place instead when there is nothing it can join: after a tool exchange, an AI
 * turn carrying reasoning signatures, or the end of the cached older history (Recent History split), whose text must
 * stay the same from turn to turn. History-context system messages (chat events) are already positioned in the
 * transcript, so they become user messages in place.
 */
export function appendNonLeadingSystemMessagesToLastUser<T extends PromptRoleMessage>(messages: T[]): T[] {
  const result: T[] = [];
  let pastLeadingSystem = false;
  // The last message of the older history part (Recent History) keeps its own text: a block between the parts is
  // never joined onto it.
  let lastPast = -1;
  messages.forEach((message, index) => {
    if (message.historyPart === "past") lastPast = index;
  });
  let lastPastClone: T | undefined;

  for (const [index, message] of messages.entries()) {
    const cloned = clonePromptRoleMessage(message);
    if (index === lastPast) lastPastClone = cloned;
    if (!pastLeadingSystem) {
      if (cloned.role !== "system") pastLeadingSystem = true;
      result.push(cloned);
      continue;
    }

    if (cloned.role === "system") {
      const converted = { ...cloned, role: "user" as const };
      const landedOn = result.at(-1);
      const canJoin =
        cloned.contextKind !== "history" &&
        !!landedOn &&
        (landedOn.role === "user" || landedOn.role === "assistant") &&
        !landedOn.tool_calls?.length &&
        !(landedOn.role === "assistant" && landedOn.providerMetadata) &&
        landedOn.historyCacheBreakpoint !== true &&
        landedOn !== lastPastClone;
      if (canJoin) appendPromptMessageContent(landedOn!, converted);
      else result.push(converted as T);
      continue;
    }

    result.push(cloned);
  }

  return result;
}

/**
 * Format only audience-filtered, context-fitted messages, preserving live tool exchanges. A prompt that `endsOnPrefill`
 * keeps its final Assistant Prefill turn out of a Single User Message, so the request still ends on it. Apply still
 * joins it to an assistant reply right before it: roles must alternate, and a chat template such as llama.cpp's refuses
 * two assistant turns at the end.
 */
/**
 * Whether same-role formatting must keep the end of the older history part (Recent History) a turn of its own: when
 * the connection caches, or the fallback that answers when it fails does. The send path and Peek use this one rule, so
 * Peek shows the turns that are sent.
 */
export function keepsHistoryCacheBoundary(
  connection: { enableCaching?: unknown } | null | undefined,
  fallback: { enableCaching?: unknown } | null | undefined,
): boolean {
  return connection?.enableCaching === "true" || fallback?.enableCaching === "true";
}

export function postProcessMessages(
  messages: ChatMessage[],
  parameters: Pick<StoredGenerationParameters, "strictRoleFormatting" | "singleUserMessage"> = {},
  endsOnPrefill = false,
  options: { keepHistoryCacheBoundary?: boolean } = {},
): ChatMessage[] {
  const single = parameters.singleUserMessage === true;
  const prefill = endsOnPrefill && single ? messages.at(-1) : undefined;
  if (prefill?.role === "assistant") {
    return [...postProcessMessages(messages.slice(0, -1), parameters, false, options), clonePromptRoleMessage(prefill)];
  }
  const apply = parameters.strictRoleFormatting !== false && !single;
  const source = apply ? appendNonLeadingSystemMessagesToLastUser(messages) : messages;
  const result: ChatMessage[] = [];
  let leadingSystem = true;
  for (const original of source) {
    if (!hasProviderMessagePayload(original) && !original.media?.length) continue;
    const message = clonePromptRoleMessage(original);
    if (message.role !== "system") leadingSystem = false;
    const protocolMessage = message.role === "tool" || !!message.tool_calls?.length;
    if (single && !leadingSystem && !protocolMessage) {
      message.content = `[${message.role.toUpperCase()}]\n${message.content}`;
      message.role = "user";
      // Provider reasoning signatures belong to assistant turns, not a user transcript.
      delete message.providerMetadata;
    }
    const previous = result.at(-1);
    if (previous && leadingSystem && startsSummaryCacheSegment(previous, message)) {
      previous.content = endBeforeSummaryCacheSegment(previous.content);
      result.push(message);
      continue;
    }
    const canMerge =
      previous &&
      previous.role === message.role &&
      !protocolMessage &&
      !previous.tool_calls?.length &&
      !(message.role === "assistant" && (previous.providerMetadata || message.providerMetadata)) &&
      // A caching connection keeps the end of the older history part (Recent History) a turn of its own, so the cache
      // breakpoint there still covers only text that is the same next turn.
      // Single User Message still folds everything into one turn.
      !(options.keepHistoryCacheBoundary && apply && previous.historyCacheBreakpoint);
    if (canMerge && (leadingSystem || apply || single)) {
      appendPromptMessageContent(previous, message);
      // The merged turn now ends where this message ended.
      if (message.historyCacheBreakpoint) previous.historyCacheBreakpoint = true;
      else delete previous.historyCacheBreakpoint;
    } else {
      result.push(message);
    }
  }
  return result;
}

export function isMessageHiddenFromAI(message: { extra?: unknown }): boolean {
  return parseExtra(message.extra).hiddenFromAI === true;
}

export function getMessageHiddenFromAICharacterIds(message: { extra?: unknown }): string[] {
  const value = parseExtra(message.extra).hiddenFromAICharacterIds;
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

export function getMessageConversationStartCharacterIds(message: { extra?: unknown }): string[] {
  const value = parseExtra(message.extra).conversationStartForCharacterIds;
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

export function isMessageHiddenFromAIForCharacter(
  message: { extra?: unknown },
  characterId: string | null | undefined,
): boolean {
  if (isMessageHiddenFromAI(message)) return true;
  return typeof characterId === "string" && getMessageHiddenFromAICharacterIds(message).includes(characterId);
}

export function isRoleplaySummaryMode(chatMode: string): boolean {
  return chatMode === "roleplay";
}

/**
 * The chat's drop step as generation uses it: Advanced Memory Recall sizes the history by scenes and ignores a
 * saved step (its control is hidden then), so summary hiding and Memory Recall storing must ignore it too.
 */
export function chatHistoryDropStep(chatMeta: Record<string, unknown>, chatMode = "roleplay"): number {
  if (
    (chatMode === "roleplay" || chatMode === "game") &&
    normalizeAdvancedMemorySettings(chatMeta.advancedMemory).enabled
  )
    return 1;
  return normalizeHistoryDropStep(chatMeta.historyDropStep);
}

/**
 * Resolve the roleplay summary tail (how many recent messages stay visible when
 * the auto-summary hides the rest) from the chat's `summaryTailMessages` value.
 * `DEFAULT` only when the value is genuinely unset; an explicit `MIN` (0) means
 * "hide the whole batch". A present-but-invalid value (NaN, negative) fails
 * closed to `MIN` so corrupt metadata hides more rather than silently leaking
 * extra context. There is intentionally no upper cap.
 */
export function resolveRoleplaySummaryTail(value: unknown): number {
  return normalizeSummaryTailMessages(value);
}

/**
 * Compute which summarized message IDs the roleplay rolling summary should hide,
 * protecting the most-recent `tail` *visible* messages so recent context stays
 * in the prompt. Pure: `messages` must be chat-ordered (ascending). Returns the
 * subset of `entryMessageIds` that is not in the protected tail.
 */
export function computeSummaryHideIds(args: {
  messages: Array<{ id: string; extra?: unknown }>;
  entryMessageIds: string[];
  tail: number;
  /** "Drop Old Messages in Steps": the tail ends at the newest message these cover (see `summaryTailIds`). */
  steppedTailCovered?: ReadonlySet<string>;
}): string[] {
  const { messages, entryMessageIds, tail } = args;
  if (entryMessageIds.length === 0) return [];
  const tailIdSet = summaryTailIds(messages, tail, args.steppedTailCovered);
  const entryIdSet = new Set(entryMessageIds);
  return messages
    .filter((message) => entryIdSet.has(message.id) && !tailIdSet.has(message.id))
    .map((message) => message.id);
}

/**
 * The ids of the newest `tail` visible messages, which "Hide summarised messages" keeps word for word. With
 * `steppedCovered` ("Drop Old Messages in Steps" on), the tail counts back from the newest visible message those ids
 * cover and keeps every message after it, as `capSummarizedHistory` does, so a save never hides what the prompt keeps.
 */
function summaryTailIds(
  messages: ReadonlyArray<{ id: string; extra?: unknown }>,
  tail: number,
  steppedCovered?: ReadonlySet<string>,
): Set<string> {
  const { MIN } = SUMMARY_TAIL_MESSAGES;
  const clampedTail = Number.isFinite(tail) ? Math.max(MIN, Math.floor(tail)) : MIN;
  const visible = messages.filter((message) => !isMessageHiddenFromAI(message));
  if (steppedCovered) {
    let newestCovered = -1;
    visible.forEach((message, index) => {
      if (steppedCovered.has(message.id)) newestCovered = index;
    });
    if (newestCovered >= 0) {
      return new Set(visible.slice(Math.max(0, newestCovered + 1 - clampedTail)).map((message) => message.id));
    }
  }
  if (clampedTail <= 0) return new Set();
  return new Set(visible.slice(-clampedTail).map((message) => message.id));
}

/** Every message an enabled summary entry covers, plus `extra` (a summary being saved). */
export function enabledSummaryCoverage(
  entries: readonly ChatSummaryEntry[],
  extra: readonly string[] = [],
): Set<string> {
  return new Set([...entries.filter((entry) => entry.enabled).flatMap((entry) => entry.messageIds ?? []), ...extra]);
}

/**
 * For each summary entry, the chat-ordered ids of its messages that "Hide summarised messages" should hide:
 * an enabled entry's messages outside the recent tail. `skipShown` also leaves out messages that are
 * already hidden or that the user showed again by hand, which a save's catch-up must never hide again.
 */
export function summaryEntryHideCandidates(args: {
  messages: ReadonlyArray<{ id: string; extra?: unknown }>;
  entries: readonly ChatSummaryEntry[];
  tail: number;
  skipShown?: boolean;
  /** "Drop Old Messages in Steps": the tail ends at the newest message these cover (see `summaryTailIds`). */
  steppedTailCovered?: ReadonlySet<string>;
}): string[][] {
  const tailIdSet = summaryTailIds(args.messages, args.tail, args.steppedTailCovered);
  const byId = new Map(args.messages.map((message, index) => [message.id, { message, index }]));
  return args.entries.map((entry) => {
    if (!entry.enabled || !entry.messageIds?.length) return [];
    return Array.from(new Set(entry.messageIds))
      .filter((id) => {
        const found = byId.get(id);
        if (!found || tailIdSet.has(id)) return false;
        if (!args.skipShown) return true;
        return !isMessageHiddenFromAI(found.message) && parseExtra(found.message.extra).visibilityManual !== true;
      })
      .sort((left, right) => byId.get(left)!.index - byId.get(right)!.index);
  });
}

/**
 * Record which entry hid each flipped message: the first entry (in order) whose candidates name it owns
 * it in `hiddenMessageIds`, so deleting or turning off that entry shows it again. Entries that own nothing
 * new are returned unchanged.
 */
/**
 * A by-hand "Hide from AI" makes the hide the user's: the messages leave every summary's `hiddenMessageIds`, so
 * deleting a summary or turning hiding off no longer shows them. Returns null when no summary owned any of them.
 * Only for the global flag; a per-character choice leaves the summary's hide alone.
 */
export function releaseSummaryHideOwnership(
  entries: readonly ChatSummaryEntry[],
  messageIds: Iterable<string>,
  now: string,
): ChatSummaryEntry[] | null {
  const ids = new Set(messageIds);
  let changed = false;
  const next = entries.map((entry) => {
    if (!entry.hiddenMessageIds?.some((id) => ids.has(id))) return entry;
    changed = true;
    return { ...entry, hiddenMessageIds: entry.hiddenMessageIds.filter((id) => !ids.has(id)), updatedAt: now };
  });
  return changed ? next : null;
}

export function claimHiddenSummaryMessages(
  entries: readonly ChatSummaryEntry[],
  candidatesByEntry: readonly string[][],
  flippedIds: readonly string[],
  now: string,
): ChatSummaryEntry[] {
  const unclaimed = new Set(flippedIds);
  return entries.map((entry, index) => {
    const newlyOwned = (candidatesByEntry[index] ?? []).filter((id) => unclaimed.delete(id));
    if (newlyOwned.length === 0) return entry;
    return {
      ...entry,
      hiddenMessageIds: Array.from(new Set([...(entry.hiddenMessageIds ?? []), ...newlyOwned])),
      updatedAt: now,
    };
  });
}

/**
 * What a new summary entry hides when "Hide summarised messages" is on: its own messages outside the recent
 * tail (`entryHideIds`), plus older summarized messages that have since aged out of the tail
 * (`reclaimByEntry`, per existing entry). Without the catch-up, a message that was in the tail when its
 * summary was written stayed visible for good, because hiding only ran when a summary covering it was saved.
 * Messages the user showed again by hand stay shown.
 */
export function planSummaryEntryHiding(args: {
  messages: ReadonlyArray<{ id: string; extra?: unknown }>;
  entries: readonly ChatSummaryEntry[];
  entryMessageIds: readonly string[];
  tail: number;
  /** The chat's `historyDropStep`: with steps on, the tail ends at the newest summarised message. */
  historyDropStep?: unknown;
}): { entryHideIds: string[]; reclaimByEntry: string[][]; allIds: string[] } {
  const steppedTailCovered =
    normalizeHistoryDropStep(args.historyDropStep) > 1
      ? enabledSummaryCoverage(args.entries, args.entryMessageIds)
      : undefined;
  const entryHideIds = computeSummaryHideIds({
    messages: [...args.messages],
    entryMessageIds: [...args.entryMessageIds],
    tail: args.tail,
    steppedTailCovered,
  });
  const taken = new Set(entryHideIds);
  const reclaimByEntry = summaryEntryHideCandidates({
    messages: args.messages,
    entries: args.entries,
    tail: args.tail,
    skipShown: true,
    steppedTailCovered,
  }).map((ids) => ids.filter((id) => !taken.has(id)));
  return { entryHideIds, reclaimByEntry, allIds: Array.from(new Set([...entryHideIds, ...reclaimByEntry.flat()])) };
}

/**
 * After a new entry is saved, let the entries that existed when `plan` was made own the aged-out messages
 * the save hid for them (`flippedIds` is everything the save hid). Matched by entry id, since the saved
 * list may have changed in between.
 */
export function claimReclaimedSummaryHiding(
  entries: readonly ChatSummaryEntry[],
  plannedEntries: readonly ChatSummaryEntry[],
  plan: { entryHideIds: string[]; reclaimByEntry: string[][] },
  flippedIds: readonly string[],
  now: string,
): ChatSummaryEntry[] {
  const reclaimById = new Map(plannedEntries.map((entry, index) => [entry.id, plan.reclaimByEntry[index] ?? []]));
  const entryHideIds = new Set(plan.entryHideIds);
  return claimHiddenSummaryMessages(
    entries,
    entries.map((entry) => reclaimById.get(entry.id) ?? []),
    flippedIds.filter((id) => !entryHideIds.has(id)),
    now,
  );
}

/**
 * Hold a roleplay chat's summarized history to its recent message tail (#8831). With "Hide summarised
 * messages" on, a message an enabled summary entry covers is sent only while it is among the newest `tail`
 * messages; the summary carries the older ones. Hiding runs only when a summary is written, so without this
 * every message sent since then stretched the tail. A covered message the user showed again by hand stays.
 * An older message no entry covers yet stays too, since leaving it out would lose it, and counts as `backlog`;
 * one only a turned-off entry covers is sent on purpose, like Backfill Summary treats it, so it does not count.
 * Only an entry every prompt keeps covers a message here: a swipe leaves out the summary of the reply it
 * replaces (`excludeMessageIds`, the same ids the prompt's summary gets), and semantic retrieval can leave out
 * older entries, so their messages are sent word for word instead of being in neither form.
 * Pure: `messages` must be the chat-ordered history the model may see, without hidden messages.
 */
/**
 * Estimate the conservative token budget available for verbatim chat history when selecting
 * Roleplay summaries before final prompt assembly. Applies preset, connection, and chat overrides
 * in precedence order and subtracts any extra reserved tokens (such as an ephemeral dry-run turn).
 */
export function resolveSummaryHistoryBudgetTokens(args: {
  policy: ModelAccessPolicy;
  baseMaxTokens: number;
  parameterLayers: ReadonlyArray<Record<string, unknown> | null | undefined>;
  extraReserveTokens?: number;
}): number | undefined {
  let effectiveMaxContext = args.policy.effectiveMaxContext;
  let effectiveMaxTokens = args.baseMaxTokens;
  for (const layer of args.parameterLayers) {
    if (!layer) continue;
    if (typeof layer.maxTokens === "number" && Number.isFinite(layer.maxTokens) && layer.maxTokens > 0) {
      effectiveMaxTokens = layer.maxTokens;
    }
    effectiveMaxContext = mergeModelContextLimit(
      args.policy,
      effectiveMaxContext,
      resolveStoredModelContextLimit(args.policy, layer),
    );
  }
  if (typeof effectiveMaxContext !== "number" || !Number.isFinite(effectiveMaxContext)) return undefined;
  const extraReserve =
    typeof args.extraReserveTokens === "number" && Number.isFinite(args.extraReserveTokens)
      ? Math.max(0, args.extraReserveTokens)
      : 0;
  return Math.max(0, Math.floor((effectiveMaxContext - effectiveMaxTokens - extraReserve) * 0.75));
}

export function capSummarizedHistory<T extends { id: string; extra?: unknown }>(
  messages: T[],
  chatMeta: Record<string, unknown>,
  options: { excludeMessageIds?: readonly string[]; allMessages?: ReadonlyArray<{ id: string }> } = {},
): { messages: T[]; backlog: number } {
  if (chatMeta.hideSummarisedMessages !== true) return { messages, backlog: 0 };
  const entries = normalizeChatSummaryEntries(chatMeta.summaryEntries);
  const hasEnabledCoverage = entries.some((entry) => entry.enabled && (entry.messageIds?.length ?? 0) > 0);
  if (!hasEnabledCoverage) return { messages, backlog: 0 };
  const historyContext = buildRoleplaySummaryHistoryContext({
    allMessages: options.allMessages ?? messages,
    visibleMessages: messages,
    chatMetadata: chatMeta,
  });
  const covered = new Set(
    summaryEntriesAlwaysInPrompt(chatMeta, options.excludeMessageIds, historyContext).flatMap(
      (entry) => entry.messageIds ?? [],
    ),
  );
  const summarized = new Set(entries.flatMap((entry) => entry.messageIds ?? []));
  const tail = resolveRoleplaySummaryTail(chatMeta.summaryTailMessages);
  // With "Drop in steps of" on, the tail is counted back from the newest message a summary covers, not from
  // the newest message: summarised messages then leave only on the turn a new summary is saved, the turn the
  // Past Events block changes anyway, and the history start holds still in between.
  const plainCut = messages.length - tail;
  let cut = plainCut;
  if (chatHistoryDropStep(chatMeta) > 1) {
    let newestCovered = -1;
    messages.forEach((message, index) => {
      if (covered.has(message.id)) newestCovered = index;
    });
    cut = newestCovered + 1 - tail;
  }
  let backlog = 0;
  const kept = messages.filter((message, index) => {
    // The backlog (unsummarised messages past the tail) does not depend on where steps put the cut.
    if (index < plainCut && !covered.has(message.id) && !summarized.has(message.id)) backlog++;
    if (index >= cut) return true;
    if (covered.has(message.id)) return parseExtra(message.extra).visibilityManual === true;
    return true;
  });
  return { messages: kept, backlog };
}

/**
 * "Leave stored messages out of Chat History" for Lorebook Keeper and Long-term memory: a message one of them has
 * already stored (`storedThroughIds`, each the newest message that memory covers) leaves the prompt, except the
 * newest `tail` messages; the memory still holds it. With "Drop in steps of" the retired part grows a whole step
 * at a time, so the history start holds still between steps. A message the user showed again by hand stays.
 * Pure: `messages` must be the chat-ordered history the model may see; `allMessages` the whole chat in order.
 */
export function retireStoredHistory<T extends { id: string; extra?: unknown }>(
  messages: T[],
  allMessages: ReadonlyArray<{ id: string }>,
  storedThroughIds: ReadonlyArray<string | null>,
  options: { tail: number; step: number },
): T[] {
  let storedThrough = -1;
  for (const id of storedThroughIds) {
    if (!id) continue;
    storedThrough = Math.max(
      storedThrough,
      allMessages.findIndex((message) => message.id === id),
    );
  }
  if (storedThrough < 0) return messages;
  const stored = new Set(allMessages.slice(0, storedThrough + 1).map((message) => message.id));
  let storedPrefix = 0;
  while (storedPrefix < messages.length && stored.has(messages[storedPrefix]!.id)) storedPrefix++;
  const step = normalizeHistoryDropStep(options.step);
  const limit = Math.min(storedPrefix, Math.max(0, messages.length - Math.max(0, Math.floor(options.tail))));
  const cut = Math.floor(limit / step) * step;
  if (cut <= 0) return messages;
  return messages.filter((message, index) => index >= cut || parseExtra(message.extra).visibilityManual === true);
}

/** Chat settings for "Leave stored messages out of Chat History" (Lorebook Keeper and Long-term memory). */
export const RETIRE_STORED_TAIL = { MIN: 0, DEFAULT: 10 } as const;

/**
 * The newest message each memory the chat turned "Leave stored messages out of Chat History" on for has stored:
 * Lorebook Keeper's last successful run, and Long-term memory's own answer. Empty when none applies.
 */
export async function resolveStoredThroughIds(args: {
  chatId: string;
  chatMeta: Record<string, unknown>;
  agentsStore: {
    getLastSuccessfulRunByType(type: string, chatId: string): Promise<{ messageId?: string | null } | null | undefined>;
  };
  longTermMemoryStoredThrough: (chatId: string) => Promise<string | null>;
}): Promise<string[]> {
  const active = (id: string) =>
    args.chatMeta.enableAgents === true &&
    Array.isArray(args.chatMeta.activeAgentIds) &&
    args.chatMeta.activeAgentIds.includes(id);
  const ids: string[] = [];
  if (args.chatMeta.lorebookKeeperRetireStored === true && active("lorebook-keeper")) {
    const run = await args.agentsStore.getLastSuccessfulRunByType("lorebook-keeper", args.chatId);
    if (run?.messageId) ids.push(run.messageId);
  }
  if (args.chatMeta.longTermMemoryRetireStored === true && active("long-term-memory")) {
    const id = await args.longTermMemoryStoredThrough(args.chatId);
    if (id) ids.push(id);
  }
  return ids;
}

/** The newest messages "Leave stored messages out of Chat History" keeps word for word. */
export function resolveRetireStoredTail(value: unknown): number {
  if (value === undefined || value === null) return RETIRE_STORED_TAIL.DEFAULT;
  const parsed = Math.floor(Number(value));
  return Number.isFinite(parsed) && parsed >= RETIRE_STORED_TAIL.MIN ? parsed : RETIRE_STORED_TAIL.DEFAULT;
}

/**
 * Whether `next` changes which summarised messages are hidden: "Hide summarised messages" turns on or off, or,
 * while it stays on, steps turn on or off (the tail then counts back from a different message).
 */
export function summaryHidingChanges(current: Record<string, unknown>, next: Record<string, unknown>): boolean {
  const hide = next.hideSummarisedMessages === true;
  if ((current.hideSummarisedMessages === true) !== hide) return true;
  return hide && chatHistoryDropStep(current) > 1 !== chatHistoryDropStep(next) > 1;
}

/**
 * Hide or show a chat's summarised messages when `next` turns "Hide summarised messages" on or off
 * compared with `current`, or turns steps on or off while it stays on (the hidden set is then worked out again). Turning it on hides each enabled entry's messages, except the recent tail,
 * and records them in the entry's `hiddenMessageIds`; turning it off shows only those again. Returns
 * the summary keys to save with `next`, or nothing when the setting does not change. The caller holds
 * the chat's metadata queue and saves the result in the same write.
 */
export async function summaryHidingPatch(
  storage: {
    listMessages(chatId: string): Promise<Array<{ id: string; extra?: unknown }>>;
    bulkSetHiddenFromAI(chatId: string, messageIds: string[], hidden: boolean): Promise<string[]>;
  },
  chatId: string,
  current: Record<string, unknown>,
  next: Record<string, unknown>,
): Promise<{ summaryEntries?: ChatSummaryEntry[]; summary?: string | null }> {
  if (!summaryHidingChanges(current, next)) return {};
  const hide = next.hideSummarisedMessages === true;

  let entries = normalizeChatSummaryEntries(next.summaryEntries, {
    legacySummary: typeof next.summary === "string" ? next.summary : null,
  });
  const now = new Date().toISOString();
  let nextEntries: ChatSummaryEntry[];

  // Steps changed while hiding stays on: show what the summaries hid, then hide again with the new tail. Messages the
  // user showed or hid by hand keep their choice.
  const recompute = hide && current.hideSummarisedMessages === true;
  if (recompute) entries = await showSummaryHiddenMessages(storage, chatId, entries, now);
  if (hide) {
    const allMessages = await storage.listMessages(chatId);
    const eligibleByEntry = summaryEntryHideCandidates({
      messages: allMessages,
      entries,
      tail: resolveRoleplaySummaryTail(next.summaryTailMessages),
      steppedTailCovered: chatHistoryDropStep(next) > 1 ? enabledSummaryCoverage(entries) : undefined,
      skipShown: recompute,
    });
    const allEligibleIds = Array.from(new Set(eligibleByEntry.flat()));
    const flippedIds = allEligibleIds.length > 0 ? await storage.bulkSetHiddenFromAI(chatId, allEligibleIds, true) : [];
    nextEntries = claimHiddenSummaryMessages(entries, eligibleByEntry, flippedIds, now);
  } else {
    nextEntries = await showSummaryHiddenMessages(storage, chatId, entries, now);
  }

  return { summaryEntries: nextEntries, summary: compileChatSummaryEntries(nextEntries) };
}

/** Show again only the messages the summaries hid, and forget them on the entries. */
async function showSummaryHiddenMessages(
  storage: { bulkSetHiddenFromAI(chatId: string, messageIds: string[], hidden: boolean): Promise<string[]> },
  chatId: string,
  entries: ChatSummaryEntry[],
  now: string,
): Promise<ChatSummaryEntry[]> {
  const summaryOwnedHiddenIds = Array.from(new Set(entries.flatMap((entry) => entry.hiddenMessageIds ?? [])));
  if (summaryOwnedHiddenIds.length > 0) {
    await storage.bulkSetHiddenFromAI(chatId, summaryOwnedHiddenIds, false);
  }
  return entries.map((entry) => {
    if (!entry.hiddenMessageIds?.length) return entry;
    const { hiddenMessageIds: _hiddenMessageIds, ...rest } = entry;
    return { ...rest, updatedAt: now };
  });
}

/** Return the one-based range covered by selected messages in the full chat order. */
export function computeSummaryMessageRange(
  allMessages: readonly { id: string }[],
  selectedMessages: readonly { id: string }[],
): { startIndex: number; endIndex: number } | null {
  const messageIndexes = new Map(allMessages.map((message, index) => [message.id, index + 1]));
  const selectedIndexes = selectedMessages
    .map((message) => messageIndexes.get(message.id))
    .filter((index): index is number => index !== undefined);
  if (selectedIndexes.length === 0) return null;
  return {
    startIndex: Math.min(...selectedIndexes),
    endIndex: Math.max(...selectedIndexes),
  };
}

/**
 * Resolve a summary range between two zero-based chat positions (either order, -1 when a message was not
 * found) to the messages it covers, skipping hidden-from-AI ones, plus its one-based range for the entry.
 * Returns an error (with a stable code for the client) instead when the range is unusable or every message in it
 * is hidden.
 */
export function selectSummaryRangeMessages<T extends { id: string; extra?: unknown }>(
  allMessages: T[],
  startIndex: number,
  endIndex: number,
):
  | { messages: T[]; rangeStartIndex: number; rangeEndIndex: number }
  | { error: string; code: "notFound" | "outside" | "tooLarge" | "hidden" } {
  if (startIndex === -1 || endIndex === -1) {
    return { error: "Summary range messages were not found in this chat", code: "notFound" };
  }
  if (startIndex < 0 || endIndex < 0 || startIndex >= allMessages.length || endIndex >= allMessages.length) {
    return { error: "Summary range is outside this chat's message history", code: "outside" };
  }
  const from = Math.min(startIndex, endIndex);
  const to = Math.max(startIndex, endIndex);
  if (to - from + 1 > 500) {
    return { error: "Summary ranges cannot include more than 500 messages", code: "tooLarge" };
  }
  const messages = allMessages.slice(from, to + 1).filter((message) => !isMessageHiddenFromAI(message));
  if (messages.length === 0) {
    return { error: "No non-hidden messages available for the requested summary range", code: "hidden" };
  }
  return { messages, rangeStartIndex: from + 1, rangeEndIndex: to + 1 };
}

/**
 * Select the messages a non-range rolling summary should cover. Normally the most
 * recent `contextSize` *visible* messages (the historical `visible.slice(-contextSize)`
 * behavior). When a previous summary has already hidden earlier messages, the window is
 * extended back to that summary's hidden boundary, so a protected tail that has drifted
 * beyond the last `contextSize` visible messages is re-summarized and hidden on this run
 * instead of staying visible forever and accumulating (#2879). Because each entry's hide
 * window is `entryMessageIds` minus the tail, the LLM-facing batch and the hide set share
 * this selection; extending it is what lets a stranded tail be reclaimed.
 *
 * The boundary is identified ONLY by messages a live summary entry actually summarized
 * (its `messageIds` / `hiddenMessageIds`) — NOT by the bare `hiddenFromAI` flag. That
 * flag is ambiguous: the user's manual "Hide from AI" toggle writes the same flag, so
 * keying off it would let a stray manual hide on an early message be misread as a summary
 * boundary and balloon the window to (nearly) the whole chat. With no summary-owned
 * hidden message before the window (e.g. the first summary, or only manual hides), the
 * plain last-`size` window is used. Pure: `messages` must be chat-ordered (ascending).
 */
export function selectRollingSummaryMessages<T extends { id: string; extra?: unknown }>(args: {
  messages: T[];
  contextSize: number;
  summaryEntries?: ReadonlyArray<{ enabled?: boolean; hiddenMessageIds?: string[]; messageIds?: string[] }>;
}): T[] {
  const { messages, contextSize } = args;
  const size = Number.isFinite(contextSize) ? Math.max(0, Math.floor(contextSize)) : 0;
  if (size <= 0) return [];
  const visible = messages.filter((message) => !isMessageHiddenFromAI(message));
  // Fewer visible messages than the window — nothing can have drifted out of it.
  if (visible.length <= size) return visible;
  // Ids owned by a live (enabled) summary entry — what it summarized. A manual "Hide from
  // AI" never appears here, so it can't be mistaken for a boundary. We include both
  // `hiddenMessageIds` and `messageIds` so entries created before `hiddenMessageIds`
  // existed (see ChatSummaryEntry) still anchor a boundary; the hidden check in the scan
  // keeps the protected tail (also in `messageIds`, but visible) from being chosen.
  const summaryOwned = new Set<string>();
  for (const entry of Array.isArray(args.summaryEntries) ? args.summaryEntries : []) {
    if (entry?.enabled === false) continue;
    for (const id of Array.isArray(entry?.hiddenMessageIds) ? entry.hiddenMessageIds : []) summaryOwned.add(id);
    for (const id of Array.isArray(entry?.messageIds) ? entry.messageIds : []) summaryOwned.add(id);
  }
  if (summaryOwned.size === 0) return visible.slice(-size);
  // The previous summary's boundary: the most recent hidden message owned by a summary.
  let lastBoundaryIndex = -1;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (isMessageHiddenFromAI(messages[i]!) && summaryOwned.has(messages[i]!.id)) {
      lastBoundaryIndex = i;
      break;
    }
  }
  // No summary-hidden message precedes the window — keep the plain last-`size` window.
  if (lastBoundaryIndex < 0) return visible.slice(-size);
  // Visible messages accumulated since that boundary. Extend the window to cover all of
  // them when they exceed `size`, pulling a drifted protected tail back into the batch.
  const sinceBoundary = messages
    .slice(lastBoundaryIndex + 1)
    .filter((message) => !isMessageHiddenFromAI(message)).length;
  return visible.slice(-Math.max(size, sinceBoundary));
}

/** Most messages one automatic summary run covers, matching the summary range limit. */
const MAX_AUTOMATIC_SUMMARY_MESSAGES = 500;

/**
 * Decide whether an automatic Roleplay summary is due and which messages it covers.
 *
 * - **Read behind:** the newest `readBehind` assistant replies (and anything after them) wait, like Lorebook
 *   Keeper's Read Behind, so a swipe never replaces a reply a fresh summary covers.
 * - **Anchor:** the later of the last automatic run (`lastAutomaticSummaryMessageId`) and the newest message
 *   any summary entry covers, enabled or not (as Backfill counts them). Backfill, range and manual summaries
 *   therefore move the countdown too, instead of the next turn firing a summary of what they already cover.
 * - **Due** once `interval` user and assistant messages follow the anchor.
 * - **Covers** the visible messages after the anchor (the newest 500 at most), never
 *   what a summary already covers. With no anchor at all (nothing summarized yet), only the newest `interval`
 *   messages, from the start of their user turn; the older history is left to Backfill.
 *
 * `processedMessageId` is the last message this run counted up to, saved as the new
 * `lastAutomaticSummaryMessageId` even when the summary comes back empty or waits for approval.
 * Pure: `messages` must be chat-ordered (ascending).
 */
export function selectAutomaticRoleplaySummary<T extends { id: string; role: string; extra?: unknown }>(args: {
  messages: readonly T[];
  /** Every entry counts as covering its messages, turned off or not. */
  summaryEntries?: ReadonlyArray<{ enabled?: boolean; messageIds?: string[]; hiddenMessageIds?: string[] }>;
  lastAutomaticSummaryMessageId?: string | null;
  interval: number;
  readBehind: unknown;
}): { due: false } | { due: true; messages: T[]; processedMessageId: string } {
  const readBehind = normalizeSummaryReadBehind(args.readBehind);
  let end = args.messages.length;
  if (readBehind > 0) {
    let waiting = 0;
    end = 0;
    for (let index = args.messages.length - 1; index >= 0; index--) {
      if (args.messages[index]!.role === "assistant" && ++waiting === readBehind) {
        end = index;
        break;
      }
    }
  }
  const eligible = args.messages.slice(0, end);
  if (eligible.length === 0) return { due: false };

  const covered = new Set<string>();
  for (const entry of args.summaryEntries ?? []) {
    for (const id of entry?.messageIds ?? []) covered.add(id);
    for (const id of entry?.hiddenMessageIds ?? []) covered.add(id);
  }
  const lastAutomatic = args.lastAutomaticSummaryMessageId?.trim() || null;
  // A last run or a summary past the read-behind cutoff (Read behind was raised, or a manual summary took the
  // newest messages) leaves nothing eligible to summarize after it.
  if (args.messages.slice(end).some((message) => message.id === lastAutomatic || covered.has(message.id))) {
    return { due: false };
  }
  let anchorIndex = -1;
  for (let index = eligible.length - 1; index >= 0; index--) {
    const id = eligible[index]!.id;
    if (covered.has(id) || id === lastAutomatic) {
      anchorIndex = index;
      break;
    }
  }
  const after = eligible.slice(anchorIndex + 1);
  const interval = Math.max(1, Math.floor(args.interval));
  const counted = after.filter((message) => message.role === "user" || message.role === "assistant").length;
  if (counted < interval) return { due: false };

  let selected = after.filter((message) => !isMessageHiddenFromAI(message));
  if (anchorIndex < 0) {
    // Back to the start of that user turn, but no further than one more interval: a long run of replies with
    // no user message must not turn the newest interval into the whole history.
    let start = Math.max(0, selected.length - interval);
    const floor = Math.max(0, start - interval);
    while (start > floor && selected[start]!.role !== "user") start--;
    selected = selected.slice(start).slice(-MAX_AUTOMATIC_SUMMARY_MESSAGES);
  } else if (selected.length > MAX_AUTOMATIC_SUMMARY_MESSAGES) {
    // The oldest pending batch first; the marker stops after it, so the next run picks up the rest.
    selected = selected.slice(0, MAX_AUTOMATIC_SUMMARY_MESSAGES);
    return { due: true, messages: selected, processedMessageId: selected.at(-1)!.id };
  }
  return { due: true, messages: selected, processedMessageId: eligible.at(-1)!.id };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface CharacterIdentity {
  name: string;
  nameAliases: string[];
}

function readCharacterIdentity(data: unknown): CharacterIdentity | null {
  try {
    const parsed = typeof data === "string" ? JSON.parse(data) : data;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const name = (parsed as { name?: unknown }).name;
    if (typeof name !== "string" || !name.trim()) return null;
    const aliases = (parsed as { extensions?: { nameAliases?: unknown } | null }).extensions?.nameAliases;
    return {
      name: name.trim(),
      nameAliases: Array.isArray(aliases)
        ? aliases
            .filter((alias): alias is string => typeof alias === "string" && !!alias.trim())
            .map((alias) => alias.trim())
        : [],
    };
  } catch {
    return null;
  }
}

/** Supply the chat's full character list to include disabled members without reading unrelated cards. */
export async function resolveCharacterIdentityMap(
  characterIds: string[],
  getCharacterById: (id: string) => Promise<{ data?: unknown } | null | undefined>,
): Promise<Map<string, CharacterIdentity>> {
  const entries = await Promise.all(
    characterIds.map(async (id) => {
      const row = await getCharacterById(id);
      const identity = readCharacterIdentity(row?.data);
      return identity ? ([id, identity] as const) : null;
    }),
  );

  return new Map(entries.filter((entry): entry is readonly [string, CharacterIdentity] => !!entry));
}

export async function resolveCharacterNameMap(
  characterIds: string[],
  getCharacterById: (id: string) => Promise<{ data?: unknown } | null | undefined>,
): Promise<Map<string, string>> {
  const identities = await resolveCharacterIdentityMap(characterIds, getCharacterById);
  return new Map([...identities].map(([id, identity]) => [id, identity.name]));
}

/** The names of a chat's characters and persona: who may speak in the prompt of a clip a character sent. */
export async function resolveChatSpeakerNames(
  chars: ReturnType<typeof createCharactersStorage>,
  chat: { characterIds: unknown; personaId?: string | null; personaCharacterId?: string | null; mode?: string | null },
): Promise<string[]> {
  let characterIds: string[] = [];
  try {
    const parsed: unknown = typeof chat.characterIds === "string" ? JSON.parse(chat.characterIds) : chat.characterIds;
    if (Array.isArray(parsed)) characterIds = parsed.filter((id): id is string => typeof id === "string");
  } catch {
    // Unreadable ids: no character names, as the routes read them.
  }
  const [names, persona] = await Promise.all([
    resolveCharacterNameMap(characterIds, (id) => chars.getById(id)),
    resolveChatUserIdentity(chars, chat),
  ]);
  return [...names.values(), ...(persona ? [persona.name] : [])];
}

function prefixSpeakerName(content: string, speakerName: string): string {
  const speaker = speakerName.trim();
  if (!speaker) return content;
  const trimmed = content.trim();
  const alreadyPrefixed = new RegExp(`^${escapeRegex(speaker)}\\s*:`, "i").test(trimmed);
  if (alreadyPrefixed) return trimmed;
  return trimmed ? `${speaker}: ${trimmed}` : `${speaker}:`;
}

export function readPersonaSnapshotName(extra: unknown): string | null {
  const snapshot = parseExtra(extra).personaSnapshot;
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) return null;
  const name = (snapshot as { name?: unknown }).name;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

interface GroupHistorySpeakerOptions {
  personaName: string;
  characterNamesById: ReadonlyMap<string, string>;
  /** Individual group roles are relative to the recipient; characterId still identifies the speaker. */
  recipientScoped?: boolean;
}

export function resolveGroupIndividualHistorySpeaker(
  message: Omit<SpeakerPrefixMessage, "content">,
  options: GroupHistorySpeakerOptions,
): string | null {
  if (options.recipientScoped && message.characterId) {
    return (
      options.characterNamesById.get(message.characterId) ??
      (typeof message.name === "string" && message.name.trim() ? message.name.trim() : null)
    );
  }
  if (message.role === "user") return message.personaSnapshotName?.trim() || options.personaName.trim() || "User";
  if (message.role === "assistant") {
    const characterName = message.characterId ? options.characterNamesById.get(message.characterId) : undefined;
    return characterName ?? (typeof message.name === "string" && message.name.trim() ? message.name.trim() : null);
  }
  return null;
}

export function prefixGroupIndividualHistorySpeakers<T extends SpeakerPrefixMessage>(
  messages: T[],
  options: GroupHistorySpeakerOptions,
): T[] {
  return messages.map((message) => {
    const speakerName = resolveGroupIndividualHistorySpeaker(message, options);
    if (!speakerName) return message;
    const content = prefixSpeakerName(message.content, speakerName);
    return content === message.content ? message : { ...message, content };
  });
}

export function canUseMessageForUserRegeneration(input: {
  message: { role?: unknown; extra?: unknown };
  supportsHiddenFromAI: boolean;
}): boolean {
  return !(input.message.role === "user" && input.supportsHiddenFromAI && isMessageHiddenFromAI(input.message));
}

function parsePromptAttachments(extra: unknown): PromptAttachment[] | undefined {
  const rawAttachments = parseExtra(extra).attachments;
  if (!Array.isArray(rawAttachments)) return undefined;
  const attachments = rawAttachments.filter(isPromptAttachment);
  return attachments.length ? attachments : undefined;
}

export function resolveUserRegenerationPersistentAttachments(message: {
  role?: unknown;
  extra?: unknown;
}): PromptAttachment[] | undefined {
  if (message.role !== "user") return undefined;
  return parsePromptAttachments(message.extra);
}

function isPromptAttachment(value: unknown): value is PromptAttachment {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/**
 * Build the instruction used when regenerating a user-authored message as a swipe.
 * The original user text and readable attachments are wrapped in
 * <original_user_message> tags so downstream generation can return only
 * replacement user-message text.
 */
export function buildUserMessageRegenerationInstruction(message: { content?: unknown; extra?: unknown }): string {
  const original = typeof message.content === "string" ? message.content.trim() : "";
  const attachments = parsePromptAttachments(message.extra);
  const originalWithAttachments = appendReadableAttachmentsToContent(original, attachments);
  return [
    "Regenerate the user's previous message as an alternate swipe.",
    "Write only the replacement user message text.",
    "Do not answer as the assistant, continue the assistant side, or describe what the assistant does next.",
    "",
    "<original_user_message>",
    originalWithAttachments,
    "</original_user_message>",
  ].join("\n");
}

export function buildUserMessageRegenerationPromptFromSource(source: SimpleMessage): SimpleMessage {
  return {
    role: "user",
    content: buildUserMessageRegenerationInstruction({ content: source.content }),
    ...(source.images?.length ? { images: source.images } : {}),
    ...(source.files?.length ? { files: source.files } : {}),
  };
}

/**
 * The Assistant Prefill turn a reply opens with: the visible prefill as set and, where the provider takes one, the
 * reasoning prefill. A regenerated user message on Gemini ends on its rewrite instruction (#7558), so the turn goes
 * before that here. Otherwise it is returned as `prefill`, for each request to end on (endPromptOnAssistantPrefill)
 * after everything the request gains later.
 */
export function appendGenerationTailMessages(
  messages: SimpleMessage[],
  options: {
    assistantPrefill: string;
    assistantReasoningPrefill: string;
    supportsAssistantReasoningPrefill: boolean;
    followUpIteration: number;
    impersonate: boolean;
    isGoogleProvider: boolean;
    regenerateUserMessage: SimpleMessage | null;
  },
): { prefill: SimpleMessage | null; googleUserRegenerationInjected: boolean } {
  if (options.followUpIteration !== 0 || options.impersonate) {
    return { prefill: null, googleUserRegenerationInjected: false };
  }

  const visible = options.assistantPrefill.trim() ? options.assistantPrefill : "";
  const reasoning =
    options.supportsAssistantReasoningPrefill && options.assistantReasoningPrefill.trim()
      ? options.assistantReasoningPrefill.trimEnd()
      : "";
  const prefill: SimpleMessage | null =
    visible || reasoning
      ? {
          role: "assistant",
          content: visible,
          ...(reasoning ? { providerMetadata: { reasoning_content: reasoning, partial: true } } : {}),
        }
      : null;

  if (options.isGoogleProvider && options.regenerateUserMessage) {
    if (prefill) messages.push({ ...prefill, content: prefill.content.trimEnd() });
    messages.push(options.regenerateUserMessage);
    return { prefill: null, googleUserRegenerationInjected: true };
  }
  return { prefill, googleUserRegenerationInjected: false };
}

const HISTORY_REPLY_HEADER =
  /^(?:<(?:chat_history|recent_history|last_message)>\n|## (?:Chat History|Recent History|Last Message)\n|<date="[^"\n]*">\n|(?:## )?Date: [^\n]*\n)*(?:\[(?:\d\d\.\d\d )?\d\d:\d\d\] )?/u;

/**
 * End the prompt on the Assistant Prefill turn, after every injection, instruction and reply it gained. Its text is
 * trimmed at the end: Anthropic's Messages API rejects a final assistant message ending in whitespace (HTTP 400).
 *
 * A model that refuses a request ending on an assistant message (`finalAssistantAccepted` false) reads the prefill at
 * the start of its last reply in the chat history instead, the turn it last opened: right before the reply's own text
 * (`ownText`, after any timestamp, speaker name or history wrapper), joined as a streamed reply joins it. With no reply
 * in the history there is no turn to show it in, so it is sent as a user message at the end instead (#8692). A reasoning prefill still ends the prompt, as before; the provider turns that into a continuation
 * request.
 *
 * `endsOnPrefill`: the prompt ends on the turn. `opensReply`: the reply starts with the visible prefill.
 */
export function endPromptOnAssistantPrefill<
  T extends { role: string; content: string; contextKind?: string; providerMetadata?: Record<string, unknown> },
>(
  messages: T[],
  prefill: T | null,
  finalAssistantAccepted: boolean,
  ownText?: (message: T) => string | undefined,
): { endsOnPrefill: boolean; opensReply: boolean; userPrefill?: string } {
  if (!prefill) return { endsOnPrefill: false, opensReply: false };
  let visible = prefill.content;
  let userPrefill: string | undefined;
  if (!finalAssistantAccepted && visible) {
    let index = messages.length - 1;
    while (index >= 0 && !(messages[index]!.role === "assistant" && messages[index]!.contextKind === "history"))
      index--;
    const reply = messages[index];
    if (reply) {
      const own = ownText?.(reply)?.trim();
      // The header Marinara writes before a history reply's text: chat-history and date wrappers, a timestamp, then a
      // "Name: " label the reply's own text does not start with.
      const wrapped = HISTORY_REPLY_HEADER.exec(reply.content)![0].length;
      const label = /^[^\n:]{1,80}: /u.exec(reply.content.slice(wrapped))?.[0];
      const head = wrapped + (label && !own?.startsWith(label) ? label.length : 0);
      // ponytail: a reply whose own text the prompt changed (a regex script, a macro) and does not follow that header
      // gets the prefill right after the header, and a label the changed text starts with reads as a speaker name.
      // Upgrade: record where each history reply's text starts when its header is written.
      const start =
        !own || reply.content.startsWith(own, head)
          ? head
          : (new RegExp(`(?<=^|\\s)${escapeRegex(own)}(?=\\s|$)`, "u").exec(reply.content)?.index ?? head);
      const body = reply.content.slice(start);
      if (!body.startsWith(visible.trim())) {
        const prefixed = { ...reply, content: reply.content.slice(0, start) + visible + body };
        // Saved Gemini parts are sent in place of the text and no longer describe it, so the text goes instead.
        const { geminiParts: _parts, ...metadata } = reply.providerMetadata ?? {};
        if (Object.keys(metadata).length) prefixed.providerMetadata = metadata;
        else delete prefixed.providerMetadata;
        messages[index] = prefixed;
      }
    } else {
      // No reply to open: the prefill goes in as a user message, which every model accepts last.
      const { providerMetadata: _reasoning, ...turn } = prefill;
      messages.push({ ...turn, role: "user", content: visible.trimEnd() } as T);
      userPrefill = visible.trim();
    }
    visible = "";
  }
  // `userPrefill`: the prompt ends on the prefill as a user turn (a game tool round must keep it last).
  if (!visible && !prefill.providerMetadata)
    return { endsOnPrefill: false, opensReply: false, ...(userPrefill && { userPrefill }) };
  messages.push({ ...prefill, content: visible.trimEnd() });
  return { endsOnPrefill: true, opensReply: !!visible, ...(userPrefill && { userPrefill }) };
}

export function resolveActiveCharacterIds(
  characterIds: string[],
  metadata: Record<string, unknown>,
  options: { mode?: string; allowEmpty?: boolean } = {},
): string[] {
  if (options.mode === "game") return characterIds;

  const inactiveIds = Array.isArray(metadata.inactiveCharacterIds)
    ? new Set(metadata.inactiveCharacterIds.filter((id): id is string => typeof id === "string"))
    : new Set<string>();
  const activeIds = characterIds.filter((id) => !inactiveIds.has(id));

  if (activeIds.length > 0 || options.allowEmpty) return activeIds;
  return characterIds;
}

export function resolveCharacterActivityUpdate(
  data: unknown,
  chatCharacterIds: string[],
): { activeCharacterIds: string[]; inactiveCharacterIds: string[] } | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const requestedIds = (data as Record<string, unknown>).activeCharacterIds;
  if (!Array.isArray(requestedIds) || requestedIds.length === 0) return null;

  const allowedIds = new Set(chatCharacterIds);
  const selectedIds = new Set<string>();
  for (const id of requestedIds) {
    if (typeof id !== "string" || !allowedIds.has(id)) return null;
    selectedIds.add(id);
  }

  const activeCharacterIds = chatCharacterIds.filter((id) => selectedIds.has(id));
  if (activeCharacterIds.length === 0) return null;
  return {
    activeCharacterIds,
    inactiveCharacterIds: chatCharacterIds.filter((id) => !selectedIds.has(id)),
  };
}

export function shouldRunCharacterActivityAgents(options: {
  mode: string;
  impersonate: boolean;
  regenerateMessageId?: string | null;
  continueMessageId?: string | null;
}): boolean {
  return (
    (options.mode === "conversation" || options.mode === "roleplay") &&
    !options.impersonate &&
    !options.regenerateMessageId &&
    !options.continueMessageId
  );
}

export type GroupGenerationMode = "merged" | "individual";

/** Resolve the stored generation mode for every group-capable chat mode. */
export function resolveGroupGenerationMode(
  _chatMode: string | null | undefined,
  configuredMode: unknown,
): GroupGenerationMode {
  return normalizeGroupChatMode(configuredMode);
}

export function shouldRestoreRegenerationCharacterTarget(
  chatMode: string | null | undefined,
  configuredMode: unknown,
  characterIds: string[],
): boolean {
  const isRoleplayGroup = chatMode === "roleplay";
  return !(
    isRoleplayGroup &&
    characterIds.length > 1 &&
    resolveGroupGenerationMode(chatMode, configuredMode) === "merged"
  );
}

export function resolvePromptCharacterIdsForTarget(
  characterIds: string[],
  targetCharacterId: string | null | undefined,
): string[] {
  if (typeof targetCharacterId === "string" && characterIds.includes(targetCharacterId)) {
    return [targetCharacterId];
  }
  return characterIds;
}

/**
 * Who a merged group reply may voice, so the Chat Summary can mark who knows what (#7252). Undefined keeps
 * the usual single reading: one character, Individual mode, impersonation, or a card that exists but cannot
 * be read (it still replies, so reading for the rest would mislabel its sections). A deleted card's leftover
 * id does not reply, so it is skipped. A chosen responder does not pin a merged Roleplay reply to one speaker
 * (mergedSpeaksOnlyTarget in generate.routes.ts), and Advanced Memory reads for everyone present then too.
 * The narrator is never a reader, so narrator-only sections stay out.
 */
export function mergedChatSummaryReaders(input: {
  characterIds: readonly string[];
  individual: boolean;
  impersonate: boolean;
  narratorCharacterId: string | null;
  profilesById: ReadonlyMap<string, CharacterMacroProfile>;
  unreadableIds: ReadonlySet<string>;
}): CharacterMacroProfile[] | undefined {
  if (input.characterIds.length < 2 || input.individual || input.impersonate) return undefined;
  const readers = input.characterIds.filter((id) => id !== input.narratorCharacterId);
  if (readers.some((id) => input.unreadableIds.has(id))) return undefined;
  return readers.flatMap((id) => input.profilesById.get(id) ?? []);
}

export function shouldPreferLatestVisibleGameState(input: {
  attachments?: unknown[] | null;
  impersonate?: boolean;
  regenerateMessageId?: string | null;
  userMessage?: string | null;
}): boolean {
  if (input.impersonate === true || !!input.regenerateMessageId) return true;
  return !input.userMessage?.trim() && !input.attachments?.length;
}

export function resolveVisibleGameStateAnchor(
  messages: Array<{ role?: unknown; id?: unknown; activeSwipeIndex?: unknown; extra?: unknown }>,
): { messageId: string; swipeIndex: number } | null {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]!;
    const markedSystemAnchor =
      message.role === "system" && parseExtra(message.extra).gameStateAnchor === "checkpoint_restore";
    if ((message.role !== "assistant" && !markedSystemAnchor) || typeof message.id !== "string" || !message.id) {
      continue;
    }
    const swipeIndex =
      typeof message.activeSwipeIndex === "number" &&
      Number.isInteger(message.activeSwipeIndex) &&
      message.activeSwipeIndex >= 0
        ? message.activeSwipeIndex
        : 0;
    return { messageId: message.id, swipeIndex };
  }
  return null;
}

export function resolveRegenerationGameStateAnchor(
  messages: Array<{ role?: unknown; id?: unknown; activeSwipeIndex?: unknown }>,
  regenerateMessageId: string | null | undefined,
): { messageId: string; swipeIndex: number } | null {
  if (!regenerateMessageId) return resolveVisibleGameStateAnchor(messages);
  const targetIndex = messages.findIndex((message) => message.id === regenerateMessageId);
  if (targetIndex < 0) return resolveVisibleGameStateAnchor(messages);
  return resolveVisibleGameStateAnchor(messages.slice(0, targetIndex));
}

export function resolveRegenerationGameStateFallbackMessageIds(
  messages: Array<{ role?: unknown; id?: unknown }>,
  regenerateMessageId: string | null | undefined,
): string[] | null {
  if (!regenerateMessageId) return null;
  const targetIndex = messages.findIndex((message) => message.id === regenerateMessageId);
  const boundedMessages = targetIndex >= 0 ? messages.slice(0, targetIndex) : messages;
  const ids = new Set<string>([""]);
  for (const message of boundedMessages) {
    if (message.role === "assistant" && typeof message.id === "string") {
      ids.add(message.id);
    }
  }
  return Array.from(ids);
}

export function formatSeparateAgentInjection(agentType: string, text: string, wrapFormat: string): string {
  const meta =
    agentType === "knowledge-router"
      ? { heading: "Knowledge Router", tag: "knowledge_router" }
      : agentType === "knowledge-retrieval"
        ? { heading: "Knowledge Retrieval", tag: "knowledge_retrieval" }
        : agentType === "director"
          ? { heading: "Narrative Director", tag: "narrative_director" }
          : agentType === "long-term-memory"
            ? { heading: "Long-Term Memory", tag: "long_term_memory" }
            : { heading: agentType, tag: agentType.replace(/[^a-z0-9_-]/gi, "_") };

  if (wrapFormat === "none") return `${meta.heading}:\n${text}`;
  if (wrapFormat === "markdown") return `## ${meta.heading}\n${text}`;
  return `<${meta.tag}>\n${text}\n</${meta.tag}>`;
}

export function appendSeparateAgentInjectionMessage(
  messages: SimpleMessage[],
  agentType: string,
  text: string,
  wrapFormat: string,
): void {
  messages.push({
    role: "system",
    content: formatSeparateAgentInjection(agentType, text, wrapFormat),
    contextKind: "injection",
  });
}

export function shouldEnableAgentsForGeneration({
  chatEnableAgents,
  impersonate,
  impersonateBlockAgents,
}: {
  chatEnableAgents: boolean;
  impersonate: boolean;
  impersonateBlockAgents: boolean;
}): boolean {
  return chatEnableAgents && !(impersonate && impersonateBlockAgents);
}

export function shouldInjectIdentityFallback({
  chatMode,
  presetId,
}: {
  chatMode: string;
  presetId: string | null | undefined;
}): boolean {
  if (chatMode === "game") return false;
  // Conversation mode never runs the preset assembler (it is excluded from the
  // assemblePrompt path), so the preset only supplies the conversation prompt
  // text — it never injects character/persona card info. Without the identity
  // fallback, selecting a prompt preset leaves the model with only the
  // character names and no description/personality. Always inject the fallback
  // for conversation mode; the injector self-guards against duplicating a
  // profile that a custom prompt already contains.
  if (chatMode === "conversation") return true;
  return !presetId;
}

/** Parse connection/chat stored generation parameters without injecting schema defaults. */
export function parseStoredGenerationParameters(raw: unknown): StoredGenerationParameters | null {
  let parsed = raw;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const result = partialInput(generationParametersSchema).safeParse(parsed);
  if (result.success) return result.data;

  // Older installs or extension callers may leave one malformed field in an
  // otherwise useful parameter blob. Salvage valid scalar fields instead of
  // dropping the whole advanced-parameter fallback.
  const source = parsed as Record<string, unknown>;
  const out: StoredGenerationParameters = {};
  // Each salvaged field is checked against its own schema, so a bad field drops only itself.
  for (const key of [
    "temperature",
    "topP",
    "topK",
    "minP",
    "maxTokens",
    "maxContext",
    "frequencyPenalty",
    "presencePenalty",
    "reasoningEffort",
    "verbosity",
    "serviceTier",
    "customHeaders",
  ] as const) {
    if (source[key] === undefined) continue;
    const field = generationParametersSchema.shape[key].safeParse(source[key]);
    if (field.success) (out as Record<string, unknown>)[key] = field.data;
  }
  if (typeof source.assistantPrefill === "string") out.assistantPrefill = source.assistantPrefill;
  if (typeof source.assistantReasoningPrefill === "string") {
    out.assistantReasoningPrefill = source.assistantReasoningPrefill;
  }
  if (Array.isArray(source.customThinkingTags)) {
    out.customThinkingTags = normalizeThinkingTagPairs(source.customThinkingTags);
  }
  if (isPlainRecord(source.customParameters)) {
    out.customParameters = mergeCustomParameters({}, source.customParameters);
  }
  if (isPlainRecord(source.managedCustomParameters)) {
    const managedCustomParameters = generationParametersSchema.shape.managedCustomParameters.safeParse(
      source.managedCustomParameters,
    );
    if (managedCustomParameters.success) out.managedCustomParameters = managedCustomParameters.data;
  }
  if (isPlainRecord(source.enabledParameters)) {
    const enabledParameters: GenerationParameterSendMap = {};
    for (const key of GENERATION_PARAMETER_SEND_KEYS) {
      if (typeof source.enabledParameters[key] === "boolean") enabledParameters[key] = source.enabledParameters[key];
    }
    if (Object.keys(enabledParameters).length > 0) out.enabledParameters = enabledParameters;
  }
  for (const key of [
    "squashSystemMessages",
    "showThoughts",
    "useMaxContext",
    "strictRoleFormatting",
    "singleUserMessage",
  ] as const) {
    const value = source[key];
    if (typeof value === "boolean") out[key] = value;
  }
  if (Array.isArray(source.stopSequences) && source.stopSequences.every((item) => typeof item === "string")) {
    out.stopSequences = source.stopSequences;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/**
 * Inject text into the `</output_format>` section if present,
 * otherwise append to the last user message (or last message overall).
 */
export function injectIntoOutputFormatOrLastUser(
  messages: SimpleMessage[],
  block: string,
  opts?: { indent?: boolean },
): void {
  const prefix = opts?.indent ? "    " : "";
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i]!;
    if (msg.content.includes("</output_format>")) {
      messages[i] = {
        ...msg,
        content: msg.content.replace("</output_format>", prefix + block + "\n</output_format>"),
      };
      return;
    }
  }

  const lastUserIdx = findLastIndex(messages, "user");
  const lastIdx = lastUserIdx >= 0 ? lastUserIdx : messages.length - 1;
  if (lastIdx < 0) {
    messages.push({ role: "user", content: block });
    return;
  }
  const target = messages[lastIdx]!;
  messages[lastIdx] = { ...target, content: target.content + "\n\n" + block };
}

/**
 * Remove speaker wrappers from older group-chat history while preserving the
 * latest assistant turn as a concrete formatting example for the model.
 */
export function stripSpeakerTagsExceptLastAssistant(messages: SimpleMessage[]): void {
  const lastAssistantIdx = findLastIndex(messages, "assistant");
  const speakerCloseRegex = /<\/speaker>/g;

  for (let i = 0; i < messages.length; i++) {
    const message = messages[i]!;
    if (message.role === "system" || i === lastAssistantIdx || !message.content.includes("<speaker=")) continue;

    const content = message.content
      .replace(/<speaker="[^"]*">/g, "")
      .replace(speakerCloseRegex, "")
      .replace(/^\s*\n/gm, "")
      .trim();
    messages[i] = { ...message, content };
  }
}

/**
 * The merged Roleplay group's speaker-tag instruction. Live generation and Peek Prompt both build it here, so the
 * preview shows what the model is sent; live generation once lacked the names line the preview had (#10593).
 */
export function groupSpeakerInstruction(names: readonly string[]): string {
  return `- Since this is a group chat, wrap each character's dialogue in <speaker="name"> tags. Tags can appear inline with narration, they don't need to be on separate lines. Example: <speaker="${names[0] ?? "John"}">"Hello there,"</speaker> [action beat/dialogue tag]. Available characters: ${names.join(", ")}. Use their exact names.`;
}

/** Build wrapped field parts from a record of { fieldName: value }. */
export function wrapFields(
  fields: Record<string, string | undefined | null>,
  format: "xml" | "markdown" | "none",
): string[] {
  const parts: string[] = [];
  for (const [name, value] of Object.entries(fields)) {
    if (value) parts.push(wrapContent(value, name, format, 2));
  }
  return parts;
}

export function trackerCharacterIdKey(character: Record<string, unknown>) {
  return typeof character.characterId === "string" ? character.characterId.trim().toLowerCase() : "";
}

export function trackerCharacterNameKey(character: Record<string, unknown>) {
  return normalizeTextForMatch(character.name);
}

function trackerCharacterKey(character: Record<string, unknown>) {
  return trackerCharacterIdKey(character) || trackerCharacterNameKey(character) || null;
}

function isNpcTrackerAvatarPath(value: unknown): value is string {
  return typeof value === "string" && value.trim().startsWith("/api/avatars/npc/");
}

function isTrackerAvatarCrop(value: unknown): value is Record<string, unknown> {
  if (!isPlainRecord(value)) return false;

  const hasCurrentShape =
    typeof value.srcX === "number" &&
    typeof value.srcY === "number" &&
    typeof value.srcWidth === "number" &&
    typeof value.srcHeight === "number" &&
    Number.isFinite(value.srcX) &&
    Number.isFinite(value.srcY) &&
    Number.isFinite(value.srcWidth) &&
    Number.isFinite(value.srcHeight) &&
    value.srcX >= 0 &&
    value.srcY >= 0 &&
    value.srcWidth > 0 &&
    value.srcHeight > 0 &&
    value.srcX + value.srcWidth <= 1.001 &&
    value.srcY + value.srcHeight <= 1.001;
  if (hasCurrentShape) return true;

  return (
    typeof value.zoom === "number" &&
    typeof value.offsetX === "number" &&
    typeof value.offsetY === "number" &&
    Number.isFinite(value.zoom) &&
    Number.isFinite(value.offsetX) &&
    Number.isFinite(value.offsetY) &&
    value.zoom > 0 &&
    (value.fullImage === undefined || typeof value.fullImage === "boolean")
  );
}

export function isManualTrackerCharacterId(value: unknown): boolean {
  return typeof value === "string" && value.trim().startsWith("manual-");
}

function mergeTrackerStats(previous: unknown, next: unknown) {
  if (!Array.isArray(previous) || previous.length === 0) return next;
  const nextStats = Array.isArray(next) ? next : [];
  const nextNames = new Set(
    nextStats.map((stat) => normalizeTextForMatch(isPlainRecord(stat) ? stat.name : "")).filter(Boolean),
  );
  return [
    ...nextStats,
    ...previous.filter((stat) => {
      const name = normalizeTextForMatch(isPlainRecord(stat) ? stat.name : "");
      return name && !nextNames.has(name);
    }),
  ];
}

const MAX_TRACKER_CHARACTER_HISTORY = 50;

/** Collect the most recently seen distinct tracker characters within a prompt-safe bound. */
export function collectLatestTrackerCharacterHistory(
  snapshots: Array<{ presentCharacters?: unknown }>,
): Array<Record<string, unknown>> {
  const history: Array<Record<string, unknown>> = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  for (const snapshot of snapshots) {
    const characters = parseJsonField<unknown[]>(snapshot.presentCharacters, []);
    for (const value of characters) {
      if (!isPlainRecord(value)) continue;
      const id = trackerCharacterIdKey(value);
      const name = trackerCharacterNameKey(value);
      if ((id && seenIds.has(id)) || (!id && name && seenNames.has(name))) continue;
      history.push(value);
      if (id) seenIds.add(id);
      if (name) seenNames.add(name);
      if (history.length >= MAX_TRACKER_CHARACTER_HISTORY) return history;
    }
  }
  return history;
}

type TrackerCharacterCardIdentity = CharacterCardCastSource & {
  id: string;
  name: string;
  avatarPath?: string | null;
  avatarCrop?: unknown;
  /** The card's Other names (`extensions.nameAliases`). */
  nameAliases?: readonly string[] | null;
};

function getExplicitNameAliases(value: unknown): string[] {
  if (typeof value !== "string") return [];
  const aliases = new Set<string>();
  const patterns = [
    /"([^"\n]{1,80})"/gu,
    /“([^”\n]{1,80})”/gu,
    /'([^'\n]{1,80})'/gu,
    /‘([^’\n]{1,80})’/gu,
    /\(([^()\n]{1,80})\)/gu,
  ];
  for (const pattern of patterns) {
    for (const match of value.matchAll(pattern)) {
      const alias = normalizeTextForMatch(match[1]);
      if (alias) aliases.add(alias);
    }
  }
  return [...aliases];
}

function buildUniqueCanonicalNames(names: readonly string[]): Map<string, string> {
  const namesByKey = new Map<string, string>();
  const duplicateKeys = new Set<string>();
  for (const name of names) {
    const trimmedName = name.trim();
    const key = normalizeTextForMatch(trimmedName);
    if (!key) continue;
    if (namesByKey.has(key)) duplicateKeys.add(key);
    else namesByKey.set(key, trimmedName);
  }
  for (const key of duplicateKeys) namesByKey.delete(key);
  return namesByKey;
}

function resolveExplicitCanonicalName(value: unknown, namesByKey: Map<string, string>): string | null {
  const exactName = namesByKey.get(normalizeTextForMatch(value));
  if (exactName) return exactName;

  const aliasMatches = getExplicitNameAliases(value)
    .map((alias) => namesByKey.get(alias))
    .filter((candidate): candidate is string => !!candidate);
  const uniqueMatches = new Set(aliasMatches);
  return uniqueMatches.size === 1 ? aliasMatches[0]! : null;
}

/** Canonicalize only structured Game Mode VN speaker labels, leaving prose and ambiguous aliases unchanged. */
export function canonicalizeGamePartySpeakerLabels(content: string, canonicalNames: readonly string[]): string {
  const namesByKey = buildUniqueCanonicalNames(canonicalNames);
  if (!content || namesByKey.size === 0) return content;

  return content.replace(
    /^(\s*)\[([^\]\r\n]+)\](\s+\[(?:main|side|thought|whisper:[^\]\r\n]+)\]\s+\[[^\]\r\n]+\]\s*:)/gmu,
    (line, indentation: string, speakerName: string, suffix: string) => {
      const canonicalName = resolveExplicitCanonicalName(speakerName, namesByKey);
      return canonicalName ? `${indentation}[${canonicalName}]${suffix}` : line;
    },
  );
}

/**
 * Cards by exact name and by Other names (`nameAliases`). A name two cards share links to neither; an alias counts
 * only when no other card goes by it and it isn't another card's own name.
 */
function indexTrackerCardNames(cards: readonly TrackerCharacterCardIdentity[]) {
  const cardsByName = new Map<string, TrackerCharacterCardIdentity>();
  const duplicateNames = new Set<string>();
  for (const card of cards) {
    const name = normalizeTextForMatch(card.name);
    if (!name) continue;
    if (cardsByName.has(name)) duplicateNames.add(name);
    else cardsByName.set(name, card);
  }
  for (const name of duplicateNames) cardsByName.delete(name);
  const cardsByAlias = new Map<string, TrackerCharacterCardIdentity>();
  const sharedAliases = new Set<string>();
  for (const card of cards) {
    for (const alias of Array.isArray(card.nameAliases) ? card.nameAliases : []) {
      const key = normalizeTextForMatch(alias);
      if (!key) continue;
      if (cardsByAlias.has(key) && cardsByAlias.get(key) !== card) sharedAliases.add(key);
      else cardsByAlias.set(key, card);
    }
  }
  for (const key of [...sharedAliases, ...duplicateNames, ...cardsByName.keys()]) cardsByAlias.delete(key);
  return { cardsByName, cardsByAlias };
}

const TRACKER_CAST_ID_SEPARATOR = ":cast:";

/**
 * Character id for one member of a multi-character card: `<cardId>:cast:<normalized name>`.
 * Cast ids stay stable across turns so locks, manual edits, NPC avatars, and
 * continuity keep pointing at the same person even when the card itself is one row.
 */
export function buildTrackerCastCharacterId(cardId: string, name: unknown): string {
  return `${cardId}${TRACKER_CAST_ID_SEPARATOR}${normalizeTextForMatch(name)}`;
}

export function parseTrackerCastCharacterId(value: unknown): { cardId: string; nameKey: string } | null {
  if (typeof value !== "string") return null;
  const index = value.indexOf(TRACKER_CAST_ID_SEPARATOR);
  if (index <= 0) return null;
  const cardId = value.slice(0, index).trim();
  const nameKey = normalizeTextForMatch(value.slice(index + TRACKER_CAST_ID_SEPARATOR.length));
  return cardId && nameKey ? { cardId, nameKey } : null;
}

/**
 * Canonicalize tracked characters against the chat's character cards.
 *
 * A tracked entry that matches a card by id, exact name, or an explicit alias
 * takes the card's id, name, and avatar, and duplicates collapse into one row.
 * That keeps single-character cards stable when a model drifts between
 * "Mari" and 'Marisol "Mari"'.
 *
 * Some cards describe several people (a scenario card with a cast). The
 * tracker reports each of them with the card's id and their own name. Merging
 * those would erase everyone but the last one, so a card is treated as a
 * multi-character card when its own text lists a cast (see
 * `extractCharacterCardCastMembers`), when the batch carries two or more
 * distinctly named members for it, or when `previousCharacters` already holds
 * a cast id for it. An entry that merely repeats the title of a card with a
 * known cast is dropped once this result supplies an individual member.
 * Cast members keep their own name under a `<cardId>:cast:<name>` id, do not
 * inherit the card avatar, and are not reported in the returned card-id set,
 * so the NPC avatar path (library, stored, or generated portraits) applies.
 */
export function applyTrackerCharacterCardIdentity(
  characters: Array<Record<string, unknown>>,
  cards: TrackerCharacterCardIdentity[],
  options: { previousCharacters?: ReadonlyArray<Record<string, unknown>> } = {},
): Set<string> {
  const cardsById = new Map(cards.map((card) => [card.id.trim().toLowerCase(), card]));
  const { cardsByName, cardsByAlias } = indexTrackerCardNames(cards);
  const canonicalCardNamesByKey = new Map([...cardsByName].map(([key, card]) => [key, card.name]));
  // A card row remembers the NPC id it took over (#9556): a model still writing that id means the card.
  const cardsByStoredIdAlias = new Map<string, TrackerCharacterCardIdentity>();
  for (const previous of options.previousCharacters ?? []) {
    const card = cardsById.get(trackerCharacterIdKey(previous));
    if (!card || !Array.isArray(previous.idAliases)) continue;
    for (const alias of previous.idAliases) {
      // Keyed by slug, the form drifted ids are compared in (as incremental updates do), so "mara_vex" finds "Mara Vex".
      const key = trackerIdentitySlug(alias);
      if (key) cardsByStoredIdAlias.set(key, card);
    }
  }

  // Cards whose text lists a cast are multi-character from the first turn on,
  // and a bare member name (no id) links to its card through this map.
  const declaredCastCardIds = new Set<string>();
  const cardsByCastMember = new Map<string, TrackerCharacterCardIdentity>();
  const ambiguousCastMembers = new Set<string>();
  for (const card of cards) {
    const members = extractCharacterCardCastMembers(card);
    if (members.length === 0) continue;
    declaredCastCardIds.add(card.id);
    for (const member of members) {
      const key = normalizeTextForMatch(member);
      if (!key || cardsByName.has(key) || cardsByAlias.has(key)) continue;
      if (cardsByCastMember.has(key) && cardsByCastMember.get(key) !== card) ambiguousCastMembers.add(key);
      else cardsByCastMember.set(key, card);
    }
  }
  for (const key of ambiguousCastMembers) cardsByCastMember.delete(key);

  type ResolvedTrackerCharacter = {
    character: Record<string, unknown>;
    card: TrackerCharacterCardIdentity | undefined;
    /** The entry names the card itself (exact name, explicit alias, or no name at all). */
    isCardName: boolean;
    /** Normalized member name when the entry names someone other than the card. */
    castNameKey: string;
    viaCastId: boolean;
  };

  const resolved: ResolvedTrackerCharacter[] = characters.map((character) => {
    const nameKey = trackerCharacterNameKey(character);
    const castId = parseTrackerCastCharacterId(character.characterId);
    const castCard = castId ? cardsById.get(castId.cardId.toLowerCase()) : undefined;
    if (castId && castCard) {
      return { character, card: castCard, isCardName: false, castNameKey: nameKey || castId.nameKey, viaCastId: true };
    }

    const explicitCanonicalName = resolveExplicitCanonicalName(character.name, canonicalCardNamesByKey);
    const idSlug = trackerIdentitySlug(character.characterId);
    const storedAliasCard =
      cardsById.has(trackerCharacterIdKey(character)) || !idSlug ? undefined : cardsByStoredIdAlias.get(idSlug);
    // Rows the user made by hand and Game party rows keep their own ids; an Other name doesn't turn them into the card.
    const ownsItsId =
      isManualTrackerCharacterId(character.characterId) || isGamePartyNpcId(trackerCharacterIdKey(character));
    const card =
      cardsById.get(trackerCharacterIdKey(character)) ??
      storedAliasCard ??
      cardsByName.get(nameKey) ??
      (ownsItsId ? undefined : cardsByAlias.get(nameKey)) ??
      (explicitCanonicalName ? cardsByName.get(normalizeTextForMatch(explicitCanonicalName)) : undefined);
    if (!card) {
      const castCard =
        nameKey && !isManualTrackerCharacterId(character.characterId) ? cardsByCastMember.get(nameKey) : undefined;
      if (castCard) return { character, card: castCard, isCardName: false, castNameKey: nameKey, viaCastId: false };
      return { character, card: undefined, isCardName: false, castNameKey: "", viaCastId: false };
    }

    const cardNameKey = normalizeTextForMatch(card.name);
    const isCardName =
      !nameKey ||
      nameKey === cardNameKey ||
      (!ownsItsId && cardsByAlias.get(nameKey) === card) ||
      storedAliasCard === card ||
      (!!explicitCanonicalName && normalizeTextForMatch(explicitCanonicalName) === cardNameKey);
    return { character, card, isCardName, castNameKey: isCardName ? "" : nameKey, viaCastId: false };
  });

  // Multi-character cards: remembered from earlier snapshots, or evidenced by
  // this batch naming two or more distinct members of the same card.
  const castCardIds = new Set<string>(declaredCastCardIds);
  for (const previous of options.previousCharacters ?? []) {
    const parsed = parseTrackerCastCharacterId(previous.characterId);
    const card = parsed ? cardsById.get(parsed.cardId.toLowerCase()) : undefined;
    if (card) castCardIds.add(card.id);
  }
  const memberNamesByCard = new Map<string, Set<string>>();
  for (const entry of resolved) {
    if (!entry.card) continue;
    if (entry.viaCastId) castCardIds.add(entry.card.id);
    if (!entry.castNameKey) continue;
    const members = memberNamesByCard.get(entry.card.id) ?? new Set<string>();
    members.add(entry.castNameKey);
    memberNamesByCard.set(entry.card.id, members);
  }
  for (const [cardId, members] of memberNamesByCard) {
    if (members.size >= 2) castCardIds.add(cardId);
  }

  const matchedIds = new Set<string>();
  const canonicalCharacters: Array<Record<string, unknown>> = [];
  const canonicalIndexByKey = new Map<string, number>();
  const pushOrMerge = (key: string, next: Record<string, unknown>) => {
    const existingIndex = canonicalIndexByKey.get(key);
    if (existingIndex === undefined) {
      canonicalIndexByKey.set(key, canonicalCharacters.length);
      canonicalCharacters.push(next);
    } else {
      canonicalCharacters[existingIndex] = { ...canonicalCharacters[existingIndex], ...next };
    }
  };

  for (const { character, card, isCardName, castNameKey } of resolved) {
    const nameKey = trackerCharacterNameKey(character);
    if (!card) {
      canonicalCharacters.push(character);
      continue;
    }

    if (castCardIds.has(card.id) && isCardName && (memberNamesByCard.get(card.id)?.size ?? 0) > 0) {
      // Replace the old merged title only when this result includes a member, preserving legacy state otherwise.
      continue;
    }

    if (castCardIds.has(card.id) && !isCardName && castNameKey) {
      const castId = buildTrackerCastCharacterId(card.id, castNameKey);
      const castCharacter: Record<string, unknown> = {
        ...character,
        characterId: castId,
        name: typeof character.name === "string" ? character.name.trim() : castNameKey,
      };
      // A member never wears the card's portrait; NPC avatar enrichment finds their own.
      if (card.avatarPath && castCharacter.avatarPath === card.avatarPath) {
        castCharacter.avatarPath = null;
        castCharacter.avatarCrop = null;
      }
      pushOrMerge(castId, castCharacter);
      continue;
    }

    // The card id carries the identity, so a row may go by one of the card's Other names ("Mara" for "Mara Vex").
    const keepsOtherName = typeof character.name === "string" && !!nameKey && cardsByAlias.get(nameKey) === card;
    pushOrMerge(`card:${card.id}`, {
      ...character,
      characterId: card.id,
      name: keepsOtherName ? (character.name as string).trim() : card.name,
      avatarPath: card.avatarPath ?? null,
      avatarCrop: card.avatarCrop ?? null,
    });
    matchedIds.add(card.id);
  }
  characters.splice(0, characters.length, ...canonicalCharacters);
  return matchedIds;
}

/**
 * Give each NPC row the id the server owns, whatever id the model wrote (#9541).
 *
 * The Character Tracker writes NPC ids itself ("Garrick Thum" one run, "garrick_thum" the next), and locks,
 * hidden fields, avatars and portraits all key on them. Card rows (card ids), members of multi-character cards
 * (`<cardId>:cast:<name>`) and rows the user added (`manual-…`) already have stable ids and are left alone.
 * An NPC row takes the id of the stored row it means, found in this order, each stored row claimed once:
 * 1. the same id;
 * 2. an id that folds to the same slug as a stored id, or as a stored name when the row names nobody else;
 * 3. no id at all: the one stored row with that name, then the one in earlier turns' history;
 * 4. nothing: a new `npc-…` id. An id unrelated to every stored row means a new character, as before.
 * Ids already stored are kept as they are, so existing locks need no migration.
 */
/** A tracked row the server ids as an NPC: not a chat card, a cast member, a hand-made row or a Game party row. */
function isTrackerNpcRow(row: Record<string, unknown>, cardIds: ReadonlySet<string>): boolean {
  const id = typeof row.characterId === "string" ? row.characterId.trim() : "";
  return (
    !cardIds.has(id.toLowerCase()) &&
    !parseTrackerCastCharacterId(id) &&
    !isManualTrackerCharacterId(id) &&
    !isGamePartyNpcId(id)
  );
}

export function assignTrackerCharacterIds(
  characters: Array<Record<string, unknown>>,
  options: {
    previousCharacters: ReadonlyArray<Record<string, unknown>>;
    history?: ReadonlyArray<Record<string, unknown>>;
    cardIds: Iterable<string>;
    mintId?: () => string;
  },
): void {
  const cardIds = new Set([...options.cardIds].map((id) => id.trim().toLowerCase()));
  const isNpcRow = (row: Record<string, unknown>) => isTrackerNpcRow(row, cardIds);
  const npcIdOf = (row: Record<string, unknown>) => (typeof row.characterId === "string" ? row.characterId.trim() : "");
  const mintId = options.mintId ?? (() => `${TRACKER_NPC_ID_PREFIX}${newId()}`);

  // Stored rows without an id stay candidates: their locks are keyed by name, and matching them keeps it that way.
  const previous = options.previousCharacters.filter(isNpcRow);
  const claimed = new Set<number>();
  const pending = characters.filter(isNpcRow);
  // The id each row arrived with, before it's replaced: it becomes one of the row's aliases.
  const modelIds = new Map(pending.map((row) => [row, npcIdOf(row)]));
  const assigned = new Map<Record<string, unknown>, string>();
  // The stored row each incoming row turned out to be, whose aliases it inherits.
  const matchedRows = new Map<Record<string, unknown>, Record<string, unknown>>();
  const claim = (row: Record<string, unknown>, index: number) => {
    claimed.add(index);
    assigned.set(row, npcIdOf(previous[index]!));
    matchedRows.set(row, previous[index]!);
  };
  const unassigned = () => pending.filter((row) => !assigned.has(row));
  const available = (_row: Record<string, unknown>, index: number) => !claimed.has(index);

  // 1. Exact ids first, so a row that names its id outright wins over one that only resembles it.
  for (const row of pending) {
    const id = npcIdOf(row).toLowerCase();
    if (!id) continue;
    const index = previous.findIndex(
      (stored, i) => available(stored, i) && !!npcIdOf(stored) && npcIdOf(stored).toLowerCase() === id,
    );
    if (index >= 0) claim(row, index);
  }
  // 2. Drifted ids.
  for (const row of unassigned()) {
    if (!npcIdOf(row)) continue;
    const index = findTrackerCharacterRowByDriftedId(previous, row.characterId, row.name, available);
    if (index >= 0) claim(row, index);
  }
  // 3. No id: an unambiguous name in the stored list. A stored row by that name always wins over history, even
  // when it's taken, so history can't hand out an id that bypasses that row's locks.
  const nameOnly = unassigned().filter((row) => !npcIdOf(row) && trackerCharacterNameKey(row));
  const storedNamesakes = new Set<Record<string, unknown>>();
  for (const row of nameOnly) {
    const name = trackerCharacterNameKey(row);
    const named = previous.flatMap((stored, i) => (trackerCharacterNameKey(stored) === name ? [i] : []));
    if (named.length === 0) continue;
    storedNamesakes.add(row);
    if (named.length === 1 && available(previous[named[0]!]!, named[0]!)) claim(row, named[0]!);
  }
  // ...then in earlier turns (which may hold other swipes), never reusing an id a stored or current row has: a
  // renamed NPC can be in history under its old name while the stored list has it under the new one.
  // An NPC id a card row took over (#9556) counts as used too, or history would hand it out again.
  const handedOverIds = options.previousCharacters.flatMap((row) =>
    cardIds.has(npcIdOf(row).toLowerCase()) && Array.isArray(row.idAliases)
      ? row.idAliases.filter((alias): alias is string => typeof alias === "string")
      : [],
  );
  const usedIds = new Set(
    [...previous.map(npcIdOf), ...handedOverIds, ...characters.map((row) => assigned.get(row) ?? npcIdOf(row))]
      .map((id) => id.trim().toLowerCase())
      .filter(Boolean),
  );
  for (const row of nameOnly) {
    if (assigned.has(row) || storedNamesakes.has(row)) continue;
    const name = trackerCharacterNameKey(row);
    const fromHistory = (options.history ?? []).filter(
      (stored) => isNpcRow(stored) && npcIdOf(stored) && trackerCharacterNameKey(stored) === name,
    );
    const historyIds = new Set(fromHistory.map((stored) => npcIdOf(stored).toLowerCase()));
    const [historyId] = historyIds;
    if (historyIds.size === 1 && historyId && !usedIds.has(historyId)) {
      assigned.set(row, npcIdOf(fromHistory[0]!));
      matchedRows.set(row, fromHistory[0]!);
      usedIds.add(historyId);
    }
  }
  // 4. Everyone left is someone new.
  for (const row of unassigned()) assigned.set(row, mintId());
  // Card rows keep only the old ids their stored row has, the NPC ids a handover gave them (#9556), so a model still
  // writing one finds the card. Cast, manual and party rows have ids of their own.
  const storedCardAliases = new Map<string, unknown[]>();
  for (const stored of options.previousCharacters) {
    const id = npcIdOf(stored).toLowerCase();
    if (cardIds.has(id) && Array.isArray(stored.idAliases)) storedCardAliases.set(id, stored.idAliases);
  }
  for (const row of characters) {
    if (isNpcRow(row)) continue;
    const id = npcIdOf(row).toLowerCase();
    const aliases = cardIds.has(id) ? withTrackerIdAlias(storedCardAliases.get(id), undefined, id) : undefined;
    if (aliases) row.idAliases = aliases;
    else delete row.idAliases;
  }

  for (const [row, id] of assigned) {
    if (id) row.characterId = id;
    // Matched a stored row that never had an id: stay without one, so its name-keyed locks keep matching.
    else delete row.characterId;
    // A matched row keeps the stored row's aliases (and any the incremental merge already added); a new one starts
    // with only the id the model gave it.
    const stored = matchedRows.get(row);
    const known = stored
      ? [
          ...(Array.isArray(row.idAliases) ? row.idAliases : []),
          ...(Array.isArray(stored.idAliases) ? stored.idAliases : []),
        ]
      : [];
    const aliases = withTrackerIdAlias(known, modelIds.get(row), id);
    if (aliases) row.idAliases = aliases;
    else delete row.idAliases;
  }
}

/** The NPC's own picture and its framing; a card with a picture of its own doesn't take them over. */
const TRACKER_HANDOVER_PORTRAIT_FIELDS = [
  "avatarPath",
  "avatarCrop",
  "portraitFocusX",
  "portraitFocusY",
  "portraitZoom",
] as const;
const TRACKER_HANDOVER_TEXT_FIELDS = ["emoji", "name", "mood", "appearance", "outfit", "thoughts"] as const;

type LockRef = Parameters<typeof characterTrackerLockPrefix>[0];
/** A stat as its lock key names it: by name, or by position when it has none. */
const statLockRef = (stat: Record<string, unknown>) => ({ name: typeof stat.name === "string" ? stat.name : "" });

/**
 * Folding an NPC row into a card row: the card row's stats and custom fields win, except one the user locked on the
 * NPC row and not on the card row, which keeps the NPC's value. Stats and custom fields only the NPC had are kept.
 * Runs before the lock keys move, so the NPC's keys are still under its own prefix.
 */
function foldLockedNpcValues(
  merged: Record<string, unknown>,
  npc: Record<string, unknown>,
  locks: TrackerFieldLocks,
  { npcRef, cardRef, index }: { npcRef: LockRef; cardRef: LockRef; index: number },
) {
  if (Array.isArray(npc.stats)) {
    const stats = (Array.isArray(merged.stats) ? merged.stats : []).map((stat) =>
      isPlainRecord(stat) ? { ...stat } : stat,
    ) as Array<Record<string, unknown>>;
    const cardHadStats = Array.isArray(merged.stats) && merged.stats !== npc.stats;
    npc.stats.forEach((npcStat, statIndex) => {
      if (!isPlainRecord(npcStat)) return;
      const name = normalizeTextForMatch(npcStat.name);
      const targetIndex = name ? stats.findIndex((stat) => normalizeTextForMatch(stat?.name) === name) : -1;
      if (targetIndex < 0) {
        if (cardHadStats) stats.push({ ...npcStat });
        return;
      }
      const target = stats[targetIndex]!;
      for (const field of ["name", "value", "max"] as const) {
        const npcKey = characterStatTrackerLockKey(npcRef, index, statLockRef(npcStat), field, statIndex);
        const cardKey = characterStatTrackerLockKey(cardRef, index, statLockRef(target), field, targetIndex);
        if (isTrackerFieldLocked(locks, npcKey) && !isTrackerFieldLocked(locks, cardKey) && field in npcStat) {
          target[field] = npcStat[field];
        }
      }
    });
    merged.stats = stats;
  }
  if (isPlainRecord(npc.customFields)) {
    const fields: Record<string, unknown> = isPlainRecord(merged.customFields) ? { ...merged.customFields } : {};
    for (const [name, value] of Object.entries(npc.customFields)) {
      const npcLocked = (["name", "value"] as const).some((field) =>
        isTrackerFieldLocked(locks, characterCustomFieldTrackerLockKey(npcRef, index, name, field)),
      );
      const cardLocked = isTrackerFieldLocked(locks, characterCustomFieldTrackerLockKey(cardRef, index, name, "value"));
      if (!(name in fields) || (npcLocked && !cardLocked)) fields[name] = value;
    }
    merged.customFields = fields;
  }
}

/**
 * A character card that joins the chat later takes over the NPC row the tracker already kept for that person (#9556).
 *
 * Runs on the stored rows before the new result merges onto them, so every later step (incremental updates, card
 * identity, UI fields, locks) sees one row under the card id. Without it a locked NPC row stayed behind next to the
 * card row, and its locks and hidden fields stayed on an id nothing reported any more.
 *
 * Which NPC row is which card: `npc-X` for a card with id `X` (an NPC promoted to a card keeping its id), else the
 * NPC's name equals the card's name or one of its Other names. Two NPC rows for one card hand over neither.
 * The row takes the card's id and name and remembers its old id in `idAliases`; its lock and hidden keys move to
 * the card id. When the snapshot already holds a card row too, the NPC row folds into it: the card row's values win,
 * except a field locked on the NPC row that isn't locked on the card row.
 */
export function handOverTrackerNpcsToCards(input: {
  previousCharacters: ReadonlyArray<Record<string, unknown>>;
  history?: ReadonlyArray<Record<string, unknown>>;
  fieldLocks: TrackerFieldLocks | null | undefined;
  hiddenFields: TrackerHiddenFields | null | undefined;
  cards: readonly TrackerCharacterCardIdentity[];
}): {
  previousCharacters: Array<Record<string, unknown>>;
  history: Array<Record<string, unknown>>;
  fieldLocks: TrackerFieldLocks;
  hiddenFields: TrackerHiddenFields;
  handedOver: Array<{ from: string; to: string }>;
  /** Lock-key prefixes that moved, to re-apply to the maps as they are at save time. */
  renamedLockPrefixes: Array<{ from: string; to: string }>;
  ambiguousCardIds: string[];
} {
  const idOf = (row: Record<string, unknown>) => (typeof row.characterId === "string" ? row.characterId.trim() : "");
  let rows = input.previousCharacters.map((row) => ({ ...row }));
  let history = (input.history ?? []).map((row) => ({ ...row }));
  let fieldLocks = normalizeTrackerFieldLocks(input.fieldLocks);
  let hiddenFields = normalizeTrackerHiddenFields(input.hiddenFields);
  const handedOver: Array<{ from: string; to: string }> = [];
  const renamedLockPrefixes: Array<{ from: string; to: string }> = [];
  const ambiguousCardIds: string[] = [];

  const cardsById = new Map(input.cards.map((card) => [card.id.trim().toLowerCase(), card]));
  const { cardsByName, cardsByAlias } = indexTrackerCardNames(input.cards);
  const canonicalCardNamesByKey = new Map([...cardsByName].map(([key, card]) => [key, card.name]));
  const cardIds = new Set(cardsById.keys());
  const isNpcRow = (row: Record<string, unknown>) => isTrackerNpcRow(row, cardIds);
  const cardFor = (row: Record<string, unknown>) => {
    const id = idOf(row);
    if (id.toLowerCase().startsWith(TRACKER_NPC_ID_PREFIX)) {
      const promoted = cardsById.get(id.slice(TRACKER_NPC_ID_PREFIX.length).trim().toLowerCase());
      if (promoted) return { card: promoted, byId: true };
    }
    const name = trackerCharacterNameKey(row);
    // The same name tiers card identity uses: exact name, Other name, then a quoted or bracketed alias ('Marisol "Mari"').
    const explicit = resolveExplicitCanonicalName(row.name, canonicalCardNamesByKey);
    const card = name
      ? (cardsByName.get(name) ??
        cardsByAlias.get(name) ??
        (explicit ? cardsByName.get(normalizeTextForMatch(explicit)) : undefined))
      : undefined;
    return card ? { card, byId: false } : null;
  };
  const withoutNpcPortrait = (row: Record<string, unknown>, card: TrackerCharacterCardIdentity) => {
    // An NPC known by one of the card's Other names keeps that name; any other name becomes the card's.
    const name = cardsByAlias.get(trackerCharacterNameKey(row)) === card ? row.name : card.name;
    const next: Record<string, unknown> = { ...row, characterId: card.id, name };
    // A card without a picture keeps the NPC's until it gets one.
    if (typeof card.avatarPath === "string" && card.avatarPath.trim()) {
      for (const field of TRACKER_HANDOVER_PORTRAIT_FIELDS) delete next[field];
    }
    return next;
  };

  const candidates = new Map<TrackerCharacterCardIdentity, { byId: number[]; byName: number[] }>();
  rows.forEach((row, index) => {
    if (!isNpcRow(row)) return;
    const match = cardFor(row);
    if (!match) return;
    const entry = candidates.get(match.card) ?? { byId: [], byName: [] };
    (match.byId ? entry.byId : entry.byName).push(index);
    candidates.set(match.card, entry);
  });

  const removed = new Set<number>();
  for (const [card, entry] of candidates) {
    const indexes = [...entry.byId, ...entry.byName];
    if (indexes.length !== 1) {
      ambiguousCardIds.push(card.id);
      continue;
    }
    const index = indexes[0]!;
    const npc = rows[index]!;
    const from = idOf(npc);
    const fromPrefix = characterTrackerLockPrefix(npc as LockRef, index);
    const toPrefix = characterTrackerLockPrefix({ characterId: card.id, name: card.name } as LockRef, index);
    const cardKey = card.id.trim().toLowerCase();
    const cardIndex = rows.findIndex((row, i) => i !== index && !removed.has(i) && idOf(row).toLowerCase() === cardKey);
    const cardRow = cardIndex >= 0 ? rows[cardIndex]! : null;

    const merged = withoutNpcPortrait(npc, card);
    if (cardRow) {
      for (const [key, value] of Object.entries(cardRow))
        if (value !== undefined && value !== null) merged[key] = value;
      foldLockedNpcValues(merged, npc, fieldLocks, {
        npcRef: npc as LockRef,
        cardRef: { characterId: card.id, name: card.name } as LockRef,
        index,
      });
    }
    // A field locked on the NPC row (and not on the card row) keeps the NPC value, the name included: a locked
    // nickname stays.
    for (const field of TRACKER_HANDOVER_TEXT_FIELDS) {
      if (
        npc[field] !== undefined &&
        isTrackerFieldLocked(fieldLocks, `${fromPrefix}.${field}`) &&
        !isTrackerFieldLocked(fieldLocks, `${toPrefix}.${field}`)
      ) {
        merged[field] = npc[field];
      }
    }
    const aliases = withTrackerIdAlias(
      [
        ...(Array.isArray(cardRow?.idAliases) ? cardRow.idAliases : []),
        ...(Array.isArray(npc.idAliases) ? npc.idAliases : []),
      ],
      from,
      card.id,
    );
    if (aliases) merged.idAliases = aliases;
    else delete merged.idAliases;

    if (cardRow) {
      rows[cardIndex] = merged;
      removed.add(index);
    } else {
      rows[index] = merged;
    }
    fieldLocks = renameTrackerFieldLockPrefix(fieldLocks, fromPrefix, toPrefix);
    hiddenFields = renameTrackerFieldLockPrefix(hiddenFields, fromPrefix, toPrefix);
    handedOver.push({ from, to: card.id });
    renamedLockPrefixes.push({ from: fromPrefix, to: toPrefix });
  }
  rows = rows.filter((_row, index) => !removed.has(index));

  // Earlier turns still hold the NPC row, on every run after the handover too (history is committed snapshots only):
  // re-key it by the old ids the card rows remember, so its portrait framing and id can't come back through the
  // history fallbacks (UI fields by name, ids by name).
  const cardsByOldId = new Map<string, TrackerCharacterCardIdentity>();
  for (const row of rows) {
    const card = cardsById.get(idOf(row).toLowerCase());
    if (!card || !Array.isArray(row.idAliases)) continue;
    for (const alias of row.idAliases) {
      const key = trackerIdentitySlug(alias);
      if (key) cardsByOldId.set(key, card);
    }
  }
  if (cardsByOldId.size > 0) {
    history = history.map((row) => {
      if (!isNpcRow(row)) return row;
      const card = cardsByOldId.get(trackerIdentitySlug(idOf(row)));
      return card ? withoutNpcPortrait(row, card) : row;
    });
  }
  return {
    previousCharacters: rows,
    history,
    fieldLocks,
    hiddenFields,
    handedOver,
    renamedLockPrefixes,
    ambiguousCardIds,
  };
}

function findMatchedTrackerCharacter(
  character: Record<string, unknown>,
  byKey: Map<string, Record<string, unknown>>,
  byName: Map<string, Record<string, unknown>>,
  nameCounts: Map<string, number>,
): Record<string, unknown> | null {
  const key = trackerCharacterKey(character);
  if (key) {
    const byId = byKey.get(key);
    if (byId) return byId;
  }
  const name = trackerCharacterNameKey(character);
  return name && nameCounts.get(name) === 1 ? (byName.get(name) ?? null) : null;
}

export function buildTrackerCharacterLookup(characters: Array<Record<string, unknown>>) {
  const byKey = new Map<string, Record<string, unknown>>();
  const byName = new Map<string, Record<string, unknown>>();
  const nameCounts = new Map<string, number>();
  for (const character of characters) {
    const key = trackerCharacterKey(character);
    if (key) byKey.set(key, character);
    const name = trackerCharacterNameKey(character);
    if (name) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
    if (name) byName.set(name, character);
  }
  return (character: Record<string, unknown>) => findMatchedTrackerCharacter(character, byKey, byName, nameCounts);
}

const PORTRAIT_FRAMING_FIELDS = ["portraitFocusX", "portraitFocusY", "portraitZoom"] as const;

function finitePortraitNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalizedScenePortraitOrNull(row: Record<string, unknown> | null): string | null {
  return row && isNpcTrackerAvatarPath(row.scenePortraitPath) ? row.scenePortraitPath.trim() : null;
}

/**
 * Carries over concurrent `scenePortraitPath` and framing changes landed between the baseline read
 * and the save after async avatar lookups (#9734).
 */
export function mergeLiveTrackerPortraitChanges(
  characters: Array<Record<string, unknown>>,
  initialBaseline: Array<Record<string, unknown>>,
  liveBaseline: Array<Record<string, unknown>>,
): void {
  const findInitial = buildTrackerCharacterLookup(initialBaseline);
  const findLive = buildTrackerCharacterLookup(liveBaseline);
  for (const character of characters) {
    const liveRow = findLive(character);
    if (!liveRow) continue;
    const preRow = findInitial(character);
    const preScene = normalizedScenePortraitOrNull(preRow);
    const liveScene = normalizedScenePortraitOrNull(liveRow);
    const sceneChanged = liveScene !== preScene;
    if (sceneChanged) {
      if (liveScene) character.scenePortraitPath = liveScene;
      else delete character.scenePortraitPath;
    }
    for (const field of PORTRAIT_FRAMING_FIELDS) {
      const preVal = finitePortraitNumberOrNull(preRow?.[field]);
      const liveVal = finitePortraitNumberOrNull(liveRow[field]);
      if (sceneChanged || liveVal !== preVal) {
        if (liveVal !== null) character[field] = liveVal;
        else delete character[field];
      }
    }
  }
}

export function preserveTrackerCharacterUiFields(
  nextCharacters: Array<Record<string, unknown>>,
  previousCharacters: Array<Record<string, unknown>>,
  options: {
    preserveScenePortrait?: boolean;
    skipFramingFor?: ReadonlySet<Record<string, unknown>>;
    /** Fields the tracker was not asked for (#10266): a row without one keeps the matched row's value. */
    keepFields?: readonly string[];
  } = {},
): Set<Record<string, unknown>> {
  const matchedCharacters = new Set<Record<string, unknown>>();
  const findPrevious = buildTrackerCharacterLookup(previousCharacters);

  for (const character of nextCharacters) {
    const previous = findPrevious(character);
    if (previous) matchedCharacters.add(character);
    for (const field of options.keepFields ?? []) {
      if (character[field] === undefined && previous?.[field] !== undefined) character[field] = previous[field];
    }
    const previousPortraitFocusX = previous?.portraitFocusX;
    const previousPortraitFocusY = previous?.portraitFocusY;
    const previousPortraitZoom = previous?.portraitZoom;
    const previousAvatarPath = previous?.avatarPath;
    const previousAvatarCrop = previous?.avatarCrop;
    const previousScenePortraitPath = previous?.scenePortraitPath;
    const previousCustomFields = isPlainRecord(previous?.customFields) ? previous.customFields : null;
    const nextCustomFields = isPlainRecord(character.customFields) ? character.customFields : null;
    if (previousCustomFields) {
      // Character custom fields are user-defined tracker structure. Merge model
      // values over it so an omitted field cannot erase the user's configuration.
      character.customFields = { ...previousCustomFields, ...(nextCustomFields ?? {}) };
    }
    character.stats = mergeTrackerStats(previous?.stats, character.stats);
    if (
      (typeof character.avatarPath !== "string" || !character.avatarPath.trim()) &&
      isNpcTrackerAvatarPath(previousAvatarPath)
    ) {
      character.avatarPath = previousAvatarPath.trim();
    }
    if (
      options.preserveScenePortrait &&
      (typeof character.scenePortraitPath !== "string" || !character.scenePortraitPath.trim()) &&
      isNpcTrackerAvatarPath(previousScenePortraitPath)
    ) {
      character.scenePortraitPath = previousScenePortraitPath.trim();
    }
    if (!isTrackerAvatarCrop(character.avatarCrop) && isTrackerAvatarCrop(previousAvatarCrop)) {
      character.avatarCrop = previousAvatarCrop;
    }
    if (!options.skipFramingFor?.has(character)) {
      if (
        (typeof character.portraitFocusX !== "number" || !Number.isFinite(character.portraitFocusX)) &&
        typeof previousPortraitFocusX === "number" &&
        Number.isFinite(previousPortraitFocusX)
      ) {
        character.portraitFocusX = previousPortraitFocusX;
      }
      if (
        (typeof character.portraitFocusY !== "number" || !Number.isFinite(character.portraitFocusY)) &&
        typeof previousPortraitFocusY === "number" &&
        Number.isFinite(previousPortraitFocusY)
      ) {
        character.portraitFocusY = previousPortraitFocusY;
      }
      if (
        (typeof character.portraitZoom !== "number" || !Number.isFinite(character.portraitZoom)) &&
        typeof previousPortraitZoom === "number" &&
        Number.isFinite(previousPortraitZoom)
      ) {
        character.portraitZoom = previousPortraitZoom;
      }
    }
  }
  return matchedCharacters;
}

/** Parse game state JSON fields from a DB row. */
export function parseJsonField<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value !== "string") return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function parseGameStateRow(row: Record<string, unknown>): GameState {
  const manualOverrides = parseSceneManualOverrides(row.manualOverrides);
  const fieldLocks = parseTrackerFieldLocks(row.fieldLocks);
  const hiddenTrackerFields = parseTrackerHiddenFields(row.hiddenTrackerFields);
  return {
    id: row.id as string,
    chatId: row.chatId as string,
    messageId: row.messageId as string,
    swipeIndex: row.swipeIndex as number,
    date: row.date as string | null,
    time: row.time as string | null,
    location: row.location as string | null,
    weather: row.weather as string | null,
    temperature: row.temperature as string | null,
    worldCustomFields: normalizeWorldCustomFields(parseJsonField<unknown[]>(row.worldCustomFields, [])),
    presentCharacters: parseJsonField<any[]>(row.presentCharacters, []),
    recentEvents: parseJsonField<string[]>(row.recentEvents, []),
    playerStats: parseJsonField<PlayerStats | null>(row.playerStats, null),
    personaStats: parseJsonField<any[] | null>(row.personaStats, null),
    personaPools: parseJsonField<CharacterStat[] | null>(row.personaPools, null),
    manualOverrides,
    fieldLocks,
    hiddenTrackerFields,
    rulesetLive: parseStoredRulesetLive(row.rulesetLive),
    rulesetClocks: parseStoredRulesetClocks(row.rulesetClocks),
    createdAt: row.createdAt as string,
  };
}

/**
 * The row a regenerated swipe's trackers merge onto: `base`, the state the reply began from and the
 * trackers were shown, under the locks and hidden fields of the swipe it replaces, which keep their
 * values there. Merging onto that swipe itself kept whatever its trackers had added, such as the NPCs
 * each discarded telling brought in (#9697).
 */
export function regeneratedSwipeTrackerBase(
  base: Record<string, unknown> | null,
  replaced: Record<string, unknown> | null,
  configuredPersonaBars: readonly CharacterStat[] | null = null,
  configuredPersonaPools: readonly CharacterStat[] | null = null,
  configuredPersonaCustomFields: readonly string[] | null = null,
): Record<string, unknown> | null {
  if (!replaced) return base;
  const start = parseGameStateRow(base ?? {});
  const replacedState = parseGameStateRow(replaced);
  const personaStats =
    start.personaStats ?? (configuredPersonaBars ? resolvePersonaStatBars(null, configuredPersonaBars) : null);
  const personaPools =
    start.personaPools ?? (configuredPersonaPools ? resolvePersonaStatBars(null, configuredPersonaPools) : null);
  const locks = normalizeTrackerFieldLocksForState(replacedState.fieldLocks, replacedState);
  // A list or status the start row lacks starts empty, so the replaced swipe's locked rows still come over.
  const emptyLists: Record<string, unknown[]> = Object.fromEntries(
    Object.entries(replacedState.playerStats ?? {}).flatMap(([key, value]) =>
      Array.isArray(value) ? [[key, []]] : [],
    ),
  );
  // Persona custom fields the start row lacks begin from the configured names, as a chat does on its first reply,
  // so the regenerated swipe never stores [] (a chat that removed every field) for a list it never had.
  if (start.playerStats?.personaCustomFields == null && configuredPersonaCustomFields?.length) {
    emptyLists.personaCustomFields = configuredPersonaCustomFields.map((name) => ({ name, value: "" }));
  }
  const personaStatSources: Array<number | undefined> = [];
  const personaPoolSources: Array<number | undefined> = [];
  const values = applyTrackerFieldLocksToGameStatePatch(
    {
      date: start.date ?? null,
      time: start.time ?? null,
      location: start.location ?? null,
      weather: start.weather ?? null,
      temperature: start.temperature ?? null,
      worldCustomFields: start.worldCustomFields,
      presentCharacters: start.presentCharacters,
      personaStats: personaStats ?? (replacedState.personaStats ? [] : null),
      personaPools: personaPools ?? (replacedState.personaPools ? [] : null),
      playerStats: replacedState.playerStats
        ? { status: "", personaOutfit: "", ...emptyLists, ...start.playerStats }
        : start.playerStats,
    },
    replacedState,
    locks,
    {
      wholeState: true,
      onPersonaStatSource: (sourceIndex, resultIndex) => {
        personaStatSources[resultIndex] = sourceIndex;
      },
      onPersonaPoolSource: (sourceIndex, resultIndex) => {
        personaPoolSources[resultIndex] = sourceIndex;
      },
    },
  );
  let fieldLocks = locks;
  let hiddenTrackerFields = replacedState.hiddenTrackerFields;
  function finishPersonaTotals(
    key: PersonaTrackerKey,
    initial: CharacterStat[] | null,
    configured: readonly CharacterStat[] | null,
    sources: Array<number | undefined>,
    lockKey: typeof personaStatTrackerLockKey,
    lockPrefix: typeof personaStatTrackerLockPrefix,
  ) {
    if (start[key] == null && configured && Array.isArray(values[key])) {
      const previous = replacedState[key];
      const previousBars = Array.isArray(previous) ? previous : [];
      const keyRenames: Array<[string, string]> = [];
      values[key] = (values[key] as CharacterStat[]).map((bar, index) => {
        if (!isNamedTrackerRow(bar)) return bar;
        const sourceIndex = sources[index] ?? -1;
        const source = sourceIndex >= 0 ? previousBars[sourceIndex] : undefined;
        if (source) {
          const from = lockPrefix(source, sourceIndex);
          const to = lockPrefix(bar, index);
          if (from !== to) keyRenames.push([from, to]);
        }
        if (!Number.isFinite(bar.value) || !Number.isFinite(bar.max) || bar.max < 0 || bar.value <= bar.max) return bar;
        if (!source || !isTrackerFieldLocked(locks, lockKey(source, "value", sourceIndex))) {
          return { ...bar, value: bar.max };
        }
        if (isTrackerFieldLocked(locks, lockKey(source, "max", sourceIndex))) return bar;
        const previousMax = source.max;
        // Preserve the locked total and its previous valid definition rather than importing a smaller card max.
        return { ...bar, max: Math.max(bar.value, Number.isFinite(previousMax) ? previousMax! : bar.max) };
      });
      if (keyRenames.length > 0) {
        fieldLocks = renameTrackerFieldLockPrefixes(fieldLocks, keyRenames);
        if (hiddenTrackerFields) hiddenTrackerFields = renameTrackerFieldLockPrefixes(hiddenTrackerFields, keyRenames);
      }
    }
    // The empty list used to carry locks is not a user's saved deletion.
    if (initial === null && Array.isArray(values[key]) && (values[key] as CharacterStat[]).length === 0) {
      values[key] = null;
    }
  }
  finishPersonaTotals(
    "personaStats",
    personaStats,
    configuredPersonaBars,
    personaStatSources,
    personaStatTrackerLockKey,
    personaStatTrackerLockPrefix,
  );
  finishPersonaTotals(
    "personaPools",
    personaPools,
    configuredPersonaPools,
    personaPoolSources,
    personaPoolTrackerLockKey,
    personaPoolTrackerLockPrefix,
  );

  return {
    ...base,
    ...values,
    fieldLocks,
    hiddenTrackerFields,
  };
}

/** A turn's live sheet state laid over what the player changed while it was being written. A rest or
 *  a slot pressed back on the sheet during a reply lands on the row the turn started from, and the
 *  turn's own row, built from the state before it, would otherwise put the old numbers back. Per character: one the turn left alone takes the player's edit; one
 *  the turn changed keeps the turn's, which already started from the sheet the Game Master saw. */
export function rebaseTurnRulesetLive<T>(
  start: Readonly<Record<string, T>>,
  after: Readonly<Record<string, T>>,
  now: Readonly<Record<string, T>>,
): Record<string, T> {
  const next = { ...after };
  for (const name of new Set([...Object.keys(start), ...Object.keys(now)])) {
    if (isDeepStrictEqual(start[name], now[name])) continue;
    if (!isDeepStrictEqual(start[name], after[name])) continue;
    if (now[name] === undefined) delete next[name];
    else next[name] = now[name]!;
  }
  return next;
}
