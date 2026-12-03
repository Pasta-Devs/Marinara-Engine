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
