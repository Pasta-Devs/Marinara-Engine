// ──────────────────────────────────────────────
// Seed: Marinara's Universal Prompt Preset
// Creates or refreshes Marinara's bundled universal roleplay preset.
// Reads the exported preset JSON and imports it via the standard importer.
// ──────────────────────────────────────────────
import { logger } from "../lib/logger.js";
import type { DB } from "./connection.js";
import { createPromptsStorage } from "../services/storage/prompts.storage.js";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { withAllChatMetadataQueues } from "../services/storage/chats.storage.js";
import { importMarinara } from "../services/import/marinara.importer.js";
import { parsePromptPresetChoices } from "../services/generation/conversation-context-utils.js";
import { isRecord } from "../utils/large-json.js";
import { chatPresets, chats, choiceBlocks, promptGroups, promptPresets, promptSections } from "./schema/index.js";
import {
  DEFAULT_CONVERSATION_PROMPT,
  DEFAULT_GAME_SYSTEM_PROMPT,
  MARINARA_UNIVERSAL_PRESET_AUTHOR,
  MARINARA_UNIVERSAL_PRESET_NAME,
  MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY,
  isStockMarinaraUniversalPreset,
  parseGamePresetStorySettings,
  resolveScopedRegexMode,
  type ChatPresetSettings,
  type PresetChoiceRemaps,
} from "@marinara-engine/shared";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { createHash } from "crypto";
import { eq, inArray } from "./file-query.js";
import { migrateLegacyDefaultConversationPromptLead } from "./default-conversation-prompt-migration.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const LEGACY_MARINARA_PRESET_NAME = "Default";
const MARINARA_PRESET_DESCRIPTION = "Marinara's universal roleplay preset. Serves as a good base.";
const MARINARA_PRESET_SEED_HASH_KEY = "seed:marinara-universal-preset:sha256";
const MARINARA_PRESET_SNAPSHOT_KEY = "seed:marinara-universal-preset:snapshot-sha256";

type BundledPresetEnvelope = {
  type: "marinara_preset";
  version: 1;
  exportedAt: string;
  data: {
    preset: Record<string, unknown>;
    groups?: Record<string, unknown>[];
    sections?: Record<string, unknown>[];
    choiceBlocks?: Record<string, unknown>[];
  };
};

function readBundledDefaultPreset(): { hash: string; envelope: BundledPresetEnvelope } {
  const jsonPath = join(__dirname, "default-preset.json");
  const raw = readFileSync(jsonPath, "utf-8");
  const envelope = JSON.parse(raw) as BundledPresetEnvelope;
  return {
    hash: createHash("sha256").update(raw).digest("hex"),
    envelope,
  };
}

function parseJsonField<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== "string") return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function numberField(value: unknown, fallback: number): number {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(numeric) ? numeric : fallback;
}

function booleanField(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value === "true") return true;
    if (value === "false") return false;
  }
  return fallback;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function contentHash(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

function withoutRowIdentity(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => withoutRowIdentity(item));
  if (!value || typeof value !== "object") return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (["id", "presetId", "createdAt", "updatedAt", "parentGroupId", "groupId"].includes(key)) continue;
    out[key] = withoutRowIdentity(item);
  }
  return out;
}

function stableKeyMap<T extends { id?: unknown }>(
  rows: T[],
  prefix: string,
  getBase: (row: T) => string,
): Map<string, string> {
  const counts = new Map<string, number>();
  const sorted = [...rows].sort((a, b) => {
    const aBase = getBase(a);
    const bBase = getBase(b);
    if (aBase !== bBase) return aBase.localeCompare(bBase);
    return stableStringify(withoutRowIdentity(a)).localeCompare(stableStringify(withoutRowIdentity(b)));
  });
  const map = new Map<string, string>();
  for (const row of sorted) {
    if (typeof row.id !== "string") continue;
    const base = getBase(row).trim() || "unnamed";
    const count = counts.get(base) ?? 0;
    counts.set(base, count + 1);
    map.set(row.id, `${prefix}:${base}:${count}`);
  }
  return map;
}

function orderedStableKeys(value: unknown, keyMap: Map<string, string>): string[] {
  return parseJsonField<string[]>(value, [])
    .map((id) => keyMap.get(id))
    .filter((id): id is string => Boolean(id));
}

function bundledPresetDescription(envelope: BundledPresetEnvelope): string {
  return String(envelope.data.preset.description ?? MARINARA_PRESET_DESCRIPTION);
}

function bundledConversationPrompt(preset: Record<string, unknown>): string {
  return String(preset.conversationPrompt ?? preset.conversation_prompt ?? DEFAULT_CONVERSATION_PROMPT);
}

function bundledGamePrompt(preset: Record<string, unknown>): string {
  return String(preset.gamePrompt ?? preset.game_prompt ?? DEFAULT_GAME_SYSTEM_PROMPT);
}

function buildPresetSnapshot(args: {
  preset: Record<string, unknown>;
  groups: Record<string, unknown>[];
  sections: Record<string, unknown>[];
  choiceBlocks: Record<string, unknown>[];
}) {
  const { preset, groups, sections, choiceBlocks } = args;
  const groupKeyMap = stableKeyMap(groups, "group", (group) => String(group.name ?? ""));
  const sectionKeyMap = stableKeyMap(sections, "section", (section) =>
    String(section.identifier ?? section.name ?? ""),
  );
  const choiceKeyMap = stableKeyMap(choiceBlocks, "choice", (choice) => String(choice.variableName ?? ""));

  const gameStorySettings = parseGamePresetStorySettings(preset.gameStorySettings);
  const scopedRegexMode = resolveScopedRegexMode(preset.scopedRegexMode);
  return {
    preset: {
      // Emitted only when set, like skipWrap below, so snapshot hashes stored before they counted still match.
      ...(typeof preset.imagePath === "string" && preset.imagePath ? { imagePath: preset.imagePath } : {}),
      ...(gameStorySettings ? { gameStorySettings } : {}),
      ...(scopedRegexMode !== "disabled" ? { scopedRegexMode } : {}),
      name: String(preset.name ?? ""),
      description: String(preset.description ?? ""),
      conversationPrompt: bundledConversationPrompt(preset),
      gamePrompt: bundledGamePrompt(preset),
      variableGroups: parseJsonField(preset.variableGroups, []),
      variableValues: parseJsonField(preset.variableValues, {}),
      parameters: parseJsonField(preset.parameters, {}),
      wrapFormat: String(preset.wrapFormat ?? "xml"),
      author: String(preset.author ?? ""),
      defaultChoices: parseJsonField(preset.defaultChoices, {}),
      sectionOrder: orderedStableKeys(preset.sectionOrder, sectionKeyMap),
      groupOrder: orderedStableKeys(preset.groupOrder, groupKeyMap),
    },
    groups: groups
      .map((group) => ({
        key: typeof group.id === "string" ? (groupKeyMap.get(group.id) ?? "") : "",
        name: String(group.name ?? ""),
        parentGroupKey: typeof group.parentGroupId === "string" ? (groupKeyMap.get(group.parentGroupId) ?? null) : null,
        order: numberField(group.order, 100),
        enabled: booleanField(group.enabled, true),
      }))
      .sort((a, b) => a.key.localeCompare(b.key)),
    sections: sections
      .map((section) => ({
        key: typeof section.id === "string" ? (sectionKeyMap.get(section.id) ?? "") : "",
        identifier: String(section.identifier ?? ""),
        name: String(section.name ?? ""),
        content: String(section.content ?? ""),
        role: String(section.role ?? "system"),
        enabled: booleanField(section.enabled, true),
        isMarker: booleanField(section.isMarker, false),
        groupKey: typeof section.groupId === "string" ? (groupKeyMap.get(section.groupId) ?? null) : null,
        markerConfig: section.markerConfig ? parseJsonField(section.markerConfig, null) : null,
        injectionPosition: String(section.injectionPosition ?? "ordered"),
        injectionDepth: numberField(section.injectionDepth, 0),
        injectionOrder: numberField(section.injectionOrder, 100),
        forbidOverrides: booleanField(section.forbidOverrides, false),
        // Emitted only when set so snapshot hashes stored before this field existed still match.
        ...(booleanField(section.skipWrap, false) ? { skipWrap: true } : {}),
      }))
      .sort((a, b) => a.key.localeCompare(b.key)),
    choiceBlocks: choiceBlocks
      .map((choice) => ({
        key: typeof choice.id === "string" ? (choiceKeyMap.get(choice.id) ?? "") : "",
        variableName: String(choice.variableName ?? ""),
        question: String(choice.question ?? ""),
        options: parseJsonField(choice.options, []),
        multiSelect: booleanField(choice.multiSelect, false),
        separator: String(choice.separator ?? ", "),
        randomPick: booleanField(choice.randomPick, false),
        displayMode: String(choice.displayMode ?? "auto"),
        optionSort: String(choice.optionSort ?? "manual"),
        sortOrder: numberField(choice.sortOrder, 0),
      }))
      .sort((a, b) => a.key.localeCompare(b.key)),
  };
}

function computeBundledPresetSnapshotHash(envelope: BundledPresetEnvelope): string {
  const bundled = envelope.data;
  return contentHash(
    buildPresetSnapshot({
      // Hashed the way the stock row stores it: no picture and no generation parameters.
      preset: { ...bundled.preset, imagePath: null, parameters: {} },
      groups: bundled.groups ?? [],
      sections: bundled.sections ?? [],
      choiceBlocks: bundled.choiceBlocks ?? [],
    }),
  );
}

async function computePresetSnapshotHash(
  storage: ReturnType<typeof createPromptsStorage>,
  presetId: string,
): Promise<string | null> {
  const preset = await storage.getById(presetId);
  if (!preset) return null;
  const groups = await storage.listGroups(presetId);
  const sections = await storage.listSections(presetId);
  const choiceBlocksForPreset = await storage.listChoiceBlocksForPreset(presetId);
  return contentHash(
    buildPresetSnapshot({
      preset,
      groups,
      sections,
      choiceBlocks: choiceBlocksForPreset,
    }),
  );
}

async function migrateExistingMarinaraConversationPrompt(
  storage: ReturnType<typeof createPromptsStorage>,
  preset: { id: string; conversationPrompt?: unknown },
  bundledPrompt: string,
): Promise<boolean> {
  const currentPrompt = typeof preset.conversationPrompt === "string" ? preset.conversationPrompt : "";
  const migratedPrompt = migrateLegacyDefaultConversationPromptLead(currentPrompt, bundledPrompt);
  if (migratedPrompt === currentPrompt) return false;
  await storage.update(preset.id, { conversationPrompt: migratedPrompt });
  return true;
}

/** Per variable, an option's old value to its new one, where an update kept the option (its id) but rewrote its text. */
type ChoiceValueRemaps = Map<string, Map<string, string>>;

function optionValuesById(blocks: Record<string, unknown>[]) {
  return new Map(
    blocks.map((block) => [
      String(block.variableName ?? ""),
      new Map(
        parseJsonField<Array<{ id?: unknown; value?: unknown }>>(block.options, []).flatMap((option) =>
          typeof option?.id === "string" && typeof option.value === "string"
            ? [[option.id, option.value] as const]
            : [],
        ),
      ),
    ]),
  );
}

function choiceValueRemaps(oldBlocks: Record<string, unknown>[], newBlocks: Record<string, unknown>[]) {
  const newValues = optionValuesById(newBlocks);
  const remaps: ChoiceValueRemaps = new Map();
  for (const [variableName, oldValues] of optionValuesById(oldBlocks)) {
    for (const [optionId, oldValue] of oldValues) {
      const newValue = newValues.get(variableName)?.get(optionId);
      if (newValue === undefined || newValue === oldValue) continue;
      if (!remaps.has(variableName)) remaps.set(variableName, new Map());
      remaps.get(variableName)!.set(oldValue, newValue);
    }
  }
  return remaps;
}

/** Stored selections with remapped values replaced, or null when none changed. Empty (OFF) and unknown values stay. */
function remapPresetChoices(value: unknown, remaps: ChoiceValueRemaps) {
  const choices = parsePromptPresetChoices(value);
  if (!choices) return null;
  let changed = false;
  const remapped = Object.fromEntries(
    Object.entries(choices).map(([variableName, selected]) => {
      const remap = (item: string) => {
        const next = item ? remaps.get(variableName)?.get(item) : undefined;
        if (next === undefined) return item;
        changed = true;
        return next;
      };
      return [variableName, Array.isArray(selected) ? selected.map(remap) : remap(selected)];
    }),
  );
  return changed ? remapped : null;
}

/**
 * Chats, settings profiles and saved chat setup defaults store a preset choice as the option's text, and a
 * value that matches no option falls back to the first one. Keep every selection made for this preset on the
 * option it chose when an update rewrote that option's text. Runs in the transaction restoreStockPresetDefaults
 * opens inside every chat's metadata queue, so a stop partway leaves every selection on its old text for the next
 * run to remap.
 */
async function remapStoredPresetChoices(tx: DB, presetId: string, remaps: ChoiceValueRemaps) {
  if (remaps.size === 0) return;

  // ponytail: one row write per remapped chat, and each write scans the chats table, so the first startup after such
  // an update takes about 2 s with 3,000 remapped chats and 20 s with 9,000. A bulk row rewrite in the file store
  // would make it linear.
  let chatCount = 0;
  const presetChats = await tx
    .select({ id: chats.id, metadata: chats.metadata })
    .from(chats)
    .where(eq(chats.promptPresetId, presetId));
  for (const chat of presetChats) {
    // The stored row as it is, so sealed secrets stay sealed; presetChoices carries no write ordinal.
    const metadata = parseJsonField<Record<string, unknown>>(chat.metadata, {});
    const presetChoices = remapPresetChoices(metadata?.presetChoices, remaps);
    if (!presetChoices) continue;
    await tx
      .update(chats)
      .set({ metadata: JSON.stringify({ ...metadata, presetChoices }) })
      .where(eq(chats.id, chat.id));
    chatCount++;
  }

  let profileCount = 0;
  for (const profile of await tx.select().from(chatPresets)) {
    const settings = parseJsonField<ChatPresetSettings>(profile.settings, {});
    if (settings.presetVariables?.presetId !== presetId) continue;
    const choices = remapPresetChoices(settings.presetVariables.choices, remaps);
    if (!choices) continue;
    await tx
      .update(chatPresets)
      .set({ settings: JSON.stringify({ ...settings, presetVariables: { presetId, choices } }) })
      .where(eq(chatPresets.id, profile.id));
    profileCount++;
  }

  // Saved chat setup defaults (the synced UI settings) are applied to every new chat of their mode.
  const appSettings = createAppSettingsStorage(tx);
  const ui = parseJsonField<unknown>(await appSettings.get("ui"), null);
  let setupDefaultsCount = 0;
  if (isRecord(ui) && isRecord(ui.chatWizardDefaults)) {
    for (const defaults of Object.values(ui.chatWizardDefaults)) {
      if (!isRecord(defaults) || defaults.promptPresetId !== presetId || !isRecord(defaults.metadata)) continue;
      const presetChoices = remapPresetChoices(defaults.metadata.presetChoices, remaps);
      if (!presetChoices) continue;
      defaults.metadata.presetChoices = presetChoices;
      setupDefaultsCount++;
    }
  }
  if (setupDefaultsCount) await appSettings.set("ui", JSON.stringify(ui));

  logger.info(
    "[seed] Kept preset choices on the updated Marinara universal preset options in %d chats, %d settings profiles and %d saved chat setup defaults",
    chatCount,
    profileCount,
    setupDefaultsCount,
  );
}

/** Returns the option text it moved stored selections from and to. */
async function applyBundledPresetToExisting(
  tx: DB,
  storage: ReturnType<typeof createPromptsStorage>,
  presetId: string,
  envelope: BundledPresetEnvelope,
) {
  const bundled = envelope.data;
  const preset = bundled.preset;
  // First, while the old choice blocks still exist.
  const remaps = choiceValueRemaps(await storage.listChoiceBlocksForPreset(presetId), bundled.choiceBlocks ?? []);
  await remapStoredPresetChoices(tx, presetId, remaps);

  await storage.update(presetId, {
    name: String(preset.name ?? MARINARA_UNIVERSAL_PRESET_NAME),
    description: String(preset.description ?? MARINARA_PRESET_DESCRIPTION),
    conversationPrompt: bundledConversationPrompt(preset),
    gamePrompt: bundledGamePrompt(preset),
    variableGroups: parseJsonField(preset.variableGroups, []),
    variableValues: parseJsonField(preset.variableValues, {}),
    parameters: parseJsonField(preset.parameters, {}),
    wrapFormat: (preset.wrapFormat as "xml" | "markdown" | "none" | undefined) ?? "xml",
    author: String(preset.author ?? MARINARA_UNIVERSAL_PRESET_AUTHOR),
    defaultChoices: parseJsonField(preset.defaultChoices, {}),
    imagePath: null,
    gameStorySettings: parseGamePresetStorySettings(preset.gameStorySettings),
    scopedRegexMode: resolveScopedRegexMode(preset.scopedRegexMode),
  });

  await tx.delete(choiceBlocks).where(eq(choiceBlocks.presetId, presetId));
  await tx.delete(promptSections).where(eq(promptSections.presetId, presetId));
  await tx.delete(promptGroups).where(eq(promptGroups.presetId, presetId));

  const groupMap = new Map<string, string>();
  for (const group of bundled.groups ?? []) {
    const newGroup = await storage.createGroup({
      presetId,
      name: String(group.name ?? ""),
      parentGroupId: null,
      order: numberField(group.order, 100),
      enabled: group.enabled === true || group.enabled === "true",
    });
    if (newGroup) groupMap.set(String(group.id), newGroup.id);
  }

  for (const group of bundled.groups ?? []) {
    if (!group.parentGroupId || !groupMap.has(String(group.parentGroupId))) continue;
    const newGroupId = groupMap.get(String(group.id));
    if (!newGroupId) continue;
    await storage.updateGroup(newGroupId, {
      parentGroupId: groupMap.get(String(group.parentGroupId))!,
    });
  }

  const sectionMap = new Map<string, string>();
  for (const section of bundled.sections ?? []) {
    const newSection = await storage.createSection({
      presetId,
      identifier: String(section.identifier ?? ""),
      name: String(section.name ?? ""),
      content: String(section.content ?? ""),
      role: (section.role as "system" | "user" | "assistant" | undefined) ?? "system",
      enabled: section.enabled === true || section.enabled === "true",
      isMarker: section.isMarker === true || section.isMarker === "true",
      groupId: section.groupId ? (groupMap.get(String(section.groupId)) ?? null) : null,
      markerConfig: section.markerConfig ? parseJsonField(section.markerConfig, null) : null,
      injectionPosition: (section.injectionPosition as "ordered" | "depth" | undefined) ?? "ordered",
      injectionDepth: numberField(section.injectionDepth, 0),
      injectionOrder: numberField(section.injectionOrder, 100),
      forbidOverrides: section.forbidOverrides === true || section.forbidOverrides === "true",
      skipWrap: section.skipWrap === true || section.skipWrap === "true",
    });
    if (newSection) sectionMap.set(String(section.id), newSection.id);
  }

  for (const choice of bundled.choiceBlocks ?? []) {
    await storage.createChoiceBlock({
      presetId,
      variableName: String(choice.variableName ?? ""),
      question: String(choice.question ?? ""),
      options: parseJsonField(choice.options, []),
      multiSelect: choice.multiSelect === true || choice.multiSelect === "true",
      separator: String(choice.separator ?? ", "),
      randomPick: choice.randomPick === true || choice.randomPick === "true",
      displayMode: choice.displayMode === "buttons" || choice.displayMode === "listbox" ? choice.displayMode : "auto",
      optionSort: choice.optionSort === "alphabetical" ? "alphabetical" : "manual",
    });
  }

  await storage.update(presetId, {
    sectionOrder: parseJsonField<string[]>(preset.sectionOrder, [])
      .map((sectionId) => sectionMap.get(sectionId))
      .filter((sectionId): sectionId is string => Boolean(sectionId)),
    groupOrder: parseJsonField<string[]>(preset.groupOrder, [])
      .map((groupId) => groupMap.get(groupId))
      .filter((groupId): groupId is string => Boolean(groupId)),
  });
  return remaps;
}

/** Whether the stock preset differs from the bundled version it was last measured against. */
export async function isStockPresetCustomized(db: DB, presetId: string): Promise<boolean> {
  const current = await computePresetSnapshotHash(createPromptsStorage(db), presetId);
  if (!current) return false;
  const applied =
    (await createAppSettingsStorage(db).get(MARINARA_PRESET_SNAPSHOT_KEY)) ??
    computeBundledPresetSnapshotHash(readBundledDefaultPreset().envelope);
  return current !== applied;
}

/**
 * Puts the bundled Marinara's Universal Preset back in the stock row. The row keeps its id, so chats that
 * use it and its default star stay, and the seed records the version it now holds. One transaction, so an
 * edit sent meanwhile lands after the recorded hashes and still reads as an edit, and so a stop partway
 * changes nothing. It also moves stored selections to rewritten option text, so it holds every chat's
 * metadata queue, taken before the transaction as patchMetadata takes it (never inside, where a patch holding
 * a queue and waiting on its write would wait on this transaction). `choiceRemaps` lists the moves, per
 * variable, for the client to apply to the selections it holds.
 */
export async function restoreStockPresetDefaults(db: DB, presetId: string, bundled = readBundledDefaultPreset()) {
  return withAllChatMetadataQueues(db, async (tx) => {
    const storage = createPromptsStorage(tx);
    const appSettings = createAppSettingsStorage(tx);
    const remaps = await applyBundledPresetToExisting(tx, storage, presetId, bundled.envelope);
    await appSettings.set(MARINARA_PRESET_SEED_HASH_KEY, bundled.hash);
    const snapshotHash = await computePresetSnapshotHash(storage, presetId);
    if (snapshotHash) await appSettings.set(MARINARA_PRESET_SNAPSHOT_KEY, snapshotHash);
    const choiceRemaps: PresetChoiceRemaps = [...remaps].map(([variableName, values]) => [variableName, [...values]]);
    return { preset: await storage.getById(presetId), choiceRemaps };
  });
}

// ─────────────────────────────────────────────
//  Main seed function
// ─────────────────────────────────────────────
/** `bundled` is the shipped default-preset.json; a regression passes an older version to seed it first. */
export async function seedDefaultPreset(db: DB, bundled = readBundledDefaultPreset()) {
  const storage = createPromptsStorage(db);
  const appSettings = createAppSettingsStorage(db);

  const existing = await storage.list();
  const appliedHash = await appSettings.get(MARINARA_PRESET_SEED_HASH_KEY);
  const appliedSnapshotHash = await appSettings.get(MARINARA_PRESET_SNAPSHOT_KEY);
  const bundledSnapshotHash = computeBundledPresetSnapshotHash(bundled.envelope);
  const stockPresets = existing.filter(isStockMarinaraUniversalPreset);
  let existingMarinaraPreset = stockPresets[0];

  if (stockPresets.length > 1) {
    // Older profile imports could preserve the reserved key on multiple rows.
    // Keep a verified seed when possible and release the others in place.
    const candidates = stockPresets
      .slice()
      .sort((a, b) => Number(b.isDefault === "true") - Number(a.isDefault === "true"));
    for (const candidate of candidates) {
      const snapshotHash = await computePresetSnapshotHash(storage, candidate.id);
      if (snapshotHash && snapshotHash === (appliedSnapshotHash ?? bundledSnapshotHash)) {
        existingMarinaraPreset = candidate;
        break;
      }
    }
    const extraIds = stockPresets
      .filter((preset) => preset.id !== existingMarinaraPreset?.id)
      .map((preset) => preset.id);
    await db.update(promptPresets).set({ systemKey: "" }).where(inArray(promptPresets.id, extraIds));
  }

  // One-time migration for presets seeded before the reserved system key
  // existed. Match immutable seed evidence rather than editable name/author
  // alone so a user preset cannot accidentally become protected stock.
  if (!existingMarinaraPreset) {
    const legacyCandidates = existing.filter(
      (preset) =>
        (preset.name === MARINARA_UNIVERSAL_PRESET_NAME || preset.name === LEGACY_MARINARA_PRESET_NAME) &&
        preset.author === MARINARA_UNIVERSAL_PRESET_AUTHOR,
    );
    for (const candidate of legacyCandidates) {
      const candidateSnapshotHash = await computePresetSnapshotHash(storage, candidate.id);
      const matchesKnownSnapshot =
        candidateSnapshotHash === bundledSnapshotHash ||
        (appliedSnapshotHash !== null && candidateSnapshotHash === appliedSnapshotHash);
      if (!matchesKnownSnapshot) continue;
      const taggedPreset = await storage.setSystemKey(candidate.id, MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY);
      if (taggedPreset) existingMarinaraPreset = taggedPreset;
      break;
    }
  }

  // Normalize the old display name before any reconciliation branch can
  // return. Only profiles without a snapshot marker predate the rename; on
  // newer ones "Default" is a name the user gave the editable preset.
  if (!appliedSnapshotHash && existingMarinaraPreset?.name === LEGACY_MARINARA_PRESET_NAME) {
    const renamedPreset = await storage.update(existingMarinaraPreset.id, {
      name: MARINARA_UNIVERSAL_PRESET_NAME,
      description: bundledPresetDescription(bundled.envelope),
    });
    if (renamedPreset) existingMarinaraPreset = renamedPreset;
  }

  const bundledConversationPromptValue = bundledConversationPrompt(bundled.envelope.data.preset);
  if (existingMarinaraPreset && appliedHash !== bundled.hash) {
    if (!appliedSnapshotHash) {
      const migratedConversationPrompt = await migrateExistingMarinaraConversationPrompt(
        storage,
        existingMarinaraPreset,
        bundledConversationPromptValue,
      );
      await storage.update(existingMarinaraPreset.id, { parameters: {} });
      await appSettings.set(MARINARA_PRESET_SEED_HASH_KEY, bundled.hash);
      await appSettings.set(MARINARA_PRESET_SNAPSHOT_KEY, computeBundledPresetSnapshotHash(bundled.envelope));
      logger.info(
        "[seed] Preserved existing Marinara universal preset without prior snapshot while recording bundled hash %s",
        bundled.hash.slice(0, 12),
      );
      if (migratedConversationPrompt) {
        logger.info("[seed] Updated the legacy Marinara Conversation prompt lead sentence");
      }
      return;
    }

    // A new bundled version replaces the preset only while it has no edits.
    if ((await computePresetSnapshotHash(storage, existingMarinaraPreset.id)) === appliedSnapshotHash) {
      await restoreStockPresetDefaults(db, existingMarinaraPreset.id, bundled);
      logger.info("[seed] Updated bundled Marinara universal preset to %s", bundled.hash.slice(0, 12));
      return;
    }
    // Edits stay. Measured against the new version the preset still differs, so it keeps its
    // Restore defaults button, and restoring brings in this version.
    await appSettings.set(MARINARA_PRESET_SEED_HASH_KEY, bundled.hash);
    await appSettings.set(MARINARA_PRESET_SNAPSHOT_KEY, bundledSnapshotHash);
    logger.info(
      "[seed] Kept edits to the Marinara universal preset; Restore defaults brings in bundled version %s",
      bundled.hash.slice(0, 12),
    );
    return;
  }

  if (
    existingMarinaraPreset &&
    (await migrateExistingMarinaraConversationPrompt(storage, existingMarinaraPreset, bundledConversationPromptValue))
  ) {
    logger.info("[seed] Updated the legacy Marinara Conversation prompt lead sentence");
  }

  if (existingMarinaraPreset && !appliedSnapshotHash) {
    await appSettings.set(MARINARA_PRESET_SNAPSHOT_KEY, computeBundledPresetSnapshotHash(bundled.envelope));
  }

  if (existingMarinaraPreset) return;

  // Import using the standard importer
  const result = await importMarinara(bundled.envelope, db);
  if (!result.success || result.type !== "marinara_preset") {
    logger.error("[seed] Failed to import default preset: %j", result);
    return;
  }

  // The first preset becomes the default. If the stock preset is being
  // recovered after deletion, preserve the user's current default.
  const presetId = (result as { id: string }).id;
  if (existing.length === 0) await storage.setDefault(presetId);
  await storage.setSystemKey(presetId, MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY);
  await storage.update(presetId, {
    parameters: {},
    conversationPrompt: bundledConversationPrompt(bundled.envelope.data.preset),
    gamePrompt: bundledGamePrompt(bundled.envelope.data.preset),
    defaultChoices: parseJsonField(bundled.envelope.data.preset.defaultChoices, {}),
  });
  await appSettings.set(MARINARA_PRESET_SEED_HASH_KEY, bundled.hash);
  const seededSnapshotHash = await computePresetSnapshotHash(storage, presetId);
  if (seededSnapshotHash) await appSettings.set(MARINARA_PRESET_SNAPSHOT_KEY, seededSnapshotHash);
}
