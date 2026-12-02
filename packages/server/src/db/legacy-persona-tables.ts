// ──────────────────────────────────────────────
// Legacy persona tables (storage format 11 and older)
//
// Until format 12, personas lived in their own table family. Format 12 files
// them in `characters` (`library: "persona"`) with their versions, gallery
// images and groups in the character tables (#10015, D3b). These definitions
// exist only so the store can still load an older directory through its normal
// per-file recovery and hand the rows to the format-12 merge
// (`persona-library-migration.ts`). They are deliberately NOT exported from
// `db/schema`: nothing at runtime may read or write them.
// ──────────────────────────────────────────────
import { fileTable, integer, text } from "./file-schema.js";

export const legacyPersonas = fileTable("personas", {
  id: text("id").primaryKey(),
  /** Authored persona card as CharacterData JSON (format 11); flat columns before that. */
  data: text("data").notNull(),
  comment: text("comment").notNull().default(""),
  avatarPath: text("avatar_path"),
  isActive: text("is_active").notNull().default("false"),
  embedding: text("embedding"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const legacyPersonaCardVersions = fileTable("persona_card_versions", {
  id: text("id").primaryKey(),
  personaId: text("persona_id")
    .notNull()
    .references(() => legacyPersonas.id, { onDelete: "cascade" }),
  /** Flat persona snapshot (`PersonaCardSnapshot`) as JSON. */
  data: text("data").notNull(),
  comment: text("comment").notNull().default(""),
  avatarPath: text("avatar_path"),
  version: text("version").notNull().default(""),
  source: text("source").notNull().default("manual"),
  reason: text("reason").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const legacyPersonaGroups = fileTable("persona_groups", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  /** JSON array of persona IDs */
  personaIds: text("persona_ids").notNull().default("[]"),
  /** The folder icon's colour and cover (ui/kolacheee); carried into `character_groups`. */
  color: text("color"),
  cover: text("cover"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const legacyPersonaImages = fileTable("persona_images", {
  id: text("id").primaryKey(),
  personaId: text("persona_id")
    .notNull()
    .references(() => legacyPersonas.id, { onDelete: "cascade" }),
  sourceChatImageId: text("source_chat_image_id"),
  filePath: text("file_path").notNull(),
  variantGroupId: text("variant_group_id"),
  variantSelected: integer("variant_selected").notNull().default(0),
  variantHistoryRecovered: integer("variant_history_recovered"),
  generation: text("generation"),
  prompt: text("prompt").notNull().default(""),
  provider: text("provider").notNull().default(""),
  model: text("model").notNull().default(""),
  width: integer("width"),
  height: integer("height"),
  customKind: text("custom_kind"),
  customName: text("custom_name"),
  description: text("description"),
  createdAt: text("created_at").notNull(),
});

/** The legacy table names, in the order the merge moves them (parents first). */
export const LEGACY_PERSONA_TABLE_NAMES = [
  "personas",
  "persona_card_versions",
  "persona_images",
  "persona_groups",
] as const;
export type LegacyPersonaTableName = (typeof LEGACY_PERSONA_TABLE_NAMES)[number];

export const legacyPersonaTables = {
  legacyPersonas,
  legacyPersonaCardVersions,
  legacyPersonaGroups,
  legacyPersonaImages,
};
