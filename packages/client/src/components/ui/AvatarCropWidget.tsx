// AvatarCropWidget — the crop stage in a panel of its own, with a live circle preview
// For a picture that has no other place to be cropped (a lorebook's picture, a wardrobe
// item's). The card editors crop on the avatar itself: see cards/CardPictureBand.
import { useState } from "react";
import { Crop } from "lucide-react";
import type { AvatarCrop, SourceRectAvatarCrop } from "@marinara-engine/shared";
import { getAvatarCropStyle } from "../../lib/utils";
import { useTranslation as useUiTranslation } from "react-i18next";
import { AvatarCropStage, useAvatarCropStage } from "./AvatarCropStage";
import { ImageViewer } from "./ImageViewer";

export interface AvatarCropWidgetProps {
  /** Image URL or data URL to crop. */
  src: string;
  alt: string;
  /** Currently saved crop. Pass null when none has been set. Accepts the legacy
   *  shape for read; on first interaction the widget writes the current shape. */
  crop: AvatarCrop | null;
  /** Fired on every change (drag, corner resize, reset). Always emits the
   *  current source-rectangle shape. */
  onChange: (next: SourceRectAvatarCrop) => void;
  onRemove?: () => void;
  removing?: boolean;
  /** Wording: "avatar" (characters, personas) or "image" (a lorebook picture). */
  kind?: "avatar" | "image";
}

export function AvatarCropWidget({
  src,
  alt,
  crop,
  onChange,
  onRemove,
  removing = false,
  kind = "avatar",
}: AvatarCropWidgetProps) {
  const { t: localizeUi } = useUiTranslation();
  const [showFullView, setShowFullView] = useState(false);
  const { stage, reset, previewCrop } = useAvatarCropStage({ src, crop, onChange });

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--muted-foreground)]">
          <Crop size="0.75rem" />{" "}
          {localizeUi(kind === "image" ? "ui.ui.avatarcropwidget.imageCrop" : "ui.ui.avatarcropwidget.avatarCrop")}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.focus();
              setShowFullView(true);
            }}
            className="mari-editor-action mari-editor-action--compact inline-flex whitespace-nowrap gap-1 rounded-lg px-2 py-1 text-[0.625rem]"
            title={localizeUi("ui.ui.avatarcropwidget.openFullImage")}
          >
            {localizeUi("ui.ui.avatarcropwidget.full")}
          </button>
          <button
            type="button"
            onClick={reset}
            className="mari-editor-action mari-editor-action--compact inline-flex whitespace-nowrap gap-1 rounded-lg px-2 py-1 text-[0.625rem]"
            title={localizeUi("ui.ui.avatarcropwidget.resetToCenteredMaxSquareCrop")}
          >
            {localizeUi("ui.characters.charactercliptrimmodal.reset")}
          </button>
          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              disabled={removing}
              className="mari-editor-action mari-editor-action--compact mari-editor-action--accent inline-flex whitespace-nowrap gap-1 rounded-lg px-2 py-1 text-[0.625rem]"
              title={localizeUi(
                kind === "image" ? "ui.ui.avatarcropwidget.removeImage" : "ui.ui.avatarcropwidget.removeAvatar",
              )}
            >
              {removing
                ? localizeUi("ui.ui.avatarcropwidget.removing")
                : localizeUi("settings.notifications.customSound.actions.remove")}
            </button>
          )}
        </div>
      </div>
      <p className="text-[0.625rem] text-[var(--muted-foreground)]">
        {localizeUi(
          kind === "image"
            ? "ui.ui.avatarcropwidget.dragTheSquareToPanTheCornersToResizeImage"
            : "ui.ui.avatarcropwidget.dragTheSquareToPanTheCornersToResize",
        )}
      </p>

      <div className="flex gap-4 max-md:flex-col max-md:items-center">
        {/* On phones the stage fills the editor's width, so it trims the touch
            targets sideways at the gutter instead of letting them scroll the
            editor sideways. */}
        <AvatarCropStage stage={stage} alt={alt} className="max-md:overflow-x-clip" />

        {/* Live preview — circle avatar at typical sidebar size */}
        <div className="flex shrink-0 flex-col items-center gap-2">
          <span className="text-[0.625rem] text-[var(--muted-foreground)]">
            {localizeUi("settings.notifications.customSound.actions.preview")}
          </span>
          <div className="relative h-24 w-24 overflow-hidden rounded-full bg-black/20 ring-2 ring-[var(--border)]">
            <img src={src} alt={alt} className="h-full w-full object-cover" style={getAvatarCropStyle(previewCrop)} />
          </div>
        </div>
      </div>

      {showFullView && <FullImageView src={src} alt={alt} onClose={() => setShowFullView(false)} />}
    </div>
  );
}

export function FullImageView({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <ImageViewer
      title={localizeUi("ui.chat.chatimagelightbox.imagePreview")}
      onClose={onClose}
      media={<img src={src} alt={alt} className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain shadow-2xl" />}
    />
  );
}
