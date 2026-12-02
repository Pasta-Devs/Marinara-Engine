// ──────────────────────────────────────────────
// Which cards are filed in the persona library
//
// Both libraries share `characters` and the tables keyed by its id (`character_images`,
// `character_card_versions`) since storage format 12 (#10015). A query over one of those tables
// that is not scoped to one owner (by tag, by source chat image, ...) uses this to keep each
// library's rows apart.
// ──────────────────────────────────────────────
import { eq } from "../../db/file-query.js";
import type { DB } from "../../db/connection.js";
import { characters } from "../../db/schema/index.js";

/** Ids of every card in the persona library. */
export async function personaCardIds(db: DB): Promise<Set<string>> {
  const rows = await db.select({ id: characters.id }).from(characters).where(eq(characters.library, "persona"));
  return new Set(rows.map((row) => row.id));
}
