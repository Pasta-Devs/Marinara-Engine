/**
 * Resolve only the Persona explicitly selected for a chat.
 * Legacy global active flags never supply a chat identity.
 */
export function resolveChatPersonaCandidate<T extends { id: string }>(
  personas: readonly T[],
  chatPersonaId: string | null | undefined,
  _legacyChatMode?: string | null,
): T | null {
  return (chatPersonaId ? personas.find((persona) => persona.id === chatPersonaId) : null) ?? null;
}

/**
 * The card a chat's player plays as, from either library (#10015, D5). A chat stores it in one of two fields:
 * `personaCharacterId` ("play as" a card from Characters) wins over `personaId` (a card from Personas). The card's
 * own `library` says how it reads, not the field: a card moved to the other library keeps its id in the chat.
 */
export function chatPlayerCardId(
  chat: { personaId?: string | null; personaCharacterId?: string | null } | null | undefined,
): string | null {
  return chat?.personaCharacterId || chat?.personaId || null;
}

/**
 * The chat fields that name a player card (#10015, D5): the field for the card's library, the other one cleared, so
 * builds that read the two fields see the card where they expect it. `null` clears the player.
 */
export function chatPlayerFields(card: { id: string; library?: string | null } | null): {
  personaId: string | null;
  personaCharacterId: string | null;
} {
  if (!card) return { personaId: null, personaCharacterId: null };
  return card.library === "persona"
    ? { personaId: card.id, personaCharacterId: null }
    : { personaId: null, personaCharacterId: card.id };
}

/**
 * Whether a lorebook is linked to one of a chat's cards (its cast and its player) by either link list (#10015, D5). A
 * card keeps its lorebooks when it moves to the other library: a book linked while it was a persona still belongs to
 * it as a character, and the other way round. Card ids are unique across both libraries, so a card that never moved
 * matches exactly the books it matched before.
 */
export function lorebookLinkedToCards(
  book: {
    characterId?: string | null;
    characterIds?: readonly string[] | null;
    personaId?: string | null;
    personaIds?: readonly string[] | null;
  },
  cardIds: readonly (string | null | undefined)[],
): boolean {
  const ids = new Set(cardIds.filter((id): id is string => !!id));
  if (ids.size === 0) return false;
  return [book.characterId, book.personaId, ...(book.characterIds ?? []), ...(book.personaIds ?? [])].some(
    (id) => !!id && ids.has(id),
  );
}
