import type { AvatarCrop } from "./avatar-crop.js";

/** Top-level lorebook categories. */
export type LorebookCategory = "world" | "character" | "npc" | "spellbook" | "uncategorized";

/** Chat-level assignment behavior for a lorebook. */
export type LorebookScopeMode = "all" | "disabled" | "specific";

export interface LorebookScope {
  mode: LorebookScopeMode;
  chatIds: string[];
}

/** Selective logic operators. */
export type SelectiveLogic = "and" | "and_all" | "or" | "not" | "not_all";

/** Role for injected lorebook content. */
export type LorebookRole = "system" | "user" | "assistant";
export type LorebookEntryPosition = 0 | 1 | 2 | 7;

/** Why an entry was activated for the current generation. */
export type LorebookActivationSource =
  "current_location" | "keyword" | "semantic" | "constant" | "sticky" | "recursive" | "decision";

/**
 * How an entry's decision statement acts on activation (#6570). `require`: the entry
 * activates as it otherwise would and the statement must also be true. `trigger`: the
 * statement alone can activate it. No answer reads as no in both.
 */
export type LorebookDecisionMode = "off" | "require" | "trigger";

/** Include/exclude behavior for contextual lorebook filters. */
export type LorebookFilterMode = "any" | "include" | "exclude";

/** Extra places an entry can scan for keyword matches beyond recent chat text. */
export type LorebookMatchingSource =
  | "character_name"
  | "character_description"
  | "character_personality"
  | "character_scenario"
  | "character_tags"
  | "persona_description"
  | "persona_tags";

/** A lorebook's "New entries" setting: where an entry goes when whatever creates it names no position. */
export interface LorebookNewEntryPlacement {
  position: LorebookEntryPosition;
  /** Used when position is 7 (Outlet) */
  outletName: string;
  /** Used when position is 2 (@ Depth) */
  depth: number;
}

/** A complete lorebook (collection of entries). */
export interface Lorebook {
  id: string;
  name: string;
  description: string;
  /** Top-level category this lorebook belongs to */
  category: LorebookCategory;
  /** Optional picture displayed for this lorebook in the library UI */
  imagePath: string | null;
  /** Crop of the picture for square and round icons; null shows it uncropped */
  imageCrop: AvatarCrop | null;
  /** Default scan depth for entries that don't override */
  scanDepth: number;
  /** Max output tokens allocated to this lorebook */
  tokenBudget: number;
  /** Max active entries this lorebook may contribute per generation */
  entryLimit: number;
  recursiveScanning: boolean;
  /** Maximum recursion depth for recursive scanning (default 3) */
  maxRecursionDepth: number;
  /** When true, bulk vectorization skips every entry in this lorebook and semantic matching ignores stored vectors */
  excludeFromVectorization: boolean;
  /** Recent message count used to build semantic/vector search queries. 0 = all messages. */
  vectorQueryDepth: number;
  /** Also score recent assistant/character context separately; disabled by default. */
  vectorIncludeAssistant?: boolean;
  /** Minimum cosine similarity required for semantic/vector entry activation. */
  vectorScoreThreshold: number;
  /** Maximum semantic/vector entries this lorebook may contribute per generation. */
  vectorMaxResults: number;
  /** Where entries that name no position of their own go; null or absent = before the character definitions. */
  newEntryPlacement?: LorebookNewEntryPlacement | null;
  /** ID of the character this lorebook is linked to (character books) */
  characterId: string | null;
  /** IDs of characters this lorebook is linked to */
  characterIds: string[];
  /** ID of the persona this lorebook is linked to (persona books) */
  personaId: string | null;
  /** IDs of personas this lorebook is linked to */
  personaIds: string[];
  /** ID of the chat this lorebook is scoped to (if any) */
  chatId: string | null;
  /** Whether this lorebook bypasses character/persona/chat scope filters */
  isGlobal: boolean;
  /** Master on/off switch for this lorebook */
  enabled: boolean;
  /** Hide this lorebook from general library searches and selection menus without disabling it. */
  hiddenFromLibrary: boolean;
  /** Optional runtime scope for character/persona-linked lorebooks */
  scope: LorebookScope;
  /** Tags for organizing/filtering lorebooks */
  tags: string[];
  /** Agent/generation origin tracking */
  generatedBy: "user" | "agent" | "import" | null;
  sourceAgentId: string | null;
  /** Number of entries in this lorebook. Populated by list/hydrate responses; may be absent on partial rows. */
  entryCount?: number;
  /** Estimated tokens across all of this lorebook's entries, enabled or not. Populated by list/hydrate responses. */
  tokenEstimate?: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * A collapsible container that groups lorebook entries in the editor. Folders nest:
 * `parentFolderId` points at the parent folder, and the server validates that it exists in the same
 * lorebook and rejects cycles (see lorebook-folder-tree.ts and lorebooks.routes.ts).
 *
 * When `enabled` is false, every entry inside the folder is inactive at activation time. The toggle
 * does NOT change the entries' own `enabled` flags, so enabling the folder again restores them.
 *
 * Folders sit above root-level entries in the editor. `order` sorts a folder among its siblings; an
 * entry's own `order` still controls prompt-injection priority and its place in its container.
 */
export interface LorebookFolder {
  id: string;
  lorebookId: string;
  /** Display name shown on the folder header row. */
  name: string;
  /**
   * When false, every entry whose `folderId` matches this folder is skipped
   * during activation, regardless of the entry's own `enabled` flag.
   */
  enabled: boolean;
  /**
   * Parent folder for nesting, or null for a root-level folder. The server
   * validates the parent exists in the same lorebook and rejects self-parent
   * and cycle moves (`canReparentFolder`).
   */
  parentFolderId: string | null;
  /** Display order among sibling folders (lower = higher in the list). */
  order: number;
  createdAt: string;
  updatedAt: string;
}

/** An image attached to a lorebook entry; `path` is a local server path (see LOREBOOK_ENTRY_IMAGE_PATH_PATTERN). */
export interface LorebookEntryImage {
  path: string;
  caption: string;
  /** Wardrobe Outfit pictures (#10229): someone else wears the clothes, so NovelAI V5 gets only the outfit. */
  outfitOnly?: true;
  /** Wardrobe pictures (#10274): stands in for the wearer's avatar in a chat that wears this item. */
  asAvatar?: true;
  /** The avatar crop of an `asAvatar` picture (#10274). */
  avatarCrop?: AvatarCrop;
  /** Wardrobe pictures (#10274): not sent to image generation as a reference. */
  notReference?: true;
}

/**
 * One chat message an agent-authored entry was extracted from. `swipeIndex`
 * pins the assistant swipe the write came from — a regenerate that lands on a
 * different swipe staleness-excludes the entry at injection time (lazily, so
 * swiping back re-arms it), while deleting the message cascades in storage.
 */
export interface SourceMessageRef {
  id: string;
  swipeIndex: number | null;
}

/** A single lorebook entry. */
export interface LorebookEntry {
  id: string;
  lorebookId: string;
  /** Display name */
  name: string;
  /** The actual content injected into the prompt */
  content: string;
  /** Short summary used by the knowledge-router agent to decide if this entry is relevant */
  description: string;
  /** Primary trigger keywords (supports regex) */
  keys: string[];
  /** Secondary / optional keywords */
  secondaryKeys: string[];

  // Activation settings
  enabled: boolean;
  constant: boolean;
  selective: boolean;
  selectiveLogic: SelectiveLogic;
  probability: number | null;
  /** How far back in chat to scan for matches */
  scanDepth: number | null;
  matchWholeWords: boolean;
  caseSensitive: boolean;
  /** Use regex matching for keys */
  useRegex: boolean;
  /**
   * Character gates for activation. These are independent from lorebook tags,
   * which are only organizational.
   */
  characterFilterMode: LorebookFilterMode;
  characterFilterIds: string[];
  /** Character-card tag gates for activation. */
  characterTagFilterMode: LorebookFilterMode;
  characterTagFilters: string[];
  /** Generation trigger gates (chat, game, swipe, lorebook_assistant, etc.). */
  generationTriggerFilterMode: LorebookFilterMode;
  generationTriggerFilters: string[];
  /** Additional non-chat sources to include when matching entry keywords. */
  additionalMatchingSources: LorebookMatchingSource[];

  // Injection settings
  /** 0 = before character, 1 = after character, 2 = inject at message depth, 7 = named Outlet */
  position: LorebookEntryPosition;
  /** Exact, case-sensitive name used by {{outlet::name}} when position is 7 */
  outletName: string;
  /** Insertion depth in the message array */
  depth: number;
  /** Insertion priority (lower = earlier) */
  order: number;
  role: LorebookRole;

  // Timing
  /** Keep active for N messages after trigger */
  sticky: number | null;
  /** Wait N messages between activations */
  cooldown: number | null;
  /** Delay N messages before first activation */
  delay: number | null;
  /** Activations remaining before auto-disable (null = unlimited) */
  ephemeral: number | null;

  // Grouping
  group: string;
  groupWeight: number | null;
  /**
   * ID of the folder this entry belongs to, or null if it lives at the
   * lorebook root level. Display sort by `order` is per-container — entries
   * inside a folder sort independently from root entries and from entries in
   * other folders. When a folder is disabled, every entry whose `folderId`
   * matches is excluded from activation regardless of `enabled`.
   */
  folderId: string | null;

  // Engine extensions (beyond ST)
  /** When true, the Lorebook Keeper agent cannot modify or overwrite this entry */
  locked: boolean;
  /** When true, this entry's content won't trigger further entries during recursive scanning */
  preventRecursion: boolean;
  /** When true, this entry cannot be activated by recursive scanning */
  excludeRecursion: boolean;
  /** When true, this entry only activates during recursive scanning */
  delayUntilRecursion: boolean;
  /** Sub-category tag for the entry (e.g. "location", "item", "lore", "quest") */
  tag: string;
  /** Relationships to other entries: { entryId: relationshipType } */
  relationships: Record<string, string>;
  /** Dynamic state for quests etc. (arbitrary JSON) */
  dynamicState: Record<string, unknown>;
  /** Game-state conditional activation rules */
  activationConditions: ActivationCondition[];
  /** Schedule: only active during certain in-game times/dates */
  schedule: LorebookSchedule | null;
  /** A statement the Decision model answers about the recent chat, used as `decisionMode` says. */
  decisionStatement: string;
  /** How `decisionStatement` acts on activation; `off` ignores it. */
  decisionMode: LorebookDecisionMode;
  /** Newest chat pictures read with the statement (0 to 3), for a decision model that reads pictures. */
  decisionPictures: number;
  /** Ask the statement only when a picture is in the newest N messages; null asks every time. */
  decisionMediaWithin: number | null;
  /** Images sent to the model whenever the entry activates. Always an array from the server; legacy rows read as []. */
  images?: LorebookEntryImage[];

  /** When true, bulk vectorization skips this entry and semantic matching ignores any stored vector */
  excludeFromVectorization: boolean;
  /** Pre-computed embedding vector for semantic matching (null if not vectorized) */
  embedding: number[] | null;
  /** Stable provider/model/profile identity used to reject incompatible query vectors. */
  embeddingSpaceId?: string | null;

  // Message provenance (agent-authored entries only)
  /**
   * Agent that wrote the entry's current content (e.g. "lorebook-keeper"), or
   * null when the entry is human-authored. Set on every agent write; a human
   * content edit clears it, which makes the entry immune to the message-delete
   * cascade. Never client-settable: the HTTP schemas strip these fields.
   */
  sourceAgentId: string | null;
  /**
   * Messages the entry's CURRENT content was derived from (last write wins).
   * Deleting a covered message reverts the entry to its pre-write snapshot or
   * removes it — see chats.storage's message-delete cascade.
   */
  sourceMessageRefs: SourceMessageRef[];

  createdAt: string;
  updatedAt: string;
}

/** A rule for conditional lorebook activation based on game state. */
export interface ActivationCondition {
  /** The game state field to check (e.g. "location", "time_of_day") */
  field: string;
  /** Comparison operator */
  operator: "equals" | "not_equals" | "contains" | "not_contains" | "gt" | "lt";
  /** Value to compare against */
  value: string;
}

/** Schedule for time-based activation. */
export interface LorebookSchedule {
  /** In-game times when active (e.g. ["morning", "evening"]) */
  activeTimes: string[];
  /** In-game dates/seasons when active */
  activeDates: string[];
  /** In-game locations where active */
  activeLocations: string[];
}

/** Per-chat runtime state for sticky/cooldown/delay lorebook entry timing. */
export interface LorebookEntryTimingState {
  /** Message index when this entry was last activated */
  lastActivatedAt: number | null;
  /** Sticky messages remaining after the original activation */
  stickyCount: number;
  /** Messages remaining before this entry may activate again */
  cooldownRemaining: number;
  /** Messages remaining before this entry may first activate */
  delayRemaining: number;
}

/** Quest-specific fields for quest-type lorebook entries. */
export interface QuestData {
  stages: QuestStage[];
  currentStageIndex: number;
  completed: boolean;
  rewards: string[];
}

/** A single stage/objective in a quest. */
export interface QuestStage {
  name: string;
  description: string;
  objectives: QuestObjective[];
  completionTrigger: string;
}

/** An objective within a quest stage. */
export interface QuestObjective {
  text: string;
  completed: boolean;
}
