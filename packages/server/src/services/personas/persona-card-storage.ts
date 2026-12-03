import {
  cardFromPersona,
  completePersonaRow,
  flatPersonaRowFromCard,
  type CharacterData,
  type PersonaFlatRow,
} from "@marinara-engine/shared";
import type { PersonaCardWrite } from "../storage/characters.storage.js";
import { projectPersona } from "./persona-projector.js";

export { completePersonaRow };

/** On-disk persona row: record metadata plus the authored card as CharacterData JSON in `data`. */
export type StoredPersonaRow = {
  id: string;
  /** CharacterData JSON. */
  data: string;
  comment: string;
  avatarPath: string | null;
  /** Always "false" since format 12: the active persona lives in settings, never on the card. */
  isActive: string;
  embedding: string | null;
  createdAt: string;
  updatedAt: string;
};

/**
 * Flat serialized persona view every storage reader gets (shared since #10015 D4b).
 */
export type PersonaStorageRow = PersonaFlatRow;

/**
 * Fold a flat persona row into record metadata plus one serialized CharacterData card. Pass the
 * currently stored card as `base` when updating, so greetings, lore and extensions the persona
 * view does not know survive the save.
 */
export function storedPersonaFromRow(row: PersonaStorageRow, base?: CharacterData): StoredPersonaRow {
  const {
    id: _id,
    comment: _comment,
    avatarPath: _avatarPath,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    isActive: _isActive,
    ...authored
  } = projectPersona(row);
  return {
    id: row.id,
    data: JSON.stringify(cardFromPersona(authored, base)),
    comment: row.comment,
    avatarPath: row.avatarPath,
    isActive: row.isActive,
    embedding: row.embedding,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The stored card to overlay on save; an unreadable or missing card means no base. */
export function storedCardBase(data: unknown): CharacterData | undefined {
  if (typeof data !== "string") return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(data);
  } catch {
    return undefined;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
  const card = parsed as CharacterData;
  const extensions = card.extensions && typeof card.extensions === "object" ? card.extensions : {};
  return { ...card, extensions } as CharacterData;
}

/** Rebuild every flat persona column from record metadata and the serialized CharacterData card. */
export function personaRowFromStored(stored: StoredPersonaRow): PersonaStorageRow {
  // A row without `data` is a pre-format-11 flat row the migration has not converted (a raw
  // import, a hand edit). Read it through the same normalization instead of failing.
  if (typeof stored.data !== "string") {
    return personaRowFromStored(storedPersonaFromRow(stored as unknown as PersonaStorageRow));
  }
  return flatPersonaRowFromCard(stored);
}

/** Flat serialized persona fields a writer sends: the REST encoders' output, backup rows, importer fields. */
export type EncodedPersonaFields = Partial<
  Omit<PersonaStorageRow, "id" | "isActive" | "embedding" | "createdAt" | "updatedAt">
>;

/**
 * Turn flat serialized persona fields into a card write. Each sent field is decoded the way
 * `projectPersona` reads it and replaces that field whole, exactly as a flat row save did.
 * Record fields (`comment`, `avatarPath`) stay on the record.
 */
export function personaWriteFromEncoded(encoded: EncodedPersonaFields): PersonaCardWrite {
  const { comment, avatarPath, ...fields } = encoded;
  const sent = Object.keys(fields).filter((key) => fields[key as keyof typeof fields] !== undefined);
  const decoded = projectPersona(completePersonaRow({ id: "", createdAt: "", updatedAt: "", ...fields }));
  const persona = Object.fromEntries(sent.map((key) => [key, decoded[key as keyof typeof decoded]]));
  return {
    ...(sent.length > 0 && { persona: persona as PersonaCardWrite["persona"] }),
    ...(comment !== undefined && { comment }),
    ...(avatarPath !== undefined && { avatarPath }),
  };
}

/** List the flat columns that change after a row is folded into a stored row and rebuilt. */
export function personaRowChanges(row: PersonaStorageRow): string[] {
  const rebuilt = personaRowFromStored(storedPersonaFromRow(row));
  return Object.keys(row)
    .filter((column) => {
      const key = column as keyof PersonaStorageRow;
      return rebuilt[key] !== row[key];
    })
    .sort();
}
