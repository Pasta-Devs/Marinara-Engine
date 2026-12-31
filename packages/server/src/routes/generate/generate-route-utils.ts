import { isDeepStrictEqual } from "../../platform/deep-equal.js";
import {
  applyTrackerFieldLocksToGameStatePatch,
  characterCustomFieldTrackerLockKey,
  characterStatTrackerLockKey,
  characterTrackerLockPrefix,
  clamp,
  customTrackerFieldLockPrefix,
  normalizeInventoryTrackerRows,
  normalizeGroupChatMode,
  normalizeTrackerFieldLocks,
  normalizeTrackerFieldLocksForState,
  normalizeTrackerHiddenFields,
  renameTrackerFieldLockPrefix,
  renameTrackerFieldLockPrefixes,
  trackerIdentitySlug,
  isTrackerFieldLocked,
  findPersonaStatBar,
  personaStatComparableName,
  personaStatMin,
  personaStatTrackerLockKey,
  personaPoolTrackerLockKey,
  personaPoolTrackerLockPrefix,
  personaStatTrackerLockPrefix,
  type TrackerFieldLocks,
  type TrackerHiddenFields,
  escapeRegExp,
  extractCharacterCardCastMembers,
  findTrackerCharacterRowByDriftedId,
  finiteNumberOrNull,
  isGamePartyNpcId,
  normalizeTextForMatch,
  TRACKER_NPC_ID_PREFIX,
  withTrackerIdAlias,
  type CharacterCardCastSource,
  type CharacterMacroProfile,
  normalizeWorldCustomFields,
  isTrackerRowsUpdate,
  isNamedTrackerRow,
  parseTrackerFieldLocks,
  parseTrackerHiddenFields,
  resolveTrackerRowsUpdate,
  roleplayInventoryTrackerRowLockPrefix,
  type CharacterStat,
  type PersonaStatBar,
  type GameState,
  type InventoryTrackerRow,
  type InventoryTrackerGroup,
  type PlayerStats,
  isNarratorMessage,
  messageSpeakerId,
  NARRATOR_SPEAKER_NAME,
} from "@marinara-engine/shared";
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
import { isMessageHiddenFromAI } from "../../services/generation/message-history.js";
import type { SimpleMessage } from "../../services/generation/prompt-message-assembly.js";
import { newId } from "../../utils/id-generator.js";
import { isRecord } from "../../utils/large-json.js";
import { normalizeHistoryDropStep } from "@marinara-engine/shared";

export { resolveBaseUrl } from "../../services/generation/connection-base-url.js";
export { createLocalSidecarGenerationConnection } from "../../services/generation/local-sidecar-generation-connection.js";
export {
  buildRoleplaySummaryHistoryContext,
  resolveRoleplayChatSummary,
  buildChatSummaryPromptLayout,
  resolveRoleplayChatSummaryForPrompt,
  resolveRoleplayChatSummaryPromptSource,
} from "../../services/generation/roleplay-summary-retrieval.js";
export {
  extractFileAttachmentInputs,
  extractImageAttachmentDataUrls,
  parseExtra,
  type PromptAttachment,
} from "../../services/generation/prompt-attachments.js";
export {
  mergeCustomParameters,
  normalizeServiceTier,
  parseStoredGenerationParameters,
  resolveProviderTopK,
} from "../../services/generation/generation-parameters.js";
export { resolveKnowledgeSourceLorebookIds } from "../../services/generation/knowledge-agent-settings.js";
export {
  getMessageConversationStartCharacterIds,
  getMessageHiddenFromAICharacterIds,
  isMessageHiddenFromAI,
} from "../../services/generation/message-history.js";
export {
  appendGenerationTailMessages,
  appendNonLeadingSystemMessagesToLastUser,
  appendSeparateAgentInjectionMessage,
  buildGenerationGuideInstruction,
  dedupeLastMessageWrappers,
  endPromptOnAssistantPrefill,
  findTrackerContextInsertIndex,
  formatConversationInstructionsForWrap,
  groupSpeakerInstruction,
  injectIntoOutputFormatOrLastUser,
  keepsHistoryCacheBoundary,
  normalizePromptWrapFormat,
  postProcessMessages,
  stripSpeakerTagsExceptLastAssistant,
  type SimpleMessage,
} from "../../services/generation/prompt-message-assembly.js";
export {
  capSummarizedHistory,
  chatHistoryDropStep,
  claimReclaimedSummaryHiding,
  computeSummaryMessageRange,
  isRoleplaySummaryMode,
  planSummaryEntryHiding,
  releaseSummaryHideOwnership,
  resolveRoleplaySummaryTail,
  resolveSummaryHistoryBudgetTokens,
  selectAutomaticRoleplaySummary,
  selectRollingSummaryMessages,
  selectSummaryRangeMessages,
  summaryHidingPatch,
} from "../../services/generation/roleplay-summary-messages.js";

export type SpeakerPrefixMessage = SimpleMessage & {
  characterId?: string | null;
  name?: string | null;
  personaSnapshotName?: string | null;
  /** An Individual reply another speaker wrote, sent to this turn's character with the user role. */
  scopedToUserRole?: boolean;
  providerMetadata?: Record<string, unknown>;
};

function createEmptyPlayerStats(): PlayerStats {
  return { stats: [], attributes: null, skills: {}, inventory: [], activeQuests: [], status: "" };
}

function extractPatchRecord(patch: Record<string, unknown>, field: string): Record<string, unknown> | null {
  const value = patch[field];
  return isRecord(value) ? value : null;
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
  configured: readonly PersonaStatBar[],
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
      const min = personaStatMin(findPersonaStatBar(configured, bar.name), bar.max);
      changes.push({ name: bar.name, value: clamp(value, min, bar.max) });
    }
  }
  if (!(enabled ?? rows.length > 0) || changes.length === 0) return undefined;
  return resolveTrackerGroupUpdate({ updates: changes }, baseline, lockState, key);
}

/** Persona custom rows belong to the chat; replies can only change existing values. */
function buildPersonaCustomFieldsUpdate(
  input: unknown,
  saved: PlayerStats["personaCustomFields"],
  configured: NonNullable<PlayerStats["personaCustomFields"]>,
) {
  const rows = saved ?? (configured.length > 0 ? configured : undefined);
  if (!Array.isArray(rows)) return undefined;
  const updates = new Map<string, string>();
  const seen = new Set<string>();
  // An envelope is told apart by its array members, so a field named "updates" or "removed" still updates.
  const entries = !isRecord(input)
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
  configuredBars: readonly PersonaStatBar[];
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
  configuredCustomFields?: NonNullable<PlayerStats["personaCustomFields"]>;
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
    return isRecord(parsed) ? (parsed as unknown as PlayerStats) : createEmptyPlayerStats();
  } catch {
    return createEmptyPlayerStats();
  }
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
  const alreadyPrefixed = new RegExp(`^${escapeRegExp(speaker)}\\s*:`, "i").test(trimmed);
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

/** The speaker a prompt's history message carries. A Narrator reply is no character's and is named as the Narrator's. */
export function promptHistorySpeaker(message: { role: string; characterId?: string | null; extra?: unknown }): {
  characterId: string | null;
  name?: string;
  macroCharacterId?: string | null;
} {
  return {
    characterId: messageSpeakerId(message),
    ...(message.role === "assistant" && isNarratorMessage(message)
      ? { name: NARRATOR_SPEAKER_NAME, macroCharacterId: message.characterId }
      : {}),
  };
}

export function resolveGroupIndividualHistorySpeaker(
  message: Omit<SpeakerPrefixMessage, "content">,
  options: GroupHistorySpeakerOptions,
): string | null {
  if (options.recipientScoped && (message.characterId || message.scopedToUserRole)) {
    return (
      (message.characterId ? options.characterNamesById.get(message.characterId) : undefined) ??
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
  const attachments = rawAttachments.filter(isRecord) as PromptAttachment[];
  return attachments.length ? attachments : undefined;
}

export function resolveUserRegenerationPersistentAttachments(message: {
  role?: unknown;
  extra?: unknown;
}): PromptAttachment[] | undefined {
  if (message.role !== "user") return undefined;
  return parsePromptAttachments(message.extra);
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

export function trackerCharacterIdKey(character: Record<string, unknown>) {
  return typeof character.characterId === "string" ? character.characterId.trim().toLowerCase() : "";
}

export function trackerCharacterNameKey(character: Record<string, unknown>) {
  return normalizeTextForMatch(character.name);
}

function isTrackerNpcId(value: unknown): value is string {
  return typeof value === "string" && value.trim().startsWith(TRACKER_NPC_ID_PREFIX);
}

/** Every other id a history row's person had (`collectLatestTrackerCharacters`), as written: lock keys use the exact id. */
export function trackerCharacterFormerIds(historyRow: Record<string, unknown>): string[] {
  return Array.isArray(historyRow.formerIds)
    ? historyRow.formerIds.filter((id): id is string => typeof id === "string")
    : [];
}

function trackerCharacterKey(character: Record<string, unknown>) {
  return trackerCharacterIdKey(character) || trackerCharacterNameKey(character) || null;
}

function isNpcTrackerAvatarPath(value: unknown): value is string {
  return typeof value === "string" && value.trim().startsWith("/api/avatars/npc/");
}

function isTrackerAvatarCrop(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;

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
    nextStats.map((stat) => normalizeTextForMatch(isRecord(stat) ? stat.name : "")).filter(Boolean),
  );
  return [
    ...nextStats,
    ...previous.filter((stat) => {
      const name = normalizeTextForMatch(isRecord(stat) ? stat.name : "");
      return name && !nextNames.has(name);
    }),
  ];
}

export type TrackerCharacterCardIdentity = CharacterCardCastSource & {
  id: string;
  name: string;
  avatarPath?: string | null;
  avatarCrop?: unknown;
  /** The card's Other names (`extensions.nameAliases`). */
  nameAliases?: readonly string[] | null;
  /** In the chat but switched off. It links like any other card, except to a name an active card goes by. */
  inactive?: boolean;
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
 * only when no other card goes by it and it isn't another card's own name. An inactive card gives way to the active
 * ones: it neither claims nor makes ambiguous a name, Other name or cast member's name (`activeKeys`) of theirs.
 */
function indexTrackerCardNames(cards: readonly TrackerCharacterCardIdentity[]) {
  const activeKeys = new Set<string>();
  if (cards.some((card) => card.inactive)) {
    for (const card of cards) {
      if (card.inactive) continue;
      const names = [card.name, ...(card.nameAliases ?? []), ...extractCharacterCardCastMembers(card)];
      for (const name of names) activeKeys.add(normalizeTextForMatch(name));
    }
  }
  const cardsByName = new Map<string, TrackerCharacterCardIdentity>();
  const duplicateNames = new Set<string>();
  for (const card of cards) {
    const name = normalizeTextForMatch(card.name);
    if (!name || (card.inactive && activeKeys.has(name))) continue;
    if (cardsByName.has(name)) duplicateNames.add(name);
    else cardsByName.set(name, card);
  }
  for (const name of duplicateNames) cardsByName.delete(name);
  const cardsByAlias = new Map<string, TrackerCharacterCardIdentity>();
  const sharedAliases = new Set<string>();
  for (const card of cards) {
    for (const alias of Array.isArray(card.nameAliases) ? card.nameAliases : []) {
      const key = normalizeTextForMatch(alias);
      if (!key || (card.inactive && activeKeys.has(key))) continue;
      if (cardsByAlias.has(key) && cardsByAlias.get(key) !== card) sharedAliases.add(key);
      else cardsByAlias.set(key, card);
    }
  }
  for (const key of [...sharedAliases, ...duplicateNames, ...cardsByName.keys()]) cardsByAlias.delete(key);
  return { cardsByName, cardsByAlias, activeKeys };
}

/**
 * Whether an old id of a row alone means this card, whatever the name beside it: one the server gave out, or one that
 * spells a name of the card ("mara_vex"). Another id the model made up ("guard") may be anybody's.
 */
function isTrackerCardOldId(id: unknown, card: TrackerCharacterCardIdentity): id is string {
  const slug = trackerIdentitySlug(id);
  return (
    isTrackerNpcId(id) ||
    (!!slug && [card.name, ...(card.nameAliases ?? [])].some((name) => trackerIdentitySlug(name) === slug))
  );
}

/**
 * Cards by the old ids their rows remember, keyed by slug, the form drifted ids are compared in: `idAliases`, and on a
 * history row every id it merged.
 */
function indexTrackerCardsByOldId(
  rows: ReadonlyArray<Record<string, unknown>>,
  cardsById: ReadonlyMap<string, TrackerCharacterCardIdentity>,
): Map<string, TrackerCharacterCardIdentity> {
  const cardsByOldId = new Map<string, TrackerCharacterCardIdentity>();
  for (const row of rows) {
    const card = cardsById.get(trackerCharacterIdKey(row));
    if (!card) continue;
    const aliases = Array.isArray(row.idAliases) ? row.idAliases : [];
    for (const alias of [...aliases, ...trackerCharacterFormerIds(row)]) {
      if (isTrackerCardOldId(alias, card)) cardsByOldId.set(trackerIdentitySlug(alias), card);
    }
  }
  return cardsByOldId;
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
  const { cardsByName, cardsByAlias, activeKeys } = indexTrackerCardNames(cards);
  const canonicalCardNamesByKey = new Map([...cardsByName].map(([key, card]) => [key, card.name]));
  // A card row remembers the NPC id it took over (#9556): a model still writing that id means the card.
  const cardsByStoredIdAlias = indexTrackerCardsByOldId(options.previousCharacters ?? [], cardsById);
  // An id some row still has is that row's, whatever a card row remembers.
  for (const previous of options.previousCharacters ?? []) {
    cardsByStoredIdAlias.delete(trackerIdentitySlug(previous.characterId));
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
      if (card.inactive && activeKeys.has(key)) continue;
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
 * Give each NPC row the id the server owns, whatever id the model wrote (#9541).
 *
 * The Character Tracker writes NPC ids itself ("Garrick Thum" one run, "garrick_thum" the next), and locks,
 * hidden fields, avatars and portraits all key on them. Card rows (card ids), members of multi-character cards
 * (`<cardId>:cast:<name>`) and rows the user added (`manual-…`) already have stable ids and are left alone.
 * An NPC row takes the id of the stored row it means, found in this order, each stored row claimed once:
 * 1. the same id;
 * 2. an id that folds to the same slug as a stored id, or as a stored name when the row names nobody else;
 * 3. an id the server gave out in earlier turns, such as the one the history block shows for someone who left, even
 *    when the history has since merged it away; or a drifted id of the one person with that name there (#11188);
 * 4. no id at all: the one stored row with that name, then the one in earlier turns' history;
 * 5. nothing: a new `npc-…` id. An id unrelated to every stored and earlier row means a new character.
 * Ids already stored are kept as they are, so existing locks need no migration.
 */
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
  // Ids from earlier turns are never reused while a stored or current row has them: a renamed NPC can be in history
  // under its old name while the stored list has it under the new one.
  // An NPC id a card row took over (#9556) counts as used too, or history would hand it out again.
  const handedOverIds = options.previousCharacters.flatMap((row) =>
    cardIds.has(npcIdOf(row).toLowerCase()) && Array.isArray(row.idAliases)
      ? row.idAliases.filter((alias): alias is string => typeof alias === "string")
      : [],
  );
  const usedIds = new Set(
    [...previous.map(npcIdOf), ...handedOverIds, ...characters.filter((row) => !modelIds.has(row)).map(npcIdOf)]
      .map((id) => id.trim().toLowerCase())
      .filter(Boolean),
  );
  const pastNpcs = (options.history ?? []).filter((row) => isNpcRow(row) && npcIdOf(row));
  const takeFromHistory = (row: Record<string, unknown>, past: Record<string, unknown>) => {
    const id = npcIdOf(past);
    if (usedIds.has(id.toLowerCase())) return;
    assigned.set(row, id);
    matchedRows.set(row, past);
    usedIds.add(id.toLowerCase());
  };
  // 3. Ids from earlier turns, the surest first: the person's id (one from before NPC ids needs the name too), then one
  // the history merged away...
  const findPast: Array<(id: string, row: Record<string, unknown>) => Record<string, unknown> | undefined> = [
    (id, row) =>
      pastNpcs.find(
        (past) =>
          npcIdOf(past) === id &&
          (isTrackerNpcId(id) || trackerCharacterNameKey(past) === trackerCharacterNameKey(row)),
      ),
    (id) => (isTrackerNpcId(id) ? pastNpcs.find((past) => trackerCharacterFormerIds(past).includes(id)) : undefined),
    // ...then one the model wrote itself. Over this many turns such an id says little, so the name has to agree too,
    // and a stored row of that name goes before history as it does below.
    (id, row) => {
      const name = trackerCharacterNameKey(row);
      if (!name || previous.some((stored) => trackerCharacterNameKey(stored) === name)) return undefined;
      const named = pastNpcs.filter((past) => trackerCharacterNameKey(past) === name);
      return named[findTrackerCharacterRowByDriftedId(named, id, row.name)];
    },
  ];
  for (const find of findPast) {
    for (const row of unassigned()) {
      const id = npcIdOf(row);
      const past = id ? find(id, row) : undefined;
      if (!past) continue;
      const pastId = npcIdOf(past).toLowerCase();
      const index = previous.findIndex((stored, i) => available(stored, i) && npcIdOf(stored).toLowerCase() === pastId);
      if (index >= 0) claim(row, index);
      else takeFromHistory(row, past);
    }
  }
  // 4. No id: an unambiguous name in the stored list. A stored row by that name always wins over history, even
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
  // ...then in earlier turns (which may hold other swipes).
  for (const row of nameOnly) {
    if (assigned.has(row) || storedNamesakes.has(row)) continue;
    const name = trackerCharacterNameKey(row);
    const named = pastNpcs.filter((past) => trackerCharacterNameKey(past) === name);
    if (new Set(named.map((past) => npcIdOf(past).toLowerCase())).size === 1) takeFromHistory(row, named[0]!);
  }
  // 5. Everyone left is someone new.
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
      isRecord(stat) ? { ...stat } : stat,
    ) as Array<Record<string, unknown>>;
    const cardHadStats = Array.isArray(merged.stats) && merged.stats !== npc.stats;
    npc.stats.forEach((npcStat, statIndex) => {
      if (!isRecord(npcStat)) return;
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
  if (isRecord(npc.customFields)) {
    const fields: Record<string, unknown> = isRecord(merged.customFields) ? { ...merged.customFields } : {};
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

/** Which chat card an NPC row means, and the row as that card's. Shared by the handover and the character history. */
function indexTrackerNpcCards(cards: readonly TrackerCharacterCardIdentity[]) {
  const cardsById = new Map(cards.map((card) => [card.id.trim().toLowerCase(), card]));
  const { cardsByName, cardsByAlias } = indexTrackerCardNames(cards);
  const canonicalCardNamesByKey = new Map([...cardsByName].map(([key, card]) => [key, card.name]));
  const cardIds = new Set(cardsById.keys());
  const isNpcRow = (row: Record<string, unknown>) => isTrackerNpcRow(row, cardIds);
  const cardFor = (row: Record<string, unknown>) => {
    const id = typeof row.characterId === "string" ? row.characterId.trim() : "";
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
  const toCardRow = (row: Record<string, unknown>, card: TrackerCharacterCardIdentity) => {
    // An NPC known by one of the card's Other names keeps that name; any other name becomes the card's.
    const name = cardsByAlias.get(trackerCharacterNameKey(row)) === card ? row.name : card.name;
    const next: Record<string, unknown> = { ...row, characterId: card.id, name };
    // A card without a picture keeps the NPC's until it gets one.
    if (typeof card.avatarPath === "string" && card.avatarPath.trim()) {
      for (const field of TRACKER_HANDOVER_PORTRAIT_FIELDS) delete next[field];
    }
    return next;
  };
  return { cardsById, isNpcRow, cardFor, toCardRow };
}

const MAX_TRACKER_CHARACTER_HISTORY = 50;

/**
 * The latest known row of everyone in the given snapshots (newest first), one per person, at most 50 people, with the
 * snapshot it comes from: where and when the story last had them.
 *
 * One person can have several ids in there: an NPC who got a new id on each return, or was tracked as an NPC before
 * they had a card (#11188). Their newest row stands for them all, under the card's id or else their newest id, and
 * lists the other ids in `formerIds` (all of them; `idAliases`, which is saved with the row, holds only a few). Who is
 * the same person:
 * - rows with the same id, and an NPC row whose `npc-…` id a card row took over;
 * - an NPC row and the card it means (`cardFor`), as in a handover: two NPC rows for one card in the same snapshot
 *   stay out of it;
 * - NPC rows with the same name, unless two people who went by it at any time were ever in the same snapshot. Those
 *   are namesakes ("Guard" and "Guard"), and a row can't be told to be the one or the other.
 * Cast members and the rows of the user and Game Mode have ids of their own and only match by id.
 * Pass every card in the chat, the switched-off ones marked `inactive`; without cards only NPC rows are merged.
 */
export function collectLatestTrackerCharacters<Snapshot extends { presentCharacters?: unknown }>(
  snapshots: readonly Snapshot[],
  cards: readonly TrackerCharacterCardIdentity[] = [],
): Array<{ row: Record<string, unknown>; snapshot: Snapshot }> {
  const { cardsById, isNpcRow, cardFor, toCardRow } = indexTrackerNpcCards(cards);
  const turns = snapshots.map((snapshot) => {
    const rows = parseJsonField<unknown>(snapshot.presentCharacters, []);
    const people = Array.isArray(rows) ? rows.filter(isRecord) : [];
    // Within one snapshot the card's own row is the one to keep, so it goes before an NPC row left beside it.
    return [...people.filter((row) => !isNpcRow(row)), ...people.filter(isNpcRow)];
  });
  const cardsByOldId = indexTrackerCardsByOldId(turns.flat(), cardsById);
  // A remembered id can be somebody else's: one the model made up ("guard"), or an NPC's it put on the wrong person. So
  // only the server's count, and only when a row with that id goes by a name of the card.
  const cardRowNames = new Set(
    turns.flat().map((row) => `${trackerCharacterIdKey(row)}|${trackerCharacterNameKey(row)}`),
  );
  const takenOver = new Map<string, TrackerCharacterCardIdentity>();
  for (const row of turns.flat()) {
    const card = isTrackerNpcId(row.characterId) && cardsByOldId.get(trackerIdentitySlug(row.characterId));
    if (!card) continue;
    const named = cardRowNames.has(`${card.id.trim().toLowerCase()}|${trackerCharacterNameKey(row)}`);
    if (named || cardFor(row)?.card === card) takenOver.set(trackerCharacterIdKey(row), card);
  }
  const takenOverBy = (row: Record<string, unknown>) => takenOver.get(trackerCharacterIdKey(row));
  const cardOf = (row: Record<string, unknown>) =>
    isNpcRow(row) ? (takenOverBy(row) ?? cardFor(row)?.card) : cardsById.get(trackerCharacterIdKey(row));
  const groupOf = (row: Record<string, unknown>) => {
    const card = cardOf(row);
    if (card) return `card:${card.id}`;
    const name = trackerCharacterNameKey(row);
    return name ? `name:${name}` : `id:${trackerCharacterIdKey(row)}`;
  };

  // NPC rows that stood next to another one for the same card or name, under whatever name they had at the time.
  const namesakes = new Set<string>();
  const groupsById = new Map<string, Set<string>>();
  for (const row of turns.flat().filter(isNpcRow)) {
    const id = trackerCharacterIdKey(row);
    if (id) groupsById.set(id, (groupsById.get(id) ?? new Set()).add(groupOf(row)));
  }
  for (const rows of turns) {
    const idsByGroup = new Map<string, Set<unknown>>();
    for (const row of rows.filter(isNpcRow)) {
      const id = trackerCharacterIdKey(row);
      for (const group of groupsById.get(id) ?? [groupOf(row)]) {
        // Two rows without an id are two people.
        idsByGroup.set(group, (idsByGroup.get(group) ?? new Set()).add(id || row));
      }
    }
    for (const [group, ids] of idsByGroup) {
      if (ids.size < 2) continue;
      namesakes.add(group);
      for (const id of ids) if (typeof id === "string") namesakes.add(`${group}|${id}`);
    }
  }

  type Person = { row: Record<string, unknown>; snapshot: Snapshot; ids: string[]; modelIds: unknown[] };
  const people = new Map<string, Person>();
  const personKeysById = new Map<string, string>();
  for (const [turn, rows] of turns.entries()) {
    const unnumbered = new Map<string, number>();
    for (const row of rows) {
      const id = trackerCharacterIdKey(row);
      if (!id && !trackerCharacterNameKey(row)) continue;
      const card = cardOf(row);
      let key = id ? personKeysById.get(id) : undefined;
      if (!key) {
        const group = groupOf(row);
        if (!isNpcRow(row)) key = card ? group : `id:${id}`;
        else if (takenOverBy(row)) key = group;
        // A card is one person, so only the rows that stood side by side are left out; a shared name says nothing.
        else if (!namesakes.has(card && id ? `${group}|${id}` : group)) key = group;
        else if (id) key = `id:${id}`;
        else {
          // Namesakes without ids: first with first, second with second.
          const count = (unnumbered.get(group) ?? 0) + 1;
          unnumbered.set(group, count);
          key = `${group}#${count}`;
        }
        if (id) personKeysById.set(id, key);
      }
      let person = people.get(key);
      if (!person) {
        // Keep reading when the list is full: older rows still add to what the people on it were called.
        if (people.size >= MAX_TRACKER_CHARACTER_HISTORY) continue;
        const becomesCard = card && key === groupOf(row) && isNpcRow(row);
        person = {
          // A row without an id keeps its name as written: its hidden fields are keyed by it.
          row: becomesCard ? { ...toCardRow(row, card), ...(id ? {} : { name: row.name }) } : row,
          snapshot: snapshots[turn]!,
          ids: [],
          // The ids the model made up for an NPC don't become the card's.
          modelIds: becomesCard || !Array.isArray(row.idAliases) ? [] : row.idAliases,
        };
        people.set(key, person);
      }
      if (id) person.ids.push((row.characterId as string).trim());
    }
  }

  return [...people.values()].map(({ row, snapshot, ids, modelIds }) => {
    const characterId = trackerCharacterIdKey(row) ? row.characterId : ids[0];
    if (!characterId) return { row, snapshot };
    const { idAliases: _own, formerIds: _stray, ...rest } = row;
    const idAliases = withTrackerIdAlias([...ids, ...modelIds], undefined, characterId);
    const formerIds = [...new Set(ids)].filter((id) => id !== characterId);
    return {
      row: {
        ...rest,
        characterId,
        ...(idAliases ? { idAliases } : {}),
        ...(formerIds.length > 0 ? { formerIds } : {}),
      },
      snapshot,
    };
  });
}

/** Just the rows of {@link collectLatestTrackerCharacters}: the Character Tracker's history. */
export function collectLatestTrackerCharacterHistory(
  snapshots: ReadonlyArray<{ presentCharacters?: unknown }>,
  cards: readonly TrackerCharacterCardIdentity[] = [],
): Array<Record<string, unknown>> {
  return collectLatestTrackerCharacters(snapshots, cards).map(({ row }) => row);
}

/**
 * A character card that joins the chat later takes over the NPC row the tracker already kept for that person (#9556).
 *
 * Runs on the stored rows before the new result merges onto them, so every later step (incremental updates, card
 * identity, UI fields, locks) sees one row under the card id. Without it a locked NPC row would stay behind next to
 * the card row, with its locks and hidden fields on an id nothing reports any more.
 *
 * Which NPC row is which card: `npc-X` for a card with id `X` (an NPC promoted to a card keeping its id), else the
 * NPC's name equals the card's name or one of its Other names. Two NPC rows for one card hand over neither.
 * The row takes the card's id and name and remembers its old id in `idAliases`; its lock and hidden keys move to
 * the card id. When the snapshot already holds a card row too, the NPC row folds into it: the card row's values win,
 * except a field locked on the NPC row that isn't locked on the card row.
 *
 * Someone who isn't in the snapshot comes back with the one id the history keeps for them, so locks and hidden fields
 * still keyed by an id it merged away move to that one too (#11188).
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

  const { cardsById, isNpcRow, cardFor, toCardRow } = indexTrackerNpcCards(input.cards);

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

    const merged = toCardRow(npc, card);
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
        ...(Array.isArray(npc.idAliases) ? npc.idAliases.filter((id) => isTrackerCardOldId(id, card)) : []),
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

  const presentIds = new Set(rows.map((row) => idOf(row).toLowerCase()));
  const keptIds = new Set([...presentIds, ...history.map((row) => idOf(row).toLowerCase())]);
  for (const past of history) {
    const id = idOf(past);
    if (!id || presentIds.has(id.toLowerCase())) continue;
    const toPrefix = characterTrackerLockPrefix(past as LockRef, 0);
    for (const formerId of trackerCharacterFormerIds(past)) {
      // Another spelling of their own id is theirs; any other kept id is somebody else's.
      if (formerId.toLowerCase() !== id.toLowerCase() && keptIds.has(formerId.toLowerCase())) continue;
      const fromPrefix = characterTrackerLockPrefix({ characterId: formerId } as LockRef, 0);
      const keys = [...Object.keys(fieldLocks), ...Object.keys(hiddenFields)];
      if (!keys.some((key) => key.startsWith(`${fromPrefix}.`))) continue;
      fieldLocks = renameTrackerFieldLockPrefix(fieldLocks, fromPrefix, toPrefix);
      hiddenFields = renameTrackerFieldLockPrefix(hiddenFields, fromPrefix, toPrefix);
      renamedLockPrefixes.push({ from: fromPrefix, to: toPrefix });
    }
  }

  // Earlier turns still hold the NPC row, on every run after the handover too (history is committed snapshots only):
  // re-key it by the old ids the card rows remember, so its portrait framing and id can't come back through the
  // history fallbacks (UI fields by name, ids by name).
  const cardsByOldId = indexTrackerCardsByOldId(rows, cardsById);
  if (cardsByOldId.size > 0) {
    history = history.map((row) => {
      if (!isNpcRow(row)) return row;
      const card = cardsByOldId.get(trackerIdentitySlug(idOf(row)));
      return card ? toCardRow(row, card) : row;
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

function normalizedScenePortraitOrNull(row: Record<string, unknown> | null): string | null {
  return row && isNpcTrackerAvatarPath(row.scenePortraitPath) ? row.scenePortraitPath.trim() : null;
}

/**
 * Carries over tracker pictures and framing changes made between the baseline read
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
    if (isNpcTrackerAvatarPath(liveRow.avatarPath) && liveRow.avatarPath !== preRow?.avatarPath) {
      character.avatarPath = liveRow.avatarPath.trim();
    }
    const preScene = normalizedScenePortraitOrNull(preRow);
    const liveScene = normalizedScenePortraitOrNull(liveRow);
    const sceneChanged = liveScene !== preScene;
    if (sceneChanged) {
      if (liveScene) character.scenePortraitPath = liveScene;
      else delete character.scenePortraitPath;
    }
    for (const field of PORTRAIT_FRAMING_FIELDS) {
      const preVal = finiteNumberOrNull(preRow?.[field]);
      const liveVal = finiteNumberOrNull(liveRow[field]);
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
    const previousCustomFields = isRecord(previous?.customFields) ? previous.customFields : null;
    const nextCustomFields = isRecord(character.customFields) ? character.customFields : null;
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
  configuredPersonaCustomFields: NonNullable<PlayerStats["personaCustomFields"]> | null = null,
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
  // Persona custom fields the start row lacks begin from the configured ones, as a chat does on its first reply,
  // so the regenerated swipe never stores [] (a chat that removed every field) for a list it never had.
  if (start.playerStats?.personaCustomFields == null && configuredPersonaCustomFields?.length) {
    emptyLists.personaCustomFields = configuredPersonaCustomFields;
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
      // Bars started from the card take its spelling, and finishPersonaTotals moves their lock keys to it. Bars the
      // start row already has get no callback, so a locked one keeps the name its lock keys hold (#11760).
      ...(start.personaStats == null &&
        configuredPersonaBars && {
          onPersonaStatSource: (sourceIndex: number, resultIndex: number) => {
            personaStatSources[resultIndex] = sourceIndex;
          },
        }),
      ...(start.personaPools == null &&
        configuredPersonaPools && {
          onPersonaPoolSource: (sourceIndex: number, resultIndex: number) => {
            personaPoolSources[resultIndex] = sourceIndex;
          },
        }),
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
