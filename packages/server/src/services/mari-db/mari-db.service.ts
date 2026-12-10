import {
  partialInput,
  type PackageDocumentationRead,
  type StampedCapabilityCatalogPackage,
} from "@marinara-engine/shared";
import { readMarkdownHeading } from "../professor-mari/documentation-tools.js";
// ──────────────────────────────────────────────
// Professor Mari DB service
// ──────────────────────────────────────────────
import {
  hasChatMetadataSecretMask,
  redactStoredSecretsDeep,
  resolveChatMetadataSecretPlaceholders,
} from "../../utils/stored-secrets.js";
import {
  applyChatModelOverride,
  readChatDeletedModel,
  readChatFollowsMain,
  readChatModelOverride,
  resolveChatConnectionOrFallback,
} from "../generation/connection-resolution.js";
import { AsyncLocalStorage } from "node:async_hooks";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync, readFileSync, readdirSync, renameSync, rmSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { eq, inArray } from "../../db/file-query.js";
import type { DB } from "../../db/connection.js";
import { flushDB } from "../../db/connection.js";
import {
  assertCardMacros,
  assertEntryMacros,
  assertLiteralCardFields,
  assertLiteralEntryFields,
} from "./macro-lint.js";
import {
  badEnum,
  describeReceived,
  missingRecord,
  needArg,
  noteArgument,
  unknownActionMessage,
  withArgumentNotes,
} from "./tool-error.js";
import {
  CASCADE_DANGLING_EXEMPT_PREFIXES,
  CASCADES,
  FILE_BACKED_TABLES,
  getRegisteredFileTable,
  RETIRED_FILE_BACKED_TABLES,
} from "../../db/file-backed-store.js";
import { LEGACY_PERSONA_TABLE_NAMES, type LegacyPersonaTableName } from "../../db/legacy-persona-tables.js";
import { mapLegacyPersonaRow } from "../../db/persona-library-migration.js";
import { getFileTableConfig, isFileTable, type AnyFileColumn, type AnyFileTable } from "../../db/file-schema.js";
import * as schema from "../../db/schema/index.js";
import { getFileStorageDir, getMonorepoRoot, isCustomToolScriptEnabled } from "../../config/runtime-config.js";
import { logger } from "../../lib/logger.js";
import { chatIdForMariSession } from "../professor-mari/mari-session.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createChatsStorage, withChatSwipeSelectionQueue } from "../storage/chats.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createPromptsStorage } from "../storage/prompts.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { runLorebookTestScan, type LorebookTestBlockReason } from "../lorebook/test-scan.js";
import { loadLorebookIncludes } from "../lorebook/index.js";
import { findGenerationPromptPreset, previewGenerationParameters } from "../generation/parameter-preview.js";
import { summarizeAgentModels } from "../generation/agent-model-summary.js";
import { createLocalSidecarGenerationConnection } from "../generation/local-sidecar-generation-connection.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import {
  clearCharacterEmbeddedLorebook,
  embedLorebookIntoCharacter,
  resolveEmbeddedCharacterId,
  syncCharacterBookFromLorebook,
  type CharacterBookSyncOutcome,
} from "../lorebook/character-book-sync.js";
import {
  createMariInstructionsStorage,
  MAX_INSTRUCTION_CONTENT_LENGTH,
  MAX_INSTRUCTION_DESCRIPTION_LENGTH,
  MAX_INSTRUCTION_NAME_LENGTH,
} from "../storage/mari-instructions.storage.js";
import { newId, now } from "../../utils/id-generator.js";
import { normalizeThemeCss } from "../../utils/theme-css.js";
import { getMariImagesService } from "./mari-images.service.js";
import { buildOnboardingUpdate, describeCharacterOnboarding } from "./character-onboarding.js";
import { buildWardrobeUpdate, describeCharacterWardrobe } from "./character-wardrobe-ops.js";
import {
  buildCardFieldAlternativesUpdate,
  describeCardFieldAlternatives,
  dropChatPicks,
  parseCardFieldAlternatives,
  removedAlternativesNotice,
} from "./card-field-alternative-ops.js";
import { applyRulesetSheetPatch, describeRulesetSheet, withRulesetSheet } from "./ruleset-sheets.js";
import { readRulesetRegistry } from "../game/ruleset-registry.service.js";
import { executeWikiCli } from "../professor-mari/fandom-mediawiki/wiki-cli.js";
import {
  LIMITS,
  customAgentActivationSettingsSchema,
  PROFESSOR_MARI_ID,
  HOME_CUSTOM_WIDGET_LIMIT,
  HOME_CUSTOM_WIDGETS_SETTINGS_KEY,
  createPersonalExtensionSchema,
  homeCustomWidgetCatalogSchema,
  homeCustomWidgetDraftSchema,
  homeCustomWidgetSchema,
  normalizeLorebookCategory,
  normalizePersonalExtensionCapabilities,
  PERSONAL_EXTENSION_FULL_PAGE_CAPABILITY,
  scopedRegexModeSchema,
  serializeGamePresetStorySettings,
  type MariDbCommandResult,
  type MariDbMutationReadBack,
  type MariDbReadBackMismatch,
  type MariDbReadTruncation,
  type MariDbDiffSummary,
  type MariDbHistoryEntry,
  type MariDbPendingApproval,
  type MariDbRowChange,
  type MariDbValidationIssue,
  type MariDbValidationResult,
  MARI_PERMISSIONS_MODE_SETTINGS_KEY,
  MARI_RUNTIME_SETTINGS_KEY,
  MARI_SKILL_GATE_SETTINGS_KEY,
  PUSH_NOTIFICATION_SETTINGS_KEY,
  SPEECH_TO_TEXT_SETTINGS_KEY,
  TTS_SETTINGS_KEY,
  CHAT_METADATA_LOCAL_DESTINATION_KEYS,
  addsMusicDjFolderPath,
  TRANSLATOR_DEFAULTS_SETTINGS_KEY,
  createCustomToolSchema,
  createLorebookEntrySchema,
  lorebookDecisionModeSchema,
  parseLorebookDecisionActivation,
  BUILT_IN_AGENT_MANIFESTS,
  DEFAULT_AGENT_AUTHOR,
  BUILT_IN_AGENTS,
  LOCAL_SIDECAR_CONNECTION_ID,
  type AgentModelSummary,
  type AgentModelSummaryConnection,
  type GenerationFallbackNotice,
  compareCapabilityPackageVersions,
  type CapabilityPackageVersionNote,
  type InstalledCapabilityPackage,
  type BuiltInAgentManifest,
  type Lorebook,
  type LorebookEntry,
  type LorebookFolder,
  diagnoseReply,
  GENERATION_PARAMETER_SEND_KEYS,
  type CharacterData,
  cardFromPersona,
  personaFromCard,
  MARINARA_ARCHETYPES,
  MARINARA_CLASSIC_STRONG_PICKS,
  MARINARA_STATS,
  readMarinaraCardClassic,
  type ReplyCheckupCode,
  type ReplyCheckupInput,
  characterDataSchema,
  characterExtensionsSchema,
  normalizeWardrobeItems,
  WARDROBE_ITEMS_MAX,
  wardrobeItemSchema,
} from "@marinara-engine/shared";
import { guardMariDecisionWrites, MARI_DECISION_STATE_KEY } from "../professor-mari/decision-authoring.js";
import {
  lookupOfficialAgentCatalogPackage,
  type OfficialAgentCatalogLookupResult,
} from "../professor-mari/official-agent-knowledge.js";
import { capabilityPackageManager } from "../capability-packages/package-manager.service.js";
import { computePersonalExtensionHash } from "../extensions/personal-extension-hash.js";
import { HomeWidgetCatalogConflictError, replaceHomeWidgetCatalog } from "../home-widget-catalog.service.js";
import { createMariWherePredicate } from "./mari-where-expression.js";
import { runMariTransformSandbox } from "./mari-transform-sandbox.js";
import { reloadFeatureSettingsIfTouched } from "../features/feature-settings.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { encryptCustomToolWebhookUrl, ENCRYPTED_WEBHOOK_PREFIX } from "../../utils/custom-tool-webhook.js";
import { getProfessorMariWorkspaceSkillsService } from "../professor-mari/workspace-skills.service.js";
import { isStarterThemeId } from "../storage/starter-themes.js";

const STARTER_THEME_READ_ONLY =
  "Starter themes are read-only. Ask the user to click Clone + Edit on it in CSS Themes (that copy keeps its pictures), then edit the copy.";
const STARTER_THEME_ID_RESERVED = "Theme ids starting with starter- are for gallery downloads. Pick another id.";
import {
  completePersonaRow,
  personaRowFromStored,
  storedCardBase,
  storedPersonaFromRow,
  type PersonaStorageRow,
  type StoredPersonaRow,
} from "../personas/persona-card-storage.js";
import { migrateLegacyPersonaRow, personaRowNeedsCardMigration } from "../../db/persona-card-migration.js";
import { parseJsonArray, parseJsonRecord, isRecord } from "../../utils/large-json.js";
import { writeFileAtomic } from "../../utils/atomic-write.js";
import { markMariEditVersioned, mariEditNeedsVersion } from "./mari-edit-runs.js";

type Row = Record<string, unknown>;
type Table = AnyFileTable;
type Column = AnyFileColumn;
type ColumnMeta = {
  key: string;
  dbName: string;
  column: Column;
  primary: boolean;
  notNull: boolean;
};
type TableMeta = {
  name: string;
  table: Table;
  columns: ColumnMeta[];
  byKey: Map<string, ColumnMeta>;
  primaryKey: string | null;
};
type PlanChange = MariDbRowChange & {
  beforeRaw?: Row | null;
  afterRaw?: Row | null;
  apply: boolean;
  cascadeOf?: string;
  embeddedCharacterId?: string;
};
type Plan = {
  changes: PlanChange[];
  validation: MariDbValidationResult;
  summary: MariDbDiffSummary;
  operationHash: string;
  reason: string | null;
  request: ParsedMutationRequest;
  /**
   * L5 (#chat.updateMessage): set when this plan's apply went through chat storage's
   * addSwipe rather than the generic row engine. Restore must undo it the same way —
   * setActiveSwipe back to the old swipe, then removeSwipe the fixed one — never the
   * generic restorePlan() raw-row write-back, which never ran for this change.
   */
  chatSwipeFix?: { messageId: string; previousIndex: number; newIndex: number };
};
type ParsedMutationRequest = {
  kind:
    | "insert"
    | "patch"
    | "replace"
    | "delete"
    | "transform"
    | "theme-create"
    | "theme-update"
    | "theme-set-active"
    | "character-move-folder"
    | "preset-section-delete"
    | "preset-group-delete";
  table: string | "all";
  id?: string;
  characterId?: string;
  folderId?: string;
  where?: string;
  row?: Row;
  patch?: Row;
  scriptPath?: string;
  name?: string;
  css?: string;
  installedAt?: string;
  activate?: boolean;
  cwd?: string;
  apply: boolean;
  personalExtensionDraftMutation?: boolean;
  instructionMutation?: boolean;
  cascade: boolean;
  reason: string | null;
  generatedIds?: string[];
  relatedInserts?: Array<{ table: string; row: Row }>;
};
type PendingRecord = MariDbPendingApproval & {
  plan: Plan;
  command: string;
  historyId: string | null;
  journalPath: string | null;
};

function homeWidgetCatalogFromPlanRow(row: Row | null | undefined) {
  if (typeof row?.value !== "string") return homeCustomWidgetCatalogSchema.parse({ widgets: [] });
  return homeCustomWidgetCatalogSchema.parse(JSON.parse(row.value));
}

function singleHomeWidgetCatalogChange(plan: Plan): PlanChange | null {
  const applied = plan.changes.filter((change) => change.apply);
  if (
    applied.length !== 1 ||
    applied[0]?.table !== "app_settings" ||
    applied[0].id !== HOME_CUSTOM_WIDGETS_SETTINGS_KEY
  ) {
    return null;
  }
  return applied[0];
}

type MariCliEnvelope = {
  argv?: string[];
  command?: string;
  cwd?: string;
  sessionId?: string;
  // Set by Professor Mari's direct runtime (never by the HTTP route): checks a file path before mari images reads it.
  resolveReadPath?: (path: string) => string;
};

type MariAppDataActionEnvelope = Row & {
  action?: unknown;
  cwd?: string;
  sessionId?: string;
};

type CodeCommandContext = {
  command: string;
  sessionId: string;
  cwd?: string;
};

type ProcessRunResult = {
  command: string;
  cwd: string;
  ok: boolean;
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
  truncated: boolean;
};

const PREVIEW_LIMIT = 50;
const HISTORY_LIMIT = 50;
// #4813 (durable review): applied-review undo cards are persisted to disk so a Keep/Restore
// survives a restart instead of vanishing after a timer. Keep at most this many; prune ones past
// the retention window on load. The cap mirrors HISTORY_LIMIT.
const PENDING_REVIEW_LIMIT = HISTORY_LIMIT;
const PENDING_REVIEW_RETENTION_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const COMMAND_OUTPUT_LIMIT = 32_000;
const CODE_READ_TIMEOUT_MS = 30_000;
const CODE_CHECK_TIMEOUT_MS = 15 * 60 * 1000;
const FILE_BACKED_TABLE_SET = new Set<string>(FILE_BACKED_TABLES);
const THEME_TABLE = "custom_themes";
const THEME_ACTIVE_TRUE = "true";
const THEME_ACTIVE_FALSE = "false";
const BOOLEAN_FLAGS = new Set([
  "active",
  "activate",
  "apply",
  "cached",
  "cascade",
  "case-sensitive",
  "changed",
  "constant",
  "disable",
  "dry-run",
  "enable",
  "full",
  "global",
  "help",
  "jsonl",
  "match-whole-words",
  "no-case-sensitive",
  "no-constant",
  "no-global",
  "no-match-whole-words",
  "no-selective",
  "no-skip-wrap",
  "no-use-regex",
  "parsed",
  "patch",
  "raw",
  "resume",
  "selective",
  "skip-wrap",
  "staged",
  "strict",
  "tail",
  "use-regex",
]);
const DB_VALUE_FLAGS = new Set(["table", "limit", "offset", "where", "json", "json-file", "file", "reason"]);
const DB_BOOLEAN_FLAGS = new Set(["apply", "cascade", "dry-run", "help", "parsed"]);

/** `lorebook.testScan`: why a matched entry was held back, and the setting that changes it. */
const LOREBOOK_TEST_SCAN_FIXES: Record<LorebookTestBlockReason, string> = {
  secondary_keys: "Its secondary keys did not match: loosen `secondaryKeys`/`selectiveLogic` or turn off `selective`.",
  filters: "Its character, tag, or trigger filters exclude this chat.",
  conditions: "One of its activation conditions failed: say which.",
  group: "Another entry in its `group` won.",
  probability: "Its `probability` is 0, so it never fires.",
  recursion_only: "`delayUntilRecursion` is on and nothing recursive matched.",
  folder_disabled: "Its folder is turned off.",
  budget:
    "It matched, but the last reply's token budget left it out: raise the lorebook's Token Budget or move the entry earlier in `order`.",
};

/** `chat.diagnose`: the one fix Mari offers for a finding, so her every-round prompt need not map them. */
const REPLY_CHECKUP_FIXES: Partial<Record<ReplyCheckupCode, string>> = {
  cut_off: "Offer to raise Max Output Tokens: a reviewed `preset.update` of `parameters.maxTokens`.",
  card_large: "Offer to shorten the card: a reviewed `character.update`.",
  lore_budget_skipped: "Offer to move the entry earlier: a reviewed `lorebook.updateEntry` of its `order`.",
  prompt_sections_dropped: "Point to the model's Max context window, or offer to shorten the named preset sections.",
};
const DEFAULT_CHECKUP_FIX = "Point to Chat settings -> Advanced Parameters.";
/**
 * `chat.diagnose`: each sampler's on-screen label (GenerationParametersEditor), so Mari names the setting the
 * user sees; she repeated raw keys such as `maxTokens` when the result carried them.
 */
const GENERATION_PARAMETER_LABELS: Record<(typeof GENERATION_PARAMETER_SEND_KEYS)[number], string> = {
  temperature: "Temperature",
  maxTokens: "Max Output Tokens",
  topP: "Top P",
  topK: "Top K",
  minP: "Min P",
  frequencyPenalty: "Frequency",
  presencePenalty: "Presence",
  reasoningEffort: "Reasoning Effort",
  verbosity: "Verbosity",
};

/** `chat.diagnose`: how a reply ended, in words Mari can repeat. Unknown provider values pass through. */
function describeReplyEnd(finishReason: string | null | undefined): string | null {
  const reason = String(finishReason ?? "").toLowerCase();
  if (!reason) return null;
  if (["length", "max_tokens", "max_output_tokens"].includes(reason)) return "It was cut off at the output limit.";
  if (["stop", "end_turn", "stop_sequence"].includes(reason)) return "It ended on its own; nothing cut it.";
  return reason;
}

function truncateOutput(value: string, limit = COMMAND_OUTPUT_LIMIT): { text: string; truncated: boolean } {
  if (value.length <= limit) return { text: value, truncated: false };
  return { text: `${value.slice(0, limit)}\n… output truncated at ${limit} characters …`, truncated: true };
}

function appendLimited(
  current: string,
  chunk: string,
  limit = COMMAND_OUTPUT_LIMIT,
): { text: string; truncated: boolean } {
  if (current.length >= limit) return { text: current, truncated: true };
  const next = current + chunk;
  return truncateOutput(next, limit);
}

function displayCommand(bin: string, args: string[]) {
  return [bin, ...args].map((part) => (/[\s"']/.test(part) ? JSON.stringify(part) : part)).join(" ");
}

function runProcess(
  bin: string,
  args: string[],
  options: { cwd: string; timeoutMs: number },
): Promise<ProcessRunResult> {
  const startedAt = Date.now();
  const command = displayCommand(bin, args);
  return new Promise((resolveRun) => {
    let stdout = "";
    let stderr = "";
    let truncated = false;
    let settled = false;
    let timedOut = false;

    const useWindowsCommand = process.platform === "win32" && bin === "pnpm";
    const windowsCommand = useWindowsCommand
      ? [bin, ...args]
          .map((part) => {
            if (!/^[A-Za-z0-9@._/:=+-]+$/u.test(part)) {
              throw new Error(`Unsupported character in command argument: ${part}`);
            }
            return part;
          })
          .join(" ")
      : "";
    const child = spawn(
      useWindowsCommand ? (process.env.ComSpec ?? "cmd.exe") : bin,
      useWindowsCommand ? ["/d", "/s", "/c", windowsCommand] : args,
      {
        cwd: options.cwd,
        env: process.env,
        windowsHide: true,
      },
    );

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, options.timeoutMs);
    timer.unref?.();

    const finish = (exitCode: number | null, signal: NodeJS.Signals | null, spawnError?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (spawnError) {
        stderr = stderr ? `${stderr}\n${spawnError.message}` : spawnError.message;
      }
      resolveRun({
        command,
        cwd: options.cwd,
        ok: exitCode === 0 && !timedOut && !spawnError,
        exitCode,
        signal,
        stdout,
        stderr,
        durationMs: Date.now() - startedAt,
        timedOut,
        truncated,
      });
    };

    child.stdout?.on("data", (chunk: Buffer) => {
      const result = appendLimited(stdout, chunk.toString());
      stdout = result.text;
      truncated ||= result.truncated;
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      const result = appendLimited(stderr, chunk.toString());
      stderr = result.text;
      truncated ||= result.truncated;
    });
    child.on("error", (err) => finish(null, null, err));
    child.on("close", (code, signal) => finish(code, signal));
  });
}

/**
 * Git also takes a folder holding HEAD, objects and refs as a bare repository and runs commands its config names, such
 * as core.fsmonitor on status. Professor Mari can write those files in her workspace, but never a .git, so git runs
 * only from the folder holding the nearest .git at or above cwd, and not at all when there is none. There git finds
 * that .git before it would look at the folder itself, and still refuses one another account owns (safe.directory),
 * which it skips for a .git named through GIT_DIR.
 */
function runGit(args: string[], cwd: string): Promise<ProcessRunResult> {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git"))) {
      // A stray or broken .git (say one in /tmp) makes git itself say "not a git repository", worded differently by
      // git version and file system; say it the same way as when there is no .git at all.
      return runProcess("git", args, { cwd: dir, timeoutMs: CODE_READ_TIMEOUT_MS }).then((result) =>
        !result.ok && /not a git repository/iu.test(result.stderr) ? { ...result, stderr: noGitRepository(cwd) } : result,
      );
    }
    if (dir === dirname(dir)) break;
  }
  return Promise.resolve({
    command: displayCommand("git", args),
    cwd,
    ok: false,
    exitCode: null,
    signal: null,
    stdout: "",
    stderr: noGitRepository(cwd),
    durationMs: 0,
    timedOut: false,
    truncated: false,
  });
}

function noGitRepository(cwd: string): string {
  return `No Git repository (.git) at or above ${cwd}.`;
}

function parseGitStatusFiles(status: string): string[] {
  const files = new Set<string>();
  for (const line of status.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("##")) continue;
    const raw = line.slice(3).trim();
    if (!raw) continue;
    const renamed = raw.split(" -> ");
    files.add(renamed[renamed.length - 1] ?? raw);
  }
  return [...files].sort((a, b) => a.localeCompare(b));
}

async function readPackageVersion(cwd: string): Promise<string | null> {
  try {
    const pkg = JSON.parse(await readFile(resolve(cwd, "package.json"), "utf8")) as { version?: unknown };
    return typeof pkg.version === "string" ? pkg.version : null;
  } catch {
    return null;
  }
}

// The parent→child delete graph is imported from db/file-backed-store.ts (the
// single source of truth) so cascade deletes and the dangling-reference
// validator never drift from the real relations again.

// Columns stored as JSON text. Ground truth is the file-table definition in
// db/schema/* — these are plain text() columns whose JSON-ness only exists in
// their doc comments, so this map cannot be derived automatically. Keep it in
// sync with the schema when columns change.
const JSON_COLUMNS: Record<string, readonly string[]> = {
  characters: ["data"],
  character_card_versions: ["data"],
  persona_card_versions: ["data"],
  personas: ["data"],
  character_groups: ["characterIds"],
  persona_groups: ["personaIds"],
  chats: ["characterIds", "metadata"],
  messages: ["extra"],
  message_swipes: ["extra"],
  memory_chunks: ["embedding"],
  lorebooks: ["scope", "tags", "imageCrop"],
  library_folders: ["itemIds"],
  lorebook_entries: [
    "keys",
    "images",
    "secondaryKeys",
    "characterFilterIds",
    "characterTagFilters",
    "generationTriggerFilters",
    "additionalMatchingSources",
    "relationships",
    "dynamicState",
    "activationConditions",
    "schedule",
    "embedding",
    "sourceMessageRefs",
    "previousSourceMessageRefs",
  ],
  prompt_presets: ["sectionOrder", "groupOrder", "variableGroups", "variableValues", "parameters", "defaultChoices"],
  prompt_sections: ["markerConfig"],
  choice_blocks: ["options"],
  chat_presets: ["settings"],
  // comfyuiWorkflow must be valid JSON by contract: image-generation.ts throws
  // "Invalid ComfyUI workflow JSON" on parse failure (placeholders live inside
  // string values). treatAsLocalEndpoint is a boolean-as-text, not JSON.
  api_connections: ["defaultParameters", "comfyuiWorkflow"],
  agent_configs: ["settings"],
  agent_runs: ["resultData"],
  agent_memory: ["value"],
  custom_tools: ["parametersSchema"],
  installed_extensions: ["capabilities", "revisions"],
  game_state_snapshots: [
    "presentCharacters",
    "recentEvents",
    "playerStats",
    "personaStats",
    "personaPools",
    "manualOverrides",
    "fieldLocks",
  ],
  game_checkpoints: ["snapshotData", "spatialSnapshotData"],
  chat_images: ["generation"],
  character_images: ["generation"],
  persona_images: ["generation"],
  // Assets and custom themes have no JSON columns.
  game_engine_state: ["state"],
  regex_scripts: ["trimStrings", "placement", "targetCharacterIds", "targetPromptPresetIds"],
};

function buildTableMeta(table: Parameters<typeof getFileTableConfig>[0]): TableMeta {
  const config = getFileTableConfig(table);
  const columns = config.columns.map((column) => ({
    key: column.key,
    dbName: column.name,
    column,
    primary: column.primary,
    notNull: column.isNotNull,
  }));
  return {
    name: config.name,
    table,
    columns,
    byKey: new Map(columns.map((column) => [column.key, column])),
    primaryKey: columns.find((column) => column.primary)?.key ?? null,
  };
}

function buildTableMetas() {
  const metas = new Map<string, TableMeta>();
  for (const candidate of Object.values(schema)) {
    if (!isFileTable(candidate)) continue;
    const meta = buildTableMeta(candidate);
    if (FILE_BACKED_TABLE_SET.has(meta.name)) metas.set(meta.name, meta);
  }
  return metas;
}

const TABLE_METAS = buildTableMetas();
const AGENT_PHASES = new Set(["pre_generation", "parallel", "post_processing"]);
const TOOL_EXECUTION_TYPES = new Set(["webhook", "static", "script"]);
const BOOLEAN_TEXT_VALUES = new Set(["true", "false"]);

function clone<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * An update that leaves the row as it was, apart from its timestamp (#6842). A field that is
 * null on one side and absent on the other is empty either way: a replace row omits columns
 * such as `embedding` that the stored row holds as null.
 */
function isUnchangedRow(change: PlanChange): boolean {
  if (change.action !== "update" && change.action !== "replace") return false;
  if (!change.before || !change.after) return false;
  const withoutEmpty = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(withoutEmpty);
    if (!isRecord(value)) return value;
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, field]) => field !== null && field !== undefined)
        .map(([key, field]) => [key, withoutEmpty(field)]),
    );
  };
  const { updatedAt: _beforeStamp, ...before } = change.before;
  const { updatedAt: _afterStamp, ...after } = change.after;
  return stableJson(withoutEmpty(before)) === stableJson(withoutEmpty(after));
}

/** A review whose every change is to Professor Mari's own built-in card (#6842). */
function onlyEditsBuiltInMariCard(record: { plan: Plan }): boolean {
  const changes = record.plan.changes;
  return (
    changes.length > 0 && changes.every((change) => change.table === "characters" && change.id === PROFESSOR_MARI_ID)
  );
}

function stableJson(value: unknown): string {
  return JSON.stringify(sortForHash(value));
}

function sortForHash(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortForHash);
  if (!isRecord(value)) return value;
  const out: Row = {};
  for (const key of Object.keys(value).sort()) out[key] = sortForHash(value[key]);
  return out;
}

function hash(value: unknown): string {
  return createHash("sha256").update(stableJson(value)).digest("hex");
}

function parseJsonMaybe(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[") && trimmed !== "null") return value;
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return value;
  }
}

function jsonColumnSet(table: string) {
  return new Set(JSON_COLUMNS[table] ?? []);
}

// JSON columns of the flat persona view the persona actions read and write. On disk a persona
// row keeps its authored card in `data` (storage format 11); the persona actions convert.
const PERSONA_VIEW_JSON_COLUMNS = [
  "avatarCrop",
  "trackerCardColors",
  "personaStats",
  "tags",
  "savedStatusOptions",
  "nameAliases",
  "convoBehavior",
  "cardFieldAlternatives",
] as const;

/** Flat persona view with its JSON columns parsed, as the persona actions show it. */
function parsePersonaView(row: PersonaStorageRow): Row {
  const out: Row = { ...row };
  for (const key of PERSONA_VIEW_JSON_COLUMNS) out[key] = parseJsonMaybe(out[key]);
  return out;
}

/** Re-serialize the JSON columns a persona action set on the flat view. */
function serializePersonaView(row: Row): Row {
  const out: Row = { ...row };
  for (const key of PERSONA_VIEW_JSON_COLUMNS) {
    const value = out[key];
    if (value !== undefined && value !== null && typeof value !== "string") out[key] = JSON.stringify(value);
  }
  return out;
}

function parseRow(table: string, row: Row): Row {
  const jsonCols = jsonColumnSet(table);
  const out: Row = { ...row };
  for (const key of jsonCols) {
    if (Object.prototype.hasOwnProperty.call(out, key)) out[key] = parseJsonMaybe(out[key]);
  }
  return out;
}

function tryParseJsonColumn(row: Row, key: string): unknown {
  if (!Object.prototype.hasOwnProperty.call(row, key)) return undefined;
  const value = row[key];
  if (value === null || value === undefined || value === "") return undefined;
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}

function parseRequiredJsonObjectInput(rawJson: string, label: string): Row {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson) as unknown;
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(`${label} is not valid JSON: ${reason}`);
  }
  if (Array.isArray(parsed)) {
    throw new Error(
      `${label} must be one JSON object, not an array. Do not pass tables/characters.json; use a temp file containing one CharacterData object, or use mari db for raw row/table edits.`,
    );
  }
  if (!isRecord(parsed)) throw new Error(`${label} must be a JSON object.`);
  return parsed;
}

function toBooleanText(value: unknown): unknown {
  if (typeof value === "boolean") return String(value);
  if (typeof value === "number" && (value === 0 || value === 1)) return value === 1 ? "true" : "false";
  if (typeof value !== "string") return value;
  const normalized = value.trim().toLowerCase();
  return BOOLEAN_TEXT_VALUES.has(normalized) ? normalized : value;
}

function normalizeAgentConfigWriteRow(row: Row): Row {
  const out: Row = { ...row };
  if (out.description === undefined) out.description = "";
  if (out.connectionId === undefined) out.connectionId = null;
  if (out.imagePath === undefined) out.imagePath = null;
  if (out.promptTemplate === undefined) out.promptTemplate = "";
  if (out.settings === undefined) out.settings = {};
  if (typeof out.phase === "string" && out.phase.trim().toLowerCase() === "inactive") {
    out.phase = "post_processing";
  } else if (typeof out.phase === "string") {
    out.phase = out.phase.trim();
  }
  out.enabled = "true";
  return out;
}

function normalizeCustomToolWriteRow(row: Row): Row {
  const out: Row = { ...row };
  if (out.description === undefined) out.description = "";
  if (out.parametersSchema === undefined) out.parametersSchema = {};
  if (out.executionType === undefined) out.executionType = "static";
  if (out.webhookUrl === undefined) out.webhookUrl = null;
  if (out.staticResult === undefined) out.staticResult = null;
  if (out.scriptBody === undefined) out.scriptBody = null;
  out.includeHiddenContext = out.includeHiddenContext === undefined ? "false" : toBooleanText(out.includeHiddenContext);
  out.enabled = out.enabled === undefined ? "true" : toBooleanText(out.enabled);
  return out;
}

function secureCustomToolRequestForStorage(
  request: ParsedMutationRequest,
  encryptedWebhooks: ReadonlyMap<string, string>,
): void {
  const secureRow = (row: Row | undefined) => {
    if (!row || typeof row.webhookUrl !== "string") return;
    row.webhookUrl = encryptedWebhooks.get(row.webhookUrl) ?? encryptCustomToolWebhookUrl(row.webhookUrl);
  };
  if (request.table === "custom_tools") {
    secureRow(request.row);
    secureRow(request.patch);
  }
  for (const related of request.relatedInserts ?? []) {
    if (related.table === "custom_tools") secureRow(related.row);
  }
}

function commandForStorage(request: ParsedMutationRequest, command: string): string {
  const hasWebhookCredential =
    (request.table === "custom_tools" &&
      [request.row?.webhookUrl, request.patch?.webhookUrl].some((value) => typeof value === "string" && value)) ||
    (request.relatedInserts ?? []).some(
      (related) =>
        related.table === "custom_tools" && typeof related.row.webhookUrl === "string" && related.row.webhookUrl,
    );
  return hasWebhookCredential ? `mari db ${request.kind} ${request.table} [webhook credential redacted]` : command;
}

function normalizeWriteRow(table: string, row: Row): Row {
  if (table === "agent_configs") return normalizeAgentConfigWriteRow(row);
  if (table === "custom_tools") return normalizeCustomToolWriteRow(row);
  return { ...row };
}

function serializeRow(table: string, row: Row): Row {
  const jsonCols = jsonColumnSet(table);
  const out: Row = normalizeWriteRow(table, row);
  for (const key of jsonCols) {
    if (!Object.prototype.hasOwnProperty.call(out, key)) continue;
    const value = out[key];
    if (value === undefined) continue;
    if (value === null) {
      out[key] = null;
    } else if (typeof value !== "string") {
      out[key] = JSON.stringify(value);
    }
  }
  return out;
}

// L5: exported for the regression lane (raw mari db writes to messages/message_swipes must be
// refused, pointing the caller at chat.updateMessage instead).
export function guardRawMessageTableWrite(table: string | undefined): void {
  if (table === "messages" || table === "message_swipes") {
    throw new Error(
      `Raw mari db writes to "${table}" are refused. Use chat.updateMessage to fix an assistant or narrator reply as a new swipe instead of editing message rows directly.`,
    );
  }
}

/**
 * L5/L7: the tables a transform runs over. parseMutation only guards positionals[0], which for
 * `transform all <script>` is the literal "all", so "all" expands here and skips the message tables:
 * raw writes there are refused, and the untrusted script only ever gets the tables it may change.
 * A named message table still throws.
 */
export function resolveTransformTables(table: string): string[] {
  if (table !== "all") {
    guardRawMessageTableWrite(table);
    return [table];
  }
  return FILE_BACKED_TABLES.filter(
    (name) => name !== "messages" && name !== "message_swipes" && !RETIRED_FILE_BACKED_TABLES.has(name),
  );
}

/**
 * A pending review saved before storage format 11 holds flat persona snapshots. Restore writes
 * `beforeRaw` through the current schema's columns and compares `afterRaw` the same way, so
 * convert both to the stored shape, or Restore brings back an empty persona.
 */
function migrateLegacyPersonaSnapshots(changes: PlanChange[]): void {
  for (const change of changes) {
    if (change.table === "personas") {
      if (change.beforeRaw && personaRowNeedsCardMigration(change.beforeRaw)) {
        change.beforeRaw = migrateLegacyPersonaRow(change.beforeRaw);
      }
      if (change.afterRaw && personaRowNeedsCardMigration(change.afterRaw)) {
        change.afterRaw = migrateLegacyPersonaRow(change.afterRaw);
      }
    }
    // Storage format 12 (#10015): a review saved before it names the persona tables. Its rows now
    // live in the character tables, ids unchanged, so Restore writes them there.
    if (!LEGACY_PERSONA_TABLE_NAMES.includes(change.table as LegacyPersonaTableName)) continue;
    const legacyTable = change.table as LegacyPersonaTableName;
    let destination = change.table;
    if (change.beforeRaw) {
      const mapped = mapLegacyPersonaRow(legacyTable, change.beforeRaw);
      destination = mapped.table;
      change.beforeRaw = mapped.row;
    }
    if (change.afterRaw) {
      const mapped = mapLegacyPersonaRow(legacyTable, change.afterRaw);
      destination = mapped.table;
      change.afterRaw = mapped.row;
    }
    change.table = destination;
    if (change.beforeRaw) change.before = parseRow(change.table, change.beforeRaw);
    if (change.afterRaw) change.after = parseRow(change.table, change.afterRaw);
  }
}

function protectPromptPresetSystemKeys(changes: PlanChange[]): void {
  for (const change of changes) {
    if (change.table !== "prompt_presets" || !change.afterRaw) continue;
    change.afterRaw.systemKey =
      change.action === "insert"
        ? ""
        : typeof change.beforeRaw?.systemKey === "string"
          ? change.beforeRaw.systemKey
          : "";
    delete change.afterRaw.system_key;
    change.after = parseRow(change.table, change.afterRaw);
  }
}

const dataUrlBytes = (src: unknown) =>
  typeof src === "string" ? Math.floor(((src.length - src.indexOf(",") - 1) * 3) / 4) : 0;

/**
 * The theme package as Mari reads it: names and sizes, never the picture or font data. A starter's
 * package is several MB of base64 that would fill her context and that she can't use as text anyway.
 */
export function summarizeThemeMeta(raw: unknown): Row | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  let meta: Record<string, unknown>;
  try {
    meta = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { unreadable: true };
  }
  const list = (value: unknown) => (Array.isArray(value) ? (value as Array<Record<string, unknown>>) : []);
  const { images, backgrounds, fonts, thumbnail, ...rest } = meta;
  return {
    ...rest,
    images: list(images).map((image) => ({
      name: image.name,
      bytes: dataUrlBytes(image.src),
      css: `url("theme:${String(image.name)}")`,
    })),
    backgrounds: list(backgrounds).map((background) => ({
      name: background.name,
      bytes: dataUrlBytes(background.src),
    })),
    fonts: list(fonts).map((font) => ({ family: font.family, license: font.license, bytes: dataUrlBytes(font.src) })),
    thumbnail: thumbnail ? { bytes: dataUrlBytes(thumbnail) } : null,
    packageBytes: Buffer.byteLength(raw, "utf8"),
  };
}

function parseThemeRow(row: Row): Row {
  const parsed = parseRow(THEME_TABLE, row);
  return {
    ...parsed,
    css: typeof parsed.css === "string" ? normalizeThemeCss(parsed.css) : parsed.css,
    isActive: row.isActive === THEME_ACTIVE_TRUE,
    meta: summarizeThemeMeta(parsed.meta),
  };
}

function summarizeThemeRow(row: Row): Row {
  const parsed = parseThemeRow(row);
  const css = typeof row.css === "string" ? row.css : "";
  return {
    id: parsed.id,
    name: parsed.name,
    isActive: parsed.isActive,
    cssLength: css.length,
    installedAt: parsed.installedAt,
    updatedAt: parsed.updatedAt,
  };
}

function knownColumnPatch(meta: TableMeta, row: Row): Row {
  const out: Row = {};
  for (const column of meta.columns) {
    if (Object.prototype.hasOwnProperty.call(row, column.key)) out[column.key] = row[column.key];
  }
  return out;
}

// #5754 follow-up: the post-apply read-back compares persisted values against
// what the plan asserted. Key order must not matter for JSON-ish columns, so
// compare via the file's existing stable serialization (stableJson above)
// instead of reference or strict equality.
export function readBackValuesMatch(persisted: unknown, intended: unknown): boolean {
  if (persisted === intended) return true;
  return stableJson(persisted ?? null) === stableJson(intended ?? null);
}

// A capped sample keeps the echoed mismatches token-lean; mismatchCount still
// reports the true total, and each echoed value is size-capped too - a
// mismatched lorebook entry body must not flood the command output.
const READ_BACK_MISMATCH_LIMIT = 5;
const READ_BACK_VALUE_LIMIT = 300;

function compactReadBackValue(value: unknown): unknown {
  const text = typeof value === "string" ? value : stableJson(value ?? null);
  return text.length > READ_BACK_VALUE_LIMIT ? `${text.slice(0, READ_BACK_VALUE_LIMIT)}… (truncated)` : value;
}

// Thrown by restorePlan (#4852 F2) when a row a Restore would revert was changed by a newer
// write after this review applied. Caught in restoreAppliedReview so the newer data is left
// untouched and the pending review survives instead of silently clobbering it.
class RestoreStateChangedError extends Error {}

// Optimistic-concurrency check for Restore. `afterRaw` is the exact serialized row this review
// wrote at apply time (a full row, or null for a delete); `current` is the live row read inside
// the restore transaction. Returns true when the live state has diverged from what this review
// applied, meaning restoring would overwrite a newer edit.
//
// Compared ONLY over the columns present in this review's afterRaw snapshot (via
// knownColumnPatch(meta, afterRaw), NOT knownColumnPatch(current), which the file-native store
// can pad with extra null columns the review never wrote, producing false conflicts). applyPlan
// writes knownColumnPatch(meta, afterRaw) verbatim, so immediately post-apply the stored row's
// known columns equal afterRaw's; any later divergence is a real newer write.
function restoreRowSuperseded(meta: TableMeta, current: Row | null, afterRaw: Row | null): boolean {
  if (afterRaw == null) return current != null; // delete-undo: a newer write re-created the row
  if (current == null) return true; // a newer write deleted the row this review left in place
  const expected = knownColumnPatch(meta, afterRaw);
  for (const key of Object.keys(expected)) {
    // A memory's on/off switch ("Turn on") and the updatedAt it bumps are the user's own toggle, not a
    // newer edit Undo must protect, and restoreChanges keeps the live switch.
    if (meta.name === "mari_instructions" && (key === "enabled" || key === "updatedAt")) continue;
    if ((current[key] ?? null) !== (expected[key] ?? null)) return true;
  }
  return false;
}

function deepMerge(base: unknown, patch: unknown): unknown {
  if (!isRecord(base) || !isRecord(patch) || Array.isArray(base) || Array.isArray(patch)) return clone(patch);
  const out: Row = { ...clone(base) };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      delete out[key];
      continue;
    }
    out[key] = isRecord(out[key]) && isRecord(value) ? deepMerge(out[key], value) : clone(value);
  }
  return out;
}

function getMeta(table: string): TableMeta {
  let meta = TABLE_METAS.get(table);
  if (!meta) {
    // Capability packages register their tables after this module loads (registerTables).
    const registered = getRegisteredFileTable(table);
    if (!registered) throw new Error(`Unknown file-backed table: ${table}`);
    meta = buildTableMeta(registered);
    TABLE_METAS.set(table, meta);
  }
  return meta;
}

function getPrimary(meta: TableMeta): string {
  if (!meta.primaryKey) throw new Error(`Table ${meta.name} does not expose a primary key`);
  return meta.primaryKey;
}

function rowId(meta: TableMeta, row: Row): string {
  const key = getPrimary(meta);
  const value = row[key];
  return value == null ? "" : String(value);
}

// #7999: an unreadable limit or offset is refused, and one that had to be changed says so in
// the result, so a lowered limit cannot pass for the whole list.
function normalizeLimit(value: unknown, fallback: number, max: number) {
  if (value === undefined || value === null || value === "") return fallback;
  // Floor first, so a fraction below 1 falls back instead of becoming an empty page (#7407).
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed)) {
    throw new Error(
      `"limit" must be a number from 1 to ${max} (${describeReceived(value)}). Leave it out for ${fallback}.`,
    );
  }
  if (parsed <= 0) {
    noteArgument(`"limit" ${String(value)} is below 1, so the default ${fallback} was used.`);
    return fallback;
  }
  if (parsed > max) {
    noteArgument(
      `"limit" ${String(value)} is above this read's maximum, so ${max} was used: this may not be everything.`,
    );
    return max;
  }
  return parsed;
}

function normalizeOffset(value: unknown) {
  if (value === undefined || value === null || value === "") return 0;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(
      `"offset" must be a whole number of 0 or more (${describeReceived(value)}). Leave it out to start at the beginning.`,
    );
  }
  if (parsed < 0) {
    noteArgument(`"offset" ${String(value)} is below 0, so 0 was used.`);
    return 0;
  }
  return Math.floor(parsed);
}

function parseChatRangeInteger(value: string | undefined, flag: string, options: { minimum: number; maximum: number }) {
  if (value === undefined) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < options.minimum || parsed > options.maximum) {
    throw new Error(`--${flag} must be an integer from ${options.minimum} to ${options.maximum}`);
  }
  return parsed;
}

function validationFromIssues(issues: MariDbValidationIssue[]): MariDbValidationResult {
  const errors = issues.filter((issue) => issue.level === "error");
  const notices = issues.filter((issue) => issue.level === "notice");
  const infos = issues.filter((issue) => issue.level === "info");
  return { status: errors.length > 0 ? "blocked" : "passed", errors, notices, infos };
}

/**
 * A persona preview shows the flat persona view, like every other persona surface, so the change
 * receipt and in-field review name persona fields (`backstory`, `creatorNotes`), not card keys
 * (`extensions`, `creator_notes`). Restore works from `beforeRaw` / `afterRaw`, not from this.
 */
/**
 * A change to a persona card. Personas are `characters` rows with `library: "persona"` since storage
 * format 12 (#10015); reviews and previews still call them personas, so the persona editor opens.
 */
function isPersonaCardChange(table: string, beforeRaw: Row | null | undefined, afterRaw: Row | null | undefined) {
  return table === "characters" && (afterRaw ?? beforeRaw)?.library === "persona";
}

function personaPreviewRow(raw: Row | null | undefined, parsed: Row | null | undefined): Row | null {
  const source = raw ?? parsed;
  if (!source) return null;
  const stored = isRecord(source.data) ? { ...source, data: JSON.stringify(source.data) } : source;
  return parsePersonaView(personaRowFromStored({ ...stored, isActive: "false" } as unknown as StoredPersonaRow));
}

function summaryForChanges(changes: PlanChange[]): MariDbDiffSummary {
  const preview = changes.slice(0, PREVIEW_LIMIT).map(({ table, id, action, before, after, beforeRaw, afterRaw }) =>
    isPersonaCardChange(table, beforeRaw, afterRaw)
      ? {
          table: "personas",
          id,
          action,
          before: personaPreviewRow(beforeRaw, before),
          after: personaPreviewRow(afterRaw, after),
        }
      : { table, id, action, before: before ?? null, after: after ?? null },
  );
  const affectedTables: Record<string, number> = {};
  for (const change of changes) {
    const label = isPersonaCardChange(change.table, change.beforeRaw, change.afterRaw) ? "personas" : change.table;
    affectedTables[label] = (affectedTables[label] ?? 0) + 1;
  }
  return {
    matchedRows: changes.length,
    affectedRows: changes.length,
    insertedRows: changes.filter((change) => change.action === "insert").length,
    updatedRows: changes.filter((change) => change.action === "update").length,
    replacedRows: changes.filter((change) => change.action === "replace").length,
    deletedRows: changes.filter((change) => change.action === "delete").length,
    affectedTables,
    preview,
    truncated: changes.length > PREVIEW_LIMIT,
  };
}

function formatCommand(argv: string[] | undefined, fallback: string | undefined) {
  if (fallback?.trim()) return fallback.trim();
  return ["mari", ...(argv ?? [])]
    .map((part) => (/\s/.test(part) ? JSON.stringify(part) : part))
    .join(" ")
    .trim();
}

function parseArgs(args: string[], knownValueFlags?: ReadonlySet<string>, booleanFlags = BOOLEAN_FLAGS) {
  const positionals: string[] = [];
  const flags = new Map<string, string | boolean>();
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (arg === "--") {
      positionals.push(...args.slice(i + 1));
      break;
    }
    const name = arg.slice(2).split("=", 1)[0]!;
    if (!arg.startsWith("--") || (knownValueFlags && !knownValueFlags.has(name) && !booleanFlags.has(name))) {
      positionals.push(arg);
      continue;
    }
    const eqIndex = arg.indexOf("=");
    if (eqIndex > 2) {
      flags.set(arg.slice(2, eqIndex), arg.slice(eqIndex + 1));
      continue;
    }
    const next = args[i + 1];
    if (next !== undefined && !next.startsWith("--") && !booleanFlags.has(name)) {
      flags.set(name, next);
      i += 1;
    } else {
      flags.set(name, true);
    }
  }
  return { positionals, flags };
}

function flagString(flags: Map<string, string | boolean>, name: string): string | undefined {
  const value = flags.get(name);
  return typeof value === "string" ? value : undefined;
}

function hasFlag(flags: Map<string, string | boolean>, name: string): boolean {
  return flags.has(name) && flags.get(name) !== false;
}

/**
 * Whether `mari code <args>` answers with its help text. Professor Mari's shell asks the same question to decide
 * whether `mari code check` goes to the sandbox, so the two can never read the arguments differently.
 */
export function isMariCodeHelpArgs(args: string[]) {
  const sub = args[0];
  if (!sub || sub === "help" || sub === "--help" || sub === "-h") return true;
  return hasFlag(parseArgs(args.slice(1)).flags, "help");
}

// An on/off flag: bare means on, `--flag=true|false` sets it, anything else is refused. Before, any
// value counted as on, so `--skip-wrap=false` turned the switch on.
function switchFlag(flags: Map<string, string | boolean>, name: string): boolean | undefined {
  const value = flags.get(name);
  if (value === undefined || value === false) return undefined;
  if (value === true) return true;
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  throw new Error(`--${name} takes no value, or =true / =false; got "${value}"`);
}

// #4812: map `mari presets` CLI flags to the data object the preset.* app_data actions accept, so
// the CLI delegates to executePresetAction instead of reimplementing every child edit. Extra keys
// are harmless — each action's field list keeps only what it uses.
function presetDataFromFlags(flags: Map<string, string | boolean>): Row {
  const data: Row = {};
  const setStr = (flag: string, key: string) => {
    const value = flagString(flags, flag);
    if (value !== undefined) data[key] = value;
  };
  const setNum = (flag: string, key: string) => {
    const value = flagString(flags, flag);
    if (value === undefined || value.trim() === "") return;
    const parsed = Number(value);
    if (Number.isNaN(parsed)) throw new Error(`--${flag} must be a number, got "${value}"`);
    data[key] = parsed;
  };
  setStr("name", "name");
  setStr("content", "content");
  setStr("role", "role");
  setStr("identifier", "identifier");
  setStr("group-id", "groupId");
  setStr("parent-group-id", "parentGroupId");
  setStr("injection-position", "injectionPosition");
  setNum("injection-depth", "injectionDepth");
  setNum("injection-order", "injectionOrder");
  setNum("order", "order");
  setStr("variable-name", "variableName");
  setStr("question", "question");
  setStr("separator", "separator");
  setStr("display-mode", "displayMode");
  setStr("option-sort", "optionSort");
  setNum("sort-order", "sortOrder");
  const setSwitch = (flag: string, key: string, onMeans: boolean) => {
    const value = switchFlag(flags, flag);
    if (value !== undefined) data[key] = value === onMeans;
  };
  setSwitch("enable", "enabled", true);
  setSwitch("disable", "enabled", false);
  setSwitch("marker", "isMarker", true);
  setSwitch("skip-wrap", "skipWrap", true);
  setSwitch("no-skip-wrap", "skipWrap", false);
  setSwitch("multi-select", "multiSelect", true);
  setSwitch("random-pick", "randomPick", true);
  const options = flagString(flags, "options");
  if (options !== undefined) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(options);
    } catch {
      parsed = undefined;
    }
    data.options = Array.isArray(parsed)
      ? parsed
      : options
          .split(",")
          .map((option) => option.trim())
          .filter(Boolean);
  }
  return data;
}

// Exported so callers outside this module can compare against the same normalized action name the
// dispatch table itself uses.
export function normalizeAppDataActionName(action: string): string {
  let key = action
    .trim()
    .toLowerCase()
    .replace(/[-_\s]+/g, "");
  key = key
    .replace(/^characters\./, "character.")
    .replace(/^personas\./, "persona.")
    .replace(/^lorebooks\./, "lorebook.")
    .replace(/^themes\./, "theme.")
    .replace(/^personalextensions\./, "personalextension.")
    .replace(/^agents\./, "agent.")
    .replace(/^chats\./, "chat.")
    .replace(/^presets\./, "preset.")
    .replace(/^promptpresets\./, "preset.");
  const aliases: Record<string, string> = {
    "lorebook.entry.add": "lorebook.addentry",
    "lorebook.entry.create": "lorebook.addentry",
    "lorebook.entries.add": "lorebook.addentry",
    "lorebook.entries.create": "lorebook.addentry",
    "lorebook.entry.get": "lorebook.getentry",
    "lorebook.entries.get": "lorebook.getentry",
    "lorebook.entry.update": "lorebook.updateentry",
    "lorebook.entries.update": "lorebook.updateentry",
    "lorebook.entry.delete": "lorebook.deleteentry",
    "lorebook.entries.delete": "lorebook.deleteentry",
    "lorebook.entry.remove": "lorebook.deleteentry",
    "lorebook.entries.remove": "lorebook.deleteentry",
    "lorebook.removeentry": "lorebook.deleteentry",
    "character.linklorebook": "lorebook.linkcharacter",
    "persona.wardrobe.get": "character.wardrobe.get",
    "persona.wardrobe.update": "character.wardrobe.update",
    "persona.alternatives.get": "character.alternatives.get",
    "persona.alternatives.update": "character.alternatives.update",
    "persona.movetofolder": "character.movetofolder",
    "character.unlinklorebook": "lorebook.unlinkcharacter",
    "theme.set": "theme.setactive",
    "theme.activate": "theme.setactive",
    "promptpreset.list": "preset.list",
    "promptpreset.get": "preset.get",
    "promptpreset.search": "preset.search",
    "promptpreset.create": "preset.create",
    "promptpreset.update": "preset.update",
  };
  return aliases[key] ?? key;
}

// Canonical sub-actions per namespace. Only used to tell a caller what is valid when a name did
// not match; dispatch still goes through the switch below.
const CHARACTER_ACTIONS = [
  "folder.list",
  "list",
  "get",
  "search",
  "create",
  "update",
  "onboarding.get",
  "onboarding.update",
  "wardrobe.get",
  "wardrobe.update",
  "alternatives.get",
  "alternatives.update",
  "rulesetSheet.get",
  "rulesetSheet.update",
  "mrpg.get",
  "mrpg.update",
  "moveToFolder",
] as const;
const PERSONA_ACTIONS = [
  "folder.list",
  "list",
  "active",
  "get",
  "search",
  "create",
  "update",
  "wardrobe.get",
  "wardrobe.update",
  "alternatives.get",
  "alternatives.update",
  "rulesetSheet.get",
  "rulesetSheet.update",
  "mrpg.get",
  "mrpg.update",
  "moveToFolder",
] as const;
const LOREBOOK_ACTIONS = [
  "list",
  "get",
  "entries",
  "getEntry",
  "search",
  "testScan",
  "folder.list",
  "folder.create",
  "libraryFolder.list",
  "libraryFolder.create",
  "create",
  "update",
  "addEntry",
  "createEntry",
  "updateEntry",
  "deleteEntry",
  "linkCharacter",
  "unlinkCharacter",
] as const;
const HOME_WIDGET_ACTIONS = ["list", "get", "create", "update", "delete"] as const;
const THEME_ACTIONS = ["list", "active", "get", "create", "update", "setActive"] as const;
const PERSONAL_EXTENSION_ACTIONS = ["list", "get", "search", "create", "update"] as const;
const AGENT_ACTIONS = [
  "list",
  "get",
  "runs",
  "search",
  "catalog.get",
  "documentation.get",
  "create",
  "update",
] as const;
const PRESET_ACTIONS = [
  "list",
  "get",
  "search",
  "create",
  "update",
  "sections",
  "getSection",
  "groups",
  "getGroup",
  "choiceBlocks",
  "getChoiceBlock",
  "updateSection",
  "updateGroup",
  "updateChoiceBlock",
  "addSection",
  "addGroup",
  "addChoiceBlock",
  "deleteSection",
  "deleteGroup",
  "deleteChoiceBlock",
] as const;

/** Table -> the word a person would use and the action that lists real ids, for "No <kind> has the id ..." refusals. */
const RECORD_LOOKUPS: Record<string, readonly [kind: string, lookup: string]> = {
  characters: ["character", "character.search (or character.list)"],
  personas: ["persona", "persona.search (or persona.list)"],
  lorebooks: ["lorebook", "lorebook.list (or lorebook.search)"],
  lorebook_entries: ["lorebook entry", "lorebook.entries <lorebook-id>"],
  chats: ["chat", "chat.list"],
  messages: ["message", "chat.messages with the chat's chatId"],
  prompt_presets: ["prompt preset", "preset.list (or preset.search)"],
  prompt_sections: ["prompt section", "preset.sections <preset-id>"],
  prompt_groups: ["prompt group", "preset.groups <preset-id>"],
  choice_blocks: ["choice block", "preset.choiceBlocks <preset-id>"],
  custom_themes: ["theme", "theme.list"],
  agent_configs: ["agent", "agent.list (or agent.search)"],
};

/** Token match for the search actions. `JSON.stringify` escapes quotes, so a card named
 *  Elspeth "Elsie" MacRae never matched a query carrying those quotes; ignore escapes and
 *  require every token, so the name a user typed finds her. */
function matchesSearchQuery(row: unknown, query: string): boolean {
  const haystack = JSON.stringify(row).toLowerCase().replaceAll("\\", "");
  const tokens = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return tokens.length > 0 && tokens.every((token) => haystack.includes(token));
}

function firstString(source: Row, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

function requiredString(source: Row, keys: string[], label: string): string {
  // Reads take their field top-level, but a model that learned "fields go in data" nests it there;
  // accept both so the message's promise ("top-level, or inside data") is true for reads too.
  const nested =
    source.data && typeof source.data === "object" && !Array.isArray(source.data) ? (source.data as Row) : undefined;
  const value = firstString(source, keys) ?? (nested ? firstString(nested, keys) : undefined);
  if (!value) {
    // Name the argument, echo what arrived, and say where it goes: a bare value name reads as
    // "somewhere in the object" (#7909). Ids are top-level; entity fields may also sit in "data".
    const idLike = label.endsWith(" id");
    const hint = idLike ? " If you do not know it, use the matching list or search action first." : "";
    const where = idLike ? "top-level" : 'top-level, or inside "data"';
    const sentKey = keys.find((key) => source[key] !== undefined || nested?.[key] !== undefined) ?? keys[0]!;
    throw new Error(
      `${label} is required (${describeReceived(source[sentKey] ?? nested?.[sentKey])}): send a non-empty ${keys
        .map((key) => `"${key}"`)
        .join(" or ")} ${where}.${hint}`,
    );
  }
  return value;
}

function firstBoolean(source: Row, keys: string[]): boolean | undefined {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "boolean") return value;
    if (typeof value === "string") {
      const normalized = value.trim().toLowerCase();
      if (["true", "1", "yes", "on", "enabled"].includes(normalized)) return true;
      if (["false", "0", "no", "off", "disabled"].includes(normalized)) return false;
    }
  }
  return undefined;
}

const applyDefaultProbe = new AsyncLocalStorage<{ savesWithoutApply: boolean }>();

function appDataCreateApply(source: Row): boolean {
  const probe = applyDefaultProbe.getStore();
  if (probe) probe.savesWithoutApply = true;
  return firstBoolean(source, ["apply"]) !== false;
}

/**
 * Runs a call as a dry run and also reports whether it would have saved with "apply" left out:
 * creates do, edits and deletes preview. The skill gate uses it to name a missing "apply" in the
 * same refusal (T15, round 2: a 12b learned of it only after fixing the gate).
 */
export async function probeAppDataCall<T>(run: () => Promise<T>): Promise<{ result: T; savesWithoutApply: boolean }> {
  const store = { savesWithoutApply: false };
  const result = await applyDefaultProbe.run(store, run);
  return { result, savesWithoutApply: store.savesWithoutApply };
}

// #4851: Mari-authored memory rows. Writes flow through executeMutation so each
// gets a Keep/Restore card showing the exact text before it becomes a standing
// instruction. Over-cap fields are REJECTED, not silently truncated, so a long
// file the user asks Mari to remember never lands half-saved without anyone knowing.
function requireInstructionLength(value: string, max: number, field: string): string {
  if (value.length > max) {
    throw new Error(
      `That memory's ${field} is ${value.length} characters; the maximum is ${max}. Trim it or split it into two memories.`,
    );
  }
  return value;
}

function buildInstructionInsertRow(data: Row, id: string, timestamp: string): Row {
  const name = requireInstructionLength(
    (firstString(data, ["name", "title", "label"]) ?? "").trim(),
    MAX_INSTRUCTION_NAME_LENGTH,
    "name",
  );
  if (!name) needArg("instruction.remember", "name", { aliases: ["title", "label"], received: data.name });
  const content = requireInstructionLength(
    (firstString(data, ["content", "text", "body", "memory"]) ?? "").trim(),
    MAX_INSTRUCTION_CONTENT_LENGTH,
    "content",
  );
  if (!content) {
    needArg("instruction.remember", "content", {
      aliases: ["text", "body"],
      received: data.content,
      shape: "It is the sentence to remember.",
    });
  }
  return {
    id,
    name,
    description: requireInstructionLength(
      (firstString(data, ["description", "summary"]) ?? "").trim(),
      MAX_INSTRUCTION_DESCRIPTION_LENGTH,
      "description",
    ),
    content,
    persistent:
      firstBoolean(data, ["persistent", "pinned", "always", "alwaysInject", "always_inject"]) === true ? 1 : 0,
    // Disabled, ALWAYS: a Mari-authored memory is inert until the USER enables it (via the
    // Memories panel or "Keep & Enable" on the review card). Mari never sets `enabled` herself,
    // so a prompt-injection cannot induce a self-activating memory. Defense-in-depth.
    enabled: 0,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function buildInstructionPatch(data: Row): Row {
  const patch: Row = { updatedAt: now() };
  const name = firstString(data, ["name", "title", "label"]);
  if (name !== undefined) {
    const trimmed = requireInstructionLength(name.trim(), MAX_INSTRUCTION_NAME_LENGTH, "name");
    if (trimmed) patch.name = trimmed;
  }
  // Description is optional and clearable: detect the key's presence directly (firstString skips
  // "") so a supplied "" reaches the always-injected index instead of leaving the stale value.
  const descriptionKey = ["description", "summary"].find((key) => typeof data[key] === "string");
  if (descriptionKey !== undefined) {
    patch.description = requireInstructionLength(
      (data[descriptionKey] as string).trim(),
      MAX_INSTRUCTION_DESCRIPTION_LENGTH,
      "description",
    );
  }
  const content = firstString(data, ["content", "text", "body", "memory"]);
  if (content !== undefined) {
    const trimmed = requireInstructionLength(content.trim(), MAX_INSTRUCTION_CONTENT_LENGTH, "content");
    if (trimmed) patch.content = trimmed;
  }
  const persistent = firstBoolean(data, ["persistent", "pinned", "always", "alwaysInject", "always_inject"]);
  if (persistent !== undefined) patch.persistent = persistent ? 1 : 0;
  // Intentionally no `enabled`: Mari never sets a memory's enabled state (create OR update).
  // Only the user enables/disables, via "Keep & Enable" or the Memories panel, so an injected
  // instruction.update cannot silently activate a standing directive behind a small field diff.
  return patch;
}

function firstNumber(source: Row, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim()) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

function stringListValue(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    return value.map((entry) => (typeof entry === "string" ? entry.trim() : String(entry).trim())).filter(Boolean);
  }
  if (typeof value === "string") {
    // A small model sends a list as JSON text ('["mentor", "chef"]'); splitting that on commas kept the brackets.
    if (value.trimStart().startsWith("[")) {
      try {
        const parsed: unknown = JSON.parse(value);
        if (Array.isArray(parsed)) return stringListValue(parsed);
      } catch {
        // Not JSON after all: fall through to the comma split.
      }
    }
    return value
      .split(/[,|]/)
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  return undefined;
}

function firstStringList(source: Row, keys: string[]): string[] | undefined {
  for (const key of keys) {
    // #7949: a live 12b sent keys as [{"key":"guild","constant":"true"}]; String() saved "[object Object]".
    let raw = source[key];
    // Parse JSON text first, so a list of objects sent as text meets the same guard.
    if (typeof raw === "string" && raw.trimStart().startsWith("[")) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) raw = parsed;
      } catch {
        // Not JSON: stringListValue splits it on commas.
      }
    }
    const nested = Array.isArray(raw) ? raw.find((entry) => entry !== null && typeof entry === "object") : undefined;
    if (nested !== undefined) {
      throw new Error(
        `"${key}" must be a list of plain strings, such as ["guild", "forms"]; it held an object (${JSON.stringify(nested).slice(0, 120)}), which would save as "[object Object]". Send each value as its own string, and any other field (constant, selective) on the record itself.`,
      );
    }
    const value = stringListValue(raw);
    if (value !== undefined) return value;
  }
  return undefined;
}

function collectActionRecords(source: Row, keys: string[]): Row {
  const out: Row = {};
  for (const key of keys) {
    const value = source[key];
    if (isRecord(value)) Object.assign(out, clone(value));
  }
  // A wrapper sent twice ({data:{patch:{…}}}) meant its inner fields; kept as is, "patch" was saved
  // as a card field and the write read back as applied.
  for (const key of new Set([...keys, "patch", "data"])) {
    const inner = out[key];
    if (!isRecord(inner)) continue;
    delete out[key];
    Object.assign(out, inner);
  }
  return out;
}

function actionDataWithTopLevel(source: Row, recordKeys: string[], scalarKeys: string[]): Row {
  const out = collectActionRecords(source, recordKeys);
  for (const key of scalarKeys) {
    if (source[key] !== undefined) out[key] = source[key];
  }
  return out;
}

/** A card's text fields: on `data`, and under `data.extensions`. */
const CARD_TEXT_FIELDS = [
  "name",
  "summary",
  "description",
  "personality",
  "scenario",
  "first_mes",
  "mes_example",
  "creator",
  "creator_notes",
  "system_prompt",
  "post_history_instructions",
  "character_version",
] as const;
const CARD_TEXT_EXTENSIONS = [
  "backstory",
  "appearance",
  "publicFace",
  "aboutMe",
  "imageAppearance",
  "imageNegativeTags",
  "phoneticName",
  "convoDisplayName",
] as const;

export function normalizeCharacterActionData(input: Row): Row {
  const out: Row = { ...input };
  out.first_mes = out.first_mes ?? out.firstMes ?? out.firstMessage ?? out.greeting;
  out.mes_example = out.mes_example ?? out.mesExample;
  out.creator_notes = out.creator_notes ?? out.creatorNotes;
  out.system_prompt = out.system_prompt ?? out.systemPrompt;
  out.post_history_instructions = out.post_history_instructions ?? out.postHistoryInstructions;
  out.character_version = out.character_version ?? out.characterVersion;
  out.alternate_greetings = out.alternate_greetings ?? out.alternateGreetings;
  for (const key of [
    "first_mes",
    "mes_example",
    "creator_notes",
    "system_prompt",
    "post_history_instructions",
    "character_version",
    "alternate_greetings",
  ]) {
    if (out[key] === undefined) delete out[key];
  }
  delete out.firstMes;
  delete out.firstMessage;
  delete out.greeting;
  delete out.mesExample;
  delete out.creatorNotes;
  delete out.systemPrompt;
  delete out.postHistoryInstructions;
  delete out.characterVersion;
  delete out.alternateGreetings;
  const extensions = isRecord(out.extensions) ? { ...(out.extensions as Row) } : {};
  if (typeof out.backstory === "string") extensions.backstory = out.backstory;
  delete out.backstory;
  if (typeof out.appearance === "string") extensions.appearance = out.appearance;
  delete out.appearance;
  const publicFace = out.publicFace ?? out.public_face;
  if (typeof publicFace === "string") extensions.publicFace = publicFace;
  delete out.publicFace;
  delete out.public_face;
  const aboutMe = out.aboutMe ?? out.about_me ?? out["about-me"];
  if (typeof aboutMe === "string") extensions.aboutMe = aboutMe;
  delete out.aboutMe;
  delete out.about_me;
  delete out["about-me"];
  // A top-level wardrobe was stored at data.wardrobe, which nothing reads, and still verified (#10163).
  // A bare item list is the {items} record the card keeps; an explicit extensions.wardrobe wins.
  const wardrobe = Array.isArray(out.wardrobe) ? { items: out.wardrobe } : out.wardrobe;
  if (isRecord(wardrobe)) {
    if (extensions.wardrobe === undefined) extensions.wardrobe = wardrobe;
    delete out.wardrobe;
  }
  // A non-string text value (`null`, a number) is no update, as on a persona: stored, it verified and no screen
  // rendered it. `""` is the clear.
  for (const [record, keys] of [
    [out, CARD_TEXT_FIELDS],
    [extensions, CARD_TEXT_EXTENSIONS],
  ] as const) {
    for (const key of keys) {
      if (Object.hasOwn(record, key) && typeof record[key] !== "string") delete record[key];
    }
  }
  if (Object.keys(extensions).length > 0) out.extensions = extensions;
  else delete out.extensions;
  // A string here was saved as is, and every character screen crashed on tags.map.
  if (out.tags !== undefined) out.tags = firstStringList(out, ["tags"]) ?? [];
  return out;
}

/** Card keys `character.*` and `persona.*` also read from the envelope's top level, besides `data`/`patch`. */
const CARD_TOP_LEVEL_KEYS = [
  "name",
  "summary",
  "description",
  "personality",
  "scenario",
  "first_mes",
  "firstMes",
  "mes_example",
  "creator_notes",
  "creatorNotes",
  "backstory",
  "appearance",
  "publicFace",
  "public_face",
  "aboutMe",
  "about_me",
  "about-me",
  "wardrobe",
  "tags",
  "comment",
];

/** A persona also takes its flat pre-card keys at the top level, plus `creator`, which it always did. */
const PERSONA_TOP_LEVEL_KEYS = [
  ...CARD_TOP_LEVEL_KEYS,
  "creator",
  "imageAppearance",
  "image_appearance",
  "imageNegativeTags",
  "image_negative_tags",
  "imageAppearanceEnabled",
  "image_appearance_enabled",
  "nameAliases",
  "name_aliases",
  "phoneticName",
  "phonetic_name",
  "convoDisplayName",
  "convo_display_name",
  "convoBehavior",
  "convo_behavior",
  "personaVersion",
  "persona_version",
];

/**
 * One card patch over a stored card, for `character.update` and `persona.update` alike: each sent field
 * replaces itself, records such as `extensions` merge key by key, and an `undefined` value removes its key.
 */
export function mergeCardPatch(card: Row, patch: Row): Row {
  return deepMerge(card, patch) as Row;
}

/** The first of `keys` the source sets, and every one of them removed from it. */
function takeAlias(source: Row, keys: string[]): unknown {
  const value = keys.map((key) => source[key]).find((candidate) => candidate !== undefined);
  for (const key of keys) delete source[key];
  return value;
}

// Persona values that lived in flat columns before the card (storage format 11) and sit under
// `extensions` now. Mari and older prompts still send the flat keys; they land in the card.
const PERSONA_STRING_EXTENSION_ALIASES: Array<[string[], string]> = [
  [["phoneticName", "phonetic_name", "phonetic-name"], "phoneticName"],
  [["convoDisplayName", "convo_display_name", "convo-display-name"], "convoDisplayName"],
  [["imageAppearance", "image_appearance"], "imageAppearance"],
  [["imageNegativeTags", "image_negative_tags"], "imageNegativeTags"],
];

/**
 * A `persona.create` / `persona.update` payload as the same card patch `character.*` takes: the persona's
 * flat keys become their card keys, then the character path maps the rest (`firstMes`, `backstory`, ...).
 */
export function normalizePersonaActionData(input: Row): Row {
  const out: Row = { ...input };
  const extensions: Row = isRecord(out.extensions) ? { ...(out.extensions as Row) } : {};
  for (const [keys, target] of PERSONA_STRING_EXTENSION_ALIASES) {
    const value = takeAlias(out, keys);
    if (typeof value === "string") extensions[target] = value;
  }
  const nameAliases = takeAlias(out, ["nameAliases", "name_aliases"]);
  if (nameAliases !== undefined) extensions.nameAliases = firstStringList({ nameAliases }, ["nameAliases"]) ?? [];
  // The flat view kept these two as "true"/"false" text; the card keeps booleans.
  const imageFlag =
    takeAlias(out, ["imageAppearanceEnabled", "image_appearance_enabled"]) ?? extensions.imageAppearanceEnabled;
  if (imageFlag !== undefined) extensions.imageAppearanceEnabled = imageFlag === true || imageFlag === "true";
  const versioning = takeAlias(out, ["versioningEnabled", "versioning_enabled"]) ?? extensions.versioningEnabled;
  if (versioning !== undefined) extensions.versioningEnabled = !(versioning === false || versioning === "false");
  // A plain directive becomes {instruction, insertionStrategy}; an empty one clears (undefined drops the key).
  const behavior = takeAlias(out, ["convoBehavior", "convo_behavior", "convo-behavior"]) ?? extensions.convoBehavior;
  if (behavior !== undefined) {
    const normalized = normalizePersonaConvoBehavior(behavior);
    extensions.convoBehavior = normalized === "" ? undefined : normalized;
  }
  const version = takeAlias(out, ["personaVersion", "persona_version"]);
  if (typeof version === "string" && out.character_version === undefined && out.characterVersion === undefined) {
    out.character_version = version;
  }
  const creatorNotes = takeAlias(out, ["creator-notes"]);
  if (typeof creatorNotes === "string" && out.creator_notes === undefined && out.creatorNotes === undefined) {
    out.creator_notes = creatorNotes;
  }
  if (Object.keys(extensions).length > 0) out.extensions = extensions;
  else delete out.extensions;
  return withPersonaTextHygiene(normalizeCharacterActionData(out));
}

const PERSONA_TEXT_FIELDS = [
  "name",
  "summary",
  "description",
  "personality",
  "scenario",
  "mes_example",
  "creator",
  "creator_notes",
  "character_version",
] as const;

/**
 * A persona's text fields have always been trimmed, and a non-string value (`null`, a number) was no
 * update at all rather than a stored `null` no screen renders. The card path keeps that.
 */
function withPersonaTextHygiene(data: Row): Row {
  const clean = (record: Row, keys: readonly string[]) => {
    for (const key of keys) {
      if (!Object.hasOwn(record, key)) continue;
      const value = record[key];
      if (typeof value === "string") record[key] = value.trim();
      else delete record[key];
    }
  };
  clean(data, PERSONA_TEXT_FIELDS);
  if (isRecord(data.extensions)) {
    const extensions = { ...(data.extensions as Row) };
    clean(extensions, CARD_TEXT_EXTENSIONS);
    if (Object.keys(extensions).length > 0) data.extensions = extensions;
    else delete data.extensions;
  }
  return data;
}

/**
 * A merged persona card through the persona codec, so aliases, status bars and colors are validated the
 * way the persona editor saves them. The merged card is the base: greetings, lore and extensions the
 * persona does not know survive. The JSON round trip drops the codec's `undefined` keys, as the store does.
 */
export function normalizePersonaCard(card: Row): Row {
  const extensions = isRecord(card.extensions) ? card.extensions : {};
  const base = { ...card, extensions } as unknown as CharacterData;
  return JSON.parse(JSON.stringify(cardFromPersona(personaFromCard(base), base))) as Row;
}

/** A new persona's card before any field is set: the defaults the persona store always wrote. */
function emptyPersonaCard(timestamp: string): Row {
  const stored = storedPersonaFromRow(completePersonaRow({ id: "", createdAt: timestamp, updatedAt: timestamp }));
  return JSON.parse(stored.data) as Row;
}

/** A stored persona row; a pre-format-11 flat row (a raw import, a hand edit) is folded into one first. */
function storedPersonaRow(raw: Row): StoredPersonaRow {
  return typeof raw.data === "string"
    ? (raw as StoredPersonaRow)
    : storedPersonaFromRow(personaRowFromStored(raw as StoredPersonaRow));
}

/** A persona as `persona.get` returns it: the character shape, its card in `data`. */
function personaCardRow(raw: Row): Row {
  const stored = storedPersonaRow(raw);
  return {
    id: stored.id,
    data: storedCardBase(stored.data) ?? { name: "", extensions: {} },
    comment: stored.comment ?? "",
    avatarPath: stored.avatarPath ?? null,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
  };
}

const SELECTIVE_LOGIC_VALUES = new Set(["and", "and_all", "or", "not", "not_all"]);
const LOREBOOK_FILTER_MODE_VALUES = new Set(["any", "include", "exclude"]);
const LOREBOOK_MATCHING_SOURCE_VALUES = new Set([
  "character_name",
  "character_description",
  "character_personality",
  "character_scenario",
  "character_tags",
  "persona_description",
  "persona_tags",
]);

/** The CLI's --selective-logic refusal, from the one enum so the add and update paths cannot drift. */
function selectiveLogicFlagError(received: string): Error {
  return new Error(
    `--selective-logic must be one of: ${[...SELECTIVE_LOGIC_VALUES].join(", ")} (${describeReceived(received)}).`,
  );
}

/** Validate a selectiveLogic string against the stored enum; undefined if absent or invalid. */
function normalizeSelectiveLogicValue(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const normalized = raw.trim().toLowerCase();
  return SELECTIVE_LOGIC_VALUES.has(normalized) ? normalized : undefined;
}

/** Validate an incoming selectiveLogic against the stored enum; undefined if absent or invalid. */
function normalizeSelectiveLogic(source: Row): string | undefined {
  return normalizeSelectiveLogicValue(firstString(source, ["selectiveLogic", "selective_logic"]));
}

/** A stored or incoming key list: an array, a JSON array string, or a comma list. */
function entryKeyList(value: unknown): string[] {
  if (typeof value === "string" && value.trim().startsWith("[")) {
    try {
      return stringListValue(JSON.parse(value)) ?? [];
    } catch {
      return [];
    }
  }
  return stringListValue(value) ?? [];
}

/**
 * #7949: the scanner weighs secondary keys only when selective is on AND secondaryKeys is non-empty
 * (keyword-scanner.ts). Either half alone saves fine and quietly fires on any one primary key.
 */
function selectiveKeysNotice(entry: Row, label: string): string | null {
  const selective = entry.selective === true || entry.selective === "true";
  const secondary = entryKeyList(entry.secondaryKeys);
  const keys = JSON.stringify(entryKeyList(entry.keys));
  const howTo =
    'To need two words, put one in keys, the other in secondaryKeys, and set selective: true; with several secondary keys, "and_all" needs every one and "and" needs any one.';
  if (selective && secondary.length === 0) {
    // Usually a leftover flag on an imported book, so the turn-off comes before the two-word how-to.
    return `${label}: selective is on but secondaryKeys is empty, so selectiveLogic does nothing and the entry fires on any one of keys ${keys}. If one keyword is enough (common on imported books), set selective: false. ${howTo}`;
  }
  if (!selective && secondary.length > 0) {
    return `${label}: secondaryKeys are set but selective is off, so they are ignored and the entry fires on any one of keys ${keys}. ${howTo}`;
  }
  return null;
}

const CARD_DATA_KEYS = new Set(Object.keys(characterDataSchema.shape));
// Extensions the app reads, so a stray top-level copy can be pointed at its real place.
const CARD_EXTENSION_KEYS = new Set([
  ...Object.keys(characterExtensionsSchema.shape),
  "nameColor",
  "dialogueColor",
  "boxColor",
  "nameAliases",
  "personaStats",
]);

/**
 * What a card write saves that the card will not show (#10163): a top-level key nothing reads, a wardrobe item the
 * schema drops, and the items a replacing wardrobe list removes. The read-back compares rows and verifies all of
 * them, so they come back as notices. Also drops `wardrobeActive`, a chat's worn pick, which is not card data.
 */
function cardPatchNotices(patch: Row, existing: Row): string[] {
  const notices: string[] = [];
  const extensions = isRecord(patch.extensions) ? { ...(patch.extensions as Row) } : undefined;
  if (extensions) patch.extensions = extensions;
  if ("wardrobeActive" in patch || (extensions && "wardrobeActive" in extensions)) {
    delete patch.wardrobeActive;
    if (extensions) delete extensions.wardrobeActive;
    notices.push(
      "wardrobeActive is not saved: it is what a chat is wearing, which that chat sets, not card data. Add items to extensions.wardrobe.",
    );
  }
  // A wrapped V2 card (spec, data) is unwrapped on save, so its wrapper keys are not strays.
  for (const key of Object.keys(normalizeCharacterDataBase(patch))) {
    if (!CARD_DATA_KEYS.has(key)) {
      const hint = CARD_EXTENSION_KEYS.has(key)
        ? `It belongs in extensions.${key}.`
        : "Check the field name against the characters skill.";
      notices.push(`"${key}" lands at data.${key}, which the app does not read. ${hint}`);
    }
  }
  if (extensions?.wardrobe !== undefined) notices.push(...wardrobePatchNotices(extensions.wardrobe, existing));
  const storedExtensions = isRecord(existing.extensions) ? (existing.extensions as Row) : {};
  if (
    extensions?.cardFieldAlternatives !== undefined &&
    stableJson(extensions.cardFieldAlternatives) === stableJson(storedExtensions.cardFieldAlternatives)
  ) {
    // An echo of the stored list changes nothing, so it can't block the rest of the edit (even a list already broken).
    // Key order doesn't count: a model may resend the list with its keys rearranged.
    delete extensions.cardFieldAlternatives;
  }
  if (extensions?.cardFieldAlternatives !== undefined) {
    // Refused, not noticed: the app reads this list all or nothing, so a bad item would hide every alternative.
    const sent = parseCardFieldAlternatives(extensions.cardFieldAlternatives, "Card");
    const removed = removedAlternativesNotice(sent, existing);
    if (removed) notices.push(removed);
  }
  return notices;
}

function wardrobePatchNotices(wardrobe: unknown, existing: Row): string[] {
  const storedExtensions = isRecord(existing.extensions) ? (existing.extensions as Row) : {};
  const stored = isRecord(storedExtensions.wardrobe) ? (storedExtensions.wardrobe as Row) : {};
  // The wardrobe record merges key by key, so a patch without items keeps the stored list.
  const effective = isRecord(wardrobe) ? mergeCardPatch(stored, wardrobe as Row) : wardrobe;
  if (!isRecord(effective) || !Array.isArray(effective.items)) {
    return ['extensions.wardrobe needs {"items":[...]}; without an items list the card shows an empty Wardrobe.'];
  }
  const sent = isRecord(wardrobe) && Array.isArray(wardrobe.items) ? (wardrobe.items as unknown[]) : [];
  const notices: string[] = [];
  let valid = 0;
  sent.forEach((raw, index) => {
    const parsed = wardrobeItemSchema.safeParse(raw);
    if (parsed.success) {
      valid += 1;
      return;
    }
    const label = isRecord(raw) && typeof raw.name === "string" ? `"${raw.name}"` : `#${index + 1}`;
    const issue = parsed.error.issues[0];
    notices.push(
      `Wardrobe item ${label} is dropped (${issue?.path.join(".") || "item"}: ${issue?.message ?? "invalid"}). Each item needs an id, a name and a mode of "outfit" or "transformation".`,
    );
  });
  const kept = normalizeWardrobeItems(effective);
  if (sent.length > 0 && kept.length < valid) {
    notices.push(
      `${valid - kept.length} wardrobe item(s) are dropped for a repeated id or for going past ${WARDROBE_ITEMS_MAX} items.`,
    );
  }
  const keptIds = new Set(kept.map((item) => item.id));
  const removed = normalizeWardrobeItems(stored).filter((item) => !keptIds.has(item.id));
  if (removed.length > 0) {
    notices.push(
      `The wardrobe list replaces the stored one, so this removes ${removed.map((item) => `"${item.name}"`).join(", ")}. To keep an item, send the whole list including it, or change single items with character.wardrobe.update.`,
    );
  }
  return notices;
}

function withNotices(result: MariDbCommandResult, table: string, id: string, messages: string[]): MariDbCommandResult {
  if (messages.length === 0) return result;
  const notices = messages.map((message) => ({ level: "notice" as const, table, id, message }));
  const validation = result.validation ?? { status: "passed" as const, errors: [], notices: [], infos: [] };
  return { ...result, validation: { ...validation, notices: [...validation.notices, ...notices] } };
}

export function buildLorebookEntryCreateRow(
  data: Row,
  lorebookId: string,
  id: string,
  timestamp: string,
  defaultOrder = 100,
): Row {
  const rawImages = data.images;
  const parsedImages = createLorebookEntrySchema.shape.images.parse(
    typeof rawImages === "string" ? JSON.parse(rawImages) : (rawImages ?? []),
  );
  return {
    id,
    lorebookId,
    name: requiredString(data, ["name"], "lorebook entry name"),
    content: firstString(data, ["content"]) ?? "",
    description: firstString(data, ["description"]) ?? "",
    tag: firstString(data, ["tag"]) ?? "",
    keys: firstStringList(data, ["keys"]) ?? [],
    secondaryKeys: firstStringList(data, ["secondaryKeys", "secondary_keys"]) ?? [],
    enabled: boolText(firstBoolean(data, ["enabled"]) ?? true),
    constant: boolText(firstBoolean(data, ["constant"]) ?? false),
    selective: boolText(firstBoolean(data, ["selective"]) ?? false),
    selectiveLogic: normalizeSelectiveLogic(data) ?? "and",
    matchWholeWords: boolText(firstBoolean(data, ["matchWholeWords", "match_whole_words"]) ?? false),
    caseSensitive: boolText(firstBoolean(data, ["caseSensitive", "case_sensitive"]) ?? false),
    useRegex: boolText(firstBoolean(data, ["useRegex", "use_regex"]) ?? false),
    characterFilterMode: "any",
    characterFilterIds: [],
    characterTagFilterMode: "any",
    characterTagFilters: [],
    generationTriggerFilterMode: "any",
    generationTriggerFilters: [],
    additionalMatchingSources: [],
    images: parsedImages,
    position: firstNumber(data, ["position"]) ?? 0,
    outletName: firstString(data, ["outletName", "outlet_name"]) ?? "",
    depth: firstNumber(data, ["depth"]) ?? 4,
    order: firstNumber(data, ["order"]) ?? defaultOrder,
    role: firstString(data, ["role"]) ?? "system",
    group: firstString(data, ["group"]) ?? "",
    relationships: {},
    dynamicState: {},
    activationConditions: [],
    preventRecursion: "true",
    excludeRecursion: "false",
    delayUntilRecursion: "false",
    excludeFromVectorization: "false",
    ...parseLorebookDecisionActivation({
      decisionStatement: firstString(data, ["decisionStatement", "decision_statement"]),
      decisionMode: firstString(data, ["decisionMode", "decision_mode"]),
      decisionPictures: data.decisionPictures ?? data.decision_pictures,
      decisionMediaWithin: data.decisionMediaWithin ?? data.decision_media_within,
    }),
    locked: "false",
    // Message provenance: rows Mari creates are human-directed, so they are
    // born unattributed (and cascade-immune) with an empty source-refs array.
    sourceAgentId: null,
    sourceMessageRefs: "[]",
    previousContent: null,
    previousSourceMessageRefs: null,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function normalizePersonaConvoBehavior(value: unknown): unknown {
  if (isRecord(value)) return clone(value);
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (isRecord(parsed)) return parsed;
  } catch {
    // A plain directive is still useful input from Professor Mari or the CLI.
  }
  return { instruction: trimmed, insertionStrategy: "constant_after" };
}

export function buildPersonaCreateRow(data: Row, id: string, timestamp: string): Row {
  return {
    id,
    name: requiredString(data, ["name"], "persona name"),
    comment: firstString(data, ["comment"]) ?? "",
    creator: firstString(data, ["creator"]) ?? "",
    personaVersion: firstString(data, ["personaVersion", "persona_version"]) ?? "1.0",
    versioningEnabled:
      data.versioningEnabled === false ||
      data.versioningEnabled === "false" ||
      data.versioning_enabled === false ||
      data.versioning_enabled === "false"
        ? "false"
        : "true",
    creatorNotes: firstString(data, ["creatorNotes", "creator_notes", "creator-notes"]) ?? "",
    phoneticName: firstString(data, ["phoneticName", "phonetic_name", "phonetic-name"]) ?? "",
    summary: firstString(data, ["summary"]) ?? "",
    mes_example: firstString(data, ["mes_example"]) ?? "",
    description: firstString(data, ["description"]) ?? "",
    personality: firstString(data, ["personality"]) ?? "",
    scenario: firstString(data, ["scenario"]) ?? "",
    backstory: firstString(data, ["backstory"]) ?? "",
    appearance: firstString(data, ["appearance"]) ?? "",
    publicFace: firstString(data, ["publicFace", "public_face"]) ?? "",
    cardFieldAlternatives: [],
    imageAppearanceEnabled:
      data.imageAppearanceEnabled === true ||
      data.imageAppearanceEnabled === "true" ||
      data.image_appearance_enabled === true ||
      data.image_appearance_enabled === "true"
        ? "true"
        : "false",
    imageAppearance: firstString(data, ["imageAppearance", "image_appearance"]) ?? "",
    imageNegativeTags: firstString(data, ["imageNegativeTags", "image_negative_tags"]) ?? "",
    useCharacterSheetAsReference: "false",
    isActive: "false",
    nameColor: "",
    dialogueColor: "",
    boxColor: "",
    trackerCardColors: { mode: "chat" },
    personaStats: "",
    tags: firstStringList(data, ["tags"]) ?? [],
    savedStatusOptions: [],
    nameAliases: firstStringList(data, ["nameAliases", "name_aliases"]) ?? [],
    avatarCrop: "",
    convoDisplayName: firstString(data, ["convoDisplayName", "convo_display_name", "convo-display-name"]) ?? "",
    aboutMe: firstString(data, ["aboutMe", "about_me", "about-me"]) ?? "",
    convoBehavior: normalizePersonaConvoBehavior(data.convoBehavior ?? data.convo_behavior ?? data["convo-behavior"]),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function jsonString(value: unknown, fallback: unknown): string {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[") || trimmed === "null") return value;
  }
  return JSON.stringify(value ?? fallback);
}

function slugFromName(value: string): string {
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "custom"
  );
}

function boolText(value: boolean): string {
  return value ? "true" : "false";
}

function normalizeAgentActionData(input: Row, existing?: Row | null): Row {
  const name = firstString(input, ["name"]) ?? (typeof existing?.name === "string" ? existing.name : "");
  const settings = deepMerge(
    isRecord(existing?.settings) ? existing.settings : parseJsonRecord(existing?.settings),
    isRecord(input.settings) ? input.settings : {},
  ) as Row;
  // Match the editor's clear behavior without wiping unrelated package settings.
  for (const key of [
    "activationQuestion",
    "activationThreshold",
    "activationScanDepth",
    "activationMaxSkip",
    "activationPictures",
    "activationClips",
    "runInterval",
  ]) {
    if (isRecord(input.settings) && (input.settings[key] === null || input.settings[key] === "")) delete settings[key];
  }
  const resultType = firstString(input, ["resultType", "result_type"]);
  if (resultType) settings.resultType = resultType;
  const row: Row = {
    ...input,
    type:
      firstString(input, ["type", "agentType", "agent_type"]) ??
      (typeof existing?.type === "string" ? existing.type : `custom-${slugFromName(name)}`),
    name,
    description:
      firstString(input, ["description"]) ?? (typeof existing?.description === "string" ? existing.description : ""),
    phase: firstString(input, ["phase"]) ?? (typeof existing?.phase === "string" ? existing.phase : "parallel"),
    enabled: boolText(firstBoolean(input, ["enabled"]) ?? (existing ? existing.enabled !== "false" : true)),
    connectionId:
      input.connectionId === undefined && input.connection_id === undefined
        ? (existing?.connectionId ?? null)
        : (input.connectionId ?? input.connection_id ?? null),
    imagePath:
      input.imagePath === undefined && input.image_path === undefined
        ? (existing?.imagePath ?? null)
        : (input.imagePath ?? input.image_path ?? null),
    promptTemplate:
      firstString(input, ["promptTemplate", "prompt_template", "prompt"]) ??
      (typeof existing?.promptTemplate === "string" ? existing.promptTemplate : ""),
    // Already merged above. Serialize so the generic patch planner does not
    // merge removed activation fields back in from the previous row.
    settings: JSON.stringify(settings),
  };
  delete row.agentType;
  delete row.agent_type;
  delete row.resultType;
  delete row.result_type;
  delete row.prompt;
  delete row.prompt_template;
  return row;
}

function normalizePromptPresetActionData(input: Row, existing?: Row | null): Row {
  const row: Row = {
    ...input,
    name: firstString(input, ["name"]) ?? (typeof existing?.name === "string" ? existing.name : ""),
    description:
      firstString(input, ["description"]) ?? (typeof existing?.description === "string" ? existing.description : ""),
    imagePath:
      input.imagePath === undefined && input.image_path === undefined
        ? (existing?.imagePath ?? null)
        : (input.imagePath ?? input.image_path ?? null),
    conversationPrompt:
      firstString(input, ["conversationPrompt", "conversation_prompt"]) ??
      (typeof existing?.conversationPrompt === "string" ? existing.conversationPrompt : ""),
    gamePrompt:
      firstString(input, ["gamePrompt", "game_prompt"]) ??
      (typeof existing?.gamePrompt === "string" ? existing.gamePrompt : ""),
    gameStorySettings: serializeGamePresetStorySettings(
      input.gameStorySettings !== undefined
        ? input.gameStorySettings
        : input.game_story_settings !== undefined
          ? input.game_story_settings
          : existing?.gameStorySettings,
    ),
    sectionOrder: jsonString(input.sectionOrder ?? input.section_order ?? existing?.sectionOrder, []),
    groupOrder: jsonString(input.groupOrder ?? input.group_order ?? existing?.groupOrder, []),
    variableGroups: jsonString(input.variableGroups ?? input.variable_groups ?? existing?.variableGroups, []),
    variableValues: jsonString(input.variableValues ?? input.variable_values ?? existing?.variableValues, {}),
    parameters: jsonString(input.parameters ?? existing?.parameters, {}),
    wrapFormat:
      firstString(input, ["wrapFormat", "wrap_format"]) ??
      (typeof existing?.wrapFormat === "string" ? existing.wrapFormat : "xml"),
    scopedRegexMode: scopedRegexModeSchema.parse(
      input.scopedRegexMode !== undefined
        ? input.scopedRegexMode
        : input.scoped_regex_mode !== undefined
          ? input.scoped_regex_mode
          : (existing?.scopedRegexMode ?? "disabled"),
    ),
    defaultChoices: jsonString(input.defaultChoices ?? input.default_choices ?? existing?.defaultChoices, {}),
    isDefault: boolText(
      firstBoolean(input, ["isDefault", "is_default"]) ?? (existing ? existing.isDefault === "true" : false),
    ),
    author: firstString(input, ["author"]) ?? (typeof existing?.author === "string" ? existing.author : ""),
    tags: jsonString(input.tags ?? existing?.tags, []),
    // Engine-owned preset identity is never writable through Professor Mari.
    systemKey: typeof existing?.systemKey === "string" ? existing.systemKey : "",
    // What a SillyTavern import kept for its export; not a Professor Mari field, so an edit keeps it.
    sillyTavernExtras: typeof existing?.sillyTavernExtras === "string" ? existing.sillyTavernExtras : "",
  };
  delete row.conversation_prompt;
  delete row.game_prompt;
  delete row.game_story_settings;
  delete row.image_path;
  delete row.section_order;
  delete row.group_order;
  delete row.variable_groups;
  delete row.variable_values;
  delete row.wrap_format;
  delete row.scoped_regex_mode;
  delete row.default_choices;
  delete row.is_default;
  delete row.system_key;
  return row;
}

function normalizePromptIdentifier(value: string, fallback: string, used: Set<string>): string {
  const base =
    value
      .trim()
      .replace(/[^\w.-]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 80) || fallback;
  let next = base;
  let suffix = 2;
  while (used.has(next)) {
    next = `${base}_${suffix}`;
    suffix += 1;
  }
  used.add(next);
  return next;
}

function normalizePromptVariableName(value: string, fallback: string, used: Set<string>): string {
  const base =
    value
      .trim()
      .replace(/[^\w]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 80) || fallback;
  let next = base;
  let suffix = 2;
  while (used.has(next)) {
    next = `${base}_${suffix}`;
    suffix += 1;
  }
  used.add(next);
  return next;
}

function promptOptionRows(value: unknown): Array<{ id: string; label: string; value: string }> {
  const rawOptions = Array.isArray(value) ? value : [];
  const usedIds = new Set<string>();
  return rawOptions
    .map((option, index) => {
      if (typeof option === "string" || typeof option === "number" || typeof option === "boolean") {
        const text = String(option).trim();
        if (!text) return null;
        return {
          id: normalizePromptIdentifier(text, `option_${index + 1}`, usedIds),
          label: text,
          value: text,
        };
      }
      if (!isRecord(option)) return null;
      const label = firstString(option, ["label", "name", "title", "text", "value"]);
      const optionValue =
        firstString(option, ["value", "content", "prompt", "text", "label", "name", "title"]) ?? label;
      if (!label || !optionValue) return null;
      return {
        id: normalizePromptIdentifier(firstString(option, ["id", "key"]) ?? label, `option_${index + 1}`, usedIds),
        label,
        value: optionValue,
      };
    })
    .filter((option): option is { id: string; label: string; value: string } => option !== null);
}

// A section id with quote characters inside it (`"\"YZuq…\""`) is a JSON-encoded id sent as text. It
// never matches a real id, so it would write a section or an order entry nothing can find. Refuse it.
function refuseQuotedSectionIds(action: string, payload: Row): void {
  const sections = [payload.sections, payload.promptSections].flatMap((value) => (Array.isArray(value) ? value : []));
  const ids = [
    ...sections.map((section) => (isRecord(section) ? firstString(section, ["id", "sectionId"]) : undefined)),
    ...parseJsonArray(payload.sectionOrder ?? payload.section_order),
  ];
  const quoted = ids.find((id) => typeof id === "string" && /["']/.test(id));
  if (quoted === undefined) return;
  throw new Error(
    `${action}: a section id contains quote characters (${describeReceived(quoted)}). Nothing was changed. Send each id exactly as preset.sections returns it, without the quotes.`,
  );
}

function normalizePromptPresetChildInserts(payload: Row, presetId: string): Array<{ table: string; row: Row }> {
  const relatedInserts: Array<{ table: string; row: Row }> = [];
  const groupIdsByName = new Map<string, string>();
  const groupOrder: string[] = [];
  const sectionOrder: string[] = [];
  const usedSectionIdentifiers = new Set<string>();
  const usedVariableNames = new Set<string>();
  const groupKey = (name: string) => name.trim().toLowerCase();

  const ensureGroup = (name: string, order?: number, enabled?: boolean): string => {
    const trimmed = name.trim();
    const key = groupKey(trimmed);
    const existing = groupIdsByName.get(key);
    if (existing) return existing;
    const id = newId();
    groupIdsByName.set(key, id);
    groupOrder.push(id);
    relatedInserts.push({
      table: "prompt_groups",
      row: {
        id,
        presetId,
        name: trimmed,
        parentGroupId: null,
        order: order ?? groupOrder.length * 100,
        enabled: boolText(enabled ?? true),
      },
    });
    return id;
  };

  const rawGroups = Array.isArray(payload.groups) ? payload.groups : [];
  for (const rawGroup of rawGroups) {
    if (!isRecord(rawGroup)) continue;
    const name = firstString(rawGroup, ["name", "title", "label"]);
    if (!name) continue;
    ensureGroup(name, firstNumber(rawGroup, ["order", "sortOrder"]), firstBoolean(rawGroup, ["enabled"]));
  }
  for (const rawGroup of rawGroups) {
    if (!isRecord(rawGroup)) continue;
    const name = firstString(rawGroup, ["name", "title", "label"]);
    const parentName = firstString(rawGroup, ["parentGroupName", "parentGroup", "parent"]);
    if (!name || !parentName) continue;
    const childId = groupIdsByName.get(groupKey(name));
    const parentId = ensureGroup(parentName);
    const groupInsert = relatedInserts.find((insert) => insert.table === "prompt_groups" && insert.row.id === childId);
    if (groupInsert) groupInsert.row.parentGroupId = parentId;
  }

  const rawSections = Array.isArray(payload.sections)
    ? payload.sections
    : Array.isArray(payload.promptSections)
      ? payload.promptSections
      : [];
  for (const [index, rawSection] of rawSections.entries()) {
    if (!isRecord(rawSection)) continue;
    const name = firstString(rawSection, ["name", "title", "label"]) ?? `Section ${index + 1}`;
    const groupName = firstString(rawSection, ["groupName", "group"]);
    const id = firstString(rawSection, ["id", "sectionId"]) ?? newId();
    sectionOrder.push(id);
    relatedInserts.push({
      table: "prompt_sections",
      row: {
        id,
        presetId,
        identifier: normalizePromptIdentifier(
          firstString(rawSection, ["identifier", "key", "slug"]) ?? name,
          `section_${index + 1}`,
          usedSectionIdentifiers,
        ),
        name,
        content: firstString(rawSection, ["content", "prompt", "text"]) ?? "",
        role: ["system", "user", "assistant"].includes(String(rawSection.role ?? ""))
          ? String(rawSection.role)
          : "system",
        enabled: boolText(firstBoolean(rawSection, ["enabled"]) ?? true),
        isMarker: boolText(firstBoolean(rawSection, ["isMarker", "marker"]) ?? false),
        groupId: groupName ? ensureGroup(groupName) : null,
        markerConfig: isRecord(rawSection.markerConfig) ? JSON.stringify(rawSection.markerConfig) : null,
        injectionPosition: rawSection.injectionPosition === "depth" ? "depth" : "ordered",
        injectionDepth: firstNumber(rawSection, ["injectionDepth", "depth"]) ?? 0,
        injectionOrder: firstNumber(rawSection, ["injectionOrder", "order", "sortOrder"]) ?? (index + 1) * 100,
        wrapInXml: "false",
        xmlTagName: "",
        forbidOverrides: boolText(firstBoolean(rawSection, ["forbidOverrides"]) ?? false),
        // Markers always keep their wrapper (#7014), so a marker never stores skipWrap on.
        skipWrap: boolText(
          firstBoolean(rawSection, ["skipWrap"]) === true && firstBoolean(rawSection, ["isMarker", "marker"]) !== true,
        ),
      },
    });
  }

  const rawChoiceBlocks = Array.isArray(payload.choiceBlocks)
    ? payload.choiceBlocks
    : Array.isArray(payload.variables)
      ? payload.variables
      : Array.isArray(payload.choices)
        ? payload.choices
        : [];
  for (const [index, rawChoiceBlock] of rawChoiceBlocks.entries()) {
    if (!isRecord(rawChoiceBlock)) continue;
    const rawVariableName =
      firstString(rawChoiceBlock, ["variableName", "variable", "name", "key", "id"]) ?? `variable_${index + 1}`;
    const variableName = normalizePromptVariableName(rawVariableName, `variable_${index + 1}`, usedVariableNames);
    const options = promptOptionRows(
      rawChoiceBlock.options ?? rawChoiceBlock.choices ?? rawChoiceBlock.values ?? rawChoiceBlock.value,
    );
    if (options.length === 0) continue;
    relatedInserts.push({
      table: "choice_blocks",
      row: {
        id: firstString(rawChoiceBlock, ["id", "choiceBlockId"]) ?? newId(),
        presetId,
        variableName,
        question: firstString(rawChoiceBlock, ["question", "prompt", "label", "title"]) ?? variableName,
        options,
        multiSelect: boolText(firstBoolean(rawChoiceBlock, ["multiSelect", "multi"]) ?? false),
        separator: firstString(rawChoiceBlock, ["separator"]) ?? ", ",
        randomPick: boolText(firstBoolean(rawChoiceBlock, ["randomPick", "random"]) ?? false),
        displayMode: ["auto", "buttons", "listbox"].includes(String(rawChoiceBlock.displayMode ?? ""))
          ? String(rawChoiceBlock.displayMode)
          : "auto",
        optionSort: rawChoiceBlock.optionSort === "alphabetical" ? "alphabetical" : "manual",
        sortOrder: firstNumber(rawChoiceBlock, ["sortOrder", "order"]) ?? (index + 1) * 100,
      },
    });
  }

  if (!payload.groupOrder && groupOrder.length > 0) payload.groupOrder = groupOrder;
  if (!payload.sectionOrder && sectionOrder.length > 0) payload.sectionOrder = sectionOrder;
  return relatedInserts;
}

// #4812: field-by-field patch builders for granular section/group/choice-block edits. Only keys
// present in the caller's data land in the patch; planPatch deep-merges it (arrays replace whole,
// content strings replace, markerConfig object-merges), then serializeRow stringifies JSON columns.
function buildPromptSectionPatch(data: Row): Row {
  const patch: Row = {};
  const name = firstString(data, ["name", "title", "label"]);
  if (name !== undefined) patch.name = name;
  const content = firstString(data, ["content", "prompt", "text"]);
  if (content !== undefined) patch.content = content;
  const role = firstString(data, ["role"]);
  if (role !== undefined) {
    if (!["system", "user", "assistant"].includes(role))
      throw new Error(`role must be system, user, or assistant, got "${role}"`);
    patch.role = role;
  }
  const enabled = firstBoolean(data, ["enabled"]);
  if (enabled !== undefined) patch.enabled = boolText(enabled);
  const isMarker = firstBoolean(data, ["isMarker", "marker"]);
  if (isMarker !== undefined) patch.isMarker = boolText(isMarker);
  if ("groupId" in data) patch.groupId = typeof data.groupId === "string" && data.groupId ? data.groupId : null;
  if (isRecord(data.markerConfig)) patch.markerConfig = data.markerConfig;
  const injectionPosition = firstString(data, ["injectionPosition"]);
  if (injectionPosition !== undefined) {
    if (injectionPosition !== "ordered" && injectionPosition !== "depth")
      throw new Error(`injectionPosition must be ordered or depth, got "${injectionPosition}"`);
    patch.injectionPosition = injectionPosition;
  }
  const injectionDepth = firstNumber(data, ["injectionDepth", "depth"]);
  if (injectionDepth !== undefined) patch.injectionDepth = injectionDepth;
  const injectionOrder = firstNumber(data, ["injectionOrder", "order", "sortOrder"]);
  if (injectionOrder !== undefined) patch.injectionOrder = injectionOrder;
  const forbidOverrides = firstBoolean(data, ["forbidOverrides"]);
  if (forbidOverrides !== undefined) patch.forbidOverrides = boolText(forbidOverrides);
  const skipWrap = firstBoolean(data, ["skipWrap"]);
  if (skipWrap !== undefined) patch.skipWrap = boolText(skipWrap);
  return patch;
}

function buildPromptGroupPatch(data: Row): Row {
  const patch: Row = {};
  const name = firstString(data, ["name", "title", "label"]);
  if (name !== undefined) patch.name = name;
  if ("parentGroupId" in data)
    patch.parentGroupId = typeof data.parentGroupId === "string" && data.parentGroupId ? data.parentGroupId : null;
  const order = firstNumber(data, ["order", "sortOrder"]);
  if (order !== undefined) patch.order = order;
  const enabled = firstBoolean(data, ["enabled"]);
  if (enabled !== undefined) patch.enabled = boolText(enabled);
  return patch;
}

function buildChoiceBlockPatch(data: Row, usedVariableNames: Set<string>): Row {
  const patch: Row = {};
  const variableName = firstString(data, ["variableName", "variable", "name", "key"]);
  if (variableName !== undefined)
    patch.variableName = normalizePromptVariableName(variableName, variableName, usedVariableNames);
  const question = firstString(data, ["question", "prompt", "label", "title"]);
  if (question !== undefined) patch.question = question;
  if ("options" in data || "choices" in data || "values" in data) {
    patch.options = promptOptionRows(data.options ?? data.choices ?? data.values);
  }
  const multiSelect = firstBoolean(data, ["multiSelect", "multi"]);
  if (multiSelect !== undefined) patch.multiSelect = boolText(multiSelect);
  const separator = firstString(data, ["separator"]);
  if (separator !== undefined) patch.separator = separator;
  const randomPick = firstBoolean(data, ["randomPick", "random"]);
  if (randomPick !== undefined) patch.randomPick = boolText(randomPick);
  const displayMode = firstString(data, ["displayMode"]);
  if (displayMode !== undefined) {
    if (!["auto", "buttons", "listbox"].includes(displayMode))
      throw new Error(`displayMode must be auto, buttons, or listbox, got "${displayMode}"`);
    patch.displayMode = displayMode;
  }
  const optionSort = firstString(data, ["optionSort"]);
  if (optionSort !== undefined) {
    if (optionSort !== "alphabetical" && optionSort !== "manual")
      throw new Error(`optionSort must be alphabetical or manual, got "${optionSort}"`);
    patch.optionSort = optionSort;
  }
  const sortOrder = firstNumber(data, ["sortOrder", "order"]);
  if (sortOrder !== undefined) patch.sortOrder = sortOrder;
  return patch;
}

// #4812: full insert rows for a single added section/group/choice-block, mirroring the per-child
// building in normalizePromptPresetChildInserts. Always allocate a fresh id at the call site.
// #4812: like the patch builders, the single-add insert path must reject an unsupported enum value
// rather than silently coercing it to a default (which reports success on a typo). An absent or blank
// value keeps the documented default.
function requireOneOf(value: unknown, allowed: readonly string[], field: string, fallback: string): string {
  if (value === undefined || value === null || value === "") return fallback;
  const text = String(value);
  if (!allowed.includes(text)) badEnum(field, allowed, text);
  return text;
}

function buildPromptSectionInsertRow(
  data: Row,
  presetId: string,
  id: string,
  index: number,
  usedIdentifiers: Set<string>,
): Row {
  const name = firstString(data, ["name", "title", "label"]) ?? `Section ${index}`;
  return {
    id,
    presetId,
    identifier: normalizePromptIdentifier(
      firstString(data, ["identifier", "key", "slug"]) ?? name,
      `section_${index}`,
      usedIdentifiers,
    ),
    name,
    content: firstString(data, ["content", "prompt", "text"]) ?? "",
    role: requireOneOf(data.role, ["system", "user", "assistant"], "role", "system"),
    enabled: boolText(firstBoolean(data, ["enabled"]) ?? true),
    isMarker: boolText(firstBoolean(data, ["isMarker", "marker"]) ?? false),
    groupId: typeof data.groupId === "string" && data.groupId ? data.groupId : null,
    markerConfig: isRecord(data.markerConfig) ? JSON.stringify(data.markerConfig) : null,
    injectionPosition: requireOneOf(data.injectionPosition, ["ordered", "depth"], "injectionPosition", "ordered"),
    injectionDepth: firstNumber(data, ["injectionDepth", "depth"]) ?? 0,
    injectionOrder: firstNumber(data, ["injectionOrder", "order", "sortOrder"]) ?? index * 100,
    wrapInXml: "false",
    xmlTagName: "",
    forbidOverrides: boolText(firstBoolean(data, ["forbidOverrides"]) ?? false),
    skipWrap: boolText(firstBoolean(data, ["skipWrap"]) ?? false),
  };
}

function buildPromptGroupInsertRow(data: Row, presetId: string, id: string, order: number): Row {
  return {
    id,
    presetId,
    name: firstString(data, ["name", "title", "label"]) ?? "Group",
    parentGroupId: typeof data.parentGroupId === "string" && data.parentGroupId ? data.parentGroupId : null,
    order: firstNumber(data, ["order", "sortOrder"]) ?? order,
    enabled: boolText(firstBoolean(data, ["enabled"]) ?? true),
  };
}

function buildChoiceBlockInsertRow(
  data: Row,
  presetId: string,
  id: string,
  index: number,
  usedVariableNames: Set<string>,
): Row {
  const rawVariableName = firstString(data, ["variableName", "variable", "name", "key"]) ?? `variable_${index}`;
  return {
    id,
    presetId,
    variableName: normalizePromptVariableName(rawVariableName, `variable_${index}`, usedVariableNames),
    question: firstString(data, ["question", "prompt", "label", "title"]) ?? rawVariableName,
    options: promptOptionRows(data.options ?? data.choices ?? data.values),
    multiSelect: boolText(firstBoolean(data, ["multiSelect", "multi"]) ?? false),
    separator: firstString(data, ["separator"]) ?? ", ",
    randomPick: boolText(firstBoolean(data, ["randomPick", "random"]) ?? false),
    displayMode: requireOneOf(data.displayMode, ["auto", "buttons", "listbox"], "displayMode", "auto"),
    optionSort: requireOneOf(data.optionSort, ["alphabetical", "manual"], "optionSort", "manual"),
    sortOrder: firstNumber(data, ["sortOrder", "order"]) ?? index * 100,
  };
}

function stripPromptPresetChildPayload(row: Row): Row {
  const out = { ...row };
  delete out.groups;
  delete out.sections;
  delete out.promptSections;
  delete out.choiceBlocks;
  delete out.variables;
  delete out.choices;
  return out;
}

function actionCommandPayload(envelope: MariAppDataActionEnvelope): Row {
  const out: Row = {};
  for (const [key, value] of Object.entries(envelope)) {
    if (key === "cwd" || key === "sessionId") continue;
    out[key] = typeof value === "string" && value.length > 600 ? truncateStr(value, 600) : value;
  }
  return out;
}

function formatAppDataActionCommand(action: string, envelope: MariAppDataActionEnvelope): string {
  return `app_data ${action} ${stableJson(actionCommandPayload(envelope))}`;
}

function assignStringField(target: Row, source: Row, sourceKeys: string[], targetKey: string): boolean {
  const value = firstString(source, sourceKeys);
  if (value === undefined) return false;
  target[targetKey] = value;
  return true;
}

function assignNumberField(target: Row, source: Row, sourceKeys: string[], targetKey: string): boolean {
  const value = firstNumber(source, sourceKeys);
  if (value === undefined) return false;
  target[targetKey] = value;
  return true;
}

function assignBoundedNumberField(
  target: Row,
  source: Row,
  sourceKeys: string[],
  targetKey: string,
  minimum: number,
  maximum: number,
  integer = true,
): boolean {
  const value = firstNumber(source, sourceKeys);
  if (value === undefined) return false;
  const normalized = integer ? Math.trunc(value) : value;
  target[targetKey] = Math.max(minimum, Math.min(maximum, normalized));
  return true;
}

function assignListField(target: Row, source: Row, sourceKeys: string[], targetKey: string): boolean {
  const value = firstStringList(source, sourceKeys);
  if (value === undefined) return false;
  target[targetKey] = value;
  return true;
}

/**
 * Assign a nullable numeric field: an explicit `null` clears it to its default, a finite number (or
 * numeric string) sets it — optionally truncated to an integer and/or clamped to [min, max] — and an
 * absent or non-numeric value is ignored. Lets Mari both set and clear the entry's nullable numbers.
 */
function assignNullableNumberField(
  target: Row,
  source: Row,
  sourceKeys: string[],
  targetKey: string,
  bounds?: { min?: number; max?: number; integer?: boolean },
): boolean {
  for (const key of sourceKeys) {
    if (!(key in source)) continue;
    const raw = source[key];
    if (raw === null) {
      target[targetKey] = null;
      return true;
    }
    let value: number | undefined;
    if (typeof raw === "number" && Number.isFinite(raw)) value = raw;
    else if (typeof raw === "string" && raw.trim() && Number.isFinite(Number(raw))) value = Number(raw);
    if (value === undefined) continue;
    if (bounds?.integer) value = Math.trunc(value);
    if (bounds?.min !== undefined) value = Math.max(bounds.min, value);
    if (bounds?.max !== undefined) value = Math.min(bounds.max, value);
    target[targetKey] = value;
    return true;
  }
  return false;
}

/** Assign a lorebook filter mode, validated against the stored enum (invalid values are ignored). */
function assignFilterModeField(target: Row, source: Row, sourceKeys: string[], targetKey: string): boolean {
  const value = firstString(source, sourceKeys);
  if (value === undefined) return false;
  const normalized = value.trim().toLowerCase();
  if (!LOREBOOK_FILTER_MODE_VALUES.has(normalized)) return false;
  target[targetKey] = normalized;
  return true;
}

/** Assign the additional-matching-sources array, keeping only known source names. */
function assignMatchingSourcesField(target: Row, source: Row, sourceKeys: string[], targetKey: string): boolean {
  for (const key of sourceKeys) {
    const value = source[key];
    if (!Array.isArray(value)) continue;
    target[targetKey] = value
      .filter((entry): entry is string => typeof entry === "string")
      .map((entry) => entry.trim())
      .filter((entry) => LOREBOOK_MATCHING_SOURCE_VALUES.has(entry));
    return true;
  }
  return false;
}

function assignBooleanTextField(target: Row, source: Row, sourceKeys: string[], targetKey: string): boolean {
  const value = firstBoolean(source, sourceKeys);
  if (value === undefined) return false;
  target[targetKey] = value ? "true" : "false";
  return true;
}

function createRequestIdAllocator(request: ParsedMutationRequest): () => string {
  let index = 0;
  return () => {
    request.generatedIds ??= [];
    const existing = request.generatedIds[index];
    if (existing) {
      index += 1;
      return existing;
    }
    const id = newId();
    request.generatedIds.push(id);
    index += 1;
    return id;
  };
}

async function parseJsonInput(flags: Map<string, string | boolean>, cwd?: string) {
  const raw = flagString(flags, "json");
  const file = flagString(flags, "json-file") ?? flagString(flags, "file");
  if (raw && file) throw new Error("Use only one of --json or --json-file");
  if (!raw && !file) throw new Error("Missing --json '<json>' or --json-file <path>");
  const jsonText = file ? await readFile(resolve(cwd ? resolve(cwd) : process.cwd(), file), "utf8") : raw!;
  return parseRequiredJsonObjectInput(jsonText, "JSON input");
}

async function parseCssInput(flags: Map<string, string | boolean>, cwd?: string): Promise<string> {
  const raw = flagString(flags, "css");
  const file = flagString(flags, "css-file") ?? flagString(flags, "file");
  if (raw !== undefined && file) throw new Error("Use only one of --css or --css-file");
  if (raw === undefined && !file) throw new Error("Missing --css '<css>' or --css-file <path>");
  const css = file ? await readFile(resolve(cwd ? resolve(cwd) : process.cwd(), file), "utf8") : raw!;
  return normalizeThemeCss(css);
}

async function resolveJsonInput(flags: Map<string, string | boolean>, cwd?: string): Promise<string | null> {
  const inline = flagString(flags, "json");
  if (inline) return inline;
  const filePath = flagString(flags, "json-file") ?? flagString(flags, "file");
  if (!filePath) return null;
  return readFile(resolve(cwd ? resolve(cwd) : process.cwd(), filePath), "utf8");
}

function truncateStr(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

// ── Field-aware bounding for full-object reads (#4767) ──────────────────────
// A `.get` returns the whole parsed row, which for a heavy card (many long
// alternate greetings, a big lorebook body) used to overflow the workspace
// output cap and get sliced mid-field — silently, and sometimes dropping
// name/description entirely. Instead we elide whole oversized fields (strings
// and arrays, as a unit) largest-first, keeping the object structurally valid
// and reporting exactly what was cut so the model can re-read any elided field
// with `app_data { field, offset }`. A hard cap guarantees the serialized
// overview stays under the char command cap even for pathological rows, so the
// downstream compactOutput never has to re-slice it mid-JSON.
const MARI_READ_OUTPUT_BUDGET = 24_000; // structured-elision target (pretty chars)
const MARI_READ_HARD_CAP = 28_000; // absolute pretty-char ceiling, guaranteed
const MARI_READ_FIELD_ELIDE_MIN = 200; // don't bother eliding values smaller than this
const MARI_READ_FIELD_WINDOW_MAX = 20_000;
// Identity fields are never elided, so a bounded overview always tells the model
// what it is looking at even when every large field was cut.
const MARI_NEVER_ELIDE_PATHS = new Set(["id", "name", "data.id", "data.name"]);
// The description is important context but can legitimately be the bulk of a card;
// elide it only as a last resort (after all other bulk), so an ordinary card keeps
// it inline while a description-dominated one is still bounded and recoverable.
const MARI_DEPRIORITIZED_ELIDE_PATHS = new Set(["description", "data.description"]);

function prettyLength(value: unknown): number {
  try {
    return JSON.stringify(value, null, 2)?.length ?? 0;
  } catch {
    return 0;
  }
}

function serializedSize(value: unknown): number {
  try {
    return JSON.stringify(value)?.length ?? 0;
  } catch {
    return 0;
  }
}

// Path grammar: simple identifiers as `.key`, array indices as `[3]`, and any
// other key (dots, brackets, empty, leading digits) JSON-quoted as `["key"]`, so
// the collect→elide→drill-down round-trip survives real-world extension keys.
function appendKeyPath(path: string, key: string): string {
  if (/^[A-Za-z_$][\w$]*$/.test(key)) return path ? `${path}.${key}` : key;
  return `${path}[${JSON.stringify(key)}]`;
}

function parseFieldPath(path: string): Array<string | number> {
  const tokens: Array<string | number> = [];
  let rest = path;
  const token = /^\.?([A-Za-z_$][\w$]*)|^\[(\d+)\]|^\[("(?:[^"\\]|\\.)*")\]/;
  while (rest.length > 0) {
    const match = rest.match(token);
    if (!match) return []; // malformed path — resolve to nothing rather than mis-index
    if (match[1] !== undefined) tokens.push(match[1]);
    else if (match[2] !== undefined) tokens.push(Number(match[2]));
    else tokens.push(JSON.parse(match[3]!) as string);
    rest = rest.slice(match[0].length);
  }
  return tokens;
}

// Numeric tokens index arrays; against an object they are string keys — so the
// container type, not the token type, decides how each hop resolves. Object hops
// resolve OWN properties only, so a caller-supplied path like "constructor" or
// "__proto__" reads nothing instead of walking the prototype chain.
function resolveHop(current: object, tokenValue: string | number): unknown {
  if (Array.isArray(current)) return current[Number(tokenValue)];
  const key = String(tokenValue);
  if (!Object.prototype.hasOwnProperty.call(current, key)) return undefined;
  return (current as Record<string, unknown>)[key];
}

function getByPath(root: unknown, path: string): unknown {
  const tokens = parseFieldPath(path);
  if (tokens.length === 0) return undefined;
  let current: unknown = root;
  for (const tokenValue of tokens) {
    if (current == null || typeof current !== "object") return undefined;
    current = resolveHop(current, tokenValue);
  }
  return current;
}

function setByPath(root: unknown, path: string, next: unknown): void {
  const tokens = parseFieldPath(path);
  if (tokens.length === 0) return;
  let current: unknown = root;
  for (let i = 0; i < tokens.length - 1; i += 1) {
    if (current == null || typeof current !== "object") return;
    current = resolveHop(current, tokens[i]!);
  }
  if (current == null || typeof current !== "object") return;
  const last = tokens[tokens.length - 1]!;
  if (Array.isArray(current)) current[Number(last)] = next;
  else if (Object.prototype.hasOwnProperty.call(current, String(last)))
    (current as Record<string, unknown>)[String(last)] = next;
}

// Elidable nodes are whole strings and whole arrays (elided as a unit — so a big
// tags/greetings array becomes one placeholder rather than thousands). We recurse
// into plain objects to reach their large fields, but never elide an object as a
// unit, so identity siblings (name, id) always stay inline.
function collectElidableNodes(
  value: unknown,
  path: string,
  out: Array<{ path: string; size: number }>,
): Array<{ path: string; size: number }> {
  if (path && MARI_NEVER_ELIDE_PATHS.has(path)) return out;
  if (typeof value === "string") {
    if (path && value.length >= MARI_READ_FIELD_ELIDE_MIN) out.push({ path, size: value.length });
  } else if (Array.isArray(value)) {
    if (path) {
      const size = serializedSize(value);
      if (size >= MARI_READ_FIELD_ELIDE_MIN) out.push({ path, size });
    }
  } else if (value && typeof value === "object") {
    for (const [key, entry] of Object.entries(value)) {
      collectElidableNodes(entry, appendKeyPath(path, key), out);
    }
  }
  return out;
}

function elisionPlaceholder(path: string, size: number): string {
  return `[elided ${size} chars — read this field with app_data { field: "${path}" }]`;
}

function boundReadObject(output: Row, budget: number): { output: Row | string; truncation: MariDbReadTruncation } {
  if (prettyLength(output) <= budget) return { output, truncation: { truncated: false } };

  const clone = JSON.parse(JSON.stringify(output)) as Row;
  const candidates = collectElidableNodes(clone, "", []).sort((a, b) => {
    const depA = MARI_DEPRIORITIZED_ELIDE_PATHS.has(a.path) ? 1 : 0;
    const depB = MARI_DEPRIORITIZED_ELIDE_PATHS.has(b.path) ? 1 : 0;
    return depA - depB || b.size - a.size;
  });

  const fields: NonNullable<MariDbReadTruncation["fields"]> = [];
  for (const node of candidates) {
    if (prettyLength(clone) <= budget) break;
    const placeholder = elisionPlaceholder(node.path, node.size);
    if (placeholder.length >= node.size) continue; // only elide when it actually shrinks
    setByPath(clone, node.path, placeholder);
    fields.push({ path: node.path, fullLength: node.size, returnedLength: placeholder.length });
  }

  // Guaranteed ceiling: structured elision handles realistic cards, but a row
  // whose bulk lives in tiny scalar fields we can't name (or JSON-quoting overhead)
  // could still exceed the cap. Hard-cap the serialized overview so the char-level
  // command truncation never re-slices it. Output becomes a string in this case.
  const pretty = JSON.stringify(clone, null, 2) ?? "";
  if (pretty.length > MARI_READ_HARD_CAP) {
    const capped = `${pretty.slice(0, MARI_READ_HARD_CAP)}\n… overview hard-capped; re-read individual fields with field= …`;
    return { output: capped, truncation: { truncated: true, fields, hardCapped: true } };
  }
  return { output: clone, truncation: { truncated: fields.length > 0, fields } };
}

function projectReadField(
  output: Row,
  path: string,
  offset: number,
  limit: number,
): { found: false } | { found: true; value: string; meta: NonNullable<MariDbReadTruncation["field"]> } {
  const raw = getByPath(output, path);
  if (raw === undefined) return { found: false };
  const text = typeof raw === "string" ? raw : JSON.stringify(raw, null, 2);
  // A value that does not serialize (e.g. a function reached via an odd path) has
  // no readable window — treat it as unresolved rather than throwing on .slice.
  if (typeof text !== "string") return { found: false };
  const window = text.slice(offset, offset + limit);
  return { found: true, value: window, meta: { path, offset, returned: window.length, total: text.length } };
}

// Post-processes a structured read so a single response stays bounded while the
// model retains a path to every byte. Only touches single-object reads (`.get`):
// list/search results are already summarized arrays and pass straight through.
function applyReadBounding(result: MariDbCommandResult, envelope: Row): MariDbCommandResult {
  if (result.ok === false || result.mode !== "read") return result;
  const output = result.output;
  if (!output || typeof output !== "object" || Array.isArray(output)) return result;

  const fieldPath = firstString(envelope, ["field"]);
  if (fieldPath) {
    const offset = normalizeOffset(firstNumber(envelope, ["offset"]));
    const limit = normalizeLimit(
      firstNumber(envelope, ["limit"]),
      MARI_READ_FIELD_WINDOW_MAX,
      MARI_READ_FIELD_WINDOW_MAX,
    );
    const projected = projectReadField(output as Row, fieldPath, offset, limit);
    if (projected.found) {
      return {
        ...result,
        output: projected.value,
        truncation: {
          truncated: projected.meta.offset > 0 || projected.meta.returned < projected.meta.total,
          field: projected.meta,
        },
      };
    }
    // Requested field did not resolve: return the bounded overview but flag the
    // miss, so the model sees the real field paths (in the elision notes) and
    // retries rather than silently getting the whole object back.
    const overview = boundReadObject(output as Row, MARI_READ_OUTPUT_BUDGET);
    return {
      ...result,
      output: overview.output,
      truncation: { ...overview.truncation, truncated: true, unresolvedField: fieldPath },
    };
  }

  const bounded = boundReadObject(output as Row, MARI_READ_OUTPUT_BUDGET);
  if (!bounded.truncation.truncated) return result;
  return { ...result, output: bounded.output, truncation: bounded.truncation };
}

function summarizeCharacterRow(row: Row): Row {
  const data = (tryParseJsonColumn(row, "data") as Record<string, unknown>) ?? {};
  return {
    id: row.id,
    name: typeof data.name === "string" ? data.name : "(unnamed)",
    comment: row.comment ?? "",
    summary: typeof data.summary === "string" ? data.summary : "",
    tags: Array.isArray(data.tags) ? data.tags.slice(0, 8) : [],
    avatarPath: row.avatarPath ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function summarizeLorebookRow(row: Row): Row {
  return {
    id: row.id,
    name: row.name,
    description: typeof row.description === "string" ? truncateStr(row.description, 120) : "",
    category: row.category ?? "uncategorized",
    isGlobal: row.isGlobal === "true",
    enabled: row.enabled !== "false",
    scanDepth: row.scanDepth,
    tokenBudget: row.tokenBudget,
    vectorQueryDepth: row.vectorQueryDepth,
    vectorIncludeAssistant: row.vectorIncludeAssistant === "true",
    vectorScoreThreshold: row.vectorScoreThreshold,
    vectorMaxResults: row.vectorMaxResults,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// An index row is a preview (lorebook.getEntry returns the whole entry). Every field is bounded,
// so one entry always fits a lorebook.entries page with its id visible (#7407).
function summarizeLorebookEntryRow(row: Row): Row {
  const parsed = parseRow("lorebook_entries", row);
  const allKeys: unknown[] | null = Array.isArray(parsed.keys) ? parsed.keys : null;
  // A shortened key list is flagged, so a keys edit reads the whole list with lorebook.getEntry first.
  const keysTruncated =
    !!allKeys && (allKeys.length > 50 || allKeys.some((key) => typeof key === "string" && key.length > 100));
  return {
    id: parsed.id,
    lorebookId: parsed.lorebookId,
    name: typeof parsed.name === "string" ? truncateStr(parsed.name, 200) : parsed.name,
    description: typeof parsed.description === "string" ? truncateStr(parsed.description, 200) : "",
    tag: typeof parsed.tag === "string" ? truncateStr(parsed.tag, 100) : "",
    enabled: parsed.enabled,
    constant: parsed.constant,
    keys: allKeys
      ? allKeys.slice(0, 50).map((key) => (typeof key === "string" ? truncateStr(key, 100) : key))
      : parsed.keys,
    ...(keysTruncated ? { keysTruncated: true } : {}),
    content: typeof parsed.content === "string" ? truncateStr(parsed.content, 200) : "",
    order: parsed.order,
    createdAt: parsed.createdAt,
    updatedAt: parsed.updatedAt,
  };
}

function parsePromptPresetRow(row: Row): Row {
  return {
    ...row,
    sectionOrder: parseJsonArray(row.sectionOrder),
    groupOrder: parseJsonArray(row.groupOrder),
    variableGroups: parseJsonArray(row.variableGroups),
    variableValues: parseJsonRecord(row.variableValues),
    parameters: parseJsonRecord(row.parameters),
    defaultChoices: parseJsonRecord(row.defaultChoices),
    isDefault: row.isDefault === "true",
  };
}

function summarizePromptPresetRow(row: Row): Row {
  const parsed = parsePromptPresetRow(row);
  return {
    id: parsed.id,
    name: parsed.name,
    description: typeof parsed.description === "string" ? truncateStr(parsed.description, 120) : "",
    imagePath: parsed.imagePath ?? null,
    isDefault: parsed.isDefault,
    author: parsed.author ?? "",
    sectionCount: Array.isArray(parsed.sectionOrder) ? parsed.sectionOrder.length : 0,
    groupCount: Array.isArray(parsed.groupOrder) ? parsed.groupOrder.length : 0,
    choiceDefaults: Object.keys(parseJsonRecord(row.defaultChoices)).length,
    createdAt: parsed.createdAt,
    updatedAt: parsed.updatedAt,
  };
}

// #4812: compact index rows so Prof Mari can SEE a preset's sections/groups/choice-blocks with
// their ids + a content preview, then read one in full and patch it — mirroring lorebook entries.
function summarizePromptSectionRow(row: Row): Row {
  const parsed = parseRow("prompt_sections", row);
  return {
    id: parsed.id,
    presetId: parsed.presetId,
    identifier: parsed.identifier,
    name: parsed.name,
    role: parsed.role,
    enabled: parsed.enabled,
    isMarker: parsed.isMarker,
    groupId: parsed.groupId ?? null,
    injectionPosition: parsed.injectionPosition,
    injectionDepth: parsed.injectionDepth,
    injectionOrder: parsed.injectionOrder,
    skipWrap: parsed.skipWrap,
    content: typeof parsed.content === "string" ? truncateStr(parsed.content, 200) : "",
  };
}

function summarizePromptGroupRow(row: Row): Row {
  const parsed = parseRow("prompt_groups", row);
  return {
    id: parsed.id,
    presetId: parsed.presetId,
    name: parsed.name,
    parentGroupId: parsed.parentGroupId ?? null,
    order: parsed.order,
    enabled: parsed.enabled,
  };
}

function summarizeChoiceBlockRow(row: Row): Row {
  const parsed = parseRow("choice_blocks", row);
  return {
    id: parsed.id,
    presetId: parsed.presetId,
    variableName: parsed.variableName,
    question: typeof parsed.question === "string" ? truncateStr(parsed.question, 160) : "",
    optionCount: parseJsonArray(parsed.options).length,
    multiSelect: parsed.multiSelect,
    sortOrder: parsed.sortOrder,
  };
}

function summarizeAgentConfigRow(row: Row): Row {
  const settings = parseJsonRecord(row.settings);
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    description: typeof row.description === "string" ? truncateStr(row.description, 120) : "",
    phase: row.phase,
    enabled: row.enabled !== "false",
    connectionId: row.connectionId ?? null,
    imagePath: row.imagePath ?? null,
    promptTemplate: typeof row.promptTemplate === "string" ? truncateStr(row.promptTemplate, 160) : "",
    resultType: typeof settings.resultType === "string" ? settings.resultType : undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** L1: one merged row per agent type, combining the installed registry (built-in plus installed
 *  package agents, the same source `GET /capability-packages/agents` reads) with the user's
 *  `agent_configs` row for that type, if any. A type present only in the registry (never
 *  configured) and a type present only in `agent_configs` (a custom agent) both surface here. */
// Exported for the regression lane (L1: a registry-only type must still surface in `agent.list`).
export function summarizeMergedAgentRow(manifest: BuiltInAgentManifest | undefined, configRow: Row | undefined): Row {
  const configSettings = parseJsonRecord(configRow?.settings);
  const settingKeys = Object.keys(
    Object.keys(configSettings).length > 0 ? configSettings : (manifest?.defaultSettings ?? {}),
  );
  const configPrompt = typeof configRow?.promptTemplate === "string" ? configRow.promptTemplate : "";
  return {
    id: configRow?.id ?? null,
    type: manifest?.id ?? String(configRow?.type ?? ""),
    name: (typeof configRow?.name === "string" && configRow.name) || manifest?.name || "",
    // A built-in's description is its manifest's (#10500), whatever an older row stored.
    description: truncateStr(
      manifest?.description ?? (typeof configRow?.description === "string" ? configRow.description : ""),
      120,
    ),
    packageId: manifest?.packageId ?? null,
    phase: typeof configRow?.phase === "string" ? configRow.phase : (manifest?.phase ?? null),
    category: manifest?.category ?? null,
    modes: manifest?.modeAllowlist ? [...manifest.modeAllowlist] : null,
    enabled: configRow ? configRow.enabled !== "false" : manifest?.enabledByDefault === true,
    custom: !manifest,
    promptOverridden: configPrompt.length > 0 && configPrompt !== (manifest?.defaultPromptTemplate ?? ""),
    settingKeys,
  };
}

/** #10220: the id an agent's model summary is keyed by, as the Agents list opens it: type for built-ins, saved id otherwise. */
function agentModelKey(type: unknown, id: unknown): string {
  return BUILT_IN_AGENTS.some((agent) => agent.id === type) ? String(type) : String(id ?? "");
}

/** #10220: an agent's model as the Agents list shows it (#10017), for `agent.get`; named without connection ids. */
function compactAgentModel(summary: AgentModelSummary): Row {
  if (!summary.route) return { notApplicable: summary.notApplicable };
  const { source, primary, unavailable, fallback, maxOutputTokens, outputCap, contextMessages } = summary.route;
  const named = (connection: AgentModelSummaryConnection | null | undefined) =>
    connection ? { name: connection.name, model: connection.model } : null;
  return {
    source,
    primary: named(primary),
    ...(unavailable ? { unavailable } : {}),
    fallback: named(fallback),
    maxOutputTokens,
    outputCap,
    contextMessages,
  };
}

// #10220: a connection's model id has no length limit, so agent.list shortens each id it names to this many characters.
const AGENT_LIST_MODEL_ID_MAX = 80;

/**
 * #10220: `agent.list`'s one-line form of the same model (model ids, fallback, output limit), so a list of dozens of
 * agents stays within one tool output; `agent.get` carries every field, with connection names and context messages.
 */
function agentModelLine(summary: AgentModelSummary): string {
  const { route } = summary;
  if (!route) return `none (${summary.notApplicable})`;
  let shortened = false;
  const id = (connection: AgentModelSummaryConnection) => {
    const full = connection.model || connection.name || connection.connectionId;
    if (full.length <= AGENT_LIST_MODEL_ID_MAX) return full;
    shortened = true;
    return truncateStr(full, AGENT_LIST_MODEL_ID_MAX);
  };
  const model = route.primary ? id(route.primary) : route.unavailable ? "none" : "the chat's model";
  const cap = route.outputCap !== null && route.outputCap < route.maxOutputTokens ? ` (cap ${route.outputCap})` : "";
  const parts = route.unavailable
    ? [`${route.source}: ${model}, skipped (${route.unavailable})`]
    : [
        `${route.source}: ${model}`,
        route.fallback ? `fallback: ${id(route.fallback)}` : "no fallback",
        `${route.maxOutputTokens} max tokens${cap}`,
      ];
  if (shortened) parts.push("model ids shortened, agent.get has them in full");
  return parts.join(" · ");
}

/**
 * The Model a chat is set to: its own, else the Main default, with the chat's catalog pick applied. `chat.diagnose`
 * reads its preset from it; null for Shuffle and for a chat with neither. `chat.effective` resolves as generation does.
 */
async function readChatConnection(db: DB, chat: { connectionId?: string | null; metadata?: unknown }) {
  const connections = createConnectionsStorage(db);
  const stored =
    chat.connectionId === LOCAL_SIDECAR_CONNECTION_ID
      ? createLocalSidecarGenerationConnection()
      : chat.connectionId
        ? await connections.getById(chat.connectionId)
        : await connections.getDefault();
  return stored ? applyChatModelOverride(stored, readChatModelOverride(chat)) : null;
}

const CATALOG_DETAIL_RELEASE_NOTES_LIMIT = 3;
const CATALOG_DETAIL_RELEASE_NOTES_TIMEOUT_MS = 1_500;

export interface OfficialCatalogPackageDetailDeps {
  lookup?: (query: string) => Promise<OfficialAgentCatalogLookupResult>;
  getInstalled?: () => Promise<readonly InstalledCapabilityPackage[]>;
  getReleaseNotes?: (packageId: string) => Promise<readonly CapabilityPackageVersionNote[]>;
  releaseNotesTimeoutMs?: number;
  getDocumentation?: (
    packageId: string,
    entry?: StampedCapabilityCatalogPackage,
  ) => Promise<PackageDocumentationRead | null>;
}

function summarizePackageGuide(doc: PackageDocumentationRead | null, heading?: string, maxChars = 8_000) {
  if (!doc) return { status: "unavailable", topics: [] };
  let content = doc.content;
  if (heading && content) {
    const section = readMarkdownHeading(doc.guideId, content, heading);
    if (!section) return { status: "unavailable", topics: doc.topics, error: "Heading not found in this guide" };
    content = section.content;
  }
  const limit = Math.max(1_000, Math.min(16_000, Math.trunc(maxChars) || 8_000));
  return {
    ...doc,
    content: content?.slice(0, limit),
    truncated: Boolean(content && content.length > limit),
    referenceOnly: true,
  };
}

export interface OfficialCatalogPackageDetailResult {
  ok: boolean;
  output?: Row;
  error?: string;
}

async function resolveWithinBudget<T>(promise: Promise<T>, timeoutMs: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(
      () => {
        if (settled) return;
        settled = true;
        resolve(fallback);
      },
      Math.max(0, timeoutMs),
    );
    void promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

/**
 * Resolves full official catalog package metadata for `agent.catalog.get`, cross-referencing
 * installed package status and best-effort release notes within a bounded timeout.
 */
export async function buildOfficialCatalogPackageDetail(
  rawQuery: string,
  deps?: OfficialCatalogPackageDetailDeps,
): Promise<OfficialCatalogPackageDetailResult> {
  const query = rawQuery.trim();
  if (!query) {
    return { ok: false, error: 'Provide a catalog package "id" or "name".' };
  }
  const lookup = await (deps?.lookup
    ? deps.lookup(query)
    : lookupOfficialAgentCatalogPackage(query, { timeoutMs: 2_000 }));
  if (!lookup.found) {
    const candidates = lookup.candidates.map((candidate) => ({
      id: candidate.id,
      name: candidate.name,
      section: candidate.section,
      ...(candidate.modes ? { modes: candidate.modes } : {}),
      ...(candidate.preview ? { preview: true } : {}),
    }));
    return {
      ok: false,
      error: lookup.ambiguous
        ? `Multiple official catalog packages match "${lookup.query}". Retry with an exact id or name.`
        : `No official catalog package matches "${lookup.query}".`,
      ...(candidates.length > 0 ? { output: { candidates } } : {}),
    };
  }

  const documentationPromise = resolveWithinBudget(
    deps
      ? (deps.getDocumentation?.(lookup.entry.id, lookup.package ?? undefined) ?? Promise.resolve(null))
      : capabilityPackageManager.documentation(lookup.entry.id, "overview", lookup.package ?? undefined),
    1_500,
    null as PackageDocumentationRead | null,
  );

  let installedPackages: readonly InstalledCapabilityPackage[] | null = null;
  try {
    installedPackages = await (deps?.getInstalled ? deps.getInstalled() : capabilityPackageManager.installed());
  } catch {
    installedPackages = null;
  }

  const { entry } = lookup;
  const pkg = lookup.package;
  const installedKnown = installedPackages !== null;
  const installedPkg = installedPackages?.find((item) => item.id === entry.id) ?? null;
  const installed: boolean | null = installedKnown ? Boolean(installedPkg) : null;
  const updateAvailable: boolean | null = !installedKnown
    ? null
    : pkg
      ? Boolean(installedPkg && compareCapabilityPackageVersions(pkg.manifest.version, installedPkg.version) > 0)
      : installedPkg
        ? null
        : false;
  const requiresConnection =
    BUILT_IN_AGENT_MANIFESTS.find((agent) => agent.packageId === entry.id)?.requiresConnection ?? null;

  if (lookup.source === "fallback" || !pkg) {
    return {
      ok: true,
      output: {
        source: "fallback",
        id: entry.id,
        name: entry.name,
        section: entry.section,
        ...(entry.modes ? { modes: entry.modes } : {}),
        summary: entry.summary,
        preview: Boolean(entry.preview),
        ...(requiresConnection ? { requiresConnection } : {}),
        installed,
        installedVersion: installedPkg?.version ?? null,
        installedStatus: installedPkg?.status ?? null,
        updateAvailable,
        releaseNotes: [],
        documentation: summarizePackageGuide(await documentationPromise),
        note: "Live catalog unavailable; showing bundled summary metadata without full manifest permissions or release notes.",
      },
    };
  }

  let rawNotes: readonly CapabilityPackageVersionNote[] = [];
  try {
    const timeoutMs = deps?.releaseNotesTimeoutMs ?? CATALOG_DETAIL_RELEASE_NOTES_TIMEOUT_MS;
    const notesPromise = deps?.getReleaseNotes
      ? deps.getReleaseNotes(entry.id)
      : capabilityPackageManager.releaseNotes(entry.id);
    rawNotes = await resolveWithinBudget(notesPromise, timeoutMs, [] as readonly CapabilityPackageVersionNote[]);
  } catch {
    rawNotes = [];
  }

  const { manifest } = pkg;
  const capabilityApi =
    manifest.schemaVersion === 2 ? `${manifest.capabilityApi.major}.${manifest.capabilityApi.minor}` : null;
  return {
    ok: true,
    output: {
      source: "live",
      id: manifest.id,
      name: manifest.name.trim(),
      version: manifest.version,
      section: entry.section,
      tagline: pkg.store?.tagline?.trim() ?? entry.summary,
      description: manifest.description,
      kind: [...manifest.kind],
      category: pkg.category,
      ...(entry.modes ? { modes: entry.modes } : {}),
      preview: Boolean(pkg.preview),
      permissions: [...manifest.permissions],
      engine: {
        min: manifest.engine.min,
        ...(manifest.engine.maxExclusive ? { maxExclusive: manifest.engine.maxExclusive } : {}),
      },
      capabilityApi,
      restartRequired: manifest.restartRequired,
      ...(requiresConnection ? { requiresConnection } : {}),
      documentationUrl: pkg.documentationUrl ?? null,
      documentation: summarizePackageGuide(await documentationPromise),
      installed,
      installedVersion: installedPkg?.version ?? null,
      installedStatus: installedPkg?.status ?? null,
      updateAvailable,
      releaseNotes: rawNotes.slice(0, CATALOG_DETAIL_RELEASE_NOTES_LIMIT).map((note) => ({
        version: note.version,
        date: note.date,
        notes: note.notes,
        highlight: note.highlight,
      })),
    },
  };
}

function summarizeChatRow(row: Row): Row {
  const charIds = tryParseJsonColumn(row, "characterIds");
  return {
    id: row.id,
    name: row.name,
    mode: row.mode,
    characterIds: Array.isArray(charIds) ? charIds.slice(0, 4) : [],
    personaId: row.personaId ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// #9323: list reads page instead of returning a bare array. A bare array went past the
// read bounding (arrays pass straight through) and the 32k command-output cap cut it mid-row,
// while `offset` was ignored, so asking for the next page returned the first one again.
// A page stops at `limit` rows or once it nears the read budget, whichever comes first, so it
// never reaches that cap; nextOffset points at the first row not shown (null at the end).
const MARI_LIST_PAGE_DEFAULT = 50;
const MARI_LIST_PAGE_MAX = 100;
// Room under the read budget for the envelope keys and the deeper indent of nested rows.
const MARI_LIST_PAGE_BUDGET = MARI_READ_OUTPUT_BUDGET - 2_000;
// Only a single row too large for a page on its own has its long strings cut.
const MARI_LIST_ROW_STRING_CLIP = 2_000;

// Strings inside arrays (tags) are clipped too, so no one field keeps the row over the budget.
function clipListValue(value: unknown): unknown {
  if (typeof value === "string" && value.length > MARI_LIST_ROW_STRING_CLIP) {
    return truncateStr(value, MARI_LIST_ROW_STRING_CLIP);
  }
  if (Array.isArray(value)) return value.map(clipListValue);
  return value;
}

function clipListRow(row: Row): Row {
  const clipped: Row = {};
  for (const [key, value] of Object.entries(row)) clipped[key] = clipListValue(value);
  return clipped;
}

function pageListRows(
  rows: Row[],
  offsetArg: unknown,
  limitArg: unknown,
  fallback = MARI_LIST_PAGE_DEFAULT,
): { items: Row[]; total: number; offset: number; nextOffset: number | null } {
  const offset = normalizeOffset(offsetArg);
  const limit = normalizeLimit(limitArg, fallback, MARI_LIST_PAGE_MAX);
  const total = rows.length;
  const items: Row[] = [];
  let size = 0;
  for (const row of rows.slice(offset, offset + limit)) {
    const cost = prettyLength({ items: [row] });
    if (items.length === 0 && cost > MARI_LIST_PAGE_BUDGET) {
      items.push(clipListRow(row));
      noteArgument(
        `Row ${offset} was too large for a list page, so its long text was cut; read it in full with the matching .get action.`,
      );
      break;
    }
    if (items.length > 0 && size + cost > MARI_LIST_PAGE_BUDGET) break;
    items.push(row);
    size += cost;
  }
  // items.length (not limit), so a page cut short by the budget still points at the next unseen
  // row, a short final page reports null, and an offset past the end returns { items: [], null }.
  const nextOffset = offset + items.length < total ? offset + items.length : null;
  if (nextOffset !== null && items.length < limit) {
    noteArgument(
      `This page stopped after ${items.length} rows to stay under the output limit; call again with offset: ${nextOffset} for the rest.`,
    );
  }
  return { items, total, offset, nextOffset };
}

const CHARACTER_DATA_HINT_KEYS = new Set([
  "name",
  "summary",
  "description",
  "personality",
  "scenario",
  "first_mes",
  "mes_example",
  "creator_notes",
  "system_prompt",
  "post_history_instructions",
  "tags",
  "creator",
  "character_version",
  "alternate_greetings",
  "extensions",
  "character_book",
]);

function hasOwnKey(value: Row, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function looksLikeCharacterData(value: Row): boolean {
  return Array.from(CHARACTER_DATA_HINT_KEYS).some((key) => hasOwnKey(value, key));
}

function looksLikeCharacterRowInput(value: Row): boolean {
  return (
    isRecord(value.data) ||
    (typeof value.data === "string" &&
      ["id", "comment", "avatarPath", "spriteFolderPath", "createdAt", "updatedAt"].some((key) =>
        hasOwnKey(value, key),
      ))
  );
}

function normalizeCharacterDataBase(base: Record<string, unknown>): Record<string, unknown> {
  const parsedData =
    typeof base.data === "string" && looksLikeCharacterRowInput(base) ? parseJsonMaybe(base.data) : null;
  const source =
    isRecord(base.data) &&
    (typeof base.spec === "string" ||
      typeof base.spec_version === "string" ||
      looksLikeCharacterRowInput(base) ||
      !looksLikeCharacterData(base))
      ? (base.data as Record<string, unknown>)
      : isRecord(parsedData)
        ? parsedData
        : base;
  const data = { ...source };
  delete data.spec;
  delete data.spec_version;
  for (const key of Object.keys(data)) {
    if (/^\d+$/.test(key)) delete data[key];
  }
  return data;
}

function parseCharacterDataJsonInput(rawJson: string, label: string): Row {
  const data = normalizeCharacterDataBase(parseRequiredJsonObjectInput(rawJson, label));
  if (!looksLikeCharacterData(data)) {
    throw new Error(
      `${label} must contain a CharacterData card object, such as {"name":"...","description":"..."}. Do not pass a raw table export or tables/characters.json to mari characters.`,
    );
  }
  return data;
}

function addUnknownColumnIssues(meta: TableMeta, row: Row, id: unknown, issues: MariDbValidationIssue[]) {
  const unknownKeys = Object.keys(row).filter((key) => !meta.byKey.has(key));
  if (unknownKeys.length === 0) return;
  const issueId = id == null ? null : String(id);
  const hint =
    meta.name === "characters" && unknownKeys.some((key) => key === "appearance" || key === "backstory")
      ? " Use mari characters update --appearance/--backstory, or patch data.extensions.appearance/backstory."
      : " Check `mari db schema <table>` and nest JSON-column edits under the JSON column name.";
  issues.push({
    level: "error",
    table: meta.name,
    id: issueId,
    message: `Unknown column(s): ${unknownKeys.slice(0, 8).join(", ")}.${hint}`,
  });
}

function addCharacterDataShapeIssues(tableName: string, row: Row, id: unknown, issues: MariDbValidationIssue[]) {
  if (tableName !== "characters") return;
  const card = tryParseJsonColumn(row, "data");
  const issueId = id == null ? null : String(id);
  if (!isRecord(card)) {
    issues.push({
      level: "error",
      table: tableName,
      id: issueId,
      message: "Character data does not look like a CharacterData card",
    });
    return;
  }
  if (typeof card.name !== "string") {
    issues.push({
      level: "error",
      table: tableName,
      id: issueId,
      message: "Character data does not look like a CharacterData card",
    });
  }
  const numericKeys = Object.keys(card).filter((key) => /^\d+$/.test(key));
  if (numericKeys.length > 0) {
    issues.push({
      level: "error",
      table: tableName,
      id: issueId,
      message: `Character data contains numeric keys (${numericKeys.slice(0, 5).join(", ")}) from a table-array merge; repair it with a single CharacterData object, not tables/characters.json.`,
    });
  }
}

/** The app_data card linters, run on what a `mari characters` command would write: its JSON and its flags. */
function assertCliCardInput(
  json: Record<string, unknown>,
  flags: Map<string, string | boolean>,
  command: string,
): void {
  const fromFlags: Record<string, unknown> = {};
  for (const [flagName, fieldName] of [
    ["name", "name"],
    ["summary", "summary"],
    ["description", "description"],
    ["personality", "personality"],
    ["scenario", "scenario"],
    ["first-mes", "first_mes"],
    ["greeting", "greeting"],
    ["backstory", "backstory"],
    ["appearance", "appearance"],
    ["about-me", "aboutMe"],
    ["public-face", "publicFace"],
    ["tags", "tags"],
  ] as const) {
    const val = flagString(flags, flagName);
    if (val !== undefined) fromFlags[fieldName] = val;
  }
  for (const record of [json, fromFlags]) {
    assertCardMacros(record, command);
    assertLiteralCardFields(record, command);
  }
}

/**
 * A new card gets the same extension defaults the card schema gives a card made in the editor, so a card Mari
 * creates never reaches the editor without them (a missing talkativeness read as "NaN%").
 */
function withNewCharacterDefaults(data: Record<string, unknown>): Record<string, unknown> {
  const extensions = isRecord(data.extensions) ? { ...(data.extensions as Record<string, unknown>) } : {};
  const talk = extensions.talkativeness;
  if (typeof talk !== "number" || !Number.isFinite(talk)) extensions.talkativeness = 0.5;
  if (typeof extensions.fav !== "boolean") extensions.fav = false;
  if (typeof extensions.world !== "string") extensions.world = "";
  if (!isRecord(extensions.depth_prompt)) extensions.depth_prompt = { prompt: "", depth: 4, role: "system" };
  return { ...data, extensions };
}

function buildMinimalCharacterData(
  name: string,
  base: Record<string, unknown>,
  flags: Map<string, string | boolean>,
): Record<string, unknown> {
  const normalizedBase = normalizeCharacterDataBase(base);
  const baseExtensions = isRecord(normalizedBase.extensions)
    ? (normalizedBase.extensions as Record<string, unknown>)
    : {};
  const data: Record<string, unknown> = {
    summary: "",
    description: "",
    personality: "",
    scenario: "",
    first_mes: "",
    mes_example: "",
    creator_notes: "",
    character_version: "",
    alternate_greetings: [],
    post_history_instructions: "",
    system_prompt: "",
    tags: [],
    ...normalizedBase,
    name,
    extensions: { ...baseExtensions },
  };
  const topLevelMap: Array<[string, string]> = [
    ["summary", "summary"],
    ["description", "description"],
    ["personality", "personality"],
    ["scenario", "scenario"],
    ["first-mes", "first_mes"],
    ["greeting", "first_mes"],
    ["creator-notes", "creator_notes"],
  ];
  for (const [flagName, fieldName] of topLevelMap) {
    const val = flagString(flags, flagName);
    if (val !== undefined) data[fieldName] = val;
  }
  data.summary = typeof data.summary === "string" ? data.summary.trim() : "";
  // backstory and appearance are Marinara extensions stored under data.extensions.*
  const extensions = data.extensions as Record<string, unknown>;
  const extMap: Array<[string, string]> = [
    ["backstory", "backstory"],
    ["appearance", "appearance"],
    ["about-me", "aboutMe"],
    ["public-face", "publicFace"],
  ];
  for (const [flagName, fieldName] of extMap) {
    const val = flagString(flags, flagName);
    if (val !== undefined) extensions[fieldName] = val;
  }
  const tagsVal = flagString(flags, "tags");
  if (tagsVal !== undefined) {
    data.tags = tagsVal
      ? tagsVal
          .split(/[,|]/)
          .map((t: string) => t.trim())
          .filter(Boolean)
      : [];
  }
  return data;
}

export class MariDbService {
  private pending = new Map<string, PendingRecord>();
  private pendingHydrated = false;
  private history: MariDbHistoryEntry[] = [];
  private writeQueue: Promise<unknown> = Promise.resolve();
  private characterFolderMutationQueue: Promise<void> = Promise.resolve();
  private lorebookFolderMutationQueue: Promise<void> = Promise.resolve();
  // Per-review serialization queue. keepAppliedReview / restoreAppliedReview / rejectRows each do a
  // read-modify-write over pending.get(id) + the durable sidecar across await points; two concurrent
  // requests for the SAME review id would both read the same record and clobber each other on write.
  // Keyed by id so unrelated reviews stay concurrent; entries self-evict once the queue drains.
  private reviewLocks = new Map<string, Promise<unknown>>();

  constructor(private readonly db: DB) {}

  // Saved DeepL keys, Discord webhooks and connection header values show only as saved (the mask) in what Mari
  // reads back, whether they are stored encrypted or still plain from an older version.
  async executeCli(envelope: MariCliEnvelope): Promise<MariDbCommandResult> {
    return redactStoredSecretsDeep(await withArgumentNotes(() => this.runCli(envelope)));
  }

  async executeAction(envelope: MariAppDataActionEnvelope): Promise<MariDbCommandResult> {
    return redactStoredSecretsDeep(await withArgumentNotes(() => this.runAction(envelope)));
  }

  private async runCli(envelope: MariCliEnvelope): Promise<MariDbCommandResult> {
    const argv = envelope.argv ?? [];
    const command = formatCommand(argv, envelope.command);
    const sessionId = envelope.sessionId || "mari-cli";
    try {
      const group = argv[0];
      if (!group || group === "help" || group === "--help" || group === "-h") {
        return { ok: true, mode: "read", command, output: this.topLevelHelpText() };
      }
      if (group === "code") {
        return await this.executeCodeCommand(argv.slice(1), { command, sessionId, cwd: envelope.cwd });
      }
      if (group === "theme" || group === "themes") {
        return await this.executeThemeCommand(argv.slice(1), { command, sessionId, cwd: envelope.cwd });
      }
      if (group === "image" || group === "images" || group === "media") {
        return await getMariImagesService(this.db).execute(argv.slice(1), {
          command,
          sessionId,
          cwd: envelope.cwd,
          resolveReadPath: envelope.resolveReadPath,
        });
      }
      if (group === "wiki" || group === "fandom") {
        return await executeWikiCli(argv.slice(1), { command });
      }
      if (group === "character" || group === "characters") {
        return await this.executeCharactersCommand(argv.slice(1), { command, sessionId, cwd: envelope.cwd });
      }
      if (group === "persona" || group === "personas") {
        return await this.executePersonasCommand(argv.slice(1), { command, sessionId, cwd: envelope.cwd });
      }
      if (group === "lorebook" || group === "lorebooks") {
        return await this.executeLorebooksCommand(argv.slice(1), { command, sessionId, cwd: envelope.cwd });
      }
      if (group === "preset" || group === "presets") {
        return await this.executePresetsCommand(argv.slice(1), { command, sessionId, cwd: envelope.cwd });
      }
      if (group === "chat" || group === "chats") {
        return await this.executeChatsCommand(argv.slice(1), { command, sessionId, cwd: envelope.cwd });
      }
      if (group !== "db") {
        if (group === "storage") {
          return {
            ok: false,
            mode: "read",
            command,
            error:
              "mari storage tx is reserved for a later hot-reload repair phase; use mari db for managed data edits.",
          };
        }
        return { ok: false, mode: "read", command, error: this.topLevelHelpText() };
      }
      return await this.executeDbCommand(argv.slice(1), { command, sessionId, cwd: envelope.cwd });
    } catch (err) {
      logger.warn(err, "[mari-db] command failed");
      return { ok: false, mode: "read", command, error: err instanceof Error ? err.message : String(err) };
    }
  }

  private async runAction(envelope: MariAppDataActionEnvelope): Promise<MariDbCommandResult> {
    let command = "app_data";
    try {
      const action = firstString(envelope, ["action", "type"]);
      if (!action) {
        throw new Error(
          'app_data needs "action" (none was sent), e.g. "character.get" or "character.create". "type" is only a mari CLI alias; this tool takes "action".',
        );
      }
      command = formatAppDataActionCommand(action, envelope);
      // #7999: a value the action cannot read is refused, never replaced. An unreadable
      // "apply" (0, "dry-run") used to write on every create and preview on every update.
      const sent = envelope as Row;
      if (sent.apply != null && firstBoolean(sent, ["apply"]) === undefined) {
        throw new Error(
          `"apply" must be true or false (${describeReceived(sent.apply)}), so nothing was saved. Send "apply": true to save, or "apply": false to preview.`,
        );
      }
      for (const key of ["limit", "offset"]) {
        if (sent[key] != null && sent[key] !== "" && firstNumber(sent, [key]) === undefined) {
          throw new Error(`"${key}" must be a number (${describeReceived(sent[key])}). Leave it out for the default.`);
        }
      }
      const context = {
        command,
        sessionId:
          typeof envelope.sessionId === "string" && envelope.sessionId.trim()
            ? envelope.sessionId.trim()
            : "mari-app-data",
        cwd: typeof envelope.cwd === "string" ? envelope.cwd : undefined,
      };
      const key = normalizeAppDataActionName(action);
      const dispatch = async (): Promise<MariDbCommandResult> => {
        if (key.startsWith("character."))
          return this.executeCharacterAction(key.slice("character.".length), envelope, context);
        if (key.startsWith("persona."))
          return this.executePersonaAction(key.slice("persona.".length), envelope, context);
        if (key.startsWith("lorebook."))
          return this.executeLorebookAction(key.slice("lorebook.".length), envelope, context);
        if (key.startsWith("theme.")) return this.executeThemeAction(key.slice("theme.".length), envelope, context);
        if (key.startsWith("personalextension.")) {
          return this.executePersonalExtensionAction(key.slice("personalextension.".length), envelope, context);
        }
        if (key.startsWith("agent.")) return this.executeAgentAction(key.slice("agent.".length), envelope, context);
        if (key.startsWith("chat.")) return this.executeChatAction(key.slice("chat.".length), envelope, context);
        if (key.startsWith("preset.")) return this.executePresetAction(key.slice("preset.".length), envelope, context);
        if (key.startsWith("homewidget."))
          return this.executeHomeWidgetAction(key.slice("homewidget.".length), envelope, context);
        // #4851: the user's saved memories. Canonical surface is `instruction.*` (the code
        // namespace stays instruction_/mari_); those are the entries in the tool catalog enum.
        if (key.startsWith("skill.")) return this.executeSkillAction(key.slice("skill.".length), envelope, context);
        if (key.startsWith("instruction."))
          return this.executeInstructionAction(key.slice("instruction.".length), envelope, context);
        return {
          ok: false,
          mode: "read",
          command,
          error: `Unknown app_data action "${action}". Actions look like "<namespace>.<action>", e.g. "character.get"; valid namespaces: character, persona, lorebook, theme, personal_extension, agent, chat, preset, home_widget, skill, instruction.`,
        };
      };
      // Field-aware bounding keeps a single read response within the workspace
      // output cap while leaving every elided field re-readable (#4767).
      return applyReadBounding(await dispatch(), envelope);
    } catch (err) {
      logger.warn(err, "[mari-db] structured app_data action failed");
      return { ok: false, mode: "read", command, error: err instanceof Error ? err.message : String(err) };
    } finally {
    }
  }

  /**
   * The books a card brings to a chat: the ones linked to it (Lorebook Assignments) and the
   * one it owns (`lorebooks.characterId`, an embedded card book). Id, name and a short
   * description only, so a caller can decide which book is worth opening.
   */
  private async characterLorebooks(characterId: string): Promise<Row[]> {
    const linked = new Set(
      (await this.rawRows("lorebook_character_links"))
        .filter((link) => String(link.characterId) === characterId)
        .map((link) => String(link.lorebookId)),
    );
    return (await this.rawRows("lorebooks"))
      .filter((book) => linked.has(String(book.id)) || String(book.characterId ?? "") === characterId)
      .map((book) => ({
        id: String(book.id),
        name: String(book.name ?? ""),
        description: truncateStr(String(book.description ?? ""), 160),
        attached: linked.has(String(book.id)) ? "linked" : "owned",
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * `character.folder.list` and `persona.folder.list`. Both libraries keep their folders in `character_groups`
   * (#10015), each its own: a persona folder lists its members as `personaIds`, as the persona API does.
   */
  private async listCardFolders(persona: boolean, command: string): Promise<MariDbCommandResult> {
    const rows = (await this.rawRows("character_groups"))
      .filter((group) => (group.library === "persona") === persona)
      .map((row) => parseRow("character_groups", row))
      .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
    return {
      ok: true,
      mode: "read",
      command,
      output: rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        [persona ? "personaIds" : "characterIds"]: row.characterIds,
      })),
    };
  }

  private async executeCharacterAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    switch (sub) {
      case "folder.list":
        return this.listCardFolders(false, context.command);
      case "list": {
        const search = firstString(args, ["search", "query"])?.toLowerCase();
        const rows = (await this.characterCardRows()).sort((a, b) =>
          String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")),
        );
        const summaries = rows
          .map(summarizeCharacterRow)
          .filter((summary) => !search || JSON.stringify(summary).toLowerCase().includes(search));
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: pageListRows(summaries, firstNumber(args, ["offset"]), firstNumber(args, ["limit"])),
        };
      }
      case "get": {
        const id = requiredString(args, ["id", "characterId"], "character id");
        const row = await this.getRawById(getMeta("characters"), id);
        // #7949: a live 12b sent the name "Aldric" as the id and got a bare null back.
        if (!row) throw missingRecord("character", id, "character.search (or character.list)");
        // The card's own row carries no lorebook relation: attachments live in
        // `lorebook_character_links` and the book it owns in `lorebooks.characterId`.
        // Both are lore a reader would otherwise have to hunt for, so expose them here.
        const lorebooks = await this.characterLorebooks(id);
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: { ...parseRow("characters", row), lorebooks },
        };
      }
      case "search": {
        const query = requiredString(args, ["query", "search"], "character search query").toLowerCase();
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 50, 1000);
        const rows = (await this.characterCardRows())
          .filter((row) => matchesSearchQuery(row, query))
          .slice(0, limit)
          .map(summarizeCharacterRow);
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      case "create": {
        assertCardMacros(args as Record<string, unknown>, "character.create");
        assertLiteralCardFields(args as Record<string, unknown>, "character.create");
        const data = normalizeCharacterActionData(
          actionDataWithTopLevel(args, ["data", "card", "character"], CARD_TOP_LEVEL_KEYS),
        );
        const name = requiredString(data, ["name"], "character name");
        const comment = firstString(data, ["comment"]) ?? "";
        delete data.comment;
        const notices = cardPatchNotices(data, {});
        const droppedPicks = isRecord(data.extensions) ? dropChatPicks(data.extensions) : null;
        if (droppedPicks) notices.push(droppedPicks);
        const timestamp = now();
        const id = firstString(args, ["id", "characterId"]) ?? newId();
        const row: Row = {
          id,
          data: withNewCharacterDefaults(buildMinimalCharacterData(name, data, new Map())),
          comment,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        const result = await this.executeMutation(
          {
            kind: "insert",
            table: "characters",
            id,
            row,
            apply: appDataCreateApply(args),
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
        return withNotices(result, "characters", id, notices);
      }
      case "update": {
        const id = requiredString(args, ["id", "characterId"], "character id");
        const existing = await this.getRawById(getMeta("characters"), id);
        if (!existing) throw missingRecord("character", id, "character.search (or character.list)");
        assertCardMacros(args as Record<string, unknown>, "character.update");
        assertLiteralCardFields(args as Record<string, unknown>, "character.update");
        // `lorebooks` is read off a card but is not a card field; a model will try to write it back.
        // Attaching belongs to the lorebook CLI, so refuse with the command instead of dropping it.
        const sentFields = collectActionRecords(args, ["patch", "data", "card", "character"]);
        const linkField = ["lorebooks", "lorebookIds", "lorebookId", "lorebook"].find(
          (key) => key in args || key in sentFields,
        );
        const sentBooks = "lorebooks" in args ? args : sentFields;
        const bookIds = (books: unknown) =>
          Array.isArray(books)
            ? books
                .map((book) => String(isRecord(book) ? book.id : book))
                .sort()
                .join("\n")
            : null;
        const echoedRead =
          linkField === "lorebooks" &&
          bookIds((sentBooks as Row | undefined)?.lorebooks) === bookIds(await this.characterLorebooks(id));
        if (linkField && !echoedRead) {
          throw new Error(
            `character.update does not attach or detach lorebooks ("${linkField}" was sent and would be ignored). To attach one, send app_data {"action":"lorebook.linkCharacter","lorebookId":"<lorebook id>","characterId":"${id}","reason":"…"}; to detach one, send the same with "action":"lorebook.unlinkCharacter" and "apply":true. Take the lorebook id from lorebook.search, never its name.`,
          );
        }
        const existingDataRaw = tryParseJsonColumn(existing, "data");
        const existingData = isRecord(existingDataRaw) ? existingDataRaw : {};
        const patchData = normalizeCharacterActionData(
          actionDataWithTopLevel(args, ["patch", "data", "card", "character"], CARD_TOP_LEVEL_KEYS),
        );
        // A tolerated echo is ignored, not stored: the link table owns it, and its labels were true only at read time.
        delete patchData.lorebooks;
        // As on a persona, "" clears the comment, and an unchanged one is still a field: it reaches the write and
        // comes back as "No changes".
        const commentSent = typeof patchData.comment === "string";
        const comment = commentSent
          ? (patchData.comment as string).trim()
          : typeof existing.comment === "string"
            ? existing.comment
            : "";
        delete patchData.comment;
        if (Object.keys(patchData).length === 0 && !commentSent) {
          throw new Error(
            'character.update needs a patch field such as name, summary, description, personality, scenario, firstMes, creatorNotes, backstory, appearance, aboutMe, publicFace, tags, or comment (no known field arrived). Send them top-level or inside "patch" or "data"; unknown keys are dropped.',
          );
        }
        const notices = cardPatchNotices(patchData, existingData);
        const name =
          firstString(patchData, ["name"]) ?? (typeof existingData.name === "string" ? existingData.name : "");
        // A comment-only update leaves the card as stored: rebuilding it would trim the summary, a change nobody asked for.
        const commentOnly = Object.keys(patchData).length === 0;
        const row: Row = {
          id,
          data: commentOnly
            ? existingData
            : buildMinimalCharacterData(name, mergeCardPatch(existingData, patchData), new Map()),
          comment,
          avatarPath: existing.avatarPath ?? null,
          spriteFolderPath: existing.spriteFolderPath ?? null,
          createdAt: existing.createdAt,
          updatedAt: now(),
        };
        const result = await this.executeMutation(
          {
            kind: "replace",
            table: "characters",
            id,
            row,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
        return withNotices(result, "characters", id, notices);
      }
      case "onboarding.get": {
        const id = requiredString(args, ["id", "characterId"], "character id");
        const existing = await this.getRawById(getMeta("characters"), id);
        if (!existing) throw missingRecord("character", id, "character.search (or character.list)");
        const data = tryParseJsonColumn(existing, "data");
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: { characterId: id, ...describeCharacterOnboarding(isRecord(data) ? data : {}) },
        };
      }
      case "onboarding.update": {
        const id = requiredString(args, ["id", "characterId"], "character id");
        const existing = await this.getRawById(getMeta("characters"), id);
        if (!existing) throw missingRecord("character", id, "character.search (or character.list)");
        const existingDataRaw = tryParseJsonColumn(existing, "data");
        const existingData = isRecord(existingDataRaw) ? existingDataRaw : {};
        const { onboarding, warnings, counts } = buildOnboardingUpdate(
          existingData,
          args.onboarding ?? args.patch ?? args.data,
          args.questionOps,
        );
        const extensions = isRecord(existingData.extensions) ? existingData.extensions : {};
        const name = typeof existingData.name === "string" ? existingData.name : "";
        const row: Row = {
          id,
          data: buildMinimalCharacterData(
            name,
            { ...existingData, extensions: { ...extensions, onboarding } },
            new Map(),
          ),
          comment: typeof existing.comment === "string" ? existing.comment : "",
          avatarPath: existing.avatarPath ?? null,
          spriteFolderPath: existing.spriteFolderPath ?? null,
          createdAt: existing.createdAt,
          updatedAt: now(),
        };
        const result = await this.executeMutation(
          {
            kind: "replace",
            table: "characters",
            id,
            row,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
        return {
          ...withNotices(result, "characters", id, warnings),
          output: { ...(isRecord(result.output) ? result.output : { message: result.output }), questionCounts: counts },
        };
      }
      case "wardrobe.get": {
        const id = requiredString(args, ["id", "characterId", "personaId"], "character id");
        const card = await this.cardForExtensionOps(id);
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: { characterId: id, ...describeCharacterWardrobe(card.data) },
        };
      }
      case "wardrobe.update": {
        // #10212: item-by-item edits, so one outfit's fix doesn't resend (and risk) every other item.
        const id = requiredString(args, ["id", "characterId", "personaId"], "character id");
        const card = await this.cardForExtensionOps(id);
        // The persona alias lands here too; the refusal names the action she actually called.
        const called = /^s*persona./i.test(firstString(args, ["action", "type"]) ?? "")
          ? "persona.wardrobe.update"
          : "character.wardrobe.update";
        const { wardrobe, counts, notices } = buildWardrobeUpdate(card.data, args.itemOps, called);
        const result = await this.replaceCardExtension(id, card, { wardrobe }, args, context);
        return {
          ...withNotices(result, "characters", id, notices),
          output: { ...(isRecord(result.output) ? result.output : { message: result.output }), itemCounts: counts },
        };
      }
      case "alternatives.get": {
        const id = requiredString(args, ["id", "characterId", "personaId"], "character id");
        const card = await this.cardForExtensionOps(id);
        const chats = await createCharactersStorage(this.db).listCardFieldChats(id);
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: { characterId: id, ...describeCardFieldAlternatives(card.data, chats, { persona: card.persona }) },
        };
      }
      case "alternatives.update": {
        // One alternative at a time: a whole-list rewrite drops the ones left out, and one bad item hides them all.
        const id = requiredString(args, ["id", "characterId", "personaId"], "character id");
        const card = await this.cardForExtensionOps(id);
        const chats = await createCharactersStorage(this.db).listCardFieldChats(id);
        const { alternatives, counts, notices } = buildCardFieldAlternativesUpdate(
          card.data,
          args.alternativeOps,
          chats,
          { persona: card.persona },
        );
        const result = await this.replaceCardExtension(
          id,
          card,
          { cardFieldAlternatives: alternatives },
          args,
          context,
        );
        return {
          ...withNotices(result, "characters", id, notices),
          output: {
            ...(isRecord(result.output) ? result.output : { message: result.output }),
            alternativeCounts: counts,
          },
        };
      }
      case "movetofolder": {
        return this.withCharacterFolderMutationLock(async () => {
          // persona.moveToFolder arrives here too, so a miss points to both libraries' searches.
          const characterId = requiredString(args, ["characterId", "personaId", "id"], "character or persona id");
          const character = await this.getRawById(getMeta("characters"), characterId);
          if (!character) {
            throw missingRecord("character or persona", characterId, "character.search (or persona.search)");
          }
          // A card moves among its own library's folders: both share the table since storage format 12 (#10015).
          const persona = character.library === "persona";
          const kind = persona ? "persona" : "character";

          const requestedFolderId = firstString(args, ["folderId"]);
          const requestedFolderName = firstString(args, ["folderName", "folder"]);
          if (!requestedFolderId && !requestedFolderName) {
            throw new Error(
              `${kind}.moveToFolder needs a top-level "folderId" or "folderName" (neither was sent) — not inside "data". List folders with ${kind}.folder.list.`,
            );
          }

          const groups = (await this.rawRows("character_groups")).filter(
            (group) => (group.library === "persona") === persona,
          );
          const matches = requestedFolderId
            ? groups.filter((group) => group.id === requestedFolderId)
            : groups.filter(
                (group) =>
                  typeof group.name === "string" &&
                  group.name.trim().toLowerCase() === requestedFolderName!.trim().toLowerCase(),
              );
          if (matches.length === 0) {
            if (requestedFolderId) throw missingRecord(`${kind} folder`, requestedFolderId, `${kind}.folder.list`);
            throw new Error(
              `No ${kind} folder is named "${requestedFolderName}". List folders with ${kind}.folder.list; folders are created in the UI only, so ask the user to make it.`,
            );
          }
          if (matches.length > 1) {
            throw new Error(
              `More than one ${kind} folder is named "${requestedFolderName}"; send the folderId from ${kind}.folder.list instead.`,
            );
          }

          return this.executeMutation(
            {
              kind: "character-move-folder",
              table: "character_groups",
              characterId,
              folderId: String(matches[0]!.id),
              apply: firstBoolean(args, ["apply"]) === true,
              cascade: false,
              reason: firstString(args, ["reason"]) ?? null,
              cwd: context.cwd,
            },
            context.command,
            context.sessionId,
          );
        });
      }
      case "rulesetsheet.get":
      case "rulesetsheet.update":
        return this.executeRulesetSheetAction("character", sub, args, context);
      case "mrpg.get":
      case "mrpg.update":
        return this.executeMrpgPicksAction("character", sub, args, context);
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: unknownActionMessage("character", sub, CHARACTER_ACTIONS),
        };
    }
  }

  private async executePersonaAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    // A persona reads and writes as the same card as a character (#10015 D1): `data` is the card,
    // persona-only values sit under `data.extensions`, record columns stay on the row.
    switch (sub) {
      case "folder.list":
        return this.listCardFolders(true, context.command);
      case "list": {
        const rows = (await this.personaCardRows()).sort((a, b) =>
          String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")),
        );
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: pageListRows(
            rows.map(summarizeCharacterRow),
            firstNumber(args, ["offset"]),
            firstNumber(args, ["limit"]),
          ),
        };
      }
      case "active": {
        // Retain legacy read compatibility without reviving a global selection.
        return { ok: true, mode: "read", command: context.command, output: null };
      }
      case "get": {
        const id = requiredString(args, ["id", "personaId"], "persona id");
        const row = await this.personaRawById(id);
        if (!row) throw missingRecord("persona", id, "persona.search (or persona.list)");
        return { ok: true, mode: "read", command: context.command, output: personaCardRow(row) };
      }
      case "search": {
        const query = requiredString(args, ["query", "search"], "persona search query").toLowerCase();
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 50, 1000);
        const rows = (await this.personaCardRows())
          .filter((row) => matchesSearchQuery(row, query))
          .slice(0, limit)
          .map(summarizeCharacterRow);
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      case "create": {
        const data = normalizePersonaActionData(
          actionDataWithTopLevel(args, ["data", "persona", "row"], PERSONA_TOP_LEVEL_KEYS),
        );
        const name = requiredString(data, ["name"], "persona name");
        const comment = firstString(data, ["comment"]) ?? "";
        delete data.comment;
        const notices = cardPatchNotices(data, {});
        const droppedPicks = isRecord(data.extensions) ? dropChatPicks(data.extensions) : null;
        if (droppedPicks) notices.push(droppedPicks);
        const timestamp = now();
        const id = firstString(args, ["id", "personaId"]) ?? newId();
        const row: Row = {
          id,
          data: normalizePersonaCard(mergeCardPatch(emptyPersonaCard(timestamp), { ...data, name })),
          comment,
          avatarPath: null,
          spriteFolderPath: null,
          library: "persona",
          embedding: null,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        const result = await this.executeMutation(
          {
            kind: "insert",
            table: "characters",
            id,
            row,
            apply: appDataCreateApply(args),
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
        return withNotices(result, "characters", id, notices);
      }
      case "update": {
        const id = requiredString(args, ["id", "personaId"], "persona id");
        const existing = await this.personaRawById(id);
        if (!existing) throw missingRecord("persona", id, "persona.search (or persona.list)");
        const stored = storedPersonaRow(existing);
        const patchData = normalizePersonaActionData(
          actionDataWithTopLevel(args, ["patch", "data", "persona"], PERSONA_TOP_LEVEL_KEYS),
        );
        const existingComment = typeof stored.comment === "string" ? stored.comment : "";
        // "" clears the comment, as on a character.
        const commentSent = typeof patchData.comment === "string";
        const comment = commentSent ? (patchData.comment as string).trim() : existingComment;
        delete patchData.comment;
        // An unchanged comment is still a field: it reaches the write and comes back as "No changes".
        if (Object.keys(patchData).length === 0 && !commentSent) {
          throw new Error(
            'persona.update needs a patch field such as name, summary, description, personality, scenario, backstory, appearance, aboutMe, publicFace, creator, creatorNotes, tags, comment, or extensions.<key> (no known field arrived). Send them top-level or inside "patch" or "data"; persona-only values such as imageNegativeTags go in "patch.extensions".',
          );
        }
        const existingCard: Row = storedCardBase(stored.data) ?? { name: "", extensions: {} };
        const notices = cardPatchNotices(patchData, existingCard);
        // A name is never cleared, as on a character.
        const name =
          firstString(patchData, ["name"]) ?? (typeof existingCard.name === "string" ? existingCard.name : "");
        const row: Row = {
          id,
          data: normalizePersonaCard(mergeCardPatch(existingCard, { ...patchData, name })),
          comment,
          avatarPath: stored.avatarPath ?? null,
          spriteFolderPath: null,
          library: "persona",
          embedding: stored.embedding ?? null,
          createdAt: stored.createdAt,
          updatedAt: now(),
        };
        const result = await this.executeMutation(
          {
            kind: "replace",
            table: "characters",
            id,
            row,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
        return withNotices(result, "characters", id, notices);
      }
      case "rulesetsheet.get":
      case "rulesetsheet.update":
        return this.executeRulesetSheetAction("persona", sub, args, context);
      case "mrpg.get":
      case "mrpg.update":
        return this.executeMrpgPicksAction("persona", sub, args, context);
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: unknownActionMessage("persona", sub, PERSONA_ACTIONS),
        };
    }
  }

  /**
   * `character.rulesetSheet.get|update` and `persona.rulesetSheet.get|update`: one ruleset's sheet on a
   * card (`data.extensions.rulesetSheets`) or a persona (`personaStats.rulesetSheets`). The update only
   * ever replaces that one ruleset's entry; everything else on the card or in personaStats is kept.
   */
  private async executeRulesetSheetAction(
    owner: "character" | "persona",
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const table = "characters";
    const id =
      owner === "character"
        ? requiredString(args, ["characterId", "id"], "character id")
        : requiredString(args, ["personaId", "id"], "persona id");
    const existing: Row | null =
      owner === "character" ? await this.getRawById(getMeta(table), id) : await this.personaViewById(id);
    if (!existing) throw new Error(`${owner === "character" ? "Character" : "Persona"} ${id} not found`);
    const column = owner === "character" ? "data" : "personaStats";
    const rawColumn = existing[column];
    const parsedColumn = tryParseJsonColumn(existing, column);
    if (parsedColumn === undefined && typeof rawColumn === "string" && rawColumn.trim() !== "") {
      throw new Error(`The ${owner}'s ${column} cannot be read, so its ruleset sheets are left as they are.`);
    }
    const holder = isRecord(parsedColumn) ? parsedColumn : {};
    const extensions = owner === "character" && isRecord(holder.extensions) ? holder.extensions : {};
    const sheets = owner === "character" ? extensions.rulesetSheets : holder.rulesetSheets;
    const storedSheets = isRecord(sheets) ? sheets : {};
    const registry = await readRulesetRegistry(this.db);
    const installed = [...registry.values()].map(({ definition }) => ({ id: definition.id, name: definition.name }));
    const rulesetId = firstString(args, ["rulesetId", "ruleset"]);
    const ownerKey = owner === "character" ? "characterId" : "personaId";

    if (sub === "rulesetsheet.get" && !rulesetId) {
      return {
        ok: true,
        mode: "read",
        command: context.command,
        output: {
          [ownerKey]: id,
          sheets: Object.keys(storedSheets).map((key) => ({ rulesetId: key, installed: registry.has(key) })),
          installed,
        },
      };
    }
    if (!rulesetId) throw new Error(`${owner}.rulesetSheet.update needs a rulesetId`);
    const registered = registry.get(rulesetId);
    if (!registered) {
      throw new Error(
        `Ruleset ${rulesetId} is not installed. Installed rulesets: ${
          installed.map((entry) => `${entry.id} (${entry.name})`).join(", ") || "none"
        }`,
      );
    }
    const stored = Object.hasOwn(storedSheets, rulesetId) ? storedSheets[rulesetId] : undefined;
    if (sub === "rulesetsheet.get") {
      return {
        ok: true,
        mode: "read",
        command: context.command,
        output: { [ownerKey]: id, ...describeRulesetSheet(registered.definition, stored) },
      };
    }

    const patched = applyRulesetSheetPatch(registered.definition, stored, args.patch ?? args.data);
    const next = patched.ok ? withRulesetSheet(storedSheets, rulesetId, patched.envelope) : patched;
    if (!next.ok) {
      return {
        ok: false,
        mode: "read",
        command: context.command,
        error: `The ${registered.definition.name} sheet was not changed. Fix these and resend:\n- ${next.issues.join("\n- ")}`,
      };
    }
    const mutation = {
      apply: firstBoolean(args, ["apply"]) === true,
      cascade: false,
      reason: firstString(args, ["reason"]) ?? null,
      cwd: context.cwd,
    };
    if (owner === "persona") {
      // A replace, not a patch: a patch deep-merges personaStats, so a cleared value would come back.
      const row: Row = {
        ...existing,
        personaStats: { ...holder, rulesetSheets: next.sheets },
        updatedAt: now(),
      };
      return this.executePersonaMutation(
        { kind: "replace", table, id, row, ...mutation },
        context.command,
        context.sessionId,
      );
    }
    const name = typeof holder.name === "string" ? holder.name : "";
    const row: Row = {
      id,
      data: buildMinimalCharacterData(
        name,
        { ...holder, extensions: { ...extensions, rulesetSheets: next.sheets } },
        new Map(),
      ),
      comment: typeof existing.comment === "string" ? existing.comment : "",
      avatarPath: existing.avatarPath ?? null,
      spriteFolderPath: existing.spriteFolderPath ?? null,
      createdAt: existing.createdAt,
      updatedAt: now(),
    };
    return this.executeMutation({ kind: "replace", table, id, row, ...mutation }, context.command, context.sessionId);
  }

  /**
   * `character.mrpg.get|update` and `persona.mrpg.get|update`: the MRPG picks of a card's or persona's
   * Game Mode section (`data.extensions.classic`, `personaStats.classic`): the starting tree, up to two
   * stats it is strong in and one it is weak in. The update replaces only the fields it sends (`null`
   * clears one back to Auto), refuses anything the card's builder would refuse, and marks the builder
   * finished so the card shows the picks. Everything else on the card or in personaStats is kept.
   */
  private async executeMrpgPicksAction(
    owner: "character" | "persona",
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const table = "characters";
    const id =
      owner === "character"
        ? requiredString(args, ["characterId", "id"], "character id")
        : requiredString(args, ["personaId", "id"], "persona id");
    const existing: Row | null =
      owner === "character" ? await this.getRawById(getMeta(table), id) : await this.personaViewById(id);
    if (!existing) throw new Error(`${owner === "character" ? "Character" : "Persona"} ${id} not found`);
    const column = owner === "character" ? "data" : "personaStats";
    const rawColumn = existing[column];
    const parsedColumn = tryParseJsonColumn(existing, column);
    if (parsedColumn === undefined && typeof rawColumn === "string" && rawColumn.trim() !== "") {
      throw new Error(`The ${owner}'s ${column} cannot be read, so its MRPG picks are left as they are.`);
    }
    const holder = isRecord(parsedColumn) ? parsedColumn : {};
    const extensions = owner === "character" && isRecord(holder.extensions) ? holder.extensions : {};
    const stored = readMarinaraCardClassic(owner === "character" ? extensions.classic : holder.classic) ?? {};
    const ownerKey = owner === "character" ? "characterId" : "personaId";
    const describe = (picks: Row) => ({
      [ownerKey]: id,
      tree: picks.tree ?? "auto",
      strong: picks.strong ?? [],
      weak: picks.weak ?? null,
      trees: MARINARA_ARCHETYPES,
      stats: MARINARA_STATS,
    });
    if (sub === "mrpg.get")
      return { ok: true, mode: "read", command: context.command, output: describe({ ...stored }) };

    const patch = isRecord(args.patch) ? args.patch : isRecord(args.data) ? args.data : {};
    const issues: string[] = [];
    const next: Row = { ...stored };
    const isStat = (value: unknown) =>
      typeof value === "string" && (MARINARA_STATS as readonly string[]).includes(value);
    if ("tree" in patch) {
      const tree = typeof patch.tree === "string" ? patch.tree.trim().toLowerCase() : patch.tree;
      if (tree === null || tree === "" || tree === "auto") delete next.tree;
      else if (typeof tree === "string" && (MARINARA_ARCHETYPES as readonly string[]).includes(tree)) next.tree = tree;
      else issues.push(`tree must be one of ${MARINARA_ARCHETYPES.join(", ")}, or null for Auto`);
    }
    if ("strong" in patch) {
      const strong = patch.strong === null ? [] : patch.strong;
      if (!Array.isArray(strong) || !strong.every(isStat) || new Set(strong).size !== strong.length) {
        issues.push(`strong must be a list of different stats from ${MARINARA_STATS.join(", ")}`);
      } else if (strong.length > MARINARA_CLASSIC_STRONG_PICKS) {
        issues.push(`strong takes at most ${MARINARA_CLASSIC_STRONG_PICKS} stats`);
      } else if (strong.length) next.strong = strong;
      else delete next.strong;
    }
    if ("weak" in patch) {
      if (patch.weak === null || patch.weak === "") delete next.weak;
      else if (isStat(patch.weak)) next.weak = patch.weak;
      else issues.push(`weak must be one stat from ${MARINARA_STATS.join(", ")}, or null`);
    }
    if (!("tree" in patch) && !("strong" in patch) && !("weak" in patch)) {
      issues.push("send at least one of tree, strong or weak in patch");
    }
    if (typeof next.weak === "string" && Array.isArray(next.strong) && next.strong.includes(next.weak)) {
      issues.push(`${next.weak} can't be both strong and weak`);
    }
    if (issues.length) {
      return {
        ok: false,
        mode: "read",
        command: context.command,
        error: `The MRPG picks were not changed. Fix these and resend:\n- ${issues.join("\n- ")}`,
      };
    }
    const classic = readMarinaraCardClassic({ ...next, built: true })!;
    const mutation = {
      apply: firstBoolean(args, ["apply"]) === true,
      cascade: false,
      reason: firstString(args, ["reason"]) ?? null,
      cwd: context.cwd,
    };
    if (owner === "persona") {
      const row: Row = { ...existing, personaStats: { ...holder, classic }, updatedAt: now() };
      return this.executePersonaMutation(
        { kind: "replace", table, id, row, ...mutation },
        context.command,
        context.sessionId,
      );
    }
    const name = typeof holder.name === "string" ? holder.name : "";
    const row: Row = {
      id,
      data: buildMinimalCharacterData(name, { ...holder, extensions: { ...extensions, classic } }, new Map()),
      comment: typeof existing.comment === "string" ? existing.comment : "",
      avatarPath: existing.avatarPath ?? null,
      spriteFolderPath: existing.spriteFolderPath ?? null,
      createdAt: existing.createdAt,
      updatedAt: now(),
    };
    return this.executeMutation({ kind: "replace", table, id, row, ...mutation }, context.command, context.sessionId);
  }

  private assignLorebookActionFields(target: Row, source: Row): boolean {
    let changed = false;
    changed = assignStringField(target, source, ["name"], "name") || changed;
    changed = assignStringField(target, source, ["description"], "description") || changed;
    const category = firstString(source, ["category"]);
    if (category !== undefined) {
      target.category = normalizeLorebookCategory(category);
      changed = true;
    }
    changed = assignListField(target, source, ["tags"], "tags") || changed;
    changed = assignBooleanTextField(target, source, ["isGlobal", "global"], "isGlobal") || changed;
    changed = assignBooleanTextField(target, source, ["enabled"], "enabled") || changed;
    if (firstBoolean(source, ["enable"]) === true) {
      target.enabled = "true";
      changed = true;
    }
    if (firstBoolean(source, ["disable"]) === true) {
      target.enabled = "false";
      changed = true;
    }
    changed =
      assignBoundedNumberField(target, source, ["scanDepth", "scan_depth"], "scanDepth", 0, Number.MAX_SAFE_INTEGER) ||
      changed;
    changed =
      assignBoundedNumberField(
        target,
        source,
        ["tokenBudget", "token_budget"],
        "tokenBudget",
        0,
        Number.MAX_SAFE_INTEGER,
      ) || changed;
    changed =
      assignBoundedNumberField(
        target,
        source,
        ["entryLimit", "entry_limit"],
        "entryLimit",
        LIMITS.LOREBOOK_ENTRY_LIMIT_MIN,
        LIMITS.LOREBOOK_ENTRY_LIMIT_MAX,
      ) || changed;
    changed =
      assignBooleanTextField(target, source, ["recursiveScanning", "recursive"], "recursiveScanning") || changed;
    changed =
      assignBoundedNumberField(
        target,
        source,
        ["maxRecursionDepth", "max_recursion_depth"],
        "maxRecursionDepth",
        1,
        10,
      ) || changed;
    changed =
      assignBooleanTextField(
        target,
        source,
        ["excludeFromVectorization", "vectorsDisabled"],
        "excludeFromVectorization",
      ) || changed;
    changed =
      assignBooleanTextField(
        target,
        source,
        ["vectorIncludeAssistant", "vector_include_assistant"],
        "vectorIncludeAssistant",
      ) || changed;
    changed =
      assignBoundedNumberField(
        target,
        source,
        ["vectorQueryDepth", "vector_query_depth"],
        "vectorQueryDepth",
        0,
        LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_MAX,
      ) || changed;
    changed =
      assignBoundedNumberField(
        target,
        source,
        ["vectorScoreThreshold", "vector_score_threshold"],
        "vectorScoreThreshold",
        0,
        1,
        false,
      ) || changed;
    changed =
      assignBoundedNumberField(
        target,
        source,
        ["vectorMaxResults", "vector_max_results"],
        "vectorMaxResults",
        LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MIN,
        LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MAX,
      ) || changed;
    if (isRecord(source.scope)) {
      target.scope = clone(source.scope);
      changed = true;
    }
    return changed;
  }

  private assignLorebookEntryActionFields(target: Row, source: Row): boolean {
    let changed = false;
    changed = assignStringField(target, source, ["name"], "name") || changed;
    changed = assignStringField(target, source, ["content"], "content") || changed;
    changed = assignStringField(target, source, ["description"], "description") || changed;
    changed = assignStringField(target, source, ["tag"], "tag") || changed;
    changed = assignListField(target, source, ["keys"], "keys") || changed;
    changed = assignListField(target, source, ["secondaryKeys", "secondary_keys"], "secondaryKeys") || changed;
    changed = assignBooleanTextField(target, source, ["enabled"], "enabled") || changed;
    if (firstBoolean(source, ["enable"]) === true) {
      target.enabled = "true";
      changed = true;
    }
    if (firstBoolean(source, ["disable"]) === true) {
      target.enabled = "false";
      changed = true;
    }
    changed = assignBooleanTextField(target, source, ["constant"], "constant") || changed;
    changed = assignNumberField(target, source, ["order"], "order") || changed;
    changed = assignNumberField(target, source, ["position"], "position") || changed;
    for (const key of ["outletName", "outlet_name"]) {
      const value = source[key];
      if (typeof value !== "string") continue;
      target.outletName = value.trim();
      changed = true;
      break;
    }
    changed = assignNumberField(target, source, ["depth"], "depth") || changed;
    changed = assignStringField(target, source, ["role"], "role") || changed;
    changed = assignStringField(target, source, ["group"], "group") || changed;
    // Decision activation (#6570), limited and validated like the entry API. An empty
    // statement clears it; an unknown mode is refused rather than turned off.
    const statementKey = ["decisionStatement", "decision_statement"].find((key) => typeof source[key] === "string");
    if (statementKey !== undefined) {
      target.decisionStatement = parseLorebookDecisionActivation({
        decisionStatement: source[statementKey],
      }).decisionStatement;
      changed = true;
    }
    const decisionMode = firstString(source, ["decisionMode", "decision_mode"]);
    if (decisionMode !== undefined) {
      const parsedMode = lorebookDecisionModeSchema.safeParse(decisionMode.toLowerCase());
      if (!parsedMode.success) throw new Error(`decisionMode must be off, require or trigger, not "${decisionMode}"`);
      target.decisionMode = parsedMode.data;
      changed = true;
    }
    // Pictures read with the statement, for a decision model that reads pictures.
    const picturesKey = ["decisionPictures", "decision_pictures"].find((key) => source[key] !== undefined);
    if (picturesKey !== undefined) {
      target.decisionPictures = parseLorebookDecisionActivation({
        decisionPictures: source[picturesKey],
      }).decisionPictures;
      changed = true;
    }
    const withinKey = ["decisionMediaWithin", "decision_media_within"].find((key) => source[key] !== undefined);
    if (withinKey !== undefined) {
      target.decisionMediaWithin = parseLorebookDecisionActivation({
        decisionMediaWithin: source[withinKey],
      }).decisionMediaWithin;
      changed = true;
    }
    changed = assignBooleanTextField(target, source, ["selective"], "selective") || changed;
    const selectiveLogic = normalizeSelectiveLogic(source);
    if (selectiveLogic !== undefined) {
      target.selectiveLogic = selectiveLogic;
      changed = true;
    }
    changed =
      assignBooleanTextField(target, source, ["matchWholeWords", "match_whole_words"], "matchWholeWords") || changed;
    changed = assignBooleanTextField(target, source, ["caseSensitive", "case_sensitive"], "caseSensitive") || changed;
    changed = assignBooleanTextField(target, source, ["useRegex", "use_regex"], "useRegex") || changed;
    // #4791 follow-up: the remaining user-editable entry settings — activation chance, timing,
    // recursion, grouping, matching filters, and per-entry vectorization. Nullable numbers accept an
    // explicit null to clear; filter modes and matching sources are validated against their enums.
    // (folderId is validated against the entry's own lorebook in the add/update handlers below, which
    // have DB access; it cannot be resolved from this synchronous helper.)
    changed =
      assignNullableNumberField(target, source, ["probability"], "probability", { min: 0, max: 100, integer: true }) ||
      changed;
    changed = assignNullableNumberField(target, source, ["scanDepth", "scan_depth"], "scanDepth") || changed;
    changed = assignNullableNumberField(target, source, ["sticky"], "sticky") || changed;
    changed = assignNullableNumberField(target, source, ["cooldown"], "cooldown") || changed;
    changed = assignNullableNumberField(target, source, ["delay"], "delay") || changed;
    changed =
      assignNullableNumberField(target, source, ["ephemeral"], "ephemeral", { min: 0, integer: true }) || changed;
    changed = assignNullableNumberField(target, source, ["groupWeight", "group_weight"], "groupWeight") || changed;
    changed =
      assignBooleanTextField(target, source, ["preventRecursion", "prevent_recursion"], "preventRecursion") || changed;
    changed =
      assignBooleanTextField(target, source, ["excludeRecursion", "exclude_recursion"], "excludeRecursion") || changed;
    changed =
      assignBooleanTextField(target, source, ["delayUntilRecursion", "delay_until_recursion"], "delayUntilRecursion") ||
      changed;
    changed =
      assignBooleanTextField(
        target,
        source,
        ["excludeFromVectorization", "exclude_from_vectorization"],
        "excludeFromVectorization",
      ) || changed;
    changed = assignBooleanTextField(target, source, ["locked"], "locked") || changed;
    changed =
      assignFilterModeField(target, source, ["characterFilterMode", "character_filter_mode"], "characterFilterMode") ||
      changed;
    changed =
      assignListField(target, source, ["characterFilterIds", "character_filter_ids"], "characterFilterIds") || changed;
    changed =
      assignFilterModeField(
        target,
        source,
        ["characterTagFilterMode", "character_tag_filter_mode"],
        "characterTagFilterMode",
      ) || changed;
    changed =
      assignListField(target, source, ["characterTagFilters", "character_tag_filters"], "characterTagFilters") ||
      changed;
    changed =
      assignFilterModeField(
        target,
        source,
        ["generationTriggerFilterMode", "generation_trigger_filter_mode"],
        "generationTriggerFilterMode",
      ) || changed;
    changed =
      assignListField(
        target,
        source,
        ["generationTriggerFilters", "generation_trigger_filters"],
        "generationTriggerFilters",
      ) || changed;
    changed =
      assignMatchingSourcesField(
        target,
        source,
        ["additionalMatchingSources", "additional_matching_sources"],
        "additionalMatchingSources",
      ) || changed;
    return changed;
  }

  /**
   * Resolve and validate a folderId change for a lorebook entry. The add/update handlers own this
   * (not the synchronous field helper) because it needs a DB lookup: an explicit null / empty / "none"
   * clears placement, otherwise the folder must exist and belong to the entry's own lorebook — mirroring
   * the CLI (`mari lorebooks add-entry/update-entry --folder-id`) and the storage layer.
   */
  private async assignEntryFolderId(target: Row, source: Row, lorebookId: string): Promise<void> {
    for (const key of ["folderId", "folder_id"]) {
      if (!(key in source)) continue;
      const value = source[key];
      if (value === null || (typeof value === "string" && (!value.trim() || value.trim().toLowerCase() === "none"))) {
        target.folderId = null;
        return;
      }
      if (typeof value === "string") {
        const folderId = value.trim();
        const folderRow = await this.getRawById(getMeta("lorebook_folders"), folderId);
        if (!folderRow || String(folderRow.lorebookId) !== String(lorebookId)) {
          throw new Error(`Folder ${folderId} not found in lorebook ${lorebookId}`);
        }
        target.folderId = folderId;
        return;
      }
      return;
    }
  }

  // #4851: Professor Mari's persistent standing instructions ("memories").
  // Reads (list/get) back the index-and-fetch injection; writes (remember/update/
  // forget) run through executeMutation so each surfaces a Keep/Restore card.
  // Custom skills are injected index-and-fetch, so Mari reads a full skill body here.
  // Read-only: skills are managed from the Skills panel, never by Mari.
  private async executeSkillAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const { skills } = await getProfessorMariWorkspaceSkillsService().list();
    switch (sub) {
      case "list": {
        // Paged and description-truncated for the same read-budget reason as instruction.list.
        const offset = normalizeOffset(firstNumber(args, ["offset"]));
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 40, 50);
        const total = skills.length;
        const items = skills.slice(offset, offset + limit).map(({ content: _content, ...summary }) => ({
          ...summary,
          description:
            typeof summary.description === "string" ? truncateStr(summary.description, 120) : summary.description,
        }));
        const nextOffset = offset + items.length < total ? offset + items.length : null;
        return { ok: true, mode: "read", command: context.command, output: { items, total, offset, nextOffset } };
      }
      case "get": {
        const id = requiredString(args, ["id", "skillId"], "skill id");
        const row = skills.find((skill) => skill.id === id) ?? null;
        return { ok: Boolean(row), mode: "read", command: context.command, output: row };
      }
      default:
        return { ok: false, mode: "read", command: context.command, error: `Unsupported skill action: ${sub}` };
    }
  }

  private async executeInstructionAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const storage = createMariInstructionsStorage(this.db);
    switch (sub) {
      case "list": {
        // The lean index Mari also sees injected each turn: title + one-liner, NO
        // content (she fetches a body with instruction.get only when it's relevant).
        //
        // Paged, because an unbounded list overflows the read budget: the envelope is
        // an object, so it runs through boundReadObject (MARI_READ_OUTPUT_BUDGET = 24k),
        // which elides an oversized `items` array AS A UNIT, hiding every id and making
        // the tail unfetchable. Descriptions are truncated here (Mari fetches the full
        // memory with instruction.get before acting on it), and the page is capped so the
        // worst case stays well under budget by construction: 50 rows x ~434 pretty chars
        // (120-char name + 120-char truncated description + flags/ts) ≈ 21.8k < 24k.
        const offset = normalizeOffset(firstNumber(args, ["offset"]));
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 40, 50);
        const rows = await storage.list();
        const total = rows.length;
        const items = rows.slice(offset, offset + limit).map((row) => ({
          id: row.id,
          name: row.name,
          description: truncateStr(row.description, 120),
          persistent: row.persistent,
          enabled: row.enabled,
          updatedAt: row.updatedAt,
        }));
        // items.length (not limit), so a short final page reports nextOffset: null and an
        // offset past the end returns { items: [], nextOffset: null }.
        const nextOffset = offset + items.length < total ? offset + items.length : null;
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: { items, total, offset, nextOffset },
        };
      }
      case "get": {
        const id = requiredString(args, ["id", "instructionId", "memoryId"], "memory id");
        const row = await storage.get(id);
        return { ok: Boolean(row), mode: "read", command: context.command, output: row };
      }
      case "remember": {
        const data = actionDataWithTopLevel(
          args,
          ["data", "instruction", "memory", "row"],
          // NB: no "enabled"; Mari never sets a memory's enabled state (see buildInstructionInsertRow).
          [
            "name",
            "title",
            "label",
            "description",
            "summary",
            "content",
            "text",
            "body",
            "memory",
            "persistent",
            "pinned",
            "always",
            "alwaysInject",
            "always_inject",
          ],
        );
        const timestamp = now();
        const id = firstString(args, ["id", "instructionId", "memoryId"]) ?? newId();
        const row = buildInstructionInsertRow(data, id, timestamp);
        return this.executeMutation(
          {
            kind: "insert",
            table: "mari_instructions",
            id,
            row,
            apply: appDataCreateApply(args),
            instructionMutation: true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      case "update": {
        const id = requiredString(args, ["id", "instructionId", "memoryId"], "memory id");
        const data = actionDataWithTopLevel(
          args,
          ["patch", "data", "instruction", "memory"],
          // NB: no "enabled"; only the user toggles a memory's enabled state (see buildInstructionPatch).
          [
            "name",
            "title",
            "label",
            "description",
            "summary",
            "content",
            "text",
            "body",
            "memory",
            "persistent",
            "pinned",
            "always",
            "alwaysInject",
            "always_inject",
          ],
        );
        const patch = buildInstructionPatch(data);
        if (Object.keys(patch).length <= 1) {
          throw new Error("instruction.update needs a field to change: name, description, content, or persistent.");
        }
        return this.executeMutation(
          {
            kind: "patch",
            table: "mari_instructions",
            id,
            patch,
            apply: firstBoolean(args, ["apply"]) === true,
            instructionMutation: true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      case "forget": {
        const id = requiredString(args, ["id", "instructionId", "memoryId"], "memory id");
        // Fail loudly on a missing id instead of a no-op delete that reports success (which would
        // make Mari tell the user a memory was forgotten when nothing changed).
        if (!(await this.getRawById(getMeta("mari_instructions"), id))) {
          throw new Error(`Memory ${id} not found.`);
        }
        return this.executeMutation(
          {
            kind: "delete",
            table: "mari_instructions",
            id,
            apply: firstBoolean(args, ["apply"]) === true,
            instructionMutation: true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: `Unsupported instruction action "${sub}". Use list, get, remember, update, or forget.`,
        };
    }
  }

  private async executeLorebookAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    switch (sub) {
      case "list": {
        const globalOnly = firstBoolean(args, ["global", "isGlobal"]) === true;
        const rows = (await this.rawRows("lorebooks"))
          .filter((row) => !globalOnly || row.isGlobal === "true")
          .sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: pageListRows(
            rows.map(summarizeLorebookRow),
            firstNumber(args, ["offset"]),
            firstNumber(args, ["limit"]),
          ),
        };
      }
      case "get": {
        const id = requiredString(args, ["id", "lorebookId"], "lorebook id");
        const row = await this.getRawById(getMeta("lorebooks"), id);
        if (!row) throw missingRecord("lorebook", id, "lorebook.search (or lorebook.list)");
        const entryCount = (await this.rawRows("lorebook_entries")).filter((entry) => entry.lorebookId === id).length;
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: { ...parseRow("lorebooks", row), entryCount },
        };
      }
      case "entries": {
        const output = await this.pageLorebookEntries(
          requiredString(args, ["lorebookId", "id"], "lorebook id"),
          firstString(args, ["entryId"]),
          firstNumber(args, ["offset"]),
          firstNumber(args, ["limit"]),
        );
        return { ok: true, mode: "read", command: context.command, output };
      }
      case "getentry": {
        const entryId = requiredString(args, ["entryId", "id"], "lorebook entry id");
        const row = await this.getRawById(getMeta("lorebook_entries"), entryId);
        return {
          ok: !!row,
          mode: "read",
          command: context.command,
          output: row ? parseRow("lorebook_entries", row) : null,
        };
      }
      case "search": {
        const query = requiredString(args, ["query", "search"], "lorebook search query").toLowerCase();
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 50, 1000);
        const rows = (await this.rawRows("lorebooks"))
          .filter((row) => matchesSearchQuery(row, query))
          .slice(0, limit)
          .map(summarizeLorebookRow);
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      // L4: why an entry did or did not fire. Wraps the same scanner the editor's
      // test tool and real generations use (`runLorebookTestScan`), so Mari's
      // answer cannot drift from what actually happens. Only keys and gate
      // reasons leave this call - never the scanned message text.
      case "testscan": {
        const lorebookId = requiredString(args, ["lorebookId", "id"], "lorebook id");
        const chatId = firstString(args, ["chatId"]);
        const entryId = firstString(args, ["entryId"]);
        const lorebooksStorage = createLorebooksStorage(this.db);
        const lorebook = (await lorebooksStorage.getById(lorebookId)) as unknown as Lorebook | null;
        if (!lorebook) {
          return {
            ok: false,
            mode: "read",
            command: context.command,
            error: missingRecord("lorebook", lorebookId, "lorebook.list (or lorebook.search)").message,
          };
        }
        let messages: Array<{ role: string; content: string }> = [];
        let activeCharacterIds: string[] = [];
        let activeCharacterTags: string[] = [];
        let generationTriggers = ["chat"];
        // F2: the newest reply's lorebook scan, so entries the last real generation's token budget
        // skipped are not reported here as "activated" just because the scanner alone would fire them.
        let lastBudgetSkippedEntries: Array<{
          id?: unknown;
          lorebookId?: unknown;
          estimatedTokens?: unknown;
          lorebookBudget?: unknown;
          lorebookUsedTokens?: unknown;
        }> = [];
        if (chatId) {
          const chatsStorage = createChatsStorage(this.db);
          const chat = await chatsStorage.getById(chatId);
          if (!chat)
            return {
              ok: false,
              mode: "read",
              command: context.command,
              error: missingRecord("chat", chatId, "chat.list").message,
            };
          const rawMessages = await chatsStorage.listMessages(chatId);
          messages = rawMessages.map((message) => ({
            role: message.role === "narrator" ? "system" : String(message.role),
            content: typeof message.content === "string" ? message.content : "",
          }));
          for (let i = rawMessages.length - 1; i >= 0; i--) {
            const candidate = rawMessages[i]!;
            if (candidate.role !== "assistant" && candidate.role !== "narrator") continue;
            const extra = parseJsonMaybe(candidate.extra) as {
              lorebookScan?: { budgetSkippedEntries?: typeof lastBudgetSkippedEntries };
            } | null;
            lastBudgetSkippedEntries = extra?.lorebookScan?.budgetSkippedEntries ?? [];
            break;
          }
          // chats.character_ids is a JSON text column, so the row carries a string here.
          const storedCharacterIds = parseJsonMaybe(chat.characterIds);
          activeCharacterIds = Array.isArray(storedCharacterIds) ? storedCharacterIds.map(String) : [];
          const characterRows = await createCharactersStorage(this.db).getByIds(activeCharacterIds);
          activeCharacterTags = characterRows.flatMap((row) => {
            let data: Record<string, unknown> = {};
            if (typeof row.data === "string") {
              try {
                data = JSON.parse(row.data) as Record<string, unknown>;
              } catch {
                data = {};
              }
            } else if (row.data && typeof row.data === "object") {
              data = row.data as Record<string, unknown>;
            }
            return Array.isArray(data.tags) ? data.tags.filter((tag): tag is string => typeof tag === "string") : [];
          });
          const modeTrigger =
            chat.mode === "game"
              ? "game"
              : typeof chat.mode === "string" && chat.mode.trim()
                ? chat.mode.trim()
                : "roleplay";
          generationTriggers = [...new Set([modeTrigger, "chat"])];
        }
        const [entries, folders] = await Promise.all([
          lorebooksStorage.listEntries(lorebookId),
          lorebooksStorage.listFolders(lorebookId),
        ]);
        // #9999: against a chat, agent lore reads as that chat's swipes read it, as in generation.
        const scannedEntries = chatId ? await lorebooksStorage.withActiveSwipes(entries) : entries;
        const result = runLorebookTestScan({
          lorebook,
          entries: scannedEntries as unknown as LorebookEntry[],
          folders: folders as unknown as LorebookFolder[],
          messages,
          activeCharacterIds,
          activeCharacterTags,
          generationTriggers,
        });
        const budgetSkippedForThisBook = lastBudgetSkippedEntries.filter((entry) => entry.lorebookId === lorebookId);
        if (budgetSkippedForThisBook.length > 0) {
          const stillActivated: typeof result.activated = [];
          for (const entry of result.activated) {
            const skip = budgetSkippedForThisBook.find((skipped) => skipped.id === entry.entryId);
            if (!skip) {
              stillActivated.push(entry);
              continue;
            }
            result.blocked.push({
              entryId: entry.entryId,
              name: entry.name,
              matchedKeys: entry.matchedKeys,
              reason: "budget",
              estimatedTokens: typeof skip.estimatedTokens === "number" ? skip.estimatedTokens : undefined,
              lorebookBudget: typeof skip.lorebookBudget === "number" ? skip.lorebookBudget : undefined,
              lorebookUsedTokens: typeof skip.lorebookUsedTokens === "number" ? skip.lorebookUsedTokens : undefined,
            });
          }
          result.activated = stillActivated;
        }
        // Each reason carries its fix, so Mari's every-round prompt does not have to list them.
        const blockedWithFix = result.blocked.map((entry) => ({
          ...entry,
          fix: LOREBOOK_TEST_SCAN_FIXES[entry.reason],
        }));
        if (entryId) {
          const entryName = (entries as unknown as LorebookEntry[]).find((entry) => entry.id === entryId)?.name;
          const activated = result.activated.find((entry) => entry.entryId === entryId);
          if (activated) {
            return {
              ok: true,
              mode: "read",
              command: context.command,
              output: { status: "activated", ...activated },
            };
          }
          const blocked = blockedWithFix.find((entry) => entry.entryId === entryId);
          if (blocked) {
            return {
              ok: true,
              mode: "read",
              command: context.command,
              output: { status: "blocked", ...blocked },
            };
          }
          const swipedAway = entryName !== undefined && !scannedEntries.some((entry) => entry.id === entryId);
          return {
            ok: true,
            mode: "read",
            command: context.command,
            output: {
              entryId,
              name: entryName ?? null,
              status: "no_match",
              reason: swipedAway
                ? "an agent wrote it from a reply swipe that is no longer active, so generation leaves it out"
                : "no key matched in the scanned messages",
              scannedMessages: result.scannedMessages,
            },
          };
        }
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: {
            activated: result.activated,
            blocked: blockedWithFix,
            recursive: result.recursive,
            scannedMessages: result.scannedMessages,
          },
        };
      }
      case "folder.list": {
        const lorebookId = requiredString(args, ["lorebookId", "id"], "lorebook id");
        if (!(await this.getRawById(getMeta("lorebooks"), lorebookId))) {
          throw missingRecord("lorebook", lorebookId, "lorebook.list (or lorebook.search)");
        }
        const rows = (await this.rawRows("lorebook_folders"))
          .filter((row) => row.lorebookId === lorebookId)
          .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0))
          .map((row) => parseRow("lorebook_folders", row));
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      case "folder.create": {
        const lorebookId = requiredString(args, ["lorebookId"], "lorebook id");
        const data = actionDataWithTopLevel(args, ["data", "folder"], ["name", "parentFolderId"]);
        const name = requiredString(data, ["name"], "folder name");
        const parentFolderId = firstString(data, ["parentFolderId"]);
        return this.withLorebookFolderMutationLock(async () => {
          if (!(await this.getRawById(getMeta("lorebooks"), lorebookId))) {
            throw missingRecord("lorebook", lorebookId, "lorebook.list (or lorebook.search)");
          }
          if (parentFolderId) {
            const parent = await this.getRawById(getMeta("lorebook_folders"), parentFolderId);
            if (!parent || parent.lorebookId !== lorebookId) {
              throw new Error(`Parent folder ${parentFolderId} not found in lorebook ${lorebookId}`);
            }
          }
          const existing = (await this.rawRows("lorebook_folders")).filter((row) => row.lorebookId === lorebookId);
          const timestamp = now();
          const id = firstString(args, ["folderId", "id"]) ?? newId();
          const row: Row = {
            id,
            lorebookId,
            name,
            enabled: "true",
            parentFolderId: parentFolderId ?? null,
            order: existing.reduce((maximum, folder) => Math.max(maximum, Number(folder.order ?? 0)), 0) + 10,
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          return this.executeMutation(
            {
              kind: "insert",
              table: "lorebook_folders",
              id,
              row,
              apply: appDataCreateApply(args),
              cascade: false,
              reason: firstString(args, ["reason"]) ?? null,
              cwd: context.cwd,
            },
            context.command,
            context.sessionId,
          );
        });
      }
      case "libraryfolder.list": {
        const rows = (await this.rawRows("library_folders"))
          .filter((row) => row.scope === "lorebooks")
          .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0))
          .map((row) => parseRow("library_folders", row));
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      case "libraryfolder.create": {
        const data = actionDataWithTopLevel(args, ["data", "folder"], ["name"]);
        const name = requiredString(data, ["name"], "folder name");
        return this.withLorebookFolderMutationLock(async () => {
          const existing = (await this.rawRows("library_folders")).filter((row) => row.scope === "lorebooks");
          const timestamp = now();
          const id = firstString(args, ["folderId", "id"]) ?? newId();
          const row: Row = {
            id,
            scope: "lorebooks",
            name,
            collapsed: "false",
            sortOrder: existing.reduce((maximum, folder) => Math.max(maximum, Number(folder.sortOrder ?? -1)), -1) + 1,
            itemIds: [],
            createdAt: timestamp,
            updatedAt: timestamp,
          };
          return this.executeMutation(
            {
              kind: "insert",
              table: "library_folders",
              id,
              row,
              apply: appDataCreateApply(args),
              cascade: false,
              reason: firstString(args, ["reason"]) ?? null,
              cwd: context.cwd,
            },
            context.command,
            context.sessionId,
          );
        });
      }
      case "create": {
        const data = actionDataWithTopLevel(
          args,
          ["data", "lorebook", "row"],
          [
            "name",
            "description",
            "category",
            "tags",
            "global",
            "isGlobal",
            "enabled",
            "scanDepth",
            "tokenBudget",
            "entryLimit",
            "recursiveScanning",
            "recursive",
            "maxRecursionDepth",
            "excludeFromVectorization",
            "vectorQueryDepth",
            "vectorIncludeAssistant",
            "vectorScoreThreshold",
            "vectorMaxResults",
            "scope",
            "entries",
          ],
        );
        const name = requiredString(data, ["name"], "lorebook name");
        const timestamp = now();
        const id = firstString(args, ["id", "lorebookId"]) ?? newId();
        const row: Row = {
          id,
          name,
          description: "",
          category: "uncategorized",
          isGlobal: "false",
          enabled: "true",
          hiddenFromLibrary: "false",
          scanDepth: 2,
          tokenBudget: 2048,
          entryLimit: 100,
          recursiveScanning: "false",
          maxRecursionDepth: 3,
          excludeFromVectorization: "false",
          vectorQueryDepth: 10,
          vectorIncludeAssistant: "false",
          vectorScoreThreshold: 0.3,
          vectorMaxResults: 10,
          scope: { mode: "all", chatIds: [] },
          tags: [],
          generatedBy: "agent",
          sourceAgentId: PROFESSOR_MARI_ID,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        this.assignLorebookActionFields(row, data);
        const entries = Array.isArray(data.entries) ? data.entries : [];
        const relatedInserts = await Promise.all(
          entries.map(async (entry, index) => {
            if (!isRecord(entry)) throw new Error(`lorebook entry ${index + 1} must be an object`);
            // Give embedded entries the same coverage as lorebook.addEntry: build the base row, then
            // apply every user-editable setting and validate folder placement against this lorebook.
            assertEntryMacros(entry, "lorebook.create");
            assertLiteralEntryFields(entry, "lorebook.create");
            const entryRow = buildLorebookEntryCreateRow(entry, id, newId(), timestamp, (index + 1) * 100);
            this.assignLorebookEntryActionFields(entryRow, entry);
            await this.assignEntryFolderId(entryRow, entry, id);
            return { table: "lorebook_entries", row: entryRow };
          }),
        );
        const entryNotices = relatedInserts.flatMap(({ row: entryRow }) => {
          const notice = selectiveKeysNotice(entryRow, `entry "${String(entryRow.name)}"`);
          return notice ? [notice] : [];
        });
        const createResult = await this.executeMutation(
          {
            kind: "insert",
            table: "lorebooks",
            id,
            row,
            apply: appDataCreateApply(args),
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
            relatedInserts,
          },
          context.command,
          context.sessionId,
        );
        return withNotices(createResult, "lorebooks", id, entryNotices);
      }
      case "update": {
        const id = requiredString(args, ["id", "lorebookId"], "lorebook id");
        const data = actionDataWithTopLevel(
          args,
          ["patch", "data", "lorebook"],
          [
            "name",
            "description",
            "category",
            "tags",
            "global",
            "isGlobal",
            "enabled",
            "enable",
            "disable",
            "scanDepth",
            "tokenBudget",
            "entryLimit",
            "recursiveScanning",
            "recursive",
            "maxRecursionDepth",
            "excludeFromVectorization",
            "vectorQueryDepth",
            "vectorIncludeAssistant",
            "vectorScoreThreshold",
            "vectorMaxResults",
            "scope",
          ],
        );
        const patch: Row = { updatedAt: now() };
        this.assignLorebookActionFields(patch, data);
        if (Object.keys(patch).length <= 1) {
          throw new Error(
            'lorebook.update needs a patch field such as name, description, category, tags, enabled, global, scanDepth, tokenBudget, entryLimit, recursiveScanning, excludeFromVectorization, vectorQueryDepth, vectorIncludeAssistant, vectorScoreThreshold, or vectorMaxResults (no known field arrived). Send them top-level or inside "patch" or "data"; entries change through lorebook.updateEntry.',
          );
        }
        return this.executeMutation(
          {
            kind: "patch",
            table: "lorebooks",
            id,
            patch,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      case "addentry":
      case "createentry": {
        const lorebookId = requiredString(args, ["lorebookId"], "lorebook id");
        const lorebookExists = await this.getRawById(getMeta("lorebooks"), lorebookId);
        if (!lorebookExists) throw missingRecord("lorebook", lorebookId, "lorebook.list (or lorebook.search)");
        assertEntryMacros(args as Record<string, unknown>, "lorebook.addEntry");
        assertLiteralEntryFields(args as Record<string, unknown>, "lorebook.addEntry");
        const data = actionDataWithTopLevel(
          args,
          ["data", "entry", "row"],
          [
            "name",
            "content",
            "description",
            "tag",
            "keys",
            "secondaryKeys",
            "enabled",
            "constant",
            "order",
            "position",
            "outletName",
            "depth",
            "role",
            "group",
            "selective",
            "selectiveLogic",
            "matchWholeWords",
            "caseSensitive",
            "useRegex",
            "probability",
            "scanDepth",
            "sticky",
            "cooldown",
            "delay",
            "ephemeral",
            "groupWeight",
            "preventRecursion",
            "excludeRecursion",
            "delayUntilRecursion",
            "excludeFromVectorization",
            "decisionStatement",
            "decisionMode",
            "decisionPictures",
            "decisionMediaWithin",
            "locked",
            "characterFilterMode",
            "characterFilterIds",
            "characterTagFilterMode",
            "characterTagFilters",
            "generationTriggerFilterMode",
            "generationTriggerFilters",
            "additionalMatchingSources",
            "folderId",
          ],
        );
        const timestamp = now();
        const id = firstString(args, ["entryId", "id"]) ?? newId();
        const row = buildLorebookEntryCreateRow(data, lorebookId, id, timestamp);
        this.assignLorebookEntryActionFields(row, data);
        await this.assignEntryFolderId(row, data, lorebookId);
        const addResult = await this.executeMutation(
          {
            kind: "insert",
            table: "lorebook_entries",
            id,
            row,
            apply: appDataCreateApply(args),
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
        const addNotice = selectiveKeysNotice(row, "lorebook.addEntry");
        return withNotices(addResult, "lorebook_entries", id, addNotice ? [addNotice] : []);
      }
      case "updateentry": {
        const entryId = requiredString(args, ["entryId", "id"], "lorebook entry id");
        const entryExists = await this.getRawById(getMeta("lorebook_entries"), entryId);
        if (!entryExists) throw missingRecord("lorebook entry", entryId, "lorebook.entries <lorebook-id>");
        assertEntryMacros(args as Record<string, unknown>, "lorebook.updateEntry");
        assertLiteralEntryFields(args as Record<string, unknown>, "lorebook.updateEntry");
        const data = actionDataWithTopLevel(
          args,
          ["patch", "data", "entry"],
          [
            "name",
            "content",
            "description",
            "tag",
            "keys",
            "secondaryKeys",
            "enabled",
            "enable",
            "disable",
            "constant",
            "order",
            "position",
            "outletName",
            "depth",
            "role",
            "group",
            "selective",
            "selectiveLogic",
            "matchWholeWords",
            "caseSensitive",
            "useRegex",
            "probability",
            "scanDepth",
            "sticky",
            "cooldown",
            "delay",
            "ephemeral",
            "groupWeight",
            "preventRecursion",
            "excludeRecursion",
            "delayUntilRecursion",
            "excludeFromVectorization",
            "decisionStatement",
            "decisionMode",
            "decisionPictures",
            "decisionMediaWithin",
            "locked",
            "characterFilterMode",
            "characterFilterIds",
            "characterTagFilterMode",
            "characterTagFilters",
            "generationTriggerFilterMode",
            "generationTriggerFilters",
            "additionalMatchingSources",
            "folderId",
          ],
        );
        const patch: Row = { updatedAt: now() };
        this.assignLorebookEntryActionFields(patch, data);
        await this.assignEntryFolderId(patch, data, String(entryExists.lorebookId));
        if (Object.keys(patch).length <= 1) {
          throw new Error(
            "lorebook.updateEntry needs entryId plus a patch field such as name, content, keys, description, enabled, constant, or order",
          );
        }
        const updateResult = await this.executeMutation(
          {
            kind: "patch",
            table: "lorebook_entries",
            id: entryId,
            patch,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
        // Only when this patch touched the matching keys: an unrelated content edit stays quiet.
        const touchedKeys = ["keys", "secondaryKeys", "selective", "selectiveLogic"].some((key) => key in patch);
        const updateNotice = touchedKeys
          ? selectiveKeysNotice({ ...entryExists, ...patch }, "lorebook.updateEntry")
          : null;
        return withNotices(updateResult, "lorebook_entries", entryId, updateNotice ? [updateNotice] : []);
      }
      case "linkcharacter":
      case "unlinkcharacter": {
        // The same rows as `mari lorebooks link-character`, as a structured call: a weak model kept
        // writing the link into character.update, or lost it to the CLI's flag and quoting.
        const link = sub === "linkcharacter";
        const verb = link ? "lorebook.linkCharacter" : "lorebook.unlinkCharacter";
        // Before the early returns: the skill gate's probe reads the verb's default, not the row it finds.
        const apply = link ? appDataCreateApply(args) : firstBoolean(args, ["apply"]) === true;
        const lorebookId = requiredString(args, ["lorebookId"], "lorebook id");
        const characterId = requiredString(args, ["characterId"], "character id");
        if (!(await this.getRawById(getMeta("lorebooks"), lorebookId)))
          throw missingRecord("lorebook", lorebookId, "lorebook.search");
        if (!(await this.getRawById(getMeta("characters"), characterId)))
          throw missingRecord("character", characterId, "character.search");
        const existingLink = (await this.rawRows("lorebook_character_links")).find(
          (row) => row.lorebookId === lorebookId && row.characterId === characterId,
        );
        if (link ? existingLink : !existingLink) {
          return {
            ok: true,
            mode: "read",
            command: context.command,
            output: `${verb}: lorebook ${lorebookId} is ${link ? "already" : "not"} linked to character ${characterId}; nothing changed.`,
          };
        }
        const common = { table: "lorebook_character_links", cascade: false, cwd: context.cwd };
        const reason = firstString(args, ["reason"]) ?? null;
        // Linking adds a row like a create, so it writes by default; unlinking previews like a delete.
        if (link) {
          const linkRow: Row = { id: newId(), lorebookId, characterId, createdAt: now() };
          return this.executeMutation(
            {
              ...common,
              kind: "insert",
              id: String(linkRow.id),
              row: linkRow,
              apply,
              reason,
            },
            context.command,
            context.sessionId,
          );
        }
        return this.executeMutation(
          {
            ...common,
            kind: "delete",
            id: String(existingLink!.id),
            apply,
            reason,
          },
          context.command,
          context.sessionId,
        );
      }
      case "deleteentry": {
        // A safe, scoped single-entry delete so Mari never reaches for a raw `mari db delete --where`
        // (which can match — and remove — far more rows than intended).
        const entryId = requiredString(args, ["entryId", "id"], "lorebook entry id");
        const entryExists = await this.getRawById(getMeta("lorebook_entries"), entryId);
        if (!entryExists) throw missingRecord("lorebook entry", entryId, "lorebook.entries <lorebook-id>");
        return this.executeMutation(
          {
            kind: "delete",
            table: "lorebook_entries",
            id: entryId,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: unknownActionMessage("lorebook", sub, LOREBOOK_ACTIONS),
        };
    }
  }

  private async executeHomeWidgetAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const rows = await this.rawRows("app_settings");
    const settingsRow = rows.find((row) => row.key === HOME_CUSTOM_WIDGETS_SETTINGS_KEY) ?? null;
    let catalog = homeCustomWidgetCatalogSchema.parse({ widgets: [] });
    if (typeof settingsRow?.value === "string") {
      try {
        catalog = homeCustomWidgetCatalogSchema.parse(JSON.parse(settingsRow.value));
      } catch {
        throw new Error("The stored Home custom widget catalog is invalid and must be repaired before editing it.");
      }
    }

    const saveCatalog = (widgets: typeof catalog.widgets) => {
      const nextCatalog = homeCustomWidgetCatalogSchema.parse({ revision: catalog.revision + 1, widgets });
      const request: ParsedMutationRequest = {
        kind: settingsRow ? "replace" : "insert",
        table: "app_settings",
        ...(settingsRow ? { id: HOME_CUSTOM_WIDGETS_SETTINGS_KEY } : {}),
        row: { key: HOME_CUSTOM_WIDGETS_SETTINGS_KEY, value: JSON.stringify(nextCatalog), updatedAt: now() },
        apply: firstBoolean(args, ["apply"]) === true,
        cascade: false,
        reason: firstString(args, ["reason"]) ?? null,
        cwd: context.cwd,
      };
      return this.executeMutation(request, context.command, context.sessionId);
    };

    switch (sub) {
      case "list":
        return { ok: true, mode: "read", command: context.command, output: catalog.widgets };
      case "get": {
        const id = requiredString(args, ["id", "widgetId"], "Home widget id");
        const widget = catalog.widgets.find((candidate) => candidate.id === id) ?? null;
        return { ok: Boolean(widget), mode: "read", command: context.command, output: widget };
      }
      case "create": {
        if (catalog.widgets.length >= HOME_CUSTOM_WIDGET_LIMIT)
          throw new Error(`Home supports at most ${HOME_CUSTOM_WIDGET_LIMIT} custom widgets.`);
        const data = actionDataWithTopLevel(args, ["data", "widget"], ["title", "description", "accent", "icon"]);
        const draft = homeCustomWidgetDraftSchema.parse(data);
        const slug =
          draft.title
            .toLowerCase()
            .normalize("NFKD")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 48) || "widget";
        const suffix = newId()
          .replace(/[^a-z0-9]/gi, "")
          .toLowerCase()
          .slice(0, 8);
        const timestamp = now();
        return saveCatalog([
          ...catalog.widgets,
          homeCustomWidgetSchema.parse({
            ...draft,
            id: `${slug}-${suffix}`,
            createdAt: timestamp,
            updatedAt: timestamp,
          }),
        ]);
      }
      case "update": {
        const id = requiredString(args, ["id", "widgetId"], "Home widget id");
        const index = catalog.widgets.findIndex((candidate) => candidate.id === id);
        if (index < 0) throw missingRecord("home widget", id, "home_widget.list");
        const patch = partialInput(homeCustomWidgetDraftSchema).parse(
          actionDataWithTopLevel(args, ["patch", "data", "widget"], ["title", "description", "accent", "icon"]),
        );
        if (Object.keys(patch).length === 0)
          throw new Error(
            'home_widget.update needs a non-empty patch. Send at least one of title, description, accent, icon, top-level or inside "patch" or "data".',
          );
        const widgets = [...catalog.widgets];
        widgets[index] = homeCustomWidgetSchema.parse({ ...widgets[index], ...patch, updatedAt: now() });
        return saveCatalog(widgets);
      }
      case "delete": {
        const id = requiredString(args, ["id", "widgetId"], "Home widget id");
        if (!catalog.widgets.some((candidate) => candidate.id === id))
          throw missingRecord("home widget", id, "home_widget.list");
        return saveCatalog(catalog.widgets.filter((candidate) => candidate.id !== id));
      }
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: unknownActionMessage("home widget", sub, HOME_WIDGET_ACTIONS),
        };
    }
  }

  private async executeThemeAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    switch (sub) {
      case "list": {
        const activeOnly = firstBoolean(args, ["active"]) === true;
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 50, 1000);
        const rows = (await this.rawRows(THEME_TABLE))
          .filter((row) => !activeOnly || row.isActive === THEME_ACTIVE_TRUE)
          .sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: rows.slice(0, limit).map(summarizeThemeRow),
        };
      }
      case "active": {
        const row =
          (await this.rawRows(THEME_TABLE)).find((candidate) => candidate.isActive === THEME_ACTIVE_TRUE) ?? null;
        return { ok: true, mode: "read", command: context.command, output: row ? parseThemeRow(row) : null };
      }
      case "get": {
        const id = requiredString(args, ["id", "themeId"], "theme id");
        const row = await this.getRawById(getMeta(THEME_TABLE), id);
        return { ok: Boolean(row), mode: "read", command: context.command, output: row ? parseThemeRow(row) : null };
      }
      case "create": {
        const data = actionDataWithTopLevel(
          args,
          ["data", "theme", "row"],
          ["name", "css", "activate", "active", "installedAt"],
        );
        const id = firstString(args, ["id", "themeId"]) ?? newId();
        const activate = firstBoolean(data, ["activate", "active"]) === true;
        const request: ParsedMutationRequest = {
          kind: "theme-create",
          table: THEME_TABLE,
          id,
          name: requiredString(data, ["name"], "theme name"),
          css: requiredString(data, ["css"], "theme css"),
          installedAt: firstString(data, ["installedAt", "installed_at"]) ?? now(),
          activate,
          apply: appDataCreateApply(args),
          cascade: false,
          reason: firstString(args, ["reason"]) ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "update": {
        const data = actionDataWithTopLevel(args, ["patch", "data", "theme"], ["name", "css"]);
        const request: ParsedMutationRequest = {
          kind: "theme-update",
          table: THEME_TABLE,
          id: requiredString(args, ["id", "themeId"], "theme id"),
          name: firstString(data, ["name"]),
          css: firstString(data, ["css"]),
          apply: firstBoolean(args, ["apply"]) === true,
          cascade: false,
          reason: firstString(args, ["reason"]) ?? null,
          cwd: context.cwd,
        };
        if (request.name === undefined && request.css === undefined)
          throw new Error(
            'theme.update needs a patch with name or css (neither arrived). Send them top-level or inside "patch" or "data"; "css" replaces the whole stylesheet.',
          );
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "setactive": {
        const rawId = firstString(args, ["id", "themeId"]);
        const id = rawId && !["default", "none", "null", "off"].includes(rawId.toLowerCase()) ? rawId : undefined;
        const request: ParsedMutationRequest = {
          kind: "theme-set-active",
          table: THEME_TABLE,
          id,
          apply: firstBoolean(args, ["apply"]) === true,
          cascade: false,
          reason: firstString(args, ["reason"]) ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: unknownActionMessage("theme", sub, THEME_ACTIONS),
        };
    }
  }

  private async executePersonalExtensionAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const table = "installed_extensions";
    const capabilitiesFromRow = (row: Row) => {
      try {
        return normalizePersonalExtensionCapabilities(
          typeof row.capabilities === "string" ? JSON.parse(row.capabilities) : row.capabilities,
        );
      } catch {
        return [];
      }
    };
    const summarize = (row: Row) => ({
      id: row.id,
      name: row.name,
      version: row.version ?? null,
      description: row.description ?? "",
      runtime: row.runtime === "server" ? "server" : "client",
      capabilities: capabilitiesFromRow(row),
      enabled: row.enabled === "true",
      contentHash: row.contentHash ?? null,
      approvedHash: row.approvedHash ?? null,
      source: row.source ?? "legacy",
      updatedAt: row.updatedAt,
    });
    const executableFromRow = (row: Row) => {
      const runtime = row.runtime === "server" ? "server" : "client";
      return {
        runtime,
        capabilities: runtime === "client" ? capabilitiesFromRow(row) : [],
        css: runtime === "client" && typeof row.css === "string" ? row.css : null,
        js: runtime === "client" && typeof row.js === "string" ? row.js : null,
        serverJs: runtime === "server" && typeof row.serverJs === "string" ? row.serverJs : null,
      } as const;
    };
    // The Settings/runtime path drops this capability for Mari's drafts while the startup trust check hashes the
    // raw row, so a stored declaration would leave a draft whose approval is revoked on every restart.
    const refuseFullPageAccess = (capabilities: readonly string[]) => {
      if (capabilities.includes(PERSONAL_EXTENSION_FULL_PAGE_CAPABILITY))
        throw new Error(
          `Personal Extensions cannot request "${PERSONAL_EXTENSION_FULL_PAGE_CAPABILITY}"; only External Extensions can. Nothing was changed. Send "capabilities" without it and retry.`,
        );
    };

    switch (sub) {
      case "list": {
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 50, 1000);
        const rows = (await this.rawRows(table)).sort((left, right) =>
          String(right.updatedAt ?? "").localeCompare(String(left.updatedAt ?? "")),
        );
        return { ok: true, mode: "read", command: context.command, output: rows.slice(0, limit).map(summarize) };
      }
      case "get": {
        const id = requiredString(args, ["id", "extensionId"], "Personal Extension id");
        const row = await this.getRawById(getMeta(table), id);
        return { ok: Boolean(row), mode: "read", command: context.command, output: row ? parseRow(table, row) : null };
      }
      case "search": {
        const query = requiredString(args, ["query", "search"], "Personal Extension search query").toLowerCase();
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 50, 1000);
        const rows = (await this.rawRows(table))
          .filter((row) => matchesSearchQuery(row, query))
          .slice(0, limit)
          .map(summarize);
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      case "create": {
        const data = actionDataWithTopLevel(
          args,
          ["data", "extension", "row"],
          ["name", "version", "description", "runtime", "capabilities", "css", "js", "serverJs"],
        );
        const parsed = createPersonalExtensionSchema.parse(data);
        const runtime = parsed.runtime === "server" ? "server" : "client";
        const executable = {
          runtime,
          capabilities: runtime === "client" ? normalizePersonalExtensionCapabilities(parsed.capabilities) : [],
          css: runtime === "client" ? (parsed.css ?? null) : null,
          js: runtime === "client" ? (parsed.js ?? null) : null,
          serverJs: runtime === "server" ? (parsed.serverJs ?? null) : null,
        } as const;
        refuseFullPageAccess(executable.capabilities);
        const timestamp = now();
        const id = firstString(args, ["id", "extensionId"]) ?? newId();
        const row: Row = {
          id,
          name: parsed.name,
          version: parsed.version == null ? null : String(parsed.version),
          description: parsed.description ?? "",
          ...executable,
          capabilities: JSON.stringify(executable.capabilities),
          enabled: "false",
          contentHash: computePersonalExtensionHash(executable),
          approvedHash: null,
          source: "professor_mari",
          revisions: [],
          installedAt: timestamp,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        return this.executeMutation(
          {
            kind: "insert",
            table,
            id,
            row,
            apply: appDataCreateApply(args),
            personalExtensionDraftMutation: true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? "Professor Mari created a Personal Extension draft",
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      case "update": {
        const id = requiredString(args, ["id", "extensionId"], "Personal Extension id");
        const existingRaw = await this.getRawById(getMeta(table), id);
        if (!existingRaw)
          throw missingRecord("personal extension", id, "personal_extension.list (or personal_extension.search)");
        const existing = parseRow(table, existingRaw);
        // An update rewrites `source` and keeps an unchanged hash's approval, so editing an external row
        // would move it past the External gates while it keeps running.
        if (existing.source !== "professor_mari")
          throw new Error(
            `personal_extension.update edits only extensions Professor Mari drafted; "${id}" is an External Extension. Nothing was changed. Point the user to Settings → Addons → External Extensions to change it there.`,
          );
        const data = actionDataWithTopLevel(
          args,
          ["patch", "data", "extension"],
          ["name", "version", "description", "runtime", "capabilities", "css", "js", "serverJs"],
        );
        if (Object.keys(data).length === 0)
          throw new Error(
            'personal_extension.update needs a code or metadata patch (no known field arrived). Send name, version, description, runtime, capabilities, css, js or serverJs top-level or inside "patch" or "data".',
          );
        const runtime =
          data.runtime === "server" || (data.runtime === undefined && existing.runtime === "server")
            ? "server"
            : "client";
        const textOrFallback = (key: string, fallback: unknown) =>
          data[key] === null ? null : typeof data[key] === "string" ? data[key] : fallback;
        const parsed = createPersonalExtensionSchema.parse({
          name: textOrFallback("name", existing.name),
          version: textOrFallback("version", existing.version),
          description: textOrFallback("description", existing.description),
          runtime,
          capabilities:
            runtime === "client"
              ? data.capabilities === undefined
                ? capabilitiesFromRow(existing)
                : normalizePersonalExtensionCapabilities(data.capabilities)
              : [],
          css: runtime === "client" ? textOrFallback("css", existing.css) : null,
          js: runtime === "client" ? textOrFallback("js", existing.js) : null,
          serverJs: runtime === "server" ? textOrFallback("serverJs", existing.serverJs) : null,
        });
        const executable = {
          runtime,
          capabilities: runtime === "client" ? normalizePersonalExtensionCapabilities(parsed.capabilities) : [],
          css: runtime === "client" ? (parsed.css ?? null) : null,
          js: runtime === "client" ? (parsed.js ?? null) : null,
          serverJs: runtime === "server" ? (parsed.serverJs ?? null) : null,
        } as const;
        refuseFullPageAccess(executable.capabilities);
        const previousExecutable = executableFromRow(existing);
        const previousHash =
          typeof existing.contentHash === "string" && existing.contentHash
            ? existing.contentHash
            : computePersonalExtensionHash(previousExecutable);
        const contentHash = computePersonalExtensionHash(executable);
        const executableChanged = contentHash !== previousHash;
        const existingRevisions = Array.isArray(existing.revisions) ? existing.revisions : [];
        const revisions = executableChanged
          ? [
              {
                contentHash: previousHash,
                version: typeof existing.version === "string" ? existing.version : null,
                ...previousExecutable,
                savedAt: now(),
              },
              ...existingRevisions.filter((revision) => !isRecord(revision) || revision.contentHash !== previousHash),
            ].slice(0, 10)
          : existingRevisions;
        const row: Row = {
          ...existing,
          id,
          name: parsed.name,
          version: parsed.version == null ? null : String(parsed.version),
          description: parsed.description ?? "",
          ...executable,
          capabilities: JSON.stringify(executable.capabilities),
          enabled: executableChanged ? "false" : existing.enabled,
          contentHash,
          approvedHash: executableChanged ? null : existing.approvedHash,
          source: "professor_mari",
          revisions,
          installedAt: existing.installedAt,
          createdAt: existing.createdAt,
          updatedAt: now(),
        };
        return this.executeMutation(
          {
            kind: "replace",
            table,
            id,
            row,
            apply: firstBoolean(args, ["apply"]) === true,
            personalExtensionDraftMutation: true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? "Professor Mari updated a Personal Extension draft",
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: unknownActionMessage("personal extension", sub, PERSONAL_EXTENSION_ACTIONS),
        };
    }
  }

  /** #10220: each agent's model from the Agents list's resolver (`GET /agents/model-summary`), read in `chatId` when given. */
  private async agentModelsByKey(chatId: string | undefined): Promise<Map<string, AgentModelSummary>> {
    const chat = chatId ? await createChatsStorage(this.db).getById(chatId) : null;
    if (chatId && !chat) throw missingRecord("chat", chatId, "chat.list");
    const summaries = await summarizeAgentModels({
      connections: createConnectionsStorage(this.db),
      configuredAgents: await createAgentsStorage(this.db).list(),
      chatMetadata: chat ? parseJsonRecord(chat.metadata) : undefined,
      chatConnectionId: chat?.connectionId && chat.connectionId !== "random" ? chat.connectionId : null,
    });
    return new Map(summaries.map((summary) => [summary.agentId, summary]));
  }

  private async executeAgentAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    switch (sub) {
      case "list": {
        const search = firstString(args, ["search", "query"])?.toLowerCase();
        const configByType = new Map<string, Row>();
        for (const row of await this.rawRows("agent_configs")) {
          const type = String(row.type ?? "");
          const existing = configByType.get(type);
          if (!existing || String(row.updatedAt ?? "") > String(existing.updatedAt ?? "")) configByType.set(type, row);
        }
        const types = new Set([...BUILT_IN_AGENT_MANIFESTS.map((agent) => agent.id), ...configByType.keys()]);
        const summaries = [...types]
          .map((type) =>
            summarizeMergedAgentRow(
              BUILT_IN_AGENT_MANIFESTS.find((agent) => agent.id === type),
              configByType.get(type),
            ),
          )
          .filter((summary) => !search || JSON.stringify(summary).toLowerCase().includes(search))
          .sort((a, b) => String(a.name ?? "").localeCompare(String(b.name ?? "")));
        const models = await this.agentModelsByKey(firstString(args, ["chatId", "chat_id"]));
        const rows = summaries.map((summary) => {
          const model = models.get(agentModelKey(summary.type, summary.id));
          return model ? { ...summary, model: agentModelLine(model) } : summary;
        });
        // #10220: paged like the other lists (#9323), so a page of long rows stops short with a nextOffset.
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: pageListRows(rows, firstNumber(args, ["offset"]), firstNumber(args, ["limit"])),
        };
      }
      case "get": {
        const id = firstString(args, ["id", "agentId", "agentConfigId"]);
        const type = firstString(args, ["type", "agentType"]);
        if (!id && !type) {
          return { ok: false, mode: "read", command: context.command, error: "Provide an agent id or type." };
        }
        const agentsStorage = createAgentsStorage(this.db);
        const row = (id ? await agentsStorage.getById(id) : null) ?? (await agentsStorage.getByType(type ?? id!));
        // #10220: a built-in agent never configured has no saved row; it reads as agent.list shows it (id null).
        const manifest = row ? undefined : BUILT_IN_AGENT_MANIFESTS.find((agent) => agent.id === (type ?? id));
        if (!row && !manifest) return { ok: false, mode: "read", command: context.command, output: null };
        const models = await this.agentModelsByKey(firstString(args, ["chatId", "chat_id"]));
        const model = models.get(row ? agentModelKey(row.type, row.id) : manifest!.id);
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: {
            ...(row ? parseRow("agent_configs", row as unknown as Row) : summarizeMergedAgentRow(manifest, undefined)),
            ...(model ? { effectiveModel: compactAgentModel(model) } : {}),
          },
        };
      }
      case "runs": {
        const type = requiredString(args, ["type", "agentType"], "agent type");
        const chatId = firstString(args, ["chatId"]);
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 10, 10);
        const runs = await createAgentsStorage(this.db).listRunsByTypeForChat(type, chatId, limit);
        const summaries = runs.map((run) => ({
          success: run.success,
          error: run.error,
          durationMs: run.durationMs,
          createdAt: run.createdAt,
        }));
        return { ok: true, mode: "read", command: context.command, output: summaries };
      }
      case "search": {
        const query = requiredString(args, ["query", "search"], "agent search query").toLowerCase();
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 50, 1000);
        // Overlay a built-in's manifest description first, so the search matches what it shows.
        const rows = (await this.rawRows("agent_configs"))
          .map((row) => {
            const manifest = BUILT_IN_AGENT_MANIFESTS.find((agent) => agent.id === row.type);
            return manifest ? { ...row, description: manifest.description } : row;
          })
          .filter((row) => matchesSearchQuery(row, query))
          .slice(0, limit)
          .map(summarizeAgentConfigRow);
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      case "catalog.get": {
        const query = firstString(args, ["id", "packageId", "name", "query", "agentId", "type"]) ?? "";
        const detail = await buildOfficialCatalogPackageDetail(query);
        return {
          ok: detail.ok,
          mode: "read",
          command: context.command,
          ...(detail.output !== undefined ? { output: detail.output } : {}),
          ...(detail.error ? { error: detail.error } : {}),
        };
      }
      case "documentation.get": {
        const query = requiredString(args, ["id", "packageId", "name", "query"], "catalog package id or name");
        const lookup = await lookupOfficialAgentCatalogPackage(query, { timeoutMs: 2_000 });
        if (!lookup.found)
          return {
            ok: false,
            mode: "read",
            command: context.command,
            error: "No unique official catalog package matches; use its exact id.",
          };
        const guide = firstString(args, ["guide", "guideId"]) ?? "overview";
        const doc = await resolveWithinBudget(
          capabilityPackageManager.documentation(lookup.entry.id, guide, lookup.package ?? undefined),
          2_000,
          null,
        );
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: summarizePackageGuide(
            doc,
            firstString(args, ["heading"]) ?? undefined,
            firstNumber(args, ["maxChars"]) ?? 8_000,
          ),
        };
      }
      case "create": {
        const data = normalizeAgentActionData(
          actionDataWithTopLevel(
            args,
            ["data", "agent", "row"],
            [
              "type",
              "agentType",
              "name",
              "description",
              "phase",
              "enabled",
              "connectionId",
              "imagePath",
              "promptTemplate",
              "prompt",
              "settings",
              "resultType",
            ],
          ),
        );
        requiredString(data, ["name"], "agent name");
        requiredString(data, ["type"], "agent type");
        const request: ParsedMutationRequest = {
          kind: "insert",
          table: "agent_configs",
          row: data,
          apply: appDataCreateApply(args),
          cascade: false,
          reason: firstString(args, ["reason"]) ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "update": {
        const id = requiredString(args, ["id", "agentId", "agentConfigId"], "agent id");
        const existing = await this.requireRawById(getMeta("agent_configs"), id);
        const requested = actionDataWithTopLevel(
          args,
          ["patch", "data", "agent"],
          [
            "type",
            "agentType",
            "name",
            "description",
            "phase",
            "enabled",
            "connectionId",
            "imagePath",
            "promptTemplate",
            "prompt",
            "prompt_template",
            "settings",
            "resultType",
          ],
        );
        const data = normalizeAgentActionData(requested, parseRow("agent_configs", existing));
        delete data.id;
        // A built-in's description and author come from its package (#10500): propose neither.
        // The type the row ends up with decides: a built-in turned into a custom type keeps what Mari wrote.
        const builtInManifest = BUILT_IN_AGENT_MANIFESTS.find((agent) => agent.id === data.type);
        if (builtInManifest) {
          const requestedKeys = Object.keys(requested);
          const onlyDescription = requestedKeys.length > 0 && requestedKeys.every((key) => key === "description");
          delete data.description;
          // normalizeAgentActionData hands settings back serialized.
          data.settings = JSON.stringify({
            ...parseJsonRecord(data.settings),
            author: builtInManifest.author ?? DEFAULT_AGENT_AUTHOR,
          });
          if (onlyDescription) {
            return {
              ok: false,
              mode: "read",
              command: context.command,
              error:
                "A built-in agent's description comes from its package and cannot be changed. Copy the agent to write your own.",
            };
          }
        }
        const request: ParsedMutationRequest = {
          kind: "patch",
          table: "agent_configs",
          id,
          patch: data,
          apply: firstBoolean(args, ["apply"]) === true,
          cascade: false,
          reason: firstString(args, ["reason"]) ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: unknownActionMessage("agent", sub, AGENT_ACTIONS),
        };
    }
  }

  private async executePresetAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    switch (sub) {
      case "list": {
        const search = firstString(args, ["search", "query"])?.toLowerCase();
        const rows = (await this.rawRows("prompt_presets")).sort((a, b) =>
          String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")),
        );
        const summaries = rows
          .map(summarizePromptPresetRow)
          .filter((summary) => !search || JSON.stringify(summary).toLowerCase().includes(search));
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: pageListRows(summaries, firstNumber(args, ["offset"]), firstNumber(args, ["limit"])),
        };
      }
      case "get": {
        const id = requiredString(args, ["id", "presetId", "promptPresetId"], "prompt preset id");
        const row = await this.getRawById(getMeta("prompt_presets"), id);
        return {
          ok: Boolean(row),
          mode: "read",
          command: context.command,
          output: row ? parsePromptPresetRow(row) : null,
        };
      }
      case "search": {
        const query = requiredString(args, ["query", "search"], "prompt preset search query").toLowerCase();
        const limit = normalizeLimit(firstNumber(args, ["limit"]), 50, 1000);
        const rows = (await this.rawRows("prompt_presets"))
          .filter((row) => matchesSearchQuery(row, query))
          .slice(0, limit)
          .map(summarizePromptPresetRow);
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      case "create": {
        const payload = actionDataWithTopLevel(
          args,
          ["data", "preset", "promptPreset", "row"],
          [
            "name",
            "description",
            "imagePath",
            "conversationPrompt",
            "gamePrompt",
            "gameStorySettings",
            "sectionOrder",
            "groupOrder",
            "variableGroups",
            "variableValues",
            "parameters",
            "wrapFormat",
            "scopedRegexMode",
            "scoped_regex_mode",
            "defaultChoices",
            "isDefault",
            "author",
            "tags",
            "groups",
            "sections",
            "promptSections",
            "choiceBlocks",
            "variables",
            "choices",
          ],
        );
        const presetId = firstString(payload, ["id", "presetId", "promptPresetId"]) ?? newId();
        payload.id = presetId;
        refuseQuotedSectionIds("preset.create", payload);
        const relatedInserts = normalizePromptPresetChildInserts(payload, presetId);
        const data = normalizePromptPresetActionData(stripPromptPresetChildPayload(payload));
        requiredString(data, ["name"], "prompt preset name");
        const request: ParsedMutationRequest = {
          kind: "insert",
          table: "prompt_presets",
          row: data,
          apply: appDataCreateApply(args),
          cascade: false,
          reason: firstString(args, ["reason"]) ?? null,
          cwd: context.cwd,
          relatedInserts,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "update": {
        const id = requiredString(args, ["id", "presetId", "promptPresetId"], "prompt preset id");
        const existing = await this.requireRawById(getMeta("prompt_presets"), id);
        const payload = actionDataWithTopLevel(
          args,
          ["patch", "data", "preset", "promptPreset"],
          [
            "name",
            "description",
            "imagePath",
            "conversationPrompt",
            "gamePrompt",
            "gameStorySettings",
            "sectionOrder",
            "groupOrder",
            "variableGroups",
            "variableValues",
            "parameters",
            "wrapFormat",
            "scopedRegexMode",
            "scoped_regex_mode",
            "conversation_prompt",
            "game_prompt",
            "defaultChoices",
            "isDefault",
            "author",
            "tags",
            "groups",
            "sections",
            "promptSections",
            "choiceBlocks",
            "variables",
            "choices",
          ],
        );
        // Sections sent here were rebuilt into a new sectionOrder holding only them, so a one-section
        // update dropped every other section from the prompt. Sections have their own actions.
        const sentSections = ["sections", "promptSections"].find((key) => payload[key] !== undefined);
        if (sentSections) {
          throw new Error(
            `preset.update does not take "${sentSections}" (${describeReceived(payload[sentSections])}): it would replace the whole section order. Nothing was changed. Edit a section with {"action":"preset.updateSection","sectionId":"<id from preset.sections>","data":{"content":"…"},"apply":true}; add one with {"action":"preset.addSection","presetId":"${id}","data":{"name":"…","content":"…"}}. To reorder, send preset.update with the complete "sectionOrder".`,
          );
        }
        refuseQuotedSectionIds("preset.update", payload);
        const relatedInserts = normalizePromptPresetChildInserts(payload, id);
        const data = normalizePromptPresetActionData(stripPromptPresetChildPayload(payload), existing);
        delete data.id;
        const request: ParsedMutationRequest = {
          kind: "patch",
          table: "prompt_presets",
          id,
          patch: data,
          apply: firstBoolean(args, ["apply"]) === true,
          cascade: false,
          reason: firstString(args, ["reason"]) ?? null,
          cwd: context.cwd,
          relatedInserts,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "sections": {
        const presetId = requiredString(args, ["presetId", "id"], "prompt preset id");
        const preset = await this.getRawById(getMeta("prompt_presets"), presetId);
        if (!preset) throw missingRecord("prompt preset", presetId, "preset.list (or preset.search)");
        const sectionId = firstString(args, ["sectionId"]);
        const orderIndex = new Map(
          parseJsonArray(preset.sectionOrder).map((id, index) => [String(id), index] as const),
        );
        const sections = (await this.rawRows("prompt_sections"))
          .filter((section) => section.presetId === presetId)
          .filter((section) => !sectionId || section.id === sectionId)
          .sort(
            (a, b) =>
              (orderIndex.get(String(a.id)) ?? Number.MAX_SAFE_INTEGER) -
              (orderIndex.get(String(b.id)) ?? Number.MAX_SAFE_INTEGER),
          )
          .map(summarizePromptSectionRow);
        return { ok: true, mode: "read", command: context.command, output: sections };
      }
      case "getsection": {
        const sectionId = requiredString(args, ["sectionId", "id"], "prompt section id");
        const row = await this.getRawById(getMeta("prompt_sections"), sectionId);
        return {
          ok: Boolean(row),
          mode: "read",
          command: context.command,
          output: row ? parseRow("prompt_sections", row) : null,
        };
      }
      case "groups": {
        const presetId = requiredString(args, ["presetId", "id"], "prompt preset id");
        const preset = await this.getRawById(getMeta("prompt_presets"), presetId);
        if (!preset) throw missingRecord("prompt preset", presetId, "preset.list (or preset.search)");
        const orderIndex = new Map(parseJsonArray(preset.groupOrder).map((id, index) => [String(id), index] as const));
        const groups = (await this.rawRows("prompt_groups"))
          .filter((group) => group.presetId === presetId)
          .sort(
            (a, b) =>
              (orderIndex.get(String(a.id)) ?? Number.MAX_SAFE_INTEGER) -
              (orderIndex.get(String(b.id)) ?? Number.MAX_SAFE_INTEGER),
          )
          .map(summarizePromptGroupRow);
        return { ok: true, mode: "read", command: context.command, output: groups };
      }
      case "getgroup": {
        const groupId = requiredString(args, ["groupId", "id"], "prompt group id");
        const row = await this.getRawById(getMeta("prompt_groups"), groupId);
        return {
          ok: Boolean(row),
          mode: "read",
          command: context.command,
          output: row ? parseRow("prompt_groups", row) : null,
        };
      }
      case "choiceblocks": {
        const presetId = requiredString(args, ["presetId", "id"], "prompt preset id");
        const preset = await this.getRawById(getMeta("prompt_presets"), presetId);
        if (!preset) throw missingRecord("prompt preset", presetId, "preset.list (or preset.search)");
        const blocks = (await this.rawRows("choice_blocks"))
          .filter((block) => block.presetId === presetId)
          .sort((a, b) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0))
          .map(summarizeChoiceBlockRow);
        return { ok: true, mode: "read", command: context.command, output: blocks };
      }
      case "getchoiceblock": {
        const choiceBlockId = requiredString(args, ["choiceBlockId", "id"], "choice block id");
        const row = await this.getRawById(getMeta("choice_blocks"), choiceBlockId);
        return {
          ok: Boolean(row),
          mode: "read",
          command: context.command,
          output: row ? parseRow("choice_blocks", row) : null,
        };
      }
      case "updatesection": {
        const sectionId = requiredString(args, ["sectionId", "id"], "prompt section id");
        const existing = await this.getRawById(getMeta("prompt_sections"), sectionId);
        if (!existing) throw missingRecord("prompt section", sectionId, "preset.sections <preset-id>");
        const data = actionDataWithTopLevel(
          args,
          ["patch", "data", "section"],
          [
            "name",
            "content",
            "role",
            "enabled",
            "isMarker",
            "groupId",
            "markerConfig",
            "injectionPosition",
            "injectionDepth",
            "injectionOrder",
            "forbidOverrides",
            "skipWrap",
          ],
        );
        const patch = buildPromptSectionPatch(data);
        if (Object.keys(patch).length === 0) {
          throw new Error(
            "preset.updateSection needs sectionId plus a field such as content, name, role, enabled, groupId, injectionOrder, or skipWrap",
          );
        }
        if (String(existing.isMarker) === "true" && typeof patch.content === "string") {
          throw new Error(
            `Section ${sectionId} is a marker; its content is generated from markerConfig at assembly, so a content edit has no effect. Edit markerConfig instead.`,
          );
        }
        // #7014: the assembler ignores skipWrap on markers, so turning it on would report a no-op as success.
        const resultIsMarker = String(patch.isMarker ?? existing.isMarker) === "true";
        if (patch.skipWrap === "true" && resultIsMarker) {
          throw new Error(
            `Section ${sectionId} is a marker; markers always keep their wrapper, so skipWrap has no effect.`,
          );
        }
        // A block that becomes a marker drops the flag, so a stored marker never claims to be sent bare.
        if (resultIsMarker && patch.skipWrap === undefined && String(existing.skipWrap) === "true") {
          patch.skipWrap = "false";
        }
        // #4812: a section may only join a group in its OWN preset, or it drops out of its preset's
        // group tree. validateTouchedRows only checks the group row exists, not its presetId.
        if (typeof patch.groupId === "string" && patch.groupId) {
          const group = await this.getRawById(getMeta("prompt_groups"), patch.groupId);
          if (!group || String(group.presetId) !== String(existing.presetId)) {
            throw new Error(`Group ${patch.groupId} is not a group in this section's preset.`);
          }
        }
        return this.executeMutation(
          {
            kind: "patch",
            table: "prompt_sections",
            id: sectionId,
            patch,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      case "updategroup": {
        const groupId = requiredString(args, ["groupId", "id"], "prompt group id");
        const existing = await this.getRawById(getMeta("prompt_groups"), groupId);
        if (!existing) throw missingRecord("prompt group", groupId, "preset.groups <preset-id>");
        const data = actionDataWithTopLevel(
          args,
          ["patch", "data", "group"],
          ["name", "parentGroupId", "order", "enabled"],
        );
        const patch = buildPromptGroupPatch(data);
        if (Object.keys(patch).length === 0) {
          throw new Error(
            "preset.updateGroup needs groupId plus a field such as name, enabled, order, or parentGroupId",
          );
        }
        // #4812: a parent group must live in the same preset and must not create a cycle (a group
        // nested under itself or under one of its own descendants would loop any tree walk).
        if (typeof patch.parentGroupId === "string" && patch.parentGroupId) {
          const parentId = patch.parentGroupId;
          if (parentId === groupId) throw new Error("A group cannot be its own parent.");
          const groupsById = new Map((await this.rawRows("prompt_groups")).map((group) => [String(group.id), group]));
          const parent = groupsById.get(parentId);
          if (!parent || String(parent.presetId) !== String(existing.presetId)) {
            throw new Error(`Parent group ${parentId} is not a group in this preset.`);
          }
          const seen = new Set<string>();
          let cursor: Row | undefined = parent;
          while (cursor) {
            const cursorId = String(cursor.id);
            if (cursorId === groupId) throw new Error("That parent would create a group cycle.");
            if (seen.has(cursorId)) break;
            seen.add(cursorId);
            cursor =
              typeof cursor.parentGroupId === "string" && cursor.parentGroupId
                ? groupsById.get(cursor.parentGroupId)
                : undefined;
          }
        }
        return this.executeMutation(
          {
            kind: "patch",
            table: "prompt_groups",
            id: groupId,
            patch,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      case "updatechoiceblock": {
        const choiceBlockId = requiredString(args, ["choiceBlockId", "id"], "choice block id");
        const existing = await this.getRawById(getMeta("choice_blocks"), choiceBlockId);
        if (!existing) throw missingRecord("choice block", choiceBlockId, "preset.choiceBlocks <preset-id>");
        const data = actionDataWithTopLevel(
          args,
          ["patch", "data", "choiceBlock", "choice"],
          [
            "variableName",
            "variable",
            "question",
            "options",
            "choices",
            "values",
            "multiSelect",
            "separator",
            "randomPick",
            "displayMode",
            "optionSort",
            "sortOrder",
          ],
        );
        const usedVariableNames = new Set(
          (await this.rawRows("choice_blocks"))
            .filter((block) => block.presetId === existing.presetId && block.id !== choiceBlockId)
            .map((block) => String(block.variableName)),
        );
        const patch = buildChoiceBlockPatch(data, usedVariableNames);
        if (Object.keys(patch).length === 0) {
          throw new Error(
            "preset.updateChoiceBlock needs choiceBlockId plus a field such as question, options, variableName, or multiSelect",
          );
        }
        if (Array.isArray(patch.options) && patch.options.length === 0) {
          throw new Error(
            "preset.updateChoiceBlock cannot set an empty options array; a choice block needs at least one option",
          );
        }
        return this.executeMutation(
          {
            kind: "patch",
            table: "choice_blocks",
            id: choiceBlockId,
            patch,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      case "addsection": {
        const presetId = requiredString(args, ["presetId", "id"], "prompt preset id");
        const preset = await this.getRawById(getMeta("prompt_presets"), presetId);
        if (!preset) throw missingRecord("prompt preset", presetId, "preset.list (or preset.search)");
        const data = actionDataWithTopLevel(
          args,
          ["data", "section", "row"],
          [
            "name",
            "identifier",
            "content",
            "role",
            "enabled",
            "isMarker",
            "groupId",
            "markerConfig",
            "injectionPosition",
            "injectionDepth",
            "injectionOrder",
            "forbidOverrides",
            "skipWrap",
          ],
        );
        const sectionName = requiredString(data, ["name", "title", "label"], "section name");
        if (firstBoolean(data, ["isMarker", "marker"]) === true && firstBoolean(data, ["skipWrap"]) === true) {
          throw new Error("Markers always keep their wrapper, so skipWrap has no effect on a marker.");
        }
        // #4812: a section may only be filed under a group in its OWN preset (same reason as
        // updateSection) — validateTouchedRows only checks the group row exists, not its presetId.
        if (typeof data.groupId === "string" && data.groupId) {
          const group = await this.getRawById(getMeta("prompt_groups"), data.groupId);
          if (!group || String(group.presetId) !== String(presetId)) {
            throw new Error(`Group ${data.groupId} is not a group in this preset.`);
          }
        }
        const sectionOrder = parseJsonArray(preset.sectionOrder).map(String);
        const sectionId = newId();
        const presetSections = (await this.rawRows("prompt_sections")).filter(
          (section) => section.presetId === presetId,
        );
        const usedIdentifiers = new Set(presetSections.map((section) => String(section.identifier)));
        const row = buildPromptSectionInsertRow(data, presetId, sectionId, sectionOrder.length + 1, usedIdentifiers);
        // T10 (round 2): a 12b set injectionOrder 850 to place a section before Chat History, then
        // reported it there. Only sectionOrder places a section, so say where it landed.
        const lastSection = presetSections.find((section) => String(section.id) === sectionOrder.at(-1));
        // Insert the section AND append its id to the parent sectionOrder in one reviewable plan;
        // a section missing from sectionOrder is never assembled (would look like the #4812 bug).
        const added = await this.executeMutation(
          {
            kind: "patch",
            table: "prompt_presets",
            id: presetId,
            patch: { sectionOrder: [...sectionOrder, sectionId] },
            apply: appDataCreateApply(args),
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
            relatedInserts: [{ table: "prompt_sections", row }],
          },
          context.command,
          context.sessionId,
        );
        if (added.ok !== false && added.mode === "apply") {
          noteArgument(
            `"${sectionName}" was added as the last section${lastSection ? `, after "${String(lastSection.name)}"` : ""}.${data.injectionOrder !== undefined ? ` "injectionOrder" does not move it.` : ""} To place it elsewhere, send preset.update with the whole "sectionOrder".`,
          );
        }
        return added;
      }
      case "addgroup": {
        const presetId = requiredString(args, ["presetId", "id"], "prompt preset id");
        const preset = await this.getRawById(getMeta("prompt_presets"), presetId);
        if (!preset) throw missingRecord("prompt preset", presetId, "preset.list (or preset.search)");
        const data = actionDataWithTopLevel(
          args,
          ["data", "group", "row"],
          ["name", "parentGroupId", "order", "enabled"],
        );
        requiredString(data, ["name", "title", "label"], "group name");
        // #4812: a parent group must live in the same preset. A fresh group has no descendants yet,
        // so a cycle is impossible here — only the cross-preset/existence check is needed.
        if (typeof data.parentGroupId === "string" && data.parentGroupId) {
          const parent = await this.getRawById(getMeta("prompt_groups"), data.parentGroupId);
          if (!parent || String(parent.presetId) !== String(presetId)) {
            throw new Error(`Parent group ${data.parentGroupId} is not a group in this preset.`);
          }
        }
        const groupOrder = parseJsonArray(preset.groupOrder).map(String);
        const groupId = newId();
        const row = buildPromptGroupInsertRow(data, presetId, groupId, (groupOrder.length + 1) * 100);
        return this.executeMutation(
          {
            kind: "patch",
            table: "prompt_presets",
            id: presetId,
            patch: { groupOrder: [...groupOrder, groupId] },
            apply: appDataCreateApply(args),
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
            relatedInserts: [{ table: "prompt_groups", row }],
          },
          context.command,
          context.sessionId,
        );
      }
      case "addchoiceblock": {
        const presetId = requiredString(args, ["presetId", "id"], "prompt preset id");
        const preset = await this.getRawById(getMeta("prompt_presets"), presetId);
        if (!preset) throw missingRecord("prompt preset", presetId, "preset.list (or preset.search)");
        const data = actionDataWithTopLevel(
          args,
          ["data", "choiceBlock", "choice", "row"],
          [
            "variableName",
            "variable",
            "question",
            "options",
            "choices",
            "values",
            "multiSelect",
            "separator",
            "randomPick",
            "displayMode",
            "optionSort",
            "sortOrder",
          ],
        );
        const existingBlocks = (await this.rawRows("choice_blocks")).filter((block) => block.presetId === presetId);
        const choiceBlockId = newId();
        const usedVariableNames = new Set(existingBlocks.map((block) => String(block.variableName)));
        const row = buildChoiceBlockInsertRow(
          data,
          presetId,
          choiceBlockId,
          existingBlocks.length + 1,
          usedVariableNames,
        );
        if ((row.options as unknown[]).length === 0) {
          throw new Error(
            "preset.addChoiceBlock needs a non-empty options array (each option is a label the user can pick)",
          );
        }
        // choice_blocks are ordered by their own sortOrder column, not a parent order array, so a
        // plain insert is enough — no parent patch needed.
        return this.executeMutation(
          {
            kind: "insert",
            table: "choice_blocks",
            id: choiceBlockId,
            row,
            apply: appDataCreateApply(args),
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      case "deletesection": {
        const sectionId = requiredString(args, ["sectionId", "id"], "prompt section id");
        const existing = await this.getRawById(getMeta("prompt_sections"), sectionId);
        if (!existing) throw missingRecord("prompt section", sectionId, "preset.sections <preset-id>");
        return this.executeMutation(
          {
            kind: "preset-section-delete",
            table: "prompt_sections",
            id: sectionId,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      case "deletegroup": {
        const groupId = requiredString(args, ["groupId", "id"], "prompt group id");
        const existing = await this.getRawById(getMeta("prompt_groups"), groupId);
        if (!existing) throw missingRecord("prompt group", groupId, "preset.groups <preset-id>");
        return this.executeMutation(
          {
            kind: "preset-group-delete",
            table: "prompt_groups",
            id: groupId,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      case "deletechoiceblock": {
        const choiceBlockId = requiredString(args, ["choiceBlockId", "id"], "choice block id");
        const existing = await this.getRawById(getMeta("choice_blocks"), choiceBlockId);
        if (!existing) throw missingRecord("choice block", choiceBlockId, "preset.choiceBlocks <preset-id>");
        return this.executeMutation(
          {
            kind: "delete",
            table: "choice_blocks",
            id: choiceBlockId,
            apply: firstBoolean(args, ["apply"]) === true,
            cascade: false,
            reason: firstString(args, ["reason"]) ?? null,
            cwd: context.cwd,
          },
          context.command,
          context.sessionId,
        );
      }
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: unknownActionMessage("prompt preset", sub, PRESET_ACTIONS),
        };
    }
  }

  getPendingApprovals(): MariDbPendingApproval[] {
    this.ensurePendingHydrated();
    return Array.from(this.pending.values()).map((record) => redactStoredSecretsDeep(this.pendingView(record)));
  }

  // #4931: the raw (serialized) snapshot of one pending change, for the synthetic prompt render.
  // diffPreview only carries the parsed before/after; the render needs the raw rows (JSON columns as
  // strings) to feed the assembler. The client validates its diffPreview index against the tuple, so
  // this maps 1:1 to plan.changes[index] for the first PREVIEW_LIMIT changes.
  getPendingChangeRaw(
    id: string,
    index: number,
  ): {
    table: string;
    id: string;
    action: MariDbRowChange["action"];
    beforeRaw: Row | null;
    afterRaw: Row | null;
  } | null {
    this.ensurePendingHydrated();
    if (!Number.isInteger(index) || index < 0 || index >= PREVIEW_LIMIT) return null;
    const change = this.pending.get(id)?.plan.changes[index];
    if (!change) return null;
    return redactStoredSecretsDeep({
      table: change.table,
      id: change.id,
      action: change.action,
      beforeRaw: change.beforeRaw ?? null,
      afterRaw: change.afterRaw ?? null,
    });
  }

  async getHistory(): Promise<MariDbHistoryEntry[]> {
    if (this.history.length > 0) return this.history.slice(-HISTORY_LIMIT).reverse();
    const path = this.historyPath();
    if (!existsSync(path)) return [];
    try {
      const content = await readFile(path, "utf8");
      const rows = content
        .trim()
        .split("\n")
        .filter(Boolean)
        .slice(-HISTORY_LIMIT)
        .map((line) => JSON.parse(line) as MariDbHistoryEntry)
        .reverse();
      return rows;
    } catch (err) {
      logger.warn(err, "[mari-db] failed to read history");
      return [];
    }
  }

  async clearHistory(): Promise<void> {
    this.history = [];
    await mkdir(this.journalDir(), { recursive: true });
    await writeFile(this.historyPath(), "", "utf8");
  }

  async keepAppliedReviewAndWait(
    id: string,
    opts?: { enable?: boolean },
  ): Promise<{ approval: MariDbPendingApproval; history: MariDbHistoryEntry | null; completed: boolean } | null> {
    this.ensurePendingHydrated();
    const record = this.pending.get(id);
    if (!record) return null;
    const approval = this.pendingView(record);
    const history = await this.keepAppliedReview(id, opts);
    return { approval, history, completed: true };
  }

  async keepAppliedReview(id: string, opts?: { enable?: boolean }): Promise<MariDbHistoryEntry | null> {
    this.ensurePendingHydrated();
    return this.withReviewLock(id, () => this.keepAppliedReviewLocked(id, opts));
  }

  private async keepAppliedReviewLocked(id: string, opts?: { enable?: boolean }): Promise<MariDbHistoryEntry | null> {
    const record = this.pending.get(id);
    if (!record) return null;
    // Do not resolve memory until the durable undo leaves the hydration set. If retirement fails,
    // Keep fails closed and the review remains pending both now and after restart.
    await this.deletePendingSidecar(id);
    this.pending.delete(id);
    // #4851 "Keep & Enable": a Mari-authored memory lands disabled; flip it on when the
    // user chooses that action, before we drop the pending record. Strictly gated to
    // mari_instructions inserts (deliberately never touches installed_extensions.enabled
    // or any other table).
    if (opts?.enable) {
      // Enabling a kept memory is a convenience, not part of the Keep contract. Isolate its
      // failure (e.g. the row was deleted from the panel between insert and approval) so the
      // Keep always completes and never strands the pending review with the change applied.
      try {
        const instructionsStore = createMariInstructionsStorage(this.db);
        for (const change of record.plan.changes) {
          if (change.action === "insert" && change.table === "mari_instructions") {
            await instructionsStore.update(String(change.id), { enabled: true });
          }
        }
      } catch (err) {
        logger.warn(err, "[mari-db] Keep & Enable: could not enable the kept memory");
      }
    }
    const history = await this.recordHistory({
      plan: record.plan,
      command: record.command,
      sessionId: record.sessionId,
      status: "kept",
      journalPath: record.journalPath,
    });
    return history;
  }

  /**
   * Keep every pending review made in a Mari chat, when that chat is deleted (#6842). The
   * changes stay applied and their undo goes with the chat, instead of the cards following
   * the user into every other chat. Returns how many were kept; one that cannot be retired
   * stays pending, as Keep always leaves it.
   */
  async keepReviewsForChat(chatId: string): Promise<number> {
    this.ensurePendingHydrated();
    const owned = Array.from(this.pending.values()).filter(
      (record) => chatIdForMariSession(record.sessionId) === chatId,
    );
    let kept = 0;
    for (const record of owned) {
      try {
        if (await this.keepAppliedReview(record.id)) kept += 1;
      } catch (err) {
        logger.warn(err, "[mari-db] could not keep review %s of deleted chat %s", record.id, chatId);
      }
    }
    return kept;
  }

  async restoreAppliedReview(
    id: string,
  ): Promise<
    | { approval: MariDbPendingApproval; history: MariDbHistoryEntry }
    | { approval: MariDbPendingApproval; outcome: "state_changed"; error: string }
    | null
  > {
    this.ensurePendingHydrated();
    return this.withReviewLock(id, () => this.restoreAppliedReviewLocked(id));
  }

  private async restoreAppliedReviewLocked(
    id: string,
  ): Promise<
    | { approval: MariDbPendingApproval; history: MariDbHistoryEntry }
    | { approval: MariDbPendingApproval; outcome: "state_changed"; error: string }
    | null
  > {
    const record = this.pending.get(id);
    if (!record) return null;
    const approval = this.pendingView(record);
    const retiredSidecar = this.retirePendingSidecar(id);
    try {
      await this.restorePlan(record.plan);
    } catch (err) {
      if (err instanceof RestoreStateChangedError) {
        await this.reactivatePendingSidecar(record, retiredSidecar);
        // #4852 F2: a newer edit landed after Mari staged this change, so reverting would
        // overwrite it. Leave the live data AND the pending review in place (do not delete the
        // pending record, drop the sidecar, or record a "restored" history entry) so the user can
        // re-review against current state instead of silently losing the newer edit.
        return {
          approval,
          outcome: "state_changed",
          error:
            "This data changed after Professor Mari made the change, so restoring would overwrite the newer version. Press Keep to dismiss this card; the current data stays as it is.",
        };
      }
      if (err instanceof HomeWidgetCatalogConflictError) {
        // The catalog compare-and-swap rejected before writing, so this known conflict is safe to
        // retry and retains its original typed error contract.
        await this.reactivatePendingSidecar(record, retiredSidecar);
        throw err;
      }
      // An unexpected error may occur after the database transaction committed (for example during
      // validation/flush). Never reactivate an undo whose live-state correspondence is uncertain.
      this.pending.delete(id);
      this.discardRetiredPendingSidecar(retiredSidecar);
      throw new Error("Restore failed and its review was retired to avoid exposing stale undo.", { cause: err });
    }
    this.pending.delete(id);
    this.discardRetiredPendingSidecar(retiredSidecar);
    // #4927: the restore reverted the lorebook rows, so rebuild any embedded character_book from the
    // restored state (no-op for standalone lorebooks).
    await this.syncAffectedCharacterBooks(record.plan.changes);
    const history = await this.recordHistory({
      plan: record.plan,
      command: record.command,
      sessionId: record.sessionId,
      status: "restored",
      journalPath: record.journalPath,
    });
    return { approval, history };
  }

  // Reject a dependency-closed SUBSET of a pending review's rows (revert just those, keep the rest
  // applied), scoped to top-level `lorebook_entries` changes. The client sends each row's
  // diffPreview index plus a {table,id,action} consistency tuple; the index maps 1:1 to
  // plan.changes[index] for the first PREVIEW_LIMIT changes, where the real PlanChange still carries
  // apply/cascadeOf/beforeRaw that diffPreview drops. Mirrors restoreAppliedReview's audited
  // contract (#4852 supersede via restoreChanges, #4927 charbook sync, #4813 durable sidecar),
  // shrinking the pending record in place instead of resolving it whole.
  async rejectRows(
    id: string,
    selections: Array<{ index: number; table: string; id: string; action: MariDbRowChange["action"] }>,
  ): Promise<
    | {
        approval: MariDbPendingApproval | null;
        history: MariDbHistoryEntry;
        rejected: number;
        remaining: number;
        completed: boolean;
      }
    | { outcome: "state_changed"; error: string }
    | { outcome: "invalid_selection"; error: string }
    | null
  > {
    this.ensurePendingHydrated();
    return this.withReviewLock(id, () => this.rejectRowsLocked(id, selections));
  }

  private async rejectRowsLocked(
    id: string,
    selections: Array<{ index: number; table: string; id: string; action: MariDbRowChange["action"] }>,
  ): Promise<
    | {
        approval: MariDbPendingApproval | null;
        history: MariDbHistoryEntry;
        rejected: number;
        remaining: number;
        completed: boolean;
      }
    | { outcome: "state_changed"; error: string }
    | { outcome: "invalid_selection"; error: string }
    | null
  > {
    const record = this.pending.get(id);
    if (!record) return null;

    if (selections.length === 0) {
      return { outcome: "invalid_selection", error: "No rows were selected to reject." };
    }
    const selected = new Set<PlanChange>();
    for (const sel of selections) {
      if (!Number.isInteger(sel.index) || sel.index < 0 || sel.index >= PREVIEW_LIMIT) {
        return {
          outcome: "invalid_selection",
          error: "This review changed since it was shown. Reopen it and try again.",
        };
      }
      const matchesSelection = (candidate: PlanChange | undefined): candidate is PlanChange =>
        !!candidate && candidate.table === sel.table && candidate.id === sel.id && candidate.action === sel.action;
      const indexedChange = record.plan.changes[sel.index];
      // A serialized rejection may shift the second request's index. Resolve only the exact tuple
      // from the still-visible preview when it has one unique match, never another row or a hidden
      // change beyond PREVIEW_LIMIT.
      const shiftedMatches = matchesSelection(indexedChange)
        ? []
        : record.plan.changes.slice(0, PREVIEW_LIMIT).filter(matchesSelection);
      const change = matchesSelection(indexedChange)
        ? indexedChange
        : shiftedMatches.length === 1
          ? shiftedMatches[0]
          : undefined;
      if (!change) {
        return {
          outcome: "invalid_selection",
          error: "This review changed since it was shown. Reopen it and try again.",
        };
      }
      // v1: only individually-authored lorebook entries can be rejected one at a time. A whole-
      // lorebook delete's cascade children (cascadeOf set) would re-insert an entry whose parent
      // lorebook is still deleted (dangling reference) — reject the parent change instead.
      if (change.table !== "lorebook_entries") {
        return {
          outcome: "invalid_selection",
          error: "Only lorebook entries can be rejected individually. Use Restore to revert the whole change.",
        };
      }
      if (change.cascadeOf) {
        return {
          outcome: "invalid_selection",
          error: "This entry was removed as part of deleting its lorebook. Reject the lorebook change instead.",
        };
      }
      // Rejecting an entry DELETE re-inserts the entry, which needs a live parent lorebook. A plan can
      // hold a top-level `lorebooks` delete AND a top-level `lorebook_entries` delete with no
      // cascadeOf link (a transform, or two delete plans merged into one review); rejecting only the
      // entry would re-insert it under a deleted parent. Post-restore validate() only catches that
      // dangling reference AFTER restoreChanges has committed (leaving the bad row + an unhandled
      // error), so refuse it up front.
      if (change.action === "delete") {
        const parentLorebookId = typeof change.beforeRaw?.lorebookId === "string" ? change.beforeRaw.lorebookId : null;
        const parentLive =
          parentLorebookId !== null && (await this.getRawById(getMeta("lorebooks"), parentLorebookId)) !== null;
        if (!parentLive) {
          return {
            outcome: "invalid_selection",
            error:
              "This entry's lorebook was also removed, so it can't be restored on its own. Use Restore to revert the whole change.",
          };
        }
      }
      selected.add(change);
    }

    // lorebook_entries is a cascade leaf, so the closure is exactly the selected rows.
    const rejectedChanges = record.plan.changes.filter((change) => selected.has(change));
    const remainingChanges = record.plan.changes.filter((change) => !selected.has(change));
    const rejectedPlan: Plan = {
      ...record.plan,
      changes: rejectedChanges,
      summary: summaryForChanges(rejectedChanges),
    };

    const retiredSidecar = this.retirePendingSidecar(id);
    try {
      await this.restoreChanges(rejectedChanges);
    } catch (err) {
      if (err instanceof RestoreStateChangedError) {
        await this.reactivatePendingSidecar(record, retiredSidecar);
        // #4852 F2: a newer edit landed after Mari staged one of these rows, so reverting would
        // overwrite it. Leave the live data AND the whole pending review intact (nothing was
        // written; the tx rolled back) so the user can re-review against current state.
        return {
          outcome: "state_changed",
          error:
            "This data changed after Professor Mari made the change, so restoring would overwrite the newer version. Press Keep to dismiss this card; the current data stays as it is.",
        };
      }
      this.pending.delete(id);
      this.discardRetiredPendingSidecar(retiredSidecar);
      throw new Error("Row rejection failed and its review was retired to avoid exposing stale undo.", { cause: err });
    }

    const remainingPlan = { ...record.plan, changes: remainingChanges, summary: summaryForChanges(remainingChanges) };
    const remainingRecord: PendingRecord = {
      ...record,
      plan: remainingPlan,
      affectedTables: remainingPlan.summary.affectedTables,
      affectedRows: remainingPlan.summary.affectedRows,
      diffPreview: remainingPlan.summary.preview,
      diffTruncated: remainingPlan.summary.truncated,
    };

    try {
      await this.syncAffectedCharacterBooks(rejectedChanges);
      if (remainingChanges.length === 0) {
        this.pending.delete(id);
      } else {
        // The old full plan is already retired. Install the replacement sidecar before publishing
        // its matching in-memory card, so disk and memory cannot disagree across a restart.
        await this.writePendingSidecar(remainingRecord);
        this.pending.set(id, remainingRecord);
      }
      this.discardRetiredPendingSidecar(retiredSidecar);
    } catch (err) {
      // The rows were already restored. Drop both stale review representations and surface the
      // durability loss instead of keeping an undo that could overwrite newer data after restart.
      this.pending.delete(id);
      this.discardRetiredPendingSidecar(retiredSidecar);
      throw new Error("Rows were restored, but the remaining review could not be saved safely.", { cause: err });
    }

    const history = await this.recordHistory({
      plan: rejectedPlan,
      command: record.command,
      sessionId: record.sessionId,
      status: "restored",
      journalPath: record.journalPath,
    });

    if (remainingChanges.length === 0) {
      // Every row was rejected — resolve the review whole instead of persisting a zero-row card.
      return { approval: null, history, rejected: rejectedChanges.length, remaining: 0, completed: true };
    }
    return {
      approval: this.pendingView(remainingRecord),
      history,
      rejected: rejectedChanges.length,
      remaining: remainingChanges.length,
      completed: false,
    };
  }

  async validate(table?: string | null): Promise<MariDbValidationResult> {
    return this.validateStoredRows(table ? [table] : [...FILE_BACKED_TABLES]);
  }

  private async validateStoredRows(tables: string[], changes?: PlanChange[]): Promise<MariDbValidationResult> {
    const issues: MariDbValidationIssue[] = [];
    const rowCache = new Map<string, Row[]>();

    for (const tableName of tables) {
      const meta = getMeta(tableName);
      const rows = changes
        ? ((await this.db
            .select()
            .from(meta.table as any)
            .where(
              inArray(
                meta.byKey.get(getPrimary(meta))!.column as any,
                changes.filter((change) => change.table === tableName).map((change) => change.id),
              ),
            )) as Row[])
        : await this.rawRows(tableName);
      rowCache.set(tableName, rows);
      const pk = meta.primaryKey;
      if (!pk) {
        issues.push({ level: "error", table: tableName, message: "Table has no primary key metadata" });
        continue;
      }
      const ids = new Set<string>();
      for (const row of rows) {
        const id = row[pk];
        if (typeof id !== "string" || id.trim().length === 0) {
          issues.push({
            level: "error",
            table: tableName,
            id: id == null ? null : String(id),
            message: `Missing primary key ${pk}`,
          });
        } else if (ids.has(id)) {
          issues.push({ level: "error", table: tableName, id, message: `Duplicate primary key ${pk}=${id}` });
        } else {
          ids.add(id);
        }
        for (const column of meta.columns) {
          if (column.notNull && (row[column.key] === null || row[column.key] === undefined)) {
            issues.push({
              level: "error",
              table: tableName,
              id: id == null ? null : String(id),
              message: `Missing required column ${column.key}`,
            });
          }
        }
        for (const key of JSON_COLUMNS[tableName] ?? []) {
          // Agent memory also supports plain text; keep its JSON serialization without requiring JSON.
          if (tableName === "agent_memory" && key === "value") continue;
          if (!Object.prototype.hasOwnProperty.call(row, key)) continue;
          const value = row[key];
          if (value === null || value === undefined || value === "") continue;
          if (typeof value !== "string") continue;
          try {
            JSON.parse(value);
          } catch {
            issues.push({
              level: "error",
              table: tableName,
              id: id == null ? null : String(id),
              message: `Column ${key} is not valid JSON`,
            });
          }
        }
        addCharacterDataShapeIssues(tableName, row, id, issues);
        if (tableName === "agent_configs") {
          const change = changes?.find((entry) => entry.table === tableName && entry.id === id);
          this.validateAgentConfigRow(row, id, issues, change?.beforeRaw);
        }
        if (tableName === "custom_tools") {
          const change = changes?.find((entry) => entry.table === tableName && entry.id === id);
          this.validateCustomToolRow(row, id, issues, change?.beforeRaw);
        }
      }
    }

    const getRows = async (tableName: string) => {
      const cached = rowCache.get(tableName);
      if (cached) return cached;
      const rows = await this.rawRows(tableName);
      rowCache.set(tableName, rows);
      return rows;
    };

    for (const cascade of CASCADES) {
      if (
        changes ? !tables.includes(cascade.child) : !tables.includes(cascade.child) && !tables.includes(cascade.parent)
      )
        continue;
      // Refs this cascade declares dangling BY DESIGN (#5405: experience-state rows imported
      // at an anchor the destination chat never had). See CASCADE_DANGLING_EXEMPT_PREFIXES.
      const exemptPrefix = CASCADE_DANGLING_EXEMPT_PREFIXES[`${cascade.child}.${cascade.childKey}`];
      const children = await getRows(cascade.child);
      const parentMeta = getMeta(cascade.parent);
      const parentRows = changes
        ? ((await this.db
            .select()
            .from(parentMeta.table as any)
            .where(
              inArray(
                parentMeta.byKey.get(cascade.parentKey)!.column as any,
                children
                  .map((row) => row[cascade.childKey])
                  .filter((ref): ref is string => typeof ref === "string" && !!ref),
              ),
            )) as Row[])
        : await getRows(cascade.parent);
      const parents = new Set(parentRows.map((row) => row[cascade.parentKey]).filter((id) => typeof id === "string"));
      for (const child of children) {
        const ref = child[cascade.childKey];
        if (typeof ref === "string" && exemptPrefix && ref.startsWith(exemptPrefix)) continue;
        if (typeof ref === "string" && ref && !parents.has(ref)) {
          issues.push({
            level: "error",
            table: cascade.child,
            id: String(child[getMeta(cascade.child).primaryKey ?? "id"] ?? ""),
            message: `Dangling reference ${cascade.childKey}=${ref} -> ${cascade.parent}.${cascade.parentKey}`,
          });
        }
      }
    }

    return validationFromIssues(issues);
  }

  private validateAgentConfigRow(
    row: Row,
    idValue: unknown,
    issues: MariDbValidationIssue[],
    previousRow?: Row | null,
  ) {
    const id = idValue == null ? null : String(idValue);
    if (typeof row.type !== "string" || row.type.trim().length === 0) {
      issues.push({ level: "error", table: "agent_configs", id, message: "Agent type must be a non-empty string" });
    }
    if (typeof row.name !== "string" || row.name.trim().length === 0) {
      issues.push({ level: "error", table: "agent_configs", id, message: "Agent name must be a non-empty string" });
    }
    if (typeof row.description !== "string") {
      issues.push({ level: "error", table: "agent_configs", id, message: "Agent description must be a string" });
    }
    if (typeof row.phase !== "string" || !AGENT_PHASES.has(row.phase)) {
      issues.push({
        level: "error",
        table: "agent_configs",
        id,
        message: `Agent phase must be one of: ${[...AGENT_PHASES].join(", ")}`,
      });
    }
    if (typeof row.enabled !== "string" || !BOOLEAN_TEXT_VALUES.has(row.enabled)) {
      issues.push({
        level: "error",
        table: "agent_configs",
        id,
        message: 'Agent enabled must be stored as "true" or "false"',
      });
    }
    if (row.connectionId !== null && row.connectionId !== undefined && typeof row.connectionId !== "string") {
      issues.push({
        level: "error",
        table: "agent_configs",
        id,
        message: "Agent connectionId must be a string or null",
      });
    }
    if (row.imagePath !== null && row.imagePath !== undefined && typeof row.imagePath !== "string") {
      issues.push({ level: "error", table: "agent_configs", id, message: "Agent imagePath must be a string or null" });
    }
    if (typeof row.promptTemplate !== "string") {
      issues.push({ level: "error", table: "agent_configs", id, message: "Agent promptTemplate must be a string" });
    }
    const settings = tryParseJsonColumn(row, "settings");
    if (isRecord(settings)) {
      // Legacy imports/packages accepted arbitrary settings. Validate new values on edits,
      // preserve the original values on undo, and audit every field in explicit db validate.
      const previousSettings = previousRow ? tryParseJsonColumn(previousRow, "settings") : undefined;
      const changedSettings = isRecord(previousSettings)
        ? Object.fromEntries(
            Object.entries(settings).filter(([key, value]) => stableJson(value) !== stableJson(previousSettings[key])),
          )
        : settings;
      const activation = customAgentActivationSettingsSchema.safeParse(changedSettings);
      if (!activation.success) {
        for (const issue of activation.error.issues) {
          issues.push({
            level: "error",
            table: "agent_configs",
            id,
            message: `Agent settings.${issue.path.join(".")}: ${issue.message}`,
          });
        }
      }
      if (
        changedSettings.runInterval !== undefined &&
        (!Number.isSafeInteger(changedSettings.runInterval) || Number(changedSettings.runInterval) < 1)
      ) {
        issues.push({
          level: "error",
          table: "agent_configs",
          id,
          message: "Agent settings.runInterval must be a positive integer",
        });
      }
    }
    if (settings !== undefined && !isRecord(settings)) {
      issues.push({ level: "error", table: "agent_configs", id, message: "Agent settings must be a JSON object" });
    }
  }

  private validateCustomToolRow(row: Row, idValue: unknown, issues: MariDbValidationIssue[], previousRow?: Row | null) {
    const id = idValue == null ? null : String(idValue);
    // The editor's own limits (#8516) apply to values this change sets: a row Mari writes past them could not be saved
    // again from the editor, but a stored value already past them (an import, an older write) must not block an
    // unrelated edit such as `enabled`, which the editor itself now saves.
    const sets = (field: string) => !previousRow || row[field] !== previousRow[field];
    if (typeof row.name !== "string" || !/^[a-z][a-z0-9_]*$/.test(row.name)) {
      issues.push({ level: "error", table: "custom_tools", id, message: "Tool name must be lowercase snake_case" });
    } else if (sets("name") && !createCustomToolSchema.shape.name.safeParse(row.name).success) {
      issues.push({ level: "error", table: "custom_tools", id, message: "Tool name must be at most 100 characters" });
    }
    if (typeof row.description !== "string" || row.description.trim().length === 0) {
      issues.push({
        level: "error",
        table: "custom_tools",
        id,
        message: "Tool description must be a non-empty string",
      });
    } else if (sets("description") && !createCustomToolSchema.shape.description.safeParse(row.description).success) {
      issues.push({
        level: "error",
        table: "custom_tools",
        id,
        message: "Tool description must be at most 500 characters",
      });
    }
    if (typeof row.executionType !== "string" || !TOOL_EXECUTION_TYPES.has(row.executionType)) {
      issues.push({
        level: "error",
        table: "custom_tools",
        id,
        message: `Tool executionType must be one of: ${[...TOOL_EXECUTION_TYPES].join(", ")}`,
      });
    }
    if (row.executionType === "script" && row.enabled === "true" && !isCustomToolScriptEnabled()) {
      issues.push({
        level: "error",
        table: "custom_tools",
        id,
        message: "Script custom tools require CUSTOM_TOOL_SCRIPT_ENABLED=true and a server restart",
      });
    }
    if (typeof row.enabled !== "string" || !BOOLEAN_TEXT_VALUES.has(row.enabled)) {
      issues.push({
        level: "error",
        table: "custom_tools",
        id,
        message: 'Tool enabled must be stored as "true" or "false"',
      });
    }
    if (
      row.includeHiddenContext !== undefined &&
      (typeof row.includeHiddenContext !== "string" || !BOOLEAN_TEXT_VALUES.has(row.includeHiddenContext))
    ) {
      issues.push({
        level: "error",
        table: "custom_tools",
        id,
        message: 'Tool includeHiddenContext must be stored as "true" or "false"',
      });
    }
    const parametersSchema = tryParseJsonColumn(row, "parametersSchema");
    if (parametersSchema !== undefined && !isRecord(parametersSchema)) {
      issues.push({
        level: "error",
        table: "custom_tools",
        id,
        message: "Tool parametersSchema must be a JSON object",
      });
    }
    if (row.webhookUrl !== null && row.webhookUrl !== undefined && row.webhookUrl !== "") {
      if (typeof row.webhookUrl !== "string") {
        issues.push({
          level: "error",
          table: "custom_tools",
          id,
          message: "Tool webhookUrl must be a URL string or null",
        });
      } else if (!row.webhookUrl.startsWith(ENCRYPTED_WEBHOOK_PREFIX)) {
        try {
          new URL(row.webhookUrl);
        } catch {
          issues.push({ level: "error", table: "custom_tools", id, message: "Tool webhookUrl must be a valid URL" });
        }
      }
    }
    if (row.executionType === "script" && (typeof row.scriptBody !== "string" || row.scriptBody.trim().length === 0)) {
      issues.push({
        level: "error",
        table: "custom_tools",
        id,
        message: "Script tools require a non-empty scriptBody",
      });
    }
    if (
      row.executionType === "static" &&
      row.staticResult !== null &&
      row.staticResult !== undefined &&
      typeof row.staticResult !== "string"
    ) {
      issues.push({
        level: "error",
        table: "custom_tools",
        id,
        message: "Static tool result must be a string or null",
      });
    }
  }

  private codeCwd(cwd?: string) {
    return resolve(cwd?.trim() ? cwd : getMonorepoRoot());
  }

  private async executeCodeCommand(args: string[], context: CodeCommandContext): Promise<MariDbCommandResult> {
    const sub = args[0];
    if (isMariCodeHelpArgs(args)) {
      return { ok: true, mode: "read", command: context.command, output: this.codeHelpText() };
    }
    const parsed = parseArgs(args.slice(1));

    switch (sub) {
      case "status":
        return this.executeCodeStatus(context);
      case "diff":
        return this.executeCodeDiff(context, parsed.flags);
      case "check":
        return this.executeCodeCheck(context, parsed.flags);
      case "health":
        return this.executeCodeHealth(context);
      case "reload":
        return this.executeCodeReload(args.slice(1), context);
      case "continue":
        return this.executeCodeContinue(parsed.positionals[0], context);
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: `Unknown mari code command: ${sub}\n${this.codeHelpText()}`,
        };
    }
  }

  private async executeCodeStatus(context: CodeCommandContext): Promise<MariDbCommandResult> {
    const cwd = this.codeCwd(context.cwd);
    const [repoRoot, branch, status, stat, version] = await Promise.all([
      runGit(["rev-parse", "--show-toplevel"], cwd),
      runGit(["branch", "--show-current"], cwd),
      runGit(["status", "--short", "--branch"], cwd),
      runGit(["diff", "--stat"], cwd),
      readPackageVersion(cwd),
    ]);
    const statusText = status.stdout.trim();
    return {
      ok: status.ok,
      mode: "read",
      command: context.command,
      output: {
        workspace: cwd,
        repoRoot: repoRoot.ok ? repoRoot.stdout.trim() : null,
        dataDir: getFileStorageDir(),
        packageVersion: version,
        runtime: {
          pid: process.pid,
          node: process.version,
          platform: process.platform,
          uptimeSeconds: Math.round(process.uptime()),
        },
        git: {
          branch: branch.stdout.trim() || null,
          clean: status.ok && !statusText.split(/\r?\n/).some((line) => line && !line.startsWith("##")),
          statusShort: statusText,
          changedFiles: parseGitStatusFiles(statusText),
          diffStat: stat.stdout.trim(),
          errors: [repoRoot, branch, status, stat]
            .filter((result) => !result.ok)
            .map((result) => result.stderr.trim() || `${result.command} failed`),
        },
      },
    };
  }

  private async executeCodeDiff(
    context: CodeCommandContext,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    const cwd = this.codeCwd(context.cwd);
    const cached = hasFlag(flags, "cached") || hasFlag(flags, "staged");
    const includePatch = hasFlag(flags, "patch") || hasFlag(flags, "full");
    const diffBaseArgs = ["diff", ...(cached ? ["--cached"] : [])];
    const [status, stat, nameOnly, patch] = await Promise.all([
      runGit(["status", "--short", "--branch"], cwd),
      runGit([...diffBaseArgs, "--stat"], cwd),
      runGit([...diffBaseArgs, "--name-only"], cwd),
      includePatch ? runGit([...diffBaseArgs, "--patch"], cwd) : Promise.resolve(null),
    ]);
    const statusText = status.stdout.trim();
    const gitFiles = nameOnly.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const changedFiles = [...new Set([...parseGitStatusFiles(statusText), ...gitFiles])].sort((a, b) =>
      a.localeCompare(b),
    );
    return {
      ok: status.ok && stat.ok && nameOnly.ok && (!patch || patch.ok),
      mode: "read",
      command: context.command,
      output: {
        workspace: cwd,
        cached,
        statusShort: statusText,
        changedFiles,
        stat: stat.stdout.trim(),
        patch: patch?.stdout,
        truncated: Boolean(patch?.truncated || stat.truncated || nameOnly.truncated),
        errors: [status, stat, nameOnly, patch]
          .filter((result): result is ProcessRunResult => !!result && !result.ok)
          .map((result) => result.stderr.trim() || `${result.command} failed`),
      },
    };
  }

  private async executeCodeCheck(
    context: CodeCommandContext,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    const cwd = this.codeCwd(context.cwd);
    const changedOnly = hasFlag(flags, "changed");
    const result = await runProcess("pnpm", ["check"], { cwd, timeoutMs: CODE_CHECK_TIMEOUT_MS });
    return {
      ok: result.ok,
      mode: "read",
      command: context.command,
      output: {
        scope: changedOnly ? "changed" : "workspace",
        note: changedOnly ? "No changed-file-only checker is wired yet; ran the baseline pnpm check." : undefined,
        result,
      },
      error: result.ok ? undefined : "pnpm check failed",
    };
  }

  private async executeCodeHealth(context: CodeCommandContext): Promise<MariDbCommandResult> {
    const cwd = this.codeCwd(context.cwd);
    const [gitStatus, validation] = await Promise.all([
      runGit(["status", "--short"], cwd),
      this.validate().catch((err) => ({
        status: "blocked" as const,
        errors: [{ level: "error" as const, message: err instanceof Error ? err.message : String(err) }],
        notices: [],
        infos: [],
      })),
    ]);
    return {
      ok: validation.status === "passed",
      mode: "read",
      command: context.command,
      output: {
        status: validation.status === "passed" ? "ok" : "attention_required",
        workspace: cwd,
        dataDir: getFileStorageDir(),
        server: {
          pid: process.pid,
          node: process.version,
          platform: process.platform,
          uptimeSeconds: Math.round(process.uptime()),
        },
        git: {
          clean: gitStatus.ok && gitStatus.stdout.trim().length === 0,
          statusShort: gitStatus.stdout.trim(),
        },
        dataValidation: validation,
      },
    };
  }

  private executeCodeReload(args: string[], context: CodeCommandContext): MariDbCommandResult {
    const sub = args[0];
    const parsed = parseArgs(args.slice(1));
    if (!sub || sub === "help" || sub === "--help" || sub === "-h" || hasFlag(parsed.flags, "help")) {
      return { ok: true, mode: "read", command: context.command, output: this.codeReloadHelpText() };
    }
    if (sub !== "request") {
      return {
        ok: false,
        mode: "read",
        command: context.command,
        error: `Unknown mari code reload command: ${sub}\n${this.codeReloadHelpText()}`,
      };
    }
    const kind = flagString(parsed.flags, "kind") ?? "client";
    if (!["client", "server", "full"].includes(kind)) {
      return { ok: false, mode: "read", command: context.command, error: "--kind must be client, server, or full" };
    }
    const reason = flagString(parsed.flags, "reason")?.trim() || "Workspace changes need reload/restart verification.";
    return {
      ok: true,
      mode: "read",
      command: context.command,
      output: {
        status: "reload_requested",
        kind,
        reason,
        resume: hasFlag(parsed.flags, "resume"),
        requestedAt: now(),
        workspace: this.codeCwd(context.cwd),
        note: "Automatic suspend/resume is not wired in this build yet. Stop generation after this request, ask the user to perform the reload/restart, then verify with mari code health or targeted checks.",
        manualSteps:
          kind === "client"
            ? ["Reload the browser tab or rely on Vite HMR if it already updated.", "Continue after the UI reconnects."]
            : kind === "server"
              ? [
                  "Restart the Marinara server or wait for tsx watch/dev launcher to restart it.",
                  "Run mari code health after reconnecting.",
                ]
              : [
                  "Restart the Marinara server and reload the browser client.",
                  "Run mari code health after reconnecting.",
                ],
      },
    };
  }

  private executeCodeContinue(runId: string | undefined, context: CodeCommandContext): MariDbCommandResult {
    if (!runId)
      return { ok: false, mode: "read", command: context.command, error: "Usage: mari code continue <run-id>" };
    return {
      ok: false,
      mode: "read",
      command: context.command,
      error:
        "Durable workspace run resume is planned but not implemented yet. Reopen Professor Mari and paste the run context or continue manually.",
    };
  }

  private async executeCharactersCommand(
    args: string[],
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const sub = args[0];
    const rest = args.slice(1);
    const parsed = parseArgs(rest);
    const flags = parsed.flags;
    if (!sub || sub === "help" || sub === "--help" || sub === "-h" || hasFlag(flags, "help")) {
      return { ok: true, mode: "read", command: context.command, output: this.charactersHelpText() };
    }
    switch (sub) {
      case "list": {
        const search = flagString(flags, "search")?.toLowerCase();
        const rows = (await this.characterCardRows()).sort((a, b) =>
          String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")),
        );
        const summaries = rows
          .map(summarizeCharacterRow)
          .filter((s) => !search || JSON.stringify(s).toLowerCase().includes(search));
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: pageListRows(summaries, flagString(flags, "offset"), flagString(flags, "limit")),
        };
      }
      case "get": {
        const id = parsed.positionals[0];
        if (!id) throw new Error("Usage: mari characters get <id>");
        const row = await this.getRawById(getMeta("characters"), id);
        return {
          ok: Boolean(row),
          mode: "read",
          command: context.command,
          output: row ? parseRow("characters", row) : null,
        };
      }
      case "search": {
        const query = parsed.positionals[0];
        if (!query) throw new Error("Usage: mari characters search <query>");
        const needle = query.toLowerCase();
        const limit = normalizeLimit(flagString(flags, "limit"), 50, 1000);
        const rows = (await this.characterCardRows())
          .filter((row) => matchesSearchQuery(row, needle))
          .slice(0, limit)
          .map(summarizeCharacterRow);
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      case "create": {
        const name = flagString(flags, "name")?.trim();
        const rawJson = await resolveJsonInput(flags, context.cwd);
        if (!name && !rawJson) {
          throw new Error(
            "Usage: mari characters create --name <name> [--summary <text>] [--description <text>] [--personality <text>] [--scenario <text>] [--about-me <text>] [--public-face <text>] [--apply]\n" +
              "       or: mari characters create --json '<data_json>' [--json-file <path>] [--apply]",
          );
        }
        const baseData = rawJson ? parseCharacterDataJsonInput(rawJson, "Character create JSON") : {};
        assertCliCardInput(baseData, flags, "mari characters create");
        const charName = name ?? (typeof baseData.name === "string" ? baseData.name.trim() : "");
        if (!charName) throw new Error("Character name is required (--name or name field in --json)");
        const charData = withNewCharacterDefaults(buildMinimalCharacterData(charName, baseData, flags));
        const id = flagString(flags, "id") ?? newId();
        const timestamp = now();
        const row: Row = {
          id,
          data: charData,
          comment: flagString(flags, "comment") ?? "",
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        const request: ParsedMutationRequest = {
          kind: "insert",
          table: "characters",
          id,
          row,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "update": {
        const id = parsed.positionals[0];
        if (!id)
          throw new Error(
            "Usage: mari characters update <id> [--name <name>] [--summary <text>] [--description <text>] [--personality <text>] [--scenario <text>] [--first-mes <text>] [--creator-notes <text>] [--backstory <text>] [--appearance <text>] [--about-me <text>] [--public-face <text>] [--tags <t1,t2,...>] [--comment <text>] [--json '<data_json>' | --json-file <path>] [--apply] [--reason <text>]",
          );
        const existing = await this.getRawById(getMeta("characters"), id);
        if (!existing) throw missingRecord("character", id, "character.search (or character.list)");
        const existingDataRaw = tryParseJsonColumn(existing, "data");
        const existingData = isRecord(existingDataRaw) ? existingDataRaw : {};
        const rawJson = await resolveJsonInput(flags, context.cwd);
        const patchData = rawJson ? parseCharacterDataJsonInput(rawJson, "Character update JSON") : {};
        assertCliCardInput(patchData, flags, "mari characters update");
        const updatedData = buildMinimalCharacterData(
          flagString(flags, "name")?.trim() ?? (typeof existingData.name === "string" ? existingData.name : ""),
          mergeCardPatch(existingData, patchData),
          flags,
        );
        const row: Row = {
          id,
          data: updatedData,
          comment: flagString(flags, "comment") ?? (typeof existing.comment === "string" ? existing.comment : ""),
          avatarPath: existing.avatarPath ?? null,
          spriteFolderPath: existing.spriteFolderPath ?? null,
          createdAt: existing.createdAt,
          updatedAt: now(),
        };
        const request: ParsedMutationRequest = {
          kind: "replace",
          table: "characters",
          id,
          row,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "delete": {
        const id = parsed.positionals[0];
        if (!id) throw new Error("Usage: mari characters delete <id> [--apply]");
        const request: ParsedMutationRequest = {
          kind: "delete",
          table: "characters",
          id,
          apply: hasFlag(flags, "apply"),
          cascade: true,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      default:
        return { ok: false, mode: "read", command: context.command, error: this.charactersHelpText() };
    }
  }

  private async executePersonasCommand(
    args: string[],
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const sub = args[0];
    const rest = args.slice(1);
    const parsed = parseArgs(rest);
    const flags = parsed.flags;
    if (!sub || sub === "help" || sub === "--help" || sub === "-h" || hasFlag(flags, "help")) {
      return { ok: true, mode: "read", command: context.command, output: this.personasHelpText() };
    }
    switch (sub) {
      case "list": {
        const rows = (await this.personaCardRows()).sort((a, b) =>
          String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")),
        );
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: pageListRows(
            rows.map(summarizeCharacterRow),
            flagString(flags, "offset"),
            flagString(flags, "limit"),
          ),
        };
      }
      case "active": {
        return { ok: true, mode: "read", command: context.command, output: null };
      }
      case "get": {
        const id = parsed.positionals[0];
        if (!id) throw new Error("Usage: mari personas get <id>");
        const row = await this.personaRawById(id);
        if (!row) throw missingRecord("persona", id, "mari personas search <query>");
        return { ok: true, mode: "read", command: context.command, output: personaCardRow(row) };
      }
      case "search": {
        const query = parsed.positionals[0];
        if (!query) throw new Error("Usage: mari personas search <query>");
        const needle = query.toLowerCase();
        const limit = normalizeLimit(flagString(flags, "limit"), 50, 1000);
        const rows = (await this.personaCardRows())
          .filter((row) => matchesSearchQuery(row, needle))
          .slice(0, limit)
          .map(summarizeCharacterRow);
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      case "create": {
        const name = flagString(flags, "name")?.trim();
        if (!name) {
          throw new Error(
            "Usage: mari personas create --name <name> [--description <text>] [--personality <text>] [--scenario <text>] [--backstory <text>] [--appearance <text>] [--phonetic-name <text>] [--convo-display-name <text>] [--about-me <text>] [--public-face <text>] [--convo-behavior <text-or-json>] [--comment <text>] [--creator <text>] [--creator-notes <text>] [--apply] [--reason <text>]",
          );
        }
        const timestamp = now();
        const id = flagString(flags, "id") ?? newId();
        const row = buildPersonaCreateRow(
          {
            name,
            comment: flagString(flags, "comment"),
            creator: flagString(flags, "creator"),
            creatorNotes: flagString(flags, "creator-notes"),
            phoneticName: flagString(flags, "phonetic-name"),
            description: flagString(flags, "description"),
            personality: flagString(flags, "personality"),
            scenario: flagString(flags, "scenario"),
            backstory: flagString(flags, "backstory"),
            appearance: flagString(flags, "appearance"),
            convoDisplayName: flagString(flags, "convo-display-name"),
            aboutMe: flagString(flags, "about-me"),
            publicFace: flagString(flags, "public-face"),
            convoBehavior: flagString(flags, "convo-behavior"),
          },
          id,
          timestamp,
        );
        const request: ParsedMutationRequest = {
          kind: "insert",
          table: "characters",
          id,
          row,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executePersonaMutation(request, context.command, context.sessionId);
      }
      case "update": {
        const id = parsed.positionals[0];
        if (!id)
          throw new Error(
            "Usage: mari personas update <id> [--name <name>] [--description <text>] [--personality <text>] [--scenario <text>] [--backstory <text>] [--appearance <text>] [--phonetic-name <text>] [--convo-display-name <text>] [--about-me <text>] [--public-face <text>] [--convo-behavior <text-or-json>] [--tags <t1,t2,...>] [--comment <text>] [--creator <text>] [--creator-notes <text>] [--apply] [--reason <text>]",
          );
        const patch: Row = { updatedAt: now() };
        const fieldMap: Array<[string, string]> = [
          ["name", "name"],
          ["description", "description"],
          ["personality", "personality"],
          ["scenario", "scenario"],
          ["backstory", "backstory"],
          ["appearance", "appearance"],
          ["comment", "comment"],
          ["creator", "creator"],
          ["creator-notes", "creatorNotes"],
          ["phonetic-name", "phoneticName"],
          ["convo-display-name", "convoDisplayName"],
          ["about-me", "aboutMe"],
          ["public-face", "publicFace"],
        ];
        for (const [flagName, fieldName] of fieldMap) {
          const val = flagString(flags, flagName);
          if (val !== undefined) patch[fieldName] = val;
        }
        const personaTagsRaw = flagString(flags, "tags");
        if (personaTagsRaw !== undefined) {
          patch.tags = personaTagsRaw
            ? personaTagsRaw
                .split(/[,|]/)
                .map((t) => t.trim())
                .filter(Boolean)
            : [];
        }
        const convoBehaviorRaw = flagString(flags, "convo-behavior");
        if (convoBehaviorRaw !== undefined) patch.convoBehavior = normalizePersonaConvoBehavior(convoBehaviorRaw);
        if (Object.keys(patch).length <= 1) {
          throw new Error(
            "Provide at least one field to update (--name, --description, --personality, --scenario, --backstory, --appearance, --phonetic-name, --convo-display-name, --about-me, --public-face, --convo-behavior, --tags, --comment, --creator, --creator-notes)",
          );
        }
        const request: ParsedMutationRequest = {
          kind: "patch",
          table: "characters",
          id,
          patch,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executePersonaMutation(request, context.command, context.sessionId);
      }
      case "delete": {
        const id = parsed.positionals[0];
        if (!id) throw new Error("Usage: mari personas delete <id> [--apply]");
        // A persona is a `characters` row; never let this command delete a character card.
        if (!(await this.personaRawById(id))) throw missingRecord("persona", id, "mari personas search <query>");
        const request: ParsedMutationRequest = {
          kind: "delete",
          table: "characters",
          id,
          apply: hasFlag(flags, "apply"),
          cascade: true,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      default:
        return { ok: false, mode: "read", command: context.command, error: this.personasHelpText() };
    }
  }

  private async executeLorebooksCommand(
    args: string[],
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const sub = args[0];
    const rest = args.slice(1);
    const parsed = parseArgs(rest);
    const flags = parsed.flags;
    if (!sub || sub === "help" || sub === "--help" || sub === "-h" || hasFlag(flags, "help")) {
      return { ok: true, mode: "read", command: context.command, output: this.lorebooksHelpText() };
    }
    switch (sub) {
      case "list": {
        const globalOnly = hasFlag(flags, "global");
        const characterId = flagString(flags, "character");
        const rows = (await this.rawRows("lorebooks"))
          .filter((row) => !globalOnly || row.isGlobal === "true")
          .filter((row) => !characterId || row.characterId === characterId)
          .sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: pageListRows(rows.map(summarizeLorebookRow), flagString(flags, "offset"), flagString(flags, "limit")),
        };
      }
      case "get": {
        const id = parsed.positionals[0];
        if (!id) throw new Error("Usage: mari lorebooks get <id>");
        const row = await this.getRawById(getMeta("lorebooks"), id);
        if (!row) throw missingRecord("lorebook", id, "mari lorebooks list");
        const entryCount = (await this.rawRows("lorebook_entries")).filter((e) => e.lorebookId === id).length;
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: { ...parseRow("lorebooks", row), entryCount },
        };
      }
      case "entries": {
        const lorebookId = parsed.positionals[0];
        if (!lorebookId)
          throw new Error(
            "Usage: mari lorebooks entries <lorebook-id> [--limit <n>] [--offset <n>] [--entry-id <entry-id>]",
          );
        const output = await this.pageLorebookEntries(
          lorebookId,
          flagString(flags, "entry-id") ?? flagString(flags, "entryId"),
          flagString(flags, "offset"),
          flagString(flags, "limit"),
        );
        return { ok: true, mode: "read", command: context.command, output };
      }
      case "get-entry": {
        const entryId = parsed.positionals[0] ?? flagString(flags, "entry-id") ?? flagString(flags, "entryId");
        if (!entryId) throw new Error("Usage: mari lorebooks get-entry <entry-id>");
        const row = await this.getRawById(getMeta("lorebook_entries"), entryId);
        return {
          ok: !!row,
          mode: "read",
          command: context.command,
          output: row ? parseRow("lorebook_entries", row) : null,
        };
      }
      case "search": {
        const query = parsed.positionals[0];
        if (!query) throw new Error("Usage: mari lorebooks search <query>");
        const needle = query.toLowerCase();
        const limit = normalizeLimit(flagString(flags, "limit"), 50, 1000);
        const rows = (await this.rawRows("lorebooks"))
          .filter((row) => matchesSearchQuery(row, needle))
          .slice(0, limit)
          .map(summarizeLorebookRow);
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      case "create": {
        const name = flagString(flags, "name")?.trim();
        if (!name)
          throw new Error("Usage: mari lorebooks create --name <name> [--description <text>] [--global] [--apply]");
        const timestamp = now();
        const row: Row = {
          id: flagString(flags, "id") ?? newId(),
          name,
          description: flagString(flags, "description") ?? "",
          category: normalizeLorebookCategory(flagString(flags, "category")),
          isGlobal: hasFlag(flags, "global") ? "true" : "false",
          enabled: "true",
          hiddenFromLibrary: "false",
          scanDepth: 2,
          tokenBudget: 2048,
          entryLimit: 100,
          recursiveScanning: "false",
          maxRecursionDepth: 3,
          excludeFromVectorization: "false",
          vectorQueryDepth: 10,
          vectorIncludeAssistant: "false",
          vectorScoreThreshold: 0.3,
          vectorMaxResults: 10,
          scope: { mode: "all", chatIds: [] },
          tags: [],
          generatedBy: "agent",
          sourceAgentId: PROFESSOR_MARI_ID,
          createdAt: timestamp,
          updatedAt: timestamp,
        };
        const request: ParsedMutationRequest = {
          kind: "insert",
          table: "lorebooks",
          id: String(row.id),
          row,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "update": {
        const id = parsed.positionals[0];
        if (!id)
          throw new Error(
            "Usage: mari lorebooks update <id> [--name <name>] [--description <text>] [--category <text>] [--tags <t1,t2,...>] [--global] [--enable] [--disable] [--apply]",
          );
        const patch: Row = { updatedAt: now() };
        const fieldMap: Array<[string, string]> = [
          ["name", "name"],
          ["description", "description"],
        ];
        for (const [flagName, fieldName] of fieldMap) {
          const val = flagString(flags, flagName);
          if (val !== undefined) patch[fieldName] = val;
        }
        const category = flagString(flags, "category");
        if (category !== undefined) patch.category = normalizeLorebookCategory(category);
        if (hasFlag(flags, "global")) patch.isGlobal = "true";
        if (hasFlag(flags, "no-global")) patch.isGlobal = "false";
        if (hasFlag(flags, "enable")) patch.enabled = "true";
        if (hasFlag(flags, "disable")) patch.enabled = "false";
        const lorebookTagsRaw = flagString(flags, "tags");
        if (lorebookTagsRaw !== undefined) {
          patch.tags = lorebookTagsRaw
            ? lorebookTagsRaw
                .split(/[,|]/)
                .map((t) => t.trim())
                .filter(Boolean)
            : [];
        }
        if (Object.keys(patch).length <= 1) {
          throw new Error(
            "Provide at least one field to update (--name, --description, --category, --tags, --global, --enable, --disable)",
          );
        }
        const request: ParsedMutationRequest = {
          kind: "patch",
          table: "lorebooks",
          id,
          patch,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "add-entry": {
        const lorebookId = parsed.positionals[0];
        if (!lorebookId) {
          throw new Error(
            "Usage: mari lorebooks add-entry <lorebook-id> --name <name> [--content <text>] [--keys <k1,k2,...>] [--secondary-keys <k1,k2,...>] [--description <text>] [--tag <tag>] [--selective] [--selective-logic <and|and_all|or|not|not_all>] [--match-whole-words] [--case-sensitive] [--use-regex] [--outlet-name <name>] [--folder-id <folder-id>] [--apply] [--reason <text>]",
          );
        }
        const entryName = flagString(flags, "name")?.trim();
        if (!entryName) throw new Error("--name is required for add-entry");
        // The same linter as lorebook.addEntry, which shares this command's row constructor.
        const lintedFlags = {
          name: entryName,
          content: flagString(flags, "content"),
          keys: flagString(flags, "keys"),
          secondaryKeys: flagString(flags, "secondary-keys"),
        };
        assertEntryMacros(lintedFlags, "mari lorebooks add-entry");
        assertLiteralEntryFields(lintedFlags, "mari lorebooks add-entry");
        const lorebookExists = await this.getRawById(getMeta("lorebooks"), lorebookId);
        if (!lorebookExists) throw missingRecord("lorebook", lorebookId, "lorebook.list (or lorebook.search)");
        const addFolderId = flagString(flags, "folder-id");
        if (addFolderId) {
          const folderRow = await this.getRawById(getMeta("lorebook_folders"), addFolderId);
          if (!folderRow || String(folderRow.lorebookId) !== lorebookId) {
            throw new Error(`Folder ${addFolderId} not found in lorebook ${lorebookId}`);
          }
        }
        const keysRaw = flagString(flags, "keys") ?? "";
        const keys = keysRaw
          ? keysRaw
              .split(",")
              .map((k) => k.trim())
              .filter(Boolean)
          : [];
        const addOutletName = flagString(flags, "outlet-name")?.trim() ?? "";
        const timestamp = now();
        const addSecondaryKeysRaw = flagString(flags, "secondary-keys") ?? "";
        const addSecondaryKeys = addSecondaryKeysRaw
          ? addSecondaryKeysRaw
              .split(",")
              .map((k) => k.trim())
              .filter(Boolean)
          : [];
        const addSelectiveLogic = flagString(flags, "selective-logic");
        if (addSelectiveLogic !== undefined && !normalizeSelectiveLogicValue(addSelectiveLogic)) {
          throw selectiveLogicFlagError(addSelectiveLogic);
        }
        // Reuse buildLorebookEntryCreateRow (the app_data create path) so the CLI and app_data
        // entry shapes cannot drift; then apply the CLI-only folderId.
        const entryRow = buildLorebookEntryCreateRow(
          {
            name: entryName,
            content: flagString(flags, "content") ?? "",
            description: flagString(flags, "description") ?? "",
            tag: flagString(flags, "tag") ?? "",
            keys,
            secondaryKeys: addSecondaryKeys,
            selective: hasFlag(flags, "selective"),
            selectiveLogic: addSelectiveLogic,
            matchWholeWords: hasFlag(flags, "match-whole-words"),
            caseSensitive: hasFlag(flags, "case-sensitive"),
            useRegex: hasFlag(flags, "use-regex"),
            outletName: addOutletName,
            position: addOutletName ? 7 : 0,
          },
          lorebookId,
          flagString(flags, "id") ?? newId(),
          timestamp,
        );
        entryRow.folderId = addFolderId ?? null;
        const request: ParsedMutationRequest = {
          kind: "insert",
          table: "lorebook_entries",
          id: String(entryRow.id),
          row: entryRow,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "update-entry": {
        const entryId = parsed.positionals[0];
        if (!entryId) {
          throw new Error(
            "Usage: mari lorebooks update-entry <entry-id> [--name <name>] [--content <text>] [--keys <k1,k2,...>] [--secondary-keys <k1,k2,...>] [--description <text>] [--tag <tag>] [--outlet-name <name>] [--enable] [--disable] [--constant] [--no-constant] [--selective] [--no-selective] [--selective-logic <and|and_all|or|not|not_all>] [--match-whole-words] [--no-match-whole-words] [--case-sensitive] [--no-case-sensitive] [--use-regex] [--no-use-regex] [--order <n>] [--folder-id <folder-id>|none] [--apply] [--reason <text>]",
          );
        }
        const entryExists = await this.getRawById(getMeta("lorebook_entries"), entryId);
        if (!entryExists) throw missingRecord("lorebook entry", entryId, "lorebook.entries <lorebook-id>");
        // The same linter as add-entry and lorebook.updateEntry.
        const lintedFlags = {
          name: flagString(flags, "name"),
          content: flagString(flags, "content"),
          keys: flagString(flags, "keys"),
          secondaryKeys: flagString(flags, "secondary-keys"),
        };
        assertEntryMacros(lintedFlags, "mari lorebooks update-entry");
        assertLiteralEntryFields(lintedFlags, "mari lorebooks update-entry");
        const entryPatch: Row = { updatedAt: now() };
        const entryFieldMap: Array<[string, string]> = [
          ["name", "name"],
          ["content", "content"],
          ["description", "description"],
          ["tag", "tag"],
          ["outlet-name", "outletName"],
        ];
        for (const [flagName, fieldName] of entryFieldMap) {
          const val = flagString(flags, flagName);
          if (val !== undefined) entryPatch[fieldName] = fieldName === "outletName" ? val.trim() : val;
        }
        if (typeof entryPatch.outletName === "string" && entryPatch.outletName) entryPatch.position = 7;
        const keysRaw = flagString(flags, "keys");
        if (keysRaw !== undefined) {
          entryPatch.keys = keysRaw
            ? keysRaw
                .split(",")
                .map((k) => k.trim())
                .filter(Boolean)
            : [];
        }
        const orderVal = flagString(flags, "order");
        if (orderVal !== undefined) {
          const order = Number(orderVal);
          if (!Number.isFinite(order)) throw new Error("--order must be a finite number");
          entryPatch.order = order;
        }
        if (hasFlag(flags, "enable")) entryPatch.enabled = "true";
        if (hasFlag(flags, "disable")) entryPatch.enabled = "false";
        if (hasFlag(flags, "constant")) entryPatch.constant = "true";
        if (hasFlag(flags, "no-constant")) entryPatch.constant = "false";
        if (hasFlag(flags, "selective")) entryPatch.selective = "true";
        if (hasFlag(flags, "no-selective")) entryPatch.selective = "false";
        if (hasFlag(flags, "match-whole-words")) entryPatch.matchWholeWords = "true";
        if (hasFlag(flags, "no-match-whole-words")) entryPatch.matchWholeWords = "false";
        if (hasFlag(flags, "case-sensitive")) entryPatch.caseSensitive = "true";
        if (hasFlag(flags, "no-case-sensitive")) entryPatch.caseSensitive = "false";
        if (hasFlag(flags, "use-regex")) entryPatch.useRegex = "true";
        if (hasFlag(flags, "no-use-regex")) entryPatch.useRegex = "false";
        const updateSelectiveLogic = flagString(flags, "selective-logic");
        if (updateSelectiveLogic !== undefined) {
          const normalizedLogic = normalizeSelectiveLogicValue(updateSelectiveLogic);
          if (!normalizedLogic) throw selectiveLogicFlagError(updateSelectiveLogic);
          entryPatch.selectiveLogic = normalizedLogic;
        }
        const updateSecondaryKeysRaw = flagString(flags, "secondary-keys");
        if (updateSecondaryKeysRaw !== undefined) {
          entryPatch.secondaryKeys = updateSecondaryKeysRaw
            ? updateSecondaryKeysRaw
                .split(",")
                .map((k) => k.trim())
                .filter(Boolean)
            : [];
        }
        const patchFolderId = flagString(flags, "folder-id");
        if (patchFolderId !== undefined) {
          if (!patchFolderId || patchFolderId === "none") {
            entryPatch.folderId = null;
          } else {
            const folderRow = await this.getRawById(getMeta("lorebook_folders"), patchFolderId);
            if (!folderRow || String(folderRow.lorebookId) !== String(entryExists.lorebookId)) {
              throw new Error(`Folder ${patchFolderId} not found in this entry's lorebook`);
            }
            entryPatch.folderId = patchFolderId;
          }
        }
        if (Object.keys(entryPatch).length <= 1) {
          throw new Error(
            "Provide at least one field to update (--name, --content, --keys, --secondary-keys, --description, --tag, --outlet-name, --enable, --disable, --constant, --no-constant, --selective, --no-selective, --selective-logic, --match-whole-words, --no-match-whole-words, --case-sensitive, --no-case-sensitive, --use-regex, --no-use-regex, --order, --folder-id)",
          );
        }
        const updateEntryRequest: ParsedMutationRequest = {
          kind: "patch",
          table: "lorebook_entries",
          id: entryId,
          patch: entryPatch,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(updateEntryRequest, context.command, context.sessionId);
      }
      case "delete-entry": {
        const entryId = parsed.positionals[0];
        if (!entryId) throw new Error("Usage: mari lorebooks delete-entry <entry-id> [--apply] [--reason <text>]");
        const deleteEntryRequest: ParsedMutationRequest = {
          kind: "delete",
          table: "lorebook_entries",
          id: entryId,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(deleteEntryRequest, context.command, context.sessionId);
      }
      case "link-character": {
        const lorebookId = parsed.positionals[0];
        const characterId = flagString(flags, "character");
        if (!lorebookId || !characterId)
          throw new Error("Usage: mari lorebooks link-character <lorebook-id> --character <character-id> [--apply]");
        const lorebookExists = await this.getRawById(getMeta("lorebooks"), lorebookId);
        if (!lorebookExists) throw missingRecord("lorebook", lorebookId, "lorebook.list (or lorebook.search)");
        const characterExists = await this.getRawById(getMeta("characters"), characterId);
        if (!characterExists) throw missingRecord("character", characterId, "character.search (or character.list)");
        const alreadyLinked = (await this.rawRows("lorebook_character_links")).some(
          (row) => row.lorebookId === lorebookId && row.characterId === characterId,
        );
        if (alreadyLinked) {
          return {
            ok: true,
            mode: "read",
            command: context.command,
            output: `Lorebook ${lorebookId} is already linked to character ${characterId}; nothing changed.`,
          };
        }
        const timestamp = now();
        const linkRow: Row = { id: newId(), lorebookId, characterId, createdAt: timestamp };
        const request: ParsedMutationRequest = {
          kind: "insert",
          table: "lorebook_character_links",
          id: String(linkRow.id),
          row: linkRow,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "unlink-character": {
        const lorebookId = parsed.positionals[0];
        const characterId = flagString(flags, "character");
        if (!lorebookId || !characterId)
          throw new Error("Usage: mari lorebooks unlink-character <lorebook-id> --character <character-id> [--apply]");
        const links = (await this.rawRows("lorebook_character_links")).filter(
          (row) => row.lorebookId === lorebookId && row.characterId === characterId,
        );
        if (links.length === 0)
          throw new Error(`No link found between lorebook ${lorebookId} and character ${characterId}`);
        const request: ParsedMutationRequest = {
          kind: "delete",
          table: "lorebook_character_links",
          id: String(links[0]!.id),
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "delete": {
        const id = parsed.positionals[0];
        if (!id) throw new Error("Usage: mari lorebooks delete <id> [--apply]");
        const request: ParsedMutationRequest = {
          kind: "delete",
          table: "lorebooks",
          id,
          apply: hasFlag(flags, "apply"),
          cascade: hasFlag(flags, "cascade"),
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      default:
        return { ok: false, mode: "read", command: context.command, error: this.lorebooksHelpText() };
    }
  }

  // #4812: `mari presets` CLI parity — a thin flag-parser that delegates to executePresetAction, so
  // the granular section/group/choice-block edits are available from the shell too.
  private async executePresetsCommand(
    args: string[],
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const sub = args[0];
    const parsed = parseArgs(args.slice(1));
    const flags = parsed.flags;
    const apply = hasFlag(flags, "apply");
    const reason = flagString(flags, "reason") ?? null;
    if (!sub || sub === "help" || sub === "--help" || sub === "-h" || hasFlag(flags, "help")) {
      return { ok: true, mode: "read", command: context.command, output: this.presetsHelpText() };
    }
    const run = (action: string, extra: Row) => this.executePresetAction(action, extra, context);
    const need = (index: number, usage: string) => {
      const value = parsed.positionals[index];
      if (!value) throw new Error(usage);
      return value;
    };
    switch (sub) {
      case "list":
        return run("list", {
          limit: flagString(flags, "limit"),
          offset: flagString(flags, "offset"),
          search: flagString(flags, "search"),
        });
      case "get":
        return run("get", { id: need(0, "Usage: mari presets get <preset-id>") });
      case "sections":
        return run("sections", {
          presetId: need(0, "Usage: mari presets sections <preset-id> [--section-id <id>]"),
          sectionId: flagString(flags, "section-id"),
        });
      case "get-section":
        return run("getsection", { sectionId: need(0, "Usage: mari presets get-section <section-id>") });
      case "groups":
        return run("groups", { presetId: need(0, "Usage: mari presets groups <preset-id>") });
      case "get-group":
        return run("getgroup", { groupId: need(0, "Usage: mari presets get-group <group-id>") });
      case "choice-blocks":
        return run("choiceblocks", { presetId: need(0, "Usage: mari presets choice-blocks <preset-id>") });
      case "get-choice-block":
        return run("getchoiceblock", {
          choiceBlockId: need(0, "Usage: mari presets get-choice-block <choice-block-id>"),
        });
      case "add-section":
        return run("addsection", {
          presetId: need(
            0,
            "Usage: mari presets add-section <preset-id> --name <name> [--content <text>] [--role <system|user|assistant>] [--group-id <id>] [--skip-wrap] [--apply]",
          ),
          data: presetDataFromFlags(flags),
          apply,
          reason,
        });
      case "update-section":
        return run("updatesection", {
          sectionId: need(
            0,
            "Usage: mari presets update-section <section-id> [--content <text>] [--name <name>] [--enable|--disable] [--group-id <id>] [--injection-order <n>] [--skip-wrap|--no-skip-wrap] [--apply]",
          ),
          data: presetDataFromFlags(flags),
          apply,
          reason,
        });
      case "delete-section":
        return run("deletesection", {
          sectionId: need(0, "Usage: mari presets delete-section <section-id> [--apply]"),
          apply,
          reason,
        });
      case "add-group":
        return run("addgroup", {
          presetId: need(
            0,
            "Usage: mari presets add-group <preset-id> --name <name> [--parent-group-id <id>] [--apply]",
          ),
          data: presetDataFromFlags(flags),
          apply,
          reason,
        });
      case "update-group":
        return run("updategroup", {
          groupId: need(
            0,
            "Usage: mari presets update-group <group-id> [--name <name>] [--enable|--disable] [--order <n>] [--parent-group-id <id>] [--apply]",
          ),
          data: presetDataFromFlags(flags),
          apply,
          reason,
        });
      case "delete-group":
        return run("deletegroup", {
          groupId: need(0, "Usage: mari presets delete-group <group-id> [--apply]"),
          apply,
          reason,
        });
      case "add-choice-block":
        return run("addchoiceblock", {
          presetId: need(
            0,
            "Usage: mari presets add-choice-block <preset-id> --variable-name <name> --question <text> --options <a,b,c> [--multi-select] [--apply]",
          ),
          data: presetDataFromFlags(flags),
          apply,
          reason,
        });
      case "update-choice-block":
        return run("updatechoiceblock", {
          choiceBlockId: need(
            0,
            "Usage: mari presets update-choice-block <choice-block-id> [--question <text>] [--options <a,b,c>] [--variable-name <name>] [--multi-select] [--apply]",
          ),
          data: presetDataFromFlags(flags),
          apply,
          reason,
        });
      case "delete-choice-block":
        return run("deletechoiceblock", {
          choiceBlockId: need(0, "Usage: mari presets delete-choice-block <choice-block-id> [--apply]"),
          apply,
          reason,
        });
      case "create": {
        const json = await resolveJsonInput(flags, context.cwd);
        if (!json)
          throw new Error(
            'Usage: mari presets create (--json \'{"name":"...","sections":[...]}\' | --json-file <path>) [--apply]',
          );
        return run("create", { data: parseRequiredJsonObjectInput(json, "preset json"), apply, reason });
      }
      case "update": {
        const id = need(
          0,
          "Usage: mari presets update <preset-id> (--json '<partial-json>' | --json-file <path>) [--apply]",
        );
        const json = await resolveJsonInput(flags, context.cwd);
        if (!json)
          throw new Error(
            "Usage: mari presets update <preset-id> (--json '<partial-json>' | --json-file <path>) [--apply]",
          );
        return run("update", { id, data: parseRequiredJsonObjectInput(json, "preset json"), apply, reason });
      }
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: `Unknown presets command "${sub}".\n${this.presetsHelpText()}`,
        };
    }
  }

  private presetsHelpText() {
    return [
      "Usage: mari presets <command>",
      "Reads:    list [--search <q>] [--limit <n>] [--offset <n>] | get <preset-id> | sections <preset-id> [--section-id <id>] | get-section <section-id> | groups <preset-id> | get-group <group-id> | choice-blocks <preset-id> | get-choice-block <id>",
      "Sections: add-section <preset-id> --name <n> [--content <t>] [--role <system|user|assistant>] [--group-id <id>] [--skip-wrap] | update-section <section-id> [--content <t>] [--name <n>] [--enable|--disable] [--injection-order <n>] [--skip-wrap|--no-skip-wrap] | delete-section <section-id>",
      "Groups:   add-group <preset-id> --name <n> [--parent-group-id <id>] | update-group <group-id> [--name <n>] [--enable|--disable] [--order <n>] | delete-group <group-id>",
      "Choices:  add-choice-block <preset-id> --variable-name <n> --question <t> --options <a,b,c> [--multi-select] | update-choice-block <id> [--question <t>] [--options <a,b,c>] | delete-choice-block <id>",
      "Whole:    create --json '<preset-json>' | update <preset-id> --json '<partial-json>'",
      "Writes need --apply to commit (otherwise a dry-run preview); add [--reason <text>]. Edits show an in-chat Keep/Restore review card.",
    ].join("\n");
  }

  private async executeChatsCommand(
    args: string[],
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const sub = args[0];
    const rest = args.slice(1);
    const parsed = parseArgs(rest);
    const flags = parsed.flags;
    if (!sub || sub === "help" || sub === "--help" || sub === "-h" || hasFlag(flags, "help")) {
      return { ok: true, mode: "read", command: context.command, output: this.chatsHelpText() };
    }
    switch (sub) {
      case "list": {
        const characterId = flagString(flags, "character");
        const rows = (await this.rawRows("chats"))
          .filter((row) => {
            if (!characterId) return true;
            const ids = tryParseJsonColumn(row, "characterIds");
            return Array.isArray(ids) && ids.includes(characterId);
          })
          .sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")))
          .map(summarizeChatRow);
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: pageListRows(rows, flagString(flags, "offset"), flagString(flags, "limit"), 20),
        };
      }
      case "get": {
        const id = parsed.positionals[0];
        if (!id) throw new Error("Usage: mari chats get <id>");
        const row = await this.getRawById(getMeta("chats"), id);
        if (!row) throw missingRecord("chat", id, "mari chats list");
        const messageCount = (await this.rawRows("messages")).filter((m) => m.chatId === id).length;
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: { ...parseRow("chats", row), messageCount },
        };
      }
      case "messages": {
        const chatId = parsed.positionals[0];
        if (!chatId) {
          throw new Error(
            "Usage: mari chats messages <chat-id> [--last <n> | --after-post <n>] [--limit <n>] [--offset <n>] [--tail]",
          );
        }
        const limitFlag = flagString(flags, "limit");
        const limit = limitFlag !== undefined ? normalizeLimit(limitFlag, 20, 200) : null;
        const offset = normalizeOffset(flagString(flags, "offset"));
        const tail = hasFlag(flags, "tail");
        const last = parseChatRangeInteger(flagString(flags, "last"), "last", { minimum: 1, maximum: 200 });
        const afterPost = parseChatRangeInteger(flagString(flags, "after-post"), "after-post", {
          minimum: 0,
          maximum: Number.MAX_SAFE_INTEGER,
        });
        if (last !== null && afterPost !== null) throw new Error("Use either --last or --after-post, not both");
        if (afterPost !== null && tail) throw new Error("--after-post cannot be combined with --tail");
        let messages = (await this.rawRows("messages")).filter((m) => m.chatId === chatId);
        messages.sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));
        const numberedMessages = messages.map((message, index) => ({ message, postNumber: index + 1 }));
        let selectedMessages: typeof numberedMessages;
        if (last !== null || afterPost !== null) {
          const scopedMessages = last !== null ? numberedMessages.slice(-last) : numberedMessages.slice(afterPost ?? 0);
          if (tail) {
            const offsetMessages =
              offset > 0 ? scopedMessages.slice(0, Math.max(0, scopedMessages.length - offset)) : scopedMessages;
            selectedMessages = limit !== null ? offsetMessages.slice(-limit) : offsetMessages;
          } else {
            selectedMessages = scopedMessages.slice(offset, limit !== null ? offset + limit : undefined);
          }
        } else if (tail) {
          const offsetMessages =
            offset > 0 ? numberedMessages.slice(0, Math.max(0, numberedMessages.length - offset)) : numberedMessages;
          selectedMessages = limit !== null ? offsetMessages.slice(-limit) : offsetMessages;
        } else {
          selectedMessages = numberedMessages.slice(offset, limit !== null ? offset + limit : undefined);
        }
        const result = selectedMessages.map(({ message, postNumber }) => ({
          postNumber,
          id: message.id,
          role: message.role,
          characterId: message.characterId ?? null,
          content: typeof message.content === "string" ? message.content : "",
          createdAt: message.createdAt,
        }));
        return { ok: true, mode: "read", command: context.command, output: result };
      }
      case "search": {
        const query = parsed.positionals[0];
        if (!query) throw new Error("Usage: mari chats search <query>");
        const needle = query.toLowerCase();
        const limit = normalizeLimit(flagString(flags, "limit"), 20, 200);
        const rows = (await this.rawRows("chats"))
          .filter((row) => matchesSearchQuery(row, needle))
          .slice(0, limit)
          .map(summarizeChatRow);
        return { ok: true, mode: "read", command: context.command, output: rows };
      }
      default:
        return { ok: false, mode: "read", command: context.command, error: this.chatsHelpText() };
    }
  }

  private async executeChatAction(
    sub: string,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    // L5: a repair write, not a read — handled on its own path (chat storage's addSwipe +
    // a bespoke Keep/Restore review), never through the read-only CLI commands below.
    if (sub === "updatemessage") return this.executeChatUpdateMessage(args, context);
    // R3: the reply checkup for Professor Mari — numbers and names only, never message text.
    if (sub === "diagnose") return this.executeChatDiagnose(args, context);
    // #10220: where the chat's connection, preset and generation parameters come from.
    if (sub === "effective") return this.executeChatEffective(args, context);
    // #7289: nanoid ids start with "--" about 1 in 4096, so values must never read as flags:
    // flag values ride `--flag=value` and positionals go after the `--` end-of-options marker.
    const argv = [sub];
    const positionals: string[] = [];
    const fieldRead = Boolean(firstString(args, ["field"]));
    const addFlag = (flag: string, value: unknown) => {
      if (value === undefined || value === null || value === "") return;
      argv.push(`--${flag}=${String(value)}`);
    };

    if (sub === "list") {
      addFlag("limit", firstNumber(args, ["limit"]));
      addFlag("offset", firstNumber(args, ["offset"]));
      addFlag("character", firstString(args, ["characterId", "character_id"]));
    } else if (sub === "get") {
      positionals.push(requiredString(args, ["chatId", "chat_id", "id"], "chat id"));
    } else if (sub === "messages") {
      positionals.push(requiredString(args, ["chatId", "chat_id", "id"], "chat id"));
      addFlag("last", firstNumber(args, ["last"]));
      addFlag("after-post", firstNumber(args, ["afterPost", "after_post"]));
      const tail = firstBoolean(args, ["tail"]) === true;
      if (fieldRead && tail) {
        addFlag("limit", 1);
      } else if (!fieldRead) {
        addFlag("limit", firstNumber(args, ["limit"]));
        addFlag("offset", firstNumber(args, ["offset"]));
      }
      if (tail) argv.push("--tail");
    } else if (sub === "search") {
      positionals.push(requiredString(args, ["query"], "chat search query"));
      addFlag("limit", firstNumber(args, ["limit"]));
    }

    const result = await this.executeChatsCommand([...argv, "--", ...positionals], context);
    if (sub !== "messages" || !result.ok || !Array.isArray(result.output)) return result;
    return {
      ...result,
      output: {
        messages: result.output,
        returned: result.output.length,
        offset: fieldRead ? 0 : normalizeOffset(firstNumber(args, ["offset"])),
      },
    };
  }

  /**
   * L5: repair an assistant/narrator reply without destroying the original. Reuses chat
   * storage's addSwipe (messages.ts / message_swipes.ts stay untouched as rows; addSwipe only
   * inserts a new swipe row and, when not silent, flips the message's activeSwipeIndex to it —
   * see chats.storage.ts `addSwipe`), so the old reply is always still there as another swipe.
   * Always produces a change card with Undo (slice 87: every mode keeps a restore copy).
   */
  private async executeChatUpdateMessage(
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    // #9151: every other action takes its fields inside a "patch" or "data" carrier, so a caller who
    // learned that shape nested the repaired reply there and this read saw no content at all. Read the
    // same carriers here; a top-level field still wins, so neither shape is guessed at.
    const fields = actionDataWithTopLevel(
      args,
      ["patch", "data"],
      ["chatId", "chat_id", "messageId", "message_id", "id", "content", "reason", "apply"],
    );
    const chatId = requiredString(fields, ["chatId", "chat_id"], "chat id");
    const requestedMessageId = requiredString(fields, ["messageId", "message_id", "id"], "message id");
    // Validate against the trimmed form, but store the reply as given — unlike requiredString's
    // trim-before-return, a fixed reply's own leading/trailing whitespace is content, not noise.
    const rawContent = typeof fields.content === "string" ? fields.content : "";
    if (!rawContent.trim()) throw new Error("chat.updateMessage needs non-empty content for the fixed reply.");
    const content = rawContent;
    const reason = firstString(fields, ["reason"]) ?? null;
    const apply = firstBoolean(fields, ["apply"]) === true;

    const chatsStorage = createChatsStorage(this.db);
    const chat = await chatsStorage.getById(chatId);
    if (!chat) throw missingRecord("chat", chatId, "chat.list");
    if (chat.mode === "game") {
      throw new Error("chat.updateMessage only fixes replies in non-game chats; a game chat's turns are out of scope.");
    }
    // A message-search row id `message:<chatId>:<n>` holds a post number (the `chats messages`
    // numbering), not a message id; resolve it here instead of teaching Mari a lookup.
    let messageId = requestedMessageId;
    const post = /^message:(.+):(\d+)$/u.exec(requestedMessageId);
    if (post && post[1] === chatId) {
      const rows = (await this.rawRows("messages")).filter((m) => m.chatId === chatId);
      rows.sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));
      const row = rows[Number(post[2]) - 1];
      if (row?.id) messageId = String(row.id);
    }
    const message = await chatsStorage.getMessage(messageId);
    if (!message || message.chatId !== chatId) {
      throw missingRecord("message", requestedMessageId, `chat.messages with chatId ${chatId}`);
    }
    if (message.role !== "assistant" && message.role !== "narrator") {
      throw new Error("chat.updateMessage can only fix an assistant or narrator reply, not a user message.");
    }

    const previousIndex = message.activeSwipeIndex ?? 0;
    const previousContent = message.content;

    // L6: chatId/chatName ride along unchanged on both sides (so they never show as a field change)
    // for the review card's "Reply · <chat name>" title and the open chat's messages refresh on Keep.
    const label = { chatId, chatName: chat.name };
    const change: PlanChange = {
      table: "messages",
      id: messageId,
      action: "update",
      before: { ...label, content: previousContent },
      after: { ...label, content },
      apply,
    };
    const plan: Plan = {
      changes: [change],
      validation: { status: "passed", errors: [], notices: [], infos: [] },
      summary: {
        matchedRows: 1,
        affectedRows: 1,
        insertedRows: 0,
        updatedRows: 1,
        replacedRows: 0,
        deletedRows: 0,
        affectedTables: { messages: 1 },
        preview: [change],
        truncated: false,
      },
      operationHash: newId(),
      reason,
      request: {
        kind: "patch",
        table: "messages",
        id: messageId,
        apply,
        cascade: false,
        reason,
        cwd: context.cwd,
      },
    };

    if (!apply) {
      // Mirrors executeMutation's dry-run branch: no addSwipe, no review, no history beyond the preview.
      await this.recordHistory({
        plan,
        command: context.command,
        sessionId: context.sessionId,
        status: "dry-run",
        journalPath: null,
      });
      return {
        ok: true,
        mode: "dry-run",
        command: context.command,
        summary: plan.summary,
        validation: plan.validation,
        approval: { status: "not_required", operationHash: plan.operationHash },
      };
    }

    const createdSwipe = await chatsStorage.addSwipe(messageId, content, false);
    plan.chatSwipeFix = { messageId, previousIndex, newIndex: createdSwipe.index };

    const history = await this.recordHistory({
      plan,
      command: context.command,
      sessionId: context.sessionId,
      status: "approved",
      journalPath: null,
    });
    const review = await this.createAppliedReview(plan, context.command, context.sessionId, null, history.id);
    return {
      ok: true,
      mode: "apply",
      command: context.command,
      summary: plan.summary,
      validation: plan.validation,
      approval: { status: "pending", id: review.id, operationHash: plan.operationHash, expiresAt: review.expiresAt },
    };
  }

  /**
   * R3: Professor Mari's read on the reply checkup (R2's `diagnoseReply`). Returns findings,
   * the generation's raw numbers, attached lorebook budgets and the active preset's name and
   * sampler keys — never the message's own text, per R22. `messageId` omitted means the chat's
   * newest assistant/narrator reply (same lookup `ChatArea.tsx` uses for the quiet checkup line).
   */
  private async executeChatDiagnose(
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const chatId = requiredString(args, ["chatId", "chat_id"], "chat id");
    const chatsStorage = createChatsStorage(this.db);
    const chat = await chatsStorage.getById(chatId);
    if (!chat)
      return {
        ok: false,
        mode: "read",
        command: context.command,
        error: missingRecord("chat", chatId, "chat.list").message,
      };

    const messageArg = firstString(args, ["messageId", "message_id"]);
    // Models write "last" for "the newest reply"; that is the default anyway.
    const requestedMessageId = messageArg && !/^(last|latest|newest)$/iu.test(messageArg) ? messageArg : undefined;
    let message = requestedMessageId ? await chatsStorage.getMessage(requestedMessageId) : null;
    if (requestedMessageId && (!message || message.chatId !== chatId)) {
      return {
        ok: false,
        mode: "read",
        command: context.command,
        error: missingRecord("message", requestedMessageId, `chat.messages with chatId ${chatId}`).message,
      };
    }
    if (!message) {
      const messages = await chatsStorage.listMessages(chatId);
      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i]!.role === "assistant" || messages[i]!.role === "narrator") {
          message = messages[i]!;
          break;
        }
      }
    }
    if (!message) {
      return { ok: true, mode: "read", command: context.command, output: { chatId, messageId: null, findings: [] } };
    }

    const extra = parseJsonMaybe(message.extra) as ReplyCheckupInput["message"]["extra"];

    let character: { id: string; data: Partial<CharacterData> } | null = null;
    if (message.characterId) {
      const row = await createCharactersStorage(this.db).getById(message.characterId);
      if (row) character = { id: message.characterId, data: parseJsonMaybe(row.data) as Partial<CharacterData> };
    }

    const findings = diagnoseReply({
      message: { content: message.content ?? "", extra },
      connectionId: chat.connectionId ?? null,
      character,
    });

    const info = extra?.generationInfo ?? null;
    const fit = info?.contextFit ?? null;

    const { currentBookIds } = await loadLorebookIncludes(this.db, chatId);
    const lorebooksStorage = createLorebooksStorage(this.db);
    const lorebookRows = await Promise.all(currentBookIds.map((id) => lorebooksStorage.getById(id)));
    const lorebooks = lorebookRows
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .map((row) => ({
        name: (row as unknown as Lorebook).name,
        "Token Budget": (row as unknown as Lorebook).tokenBudget,
      }));

    const connection = await readChatConnection(this.db, chat);
    const found = await findGenerationPromptPreset(createPromptsStorage(this.db), {
      chatMode: chat.mode,
      chatPromptPresetId: chat.promptPresetId,
      connectionPromptPresetId: connection?.promptPresetId ?? null,
    });
    let preset: { name: string; sends: string[] } | null = null;
    if (found) {
      const parameters = parseJsonMaybe(found.preset.parameters);
      const enabledParameters =
        parameters && typeof parameters === "object" && !Array.isArray(parameters)
          ? ((parameters as Row).enabledParameters as Record<string, boolean> | undefined)
          : undefined;
      const sends = GENERATION_PARAMETER_SEND_KEYS.filter((key) => enabledParameters?.[key] !== false).map(
        (key) => GENERATION_PARAMETER_LABELS[key],
      );
      preset = { name: found.preset.name, sends };
    }

    return {
      ok: true,
      mode: "read",
      command: context.command,
      output: {
        chatId,
        messageId: message.id,
        // No `values`/`link`: their numbers are in `text`, and their keys and section ids are not words to repeat.
        findings: findings.map((finding) => ({
          code: finding.code,
          text: finding.text,
          fix: REPLY_CHECKUP_FIXES[finding.code] ?? DEFAULT_CHECKUP_FIX,
        })),
        // Keys are the on-screen words (labels where a setting exists), never internal field names: Mari repeats
        // what she reads, and users saw `maxTokens`/`finishReason` in her answers.
        reply: {
          "Prompt tokens": info?.tokensContext ?? null,
          "Max Context Window": info?.maxContext ?? null,
          ended: describeReplyEnd(info?.finishReason),
          "Reply tokens": info?.tokensCompletion ?? null,
          ...(fit
            ? {
                "Older messages not sent": fit.droppedHistory,
                "Prompt budget": fit.inputBudget,
                "Max Output Tokens": fit.replyBudgetTo,
                ...(fit.replyBudgetTo < fit.replyBudgetFrom
                  ? { "Max Output Tokens before the cut": fit.replyBudgetFrom }
                  : {}),
              }
            : {}),
        },
        lorebooks,
        preset,
      },
    };
  }

  /**
   * #10220: the chat's connection, preset and generation parameters, each with the layer it comes from. The parameters
   * are the Effective line's resolver (`POST /generate/parameters`) run on the connection the reply uses, so her answer
   * matches generation. A read: it stages and writes nothing.
   */
  private async executeChatEffective(
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const chatId = requiredString(args, ["chatId", "chat_id", "id"], "chat id");
    const chat = await createChatsStorage(this.db).getById(chatId);
    if (!chat) {
      return {
        ok: false,
        mode: "read",
        command: context.command,
        error: missingRecord("chat", chatId, "chat.list").message,
      };
    }
    const read = (output: Row): MariDbCommandResult => ({
      ok: true,
      mode: "read",
      command: context.command,
      output: { chatId, chatName: chat.name, mode: chat.mode, ...output },
    });
    const presets = createPromptsStorage(this.db);
    const presetOf = (found: Awaited<ReturnType<typeof findGenerationPromptPreset>>) =>
      found ? { id: found.preset.id, name: found.preset.name, source: found.source } : null;
    const chatOnlyPreset = async () =>
      presetOf(
        await findGenerationPromptPreset(presets, { chatMode: chat.mode, chatPromptPresetId: chat.promptPresetId }),
      );
    if (chat.connectionId === "random") {
      return read({
        connection: { source: "shuffle" },
        preset: await chatOnlyPreset(),
        parameters: null,
        note: "Shuffle picks a connection for each reply, so the connection, its parameters and, in roleplay, a preset set on that connection are not fixed.",
      });
    }
    // Generation's own resolver: the chat's connection with its model pick, else the Main default, or the stand-in a
    // reply uses when that connection is gone or blocked or the deleted-model sweep cleared it (the Main default, else
    // Main's "If it fails" model). The notice generation shows the user becomes the note here.
    const connections = createConnectionsStorage(this.db);
    const deletedModel = readChatDeletedModel(chat);
    let notice = null as GenerationFallbackNotice | null;
    const connection = await resolveChatConnectionOrFallback(
      connections,
      chat.connectionId || null,
      (sent) => {
        notice = sent;
      },
      readChatModelOverride(chat),
      readChatFollowsMain(chat),
      deletedModel,
    );
    const lost = (reason: string, connectionId: string | null | undefined, name: string | null | undefined) => {
      const what = connectionId
        ? `The chat's connection ${JSON.stringify(connectionId)}`
        : `The chat's model ${JSON.stringify(name)}`;
      return `${what} ${reason === "deleted" ? "no longer exists" : `is unavailable (${reason})`}`;
    };
    if (!connection) {
      const reason =
        (chat.connectionId ? (await connections.unavailableReason(chat.connectionId))?.reason : null) ??
        (deletedModel ? "deleted" : null);
      return read({
        connection: null,
        preset: await chatOnlyPreset(),
        parameters: null,
        note: reason
          ? `${lost(reason, chat.connectionId, deletedModel)}, and no default or "If it fails" connection can answer.`
          : "The chat has no connection and no default connection is set.",
      });
    }
    const source = !notice
      ? chat.connectionId
        ? "chat"
        : "default"
      : notice.reason === "deleted" && connection.id === (await connections.getDefault())?.id
        ? "default"
        : "fallback";
    // The preview reads the connection the reply uses, so a chat's own model pick drops the saved connection's
    // preset, parameters and Max Tokens, as in generation. The built-in model has no saved settings to preview.
    const previewed =
      connection.id === LOCAL_SIDECAR_CONNECTION_ID
        ? null
        : await previewGenerationParameters(this.db, { connectionId: connection.id, chatId }, connection);
    const notes = [
      notice?.reason &&
        `${lost(notice.reason, notice.unavailableConnectionId, notice.unavailableName)}, so replies use this one.`,
      !previewed?.preview && "Parameters are not previewed for the built-in model.",
    ].filter(Boolean);
    return read({
      connection: {
        id: connection.id,
        name: connection.name,
        provider: connection.provider,
        model: connection.model,
        source,
        // The chat's own model pick runs on its connection's key.
        ...(!notice && readChatModelOverride(chat) ? { modelSource: "chat" } : {}),
      },
      // The preset the parameters were read with, so a "preset" source names it.
      preset: previewed?.preview ? presetOf(previewed.preset) : await chatOnlyPreset(),
      parameters: previewed?.preview?.parameters ?? null,
      ...(notes.length ? { note: notes.join(" ") } : {}),
    });
  }

  private async executeThemeCommand(
    args: string[],
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const sub = args[0];
    const rest = args.slice(1);
    const parsed = parseArgs(rest);
    const flags = parsed.flags;
    if (!sub || sub === "help" || sub === "--help" || sub === "-h" || hasFlag(flags, "help")) {
      return { ok: true, mode: "read", command: context.command, output: this.themeHelpText() };
    }

    switch (sub) {
      case "list": {
        const activeOnly = hasFlag(flags, "active");
        const limit = normalizeLimit(flagString(flags, "limit"), 50, 1000);
        const rows = (await this.rawRows(THEME_TABLE))
          .filter((row) => !activeOnly || row.isActive === THEME_ACTIVE_TRUE)
          .sort((a, b) => String(b.updatedAt ?? "").localeCompare(String(a.updatedAt ?? "")));
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: rows.slice(0, limit).map(summarizeThemeRow),
        };
      }
      case "active": {
        const row =
          (await this.rawRows(THEME_TABLE)).find((candidate) => candidate.isActive === THEME_ACTIVE_TRUE) ?? null;
        return { ok: true, mode: "read", command: context.command, output: row ? parseThemeRow(row) : null };
      }
      case "get": {
        const id = parsed.positionals[0];
        if (!id) throw new Error("Usage: mari themes get <id>");
        const row = await this.getRawById(getMeta(THEME_TABLE), id);
        return { ok: Boolean(row), mode: "read", command: context.command, output: row ? parseThemeRow(row) : null };
      }
      case "create": {
        const name = flagString(flags, "name")?.trim();
        if (!name)
          throw new Error(
            "Usage: mari themes create --name <name> (--css <css> | --css-file <path>) [--activate] [--apply]",
          );
        const css = await parseCssInput(flags, context.cwd);
        const request: ParsedMutationRequest = {
          kind: "theme-create",
          table: THEME_TABLE,
          id: flagString(flags, "id") ?? newId(),
          name,
          css,
          installedAt: flagString(flags, "installed-at") ?? now(),
          activate: hasFlag(flags, "activate") || hasFlag(flags, "active"),
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "update": {
        const id = parsed.positionals[0];
        if (!id)
          throw new Error("Usage: mari themes update <id> [--name <name>] [--css <css> | --css-file <path>] [--apply]");
        const hasCssInput = flags.has("css") || flags.has("css-file") || flags.has("file");
        const name = flagString(flags, "name")?.trim();
        const css = hasCssInput ? await parseCssInput(flags, context.cwd) : undefined;
        if (name === undefined && css === undefined) throw new Error("Theme update needs --name, --css, or --css-file");
        const request: ParsedMutationRequest = {
          kind: "theme-update",
          table: THEME_TABLE,
          id,
          name,
          css,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "set-active": {
        const rawId = parsed.positionals[0];
        if (!rawId) throw new Error("Usage: mari themes set-active <id|none> [--apply]");
        const id = ["default", "none", "null", "off"].includes(rawId.toLowerCase()) ? undefined : rawId;
        const request: ParsedMutationRequest = {
          kind: "theme-set-active",
          table: THEME_TABLE,
          id,
          apply: hasFlag(flags, "apply"),
          cascade: false,
          reason: flagString(flags, "reason") ?? null,
          cwd: context.cwd,
        };
        return this.executeMutation(request, context.command, context.sessionId);
      }
      case "help":
        return { ok: true, mode: "read", command: context.command, output: this.themeHelpText() };
      default:
        return { ok: false, mode: "read", command: context.command, error: this.themeHelpText() };
    }
  }

  private async executeDbCommand(
    args: string[],
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const sub = args[0];
    const rest = args.slice(1);
    // Row IDs may start with --. Only actual options are flags; exact option-name
    // collisions can be passed after the standard -- end-of-options marker.
    const parsed = parseArgs(rest, DB_VALUE_FLAGS, DB_BOOLEAN_FLAGS);
    if (!sub || sub === "help" || sub === "--help" || sub === "-h" || hasFlag(parsed.flags, "help")) {
      return { ok: true, mode: "read", command: context.command, output: this.helpText() };
    }
    switch (sub) {
      case "status":
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: { status: "ok", dataDir: getFileStorageDir(), tables: FILE_BACKED_TABLES.length },
        };
      case "tables":
        return { ok: true, mode: "read", command: context.command, output: [...FILE_BACKED_TABLES] };
      case "schema": {
        const table = parsed.positionals[0];
        if (!table) throw new Error("Usage: mari db schema <table>");
        const meta = getMeta(table);
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: {
            table,
            primaryKey: meta.primaryKey,
            columns: meta.columns.map((column) => ({
              key: column.key,
              dbName: column.dbName,
              primary: column.primary,
              notNull: column.notNull,
              jsonEncoded: jsonColumnSet(table).has(column.key),
            })),
          },
        };
      }
      case "counts": {
        const counts: Record<string, number> = {};
        for (const table of FILE_BACKED_TABLES) counts[table] = (await this.rawRows(table)).length;
        return { ok: true, mode: "read", command: context.command, output: counts };
      }
      case "data-dir":
        return { ok: true, mode: "read", command: context.command, output: getFileStorageDir() };
      case "now":
        return { ok: true, mode: "read", command: context.command, output: now() };
      case "new-id":
        return { ok: true, mode: "read", command: context.command, output: newId() };
      case "list":
        return this.listRows(parsed.positionals[0], context.command, parsed.flags);
      case "get":
        return this.getRow(parsed.positionals[0], parsed.positionals[1], context.command, parsed.flags);
      case "select":
        return this.selectRows(parsed.positionals[0], context.command, parsed.flags);
      case "search":
        return this.searchRows(parsed.positionals[0], parsed.positionals[1], context.command, parsed.flags);
      case "validate": {
        const result = await this.validate(flagString(parsed.flags, "table") ?? null);
        return {
          ok: result.status === "passed",
          mode: "read",
          command: context.command,
          validation: result,
          output: result,
        };
      }
      case "insert":
      case "patch":
      case "replace":
      case "delete":
      case "transform": {
        const request = await this.parseMutation(sub, parsed.positionals, parsed.flags, context.cwd);
        return this.executeMutation(request, context.command, context.sessionId);
      }
      default:
        return { ok: false, mode: "read", command: context.command, error: this.helpText() };
    }
  }

  private async listRows(
    table: string | undefined,
    command: string,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    if (!table) throw new Error("Usage: mari db list <table>");
    const rows = (await this.rawRows(table)).map((row) => (hasFlag(flags, "parsed") ? parseRow(table, row) : row));
    const limit = normalizeLimit(flagString(flags, "limit"), 50, 1000);
    const offset = normalizeOffset(flagString(flags, "offset"));
    return { ok: true, mode: "read", command, output: rows.slice(offset, offset + limit) };
  }

  private async getRow(
    table: string | undefined,
    id: string | undefined,
    command: string,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    if (!table || !id) throw new Error("Usage: mari db get <table> <id>");
    const meta = getMeta(table);
    const row = await this.getRawById(meta, id);
    return {
      ok: Boolean(row),
      mode: "read",
      command,
      output: row && hasFlag(flags, "parsed") ? parseRow(table, row) : row,
    };
  }

  private async selectRows(
    table: string | undefined,
    command: string,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    if (!table) throw new Error("Usage: mari db select <table> --where <expr>");
    const predicate = createMariWherePredicate(flagString(flags, "where"));
    const rows = (await this.rawRows(table)).map((row) => parseRow(table, row)).filter(predicate);
    const limit = normalizeLimit(flagString(flags, "limit"), 100, 5000);
    return { ok: true, mode: "read", command, output: rows.slice(0, limit) };
  }

  private async searchRows(
    tableArg: string | undefined,
    query: string | undefined,
    command: string,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    if (!tableArg || !query) throw new Error("Usage: mari db search <table|all> <query>");
    const needle = query.toLowerCase();
    const tables = tableArg === "all" ? [...FILE_BACKED_TABLES] : [tableArg];
    const results: Array<{ table: string; row: Row }> = [];
    const limit = normalizeLimit(flagString(flags, "limit"), 50, 1000);
    for (const table of tables) {
      getMeta(table);
      for (const raw of await this.rawRows(table)) {
        const row = parseRow(table, raw);
        if (matchesSearchQuery(row, needle)) results.push({ table, row });
        if (results.length >= limit) return { ok: true, mode: "read", command, output: results };
      }
    }
    return { ok: true, mode: "read", command, output: results };
  }

  private async parseMutation(
    kind: ParsedMutationRequest["kind"],
    positionals: string[],
    flags: Map<string, string | boolean>,
    cwd?: string,
  ): Promise<ParsedMutationRequest> {
    const apply = hasFlag(flags, "apply");
    const cascade = hasFlag(flags, "cascade");
    const reason = flagString(flags, "reason") ?? null;
    // L5: a raw mari db write can insert/patch/replace/delete a messages or message_swipes row
    // directly, which skips chat storage's addSwipe/setActiveSwipe entirely (no new swipe, no
    // memory-chunk invalidation, no inventory-telling bookkeeping) and can destroy the row chat.
    // updateMessage exists to repair non-destructively. Refuse it here, before any plan is built.
    guardRawMessageTableWrite(positionals[0]);
    if (kind === "insert") {
      const table = positionals[0];
      if (!table) throw new Error("Usage: mari db insert <table> (--json '<row-json>' | --json-file <path>) [--apply]");
      return { kind, table, row: await parseJsonInput(flags, cwd), apply, cascade, reason, cwd };
    }
    if (kind === "patch") {
      const [table, id] = positionals;
      if (!table || !id)
        throw new Error(
          "Usage: mari db patch <table> <id> (--json '<partial-row-json>' | --json-file <path>) [--apply]",
        );
      return { kind, table, id, patch: await parseJsonInput(flags, cwd), apply, cascade, reason, cwd };
    }
    if (kind === "replace") {
      const [table, id] = positionals;
      if (!table || !id)
        throw new Error(
          "Usage: mari db replace <table> <id> (--json '<full-row-json>' | --json-file <path>) [--apply]",
        );
      return { kind, table, id, row: await parseJsonInput(flags, cwd), apply, cascade, reason, cwd };
    }
    if (kind === "delete") {
      const table = positionals[0];
      if (!table) throw new Error("Usage: mari db delete <table> <id>|--where <expr> [--cascade] [--apply]");
      const id = positionals[1];
      const where = flagString(flags, "where");
      if (!id && !where) throw new Error("Delete requires an id or an explicit --where expression");
      return { kind, table, id, where, apply, cascade, reason, cwd };
    }
    const [table, scriptPath] = positionals;
    if (!table || !scriptPath)
      throw new Error("Usage: mari db transform <table|all> <script.mjs> [--dry-run] [--apply]");
    return { kind, table, scriptPath, apply, cascade: true, reason, cwd };
  }

  private async captureDeletedLorebookEmbeddings(changes: PlanChange[]): Promise<void> {
    for (const change of changes) {
      if (!change.apply || change.table !== "lorebooks" || change.action !== "delete") continue;
      change.embeddedCharacterId = (await resolveEmbeddedCharacterId(this.db, change.id)) ?? undefined;
    }
  }

  // #4927/#4932: keep an embedded character's data.character_book in sync after Mari mutates a lorebook
  // through the generic mutation path — which, unlike the HTTP routes, never called the sync, so
  // add/update/delete of an embedded lorebook's entries left the derived copy stale. Safe for
  // standalone lorebooks: syncCharacterBookFromLorebook no-ops when the lorebook isn't embedded, and
  // swallows its own errors, so a sync failure never breaks the mutation.
  private async syncAffectedCharacterBooks(changes: PlanChange[]): Promise<CharacterBookSyncOutcome[]> {
    const lorebookIds = new Set<string>();
    const outcomes: CharacterBookSyncOutcome[] = [];
    const collect = (value: unknown) => {
      if (typeof value === "string" && value) lorebookIds.add(value);
    };
    for (const change of changes) {
      if (!change.apply) continue;
      if (change.table === "lorebook_entries") {
        // Collect BOTH sides: an entry reparented between lorebooks (a raw patch of its
        // lorebookId) leaves its former lorebook stale too, not just the destination.
        collect(change.before?.lorebookId);
        collect(change.after?.lorebookId);
      } else if (change.table === "lorebooks" && change.id) {
        if (change.action === "delete") {
          if (!change.embeddedCharacterId) continue;
          const restored = await this.getRawById(getMeta("lorebooks"), change.id);
          if (restored) {
            try {
              await embedLorebookIntoCharacter(this.db, change.embeddedCharacterId, change.id);
            } catch (err) {
              logger.error(err, "[mari-db] failed to restore embedded lorebook %s", change.id);
              // #5793: the derived write could not be confirmed - the
              // read-back must not report "verified" over it.
              outcomes.push({
                status: "failed",
                lorebookId: change.id,
                error: err instanceof Error ? err.message : String(err),
              });
            }
          } else {
            await clearCharacterEmbeddedLorebook(this.db, change.embeddedCharacterId, change.id);
          }
        } else {
          collect(change.id);
        }
      }
    }
    for (const lorebookId of lorebookIds) {
      outcomes.push(await syncCharacterBookFromLorebook(this.db, lorebookId));
    }
    return outcomes;
  }

  private async executeMutation(
    request: ParsedMutationRequest,
    command: string,
    sessionId: string,
  ): Promise<MariDbCommandResult> {
    const planTimestamp = now();
    const storedCommand = commandForStorage(request, command);
    const plan = await this.planMutation(request, storedCommand, planTimestamp);
    if (plan.validation.status === "blocked") {
      await this.recordHistory({ plan, command: storedCommand, sessionId, status: "blocked", journalPath: null });
      return {
        ok: false,
        mode: request.apply ? "apply" : "dry-run",
        command,
        summary: plan.summary,
        validation: plan.validation,
        error: "Blocking validation failed",
      };
    }

    if (!request.apply) {
      await this.recordHistory({ plan, command: storedCommand, sessionId, status: "dry-run", journalPath: null });
      return {
        ok: true,
        mode: "dry-run",
        command,
        summary: plan.summary,
        validation: plan.validation,
        approval: { status: "not_required", operationHash: plan.operationHash },
      };
    }

    // #6842: a write that leaves every row exactly as it was, bar its timestamp, changes nothing.
    // It is not applied and gets no Keep/Restore card: an empty "No field changes" card can only
    // pile up. No summary, so Mari reads the plain message rather than "Applied and saved".
    if (plan.changes.length > 0 && plan.changes.every(isUnchangedRow)) {
      return {
        ok: true,
        mode: "apply",
        command,
        output: "No changes: every row already has these values, so nothing was written and no review card was made.",
        validation: plan.validation,
        approval: { status: "not_required", operationHash: plan.operationHash },
      };
    }

    try {
      await guardMariDecisionWrites(plan.changes);
      await this.captureDeletedLorebookEmbeddings(plan.changes);
      const journalPath = await this.applyPlan(plan, sessionId);
      const syncOutcomes = await this.syncAffectedCharacterBooks(plan.changes);
      const readBack = await this.buildReadBack(plan, syncOutcomes);
      const history = await this.recordHistory({
        plan,
        command: storedCommand,
        sessionId,
        status: "approved",
        journalPath,
      });
      const review = await this.createAppliedReview(plan, storedCommand, sessionId, journalPath, history.id);
      return {
        ok: true,
        mode: "apply",
        command,
        summary: plan.summary,
        readBack,
        validation: plan.validation,
        approval: { status: "pending", id: review.id, operationHash: plan.operationHash, expiresAt: review.expiresAt },
        journalPath,
      };
    } catch (err) {
      logger.error(err, "[mari-db] apply failed");
      await this.recordHistory({ plan, command: storedCommand, sessionId, status: "failed", journalPath: null });
      return {
        ok: false,
        mode: "apply",
        command,
        summary: plan.summary,
        validation: plan.validation,
        approval: { status: "not_required", operationHash: plan.operationHash },
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  private async planMutation(
    request: ParsedMutationRequest,
    command: string,
    timestamp: string = now(),
  ): Promise<Plan> {
    const issues: MariDbValidationIssue[] = [];
    const allocateId = createRequestIdAllocator(request);
    let changes: PlanChange[] = [];
    if (request.kind === "insert") changes = await this.planInsert(request, timestamp, allocateId);
    else if (request.kind === "patch") changes = await this.planPatch(request, timestamp);
    else if (request.kind === "replace") changes = await this.planReplace(request, timestamp);
    else if (request.kind === "delete") changes = await this.planDelete(request, issues);
    else if (request.kind === "theme-create") changes = await this.planThemeCreate(request, timestamp, issues);
    else if (request.kind === "theme-update") changes = await this.planThemeUpdate(request, timestamp, issues);
    else if (request.kind === "theme-set-active") changes = await this.planThemeSetActive(request, timestamp, issues);
    else if (request.kind === "character-move-folder") changes = await this.planCharacterMoveFolder(request, timestamp);
    else if (request.kind === "preset-section-delete") changes = await this.planPresetSectionDelete(request, timestamp);
    else if (request.kind === "preset-group-delete") changes = await this.planPresetGroupDelete(request, timestamp);
    else changes = await this.planTransform(request, timestamp, allocateId);

    // systemKey identifies Engine-owned presets. Apply this after every planner so raw writes and
    // transforms cannot bypass the structured preset-action boundary.
    protectPromptPresetSystemKeys(changes);

    // Agent Home widget definitions are edited by the user in Agent Editor or by
    // a verified package update. Mari's app_data and raw DB paths share this gate.
    const widgetDefinitions = (settings: unknown): unknown => {
      if (typeof settings !== "string") return undefined;
      try {
        return (JSON.parse(settings) as Record<string, unknown>).homeWidgets;
      } catch {
        return undefined;
      }
    };
    const deletedAgentIds = new Set(
      changes.filter((change) => change.table === "agent_configs" && !change.afterRaw).map((change) => change.id),
    );
    for (const change of changes) {
      const ownerDeleted =
        !change.afterRaw &&
        [...deletedAgentIds].some((agentId) => change.id.startsWith(`agent_home_widget:${agentId}:`));
      if (change.table === "app_settings" && change.id.startsWith("agent_home_widget:") && !ownerDeleted) {
        issues.push({
          level: "error",
          table: "app_settings",
          id: change.id,
          message: "Professor Mari cannot publish agent Home widget data. The owning agent must publish it.",
        });
      }
      if (change.table !== "agent_configs" || !change.afterRaw) continue;
      if (
        stableJson(widgetDefinitions(change.beforeRaw?.settings)) !==
        stableJson(widgetDefinitions(change.afterRaw.settings))
      ) {
        issues.push({
          level: "error",
          table: "agent_configs",
          id: change.id,
          message: "Professor Mari cannot change agent Home widgets. Edit them in Agent Editor.",
        });
      }
    }

    // #5725: the Permissions Mode governs Mari herself, so she must never be
    // able to rewrite it - by ANY path, including raw db mutations and
    // transforms (change-level, so every planner is covered). Only the user's
    // validated PUT route writes this row.
    const permissionsModeChanges = changes.filter(
      (change) => change.table === "app_settings" && change.id === MARI_PERMISSIONS_MODE_SETTINGS_KEY,
    );
    if (permissionsModeChanges.length > 0) {
      issues.push({
        level: "error",
        table: "app_settings",
        id: MARI_PERMISSIONS_MODE_SETTINGS_KEY,
        message: "The Permissions Mode can only be changed by the user, from the Mari panel or Settings.",
      });
    }
    // Same floor for the runtime she runs on: only the user's validated PUT route writes it.
    if (changes.some((change) => change.table === "app_settings" && change.id === MARI_RUNTIME_SETTINGS_KEY)) {
      issues.push({
        level: "error",
        table: "app_settings",
        id: MARI_RUNTIME_SETTINGS_KEY,
        message: "The Professor Mari runtime can only be changed by the user, from Settings.",
      });
    }
    // The handbook gate exists to hold her to the docs, so she must not be able to lift it.
    if (changes.some((change) => change.table === "app_settings" && change.id === MARI_SKILL_GATE_SETTINGS_KEY)) {
      issues.push({
        level: "error",
        table: "app_settings",
        id: MARI_SKILL_GATE_SETTINGS_KEY,
        message: "The handbook-first setting can only be changed by the user, from Settings.",
      });
    }
    // #6842: Professor Mari's own built-in card is Engine data. Startup rewrites it to the
    // shipped card, so an edit would vanish at the next start and its review could never be
    // restored. Change-level, like the floor above, so raw db commands are covered too.
    if (changes.some((change) => change.table === "characters" && change.id === PROFESSOR_MARI_ID)) {
      issues.push({
        level: "error",
        table: "characters",
        id: PROFESSOR_MARI_ID,
        message:
          "Professor Mari's own built-in card is managed by Marinara and reset on every start, so it cannot be edited or deleted.",
      });
    }
    // Same floor for the per-chat override: a chats-row write whose metadata
    // changes "mariPermissionsMode" is blocked (deleting a whole chat is not -
    // that removes the override legitimately).
    const chatModeMetadataValue = (raw: unknown): unknown => {
      if (typeof raw !== "string" || !raw) return undefined;
      try {
        return (JSON.parse(raw) as Record<string, unknown>).mariPermissionsMode;
      } catch {
        return undefined;
      }
    };
    for (const change of changes) {
      if (change.table !== "chats" || !change.afterRaw) continue;
      if (
        stableJson(parseJsonRecord(change.afterRaw.metadata)[MARI_DECISION_STATE_KEY]) !==
        stableJson(parseJsonRecord(change.beforeRaw?.metadata)[MARI_DECISION_STATE_KEY])
      ) {
        issues.push({
          level: "error",
          table: "chats",
          id: change.id,
          message:
            "Use decision.record in the active Mari chat for Decision interaction state; raw metadata cannot authorize authoring.",
        });
      }
      if (chatModeMetadataValue(change.afterRaw.metadata) !== chatModeMetadataValue(change.beforeRaw?.metadata)) {
        issues.push({
          level: "error",
          table: "chats",
          id: change.id,
          message:
            "The chat's Permissions Mode override can only be changed by the user, from the Mari panel or Settings.",
        });
      }
    }

    const personalExtensionChanges = changes.filter((change) => change.table === "installed_extensions");
    if (personalExtensionChanges.length > 0 && !request.personalExtensionDraftMutation) {
      issues.push({
        level: "error",
        table: "installed_extensions",
        message:
          "Professor Mari cannot mutate Personal Extensions through raw DB actions. Use personal_extension.create or personal_extension.update; only the user can approve execution in Settings > Addons.",
      });
    }
    if (request.personalExtensionDraftMutation) {
      for (const change of personalExtensionChanges) {
        const enabledEscalated = change.afterRaw?.enabled === "true" && change.beforeRaw?.enabled !== "true";
        const approvalEscalated =
          typeof change.afterRaw?.approvedHash === "string" &&
          change.afterRaw.approvedHash.length > 0 &&
          change.afterRaw.approvedHash !== change.beforeRaw?.approvedHash;
        if (enabledEscalated || approvalEscalated) {
          issues.push({
            level: "error",
            table: "installed_extensions",
            id: change.id,
            message: "Professor Mari can save Personal Extension drafts but cannot approve or enable them.",
          });
        }
      }
    }

    // Raw Mari DB commands are model-driven and apply before the user sees the
    // Keep/Restore review. Keep executable tool authoring available, but never
    // let that path arm a webhook/script or grant it hidden chat context. The
    // user can inspect and enable the saved draft in the privileged Tools UI.
    const encryptedWebhooks = new Map<string, string>();
    for (const change of changes.filter((candidate) => candidate.table === "custom_tools")) {
      const before = change.beforeRaw;
      const beforeWebhookUrl = before?.webhookUrl;
      if (typeof beforeWebhookUrl === "string") {
        before!.webhookUrl = encryptCustomToolWebhookUrl(beforeWebhookUrl);
        change.before = parseRow("custom_tools", before!);
      }

      const after = change.afterRaw;
      if (!after) continue;
      if (
        typeof after.webhookUrl === "string" &&
        after.webhookUrl &&
        !after.webhookUrl.startsWith(ENCRYPTED_WEBHOOK_PREFIX)
      ) {
        try {
          new URL(after.webhookUrl);
        } catch {
          issues.push({
            level: "error",
            table: "custom_tools",
            id: change.id,
            message: "Tool webhookUrl must be a valid URL",
          });
        }
      }
      const executable = after.executionType === "webhook" || after.executionType === "script";
      const executableDefinitionChanged =
        !before ||
        before.executionType !== after.executionType ||
        beforeWebhookUrl !== after.webhookUrl ||
        before.scriptBody !== after.scriptBody;
      const privilegeEscalated =
        (after.enabled === "true" && before?.enabled !== "true") ||
        (after.includeHiddenContext === "true" && before?.includeHiddenContext !== "true");
      if (executable && (executableDefinitionChanged || privilegeEscalated)) {
        after.enabled = "false";
        after.includeHiddenContext = "false";
        change.after = parseRow("custom_tools", after);
        issues.push({
          level: "notice",
          table: "custom_tools",
          id: change.id,
          message:
            "Executable tool changes are saved disabled without hidden context; review and enable them in Tools.",
        });
      }
      if (typeof after.webhookUrl === "string") {
        const originalWebhookUrl = after.webhookUrl;
        const encryptedWebhookUrl =
          encryptedWebhooks.get(originalWebhookUrl) ?? encryptCustomToolWebhookUrl(originalWebhookUrl);
        after.webhookUrl = encryptedWebhookUrl;
        if (encryptedWebhookUrl) encryptedWebhooks.set(originalWebhookUrl, encryptedWebhookUrl);
        change.after = parseRow("custom_tools", after);
      }
    }
    secureCustomToolRequestForStorage(request, encryptedWebhooks);

    // Memories (mari_instructions) are a normal file-backed table, so the generic raw path would
    // otherwise reach them and skip the length caps + enabled=0 forcing that only the instruction.*
    // builders enforce. Deny raw writes so every memory mutation goes through instruction.remember /
    // instruction.update / instruction.forget. Filters on change.table (not request.table) so a
    // transform-all that emits a mari_instructions change is caught too. Mirrors installed_extensions.
    const instructionChanges = changes.filter((change) => change.table === "mari_instructions");
    if (instructionChanges.length > 0 && !request.instructionMutation) {
      issues.push({
        level: "error",
        table: "mari_instructions",
        message:
          "Professor Mari cannot mutate memories through raw DB actions. Use instruction.remember, instruction.update, or instruction.forget so length limits and flag rules apply.",
      });
    }

    // Models, Connections and the speech server settings keep a stored key next to the address it is sent to.
    // Raw writes apply before the Keep/Restore review, so an edited address could receive the key before the user
    // sees the change, without the checks the Connections editor and profile import make. Mari has no actions for
    // them, so deny every change (change-level, so transforms are covered too).
    const credentialChange = changes.find(
      (change) =>
        change.table === "api_connections" ||
        change.table === "connection_accounts" ||
        (change.table === "app_settings" &&
          (change.id === TTS_SETTINGS_KEY || change.id === SPEECH_TO_TEXT_SETTINGS_KEY)),
    );
    if (credentialChange) {
      issues.push({
        level: "error",
        table: credentialChange.table,
        id: credentialChange.id,
        message:
          "Professor Mari cannot change Models, Connections or the speech server settings, because they hold stored keys. The user edits them in Connections and Settings.",
      });
    }
    // Push notifications send reply excerpts to the ntfy server the row names, from then on, so the same applies.
    const pushChange = changes.find(
      (change) => change.table === "app_settings" && change.id === PUSH_NOTIFICATION_SETTINGS_KEY,
    );
    if (pushChange) {
      issues.push({
        level: "error",
        table: pushChange.table,
        id: pushChange.id,
        message:
          "Professor Mari cannot change push notifications, because they send chat text to an outside server. The user sets them up in Settings → General → Notifications.",
      });
    }
    // Same reason for the chat settings that send chat text to an address outside the app, hold its key, or
    // name a folder on the server device (CHAT_METADATA_LOCAL_DESTINATION_KEYS). They live where profile import
    // strips them: chat metadata, a settings profile's metadata and the translator defaults for new chats. Per key,
    // so her other chat-settings edits still apply; clearing one is allowed, since that sends nothing. The Music DJ's
    // default and character folders sit in its agent settings and get the same check (#8901).
    const localDestinations = (change: PlanChange, row: Row | null | undefined): Row => {
      if (!row) return {};
      if (change.table === "chats") return parseJsonRecord(row.metadata);
      if (change.table === "chat_presets") return parseJsonRecord(parseJsonRecord(row.settings).metadata);
      if (change.table === "app_settings" && change.id === TRANSLATOR_DEFAULTS_SETTINGS_KEY) {
        return parseJsonRecord(row.value);
      }
      return {};
    };
    // Mari reads saved secrets as the mask. Writing a row back with the mask keeps the saved value, so her other
    // changes to the row still apply and the check below sees no new key.
    for (const change of changes) {
      if (!change.afterRaw) continue;
      const column =
        change.table === "chats"
          ? "metadata"
          : change.table === "chat_presets"
            ? "settings"
            : change.table === "app_settings" && change.id === TRANSLATOR_DEFAULTS_SETTINGS_KEY
              ? "value"
              : null;
      if (!column) continue;
      const root = parseJsonRecord(change.afterRaw[column]);
      const holder = change.table === "chat_presets" ? root.metadata : root;
      if (!isRecord(holder) || !hasChatMetadataSecretMask(holder)) continue;
      resolveChatMetadataSecretPlaceholders(holder, localDestinations(change, change.beforeRaw));
      change.afterRaw = {
        ...change.afterRaw,
        [column]: typeof change.afterRaw[column] === "string" ? JSON.stringify(root) : root,
      };
      change.after = parseRow(change.table, change.afterRaw);
    }
    for (const change of changes) {
      const after = localDestinations(change, change.afterRaw);
      const before = localDestinations(change, change.beforeRaw);
      if (
        CHAT_METADATA_LOCAL_DESTINATION_KEYS.some(
          (key) => after[key] && stableJson(after[key]) !== stableJson(before[key]),
        ) ||
        (change.table === "agent_configs" &&
          addsMusicDjFolderPath(change.beforeRaw?.settings, change.afterRaw?.settings))
      ) {
        issues.push({
          level: "error",
          table: change.table,
          id: change.id,
          message:
            "Professor Mari cannot set the Discord mirror, translator or haptics addresses and keys, or a music folder. The user enters them in Chat settings.",
        });
      }
    }

    const validation = await this.validateTouchedRows(changes, issues);
    const summary = summaryForChanges(changes);
    const operationHash = hash({
      command,
      request,
      changes: changes.map((change) => ({
        table: change.table,
        id: change.id,
        action: change.action,
        beforeRaw: change.beforeRaw ?? null,
        afterRaw: change.afterRaw ?? null,
      })),
    });
    return { changes, validation, summary, operationHash, reason: request.reason, request };
  }

  private async planInsert(
    request: ParsedMutationRequest,
    timestamp: string,
    allocateId: () => string,
  ): Promise<PlanChange[]> {
    const meta = getMeta(String(request.table));
    const pk = getPrimary(meta);
    const parsed = { ...(request.row ?? {}) };
    if (parsed[pk] == null || parsed[pk] === "") parsed[pk] = allocateId();
    // #4813: a create must insert a NEW row. If a row with this id already exists, refuse
    // rather than overwrite it — an insert records beforeRaw:null, so a later Restore would
    // delete the pre-existing row too (unrecoverable). Callers changing an existing row use update.
    const insertPk = String(parsed[pk]);
    if (await this.getRawById(meta, insertPk)) {
      throw new Error(
        `A ${meta.name} row with id "${insertPk}" already exists; a create cannot overwrite it. Use an update instead.`,
      );
    }
    this.fillRowDefaults(meta, parsed, true, timestamp);
    const afterRaw = serializeRow(meta.name, parsed);
    const changes: PlanChange[] = [
      {
        table: meta.name,
        id: String(afterRaw[pk]),
        action: "insert",
        before: null,
        after: parseRow(meta.name, afterRaw),
        beforeRaw: null,
        afterRaw,
        apply: true,
      },
    ];
    // Seed the collision set with the primary row's id so a related insert cannot re-claim it.
    changes.push(
      ...(await this.planRelatedInserts(
        request.relatedInserts,
        timestamp,
        allocateId,
        new Set([`${meta.name}:${insertPk}`]),
      )),
    );
    return changes;
  }

  private async planPatch(request: ParsedMutationRequest, timestamp: string): Promise<PlanChange[]> {
    const meta = getMeta(String(request.table));
    const existing = await this.requireRawById(meta, String(request.id));
    const parsed = parseRow(meta.name, existing);
    const next = deepMerge(parsed, request.patch ?? {}) as Row;
    next[getPrimary(meta)] = existing[getPrimary(meta)];
    this.fillRowDefaults(meta, next, false, timestamp);
    // A patch that changes the row and doesn't set updatedAt itself gets a new stamp (the merge kept the old one).
    if (
      meta.byKey.has("updatedAt") &&
      !Object.prototype.hasOwnProperty.call(request.patch ?? {}, "updatedAt") &&
      stableJson(serializeRow(meta.name, next)) !== stableJson(existing)
    ) {
      next.updatedAt = timestamp;
    }
    const afterRaw = serializeRow(meta.name, next);
    const changes: PlanChange[] = [
      {
        table: meta.name,
        id: rowId(meta, existing),
        action: "update",
        before: parsed,
        after: parseRow(meta.name, afterRaw),
        beforeRaw: existing,
        afterRaw,
        apply: true,
      },
    ];
    changes.push(...(await this.planRelatedInserts(request.relatedInserts, timestamp, () => newId())));
    return changes;
  }

  private async planRelatedInserts(
    relatedInserts: ParsedMutationRequest["relatedInserts"],
    timestamp: string,
    allocateId: () => string,
    seenIds: Set<string> = new Set(),
  ): Promise<PlanChange[]> {
    if (!relatedInserts?.length) return [];
    const changes: PlanChange[] = [];
    for (const insert of relatedInserts) {
      const meta = getMeta(insert.table);
      const pk = getPrimary(meta);
      const parsed = { ...insert.row };
      if (parsed[pk] == null || parsed[pk] === "") parsed[pk] = allocateId();
      // #4813: a related insert (a preset's sections / choice-blocks, whose ids can survive from a
      // caller payload) must also insert a NEW row. Guard it the same way planInsert guards its
      // primary row, so the whole insert surface is symmetric and a colliding id fails early with a
      // clear message instead of a late unique-constraint abort on a deceptively clean dry-run.
      const insertPk = String(parsed[pk]);
      if (await this.getRawById(meta, insertPk)) {
        throw new Error(
          `A ${meta.name} row with id "${insertPk}" already exists; a create cannot overwrite it. Use an update instead.`,
        );
      }
      // The committed-row lookup above never sees ids that only exist inside THIS plan. A duplicate
      // child id in one payload (or a child re-using the primary row's id) would otherwise pass a
      // clean dry-run and abort late at apply, so reject it here too.
      const seenKey = `${meta.name}:${insertPk}`;
      if (seenIds.has(seenKey)) {
        throw new Error(
          `A ${meta.name} row with id "${insertPk}" is used more than once in this create; each row needs a unique id.`,
        );
      }
      seenIds.add(seenKey);
      this.fillRowDefaults(meta, parsed, true, timestamp);
      const afterRaw = serializeRow(meta.name, parsed);
      changes.push({
        table: meta.name,
        id: String(afterRaw[pk]),
        action: "insert",
        before: null,
        after: parseRow(meta.name, afterRaw),
        beforeRaw: null,
        afterRaw,
        apply: true,
      });
    }
    return changes;
  }

  private async planReplace(request: ParsedMutationRequest, timestamp: string): Promise<PlanChange[]> {
    const meta = getMeta(String(request.table));
    const existing = await this.requireRawById(meta, String(request.id));
    const next = normalizeWriteRow(meta.name, { ...(request.row ?? {}) });
    next[getPrimary(meta)] = existing[getPrimary(meta)];
    if (meta.byKey.has("createdAt") && !next.createdAt) next.createdAt = existing.createdAt;
    // A replacement that doesn't name a library keeps the card (or group) where it is filed.
    if (meta.byKey.has("library") && next.library == null) next.library = existing.library;
    this.fillRowDefaults(meta, next, false, timestamp);
    const afterRaw = serializeRow(meta.name, next);
    return [
      {
        table: meta.name,
        id: rowId(meta, existing),
        action: "replace",
        before: parseRow(meta.name, existing),
        after: parseRow(meta.name, afterRaw),
        beforeRaw: existing,
        afterRaw,
        apply: true,
      },
    ];
  }

  private async planCharacterMoveFolder(request: ParsedMutationRequest, timestamp: string): Promise<PlanChange[]> {
    const characterId = String(request.characterId ?? "");
    const targetFolderId = String(request.folderId ?? "");
    const meta = getMeta("character_groups");
    // The card's own library's folders only, read from the card so a replayed move stays in it.
    const persona = (await this.getRawById(getMeta("characters"), characterId))?.library === "persona";
    const kind = persona ? "persona" : "character";
    const groups = (await this.rawRows(meta.name)).filter((group) => (group.library === "persona") === persona);
    if (!groups.some((group) => group.id === targetFolderId)) {
      throw missingRecord(`${kind} folder`, targetFolderId, `${kind}.folder.list`);
    }

    return groups
      .map((group): PlanChange | null => {
        const parsed = parseRow(meta.name, group);
        if (!Array.isArray(parsed.characterIds)) {
          throw new Error(`Character folder ${String(group.id)} has invalid membership data`);
        }
        const currentIds = parsed.characterIds.filter((id): id is string => typeof id === "string" && !!id);
        const matchingIdCount = currentIds.filter((id) => id === characterId).length;
        const withoutCharacter = currentIds.filter((id) => id !== characterId);
        const nextIds =
          group.id === targetFolderId
            ? matchingIdCount === 1
              ? currentIds
              : [...withoutCharacter, characterId]
            : withoutCharacter;
        if (nextIds.length === currentIds.length && nextIds.every((id, index) => id === currentIds[index])) {
          return null;
        }
        const afterRaw = serializeRow(meta.name, {
          ...parsed,
          characterIds: nextIds,
          updatedAt: timestamp,
        });
        return {
          table: meta.name,
          id: rowId(meta, group),
          action: "update",
          before: parsed,
          after: parseRow(meta.name, afterRaw),
          beforeRaw: group,
          afterRaw,
          apply: true,
        };
      })
      .filter((change): change is PlanChange => change !== null);
  }

  // #4812: deleting a section must also prune its id from the parent's sectionOrder (a dangling id
  // there is harmless but untidy), all in one reversible plan.
  private async planPresetSectionDelete(request: ParsedMutationRequest, timestamp: string): Promise<PlanChange[]> {
    const sectionMeta = getMeta("prompt_sections");
    const sectionId = String(request.id ?? "");
    const section = await this.getRawById(sectionMeta, sectionId);
    if (!section) throw missingRecord("prompt section", sectionId, "preset.sections <preset-id>");
    const changes: PlanChange[] = [];
    const presetMeta = getMeta("prompt_presets");
    const preset = await this.getRawById(presetMeta, String(section.presetId));
    if (preset) {
      const parsed = parseRow(presetMeta.name, preset);
      const currentOrder = parseJsonArray(parsed.sectionOrder).map(String);
      const nextOrder = currentOrder.filter((id) => id !== sectionId);
      if (nextOrder.length !== currentOrder.length) {
        const afterRaw = serializeRow(presetMeta.name, { ...parsed, sectionOrder: nextOrder, updatedAt: timestamp });
        changes.push({
          table: presetMeta.name,
          id: rowId(presetMeta, preset),
          action: "update",
          before: parsed,
          after: parseRow(presetMeta.name, afterRaw),
          beforeRaw: preset,
          afterRaw,
          apply: true,
        });
      }
    }
    changes.push({
      table: sectionMeta.name,
      id: rowId(sectionMeta, section),
      action: "delete",
      before: parseRow(sectionMeta.name, section),
      after: null,
      beforeRaw: section,
      afterRaw: null,
      apply: true,
    });
    return changes;
  }

  // #4812: deleting a group matches prompts.storage.removeGroup — prune it from groupOrder, ORPHAN
  // its member sections (groupId -> null), un-nest its child groups (parentGroupId -> null), then
  // delete the group. All in one reversible plan so nothing is left half-detached.
  private async planPresetGroupDelete(request: ParsedMutationRequest, timestamp: string): Promise<PlanChange[]> {
    const groupMeta = getMeta("prompt_groups");
    const groupId = String(request.id ?? "");
    const group = await this.getRawById(groupMeta, groupId);
    if (!group) throw missingRecord("prompt group", groupId, "preset.groups <preset-id>");
    const presetId = String(group.presetId);
    const changes: PlanChange[] = [];

    const presetMeta = getMeta("prompt_presets");
    const preset = await this.getRawById(presetMeta, presetId);
    if (preset) {
      const parsed = parseRow(presetMeta.name, preset);
      const currentOrder = parseJsonArray(parsed.groupOrder).map(String);
      const nextOrder = currentOrder.filter((id) => id !== groupId);
      if (nextOrder.length !== currentOrder.length) {
        const afterRaw = serializeRow(presetMeta.name, { ...parsed, groupOrder: nextOrder, updatedAt: timestamp });
        changes.push({
          table: presetMeta.name,
          id: rowId(presetMeta, preset),
          action: "update",
          before: parsed,
          after: parseRow(presetMeta.name, afterRaw),
          beforeRaw: preset,
          afterRaw,
          apply: true,
        });
      }
    }

    const sectionMeta = getMeta("prompt_sections");
    for (const section of (await this.rawRows(sectionMeta.name)).filter(
      (row) => row.presetId === presetId && row.groupId === groupId,
    )) {
      const parsed = parseRow(sectionMeta.name, section);
      const afterRaw = serializeRow(sectionMeta.name, { ...parsed, groupId: null });
      changes.push({
        table: sectionMeta.name,
        id: rowId(sectionMeta, section),
        action: "update",
        before: parsed,
        after: parseRow(sectionMeta.name, afterRaw),
        beforeRaw: section,
        afterRaw,
        apply: true,
      });
    }

    for (const child of (await this.rawRows(groupMeta.name)).filter(
      (row) => row.presetId === presetId && row.parentGroupId === groupId,
    )) {
      const parsed = parseRow(groupMeta.name, child);
      const afterRaw = serializeRow(groupMeta.name, { ...parsed, parentGroupId: null });
      changes.push({
        table: groupMeta.name,
        id: rowId(groupMeta, child),
        action: "update",
        before: parsed,
        after: parseRow(groupMeta.name, afterRaw),
        beforeRaw: child,
        afterRaw,
        apply: true,
      });
    }

    changes.push({
      table: groupMeta.name,
      id: rowId(groupMeta, group),
      action: "delete",
      before: parseRow(groupMeta.name, group),
      after: null,
      beforeRaw: group,
      afterRaw: null,
      apply: true,
    });
    return changes;
  }

  private withCharacterFolderMutationLock<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.characterFolderMutationQueue.then(operation);
    this.characterFolderMutationQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private withLorebookFolderMutationLock<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.lorebookFolderMutationQueue.then(operation);
    this.lorebookFolderMutationQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  // Serialize an operation against all others touching the SAME review id (see reviewLocks). The
  // stored tail never rejects, so a failed operation cannot wedge the id's queue; the next waiter
  // still runs. The tail self-evicts from the map once it is the last holder, so ids do not
  // accumulate. Distinct ids never block each other. Callers must NOT nest this on the same id
  // (keepAppliedReviewAndWait deliberately does its read-only snapshot outside the lock, then
  // delegates the mutation to keepAppliedReview, which takes the lock once).
  private withReviewLock<T>(id: string, operation: () => Promise<T>): Promise<T> {
    const prev = this.reviewLocks.get(id) ?? Promise.resolve();
    const run = prev.then(operation);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    this.reviewLocks.set(id, tail);
    void tail.then(() => {
      if (this.reviewLocks.get(id) === tail) this.reviewLocks.delete(id);
    });
    return run;
  }

  private async planDelete(request: ParsedMutationRequest, issues: MariDbValidationIssue[]): Promise<PlanChange[]> {
    const meta = getMeta(String(request.table));
    if (!request.id && !request.where?.trim()) {
      throw new Error("Delete requires an id or an explicit --where expression");
    }
    const rows = await this.rawRows(meta.name);
    const predicate = request.id
      ? (row: Row) => String(row[getPrimary(meta)]) === request.id
      : createMariWherePredicate(request.where);
    const selected = rows.filter((row) => predicate(parseRow(meta.name, row)));
    const changes: PlanChange[] = selected.map((row) => ({
      table: meta.name,
      id: rowId(meta, row),
      action: "delete",
      before: parseRow(meta.name, row),
      after: null,
      beforeRaw: row,
      afterRaw: null,
      apply: true,
    }));
    await this.addCascadeDeletes(changes, request.cascade);
    // Published Home widget state belongs to its agent; plan it in the same journal so Restore reinserts it.
    const deletedAgentIds = changes.filter((change) => change.table === "agent_configs").map((change) => change.id);
    if (deletedAgentIds.length > 0) {
      const settingsMeta = getMeta("app_settings");
      for (const row of await this.rawRows("app_settings")) {
        const id = rowId(settingsMeta, row);
        if (!deletedAgentIds.some((agentId) => id.startsWith(`agent_home_widget:${agentId}:`))) continue;
        changes.push({
          table: "app_settings",
          id,
          action: "delete",
          before: parseRow("app_settings", row),
          after: null,
          beforeRaw: row,
          afterRaw: null,
          apply: true,
        });
      }
    }
    await this.addLibraryFolderPrunes(changes);
    const cascaded = changes.filter((change) => change.cascadeOf);
    if (cascaded.length > 0 && !request.cascade) {
      issues.push({
        level: "error",
        table: meta.name,
        message: `Delete would cascade to ${cascaded.length} child row(s). Re-run with --cascade to confirm.`,
      });
    }
    return this.dedupeDeletes(changes);
  }

  private async planTransform(
    request: ParsedMutationRequest,
    timestamp: string,
    allocateId: () => string,
  ): Promise<PlanChange[]> {
    const cwd = request.cwd ? resolve(request.cwd) : process.cwd();
    const scriptPath = resolve(cwd, String(request.scriptPath));
    const tables = resolveTransformTables(String(request.table));
    const allParsed = new Map<string, Row[]>();
    const allRaw = new Map<string, Row[]>();
    for (const table of tables) {
      getMeta(table);
      const rawRows = await this.rawRows(table);
      allRaw.set(table, rawRows);
      allParsed.set(
        table,
        rawRows.map((row) => parseRow(table, row)),
      );
    }
    const sandboxResults = await runMariTransformSandbox({
      workspaceRoot: cwd,
      scriptPath,
      timestamp,
      tables: tables.map((table) => ({
        name: table,
        rows: allRaw.get(table) ?? [],
        jsonColumns: [...(JSON_COLUMNS[table] ?? [])],
      })),
    });
    const resultsByTable = new Map(sandboxResults.map((result) => [result.table, result.results]));
    const changes: PlanChange[] = [];
    for (const table of tables) {
      const meta = getMeta(table);
      const rawRows = allRaw.get(table) ?? [];
      const parsedRows = allParsed.get(table) ?? [];
      for (let index = 0; index < parsedRows.length; index++) {
        const row = clone(parsedRows[index]!);
        const raw = rawRows[index]!;
        const tableResults = resultsByTable.get(table);
        if (!tableResults || tableResults.length !== parsedRows.length) {
          throw new Error(`Transform sandbox returned an incomplete result for ${table}`);
        }
        const sandboxResult = tableResults[index];
        if (!sandboxResult || typeof sandboxResult.defined !== "boolean") {
          throw new Error(`Transform sandbox returned an invalid result for ${table}`);
        }
        const result = sandboxResult.defined ? sandboxResult.value : undefined;
        if (result === null || result === false || result === undefined) continue;
        if (isRecord(result) && result.delete === true) {
          changes.push({
            table,
            id: rowId(meta, raw),
            action: "delete",
            before: row,
            after: null,
            beforeRaw: raw,
            afterRaw: null,
            apply: true,
          });
          continue;
        }
        if (isRecord(result) && Object.prototype.hasOwnProperty.call(result, "insert")) {
          const inserts = Array.isArray(result.insert) ? result.insert : [result.insert];
          for (const insert of inserts) {
            if (!isRecord(insert)) continue;
            const insertRow = { ...insert };
            const pk = getPrimary(meta);
            if (insertRow[pk] == null || insertRow[pk] === "") insertRow[pk] = allocateId();
            this.fillRowDefaults(meta, insertRow, true, timestamp);
            const afterRaw = serializeRow(table, insertRow);
            changes.push({
              table,
              id: String(afterRaw[pk]),
              action: "insert",
              before: null,
              after: parseRow(table, afterRaw),
              beforeRaw: null,
              afterRaw,
              apply: true,
            });
          }
          continue;
        }
        const resultRow =
          isRecord(result) && Object.prototype.hasOwnProperty.call(result, "update")
            ? (deepMerge(row, result.update) as Row)
            : (result as Row);
        if (!isRecord(resultRow)) continue;
        const next = normalizeWriteRow(table, resultRow);
        next[getPrimary(meta)] = raw[getPrimary(meta)];
        this.fillRowDefaults(meta, next, false, timestamp);
        let afterRaw = serializeRow(table, next);
        if (stableJson(afterRaw) !== stableJson(raw)) {
          // The script copies the old row, stamp included: a changed row gets a new updatedAt unless the script set
          // one itself (themes and editors read it to know something changed).
          if (meta.byKey.has("updatedAt") && afterRaw.updatedAt === raw.updatedAt) {
            afterRaw = serializeRow(table, { ...next, updatedAt: timestamp });
          }
          changes.push({
            table,
            id: rowId(meta, raw),
            action: "update",
            before: row,
            after: parseRow(table, afterRaw),
            beforeRaw: raw,
            afterRaw,
            apply: true,
          });
        }
      }
    }
    await this.addCascadeDeletes(changes, true);
    return this.dedupeDeletes(changes);
  }

  private async planThemeCreate(
    request: ParsedMutationRequest,
    timestamp: string,
    issues: MariDbValidationIssue[],
  ): Promise<PlanChange[]> {
    const meta = getMeta(THEME_TABLE);
    const pk = getPrimary(meta);
    const id = String(request.id ?? newId());
    const name = typeof request.name === "string" ? request.name.trim() : "";
    const css = typeof request.css === "string" ? request.css : "";
    const installedAt = request.installedAt ?? timestamp;
    const existingRows = await this.rawRows(THEME_TABLE);

    this.addThemeNameIssues(name, id, issues);
    if (isStarterThemeId(id)) {
      issues.push({ level: "error", table: THEME_TABLE, id, message: STARTER_THEME_ID_RESERVED });
    }
    if (existingRows.some((row) => row[pk] === id)) {
      issues.push({ level: "error", table: THEME_TABLE, id, message: `Theme id ${id} already exists` });
    }
    if (existingRows.some((row) => row.name === name && row.css === css)) {
      issues.push({
        level: "notice",
        table: THEME_TABLE,
        id,
        message: "A theme with the same name and CSS already exists",
      });
    }

    const changes = request.activate ? this.planThemeActivationChanges(existingRows, id, timestamp) : [];
    const afterRaw = serializeRow(THEME_TABLE, {
      id,
      name,
      css,
      installedAt,
      createdAt: timestamp,
      updatedAt: timestamp,
      isActive: request.activate ? THEME_ACTIVE_TRUE : THEME_ACTIVE_FALSE,
      // The theme package column (pictures, fonts, credits) is required since round 6. Mari writes only the
      // name and css, so a new theme starts with no package; without this every create was refused.
      meta: "",
    });
    changes.push({
      table: THEME_TABLE,
      id,
      action: "insert",
      before: null,
      after: parseThemeRow(afterRaw),
      beforeRaw: null,
      afterRaw,
      apply: true,
    });
    return changes;
  }

  private async planThemeUpdate(
    request: ParsedMutationRequest,
    timestamp: string,
    issues: MariDbValidationIssue[],
  ): Promise<PlanChange[]> {
    const meta = getMeta(THEME_TABLE);
    const id = String(request.id ?? "");
    const existing = await this.requireRawById(meta, id);
    if (isStarterThemeId(id)) {
      // Same rule as PATCH /themes/:id: a starter is a gallery download, and the next gallery update
      // would overwrite an edit. Clone + Edit in CSS Themes makes a copy that keeps its pictures.
      issues.push({ level: "error", table: THEME_TABLE, id, message: STARTER_THEME_READ_ONLY });
      return [];
    }
    const next = parseRow(THEME_TABLE, existing);
    if (request.name !== undefined) {
      const name = request.name.trim();
      this.addThemeNameIssues(name, id, issues);
      next.name = name;
    }
    if (request.css !== undefined) next.css = request.css;
    this.fillRowDefaults(meta, next, false, timestamp);
    if (stableJson(serializeRow(THEME_TABLE, next)) === stableJson(existing)) return [];
    // A changed theme gets a new updatedAt, like PATCH /themes/:id; the copied old stamp hid edits.
    next.updatedAt = timestamp;
    const afterRaw = serializeRow(THEME_TABLE, next);
    return [
      {
        table: THEME_TABLE,
        id,
        action: "update",
        before: parseThemeRow(existing),
        after: parseThemeRow(afterRaw),
        beforeRaw: existing,
        afterRaw,
        apply: true,
      },
    ];
  }

  private async planThemeSetActive(
    request: ParsedMutationRequest,
    timestamp: string,
    issues: MariDbValidationIssue[],
  ): Promise<PlanChange[]> {
    const targetId = request.id ? String(request.id) : null;
    const rows = await this.rawRows(THEME_TABLE);
    if (targetId && !rows.some((row) => row.id === targetId)) {
      issues.push({ level: "error", table: THEME_TABLE, id: targetId, message: "Theme not found" });
    }
    return this.planThemeActivationChanges(rows, targetId, timestamp);
  }

  private planThemeActivationChanges(rows: Row[], targetId: string | null, timestamp: string): PlanChange[] {
    const meta = getMeta(THEME_TABLE);
    return rows
      .map((row): PlanChange | null => {
        const id = rowId(meta, row);
        const nextActive = targetId && id === targetId ? THEME_ACTIVE_TRUE : THEME_ACTIVE_FALSE;
        if (row.isActive === nextActive) return null;
        const afterRaw = serializeRow(THEME_TABLE, {
          ...parseRow(THEME_TABLE, row),
          isActive: nextActive,
          updatedAt: timestamp,
        });
        return {
          table: THEME_TABLE,
          id,
          action: "update",
          before: parseThemeRow(row),
          after: parseThemeRow(afterRaw),
          beforeRaw: row,
          afterRaw,
          apply: true,
        };
      })
      .filter((change): change is PlanChange => change !== null);
  }

  private addThemeNameIssues(name: string, id: string, issues: MariDbValidationIssue[]) {
    if (!name) issues.push({ level: "error", table: THEME_TABLE, id, message: "Theme name is required" });
    if (name.length > 200)
      issues.push({ level: "error", table: THEME_TABLE, id, message: "Theme name must be 200 characters or fewer" });
  }

  /** Timestamps, plus the library a new card or group is filed in when the write doesn't name one. */
  private fillRowDefaults(meta: TableMeta, row: Row, isCreate: boolean, stamp: string) {
    if (isCreate && meta.byKey.has("createdAt") && !row.createdAt) row.createdAt = stamp;
    if (isCreate && meta.byKey.has("library") && row.library == null) row.library = "character";
    if (meta.byKey.has("updatedAt") && !row.updatedAt) row.updatedAt = stamp;
  }

  // #7977: a deleted preset, lorebook, regex or function left its id in a library folder's itemIds. The HTTP routes
  // prune it with removeItemReferences; here the prune joins the plan, so Restore puts it back too.
  private async addLibraryFolderPrunes(changes: PlanChange[]) {
    // Each folder scope and the table whose ids it holds; saved lorebook sets hold lorebook ids too.
    const scopeTables: Record<string, string> = {
      presets: "prompt_presets",
      lorebooks: "lorebooks",
      "lorebook-sets": "lorebooks",
      regex: "regex_scripts",
      functions: "custom_tools",
    };
    const folderTables = new Set(Object.values(scopeTables));
    const removing = new Map<string, Set<string>>();
    for (const change of changes) {
      if (!folderTables.has(change.table) || change.action !== "delete" || !change.apply) continue;
      removing.set(change.table, (removing.get(change.table) ?? new Set()).add(change.id));
    }
    if (removing.size === 0) return;
    const folderMeta = getMeta("library_folders");
    const timestamp = now();
    for (const folder of await this.rawRows(folderMeta.name)) {
      const removedIds = removing.get(scopeTables[String(folder.scope)] ?? "");
      if (!removedIds) continue;
      const parsed = parseRow(folderMeta.name, folder);
      const itemIds = parseJsonArray(parsed.itemIds).map(String);
      const nextIds = itemIds.filter((id) => !removedIds.has(id));
      if (nextIds.length === itemIds.length) continue;
      const afterRaw = serializeRow(folderMeta.name, { ...parsed, itemIds: nextIds, updatedAt: timestamp });
      changes.push({
        table: folderMeta.name,
        id: rowId(folderMeta, folder),
        action: "update",
        before: parsed,
        after: parseRow(folderMeta.name, afterRaw),
        beforeRaw: folder,
        afterRaw,
        apply: true,
      });
    }
  }

  private async addCascadeDeletes(changes: PlanChange[], includeChildren: boolean) {
    if (!includeChildren && changes.length === 0) return;
    const queue = changes.filter((change) => change.action === "delete");
    const seen = new Set(queue.map((change) => `${change.table}:${change.id}`));
    for (let index = 0; index < queue.length; index++) {
      const parent = queue[index]!;
      for (const cascade of CASCADES.filter((entry) => entry.parent === parent.table)) {
        const childMeta = getMeta(cascade.child);
        const parentValue = parent.beforeRaw?.[cascade.parentKey];
        const childRows = (await this.rawRows(cascade.child)).filter((row) => row[cascade.childKey] === parentValue);
        for (const child of childRows) {
          const id = rowId(childMeta, child);
          const key = `${cascade.child}:${id}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const childChange: PlanChange = {
            table: cascade.child,
            id,
            action: "delete",
            before: parseRow(cascade.child, child),
            after: null,
            beforeRaw: child,
            afterRaw: null,
            apply: false,
            cascadeOf: `${parent.table}:${parent.id}`,
          };
          changes.push(childChange);
          queue.push(childChange);
        }
      }
    }
  }

  private dedupeDeletes(changes: PlanChange[]): PlanChange[] {
    const out: PlanChange[] = [];
    const seenDeletes = new Set<string>();
    for (const change of changes) {
      if (change.action !== "delete") {
        out.push(change);
        continue;
      }
      const key = `${change.table}:${change.id}`;
      if (seenDeletes.has(key)) continue;
      seenDeletes.add(key);
      out.push(change);
    }
    return out;
  }

  private async validateTouchedRows(
    changes: PlanChange[],
    priorIssues: MariDbValidationIssue[],
  ): Promise<MariDbValidationResult> {
    const issues = [...priorIssues];
    for (const change of changes) {
      if (change.action === "delete") continue;
      const meta = getMeta(change.table);
      const row = change.afterRaw ?? {};
      addUnknownColumnIssues(meta, row, change.id, issues);
      const pk = getPrimary(meta);
      if (typeof row[pk] !== "string" || String(row[pk]).trim().length === 0) {
        issues.push({ level: "error", table: change.table, id: change.id, message: `Missing primary key ${pk}` });
      }
      for (const column of meta.columns) {
        if (column.notNull && (row[column.key] === null || row[column.key] === undefined)) {
          issues.push({
            level: "error",
            table: change.table,
            id: change.id,
            message: `Missing required column ${column.key}`,
          });
        }
      }
      for (const key of JSON_COLUMNS[change.table] ?? []) {
        if (change.table === "agent_memory" && key === "value") continue;
        const value = row[key];
        if (value === null || value === undefined || value === "") continue;
        if (typeof value !== "string") continue;
        try {
          JSON.parse(value);
        } catch {
          issues.push({
            level: "error",
            table: change.table,
            id: change.id,
            message: `Column ${key} is not valid JSON`,
          });
        }
      }
      addCharacterDataShapeIssues(change.table, row, change.id, issues);
      if (change.table === "agent_configs") this.validateAgentConfigRow(row, change.id, issues, change.beforeRaw);
      if (change.table === "custom_tools") this.validateCustomToolRow(row, change.id, issues, change.beforeRaw);
    }

    for (const change of changes) {
      if (change.action === "delete") continue;
      for (const cascade of CASCADES.filter((entry) => entry.child === change.table)) {
        const ref = change.afterRaw?.[cascade.childKey];
        if (typeof ref !== "string" || !ref) continue;
        // Same by-design exemption the full validate() walk applies (#5405).
        const exemptPrefix = CASCADE_DANGLING_EXEMPT_PREFIXES[`${cascade.child}.${cascade.childKey}`];
        if (exemptPrefix && ref.startsWith(exemptPrefix)) continue;
        const parentInsertedOrUpdated = changes.some(
          (entry) =>
            entry.table === cascade.parent && entry.action !== "delete" && entry.afterRaw?.[cascade.parentKey] === ref,
        );
        const parentDeleted = changes.some(
          (entry) =>
            entry.table === cascade.parent && entry.action === "delete" && entry.beforeRaw?.[cascade.parentKey] === ref,
        );
        const parentMeta = getMeta(cascade.parent);
        const parentExists =
          !parentDeleted &&
          (
            await this.db
              .select()
              .from(parentMeta.table as any)
              .where(eq(parentMeta.byKey.get(cascade.parentKey)!.column as any, ref))
          ).length > 0;
        if (!parentInsertedOrUpdated && !parentExists) {
          issues.push({
            level: "error",
            table: change.table,
            id: change.id,
            message: `Dangling reference ${cascade.childKey}=${ref} -> ${cascade.parent}.${cascade.parentKey}`,
          });
        }
      }
    }

    // A write validates its changed rows and references. Full database scans belong to
    // the explicit validate command: they load unrelated lazy chat shards permanently.
    return validationFromIssues(issues);
  }

  private async applyPlan(plan: Plan, sessionId?: string): Promise<string> {
    const operationId = newId();
    const versionedCharacters = new Set<string>();
    const journalPath = await this.writeJournal(operationId, plan);
    const homeWidgetChange = singleHomeWidgetCatalogChange(plan);
    if (homeWidgetChange) {
      const before = homeWidgetCatalogFromPlanRow(homeWidgetChange.beforeRaw);
      const after = homeWidgetCatalogFromPlanRow(homeWidgetChange.afterRaw);
      await replaceHomeWidgetCatalog(this.db, before.revision, after.widgets);
    } else {
      await this.db.transaction(async (tx) => {
        const characterStorage = createCharactersStorage(tx as unknown as DB);
        for (const change of plan.changes) {
          if (!change.apply) continue;
          const meta = getMeta(change.table);
          const pk = getPrimary(meta);
          if (
            (change.action === "update" || change.action === "replace") &&
            change.table === "characters" &&
            !versionedCharacters.has(change.id) &&
            (!sessionId || mariEditNeedsVersion(sessionId, change.id))
          ) {
            // One Version per Mari edit: the card as it was before her first save in this run.
            versionedCharacters.add(change.id);
            await characterStorage.createVersionSnapshot(change.id, {
              source: "professor-mari-workspace",
              reason: plan.reason ?? "Professor Mari database change",
            });
          }
          if (change.action === "insert") {
            await tx.insert(meta.table as any).values(knownColumnPatch(meta, change.afterRaw ?? {}));
          } else if (change.action === "update" || change.action === "replace") {
            await tx
              .update(meta.table as any)
              .set(knownColumnPatch(meta, change.afterRaw ?? {}))
              .where(eq(meta.byKey.get(pk)!.column as any, change.id));
          } else if (change.action === "delete") {
            await tx.delete(meta.table as any).where(eq(meta.byKey.get(pk)!.column as any, change.id));
          }
        }
      });
      if (sessionId) markMariEditVersioned(sessionId, versionedCharacters);
    }
    const validation = await this.validateStoredRows(
      [...new Set(plan.changes.map((change) => change.table))],
      plan.changes,
    );
    if (validation.status === "blocked") {
      throw new Error(
        `Post-apply validation failed: ${validation.errors.map((issue) => `${issue.table}/${issue.id}: ${issue.message}`).join("; ")}`,
      );
    }
    await flushDB();
    // A Settings > Features row written here bypasses app-settings storage; refresh its cache.
    await reloadFeatureSettingsIfTouched(plan.changes, createAppSettingsStorage(this.db));
    return journalPath;
  }

  private async restorePlan(plan: Plan): Promise<void> {
    if (plan.chatSwipeFix) {
      // Never a raw row restore: the apply never touched messages/message_swipes through the
      // generic engine, so undo goes back through the same chat-storage swipe path it used to
      // apply (setActiveSwipe to the old swipe, then removeSwipe the fixed one).
      const { messageId, previousIndex, newIndex } = plan.chatSwipeFix;
      const chatsStorage = createChatsStorage(this.db);
      const found = await chatsStorage.getMessage(messageId);
      if (!found) {
        throw new RestoreStateChangedError(`Message ${messageId} no longer exists.`);
      }
      // In the chat's swipe queue, as the swipe routes are: the switch and the delete both move which
      // telling a game's inventory follows, so a user's switch must not land between them.
      await withChatSwipeSelectionQueue(found.chatId, async () => {
        const message = await chatsStorage.getMessage(messageId);
        if (!message) {
          throw new RestoreStateChangedError(`Message ${messageId} no longer exists.`);
        }
        if (message.activeSwipeIndex !== newIndex) {
          // Something else switched the active swipe since this review applied; restoring here
          // would silently discard whatever the user has since chosen.
          throw new RestoreStateChangedError(`Message ${messageId}'s active swipe changed since this review applied.`);
        }
        await chatsStorage.setActiveSwipe(messageId, previousIndex);
        await chatsStorage.removeSwipe(messageId, newIndex);
      });
      return;
    }
    const homeWidgetChange = singleHomeWidgetCatalogChange(plan);
    if (homeWidgetChange) {
      const before = homeWidgetCatalogFromPlanRow(homeWidgetChange.beforeRaw);
      const after = homeWidgetCatalogFromPlanRow(homeWidgetChange.afterRaw);
      await replaceHomeWidgetCatalog(this.db, after.revision, before.widgets);
      await this.validateAndFlushRestored(plan.changes);
    } else {
      await this.restoreChanges(plan.changes);
    }
  }

  // Revert a subset of a plan's changes in one transaction, then validate + flush. Shared by whole-
  // plan restore (restorePlan) and per-row reject (rejectRows). The in-tx supersede check is the
  // audited #4852 / apply-asymmetry contract (see comments below) — the
  // callers must pass a dependency-closed subset; this helper does not compute cascade closure.
  private async restoreChanges(changes: PlanChange[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      // #4852 F2: abort the whole restore if any row it would revert was changed by a newer
      // write after this review applied. Read inside the tx, because restore is NOT serialized against
      // a concurrent Mari apply (serializeWorkspaceMutation wraps only Mari's own tool mutations,
      // not this direct-service path), so reading here is what closes the race. The throw rolls
      // the tx back before any write, and the caller catches it and leaves the newer data plus the
      // pending review intact. Cascade rows carry apply:false because the parent delete removed
      // them implicitly, but Restore writes those snapshots back and must protect them too.
      for (const change of changes) {
        const meta = getMeta(change.table);
        const pk = getPrimary(meta);
        const rows = (await tx
          .select()
          .from(meta.table as any)
          .where(eq(meta.byKey.get(pk)!.column as any, change.id))) as Row[];
        const current = rows[0] ? { ...rows[0] } : null;
        if (restoreRowSuperseded(meta, current, change.afterRaw ?? null)) {
          throw new RestoreStateChangedError();
        }
      }

      const insertedRows = [...changes].reverse().filter((change) => change.action === "insert");
      for (const change of insertedRows) {
        const meta = getMeta(change.table);
        const pk = getPrimary(meta);
        await tx.delete(meta.table as any).where(eq(meta.byKey.get(pk)!.column as any, change.id));
      }

      const updatedRows = changes.filter((change) => change.action === "update" || change.action === "replace");
      for (const change of updatedRows) {
        if (!change.beforeRaw) continue;
        const meta = getMeta(change.table);
        const pk = getPrimary(meta);
        const patch = knownColumnPatch(meta, change.beforeRaw);
        // Only the user switches a memory on or off; Undo of her edit must not turn back on one they turned off.
        if (meta.name === "mari_instructions") delete patch.enabled;
        await tx
          .update(meta.table as any)
          .set(patch)
          .where(eq(meta.byKey.get(pk)!.column as any, change.id));
      }

      const deletedRows = changes.filter((change) => change.action === "delete");
      for (const change of [...deletedRows].reverse()) {
        const meta = getMeta(change.table);
        const pk = getPrimary(meta);
        await tx.delete(meta.table as any).where(eq(meta.byKey.get(pk)!.column as any, change.id));
      }
      for (const change of deletedRows) {
        if (!change.beforeRaw) continue;
        const meta = getMeta(change.table);
        await tx.insert(meta.table as any).values(knownColumnPatch(meta, change.beforeRaw));
      }

      // #4931: a restored lorebook entry needs a live parent lorebook. A concurrent lorebook deletion
      // can land between rejectRows' pre-check and this transaction (TOCTOU), so re-verify in-tx and
      // roll back rather than committing a dangling reference that only post-commit validate() would
      // catch (which would leave the bad row + surface a 500). This covers every non-insert entry
      // change — a delete re-inserts the row, and an update/replace revert can rewrite lorebookId (e.g.
      // reverting a reparent whose original lorebook is now gone). Whole-plan restores re-insert the
      // parent in the loops above, so this fires only when the parent is genuinely gone.
      for (const change of changes) {
        if (change.action === "insert" || change.table !== "lorebook_entries" || !change.beforeRaw) continue;
        const lorebookId = change.beforeRaw.lorebookId;
        if (typeof lorebookId !== "string") continue;
        const meta = getMeta("lorebooks");
        const pk = getPrimary(meta);
        const parent = (await tx
          .select()
          .from(meta.table as any)
          .where(eq(meta.byKey.get(pk)!.column as any, lorebookId))) as Row[];
        if (parent.length === 0) throw new RestoreStateChangedError();
      }
    });

    await this.validateAndFlushRestored(changes);
  }

  private async validateAndFlushRestored(changes: PlanChange[]): Promise<void> {
    const validation = await this.validateStoredRows([...new Set(changes.map((change) => change.table))], changes);
    if (validation.status === "blocked") {
      throw new Error(
        `Post-restore validation failed: ${validation.errors.map((issue) => `${issue.table}/${issue.id}: ${issue.message}`).join("; ")}`,
      );
    }
    await flushDB();
    await reloadFeatureSettingsIfTouched(changes, createAppSettingsStorage(this.db));
  }

  private async writeJournal(operationId: string, plan: Plan): Promise<string> {
    const dir = this.journalDir();
    await mkdir(dir, { recursive: true });
    const filename = `${new Date().toISOString().replace(/[:.]/g, "-")}_mari-db_${operationId}.jsonl`;
    const path = join(dir, filename);
    const lines = plan.changes.map((change) =>
      JSON.stringify({
        operationId,
        table: change.table,
        id: change.id,
        action: change.action,
        before: change.before ?? null,
        after: change.after ?? null,
        reason: plan.reason ?? null,
        createdAt: now(),
      }),
    );
    await writeFile(path, lines.join("\n") + "\n", "utf8");
    return path;
  }

  private async createAppliedReview(
    plan: Plan,
    command: string,
    sessionId: string,
    journalPath: string | null,
    historyId: string | null,
  ): Promise<MariDbPendingApproval> {
    this.ensurePendingHydrated();
    const id = newId();
    const requestedAt = now();
    // #4813: the undo card is persisted (writePendingSidecar) and no longer self-evicts on a
    // timer, so it survives a restart. expiresAt is the retention deadline used when pruning.
    const expiresAt = new Date(Date.now() + PENDING_REVIEW_RETENTION_MS).toISOString();
    const record: PendingRecord = {
      kind: "applied_review",
      id,
      sessionId,
      command,
      reason: plan.reason,
      operationHash: plan.operationHash,
      requestedAt,
      expiresAt,
      affectedTables: plan.summary.affectedTables,
      affectedRows: plan.summary.affectedRows,
      validationStatus: plan.validation.status,
      diffPreview: plan.summary.preview,
      diffTruncated: plan.summary.truncated,
      plan,
      historyId,
      journalPath,
    };
    this.pending.set(id, record);
    try {
      await this.writePendingSidecar(record);
    } catch {
      // There is no older sidecar to invalidate on initial creation. Retain the in-memory undo and
      // let the already-applied action succeed; writePendingSidecar has logged the durability loss.
    }
    await this.enforcePendingRetention();
    return this.pendingView(record);
  }

  private pendingView(record: PendingRecord): MariDbPendingApproval {
    const { plan: _plan, historyId: _historyId, journalPath: _journalPath, ...view } = record;
    return view;
  }

  private pendingDir() {
    return join(this.journalDir(), "pending");
  }

  private pendingSidecarPath(id: string) {
    // Defense-in-depth against path traversal: every caller already passes a server-generated
    // newId() (a 21-char nanoid) or a route id that first matched a pending record, so a traversal
    // value can't reach here — but never build a filesystem path from an id that isn't a safe token.
    if (!/^[A-Za-z0-9_-]+$/.test(id)) {
      throw new Error(`Invalid pending review id: ${id}`);
    }
    return join(this.pendingDir(), `${id}.json`);
  }

  private async writePendingSidecar(record: PendingRecord): Promise<void> {
    const finalPath = this.pendingSidecarPath(record.id);
    // Write to a temp file then atomically rename into place, so a crash mid-write can't leave a
    // partial .json that hydration would discard (losing the undo while the change stays applied).
    // The helper's temp name ends in .tmp, which keeps an interrupted write out of the .json hydration set.
    try {
      await mkdir(this.pendingDir(), { recursive: true });
      await writeFileAtomic(finalPath, JSON.stringify(record));
    } catch (err) {
      logger.warn(err, "[mari-db] failed to persist pending review %s", record.id);
      throw err;
    }
  }

  // rmSync({ force: true }) only swallows ENOENT; on Windows a locked or AV-held file still
  // throws EPERM/EBUSY/EISDIR. Sidecar cleanup is always best-effort, so never let it propagate.
  private safeRm(path: string): void {
    try {
      rmSync(path, { force: true });
    } catch (err) {
      logger.warn(err, "[mari-db] failed to remove pending review file %s", path);
    }
  }

  private retirePendingSidecar(id: string): string | null {
    const finalPath = this.pendingSidecarPath(id);
    if (!existsSync(finalPath)) return null;
    const retiredPath = `${finalPath}.${process.pid}.${newId()}.done`;
    try {
      renameSync(finalPath, retiredPath);
      return retiredPath;
    } catch (err) {
      logger.warn(err, "[mari-db] failed to retire pending review %s", id);
      throw err;
    }
  }

  private async reactivatePendingSidecar(record: PendingRecord, retiredPath: string | null): Promise<void> {
    if (!retiredPath) return;
    try {
      renameSync(retiredPath, this.pendingSidecarPath(record.id));
    } catch (renameErr) {
      logger.warn(renameErr, "[mari-db] failed to reactivate pending review %s by rename", record.id);
      try {
        await this.writePendingSidecar(record);
        this.safeRm(retiredPath);
      } catch (writeErr) {
        throw new Error("The review operation failed and its durable undo could not be restored.", {
          cause: writeErr,
        });
      }
    }
  }

  private discardRetiredPendingSidecar(retiredPath: string | null): void {
    if (retiredPath) this.safeRm(retiredPath);
  }

  private async deletePendingSidecar(id: string): Promise<void> {
    const retiredPath = this.retirePendingSidecar(id);
    this.discardRetiredPendingSidecar(retiredPath);
  }

  // Load persisted pending reviews on first access so a Keep/Restore card survives a restart.
  // Prune anything past its retention deadline and keep only the newest PENDING_REVIEW_LIMIT.
  // This runs synchronously on the getPendingApprovals hot path, so it must NEVER throw: one
  // unreadable or undeletable file must not 500 the approvals endpoint or wipe the loaded set.
  private ensurePendingHydrated(): void {
    if (this.pendingHydrated) return;
    this.pendingHydrated = true;
    try {
      const dir = this.pendingDir();
      if (!existsSync(dir)) return;
      const entries = readdirSync(dir);
      const nowMs = Date.now();
      const loaded: PendingRecord[] = [];
      const stale: string[] = [];
      // Sweep leftover temp/retired files from an interrupted write or delete; they are never
      // rehydrated (only *.json is) but shouldn't accumulate.
      for (const file of entries) {
        if (file.endsWith(".tmp") || file.endsWith(".done")) this.safeRm(join(dir, file));
      }
      for (const file of entries) {
        if (!file.endsWith(".json")) continue;
        const path = join(dir, file);
        try {
          const record = JSON.parse(readFileSync(path, "utf8")) as PendingRecord;
          const expiresMs = Date.parse(record?.expiresAt ?? "");
          const requestedMs = Date.parse(record?.requestedAt ?? "");
          // Reject anything that isn't a well-formed, filename-bound, unexpired review with a usable
          // plan — prune its sidecar rather than hydrate a record that would break a later action or,
          // via a forged id, escape journal/pending. record.id MUST match the file it lives in, and
          // both timestamps must parse (an unparseable requestedAt would also poison the sort).
          if (
            !record?.id ||
            record.id !== basename(file, ".json") ||
            !Array.isArray(record?.plan?.changes) ||
            !Number.isFinite(expiresMs) ||
            !Number.isFinite(requestedMs) ||
            expiresMs <= nowMs
          ) {
            stale.push(path);
            continue;
          }
          migrateLegacyPersonaSnapshots(record.plan.changes);
          if (!this.pending.has(record.id)) loaded.push(record);
        } catch (err) {
          logger.warn(err, "[mari-db] discarding unreadable pending review %s", file);
          stale.push(path);
        }
      }
      // Oldest first so the in-memory Map stays insertion-ordered oldest->newest. Hydrate every
      // valid review first, then retire overflow sidecars before dropping their memory entries.
      loaded.sort((a, b) => Date.parse(a.requestedAt) - Date.parse(b.requestedAt));
      loaded.forEach((record) => this.pending.set(record.id, record));
      for (const path of stale) this.safeRm(path);
      // #6842: a review that only edited Professor Mari's own built-in card can never be
      // restored, because startup rewrites that card, and she can no longer make one. Ones
      // saved before that fix named no chat, so they followed the user into every chat.
      let retiredBuiltIn = 0;
      for (const record of loaded) {
        if (!onlyEditsBuiltInMariCard(record)) continue;
        try {
          const retiredPath = this.retirePendingSidecar(record.id);
          this.pending.delete(record.id);
          this.discardRetiredPendingSidecar(retiredPath);
          retiredBuiltIn += 1;
        } catch {
          // A sidecar that cannot be retired keeps its card, and Keep reports why.
        }
      }
      if (retiredBuiltIn > 0) {
        logger.info("[mari-db] retired %d review(s) of Professor Mari's built-in card on load", retiredBuiltIn);
      }
      const remaining = loaded.filter((record) => this.pending.has(record.id));
      const dropCount = Math.max(0, remaining.length - PENDING_REVIEW_LIMIT);
      let dropped = 0;
      for (const record of remaining.slice(0, dropCount)) {
        try {
          const retiredPath = this.retirePendingSidecar(record.id);
          this.pending.delete(record.id);
          this.discardRetiredPendingSidecar(retiredPath);
          dropped += 1;
        } catch {
          // Keep the matching in-memory record when the sidecar could not be retired safely.
        }
      }
      if (dropped > 0) {
        logger.info(
          "[mari-db] dropped %d persisted pending review(s) over the %d cap on load",
          dropped,
          PENDING_REVIEW_LIMIT,
        );
      }
    } catch (err) {
      logger.warn(err, "[mari-db] failed to hydrate persisted pending reviews");
    }
  }

  // After adding a review, keep the in-memory set and its sidecars within the retention cap.
  // The oldest reviews past the cap lose their undo (their change stays applied).
  private async enforcePendingRetention(): Promise<void> {
    if (this.pending.size <= PENDING_REVIEW_LIMIT) return;
    // this.pending is insertion-ordered (oldest first after hydration + appends), so the leading
    // entries are the oldest reviews; evicting them never touches the review that was just added.
    const evictable = Array.from(this.pending.values()).slice(0, this.pending.size - PENDING_REVIEW_LIMIT);
    for (const record of evictable) {
      // Serialize eviction against a concurrent keep/restore/reject on the SAME id (the withReviewLock
      // contract). Otherwise a partial rejectRows whose trailing writePendingSidecar is mid-flight
      // (mkdir/writeFile await before the atomic rename) could recreate the sidecar this eviction just
      // retired, resurrecting a phantom review on the next restart. Re-check membership inside the lock
      // in case that concurrent op already resolved the review.
      try {
        await this.withReviewLock(record.id, async () => {
          if (!this.pending.has(record.id)) return;
          await this.deletePendingSidecar(record.id);
          this.pending.delete(record.id);
          logger.info(
            "[mari-db] dropped oldest pending review %s to stay within the %d-review cap; its change stays applied",
            record.id,
            PENDING_REVIEW_LIMIT,
          );
        });
      } catch (err) {
        // The data mutation and its new in-memory undo already succeeded. A locked old sidecar may
        // temporarily leave us over the cap, but must not turn that applied mutation into a reported
        // failure or discard a still-hydratable review.
        logger.warn(err, "[mari-db] could not evict pending review %s; retaining it temporarily", record.id);
      }
    }
  }

  private async recordHistory(args: {
    plan: Plan;
    command: string;
    sessionId: string;
    status: MariDbHistoryEntry["status"];
    journalPath: string | null;
  }) {
    const entry: MariDbHistoryEntry = {
      id: newId(),
      sessionId: args.sessionId,
      command: args.command,
      reason: args.plan.reason,
      status: args.status,
      operationHash: args.plan.operationHash,
      affectedTables: args.plan.summary.affectedTables,
      affectedRows: args.plan.summary.affectedRows,
      validationStatus: args.plan.validation.status,
      journalPath: args.journalPath,
      createdAt: now(),
      completedAt: now(),
    };
    this.history.push(entry);
    this.history = this.history.slice(-HISTORY_LIMIT);
    this.writeQueue = this.writeQueue
      .catch(() => undefined)
      .then(async () => {
        await mkdir(this.journalDir(), { recursive: true });
        await appendFile(this.historyPath(), JSON.stringify(entry) + "\n", "utf8");
      });
    await this.writeQueue.catch((err) => logger.warn(err, "[mari-db] failed to write history"));
    return entry;
  }

  /**
   * #5754 follow-up: deterministic post-apply verification. Re-read every
   * applied row THROUGH THE STORE (the same getRawById layer every read
   * command uses) and compare the persisted values against the columns the
   * plan asserted. Runs AFTER applyPlan's flush and after character-book
   * sync, so it observes the final persisted state. Only a clean "verified"
   * result may satisfy the workspace verification guard; "mismatch" and
   * "unavailable" both fall back to demanding a manual confirmatory read -
   * this can only ever strengthen the silent-persistence-failure protection,
   * never weaken it. Never throws: an applied mutation must not be reported
   * as failed because its verification could not run.
   */
  private async buildReadBack(
    plan: Plan,
    syncOutcomes: CharacterBookSyncOutcome[] = [],
  ): Promise<MariDbMutationReadBack> {
    try {
      const mismatches: MariDbReadBackMismatch[] = [];
      let mismatchCount = 0;
      let checkedRows = 0;
      const noteMismatch = (mismatch: MariDbReadBackMismatch) => {
        mismatchCount += 1;
        if (mismatches.length < READ_BACK_MISMATCH_LIMIT) {
          mismatches.push({
            ...mismatch,
            intended: compactReadBackValue(mismatch.intended),
            persisted: compactReadBackValue(mismatch.persisted),
          });
        }
      };
      for (const change of plan.changes) {
        // Cascade child deletions ride the plan with apply:false - the store's
        // own cascade machinery removes them at apply time - but they are
        // still asserted outcomes, so the read-back must confirm they are
        // gone. Any other apply:false row is deliberately unapplied.
        const cascadeDelete = !change.apply && change.action === "delete" && typeof change.cascadeOf === "string";
        if (!change.apply && !cascadeDelete) continue;
        checkedRows += 1;
        const meta = getMeta(change.table);
        const persisted = await this.getRawById(meta, change.id);
        if (change.action === "delete") {
          if (persisted !== null) {
            noteMismatch({
              table: change.table,
              id: change.id,
              column: getPrimary(meta),
              intended: null,
              persisted: "row still present",
            });
          }
          continue;
        }
        if (persisted === null) {
          noteMismatch({
            table: change.table,
            id: change.id,
            column: getPrimary(meta),
            intended: "row present",
            persisted: null,
          });
          continue;
        }
        const asserted = knownColumnPatch(meta, change.afterRaw ?? {});
        for (const [column, value] of Object.entries(asserted)) {
          // The home-widget catalog apply path stamps its own updatedAt at
          // apply time (replaceHomeWidgetCatalog), so the plan-time value can
          // never match; every other column of that row is still asserted.
          if (column === "updatedAt" && change.table === "app_settings" && singleHomeWidgetCatalogChange(plan)) {
            continue;
          }
          if (!readBackValuesMatch(persisted[column], value)) {
            noteMismatch({ table: change.table, id: change.id, column, intended: value, persisted: persisted[column] });
          }
        }
      }
      // #5793 review: derived character-book writes are asserted outcomes
      // too - a "verified" read-back over a silently failed sync would
      // overstate. Synced books are re-read and compared like planned rows;
      // a sync that could not confirm its write degrades the whole result to
      // "unavailable" so the manual-read requirement stays in force.
      let syncFailure: string | null = null;
      for (const outcome of syncOutcomes) {
        if (outcome.status === "failed") {
          syncFailure = `character-book sync for lorebook ${outcome.lorebookId} could not be confirmed: ${outcome.error}`;
          continue;
        }
        if (outcome.status !== "synced") continue;
        checkedRows += 1;
        const meta = getMeta("characters");
        const persisted = await this.getRawById(meta, outcome.characterId);
        const persistedBook = (() => {
          if (persisted === null) return undefined;
          try {
            const data = typeof persisted.data === "string" ? JSON.parse(persisted.data) : persisted.data;
            return isRecord(data) ? data.character_book : undefined;
          } catch {
            return undefined;
          }
        })();
        if (persisted === null || !readBackValuesMatch(persistedBook, outcome.expectedBook)) {
          noteMismatch({
            table: "characters",
            id: outcome.characterId,
            column: "data.character_book",
            intended: outcome.expectedBook,
            persisted: persisted === null ? null : persistedBook,
          });
        }
      }
      // status stays the FIRST key so it leads the serialized readBack object
      // Mari reads; the workspace GUARD trusts only the engine-written
      // sentinel at position zero of the command output, never this JSON.
      // A plan that applied zero rows has nothing observed - report it as
      // unavailable rather than claiming a verification that never ran.
      if (checkedRows === 0 && syncFailure === null) {
        return { status: "unavailable", checkedRows: 0, error: "no applied changes to read back" };
      }
      if (mismatchCount > 0) {
        return { status: "mismatch", checkedRows, mismatchCount, mismatches };
      }
      if (syncFailure !== null) {
        return { status: "unavailable", checkedRows, error: syncFailure };
      }
      return { status: "verified", checkedRows };
    } catch (err) {
      logger.warn(err, "[mari-db] post-apply read-back unavailable");
      return { status: "unavailable", checkedRows: 0, error: err instanceof Error ? err.message : String(err) };
    }
  }

  // lorebook.entries and `mari lorebooks entries` page like instruction.list (#7407): a bare
  // array ignored offset, so entries past the first page were unreachable, and boundReadObject
  // would elide an oversized `items` array as a unit. Entries are added until the next one
  // would push the pretty-printed page past MARI_READ_OUTPUT_BUDGET; the first is always
  // kept so paging moves forward.
  private async pageLorebookEntries(
    lorebookId: string,
    entryId: string | undefined,
    offsetArg: unknown,
    limitArg: unknown,
  ) {
    const offset = normalizeOffset(offsetArg);
    const limit = normalizeLimit(limitArg, 100, 2000);
    const rows = (await this.rawRows("lorebook_entries"))
      .filter((entry) => entry.lorebookId === lorebookId)
      .filter((entry) => !entryId || entry.id === entryId)
      .sort((a, b) => Number(a.order ?? 100) - Number(b.order ?? 100));
    const total = rows.length;
    const items: Row[] = [];
    const page = () => {
      const nextOffset = offset + items.length < total ? offset + items.length : null;
      return { items, total, offset, nextOffset };
    };
    for (const row of rows.slice(offset, offset + limit)) {
      items.push(summarizeLorebookEntryRow(row));
      if (items.length > 1 && prettyLength(page()) > MARI_READ_OUTPUT_BUDGET) {
        items.pop();
        break;
      }
    }
    return page();
  }

  /** Every persona in the character shape `persona.get` returns. */
  private async personaCardRows(): Promise<Row[]> {
    return (await this.rawRows("characters")).filter((row) => row.library === "persona").map(personaCardRow);
  }

  /**
   * Saves new values for some of a card's extensions, as character.update or persona.update would store the card.
   * Used by the item-by-item actions (wardrobe, alternatives), which build the whole extension value themselves.
   */
  private async replaceCardExtension(
    id: string,
    card: { row: Row; data: Row; persona: boolean },
    values: Row,
    args: Row,
    context: { command: string; sessionId: string; cwd?: string },
  ): Promise<MariDbCommandResult> {
    const extensions = isRecord(card.data.extensions) ? card.data.extensions : {};
    const name = typeof card.data.name === "string" ? card.data.name : "";
    const nextData = { ...card.data, extensions: { ...extensions, ...values } };
    const existing = card.row;
    const shared = {
      id,
      comment: typeof existing.comment === "string" ? existing.comment : "",
      avatarPath: existing.avatarPath ?? null,
      createdAt: existing.createdAt,
      updatedAt: now(),
    };
    const row: Row = card.persona
      ? {
          ...shared,
          data: normalizePersonaCard({ ...nextData, name }),
          spriteFolderPath: null,
          library: "persona",
          embedding: existing.embedding ?? null,
        }
      : {
          ...shared,
          data: buildMinimalCharacterData(name, nextData, new Map()),
          spriteFolderPath: existing.spriteFolderPath ?? null,
        };
    return this.executeMutation(
      {
        kind: "replace",
        table: "characters",
        id,
        row,
        apply: firstBoolean(args, ["apply"]) === true,
        cascade: false,
        reason: firstString(args, ["reason"]) ?? null,
        cwd: context.cwd,
      },
      context.command,
      context.sessionId,
    );
  }

  /** A card for the item-by-item actions: a persona read as persona.get reads it, else a character row (#10212). */
  private async cardForExtensionOps(id: string): Promise<{ row: Row; data: Row; persona: boolean }> {
    const persona = await this.personaRawById(id);
    if (persona) {
      const stored = storedPersonaRow(persona);
      return { row: stored, data: storedCardBase(stored.data) ?? { name: "", extensions: {} }, persona: true };
    }
    const existing = await this.getRawById(getMeta("characters"), id);
    if (!existing) throw missingRecord("character", id, "character.search (or persona.search)");
    const data = tryParseJsonColumn(existing, "data");
    return { row: existing, data: isRecord(data) ? data : {}, persona: false };
  }

  /** Character-library cards only: persona cards share the table since storage format 12 (#10015). */
  private async characterCardRows(): Promise<Row[]> {
    return (await this.rawRows("characters")).filter((row) => row.library !== "persona");
  }

  /** A persona card's raw `characters` row, or null (also for a character card's id). */
  private async personaRawById(id: string): Promise<Row | null> {
    const row = await this.getRawById(getMeta("characters"), id);
    return row && row.library === "persona" ? row : null;
  }

  private async personaViewById(id: string): Promise<PersonaStorageRow | null> {
    const row = await this.personaRawById(id);
    return row ? personaRowFromStored({ ...row, isActive: "false" } as unknown as StoredPersonaRow) : null;
  }

  /**
   * Persona actions build flat-view rows and patches; the table stores the card in `data`. Fold the
   * request into a stored row first. A patch becomes a replace: a deep-merged `data` patch would
   * bring back fields the card leaves out when they are cleared.
   */
  private async executePersonaMutation(
    request: ParsedMutationRequest,
    command: string,
    sessionId: string,
  ): Promise<MariDbCommandResult> {
    const id = request.id;
    if (!id) throw new Error("persona mutation needs an id");
    // One read gives both the flat view and the card base, so they come from the same stored row.
    const storedRow = request.kind === "insert" ? null : await this.personaRawById(id);
    const base: PersonaStorageRow | null = storedRow
      ? personaRowFromStored({ ...storedRow, isActive: "false" } as unknown as StoredPersonaRow)
      : null;
    if (request.kind !== "insert" && !base) throw missingRecord("persona", id, "persona.search (or persona.list)");
    const changes = serializePersonaView((request.kind === "patch" ? request.patch : request.row) ?? {});
    const view = completePersonaRow({ ...(base ?? {}), ...changes, id } as PersonaStorageRow);
    const { patch: _patch, ...rest } = request;
    // Overlay the stored card so extensions the flat view does not carry survive the replace.
    const cardBase = storedRow ? storedCardBase(storedRow.data) : undefined;
    const { isActive: _isActive, ...card } = storedPersonaFromRow(view, cardBase);
    const stored: ParsedMutationRequest = {
      ...rest,
      table: "characters",
      kind: request.kind === "insert" ? "insert" : "replace",
      row: { ...card, spriteFolderPath: storedRow?.spriteFolderPath ?? null, library: "persona" } as unknown as Row,
    };
    return this.executeMutation(stored, command, sessionId);
  }

  private async rawRows(table: string): Promise<Row[]> {
    const meta = getMeta(table);
    const rows = (await this.db.select().from(meta.table as any)) as Row[];
    return rows.map((row) => ({ ...row }));
  }

  private async getRawById(meta: TableMeta, id: string): Promise<Row | null> {
    const pk = getPrimary(meta);
    const rows = (await this.db
      .select()
      .from(meta.table as any)
      .where(eq(meta.byKey.get(pk)!.column as any, id))) as Row[];
    return rows[0] ? { ...rows[0] } : null;
  }

  private async requireRawById(meta: TableMeta, id: string): Promise<Row> {
    const row = await this.getRawById(meta, id);
    if (!row) {
      // Every patch path lands here, so the refusal has to say what an id looks like and how
      // to find the real one, not just name the table (a 12b invented "shelley-the-snail").
      const [kind, lookup] = RECORD_LOOKUPS[meta.name] ?? [meta.name.replace(/_/g, " "), "its list action"];
      throw missingRecord(kind, id, lookup);
    }
    return row;
  }

  private journalDir() {
    return join(getFileStorageDir(), "journal");
  }

  private historyPath() {
    return join(this.journalDir(), "mari-db-history.jsonl");
  }

  private topLevelHelpText() {
    return [
      "Usage: mari <group> <command>",
      "Core code/workspace: mari code status|diff|check|health|reload",
      "Live app data:       mari db status|tables|list|get|search|insert|patch|replace|delete|transform|validate",
      "Customization:       mari themes list|active|get|create|update|set-active",
      "Images/media:        mari images connections|preview|generate|edit|assign|delete|list",
      "Creative data:       mari characters list|get|search|create|update|delete",
      "Creative data:       mari personas list|get|search|create|update|delete",
      "Creative data:       mari lorebooks list|get|get-entry <entry-id>|entries <lorebook-id>|search|create|update <lorebook-id>|add-entry <lorebook-id>|update-entry <entry-id>|delete-entry <entry-id>|link-character|unlink-character|delete",
      "Creative data:       mari presets list|get|sections <preset-id>|get-section <id>|groups|get-group|choice-blocks|get-choice-block|add-section|update-section|delete-section|add-group|update-group|delete-group|add-choice-block|update-choice-block|delete-choice-block|create|update",
      "Chats (read-only):   mari chats list|get|messages|search",
      "Fandom/Wikipedia:    mari wiki find-wikis|search-all|search|get-page|sections|category|site-info",
      "Discovery:           mari <group> --help or mari <group> <command> --help",
      "Writes dry-run by default where supported; --apply saves reversible changes and shows a Keep/Restore review card.",
    ].join("\n");
  }

  private charactersHelpText() {
    return [
      "Usage: mari characters <command>",
      "Read:  list [--limit <n>] [--offset <n>] [--search <text>]",
      "Read:  get <id>",
      "Read:  search <query> [--limit <n>]",
      "Write: create (--name <name> [--summary <text>] [--description <text>] [--personality <text>] [--scenario <text>] [--first-mes <text>] [--creator-notes <text>] [--backstory <text>] [--appearance <text>] [--about-me <text>] [--public-face <text>] [--tags <t1,t2,...>] [--comment <text>] | --json '<data_json>' | --json-file <path>) [--apply] [--reason <text>]",
      "       --backstory, --appearance, --about-me and --public-face write to matching data.extensions fields",
      "Write: update <id> [--name <name>] [--summary <text>] [--description <text>] [--personality <text>] [--scenario <text>] [--first-mes <text>] [--creator-notes <text>] [--backstory <text>] [--appearance <text>] [--about-me <text>] [--public-face <text>] [--tags <t1,t2,...>] [--comment <text>] [--json '<data_json>' | --json-file <path>] [--apply] [--reason <text>]",
      "Write: delete <id> [--apply] [--reason <text>]",
      "Writes dry-run by default; --apply saves reversible changes and shows a Keep/Restore review card.",
    ].join("\n");
  }

  private personasHelpText() {
    return [
      "Usage: mari personas <command>",
      "Read:  list [--limit <n>] [--offset <n>]",
      "Read:  get <id>",
      "Read:  search <query> [--limit <n>]",
      "Write: create --name <name> [--description <text>] [--personality <text>] [--scenario <text>] [--backstory <text>] [--appearance <text>] [--phonetic-name <text>] [--convo-display-name <text>] [--about-me <text>] [--public-face <text>] [--convo-behavior <text-or-json>] [--comment <text>] [--creator <text>] [--creator-notes <text>] [--apply] [--reason <text>]",
      "Write: update <id> [--name <name>] [--description <text>] [--personality <text>] [--scenario <text>] [--backstory <text>] [--appearance <text>] [--phonetic-name <text>] [--convo-display-name <text>] [--about-me <text>] [--public-face <text>] [--convo-behavior <text-or-json>] [--tags <t1,t2,...>] [--comment <text>] [--creator <text>] [--creator-notes <text>] [--apply] [--reason <text>]",
      "Write: delete <id> [--apply] [--reason <text>]",
      "Writes dry-run by default; --apply saves reversible changes and shows a Keep/Restore review card.",
    ].join("\n");
  }

  private lorebooksHelpText() {
    return [
      "Usage: mari lorebooks <command>",
      "Read:  list [--limit <n>] [--offset <n>] [--global] [--character <id>]",
      "Read:  get <id>",
      "Read:  entries <lorebook-id> [--limit <n>] [--offset <n>] [--entry-id <entry-id>]",
      "Read:  get-entry <entry-id>",
      "Read:  search <query> [--limit <n>]",
      "Write: create --name <name> [--description <text>] [--category <text>] [--global] [--apply] [--reason <text>]",
      "Write: update <id> [--name <name>] [--description <text>] [--category <text>] [--tags <t1,t2,...>] [--global] [--enable] [--disable] [--apply] [--reason <text>]",
      "Write: add-entry <lorebook-id> --name <name> [--content <text>] [--keys <k1,k2,...>] [--secondary-keys <k1,k2,...>] [--description <text>] [--tag <tag>] [--selective] [--selective-logic <and|and_all|or|not|not_all>] [--match-whole-words] [--case-sensitive] [--use-regex] [--outlet-name <name>] [--folder-id <folder-id>] [--apply] [--reason <text>]",
      "Write: update-entry <entry-id> [--name <name>] [--content <text>] [--keys <k1,k2,...>] [--secondary-keys <k1,k2,...>] [--description <text>] [--tag <tag>] [--outlet-name <name>] [--enable] [--disable] [--constant] [--no-constant] [--selective] [--no-selective] [--selective-logic <and|and_all|or|not|not_all>] [--match-whole-words] [--no-match-whole-words] [--case-sensitive] [--no-case-sensitive] [--use-regex] [--no-use-regex] [--order <n>] [--folder-id <folder-id>|none] [--apply] [--reason <text>]",
      "Write: delete-entry <entry-id> [--apply] [--reason <text>]",
      "Write: link-character <lorebook-id> --character <character-id> [--apply] [--reason <text>]",
      "Write: unlink-character <lorebook-id> --character <character-id> [--apply] [--reason <text>]",
      "Write: delete <id> [--cascade] [--apply] [--reason <text>]",
      "Writes dry-run by default; --apply saves reversible changes and shows a Keep/Restore review card.",
    ].join("\n");
  }

  private chatsHelpText() {
    return [
      "Usage: mari chats <command>",
      "Read:  list [--limit <n>] [--offset <n>] [--character <id>]",
      "Read:  get <id>",
      "Read:  messages <chat-id> [--last <n> | --after-post <n>] [--limit <n>] [--offset <n>] [--tail]",
      "       --last counts back from the newest post; --after-post uses the 1-indexed #post shown in chat.",
      "       Add --limit and advance --offset to page within either requested range.",
      "Read:  search <query> [--limit <n>]",
      "All chat commands are read-only.",
    ].join("\n");
  }

  private codeHelpText() {
    return [
      "Usage: mari code <command>",
      "status                 Show workspace, runtime, git status, changed files, and diff stat.",
      "diff [--patch]          Show changed files and git diff --stat. Add --patch for a truncated patch.",
      "diff --cached [--patch] Show staged changed files and diff summary.",
      "check [--changed]       Run validation. --changed currently falls back to baseline pnpm check.",
      "health                 Show server/runtime health and database validation status.",
      "reload request --kind client|server|full --reason <text> [--resume]",
      "continue <run-id>       Planned durable resume command; not implemented yet.",
      "Examples:",
      "  mari code status",
      "  mari code diff --patch",
      "  mari code check",
      '  mari code reload request --kind server --reason "Server route changed" --resume',
    ].join("\n");
  }

  private codeReloadHelpText() {
    return [
      "Usage: mari code reload request --kind client|server|full --reason <text> [--resume]",
      "Records that a reload/restart is needed and returns manual resume instructions for this build.",
      "Automatic suspend/resume cards are planned for the durable workspace-runs phase.",
    ].join("\n");
  }

  private themeHelpText() {
    return [
      "Usage: mari themes <command>",
      "Read: list [--active] [--limit <n>], active, get <id>",
      "Write: create --name <name> (--css <css> | --css-file <path>) [--activate] [--apply] [--reason <text>]",
      "Write: update <id> [--name <name>] [--css <css> | --css-file <path>] [--apply] [--reason <text>]",
      "Write: set-active <id|none> [--apply] [--reason <text>]",
      "Writes dry-run by default; --apply saves reversible changes and shows a Keep/Restore review card.",
    ].join("\n");
  }

  private helpText() {
    return [
      "Usage: mari db <command>",
      "Discovery: status, tables, schema <table>, counts, data-dir, now, new-id",
      "Read: list <table>, get <table> <id>, select <table> --where <expr>, search <table|all> <query>, validate [--table <table>]",
      "Where: row.field and row['field'] with comparisons, &&, ||, !, parentheses, and safe string/array methods (includes, startsWith, endsWith, case conversion, trim); arbitrary code and calls are rejected",
      "Write: insert|patch|replace|delete|transform ... (dry-run by default; --apply saves reversible changes and shows a Keep/Restore review card)",
      "Use -- before positional arguments that match option names, with options first: mari db get --parsed -- characters --apply",
      "Transform scripts use an OS sandbox where supported; on other systems, reviewed local scripts remain available only with MARI_DB_ALLOW_UNSAFE_TRANSFORMS=true.",
      `Known tables: ${FILE_BACKED_TABLES.slice(0, 8).join(", ")} ... (${FILE_BACKED_TABLES.length})`,
      `Journal directory: ${this.journalDir()} (${basename(getFileStorageDir())})`,
    ].join("\n");
  }
}

let singleton: MariDbService | null = null;
let singletonDb: DB | null = null;
export function getMariDbService(db: DB) {
  if (!singleton || singletonDb !== db) {
    singleton = new MariDbService(db);
    singletonDb = db;
  }
  return singleton;
}
