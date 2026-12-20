import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type { WardrobeItem } from "@marinara-engine/shared";
import { useUIStore } from "../../stores/ui.store";
import type { SpriteLibraryWardrobe } from "../characters/SpriteLibrary";
import { CARD_IMAGES_SUBSECTIONS } from "./CardImagesTab";

/** What `CardWardrobe` takes from the editor to jump to a sprite folder and be jumped to (#10095). */
export type CardWardrobeJumps = {
  focusItem: { itemId: string; nonce: number } | null;
  onItemFocused: (element: HTMLElement) => void;
  onOpenSpriteFolder: (folderId: string) => void;
};

/**
 * The two-way link between Card › Wardrobe and Images › Sprites in one editor (#10095). A request is a nonce'd
 * target that the receiving side consumes once it has rendered it, then the editor anchors on that element with its
 * own `scrollToElement` (Sprites is a lazy section that grows while it loads). Shared by the character and persona
 * editors.
 */
export function useWardrobeSpriteJumps(
  scrollToSection: (section: string) => void,
  scrollToElement: (element: HTMLElement) => void,
  entityId: string | null,
) {
  const nonce = useRef(0);
  const [focusItem, setFocusItem] = useState<CardWardrobeJumps["focusItem"]>(null);
  const [focusFolder, setFocusFolder] = useState<SpriteLibraryWardrobe["focus"]>(null);

  const onItemFocused = useCallback(
    (element: HTMLElement) => {
      setFocusItem(null);
      scrollToElement(element);
      // Keyboard users land where they jumped: the item's name field (the scroll anchor stays in charge).
      element.querySelector<HTMLElement>("input")?.focus({ preventScroll: true });
    },
    [scrollToElement],
  );
  const onOpenSpriteFolder = useCallback(
    (folderId: string) => {
      setFocusFolder({ folderId, nonce: ++nonce.current });
      // Reaching the section mounts the lazy library; the folder then reports itself for the final anchor.
      scrollToSection(CARD_IMAGES_SUBSECTIONS.sprites);
    },
    [scrollToSection],
  );
  const onFolderFocused = useCallback(
    (element: HTMLElement) => {
      setFocusFolder(null);
      scrollToElement(element);
      // The folder's toggle, so the next Tab moves through its sprites.
      element.querySelector<HTMLElement>('[role="button"][aria-expanded]')?.focus({ preventScroll: true });
    },
    [scrollToElement],
  );
  const onCancelFocus = useCallback(() => setFocusFolder(null), []);
  const onOpenItem = useCallback((itemId: string) => setFocusItem({ itemId, nonce: ++nonce.current }), []);

  // Chat Settings › Wardrobe's "Edit in card" (#10155): the item it names unfolds once this editor shows its card.
  const reveal = useUIStore((s) => s.wardrobeRevealItem);
  useEffect(() => {
    if (!reveal || !entityId || reveal.entityId !== entityId) return;
    useUIStore.getState().revealWardrobeItem(null);
    onOpenItem(reveal.itemId);
  }, [reveal, entityId, onOpenItem]);

  const wardrobe = useMemo<CardWardrobeJumps>(
    () => ({ focusItem, onItemFocused, onOpenSpriteFolder }),
    [focusItem, onItemFocused, onOpenSpriteFolder],
  );
  const sprites = useCallback(
    (items: readonly WardrobeItem[]): SpriteLibraryWardrobe => ({
      items,
      onOpenItem,
      focus: focusFolder,
      onFocused: onFolderFocused,
      onCancelFocus,
    }),
    [focusFolder, onCancelFocus, onFolderFocused, onOpenItem],
  );
  return { wardrobe, sprites };
}
