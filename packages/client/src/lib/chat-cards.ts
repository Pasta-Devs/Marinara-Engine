export function mergeCardsById<T extends { id: string }>(
  list: readonly T[] | undefined,
  extra: readonly (T | null | undefined)[],
): T[] {
  const seen = new Set<string>();
  const cards: T[] = [];
  for (const card of [...(list ?? []), ...extra]) {
    if (!card || seen.has(card.id)) continue;
    seen.add(card.id);
    cards.push(card);
  }
  return cards;
}

export function withChatPersona<T extends { id: string }>(
  personas: readonly T[] | undefined,
  chatPersona: T | null | undefined,
): T[] {
  return mergeCardsById(personas, [chatPersona]);
}

/** After setup a Game can change its party or clear the GM. An explicit empty choice wins. */
export function gameCardIds(metadata: Record<string, unknown>): string[] {
  const setup = metadata.gameSetupConfig as { partyCharacterIds?: unknown; gmCharacterId?: unknown } | undefined;
  const party = Array.isArray(metadata.gamePartyCharacterIds)
    ? metadata.gamePartyCharacterIds
    : setup?.partyCharacterIds;
  const gm = Object.hasOwn(metadata, "gameGmCharacterId") ? metadata.gameGmCharacterId : setup?.gmCharacterId;
  return [...(Array.isArray(party) ? party : []), gm].filter(
    (id): id is string => typeof id === "string" && !!id.trim(),
  );
}
