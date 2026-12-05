import { normalizeAvatarCrop, type CardLibrary, type CharacterData } from "@marinara-engine/shared";
import { getAvatarCropStyle } from "../../lib/utils";
import { CardColors, type CardColorKey } from "./CardColors";
import { extensionsOf } from "./card-editor-fields";

const COLORS_HELP: Record<CardLibrary, string> = {
  character:
    "Name color is applied to the character's display name in chat. Gradients use CSS linear-gradient. Dialogue color applies to text inside dialogue quotation marks and can optionally be bolded from Settings. Box color sets the background color of the character's message bubble in roleplay mode. An empty dialogue color uses the default from Settings > Appearance; other empty fields use theme colors.",
  persona:
    "Name color is applied to your persona's display name in chat. Gradients use CSS linear-gradient. Dialogue color applies to text inside dialogue quotation marks and can optionally be bolded from Settings. Box color sets the background color of your persona's message bubble. An empty dialogue color uses the default from Settings > Appearance; other empty fields use theme colors.",
};

function colorOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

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
  const extensions = extensionsOf(data);
  return (
    <CardColors
      variant={library}
      help={COLORS_HELP[library]}
      name={data.name}
      avatarUrl={avatarUrl}
      avatarStyle={getAvatarCropStyle(normalizeAvatarCrop(extensions.avatarCrop))}
      nameColor={colorOf(extensions.nameColor)}
      dialogueColor={colorOf(extensions.dialogueColor)}
      boxColor={colorOf(extensions.boxColor)}
      onColorChange={onColorChange}
    />
  );
}
