// Raw persona rows for regressions. Since storage format 12 (#10015) a persona is a `characters` row
// with `library: "persona"`, its saved versions are `character_card_versions` rows holding a card, and
// its gallery is `character_images`. These helpers keep the old raw-row shape tests were written
// against (`StoredPersonaRow`: `{ id, data, comment, avatarPath, isActive, embedding, createdAt, updatedAt }`)
// so a test reads and plants persona rows the way the store holds them, without the legacy table.
import { and, eq } from "../../../packages/server/src/db/file-query.js";
import { characterCardVersions, characters } from "../../../packages/server/src/db/schema/index.js";
import type { StoredPersonaRow } from "../../../packages/server/src/services/personas/persona-card-storage.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyDB = any;
type PersonaRowInput = Omit<StoredPersonaRow, "isActive"> & { isActive?: string };

const isPersona = (id: string) => and(eq(characters.id, id), eq(characters.library, "persona"));

/** A stored persona row as the `characters` row that holds it. */
export function personaCharacterRow(row: PersonaRowInput) {
  return {
    id: row.id,
    data: row.data,
    comment: row.comment ?? "",
    avatarPath: row.avatarPath ?? null,
    spriteFolderPath: null,
    library: "persona",
    embedding: row.embedding ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function storedPersonaRow(row: typeof characters.$inferSelect): StoredPersonaRow {
  return {
    id: row.id,
    data: row.data,
    comment: row.comment ?? "",
    avatarPath: row.avatarPath ?? null,
    isActive: "false",
    embedding: row.embedding ?? null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Plant one or more persona rows directly, as `db.insert(personas).values(...)` did. */
export async function insertPersonaRows(db: AnyDB, rows: PersonaRowInput | PersonaRowInput[]) {
  const list = Array.isArray(rows) ? rows : [rows];
  await db.insert(characters).values(list.map(personaCharacterRow));
}

/** Every stored persona row, in the old raw shape. */
export async function selectPersonaRows(db: AnyDB): Promise<StoredPersonaRow[]> {
  const rows = await db.select().from(characters).where(eq(characters.library, "persona"));
  return (rows as Array<typeof characters.$inferSelect>).map(storedPersonaRow);
}

/** One stored persona row in the old raw shape, or undefined (also for a character card's id). */
export async function selectPersonaRow(db: AnyDB, id: string): Promise<StoredPersonaRow | undefined> {
  const [row] = await db.select().from(characters).where(isPersona(id));
  return row ? storedPersonaRow(row) : undefined;
}

/** Overwrite stored persona columns directly, as `db.update(personas).set(...)` did. `isActive` is ignored. */
export async function updatePersonaRow(db: AnyDB, id: string, set: Partial<PersonaRowInput>) {
  const { isActive: _isActive, id: _id, ...columns } = set;
  await db.update(characters).set(columns).where(isPersona(id));
}

/** A persona's saved version rows (`characterId` is the persona id; `data` holds a card). */
export async function selectPersonaVersionRows(db: AnyDB, personaId: string) {
  return db.select().from(characterCardVersions).where(eq(characterCardVersions.characterId, personaId));
}
