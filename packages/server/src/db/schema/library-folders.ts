// ──────────────────────────────────────────────
// Schema: Resource Library Folders
// ──────────────────────────────────────────────
import { fileTable, integer, text } from "../file-schema.js";

export const libraryFolders = fileTable("library_folders", {
  id: text("id").primaryKey(),
  scope: text("scope").notNull(),
  name: text("name").notNull(),
  collapsed: text("collapsed").notNull().default("false"),
  // Older folders and direct writes can omit this field. Only "true" pauses regex scripts.
  paused: text("paused").default("false"),
  sortOrder: integer("sort_order").notNull().default(0),
  /** The folder this one sits inside (#10402); null at the top level. Older rows have none. */
  parentId: text("parent_id"),
  /** JSON array of resource IDs assigned to this folder. */
  itemIds: text("item_ids").notNull().default("[]"),
  /** The folder icon's colour ("#rrggbb"); null = the theme's own. */
  color: text("color"),
  /** A small picture data URL shown on the folder's front; null = none. */
  cover: text("cover"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
