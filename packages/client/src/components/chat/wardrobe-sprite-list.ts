import { narrowSpritesToFolder, type WardrobeSpriteLink } from "@marinara-engine/shared";

type FolderLike = Parameters<typeof narrowSpritesToFolder>[0]["folders"][number];
type SpriteLike = { expression: string; label?: string | null; folderId?: string | null };

/**
 * The sprites a sprite owner shows while this chat has them wear something (#10076, #10097), the same for the
 * sprite overlay and the 2D avatar. `undefined` means wait: until the owner's card (and so their wardrobe) is
 * known, and while a worn folder's catalog loads, so the plain sprite never flashes first. A failed catalog shows
 * every sprite: a stored handle still finds the folder's own sprite exactly, and a visible plain one beats an
 * owner who vanished.
 */
export function wardrobeSpriteList<T extends SpriteLike>(
  allSprites: T[] | undefined,
  catalog: { folders: readonly FolderLike[] } | undefined,
  link: WardrobeSpriteLink | null | undefined,
  state: { pending: boolean; catalogFailed: boolean },
): T[] | undefined {
  if (state.pending) return undefined;
  if (!link || state.catalogFailed) return allSprites;
  return catalog && allSprites
    ? narrowSpritesToFolder({ folders: catalog.folders, sprites: allSprites }, link)
    : undefined;
}
