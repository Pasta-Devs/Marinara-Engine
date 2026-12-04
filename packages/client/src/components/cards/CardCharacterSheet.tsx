// ──────────────────────────────────────────────
// Card character sheet: the reference image picked from the card's gallery, shared by both editors.
// The editor owns the save: characters write it immediately, personas put it in the draft (onChange).
// ──────────────────────────────────────────────
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Image, Pencil, Upload, Wand2, X } from "lucide-react";
import type { CardLibrary } from "@marinara-engine/shared";
import { CardGalleryUploadError, useCardGalleryImages, useUploadCardGalleryImage } from "../../hooks/use-characters";
import { FullImageView } from "../ui/AvatarCropWidget";
import { ImageUploadDropzone } from "../ui/ImageUploadDropzone";
import { SettingsSwitch } from "../panels/settings/SettingControls";

export type CardCharacterSheetUpdate = {
  characterSheetImageId?: string | null;
  useCharacterSheetAsReference?: boolean;
};

export function CardCharacterSheetSection({
  library,
  cardId,
  cardName,
  characterSheetImageId,
  useAsReference,
  onChange,
  saving,
  onCreateCharacterSheet,
}: {
  library: CardLibrary;
  cardId: string;
  cardName: string;
  characterSheetImageId: string | null;
  useAsReference: boolean;
  onChange: (patch: CardCharacterSheetUpdate) => Promise<void> | void;
  saving?: boolean;
  onCreateCharacterSheet: () => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data: images, isLoading } = useCardGalleryImages(library, cardId);
  const upload = useUploadCardGalleryImage(library, cardId);
  const [expanded, setExpanded] = useState(false);
  const [showFullView, setShowFullView] = useState(false);
  const referenceId = useId();
  const selectedImage = images?.find((image) => image.id === characterSheetImageId) ?? null;
  const selectionMissing = Boolean(characterSheetImageId && !isLoading && !selectedImage);

  const pending = upload.isPending || Boolean(saving);
  // The card on screen now; an upload compares it with the card it started for.
  const currentCardIdRef = useRef(cardId);
  useEffect(() => {
    currentCardIdRef.current = cardId;
  }, [cardId]);

  const handleUpload = useCallback(
    async (files: File[]) => {
      const file = files[0];
      if (!file) return;
      const startedFor = cardId;
      try {
        const uploaded = await upload.mutateAsync([file]);
        const image = uploaded[0];
        if (image && currentCardIdRef.current === startedFor) await onChange({ characterSheetImageId: image.id });
      } catch (error) {
        toast.error(
          error instanceof CardGalleryUploadError
            ? localizeUi("ui.characters.charactersheet.uploadFailed")
            : error instanceof Error
              ? error.message
              : localizeUi("ui.characters.charactersheet.uploadFailed"),
        );
      }
    },
    [cardId, onChange, localizeUi, upload],
  );

  const handleChange = useCallback(
    async (patch: CardCharacterSheetUpdate) => {
      try {
        await onChange(patch);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : localizeUi("ui.characters.charactersheet.saveFailed"));
      }
    },
    [localizeUi, onChange],
  );

  return (
    <section className="space-y-4 border-y border-[var(--border)] py-3">
      <div className="flex items-center gap-3">
        {selectedImage ? (
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.focus();
              setShowFullView(true);
            }}
            aria-label={localizeUi("ui.ui.avatarcropwidget.openFullImage")}
            aria-haspopup="dialog"
            className="shrink-0 cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]"
          >
            <img src={selectedImage.url} alt="" className="h-11 w-11 rounded-lg object-contain" />
          </button>
        ) : (
          <Image size={20} className="shrink-0 text-[var(--muted-foreground)]" />
        )}
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">{localizeUi("ui.characters.charactersheet.title")}</h3>
          <p className="text-xs text-[var(--muted-foreground)]">
            {localizeUi("ui.characters.charactersheet.description")}
          </p>
        </div>
        <button
          type="button"
          className="mari-editor-action min-h-[44px]! shrink-0 px-3 md:min-h-9!"
          aria-expanded={expanded}
          aria-controls={referenceId}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <X size={14} /> : <Pencil size={14} />}
          {localizeUi(expanded ? "sprites.library.close" : "sprites.library.manage")}
        </button>
      </div>
      {expanded && (
        <div
          id={referenceId}
          className="grid gap-5 border-t border-[var(--border)] pt-4 @2xl:grid-cols-[minmax(0,1.2fr)_minmax(18rem,0.8fr)]"
        >
          <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)]">
            {selectedImage ? (
              <button
                type="button"
                onClick={(event) => {
                  event.currentTarget.focus();
                  setShowFullView(true);
                }}
                aria-label={localizeUi("ui.ui.avatarcropwidget.openFullImage")}
                aria-haspopup="dialog"
                className="block w-full cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--primary)]"
              >
                <img
                  src={selectedImage.url}
                  alt={localizeUi("ui.characters.charactersheet.previewAlt", { name: cardName })}
                  className="max-h-[32rem] w-full bg-[var(--secondary)] object-contain"
                />
              </button>
            ) : (
              <div className="flex min-h-64 flex-col items-center justify-center gap-3 bg-[var(--secondary)] px-6 text-center">
                <Image size="2rem" className="text-[var(--muted-foreground)]/50" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">{localizeUi("ui.characters.charactersheet.emptyTitle")}</p>
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                    {localizeUi("ui.characters.charactersheet.emptyDescription")}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <button
              type="button"
              onClick={onCreateCharacterSheet}
              disabled={pending}
              className="mari-editor-action mari-editor-action--primary inline-flex w-full justify-center disabled:cursor-wait disabled:opacity-60"
            >
              <Wand2 size="0.875rem" />
              {localizeUi("ui.characters.charactersheet.createWithAi")}
            </button>

            <ImageUploadDropzone
              multiple={false}
              label={
                selectedImage
                  ? localizeUi("ui.characters.charactersheet.replace")
                  : localizeUi("ui.characters.charactersheet.upload")
              }
              pending={pending}
              pendingLabel={localizeUi("ui.ui.imageuploaddropzone.uploadingImages")}
              dragLabel={localizeUi("ui.characters.charactersheet.dropImage")}
              onFilesSelected={(files) => void handleUpload(files)}
              icon={<Upload size="1rem" />}
              className="w-full"
            />

            <SettingsSwitch
              label={<span className="font-medium">{localizeUi("ui.characters.charactersheet.useAsReference")}</span>}
              description={localizeUi("ui.characters.charactersheet.useAsReferenceDescription")}
              checked={Boolean(selectedImage) && useAsReference}
              disabled={!selectedImage || pending}
              onChange={(checked) => void handleChange({ useCharacterSheetAsReference: checked })}
              labelPosition="start"
              className="justify-between rounded-xl border border-[var(--border)] bg-[var(--card)] p-4"
            />

            {(selectedImage || selectionMissing) && (
              <button
                type="button"
                onClick={() => void handleChange({ characterSheetImageId: null, useCharacterSheetAsReference: false })}
                disabled={pending}
                className="mari-editor-action inline-flex w-full justify-center text-[var(--marinara-app-accent-static)] disabled:cursor-wait disabled:opacity-60"
              >
                <X size="0.875rem" />
                {localizeUi("ui.characters.charactersheet.remove")}
              </button>
            )}
          </div>
        </div>
      )}
      {selectedImage && showFullView && (
        <FullImageView
          src={selectedImage.url}
          alt={localizeUi("ui.characters.charactersheet.previewAlt", { name: cardName })}
          onClose={() => setShowFullView(false)}
        />
      )}
    </section>
  );
}
