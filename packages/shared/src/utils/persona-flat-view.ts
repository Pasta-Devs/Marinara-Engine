// The flat persona view of a card (#10015)
//
// The persona API has always answered a flat `Persona`. Since format 12 a persona is a card, and this
// file is the one place that turns a card into that flat view: the server's `/personas` routes and the
// client (which reads persona cards through the card routes) both use it, so they cannot drift apart.
import type { CharacterData } from "../types/character.js";
import type { Persona } from "../types/persona.js";
import type { PersonaCreateInput, PersonaUpdateInput } from "../schemas/persona.schema.js";
import { personaFromCard } from "./authored-card.js";
import { normalizeAvatarCrop } from "./avatar-crop.js";
import { normalizeCardFieldAlternatives } from "./card-field-alternatives.js";
import { normalizeWardrobeItems } from "./wardrobe.js";
import {
  normalizeConvoBehavior,
  normalizeNameAliases,
  normalizePersonaStats,
  normalizePersonaStringArray,
  normalizeTrackerCardColorConfig,
} from "./persona-normalization.js";

/**
 * Flat serialized persona view every storage reader gets. JSON-backed fields and
 * booleans stay serialized text; decode with `projectPersona()` for API output.
 */
export type PersonaFlatRow = {
  id: string;
  name: string;
  comment: string;
  creator: string;
  personaVersion: string;
  versioningEnabled: string;
  creatorNotes: string;
  phoneticName: string;
  cardFieldAlternatives: string;
  wardrobe: string;
  summary: string;
  mes_example: string;
  description: string;
  personality: string;
  scenario: string;
  backstory: string;
  appearance: string;
  publicFace: string;
  imageAppearanceEnabled: string;
  imageAppearance: string;
  imageNegativeTags: string;
  avatarPath: string | null;
  characterSheetImageId: string | null;
  useCharacterSheetAsReference: string;
  avatarCrop: string;
  isActive: string;
  nameColor: string;
  dialogueColor: string;
  boxColor: string;
  trackerCardColors: string;
  personaStats: string;
  trackerCustomFieldDefaults: string;
  tags: string;
  savedStatusOptions: string;
  nameAliases: string;
  convoDisplayName: string;
  aboutMe: string;
  convoBehavior: string;
  embedding: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Serialized Persona fields accepted by the normal create and update paths. */
export type PersonaFlatWriteFields = Omit<
  PersonaFlatRow,
  "id" | "avatarPath" | "isActive" | "embedding" | "createdAt" | "updatedAt"
>;

/** Schema defaults for the flat persona columns that are not record metadata. */
export const PERSONA_COLUMN_DEFAULTS = {
  // Required column with no schema default; every encoded card supplies a name.
  name: "",
  creator: "",
  personaVersion: "1.0",
  versioningEnabled: "true",
  creatorNotes: "",
  phoneticName: "",
  summary: "",
  mes_example: "",
  description: "",
  personality: "",
  scenario: "",
  backstory: "",
  appearance: "",
  publicFace: "",
  imageAppearanceEnabled: "false",
  imageAppearance: "",
  imageNegativeTags: "",
  characterSheetImageId: null,
  useCharacterSheetAsReference: "false",
  avatarCrop: "",
  nameColor: "",
  dialogueColor: "",
  boxColor: "",
  trackerCardColors: '{"mode":"chat"}',
  personaStats: "",
  trackerCustomFieldDefaults: "",
  tags: "[]",
  savedStatusOptions: "[]",
  nameAliases: "[]",
  convoDisplayName: "",
  aboutMe: "",
  convoBehavior: "",
  cardFieldAlternatives: "[]",
  wardrobe: '{"items":[]}',
} satisfies Omit<
  PersonaFlatRow,
  "id" | "comment" | "avatarPath" | "isActive" | "embedding" | "createdAt" | "updatedAt"
>;

/** Fill every flat column a partial persona row leaves out with its schema default. */
export function completePersonaRow(
  row: Partial<PersonaFlatRow> & Pick<PersonaFlatRow, "id" | "createdAt" | "updatedAt">,
): PersonaFlatRow {
  const defined = Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined));
  return {
    ...PERSONA_COLUMN_DEFAULTS,
    comment: "",
    avatarPath: null,
    isActive: "false",
    embedding: null,
    ...defined,
  } as PersonaFlatRow;
}

function parseStoredCard(data: string): CharacterData {
  try {
    const parsed: unknown = JSON.parse(data);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const card = parsed as CharacterData;
      const extensions = card.extensions && typeof card.extensions === "object" ? card.extensions : {};
      return { ...card, extensions } as CharacterData;
    }
  } catch {
    // An unreadable card reads as an empty one, so one bad row cannot fail a whole list.
  }
  return { name: "", extensions: {} } as unknown as CharacterData;
}

/**
 * Every flat column is text (or null where its default is null). A card value of another type (a
 * hand edit or a raw `mari db` write such as `"name": 5`) reads as the column default, so one bad
 * row cannot throw inside a list's search or sort.
 */
function withTextColumns(row: PersonaFlatRow): PersonaFlatRow {
  const out = { ...row } as Record<string, unknown>;
  for (const [key, fallback] of Object.entries(PERSONA_COLUMN_DEFAULTS)) {
    const value = out[key];
    if (typeof value !== "string" && !(value === null && fallback === null)) out[key] = fallback;
  }
  return out as unknown as PersonaFlatRow;
}

/** The stored rows as they are, or undefined without any, so a card that has none gains no key. */
function decodeTrackerFields(value: unknown): Persona["trackerCustomFieldDefaults"] {
  if (typeof value !== "string" || !value) return undefined;
  try {
    const rows: unknown = JSON.parse(value);
    return Array.isArray(rows) && rows.length > 0 ? rows : undefined;
  } catch {
    return undefined;
  }
}

/** Convert one serialized file-table row into the public runtime Persona contract. */
export function projectPersona(row: PersonaFlatRow): Persona {
  const stringValue = (value: unknown) => (typeof value === "string" ? value : "");
  const personaVersion = stringValue(row.personaVersion).trim();
  return {
    id: stringValue(row.id),
    cardFieldAlternatives: normalizeCardFieldAlternatives(row.cardFieldAlternatives),
    wardrobe: { items: normalizeWardrobeItems(row.wardrobe) },
    name: stringValue(row.name),
    comment: stringValue(row.comment),
    creator: stringValue(row.creator),
    personaVersion: personaVersion || "1.0",
    versioningEnabled: row.versioningEnabled !== "false",
    creatorNotes: stringValue(row.creatorNotes),
    phoneticName: stringValue(row.phoneticName) || undefined,
    summary: stringValue(row.summary),
    mes_example: stringValue(row.mes_example),
    description: stringValue(row.description),
    personality: stringValue(row.personality),
    scenario: stringValue(row.scenario),
    backstory: stringValue(row.backstory),
    appearance: stringValue(row.appearance),
    publicFace: stringValue(row.publicFace) || undefined,
    imageAppearanceEnabled: row.imageAppearanceEnabled === "true",
    imageAppearance: stringValue(row.imageAppearance),
    imageNegativeTags: stringValue(row.imageNegativeTags),
    avatarPath: typeof row.avatarPath === "string" ? row.avatarPath : null,
    characterSheetImageId: typeof row.characterSheetImageId === "string" ? row.characterSheetImageId : null,
    useCharacterSheetAsReference: row.useCharacterSheetAsReference === "true",
    avatarCrop: normalizeAvatarCrop(row.avatarCrop),
    isActive: row.isActive === "true",
    nameColor: stringValue(row.nameColor),
    dialogueColor: stringValue(row.dialogueColor),
    boxColor: stringValue(row.boxColor),
    trackerCardColors: normalizeTrackerCardColorConfig(row.trackerCardColors),
    personaStats: normalizePersonaStats(row.personaStats),
    trackerCustomFieldDefaults: decodeTrackerFields(row.trackerCustomFieldDefaults),
    tags: normalizePersonaStringArray(row.tags),
    savedStatusOptions: normalizePersonaStringArray(row.savedStatusOptions),
    nameAliases: normalizeNameAliases(row.nameAliases),
    convoDisplayName: stringValue(row.convoDisplayName) || undefined,
    aboutMe: stringValue(row.aboutMe) || undefined,
    convoBehavior: normalizeConvoBehavior(row.convoBehavior),
    createdAt: stringValue(row.createdAt),
    updatedAt: stringValue(row.updatedAt),
  };
}

function encodeStructured(value: unknown): string {
  return JSON.stringify(value) ?? "";
}

type EncodedPersonaUpdate = Partial<PersonaFlatWriteFields> & { avatarPath?: PersonaFlatRow["avatarPath"] };

/** Convert a decoded Persona PATCH payload into file-table storage fields. */
export function encodePersonaUpdate(input: PersonaUpdateInput): EncodedPersonaUpdate {
  const encoded: EncodedPersonaUpdate = {};
  const scalarFields = [
    "name",
    "comment",
    "creator",
    "personaVersion",
    "creatorNotes",
    "phoneticName",
    "summary",
    "mes_example",
    "description",
    "personality",
    "scenario",
    "backstory",
    "appearance",
    "publicFace",
    "imageAppearance",
    "imageNegativeTags",
    "nameColor",
    "dialogueColor",
    "boxColor",
    "convoDisplayName",
    "aboutMe",
  ] as const;
  for (const field of scalarFields) {
    if (Object.hasOwn(input, field)) encoded[field] = input[field]!;
  }
  if (Object.hasOwn(input, "versioningEnabled")) encoded.versioningEnabled = String(input.versioningEnabled);
  if (Object.hasOwn(input, "imageAppearanceEnabled")) {
    encoded.imageAppearanceEnabled = String(input.imageAppearanceEnabled);
  }
  if (Object.hasOwn(input, "avatarPath")) encoded.avatarPath = input.avatarPath;
  if (Object.hasOwn(input, "avatarCrop"))
    encoded.avatarCrop = input.avatarCrop === null ? "" : encodeStructured(input.avatarCrop);
  if (Object.hasOwn(input, "trackerCardColors")) {
    encoded.trackerCardColors = encodeStructured(normalizeTrackerCardColorConfig(input.trackerCardColors));
  }
  if (Object.hasOwn(input, "personaStats"))
    encoded.personaStats = input.personaStats === null ? "" : encodeStructured(input.personaStats);
  if (Object.hasOwn(input, "trackerCustomFieldDefaults"))
    encoded.trackerCustomFieldDefaults = encodeStructured(input.trackerCustomFieldDefaults);
  if (Object.hasOwn(input, "cardFieldAlternatives"))
    encoded.cardFieldAlternatives = encodeStructured(input.cardFieldAlternatives);
  if (Object.hasOwn(input, "wardrobe"))
    encoded.wardrobe = encodeStructured({ items: normalizeWardrobeItems(input.wardrobe) });
  if (Object.hasOwn(input, "tags")) encoded.tags = encodeStructured(input.tags);
  if (Object.hasOwn(input, "savedStatusOptions"))
    encoded.savedStatusOptions = encodeStructured(input.savedStatusOptions);
  if (Object.hasOwn(input, "nameAliases")) encoded.nameAliases = encodeStructured(input.nameAliases);
  if (Object.hasOwn(input, "convoBehavior"))
    encoded.convoBehavior = input.convoBehavior === null ? "" : encodeStructured(input.convoBehavior);
  return encoded;
}

/** Convert a decoded Persona create payload into the unchanged storage call shape. */
export function encodePersonaCreate(input: PersonaCreateInput): {
  name: string;
  description: string;
  extra: Partial<Omit<PersonaFlatWriteFields, "name" | "description">>;
} {
  const { createdAt: _createdAt, updatedAt: _updatedAt, name, description = "", ...writable } = input;
  return { name, description, extra: encodePersonaUpdate(writable) };
}

/** Card record metadata as stored: `data` is the card JSON (an object is accepted too). */
export type PersonaCardRecord = {
  id: string;
  data: string | CharacterData;
  comment?: string | null;
  avatarPath?: string | null;
  isActive?: string;
  embedding?: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Rebuild every flat persona column from a card record. */
export function flatPersonaRowFromCard(stored: PersonaCardRecord): PersonaFlatRow {
  const data = typeof stored.data === "string" ? stored.data : JSON.stringify(stored.data);
  const persona = personaFromCard(parseStoredCard(data));
  const encoded = encodePersonaUpdate(persona);
  return withTextColumns({
    id: stored.id,
    comment: stored.comment ?? "",
    avatarPath: stored.avatarPath ?? null,
    isActive: stored.isActive ?? "false",
    embedding: stored.embedding ?? null,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
    name: encoded.name ?? PERSONA_COLUMN_DEFAULTS.name,
    creator: encoded.creator ?? PERSONA_COLUMN_DEFAULTS.creator,
    personaVersion: encoded.personaVersion ?? PERSONA_COLUMN_DEFAULTS.personaVersion,
    versioningEnabled: encoded.versioningEnabled ?? PERSONA_COLUMN_DEFAULTS.versioningEnabled,
    creatorNotes: encoded.creatorNotes ?? PERSONA_COLUMN_DEFAULTS.creatorNotes,
    phoneticName: encoded.phoneticName ?? PERSONA_COLUMN_DEFAULTS.phoneticName,
    cardFieldAlternatives: encoded.cardFieldAlternatives ?? PERSONA_COLUMN_DEFAULTS.cardFieldAlternatives,
    wardrobe: encoded.wardrobe ?? PERSONA_COLUMN_DEFAULTS.wardrobe,
    summary: encoded.summary ?? PERSONA_COLUMN_DEFAULTS.summary,
    mes_example: encoded.mes_example ?? PERSONA_COLUMN_DEFAULTS.mes_example,
    description: encoded.description ?? PERSONA_COLUMN_DEFAULTS.description,
    personality: encoded.personality ?? PERSONA_COLUMN_DEFAULTS.personality,
    scenario: encoded.scenario ?? PERSONA_COLUMN_DEFAULTS.scenario,
    backstory: encoded.backstory ?? PERSONA_COLUMN_DEFAULTS.backstory,
    appearance: encoded.appearance ?? PERSONA_COLUMN_DEFAULTS.appearance,
    publicFace: encoded.publicFace ?? PERSONA_COLUMN_DEFAULTS.publicFace,
    imageAppearanceEnabled: encoded.imageAppearanceEnabled ?? PERSONA_COLUMN_DEFAULTS.imageAppearanceEnabled,
    imageAppearance: encoded.imageAppearance ?? PERSONA_COLUMN_DEFAULTS.imageAppearance,
    imageNegativeTags: encoded.imageNegativeTags ?? PERSONA_COLUMN_DEFAULTS.imageNegativeTags,
    // The update encoder leaves these two out (the gallery route writes them), so they come from the card here.
    characterSheetImageId: persona.characterSheetImageId ?? PERSONA_COLUMN_DEFAULTS.characterSheetImageId,
    useCharacterSheetAsReference: persona.useCharacterSheetAsReference ? "true" : "false",
    avatarCrop: encoded.avatarCrop ?? PERSONA_COLUMN_DEFAULTS.avatarCrop,
    nameColor: encoded.nameColor ?? PERSONA_COLUMN_DEFAULTS.nameColor,
    dialogueColor: encoded.dialogueColor ?? PERSONA_COLUMN_DEFAULTS.dialogueColor,
    boxColor: encoded.boxColor ?? PERSONA_COLUMN_DEFAULTS.boxColor,
    trackerCardColors: encoded.trackerCardColors ?? PERSONA_COLUMN_DEFAULTS.trackerCardColors,
    personaStats: encoded.personaStats ?? PERSONA_COLUMN_DEFAULTS.personaStats,
    trackerCustomFieldDefaults:
      encoded.trackerCustomFieldDefaults ?? PERSONA_COLUMN_DEFAULTS.trackerCustomFieldDefaults,
    tags: encoded.tags ?? PERSONA_COLUMN_DEFAULTS.tags,
    savedStatusOptions: encoded.savedStatusOptions ?? PERSONA_COLUMN_DEFAULTS.savedStatusOptions,
    nameAliases: encoded.nameAliases ?? PERSONA_COLUMN_DEFAULTS.nameAliases,
    convoDisplayName: encoded.convoDisplayName ?? PERSONA_COLUMN_DEFAULTS.convoDisplayName,
    aboutMe: encoded.aboutMe ?? PERSONA_COLUMN_DEFAULTS.aboutMe,
    convoBehavior: encoded.convoBehavior ?? PERSONA_COLUMN_DEFAULTS.convoBehavior,
  });
}

/** The flat `Persona` the persona API answers for a card record (a persona card, or any card read as one). */
export function personaViewOfCard(record: PersonaCardRecord): Persona {
  return projectPersona(flatPersonaRowFromCard(record));
}
