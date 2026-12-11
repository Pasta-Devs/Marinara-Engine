// ──────────────────────────────────────────────
// Schema: Prompt Presets, Groups, Sections & Choices
// ──────────────────────────────────────────────
import { fileTable, text, integer } from "../file-schema.js";

export const promptPresets = fileTable("prompt_presets", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  imagePath: text("image_path"),
  /** Conversation-mode system prompt template */
  conversationPrompt: text("conversation_prompt").notNull().default(""),
  /** Game-mode GM prompt template */
  gamePrompt: text("game_prompt").notNull().default(""),
  /** JSON of the Game Mode story settings this preset carries (GamePresetStorySettings); empty = none */
  gameStorySettings: text("game_story_settings").notNull().default(""),
  /** JSON array of section IDs in order */
  sectionOrder: text("section_order").notNull().default("[]"),
  /** JSON array of group IDs in order */
  groupOrder: text("group_order").notNull().default("[]"),
  /** JSON array of variable groups */
  variableGroups: text("variable_groups").notNull().default("[]"),
  /** JSON object of current variable values */
  variableValues: text("variable_values").notNull().default("{}"),
  /** JSON object of generation parameters */
  parameters: text("parameters").notNull().default("{}"),
  /** Auto-wrapping format: "xml" | "markdown" */
  wrapFormat: text("wrap_format").notNull().default("xml"),
  /** Default display mode for character-scoped regex; chats may override it. */
  scopedRegexMode: text("scoped_regex_mode").notNull().default("disabled"),
  /** JSON object of saved default variable selections for this preset */
  defaultChoices: text("default_choices").notNull().default("{}"),
  /** Whether this is the built-in default preset */
  isDefault: text("is_default").notNull().default("false"),
  /** Author of this preset */
  author: text("author").notNull().default(""),
  /** JSON array of tags for organisation (e.g. "Imported", "ST" on an imported preset) */
  tags: text("tags").notNull().default("[]"),
  /** Reserved identifier for Engine-owned presets; never accepted from user input. */
  systemKey: text("system_key").notNull().default(""),
  /**
   * JSON of a SillyTavern import's settings with no place here (StPresetExtras), written back by "Export for
   * SillyTavern" so the file loads the same in SillyTavern. Empty for presets made here.
   */
  sillyTavernExtras: text("st_extras").notNull().default(""),
  /** Pre-computed semantic embedding of name/description/author (JSON float[]), null until vectorized (#4768) */
  embedding: text("embedding"),
  /**
   * Set when the item was moved to Recently deleted (ISO time; QC panel 7 p2-01). A trashed row keeps everything it
   * links to, is left out of every list and by-id read, and is removed for good after the chat trash's retention period.
   */
  deletedAt: text("deleted_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const promptGroups = fileTable("prompt_groups", {
  id: text("id").primaryKey(),
  presetId: text("preset_id")
    .notNull()
    .references(() => promptPresets.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  /** Self-referencing parent group for nesting (null = top-level) */
  parentGroupId: text("parent_group_id"),
  order: integer("order").notNull().default(100),
  enabled: text("enabled").notNull().default("true"),
  createdAt: text("created_at").notNull(),
});

export const promptSections = fileTable("prompt_sections", {
  id: text("id").primaryKey(),
  presetId: text("preset_id")
    .notNull()
    .references(() => promptPresets.id, { onDelete: "cascade" }),
  identifier: text("identifier").notNull(),
  name: text("name").notNull(),
  content: text("content").notNull().default(""),
  role: text("role", { enum: ["system", "user", "assistant"] })
    .notNull()
    .default("system"),
  enabled: text("enabled").notNull().default("true"),
  isMarker: text("is_marker").notNull().default("false"),
  /** Group this section belongs to */
  groupId: text("group_id"),
  /** JSON MarkerConfig for marker sections */
  markerConfig: text("marker_config"),
  injectionPosition: text("injection_position", { enum: ["ordered", "depth"] })
    .notNull()
    .default("ordered"),
  injectionDepth: integer("injection_depth").notNull().default(0),
  injectionOrder: integer("injection_order").notNull().default(100),
  // Legacy columns kept for backward compat — no longer used by assembler
  wrapInXml: text("wrap_in_xml").notNull().default("false"),
  xmlTagName: text("xml_tag_name").notNull().default(""),
  forbidOverrides: text("forbid_overrides").notNull().default("false"),
  /** "true" sends this prompt block without the preset's wrap format (group wrapping still applies; ignored for markers) */
  skipWrap: text("skip_wrap").notNull().default("false"),
});

export const choiceBlocks = fileTable("choice_blocks", {
  id: text("id").primaryKey(),
  presetId: text("preset_id")
    .notNull()
    .references(() => promptPresets.id, { onDelete: "cascade" }),
  /** Machine name used in macros, e.g. "POV" → {{POV}} */
  variableName: text("variable_name").notNull(),
  /** Human-readable question shown to the user */
  question: text("question").notNull(),
  /** JSON array of ChoiceOption[] */
  options: text("options").notNull().default("[]"),
  /** If true, the user can select multiple options */
  multiSelect: text("multi_select").notNull().default("false"),
  /** Separator for joining multiple values (default ", ") */
  separator: text("separator").notNull().default(", "),
  /** If true, randomly pick one of the user's selected options each generation */
  randomPick: text("random_pick").notNull().default("false"),
  /** UI presentation mode for the choice picker */
  displayMode: text("display_mode").notNull().default("auto"),
  /** Manual or alphabetic option presentation */
  optionSort: text("option_sort").notNull().default("manual"),
  /** Sort order for display / question sequence */
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull(),
});
