// ──────────────────────────────────────────────
// Storage format 12: personas join the character tables (#10015, D3b)
//
// Format 11 kept personas in their own table family. Format 12 files each
// persona in `characters` with `library: "persona"`, its saved versions in
// `character_card_versions` (as cards, like a character's), its gallery in
// `character_images` and its groups in `character_groups`. Ids, gallery file
// paths and avatar paths are kept, so every chat, preset and message that
// names a persona still finds it.
//
// This module holds the pure row mapping and the collision scan, shared by
// the boot-time merge in the store, the structured profile import and the
// Mari review restore, so an old-shape row lands the same way from anywhere.
// ──────────────────────────────────────────────
import { completePersonaRow, storedPersonaFromRow } from "../services/personas/persona-card-storage.js";
import type { PersonaStorageRow } from "../services/personas/persona-card-storage.js";
import { migrateLegacyPersonaRow } from "./persona-card-migration.js";
import type { LegacyPersonaTableName } from "./legacy-persona-tables.js";

type Row = Record<string, unknown>;

/** Written to the storage root once the merged rows are durably on disk; from then on the legacy tables are only retired. */
export const PERSONA_LIBRARY_MERGE_MARKER = "persona-library-merge.done";

/** Where each legacy table's rows land. */
export const LEGACY_PERSONA_DESTINATION: Record<LegacyPersonaTableName, string> = {
  personas: "characters",
  persona_card_versions: "character_card_versions",
  persona_images: "character_images",
  persona_groups: "character_groups",
};

/** Thrown before the format-12 merge writes anything, when a persona row's id is already taken by another row. */
export class StorageMigrationCollisionError extends Error {
  readonly table: string;
  readonly id: string;
  readonly incomingName: string;
  readonly existingName: string;

  constructor(options: { table: string; id: string; incomingName: string; existingName: string }) {
    const what =
      options.table === "characters"
        ? `the persona "${options.incomingName}" and the character "${options.existingName}"`
        : `a persona ${describeTable(options.table)} and a character ${describeTable(options.table)}`;
    super(
      `Your personas can't be moved into the character library yet: ${what} share the id "${options.id}". ` +
        `Nothing was changed. Go back to the previous version of Marinara Engine, duplicate one of the two ` +
        `and delete the original (or delete one you no longer need), then update again.`,
    );
    this.name = "StorageMigrationCollisionError";
    this.table = options.table;
    this.id = options.id;
    this.incomingName = options.incomingName;
    this.existingName = options.existingName;
  }
}

function describeTable(table: string) {
  if (table === "character_card_versions") return "saved version";
  if (table === "character_images") return "gallery image";
  if (table === "character_groups") return "group";
  return "row";
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function nullableText(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function cardName(data: unknown): string {
  if (typeof data !== "string") return "";
  try {
    const parsed = JSON.parse(data) as { name?: unknown };
    return typeof parsed?.name === "string" ? parsed.name : "";
  } catch {
    return "";
  }
}

/** A persona row (any format the loader hands over) as its `characters` row. */
export function characterRowFromLegacyPersona(row: Row): Row {
  const stored = migrateLegacyPersonaRow(row);
  return {
    id: stored.id,
    data: stored.data,
    comment: text(stored.comment),
    avatarPath: nullableText(stored.avatarPath),
    spriteFolderPath: null,
    library: "persona",
    embedding: nullableText(stored.embedding),
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
  };
}

/** True when a saved version's `data` is the flat persona snapshot rather than a card. */
function isFlatSnapshot(value: unknown): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    (Object.hasOwn(value, "personaVersion") || Object.hasOwn(value, "versioningEnabled"))
  );
}

/**
 * A flat persona snapshot (`PersonaCardSnapshot`) as the card a character version stores. The
 * persona API turns it back into the same flat snapshot when it lists versions.
 */
export function cardFromPersonaSnapshot(snapshot: Record<string, unknown>, ownerId: string, createdAt: string): string {
  const flat = Object.fromEntries(Object.entries(snapshot).filter(([, value]) => typeof value === "string"));
  return storedPersonaFromRow(
    completePersonaRow({ ...flat, id: ownerId, createdAt, updatedAt: createdAt } as unknown as PersonaStorageRow),
  ).data;
}

/** A saved persona version as its `character_card_versions` row. */
export function characterVersionRowFromLegacyPersonaVersion(row: Row): Row {
  const ownerId = text(row.personaId);
  const createdAt = text(row.createdAt);
  let data = text(row.data, "{}");
  try {
    const parsed: unknown = JSON.parse(data);
    if (isFlatSnapshot(parsed)) data = cardFromPersonaSnapshot(parsed, ownerId, createdAt);
  } catch {
    // An unreadable snapshot moves as it is; the version list reads it as an empty card, as before.
  }
  return {
    id: row.id,
    characterId: ownerId,
    data,
    comment: text(row.comment),
    avatarPath: nullableText(row.avatarPath),
    version: text(row.version),
    source: text(row.source, "manual"),
    reason: text(row.reason),
    createdAt,
  };
}

/** A persona gallery image as its `character_images` row: same columns, the owner renamed. */
export function characterImageRowFromLegacyPersonaImage(row: Row): Row {
  const { personaId, ...rest } = row;
  return { ...rest, characterId: personaId };
}

/** A persona group as its `character_groups` row. Persona groups never had an avatar. */
export function characterGroupRowFromLegacyPersonaGroup(row: Row): Row {
  return {
    id: row.id,
    name: text(row.name),
    description: text(row.description),
    avatarPath: null,
    characterIds: text(row.personaIds, "[]"),
    library: "persona",
    color: typeof row.color === "string" ? row.color : null,
    cover: typeof row.cover === "string" ? row.cover : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Map one legacy row to its destination table and row. */
export function mapLegacyPersonaRow(table: LegacyPersonaTableName, row: Row): { table: string; row: Row } {
  switch (table) {
    case "personas":
      return { table: "characters", row: characterRowFromLegacyPersona(row) };
    case "persona_card_versions":
      return { table: "character_card_versions", row: characterVersionRowFromLegacyPersonaVersion(row) };
    case "persona_images":
      return { table: "character_images", row: characterImageRowFromLegacyPersonaImage(row) };
    case "persona_groups":
      return { table: "character_groups", row: characterGroupRowFromLegacyPersonaGroup(row) };
  }
}

/**
 * Whether an existing destination row with the same id is this same persona row half-moved by an
 * interrupted merge (fine: the legacy row is still the source and overwrites it) or a different row
 * (a true collision: block).
 */
export function isSameMovedRow(table: string, existing: Row, incoming: Row): boolean {
  if (table === "characters" || table === "character_groups") return existing.library === "persona";
  if (table === "character_card_versions" || table === "character_images") {
    return existing.characterId === incoming.characterId;
  }
  return false;
}

/**
 * Read-only: the first true id collision between the legacy rows and the destination tables, as the
 * error to throw, or null. Runs before the merge writes anything (and before the manifest moves to
 * format 12), so going back a version is still safe when it blocks.
 */
export function findPersonaLibraryCollision(
  legacy: Partial<Record<LegacyPersonaTableName, Row[]>>,
  destinationRows: (table: string) => Row[],
): StorageMigrationCollisionError | null {
  for (const [legacyTable, rows] of Object.entries(legacy) as Array<[LegacyPersonaTableName, Row[] | undefined]>) {
    if (!rows || rows.length === 0) continue;
    const destination = LEGACY_PERSONA_DESTINATION[legacyTable];
    const existingById = new Map(destinationRows(destination).map((row) => [String(row.id), row]));
    for (const row of rows) {
      const mapped = mapLegacyPersonaRow(legacyTable, row).row;
      const existing = existingById.get(String(mapped.id));
      if (!existing || isSameMovedRow(destination, existing, mapped)) continue;
      return new StorageMigrationCollisionError({
        table: destination,
        id: String(mapped.id),
        incomingName: destination === "characters" ? cardName(mapped.data) : text(mapped.name),
        existingName: destination === "characters" ? cardName(existing.data) : text(existing.name),
      });
    }
  }
  return null;
}
