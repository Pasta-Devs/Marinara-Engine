import { useId } from "react";
import { useTranslation } from "react-i18next";
import { normalizeAvatarCrop, type CardLibrary, type CharacterData } from "@marinara-engine/shared";
import { HelpTooltip } from "../ui/HelpTooltip";
import { NameAliasesSection } from "../ui/NameAliasesSection";
import { CardIdentityFields } from "./CardIdentityFields";
import { CardPictureBand } from "./CardPictureBand";
import { appendNewTags, CardTagsField } from "./CardTagsField";
import { extensionsOf } from "./card-editor-fields";

/** What the editor does with the avatar; the section only shows it. */
export interface CardMetadataAvatar {
  preview: string | null;
  onUpload: () => void;
  onGenerate: () => void;
  onEdit?: () => void;
  editing: boolean;
  onOpenGallery?: () => void;
  onRemove: () => void;
  generationAvailable: boolean;
  uploading: boolean;
  removing: boolean;
  /**
   * A save, upload or gallery write is running: replacing or reframing the avatar now would race the image the server
   * is about to return, so the band is disabled and crop edits are dropped.
   */
  busy?: boolean;
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/**
 * The card's picture band, name, title and creator, other names and tags, for either library. Characters add
 * talkativeness; personas add the phonetic name.
 */
export function CardMetadataSection({
  library,
  cardId,
  data,
  comment,
  onCommentChange,
  updateField,
  updateExtension,
  newTag,
  setNewTag,
  avatar,
}: {
  library: CardLibrary;
  cardId: string | null;
  data: CharacterData;
  comment: string;
  onCommentChange: (value: string) => void;
  updateField: <K extends keyof CharacterData>(key: K, value: CharacterData[K]) => void;
  updateExtension: (key: string, value: unknown) => void;
  newTag: string;
  setNewTag: (value: string) => void;
  avatar: CardMetadataAvatar;
}) {
  const { t } = useTranslation();
  const talkativenessId = useId();
  const isCharacter = library === "character";
  const ext = extensionsOf(data);
  // Read the crop in either the current or the legacy shape; the band writes back the current shape.
  const crop = normalizeAvatarCrop(ext.avatarCrop);
  const nameColor = textOf(ext.nameColor);
  const tags = data.tags ?? [];
  const talkativeness = typeof ext.talkativeness === "number" ? ext.talkativeness : 0.5;
  const aliases = Array.isArray(ext.nameAliases)
    ? ext.nameAliases.filter((alias): alias is string => typeof alias === "string")
    : [];

  const addTag = (value = newTag) => {
    const nextTags = appendNewTags(tags, value);
    if (nextTags === tags) return;
    updateField("tags", nextTags);
    setNewTag("");
  };

  return (
    <div className="mari-editor-stack">
      <fieldset
        disabled={avatar.busy}
        className="min-w-0 border-0 p-0 disabled:pointer-events-none disabled:opacity-60"
      >
        <CardPictureBand
          key={cardId}
          help={isCharacter ? t("editor.avatar.character.help") : t("editor.avatar.persona.help")}
          hint={isCharacter ? t("editor.avatar.character.cardHint") : undefined}
          name={data.name}
          avatarUrl={avatar.preview}
          crop={crop}
          onCropChange={(next) => {
            if (avatar.busy) return;
            updateExtension("avatarCrop", next);
          }}
          uploading={avatar.uploading}
          generationAvailable={avatar.generationAvailable}
          onUpload={avatar.onUpload}
          onGenerate={avatar.onGenerate}
          onEdit={avatar.onEdit}
          editing={avatar.editing}
          onOpenGallery={avatar.onOpenGallery}
          onRemove={avatar.onRemove}
          removing={avatar.removing}
          previewText={
            isCharacter
              ? textOf(data.first_mes)
              : `${t("ui.personas.personacolorstab.iTurnAroundAndRaiseMyHand")} ${t("ui.personas.personacolorstab.ldquoGeneralKenobiRdquo")}`
          }
          nameColor={nameColor}
          dialogueColor={textOf(ext.dialogueColor)}
        />
      </fieldset>

      <div className="mari-editor-grid mari-editor-grid--fields">
        <CardIdentityFields
          kind={library}
          fields={{
            name: data.name,
            creator: data.creator ?? "",
            comment,
            ...(isCharacter ? {} : { phoneticName: textOf(ext.phoneticName) }),
          }}
          onChange={(key, value) => {
            if (key === "comment") onCommentChange(value);
            else if (key === "phoneticName") updateExtension("phoneticName", value);
            else updateField(key, value);
          }}
        />
        {isCharacter && (
          <div className="mari-editor-labeled">
            <span className="mari-editor-label inline-flex items-center gap-1">
              <label htmlFor={talkativenessId}>{t("ui.characters.metadatatab.talkativeness")}</label>{" "}
              <HelpTooltip text={t("ui.characters.metadatatab.howOftenThisCharacterSpeaksInGroupChats0")} />
            </span>
            <span className="flex min-h-10 items-center gap-2 text-xs text-[var(--muted-foreground)]">
              {t("editor.talkativeness.quiet")}
              <input
                id={talkativenessId}
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={talkativeness}
                onChange={(e) => updateExtension("talkativeness", parseFloat(e.target.value))}
                className="min-w-0 flex-1 accent-[var(--primary)]"
              />
              {t("editor.talkativeness.chatty")}
              <span className="min-w-9 text-right tabular-nums text-[var(--foreground)]">
                {Math.round(talkativeness * 100)}%
              </span>
            </span>
            <span className="mari-editor-hint">{t("editor.hints.talkativeness")}</span>
          </div>
        )}
      </div>

      <div className="mari-editor-grid">
        <NameAliasesSection
          kind={library}
          aliases={aliases}
          onChange={(next) => updateExtension("nameAliases", next)}
          nameColor={nameColor || undefined}
        />
        <CardTagsField
          library={library}
          tags={tags}
          newTag={newTag}
          setNewTag={setNewTag}
          addTag={addTag}
          removeTag={(tag) =>
            updateField(
              "tags",
              tags.filter((other) => other !== tag),
            )
          }
          removeAllTags={() => {
            if (tags.length > 0) updateField("tags", []);
          }}
        />
      </div>
    </div>
  );
}
