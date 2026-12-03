// The band at the top of Basics: the card's picture, what can be done with it, and how it looks in chat.
import { useState } from "react";
import { Crop, Images, Paintbrush, Trash2, Upload, User, Wand2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AvatarCrop, SourceRectAvatarCrop } from "@marinara-engine/shared";
import { getAvatarCropStyle } from "../../lib/utils";
import { AvatarCropWidget } from "../ui/AvatarCropWidget";
import { HelpTooltip } from "../ui/HelpTooltip";
import { Spinner } from "../ui/Spinner";
import { CardChatPreview } from "./CardChatPreview";

const ACTION_CLASS =
  "mari-chrome-control mari-chrome-control--small flex min-h-10 items-center justify-center gap-1.5 px-3 text-xs disabled:opacity-50";

export function CardPictureBand({
  help,
  hint,
  name,
  avatarUrl,
  crop,
  onCropChange,
  uploading,
  generationAvailable,
  onUpload,
  onGenerate,
  onEdit,
  editing = false,
  onOpenGallery,
  onRemove,
  removing,
  previewText,
  nameColor,
  dialogueColor,
}: {
  help: string;
  /** A line under the actions, e.g. what uploading a character-card PNG does. */
  hint?: string;
  name: string;
  avatarUrl: string | null;
  crop: AvatarCrop | null;
  onCropChange: (next: SourceRectAvatarCrop) => void;
  uploading: boolean;
  generationAvailable: boolean;
  onUpload: () => void;
  onGenerate: () => void;
  onEdit?: () => void;
  editing?: boolean;
  onOpenGallery?: () => void;
  onRemove: () => void;
  removing: boolean;
  previewText: string;
  nameColor?: string;
  dialogueColor?: string;
}) {
  const { t } = useTranslation();
  const [cropOpen, setCropOpen] = useState(false);

  return (
    <div className="mari-editor-band">
      <div className="mari-editor-band-portrait">
        {avatarUrl ? <img src={avatarUrl} alt={name} /> : <User size="2.5rem" aria-hidden="true" />}
      </div>
      <div className="mari-editor-band-actions">
        <h3 className="mari-editor-card-title inline-flex items-center gap-1">
          {t("editor.avatar.label")} <HelpTooltip text={help} />
        </h3>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onUpload}
            disabled={uploading}
            aria-busy={uploading}
            className={`${ACTION_CLASS} disabled:cursor-wait`}
          >
            {uploading ? <Spinner size="sm" /> : <Upload size="0.875rem" />}
            {t(uploading ? "editor.avatar.uploading" : "editor.avatar.upload")}
          </button>
          <button
            type="button"
            onClick={onGenerate}
            disabled={!generationAvailable || uploading}
            title={generationAvailable ? undefined : t("editor.avatar.generate.unavailable")}
            className={`${ACTION_CLASS} disabled:cursor-not-allowed`}
          >
            <Wand2 size="0.875rem" />
            {t("editor.avatar.generate")}
          </button>
          {avatarUrl && (
            <button
              type="button"
              onClick={() => setCropOpen((open) => !open)}
              aria-expanded={cropOpen}
              className={ACTION_CLASS}
            >
              <Crop size="0.875rem" />
              {t("editor.avatar.adjustCrop")}
            </button>
          )}
          {avatarUrl && onEdit && (
            <button type="button" onClick={onEdit} disabled={uploading || editing} className={ACTION_CLASS}>
              {editing ? <Spinner size="sm" /> : <Paintbrush size="0.875rem" />}
              {t("images.entity.editAvatar")}
            </button>
          )}
          {onOpenGallery && (
            <button
              type="button"
              onClick={onOpenGallery}
              title={t("editor.avatar.gallery.hint")}
              className={ACTION_CLASS}
            >
              <Images size="0.875rem" />
              {t("editor.avatar.gallery.open")}
            </button>
          )}
          {avatarUrl && (
            <button
              type="button"
              onClick={onRemove}
              disabled={removing}
              className={`${ACTION_CLASS} mari-chrome-control--danger`}
            >
              {removing ? <Spinner size="sm" /> : <Trash2 size="0.875rem" />}
              {t(removing ? "ui.ui.avatarcropwidget.removing" : "settings.notifications.customSound.actions.remove")}
            </button>
          )}
        </div>
        <p className="mari-editor-hint">{t("editor.hints.picture")}</p>
        {hint && <p className="mari-editor-hint">{hint}</p>}
      </div>
      <div className="mari-editor-band-divider" aria-hidden="true" />
      <div className="mari-editor-band-preview">
        <p className="mari-editor-band-eyebrow">{t("editor.preview.title")}</p>
        <CardChatPreview
          name={name}
          avatarUrl={avatarUrl}
          cropStyle={getAvatarCropStyle(crop)}
          text={previewText}
          nameColor={nameColor}
          dialogueColor={dialogueColor}
        />
      </div>
      {avatarUrl && cropOpen && (
        <div className="w-full">
          <AvatarCropWidget src={avatarUrl} alt={name} crop={crop} onChange={onCropChange} />
        </div>
      )}
    </div>
  );
}
