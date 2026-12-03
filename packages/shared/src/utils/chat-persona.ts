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
