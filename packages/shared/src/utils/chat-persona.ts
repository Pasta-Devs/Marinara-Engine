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

/**
 * The chat's player card in the card lists a client holds (#10015, D5). `characters` is the Characters library and
 * `personas` the Personas library, so the list that holds the id says where the card lives now: a card moved to the
 * other library keeps its id in the chat and is found in its new list. Null when neither list holds it (yet).
 * A row that names its `library` is trusted over the list it sits in.
 */
export function findChatPlayerCard<C extends { id: string }, P extends { id: string }>(
  chat: { personaId?: string | null; personaCharacterId?: string | null } | null | undefined,
  characters: readonly C[] | null | undefined,
  personas: readonly P[] | null | undefined,
): { library: "character"; card: C } | { library: "persona"; card: P } | null {
  const id = chatPlayerCardId(chat);
  if (!id) return null;
  // A row that carries its `library` (a card fetched by id and merged into a list) counts only in its own list.
  const libraryOf = (card: object) => (card as { library?: unknown }).library;
  const character = characters?.find((card) => card.id === id && libraryOf(card) !== "persona");
  const persona = personas?.find((card) => card.id === id && libraryOf(card) !== "character");
  // A list refetched after a move may briefly hold the card twice; the field it was filed under breaks the tie.
  if (character && (!persona || chat?.personaCharacterId === id)) return { library: "character", card: character };
  if (persona) return { library: "persona", card: persona };
  return null;
}
