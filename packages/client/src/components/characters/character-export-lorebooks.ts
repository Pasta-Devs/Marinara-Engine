type LinkedLorebook = { id: string; category?: string | null; characterIds?: readonly string[] | null };

/**
 * Lorebooks linked to a character but not embedded in its card, which the export window warns about: a character
 * lorebook could be embedded (counted), while a world (or other) lorebook never travels in the card, so the window
 * offers to download it next to the card instead (QC panel 3, p3-03).
 */
export function unembeddedExportLorebooks<T extends LinkedLorebook>(
  lorebooks: readonly T[] | undefined,
  characterId: string | null | undefined,
  embeddedLorebookId: string | null,
): { embeddable: number; linkOnly: T[] } {
  const linked =
    characterId && lorebooks
      ? lorebooks.filter(
          (lorebook) => lorebook.characterIds?.includes(characterId) && lorebook.id !== embeddedLorebookId,
        )
      : [];
  return {
    embeddable: linked.filter((lorebook) => lorebook.category === "character").length,
    linkOnly: linked.filter((lorebook) => lorebook.category !== "character"),
  };
}

/** Where a link-only lorebook downloads from, in the format other apps read. */
export function lorebookExportPath(lorebookId: string): string {
  return `/lorebooks/${lorebookId}/export?format=compatible`;
}

/**
 * The save for the editor's favourite star: a library mark like the Library card's, saved at once and kept out of
 * the card's version history (QC panel 3, p3-04).
 */
export function characterFavoriteUpdate(characterId: string, favorite: boolean) {
  return { id: characterId, data: { extensions: { fav: favorite } }, skipVersionSnapshot: true } as const;
}
