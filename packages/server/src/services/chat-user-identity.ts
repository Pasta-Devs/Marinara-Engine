import {
  type CharacterTrackerCustomFieldDefault,
  activeWardrobeOutfitTags,
  activeWardrobeReferenceImages,
  type WardrobeReferenceImages,
  activeWardrobeSpriteLink,
  wardrobeLinkedSpriteFolderIds,
  type WardrobeSpriteLink,
  activeWardrobeOutfitText,
  currentWardrobeLines,
  wardrobeTriggerCandidates,
  wardrobeOutfitChoices,
  TRACKER_WARDROBE_DESCRIPTION_MAX,
  type PersonaWardrobeChoices,
  type WardrobeTriggerCandidate,
  characterDataSchema,
  normalizeAvatarCrop,
  normalizeNameAliases,
  normalizePersonaCardCustomFields,
  personaStatsFromCard,
  readCardFields,
  readImageAppearanceOverride,
  readImageNegativeTags,
  chatPlayerCardId,
  withoutUnreadableOnboarding,
  stringOrEmpty,
} from "@marinara-engine/shared";
import { cardPromptText } from "./prompt/card-text.js";
import type { createCharactersStorage } from "./storage/characters.storage.js";

type CharactersStorage = ReturnType<typeof createCharactersStorage>;

export type ChatUserIdentity = {
  source: "persona" | "character";
  id: string;
  name: string;
  phoneticName: string;
  description: string;
  /** Authored examples; never instructions to choose the player's actions. */
  mesExample?: string;
  personality: string;
  scenario: string;
  backstory: string;
  appearance: string;
  outfit: string;
  /** The `<current_wardrobe>` lines of what this chat has the user wear (#10097). */
  currentWardrobe: string[];
  /** The user's outfits with keyword tags (#10176), for `<current_wardrobe>` hints. */
  wardrobeTriggers: WardrobeTriggerCandidate[];
  /** Public Face text for macros only; never part of the user's own card. */
  publicFace: string;
  /**
   * Image-prompt appearance override (#7053) for the IMAGE path only. Empty when
   * the user has not enabled an override, in which case `appearance` is used.
   * Callers must not use this for narrator/roleplay prompt text.
   */
  imageAppearanceOverride: string;
  /** The worn outfit's segment inside the image tags, labelled for the prompt writer only (#10061). */
  wardrobeOutfitTags: { name: string; tags: string } | null;
  /** The sprite folder the worn Form or Outfit links (#10076); the Expression Engine picks from it first, only from it for a Form. */
  wardrobeSpriteLink: WardrobeSpriteLink | null;
  /** Pictures of the worn Form and Outfit (#10096), for image references. */
  wardrobeReferenceImages: WardrobeReferenceImages[];
  /** Every sprite folder the wardrobe links, worn or not (#10095): unworn ones stay out of a plain roll. */
  wardrobeSpriteFolderIds: string[];
  /** The outfits and Forms Persona Stats may change (#10465); null without either. */
  wardrobeChoices: PersonaWardrobeChoices | null;
  /** Other names (`nameAliases`); a named illustrate cast picks the user by them too. */
  nameAliases?: string[];
  /** Negative image tags (#10009) under the same checkmark; empty when off or unset. IMAGE path only. */
  imageNegativeTags: string;
  avatarPath: string | null;
  avatarCrop: unknown;
  nameColor: string | null;
  dialogueColor: string | null;
  boxColor: string | null;
  personaStats?: unknown;
  /** The tracker custom fields of a persona card, for Persona Stats (#11940). */
  customFields?: CharacterTrackerCustomFieldDefault[];
  tags: string[];
  aboutMe: string;
  convoDisplayName: string;
  characterSheetImageId: string | null;
  useCharacterSheetAsReference: boolean;
};

/**
 * The persona's prompt fields for macros and wardrobe lines, from the chat's resolved identity. One builder for every
 * route, so Peek Prompt, dry run and generation can't drift apart (#10239).
 */
export function personaPromptFields(identity: ChatUserIdentity, options: { includeWardrobe?: boolean } = {}) {
  const includeWardrobe = options.includeWardrobe !== false;
  return {
    phoneticName: identity.phoneticName,
    example: cardPromptText(identity.mesExample),
    personality: cardPromptText(identity.personality),
    scenario: cardPromptText(identity.scenario),
    backstory: cardPromptText(identity.backstory),
    appearance: cardPromptText(identity.appearance),
    publicFace: cardPromptText(identity.publicFace),
    outfit: identity.outfit,
    currentWardrobe: includeWardrobe ? identity.currentWardrobe.join("\n") : "",
    wardrobeTriggers: includeWardrobe ? JSON.stringify(identity.wardrobeTriggers) : "",
  };
}

/**
 * Who sent a user message, saved on it (`extra.personaSnapshot`) so it keeps its sender after the chat's persona
 * changes. Every route that posts a user message uses it.
 */
export function personaSnapshotFromIdentity(identity: ChatUserIdentity) {
  return {
    personaId: identity.id,
    source: identity.source,
    name: identity.name,
    description: identity.description,
    personality: identity.personality,
    scenario: identity.scenario,
    backstory: identity.backstory,
    appearance: identity.appearance,
    avatarUrl: identity.avatarPath,
    avatarCrop: identity.avatarCrop ? JSON.stringify(identity.avatarCrop) : null,
    nameColor: identity.nameColor,
    dialogueColor: identity.dialogueColor,
    boxColor: identity.boxColor,
  };
}

type PersonaCardRow = NonNullable<Awaited<ReturnType<CharactersStorage["getPersona"]>>>;
type CardRow = NonNullable<Awaited<ReturnType<CharactersStorage["getById"]>>>;

/**
 * The chat's player, read from its card (#10015). One id names it (`chatPlayerCardId`), and the card's library
 * decides how it reads: a Personas card as a persona, a Characters card as a played character. A card moved to the
 * other library keeps its id in the chat and reads as its new library. A missing card means no player, never a
 * global persona.
 */
export async function resolveChatUserIdentity(
  storage: CharactersStorage,
  chat: {
    id?: string;
    personaId?: string | null;
    personaCharacterId?: string | null;
    mode?: string | null;
  },
): Promise<ChatUserIdentity | null> {
  const playerId = chatPlayerCardId(chat);
  if (!playerId) return null;
  const card = await storage.getById(playerId, chat.id);
  if (!card) return null;
  if (card.library !== "persona") return characterIdentity(card);
  const persona = await storage.getPersona(playerId, chat.id);
  return persona ? personaIdentity(persona) : null;
}

function characterIdentity(row: CardRow): ChatUserIdentity | null {
  let rawData: unknown = row.data;
  if (typeof rawData === "string") {
    try {
      rawData = JSON.parse(rawData);
    } catch {
      return null;
    }
  }
  const parsed = characterDataSchema.safeParse(withoutUnreadableOnboarding(rawData));
  if (!parsed.success) return null;
  const data = parsed.data;
  const extensions = data.extensions ?? {};
  return {
    source: "character",
    id: row.id,
    name: data.name,
    phoneticName: stringOrEmpty(extensions.phoneticName),
    description: data.description,
    mesExample: data.mes_example,
    personality: data.personality,
    scenario: data.scenario,
    backstory: stringOrEmpty(extensions.backstory),
    appearance: stringOrEmpty(extensions.appearance),
    outfit: activeWardrobeOutfitText(data),
    currentWardrobe: currentWardrobeLines(data.name, data),
    wardrobeTriggers: wardrobeTriggerCandidates(data),
    publicFace: stringOrEmpty(extensions.publicFace),
    imageAppearanceOverride: readImageAppearanceOverride(extensions, null) ?? "",
    wardrobeOutfitTags: activeWardrobeOutfitTags(data),
    wardrobeSpriteLink: activeWardrobeSpriteLink(data),
    wardrobeReferenceImages: activeWardrobeReferenceImages(data),
    wardrobeSpriteFolderIds: wardrobeLinkedSpriteFolderIds(data),
    wardrobeChoices: wardrobeChoicesOf(row.id, "character", data),
    nameAliases: normalizeNameAliases(extensions.nameAliases),
    imageNegativeTags: readImageNegativeTags(extensions) ?? "",
    avatarPath: row.avatarPath ?? null,
    avatarCrop: normalizeAvatarCrop(extensions.avatarCrop),
    nameColor: stringOrEmpty(extensions.nameColor) || null,
    dialogueColor: stringOrEmpty(extensions.dialogueColor) || null,
    boxColor: stringOrEmpty(extensions.boxColor) || null,
    personaStats: extensions.rpgStats ? { enabled: true, bars: [], rpgStats: extensions.rpgStats } : undefined,
    tags: Array.isArray(data.tags) ? data.tags.filter((tag): tag is string => typeof tag === "string") : [],
    aboutMe: stringOrEmpty(extensions.aboutMe),
    convoDisplayName: stringOrEmpty(extensions.convoDisplayName),
    characterSheetImageId: stringOrEmpty(extensions.characterSheetImageId) || null,
    useCharacterSheetAsReference:
      extensions.useCharacterSheetAsReference === true || extensions.useCharacterSheetAsReference === "true",
  };
}

/** The card's outfits and Forms with the worn ones, from the chat's projected card data (#10465). */
function wardrobeChoicesOf(
  id: string,
  kind: PersonaWardrobeChoices["kind"],
  data: unknown,
): PersonaWardrobeChoices | null {
  const choices = wardrobeOutfitChoices(data, TRACKER_WARDROBE_DESCRIPTION_MAX);
  if (choices.outfits.length === 0 && choices.forms.length === 0) return null;
  return {
    id,
    kind,
    outfits: choices.outfits,
    outfitId: choices.wornOutfitId,
    outfitIsDefault: choices.wornOutfitIsDefault,
    forms: choices.forms,
    formId: choices.wornFormId,
  };
}

function personaIdentity(persona: PersonaCardRow): ChatUserIdentity {
  const fields = readCardFields(persona.data);
  return {
    source: "persona",
    id: persona.id,
    name: fields.name,
    phoneticName: fields.phoneticName,
    description: fields.description,
    mesExample: fields.mesExample,
    personality: fields.personality,
    scenario: fields.scenario,
    backstory: fields.backstory,
    appearance: fields.appearance,
    outfit: activeWardrobeOutfitText(persona.data),
    currentWardrobe: currentWardrobeLines(fields.name, persona.data),
    wardrobeTriggers: wardrobeTriggerCandidates(persona.data),
    publicFace: fields.publicFace,
    imageAppearanceOverride: fields.imageAppearanceOverride,
    wardrobeOutfitTags: activeWardrobeOutfitTags(persona.data),
    wardrobeSpriteLink: activeWardrobeSpriteLink(persona.data),
    wardrobeReferenceImages: activeWardrobeReferenceImages(persona.data),
    wardrobeSpriteFolderIds: wardrobeLinkedSpriteFolderIds(persona.data),
    wardrobeChoices: wardrobeChoicesOf(persona.id, "persona", persona.data),
    nameAliases: fields.nameAliases,
    imageNegativeTags: fields.activeImageNegativeTags,
    avatarPath: persona.avatarPath ?? null,
    avatarCrop: fields.avatarCrop,
    nameColor: fields.nameColor,
    dialogueColor: fields.dialogueColor,
    boxColor: fields.boxColor,
    personaStats: personaStatsFromCard(persona.data),
    customFields: normalizePersonaCardCustomFields(fields.extensions.trackerCustomFieldDefaults),
    tags: fields.tags,
    aboutMe: fields.aboutMe,
    convoDisplayName: fields.convoDisplayName,
    characterSheetImageId: fields.characterSheetImageId,
    useCharacterSheetAsReference: fields.useCharacterSheetAsReference,
  };
}
