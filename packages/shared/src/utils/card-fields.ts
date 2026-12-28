import type { AvatarCrop } from "../types/avatar-crop.js";
import type { CharacterData } from "../types/character.js";
import type { PersonaStatsConfig } from "../types/persona.js";
import type { WardrobeItem } from "../schemas/wardrobe.schema.js";
import { normalizeWardrobeItems } from "./wardrobe.js";
import { personaFromCard } from "./authored-card.js";
import { normalizeAvatarCrop } from "./avatar-crop.js";
import { readImageAppearanceOverride, readImageNegativeTags } from "./image-appearance.js";
import { normalizeNameAliases, normalizePersonaStringArray } from "./persona-normalization.js";
import { isJsonRecord } from "./json-record.js";
import { stringOrEmpty as text } from "./value-readers.js";

/**
 * Read a stored card, given as the object or its JSON text. An unreadable card reads as an empty one,
 * so one bad row cannot fail a whole list. `extensions` is always an object.
 */
export function parseCardData(value: unknown): CharacterData {
  let parsed: unknown = value;
  if (typeof value === "string") {
    try {
      parsed = JSON.parse(value);
    } catch {
      parsed = undefined;
    }
  }
  if (!isJsonRecord(parsed)) return { name: "", extensions: {} } as unknown as CharacterData;
  const extensions = isJsonRecord(parsed.extensions) ? parsed.extensions : {};
  return { ...parsed, extensions } as CharacterData;
}

/** The schedule list and a just-saved card expose the same fields. */
export function cardScheduleFields(extensions: Record<string, unknown>) {
  const { conversationSchedule, conversationScheduleLinks, conversationScheduleAutoRenew, conversationStatus } =
    extensions;
  return { conversationSchedule, conversationScheduleLinks, conversationScheduleAutoRenew, conversationStatus };
}

/** The authored fields prompts, images and identity read from a card, character or persona alike. */
export type CardFields = {
  name: string;
  description: string;
  personality: string;
  scenario: string;
  summary: string;
  mesExample: string;
  firstMes: string;
  creator: string;
  creatorNotes: string;
  version: string;
  tags: string[];
  phoneticName: string;
  backstory: string;
  appearance: string;
  publicFace: string;
  aboutMe: string;
  convoDisplayName: string;
  nameAliases: string[];
  nameColor: string;
  dialogueColor: string;
  boxColor: string;
  avatarCrop: AvatarCrop | null;
  imageAppearanceEnabled: boolean;
  imageAppearance: string;
  imageNegativeTags: string;
  wardrobe: { items: WardrobeItem[] };
  /** The enabled image-appearance override, trimmed; "" when off or empty. Fall back to `appearance` yourself. */
  imageAppearanceOverride: string;
  /** Negative tags that apply: only while the override checkmark is on (trimmed; "" otherwise). */
  activeImageNegativeTags: string;
  characterSheetImageId: string | null;
  useCharacterSheetAsReference: boolean;
  extensions: Record<string, unknown>;
};

/**
 * One reader for card fields. Fields that moved into `extensions` (backstory, appearance, ...) also
 * read from the card's top level, where older and imported cards keep them; the extension wins.
 */
export function readCardFields(card: unknown): CardFields {
  const data = parseCardData(card) as CharacterData & Record<string, unknown>;
  const ext = data.extensions as Record<string, unknown>;
  const authored = (key: string) => text(ext[key]) || text(data[key]);
  const appearance = authored("appearance");
  return {
    name: text(data.name),
    description: text(data.description),
    personality: text(data.personality),
    scenario: text(data.scenario),
    summary: text(data.summary),
    mesExample: text(data.mes_example),
    firstMes: text(data.first_mes),
    creator: text(data.creator),
    creatorNotes: text(data.creator_notes),
    version: text(data.character_version),
    tags: normalizePersonaStringArray(data.tags),
    phoneticName: authored("phoneticName"),
    backstory: authored("backstory"),
    appearance,
    publicFace: authored("publicFace"),
    aboutMe: authored("aboutMe"),
    convoDisplayName: authored("convoDisplayName"),
    nameAliases: normalizeNameAliases(ext.nameAliases),
    nameColor: text(ext.nameColor),
    dialogueColor: text(ext.dialogueColor),
    boxColor: text(ext.boxColor),
    avatarCrop: normalizeAvatarCrop(ext.avatarCrop),
    imageAppearanceEnabled: ext.imageAppearanceEnabled === true,
    imageAppearance: text(ext.imageAppearance),
    imageNegativeTags: text(ext.imageNegativeTags),
    wardrobe: { items: normalizeWardrobeItems(ext.wardrobe) },
    imageAppearanceOverride: readImageAppearanceOverride(ext, null) ?? "",
    activeImageNegativeTags: readImageNegativeTags(ext) ?? "",
    characterSheetImageId: text(ext.characterSheetImageId) || null,
    useCharacterSheetAsReference:
      ext.useCharacterSheetAsReference === true || ext.useCharacterSheetAsReference === "true",
    extensions: ext,
  };
}

/** A persona card's status bars plus its Game settings, decoded as the persona editor shows them. */
export function personaStatsFromCard(card: unknown): PersonaStatsConfig | undefined {
  return personaFromCard(parseCardData(card)).personaStats;
}

/** A stored persona's record fields, its card fields and its decoded stats, in one read. */
export function readPersonaFields(row: {
  id: string;
  data: unknown;
  comment?: string | null;
  avatarPath?: string | null;
}) {
  return {
    ...readCardFields(row.data),
    id: row.id,
    comment: row.comment ?? "",
    avatarPath: row.avatarPath ?? null,
    personaStats: personaStatsFromCard(row.data),
  };
}

/** What `readPersonaFields` returns. */
export type PersonaFields = ReturnType<typeof readPersonaFields>;

/**
 * The number "Save version" gives a card: the last part of a dotted number goes up one (1.0 → 1.1, 1.0.2 → 1.0.3).
 * A label that is not such a number ("1.0-rc1") stays as it is.
 */
export function bumpCardVersion(version: string): string {
  const trimmedVersion = version.trim();
  const parts = trimmedVersion
    .match(/^\d+(?:\.\d+){1,2}$/u)?.[0]
    .split(".")
    .map(Number);
  if (!parts || parts.some((part) => !Number.isSafeInteger(part))) return trimmedVersion;
  const last = parts.length - 1;
  if (parts[last] === Number.MAX_SAFE_INTEGER) return trimmedVersion;
  parts[last]! += 1;
  return parts.join(".");
}
