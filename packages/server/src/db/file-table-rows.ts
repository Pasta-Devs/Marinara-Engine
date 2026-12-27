// The file-native store without the disk: the table lists, cascades and table metadata, and the row work its queries
// do (normalizing and serializing rows, unique checks, ordering, conditions, joins and projection). Nothing here imports
// a Node module; db/file-table-store.ts keeps the rows in memory, platform/file-table-disk.ts reads and writes the files,
// and file-backed-store.ts re-exports these.
import { matchesAllCardSearchTags } from "@marinara-engine/shared";
import * as schema from "./schema/index.js";
import { isFileCondition, isFileOrdering, type FileCondition, type FileOrdering } from "./file-query.js";
import { LEGACY_PERSONA_TABLE_NAMES, legacyPersonaTables } from "./legacy-persona-tables.js";
import {
  getFileTableConfig,
  FileUniqueConstraintError,
  isFileColumn,
  isFileTable,
  type AnyFileColumn,
  type AnyFileTable,
} from "./file-schema.js";
import { parseJsonRecord } from "../utils/large-json.js";
import { isPackedVector, packVector, vectorNumbers } from "../utils/packed-vector.js";

export type Row = any;
export type Table = AnyFileTable;
type Column = AnyFileColumn;
export type Projection = Record<string, unknown>;
export type Condition = FileCondition | undefined;
export type Ordering = FileOrdering | Column;

export type ColumnMeta = {
  key: string;
  dbName: string;
  column: Column;
  primary: boolean;
  hasDefault: boolean;
  defaultValue: unknown;
};

export type TableMeta = {
  name: string;
  table: Table;
  columns: ColumnMeta[];
  byKey: Map<string, ColumnMeta>;
  byDbName: Map<string, ColumnMeta>;
  primaryKey: string | null;
  uniqueConstraints: Array<{ keys: string[]; when?: (row: Row) => boolean }>;
};

export type RowContext = {
  rows: Record<string, Row>;
  baseTable: string;
  joined: boolean;
};

export type JoinSpec = {
  table: TableMeta;
  condition: Condition;
};

// The persona tables are retired in format 12 (RETIRED_FILE_BACKED_TABLES): still loaded so their rows
// can be merged into the character tables. No comment goes inside the list: the launcher regression
// parses it by commas.
const BUILT_IN_FILE_BACKED_TABLES = [
  // Saves write tables in this order. Summary entries go before chats: a chat row that no longer holds its
  // summaryEntries (#10629) must never reach disk before the rows that now hold them.
  "chat_summary_entries",
  "chat_summary_embeddings",
  "chats",
  "messages",
  "message_swipes",
  "conversation_call_sessions",
  "conversation_call_messages",
  "conversation_call_sounds",
  "characters",
  "character_card_versions",
  "personas",
  "persona_card_versions",
  "character_groups",
  "persona_groups",
  "noodle_accounts",
  "noodle_posts",
  "noodle_account_subscriptions",
  "noodle_post_unlocks",
  "noodle_interactions",
  "noodler_creator_reply_claims",
  "noodler_prepared_posts",
  "noodler_automatic_attempts",
  "noodler_reserve_state",
  "noodler_fan_activity_state",
  "noodle_activity_digests",
  "noodle_refresh_runs",
  "slurp_accounts",
  "slurp_posts",
  "slurp_account_subscriptions",
  "slurp_post_unlocks",
  "slurp_interactions",
  "slurp_creator_reply_claims",
  "slurp_prepared_posts",
  "slurp_automatic_attempts",
  "slurp_reserve_state",
  "slurp_fan_activity_state",
  "slurp_activity_digests",
  "slurp_refresh_runs",
  "lorebooks",
  "lorebook_character_links",
  "lorebook_persona_links",
  "lorebook_folders",
  "lorebook_entries",
  "lorebook_entry_activation_stats",
  "prompt_presets",
  "prompt_groups",
  "prompt_sections",
  "choice_blocks",
  "api_connections",
  "connection_accounts",
  "assets",
  "agent_configs",
  "agent_runs",
  "agent_memory",
  "custom_tools",
  "game_state_snapshots",
  "spatial_context_snapshots",
  "capability_documents",
  "game_engine_state",
  "game_checkpoints",
  "game_scene_videos",
  "game_turn_storyboards",
  "game_turn_storyboard_keyframes",
  "game_dice_pools",
  "game_world_snapshots",
  "game_rulesets",
  "game_ruleset_catalogs",
  "game_tile_packs",
  "game_creature_packs",
  "game_board_packs",
  "game_worlds",
  "regex_scripts",
  "chat_images",
  "character_images",
  "persona_images",
  "gallery_folders",
  "global_images",
  "custom_emojis",
  "custom_stickers",
  "ooc_influences",
  "conversation_notes",
  "message_trash",
  "memory_chunks",
  "advanced_memory_records",
  "chat_folders",
  "api_connection_folders",
  "custom_themes",
  "app_settings",
  "achievement_unlocks",
  "chat_presets",
  "prompt_overrides",
  "installed_extensions",
  "library_folders",
  "mari_instructions",
  "mari_workspace_context",
] as const;

/**
 * The Engine's own tables keep their literal-union type so CASCADES and other
 * table-name constants stay compile-checked. The runtime list is a widened copy
 * because capability packages register their own tables into a live store
 * (registerTables): every consumer that walks "all file-backed tables" — the
 * flush loop, the manifest, the Mari db tooling — must see them, and an
 * `as const` tuple could never grow.
 */
export type FileBackedTable = (typeof BUILT_IN_FILE_BACKED_TABLES)[number];
/**
 * The registry itself. Module-private because the ONLY sanctioned way to grow
 * it is registerTables, which validates the name and updates every companion
 * registry in the same breath; an outside push would land a name in the flush
 * loop with no metadata and no shard classification.
 */
const fileBackedTables: string[] = [...BUILT_IN_FILE_BACKED_TABLES];
export const FILE_BACKED_TABLES: readonly string[] = fileBackedTables;

/**
 * Tables an older storage format wrote and this one only reads, once, to merge them elsewhere
 * (format 12: the persona family into the character tables). They stay registered so the normal
 * per-file recovery loads them, and are empty in memory after initialize(). Nothing at runtime
 * reads or writes them; tooling that lists tables (Mari's db CLI, exports) skips them.
 */
export const RETIRED_FILE_BACKED_TABLES: ReadonlySet<string> = new Set<string>(LEGACY_PERSONA_TABLE_NAMES);

// #5302: every file-backed table uses the existing crash-safe shard pipeline.
// Order remains significant for messages/swipes because swipe ownership is
// resolved through the parent-message index.
export const SHARDED_TABLES: readonly string[] = FILE_BACKED_TABLES;

/**
 * Child tables group by their stable owner. Every unlisted table uses its
 * declared primary key, which is the explicit one-record-per-key strategy.
 */
const SHARD_KEY_COLUMNS: Record<string, string> = {
  messages: "chatId",
  conversation_call_sessions: "chatId",
  conversation_call_messages: "chatId",
  character_card_versions: "characterId",
  persona_card_versions: "personaId",
  noodle_posts: "authorAccountId",
  noodle_account_subscriptions: "creatorAccountId",
  noodle_post_unlocks: "postId",
  noodle_interactions: "postId",
  noodler_creator_reply_claims: "postId",
  noodler_prepared_posts: "creatorAccountId",
  slurp_posts: "authorAccountId",
  slurp_account_subscriptions: "creatorAccountId",
  slurp_post_unlocks: "postId",
  slurp_interactions: "postId",
  slurp_creator_reply_claims: "postId",
  slurp_prepared_posts: "creatorAccountId",
  lorebook_character_links: "lorebookId",
  lorebook_persona_links: "lorebookId",
  lorebook_folders: "lorebookId",
  lorebook_entries: "lorebookId",
  lorebook_entry_activation_stats: "lorebookId",
  prompt_groups: "presetId",
  prompt_sections: "presetId",
  choice_blocks: "presetId",
  agent_runs: "chatId",
  agent_memory: "chatId",
  game_state_snapshots: "chatId",
  spatial_context_snapshots: "chatId",
  game_engine_state: "chatId",
  game_checkpoints: "chatId",
  game_scene_videos: "chatId",
  game_turn_storyboards: "chatId",
  game_turn_storyboard_keyframes: "storyboardId",
  game_dice_pools: "chatId",
  game_world_snapshots: "chatId",
  chat_images: "chatId",
  character_images: "characterId",
  persona_images: "personaId",
  ooc_influences: "targetChatId",
  conversation_notes: "targetChatId",
  message_trash: "chatId",
  memory_chunks: "chatId",
  advanced_memory_records: "chatId",
  chat_summary_entries: "chatId",
  chat_summary_embeddings: "chatId",
  mari_workspace_context: "chatId",
};
// Deliberately mutable, unlike the arrays it mirrors: SHARDED_TABLES aliases
// FILE_BACKED_TABLES, so a registered table becomes "sharded" by array identity
// the instant it is pushed. If this set were the module-load snapshot it once
// was, the load, flush and delete paths would each classify that same table
// differently. Registration writes both, together, or neither.
export const SHARDED_TABLE_SET = new Set<string>(SHARDED_TABLES);

export const WINDOWS_RESERVED_BASENAMES = new Set([
  "CON",
  "PRN",
  "AUX",
  "NUL",
  "COM1",
  "COM2",
  "COM3",
  "COM4",
  "COM5",
  "COM6",
  "COM7",
  "COM8",
  "COM9",
  "LPT1",
  "LPT2",
  "LPT3",
  "LPT4",
  "LPT5",
  "LPT6",
  "LPT7",
  "LPT8",
  "LPT9",
]);

/**
 * Shard for child rows whose parent is unknown (orphans in corrupt installs).
 * Chosen to encode to itself for a readable filename; a real owner key equal
 * to this string would merely share the file — rows carry their own keys, so
 * grouping and loading stay unambiguous.
 */
export const UNASSIGNED_SHARD_KEY = "orphaned-rows";

const FILE_BACKED_TABLE_SET = new Set<string>(FILE_BACKED_TABLES);

// Parent→child delete graph. Exported as the single source of truth: the Mari
// DB CLI (services/mari-db) consumes it for cascade deletes and its
// dangling-reference validator, so every new relation added here reaches both.
/**
 * Tables whose rows are claims against a provider budget: a commit that survives in memory
 * but not on disk would hand back capacity that was already spent, so these flush durably
 * at commit instead of on the batched timer.
 */
export const DURABLE_ON_COMMIT_TABLES = new Set<string>([
  "noodler_automatic_attempts",
  "noodler_creator_reply_claims",
  "noodler_reserve_state",
  "noodler_prepared_posts",
  "noodler_fan_activity_state",
  "slurp_automatic_attempts",
  "slurp_creator_reply_claims",
  "slurp_reserve_state",
  "slurp_prepared_posts",
  "slurp_fan_activity_state",
]);

/**
 * Anchor prefix an experience-state import stamps on a row whose exported anchor is not a
 * message of the DESTINATION chat (#5405) — a campaign replayed into a different chat, or one
 * whose anchor message was deleted before the re-import.
 *
 * Two properties make it load-bearing rather than cosmetic:
 *   - The `messages -> game_engine_state` cascade below matches on `messageId` ALONE, never
 *     scoped by chatId. Storing the caller-supplied id verbatim would let the SOURCE chat's
 *     message deletions silently destroy the imported campaign in the destination chat.
 *     A prefixed id can never equal a real `messages.id`, so no cascade can ever match it.
 *   - The row is still perfectly usable: the experience-state GET falls back to the latest
 *     committed/latest row when the visible anchor has no save of its own, which is exactly
 *     how an imported campaign becomes playable.
 * These anchors are therefore DANGLING BY DESIGN, which is why the
 * `game_engine_state.messageId` cascade is listed in CASCADE_DANGLING_EXEMPT_PREFIXES below —
 * otherwise `mari db validate` would report every imported row as an integrity error.
 */
export const IMPORTED_GAME_ENGINE_ANCHOR_PREFIX = "imported:";

/**
 * Child references that are DANGLING BY DESIGN and must not be reported as integrity errors.
 * Keyed by `<child table>.<child key>` of the CASCADES entry they exempt; a ref starting with
 * the mapped prefix is skipped by the dangling-reference walks in `MariDbService.validate` and
 * `validateTouchedRows`. Keep this list tiny — the default must stay "a dangling ref is a bug".
 */
export const CASCADE_DANGLING_EXEMPT_PREFIXES: Readonly<Record<string, string>> = {
  "game_engine_state.messageId": IMPORTED_GAME_ENGINE_ANCHOR_PREFIX,
};

export const CASCADES: Array<{ parent: FileBackedTable; child: FileBackedTable; parentKey: string; childKey: string }> =
  [
    {
      parent: "noodle_accounts",
      child: "noodle_account_subscriptions",
      parentKey: "id",
      childKey: "viewerAccountId",
    },
    {
      parent: "noodle_accounts",
      child: "noodle_account_subscriptions",
      parentKey: "id",
      childKey: "creatorAccountId",
    },
    { parent: "noodle_accounts", child: "noodle_post_unlocks", parentKey: "id", childKey: "viewerAccountId" },
    { parent: "noodle_accounts", child: "noodle_accounts", parentKey: "id", childKey: "noodleAccountId" },
    { parent: "noodle_accounts", child: "noodle_posts", parentKey: "id", childKey: "authorAccountId" },
    { parent: "noodle_posts", child: "noodle_post_unlocks", parentKey: "id", childKey: "postId" },
    { parent: "noodle_posts", child: "noodle_interactions", parentKey: "id", childKey: "postId" },
    { parent: "noodle_posts", child: "noodler_creator_reply_claims", parentKey: "id", childKey: "postId" },
    {
      parent: "noodle_accounts",
      child: "noodler_creator_reply_claims",
      parentKey: "id",
      childKey: "creatorAccountId",
    },
    { parent: "noodle_accounts", child: "noodler_prepared_posts", parentKey: "id", childKey: "creatorAccountId" },
    {
      parent: "slurp_accounts",
      child: "slurp_account_subscriptions",
      parentKey: "id",
      childKey: "viewerAccountId",
    },
    {
      parent: "slurp_accounts",
      child: "slurp_account_subscriptions",
      parentKey: "id",
      childKey: "creatorAccountId",
    },
    { parent: "slurp_accounts", child: "slurp_post_unlocks", parentKey: "id", childKey: "viewerAccountId" },
    { parent: "slurp_accounts", child: "slurp_accounts", parentKey: "id", childKey: "slurpSourceAccountId" },
    { parent: "slurp_accounts", child: "slurp_posts", parentKey: "id", childKey: "authorAccountId" },
    { parent: "slurp_posts", child: "slurp_post_unlocks", parentKey: "id", childKey: "postId" },
    { parent: "slurp_posts", child: "slurp_interactions", parentKey: "id", childKey: "postId" },
    { parent: "slurp_posts", child: "slurp_creator_reply_claims", parentKey: "id", childKey: "postId" },
    {
      parent: "slurp_interactions",
      child: "slurp_interactions",
      parentKey: "id",
      childKey: "parentInteractionId",
    },
    {
      parent: "slurp_interactions",
      child: "slurp_creator_reply_claims",
      parentKey: "id",
      childKey: "parentInteractionId",
    },
    {
      parent: "slurp_interactions",
      child: "slurp_creator_reply_claims",
      parentKey: "id",
      childKey: "replyInteractionId",
    },
    {
      parent: "slurp_accounts",
      child: "slurp_creator_reply_claims",
      parentKey: "id",
      childKey: "creatorAccountId",
    },
    { parent: "slurp_accounts", child: "slurp_prepared_posts", parentKey: "id", childKey: "creatorAccountId" },
    { parent: "chats", child: "messages", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "conversation_call_sessions", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "conversation_call_messages", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "agent_runs", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "agent_memory", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "chat_images", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "memory_chunks", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "advanced_memory_records", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "chat_summary_entries", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "chat_summary_embeddings", parentKey: "id", childKey: "chatId" },
    // #5073: a Mari workspace chat's attached context is scoped to it and must
    // not outlive it (a leaked shard + stale injection into a reused chat id).
    { parent: "chats", child: "mari_workspace_context", parentKey: "id", childKey: "chatId" },
    // The influences/notes schemas declare onDelete: cascade on BOTH chat
    // FKs, but the graph never carried them — the rows outlived their chats
    // (invisible inside the old monolith; a permanent leaked shard file once
    // the tables sharded, and stale injections if a chat id is ever reused).
    { parent: "chats", child: "ooc_influences", parentKey: "id", childKey: "sourceChatId" },
    { parent: "chats", child: "ooc_influences", parentKey: "id", childKey: "targetChatId" },
    { parent: "chats", child: "conversation_notes", parentKey: "id", childKey: "sourceChatId" },
    { parent: "chats", child: "conversation_notes", parentKey: "id", childKey: "targetChatId" },
    { parent: "chats", child: "message_trash", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_state_snapshots", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "spatial_context_snapshots", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_engine_state", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_checkpoints", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_scene_videos", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_turn_storyboards", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_dice_pools", parentKey: "id", childKey: "chatId" },
    { parent: "chats", child: "game_world_snapshots", parentKey: "id", childKey: "chatId" },
    {
      parent: "game_turn_storyboards",
      child: "game_turn_storyboard_keyframes",
      parentKey: "id",
      childKey: "storyboardId",
    },
    { parent: "messages", child: "message_swipes", parentKey: "id", childKey: "messageId" },
    // Game rows must not outlive their message: mirrors the application-level
    // cleanup in chats.storage.ts deleteGameStateForMessages(), which deletes
    // checkpoints (by snapshotId and messageId), snapshots, and engine state
    // whenever messages are removed.
    { parent: "messages", child: "game_state_snapshots", parentKey: "id", childKey: "messageId" },
    { parent: "messages", child: "spatial_context_snapshots", parentKey: "id", childKey: "messageId" },
    { parent: "messages", child: "game_checkpoints", parentKey: "id", childKey: "messageId" },
    // A pool row is the record of what ONE turn was dealt. A rewind that removes the
    // message removes the turn, so the row must go with it: left behind, it would be the
    // "latest" row the next turn refills from, and the chat would resume from a queue
    // belonging to a turn that no longer exists.
    { parent: "messages", child: "game_dice_pools", parentKey: "id", childKey: "messageId" },
    // Matched on messageId ALONE — never scoped by chatId. See
    // IMPORTED_GAME_ENGINE_ANCHOR_PREFIX above for why the experience-state import must not
    // store a foreign chat's message ids verbatim, and for its validate() exemption.
    { parent: "messages", child: "game_engine_state", parentKey: "id", childKey: "messageId" },
    { parent: "game_state_snapshots", child: "game_checkpoints", parentKey: "id", childKey: "snapshotId" },
    { parent: "conversation_call_sessions", child: "conversation_call_messages", parentKey: "id", childKey: "callId" },
    { parent: "characters", child: "character_card_versions", parentKey: "id", childKey: "characterId" },
    { parent: "characters", child: "character_images", parentKey: "id", childKey: "characterId" },
    { parent: "lorebooks", child: "lorebook_character_links", parentKey: "id", childKey: "lorebookId" },
    { parent: "lorebooks", child: "lorebook_persona_links", parentKey: "id", childKey: "lorebookId" },
    { parent: "lorebooks", child: "lorebook_folders", parentKey: "id", childKey: "lorebookId" },
    { parent: "lorebooks", child: "lorebook_entries", parentKey: "id", childKey: "lorebookId" },
    { parent: "lorebook_entries", child: "lorebook_entry_activation_stats", parentKey: "id", childKey: "entryId" },
    { parent: "prompt_presets", child: "prompt_groups", parentKey: "id", childKey: "presetId" },
    { parent: "prompt_presets", child: "prompt_sections", parentKey: "id", childKey: "presetId" },
    { parent: "prompt_presets", child: "choice_blocks", parentKey: "id", childKey: "presetId" },
    { parent: "agent_configs", child: "agent_runs", parentKey: "id", childKey: "agentConfigId" },
    { parent: "agent_configs", child: "agent_memory", parentKey: "id", childKey: "agentConfigId" },
  ];

export const SET_NULL_RELATIONS: Array<{
  parent: FileBackedTable;
  child: FileBackedTable;
  parentKey: string;
  childKey: string;
}> = [
  { parent: "chat_images", child: "game_turn_storyboard_keyframes", parentKey: "id", childKey: "chatImageId" },
  {
    parent: "game_scene_videos",
    child: "game_turn_storyboard_keyframes",
    parentKey: "id",
    childKey: "sceneVideoId",
  },
  {
    parent: "spatial_context_snapshots",
    child: "game_checkpoints",
    parentKey: "id",
    childKey: "spatialSnapshotId",
  },
];

const tableMetasByObject = new WeakMap<object, TableMeta>();
const columnMetasByObject = new WeakMap<object, ColumnMeta>();
const tableMetasByName = new Map<string, TableMeta>();

/** Live lookup, so consumers that snapshot the schema at load still see package tables registered later. */
export function getRegisteredFileTable(name: string): Table | undefined {
  return tableMetasByName.get(name)?.table;
}

export function tableNameOf(table: Table): string {
  return getFileTableConfig(table).name;
}

/**
 * Table names become filesystem paths (`tables/<name>.json`, `tables/<name>/`)
 * with no further escaping anywhere in platform/file-table-disk.ts, so this is the ONLY thing
 * standing between a package-declared name and an arbitrary write outside the
 * data directory. Allow exactly what the Engine's own names already look like:
 * lowercase snake_case, no dots, no separators, no traversal, and short enough
 * that `<name>.json` plus a shard filename stays inside path limits. Windows
 * reserved basenames are excluded because Windows blocks them with any
 * extension. Returns null when the name is acceptable.
 */
export function fileBackedTableNameRejection(name: string): string | null {
  if (typeof name !== "string" || name.length === 0) return "table name is empty";
  if (name.length > 64) return "table name is longer than 64 characters";
  if (!/^[a-z][a-z0-9_]*$/.test(name)) return "table name must match /^[a-z][a-z0-9_]*$/";
  if (WINDOWS_RESERVED_BASENAMES.has(name.toUpperCase())) return "table name is reserved by Windows";
  return null;
}

/** Shared shape work for schema-declared and package-registered tables alike;
 *  the unique-constraint validation is the part neither may skip. */
export function buildFileTableMetadata(table: AnyFileTable, name: string): TableMeta {
  const tableConfig = getFileTableConfig(table);
  const columns: ColumnMeta[] = tableConfig.columns.map((column) => ({
    key: column.key,
    dbName: column.name,
    column,
    primary: column.primary,
    hasDefault: column.hasDefault,
    defaultValue: column.defaultValue,
  }));
  const meta: TableMeta = {
    name,
    table,
    columns,
    byKey: new Map(columns.map((column) => [column.key, column])),
    byDbName: new Map(columns.map((column) => [column.dbName, column])),
    primaryKey: columns.find((column) => column.primary)?.key ?? null,
    uniqueConstraints: tableConfig.uniqueConstraints.map((constraint) => ({
      keys: [...constraint.keys],
      when: constraint.when,
    })),
  };
  for (const constraint of meta.uniqueConstraints) {
    if (constraint.keys.length === 0 || constraint.keys.some((key) => !meta.byKey.has(key))) {
      throw new Error(`[file-storage] Invalid unique key metadata for ${name}: ${constraint.keys.join(", ")}`);
    }
  }
  return meta;
}

function buildTableMetadata() {
  for (const candidate of [...Object.values(schema), ...Object.values(legacyPersonaTables)]) {
    if (!isFileTable(candidate)) continue;
    const table = candidate;
    const name = tableNameOf(table);
    if (!FILE_BACKED_TABLE_SET.has(name)) continue;
    const meta = buildFileTableMetadata(table, name);
    tableMetasByObject.set(table, meta);
    tableMetasByName.set(name, meta);
    for (const column of meta.columns) {
      columnMetasByObject.set(column.column, column);
    }
  }

  const missing = FILE_BACKED_TABLES.filter((table) => !tableMetasByName.has(table));
  if (missing.length > 0) {
    throw new Error(`[file-storage] Missing schema metadata for: ${missing.join(", ")}`);
  }
}

buildTableMetadata();

/**
 * Adds a package table to every registry at once. Only FileTableStore.registerTables calls it, once it has checked the
 * name and built the metadata.
 */
export function registerFileTableMetadata(candidate: AnyFileTable, name: string, meta: TableMeta) {
  tableMetasByObject.set(candidate, meta);
  tableMetasByName.set(name, meta);
  for (const column of meta.columns) columnMetasByObject.set(column.column, column);
  fileBackedTables.push(name);
  FILE_BACKED_TABLE_SET.add(name);
  SHARDED_TABLE_SET.add(name);
}

function defaultForColumn(column: ColumnMeta) {
  if (column.hasDefault) return typeof column.defaultValue === "function" ? column.defaultValue() : column.defaultValue;
  return null;
}

/**
 * Columns whose JSON-array-of-floats string values are held in memory as
 * typed arrays (#5592): Float32Array when its numbers give the text back,
 * Float64Array otherwise. Embeddings are the single largest block in a
 * heavy profile's heap: a local model's 384 numbers are 5 to 8 KB of text and
 * 1.5 KB of off-V8-heap ArrayBuffer, and recall consumes the vector directly
 * instead of JSON.parsing every chunk per query. On disk nothing changes:
 * rows are serialized back to the exact original text (packVectorValue packs
 * only when the round trip is byte-identical), so this needs no
 * STORAGE_VERSION bump and no migration.
 */
export const VECTOR_TEXT_COLUMNS: Record<string, ReadonlySet<string>> = {
  memory_chunks: new Set(["embedding"]),
  advanced_memory_records: new Set(["embedding"]),
  lorebook_entries: new Set(["embedding"]),
  chat_summary_embeddings: new Set(["embedding"]),
};

function packVectorValue(value: unknown): unknown {
  if (typeof value !== "string" || value.length < 2 || value.charCodeAt(0) !== 91 /* "[" */) return value;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length === 0) return value;
    // Pack only when re-serialization is byte-identical, so a flush can never
    // rewrite a stored value — non-canonical text (e.g. "1.0") stays a string.
    // The parsed array is checked, not the packed vector: vectorNumbers gives
    // exactly these numbers back, so both serialize to the same text.
    if (JSON.stringify(parsed) !== value) return value;
    return parsed.every((entry): entry is number => typeof entry === "number") ? packVector(parsed) : value;
  } catch {
    return value;
  }
}

/** A value an update writes to column `key`, as the store keeps it in memory. */
export function residentValue(meta: TableMeta, key: string, value: unknown): unknown {
  return VECTOR_TEXT_COLUMNS[meta.name]?.has(key) ? packVectorValue(value) : value;
}

/**
 * Serialize rows for a shard/table file, restoring packed vector columns to
 * their original strings. A packed vector would otherwise stringify as
 * an index-keyed object and corrupt the shard. Tables without vector columns
 * pass through with zero copying.
 */
export function serializeTableRows(table: string, rows: Row[]): string {
  const vectorColumns = VECTOR_TEXT_COLUMNS[table];
  if (!vectorColumns) return JSON.stringify(rows);
  return JSON.stringify(
    rows.map((row) => {
      for (const key of vectorColumns) {
        if (isPackedVector(row[key])) return unpackVectorColumns(table, { ...row });
      }
      return row;
    }),
  );
}

export function normalizeRow(meta: TableMeta, row: Row) {
  const vectorColumns = VECTOR_TEXT_COLUMNS[meta.name];
  const normalized: Row = {};
  for (const column of meta.columns) {
    if (Object.prototype.hasOwnProperty.call(row, column.key)) {
      normalized[column.key] = row[column.key] ?? null;
    } else if (Object.prototype.hasOwnProperty.call(row, column.dbName)) {
      normalized[column.key] = row[column.dbName] ?? null;
    } else {
      normalized[column.key] = defaultForColumn(column);
    }
    if (vectorColumns?.has(column.key)) {
      normalized[column.key] = packVectorValue(normalized[column.key]);
    }
  }
  return normalized;
}

export function prepareInsertRow(meta: TableMeta, row: Row) {
  const normalized = normalizeRow(meta, row);
  for (const key of Object.keys(row)) {
    if (!meta.byKey.has(key) && !meta.byDbName.has(key)) {
      normalized[key] = row[key];
    }
  }
  return normalized;
}

export function normalizeConflictTargets(target: unknown) {
  const targets = Array.isArray(target) ? target : target ? [target] : [];
  return targets.map((entry) => getColumnMeta(entry)?.key).filter((entry): entry is string => Boolean(entry));
}

export function findMatchingRowIndex(rows: Row[], row: Row, columns: string[]) {
  return rows.findIndex((existing) => columns.every((column) => existing[column] === row[column]));
}

function declaredUniqueConstraints(meta: TableMeta) {
  return [...(meta.primaryKey ? [{ keys: [meta.primaryKey] }] : []), ...meta.uniqueConstraints] as Array<{
    keys: string[];
    when?: (row: Row) => boolean;
  }>;
}

export function findUniqueViolation(meta: TableMeta, rows: Row[], row: Row, excludedIndex = -1) {
  for (const constraint of declaredUniqueConstraints(meta)) {
    if (constraint.when && !constraint.when(row)) continue;
    const duplicateIndex = rows.findIndex(
      (existing, index) =>
        index !== excludedIndex &&
        (!constraint.when || constraint.when(existing)) &&
        constraint.keys.every((key) => existing[key] === row[key]),
    );
    if (duplicateIndex !== -1) return constraint;
  }
  return null;
}

export function assertUniqueRow(meta: TableMeta, rows: Row[], row: Row, excludedIndex = -1) {
  const violation = findUniqueViolation(meta, rows, row, excludedIndex);
  if (violation) throw new FileUniqueConstraintError(meta.name, violation.keys);
}

/**
 * Hash index over a table's unique keys, so a batch insert checks each new row in O(1) instead of
 * scanning every resident row. The linear scan made bulk imports quadratic: a SillyTavern import of
 * a few thousand chats spent nearly all of its time comparing each new message against every
 * message already in memory, and looked hung.
 *
 * An index belongs to one table array. Every mutation installs a new array, so a cached index is
 * looked up by array identity and is moved to the next array only by the insert that built it.
 * The length and end-row checks below catch the rare in-place refill of an array (load merges into
 * a transaction snapshot), and a miss simply rebuilds.
 */
type UniqueRowIndex = {
  constraints: Array<{ keys: string[]; when?: (row: Row) => boolean; seen: Set<string> }>;
  length: number;
  first: Row | undefined;
  last: Row | undefined;
};

const uniqueRowIndexes = new WeakMap<Row[], UniqueRowIndex>();

/** Primitive values only, matching the === comparison of the linear scan. Null for anything else. */
function uniqueRowKey(row: Row, keys: string[]): string | null {
  let key = "";
  for (const column of keys) {
    const value = row[column];
    if (value !== null && (typeof value === "object" || typeof value === "function")) return null;
    if (typeof value === "number" && Number.isNaN(value)) return null;
    key += `${typeof value}:${String(value)}\u0001`;
  }
  return key;
}

function buildUniqueRowIndex(meta: TableMeta, rows: Row[]): UniqueRowIndex | null {
  const constraints: UniqueRowIndex["constraints"] = [];
  for (const constraint of declaredUniqueConstraints(meta)) {
    const seen = new Set<string>();
    for (const row of rows) {
      if (constraint.when && !constraint.when(row)) continue;
      const key = uniqueRowKey(row, constraint.keys);
      if (key === null) return null;
      seen.add(key);
    }
    constraints.push({ keys: constraint.keys, when: constraint.when, seen });
  }
  return { constraints, length: rows.length, first: rows[0], last: rows[rows.length - 1] };
}

/** Takes the cached index for `rows` (removing it from the cache), or builds one. */
export function takeUniqueRowIndex(meta: TableMeta, rows: Row[]): UniqueRowIndex | null {
  const cached = uniqueRowIndexes.get(rows);
  uniqueRowIndexes.delete(rows);
  if (cached && cached.length === rows.length && cached.first === rows[0] && cached.last === rows[rows.length - 1]) {
    return cached;
  }
  return buildUniqueRowIndex(meta, rows);
}

/** Adds a row's keys, or throws without adding anything when one is already taken. False: not indexable. */
export function addToUniqueRowIndex(meta: TableMeta, index: UniqueRowIndex, row: Row): boolean {
  const keys: Array<string | null> = [];
  for (const constraint of index.constraints) {
    if (constraint.when && !constraint.when(row)) {
      keys.push(null);
      continue;
    }
    const key = uniqueRowKey(row, constraint.keys);
    if (key === null) return false;
    if (constraint.seen.has(key)) throw new FileUniqueConstraintError(meta.name, constraint.keys);
    keys.push(key);
  }
  index.constraints.forEach((constraint, position) => {
    const key = keys[position];
    if (key != null) constraint.seen.add(key);
  });
  return true;
}

export function cacheUniqueRowIndex(rows: Row[], index: UniqueRowIndex) {
  index.length = rows.length;
  index.first = rows[0];
  index.last = rows[rows.length - 1];
  uniqueRowIndexes.set(rows, index);
}

/**
 * Update-path check for many changed rows at once: one counting pass instead of a scan per row.
 * A changed row violates a constraint when its key occurs more than once in the new array (itself
 * plus another), which is exactly what the per-row scan with excludedIndex finds.
 */
export function assertUniqueChangedRows(meta: TableMeta, rows: Row[], changedIndexes: number[]) {
  if (changedIndexes.length < 16) {
    for (const index of changedIndexes) assertUniqueRow(meta, rows, rows[index]!, index);
    return;
  }
  for (const constraint of declaredUniqueConstraints(meta)) {
    const counts = new Map<string, number>();
    let indexable = true;
    for (const row of rows) {
      if (constraint.when && !constraint.when(row)) continue;
      const key = uniqueRowKey(row, constraint.keys);
      if (key === null) {
        indexable = false;
        break;
      }
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    if (!indexable) {
      for (const index of changedIndexes) assertUniqueRow(meta, rows, rows[index]!, index);
      return;
    }
    for (const index of changedIndexes) {
      const row = rows[index]!;
      if (constraint.when && !constraint.when(row)) continue;
      const key = uniqueRowKey(row, constraint.keys);
      if (key !== null && (counts.get(key) ?? 0) > 1) throw new FileUniqueConstraintError(meta.name, constraint.keys);
    }
  }
}

export function cloneRow(row: Row) {
  return { ...row };
}

/**
 * In-session resident order for lazy-table rows: createdAt only, with ties
 * comparing EQUAL — a stable sort (and the tie-aware insert placement) then
 * preserves insertion order among same-timestamp rows, which consumers rely
 * on (experience-state import writes several rows in one millisecond and
 * resolves ties to the first-inserted row). Unit reloads read one shard
 * file, whose array order IS the flushed resident order, so an evict/reload
 * round trip keeps orderBy-less query results identical, ties included.
 * Boot's eager loader keeps its own (createdAt, primaryKey) comparator: it
 * concatenates MANY shards, where the id tiebreak buys cross-shard
 * determinism — restart tie order is unchanged from released behavior.
 */
export function compareRowOrder(a: Row, b: Row) {
  return String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? ""));
}

/**
 * Where `row` goes in rows kept in compareRowOrder: after every row that sorts at or before it.
 * Newest-last is the usual case and costs one comparison. Otherwise a binary search: the old scan
 * walked back from the end, which made importing old chats (SillyTavern history with past dates)
 * compare each new message against nearly every message already loaded.
 */
export function upperBoundInRowOrder(rows: Row[], row: Row, low = 0): number {
  let high = rows.length;
  if (high === low || compareRowOrder(rows[high - 1]!, row) <= 0) return high;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (compareRowOrder(rows[middle]!, row) <= 0) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * The same order as inserting `added` one at a time with upperBoundInRowOrder (ties keep existing
 * rows first, then `added` in its own order), in one pass: one binary search per new row and one
 * copy of the array, instead of a splice that moves the whole tail for every row.
 */
export function mergeInCanonicalOrder(rows: Row[], added: Row[]): Row[] {
  const sorted = added
    .map((row, index) => ({ row, index }))
    .sort((a, b) => compareRowOrder(a.row, b.row) || a.index - b.index)
    .map((entry) => entry.row);
  const last = rows[rows.length - 1];
  if (last === undefined || compareRowOrder(last, sorted[0]!) <= 0) {
    for (const row of sorted) rows.push(row);
    return rows;
  }
  const segments: Row[][] = [];
  let start = 0;
  for (const row of sorted) {
    const position = upperBoundInRowOrder(rows, row, start);
    if (position > start) segments.push(rows.slice(start, position));
    segments.push([row]);
    start = position;
  }
  if (start < rows.length) segments.push(rows.slice(start));
  // concat takes the segments as call arguments; keep each call well under the argument limit.
  let merged: Row[] = [];
  for (let index = 0; index < segments.length; index += 10_000) {
    merged = merged.concat(...segments.slice(index, index + 10_000));
  }
  return merged;
}

export function getMeta(table: Table | string) {
  const tableName = typeof table === "string" ? table : tableNameOf(table);
  // Downloaded capability bundles carry their own file-table instances.
  // Keep object identity as the fast path, then resolve only registered Engine
  // table names so package-owned storage code can use the same file-native DB.
  const meta =
    typeof table === "string"
      ? tableMetasByName.get(table)
      : (tableMetasByObject.get(table) ?? tableMetasByName.get(tableName));
  if (!meta) {
    throw new Error(`[file-storage] Unsupported table: ${tableName}`);
  }
  return meta;
}

export type FileTableShardStrategy =
  | { kind: "parent"; column: string }
  | { kind: "primary-key"; column: string }
  | { kind: "message-parent"; column: "messageId" };

const fileTableShardStrategies = new Map<FileBackedTable, FileTableShardStrategy>();

export function getFileTableShardStrategy(table: FileBackedTable): FileTableShardStrategy {
  const cached = fileTableShardStrategies.get(table);
  if (cached) return cached;

  let strategy: FileTableShardStrategy;
  if (table === "message_swipes") {
    strategy = { kind: "message-parent", column: "messageId" };
  } else {
    const configuredColumn = SHARD_KEY_COLUMNS[table];
    const meta = getMeta(table);
    if (configuredColumn) {
      if (!meta.byKey.has(configuredColumn)) {
        throw new Error(`[file-storage] ${table} has no shard-key column named ${configuredColumn}`);
      }
      strategy = { kind: "parent", column: configuredColumn };
    } else {
      const primaryKey = meta.primaryKey;
      if (!primaryKey) throw new Error(`[file-storage] ${table} has no stable shard key`);
      strategy = { kind: "primary-key", column: primaryKey };
    }
  }
  fileTableShardStrategies.set(table, strategy);
  return strategy;
}

export function getColumnMeta(column: unknown): ColumnMeta | null {
  if (!isFileColumn(column)) return null;
  const direct = columnMetasByObject.get(column);
  if (direct) return direct;
  if (!column.table) return null;
  let tableMeta = tableMetasByObject.get(column.table);
  if (!tableMeta) {
    tableMeta = tableMetasByName.get(tableNameOf(column.table));
  }
  return tableMeta?.byDbName.get(column.name) ?? null;
}

export function isColumn(value: unknown): value is Column {
  return Boolean(getColumnMeta(value));
}

function valueForColumn(ctx: RowContext, column: Column) {
  const meta = getColumnMeta(column);
  if (!meta) return undefined;
  if (!column.table) return undefined;
  const tableName = tableNameOf(column.table);
  return ctx.rows[tableName]?.[meta.key];
}

export function resolveValue(value: unknown, ctx: RowContext): unknown {
  if (isColumn(value)) return valueForColumn(ctx, value);
  if (Array.isArray(value)) return value.map((entry) => resolveValue(entry, ctx));
  return value;
}

export function compareValues(left: unknown, right: unknown) {
  if (typeof left === "number" && typeof right === "number") return left - right;
  return String(left ?? "").localeCompare(String(right ?? ""));
}

function matchesLike(value: unknown, pattern: unknown) {
  // SQL-LIKE semantics: % and _ match across newlines too ([\s\S], not dot) — `.`
  // without the s flag silently failed on multi-line values, which broke substring
  // searches over comment fields and, worse, let a crafted multi-line value escape
  // a notLike() namespace boundary (a non-match inverts to true).
  const escaped = String(pattern ?? "")
    // Escape every regex metacharacter, including * and ? — in SQL LIKE only % and _ are wildcards,
    // so * and ? are literals; leaving them unescaped made "*" throw and "a*b"/"a?b" match non-literally.
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/%/g, "[\\s\\S]*")
    .replace(/_/g, "[\\s\\S]");
  return new RegExp(`^${escaped}$`, "i").test(String(value ?? ""));
}

/**
 * Membership sets resolved once per condition object (#5592). The
 * per-row form re-materialized the values array and ran Array.includes for
 * EVERY scanned row — O(rows x values) plus one array allocation per row, the
 * quadratic factor behind the #3402 post-generation stall. Entries that are
 * neither columns nor arrays are exactly the ones resolveValue returns
 * unchanged, so their resolved set is row-independent and cacheable. Condition
 * objects are created fresh by file-query.ts and never mutated, which makes
 * the WeakMap key stable even for module-scope conditions.
 */
const membershipSetCache = new WeakMap<object, Set<unknown>>();

function membershipSet(condition: { values: unknown[] }): Set<unknown> | null {
  const cached = membershipSetCache.get(condition);
  if (cached) return cached;
  for (const entry of condition.values) {
    if (isColumn(entry) || Array.isArray(entry)) return null;
  }
  const set = new Set(condition.values);
  membershipSetCache.set(condition, set);
  return set;
}

/**
 * The equality between a column of the table being joined and a column of a
 * table already in the context, if the join condition carries one.
 */
function equiJoinKey(
  condition: Condition,
  joinTable: string,
  boundTables: ReadonlySet<string>,
): { probe: Column; buildKey: string } | null {
  // Rejoining a table replaces its row in the context; it is not a bound probe.
  if (boundTables.has(joinTable)) return null;
  if (!condition || !isFileCondition(condition)) return null;
  if (condition.kind === "file-logical") {
    if (condition.operator !== "and") return null;
    for (const entry of condition.conditions) {
      const key = equiJoinKey(entry, joinTable, boundTables);
      if (key) return key;
    }
    return null;
  }
  if (condition.kind !== "file-comparison" || condition.operator !== "eq") return null;
  const sides = [condition.left, condition.right];
  for (const [side, other] of [sides, [sides[1], sides[0]]]) {
    if (!isColumn(side) || !isColumn(other) || !side.table || !other.table) continue;
    if (tableNameOf(side.table) !== joinTable || !boundTables.has(tableNameOf(other.table))) continue;
    const meta = getColumnMeta(side);
    if (meta) return { probe: other, buildKey: meta.key };
  }
  return null;
}

/**
 * Rows of the joined table worth testing against each context. With an
 * equality key the rows are bucketed by that column once, so a join costs
 * one lookup per context instead of one pass over the whole table; the full
 * join condition is still evaluated on every candidate. Without a key every
 * row is a candidate.
 */
export function joinCandidates(
  join: JoinSpec,
  joinRows: readonly Row[],
  boundTables: ReadonlySet<string>,
): (ctx: RowContext) => readonly Row[] {
  const key = equiJoinKey(join.condition, join.table.name, boundTables);
  if (!key) return () => joinRows;
  const buckets = new Map<unknown, Row[]>();
  for (const row of joinRows) {
    const value = row[key.buildKey];
    if (typeof value === "number" && Number.isNaN(value)) continue;
    const bucket = buckets.get(value);
    if (bucket) bucket.push(row);
    else buckets.set(value, [row]);
  }
  const none: Row[] = [];
  return (ctx) => buckets.get(valueForColumn(ctx, key.probe)) ?? none;
}

export function evaluateCondition(condition: Condition, ctx: RowContext): boolean {
  if (!condition) return true;
  if (!isFileCondition(condition)) return false;

  if (condition.kind === "file-logical") {
    return condition.operator === "and"
      ? condition.conditions.every((entry) => evaluateCondition(entry, ctx))
      : condition.conditions.some((entry) => evaluateCondition(entry, ctx));
  }
  if (condition.kind === "file-null-check") {
    const value = resolveValue(condition.value, ctx);
    return condition.operator === "is-null" ? value == null : value != null;
  }
  if (condition.kind === "file-membership") {
    const value = resolveValue(condition.value, ctx);
    // Set.has and Array.includes both compare with SameValueZero, so the fast
    // path is behavior-identical; the per-row path remains for the (currently
    // unused) case of column- or array-valued membership entries.
    const set = membershipSet(condition);
    if (set) return condition.operator === "in" ? set.has(value) : !set.has(value);
    const values = condition.values.map((entry) => resolveValue(entry, ctx));
    return condition.operator === "in" ? values.includes(value) : !values.includes(value);
  }
  if (condition.kind === "file-pattern") {
    const matched = matchesLike(resolveValue(condition.value, ctx), resolveValue(condition.pattern, ctx));
    return condition.negate ? !matched : matched;
  }
  if (condition.kind === "file-string-nonblank") {
    const value = resolveValue(condition.value, ctx);
    return typeof value === "string" && value.trim().length > 0;
  }
  if (condition.kind === "file-json-flags-not-true") {
    const record = parseJsonRecord(resolveValue(condition.value, ctx));
    return condition.flags.every((flag) => record[flag] !== true);
  }
  if (condition.kind === "file-json-string-array-contains-all") {
    let value = resolveValue(condition.value, ctx);
    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
      } catch {
        return false;
      }
    }
    if (condition.property !== undefined) {
      value =
        value && typeof value === "object" && !Array.isArray(value)
          ? (value as Record<string, unknown>)[condition.property]
          : undefined;
    }
    return matchesAllCardSearchTags(value, condition.terms);
  }

  const left = resolveValue(condition.left, ctx);
  const right = resolveValue(condition.right, ctx);
  if (condition.operator === "eq") return left === right;
  if (condition.operator === "ne") {
    if (right == null) return left != null;
    return left !== right;
  }
  const comparison = compareValues(left, right);
  if (condition.operator === "lt") return comparison < 0;
  if (condition.operator === "lte") return comparison <= 0;
  if (condition.operator === "gt") return comparison > 0;
  return comparison >= 0;
}

/** Resolve a sort column once per query, including the table name and the row's property key. */
export function orderSpec(ordering: Ordering): { read: (ctx: RowContext) => unknown; direction: "asc" | "desc" } {
  const wrapped = isFileOrdering(ordering);
  const direction = wrapped ? ordering.direction : "asc";
  const value = wrapped ? ordering.value : ordering;
  const column = getColumnMeta(value);
  if (column && isFileColumn(value) && value.table) {
    const table = tableNameOf(value.table);
    return { direction, read: (ctx) => ctx.rows[table]?.[column.key] };
  }
  return { direction, read: (ctx) => (wrapped ? resolveValue(value, ctx) : undefined) };
}

/** Restore packed vector columns to their original string form on a row copy. */
export function unpackVectorColumns(table: string, row: Row): Row {
  const vectorColumns = VECTOR_TEXT_COLUMNS[table];
  if (!vectorColumns) return row;
  for (const key of vectorColumns) {
    if (isPackedVector(row[key])) row[key] = JSON.stringify(vectorNumbers(row[key]));
  }
  return row;
}

/** What a select can ask for beside its projection. A build that predates an option ignores it. */
export type SelectOptions = {
  /**
   * Keep vector columns as the store holds them, a PackedVector. Its earlier name, packedVectors, promised a
   * Float64Array: a package built with that name gets the text.
   */
  typedVectors?: boolean;
};

export function projectRow(ctx: RowContext, projection?: Projection, options?: SelectOptions) {
  if (!projection) {
    if (options?.typedVectors && !ctx.joined) return cloneRow(ctx.rows[ctx.baseTable] ?? {});
    // Unprojected selects are the compatibility surface (backup export,
    // mari-db raw reads, generic row consumers): they receive the original
    // string form. Projected selects keep the packed vector — the fast
    // path memory recall reads (#5592).
    if (ctx.joined) {
      return Object.fromEntries(
        Object.entries(ctx.rows).map(([table, row]) => [table, unpackVectorColumns(table, cloneRow(row))]),
      );
    }
    return unpackVectorColumns(ctx.baseTable, cloneRow(ctx.rows[ctx.baseTable] ?? {}));
  }

  const output: Row = {};
  for (const [key, value] of Object.entries(projection)) {
    output[key] = resolveValue(value, ctx);
  }
  return output;
}
