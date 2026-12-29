// The character sheet as a reference for portraits and outfits (#11975): the picture windows start with it in the
// avatar's place when the card says so, and with it among the pictures the appearance may stay empty.
import { useMemo } from "react";
import type { CardLibrary } from "@marinara-engine/shared";
import { useCardGalleryImages } from "../../hooks/use-characters";

export type CharacterSheetReference = {
  /** The gallery picture's id. */
  id: string;
  url: string;
  /** The card's own switch: the sheet goes out in place of the avatar. */
  preferred: boolean;
};

/** A card's chosen character sheet for the picture windows; null when it has none. */
export function useCharacterSheetReference(
  library: CardLibrary,
  cardId: string | null | undefined,
  card: { characterSheetImageId?: unknown; useCharacterSheetAsReference?: unknown } | null | undefined,
): CharacterSheetReference | null {
  const { data: images } = useCardGalleryImages(library, card?.characterSheetImageId ? (cardId ?? null) : null);
  const image = images?.find((item) => item.id === card?.characterSheetImageId);
  const id = image?.id;
  const url = image?.url;
  const preferred = card?.useCharacterSheetAsReference === true;
  return useMemo(() => (id && url ? { id, url, preferred } : null), [id, preferred, url]);
}
