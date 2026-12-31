// Character Card V2 Types (compatible with ST / Chub)
import type { CardFieldAlternative } from "../schemas/card-field-alternative.schema.js";
import type { WardrobeItem } from "../schemas/wardrobe.schema.js";
import type { ChoiceDisplayMode, ChoiceOption, ChoiceOptionSort } from "./prompt.js";

/** Full Character Card V2 envelope. */
export interface CharacterCardV2 {
  spec: "chara_card_v2";
  spec_version: "2.0";
  data: CharacterData;
}

/** Core character data (V2 spec). */
export interface CharacterData {
  name: string;
  /** Short metadata synopsis for library previews. Not sent to the model. */
  summary?: string;
  description: string;
  personality: string;
  scenario: string;
  first_mes: string;
  mes_example: string;
  creator_notes: string;
  system_prompt: string;
  post_history_instructions: string;
  tags: string[];
  creator: string;
  character_version: string;
  alternate_greetings: string[];
  extensions: CharacterExtensions;
  character_book: CharacterBook | null;
  [key: string]: unknown;
}

/** ST-compatible extension fields. */
export interface CharacterExtensions {
  wardrobe?: { items: WardrobeItem[] };
  /** Chat-specific replacements; the authored base fields remain unchanged. */
  cardFieldAlternatives?: CardFieldAlternative[];
  talkativeness: number;
  fav: boolean;
  world: string;
  depth_prompt: DepthPrompt;
  /** Marinara Engine extension: character backstory / lore */
  backstory: string;
  /** Marinara Engine extension: physical appearance description */
  appearance: string;
  /** Marinara Engine: the card minus its private parts, for prompts about others. Never in the own card. */
  publicFace?: string;
  /** Marinara Engine: use `imageAppearance` instead of `appearance` in image prompts. */
  imageAppearanceEnabled?: boolean;
  /** Marinara Engine: appearance text used for image prompts when the override is enabled. */
  imageAppearance?: string;
  /** Marinara Engine: negative image tags used while the image tags checkmark is on. */
  imageNegativeTags?: string;
  /** Marinara Engine: Name display color/gradient (CSS value, e.g. "linear-gradient(90deg, #ff6b6b, #ffd93d)" or "#ff6b6b") */
  nameColor?: string;
  /** Marinara Engine: Dialogue highlight color — text in quotation marks is bold + colored with this */
  dialogueColor?: string;
  /** Marinara Engine: Chat bubble / dialogue box background color */
  boxColor?: string;
  /** Marinara Engine: Alternative names/nicknames that should be colored with this
   *  character's nameColor when they appear in chat prose. The character's primary
   *  `name` is always a trigger; these are additional aliases (e.g. "Kate", "Kitty"). */
  nameAliases?: string[];
  /** Marinara Engine: RPG stats toggle + custom attributes */
  rpgStats?: RPGStatsConfig;
  /** Marinara Engine: the picture on this character's fight token. Missing means the avatar. */
  combatIcon?: CombatIconChoice;
  /** Marinara Engine: starting builds for Game Mode rulesets, keyed by ruleset id. A game copies
   *  the one it needs; a sheet for a ruleset that is not installed is kept dormant. */
  rulesetSheets?: Record<string, unknown>;
  /**
   * Marinara Engine: Tracker fields the card starts with. A character's are copied into each new Roleplay chat; a
   * persona's into a chat's Persona Stats custom fields (#11940).
   */
  trackerCustomFieldDefaults?: CharacterTrackerCustomFieldDefault[];
  /** Marinara Engine: Conversation-mode availability status */
  conversationStatus?: import("./chat.js").ConversationPresenceStatus;
  /** Marinara Engine (Conversation mode ONLY): manual presence override. Like the
   *  schedule, it belongs to the character and applies in every Conversation chat;
   *  `null` means no override. Chats cache a resolved copy in
   *  `chats.metadata.conversationStatusOverrides`. */
  conversationStatusOverride?: import("./chat.js").ConversationStatusOverride | null;
  /** Marinara Engine (Conversation mode ONLY): the character's weekly schedule. The
   *  character owns it; every conversation chat caches a resolved copy in
   *  `chats.metadata.characterSchedules`. Per-chat opt-out lives on the chat as
   *  `conversationSchedulesEnabled`. */
  conversationSchedule?: import("../utils/conversation-presence.js").WeekSchedule;
  /** Renew the weekly Conversation schedule when its week ends. Defaults on when a schedule exists. */
  conversationScheduleAutoRenew?: boolean;
  /** Marinara Engine (Conversation mode ONLY): characters this schedule is linked with, stored only on the
   *  card where the link was made. See `resolveScheduleLinks` for the other side. */
  conversationScheduleLinks?: import("../utils/conversation-schedule-links.js").ConversationScheduleLink[];
  /** Marinara Engine: pronunciation override used when sending this character's name to TTS. */
  phoneticName?: string;
  /** Marinara Engine (Conversation mode ONLY): display name shown as the sender label
   *  in Convo and used for attribution in the convo prompt. Never read in RP/VN/Game. */
  convoDisplayName?: string;
  /** Marinara Engine (Conversation mode ONLY): when true, prepend a line declaring the
   *  convo display name to this character's card so the model can map the display name
   *  to this specific card. No effect without a convoDisplayName. Never read in RP/VN/Game. */
  convoDisplayNameInCard?: boolean;
  /** Marinara Engine (Conversation mode ONLY): public "about me" profile. The
   *  cross-chat default; a per-chat override can supersede it. Never read in RP/VN/Game. */
  aboutMe?: string;
  /** Marinara Engine (Conversation mode ONLY): behavior directive + insertion strategy.
   *  Never read in RP/VN/Game. */
  convoBehavior?: ConvoBehaviorConfig;
  /** Marinara Engine: character-specific direction for Conversation selfie image prompts. */
  conversationImageInstructions?: string;
  /** Retain prior card revisions and automatically advance character_version on edits. */
  versioningEnabled?: boolean;
  /**
   * Also apply conversationImageInstructions to this character's Noodle images. Noodle owns the
   * control; Slurp reads it as the default until the character has its own Slurp choice.
   */
  applyConversationImageInstructionsToNoodle?: boolean;
  /** Marinara Engine: gallery image selected as this character's optional visual reference sheet. */
  characterSheetImageId?: string | null;
  /** Marinara Engine: prefer the selected character sheet over the avatar for image references. */
  useCharacterSheetAsReference?: boolean;
  /** Marinara Engine: interactive onboarding ("skeleton persona") carried by the card. */
  onboarding?: CharacterOnboarding;
  [key: string]: unknown;
}

/**
 * Interactive onboarding: a skeleton persona the card ships. The five persona
 * Card fields are prose that may use `{{variable}}` and `{{#if}}`; `variables`
 * are the questions the player answers once when a chat starts, and the resolved
 * text becomes a real persona. Absent or `enabled: false` means nothing is parsed.
 */
export interface CharacterOnboarding {
  enabled: boolean;
  description: string;
  personality: string;
  backstory: string;
  appearance: string;
  scenario: string;
  variables: CharacterOnboardingVariable[];
  /**
   * Questions for the card's own fields. The answers are saved as chat variables,
   * so a `{{name}}` in the card resolves per chat and the card itself never changes.
   */
  cardVariables: CharacterOnboardingVariable[];
}

/**
 * One onboarding question, shaped like a preset variable. No options = free
 * text; options = a choice whose first option is the default; options plus
 * `allowCustom` = a choice that also accepts the player's own answer. A variable
 * named `player` supplies the created persona's name.
 */
export interface CharacterOnboardingVariable {
  id: string;
  variableName: string;
  question: string;
  /** `description` is optional help text shown to the player under the option label. */
  options: Array<ChoiceOption & { description?: string }>;
  allowCustom: boolean;
  multiSelect: boolean;
  separator: string;
  displayMode: ChoiceDisplayMode;
  optionSort: ChoiceOptionSort;
}

/** Where a Convo-mode behavior directive is inserted into the conversation prompt. */
export type ConvoBehaviorInsertionStrategy =
  | "constant_before"
  | "constant_after"
  | "post_history_replace"
  | "post_history_before"
  | "post_history_after"
  | "macro";

/** Conversation-mode-only behavior directive with a configurable insertion strategy. */
export interface ConvoBehaviorConfig {
  /** The directive text (macros allowed). */
  instruction: string;
  /** How/where the directive is placed in the convo prompt. */
  insertionStrategy: ConvoBehaviorInsertionStrategy;
}

/** RPG stats configuration attached to a character card. */
export interface RPGStatPool {
  name: string;
  value: number;
  max: number;
  color: string;
}

export interface RPGStatsConfig {
  /** Whether RPG stats are enabled for this character */
  enabled: boolean;
  /** Custom attribute list (e.g. STR, DEX, CHA — user can rename/add/remove) */
  attributes: Array<{ name: string; value: number }>;
  /** Hit Points */
  hp: { value: number; max: number };
  /** HP-like bars such as HP, MP, EP, Sanity, etc. */
  pools?: RPGStatPool[];
}

/** What a fight token shows: the avatar, a picture from the owner's gallery, or the initials. */
export type CombatIconChoice =
  { source: "avatar" } | { source: "initials" } | { source: "image"; imageId: string; url: string };

/** A card's default for a text-valued tracker field: the Character Tracker's, or Persona Stats' on a persona card. */
export interface CharacterTrackerCustomFieldDefault {
  name: string;
  value: string;
  /** Persona cards: how the field changes. Read from the card and sent to Persona Stats only, never saved in a chat. */
  trackingNote?: string;
}

/** Depth-injected prompt attached to a character. */
export interface DepthPrompt {
  prompt: string;
  depth: number;
  role: "system" | "user" | "assistant";
}

/** Embedded lorebook inside a character card. */
export interface CharacterBook {
  name: string;
  description: string;
  scan_depth: number;
  token_budget: number;
  recursive_scanning: boolean;
  extensions: Record<string, unknown>;
  entries: CharacterBookEntry[];
}

export type CharacterBookEntryPosition =
  "before_char" | "after_char" | "at_depth" | "depth" | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type CharacterBookEntryRole = "system" | "user" | "assistant" | 0 | 1 | 2;

/** A single entry in a character book. */
export interface CharacterBookEntry {
  keys: string[];
  content: string;
  extensions: Record<string, unknown>;
  enabled: boolean;
  insertion_order: number;
  case_sensitive: boolean;
  name: string;
  priority: number;
  id: number;
  comment: string;
  selective: boolean;
  secondary_keys: string[];
  constant: boolean;
  position: CharacterBookEntryPosition;
  depth?: number;
  role?: CharacterBookEntryRole;
  [key: string]: unknown;
}

/** Our internal Character representation (extends V2 with engine-specific fields). */
export interface Character {
  id: string;
  /** Original V2 data preserved for export compatibility */
  data: CharacterData;
  /** User-only note shown under the character name in selectors and editors */
  comment: string;
  /** Path to avatar image file */
  avatarPath: string | null;
  /** Path to sprite folder */
  spriteFolderPath: string | null;
  /** The library the card is filed in. Optional while personas still have their own API (#10015). */
  library?: CardLibrary;
  createdAt: string;
  updatedAt: string;
}

/**
 * Which library a card is filed in. Both are the same card: the library decides which list it shows in,
 * not what it can do (a character card can still be played as the user, and the other way round).
 */
export type CardLibrary = "character" | "persona";

/** Saved snapshot of a previous character card state. */
export interface CharacterCardVersion {
  id: string;
  characterId: string;
  data: CharacterData;
  comment: string;
  avatarPath: string | null;
  version: string;
  source: "manual" | "agent" | "command" | "restore" | string;
  reason: string;
  createdAt: string;
  /** Monotonic display revision within this card's history. */
  revision: number;
  /** True for the live card state included at the top of history. */
  isCurrent?: boolean;
}

/** Snapshot data saved for a previous persona card state. */
export interface PersonaCardSnapshot {
  cardFieldAlternatives?: string;
  wardrobe?: string;
  name: string;
  creator: string;
  personaVersion: string;
  versioningEnabled: string;
  creatorNotes: string;
  phoneticName?: string;
  summary?: string;
  mes_example?: string;
  description: string;
  personality: string;
  scenario: string;
  backstory: string;
  appearance: string;
  /** Snapshots from before Public Face existed lack it. */
  publicFace?: string;
  /** Marinara Engine: image-prompt override flag, stored as a string like its siblings. */
  imageAppearanceEnabled?: string;
  /** Marinara Engine: appearance text used for image prompts while the override is on. */
  imageAppearance?: string;
  /** Marinara Engine: negative image tags used while the image tags checkmark is on. */
  imageNegativeTags?: string;
  characterSheetImageId: string;
  useCharacterSheetAsReference: string;
  avatarCrop: string;
  nameColor: string;
  dialogueColor: string;
  boxColor: string;
  trackerCardColors: string;
  personaStats: string;
  /** Tracker custom fields as a JSON string array; snapshots from before personas had them lack it. */
  trackerCustomFieldDefaults?: string;
  tags: string;
  savedStatusOptions: string;
  /** Other names as a JSON string array; snapshots from before other names existed lack it. */
  nameAliases?: string;
  /** Conversation mode ONLY fields (convoBehavior stored as a JSON string). */
  convoDisplayName: string;
  aboutMe: string;
  convoBehavior: string;
}

/** Saved snapshot of a previous persona card state. */
export interface PersonaCardVersion {
  id: string;
  personaId: string;
  data: PersonaCardSnapshot;
  comment: string;
  avatarPath: string | null;
  version: string;
  source: "manual" | "agent" | "command" | "restore" | string;
  reason: string;
  createdAt: string;
  /** Monotonic display revision within this card's history. */
  revision: number;
  /** True for the live persona state included at the top of history. */
  isCurrent?: boolean;
}

/** A group of characters (e.g. "Fatui Harbingers") — acts as a preset that adds all members to a chat. */
export interface CharacterGroup {
  id: string;
  name: string;
  description: string;
  avatarPath: string | null;
  /** IDs of characters belonging to this group */
  characterIds: string[];
  /** The library this group belongs to, like `Character.library`. */
  library?: CardLibrary;
  /** The folder this one sits inside (#10402); null at the top level. */
  parentId?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A group of personas — for organising user personas. */
export interface PersonaGroup {
  id: string;
  name: string;
  description: string;
  /** IDs of personas belonging to this group */
  personaIds: string[];
  /** The folder this one sits inside (#10402); null at the top level. */
  parentId?: string | null;
  createdAt: string;
  updatedAt: string;
}
