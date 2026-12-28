// The character sheet as a reference for portraits and sprites (#11975): the picture windows offer it beside the
// avatar, and with it ticked the appearance may stay empty.
import { useCallback, useMemo, useState } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { CardLibrary } from "@marinara-engine/shared";
import { useCardGalleryImages } from "../../hooks/use-characters";
import { Checkbox } from "./Checkbox";

export type CharacterSheetReference = {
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
  const url = images?.find((image) => image.id === card?.characterSheetImageId)?.url;
  const preferred = card?.useCharacterSheetAsReference === true;
  return useMemo(() => (url ? { url, preferred } : null), [preferred, url]);
}

/**
 * Whether a picture window sends the avatar and the character sheet. Until a person ticks one, the sheet goes when its
 * card's switch is on, and the avatar when it isn't: the sheet stands in for it. `unsupported` is a connection
 * that sends its model no pictures, where the sheet can't replace the appearance.
 */
export function useLikenessReferences(sheet: CharacterSheetReference | null, unsupported: boolean) {
  const [chosen, setChosen] = useState<{ avatar?: boolean; sheet?: boolean }>({});
  return {
    avatarTicked: chosen.avatar ?? (unsupported || !sheet?.preferred),
    sheetTicked: !!sheet && !unsupported && (chosen.sheet ?? sheet.preferred),
    setAvatarTicked: useCallback((avatar: boolean) => setChosen((prev) => ({ ...prev, avatar })), []),
    setSheetTicked: useCallback((ticked: boolean) => setChosen((prev) => ({ ...prev, sheet: ticked })), []),
    reset: useCallback(() => setChosen({}), []),
  };
}

export function CharacterSheetReferenceRow({
  sheet,
  checked,
  unsupported,
  onChange,
}: {
  sheet: CharacterSheetReference;
  checked: boolean;
  unsupported: boolean;
  onChange: (checked: boolean) => void;
}) {
  const { t } = useUiTranslation();
  const note = unsupported ? "unsupported" : checked ? "appearanceOptional" : null;
  return (
    <label className="flex flex-wrap items-center gap-3 rounded-lg bg-[var(--secondary)]/60 p-2.5 text-xs text-[var(--foreground)] ring-1 ring-[var(--border)]/60">
      <Checkbox
        checked={checked}
        disabled={unsupported}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-[var(--primary)]"
      />
      <img
        src={sheet.url}
        alt=""
        className="h-12 w-12 rounded-lg bg-[var(--background)] object-contain ring-1 ring-[var(--border)]"
      />
      <span className="min-w-0 flex-1 basis-32">
        <span className="block">{t("ui.characterSheetReference.label")}</span>
        {note && (
          <span className="mt-0.5 block text-[0.625rem] leading-relaxed text-[var(--muted-foreground)] max-sm:text-[13px]">
            {t(`ui.characterSheetReference.${note}`)}
          </span>
        )}
      </span>
    </label>
  );
}
