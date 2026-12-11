// ──────────────────────────────────────────────
// Schema: Characters (both libraries) & Character Groups
// ──────────────────────────────────────────────
import { fileTable, text } from "../file-schema.js";

export const characters = fileTable("characters", {
  id: text("id").primaryKey(),
  /** Full CharacterData V2 as JSON */
  data: text("data").notNull(),
  /** User-only note shown under the character name for disambiguation */
  comment: text("comment").notNull().default(""),
  avatarPath: text("avatar_path"),
  spriteFolderPath: text("sprite_folder_path"),
  /**
   * Which library the card is filed in: "character" or "persona" (`CardLibrary`). Lists and name lookups
   * filter by it; by-id reads don't, so a card keeps resolving after it moves libraries. Rows written
   * before the column existed load as "character".
   */
  library: text("library").notNull().default("character"),
  /** Pre-computed semantic embedding (JSON float[]), null until vectorized (#4768) */
  embedding: text("embedding"),
  /**
   * Set when the item was moved to Recently deleted (ISO time; QC panel 7 p2-01). A trashed row keeps everything it
   * links to, is left out of every list and by-id read, and is removed for good after the chat trash's retention period.
   */
  deletedAt: text("deleted_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const characterCardVersions = fileTable("character_card_versions", {
  id: text("id").primaryKey(),
  characterId: text("character_id")
    .notNull()
    .references(() => characters.id, { onDelete: "cascade" }),
  /** Full CharacterData V2 snapshot as JSON */
  data: text("data").notNull(),
  /** Snapshot of the user-only comment/title at the time of the version */
  comment: text("comment").notNull().default(""),
  avatarPath: text("avatar_path"),
  /** Human-visible card version string from data.character_version */
  version: text("version").notNull().default(""),
  /** What created this snapshot: manual, agent, command, restore, etc. */
  source: text("source").notNull().default("manual"),
  reason: text("reason").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const characterGroups = fileTable("character_groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  avatarPath: text("avatar_path"),
  /** JSON array of character IDs */
  characterIds: text("character_ids").notNull().default("[]"),
  /** The library this group belongs to ("character" | "persona"), like `characters.library`. */
  library: text("library").notNull().default("character"),
  /** The folder icon's colour ("#rrggbb"); null = the theme's own. */
  color: text("color"),
  /** A small picture data URL shown on the folder's front; null = none. */
  cover: text("cover"),
  /** The folder this one sits inside (#10402); null at the top level. Older rows have none. */
  parentId: text("parent_id"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
