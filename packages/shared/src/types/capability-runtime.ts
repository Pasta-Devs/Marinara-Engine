import type { CapabilityAchievementHost } from "./achievement.js";
import type { CapabilityIntegrationHost, ChatOptions } from "./generation-integration.js";
import type {
  ChatMode,
  ChatSummaryEntry,
  ConversationPresenceStatus,
  DaySummaryEntry,
  MessageRole,
  WeekSummaryEntry,
} from "./chat.js";
import type { SessionSummary } from "./game.js";
import type { LorebookActivationSource } from "./lorebook.js";
import type { SpatialContextSnapshot, SpatialSnapshotSource } from "./spatial-context.js";

/** Capability API 1.850: Engine-owned placement of a package's claimed lore. */
export type CapabilityLorebookEntryPosition = "before" | "after" | "depth" | "outlet";
export type CapabilityLorebookRole = "system" | "user" | "assistant";

export interface CapabilityLorebookContributionEntry {
  entryId?: string;
  id?: string;
  lorebookId: string;
  name?: string;
  /** Raw template override for a DB entry; required for an inline entry. */
  content?: string;
  position?: CapabilityLorebookEntryPosition;
  depth?: number;
  role?: CapabilityLorebookRole;
  outletName?: string;
  order?: number;
  /** Adjacent entries in the same placement share a wrapper after macro resolution. */
  groupTag?: string | null;
  score?: number;
  source?: LorebookActivationSource | string;
}

export interface CapabilityLorebookProviderRequest {
  chatId?: string;
  chatMeta?: Record<string, unknown>;
  mode?: string;
  regenerateMessageId?: string | null;
  currentLocation?: { locationId: string; path: string; lorebookEntryIds: string[] } | null;
  characterIds: string[];
  personaId?: string | null;
  activeLorebookIds: string[];
  excludedLorebookIds: string[];
  scanMessages: Array<{ role: "user" | "assistant" | "system"; content: string }>;
  presetOutletNames?: string[];
  previewOnly?: boolean;
  generationTriggers?: string[];
}

export interface CapabilityLorebookProviderResult {
  entries: CapabilityLorebookContributionEntry[];
  handledLorebookIds?: string[];
  diagnostics?: Record<string, unknown>;
}

/** Per-call context. Packages retain their activation's runtime host. */
export interface CapabilityRuntimeContext {
  packageId: string;
  version: string;
  capabilityContext?: Record<string, unknown>;
  userId?: string | null;
  ownerScope?: unknown;
}

export type CapabilityLorebookProviderFn = (
  request: CapabilityLorebookProviderRequest,
  context: CapabilityRuntimeContext,
) => Promise<CapabilityLorebookProviderResult> | CapabilityLorebookProviderResult;

export interface CapabilityServerPackageApi {
  runtime: CapabilityRuntimeHost;
  /**
   * Registering needs `prompt-context`. The Engine calls the handler only for a chat this package claims books in
   * (`registerLorebookClaims`), with those books.
   */
  registerLorebookProvider?(handler: CapabilityLorebookProviderFn, options?: { timeoutMs?: number }): () => void;
}

export type CapabilityRuntimeLogArgument = unknown;

export interface CapabilityRuntimeLogger {
  debug(message: string, ...args: CapabilityRuntimeLogArgument[]): void;
  info(message: string, ...args: CapabilityRuntimeLogArgument[]): void;
  warn(message: string, ...args: CapabilityRuntimeLogArgument[]): void;
  error(error: unknown, message: string, ...args: CapabilityRuntimeLogArgument[]): void;
  debugOverride(overrideEnabled: boolean, message: string, ...args: CapabilityRuntimeLogArgument[]): void;
  /** Capability API 1.341: whether the Engine logger writes this level now. */
  isLevelEnabled?(level: "trace" | "debug" | "info" | "warn" | "error" | "fatal"): boolean;
}

/** Capability API 1.341: services other packages registered with `api.registerService`. */
export interface CapabilityServiceLookupHost {
  /**
   * Another package's service registered with api.registerService. null while absent, during a shared-room
   * generation, for an `agent-runtime:` or `mari-actions:` key, or for a service registered with `hostOnly`
   * (only the Engine reads those).
   */
  get<T = unknown>(key: string): T | null;
}

/** Capability API 1.341: the conversation commands every package registered, read with the Engine's grammar. */
export interface CapabilityConversationCommandHost {
  /** Commands registered by every package, parsed with the host grammar. */
  parse(content: string): Array<{ type: "capability"; commandType: string; payload: string | null }>;
  /** Content with every registered command tag removed. */
  strip(content: string): string;
  /** Prompt lines for registered commands that have handlers. */
  instructions(): string[];
}

/** One message for `persistence.appendMessages` (capability API 1.341). */
export interface CapabilityAppendMessageInput {
  role: MessageRole;
  characterId: string | null;
  content: string;
  extra?: Record<string, unknown>;
  createdAt?: string | null;
}

/** A `[schedule_update]` for one character, with the fields the command carries. Needs a status or an activity. */
export interface CapabilityCharacterStatusUpdate {
  status?: ConversationPresenceStatus;
  /** What the character is doing now, at most 500 characters. */
  activity?: string;
  /** How long it lasts, as the command writes it ("2h", "30m", "1h30m"): 60 minutes when absent or unreadable, at most
   *  a week. */
  duration?: string;
}

/** The status the character card carries after the update, until `expiresAt`. */
export interface CapabilityCharacterStatusResult {
  status: ConversationPresenceStatus;
  activity: string | null;
  expiresAt: string;
}

export interface CapabilityChatRecord {
  id: string;
  name: string;
  mode: ChatMode;
  characterIds: string[];
  groupId: string | null;
  /** The stored Personas field. A card played from Characters is in `player` only; read `player` (1.844). */
  personaId: string | null;
  /**
   * Capability API 1.844. The card the user plays in this chat, from either library, or null when the chat has none
   * or its card no longer exists. `library` is where the card lives now: a card moved to the other library keeps its
   * id in the chat. Older Engines leave the field out.
   */
  player?: { id: string; library: "persona" | "character" } | null;
  connectionId: string | null;
  metadata: unknown;
  branch: {
    title: string | null;
    parentChatId: string | null;
    parentMessageId: string | null;
    childMessageId: string | null;
  } | null;
  lastMessageAt: string | null;
  updatedAt: string;
}

export interface CapabilityCharacterRecord {
  id: string;
  data: unknown;
  comment: string;
}

/**
 * Capability API 1.819. A character as storage holds it, with the fields packages read. `data` is the stored card
 * JSON string, the same value the Engine's own character routes start from.
 */
export interface CapabilityCharacterRow {
  id: string;
  data: string;
  comment: string;
  avatarPath: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Capability API 1.819. A character group. `characterIds` is the stored JSON array string. */
export interface CapabilityCharacterGroupRecord {
  id: string;
  name: string;
  description: string;
  avatarPath: string | null;
  characterIds: string;
  createdAt: string;
  updatedAt: string;
}

/** Capability API 1.819. One page of the character library, searched and sorted the way the library does it. */
export interface CapabilityCharacterPageOptions {
  limit: number;
  offset: number;
  search?: string;
  sort?: string;
  favoriteFilter?: string;
  includeBuiltIn?: boolean;
}

export interface CapabilityCharacterPage {
  items: CapabilityCharacterRow[];
  limit: number;
  offset: number;
  hasMore: boolean;
}

/** Capability API 1.819. The library's short form of a character. */
export interface CapabilityCharacterSummary {
  id: string;
  name: string;
  avatarUrl: string | null;
  avatarCrop: unknown;
  conversationStatus?: string;
}

/**
 * Capability API 1.838. A persona as storage holds it, like a character: `data` is the authored card
 * (CharacterData object; persona-only values such as `personaStats` sit in `data.extensions`), and the
 * record fields sit beside it. Before 1.838 `data` was the flat persona row, so read both shapes.
 * `data.avatarPath` mirrors `avatarPath` for packages that still read the flat row; read the record field.
 */
export interface CapabilityPersonaRecord {
  id: string;
  data: unknown;
  comment: string;
  avatarPath: string | null;
  /** Stored text flag: "true" for the active persona. */
  isActive: string;
  createdAt: string;
  updatedAt: string;
}

export interface CapabilityLorebookRecord {
  id: string;
  data: unknown;
  entries: unknown[];
  /**
   * Capability API 1.847: the folders that are switched off, with every folder inside one (an entry whose `folderId`
   * is here is skipped in play whatever its own `enabled` says). Older Engines leave it out.
   */
  disabledFolderIds?: string[];
}

export interface CapabilityLorebookEntryRecord {
  id: string;
  lorebookId: string;
  lorebookName: string;
  name: string;
  content: string;
  description: string;
}

export interface CapabilityLorebookEntrySelection {
  lorebookIds: string[];
  entryIds: string[];
  excludedLorebookIds?: string[];
  excludedSourceAgentIds?: string[];
}

// Inputs for the resource write surface. Thin, storage-agnostic shapes the server impl maps to storage.
/** Fields accepted when a package creates the player persona. */
export interface CapabilityPersonaCreateInput {
  name: string;
  description: string;
  avatarPath?: string;
  comment?: string;
  appearance?: string;
  tags?: string;
}
/** Fields a package may revise on a persona it created. The name is fixed once stored. */
export interface CapabilityPersonaUpdateInput {
  description?: string;
  comment?: string;
  appearance?: string;
  tags?: string;
  /** The avatar's URL, such as one `api.media.saveChatAvatar` returned (Capability API 1.867); null clears it. */
  avatarPath?: string | null;
}
/** Lorebook categories the host understands. Spelled out here rather than left as a free string so a
 *  wrong value is a compile error in the package instead of a silent rejection at write time. */
export type CapabilityLorebookCategory = "uncategorized" | "world" | "character" | "npc" | "spellbook";

/** Fields accepted when a package creates a lorebook to hold its own world content. */
export interface CapabilityLorebookCreateInput {
  name: string;
  description?: string;
  category?: CapabilityLorebookCategory;
  scanDepth?: number;
  tokenBudget?: number;
  personaId?: string;
  enabled?: boolean;
}
/** The retrieval knobs a package may retune on a lorebook it owns. */
export interface CapabilityLorebookUpdateInput {
  scanDepth?: number;
  tokenBudget?: number;
}
/** One lorebook entry to store. Extra keys pass through to storage; see the index signature below. */
export interface CapabilityLorebookEntryInput {
  /** Required: an entry with no name cannot be stored, so accepting one here only defers the failure. */
  name: string;
  content?: string;
  keys?: string[];
  [key: string]: unknown;
}

/** Capability API 1.849. One entry without its content: what routing, graphs and a librarian pass read. */
export interface CapabilityLorebookEntrySummary {
  id: string;
  lorebookId: string;
  name: string;
  /** The short routing summary. */
  description: string;
  tag: string;
  keys: string[];
  secondaryKeys: string[];
  enabled: boolean;
  constant: boolean;
  locked: boolean;
  /** Bare entry ids or typed `<kind>:<id>` references (see `parseEntityRef`) mapped to a relation. */
  relationships: Record<string, string>;
  updatedAt: string;
}

/** Capability API 1.849. A lorebook's settings with its entries as summaries. */
export interface CapabilityLorebookSummary {
  id: string;
  name: string;
  description: string;
  category: string;
  enabled: boolean;
  isGlobal: boolean;
  tokenBudget: number | null;
  entries: CapabilityLorebookEntrySummary[];
}

/** Capability API 1.849. A stored entry as the Engine returns it (`data` is the full parsed entry). */
export interface CapabilityLorebookEntryRow {
  id: string;
  lorebookId: string;
  data: Record<string, unknown>;
}

/**
 * Capability API 1.849. Fields a package may change on one entry. Validated by the same schema as the lorebook
 * editor's own save: a malformed field throws, an unknown one is dropped.
 */
export interface CapabilityLorebookEntryPatch {
  name?: string;
  content?: string;
  description?: string;
  keys?: string[];
  secondaryKeys?: string[];
  tag?: string;
  enabled?: boolean;
  constant?: boolean;
  locked?: boolean;
  relationships?: Record<string, string>;
  dynamicState?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface CapabilityResourceHost {
  listCharacters(characterIds?: string[]): Promise<CapabilityCharacterRecord[]>;
  listPersonas(personaIds?: string[]): Promise<CapabilityPersonaRecord[]>;
  listLorebooks(lorebookIds?: string[]): Promise<CapabilityLorebookRecord[]>;
  listEligibleLorebookEntries(selection: CapabilityLorebookEntrySelection): Promise<CapabilityLorebookEntryRecord[]>;
  // Write surface, used by a package's setup to find-or-create the player persona and its lorebook.
  // OPTIONAL on purpose: the engine's host implements all six, but requiring them would make adding them
  // a breaking change for any other implementation of this published interface. A package feature-detects
  // (`typeof resources.createPersona === "function"`) the way it already does for `registerPromptContext`.
  createPersona?(input: CapabilityPersonaCreateInput): Promise<CapabilityPersonaRecord>;
  updatePersona?(personaId: string, updates: CapabilityPersonaUpdateInput): Promise<void>;
  createLorebook?(input: CapabilityLorebookCreateInput): Promise<CapabilityLorebookRecord>;
  updateLorebook?(lorebookId: string, updates: CapabilityLorebookUpdateInput): Promise<void>;
  bulkCreateLorebookEntries?(lorebookId: string, entries: CapabilityLorebookEntryInput[]): Promise<void>;
  removeLorebookEntry?(entryId: string): Promise<void>;
  // Capability API 1.849: entry-level reads and writes for packages that manage lorebooks (the Lorebook Manager).
  // Optional like the writes above. Writes go through the same validation and embedded-character-book sync as the
  // lorebook editor's saves.
  /** Lorebooks with their entries as summaries (no content). No ids lists every lorebook. Unknown ids are left out. */
  listLorebookSummaries?(lorebookIds?: string[]): Promise<CapabilityLorebookSummary[]>;
  /** Create one entry and return it, id included. Throws when the lorebook does not exist. */
  createLorebookEntry?(lorebookId: string, entry: CapabilityLorebookEntryInput): Promise<CapabilityLorebookEntryRow>;
  /**
   * Change one entry. A locked entry is refused unless the patch only unlocks it, so a package agent can't overwrite
   * what the user locked. Resolves the updated entry, or null for an unknown id.
   */
  updateLorebookEntry?(
    entryId: string,
    patch: CapabilityLorebookEntryPatch,
  ): Promise<CapabilityLorebookEntryRow | null>;
  // Capability API 1.819: characters as packages use them. Optional like the writes above; a package checks for
  // them, because `listCharacters` is older and an older Engine would answer it without these fields.
  /** Full rows. No ids lists every character, most recently updated first. Unknown ids are left out. */
  getCharacters?(characterIds?: string[]): Promise<CapabilityCharacterRow[]>;
  listCharacterGroups?(): Promise<CapabilityCharacterGroupRecord[]>;
  listCharactersPage?(options: CapabilityCharacterPageOptions): Promise<CapabilityCharacterPage>;
  listCharacterSummaries?(characterIds: string[]): Promise<CapabilityCharacterSummary[]>;
  /**
   * Set top-level keys of a character's `data.extensions`: each value replaces the stored one whole, other keys and
   * the card's authored fields stay as they are, and no card version is taken. An undefined value is refused. Queued behind the Engine's own saves of that character. Requires the
   * `character-write` permission. Resolves the updated row, or null for an unknown id.
   */
  updateCharacterExtensions?(
    characterId: string,
    patch: Record<string, unknown>,
  ): Promise<CapabilityCharacterRow | null>;
}

export interface CapabilityLanguageModelMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  /**
   * Capability API 1.814: cache everything up to and including this message. Set it on the last message of the part
   * of the prompt that stays the same from call to call. The call follows its connection's prompt caching (1.840):
   * with it off, no caching is asked for and the mark is ignored. With it on, providers that take cache breakpoints
   * (Anthropic) put theirs on the marked messages instead of where the connection puts them. OpenAI, Gemini, xAI and
   * DeepSeek cache identical prefixes on their own and ignore it. OpenRouter ignores it and caches where the
   * connection caches; custom OpenAI-compatible endpoints ignore it. At most four count: the last four. A marked
   * message with no text marks the message before it. Older Engines ignore it.
   */
  cacheBreakpoint?: boolean;
}

export interface CapabilityLanguageModelCompletionOptions {
  temperature?: number;
  maxTokens?: number;
  debugMode?: boolean;
  reasoningEffort?: ChatOptions["reasoningEffort"];
  verbosity?: "low" | "medium" | "high";
  signal?: AbortSignal;
  responseFormat?: Readonly<{ type: string; [key: string]: unknown }>;
  /**
   * Capability API 1.815: how long the call's prompt stays cached on a provider with a cache time (Anthropic, Claude on
   * OpenRouter, Claude (Subscription)): "5m" or "1h". Since 1.840 a connection with its 1-hour cache on caches for an
   * hour whatever this asks; with it off, "1h" gives an hour and "5m" or nothing gives 5 minutes (on Claude
   * (Subscription), nothing leaves its account default). With the connection's prompt caching off it has no effect,
   * except on Claude (Subscription), which caches on its own. Other providers that cache on their own ignore it.
   */
  cacheTtl?: "5m" | "1h";
}

export interface CapabilityLanguageModelCompletion {
  content: string | null;
  finishReason: string;
  usage?: {
    /**
     * Prompt tokens as the provider counts them. Anthropic and Claude (Subscription) count only the input neither read
     * from nor written to the cache, so their whole prompt is promptTokens + cachedPromptTokens +
     * cacheWritePromptTokens. OpenAI-compatible routes (OpenRouter included) and Gemini already include both.
     */
    promptTokens?: number;
    completionTokens?: number;
    completionReasoningTokens?: number;
    totalTokens?: number;
    /** Capability API 1.814: prompt tokens read from the provider's cache, when it reports them. */
    cachedPromptTokens?: number;
    /** Capability API 1.814: prompt tokens written to the provider's cache, when it reports them. */
    cacheWritePromptTokens?: number;
  };
}

export interface CapabilityLanguageModelContextFit {
  messages: CapabilityLanguageModelMessage[];
  maxTokens?: number;
  estimatedTokensBefore: number;
  estimatedTokensAfter: number;
  trimmed: boolean;
}

export interface CapabilityResolvedLanguageModel {
  name: string;
  connectionId: string;
  model: string;
  maxContext: number | null;
  maxOutputTokens: number | null;
  chatComplete(
    messages: CapabilityLanguageModelMessage[],
    options?: CapabilityLanguageModelCompletionOptions,
  ): Promise<CapabilityLanguageModelCompletion>;
  fitContext(
    messages: CapabilityLanguageModelMessage[],
    options?: Pick<CapabilityLanguageModelCompletionOptions, "maxTokens">,
  ): CapabilityLanguageModelContextFit;
}

export interface CapabilityLanguageModelRequest {
  connectionId?: string | null;
  chatConnectionId?: string | null;
  model?: string;
}

export interface CapabilityLanguageModelHost {
  resolve(connectionId?: string | null): Promise<CapabilityResolvedLanguageModel>;
  resolveForRequest(request: CapabilityLanguageModelRequest): Promise<CapabilityResolvedLanguageModel>;
}

export interface CapabilityJsonHost {
  parseJsonish(raw: string): unknown;
}

export interface CapabilityMessageRecord {
  id: string;
  chatId: string;
  role: MessageRole;
  characterId: string | null;
  content: string;
  activeSwipeIndex: number;
  extra: string;
  createdAt: string;
  /**
   * The message as Engine agents read it (capability API 1.71): each live whisper at its saved place as
   * `[Private whisper to <name>: …]`, a whisper-only message as its whispers alone, a masked phrase as
   * `[mask: show="…" truth="…"]`, a reply's documents after it, and no leftover private notes. `listMessages` sets it
   * in Roleplay chats outside hosted multiplayer rooms; it is absent elsewhere and on older Engines, so read
   * `agentContent ?? content`. `extra` still holds every whisper and mask in all modes.
   */
  agentContent?: string;
}

export interface CapabilitySpatialSnapshotWrite {
  /**
   * Must be globally unique across ALL chats (use a UUID). The store rejects
   * an id that collides with a loaded chat's snapshot, but under lazy storage
   * (#5592) a collision with a chat that is not yet in memory cannot be
   * detected at write time — the duplicate is resolved later by dropping one
   * copy, so a package that reuses ids across chats loses data silently.
   */
  id: string;
  chatId: string;
  messageId: string;
  swipeIndex: number;
  currentLocationId: string | null;
  definitionRevision: number;
  source: SpatialSnapshotSource;
  transitionCommandId: string | null;
  transitionPayloadHash: string | null;
  createdAt: string;
}

export interface CapabilitySpatialSnapshotStore {
  /** chatId is optional but keeps the lazy file store from loading every chat's shards for a bare-id probe. */
  getById(id: string, chatId?: string): Promise<SpatialContextSnapshot | null>;
  getByAnchor(chatId: string, messageId: string, swipeIndex: number): Promise<SpatialContextSnapshot | null>;
  getByCommand(chatId: string, commandId: string): Promise<SpatialContextSnapshot | null>;
  listByAnchors(
    chatId: string,
    anchors: Array<{ messageId: string; swipeIndex: number }>,
  ): Promise<SpatialContextSnapshot[]>;
  listForChat(chatId: string): Promise<SpatialContextSnapshot[]>;
  hasMessageSnapshots(chatId: string): Promise<boolean>;
  getLatest(chatId: string): Promise<SpatialContextSnapshot | null>;
  getBootstrap(chatId: string): Promise<SpatialContextSnapshot | null>;
  create(input: CapabilitySpatialSnapshotWrite): Promise<SpatialContextSnapshot>;
  replaceBootstrap(input: CapabilitySpatialSnapshotWrite): Promise<SpatialContextSnapshot>;
  replaceAtAnchor(input: CapabilitySpatialSnapshotWrite): Promise<SpatialContextSnapshot>;
}

/** Package-owned JSON document stored independently from chats. */
export interface CapabilityDocumentRecord {
  id: string;
  packageId: string;
  kind: string;
  name: string;
  description: string;
  data: unknown;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface CapabilityDocumentWrite {
  id: string;
  packageId: string;
  kind: string;
  name: string;
  description: string;
  data: unknown;
  createdAt: string;
  updatedAt: string;
}

export interface CapabilityDocumentUpdate {
  id: string;
  packageId: string;
  expectedRevision: number;
  name: string;
  description: string;
  data: unknown;
  updatedAt: string;
}

/** Generic persistence for package-owned reusable records such as map templates. */
export interface CapabilityDocumentStore {
  list(packageId: string, kind: string): Promise<CapabilityDocumentRecord[]>;
  getById(packageId: string, id: string): Promise<CapabilityDocumentRecord | null>;
  create(input: CapabilityDocumentWrite): Promise<CapabilityDocumentRecord>;
  update(input: CapabilityDocumentUpdate): Promise<CapabilityDocumentRecord | null>;
  remove(packageId: string, id: string, expectedRevision: number): Promise<boolean>;
}

export interface CapabilityCreateMessageWithSwipeInput {
  id: string;
  swipeId: string;
  chatId: string;
  role: MessageRole;
  characterId: string | null;
  content: string;
  extra: Record<string, unknown>;
  createdAt: string;
}

export interface CapabilityChatActivityUpdate {
  chatId: string;
  lastMessageAt: string;
  updatedAt: string;
  metadata?: Record<string, unknown>;
}

export interface CapabilityChatMetadataUpdate {
  chatId: string;
  metadata: Record<string, unknown>;
  updatedAt: string;
}

/** Read-only snapshot of the latest committed World State for a chat. */
export interface CapabilityGameStateRecord {
  snapshotId: string;
  chatId: string;
  messageId: string;
  swipeIndex: number;
  date: string | null;
  time: string | null;
  location: string | null;
  weather: string | null;
  temperature: string | null;
  presentCharacterIds: string[];
}

/** Capability API 1.391: one enabled, completed Advanced Memory scene summary. Read-only copy. */
export interface CapabilityAdvancedMemorySummary {
  id: string;
  /** Older chats can hold several copies of one scene; they share this id. */
  sceneId: string;
  kind: "scene";
  title: string;
  /** The recap as stored, hand edits included. */
  content: string;
  timeline: string | null;
  startMessageId: string;
  endMessageId: string;
  /** Characters with access to the scene; the narrator is not listed. */
  audienceCharacterIds: string[];
  sourceFingerprint: string;
  updatedAt: string;
  /**
   * The "memory" string the summary reply returned for `long-term-memory:runtime.summaryMemoryInstruction()`,
   * untouched; the Engine never parses it. Null without a block, after a hand edit, and on older records.
   */
  memory: string | null;
}

/** Capability API 1.387: a chat's stored summaries, as the Engine reads them from the chat. Read-only copies. */
export interface CapabilityChatSummaries {
  /** Conversation day summaries by day ("DD.MM.YYYY"). */
  day: Record<string, DaySummaryEntry>;
  /** Conversation week summaries by Monday ("DD.MM.YYYY"). */
  week: Record<string, WeekSummaryEntry>;
  /** Rolling summary entries in the chat's order, disabled ones included; a legacy summary reads as one entry. */
  rolling: ChatSummaryEntry[];
  /** Game: the summary of each previous session. */
  gameSessions: SessionSummary[];
  /** Capability API 1.391: Advanced Memory's enabled, completed scene summaries, in the order they were written. */
  advancedMemory: CapabilityAdvancedMemorySummary[];
}

export type CapabilityRoleplayEventAudience = "public" | "user-only" | { characterIds: string[] };

export interface CapabilityRoleplayEventInput {
  id: string;
  chatId: string;
  messageId: string;
  swipeIndex: number;
  sourcePackageId: string;
  eventType: string;
  subjectCharacterIds: string[];
  audience: CapabilityRoleplayEventAudience;
  text: string;
  data: unknown;
  createdAt: string;
  idempotencyKey: string;
}

export interface CapabilityRoleplayEventRecord extends CapabilityRoleplayEventInput {}

export interface CapabilityPersistenceSession {
  getChat(chatId: string): Promise<CapabilityChatRecord | null>;
  listChats(): Promise<CapabilityChatRecord[]>;
  listMessages(chatId: string): Promise<CapabilityMessageRecord[]>;
  /** Read-only. Optional so packages feature-detect and degrade on older Engines. */
  getGameState?(chatId: string): Promise<CapabilityGameStateRecord | null>;
  /**
   * Capability API 1.833. Read-only: the committed World State snapshot of each message's active swipe, in message
   * order. A message without one, and a snapshot whose message is gone or that is not tied to a message, are left
   * out. Requires `chat-read`, like `getGameState`. Optional so packages feature-detect and degrade on older Engines.
   */
  listGameStates?(chatId: string): Promise<CapabilityGameStateRecord[]>;
  /**
   * Capability API 1.387. Read-only: the chat's day, week, rolling and Game session summaries, all empty for a chat
   * without them or one that is not found. Requires `chat-read`, like `listMessages`. Optional so packages
   * feature-detect and degrade on older Engines.
   */
  listChatSummaries?(chatId: string): Promise<CapabilityChatSummaries>;
  appendRoleplayEvent?(input: CapabilityRoleplayEventInput): Promise<CapabilityRoleplayEventRecord | null>;
  listExistingLorebookEntryIds(entryIds: string[]): Promise<string[]>;
  createMessageWithSwipe(input: CapabilityCreateMessageWithSwipeInput): Promise<CapabilityMessageRecord>;
  markGameStateSnapshotCommitted(chatId: string, snapshotId: string): Promise<void>;
  updateChatActivity(input: CapabilityChatActivityUpdate): Promise<void>;
  updateChatMetadata(input: CapabilityChatMetadataUpdate): Promise<void>;
  documents: CapabilityDocumentStore;
  spatialSnapshots: CapabilitySpatialSnapshotStore;
}

export interface CapabilityPersistenceHost extends CapabilityPersistenceSession {
  withChatLock<T>(chatId: string, operation: () => Promise<T>): Promise<T>;
  transaction<T>(operation: (session: CapabilityPersistenceSession) => Promise<T>): Promise<T>;
  /**
   * Capability API 1.341. The Engine's queued metadata patch: one queue per chat, the multiplayer room guard and
   * write ordinals. Keys in the patch replace those keys; every other key stays. Inside `withChatLock` for the same
   * chat it runs within that lock: patches made there take turns, each reading the one before. A patch that a running
   * patch's function awaits lands before that function's own write, so the outer function should return only the keys
   * it changes. One it starts without awaiting has no set order against that write. The lock ends once every patch
   * made in it has finished. Requires `chat-write`.
   */
  patchChatMetadata?(
    chatId: string,
    patch:
      | Record<string, unknown>
      | ((current: Record<string, unknown>) => Record<string, unknown> | Promise<Record<string, unknown>>),
    options?: { touchUpdatedAt?: boolean },
  ): Promise<void>;
  /** Capability API 1.341. Adds messages, each with its first swipe, as the Engine's batch write does. Requires `chat-write`. */
  appendMessages?(chatId: string, messages: CapabilityAppendMessageInput[]): Promise<CapabilityMessageRecord[]>;
  /**
   * Capability API 1.389. Hides or shows messages of one chat from the AI, as the Engine's summary does. Requires
   * `chat-write`. Resolves the ids whose flag this call actually changed, so the package can record what it owns.
   * Ids not in the chat are ignored. A message whose visibility the user set by hand (`extra.visibilityManual`) is
   * never changed and is not returned.
   */
  setMessagesHiddenFromAI?(chatId: string, messageIds: string[], hidden: boolean): Promise<string[]>;
  /** Capability API 1.341. A durable note from a conversation to its connected roleplay. Requires `chat-write`. */
  createChatNote?(sourceChatId: string, targetChatId: string, content: string, anchorMessageId?: string): Promise<void>;
  /** Capability API 1.341. A one-time influence from a conversation to its connected roleplay. Requires `chat-write`. */
  createChatInfluence?(
    sourceChatId: string,
    targetChatId: string,
    content: string,
    anchorMessageId?: string,
  ): Promise<void>;
  /**
   * Applies a `[schedule_update]` for a character of a Conversation chat as the Engine does after a reply: a temporary
   * status on the character card, so presence shows it in every chat. Resolves the card's new status, or null when
   * nothing changed: a status the user set by hand stays in charge, and a shared room keeps its own routines. Rejects
   * bad input, a chat that is not a Conversation chat and a character that is not in it. Requires chat-write. Added
   * to capability API 1.341 after it was first reported, so feature-detect it.
   */
  updateCharacterStatus?(
    chatId: string,
    characterId: string,
    update: CapabilityCharacterStatusUpdate,
  ): Promise<CapabilityCharacterStatusResult | null>;
}

export interface CapabilityEmbeddingHost {
  spaceId: string;
  label: string;
  /**
   * Pass `"query"` for search text; texts default to `"document"`. Some models (e5, nomic) add a
   * different prefix to each. Capability API 1.68: older Engines ignore the third argument.
   */
  embed(texts: string[], signal?: AbortSignal, inputType?: "query" | "document"): Promise<number[][] | null>;
}

/** One bounded question for the user's Decision model. */
export interface CapabilityDecisionQuestion {
  /** Unique within one request; the answer comes back under this id. */
  id: string;
  /** A yes/no statement about the context, at most 500 characters. */
  question: string;
  /** Present for a Choice question: the options the model chooses between. */
  options?: string[];
}

export interface CapabilityDecisionRequest {
  /** Caller-provided context, oldest first. The oldest messages are dropped to fit the model. */
  /** `name` is at most 100 characters. */
  messages: Array<{ role: "system" | "user" | "assistant"; name?: string; content: string }>;
  questions: CapabilityDecisionQuestion[];
  signal?: AbortSignal;
  debugMode?: boolean;
}

export interface CapabilityDecisionResult {
  model: string | null;
  /** Probability of yes, per yes/no question id. A question missing here was not answered. */
  answers: Record<string, number>;
  /** Chosen option, per Choice question id, or "none of these" when no option fits. */
  choices: Record<string, string>;
  /** The model's own yes threshold. Probabilities are not comparable across Decision models. */
  threshold: number;
}

export interface CapabilityDecisionHost {
  /**
   * Ask the user's configured Decision model. Resolves null when no Decision model is
   * configured, or it gave no answer at all (unreachable, timed out or cancelled);
   * throws only for an invalid request.
   */
  evaluate(request: CapabilityDecisionRequest): Promise<CapabilityDecisionResult | null>;
}

/** A saved sprite's kind: a face (portrait expression) or a full-body pose. */
export type CapabilitySpriteKind = "expression" | "full-body";

/** One saved sprite of a character or persona. */
export interface CapabilitySpriteRecord {
  /** Stable id within the owner's library (the file name without its extension; full-body ones start `full_`). */
  handle: string;
  kind: CapabilitySpriteKind;
  /** The user's label, normalised (`happy_winter_coat`), without `full_`. */
  name: string;
  /** The user's label as shown in the editor, without `full_`. */
  label: string;
  /** The sprite folder it is filed in (often an outfit, "Winter coat"), or null. */
  folder: string | null;
  /** Same-origin link to the picture, for a client view. */
  url: string;
  mimeType: string;
}

/** What a feature needs a picture of. `outfit` matches a folder name or a name facet (`happy_winter_coat`). */
export interface CapabilitySpriteRequest {
  kind: CapabilitySpriteKind;
  /** An expression (faces) or pose (full body), such as "happy" or "wave". Left out: the resting picture. */
  expression?: string | null;
  outfit?: string | null;
  /** Capability API 1.839. A wardrobe item id; its live sprite folder takes precedence over `outfit`. */
  wardrobeItem?: string | null;
}

/** `exact`: the expression in the requested outfit (or in any, when none was asked); `outfit`: the outfit's resting
 *  picture for a request without an expression; `default`: the library's resting picture. */
export type CapabilitySpriteMatch = "exact" | "outfit" | "default";

/** The artwork rule's answer, in its order: the explicit choice, a saved match, saved references to draw from, none. */
export type CapabilitySpriteResolution =
  | { source: "selected"; sprite: CapabilitySpriteRecord }
  | { source: "library"; sprite: CapabilitySpriteRecord; match: CapabilitySpriteMatch }
  | { source: "reference"; references: CapabilitySpriteRecord[] }
  | { source: "none" };

/**
 * Capability API 1.834. A character's or persona's saved sprites, so a package uses the art the user already has
 * before it draws new art, and draws what is missing from that art. No permission: reads, like `resources`.
 * Optional: feature-detect it on older Engines.
 */
export interface CapabilitySpriteHost {
  /** Every saved sprite of the owner (character or persona id); empty when there are none. */
  list(ownerId: string): Promise<CapabilitySpriteRecord[]>;
  /**
   * The artwork rule. `selected` is a saved sprite the user chose (an equipped outfit's picture): it wins while it
   * exists. Then a saved sprite that shows the request, then up to `maxReferences` (1 to 4, default 4) saved sprites
   * to pass to `integrations.images.generate` as `referenceImages`, then `none`. A package's own explicitly chosen
   * art (not a saved sprite) comes before all of this and needs no call.
   */
  resolve(
    ownerId: string,
    request: CapabilitySpriteRequest & { selected?: string | null; maxReferences?: number },
  ): Promise<CapabilitySpriteResolution>;
  /** One saved sprite's picture as base64, and whether it is already see-through; null when it is gone. */
  read(ownerId: string, handle: string): Promise<{ base64: string; mimeType: string; transparent: boolean } | null>;
}

/** Capability API 1.839. One authored wardrobe item, without storage paths. */
export interface CapabilityWardrobeItem {
  id: string;
  name: string;
  kind: "outfit" | "form";
  /** The item's prose: what it looks like, sent with the card. */
  description: string;
  /**
   * Capability API 1.853. The one-line description the Character Tracker and Persona Stats see when they pick outfits;
   * empty when none (they read the start of `description` then). Older Engines leave it out.
   */
  summary?: string;
  spriteFolder: string | null;
  /** The item's reference pictures; read one with `readPicture(ownerId, id, index)`. */
  pictures: { index: number; label?: string }[];
  /** Capability API 1.841. The item's tags, empty when none. Older Engines leave it out. */
  tags?: string[];
  /**
   * Capability API 1.843. The tags that work as keywords (#10176): when a recent message names one, the narrator is
   * reminded the owner has this outfit or Form. A subset of `tags` (Forms since 1.845); empty when none. Older Engines leave it out.
   */
  triggerTags?: string[];
  /** Capability API 1.842. The card's default outfit, worn while a chat picks none; absent on every other item. */
  default?: true;
}

/** Capability API 1.839. Character and persona wardrobes; chat picks need chat permissions. */
export interface CapabilityWardrobeHost {
  list(ownerId: string): Promise<CapabilityWardrobeItem[]>;
  readPicture(ownerId: string, itemId: string, index: number): Promise<{ base64: string; mimeType: string } | null>;
  /** Requires `chat-read`. Missing chats and stale picks resolve to null slots. */
  active(
    ownerId: string,
    options: { chatId: string },
  ): Promise<{
    outfit: CapabilityWardrobeItem | null;
    form: CapabilityWardrobeItem | null;
    /** Capability API 1.842. `outfit` is the card's default, worn because the chat picked none. */
    outfitIsDefault?: true;
    /** Capability API 1.842. The chat took the outfit off, default included: the card as written. */
    outfitOff?: true;
  }>;
  /**
   * Requires `chat-write`. Undefined leaves a slot alone; null clears it, which puts the card's default outfit back
   * on (1.842). Capability API 1.842: `outfitOff: true` takes the outfit off, default included; don't pass an
   * `outfitId` with it.
   */
  setActive(
    ownerId: string,
    options: { chatId: string; outfitId?: string | null; formId?: string | null; outfitOff?: true },
  ): Promise<void>;
  /**
   * Capability API 1.841. Replace one item's tags on the card, nothing else, and resolve the tags as stored (trimmed,
   * deduplicated ignoring case, at most 20 of 40 characters). `[]` clears them. Queued behind the Engine's own saves
   * of that card; no card version is taken. Requires `character-write`. Throws for an unknown owner or item.
   * Capability API 1.843: `options.triggerTags` sets which of the tags are keywords (entries that aren't tags are
   * dropped; Forms take them since 1.845). Without it the stored keywords stay where their tag does. Older Engines ignore the options.
   */
  setTags?(ownerId: string, itemId: string, tags: string[], options?: { triggerTags?: string[] }): Promise<string[]>;
  /**
   * Capability API 1.853. Add an outfit or Form to the card and resolve it as `list` shows it, with its new id. Needs a
   * name and a kind. `default: true` (outfits only) makes it the default outfit in place of any other. Requires
   * `character-write`; queued behind the Engine's own saves of that card, no card version taken. Throws for an
   * unknown owner, a bad field, or a full wardrobe.
   */
  addItem?(
    ownerId: string,
    item: CapabilityWardrobeItemInput & { name: string; kind: "outfit" | "form" },
  ): Promise<CapabilityWardrobeItem>;
  /**
   * Capability API 1.853. Change one item and resolve it as `list` shows it. Fields left out stay; `null` clears
   * `summary`, `description`, `tags` or `triggerTags`. The id never changes (chats store it). Same permission and
   * queue as `addItem`; throws for an unknown owner or item, or a bad field.
   */
  updateItem?(ownerId: string, itemId: string, changes: CapabilityWardrobeItemChanges): Promise<CapabilityWardrobeItem>;
}

/** Capability API 1.853. The fields a package may write on a wardrobe item; pictures and sprite folders stay out. */
export interface CapabilityWardrobeItemInput {
  name?: string;
  kind?: "outfit" | "form";
  /** One line, at most 120 characters (longer is cut). */
  summary?: string;
  /** The prose. */
  description?: string;
  tags?: string[];
  /** Which of `tags` are keywords; entries that aren't tags are dropped. */
  triggerTags?: string[];
  /** Outfits only. `true` makes it the default outfit; `false` stops it being the default. */
  default?: boolean;
}

/** Capability API 1.853. `updateItem` changes: an input field, or `null` to clear an optional one. */
export type CapabilityWardrobeItemChanges = {
  [K in keyof CapabilityWardrobeItemInput]?:
    CapabilityWardrobeItemInput[K] | (K extends "summary" | "description" | "tags" | "triggerTags" ? null : never);
};

export interface CapabilityRuntimeHost {
  /** Capability API 1.816. The Engine's supportedCapabilityApi; absent on older Engines. */
  capabilityApi?: { readonly major: number; readonly minor: number };
  /** Read and unlock the package's own achievements. Requires the `achievements`
   *  permission and capability API 1.36. */
  achievements: CapabilityAchievementHost;
  /** The user's Decision model. Optional: feature-detect it on older Engines. */
  decisions?: CapabilityDecisionHost;
  /** Live provider/media services. Requires capability API 1.31. */
  integrations?: CapabilityIntegrationHost;
  embeddings: CapabilityEmbeddingHost;
  /** Resolve the package's current embedding configuration. Requires capability API 1.15. */
  resolveEmbeddings(): Promise<CapabilityEmbeddingHost>;
  /**
   * Capability API 1.818. Embeddings from a source the package chooses, without the package's agent connection or
   * the app-wide default. `null` is the built-in local MiniLM embedder. A connection id is that connection's own
   * embedding source (its Embedding Connection, endpoint URL and model, as Connections > Test embedding resolves it).
   * Resolves null for an id that names no connection, or a connection without a usable embedding source. Optional:
   * feature-detect it on older Engines.
   */
  embeddingsFor?(connectionId: string | null): Promise<CapabilityEmbeddingHost | null>;
  getAgentConfig(): Promise<{ connectionId: string | null; settings: Record<string, unknown> } | null>;
  /**
   * Capability API 1.380. Resolve this package's per-chat reference lorebook through
   * the Engine's normal triggers. Requires `agent-runtime` and `chat-read`.
   * Other agents' attachments and the main reply are unaffected.
   */
  resolveAgentLorebookEntries?(options: {
    chatId: string;
    signal?: AbortSignal;
  }): Promise<Array<{ id: string; name?: string; content: string }>>;
  isDebugAgentsEnabled(): boolean;
  json: CapabilityJsonHost;
  languageModels: CapabilityLanguageModelHost;
  logger: CapabilityRuntimeLogger;
  persistence: CapabilityPersistenceHost;
  resources: CapabilityResourceHost;
  /** Capability API 1.834. Saved sprites and the artwork rule; see CapabilitySpriteHost. */
  sprites?: CapabilitySpriteHost;
  /** Capability API 1.839. Authored wardrobes and each chat's active outfit and form. */
  wardrobe?: CapabilityWardrobeHost;
  /** Capability API 1.341. */
  services?: CapabilityServiceLookupHost;
  /** Capability API 1.341. */
  commands?: CapabilityConversationCommandHost;
}
