import {
  cardFieldAlternativeSchema,
  cardFieldAlternativesSchema,
  type CardFieldAlternative,
} from "../schemas/card-field-alternative.schema.js";
import type { CardFieldKey } from "../types/card-field.js";
import { chatPlayerCardId } from "./chat-persona.js";

function record(value: unknown): Record<string, unknown> {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return {};
    }
  }
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Stored Persona arrays are serialized; character extensions use decoded arrays. */
export function normalizeCardFieldAlternatives(value: unknown): CardFieldAlternative[] {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  const parsed = cardFieldAlternativesSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function unassignCardFieldAlternatives(value: unknown): CardFieldAlternative[] {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      // Let the strict array schema report malformed portable input as a validation error.
    }
  }
  const alternatives = cardFieldAlternativeSchema.array().parse(value === undefined ? [] : value);
  return cardFieldAlternativesSchema.parse(alternatives.map((alternative) => ({ ...alternative, chatIds: [] })));
}

/**
 * Makes `alternativeId` (or the original, for null) the one `field` alternative used in `chatId`.
 * Every other alternative for that field gives the chat up, so the one-per-field rule holds.
 */
export function assignCardFieldAlternative(
  alternatives: CardFieldAlternative[],
  field: CardFieldKey,
  chatId: string,
  alternativeId: string | null,
): CardFieldAlternative[] {
  return alternatives.map((alternative) => {
    if (alternative.field !== field) return alternative;
    const chatIds = alternative.chatIds.filter((id) => id !== chatId);
    return { ...alternative, chatIds: alternative.id === alternativeId ? [...chatIds, chatId] : chatIds };
  });
}

/** The same membership rule is used by the picker API and prompt reads. */
export function cardEntityBelongsToChat(chatValue: unknown, kind: "character" | "persona", entityId: string): boolean {
  const chat = record(chatValue);
  const metadata = record(chat.metadata);
  const setup = record(metadata.gameSetupConfig);
  // The chat's player belongs whichever library its card sits in now (#10015, D5).
  const player = chatPlayerCardId(chat as { personaId?: string | null; personaCharacterId?: string | null });
  if (kind === "persona") return (player || (chat.mode === "game" ? setup.personaId : null)) === entityId;
  let characterIds = chat.characterIds;
  if (typeof characterIds === "string") {
    try {
      characterIds = JSON.parse(characterIds);
    } catch {
      characterIds = [];
    }
  }
  if ((Array.isArray(characterIds) && characterIds.includes(entityId)) || player === entityId) return true;
  if (chat.mode !== "game") return false;
  const gmId = Object.hasOwn(metadata, "gameGmCharacterId") ? metadata.gameGmCharacterId : setup.gmCharacterId;
  const partyIds = Array.isArray(metadata.gamePartyCharacterIds)
    ? metadata.gamePartyCharacterIds
    : setup.partyCharacterIds;
  return gmId === entityId || (Array.isArray(partyIds) && partyIds.includes(entityId));
}

export function cardFieldAlternativeValues(
  value: unknown,
  chatId: string | undefined,
): Partial<Record<CardFieldKey, string>> {
  if (!chatId) return {};
  return Object.fromEntries(
    normalizeCardFieldAlternatives(value)
      .filter((alternative) => alternative.chatIds.includes(chatId))
      .map((alternative) => [alternative.field, alternative.value]),
  );
}

/**
 * The image tags that go with a chat's Appearance alternative. An alternative without its own
 * ticked tags turns the override off, so image prompts fall back to the alternative's prose,
 * never to the main card's tags (which describe a different look). Its negative tags replace the
 * card's the same way.
 */
function appearanceAlternativeImageTags(
  value: unknown,
  chatId: string | undefined,
): { imageAppearance: string; imageNegativeTags: string; imageAppearanceEnabled: boolean } | null {
  if (!chatId) return null;
  const alternative = normalizeCardFieldAlternatives(value).find(
    (entry) => entry.field === "appearance" && entry.chatIds.includes(chatId),
  );
  if (!alternative) return null;
  return {
    imageAppearance: alternative.imageAppearance ?? "",
    imageNegativeTags: alternative.imageNegativeTags ?? "",
    imageAppearanceEnabled: alternative.imageAppearanceEnabled === true,
  };
}

/** Pure projection: the authored card and its extension bag are never mutated. */
export function applyCharacterCardFieldAlternatives<T extends Record<string, unknown>>(
  data: T,
  chatId: string | undefined,
): T {
  const extensions = record(data.extensions);
  const values = cardFieldAlternativeValues(extensions.cardFieldAlternatives, chatId);
  if (Object.keys(values).length === 0) return data;
  const projected: Record<string, unknown> = { ...data, extensions: { ...extensions } };
  for (const [field, value] of Object.entries(values)) {
    if (field === "backstory" || field === "appearance" || field === "publicFace") {
      (projected.extensions as Record<string, unknown>)[field] = value;
      // Legacy imports also carry these at the top level. Empty replacements
      // must not fall through to an authored legacy value in older consumers.
      if (Object.hasOwn(projected, field)) projected[field] = value;
    } else projected[field] = value;
  }
  const imageTags = appearanceAlternativeImageTags(extensions.cardFieldAlternatives, chatId);
  if (imageTags) Object.assign(projected.extensions as Record<string, unknown>, imageTags);
  return projected as T;
}

export function applyPersonaCardFieldAlternatives<
  T extends { cardFieldAlternatives?: unknown; imageAppearanceEnabled?: unknown },
>(persona: T, chatId: string | undefined): T {
  const values = cardFieldAlternativeValues(persona.cardFieldAlternatives, chatId);
  if (!Object.keys(values).length) return persona;
  const imageTags = appearanceAlternativeImageTags(persona.cardFieldAlternatives, chatId);
  if (!imageTags) return { ...persona, ...values };
  // Stored persona rows keep the flag as "true"/"false"; a persona already parsed to a boolean keeps a boolean.
  const enabled =
    typeof persona.imageAppearanceEnabled === "boolean"
      ? imageTags.imageAppearanceEnabled
      : String(imageTags.imageAppearanceEnabled);
  return {
    ...persona,
    ...values,
    imageAppearance: imageTags.imageAppearance,
    imageNegativeTags: imageTags.imageNegativeTags,
    imageAppearanceEnabled: enabled,
  };
}
