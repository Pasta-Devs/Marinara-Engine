// The band at the top of Basics: the card's picture, what can be done with it, and how it looks in chat.
import { useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Check, Crop, Images, Paintbrush, Trash2, Upload, User, Wand2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AvatarCrop, SourceRectAvatarCrop } from "@marinara-engine/shared";
import { useDismiss } from "../../hooks/use-dismiss";
import { getAvatarCropStyle } from "../../lib/utils";
import { AVATAR_CROP_STAGE_PX, AvatarCropStage, useAvatarCropStage } from "../ui/AvatarCropStage";
import { FullImageView } from "../ui/AvatarCropWidget";
import { HelpTooltip } from "../ui/HelpTooltip";
import { Spinner } from "../ui/Spinner";
import { CardChatPreview } from "./CardChatPreview";

// One word each, all the same size (.mari-editor-band-buttons). A button that works swaps its icon for the spinner.
const ACTION_CLASS = "mari-chrome-control mari-chrome-control--small text-xs";

const CROP_ACTION_CLASS = "mari-editor-action min-h-10 whitespace-nowrap px-3";
/** Room for the buttons and the hint under the crop box, or beside it. */
const CROP_ACTIONS_HEIGHT_REM = 7;
const CROP_ACTIONS_WIDTH_REM = 14;
const MIN_CROP_BOX_PX = 96;

/**
 * The crop box's size, so that the whole tool fits in what the editor shows at once: a square as wide as the band, and
 * low enough for its buttons under it. Where that leaves too little, as on a phone on its side, they go beside it.
 * Null until it is measured, before the first paint.
 */
function useCropBox(toolRef: RefObject<HTMLElement | null>) {
  const [box, setBox] = useState<{ width: number; height: number; beside: boolean } | null>(null);
  useLayoutEffect(() => {
    const band = toolRef.current?.parentElement;
    const scroller = band?.closest(".mari-editor-content");
    if (!band || !scroller) return;
    const measure = () => {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const bandStyle = getComputedStyle(band);
      const roomX = band.clientWidth - parseFloat(bandStyle.paddingLeft) - parseFloat(bandStyle.paddingRight);
      // The tool's scroll margin (editor-shell.css) keeps half a rem free above and below it.
      const roomY = scroller.clientHeight - rem;
      const under = Math.min(AVATAR_CROP_STAGE_PX, roomX, roomY - CROP_ACTIONS_HEIGHT_REM * rem);
      const width = Math.min(AVATAR_CROP_STAGE_PX, roomX - CROP_ACTIONS_WIDTH_REM * rem);
      const height = Math.min(AVATAR_CROP_STAGE_PX, roomY);
      const beside = Math.min(width, height) > under;
      const px = (value: number) => Math.floor(Math.max(MIN_CROP_BOX_PX, value));
      const next = beside
        ? { width: px(width), height: px(height), beside }
        : { width: px(under), height: px(under), beside };
      setBox((prev) =>
        prev && prev.width === next.width && prev.height === next.height && prev.beside === beside ? prev : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(band);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [toolRef]);
  return box;
}

/** The avatar's box while it is cropped: the whole picture with the square on it, and what can be done with it. */
function AvatarCropTool({
  src,
  alt,
  crop,
  onChange,
  onDone,
}: {
  src: string;
  alt: string;
  crop: AvatarCrop | null;
  onChange: (next: SourceRectAvatarCrop) => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const hintId = useId();
  const toolRef = useRef<HTMLDivElement>(null);
  const [showFullView, setShowFullView] = useState(false);
  const box = useCropBox(toolRef);
  const { stage, reset } = useAvatarCropStage({
    src,
    crop,
    onChange,
    // The box's border takes a pixel on each side.
    width: box ? box.width - 2 : undefined,
    height: box ? box.height - 2 : undefined,
    enlarge: true,
  });
  useDismiss(toolRef, true, onDone, { outsideClick: false });

  const measured = box !== null;
  useLayoutEffect(() => {
    if (!measured) return;
    toolRef.current?.focus({ preventScroll: true });
    toolRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [measured]);

  return (
    <div
      ref={toolRef}
      role="group"
      aria-label={t("ui.ui.avatarcropwidget.avatarCrop")}
      aria-describedby={hintId}
      tabIndex={-1}
      data-beside={box?.beside || undefined}
      className="mari-editor-band-crop"
      style={box?.beside ? undefined : { width: box?.width }}
    >
      <div className="mari-editor-band-portrait" data-cropping="" style={{ width: box?.width, height: box?.height }}>
        <AvatarCropStage stage={stage} alt={alt} />
      </div>
      <div className="mari-editor-band-crop-actions">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={reset}
            title={t("ui.ui.avatarcropwidget.resetToCenteredMaxSquareCrop")}
            className={CROP_ACTION_CLASS}
          >
            {t("ui.characters.charactercliptrimmodal.reset")}
          </button>
          <button
            type="button"
            onClick={(event) => {
              // Safari does not focus a pressed button, and the viewer hands focus back to what had it.
              event.currentTarget.focus();
              setShowFullView(true);
            }}
            title={t("ui.ui.avatarcropwidget.openFullImage")}
            className={CROP_ACTION_CLASS}
          >
            {t("ui.ui.avatarcropwidget.fullImage")}
          </button>
          <button type="button" onClick={onDone} className={`${CROP_ACTION_CLASS} mari-editor-action--primary ml-auto`}>
            <Check size="0.875rem" aria-hidden="true" />
            {t("ui.librarytoolbar.done")}
          </button>
        </div>
        <p id={hintId} className="mari-editor-hint">
          {t("ui.ui.avatarcropwidget.dragTheSquareToPanTheCornersToResize")}
        </p>
      </div>
      {showFullView && <FullImageView src={src} alt={alt} onClose={() => setShowFullView(false)} />}
    </div>
  );
}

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
  const bandRef = useRef<HTMLDivElement>(null);
  const portraitRef = useRef<HTMLDivElement>(null);
  const cropButtonRef = useRef<HTMLButtonElement>(null);
  const [cropping, setCropping] = useState(false);
  // Without a picture there is nothing to crop, and the next picture starts at rest.
  if (cropping && !avatarUrl) setCropping(false);

  // Finishing makes the page shorter. Escape can finish the crop from a field further down: that field then keeps the
  // focus and its place on the screen. Otherwise the picture stays where it is, and the focus goes back to the button.
  const elsewhereRef = useRef<{ field: Element; top: number } | null>(null);
  const finishCrop = () => {
    const field = document.activeElement;
    const elsewhere = field && field !== document.body && !bandRef.current?.contains(field);
    elsewhereRef.current = elsewhere ? { field, top: field.getBoundingClientRect().top } : null;
    setCropping(false);
  };
  const wasCropping = useRef(false);
  useLayoutEffect(() => {
    const finished = wasCropping.current && !cropping;
    wasCropping.current = cropping;
    if (!finished) return;
    const elsewhere = elsewhereRef.current;
    elsewhereRef.current = null;
    if (elsewhere) {
      const moved = elsewhere.field.getBoundingClientRect().top - elsewhere.top;
      bandRef.current?.closest(".mari-editor-content")?.scrollBy({ top: moved, behavior: "instant" });
      return;
    }
    cropButtonRef.current?.focus({ preventScroll: true });
    portraitRef.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [cropping]);

  return (
    <div ref={bandRef} className="mari-editor-band">
      {avatarUrl && cropping ? (
        <AvatarCropTool src={avatarUrl} alt={name} crop={crop} onChange={onCropChange} onDone={finishCrop} />
      ) : (
        <div ref={portraitRef} className="mari-editor-band-portrait">
          {avatarUrl ? (
            <>
              <img
                src={avatarUrl}
                alt={name}
                // An uncropped picture shows its top here; a legacy crop is a transform of the centered picture.
                style={{ objectPosition: crop ? "center" : undefined, ...getAvatarCropStyle(crop) }}
              />
              {/* The same as "Adjust crop" for a pointer; the keyboard and screen readers have that button. */}
              <button
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                onClick={() => setCropping(true)}
                title={t("editor.avatar.adjustCrop")}
                className="group absolute inset-0"
              >
                <span className="absolute bottom-2 right-2 flex size-7 items-center justify-center rounded-lg bg-black/60 text-white transition-colors group-hover:bg-black/85">
                  <Crop size="0.875rem" />
                </span>
              </button>
            </>
          ) : (
            <User size="2.5rem" aria-hidden="true" />
          )}
        </div>
      )}
      <div className="mari-editor-band-actions">
        <h3 className="mari-editor-card-title inline-flex items-center gap-1">
          {t("editor.avatar.label")} <HelpTooltip text={help} />
        </h3>
        <div className="mari-editor-band-buttons">
          <button
            type="button"
            onClick={onUpload}
            disabled={uploading}
            aria-busy={uploading}
            aria-label={t(uploading ? "editor.avatar.uploading" : "editor.avatar.upload")}
            className={ACTION_CLASS}
          >
            {uploading ? <Spinner size="sm" /> : <Upload size="0.875rem" aria-hidden="true" />}
            <span>{t("editor.avatar.button.upload")}</span>
          </button>
          <button
            type="button"
            onClick={onGenerate}
            disabled={!generationAvailable || uploading}
            title={generationAvailable ? undefined : t("editor.avatar.generate.unavailable")}
            aria-label={t("editor.avatar.generate")}
            className={ACTION_CLASS}
          >
            <Wand2 size="0.875rem" aria-hidden="true" />
            <span>{t("editor.avatar.button.generate")}</span>
          </button>
          {avatarUrl && (
            <button
              ref={cropButtonRef}
              type="button"
              onClick={cropping ? finishCrop : () => setCropping(true)}
              aria-expanded={cropping}
              aria-label={t("editor.avatar.adjustCrop")}
              className={ACTION_CLASS}
            >
              <Crop size="0.875rem" aria-hidden="true" />
              <span>{t("editor.avatar.button.crop")}</span>
            </button>
          )}
          {avatarUrl && onEdit && (
            <button
              type="button"
              onClick={onEdit}
              disabled={uploading || editing}
              aria-busy={editing}
              aria-label={t("images.entity.editAvatar")}
              className={ACTION_CLASS}
            >
              {editing ? <Spinner size="sm" /> : <Paintbrush size="0.875rem" aria-hidden="true" />}
              <span>{t("editor.avatar.button.edit")}</span>
            </button>
          )}
          {onOpenGallery && (
            <button
              type="button"
              onClick={onOpenGallery}
              title={t("editor.avatar.gallery.hint")}
              aria-label={t("editor.avatar.gallery.open")}
              className={ACTION_CLASS}
            >
              <Images size="0.875rem" aria-hidden="true" />
              <span>{t("editor.avatar.button.gallery")}</span>
            </button>
          )}
          {avatarUrl && (
            <button
              type="button"
              onClick={onRemove}
              disabled={removing}
              aria-busy={removing}
              aria-label={t(removing ? "ui.ui.avatarcropwidget.removing" : "ui.ui.avatarcropwidget.removeAvatar")}
              className={ACTION_CLASS}
            >
              {removing ? <Spinner size="sm" /> : <Trash2 size="0.875rem" aria-hidden="true" />}
              <span>{t("editor.avatar.button.remove")}</span>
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
    </div>
  );
}
