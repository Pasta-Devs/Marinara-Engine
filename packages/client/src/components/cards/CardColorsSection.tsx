import { normalizeAvatarCrop, type CardLibrary, type CharacterData, stringOrEmpty } from "@marinara-engine/shared";
import { getAvatarCropStyle } from "../../lib/utils";
import { CardColors, type CardColorKey } from "./CardColors";
import { extensionsOf } from "./card-editor-fields";
import { useTranslation as useUiTranslation } from "react-i18next";

const COLORS_HELP: Record<CardLibrary, string> = {
  character: "ui.cards.cardcolorssection.characterColorsHelp",
  persona: "ui.cards.cardcolorssection.personaColorsHelp",
};

/** The chat colours of a card, for either library: read from the card draft, written through the editor's setter. */
export function CardColorsSection({
  library,
  data,
  avatarUrl,
  onColorChange,
}: {
  library: CardLibrary;
  data: CharacterData;
  avatarUrl: string | null;
  onColorChange: (key: CardColorKey, value: string) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const extensions = extensionsOf(data);
  return (
    <CardColors
      variant={library}
      help={localizeUi(COLORS_HELP[library])}
      name={data.name}
      avatarUrl={avatarUrl}
      avatarStyle={getAvatarCropStyle(normalizeAvatarCrop(extensions.avatarCrop))}
      nameColor={stringOrEmpty(extensions.nameColor)}
      dialogueColor={stringOrEmpty(extensions.dialogueColor)}
      boxColor={stringOrEmpty(extensions.boxColor)}
      onColorChange={onColorChange}
    />
  );
}
