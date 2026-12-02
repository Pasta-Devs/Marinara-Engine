// ──────────────────────────────────────────────
// Profile backups: the persona tables keep their format-11 shape
//
// Since storage format 12 the persona library lives in the character tables (#10015). A profile is
// a portable file that an older install may import, and an older install reads personas only from
// the persona tables. So a profile still carries personas in `personas`, `persona_card_versions`,
// `persona_images` and `persona_groups`, as format 11 wrote them, and the character tables carry the
// character library only. Importing maps those tables back (`mapLegacyPersonaRow`), which is also
// how every profile made before format 12 lands.
// ──────────────────────────────────────────────
import { personaVersionFromStored } from "../storage/characters.storage.js";

type Row = Record<string, unknown>;
type ProfileTables = Record<string, Row[] | undefined>;

/** The tables a profile writes in the format-11 shape, and the character table each one is cut from. */
export const PROFILE_PERSONA_TABLES = {
  personas: "characters",
  persona_card_versions: "character_card_versions",
  persona_images: "character_images",
  persona_groups: "character_groups",
} as const;

const PROFILE_CARD_TABLES = new Set<string>([
  ...Object.keys(PROFILE_PERSONA_TABLES),
  ...Object.values(PROFILE_PERSONA_TABLES),
]);

/** Whether a table's profile rows come from `toProfileCardTables` rather than a plain select. */
export function isProfileCardTable(tableName: string) {
  return PROFILE_CARD_TABLES.has(tableName);
}

function withoutLibrary(row: Row): Row {
  const { library: _library, ...rest } = row;
  return rest;
}

/**
 * Split the stored card tables into the profile's shape: character-library rows stay in the character
 * tables (without the `library` column older installs don't know), persona-library rows and the rows
 * they own move to the persona tables in their format-11 columns. Persona cards keep their `data` card
 * here; the profile sanitizer flattens them as it always has.
 */
export function toProfileCardTables(stored: {
  characters: Row[];
  character_card_versions: Row[];
  character_images: Row[];
  character_groups: Row[];
}): Record<string, Row[]> {
  const personaIds = new Set(stored.characters.filter((row) => row.library === "persona").map((row) => String(row.id)));
  const ownedByPersona = (row: Row) => personaIds.has(String(row.characterId));

  return {
    characters: stored.characters.filter((row) => row.library !== "persona").map(withoutLibrary),
    personas: stored.characters
      .filter((row) => row.library === "persona")
      .map((row) => ({
        id: row.id,
        data: row.data,
        comment: row.comment ?? "",
        avatarPath: row.avatarPath ?? null,
        isActive: "false",
        embedding: row.embedding ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
    character_card_versions: stored.character_card_versions.filter((row) => !ownedByPersona(row)),
    persona_card_versions: stored.character_card_versions.filter(ownedByPersona).map((row) => {
      const version = personaVersionFromStored(row as Parameters<typeof personaVersionFromStored>[0]);
      return { ...version, data: JSON.stringify(version.data) };
    }),
    character_images: stored.character_images.filter((row) => !ownedByPersona(row)),
    persona_images: stored.character_images.filter(ownedByPersona).map((row) => {
      const { characterId, ...rest } = row;
      return { id: rest.id, personaId: characterId, ...rest };
    }),
    character_groups: stored.character_groups.filter((row) => row.library !== "persona").map(withoutLibrary),
    persona_groups: stored.character_groups
      .filter((row) => row.library === "persona")
      .map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description ?? "",
        personaIds: row.characterIds ?? "[]",
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      })),
  };
}

/** Replace a profile snapshot's card tables with their profile shape. */
export function withProfileCardTables(tables: ProfileTables): ProfileTables {
  const split = toProfileCardTables({
    characters: tables.characters ?? [],
    character_card_versions: tables.character_card_versions ?? [],
    character_images: tables.character_images ?? [],
    character_groups: tables.character_groups ?? [],
  });
  return { ...tables, ...split };
}
